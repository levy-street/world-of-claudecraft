// The character sheet's Sets tab painter: the saved-set list beside the paperdoll
// (sets_panel_view.ts decides the rows), with Equip, Update, Rename and Delete per
// set and a New set button. Every action goes through the SetController, so the
// panel, the talents window and `/set` share one path.
//
// Thin by design: html() is a pure string of the view; wire() binds the buttons
// after the sheet's innerHTML rebuild. Every control carries a unique data-act so
// the sheet's focus restore lands on the same control after a repaint.

import { MAX_LOADOUTS, talentsFor } from '../../../sim/content/talents';
import type { PlayerClass } from '../../../sim/types';
import { esc } from '../../esc';
import { formatNumber, t, tPlural } from '../../i18n';
import type { InputDialogOpts } from '../../input_controller';
import { tTalent } from '../../talent_i18n';
import { svgIcon } from '../../ui_icons';
import type { SetController } from './set_controller';
import { buildSetsPanelView, type SetRowView } from './sets_panel_view';

export interface SetsPanelDeps {
  sets: SetController;
  playerClass(): PlayerClass;
  activeIndex(): number;
  inputDialog(opts: InputDialogOpts): void;
  confirmDialog(
    title: string,
    body: string,
    okText: string,
    cancelText: string,
    onOk: () => void,
  ): void;
}

function specName(cls: PlayerClass, specId: string | null): string {
  const spec = specId ? talentsFor(cls)?.specs.find((s) => s.id === specId) : undefined;
  return spec ? tTalent({ kind: 'talentSpec', spec, field: 'name' }) : t('game.talents.noSpec');
}

export class SetsPanel {
  private root: HTMLElement | null = null;

  constructor(private readonly deps: SetsPanelDeps) {}

  /** After a dialog's OK the sheet has rebuilt under it, so the dialog's own focus
   *  return points at a destroyed button. Land on the same control in the new
   *  sheet, else New set, once the dialog has released. */
  private refocus(act: string | null): void {
    setTimeout(() => {
      const root = this.root;
      if (!root?.isConnected) return;
      const controls = [...root.querySelectorAll<HTMLElement>('[data-act]')];
      const target =
        (act ? controls.find((el) => el.dataset.act === act) : undefined) ??
        controls.find((el) => el.dataset.act === 'set-new');
      target?.focus();
    }, 0);
  }

  html(): string {
    const cls = this.deps.playerClass();
    const view = buildSetsPanelView(
      cls,
      this.deps.sets.sets,
      this.deps.activeIndex(),
      MAX_LOADOUTS,
    );
    const newBtn = `<button type="button" class="btn ui-btn ui-btn--gold char-sets-new" data-act="set-new"${view.canAdd ? '' : ' disabled'}>${esc(t('hudChrome.sets.newSet'))}</button>`;
    let html = `<section class="char-sets" aria-labelledby="char-sets-heading"><div class="char-sets-head"><h3 class="sp-title" id="char-sets-heading">${esc(t('hudChrome.sets.heading'))}</h3>${newBtn}</div><p class="char-sets-intro">${esc(t('hudChrome.sets.intro'))}</p>`;
    if (view.rows.length === 0) {
      html += `<p class="char-sets-empty cp-none">${esc(t('hudChrome.sets.empty'))}</p>`;
    } else {
      html += `<ul class="char-sets-list">${view.rows.map((row) => this.rowHtml(cls, row)).join('')}</ul>`;
    }
    return `${html}<p class="char-sets-hint cp-none">${esc(t('hudChrome.sets.chatHint'))}</p></section>`;
  }

