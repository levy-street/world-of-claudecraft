// The WOC face builder's painter: a left category menu, the open category's
// options in a panel beside it, and a Randomize / Reset / Share footer. Every
// decision (which options a head type offers, what a pick writes, reset and
// randomize, the slider specs and readouts, which camera focus a category
// wants, what a face code says and what importing one does) lives in the pure
// core, woc_head_builder_model.ts; this file only draws that model and
// forwards input back into it.
//
// Share is the footer's gold button, not a menu tab, so every layout shows it
// (the phone's tab strip scrolls; the docked menu has no room for an eleventh
// tab): a toggle that swaps the Share page in for the tab panel, the face as a
// code with Copy and Import under it, and back to the category the player was
// in. The page is its own region, named by its title, beside the tab panel;
// while it is up no tab reads as selected and the tablist keeps its Tab stop
// on the category the page returns to.
//
// Keyboard model: the category menu is a vertical tablist and every option
// list or swatch grid is a radio group, both with ONE Tab stop that the arrow
// keys (and Home/End) rove, the WAI-ARIA tabs and radio-group patterns
// (rovingTarget, src/ui/roving_index.ts). Moving through a radio group checks as it goes,
// so arrowing through hairstyles previews each on the turntable. A pick
// repaints the panel; the focused control's identity rides the rebuild
// through the shared focus_restore.ts seam (data-focus-key), never a
// hand-rolled activeElement read.
//
// It returns the same AppearanceCustomizer shape mountAppearanceCustomizer
// does, so character creation and the char-select Redesign editor swap one
// mount call for the other on a WOC body and keep their onChange wiring.

import { type ModularAppearance, normalizeAppearance } from '../render/characters/modular';
import type { AppearanceCustomizer } from './appearance_customizer';
import { captureFocusKey, findFocusKey, restoreFirstEnabled } from './focus_restore';
import type { TranslationKey } from './i18n';
import { t } from './i18n';
import { rovingTarget } from './roving_index';
import {
  browsMatchHair,
  builderCategoriesFor,
  categoryLabelKey,
  categorySections,
  FACE_CODE_ERROR_KEYS,
  faceCode,
  focusForCategory,
  hexToHsl,
  hslToCss,
  INITIAL_MENU,
  importedStatusKey,
  importFaceCode,
  matchBrowsToHair,
  openCategory,
  pickOption,
  randomizeFace,
  readFace,
  resetFace,
  rovingTabStop,
  setColor,
  setSlider,
  sliderFill,
  sliderReadout,
  stepCategory,
  targetColor,
  WOC_BUILDER_CATEGORIES,
  type WocBuilderCategory,
  type WocBuilderFocus,
  type WocBuilderMenuState,
  type WocBuilderPage,
  type WocBuilderSection,
  type WocFaceAppearance,
  type WocShareSection,
  type WocSliderSection,
} from './woc_head_builder_model';

export interface WocHeadBuilderOptions {
  value?: Partial<ModularAppearance> | null;
  onChange(next: ModularAppearance): void;
  /** The camera focus the open category wants ('face' for every face
   *  category, 'body' for the body pick and on teardown). */
  onFocus?(focus: WocBuilderFocus): void;
  /** A category just opened (the mount prefetches the head files it browses). */
  onOpen?(cat: WocBuilderCategory): void;
}

export interface WocHeadBuilder extends AppearanceCustomizer {
  /** The camera focus the open category wants right now. */
  readonly focus: WocBuilderFocus;
}

/** One painted radio: its button and what checking it does. */
interface Radio {
  readonly btn: HTMLButtonElement;
  readonly checked: boolean;
  readonly pick: () => void;
}

let mountSeq = 0;

const tk = (key: string): string => t(key as TranslationKey);

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

/** Merge the builder's face state back into the full stored look. The
 *  normalizer's view wins where it knows a field; a field it does not know
 *  (yet) rides through from the builder rather than being dropped. */
