// Shared node-placement helpers for harvest tests.
//
// Kinds on the site engine (src/sim/content/site_kinds.ts; src/sim/professions/
// wood_trees.ts) are site nodes: each stands on one of its site's surveyed spots for a
// while, as one grade of its zone's mix, then rests. Every other kind is a static row
// that always stands at its authored pos. A fixture that wants a node to harvest first STANDS it
// (standSiteNode: a fixed spot and grade, held there for the rest of the test), then
// teleports the player onto where it LIVES now (placeAtHarvestSpot), never onto the
// row's static `pos`.
//
// placeAtHarvestSpot teleports onto the node's exact (x, z) so the distance check
// always passes, EXCEPT when that spot is swim-deep water: then it walks a
// deterministic ring inside INTERACT_RANGE for the nearest standable point, the way a
// real player must wade (the swimming denial on harvestNode). Draw-free and
// content-driven, so fixtures never hand-pick magic coordinates per node.
import { isSiteNodeType } from '../../src/sim/content/site_kinds';
import { GATHER_NODES } from '../../src/sim/data';
import { PLAYER_SWIM_DEPTH } from '../../src/sim/pathfind';
import type { Sim } from '../../src/sim/sim';
import type { GatherNodeDef } from '../../src/sim/types';
import { groundHeight, terrainHeight, waterLevelAt } from '../../src/sim/world';

/** Stand a site node on one of its spots as the given grade (tier 1 to 3) and hold
 *  it there. Returns the live node. Draw-free: the site engine's private stream is
 *  not touched, and neither is the shared ctx.rng. */
export function standSiteNode(
  sim: Sim,
  nodeId: string,
  grade: 1 | 2 | 3 = 1,
  spot = 0,
): GatherNodeDef {
  if (!GATHER_NODES.some((n) => n.id === nodeId)) throw new Error(`missing node ${nodeId}`);
  sim.woodTrees.hold(nodeId, spot, grade);
  const live = sim.gatherNodes.find((n) => n.id === nodeId);
  if (!live) throw new Error(`node ${nodeId} did not stand`);
  return live;
}

/** The n-th site row of a kind in a zone (the zone's sites are numbered from 1). */
export function siteNodeId(type: GatherNodeDef['type'], zoneId: string, nth = 1): string {
  // A kind still on the static path cannot stand as another grade, so its rows are
  // taken highest tier first: the zone's own tier (the base game's t2/t3 rows), the
  // grade a site of that zone mostly stands as.
  const rows = GATHER_NODES.filter((n) => n.type === type && n.zoneId === zoneId);
  if (!isSiteNodeType(type)) rows.sort((a, b) => b.tier - a.tier);
  const row = rows[nth - 1];
  if (!row) throw new Error(`no ${type} site ${nth} in ${zoneId}`);
  return row.id;
}

export function placeAtHarvestSpot(sim: Sim, pid: number, nodeId: string): void {
  const node = sim.gatherNodes.find((n) => n.id === nodeId) ?? standSiteNode(sim, nodeId);
  const p = sim.entities.get(pid);
  if (!p) throw new Error(`missing entity ${pid}`);
  const seed = sim.cfg.seed;
  const swimDeep = (x: number, z: number) =>
    groundHeight(x, z, seed) < waterLevelAt(x, z, seed) - PLAYER_SWIM_DEPTH;
  let spot = { x: node.pos.x, z: node.pos.z };
  if (swimDeep(spot.x, spot.z)) {
    outer: for (let d = 0.5; d <= 4.5; d += 0.5) {
      for (let a = 0; a < 16; a++) {
        const x = node.pos.x + Math.cos((a * Math.PI) / 8) * d;
        const z = node.pos.z + Math.sin((a * Math.PI) / 8) * d;
        if (!swimDeep(x, z)) {
          spot = { x, z };
          break outer;
        }
      }
    }
  }
  p.pos.x = spot.x;
  p.pos.z = spot.z;
  p.pos.y = terrainHeight(spot.x, spot.z, seed);
  p.prevPos = { ...p.pos };
}
