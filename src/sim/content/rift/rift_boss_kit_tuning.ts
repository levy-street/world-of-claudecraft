// Ranked-rift boss kits (phase 1): every tunable in ONE table so the numbers
// can move after playtest without touching the mechanic code
// (src/sim/rift/rift_boss_kit/).
//
// Units. Damage `min`/`max` are in the SAME base units the old rift template
// mechanics use (Archon Nyxaris's Arcane Detonation is 28-40, Tempest Vharok's
// Chain Lightning pulse 20-30): the fire site multiplies them by the boss's
// own `mechanicDamageMult`, the per-rank boss damage line rift/ranks.ts stamps
// at spawn (C 7.05, B 17.85, A 21.4, S 22.4). So every number here inherits
// the existing rank calibration instead of inventing a new one; nothing here
// is a fresh balance number, only a reuse of an existing mechanic's band.
// Unavoidable hits then pass capRiftNonLethalMechanicDamage (never a one-shot
// from full health), exactly like aoePulse/bigCast. Cadences are seconds.
//
// Rank gating rides the EXISTING budget (RIFT_RANK_MECHANIC_BUDGET C1 B2 A3 S4)
// through each kit boss's `rankMechanics` list, whose four slots are
// RIFT_KIT_RANK_KEYS below:
//   slot 0 'riftKitA'      C+  mechanic (a)
//   slot 1 'riftKitB'      B+  mechanic (b)
//   slot 2 'riftKitTempo'  A+  every cadence runs at `tempoCadenceMult`
//                              (and Tholaris's falling void shards join)
//   slot 3 'riftKitEnrage' S   the soft enrage below
// Listing only these keys also switches the template's OLD gated drivers
// (aoePulse, bigCast, the death zones, ...) off at every rank, through the
// unlisted-driver rule in riftMechanicSuppressed, so the old kit never stacks
// on the new one in a small room.

export const RIFT_KIT_RANK_KEYS = [
  'riftKitA',
  'riftKitB',
  'riftKitTempo',
  'riftKitEnrage',
] as const;
export type RiftKitRankKey = (typeof RIFT_KIT_RANK_KEYS)[number];

/** The four phase-1 kit bosses (template id -> kit). */
export const RIFT_KIT_BOSSES = {
  rift_boss_arcane: 'arcane',
  rift_boss_storm: 'storm',
  rift_boss_tide: 'tide',
  rift_boss_brute: 'brute',
} as const;
export type RiftKitBoss = (typeof RIFT_KIT_BOSSES)[keyof typeof RIFT_KIT_BOSSES];

export function riftKitBossFor(templateId: string): RiftKitBoss | null {
  return Object.hasOwn(RIFT_KIT_BOSSES, templateId)
    ? RIFT_KIT_BOSSES[templateId as keyof typeof RIFT_KIT_BOSSES]
    : null;
}

