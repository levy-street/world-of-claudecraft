import { describe, expect, it } from 'vitest';
import {
  RIFT_KIT_CORRUPTION_HEAVY,
  RIFT_KIT_FISSURE_CURTAIN,
  RIFT_KIT_FISSURE_STATIONS,
  RIFT_KIT_TENTACLE_LENGTH,
  RIFT_KIT_TENTACLE_POINTS,
  type RiftKitCorruptionLook,
  type RiftKitFissureLook,
  type RiftKitLanePlan,
  type RiftKitSkyLook,
  riftKitChargeLaneInto,
  riftKitChevronAlong,
  riftKitCorruptionLookInto,
  riftKitCrackBite,
  riftKitCrackBranch,
  riftKitCrackOffset,
  riftKitFissureCoolInto,
  riftKitFissureLookInto,
  riftKitPillarRise,
  riftKitPillarRumble,
  riftKitPoolLookInto,
  riftKitSkyLookInto,
  riftKitTentacleRadius,
  riftKitTentacleSpineInto,
  riftKitTentacleWarnInto,
} from '../src/render/rift_kit_mechanics_fx_core';

const fissure = (): RiftKitFissureLook => ({
  reveal: 0,
  bed: 0,
  rim: 0,
  core: 0,
  heat: 0,
  halo: 0,
  shimmer: 0,
  embersPerSec: 0,
  curtain: 0,
  curtainAlpha: 0,
});

describe('Mavrok fissures', () => {
  it('the cracks race out, then brighten and heat toward white as the telegraph ends', () => {
    const early = riftKitFissureLookInto(fissure(), 'crack', 2.9, 3, 0, true);
    expect(early.reveal).toBeGreaterThan(0);
    expect(early.reveal).toBeLessThan(1);
    const mid = riftKitFissureLookInto(fissure(), 'crack', 1.5, 3, 0, true);
    const late = riftKitFissureLookInto(fissure(), 'crack', 0.05, 3, 0, true);
    expect(mid.reveal).toBe(1);
    expect(late.core).toBeGreaterThan(mid.core);
    expect(late.heat).toBeGreaterThan(mid.heat);
    expect(late.rim).toBeGreaterThan(0.9);
    // Halfway it is still a dark crack with a seam: the glow, its width (the
    // halo) and the haze build late, toward the eruption.
    expect(mid.bed).toBeGreaterThan(0.6);
    expect(mid.halo).toBeLessThan(0.2);
    expect(mid.shimmer).toBeLessThan(0.05);
    expect(mid.heat).toBeLessThan(0.3);
    expect(late.halo).toBeGreaterThan(mid.halo * 3);
    // The rim (the exact hit width) never drops below a readable floor.
    for (let r = 3; r >= 0; r -= 0.1) {
      for (const time of [0, 0.13, 0.4, 1.7]) {
        expect(riftKitFissureLookInto(fissure(), 'crack', r, 3, time, false).rim).toBeGreaterThan(
          0.45,
        );
      }
    }
    expect(mid.curtain).toBe(0);
  });

  it('the eruption curtain bursts up fast and collapses', () => {
    const start = riftKitFissureLookInto(fissure(), 'erupt', 1, 1, 0, true);
    const peak = riftKitFissureLookInto(fissure(), 'erupt', 0.82, 1, 0, true);
    const tail = riftKitFissureLookInto(fissure(), 'erupt', 0.02, 1, 0, true);
    expect(start.curtain).toBeLessThan(0.2);
    expect(peak.curtain).toBeCloseTo(RIFT_KIT_FISSURE_CURTAIN, 1);
    expect(tail.curtain).toBeLessThan(peak.curtain * 0.3);
    expect(tail.curtainAlpha).toBeLessThan(0.1);
    expect(peak.core).toBe(1);
  });

  it('the cooled cracks fade to nothing', () => {
    expect(riftKitFissureCoolInto(fissure(), 1.4).bed).toBeGreaterThan(0.5);
    const gone = riftKitFissureCoolInto(fissure(), 0);
    expect(gone.bed).toBe(0);
    expect(gone.core).toBe(0);
    expect(gone.rim).toBe(0);
  });

  it('the molten crack and its forks stay inside the band', () => {
    let forks = 0;
    for (const seed of [0.3, 1.7, 42.1]) {
      for (let k = 0; k <= RIFT_KIT_FISSURE_STATIONS; k++) {
        expect(Math.abs(riftKitCrackOffset(seed, k))).toBeLessThanOrEqual(0.42);
        const b = riftKitCrackBranch(seed, k);
        if (b !== 0) forks++;
        expect(Math.abs(b)).toBeLessThanOrEqual(0.92);
        expect(riftKitCrackBite(seed, k, 1)).toBeLessThanOrEqual(0.14);
      }
    }
    expect(forks).toBeGreaterThan(5);
    // Deterministic: same seed, same crack.
    expect(riftKitCrackOffset(1.7, 9)).toBe(riftKitCrackOffset(1.7, 9));
  });
});

