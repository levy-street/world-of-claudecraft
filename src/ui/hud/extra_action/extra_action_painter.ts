// The EXTRA ACTION button's DOM half: one button per slot, built once, then only re-stated.
//
// Decisions live in extra_action_view.ts; this only writes, every per-frame write through
// the shared PainterHost writers. The nodes are minted on the first VISIBLE paint (most
// sessions never see the button) and never rebuilt: the countdown and the channel fill move
// every frame, so a rebuild would drop keyboard focus and any in-flight tap with it.
//
// What a frame writes: the root's display, the countdown digits, the two CSS fractions the
// stylesheet turns into the draining rim and the channel fill, the urgent / channelling
// classes, and the keycap text. The action name, the icon and the accessible name change
// only with the action (or the language), so they are keyed and re-resolved only then.

import type { ExtraActionDef } from '../../../sim/extra_action';
import { extraActionDisplayName } from '../../extra_action_name';
import { formatNumber, getLanguage } from '../../i18n';
import { iconDataUrl } from '../../icons';
import type { PainterHostWriters } from '../../painter_host';
import { extraActionTooltipHtml } from './extra_action_tooltip';
import type { ExtraActionState } from './extra_action_view';

/** Attach a hover card to an element (the HUD's shared `#tooltip`). */
export type ExtraActionTooltipAttach = (el: HTMLElement, html: () => string) => void;

/** The HUD capabilities the button needs beyond the writers. */
export interface ExtraActionPainterDeps {
  /** Absent on a host with no shared tooltip box: the button still works. */
  attachTooltip?: ExtraActionTooltipAttach;
  /**
   * Whether this click is the tail of a touch long-press that showed the card
   * (src/ui/touch_peek.ts). Reading the card on touch means holding the button, and the
   * release still delivers a click: without this an inspect would spend the press, and an
   * unconsumed peek would eat the next tap on some other control.
   */
  consumePeek?: () => boolean;
}

interface Parts {
  button: HTMLButtonElement;
  icon: HTMLImageElement;
  count: HTMLElement;
  key: HTMLElement;
  name: HTMLElement;
  /** The small horizontal meter under a METER action (Krellun's corruption, Mavrok's
   *  heat): the same reading as the rim, as a bar the eye finds at a glance. */
  meter: HTMLElement;
}

const COUNT_FORMAT_0 = { maximumFractionDigits: 0, useGrouping: false } as const;
const COUNT_FORMAT_1 = {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  useGrouping: false,
} as const;

export class ExtraActionPainter {
  private parts: Parts | null = null;
  /** The action + language the name and accessible name were last resolved for. */
  private lastNameKey = '';
  private lastIconId = '';
  /** The action the hover card describes (resolved at hover, from the live frame). */
  private def: ExtraActionDef | null = null;

  constructor(
    private readonly writers: PainterHostWriters,
    private readonly root: HTMLElement,
    private readonly onPress: () => void,
    private readonly deps: ExtraActionPainterDeps = {},
  ) {}

  paint(state: ExtraActionState): void {
    this.writers.setDisplay(this.root, state.visible ? 'flex' : 'none');
    if (!state.visible || !state.def) return;
    const parts = this.parts ?? this.build();
    const def = state.def;
    this.def = def;

    const nameKey = `${def.id}|${getLanguage()}`;
    if (nameKey !== this.lastNameKey) {
      this.lastNameKey = nameKey;
      const name = extraActionDisplayName(def);
      this.writers.setText(parts.name, name);
      this.writers.setAttr(parts.button, 'aria-label', name);
    }
    if (state.iconId !== this.lastIconId) {
      this.lastIconId = state.iconId;
      this.writers.setAttr(parts.icon, 'src', iconDataUrl('ability', state.iconId));
    }
    // The meter's colour family follows the action (abyss teal, forge orange).
    this.writers.setAttr(this.root, 'data-xa-action', def.id);

    this.writers.setText(
      parts.count,
      formatNumber(state.countdown, state.countdownDigits === 1 ? COUNT_FORMAT_1 : COUNT_FORMAT_0),
    );
    this.writers.setStyleProp(this.root, '--xa-remaining', state.remainingFrac.toFixed(3));
    this.writers.setStyleProp(this.root, '--xa-channel', state.channelFrac.toFixed(3));
    this.writers.toggleClass(this.root, 'urgent', state.urgent);
    this.writers.toggleClass(this.root, 'channeling', state.channeling);
    this.writers.toggleClass(this.root, 'meter', state.meter);
    this.writers.toggleClass(this.root, 'cooling', state.cooling);
    this.writers.toggleClass(this.root, 'short', state.short);
    this.writers.setText(parts.key, state.keyLabel);
    this.writers.toggleClass(parts.key, 'unbound', state.keyLabel === '');
    this.writers.setAttr(parts.button, 'aria-keyshortcuts', state.keyLabel || null);
  }

  hide(): void {
    this.writers.setDisplay(this.root, 'none');
  }

  /** One-time DOM build, on the first visible frame. */
  private build(): Parts {
    const doc = this.root.ownerDocument;
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = 'xa-btn';
    const icon = doc.createElement('img');
    icon.className = 'xa-icon';
    icon.alt = '';
    const rim = doc.createElement('span');
    rim.className = 'xa-rim';
    rim.setAttribute('aria-hidden', 'true');
    const channel = doc.createElement('span');
    channel.className = 'xa-channel';
    channel.setAttribute('aria-hidden', 'true');
    const count = doc.createElement('span');
    count.className = 'xa-count';
    count.setAttribute('aria-hidden', 'true');
    const key = doc.createElement('span');
    key.className = 'xa-key';
    key.setAttribute('aria-hidden', 'true');
    button.append(icon, channel, rim, count, key);
    const name = doc.createElement('span');
    name.className = 'xa-name';
    name.setAttribute('aria-hidden', 'true');
    // Resolved at hover from the live action, never the one the button was built for.
    this.deps.attachTooltip?.(button, () => (this.def ? extraActionTooltipHtml(this.def) : ''));
    button.addEventListener('click', () => {
      // Before anything else: a peek must be consumed even when the press would not fire.
      if (this.deps.consumePeek?.()) return;
      this.onPress();
    });
    // A long press on touch opens the context menu otherwise, which steals the press.
    button.addEventListener('contextmenu', (ev) => ev.preventDefault());
    const meter = doc.createElement('span');
    meter.className = 'xa-meter';
    meter.setAttribute('aria-hidden', 'true');
    const fill = doc.createElement('span');
    fill.className = 'xa-meter-fill';
    meter.append(fill);
    this.root.append(button, name, meter);
    this.parts = { button, icon, count, key, name, meter };
    return this.parts;
  }
}
