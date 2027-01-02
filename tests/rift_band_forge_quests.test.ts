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
import { RIFTFORGED_BAND_ITEM_ID } from '../src/sim/rift/riftforged_band';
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

  function login(state: unknown) {
    const sim = new Sim({ seed: 42, playerClass: 'warrior', noPlayer: true, autoEquip: false });
    const pid = sim.addPlayer('warrior', 'Veteran', {
      state: JSON.parse(JSON.stringify(state)),
    });
    return { sim, pid, meta: sim.players.get(pid)! };
  }

  /** A save with a band forged through `top` by a player who never saw these quests. */
  function legacySave(top: RiftTier) {
    const sim = world();
    for (const rank of RANKS) {
      race(sim, rank);
      sim.addItem(PARTS[rank], 1);
      forge(sim, rank);
      if (rank === top) break;
    }
    return sim.serializeCharacter(sim.playerId)!;
  }

  it.each([
    ['C', 2800, 1100],
    ['B', 7800, 3700],
    ['A', 13000, 6500],
    ['S', 18300, 31500],
  ] as const)('pays an existing rank %s owner once, on login', (top, xp, copper) => {
    const saved = legacySave(top);
    const first = login(saved);
    const forged = RANKS.slice(0, RANKS.indexOf(top) + 1);
    for (const rank of RANKS) {
      expect(first.meta.questsDone.has(BAND_FORGE_QUEST_IDS[rank]), rank).toBe(
        forged.includes(rank),
      );
    }
    expect(first.meta.questLog.size).toBe(0);
    expect(first.meta.lifetimeXp - saved.lifetimeXp!).toBe(xp);
    expect(first.meta.copper - saved.copper).toBe(copper);
    expect(first.meta.inventory).toHaveLength(saved.inventory.length);

    const second = login(first.sim.serializeCharacter(first.pid));
    expect(second.meta.copper).toBe(first.meta.copper);
    expect(second.meta.lifetimeXp).toBe(first.meta.lifetimeXp);
  });

  it('pays an owner whose save predates every band quest', () => {
    const saved = legacySave('S');
    delete saved.highestBandRank;
    saved.questsDone = [];
    const { meta } = login(saved);
    expect(meta.copper - saved.copper).toBe(31500);
    for (const rank of RANKS) expect(meta.questsDone.has(BAND_FORGE_QUEST_IDS[rank])).toBe(true);
  });

  it('pays an owner who has since lost the ring', () => {
    const saved = legacySave('A');
    saved.inventory = saved.inventory.filter((slot) => slot.itemId !== RIFTFORGED_BAND_ITEM_ID);
    const { meta } = login(saved);
    expect(meta.bandLost).toBe(true);
    expect(meta.copper - saved.copper).toBe(6500);
    expect(meta.lifetimeXp - saved.lifetimeXp!).toBe(13000);
    for (const rank of ['C', 'B', 'A'] as const) {
      expect(meta.questsDone.has(BAND_FORGE_QUEST_IDS[rank]), rank).toBe(true);
    }
  });

  it('leaves a forged quest still in the log for the player to hand in', () => {
    const sim = world();
    race(sim, 'C');
    const id = BAND_FORGE_QUEST_IDS.C;
    sim.acceptQuest(id);
    sim.addItem(PARTS.C, 1);
    forge(sim, 'C');
    const saved = sim.serializeCharacter(sim.playerId)!;
    const again = login(saved);
    expect(again.meta.copper).toBe(saved.copper);
    expect(again.sim.questState(id, again.pid)).toBe('ready');
    moveToRiftForge(again.sim, again.pid);
    again.sim.turnInQuest(id, again.pid);
    expect(again.meta.copper - saved.copper).toBe(1100);
  });

  it('pays nothing to a player who only won the race', () => {
    const sim = world();
    race(sim, 'C');
    const saved = sim.serializeCharacter(sim.playerId)!;
    const { meta } = login(saved);
    expect(meta.copper).toBe(saved.copper);
    expect(meta.questsDone.has(BAND_FORGE_QUEST_IDS.C)).toBe(false);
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
      expect(quest.choiceRewards ?? []).toEqual([]);
      expect(quest.itemRewards).toEqual({});
    }
    expect(bandForgeStepMet('balgath_blinded', { highestBandRank: 'S' }, () => 1)).toBe(false);
  });
});
