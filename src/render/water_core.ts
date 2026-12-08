// PURE (unit-tested, Three-free): the water shore-depth sample. water.ts bakes
// this per vertex into the aShoreDepth attribute (foam band + shallow tint) at
// build time AND on every editor setLevel() rebuild, so both paths share one
// definition. It also owns the bounded fixed-step height-field tier plan.
// It reads the ACTIVE water surface (waterLevel(): the custom
// map's override when one is loaded, else the built-in constant) against the
// same deterministic terrainHeight the sim uses. Registered in
// RENDER_PURE_CORES (tests/architecture.test.ts).
import { isBuiltinWorldActive } from '../sim/data';
import { terrainHeight, waterLevel, waterLevelAt } from '../sim/world';

export interface WaterFieldPlan {
  /** Height-field texels per side (square). */
  resolution: number;
  /** World yards per texel. */
  cellSize: number;
  /** World yards covered per side. */
  size: number;
  stepHz: number;
}

export const WATER_IMPULSE_CAPACITY = 8;
export const WATER_SIM_ACTIVE_SECONDS = 6;
export const WATER_MAX_STEPS_PER_FRAME = 2;
export const WATER_MAX_GLOBAL_PASSES_PER_FRAME = 2;
export const WATER_SCHEDULE_WAKE = 1;
export const WATER_SCHEDULE_SLEEP = 2;

// World yards per height-field texel. The surface is continuous (zone strips
// plus the horizon apron), so the field is a camera-anchored WINDOW rather than
// one texture per lake: sized for a ~1 yard character wake to read clearly.
export const WATER_FIELD_CELL_SIZE = 0.7;
// Fraction of the field, in UV, over which its contribution ramps from nothing
// to full at the window border. The field is a WINDOW, not the whole sea, so
// something has to happen at its edge. Cutting it off hard puts a step in the
// surface NORMAL (the slope drives N with a large gain), and because the window
// is a camera-anchored square that step draws straight-edged seams across open
// water that travel with the camera and survive any amount of colour tuning.
// Feathering costs a band of reduced wake detail at ~34 yards (high tier) where
// a character wake is already sub-pixel, and buys a seamless sea.
export const WATER_FIELD_EDGE_FEATHER_UV = 0.12;
// Re-anchor once the camera has drifted this fraction of the field half-size.
// Hysteresis matters: re-anchoring every frame would scroll the state every
// frame, and each scroll costs a full-field pass.
export const WATER_FIELD_REANCHOR_FRACTION = 0.3;

export interface WaterScheduleState {
  active: boolean;
  pendingCount: number;
  accumulator: number;
  awakeUntil: number;
  stepSeconds: number;
}

/** The tier union re-stated locally: this is a registered pure core and must
 *  stay Three-free, so it cannot import gfx.ts (which imports three). Insane
 *  deliberately matches ultra: the water field is already at its quality
 *  ceiling there and a larger allocation would only spend memory. */
type WaterTier = 'low' | 'medium' | 'high' | 'ultra' | 'insane';

/** Fixed allocation size per tier, so re-anchoring never resizes an attachment. */
export function waterSimulationTargetResolution(tier: WaterTier): number {
  if (tier === 'ultra' || tier === 'insane') return 128;
  if (tier === 'high') return 96;
  if (tier === 'medium') return 64;
  return 48;
}

/** Bounded height-field allocation and fixed rate for the camera-anchored field. */
export function waterFieldPlan(tier: WaterTier): WaterFieldPlan {
  const resolution = waterSimulationTargetResolution(tier);
  return {
    resolution,
    cellSize: WATER_FIELD_CELL_SIZE,
    size: resolution * WATER_FIELD_CELL_SIZE,
    stepHz:
      tier === 'ultra' || tier === 'insane'
        ? 30
        : tier === 'high'
          ? 24
          : tier === 'medium'
            ? 20
            : 15,
  };
}

/**
 * Snap a field edge to the texel lattice. Anchoring on exact cell multiples
 * keeps every re-anchor an INTEGER texel shift, so the scroll pass resamples
 * nothing and standing waves never shimmer as the camera walks.
 */
