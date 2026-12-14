// Copper Dig pathing: the gather nodes on the site engine are NOT solid.
//
// Ore and wood nodes once had real colliders (GATHER_NODE_BODIES in prop_layout.ts,
// built into circles by colliders.ts staticWorldColliders), and six copper veins ringed
// the Copper Dig, the Deeprock kobold camp's ground, as a field of obstacles a pursuing
// mob had to round. Every gather kind now lives on the site engine
// (content/site_kinds.ts): its node moves between surveyed spots
// (professions/wood_trees.ts), and the collider grid is static, so a site kind carries
// no body at all. This file pins that new premise from four sides:
//
//   1. Every site kind's body is null (the table, read directly).
//   2. The OLD authored Copper Dig vein rows (kept only as terrain anchors,
//      GATHER_TERRAIN_ANCHORS) carry no collider: the circle each one used to add
//      is gone from the collider set.
//   3. No live gather node row stands on blocked ground, so no node adds a collider.
//   4. Driven through the REAL sim loop: a Deeprock Digger closes on a player standing
//      in the old vein pocket by walking straight through where a vein body stood, so
//      a body left behind in the collider set would be caught on the chase itself.
//
// The seed is the shipped world seed and only that one: the old vein coordinates and
// camp anchors are hand-authored against THIS world.

import { describe, expect, it } from 'vitest';
import { isBlocked, queryOpenWorldColliders } from '../src/sim/colliders';
import { GATHER_TERRAIN_ANCHORS } from '../src/sim/content/gather_nodes';
import { SITE_NODE_TYPES } from '../src/sim/content/site_kinds';
import { GATHER_NODES, MOBS, ZONES } from '../src/sim/data';
import { MAX_AGGRO_RADIUS } from '../src/sim/mob/locomotion';
import { PLAYER_BODY_RADIUS } from '../src/sim/pathfind';
import { GATHER_NODE_BODIES } from '../src/sim/prop_layout';
import { Sim } from '../src/sim/sim';
import { MELEE_RANGE } from '../src/sim/types';
import { groundHeight } from '../src/sim/world';
import { WORLD_SEED } from '../src/sim/world_seed';

// mob/locomotion.ts and sim.moveToward resolve every mob step at
// `const BODY_RADIUS = PLAYER_BODY_RADIUS`, so a mob body is the same disc.
const MOB_BODY_RADIUS = PLAYER_BODY_RADIUS;
// The radius the ore vein body had before the site engine (literal, on purpose: the
// table no longer carries it). It only shapes the fixture pocket below.
const OLD_ORE_R = 0.44;

const EASTBROOK_ID = 'eastbrook_vale';
// The landmark q_prof_intro sends a level 1 miner to, read from the live POI
// table so a relocation moves this fixture with it instead of failing it.
const COPPER_DIG = (() => {
  const poi = ZONES.find((z) => z.id === EASTBROOK_ID)?.pois.find((p) => p.id === 'copper_dig');
  if (!poi) throw new Error('the copper_dig POI left the zone table');
  return { x: poi.x, z: poi.z };
})();
// The old Eastbrook veins all sat inside this ring of the landmark; reused here only
// to pin that the six rows found ARE the old dig field.
const DIG_RING = 20;

interface Point {
  x: number;
  z: number;
}

function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

/** Distance from `p` to the SEGMENT `a`-`b` (clamped projection). */
function distToSegment(p: Point, a: Point, b: Point): number {
  const vx = b.x - a.x;
  const vz = b.z - a.z;
  const len2 = vx * vx + vz * vz;
  if (len2 < 1e-9) return dist(p, a);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.z - a.z) * vz) / len2));
  return dist(p, { x: a.x + vx * t, z: a.z + vz * t });
}

/** The old authored Copper Dig vein rows, now terrain anchors only. */
function oldEastbrookVeins() {
  return GATHER_TERRAIN_ANCHORS.filter((n) => n.zoneId === EASTBROOK_ID && n.type === 'ore');
}

/** The two old veins whose bodies left the tightest lane between them. */
function tightestVeinPair(veins: ReturnType<typeof oldEastbrookVeins>) {
  let best: { a: (typeof veins)[number]; b: (typeof veins)[number]; centers: number } | null = null;
  for (let i = 0; i < veins.length; i++) {
    for (let j = i + 1; j < veins.length; j++) {
      const centers = dist(veins[i].pos, veins[j].pos);
      if (!best || centers < best.centers) best = { a: veins[i], b: veins[j], centers };
    }
  }
  if (!best) throw new Error('no vein pair to measure');
  return best;
}

