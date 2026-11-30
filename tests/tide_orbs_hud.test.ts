// The Moonwing Tidewheel seat's painter and meter (src/ui/hud/druid/
// tide_orbs_painter.ts, tide_orbs_meter.ts) and its stylesheet
// (src/styles/hud.druid.css). The pure view's own rules (which bank goes on
// top, the favored color, the edge fade) are pinned in tide_orbs_view.test.ts;
// this file holds the parts a player sees and touches: write elision on
// repeated frames, the localized meters and their tooltips, the static ready
// cue under reduced motion, the focus ring on a sized element, and the touch
// target floor.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import {
  type MOONRISE_ID,
  SUNRISE_ID,
  TIDE_PAYOFF_MIN_STACKS,
  TIDE_SURPLUS_DMG_PER_STACK,
  TIDEWHEEL_WINDOW_SECONDS,
} from '../src/sim/combat/druid_tidewheel';
import type { Aura } from '../src/sim/types';
import { createTideOrbsMeter } from '../src/ui/hud/druid/tide_orbs_meter';
import { type TideOrbsElements, TideOrbsPainter } from '../src/ui/hud/druid/tide_orbs_painter';
import {
  createTideOrbsView,
  TIDE_BANK_MAX,
  type TideOrbsPlayer,
} from '../src/ui/hud/druid/tide_orbs_view';
import { t } from '../src/ui/i18n';
import { hudChromeStrings } from '../src/ui/i18n.catalog/hud_chrome';
import { makeWriterFacet } from '../src/ui/painter_host';
import { FakeDocument, type FakeElement } from './helpers/fake_dom';
import { assertAllocationStable } from './util/alloc_probe';

const PLAYER_ID = 7;

const formatters = {
  sunStatus: (value: number, max: number) => `Sun ${value} of ${max}`,
  moonStatus: (value: number, max: number) => `Moon ${value} of ${max}`,
  windowStatus: (window: string) => `Window ${window}`,
};

function aura(id: string, kind: Aura['kind'], extra: Partial<Aura> = {}): Aura {
  return {
    id,
    name: id,
    kind,
    remaining: 3600,
    duration: 3600,
    value: 0,
    sourceId: PLAYER_ID,
    school: 'nature',
    ...extra,
  };
}

const FORM = (): Aura => aura('form_moonkin', 'form_moonkin');
const bank = (kind: 'suntide' | 'moontide', stacks: number): Aura => aura(kind, kind, { stacks });
const windowAura = (id: typeof SUNRISE_ID | typeof MOONRISE_ID, remaining: number): Aura =>
  aura(id, 'internal_cd', { remaining, duration: TIDEWHEEL_WINDOW_SECONDS });

function druid(...auras: Aura[]): TideOrbsPlayer {
  return { id: PLAYER_ID, templateId: 'druid', auras };
}

function painterHarness() {
  const doc = new FakeDocument();
  const el = () => doc.createElement('div') as unknown as HTMLElement;
  const five = () => [el(), el(), el(), el(), el()];
  const elements: TideOrbsElements = {
    frame: el(),
    sunRoot: el(),
    sunMeter: el(),
    sunOrbs: five(),
    moonRoot: el(),
    moonMeter: el(),
    moonOrbs: five(),
    gem: el(),
    edge: el(),
  };
  let writes = 0;
  const writers = makeWriterFacet(
    new WeakMap(),
    new WeakMap(),
    new WeakMap(),
    new WeakMap(),
    () => writes++,
    () => {},
  );
  return {
    elements,
    writers,
    painter: new TideOrbsPainter(writers, elements),
    writes: () => writes,
  };
}

const fake = (element: HTMLElement): FakeElement => element as unknown as FakeElement;
const lit = (orbs: readonly HTMLElement[]) => orbs.map((orb) => orb.classList.contains('on'));

