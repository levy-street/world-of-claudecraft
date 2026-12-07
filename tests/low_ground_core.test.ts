import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  LOW_GROUND_LAYERS,
  LOW_GROUND_PARS_GLSL,
  LOW_GROUND_TILE_YD,
  LOW_GROUND_URL,
  lowGroundColorGlsl,
  lowGroundMask,
} from '../src/render/low_ground_core';

// The painted ground of the Lambert terrain (the Low preset and the iPhone
// profile): the vertex mask it reads, the tile array it samples, and the two
// things that keep it cheap (two reads, no sines) pinned against drift.

const read = (file: string): string => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

describe('the vertex mask', () => {
  it('leaves the road weight exactly as the roads paint it', () => {
    for (const road of [0, 0.25, 0.88, 1]) {
      expect(lowGroundMask(road, 0, 0, 0)[0]).toBe(road);
      expect(lowGroundMask(road, 0.5, 1, 1)[0]).toBe(road);
    }
  });

  it('keeps beach sand positive and puts hard ground below zero', () => {
    expect(lowGroundMask(0, 0.7, 0, 0)[1]).toBeCloseTo(0.7);
    expect(lowGroundMask(0, 0, 1, 0)[1]).toBeLessThan(0);
    expect(lowGroundMask(0, 0, 0, 0.8)[1]).toBeLessThan(0);
    expect(lowGroundMask(0, 0, 0, 0)[1]).toBeCloseTo(0);
  });

  it('never lets bare stone reach the span that means snow whatever its colour', () => {
    const stone = -lowGroundMask(0, 0, 1, 0)[1];
    const snow = -lowGroundMask(0, 0, 1, 0.85)[1];
    const from = Number(/max\(wocHardRaw - ([\d.]+), /.exec(lowGroundColorGlsl())?.[1]);
    expect(from).toBeGreaterThan(0);
    expect(stone).toBeLessThan(from);
    expect(snow).toBeGreaterThan(from);
  });

  it('gives a full beach to the sand, and stays inside one unit either way', () => {
    expect(lowGroundMask(0, 1, 1, 1)[1]).toBe(1);
    for (const sand of [0, 0.3, 1])
      for (const stone of [0, 0.5, 4])
        for (const snow of [0, 0.5, 4]) {
          const y = lowGroundMask(0, sand, stone, snow)[1];
          expect(Math.abs(y)).toBeLessThanOrEqual(1);
        }
  });
});

describe('the tile array', () => {
  it('is packed in the order the shader indexes it', () => {
    const encode = read('scripts/assets/low_ground/encode.sh');
    const packed = [...encode.matchAll(/\$T\/(\w+)\.png/g)].map((m) => m[1]);
    expect(packed).toEqual([...LOW_GROUND_LAYERS]);
    const build = read('scripts/assets/low_ground/build.py');
    const built = [...build.matchAll(/^ {4}\("(\w+)", os\.path/gm)].map((m) => m[1]);
    expect(built).toEqual([...LOW_GROUND_LAYERS]);
  });

  it('ships as one small block compressed array with a full mip chain', () => {
    const file = readFileSync(new URL(`../public${LOW_GROUND_URL}`, import.meta.url));
    // KTX2 header: identifier(12) vkFormat typeSize width height depth layers faces levels scheme
    const u32 = (i: number): number => file.readUInt32LE(12 + i * 4);
    expect(file.subarray(1, 7).toString('latin1')).toBe('KTX 20');
    expect([u32(2), u32(3)]).toEqual([512, 512]);
    expect(u32(5)).toBe(LOW_GROUND_LAYERS.length);
    expect(u32(7)).toBe(10);
    expect(u32(8)).toBe(1); // BasisLZ: transcodes to four bits a texel
    expect(file.byteLength).toBeLessThan(400 * 1024);
  });

  it('gives every layer a tile size', () => {
    for (const name of LOW_GROUND_LAYERS) expect(LOW_GROUND_TILE_YD[name]).toBeGreaterThan(2);
  });
});

describe('the shader', () => {
  const glsl = lowGroundColorGlsl();

  it('reads the array exactly twice a fragment', () => {
    expect(LOW_GROUND_PARS_GLSL).toContain('uniform sampler2DArray uWocGround;');
    expect(glsl.match(/texture\(uWocGround/g)).toHaveLength(2);
    expect(glsl).not.toContain('texture2D');
  });

  it('draws no pattern out of sines above the waterline', () => {
    const wet = glsl.indexOf('if (wocSubW > 0.0)');
    expect(wet).toBeGreaterThan(-1);
    expect(glsl.slice(0, wet)).not.toMatch(/\b(sin|cos)\(/);
  });

  it('keeps the brightness the ground was tuned at: neutral tiles over one constant', () => {
    expect(glsl).toContain('diffuseColor.rgb *= vec3(0.8610, 0.8970, 0.7930);');
    expect(glsl.match(/\.rgb \* 2\.0;/g)).toHaveLength(2);
  });

  it('changes tile only where both sides of the change weigh nothing', () => {
    // the second read swaps the broad cover for an overlay at the same value
    // the broad cover has faded out at
    const swap = /step\((0\.\d+), wocOverRaw\)/.exec(glsl)?.[1];
    const fade = /smoothstep\(0\.0, (0\.\d+), wocOverRaw\)/.exec(glsl)?.[1];
    expect(swap).toBeDefined();
    expect(fade).toBe(swap);
  });
});
