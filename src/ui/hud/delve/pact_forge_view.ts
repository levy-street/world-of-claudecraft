// Pure view core for the Pact Forge's window (sim/delves/pact_forge.ts): what the player
// can burn, the heat it gives, and which held Pacts that heat buys one more copy of. The
// window (pact_forge_window.ts) only writes it out.

import { DELVE_VOTIVES } from '../../../sim/content/delves/votives';
import { copiesToEvolve, evolvedPact } from '../../../sim/delves/pact_evolutions';
import {
  afterBurning,
  FORGE_BURNS,
  FORGE_HEAT,
  forgeAllows,
  forgeCost,
  forgeHeat,
} from '../../../sim/delves/pact_forge';
import { stackCounts, VOTIVE_TIER_ORDER } from '../../../sim/delves/votive_core';
import type { DelveVotiveTier } from '../../../sim/types';
import { formatList, formatNumber, t } from '../../i18n';
import { evolutionName, evolvedName } from './descent_peaks_view';
import { votiveDescription, votiveName, votiveTierLabel } from './descent_view';

const K = 'hudChrome.descentPeaks';
const num = (n: number): string => formatNumber(n, { maximumFractionDigits: 0 });
const tierOf = (id: string): DelveVotiveTier => DELVE_VOTIVES[id]?.tier ?? 'd';
const rank = (id: string): number => VOTIVE_TIER_ORDER.indexOf(tierOf(id));

/** One Pact as the window names it. */
interface ForgePact {
  id: string;
  label: string;
  description: string;
  tier: DelveVotiveTier;
  tierLabel: string;
}

export interface ForgeChip extends ForgePact {
  /** Heat it gives when burned, or costs when copied. */
  heat: string;
  disabled: boolean;
  /** The evolution copying it completes, or null. */
  evolves: string | null;
}

export interface ForgeView {
  burnable: ForgeChip[];
  /** The three slots, empty ones null. */
  slots: (ForgePact | null)[];
  heat: number;
  heatLine: string;
  copies: ForgeChip[];
  /** What striking would break: an evolution losing its third copy. */
  warning: string | null;
  ready: boolean;
}

function pact(id: string, count: number, votives: readonly string[]): ForgePact {
  const name = evolvedName(id, votives) ?? votiveName(id);
  const tier = tierOf(id);
  return {
    id,
    label: count > 1 ? t('delveUi.descent.stacked', { count: num(count), name }) : name,
    description: votiveDescription(id),
    tier,
    tierLabel: votiveTierLabel(tier),
  };
}

export function pactForgeView(
  votives: readonly string[],
  burn: readonly string[],
  pactId: string | null,
): ForgeView {
  const left = afterBurning(votives, burn) ?? [...votives];
  const heat = forgeHeat(burn);
  const stacks = stackCounts(left);
  const nearest = (id: string): number => Number(copiesToEvolve(id, left) === 1);
  const struck = pactId ? [...left, pactId] : left;
  const broken = [...new Set(burn)].filter(
    (id) => evolvedPact(id, votives) && !evolvedPact(id, struck),
  );
  return {
    // Weakest first: what a build can spare.
    burnable: [...stacks]
      .sort((a, b) => rank(a.id) - rank(b.id) || a.count - b.count)
      .map(({ id, count }) => ({
        ...pact(id, count, left),
        heat: t(`${K}.forgeGives`, { heat: num(FORGE_HEAT[tierOf(id)]) }),
        disabled: burn.length >= FORGE_BURNS,
        evolves: null,
      })),
    slots: Array.from({ length: FORGE_BURNS }, (_, i) => (burn[i] ? pact(burn[i], 1, []) : null)),
    heat,
    heatLine: t(`${K}.forgeHeat`, { heat: num(heat) }),
    // Strongest first, a copy that evolves its Pact ahead of its tier.
    copies: [...stacks]
      .sort((a, b) => nearest(b.id) - nearest(a.id) || rank(b.id) - rank(a.id) || b.count - a.count)
      .map(({ id, count }) => {
        return {
          ...pact(id, count, left),
          heat: t(`${K}.forgeCosts`, { heat: num(forgeCost(id)) }),
          disabled: heat < forgeCost(id),
          evolves: nearest(id) === 1 ? t(`${K}.forgeEvolves`, { name: evolutionName(id) }) : null,
        };
      }),
    warning:
      broken.length > 0
        ? t(`${K}.forgeBreaks`, { name: formatList(broken.map(evolutionName)) })
        : null,
    ready: !!pactId && forgeAllows(votives, { burn: [...burn], pactId }),
  };
}
