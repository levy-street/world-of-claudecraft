// The ranked-rift boss kits' player text (src/ui/rift_boss_kit_i18n.ts): every name the
// kits put on a bar, an aura or a log line, every yell and every personal log line has a
// catalog row whose English is the sim's literal, and the shared matchers route each one.
// The literal tables are pinned against the kit SOURCES, so a reworded sim line fails here
// instead of silently shipping English to every locale.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { RIFT_KIT_NAMES } from '../src/sim/content/rift/rift_boss_kit_tuning';
import { ensureLocaleLoaded, setLanguage, t } from '../src/ui/i18n';
import {
  localizeRiftKitName,
  localizeRiftKitText,
  RIFT_KIT_LOGS,
  RIFT_KIT_NAMES_LOCALIZED_ELSEWHERE,
  RIFT_KIT_YELLS,
  riftKitNameKey,
} from '../src/ui/rift_boss_kit_i18n';
import { localizeSimAuraName, localizeSimText } from '../src/ui/sim_i18n';

const KIT_DIR = join(__dirname, '..', 'src', 'sim', 'rift', 'rift_boss_kit');
const kitSource = readdirSync(KIT_DIR)
  .filter((f) => f.endsWith('.ts'))
  .map((f) => readFileSync(join(KIT_DIR, f), 'utf8'))
  .join('\n');

/** Every string literal the kits hand to kitYell or emit as a log `text:`. */
function kitLiterals(): { yells: string[]; logs: string[] } {
  const unq = (raw: string) => raw.slice(1, -1).replace(/\\'/g, "'");
  const yells = [
    ...kitSource.matchAll(/kitYell\(\s*ctx,\s*\w+,\s*('(?:[^'\\]|\\.)*'|"[^"]*")/g),
  ].map((m) => unq(m[1]));
  const logs = [...kitSource.matchAll(/text:\s*('(?:[^'\\]|\\.)*'|"[^"]*")/g)].map((m) =>
    unq(m[1]),
  );
  return { yells, logs };
}

afterEach(() => setLanguage('en'));

type NameId = keyof typeof RIFT_KIT_NAMES;

describe('rift boss kit i18n', () => {
  it('the yell and log tables are exactly the literals the kit sources emit', () => {
    const { yells, logs } = kitLiterals();
    expect(yells.length).toBeGreaterThan(0);
    expect(logs.length).toBeGreaterThan(0);
    expect([...new Set(yells)].sort()).toEqual(Object.values(RIFT_KIT_YELLS).sort());
    expect([...new Set(logs)].sort()).toEqual(Object.values(RIFT_KIT_LOGS).sort());
  });

  it('every catalog row reads the sim English byte for byte', () => {
    for (const [leaf, text] of Object.entries(RIFT_KIT_YELLS))
      expect(t(`sim.rift.kit.yell.${leaf}` as never)).toBe(text);
    for (const [leaf, text] of Object.entries(RIFT_KIT_LOGS))
      expect(t(`sim.rift.kit.log.${leaf}` as never)).toBe(text);
    for (const id of Object.keys(RIFT_KIT_NAMES) as NameId[]) {
      const key = riftKitNameKey(id);
      if (key) expect(t(key)).toBe(RIFT_KIT_NAMES[id]);
    }
  });

  it('every kit name localizes through the shared aura-name matcher (cast bars, auras, log)', () => {
    for (const id of Object.keys(RIFT_KIT_NAMES) as NameId[]) {
      const name = RIFT_KIT_NAMES[id];
      // The two shared mechanic names localize through their older rows; the rest here.
      expect(localizeSimAuraName(name), id).not.toBeNull();
      if (!RIFT_KIT_NAMES_LOCALIZED_ELSEWHERE.has(id)) expect(localizeRiftKitName(name)).toBe(name);
    }
    expect(localizeRiftKitName('Fireball')).toBeNull();
  });

  it('every yell and log line localizes through localizeSimText', () => {
    for (const text of [...Object.values(RIFT_KIT_YELLS), ...Object.values(RIFT_KIT_LOGS)]) {
      expect(localizeRiftKitText(text)).toBe(text);
      expect(localizeSimText(text)).toBe(text);
    }
    expect(localizeRiftKitText('Hello there.')).toBeNull();
  });

  describe('in a non-Latin locale', () => {
    beforeAll(async () => {
      await ensureLocaleLoaded('ja_JP');
    });

    it('names, yells and log lines all leave English behind', () => {
      setLanguage('ja_JP');
      for (const id of Object.keys(RIFT_KIT_NAMES) as NameId[]) {
        const out = localizeSimAuraName(RIFT_KIT_NAMES[id]);
        expect(out, id).not.toBe(RIFT_KIT_NAMES[id]);
      }
      for (const text of [...Object.values(RIFT_KIT_YELLS), ...Object.values(RIFT_KIT_LOGS)]) {
        expect(localizeSimText(text), text).not.toBe(text);
      }
    });
  });
});
