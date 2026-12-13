import { describe, expect, it } from 'vitest';
import { decodeCraftingIdentity } from '../src/net/crafting_wire';
import { optimisticQuestState } from '../src/net/quest_state_optimistic';
import { bagCapacity } from '../src/sim/bags';
import { RIFT_SPOILS_LETTER } from '../src/sim/content/letters';
import { RIFT_ESSENCE_ITEM_ID } from '../src/sim/content/rift/items';
import { MOBS } from '../src/sim/data';
import { createMob } from '../src/sim/entity';
import {
  BAND_QUEST_IDS,
  BAND_RECOVERY_QUEST_IDS,
  RIFT_CORE_IDS,
} from '../src/sim/rift/band_quest_data';
import { heldRiftBand } from '../src/sim/rift/band_quests';
import {
  RIFTFORGED_BAND_ITEM_ID as BAND,
  RIFTFORGED_BAND_FRAME_ITEM_ID as FRAME,
  RIFT_SETTING_ITEM_IDS,
} from '../src/sim/rift/riftforged_band';
import { awardRiftFirstClearRewards } from '../src/sim/rift/riftforged_rewards';
import { Sim } from '../src/sim/sim';
import type { RiftTier } from '../src/sim/types';
import { moveToRiftForge } from './helpers/rift_forge';

function world() {
  const sim = new Sim({ seed: 42, playerClass: 'warrior', autoEquip: false });
  const npc = moveToRiftForge(sim);
  sim.targetEntity(npc.id);
  sim.setPlayerLevel(20);
  return sim;
}

function win(sim: Sim, rank: RiftTier, winners: number[] = [sim.playerId]) {
  const boss = createMob(sim.nextId++, MOBS.rift_boss_frost, 23, { ...sim.player.pos });
  boss.dead = true;
  awardRiftFirstClearRewards(sim.ctx, boss, rank, winners);
}

function rejoin(sim: Sim, legacy = false) {
  const state = sim.serializeCharacter(sim.playerId)!;
  if (legacy) {
    delete state.highestBandRank;
    state.questsDone = [];
  }
  const restored = new Sim({ seed: 42, playerClass: 'warrior', noPlayer: true, autoEquip: false });
  const pid = restored.addPlayer('warrior', 'Rejoined', { state });
  moveToRiftForge(restored, pid);
  return { sim: restored, pid, meta: restored.players.get(pid)! };
}

function expectState(sim: Sim, id: string, state: string) {
  expect(sim.questState(id)).toBe(state);
  const view = decodeCraftingIdentity(sim.craftingIdentity).identity;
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
      view,
    ),
  ).toBe(state);
}

function forgeThrough(sim: Sim, target: RiftTier) {
  for (const rank of ['C', 'B', 'A', 'S'] as const) {
    const id = BAND_QUEST_IDS[rank];
    expectState(sim, id, 'available');
    sim.acceptQuest(id);
    win(sim, rank);
    expectState(sim, id, 'ready');
    expect(sim.countItem(RIFT_CORE_IDS[rank])).toBe(0);
    sim.turnInQuest(id);
    expect(sim.countItem(RIFT_CORE_IDS[rank])).toBe(1);
    for (const follow of Object.values(BAND_QUEST_IDS))
      expect(sim.questState(follow)).not.toBe('available');
    sim.addItem(rank === 'C' ? FRAME : RIFT_SETTING_ITEM_IDS[rank], 1);
    expect(sim.riftBandForge(rank === 'C' ? { op: 'forge' } : { op: 'rankUp' })).toMatchObject({
      ok: true,
      rank,
    });
    expect(sim.countItem(RIFT_CORE_IDS[rank])).toBe(0);
    expect(sim.craftingIdentity.highestBandRank).toBe(rank);
    expectState(sim, BAND_RECOVERY_QUEST_IDS[rank], 'unavailable');
    if (rank === target) break;
  }
}

