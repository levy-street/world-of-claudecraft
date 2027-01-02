// Terrain horizon occlusion: which scenery stands entirely behind a hill.
//
// WHY THIS SHAPE. A screen-space CPU culler and hardware occlusion queries were
// both tried or costed, and closed (docs/perf/technique-survey.md): they pay per
// frame, per object, for an answer the GPU gives late. Terrain is different. It
// is a static heightfield and everything the detail horizon reaches stands on
// it, so "is this behind a hill" is a table lookup once the skyline around the
// eye is known. This module keeps that skyline.
//
// THE OCCLUDER GRID is folded from the quads the terrain mesh actually draws,
// never from the sim height function, so it cannot disagree with the picture. A
// cell holds the lowest drawn height inside it. A cell nobody built, or one in a
// chunk with a hole cut in it, holds NO_OCCLUDER.
//
// THE SKYLINE is, per compass bin and per distance step, the steepest slope from
// the eye to the ground so far. The ground at a step is the lowest of EVERY cell
// the bin's arc touches there, so the same ground blocks every ray in the bin,
// and an object is hidden only when every bin it spans has, in front of the
// object's near edge, a slope above the object's own top. A bin stops gaining
// slope at the first NO_OCCLUDER cell: past a cave mouth a ray can run under the
// ground, and past unbuilt ground nothing is known.
//
// Every approximation errs toward drawing. HORIZON_HEIGHT_MARGIN and the widened
// arc absorb the eye moving up to HORIZON_EYE_STEP before the next recompute.
//
// Pure core contract: plain numbers and typed arrays only, no three import, no
// DOM, no clocks, no randomness. Registered in RENDER_PURE_CORES
// (tests/architecture.test.ts); tested by tests/terrain_horizon_core.test.ts.

/** Occluder cell edge, yd. Divides the terrain chunk edge, so a cell belongs to
 *  exactly one chunk and no drawn quad straddles two chunks' cells. */
export const HORIZON_CELL = 7.5;
export const HORIZON_BINS = 400;
/** Nearest ground that may occlude, yd. */
export const HORIZON_NEAR = 30;
/** Just past the detail horizon, yd. */
export const HORIZON_FAR = 855;
export const HORIZON_EYE_STEP = 1;
export const HORIZON_HEIGHT_MARGIN = 2;
const STEPS = Math.floor(HORIZON_FAR / HORIZON_CELL) + 1;
const FIRST_STEP = Math.ceil(HORIZON_NEAR / HORIZON_CELL);
const NO_OCCLUDER = Number.NEGATIVE_INFINITY;
const TAU = Math.PI * 2;
const BINS_PER_RAD = HORIZON_BINS / TAU;
const HALF_BIN = Math.PI / HORIZON_BINS;

export interface HorizonBox {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  /** Only the shadow test reads the floor; the skyline asks about the top. */
  readonly bottomY: number;
  readonly topY: number;
}

export interface TerrainHorizon {
  readonly minX: number;
  readonly minZ: number;
  readonly cols: number;
  readonly rows: number;
  readonly cellMin: Float32Array;
  /** The highest drawn height in each cell, to tell an eye inside a slope. */
  readonly cellMax: Float32Array;
  /** Running maximum slope, HORIZON_BINS rows of STEPS, each row filled the
   *  first time an object asks about its bin from the current eye. */
  readonly skyline: Float32Array;
  readonly filled: Uint8Array;
  readonly binCos: Float32Array;
  readonly binSin: Float32Array;
  eyeX: number;
  eyeY: number;
  eyeZ: number;
  /** Ground further than this is not drawn, so it does not occlude. */
  reach: number;
  /** False while the eye has no known ground under it: nothing is hidden. */
  ready: boolean;
  /** At least as high as any cell has ever been. */
  peak: number;
  /** The skyline no longer matches the drawn ground. */
  stale: boolean;
}

export function createTerrainHorizon(
  minX: number,
  minZ: number,
  maxX: number,
  maxZ: number,
): TerrainHorizon {
  const cols = Math.max(1, Math.ceil((maxX - minX) / HORIZON_CELL));
  const rows = Math.max(1, Math.ceil((maxZ - minZ) / HORIZON_CELL));
  const binCos = new Float32Array(HORIZON_BINS);
  const binSin = new Float32Array(HORIZON_BINS);
  for (let b = 0; b < HORIZON_BINS; b++) {
    const angle = (b + 0.5) / BINS_PER_RAD;
    binCos[b] = Math.cos(angle);
    binSin[b] = Math.sin(angle);
  }
  return {
    minX,
    minZ,
    cols,
    rows,
    cellMin: new Float32Array(cols * rows).fill(NO_OCCLUDER),
    cellMax: new Float32Array(cols * rows),
    skyline: new Float32Array(HORIZON_BINS * STEPS),
    filled: new Uint8Array(HORIZON_BINS),
    binCos,
    binSin,
    eyeX: 0,
    eyeY: 0,
    eyeZ: 0,
    reach: 0,
    ready: false,
    peak: NO_OCCLUDER,
    stale: true,
  };
}

