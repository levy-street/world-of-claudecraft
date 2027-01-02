// Terrain occlusion culling: the thin consumer of terrain_horizon_core.ts.
//
// The renderer calls `begin` right before the frame's main render and `end`
// right after it. Between the two, static scenery standing wholly behind a hill
// is taken out of the camera's layers; outside them nothing has changed. That
// bracket is the whole contract: the reveal gates, the shader prewarm, the
// minimap capture and the screenshot path never see a culled scene, and no owner
// has to know this module exists. Layers rather than `visible`, because three
// skips the whole subtree of an invisible object but still visits the children
// of one that merely fails the layer test, and a child is its own candidate.
//
// What it may hide is opt-in by ROOT (the renderer hands over the static scenery
// groups, never entities, markers, VFX or interactables) and then by mesh: only
// a matrix-frozen mesh that already lets three frustum-cull it, because that is
// the repo's existing promise that its bounds are true.
//
// Frozen is not the same as unchanging: detail batches repack their instances as
// the player walks, ghosts move, chunks swap geometry. So every measurement
// remembers exactly what it measured, and a mesh that no longer matches is drawn
// until it has been measured again. A mesh that casts into the sun shadow map is
// hidden only when it stands outside the live light volume, since its shadow can
// reach past the hill that hides it.
import * as THREE from 'three';
import type { ChunkGrid } from './chunk_residency_core';
import {
  createShadowVolumeBasis,
  setShadowVolumeBasis,
  shadowVolumeIntersectsBox,
} from './foliage_shadow_core';
import {
  createTerrainHorizon,
  foldTerrainChunk,
  type HorizonBatch,
  type HorizonBox,
  horizonBatch,
  type TerrainHorizon,
  terrainHidesBatch,
  updateTerrainHorizon,
} from './terrain_horizon_core';

/**
 * `userData` key for an InstancedMesh that draws a changing subset of another
 * one's instances: names that mesh, whose whole instance buffer then bounds it.
 */
export const OCCLUSION_PLACEMENTS_KEY = 'occlusionPlacements';
/** Wind sway and water swell move drawn geometry off its bounds; water.ts
 *  allows the swell 4 yd. */
const BOX_PAD = 5;
/** An instanced batch is tested as one box per occupied square this wide. */
const CLUSTER = 40;
/** A batch past either limit spans the world: it is never wholly hidden, and
 *  finding that out would cost more than drawing it. */
const MAX_INSTANCES = 6000;
const MAX_CLUSTERS = 256;
/** Frames between starts of a walk of the roots for streamed and changed meshes. */
const RESCAN_FRAMES = 45;
/** Work admitted per frame, so a streamed zone never spikes one. */
const CHUNKS_PER_FRAME = 6;
const INSTANCES_PER_FRAME = 3000;
const VISITS_PER_FRAME = 400;
/** What a mesh costs that budget before, and per vertex of, a bounds pass. */
const MESH_COST = 4;
const INSTANCES_PER_VERTEX = 0.05;

interface Candidate {
  readonly mesh: THREE.Mesh;
  /** Where the placements come from: the mesh itself unless it names another. */
  readonly source: THREE.Mesh;
  /** Undefined until measured, null when it can never be proven hidden. */
  batch: HorizonBatch | null | undefined;
  // What the measurement was taken from; see `current`.
  geometry: THREE.BufferGeometry | null;
  position: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | null;
  positionVersion: number;
  version: number;
  count: number;
  readonly placed: THREE.Matrix4;
  /** The last walk of the roots that still found it. */
  scan: number;
  /** Waiting in the measuring queue. */
  queued: boolean;
  /** The skyline `hidden` was answered from: a verdict holds until it moves. */
  skyline: number;
  hidden: boolean;
}

export interface TerrainOcclusionStats {
  candidates: number;
  hidden: number;
}

