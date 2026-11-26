// Thin DOM painter for the character window (the paperdoll sheet).
//
// The consumer half of the pure-core + thin-painter split: it paints
// #char-window from the structured PaperdollView (char_view.ts) plus the
// HUD-supplied stat / talent / progression fragments, and wires the equip-slot
// unequip / drag / tooltip affordances. It owns no Sim reference and reaches into
// Hud only through its deps.
//
// Two regions stay HUD concerns and are triggered here through callbacks, never
// built in this module: the shared 3D turntable preview (the single WebGL preview
// is borrowed by the skin-event overlay and the player card, so its lifecycle
// stays HUD-owned) and the cosmetic skin picker (its async mech-asset loading +
// preview remounts live with the preview). The pure core stays paperdoll-only; no
// 3D types or RNG cross into it.
//
// Colors live in the extracted stylesheet: item-quality tint comes
// from the shared QUALITY_COLOR map and the empty-slot greys are CSS tokens, so no
// raw hex sits in this painter.

import { audio } from '../game/audio';
import { CRAFT_RING } from '../sim/content/professions';
import { ITEMS } from '../sim/data';
import { type EquipSlot, type ItemDef, type ItemInstancePayload, isMechWearer } from '../sim/types';
import type { IWorld } from '../world_api';
import type { CtxMenuSeam } from './bag_item_action_menu';
import { STAT_PANELS } from './char_stats_view';
import {
  buildCharacterSidebarView,
  buildPaperdollView,
  type CharacterSidebarTab,
  type PaperdollSlot,
} from './char_view';
import { specializationPanelHtml } from './character_progression_view';
import { currencyIconHtml } from './currency_art';
import { DeferredDragRender } from './deferred_drag_render';
import { markDialogRoot } from './dialog_root';
import { classDisplayName, itemDisplayName } from './entity_i18n';
import { draggedCopySlotIndex, dropRequiredLevel, paperdollDropAction } from './equip_drop_core';
import { esc } from './esc';
import { focusedWithin, restoreFirstEnabled } from './focus_restore';
import { gearScore } from './gear_score_view';
import { writeHotbarDragData } from './hud/action_bar/hotbar';
import { isUsableTrinketId } from './hud/action_bar/trinket_slot_core';
import { currenciesTabHtml } from './hud/currencies';
import { archetypeTitleText, craftNameText } from './hud/professions/craft_name_view';
import { gatheringProfessionNameKey } from './hud/professions/gathering_profession_name';
import { buildGatheringProficiencyRows } from './hud/professions/gathering_view';
import { archetypeImageUrl } from './hud/professions/profession_art';
import { reputationTabHtml } from './hud/reputation';
import { formatNumber, type TranslationKey, t, tPlural } from './i18n';
import { iconDataUrl, professionIconUrl, professionImageUrl } from './icons';
import type { ItemDragState } from './item_drag_state';
import { wornTooltipInstance } from './item_instance_tooltip';
import { masterwroughtCapReadout } from './masterwrought_cap_view';
import type { PainterHostPresentation } from './painter_host';
import { playtimeParts, playtimeShape } from './playtime_view';
import {
  hydratePortraits,
  isComposedPortraitKey,
  modularLookFor,
  onPortraitUpdate,
  portraitChipHtml,
} from './portrait_chip';
import { qualityGlowShadow } from './quality_glow';
import { tSim } from './sim_i18n';
import { closeSlotPickerIfOpen, openSlotPicker } from './slot_picker_controller';
import type { StatId } from './stat_tooltip';
import { focusActiveTab, wireTabStrip } from './tab_strip_painter';
import { tabStripHtml, tabStripModel } from './tab_strip_view';
import { svgIcon } from './ui_icons';
import { wornItemCellParts } from './worn_item_cell_view';

// Empty-slot colors as CSS custom properties (the worn cell's own color comes
// from worn_item_cell_view.ts, which carries the unranked-item token): these
// cover the empty-slot label and icon border, so no raw hex lives in this
// painter.
const SLOT_EMPTY_TEXT_COLOR = 'var(--color-slot-empty-text)';
const SLOT_EMPTY_BORDER_COLOR = 'var(--color-slot-empty-border)';

const CHARACTER_SIDEBAR_LABEL_KEYS: Record<CharacterSidebarTab, TranslationKey> = {
  stats: 'hudChrome.charSidebar.character',
  sets: 'hudChrome.charSidebar.sets',
  progression: 'hudChrome.charSidebar.progression',
  skills: 'hudChrome.charSidebar.professions',
  reputation: 'hudChrome.charSidebar.reputation',
  currencies: 'hudChrome.charSidebar.currencies',
};

const charSidebarTabId = (id: CharacterSidebarTab): string => `char-sidebar-tab-${id}`;

// The per-craft display-name table lives in the shared craft_name_view.ts
// pure core (the material_profession_hint_view Used-by line reads it too, and
// a pure core may not import a *_window module). Re-exported here so the
// historical import sites (crafting window, identity card, quest dialog,
// train window, professions window, hud) keep resolving unchanged.
export { archetypeTitleText, craftNameText };

/** Localized text for the hobby craft (issue 1294): a hobby id IS a craft id
 *  on the ring, so this renders the per-craft display name, or the "no hobby
 *  yet" copy before an archetype has ever been chosen.
 *  Exported for the view-model test. */
export function hobbyCraftText(craftId: string | null): string {
  return craftNameText(craftId);
}

/** Localized lifetime played text, RuneScape style: the two coarsest non-zero
 *  units ("12 days, 5 hours" / "5 hours, 42 minutes"), a single unit when the
 *  next one down is zero ("2 days" / "42 minutes"), and a sub-minute floor
 *  line. The parts split lives in the playtime_view pure core; counts run
 *  through formatNumber and the join is a t() template so a locale can
 *  reorder or drop the separator. Exported for the view-model test. */
export function playtimeText(seconds: number): string {
  const { days, hours, minutes } = playtimeParts(seconds);
  const num = (n: number) => formatNumber(n, { maximumFractionDigits: 0 });
  const dayPart = () => tPlural('hudChrome.plurals.playtimeDays', days, { count: num(days) });
  const hourPart = () => tPlural('hudChrome.plurals.playtimeHours', hours, { count: num(hours) });
  const minutePart = () =>
    tPlural('hudChrome.plurals.playtimeMinutes', minutes, { count: num(minutes) });
  switch (playtimeShape(seconds)) {
    case 'daysHours':
      return t('hudChrome.charSheet.playtimeParts', { major: dayPart(), minor: hourPart() });
    case 'days':
      return dayPart();
    case 'hoursMinutes':
      return t('hudChrome.charSheet.playtimeParts', { major: hourPart(), minor: minutePart() });
    case 'hours':
      return hourPart();
    case 'minutes':
      return minutePart();
    case 'lessThanMinute':
      return t('hudChrome.charSheet.playtimeUnderMinute');
  }
}

