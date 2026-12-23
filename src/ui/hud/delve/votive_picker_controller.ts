// Paints the descent's pick-one-of-three overlay: a Votive offer after a fight
// floor, or the Wayside Shrine's Rest-or-Omen choice. The decisions live in the
// pure descent_view.ts core; this controller only writes them out and forwards
// clicks to the authoritative IWorld commands. It reuses the Fiesta augment card
// family (.fa-card + its tier and category classes), so a Votive reads as the
// same kind of choice players already know.
//
// A Votive offer arrives face down, showing the Nythraxis card back
// (votive_card_back.ts). Clicking a card turns it (the Spin Climb): the card
// spins like a coin, and each time it passes edge-on its back takes the next
// tier colour, with a tick, up to its own tier; the spin then slows and the
// card lands face up with a glow, a shake and a chime that grow with the tier.
// A D card just flips once; an S card spins through green, blue, purple and
// orange. The last colour seen on the back is always the card's tier. "Reveal
// all" turns the rest one after another, all face up within
// VOTIVE_REVEAL_TOTAL_MS. A card already shown never turns
// again, so a Ban only leaves its replacement face down.
//
// A face-up card that fits the build says so (descent_view.ts
// votiveSynergyLines). Taking a card is the big moment: the card lifts, flies
// into the tracker's Votive list and stamps in with a chord, the screen glows
// in the tier colour, and a banner names the Votive and what it does.
//
// A Prismatic card (sim/delves/pact_bet.ts) climbs two colours past its tier, then lands
// with a rainbow edge and halo. Double or Nothing bets a face-up card on a coin flip: the
// first click arms the button and says what is at stake, the second flips. The answer is
// held back while the coin is in the air, and a card won turns by itself.
//
// Offers never expire and never block: "Decide later" folds the overlay into a
// small pill (offers queue on the server until picked), so a player can finish a
// fight or walk to the next room first.

import { betChoiceId } from '../../../sim/delves/pact_bet';
import type { IWorld } from '../../../world_api';
import { esc } from '../../esc';
import {
  captureFocusKey,
  findFocusKey,
  focusKeyAttr,
  restoreFirstEnabled,
} from '../../focus_restore';
import { formatNumber, t } from '../../i18n';
import { offersHeld } from './descent_moments';
import { type DescentCardView, type DescentPickerView, descentPickerView } from './descent_view';
import { BET_FLIP_MS, prismaticTag } from './pact_bet_view';
import { votiveCardBackHtml } from './votive_card_back';

const num = (n: number): string => formatNumber(n, { maximumFractionDigits: 0 });

/** Every card of an offer is face up this long after it appears. */
export const VOTIVE_REVEAL_TOTAL_MS = 2000;
/** How long each tier's card spins before it lands face up (capped by the total). */
const VOTIVE_SPIN_MS: Record<string, number> = {
  d: 320,
  c: 700,
  b: 1100,
  a: 1500,
  s: 1900,
};
const VOTIVE_RANK: Record<string, number> = { d: 0, c: 1, b: 2, a: 3, s: 4 };
/** The colours the card back climbs through, one per half turn: a card stops
 *  at its own tier, so a D card shows none and an S card shows all four. */
const VOTIVE_CLIMB = ['c', 'b', 'a', 's'];
/** The two colours a Prismatic card climbs to past its tier. */
const PRISMATIC_CLIMB = ['p1', 'p2'];
/** A Prismatic card takes the longest spin there is. */
const PRISMATIC_SPIN_MS = VOTIVE_REVEAL_TOTAL_MS;
const VOTIVE_RIM: Record<string, string> = {
  p1: 'var(--color-prism-7)',
  p2: 'var(--color-prism-5)',
  c: 'var(--color-quality-uncommon)',
  b: 'var(--color-quality-rare)',
  a: 'var(--color-quality-epic)',
  s: 'var(--color-quality-legendary)',
};
/** Tiers whose spin rumbles. */
const VOTIVE_RUMBLE_TIERS = new Set(['a', 's']);

/** A spinning card at progress p (0 to 1): its turn in degrees, kept within a
 *  quarter turn either side so the face never shows mirrored; which half turn
 *  it is on (0 the plain back, then one per climb colour, and `halves` the
 *  face); and how far it lifts. Higher tiers spin more half turns, speeding up
 *  and then slowing to land; a D card only eases out of one flip. */
