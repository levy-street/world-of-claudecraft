import { describe, expect, it } from 'vitest';
import { POS_EXTRAPOLATION_CAP } from '../src/render/net_interp_core';
import { KitAnchors, riftKitDrawnPosInto } from '../src/render/rift_kit_fx_kit';
import type { IWorld } from '../src/world_api';

// Tholaris's split puts the real boss on a ring slot 7 yd away. Online, the
// body glides there on the per-entity net clock and rests up to the
// extrapolation cap past its wire position until the next record; the kit's
// rune circle followed the raw wire `pos` and sat on empty floor beside him.

const boss = {
  id: 10,
  pos: { x: 7, y: 0, z: 0 },
  prevPos: { x: 0, y: 0, z: 0 },
  netUpdatedAt: 1000,
  netInterval: 50,
  scale: 1,
  dead: false,
  facing: 0,
};

describe('rift kit anchors follow the DRAWN body', () => {
  it('a net entity resolves to the same pose the entity loop draws', () => {
    const out = { x: 0, y: 0, z: 0 };
    riftKitDrawnPosInto(out, boss, 1025);
    expect(out.x).toBeCloseTo(3.5, 5);
    // Long after its last record it rests where the body rests (the cap).
    riftKitDrawnPosInto(out, boss, 5000);
    expect(out.x).toBeCloseTo(7 * POS_EXTRAPOLATION_CAP, 5);
  });

  it('an offline entity (no net clock) is its sim position', () => {
    const out = { x: 0, y: 0, z: 0 };
    riftKitDrawnPosInto(out, { ...boss, netUpdatedAt: undefined }, 5000);
    expect(out.x).toBe(7);
  });

  it('the anchor sits on the drawn body, not the wire position', () => {
    const world = { entities: new Map([[boss.id, boss]]) } as unknown as IWorld;
    const anchors = new KitAnchors(world, () => 5000);
    anchors.beginFrame(1 / 60);
    const a = anchors.get(boss.id);
    expect(a?.x).toBeCloseTo(7 * POS_EXTRAPOLATION_CAP, 5);
  });

  it('an anchor never sits under the floor the body is drawn on (a raised tier)', () => {
    // Durgan's sanctum tier: the renderer floor is 1.2 yd above the wire y, so
    // the charge lane, reticle and daze pinned to anchors drew under it.
    const flat = { ...boss, netUpdatedAt: undefined };
    const world = { entities: new Map([[flat.id, flat]]) } as unknown as IWorld;
    const raised = new KitAnchors(
      world,
      () => 5000,
      () => 1.2,
    );
    raised.beginFrame(1 / 60);
    expect(raised.get(flat.id)?.y).toBeCloseTo(1.2, 5);
    raised.beginFrame(1 / 60);
    expect(raised.get(flat.id)?.y).toBeCloseTo(1.2, 5);
    // A body above the floor (a leap, a hover) keeps its own height.
    const sunk = new KitAnchors(
      world,
      () => 5000,
      () => -3,
    );
    sunk.beginFrame(1 / 60);
    expect(sunk.get(flat.id)?.y).toBe(0);
  });
});
