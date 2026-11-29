// The Guardian of the Quench's leaf (docs/design/raid/smith_heart.md section
// 7.3): every id the fight's sim, its renderer, its HUD, its dev helpers and
// its tests key on, the per-difficulty rules, the tuning, and the pure
// template-id helpers of its encounter objects. No SimContext, no rng.
//
// EVERY number here is a SKETCH, unmeasured (the design doc's 7.3 table says
// so too): anchored to the Hammer Council's and the Breath's (level 20 elite,
// ten players, a measured bot raid of about 400 to 460 damage a second) and
// the level-20 cloth reference (about 1,135 to 1,345 health), to be
// calibrated with the meters harness before the raid ships.
//
// What every client reads (no wire or IWorld change; all of it rides
// existing entity fields):
//   - each player's cold: an aura on them whose `value` is the bar (0 to
//     100) and `value2` its trend (1 rising, -1 falling); the huddle's
//     warmth, the frozen, the brittle and the trapped are auras too;
//   - the ice: the cracks and the holes (objects, their radius in `scale`);
//   - the Smith's four blades (claim objects, their state in the template,
//     their place and facing on the entity), a slash's line (an object at its
//     blade, the way it runs in its facing, its state and length in the
//     template), a slash's mark (an aura: `value` its number, `value2` the
//     round's count);
//   - the shore ice raised round the lake (objects, combat walls once up);
//   - the guardian's bars (cast ids below), its awake marker and the
//     deepening cold's stacks (auras on it), the moments as `spellfx` cues;
//   - Living Rime on its carrier: a heal absorb whose `value` is what is left
//     to heal through and `value2` its whole, `remaining` the seconds before
//     it bursts; its slow is its own aura.

/** The guardian (template id, frozen: its death lights the Quench vein). */
export const QUENCH_GUARDIAN = 'heart_quench_guardian';
/** Her body's radius (yards; the template's bodyRadius): the column of her gown
 *  round her hips, the crown some eleven yards up since her own model
 *  (render/smith_heart_fx/quench_body_core.ts). Her fists settle the tank at its
 *  edge (3.5 yards off, not the scale's 8.8) and short-reach abilities reach
 *  her from it; plain melee keeps its own 5 yards from her pivot, already past
 *  this edge (player_attack_reach.ts bodyEdgeMeleeRange). The owner's online
 *  run of 2026-11-17 asked for it a little wider (2 to 2.35, +17.5 percent),
 *  so melee reaches her from a step further out. */
export const QUENCH_BODY_RADIUS = 2.35;

// ---- casts, auras, objects, cues --------------------------------------------------

/** The guardian's bars (and the damage names they carry). Tempering Strike
 *  stays the template's swing cleave (no bar). */
export const QUENCH_CASTS = {
  /** Quenching Breath: the frontal cone the tank turns from the raid (the
   *  content record's cone, encounter-driven: this fight starts it). */
  breath: 'heart_quenching_breath',
  /** At half health: it raises its arms and the four blades tear free. */
  wake: 'heart_quench_blades_wake',
  /** Mythic, at a quarter health: its arms raised while every blade hunts. */
  flurry: 'heart_quench_blades_hunt',
} as const;

