import { describe, expect, it } from 'vitest';
import { decodeCraftingIdentity } from '../src/net/crafting_wire';
import { optimisticQuestState } from '../src/net/quest_state_optimistic';
import { RIFT_ESSENCE_ITEM_ID } from '../src/sim/content/rift/items';
import { MOBS, QUESTS } from '../src/sim/data';
import { createMob } from '../src/sim/entity';
import { bandForgeStepMet } from '../src/sim/rift/band_forge_quests';
import {
  BAND_FORGE_QUEST_IDS,
  BAND_QUEST_IDS,
  BAND_RECOVERY_QUEST_IDS,
} from '../src/sim/rift/band_quest_data';
import { awardRiftFirstClearRewards } from '../src/sim/rift/riftforged_rewards';
import { Sim } from '../src/sim/sim';
import type { RiftTier } from '../src/sim/types';
import { moveToRiftForge } from './helpers/rift_forge';

// Literal ids on purpose: these are saved on characters.
const PARTS: Record<RiftTier, string> = {
  C: 'riftforged_band_frame',
  B: 'rift_setting_b',
  A: 'rift_setting_a',
  S: 'rift_setting_s',
};
const RANKS = ['C', 'B', 'A', 'S'] as const;

function world() {
  const sim = new Sim({ seed: 42, playerClass: 'warrior', autoEquip: false });
  sim.targetEntity(moveToRiftForge(sim).id);
  sim.setPlayerLevel(20);
  return sim;
}

function win(sim: Sim, rank: RiftTier) {
  const boss = createMob(sim.nextId++, MOBS.rift_boss_frost, 23, { ...sim.player.pos });
  boss.dead = true;
  awardRiftFirstClearRewards(sim.ctx, boss, rank, [sim.playerId]);
}

function race(sim: Sim, rank: RiftTier) {
  sim.acceptQuest(BAND_QUEST_IDS[rank]);
  win(sim, rank);
  sim.turnInQuest(BAND_QUEST_IDS[rank]);
  expect(sim.questsDone.has(BAND_QUEST_IDS[rank])).toBe(true);
}

function forge(sim: Sim, rank: RiftTier) {
  expect(sim.riftBandForge(rank === 'C' ? { op: 'forge' } : { op: 'rankUp' })).toMatchObject({
    ok: true,
    rank,
  });
}

/** The Sim's answer, checked against what the online client derives. */
function state(sim: Sim, id: string) {
  const local = sim.questState(id);
  const band = decodeCraftingIdentity(sim.craftingIdentity).identity;
  expect(
    optimisticQuestState(
      id,
      sim.questLog,
      sim.questsDone,
      new Map(),
      sim.player.level,
      undefined,
      undefined,
      'warrior',
      band,
    ),
  ).toBe(local);
  return local;
}

const counts = (sim: Sim, id: string) => sim.questLog.get(id)?.counts;

