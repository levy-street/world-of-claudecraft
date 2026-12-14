// Ore vein nodes: the same engine and rules as the trees (wood_trees.test.ts), on
// ground at the foot of hills and mountains, with the vein's own ore and pick ladder.
import { describe, expect, it } from 'vitest';
import { isBlocked, lineOfSightClear } from '../src/sim/colliders';
import { GATHER_NODES } from '../src/sim/content/gather_nodes';
import {
  ORE_BY_TIER,
  ORE_RELIEF_MIN,
  ORE_RELIEF_REACH,
  ORE_SITE_RADIUS,
  ORE_SITES_PER_ZONE,
  ORE_ZONES,
  type OreTier,
  oreTiersOf,
} from '../src/sim/content/ore_sites';
import { WOOD_ZONES } from '../src/sim/content/wood_sites';
import { ZONES, zoneContaining } from '../src/sim/data';
import { PLAYER_BODY_RADIUS, PLAYER_MAX_CLIMB_SLOPE } from '../src/sim/pathfind';
import { materialOfNode, NODE_HARVEST_TABLE } from '../src/sim/professions/gathering';
import { oreTierOfItem, siteGradesOf } from '../src/sim/professions/site_materials';
import { groundSightClear } from '../src/sim/professions/wood_natural_trees';
import {
  decodeLiveNodes,
  TREE_CHOP_LOCK_SEC,
  WoodTreeState,
  woodSiteSpots,
} from '../src/sim/professions/wood_trees';
import { GATHER_NODE_BODIES } from '../src/sim/prop_layout';
import { Sim } from '../src/sim/sim';
import type { SimContext } from '../src/sim/sim_context';
import { DT } from '../src/sim/types';
import { groundHeight, terrainSteepness, waterLevel } from '../src/sim/world';
import { WORLD_SEED } from '../src/sim/world_seed';

const VEINS = GATHER_NODES.filter((n) => n.type === 'ore');
const TREES = GATHER_NODES.filter((n) => n.type === 'wood');
const ALL = VEINS.flatMap((row) => woodSiteSpots(row.id).map((p) => ({ row, ...p })));
const TREE_SPOTS = TREES.flatMap((row) => woodSiteSpots(row.id));

const ring = (x: number, z: number, r: number, n: number) =>
  Array.from({ length: n }, (_, k) => {
    const a = (k / n) * Math.PI * 2;
    return { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r };
  });