/** The auras the fight puts on players and on the guardian. */
export const QUENCH_AURAS = {
  /** The cold bar: `value` 0 to 100, `value2` its trend (1 up, -1 down). */
  cold: 'heart_quench_cold',
  /** Standing in a huddle: the cold falls instead of rising. */
  warmth: 'heart_quench_warmth',
  /** The cold reached full: frozen solid (an unbreakable stun) until the
   *  ice shatters. */
  frozen: 'heart_quench_frozen',
  /** More damage taken: much more while frozen solid (its value the
   *  freeze's), then less for a while after the shatter (the brittle's). */
  brittle: 'heart_quench_brittle',
  /** Struck by a shatter's splash a moment ago: `value` the cold it added,
   *  `value2` the entity id of the player whose ice shattered (the client's
   *  shards fly from them; the player's own alert reads it). */
  splashed: 'heart_quench_splashed',
  /** Fallen through the ice: held in the water (a root), then climbing out. */
  trapped: 'heart_quench_trapped',
  /** On the guardian through phase 2: the four blades are awake. */
  awake: 'heart_quench_blades_awake',
  /** Marked for a slash: `value` its number in the round, `value2` the round's count. */
  marked: 'heart_quench_slash_mark',
  /** On the guardian: one stack per deepening of the cold (phase 2). */
  deepening: 'heart_quench_deepening',
  /** Living Rime: a heal absorb (`value` left to heal through, `value2` its
   *  whole), `remaining` the seconds before it bursts (quench_rime.ts). */
  rime: 'heart_quench_rime',
  /** Living Rime's slow on its carrier (`value` the speed multiplier). */
  rimeSlow: 'heart_quench_rime_slow',
  /** Rime-Tempered (quench_temper.ts): Tempering Strike's stacks on the tank
   *  (`stacks`, no limit; `value` the raise to the guardian's own
   *  auto-attacks on it, a `swing_vuln`; `value2` the
   *  tier's `temperCold`, `value3` its swap count). Each stack holds the
   *  tank's cold at least `temperCold` a stack. */
  tempered: 'heart_quench_tempered',
  /** On the guardian until her entrance has played (quench_intro.ts):
   *  `value` quench_intro_plan.ts QUENCH_INTRO_STAGES (frozen under the ice,
   *  or waking with the scene's clock in `remaining` and `duration`). */
  intro: 'heart_quench_intro',
} as const;

/** The fight's object templates (a radius or a reach rides `scale`). */
export const QUENCH_OBJECTS = {
  /** A crack under a lingering huddle: `<prefix><tenths>` of warning. */
  crackPrefix: 'sh_quench_crack_',
  /** A hole of freezing water (stays the rest of the fight). */
  hole: 'sh_quench_hole',
  /** One of the Smith's four blades: `<prefix><state>` (bladeTemplate). */
  bladePrefix: 'sh_quench_blade_',
  /** A slash's line, from its blade along the entity's facing (laneTemplate). */
  lanePrefix: 'sh_quench_lane_',
  /** The shore ice: rising (no wall yet), then up (a combat wall). */
  rimRise: 'sh_quench_rim_rise',
  rim: 'sh_quench_rim',
} as const;

/** Dev-only presentation triggers (spellfx 'nova' on the guardian, emitted
 *  only by a dev verb, never by the fight): her death replayed on her living
 *  body (`/dev heart quench death`; the renderer's QuenchDeathFx plays the
 *  scene, smith_heart_fx/quench_death_core.ts, and claims the cue). */
export const QUENCH_DEV_CUES = {
  deathReplay: 'heart_quench_death_replay',
} as const;

/** The spellfx ability ids of the fight's moments. */
export const QUENCH_CUES = {
  /** A player freezes solid (spellfx 'nova' on them). */
  freeze: 'heart_quench_freeze',
  /** The ice round a frozen player shatters (spellfxAt 'burst', radius =
   *  the splash). */
  shatter: 'heart_quench_shatter',
  /** A hole opens (spellfxAt 'burst', radius = the hole). */
  hole: 'heart_quench_hole',
  /** A player falls through the ice (spellfx 'nova' on them). */
  plunge: 'heart_quench_plunge',
  /** A trapped player climbs out on the edge (spellfx 'nova' on them). */
  climb: 'heart_quench_climb',
  /** The four blades tear free and stand (spellfx 'nova' on the guardian). */
  wake: 'heart_quench_wake',
  /** A blade flies its line (spellfxAt at the line's middle). */
  cross: 'heart_quench_cross',
  /** The shore ice heaves up round the lake (spellfx 'nova' on the guardian). */
  rim: 'heart_quench_rim',
  /** The fight is over: the shore ice falls and the lake refreezes whole
   *  (spellfx 'nova' on the guardian). */
  thaw: 'heart_quench_thaw',
  /** Tempering Strike read before it lands (spellfx 'windup' on the guardian):
   *  her next landed swing is the cleave and it comes in `strikeWindup`
   *  seconds, so her fists rise over her head now and slam on it. A
   *  presentation cue only (quench_strike_windup.ts); the cleave's own cue
   *  stays the template's on the hit. */
  strikeReady: 'heart_quench_strike_ready',
  /** The cued cleaving swing resolved WITHOUT the cleave (dodged, parried or
   *  missed: the count waits), spellfx 'windup' on the guardian: her raised
   *  fists come down as a plain swing, never the slam (quench_strike_windup.ts).
   *  Presentation only. */
  strikeSpent: 'heart_quench_strike_spent',
  /** The rime cracks a player's immunity (an Ice Block's stasis) as they
   *  freeze or shatter: the cold bites through (spellfx 'nova' on them). */
  bite: 'heart_quench_bite',
  /** Living Rime closes on a player (spellfx 'nova' on them, from the
   *  guardian; also when it leaps to a new carrier on Heroic and Mythic). */
  rime: 'heart_quench_rime',
  /** Living Rime healed through in time: the crust falls away (spellfx 'nova'
   *  on its carrier). */
  rimeBreak: 'heart_quench_rime_break',
  /** Living Rime not healed through: its carrier freezes and the cold bursts
   *  round them (spellfxAt 'burst', radius = the burst's). */
  rimeBurst: 'heart_quench_rime_burst',
} as const;

