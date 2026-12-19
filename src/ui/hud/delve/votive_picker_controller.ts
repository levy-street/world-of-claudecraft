// Paints the descent's pick-one-of-three overlay: a Votive offer after a fight
// floor, or the Wayside Shrine's Rest-or-Omen choice. The decisions live in the
// pure descent_view.ts core; this controller only writes them out and forwards
// clicks to the authoritative IWorld commands. It reuses the Fiesta augment card
// family (.fa-card + its tier and category classes), so a Votive reads as the
// same kind of choice players already know.
//
// A Votive offer arrives face down, showing the Nythraxis card back
// (votive_card_back.ts). Clicking a card turns it (the Colour Climb):
// its border climbs through the tier colours and stops at its own tier, then the
// card turns with a glow, a shake and a chime that grow with the tier. D and C
// cards just flip: the climb, the rumble and the shake are kept for B and up,
// so a rare card stands out. "Reveal all" turns the rest one after another, all
// face up within VOTIVE_REVEAL_TOTAL_MS. A card already shown never turns
// again, so a Ban only leaves its replacement face down.
//
// A face-up card that fits the build says so (descent_view.ts
// votiveSynergyLines). Taking a card is the big moment: the card lifts, flies
// into the tracker's Votive list and stamps in with a chord, the screen glows
// in the tier colour, and a banner names the Votive and what it does.
//
// Offers never expire and never block: "Decide later" folds the overlay into a
// small pill (offers queue on the server until picked), so a player can finish a
// fight or walk to the next room first.

import type { IWorld } from '../../../world_api';
import { esc } from '../../esc';
import {
  captureFocusKey,
  findFocusKey,
  focusKeyAttr,
  restoreFirstEnabled,
} from '../../focus_restore';
import { formatNumber, t } from '../../i18n';
import {
  type DescentCardView,
  type DescentPickerView,
  descentPickerView,
  riftDescentPickerSource,
} from './descent_view';
import { votiveCardBackHtml } from './votive_card_back';

const num = (n: number): string => formatNumber(n, { maximumFractionDigits: 0 });

/** Every card of an offer is face up this long after it appears. */
export const VOTIVE_REVEAL_TOTAL_MS = 2000;
/** How long each tier's border climbs before the card turns (capped by the total). */
const VOTIVE_REVEAL_CHARGE_MS: Record<string, number> = {
  d: 150,
  c: 250,
  b: 1100,
  a: 1400,
  s: 1750,
};
/** Tiers that only flip: no climb, no rumble. */
const VOTIVE_QUIET_TIERS = new Set(['d', 'c']);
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
  charge(tier: string, ms: number): void;
  reveal(tier: string): void;
  /** The claim chord (optional: a host without it claims in silence). */
  claim?(tier: string): void;
}

interface RevealSlot {
  start: number;
  end: number;
  tier: string;
}

export interface VotivePickerDeps {
  document: Document;
  // riftFloor is optional: a host with no rifts just never shows a Rift Descent offer.
  world(): Pick<
    IWorld,
    'delveRun' | 'delveVotivePick' | 'delveVotiveReroll' | 'delveShrineChoose'
  > &
    Partial<Pick<IWorld, 'delveVotiveBan'>> &
    Partial<Pick<IWorld, 'riftFloor'>>;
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

  constructor(private readonly deps: VotivePickerDeps) {}

  /** Re-localize after a language switch: drop the signature so the next update repaints. */
  relocalize(): void {
    this.signature = '';
    this.update();
  }