/**
 * Fold one square terrain chunk into the occluder grid. `positions` is its
 * vertex buffer: a square grid of vertices whose outer ring is the skirt,
 * curtains hanging below the surface and never ground, so it is skipped.
 * `null` clears the chunk (evicted, or drawn with holes) and it hides nothing.
 */
export function foldTerrainChunk(
  h: TerrainHorizon,
  x0: number,
  z0: number,
  size: number,
  positions: ArrayLike<number> | null,
): void {
  const c0 = Math.round((x0 - h.minX) / HORIZON_CELL);
  const r0 = Math.round((z0 - h.minZ) / HORIZON_CELL);
  const span = Math.round(size / HORIZON_CELL);
  const low = new Float32Array(span * span).fill(
    positions ? Number.POSITIVE_INFINITY : NO_OCCLUDER,
  );
  const high = new Float32Array(span * span).fill(NO_OCCLUDER);
  if (positions) {
    const width = Math.round(Math.sqrt(positions.length / 3));
    const quads = width - 3;
    const cellsPerQuad = span / quads;
    for (let j = 0; j < quads; j++) {
      const rowA = Math.floor(j * cellsPerQuad);
      const rowB = Math.min(span - 1, Math.floor((j + 1) * cellsPerQuad));
      for (let i = 0; i < quads; i++) {
        const at = ((j + 1) * width + i + 1) * 3 + 1;
        const below = at + width * 3;
        const a = positions[at];
        const b = positions[at + 3];
        const e = positions[below];
        const d = positions[below + 3];
        const y = Math.min(a, b, d, e);
        const top = Math.max(a, b, d, e);
        const colA = Math.floor(i * cellsPerQuad);
        const colB = Math.min(span - 1, Math.floor((i + 1) * cellsPerQuad));
        for (let r = rowA; r <= rowB; r++) {
          for (let c = colA; c <= colB; c++) {
            if (y < low[r * span + c]) low[r * span + c] = y;
            if (top > high[r * span + c]) high[r * span + c] = top;
          }
        }
      }
    }
  }
  for (let r = 0; r < span; r++) {
    for (let c = 0; c < span; c++) {
      const col = c0 + c;
      const row = r0 + r;
      if (col < 0 || row < 0 || col >= h.cols || row >= h.rows) continue;
      h.cellMin[row * h.cols + col] = low[r * span + c];
      h.cellMax[row * h.cols + col] = high[r * span + c];
      h.peak = Math.max(h.peak, low[r * span + c]);
    }
  }
  h.stale = true;
}

/**
 * Bring the skyline to this eye. `reach` is how far terrain chunks are drawn.
 * Returns false, having done nothing, while the eye is within HORIZON_EYE_STEP
 * of the last one on the same side of the ground, no ground changed, and the
 * reach still covers the skyline.
 */
export function updateTerrainHorizon(
  h: TerrainHorizon,
  eyeX: number,
  eyeY: number,
  eyeZ: number,
  reach = HORIZON_FAR,
): boolean {
  const drawn = Math.min(HORIZON_FAR, Math.floor(reach / HORIZON_CELL) * HORIZON_CELL);
  // Ground is one-sided: from under it, or over a hole, it hides nothing. Above
  // the cell's highest point, because on a slope its lowest is no such promise.
  const c = Math.floor((eyeX - h.minX) / HORIZON_CELL);
  const r = Math.floor((eyeZ - h.minZ) / HORIZON_CELL);
  const at = r * h.cols + c;
  const inside = c >= 0 && r >= 0 && c < h.cols && r < h.rows;
  const ready = inside && h.cellMin[at] !== NO_OCCLUDER && eyeY > h.cellMax[at];
  if (!h.stale && drawn === h.reach && ready === h.ready) {
    const dx = eyeX - h.eyeX;
    const dy = eyeY - h.eyeY;
    const dz = eyeZ - h.eyeZ;
    if (dx * dx + dy * dy + dz * dz <= HORIZON_EYE_STEP * HORIZON_EYE_STEP) return false;
  }
  h.eyeX = eyeX;
  h.eyeY = eyeY;
  h.eyeZ = eyeZ;
  h.reach = drawn;
  h.stale = false;
  h.filled.fill(0);
  h.ready = ready;
  return true;
}

