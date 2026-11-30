// @vitest-environment happy-dom
// The skill event heart row painter (src/ui/hud/skill_event/heart_bar_painter.ts):
// it seats the row beside the INJECTED health fill's bar, swaps the bar for the
// hearts and back, marks each heart full or spent, and an unchanged frame
// writes nothing (the label is cached, every write rides the elided facet).

import { beforeEach, describe, expect, it } from 'vitest';
import { HeartBar } from '../src/ui/hud/skill_event/heart_bar_painter';
import { buildHeartBarView, HIDDEN_HEART_BAR } from '../src/ui/hud/skill_event/heart_bar_view';
import { setLanguage, t } from '../src/ui/i18n';
import { makeWriterFacet } from '../src/ui/painter_host';

function frame() {
  const bars = document.createElement('div');
  const bar = document.createElement('div');
  const fill = document.createElement('div');
  bar.append(fill);
  bars.append(bar);
  document.body.append(bars);
  return { bars, bar, fill };
}

function facet() {
  const counts = { writes: 0 };
  const writers = makeWriterFacet(
    new Map(),
    new WeakMap(),
    new WeakMap(),
    new WeakMap(),
    () => {
      counts.writes++;
    },
    () => {},
  );
  return { writers, counts };
}

describe('HeartBar painter', () => {
  beforeEach(() => {
    document.body.replaceChildren();
    setLanguage('en');
  });

  it('seats the row after the injected fill bar and swaps the bar for hearts', () => {
    const { bars, bar, fill } = frame();
    const { writers } = facet();
    const painter = new HeartBar(writers, fill);
    painter.paint(buildHeartBarView(2, 3));
    const row = bars.querySelector('.skill-event-hearts') as HTMLElement;
    expect(row).not.toBeNull();
    expect(bar.nextSibling).toBe(row);
    expect(bar.style.display).toBe('none');
    expect(row.style.display).toBe('');
    const states = [...row.querySelectorAll('.skill-event-heart')].map((h) =>
      h.getAttribute('data-state'),
    );
    expect(states).toEqual(['full', 'full', 'spent']);
    expect(row.getAttribute('aria-valuenow')).toBe('2');
    expect(row.getAttribute('aria-valuemax')).toBe('3');
    expect(row.getAttribute('aria-label')).toBe(
      t('hud.skillEvent.heartsLabel', { count: '2', max: '3' }),
    );
  });

  it('restores the health bar when the hearts go away', () => {
    const { bars, bar, fill } = frame();
    const { writers } = facet();
    const painter = new HeartBar(writers, fill);
    painter.paint(buildHeartBarView(3, 3));
    painter.paint(HIDDEN_HEART_BAR);
    const row = bars.querySelector('.skill-event-hearts') as HTMLElement;
    expect(row.style.display).toBe('none');
    expect(bar.style.display).toBe('');
  });

  it('writes nothing on an unchanged frame, and only the moved heart on a hit', () => {
    const { fill } = frame();
    const { writers, counts } = facet();
    const painter = new HeartBar(writers, fill);
    painter.paint(buildHeartBarView(3, 3));
    const after = counts.writes;
    painter.paint(buildHeartBarView(3, 3));
    expect(counts.writes).toBe(after);
    painter.paint(buildHeartBarView(2, 3));
    // aria-valuenow, aria-label and the one heart that turned spent.
    expect(counts.writes - after).toBe(3);
  });

  it('paints nothing without a frame to sit in', () => {
    const { writers, counts } = facet();
    const painter = new HeartBar(writers, null);
    painter.paint(buildHeartBarView(2, 3));
    expect(counts.writes).toBe(0);
    expect(document.querySelector('.skill-event-hearts')).toBeNull();
  });
});
