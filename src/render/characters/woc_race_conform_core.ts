// Where a race's own body tucks in under worn armor: the arithmetic (woc_race_conform.ts is
// the three.js half). Three-free and DOM-free, so a Vitest reads the same answers the
// renderer draws.
//
// Every armor set was fitted round the fit's SHARED body. A race's own body is its own
// build (an orc's chest, a gnome's belly), so worn armor would sink into it. Each race body
// therefore ships a second shape, its `conform` morph target: every vertex that stands
// outside the shared body's surface moved just inside it, where every set already encloses
// what is under it (scripts/assets/woc_character/build_woc_races.mjs carries it into the
// file). The body takes that shape ONLY where a worn piece actually covers it: under a
// breastplate the chest tucks in, while bare arms beside it keep their own build.
//
// "Covers" is read off the drawn armor's own geometry, never a table of slots: the armor's
// triangles are dropped into a coarse grid in the rig's bind space (the space a body's
// vertices and a prepared armor part's vertices share, woc_armor_bind.ts), the grid is
// grown a few cells with a falling weight, and a body vertex takes the weight the grid
// holds at its own place or at its tucked place, whichever is larger. So a new armor set,
// a robe with sleeves or a sleeveless plate needs no data of its own, and the edge of a
// piece is a soft blend a few centimetres wide, not a step.
//
// The weight is a function of POSITION alone: two vertices at one place (a texture seam)
// always move together, so a tucked body never opens along a seam.

/** The grid's cell, in the rig's bind space, where a body spans about two units fingertip
 *  to fingertip (roughly 2.7 cm on a body 1.18 model units tall). */
export const WOC_CONFORM_CELL = 0.05;
/** How many cells past the armor's own the weight takes to fall to nothing. */
export const WOC_CONFORM_RINGS = 3;
/** The name of the morph target a race body carries its tucked shape as. */
export const WOC_CONFORM_TARGET = 'conform';

const SPAN = 1024;
const BIAS = SPAN / 2;

/** One cell's key: three cell indices, each within half a SPAN of zero, as one number. */
export function conformCellKey(ix: number, iy: number, iz: number): number {
  return ((ix + BIAS) * SPAN + (iy + BIAS)) * SPAN + (iz + BIAS);
}

const inRange = (i: number): boolean => i > -BIAS && i < BIAS - 1;

/** The cell a point lies in, or -1 for a point outside the grid's reach. */
function cellOf(x: number, y: number, z: number, cell: number): number {
  const ix = Math.floor(x / cell);
  const iy = Math.floor(y / cell);
  const iz = Math.floor(z / cell);
  return inRange(ix) && inRange(iy) && inRange(iz) ? conformCellKey(ix, iy, iz) : -1;
}

/** A 4x4 column-major matrix applied to a point (null: the point as it is). */
function transformed(
  m: ArrayLike<number> | null,
  x: number,
  y: number,
  z: number,
  out: [number, number, number],
): void {
  if (!m) {
    out[0] = x;
    out[1] = y;
    out[2] = z;
    return;
  }
  out[0] = m[0] * x + m[4] * y + m[8] * z + m[12];
  out[1] = m[1] * x + m[5] * y + m[9] * z + m[13];
  out[2] = m[2] * x + m[6] * y + m[10] * z + m[14];
}

/**
 * The cells a triangle mesh passes through: every triangle sampled across its face at under
 * a cell's spacing (a vertex-only test would miss the middle of a large plate). `positions`
 * is xyz per vertex, `index` its triangle list (null: every three vertices), `matrix` takes
 * the vertices into bind space (null: they are there already). Adds to `cells`.
 */