export function votiveSpinPose(
  tier: string,
  p: number,
  /** Half turns past the tier's own (a Prismatic card). */
  extra = 0,
): { angle: number; half: number; halves: number; lift: number } {
  const rank = (VOTIVE_RANK[tier] ?? 0) + extra;
  const halves = rank + 1;
  const q = Math.min(1, Math.max(0, p));
  const eased = rank === 0 ? 1 - (1 - q) ** 2 : q < 0.5 ? 4 * q ** 3 : 1 - (-2 * q + 2) ** 3 / 2;
  const turned = halves * 180 * eased;
  const half = Math.min(halves, Math.floor((turned + 90) / 180));
  return {
    angle: turned - half * 180,
    half,
    halves,
    lift: 1 + 0.06 * Math.sin(Math.PI * q) * Math.min(1, rank / 4),
  };
}
/** The claim: the card's flight into the Votive list, and the banner's stay. */
const VOTIVE_CLAIM_FLIGHT_MS = 900;
const VOTIVE_CLAIM_BANNER_MS = 2600;
/** Where a claimed card flies: the tracker's Votive list, else the tracker. */
const VOTIVE_CLAIM_TARGETS = ['.dt-boons', '#delve-body', '#rift-body'];
/** The gap between one card starting to charge and the next. */
const VOTIVE_REVEAL_STAGGER_MS = 250;

/** The reveal's sounds and clock; a host without it shows offers face up at once. */
export interface VotiveRevealFx {
  now(): number;
  /** The rumble under an A or S card's spin. */
  charge(tier: string, ms: number): void;
  /** One colour step of the spin (optional): a tick that climbs with the tier. */
  step?(tier: string): void;
  reveal(tier: string): void;
  /** A Prismatic card landing (optional). */
  prismatic?(): void;
  /** The coin of a bet in the air for `ms` (optional). */
  flip?(ms: number): void;
  /** The claim chord (optional: a host without it claims in silence). */
  claim?(tier: string): void;
}

/** Every button a pick, a ban or a bet locks until the next offer. */
const CARD_BUTTONS = '.fa-card, .dv-ban, .dv-bet';

/** The glow behind a Prismatic card (hud.css .dv-prism-halo): the halo and its sparks. */
const PRISM_HALO = `<span class="dv-prism-halo" aria-hidden="true">${'<i></i>'.repeat(8)}</span>`;

interface RevealSlot {
  start: number;
  end: number;
  tier: string;
  prismatic: boolean;
}

export interface VotivePickerDeps {
  document: Document;
  world(): Pick<
    IWorld,
    'delveRun' | 'delveVotivePick' | 'delveVotiveReroll' | 'delveShrineChoose'
  > &
    Partial<Pick<IWorld, 'delveVotiveBan' | 'descentJournal'>>;
  /** UI click sound. */
  click(): void;
  /** The card reveal; absent, a Votive offer shows face up at once. */
  revealFx?: VotiveRevealFx;
}

export class VotivePickerController {
  private signature = '';
  /** The signature the player folded away with "Decide later". */
  private deferred = '';
  /** When each card of the open offer turns face up, by revealKey + card id. */
  private reveals = new Map<string, RevealSlot>();
  private timers: ReturnType<typeof setTimeout>[] = [];
  /** While a bet's coin is in the air, the offer on screen stays as it is. */
  private flipUntil = 0;

  constructor(private readonly deps: VotivePickerDeps) {}

  /** Re-localize after a language switch: drop the signature so the next update repaints. */
  relocalize(): void {
    this.signature = '';
    this.update();
  }

  update(): void {
    // A falling boss has the screen for a moment (descent_moments.ts): its offer waits.
    if (this.signature === '' && offersHeld()) return;
    if (this.flipUntil > 0) {
      if ((this.deps.revealFx?.now() ?? 0) < this.flipUntil) return;
      this.flipUntil = 0;
    }
    const world = this.deps.world();
    const view = descentPickerView(world.delveRun, world.descentJournal?.combos);
    const folded = !!view && view.signature === this.deferred;
    const sig = view ? `${folded ? 'folded' : 'open'}|${view.signature}|${view.title}` : '';
    if (sig === this.signature) return;
    this.signature = sig;
    if (!view) {
      this.deferred = '';
      this.reveals.clear();
      this.hide('delve-votives');
      this.hide('delve-votives-pill');
      return;
    }
    if (folded) {
      this.hide('delve-votives');
      this.paintPill(view);
    } else {
      this.hide('delve-votives-pill');
      this.paintPicker(view);
    }
  }

