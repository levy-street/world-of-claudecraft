// Thin DOM painter for the canonical Talents V2 choice-row window.
//
// Talent state comes only from currentAllocation(), the IWorld snapshot. Spec
// and row controls delegate to authoritative IWorld commands and never mutate a
// local allocation. Offline Sim reflects those commands synchronously; the
// delayed repaint covers the later authoritative ClientWorld snapshot.

import { SPEC_PRIMARY_STAT } from '../sim/content/spec_primary_stat';
import {
  exportBuild,
  importBuild,
  type SavedLoadout,
  type TalentAllocation,
  type TalentRowLevel,
  talentsFor,
  validateAllocation,
} from '../sim/content/talents';
import { ABILITIES } from '../sim/data';
import type { PlayerClass } from '../sim/types';
import { type BuildGearWorld, buildPresetTooltipHtml } from './build_preset_tooltip';
import { SPEC_CARD_INFO } from './class_details_data';
import { markDialogRoot } from './dialog_root';
import { classDisplayName, tEntity } from './entity_i18n';
import { esc } from './esc';
import { buildNameTaken } from './hud/action_bar/build_slot_core';
import { writeHotbarDragData } from './hud/action_bar/hotbar';
import { formatNumber, type TranslationKey, t } from './i18n';
import { iconDataUrl } from './icons';
import type { PainterHostPresentation } from './painter_host';
import { rovingTarget } from './roving_index';
import { focusActiveTab, wireTabStrip } from './tab_strip_painter';
import { tabStripHtml, tabStripModel } from './tab_strip_view';
import { talentBodyMaxHeight } from './talent_body_fit';
import { roleLabel, specBaselineDescription, tTalent } from './talent_i18n';
import {
  type TalentSpecIconRef,
  talentIconDataUrl,
  talentRowOptionIconRef,
  talentSpecIconCssBackground,
  talentSpecIconRef,
} from './talent_icons';
import { buildTalentsView, type TalentSpecVM, type TalentsView } from './talents_view';
import { svgIcon } from './ui_icons';
import { getUiScale } from './ui_scale';

const AUTHORITATIVE_REFRESH_MS = 300;

export interface TalentsWindowDeps extends PainterHostPresentation {
  root(): HTMLElement;
  hideTooltip(): void;
  captureFocus(): HTMLElement | null;
  restoreFocus(target: HTMLElement | null): void;
  playerClass(): PlayerClass;
  playerLevel(): number;
  currentAllocation(): TalentAllocation;
  activeLoadout(): number;
  loadouts(): readonly SavedLoadout[];
  /**
   * Rich tooltip HTML for an ability id (name, cost/range, cast/cooldown,
   * resolved description), reusing the HUD's shared ability tooltip. Used by the
   * spec panels' example abilities so a new player can read what each does
   * before committing. Returns null for an unknown id.
   */
  abilityTooltip(abilityId: string): string | null;
  commitSpec(specId: string): void;
  selectRow(level: TalentRowLevel, optionId: string | null): void;
  applyTalents(allocation: TalentAllocation): void;
  respec(): void;
  currentBar(): (string | null)[];
  saveLoadout(
    name: string,
    bar: (string | null)[],
    alloc: TalentAllocation,
    captureGear?: boolean,
  ): void;
  switchLoadout(index: number, bar: (string | null)[], alloc: TalentAllocation): void;
  deleteLoadout(index: number): void;
  /** Rename a saved build in place (server re-validated). */
  renameLoadout(index: number, name: string): void;
  /** Repoint the action bar's build slots from the old name to the new one. */
  renameBuildSlots(from: string, to: string): void;
  /** The worn and carried gear a build's hover card checks its saved set against. */
  gearWorld(): BuildGearWorld;
  /** A build row dragged toward the action bar (the spellbook's drag seam). */
  setDragAction(action: { type: 'build'; id: string } | null): void;
  clearActionDropTargets(): void;
  // Shared HUD chrome components.
  inputDialog(opts: {
    title: string;
    label?: string;
    value?: string;
    placeholder?: string;
    multiline?: boolean;
    readOnly?: boolean;
    copy?: boolean;
    selectText?: boolean;
    okText?: string;
    cancelText?: string;
    onOk?: (value: string) => void;
  }): void;
  confirmDialog(
    title: string,
    body: string,
    okText: string,
    cancelText: string,
    onOk: () => void,
  ): void;
  showError(text: string): void;
}

const TAL_COLOR = {
  signature: 'var(--gold)',
  choiceDim: 'var(--color-talent-opt-dim)',
  hint: 'var(--color-talent-hint)',
} as const;

