// Herb patch nodes: the same engine and rules as the trees and veins
// (wood_trees.test.ts, ore_veins.test.ts), on open grassy plains, with the patch's own
// herb and sickle ladder.
import { describe, expect, it } from 'vitest';
import { beginChunkGeometry, fillChunkVertexRow } from '../src/render/terrain_chunk_build';
import { isBlocked, lineOfSightClear } from '../src/sim/colliders';
import { GATHER_NODES } from '../src/sim/content/gather_nodes';
import {
  HERB_BY_TIER,
  HERB_SITE_RADIUS,
  HERB_SITES_PER_ZONE,
  HERB_ZONES,
  type HerbTier,
  herbTiersOf,
} from '../src/sim/content/herb_sites';
import { ORE_ZONES } from '../src/sim/content/ore_sites';
import { ZONES, zoneContaining } from '../src/sim/data';
import { PLAYER_BODY_RADIUS } from '../src/sim/pathfind';
import { materialOfNode, NODE_HARVEST_TABLE } from '../src/sim/professions/gathering';
import { herbTierOfItem, siteGradesOf } from '../src/sim/professions/site_materials';
import { groundSightClear, nearestNaturalTree } from '../src/sim/professions/wood_natural_trees';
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

const HERBS = GATHER_NODES.filter((n) => n.type === 'herb');
const ALL = HERBS.flatMap((row) => woodSiteSpots(row.id).map((p) => ({ row, ...p })));
const OTHER_SPOTS = GATHER_NODES.filter((n) => n.type !== 'herb').flatMap((row) =>
  woodSiteSpots(row.id),
);
/** Zones whose own grass is not green: there the grass layer itself is the meadow. */
const OWN_COLOR_MEADOW = new Set(['amberfall', 'nightbloom']);

const ring = (x: number, z: number, r: number, n: number) =>
  Array.from({ length: n }, (_, k) => {
    const a = (k / n) * Math.PI * 2;
    return { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r };
  });

/** The ground the terrain paints at a spot: the renderer's own chunk builder, run on a
 *  small chunk with a vertex exactly there. */
function painted(x: number, z: number): { grass: number; r: number; g: number; b: number } {
  const st = beginChunkGeometry(x - 6, z - 6, 12, 3, WORLD_SEED, true, 0, false);
  for (let gj = 0; gj < st.gh; gj++) fillChunkVertexRow(st, gj);
  for (let v = 0; v < st.gw * st.gh; v++) {
    if (Math.abs(st.positions[v * 3] - x) > 0.01 || Math.abs(st.positions[v * 3 + 2] - z) > 0.01)
      continue;
    const [r, g, b] = [st.colors[v * 3], st.colors[v * 3 + 1], st.colors[v * 3 + 2]];
    return { grass: st.splats?.[v * 4] ?? 0, r, g, b };
  }
  throw new Error(`no vertex at ${x},${z}`);
}

