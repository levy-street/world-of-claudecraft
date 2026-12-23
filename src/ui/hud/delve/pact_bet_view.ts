// Localized names and lines for the two gambles on a Pact offer (sim/delves/pact_bet.ts):
// a Prismatic card, and Double or Nothing. Pure: ids in, strings out.

import { betPrize, PACT_BET } from '../../../sim/delves/pact_bet';
import type { DelveVotiveOffer, SimEvent } from '../../../sim/types';
import { formatNumber, type TranslationKey, t } from '../../i18n';

const K = 'hudChrome.descentPeaks';
const num = (n: number): string => formatNumber(n, { maximumFractionDigits: 0 });

/** How long the coin is in the air: the result shows once it lands. */
export const BET_FLIP_MS = 900;

/** The bet button of one card: its label, the label once armed, and what is at stake. */
export interface PactBetView {
  label: string;
  arm: string;
  stake: string;
  aria: string;
}

/** The bet this card can take, or null when it cannot rise any further. */
export function pactBetView(
  offer: Pick<DelveVotiveOffer, 'gift' | 'prismatic'>,
  pactId: string,
  name: string,
): PactBetView | null {
  const prize = betPrize(offer, pactId);
  if (!prize) return null;
  const stake =
    prize === 'prismatic'
      ? t(`${K}.betStakePrismatic`)
      : t(`${K}.betStake`, { tier: t(`delveUi.descent.tier.${prize}` as TranslationKey) });
  return {
    label: t(`${K}.bet`),
    arm: t(`${K}.betArm`),
    stake,
    aria: t(`${K}.betAria`, { name, stake }),
  };
}

export function prismaticTag(): string {
  return t(`${K}.prismatic`);
}

export function prismaticName(name: string): string {
  return t(`${K}.prismaticName`, { name });
}

/** What a Prismatic card says it is worth. */
export function prismaticWorth(): string {
  return t(`${K}.prismaticWorth`, { count: num(PACT_BET.prismaticCopies) });
}

/** The offer window's subtitle over a card won on a bet. */
export function betStreakLine(won: number): string {
  return t(`${K}.betStreak`, { count: num(won) });
}

/** The chat line of a settled bet. */
export function betResultLine(
  ev: Extract<SimEvent, { type: 'descentBet' }>,
  pactName: (id: string) => string,
): string {
  const from = pactName(ev.pactId);
  if (ev.won === null) return t(`${K}.betLost`, { name: from });
  return ev.won === ev.pactId
    ? t(`${K}.betWonPrismatic`, { name: from })
    : t(`${K}.betWon`, { from, to: pactName(ev.won) });
}
