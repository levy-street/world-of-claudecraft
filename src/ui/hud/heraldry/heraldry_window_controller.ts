// Heraldry window CONTROLLER: the one window both player heraldries open in.
// The Dawn Battle Standard's banner (right-click your own planted standard,
// src/game/interactions.ts, or its bag menu) and the Rift Feather Glider's
// canopy (the glider's bag menu). Each open names a SPEC (heraldry_specs.ts)
// that owns the design's sections, codec, painters and Apply call, so this
// controller never names either item. Paints a live preview of the draft plus
// one radio group per design field; every option tile is a small canvas
// painted through the SAME painter the 3D world uses, so what the player picks
// is exactly what the world shows. Apply sends the packed design through the
// spec's IWorld call; nothing is sent until then.
//
// The harvest_preference_controller.ts shape: every DOM touch rides
// `deps.root()`; no Escape/Tab listeners of its own (Hud.closeAll and the
// shared FocusManager own those), no repeating driver. A generation counter
// retires stale callbacks, and a world swapped out under an open window
// (reconnect, character change) refuses a stale Apply.
//
// Radio groups follow the house APG pattern: `role="radiogroup"` of
// `role="radio"` buttons with `aria-checked`, ONE roving `tabindex="0"` per
// group, arrows (both axes) plus Home/End through the shared `rovingTarget`
// core. Per the radio pattern, a roving move also SELECTS (updates the draft
// and the preview). Each repaint carries the exact focused control across via
// the shared focus-key seam.

import type { Entity } from '../../../sim/types';
import { markDialogRoot } from '../../dialog_root';
import {
  captureFocusKey,
  FOCUS_KEY_ATTR,
  findFocusKey,
  restoreFirstEnabled,
} from '../../focus_restore';
import { t } from '../../i18n';
import { rovingTarget } from '../../roving_index';
import {
  GLIDER_HERALDRY_SPEC,
  type HeraldryDraft,
  type HeraldryWindowSpec,
  type HeraldryWorld,
  STANDARD_HERALDRY_SPEC,
} from './heraldry_specs';

export interface HeraldryWindowControllerDeps {
  /** The dedicated root this controller owns and fully repaints. */
  root(): HTMLElement;
  world(): HeraldryWorld;
  closeOthers(): void;
  captureFocus(): HTMLElement | null;
  restoreFocus(target: HTMLElement | null): void;
  onVisibilityChange?(): void;
  /** [0,1) source for Randomize (injectable for tests). */
  random?(): number;
}

/** Tile and preview backing-store sizes (CSS sizes live in components.css). */
const TILE_PX = 64;
const PREVIEW_W = 360;
const PREVIEW_H = 480;

export class HeraldryWindowController {
  private openState = false;
  private generation = 0;
  private openedWorld: HeraldryWorld | null = null;
  private spec: HeraldryWindowSpec = STANDARD_HERALDRY_SPEC;
  private draft: HeraldryDraft = STANDARD_HERALDRY_SPEC.defaults();
  private opener: HTMLElement | null = null;

  constructor(private readonly deps: HeraldryWindowControllerDeps) {}

  get isOpen(): boolean {
    return this.openState;
  }

  /** The draft as it stands (tests and the HUD's diagnostics read it). */
  get draftDesign(): Readonly<HeraldryDraft> {
    return this.draft;
  }

  /** Which heraldry the window is editing. */
  get specId(): HeraldryWindowSpec['id'] {
    return this.spec.id;
  }

  /** Open on the design the standard currently wears (an absent or invalid
   *  packed value opens on the default). */
  open(packed: number | undefined): void {
    this.openWith(STANDARD_HERALDRY_SPEC, packed);
  }

  /** Open on the player's glider canopy (same fallback). */
  openGlider(packed: number | undefined): void {
    this.openWith(GLIDER_HERALDRY_SPEC, packed);
  }