/**
 * Hud-supplied glue. Composes the shared PainterHostPresentation bag
 * (icon/tooltip) and adds the character-sheet surface: world reads, the localized
 * slot name, the HUD-built stat / talent / progression fragments, the unequip +
 * drag plumbing (the bags drop target reads HUD's drag slot), focus capture for
 * WCAG focus-return, and the two HUD-owned render regions (3D preview + skin
 * picker) invoked by callback.
 */
export interface CharWindowDeps extends Omit<PainterHostPresentation, 'itemTooltip'> {
  /** Tooltip for a copy already worn on this paperdoll. It must not append a
   *  comparison against the same equipped slot. */
  wornItemTooltip(item: ItemDef, instance?: ItemInstancePayload): string;
  root(): HTMLElement;
  world(): IWorld;
  closeOthers(): void;
  hideTooltip(): void;
  captureFocus(): HTMLElement | null;
  restoreFocus(target: HTMLElement | null): void;
  slotName(slot: EquipSlot): string;
  statCellHtml(stat: StatId): string;
  statTooltipHtml(stat: StatId): string;
  progressionHtml(level: number): string;
  /** Remove the equipped piece in `slot` to bags and repaint bags + the sheet. */
  unequip(slot: EquipSlot): void;
  /** Stage a drag-to-unequip: record the slot HUD-side and reveal the bags drop.
   *  `hotbarAction` is set when the worn piece is also placeable on the action
   *  bar (a usable trinket), so the same drag can drop onto a bar slot. */
  beginUnequipDrag(slot: EquipSlot, hotbarAction: { type: 'item'; id: string } | null): void;
  /** End a drag-to-unequip: clear the HUD slot and the bags drop-target hint. */
  endUnequipDrag(): void;
  /** Mount the shared 3D turntable into the model panel (HUD-owned lifecycle). */
  renderPreview(): void;
  /** Paint the cosmetic skin picker into the skin row (HUD-owned cosmetics). */
  renderSkinPicker(): void;
  /** The Sets tab's rail beside the paperdoll (src/ui/hud/sets/sets_panel.ts). */
  setsPanel: { html(): string; wire(root: HTMLElement): void };
  openPlayerCard(): void;
  openPrestige(): void;
  /** Open the Book of Deeds (the active-title line's button). */
  openDeeds(): void;
  /** Open the Cosmetics window (the skin row's manage button). */
  openCosmetics(): void;
  /** Open The Reliquary (the sheet completion line's button). */
  openReliquary(): void;
  /** The shared in-flight bag-item drag (published by the bags grid). The paperdoll
   *  sockets read it during dragover, where the DataTransfer payload is unreadable. */
  dragState: ItemDragState;
  /** Repaint the bags grid after a drop equipped a piece out of it. */
  renderBags(): void;
  /** Refusal toast for a drop the socket will not take. */
  showError(text: string): void;
  /** The shared #ctx-menu seam the slot picker opens on (slot_picker_controller.ts). */
  ctxMenu: CtxMenuSeam;
  isMobileLayout(): boolean;
  /** True when this click is the release of a touch long-press tooltip peek
   *  (the shared Hud TouchPeekGuard), so the slot picker must not open. */
  consumePeek(): boolean;
  /** Whether the player's composed kit has a head piece to hide at all: some
   *  class kits ship no head geometry (a helmless set, see ARMOR_BY_SET), and
   *  the eye must not offer a toggle that can never change anything. */
  helmSlotAvailable(): boolean;
  /** The paperdoll eye toggle's current state: is the composed kit helm hidden? */
  helmHidden(): boolean;
  /** Flip the helmet-visibility preference. HUD-owned side effects (wire
   *  command, stored choice, portrait re-snapshot, sheet repaint). */
  toggleHelm(): void;
  /** The Time Played eye's current state: is the lifetime value revealed?
   *  A per-device display preference (settings.showPlaytime); the total keeps
   *  accruing while concealed. */
  playtimeVisible(): boolean;
  /** Flip the stored Time Played preference and repaint the sheet (HUD-owned:
   *  the settings write and the repaint). */
  togglePlaytimeVisible(): void;
}

const SHARE_GLYPH =
  '<svg class="pc-share-ico" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M18 16.1a3 3 0 0 0-2.3 1.1l-6.7-3.9a3 3 0 0 0 0-2.6l6.7-3.9A3 3 0 1 0 15 4l-6.7 3.9a3 3 0 1 0 0 8.2L15 20a3 3 0 1 0 3-3.9z"/></svg>';

export class CharWindow {
  private openerFocus: HTMLElement | null = null;
  private sidebarTab: CharacterSidebarTab = 'stats';
  // True while a native drag started on one of this window's own equipped-item
  // rows (dragging a piece off the paperdoll to unequip it) is in flight. A
  // browser never fires dragend on a source element that has already left the
  // document, so render()'s innerHTML rebuild (routine here: the 2 Hz staleness
  // latch repaints an open sheet within 500ms of a loot, deed, or mount gain)
  // must defer while one of these rows is the live drag source, or the row is
  // destroyed before its own dragend fires and the shared drag state it feeds
  // gets stuck for the rest of the session (see deferred_drag_render.ts;
  // bags_window.ts hit this hazard first, for bag-item drags).
  private unequipDragActive = false;
  private readonly dragRenderGate = new DeferredDragRender();

  constructor(private readonly deps: CharWindowDeps) {
    this.watchComposedPortrait();
  }

  get isOpen(): boolean {
    return this.deps.root().style.display === 'block';
  }

  toggle(): void {
    if (this.isOpen) {
      this.close();
      return;
    }
    this.openerFocus = this.deps.captureFocus();
    this.deps.closeOthers();
    this.render();
    this.deps.root().style.display = 'block';
  }

