// The Smith's Heart journal (data-as-code): the raid's five encounters in
// route order, the Hammer Council (Hrothmar and Velmira on one page), Aerwyn,
// Aurora, Ignazhar and Ashgrand, on Normal and Heroic (Mythic's own rules, the
// council's Soul in the Stone and the final boss's hidden phase, are left to
// the window's Mythic panel). Every number is read from the encounters' own
// tuning (src/sim/encounters/smith_heart/*_ids.ts and the boss templates in
// src/sim/content/smith_heart.ts) and resolved per tier the way the raid's
// aura tooltips resolve it (../../heart_tier_damage.ts): each fight rolls its
// tuned range and multiplies it by its own difficulty row's factor, the
// lethal punishments by the row's `punishMult`. The rules each line states
// are the encounter modules' (council*.ts, breath*.ts, quench*.ts, heat*.ts,
// final*.ts, hard_enrage.ts, tank_buster.ts).

import { SMITH_HEART_DUNGEON, SMITH_HEART_MOBS } from '../../../sim/content/smith_heart';
import {
  BREATH_CASTS,
  BREATH_DIFFICULTY,
  BREATH_GUARDIAN,
  BREATH_KNOT,
  BREATH_NAMES,
  BREATH_TUNING,
} from '../../../sim/encounters/smith_heart/breath_ids';
import {
  ISLE_CASTS,
  ISLE_MOBS,
  ISLE_NAMES,
  ISLE_TIERS,
  ISLE_TUNING,
} from '../../../sim/encounters/smith_heart/breath_isle_ids';
import {
  COUNCIL_CASTS,
  COUNCIL_DIFFICULTY,
  COUNCIL_GUARDIAN,
  COUNCIL_NAMES,
  COUNCIL_SEAM_SINGER,
  COUNCIL_TUNING,
} from '../../../sim/encounters/smith_heart/council_ids';
import {
  type DodgeKind,
  type DodgeTierRules,
  dodgeTierMid,
  dodgeTierRange,
} from '../../../sim/encounters/smith_heart/dodge_tiers';
import {
  ELEMENT_DIFFICULTY,
  ELEMENT_NAMES,
  ELEMENT_TUNING,
} from '../../../sim/encounters/smith_heart/final_elements_ids';
import {
  FINAL_BOSS,
  FINAL_CASTS,
  FINAL_DIFFICULTY,
  FINAL_NAMES,
  FINAL_OVERLOAD,
  FINAL_TUNING,
  pulseScale,
} from '../../../sim/encounters/smith_heart/final_ids';
import {
  FINAL_ADD_MOBS,
  FINAL_PHASE_CASTS,
  FINAL_PHASE_DIFFICULTY,
  FINAL_PHASE_NAMES,
  FINAL_PHASES,
} from '../../../sim/encounters/smith_heart/final_phase_ids';
import {
  HARD_ENRAGE_NAMES,
  HARD_ENRAGE_SECONDS,
  HARD_ENRAGE_TUNING,
  type HeartEnrageBoss,
} from '../../../sim/encounters/smith_heart/hard_enrage_ids';
import {
  dodgeMid,
  HEAT_CASTS,
  HEAT_DIFFICULTY,
  HEAT_GUARDIAN,
  HEAT_NAMES,
  HEAT_TUNING,
} from '../../../sim/encounters/smith_heart/heat_ids';
import {
  QUENCH_CASTS,
  QUENCH_DIFFICULTY,
  QUENCH_GUARDIAN,
  QUENCH_NAMES,
  QUENCH_TUNING,
} from '../../../sim/encounters/smith_heart/quench_ids';
import { tierRange, tierValue } from '../../heart_tier_damage';
import type { TranslationKey } from '../../i18n';
import type {
  DungeonJournalDef,
  JournalBossDef,
  JournalChipDef,
  JournalDifficulty,
  JournalPhaseDef,
  JournalValues,
} from '../journal_view';

const k = (suffix: string): TranslationKey => `bossJournal.smithHeart.${suffix}` as TranslationKey;
const cast = (id: string): TranslationKey => `abilityUi.cast.${id}` as TranslationKey;
/** The tank buster alert's names (hud_chrome.ts tankBuster): the guide and the
 *  alert name a swingless buster the same. */
const buster = (key: string): TranslationKey => `hudChrome.tankBuster.${key}` as TranslationKey;

type Tier = JournalDifficulty;

/** A mechanic's damage labels (its `hits`) read off a boss template's own
 *  fields, a field the template lacks dropped. */
function named(...labels: readonly (string | undefined)[]): readonly string[] {
  return labels.filter((label): label is string => label !== undefined);
}

/** One value set per tier. */
function tiers(at: (tier: Tier) => JournalValues): Readonly<Record<Tier, JournalValues>> {
  return { normal: at('normal'), heroic: at('heroic') };
}

/** A tuned range at a tier's factor as `min`/`max` (the two-tier compare reads
 *  these), rounded the way every Smith's Heart fight rolls it. */
function span(min: number, max: number, mult: number): JournalValues {
  return { min: tierValue(min, mult), max: tierValue(max, mult) };
}

/** A dodgeable hit's range on a tier as the fight rolls it (dodge_tiers.ts
 *  rollDodgeTier): the tier's dodge row (a strike, or a burn's one tick of
 *  `tick` seconds, at a factor of one) or, on a tier with none (Normal), the
 *  tuned range at `mult`; under `<prefix>Min/Max` (`min`/`max` with no
 *  prefix). */
function dodgeSpan(
  row: DodgeTierRules | null,
  kind: DodgeKind,
  min: number,
  max: number,
  mult: number,
  tick = 1,
  prefix = '',
): JournalValues {
  const r = dodgeTierRange(row, kind, tick);
  const [lo, hi, m] = r ? [r[0], r[1], 1] : [min, max, mult];
  return prefix ? tierRange(prefix, lo, hi, m) : span(lo, hi, m);
}

/** Forge-Fury, the raid's hard enrage: Heroic only, so its section is absent
 *  on Normal (a phase with no mechanic left is dropped). */
function forgeFury(boss: HeartEnrageBoss): JournalPhaseDef {
  const minutes = (HARD_ENRAGE_SECONDS[boss].heroic ?? 0) / 60;
  const E = HARD_ENRAGE_TUNING;
  return {
    id: 'forge-fury',
    nameKey: k('common.furyPhaseName'),
    summaryKey: k('common.furyPhaseSummary'),
    values: { minutes },
    mechanics: [
      {
        id: 'forge-fury',
        iconId: 'dgn_heart_forge_fury',
        hits: [HARD_ENRAGE_NAMES.fury],
        nameKey: k('common.furyName'),
        summaryKey: k('common.furySummary'),
        responseKey: k('common.furyResponse'),
        roles: ['all'],
        flags: ['deadly'],
        availability: 'heroic',
        values: {
          minutes,
          warn: E.warnLead,
          every: E.pulseEvery,
          share: E.pulseShare,
          share2: E.pulseShare * 2,
          kill: E.killPulse,
        },
        percentValues: ['share', 'share2'],
      },
    ],
  };
}

const heroicMinutes = (boss: HeartEnrageBoss): number =>
  (HARD_ENRAGE_SECONDS[boss].heroic ?? 0) / 60;

/** The banner chip naming the Heroic hard enrage (Heroic only). */
function enrageChip(boss: HeartEnrageBoss): JournalChipDef {
  return {
    key: k('common.chipEnrage'),
    values: { minutes: heroicMinutes(boss) },
    availability: 'heroic',
  };
}

// ---- the Hammer Council ------------------------------------------------------------------

const CD = COUNCIL_DIFFICULTY;
const CT = COUNCIL_TUNING;
const CC = COUNCIL_CASTS;
const HAMMERFALL = SMITH_HEART_MOBS[COUNCIL_GUARDIAN]?.arcCleave;
/** Mountain's Wrath on a tier, rounded in the fight's two steps
 *  (council_wrath.ts: the punishment roll, then the tier's Wrath factor). */
const wrath = (value: number, tier: Tier): number =>
  tierValue(tierValue(value, CD[tier].punishMult), CD[tier].wrathMult);
/** Narrow Shelter's hit on each player behind a crowded pillar as a share of
 *  the tier's Wrath (council_wrath.ts landWrath; the lines say "{share} of
 *  the blast"): its crowdShare with no dodge row (Normal), else its dodge
 *  strike's middle against the Wrath's middle. */
const crowdShare = (t: Tier): number => {
  const mid = dodgeTierMid(CD[t].dodge, 'strike');
  return mid === null
    ? CD[t].crowdShare
    : mid / ((wrath(CT.wrathMin, t) + wrath(CT.wrathMax, t)) / 2);
};
/** A council strike's range on a tier (council_scope.ts strikeRoll). */
const councilStrike = (t: Tier, min: number, max: number): JournalValues =>
  dodgeSpan(CD[t].dodge, 'strike', min, max, CD[t].damageMult);
/** A council burn's tick range on a tier (council_scope.ts burnRoll). */
const councilBurn = (t: Tier, min: number, max: number, tick: number): JournalValues =>
  dodgeSpan(CD[t].dodge, 'burn', min, max, CD[t].damageMult, tick);

