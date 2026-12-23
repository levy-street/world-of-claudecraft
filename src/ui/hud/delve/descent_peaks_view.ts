// Localized names and lines for the descent's high points: Pact Evolutions
// (sim/content/delves/pact_evolutions.ts), the perilous passage (perilous_paths.ts)
// and the Runaway (sim/delves/runaway.ts). Pure: ids in, strings out.

import {
  PACT_EVOLUTIONS_BY_PACT,
  PACT_EVOLVE_COPIES,
} from '../../../sim/content/delves/pact_evolutions';
import { PERILS } from '../../../sim/content/delves/perilous_paths';
import { copiesToEvolve, evolvedPact } from '../../../sim/delves/pact_evolutions';
import { parseForgeChoice } from '../../../sim/delves/pact_forge';
import { perilOfChoice } from '../../../sim/delves/perilous_path';
import type { SimEvent } from '../../../sim/types';
import { formatList, formatNumber, type TranslationKey, t } from '../../i18n';
import { nemesisName } from '../../nemesis_mark';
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

/** What an offered card says about its evolution: that it completes it, or how far along
 *  it would be (a Prismatic card brings two copies). Null for a Pact already evolved or
 *  without an evolution, and for the first plain copy of one. */
export function evolveSynergyLine(
  pactId: string,
  held: readonly string[],
  copies = 1,
): string | null {
  const left = copiesToEvolve(pactId, held);
  if (left === 0 || (left === PACT_EVOLVE_COPIES && copies === 1)) return null;
  const name = evolutionName(pactId);
  return left <= copies
    ? t(`${K}.evolveNow`, { name, effect: evolutionDescription(pactId) })
    : t(`${K}.evolveProgress`, {
        name,
        count: num(PACT_EVOLVE_COPIES - left + copies),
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

function nemesisCount(kills: number): string {
  return kills === 1 ? t(`${K}.nemesisOnce`) : t(`${K}.nemesisTimes`, { count: num(kills) });
}

/** The tracker's Nemesis line: who it is, with its count and its prize as the tooltip. */
export function nemesisTrackerLine(
  nemesis: { mobId: string; kills: number } | null | undefined,
): { line: string; name: string; desc: string } | null {
  if (!nemesis) return null;
  const name = nemesisName(nemesis.mobId);
  return {
    name,
    line: t(`${K}.nemesisLine`, { name }),
    desc: `${nemesisCount(nemesis.kills)} ${t(`${K}.nemesisPrize`)}`,
  };
}

/** The end screen's line about the Nemesis a fall made, or fed. */
export function nemesisEndLine(nemesis: { mobId: string; kills: number }): string {
  const name = nemesisName(nemesis.mobId);
  return nemesis.kills === 1
    ? t(`${K}.nemesisNew`, { name })
    : t(`${K}.nemesisAgain`, { name, count: num(nemesis.kills) });
}

/** A cleared floor against the best run: ahead, behind, or past it. Null without one. */
export function paceLine(ev: {
  pace?: number;
  pastBest?: true;
}): { text: string; tone: 'ahead' | 'behind' | 'past' } | null {
  if (ev.pastBest) return { text: t(`${K}.pacePast`), tone: 'past' };
  if (ev.pace === undefined) return null;
  const gap = Math.abs(Math.round(ev.pace));
  if (gap === 0) return { text: t(`${K}.paceEven`), tone: 'ahead' };
  const time =
    gap < 60
      ? t(`${K}.paceSec`, { seconds: num(gap) })
      : t(`${K}.paceMin`, { minutes: num(Math.floor(gap / 60)), seconds: num(gap % 60) });
  return ev.pace < 0
    ? { text: t(`${K}.paceAhead`, { time }), tone: 'ahead' }
    : { text: t(`${K}.paceBehind`, { time }), tone: 'behind' };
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
  if (ev.type === 'descentNemesis') {
    const name = nemesisName(ev.mobId);
    return ev.phase === 'met'
      ? {
          text: `${t(`${K}.nemesisMet`, { name })} ${nemesisCount(ev.kills)}`,
          tone: 'warn',
          banner: t(`${K}.nemesisLine`, { name }),
        }
      : {
          text: t(`${K}.nemesisBeaten`, { name }),
          tone: 'gain',
          banner: t(`${K}.nemesisBeatenBanner`),
        };
  }
  if (ev.type !== 'delveShrineChosen') return null;
  const deal = parseForgeChoice(ev.choiceId);
  if (deal) {
    const vars = { burned: formatList(deal.burn.map(pactName)), pact: pactName(deal.pactId) };
    if (ev.playerId === names.me) return { text: t(`${K}.forgedSelf`, vars), tone: 'gain' };
    const player = names.playerName(ev.playerId);
    return { text: t(`${K}.forgedAlly`, { ...vars, player }), tone: 'info' };
  }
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