export function addArmorCells(
  cells: Set<number>,
  positions: ArrayLike<number>,
  index: ArrayLike<number> | null,
  matrix: ArrayLike<number> | null = null,
  cell = WOC_CONFORM_CELL,
): void {
  const corners = index ? index.length : positions.length / 3;
  const a: [number, number, number] = [0, 0, 0];
  const b: [number, number, number] = [0, 0, 0];
  const c: [number, number, number] = [0, 0, 0];
  const step = cell * 0.75;
  for (let t = 0; t + 2 < corners; t += 3) {
    const ia = (index ? index[t] : t) * 3;
    const ib = (index ? index[t + 1] : t + 1) * 3;
    const ic = (index ? index[t + 2] : t + 2) * 3;
    transformed(matrix, positions[ia], positions[ia + 1], positions[ia + 2], a);
    transformed(matrix, positions[ib], positions[ib + 1], positions[ib + 2], b);
    transformed(matrix, positions[ic], positions[ic + 1], positions[ic + 2], c);
    const longest = Math.max(
      Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]),
      Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]),
      Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]),
    );
    const n = Math.max(1, Math.ceil(longest / step));
    for (let i = 0; i <= n; i++) {
      for (let j = 0; j <= n - i; j++) {
        const u = i / n;
        const v = j / n;
        const key = cellOf(
          a[0] + (b[0] - a[0]) * u + (c[0] - a[0]) * v,
          a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v,
          a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * v,
          cell,
        );
        if (key >= 0) cells.add(key);
      }
    }
  }
}

/**
 * A kit's weight field: one dense block of cells round its armor (the armor's own cells and
 * the rings beyond them), a byte a cell. Dense on purpose: a character is a few dozen cells
 * across, so the block is a few tens of kilobytes, a read is an array index, and growing the
 * rings is a walk over a list of cells (a hash map of the same field was fifty times the
 * memory and most of the time a new kit cost).
 */
export interface ConformGrid {
  /** The block's lowest cell on each axis. */
  readonly x0: number;
  readonly y0: number;
  readonly z0: number;
  /** How many cells the block spans on each axis. */
  readonly nx: number;
  readonly ny: number;
  readonly nz: number;
  /** A cell's weight in steps of 1 / `top`: `top` in an armor cell, one less each ring out,
   *  0 where the field holds nothing. Indexed (x * ny + y) * nz + z, block relative. */
  readonly level: Uint8Array;
  /** The level of an armor cell: the rings, plus one. */
  readonly top: number;
}

const EMPTY_GRID: ConformGrid = {
  x0: 0,
  y0: 0,
  z0: 0,
  nx: 0,
  ny: 0,
  nz: 0,
  level: new Uint8Array(0),
  top: 1,
};

/**
 * The weight field of a set of armor cells: 1 in each of them, falling evenly to nothing
 * over `rings` cells beyond (each ring is the cells one face away from the last). `cells`
 * are cell keys (conformCellKey), in any order, repeats allowed.
 */
export function conformField(cells: Iterable<number>, rings = WOC_CONFORM_RINGS): ConformGrid {
  const keys: number[] = [];
  let loX = Number.POSITIVE_INFINITY;
  let loY = Number.POSITIVE_INFINITY;
  let loZ = Number.POSITIVE_INFINITY;
  let hiX = Number.NEGATIVE_INFINITY;
  let hiY = Number.NEGATIVE_INFINITY;
  let hiZ = Number.NEGATIVE_INFINITY;
  for (const key of cells) {
    keys.push(key);
    const iz = (key % SPAN) - BIAS;
    const iy = (Math.floor(key / SPAN) % SPAN) - BIAS;
    const ix = Math.floor(key / (SPAN * SPAN)) - BIAS;
    if (ix < loX) loX = ix;
    if (ix > hiX) hiX = ix;
    if (iy < loY) loY = iy;
    if (iy > hiY) hiY = iy;
    if (iz < loZ) loZ = iz;
    if (iz > hiZ) hiZ = iz;
  }
  if (keys.length === 0) return EMPTY_GRID;
  // room for every ring on every side, so no step of the walk below leaves the block
  const x0 = loX - rings;
  const y0 = loY - rings;
  const z0 = loZ - rings;
  const nx = hiX - loX + 1 + 2 * rings;
  const ny = hiY - loY + 1 + 2 * rings;
  const nz = hiZ - loZ + 1 + 2 * rings;
  const level = new Uint8Array(nx * ny * nz);
  const top = rings + 1;
  let frontier: number[] = [];
  for (const key of keys) {
    const iz = (key % SPAN) - BIAS - z0;
    const iy = (Math.floor(key / SPAN) % SPAN) - BIAS - y0;
    const ix = Math.floor(key / (SPAN * SPAN)) - BIAS - x0;
    const at = (ix * ny + iy) * nz + iz;
    if (level[at] !== 0) continue;
    level[at] = top;
    frontier.push(at);
  }
  const stepX = ny * nz;
  const stepY = nz;
  for (let ring = 1; ring <= rings; ring++) {
    const value = top - ring;
    const next: number[] = [];
    for (const at of frontier) {
      // (a cell `ring - 1` rings out is at least one cell inside the block on every side)
      let n = at + stepX;
      if (level[n] === 0) {
        level[n] = value;
        next.push(n);
      }
      n = at - stepX;
      if (level[n] === 0) {
        level[n] = value;
        next.push(n);
      }
      n = at + stepY;
      if (level[n] === 0) {
        level[n] = value;
        next.push(n);
      }
      n = at - stepY;
      if (level[n] === 0) {
        level[n] = value;
        next.push(n);
      }
      n = at + 1;
      if (level[n] === 0) {
        level[n] = value;
        next.push(n);
      }
      n = at - 1;
      if (level[n] === 0) {
        level[n] = value;
        next.push(n);
      }
    }
    frontier = next;
  }
  return { x0, y0, z0, nx, ny, nz, level, top };
}

