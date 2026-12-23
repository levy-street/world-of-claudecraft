// The rift chat lines name the boss that is really down there, with the mechanics he
// really has at that rank, and every client language can rebuild them.

import { afterEach, describe, expect, it } from 'vitest';
import { RIFT_BOSS_ALIASES } from '../src/sim/content/rift/rift_boss_aliases';
import { RIFT_KIT_BOSSES } from '../src/sim/content/rift/rift_boss_kit_tuning';
import { RIFT_BOSS_MECHANICS } from '../src/sim/content/rift/rift_boss_mechanics';
import { BUILTIN_WORLD, MOBS } from '../src/sim/data';
import { riftBossConcept, riftBossMechanicLabels } from '../src/sim/rift/boss_announcement';
import { loadRiftWorldState, serializeRiftWorldState } from '../src/sim/rift/persistence';
import { spawnNaturalRiftPortal } from '../src/sim/rift/portals';
import { RIFT_RANK_BASE_LEVEL } from '../src/sim/rift/ranks';
import { RIFT_KIT_MECHANICS } from '../src/sim/rift/rift_boss_kit/kit';
import { generateRiftFloor } from '../src/sim/rift/rift_gen';
import type { RiftUpgradeManifest } from '../src/sim/rift/types';
import { buildHeuristicRiftUpgrade, buildRiftDungeonDraft } from '../src/sim/rift/upgrader_draft';
import { Sim } from '../src/sim/sim';
import { ensureLocaleLoaded, setLanguage } from '../src/ui/i18n';
import { localizeSimText } from '../src/ui/sim_i18n';

const KIT_IDS = Object.keys(RIFT_KIT_BOSSES) as Array<keyof typeof RIFT_KIT_BOSSES>;
const RANK_LEVELS = Object.values(RIFT_RANK_BASE_LEVEL);

/** One manifest per (final boss, rank), so every boss line the realm can print is here. */
const MANIFESTS = (() => {
  const out = new Map<string, { seed: number; level: number; manifest: RiftUpgradeManifest }>();
  for (const level of RANK_LEVELS) {
    for (let seed = 1; seed <= 200; seed++) {
      if (KIT_IDS.every((id) => out.has(`${id}@${level}`)) && out.has(`rift_boss_pitlord@${level}`))
        break;
      const manifest = buildHeuristicRiftUpgrade(buildRiftDungeonDraft(seed * 48271, level));
      if (!manifest) continue;
      const id = `${manifest.boss.templateId}@${level}`;
      if (!out.has(id)) out.set(id, { seed: seed * 48271, level, manifest });
    }
  }
  return out;
})();

/** Everything runs.ts can log from a manifest. */
function lines(m: RiftUpgradeManifest): string[] {
  return [
    `${m.synopsis} ${m.floors[0].environmentalDetails[0]}`,
    ...m.floors.map((f) => f.environmentalDetails[0]),
    m.boss.concept,
  ];
}

afterEach(() => setLanguage('en'));

describe('the announced rift boss is the boss that spawns', () => {
  it('covers every kit boss at every rank', () => {
    for (const id of KIT_IDS)
      for (const level of RANK_LEVELS) expect(MANIFESTS.has(`${id}@${level}`)).toBe(true);
  });

  it('names him by his rift name and never by the hoard name', () => {
    for (const { seed, level, manifest } of MANIFESTS.values()) {
      const floor = generateRiftFloor(seed, level, manifest.floors.length - 1, manifest);
      const boss = floor.spawns.find((spawn) => spawn.boss)!;
      expect(manifest.boss.templateId).toBe(boss.templateId);
      const alias = RIFT_BOSS_ALIASES[boss.templateId as keyof typeof RIFT_BOSS_ALIASES];
      const shown = alias ?? MOBS[boss.templateId].name;
      for (const text of [manifest.synopsis, manifest.boss.concept, manifest.lore[1]]) {
        expect(text).toContain(shown);
        if (alias) expect(text).not.toContain(MOBS[boss.templateId].name);
      }
      expect(manifest.boss.name).toBe(shown);
    }
  });
});