/** The directional light whose shadow map the draw renders. */
export interface OcclusionSun {
  castShadow: boolean;
  position: THREE.Vector3;
  target: { position: THREE.Vector3 };
  shadow: { camera: { top: number; near: number; far: number } };
}

export interface TerrainOcclusionCull {
  /** Hide what the terrain hides from this camera. `terrainFar` is how far the
   *  terrain chunks are drawn: ground past it occludes nothing. `sun` is null
   *  when no shadow pass runs. */
  begin(camera: THREE.Camera, terrainFar: number, sun: OcclusionSun | null): void;
  /** Put back every mesh `begin` changed. */
  end(): void;
  stats(): TerrainOcclusionStats;
}

const scratchMatrix = new THREE.Matrix4();
const forward = new THREE.Vector3();
const vertex = new THREE.Vector3();

function eligible(obj: THREE.Object3D): obj is THREE.Mesh {
  const mesh = obj as THREE.Mesh & { isSkinnedMesh?: boolean; isBatchedMesh?: boolean };
  return (
    mesh.isMesh === true &&
    !mesh.isSkinnedMesh &&
    !mesh.isBatchedMesh &&
    mesh.frustumCulled &&
    !mesh.matrixAutoUpdate &&
    // The grass pools rewrite their instances with every step.
    mesh.userData.renderCategory !== 'grass'
  );
}

function attributeVersion(
  attribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined,
): number {
  if (!attribute) return 0;
  return 'isInterleavedBufferAttribute' in attribute ? attribute.data.version : attribute.version;
}

/** Vertices a fresh bounds pass reads: the index when it picks out a part of a
 *  shared position attribute (the ocean apron's blocks), else every vertex. */
function drawnBoxReads(geometry: THREE.BufferGeometry): number {
  const vertices = geometry.attributes.position?.count ?? 0;
  return geometry.index ? Math.min(geometry.index.count, vertices) : vertices;
}

function drawnBox(geometry: THREE.BufferGeometry): THREE.Box3 {
  const { index } = geometry;
  const position = geometry.attributes.position as THREE.BufferAttribute;
  const box = new THREE.Box3();
  if (!index || index.count >= position.count) return box.setFromBufferAttribute(position);
  for (let i = 0; i < index.count; i++) {
    box.expandByPoint(vertex.fromBufferAttribute(position, index.getX(i)));
  }
  return box;
}

function instanceTotal(mesh: THREE.Mesh, drawn: THREE.Mesh): number {
  const instanced = mesh as THREE.InstancedMesh;
  if (!instanced.isInstancedMesh) return -1;
  return mesh === drawn ? instanced.count : instanced.instanceMatrix.count;
}

/**
 * World boxes covering everything `mesh` draws, or null when that is unknown or
 * too spread out to ever be hidden. `drawn` is the mesh they are measured for,
 * when it draws from another's placements.
 */
