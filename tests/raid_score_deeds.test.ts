// The raid title chain: five Book of Deeds rungs on the raid leaderboard's
// Raid Score (src/sim/raid_board.ts). Pins the content rows, the 'raidScore'
// trigger's reading (the same number the board ranks by, heroic weighted),
// its narrow dirty key, the real kill-credit path granting on that tick, the
// retro credit for kills recorded before the chain, and the Book progress bar.

import { describe, expect, it } from 'vitest';
import { DEED_ORDER, DEEDS } from '../src/sim/content/deeds';
import {
  checkDeedTrigger,
  narrowKeysForTrigger,
  onDungeonFinalBossKilledForDeeds,
} from '../src/sim/deeds';
import { RAID_HEROIC_WEIGHT, raidScoreFromRecord } from '../src/sim/raid_board';
import type { InstanceSlot } from '../src/sim/sim';
import { Sim } from '../src/sim/sim';
import type { Entity } from '../src/sim/types';
import { deedProgress } from '../src/ui/deeds_view';
import { DEED_ART_PENDING } from '../src/ui/icons';

const CHAIN = [
  { id: 'dgn_raid_score_10', score: 10, name: 'Raider', renown: 5 },
  { id: 'dgn_raid_score_25', score: 25, name: 'Stalwart', renown: 10 },
  { id: 'dgn_raid_score_50', score: 50, name: 'Steadfast', renown: 10 },
  { id: 'dgn_raid_score_100', score: 100, name: 'Fearless', renown: 25 },
  { id: 'dgn_raid_score_250', score: 250, name: 'Unvanquished', renown: 50 },
] as const;

function makeSim(): Sim {
  return new Sim({ seed: 7, playerClass: 'warrior', autoEquip: false });
}

function primary(sim: Sim) {
  return { meta: sim.players.get(sim.playerId)!, e: sim.entities.get(sim.playerId)! };
}

describe('raid title chain content', () => {
  it('ships the five rungs with their thresholds, Renown and bare titles', () => {
    // The descriptions (and their locale fills) spell the heroic weight as 3:
    // change RAID_HEROIC_WEIGHT and they must be re-authored in the same change.
    expect(RAID_HEROIC_WEIGHT).toBe(3);
    for (const row of CHAIN) {
      const def = DEEDS[row.id];
      expect(def, row.id).toBeDefined();
      expect(def.name).toBe(row.name);
      expect(def.category).toBe('dungeon');
      expect(def.renown).toBe(row.renown);
      expect(def.trigger).toEqual({ kind: 'raidScore', score: row.score });
      expect(def.reward).toEqual({ kind: 'title', text: row.name });
      expect(def.hidden).toBeUndefined();
      expect(def.feat).toBeUndefined();
      expect(def.desc).toBe(
        `Earn a Raid Score of ${row.score}. Every raid boss kill scores 1 point, and a Heroic kill scores 3.`,
      );
    }
  });

  it('appends the chain at the tail of DEED_ORDER, in rung order', () => {
    expect(DEED_ORDER.slice(-CHAIN.length)).toEqual(CHAIN.map((r) => r.id));
  });

  it('rides the category crest on the art-pending ledger', () => {
    for (const row of CHAIN) expect(DEED_ART_PENDING.has(row.id), row.id).toBe(true);
  });
});