describe('the surveyed ground', () => {
  it('gives every gathering zone eight herb sites, and the tutorial none', () => {
    for (const zone of ZONES) {
      const want = zone.id === 'proving_shore' ? 0 : HERB_SITES_PER_ZONE;
      expect(HERBS.filter((s) => s.zoneId === zone.id).length, zone.id).toBe(want);
    }
    expect(new Set(GATHER_NODES.map((s) => s.id)).size).toBe(GATHER_NODES.length);
    // The survey seats eight or more spots a site; the harvest-reach pass
    // (scripts/lib/site_spot_reach.ts) later took the spots with a cliff or sea in
    // reach off the approved layout, leaving these sites fewer.
    const PRUNED: Record<string, number> = { herb_thornpeak_8: 6, herb_farshore_isle_1: 6 };
    for (const s of HERBS) {
      const n = woodSiteSpots(s.id).length;
      if (s.id in PRUNED) expect(n, s.id).toBe(PRUNED[s.id]);
      else expect(n, s.id).toBeGreaterThanOrEqual(8);
    }
  });

  it('grows every herb on meadow: green turf, never snow or scorch', () => {
    for (const p of ALL) {
      // The Drakelands herbs also grow out on the dunes (checked on their own below).
      if (p.row.zoneId === 'drakelands') continue;
      const at = `${p.row.id} ${p.x},${p.z}`;
      const ground = painted(p.x, p.z);
      expect(ground.grass, at).toBeGreaterThanOrEqual(0.8);
      const green = ground.g > ground.r * 1.08 && ground.g > ground.b * 1.15;
      if (OWN_COLOR_MEADOW.has(p.row.zoneId)) continue;
      if (p.row.zoneId === 'frostveil') {
        // Thawed ground, or the lee of the pine woods: never the open snowfield.
        const thawed = green || Math.max(ground.r, ground.g, ground.b) < 0.75;
        const sheltered = nearestNaturalTree(WORLD_SEED, p.x, p.z) <= 10;
        expect(thawed || sheltered, at).toBe(true);
        continue;
      }
      expect(green, at).toBe(true);
    }
  }, 120_000);

  it('spreads the Drakelands herbs from the forest out onto the dunes, short of the volcano', () => {
    const drake = ALL.filter((p) => p.row.zoneId === 'drakelands');
    expect(drake.length).toBeGreaterThan(0);
    // The belt's scorch begins near z 2260 (render/terrain_chunk_build.ts): every herb
    // stays a hundred yards short of it.
    for (const p of drake) expect(p.z, `${p.row.id} ${p.x},${p.z}`).toBeLessThanOrEqual(2160);
    // Not all crowded round Wyrmwatch: at least four sites stand out on the dunes.
    const northern = HERBS.filter(
      (s) => s.zoneId === 'drakelands' && woodSiteSpots(s.id).some((q) => q.z >= 2040),
    );
    expect(northern.length).toBeGreaterThanOrEqual(4);
  });

  it('keeps every spot dry, level, unobstructed, workable and in its own zone', () => {
    for (const p of ALL) {
      const at = `${p.row.id} ${p.x},${p.z}`;
      expect(zoneContaining(p.x, p.z)?.id, at).toBe(p.row.zoneId);
      expect(groundHeight(p.x, p.z, WORLD_SEED), at).toBeGreaterThan(waterLevel() + 1);
      const steepest = p.row.zoneId === 'frostveil' ? 0.5 : 0.35;
      expect(terrainSteepness(p.x, p.z, WORLD_SEED), at).toBeLessThanOrEqual(steepest);
      expect(isBlocked(WORLD_SEED, p.x, p.z, 1.2), at).toBe(false);
      for (const q of ring(p.x, p.z, 1.8, 8))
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

  it('keeps a site inside its 30 yard circle, out of the town and off tree and vein sites', () => {
    for (const s of HERBS) {
      const spots = woodSiteSpots(s.id);
      const hub = ZONES.find((z) => z.id === s.zoneId)?.hub;
      if (!hub) throw new Error(s.zoneId);
      for (const a of spots) {
        expect(Math.hypot(a.x - hub.x, a.z - hub.z), s.id).toBeGreaterThan(hub.radius + 12);
        const widest = Math.max(...spots.map((b) => Math.hypot(a.x - b.x, a.z - b.z)));
        expect(widest, s.id).toBeLessThanOrEqual(HERB_SITE_RADIUS * 2);
        let nearest = Number.POSITIVE_INFINITY;
        for (const t of OTHER_SPOTS) nearest = Math.min(nearest, Math.hypot(a.x - t.x, a.z - t.z));
        expect(nearest, `${s.id} ${a.x},${a.z}`).toBeGreaterThanOrEqual(12);
      }
    }
  });

  it('can tell a bad spot: the Frostveil snowfield is not meadow', () => {
    const hub = ZONES.find((z) => z.id === 'frostveil')?.hub;
    if (!hub) throw new Error('hub');
    // Somewhere out on the open snow north of the hub.
    let snow = 0;
    for (let dz = 30; dz <= 90; dz += 3) {
      const x = Math.round(hub.x / 3) * 3;
      const z = Math.round((hub.z + dz) / 3) * 3;
      const ground = painted(x, z);
      if (ground.grass >= 0.8 && Math.min(ground.r, ground.g, ground.b) > 0.75) snow++;
    }
    expect(snow).toBeGreaterThan(0);
  });
});

const fakeCtx = () =>
  ({ tickCount: 0, players: new Map(), entities: new Map() }) as unknown as SimContext & {
    tickCount: number;
  };
const SWEEP = Math.round(15 / DT);

describe('the herbs', () => {
  it("holds Sheenleaf, Goldleaf and Sunpetal, with the tree and vein tables' zones and mixes", () => {
    expect(HERB_BY_TIER).toEqual({ 1: 'silverleaf_herb', 2: 'goldleaf_herb', 3: 'sunpetal_herb' });
    expect(Object.keys(HERB_ZONES).sort()).toEqual(Object.keys(ORE_ZONES).sort());
    for (const [id, z] of Object.entries(HERB_ZONES)) expect(z, id).toEqual(ORE_ZONES[id]);
    expect(herbTiersOf('eastbrook_vale')).toEqual([1, 2]);
    expect(herbTiersOf('thornpeak_heights')).toEqual([2, 3]);
  });

  it('grows the mix it declares and keeps 4 to 8 up a zone, over a long run', () => {
    const state = new WoodTreeState(WORLD_SEED, 4243, undefined);
    const ctx = fakeCtx();
    const grown = new Map<string, number[]>();
    const lastRev = new Map<string, unknown>();
    let most = 0;
    for (let t = 0; t < 12 * 60 * 60 * 20; t += SWEEP) {
      ctx.tickCount = t;
      state.sweep(ctx);
      const up = new Map<string, number>();
      for (const s of state.sites) {
        if (!s.tree || s.row.type !== 'herb') continue;
        up.set(s.row.zoneId, (up.get(s.row.zoneId) ?? 0) + 1);
        if (lastRev.get(s.row.id) !== s.tree) {
          lastRev.set(s.row.id, s.tree);
          const tally = grown.get(s.row.zoneId) ?? [0, 0, 0];
          tally[s.tree.tier - 1]++;
          grown.set(s.row.zoneId, tally);
        }
      }
      for (const [id, z] of Object.entries(HERB_ZONES)) {
        expect(up.get(id) ?? 0, id).toBeGreaterThanOrEqual(z.min);
        most = Math.max(most, up.get(id) ?? 0);
      }
    }
    expect(most).toBe(8);
    for (const [id, tally] of grown) {
      const total = tally[0] + tally[1] + tally[2];
      HERB_ZONES[id].mix.forEach((pct, i) => {
        const got = (tally[i] / total) * 100;
        if (pct === 0) expect(got, id).toBe(0);
        else expect(Math.abs(got - pct), `${id} tier ${i + 1} ${got}`).toBeLessThan(14);
      });
    }
  });

  it('round trips the wire as herbs, each at its spot with its herb as its tier', () => {
    const state = new WoodTreeState(WORLD_SEED, 9, undefined);
    const herbs = decodeLiveNodes(JSON.parse(state.wireJson()), undefined).filter(
      (n) => n.type === 'herb',
    );
    const sites = state.sites.filter((s) => s.row.type === 'herb');
    expect(herbs.length).toBe(sites.filter((s) => s.tree).length);
    for (const site of sites) {
      const node = herbs.find((n) => n.id === site.row.id);
      if (!site.tree) {
        expect(node).toBeUndefined();
        continue;
      }
      expect(node?.herb).toBe(site.tree.tier);
      expect(node?.tier).toBe(site.tree.tier);
      expect(node?.ore).toBeUndefined();
      expect(node?.wood).toBeUndefined();
      expect(node?.pos).toEqual(site.spots[site.tree.spot]);
    }
  });

  it('gives the herb of the patch, whatever the zone, and counts each site for its mix', () => {
    for (const tier of [1, 2, 3] as HerbTier[]) {
      const node = { type: 'herb' as const, zoneId: 'eastbrook_vale', herb: tier };
      expect(materialOfNode(node).itemId).toBe(HERB_BY_TIER[tier]);
      expect(herbTierOfItem(`fine_${HERB_BY_TIER[tier]}`)).toBe(tier);
    }
    expect(herbTierOfItem('copper_ore')).toBe(0);
    expect(siteGradesOf(HERBS[0])).toEqual(herbTiersOf(HERBS[0].zoneId));
  });

  it('has no collision and no respawn timer of its own', () => {
    expect(GATHER_NODE_BODIES.herb).toBeNull();
    expect(NODE_HARVEST_TABLE.herb.respawnSeconds).toBe(TREE_CHOP_LOCK_SEC);
  });
});

describe('picking one', () => {
  function setup(tier: HerbTier, sickle: string, skill: number) {
    const sim = new Sim({ seed: WORLD_SEED, playerClass: 'hunter' });
    const row = HERBS.find((s) => s.zoneId === 'willowfen');
    if (!row) throw new Error('no site');
    sim.woodTrees.hold(row.id, 0, tier);
    const node = sim.gatherNodes.find((n) => n.id === row.id);
    if (!node) throw new Error('no herb');
    for (const e of sim.entities.values()) if (e.kind === 'mob') e.dead = true;
    sim.player.pos = {
      x: node.pos.x + 1.6,
      y: groundHeight(node.pos.x + 1.6, node.pos.z, WORLD_SEED),
      z: node.pos.z,
    };
    sim.player.prevPos = { ...sim.player.pos };
    const meta = [...sim.players.values()][0];
    meta.gatheringProficiency.herbalism = skill;
    sim.addItem(sickle, 1);
    const pick = () => {
      sim.harvestNode(row.id);
      for (let i = 0; i < 20 * 4; i++) sim.tick();
    };
    return { sim, row, meta, pick };
  }

  const herbs = (sim: Sim, item: string) =>
    sim.inventory
      .filter((s) => s.itemId === item || s.itemId === `fine_${item}`)
      .reduce((n, s) => n + s.count, 0);

  it('is picked once per player until it grows again, then once more', () => {
    const { sim, row, meta, pick } = setup(1, 'gathering_sickle', 0);
    const site = sim.woodTrees.sites.find((s) => s.row.id === row.id);
    if (!site) throw new Error('no site');
    site.nextAtTick = sim.tickCount + 10 * 60 * 20;
    pick();
    const first = herbs(sim, 'silverleaf_herb');
    // The yield is the one every herb has always had: 1 to 4 units by rarity.
    expect(first).toBeGreaterThanOrEqual(1);
    expect(first).toBeLessThanOrEqual(4 * 5);
    const lock = meta.nodeHarvestReadyAt[row.id] - sim.time;
    expect(lock).toBeGreaterThan(10 * 60 - 10);
    expect(lock).toBeLessThanOrEqual(TREE_CHOP_LOCK_SEC);
    expect(sim.nodeHarvestableByMe(row.id)).toBe(false);
    pick();
    expect(herbs(sim, 'silverleaf_herb')).toBe(first);
    site.tree = null;
    site.nextAtTick = sim.tickCount;
    sim.woodTrees.rev++;
    for (let i = 0; i < 20 * 15 + 1 && !site.tree; i++) sim.tick();
    expect(site.tree).not.toBeNull();
    expect(meta.nodeHarvestReadyAt[row.id]).toBeUndefined();
    expect(sim.nodeHarvestableByMe(row.id)).toBe(true);
  });

  it('climbs the sickle ladder: any sickle, then a tier 2 at 40 skill, then a tier 3 at 70', () => {
    const cases = [
      [2, 'gathering_sickle', 0, 'goldleaf_herb', false],
      [2, 'bronze_sickle', 40, 'goldleaf_herb', true],
      [3, 'bronze_sickle', 40, 'sunpetal_herb', false],
      [3, 'silverleaf_sickle', 69, 'sunpetal_herb', false],
      [3, 'silverleaf_sickle', 70, 'sunpetal_herb', true],
    ] as const;
    for (const [tier, sickle, skill, herb, picks] of cases) {
      const { sim, pick } = setup(tier, sickle, skill);
      pick();
      expect(herbs(sim, herb) > 0, `${sickle} at ${skill} on tier ${tier}`).toBe(picks);
    }
  });

  it('cannot be picked while it rests', () => {
    const { sim, row, pick } = setup(1, 'gathering_sickle', 0);
    const site = sim.woodTrees.sites.find((s) => s.row.id === row.id);
    if (!site) throw new Error('no site');
    site.tree = null;
    sim.woodTrees.rev++;
    expect(sim.gatherNodes.some((n) => n.id === row.id)).toBe(false);
    pick();
    expect(herbs(sim, 'silverleaf_herb')).toBe(0);
  });
});
