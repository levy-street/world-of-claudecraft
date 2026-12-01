// @vitest-environment happy-dom

// What a journal mechanic reads differently on Heroic
// (src/ui/boss_journal/journal_heroic_diff_view.ts) and how the Adventure
// Journal shows it (src/ui/hud/journal/journal_page_html.ts): the Changed on
// Heroic mark is decided on the text the player reads, never on raw data the
// templates do not print, and every number that moved is lit on the Heroic
// tab with its Normal value beside it. The catalog-wide audit runs over every
// mechanic of every journal instance, both tiers.

import { describe, expect, it, vi } from 'vitest';
import { SMITH_HEART_DUNGEON } from '../src/sim/content/smith_heart';
import { BREATH_DIFFICULTY, BREATH_GUARDIAN } from '../src/sim/encounters/smith_heart/breath_ids';
import {
  englishTemplate,
  fillTemplate,
  formattedJournalValues,
  heroicValueChanges,
  markHeroicPhases,
  readsDifferentlyOnHeroic,
  templatePlaceholders,
} from '../src/ui/boss_journal/journal_heroic_diff_view';
import {
  buildJournalPhases,
  type JournalMechanic,
  type JournalMechanicDef,
  type JournalPhase,
  mechanicChangesOnHeroic,
} from '../src/ui/boss_journal/journal_view';
import { JOURNAL_INSTANCES, journalInstance } from '../src/ui/hud/journal/journal_catalog';
import {
  abilitiesHtml,
  boldValuesHtml,
  factsHtml,
  heroicLineHtml,
  mechanicTooltipHtml,
  mechanicValueChanges,
  pageValues,
} from '../src/ui/hud/journal/journal_page_html';
import { type TranslationKey, t } from '../src/ui/i18n';

vi.mock('../src/ui/icons', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/ui/icons')>()),
  iconDataUrl: (_kind: string, id: string) => `mock:${id}`,
}));

const text = (html: string) => {
  const host = document.createElement('div');
  host.innerHTML = html;
  return host.textContent ?? '';
};
const host = (html: string) => {
  const el = document.createElement('div');
  el.innerHTML = html;
  return el;
};

// Real catalog keys used as fixtures: the Bellows Wind lines print {speed},
// {gather}, {blow}, {calmMin} and {calmMax}.
const WIND_SUMMARY = 'bossJournal.smithHeart.breath.windSummary' as TranslationKey;
const WIND_RESPONSE = 'bossJournal.smithHeart.breath.windResponse' as TranslationKey;
const WIND_NAME = 'bossJournal.smithHeart.breath.windName' as TranslationKey;

function windDef(over: Partial<JournalMechanicDef> = {}): JournalMechanicDef {
  return {
    id: 'wind',
    iconId: 'dgn_heart_bellows_wind',
    nameKey: WIND_NAME,
    summaryKey: WIND_SUMMARY,
    responseKey: WIND_RESPONSE,
    roles: ['all'],
    values: { gather: 5, blow: 7, calmMin: 9, calmMax: 12 },
    ...over,
  };
}

function heroicOf(def: JournalMechanicDef): JournalMechanic {
  const [phase] = buildJournalPhases(
    [{ id: 'p', nameKey: WIND_NAME, summaryKey: WIND_NAME, mechanics: [def] }],
    'heroic',
  );
  return phase.mechanics[0];
}

