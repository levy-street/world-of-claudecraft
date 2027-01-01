// The `guildBank` self key is built ONCE per book change and shared by every
// member (server/guild_bank_self_wire.ts). The decisive pin is a SPY on the
// expensive build (guildBankMemberWireSnapshot, the deep slot clone): an
// unchanged book is never rebuilt across passes or across members, every
// mutation class brings exactly one rebuild, and the output stays
// byte-identical to the old per-viewer JSON.stringify of
// guildBankMemberWireView(guildBankInfoFor(...)).
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/sim/guild_bank', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/sim/guild_bank')>();
  return {
    ...actual,
    guildBankMemberWireSnapshot: vi.fn(actual.guildBankMemberWireSnapshot),
  };
});

import {
  GUILD_BANK_SELF_WIRE_REFRESH_TICKS,
  guildBankSelfWireJson,
} from '../../server/guild_bank_self_wire';
import { BUILTIN_WORLD } from '../../src/sim/data';
import {
  type GuildBankState,
  guildBankMemberWireSnapshot,
  guildBankMemberWireView,
} from '../../src/sim/guild_bank';
import { guildBankDepositMaterials } from '../../src/sim/guild_bank_deposit_all';
import { guildBankSocketBag, guildBankUnsocketBag } from '../../src/sim/guild_bank_sockets';
import { Sim } from '../../src/sim/sim';
import type { Entity, InvSlot, WorldContent } from '../../src/sim/types';

const BANKER = 'bursar_fernando';
const WORLD: WorldContent = {
  ...BUILTIN_WORLD,
  camps: [],
  npcs: { [BANKER]: BUILTIN_WORLD.npcs[BANKER] },
  groundObjects: [],
};
const GUILD_ID = 7;
const ORE = 'copper_ore';
const POLE = 'simple_fishing_pole';
const BAG = 'silkspun_satchel';
const ore = (count: number, id = 1): InvSlot => ({
  itemId: ORE,
  count,
  materialSources: [
    { source: { gatherer: { kind: 'character', id, name: `Gatherer${id}` } }, count },
  ],
});

const builds = vi.mocked(guildBankMemberWireSnapshot);

function rig(saved: object = {}, level = 3) {
  const sim = new Sim({ seed: 42, playerClass: 'warrior', autoEquip: false, world: WORLD });
  const banker = [...sim.entities.values()].find((e) => e.templateId === BANKER) as Entity;
  sim.player.pos = { ...banker.pos };
  sim.player.prevPos = { ...banker.pos };
  sim.rebucket(sim.player);
  sim.setPlayerGuildMembership(sim.playerId, { guildId: GUILD_ID, rank: 'officer' });
  sim.loadGuildBank(GUILD_ID, { treasury: 50_000, inventory: [], ...saved });
  sim.setGuildBankLevel(GUILD_ID, level);
  sim.drainEvents();
  const meta = sim.meta(sim.playerId);
  if (!meta) throw new Error('missing meta');
  const book = (): GuildBankState => {
    const live = sim.guildBanks.get(GUILD_ID);
    if (!live) throw new Error('missing book');
    return live;
  };
  const wire = () => guildBankSelfWireJson(sim.ctx, sim.playerId);
  // The old per-viewer build, the byte-identity oracle.
  const oracle = () =>
    JSON.stringify(guildBankMemberWireView(sim.guildBankInfoFor(sim.playerId)) ?? null);
  return { sim, meta, book, wire, oracle };
}

