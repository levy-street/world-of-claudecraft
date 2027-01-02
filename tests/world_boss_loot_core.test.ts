// The mob inspect window's world boss table
// (src/ui/hud/mob_inspect/world_boss_loot_core.ts) against the PRODUCTION
// personal roller (rollWorldBossLoot), which differs from rollLoot: no coins,
// level-gated rows, and one gear item per player across every roll group.

import { describe, expect, it } from 'vitest';
import { ITEMS, MOBS } from '../src/sim/data';
import { createMob } from '../src/sim/entity';
import { Sim } from '../src/sim/sim';
import type { LootEntry } from '../src/sim/types';
import { rollWorldBossLoot } from '../src/sim/world_boss';
import { buildMobInspectModel } from '../src/ui/hud/mob_inspect';
import type { MobInspectLootTable } from '../src/ui/hud/mob_inspect/mob_inspect_view';
import { worldBossLootTable } from '../src/ui/hud/mob_inspect/world_boss_loot_core';
import { expectDefined } from './helpers/defined';
import { EMPTY_TEST_WORLD } from './sim_shared';

const WORLD_BOSSES = Object.values(MOBS).filter((m) => m.worldBoss);

function chances(table: MobInspectLootTable): Record<string, number> {
  return Object.fromEntries(table.groups.flatMap((g) => g.rows.map((r) => [r.itemId, r.chance])));
}

describe('worldBossLootTable', () => {
  const ENTRIES: LootEntry[] = [
    { copper: 1000, chance: 1 },
    { itemId: 'always', chance: 1 },
    { itemId: 'local', chance: 0.5, rollGroup: 'a', maxPlayerLevel: 13 },
    { itemId: 'gear', chance: 0.4, rollGroup: 'b' },
    { itemId: 'trinket', chance: 0.3, rollGroup: 'c' },
  ];

  it('pays no coins and scales each later group by the earlier groups missing', () => {
    const table = worldBossLootTable(ENTRIES, 13);
    expect(table.coins).toEqual([]);
    const c = chances(table);
    expect(c.always).toBe(1);
    expect(c.local).toBeCloseTo(0.5);
    expect(c.gear).toBeCloseTo(0.5 * 0.4);
    expect(c.trinket).toBeCloseTo(0.5 * 0.6 * 0.3);
  });

  it('drops a level-gated row past its level, which also frees the later groups', () => {
    const c = chances(worldBossLootTable(ENTRIES, 14));
    expect(c).not.toHaveProperty('local');
    expect(c.gear).toBeCloseTo(0.4);
    expect(c.trinket).toBeCloseTo(0.6 * 0.3);
  });

  it('puts every roll group in one exclusive box (one gear item per player)', () => {
    const boxes = worldBossLootTable(ENTRIES, 13).groups.filter((g) => g.exclusive);
    expect(boxes).toHaveLength(1);
    expect(boxes[0].rolls).toBe(1);
    expect(boxes[0].rows.map((r) => r.itemId)).toEqual(['local', 'gear', 'trinket']);
  });

  it('carries both ownership gates as the item that blocks the row', () => {
    const [group] = worldBossLootTable(
      [
        { itemId: 'self', chance: 1, unlessOwned: true },
        { itemId: 'token', chance: 1, unlessOwnedItem: 'prize' },
        { itemId: 'free', chance: 1 },
      ],
      20,
    ).groups;
    expect(group.rows.map((r) => r.unlessOwned)).toEqual(['self', 'prize', undefined]);
  });
});

describe('shipped world bosses', () => {
  it('has no class-locked row, the one roller rule the table does not model', () => {
    expect(WORLD_BOSSES.length).toBeGreaterThan(0);
    for (const boss of WORLD_BOSSES) {
      for (const e of boss.loot) {
        const def = e.itemId ? ITEMS[e.itemId] : undefined;
        expect(!!def?.soulbound && !!def.requiredClass?.length, `${boss.id} ${e.itemId}`).toBe(
          false,
        );
      }
    }
  });

  it.each(WORLD_BOSSES.flatMap((b) => [8, 20].map((level) => [b.id, level] as const)))(
    '%s at level %i matches what the production roller pays',
    (bossId, level) => {
      const sim = new Sim({
        seed: 11,
        playerClass: 'warrior',
        noPlayer: true,
        world: { ...EMPTY_TEST_WORLD, roads: [] },
      });
      const pid = sim.addPlayer('warrior', 'Alpha');
      expectDefined(sim.entities.get(pid)).level = level;
      const meta = expectDefined(sim.ctx.players.get(pid));
      const mob = createMob(9001, MOBS[bossId], MOBS[bossId].maxLevel, { x: 0, y: 0, z: 0 });
      const ROLLS = 20_000;
      const seen: Record<string, number> = {};
      for (let i = 0; i < ROLLS; i++) {
        mob.loot = null;
        rollWorldBossLoot(sim.ctx, mob, [meta]);
        for (const slot of (mob.loot as { items: { itemId: string }[] } | null)?.items ?? []) {
          seen[slot.itemId] = (seen[slot.itemId] ?? 0) + 1;
        }
      }
      const model = expectDefined(
        buildMobInspectModel({
          subject: { id: 9001, templateId: bossId, level: 20, maxHp: 1 },
          viewerLevel: level,
          info: null,
          pending: false,
        }),
      );
      expect(model.loot.coins).toEqual([]);
      const shown = chances(model.loot);
      expect(Object.keys(shown).sort()).toEqual(
        [...new Set([...Object.keys(seen), ...Object.keys(shown)])].sort(),
      );
      for (const [itemId, chance] of Object.entries(shown)) {
        expect(Math.abs((seen[itemId] ?? 0) / ROLLS - chance), itemId).toBeLessThan(0.012);
      }
    },
  );
});