export function snapWaterFieldOrigin(value: number, cellSize: number): number {
  const step = Math.max(cellSize, 0.0001);
  return Math.round(value / step) * step;
}

/** True once the camera has drifted far enough from the anchor to re-center. */
export function waterFieldNeedsReanchor(
  cameraX: number,
  cameraZ: number,
  anchorX: number,
  anchorZ: number,
  size: number,
): boolean {
  const limit = Math.max(0, size) * 0.5 * WATER_FIELD_REANCHOR_FRACTION;
  return Math.abs(cameraX - anchorX) > limit || Math.abs(cameraZ - anchorZ) > limit;
}

/**
 * Allocation-free scheduler transition shared by the renderer and Node tests.
 * Invisible impulses are discarded instead of extending an unseen lake's wake.
 */
export function advanceWaterSchedule(
  state: WaterScheduleState,
  visible: boolean,
  time: number,
  dt: number,
): number {
  if (!visible) {
    state.pendingCount = 0;
    state.accumulator = 0;
    return state.active && time >= state.awakeUntil ? WATER_SCHEDULE_SLEEP : 0;
  }

  let flags = 0;
  if (state.pendingCount > 0) {
    state.active = true;
    state.awakeUntil = time + WATER_SIM_ACTIVE_SECONDS;
    state.accumulator = Math.max(state.accumulator, state.stepSeconds);
    flags |= WATER_SCHEDULE_WAKE;
  }
  if (!state.active) return flags;
  if (time >= state.awakeUntil && state.pendingCount === 0) {
    return flags | WATER_SCHEDULE_SLEEP;
  }
  state.accumulator = Math.min(
    state.accumulator + Math.max(0, dt),
    state.stepSeconds * WATER_MAX_STEPS_PER_FRAME,
  );
  return flags;
}

// Depth of the ACTIVE water surface above the terrain at (x, z): positive in
// open water, negative on dry land.
export function shoreDepthAt(x: number, z: number, seed: number): number {
  return waterLevel() - terrainHeight(x, z, seed);
}

/**
 * The surface the CAMERA is under at (x, z), or -Infinity over dry ground.
 * waterLevelAt is the sim's answer and deliberately ignores sculpt stamps, but
 * the sheet is built from shoreDepthAt, stamps included: a basin an author
 * carved below the waterline DRAWS water, and a camera inside it has to get
 * the same wash and ceiling as one in the open sea (SPACEY, 2026-09-19: "the
 * underwater shader only working on some parts of the map"). Free above the
 * waterline, one terrain sample below it.
 */
export function drawnWaterLevelAt(x: number, y: number, z: number, seed: number): number {
  const level = waterLevelAt(x, z, seed);
  // The built-in world keeps the sim's answer it shipped with.
  if (Number.isFinite(level) || isBuiltinWorldActive()) return level;
  const global = waterLevel();
  if (y >= global + 1.1) return Number.NEGATIVE_INFINITY;
  return shoreDepthAt(x, z, seed) > 0 ? global : Number.NEGATIVE_INFINITY;
}

/**
 * How far below the waterline a DRY vertex's shore-depth attribute may read.
 *
 * The sheet's alpha and shore film fade in over the first yard of depth,
 * interpolated linearly across each cell. The raw depth of a vertex on top of
 * a sheer cliff is the cliff's whole height (a fjord wall can put -30 to
 * -85 next to +50 of open sea), so the zero crossing of that interpolation
 * lands a third of the way across the cell, out over the water: a straight
 * band of bare seabed between the sheet's edge and the cliff foot, ~1 yard on
 * a fine zone plane, 4-5 on a coarse block and up to 20 on an apron cell
 * ("the water doesn't fit the topo, there are gaps"). Clamping the dry side to
 * this margin moves the crossing to within a couple of percent of the cliff
 * vertex, so the sheet runs under the wall and the terrain hides the rest.
 * Gentle beaches are untouched: a dry vertex a couple of yards inland on a
 * 5 percent shelf reads about -0.1 and was never near the clamp.
 * The raw depth still feeds everything that MEANS dry (the tile cull, the gap
 * sheet decision, the slope finite difference): only the shaded attribute is
 * clamped. Matches WATER_TILE_KEEP_ABOVE, so a vertex the cull keeps is
 * exactly a vertex the shader still grades.
 */
