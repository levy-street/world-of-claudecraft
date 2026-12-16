import { describe, expect, it } from 'vitest';
import {
  RIFT_VOID_SHARD_DROP_HEIGHT,
  RIFT_VOID_SHARD_REVEAL_SEC,
  type RiftVoidShardFall,
  riftVoidShardFallInto,
} from '../src/render/rift_boss_kit_fx_core';
import {
  RIFT_KIT_FAN_SEGMENTS,
  RIFT_KIT_SKELETON_ACCENT_MAX,
  RIFT_KIT_SPIDER_FLOATS,
  RIFT_KIT_TETHER_COLD,
  RIFT_KIT_TETHER_MIN_CORE,
  RIFT_KIT_TETHER_VIOLET,
  RIFT_KIT_TETHER_WHITE,
  RIFT_KIT_THREAD_FAR,
  RIFT_KIT_THREAD_MIN_CORE,
  RIFT_KIT_THREAD_NEAR,
  RIFT_KIT_THREAD_RECOIL_SEC,
  RIFT_KIT_WEB_TUFT_FLOATS,
  type RiftKitHeartPlan,
  type RiftKitHeatPlan,
  type RiftKitShadowPlan,
  type RiftKitTetherLook,
  type RiftKitThreadLook,
  riftKitArcPointInto,
  riftKitDivideSide,
  riftKitFanFloats,
  riftKitFanInto,
  riftKitFanRimFloats,
  riftKitFanRimInto,
  riftKitHeartPlanInto,
  riftKitHeatPlanInto,
  riftKitShadowPlanInto,
  riftKitSkeletonAccentInto,
  riftKitSpiderShadowInto,
  riftKitStrikeSweep,
  riftKitTetherColor,
  riftKitTetherLookInto,
  riftKitThreadLookInto,
  riftKitThreadNearness,
  riftKitThreadRecoilInto,
  riftKitWebTuftInto,
} from '../src/render/rift_kit_phase2_fx_core';

describe('rift kit phase 2 fx core: frost cone', () => {
  it('the fan spans exactly the arc, every rim vertex on the unit circle', () => {
    const arc = (70 * Math.PI) / 180;
    const out = riftKitFanInto(
      new Float32Array(riftKitFanFloats(RIFT_KIT_FAN_SEGMENTS)),
      arc,
      RIFT_KIT_FAN_SEGMENTS,
    );
    let minA = Infinity;
    let maxA = -Infinity;
    for (let i = 0; i < RIFT_KIT_FAN_SEGMENTS; i++) {
      const o = i * 9;
      expect([out[o], out[o + 1], out[o + 2]]).toEqual([0, 0, 0]);
      for (const v of [o + 3, o + 6]) {
        expect(Math.hypot(out[v], out[v + 2])).toBeCloseTo(1, 5);
        expect(out[v + 1]).toBe(0);
        const a = Math.atan2(out[v], out[v + 2]);
        minA = Math.min(minA, a);
        maxA = Math.max(maxA, a);
      }
    }
    expect(minA).toBeCloseTo(-arc / 2, 5);
    expect(maxA).toBeCloseTo(arc / 2, 5);
  });

  it('the rim band stays inside the unit sector and fills its buffer', () => {
    const arc = 1.2;
    const out = riftKitFanRimInto(
      new Float32Array(riftKitFanRimFloats(RIFT_KIT_FAN_SEGMENTS)).fill(Number.NaN),
      arc,
      RIFT_KIT_FAN_SEGMENTS,
      0.94,
      0.035,
    );
    for (let i = 0; i < out.length; i += 3) {
      expect(Number.isFinite(out[i])).toBe(true);
      expect(Math.hypot(out[i], out[i + 2])).toBeLessThanOrEqual(1.0001);
      expect(Math.abs(Math.atan2(out[i], out[i + 2]))).toBeLessThanOrEqual(arc / 2 + 1e-4);
    }
  });

  it('the telegraph sweep starts visible and reaches the rim as it lands', () => {
    expect(riftKitStrikeSweep(1.8, 1.8)).toBeCloseTo(0.06, 5);
    expect(riftKitStrikeSweep(0, 1.8)).toBeCloseTo(1, 5);
    expect(riftKitStrikeSweep(0.9, 1.8)).toBeGreaterThan(riftKitStrikeSweep(1.5, 1.8));
  });
});

