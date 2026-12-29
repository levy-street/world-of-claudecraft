// The EXTRA ACTION buttons: encounter-granted actions (the classic "big
// button" a boss fight hands a player for one job). Reusable by design: a
// fight grants a button by putting an aura on the player, and the button is
// whatever EXTRA_ACTIONS row names that aura. Up to EXTRA_ACTION_SLOTS buttons
// show at once (slot 0 is the big one; a form such as Ossenth's skeleton fills
// slots 1 and 2 too, and the HUD swaps the action bar for them,
// src/ui/hud/vehicle/bone_form_action_bar_controller.ts). Consumers: Krellun's
// Purify (a meter action pressed at will, refused below meterMin), Kaelvyr's
// Frozen Heart pass, Ossenth's skeleton bar and Mavrok's heat discharge
// (rift/rift_boss_kit/).
//
// Wire: a press is the ordinary `cast` command with a slot's sentinel id
// (EXTRA_ACTION_SLOT_ABILITY_IDS; casting_lifecycle.ts castAbility routes it
// here before any spellbook lookup), so the online client sends nothing new
// and the server validates everything. A channel rides the player's own cast
// bar under a PER-ACTION cast id (extraActionCastId), so the completion lands
// the action that was pressed (never whichever granting aura happens to be
// worn) and every cast bar can name it. Moving or a stun breaks it like any
// cast, damage does not push it back, and while it runs the player cannot
// cast or swing. Cooldowns ride the player's ordinary cooldown map under
// extraActionCooldownKey, which the self snapshot already mirrors.
//
// This file is the PURE half (the def table + lookups the HUD also reads);
// the sim half that starts and completes the action is extra_action_run.ts.

import { RIFT_KIT_AURA, RIFT_KIT_TUNING } from './content/rift/rift_boss_kit_tuning';

/** How many extra action buttons can show at once. */
export const EXTRA_ACTION_SLOTS = 3;
/** The ability id the client casts to press each slot. Never a spellbook id. */
export const EXTRA_ACTION_SLOT_ABILITY_IDS = [
  'extra_action',
  'extra_action_2',
  'extra_action_3',
] as const;
/** Slot 0's press id (the one big button). */
export const EXTRA_ACTION_ABILITY_ID = EXTRA_ACTION_SLOT_ABILITY_IDS[0];
/** The cast-bar id prefix while an extra action channels (`<prefix>:<def id>`). */
export const EXTRA_ACTION_CAST_ID = 'extra_action_channel';

export type ExtraActionSlot = 0 | 1 | 2;

export interface ExtraActionDef {
  /** Stable action id (the handler key, the i18n key, the icon key). */
  id: string;
  /** The auras that grant the button while the player wears any of them. */
  auraIds: readonly string[];
  /** English name (localized on the client by id). */
  name: string;
  /** Channel length in seconds (0 = instant). */
  channelSec: number;
  /** Which button it fills. */
  slot: ExtraActionSlot;
  /** Cooldown after it lands, in seconds (0 = none). */
  cooldownSec: number;
  /**
   * When set, the granting aura is a METER, not a clock: its stacks (0 to this) are
   * what the button shows and fills (Mavrok's heat). Absent: the aura's time left.
   */
  meterMax?: number;
  /** With a meter: below this many stacks the press refuses up front (a
   *  channel never starts just to be refused at its end). */
  meterMin?: number;
}

const SK = RIFT_KIT_TUNING.skeleton;
const SKELETON_AURAS = [RIFT_KIT_AURA.skeleton, RIFT_KIT_AURA.skeletonDivide] as const;

