// Paints the descent's pick-one-of-three overlay: a Votive offer after a fight
// floor, or the Wayside Shrine's Rest-or-Omen choice. The decisions live in the
// pure descent_view.ts core; this controller only writes them out and forwards
// clicks to the authoritative IWorld commands. It reuses the Fiesta augment card
// family (.fa-card + its tier and category classes), so a Votive reads as the
// same kind of choice players already know.
//
// A Votive offer turns its cards over one by one (the Colour Climb): each
// face-down card's border climbs through the tier colours and stops at its own
// tier, then the card turns with a glow, a shake and a chime that grow with the
// tier. The whole offer is face up within VOTIVE_REVEAL_TOTAL_MS; clicking a
// face-down card turns them all at once. A card already shown never turns again,
// so a Ban only reveals the card that replaces it.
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

const num = (n: number): string => formatNumber(n, { maximumFractionDigits: 0 });

/** Every card of an offer is face up this long after it appears. */
export const VOTIVE_REVEAL_TOTAL_MS = 2000;
/** How long each tier's border climbs before the card turns (capped by the total). */
const VOTIVE_REVEAL_CHARGE_MS: Record<string, number> = {
  d: 600,
  c: 800,
  b: 1100,
  a: 1400,
  s: 1750,
};
/** The gap between one card starting to charge and the next. */
const VOTIVE_REVEAL_STAGGER_MS = 250;

/** The reveal's sounds and clock; a host without it shows offers face up at once. */
export interface VotiveRevealFx {
  now(): number;
  charge(tier: string, ms: number): void;
  reveal(tier: string): void;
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
        `<span class="fa-cat ${esc(card.chipClass)}">${esc(card.chip)}</span>`;
      button.addEventListener('click', () => {
        this.deps.click();
        // A click on a card still face down turns the whole offer over at once.
        if (button.classList.contains('dv-down')) {
          this.skipReveal(view);
          return;
        }
        // One pick per offer: a second click before the snapshot lands would
        // only earn a "not on offer" refusal.
        for (const other of root.querySelectorAll<HTMLButtonElement>('.fa-card, .dv-ban')) {
          other.disabled = true;
        }
        const world = this.deps.world();
        if (view.kind === 'shrine') world.delveShrineChoose(card.id);
        else world.delveVotivePick(card.id);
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

  /** Give every card of this offer not seen before its charge window, in order:
   *  staggered starts, a charge as long as the tier earns, all face up by the
   *  total. Returns how many cards are still to turn. */
  private planReveal(view: DescentPickerView): number {
    const fx = this.deps.revealFx;
    if (!fx || !view.revealKey) return 0;
    const now = fx.now();
    const fresh = view.cards.filter(
      (card) => card.tier && !this.reveals.has(`${view.revealKey}:${card.id}`),
    );
    fresh.forEach((card, i) => {
      const start = now + i * VOTIVE_REVEAL_STAGGER_MS;
      const charge = VOTIVE_REVEAL_CHARGE_MS[card.tier ?? 'd'] ?? 600;
      const end = Math.min(start + charge, now + VOTIVE_REVEAL_TOTAL_MS);
      this.reveals.set(`${view.revealKey}:${card.id}`, { start, end, tier: card.tier ?? 'd' });
    });
    let pending = 0;
    for (const card of view.cards) {
      const slot = this.reveals.get(`${view.revealKey}:${card.id}`);
      if (slot && slot.end > now) pending += 1;
    }
    return pending;
  }

  /** Face down now, charging from its start, face up at its end. */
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
    const charge = (): void => {
      const ms = Math.max(1, slot.end - fx.now());
      button.style.setProperty('--dv-charge', `${ms}ms`);
      button.classList.add('dv-charging');
      fx.charge(slot.tier, ms);
    };
    const turn = (): void => {
      button.classList.remove('dv-down', 'dv-charging');
      button.classList.add(`dv-rv-${slot.tier}`);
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

  /** Turn every face-down card of this offer at once (a click on one). */
  private skipReveal(view: DescentPickerView): void {
    const fx = this.deps.revealFx;
    if (!fx) return;
    const now = fx.now();
    let best = -1;
    let bestTier = '';
    for (const card of view.cards) {
      const slot = this.reveals.get(`${view.revealKey}:${card.id}`);
      if (!slot || slot.end <= now) continue;
      slot.start = now;
      slot.end = now;
      const rank = 'dcbas'.indexOf(slot.tier);
      if (rank > best) {
        best = rank;
        bestTier = slot.tier;
      }
    }
    if (bestTier) fx.reveal(bestTier);
    this.signature = '';
    this.update();
  }
}