  private element(id: string, className: string): HTMLElement {
    const doc = this.deps.document;
    let element = doc.getElementById(id);
    if (!element) {
      element = doc.createElement('div');
      element.id = id;
      element.className = className;
      doc.getElementById('ui')?.appendChild(element);
    }
    return element;
  }

  private hide(id: string): void {
    if (id === 'delve-votives') this.clearTimers();
    const element = this.deps.document.getElementById(id);
    if (!element) return;
    element.style.display = 'none';
    // The picker keeps its move and resize chrome (Edit Frames) beside the
    // body, so only the body is emptied.
    (element.querySelector(':scope > .dv-body') ?? element).innerHTML = '';
  }

  /** The picker's repaintable body: the window root also holds the Edit
   *  Frames chrome (movable_frame.ts appends it), which a repaint must keep. */
  private body(root: HTMLElement): HTMLElement {
    let body = root.querySelector<HTMLElement>(':scope > .dv-body');
    if (!body) {
      body = this.deps.document.createElement('div');
      body.className = 'dv-body';
      root.prepend(body);
    }
    return body;
  }

  private paintPill(view: DescentPickerView): void {
    const pill = this.element('delve-votives-pill', 'delve-votives-pill');
    pill.style.display = 'flex';
    pill.innerHTML = `<button type="button" class="dvp-open"${focusKeyAttr('pill')}>${esc(view.title)}</button>`;
    pill.querySelector('button')?.addEventListener('click', () => {
      this.deps.click();
      this.deferred = '';
      this.update();
      // Reopening from the pill lands keyboard focus on the first card.
      const root = this.deps.document.getElementById('delve-votives');
      restoreFirstEnabled([root?.querySelector<HTMLButtonElement>('.fa-card') ?? null]);
    });
  }