describe("the 'raidScore' trigger", () => {
  it('reads the board score: heroic kills weigh 3, non-raid clears never count', () => {
    const sim = makeSim();
    const { meta, e } = primary(sim);
    const trigger = { kind: 'raidScore', score: 10 } as const;
    // A dungeon (not raid) clear pile scores nothing.
    meta.deedStats.dungeonClears.hollow_crypt = 40;
    meta.deedStats.dungeonClears['hollow_crypt:heroic'] = 40;
    expect(checkDeedTrigger(meta, e, trigger)).toBe(false);
    // 4 normal + 2 heroic across two raid rooms = 4 + 6 = 10.
    meta.deedStats.dungeonClears.nythraxis_boss_arena = 3;
    meta.deedStats.dungeonClears.ignivar_inner_crucible = 1;
    meta.deedStats.dungeonClears['ignivar_raid_arena:heroic'] = 1;
    expect(raidScoreFromRecord(meta.deedStats.dungeonClears)).toBe(7);
    expect(checkDeedTrigger(meta, e, trigger)).toBe(false);
    meta.deedStats.dungeonClears['nythraxis_boss_arena:heroic'] = 1;
    expect(raidScoreFromRecord(meta.deedStats.dungeonClears)).toBe(10);
    expect(checkDeedTrigger(meta, e, trigger)).toBe(true);
    expect(checkDeedTrigger(meta, e, { kind: 'raidScore', score: 11 })).toBe(false);
  });

  it('subscribes to the dungeonClears narrow key the clear helper marks', () => {
    expect(narrowKeysForTrigger({ kind: 'raidScore', score: 10 })).toEqual(['dungeonClears']);
  });

  it('a real raid boss kill credit crossing a rung grants it on that tick', () => {
    const sim = makeSim();
    const { meta } = primary(sim);
    meta.deedStats.dungeonClears['ignivar_raid_arena:heroic'] = 3; // score 9
    sim.ctx.markDeedsDirty(meta.entityId);
    sim.tick();
    expect(meta.deedsEarned.has('dgn_raid_score_10')).toBe(false);
    const boss = { templateId: 'varkhul_forgefather_of_the_last_flame' } as Entity;
    onDungeonFinalBossKilledForDeeds(sim.ctx, boss, undefined, [meta]);
    expect(meta.deedStats.dungeonClears.ignivar_inner_crucible).toBe(1);
    sim.tick();
    expect(meta.deedsEarned.has('dgn_raid_score_10')).toBe(true);
    expect(meta.deedsEarned.has('dgn_raid_score_25')).toBe(false);
  });

  it('a heroic raid kill adds 3 to the score', () => {
    const sim = makeSim();
    const { meta } = primary(sim);
    meta.deedStats.dungeonClears.nythraxis_boss_arena = 7; // score 7
    const boss = { templateId: 'nythraxis_scourge_of_thornpeak' } as Entity;
    const heroicInst = { difficulty: 'heroic' } as InstanceSlot;
    onDungeonFinalBossKilledForDeeds(sim.ctx, boss, heroicInst, [meta]);
    expect(raidScoreFromRecord(meta.deedStats.dungeonClears)).toBe(10);
    sim.tick();
    expect(meta.deedsEarned.has('dgn_raid_score_10')).toBe(true);
  });

  it('kills recorded before the chain existed earn every rung they cover on a full pass', () => {
    const sim = makeSim();
    const { meta } = primary(sim);
    meta.deedStats.dungeonClears['nythraxis_boss_arena:heroic'] = 20; // score 60
    sim.ctx.markDeedsDirty(meta.entityId);
    sim.tick();
    expect(meta.deedsEarned.has('dgn_raid_score_10')).toBe(true);
    expect(meta.deedsEarned.has('dgn_raid_score_25')).toBe(true);
    expect(meta.deedsEarned.has('dgn_raid_score_50')).toBe(true);
    expect(meta.deedsEarned.has('dgn_raid_score_100')).toBe(false);
    expect(meta.deedsEarned.has('dgn_raid_score_250')).toBe(false);
  });

  it('the Book of Deeds progress bar shows the same score, clamped to the rung', () => {
    const stats = {
      counters: {},
      itemsDiscovered: new Set<string>(),
      visited: new Set<string>(),
      dungeonClears: { nythraxis_boss_arena: 4, 'ignivar_raid_arena:heroic': 2, hollow_crypt: 9 },
    } as never;
    expect(deedProgress({ kind: 'raidScore', score: 25 }, stats)).toEqual({
      current: 10,
      target: 25,
    });
    expect(deedProgress({ kind: 'raidScore', score: 10 }, stats)).toEqual({
      current: 10,
      target: 10,
    });
    expect(deedProgress({ kind: 'raidScore', score: 5 }, stats)).toEqual({
      current: 5,
      target: 5,
    });
  });
});