function signatureName(abilityId: string): string {
  return ABILITIES[abilityId]
    ? tEntity({ kind: 'ability', id: abilityId, field: 'name' })
    : abilityId;
}

function specIconHtml(ref: TalentSpecIconRef): string {
  if (ref.kind === 'text') {
    return `<span class="ts-icon" aria-hidden="true">${esc(ref.text)}</span>`;
  }
  const background = talentSpecIconCssBackground(ref);
  return `<span class="ts-icon ts-icon-art" style="background-image:${esc(background ?? '')}" aria-hidden="true"></span>`;
}

export class TalentsWindow {
  private tab: 'spec' | 'rows' = 'spec';
  /** The saved build whose row is an inline name field, or -1. */
  private renamingIndex = -1;
  private returnFocus: HTMLElement | null = null;
  // The document-level dismiss handler while the loadout menu is open (cleared
  // on close, and on repaint because a re-render wipes the menu's DOM).
  private dismissLoadoutMenu: ((e: Event) => void) | null = null;

  constructor(private readonly deps: TalentsWindowDeps) {
    window.addEventListener('resize', () => {
      const root = this.deps.root();
      if (root.style.display === 'none') return;
      const body = root.querySelector<HTMLElement>('#tal-body');
      if (body) this.fitBodyToWindow(root, body);
    });
  }

  open(): void {
    this.returnFocus = this.deps.captureFocus();
    this.deps.root().style.display = 'block';
    this.render();
  }

  close(): void {
    const root = this.deps.root();
    root.style.display = 'none';
    this.deps.hideTooltip();
    const target = this.returnFocus;
    this.returnFocus = null;
    this.deps.restoreFocus(target);
  }

  render(): void {
    const root = this.deps.root();
    if (root.style.display !== 'block') return;
    // A repaint wipes the loadout menu's DOM; drop its document listener too.
    this.closeLoadoutMenu(root);
    markDialogRoot(root, { label: t('game.talents.title') });
    const cls = this.deps.playerClass();
    const close =
      `<button type="button" class="x-btn ui-x-btn" data-close aria-label="${esc(t('game.talents.close'))}">` +
      `${svgIcon('close')}</button>`;
    if (!talentsFor(cls)) {
      root.innerHTML =
        `<div class="panel-title ui-win-head"><img class="ui-win-art" src="/ui/chrome/talents.webp" alt="" draggable="false"><span class="ui-win-title">${esc(t('game.talents.title'))}<span class="tal-class-name ui-win-sub">${esc(classDisplayName(cls))}</span></span>${close}</div>` +
        `<div class="tal-empty tal-coming-soon" data-talents-coming-soon>` +
        `<b>${esc(t('game.talents.comingSoonTitle'))}</b>` +
        `<span>${esc(t('game.talents.comingSoonBody'))}</span></div>`;
      root.querySelector('[data-close]')?.addEventListener('click', () => this.close());
      return;
    }

    const allocation = this.deps.currentAllocation();
    const view = buildTalentsView(allocation, cls, this.deps.playerLevel());
    root.innerHTML =
      `<div class="panel-title ui-win-head"><img class="ui-win-art" src="/ui/chrome/talents.webp" alt="" draggable="false"><span class="ui-win-title">${esc(t('game.talents.title'))}<span class="tal-class-name ui-win-sub">${esc(classDisplayName(cls))}</span></span>${close}</div>` +
      // WAI-ARIA tabs, built from the shared tab_strip_view core (default
      // button tag; the Choices tab carries its picked-count badge via
      // extraHtml, the same markup contract social_window follows).
      tabStripHtml(
        tabStripModel({
          ariaLabel: t('game.talents.title'),
          panelId: 'tal-body',
          stripClass: 'tal-tabs ui-tabs',
          tabClass: 'tal-tab ui-tab',
          selectedClass: 'active',
          tabs: [
            { id: 'spec', label: t('game.talents.specTab') },
            {
              id: 'rows',
              label: t('hudChrome.talentRows.tab'),
              extraHtml: `<span class="tt-pts ui-chip">${formatNumber(view.pickedCount)}/${formatNumber(view.rows.length)}</span>`,
            },
          ],
          selected: this.tab,
        }),
      ) +
      `<div id="tal-body" role="tabpanel"></div>` +
      this.footerHtml(view);

    // The roving Arrow/Home/End + Enter/Space wiring lives in the shared
    // tab_strip_painter core; a keyboard move re-renders the window (the root
    // persists) and refocuses the freshly active tab afterward, matching the
    // prior hand-rolled handler.
    wireTabStrip(root, 'tal-tab', (id, focusFollow) => {
      this.tab = id as 'spec' | 'rows';
      this.render();
      if (focusFollow) focusActiveTab(root, 'tal-tab', 'active');
    });
    root.querySelector('[data-close]')?.addEventListener('click', () => this.close());

    const body = root.querySelector<HTMLElement>('#tal-body');
    if (!body) return;
    if (this.tab === 'spec') this.paintSpecTab(body, view);
    else this.paintRowsTab(body, view);
    this.wireFooter(root, view);
    this.fitBodyToWindow(root, body);
  }