describe('the surveyed ground', () => {
  it('gives every gathering zone eight vein sites, and the tutorial none', () => {
    for (const zone of ZONES) {
      const want = zone.id === 'proving_shore' ? 0 : ORE_SITES_PER_ZONE;
      expect(VEINS.filter((s) => s.zoneId === zone.id).length, zone.id).toBe(want);
    }
    expect(new Set(GATHER_NODES.map((s) => s.id)).size).toBe(GATHER_NODES.length);
    // The survey seats eight or more spots a site; the harvest-reach pass
    // (scripts/lib/site_spot_reach.ts) later took the spots with sea in reach off the
    // approved layout, leaving these sites fewer. Every site keeps room to move.
    const PRUNED: Record<string, number> = {
      ore_nightbloom_1: 4,
      ore_nightbloom_8: 5,
      ore_palmreach_7: 7,
      ore_evergarden_6: 7,
      ore_galecrest_6: 6,
      ore_galecrest_7: 7,
    };
    for (const s of VEINS) {
      const n = woodSiteSpots(s.id).length;
      if (s.id in PRUNED) expect(n, s.id).toBe(PRUNED[s.id]);
      else expect(n, s.id).toBeGreaterThanOrEqual(8);
    }
  });

  it('puts every spot at the foot of a hill or mountain', () => {
    for (const p of ALL) {
      const y = groundHeight(p.x, p.z, WORLD_SEED);
      let foot = false;
      for (let r = 5; r <= ORE_RELIEF_REACH && !foot; r += 3)
        for (const q of ring(p.x, p.z, r, 16)) {
          foot =
            groundHeight(q.x, q.z, WORLD_SEED) - y >= ORE_RELIEF_MIN ||
            (r <= 11 && terrainSteepness(q.x, q.z, WORLD_SEED) > PLAYER_MAX_CLIMB_SLOPE * 1.2);
          if (foot) break;
        }
      expect(foot, `${p.row.id} ${p.x},${p.z}`).toBe(true);
    }
  }, 120_000);

  it('keeps every spot dry, gentle, unobstructed, workable and in its own zone', () => {
    for (const p of ALL) {
      const at = `${p.row.id} ${p.x},${p.z}`;
      expect(zoneContaining(p.x, p.z)?.id, at).toBe(p.row.zoneId);
      expect(groundHeight(p.x, p.z, WORLD_SEED), at).toBeGreaterThan(waterLevel() + 1);
      expect(terrainSteepness(p.x, p.z, WORLD_SEED), at).toBeLessThanOrEqual(0.6);
      expect(isBlocked(WORLD_SEED, p.x, p.z, 1.8), at).toBe(false);
      for (const q of ring(p.x, p.z, 2.6, 8))
        expect(isBlocked(WORLD_SEED, q.x, q.z, PLAYER_BODY_RADIUS), at).toBe(false);
    }
  });

  it('keeps every spot in plain sight from 12 yards on most bearings', () => {
    for (const p of ALL) {
      const clear = ring(p.x, p.z, 12, 12).filter(
        (from) => lineOfSightClear(WORLD_SEED, from, p) && groundSightClear(WORLD_SEED, from, p),
      ).length;
      expect(clear, `${p.row.id} ${p.x},${p.z}`).toBeGreaterThanOrEqual(9);
    }
  });

  it('keeps a site inside its 30 yard circle, out of the town and off the tree sites', () => {
    for (const s of VEINS) {
      const spots = woodSiteSpots(s.id);
      const hub = ZONES.find((z) => z.id === s.zoneId)?.hub;
      if (!hub) throw new Error(s.zoneId);
      for (const a of spots) {
        expect(Math.hypot(a.x - hub.x, a.z - hub.z), s.id).toBeGreaterThan(hub.radius + 12);
        const widest = Math.max(...spots.map((b) => Math.hypot(a.x - b.x, a.z - b.z)));
        expect(widest, s.id).toBeLessThanOrEqual(ORE_SITE_RADIUS * 2);
        let nearestTree = Number.POSITIVE_INFINITY;
        for (const t of TREE_SPOTS)
          nearestTree = Math.min(nearestTree, Math.hypot(a.x - t.x, a.z - t.z));
        expect(nearestTree, `${s.id} ${a.x},${a.z}`).toBeGreaterThanOrEqual(12);
      }
    }
  });

  it('can tell a bad spot: open flat meadow is no hill foot', () => {
    // The Eastbrook hub plaza: flat for well past the relief reach.
    const hub = ZONES.find((z) => z.id === 'eastbrook_vale')?.hub;
    if (!hub) throw new Error('hub');
    const y = groundHeight(hub.x, hub.z, WORLD_SEED);
    const rise = Math.max(
      ...ring(hub.x, hub.z, ORE_RELIEF_REACH, 16).map(
        (q) => groundHeight(q.x, q.z, WORLD_SEED) - y,
      ),
    );
    expect(rise).toBeLessThan(ORE_RELIEF_MIN);
  });
});

const fakeCtx = () =>
  ({ tickCount: 0, players: new Map(), entities: new Map() }) as unknown as SimContext & {
    tickCount: number;
  };
const SWEEP = Math.round(15 / DT);