  update(): void {
    // A delve descent first; else a Rift Descent's offer (the same Votive pool,
    // picked through the same delveVotivePick, which the sim routes to the rift).
    const world = this.deps.world();
    const view =
      descentPickerView(world.delveRun) ??
      descentPickerView(riftDescentPickerSource(world.riftFloor));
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
      button.className = `fa-card ${card.cardClass}`;
      button.dataset.focusKey = `card:${card.id}`;
      button.setAttribute('aria-label', card.aria);
      button.innerHTML =
        `<span class="fa-name">${esc(card.name)}</span>` +
        `<span class="fa-desc">${esc(card.description)}</span>` +
        `<span class="fa-cat ${esc(card.chipClass)}">${esc(card.chip)}</span>` +
        (card.synergy.length > 0
          ? `<span class="dv-synergy">${card.synergy.map((line) => `<span>${esc(line)}</span>`).join('')}</span>`
          : '');
      if (card.synergy.length > 0) button.classList.add('dv-fits');
      button.addEventListener('click', () => {
        this.deps.click();
        // A face-down card turns on its first click; a charging one waits.
        if (button.classList.contains('dv-down')) {
          if (button.classList.contains('dv-wait')) this.startReveal(root, view, [card]);
          return;
        }
        // One pick per offer: a second click before the snapshot lands would
        // only earn a "not on offer" refusal.
        for (const other of root.querySelectorAll<HTMLButtonElement>('.fa-card, .dv-ban')) {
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
          for (const other of root.querySelectorAll<HTMLButtonElement>('.fa-card, .dv-ban')) {
            other.disabled = true;
          }
          this.deps.world().delveVotiveBan?.(card.id);
        });
        slot.appendChild(ban);
      }
      cards?.appendChild(slot);
      this.scheduleCard(root, view, card, button);
    }
    this.paintRevealAll(root, view);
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
      });
    }
    let pending = 0;
    for (const card of view.cards) {
      const slot = this.reveals.get(`${view.revealKey}:${card.id}`);
      if (slot && slot.end > now) pending += 1;
    }
    return pending;
  }

  /** Face down now (waiting for a click while its start is unset), charging
   *  from its start, face up at its end. */
  private scheduleCard(
    root: HTMLElement,
    view: DescentPickerView,
    card: DescentCardView,
    button: HTMLButtonElement,
  ): void {
    const fx = this.deps.revealFx;
    const slot = fx && view.revealKey ? this.reveals.get(`${view.revealKey}:${card.id}`) : null;
    if (!fx || !slot) return;
    const now = fx.now();
    if (slot.end <= now) return;
    button.classList.add('dv-down', `dv-t-${slot.tier}`);
    if (!button.querySelector('.dv-back'))
      button.insertAdjacentHTML('beforeend', votiveCardBackHtml());
    if (slot.start === Number.POSITIVE_INFINITY) {
      button.classList.add('dv-wait');
      button.setAttribute('aria-label', t('delveUi.descent.faceDown'));
      return;
    }
    button.classList.remove('dv-wait');
    const charge = (): void => {
      const ms = Math.max(1, slot.end - fx.now());
      button.style.setProperty('--dv-charge', `${ms}ms`);
      button.classList.add('dv-charging');
      if (!VOTIVE_QUIET_TIERS.has(slot.tier)) fx.charge(slot.tier, ms);
    };
    const turn = (): void => {
      button.classList.remove('dv-down', 'dv-charging');
      button.querySelector('.dv-back')?.remove();
      button.classList.add(`dv-rv-${slot.tier}`);
      button.setAttribute('aria-label', card.aria);
      fx.reveal(slot.tier);
      if (slot.tier === 'a' || slot.tier === 's') {
        root.classList.remove('dv-quake-a', 'dv-quake-s');
        void root.offsetWidth;
        root.classList.add(`dv-quake-${slot.tier}`);
      }
      // The last card up frees the Ban buttons.
      if (!root.querySelector('.fa-card.dv-down')) {
        for (const ban of root.querySelectorAll<HTMLButtonElement>('.dv-ban')) ban.disabled = false;
      }
    };
    if (slot.start <= now) charge();
    else this.timers.push(setTimeout(charge, slot.start - now));
    this.timers.push(setTimeout(turn, slot.end - now));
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
    banner.className = `dv-lit dv-lit-${tier}`;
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
        slot.start + (VOTIVE_REVEAL_CHARGE_MS[slot.tier] ?? 600),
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
    if (waiting.length === 0) return;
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