/** The damage and aura names (combat log, floating text, the buff bar;
 *  re-localized by src/ui/sim_i18n.ts through the mechanic reverse map). */
export const QUENCH_NAMES = {
  cold: 'Quenching Cold',
  warmth: 'Huddled Warmth',
  frozen: 'Encased in Rime',
  shatter: 'Shattering Cold',
  brittle: 'Frost-Brittle',
  splashed: 'Rime Splash',
  water: 'Freezing Water',
  trapped: 'Under the Ice',
  breath: 'Quenching Breath',
  wake: 'The Blades Wake',
  awake: 'The Blades Awake',
  cross: 'Crossing Blade',
  deepening: 'Deepening Cold',
  crack: 'Groaning Ice',
  hole: 'Open Water',
  blade: "Smith's Blade",
  rim: 'Shore Ice',
  rime: 'Living Rime',
  /** Tempering Strike's stacks on the tank (quench_temper.ts; IP-checked
   *  2026-11-16, docs/design/naming-audit.md). */
  tempered: 'Rime-Tempered',
  /** The swing cleave itself (the template's arcCleave name): its frost
   *  blow on the tank it tempers is dealt under this name (quench_temper.ts). */
  strike: 'Tempering Strike',
  /** Healing received lowers the receiver's cold (quench_life_warmth.ts):
   *  a fight rule, named on the cold's tooltip and in the guide. */
  lifeWarmth: 'Living Warmth',
} as const;

// ---- difficulty -----------------------------------------------------------------------

/** The fight's difficulty. Each tier is one QUENCH_DIFFICULTY row; mythic is
 *  a dev-switched prototype (quench.ts setQuenchDevTier): a mythic-only
 *  mechanic is one more field here and its own module, never a branch on a
 *  tier's name. */
export type QuenchDifficulty = 'normal' | 'heroic' | 'mythic';

export interface QuenchDifficultyRules {
  /** Every mechanic's damage, on top of the claim's own multiplier. */
  damageMult: number;
  /** The boss's own swing (its weapon, so its swing cleave too) against the
   *  template's, set at the pull (tier_swing.ts). The template swing is one
   *  for every tier, so each tier's raise lives here (the pass of 2026-11-16). */
  swingMult: number;
  /** The boss's health pool against the template's, set at the pull
   *  (tier_health.ts). */
  healthMult: number;
  /** The shatter's own hit on the frozen player, on top of damageMult:
   *  Heroic's twice as hard (1.5 still let a raid that never huddled kill
   *  it), so a raid that never huddles bleeds out. */
  shatterMult: number;
  /** A shatter's splash: how far, and how much cold it adds. */
  splashR: number;
  splashCold: number;
  /** How many players a round of slashes marks, with two blades awake and with four. */
  slashMarksLake: number;
  slashMarksAwake: number;
  /** A mark's warning: seconds from its line showing to its blade flying. */
  slashAim: number;
  /** The last of `slashAim` (seconds): the line stops following its mark
   *  and locks, then the blade flies (`slashFly`). The team's playtest of
   *  2026-11-25 ("no time to dodge the sword"): 0.8 s on every tier left
   *  1.15 s from the lock to the strike; now the lock plus the flight is
   *  about 1.55 s on Normal, 1.35 s on Heroic and 1.25 s on Mythic (never
   *  under 1.1 s), and `slashAim` grew by the same so the line still follows
   *  its mark as long as it did. */
  slashLock: number;
  /** One blade makes the whole round, each slash from where the last ended. */
  slashChain: boolean;
  /** The Blades Hunt, the interphase at a quarter health (quench_flurry.ts). */
  flurry: boolean;
  /** Living Rime (quench_rime.ts): how many players it takes at once, the
   *  healing each must take to break it, whether a burst leaps to the
   *  nearest other player with a fresh one, and how many times as fast its
   *  carrier's cold rises while it holds (quench_cold.ts). */
  rimeTargets: number;
  rimeAbsorb: number;
  rimeLeap: boolean;
  rimeColdMult: number;
  /** Living Warmth (quench_life_warmth.ts): cold taken off per 1% of the
   *  receiver's maximum health healed (effective healing only). */
  lifeWarmth: number;
  /** Rime-Tempered (quench_temper.ts): the cold a stack holds the tank's bar
   *  at (at least), a stack's raise to the guardian's own auto-attacks on the
   *  tank (a `swing_vuln`, swing_stack.ts: no limit to the stacks), the
   *  stacks whose cold is the most the floor climbs to (Normal) or that
   *  freeze the tank solid (`temperFreezes`: Heroic and Mythic), the count
   *  the tanks are told to swap at (the alert, the bots). */
  temperCold: number;
  temperStep: number;
  temperMax: number;
  temperSwap: number;
  temperFreezes: boolean;
}

