// The rift portal's Standard-or-Descent menu. A natural rift portal asks
// before entry (the riftEntryPrompt sim event, rift/runs.ts enterRift): the
// player picks the shared race (Standard rift) or a rift of their own (Rift
// Descent: Votives, Candles, affixes; rift/rift_descent.ts), and Enter answers
// through IWorldDungeons.enterRiftPortal. The sim re-checks everything.
//
// The pick is kept between openings, so a player who prefers one run type
// does not re-pick it at every portal. Standard is the first default.

import type { RiftRunMode, RiftTier } from '../../../sim/types';
import { RIFT_RUN_MODES } from '../../../sim/types';
import type { IWorld } from '../../../world_api';
import { esc } from '../../esc';
import { t } from '../../i18n';
import { svgIcon } from '../../ui_icons';

export interface RiftEntryControllerDeps {
  element: HTMLElement;
  world(): Pick<IWorld, 'enterRiftPortal'>;
  /** UI click sound. */
  click(): void;
}

export class RiftEntryController {
  private portalId: number | null = null;
  private tier: RiftTier | null = null;
  private mode: RiftRunMode = 'standard';

  constructor(private readonly deps: RiftEntryControllerDeps) {}

  get isOpen(): boolean {
    return this.portalId !== null;
  }

  /** Open for `portalId` (a repeat prompt for the open portal is ignored). */
  open(portalId: number, tier: RiftTier | null): void {
    if (this.portalId === portalId) return;
    this.portalId = portalId;
    this.tier = tier;
    this.render();
    this.deps.element.style.display = 'block';
    this.deps.element.querySelector<HTMLButtonElement>('[data-rift-entry-enter]')?.focus();
  }

  close(): void {
    this.portalId = null;
    this.deps.element.style.display = 'none';
    this.deps.element.innerHTML = '';
  }

  relocalize(): void {
    if (this.isOpen) this.render();
  }

  private render(): void {
    const { element } = this.deps;
    const label = (mode: RiftRunMode): string =>
      t(mode === 'descent' ? 'hudChrome.riftEntry.descent' : 'hudChrome.riftEntry.standard');
    const modeRow = RIFT_RUN_MODES.map((mode) => {
      const on = this.mode === mode;
      return `<button type="button" class="rift-entry-mode${on ? ' selected' : ''}" data-rift-entry-mode="${mode}" aria-pressed="${on}">${esc(label(mode))}</button>`;
    }).join('');
    const summary = t(
      this.mode === 'descent'
        ? 'hudChrome.riftEntry.descentSummary'
        : 'hudChrome.riftEntry.standardSummary',
    );
    const sub = this.tier
      ? t('hudChrome.riftEntry.rankSubtitle', { tier: this.tier })
      : t('hudChrome.riftEntry.subtitle');
    element.innerHTML =
      `<div class="panel-title"><span>${esc(t('hudChrome.riftEntry.title'))}</span><button type="button" class="x-btn" data-rift-entry-close aria-label="${esc(t('questUi.dialog.close'))}">${svgIcon('close')}</button></div>` +
      `<div class="rift-entry-sub">${esc(sub)}</div>` +
      `<div class="rift-entry-modes" role="group" aria-label="${esc(t('hudChrome.riftEntry.modeLabel'))}">${modeRow}</div>` +
      `<div class="rift-entry-summary"><div class="rift-entry-summary-title">${esc(label(this.mode))}</div>` +
      `<div class="quest-muted">${esc(summary)}</div></div>` +
      `<div class="rift-entry-actions">` +
      `<button type="button" class="btn rift-entry-cancel" data-rift-entry-cancel>${esc(t('hudChrome.riftEntry.cancel'))}</button>` +
      `<button type="button" class="btn rift-entry-enter" data-rift-entry-enter>${esc(t('hudChrome.riftEntry.enter'))}</button>` +
      `</div>`;
    element.querySelectorAll<HTMLElement>('[data-rift-entry-mode]').forEach((button) => {
      button.addEventListener('click', () => {
        this.deps.click();
        this.mode = button.dataset.riftEntryMode === 'descent' ? 'descent' : 'standard';
        this.render();
      });
    });
    for (const sel of ['[data-rift-entry-close]', '[data-rift-entry-cancel]']) {
      element.querySelector(sel)?.addEventListener('click', () => {
        this.deps.click();
        this.close();
      });
    }
    element.querySelector('[data-rift-entry-enter]')?.addEventListener('click', () => {
      const portalId = this.portalId;
      if (portalId === null) return;
      this.deps.click();
      this.deps.world().enterRiftPortal(portalId, this.mode);
      this.close();
    });
  }
}