function fillBin(h: TerrainHorizon, bin: number): void {
  h.filled[bin] = 1;
  const { cellMin, skyline, cols, rows } = h;
  const base = h.eyeY + HORIZON_HEIGHT_MARGIN;
  const headroom = h.peak - base;
  // In cells from here on: one step is one cell edge, so `s` is the distance.
  const originC = (h.eyeX - h.minX) / HORIZON_CELL;
  const originR = (h.eyeZ - h.minZ) / HORIZON_CELL;
  const cos = h.binCos[bin];
  const sin = h.binSin[bin];
  const last = Math.min(STEPS - 1, Math.floor(h.reach / HORIZON_CELL));
  const row = bin * STEPS;
  let steepest = NO_OCCLUDER;
  let s = 0;
  for (; s <= last; s++) {
    // No ground left is tall enough to raise the skyline from this far out.
    if (headroom >= 0 && headroom <= steepest * s * HORIZON_CELL) break;
    const radius = s * HALF_BIN + HORIZON_EYE_STEP / HORIZON_CELL;
    const c0 = Math.floor(originC + cos * s - radius);
    const c1 = Math.floor(originC + cos * s + radius);
    const r0 = Math.floor(originR + sin * s - radius);
    const r1 = Math.floor(originR + sin * s + radius);
    if (c0 < 0 || r0 < 0 || c1 >= cols || r1 >= rows) break;
    let ground = Number.POSITIVE_INFINITY;
    for (let r = r0; r <= r1; r++) {
      for (let at = r * cols + c0; at <= r * cols + c1; at++) {
        if (cellMin[at] < ground) ground = cellMin[at];
      }
    }
    if (ground === NO_OCCLUDER) break;
    if (s >= FIRST_STEP) {
      const slope = (ground - base) / (s * HORIZON_CELL);
      if (slope > steepest) steepest = slope;
    }
    skyline[row + s] = steepest;
  }
  skyline.fill(steepest, row + s, row + STEPS);
}

/** Whether the box is wholly behind drawn ground, seen from the current eye. */
export function terrainHidesBox(h: TerrainHorizon, box: HorizonBox): boolean {
  if (!h.ready) return false;
  const x0 = box.minX - h.eyeX;
  const x1 = box.maxX - h.eyeX;
  const z0 = box.minZ - h.eyeZ;
  const z1 = box.maxZ - h.eyeZ;
  const near = Math.hypot(Math.max(x0, -x1, 0), Math.max(z0, -z1, 0));
  // A full cell in front of the near edge, so the blocking ground is not under it.
  const step = Math.min(STEPS - 1, Math.floor(near / HORIZON_CELL) - 1);
  if (step < FIRST_STEP) return false;
  const rise = box.topY - h.eyeY;
  // A top above the eye looks steepest from its near edge, one below from its far.
  const reach =
    rise > 0
      ? near
      : Math.hypot(Math.max(Math.abs(x0), Math.abs(x1)), Math.max(Math.abs(z0), Math.abs(z1)));
  const topSlope = rise / reach;

  // The eye is outside the box, so it spans less than half a turn.
  const centre = Math.atan2(z0 + z1, x0 + x1);
  let lo = 0;
  let hi = 0;
  for (let corner = 0; corner < 4; corner++) {
    let turn = Math.atan2(corner & 2 ? z1 : z0, corner & 1 ? x1 : x0) - centre;
    if (turn > Math.PI) turn -= TAU;
    else if (turn < -Math.PI) turn += TAU;
    if (turn < lo) lo = turn;
    if (turn > hi) hi = turn;
  }
  const last = Math.floor((centre + hi) * BINS_PER_RAD);
  for (let b = Math.floor((centre + lo) * BINS_PER_RAD); b <= last; b++) {
    const bin = ((b % HORIZON_BINS) + HORIZON_BINS) % HORIZON_BINS;
    if (h.filled[bin] === 0) fillBin(h, bin);
    if (h.skyline[bin * STEPS + step] <= topSlope) return false;
  }
  return true;
}

/** A static batch: the boxes that cover it, and the one box around them all. */
export interface HorizonBatch {
  readonly boxes: readonly HorizonBox[];
  readonly whole: HorizonBox;
  /** The box that showed last time, tried first: it usually still shows. */
  showing: number;
}

/** Null when nothing could be measured: an unknown batch is always drawn. */
export function horizonBatch(boxes: readonly HorizonBox[]): HorizonBatch | null {
  if (boxes.length === 0) return null;
  let { minX, maxX, minZ, maxZ, bottomY, topY } = boxes[0];
  for (const box of boxes) {
    minX = Math.min(minX, box.minX);
    maxX = Math.max(maxX, box.maxX);
    minZ = Math.min(minZ, box.minZ);
    maxZ = Math.max(maxZ, box.maxZ);
    bottomY = Math.min(bottomY, box.bottomY);
    topY = Math.max(topY, box.topY);
  }
  return { boxes, whole: { minX, maxX, minZ, maxZ, bottomY, topY }, showing: 0 };
}

/** Whether every part of the batch is hidden. */
export function terrainHidesBatch(h: TerrainHorizon, batch: HorizonBatch): boolean {
  const { boxes } = batch;
  if (!h.ready || !terrainHidesBox(h, boxes[batch.showing])) return false;
  if (boxes.length === 1 || terrainHidesBox(h, batch.whole)) return true;
  for (let i = 0; i < boxes.length; i++) {
    if (terrainHidesBox(h, boxes[i])) continue;
    batch.showing = i;
    return false;
  }
  return true;
}
