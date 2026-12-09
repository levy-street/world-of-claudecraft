import { describe, expect, it } from 'vitest';
import { riftKitMirrorTellTargets } from '../src/render/rift_boss_kit_fx_core';
import { KitAnchors } from '../src/render/rift_kit_fx_kit';
import {
  RIFT_KIT_MIRROR_HOVER_DEFAULT,
  RIFT_KIT_MIRROR_HOVER_MAX,
  type RiftKitMirrorTellPlace,
  riftKitMirrorTellPlaceInto,
} from '../src/render/rift_kit_mirror_rune_core';
import type { RiftKitEffectView } from '../src/sim/rift/rift_boss_kit/types';
import type { IWorld } from '../src/world_api';

// Playtest: Tholaris's mirror tell (the rune circle that says which body is
// real) read as a circle on empty floor. His model hovers about a fifth of
// his height off the floor at rift scale, and the old circle (0.62 body
// heights wide, on the floor only) projected wholly in front of the hovering
// robe from a chase camera. The tell now rides the REAL body: the floor circle
// inside the robe's span, a halo at the measured hover, a shaft between.

const place = (): RiftKitMirrorTellPlace => ({
  x: 0,
  z: 0,
  floorY: 0,
  radius: 0,
  hemY: 0,
  hemRadius: 0,
  shaftReach: 0,
});

// Tholaris at rift scale: anchor height 2.1 x 2.82, hovering 1.3 yd.
const H = 2.1 * 2.82;

describe('Tholaris mirror tell placement', () => {
  it('centres on the drawn footprint of the body it is given', () => {
    const at = riftKitMirrorTellPlaceInto(place(), { y: 4, height: H }, { x: 12, z: -7 }, 1.3, 1);
    expect(at.x).toBe(12);
    expect(at.z).toBe(-7);
    expect(at.floorY).toBe(4);
  });

  it('keeps the floor circle inside the robe span and lifts the halo onto the robe', () => {
    const at = riftKitMirrorTellPlaceInto(place(), { y: 0, height: H }, { x: 0, z: 0 }, 1.3, 1);
    // The robe measures about 5.8 yd across: the circle must not reach past it
    // (the old 0.62 x height = 3.7 yd circle stuck out in front of him).
    expect(at.radius).toBeLessThanOrEqual(2.9);
    expect(at.radius).toBeGreaterThan(2);
    // The halo is above the lowest hem tip, inside the skirt, and narrower.
    expect(at.hemY).toBeGreaterThan(1.3);
    expect(at.hemY).toBeLessThan(1.3 + H * 0.3);
    expect(at.hemRadius).toBeLessThan(at.radius);
    // The shaft climbs from the floor past the hover into the robe.
    expect(at.shaftReach).toBeGreaterThan(at.hemY);
  });

  it('distrusts a stray hover and falls back before the body is measured', () => {
    const stray = riftKitMirrorTellPlaceInto(place(), { y: 0, height: H }, { x: 0, z: 0 }, 40, 1);
    const capped = riftKitMirrorTellPlaceInto(
      place(),
      { y: 0, height: H },
      { x: 0, z: 0 },
      H * RIFT_KIT_MIRROR_HOVER_MAX,
      1,
    );
    expect(stray.hemY).toBeCloseTo(capped.hemY, 6);
    const sunk = riftKitMirrorTellPlaceInto(place(), { y: 0, height: H }, { x: 0, z: 0 }, -2, 1);
    const flat = riftKitMirrorTellPlaceInto(place(), { y: 0, height: H }, { x: 0, z: 0 }, 0, 1);
    expect(sunk.hemY).toBeCloseTo(flat.hemY, 6);
    const unmeasured = riftKitMirrorTellPlaceInto(
      place(),
      { y: 0, height: H },
      { x: 0, z: 0 },
      null,
      1,
    );
    const assumed = riftKitMirrorTellPlaceInto(
      place(),
      { y: 0, height: H },
      { x: 0, z: 0 },
      H * RIFT_KIT_MIRROR_HOVER_DEFAULT,
      1,
    );
    expect(unmeasured.hemY).toBeCloseTo(assumed.hemY, 6);
  });

  it('marks the real boss, never a copy, and follows him when he moves', () => {
    const real = {
      id: 10,
      pos: { x: 7, y: 0, z: 0 },
      prevPos: { x: 7, y: 0, z: 0 },
      scale: 2.82,
      dead: false,
      facing: 0,
    };
    const copy = { ...real, id: 11, pos: { x: -7, y: 0, z: 0 }, prevPos: { x: -7, y: 0, z: 0 } };
    const world = {
      entities: new Map([
        [real.id, real],
        [copy.id, copy],
      ]),
    } as unknown as IWorld;
    const view = {
      kind: 'mirror',
      id: 1,
      phase: 'active',
      realId: 10,
      copyIds: [11],
      remaining: 5,
      total: 12,
    } as Extract<RiftKitEffectView, { kind: 'mirror' }>;
    const anchors = new KitAnchors(world, () => 0);
    anchors.beginFrame(1 / 60);
    const id = riftKitMirrorTellTargets(view);
    expect(id).toBe(10);
    const a = anchors.get(id as number);
    if (!a) throw new Error('no anchor');
    const at = riftKitMirrorTellPlaceInto(place(), a, a, null, 1);
    expect(at.x).toBe(7);
    // He is shoved 8 yd: the next frame's tell is under him, not where he was.
    real.pos = { x: 15, y: 0, z: 3 };
    real.prevPos = { ...real.pos };
    anchors.beginFrame(1 / 60);
    const b = anchors.get(10);
    if (!b) throw new Error('no anchor');
    const moved = riftKitMirrorTellPlaceInto(place(), b, b, null, 1);
    expect(moved.x).toBeCloseTo(15, 6);
    expect(moved.z).toBeCloseTo(3, 6);
  });
});
