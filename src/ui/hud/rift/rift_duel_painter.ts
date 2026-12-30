// Durgan Riftsunder's duel frame, the DOM half: built once, then only re-stated.
//
// Decisions live in rift_duel_view.ts; every per-frame write goes through the shared
// PainterHost writers, so a steady frame (the same stamina, the same whole second on the
// clock) writes nothing. The nodes are minted on the first visible frame: a session that
// never meets the challenge carries none of it.
//
// Layout (the stylesheet owns it): the challenge's name on top, the two duelists facing
// each other across a central emblem, each over a stamina bar that drains toward the
// emblem, then the one phase line, then the duelist's how-to-win hint. A spectator gets
// the same frame in its compact form (`spectator` class), without the hint.

import { formatNumber, t } from '../../i18n';
import type { PainterHostWriters } from '../../painter_host';
import { RIFT_DUEL_TITLE_KEY, type RiftDuelState } from './rift_duel_view';

interface SideParts {
  name: HTMLElement;
  bar: HTMLElement;
  fill: HTMLElement;
}

interface Parts {
  title: HTMLElement;
  left: SideParts;
  right: SideParts;
  phase: HTMLElement;
  hint: HTMLElement;
}

const WHOLE = { maximumFractionDigits: 0 } as const;

export class RiftDuelPainter {
  private parts: Parts | null = null;

  constructor(
    private readonly writers: PainterHostWriters,
    private readonly root: HTMLElement,
  ) {}

  paint(state: RiftDuelState): void {
    this.writers.setDisplay(this.root, state.visible ? 'flex' : 'none');
    if (!state.visible) return;
    const parts = this.parts ?? this.build();
    const title = t(RIFT_DUEL_TITLE_KEY);
    this.writers.setText(parts.title, title);
    this.writers.setAttr(this.root, 'aria-label', title);
    this.writers.toggleClass(this.root, 'spectator', !state.duelist);
    this.writers.setAttr(this.root, 'data-phase', state.phase);
    this.writers.setAttr(this.root, 'data-verdict', state.verdict);
    this.paintSide(parts.left, state.leftName, state.leftStamina, state.leftFrac, state);
    this.paintSide(parts.right, state.rightName, state.rightStamina, state.rightFrac, state);
    this.writers.setText(parts.phase, state.phaseText);
    this.writers.setText(parts.hint, state.hint);
    // The hint's text already holds its single-slot entry, so its visibility takes the
    // keyed display slot (PainterHost: one facet per single-slot writer per element).
    this.writers.setStyleProp(parts.hint, 'display', state.hint ? 'block' : 'none');
  }

  hide(): void {
    this.writers.setDisplay(this.root, 'none');
  }

  private paintSide(
    side: SideParts,
    name: string,
    stamina: number,
    frac: number,
    state: RiftDuelState,
  ): void {
    this.writers.setText(side.name, name);
    this.writers.setStyleProp(side.bar, '--rd-frac', frac.toFixed(3));
    const value = Math.round(stamina);
    const max = Math.round(state.maxStamina);
    this.writers.setAttr(side.bar, 'aria-valuenow', String(value));
    this.writers.setAttr(side.bar, 'aria-valuemax', String(max));
    this.writers.setAttr(
      side.bar,
      'aria-label',
      t('hudChrome.riftDuel.staminaAria', {
        name,
        value: formatNumber(value, WHOLE),
        max: formatNumber(max, WHOLE),
      }),
    );
  }

  private buildSide(doc: Document, which: 'left' | 'right'): { el: HTMLElement; parts: SideParts } {
    const el = doc.createElement('div');
    el.className = `rd-side rd-${which}`;
    const name = doc.createElement('div');
    name.className = 'rd-name';
    const bar = doc.createElement('div');
    bar.className = 'rd-bar';
    bar.setAttribute('role', 'meter');
    bar.setAttribute('aria-valuemin', '0');
    const fill = doc.createElement('div');
    fill.className = 'rd-fill';
    bar.append(fill);
    el.append(name, bar);
    return { el, parts: { name, bar, fill } };
  }

  /** One-time DOM build, on the first visible frame. */
  private build(): Parts {
    const doc = this.root.ownerDocument;
    this.root.setAttribute('role', 'group');
    const title = doc.createElement('div');
    title.className = 'rd-title';
    const row = doc.createElement('div');
    row.className = 'rd-row';
    const left = this.buildSide(doc, 'left');
    const right = this.buildSide(doc, 'right');
    const emblem = doc.createElement('div');
    emblem.className = 'rd-emblem';
    emblem.setAttribute('aria-hidden', 'true');
    row.append(left.el, emblem, right.el);
    const phase = doc.createElement('div');
    phase.className = 'rd-phase';
    const hint = doc.createElement('div');
    hint.className = 'rd-hint';
    this.root.append(title, row, phase, hint);
    this.parts = { title, left: left.parts, right: right.parts, phase, hint };
    return this.parts;
  }
}
