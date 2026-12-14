// Tree nodes: the surveyed ground, the tier mix, the 4 to 8 band, and the harvest.
import { describe, expect, it } from 'vitest';
import { isBlocked, lineOfSightClear } from '../src/sim/colliders';
import { GATHER_NODES } from '../src/sim/content/gather_nodes';
import {
  homeWoodTier,
  WOOD_BY_TIER,
  WOOD_SITE_RADIUS,
  WOOD_SITES_PER_ZONE,
  WOOD_ZONES,
  type WoodTier,
} from '../src/sim/content/wood_sites';
import { ZONES, zoneContaining } from '../src/sim/data';
import { PLAYER_BODY_RADIUS } from '../src/sim/pathfind';
import { materialOfNode } from '../src/sim/professions/gathering';
import { woodTierOfItem } from '../src/sim/professions/site_materials';
import { groundSightClear, nearestNaturalTree } from '../src/sim/professions/wood_natural_trees';
import {
  decodeLiveNodes,
  TREE_CHOP_LOCK_SEC,
  TREE_LIFE_SEC,
  TREE_REST_MAX_SEC,
  TREE_REST_MIN_SEC,
  WoodTreeState,
  woodSiteSpots,
} from '../src/sim/professions/wood_trees';
import { Sim } from '../src/sim/sim';
import type { SimContext } from '../src/sim/sim_context';
import { DT } from '../src/sim/types';
import { groundHeight, terrainSteepness, waterLevel } from '../src/sim/world';
import { WORLD_SEED } from '../src/sim/world_seed';

const SITES = GATHER_NODES.filter((n) => n.type === 'wood');
const ALL = SITES.flatMap((row) => woodSiteSpots(row.id).map((p) => ({ row, ...p })));

describe('the surveyed ground', () => {
  it('gives every gathering zone eight sites, and the tutorial none', () => {
    for (const zone of ZONES) {
      const want = zone.id === 'proving_shore' ? 0 : WOOD_SITES_PER_ZONE;
      expect(SITES.filter((s) => s.zoneId === zone.id).length, zone.id).toBe(want);
    }
    expect(new Set(SITES.map((s) => s.id)).size).toBe(SITES.length);
    for (const s of SITES) expect(woodSiteSpots(s.id).length, s.id).toBeGreaterThanOrEqual(8);
  });

  it('keeps every spot within 20 yards of a natural tree, and not inside one', () => {
    for (const p of ALL) {
      const d = nearestNaturalTree(WORLD_SEED, p.x, p.z);
      expect(d, `${p.row.id} ${p.x},${p.z}`).toBeLessThanOrEqual(20);
      expect(d, `${p.row.id} ${p.x},${p.z}`).toBeGreaterThanOrEqual(8);
    }
  });

  it('keeps every spot dry, gentle, unobstructed, workable and in its own zone', () => {
    for (const p of ALL) {
      const at = `${p.row.id} ${p.x},${p.z}`;
      expect(zoneContaining(p.x, p.z)?.id, at).toBe(p.row.zoneId);
      expect(groundHeight(p.x, p.z, WORLD_SEED), at).toBeGreaterThan(waterLevel() + 1);
      expect(terrainSteepness(p.x, p.z, WORLD_SEED), at).toBeLessThanOrEqual(0.6);
      expect(isBlocked(WORLD_SEED, p.x, p.z, 1.4), at).toBe(false);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const x = p.x + Math.cos(a) * 2.2;
        const z = p.z + Math.sin(a) * 2.2;
        expect(isBlocked(WORLD_SEED, x, z, PLAYER_BODY_RADIUS), at).toBe(false);
      }
    }
  });

  it('keeps every spot in plain sight from 12 yards on most bearings', () => {
    for (const p of ALL) {
      let clear = 0;
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        const from = { x: p.x + Math.cos(a) * 12, z: p.z + Math.sin(a) * 12 };
        if (lineOfSightClear(WORLD_SEED, from, p) && groundSightClear(WORLD_SEED, from, p)) clear++;
      }
      expect(clear, `${p.row.id} ${p.x},${p.z}`).toBeGreaterThanOrEqual(10);
    }
  });

  it('keeps a site inside its 30 yard circle and out of the town', () => {
    for (const s of SITES) {
      const spots = woodSiteSpots(s.id);
      const hub = ZONES.find((z) => z.id === s.zoneId)?.hub;
      if (!hub) throw new Error(s.zoneId);
      for (const a of spots) {
        expect(Math.hypot(a.x - hub.x, a.z - hub.z), s.id).toBeGreaterThan(hub.radius + 12);
        for (const b of spots)
          expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThanOrEqual(WOOD_SITE_RADIUS * 2);
      }
    }
  });

  it('is spread, not bunched: sites of one zone never share a clearing', () => {
    for (const a of SITES)
      for (const b of SITES) {
        if (a.id >= b.id) continue;
        let least = Number.POSITIVE_INFINITY;
        for (const p of woodSiteSpots(a.id))
          for (const q of woodSiteSpots(b.id))
            least = Math.min(least, Math.hypot(p.x - q.x, p.z - q.z));
        expect(least, a.id + ' ' + b.id).toBeGreaterThan(5);
      }
  });

  it('can tell a bad spot: a treeless lawn and a town wall both fail the same checks', () => {
    expect(nearestNaturalTree(WORLD_SEED, 390, 1010)).toBeGreaterThan(20);
    expect(isBlocked(WORLD_SEED, -59, -55, 1.4)).toBe(true);
  });
});

