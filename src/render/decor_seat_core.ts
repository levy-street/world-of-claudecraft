// How a hand-placed prop (a ZonePropsDef.decorProps row) meets the ground under it.
//
// A row names a spot and a yaw, and the props pass stands the model upright on the ground
// at its MIDDLE. On a level yard that is all it takes. On a bank it buried one side of
// the model and hung the other in the air: the beached rowboats stood half under the
// hillside, a crate sat inside a cliff face, a tent's canvas went two yards into the turf
// on one side and floated four yards over it on the other. A row cannot carry a lean of
// its own (the zone tables are hashed by the live-world patch, sim/world_touchup.ts, so a
// field added to one makes the saved world refuse to load), so the pose is worked out
// here, from the same ground the sim stands on, and nothing in the row changes.
//
// Three kinds of dressing (everything else stays plumb, as authored):
//   lying     a boat, a hay bale, lumber: lies along the ground
//   standing  a crate, a barrel, a rack: leans part of the way, never topples
//   canvas    a tent: leans with the ground, gently, and sinks onto its downhill side
// The zone camps' own tents, crates and fires (props.ts) pose by the same rule.
// One more thing can happen to dressing that no one collides with: a footprint that hangs
// on a near-vertical face is moved to the nearest spot it can stand on.
//
// Pure (no Three, no world reads): a height sampler goes in and a pose comes out, so
// Vitest drives it directly (tests/decor_seat_core.test.ts).

export interface DecorSeat {
  /** Where the model stands, which is the row's own spot unless it hung on a cliff. */
  x: number;
  z: number;
  /** Ground height the model's base is set at, before the caller's own sink. */
  y: number;
  /** The lean under the yaw, radians, in three's YXZ order. */
  pitch: number;
  roll: number;
}

export interface DecorSeatSpec {
  /** How much of the slope the piece takes up (0 plumb, 1 all of it). */
  follow: number;
  /** Steepest lean, radians. */
  maxTilt: number;
  /** Share of the leftover downhill gap the piece is let down by, 0 to 1. */
  settle: number;
}

/** A piece with no row here keeps the pose it always had. */
export const DECOR_SEAT: Readonly<Record<string, DecorSeatSpec>> = Object.freeze({
  rowboat: { follow: 1, maxTilt: 0.72, settle: 0.5 },
  hexBoat: { follow: 1, maxTilt: 0.72, settle: 0.5 },
  hexBoatrack: { follow: 1, maxTilt: 0.5, settle: 0.5 },
  hexSack: { follow: 1, maxTilt: 0.6, settle: 0.5 },
  hexHaybale: { follow: 1, maxTilt: 0.6, settle: 0.5 },
  hexLumber: { follow: 1, maxTilt: 0.6, settle: 0.5 },
  hexTrough: { follow: 1, maxTilt: 0.5, settle: 0.5 },
  hexWheelbarrow: { follow: 1, maxTilt: 0.45, settle: 0.5 },
  hexAnchor: { follow: 1, maxTilt: 0.45, settle: 0.5 },
  hexCannonballs: { follow: 0.8, maxTilt: 0.4, settle: 0.5 },
  hexCrateBig: { follow: 0.8, maxTilt: 0.4, settle: 0.7 },
  hexCrateOpen: { follow: 0.8, maxTilt: 0.4, settle: 0.7 },
  hexBarrel: { follow: 0.7, maxTilt: 0.34, settle: 0.7 },
  hexTarget: { follow: 0.6, maxTilt: 0.34, settle: 0.7 },
  hexWeaponRack: { follow: 0.6, maxTilt: 0.34, settle: 0.7 },
  hexrTent: { follow: 1, maxTilt: 0.3, settle: 0.6 },
  flowerBedRound: { follow: 1, maxTilt: 0.25, settle: 0.6 },
  flowerBedSquareA: { follow: 1, maxTilt: 0.25, settle: 0.6 },
  flowerBedSquareB: { follow: 1, maxTilt: 0.25, settle: 0.6 },
});

/** The camps' own furniture, which the zone tables list outside decorProps. */
export const CAMP_SEAT = Object.freeze({
  tent: { follow: 1, maxTilt: 0.3, settle: 0.6 },
  crate: { follow: 0.8, maxTilt: 0.4, settle: 0.6 },
  fire: { follow: 1, maxTilt: 0.4, settle: 0.4 },
} satisfies Record<string, DecorSeatSpec>);