export const QUENCH_DIFFICULTY: Readonly<Record<QuenchDifficulty, QuenchDifficultyRules>> = {
  normal: {
    // The parse-calibrated pass of 2026-11-16: the bot raid took about 73
    // damage a second here against 165 to 190 on every other Normal fight,
    // so her swing, Quenching Breath, Crossing Blade and Freezing Water hit
    // harder (was 1; the asked 2.5 wiped the bot raid at 58 percent on 250 a
    // second; 2 the same day; 1.75 with the tank swap of 2026-11-16, the
    // tank now taking Rime-Tempered on top); the shatter only +15 percent
    // (1.75 x 0.657).
    damageMult: 1.75,
    swingMult: 1.75,
    // The pools of 2026-11-17 (real parses: a human raid of ten deals about
    // 1,400 DPS; Normal about 4 to 4.5 minutes of uptime, Heroic about 5,
    // Mythic about 7, the fight's own downtime counted; smith_heart.md).
    healthMult: 1,
    shatterMult: 1.15 / 1.75,
    splashR: 6,
    splashCold: 35,
    slashMarksLake: 1,
    slashMarksAwake: 2,
    slashAim: 3.4,
    slashLock: 1.2,
    slashChain: false,
    flurry: false,
    rimeTargets: 1,
    rimeAbsorb: 600,
    rimeLeap: false,
    rimeColdMult: 2,
    lifeWarmth: 0.5,
    // The swing stacks force the swap (2026-11-28); the cold floor still
    // stops at six stacks' worth (72), never a freeze on its own.
    temperCold: 12,
    temperStep: 0.5,
    temperMax: 6,
    temperSwap: 4,
    temperFreezes: false,
  },
  // Contagious cold: a shatter splashes further and harder.
  heroic: {
    // The pass of 2026-11-16: the raid's damage and her swing +25 percent
    // (1.25 to 1.5625), Shattering Cold where it was (2.5 in all, already
    // what kills most); its pool x2.0 to x2.17. The tank swap the same day:
    // every hit at least Normal's (1.75), the shatter still 2.5 in all.
    damageMult: 1.75,
    swingMult: 1.75,
    // 2.2 to 2.0 with the base raised to 112,000 (the balance pass of
    // 2026-11-12): about 6 to 7 minutes at human pace.
    // The pools of 2026-11-17 (real parses: a human raid of ten deals about
    // 1,400 DPS; Normal about 4 to 4.5 minutes of uptime, Heroic about 5,
    // Mythic about 7, the fight's own downtime counted; smith_heart.md).
    healthMult: 1.18,
    shatterMult: 2.5 / 1.75,
    splashR: 10,
    splashCold: 55,
    slashMarksLake: 2,
    slashMarksAwake: 3,
    slashAim: 2.7,
    slashLock: 1,
    slashChain: false,
    flurry: false,
    rimeTargets: 2,
    rimeAbsorb: 900,
    rimeLeap: true,
    // Two crusts that leap: a carrier's cold climbs half again, not double
    // (the owner's call of 2026-11-09).
    rimeColdMult: 1.5,
    lifeWarmth: 0.25,
    // The fifth stack freezes the tank solid. Swap at 3. 15 a stack (20 until
    // the bot raid of 2026-11-16: with Quenching Breath's +20 on top, a tank
    // at three froze before the swap could land).
    temperCold: 15,
    temperStep: 0.8,
    temperMax: 5,
    temperSwap: 3,
    temperFreezes: true,
  },
  // Every round one blade, slash after slash from where the last one ended.
  mythic: {
    // Heroic's numbers of 2026-11-16 (the heroic row whole).
    damageMult: 1.75,
    swingMult: 1.75,
    // The pools of 2026-11-17 (real parses: a human raid of ten deals about
    // 1,400 DPS; Normal about 4 to 4.5 minutes of uptime, Heroic about 5,
    // Mythic about 7, the fight's own downtime counted; smith_heart.md).
    healthMult: 1.65,
    // Heroic's doubled shatter (never softer than Heroic, 2026-11-12).
    shatterMult: 2.5 / 1.75,
    splashR: 10,
    splashCold: 55,
    slashMarksLake: 2,
    slashMarksAwake: 4,
    slashAim: 2.1,
    slashLock: 0.9,
    slashChain: true,
    flurry: true,
    // Heroic's rime, one more carrier (the decisions of 2026-11-09).
    rimeTargets: 3,
    rimeAbsorb: 900,
    rimeLeap: true,
    rimeColdMult: 1.5,
    lifeWarmth: 0.25,
    temperCold: 15,
    temperStep: 0.8,
    temperMax: 5,
    temperSwap: 3,
    temperFreezes: true,
  },
};

