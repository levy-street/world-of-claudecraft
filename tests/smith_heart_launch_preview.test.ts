// The Smith's Heart's launch, previewed: everything authored ahead of the flip
// must switch on by itself the day SMITH_HEART_PLAYABLE turns true, with no
// further edit. This file re-imports the content with the flag forced true
// for every IMPORTER (content/smith_heart.ts's own uses, its door and Guide
// visibility, are untouched, so the world stays the shipped one) and checks
// each surface that reads the flag through an import: the Dungeon Finder
// rows, the door, the Weekly Vault's per-boss shelves. The closed state is
// pinned by tests/smith_heart_launch_guard.test.ts.
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/sim/content/smith_heart', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/sim/content/smith_heart')>()),
  SMITH_HEART_PLAYABLE: true,
}));

import { discordFeedDeed } from '../server/deeds_records';
import { DEEDS } from '../src/sim/content/deeds';
import { FINDER_ACTIVITIES, finderActivity } from '../src/sim/content/dungeon_finder';
import {
  RELIQUARY_HORIZON_WEAPON_SKINS,
  RELIQUARY_PAGES_BY_ID,
  reliquaryRelicSource,
} from '../src/sim/content/reliquary';
import {
  SMITH_HEART_COUNCIL,
  SMITH_HEART_DUNGEON,
  SMITH_HEART_FINAL_BOSS,
  SMITH_HEART_GUARDIANS,
  SMITH_HEART_PLAYABLE,
} from '../src/sim/content/smith_heart';
import {
  SMITH_HEART_FEAT_DEEDS,
  SMITH_HEART_FEAT_ORDER,
} from '../src/sim/content/smith_heart_rewards';
import { SMITHS_HEART_WEAPON_SKINS } from '../src/sim/content/weapon_skins';
import { BUILTIN_WORLD, DUNGEONS } from '../src/sim/data';
import { smithHeartEntryOpen } from '../src/sim/encounters/smith_heart/entry';
import { enterDungeon } from '../src/sim/instances/dungeons';
import { type InstanceSlot, type PlayerMeta, Sim } from '../src/sim/sim';
import type { Entity, WorldContent } from '../src/sim/types';
import {
  WEEKLY_BOSS_TABLES,
  weeklyBossLootPool,
  weeklyFinalBossOf,
} from '../src/sim/weekly_reward_tables';
import { WEEKLY_RAID_BOSSES } from '../src/sim/weekly_rewards';

const WORLD: WorldContent = { ...BUILTIN_WORLD, camps: [], npcs: {}, groundObjects: [] };
const WEEK = 7 * 24 * 60 * 60 * 1000;
const T0 = 2900 * WEEK + 2 * 24 * 60 * 60 * 1000;
const HEART_BOSSES = [
  SMITH_HEART_COUNCIL[0],
  SMITH_HEART_GUARDIANS.breath,
  SMITH_HEART_GUARDIANS.quench,
  SMITH_HEART_GUARDIANS.heat,
  SMITH_HEART_FINAL_BOSS,
];

function heroicRaid(): { sim: Sim; inst: InstanceSlot; pids: number[]; meta: PlayerMeta[] } {
  const sim = new Sim({
    seed: 11,
    playerClass: 'warrior',
    noPlayer: true,
    world: WORLD,
    devCommands: true,
    lockoutNowMs: () => T0,
    weeklyRaidResetMs: (now) => (Math.floor(now / WEEK) + 1) * WEEK,
  });
  const pids = ['Lead', 'Saved'].map((name) => sim.addPlayer('warrior', name));
  sim.partyInvite(pids[1], pids[0]);
  sim.partyAccept(pids[1]);
  sim.setDungeonDifficulty('heroic', pids[0]);
  for (const pid of pids) expect(enterDungeon(sim.ctx, SMITH_HEART_DUNGEON, pid)).toBe(true);
  const inst = sim.ctx.instances.find(
    (i) => i.dungeonId === SMITH_HEART_DUNGEON && i.partyKey !== null,
  ) as InstanceSlot;
  return { sim, inst, pids, meta: pids.map((pid) => sim.meta(pid) as PlayerMeta) };
}