const sky = (): RiftKitSkyLook => ({
  fill: 0,
  fillAlpha: 0,
  rim: 0,
  front: 0,
  heat: 0,
  cloud: 0,
  leader: 0,
  bolt: 0,
  flash: 0,
});

describe('Ixavor Skyfall', () => {
  it('the circle fills at an honest linear rate with a readable rim', () => {
    for (const [rem, fill] of [
      [2, 0],
      [1, 0.5],
      [0.5, 0.75],
    ] as const) {
      const look = riftKitSkyLookInto(sky(), 'warn', rem, 2, 0.37, false);
      expect(look.fill).toBeCloseTo(fill);
      expect(look.rim).toBeGreaterThan(0.6);
      expect(look.bolt).toBe(0);
    }
    expect(riftKitSkyLookInto(sky(), 'warn', 0.1, 2, 0, true).leader).toBeGreaterThan(0);
    expect(riftKitSkyLookInto(sky(), 'warn', 1.5, 2, 0, true).leader).toBe(0);
  });

  it('the bolt strikes at once, restrikes, and fades out', () => {
    expect(riftKitSkyLookInto(sky(), 'bolt', 0.7, 0.7, 0, false).bolt).toBe(1);
    expect(riftKitSkyLookInto(sky(), 'bolt', 0.6, 0.7, 0, false).bolt).toBeLessThan(0.5);
    expect(riftKitSkyLookInto(sky(), 'bolt', 0.53, 0.7, 0, false).bolt).toBeGreaterThan(0.8);
    expect(riftKitSkyLookInto(sky(), 'bolt', 0, 0.7, 0, false).bolt).toBe(0);
    // Reduced motion: a plain fade, never a strobe.
    let last = 2;
    for (let r = 0.7; r >= 0; r -= 0.02) {
      const b = riftKitSkyLookInto(sky(), 'bolt', r, 0.7, 0, true).bolt;
      expect(b).toBeLessThanOrEqual(last);
      last = b;
    }
  });
});

