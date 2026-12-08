import { describe, expect, it } from 'vitest';
import { BIOME_FOG, LOW_FOG } from '../src/render/outdoor_biome_presets';
import {
  ATMOSPHERE_BLEND_RADIUS,
  blendedAtmosphere,
  DETAIL_RANGE_CEILING,
  DETAIL_RANGE_SCALE,
  DUSK_HAZE_MIX,
  duskHaze,
  HAZE_REACH,
  layeredDetailFar,
  lowTierAtmosphere,
  mixHex,
  ZONE_AIR,
  zoneAirFog,
} from '../src/render/zone_air_core';
import { MAX_OUTDOOR_FOG_FAR } from '../src/render/zone_streaming';
import { ZONES } from '../src/sim/data';
import type { BiomeId } from '../src/sim/types';

// A two-zone world split on x = 0: the open vale to the west, the murky
// Wraithwood to the east.
const split = (x: number): BiomeId => (x < 0 ? 'vale' : 'haunt');
const at = (x: number) => blendedAtmosphere(x, 0, (sx) => split(sx), BIOME_FOG, undefined);
const channels = (c: number): [number, number, number] => [
  (c >> 16) & 0xff,
  (c >> 8) & 0xff,
  c & 0xff,
];

describe('blendedAtmosphere: the air changes over the walk, not at the line', () => {
  it('deep inside a zone is exactly that zone preset', () => {
    expect(at(-ATMOSPHERE_BLEND_RADIUS - 1)).toEqual({ ...BIOME_FOG.vale, sky: 0 });
    expect(at(ATMOSPHERE_BLEND_RADIUS + 1)).toEqual({ ...BIOME_FOG.haunt, sky: 0 });
  });

  it('rolls an overcast in over the same walk when a zone closes its sky', () => {
    // No shipped row closes its sky (the dial is at 0 everywhere), so the walk
    // is driven with one that does.
    const closed = { ...BIOME_FOG, haunt: { ...BIOME_FOG.haunt, sky: 0.8 } };
    const skyAt = (x: number) =>
      blendedAtmosphere(x, 0, (sx) => split(sx), closed, undefined).sky ?? 0;
    let last = -1;
    for (let x = -ATMOSPHERE_BLEND_RADIUS - 10; x <= ATMOSPHERE_BLEND_RADIUS + 10; x += 5) {
      expect(skyAt(x), `sky at x=${x}`).toBeGreaterThanOrEqual(last - 1e-9);
      last = skyAt(x);
    }
    expect(skyAt(-ATMOSPHERE_BLEND_RADIUS - 1)).toBe(0);
    expect(skyAt(ATMOSPHERE_BLEND_RADIUS + 1)).toBe(0.8);
  });

  it('closes in monotonically walking from the open zone into the murky one', () => {
    let last = Number.POSITIVE_INFINITY;
    for (let x = -ATMOSPHERE_BLEND_RADIUS - 10; x <= ATMOSPHERE_BLEND_RADIUS + 10; x += 5) {
      const far = at(x).far;
      expect(far, `far at x=${x}`).toBeLessThanOrEqual(last + 1e-9);
      last = far;
    }
  });

  it('never swaps: no 2 yard step moves the view distance by more than a tenth of the gap', () => {
    const gap = BIOME_FOG.vale.far - BIOME_FOG.haunt.far;
    for (let x = -ATMOSPHERE_BLEND_RADIUS - 10; x <= ATMOSPHERE_BLEND_RADIUS + 10; x += 2) {
      expect(Math.abs(at(x).far - at(x + 2).far), `step at x=${x}`).toBeLessThan(gap * 0.1);
    }
  });

  it('is an even cross-fade on the line itself', () => {
    const mid = (BIOME_FOG.vale.far + BIOME_FOG.haunt.far) / 2;
    const gap = BIOME_FOG.vale.far - BIOME_FOG.haunt.far;
    expect(Math.abs(at(0).far - mid)).toBeLessThan(gap * 0.1);
  });

  it('blends the colour channel by channel, inside the two presets', () => {
    const c = channels(at(-20).color);
    const a = channels(BIOME_FOG.vale.color);
    const b = channels(BIOME_FOG.haunt.color);
    for (let i = 0; i < 3; i++) {
      expect(c[i]).toBeGreaterThanOrEqual(Math.min(a[i], b[i]));
      expect(c[i]).toBeLessThanOrEqual(Math.max(a[i], b[i]));
    }
    expect(c).not.toEqual(a);
  });

  it('reuses the caller scratch object', () => {
    const out = { color: 0, near: 0, far: 0 };
    expect(blendedAtmosphere(-500, 0, (sx) => split(sx), BIOME_FOG, out)).toBe(out);
    expect(out).toEqual({ ...BIOME_FOG.vale, sky: 0 });
  });
});