// ---- tuning (SKETCH, unmeasured) ------------------------------------------------------

export const QUENCH_TUNING = {
  // Frostbite: the cold bar. The team's pass of 2026-11-04 made it stickier
  // (was: full alone in 30 s, falling 6 a second in a huddle).
  coldMax: 100,
  /** Alone, the bar fills in about 24 s. */
  coldRise: 100 / 24,
  /** In a huddle (2 or more others within warmR), it falls this fast. */
  coldFall: 4,
  warmR: 6,
  warmNeed: 2,
  /** At full: frozen this long (was 4 s), taking `frozenPct` more damage
   *  from everything, then the shatter. */
  freezeSeconds: 6,
  frozenPct: 1,
  /** The shatter's hit (was 220 to 260): never lethal alone on Normal for a
   *  topped-up level-20 cloth wearer (about 1,135 health). */
  shatterMin: 360,
  shatterMax: 400,
  /** After the shatter: more damage taken for a while (was 20%). While it
   *  lasts a splash never takes the player past brittleSplashCap (a chain
   *  stays bounded: seconds alone before it can freeze them again). */
  brittleSeconds: 15,
  brittlePct: 0.3,
  brittleSplashCap: 80,
  /** How long a splash's mark stays on the player it struck. */
  splashMarkSeconds: 2.5,
  /** Cold a hit adds: the guardian's breath, a slash, a fall through the ice. */
  breathCold: 20,
  crossCold: 20,
  plungeCold: 30,
  // The ice (phase 1 and 2).
  /** A huddle lingering on one spot (its middle within strainJoin of where
   *  it began) for strainLinger seconds cracks the ice there; an unloaded
   *  spot heals at strainHeal a second. */
  strainJoin: 4,
  strainLinger: 8,
  strainHeal: 0.5,
  crackWarn: 2.5,
  holeR: 3.5,
  /** At most this many holes: past it the oldest skins over. */
  holeMax: 30,
  /** A body falls in this far inside a hole's rim. */
  holeMargin: 0.3,
  plungeMin: 150,
  plungeMax: 180,
  trapSeconds: 4,
  trapTick: 1,
  trapMin: 100,
  trapMax: 120,
  /** Out on the edge this far past the rim; then this long before the
   *  water can take them again. */
  climbOut: 1.0,
  climbGrace: 1.5,
  // Quenching Breath (encounter-driven: the content record holds the look's
  // numbers; these are the fight's clock).
  breathFirst: 6,
  breathEvery: 14,
  breathCast: 2.5,
  breathRange: 22,
  breathArcDeg: 70,
  breathMin: 240,
  breathMax: 280,
  // At half health: the blades wake.
  wakeAt: 0.5,
  wakeCast: 4,
  /** Tempering Strike: the template's swing cleave (every 4th landed swing,
   *  its arc and reach; content/smith_heart.ts reads these). */
  strikeEvery: 4,
  strikeArcDeg: 100,
  strikeRange: 8,
  /** Seconds before the cleaving swing her wind-up is cued (the body's
   *  StrikeWind clip slams one second in). */
  strikeWindup: 1,
  /** Rime-Tempered's life: each Tempering Strike refreshes it, so a tank the
   *  guardian stops striking loses every stack this long after the last
   *  (a strike lands about every 10 s). */
  temperSeconds: 25,
  /** Tempering Strike's own frost blow on the tank it tempers (before the
   *  tier's damageMult; a named blow, so the Rime-Tempered stacks, which raise
   *  only her auto-attacks, never raise it). The
   *  cleave's arc only strikes the OTHER players in front of her, so before
   *  this the tank took the plain swing and the stack alone; the dev parses
   *  of 2026-11-25 had the tank taking 60 to 75 percent of a similarly
   *  geared normal Crucible tank's damage, the gap all in tank abilities. */
  temperHitMin: 210,
  temperHitMax: 250,
  // Phase 2: the deepening cold (the soft enrage).
  deepenEvery: 20,
  deepenStep: 0.1,
  // The slashes: seconds to the first after a wake, between rounds with two blades
  // and with four, the line's lock before the blade flies, the flight, the breath
  // between two slashes, how far in from the shore ice the line stops, its shortest,
  // its half width, its hit.
  slashFirst: 8,
  slashAfterWake: 6,
  // The team's review of 2026-11-17: about half the wait it was (20 and 15 s),
  // and quicker as the guardian weakens (slashEvery: a soft enrage, down to
  // `slashPaceMin` of the wait at no health).
  slashEveryLake: 10,
  slashEveryAwake: 7.5,
  slashPaceMin: 0.6,
  slashFly: 0.35,
  slashGap: 0.6,
  slashRimMargin: 2,
  slashMinLength: 4,
  laneHalf: 1.8,
  crossMin: 300,
  crossMax: 350,
  // Mythic's interphase: at what health, how long, its line's warning, the seconds
  // between two slashes at its start and at its end.
  flurryAt: 0.25,
  flurrySeconds: 20,
  flurryAim: 1,
  flurryGapStart: 1.5,
  flurryGapEnd: 1,
  // Living Rime (the owner's review of 2026-11-09): its first, its every, how
  // long the raid has to heal it through, its slow (a speed multiplier) and
  // its burst's reach (the cold it adds is the tier's splashCold, how much
  // faster its carrier's cold rises the tier's rimeColdMult).
  rimeFirst: 12,
  rimeEvery: 25,
  rimeSeconds: 10,
  rimeSlow: 0.7,
  rimeBurstR: 6,
  // The shore ice.
  rimRise: 2.5,
  /** Seconds of plain melee after a bar lands before the next begins. */
  barGap: 1.2,
} as const;

