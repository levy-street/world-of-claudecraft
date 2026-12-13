// Phase 16 item 3, the zone-scaling projection's CI-assertable half
// (docs/design/professions-tuning-packet-review.md). The sim/server side of
// the projection is a verified NEGATIVE (no per-zone node registry exists, no
// per-tick sweep walks GATHER_NODES, node respawn is a lazy per-player
// comparison; recorded in the Phase 16 BUILT paragraphs), so what CI pins is
// the derivation discipline of the structures that DO exist: everything
// derives from the content tables, so a fifteenth zone grows every one of
// them linearly and none of these pins moves by hand.
//
// The client per-frame surfaces have their own homes: the minimap rim-cull
// parity arms live in tests/minimap_markers.test.ts and the painter budgets
// in tests/hud_perf_budget.test.ts. This file owns the resident-set and
// collider halves.
import { DirectionalLight, PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { buildGatherNodes } from '../src/render/gather_nodes';
import type { Collider } from '../src/sim/colliders';
import { queryOpenWorldColliders } from '../src/sim/colliders';
import { GATHER_NODE_TYPES } from '../src/sim/content/gather_nodes';
import { isSiteNodeType, SITE_NODE_TYPES } from '../src/sim/content/site_kinds';
import {
  GATHER_NODES,
  gatherNodesInActiveWorld,
  getActiveWorldContent,
  ZONES,
} from '../src/sim/data';
import { NODE_MATERIAL_TABLE } from '../src/sim/professions/gathering';
import { WoodTreeState, woodSiteSpots } from '../src/sim/professions/wood_trees';
import { GATHER_NODE_BODIES } from '../src/sim/prop_layout';
import { WORLD_SEED } from '../src/sim/world_seed';

describe('node meshes: one resident object per authored node, identified by id', () => {
  it('the site engine holds one site per site row, and the static drawer exactly the rest', () => {
    // Since the gathering rework, wood, ore and herb nodes live on the site engine
    // (content/site_kinds.ts, professions/wood_trees.ts): one site per GATHER_NODES
    // row, each with its own surveyed spots. That engine is now the resident set the
    // projection names, so it is pinned as an ID SET per zone, derived from the
    // table, so a fifteenth zone grows it linearly and nothing moves by hand.
    const state = new WoodTreeState(WORLD_SEED, 0, getActiveWorldContent().presentationMode);
    const siteRows = GATHER_NODES.filter((n) => isSiteNodeType(n.type));
    const siteIds = state.sites.map((site) => site.row.id).sort();
    expect(siteIds).toEqual(siteRows.map((n) => n.id).sort());
    expect(new Set(siteIds).size).toBe(siteIds.length);
    for (const site of state.sites) {
      expect(woodSiteSpots(site.row.id).length, site.row.id).toBeGreaterThan(0);
    }
    for (const zone of ZONES) {
      const zoneRows = siteRows.filter((n) => n.zoneId === zone.id);
      expect(state.sites.filter((site) => site.row.zoneId === zone.id)).toHaveLength(
        zoneRows.length,
      );
    }
    // Wood is on the site engine; ore and herbs stay on the static path this
    // stage, so the static batched drawer below holds exactly their rows.
    expect([...SITE_NODE_TYPES].sort()).toEqual(['wood']);
  });

  it('the render group holds exactly the static (non-site) GATHER_NODES id set, whatever the table grows to', () => {
    // The renderer builds the whole world's node meshes ONCE at construction
    // and never per frame; the linear term the projection names is this
    // resident set. The nodes are InstancedMesh batches after the v0.33.0
    // draw-call diet (one batch per zone x type, ids in
    // userData.gatherNodeIds); in the Node host each type resolves to its
    // single fallback part, so flattening the batch id lists yields each
    // authored node exactly once. Pinned as an ID SET, not a count, so a
    // duplicated or dropped node fails even at an unchanged length.
    const view = buildGatherNodes(WORLD_SEED);
    const { group } = view;
    const meshIds = group.children
      .flatMap((child) => (child.userData.gatherNodeIds as string[]) ?? [])
      .sort();
    // Site nodes move, so the static drawer skips them (site_nodes_layer.ts draws
    // them from the live list); it holds exactly the rows of every other kind.
    const staticRows = GATHER_NODES.filter((n) => !isSiteNodeType(n.type));
    const nodeIds = staticRows.map((n) => n.id).sort();
    expect(meshIds).toEqual(nodeIds);
    // No static kind ships today, so the drawer builds no batch at all.
    if (nodeIds.length === 0) expect(group.children).toHaveLength(0);
    // Every batch sizes its instance count to its id list (the raycast
    // resolver indexes one by the other).
    for (const child of group.children) {
      const im = child as unknown as { count: number };
      expect(im.count).toBe((child.userData.gatherNodeIds as string[]).length);
    }
    // The per-batch reach hide works through `count` alone: a camera far
    // from every node hides every batch, and the id table stays the
    // resident set (a restore puts the count back against the same list).
    const camera = new PerspectiveCamera(60, 1, 0.1, 2_000);
    camera.position.set(1_000_000, 2, 1_000_000);
    camera.updateMatrixWorld(true);
    view.update(camera, new DirectionalLight(), 100);
    for (const child of group.children) {
      const im = child as unknown as { count: number };
      expect(im.count).toBe(0);
      expect(child.visible).toBe(true);
    }
    expect(
      group.children.flatMap((child) => (child.userData.gatherNodeIds as string[]) ?? []).sort(),
    ).toEqual(nodeIds);
    // The per-zone contribution is linear by construction: every zone's
    // authored nodes appear, none minted from anywhere else.
    for (const zone of ZONES) {
      const zoneNodes = staticRows.filter((n) => n.zoneId === zone.id);
      const zoneMeshIds = meshIds.filter((id) => zoneNodes.some((n) => n.id === id));
      expect(zoneMeshIds).toHaveLength(zoneNodes.length);
    }
  });
});

describe('node colliders: no body on a site node, soft herb, per authored node', () => {
  it('every node resolves its GATHER_NODE_BODIES arm through the real spatial grid', () => {
    // Query cost is local (the 16-yard grid), so the pin walks every node and
    // asserts presence-iff-solid at the node's exact coordinates. A kind on the
    // site engine moves (content/site_kinds.ts) and the grid is static, so it has
    // no body: since the gathering rework that is ore, wood and herb alike, and
    // every node collides with nothing. A static solid kind would take the solid
    // arm at its authored radius.
    for (const type of SITE_NODE_TYPES) {
      expect(GATHER_NODE_BODIES[type], `${type} is a site kind`).toBeNull();
    }
    let solid = 0;
    let soft = 0;
    for (const node of gatherNodesInActiveWorld()) {
      const out: Collider[] = [];
      queryOpenWorldColliders(
        WORLD_SEED,
        node.pos.x - 1,
        node.pos.z - 1,
        node.pos.x + 1,
        node.pos.z + 1,
        out,
      );
      const body = GATHER_NODE_BODIES[node.type];
      const atNode = out.filter(
        (c) => c.type === 'circle' && c.x === node.pos.x && c.z === node.pos.z,
      );
      if (body) {
        expect(atNode.length, `solid ${node.type} node ${node.id}`).toBeGreaterThanOrEqual(1);
        expect(
          atNode.some((c) => c.type === 'circle' && c.r === body.r),
          `node ${node.id} carries its authored radius ${body.r}`,
        ).toBe(true);
        solid++;
      } else {
        expect(atNode, `soft ${node.type} node ${node.id} must not collide`).toHaveLength(0);
        soft++;
      }
    }
    // Every node ran, and the split follows the kinds: only a static kind with a
    // body is solid (ore, this stage; herbs are soft and wood is a site kind).
    expect(solid + soft).toBe(GATHER_NODES.length);
    expect(solid).toBe(
      GATHER_NODES.filter((n) => !isSiteNodeType(n.type) && GATHER_NODE_BODIES[n.type]).length,
    );
    expect(solid).toBe(GATHER_NODES.filter((n) => n.type === 'ore').length);
    expect(soft).toBe(GATHER_NODES.length - solid);
    expect(soft).toBeGreaterThan(0);
  });
});

describe('per-zone content tables derive from the zone list', () => {
  it('NODE_MATERIAL_TABLE covers exactly every type crossed with every zone', () => {
    // The one professions table that is per-zone BY SHAPE. Derived equality
    // in both directions: a fifteenth zone must add one row per type (the
    // literal-matrix restatement lives in tests/node_material_table.test.ts;
    // this arm is what fails when a zone ships without its rows).
    expect(Object.keys(NODE_MATERIAL_TABLE).sort()).toEqual([...GATHER_NODE_TYPES].sort());
    // The Proving Shore (the tutorial island) is the one deliberate absence:
    // its R37 rollout row is 'none' (professions-free by design), so it ships
    // NO material rows (tests/professions_zone_rollout.test.ts pins the
    // absence); every other zone must cover every type.
    const zoneIds = ZONES.map((z) => z.id)
      .filter((id) => id !== 'proving_shore')
      .sort();
    for (const type of GATHER_NODE_TYPES) {
      expect(Object.keys(NODE_MATERIAL_TABLE[type]).sort(), `material rows for ${type}`).toEqual(
        zoneIds,
      );
      expect(NODE_MATERIAL_TABLE[type].proving_shore, `${type} proving_shore`).toBeUndefined();
    }
  });

  it('every zone that ships nodes ships all three types (the starter-kit floor)', () => {
    // The density model the projection uses: 6 per type in a tuned zone, 2 in
    // a starter zone. This does not pin those counts (the rollout guard owns
    // them); it pins that no zone ships a PARTIAL kit, which would break the
    // per-type linearity the projection assumes.
    for (const zone of ZONES) {
      const byType = new Map<string, number>();
      for (const node of GATHER_NODES) {
        if (node.zoneId !== zone.id) continue;
        byType.set(node.type, (byType.get(node.type) ?? 0) + 1);
      }
      if (byType.size === 0) continue;
      expect([...byType.keys()].sort(), `zone ${zone.id}`).toEqual([...GATHER_NODE_TYPES].sort());
    }
  });
});