  close(): void {
    const el = this.deps.root();
    if (el.style.display !== 'block') return;
    el.style.display = 'none';
    // A slot picker left open would still equip into a sheet nobody can see.
    closeSlotPickerIfOpen(this.deps);
    this.deps.hideTooltip();
    this.deps.restoreFocus(this.openerFocus);
    this.openerFocus = null;
  }

  renderIfOpen(): void {
    if (this.isOpen) this.render();
  }

  /** Open the sheet on `tab` (the talents window's Manage sets entry), or switch
   *  an open sheet to it. */
  openTab(tab: CharacterSidebarTab): void {
    this.sidebarTab = tab;
    if (this.isOpen) this.render();
    else this.toggle();
  }

  /** The title chip carries the player's own COMPOSED face, and that portrait
   *  is captured off the frame that asks for it: a miss paints the class crest,
   *  so the open sheet rebuilds once the real headshot lands. hydratePortraits
   *  cannot upgrade this one in place (a look does not fit in the chip's data
   *  attributes, which is why it is marked composed and skipped there). */
  private watchComposedPortrait(): void {
    onPortraitUpdate((_visualKey, _skin, key) => {
      if (isComposedPortraitKey(key)) this.renderIfOpen();
    });
  }

  render(): void {
    // A native drag's source row dies with the rest of the sheet on an innerHTML
    // rebuild, and a browser never fires dragend on a row that already left the
    // document: the shared unequip-drag state it feeds would then stay stuck on
    // the stale drag for the rest of the session, silently failing every later
    // drop. Defer the rebuild instead of tearing the dragged row out from under
    // it; the row's own dragend flushes it once the drag actually concludes
    // (deferred_drag_render.ts; the same hazard bags_window.ts guards against
    // for bag-item drags).
    if (this.dragRenderGate.shouldDefer(this.unequipDragActive)) return;
    const el = this.deps.root();
    // The 2 Hz staleness latch (Hud.refreshCharSheetIfChanged) makes mid-focus
    // rebuilds ROUTINE: a loot, a deed earn, or a mount gain repaints the open
    // sheet within 500 ms, and the innerHTML wipe below would park a keyboard
    // user's focus on <body> (the FocusManager trap is focus-inside-only, so
    // the next Tab would target the world, not the dialog). Carry it the way
    // the profession sibling on the same band does: the same control by its
    // static data-act identity, else Close, and deliberately no rung in
    // between. Close's accidental Enter SPENDS nothing (it just shuts the
    // sheet, a free reopen), which is what makes it the safe landing; every
    // sheet control that triggers a repaint carries a data-act so the
    // fallback stays the exception.
    const focusedControl = focusedWithin(el);
    const focusedAct = focusedControl?.dataset.act ?? null;
    const focusedTab = focusedControl?.dataset.tab ?? null;
    // A paperdoll slot row is a focus stop too (it opens the slot picker), and its
    // stable identity is the equipment key it already carries.
    const focusedSlot = focusedControl?.dataset.equipSlot ?? null;
    const hadFocus = focusedControl !== null;
    const world = this.deps.world();
    const p = world.player;
    const className = classDisplayName(world.cfg.playerClass);
    const level = formatNumber(p.level, { maximumFractionDigits: 0 });
    // WCAG 2.2 AA: name the focus-trapped root via the character title span.
    markDialogRoot(el, { labelledBy: 'char-title' });
    const archetypeTitle = archetypeTitleText(world.archetypeTitle);
    const archetypeCrestUrl = archetypeImageUrl(world.archetypeTitle);
    const archetypeCrest = archetypeCrestUrl
      ? `<img class="char-archetype-title-crest" src="${esc(archetypeCrestUrl)}" alt="" draggable="false">`
      : '';
    const hobbyCraft = hobbyCraftText(world.hobbyCraft);
    const sidebar = buildCharacterSidebarView(this.sidebarTab);
    this.sidebarTab = sidebar.selected;
    const subtitle =
      world.hobbyCraft === null
        ? t('hudChrome.charSidebar.subtitleNoHobby', {
            level,
            className,
            archetype: archetypeTitle,
          })
        : t('hudChrome.charSidebar.subtitle', {
            level,
            className,
            archetype: archetypeTitle,
            hobby: hobbyCraft,
          });
    let html = `<div class="panel-title char-title-portrait ui-win-head">${portraitChipHtml({ cls: world.cfg.playerClass, skin: p.skin ?? 0, name: p.name, variant: 'sm', catalog: p.skinCatalog, appearance: p.modularAppearance, look: isMechWearer(world.player) ? null : modularLookFor(world.player) })}<span class="char-title-text ui-win-title" id="char-title">${esc(p.name)}<span class="ui-win-sub char-title-sub">${archetypeCrest}${esc(subtitle)}</span></span><span class="char-honor-balance">${currencyIconHtml('honor')}${esc(t('hudChrome.warfare.balance', { amount: formatNumber(world.honor, { maximumFractionDigits: 0 }) }))}</span><button type="button" class="x-btn ui-x-btn" data-close aria-label="${esc(t('hud.options.returnToGame'))}">${svgIcon('close')}</button></div>`;
    const panelLabel = `aria-labelledby="${esc(charSidebarTabId(sidebar.selected))}"`;
    const paperdoll = `<section class="char-equipment-pane"><div class="paperdoll">
        <div class="equip-col" id="equip-col-left"></div>
        <div class="char-model-panel ui-card">
          <div id="char-model-preview" class="char-model-preview" role="img" aria-label="${esc(t('hudChrome.character.modelPreview'))}"></div>
          <div id="char-skin-row" class="skin-row char-skin-row" role="list" aria-label="${esc(t('auth.appearance'))}"></div>
        </div>
        <div class="equip-col equip-col-right" id="equip-col-right"></div>
        <div class="equip-row-weapons" id="equip-row-weapons"></div>
      </div>${this.masterwroughtSlotsHtml(world)}</section>`;
    // The Character tab keeps the paperdoll and adds the stats rail beside it
    // (Offense and Defense, scrolling), with the primary attributes in a row
    // beneath; every other tab takes the whole body. The one tabpanel keeps
    // its id, tab stop and name in both shapes (the WAI-ARIA tabs pattern,
    // axe's scrollable-region-focusable).
    html += '<div class="char-sheet">';
    if (sidebar.selected === 'stats') {
      html += `<div class="char-body char-body--sheet">${paperdoll}<aside id="char-sidebar-panel" class="char-sidebar-panel char-stats-rail" role="tabpanel" tabindex="0" ${panelLabel}>${this.statsRailHtml(world)}</aside></div><div class="char-attr-row stat-panel attrs-tiles">${this.attributeTilesHtml()}</div>`;
    } else if (sidebar.selected === 'sets') {
      // Sets keep the paperdoll in view: a set is what you are wearing.
      html += `<div class="char-body char-body--sheet">${paperdoll}<aside id="char-sidebar-panel" class="char-sidebar-panel char-stats-rail char-sets-rail" role="tabpanel" tabindex="0" ${panelLabel}>${this.deps.setsPanel.html()}</aside></div>`;
    } else {
      html += `<div class="char-body char-body--tab"><div id="char-sidebar-panel" class="char-sidebar-panel char-tab-panel" role="tabpanel" tabindex="0" ${panelLabel}>${this.sidebarHtml(world, sidebar.selected)}</div></div>`;
    }
    html += `<footer class="char-footer">${tabStripHtml(
      tabStripModel({
        ariaLabel: t('hudChrome.charSidebar.label'),
        panelId: 'char-sidebar-panel',
        stripClass: 'char-sidebar-tabs ui-seg',
        tabClass: 'char-sidebar-tab ui-seg-tab',
        selectedClass: 'is-selected',
        tabs: sidebar.tabs.map(({ id }) => ({
          id,
          label: t(CHARACTER_SIDEBAR_LABEL_KEYS[id]),
          buttonId: charSidebarTabId(id),
        })),
        selected: sidebar.selected,
      }),
    )}<div class="pc-share-row"><button type="button" class="btn ui-btn char-cosmetics-btn" data-act="open-cosmetics">${esc(t('hudChrome.cosmetics.title'))}</button><button type="button" class="pc-share-btn ui-btn ui-btn--red" data-act="share-card">${SHARE_GLYPH}<span>${esc(t('playerCard.shareButton'))}</span></button></div></footer></div>`;
    el.innerHTML = html;
    hydratePortraits(el);
    if (sidebar.selected === 'sets') this.deps.setsPanel.wire(el);
    wireTabStrip(el, 'char-sidebar-tab', (id, focusFollow) => {
      this.sidebarTab = buildCharacterSidebarView(id).selected;
      this.render();
      if (focusFollow) focusActiveTab(el, 'char-sidebar-tab', 'is-selected');
    });
    el.querySelector('[data-act="prestige"]')?.addEventListener('click', () =>
      this.deps.openPrestige(),
    );
    el.querySelector('[data-act="open-deeds"]')?.addEventListener('click', () => {
      audio.click();
      this.deps.openDeeds();
    });
    el.querySelector('[data-act="open-cosmetics"]')?.addEventListener('click', () => {
      audio.click();
      this.deps.openCosmetics();
    });
    el.querySelector('[data-act="open-reliquary"]')?.addEventListener('click', () => {
      audio.click();
      this.deps.openReliquary();
    });
    el.querySelector('[data-act="share-card"]')?.addEventListener('click', () => {
      audio.click();
      this.deps.openPlayerCard();
    });
    el.querySelector('[data-act="open-professions"]')?.addEventListener('click', () => {
      audio.click();
      document.getElementById('mm-professions')?.click();
    });
    const playtimeEye = el.querySelector<HTMLElement>('[data-act="toggle-playtime"]');
    if (playtimeEye) {
      this.deps.attachTooltip(playtimeEye, () =>
        esc(
          t(
            this.deps.playtimeVisible()
              ? 'hudChrome.charSheet.hidePlaytimeAria'
              : 'hudChrome.charSheet.showPlaytimeAria',
          ),
        ),
      );
      playtimeEye.addEventListener('click', () => {
        audio.click();
        // The toggle repaints the whole sheet (innerHTML rebuild), so hand
        // focus to the rebuilt eye or a keyboard user lands on <body>.
        this.deps.togglePlaytimeVisible();
        this.deps.restoreFocus(
          this.deps.root().querySelector<HTMLElement>('[data-act="toggle-playtime"]'),
        );
      });
    }
    const view = buildPaperdollView(world.equipment, ITEMS, world.equipmentInstances);
    const leftCol = el.querySelector('#equip-col-left');
    const rightCol = el.querySelector('#equip-col-right');
    const weaponsRow = el.querySelector('#equip-row-weapons');
    for (const cell of view.left) leftCol?.appendChild(this.buildSlotRow(cell));
    for (const cell of view.right) rightCol?.appendChild(this.buildSlotRow(cell));
    for (const cell of view.weapons) weaponsRow?.appendChild(this.buildSlotRow(cell));

    // A character-sheet rebuild mints new socket nodes, including after the
    // inventory-change path has synchronized the old set. Restore the active
    // exact-copy promise on those new nodes for both desktop and touch drags.
    const drag = this.deps.dragState.get();
    if (drag) {
      const named = draggedCopySlotIndex(world.inventory, drag.itemId, drag);
      if (named === null) this.markDropTargets(null);
      else this.markDropTargets(drag.itemId, named);
    }

    // Every stat row on the sheet: the Offense/Defense rail and the attribute
    // row under the paperdoll. Keyed on the cell itself, never on a wrapper: the
    // bottom tab strip restructure renamed the old `.stat-panels` wrapper and
    // silently left every stat without its tooltip (live report).
    for (const cell of el.querySelectorAll<HTMLElement>('.stat-cell[data-stat]')) {
      const stat = cell.dataset.stat as StatId;
      // Resolve the tooltip lazily, on show, so the breakdown reflects the
      // player's current stats at the moment they hover, not at render time.
      this.deps.attachTooltip(cell, () => this.deps.statTooltipHtml(stat));
    }

    this.deps.renderPreview();
    this.deps.renderSkinPicker();
    el.querySelector('[data-close]')?.addEventListener('click', () => this.close());
    if (hadFocus) {
      // Matched by comparison over the repainted controls, not by building an
      // attribute selector out of the captured value (the professions rule:
      // a comparison cannot throw or escape its quotes).
      const sameAct = focusedAct
        ? [...el.querySelectorAll<HTMLElement>('[data-act]')].find(
            (control) => control.dataset.act === focusedAct,
          )
        : undefined;
      const sameTab = focusedTab
        ? [...el.querySelectorAll<HTMLElement>('[data-tab]')].find(
            (control) => control.dataset.tab === focusedTab,
          )
        : undefined;
      const sameSlot = focusedSlot
        ? [...el.querySelectorAll<HTMLElement>('.equip-slot[data-equip-slot]')].find(
            (row) => row.dataset.equipSlot === focusedSlot,
          )
        : undefined;
      restoreFirstEnabled([
        sameAct,
        sameTab,
        sameSlot,
        el.querySelector<HTMLElement>('[data-close]'),
      ]);
    }
  }