describe('BIOME_FOG: every zone is its own air and its own view distance', () => {
  const rows = Object.entries(BIOME_FOG) as [BiomeId, (typeof BIOME_FOG)[BiomeId]][];

  it('keeps every row inside the culling envelope with a valid near', () => {
    for (const [biome, row] of rows) {
      expect(row.far, biome).toBeLessThanOrEqual(MAX_OUTDOOR_FOG_FAR);
      // easedFogNear clamps near to 0.55 of far; a row past that would be
      // silently rewritten at runtime.
      expect(row.near, biome).toBeLessThanOrEqual(row.far * 0.55);
    }
  });

  it('never fogs combat range: 30 yards ahead of the player stays under 15 percent', () => {
    // The chase camera rests about 17 yards behind the player.
    const cameraToTarget = 17 + 30;
    for (const [biome, row] of rows) {
      const fog = Math.max(0, (cameraToTarget - row.near) / (row.far - row.near));
      expect(fog, biome).toBeLessThan(0.15);
    }
  });

  it('no outdoor zone shows the whole world: the open realms stop near a zone and a half', () => {
    for (const [biome, row] of rows) expect(row.far, biome).toBeLessThanOrEqual(520);
  });

  it('the murky realms are distinctly tighter than the open ones', () => {
    for (const murky of ['marsh', 'haunt', 'volcano'] as const) {
      expect(BIOME_FOG[murky].far).toBeLessThan(BIOME_FOG.vale.far * 0.4);
    }
  });
});

describe('lowTierAtmosphere: the low tier keeps its cap and gains the zone colour', () => {
  it('never draws farther than the low envelope, nor farther than the zone', () => {
    const open = lowTierAtmosphere(BIOME_FOG.vale, LOW_FOG);
    expect(open.far).toBe(LOW_FOG.far);
    expect(open.color).toBe(BIOME_FOG.vale.color);
    const murky = lowTierAtmosphere(BIOME_FOG.haunt, LOW_FOG);
    expect(murky.far).toBe(BIOME_FOG.haunt.far);
    expect(murky.near).toBeLessThanOrEqual(BIOME_FOG.haunt.near);
    expect(murky.color).toBe(BIOME_FOG.haunt.color);
    // the low tier keeps a zone's overcast when one is set: one uniform, no draw cost
    expect(lowTierAtmosphere({ ...BIOME_FOG.haunt, sky: 0.8 }, LOW_FOG).sky).toBe(0.8);
    expect(murky.sky).toBe(0);
    expect(open.sky).toBe(0);
  });
});

describe('ZONE_AIR: every main-map zone owns its view distance and its haze', () => {
  it('has a row for every shipped zone, and no row for a zone that does not exist', () => {
    const ids = ZONES.map((z) => z.id).sort();
    expect(Object.keys(ZONE_AIR).sort()).toEqual(ids);
  });

  it('keeps every row inside the culling envelope with a valid near', () => {
    for (const [zone, air] of Object.entries(ZONE_AIR)) {
      expect(air.far, zone).toBeLessThanOrEqual(MAX_OUTDOOR_FOG_FAR);
      expect(air.near, zone).toBeLessThanOrEqual(air.far * 0.55);
      expect(air.mix, zone).toBeGreaterThanOrEqual(0);
      expect(air.mix, zone).toBeLessThanOrEqual(1);
      expect(air.sky, zone).toBeGreaterThanOrEqual(0);
      expect(air.sky, zone).toBeLessThanOrEqual(1);
    }
  });

  it('gives the sky to the air by how thick it is: the murky realms most, the open ones least', () => {
    // The haze and the sky are one atmosphere (the ZONE_AIR comment has the
    // references). The looks themselves still set no closure: it is the
    // zone's, whatever look the zone wears.
    const open = ['eastbrook_vale', 'farshore_isle', 'galecrest', 'evergarden'];
    const murky = ['wraithwood', 'mirefen_marsh', 'drakelands', 'nightbloom'];
    const sky = (zone: string) => ZONE_AIR[zone].sky;
    for (const zone of open) expect(sky(zone), zone).toBeLessThanOrEqual(0.3);
    for (const zone of murky) expect(sky(zone), zone).toBeGreaterThanOrEqual(0.7);
    for (const [zone, air] of Object.entries(ZONE_AIR)) expect(air.sky, zone).toBeGreaterThan(0);
    for (const [biome, row] of Object.entries(BIOME_FOG)) expect(row.sky ?? 0, biome).toBe(0);
  });

  it('never fogs combat range: 30 yards ahead of the player stays under 15 percent', () => {
    const cameraToTarget = 17 + 30;
    for (const [zone, air] of Object.entries(ZONE_AIR)) {
      const fog = Math.max(0, (cameraToTarget - air.near) / (air.far - air.near));
      expect(fog, zone).toBeLessThan(0.15);
    }
  });

  it('gives every zone its own air: no two zones share a tint', () => {
    const tints = Object.values(ZONE_AIR).map((air) => air.tint);
    expect(new Set(tints).size).toBe(tints.length);
  });
});

