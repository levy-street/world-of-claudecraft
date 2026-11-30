// Pure core (UI_PURE_CORES): what a journal mechanic reads differently on
// Heroic. Two decisions live here, both made on the text the player reads,
// never on the raw data behind it:
//  - the "Changed on Heroic" mark: a mechanic carries it only when its Heroic
//    text (name, summary, response, filled with the tier's formatted values,
//    plus the two-tier damage line) reads differently from its Normal text in
//    the English source. A value the templates never print, or two numbers
//    that format the same, never mark a line;
//  - the highlight: which printed placeholders moved, with both formatted
//    values, so the page can light the Heroic number and give the Normal one.
// DOM-free and world-free: values come in already formatted (the page's own
// formatter), the markup is journal_page_html.ts's.

import { formatNumber, type InterpolationValues, type SupportedLanguage } from '../i18n';
import { en } from '../i18n.resolved.generated/en';
import type { JournalMechanic, JournalPhase, JournalValues } from './journal_view';

/** A Heroic value and the Normal value it replaces, both formatted. */
export interface JournalValueChange {
  readonly normal: string;
  readonly heroic: string;
}

/** The printed placeholders that read differently on Heroic, by name. */
export type JournalValueChanges = Readonly<Record<string, JournalValueChange>>;

/** How a page formats its placeholder values (journal_page_html.ts pageValues). */
export type JournalValueFormatter = (
  values: JournalValues | undefined,
  percentValues: readonly string[] | undefined,
  lang?: SupportedLanguage,
) => InterpolationValues | undefined;

// The i18n runtime's own placeholder rule (interpolate in ../i18n.ts).
const PLACEHOLDER = /\{([A-Za-z0-9_]+)\}/g;

/** Locale-formatted placeholder values (percent style for the listed names):
 *  the data-as-code pages' format. */
export function formattedJournalValues(
  values: JournalValues | undefined,
  percentValues: readonly string[] = [],
  lang?: SupportedLanguage,
): InterpolationValues | undefined {
  if (!values) return undefined;
  return Object.fromEntries(
    Object.entries(values).map(([name, value]) => [
      name,
      formatNumber(
        value,
        percentValues.includes(name)
          ? { style: 'percent', maximumFractionDigits: 0 }
          : { maximumFractionDigits: 1 },
        lang,
      ),
    ]),
  );
}

/** The shipped raid guide's format: whole-number percents, the formatter's
 *  default precision for the rest. */
export function legacyJournalValues(
  values: JournalValues | undefined,
  percentValues: readonly string[] = [],
  lang?: SupportedLanguage,
): InterpolationValues | undefined {
  if (!values) return undefined;
  return Object.fromEntries(
    Object.entries(values).map(([name, value]) => [
      name,
      formatNumber(
        value,
        percentValues.includes(name) ? { style: 'percent', maximumFractionDigits: 0 } : undefined,
        lang,
      ),
    ]),
  );
}

/** A catalog key's English template, or null for a key the catalog lacks. */
export function englishTemplate(key: string): string | null {
  let current: unknown = en;
  for (const part of key.split('.')) {
    if (!current || typeof current !== 'object' || !(part in current)) return null;
    current = (current as Record<string, unknown>)[part];
  }
  return typeof current === 'string' ? current : null;
}

/** The placeholder names a template prints, in order of first appearance. */
export function templatePlaceholders(template: string | null): string[] {
  if (!template) return [];
  const names: string[] = [];
  for (const match of template.matchAll(PLACEHOLDER)) {
    if (!names.includes(match[1])) names.push(match[1]);
  }
  return names;
}

/** A template filled the way t() fills it (an unknown name stays as written). */
export function fillTemplate(template: string, values: InterpolationValues | undefined): string {
  if (!values) return template;
  return template.replace(PLACEHOLDER, (whole, name: string) => {
    const value = values[name];
    return value === undefined ? whole : String(value);
  });
}

/** The placeholders the templates print whose formatted value differs between
 *  the tiers, with both values. A name missing on either tier, or one no
 *  template prints, is never a change. */