export const WATER_DRY_DEPTH_CLAMP_YARDS = 0.75;

/** Whether this thread's active world floors the dry shore depth: authored
 *  maps only, the built-in world keeps the raw depth it shipped with. Resolve
 *  it on the MAIN thread: a zone-build worker's module copy of the active
 *  world is only as fresh as the last content message it was sent. */
export function clampsDryShoreDepth(): boolean {
  return !isBuiltinWorldActive();
}

/** A vertex's shore-depth ATTRIBUTE: the raw depth, floored on the dry side
 *  (see WATER_DRY_DEPTH_CLAMP_YARDS) when `clampDry` is set. */
export function shoreDepthAttribute(depth: number, clampDry: boolean): number {
  return clampDry && depth < -WATER_DRY_DEPTH_CLAMP_YARDS ? -WATER_DRY_DEPTH_CLAMP_YARDS : depth;
}

/**
 * Per-vertex gate for the swell DISPLACEMENT, baked from a sheet's shore-depth
 * grid: the minimum depth over the vertex's 3x3 grid neighbourhood, less a
 * margin, on the same `clamp(depth * 0.8, 0, 1)` ramp the shader used to apply
 * to the vertex's own depth.
 *
 * WHY A NEIGHBOURHOOD MINIMUM, and why 3x3 exactly. Gating on the vertex's own
 * depth is correct AT every vertex and wrong everywhere BETWEEN them: the GPU
 * interpolates the lift linearly across a quad, so one wet corner drags the
 * displaced sheet over the whole cell. On the zone planes that reaches 2 to 3.3
 * yards inland and reads as surf wash, but the horizon apron's cells are 29 by
 * 38 yards, and there the sheet climbed measurably onto dry beaches (600 quads,
 * 7892 square yards, up to 0.44 yards proud of the sand) where it painted the
 * shredded near-opaque foam that shows up in screenshots as water tearing
 * through the shore.
 *
 * The 3x3 minimum closes it completely, and the 4-neighbour version does not.
 * Displacement inside a triangle is barycentric, so the lift anywhere in a quad
 * is a convex combination of its four corner lifts. Take any quad with a dry
 * corner V: every other corner of that quad is a grid neighbour of V by an edge
 * OR BY A DIAGONAL, so each one's 3x3 window contains V's non-positive depth
 * and gates to zero, as does V itself. All four lifts are zero, so the whole
 * quad lies flat at the water level for every wave phase, whatever the terrain
 * does between the vertices. Drop the diagonals and the corner opposite V
 * survives, which is exactly the case that leaks.
 *
 * `margin` covers what the grid cannot see at all: ground that rises above the
 * waterline strictly BETWEEN vertices, so no vertex reads dry. Sandbars smaller
 * than an apron cell are the real case (one measured at 12 by 6 yards). The
 * planes need none of it at 2 yard spacing.
 *
 * A morphological erosion cannot introduce a discontinuity the depth field did
 * not already have: the gate ramp keeps its shape and moves one cell seaward.
 */
export function bakeSwellGate(
  depth: ArrayLike<number>,
  columns: number,
  rows: number,
  margin: number,
): Float32Array {
  const gate = new Float32Array(columns * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      let min = Number.POSITIVE_INFINITY;
      for (let dr = -1; dr <= 1; dr++) {
        const rr = r + dr;
        if (rr < 0 || rr >= rows) continue;
        for (let dc = -1; dc <= 1; dc++) {
          const cc = c + dc;
          if (cc < 0 || cc >= columns) continue;
          const d = depth[rr * columns + cc];
          if (d < min) min = d;
        }
      }
      const ramp = (min - margin) * 0.8;
      gate[r * columns + c] = ramp < 0 ? 0 : ramp > 1 ? 1 : ramp;
    }
  }
  return gate;
}