describe('the veins', () => {
  it("holds copper, iron and osmium, with the tree table's zones and mixes", () => {
    expect(ORE_BY_TIER).toEqual({ 1: 'copper_ore', 2: 'iron_ore', 3: 'thorium_ore' });
    expect(Object.keys(ORE_ZONES).sort()).toEqual(Object.keys(WOOD_ZONES).sort());
    for (const [id, z] of Object.entries(ORE_ZONES)) expect(z, id).toEqual(WOOD_ZONES[id]);
    expect(oreTiersOf('eastbrook_vale')).toEqual([1, 2]);
    expect(oreTiersOf('thornpeak_heights')).toEqual([2, 3]);
  });

  it('surfaces the mix it declares and keeps 4 to 8 up a zone, over a long run', () => {
    const state = new WoodTreeState(WORLD_SEED, 4242, undefined);
    const ctx = fakeCtx();
    const grown = new Map<string, number[]>();
    const lastRev = new Map<string, unknown>();
    let most = 0;
    for (let t = 0; t < 12 * 60 * 60 * 20; t += SWEEP) {
      ctx.tickCount = t;
      state.sweep(ctx);
      const up = new Map<string, number>();
      for (const s of state.sites) {
        if (!s.tree || s.row.type !== 'ore') continue;
        up.set(s.row.zoneId, (up.get(s.row.zoneId) ?? 0) + 1);
        if (lastRev.get(s.row.id) !== s.tree) {
          lastRev.set(s.row.id, s.tree);
          const tally = grown.get(s.row.zoneId) ?? [0, 0, 0];
          tally[s.tree.tier - 1]++;
          grown.set(s.row.zoneId, tally);
        }
      }
      for (const [id, z] of Object.entries(ORE_ZONES)) {
        expect(up.get(id) ?? 0, id).toBeGreaterThanOrEqual(z.min);
        most = Math.max(most, up.get(id) ?? 0);
      }
    }
    expect(most).toBe(8);
    for (const [id, tally] of grown) {
      const total = tally[0] + tally[1] + tally[2];
      ORE_ZONES[id].mix.forEach((pct, i) => {
        const got = (tally[i] / total) * 100;
        if (pct === 0) expect(got, id).toBe(0);
        else expect(Math.abs(got - pct), `${id} tier ${i + 1} ${got}`).toBeLessThan(14);
      });
    }
  });

  it('round trips the wire as veins, each at its spot with its ore as its tier', () => {
    const state = new WoodTreeState(WORLD_SEED, 7, undefined);
    const veins = decodeLiveNodes(JSON.parse(state.wireJson()), undefined).filter(
      (n) => n.type === 'ore',
    );
    const sites = state.sites.filter((s) => s.row.type === 'ore');
    expect(veins.length).toBe(sites.filter((s) => s.tree).length);
    for (const site of sites) {
      const node = veins.find((n) => n.id === site.row.id);
      if (!site.tree) continue;
      expect(node?.ore).toBe(site.tree.tier);
      expect(node?.tier).toBe(site.tree.tier);
      expect(node?.wood).toBeUndefined();
      expect(node?.pos).toEqual(site.spots[site.tree.spot]);
    }
  });

  it('gives the ore of the vein, whatever the zone, and counts each site for its mix', () => {
    for (const tier of [1, 2, 3] as OreTier[]) {
      const node = { type: 'ore' as const, zoneId: 'eastbrook_vale', ore: tier };
      expect(materialOfNode(node).itemId).toBe(ORE_BY_TIER[tier]);
      expect(oreTierOfItem(`fine_${ORE_BY_TIER[tier]}`)).toBe(tier);
    }
    expect(oreTierOfItem('ironbark_log')).toBe(0);
    expect(siteGradesOf(VEINS[0])).toEqual(oreTiersOf(VEINS[0].zoneId));
  });

  it('has no collision and no respawn timer of its own', () => {
    expect(GATHER_NODE_BODIES.ore).toBeNull();
    expect(NODE_HARVEST_TABLE.ore.respawnSeconds).toBe(TREE_CHOP_LOCK_SEC);
  });
});