describe('rift kit phase 2 fx core: Frozen Heart', () => {
  const plan = (): RiftKitHeartPlan => ({ urgency: 0, beatHz: 0, crystal: 0, ring: 0, beat: 0 });

  it('urgency climbs with the hold, the beat quickens and the clock ring closes in', () => {
    const calm = riftKitHeartPlanInto(plan(), 0, 8, 1, 0);
    const late = riftKitHeartPlanInto(plan(), 7.5, 8, 1, 0);
    expect(calm.urgency).toBe(0);
    expect(late.urgency).toBeGreaterThan(0.8);
    expect(late.beatHz).toBeGreaterThan(calm.beatHz);
    expect(late.ring).toBeLessThan(calm.ring);
    expect(late.ring).toBeGreaterThan(0.5);
  });

  it('the crystal swells with the chill power and the beat stays in 0..1', () => {
    expect(riftKitHeartPlanInto(plan(), 0, 8, 4, 0).crystal).toBeGreaterThan(
      riftKitHeartPlanInto(plan(), 0, 8, 1, 0).crystal,
    );
    for (let t = 0; t < 3; t += 0.037) {
      const b = riftKitHeartPlanInto(plan(), 4, 8, 1, t).beat;
      expect(b).toBeGreaterThanOrEqual(0);
      expect(b).toBeLessThanOrEqual(1);
    }
  });

  it('the pass arc starts and ends on the chests and lifts in the middle', () => {
    const p = { x: 0, y: 0, z: 0 };
    expect(riftKitArcPointInto(p, 0, 1, 2, 3, 9, 2, 3, 2)).toEqual({ x: 1, y: 2, z: 3 });
    expect(riftKitArcPointInto(p, 1, 1, 2, 3, 9, 2, 3, 2).x).toBe(9);
    expect(riftKitArcPointInto(p, 0.5, 1, 2, 3, 9, 2, 3, 2).y).toBeCloseTo(4, 5);
  });
});