describe('Moonwing Tidewheel seat: painter', () => {
  it('paints both banks, the window gem and the edge, then elides every repeated frame', () => {
    const harness = painterHarness();
    const view = createTideOrbsView(formatters);
    const input = druid(FORM(), windowAura(SUNRISE_ID, 6), bank('suntide', 1), bank('moontide', 4));
    harness.painter.paint(view.tick(input, 'balance'));
    const initialWrites = harness.writes();
    expect(initialWrites).toBeGreaterThan(0);
    // The same state, and a fresh tick of the same input, write nothing.
    for (let i = 0; i < 30; i++) harness.painter.paint(view.tick(input, 'balance'));
    expect(harness.writes()).toBe(initialWrites);

    const el = harness.elements;
    expect(fake(el.frame).style.display).toBe('flex');
    expect(el.frame.getAttribute('aria-hidden')).toBe('false');
    // The value and its text live on the sized meter faces, never the
    // zero-size anchors.
    expect(el.sunMeter.getAttribute('aria-valuenow')).toBe('1');
    expect(el.sunMeter.getAttribute('aria-valuetext')).toBe(`Sun 1 of ${TIDE_BANK_MAX}`);
    expect(el.moonMeter.getAttribute('aria-valuenow')).toBe('4');
    expect(el.moonMeter.getAttribute('aria-valuetext')).toBe(`Moon 4 of ${TIDE_BANK_MAX}`);
    expect(el.sunRoot.getAttribute('aria-valuenow')).toBeNull();
    expect(el.moonRoot.getAttribute('aria-valuenow')).toBeNull();
    expect(lit(el.sunOrbs)).toEqual([true, false, false, false, false]);
    expect(lit(el.moonOrbs)).toEqual([true, true, true, true, false]);
    // Moontide is past the payoff threshold, Suntide is not.
    expect(el.moonRoot.classList.contains('ready')).toBe(true);
    expect(el.sunRoot.classList.contains('ready')).toBe(false);
    // Sunrise favors Skyfall: the moon bank is charged on top, the gem and
    // the edge paint in moon.
    expect(el.moonRoot.classList.contains('place-top')).toBe(true);
    expect(el.sunRoot.classList.contains('place-below')).toBe(true);
    expect(el.frame.classList.contains('charging-moon')).toBe(true);
    expect(el.gem.classList.contains('moon')).toBe(true);
    expect(el.gem.getAttribute('aria-label')).toBe('Window sun');
    expect(fake(el.gem).style.getPropertyValue('--tide-window-left')).toBe('0.600');
    expect(el.edge.classList.contains('on')).toBe(true);
    expect(el.edge.classList.contains('moon')).toBe(true);
    expect(el.edge.classList.contains('ready-moon')).toBe(true);
    expect(el.edge.classList.contains('max-moon')).toBe(false);
  });

  it('writes only what changed when a bank fills, and caps the bank with the strong flash', () => {
    const harness = painterHarness();
    const view = createTideOrbsView(formatters);
    const moon = bank('moontide', 4);
    const input = druid(FORM(), bank('suntide', 0), moon);
    harness.painter.paint(view.tick(input, 'balance'));
    const before = harness.writes();
    moon.stacks = TIDE_BANK_MAX;
    harness.painter.paint(view.tick(input, 'balance'));
    // The fifth orb, the value, its text and the max flash: a handful of
    // writes, not a repaint of the seat.
    const delta = harness.writes() - before;
    expect(delta).toBeGreaterThan(0);
    expect(delta).toBeLessThanOrEqual(5);
    expect(lit(harness.elements.moonOrbs)).toEqual([true, true, true, true, true]);
    expect(harness.elements.edge.classList.contains('max-moon')).toBe(true);
    const settled = harness.writes();
    harness.painter.paint(view.tick(input, 'balance'));
    expect(harness.writes()).toBe(settled);
  });

  it('hides the seat and the edge outside Moonwing Form and outside Moongrove', () => {
    const harness = painterHarness();
    const view = createTideOrbsView(formatters);
    harness.painter.paint(view.tick(druid(FORM(), bank('suntide', 3)), 'balance'));
    expect(harness.elements.edge.classList.contains('on')).toBe(true);
    harness.painter.paint(view.tick(druid(bank('suntide', 3)), 'balance'));
    expect(fake(harness.elements.frame).style.display).toBe('none');
    expect(harness.elements.frame.getAttribute('aria-hidden')).toBe('true');
    expect(harness.elements.edge.classList.contains('on')).toBe(false);
    harness.painter.paint(view.tick(druid(FORM(), bank('suntide', 3)), 'feral'));
    expect(fake(harness.elements.frame).style.display).toBe('none');
  });

  it('reuses its state across frames and formats labels only on change', () => {
    let locale = 'en';
    const sunStatus = vi.fn((value: number) => `${locale}:sun:${value}`);
    const moonStatus = vi.fn((value: number) => `${locale}:moon:${value}`);
    const windowStatus = vi.fn((window: string) => `${locale}:${window}`);
    const view = createTideOrbsView({ sunStatus, moonStatus, windowStatus });
    const input = druid(FORM(), bank('suntide', 2), bank('moontide', 3));
    for (let i = 0; i < 30; i++) view.tick(input, 'balance');
    expect(sunStatus).toHaveBeenCalledTimes(1);
    expect(moonStatus).toHaveBeenCalledTimes(1);
    expect(windowStatus).toHaveBeenCalledTimes(1);
    assertAllocationStable(() => view.tick(input, 'balance'));
    locale = 'de';
    view.invalidateLabels();
    expect(view.tick(input, 'balance')).toMatchObject({
      sunStatus: 'de:sun:2',
      moonStatus: 'de:moon:3',
      windowStatus: 'de:none',
    });
    expect(sunStatus).toHaveBeenCalledTimes(2);
  });
});