/** The field's weight in one cell (0..1; 0 anywhere outside its block). */
export function conformCellWeight(field: ConformGrid, ix: number, iy: number, iz: number): number {
  const x = ix - field.x0;
  const y = iy - field.y0;
  const z = iz - field.z0;
  if (x < 0 || y < 0 || z < 0 || x >= field.nx || y >= field.ny || z >= field.nz) return 0;
  return field.level[(x * field.ny + y) * field.nz + z] / field.top;
}

/** The field at a point: blended between the eight cell centres round it (0 where the
 *  field holds nothing), so it changes smoothly from cell to cell. */
export function sampleConformField(
  field: ConformGrid,
  x: number,
  y: number,
  z: number,
  cell = WOC_CONFORM_CELL,
): number {
  const gx = x / cell - 0.5;
  const gy = y / cell - 0.5;
  const gz = z / cell - 0.5;
  const fx0 = Math.floor(gx);
  const fy0 = Math.floor(gy);
  const fz0 = Math.floor(gz);
  const ix = fx0 - field.x0;
  const iy = fy0 - field.y0;
  const iz = fz0 - field.z0;
  const { nx, ny, nz, level } = field;
  // wholly outside the block (and its one-cell reach): nothing
  if (ix < -1 || iy < -1 || iz < -1 || ix >= nx || iy >= ny || iz >= nz) return 0;
  const fx = gx - fx0;
  const fy = gy - fy0;
  const fz = gz - fz0;
  let sum = 0;
  for (let dx = 0; dx < 2; dx++) {
    const cx = ix + dx;
    if (cx < 0 || cx >= nx) continue;
    const wx = dx ? fx : 1 - fx;
    for (let dy = 0; dy < 2; dy++) {
      const cy = iy + dy;
      if (cy < 0 || cy >= ny) continue;
      const wxy = wx * (dy ? fy : 1 - fy);
      const row = (cx * ny + cy) * nz;
      for (let dz = 0; dz < 2; dz++) {
        const cz = iz + dz;
        if (cz < 0 || cz >= nz) continue;
        const l = level[row + cz];
        if (l !== 0) sum += l * wxy * (dz ? fz : 1 - fz);
      }
    }
  }
  return sum / field.top;
}

const smoothstep = (lo: number, hi: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
};