export const RIFT_KIT_TUNING = {
  /** Cadence multiplier once the tempo slot is live (A and S). */
  tempoCadenceMult: 0.75,
  /** Quiet gap after any mechanic resolves before the next may start. */
  spacingSec: 3,
  /** S-rank soft enrage: after `afterSec` of combat the boss gains a stack of
   *  Rift Fury every `stackEverySec`, each +`dmgPerStack` to everything he
   *  deals (melee and kit). The classic "the fight is running long" timer. */
  softEnrage: { afterSec: 150, stackEverySec: 10, dmgPerStack: 0.1, maxStacks: 20 },

  // ---- Tholaris, the Voidseer (arcane) ----
  mirror: {
    firstSec: 12,
    everySec: 40,
    /** Boss + copies stand at these many points round the boss (3 copies). */
    copies: 3,
    /** Distance of the four standing points from the boss's position. */
    ringRadius: 7,
    /** The short shuffle before the copies settle (players see them split). */
    gatherSec: 1.2,
    /** How long the copies stand. */
    activeSec: 12,
    /** Fraction of the REAL boss's max health the group must strip while the
     *  copies stand to shatter them early (and skip the backlash nova). */
    breakFraction: 0.05,
    /** A hit on a copy lashes back at the attacker (base units, arcane),
     *  at most once per `backlashCooldownSec` per attacker. */
    backlash: { min: 8, max: 12, cooldownSec: 1 },
    /** Not found in time: the copies burst on everyone (Arcane Detonation's band). */
    shatter: { min: 28, max: 40 },
  },
  reflect: {
    firstSec: 22,
    everySec: 30,
    windupSec: 2,
    activeSec: 3,
    /** Spell damage that lands on him while the mirror is up returns to the
     *  caster at this share of the pre-mitigation amount... */
    share: 1,
    /** ...capped per hit at this share of the CASTER's max health. */
    capOfCasterMaxHp: 0.6,
  },
  voidShards: {
    firstSec: 8,
    everySec: 14,
    /** Shards per volley: base, +1 per two extra players, capped. */
    baseCount: 3,
    maxCount: 5,
    radius: 3.5,
    fallSec: 2.2,
    /** Scatter radius round the targeted players. */
    scatter: 2.5,
    min: 30,
    max: 44,
  },

  // ---- Ixavor, Stormcaller (storm) ----
  chain: {
    firstSec: 6,
    everySec: 16,
    castSec: 2,
    /** A jump only reaches a player within this many yards of the last hit. */
    jumpRadius: 6,
    maxHits: 5,
    /** Each hit, the primary included (Chain Lightning pulse's band). */
    min: 20,
    max: 30,
    /** How long the bolt's arcs linger for the renderer. */
    boltSec: 0.8,
  },
  tether: {
    firstSec: 18,
    everySec: 28,
    durationSec: 6,
    /** The pair must stand at least this far apart to snap the link. */
    breakDistance: 13,
    /** Movement multiplier on both while linked. */
    slowMult: 0.6,
    /** The link overloads on both if it is still whole at the end
     *  (Thunderhead's band, raised: the heavy hit you move for). */
    min: 40,
    max: 56,
  },

  // ---- Krellun, the Depthmaw (tide) ----
  undertow: {
    firstSec: 8,
    everySec: 24,
    castSec: 2.2,
    pullSec: 2,
    /** Yards per second the current drags everyone toward the centre
     *  (player run speed is 7, so running out against it is slow but works). */
    pullSpeed: 4.5,
    /** The breaker: everyone within `waveRadius` of the centre is hit... */
    waveRadius: 8,
    min: 24,
    max: 34,
    /** ...and everyone within `knockRadius` is thrown back this far. */
    knockRadius: 18,
    knockback: 9,
    waveSec: 0.9,
  },
  corruption: {
    firstSec: 16,
    everySec: 30,
    durationSec: 9,
    /** Extra action channel (the Purify button). */
    purifySec: 1.5,
    /** Marked players at A and S when three or more are alive. */
    tempoTargets: 2,
  },

  // ---- Durgan Riftsunder (brute) ----
  duel: {
    firstSec: 14,
    everySec: 45,
    countdownSec: 3,
    fightSec: 10,
    resultSec: 2,
    /** The ring: radius, and how far beside the boss it is drawn. */
    ringRadius: 3.6,
    ringOffset: 10,
    /** Both duelists get the SAME stamina pool: this share of the mean of
     *  their two max-health pools. No class or role compensation of any kind. */
    staminaOfMeanMaxHp: 0.5,
    /** The winner's reward against the boss. */
    championDurationSec: 20,
    championDamageMult: 1.5,
  },
} as const;

/** Names the kits put on bars, auras, combat log lines and the extra action.
 *  English source, re-localized on the client (src/ui/rift_boss_kit_i18n.ts). */
export const RIFT_KIT_NAMES = {
  mirror: 'Mirror of the Void',
  mirrorBacklash: 'Mirror Backlash',
  mirrorShatter: 'Shattered Reflection',
  reflect: 'Void Mirror',
  reflected: 'Reflected Spell',
  voidShards: 'Void Shards',
  chain: 'Chain Lightning',
  tether: 'Lightning Tether',
  tetherOverload: 'Tether Overload',
  undertow: 'Undertow',
  undertowWave: 'Breaking Wave',
  corruption: 'Abyssal Corruption',
  corruptionDetonate: 'Abyssal Rupture',
  purify: 'Purify',
  duel: "Riftsunder's Challenge",
  champion: "Champion's Fury",
  softEnrage: 'Rift Fury',
} as const;

/** Aura ids the kits stamp (stable, never localized). */
export const RIFT_KIT_AURA = {
  reflect: 'rift_kit_void_mirror',
  tetherSlow: 'rift_kit_tether_slow',
  corruption: 'rift_kit_corruption',
  champion: 'rift_kit_champion',
  softEnrage: 'rift_kit_rift_fury',
  duelHold: 'rift_kit_duel_watch',
} as const;