export function measureOcclusionBoxes(mesh: THREE.Mesh, drawn = mesh): HorizonBox[] | null {
  const { geometry } = mesh;
  const { position } = geometry.attributes;
  let local = geometry.boundingBox;
  if (attributeVersion(position) > 0) {
    // Written to since it was made: whoever did that may have kept only the
    // bounding sphere true, so the stored box is not evidence.
    local = drawnBox(geometry);
  } else if (!local) {
    geometry.computeBoundingBox();
    local = geometry.boundingBox;
  }
  if (!local || local.isEmpty() || !Number.isFinite(local.min.x + local.max.x)) return null;
  const midX = (local.min.x + local.max.x) / 2;
  const midY = (local.min.y + local.max.y) / 2;
  const midZ = (local.min.z + local.max.z) / 2;
  const halfX = local.max.x - midX;
  const halfY = local.max.y - midY;
  const halfZ = local.max.z - midZ;
  const total = instanceTotal(mesh, drawn);
  if (total === 0 || total > MAX_INSTANCES) return null;
  const clusters = new Map<number, { -readonly [K in keyof HorizonBox]: HorizonBox[K] }>();
  for (let i = 0; i < Math.max(1, total); i++) {
    if (total < 0) scratchMatrix.copy(mesh.matrixWorld);
    else {
      (mesh as THREE.InstancedMesh).getMatrixAt(i, scratchMatrix);
      // A zeroed slot is an instance something has parked; its home is unknown.
      if (scratchMatrix.elements[15] === 0 || scratchMatrix.determinant() === 0) return null;
      scratchMatrix.premultiply(mesh.matrixWorld);
    }
    const m = scratchMatrix.elements;
    const x = m[0] * midX + m[4] * midY + m[8] * midZ + m[12];
    const y = m[1] * midX + m[5] * midY + m[9] * midZ + m[13];
    const z = m[2] * midX + m[6] * midY + m[10] * midZ + m[14];
    let reachX = Math.abs(m[0]) * halfX + Math.abs(m[4]) * halfY + Math.abs(m[8]) * halfZ;
    let reachZ = Math.abs(m[2]) * halfX + Math.abs(m[6]) * halfY + Math.abs(m[10]) * halfZ;
    const reachY = Math.abs(m[1]) * halfX + Math.abs(m[5]) * halfY + Math.abs(m[9]) * halfZ;
    // A sprite card turns to face the camera: its width is a radius, not a side.
    if (total > 0) reachX = reachZ = Math.hypot(reachX, reachZ);
    reachX += BOX_PAD;
    reachZ += BOX_PAD;
    const topY = y + reachY + BOX_PAD;
    const bottomY = y - reachY - BOX_PAD;
    const key = Math.floor(x / CLUSTER) * 65536 + Math.floor(z / CLUSTER);
    const box = clusters.get(key);
    if (box) {
      box.minX = Math.min(box.minX, x - reachX);
      box.maxX = Math.max(box.maxX, x + reachX);
      box.minZ = Math.min(box.minZ, z - reachZ);
      box.maxZ = Math.max(box.maxZ, z + reachZ);
      box.bottomY = Math.min(box.bottomY, bottomY);
      box.topY = Math.max(box.topY, topY);
      continue;
    }
    if (clusters.size === MAX_CLUSTERS) return null;
    clusters.set(key, {
      minX: x - reachX,
      maxX: x + reachX,
      minZ: z - reachZ,
      maxZ: z + reachZ,
      bottomY,
      topY,
    });
  }
  return [...clusters.values()];
}

/** The chunk's vertices, or null when a cut dropped part of its ground. */
export function solidChunkPositions(geometry: THREE.BufferGeometry): ArrayLike<number> | null {
  const position = geometry.getAttribute('position');
  const index = geometry.index;
  const width = Math.sqrt(position.count);
  // A welded cut rim adds vertices past the grid; a dropped quad keeps its index
  // slots as degenerate triangles (terrain_chunk_build.ts fillChunkIndexRow).
  if (!index || !Number.isInteger(width) || index.count !== (width - 1) ** 2 * 6) return null;
  const indices = index.array;
  for (let i = 0; i < indices.length; i += 3) if (indices[i] === indices[i + 1]) return null;
  return position.array;
}