/** A footprint's rise over run past which dressing nobody collides with is moved to a gentler spot. */
export const DECOR_CLIFF_SLOPE = 0.6;
/** The same for a piece with a collider: only a cliff face, which nobody walks, so a collider
 *  left behind on it bars nothing. */
export const SOLID_CLIFF_SLOPE = 1;
/** How far from its row a piece is looked for a place to stand, and how far up or down. */
const CLIFF_REACH = 8;
const CLIFF_STEP = 5.5;
/** The most a piece is let down onto its low side, yards. */
const SETTLE_MAX = 0.5;

interface Plane {
  /** Rise per yard along the model's own right (u) and front (v) axes. */
  du: number;
  dv: number;
  /** The plane's height at the footprint's middle. */
  centre: number;
  /** The most the ground stands over (+) and under (-) a plane leaned to the given slopes. */
  residual: (du: number, dv: number) => { lo: number; hi: number };
}

/** The ground under a rectangular footprint, as a plane through it. */
function groundPlane(
  x: number,
  z: number,
  rot: number,
  halfWidth: number,
  halfDepth: number,
  heightAt: (x: number, z: number) => number,
): Plane {
  const ax = Math.cos(rot);
  const az = -Math.sin(rot);
  const fx = Math.sin(rot);
  const fz = Math.cos(rot);
  const pts: { u: number; v: number; h: number }[] = [];
  for (let i = -2; i <= 2; i++) {
    for (let j = -2; j <= 2; j++) {
      const u = (i / 2) * halfWidth;
      const v = (j / 2) * halfDepth;
      pts.push({ u, v, h: heightAt(x + ax * u + fx * v, z + az * u + fz * v) });
    }
  }
  // the grid is symmetric about the middle, so each slope stands alone
  let su = 0;
  let sv = 0;
  let uh = 0;
  let vh = 0;
  let sum = 0;
  for (const p of pts) {
    su += p.u * p.u;
    sv += p.v * p.v;
    uh += p.u * p.h;
    vh += p.v * p.h;
    sum += p.h;
  }
  const centre = sum / pts.length;
  return {
    du: su > 1e-6 ? uh / su : 0,
    dv: sv > 1e-6 ? vh / sv : 0,
    centre,
    residual: (du, dv) => {
      let lo = 0;
      let hi = 0;
      for (const p of pts) {
        const d = p.h - (centre + p.u * du + p.v * dv);
        if (d < lo) lo = d;
        if (d > hi) hi = d;
      }
      return { lo, hi };
    },
  };
}

/** The nearest spot round a footprint whose ground is not a cliff, or null when there is none. */
function nearestLedge(
  x: number,
  z: number,
  rot: number,
  halfWidth: number,
  halfDepth: number,
  heightAt: (x: number, z: number) => number,
  dryY: number,
): { x: number; z: number } | null {
  const from = heightAt(x, z);
  for (let d = 0.5; d <= CLIFF_REACH; d += 0.5) {
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const px = x + Math.cos(a) * d;
      const pz = z + Math.sin(a) * d;
      const ground = groundPlane(px, pz, rot, halfWidth, halfDepth, heightAt);
      if (Math.hypot(ground.du, ground.dv) > 0.45) continue;
      // the same shelf: a spot far above or below belongs to other ground, and dressing that
      // stood dry stays dry
      if (Math.abs(ground.centre - from) > CLIFF_STEP) continue;
      if (from > dryY && ground.centre < dryY + 0.3) continue;
      const { lo, hi } = ground.residual(ground.du, ground.dv);
      if (hi - lo > 0.5) continue;
      return { x: px, z: pz };
    }
  }
  return null;
}

/**
 * The pose of one piece under `spec` (see decorSeat for the arguments). Level ground gives
 * the authored pose back.
 */
export function poseOnGround(
  spec: DecorSeatSpec,
  row: { x: number; z: number; rot?: number },
  halfWidth: number,
  halfDepth: number,
  solid: boolean,
  heightAt: (x: number, z: number) => number,
  dryY = Number.NEGATIVE_INFINITY,
): DecorSeat {
  const rot = row.rot ?? 0;
  let x = row.x;
  let z = row.z;
  let plane = groundPlane(x, z, rot, halfWidth, halfDepth, heightAt);
  if (Math.hypot(plane.du, plane.dv) > (solid ? SOLID_CLIFF_SLOPE : DECOR_CLIFF_SLOPE)) {
    const spot = nearestLedge(x, z, rot, halfWidth, halfDepth, heightAt, dryY);
    if (spot) {
      x = spot.x;
      z = spot.z;
      plane = groundPlane(x, z, rot, halfWidth, halfDepth, heightAt);
    }
  }
  let du = plane.du * spec.follow;
  let dv = plane.dv * spec.follow;
  const steep = Math.hypot(du, dv);
  const most = Math.tan(spec.maxTilt);
  if (steep > most) {
    du *= most / steep;
    dv *= most / steep;
  }
  const { lo } = plane.residual(du, dv);
  // Rx(pitch) Rz(roll) tilts the up vector to the leaned plane's normal
  const n = Math.hypot(du, dv, 1);
  return {
    x,
    z,
    y: plane.centre + Math.max(lo * spec.settle, -SETTLE_MAX),
    pitch: Math.atan2(-dv, 1),
    roll: Math.asin(du / n),
  };
}

