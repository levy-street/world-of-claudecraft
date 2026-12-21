// The end-of-run screen: opens as a descent ends (descentEnded), over the delve's
// door the player was just dropped at. "Descend Again" sends the same entry the
// board does; the server keeps its own door check. Strings: descent_end_view.ts.

import { descentRankTierToken } from '../../../sim/content/delves/escalation';
import { endlessDelveBoardId } from '../../../sim/endless_descent';
import type { IWorld } from '../../../world_api';
import { markDialogRoot } from '../../dialog_root';
import { esc } from '../../esc';
import { t } from '../../i18n';
import {
  type DescentEndedEvent,
  type DescentEndView,
  type DescentRunTally,
  descentEndView,
  nextRival,
} from './descent_end_view';
import { votiveTierBadge } from './descent_view';

export type DescentEndWorld = Pick<
  IWorld,
  'enterDelveWithMode' | 'descentEndlessLeaderboard' | 'player'
>;

const ROOT_ID = 'descent-end';

export function descentEndHtml(view: DescentEndView, delveName: string): string {
  const stats = view.stats
    .map(
      (s) =>
        `<div class="de-stat"><span class="de-stat-value ui-num">${esc(s.value)}</span>` +
        `<span class="de-stat-label">${esc(s.label)}</span></div>`,
    )
    .join('');
  const pacts = view.pacts
    .map(
      (p) =>
        `<span class="de-pact vt-chip-${p.tier}" title="${esc(p.description)}">` +
        `${votiveTierBadge(p.tier, p.tierLabel)}${esc(p.label)}</span>`,
    )
    .join('');
  const curses = view.curses
    .map(
      (c) => `<span class="de-pact de-curse" title="${esc(c.description)}">${esc(c.name)}</span>`,
    )
    .join('');
  const line = (cls: string, text: string | null): string =>
    text ? `<div class="${cls}">${esc(text)}</div>` : '';
  const build =
    pacts || curses
      ? `<div class="de-section">${esc(t('hudChrome.descentEnd.build'))}</div>` +
        `<div class="de-pacts">${pacts}${curses}${view.morePacts ? `<span class="de-more">${esc(view.morePacts)}</span>` : ''}</div>`
      : '';
  return (
    `<div class="de-card de-${view.outcome}${view.record?.isNew ? ' de-new-best' : ''}">` +
    `<div class="de-title" id="${ROOT_ID}-title">${esc(view.title)}</div>` +
    `<div class="de-delve">${esc(delveName)}</div>` +
    `<div class="de-floor">${esc(view.floor)}</div>` +
    line(view.record?.isNew ? 'de-record de-record-new' : 'de-record', view.record?.text ?? null) +
    line('de-killer', view.killer) +
    `<div class="de-stats">${stats}</div>` +
    build +
    line('de-top', view.topPact) +
    (view.hooks.length > 0
      ? `<ul class="de-hooks">${view.hooks.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>`
      : '') +
    '<div class="de-actions">' +
    `<button type="button" class="btn de-again">${esc(t('hudChrome.descentEnd.again'))}</button>` +
    `<button type="button" class="btn de-close">${esc(t('hudChrome.descentEnd.close'))}</button>` +
    '</div></div>'
  );
}

export class DescentEndScreen {
  private open: { ev: DescentEndedEvent; tally: DescentRunTally } | null = null;
  private restoreFocus: HTMLElement | null = null;

  constructor(
    private readonly world: () => DescentEndWorld,
    private readonly delveName: (delveId: string) => string,
  ) {}

  show(ev: DescentEndedEvent, tally: DescentRunTally): void {
    if (typeof document === 'undefined') return;
    const shown = { ev, tally };
    this.open = shown;
    const active = document.activeElement;
    this.restoreFocus = active instanceof HTMLElement ? active : null;
    this.paint(descentEndView(ev, tally, null), true);
    if (ev.entry === 'weekly') return;
    // The rival line lands when the board answers; the screen never waits on it.
    const viewer = this.world().player.name;
    void this.world()
      .descentEndlessLeaderboard(endlessDelveBoardId(ev.delveId, ev.rank ?? ev.tierId), viewer)
      .then((page) => {
        const rival = nextRival(page.leaders, Math.max(1, ev.depth), viewer);
        if (rival && this.open === shown) this.paint(descentEndView(ev, tally, rival), false);
      })
      .catch(() => {});
  }

  close(): void {
    this.open = null;
    document.getElementById(ROOT_ID)?.remove();
    this.restoreFocus?.focus?.();
    this.restoreFocus = null;
  }

  private paint(view: DescentEndView, fresh: boolean): void {
    const shown = this.open;
    if (!shown) return;
    let root = document.getElementById(ROOT_ID);
    if (!root) {
      root = document.createElement('div');
      root.id = ROOT_ID;
      root.addEventListener('keydown', (event) => {
        // Keep the game's keys out while the screen holds focus; Escape closes it.
        event.stopPropagation();
        if (event.key === 'Escape') this.close();
        if (event.key === 'Tab') this.cycleFocus(event);
      });
      document.getElementById('ui')?.appendChild(root);
    }
    markDialogRoot(root, { labelledBy: `${ROOT_ID}-title`, modal: true });
    const onClose = document.activeElement?.classList.contains('de-close');
    root.innerHTML = descentEndHtml(view, this.delveName(shown.ev.delveId));
    root.classList.toggle('de-enter', fresh);
    const again = root.querySelector<HTMLButtonElement>('.de-again');
    const close = root.querySelector<HTMLButtonElement>('.de-close');
    again?.addEventListener('click', () => {
      const { delveId, tierId, rank, entry } = shown.ev;
      this.close();
      this.world().enterDelveWithMode(delveId, rank ? descentRankTierToken(rank) : tierId, entry);
    });
    close?.addEventListener('click', () => this.close());
    (onClose ? close : again)?.focus();
  }

  private cycleFocus(event: KeyboardEvent): void {
    const buttons = [
      ...(document.getElementById(ROOT_ID)?.querySelectorAll<HTMLButtonElement>('button') ?? []),
    ];
    if (buttons.length === 0) return;
    event.preventDefault();
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const step = event.shiftKey ? -1 : 1;
    buttons[(at + step + buttons.length) % buttons.length]?.focus();
  }
}