  /** Catch up a rebuild render() deferred (see its own comment) because an
   *  equipped-item row was mid-drag. Called from that row's own dragend, after
   *  unequipDragActive has already cleared. */
  private flushDeferredRender(): void {
    this.dragRenderGate.flush(() => this.render());
  }

  private sidebarHtml(world: IWorld, selected: CharacterSidebarTab): string {
    // Playtime lives with the rest of the character's progression readouts
    // (the footer keeps only the share and cosmetics actions).
    if (selected === 'progression')
      return this.deps.progressionHtml(world.player.level) + this.playtimeHtml(world);
    if (selected === 'skills') return this.skillsHtml(world);
    if (selected === 'reputation') return reputationTabHtml(world, Date.now());
    if (selected === 'currencies') return currenciesTabHtml(world);
    return this.statsRailHtml(world);
  }

  /** The titled stat boards (Offense, Defense, then Specialization): the
   *  Character tab's rail. */
  private statsRailHtml(world: IWorld): string {
    return `<div class="char-rail-panels">${this.gearScoreHtml(world)}${STAT_PANELS.filter(
      (panel) => panel.kind !== 'tiles',
    )
      .map((panel) => {
        const cells = panel.stats
          .map((stat) =>
            this.deps
              .statCellHtml(stat)
              .replace('class="stat-cell"', 'class="stat-cell ui-stat-row"'),
          )
          .join('');
        const title = panel.titleKey
          ? `<div class="sp-title">${esc(t(panel.titleKey as TranslationKey))}</div>`
          : '';
        return `<div class="stat-panel ui-card">${title}${cells}</div>`;
      })
      .join('')}${specializationPanelHtml(world)}</div>`;
  }