describe('guildBank self wire: build once per change', () => {
  it('never rebuilds an unchanged book across passes, and hands back the same string', () => {
    const r = rig({ inventory: [ore(5), { itemId: POLE, count: 1 }] });
    builds.mockClear();
    const first = r.wire();
    expect(first).toBe(r.oracle());
    const oracleBuilds = builds.mock.calls.length;
    builds.mockClear();
    const again = [r.wire(), r.wire(), r.wire()];
    expect(builds).not.toHaveBeenCalled();
    // The same string OBJECT, so maybeRaw's compare is an identity check.
    for (const s of again) expect(s).toBe(first);
    expect(oracleBuilds).toBeGreaterThan(0);
  });

  it('members of one rights set share one build; another rights set only splices', () => {
    const r = rig({ inventory: [ore(5)] });
    builds.mockClear();
    const officer = r.wire();
    expect(builds).toHaveBeenCalledTimes(1);
    // A second member with other rights (a plain member holds none): no rebuild,
    // and their canEdit/rights are their own, byte-identical to their old view.
    r.sim.setPlayerGuildMembership(r.sim.playerId, {
      guildId: GUILD_ID,
      rank: 'member',
      bankRights: [],
    });
    const member = r.wire();
    expect(builds).toHaveBeenCalledTimes(1);
    expect(member).toBe(r.oracle());
    expect(JSON.parse(member)).toMatchObject({ canEdit: false, rights: [] });
    r.sim.setPlayerGuildMembership(r.sim.playerId, {
      guildId: GUILD_ID,
      rank: 'officer',
      bankRights: ['bankDepositItems', 'bankWithdrawGold'],
    });
    const custom = r.wire();
    expect(builds).toHaveBeenCalledTimes(1);
    expect(custom).toBe(r.oracle());
    const parsed = JSON.parse(custom) as { canEdit: boolean; rights: string[] };
    expect(parsed.canEdit).toBe(true);
    expect([...parsed.rights].sort()).toEqual(['bankDepositItems', 'bankWithdrawGold']);
    expect(custom).not.toBe(officer);
  });

  it('every mutation class brings a rebuild and the wire matches the old build', () => {
    const r = rig({ inventory: [ore(5)] });
    r.wire();
    const step = (label: string, mutate: () => void) => {
      const before = r.wire();
      mutate();
      builds.mockClear();
      const after = r.wire();
      expect(builds, label).toHaveBeenCalled();
      expect(after, label).toBe(r.oracle());
      expect(after, label).not.toBe(before);
    };
    step('gold deposit', () => {
      r.meta.copper = 10_000;
      r.sim.guildBankDepositGoldFor(r.sim.playerId, 1_000);
    });
    step('gold withdraw', () => r.sim.guildBankWithdrawGoldFor(r.sim.playerId, 500));
    step('item deposit (new slot)', () => {
      r.meta.inventory = [{ itemId: POLE, count: 1 }];
      r.sim.guildBankDepositFor(r.sim.playerId, 0);
    });
    step('withdraw part of a stack (count edited in place)', () =>
      r.sim.guildBankWithdrawFor(r.sim.playerId, 0, 2),
    );
    step('withdraw a whole slot (splice)', () => r.sim.guildBankWithdrawFor(r.sim.playerId, 1));
    step('socket a bag', () => {
      r.sim.addItem(BAG, 1);
      guildBankSocketBag(r.sim.ctx, BAG, undefined, r.sim.playerId);
    });
    step('unsocket the bag', () => guildBankUnsocketBag(r.sim.ctx, 0, r.sim.playerId));
    step('deposit all materials spilling past a full vault into the slots', () => {
      r.book().vault = [ore(200, 9)];
      r.meta.inventory = [ore(4, 2)];
      guildBankDepositMaterials(r.sim.ctx, r.sim.playerId);
    });
    step('level stamp', () => r.sim.setGuildBankLevel(GUILD_ID, 12));
    step('slot list edited in place (the escrow revert and purge shape)', () => {
      const slots = r.book().inventory;
      slots.splice(0, slots.length);
    });
    step('evict-then-load replaces the book', () => {
      r.sim.evictGuildBank(GUILD_ID);
      r.sim.loadGuildBank(GUILD_ID, { treasury: 7, inventory: [ore(1)] });
    });
  });

  it('closes to null behind the same gate, and a walk back rebuilds nothing new', () => {
    const r = rig({ inventory: [ore(5)] });
    const open = r.wire();
    r.sim.player.pos = { x: r.sim.player.pos.x + 500, y: 0, z: r.sim.player.pos.z + 500 };
    r.sim.rebucket(r.sim.player);
    expect(r.wire()).toBe('null');
    expect(r.oracle()).toBe('null');
    r.sim.guildBanks.delete(GUILD_ID);
    expect(r.wire()).toBe('null');
    expect(open).not.toBe('null');
  });

  it('rebuilds an in-place edit nothing else witnessed within the staleness backstop', () => {
    const r = rig({ inventory: [ore(5)] });
    const first = r.wire();
    // An edit no known writer makes: the witness fields all hold.
    const sources = r.book().inventory[0].materialSources;
    if (!sources) throw new Error('expected sources');
    (sources[0].source as { gatherer: { name: string } }).gatherer.name = 'Renamed';
    builds.mockClear();
    expect(r.wire()).toBe(first);
    expect(builds).not.toHaveBeenCalled();
    for (let i = 0; i < GUILD_BANK_SELF_WIRE_REFRESH_TICKS; i++) r.sim.tick();
    const refreshed = r.wire();
    expect(builds).toHaveBeenCalledTimes(1);
    expect(refreshed).toBe(r.oracle());
    expect(refreshed).toContain('Renamed');
  });
});
