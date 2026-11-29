// The Masterless Strength's death cinematic, second pass (presentation only):
// the cooling skin landing on dead grey stone, the close-up's dying eyes,
// the vault tearing open over the crystal on its flight line, and the last
// shot's framing that never crops the husk, even with the viewer standing
// right against it.
import { describe, expect, it } from 'vitest';
import {
  DEATH_COOL,
  DEATH_CRYSTAL_SCALE,
  DEATH_END,
  DEATH_FACE,
  DEATH_GONE,
  DEATH_HOVER_LIFT,
  DEATH_LAUNCH,
  DEATH_VOICE,
  deathCrystal,
  deathCrystalPoint,
  deathTemper,
} from '../src/render/smith_heart_fx/final_death_core';
import {
  DEATH_EYE_GAP,
  DEATH_FACE_END,
  DEATH_RIM_BACK,
  deathEyes,
  deathFaceEmbers,
  deathFaceRim,
} from '../src/render/smith_heart_fx/final_death_face_core';
import {
  DEATH_RENT,
  DEATH_RENT_OPEN,
  DEATH_RENT_R,
  type DeathRentLook,
  deathRent,
  deathRentPoint,
} from '../src/render/smith_heart_fx/final_death_rent_core';
import {
  deathReturnShot,
  huskRadius,
  RETURN_FOV,
  returnShotScore,
} from '../src/render/smith_heart_fx/final_death_return_core';
import {
  DEATH_ASH_LEVEL,
  DEATH_ASH_TONE,
  type DeathSkinPristine,
  type DeathSkinValues,
  deathSkinValues,
} from '../src/render/smith_heart_fx/final_death_skin_core';

const vals = (): DeathSkinValues => ({
  mix: 0,
  tr: 0,
  tg: 0,
  tb: 0,
  gr: 0,
  gg: 0,
  gb: 0,
  intensity: 0,
  er: 0,
  eg: 0,
  eb: 0,
  r: 0,
  g: 0,
  b: 0,
  metalness: 0,
  roughness: 0,
});
/** The shipped hammer body's authored material (the GLB's Mat_Hammer). */
const HAMMER: DeathSkinPristine = {
  name: 'Mat_Hammer',
  textured: true,
  intensity: 1.3,
  er: 1,
  eg: 0.83,
  eb: 0.5,
  r: 1,
  g: 1,
  b: 1,
  metalness: 1,
  roughness: 0.9,
};

describe('the cooling skin', () => {
  it('lands the painted titan-king on a neutral, dull, unlit ash grey once cold', () => {
    const v = deathSkinValues(HAMMER, deathTemper(DEATH_END + 600, false), vals());
    // The hook pulls the paint almost all the way to its luminance times the
    // ash tone: grey, never the painted elements' colours.
    expect(v.mix).toBeGreaterThan(0.9);
    expect(v.tr).toBeCloseTo(DEATH_ASH_TONE.r, 5);
    expect(v.tg).toBeCloseTo(DEATH_ASH_TONE.g, 5);
    expect(v.tb).toBeCloseTo(DEATH_ASH_TONE.b, 5);
    // A neutral tone a breath cool (the room's light is warm).
    expect(Math.max(v.tr, v.tg, v.tb) - Math.min(v.tr, v.tg, v.tb)).toBeLessThan(0.15);
    expect(v.tb).toBeGreaterThanOrEqual(v.tg);
    expect(v.tg).toBeGreaterThanOrEqual(v.tr);
    // The stone a shade darker than the living paint.
    expect(v.r).toBeCloseTo(HAMMER.r * DEATH_ASH_LEVEL, 5);
    // Dull stone: the metal no longer mirrors the room; no glow at all.
    expect(v.metalness).toBeLessThan(0.05);
    expect(v.roughness).toBeCloseTo(1, 5);
    expect(v.intensity).toBe(0);
    expect(v.gr + v.gg + v.gb).toBe(0);
  });

  it('glows the whole body white-hot, then orange, then cherry red, then out', () => {
    const at = (t: number) => deathSkinValues(HAMMER, deathTemper(t, false), vals());
    const hot = at(2);
    const orange = at((DEATH_COOL.from + DEATH_COOL.red) / 2);
    const cherry = at(DEATH_COOL.red);
    const cold = at(DEATH_COOL.grey + 0.5);
    // White-hot: bright, its green and blue well up (near white).
    expect(hot.gr).toBeGreaterThan(1);
    expect(hot.gg / hot.gr).toBeGreaterThan(0.7);
    expect(hot.gb / hot.gr).toBeGreaterThan(0.4);
    // Orange: red-led, green about a third, blue nearly gone.
    expect(orange.gg / orange.gr).toBeGreaterThan(0.15);
    expect(orange.gg / orange.gr).toBeLessThan(0.6);
    expect(orange.gb / orange.gr).toBeLessThan(0.15);
    // Cherry red: deep red, dimmer than the orange.
    expect(cherry.gg / cherry.gr).toBeLessThan(0.15);
    expect(cherry.gr).toBeLessThan(orange.gr);
    // Cold: no heat left at all.
    expect(cold.gr + cold.gg + cold.gb).toBe(0);
    // The paint follows: pulled to the heat's colour while it burns.
    expect(hot.mix).toBeGreaterThan(0.4);
    expect(cherry.tr).toBeGreaterThan(cherry.tg * 5);
  });

  it('runs white-gold, through orange, to a cherry red as it cools', () => {
    const hot = deathSkinValues(HAMMER, deathTemper(3, false), vals());
    expect(hot.intensity).toBeGreaterThan(HAMMER.intensity);
    expect(hot.eg / hot.er).toBeGreaterThan(0.6);
    const red = deathSkinValues(HAMMER, deathTemper(DEATH_COOL.red, false), vals());
    expect(red.er).toBeGreaterThan(0.7);
    expect(red.eg / red.er).toBeLessThan(0.2);
    expect(red.eb / red.er).toBeLessThan(0.1);
    // The cracks' light shrinks away as the grey comes in.
    const late = deathSkinValues(
      HAMMER,
      deathTemper((DEATH_COOL.red + DEATH_COOL.grey) / 2 + 0.8, false),
      vals(),
    );
    expect(late.intensity).toBeLessThan(red.intensity * 0.5);
  });

  it('never writes a clipped white-hot mirror over the close-up', () => {
    const peak = deathTemper(1.5, false).glow;
    const face = deathTemper(DEATH_FACE + 2, false);
    expect(face.glow).toBeLessThan(peak);
    const v = deathSkinValues(HAMMER, face, vals());
    expect(v.metalness).toBeLessThan(HAMMER.metalness);
    // No lift of the painted albedo while it burns.
    expect(v.r).toBeLessThanOrEqual(HAMMER.r);
  });

  it('greys an untextured part through the same hook (its own colour dimmed, then desaturated)', () => {
    const icicle: DeathSkinPristine = {
      ...HAMMER,
      name: 'Mat_Icicle',
      textured: false,
      r: 0.7,
      g: 0.92,
      b: 1,
    };
    const v = deathSkinValues(icicle, deathTemper(DEATH_END + 1, false), vals());
    expect(v.mix).toBeGreaterThan(0.9);
    expect(v.r).toBeCloseTo(0.7 * DEATH_ASH_LEVEL, 5);
    expect(v.b).toBeCloseTo(1 * DEATH_ASH_LEVEL, 5);
  });
});

