// The leader's auto-greed loot setting (src/sim/loot/auto_greed.ts) through the
// real loot path: what it rolls, what it leaves alone, who may set it, who hears.
import { describe, expect, it } from 'vitest';
import { bagCapacity } from '../src/sim/bags';
import { ITEMS, MOBS } from '../src/sim/data';
import { createMob } from '../src/sim/entity';
import { autoGreedCovers, isAutoGreedSetting } from '../src/sim/loot/auto_greed';
import { Sim } from '../src/sim/sim';
import { WORLD_SEED } from '../src/sim/world_seed';

const itemOfQuality = (quality: string): string => {
  const item = Object.values(ITEMS).find(
    (def) => def.quality === quality && def.kind === 'armor' && !def.soulbound,
  );
  if (!item) throw new Error(`no ${quality} armor item`);
  return item.id;
};
const COMMON = 'worn_sword';
const UNCOMMON = 'greyjaw_hide_boots';
const RARE = itemOfQuality('rare');
const EPIC = itemOfQuality('epic');

type Ev = { type: string; pid?: number; text?: string; rollId?: number };

function party(extra = 2) {
  const sim = new Sim({ seed: WORLD_SEED, playerClass: 'warrior' });
  const a = sim.playerId;
  const others = ['Bert', 'Cora', 'Dane', 'Edda', 'Finn'].slice(0, extra).map((name) => {
    if (sim.partyOf(a)?.members.length === 5) sim.convertPartyToRaid(a);
    const pid = sim.addPlayer('mage', name);
    sim.partyInvite(pid, a);
    sim.partyAccept(pid);
    return pid;
  });
  return { sim, a, others, all: [a, ...others] };
}

let nextMob = 990700;
function corpse(sim: Sim, pids: number[], itemIds: string[]) {
  const pos = { ...sim.entities.get(pids[0])!.pos };
  const mob = createMob(nextMob++, MOBS.forest_wolf, 2, pos);
  mob.dead = true;
  mob.corpseTimer = 60;
  mob.lootable = true;
  mob.tappedById = pids[0];
  mob.lootRecipientIds = [...pids];
  mob.loot = { copper: 0, items: itemIds.map((itemId) => ({ itemId, count: 1 })) };
  sim.entities.set(mob.id, mob);
  sim.events.length = 0;
  return mob;
}

const events = (sim: Sim) => sim.events as unknown as Ev[];
const held = (sim: Sim, itemId: string, pids: number[]) =>
  pids.reduce((sum, pid) => sum + sim.countItem(itemId, pid), 0);
const greedLines = (sim: Sim, pid: number) =>
  events(sim).filter((e) => e.pid === pid && e.text?.startsWith('Greed Roll - '));
const logs = (sim: Sim, pid: number) =>
  events(sim)
    .filter((e) => e.type === 'log' && e.pid === pid)
    .map((e) => e.text);
const openRolls = (sim: Sim) =>
  (sim as unknown as { pendingLootRolls: Map<number, unknown> }).pendingLootRolls.size;

describe('auto-greed quality rule', () => {
  it('covers the chosen quality and everything below it, and nothing when off', () => {
    const qualities = ['uncommon', 'rare', 'epic', 'legendary'] as const;
    for (const [i, setting] of qualities.entries())
      expect(qualities.map((q) => autoGreedCovers(setting, q))).toEqual(
        qualities.map((_, j) => j <= i),
      );
    expect(qualities.some((q) => autoGreedCovers(null, q))).toBe(false);
  });

  it('accepts only the four qualities and null off the wire', () => {
    for (const ok of ['uncommon', 'rare', 'epic', 'legendary', null])
      expect(isAutoGreedSetting(ok)).toBe(true);
    for (const bad of ['common', 'poor', '', 'artifact', undefined, 2, true, {}, ['rare']])
      expect(isAutoGreedSetting(bad)).toBe(false);
  });
});