describe('the announced mechanics', () => {
  it('mirrors the live kit table key for key and slot for slot', () => {
    for (const kit of Object.values(RIFT_KIT_BOSSES)) {
      expect(RIFT_BOSS_MECHANICS[kit].map(({ key, slot }) => ({ key, slot }))).toEqual(
        RIFT_KIT_MECHANICS[kit].map(({ key, slot }) => ({ key, slot })),
      );
    }
  });

  it('lists only what the rank opens, plus the abilities the kit leaves on', () => {
    expect(riftBossMechanicLabels('rift_boss_frost', RIFT_RANK_BASE_LEVEL.C)).toEqual([
      'Frozen Heart',
      'enrage',
    ]);
    expect(riftBossMechanicLabels('rift_boss_frost', RIFT_RANK_BASE_LEVEL.B)).toEqual([
      'Frozen Heart',
      'Frozen Echo',
      'enrage',
    ]);
    expect(riftBossMechanicLabels('rift_boss_brute', RIFT_RANK_BASE_LEVEL.S)).toEqual([
      "Riftsunder's Challenge",
      'Riftsunder Charge',
      'enrage',
      'a rampage',
      'cleaving strikes',
    ]);
    // His template still carries a shove, but the kit switches it off.
    expect(riftBossMechanicLabels('rift_boss_storm', RIFT_RANK_BASE_LEVEL.B)).toEqual([
      'Chain Lightning',
      'Lightning Tether',
      'Skyfall',
      'enrage',
    ]);
  });

  it('leaves the Infernal Citadel boss on his own full kit', () => {
    expect(riftBossConcept('rift_boss_pitlord', RIFT_RANK_BASE_LEVEL.C)).toBe(
      'Azgorath, Lord of the Pit is a boss shaped by unstable Rift energy, drawn from the demon lineage. The climax brings area pulses, a devastating cast, summoned adds, enrage, a ground stomp, and knockback.',
    );
  });
});

describe('a rift saved before the rename', () => {
  function savedWithOldText(upgradeStatus: 'heuristic' | 'ready') {
    const make = () =>
      new Sim({
        seed: 44221,
        playerClass: 'warrior',
        noPlayer: true,
        riftPortals: true,
        world: { ...BUILTIN_WORLD, camps: [], npcs: {}, groundObjects: [] },
      });
    const source = make();
    expect(spawnNaturalRiftPortal(source.ctx, 0)).toBe(true);
    const now = 1_800_000_000_000;
    const save = structuredClone(serializeRiftWorldState(source.ctx, now));
    const fresh = structuredClone(save.events[0].upgrade!);
    save.events[0].upgradeStatus = upgradeStatus;
    save.events[0].upgrade!.synopsis = 'OLD SYNOPSIS';
    save.events[0].upgrade!.boss.concept = 'OLD CONCEPT';
    save.events[0].upgrade!.boss.name = 'OLD NAME';
    const restored = make();
    expect(loadRiftWorldState(restored.ctx, save, now + 60_000)).toBe(1);
    return { fresh, upgrade: restored.riftEvents[0].upgrade! };
  }

  it('is re-worded on load', () => {
    const { fresh, upgrade } = savedWithOldText('heuristic');
    expect(upgrade).toEqual(fresh);
  });

  it('keeps an authored (ready) upgrade exactly as written', () => {
    const { upgrade } = savedWithOldText('ready');
    expect(upgrade.synopsis).toBe('OLD SYNOPSIS');
    expect(upgrade.boss.concept).toBe('OLD CONCEPT');
  });
});

describe('localizing the rift boss lines', () => {
  it('rebuilds the exact English in English', () => {
    for (const { manifest } of MANIFESTS.values())
      for (const line of lines(manifest)) expect(localizeSimText(line)).toBe(line);
  });

  it.each(['zh_CN', 'zh_TW', 'ja_JP', 'ko_KR', 'ru_RU'] as const)(
    'leaves no English behind in %s',
    async (locale) => {
      await ensureLocaleLoaded(locale);
      setLanguage(locale);
      for (const { manifest } of MANIFESTS.values())
        for (const line of lines(manifest)) {
          const localized = localizeSimText(line);
          expect(localized, line).not.toBeNull();
          expect(localized, line).not.toMatch(/[A-Za-z]{3,}/);
        }
    },
  );

  it('leaves authored prose it does not know alone', () => {
    expect(
      localizeSimText('A 3-stage descent whose environments converge on Mavrok. Beware.'),
    ).toBe(null);
  });
});