export function createTerrainOcclusionCull(
  terrain: () => THREE.Group,
  roots: () => Iterable<THREE.Object3D>,
  grid: ChunkGrid,
): TerrainOcclusionCull {
  const horizon: TerrainHorizon = createTerrainHorizon(
    grid.originX,
    grid.originZ,
    grid.originX + grid.countX * grid.size,
    grid.originZ + grid.countZ * grid.size,
  );
  // What each terrain mesh last folded, so a swap or an eviction is noticed here
  // instead of by a callback threaded through the terrain view.
  const folded = new Map<THREE.Mesh, { geometry: THREE.BufferGeometry; box: THREE.Box3 }>();
  const cleared: THREE.Box3[] = [];
  const inner = new THREE.Box3();
  const known = new WeakMap<THREE.Object3D, Candidate>();
  let scan = 0;
  /** What the walk under way has still to visit; empty between walks. */
  const walk: THREE.Object3D[] = [];
  const volume = createShadowVolumeBasis();
  let candidates: Candidate[] = [];
  /** Candidates waiting to be measured, next one last. */
  const queue: Candidate[] = [];
  let frame = RESCAN_FRAMES;
  let skyline = 0;
  const hidden: THREE.Mesh[] = [];
  const masks: number[] = [];
  let lastHidden = 0;

  const fold = (box: THREE.Box3, positions: ArrayLike<number> | null): void =>
    foldTerrainChunk(horizon, box.min.x, box.min.z, box.max.x - box.min.x, positions);

  const syncGround = (): void => {
    const ground = terrain();
    // Ground no longer drawn stops occluding this frame, whatever the backlog:
    // every stale chunk is cleared before any survivor is looked at.
    cleared.length = 0;
    for (const [mesh, { geometry, box }] of folded) {
      if (mesh.parent === ground && mesh.geometry === geometry) continue;
      fold(box, null);
      folded.delete(mesh);
      cleared.push(box);
    }
    // A chunk drawn over the same ground was cleared with it: fold that again.
    // Shrunk, because neighbours share an edge and lost nothing.
    for (const box of cleared) {
      inner.copy(box).expandByScalar(-1);
      for (const [other, prior] of folded) {
        if (
          prior.box.max.x > inner.min.x &&
          prior.box.min.x < inner.max.x &&
          prior.box.max.z > inner.min.z &&
          prior.box.min.z < inner.max.z
        ) {
          folded.delete(other);
        }
      }
    }
    let budget = CHUNKS_PER_FRAME;
    for (const child of ground.children) {
      const mesh = child as THREE.Mesh;
      if (folded.has(mesh) || !mesh.isMesh) continue;
      const box = mesh.geometry.boundingBox;
      if (!box) continue;
      fold(box, solidChunkPositions(mesh.geometry));
      folded.set(mesh, { geometry: mesh.geometry, box: box.clone() });
      if (--budget === 0) return;
    }
  };

  /** Whether the mesh still is what was measured. */
  const current = (c: Candidate): boolean =>
    c.geometry === c.source.geometry &&
    c.position === c.source.geometry.attributes.position &&
    c.positionVersion === attributeVersion(c.position ?? undefined) &&
    c.count === instanceTotal(c.source, c.mesh) &&
    c.version === ((c.source as THREE.InstancedMesh).instanceMatrix?.version ?? 0) &&
    c.placed.equals(c.source.matrixWorld);

  const visit = (obj: THREE.Object3D): void => {
    if (!eligible(obj)) return;
    let c = known.get(obj);
    if (!c) {
      c = {
        mesh: obj,
        source: (obj.userData[OCCLUSION_PLACEMENTS_KEY] as THREE.Mesh | undefined) ?? obj,
        batch: undefined,
        geometry: null,
        position: null,
        positionVersion: 0,
        version: 0,
        count: 0,
        placed: new THREE.Matrix4(),
        scan,
        queued: false,
        skyline: -1,
        hidden: false,
      };
      known.set(obj, c);
      candidates.push(c);
    }
    c.scan = scan;
    if (c.batch !== undefined && !current(c)) c.batch = undefined;
    if (c.batch !== undefined || c.queued) return;
    c.queued = true;
    queue.push(c);
  };

  /** Advance the walk. A candidate one whole walk did not meet has left. */
  const walkSome = (): void => {
    for (let n = 0; n < VISITS_PER_FRAME; n++) {
      const obj = walk.pop();
      if (!obj) return;
      visit(obj);
      for (const child of obj.children) walk.push(child);
      if (walk.length > 0) continue;
      candidates = candidates.filter((c) => c.scan === scan || !known.delete(c.mesh));
      return;
    }
  };

  const measureSome = (): void => {
    let budget = INSTANCES_PER_FRAME;
    while (budget > 0) {
      const c = queue.pop();
      if (!c) return;
      c.queued = false;
      const { source } = c;
      source.updateWorldMatrix(true, false);
      const { geometry } = source;
      c.geometry = geometry;
      c.position = geometry.attributes.position;
      c.positionVersion = attributeVersion(c.position);
      c.count = instanceTotal(source, c.mesh);
      c.version = (source as THREE.InstancedMesh).instanceMatrix?.version ?? 0;
      c.placed.copy(source.matrixWorld);
      budget -= MESH_COST + (c.count > MAX_INSTANCES ? 0 : Math.max(0, c.count));
      if (!geometry.boundingBox || c.positionVersion > 0) {
        budget -= drawnBoxReads(geometry) * INSTANCES_PER_VERTEX;
      }
      const boxes = measureOcclusionBoxes(source, c.mesh);
      c.batch = boxes && horizonBatch(boxes);
      c.skyline = -1;
    }
  };

  const aimShadowVolume = (sun: OcclusionSun): void => {
    const target = sun.target.position;
    const { top: halfExtent, near, far } = sun.shadow.camera;
    const dirX = sun.position.x - target.x;
    const dirY = sun.position.y - target.y;
    const dirZ = sun.position.z - target.z;
    const lightDistance = Math.hypot(dirX, dirY, dirZ);
    setShadowVolumeBasis(volume, {
      dirX,
      dirY,
      dirZ,
      targetX: target.x,
      targetY: target.y,
      targetZ: target.z,
      halfExtent,
      lightDistance,
      near,
      far,
    });
  };

  const canShade = (mesh: THREE.Mesh, { whole }: HorizonBatch): boolean =>
    mesh.castShadow &&
    shadowVolumeIntersectsBox(
      volume,
      (whole.minX + whole.maxX) / 2,
      (whole.bottomY + whole.topY) / 2,
      (whole.minZ + whole.maxZ) / 2,
      (whole.maxX - whole.minX) / 2,
      (whole.topY - whole.bottomY) / 2,
      (whole.maxZ - whole.minZ) / 2,
    );

  const end = (): void => {
    lastHidden = hidden.length;
    for (let i = 0; i < hidden.length; i++) hidden[i].layers.mask = masks[i];
    hidden.length = 0;
  };

  return {
    begin(camera, terrainFar, sun) {
      end();
      syncGround();
      if (frame++ >= RESCAN_FRAMES && walk.length === 0) {
        frame = 0;
        scan++;
        walk.push(...roots());
      }
      walkSome();
      if (queue.length > 0) measureSome();
      const { x, y, z } = camera.position;
      camera.getWorldDirection(forward);
      if (updateTerrainHorizon(horizon, x, y, z, terrainFar)) skyline++;
      const shadows = sun?.castShadow === true;
      if (shadows) aimShadowVolume(sun);
      for (const c of candidates) {
        const { mesh, batch } = c;
        if (!batch || !mesh.visible) continue;
        const { minX, maxX, minZ, maxZ } = batch.whole;
        // Behind the camera three's frustum test already drops it for less.
        const aheadX = ((forward.x > 0 ? maxX : minX) - x) * forward.x;
        const aheadZ = ((forward.z > 0 ? maxZ : minZ) - z) * forward.z;
        if (aheadX + aheadZ < 0) continue;
        if (c.skyline !== skyline) {
          c.skyline = skyline;
          c.hidden = terrainHidesBatch(horizon, batch);
        }
        if (!c.hidden || !current(c) || (shadows && canShade(mesh, batch))) continue;
        masks[hidden.length] = mesh.layers.mask;
        mesh.layers.mask = 0;
        hidden.push(mesh);
      }
      lastHidden = hidden.length;
    },
    end,
    stats: () => ({ candidates: candidates.length, hidden: lastHidden }),
  };
}
