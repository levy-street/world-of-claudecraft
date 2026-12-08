// Ranked-rift boss kits (phases 1 and 2): every tunable in ONE table so the numbers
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

/** The eight kit bosses (template id -> kit): phase 1 (arcane, storm, tide,
 *  brute) and phase 2 (frost, venom, necro, ember). */
export const RIFT_KIT_BOSSES = {
  rift_boss_arcane: 'arcane',
  rift_boss_storm: 'storm',
  rift_boss_tide: 'tide',
  rift_boss_brute: 'brute',
  rift_boss_frost: 'frost',
  rift_boss_venom: 'venom',
  rift_boss_necro: 'necro',
  rift_boss_ember: 'ember',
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

  // ---- Kaelvyr, the Rimebound (frost) ----
  heart: {
    firstSec: 10,
    everySec: 36,
    /** The whole heart: it thaws harmlessly once this runs out. */
    durationSec: 20,
    /** One carrier may hold it this long before it shatters on the room, so it
     *  must change hands at least twice before it thaws. Solo, nobody can take
     *  it, so the limit is the whole duration (it only chills). */
    holdLimitSec: 8,
    /** A fresh carrier cannot pass it on for this long (no instant bounce). */
    passLockSec: 1.5,
    /** Passing reaches an ally within this many yards. */
    passRange: 30,
    /** The chill on the carrier, every `tickSec`: band x (1 + growPerSec x the
     *  seconds this carrier has held it) x (1 + perPass x passes so far). The
     *  band is a fifth of Glacial Burst's (18-28) per second. */
    tickSec: 1,
    min: 4,
    max: 6,
    growPerSec: 0.12,
    perPass: 0.25,
    /** Held past the limit: it bursts on everyone (Whiteout's band, raised). */
    shatter: { min: 40, max: 56 },
  },
  frostStrike: {
    firstSec: 5,
    everySec: 9,
    castSec: 1.8,
    /** Rime Breath: a frontal cone toward his target. */
    coneRadius: 13,
    coneArcDeg: 70,
    /** Rime Nova: a ring round the caster. */
    novaRadius: 8,
    /** Whiteout's band: a dodgeable telegraph, never capped. */
    min: 30,
    max: 44,
    /** How long the landed strike lingers for the renderer. */
    hitSec: 0.6,
  },
  echo: {
    firstSec: 14,
    everySec: 20,
    /** The echo stands frozen this long, then repeats his last strike once. */
    holdSec: 3,
    shatterSec: 0.8,
  },

  // ---- Zhyra, the Silkmother (venom) ----
  ambush: {
    firstSec: 10,
    everySec: 32,
    climbSec: 1.5,
    /** How high above the floor she hangs while she stalks. */
    ceilingHeight: 11,
    stalkSec: 6,
    /** Her shadow drifts toward its prey this fast (players run at 7). */
    stalkSpeed: 4.5,
    /** The shadow stops and flares: the last chance to step out. */
    lockSec: 1.2,
    dropSec: 0.8,
    /** The drop: whoever stands under the shadow (Thunderhead's band, raised:
     *  a dodgeable hit, never capped)... */
    radius: 3.5,
    min: 40,
    max: 56,
    /** ...and a small venom splash round it (capped). */
    splashRadius: 8,
    splash: { min: 10, max: 14 },
  },
  threads: {
    firstSec: 6,
    everySec: 26,
    /** The silk settles (harmless) before it bites. */
    weaveSec: 1.2,
    durationSec: 18,
    /** Threads per weave; the tempo slot (A, S) strings more. */
    count: 4,
    tempoCount: 6,
    /** Each thread is this long, inside this radius of the boss. */
    minLength: 9,
    maxLength: 15,
    fieldRadius: 15,
    /** A new thread never runs within this of a player (no instant pounce). */
    clearance: 2.5,
    /** Touching = standing within this of the thread's line. */
    width: 0.6,
    /** The pounce on whoever touched one (Venom Spray's band, raised). */
    pounceSec: 0.6,
    min: 22,
    max: 32,
  },

  // ---- Ossenth, the Gravecaller (necro) ----
  skeleton: {
    firstSec: 12,
    everySec: 34,
    durationSec: 12,
    /** Bonewalkers raised with each curse: the skeleton's Claw is for them. */
    adds: 2,
    /** Claw: an add within range loses this share of its max health. */
    claw: { cooldownSec: 1, range: 6, addMaxHpShare: 0.35 },
    /** Bone Wall: an ally within range gains a shield of this share of THEIR max health. */
    wall: { cooldownSec: 8, range: 30, maxHpShare: 0.25, durationSec: 8 },
    /** Burst: the boss within range loses this share of his max health, and the form ends. */
    burst: { range: 30, bossMaxHpShare: 0.03 },
  },
  divide: {
    firstSec: 24,
    everySec: 60,
    /** Each window lasts this long; then the two halves swap. */
    windowSec: 20,
    windows: 2,
    /** Grave Shades raised for each skeleton window: this many per skeleton,
     *  plus one. Only skeletons can harm them; they hunt the living. */
    shadesPerSkeleton: 1,
    shadesBase: 1,
    /** A shade still standing at a swap or at the end sinks into the boss and
     *  heals him this share of his max health. */
    shadeHealShare: 0.02,
  },

  // ---- Mavrok, Cinder Overseer (ember) ----
  heat: {
    /** The personal heat bar runs 0..max. */
    max: 100,
    /** Heat gained per second in combat on his floor; the tempo slot (A, S)
     *  divides this by tempoCadenceMult like every other cadence. */
    perSec: 4,
    /** Damage dealt to Mavrok is multiplied by 1 + heat/max x damageBonus. */
    damageBonus: 0.15,
    /** The Extra Action discharge: heat/max x dischargeSec seconds of the
     *  player's OWN average damage per second against him this fight, as fire.
     *  Self-scaling on purpose, so its share of a player's output is the same
     *  for every class and gear level (see the estimate in rules.ts). */
    dischargeSec: 4,
    /** The average counts at least this many seconds (no opening spike). */
    dpsFloorSec: 10,
    /** Below this much heat the discharge refuses. */
    minHeat: 20,
    /** At max heat the player burns: this share of their max health per tick. */
    burnShare: 0.04,
    burnTickSec: 1,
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
  // phase 2
  heart: 'Frozen Heart',
  heartShatter: 'Heart Shatter',
  heartPass: 'Pass the Heart',
  rimeBreath: 'Rime Breath',
  rimeNova: 'Rime Nova',
  echo: 'Frozen Echo',
  ambush: 'Ceiling Ambush',
  ambushSplash: 'Venom Splash',
  threads: 'Silken Snare',
  pounce: 'Silk Pounce',
  skeleton: 'Skeletal Curse',
  boneClaw: 'Claw',
  boneWall: 'Bone Wall',
  boneBurst: 'Burst',
  divide: 'Grave Divide',
  divideSkeleton: 'Restless Bones',
  heat: 'Forge Heat',
  discharge: 'Heat Discharge',
  overheat: 'Overheated',
} as const;

/** Aura ids the kits stamp (stable, never localized). */
export const RIFT_KIT_AURA = {
  reflect: 'rift_kit_void_mirror',
  tetherSlow: 'rift_kit_tether_slow',
  corruption: 'rift_kit_corruption',
  champion: 'rift_kit_champion',
  softEnrage: 'rift_kit_rift_fury',
  duelHold: 'rift_kit_duel_watch',
  // phase 2
  frozenHeart: 'rift_kit_frozen_heart',
  skeleton: 'rift_kit_skeleton',
  skeletonDivide: 'rift_kit_skeleton_divide',
  boneWall: 'rift_kit_bone_wall',
  heat: 'rift_kit_forge_heat',
} as const;