const COUNCIL: JournalBossDef = {
  mobId: COUNCIL_GUARDIAN,
  members: [COUNCIL_GUARDIAN, COUNCIL_SEAM_SINGER],
  nameKey: k('council.pageName'),
  rank: 'boss',
  taglineKey: k('council.tagline'),
  chips: [
    { key: k('council.chipBosses'), values: { count: 2 } },
    { key: k('council.chipTogether'), values: { arrive: CT.furyArrive } },
    { key: k('common.chipTankSwap') },
    enrageChip('council'),
  ],
  overviewKey: k('council.overview'),
  phases: [
    {
      id: 'hrothmar',
      nameKey: k('council.phaseHammerName'),
      summaryKey: k('council.phaseHammerSummary'),
      values: { energy: CT.energyMax, fill: CT.energyFillSeconds },
      mechanics: [
        {
          id: 'mountains-wrath',
          iconId: 'dgn_heart_wrath',
          hits: [COUNCIL_NAMES.wrath, COUNCIL_NAMES.echo],
          nameKey: cast(CC.wrath),
          castId: CC.wrath,
          summaryKey: {
            normal: k('council.wrathSummary'),
            heroic: k('council.wrathHeroicSummary'),
          },
          responseKey: k('council.wrathResponse'),
          roles: ['all'],
          flags: ['deadly', 'important'],
          values: { cast: CT.wrathCast },
          difficultyValues: tiers((t) => ({
            min: wrath(CT.wrathMin, t),
            max: wrath(CT.wrathMax, t),
            limit: CD[t].pillarLimit ?? 0,
            share: crowdShare(t),
          })),
          percentValues: ['share'],
          compare: true,
        },
        {
          id: 'wrath-enrage',
          iconId: 'dgn_heart_soft_enrage',
          nameKey: k('common.softEnrageName'),
          summaryKey: k('council.enrageSummary'),
          responseKey: k('council.enrageResponse'),
          roles: ['all'],
          flags: ['important'],
          values: {
            mult: CT.enrageFillMult,
            cycle: Math.round(CT.energyFillSeconds / CT.enrageFillMult + CT.wrathCast),
          },
          difficultyValues: tiers((t) => ({ wraths: CD[t].enrageAfterWraths })),
        },
        {
          id: 'hammers-weight',
          iconId: 'dgn_heart_hammers_weight',
          nameKey: cast(CC.weight),
          hits: [COUNCIL_NAMES.weight],
          castId: CC.weight,
          summaryKey: k('council.weightSummary'),
          responseKey: k('council.weightResponse'),
          roles: ['tank', 'healer'],
          flags: ['important'],
          values: {
            every: CT.weightEvery,
            cast: CT.weightCast,
            taken: CT.weightTaken,
            seconds: CT.weightSeconds,
          },
          // The blow against the boss's own swing on that tier (council_wrath.ts
          // landWeight: weightMult times the tier's damage over its swing factor).
          difficultyValues: tiers((t) => ({
            mult: (CT.weightMult * CD[t].damageMult) / CD[t].swingMult,
          })),
          percentValues: ['taken'],
        },
        {
          id: 'hammerfall',
          iconId: 'dgn_heart_hammerfall',
          hits: named(HAMMERFALL?.name),
          nameKey: k('council.hammerfallName'),
          summaryKey: k('council.hammerfallSummary'),
          responseKey: k('council.hammerfallResponse'),
          roles: ['tank', 'damage'],
          values: {
            every: HAMMERFALL?.every ?? 0,
            arc: HAMMERFALL?.arcDeg ?? 0,
            range: HAMMERFALL?.range ?? 0,
            share: HAMMERFALL?.mult ?? 0,
          },
          percentValues: ['share'],
        },
        {
          id: 'mountains-rush',
          iconId: 'dgn_heart_rush',
          hits: [COUNCIL_NAMES.rush, COUNCIL_NAMES.collapse],
          nameKey: cast(CC.rush),
          castId: CC.rush,
          summaryKey: k('council.rushSummary'),
          responseKey: k('council.rushResponse'),
          roles: ['all'],
          flags: ['important'],
          values: {
            every: CT.rushEvery,
            cast: CT.rushCast,
            knock: CT.rushKnockback,
            stun: CT.rushStunSeconds,
            exposed: CT.rushExposed,
            exposedSeconds: CT.rushExposedSeconds,
          },
          difficultyValues: tiers((t) => councilStrike(t, CT.rushMin, CT.rushMax)),
          percentValues: ['exposed'],
          compare: true,
        },
        {
          id: 'cursed-pillar',
          iconId: 'dgn_heart_cursed_pillar',
          hits: [COUNCIL_NAMES.cursed],
          nameKey: k('council.cursedName'),
          summaryKey: k('council.cursedSummary'),
          responseKey: k('council.cursedResponse'),
          roles: ['healer', 'damage'],
          values: { every: CT.cursedPulseEvery },
          difficultyValues: tiers((t) =>
            span(CD[t].cursedPulseMin, CD[t].cursedPulseMax, CD[t].damageMult),
          ),
          compare: true,
        },
      ],
    },
    {
      id: 'velmira',
      nameKey: k('council.phaseSingerName'),
      summaryKey: k('council.phaseSingerSummary'),
      mechanics: [
        {
          id: 'wake-the-stone',
          iconId: 'dgn_heart_wake_stone',
          hits: [COUNCIL_NAMES.wake],
          nameKey: cast(CC.wake),
          castId: CC.wake,
          summaryKey: k('council.wakeSummary'),
          responseKey: k('council.wakeResponse'),
          roles: ['damage', 'all'],
          flags: ['interruptible', 'important'],
          values: {
            every: CT.wakeEvery,
            after: CT.wakeAfterWrath,
            cast: CT.wakeCast,
            mark: CT.wakeMarkSeconds,
            radius: CT.riseKnockRadius,
          },
          difficultyValues: tiers((t) => ({
            marks: CD[t].wakeMarks,
            ...councilStrike(t, CT.riseMin, CT.riseMax),
          })),
          compare: true,
        },
        {
          id: 'stone-thrum',
          iconId: 'dgn_heart_stone_thrum',
          hits: [COUNCIL_NAMES.risenPulse],
          nameKey: k('council.thrumName'),
          summaryKey: k('council.thrumSummary'),
          responseKey: k('council.thrumResponse'),
          roles: ['healer', 'damage'],
          values: { every: CT.risenPulseEvery },
          difficultyValues: tiers((t) =>
            span(CD[t].risenPulseMin, CD[t].risenPulseMax, CD[t].damageMult),
          ),
          compare: true,
        },
        {
          id: 'restless-stone',
          iconId: 'dgn_heart_restless_stone',
          hits: [COUNCIL_NAMES.pulse],
          nameKey: k('council.restlessName'),
          summaryKey: k('council.restlessSummary'),
          responseKey: k('council.restlessResponse'),
          roles: ['all'],
          availability: 'heroic',
          values: {
            every: CT.pulseEvery,
            reach: CT.pulseReach,
            ...councilBurn('heroic', CT.pulseMin, CT.pulseMax, CT.pulseEvery),
          },
        },
        {
          id: 'falling-rock',
          iconId: 'dgn_heart_falling_rock',
          hits: [COUNCIL_NAMES.rock, COUNCIL_NAMES.rockTremor],
          nameKey: cast(CC.rock),
          castId: CC.rock,
          summaryKey: k('council.rockSummary'),
          responseKey: k('council.rockResponse'),
          roles: ['all'],
          flags: ['important'],
          values: {
            every: CT.rockEvery,
            mark: CT.rockMarkSeconds,
            radius: CT.rockRadius,
            soakers: CT.rockMinSoakers,
            penalty: CT.rockPenaltyMult - 1,
          },
          difficultyValues: tiers((t) => ({
            total: tierValue(CT.rockTotal, CD[t].punishMult),
            ...tierRange('tremor', CT.rockTremorMin, CT.rockTremorMax, CD[t].punishMult),
          })),
          percentValues: ['penalty'],
        },
        {
          id: 'seam-bolt',
          iconId: 'dgn_heart_seam_bolt',
          hits: [COUNCIL_NAMES.bolt],
          nameKey: cast(CC.bolt),
          castId: CC.bolt,
          summaryKey: k('council.boltSummary'),
          responseKey: k('council.boltResponse'),
          roles: ['damage'],
          flags: ['interruptible'],
          values: { every: CT.boltEvery, cast: CT.boltCast },
          difficultyValues: tiers((t) => span(CT.boltMin, CT.boltMax, CD[t].damageMult)),
          compare: true,
        },
        {
          id: 'song-of-the-seam',
          iconId: 'dgn_heart_song',
          hits: [COUNCIL_NAMES.endlessSong],
          nameKey: cast(CC.song),
          castId: CC.song,
          summaryKey: {
            normal: k('council.songSummary'),
            heroic: k('council.songHeroicSummary'),
          },
          responseKey: k('council.songResponse'),
          roles: ['damage'],
          flags: ['interruptible', 'important'],
          values: {
            cast: CT.songCast,
            after: CT.songAfterWrath,
            every: CT.songEvery,
            marks: CT.songMarks,
            kicked: CT.songKickedMarks,
          },
        },
        {
          id: 'resonance',
          iconId: 'dgn_heart_resonance',
          hits: [COUNCIL_NAMES.resonance],
          nameKey: k('council.resonanceName'),
          summaryKey: k('council.resonanceSummary'),
          responseKey: {
            normal: k('council.resonanceResponse'),
            heroic: k('council.resonanceHeroicResponse'),
          },
          roles: ['all'],
          values: {
            seconds: CT.resonanceSeconds,
            every: CT.resonanceEvery,
            radius: CT.resonanceRadius,
          },
          difficultyValues: tiers((t) =>
            councilBurn(t, CT.resonanceMin, CT.resonanceMax, CT.resonanceEvery),
          ),
          compare: true,
        },
      ],
    },
    {
      id: 'one-falls',
      nameKey: k('council.phaseFallName'),
      summaryKey: k('council.phaseFallSummary'),
      mechanics: [
        {
          id: 'grieving-fury',
          iconId: 'dgn_heart_grieving_fury',
          nameKey: k('council.furyName'),
          summaryKey: k('council.furySummary'),
          responseKey: k('council.furyResponse'),
          roles: ['all'],
          flags: ['deadly', 'important'],
          values: { arrive: CT.furyArrive },
          difficultyValues: tiers((t) => ({
            heal: CD[t].furyHealPct,
            damage: CD[t].furyDamage,
            haste: CD[t].furyHaste,
          })),
          percentValues: ['heal', 'damage', 'haste'],
        },
        {
          id: 'inherited',
          iconId: 'dgn_heart_inherit',
          nameKey: k('council.inheritName'),
          summaryKey: {
            normal: k('council.inheritSummary'),
            heroic: k('council.inheritHeroicSummary'),
          },
          responseKey: k('council.inheritResponse'),
          roles: ['all'],
          flags: ['important'],
        },
      ],
    },
    forgeFury('council'),
  ],
  tips: {
    tank: k('council.tipTank'),
    healer: k('council.tipHealer'),
    damage: k('council.tipDamage'),
  },
  tipValues: { arrive: CT.furyArrive },
  heroicNotes: [
    k('council.heroicWrath'),
    k('council.heroicOverlap'),
    k('council.heroicFury'),
    k('common.heroicFury'),
  ],
  heroicNoteValues: {
    limit: CD.heroic.pillarLimit ?? 0,
    share: crowdShare('heroic'),
    marks: CD.heroic.wakeMarks,
    heal: CD.heroic.furyHealPct,
    minutes: heroicMinutes('council'),
  },
  heroicNotePercentValues: ['share', 'heal'],
};

// ---- Aerwyn, the Unbound Gale (the Guardian of the Breath) --------------------------------

const BD = BREATH_DIFFICULTY;
const BT = BREATH_TUNING;
const BC = BREATH_CASTS;
const KNOT = BREATH_KNOT.heroic;
const LANCE = SMITH_HEART_MOBS[BREATH_GUARDIAN]?.trashKit?.line;
const bdm = (t: Tier): number => BD[t].damageMult;
/** A Breath strike's range on a tier (breath_scope.ts strikeRoll). */
const breathStrike = (t: Tier, min: number, max: number, prefix = ''): JournalValues =>
  dodgeSpan(BD[t].dodge, 'strike', min, max, bdm(t), 1, prefix);
/** A Breath burn's tick range on a tier (breath_scope.ts burnRoll). */
const breathBurn = (t: Tier, min: number, max: number, tick: number, prefix = ''): JournalValues =>
  dodgeSpan(BD[t].dodge, 'burn', min, max, bdm(t), tick, prefix);

