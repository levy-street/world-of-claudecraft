// Draws the choppable trees, the mineable veins and the herb patches
// (sim/professions/wood_trees.ts): one instanced mesh per grade for the standing nodes
// and one for the spent ones (stumps, rubble, picked patches), each holding only what is in reach of the camera. Which node
// stands where, and which one THIS player has already worked, are actionable, so
// nothing here reads a graphics tier.
//
// SPENT. A node is spent per player, so the stump or rubble is per player too: it is
// drawn from the viewer's own respawn timer and nobody else sees it. A tree topples
// once, as the last chop lands, and a vein crumbles; only nodes in mid-exit or
// mid-shudder cost anything per frame.
//
// The meshes are built once at boot with the rest of the gather nodes and link with
// them, so a node standing up never links a program.
import * as THREE from 'three';
import { resolveUiEffectsProfile } from '../game/ui_effects_profile';
import type { WoodTier } from '../sim/content/wood_sites';
import { activeGatherNodes, GATHER_NODES } from '../sim/data';
import type { GatherNodeDef } from '../sim/types';
import { terrainHeight } from '../sim/world';
import { GFX, surfaceMat } from './gfx';
import { buildHerbGeometry, buildHerbPickedGeometry } from './herb_models';
import { GLINT_REACH_YD } from './ore_glint_core';
import { OreGlints } from './ore_glints';
import { type OreVeinDetail, oreVeinDetailFor } from './ore_vein_detail_core';
import { oreVeinKitGeometry, oreVeinKitGlints, oreVeinKitRevision } from './ore_vein_kit';
import { buildOreRubbleGeometry, buildOreVeinGeometry } from './ore_vein_models';
import {
  woodTreeKitGeometry,
  woodTreeKitRevision,
  woodTreeMaterials,
  woodTreeStandIn,
} from './wood_tree_assets';
import { detailedSurfaceMat } from './worn_stone';

const TIERS: readonly WoodTier[] = [1, 2, 3];
/** The drawn set is replanned when the camera moves this far or a node changes. */
const REPLAN_YD = 8;
/** How often the viewer's own timers are asked which nodes are spent. */
const SPENT_POLL_SEC = 0.25;
const SINK = 0.06;
/** The tree kit and its stand-ins are built at their size (wood_tree_assets.ts). */
export const WOOD_TREE_SCALE = 1;
/** A vein's model is already built at its size (ore_vein_models.ts). */
export const ORE_VEIN_SCALE = 1;
/** A herb is drawn half again its model's size: about waist high on a player, so a
 *  patch stands out of the meadow's own grass and flowers. */
export const HERB_SCALE = 1.45;
const FALL_SEC = 1.15;
const LIE_SEC = 0.7;
const FADE_SEC = 0.5;
const CRUMBLE_SEC = 0.85;
/** A picked herb draws down into its mound. */
const PLUCK_SEC = 0.6;
const SHUDDER_SEC = 0.35;
/** Room in each mesh for nodes in mid-exit beside the standing ones. */
const FALLING_MAX = 4;

const NONE: readonly GatherNodeDef[] = [];
const m4 = new THREE.Matrix4();
const scaled = new THREE.Matrix4();
const tip = new THREE.Matrix4();
const axis = new THREE.Vector3();

interface Falling {
  readonly node: GatherNodeDef;
  readonly dirX: number;
  readonly dirZ: number;
  t: number;
}

