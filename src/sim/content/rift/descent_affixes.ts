// The Rift Descent's tuning and its affixes (src/sim/rift/rift_descent.ts).
// A Rift Descent is a rift run a party takes on its own seed instead of racing
// the portal's shared one: Votives between floors (the delve descent's pool),
// Candles as lives, and affixes that wake as the party goes deeper.
//
// Affixes here are stat transforms stamped on each mob as its floor spawns,
// after the rank transform (rift/ranks.ts) and before the entity joins the
// world. Pure data and pure functions: no rng, no ctx.

import type { Entity } from '../../types';

export const RIFT_DESCENT_TUNING = {
  /** Candles each player starts a Rift Descent with, and the most they can hold. */
  startingCandles: 1,
  maxCandles: 2,
  /** Health and mana a Candle respawn returns with (Last Light makes it full). */
  respawnPct: 0.5,
  /** Affixes awake on the first floor, and one more wakes every `wakeEvery`
   * cleared floors, up to `maxAffixes`. */
  startingAffixes: 1,
  wakeEvery: 2,
  maxAffixes: 3,
  /** Banked XP per cleared floor, as a share of the player's current level bar. */
  floorXpPct: 0.1,
  /** Banked copper per cleared floor: this many copper per rift base level, then
   * a seeded spread of plus or minus `floorCopperSpread`. */
  floorCopperPerLevel: 30,
  floorCopperSpread: 0.2,
};

/**
 * How much of a rift boss's group kit a Rift Descent party faces. The kits are
 * built for five players sharing them; a descent is often one. Each add wave
 * brings 1 add solo and 1 more for every 2 further members, never more than the
 * template's own count, and a heal-absorbing debuff (Necrotic Blight) shrinks by
 * the same share (200 of 600 solo, the full 600 at five).
 */
export function riftDescentKitCount(partySize: number, fullCount: number): number {
  const extra = Math.max(0, Math.floor(partySize) - 1);
  return Math.max(1, Math.min(fullCount, 1 + Math.floor(extra / 2)));
}

/** The share of a full kit (3 adds a wave) a party of this size faces, 1/3 to 1. */
export function riftDescentKitShare(partySize: number): number {
  return riftDescentKitCount(partySize, 3) / 3;
}

export interface RiftDescentAffixDef {
  id: string;
  /** English name and one-line rule, for chat lines and the tracker. */
  name: string;
  description: string;
  /** Which mobs it touches: every mob, trash only, or bosses (and minibosses) only. */
  targets: 'all' | 'trash' | 'boss';
  /** Multipliers it stamps on a matching mob (1 = unchanged). */
  healthMult?: number;
  damageMult?: number;
  moveSpeedMult?: number;
  mechanicDamageMult?: number;
}

export const RIFT_DESCENT_AFFIXES: Record<string, RiftDescentAffixDef> = {
  rd_bolstered: {
    id: 'rd_bolstered',
    name: 'Bolstered',
    description: 'Enemies have 20% more health.',
    targets: 'all',
    healthMult: 1.2,
  },
  rd_savage: {
    id: 'rd_savage',
    name: 'Savage',
    description: 'Enemies hit 15% harder.',
    targets: 'all',
    damageMult: 1.15,
  },
  rd_swift: {
    id: 'rd_swift',
    name: 'Swift',
    description: 'Enemies move 15% faster.',
    targets: 'all',
    moveSpeedMult: 1.15,
  },
  rd_horde: {
    id: 'rd_horde',
    name: 'Horde',
    description: 'Lesser enemies have 15% more health and hit 10% harder.',
    targets: 'trash',
    healthMult: 1.15,
    damageMult: 1.1,
  },
  rd_tyrant: {
    id: 'rd_tyrant',
    name: 'Tyrant',
    description: 'Bosses have 25% more health and their mechanics hit 15% harder.',
    targets: 'boss',
    healthMult: 1.25,
    mechanicDamageMult: 1.15,
  },
  rd_relentless: {
    id: 'rd_relentless',
    name: 'Relentless',
    description: 'Bosses hit 15% harder and move 10% faster.',
    targets: 'boss',
    damageMult: 1.15,
    moveSpeedMult: 1.1,
  },
};

export const RIFT_DESCENT_AFFIX_IDS: readonly string[] = Object.keys(RIFT_DESCENT_AFFIXES);

/** How many affixes are awake on `floorIndex` (0-based). */
export function riftDescentAffixCountForFloor(floorIndex: number): number {
  const t = RIFT_DESCENT_TUNING;
  return Math.min(
    t.maxAffixes,
    t.startingAffixes + Math.floor(Math.max(0, floorIndex) / t.wakeEvery),
  );
}

/** Stamp the awake affixes on a freshly created rift mob (before addEntity). */
export function applyRiftDescentAffixes(
  mob: Entity,
  affixIds: readonly string[],
  isBoss: boolean,
): void {
  for (const id of affixIds) {
    const def = RIFT_DESCENT_AFFIXES[id];
    if (!def) continue;
    if (def.targets === 'trash' && isBoss) continue;
    if (def.targets === 'boss' && !isBoss) continue;
    if (def.healthMult && def.healthMult !== 1) {
      mob.maxHp = Math.max(1, Math.round(mob.maxHp * def.healthMult));
      mob.hp = mob.maxHp;
    }
    if (def.damageMult && def.damageMult !== 1 && mob.weapon) {
      mob.weapon = {
        ...mob.weapon,
        min: Math.max(1, Math.round(mob.weapon.min * def.damageMult)),
        max: Math.max(1, Math.round(mob.weapon.max * def.damageMult)),
      };
    }
    if (def.moveSpeedMult && def.moveSpeedMult !== 1) mob.moveSpeed *= def.moveSpeedMult;
    if (def.mechanicDamageMult && def.mechanicDamageMult !== 1) {
      mob.mechanicDamageMult = (mob.mechanicDamageMult ?? 1) * def.mechanicDamageMult;
    }
  }
}