describe('Moonwing Tidewheel seat: meter', () => {
  function mount(strings: { sun: string; moon: string }) {
    const doc = new FakeDocument();
    const parent = doc.createElement('div');
    const harness = painterHarness();
    const attached: { element: HTMLElement; html: () => string }[] = [];
    const meter = createTideOrbsMeter(
      doc as unknown as Document,
      parent as unknown as HTMLElement,
      harness.writers,
      {
        ...formatters,
        sunLabel: () => strings.sun,
        moonLabel: () => strings.moon,
        sunTooltip: () => 'Sun tooltip',
        moonTooltip: () => 'Moon tooltip',
      },
      (element, html) => attached.push({ element, html }),
    );
    return { parent, meter, attached };
  }

  it('builds one focusable, localized meter face per bank and hangs the tooltips on them', () => {
    const strings = { sun: 'Suntide', moon: 'Moontide' };
    const { parent, meter, attached } = mount(strings);
    meter.paint(druid(FORM(), bank('suntide', 2), bank('moontide', 1)), 'balance');
    expect(attached.map((entry) => entry.html())).toEqual(['Sun tooltip', 'Moon tooltip']);
    const frame = parent.children[0];
    expect(frame.className).toBe('druid-tide-frame');
    for (const { element } of attached) {
      const face = fake(element);
      expect(face.className).toBe('druid-tide-bank-face');
      expect(face.tabIndex).toBe(0);
      expect(face.getAttribute('role')).toBe('meter');
      expect(face.getAttribute('aria-valuemin')).toBe('0');
      expect(face.getAttribute('aria-valuemax')).toBe(String(TIDE_BANK_MAX));
      // The face follows the five orbs, so their nth-child angles hold, and
      // the anchor it sits in carries no meter semantics of its own.
      const root = face.parentElement as FakeElement;
      expect(root.classList.contains('druid-tide-bank')).toBe(true);
      expect(root.children.indexOf(face)).toBe(TIDE_BANK_MAX);
      expect(root.getAttribute('role')).toBeNull();
    }
    const [sunFace, moonFace] = attached.map((entry) => fake(entry.element));
    expect(sunFace.getAttribute('aria-label')).toBe('Suntide');
    expect(moonFace.getAttribute('aria-label')).toBe('Moontide');
    expect(sunFace.getAttribute('aria-valuenow')).toBe('2');
    strings.sun = 'Marée solaire';
    strings.moon = 'Marée lunaire';
    meter.relocalize();
    expect(sunFace.getAttribute('aria-label')).toBe('Marée solaire');
    expect(moonFace.getAttribute('aria-label')).toBe('Marée lunaire');
  });

  it('reads the bank tooltip numbers from the sim constants', () => {
    // The live strings interpolate them (class_resources.ts), so the catalog
    // line never types a number of its own.
    const pct = Math.round(TIDE_SURPLUS_DMG_PER_STACK * 100);
    for (const key of ['suntideTooltip', 'moontideTooltip'] as const) {
      const line = hudChromeStrings.druid[key];
      expect(line, key).toContain('up to {max}');
      expect(line, key).toContain('From {min}');
      expect(line, key).toContain('{pct}% harder for each point past {min}');
      expect(line, key).not.toMatch(/\d/);
      const rendered = t(`hudChrome.druid.${key}`, {
        max: TIDE_BANK_MAX,
        min: TIDE_PAYOFF_MIN_STACKS,
        pct,
      });
      expect(rendered, key).toContain(`up to ${TIDE_BANK_MAX}.`);
      expect(rendered, key).toContain(`From ${TIDE_PAYOFF_MIN_STACKS},`);
      expect(rendered, key).toContain(`${pct}% harder`);
    }
    // The Edit Frames row names the whole two-bank seat, not one bank.
    expect(hudChromeStrings.druid.tideFrameLabel).toBe('Tidewheel');
  });
});