describe('journal Heroic diff core', () => {
  it('lists the placeholders a template prints, once each, in order', () => {
    expect(templatePlaceholders('{a} to {b}, then {a} again')).toEqual(['a', 'b']);
    expect(templatePlaceholders('no values')).toEqual([]);
    expect(templatePlaceholders(null)).toEqual([]);
  });

  it('fills a template the way t() does', () => {
    expect(fillTemplate('{a} and {missing}', { a: '1' })).toBe('1 and {missing}');
    expect(fillTemplate('{a}', undefined)).toBe('{a}');
    const values = { speed: '6.6', gather: '5', blow: '7', calmMin: '9', calmMax: '12' };
    expect(fillTemplate(englishTemplate(WIND_SUMMARY) ?? '', values)).toBe(t(WIND_SUMMARY, values));
  });

  it('reports only printed values whose formatted text moved, with both values', () => {
    const templates = ['Speed {speed}, wait {wait}.'];
    expect(
      heroicValueChanges(
        templates,
        { speed: '6.2', wait: '5', hidden: '1' },
        { speed: '6.6', wait: '5', hidden: '2' },
      ),
    ).toEqual({ speed: { normal: '6.2', heroic: '6.6' } });
    // A value one tier lacks is never a change; nothing moves without values.
    expect(heroicValueChanges(templates, { wait: '5' }, { speed: '6.6', wait: '5' })).toEqual({});
    expect(heroicValueChanges(templates, undefined, { speed: '6.6' })).toEqual({});
  });

  it('compares two tiers on their English text, line by line', () => {
    const reading = (speed: string, extra?: string[]) => ({
      keys: [WIND_SUMMARY],
      values: { speed, gather: '5', blow: '7', calmMin: '9', calmMax: '12' },
      ...(extra ? { extra } : {}),
    });
    expect(readsDifferentlyOnHeroic(reading('6.2'), reading('6.2'))).toBe(false);
    expect(readsDifferentlyOnHeroic(reading('6.2'), reading('6.6'))).toBe(true);
    expect(readsDifferentlyOnHeroic(reading('6.2', ['1|2']), reading('6.2', ['1|3']))).toBe(true);
  });

  it('marks Changed on Heroic when a printed value moves, and carries the Normal values', () => {
    const def = windDef({ difficultyValues: { normal: { speed: 6.2 }, heroic: { speed: 6.6 } } });
    const mechanic = heroicOf(def);
    expect(mechanic.marks).toEqual(['heroicChanged']);
    expect(mechanic.normalValues?.speed).toBe(6.2);
    expect(mechanicChangesOnHeroic(def)).toBe(true);
  });

  it('never marks a value the templates do not print', () => {
    const def = windDef({
      difficultyValues: { normal: { speed: 6.2, unused: 1 }, heroic: { speed: 6.2, unused: 2 } },
    });
    const mechanic = heroicOf(def);
    expect(mechanic.marks).toBeUndefined();
    expect(mechanic.normalValues).toBeUndefined();
    expect(mechanicChangesOnHeroic(def)).toBe(false);
  });

  it('never marks two numbers that print the same', () => {
    // 6.21 and 6.24 both print 6.2 at the journal's one decimal.
    const def = windDef({ difficultyValues: { normal: { speed: 6.21 }, heroic: { speed: 6.24 } } });
    expect(heroicOf(def).marks).toBeUndefined();
  });

  it('marks its own Heroic text only when its English differs', () => {
    const own = windDef({
      difficultyValues: { normal: { speed: 6.2 }, heroic: { speed: 6.2 } },
      summaryKey: { normal: WIND_SUMMARY, heroic: WIND_RESPONSE },
    });
    expect(heroicOf(own).marks).toEqual(['heroicChanged']);
    const same = windDef({
      difficultyValues: { normal: { speed: 6.2 }, heroic: { speed: 6.2 } },
      summaryKey: { normal: WIND_SUMMARY, heroic: WIND_SUMMARY },
    });
    expect(heroicOf(same).marks).toBeUndefined();
  });

  it('marks a mechanic Normal lacks Heroic only, keyed by id across phases', () => {
    const phase = (mechanics: JournalMechanic[]): JournalPhase => ({
      id: 'p',
      nameKey: WIND_NAME,
      summaryKey: WIND_NAME,
      mechanics,
    });
    const base: JournalMechanic = {
      id: 'a',
      iconId: 'x',
      nameKey: WIND_NAME,
      summaryKey: WIND_SUMMARY,
      responseKey: WIND_RESPONSE,
      roles: ['all'],
      flags: [],
      marks: ['heroicChanged'],
    };
    const marked = markHeroicPhases(
      [phase([base])],
      [phase([base, { ...base, id: 'b' }])],
      formattedJournalValues,
    );
    // The same text loses a stale mark; the new id is Heroic only.
    expect(marked[0].mechanics.map((m) => m.marks)).toEqual([undefined, ['heroicOnly']]);
  });
});

describe('journal Heroic highlight markup', () => {
  it('lights only the moved values, with the Normal value as aside (and title on request)', () => {
    const values = { speed: '6.6', gather: '5', blow: '7', calmMin: '9', calmMax: '12' };
    const moved = { speed: { normal: '6.2', heroic: '6.6' } };
    const html = heroicLineHtml(WIND_SUMMARY, values, moved);
    const el = host(html);
    const lit = [...el.querySelectorAll('.aj-heroic-value')];
    expect(lit.map((node) => node.textContent)).toEqual(['6.6']);
    // No native title by default: a row's own hover card already shows it.
    expect(lit[0].hasAttribute('title')).toBe(false);
    const titled = host(heroicLineHtml(WIND_SUMMARY, values, moved, true));
    expect(titled.querySelector('.aj-heroic-value')?.getAttribute('title')).toBe('Normal: 6.2');
    expect(el.querySelector('.aj-heroic-was')?.textContent?.trim()).toBe('(Normal: 6.2)');
    // The words around the lit value are the translated line unchanged.
    expect(el.textContent?.replace(' (Normal: 6.2)', '')).toBe(t(WIND_SUMMARY, values));
  });

  it('prints the plain line when nothing moved, and escapes every value', () => {
    const values = { speed: '<b>6</b>', gather: '5', blow: '7', calmMin: '9', calmMax: '12' };
    expect(heroicLineHtml(WIND_SUMMARY, values, {})).not.toContain('<b>6</b>');
    const lit = heroicLineHtml(
      WIND_SUMMARY,
      values,
      { speed: { normal: '"x"', heroic: '<b>6</b>' } },
      true,
    );
    expect(lit).not.toContain('<b>6</b>');
    expect(lit).not.toContain('title=""x""');
    // The chips keep their bold values.
    expect(boldValuesHtml(WIND_SUMMARY, { ...values, speed: '6.6' })).toContain('<b>6.6</b>');
  });
});

