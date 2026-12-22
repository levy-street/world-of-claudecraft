// What the end-of-run screen says (descent_end_screen.ts draws it): pure strings
// from the sim's descentEnded event, this client's damage tally and the Endless
// board. The sim decides depth, best and build; the tally adds what only the
// client counted (damage, the biggest hit, the blow that ended it).

import { ENDLESS_MILESTONES } from '../../../sim/content/delves/escalation';
import { DELVE_VOTIVES } from '../../../sim/content/delves/votives';
import { VOTIVE_TIER_ORDER } from '../../../sim/delves/votive_core';
import { DESCENT_TIER_DEFS } from '../../../sim/descent_tier';
import type { DelveVotiveTier, SimEvent } from '../../../sim/types';
import type { DescentEndlessEntry } from '../../../world_api';
import { deedName } from '../../deed_i18n';
import { descentTierName } from '../../descent_tier';
import { formatNumber, t } from '../../i18n';
import { descentDailyClock } from '../descent_daily_view';
import { curseDescription, curseName } from './descent_extras_view';
import { evolvedName } from './descent_peaks_view';
import { votiveDescription, votiveName, votiveTierLabel } from './descent_view';

export type DescentEndedEvent = Extract<SimEvent, { type: 'descentEnded' }>;

/** The client's half of the report (votive_tally.ts snapshots it as the run ends). */
export interface DescentRunTally {
  damage: number;
  /** The Pacts' share of that damage, 0..1. */
  pactShare: number;
  biggestHit: number;
  topPact: { id: string; amount: number } | null;
  killer: { name: string; ability: string | null } | null;
}

export interface DescentEndPact {
  id: string;
  label: string;
  description: string;
  tier: DelveVotiveTier;
  tierLabel: string;
}

export interface DescentEndView {
  outcome: DescentEndedEvent['outcome'];
  title: string;
  floor: string;
  /** "New personal best!", or the best this run fell short of; null when neither fits. */
  record: { text: string; isNew: boolean } | null;
  killer: string | null;
  stats: { label: string; value: string }[];
  pacts: DescentEndPact[];
  /** "+12 more" past the shown Pacts, or null. */
  morePacts: string | null;
  curses: { name: string; description: string }[];
  topPact: string | null;
  /** What was just out of reach: the next milestone, the next rival, new Codex rows. */
  hooks: string[];
}

/** Pacts the screen names before it folds the rest into a count. */
export const END_PACTS_SHOWN = 12;

const num = (n: number): string => formatNumber(n, { maximumFractionDigits: 0 });

/** The nearest rung above `best`: a Sigil tier or an Endless milestone deed. */
export function nextDescentGoal(best: number): { name: string; depth: number } | null {
  const sigil = DESCENT_TIER_DEFS.find((d) => d.threshold > best);
  const deed = ENDLESS_MILESTONES.find((m) => m.depth > best);
  if (sigil && (!deed || sigil.threshold <= deed.depth)) {
    return { name: descentTierName(sigil), depth: sigil.threshold };
  }
  return deed ? { name: deedName(deed.deedId), depth: deed.depth } : null;
}

/** The first rival above `depth` on a board (deepest first), never the viewer. */
export function nextRival(
  leaders: readonly DescentEndlessEntry[],
  depth: number,
  viewer: string,
): DescentEndlessEntry | null {
  const me = viewer.toLowerCase();
  let out: DescentEndlessEntry | null = null;
  for (const entry of leaders) {
    if (entry.depth < depth || entry.name.toLowerCase() === me) continue;
    if (!out || entry.depth <= out.depth) out = entry;
  }
  return out;
}

function tierRank(id: string): number {
  return VOTIVE_TIER_ORDER.indexOf(DELVE_VOTIVES[id]?.tier ?? 'd');
}

export function descentEndView(
  ev: DescentEndedEvent,
  tally: DescentRunTally,
  rival: DescentEndlessEntry | null,
): DescentEndView {
  // Strongest first, then the most stacked: the build at a glance.
  const pacts = [...ev.pacts].sort((a, b) => tierRank(b[0]) - tierRank(a[0]) || b[1] - a[1]);
  const shown = pacts.slice(0, END_PACTS_SHOWN);
  const hidden = pacts.slice(END_PACTS_SHOWN).reduce((n, [, count]) => n + count, 0);
  const stats = [
    { label: t('hudChrome.descentEnd.time'), value: descentDailyClock(ev.seconds) },
    { label: t('hudChrome.descentEnd.kills'), value: num(ev.kills) },
  ];
  if (tally.damage > 0) {
    stats.push(
      { label: t('hudChrome.descentEnd.damage'), value: num(tally.damage) },
      {
        label: t('hudChrome.descentEnd.pactShare'),
        value: formatNumber(tally.pactShare, { style: 'percent', maximumFractionDigits: 0 }),
      },
      { label: t('hudChrome.descentEnd.biggestHit'), value: num(tally.biggestHit) },
    );
  }
  const hooks: string[] = [];
  // A Weekly keeps its own records, so the all-time goals and rivals stay out of it.
  if (ev.entry !== 'weekly') {
    const goal = nextDescentGoal(Math.max(ev.best, ev.depth));
    if (goal) {
      hooks.push(
        t('hudChrome.descentEnd.next', { name: goal.name, count: num(goal.depth - ev.depth) }),
      );
    }
    if (rival) {
      hooks.push(
        t('hudChrome.descentEnd.rival', {
          name: rival.name,
          count: num(rival.depth - ev.depth + 1),
        }),
      );
    }
  }
  if (ev.found > 0) hooks.push(t('hudChrome.descentEnd.found', { count: num(ev.found) }));
  const { killer, topPact } = tally;
  return {
    outcome: ev.outcome,
    title: t(`hudChrome.descentEnd.${ev.outcome}`),
    floor: t('hudChrome.descentEnd.floor', { depth: num(ev.depth) }),
    record: ev.newBest
      ? { text: t('hudChrome.descentEnd.newBest'), isNew: true }
      : ev.best > ev.depth && ev.entry !== 'weekly'
        ? { text: t('hudChrome.descentEnd.best', { depth: num(ev.best) }), isNew: false }
        : null,
    killer:
      ev.outcome !== 'fallen' || !killer
        ? null
        : killer.ability
          ? t('hudChrome.descentEnd.killedWith', { name: killer.name, ability: killer.ability })
          : t('hudChrome.descentEnd.killedBy', { name: killer.name }),
    stats,
    pacts: shown.map(([id, count]) => {
      const tier = DELVE_VOTIVES[id]?.tier ?? 'd';
      const name = evolvedName(id, Array(count).fill(id)) ?? votiveName(id);
      return {
        id,
        label: count > 1 ? t('delveUi.descent.stacked', { count: num(count), name }) : name,
        description: votiveDescription(id),
        tier,
        tierLabel: votiveTierLabel(tier),
      };
    }),
    morePacts: hidden > 0 ? t('hudChrome.descentEnd.more', { count: num(hidden) }) : null,
    curses: ev.curses.map((id) => ({ name: curseName(id), description: curseDescription(id) })),
    topPact: topPact
      ? t('hudChrome.descentEnd.topPact', {
          name: votiveName(topPact.id),
          amount: num(topPact.amount),
        })
      : null,
    hooks,
  };
}