export const EXTRA_ACTIONS: readonly ExtraActionDef[] = [
  {
    // Krellun's corruption bar: a meter the player empties whenever they choose.
    id: 'rift_purify',
    auraIds: [RIFT_KIT_AURA.corruption],
    name: 'Purify',
    channelSec: RIFT_KIT_TUNING.corruption.purifySec,
    slot: 0,
    cooldownSec: 0,
    meterMax: RIFT_KIT_TUNING.corruption.max,
    meterMin: RIFT_KIT_TUNING.corruption.minPurify,
  },
  {
    id: 'rift_heart_pass',
    auraIds: [RIFT_KIT_AURA.frozenHeart],
    name: 'Pass the Heart',
    channelSec: 0,
    slot: 0,
    // The pass lock is set when the heart ARRIVES (frost.ts), not here.
    cooldownSec: 0,
  },
  {
    id: 'rift_bone_claw',
    auraIds: SKELETON_AURAS,
    name: 'Claw',
    channelSec: 0,
    slot: 0,
    cooldownSec: SK.claw.cooldownSec,
  },
  {
    id: 'rift_bone_wall',
    auraIds: SKELETON_AURAS,
    name: 'Bone Wall',
    channelSec: 0,
    slot: 1,
    cooldownSec: SK.wall.cooldownSec,
  },
  {
    // Both skeleton forms can return to flesh. Grave Divide skeletons still
    // cannot harm the boss, which boneBurst enforces when it lands.
    id: 'rift_bone_burst',
    auraIds: SKELETON_AURAS,
    name: 'Burst',
    channelSec: 0,
    slot: 2,
    cooldownSec: 0,
  },
  {
    id: 'rift_heat_discharge',
    auraIds: [RIFT_KIT_AURA.heat],
    name: 'Heat Discharge',
    channelSec: 0,
    slot: 0,
    cooldownSec: 0,
    meterMax: RIFT_KIT_TUNING.heat.max,
    // Below this the vent is refused up front, and the button reads not ready.
    meterMin: RIFT_KIT_TUNING.heat.minHeat,
  },
];

const BY_ID: ReadonlyMap<string, ExtraActionDef> = new Map(EXTRA_ACTIONS.map((d) => [d.id, d]));

/** Auras whose wearer cannot use their own spellbook (a transformed body). */
const SPELLBOOK_LOCK_AURAS: ReadonlySet<string> = new Set(SKELETON_AURAS);

type AuraBearer = { auras: readonly { id: string }[] };

function wearsAny(e: AuraBearer, ids: readonly string[]): boolean {
  for (const a of e.auras) if (ids.includes(a.id)) return true;
  return false;
}

/** The def a slot holds for this entity (the first row granting it wins), or null. */
export function extraActionForSlot(e: AuraBearer, slot: number): ExtraActionDef | null {
  for (const def of EXTRA_ACTIONS) {
    if (def.slot === slot && wearsAny(e, def.auraIds)) return def;
  }
  return null;
}

/** The big button (slot 0) an entity currently has, or null. */
export function extraActionFor(e: AuraBearer): ExtraActionDef | null {
  return extraActionForSlot(e, 0);
}

/** Does this entity wear the granting aura of `def`? */
export function extraActionGranted(e: AuraBearer, def: ExtraActionDef): boolean {
  return wearsAny(e, def.auraIds);
}

/** The slot a press id addresses, or null when it is no extra action. */
export function extraActionSlotOf(abilityId: string): ExtraActionSlot | null {
  const i = (EXTRA_ACTION_SLOT_ABILITY_IDS as readonly string[]).indexOf(abilityId);
  return i < 0 ? null : (i as ExtraActionSlot);
}

export function extraActionById(id: string): ExtraActionDef | null {
  return BY_ID.get(id) ?? null;
}

/** The cast-bar id one action channels under. */
export function extraActionCastId(def: Pick<ExtraActionDef, 'id'>): string {
  return `${EXTRA_ACTION_CAST_ID}:${def.id}`;
}

/** True for any extra action channel (the bare prefix is the legacy form). */
export function isExtraActionCast(castId: string | null | undefined): boolean {
  return (
    castId === EXTRA_ACTION_CAST_ID ||
    (typeof castId === 'string' && castId.startsWith(`${EXTRA_ACTION_CAST_ID}:`))
  );
}

/** The action a channel's cast id names, or null (the legacy bare prefix too). */
export function extraActionOfCast(castId: string | null | undefined): ExtraActionDef | null {
  if (!isExtraActionCast(castId) || castId === EXTRA_ACTION_CAST_ID) return null;
  return extraActionById((castId as string).slice(EXTRA_ACTION_CAST_ID.length + 1));
}

/** The meter reading (the granting aura's stacks) for a meter action, else null. */
export function extraActionMeter(e: AuraBearer, def: ExtraActionDef): number | null {
  if (!def.meterMax) return null;
  for (const a of e.auras as readonly { id: string; stacks?: number }[]) {
    if (def.auraIds.includes(a.id)) return a.stacks ?? 0;
  }
  return 0;
}

/** The key an action's cooldown rides in the player's cooldown map. */
export function extraActionCooldownKey(def: Pick<ExtraActionDef, 'id'>): string {
  return `extra_action:${def.id}`;
}

/** A transformed body (Ossenth's skeletons) has only its extra action bar. */
export function extraActionLocksSpellbook(e: AuraBearer): boolean {
  for (const a of e.auras) if (SPELLBOOK_LOCK_AURAS.has(a.id)) return true;
  return false;
}