// ---- pure helpers ---------------------------------------------------------------------

/** A slash's flight at linear fraction `k` (0..1) of its time: eased in and
 *  out, so the sim's blade, the line's hits and the painter's blade all ride
 *  one curve. Pure. */
export function slashEase(k: number): number {
  const c = Math.max(0, Math.min(1, k));
  return c * c * (3 - 2 * c);
}

/** The cold's rise multiplier with `stacks` of the deepening cold. */
export function deepenMult(stacks: number): number {
  return 1 + QUENCH_TUNING.deepenStep * Math.max(0, stacks);
}

/** One second of the cold: how far it moves for a player with `others`
 *  warm neighbours (the rise times the deepening; the fall flat). */
export function coldStep(others: number, mult = 1): number {
  const T = QUENCH_TUNING;
  return others >= T.warmNeed ? -T.coldFall : T.coldRise * mult;
}

/** Rime-Tempered's stacks among `auras` (0 without it). Pure. */
export function temperStacks(auras: readonly { id: string; stacks?: number }[]): number {
  const a = auras.find((x) => x.id === QUENCH_AURAS.tempered);
  return a ? Math.max(1, a.stacks ?? 1) : 0;
}

/** The cold a body wearing `auras` has its bar held at (at least) by its
 *  Rime-Tempered stacks, `perStack` a stack (the tier's temperCold), counting
 *  at most `maxStacks` of them (the tier's temperMax: the stacks themselves
 *  have no limit, the floor does). Pure. */
