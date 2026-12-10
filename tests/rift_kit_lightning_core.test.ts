import { describe, expect, it } from 'vitest';
import {
  RIFT_KIT_ARC_POINTS,
  RIFT_KIT_BRANCH_POINTS,
  type RiftKitBranchPlan,
  riftKitArcHash,
  riftKitArcInto,
  riftKitBranchInto,
} from '../src/render/rift_kit_lightning_core';

const arc = (seed: number, bucket: number, throwYd: number): Float32Array =>
  riftKitArcInto(
    new Float32Array(RIFT_KIT_ARC_POINTS * 3),
    RIFT_KIT_ARC_POINTS,
    0,
    1,
    0,
    10,
    1,
    0,
    seed,
    bucket,
    throwYd,
  );

/** Largest sideways (z) throw of an arc laid along x. */
function sideways(p: Float32Array): number {
  let m = 0;
  for (let i = 0; i < p.length / 3; i++) m = Math.max(m, Math.abs(p[i * 3 + 2]));
  return m;
}

describe('rift kit lightning core', () => {
  it('the hash is stable and stays in [-1, 1)', () => {
    for (let n = 0; n < 200; n++) {
      const h = riftKitArcHash(n * 0.37);
      expect(h).toBe(riftKitArcHash(n * 0.37));
      expect(h).toBeGreaterThanOrEqual(-1);
      expect(h).toBeLessThan(1);
    }
  });

  it('an arc keeps exact endpoints, kinks between them, and stays inside its throw', () => {
    const p = arc(3, 7, 1.2);
    expect(p[0]).toBe(0);
    expect(p[1]).toBe(1);
    const last = (RIFT_KIT_ARC_POINTS - 1) * 3;
    expect(p[last]).toBe(10);
    expect(p[last + 1]).toBe(1);
    expect(sideways(p)).toBeGreaterThan(0.1);
    // A geometric series of halving throws never exceeds twice the first.
    expect(sideways(p)).toBeLessThan(2 * 1.2 + 1e-6);
    for (const v of p) expect(Number.isFinite(v)).toBe(true);
  });

  it('a new bucket re-routes the path; the same bucket repeats it exactly', () => {
    const a = arc(3, 7, 1);
    const same = arc(3, 7, 1);
    const next = arc(3, 8, 1);
    expect([...same]).toEqual([...a]);
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff = Math.max(diff, Math.abs(a[i] - next[i]));
    expect(diff).toBeGreaterThan(0.05);
  });

  it('zero throw is a straight line (a taut link)', () => {
    expect(sideways(arc(5, 2, 0))).toBe(0);
  });

  it('a branch leaves from an interior point and ends about `reach` away', () => {
    const p = arc(9, 4, 1);
    const plan: RiftKitBranchPlan = { from: 0, tx: 0, ty: 0, tz: 0 };
    for (let s = 0; s < 40; s++) {
      riftKitBranchInto(plan, p, RIFT_KIT_ARC_POINTS, s, 4, 2);
      expect(plan.from).toBeGreaterThanOrEqual(1);
      expect(plan.from).toBeLessThanOrEqual(RIFT_KIT_ARC_POINTS - 3);
      const o = plan.from * 3;
      const d = Math.hypot(plan.tx - p[o], plan.ty - p[o + 1], plan.tz - p[o + 2]);
      expect(d).toBeGreaterThan(0.5);
      expect(d).toBeLessThan(4);
    }
    expect(RIFT_KIT_BRANCH_POINTS).toBe(9);
  });
});
