// "Right now" lines for a Votive or Resonance tooltip: every stat the held
// copies grant, summed (cuts combine as 1 - (1 - a)^n, like the sim), and the
// run-scaling ones (floors cleared, Luck, elites killed, Candles, Pressure,
// Vow counts, movement speed) at their current value. Pure: no DOM, every
// string from delveUi.descent.stat.* / delveUi.descent.live.*.

import {
  DELVE_VOTIVE_MULT_KEYS,
  type DelveVotiveEffect,
} from '../../../sim/content/delves/votive_cards';
import type { DelveVotiveSpecial } from '../../../sim/content/delves/votives';
import { DELVE_VOTIVES } from '../../../sim/content/delves/votives';
import { VOTIVE_RARITY } from '../../../sim/delves/votive_core';
import { echoCount, VOTIVE_FX } from '../../../sim/delves/votive_effects';
import type { DelveVow } from '../../../sim/types';
import { formatNumber, type TranslationKey, t, tOptional } from '../../i18n';

/** The run state the scaling stats read (all on the descent wire). */
export interface VotiveLiveState {
  luck: number;
  floors: number;
  eliteKills: number;
  candles: number;
  candlesSpent: number;
  stride: number;
  pressure: number;
  /** Votives held per Vow, and Resonance stacks per Vow. */
  vowCards: Partial<Record<DelveVow, number>>;
  resonance: Partial<Record<DelveVow, number>>;
}

export interface VotiveStatSource {
  effect: DelveVotiveEffect;
  special?: DelveVotiveSpecial;
}

type Fmt = 'pct' | 'num' | 'sec';

const pct = (v: number): string => formatNumber(v, { style: 'percent', maximumFractionDigits: 1 });
const fmt = (v: number, f: Fmt): string =>
  f === 'pct' ? pct(v) : formatNumber(v, { maximumFractionDigits: f === 'sec' ? 1 : 0 });

/** Format for each stat key (default: percent). */
const NUM_KEYS = new Set([
  'candleCap',
  'candles',
  'dotSpread',
  'dotSpreadBoost',
  'drift',
  'eliteMarksBonus',
  'everwick',
  'extraCards',
  'finishMarks',
  'flicker',
  'gutter',
  'hoard',
  'jackpot',
  'ledger',
  'luck',
  'luckPerSpeed',
  'martyr',
  'nextOfferSmall',
  'rerolls',
  'restLuck',
  'restOffer',
  'snakeEyes',
  'wheel',
]);
const SEC_KEYS = new Set([
  'critCdrSec',
  'floorCdrSec',
  'bracing',
  'killFreeCastSec',
  'lantern',
  'phoenix',
  'vigilWard',
  'windWard',
]);
/** Flags and one-shots with nothing to sum: no "right now" line. */
const SKIP_KEYS = new Set(['snuffCandles', 'fullRespawn', 'walkingFlame']);
const MULT_GLOBALS = new Set(['castPushbackReduction']);

function line(key: string, v: number, extra: Record<string, string> = {}): string | null {
  const f: Fmt = NUM_KEYS.has(key) ? 'num' : SEC_KEYS.has(key) ? 'sec' : 'pct';
  return (
    tOptional(`delveUi.descent.stat.${key}` as TranslationKey, { v: fmt(v, f), ...extra }) ?? null
  );
}

/** The summed value of `perCopy` over `copies` copies of one source. */
function summed(perCopy: number, copies: number, mult: boolean): number {
  return mult ? 1 - (1 - perCopy) ** copies : perCopy * copies;
}

/** An echo chance: plain below 100%, then the sure share and the odds of the next echo. */
function echoLine(key: string, prefix: 'echo' | 'dotEcho', v: number, share: number) {
  const sure = echoCount(v, 1);
  if (sure === 0) return line(key, v);
  const rest = v - sure;
  if (rest < 0.001) return line(`${prefix}Sure`, v, { a: pct(sure * share) });
  return line(`${prefix}Past`, rest, { a: pct(sure * share), b: pct((sure + 1) * share) });
}

/**
 * One special key's live value and extra placeholders, given its summed
 * per-copy value `v` and the copy count. Null when the key shows no line.
 */