/**
 * Dry-tile culling for the water sheets. A zone plane (and the horizon apron)
 * spans its whole rect, but most of that rect is LAND: every quad whose
 * corners all sit this far above the waterline has its surface buried under
 * terrain and can never contribute a visible fragment, yet its vertices are
 * shaded every frame. The margin is one ~2 yard vertex spacing of slack so a
 * quad that straddles the waterline contour (or heaves with the swell) is
 * always kept; only genuinely-inland tiles drop.
 */
export const WATER_TILE_KEEP_ABOVE = -0.75;

/**
 * Index buffer over a (columns x rows) vertex lattice keeping only quads with
 * at least one corner deeper than WATER_TILE_KEEP_ABOVE. Triangle order and
 * winding match THREE.PlaneGeometry exactly (a,b,d / b,c,d), so a culled
 * geometry renders identically to the full sheet minus the buried tiles.
 * Returns null when nothing was dropped (keep the geometry's own index).
 * The sheets build their kept set per block now (buildWaterSheetBlocks, the
 * apron through buildWaterSurfaceTileIndex); this whole-sheet form is the
 * reference both are tested against.
 */
export function buildWaterSurfaceIndex(
  depth: ArrayLike<number>,
  columns: number,
  rows: number,
): Uint16Array | Uint32Array | null {
  const quads: number[] = [];
  let dropped = 0;
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < columns - 1; c++) {
      const a = r * columns + c;
      const b = (r + 1) * columns + c;
      const cc = (r + 1) * columns + c + 1;
      const d = r * columns + c + 1;
      if (
        depth[a] > WATER_TILE_KEEP_ABOVE ||
        depth[b] > WATER_TILE_KEEP_ABOVE ||
        depth[cc] > WATER_TILE_KEEP_ABOVE ||
        depth[d] > WATER_TILE_KEEP_ABOVE
      ) {
        quads.push(a, b, d, b, cc, d);
      } else {
        dropped++;
      }
    }
  }
  if (dropped === 0) return null;
  const vertexCount = columns * rows;
  return vertexCount > 65535 ? new Uint32Array(quads) : new Uint16Array(quads);
}

/** A rectangular block of QUADS on a water sheet's lattice, half-open in both
 *  axes: quad columns [col0, col1) by quad rows [row0, row1). */
export interface WaterGridRegion {
  readonly col0: number;
  readonly col1: number;
  readonly row0: number;
  readonly row1: number;
}

/**
 * Partition a (columns x rows) VERTEX lattice's quads into `tilesPerSide`
 * squared blocks, with the remainder spread over the leading blocks so no tile
 * is more than one quad wider than another. Every quad lands in exactly one
 * tile, so the tiles together draw the identical triangle set the whole-sheet
 * index does.
 *
 * WHY THE HORIZON APRON IS TILED AT ALL. It is one sheet thousands of yards
 * across with a bounding volume to match, so it intersects the view frustum
 * from every camera in the world and every kept triangle is submitted every
 * frame. A horizontal sheet that big is mostly BEHIND or beside the camera: at
 * a typical field of view the visible wedge out to the far plane is a small
 * fraction of its area. Split, three.js culls the blocks that are not in view
 * on their own bounds and the frame submits the wedge instead of the ocean.
 * The cost is one draw call per surviving block, which is the trade the frame
 * wants: the apron's vertex stage carries the whole analytic wave field.
 *
 * Zone sheets are not split into meshes: a zone rect is ~360 yards across and
 * the extra draws would cost more than they save. They take the same plan for
 * their per-frame block selection instead (WATER_SHEET_BLOCKS_PER_SIDE), which
 * keeps each sheet one draw.
 */