// ---- the neck ---------------------------------------------------------------------------
// The neck is where a race's own head joins its body, and most sets leave it bare: a
// breastplate's neckline stands well off it. But the field reaches a few cells past every
// piece (that reach is what blends a piece's edge), so a tucked shape that moved the neck
// would tuck it under a breastplate that does not cover it, and a thick-necked head would
// stand on a neck too thin for it. So a body's tucked shape leaves its neck as drawn.
//
// A collar is the other case. A robe's back collar hugs the shared body's neck (so does a
// hood, and a helm's neck guard), and a neck left as drawn comes straight through it. So a
// body ships one more shape, what more its neck moves when it is tucked too
// (WOC_CONFORM_NECK_TARGET, a difference from its tucked shape), and a set with a collar
// takes both. The choice is made once for the whole set, never vertex by vertex: a neck
// that is part kept and part tucked breaks into a ragged edge wherever the two meet.
//
// A collar is read off the set's own geometry, like everything else here: armor standing
// close BEHIND the neck, all the way across its back. Pauldrons come as near at the sides
// and never meet behind it; a neckline stands too far off. The neck's frame is read off the
// rig's own joints, in units of its chest-to-neck distance, so it is the same on every fit
// and at any bind scale.

/** The name of the morph target a race body carries its neck's further tuck as. */
export const WOC_CONFORM_NECK_TARGET = 'conform_neck';
/** A collar: armor within this of the neck's axis (the shipped robes stand 0.2 to 0.35 off
 *  it behind the neck, the nearest neckline 0.53), between these heights above the neck
 *  joint, all in chest-to-neck distances (0.135 of a model unit on both shipped rigs). */
export const WOC_CONFORM_COLLAR_NEAR = 0.42;
export const WOC_CONFORM_COLLAR_LOW = 0;
export const WOC_CONFORM_COLLAR_HIGH = 0.35;
/** The back of the neck as three sectors of this half-width each side of straight behind
 *  (radians): a collar stands in all three. */
export const WOC_CONFORM_COLLAR_SECTOR = Math.PI / 16;
/** Every sector of the back of the neck (conformCollarSectors): a set that fills them all
 *  has a collar. */
export const WOC_CONFORM_COLLAR_ALL = 0b111;
/** The most steps one triangle is sampled in along its longest edge: a collar's own
 *  triangles take a dozen, and a stretched or broken one must not stall a dressing pass. */
const COLLAR_MOST_STEPS = 96;

/** A rig's neck, in bind space: the neck joint, the unit vectors up the spine there and
 *  straight behind the neck, and the chest-to-neck distance a collar is measured in. */
export interface ConformNeck {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly ux: number;
  readonly uy: number;
  readonly uz: number;
  readonly bx: number;
  readonly by: number;
  readonly bz: number;
  readonly unit: number;
}

/**
 * The neck of a rig whose chest and neck joints, and a left and right joint (the
 * upper arms), rest at these places (xyz, bind space). "Behind" is the rig's own: across
 * the spine and the line from right to left. Null for a rig whose joints give no such
 * frame (two of them at one place, or all four in a line).
 */
export function conformNeck(
  chest: ArrayLike<number>,
  neck: ArrayLike<number>,
  left: ArrayLike<number>,
  right: ArrayLike<number>,
): ConformNeck | null {
  let ux = neck[0] - chest[0];
  let uy = neck[1] - chest[1];
  let uz = neck[2] - chest[2];
  const unit = Math.hypot(ux, uy, uz);
  if (!(unit > 1e-9) || !Number.isFinite(unit)) return null;
  ux /= unit;
  uy /= unit;
  uz /= unit;
  const lx = left[0] - right[0];
  const ly = left[1] - right[1];
  const lz = left[2] - right[2];
  // up across left is behind (left across up is the front: x left, y up, z front)
  let bx = uy * lz - uz * ly;
  let by = uz * lx - ux * lz;
  let bz = ux * ly - uy * lx;
  const across = Math.hypot(bx, by, bz);
  if (!(across > 1e-9) || !Number.isFinite(across)) return null;
  bx /= across;
  by /= across;
  bz /= across;
  return { x: neck[0], y: neck[1], z: neck[2], ux, uy, uz, bx, by, bz, unit };
}