  /** The Gearscore card at the top of the rail (the average worn item level),
   *  omitted while nothing worn has an item level. */
  private gearScoreHtml(world: IWorld): string {
    const score = gearScore(buildPaperdollView(world.equipment, ITEMS, world.equipmentInstances));
    if (score === null) return '';
    return (
      `<div class="stat-panel ui-card char-gearscore">` +
      `<span class="stat-cell ui-stat-row">${esc(t('hudChrome.charSheet.gearScore'))} ` +
      `<b>${esc(formatNumber(score, { minimumFractionDigits: 1, maximumFractionDigits: 1 }))}</b></span></div>`
    );
  }

  /** The five primary attributes as tiles: the row under the paperdoll. */
  private attributeTilesHtml(): string {
    return STAT_PANELS.filter((panel) => panel.kind === 'tiles')
      .flatMap((panel) => panel.stats)
      .map((stat) =>
        this.deps
          .statCellHtml(stat)
          .replace('class="stat-cell"', 'class="stat-cell ui-stat-row ui-card"'),
      )
      .join('');
  }

  private skillsHtml(world: IWorld): string {
    const crafting = CRAFT_RING.map((craft) => {
      const value = Math.max(0, Math.floor(world.craftingIdentity.craftSkills[craft.id] ?? 0));
      const skill = t('hudChrome.professions.skillValue', {
        skill: formatNumber(value, { maximumFractionDigits: 0 }),
        max: formatNumber(craft.maxSkill, { maximumFractionDigits: 0 }),
      });
      const iconUrl = professionImageUrl(`prof_${craft.id}`);
      const icon = iconUrl
        ? `<img class="char-craft-icon" src="${esc(iconUrl)}" alt="" draggable="false">`
        : '';
      const name = craftNameText(craft.id);
      return `<span class="char-skill-row ui-card${value === 0 ? ' is-empty' : ''}">${icon}<span class="char-skill-copy"><span class="char-skill-name">${esc(name)}</span><b>${esc(skill)}</b><span class="char-skill-rail" role="progressbar" aria-label="${esc(name)}" aria-valuemin="0" aria-valuemax="${craft.maxSkill}" aria-valuenow="${Math.min(value, craft.maxSkill)}" style="--char-skill-pct:${Math.min(100, (value / craft.maxSkill) * 100)}%"><span></span></span></span></span>`;
    }).join('');
    return `<div class="char-skills"><section class="char-skill-group char-skill-group--gathering ui-card"><h3>${esc(t('hudChrome.charSidebar.gathering'))}</h3>${this.gatheringHtml(world)}</section><section class="char-skill-group char-skill-group--crafting ui-card"><h3>${esc(t('hudChrome.charSidebar.crafting'))}</h3><div class="char-skill-list">${crafting}</div></section><button type="button" class="ui-btn ui-btn--gold char-open-professions" data-act="open-professions">${esc(t('hudChrome.charSidebar.openProfessions'))}</button></div>`;
  }

  // The "Gathering" section (issue 1124): one row per gathering profession, showing
  // the viewer's own proficiency points (IWorldProfessions#professionsState).
  // Data comes from the pure gathering_view.ts core; this painter only formats it.
  // The value renders "12 / 100" through the SAME hudChrome.professions.skillValue
  // key the professions window uses, never a bare integer: an unbounded number
  // that ticks up +1 per harvest is what players read as a character level.
  private gatheringHtml(world: IWorld): string {
    const rows = buildGatheringProficiencyRows(world);
    const items = rows
      .map((r) => {
        const key = gatheringProfessionNameKey(r.professionId);
        if (key === undefined) return '';
        // professionIconUrl, not professionImageUrl: a pending-art profession
        // (farming) must paint its procedural composer icon, never an iconless
        // gap beside painted siblings; the professions window resolves the
        // same way. 96 keeps the 48px card icon crisp on 2x displays.
        const iconUrl = professionIconUrl(`gather_${r.professionId}`, 96);
        const icon = `<img class="char-gather-icon" src="${esc(iconUrl)}" alt="" draggable="false">`;
        const skillValue = t('hudChrome.professions.skillValue', {
          skill: formatNumber(r.displayValue, { maximumFractionDigits: 0 }),
          max: formatNumber(r.maxSkill, { maximumFractionDigits: 0 }),
        });
        const percent = Math.min(100, (r.displayValue / r.maxSkill) * 100);
        return `<span class="char-gather-row char-skill-row ui-card${r.displayValue === 0 ? ' is-empty' : ''}">${icon}<span class="char-skill-copy"><span class="char-skill-name">${esc(t(key))}</span><b>${esc(skillValue)}</b><span class="char-skill-rail" role="progressbar" aria-label="${esc(t(key))}" aria-valuemin="0" aria-valuemax="${r.maxSkill}" aria-valuenow="${Math.min(r.displayValue, r.maxSkill)}" style="--char-skill-pct:${percent}%"><span></span></span></span></span>`;
      })
      .join('');
    return `<div class="char-stats cp-stats char-skill-list">${items}</div>`;
  }