describe("Bellows Wind on the Smith's Heart Heroic tab", () => {
  const heart = () => journalInstance(SMITH_HEART_DUNGEON)!;
  const wind = (tier: 'normal' | 'heroic') => {
    const view = heart().source.view(BREATH_GUARDIAN, tier);
    const phase = view.phases.find((p) => p.mechanics.some((m) => m.id === 'bellows-wind'))!;
    return { view, phase, mechanic: phase.mechanics.find((m) => m.id === 'bellows-wind')! };
  };
  const speed = (tier: 'normal' | 'heroic') =>
    pageValues(heart(), { speed: BREATH_DIFFICULTY[tier].windSpeed })?.speed;

  it('lights the wind speed it changes and gives the Normal speed', () => {
    expect(speed('normal')).not.toBe(speed('heroic'));
    const { view, mechanic, phase } = wind('heroic');
    expect(mechanic.marks).toEqual(['heroicChanged']);
    const html = abilitiesHtml(heart(), view, new Set(), 'bellows-wind', 'heroic');
    const row = host(html).querySelector('[data-ability="bellows-wind"]')!;
    const lit = [...row.querySelectorAll('.aj-ab-detail .aj-heroic-value')];
    expect(lit.map((node) => node.textContent)).toEqual([speed('heroic')]);
    expect(row.querySelector('.aj-ab-detail .aj-heroic-was')?.textContent).toContain(
      `Normal: ${speed('normal')}`,
    );
    // The hover card lights it too.
    expect(
      host(mechanicTooltipHtml(heart(), phase, mechanic, 'heroic')).querySelector(
        '.aj-heroic-value',
      )?.textContent,
    ).toBe(speed('heroic'));
  });

  it('gives the Normal value as a hover title on a lit fact chip', () => {
    // Ashgrand's Wheel of the Hearth: its fact chips print the tier's hit.
    const heroic = heart()
      .source.view('heart_heat_guardian', 'heroic')
      .phases.flatMap((p) => p.mechanics)
      .find((m) => m.normalValues && /aj-heroic-value/.test(factsHtml(m, 'heroic')));
    expect(heroic, 'a Heat mechanic with a lit fact chip').toBeTruthy();
    if (!heroic) return;
    const chip = host(factsHtml(heroic, 'heroic')).querySelector('.aj-fact .aj-heroic-value');
    expect(chip?.getAttribute('title')).toMatch(/^Normal: /);
  });

  it('renders Normal unchanged: no mark and nothing lit', () => {
    const { view, mechanic } = wind('normal');
    expect(mechanic.marks).toBeUndefined();
    const html = abilitiesHtml(heart(), view, new Set(), 'bellows-wind', 'normal');
    expect(html).not.toContain('aj-heroic-value');
    expect(html).not.toContain('aj-heroic-was');
  });
});

describe('a number that moves only in the do-line', () => {
  it("lights it in the opened row's do-line, with its Normal value beside it", () => {
    const heart = journalInstance(SMITH_HEART_DUNGEON)!;
    let found = 0;
    for (const bossKey of heart.source.bossKeys) {
      const view = heart.source.view(bossKey, 'heroic');
      for (const mechanic of view.phases.flatMap((p) => p.mechanics)) {
        const changes = mechanicValueChanges(heart, mechanic, 'heroic');
        const inResponse = templatePlaceholders(englishTemplate(mechanic.responseKey)).some(
          (name) => changes[name],
        );
        if (!inResponse) continue;
        found += 1;
        const row = host(
          abilitiesHtml(heart, view, new Set(), mechanic.id, 'heroic'),
        ).querySelector(`[data-ability="${mechanic.id}"]`);
        const doLine = row?.querySelector('.aj-ab-do');
        expect(doLine?.querySelector('.aj-heroic-value'), mechanic.id).not.toBeNull();
        expect(doLine?.querySelector('.aj-heroic-was')?.textContent, mechanic.id).toMatch(
          /Normal: /,
        );
      }
    }
    // The Hammer Council's Mountain's Wrath and the tank swaps print theirs there.
    expect(found).toBeGreaterThan(0);
  });
});