describe('auto-greed rolls', () => {
  it('is off by default: the drop still prompts', () => {
    const { sim, a, all } = party();
    const mob = corpse(sim, all, [UNCOMMON]);
    sim.lootCorpse(mob.id, a);
    expect(events(sim).filter((e) => e.type === 'lootRoll')).toHaveLength(3);
    expect(openRolls(sim)).toBe(1);
  });

  it('greeds for every eligible member at once, with no prompt left open', () => {
    const { sim, a, all } = party();
    sim.setPartyAutoGreed('rare', a);
    const mob = corpse(sim, all, [UNCOMMON, RARE]);
    sim.lootCorpse(mob.id, a);
    expect(events(sim).some((e) => e.type === 'lootRoll')).toBe(false);
    expect(openRolls(sim)).toBe(0);
    expect(greedLines(sim, a)).toHaveLength(6); // three rollers on each of two drops
    expect(held(sim, UNCOMMON, all)).toBe(1);
    expect(held(sim, RARE, all)).toBe(1);
    expect(events(sim).filter((e) => e.type === 'lootRollAwarded')).toHaveLength(2);
    expect(mob.loot).toBeNull(); // settled like any emptied corpse
  });

  it('gives the drop to the highest greed roll', () => {
    const { sim, a, others, all } = party();
    sim.setPartyAutoGreed('uncommon', a);
    const mob = corpse(sim, all, [UNCOMMON]);
    const rolls = [12, 90, 55];
    sim.rng.int = () => rolls.shift() as number;
    sim.lootCorpse(mob.id, a);
    expect(rolls).toEqual([]); // one draw a candidate, none for anything else
    expect(sim.countItem(UNCOMMON, others[0])).toBe(1);
  });

  it('still prompts for a drop above the chosen quality', () => {
    const { sim, a, all } = party();
    sim.setPartyAutoGreed('rare', a);
    const mob = corpse(sim, all, [EPIC]);
    sim.lootCorpse(mob.id, a);
    expect(events(sim).filter((e) => e.type === 'lootRoll')).toHaveLength(3);
    expect(held(sim, EPIC, all)).toBe(0);
  });

  it('leaves common drops on their round-robin turn', () => {
    const { sim, a, all } = party();
    sim.setPartyAutoGreed('legendary', a);
    const mob = corpse(sim, all, [COMMON]);
    const before = held(sim, COMMON, all);
    sim.lootCorpse(mob.id, a);
    expect(greedLines(sim, a)).toHaveLength(0);
    expect(held(sim, COMMON, all)).toBe(before + 1);
  });

  it('rolls only for members with loot rights on the kill', () => {
    const { sim, a, others } = party();
    sim.setPartyAutoGreed('uncommon', a);
    const mob = corpse(sim, [a, others[0]], [UNCOMMON]);
    sim.lootCorpse(mob.id, a);
    expect(greedLines(sim, a)).toHaveLength(2);
    expect(sim.countItem(UNCOMMON, others[1])).toBe(0);
  });

  it('holds the drop on the corpse for a winner with full bags', () => {
    const { sim, a, others, all } = party();
    const winner = others[0];
    const meta = sim.players.get(winner)!;
    while (meta.inventory.length < bagCapacity(meta.bags))
      meta.inventory.push({ itemId: COMMON, count: 1 });
    sim.setPartyAutoGreed('uncommon', a);
    const mob = corpse(sim, all, [UNCOMMON]);
    const rolls = [1, 100, 2];
    sim.rng.int = () => rolls.shift() as number;
    sim.lootCorpse(mob.id, a);
    expect(sim.countItem(UNCOMMON, winner)).toBe(0);
    expect(mob.loot?.items.find((s) => s.itemId === UNCOMMON)?.personalFor).toEqual([winner]);
    meta.inventory.pop();
    sim.entities.get(winner)!.pos = { ...mob.pos };
    sim.lootCorpse(mob.id, winner);
    expect(sim.countItem(UNCOMMON, winner)).toBe(1);
  });

  it('works in a raid', () => {
    const { sim, a, all } = party(5);
    expect(sim.partyOf(a)?.raid).toBe(true);
    sim.setPartyAutoGreed('epic', a);
    const mob = corpse(sim, all, [EPIC]);
    sim.lootCorpse(mob.id, a);
    expect(greedLines(sim, a)).toHaveLength(6);
    expect(held(sim, EPIC, all)).toBe(1);
  });

  it('does not touch a roll that was already open when it is switched on', () => {
    const { sim, a, all } = party();
    const mob = corpse(sim, all, [UNCOMMON]);
    sim.lootCorpse(mob.id, a);
    sim.setPartyAutoGreed('legendary', a);
    expect(openRolls(sim)).toBe(1);
    expect(sim.activeLootRolls(a)).toHaveLength(1);
  });
});

