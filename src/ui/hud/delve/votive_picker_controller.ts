// Paints the descent's pick-one-of-three overlay: a Votive offer after a fight
// floor, or the Wayside Shrine's Rest-or-Omen choice. The decisions live in the
// pure descent_view.ts core; this controller only writes them out and forwards
// clicks to the authoritative IWorld commands. It reuses the Fiesta augment card
// family (.fa-card + its tier and category classes), so a Votive reads as the
// same kind of choice players already know.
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
import { t } from '../../i18n';
import { type DescentPickerView, descentPickerView, riftDescentPickerSource } from './descent_view';

export interface VotivePickerDeps {
  document: Document;
  // riftFloor is optional: a host with no rifts just never shows a Rift Descent offer.
  world(): Pick<
    IWorld,
    'delveRun' | 'delveVotivePick' | 'delveVotiveReroll' | 'delveShrineChoose'
  > &
    Partial<Pick<IWorld, 'riftFloor'>>;
  /** UI click sound. */
  click(): void;
}

export class VotivePickerController {
  private signature = '';
  /** The signature the player folded away with "Decide later". */
  private deferred = '';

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
    const pending = view.pending ? `<span class="dv-pending">${esc(view.pending)}</span>` : '';
    this.body(root).innerHTML =
      `<div class="dv-head">${esc(view.title)} <span class="dv-sub">${esc(view.subtitle)}</span>${pending}</div>` +
      '<div class="fa-cards dv-cards"></div>' +
      '<div class="dv-actions"></div>';
    const cards = root.querySelector('.dv-cards');
    for (const card of view.cards) {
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
        // One pick per offer: a second click before the snapshot lands would
        // only earn a "not on offer" refusal.
        for (const other of root.querySelectorAll<HTMLButtonElement>('.fa-card')) {
          other.disabled = true;
        }
        const world = this.deps.world();
        if (view.kind === 'shrine') world.delveShrineChoose(card.id);
        else world.delveVotivePick(card.id);
      });
      cards?.appendChild(button);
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
}