  private rowHtml(cls: PlayerClass, row: SetRowView): string {
    const name = esc(row.name);
    const spec = specName(cls, row.specId);
    const summary =
      row.pieces > 0
        ? t('hudChrome.sets.summary', {
            spec,
            pieces: tPlural('hudChrome.plurals.setPieces', row.pieces, {
              count: formatNumber(row.pieces),
            }),
          })
        : spec;
    const active = row.active
      ? `<span class="char-set-active ui-chip">${esc(t('hudChrome.sets.active'))}</span>`
      : '';
    const btn = (act: string, label: string, aria: string, extra = ''): string =>
      `<button type="button" class="btn ui-btn char-set-btn${extra}" data-act="set-${act}-${row.index}" data-set-act="${act}" data-set-index="${row.index}" aria-label="${esc(aria)}">${label}</button>`;
    return `<li class="char-set-row${row.active ? ' is-active' : ''}"><div class="char-set-main"><span class="char-set-name">${name}</span>${active}<span class="char-set-summary">${esc(summary)}</span></div><div class="char-set-actions">${btn('equip', esc(t('hudChrome.sets.equip')), t('hudChrome.sets.equipAria', { name: row.name }), ' ui-btn--gold')}${btn('update', esc(t('hudChrome.sets.update')), t('hudChrome.sets.updateAria', { name: row.name }))}${btn('rename', esc(t('hudChrome.sets.rename')), t('hudChrome.sets.renameAria', { name: row.name }))}${btn('delete', svgIcon('close'), t('hudChrome.sets.deleteAria', { name: row.name }), ' char-set-del')}</div></li>`;
  }

  /** Bind the panel's buttons inside `root` (the sheet, after its rebuild). */
  wire(root: HTMLElement): void {
    this.root = root;
    root
      .querySelector<HTMLButtonElement>('[data-act="set-new"]')
      ?.addEventListener('click', () => this.promptNew());
    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-set-act]')) {
      const index = Number(button.dataset.setIndex);
      const act = button.dataset.setAct;
      button.addEventListener('click', () => this.onAction(act, index));
    }
  }

  private onAction(act: string | undefined, index: number): void {
    const set = this.deps.sets.sets[index];
    if (!set) return;
    if (act === 'equip') this.deps.sets.apply(index);
    else if (act === 'update') {
      this.deps.confirmDialog(
        t('hudChrome.sets.updateTitle'),
        t('hudChrome.sets.updateBody', { name: set.name }),
        t('hudChrome.sets.updateConfirm'),
        t('game.talents.cancel'),
        () => {
          this.deps.sets.save(set.name);
          this.refocus(`set-update-${index}`);
        },
      );
    } else if (act === 'rename') {
      this.deps.inputDialog({
        title: t('hudChrome.sets.renameTitle'),
        label: t('hudChrome.sets.renamePrompt'),
        value: set.name,
        okText: t('hudChrome.sets.save'),
        selectText: true,
        onOk: (name) => {
          this.deps.sets.rename(index, name);
          this.refocus(`set-rename-${index}`);
        },
      });
    } else if (act === 'delete') {
      this.deps.confirmDialog(
        t('hudChrome.sets.deleteTitle'),
        t('hudChrome.sets.deleteBody', { name: set.name }),
        t('hudChrome.sets.delete'),
        t('game.talents.cancel'),
        () => {
          this.deps.sets.delete(index);
          // Indices shift after a delete, so never aim at a row by index.
          this.refocus(null);
        },
      );
    }
  }

  /** Name a new set and save it, asking first when the name is already taken.
   *  Shared with the talents window's New set entry (staged `alloc`). */
  promptNew(alloc?: Parameters<SetController['save']>[1]): void {
    this.deps.inputDialog({
      title: t('hudChrome.sets.saveAs'),
      label: t('hudChrome.sets.namePrompt'),
      value: t('hudChrome.sets.defaultName', { n: formatNumber(this.deps.sets.sets.length + 1) }),
      okText: t('hudChrome.sets.save'),
      selectText: true,
      onOk: (name) => this.saveNamed(name, alloc),
    });
  }

  saveNamed(name: string, alloc?: Parameters<SetController['save']>[1]): void {
    const existing = this.deps.sets.indexOf(name);
    if (existing < 0) {
      this.deps.sets.save(name, alloc);
      this.refocus(null);
      return;
    }
    const taken = this.deps.sets.sets[existing]?.name ?? name;
    this.deps.confirmDialog(
      t('hudChrome.sets.overwriteTitle'),
      t('hudChrome.sets.overwriteBody', { name: taken }),
      t('hudChrome.sets.updateConfirm'),
      t('game.talents.cancel'),
      () => {
        this.deps.sets.save(taken, alloc);
        this.refocus(null);
      },
    );
  }
}