  private paintPicker(view: DescentPickerView): void {
    const root = this.element('delve-votives', 'delve-votives');
    // A rebuild (a Rekindle drops the reroll count) must not strand keyboard focus.
    const focusKey = captureFocusKey(root);
    root.style.display = 'flex';
    root.setAttribute('role', 'region');
    root.setAttribute('aria-label', view.title);
    const waiting = view.pending ? `<span class="dv-pending">${esc(view.pending)}</span>` : '';
    const bans =
      view.kind === 'votive' && view.bans > 0
        ? `<span class="dv-pending dv-bans">${esc(t('delveUi.descent.bansLeft', { count: num(view.bans) }))}</span>`
        : '';
    this.body(root).innerHTML =
      `<div class="dv-head">${esc(view.title)} <span class="dv-sub">${esc(view.subtitle)}</span>${waiting}${bans}</div>` +
      '<div class="dv-top"></div>' +
      '<div class="fa-cards dv-cards"></div>' +
      '<div class="dv-actions"></div>';
    const cards = root.querySelector('.dv-cards');
    this.clearTimers();
    const pending = this.planReveal(view);
    for (const card of view.cards) {
      const slot = this.deps.document.createElement('div');
      slot.className = 'dv-slot';
      const button = this.deps.document.createElement('button');
      button.type = 'button';
      button.className = `fa-card ${card.cardClass}${card.prismatic ? ' dv-prismatic' : ''}`;
      button.dataset.focusKey = `card:${card.id}`;
      button.setAttribute('aria-label', card.aria);
      if (card.prismatic) {
        slot.classList.add('dv-prism-slot');
        slot.insertAdjacentHTML('beforeend', PRISM_HALO);
      }
      button.innerHTML =
        (card.prismatic ? `<span class="dv-prism-tag">${esc(prismaticTag())}</span>` : '') +
        `<span class="fa-name">${esc(card.name)}</span>` +
        `<span class="fa-desc">${esc(card.description)}</span>` +
        `<span class="fa-cat ${esc(card.chipClass)}">${esc(card.chip)}</span>` +
        (card.synergy.length > 0
          ? `<span class="dv-synergy">${card.synergy.map((line) => `<span>${esc(line)}</span>`).join('')}</span>`
          : '');
      if (card.synergy.length > 0) button.classList.add('dv-fits');
      button.addEventListener('click', () => {
        this.deps.click();
        // A face-down card turns on its first click; a spinning one waits.
        if (button.classList.contains('dv-down') || button.classList.contains('dv-spinning')) {
          if (button.classList.contains('dv-wait')) this.startReveal(root, view, [card]);
          return;
        }
        // One pick per offer: a second click before the snapshot lands would
        // only earn a "not on offer" refusal.
        for (const other of root.querySelectorAll<HTMLButtonElement>(CARD_BUTTONS)) {
          other.disabled = true;
        }
        const world = this.deps.world();
        if (view.kind === 'shrine') world.delveShrineChoose(card.id);
        else {
          this.claim(button, card);
          world.delveVotivePick(card.id);
        }
      });
      slot.appendChild(button);
      const acts = this.deps.document.createElement('div');
      acts.className = 'dv-slot-acts';
      if (view.bans > 0 && this.deps.world().delveVotiveBan) {
        const ban = this.deps.document.createElement('button');
        ban.type = 'button';
        ban.className = 'btn dv-ban';
        ban.dataset.focusKey = `ban:${card.id}`;
        ban.textContent = t('delveUi.descent.ban');
        ban.setAttribute(
          'aria-label',
          t('delveUi.descent.banAria', { name: card.name, count: num(view.bans) }),
        );
        ban.disabled = pending > 0;
        ban.addEventListener('click', () => {
          this.deps.click();
          slot.classList.add('dv-banned');
          for (const other of root.querySelectorAll<HTMLButtonElement>(CARD_BUTTONS)) {
            other.disabled = true;
          }
          this.deps.world().delveVotiveBan?.(card.id);
        });
        acts.appendChild(ban);
      }
      if (card.bet) acts.appendChild(this.betButton(root, button, card, pending > 0));
      if (acts.childElementCount > 0) slot.appendChild(acts);
      cards?.appendChild(slot);
      this.scheduleCard(root, view, card, button);
    }
    this.paintRevealAll(root, view);
    if (view.autoReveal) this.startReveal(root, view, view.cards);
    const actions = root.querySelector('.dv-actions');
    if (view.reroll) {
      const reroll = this.deps.document.createElement('button');
      reroll.type = 'button';
      reroll.className = 'btn dv-reroll';
      reroll.dataset.focusKey = 'reroll';
      reroll.textContent = view.reroll.label;
      reroll.setAttribute('aria-label', view.reroll.aria);
      reroll.addEventListener('click', () => {
        this.deps.click();
        this.deps.world().delveVotiveReroll();
      });
      actions?.appendChild(reroll);
    }
    const later = this.deps.document.createElement('button');
    later.type = 'button';
    later.className = 'btn dv-later';
    later.dataset.focusKey = 'later';
    later.textContent = t('delveUi.descent.later');
    later.addEventListener('click', () => {
      this.deps.click();
      this.deferred = view.signature;
      this.update();
      // Folding hands keyboard focus to the pill that reopens the offer.
      const pill = this.deps.document.getElementById('delve-votives-pill');
      restoreFirstEnabled([pill?.querySelector<HTMLButtonElement>('.dvp-open') ?? null]);
    });
    actions?.appendChild(later);
    if (focusKey) {
      const target = findFocusKey(root, focusKey) as HTMLButtonElement | null;
      restoreFirstEnabled([target, root.querySelector<HTMLButtonElement>('.fa-card')]);
    }
  }