describe('Durgan pillars and charge', () => {
  it('a pillar rises out of the floor and stays up', () => {
    expect(riftKitPillarRise('rise', 1.2, 1.2)).toBe(0);
    expect(riftKitPillarRise('rise', 0.6, 1.2)).toBeGreaterThan(0.6);
    expect(riftKitPillarRise('rise', 0, 1.2)).toBe(1);
    expect(riftKitPillarRise('stand', 3600, 3600)).toBe(1);
    expect(riftKitPillarRumble(1, 3, 1, false)).toBe(0);
    expect(riftKitPillarRumble(0.3, 3, 1, true)).toBe(0);
  });

  const lane = (): RiftKitLanePlan => ({
    len: 0,
    angle: 0,
    fill: 0,
    body: 0,
    rim: 0,
    heat: 0,
    flow: 0,
  });

  it('the lane runs from him to its end and turns the mesh onto it', () => {
    const plan = riftKitChargeLaneInto(lane(), 'mark', 2, 3, 2 + 6, 3 + 8, 1.25, 2.5, 0, true);
    expect(plan.len).toBeCloseTo(10);
    // rotation.y = angle maps local +x to (cos a, 0, -sin a): the lane direction.
    expect(Math.cos(plan.angle)).toBeCloseTo(0.6);
    expect(-Math.sin(plan.angle)).toBeCloseTo(0.8);
    expect(plan.fill).toBeCloseTo(0.5);
    expect(plan.rim).toBeGreaterThan(0.6);
  });

  it('the lane heats through the mark, holds through the rush, and is gone after', () => {
    const start = riftKitChargeLaneInto(lane(), 'mark', 0, 0, 5, 0, 2.5, 2.5, 0, true);
    const end = riftKitChargeLaneInto(lane(), 'mark', 0, 0, 5, 0, 0, 2.5, 0, true);
    expect(end.heat).toBeGreaterThan(start.heat);
    // The rims read at full strength from the first frame of the mark.
    expect(start.rim).toBeGreaterThan(0.9);
    expect(
      riftKitChargeLaneInto(lane(), 'mark', 0, 0, 5, 0, 2.5, 2.5, 0.37, false).rim,
    ).toBeGreaterThan(0.85);
    expect(
      riftKitChargeLaneInto(lane(), 'rush', 0, 0, 5, 0, 0.1, 0.2, 0, true).rim,
    ).toBeGreaterThan(0.5);
    expect(
      riftKitChargeLaneInto(lane(), 'recover', 0, 0, 5, 0, 0.6, 0.6, 0, true).rim,
    ).toBeGreaterThan(0.5);
    expect(riftKitChargeLaneInto(lane(), 'recover', 0, 0, 5, 0, 0, 0.6, 0, true).rim).toBe(0);
    expect(riftKitChargeLaneInto(lane(), 'dazed', 0, 0, 5, 0, 1, 4, 0, true).rim).toBe(0);
  });

  it('chevrons scroll and always stay inside the lane', () => {
    for (const scroll of [0, 1.3, 7.9, 123.4]) {
      for (let i = 0; i < 6; i++) {
        const v = riftKitChevronAlong(i, 2.2, 14, scroll);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(14);
      }
    }
    expect(riftKitChevronAlong(0, 2.2, 14, 1)).not.toBe(riftKitChevronAlong(0, 2.2, 14, 0));
  });
});

const corruption = (): RiftKitCorruptionLook => ({
  k: 0,
  shown: false,
  ink: 0,
  inkRadius: 0,
  veins: 0,
  heavy: 0,
  urgency: 0,
  tendrils: 0,
  tendrilHeight: 0,
  shroud: 0,
  ringRadius: 0,
  pulseHz: 0,
});