function mergeFace(
  full: Partial<ModularAppearance> | null | undefined,
  face: WocFaceAppearance,
): ModularAppearance {
  const merged = { ...(full ?? {}), ...face } as Partial<ModularAppearance>;
  return { ...merged, ...normalizeAppearance(merged) } as ModularAppearance;
}

/** The focus-key group a key belongs to: everything before its first ':'
 *  (`hair:mohawk` is in `hair`, `slider:chinWidth` in `slider`). */
const keyGroup = (key: string): string => key.slice(0, Math.max(0, key.indexOf(':')));

/** A roving key only when unmodified: Alt+Arrow is history navigation and
 *  Ctrl/Cmd+Home/End belong to the page, never a move through the menu. */
const plainKey = (ev: KeyboardEvent): boolean => !ev.altKey && !ev.ctrlKey && !ev.metaKey;

/** The width the creator's CSS turns the category menu from a vertical column
 *  into a horizontal tab strip at (shell.css, the builder's narrow block). */
const NARROW_LAYOUT_QUERY = '(max-width: 860px)';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** The footer Share button's glyph: three linked nodes, tinted by the button's
 *  own colour. Decorative: the word beside it names the button. */
function shareGlyph(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.classList.add('whb-foot-glyph');
  const links = document.createElementNS(SVG_NS, 'path');
  links.setAttribute('d', 'M4.6 7.1 11.2 3.9M4.6 8.9l6.6 3.2');
  links.setAttribute('fill', 'none');
  links.setAttribute('stroke', 'currentColor');
  links.setAttribute('stroke-width', '1.5');
  svg.appendChild(links);
  for (const [cx, cy] of [
    [3.6, 8],
    [12.2, 3.4],
    [12.2, 12.6],
  ]) {
    const node = document.createElementNS(SVG_NS, 'circle');
    node.setAttribute('cx', String(cx));
    node.setAttribute('cy', String(cy));
    node.setAttribute('r', '2.1');
    node.setAttribute('fill', 'currentColor');
    svg.appendChild(node);
  }
  return svg;
}