export function waterSheetTilePlan(
  columns: number,
  rows: number,
  tilesPerSide: number,
): WaterGridRegion[] {
  const quadColumns = Math.max(0, columns - 1);
  const quadRows = Math.max(0, rows - 1);
  const nx = Math.max(1, Math.min(tilesPerSide, quadColumns));
  const nz = Math.max(1, Math.min(tilesPerSide, quadRows));
  if (quadColumns === 0 || quadRows === 0) return [];
  const edges = (total: number, count: number): number[] => {
    const base = Math.floor(total / count);
    const extra = total % count;
    const out = [0];
    for (let i = 0; i < count; i++) out.push(out[i] + base + (i < extra ? 1 : 0));
    return out;
  };
  const xs = edges(quadColumns, nx);
  const zs = edges(quadRows, nz);
  const plan: WaterGridRegion[] = [];
  for (let r = 0; r < nz; r++) {
    for (let c = 0; c < nx; c++) {
      plan.push({ col0: xs[c], col1: xs[c + 1], row0: zs[r], row1: zs[r + 1] });
    }
  }
  return plan;
}

/**
 * The dry-tile-culled index for ONE region of a sheet's lattice. Same keep
 * rule, same triangle order and winding as buildWaterSurfaceIndex, restricted
 * to the region's quads, so concatenating a whole plan's regions reproduces
 * that function's triangle set exactly (in a different order, which a depth-
 * independent transparent sheet does not care about).
 *
 * Returns an EMPTY array for a region with no wet quad at all: that is a block
 * of the apron buried under land or off the map, and the caller skips building
 * a mesh for it entirely. (buildWaterSurfaceIndex's null means the opposite,
 * "nothing was dropped, keep the geometry's own index", so the two never share
 * a return contract.)
 */
export function buildWaterSurfaceTileIndex(
  depth: ArrayLike<number>,
  columns: number,
  region: WaterGridRegion,
): Uint16Array | Uint32Array {
  const quads: number[] = [];
  for (let r = region.row0; r < region.row1; r++) {
    for (let c = region.col0; c < region.col1; c++) {
      const a = r * columns + c;
      const b = (r + 1) * columns + c;
      const cc = (r + 1) * columns + c + 1;
      const d = r * columns + c + 1;
      if (
        depth[a] > WATER_TILE_KEEP_ABOVE ||
        depth[b] > WATER_TILE_KEEP_ABOVE ||
        depth[cc] > WATER_TILE_KEEP_ABOVE ||
        depth[d] > WATER_TILE_KEEP_ABOVE
      ) {
        quads.push(a, b, d, b, cc, d);
      }
    }
  }
  // The index addresses the WHOLE sheet's vertex buffer, which every region
  // shares, so the width question is the sheet's vertex count, never the
  // region's. Caller passes rows via the region; columns bounds the rest.
  const maxVertex = region.row1 * columns + region.col1;
  return maxVertex > 65535 ? new Uint32Array(quads) : new Uint16Array(quads);
}

/**
 * Blocks per side a fine water sheet (a zone plane or a gap sheet) is split into
 * for its per-frame block selection (water.ts). A sheet stays ONE mesh and one
 * draw: each frame it submits only the blocks that are on screen and nearer
 * than the fog's far plane (see WATER_FOG_CULL_MARGIN_YARDS), copied to the
 * front of its index in the sheet's own row order. The sheets frustum-culled only as whole 360 yard rects,
 * so a sheet around the camera always drew in full, and the camera's 950 yard
 * far plane reached sheets two zones away under solid fog.
 *
 * Measured at eight stops across the map, four headings each (Medium,
 * 2026-12-08), the kept triangles a pass submits across the zone sheets:
 *
 *   blocks per side | on screen | on screen and short of fog far
 *     whole sheet   |  144,129  |  122,230
 *           6       |   83,522  |   42,822
 *           9       |   78,791  |   37,907
 *          12       |   76,397  |   36,407
 *          18       |   74,233  |   34,243
 *
 * Nine (20 quad, 40 yard blocks) is the knee: past it a finer split buys a few
 * thousand triangles for more per-frame tests. Unlike the apron's blocks this
 * costs no draws (the depth twin and the underside share the one index).
 */
export const WATER_SHEET_BLOCKS_PER_SIDE = 9;

/**
 * Yards beyond the fog's far plane a block's nearest point must lie before the
 * block is left out. Past fog far every water fragment is the fog colour: the
 * linear fog is solid there, the haze knee maps fog far onto itself, and the
 * height haze only ever thickens water's fog (water lies below the player's
 * ground plus its free rise, the seabed being at most WATER_SEABED_CLAMP_YARDS
 * deep), so whatever draws there instead is fog-coloured too. The margin
 * covers the per-vertex interpolation of the fog depth.
 */