/** What puts a bind-space point into a neck's frame, in place: [across, up, behind]. */
function neckFrame(neck: ConformNeck): (p: [number, number, number]) => void {
  // the third axis of the neck's frame: across the neck, from behind
  const sx = neck.uy * neck.bz - neck.uz * neck.by;
  const sy = neck.uz * neck.bx - neck.ux * neck.bz;
  const sz = neck.ux * neck.by - neck.uy * neck.bx;
  return (p) => {
    const dx = p[0] - neck.x;
    const dy = p[1] - neck.y;
    const dz = p[2] - neck.z;
    p[0] = dx * sx + dy * sy + dz * sz;
    p[1] = dx * neck.ux + dy * neck.uy + dz * neck.uz;
    p[2] = dx * neck.bx + dy * neck.by + dz * neck.bz;
  };
}

/**
 * The sectors of the back of the neck a triangle mesh stands in, as bits (bit 1 straight
 * behind, bits 0 and 2 the sector either side of it): every triangle near the neck is
 * sampled across its face, and a sample counts where it is close to the neck's axis, at
 * collar height, and behind the neck. `positions`, `index` and `matrix` are read as
 * addArmorCells reads them. OR the pieces of a set together: WOC_CONFORM_COLLAR_ALL is a
 * collar.
 */
export function conformCollarSectors(
  neck: ConformNeck,
  positions: ArrayLike<number>,
  index: ArrayLike<number> | null,
  matrix: ArrayLike<number> | null = null,
): number {
  const corners = index ? index.length : positions.length / 3;
  const near = WOC_CONFORM_COLLAR_NEAR * neck.unit;
  const low = WOC_CONFORM_COLLAR_LOW * neck.unit;
  const high = WOC_CONFORM_COLLAR_HIGH * neck.unit;
  // a sample every eighth of a sector's width at the collar's nearest
  const step = neck.unit * 0.02;
  const frame = neckFrame(neck);
  const a: [number, number, number] = [0, 0, 0];
  const b: [number, number, number] = [0, 0, 0];
  const c: [number, number, number] = [0, 0, 0];
  let bits = 0;
  for (let t = 0; t + 2 < corners && bits !== WOC_CONFORM_COLLAR_ALL; t += 3) {
    const ia = (index ? index[t] : t) * 3;
    const ib = (index ? index[t + 1] : t + 1) * 3;
    const ic = (index ? index[t + 2] : t + 2) * 3;
    transformed(matrix, positions[ia], positions[ia + 1], positions[ia + 2], a);
    transformed(matrix, positions[ib], positions[ib + 1], positions[ib + 2], b);
    transformed(matrix, positions[ic], positions[ic + 1], positions[ic + 2], c);
    frame(a);
    frame(b);
    frame(c);
    // wholly off the collar's box: below or above its heights, in front of the neck, or
    // too far to either side or behind
    if (
      Math.max(a[1], b[1], c[1]) < low ||
      Math.min(a[1], b[1], c[1]) > high ||
      Math.max(a[2], b[2], c[2]) <= 0 ||
      Math.min(a[2], b[2], c[2]) > near ||
      Math.min(a[0], b[0], c[0]) > near ||
      Math.max(a[0], b[0], c[0]) < -near
    ) {
      continue;
    }
    const longest = Math.max(
      Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]),
      Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]),
      Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]),
    );
    // (capped: a panel many times the size of a collar is sampled coarser, never longer)
    const n = Math.min(COLLAR_MOST_STEPS, Math.max(1, Math.ceil(longest / step)));
    for (let i = 0; i <= n; i++) {
      for (let j = 0; j <= n - i; j++) {
        const u = i / n;
        const v = j / n;
        const up = a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v;
        if (up < low || up > high) continue;
        const across = a[0] + (b[0] - a[0]) * u + (c[0] - a[0]) * v;
        const behind = a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * v;
        if (behind <= 0 || across * across + behind * behind > near * near) continue;
        // the angle off straight behind, toward the side `across` points to
        const angle = Math.atan2(across, behind);
        const sector = Math.floor(angle / (2 * WOC_CONFORM_COLLAR_SECTOR) + 1.5);
        if (sector >= 0 && sector <= 2) bits |= 1 << sector;
      }
    }
  }
  return bits;
}

