// Rift Feather Glider canopy heraldry: the packed design codec plus the one
// command that changes a player's design. Cosmetic only (the
// standard_heraldry.ts precedent): the design never touches the glider's
// slow-fall aura, its duration, or its cooldown. Server-authoritative: the
// client sends a packed integer, this module rejects anything that does not
// decode to in-range indices, and the result rides the PLAYER's identity wire
// (`gdn`), so every client in view paints the same canopy over them while the
// glider is unfolded.
//
// Stored on the player entity (`Entity.gliderDesign`, persisted sparsely as
// CharacterState.gliderDesign). Unlike the standard there is no separate world
// object to replant: the canopy is drawn on the player, so a change while
// gliding simply reaches viewers through the identity diff.
//
// Pure over SimContext: no rng, no events, no wall clock.

import { GLIDER_FRAMES, GLIDER_SHAPES } from './content/glider_heraldry';
import {
  STANDARD_EMBLEMS,
  STANDARD_PATTERNS,
  STANDARD_TINCTURES,
} from './content/standard_heraldry';
import { createHeraldryCodec } from './heraldry_codec';
import type { SimContext } from './sim_context';
import type { Entity } from './types';

/** The slow-fall aura the glider applies (faction_rewards.ts); the renderer
 *  draws the canopy exactly while a body wears it. */
export const RIFT_GLIDER_AURA_ID = 'rift_feather_glider';

/** One decoded canopy: an index into each content table. The tinctures,
 *  divisions and emblems are the standard's tables (content/standard_heraldry.ts). */
export interface GliderDesign {
  shape: number;
  field: number;
  accent: number;
  pattern: number;
  emblem: number;
  emblemColor: number;
  frame: number;
}

/** Bit layout, low bits first. Frozen: a saved design is this integer, so
 *  widening a field means a new trailing field. The default is a Rift Watch
 *  azure delta with a silver border and silver wings on a wooden frame. */
const CODEC = createHeraldryCodec<GliderDesign>(
  [
    { key: 'shape', bits: 3, count: () => GLIDER_SHAPES.length },
    { key: 'field', bits: 4, count: () => STANDARD_TINCTURES.length },
    { key: 'accent', bits: 4, count: () => STANDARD_TINCTURES.length },
    { key: 'pattern', bits: 4, count: () => STANDARD_PATTERNS.length },
    { key: 'emblem', bits: 5, count: () => STANDARD_EMBLEMS.length },
    { key: 'emblemColor', bits: 4, count: () => STANDARD_TINCTURES.length },
    { key: 'frame', bits: 3, count: () => GLIDER_FRAMES.length },
  ],
  Object.freeze({
    shape: 0,
    field: STANDARD_TINCTURES.findIndex((t) => t.id === 'azure'),
    accent: STANDARD_TINCTURES.findIndex((t) => t.id === 'silver'),
    pattern: STANDARD_PATTERNS.indexOf('bordure'),
    emblem: STANDARD_EMBLEMS.indexOf('wings'),
    emblemColor: STANDARD_TINCTURES.findIndex((t) => t.id === 'silver'),
    frame: 0,
  }),
);

/** Each field's bit width beside its table size (pinned so an appended option
 *  can never outgrow its bits and silently reset saved designs). */
export const gliderDesignCapacity = CODEC.capacity;
export const DEFAULT_GLIDER_DESIGN: Readonly<GliderDesign> = CODEC.defaultDesign;
export const encodeGliderDesign = CODEC.encode;
/** Decode a packed canopy, or null when it is not a valid one. Never throws:
 *  the input is untrusted wire and save data. */
export const decodeGliderDesign = CODEC.decode;
export const DEFAULT_GLIDER_DESIGN_PACKED = CODEC.defaultPacked;

/** The packed canopy a player's glider wears: their saved choice, or the
 *  default when they never chose (or the saved value no longer decodes). */
export function gliderDesignFor(player: Pick<Entity, 'gliderDesign'>): number {
  return CODEC.orDefault(player.gliderDesign);
}

/** Restore a saved design (absent or invalid loads as "never chose"). */
export function loadGliderDesign(player: Entity, saved: unknown): void {
  if (decodeGliderDesign(saved)) player.gliderDesign = saved as number;
}

/** The sparse CharacterState fragment: absent until the player picks a canopy
 *  other than the default, so pre-feature saves stay byte-identical. */
export function gliderDesignSaveFragment(player: Pick<Entity, 'gliderDesign'>): {
  gliderDesign?: number;
} {
  const packed = gliderDesignFor(player);
  return packed === DEFAULT_GLIDER_DESIGN_PACKED ? {} : { gliderDesign: packed };
}

/**
 * Set the resolved player's canopy (IWorld.setGliderDesign; server
 * `set_glider_design`). An invalid design or an unknown pid is a silent no-op
 * (a forged request never surfaces a toast or touches anyone else).
 */
export function setGliderDesign(ctx: SimContext, design: unknown, pid?: number): void {
  const meta = ctx.players.get(pid ?? ctx.primaryId);
  if (!meta || !decodeGliderDesign(design)) return;
  const player = ctx.entities.get(meta.entityId);
  if (player) player.gliderDesign = design as number;
}