describe('Riftforged Band crafting quests', () => {
  it('walks every rank from race to part to forge, in order', () => {
    const sim = world();
    for (const rank of RANKS) {
      const id = BAND_FORGE_QUEST_IDS[rank];
      expect(state(sim, id)).toBe('unavailable');
      race(sim, rank);
      expect(state(sim, id)).toBe('available');
      sim.acceptQuest(id);
      expect(counts(sim, id)).toEqual([0, 0]);

      sim.addItem(PARTS[rank], 1);
      expect(counts(sim, id)).toEqual([1, 0]);
      expect(state(sim, id)).toBe('active');

      forge(sim, rank);
      // The Forge consumed the part; its step must not fall back.
      expect(sim.countItem(PARTS[rank])).toBe(0);
      expect(counts(sim, id)).toEqual([1, 1]);
      expect(state(sim, id)).toBe('ready');

      sim.turnInQuest(id);
      expect(state(sim, id)).toBe('done');
    }
  });

  it('counts a part already in the bags at accept, and keeps the step after it is traded away', () => {
    const sim = world();
    race(sim, 'C');
    sim.addItem(PARTS.C, 1);
    const id = BAND_FORGE_QUEST_IDS.C;
    sim.acceptQuest(id);
    expect(counts(sim, id)).toEqual([1, 0]);
    sim.removeItem(PARTS.C, 1);
    expect(counts(sim, id)).toEqual([1, 0]);
    expect(state(sim, id)).toBe('active');
  });

  it('ignores the part for a different rank', () => {
    const sim = world();
    race(sim, 'C');
    sim.acceptQuest(BAND_FORGE_QUEST_IDS.C);
    for (const rank of ['B', 'A', 'S'] as const) sim.addItem(PARTS[rank], 1);
    expect(counts(sim, BAND_FORGE_QUEST_IDS.C)).toEqual([0, 0]);
  });

  it('never strands a player who forged first or abandoned a finished step', () => {
    const sim = world();
    race(sim, 'C');
    sim.addItem(PARTS.C, 1);
    forge(sim, 'C');
    const id = BAND_FORGE_QUEST_IDS.C;
    // Forging without the quest does not block the next race either.
    expect(state(sim, BAND_QUEST_IDS.B)).toBe('available');
    sim.acceptQuest(id);
    expect(state(sim, id)).toBe('ready');
    sim.abandonQuest(id);
    expect(state(sim, id)).toBe('available');
    sim.acceptQuest(id);
    sim.turnInQuest(id);
    expect(state(sim, id)).toBe('done');
  });

  it('recovering a lost lower ring does not finish the next rank', () => {
    const sim = world();
    race(sim, 'C');
    sim.addItem(PARTS.C, 1);
    forge(sim, 'C');
    race(sim, 'B');
    const id = BAND_FORGE_QUEST_IDS.B;
    sim.acceptQuest(id);
    sim.discardItem('riftforged_band', 1);
    expect(state(sim, id)).toBe('active');
    sim.acceptQuest(BAND_RECOVERY_QUEST_IDS.C);
    win(sim, 'C');
    sim.turnInQuest(BAND_RECOVERY_QUEST_IDS.C);
    sim.addItem(PARTS.C, 1);
    sim.addItem(RIFT_ESSENCE_ITEM_ID, 5);
    forge(sim, 'C');
    expect(counts(sim, id)).toEqual([0, 0]);
    sim.addItem(PARTS.B, 1);
    forge(sim, 'B');
    expect(state(sim, id)).toBe('ready');
  });

  it('keeps a half-finished step across a save and login', () => {
    const sim = world();
    race(sim, 'C');
    const id = BAND_FORGE_QUEST_IDS.C;
    sim.acceptQuest(id);
    sim.addItem(PARTS.C, 1);
    const saved = JSON.parse(JSON.stringify(sim.serializeCharacter(sim.playerId)));
    const again = new Sim({ seed: 42, playerClass: 'warrior', noPlayer: true, autoEquip: false });
    const pid = again.addPlayer('warrior', 'Rejoined', { state: saved });
    moveToRiftForge(again, pid);
    expect(again.players.get(pid)!.questLog.get(id)?.counts).toEqual([1, 0]);
    expect(again.riftBandForge({ op: 'forge' }, pid).ok).toBe(true);
    expect(again.questState(id, pid)).toBe('ready');
  });

  it('lets the owner of an S band from before any band quest finish all four', () => {
    const sim = world();
    for (const rank of RANKS) {
      race(sim, rank);
      sim.addItem(PARTS[rank], 1);
      forge(sim, rank);
    }
    const saved = JSON.parse(JSON.stringify(sim.serializeCharacter(sim.playerId)));
    delete saved.highestBandRank;
    saved.questsDone = [];
    const again = new Sim({ seed: 42, playerClass: 'warrior', noPlayer: true, autoEquip: false });
    const pid = again.addPlayer('warrior', 'Veteran', { state: saved });
    moveToRiftForge(again, pid);
    for (const rank of RANKS) {
      const id = BAND_FORGE_QUEST_IDS[rank];
      expect(again.questState(id, pid), rank).toBe('available');
      again.acceptQuest(id, pid);
      expect(again.questState(id, pid), rank).toBe('ready');
    }
  });

  it('pins the chain shape and ignores unrelated events', () => {
    expect(BAND_FORGE_QUEST_IDS).toEqual({
      C: 'q_band_forge_c',
      B: 'q_band_forge_b',
      A: 'q_band_forge_a',
      S: 'q_band_forge_s',
    });
    for (const rank of RANKS) {
      const quest = QUESTS[BAND_FORGE_QUEST_IDS[rank]];
      expect(quest.requiresQuest).toBe(BAND_QUEST_IDS[rank]);
      expect(quest.giverNpcId).toBe('riftwright_maelis');
      expect(quest.shareable).toBe(false);
    }
    expect(bandForgeStepMet('balgath_blinded', { highestBandRank: 'S' }, () => 1)).toBe(false);
  });
});