/** What differs between the trees and the veins. */
interface SiteNodeKind {
  readonly type: GatherNodeDef['type'];
  readonly name: string;
  readonly spentName: string;
  readonly scale: number;
  /** How far across the node's foot is (yards at scale 1): it seats on the lowest
   *  ground under that, so a slope never shows a gap under a wide body. */
  readonly footRadius: number;
  standing(tier: WoodTier): THREE.BufferGeometry;
  spent(tier: WoodTier): THREE.BufferGeometry;
  grade(node: GatherNodeDef): WoodTier;
  /** How the node leaves as the viewer finishes it: a tree falls, a vein crumbles, a
   *  herb is drawn down into its mound. */
  readonly exit: 'fall' | 'crumble' | 'pluck';
  /** Glints per vein (ore_glints.ts); 0 for trees. */
  readonly glints: number;
  /** What the meshes draw with; omitted, one shared flat vertex-coloured surface. A
   *  material list follows the geometry's groups. */
  material?(): THREE.Material | THREE.Material[];
  /** A Blender-built kit that lands after boot (ore_vein_kit.ts): when its revision
   *  moves, its geometry and glint points replace the procedural stand-ins. */
  readonly upgrade?: {
    revision(): number;
    standing(tier: WoodTier): THREE.BufferGeometry | null;
    spent(tier: WoodTier): THREE.BufferGeometry | null;
    glints(tier: WoodTier): readonly THREE.Vector3[] | null;
  };
}

const WOOD_KIND: SiteNodeKind = {
  type: 'wood',
  name: 'woodTrees',
  spentName: 'woodStumps',
  scale: WOOD_TREE_SCALE,
  footRadius: 0,
  standing: (t) => woodTreeStandIn(t, 'tree'),
  spent: (t) => woodTreeStandIn(t, 'stump'),
  grade: (node) => node.wood ?? 1,
  exit: 'fall',
  glints: 0,
  material: woodTreeMaterials,
  upgrade: {
    revision: woodTreeKitRevision,
    standing: (t) => woodTreeKitGeometry(t, 'tree'),
    spent: (t) => woodTreeKitGeometry(t, 'stump'),
    glints: () => null,
  },
};

/** The veins at a preset's detail (ore_vein_detail_core.ts). */
const oreKind = (detail: OreVeinDetail): SiteNodeKind => ({
  type: 'ore',
  name: 'oreVeins',
  spentName: 'oreRubble',
  scale: ORE_VEIN_SCALE,
  footRadius: 1.3,
  standing: buildOreVeinGeometry,
  spent: buildOreRubbleGeometry,
  grade: (node) => node.ore ?? 1,
  exit: 'crumble',
  glints: detail.glints,
  // Split stone with the shared rock surface detail (High and up; the Lambert tier
  // gets the plain material), and the crystals and bright crack fills metallic.
  material: () => [
    detailedSurfaceMat({ color: 0xffffff, vertexColors: true }, 'rock', { strength: 0.5 }),
    surfaceMat({ color: 0xffffff, vertexColors: true, roughness: 0.28, metalness: 0.9 }),
  ],
  upgrade: {
    revision: oreVeinKitRevision,
    standing: (t) => oreVeinKitGeometry(t, detail.model),
    spent: (t) => oreVeinKitGeometry(t, 'rubble'),
    glints: oreVeinKitGlints,
  },
});

const HERB_KIND: SiteNodeKind = {
  type: 'herb',
  name: 'herbPatches',
  spentName: 'herbPicked',
  scale: HERB_SCALE,
  footRadius: 0.55,
  standing: buildHerbGeometry,
  spent: buildHerbPickedGeometry,
  grade: (node) => node.herb ?? 1,
  exit: 'pluck',
  glints: 0,
};

export interface WoodTreesWorld {
  readonly gatherNodes?: readonly GatherNodeDef[];
  nodeHarvestableByMe?(nodeId: string): boolean;
}

export interface WoodTreesView {
  readonly group: THREE.Group;
  update(
    world: WoodTreesWorld,
    camera: THREE.Camera,
    reach: number,
    dt: number,
    reducedMotion?: boolean,
  ): void;
  /** The viewer finished this node, standing at x, z: a tree topples away from them,
   *  a vein crumbles where it stands. */
  fell(nodeId: string, x: number, z: number, reducedMotion: boolean): void;
  /** A tool bit the node nearest this point. */
  shudder(x: number, z: number): void;
}

