import { describe, expect, it } from 'vitest';
import { DEEDS } from '../src/sim/content/deeds';
import { RELIQUARY_HORIZON_TITLES } from '../src/sim/content/reliquary';
import { BAND_QUEST_IDS, RIFT_CORE_IDS } from '../src/sim/rift/band_quest_data';
import { RIFT_SETTING_ITEM_IDS } from '../src/sim/rift/riftforged_band';
import { Sim } from '../src/sim/sim';
import { moveToRiftForge } from './helpers/rift_forge';

const forged = 'dgn_riftforged';
const beyond = 'dgn_bound_to_the_beyond';
const flawless = 'dgn_flawless_resonance';
const transcendence = 'dgn_transcendence';
const master = 'dgn_master_of_the_rift';
const all = [forged, beyond, flawless, transcendence, master];
const gems = [
  'rift_gem_amber_sss',
  'rift_gem_amber_sss',
  'rift_gem_crimson_sss',
  'rift_gem_azure_sss',
];

function legendaryBand() {
  const sim = new Sim({ seed: 524, playerClass: 'warrior', autoEquip: false });
  sim.setPlayerLevel(20);
  moveToRiftForge(sim);
  const meta = sim.players.get(sim.playerId);
  if (!meta) throw new Error('missing character');
  meta.questsDone.add(BAND_QUEST_IDS.C);
  sim.addItem(RIFT_CORE_IDS.C, 1);
  expect(sim.riftBandForge({ op: 'forge' }).ok).toBe(false);
  expect(meta.deedsEarned.has(forged)).toBe(false);
  sim.addItem('riftforged_band_frame', 1);
  expect(sim.riftBandForge({ op: 'forge' }).ok).toBe(true);
  expect(meta.deedsEarned.has(forged)).toBe(true);
  for (const tier of ['B', 'A', 'S'] as const) {
    meta.questsDone.add(BAND_QUEST_IDS[tier]);
    sim.addItem(RIFT_CORE_IDS[tier], 1);
    sim.addItem(RIFT_SETTING_ITEM_IDS[tier], 1);
    expect(meta.deedsEarned.has(beyond)).toBe(false);
    expect(sim.riftBandForge({ op: 'rankUp' }).ok).toBe(true);
  }
  expect(meta.deedsEarned.has(beyond)).toBe(true);
  sim.addItem('rift_essence', 99);
  sim.addItem('bezel_clasp', 4);
  return { sim, meta };
}

function insert(sim: Sim, socket: number, gemId: string) {
  sim.addItem(gemId, 1);
  expect(sim.riftBandForge({ op: 'insert', socket, gemId }).ok).toBe(true);
}

describe('Riftforged Band milestones', () => {
  it('requires all four sockets at the threshold and zero Renown for the rare drop milestones', () => {
    const { sim, meta } = legendaryBand();
    for (const [i, id] of gems.slice(0, 3).entries()) insert(sim, i, id);
    sim.tick();
    expect(meta.deedsEarned.has(flawless)).toBe(false);
    insert(sim, 3, 'rift_gem_azure_s');
    sim.tick();
    expect(meta.deedsEarned.has(flawless)).toBe(false);
    sim.addItem('releasing_sigil', 1);
    sim.addItem('bezel_clasp', 1);
    expect(sim.riftBandForge({ op: 'remove', socket: 3 }).ok).toBe(true);
    insert(sim, 3, 'rift_gem_azure_ss');
    sim.tick();
    expect(meta.deedsEarned.has(flawless)).toBe(true);
    expect(meta.deedsEarned.has(transcendence)).toBe(false);
    sim.setActiveTitle(master);
    expect(sim.activeTitle).toBeNull();
    expect(meta.deedsEarned.has(master)).toBe(false);
    expect(all.map((id) => DEEDS[id].renown)).toEqual([10, 25, 0, 0, 0]);
    expect(DEEDS[master].trigger).toEqual({ kind: 'meta', deedIds: all.slice(0, 4) });
    expect(DEEDS[master].reward).toEqual({ kind: 'title', text: 'Master of the Rift' });
    expect(RELIQUARY_HORIZON_TITLES).toContain(master);
  });

  it('awards both gem milestones on a direct SSS build, retaining the title through removal, disposal and reload', () => {
    const { sim, meta } = legendaryBand();
    for (const [i, id] of gems.entries()) insert(sim, i, id);
    // Remove a gem in the very same tick. The completed build still counts.
    sim.addItem('releasing_sigil', 1);
    expect(sim.riftBandForge({ op: 'remove', socket: 0 }).ok).toBe(true);
    const unlocks = sim
      .tick()
      .flatMap((e) => (e.type === 'deedUnlocked' && all.includes(e.deedId) ? [e.deedId] : []));
    expect(unlocks).toEqual(all);
    sim.discardItem('riftforged_band', 1, sim.playerId);
    expect(meta.inventory.some((s) => s.itemId === 'riftforged_band')).toBe(false);
    sim.setActiveTitle(master);
    expect(sim.activeTitle).toBe(master);
    const state = sim.serializeCharacter(sim.playerId);
    if (!state) throw new Error('missing save');
    const next = new Sim({ seed: 13, playerClass: 'warrior' });
    const pid = next.addPlayer('warrior', 'Returning', { state });
    expect(next.players.get(pid)?.activeTitle).toBe(master);
    expect(
      next.tick().some((e) => e.type === 'deedUnlocked' && e.pid === pid && all.includes(e.deedId)),
    ).toBe(false);
    next.setActiveTitle(null, pid);
    next.setActiveTitle(master, pid);
    expect(next.players.get(pid)?.activeTitle).toBe(master);
  });

  it('retroactively credits pre-deed owners from their restored gem configuration exactly once', () => {
    const { sim } = legendaryBand();
    for (const [i, id] of gems.entries()) insert(sim, i, id);
    const state = sim.serializeCharacter(sim.playerId);
    if (!state) throw new Error('missing save');
    delete state.deeds;
    delete state.highestBandRank;
    const next = new Sim({ seed: 14, playerClass: 'warrior' });
    const pid = next.addPlayer('warrior', 'Veteran', { state });
    const unlocks = next
      .tick()
      .flatMap((e) =>
        e.type === 'deedUnlocked' && e.pid === pid && e.retro && all.includes(e.deedId)
          ? [e.deedId]
          : [],
      );
    expect(unlocks).toEqual(all);
    expect(
      next.tick().some((e) => e.type === 'deedUnlocked' && e.pid === pid && all.includes(e.deedId)),
    ).toBe(false);
  });
});
