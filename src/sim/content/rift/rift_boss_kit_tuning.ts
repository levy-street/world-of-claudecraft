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

/** Every kit mechanic is tuned for a FIVE-player group (PARTY_MAX). A ranked
 *  rift can still hold more (a raid-size party gets in), so each kit reads
 *  its group size through rules.ts kitGroupSize, which never counts past this:
 *  target counts, splits, shards, pools and adds stop growing at five. Boss
 *  health and damage are flat per rank (rift/ranks.ts) and never read the
 *  group size at all. */
export const RIFT_KIT_MAX_PLAYERS = 5;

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
  /** Mirror of the Self (slot a): after a short cast Tholaris pulls a void
   *  reflection of every player in the room (up to RIFT_KIT_MAX_PLAYERS)
   *  out beside them. Each reflection hunts ITS player with that player's own
   *  attacks (reflection_rules.ts picks them from the real kit) and takes
   *  `ownDamageMult` from the player it copies, full damage from everyone
   *  else: trading targets is the play. Alone, nobody can trade, so the
   *  owner hits their own reflection at full damage. */
  reflections: {
    firstSec: 10,
    /** C/B; the tempo slot (A, S) shortens it like every cadence. */
    everySec: 45,
    /** Tholaris's cast (his cast bar) before the reflections step out; the
     *  void rifts open beside each player for the same span (the tell). */
    summonSec: 1.5,
    /** How far beside its player a reflection steps out. */
    spawnDist: 3,
    /** Each reflection has this share of HIS max health (the tentacle's
     *  anchor: 3%, a touch more because a reflection fights back). The boss
     *  pool rises by rank (rift/ranks.ts), so the same share asks for real
     *  trading at A and S while B can be cleared on your own. */
    healthShare: 0.035,
    /** Damage a player deals to their OWN reflection (others deal full). */
    ownDamageMult: 0.5,
    /** Left standing this long, it collapses into its player. */
    limitSec: 20,
    /** Seconds between its attacks (the tempo slot shortens it). */
    attackEverySec: 2.2,
    /** The first attack waits this long after it steps out. */
    firstAttackSec: 1.2,
    /** A reflection of a melee kit closes to this; a ranged one holds here. */
    meleeReach: 2.2,
    rangedReach: 11,
    /** It walks at the player's run speed, round walls and props like any
     *  rift mob (mob/move_toward.ts: same colliders, same slide fan). */
    moveSpeed: 7,
    /** Out of reach and no nearer for this long (pinned on a wall with no
     *  way round): it sinks into a void rift and steps out again beside its
     *  player (placement.ts reflectionSpot). */
    stuckSec: 3,
    /** Nearer by at least this much counts as progress for `stuckSec`. */
    stuckProgress: 0.5,
    /** A cast it copies is shortened to at most this (the read stays short). */
    maxCastSec: 1.5,
    /** Each copied attack, the Corrupted Pool band raised (capped: it cannot
     *  be stepped out of), x (1 + castBonus x its cast seconds). */
    min: 9,
    max: 13,
    castBonus: 0.3,
    /** A copied bolt travels at this many yards per second (the hit lands
     *  when it arrives), capped at `maxTravelSec`. */
    boltSpeed: 30,
    maxTravelSec: 0.6,
    /** Not killed in time: it collapses into its player (Tether Overload's
     *  band, the heavy hit; capped, never a one-shot from full health). */
    collapse: { min: 40, max: 56 },
    /** How long a killed or collapsed reflection's burst lingers. */
    endSec: 0.9,
  },
  /** Tholaris (B+, playtest round 4: rode the A-only tempo slot before, so a
   *  default B fight never saw one fall): telegraphed shards from the ceiling. */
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
    /** No two shards land closer than this (centre to centre): two radii plus
     *  a real safe gap a player can stand in between them. */
    minSpacing: 10,
    /** Shards not aimed at a player spread over this radius round the boss. */
    fieldRadius: 15,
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
  /** Ixavor (B+): lightning falls from the sky on telegraphed circles, one on
   *  each of up to `count` players and the rest spread across the room. Not a
   *  busy mechanic: it lands on top of the chain and the tether. */
  skyStrike: {
    firstSec: 9,
    everySec: 12,
    count: 3,
    maxCount: 5,
    radius: 3,
    /** The circle fills for this long before the bolt lands. */
    warnSec: 2,
    /** No two circles closer than this (centre to centre). */
    minSpacing: 7.5,
    fieldRadius: 14,
    /** Whiteout's band: a dodgeable telegraph, never capped. */
    min: 26,
    max: 36,
    boltSec: 0.7,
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
    /** The bars light a moment after the pull and run for the whole fight. */
    firstSec: 1,
    everySec: 3600,
    /** Every player's personal bar runs 0..max... */
    max: 100,
    /** ...filling this many points per second (a full bar in 40 s; the tempo
     *  slot divides it by tempoCadenceMult like every other cadence). */
    perSec: 2.5,
    /** Standing in a corruption pool fills it this much faster per second. */
    poolPerSec: 8,
    /** Extra action channel (the Purify button), whenever the player chooses. */
    purifySec: 1.5,
    /** Below this much corruption the Purify refuses (no free pool spam). */
    minPurify: 10,
    /** Crossing this share of the bar sends the owner one warning line. */
    warnShare: 0.75,
    /** A FULL bar no longer empties itself (playtest round 4): it stays full
     *  and ruptures its owner every `pulseSec` until they Purify. Each rupture
     *  is two thirds of the Breaking Wave's band and capped (a pulse is a
     *  warning that keeps biting, never a one-shot), and the first one waits
     *  a whole pulse, so a Purify started the moment the bar fills (purifySec)
     *  lands before it. */
    rupture: { pulseSec: 2, min: 16, max: 24 },
  },
  /** Krellun: a Purify leaves a pool of the washed-out corruption under the
   *  player. It lingers, stings and corrupts whoever stands in it. */
  corruptionPool: {
    radius: 3,
    durationSec: 24,
    tickSec: 1,
    /** Capped: a pool is a nuisance, never a one-shot. */
    min: 5,
    max: 8,
  },
  /** Krellun (B+): tentacles burst up from the floor at telegraphed spots (one
   *  under a player, the rest across the room) and then STAND until they are
   *  killed, lashing the nearest player in reach again and again: the Buried
   *  Hoard tentacles' rhythm (hoard_tentacles_core.ts TENTACLES), sized for a
   *  rift room. Not a busy mechanic. */
  tentacles: {
    firstSec: 7,
    /** How often he checks for room to raise more (a set never exceeds the cap). */
    everySec: 11,
    /** Standing cap: `count`, +1 per two players, at most `maxCount`. */
    count: 2,
    maxCount: 4,
    radius: 2.6,
    warnSec: 1.8,
    minSpacing: 6.5,
    fieldRadius: 13,
    /** The burst and every lash (dodgeable, never capped). */
    min: 28,
    max: 40,
    slamSec: 1.4,
    /** Each tentacle is a real mob with this share of his max health (the
     *  hoard tentacle's healthFraction). */
    healthShare: 0.03,
    /** A standing tentacle lashes the nearest player within `lashReach` of its
     *  root every `lashEverySec` (the hoard attackIntervalSec; the tempo slot
     *  shortens it), its first lash `firstLashSec` after it rises. The lash is
     *  a circle on where they stood (`lashRadius`), landing after `lashWarnSec`
     *  (the hoard whip telegraph). */
    lashEverySec: 5.4,
    firstLashSec: 1.5,
    lashReach: 12,
    lashRadius: 2.4,
    lashWarnSec: 1.4,
    lashHitSec: 0.6,
    /** Killed: it sinks back under the floor this long. */
    sinkSec: 0.8,
  },

  // ---- Durgan Riftsunder (brute) ----
  duel: {
    firstSec: 14,
    everySec: 45,
    countdownSec: 3,
    /** The bout ends the moment one stamina pool empties; if neither does in
     *  this long, whoever dealt MORE stamina damage wins (feedback round 6). */
    fightSec: 15,
    resultSec: 2,
    /** The ring: radius, and how far beside the boss it is drawn. */
    ringRadius: 3.6,
    ringOffset: 10,
    /** Where the ring goes first: this far from the boss (farthest tried
     *  first), on the side away from the group, so his splash never reaches
     *  a bout. Each duelist stands at least `ringMinBossDist` from him (his
     *  Seismic Stomp reaches 12) and `ringMinGroupDist` from the group (his
     *  Sweeping Arc reaches 9 round whoever he is hitting). Only when the
     *  room has no such spot does the ring fall back to `ringOffset` beside
     *  him (2026-12-13 bot test: a duelist at 10 yd died to the Arc). */
    ringDists: [15, 14, 13.5] as readonly number[],
    ringMinBossDist: 13,
    ringMinGroupDist: 10.5,
    /** Both duelists get the SAME stamina pool: this share of the mean of
     *  their two max-health pools. No class or role compensation of any kind. */
    staminaOfMeanMaxHp: 0.5,
    /** The ring is closed both ways: anyone else is thrown back out past the
     *  wall (a body this wide), with a flash at most every `repelFlashSec`. */
    outsiderBody: 0.6,
    repelFlashSec: 0.5,
    /** The winner's reward against the boss. */
    championDurationSec: 20,
    championDamageMult: 1.5,
    /** Whenever a bout is settled (a clean win or the timeout), BOTH duelists
     *  get this share of their max health back, so stepping out of the ring
     *  never leaves a hole to heal. */
    endHealShare: 0.2,
    /** Throwing is judged by ACTIVITY, never by damage dealt, so a healer
     *  against a damage dealer stays fair: a duelist FIGHTS when they were
     *  busy (casting, on the global cooldown, or within `hitCreditSec` of
     *  landing a hit on their rival) for at least `fightActiveShare` of the
     *  bout's elapsed fight time. Heals and shields on themself count. */
    fightActiveShare: 0.5,
    hitCreditSec: 1.5,
    /** A thrown duel (either duelist did not fight): BOTH are Humbled, so
     *  Durgan's hits (melee and kit) on them land for this much more, for
     *  this long, and he gains a stack of Scorn. The multiplier is the Dazed
     *  one he takes himself against a pillar (charge.dazedDamageTakenMult).
     *  A loser who fought pays nothing. */
    humbledDamageTakenMult: 1.25,
    humbledDurationSec: 20,
    /** Scorn: each stack adds this to everything Durgan deals, for the rest
     *  of the fight (Rift Fury's per-stack step), up to `scornMaxStacks`. */
    scornDmgPerStack: 0.1,
    scornMaxStacks: 5,
  },
  /** Durgan (B+): stone pillars rise round him at the pull; once every one is
   *  broken, a fresh set rises `respawnSec` later. */
  pillars: {
    count: 3,
    radius: 1.4,
    /** They stand at this distance band from him, at least `minSpacing` apart. */
    minDist: 7,
    maxDist: 12,
    minSpacing: 7,
    riseSec: 1.2,
    respawnSec: 6,
  },
  /** Durgan (B+): Riftsunder Charge. He marks a player, then rushes in a
   *  straight line; a pillar in the way stops him cold. */
  charge: {
    firstSec: 10,
    everySec: 22,
    /** The mark: he turns to track the prey, the lane locks at the end. */
    markSec: 2.5,
    /** The rush runs past the prey by this much, up to `maxLength`. */
    overshoot: 4,
    maxLength: 22,
    speed: 26,
    /** Anyone within this of the lane while he passes is trampled
     *  (Thunderhead's band, raised: dodgeable, never capped). */
    width: 1.6,
    min: 34,
    max: 48,
    /** A pillar in the lane: he slams into it, dazed and exposed. */
    dazeSec: 4,
    dazedDamageTakenMult: 1.25,
    /** The short recovery when the rush ends on open floor. */
    recoverSec: 0.6,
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
    /** No ally in reach and no echo either: the carrier hurls it at Kaelvyr.
     *  He is stunned, takes this share of his max health as frost, and the
     *  heart lodges in him for `lodgeSec` before it returns to the thrower. */
    hurl: { stunSec: 2, bossMaxHpShare: 0.015, lodgeSec: 6 },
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
    /** When an echo forms he blinks away from it in an ice burst, this far
     *  (fewer yards when the room is tight), so the two never overlap. */
    blinkDist: 9,
    minBlinkDist: 5,
    blinkSec: 0.5,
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
    /** A strand is sampled at this many points: every one must stand on open,
     *  flat floor on the boss's tier (never across stairs, steps or props). */
    floorSamples: 9,
    /** Max floor height change along a strand (yards). */
    maxRise: 0.08,
    /** Tries per strand before it is skipped. */
    attempts: 10,
    /** Touching a strand also snares the toucher: movement x `slowMult` for
     *  `slowSec` (the Lightning Tether's slow family, playtest round 4). */
    slowMult: 0.5,
    slowSec: 4,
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
    /** Claw: an add within range loses this share of its max health. In the
     *  Skeletal Curse it also rakes Ossenth himself (his target, or him when
     *  no add is in reach) for `bossMaxHpShare` (12 presses in
     *  a whole form). Reach is `range` or the player's own melee reach on that
     *  body, the larger. */
    claw: { cooldownSec: 1, range: 6, addMaxHpShare: 0.35, bossMaxHpShare: 0.002 },
    /** Bone Wall: an ally within range gains a shield of this share of THEIR max health. */
    wall: { cooldownSec: 8, range: 30, maxHpShare: 0.25, durationSec: 8 },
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
    /** Burst returns a skeleton to flesh early and heals the boss this share of
     *  his max health (one shade's worth), plus `burstHealStep` for every Burst
     *  already used in the same Divide. */
    burstHealShare: 0.02,
    burstHealStep: 0.02,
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
  /** Mavrok (B+): Forge Eruption. He slams the floor and parallel magma
   *  fissures crack across the room; after the telegraph they erupt. Stand
   *  between the lines. */
  eruption: {
    firstSec: 12,
    everySec: 24,
    /** The slam plus the glowing cracks: the whole telegraph. */
    crackSec: 3,
    eruptSec: 1,
    /** Parallel lines; the tempo slot (A, S) cracks one more. */
    lines: 3,
    tempoLines: 4,
    /** Centre-to-centre gap between lines; minus two half widths it is the
     *  safe strip a player stands in. */
    spacing: 7,
    halfWidth: 1.4,
    /** Each line runs up to this long, trimmed to the open floor. */
    length: 28,
    /** Dodgeable (Thunderhead's band), never capped... */
    min: 26,
    max: 36,
    /** ...and it spikes the victim's Forge Heat by this much. */
    heatSpike: 30,
  },
  /** Cinder Hail (B+, busy): Ignivar's Forge Judgment scaled to a rift room. He
   *  stops to call it; one safe circle (the shelter) opens within reach of
   *  every player, away from him, while fire meteors fall one after another
   *  across the room (each a telegraphed circle). When the bar ends a Forge
   *  Blast scorches everyone outside the shelter. */
  emberRain: {
    firstSec: 20,
    everySec: 34,
    /** The whole call: the bar the players have to reach the shelter in. */
    castSec: 7,
    /** The safe circle, its distance from him and its reach from every player
     *  (a run of about 2.5 s at normal speed). */
    shelterRadius: 4.5,
    shelterMinBossDist: 9,
    shelterReach: 18,
    /** Meteors per call; the tempo slot (A, S) drops two more. Each one is a
     *  telegraph `fallSec` long, the first `firstFallSec` in, the rest
     *  staggered up to the end of the bar. */
    meteors: 5,
    tempoMeteors: 7,
    meteorRadius: 3,
    meteorSpacing: 5.5,
    fieldRadius: 14,
    fallSec: 1.8,
    firstFallSec: 0.6,
    /** A meteor is dodgeable (Void Shards' band), never capped. */
    min: 24,
    max: 34,
    /** The blast is the whole room: capped below a one-shot (90% max HP),
     *  but heavy enough that standing outside is never worth it. */
    blast: { min: 40, max: 52 },
    blastSec: 0.9,
  },
} as const;

