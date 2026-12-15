// Dawn Battle Standard heraldry: the packed design codec plus the one command
// that changes a player's design. Cosmetic only (the helm_visibility.ts
// precedent): the design never touches the standard's aura, radius, duration,
// or cooldown. Server-authoritative: the client sends a packed integer, this
// module rejects anything that does not decode to in-range indices, and the
// result rides the planted standard's entity wire (`sdn`) so every client in
// view paints the same banner.
//
// The design is stored on the PLAYER entity (`Entity.standardDesign`, persisted
// sparsely as CharacterState.standardDesign) and copied onto each standard the
// player plants. Changing it while a standard stands REPLANTS that standard in
// place (same spot, same remaining lifetime) under a fresh entity id, so every
// client rebuilds the view through its ordinary create path instead of the
// renderer growing an in-place repaint hook.
//
// Pure over SimContext: no rng, no events, no wall clock.

import {
  STANDARD_EMBLEMS,
  STANDARD_FINIALS,
  STANDARD_PATTERNS,
  STANDARD_SHAPES,
  STANDARD_TINCTURES,
} from './content/standard_heraldry';
import { createGroundObject } from './entity';
import type { SimContext } from './sim_context';
import type { Entity } from './types';

export const DAWN_STANDARD_TEMPLATE_ID = 'dawn_battle_standard';

/** One decoded design: an index into each content table. */
export interface StandardDesign {
  shape: number;
  field: number;
  accent: number;
  pattern: number;
  emblem: number;
  emblemColor: number;
  finial: number;
}

/** Bit layout of the packed integer, low bits first. Frozen: a saved design
 *  is this integer, so widening a field means a new trailing field. */
const LAYOUT: readonly { key: keyof StandardDesign; bits: number; count: () => number }[] = [
  { key: 'shape', bits: 3, count: () => STANDARD_SHAPES.length },
  { key: 'field', bits: 4, count: () => STANDARD_TINCTURES.length },
  { key: 'accent', bits: 4, count: () => STANDARD_TINCTURES.length },
  { key: 'pattern', bits: 4, count: () => STANDARD_PATTERNS.length },
  { key: 'emblem', bits: 5, count: () => STANDARD_EMBLEMS.length },
  { key: 'emblemColor', bits: 4, count: () => STANDARD_TINCTURES.length },
  { key: 'finial', bits: 3, count: () => STANDARD_FINIALS.length },
];

const TOTAL_BITS = LAYOUT.reduce((sum, f) => sum + f.bits, 0);

/** Each field's bit width beside its table size, so a test can pin that an
 *  appended option still fits (a table outgrowing its bits would decode as
 *  invalid, silently resetting every saved design that used it). */
export function standardDesignCapacity(): readonly { key: string; bits: number; count: number }[] {
  return LAYOUT.map((f) => ({ key: f.key, bits: f.bits, count: f.count() }));
}

/** The design every standard wore before heraldry existed, now dressed up: a
 *  gold swallowtail with a silver border and a silver sun under a spear. */
export const DEFAULT_STANDARD_DESIGN: Readonly<StandardDesign> = Object.freeze({
  shape: 0,
  field: 0,
  accent: 1,
  pattern: STANDARD_PATTERNS.indexOf('bordure'),
  emblem: STANDARD_EMBLEMS.indexOf('sun'),
  emblemColor: 1,
  finial: 0,
});

export function encodeStandardDesign(design: Readonly<StandardDesign>): number {
  let packed = 0;
  let shift = 0;
  for (const f of LAYOUT) {
    packed += design[f.key] * 2 ** shift;
    shift += f.bits;
  }
  return packed;
}

/** Decode a packed design, or null when it is not a valid one (not a safe
 *  non-negative integer, wider than the layout, or any index out of its
 *  table). Never throws: the input is untrusted wire and save data. */
export function decodeStandardDesign(packed: unknown): StandardDesign | null {
  if (typeof packed !== 'number' || !Number.isSafeInteger(packed) || packed < 0) return null;
  if (packed >= 2 ** TOTAL_BITS) return null;
  const out = { ...DEFAULT_STANDARD_DESIGN };
  let rest = packed;
  for (const f of LAYOUT) {
    const span = 2 ** f.bits;
    const value = rest % span;
    rest = Math.floor(rest / span);
    if (value >= f.count()) return null;
    out[f.key] = value;
  }
  return out;
}