  /** Open on the named heraldry as `player` has it saved (the bag menu's
   *  Customize Heraldry and Customize Glider rows). */
  openFor(
    kind: HeraldryWindowSpec['id'],
    player: Pick<Entity, 'standardDesign' | 'gliderDesign'>,
  ): void {
    if (kind === 'glider') this.openGlider(player.gliderDesign);
    else this.open(player.standardDesign);
  }

  private openWith(spec: HeraldryWindowSpec, packed: number | undefined): void {
    const wasOpen = this.openState;
    if (!wasOpen) {
      this.deps.closeOthers();
      this.opener = this.deps.captureFocus();
    }
    this.generation++;
    this.openedWorld = this.deps.world();
    this.spec = spec;
    this.draft = spec.draftFor(packed);
    this.openState = true;
    this.paint();
    this.deps.root().style.display = 'flex';
    this.deps.root().querySelector<HTMLElement>('[role="radio"][tabindex="0"]')?.focus();
    if (!wasOpen) this.deps.onVisibilityChange?.();
  }

  /** The Escape/close path: discards the draft, sends nothing. */
  close(): void {
    if (!this.openState) return;
    this.finishVisit();
  }

  /** Repaint the same visit under the current locale, keeping the draft and
   *  the exact focused control. Self-gated on the open check. */
  relocalize(): void {
    if (!this.openState) return;
    if (this.deps.world() !== this.openedWorld) {
      this.close();
      return;
    }
    this.repaintKeepingFocus();
  }

  private repaintKeepingFocus(): void {
    const root = this.deps.root();
    const focusKey = captureFocusKey(root);
    this.paint();
    if (focusKey !== null) restoreFirstEnabled([findFocusKey(root, focusKey)]);
  }

  private setDraft(next: HeraldryDraft): void {
    this.draft = next;
    this.repaintKeepingFocus();
  }