  /** "Double or Nothing" under a card: the first click says what is at stake, the
   *  second flips the coin. */
  private betButton(
    root: HTMLElement,
    cardButton: HTMLButtonElement,
    card: DescentCardView,
    waiting: boolean,
  ): HTMLButtonElement {
    const bet = this.deps.document.createElement('button');
    bet.type = 'button';
    bet.className = 'btn dv-bet';
    bet.dataset.focusKey = `bet:${card.id}`;
    bet.textContent = card.bet?.label ?? '';
    bet.setAttribute('aria-label', card.bet?.aria ?? '');
    bet.disabled = waiting;
    bet.addEventListener('click', () => {
      this.deps.click();
      const top = root.querySelector<HTMLElement>('.dv-top');
      if (!bet.classList.contains('dv-armed')) {
        for (const other of root.querySelectorAll<HTMLButtonElement>('.dv-bet.dv-armed')) {
          other.classList.remove('dv-armed');
          other.textContent = card.bet?.label ?? '';
        }
        bet.classList.add('dv-armed');
        bet.textContent = card.bet?.arm ?? '';
        if (top) {
          top.innerHTML = `<span class="dv-stake" role="status">${esc(card.bet?.stake ?? '')}</span>`;
        }
        return;
      }
      for (const other of root.querySelectorAll<HTMLButtonElement>(CARD_BUTTONS)) {
        other.disabled = true;
      }
      const fx = this.deps.revealFx;
      if (fx) {
        this.flipUntil = fx.now() + BET_FLIP_MS;
        cardButton.classList.add('dv-flipping');
        fx.flip?.(BET_FLIP_MS);
      }
      this.deps.world().delveVotivePick(betChoiceId(card.id));
    });
    return bet;
  }

  private clearTimers(): void {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers = [];
  }

  /** Register every card of this offer not seen before as face down, waiting
   *  for a click. Returns how many cards are not face up yet. */
  private planReveal(view: DescentPickerView): number {
    const fx = this.deps.revealFx;
    if (!fx || !view.revealKey) return 0;
    const now = fx.now();
    const fresh = view.cards.filter(
      (card) => card.tier && !this.reveals.has(`${view.revealKey}:${card.id}`),
    );
    for (const card of fresh) {
      this.reveals.set(`${view.revealKey}:${card.id}`, {
        start: Number.POSITIVE_INFINITY,
        end: Number.POSITIVE_INFINITY,
        tier: card.tier ?? 'd',
        prismatic: !!card.prismatic,
      });
    }
    let pending = 0;
    for (const card of view.cards) {
      const slot = this.reveals.get(`${view.revealKey}:${card.id}`);
      if (slot && slot.end > now) pending += 1;
    }
    return pending;
  }