export const WATER_FOG_CULL_MARGIN_YARDS = 4;

/** A fine sheet's kept triangles, cut into runs by block so a frame can draw
 *  only the blocks it can see (water.ts). */
export interface WaterSheetBlocks {
  /** Every kept triangle in the sheet's own row order: exactly the index
   *  buildWaterSurfaceIndex builds. The surface blends, so where waves overlap
   *  on screen the draw order is part of the look, and a frame that keeps every
   *  block draws what the whole-sheet index drew, in the same order. */
  readonly index: Uint16Array | Uint32Array;
  /** `index` cut into runs, in index order: one per stretch of a quad row that
   *  lies in one block. Where each starts and how many indices it holds. */
  readonly runStarts: Uint32Array;
  readonly runCounts: Uint32Array;
  /** The block each run belongs to. */
  readonly runBlocks: Uint16Array;
  /** Each block's kept indices in all; a block with no wet quad counts 0. */
  readonly counts: Uint32Array;
  /** Each block's extent in the sheet's local x and z: minX, minZ, maxX, maxZ. */
  readonly bounds: Float32Array;
}

/**
 * Cut a sheet's kept quads into runs by the blocks of `plan`
 * (waterSheetTilePlan, which covers every quad), with each block's lattice
 * extent read off the sheet's own vertices (`positions`: x, y, z per vertex).
 * Same keep rule, triangle order and winding as buildWaterSurfaceIndex.
 */
export function buildWaterSheetBlocks(
  depth: ArrayLike<number>,
  positions: ArrayLike<number>,
  columns: number,
  plan: readonly WaterGridRegion[],
): WaterSheetBlocks {
  let quadColumns = 0;
  let quadRows = 0;
  for (const region of plan) {
    quadColumns = Math.max(quadColumns, region.col1);
    quadRows = Math.max(quadRows, region.row1);
  }
  const blockOf = new Int32Array(quadColumns * quadRows).fill(-1);
  for (let b = 0; b < plan.length; b++) {
    const region = plan[b];
    for (let r = region.row0; r < region.row1; r++) {
      blockOf.fill(b, r * quadColumns + region.col0, r * quadColumns + region.col1);
    }
  }
  const quads: number[] = [];
  const runStarts: number[] = [];
  const runCounts: number[] = [];
  const runBlocks: number[] = [];
  const counts = new Uint32Array(plan.length);
  let runBlock = -1;
  for (let r = 0; r < quadRows; r++) {
    for (let c = 0; c < quadColumns; c++) {
      const block = blockOf[r * quadColumns + c];
      if (block < 0) continue;
      const a = r * columns + c;
      const b = (r + 1) * columns + c;
      const cc = (r + 1) * columns + c + 1;
      const d = r * columns + c + 1;
      if (
        depth[a] > WATER_TILE_KEEP_ABOVE ||
        depth[b] > WATER_TILE_KEEP_ABOVE ||
        depth[cc] > WATER_TILE_KEEP_ABOVE ||
        depth[d] > WATER_TILE_KEEP_ABOVE
      ) {
        if (block !== runBlock) {
          runStarts.push(quads.length);
          runCounts.push(0);
          runBlocks.push(block);
          runBlock = block;
        }
        quads.push(a, b, d, b, cc, d);
        runCounts[runCounts.length - 1] += 6;
        counts[block] += 6;
      }
    }
  }
  const bounds = new Float32Array(plan.length * 4);
  for (let b = 0; b < plan.length; b++) {
    const region = plan[b];
    const first = (region.row0 * columns + region.col0) * 3;
    const last = (region.row1 * columns + region.col1) * 3;
    bounds[b * 4] = Math.min(positions[first], positions[last]);
    bounds[b * 4 + 1] = Math.min(positions[first + 2], positions[last + 2]);
    bounds[b * 4 + 2] = Math.max(positions[first], positions[last]);
    bounds[b * 4 + 3] = Math.max(positions[first + 2], positions[last + 2]);
  }
  return {
    index: positions.length / 3 > 65535 ? new Uint32Array(quads) : new Uint16Array(quads),
    runStarts: new Uint32Array(runStarts),
    runCounts: new Uint32Array(runCounts),
    runBlocks: new Uint16Array(runBlocks),
    counts,
    bounds,
  };
}