  // The lifetime "Time Played" line (the same running total the /playtime
  // chat command reports, IWorldProgressionXp.playtimeSeconds), footing the
  // sheet in the shared inset-card treatment. The eye conceals the VALUE per
  // device (screenshot / stream privacy) without stopping the accrual; state
  // and the settings write are HUD-owned through deps, the helm eye doctrine.
  // The value is a per-render snapshot ON PURPOSE: a cold window may not arm
  // its own repeating driver (tests/hud_perf_budget.test.ts), so an open sheet
  // refreshes on the next repaint (reopen, equip change, locale switch), never
  // on a clock. Do not "fix" staleness with a setInterval here.
  private playtimeHtml(world: IWorld): string {
    const visible = this.deps.playtimeVisible();
    const value = visible
      ? playtimeText(world.playtimeSeconds)
      : t('hudChrome.charSheet.playtimeHidden');
    const eyeLabel = t(
      visible ? 'hudChrome.charSheet.hidePlaytimeAria' : 'hudChrome.charSheet.showPlaytimeAria',
    );
    return `<div class="char-progression char-playtime"><span class="cp-title char-playtime-label">${esc(t('hudChrome.charSheet.playtimeLabel'))}</span><b class="char-playtime-value${visible ? '' : ' char-playtime-value-hidden'}">${esc(value)}</b><button type="button" class="char-playtime-eye ui-x-btn" data-act="toggle-playtime" aria-pressed="${visible ? 'false' : 'true'}" aria-label="${esc(eyeLabel)}">${svgIcon(visible ? 'eye' : 'eye-off')}</button></div>`;
  }

  // The Masterwrought slots readout (phase 14): the character-sheet face of
  // the equip cap (src/sim/equipment_rules.ts MASTERWROUGHT_EQUIP_CAP),
  // rendered as a slim row right under the paperdoll it describes. Shown only
  // once a Masterwrought piece is actually worn: before endgame the cap never
  // binds, and a standing "0 / 2" row would be noise on every sheet. Counts
  // come from the masterwrought_cap_view pure core, the same flag walk the
  // equip refusal runs, so the readout can never disagree with the rule.
  private masterwroughtSlotsHtml(world: IWorld): string {
    const readout = masterwroughtCapReadout(world.equipment, ITEMS);
    if (!readout) return '';
    const num = (n: number) => formatNumber(n, { maximumFractionDigits: 0 });
    const value = t('hudChrome.masterwrought.slotsValue', {
      used: num(readout.used),
      cap: num(readout.cap),
    });
    return `<div class="char-progression char-mw-slots"><span class="cp-title char-mw-slots-label">${esc(t('hudChrome.masterwrought.slotsLabel'))}</span><b class="char-mw-slots-value">${esc(value)}</b></div>`;
  }

