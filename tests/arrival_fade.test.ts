// A BUILDING ARRIVES; IT DOES NOT SWITCH ON (src/render/arrival_fade_core.ts):
// a town building its painter had culled comes back as a fade over a fixed
// time, on the screen door its materials already carry, and costs nothing
// once it is whole.
import * as THREE from 'three';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { applyArrivalFor, arrivalFadeEnabled, arrivalGoneFor } from '../src/render/arrival_fade';
import {
  ARRIVAL_FADE_SECONDS,
  arrivalGone,
  arrivalStep,
  newArrival,
} from '../src/render/arrival_fade_core';
import { activateGfxProfile, getActiveGfxProfile, gfxInternalsForTest } from '../src/render/gfx';
import { ditherFadeUniform, setDitherFadeEnabledForTest } from '../src/render/occluder_dither_fade';
import { type OccluderFadeMat, occluderFadeMat } from '../src/render/occluder_fade';

describe('the arrival of one structure', () => {
  it('is whole for a structure that stood in range when the world was built', () => {
    const arrival = newArrival();
    expect(arrivalStep(arrival, 1 / 60)).toBe(1);
    expect(arrival).toEqual({ level: 1, drawn: true });
  });

  it('starts at nothing on the first drawn frame after an undrawn one', () => {
    const arrival = newArrival();
    arrivalGone(arrival);
    expect(arrivalStep(arrival, 1 / 60)).toBe(0);
    // the frame after, it has begun
    expect(arrivalStep(arrival, 1 / 60)).toBeGreaterThan(0);
  });

  it('comes up evenly and is whole after the fade time, however the frames fall', () => {
    expect(ARRIVAL_FADE_SECONDS).toBe(0.6);
    for (const dt of [1 / 144, 1 / 60, 1 / 30, 0.1]) {
      const arrival = newArrival();
      arrivalGone(arrival);
      arrivalStep(arrival, dt);
      let clock = 0;
      let last = 0;
      while (arrival.level < 1) {
        const level = arrivalStep(arrival, dt);
        clock += dt;
        // linear: every step adds the same share until the cap
        if (level < 1) expect(level - last).toBeCloseTo(dt / ARRIVAL_FADE_SECONDS, 6);
        last = level;
        expect(clock).toBeLessThan(ARRIVAL_FADE_SECONDS + dt + 1e-6);
      }
      expect(clock).toBeGreaterThanOrEqual(ARRIVAL_FADE_SECONDS - 1e-6);
    }
  });

  it('arrives whole at once under reduced motion, and holds on a stalled frame', () => {
    const instant = newArrival();
    arrivalGone(instant);
    expect(arrivalStep(instant, 1 / 60, true)).toBe(1);
    const stalled = newArrival();
    arrivalGone(stalled);
    arrivalStep(stalled, 1 / 60);
    arrivalStep(stalled, 0.1);
    const level = stalled.level;
    expect(arrivalStep(stalled, 0)).toBe(level);
    expect(arrivalStep(stalled, -1)).toBe(level);
  });

  it('fades again every time the structure has been away', () => {
    const arrival = newArrival();
    for (let visit = 0; visit < 3; visit++) {
      arrivalGone(arrival);
      expect(arrivalStep(arrival, 1 / 60)).toBe(0);
      for (let i = 0; i < 120; i++) arrivalStep(arrival, 1 / 60);
      expect(arrival.level).toBe(1);
    }
  });
});

describe('the arrival written to a building', () => {
  const profileAtLoad = getActiveGfxProfile();
  const asTier = (tier: 'low' | 'high'): void => {
    activateGfxProfile({
      ...profileAtLoad,
      settings: gfxInternalsForTest.settingsFor(tier, { search: `?gfx=${tier}` }),
    });
  };
  afterEach(() => setDitherFadeEnabledForTest(null));
  afterAll(() => activateGfxProfile(profileAtLoad));

  /** A building's one cloned material, as a painter holds it. */
  const building = (): { mats: OccluderFadeMat[]; level: () => number | undefined } => {
    const material = new THREE.MeshLambertMaterial();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
    const mats = [occluderFadeMat(material, mesh)];
    return { mats, level: () => ditherFadeUniform(material)?.value };
  };

  it('is on where the screen door is and the cut is in clear air: Low alone', () => {
    asTier('low');
    setDitherFadeEnabledForTest(true);
    expect(arrivalFadeEnabled()).toBe(true);
    // no screen door (the blended ghost arm): fading would flip a building
    // transparent and link its twin programs at the cut
    setDitherFadeEnabledForTest(false);
    expect(arrivalFadeEnabled()).toBe(false);
    asTier('high');
    setDitherFadeEnabledForTest(true);
    expect(arrivalFadeEnabled()).toBe(false);
  });

  it('writes the lower of the arrival and the ghost, then the ghost alone once whole', () => {
    asTier('low');
    setDitherFadeEnabledForTest(true);
    const { mats, level } = building();
    const owner = {};
    // in range and whole: nothing is written
    applyArrivalFor(owner, mats, 1, 1 / 60);
    expect(level()).toBe(1);
    arrivalGoneFor(owner);
    applyArrivalFor(owner, mats, 1, 1 / 60);
    expect(level()).toBe(0);
    applyArrivalFor(owner, mats, 1, 0.3);
    expect(level()).toBeCloseTo(0.5, 6);
    // a building that is also ghosting for the camera draws at the lower level
    applyArrivalFor(owner, mats, 0.2, 0.15);
    expect(level()).toBeCloseTo(0.2, 6);
    // whole: the ghost's own level is written back, once
    applyArrivalFor(owner, mats, 0.2, 1);
    expect(level()).toBeCloseTo(0.2, 6);
    mats[0].applied = -1;
    applyArrivalFor(owner, mats, 1, 1 / 60);
    expect(mats[0].applied).toBe(-1);
  });

  it('touches nothing where arrivals are off', () => {
    asTier('high');
    setDitherFadeEnabledForTest(true);
    const { mats, level } = building();
    const owner = {};
    arrivalGoneFor(owner);
    applyArrivalFor(owner, mats, 1, 1 / 60);
    expect(level()).toBe(1);
    expect(mats[0].applied).toBe(1);
  });
});