describe("the close-up's eyes", () => {
  const lineEnd = DEATH_VOICE[0].at + DEATH_VOICE[0].seconds;

  it('kindle with the close-up, flicker as it speaks, and go out with the line', () => {
    expect(deathEyes(DEATH_FACE - 1)).toBe(0);
    expect(deathEyes(DEATH_FACE + 0.6)).toBeGreaterThan(0.3);
    expect(deathEyes(lineEnd)).toBe(0);
    expect(deathEyes(lineEnd + 3)).toBe(0);
    // A flicker, not a steady lamp: the level moves within the line.
    let lo = 1;
    let hi = 0;
    for (let t = DEATH_FACE + 1; t < DEATH_FACE + 4; t += 0.05) {
      lo = Math.min(lo, deathEyes(t));
      hi = Math.max(hi, deathEyes(t));
    }
    expect(hi - lo).toBeGreaterThan(0.2);
    // Fading through the last words.
    expect(deathEyes(lineEnd - 0.3)).toBeLessThan(deathEyes(DEATH_FACE + 2) + 0.01);
  });

  it('sits the eyes either side of the head socket at the arrival eyes gap, the rim behind', () => {
    // The new rig's own eye place (final_arrival_beam.ts paints its eyes 0.55
    // yd either side of the same socket); no old-rig bone-frame offsets.
    expect(DEATH_EYE_GAP).toBe(0.55);
    expect(DEATH_RIM_BACK).toBeGreaterThan(0);
    expect(DEATH_RIM_BACK).toBeLessThan(0.2);
  });

  it('lights the rim and the embers only through the close-up', () => {
    expect(deathFaceRim(DEATH_FACE + 1)).toBeCloseTo(1, 3);
    expect(deathFaceRim(DEATH_FACE_END + 0.1)).toBe(0);
    expect(deathFaceEmbers(DEATH_FACE + 1)).toBeGreaterThan(0.9);
    expect(deathFaceEmbers(DEATH_FACE_END)).toBe(0);
    expect(deathFaceEmbers(2)).toBe(0);
  });
});

