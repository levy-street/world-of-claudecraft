// Client re-localization for the English the ranked-rift boss kits emit
// (src/sim/rift/rift_boss_kit/, the sim stays language-agnostic): the boss cast-bar,
// aura and combat-log NAMES (RIFT_KIT_NAMES), the boss YELLS (kitYell) and the personal
// LOG lines. Each maps back to its sim.rift.kit.* catalog key by exact text.
//
// The name table is DERIVED from RIFT_KIT_NAMES (one English source), minus the two names
// the shared rift mechanic rows in sim_i18n.ts already translate (Chain Lightning and
// Undertow, both older template mechanics the new kits reuse by name). The yell and log
// tables are literals, pinned byte-for-byte against the kit sources by
// tests/rift_boss_kit_i18n.test.ts, which also asserts the catalog English equals them.
//
// Wired into the shared matchers rather than called by surfaces directly:
// localizeSimAuraName (cast bars, aura frames, the combat log's ability labels) asks
// localizeRiftKitName, and localizeSimText (system log lines and the yell fallback) asks
// localizeRiftKitText.

import { RIFT_KIT_NAMES } from '../sim/content/rift/rift_boss_kit_tuning';
import { type TranslationKey, t } from './i18n';

type RiftKitNameId = keyof typeof RIFT_KIT_NAMES;

/** The kit names whose translation lives in the shared rift mechanic rows instead. */
export const RIFT_KIT_NAMES_LOCALIZED_ELSEWHERE: ReadonlySet<RiftKitNameId> = new Set([
  'chain',
  'undertow',
]);

/** Boss yells: catalog leaf (sim.rift.kit.yell.*) -> the exact English the kit yells. */
export const RIFT_KIT_YELLS = {
  tideUndertow: 'The deep pulls you home!',
  tideCorruption: 'The abyss festers in you.',
  stormTether: 'Bound by the storm!',
  arcaneReflections: 'Face the void within you.',
  bruteDuel: 'You two! Fight for my amusement!',
  bruteChampion: 'Ha! A worthy champion. Come, then!',
  frostHeart: 'Carry my heart, if you can bear the cold.',
  venomAmbush: 'Look up, little flies.',
  venomThreads: 'Mind the silk.',
  necroSkeleton: 'Shed that tiresome flesh.',
  necroDivide: 'Half of you belong to me already.',
  emberEruption: 'The forge floor breaks!',
  bruteCharge: 'Nowhere to run!',
  bruteDazed: 'Graah! My head!',
  bruteSolo: 'Only one of you? No one to pit you against. Shame.',
  emberRain: 'Into the shelter, or burn!',
  bruteScorn: 'Cowards! You waste my time.',
} as const;

/** Personal log lines: catalog leaf (sim.rift.kit.log.*) -> the exact English. */
export const RIFT_KIT_LOGS = {
  corruptionMarked: 'Abyssal Corruption seeps into you. Purify it before it ruptures!',
  reflectionGroup:
    'Your reflection steps out of the void beside you. It takes half damage from you: trade targets with your allies!',
  reflectionSolo:
    'Your reflection steps out of the void beside you. Strike it down before it collapses into you!',
  duelDraw: 'The challenge ends in a draw.',
  duelWon: "You win the challenge! Champion's Fury burns in you.",
  softEnrage: 'The rift feeds its master. Rift Fury grows!',
  heartCarried: 'A Frozen Heart beats in your chest. Pass it on before it shatters!',
  skeletonCursed:
    'Your flesh falls away. Until the curse ends, use your bone bar: Claw the adds or wall an ally.',
  shadesMend: 'The Grave Shades sink into Ossenth and mend his bones.',
  corruptionRupture: 'The abyss ruptures inside you! Purify now or it will keep tearing at you.',
  duelSolo: "Riftsunder's Challenge needs two players in the room. Alone, you are spared the duel.",
  duelThrown: 'A thrown duel! You are both Humbled, and Durgan grows scornful.',
} as const;

/** The catalog key a kit name localizes through (null for the two owned elsewhere). */
export function riftKitNameKey(id: RiftKitNameId): TranslationKey | null {
  return RIFT_KIT_NAMES_LOCALIZED_ELSEWHERE.has(id)
    ? null
    : (`sim.rift.kit.name.${id}` as TranslationKey);
}

let nameMap: Map<string, TranslationKey> | null = null;
function names(): Map<string, TranslationKey> {
  if (!nameMap) {
    nameMap = new Map();
    for (const id of Object.keys(RIFT_KIT_NAMES) as RiftKitNameId[]) {
      const key = riftKitNameKey(id);
      if (key) nameMap.set(RIFT_KIT_NAMES[id], key);
    }
  }
  return nameMap;
}

let textMap: Map<string, TranslationKey> | null = null;
function texts(): Map<string, TranslationKey> {
  if (!textMap) {
    textMap = new Map();
    for (const [leaf, text] of Object.entries(RIFT_KIT_YELLS))
      textMap.set(text, `sim.rift.kit.yell.${leaf}` as TranslationKey);
    for (const [leaf, text] of Object.entries(RIFT_KIT_LOGS))
      textMap.set(text, `sim.rift.kit.log.${leaf}` as TranslationKey);
  }
  return textMap;
}

/** Localize a kit bar / aura / combat-log name, or null when it is not one. */
export function localizeRiftKitName(name: string): string | null {
  const key = names().get(name);
  return key ? t(key) : null;
}

/** Localize a kit yell or log line, or null when the text is not one. */
export function localizeRiftKitText(text: string): string | null {
  const key = texts().get(text);
  return key ? t(key) : null;
}