describe('the Copper Dig is open ground (site nodes carry no body)', () => {
  it('every kind on the site engine has a null body', () => {
    expect([...SITE_NODE_TYPES].sort()).toEqual(['ore', 'wood']);
    for (const type of SITE_NODE_TYPES) expect(GATHER_NODE_BODIES[type]).toBeNull();
  });

  it('the old Copper Dig vein rows block nothing', () => {
    const veins = oldEastbrookVeins();
    expect(veins).toHaveLength(6);
    // Non-vacuity: these six ARE the old dig field, not ore scattered zone-wide.
    for (const v of veins) expect(dist(v.pos, COPPER_DIG)).toBeLessThanOrEqual(DIG_RING);
    // Each centre used to carry its own solid disc (a circle collider centred on
    // the row); the collider set now holds none there.
    for (const v of veins) {
      const { x, z } = v.pos;
      const disc = queryOpenWorldColliders(WORLD_SEED, x - 1, z - 1, x + 1, z + 1, []).filter(
        (c) => c.type === 'circle' && Math.hypot(c.x - x, c.z - z) < 1e-6,
      );
      expect(disc, v.id).toEqual([]);
    }
  });

  it('no site node stands on blocked ground, so none adds a collider', () => {
    // A kind still on the static path keeps its solid body, so it blocks its own spot.
    const sites = GATHER_NODES.filter((n) =>
      (SITE_NODE_TYPES as readonly string[]).includes(n.type),
    );
    expect(sites.length).toBeGreaterThan(0);
    const blocked = sites
      .filter((n) => isBlocked(WORLD_SEED, n.pos.x, n.pos.z, PLAYER_BODY_RADIUS))
      .map((n) => n.id);
    expect(blocked).toEqual([]);
  });

  it('a Deeprock Digger walks straight through the old vein pocket to a player', () => {
    const veins = oldEastbrookVeins();
    // The tightest old pocket. The player stands hard against the ANCHOR vein's old
    // body, on the far side from its nearest NEIGHBOUR, so both old bodies sit on the
    // mob's approach line.
    const { a: anchor, b: neighbour, centers } = tightestVeinPair(veins);
    const ux = (anchor.pos.x - neighbour.pos.x) / centers;
    const uz = (anchor.pos.z - neighbour.pos.z) / centers;
    const standoff = OLD_ORE_R + PLAYER_BODY_RADIUS + 0.06;
    const stand: Point = { x: anchor.pos.x + ux * standoff, z: anchor.pos.z + uz * standoff };
    const APPROACH = 6;
    const start: Point = {
      x: neighbour.pos.x - ux * APPROACH,
      z: neighbour.pos.z - uz * APPROACH,
    };

    // The fixture is discriminating, asserted rather than assumed: the straight
    // mob-to-player segment runs through the neighbour's old body, and that body sits
    // outside the player's melee ring, so the mob must cross it to reach melee.
    expect(distToSegment(neighbour.pos, start, stand)).toBeLessThan(OLD_ORE_R + MOB_BODY_RADIUS);
    expect(dist(neighbour.pos, stand)).toBeGreaterThan(MELEE_RANGE);
    expect(isBlocked(WORLD_SEED, stand.x, stand.z, PLAYER_BODY_RADIUS)).toBe(false);
    expect(isBlocked(WORLD_SEED, start.x, start.z, MOB_BODY_RADIUS)).toBe(false);

    const sim = new Sim({ seed: WORLD_SEED, playerClass: 'warrior' });
    const player = sim.entities.get(sim.playerId)!;
    player.pos = { x: stand.x, y: groundHeight(stand.x, stand.z, WORLD_SEED), z: stand.z };
    player.prevPos = { ...player.pos };
    player.maxHp = 100000;
    player.hp = 100000;
    sim.rebucket(player);

    // A real camp mob: a Deeprock Digger moved to the approach point (spawn point
    // with it, so the leash anchors where it stands).
    const diggers = [...sim.entities.values()].filter(
      (e) => e.kind === 'mob' && e.templateId === 'tunnel_rat' && !e.dead,
    );
    expect(diggers.length).toBeGreaterThan(0);
    const mob = diggers[0];
    mob.pos = { x: start.x, y: groundHeight(start.x, start.z, WORLD_SEED), z: start.z };
    mob.prevPos = { ...mob.pos };
    mob.spawnPos = { ...mob.pos };
    mob.wanderTarget = null;
    mob.aiState = 'idle';
    sim.rebucket(mob);
    const effectiveAggro = Math.max(
      4,
      Math.min(MAX_AGGRO_RADIUS, MOBS.tunnel_rat.aggroRadius + (mob.level - player.level) * 1.5),
    );
    expect(
      dist(start, stand),
      'fixture: start must sit inside the effective aggro reach',
    ).toBeLessThan(effectiveAggro);

    // Everyone else stands down, so the pull under test is exactly one pursuer.
    for (const e of sim.entities.values()) {
      if (e.kind !== 'mob' || e.id === mob.id) continue;
      if (dist(e.pos, stand) > 120) continue;
      const parked = { x: e.pos.x, y: e.pos.y, z: -420 };
      e.pos = { ...parked };
      e.prevPos = { ...parked };
      e.spawnPos = { ...parked };
      e.wanderTarget = null;
      e.aiState = 'idle';
      sim.rebucket(e);
    }

    const MAX_TICKS = 200;
    const MELEE_TICK_BUDGET = 60;
    let meleeTick = -1;
    let hitTick = -1;
    // Sampled every tick: the closest the mob came to the neighbour's old centre.
    let minNeighbourClearance = Number.POSITIVE_INFINITY;
    for (let tick = 1; tick <= MAX_TICKS; tick++) {
      sim.tick();
      minNeighbourClearance = Math.min(minNeighbourClearance, dist(mob.pos, neighbour.pos));
      if (meleeTick < 0 && dist(mob.pos, player.pos) <= MELEE_RANGE) meleeTick = tick;
      if (hitTick < 0 && player.hp < player.maxHp) hitTick = tick;
      if (meleeTick > 0 && hitTick > 0) break;
    }

    expect(meleeTick).toBeGreaterThan(0);
    expect(meleeTick).toBeLessThanOrEqual(MELEE_TICK_BUDGET);
    expect(mob.aggroTargetId).toBe(player.id);
    expect(hitTick).toBeGreaterThan(0);
    // It crossed INSIDE the old body's disc: a solid vein left in the collider set
    // would have held it at the two-radius sum or beyond.
    expect(minNeighbourClearance).toBeLessThan(OLD_ORE_R + MOB_BODY_RADIUS);
  });
});