  /** Face down now (waiting for a click while its start is unset), spinning
   *  from its start, face up at its end. The spin is placed from the clock on
   *  every frame, so a card repainted mid-spin picks up where it was. */
  private scheduleCard(
    root: HTMLElement,
    view: DescentPickerView,
    card: DescentCardView,
    button: HTMLButtonElement,
  ): void {
    const fx = this.deps.revealFx;
    const slot = fx && view.revealKey ? this.reveals.get(`${view.revealKey}:${card.id}`) : null;
    // The halo sits beside the card, so it waits for the card to be up.
    const shine = (): void => {
      if (card.prismatic) button.parentElement?.classList.add('dv-prism-on');
    };
    const now = fx?.now() ?? 0;
    if (!fx || !slot || slot.end <= now) {
      shine();
      return;
    }
    button.classList.add('dv-down', `dv-t-${slot.tier}`);
    if (!button.querySelector('.dv-back'))
      button.insertAdjacentHTML('beforeend', votiveCardBackHtml());
    if (slot.start === Number.POSITIVE_INFINITY) {
      button.classList.add('dv-wait');
      button.setAttribute('aria-label', t('delveUi.descent.faceDown'));
      return;
    }
    button.classList.remove('dv-wait');
    const win = this.deps.document.defaultView;
    const still = !!win?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const extra = slot.prismatic ? PRISMATIC_CLIMB : [];
    const climb = [...VOTIVE_CLIMB.slice(0, VOTIVE_RANK[slot.tier] ?? 0), ...extra];
    const loud = slot.prismatic ? 's' : slot.tier;
    const rim = (step: number): void => {
      const tier = climb[step - 1];
      if (tier) button.style.setProperty('--dv-rim', VOTIVE_RIM[tier]);
    };
    // The face shows from the last half turn on; the card lands at the end.
    const faceUp = (): void => {
      if (!button.classList.contains('dv-down')) return;
      button.classList.remove('dv-down');
      button.querySelector('.dv-back')?.remove();
      button.setAttribute('aria-label', card.aria);
    };
    const land = (): void => {
      faceUp();
      button.classList.remove('dv-spinning');
      for (const prop of ['transform', '--dv-rim', '--dv-blur']) button.style.removeProperty(prop);
      button.classList.add(slot.prismatic ? 'dv-rv-p' : `dv-rv-${slot.tier}`);
      shine();
      if (slot.prismatic && fx.prismatic) fx.prismatic();
      else fx.reveal(slot.tier);
      if (loud === 'a' || loud === 's') {
        root.classList.remove('dv-quake-a', 'dv-quake-s');
        void root.offsetWidth;
        root.classList.add(`dv-quake-${loud}`);
      }
      // The last card up frees the Ban and bet buttons.
      if (!root.querySelector('.fa-card.dv-down, .fa-card.dv-spinning')) {
        for (const ban of root.querySelectorAll<HTMLButtonElement>('.dv-ban, .dv-bet'))
          ban.disabled = false;
      }
    };
    let half = -1;
    let turnedBefore = -1;
    const spin = (): void => {
      // A repaint or a closed picker empties the body: this card is gone.
      if (!button.isConnected) return;
      const p = (fx.now() - slot.start) / Math.max(1, slot.end - slot.start);
      if (p >= 1) {
        land();
        return;
      }
      const pose = votiveSpinPose(slot.tier, p, extra.length);
      if (pose.half !== half) {
        // A card picked up mid-spin shows its colour without replaying the tick.
        const resumed = half === -1;
        half = pose.half;
        if (half >= pose.halves) faceUp();
        else if (half > 0) {
          rim(half);
          if (!resumed) fx.step?.(half > climb.length - extra.length ? 's' : climb[half - 1]);
        }
      }
      const turned = pose.angle + half * 180;
      const speed = turnedBefore < 0 ? 0 : turned - turnedBefore;
      turnedBefore = turned;
      button.style.setProperty('--dv-blur', `${Math.min(40, speed * 1.4).toFixed(1)}px`);
      button.style.transform = `perspective(700px) rotateY(${pose.angle.toFixed(1)}deg) scale(${pose.lift.toFixed(3)})`;
      if (win?.requestAnimationFrame) win.requestAnimationFrame(spin);
      else this.timers.push(setTimeout(spin, 16));
    };
    const begin = (): void => {
      button.classList.add('dv-spinning');
      const ms = Math.max(1, slot.end - fx.now());
      if (VOTIVE_RUMBLE_TIERS.has(loud)) fx.charge(loud, ms);
      if (!still) {
        spin();
        return;
      }
      // Reduced motion: no spin, the back just takes the card's colour.
      rim(climb.length);
      this.timers.push(setTimeout(land, ms));
    };
    if (slot.start <= now) begin();
    else this.timers.push(setTimeout(begin, slot.start - now));
  }