function specialLine(key: string, v: number, copies: number, s: VotiveLiveState): string | null {
  const n = (x: number): string => formatNumber(x, { maximumFractionDigits: 0 });
  switch (key) {
    case 'perFloorPct':
    case 'perFloorHp':
      return line(key, v * s.floors, { n: n(s.floors) });
    case 'perFloorShield':
      return line(key, v * s.floors, { n: n(s.floors) });
    case 'depthBurnPct':
      return line(key, v * Math.floor(s.floors / VOTIVE_FX.depthBurnEvery), { n: n(s.floors) });
    case 'eliteKillPct':
      return line(key, v * s.eliteKills, { n: n(s.eliteKills) });
    case 'dmgPerLuck':
    case 'floorRestorePerLuck':
      return line(key, v * s.luck, { n: n(s.luck) });
    case 'cutPerLuck':
      return line(key, Math.min(0.2 * copies, v * s.luck), { n: n(s.luck) });
    case 'critPer3Luck':
      return line(key, v * Math.floor(s.luck / 3), { n: n(s.luck) });
    case 'speedPerLuck':
      return line(key, Math.min(VOTIVE_RARITY.speedPerLuckCapPerCopy * copies, v * s.luck), {
        n: n(s.luck),
      });
    case 'perEmberPct':
    case 'emberCritBlast':
      return line(key, v * (s.vowCards.ember ?? 0), { n: n(s.vowCards.ember ?? 0) });
    case 'perGraceHeal':
      return line(key, v * (s.vowCards.grace ?? 0), { n: n(s.vowCards.grace ?? 0) });
    case 'emberResPct':
    case 'emberResBurnPct':
      return line(key, v * (s.resonance.ember ?? 0), { n: n(s.resonance.ember ?? 0) });
    case 'wardResShield':
      return line(key, v * (s.resonance.ward ?? 0), { n: n(s.resonance.ward ?? 0) });
    case 'perCandleDmg':
    case 'perCandleHp':
      return line(key, v * s.candles, { n: n(s.candles) });
    case 'candleSpentPct':
      return line(key, v * s.candlesSpent, { n: n(s.candlesSpent) });
    case 'pressurePct':
    case 'pressureExplodePct':
      return line(key, v * s.pressure, { n: n(s.pressure) });
    case 'dmgPerSpeed':
    case 'dodgePerSpeed':
      return line(key, v * s.stride, { n: pct(s.stride) });
    case 'luckPerSpeed':
      return line(key, Math.floor(s.stride * 100 * v + 1e-9), {
        n: pct(s.stride),
      });
    case 'echoChance':
      return echoLine(key, 'echo', v, VOTIVE_FX.echoFraction);
    case 'dotEchoChance':
      return echoLine(key, 'dotEcho', v, VOTIVE_FX.dotEchoFraction);
    case 'killStackPct':
      return line(key, v * 5);
    case 'lantern':
      return line(key, Math.max(VOTIVE_FX.lanternMinSec, VOTIVE_FX.lanternBaseSec - (copies - 1)));
    case 'phoenix':
      return line(key, VOTIVE_FX.phoenixImmuneSec + (copies - 1));
    case 'vigilWard':
      return line(
        key,
        Math.max(VOTIVE_FX.vigilWardMinSec, VOTIVE_FX.vigilWardBaseSec - (copies - 1)),
      );
    case 'flicker':
      return line(key, VOTIVE_FX.flickerYards);
    case 'comet':
      return line(key, v, { n: n(VOTIVE_FX.cometYards) });
    case 'dotSpread':
      return copies > 1
        ? line(
            'dotSpreadBoost',
            VOTIVE_FX.spreadRange + VOTIVE_FX.spreadRangePerCopy * (copies - 1),
            {
              d: pct(VOTIVE_FX.spreadDmgPerCopy * (copies - 1)),
            },
          )
        : line(key, VOTIVE_FX.spreadRange);
    case 'bracing':
      return line(key, 8 + 4 * (copies - 1));
    case 'windWard':
      return line(key, Math.max(4, 10 - 2 * (copies - 1)));
    case 'lowHpGuard':
      return line(key, VOTIVE_FX.shellHealPct, { n: n(copies) });
    default:
      return line(key, v);
  }
}

/** Every "right now" line for `copies` copies of one Votive or Resonance. */
export function votiveStatLines(
  src: VotiveStatSource,
  copies: number,
  state: VotiveLiveState,
): string[] {
  const out: string[] = [];
  const c = Math.max(1, copies);
  for (const [key, per] of Object.entries(src.effect.global ?? {})) {
    if (typeof per !== 'number' || per === 0) continue;
    const v = summed(per, c, MULT_GLOBALS.has(key));
    let extra: Record<string, string> = {};
    if (key === 'critDmgPhysPct') extra = { total: pct(2 + v) };
    else if (key === 'critDmgSpellPct' || key === 'critDmgHealPct') extra = { total: pct(1.5 + v) };
    const text = line(`g_${key}`, v, extra);
    if (text) out.push(text);
  }
  for (const [key, per] of Object.entries(src.effect.stats ?? {})) {
    if (typeof per !== 'number' || per === 0) continue;
    const text = line(`s_${key}`, per * c);
    if (text) out.push(text);
  }
  for (const [key, per] of Object.entries(src.special ?? {})) {
    if (typeof per !== 'number' || per === 0 || SKIP_KEYS.has(key)) continue;
    const mult = DELVE_VOTIVE_MULT_KEYS.has(key as keyof DelveVotiveSpecial);
    const text = specialLine(key, summed(per, c, mult), c, state);
    if (text) out.push(text);
  }
  return out;
}

/** The lines for a held Votive id (none for an unknown id). */
export function votiveIdStatLines(id: string, copies: number, state: VotiveLiveState): string[] {
  const def = DELVE_VOTIVES[id];
  return def ? votiveStatLines(def, copies, state) : [];
}

/** The header over the lines ("Right now:" or "Right now, from 3 copies:"). */
export function votiveLiveHeader(copies: number): string {
  return copies > 1
    ? t('delveUi.descent.live.headerCopies', {
        count: formatNumber(copies, { maximumFractionDigits: 0 }),
      })
    : t('delveUi.descent.live.header');
}
