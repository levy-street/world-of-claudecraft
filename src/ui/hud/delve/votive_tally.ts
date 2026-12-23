// What the local player's Votives did this descent, counted from the damage
// events the sim tags (combat/damage.ts): a Votive's own hits (Fiz Echo,
// Conflagration, Wildfire Wax spread ticks, ...) by card, and the extra the
// conditional Votive bonuses added. Flat stat Votives fold into the stat pass
// and carry no tag, so they are not counted; the tracker's tip says so.
//
// One tally per client. The delve event router feeds it every damage event;
// the delve tracker reads it and
// call paintVotiveTally each repaint. It starts over whenever the player holds
// no Votive, so a new run counts from its first Votive.

import type { SimEvent } from '../../../sim/types';
import { esc } from '../../esc';
import { formatNumber, t } from '../../i18n';
import type { DescentRunTally } from './descent_end_view';

type DamageEvent = Extract<SimEvent, { type: 'damage' }>;

const num = (n: number): string => formatNumber(n, { maximumFractionDigits: 0 });
const pct = (n: number): string => formatNumber(n, { style: 'percent', maximumFractionDigits: 0 });

export class VotiveTally {
  /** All damage the player and their pet dealt since the first Votive. */
  total = 0;
  /** The part of it the conditional Votive bonuses added. */
  bonus = 0;
  readonly byCard = new Map<string, number>();
  /** Bumps on every tagged hit, so a tracker can pulse the card's chip. */
  readonly procs = new Map<string, number>();
  /** The player's hardest single hit, and the last blow that landed on them. */
  biggestHit = 0;
  killer: DescentRunTally['killer'] = null;
  private holding = false;
  /** The run just reset, for an end-of-run report that lands after the reset. */
  private previous: DescentRunTally | null = null;

  /** Count one damage event if the local player (or their pet) dealt it. */
  onDamage(
    ev: DamageEvent,
    me: number,
    blow?: (ev: DamageEvent) => DescentRunTally['killer'],
  ): void {
    if (this.holding && ev.targetId === me && ev.amount > 0 && blow) {
      this.killer = blow(ev) ?? this.killer;
    }
    if (!this.holding || ev.amount <= 0 || ev.targetId === me) return;
    if (ev.sourceId !== me && ev.sourceOwnerId !== me) return;
    this.total += ev.amount;
    this.biggestHit = Math.max(this.biggestHit, ev.amount);
    // A Pact's own hit counts in full below, so its bonus share must not count again.
    if (ev.votiveBonus && !ev.votive) this.bonus += ev.votiveBonus;
    if (ev.votive) {
      this.byCard.set(ev.votive, (this.byCard.get(ev.votive) ?? 0) + ev.amount);
      this.procs.set(ev.votive, (this.procs.get(ev.votive) ?? 0) + 1);
    }
  }

  /** Follow the Votives held: none held means no run (or one not yet started). */
  sync(held: number): void {
    if (held > 0) {
      if (!this.holding) this.previous = null;
      this.holding = true;
      return;
    }
    if (!this.holding && this.total === 0) return;
    this.previous = this.report();
    this.holding = false;
    this.biggestHit = 0;
    this.killer = null;
    this.total = 0;
    this.bonus = 0;
    this.byCard.clear();
    this.procs.clear();
  }

  /** This run for the end-of-run screen (the run just reset, once it has been). */
  report(): DescentRunTally {
    if (!this.holding && this.previous) return this.previous;
    return {
      damage: this.total,
      pactShare: this.share(),
      biggestHit: this.biggestHit,
      topPact: this.top(),
      killer: this.killer,
    };
  }

  /** The card with the most damage of its own. */
  private top(): { id: string; amount: number } | null {
    let top: { id: string; amount: number } | null = null;
    for (const [id, amount] of this.byCard) if (!top || amount > top.amount) top = { id, amount };
    return top;
  }

  /** Damage the Votives added: their own hits plus the bonus share. */
  votiveDamage(): number {
    let sum = this.bonus;
    for (const amount of this.byCard.values()) sum += amount;
    return sum;
  }

  /** The Votive share of all the player's damage, 0..1. */
  share(): number {
    return this.total > 0 ? Math.min(1, this.votiveDamage() / this.total) : 0;
  }

  /** The tracker line: "Votive damage: 12,345 (31% of yours)", or null before any. */
  line(): string | null {
    const amount = this.votiveDamage();
    if (amount <= 0) return null;
    return t('delveUi.descent.votiveDamageLine', { amount: num(amount), pct: pct(this.share()) });
  }

  /** A held card's tooltip line, or null when it has not dealt damage of its own. */
  cardLine(id: string): string | null {
    const amount = this.byCard.get(id) ?? 0;
    return amount > 0 ? t('delveUi.descent.votiveCardDamage', { amount: num(amount) }) : null;
  }

  /** The end-of-run chat lines: the total and share, then the top Votive. */
  recap(cardName: (id: string) => string): string[] {
    const amount = this.votiveDamage();
    if (amount <= 0) return [];
    const out = [
      t('delveUi.descent.log.votiveRecap', { amount: num(amount), pct: pct(this.share()) }),
    ];
    const top = this.top();
    if (top)
      out.push(
        t('delveUi.descent.log.votiveRecapTop', {
          name: cardName(top.id),
          amount: num(top.amount),
        }),
      );
    return out;
  }
}

export const votiveTally = new VotiveTally();

/** A held Votive's tooltip line for its own damage this run ('' when none). */
export function votiveDamageTipLine(
  id: string | undefined,
  tally: VotiveTally = votiveTally,
): string {
  const text = id ? tally.cardLine(id) : null;
  return text ? `<div class="tt-votive-dmg">${esc(text)}</div>` : '';
}

/** Last proc count painted per chip, so each new proc pulses it once. */
const painted = new WeakMap<HTMLElement, number>();

/** Patch a tracker in place (no rebuild): the Votive damage line, and a pulse
 *  on each chip whose card has struck since the last paint. */
export function paintVotiveTally(root: HTMLElement, tally: VotiveTally = votiveTally): void {
  const line = root.querySelector<HTMLElement>('.dt-votive-dmg');
  if (line) {
    const text = tally.line();
    line.hidden = text === null;
    const label = text ? `- ${text}` : '';
    if (line.textContent !== label) line.textContent = label;
  }
  for (const chip of root.querySelectorAll<HTMLElement>('[data-votive-id]')) {
    const count = tally.procs.get(chip.dataset.votiveId ?? '') ?? 0;
    const seen = painted.get(chip);
    painted.set(chip, count);
    if (seen === undefined || count <= seen) continue;
    chip.classList.remove('dv-proc');
    void chip.offsetWidth;
    chip.classList.add('dv-proc');
  }
}