const BREATH: JournalBossDef = {
  mobId: BREATH_GUARDIAN,
  rank: 'boss',
  // The isle casters whose bars the journal lists (Mending Gale, Shoving Gale).
  castSources: [ISLE_MOBS.mender, ISLE_MOBS.herald],
  taglineKey: k('breath.tagline'),
  taglineValues: { at: ISLE_TUNING.at },
  taglinePercentValues: ['at'],
  chips: [
    { key: k('breath.chipEdge') },
    { key: k('breath.chipIsles'), values: { at: ISLE_TUNING.at }, percentValues: ['at'] },
    { key: k('common.chipTankSwap') },
    enrageChip('breath'),
  ],
  overviewKey: k('breath.overview'),
  phases: [
    {
      id: 'wind',
      health: { from: 1, to: BT.stormAt },
      nameKey: k('breath.phaseWindName'),
      summaryKey: k('breath.phaseWindSummary'),
      values: { at: BT.stormAt },
      percentValues: ['at'],
      mechanics: [
        {
          id: 'bellows-wind',
          iconId: 'dgn_heart_bellows_wind',
          hits: [BREATH_NAMES.pinned],
          nameKey: k('breath.windName'),
          summaryKey: k('breath.windSummary'),
          responseKey: k('breath.windResponse'),
          roles: ['all'],
          flags: ['deadly', 'important'],
          values: {
            gather: BT.gatherSeconds,
            blow: BT.blowSeconds,
            calmMin: BT.calmMin,
            calmMax: BT.calmMax,
          },
          difficultyValues: tiers((t) => ({ speed: BD[t].windSpeed })),
        },
        {
          id: 'circle-of-calm',
          iconId: 'dgn_heart_calm',
          nameKey: k('breath.calmName'),
          summaryKey: {
            normal: k('breath.calmSummary'),
            heroic: k('breath.calmHeroicSummary'),
          },
          responseKey: k('breath.calmResponse'),
          roles: ['healer', 'damage'],
          values: {
            every: BT.circleEvery,
            land: BT.circleLand,
            hold: BT.circleHold,
            seats: BT.circleSeats,
            anchor: BT.anchorSeconds,
            spent: BT.spentSeconds,
          },
        },
        {
          id: 'indrawn-breath',
          iconId: 'dgn_heart_inhale',
          hits: [BREATH_NAMES.vortex],
          nameKey: cast(BC.inhale),
          castId: BC.inhale,
          summaryKey: k('breath.inhaleSummary'),
          responseKey: k('breath.inhaleResponse'),
          roles: ['all'],
          flags: ['important'],
          values: { every: BT.inhaleEvery, cast: BT.inhaleCast, tick: BT.vortexTick },
          difficultyValues: tiers((t) => ({
            pull: BD[t].pullSpeed,
            ...breathBurn(t, BT.vortexMin, BT.vortexMax, BT.vortexTick),
          })),
          compare: true,
        },
        {
          id: 'summit-roar',
          iconId: 'dgn_heart_summit_roar',
          hits: [BREATH_NAMES.gust],
          nameKey: cast(BC.gust),
          castId: BC.gust,
          summaryKey: {
            normal: k('breath.roarSummary'),
            heroic: k('breath.roarHeroicSummary'),
          },
          responseKey: k('breath.roarResponse'),
          roles: ['all'],
          flags: ['important'],
          values: { cast: BT.gustCast },
          difficultyValues: tiers((t) => ({
            ...span(BT.gustMin, BT.gustMax, bdm(t)),
            throw: BD[t].gustThrow,
            gust: BD[t].roarGustSeconds,
            gustSpeed: BD[t].roarGustSpeed,
          })),
          compare: true,
        },
        {
          id: 'storm-lance',
          iconId: 'dgn_heart_storm_lance',
          hits: named(SMITH_HEART_MOBS[BREATH_GUARDIAN]?.trashKit?.line?.name),
          nameKey: cast(BC.lance),
          castId: BC.lance,
          summaryKey: k('breath.lanceSummary'),
          responseKey: k('breath.lanceResponse'),
          roles: ['all'],
          values: {
            every: LANCE?.every ?? 0,
            cast: LANCE?.castTime ?? 0,
            length: LANCE?.length ?? 0,
            width: (LANCE?.halfWidth ?? 0) * 2,
            min: LANCE?.min ?? 0,
            max: LANCE?.max ?? 0,
          },
        },
        {
          id: 'sky-strike',
          iconId: 'dgn_heart_sky_strike',
          nameKey: k('common.skyStrikeName'),
          summaryKey: k('breath.skySummary'),
          responseKey: k('breath.skyResponse'),
          roles: ['all'],
          values: {
            every: BT.skyEvery,
            marks: BT.skyMarks,
            spots: BT.skySpots,
            warn: BT.skyWarn,
            radius: BT.strikeR,
          },
          difficultyValues: tiers((t) => breathStrike(t, BT.strikeMin, BT.strikeMax)),
          compare: true,
        },
        {
          id: 'bellows-blow',
          iconId: 'heart_breath_blow_mark',
          hits: [BREATH_NAMES.blow],
          nameKey: cast(BC.blow),
          castId: BC.blow,
          summaryKey: {
            normal: k('breath.blowSummary'),
            heroic: k('breath.blowHeroicSummary'),
          },
          responseKey: k('breath.blowResponse'),
          roles: ['tank'],
          flags: ['important'],
          values: { every: BT.blowEvery, cast: BT.blowCast, seconds: BT.blowStackSeconds },
          difficultyValues: tiers((t) => ({
            ...span(BT.blowHitMin, BT.blowHitMax, bdm(t)),
            first: BD[t].blowThrow[0] ?? 0,
            last: BD[t].blowThrow[BD[t].blowThrow.length - 1] ?? 0,
            ruin: BD[t].blowThrow.length - 1,
            swap: BD[t].blowSwap,
          })),
          compare: true,
        },
        {
          id: 'loose-gales',
          iconId: 'dgn_heart_loose_gale',
          hits: [BREATH_NAMES.gale],
          nameKey: k('breath.galeName'),
          summaryKey: k('breath.galeSummary'),
          responseKey: k('breath.galeResponse'),
          roles: ['all'],
          availability: 'heroic',
          values: {
            count: BT.galeCount,
            seconds: BT.galeSeconds,
            toss: BT.galeThrow,
            ...breathStrike('heroic', BT.galeMin, BT.galeMax),
          },
        },
        {
          id: 'knotted-gale',
          iconId: 'dgn_heart_knotted_gale',
          hits: [BREATH_NAMES.knot],
          nameKey: k('breath.knotName'),
          summaryKey: k('breath.knotSummary'),
          responseKey: k('breath.knotResponse'),
          roles: ['all'],
          flags: ['deadly', 'important'],
          availability: 'heroic',
          values: {
            every: BT.heartEvery,
            runs: KNOT.windRuns,
            stormEvery: BT.heartStormEvery,
            fuse: KNOT.fuse,
            mark: BT.heartMark,
            walk: KNOT.walkMult,
            core: KNOT.burstCore,
            far: KNOT.burstFar,
            floor: KNOT.burstFloor,
          },
          percentValues: ['walk', 'floor'],
        },
      ],
    },
    {
      id: 'isles',
      health: { at: [ISLE_TUNING.at] },
      nameKey: k('breath.phaseIslesName'),
      summaryKey: k('breath.phaseIslesSummary'),
      values: { at: ISLE_TUNING.at },
      percentValues: ['at'],
      mechanics: [
        {
          id: 'skyrend-nova',
          iconId: 'dgn_heart_skyrend_nova',
          hits: [ISLE_NAMES.nova],
          nameKey: cast(ISLE_CASTS.nova),
          castId: ISLE_CASTS.nova,
          summaryKey: k('breath.novaSummary'),
          responseKey: k('breath.novaResponse'),
          roles: ['all'],
          flags: ['deadly', 'important'],
          difficultyValues: tiers((t) => ({ nova: ISLE_TIERS[t].novaSeconds })),
        },
        {
          id: 'closing-storm',
          iconId: 'dgn_heart_closing_storm',
          hits: [ISLE_NAMES.reckoning],
          nameKey: k('breath.closingName'),
          summaryKey: k('breath.closingSummary'),
          responseKey: k('breath.closingResponse'),
          roles: ['all'],
          flags: ['deadly'],
          difficultyValues: tiers((t) => ({
            closing: ISLE_TIERS[t].closingSeconds,
            every: ISLE_TIERS[t].reckonEvery,
            share: ISLE_TIERS[t].reckonShare,
          })),
          percentValues: ['share'],
        },
        {
          id: 'isle-lightning',
          iconId: 'dgn_heart_isle_lightning',
          hits: [BREATH_NAMES.skyMark],
          nameKey: k('breath.isleBoltName'),
          summaryKey: k('breath.isleBoltSummary'),
          responseKey: k('breath.isleBoltResponse'),
          roles: ['all'],
          values: { warn: ISLE_TUNING.boltWarn },
          difficultyValues: tiers((t) => ({
            every: ISLE_TIERS[t].boltEvery,
            share: ISLE_TIERS[t].boltShare,
          })),
          percentValues: ['share'],
        },
        {
          id: 'mending-gale',
          iconId: 'dgn_heart_mending_gale',
          nameKey: cast(ISLE_CASTS.mending),
          castId: ISLE_CASTS.mending,
          summaryKey: k('breath.mendSummary'),
          responseKey: k('breath.mendResponse'),
          roles: ['damage'],
          flags: ['interruptible'],
          values: { every: ISLE_TUNING.mendEvery, cast: ISLE_TUNING.mendCast },
          difficultyValues: tiers((t) => ({ share: ISLE_TIERS[t].mendShare })),
          percentValues: ['share'],
        },
        {
          id: 'shoving-gale',
          iconId: 'dgn_heart_shoving_gale',
          nameKey: cast(ISLE_CASTS.shove),
          castId: ISLE_CASTS.shove,
          summaryKey: {
            normal: k('breath.shoveSummary'),
            heroic: k('breath.shoveHeroicSummary'),
          },
          responseKey: k('breath.shoveResponse'),
          roles: ['all'],
          flags: ['important'],
          values: { every: ISLE_TUNING.shoveEvery, cast: ISLE_TUNING.shoveCast },
          difficultyValues: tiers((t) => ({ yards: ISLE_TIERS[t].shoveYards })),
        },
        {
          id: 'riven-squall',
          iconId: 'dgn_heart_riven_squall',
          nameKey: k('breath.squallName'),
          summaryKey: k('breath.squallSummary'),
          responseKey: k('breath.squallResponse'),
          roles: ['damage'],
        },
        {
          id: 'squall-ward',
          iconId: 'dgn_heart_squall_ward',
          nameKey: k('breath.wardName'),
          summaryKey: k('breath.wardSummary'),
          responseKey: k('breath.wardResponse'),
          roles: ['tank', 'damage'],
          difficultyValues: tiers((t) => ({
            cut: ISLE_TIERS[t].wardCut,
            arc: ISLE_TIERS[t].wardHalfDeg,
          })),
          percentValues: ['cut'],
        },
        {
          id: 'stillstone',
          iconId: 'dgn_heart_stillstone',
          nameKey: k('breath.stoneName'),
          summaryKey: k('breath.stoneSummary'),
          responseKey: k('breath.stoneResponse'),
          roles: ['all'],
          flags: ['important'],
          difficultyValues: tiers((t) => ({ solo: ISLE_TIERS[t].stoneSoloSeconds })),
        },
      ],
    },
    {
      id: 'storm',
      health: { from: BT.stormAt, to: 0 },
      nameKey: k('breath.phaseStormName'),
      summaryKey: k('breath.phaseStormSummary'),
      values: { at: BT.stormAt },
      percentValues: ['at'],
      mechanics: [
        {
          id: 'storm-breaks',
          iconId: 'dgn_heart_storm_breaks',
          hits: [BREATH_NAMES.strike],
          nameKey: cast(BC.storm),
          castId: BC.storm,
          summaryKey: k('breath.breakSummary'),
          responseKey: k('breath.breakResponse'),
          roles: ['all'],
          values: {
            cast: BT.stormCast,
            seconds: BT.barrageSeconds,
            every: BT.barrageEvery,
            radius: BT.strikeR,
          },
          difficultyValues: tiers((t) => breathStrike(t, BT.strikeMin, BT.strikeMax)),
          compare: true,
        },
        {
          id: 'leaping-bolt',
          iconId: 'dgn_heart_leaping_bolt',
          hits: [BREATH_NAMES.fork],
          nameKey: cast(BC.fork),
          castId: BC.fork,
          summaryKey: k('breath.forkSummary'),
          responseKey: k('breath.forkResponse'),
          roles: ['all'],
          values: { every: BT.forkEvery, cast: BT.forkCast, jump: BT.forkJump },
          // Its first target takes the tuned range; each player it leaps to
          // the tier's dodge strike (breath_storm.ts landFork): the line
          // names one range, the first target's least to a leap's most.
          difficultyValues: tiers((t) => ({
            min: span(BT.forkMin, BT.forkMax, bdm(t)).min,
            max: breathStrike(t, BT.forkMin, BT.forkMax).max,
          })),
          compare: true,
        },
        {
          id: 'thunders-cradle',
          iconId: 'dgn_heart_cradle',
          hits: [BREATH_NAMES.cradle, BREATH_NAMES.backlash],
          nameKey: cast(BC.cradle),
          castId: BC.cradle,
          summaryKey: {
            normal: k('breath.cradleSummary'),
            heroic: k('breath.cradleHeroicSummary'),
          },
          responseKey: {
            normal: k('breath.cradleResponse'),
            heroic: k('breath.cradleHeroicResponse'),
          },
          roles: ['all'],
          flags: ['important'],
          values: {
            every: BT.cradleEvery,
            cast: BT.cradleCast,
            hold: BT.cradleHold,
            radius: BT.cradleR,
            penalty: BT.cradlePenaltyMult - 1,
          },
          difficultyValues: tiers((t) => ({
            total: tierValue(BD[t].cradleTotal, BD[t].punishMult),
            soakers: BD[t].cradleSoakers,
            count: BD[t].cradleCount,
            ...tierRange('b', BT.backlashMin, BT.backlashMax, bdm(t)),
          })),
          percentValues: ['penalty'],
        },
        {
          id: 'drawn-lightning',
          iconId: 'dgn_heart_drawn_lightning',
          hits: [BREATH_NAMES.drawn, BREATH_NAMES.charged],
          nameKey: cast(BC.drawn),
          castId: BC.drawn,
          summaryKey: k('breath.drawnSummary'),
          responseKey: k('breath.drawnResponse'),
          roles: ['all'],
          values: {
            every: BT.drawnEvery,
            seconds: BT.drawnSeconds,
            strike: BT.drawnStrikeEvery,
            radius: BT.drawnR,
            warn: BT.drawnWarn,
            charged: BT.chargedSeconds,
          },
          difficultyValues: tiers((t) => ({
            ...breathStrike(t, BT.drawnMin, BT.drawnMax),
            ...breathBurn(t, BT.chargedMin, BT.chargedMax, BT.chargedTick, 'c'),
          })),
          compare: true,
        },
        {
          id: 'thunder-lash',
          iconId: 'heart_breath_thunder_laden',
          hits: [BREATH_NAMES.thunder],
          nameKey: cast(BC.thunder),
          castId: BC.thunder,
          summaryKey: k('breath.thunderSummary'),
          responseKey: k('breath.thunderResponse'),
          roles: ['tank'],
          flags: ['important'],
          values: {
            every: BT.thunderEvery,
            cast: BT.thunderCast,
            seconds: BT.thunderSeconds,
          },
          difficultyValues: tiers((t) => ({
            ...span(BT.thunderMin, BT.thunderMax, bdm(t)),
            per: BD[t].thunderPct,
            draw: BD[t].thunderDraw,
            swap: BD[t].thunderSwap,
          })),
          percentValues: ['per'],
          compare: true,
        },
        {
          id: 'swelling-storm',
          iconId: 'dgn_heart_swelling_storm',
          hits: [BREATH_NAMES.swell],
          nameKey: k('breath.swellName'),
          summaryKey: k('breath.swellSummary'),
          responseKey: k('breath.swellResponse'),
          roles: ['healer', 'damage'],
          values: { every: BT.swellEvery },
          difficultyValues: tiers((t) => ({
            ...span(BT.swellMin, BT.swellMax, bdm(t)),
            growth: BD[t].swellGrowth,
          })),
          percentValues: ['growth'],
          compare: true,
        },
        {
          id: 'storm-gusts',
          iconId: 'dgn_heart_storm_gust',
          nameKey: k('breath.gustName'),
          summaryKey: k('breath.gustSummary'),
          responseKey: k('breath.gustResponse'),
          roles: ['all'],
          availability: 'heroic',
          values: {
            every: BT.gustEvery,
            gather: BT.gustGather,
            seconds: BT.gustSeconds,
            speed: BD.heroic.windSpeed,
          },
        },
      ],
    },
    forgeFury('breath'),
  ],
  tips: {
    tank: k('breath.tipTank'),
    healer: k('breath.tipHealer'),
    damage: k('breath.tipDamage'),
  },
  heroicNotes: [
    k('breath.heroicEdge'),
    k('breath.heroicKnot'),
    k('breath.heroicCradle'),
    k('common.heroicFury'),
  ],
  heroicNoteValues: {
    ruin: BD.heroic.blowThrow.length - 1,
    count: BD.heroic.cradleCount,
    minutes: heroicMinutes('breath'),
  },
};