  private paint(): void {
    const generationAtPaint = this.generation;
    const live = (): boolean => generationAtPaint === this.generation && this.openState;
    const root = this.deps.root();
    const spec = this.spec;
    markDialogRoot(root, { label: t(spec.titleKey) });
    root.dataset.heraldry = spec.id;
    root.textContent = '';

    const wrap = el('div', 'std-heraldry');
    const header = el('div', 'std-heraldry-header ui-win-head');
    const title = el('div', 'std-heraldry-title ui-win-title');
    title.textContent = t(spec.titleKey);
    header.append(title);
    const subtitle = el('div', 'std-heraldry-subtitle');
    subtitle.textContent = t(spec.subtitleKey);

    const body = el('div', 'std-heraldry-body');

    // Preview column: the whole standard or glider, plus Randomize / Reset.
    const previewCol = el('div', 'std-heraldry-preview-col');
    const preview = document.createElement('canvas');
    preview.className = 'std-heraldry-preview';
    preview.width = PREVIEW_W;
    preview.height = PREVIEW_H;
    preview.setAttribute('role', 'img');
    preview.setAttribute('aria-label', t(spec.previewLabelKey));
    const pctx = preview.getContext('2d');
    if (pctx) spec.paintPreview(pctx, this.draft, PREVIEW_W, PREVIEW_H);
    const tools = el('div', 'std-heraldry-tools');
    const randomize = button('btn ui-btn', t('hudChrome.standardHeraldry.randomizeButton'));
    randomize.setAttribute(FOCUS_KEY_ATTR, 'randomize');
    randomize.addEventListener('click', () => {
      if (!live()) return;
      this.setDraft(spec.random(this.deps.random ?? Math.random));
    });
    const reset = button('btn ui-btn', t('hudChrome.standardHeraldry.resetButton'));
    reset.setAttribute(FOCUS_KEY_ATTR, 'reset');
    reset.addEventListener('click', () => {
      if (!live()) return;
      this.setDraft(spec.defaults());
    });
    tools.append(randomize, reset);
    previewCol.append(preview, tools);

    // Option sections.
    const sectionsCol = el('div', 'std-heraldry-sections');
    for (const section of spec.sections(this.draft)) {
      const block = el('div', 'std-heraldry-section');
      const labelId = `std-heraldry-label-${section.field}`;
      const label = el('div', 'std-heraldry-label');
      label.id = labelId;
      label.textContent = t(section.titleKey);
      const group = el('div', 'std-heraldry-options');
      group.setAttribute('role', 'radiogroup');
      group.setAttribute('aria-labelledby', labelId);
      section.options.forEach((option, index) => {
        const checked = index === section.selected;
        const radio = document.createElement('button');
        radio.type = 'button';
        radio.className = 'std-heraldry-option';
        radio.setAttribute('role', 'radio');
        radio.setAttribute('aria-checked', checked ? 'true' : 'false');
        radio.setAttribute('aria-label', t(option.labelKey));
        radio.setAttribute(FOCUS_KEY_ATTR, `opt:${section.field}:${index}`);
        radio.tabIndex = checked ? 0 : -1;
        radio.title = t(option.labelKey);
        const tile = document.createElement('canvas');
        tile.width = TILE_PX;
        tile.height = TILE_PX;
        tile.setAttribute('aria-hidden', 'true');
        const tctx = tile.getContext('2d');
        if (tctx) spec.paintTile(tctx, section.tile, index, this.draft, TILE_PX);
        radio.append(tile);
        radio.addEventListener('click', () => {
          if (!live()) return;
          this.select(section.field, index);
        });
        radio.addEventListener('keydown', (ev) => {
          if (!live()) return;
          const target = rovingTarget(ev.key, index, section.options.length, 'both');
          if (target === null) return;
          ev.preventDefault();
          this.select(section.field, target);
        });
        group.append(radio);
      });
      block.append(label, group);
      sectionsCol.append(block);
    }
    body.append(previewCol, sectionsCol);

    const actions = el('div', 'std-heraldry-actions ui-win-foot');
    const cancel = button('btn ui-btn', t('hudChrome.standardHeraldry.cancelButton'));
    cancel.setAttribute(FOCUS_KEY_ATTR, 'cancel');
    cancel.addEventListener('click', () => {
      if (!live()) return;
      this.finishVisit();
    });
    const apply = button('btn ui-btn ui-btn--red', t('hudChrome.standardHeraldry.applyButton'));
    apply.setAttribute(FOCUS_KEY_ATTR, 'apply');
    apply.addEventListener('click', () => {
      if (!live()) return;
      const world = this.deps.world();
      // A world swap under an open window sends to NEITHER world.
      if (world === this.openedWorld) spec.apply(world, spec.encode(this.draft));
      if (generationAtPaint !== this.generation) return;
      this.finishVisit();
    });
    actions.append(cancel, apply);

    wrap.append(header, subtitle, body, actions);
    root.append(wrap);
  }

  /** Select option `index` of `field`, then land focus on it (the radio
   *  pattern: moving IS selecting). */
  private select(field: string, index: number): void {
    this.draft = { ...this.draft, [field]: index };
    this.paint();
    findFocusKey(this.deps.root(), `opt:${field}:${index}`)?.focus();
  }

  private finishVisit(): void {
    this.openState = false;
    this.generation++;
    this.openedWorld = null;
    const root = this.deps.root();
    root.textContent = '';
    root.style.display = 'none';
    const opener = this.opener;
    this.opener = null;
    this.deps.restoreFocus(opener);
    this.deps.onVisibilityChange?.();
  }
}

function el(tag: 'div', className: string): HTMLDivElement {
  const node = document.createElement(tag);
  node.className = className;
  return node;
}

function button(className: string, text: string): HTMLButtonElement {
  const node = document.createElement('button');
  node.type = 'button';
  node.className = className;
  node.textContent = text;
  return node;
}