const fakeCtx = (over: Partial<Record<string, unknown>> = {}) =>
  ({ tickCount: 0, players: new Map(), entities: new Map(), ...over }) as unknown as SimContext & {
    tickCount: number;
  };
const SWEEP = Math.round(15 / DT);

describe('the trees', () => {
  it('pins the mix the design asked for', () => {
    const mix = (id: string) => WOOD_ZONES[id].mix;
    expect(mix('eastbrook_vale')).toEqual([90, 10, 0]);
    expect(mix('farshore_isle')).toEqual([90, 10, 0]);
    expect(mix('mirefen_marsh')).toEqual([25, 75, 0]);
    expect(mix('thornpeak_heights')).toEqual([0, 15, 85]);
    const homes = ['eastbrook_vale', 'farshore_isle', 'mirefen_marsh', 'thornpeak_heights'];
    for (const [id, z] of Object.entries(WOOD_ZONES)) {
      expect(z.mix[0] + z.mix[1] + z.mix[2], id).toBe(100);
      if (!homes.includes(id)) expect(z, id).toEqual({ mix: [10, 30, 60], min: 4 });
    }
    expect(homes.map(homeWoodTier)).toEqual([1, 1, 2, 3]);
  });

  it('grows the mix it declares and keeps 4 to 8 up, over a long run', () => {
    const state = new WoodTreeState(WORLD_SEED, 12345, undefined);
    const ctx = fakeCtx();
    const grown = new Map<string, number[]>();
    const lastRev = new Map<string, unknown>();
    let least = 8;
    let most = 0;
    for (let t = 0; t < 12 * 60 * 60 * 20; t += SWEEP) {
      ctx.tickCount = t;
      state.sweep(ctx);
      const up = new Map<string, number>();
      for (const s of state.sites) {
        if (!s.tree || s.row.type !== 'wood') continue;
        up.set(s.row.zoneId, (up.get(s.row.zoneId) ?? 0) + 1);
        if (lastRev.get(s.row.id) !== s.tree) {
          lastRev.set(s.row.id, s.tree);
          const tally = grown.get(s.row.zoneId) ?? [0, 0, 0];
          tally[s.tree.tier - 1]++;
          grown.set(s.row.zoneId, tally);
        }
      }
      for (const [id, z] of Object.entries(WOOD_ZONES)) {
        expect(up.get(id) ?? 0, id).toBeGreaterThanOrEqual(z.min);
        least = Math.min(least, up.get(id) ?? 0);
        most = Math.max(most, up.get(id) ?? 0);
      }
    }
    expect(least).toBeLessThan(6);
    expect(most).toBe(8);
    for (const [id, tally] of grown) {
      const total = tally[0] + tally[1] + tally[2];
      expect(total, id).toBeGreaterThan(80);
      WOOD_ZONES[id].mix.forEach((pct, i) => {
        const got = (tally[i] / total) * 100;
        if (pct === 0) expect(got, id).toBe(0);
        else expect(Math.abs(got - pct), `${id} tier ${i + 1} ${got}`).toBeLessThan(14);
      });
    }
    // The home zones lead the world in their own wood.
    const share = (id: string, tier: number) => (grown.get(id) as number[])[tier - 1];
    for (const id of Object.keys(WOOD_ZONES)) {
      if (id !== 'eastbrook_vale' && id !== 'farshore_isle')
        expect(share(id, 1)).toBeLessThan(share('eastbrook_vale', 1));
      if (id !== 'mirefen_marsh') expect(share(id, 2)).toBeLessThan(share('mirefen_marsh', 2));
      if (id !== 'thornpeak_heights')
        expect(share(id, 3)).toBeLessThan(share('thornpeak_heights', 3));
    }
  });

  it('moves a tree to another spot of the same site', () => {
    const state = new WoodTreeState(WORLD_SEED, 1, undefined);
    const ctx = fakeCtx();
    const site = state.sites[0];
    for (let n = 0; n < 12; n++) {
      const before = site.last;
      site.nextAtTick = 0;
      site.tree = null;
      ctx.tickCount += SWEEP;
      state.sweep(ctx);
      expect(site.tree).not.toBeNull();
      expect(site.last).not.toBe(before);
    }
  });

  it('never moves a tree somebody is chopping, nor grows one on top of a player', () => {
    const state = new WoodTreeState(WORLD_SEED, 1, undefined);
    const site = state.sites[0];
    const player = { pos: { x: 9999, z: 9999 }, gatherCastNodeId: site.row.id };
    const ctx = fakeCtx({
      players: new Map([[1, { nodeHarvestReadyAt: {} }]]),
      entities: new Map([[1, player]]),
    });
    const tree = site.tree;
    site.nextAtTick = 0;
    ctx.tickCount = SWEEP;
    state.sweep(ctx);
    expect(site.tree).toBe(tree);
    player.gatherCastNodeId = '';
    state.sweep(ctx);
    expect(site.tree).not.toBe(tree);
    // Stand on every spot in turn: the tree never takes it.
    for (let i = 0; i < site.spots.length; i++) {
      player.pos = site.spots[i];
      site.tree = null;
      site.nextAtTick = 0;
      state.sweep(ctx);
      expect(site.last).not.toBe(i);
    }
  });

  it('is reproducible on one salt and differs on another', () => {
    const a = new WoodTreeState(WORLD_SEED, 7, undefined).wireJson();
    expect(new WoodTreeState(WORLD_SEED, 7, undefined).wireJson()).toBe(a);
    expect(new WoodTreeState(WORLD_SEED, 8, undefined).wireJson()).not.toBe(a);
  });

  it('round trips the wire exactly, stays small, and drops nonsense', () => {
    const state = new WoodTreeState(WORLD_SEED, 7, undefined);
    state.sites[5].tree = null;
    state.rev++;
    const wire = state.wireJson();
    // One code per site, trees and veins alike.
    expect(wire.length).toBe(state.sites.length * 2 + 2);
    const trees = decodeLiveNodes(JSON.parse(wire), undefined).filter((n) => n.type === 'wood');
    expect(trees.length).toBe(SITES.length - 1);
    for (const site of state.sites.filter((s) => s.row.type === 'wood')) {
      const node = trees.find((n) => n.id === site.row.id);
      if (!site.tree) expect(node).toBeUndefined();
      else {
        expect(node?.wood).toBe(site.tree.tier);
        expect(node?.tier).toBe(site.tree.tier);
        expect(node?.pos).toEqual(site.spots[site.tree.spot]);
      }
    }
    for (const bad of [null, 5, {}, 'zz'.repeat(500), '--'])
      expect(decodeLiveNodes(bad, undefined).filter((n) => n.type === 'wood').length).toBe(0);
  });

  it('ignores the Studio moves the live map carries for the old log piles', () => {
    const state = new WoodTreeState(WORLD_SEED, 7, undefined);
    const [a, b] = SITES;
    const moves = {
      [`gatherNode:${a.id}`]: { x: 12, z: 34 },
      [`gatherNode:${b.id}`]: { x: 0, z: 0, removed: true },
    } as never;
    const live = state.liveNodes(moves);
    expect(live.find((n) => n.id === a.id)?.pos).toEqual(woodSiteSpots(a.id)[state.sites[0].last]);
    expect(live.some((n) => n.id === b.id)).toBe(true);
  });

  it('lives like a school of fish: half an hour up, two to eight minutes at rest', () => {
    expect([TREE_LIFE_SEC, TREE_REST_MIN_SEC, TREE_REST_MAX_SEC]).toEqual([1800, 120, 480]);
    const state = new WoodTreeState(WORLD_SEED, 7, undefined);
    const lives = state.sites.map((s) => s.nextAtTick * DT);
    // A fresh realm staggers its first trees over a quarter to a whole life.
    expect(Math.min(...lives)).toBeGreaterThanOrEqual(TREE_LIFE_SEC * 0.25);
    expect(Math.max(...lives)).toBeLessThanOrEqual(TREE_LIFE_SEC + DT);
  });

  it('gives the log of the tree, whatever the zone', () => {
    for (const tier of [1, 2, 3] as WoodTier[]) {
      const node = { type: 'wood' as const, zoneId: 'frostveil', wood: tier };
      expect(materialOfNode(node).itemId).toBe(WOOD_BY_TIER[tier]);
      expect(woodTierOfItem(`fine_${WOOD_BY_TIER[tier]}`)).toBe(tier);
    }
    expect(woodTierOfItem('copper_ore')).toBe(0);
  });
});