export function buildWoodTrees(seed: number): WoodTreesView {
  return buildSiteNodes(seed, WOOD_KIND);
}

export function buildHerbPatches(seed: number): WoodTreesView {
  return buildSiteNodes(seed, HERB_KIND);
}

/** The veins, built at the detail of the STATIC preset the player chose (read once,
 *  as the scene is built; never the FPS governor). */
export function buildOreVeins(seed: number): WoodTreesView {
  const { tier } = resolveUiEffectsProfile({
    presetLabel: GFX.tier,
    effectsQuality: 1,
    reduceMotion: false,
  });
  return buildSiteNodes(seed, oreKind(oreVeinDetailFor(tier)));
}

function buildSiteNodes(seed: number, kind: SiteNodeKind): WoodTreesView {
  const group = new THREE.Group();
  group.name = kind.name;
  const capacity = GATHER_NODES.filter((n) => n.type === kind.type).length;
  const material =
    kind.material?.() ?? surfaceMat({ color: 0xffffff, vertexColors: true, flatShading: true });
  const build = (name: string, geometry: THREE.BufferGeometry, room: number) => {
    const mesh = new THREE.InstancedMesh(geometry, material, room);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.count = 0;
    // The set changes under the mesh, so a cached bounds would go stale.
    mesh.frustumCulled = false;
    // The picker's contract (gather_nodes.ts resolveGatherNodePick): instance to id.
    mesh.userData.gatherNodeIds = [] as string[];
    group.add(mesh);
    return mesh;
  };
  const standing = TIERS.map((t) =>
    build(`${kind.name}:${t}`, kind.standing(t), capacity + FALLING_MAX),
  );
  const spentMeshes = TIERS.map((t) => build(`${kind.spentName}:${t}`, kind.spent(t), capacity));
  const meshes = [...standing, ...spentMeshes];
  const glints = kind.glints > 0 ? new OreGlints(group, capacity, kind.glints) : null;
  let upgradedAt = 0;
  /** Swap in the kit's geometry (and glint points) once it has landed. */
  const upgrade = (): boolean => {
    const kit = kind.upgrade;
    if (!kit || kit.revision() === upgradedAt) return false;
    upgradedAt = kit.revision();
    TIERS.forEach((t, i) => {
      for (const [mesh, next] of [
        [standing[i], kit.standing(t)],
        [spentMeshes[i], kit.spent(t)],
      ] as const) {
        if (!next || mesh.geometry === next) continue;
        mesh.geometry.dispose(); // the stand-in was this mesh's own
        mesh.geometry = next;
      }
      const spots = kit.glints(t);
      if (spots) glints?.setSpots(t, spots);
    });
    return true;
  };

  let drawn: readonly GatherNodeDef[] | null = null;
  let near: GatherNodeDef[] = [];
  let spent = '';
  let poll = 0;
  let atX = Number.POSITIVE_INFINITY;
  let atZ = Number.POSITIVE_INFINITY;
  let atReach = 0;
  const falling: Falling[] = [];
  const shaking = new Map<string, number>();
  // Finished this moment: its stump or rubble shows before the viewer's timer read
  // catches up.
  const justFelled = new Map<string, number>();

  const sizeOf = (node: GatherNodeDef): number =>
    kind.scale *
    (node.scale ?? 1) *
    (0.94 + (Math.abs(Math.round(node.pos.x + node.pos.z)) % 7) * 0.02);

  /** Turned and sized by its spot: the same node looks the same to everybody. */
  const placeInto = (out: THREE.Matrix4, node: GatherNodeDef, size: number): THREE.Matrix4 => {
    const turn = node.rotY ?? node.pos.x * 1.7 + node.pos.z * 2.3;
    out.makeRotationY(turn).multiply(scaled.makeScale(size, size, size));
    return out;
  };
  const groundOf = (node: GatherNodeDef): number => {
    let y = terrainHeight(node.pos.x, node.pos.z, seed);
    const r = kind.footRadius * kind.scale * (node.scale ?? 1);
    for (let k = 0; r > 0 && k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      y = Math.min(
        y,
        terrainHeight(node.pos.x + Math.cos(a) * r, node.pos.z + Math.sin(a) * r, seed),
      );
    }
    return y;
  };
  // The ground under a node never changes while it stands on its spot, and groundOf
  // is nine terrain samples (about 11 us each): a shudder or a fall rebuilds every
  // frame, so the height is kept per node and spot, and re-sampled only when the node
  // grows somewhere else. Bounded by the kind's node count.
  const grounds = new Map<string, { x: number; z: number; y: number }>();
  const groundAt = (node: GatherNodeDef): number => {
    const known = grounds.get(node.id);
    if (known && known.x === node.pos.x && known.z === node.pos.z) return known.y;
    const y = groundOf(node);
    grounds.set(node.id, { x: node.pos.x, z: node.pos.z, y });
    return y;
  };
  const seat = (out: THREE.Matrix4, node: GatherNodeDef, lift = 0): THREE.Matrix4 =>
    out.setPosition(node.pos.x, groundAt(node) - SINK + lift, node.pos.z);
  const put = (mesh: THREE.InstancedMesh, matrix: THREE.Matrix4, id: string): void => {
    if (mesh.count >= mesh.instanceMatrix.count) return;
    mesh.setMatrixAt(mesh.count, matrix);
    mesh.userData.gatherNodeIds[mesh.count] = id;
    mesh.count++;
  };
  const exitSec =
    kind.exit === 'fall'
      ? FALL_SEC + LIE_SEC + FADE_SEC
      : kind.exit === 'pluck'
        ? PLUCK_SEC
        : CRUMBLE_SEC;

  const rebuild = (isSpent: (id: string) => boolean): void => {
    for (const mesh of meshes) {
      mesh.count = 0;
      mesh.userData.gatherNodeIds.length = 0;
    }
    glints?.clear();
    for (const node of near) {
      const size = sizeOf(node);
      if (isSpent(node.id)) {
        put(spentMeshes[kind.grade(node) - 1], seat(placeInto(m4, node, size), node), node.id);
        continue;
      }
      placeInto(m4, node, size);
      const shake = shaking.get(node.id);
      if (shake !== undefined) {
        const lean = Math.sin(shake * 40) * 0.035 * (shake / SHUDDER_SEC);
        m4.premultiply(tip.makeRotationX(lean));
      }
      put(standing[kind.grade(node) - 1], seat(m4, node), node.id);
      if (glints && Math.hypot(node.pos.x - atX, node.pos.z - atZ) <= GLINT_REACH_YD)
        glints.add(kind.grade(node), m4);
    }
    for (const f of falling) {
      const size = sizeOf(f.node);
      if (kind.exit === 'pluck') {
        // A quick tug upward, then the plant draws down into its mound.
        const e = Math.min(1, f.t / PLUCK_SEC);
        const tug = Math.sin(Math.min(1, e * 3) * Math.PI) * 0.08;
        placeInto(m4, f.node, size * (1 - e * e * 0.95));
        seat(m4, f.node, tug * size - e * e * 0.25 * size);
        put(standing[kind.grade(f.node) - 1], m4, f.node.id);
        continue;
      }
      if (kind.exit === 'crumble') {
        // A last shiver, then the boulder settles into its own rubble.
        const e = Math.min(1, f.t / CRUMBLE_SEC);
        const sink = e * e;
        placeInto(m4, f.node, size * (1 - 0.5 * sink));
        m4.premultiply(tip.makeRotationX(Math.sin(f.t * 55) * 0.04 * (1 - e)));
        seat(m4, f.node, -sink * 1.1 * size);
        put(standing[kind.grade(f.node) - 1], m4, f.node.id);
        continue;
      }
      const fall = Math.min(1, f.t / FALL_SEC);
      const gone = Math.max(0, (f.t - FALL_SEC - LIE_SEC) / FADE_SEC);
      // Slow to start, then the weight takes it, with one small bounce on the ground.
      const bounce = f.t > FALL_SEC ? Math.max(0, 0.05 - (f.t - FALL_SEC) * 0.16) : 0;
      const angle = fall * fall * fall * (Math.PI / 2 - 0.06) - bounce;
      placeInto(m4, f.node, size);
      m4.premultiply(tip.makeRotationAxis(axis.set(f.dirZ, 0, -f.dirX), angle));
      seat(m4, f.node, 0.35 * size * (1 - fall) - gone * 1.4);
      put(standing[kind.grade(f.node) - 1], m4, f.node.id);
    }
    for (const mesh of meshes) {
      mesh.instanceMatrix.needsUpdate = true;
      // Raycasts test this sphere first.
      if (mesh.count > 0) mesh.computeBoundingSphere();
    }
  };

  return {
    group,
    update(world, camera, reach, dt, reducedMotion = false) {
      const live = world.gatherNodes ?? NONE;
      const { x, z } = camera.position;
      let dirty = upgrade();
      if (
        live !== drawn ||
        Math.abs(x - atX) >= REPLAN_YD ||
        Math.abs(z - atZ) >= REPLAN_YD ||
        Math.abs(reach - atReach) >= REPLAN_YD
      ) {
        drawn = live;
        atX = x;
        atZ = z;
        atReach = reach;
        near = activeGatherNodes(live).filter(
          (n) =>
            n.type === kind.type && Math.hypot(n.pos.x - x, n.pos.z - z) <= reach + REPLAN_YD * 2,
        );
        dirty = true;
        poll = 0;
      }
      for (const [id, left] of justFelled) {
        if (left <= dt) justFelled.delete(id);
        else justFelled.set(id, left - dt);
      }
      const isSpent = (id: string): boolean =>
        justFelled.has(id) || world.nodeHarvestableByMe?.(id) === false;
      poll -= dt;
      if (poll <= 0) {
        poll = SPENT_POLL_SEC;
        let now = '';
        for (const n of near) now += isSpent(n.id) ? '1' : '0';
        if (now !== spent) dirty = true;
        spent = now;
      }
      if (falling.length > 0 || shaking.size > 0) {
        dirty = true;
        for (let i = falling.length - 1; i >= 0; i--) {
          falling[i].t += dt;
          if (falling[i].t >= exitSec) falling.splice(i, 1);
        }
        for (const [id, left] of shaking) {
          if (left <= dt) shaking.delete(id);
          else shaking.set(id, left - dt);
        }
      }
      if (dirty) rebuild(isSpent);
      glints?.tick(dt, reducedMotion);
    },
    fell(nodeId, x, z, reducedMotion) {
      const node = near.find((n) => n.id === nodeId);
      if (!node) return;
      justFelled.set(nodeId, 1.5);
      poll = 0;
      shaking.delete(nodeId);
      if (reducedMotion || falling.length >= FALLING_MAX) return;
      const d = Math.hypot(node.pos.x - x, node.pos.z - z);
      falling.push({
        node,
        dirX: d > 0.01 ? (node.pos.x - x) / d : 1,
        dirZ: d > 0.01 ? (node.pos.z - z) / d : 0,
        t: 0,
      });
    },
    shudder(x, z) {
      let best: GatherNodeDef | null = null;
      let bestD = 7;
      for (const n of near) {
        const d = Math.hypot(n.pos.x - x, n.pos.z - z);
        if (d < bestD) {
          best = n;
          bestD = d;
        }
      }
      if (best) shaking.set(best.id, SHUDDER_SEC);
    },
  };
}