describe('auto-greed settles the corpse like any other award', () => {
  it('awards each copy of a stack once when the winner of the first has full bags', () => {
    const { sim, a, others, all } = party();
    const meta = sim.players.get(others[0])!;
    while (meta.inventory.length < bagCapacity(meta.bags))
      meta.inventory.push({ itemId: COMMON, count: 1 });
    sim.setPartyAutoGreed('uncommon', a);
    const mob = corpse(sim, all, [UNCOMMON, RARE]);
    mob.loot!.items[0].count = 2;
    // First copy to the full-bags member (held), second to the leader; RARE prompts.
    const rolls = [1, 100, 2, 100, 1, 2];
    sim.rng.int = () => rolls.shift() as number;
    sim.lootCorpse(mob.id, a);
    expect(rolls).toEqual([]);
    expect(sim.countItem(UNCOMMON, a)).toBe(1);
    expect(mob.loot?.items).toEqual([
      expect.objectContaining({ itemId: UNCOMMON, count: 1, personalFor: [others[0]] }),
    ]);
    expect(sim.activeLootRolls(a).map((r) => r.itemId)).toEqual([RARE]);
  });

  it('leaves another member personal drop alone', () => {
    const { sim, a, others, all } = party();
    sim.setPartyAutoGreed('uncommon', a);
    const mob = corpse(sim, all, [UNCOMMON]);
    mob.loot!.items.push({ itemId: RARE, count: 1, personalFor: [others[1]] });
    sim.lootCorpse(mob.id, a);
    expect(held(sim, UNCOMMON, all)).toBe(1);
    expect(mob.loot?.items).toEqual([{ itemId: RARE, count: 1, personalFor: [others[1]] }]);
    expect(mob.lootable).toBe(true);
  });

  it('does not stretch the corpse timer for a roll window it never opens', () => {
    const { sim, a, others, all } = party();
    sim.setPartyAutoGreed('uncommon', a);
    const mob = corpse(sim, all, [UNCOMMON]);
    mob.corpseTimer = 20;
    mob.loot!.items.push({ itemId: RARE, count: 1, personalFor: [others[1]] });
    sim.lootCorpse(mob.id, a);
    expect(mob.corpseTimer).toBe(20);
  });

  it('breaks a tie for the top roll with one more draw', () => {
    const { sim, a, others, all } = party();
    sim.setPartyAutoGreed('uncommon', a);
    const mob = corpse(sim, all, [UNCOMMON]);
    const rolls = [80, 80, 5, 1];
    sim.rng.int = () => rolls.shift() as number;
    sim.lootCorpse(mob.id, a);
    expect(rolls).toEqual([]);
    expect(sim.countItem(UNCOMMON, others[0])).toBe(1);
  });

  it('keeps the exact rolled copy and the trade window of a soulbound drop', () => {
    const { sim, a, all } = party();
    const bound = Object.values(ITEMS).find((d) => d.quality === 'epic' && d.soulbound)!.id;
    sim.setPartyAutoGreed('epic', a);
    const mob = corpse(sim, all, [bound]);
    sim.lootCorpse(mob.id, a);
    expect(held(sim, bound, all)).toBe(1);
    const slot = all
      .flatMap((pid) => sim.players.get(pid)!.inventory)
      .find((s) => s.itemId === bound);
    expect(slot?.instance?.partyTrade).toBeDefined();
  });

  it('still prompts when the tapper brought the kill into another party', () => {
    const { sim, a, others, all } = party();
    const mob = corpse(sim, all, [UNCOMMON]);
    const host = sim.addPlayer('rogue', 'Host');
    sim.partyLeave(a);
    sim.partyInvite(a, host);
    sim.partyAccept(a);
    sim.setPartyAutoGreed('legendary', host);
    sim.lootCorpse(mob.id, a);
    for (const pid of [a, ...others]) expect(sim.activeLootRolls(pid)).toHaveLength(1);
  });
});

describe('auto-greed beside master loot', () => {
  it('master loot takes its threshold and up, auto-greed the drops below', () => {
    const { sim, a, all } = party();
    sim.setPartyLootMaster(true, 0, 'rare', a);
    sim.setPartyAutoGreed('legendary', a);
    const mob = corpse(sim, all, [UNCOMMON, RARE]);
    sim.lootCorpse(mob.id, a);
    expect(held(sim, UNCOMMON, all)).toBe(1);
    expect(held(sim, RARE, all)).toBe(0);
    expect(sim.activeMasterLootRolls(a).map((r) => r.itemId)).toEqual([RARE]);
  });

  it('a drop the master looter puts to a roll still prompts the chosen players', () => {
    const { sim, a, others, all } = party();
    sim.setPartyLootMaster(true, 0, 'uncommon', a);
    sim.setPartyAutoGreed('legendary', a);
    const mob = corpse(sim, all, [UNCOMMON]);
    sim.lootCorpse(mob.id, a);
    sim.assignMasterLoot(sim.activeMasterLootRolls(a)[0].rollId, others, a);
    expect(sim.activeLootRolls(others[0])).toHaveLength(1);
  });

  it('a master loot drop still prompts while its looter is logging out', () => {
    const { sim, a, others, all } = party();
    sim.setPartyLootMaster(true, others[0], 'rare', a);
    sim.setPartyAutoGreed('legendary', a);
    sim.players.get(others[0])!.leaving = true;
    const mob = corpse(sim, all, [RARE]);
    sim.lootCorpse(mob.id, a);
    expect(held(sim, RARE, all)).toBe(0);
    expect(sim.activeLootRolls(a)).toHaveLength(1);
  });

  it('changing the loot method keeps the auto-greed setting', () => {
    const { sim, a } = party();
    sim.setPartyAutoGreed('rare', a);
    sim.setPartyLootMaster(true, 0, 'epic', a);
    sim.setPartyLootMaster(false, 0, 'epic', a);
    expect(sim.partyInfo?.autoGreed).toBe('rare');
  });
});