describe('chopping one', () => {
  function setup(tier: WoodTier, axe: string, skill: number) {
    const sim = new Sim({ seed: WORLD_SEED, playerClass: 'warrior' });
    const row = SITES.find((s) => s.zoneId === 'frostveil');
    if (!row) throw new Error('no site');
    sim.woodTrees.hold(row.id, 0, tier);
    const node = sim.gatherNodes.find((n) => n.id === row.id);
    if (!node) throw new Error('no tree');
    for (const e of sim.entities.values()) if (e.kind === 'mob') e.dead = true;
    sim.player.pos = {
      x: node.pos.x + 2,
      y: groundHeight(node.pos.x + 2, node.pos.z, WORLD_SEED),
      z: node.pos.z,
    };
    sim.player.prevPos = { ...sim.player.pos };
    const meta = [...sim.players.values()][0];
    meta.gatheringProficiency.logging = skill;
    sim.addItem(axe, 1);
    const chop = () => {
      sim.harvestNode(row.id);
      for (let i = 0; i < 20 * 4; i++) sim.tick();
    };
    return { sim, row, meta, chop };
  }

  const logs = (sim: Sim, item: string) =>
    sim.inventory.filter((s) => s.itemId === item).reduce((n, s) => n + s.count, 0);

  it('is chopped once per player until it grows again, then once more', () => {
    const { sim, row, meta, chop } = setup(1, 'handaxe', 0);
    const site = sim.woodTrees.sites.find((s) => s.row.id === row.id);
    if (!site) throw new Error('no site');
    // Ten minutes of life left: the lock runs to its end, not four minutes.
    site.nextAtTick = sim.tickCount + 10 * 60 * 20;
    chop();
    const first = logs(sim, 'ironbark_log');
    expect(first).toBeGreaterThan(0);
    const lock = meta.nodeHarvestReadyAt[row.id] - sim.time;
    expect(lock).toBeGreaterThan(10 * 60 - 10);
    expect(lock).toBeLessThanOrEqual(TREE_CHOP_LOCK_SEC);
    expect(sim.nodeHarvestableByMe(row.id)).toBe(false);
    chop();
    expect(logs(sim, 'ironbark_log')).toBe(first);
    // It rests, then grows somewhere new: the lock is gone and it chops again.
    site.tree = null;
    site.nextAtTick = sim.tickCount;
    sim.woodTrees.rev++;
    for (let i = 0; i < 20 * 15 + 1 && !site.tree; i++) sim.tick();
    expect(site.tree).not.toBeNull();
    expect(meta.nodeHarvestReadyAt[row.id]).toBeUndefined();
    expect(sim.nodeHarvestableByMe(row.id)).toBe(true);
    // The new tree may be a higher wood; keep it Ironbark for the starter axe.
    sim.woodTrees.hold(row.id, (site.tree as { spot: number } | null)?.spot ?? 0, 1);
    const node = sim.gatherNodes.find((n) => n.id === row.id);
    if (!node) throw new Error('no tree');
    sim.player.pos = {
      x: node.pos.x + 2,
      y: groundHeight(node.pos.x + 2, node.pos.z, WORLD_SEED),
      z: node.pos.z,
    };
    sim.player.prevPos = { ...sim.player.pos };
    chop();
    // The new tree may be any wood of the zone.
    const all = ['ironbark_log', 'ashwood_log', 'elderwood_log'].reduce(
      (n, id) => n + logs(sim, id),
      0,
    );
    expect(all).toBeGreaterThan(first);
  });

  it('climbs the axe ladder: any axe, then a tier 2 at 40 skill, then a tier 3 at 70', () => {
    const cases = [
      [2, 'handaxe', 0, 'ashwood_log', false],
      [2, 'felling_axe', 40, 'ashwood_log', true],
      [3, 'felling_axe', 40, 'elderwood_log', false],
      [3, 'ironbark_axe', 69, 'elderwood_log', false],
      [3, 'ironbark_axe', 70, 'elderwood_log', true],
    ] as const;
    for (const [tier, axe, skill, log, fells] of cases) {
      const { sim, chop } = setup(tier, axe, skill);
      chop();
      expect(logs(sim, log) > 0, `${axe} at ${skill} on tier ${tier}`).toBe(fells);
    }
  });

  it('cannot be chopped where it used to stand, or while it rests', () => {
    const { sim, row, chop } = setup(1, 'handaxe', 0);
    sim.woodTrees.hold(row.id, 2, 1);
    chop();
    expect(logs(sim, 'ironbark_log')).toBe(0);
    const site = sim.woodTrees.sites.find((s) => s.row.id === row.id);
    if (!site) throw new Error('no site');
    site.tree = null;
    sim.woodTrees.rev++;
    expect(sim.gatherNodes.some((n) => n.id === row.id)).toBe(false);
    chop();
    expect(logs(sim, 'ironbark_log')).toBe(0);
  });
});
