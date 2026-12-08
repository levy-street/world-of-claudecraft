// How far a point stands outside a closed-ish triangle surface (negative: inside), for tests
// that hold one shipped mesh to another (a race body's tucked shape against the shared body,
// tests/woc_race_files.test.ts). The nearest point of the surface is found exactly (the
// closest point of the nearest triangle, through a uniform grid), and the side is read off
// that triangle's own facing. Plain arrays in, no three.js.
type Vec = readonly number[];

const sub = (a: Vec, b: Vec): number[] => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): number[] => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const along = (a: Vec, d: Vec, t: number): number[] => [
  a[0] + d[0] * t,
  a[1] + d[1] * t,
  a[2] + d[2] * t,
];

interface Tri {
  a: Vec;
  b: Vec;
  c: Vec;
  n: number[];
}

/** The closest point of a triangle to `p` (Ericson, Real-Time Collision Detection 5.1.5). */
function closestOnTriangle(p: Vec, t: Tri): Vec {
  const ab = sub(t.b, t.a);
  const ac = sub(t.c, t.a);
  const ap = sub(p, t.a);
  const d1 = dot(ab, ap);
  const d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return t.a;
  const bp = sub(p, t.b);
  const d3 = dot(ab, bp);
  const d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return t.b;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return along(t.a, ab, d1 / (d1 - d3));
  const cp = sub(p, t.c);
  const d5 = dot(ab, cp);
  const d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return t.c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return along(t.a, ac, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    return along(t.b, sub(t.c, t.b), (d4 - d3) / (d4 - d3 + (d5 - d6)));
  }
  const denom = 1 / (va + vb + vc);
  const v = vb * denom;
  const w = vc * denom;
  return [
    t.a[0] + ab[0] * v + ac[0] * w,
    t.a[1] + ab[1] * v + ac[1] * w,
    t.a[2] + ab[2] * v + ac[2] * w,
  ];
}

/**
 * A function answering how far a point stands outside the surface (`positions` are xyz
 * triples, `triangles` index triples wound facing out): positive outside, negative inside,
 * 0 on it. `cell` is the grid's cell; a point further than eight cells from the surface
 * reads as that far outside.
 */
export function signedDistanceTo(
  positions: readonly Vec[],
  triangles: readonly Vec[],
  cell = 0.03,
): (p: Vec) => number {
  const tris: Tri[] = [];
  for (const [ia, ib, ic] of triangles) {
    const a = positions[ia];
    const b = positions[ib];
    const c = positions[ic];
    const n = cross(sub(b, a), sub(c, a));
    const length = Math.hypot(n[0], n[1], n[2]);
    if (length < 1e-14) continue;
    tris.push({ a, b, c, n: [n[0] / length, n[1] / length, n[2] / length] });
  }
  const grid = new Map<string, number[]>();
  tris.forEach((t, i) => {
    const lo = [0, 1, 2].map((k) => Math.floor(Math.min(t.a[k], t.b[k], t.c[k]) / cell));
    const hi = [0, 1, 2].map((k) => Math.floor(Math.max(t.a[k], t.b[k], t.c[k]) / cell));
    for (let x = lo[0]; x <= hi[0]; x++) {
      for (let y = lo[1]; y <= hi[1]; y++) {
        for (let z = lo[2]; z <= hi[2]; z++) {
          const key = `${x},${y},${z}`;
          const list = grid.get(key);
          if (list) list.push(i);
          else grid.set(key, [i]);
        }
      }
    }
  });
  const REACH = 8;
  return (p) => {
    const c = [0, 1, 2].map((k) => Math.floor(p[k] / cell));
    let best = Number.POSITIVE_INFINITY;
    let side = 1;
    for (let reach = 1; reach <= REACH; reach++) {
      for (let x = c[0] - reach; x <= c[0] + reach; x++) {
        for (let y = c[1] - reach; y <= c[1] + reach; y++) {
          for (let z = c[2] - reach; z <= c[2] + reach; z++) {
            // only the new shell of cells
            const ring = Math.max(Math.abs(x - c[0]), Math.abs(y - c[1]), Math.abs(z - c[2]));
            if (reach > 1 && ring < reach) continue;
            const list = grid.get(`${x},${y},${z}`);
            if (!list) continue;
            for (const i of list) {
              const t = tris[i];
              const d = sub(p, closestOnTriangle(p, t));
              const squared = dot(d, d);
              if (squared < best) {
                best = squared;
                side = dot(d, t.n) >= 0 ? 1 : -1;
              }
            }
          }
        }
      }
      // anything nearer would lie inside the rings already searched
      if (Math.sqrt(best) <= (reach - 1) * cell) break;
    }
    return Number.isFinite(best) ? side * Math.sqrt(best) : REACH * cell;
  };
}