describe('auto-greed setting', () => {
  it('only the leader can change it', () => {
    const { sim, a, others } = party();
    sim.events.length = 0;
    sim.setPartyAutoGreed('rare', others[0]);
    expect(sim.partyOf(a)?.lootStrategies.autoGreed).toBeNull();
    expect(events(sim).filter((e) => e.type === 'error')).toEqual([
      expect.objectContaining({
        pid: others[0],
        text: 'Only the party leader can change the loot method.',
      }),
    ]);
  });

  it('tells every member once per change, and nobody when nothing changed', () => {
    const { sim, a, all } = party();
    sim.events.length = 0;
    sim.setPartyAutoGreed('rare', a);
    sim.setPartyAutoGreed('rare', a);
    for (const pid of all)
      expect(logs(sim, pid)).toEqual(['Auto-greed is on. Quality: up to rare.']);
    sim.events.length = 0;
    sim.setPartyAutoGreed(null, a);
    sim.setPartyAutoGreed(null, a);
    for (const pid of all) expect(logs(sim, pid)).toEqual(['Auto-greed is off.']);
  });

  it('tells a joiner when it is on, and says nothing about it when it is off', () => {
    const { sim, a } = party();
    const join = (name: string) => {
      const pid = sim.addPlayer('mage', name);
      sim.partyInvite(pid, a);
      sim.events.length = 0;
      sim.partyAccept(pid);
      return logs(sim, pid).filter((text) => text?.startsWith('Auto-greed'));
    };
    expect(join('Quiet')).toEqual([]);
    sim.setPartyAutoGreed('epic', a);
    expect(join('Told')).toEqual(['Auto-greed is on. Quality: up to epic.']);
  });

  it('stays with the party when the leader changes, and the new leader owns it', () => {
    const { sim, a, others } = party();
    sim.setPartyAutoGreed('rare', a);
    sim.partyPromote(others[0], a);
    expect(sim.partyOf(a)?.lootStrategies.autoGreed).toBe('rare');
    sim.setPartyAutoGreed(null, a);
    expect(sim.partyOf(a)?.lootStrategies.autoGreed).toBe('rare');
    sim.setPartyAutoGreed(null, others[0]);
    expect(sim.partyOf(a)?.lootStrategies.autoGreed).toBeNull();
  });

  it('tells a player the group finder merges into the party', () => {
    const { sim, a, others } = party(1);
    sim.setPartyAutoGreed('rare', a);
    const solo = sim.addPlayer('priest', 'Solo');
    sim.events.length = 0;
    const merged = sim.ctx.formDungeonFinderGroup(
      [
        { partyId: sim.partyOf(a)!.id, leaderPid: a, members: [a, others[0]] },
        { partyId: null, leaderPid: solo, members: [solo] },
      ],
      { raid: false },
    );
    expect(merged?.lootStrategies.autoGreed).toBe('rare');
    expect(logs(sim, solo)).toContain('Auto-greed is on. Quality: up to rare.');
  });

  it('survives a raid conversion, is repeated to the raid, and never leaks to another party', () => {
    const { sim, a, all } = party(4);
    sim.setPartyAutoGreed('rare', a);
    sim.events.length = 0;
    sim.convertPartyToRaid(a);
    expect(sim.partyOf(a)?.lootStrategies.autoGreed).toBe('rare');
    for (const pid of all)
      expect(logs(sim, pid)).toContain('Auto-greed is on. Quality: up to rare.');
    sim.partyLeave(all[4]);
    sim.events.length = 0;
    sim.convertRaidToParty(a);
    expect(logs(sim, a)).toContain('Auto-greed is on. Quality: up to rare.');
    const [x, y] = [sim.addPlayer('mage', 'Xan'), sim.addPlayer('mage', 'Yve')];
    sim.partyInvite(y, x);
    sim.partyAccept(y);
    expect(sim.partyOf(x)?.lootStrategies.autoGreed).toBeNull();
  });
});