/**
 * The pose a decor row stands in, or null when the piece keeps the one it was authored with
 * (a key with no spec, or a row that floats or already leans by its own numbers).
 * `halfWidth` and `halfDepth` are the model's drawn half size along its own right and
 * front axes; `solid` says whether the sim collides with it (then it only moves off a cliff
 * face). `dryY` is
 * the waterline: dressing moved off a cliff stays above it.
 */
export function decorSeat(
  key: string,
  row: { x: number; z: number; rot?: number; float?: number; pitch?: number; roll?: number },
  halfWidth: number,
  halfDepth: number,
  solid: boolean,
  heightAt: (x: number, z: number) => number,
  dryY = Number.NEGATIVE_INFINITY,
): DecorSeat | null {
  const spec = DECOR_SEAT[key];
  if (!spec || row.float !== undefined || row.pitch || row.roll) return null;
  return poseOnGround(spec, row, halfWidth, halfDepth, solid, heightAt, dryY);
}

// ---- footings -------------------------------------------------------------
// A building cannot lean. Where its ground falls away it stands on a footing: masonry from
// under its floor down to the lowest ground beneath it, so a wall that runs out over a bank
// is seen to be built up from it instead of floating.

/** Decor that stands on a stone footing when its ground falls away, and what it is built in:
 *  `pale` for the castles' ashlar, `dark` for the towns' rubble. `round` is a drum, not a box. */
export const FOOTED_DECOR: Readonly<
  Record<string, { stone: 'pale' | 'dark'; round?: boolean; inset: number }>
> = Object.freeze({
  hexWall: { stone: 'pale', inset: 0.12 },
  hexTower: { stone: 'pale', round: true, inset: 0.3 },
  hexTowerCatapult: { stone: 'pale', round: true, inset: 0.3 },
  hexWatchtower: { stone: 'dark', inset: 0.4 },
  hexBarracks: { stone: 'pale', inset: 0.2 },
  hexbHomeA: { stone: 'dark', inset: 0.25 },
  hexbHomeB: { stone: 'dark', inset: 0.25 },
  hexbWorkshop: { stone: 'dark', inset: 0.25 },
  hexbStables: { stone: 'dark', inset: 0.3 },
  hexWindmill: { stone: 'dark', round: true, inset: 0.3 },
  hexbWindmill: { stone: 'dark', round: true, inset: 0.3 },
});

/** The least drop worth building a footing for, yards. */
export const FOOTING_MIN_DROP = 0.45;

export interface DecorFooting {
  /** World height of the footing's top and bottom. */
  top: number;
  bottom: number;
}

/**
 * The footing under a piece standing at `base` with the given half sizes, or null when the
 * ground holds it. The bottom reaches a little into the lowest ground under its outline.
 */
export function decorFooting(
  row: { x: number; z: number; rot?: number },
  halfWidth: number,
  halfDepth: number,
  base: number,
  heightAt: (x: number, z: number) => number,
): DecorFooting | null {
  const rot = row.rot ?? 0;
  const ax = Math.cos(rot);
  const az = -Math.sin(rot);
  const fx = Math.sin(rot);
  const fz = Math.cos(rot);
  let low = Number.POSITIVE_INFINITY;
  for (let i = -2; i <= 2; i++) {
    for (let j = -2; j <= 2; j++) {
      // a little past the outline: the masonry's foot batters outward
      const u = (i / 2) * halfWidth * 1.2;
      const v = (j / 2) * halfDepth * 1.2;
      low = Math.min(low, heightAt(row.x + ax * u + fx * v, row.z + az * u + fz * v));
    }
  }
  if (base - low < FOOTING_MIN_DROP) return null;
  return { top: base + 0.3, bottom: low - 0.9 };
}