// ---- a robe -----------------------------------------------------------------------------
// A robe is the one kind of piece cut ON the shared body: a breastplate stands a finger off
// it, a jerkin a little, a robe not at all, and in its creases it dips inside. A robe is
// also skinned apart from the body under it, so the idle pose alone moves one through the
// other by most of a centimetre: a body tucked the plain margin shows through the cloth in
// patches (the lower back, a shoulder blade, the chest). So a body ships a third shape, what
// more it moves under a robe (WOC_CONFORM_ROBE_TARGET, a difference from its neck tucked
// too), and only a set with a robe takes it: under a jerkin with an open side the same
// depth would pinch the bare skin beside the leather.
//
// A robe is read off the set's geometry, like a collar: the collar is made by pieces that
// also hang down the BACK. A hood or a helm's neck guard makes a collar and stops at the
// shoulders; a breastplate or a jerkin hangs down the back and makes no collar; a robe does
// both, in one garment.

/** The name of the morph target a race body carries its further tuck under a robe as. */
export const WOC_CONFORM_ROBE_TARGET = 'conform_robe';
/** Down the back: armor behind the spine between these heights (the chest joint itself is
 *  one below the neck joint), no farther to either side of the spine than SIDE and no
 *  farther behind it than FAR, all in chest-to-neck distances. Every shipped chest back
 *  stands between 0.01 and 0.55 behind the spine there, and no other shipped piece comes
 *  into the box at all (tests/woc_race_conform_shipped.test.ts reads them). */
export const WOC_CONFORM_BACK_LOW = -1.25;
export const WOC_CONFORM_BACK_HIGH = -0.75;
export const WOC_CONFORM_BACK_SIDE = 0.5;
export const WOC_CONFORM_BACK_FAR = 1.5;
/** The bit a piece that hangs down the back carries beside its collar sectors
 *  (conformBack), and every bit of a piece that is a robe by itself. */
export const WOC_CONFORM_BACK = 0b1000;
export const WOC_CONFORM_ROBE = WOC_CONFORM_COLLAR_ALL | WOC_CONFORM_BACK;

/** The most steps one triangle is sampled in when it is asked whether it hangs down the
 *  back (a back panel's own triangles take two or three). */
const BACK_MOST_STEPS = 32;

/**
 * Whether a triangle mesh hangs down the back: some triangle of it stands behind the spine
 * at chest height (the WOC_CONFORM_BACK box, in the neck's frame). Every triangle near the
 * box is sampled across its face, like a collar's. `positions`, `index` and `matrix` are
 * read as addArmorCells reads them.
 */
export function conformBack(
  neck: ConformNeck,
  positions: ArrayLike<number>,
  index: ArrayLike<number> | null,
  matrix: ArrayLike<number> | null = null,
): boolean {
  const corners = index ? index.length : positions.length / 3;
  const low = WOC_CONFORM_BACK_LOW * neck.unit;
  const high = WOC_CONFORM_BACK_HIGH * neck.unit;
  const side = WOC_CONFORM_BACK_SIDE * neck.unit;
  const far = WOC_CONFORM_BACK_FAR * neck.unit;
  // a sample every tenth of a chest-to-neck distance: the box is five of them by ten
  const step = neck.unit * 0.1;
  const frame = neckFrame(neck);
  const a: [number, number, number] = [0, 0, 0];
  const b: [number, number, number] = [0, 0, 0];
  const c: [number, number, number] = [0, 0, 0];
  for (let t = 0; t + 2 < corners; t += 3) {
    const ia = (index ? index[t] : t) * 3;
    const ib = (index ? index[t + 1] : t + 1) * 3;
    const ic = (index ? index[t + 2] : t + 2) * 3;
    transformed(matrix, positions[ia], positions[ia + 1], positions[ia + 2], a);
    transformed(matrix, positions[ib], positions[ib + 1], positions[ib + 2], b);
    transformed(matrix, positions[ic], positions[ic + 1], positions[ic + 2], c);
    frame(a);
    frame(b);
    frame(c);
    // wholly off the box: above or below it, in front of the spine or far behind it, or
    // out to one side
    if (
      Math.max(a[1], b[1], c[1]) < low ||
      Math.min(a[1], b[1], c[1]) > high ||
      Math.max(a[2], b[2], c[2]) <= 0 ||
      Math.min(a[2], b[2], c[2]) > far ||
      Math.min(a[0], b[0], c[0]) > side ||
      Math.max(a[0], b[0], c[0]) < -side
    ) {
      continue;
    }
    const longest = Math.max(
      Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]),
      Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]),
      Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]),
    );
    const n = Math.min(BACK_MOST_STEPS, Math.max(1, Math.ceil(longest / step)));
    for (let i = 0; i <= n; i++) {
      for (let j = 0; j <= n - i; j++) {
        const u = i / n;
        const v = j / n;
        const up = a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v;
        if (up < low || up > high) continue;
        const behind = a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * v;
        if (behind <= 0 || behind > far) continue;
        if (Math.abs(a[0] + (b[0] - a[0]) * u + (c[0] - a[0]) * v) <= side) return true;
      }
    }
  }
  return false;
}