describe('Riftwright Maelis', () => {
  it('gates trial credit by level, exact race, eligibility and winning party', () => {
    const sim = world();
    sim.setPlayerLevel(19);
    const id = BAND_QUEST_IDS.C;
    expectState(sim, id, 'unavailable');
    sim.setPlayerLevel(20);
    win(sim, 'C');
    sim.acceptQuest(id);
    const friend = sim.addPlayer('mage', 'Farah');
    sim.setPlayerLevel(20, friend);
    moveToRiftForge(sim, friend);
    sim.acceptQuest(id, friend);
    win(sim, 'B', [sim.playerId, friend]);
    expectState(sim, id, 'active');
    expect(sim.questState(id, friend)).toBe('active');
    win(sim, 'C', [sim.playerId, friend]);
    expectState(sim, id, 'ready');
    expect(sim.questState(id, friend)).toBe('ready');
    sim.turnInQuest(id, friend);
    expect(sim.countItem('rift_core', friend)).toBe(1);
    expect(sim.countItem('rift_core')).toBe(0);
  });

  it('honours a pre-existing Core without duplicating it or bypassing quest credit', () => {
    const sim = world();
    sim.addItem('rift_core', 1);
    sim.addItem(FRAME, 1);
    expect(sim.riftBandForge({ op: 'forge' }).ok).toBe(false);
    sim.acceptQuest(BAND_QUEST_IDS.C);
    win(sim, 'C');
    sim.turnInQuest(BAND_QUEST_IDS.C);
    expectState(sim, BAND_QUEST_IDS.C, 'done');
    expect(sim.countItem('rift_core')).toBe(1);
    expect(sim.riftBandForge({ op: 'forge' }).ok).toBe(true);
  });

  it('withholds a replacement for Cores stored in the bank and mailbox', () => {
    const sim = world();
    const meta = sim.players.get(sim.playerId)!;
    sim.acceptQuest(BAND_QUEST_IDS.C);
    win(sim, 'C');
    sim.turnInQuest(BAND_QUEST_IDS.C);
    sim.discardItem('rift_core', 1);
    meta.bank.inventory.push({ itemId: 'rift_core', count: 1 });
    sim.interact();
    expect(sim.countItem('rift_core')).toBe(0);
    meta.bank.inventory.pop();
    sim.ctx.mailAuthoredLetter(meta, {
      ...RIFT_SPOILS_LETTER,
      items: [{ itemId: 'rift_core', count: 1 }],
    });
    sim.interact();
    expect(sim.countItem('rift_core')).toBe(0);
    expect(sim.ctx.mailboxHoldsItem(meta, 'rift_core')).toBe(true);
  });

  it('only reissues unspent Cores, respecting bag capacity', () => {
    const sim = world();
    const meta = sim.players.get(sim.playerId)!;
    sim.acceptQuest(BAND_QUEST_IDS.C);
    win(sim, 'C');
    sim.turnInQuest(BAND_QUEST_IDS.C);
    sim.discardItem('rift_core', 1);
    const size = meta.inventory.length;
    while (meta.inventory.length < bagCapacity(meta.bags))
      meta.inventory.push({ itemId: FRAME, count: 1 });
    sim.interact();
    expect(sim.countItem('rift_core')).toBe(0);
    meta.inventory.length = size;
    sim.interact();
    sim.interact();
    expect(sim.countItem('rift_core')).toBe(1);
    sim.addItem(FRAME, 1);
    sim.riftBandForge({ op: 'forge' });
    sim.interact();
    expect(sim.countItem('rift_core')).toBe(0);
  });

  it('credits the matching trial when recovery and an upgrade are both active', () => {
    const sim = world();
    forgeThrough(sim, 'C');
    sim.acceptQuest(BAND_QUEST_IDS.B);
    sim.discardItem(BAND, 1);
    sim.acceptQuest(BAND_RECOVERY_QUEST_IDS.C);
    win(sim, 'B');
    expectState(sim, BAND_QUEST_IDS.B, 'ready');
    expectState(sim, BAND_RECOVERY_QUEST_IDS.C, 'active');
    win(sim, 'C');
    expectState(sim, BAND_RECOVERY_QUEST_IDS.C, 'ready');
  });

  it('keeps an earned upgrade available while recovering the lost previous ring', () => {
    const sim = world();
    forgeThrough(sim, 'C');
    sim.acceptQuest(BAND_QUEST_IDS.B);
    win(sim, 'B');
    sim.discardItem(BAND, 1);
    sim.turnInQuest(BAND_QUEST_IDS.B);
    expect(sim.countItem('condensed_rift_core')).toBe(1);
    sim.acceptQuest(BAND_RECOVERY_QUEST_IDS.C);
    win(sim, 'C');
    sim.turnInQuest(BAND_RECOVERY_QUEST_IDS.C);
    sim.addItem(FRAME, 1);
    sim.addItem(RIFT_ESSENCE_ITEM_ID, 5);
    expect(sim.riftBandForge({ op: 'forge' })).toMatchObject({ ok: true, rank: 'C' });
    sim.addItem(RIFT_SETTING_ITEM_IDS.B, 1);
    expect(sim.riftBandForge({ op: 'rankUp' })).toMatchObject({ ok: true, rank: 'B' });
  });

  it('keeps an incomplete recovery unspendable and allows another turn-in after making room', () => {
    const sim = world();
    forgeThrough(sim, 'C');
    const meta = sim.players.get(sim.playerId)!;
    sim.discardItem(BAND, 1);
    sim.acceptQuest(BAND_RECOVERY_QUEST_IDS.C);
    win(sim, 'C');
    const size = meta.inventory.length;
    while (meta.inventory.length < bagCapacity(meta.bags))
      meta.inventory.push({ itemId: FRAME, count: 1 });
    sim.turnInQuest(BAND_RECOVERY_QUEST_IDS.C);
    expect(meta.bandRecoveryReady).toBeUndefined();
    expectState(sim, BAND_RECOVERY_QUEST_IDS.C, 'ready');
    meta.inventory.length = size;
    sim.turnInQuest(BAND_RECOVERY_QUEST_IDS.C);
    expect(meta.bandRecoveryReady).toBe(true);
  });

  it.each([
    ['C', 5],
    ['B', 10],
    ['A', 15],
    ['S', 20],
  ] as const)(
    'recovers a lost rank %s at the approved price and remembers its rank after login',
    (rank, price) => {
      const sim = world();
      forgeThrough(sim, rank);
      const recovery = BAND_RECOVERY_QUEST_IDS[rank];
      const meta = sim.players.get(sim.playerId)!;
      const old = meta.inventory.find((s) => s.itemId === BAND)!.instance!;
      old.riftBand!.gems[0] = 'rift_gem_amber_b';
      old.enchant = 'enchant_ring_strength';
      sim.discardItem(BAND, 1);
      expectState(sim, recovery, 'available');
      for (const other of Object.values(BAND_RECOVERY_QUEST_IDS))
        if (other !== recovery) expectState(sim, other, 'unavailable');
      sim.acceptQuest(recovery);
      win(sim, rank);
      sim.turnInQuest(recovery);
      expect(sim.countItem(RIFT_CORE_IDS[rank])).toBe(1);
      expectState(sim, recovery, 'unavailable');
      sim.discardItem(RIFT_CORE_IDS[rank], 1);
      sim.interact();
      expect(sim.countItem(RIFT_CORE_IDS[rank])).toBe(1);
      sim.addItemInstance(FRAME, { rolled: { quality: 'rare', stats: {}, masterwork: true } });
      sim.removeItem(RIFT_ESSENCE_ITEM_ID, sim.countItem(RIFT_ESSENCE_ITEM_ID));
      sim.addItem(RIFT_ESSENCE_ITEM_ID, price - 1);
      expect(sim.riftBandForge({ op: 'forge' })).toMatchObject({
        ok: false,
        reason: 'insufficient_essence',
      });
      expect(meta.bandRecoveryReady).toBe(true);
      const joined = rejoin(sim);
      joined.sim.addItem(RIFT_ESSENCE_ITEM_ID, 1, joined.pid);
      expect(joined.sim.riftBandForge({ op: 'forge' }, joined.pid)).toMatchObject({
        ok: true,
        rank,
      });
      expect(joined.sim.countItem(RIFT_ESSENCE_ITEM_ID, joined.pid)).toBe(0);
      expect(heldRiftBand(joined.meta)).toEqual({
        rank,
        gems: [null, null, null, null],
        masterwork: true,
      });
      expect(
        joined.meta.inventory.find((s) => s.itemId === BAND)!.instance!.enchant,
      ).toBeUndefined();
      expect(joined.meta.bandRecoveryReady).toBeUndefined();
      joined.sim.discardItem(BAND, 1, joined.pid);
      expect(joined.sim.questState(recovery, joined.pid)).toBe('available');
      expect(joined.sim.riftBandForge({ op: 'forge' }, joined.pid).ok).toBe(false);
    },
  );

  it('restores an existing banked pre-quest band and makes only the following rank available', () => {
    const sim = world();
    forgeThrough(sim, 'B');
    const meta = sim.players.get(sim.playerId)!;
    meta.bank.inventory.push(
      ...meta.inventory.splice(
        meta.inventory.findIndex((s) => s.itemId === BAND),
        1,
      ),
    );
    const joined = rejoin(sim, true);
    expect(joined.meta.highestBandRank).toBe('B');
    expect(joined.sim.questState(BAND_QUEST_IDS.A, joined.pid)).toBe('available');
    expect(joined.sim.questState(BAND_RECOVERY_QUEST_IDS.B, joined.pid)).toBe('unavailable');
  });
});