  private buildSlotRow(cell: PaperdollSlot): HTMLElement {
    const { slot, item, instance } = cell;
    const row = document.createElement('div');
    row.className = 'equip-slot';
    // Stable id + programmatic focusability so the corner-x rebuild can hand focus
    // back to this slot (the rebuilt row may be empty, with no x to focus).
    row.id = `equip-slot-${slot}`;
    row.tabIndex = -1;
    // The socket's equipment key, read by BOTH drop arms: the HTML5 drop below and
    // the touch hit test (item_drop_hit_test.ts), which has no drop event to read.
    row.dataset.equipSlot = slot;
    this.bindEquipDropTarget(row, slot);
    this.bindSlotPicker(row, slot);
    // The row describes the worn COPY, not just its def (the all-surfaces
    // item-cell rule, one authority: worn_item_cell_view.ts): instance-effective
    // quality colors the line and drives the icon's q-<quality> rim (so a
    // promoted copy's orange glow never sits on a purple def rim), and a
    // promoted copy's player-chosen name replaces the def name. The chosen
    // name is player-authored text, so it is esc'd raw, never through t().
    const parts = item ? wornItemCellParts(item, instance) : null;
    const wornName = parts ? parts.name : null;
    const qColor = parts ? parts.color : SLOT_EMPTY_TEXT_COLOR;
    const icon = item
      ? this.deps.itemIcon(item, parts?.quality)
      : `<img class="item-icon ui-socket ui-socket--bag" style="border-color:${SLOT_EMPTY_BORDER_COLOR}" src="${iconDataUrl('item', 'slot_empty')}" alt="" draggable="false">`;
    // The worn Masterwrought mark (phase 14): a small gold diamond beside the
    // slot name, the paperdoll's per-slot half of the cap readout above it.
    // role=img + a t() aria-label because the diamond is CSS-drawn (no glyph
    // to read); the full cap relationship rides the row tooltip below.
    const mwChip = item?.masterwrought
      ? ` <span class="equip-mw-chip" role="img" aria-label="${esc(t('hudChrome.masterwrought.pieceMark'))}"></span>`
      : '';
    row.innerHTML = `<span class="equip-quality-socket">${icon}${parts?.qualityBadgeLabelled ?? ''}</span>
        <div><div class="slot-name">${esc(this.deps.slotName(slot))}${mwChip}</div><div class="slot-item" style="color:${qColor}">${wornName !== null ? esc(wornName) : esc(t('itemUi.equipment.empty'))}</div></div>`;
    // The helmet-visibility eye (head socket only): a standing wardrobe control,
    // so unlike the corner x it is always visible, and it rides the socket
    // because that is where the player looks for "my helmet". State + side
    // effects are HUD-owned through deps (the wire command, the stored choice,
    // the portrait re-snapshot).
    if (slot === 'helmet' && this.deps.helmSlotAvailable()) {
      const hidden = this.deps.helmHidden();
      const labelKey = hidden
        ? 'hudChrome.paperdoll.showHelmAria'
        : 'hudChrome.paperdoll.hideHelmAria';
      const eye = document.createElement('button');
      eye.type = 'button';
      eye.className = 'equip-helm-eye';
      // data-act is the focus-carry identity: the helm toggle repaints the
      // sheet synchronously, and without it the ladder below would land a
      // repeated press on Close instead of the eye.
      eye.dataset.act = 'toggle-helm';
      eye.innerHTML = svgIcon(hidden ? 'eye-off' : 'eye');
      eye.setAttribute('aria-label', t(labelKey));
      eye.setAttribute('aria-pressed', hidden ? 'true' : 'false');
      this.deps.attachTooltip(eye, () => esc(t(labelKey)));
      eye.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.deps.toggleHelm();
      });
      row.appendChild(eye);
    }
    if (item) {
      // Soft glow in the item's quality color (derived, no getComputedStyle).
      const iconEl = row.querySelector<HTMLImageElement>('.item-icon');
      if (iconEl) {
        iconEl.classList.add('ui-socket', 'ui-socket--bag');
        iconEl.style.boxShadow = qualityGlowShadow(qColor);
      }
      this.deps.attachTooltip(row, () => {
        // Own worn copy's per-copy lines (seal, enchanted marker, maker's mark,
        // the phase 13 unique tag): read from IWorld.equipmentInstances, the
        // owner's FULL worn map on both hosts (offline the live meta, online
        // the einst self mirror), never the self ENTITY mirror, which online
        // is the eqi-trimmed peer projection and drops `perfected` (the phase
        // 13 QA parity finding: the tag vanished on one host only). Projected
        // through wornTooltipInstance so the tooltip renders the worn
        // identity plus the self-only Perfected stamp, never the bond.
        const world = this.deps.world();
        const instance = wornTooltipInstance(world.equipmentInstances?.[slot]);
        // The worn cap-relationship line (phase 14): this piece OCCUPIES one
        // of the Masterwrought slots, with the live in-use count, resolved at
        // hover so it tracks re-equips. Worn here, so the readout is never
        // null; the def tooltip's own Masterwrought line states the budget,
        // this one states this copy's claim on it.
        const readout = item.masterwrought ? masterwroughtCapReadout(world.equipment, ITEMS) : null;
        const mwLine = readout
          ? `<div class="tt-sub" style="color:var(--gold)">${esc(
              t('hudChrome.masterwrought.tooltipWorn', {
                used: formatNumber(readout.used, { maximumFractionDigits: 0 }),
                cap: formatNumber(readout.cap, { maximumFractionDigits: 0 }),
              }),
            )}</div>`
          : '';
        return `${this.deps.wornItemTooltip(item, instance)}${mwLine}<div class="tt-sub">${esc(t('hudChrome.paperdoll.unequipHint'))}</div><div class="tt-sub">${esc(t('hudChrome.paperdoll.pickerHint'))}</div>`;
      });
      // Corner x: a styled glyph control (not an in-game icon), revealed on
      // hover/focus and always shown on touch where right-click is unavailable.
      const unequip = document.createElement('button');
      unequip.type = 'button';
      unequip.className = 'equip-unequip-btn';
      unequip.innerHTML = svgIcon('close');
      // The aria interpolates the same worn-copy name the row shows (a named
      // legendary hears its chosen name), still as a t() VALUE.
      unequip.setAttribute(
        'aria-label',
        t('hudChrome.paperdoll.unequipAria', { item: parts?.ariaName ?? itemDisplayName(item) }),
      );
      unequip.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.doUnequip(slot, true);
      });
      row.appendChild(unequip);
      // Right-click the slot (classic-MMO muscle memory; matches the bags grid).
      row.addEventListener('contextmenu', (ev) => {
        ev.preventDefault();
        this.doUnequip(slot, false);
      });
      // Drag the piece out onto the bags window to unequip it.
      row.draggable = true;
      row.addEventListener('dragstart', (e) => {
        this.unequipDragActive = true;
        // A usable trinket also drags onto the action bar (it is used where it
        // is worn): the bar reads the payload, the bags still take the unequip.
        const hotbarAction = isUsableTrinketId(item.id)
          ? { type: 'item' as const, id: item.id }
          : null;
        this.deps.beginUnequipDrag(slot, hotbarAction);
        if (hotbarAction) writeHotbarDragData(e.dataTransfer, hotbarAction);
        if (e.dataTransfer) e.dataTransfer.effectAllowed = hotbarAction ? 'copyMove' : 'move';
        this.deps.hideTooltip();
      });
      row.addEventListener('dragend', () => {
        this.unequipDragActive = false;
        this.deps.endUnequipDrag();
        this.flushDeferredRender();
      });
    } else {
      // Empty slot: still swallow the native menu so right-click feels consistent.
      row.addEventListener('contextmenu', (ev) => ev.preventDefault());
      this.deps.attachTooltip(
        row,
        () =>
          `<div class="tt-name">${esc(this.deps.slotName(slot))}</div><div class="tt-sub">${esc(t('hudChrome.paperdoll.pickerHint'))}</div>`,
      );
    }
    return row;
  }

  /** Equip a bag stack into the exact socket it was dropped on (both drag arms land
   *  here). The refusals are pre-empted client-side with the sim's OWN wording
   *  (tSim), so no doomed command is sent and the toast reads identically to the
   *  authoritative one the server would emit; the sim re-validates regardless. */
  /** `target` names WHICH bag copy was dragged. Without it the equip command
   *  falls back to the newest matching copy, which is the wrong copy whenever the
   *  player holds a plain duplicate of an enchanted piece. The bags window has the
   *  index (it owns the drag source), so it is threaded through rather than
   *  re-derived here, where the live slot object is no longer in hand. */
  dropOnEquipSlot(itemId: string, slot: EquipSlot, target?: { slotIndex: number }): void {
    const item = ITEMS[itemId];
    if (!item) return;
    const world = this.deps.world();
    switch (
      paperdollDropAction(
        item,
        slot,
        world.cfg.playerClass,
        world.player.level,
        world.talentSpec,
        world.equipment,
        world.equipmentInstances,
        world.inventory,
        target?.slotIndex,
      )
    ) {
      case 'blockedSelection':
        // The sim's early invalid-selection gate answers "You don't have that
        // item." (items.ts equipItem); the mirror pre-empts with the same key.
        this.deps.showError(tSim('error.noItem'));
        return;
      case 'blockedSlot':
        this.deps.showError(tSim('error.wrongEquipSlot'));
        return;
      case 'blockedClass':
        this.deps.showError(tSim('error.cannotEquip'));
        return;
      case 'blockedLevel':
        this.deps.showError(
          tSim('error.equipLevel', {
            level: formatNumber(dropRequiredLevel(item), { maximumFractionDigits: 0 }),
          }),
        );
        return;
      case 'blockedUnique':
        this.deps.showError(tSim('error.uniqueEquipped'));
        return;
      case 'blockedMasterwroughtCap':
        this.deps.showError(tSim('error.masterwroughtCap'));
        return;
      case 'blockedMasterwroughtLegendary':
        this.deps.showError(tSim('error.masterwroughtLegendary'));
        return;
      case 'equip':
        world.equipItemToSlot(itemId, slot, target);
        audio.click();
        this.deps.hideTooltip();
        this.deps.renderBags();
        this.renderIfOpen();
    }
  }

  /** Light up every socket that would ACCEPT the stack in flight (null clears them).
   *  Only the accepting sockets light: the feedback is the same pure decision the
   *  drop itself runs, so a lit socket always takes the piece. `slotIndex` names
   *  the drag source's bag cell (the copy the drop would consume), threaded so
   *  the lit set matches the drop verdict for a named copy too. */
  markDropTargets(itemId: string | null, slotIndex?: number): void {
    const el = this.deps.root();
    const world = this.deps.world();
    const item = itemId ? ITEMS[itemId] : undefined;
    for (const row of el.querySelectorAll<HTMLElement>('.equip-slot[data-equip-slot]')) {
      const slot = row.dataset.equipSlot as EquipSlot | undefined;
      const accepts =
        !!item &&
        !!slot &&
        paperdollDropAction(
          item,
          slot,
          world.cfg.playerClass,
          world.player.level,
          world.talentSpec,
          world.equipment,
          world.equipmentInstances,
          world.inventory,
          slotIndex,
        ) === 'equip';
      row.classList.toggle('drop-target', accepts);
    }
  }

  // A paperdoll socket as a drop target for a bag stack: dragover accepts only what
  // the socket would really take (so the cursor never promises an equip the drop
  // then refuses), and the drop routes into the one shared dropOnEquipSlot.
  private bindEquipDropTarget(row: HTMLElement, slot: EquipSlot): void {
    row.addEventListener('dragover', (e) => {
      const drag = this.deps.dragState.get();
      if (!drag) return;
      const item = ITEMS[drag.itemId];
      const world = this.deps.world();
      // Re-resolve the dragged COPY every dragover, not once at pick-up: the
      // bags can shift mid-drag, after which the pick-up index either names
      // nothing (the socket stays lit from dragstart while the drop is silently
      // refused: the light-then-refuse) or names a different copy of the same id
      // (worse, since that drop succeeds on the wrong piece).
      const named = draggedCopySlotIndex(world.inventory, drag.itemId, drag);
      if (!item || named === null) {
        this.markDropTargets(null);
        return;
      }
      if (
        paperdollDropAction(
          item,
          slot,
          world.cfg.playerClass,
          world.player.level,
          world.talentSpec,
          world.equipment,
          world.equipmentInstances,
          world.inventory,
          named,
        ) !== 'equip'
      )
        return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    });
    row.addEventListener('drop', (e) => {
      const drag = this.deps.dragState.get();
      if (!drag) return;
      e.preventDefault();
      this.deps.dragState.end();
      this.markDropTargets(null);
      // The desktop drop carries the drag's bag copy the same way the touch path
      // does; without it the most ordinary equip gesture fell back to the guess.
      // Resolved by PIN against the live bags (see the dragover above), so an
      // untouched drag lands on its own cell and a shifted one follows its copy;
      // null means the copy left the bags, which refuses with the sim's own
      // wording rather than letting the id-only walk take an id-mate.
      const named = draggedCopySlotIndex(this.deps.world().inventory, drag.itemId, drag);
      if (named === null) {
        this.deps.showError(tSim('error.noItem'));
        return;
      }
      this.dropOnEquipSlot(
        drag.itemId,
        slot,
        named === undefined ? undefined : { slotIndex: named },
      );
    });
  }

  // Click (or Enter / Space) a paperdoll slot to list the bag copies it would
  // take, best first (slot_picker_controller.ts). The row's own buttons (the
  // corner x, the helm eye) stop propagation, and a drag never fires a click, so
  // this only answers a plain press on the slot itself. The row is not given a
  // button role: it holds those buttons, and a button may not nest controls.
  private bindSlotPicker(row: HTMLElement, slot: EquipSlot): void {
    row.tabIndex = 0;
    row.addEventListener('click', (ev) => {
      // The release of a touch long-press tooltip peek is not a press (the bags'
      // TouchPeekGuard rule): it must not also open the picker over the tooltip.
      if (this.deps.consumePeek()) return;
      this.openSlotPicker(slot, row, ev);
    });
    row.addEventListener('keydown', (ev) => {
      if (ev.target !== row || (ev.key !== 'Enter' && ev.key !== ' ')) return;
      ev.preventDefault();
      this.openSlotPicker(slot, row, null);
    });
  }

  /** Open the picker for one paperdoll slot. Public so a test can drive it. A
   *  keyboard pick hands focus back to the slot after the equip rebuilds the
   *  sheet, the corner-x unequip's rule (doUnequip). */
  openSlotPicker(slot: EquipSlot, anchor: HTMLElement, ev: MouseEvent | null): void {
    openSlotPicker(this.deps, slot, anchor, ev, (itemId, equipSlot, copy) => {
      this.dropOnEquipSlot(itemId, equipSlot, copy);
      if (ev) return;
      const rebuilt = document.getElementById(`equip-slot-${slot}`);
      this.deps.restoreFocus(rebuilt instanceof HTMLElement ? rebuilt : null);
    });
  }

  // `keepFocus` hands focus back to the now-empty slot row after the unequip
  // rebuilds the paperdoll (the innerHTML rebuild otherwise drops focus to
  // <body>); the keyboard/touch x path needs this, right-click and drag do not.
  private doUnequip(slot: EquipSlot, keepFocus: boolean): void {
    this.deps.unequip(slot);
    if (keepFocus) {
      const rebuilt = document.getElementById(`equip-slot-${slot}`);
      this.deps.restoreFocus(rebuilt instanceof HTMLElement ? rebuilt : null);
    }
  }
}