export function heroicValueChanges(
  templates: readonly (string | null)[],
  normal: InterpolationValues | undefined,
  heroic: InterpolationValues | undefined,
): JournalValueChanges {
  const changes: Record<string, JournalValueChange> = {};
  if (!normal || !heroic) return changes;
  for (const name of templates.flatMap(templatePlaceholders)) {
    const before = normal[name];
    const after = heroic[name];
    if (before === undefined || after === undefined) continue;
    if (String(before) !== String(after)) {
      changes[name] = { normal: String(before), heroic: String(after) };
    }
  }
  return changes;
}

/** A mechanic's words on one tier: its keys in reading order and the tier's
 *  formatted values (English), plus any line printed from tier data alone. */
export interface JournalTierReading {
  readonly keys: readonly string[];
  readonly values: InterpolationValues | undefined;
  readonly extra?: readonly string[];
}

function readingText(reading: JournalTierReading): string[] {
  return [
    ...reading.keys.map((key) => fillTemplate(englishTemplate(key) ?? key, reading.values)),
    ...(reading.extra ?? []),
  ];
}

/** Whether a mechanic's Heroic text reads differently from its Normal text. */
export function readsDifferentlyOnHeroic(
  normal: JournalTierReading,
  heroic: JournalTierReading,
): boolean {
  const a = readingText(normal);
  const b = readingText(heroic);
  return a.length !== b.length || a.some((line, i) => line !== b[i]);
}

/** A mechanic's English reading on one tier, through the page's formatter. The
 *  two-tier damage line prints this tier's range from the shared compare. */
export function mechanicReading(
  mechanic: JournalMechanic,
  side: 'normal' | 'heroic',
  format: JournalValueFormatter,
): JournalTierReading {
  const range = mechanic.compare?.[side];
  return {
    keys: [mechanic.nameKey, mechanic.summaryKey, mechanic.responseKey],
    values: format(mechanic.values, mechanic.percentValues, 'en'),
    ...(range
      ? {
          extra: [
            `${formatNumber(range.min, undefined, 'en')}|${formatNumber(range.max, undefined, 'en')}`,
          ],
        }
      : {}),
  };
}

/** Whether two value bags hold any different number (a shared bag, as the
 *  shipped raid guide passes to both tiers, never does). */
function valuesDiffer(a: JournalValues | undefined, b: JournalValues | undefined): boolean {
  if (a === b) return false;
  const names = new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})]);
  return [...names].some((name) => a?.[name] !== b?.[name]);
}

/** The Heroic phases with their tier marks: a mechanic Normal lacks is
 *  Heroic only; one whose Heroic text reads differently is Changed on Heroic
 *  and carries its Normal values, so the page can show what moved. */
export function markHeroicPhases(
  normalPhases: readonly JournalPhase[],
  heroicPhases: readonly JournalPhase[],
  format: JournalValueFormatter,
): JournalPhase[] {
  const normalById = new Map<string, JournalMechanic>();
  for (const phase of normalPhases) {
    for (const mechanic of phase.mechanics) {
      if (!normalById.has(mechanic.id)) normalById.set(mechanic.id, mechanic);
    }
  }
  return heroicPhases.map((phase) => ({
    ...phase,
    mechanics: phase.mechanics.map((mechanic): JournalMechanic => {
      const { marks: _ignored, normalValues: _stale, ...bare } = mechanic;
      const normal = normalById.get(mechanic.id);
      if (!normal) return { ...bare, marks: ['heroicOnly'] };
      const changed = readsDifferentlyOnHeroic(
        mechanicReading(normal, 'normal', format),
        mechanicReading(mechanic, 'heroic', format),
      );
      if (!changed) return bare;
      // The Normal values ride along only when a number moved: a line whose
      // own Heroic words are the change has nothing to light.
      return {
        ...bare,
        marks: ['heroicChanged'],
        ...(normal.values && valuesDiffer(normal.values, mechanic.values)
          ? { normalValues: normal.values }
          : {}),
      };
    }),
  }));
}