  /** The claim: a copy of the card lifts and flies into the Votive list, the
   *  screen glows in the tier colour, and a banner names what was lit. Purely
   *  cosmetic: the pick itself is the server's, and these elements live outside
   *  the picker, so the offer closing under them does not cut them short. */
  private claim(button: HTMLButtonElement, card: DescentCardView): void {
    const fx = this.deps.revealFx;
    const tier = card.tier;
    if (!fx || !tier) return;
    fx.claim?.(tier);
    const doc = this.deps.document;
    const host = doc.getElementById('ui') ?? doc.body;
    const still =
      doc.body.classList.contains('reduce-motion') ||
      !!doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const glow = doc.createElement('div');
    glow.className = `dv-lit-glow dv-lit-${tier}`;
    glow.setAttribute('aria-hidden', 'true');
    const banner = doc.createElement('div');
    banner.className = `dv-lit dv-lit-${tier}${card.prismatic ? ' dv-lit-prism' : ''}`;
    banner.setAttribute('role', 'status');
    banner.innerHTML =
      `<div class="dv-lit-kicker">${esc(t('delveUi.descent.claimKicker'))}</div>` +
      `<div class="dv-lit-name">${esc(card.litName)}</div>` +
      `<div class="dv-lit-desc">${esc(card.description)}</div>`;
    host.append(glow, banner);
    setTimeout(() => {
      glow.remove();
      banner.remove();
    }, VOTIVE_CLAIM_BANNER_MS);

    const from = button.getBoundingClientRect();
    const ghost = button.cloneNode(true) as HTMLElement;
    if (still || typeof ghost.animate !== 'function') return;
    ghost.removeAttribute('data-focus-key');
    // The callout is styled for the picker only; the flying copy is the card alone.
    ghost.querySelector('.dv-synergy')?.remove();
    ghost.setAttribute('aria-hidden', 'true');
    ghost.classList.add('dv-claim', `dv-lit-${tier}`);
    ghost.style.left = `${from.left}px`;
    ghost.style.top = `${from.top}px`;
    ghost.style.width = `${from.width}px`;
    ghost.style.height = `${from.height}px`;
    host.appendChild(ghost);
    const target = this.claimTarget();
    const to = target?.getBoundingClientRect();
    const dx = to ? to.left + to.width / 2 - (from.left + from.width / 2) : 0;
    const dy = to ? to.top + to.height / 2 - (from.top + from.height / 2) : -from.top - from.height;
    const flight = ghost.animate(
      [
        { transform: 'translate(0, 0) scale(1)', opacity: 1, easing: 'ease-out' },
        { transform: 'translate(0, -18px) scale(1.1)', opacity: 1, offset: 0.3, easing: 'ease-in' },
        { transform: `translate(${dx}px, ${dy}px) scale(0.1)`, opacity: 0.3 },
      ],
      { duration: VOTIVE_CLAIM_FLIGHT_MS, fill: 'forwards' },
    );
    flight.onfinish = () => {
      ghost.remove();
      if (!target) return;
      target.classList.remove('dv-arrive');
      void target.offsetWidth;
      target.classList.add('dv-arrive');
      setTimeout(() => target.classList.remove('dv-arrive'), 900);
    };
  }

  /** The first claim target on screen. */
  private claimTarget(): HTMLElement | null {
    for (const selector of VOTIVE_CLAIM_TARGETS) {
      const element = this.deps.document.querySelector<HTMLElement>(selector);
      if (element && element.getBoundingClientRect().width > 0) return element;
    }
    return null;
  }

  /** Start these face-down cards turning, one after another, every one face
   *  up within VOTIVE_REVEAL_TOTAL_MS. */
  private startReveal(root: HTMLElement, view: DescentPickerView, cards: DescentCardView[]): void {
    const fx = this.deps.revealFx;
    if (!fx || !view.revealKey) return;
    const now = fx.now();
    let i = 0;
    for (const card of cards) {
      const slot = this.reveals.get(`${view.revealKey}:${card.id}`);
      if (!slot || slot.start !== Number.POSITIVE_INFINITY) continue;
      slot.start = now + i * VOTIVE_REVEAL_STAGGER_MS;
      slot.end = Math.min(
        slot.start + (slot.prismatic ? PRISMATIC_SPIN_MS : (VOTIVE_SPIN_MS[slot.tier] ?? 600)),
        now + VOTIVE_REVEAL_TOTAL_MS,
      );
      i += 1;
      const button = findFocusKey(root, `card:${card.id}`) as HTMLButtonElement | null;
      if (button) this.scheduleCard(root, view, card, button);
    }
    this.paintRevealAll(root, view);
  }

  /** "Reveal all" above the cards while any card still waits face down. */
  private paintRevealAll(root: HTMLElement, view: DescentPickerView): void {
    const top = root.querySelector<HTMLElement>('.dv-top');
    if (!top) return;
    const waiting = view.cards.filter(
      (card) =>
        this.reveals.get(`${view.revealKey}:${card.id}`)?.start === Number.POSITIVE_INFINITY,
    );
    top.innerHTML = '';
    if (waiting.length === 0 || view.cards.length < 2) return;
    const all = this.deps.document.createElement('button');
    all.type = 'button';
    all.className = 'btn dv-reveal-all';
    all.dataset.focusKey = 'reveal-all';
    all.textContent = t('delveUi.descent.revealAll');
    all.addEventListener('click', () => {
      this.deps.click();
      this.startReveal(root, view, waiting);
      restoreFirstEnabled([root.querySelector<HTMLButtonElement>('.fa-card')]);
    });
    top.appendChild(all);
  }
}
