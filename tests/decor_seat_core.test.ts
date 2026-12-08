import { describe, expect, it } from 'vitest';
import {
  CAMP_SEAT,
  DECOR_SEAT,
  decorFooting,
  decorSeat,
  FOOTED_DECOR,
  FOOTING_MIN_DROP,
  poseOnGround,
} from '../src/render/decor_seat_core';
import { PROP_NATURAL_SIZE } from '../src/render/prop_natural_size.generated';
import { PROP_ASSET_DEFS } from '../src/render/props';
import { PROPS } from '../src/sim/data';
import { groundHeight, WATER_LEVEL } from '../src/sim/world';
import { WORLD_SEED } from '../src/sim/world_seed';

const flat = () => 5;
/** A bank rising `s` yards per yard toward +x. */
const bank = (s: number) => (x: number) => 5 + x * s;

describe('decor seating', () => {
  it('leaves level ground, and every unlisted key, the pose it was authored with', () => {
    const level = decorSeat('rowboat', { x: 3, z: 4, rot: 0.7 }, 1.35, 1.2, true, flat);
    expect(level).not.toBeNull();
    expect(level?.x).toBe(3);
    expect(level?.z).toBe(4);
    expect(level?.y).toBeCloseTo(5, 9);
    expect(level?.pitch).toBeCloseTo(0, 9);
    expect(level?.roll).toBeCloseTo(0, 9);
    expect(decorSeat('hexTower', { x: 0, z: 0 }, 4, 4, true, bank(0.5))).toBeNull();
  });

  it('a lying piece takes the whole slope, with the ground under its middle', () => {
    const seat = decorSeat('rowboat', { x: 0, z: 0, rot: 0 }, 1.35, 1.2, true, bank(0.5));
    expect(seat).not.toBeNull();
    if (!seat) return;
    // the bank rises along the model's own right, so it rolls and does not pitch
    expect(Math.tan(seat.roll)).toBeCloseTo(0.5, 6);
    expect(seat.pitch).toBeCloseTo(0, 9);
    expect(seat.y).toBeCloseTo(5, 6);
  });

  it('turns the lean with the yaw', () => {
    // a quarter turn: the model's front now looks toward +x, which is the rise
    const seat = decorSeat('rowboat', { x: 0, z: 0, rot: Math.PI / 2 }, 1.2, 1.35, true, bank(0.4));
    expect(seat).not.toBeNull();
    if (!seat) return;
    expect(Math.tan(-seat.pitch)).toBeCloseTo(0.4, 6);
    expect(seat.roll).toBeCloseTo(0, 6);
  });

  it('never leans a standing piece past its limit, and lowers it onto the downhill side', () => {
    const seat = decorSeat('hexCrateBig', { x: 0, z: 0 }, 0.5, 0.55, true, bank(0.9));
    expect(seat).not.toBeNull();
    if (!seat) return;
    expect(seat.roll).toBeLessThanOrEqual(DECOR_SEAT.hexCrateBig.maxTilt + 1e-9);
    expect(seat.y).toBeLessThan(5);
  });

  it('moves dressing nothing collides with off a cliff, and only that', () => {
    const cliff = (x: number) => (x < 0 ? 0 : Math.min(8, x * 4));
    const free = decorSeat('hexCrateBig', { x: 0.5, z: 0 }, 0.5, 0.5, false, cliff);
    expect(free).not.toBeNull();
    if (!free) return;
    expect(Math.hypot(free.x - 0.5, free.z)).toBeGreaterThan(0);
    // a collider only leaves a face nobody walks: a bank that is merely steep keeps the piece
    const bankSide = decorSeat('hexCrateBig', { x: 0, z: 0 }, 0.5, 0.5, true, bank(0.8));
    expect(bankSide?.x).toBe(0);
    expect(bankSide?.z).toBe(0);
  });

  it('a row that floats, or already leans, is left to its own numbers', () => {
    expect(decorSeat('hexBoat', { x: 0, z: 0, float: 0.1 }, 1, 2, false, bank(0.5))).toBeNull();
    expect(decorSeat('hexBoat', { x: 0, z: 0, pitch: 0.2 }, 1, 2, false, bank(0.5))).toBeNull();
  });

  it('every key it names is a prop the game draws', () => {
    for (const key of Object.keys(DECOR_SEAT)) expect(Object.keys(PROP_ASSET_DEFS)).toContain(key);
  });

  it('stands every shipped rowboat and crate on its ground: none buried past a hand', () => {
    const at = (x: number, z: number) => groundHeight(x, z, WORLD_SEED);
    const worst: Record<string, number> = {};
    for (const d of PROPS.decorProps ?? []) {
      const natural = PROP_NATURAL_SIZE[d.key as keyof typeof PROP_NATURAL_SIZE];
      if (!natural || !DECOR_SEAT[d.key]) continue;
      const s = d.scale ?? 1;
      const hx = (natural.x * s) / 2;
      const hz = (natural.z * s) / 2;
      const seat = decorSeat(d.key, d, hx, hz, Boolean(d.r) || d.hw !== undefined, at, WATER_LEVEL);
      if (!seat) continue;
      // the corners of the leaned base, against the ground under them
      const rot = d.rot ?? 0;
      const du = Math.tan(seat.roll);
      const dv = -Math.tan(seat.pitch);
      for (const [a, b] of [
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ] as const) {
        const u = a * hx;
        const v = b * hz;
        const wx = seat.x + u * Math.cos(rot) + v * Math.sin(rot);
        const wz = seat.z - u * Math.sin(rot) + v * Math.cos(rot);
        const buried = at(wx, wz) - (seat.y + u * du + v * dv);
        worst[d.key] = Math.max(worst[d.key] ?? 0, buried);
      }
    }
    for (const key of ['rowboat', 'hexBoat', 'hexSack', 'hexHaybale', 'hexLumber']) {
      expect(worst[key] ?? 0, `${key} buried`).toBeLessThan(0.6);
    }
  });

  it('poses the camps tents, crates and fires by the same rule, and none of them moves', () => {
    for (const [kind, spec] of Object.entries(CAMP_SEAT)) {
      const seat = poseOnGround(spec, { x: 0, z: 0 }, 1.4, 1.4, true, bank(0.6));
      expect(seat.x, kind).toBe(0);
      expect(seat.z, kind).toBe(0);
      expect(Math.abs(seat.roll), kind).toBeGreaterThan(0.1);
      expect(Math.abs(seat.roll), kind).toBeLessThanOrEqual(spec.maxTilt + 1e-9);
    }
  });

  it('stands a building on masonry where its ground falls away, and only there', () => {
    const level = decorFooting({ x: 0, z: 0 }, 5, 3, 5, flat);
    expect(level).toBeNull();
    // the bank drops 0.4 a yard toward -x: five yards out the floor is two yards over the ground
    const bankFooting = decorFooting({ x: 0, z: 0 }, 5, 3, 5, bank(0.4));
    expect(bankFooting).not.toBeNull();
    if (!bankFooting) return;
    expect(bankFooting.bottom).toBeLessThan(3);
    expect(bankFooting.top).toBeGreaterThan(5);
    expect(FOOTING_MIN_DROP).toBeGreaterThan(0.2);
    // a turned wall measures along its own length
    const along = decorFooting({ x: 0, z: 0, rot: Math.PI / 2 }, 5, 0.5, 5, (x, z) => 5 + z * 0.4);
    expect(along).not.toBeNull();
  });

  it('every footed key is a prop the game draws', () => {
    for (const key of Object.keys(FOOTED_DECOR))
      expect(Object.keys(PROP_ASSET_DEFS)).toContain(key);
  });
});
