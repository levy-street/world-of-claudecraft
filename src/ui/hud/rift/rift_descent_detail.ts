// The Rift Descent detail window (#rift-descent-detail). The rift tracker shows a
// Rift Descent as one compact button (rift_floor_tracker_controller.ts) so it never
// crowds the screen; the button opens this window, which spells out everything the
// old strip packed into hover tips: progress and Luck odds, Candles, Abyssal
// Pressure, each awake affix, every held Votive and Resonance with what it grants
// right now, and the Votive damage tally. Text sits inline rather than in tooltips,
// so it reads the same on a touch screen.

import { esc } from '../../esc';
import { formatNumber, type TranslationKey, t } from '../../i18n';
import { svgIcon } from '../../ui_icons';
import {
  abyssalPressureTip,
  type DescentTrackerView,
  descentLuckLine,
  VOW_CATEGORY,
  votiveOddsLine,
  votiveTierBadge,
} from '../delve/descent_view';
import { paintVotiveTally, votiveDamageTipLine } from '../delve/votive_tally';
import type { RiftFloorTrackerModel } from './rift_floor_tracker_view';

export type RiftDescentModel = NonNullable<RiftFloorTrackerModel['descent']>;
export type RiftDescentHeld = Pick<DescentTrackerView, 'votives' | 'resonance'>;

export interface RiftDescentDetailState {
  descent: RiftDescentModel;
  held: RiftDescentHeld | null;
  /** The tracker's own floor line ("Floor 2 of 6", "Floor 9", a rest floor). */
  floorLine: string;
}

const num = (n: number): string =>
  formatNumber(n, { maximumFractionDigits: 0, useGrouping: false });

/** One section: a gold heading, an optional value beside it, then the explanation. */
function section(title: string, value: string, body: string): string {
  return (
    `<div class="rdd-section"><div class="rdd-head"><span class="rdd-title">${esc(title)}</span>` +
    (value ? `<span class="rdd-value ui-num">${esc(value)}</span>` : '') +
    `</div>${body}</div>`
  );
}

const note = (text: string): string => `<div class="rdd-note quest-muted">${esc(text)}</div>`;

/** The window's body for one state. Pure string building, no host access. */
export function riftDescentDetailHtml(state: RiftDescentDetailState): string {
  const { descent, held } = state;
  const parts: string[] = [];
  parts.push(
    section(
      state.floorLine,
      '',
      `<div class="rdd-line">${esc(descentLuckLine(descent.luck))}</div>` +
        note(
          t('delveUi.descent.luckTip', { odds: votiveOddsLine(descent.luck, descent.luckFloors) }),
        ),
    ),
  );
  // Candles only burn from Endless on; before that the run is a normal rift.
  if (descent.candlesLit) {
    parts.push(
      section(
        t('hudChrome.riftTracker.candlesTipTitle'),
        num(descent.candles),
        note(t('hudChrome.riftTracker.candlesTip')),
      ),
    );
  }
  if (descent.endless !== null && descent.pressure > 0) {
    parts.push(
      section(
        t('hudChrome.endless.pressureTipTitle'),
        num(descent.pressure),
        note(abyssalPressureTip(descent.pressure)),
      ),
    );
  }
  if (descent.affixes.length > 0) {
    const affixes = descent.affixes
      .map(
        (id) =>
          `<div class="rdd-entry"><div class="rdd-name">${esc(t(`hudChrome.riftTracker.affix.${id}` as TranslationKey))}</div>` +
          note(t(`hudChrome.riftTracker.affixTip.${id}` as TranslationKey)) +
          '</div>',
      )
      .join('');
    parts.push(
      section(
        t('hudChrome.riftTracker.awakeTipTitle'),
        num(descent.affixes.length),
        note(t('hudChrome.riftTracker.awakeTip')) + affixes,
      ),
    );
  }
  const entry = (
    cls: string,
    v: RiftDescentHeld['votives'][number] | RiftDescentHeld['resonance'][number],
    votiveId?: string,
  ): string =>
    `<div class="rdd-entry"><div class="rdd-name ${cls}">` +
    ('tier' in v ? votiveTierBadge(v.tier, v.tierLabel) : '') +
    `${esc(v.name)}</div>` +
    `<div class="rdd-line">${esc(v.description)}</div>` +
    (v.live.length > 0
      ? `<div class="rdd-live">${esc(v.liveHeader)}</div>` +
        v.live.map((text) => `<div class="rdd-live">- ${esc(text)}</div>`).join('')
      : '') +
    votiveDamageTipLine(votiveId) +
    '</div>';
  const votives =
    (held?.votives ?? []).map((v) => entry(`cat-${VOW_CATEGORY[v.vow]}`, v, v.id)).join('') +
    (held?.resonance ?? []).map((r) => entry('dt-resonance', r)).join('');
  parts.push(
    section(
      t('hudChrome.riftTracker.votivesTipTitle'),
      num(descent.votives),
      note(t('hudChrome.riftTracker.votivesDetail')) +
        // Patched in place by paintVotiveTally (votive_tally.ts), never rebuilt per hit.
        '<div class="rdd-line dt-votive-dmg" hidden></div>' +
        votives,
    ),
  );
  return parts.join('');
}

/** Owns the #rift-descent-detail window: open, close, live repaint. */
export class RiftDescentDetail {
  private open = false;
  private lastHtml = '';

  constructor(
    private readonly element: HTMLElement,
    private readonly opener: () => HTMLElement | null,
    /** Exit Descent at the foot of the window (the tracker's own button hides on touch). */
    private readonly exitDescent?: () => void,
  ) {}

  /** Open and showing. Escape goes through the HUD's one path (hud.closeAll), which
   *  hides the window without calling close(), so the display is the truth here. */
  get isOpen(): boolean {
    return this.open && this.element.style.display !== 'none';
  }

  show(state: RiftDescentDetailState): void {
    this.open = true;
    this.lastHtml = '';
    this.paint(state);
    this.element.style.display = 'block';
    this.element.querySelector<HTMLElement>('[data-rdd-close]')?.focus();
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.lastHtml = '';
    this.element.style.display = 'none';
    this.element.innerHTML = '';
    this.opener()?.focus();
  }

  /** Patch the Votive damage line in place (the controller's every tick). */
  tally(): void {
    if (this.isOpen) paintVotiveTally(this.element);
  }

  /** Repaint while open, only when the text changed; the tally line patches itself. */
  paint(state: RiftDescentDetailState): void {
    if (!this.isOpen) {
      this.open = false;
      return;
    }
    const body = riftDescentDetailHtml(state);
    if (body !== this.lastHtml) {
      this.lastHtml = body;
      this.element.innerHTML =
        `<div class="panel-title"><span>${esc(t('hudChrome.riftTracker.descentTitle'))}</span>` +
        `<button type="button" class="x-btn" data-rdd-close aria-label="${esc(t('questUi.dialog.close'))}">${svgIcon('close')}</button></div>` +
        `<div class="rdd-body">${body}</div>` +
        (this.exitDescent
          ? `<div class="rdd-actions"><button type="button" class="btn" data-rdd-exit>${esc(t('hudChrome.riftTracker.exitDescent'))}</button></div>`
          : '');
      this.element.querySelector('[data-rdd-close]')?.addEventListener('click', () => this.close());
      this.element.querySelector('[data-rdd-exit]')?.addEventListener('click', () => {
        this.close();
        this.exitDescent?.();
      });
    }
    paintVotiveTally(this.element);
  }
}