describe('the vault tearing open for the crystal', () => {
  const look = (): DeathRentLook => ({ deck: 0, open: 0, rim: 0, crack: 0, shaft: 0, dust: 0 });

  it('cracks, splits wide for the launch, then closes and is gone', () => {
    expect(deathRent(DEATH_RENT.gather - 0.1, look()).deck).toBe(0);
    const crack = deathRent(DEATH_RENT.split, look());
    expect(crack.open).toBeGreaterThan(0);
    expect(crack.open).toBeLessThan(0.1);
    const wide = deathRent(DEATH_LAUNCH, look());
    expect(wide.open).toBeCloseTo(DEATH_RENT_OPEN, 2);
    expect(wide.shaft).toBeGreaterThan(0.9);
    expect(wide.rim).toBeGreaterThan(0.9);
    expect(wide.dust).toBeGreaterThan(0.5);
    const closing = deathRent(DEATH_RENT.close + 1, look());
    expect(closing.open).toBeLessThan(wide.open);
    const gone = deathRent(DEATH_RENT.gone, look());
    expect(gone).toEqual({ deck: 0, open: 0, rim: 0, crack: 0, shaft: 0, dust: 0 });
    expect(DEATH_RENT.gone).toBeLessThan(DEATH_END);
  });

  it('sits on the flight line, so the crystal passes through the open gap', () => {
    const chest = { x: 40, y: 12, z: -30 };
    const hover = { x: chest.x, y: chest.y + DEATH_HOVER_LIFT, z: chest.z };
    const gap = deathRentPoint(hover, { x: 0, y: 0, z: 0 });
    // Find where the climbing crystal crosses the vault's height.
    let crossed: { x: number; y: number; z: number; t: number } | null = null;
    for (let t = DEATH_LAUNCH; t < DEATH_GONE; t += 0.005) {
      const p = deathCrystalPoint(t, chest, deathCrystal(t), { x: 0, y: 0, z: 0 });
      if (p.y >= gap.y) {
        crossed = { ...p, t };
        break;
      }
    }
    expect(crossed).not.toBeNull();
    if (!crossed) return;
    const off = Math.hypot(crossed.x - gap.x, crossed.z - gap.z);
    expect(off).toBeLessThan(DEATH_RENT_R * 0.2);
    // ...and the gap is open when it gets there.
    expect(deathRent(crossed.t, look()).open).toBeGreaterThan(0.4);
  });

  it('makes the torn crystal big enough to read', () => {
    expect(DEATH_CRYSTAL_SCALE).toBeGreaterThanOrEqual(1.5);
    expect(deathCrystal(DEATH_LAUNCH - 0.5).scale).toBeGreaterThan(1.2);
    // Held big as it climbs away into the sky.
    expect(deathCrystal(DEATH_GONE - 0.1).scale).toBeGreaterThan(deathCrystal(DEATH_LAUNCH).scale);
  });
});

describe('the return shot', () => {
  const height = 20;
  const out = () => ({ px: 0, py: 0, pz: 0, tx: 0, ty: 0, tz: 0, fov: 0, pick: -1 });
  const ok = (
    s: ReturnType<typeof out>,
    viewer: { x: number; y: number; z: number },
    portal: { x: number; y: number; z: number },
    foot: { x: number; y: number; z: number },
  ) => {
    // Clear of the husk.
    expect(Math.hypot(s.px - foot.x, s.pz - foot.z)).toBeGreaterThan(huskRadius(height) + 3);
    // No penalty: whole or out of frame, never covering the viewer or portal.
    expect(returnShotScore(s.px, s.py, s.pz, s.tx, s.ty, s.tz, viewer, portal, foot, height)).toBe(
      0,
    );
  };

  it('frames the viewer and the portal from straight back when the husk is clear', () => {
    const viewer = { x: 0, y: 0, z: 0 };
    const portal = { x: 0, y: 0, z: 40 };
    const foot = { x: 90, y: 0, z: 20 };
    const s = deathReturnShot(viewer, portal, foot, height, 0.5, out());
    expect(s.pick).toBe(0);
    expect(s.pz).toBeLessThan(viewer.z);
    ok(s, viewer, portal, foot);
    expect(s.fov).toBe(RETURN_FOV);
  });

  it('swings clear when the viewer stands right against the corpse', () => {
    const viewer = { x: 0, y: 0, z: 0 };
    const portal = { x: 0, y: 0, z: 40 };
    // The husk right behind the viewer, where the straight-back camera goes.
    const foot = { x: 0, y: 0, z: -11 };
    const straight = returnShotScore(0, 5, -11, 0, 2.4, 14, viewer, portal, foot, height);
    expect(straight).toBe(Number.POSITIVE_INFINITY);
    const s = deathReturnShot(viewer, portal, foot, height, 0.5, out());
    expect(s.pick).not.toBe(0);
    ok(s, viewer, portal, foot);
  });

  it('never lets the husk beside the viewer cut the frame or cover the way out', () => {
    const viewer = { x: 0, y: 0, z: 0 };
    const portal = { x: 0, y: 0, z: 40 };
    for (const foot of [
      { x: 9, y: 0, z: 0 },
      { x: -9, y: 0, z: 2 },
      { x: 6, y: 0, z: -8 },
      { x: -5, y: 0, z: 10 },
    ]) {
      const s = deathReturnShot(viewer, portal, foot, height, 0.5, out());
      ok(s, viewer, portal, foot);
      // Stable: the same scene picks the same place every frame.
      expect(deathReturnShot(viewer, portal, foot, height, 0.9, out()).pick).toBe(s.pick);
    }
  });
});