export function temperFloor(
  auras: readonly { id: string; stacks?: number }[],
  perStack: number,
  maxStacks = Number.POSITIVE_INFINITY,
): number {
  return Math.min(QUENCH_TUNING.coldMax, Math.min(maxStacks, temperStacks(auras)) * perStack);
}

/** A small integer hash (no rng in a pick). */
export function quenchHash(a: number, b: number): number {
  let h = (Math.imul(a | 0, 0x3c6ef372) ^ Math.imul(b | 0, 0x1b873593)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

// ---- object templates (pure) ----------------------------------------------------------

const tenthsOf = (seconds: number): number => Math.max(0, Math.round(seconds * 10));

/** A crack's template: its warning's length. */
export function crackTemplate(seconds: number): string {
  return `${QUENCH_OBJECTS.crackPrefix}${tenthsOf(seconds)}`;
}

/** A crack template's warning seconds, or null. */
export function crackOf(templateId: string): number | null {
  if (!templateId.startsWith(QUENCH_OBJECTS.crackPrefix)) return null;
  const t = Number(templateId.slice(QUENCH_OBJECTS.crackPrefix.length));
  return Number.isInteger(t) && t >= 0 ? t / 10 : null;
}

/** A blade's states: sunk in the lake, waking (tearing free), floating
 *  upright, flying (a slash). */
export type QuenchBladeState = 'sunk' | 'wake' | 'float' | 'fly';
const BLADE_STATES: readonly QuenchBladeState[] = ['sunk', 'wake', 'float', 'fly'];

export function bladeTemplate(state: QuenchBladeState): string {
  return `${QUENCH_OBJECTS.bladePrefix}${state}`;
}

export function bladeStateOf(templateId: string): QuenchBladeState | null {
  if (!templateId.startsWith(QUENCH_OBJECTS.bladePrefix)) return null;
  const s = templateId.slice(QUENCH_OBJECTS.bladePrefix.length) as QuenchBladeState;
  return BLADE_STATES.includes(s) ? s : null;
}

/** A slash's line: its warning, then the flight. */
export type QuenchLaneState = 'warn' | 'fly';

/** A line's template: its state, that state's seconds, its length in whole yards
 *  (the sim rounds the line to a whole length, so both read the same one) and
 *  the warning's locked last stretch (seconds: the tier's slashLock, so every
 *  client draws and sounds the lock where the sim takes it; 0 in flight). */
export function laneTemplate(
  state: QuenchLaneState,
  seconds: number,
  length: number,
  lock = 0,
): string {
  return `${QUENCH_OBJECTS.lanePrefix}${state}_${tenthsOf(seconds)}_${Math.round(length)}_${tenthsOf(lock)}`;
}

export function laneOf(
  templateId: string,
): { state: QuenchLaneState; seconds: number; length: number; lock: number } | null {
  if (!templateId.startsWith(QUENCH_OBJECTS.lanePrefix)) return null;
  const [state, t, l, k] = templateId.slice(QUENCH_OBJECTS.lanePrefix.length).split('_');
  if (state !== 'warn' && state !== 'fly') return null;
  const n = Number(t);
  const length = Number(l);
  if (!Number.isInteger(n) || n < 0 || !Number.isInteger(length) || length < 0) return null;
  // The lock rides a fourth field (an older template without one: none).
  const kt = k === undefined ? 0 : Number(k);
  if (!Number.isInteger(kt) || kt < 0) return null;
  return { state, seconds: n / 10, length, lock: Math.min(n, kt) / 10 };
}

/** The wait between two rounds of slashes (seconds) with `half`'s blades
 *  awake at `hpFrac` of the guardian's health: the half's wait at full
 *  health, quickening linearly to `slashPaceMin` of it at none (the team's
 *  review of 2026-11-17: the blades move far more, faster on lower health). */
export function slashEvery(half: 'lake' | 'wake' | 'awake', hpFrac: number): number {
  const T = QUENCH_TUNING;
  const base = half === 'lake' ? T.slashEveryLake : T.slashEveryAwake;
  const k = Math.max(0, Math.min(1, hpFrac));
  return base * (T.slashPaceMin + (1 - T.slashPaceMin) * k);
}