export function mountWocHeadBuilder(
  host: HTMLElement,
  opts: WocHeadBuilderOptions,
): WocHeadBuilder {
  const uid = `whb${++mountSeq}`;
  let value = mergeFace(opts.value, readFace(opts.value as Partial<WocFaceAppearance>));
  let menu: WocBuilderMenuState = INITIAL_MENU;
  const cleanups: (() => void)[] = [];
  const on = <K extends keyof HTMLElementEventMap>(
    node: HTMLElement,
    type: K,
    fn: (ev: HTMLElementEventMap[K]) => void,
  ): void => {
    node.addEventListener(type, fn as EventListener);
    cleanups.push(() => node.removeEventListener(type, fn as EventListener));
  };
  const face = (): WocFaceAppearance => readFace(value as Partial<WocFaceAppearance>);
  /** Set by destroy(): a native colour picker left open can still fire input
   *  events into a torn-down builder, and those must reach nobody. */
  let destroyed = false;
  /** Each painted radio group's Tab stop, keyed by its focus-key group, the
   *  degrade rung when a rebuild drops the exact control that had focus.
   *  Collected as the nodes are minted, cleared at the top of each paint. */
  const tabStops = new Map<string, HTMLButtonElement>();
  /** The Share page's code box and the code it was painted with, while that
   *  page is up: set() repaints the panel under the player, and a code half
   *  pasted into the box must survive that. Cleared at the top of each paint. */
  let shareBox: { readonly code: HTMLTextAreaElement; readonly painted: string } | null = null;
  /** The category the Share page goes back to, whose tab keeps the tablist's
   *  Tab stop while the page is up (the open category otherwise). */
  let lastCategory: WocBuilderCategory = menu.open === 'share' ? 'bodyType' : menu.open;

  host.textContent = '';
  host.classList.add('whb');

  const shell = el('div', 'whb-shell');
  const nav = el('div', 'whb-menu');
  nav.setAttribute('role', 'tablist');
  nav.setAttribute('aria-label', t('auth.appearance'));
  // the menu is a column on the docked layout and a strip on the narrow one,
  // so the orientation assistive tech announces follows the layout
  const narrow = typeof matchMedia === 'function' ? matchMedia(NARROW_LAYOUT_QUERY) : null;
  const syncOrientation = () =>
    nav.setAttribute('aria-orientation', narrow?.matches ? 'horizontal' : 'vertical');
  syncOrientation();
  if (narrow) {
    narrow.addEventListener('change', syncOrientation);
    cleanups.push(() => narrow.removeEventListener('change', syncOrientation));
  }
  const navTitle = el('div', 'whb-title', t('auth.appearance'));
  const panel = el('div', 'whb-panel');
  panel.id = `${uid}-panel`;
  panel.setAttribute('role', 'tabpanel');
  const panelTitle = el('div', 'whb-panel-title');
  const panelBody = el('div', 'whb-panel-body');
  panel.append(panelTitle, panelBody);
  // The Share page is its own region beside the tab panel (never a role flip on
  // one node): the two swap with `hidden`, in the same grid cell.
  const sharePanel = el('div', 'whb-panel whb-share-panel');
  sharePanel.id = `${uid}-share`;
  sharePanel.setAttribute('role', 'region');
  const shareTitle = el('div', 'whb-panel-title', tk(categoryLabelKey('share')));
  shareTitle.id = `${uid}-share-title`;
  sharePanel.setAttribute('aria-labelledby', shareTitle.id);
  const shareBody = el('div', 'whb-panel-body');
  sharePanel.append(shareTitle, shareBody);
  sharePanel.hidden = true;
  const menuWrap = el('div', 'whb-menu-wrap');
  menuWrap.append(navTitle, nav);
  shell.append(menuWrap, panel, sharePanel);

  const foot = el('div', 'whb-foot');
  const randomBtn = el('button', 'whb-foot-btn', t('auth.randomizeShort'));
  randomBtn.type = 'button';
  randomBtn.setAttribute('aria-label', t('auth.randomize'));
  randomBtn.title = t('auth.randomize');
  const resetBtn = el('button', 'whb-foot-btn', t('auth.wocBuilder.resetDefault'));
  resetBtn.type = 'button';
  // the way in to the Share page, and back out: a toggle (aria-pressed) that
  // swaps the Share region in for the tab panel beside the menu
  const shareBtn = el('button', 'whb-foot-btn whb-foot-share');
  shareBtn.type = 'button';
  shareBtn.setAttribute('aria-controls', sharePanel.id);
  shareBtn.setAttribute('aria-pressed', 'false');
  shareBtn.append(shareGlyph(), el('span', 'whb-foot-label', t('auth.shareTab')));
  foot.append(randomBtn, resetBtn, shareBtn);
  host.append(shell, foot);

  const catButtons = new Map<WocBuilderCategory, HTMLButtonElement>();
  for (const cat of WOC_BUILDER_CATEGORIES) {
    const btn = el('button', 'whb-cat');
    btn.type = 'button';
    btn.id = `${uid}-cat-${cat}`;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-controls', panel.id);
    btn.dataset.cat = cat;
    btn.append(el('span', 'whb-cat-label', tk(categoryLabelKey(cat))));
    on(btn, 'click', () => open(cat));
    on(btn, 'keydown', (ev) => {
      const next = plainKey(ev) ? stepCategory(cat, ev.key, builderCategoriesFor(face())) : null;
      if (!next) return;
      ev.preventDefault();
      open(next, true);
    });
    catButtons.set(cat, btn);
    nav.appendChild(btn);
  }

  const emit = () => opts.onChange(value);
  const apply = (next: WocFaceAppearance, repaint = true) => {
    if (destroyed) return;
    const raceBefore = face().race;
    value = mergeFace(value, next);
    // another race is another menu
    if (face().race !== raceBefore) paintMenu();
    if (repaint) paintPanel(true);
    emit();
  };

  function open(page: WocBuilderPage, focusTab = false): void {
    const was = menu.open;
    menu = openCategory(menu, page);
    if (page !== 'share') lastCategory = page;
    paintMenu();
    paintPanel(false);
    if (focusTab && page !== 'share') catButtons.get(page)?.focus();
    // the Share page browses no head files, so it prefetches nothing
    if (was !== page && page !== 'share') opts.onOpen?.(page);
    if (was !== page || focusTab) opts.onFocus?.(focusForCategory(page));
    const shown = page === 'share' ? shareBody : panelBody;
    if (typeof shown.scrollTo === 'function') shown.scrollTo({ top: 0 });
  }

  function paintMenu(): void {
    // a race with a face of its own shows every page but the brow colour (its brows are
    // painted on its sculpt): that tab is hidden, and a page left open on it goes back to
    // the body
    const shown = builderCategoriesFor(face());
    if (menu.open !== 'share' && !shown.includes(menu.open)) {
      menu = openCategory(menu, 'bodyType');
      lastCategory = 'bodyType';
    }
    if (!shown.includes(lastCategory)) lastCategory = 'bodyType';
    const sharing = menu.open === 'share';
    for (const [cat, btn] of catButtons) {
      btn.hidden = !shown.includes(cat);
      const sel = cat === menu.open;
      btn.classList.toggle('sel', sel);
      btn.setAttribute('aria-selected', sel ? 'true' : 'false');
      btn.tabIndex = cat === lastCategory ? 0 : -1;
      if (sel) panel.setAttribute('aria-labelledby', btn.id);
    }
    // While the Share region is up no tab is selected and the footer button
    // reads as pressed.
    shareBtn.classList.toggle('sel', sharing);
    shareBtn.setAttribute('aria-pressed', sharing ? 'true' : 'false');
  }

  /** Redraw the open page: a category's options in the tab panel, or the Share
   *  page in its region (the other one emptied and hidden). `keepFocus` hands
   *  focus back to the control that had it (a pick redraws the panel it
   *  happened in), degrading to its group's Tab stop when the rebuild no longer
   *  carries it. */
  function paintPanel(keepFocus: boolean): void {
    if (destroyed) return;
    const sharing = menu.open === 'share';
    const body = sharing ? shareBody : panelBody;
    const focusKey = keepFocus ? captureFocusKey(body) : null;
    tabStops.clear();
    shareBox = null;
    panel.hidden = sharing;
    sharePanel.hidden = !sharing;
    if (!sharing) panelTitle.textContent = tk(categoryLabelKey(menu.open));
    panelBody.textContent = '';
    shareBody.textContent = '';
    const f = face();
    for (const section of categorySections(menu.open, f)) {
      body.appendChild(paintSection(section, f));
    }
    if (focusKey) {
      restoreFirstEnabled([findFocusKey(body, focusKey), tabStops.get(keyGroup(focusKey))]);
    }
  }

  /** Wire one painted radio group: a single Tab stop (the checked radio, else
   *  the first) and the arrow keys moving focus AND the check through it. */
  function wireRadios(group: string, radios: readonly Radio[]): void {
    const stop = rovingTabStop(radios.map((r) => r.checked));
    radios.forEach((r, i) => {
      r.btn.setAttribute('role', 'radio');
      r.btn.setAttribute('aria-checked', r.checked ? 'true' : 'false');
      r.btn.tabIndex = i === stop ? 0 : -1;
      r.btn.addEventListener('click', r.pick);
      r.btn.addEventListener('keydown', (ev) => {
        const next = plainKey(ev) ? rovingTarget(ev.key, i, radios.length, 'both') : null;
        if (next === null) return;
        ev.preventDefault();
        // focus first, so the repaint the pick causes carries the NEW radio
        radios[next].btn.focus();
        radios[next].pick();
      });
    });
    const stopBtn = radios[stop]?.btn;
    if (stopBtn) tabStops.set(group, stopBtn);
  }

  function paintSection(s: WocBuilderSection, f: WocFaceAppearance): HTMLElement {
    const wrap = el('div', `whb-section whb-section-${s.kind}`);
    if (s.kind === 'share') return paintShare(wrap, s);
    if (s.kind === 'options') {
      if (s.labelKey) wrap.appendChild(el('div', 'whb-section-label', tk(s.labelKey)));
      const list = el(
        'div',
        s.target === 'bodyType'
          ? 'whb-opts whb-opts-body'
          : s.target === 'race'
            ? 'whb-opts whb-opts-race'
            : 'whb-opts',
      );
      list.setAttribute('role', 'radiogroup');
      list.setAttribute('aria-label', tk(s.labelKey ?? categoryLabelKey(menu.open)));
      const radios: Radio[] = s.options.map((o) => {
        const b = el('button', o.selected ? 'whb-opt sel' : 'whb-opt');
        b.type = 'button';
        b.dataset.focusKey = `${s.target}:${o.id}`;
        if (o.glyphKey) {
          // decorative: the label beside it already names the body type
          const glyph = el('span', 'whb-opt-glyph', tk(o.glyphKey));
          glyph.setAttribute('aria-hidden', 'true');
          b.appendChild(glyph);
        }
        b.appendChild(el('span', 'whb-opt-label', tk(o.labelKey)));
        list.appendChild(b);
        return {
          btn: b,
          checked: o.selected,
          // re-picking the checked option changes nothing, so it emits nothing
          pick: () => {
            if (!o.selected) apply(pickOption(face(), s.target, o.id));
          },
        };
      });
      wireRadios(s.target, radios);
      wrap.appendChild(list);
      return wrap;
    }
    if (s.kind === 'swatches') {
      // One radio group per colour: the Match Hair chip (brows) and the
      // swatches. The custom control is a colour input, not a radio, so it
      // sits after the group and lights when no radio is checked. Colour keys
      // carry their own prefix: the hairstyle list is `hair:` too.
      const keys = `color-${s.target}`;
      const group = el('div', 'whb-swatch-group');
      group.setAttribute('role', 'radiogroup');
      group.setAttribute('aria-label', tk(categoryLabelKey(menu.open)));
      const radios: Radio[] = [];
      if (s.matchHair !== undefined) {
        const m = el('button', s.matchHair ? 'whb-match sel' : 'whb-match');
        m.type = 'button';
        m.dataset.focusKey = `${keys}:match`;
        const dot = el('span', 'whb-match-dot');
        dot.style.setProperty('--whb-sw', hslToCss(f.hairHue, f.hairSat, f.hairLight));
        m.append(dot, el('span', 'whb-opt-label', t('auth.wocBuilder.matchHair')));
        group.appendChild(m);
        radios.push({
          btn: m,
          checked: s.matchHair,
          pick: () => {
            const cur = face();
            if (!browsMatchHair(cur)) apply(matchBrowsToHair(cur));
          },
        });
      }
      // per-target class: the skin run is long enough to want its own grid
      const grid = el('div', `whb-swatches whb-swatches-${s.target}`);
      for (const w of s.swatches) {
        const b = el('button', w.selected ? 'whb-sw sel' : 'whb-sw');
        b.type = 'button';
        b.setAttribute('aria-label', tk(w.labelKey));
        b.title = tk(w.labelKey);
        b.dataset.focusKey = `${keys}:${w.id}`;
        b.style.setProperty('--whb-sw', hslToCss(w.hue, w.sat, w.light));
        grid.appendChild(b);
        radios.push({
          btn: b,
          checked: w.selected,
          // always applied: a live custom drag leaves the painted check stale
          pick: () => {
            const next = setColor(face(), s.target, w.hue, w.sat, w.light);
            // the brows' swatch equal to the hair colour IS Match Hair, so the
            // check (and the focus, across the repaint) lands on that chip
            if (s.matchHair !== undefined && browsMatchHair(next)) radios[0]?.btn.focus();
            apply(next);
          },
        });
      }
      group.appendChild(grid);
      wireRadios(keys, radios);
      wrap.appendChild(group);

      const cur = targetColor(f, s.target);
      const row = el('label', s.custom ? 'whb-custom sel' : 'whb-custom');
      const input = el('input', 'whb-custom-input');
      input.type = 'color';
      input.value = hslToCss(cur.hue, cur.sat, cur.light);
      input.dataset.focusKey = `${keys}:custom`;
      input.setAttribute('aria-label', tk(s.customLabelKey));
      row.append(input, el('span', 'whb-opt-label', t('auth.customColor')));
      input.addEventListener('input', () => {
        const hsl = hexToHsl(input.value);
        if (!hsl) return;
        // live preview without redrawing the panel under the open picker
        apply(setColor(face(), s.target, hsl.hue, hsl.sat, hsl.light), false);
      });
      input.addEventListener('change', () => paintPanel(true));
      wrap.appendChild(row);
      return wrap;
    }
    return paintSlider(wrap, s);
  }

  function paintSlider(wrap: HTMLElement, s: WocSliderSection): HTMLElement {
    const id = `${uid}-sl-${s.target}`;
    const head = el('div', 'whb-slider-head');
    const label = el('label', 'whb-section-label', tk(s.labelKey));
    label.htmlFor = id;
    const readout = el('span', 'whb-slider-value');
    readout.setAttribute('aria-hidden', 'true');
    head.append(label, readout);
    const input = el('input', 'whb-slider');
    input.type = 'range';
    input.id = id;
    input.min = String(s.min);
    input.max = String(s.max);
    input.step = String(s.step);
    input.value = String(s.value);
    input.dataset.focusKey = `slider:${s.target}`;
    const show = (v: number) => {
      const text = sliderReadout(s.readout, v);
      readout.textContent = text;
      // a screen reader hears the same readout, not the raw 0.65
      input.setAttribute('aria-valuetext', text);
      input.style.setProperty('--whb-fill', `${sliderFill(s, v)}%`);
    };
    show(s.value);
    input.addEventListener('input', () => {
      const v = Number(input.value);
      show(v);
      apply(setSlider(face(), s.target, v), false);
    });
    input.addEventListener('dblclick', () => {
      input.value = String(s.def);
      input.dispatchEvent(new Event('input'));
    });
    wrap.append(head, input);
    if (s.ticks) {
      // the scale under the track (the readout above already speaks the value)
      const scale = el('div', 'whb-slider-scale');
      scale.setAttribute('aria-hidden', 'true');
      for (const tick of s.ticks)
        scale.append(el('span', 'whb-slider-tick', sliderReadout(s.readout, tick)));
      wrap.append(scale);
    }
    return wrap;
  }

  /** The Share page: the face as a code in a box that is also where a code is
   *  pasted, Copy and Import under it, and a status line. Import writes the
   *  face WITHOUT repainting (the status it sets has to stay up) and puts the
   *  canonical code of what it loaded back in the box. */
  function paintShare(wrap: HTMLElement, s: WocShareSection): HTMLElement {
    const hint = el('p', 'whb-share-hint', t('auth.designCodeHint'));
    hint.id = `${uid}-share-hint`;
    const code = el('textarea', 'whb-share-code');
    // most of a face code at a glance on a desktop (the narrow layout caps the
    // box's height in shell.css, so a phone keeps the buttons in view)
    code.rows = 8;
    code.spellcheck = false;
    code.setAttribute('autocomplete', 'off');
    code.setAttribute('autocapitalize', 'off');
    code.setAttribute('aria-label', t('auth.designCode'));
    // the visible instruction doubles as the box's description
    code.setAttribute('aria-describedby', hint.id);
    code.dataset.focusKey = 'share:code';
    code.value = s.code;
    shareBox = { code, painted: s.code };

    const btns = el('div', 'whb-share-btns');
    const copyBtn = el('button', 'whb-share-btn whb-share-copy', t('auth.copyCode'));
    copyBtn.type = 'button';
    copyBtn.dataset.focusKey = 'share:copy';
    const importBtn = el('button', 'whb-share-btn', t('auth.importCode'));
    importBtn.type = 'button';
    importBtn.dataset.focusKey = 'share:import';
    btns.append(copyBtn, importBtn);

    const status = el('div', 'whb-share-status');
    status.setAttribute('aria-live', 'polite');
    const setStatus = (key: TranslationKey, isError: boolean) => {
      if (destroyed) return;
      status.textContent = t(key);
      status.classList.toggle('err', isError);
    };

    copyBtn.addEventListener('click', () => {
      // what the box shows; an emptied box copies the face on the stage now
      const text = code.value.trim() || faceCode(face());
      // Clipboard access can be denied or absent (an iframe, an older engine):
      // select the code instead, so one keystroke finishes the copy.
      const manual = () => {
        if (destroyed) return;
        code.focus();
        code.select();
        // informational, not an error: the copy is one keystroke away
        setStatus('auth.designCodeCopyManual', false);
      };
      const clip = typeof navigator === 'undefined' ? undefined : navigator.clipboard;
      if (clip?.writeText) {
        clip.writeText(text).then(() => setStatus('auth.designCodeCopied', false), manual);
      } else {
        manual();
      }
    });

    importBtn.addEventListener('click', () => {
      const result = importFaceCode(code.value);
      if (!result.ok) {
        setStatus(FACE_CODE_ERROR_KEYS[result.reason], true);
        return;
      }
      const bodyBefore = face().gender;
      apply(result.face, false);
      // A code for the other body type put another body on the stage: say the
      // page's camera focus again, which also tells the host the player chose
      // the body now there (the mount reads a body switch as browsing).
      if (face().gender !== bodyBefore) opts.onFocus?.(focusForCategory(menu.open));
      const loaded = faceCode(face());
      code.value = loaded;
      shareBox = { code, painted: loaded };
      setStatus(importedStatusKey(result.partial), false);
    });

    wrap.append(hint, code, btns, status);
    return wrap;
  }

  on(randomBtn, 'click', () => apply(randomizeFace(face(), Math.random)));
  on(resetBtn, 'click', () => apply(resetFace(face())));
  on(shareBtn, 'click', () => {
    // pressed again: back to the category the player was in
    if (menu.open === 'share') {
      open(lastCategory);
      return;
    }
    open('share');
    // land on Copy, the page's main action, so Enter or a tap goes on to copy
    findFocusKey(shareBody, 'share:copy')?.focus();
  });

  paintMenu();
  paintPanel(false);

  return {
    get value() {
      return value;
    },
    get focus() {
      return focusForCategory(menu.open);
    },
    set(next: Partial<ModularAppearance>) {
      const merged = { ...value, ...next } as Partial<ModularAppearance>;
      value = mergeFace(merged, readFace(merged as Partial<WocFaceAppearance>));
      // a code pasted into the Share box but not imported yet is the player's
      // text, not a stale copy of the face: it rides the host's repaint
      const draft =
        shareBox && shareBox.code.value !== shareBox.painted ? shareBox.code.value : null;
      paintPanel(true);
      if (draft !== null && shareBox) shareBox.code.value = draft;
    },
    destroy() {
      destroyed = true;
      for (const c of cleanups) c();
      cleanups.length = 0;
      host.textContent = '';
      host.classList.remove('whb');
      opts.onFocus?.('body');
    },
  };
}