/**
 * What a kit of pieces makes of the neck and the back, from each piece's own bits (its
 * collar sectors, and WOC_CONFORM_BACK when it hangs down the back): a COLLAR when the
 * pieces together fill every sector behind the neck, and a ROBE when the pieces that hang
 * down the back fill them by themselves. A robe is always a collar.
 */
export function conformKitFit(pieces: Iterable<number>): { collar: boolean; robe: boolean } {
  let all = 0;
  let backed = 0;
  for (const bits of pieces) {
    all |= bits;
    if (bits & WOC_CONFORM_BACK) backed |= bits;
  }
  return {
    collar: (all & WOC_CONFORM_COLLAR_ALL) === WOC_CONFORM_COLLAR_ALL,
    robe: (backed & WOC_CONFORM_COLLAR_ALL) === WOC_CONFORM_COLLAR_ALL,
  };
}

/**
 * How far each vertex of a body goes to its tucked shape under an armor field: the field at
 * the vertex's own place or at its tucked place, whichever is larger (armor that sits on
 * the shared body's surface is near the tucked place; armor the body would poke through is
 * near its own), eased so a vertex well inside a covered area goes all the way and one at
 * the field's rim barely moves. A vertex whose tucked place is its own gets 0. `base` and
 * `delta` are xyz per vertex. Returns whether any vertex moves.
 */
export function conformWeights(
  base: ArrayLike<number>,
  delta: ArrayLike<number>,
  field: ConformGrid,
  out: Float32Array,
  cell = WOC_CONFORM_CELL,
): boolean {
  let any = false;
  for (let i = 0, v = 0; i + 2 < base.length; i += 3, v++) {
    const dx = delta[i];
    const dy = delta[i + 1];
    const dz = delta[i + 2];
    if (dx * dx + dy * dy + dz * dz < 1e-10) {
      out[v] = 0;
      continue;
    }
    const here = sampleConformField(field, base[i], base[i + 1], base[i + 2], cell);
    const tucked = sampleConformField(
      field,
      base[i] + dx,
      base[i + 1] + dy,
      base[i + 2] + dz,
      cell,
    );
    const w = smoothstep(0.15, 0.6, Math.max(here, tucked));
    out[v] = w;
    if (w > 0) any = true;
  }
  return any;
}

/** A body's positions at a set of weights: each vertex `weight` of the way to its tucked
 *  place. `out` may be `base` itself. */
export function conformPositions(
  base: ArrayLike<number>,
  delta: ArrayLike<number>,
  weights: ArrayLike<number>,
  out: Float32Array,
): void {
  for (let i = 0, v = 0; i + 2 < base.length; i += 3, v++) {
    const w = weights[v];
    out[i] = base[i] + delta[i] * w;
    out[i + 1] = base[i + 1] + delta[i + 1] * w;
    out[i + 2] = base[i + 2] + delta[i + 2] * w;
  }
}