// ---- Aurora, the Silent Winter (the Guardian of the Quench) -------------------------------

const QD = QUENCH_DIFFICULTY;
const QT = QUENCH_TUNING;
const QC = QUENCH_CASTS;
const qdm = (t: Tier): number => QD[t].damageMult;
/** A Quench strike's range on a tier (quench_scope.ts strikeRoll). */
const quenchStrike = (t: Tier, min: number, max: number, prefix = ''): JournalValues =>
  dodgeSpan(QD[t].dodge, 'strike', min, max, qdm(t), 1, prefix);
/** Living Warmth as the share of maximum health one point of cold costs. */
const warmthShare = (t: Tier): number => 1 / QD[t].lifeWarmth / 100;

const QUENCH: JournalBossDef = {
  mobId: QUENCH_GUARDIAN,
  rank: 'boss',
  taglineKey: k('quench.tagline'),
  chips: [
    { key: k('quench.chipHuddle'), values: { group: QT.warmNeed + 1 } },
    { key: k('quench.chipBlades'), values: { at: QT.wakeAt }, percentValues: ['at'] },
    { key: k('common.chipTankSwap') },
    enrageChip('quench'),
  ],
  overviewKey: k('quench.overview'),
  phases: [
    {
      id: 'cold',
      health: 'whole',
      nameKey: k('quench.phaseColdName'),
      summaryKey: k('quench.phaseColdSummary'),
      mechanics: [
        {
          id: 'quenching-cold',
          iconId: 'dgn_heart_quench_cold',
          nameKey: k('quench.coldName'),
          summaryKey: k('quench.coldSummary'),
          responseKey: k('quench.coldResponse'),
          roles: ['all'],
          flags: ['important'],
          values: {
            max: QT.coldMax,
            fill: Math.round(QT.coldMax / QT.coldRise),
            radius: QT.warmR,
            others: QT.warmNeed,
            fall: QT.coldFall,
          },
          difficultyValues: tiers((t) => ({ heal: warmthShare(t) })),
          percentValues: ['heal'],
        },
        {
          id: 'encased-in-rime',
          iconId: 'dgn_heart_encased',
          hits: [QUENCH_NAMES.shatter],
          nameKey: k('quench.frozenName'),
          summaryKey: k('quench.frozenSummary'),
          responseKey: k('quench.frozenResponse'),
          roles: ['all'],
          flags: ['deadly'],
          values: {
            freeze: QT.freezeSeconds,
            frozen: QT.frozenPct,
            brittle: QT.brittlePct,
            brittleSeconds: QT.brittleSeconds,
          },
          difficultyValues: tiers((t) => ({
            ...span(QT.shatterMin, QT.shatterMax, qdm(t) * QD[t].shatterMult),
            radius: QD[t].splashR,
            cold: QD[t].splashCold,
          })),
          percentValues: ['frozen', 'brittle'],
          compare: true,
        },
        {
          id: 'groaning-ice',
          iconId: 'dgn_heart_groaning_ice',
          hits: [QUENCH_NAMES.water],
          nameKey: k('common.groaningIceName'),
          summaryKey: k('quench.iceSummary'),
          responseKey: k('quench.iceResponse'),
          roles: ['all'],
          values: {
            linger: QT.strainLinger,
            warn: QT.crackWarn,
            plunge: QT.plungeCold,
            trap: QT.trapSeconds,
          },
          difficultyValues: tiers((t) => ({
            ...tierRange('p', QT.plungeMin, QT.plungeMax, qdm(t)),
            ...tierRange('t', QT.trapMin, QT.trapMax, qdm(t)),
          })),
        },
        {
          id: 'living-rime',
          iconId: 'heart_quench_rime',
          nameKey: k('quench.rimeName'),
          summaryKey: {
            normal: k('quench.rimeSummary'),
            heroic: k('quench.rimeHeroicSummary'),
          },
          responseKey: k('quench.rimeResponse'),
          roles: ['healer', 'all'],
          flags: ['important'],
          values: {
            every: QT.rimeEvery,
            slow: 1 - QT.rimeSlow,
            seconds: QT.rimeSeconds,
            radius: QT.rimeBurstR,
          },
          difficultyValues: tiers((t) => ({
            absorb: QD[t].rimeAbsorb,
            targets: QD[t].rimeTargets,
            mult: QD[t].rimeColdMult,
            cold: QD[t].splashCold,
          })),
          percentValues: ['slow'],
        },
      ],
    },
    {
      id: 'lake',
      health: { from: 1, to: QT.wakeAt },
      nameKey: k('quench.phaseLakeName'),
      summaryKey: k('quench.phaseLakeSummary'),
      values: { at: QT.wakeAt },
      percentValues: ['at'],
      mechanics: [
        {
          id: 'quenching-breath',
          iconId: 'dgn_heart_quenching_breath',
          hits: [QUENCH_NAMES.breath],
          nameKey: cast(QC.breath),
          castId: QC.breath,
          summaryKey: k('quench.breathSummary'),
          responseKey: k('quench.breathResponse'),
          roles: ['tank', 'all'],
          flags: ['important'],
          values: {
            every: QT.breathEvery,
            cast: QT.breathCast,
            arc: QT.breathArcDeg,
            range: QT.breathRange,
            cold: QT.breathCold,
          },
          // The tank it is aimed at keeps the tuned range; anyone else in the
          // cone takes the tier's dodge strike (quench_attacks.ts landBreath):
          // the line names one range, the tank's least to the rest's most.
          difficultyValues: tiers((t) => ({
            min: span(QT.breathMin, QT.breathMax, qdm(t)).min,
            max: quenchStrike(t, QT.breathMin, QT.breathMax).max,
          })),
          compare: true,
        },
        {
          id: 'tempering-strike',
          iconId: 'heart_quench_tempered',
          hits: named(SMITH_HEART_MOBS[QUENCH_GUARDIAN]?.arcCleave?.name),
          nameKey: buster('tempering'),
          summaryKey: {
            normal: k('quench.temperSummary'),
            heroic: k('quench.temperHeroicSummary'),
          },
          responseKey: k('quench.temperResponse'),
          roles: ['tank'],
          flags: ['important'],
          values: {
            every: QT.strikeEvery,
            arc: QT.strikeArcDeg,
            range: QT.strikeRange,
            seconds: QT.temperSeconds,
          },
          difficultyValues: tiers((t) => ({
            cold: QD[t].temperCold,
            frost: QD[t].temperFrost,
            most: QD[t].temperMax,
            swap: QD[t].temperSwap,
          })),
          percentValues: ['frost'],
        },
        {
          id: 'crossing-blade',
          iconId: 'dgn_heart_crossing_blade',
          hits: [QUENCH_NAMES.cross],
          nameKey: k('common.crossingBladeName'),
          summaryKey: k('quench.bladeSummary'),
          responseKey: k('quench.bladeResponse'),
          roles: ['all'],
          flags: ['important'],
          values: { every: QT.slashEveryLake, cold: QT.crossCold },
          difficultyValues: tiers((t) => ({
            marks: QD[t].slashMarksLake,
            lock: QD[t].slashLock,
            ...quenchStrike(t, QT.crossMin, QT.crossMax),
          })),
          compare: true,
        },
      ],
    },
    {
      id: 'blades',
      health: { from: QT.wakeAt, to: 0 },
      nameKey: k('quench.phaseBladesName'),
      summaryKey: k('quench.phaseBladesSummary'),
      values: { at: QT.wakeAt },
      percentValues: ['at'],
      mechanics: [
        {
          id: 'blades-wake',
          iconId: 'dgn_heart_blades_wake',
          nameKey: cast(QC.wake),
          castId: QC.wake,
          summaryKey: k('quench.wakeSummary'),
          responseKey: k('quench.wakeResponse'),
          roles: ['all'],
          values: { at: QT.wakeAt, cast: QT.wakeCast, every: QT.slashEveryAwake },
          difficultyValues: tiers((t) => ({ marks: QD[t].slashMarksAwake })),
          percentValues: ['at'],
        },
        {
          id: 'deepening-cold',
          iconId: 'dgn_heart_deepening_cold',
          nameKey: k('quench.deepenName'),
          summaryKey: k('quench.deepenSummary'),
          responseKey: k('quench.deepenResponse'),
          roles: ['healer', 'all'],
          values: { every: QT.deepenEvery, step: QT.deepenStep },
          percentValues: ['step'],
        },
      ],
    },
    forgeFury('quench'),
  ],
  tips: {
    tank: k('quench.tipTank'),
    healer: k('quench.tipHealer'),
    damage: k('quench.tipDamage'),
  },
  heroicNotes: [
    k('quench.heroicShatter'),
    k('quench.heroicRime'),
    k('quench.heroicTemper'),
    k('quench.heroicWarmth'),
    k('common.heroicFury'),
  ],
  heroicNoteValues: {
    radius: QD.heroic.splashR,
    cold: QD.heroic.splashCold,
    targets: QD.heroic.rimeTargets,
    most: QD.heroic.temperMax,
    swap: QD.heroic.temperSwap,
    heal: warmthShare('heroic'),
    minutes: heroicMinutes('quench'),
  },
  heroicNotePercentValues: ['heal'],
};