describe('the shipped raid guide pages', () => {
  it('mark their own Heroic words and carry no Normal values to light', () => {
    for (const instance of JOURNAL_INSTANCES.filter((i) => i.legacyFormat)) {
      for (const bossKey of instance.source.bossKeys) {
        for (const mechanic of instance.source
          .view(bossKey, 'heroic')
          .phases.flatMap((p) => p.mechanics)) {
          expect(mechanic.normalValues, mechanic.id).toBeUndefined();
        }
      }
    }
  });
});

// ---- the catalog-wide audit ------------------------------------------------------

interface ReadLine {
  lines: string[];
}

/** What a player reads of one mechanic on one tier: its name, summary and
 *  response as printed, its fact chips, and the two-tier damage line's range. */
function readMechanic(
  instance: (typeof JOURNAL_INSTANCES)[number],
  mechanic: JournalMechanic,
  side: 'normal' | 'heroic',
): ReadLine {
  const values = pageValues(instance, mechanic.values, mechanic.percentValues);
  const range = mechanic.compare?.[side];
  return {
    lines: [
      t(mechanic.nameKey, values),
      t(mechanic.summaryKey, values),
      t(mechanic.responseKey, values),
      text(factsHtml(mechanic)),
      range ? `${range.min}|${range.max}` : '',
    ],
  };
}

describe('the Changed on Heroic mark across every journal instance', () => {
  const pages = JOURNAL_INSTANCES.flatMap((instance) =>
    instance.source.bossKeys.map((bossKey) => ({ instance, bossKey })),
  );

  it('audits every instance in the catalog', () => {
    expect(pages.length).toBeGreaterThan(0);
    const ids = new Set(JOURNAL_INSTANCES.map((i) => i.id));
    expect(ids.has(SMITH_HEART_DUNGEON)).toBe(true);
  });

  it.each(pages.map((p) => [`${p.instance.id} / ${p.bossKey}`, p] as const))(
    '%s: marked iff the Heroic text reads differently, and shows what moved',
    (_label, { instance, bossKey }) => {
      const normal = instance.source.view(bossKey, 'normal');
      const heroic = instance.source.view(bossKey, 'heroic');
      const normalMechanics = normal.phases.flatMap((p) => p.mechanics);
      const heroicMechanics = heroic.phases.flatMap((p) => p.mechanics);
      // The mark pairs the tiers by id: no page reuses one.
      expect(new Set(heroicMechanics.map((m) => m.id)).size).toBe(heroicMechanics.length);
      expect(new Set(normalMechanics.map((m) => m.id)).size).toBe(normalMechanics.length);
      // Normal never carries a tier mark, and never lights a value.
      for (const mechanic of normalMechanics) {
        expect(mechanic.marks, `${mechanic.id} on Normal`).toBeUndefined();
        expect(mechanicValueChanges(instance, mechanic, 'normal')).toEqual({});
      }
      const byId = new Map(normalMechanics.map((m) => [m.id, m]));
      for (const mechanic of heroicMechanics) {
        const before = byId.get(mechanic.id);
        if (!before) {
          expect(mechanic.marks, `${mechanic.id} is Heroic only`).toEqual(['heroicOnly']);
          continue;
        }
        const differs =
          JSON.stringify(readMechanic(instance, before, 'normal')) !==
          JSON.stringify(readMechanic(instance, mechanic, 'heroic'));
        expect(mechanic.marks?.includes('heroicChanged') ?? false, mechanic.id).toBe(differs);
        if (!differs) continue;
        // A marked line shows what moved: a lit number, its own Heroic words,
        // or the two-tier damage line.
        const lit =
          Object.keys(mechanicValueChanges(instance, mechanic, 'heroic')).length > 0 ||
          factsHtml(mechanic, 'heroic').includes('aj-heroic-value');
        const ownWords = [
          [before.nameKey, mechanic.nameKey],
          [before.summaryKey, mechanic.summaryKey],
          [before.responseKey, mechanic.responseKey],
        ].some(([a, b]) => englishTemplate(a) !== englishTemplate(b));
        const compareMoved =
          !!mechanic.compare &&
          JSON.stringify(mechanic.compare.normal) !== JSON.stringify(mechanic.compare.heroic);
        expect(lit || ownWords || compareMoved, `${mechanic.id} shows what changed`).toBe(true);
        // A lit number is printed in the Heroic render.
        if (lit) {
          const html = abilitiesHtml(instance, heroic, new Set(), mechanic.id, 'heroic');
          expect(
            host(html).querySelector(`[data-ability="${mechanic.id}"] .aj-heroic-value`),
          ).not.toBeNull();
        }
      }
    },
  );
});
