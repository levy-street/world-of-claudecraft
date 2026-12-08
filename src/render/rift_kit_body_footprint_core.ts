// Pure part of the rift kit's body footprint (rift_kit_body_footprint.ts):
// where a body's DRAWN mass stands on the floor, versus its entity point.
//
// Playtest: Tholaris's robed model (and his copies) is drawn 2 to 3 yd behind
// his entity point at his rift scale, so his rune circle and the copies' foot
// sigils, placed on the entity point, sat on empty floor in front of him.
// The footprint is measured once per model from its posed vertices (the
// centre of their x/z bounds, in the entity group's own space), then carried
// through the group every frame, so it turns and scales with the body.
// Three-free so a Vitest pins it.

export interface RiftKitFootprint {
  x: number;
  z: number;
}

/** Vertices sampled when measuring one model (a stride over the rest). */
export const RIFT_KIT_FOOTPRINT_SAMPLES = 1500;

/** Running x/z bounds of sampled vertices. */
export interface RiftKitFootprintBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  count: number;
}

export function riftKitFootprintBoundsReset(b: RiftKitFootprintBounds): RiftKitFootprintBounds {
  b.minX = Number.POSITIVE_INFINITY;
  b.maxX = Number.NEGATIVE_INFINITY;
  b.minZ = Number.POSITIVE_INFINITY;
  b.maxZ = Number.NEGATIVE_INFINITY;
  b.count = 0;
  return b;
}

export function riftKitFootprintBoundsAdd(b: RiftKitFootprintBounds, x: number, z: number): void {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return;
  if (x < b.minX) b.minX = x;
  if (x > b.maxX) b.maxX = x;
  if (z < b.minZ) b.minZ = z;
  if (z > b.maxZ) b.maxZ = z;
  b.count++;
}

/** The centre of the bounds (null with no sample). */
export function riftKitFootprintCentreInto(
  out: RiftKitFootprint,
  b: RiftKitFootprintBounds,
): RiftKitFootprint | null {
  if (b.count === 0) return null;
  out.x = (b.minX + b.maxX) / 2;
  out.z = (b.minZ + b.maxZ) / 2;
  return out;
}

/** The stride that samples at most RIFT_KIT_FOOTPRINT_SAMPLES of `count`. */
export function riftKitFootprintStride(count: number): number {
  return Math.max(1, Math.ceil(count / RIFT_KIT_FOOTPRINT_SAMPLES));
}

/** Move (`ax`, `az`), the entity point, to the drawn footprint (`bx`, `bz`),
 *  never further than `maxShift` yards (a stray measurement must not throw a
 *  telegraph across the room). */
export function riftKitFootprintShiftInto(
  out: RiftKitFootprint,
  ax: number,
  az: number,
  bx: number,
  bz: number,
  maxShift: number,
): RiftKitFootprint {
  let dx = bx - ax;
  let dz = bz - az;
  const d = Math.hypot(dx, dz);
  if (!Number.isFinite(d)) {
    dx = 0;
    dz = 0;
  } else if (d > maxShift && d > 0) {
    dx *= maxShift / d;
    dz *= maxShift / d;
  }
  out.x = ax + dx;
  out.z = az + dz;
  return out;
}