// ---- Ignazhar, the Unquenchable (the Guardian of the Heat) --------------------------------

const HD = HEAT_DIFFICULTY;
const HT = HEAT_TUNING;
const hdm = (t: Tier): number => HD[t].damageMult;
const hpm = (t: Tier): number => HD[t].punishMult;
/** A dodgeable strike's tier range under `<prefix>Min/Max` (`min`/`max` with
 *  no prefix): the tier's dodge row (heat_ids.ts dodgeRange, rolled at a
 *  factor of one) or the tuned range times `mult` (Normal), as the fight
 *  rolls it (heat_scope.ts strikeRoll). */
function heatStrike(t: Tier, min: number, max: number, mult: number, prefix = ''): JournalValues {
  return dodgeSpan(HD[t].dodge, 'strike', min, max, mult, 1, prefix);
}
/** A dodgeable burn's tick range on a tier (heat_scope.ts burnRoll). */
function heatBurn(t: Tier, min: number, max: number, tick: number): JournalValues {
  return dodgeSpan(HD[t].dodge, 'burn', min, max, hdm(t), tick);
}
/** A Hearthseed's burst at the seed on a tier (heat_scope.ts seedMult). */
function heatSeedMax(t: Tier): number {
  const mid = dodgeMid(HD[t], 'strike');
  return mid === null ? tierValue(HT.seedMax, hdm(t)) : tierValue(mid, 1);
}

const HEAT: JournalBossDef = {
  mobId: HEAT_GUARDIAN,
  rank: 'boss',
  taglineKey: k('heat.tagline'),
  chips: [
    {
      key: k('heat.chipSinks'),
      values: { one: HT.overflowOneAt, two: HT.overflowTwoAt },
      percentValues: ['one', 'two'],
    },
    { key: k('common.chipTankSwap') },
    { key: k('heat.chipPhases'), values: { phases: 3, overflows: 2 } },
    enrageChip('heat'),
  ],
  overviewKey: k('heat.overview'),
  overviewValues: { one: HT.overflowOneAt, two: HT.overflowTwoAt },
  overviewPercentValues: ['one', 'two'],
  phases: [
    {
      id: 'every-phase',
      health: 'whole',
      nameKey: k('heat.phaseAllName'),
      summaryKey: k('heat.phaseAllSummary'),
      mechanics: [
        {
          id: 'wheel-of-the-hearth',
          iconId: 'dgn_heart_wheel',
          hits: [HEAT_NAMES.wheel],
          nameKey: k('heat.wheelName'),
          summaryKey: k('heat.wheelSummary'),
          responseKey: k('heat.wheelResponse'),
          roles: ['all'],
          flags: ['deadly', 'important'],
          values: { burn: HT.wheelBurn },
          difficultyValues: tiers((t) => ({
            every: HD[t].wheel.every,
            warn: HD[t].wheel.warn,
            rounds: HD[t].wheel.rounds,
            ...span(HT.wheelMin, HT.wheelMax, hpm(t) * HD[t].wheel.hit),
          })),
          compare: true,
        },
        {
          id: 'basalt-fist',
          iconId: 'dgn_heart_basalt_fist',
          hits: [HEAT_NAMES.fist, HEAT_NAMES.swell],
          nameKey: cast(HEAT_CASTS.fist),
          castId: HEAT_CASTS.fist,
          summaryKey: {
            normal: k('heat.fistSummary'),
            heroic: k('heat.fistHeroicSummary'),
          },
          responseKey: k('heat.fistResponse'),
          roles: ['all'],
          flags: ['deadly', 'important'],
          values: {
            every: HT.fistEvery,
            cast: HT.fistCast,
            radius: HT.fistR,
            length: HT.laneLength,
          },
          difficultyValues: tiers((t) => ({
            ...span(HT.fistMin, HT.fistMax, hpm(t)),
            ...heatStrike(t, HT.waveMin, HT.waveMax, hdm(t), 'w'),
            marks: HD[t].fistMarks,
          })),
          compare: true,
        },
        {
          id: 'cinder-grip',
          iconId: 'dgn_heart_cinder_grip',
          hits: [HEAT_NAMES.grip],
          nameKey: k('heat.gripName'),
          summaryKey: k('heat.gripSummary'),
          responseKey: k('heat.gripResponse'),
          roles: ['tank', 'healer'],
          flags: ['important'],
          values: { most: HT.gripMaxStacks, seconds: HT.gripSeconds, swap: HT.gripSwap },
          difficultyValues: tiers((t) => ({ per: HD[t].gripPerTick })),
        },
        {
          id: 'wellspring-brand',
          iconId: 'dgn_heart_wellspring_brand',
          hits: [HEAT_NAMES.brand],
          nameKey: buster('brand'),
          summaryKey: k('heat.brandSummary'),
          responseKey: k('heat.brandResponse'),
          roles: ['tank'],
          flags: ['important'],
          difficultyValues: tiers((t) => ({
            every: HD[t].brand.every,
            lead: HD[t].brand.lead,
            seconds: HD[t].brand.seconds,
            taken: HD[t].brand.taken,
            ...span(HT.brandMin, HT.brandMax, hdm(t)),
          })),
          percentValues: ['taken'],
          compare: true,
        },
        {
          id: 'live-coal',
          iconId: 'dgn_heart_live_coal',
          hits: [HEAT_NAMES.coal, HEAT_NAMES.coalBurst],
          nameKey: 'hudChrome.liveCoal.title' as TranslationKey,
          summaryKey: k('heat.coalSummary'),
          responseKey: k('heat.coalResponse'),
          roles: ['healer', 'all'],
          flags: ['important'],
          availability: 'heroic',
          values: {
            every: HT.coalEvery,
            count: HT.coalTargets,
            absorb: tierValue(HT.coalAbsorb, hdm('heroic')),
            ...tierRange('b', HT.coalBurnMin, HT.coalBurnMax, hdm('heroic')),
            leap: HT.coalLeapR,
            ...tierRange('l', HT.coalLeapMin, HT.coalLeapMax, hdm('heroic')),
            seconds: HT.coalSeconds,
            ...tierRange('x', HT.coalBurstMin, HT.coalBurstMax, hpm('heroic')),
            radius: HT.coalBurstR,
          },
        },
      ],
    },
    {
      id: 'phase-one',
      health: { from: 1, to: HT.overflowOneAt },
      rangeOnly: true,
      nameKey: k('heat.phaseOneName'),
      summaryKey: k('heat.phaseOneSummary'),
      values: { one: HT.overflowOneAt },
      percentValues: ['one'],
      mechanics: [
        {
          id: 'hearth-flare',
          iconId: 'dgn_heart_hearth_flare',
          hits: [HEAT_NAMES.flare],
          nameKey: k('heat.flareName'),
          summaryKey: k('heat.flareSummary'),
          responseKey: k('heat.flareResponse'),
          roles: ['all'],
          flags: ['important'],
          values: {
            every: HT.flareEvery,
            reach: HT.flareReach,
            pct: HT.scorchedPct,
            seconds: HT.scorchedSeconds,
          },
          difficultyValues: tiers((t) => heatStrike(t, HT.flareMin, HT.flareMax, hdm(t))),
          percentValues: ['pct'],
          compare: true,
        },
      ],
    },
    {
      id: 'overflows',
      health: { at: [HT.overflowOneAt, HT.overflowTwoAt] },
      nameKey: k('heat.phaseOverflowName'),
      summaryKey: k('heat.phaseOverflowSummary'),
      values: { one: HT.overflowOneAt, two: HT.overflowTwoAt },
      percentValues: ['one', 'two'],
      mechanics: [
        {
          id: 'lava-waves',
          iconId: 'dgn_heart_overflow',
          hits: [HEAT_NAMES.overflow],
          nameKey: k('heat.wavesName'),
          summaryKey: k('heat.wavesSummary'),
          responseKey: k('heat.wavesResponse'),
          roles: ['all'],
          flags: ['deadly', 'important'],
          difficultyValues: tiers((t) => ({
            first: HD[t].waves[0].count,
            second: HD[t].waves[1].count,
            ...heatStrike(t, HT.ringMin, HT.ringMax, hdm(t)),
          })),
          compare: true,
        },
        {
          id: 'falling-cinders',
          iconId: 'dgn_heart_falling_cinder',
          hits: [HEAT_NAMES.bolt],
          nameKey: k('heat.boltName'),
          summaryKey: k('heat.boltSummary'),
          responseKey: k('heat.boltResponse'),
          roles: ['healer'],
          values: { every: HT.boltEvery },
          difficultyValues: tiers((t) => ({
            bolts: HD[t].bolts,
            ...span(HT.boltMin, HT.boltMax, hdm(t)),
          })),
          compare: true,
        },
        {
          id: 'wellspawn',
          iconId: 'dgn_heart_wellspawn',
          hits: [HEAT_NAMES.feed],
          nameKey: k('heat.spawnName'),
          summaryKey: {
            normal: k('heat.spawnSummary'),
            heroic: k('heat.spawnHeroicSummary'),
          },
          responseKey: k('heat.spawnResponse'),
          roles: ['damage'],
          flags: ['important'],
          values: { slowAt: HT.spawnSlowAt, heal: HT.feedHealPct },
          difficultyValues: tiers((t) => ({
            spawn: HD[t].overflowAdds[0].spawn,
            ...span(HT.feedMin, HT.feedMax, hdm(t)),
          })),
          percentValues: ['slowAt', 'heal'],
          compare: true,
        },
        {
          id: 'wellkeepers',
          iconId: 'dgn_heart_wellkeeper',
          hits: [HEAT_NAMES.trail],
          nameKey: k('heat.keeperName'),
          summaryKey: k('heat.keeperSummary'),
          responseKey: k('heat.keeperResponse'),
          roles: ['tank', 'all'],
          availability: 'heroic',
          values: {
            every: HT.markEvery,
            mark: HT.markSeconds,
            trail: HT.trailSeconds,
            heal: HT.trailHealPct,
            ...heatBurn('heroic', HT.trailMin, HT.trailMax, HT.trailTick),
          },
          percentValues: ['heal'],
        },
      ],
    },
    {
      id: 'phase-two',
      health: { from: HT.overflowOneAt, to: HT.overflowTwoAt },
      rangeOnly: true,
      nameKey: k('heat.phaseTwoName'),
      summaryKey: k('heat.phaseTwoSummary'),
      values: { one: HT.overflowOneAt, two: HT.overflowTwoAt },
      percentValues: ['one', 'two'],
      mechanics: [
        {
          id: 'hearthseeds',
          iconId: 'dgn_heart_hearthseed',
          hits: [HEAT_NAMES.seed],
          nameKey: k('heat.seedName'),
          summaryKey: {
            normal: k('heat.seedSummary'),
            heroic: k('heat.seedHeroicSummary'),
          },
          responseKey: {
            normal: k('heat.seedResponse'),
            heroic: k('heat.seedHeroicResponse'),
          },
          roles: ['all'],
          flags: ['important'],
          values: {
            every: HT.seedEvery,
            cap: HT.seedCap,
            life: HT.seedLife,
            reach: HT.seedReach,
          },
          difficultyValues: tiers((t) => ({ max: heatSeedMax(t) })),
        },
        {
          id: 'wakefire',
          iconId: 'dgn_heart_wakefire',
          hits: [HEAT_NAMES.zone],
          nameKey: k('heat.zoneName'),
          summaryKey: k('heat.zoneSummary'),
          responseKey: k('heat.zoneResponse'),
          roles: ['all'],
          flags: ['deadly'],
          values: {
            every: HT.zoneEvery,
            warn: HT.zoneWarn,
            burn: HT.zoneBurn,
            step: HT.zoneStep,
          },
          difficultyValues: tiers((t) => heatStrike(t, HT.zoneMin, HT.zoneMax, hpm(t))),
          compare: true,
        },
      ],
    },
    {
      id: 'phase-three',
      health: { from: HT.overflowTwoAt, to: 0 },
      rangeOnly: true,
      nameKey: k('heat.phaseThreeName'),
      summaryKey: k('heat.phaseThreeSummary'),
      values: { two: HT.overflowTwoAt },
      percentValues: ['two'],
      mechanics: [
        {
          id: 'rolling-cinders',
          iconId: 'dgn_heart_rolling_cinder',
          hits: [HEAT_NAMES.cinder, HEAT_NAMES.cinderLand],
          nameKey: k('heat.cinderName'),
          summaryKey: k('heat.cinderSummary'),
          responseKey: k('heat.cinderResponse'),
          roles: ['all'],
          flags: ['deadly', 'important'],
          values: {
            every: HT.cinderEvery,
            land: HT.cinderLandR,
            splash: HT.cinderSplashR,
            knock: HT.cinderKnock,
            crust: HT.crustSeconds,
          },
          difficultyValues: tiers((t) => ({
            ...heatStrike(t, HT.cinderLandMin, HT.cinderLandMax, hdm(t), 'l'),
            ...heatStrike(t, HT.cinderSplashMin, HT.cinderSplashMax, hdm(t), 's'),
            speed: HD[t].cinderSpeed,
          })),
        },
        {
          id: 'cinder-enrage',
          iconId: 'dgn_heart_soft_enrage_heat',
          nameKey: k('common.softEnrageName'),
          summaryKey: k('heat.lateSummary'),
          responseKey: k('heat.lateResponse'),
          roles: ['all'],
          difficultyValues: tiers((t) => ({
            after: HD[t].cinderLateAfter,
            late: HD[t].cinderLateEvery,
          })),
        },
      ],
    },
    forgeFury('heat'),
  ],
  tips: {
    tank: k('heat.tipTank'),
    healer: k('heat.tipHealer'),
    damage: k('heat.tipDamage'),
  },
  heroicNotes: [
    k('heat.heroicFist'),
    k('heat.heroicAdds'),
    k('heat.heroicCoal'),
    k('heat.heroicWheel'),
    k('common.heroicFury'),
  ],
  heroicNoteValues: {
    marks: HD.heroic.fistMarks,
    spawn: HD.heroic.overflowAdds[0].spawn,
    warn: HD.heroic.wheel.warn,
    minutes: heroicMinutes('heat'),
  },
};