export const DEFAULT_STANDARD_DESIGN_PACKED = encodeStandardDesign(DEFAULT_STANDARD_DESIGN);

/** The packed design a player's next standard wears: their saved choice, or
 *  the default when they never chose (or the saved value no longer decodes). */
export function standardDesignFor(player: Pick<Entity, 'standardDesign'>): number {
  const packed = player.standardDesign;
  return decodeStandardDesign(packed) ? (packed as number) : DEFAULT_STANDARD_DESIGN_PACKED;
}

/** Restore a saved design (absent or invalid loads as "never chose"). */
export function loadStandardDesign(player: Entity, saved: unknown): void {
  if (decodeStandardDesign(saved)) player.standardDesign = saved as number;
}

/** The sparse CharacterState fragment: absent until the player picks a design
 *  other than the default, so pre-heraldry saves stay byte-identical. */
export function standardDesignSaveFragment(player: Pick<Entity, 'standardDesign'>): {
  standardDesign?: number;
} {
  const packed = standardDesignFor(player);
  return packed === DEFAULT_STANDARD_DESIGN_PACKED ? {} : { standardDesign: packed };
}

/**
 * Set the resolved player's design (IWorld.setStandardDesign; server
 * `set_standard_design`). An invalid design or an unknown pid is a silent
 * no-op (the harvest-preference precedent: a forged request never surfaces a
 * toast or touches anyone else). A standard the player has planted is
 * replanted wearing the new design.
 */
export function setStandardDesign(ctx: SimContext, design: unknown, pid?: number): void {
  const meta = ctx.players.get(pid ?? ctx.primaryId);
  if (!meta || !decodeStandardDesign(design)) return;
  const player = ctx.entities.get(meta.entityId);
  if (!player) return;
  player.standardDesign = design as number;
  for (const standard of [...ctx.entities.values()]) {
    if (isOwnStandard(standard, meta.entityId) && standard.standardDesign !== design) {
      replantStandard(ctx, standard, design as number);
    }
  }
}

function isOwnStandard(entity: Entity, ownerEntityId: number): boolean {
  return (
    entity.kind === 'object' &&
    entity.templateId === DAWN_STANDARD_TEMPLATE_ID &&
    entity.tappedById === ownerEntityId
  );
}

/** Build a standard object for `owner` at `pos` wearing `design`. The one
 *  constructor both the item use and a replant go through. The standard takes
 *  `facing` (the planter's own facing on a fresh plant) so its cloth spreads
 *  broadside to the player who planted it instead of always flying along
 *  world +X, which read edge-on (a bare pole) from half the compass. */
export function createDawnStandard(
  ctx: SimContext,
  owner: Entity,
  pos: Entity['pos'],
  design: number,
  lifetime: number,
  facing: number = owner.facing,
): Entity {
  const standard = createGroundObject(ctx.nextId++, '', 'Dawn Battle Standard', pos);
  standard.templateId = DAWN_STANDARD_TEMPLATE_ID;
  standard.objectItemId = null;
  standard.lootable = false;
  standard.respawnTimer = Infinity;
  standard.hardDespawnTimer = lifetime;
  standard.color = 0xffd700; // Consecrated Dawn gold (the nameplate/minimap hint)
  standard.tappedById = owner.id;
  standard.standardDesign = design;
  standard.facing = facing;
  standard.prevFacing = facing; // no interpolated swing on the first frame
  return standard;
}

function replantStandard(ctx: SimContext, old: Entity, design: number): void {
  const owner = ctx.entities.get(old.tappedById ?? -1);
  if (!owner) return;
  const lifetime = old.hardDespawnTimer ?? 300;
  const pos = { x: old.pos.x, y: old.pos.y, z: old.pos.z };
  ctx.dropEntity(old.id);
  ctx.addEntity(createDawnStandard(ctx, owner, pos, design, lifetime, old.facing));
}