describe('Moonwing Tidewheel seat: stylesheet', () => {
  const css = readFileSync(new URL('../src/styles/hud.druid.css', import.meta.url), 'utf8');
  const rule = (selector: string): string => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
    const body = css.match(new RegExp(`(?:^|[}\\s])${escaped}\\s*\\{([^}]+)\\}`))?.[1];
    expect(body, selector).toBeTruthy();
    return body ?? '';
  };

  it('draws the focus ring on the sized meter face, never the zero-size anchor', () => {
    const anchor = rule('.druid-tide-bank');
    expect(anchor).toContain('width: 0');
    expect(css).not.toMatch(/\.druid-tide-bank:focus-visible/);
    const ring = rule('.druid-tide-bank-face:focus-visible');
    expect(ring).toContain('outline: 2px solid var(--color-border-focus)');
    const face = rule('.druid-tide-bank-face');
    expect(face).toContain('width: var(--tide-box-w)');
    expect(rule('.druid-tide-bank.place-top .druid-tide-bank-face')).toMatch(/height: calc\(/);
    expect(rule('.druid-tide-bank.place-below .druid-tide-bank-face')).toMatch(/height: calc\(/);
  });

  it('keeps a static ready cue that the reduced-motion rules do not remove', () => {
    for (const school of ['sun', 'moon'] as const) {
      const ready = css.match(
        new RegExp(
          `\\.druid-tide-bank\\.${school}\\.ready \\.druid-tide-orb\\.on \\{([^}]+)\\}`,
          'g',
        ),
      );
      expect(ready, school).toBeTruthy();
      // One rule carries the static rim with no animation; the breathe is a
      // separate rule that reduced motion switches off.
      const staticCue = ready?.find((body) => !body.includes('animation'));
      expect(staticCue, school).toContain(`border-color: var(--color-tide-${school}-hi)`);
      expect(staticCue, school).toMatch(/outline: 1\.5px solid/);
      expect(staticCue, school).not.toMatch(/transition|opacity: 0/);
    }
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    // The in-game setting too: --motion-scale only shrinks durations there,
    // which would make the breathe strobe.
    const setting = css.match(
      /body\.reduce-motion \.druid-tide-frame \*,\s*body\.reduce-motion \.druid-tide-frame \*::before,\s*body\.reduce-motion \.druid-tide-frame \*::after\s*\{([^}]+)\}/,
    )?.[1];
    expect(setting).toContain('animation: none !important');
    expect(css).toMatch(/body\.reduce-motion \.druid-tide-edge::after/);
    // No state rides a graphics tier.
    expect(css).not.toMatch(/fx-tier|data-fx-level|graphics-preset/);
    expect(css).toContain('@media (forced-colors: active)');
  });

  it('keeps every touch target at or above the floor at the rendered scale', () => {
    const frame = rule('body.mobile-touch .druid-tide-frame');
    expect(frame).toContain('--tide-w: 86px');
    expect(frame).toContain('--tide-h: 72px');
    expect(frame).toContain('--tide-touch-scale: var(--ui-scale, 1)');
    expect(frame).toContain('pointer-events: auto');
    expect(rule('body.mobile-touch .druid-tide-bank-face')).toContain(
      '--tide-box-w: var(--tide-w)',
    );
    // The top bank's face is the 40px floor; the plate is too short for two,
    // so the bank below keeps at least the 24px minimum.
    expect(rule('body.mobile-touch .druid-tide-bank.place-top .druid-tide-bank-face')).toContain(
      'height: calc(40px / var(--tide-touch-scale))',
    );
    expect(rule('body.mobile-touch .druid-tide-bank.place-below .druid-tide-bank-face')).toContain(
      'calc(24px / var(--tide-touch-scale))',
    );
  });
});