describe('rift kit phase 2 fx core: Zhyra', () => {
  const shadow = (): RiftKitShadowPlan => ({ size: 0, dark: 0, rim: 0, flare: 0, sway: 0 });

  it('the shadow grows in while she climbs, holds while it stalks, flares on lock', () => {
    const early = riftKitShadowPlanInto(shadow(), 'climb', 1.4, 1.5, 3.5, 0, false);
    const late = riftKitShadowPlanInto(shadow(), 'climb', 0.1, 1.5, 3.5, 0, false);
    expect(late.size).toBeGreaterThan(early.size);
    const stalk = riftKitShadowPlanInto(shadow(), 'stalk', 3, 6, 3.5, 1, false);
    expect(stalk.flare).toBe(0);
    expect(stalk.rim).toBeGreaterThan(0.4);
    const lock = riftKitShadowPlanInto(shadow(), 'lock', 0.2, 1.2, 3.5, 1, false);
    expect(lock.rim).toBe(1);
    expect(lock.flare).toBeGreaterThan(0.4);
  });

  it('reduced motion stills the creep and the lock pulse', () => {
    expect(riftKitShadowPlanInto(shadow(), 'stalk', 3, 6, 3.5, 2.1, true).sway).toBe(0);
    const a = riftKitShadowPlanInto(shadow(), 'lock', 0.6, 1.2, 3.5, 0.1, true).flare;
    const b = riftKitShadowPlanInto(shadow(), 'lock', 0.6, 1.2, 3.5, 0.37, true).flare;
    expect(a).toBe(b);
  });

  it('the spider silhouette is finite, flat and within its unit span', () => {
    const out = riftKitSpiderShadowInto(new Float32Array(RIFT_KIT_SPIDER_FLOATS).fill(Number.NaN));
    for (let i = 0; i < out.length; i += 3) {
      expect(Number.isFinite(out[i])).toBe(true);
      expect(out[i + 1]).toBe(0);
      expect(Math.abs(out[i])).toBeLessThanOrEqual(1.1);
      expect(Math.abs(out[i + 2])).toBeLessThanOrEqual(1.1);
    }
  });

  it('a set thread never fades below the readable floor; weaving spins it out', () => {
    const look = (): RiftKitThreadLook => ({
      length: 0,
      core: 0,
      halo: 0,
      glint: 0,
      glintAt: 0,
      width: 0,
    });
    for (let t = 0; t < 6; t += 0.13) {
      for (let i = 0; i < 6; i++) {
        expect(
          riftKitThreadLookInto(look(), 'set', 5, 18, i, t, false).core,
        ).toBeGreaterThanOrEqual(RIFT_KIT_THREAD_MIN_CORE);
      }
    }
    const start = riftKitThreadLookInto(look(), 'weave', 1.2, 1.2, 0, 0, false);
    const done = riftKitThreadLookInto(look(), 'weave', 0, 1.2, 0, 0, false);
    expect(start.length).toBeLessThan(0.2);
    expect(done.length).toBeCloseTo(1, 5);
  });

  it('a thread is subtle at range and plain up close; its glint slides along it', () => {
    const look = (): RiftKitThreadLook => ({
      length: 0,
      core: 0,
      halo: 0,
      glint: 0,
      glintAt: 0,
      width: 0,
    });
    const far = riftKitThreadLookInto(look(), 'set', 5, 18, 0, 1.1, false, 0);
    const close = riftKitThreadLookInto(look(), 'set', 5, 18, 0, 1.1, false, 1);
    expect(close.core).toBeGreaterThan(far.core + 0.3);
    expect(close.halo).toBeGreaterThan(far.halo * 3);
    expect(close.glint).toBeGreaterThan(far.glint);
    expect(close.width).toBeGreaterThan(far.width);
    expect(far.halo).toBeLessThan(0.1);
    const a = riftKitThreadLookInto(look(), 'set', 5, 18, 0, 0.2, false).glintAt;
    const b = riftKitThreadLookInto(look(), 'set', 5, 18, 0, 0.9, false).glintAt;
    expect(b).not.toBeCloseTo(a, 3);
    for (const v of [a, b]) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it('nearness is 1 on the strand, 0 past the far range, measured to the segment', () => {
    expect(riftKitThreadNearness(5, 0, 0, 0, 10, 0)).toBe(1);
    expect(riftKitThreadNearness(5, RIFT_KIT_THREAD_NEAR, 0, 0, 10, 0)).toBe(1);
    expect(riftKitThreadNearness(5, RIFT_KIT_THREAD_FAR + 0.1, 0, 0, 10, 0)).toBe(0);
    // Past the end, distance is to the anchor, not the infinite line.
    expect(riftKitThreadNearness(20, 0, 0, 0, 10, 0)).toBe(0);
    const mid = riftKitThreadNearness(5, 3.5, 0, 0, 10, 0);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
  });

  it('a snapped strand whips back toward its anchors and is gone after the recoil', () => {
    const r = { reach: 0, curl: 0, alpha: 0 };
    riftKitThreadRecoilInto(r, 0);
    expect(r.reach).toBeCloseTo(0.5, 5);
    expect(r.alpha).toBe(1);
    const mid = riftKitThreadRecoilInto({ ...r }, RIFT_KIT_THREAD_RECOIL_SEC * 0.5);
    expect(mid.reach).toBeLessThan(0.5);
    expect(mid.alpha).toBeLessThan(1);
    expect(mid.curl).toBeGreaterThan(0);
    expect(riftKitThreadRecoilInto(r, RIFT_KIT_THREAD_RECOIL_SEC).alpha).toBe(0);
  });

  it('the web tuft stays inside its unit radius, flat on the floor', () => {
    const out = riftKitWebTuftInto(new Float32Array(RIFT_KIT_WEB_TUFT_FLOATS).fill(Number.NaN));
    for (let i = 0; i < out.length; i += 3) {
      expect(Number.isFinite(out[i])).toBe(true);
      expect(out[i + 1]).toBe(0);
      expect(Math.hypot(out[i], out[i + 2])).toBeLessThanOrEqual(1.05);
    }
  });
});

describe('rift kit phase 2 fx core: the skeleton accent never hides the body', () => {
  it('every soul-fire accent stays small (the swapped skeleton rig is the read)', () => {
    const a = { eye: 0, hand: 0, handAlpha: 0, ring: 0 };
    for (let t = 0; t < 8; t += 0.05) {
      for (const calm of [false, true]) {
        riftKitSkeletonAccentInto(a, t, 7, calm);
        expect(a.hand).toBeLessThanOrEqual(RIFT_KIT_SKELETON_ACCENT_MAX);
        expect(a.eye * 2.4).toBeLessThanOrEqual(RIFT_KIT_SKELETON_ACCENT_MAX);
        expect(a.hand).toBeGreaterThan(0.1);
        expect(a.ring).toBeGreaterThan(0.2);
        expect(a.ring).toBeLessThan(0.5);
      }
    }
  });
});

describe('rift kit phase 2 fx core: Ossenth and Mavrok', () => {
  it('a player is on the bones half, the living half, or neither', () => {
    expect(riftKitDivideSide(2, [2, 4], [3])).toBe('bones');
    expect(riftKitDivideSide(3, [2, 4], [3])).toBe('living');
    expect(riftKitDivideSide(9, [2, 4], [3])).toBeNull();
  });

  it('heat is invisible near zero, rises, and roars at max (the discharge read)', () => {
    const plan = (): RiftKitHeatPlan => ({
      frac: 0,
      burning: false,
      aura: 0,
      height: 0,
      embersPerSec: 0,
    });
    expect(riftKitHeatPlanInto(plan(), 2, 100, 0, false).aura).toBe(0);
    const mid = riftKitHeatPlanInto(plan(), 60, 100, 0, true);
    const max = riftKitHeatPlanInto(plan(), 100, 100, 0, true);
    expect(mid.burning).toBe(false);
    expect(mid.aura).toBeGreaterThan(0);
    expect(max.burning).toBe(true);
    expect(max.aura).toBeGreaterThan(mid.aura);
    expect(max.height).toBeGreaterThan(mid.height);
    expect(riftKitHeatPlanInto(plan(), 100, 0, 0, true).burning).toBe(false);
  });
});

describe('rift kit phase 1 fixes', () => {
  it('the void shard drops inside the camera frame, riding the meteor ease-in', () => {
    expect(RIFT_VOID_SHARD_DROP_HEIGHT).toBeGreaterThanOrEqual(14);
    expect(RIFT_VOID_SHARD_DROP_HEIGHT).toBeLessThanOrEqual(18);
    const f = (): RiftVoidShardFall => ({ falling: false, height: 0, t: 0 });
    const total = 2.2;
    // During the reveal lead it is still a warning only.
    expect(
      riftVoidShardFallInto(f(), total - RIFT_VOID_SHARD_REVEAL_SEC * 0.5, total).falling,
    ).toBe(false);
    const top = riftVoidShardFallInto(f(), total - RIFT_VOID_SHARD_REVEAL_SEC, total);
    expect(top.falling).toBe(true);
    expect(top.height).toBeCloseTo(RIFT_VOID_SHARD_DROP_HEIGHT + 1.12, 3);
    const mid = riftVoidShardFallInto(f(), (total - RIFT_VOID_SHARD_REVEAL_SEC) / 2, total);
    // Ease-in: at half the fall clock it has dropped only a quarter.
    expect(mid.height).toBeCloseTo(RIFT_VOID_SHARD_DROP_HEIGHT * 0.75 + 1.12, 3);
    expect(riftVoidShardFallInto(f(), 0, total).falling).toBe(false);
  });

  it('the tether is a bundle of thin arcs: more, wilder and hotter as it heats', () => {
    const look = (): RiftKitTetherLook => ({
      strands: 0,
      core: 0,
      jag: 0,
      branches: 0,
      heat: 0,
      strain: 0,
      glow: 0,
      glowAlpha: 0,
      crackles: 0,
      burstEvery: 0,
      shackleSpin: 0,
    });
    const fresh = riftKitTetherLookInto(look(), 0, 0, false);
    const hot = riftKitTetherLookInto(look(), 1, 0, false);
    expect(fresh.strands).toBe(3);
    expect(hot.strands).toBe(5);
    expect(hot.branches).toBeGreaterThan(fresh.branches);
    expect(hot.jag).toBeGreaterThan(fresh.jag);
    expect(hot.crackles).toBeGreaterThan(fresh.crackles);
    expect(hot.burstEvery).toBeLessThan(fresh.burstEvery);
    // Thin filaments, never the old fat glowing ribbon.
    expect(hot.core).toBeLessThan(0.08);
    expect(fresh.core).toBeGreaterThanOrEqual(RIFT_KIT_TETHER_MIN_CORE);
    // The colour climbs: storm blue, violet, white-hot.
    expect(riftKitTetherColor(0)).toBe(RIFT_KIT_TETHER_COLD);
    expect(riftKitTetherColor(0.6)).toBe(RIFT_KIT_TETHER_VIOLET);
    expect(riftKitTetherColor(1)).toBe(RIFT_KIT_TETHER_WHITE);
  });

  it('near the break distance the link pulls taut, thins and sheds arcs, never below the floor', () => {
    const look = (): RiftKitTetherLook => ({
      strands: 0,
      core: 0,
      jag: 0,
      branches: 0,
      heat: 0,
      strain: 0,
      glow: 0,
      glowAlpha: 0,
      crackles: 0,
      burstEvery: 0,
      shackleSpin: 0,
    });
    const slack = riftKitTetherLookInto(look(), 1, 0.3, false);
    const taut = riftKitTetherLookInto(look(), 1, 1, false);
    expect(slack.strain).toBe(0);
    expect(taut.strain).toBe(1);
    expect(taut.jag).toBeLessThan(slack.jag);
    expect(taut.core).toBeLessThan(slack.core);
    expect(taut.strands).toBeLessThan(slack.strands);
    expect(taut.strands).toBeGreaterThanOrEqual(2);
    expect(taut.core).toBeGreaterThanOrEqual(RIFT_KIT_TETHER_MIN_CORE);
    expect(riftKitTetherLookInto(look(), 0, 1, false).strands).toBeGreaterThanOrEqual(2);
  });
});