describe("the Smith's Heart, the day it opens", () => {
  it('runs with the flag forced open for importers', () => {
    expect(SMITH_HEART_PLAYABLE).toBe(true);
  });

  it('the Dungeon Finder offers its two rows', () => {
    const heart = FINDER_ACTIVITIES.filter((a) => a.dungeonId === SMITH_HEART_DUNGEON);
    expect(heart.map((a) => a.id)).toEqual(['smith_heart_normal', 'smith_heart_heroic']);
    expect(finderActivity('smith_heart_heroic')?.encounters.map((e) => e.mobId)).toEqual(
      HEART_BOSSES,
    );
  });

  it('the Reliquary lists its five arms, each naming its own (now visible) feat deed', () => {
    const skins = SMITH_HEART_FEAT_ORDER.map((e) => SMITHS_HEART_WEAPON_SKINS[e]);
    expect(RELIQUARY_HORIZON_WEAPON_SKINS.slice(-5)).toEqual(skins);
    const page = RELIQUARY_PAGES_BY_ID.horizons_weapon_skins;
    for (const e of SMITH_HEART_FEAT_ORDER) {
      const relic = page.relics.find(
        (r) => r.kind === 'weapon_skin' && r.skinId === SMITHS_HEART_WEAPON_SKINS[e],
      );
      if (!relic) throw new Error(`no ${e} row`);
      const deedId = SMITH_HEART_FEAT_DEEDS[e];
      expect(reliquaryRelicSource(page, relic)).toEqual([{ sourceKind: 'deed', sourceId: deedId }]);
      // A hidden deed never enters the Reliquary: the flip unhides the feat with its row.
      expect(DEEDS[deedId].hidden, deedId).toBe(false);
    }
  });

  it("the Reliquary's charger slot names the meta deed as its door", () => {
    const page = RELIQUARY_PAGES_BY_ID.horizons_mounts;
    const relic = page.relics.find(
      (r) => r.kind === 'mount' && r.mountId === 'quarryheart_charger',
    );
    if (!relic) throw new Error('no charger row');
    expect(reliquaryRelicSource(page, relic)).toEqual([
      { sourceKind: 'deed', sourceId: 'dgn_heart_meta' },
    ]);
    expect(DEEDS.dgn_heart_meta.hidden).toBe(false);
  });

  it('its deeds unhide and its flawless title reaches the Discord feed', () => {
    for (const id of ['dgn_smith_heart_heroic', 'dgn_smith_heart_flawless'])
      expect(DEEDS[id].hidden, id).toBe(false);
    expect(discordFeedDeed('dgn_smith_heart_flawless')).toEqual({
      deedName: 'Whole Upon the Anvil',
      deedTitle: 'the Unshattered',
    });
    // A plain clear pays no title or border, so it never posts (the other raids' rule).
    expect(discordFeedDeed('dgn_smith_heart_heroic')).toBeNull();
  });

  it('its door lets players in without dev commands', () => {
    const sim = new Sim({ seed: 3, playerClass: 'warrior', noPlayer: true, world: WORLD });
    expect(sim.ctx.devCommands).toBe(false);
    expect(smithHeartEntryOpen(sim.ctx, SMITH_HEART_DUNGEON)).toBe(true);
  });

  it('the Weekly Vault gains one raid table per boss (the council under Hrothmar)', () => {
    expect(weeklyFinalBossOf(SMITH_HEART_DUNGEON)).toBe(SMITH_HEART_FINAL_BOSS);
    const tables = WEEKLY_BOSS_TABLES.filter((t) => t.dungeonId === SMITH_HEART_DUNGEON);
    expect(tables.map((t) => t.bossId)).toEqual(
      DUNGEONS[SMITH_HEART_DUNGEON].spawns
        .map((s) => s.mobId)
        .filter((id, i, all) => HEART_BOSSES.includes(id) && all.indexOf(id) === i),
    );
    expect(new Set(tables.map((t) => t.bossId))).toEqual(new Set(HEART_BOSSES));
    for (const t of tables) expect(t.category).toBe('raid');
    // No loot is designed yet, so every shelf is empty (and skipped) until it is.
    for (const id of HEART_BOSSES) {
      expect(weeklyBossLootPool(id, 'raid', 'warrior')).toEqual([]);
      expect(weeklyBossLootPool(id, 'raid_heroic', 'warrior')).toEqual([]);
    }
    // The per-room raid index is untouched: a per-boss raid pays per boss.
    expect(WEEKLY_RAID_BOSSES).not.toContain(SMITH_HEART_FINAL_BOSS);
  });

  it('a Heroic boss kill unlocks its shelf for the unsaved and credits the raid row once', () => {
    const { sim, inst, pids, meta } = heroicRaid();
    const breath = SMITH_HEART_GUARDIANS.breath;
    meta[1].raidLockouts.set(`${SMITH_HEART_DUNGEON}:${breath}:heroic`, T0 + WEEK);
    const index = DUNGEONS[SMITH_HEART_DUNGEON].spawns.findIndex((s) => s.mobId === breath);
    const boss = sim.ctx.entities.get(inst.mobIds[index]) as Entity;
    sim.ctx.handleDeath(boss, sim.ctx.entities.get(pids[0]) as Entity);
    expect(meta[0].weeklyRewards?.weeklyBossUnlocks?.[breath]).toBe(2);
    expect(meta[0].weeklyRewards?.bossUnlocks?.[breath]).toBe(2);
    expect(meta[0].weeklyRewards?.raidClears).toEqual([2]);
    // The saved raider: no shelf, no raid clear.
    expect(meta[1].weeklyRewards?.weeklyBossUnlocks?.[breath]).toBeUndefined();
    expect(meta[1].weeklyRewards?.raidClears ?? []).toEqual([]);
    // The per-room raid row's index never moves for the Heart.
    expect(meta[0].weeklyRewards?.raids).toEqual(WEEKLY_RAID_BOSSES.map(() => 0));
  });
});