// ---- Ashgrand, Remnant of the Masterless Strength (the final boss) ------------------------

const FD = FINAL_DIFFICULTY;
const FT = FINAL_TUNING;
const FO = FINAL_OVERLOAD;
const ED = ELEMENT_DIFFICULTY;
const ET = ELEMENT_TUNING;
const PD = FINAL_PHASE_DIFFICULTY;
const FP = FINAL_PHASES;
const FPC = FINAL_PHASE_CASTS;
const FORGE_FIST = SMITH_HEART_MOBS[FINAL_BOSS]?.arcCleave;
const fdm = (t: Tier): number => FD[t].damageMult;
const fpm = (t: Tier): number => FD[t].punishMult;
/** A full Overload bar's pulse at the top of its roll (final_aura_effect.ts). */
const fullPulse = (t: Tier): number => Math.round(FO.pulseMax * pulseScale(1, FD[t].pulseRise));

const FINAL: JournalBossDef = {
  mobId: FINAL_BOSS,
  // Its Splinters strike in their own names (final_adds.ts addHit).
  hitSources: Object.values(FINAL_ADD_MOBS),
  rank: 'final',
  taglineKey: k('final.tagline'),
  chips: [
    { key: k('final.chipQuarters'), values: { count: 4 } },
    {
      key: k('final.chipSplinters'),
      values: { first: FP.intermissionAt[0] ?? 0, second: FP.intermissionAt[1] ?? 0 },
      percentValues: ['first', 'second'],
    },
    { key: k('final.chipFinal'), values: { final: FP.finalAt }, percentValues: ['final'] },
    enrageChip('final'),
  ],
  overviewKey: k('final.overview'),
  overviewValues: {
    first: FP.intermissionAt[0] ?? 0,
    second: FP.intermissionAt[1] ?? 0,
    final: FP.finalAt,
  },
  overviewPercentValues: ['first', 'second', 'final'],
  phases: [
    {
      id: 'quarters',
      nameKey: k('final.phaseQuartersName'),
      summaryKey: k('final.phaseQuartersSummary'),
      values: { delay: FT.kitDelay },
      mechanics: [
        {
          id: 'overload',
          iconId: 'dgn_heart_overload',
          hits: [FINAL_NAMES.burst, FINAL_NAMES.pulse],
          nameKey: k('final.overloadName'),
          summaryKey: k('final.overloadSummary'),
          responseKey: k('final.overloadResponse'),
          roles: ['tank', 'all'],
          flags: ['deadly', 'important'],
          values: { fill: FO.fillSeconds, every: FO.pulseEvery },
          difficultyValues: tiers((t) => ({
            min: tierValue(FO.pulseMin, fdm(t)),
            max: tierValue(fullPulse(t), fdm(t)),
            bMin: FO.burst[t].min,
            bMax: FO.burst[t].max,
          })),
        },
        {
          id: 'heart-unbound',
          iconId: 'dgn_heart_heart_unbound',
          hits: [FINAL_NAMES.unbound],
          nameKey: k('final.unboundName'),
          summaryKey: k('final.unboundSummary'),
          responseKey: k('final.unboundResponse'),
          roles: ['tank', 'healer'],
          values: { delay: FT.unboundDelay },
          difficultyValues: tiers((t) => ({ per: tierValue(FT.unboundPerStack, fdm(t)) })),
        },
        {
          id: 'vein-shock',
          iconId: 'dgn_heart_vein_shock',
          hits: [FINAL_NAMES.shock],
          nameKey: k('final.shockName'),
          summaryKey: k('final.shockSummary'),
          responseKey: k('final.shockResponse'),
          roles: ['tank', 'healer'],
          availability: 'heroic',
          values: {
            ...span(FT.shockMin, FT.shockMax, fdm('heroic')),
            seconds: FT.shakenSeconds,
            mult: FT.shakenMult,
          },
        },
      ],
    },
    {
      id: 'own-strength',
      health: 'whole',
      nameKey: k('final.phaseOwnName'),
      summaryKey: k('final.phaseOwnSummary'),
      mechanics: [
        {
          id: 'forge-fist',
          iconId: 'dgn_heart_forge_fist',
          hits: named(SMITH_HEART_MOBS[FINAL_BOSS]?.arcCleave?.name, FINAL_NAMES.forgeFire),
          nameKey: k('final.forgeFistName'),
          summaryKey: k('final.forgeFistSummary'),
          responseKey: k('final.forgeFistResponse'),
          roles: ['tank', 'damage'],
          values: {
            every: FORGE_FIST?.every ?? 0,
            arc: FORGE_FIST?.arcDeg ?? 0,
            range: FORGE_FIST?.range ?? 0,
            share: FORGE_FIST?.mult ?? 0,
          },
          percentValues: ['share'],
        },
        {
          id: 'elemental-strike',
          iconId: 'dgn_heart_elemental_strike',
          hits: [ELEMENT_NAMES.strike, ELEMENT_NAMES.heat, ELEMENT_NAMES.breath],
          nameKey: buster('strike'),
          summaryKey: k('final.strikeSummary'),
          responseKey: k('final.strikeResponse'),
          roles: ['tank'],
          flags: ['important'],
          values: {
            every: ET.strikeEvery,
            seconds: ET.stackSeconds,
            freeze: ET.freezeAt,
            arc: ET.arcFrom,
            reach: ET.arcReach,
            swap: ET.swapAt,
          },
          difficultyValues: tiers((t) => ({
            ...span(ED[t].strikeMin, ED[t].strikeMax, fdm(t)),
            growth: ED[t].strikeGrowth,
            burn: tierValue(ED[t].burnPerStack, fdm(t)),
            slow: ED[t].frostSlowPerStack,
            armor: ED[t].armorPerStack,
          })),
          percentValues: ['growth', 'slow', 'armor'],
          compare: true,
        },
        {
          id: 'weight-of-the-anvil',
          iconId: 'dgn_heart_anvil',
          hits: [FINAL_NAMES.anvil],
          nameKey: cast(FINAL_CASTS.anvil),
          castId: FINAL_CASTS.anvil,
          summaryKey: k('final.anvilSummary'),
          responseKey: k('final.anvilResponse'),
          roles: ['all'],
          flags: ['important'],
          values: {
            cast: FT.anvilCast,
            radius: FT.anvilR,
            lock: FT.anvilLock,
            fewer: FT.anvilMinSoakers,
          },
          difficultyValues: tiers((t) => ({
            every: FD[t].anvilEvery,
            total: Math.round(FD[t].anvilTotal * fpm(t)),
            ...tierRange('miss', FD[t].anvilMissMin, FD[t].anvilMissMax, fpm(t)),
          })),
        },
        {
          id: 'opposing-elements',
          iconId: 'dgn_heart_opposing',
          hits: [ELEMENT_NAMES.clash, ELEMENT_NAMES.unbalanced],
          nameKey: k('final.opposingName'),
          summaryKey: {
            normal: k('final.opposingSummary'),
            heroic: k('final.opposingHeroicSummary'),
          },
          responseKey: k('final.opposingResponse'),
          roles: ['damage', 'healer'],
          flags: ['deadly', 'important'],
          values: { every: ET.polarityEvery, seconds: ET.polaritySeconds, meet: ET.meetR },
          difficultyValues: tiers((t) => ({
            marks: ED[t].polarityMarks,
            ...span(ED[t].clashMin, ED[t].clashMax, fdm(t)),
            ...tierRange('l', ED[t].unbalancedMin, ED[t].unbalancedMax, fdm(t)),
          })),
          compare: true,
        },
      ],
    },
    {
      id: 'fusion',
      nameKey: k('final.phaseFusionName'),
      summaryKey: k('final.phaseFusionSummary'),
      values: { cast: ET.fusionCast },
      mechanics: [
        {
          id: 'elemental-fusion',
          iconId: 'dgn_heart_fusion',
          hits: [ELEMENT_NAMES.residue],
          nameKey: cast('heart_final_fusion'),
          castId: 'heart_final_fusion',
          summaryKey: k('final.fusionSummary'),
          responseKey: k('final.fusionResponse'),
          roles: ['all'],
          flags: ['important'],
          values: { cast: ET.fusionCast },
        },
        {
          id: 'scalding-steam',
          iconId: 'dgn_heart_steam',
          hits: [ELEMENT_NAMES.steam],
          nameKey: k('final.steamName'),
          summaryKey: k('final.steamSummary'),
          responseKey: k('final.steamResponse'),
          roles: ['all'],
          values: { warn: ET.steamWarn, life: ET.steamLife },
          difficultyValues: tiers((t) => ({
            clouds: ED[t].steamClouds,
            ...span(ED[t].steamMin, ED[t].steamMax, fdm(t)),
          })),
          compare: true,
        },
        {
          id: 'magma-rift',
          iconId: 'dgn_heart_magma',
          hits: [ELEMENT_NAMES.magma, ELEMENT_NAMES.lava],
          nameKey: k('final.magmaName'),
          summaryKey: k('final.magmaSummary'),
          responseKey: k('final.magmaResponse'),
          roles: ['all'],
          values: { mark: ET.magmaMarkSeconds, radius: ET.magmaR, life: ET.lavaLife },
          difficultyValues: tiers((t) => ({
            marks: ED[t].magmaMarks,
            ...span(ED[t].magmaMin, ED[t].magmaMax, fdm(t)),
            ...tierRange('p', ED[t].lavaMin, ED[t].lavaMax, fdm(t)),
          })),
          compare: true,
        },
        {
          id: 'firestorm',
          iconId: 'dgn_heart_firestorm',
          hits: [ELEMENT_NAMES.firestorm],
          nameKey: k('final.firestormName'),
          summaryKey: k('final.firestormSummary'),
          responseKey: k('final.firestormResponse'),
          roles: ['all'],
          values: { warn: ET.fireWarn },
          difficultyValues: tiers((t) => ({
            lanes: ED[t].fireLanes,
            width: ED[t].fireHalf * 2,
            ...span(ED[t].fireMin, ED[t].fireMax, fdm(t)),
          })),
          compare: true,
        },
        {
          id: 'hailstorm',
          iconId: 'dgn_heart_hail',
          hits: [ELEMENT_NAMES.hail],
          nameKey: k('final.hailName'),
          summaryKey: k('final.hailSummary'),
          responseKey: k('final.hailResponse'),
          roles: ['all'],
          values: {
            seconds: ET.hailSeconds,
            every: ET.hailWaveEvery,
            warn: ET.hailWarn,
            radius: ET.hailR,
          },
          difficultyValues: tiers((t) => ({
            per: ED[t].hailPerWave,
            ...span(ED[t].hailMin, ED[t].hailMax, fdm(t)),
          })),
          compare: true,
        },
        {
          id: 'avalanche',
          iconId: 'dgn_heart_avalanche',
          hits: [ELEMENT_NAMES.avalanche],
          nameKey: k('final.avalancheName'),
          summaryKey: k('final.avalancheSummary'),
          responseKey: k('final.avalancheResponse'),
          roles: ['all'],
          values: { warn: ET.avalancheWarn },
          difficultyValues: tiers((t) => ({
            lanes: ED[t].avalancheLanes,
            ...span(ED[t].avalancheMin, ED[t].avalancheMax, fdm(t)),
          })),
          compare: true,
        },
        {
          id: 'storm-spires',
          iconId: 'dgn_heart_spires',
          hits: [ELEMENT_NAMES.spire],
          nameKey: k('final.spiresName'),
          summaryKey: k('final.spiresSummary'),
          responseKey: k('final.spiresResponse'),
          roles: ['all'],
          values: { charge: ET.spireCharge },
          difficultyValues: tiers((t) => ({
            spires: ED[t].spires,
            ...span(ED[t].spireMin, ED[t].spireMax, fdm(t)),
          })),
          compare: true,
        },
      ],
    },
    {
      id: 'stars',
      nameKey: k('final.phaseStarsName'),
      summaryKey: k('final.phaseStarsSummary'),
      values: { pace: FT.reducedPace },
      percentValues: ['pace'],
      mechanics: [
        {
          id: 'star-pillars',
          iconId: 'dgn_heart_wake_stone',
          hits: [FINAL_NAMES.wake, FINAL_NAMES.thrum],
          nameKey: cast(CC.wake),
          summaryKey: k('final.pillarsSummary'),
          responseKey: k('final.pillarsResponse'),
          roles: ['all'],
          values: { every: FT.pillarEvery, warn: FT.pillarWarn, knock: FT.riseKnockR },
          difficultyValues: tiers((t) => ({
            count: FD[t].pillarCount,
            cap: FD[t].pillarCap,
            ...span(FT.riseMin, FT.riseMax, fdm(t)),
            ...tierRange('t', FD[t].thrumMin, FD[t].thrumMax, fdm(t)),
          })),
          compare: true,
        },
        {
          id: 'storm-charged',
          iconId: 'dgn_heart_storm_charged',
          hits: [FINAL_NAMES.charged, FINAL_NAMES.chargedZone, FINAL_NAMES.arc],
          nameKey: k('final.chargedName'),
          summaryKey: k('final.chargedSummary'),
          responseKey: k('final.chargedResponse'),
          roles: ['all'],
          flags: ['important'],
          values: {
            arcReach: FT.arcReach,
            arcR: FT.arcR,
            every: FT.chargedEvery,
            zone: FT.chargedZoneR,
          },
          difficultyValues: tiers((t) => ({
            ...span(FD[t].chargedMin, FD[t].chargedMax, fdm(t)),
            ...tierRange('a', FT.arcMin, FT.arcMax, fdm(t)),
            ...tierRange('z', FT.chargedZoneMin, FT.chargedZoneMax, fdm(t)),
          })),
          compare: true,
        },
        {
          id: 'star-sky',
          iconId: 'dgn_heart_sky_strike',
          hits: [FINAL_NAMES.strike],
          nameKey: k('common.skyStrikeName'),
          summaryKey: k('final.skySummary'),
          responseKey: k('final.skyResponse'),
          roles: ['all'],
          values: { every: FT.skyEvery, warn: FT.skyWarn, radius: FT.skyR },
          difficultyValues: tiers((t) => ({
            marks: FD[t].skyMarks,
            spots: FD[t].skyPillarSpots,
            ...span(FT.skyMin, FT.skyMax, fdm(t)),
          })),
          compare: true,
        },
        {
          id: 'star-blade',
          iconId: 'dgn_heart_crossing_blade',
          hits: [FINAL_NAMES.blade],
          nameKey: k('common.crossingBladeName'),
          summaryKey: k('final.bladeSummary'),
          responseKey: k('final.bladeResponse'),
          roles: ['all'],
          flags: ['important'],
          values: { every: FT.bladeEvery, lock: FT.bladeLock },
          difficultyValues: tiers((t) => ({
            marks: FD[t].bladeMarks,
            ...span(FT.bladeMin, FT.bladeMax, fdm(t)),
          })),
          compare: true,
        },
        {
          id: 'fire-whirl',
          iconId: 'dgn_heart_fire_whirl',
          hits: [FINAL_NAMES.whirl],
          nameKey: k('final.whirlName'),
          summaryKey: k('final.whirlSummary'),
          responseKey: k('final.whirlResponse'),
          roles: ['all'],
          values: {
            every: FT.whirlEvery,
            warn: FT.whirlWarn,
            life: FT.whirlLife,
            speed: FT.whirlSpeed,
          },
          difficultyValues: tiers((t) => ({
            count: FD[t].whirlCount,
            ...span(FT.whirlMin, FT.whirlMax, fdm(t)),
          })),
          compare: true,
        },
      ],
    },
    {
      id: 'quarter-kits',
      nameKey: k('final.phaseKitsName'),
      summaryKey: k('final.phaseKitsSummary'),
      values: { delay: FT.kitDelay },
      mechanics: [
        {
          id: 'final-basalt-fist',
          iconId: 'dgn_heart_basalt_fist',
          hits: [FINAL_NAMES.fist, FINAL_NAMES.swell],
          nameKey: cast(FINAL_CASTS.fist),
          castId: FINAL_CASTS.fist,
          summaryKey: k('final.fistSummary'),
          responseKey: k('final.fistResponse'),
          roles: ['all'],
          flags: ['deadly'],
          values: { every: FT.fistEvery, radius: FT.fistR },
          difficultyValues: tiers((t) => ({
            cast: FD[t].fistCast,
            ...span(FT.fistMin, FT.fistMax, fpm(t)),
            ...tierRange('w', HT.waveMin, HT.waveMax, fdm(t)),
          })),
          compare: true,
        },
        {
          id: 'final-leaping-bolt',
          iconId: 'dgn_heart_leaping_bolt',
          hits: [FINAL_NAMES.bolt],
          nameKey: cast(FINAL_CASTS.bolt),
          castId: FINAL_CASTS.bolt,
          summaryKey: k('final.boltSummary'),
          responseKey: k('final.boltResponse'),
          roles: ['all'],
          values: {
            every: FT.boltEvery,
            cast: FT.boltCast,
            jump: FT.boltJump,
            growth: FT.boltGrowth,
          },
          difficultyValues: tiers((t) => span(FT.boltMin, FT.boltMax, fdm(t))),
          percentValues: ['growth'],
          compare: true,
        },
        {
          id: 'dust-devils',
          iconId: 'dgn_heart_dust_devil',
          hits: [FINAL_NAMES.devil],
          nameKey: k('final.devilName'),
          summaryKey: k('final.devilSummary'),
          responseKey: k('final.devilResponse'),
          roles: ['all'],
          values: {
            every: FT.devilEvery,
            warn: FT.devilWarn,
            life: FT.devilLife,
            throw: FT.devilKnockback,
          },
          difficultyValues: tiers((t) => ({
            count: FD[t].devilCount,
            ...span(FT.devilMin, FT.devilMax, fdm(t)),
          })),
          compare: true,
        },
        {
          id: 'tremor-cracks',
          iconId: 'dgn_heart_tremor',
          hits: [FINAL_NAMES.tremor],
          nameKey: k('final.tremorName'),
          summaryKey: k('final.tremorSummary'),
          responseKey: k('final.tremorResponse'),
          roles: ['all'],
          values: { every: FT.tremorEvery, warn: FT.tremorWarn, radius: FT.tremorR },
          difficultyValues: tiers((t) => ({
            count: FD[t].tremors,
            ...span(FT.tremorMin, FT.tremorMax, fdm(t)),
          })),
          compare: true,
        },
        {
          id: 'ember-marks',
          iconId: 'dgn_heart_ember_mark',
          hits: [FINAL_NAMES.embers],
          nameKey: k('final.emberName'),
          summaryKey: k('final.emberSummary'),
          responseKey: k('final.emberResponse'),
          roles: ['damage', 'healer'],
          availability: 'heroic',
          values: {
            every: FT.emberEvery,
            marks: FT.emberMarks,
            seconds: FT.emberSeconds,
            life: FT.emberLife,
            radius: FT.emberR,
            ...span(FT.emberMin, FT.emberMax, fdm('heroic')),
          },
        },
        {
          id: 'final-groaning-ice',
          iconId: 'dgn_heart_groaning_ice',
          hits: [FINAL_NAMES.underIce],
          nameKey: k('common.groaningIceName'),
          summaryKey: k('final.iceSummary'),
          responseKey: k('final.iceResponse'),
          roles: ['all'],
          availability: 'heroic',
          values: {
            every: FT.iceEvery,
            marks: FT.iceMarks,
            warn: FT.iceWarn,
            radius: FT.iceR,
            stun: FT.underIceSeconds,
            ...span(FT.iceMin, FT.iceMax, fdm('heroic')),
          },
        },
        {
          id: 'final-drawn-lightning',
          iconId: 'dgn_heart_drawn_lightning',
          hits: [FINAL_NAMES.drawn],
          nameKey: cast(BC.drawn),
          summaryKey: k('final.drawnSummary'),
          responseKey: k('final.drawnResponse'),
          roles: ['all'],
          availability: 'heroic',
          values: {
            every: FT.drawnEvery,
            marks: FT.drawnMarks,
            seconds: FT.drawnSeconds,
            reach: FT.drawnReach,
            ...span(FT.drawnMin, FT.drawnMax, fdm('heroic')),
          },
        },
        {
          id: 'stone-shell',
          iconId: 'dgn_heart_stone_shell',
          nameKey: k('final.shellName'),
          summaryKey: k('final.shellSummary'),
          responseKey: k('final.shellResponse'),
          roles: ['healer'],
          availability: 'heroic',
          values: {
            every: FT.shellEvery,
            marks: FT.shellMarks,
            absorb: Math.round(FT.shellAbsorb * fdm('heroic')),
            seconds: FT.shellSeconds,
          },
        },
      ],
    },
    {
      id: 'call',
      health: { at: [FP.intermissionAt[0] ?? 0, FP.intermissionAt[1] ?? 0] },
      nameKey: k('final.phaseCallName'),
      summaryKey: k('final.phaseCallSummary'),
      values: { first: FP.intermissionAt[0] ?? 0, second: FP.intermissionAt[1] ?? 0 },
      percentValues: ['first', 'second'],
      mechanics: [
        {
          id: 'call-of-the-quarters',
          iconId: 'dgn_heart_call',
          nameKey: cast(FPC.call),
          castId: FPC.call,
          summaryKey: k('final.callSummary'),
          responseKey: k('final.callResponse'),
          roles: ['all'],
          flags: ['important'],
          values: { seconds: FP.callSeconds },
          difficultyValues: tiers((t) => ({ adds: PD[t].adds, health: PD[t].addHealth })),
        },
        {
          id: 'splintered-strength',
          iconId: 'dgn_heart_splintered',
          hits: [FINAL_PHASE_NAMES.splinter],
          nameKey: k('final.splinteredName'),
          summaryKey: k('final.splinteredSummary'),
          responseKey: k('final.splinteredResponse'),
          roles: ['healer', 'damage'],
          values: { every: FP.splinterEvery, rise: FP.splinterRise },
          difficultyValues: tiers((t) => span(FP.splinterMin, FP.splinterMax, fdm(t))),
          percentValues: ['rise'],
          compare: true,
        },
        {
          id: 'shearing-blow',
          iconId: 'dgn_heart_shearing_blow',
          hits: [FINAL_PHASE_NAMES.shear],
          nameKey: cast(FPC.shear),
          castId: FPC.shear,
          summaryKey: k('final.shearSummary'),
          responseKey: k('final.shearResponse'),
          roles: ['tank', 'all'],
          flags: ['deadly', 'important'],
          values: {
            every: FP.shearEvery,
            cast: FP.shearCast,
            arc: FP.shearArcDeg,
            range: FP.shearRange,
          },
          difficultyValues: tiers((t) => ({
            ...tierRange('t', FP.shearTankMin, FP.shearTankMax, fpm(t)),
            ...tierRange('o', FP.shearOtherMin, FP.shearOtherMax, fpm(t)),
          })),
        },
        {
          id: 'splinter-heat',
          iconId: 'dgn_heart_splinter_heat',
          hits: [FINAL_PHASE_NAMES.trail, FINAL_PHASE_NAMES.coal],
          nameKey: k('final.heatSplinterName'),
          summaryKey: k('final.heatSplinterSummary'),
          responseKey: k('final.heatSplinterResponse'),
          roles: ['tank', 'all'],
          values: {
            radius: FP.trailR,
            step: FP.trailStep,
            life: FP.trailLife,
            every: FP.coalEvery,
            seconds: FP.coalSeconds,
            reach: FP.coalReach,
          },
          difficultyValues: tiers((t) => ({
            ...tierRange('t', FP.trailMin, FP.trailMax, fdm(t)),
            ...span(FP.coalMin, FP.coalMax, fpm(t)),
          })),
          compare: true,
        },
        {
          id: 'rime-toll',
          iconId: 'dgn_heart_rime_toll',
          hits: [FINAL_PHASE_NAMES.toll],
          nameKey: cast(FPC.toll),
          castId: FPC.toll,
          summaryKey: k('final.tollSummary'),
          responseKey: k('final.tollResponse'),
          roles: ['damage'],
          flags: ['interruptible', 'important'],
          values: { every: FP.tollEvery, cast: FP.tollCast },
          difficultyValues: tiers((t) => span(FP.tollMin, FP.tollMax, fdm(t))),
          compare: true,
        },
        {
          id: 'quenching-ring',
          iconId: 'dgn_heart_quenching_ring',
          hits: [FINAL_PHASE_NAMES.ring],
          nameKey: k('final.ringName'),
          summaryKey: k('final.ringSummary'),
          responseKey: k('final.ringResponse'),
          roles: ['all'],
          values: {
            every: FP.ringEvery,
            slow: FP.chillSlow,
            slowSeconds: FP.chillSeconds,
          },
          difficultyValues: tiers((t) => ({
            gaps: PD[t].ringGaps,
            ...span(FP.ringMin, FP.ringMax, fdm(t)),
          })),
          percentValues: ['slow'],
          compare: true,
        },
        {
          id: 'mounting-weight',
          iconId: 'dgn_heart_mounting_weight',
          hits: [FINAL_PHASE_NAMES.weight],
          nameKey: k('final.weightName'),
          summaryKey: k('final.weightSummary'),
          responseKey: k('final.weightResponse'),
          roles: ['tank'],
          flags: ['important'],
          values: { per: FP.weightPerTick, seconds: FP.weightSeconds, swap: FP.weightSwap },
          difficultyValues: tiers((t) => ({ step: PD[t].weightStep })),
          percentValues: ['step'],
        },
        {
          id: 'gale-pounce',
          iconId: 'dgn_heart_gale_pounce',
          hits: [FINAL_PHASE_NAMES.pounce, FINAL_PHASE_NAMES.buffet],
          nameKey: cast(FPC.pounce),
          castId: FPC.pounce,
          summaryKey: k('final.pounceSummary'),
          responseKey: k('final.pounceResponse'),
          roles: ['all'],
          values: {
            every: FP.pounceEvery,
            cast: FP.pounceCast,
            seconds: FP.tetherSeconds,
            reach: FP.buffetReach,
          },
          difficultyValues: tiers((t) => ({
            ...span(FP.pounceMin, FP.pounceMax, fdm(t)),
            ...tierRange('b', FP.buffetMin, FP.buffetMax, fdm(t)),
          })),
          compare: true,
        },
        {
          id: 'storm-orbs',
          iconId: 'dgn_heart_storm_orb',
          hits: [FINAL_NAMES.orb],
          nameKey: k('final.orbName'),
          summaryKey: k('final.orbSummary'),
          responseKey: k('final.orbResponse'),
          roles: ['all'],
          values: { every: FP.orbEvery, life: FT.orbLife },
          difficultyValues: tiers((t) => ({
            count: PD[t].pounceOrbs,
            ...span(FT.orbMin, FT.orbMax, fdm(t)),
            ...tierRange('b', FT.orbBurstMin, FT.orbBurstMax, fdm(t)),
          })),
          compare: true,
        },
      ],
    },
    {
      id: 'all-awake',
      health: { from: FP.finalAt, to: 0 },
      nameKey: k('final.phaseFinalName'),
      summaryKey: k('final.phaseFinalSummary'),
      values: { final: FP.finalAt },
      percentValues: ['final'],
      mechanics: [
        {
          id: 'every-star',
          iconId: 'dgn_heart_every_star',
          nameKey: k('final.awakeName'),
          summaryKey: k('final.awakeSummary'),
          responseKey: k('final.awakeResponse'),
          roles: ['all'],
          values: { pace: FT.finalPace },
          percentValues: ['pace'],
        },
        {
          id: 'masterless-fury',
          iconId: 'dgn_heart_masterless_fury',
          hits: [FINAL_PHASE_NAMES.fury],
          nameKey: k('final.furyName'),
          summaryKey: k('final.furySummary'),
          responseKey: k('final.furyResponse'),
          roles: ['all'],
          flags: ['deadly'],
          values: { after: FP.enrageAfter, every: FP.furyEvery, rise: FP.furyRise },
          difficultyValues: tiers((t) => span(FP.furyMin, FP.furyMax, fdm(t))),
          percentValues: ['rise'],
          compare: true,
        },
      ],
    },
    forgeFury('final'),
  ],
  tips: {
    tank: k('final.tipTank'),
    healer: k('final.tipHealer'),
    damage: k('final.tipDamage'),
  },
  tipValues: { swap: ET.swapAt },
  heroicNotes: [
    k('final.heroicBurst'),
    k('final.heroicKits'),
    k('final.heroicOpposing'),
    k('final.heroicCall'),
    k('common.heroicFury'),
  ],
  heroicNoteValues: {
    bMin: FO.burst.heroic.min,
    bMax: FO.burst.heroic.max,
    adds: PD.heroic.adds,
    minutes: heroicMinutes('final'),
  },
};

/** The Smith's Heart's journal: its five encounters in route order. */
export const SMITH_HEART_JOURNAL: DungeonJournalDef = {
  dungeonId: SMITH_HEART_DUNGEON,
  bosses: [COUNCIL, BREATH, QUENCH, HEAT, FINAL],
};