describe('Krellun corruption, pools and tentacles', () => {
  it('a fresh bar is invisible and the stain grows with it', () => {
    expect(riftKitCorruptionLookInto(corruption(), 0, 100).shown).toBe(false);
    const low = { ...riftKitCorruptionLookInto(corruption(), 25, 100) };
    const high = { ...riftKitCorruptionLookInto(corruption(), 70, 100) };
    expect(low.shown).toBe(true);
    expect(high.inkRadius).toBeGreaterThan(low.inkRadius);
    expect(high.tendrils).toBeGreaterThan(low.tendrils);
    expect(high.tendrilHeight).toBeGreaterThan(low.tendrilHeight);
  });

  it('the stronger read starts past ~60 % and turns urgent near full', () => {
    const under = {
      ...riftKitCorruptionLookInto(corruption(), RIFT_KIT_CORRUPTION_HEAVY * 100 - 1, 100),
    };
    expect(under.heavy).toBe(0);
    expect(under.shroud).toBe(0);
    const over = { ...riftKitCorruptionLookInto(corruption(), 80, 100) };
    expect(over.heavy).toBeGreaterThan(0.3);
    expect(over.shroud).toBeGreaterThan(0);
    expect(over.urgency).toBe(0);
    // At 80 % the heavy read is already near full strength, not halfway.
    expect(over.heavy).toBeGreaterThan(0.85);
    expect(over.shroud).toBeGreaterThan(0.5);
    expect(over.tendrils).toBeGreaterThanOrEqual(5);
    const full = { ...riftKitCorruptionLookInto(corruption(), 98, 100) };
    expect(full.tendrils).toBeGreaterThan(over.tendrils);
    expect(full.tendrilHeight).toBeGreaterThan(over.tendrilHeight);
    expect(full.inkRadius).toBeGreaterThan(over.inkRadius);
    expect(full.urgency).toBeGreaterThan(0.8);
    expect(full.ringRadius).toBeLessThan(over.ringRadius);
    expect(full.pulseHz).toBeGreaterThan(over.pulseHz);
    expect(riftKitCorruptionLookInto(corruption(), 50, 0).k).toBe(0);
  });

  it('a pool spreads in, holds a readable rim, then fades', () => {
    const look = { scale: 0, alpha: 0, rim: 0 };
    riftKitPoolLookInto(look, 24, 24, 0, true);
    expect(look.scale).toBeLessThan(0.5);
    riftKitPoolLookInto(look, 12, 24, 0, true);
    expect(look.scale).toBeCloseTo(1);
    expect(look.alpha).toBe(1);
    expect(look.rim).toBeGreaterThan(0.4);
    riftKitPoolLookInto(look, 0, 24, 0, true);
    expect(look.alpha).toBe(0);
  });

  it('the tentacle telegraph fills with a readable rim', () => {
    const w = { fill: 0, rim: 0, crack: 0, well: 0 };
    riftKitTentacleWarnInto(w, 0.9, 1.8, 0.2, false);
    expect(w.fill).toBeCloseTo(0.5);
    expect(w.rim).toBeGreaterThan(0.6);
    riftKitTentacleWarnInto(w, 0, 1.8, 0.2, false);
    expect(w.crack).toBe(1);
  });

  it('the tentacle bursts up, curls, and sinks back into the floor', () => {
    const n = RIFT_KIT_TENTACLE_POINTS;
    const out = new Float32Array(n * 3);
    const tipY = (t: number): number => {
      riftKitTentacleSpineInto(out, t, 1.4, 0.7, 2, false);
      return out[(n - 1) * 3 + 1];
    };
    const length = (): number => {
      let l = 0;
      for (let i = 1; i < n; i++) {
        l += Math.hypot(
          out[i * 3] - out[i * 3 - 3],
          out[i * 3 + 1] - out[i * 3 - 2],
          out[i * 3 + 2] - out[i * 3 - 1],
        );
      }
      return l;
    };
    expect(tipY(0)).toBeLessThan(1);
    expect(tipY(0.16)).toBeGreaterThan(RIFT_KIT_TENTACLE_LENGTH * 0.8);
    // Once up it is the full length (the curl only bends it).
    riftKitTentacleSpineInto(out, 0.7, 1.4, 0.7, 2, false);
    expect(length()).toBeCloseTo(RIFT_KIT_TENTACLE_LENGTH, 1);
    // The tip hooks over toward its curl direction (yaw 0.7: +x and +z).
    expect(out[(n - 1) * 3]).toBeGreaterThan(0.5);
    expect(out[(n - 1) * 3 + 2]).toBeGreaterThan(0.5);
    // The root stays in the burrow; at the end the whole body is underground.
    expect(out[0]).toBe(0);
    expect(tipY(1.4)).toBeLessThan(0.3);
    expect(riftKitTentacleRadius(0)).toBeGreaterThan(riftKitTentacleRadius(1) * 5);
  });
});