/** Names the kits put on bars, auras, combat log lines and the extra action.
 *  English source, re-localized on the client (src/ui/rift_boss_kit_i18n.ts). */
export const RIFT_KIT_NAMES = {
  selfMirror: 'Mirror of the Self',
  reflectionCollapse: 'Collapsing Reflection',
  reflectionBlow: 'Mirrored Blow',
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
  humbled: 'Humbled',
  scorn: "Durgan's Scorn",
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
  // playtest round: a second mechanic for every boss
  eruption: 'Forge Eruption',
  emberRain: 'Cinder Hail',
  forgeBlast: 'Forge Blast',
  charge: 'Riftsunder Charge',
  dazed: 'Dazed',
  skyStrike: 'Skyfall',
  corruptionPool: 'Corrupted Pool',
  // Display only (the key stays `tentacle`): 'Abyssal Tentacle' is a well known
  // RuneScape item (docs/design/naming-audit.md); the hoard's lash name is reused.
  tentacle: 'Abyssal Lash',
  heartHurl: 'Hurled Heart',
} as const;

/** Aura ids the kits stamp (stable, never localized). */
export const RIFT_KIT_AURA = {
  tetherSlow: 'rift_kit_tether_slow',
  corruption: 'rift_kit_corruption',
  champion: 'rift_kit_champion',
  humbled: 'rift_kit_humbled',
  scorn: 'rift_kit_scorn',
  softEnrage: 'rift_kit_rift_fury',
  duelHold: 'rift_kit_duel_watch',
  // phase 2
  frozenHeart: 'rift_kit_frozen_heart',
  skeleton: 'rift_kit_skeleton',
  skeletonDivide: 'rift_kit_skeleton_divide',
  boneWall: 'rift_kit_bone_wall',
  heat: 'rift_kit_forge_heat',
  // playtest round
  dazed: 'rift_kit_dazed',
  heartStun: 'rift_kit_heart_stun',
  // playtest round 4
  silkSnare: 'rift_kit_silk_snare',
} as const;