describe('mining one', () => {
  function setup(tier: OreTier, pick: string, skill: number) {
    const sim = new Sim({ seed: WORLD_SEED, playerClass: 'hunter' });
    const row = VEINS.find((s) => s.zoneId === 'frostveil');
    if (!row) throw new Error('no site');
    sim.woodTrees.hold(row.id, 0, tier);
    const node = sim.gatherNodes.find((n) => n.id === row.id);
    if (!node) throw new Error('no vein');
    for (const e of sim.entities.values()) if (e.kind === 'mob') e.dead = true;
    sim.player.pos = {
      x: node.pos.x + 2.4,
      y: groundHeight(node.pos.x + 2.4, node.pos.z, WORLD_SEED),
      z: node.pos.z,
    };
    sim.player.prevPos = { ...sim.player.pos };
    const meta = [...sim.players.values()][0];
    meta.gatheringProficiency.mining = skill;
    sim.addItem(pick, 1);
    const mine = () => {
      sim.harvestNode(row.id);
      for (let i = 0; i < 20 * 4; i++) sim.tick();
    };
    return { sim, row, meta, mine };
  }

  const ores = (sim: Sim, item: string) =>
    sim.inventory
      .filter((s) => s.itemId === item || s.itemId === `fine_${item}`)
      .reduce((n, s) => n + s.count, 0);

  it('is mined once per player until it surfaces again, then once more', () => {
    const { sim, row, meta, mine } = setup(1, 'copper_mining_pick', 0);
    const site = sim.woodTrees.sites.find((s) => s.row.id === row.id);
    if (!site) throw new Error('no site');
    site.nextAtTick = sim.tickCount + 10 * 60 * 20;
    mine();
    const first = ores(sim, 'copper_ore');
    expect(first).toBeGreaterThan(0);
    const lock = meta.nodeHarvestReadyAt[row.id] - sim.time;
    expect(lock).toBeGreaterThan(10 * 60 - 10);
    expect(lock).toBeLessThanOrEqual(TREE_CHOP_LOCK_SEC);
    expect(sim.nodeHarvestableByMe(row.id)).toBe(false);
    mine();
    expect(ores(sim, 'copper_ore')).toBe(first);
    // It sinks, then surfaces somewhere new: the lock is gone.
    site.tree = null;
    site.nextAtTick = sim.tickCount;
    sim.woodTrees.rev++;
    for (let i = 0; i < 20 * 15 + 1 && !site.tree; i++) sim.tick();
    expect(site.tree).not.toBeNull();
    expect(meta.nodeHarvestReadyAt[row.id]).toBeUndefined();
    expect(sim.nodeHarvestableByMe(row.id)).toBe(true);
  });

  it('climbs the pick ladder: any pick, then a tier 2 at 40 skill, then a tier 3 at 70', () => {
    const cases = [
      [2, 'copper_mining_pick', 0, 'iron_ore', false],
      [2, 'iron_mining_pick', 40, 'iron_ore', true],
      [3, 'iron_mining_pick', 40, 'thorium_ore', false],
      [3, 'mithril_mining_pick', 69, 'thorium_ore', false],
      [3, 'mithril_mining_pick', 70, 'thorium_ore', true],
    ] as const;
    for (const [tier, pick, skill, ore, mines] of cases) {
      const { sim, mine } = setup(tier, pick, skill);
      mine();
      expect(ores(sim, ore) > 0, `${pick} at ${skill} on tier ${tier}`).toBe(mines);
    }
  });

  it('cannot be mined while it rests', () => {
    const { sim, row, mine } = setup(1, 'copper_mining_pick', 0);
    const site = sim.woodTrees.sites.find((s) => s.row.id === row.id);
    if (!site) throw new Error('no site');
    site.tree = null;
    sim.woodTrees.rev++;
    expect(sim.gatherNodes.some((n) => n.id === row.id)).toBe(false);
    mine();
    expect(ores(sim, 'copper_ore')).toBe(0);
  });
});