  private paintSpecTab(body: HTMLElement, view: TalentsView): void {
    // All specs shown at once as full side-by-side panels: every spec's icon, role,
    // description, primary attribute, complexity, mastery, and example abilities
    // are visible without clicking. Clicking a panel commits that spec (the same
    // server-authoritative IWorld path as before); View talents jumps to Choices.
    const grid = document.createElement('div');
    grid.className = 'ts-specs-grid';
    grid.setAttribute('role', 'radiogroup');
    grid.setAttribute('aria-label', t('game.talents.specTab'));
    const selectedIndex = view.specs.findIndex((entry) => entry.selected);
    view.specs.forEach((entry, index) => {
      const spec = entry.spec;
      // Keyed by class first: spec ids collide across classes (paladin/priest
      // "holy", shaman/druid "restoration"), so a bare spec-id lookup is wrong.
      const info = SPEC_CARD_INFO[spec.class]?.[spec.id];
      const specName = tTalent({ kind: 'talentSpec', spec, field: 'name' });
      const specDescription = tTalent({ kind: 'talentSpec', spec, field: 'description' });
      const masteryName = tTalent({ kind: 'talentMastery', spec, field: 'name' });
      const masteryDescription = tTalent({
        kind: 'talentMastery',
        spec,
        field: 'description',
      });
      const panel = document.createElement('div');
      panel.className = `ts-panel ui-card-tile${entry.selected ? ' sel' : ''}`;
      let html =
        `<div class="ts-panel-head">${specIconHtml(talentSpecIconRef(spec))}` +
        `<div class="ts-panel-title"><div class="ts-name">${esc(specName)}</div><div class="ts-role">${roleLabel(spec.role)}</div></div></div>` +
        `<div class="ts-det-desc">${esc(specDescription)}</div>`;
      const primaryStat = SPEC_PRIMARY_STAT[spec.class]?.[spec.id];
      if (info && primaryStat) {
        const statLabel = t(`itemUi.stats.${primaryStat}` as TranslationKey);
        const cxKey = (
          info.complexity === 'low'
            ? 'hudChrome.specPanel.complexityLow'
            : info.complexity === 'high'
              ? 'hudChrome.specPanel.complexityHigh'
              : 'hudChrome.specPanel.complexityMedium'
        ) as TranslationKey;
        html +=
          `<div class="ts-det-meta">` +
          `<div class="ts-det-attr"><span class="ts-det-attr-cap">${esc(t('hudChrome.specPanel.primaryAttr'))}</span><span class="ts-det-attr-val">${esc(statLabel)}</span></div>` +
          `<div class="ts-det-cx ts-cx-${info.complexity}"><span class="ts-det-cx-cap">${esc(t('hudChrome.specPanel.complexity'))}</span> ${esc(t(cxKey))}</div>` +
          `</div>`;
      }
      html += `<div class="ts-det-mastery"><b>${esc(masteryName)}</b> - ${esc(masteryDescription)}</div>`;
      // The hidden per-spec power (stat floor plus output multipliers): without this
      // line two specs on the same gear differ for no visible reason.
      const baseline = specBaselineDescription(spec);
      if (baseline) {
        html += `<div class="ts-det-mastery ts-det-baseline"><b>${esc(t('hudChrome.specPanel.specBonus'))}</b> - ${esc(baseline)}</div>`;
      }
      if (info?.examples.length) {
        html += `<div class="ts-ex-block"><div class="ts-det-label">${esc(t('hudChrome.specPanel.exampleAbilities'))}</div><div class="ts-ex-list">`;
        for (const id of info.examples) {
          html += `<div class="ts-ex" tabindex="0" data-ability="${esc(id)}"><span class="ts-ex-icon" style="background-image:url(${iconDataUrl('ability', id)})" aria-hidden="true"></span><span class="ts-ex-name">${esc(signatureName(id))}</span></div>`;
        }
        html += '</div></div>';
      }
      panel.innerHTML = html;
      // The HEAD is the radio control (focusable, arrow-roved, checked state),
      // NOT the panel: the panel also contains the focusable View talents button
      // and the example-ability tiles, and a focusable descendant inside an
      // interactive element is an axe nested-interactive violation.
      const head = panel.querySelector<HTMLElement>('.ts-panel-head');
      if (head) {
        head.setAttribute('role', 'radio');
        head.setAttribute('aria-checked', String(entry.selected));
        head.setAttribute(
          'tabindex',
          index === (selectedIndex >= 0 ? selectedIndex : 0) ? '0' : '-1',
        );
        head.setAttribute('aria-label', `${specName}, ${roleLabel(spec.role)}`);
        head.addEventListener('keydown', (event) => {
          const keyEvent = event as KeyboardEvent;
          if (keyEvent.key === 'Enter' || keyEvent.key === ' ') {
            keyEvent.preventDefault();
            this.selectSpec(entry);
            return;
          }
          const next = rovingTarget(keyEvent.key, index, view.specs.length, 'both');
          if (next === null) return;
          keyEvent.preventDefault();
          this.selectSpec(view.specs[next]);
          this.deps.root().querySelector<HTMLElement>('.ts-panel.sel .ts-panel-head')?.focus();
        });
      }
      // Hover/focus tooltip per example ability: reuse the HUD's rich ability
      // tooltip so a new player can read what each does before committing.
      for (const exEl of Array.from(panel.querySelectorAll<HTMLElement>('.ts-ex'))) {
        const id = exEl.dataset.ability ?? '';
        exEl.setAttribute('aria-label', signatureName(id));
        this.deps.attachTooltip(
          exEl,
          () => this.deps.abilityTooltip(id) ?? esc(signatureName(id)),
          () => true,
        );
      }
      // Every panel gets a View talents button: it commits the spec if needed and
      // jumps to the Choices tab. The selected spec's button reads as primary.
      const viewBtn = document.createElement('button');
      viewBtn.type = 'button';
      viewBtn.className = `ts-view-talents ui-btn${entry.selected ? ' primary ui-btn--gold' : ''}${info?.examples.length ? ' has-ex' : ''}`;
      viewBtn.textContent = t('hudChrome.specPanel.viewTalents');
      viewBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        this.activateSpec(entry);
      });
      panel.appendChild(viewBtn);
      panel.addEventListener('click', () => this.selectSpec(entry));
      grid.appendChild(panel);
    });
    body.appendChild(grid);
  }

  /** Clicking a panel commits the spec (server-validated) and stays on the tab. */
  private selectSpec(entry: TalentSpecVM): void {
    if (entry.action !== 'commit') return;
    this.deps.commitSpec(entry.spec.id);
    this.refreshFromAuthority();
  }

  /** View talents: commit the spec if it is not active yet, then jump to Choices. */
  private activateSpec(entry: TalentSpecVM): void {
    if (entry.action === 'commit') this.deps.commitSpec(entry.spec.id);
    this.tab = 'rows';
    this.refreshFromAuthority();
  }

  private paintRowsTab(body: HTMLElement, view: TalentsView): void {
    if (!view.hasRows) {
      body.innerHTML =
        `<div class="tal-empty tal-coming-soon" data-talents-coming-soon>` +
        `<b>${esc(t('game.talents.comingSoonTitle'))}</b>` +
        `<span>${esc(t('game.talents.comingSoonBody'))}</span></div>`;
      return;
    }
    const wrap = document.createElement('div');
    wrap.className = 'tal-rows';
    const soon = t('hudChrome.talentRows.comingSoon');
    for (const row of view.rows) {
      const rowElement = document.createElement('div');
      rowElement.className = `tal-row ui-card${row.unlocked ? '' : ' locked'}`;
      const level = document.createElement('span');
      level.className = `tal-row-lv ui-medal${row.unlocked ? '' : ' locked'}`;
      level.textContent = formatNumber(row.level, { maximumFractionDigits: 0 });
      const options = document.createElement('div');
      options.className = 'tal-row-opts';
      for (const optionVM of row.options) {
        const option = optionVM.option;
        const name = tTalent({ kind: 'talentChoice', choice: option, field: 'name' });
        const description = tTalent({
          kind: 'talentChoice',
          choice: option,
          field: 'description',
        });
        const button = document.createElement('button');
        button.type = 'button';
        button.className =
          `tal-row-opt ui-btn${optionVM.picked ? ' picked ui-btn--gold' : ''}` +
          `${optionVM.pending ? ' pending' : ''}`;
        button.disabled = optionVM.disabled;
        button.dataset.rowLevel = String(row.level);
        button.dataset.optionId = option.id;
        button.setAttribute('aria-pressed', String(optionVM.picked));
        button.setAttribute(
          'aria-label',
          `${name}. ${description}${optionVM.pending ? ` (${soon})` : ''}`,
        );
        const icon = talentIconDataUrl(talentRowOptionIconRef(option));
        button.innerHTML =
          `<img src="${esc(icon)}" alt="" draggable="false"><b>${esc(name)}</b>` +
          (optionVM.pending ? `<i class="tal-soon">${esc(soon)}</i>` : '');
        this.deps.attachTooltip(
          button,
          () =>
            `<b>${esc(name)}</b><br><span>${esc(description)}</span>` +
            (optionVM.pending
              ? `<br><i style="color:${TAL_COLOR.choiceDim}">${esc(soon)}</i>`
              : `<br><i style="color:${TAL_COLOR.hint}">${esc(t('game.talents.cycleHint'))}</i>`),
        );
        button.addEventListener('click', () => {
          this.deps.selectRow(
            row.level as TalentRowLevel,
            optionVM.action === 'clear' ? null : option.id,
          );
          this.refreshFromAuthority();
        });
        options.appendChild(button);
      }
      rowElement.append(level, options);
      wrap.appendChild(rowElement);
    }
    body.appendChild(wrap);
  }

  private refreshFromAuthority(): void {
    this.render();
    window.setTimeout(() => {
      if (this.deps.root().style.display === 'block') this.render();
    }, AUTHORITATIVE_REFRESH_MS);
  }

  // The WoW-style loadout bar (ported from the tree-flip lineage the PR 1757
  // revert dropped): ONE compact dropdown button, bottom-left. The menu opens
  // upward with the saved builds, save/new, import/export, and reset. Every
  // action rides the same authoritative IWorld paths the old two-card footer
  // used; nothing stages locally.
  private footerHtml(_view: TalentsView): string {
    const activeIndex = this.deps.activeLoadout();
    const active = activeIndex >= 0 ? this.deps.loadouts()[activeIndex] : null;
    const label = active ? active.name : t('hudChrome.talentRows.defaultLoadout');
    return (
      `<div class="ui-divider"></div><div class="tal-foot">` +
      `<button type="button" class="tal-loadout-btn ui-btn" data-act="loadout-menu"` +
      ` aria-haspopup="menu" aria-expanded="false">` +
      `<span class="tal-loadout-name">${esc(label)}</span>` +
      `<span class="tal-loadout-caret" aria-hidden="true"></span>` +
      `</button>` +
      `<span class="tal-foot-actions">` +
      `<button type="button" class="ui-btn" data-menu-action="save"${_view.valid ? '' : ' disabled'}>${esc(t('game.talents.save'))}</button>` +
      `<button type="button" class="ui-btn" data-menu-action="import">${esc(t('game.talents.import'))}</button>` +
      `<button type="button" class="ui-btn" data-menu-action="export">${esc(t('game.talents.export'))}</button>` +
      `<button type="button" class="ui-btn ui-btn--red" data-menu-action="clear"${_view.pickedCount === 0 ? ' disabled' : ''}>${esc(t('game.talents.clear'))}</button>` +
      `</span>` +
      `</div>`
    );
  }

  private wireFooter(root: HTMLElement, view: TalentsView): void {
    const btn = root.querySelector<HTMLButtonElement>('[data-act="loadout-menu"]');
    if (!btn) return;
    btn.addEventListener('click', () => {
      if (root.querySelector('.tal-loadout-menu')) {
        this.closeLoadoutMenu(root);
        return;
      }
      this.openLoadoutMenu(root, btn, view);
    });
    for (const control of root.querySelectorAll<HTMLButtonElement>('.tal-foot-actions button')) {
      control.addEventListener('click', () => {
        this.closeLoadoutMenu(root);
        this.openLoadoutMenu(root, btn, view);
        const action = [
          ...root.querySelectorAll<HTMLButtonElement>('.tal-loadout-menu button'),
        ].find((candidate) => candidate.dataset.menuAction === control.dataset.menuAction);
        action?.click();
      });
    }
  }

  private closeLoadoutMenu(root: HTMLElement): void {
    this.renamingIndex = -1;
    root.querySelector('.tal-loadout-menu')?.remove();
    root.querySelector('[data-act="loadout-menu"]')?.setAttribute('aria-expanded', 'false');
    if (this.dismissLoadoutMenu) {
      document.removeEventListener('pointerdown', this.dismissLoadoutMenu, true);
      this.dismissLoadoutMenu = null;
    }
  }

  // Build the upward loadout menu: the saved builds (pick + delete), then
  // save-current / new / import / export / reset.
  private openLoadoutMenu(root: HTMLElement, btn: HTMLButtonElement, view: TalentsView): void {
    const cls = this.deps.playerClass();
    const loadouts = this.deps.loadouts();
    const activeIndex = this.deps.activeLoadout();

    // `captureGear` is threaded rather than read from a checkbox: the shared
    // inputDialog carries no checkbox, and extending it for one caller would change
    // a component every other dialog uses. Two explicit menu entries also read more
    // clearly than a hidden tick box on a name prompt.
    const saveCurrent = (name: string, captureGear = false): void => {
      const clean = name.trim();
      if (!clean) return;
      const allocation = this.deps.currentAllocation();
      if (!validateAllocation(cls, allocation, this.deps.playerLevel()).ok) {
        this.deps.showError(t('game.talents.buildInvalid'));
        return;
      }
      this.deps.saveLoadout(clean, this.deps.currentBar(), allocation, captureGear);
      this.refreshFromAuthority();
    };
    const promptNewBuild = (captureGear = false): void => {
      this.deps.inputDialog({
        title: t('game.talents.saveBuildAs'),
        label: t('game.talents.namePrompt'),
        value: t('hudChrome.talents.defaultBuildName', { n: this.deps.loadouts().length + 1 }),
        okText: t('game.talents.save'),
        selectText: true,
        onOk: (name) => saveCurrent(name, captureGear),
      });
    };

    const menu = document.createElement('div');
    menu.className = 'tal-loadout-menu ui-card';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', t('game.talents.loadouts'));

    const item = (
      label: string,
      opts: { action?: string; disabled?: boolean; cls?: string; onPick?: () => void },
    ): HTMLButtonElement => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `tal-lo-item ui-btn${opts.cls ? ` ${opts.cls}` : ''}`;
      button.setAttribute('role', 'menuitem');
      if (opts.action) button.dataset.menuAction = opts.action;
      button.textContent = label;
      if (opts.disabled) button.disabled = true;
      if (opts.onPick) button.addEventListener('click', opts.onPick);
      return button;
    };

    // Saved builds: pick applies (server re-validated), the save arrow updates the
    // build with what the player has now, the pencil renames in place, the X deletes. A pick also drags onto the action bar as a build slot, and a
    // build saved with its gear wears a green rim and a "Gear" tag.
    if (loadouts.length === 0) {
      const none = document.createElement('div');
      none.className = 'tal-lo-empty';
      none.textContent = t('game.talents.noBuilds');
      menu.appendChild(none);
    }
    // Rebuild the menu in place. Closing resets rename mode, so the row to rename
    // (or -1 for none) is set between the close and the rebuild.
    const reopen = (renaming = -1): void => {
      this.closeLoadoutMenu(root);
      this.renamingIndex = renaming;
      this.openLoadoutMenu(root, btn, view);
    };
    const squareButton = (
      cls: string,
      icon: 'close' | 'check' | 'pencil' | 'download',
      label: string,
    ) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `${cls} ui-x-btn`;
      button.setAttribute('aria-label', label);
      button.innerHTML = svgIcon(icon);
      return button;
    };
    loadouts.forEach((loadout, index) => {
      const row = document.createElement('div');
      row.className = `tal-lo-row${index === activeIndex ? ' active' : ''}${loadout.gear ? ' gear' : ''}`;
      if (index === this.renamingIndex) {
        row.append(...this.renameRow(loadout.name, index, squareButton, reopen));
        menu.appendChild(row);
        return;
      }
      const pick = item('', {
        cls: 'tal-lo-pick',
        onPick: () => {
          this.closeLoadoutMenu(root);
          this.deps.switchLoadout(index, loadout.bar, loadout.alloc);
          this.refreshFromAuthority();
        },
      });
      const name = document.createElement('span');
      name.className = 'tal-lo-pick-name';
      name.textContent = loadout.name;
      pick.appendChild(name);
      if (loadout.gear) {
        const tag = document.createElement('span');
        tag.className = 'tal-lo-gear-tag';
        tag.textContent = t('hudChrome.talents.gearTag');
        pick.appendChild(tag);
      }
      pick.setAttribute('role', 'menuitemradio');
      pick.setAttribute('aria-checked', String(index === activeIndex));
      this.wireBuildDrag(pick, loadout.name);
      this.deps.attachTooltip(pick, () =>
        buildPresetTooltipHtml(
          loadout,
          cls,
          this.deps.gearWorld(),
          t('hudChrome.talents.menuHint'),
        ),
      );
      // Update: save over this build with what the player has now (talents, bar,
      // and for a build saved with its gear, the gear worn right now), behind a
      // confirm since it discards what the build held.
      const upd = squareButton(
        'tal-lo-ren tal-lo-upd',
        'download',
        `${t('hudChrome.talents.update')}: ${loadout.name}`,
      );
      upd.disabled = !view.valid;
      upd.addEventListener('click', (event) => {
        event.stopPropagation();
        this.closeLoadoutMenu(root);
        this.deps.confirmDialog(
          t('hudChrome.talents.updateTitle', { name: loadout.name }),
          t(loadout.gear ? 'hudChrome.talents.updateBodyGear' : 'hudChrome.talents.updateBody', {
            name: loadout.name,
          }),
          t('hudChrome.talents.update'),
          t('game.talents.cancel'),
          () => saveCurrent(loadout.name, loadout.gear !== undefined),
        );
      });
      const ren = squareButton(
        'tal-lo-ren',
        'pencil',
        `${t('hudChrome.talents.rename')}: ${loadout.name}`,
      );
      ren.addEventListener('click', (event) => {
        event.stopPropagation();
        this.deps.hideTooltip();
        reopen(index);
      });
      const del = squareButton(
        'tal-lo-del',
        'close',
        `${t('game.talents.deleteBuild')}: ${loadout.name}`,
      );
      del.addEventListener('click', (event) => {
        event.stopPropagation();
        this.closeLoadoutMenu(root);
        this.deps.confirmDialog(
          t('game.talents.deleteBuildTitle'),
          t('game.talents.deleteBuildBody', { name: loadout.name }),
          t('game.talents.deleteBuildConfirm'),
          t('game.talents.cancel'),
          () => {
            this.deps.deleteLoadout(index);
            this.refreshFromAuthority();
          },
        );
      });
      row.append(pick, upd, ren, del);
      menu.appendChild(row);
    });

    const sep = document.createElement('div');
    sep.className = 'tal-lo-sep ui-divider';
    menu.appendChild(sep);

    const active = activeIndex >= 0 ? loadouts[activeIndex] : null;
    menu.appendChild(
      item(t('game.talents.saveBuild'), {
        action: 'save',
        disabled: !view.valid,
        onPick: () => {
          this.closeLoadoutMenu(root);
          if (active) saveCurrent(active.name);
          else promptNewBuild();
        },
      }),
    );
    menu.appendChild(
      item(t('game.talents.newBuild'), {
        cls: 'tal-lo-new ui-btn--gold',
        disabled: !view.valid,
        onPick: () => {
          this.closeLoadoutMenu(root);
          promptNewBuild();
        },
      }),
    );
    // The gear arm. Separate entry rather than a modifier on the one above, so
    // "this saves my gear too" is visible before the click rather than after.
    menu.appendChild(
      item(t('hudChrome.talents.newBuildWithGear'), {
        cls: 'tal-lo-new ui-btn--gold',
        disabled: !view.valid,
        onPick: () => {
          this.closeLoadoutMenu(root);
          promptNewBuild(true);
        },
      }),
    );
    menu.appendChild(
      item(t('game.talents.import'), {
        action: 'import',
        onPick: () => {
          this.closeLoadoutMenu(root);
          this.deps.inputDialog({
            title: t('game.talents.import'),
            label: t('game.talents.importPrompt'),
            placeholder: 'eyJ2Ijox...',
            multiline: true,
            okText: t('game.talents.import'),
            onOk: (value) => {
              const result = importBuild(value.trim());
              if (!result.ok || result.cls !== cls) {
                this.deps.showError(t('game.talents.invalidBuild'));
                return;
              }
              this.deps.applyTalents(result.alloc);
              this.refreshFromAuthority();
            },
          });
        },
      }),
    );
    menu.appendChild(
      item(t('game.talents.export'), {
        action: 'export',
        onPick: () => {
          this.closeLoadoutMenu(root);
          this.deps.inputDialog({
            title: t('game.talents.export'),
            label: t('game.talents.exportTitle'),
            value: exportBuild(cls, active?.alloc ?? this.deps.currentAllocation()),
            multiline: true,
            readOnly: true,
            copy: true,
            cancelText: t('game.talents.close'),
          });
        },
      }),
    );
    menu.appendChild(
      item(t('game.talents.clear'), {
        action: 'clear',
        disabled: view.pickedCount === 0,
        onPick: () => {
          this.closeLoadoutMenu(root);
          this.deps.respec();
          this.refreshFromAuthority();
        },
      }),
    );

    btn.parentElement?.appendChild(menu);
    btn.setAttribute('aria-expanded', 'true');
    const field = menu.querySelector<HTMLInputElement>('.tal-lo-rename-input');
    if (field) {
      field.focus();
      field.select();
    } else (menu.querySelector('.tal-lo-item, .tal-lo-pick') as HTMLElement | null)?.focus();
    menu.addEventListener('keydown', (event) => {
      if ((event as KeyboardEvent).key === 'Escape') {
        event.stopPropagation();
        this.closeLoadoutMenu(root);
        btn.focus();
      }
    });
    // Dismiss on any pointer press outside the menu/button (capture phase so a
    // click that also opens something else still closes this menu first).
    this.dismissLoadoutMenu = (event: Event) => {
      const target = event.target as Node;
      if (!menu.contains(target) && !btn.contains(target)) this.closeLoadoutMenu(root);
    };
    document.addEventListener('pointerdown', this.dismissLoadoutMenu, true);
  }

  /** The rename row: the name field, then save (check) and cancel (X). Enter saves
   *  and Escape cancels without closing the menu. A name another build already uses
   *  is refused here with the reason, since the server refuses it silently. */
  private renameRow(
    current: string,
    index: number,
    squareButton: (
      cls: string,
      icon: 'close' | 'check' | 'pencil' | 'download',
      label: string,
    ) => HTMLButtonElement,
    reopen: () => void,
  ): HTMLElement[] {
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'tal-lo-rename-input ui-input';
    input.maxLength = 24;
    input.value = current;
    input.setAttribute('aria-label', t('hudChrome.talents.rename'));
    const save = squareButton('tal-lo-ren', 'check', t('game.talents.save'));
    const cancel = squareButton('tal-lo-del', 'close', t('game.talents.cancel'));
    const commit = (): void => {
      const clean = input.value.trim();
      if (!clean || clean === current) {
        reopen();
        return;
      }
      if (buildNameTaken(this.deps.loadouts(), index, clean)) {
        this.deps.showError(t('hudChrome.talents.nameTaken', { name: clean }));
        input.focus();
        return;
      }
      this.deps.renameLoadout(index, clean);
      this.deps.renameBuildSlots(current, clean);
      reopen();
      this.refreshFromAuthority();
    };
    save.addEventListener('click', (event) => {
      event.stopPropagation();
      commit();
    });
    cancel.addEventListener('click', (event) => {
      event.stopPropagation();
      reopen();
    });
    input.addEventListener('keydown', (event) => {
      event.stopPropagation();
      if (event.key === 'Enter') commit();
      else if (event.key === 'Escape') reopen();
    });
    return [input, save, cancel];
  }

  /** A saved-build row drags onto the action bar the way a spellbook row does. */
  private wireBuildDrag(pick: HTMLButtonElement, name: string): void {
    pick.draggable = true;
    pick.addEventListener('dragstart', (event) => {
      const action = { type: 'build' as const, id: name };
      this.deps.setDragAction(action);
      writeHotbarDragData(event.dataTransfer, action);
      if (event.dataTransfer) event.dataTransfer.effectAllowed = 'copy';
      this.deps.hideTooltip();
    });
    pick.addEventListener('dragend', () => {
      this.deps.setDragAction(null);
      this.deps.clearActionDropTargets();
    });
  }

  /** The hover card for an action-bar build slot naming `name`. */
  buildSlotTooltip(name: string): string {
    const loadout = this.deps.loadouts().find((saved) => saved.name === name);
    if (!loadout) {
      return `<div class="tt-title">${esc(name)}</div><div class="tt-sub">${esc(t('hudChrome.talents.slotGone'))}</div>`;
    }
    return buildPresetTooltipHtml(
      loadout,
      this.deps.playerClass(),
      this.deps.gearWorld(),
      t('hudChrome.talents.slotSwitch'),
    );
  }

  private fitBodyToWindow(root: HTMLElement, body: HTMLElement): void {
    body.style.maxHeight = '';
    body.style.overflowY = '';
    if (document.body.classList.contains('mobile-touch')) return;
    const foot = root.querySelector<HTMLElement>('.tal-foot');
    if (!foot) return;
    const rootMaxHeight = Number.parseFloat(getComputedStyle(root).maxHeight);
    const uiScale = getUiScale();
    const bodyTop = (body.getBoundingClientRect().top - root.getBoundingClientRect().top) / uiScale;
    const footHeight = foot.getBoundingClientRect().height / uiScale;
    const cap = talentBodyMaxHeight(rootMaxHeight, bodyTop, footHeight);
    if (cap !== null && body.scrollHeight > cap) {
      body.style.maxHeight = `${cap}px`;
      body.style.overflowY = 'auto';
    }
  }
}
