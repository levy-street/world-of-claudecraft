// Localized names and lines for the descent's high points: Pact Evolutions
// (sim/content/delves/pact_evolutions.ts), the perilous passage (perilous_paths.ts)
// and the Runaway (sim/delves/runaway.ts). Pure: ids in, strings out.

import {
  PACT_EVOLUTIONS_BY_PACT,
  PACT_EVOLVE_COPIES,
} from '../../../sim/content/delves/pact_evolutions';
import { PERILS } from '../../../sim/content/delves/perilous_paths';
import { copiesToEvolve, evolvedPact } from '../../../sim/delves/pact_evolutions';
import { perilOfChoice } from '../../../sim/delves/perilous_path';
import type { SimEvent } from '../../../sim/types';
import { formatNumber, type TranslationKey, t } from '../../i18n';
import type { DescentEventLine, DescentEventNames } from './descent_view';

const K = 'hudChrome.descentPeaks';
const num = (n: number): string => formatNumber(n, { maximumFractionDigits: 0 });

export function evolutionName(pactId: string): string {
  return t(`${K}.evolution.${pactId}.name` as TranslationKey);
}
export function evolutionDescription(pactId: string): string {
  return t(`${K}.evolution.${pactId}.desc` as TranslationKey);
}
export function perilName(id: string): string {
  return t(`${K}.peril.${id}.name` as TranslationKey);
}
export function perilDescription(id: string): string {
  return t(`${K}.peril.${id}.desc` as TranslationKey);
}

/** The evolved name of a held Pact, or null while it has not evolved. */
export function evolvedName(pactId: string, votives: readonly string[]): string | null {
  return evolvedPact(pactId, votives) ? evolutionName(pactId) : null;
}

/** What an offered card says about its evolution: that this copy completes it, or how
 *  far along it would be. Null for a Pact not started, already evolved, or without one. */
export function evolveSynergyLine(pactId: string, held: readonly string[]): string | null {
  const left = copiesToEvolve(pactId, held);
  if (left === 0 || left === PACT_EVOLVE_COPIES) return null;
  const name = evolutionName(pactId);
  return left === 1
    ? t(`${K}.evolveNow`, { name, effect: evolutionDescription(pactId) })
    : t(`${K}.evolveProgress`, {
        name,
        count: num(PACT_EVOLVE_COPIES - left + 1),
        total: num(PACT_EVOLVE_COPIES),
      });
}

/** A Pact's tooltip line about its evolution, reached or not; null when it has none. */
export function evolutionTipLine(
  pactId: string,
  pactName: string,
  votives: readonly string[],
): string | null {
  if (!PACT_EVOLUTIONS_BY_PACT[pactId]) return null;
  const effect = evolutionDescription(pactId);
  return evolvedPact(pactId, votives)
    ? t(`${K}.evolvedTip`, { pact: pactName, effect })
    : t(`${K}.evolvesTip`, {
        count: num(PACT_EVOLVE_COPIES),
        name: evolutionName(pactId),
        effect,
      });
}

/** The tracker's line for the floor's peril, or for the passage waiting here. */
export function perilTrackerLine(
  peril: string | null | undefined,
  ahead: string | null | undefined,
): { line: string; name: string; desc: string } | null {
  const id = peril ?? ahead;
  if (!id || !PERILS[id]) return null;
  const name = perilName(id);
  return {
    name,
    line: t(peril ? `${K}.perilLine` : `${K}.perilAheadLine`, { name }),
    desc: peril ? perilDescription(id) : `${perilDescription(id)} ${t(`${K}.pathReward`)}`,
  };
}

/** The chat line and banner for one of these events; null for anything else. */
export function descentPeakEventLine(
  ev: SimEvent,
  names: DescentEventNames,
  pactName: (id: string) => string,
  goblinName: string,
): DescentEventLine | null {
  if (ev.type === 'descentEvolved') {
    const name = evolutionName(ev.pactId);
    const pact = pactName(ev.pactId);
    if (ev.playerId !== names.me) {
      const player = names.playerName(ev.playerId);
      return { text: t(`${K}.evolvedAlly`, { player, pact, name }), tone: 'info' };
    }
    const effect = evolutionDescription(ev.pactId);
    return { text: t(`${K}.evolvedSelf`, { pact, name, effect }), tone: 'gain' };
  }
  if (ev.type === 'descentRunaway') {
    if (ev.phase === 'escaped') return { text: t(`${K}.runawayEscaped`), tone: 'info' };
    if (ev.phase === 'caught') {
      const text = t(`${K}.runawayCaught`);
      return { text, tone: 'gain', banner: text };
    }
    return {
      text: t(`${K}.runawaySighted`, { name: goblinName, seconds: num(ev.seconds ?? 0) }),
      tone: 'gain',
      banner: t(`${K}.runawayBanner`, { name: goblinName }),
    };
  }
  if (ev.type !== 'delveShrineChosen') return null;
  const peril = perilOfChoice(ev.choiceId);
  if (!peril) return null;
  const name = perilName(peril.id);
  return ev.playerId === names.me
    ? {
        text: t(`${K}.pathSelf`, { name, effect: perilDescription(peril.id) }),
        tone: 'warn',
      }
    : {
        text: t(`${K}.pathAlly`, { player: names.playerName(ev.playerId), name }),
        tone: 'warn',
      };
}