/** Copy the runs of the blocks `visible` marks (non-zero) into `out`, in index
 *  order, so the triangles a frame keeps draw in the order they always did;
 *  returns the number of indices written. */
export function compactWaterSheetBlocks(
  blocks: WaterSheetBlocks,
  visible: ArrayLike<number>,
  out: Uint16Array | Uint32Array,
): number {
  const { index, runStarts, runCounts, runBlocks } = blocks;
  let at = 0;
  for (let i = 0; i < runBlocks.length; i++) {
    if (!visible[runBlocks[i]]) continue;
    const end = runStarts[i] + runCounts[i];
    for (let k = runStarts[i]; k < end; k++) out[at++] = index[k];
  }
  return at;
}

/**
 * The nearest view depth any point of an axis-aligned box can have: the
 * camera's unit forward axis (fx, fy, fz) dotted with the box's nearest
 * corner, measured from the eye (ex, ey, ez). This is the depth three's fog
 * reads (-mvPosition.z), so a box whose nearest point is past fog far holds
 * nothing the fog leaves visible.
 */
export function boxNearestViewDepth(
  fx: number,
  fy: number,
  fz: number,
  ex: number,
  ey: number,
  ez: number,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number,
): number {
  const centre =
    fx * ((minX + maxX) / 2 - ex) + fy * ((minY + maxY) / 2 - ey) + fz * ((minZ + maxZ) / 2 - ez);
  const reach =
    (Math.abs(fx) * (maxX - minX) + Math.abs(fy) * (maxY - minY) + Math.abs(fz) * (maxZ - minZ)) /
    2;
  return centre - reach;
}

/**
 * Deepest the terrain generator ever puts the seabed below the water line.
 * Measured across a 30 sample coastline survey: every sample tops out at
 * exactly this, and depth 15 is reached by none of them. The colour ramp
 * therefore cannot be widened, there is no deeper water to grade into.
 */
export const WATER_SEABED_CLAMP_YARDS = 6;
/** Width of the surf band measured ALONG THE GROUND from the waterline. */
export const WATER_FOAM_WIDTH_YARDS = 4.5;

// Half-width of the central difference used for the seabed gradient, in yards.
// The zone plane bakes at ~2 yard vertex spacing, so sampling wider than that
// would smear a cove's slope into its neighbour's. Exported so interior shore
// bakes sample with the same contract the shader
// expects instead of mirroring the value.
export const SHORE_SLOPE_SAMPLE_HALF_WIDTH = 1.5;
// Below this the seabed is flat enough that depth carries no direction, and
// dividing by it would explode the derived shoreline distance.
export const MIN_SHORE_SLOPE = 1e-3;

/**
 * Magnitude of the seabed gradient at (x, z): yards of depth gained per yard
 * travelled. Pairs with shoreDepthAt to recover the HORIZONTAL distance to the
 * waterline (depth / slope), which is the only shore signal that behaves the
 * same on a steep shelf and a flat one.
 *
 * Measured motivation (30 coastline samples): the seabed is hard clamped at 6
 * yards, and shelves range from reaching 3.2 yards in 4 yards of run to sitting
 * at 0.2 yards deep for 40 yards. A single depth threshold cannot serve both,
 * so foam keyed on depth alone either floods a flat bay or vanishes on a steep
 * one.
 */
export function shoreSlopeAt(x: number, z: number, seed: number): number {
  const h = SHORE_SLOPE_SAMPLE_HALF_WIDTH;
  const dx = shoreDepthAt(x + h, z, seed) - shoreDepthAt(x - h, z, seed);
  const dz = shoreDepthAt(x, z + h, seed) - shoreDepthAt(x, z - h, seed);
  return Math.max(Math.hypot(dx, dz) / (2 * h), MIN_SHORE_SLOPE);
}
