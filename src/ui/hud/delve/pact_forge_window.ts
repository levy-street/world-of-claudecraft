// The Pact Forge's window: pick three Pacts to burn, watch the heat rise, pick the held
// Pact to copy, strike. Opened by the forge itself (a delveShrineOffer naming it), and
// closed by the deal, by Escape, or by leaving the floor. Every string and rule comes
// from pact_forge_view.ts; the server checks the deal again.

import { sfx } from '../../../game/sfx';
import { FORGE_BURNS, FORGE_COST, forgeChoiceId } from '../../../sim/delves/pact_forge';
import type { IWorld } from '../../../world_api';
import { markDialogRoot } from '../../dialog_root';
import { esc } from '../../esc';
import { captureFocusKey, findFocusKey, focusKeyAttr } from '../../focus_restore';
import { t } from '../../i18n';
import { votiveTierBadge } from './descent_view';
import { type ForgeChip, pactForgeView } from './pact_forge_view';

export type ForgeWorld = Partial<Pick<IWorld, 'delveRun' | 'delveShrineChoose'>>;

const ROOT_ID = 'pact-forge';
const K = 'hudChrome.descentPeaks';
/** The heat that buys anything: the bar's full length. */
const FULL_HEAT = FORGE_COST.s;
/** The rising tick as each Pact goes in. */
const BURN_TICKS = ['b', 'a', 's'];

export class PactForgeWindow {
  private burn: string[] = [];
  private pactId: string | null = null;
  private restoreFocus: HTMLElement | null = null;

  constructor(private readonly world: () => ForgeWorld) {}

  open(): void {
    if (typeof document === 'undefined') return;
    const active = document.activeElement;
    this.restoreFocus = active instanceof HTMLElement ? active : null;
    this.burn = [];
    this.pactId = null;
    this.paint();
    this.root()?.querySelector<HTMLButtonElement>('button')?.focus();
  }

  close(): void {
    const root = this.root();
    if (!root) return;
    root.remove();
    this.restoreFocus?.focus?.();
    this.restoreFocus = null;
  }

  private root(): HTMLElement | null {
    return typeof document === 'undefined' ? null : document.getElementById(ROOT_ID);
  }

  private chips(list: readonly ForgeChip[], kind: 'burn' | 'copy'): string {
    return list
      .map((c) => {
        const pressed = kind === 'copy' ? ` aria-pressed="${this.pactId === c.id}"` : '';
        return (
          `<button type="button" class="pf-chip vt-chip-${c.tier}${c.evolves ? ' pf-evolves' : ''}"` +
          ` data-${kind}="${esc(c.id)}"${focusKeyAttr(`${kind}:${c.id}`)} title="${esc(c.description)}"` +
          `${pressed}${c.disabled ? ' disabled' : ''}>` +
          `<span>${votiveTierBadge(c.tier, c.tierLabel)}${esc(c.label)}</span><small>${esc(c.heat)}</small>${c.evolves ? `<small>${esc(c.evolves)}</small>` : ''}</button>`
        );
      })
      .join('');
  }

  private paint(): void {
    const view = pactForgeView(this.world().delveRun?.votives ?? [], this.burn, this.pactId);
    let root = this.root();
    if (!root) {
      root = document.createElement('div');
      root.id = ROOT_ID;
      root.addEventListener('keydown', (event) => {
        // Keep the game's keys out while the window holds focus; Escape closes it.
        event.stopPropagation();
        if (event.key === 'Escape') this.close();
        if (event.key === 'Tab') this.cycleFocus(event);
      });
      document.getElementById('ui')?.appendChild(root);
    }
    markDialogRoot(root, { labelledBy: `${ROOT_ID}-title`, modal: true });
    const focusKey = captureFocusKey(root);
    const slots = view.slots
      .map((s, i) => {
        if (!s) return '<span class="pf-slot pf-empty" aria-hidden="true"></span>';
        const back = t(`${K}.forgeTakeBack`, { name: s.label });
        return (
          `<button type="button" class="pf-slot vt-chip-${s.tier}" data-slot="${i}"${focusKeyAttr(`slot:${i}`)}` +
          ` aria-label="${esc(back)}">${votiveTierBadge(s.tier, s.tierLabel)}${esc(s.label)}</button>`
        );
      })
      .join('');
    const fill = Math.min(100, Math.round((view.heat / FULL_HEAT) * 100));
    root.innerHTML =
      '<div class="pf-card">' +
      `<div class="pf-title" id="${ROOT_ID}-title">${esc(t(`${K}.forgeTitle`))}</div>` +
      `<div class="pf-sub">${esc(t(`${K}.forgeSub`))}</div>` +
      `<div class="pf-section">${esc(t(`${K}.forgeBurn`))}</div>` +
      `<div class="pf-chips">${this.chips(view.burnable, 'burn')}</div>` +
      `<div class="pf-slots">${slots}</div>` +
      `<div class="pf-heat" role="status"><span class="pf-bar"><i style="width:${fill}%"></i></span>${esc(view.heatLine)}</div>` +
      `<div class="pf-section">${esc(t(`${K}.forgeCopy`))}</div>` +
      `<div class="pf-chips">${this.chips(view.copies, 'copy')}</div>` +
      (view.warning ? `<div class="pf-warning">${esc(view.warning)}</div>` : '') +
      '<div class="pf-actions">' +
      `<button type="button" class="btn pf-strike"${focusKeyAttr('strike')}${view.ready ? '' : ' disabled'}>${esc(t(`${K}.forgeStrike`))}</button>` +
      `<button type="button" class="btn pf-close"${focusKeyAttr('close')}>${esc(t(`${K}.forgeLeave`))}</button>` +
      '</div></div>';
    this.bind(root);
    if (!focusKey) return;
    const target = findFocusKey(root, focusKey) as HTMLButtonElement | null;
    const free = root.querySelector<HTMLButtonElement>('button:not([disabled])');
    (target && !target.disabled ? target : free)?.focus();
  }

  private bind(root: HTMLElement): void {
    const on = (selector: string, act: (button: HTMLButtonElement) => void): void => {
      for (const button of root.querySelectorAll<HTMLButtonElement>(selector)) {
        button.addEventListener('click', () => act(button));
      }
    };
    on('[data-burn]', (button) => {
      if (this.burn.length >= FORGE_BURNS) return;
      sfx.votiveStep(BURN_TICKS[this.burn.length] ?? 's');
      this.burn.push(button.dataset.burn ?? '');
      this.paint();
    });
    on('[data-slot]', (button) => {
      this.burn.splice(Number(button.dataset.slot), 1);
      this.paint();
    });
    on('[data-copy]', (button) => {
      this.pactId = button.dataset.copy ?? null;
      this.paint();
    });
    on('.pf-strike', () => {
      if (!this.pactId) return;
      this.world().delveShrineChoose?.(forgeChoiceId({ burn: this.burn, pactId: this.pactId }));
      this.close();
    });
    on('.pf-close', () => this.close());
  }

  private cycleFocus(event: KeyboardEvent): void {
    const buttons = [
      ...(this.root()?.querySelectorAll<HTMLButtonElement>('button:not([disabled])') ?? []),
    ];
    if (buttons.length === 0) return;
    event.preventDefault();
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const step = event.shiftKey ? -1 : 1;
    buttons[(at + step + buttons.length) % buttons.length]?.focus();
  }
}