describe('zoneAirFog: the look keeps its colour, the zone keeps its distance', () => {
  const look = { color: 0xb6d6f0, near: 145, far: 780 };

  it('never sees farther than the zone, and tints the haze toward it', () => {
    const air = { near: 40, far: 190, tint: 0x8a9a94, mix: 0.8, sky: 0.8 };
    const out = zoneAirFog(look, air);
    expect(out.far).toBe(190);
    expect(out.near).toBe(40);
    expect(out.color).toBe(mixHex(look.color, air.tint, 0.8));
    expect(out.sky).toBe(0.8);
  });

  it('lets a look that is deliberately tighter keep its own distance', () => {
    const moody = { color: 0x6aa0a8, near: 60, far: 150 };
    const out = zoneAirFog(moody, { near: 100, far: 460, tint: 0xa8d0f0, mix: 0, sky: 0 });
    expect(out.far).toBe(150);
    expect(out.near).toBe(60);
    expect(out.color).toBe(moody.color);
  });

  it('never leaves near past 0.55 of far (the runtime clamp would rewrite it)', () => {
    const out = zoneAirFog(look, { near: 140, far: 200, tint: 0, mix: 0, sky: 0 });
    expect(out.near).toBeCloseTo(110, 6);
  });

  it('passes a zone with no row through untouched (an authored map), under an open sky', () => {
    expect(zoneAirFog(look, undefined)).toEqual({ ...look, sky: 0 });
  });

  it('mixHex mixes channel by channel and clamps the weight', () => {
    expect(mixHex(0x000000, 0xffffff, 0.5)).toBe(0x808080);
    expect(mixHex(0x102030, 0xa0b0c0, 0)).toBe(0x102030);
    expect(mixHex(0x102030, 0xa0b0c0, 2)).toBe(0xa0b0c0);
  });
});

describe('duskHaze: the sunset shows in the air, whatever colour the zone wears by day', () => {
  const lum = (c: { r: number; g: number; b: number }) =>
    0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

  it('leaves the haze alone by day and by night', () => {
    const c = { r: 0.26, g: 0.54, b: 1 };
    expect(duskHaze({ ...c }, 0)).toEqual(c);
  });

  it('turns a blue day haze warm at the horizon crossing', () => {
    // A multiply tint cannot: blue times orange is grey, which is what dusk
    // looked like once the fog closed in and the haze filled the frame.
    const c = duskHaze({ r: 0.26, g: 0.54, b: 1 }, 1);
    expect(c.r).toBeGreaterThan(c.g);
    expect(c.g).toBeGreaterThan(c.b);
  });

  it('shifts hue only: no light is added (the far sprites already sit near white at dusk)', () => {
    for (const c of [
      { r: 0.26, g: 0.54, b: 1 },
      { r: 0.3, g: 0.35, b: 0.3 },
      { r: 0.8, g: 0.6, b: 0.4 },
    ]) {
      const before = lum(c);
      expect(lum(duskHaze({ ...c }, 1))).toBeCloseTo(before, 6);
    }
  });

  it('keeps some of the zone in it, and ramps with the sun', () => {
    expect(DUSK_HAZE_MIX).toBeLessThan(1);
    const half = duskHaze({ r: 0.26, g: 0.54, b: 1 }, 0.5);
    const full = duskHaze({ r: 0.26, g: 0.54, b: 1 }, 1);
    expect(half.b).toBeGreaterThan(full.b);
    expect(half.r).toBeLessThan(full.r);
  });
});

describe('the layered haze: detail to the zone range, silhouettes past it under one fog', () => {
  it('keeps the fixed presets on the zone range: High draws no more detail than the fog wall', () => {
    for (const air of Object.values(ZONE_AIR)) {
      expect(layeredDetailFar(air.far, 'medium')).toBe(air.far);
      expect(layeredDetailFar(air.far, 'low')).toBe(air.far);
    }
  });

  it('gives each higher rung more detail range, never past the classic envelope', () => {
    const far = ZONE_AIR.eastbrook_vale.far;
    const rungs = ['medium', 'high', 'ultra', 'insane'].map((r) => layeredDetailFar(far, r));
    for (let i = 1; i < rungs.length; i++) expect(rungs[i]).toBeGreaterThan(rungs[i - 1]);
    expect(layeredDetailFar(5000, 'insane')).toBe(DETAIL_RANGE_CEILING);
    expect(layeredDetailFar(far, 'no-such-rung')).toBe(far);
    expect(DETAIL_RANGE_SCALE.insane).toBeLessThanOrEqual(1.5);
  });

  it('runs the haze well past the detail line, so the far land is a silhouette and not a wall', () => {
    // At the detail line itself the fog must still be clearly short of solid,
    // or the far layer behind it would be invisible.
    for (const [zone, air] of Object.entries(ZONE_AIR)) {
      const hazeFar = layeredDetailFar(air.far, 'medium') * HAZE_REACH;
      const atDetailLine = (air.far - air.near) / (hazeFar - air.near);
      expect(atDetailLine, zone).toBeLessThan(0.5);
      expect(atDetailLine, zone).toBeGreaterThan(0.3);
    }
  });
});
