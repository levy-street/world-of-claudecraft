// The Armory try-on's character framing (src/render/armory_preview_framing_core.ts). The
// stage draws the player's own character now, and an orc stands taller than the plain body
// the camera was set for: its head left the top of the frame.
import { describe, expect, it } from 'vitest';
import {
  ARMORY_CHARACTER_FRAMING,
  armoryCharacterFraming,
} from '../src/render/armory_preview_framing_core';
import { wocRaceDrawnHeight } from '../src/render/characters/woc_race_core';

/** The highest point the camera sees on the turntable's axis, at the rig's 35 degree fov. */
function topOfFrame(f: { y: number; z: number; lookY: number }): number {
  const pitch = Math.atan2(f.lookY - f.y, f.z);
  return f.y + f.z * Math.tan(pitch + (17.5 * Math.PI) / 180);
}

describe("the Armory try-on's character framing", () => {
  it('is the plain framing for the plain body, and for a height that is no number', () => {
    expect(ARMORY_CHARACTER_FRAMING).toEqual({ y: 1.5, z: 5.4, lookY: 1.25 });
    expect(armoryCharacterFraming()).toEqual(ARMORY_CHARACTER_FRAMING);
    expect(armoryCharacterFraming(1)).toEqual(ARMORY_CHARACTER_FRAMING);
    expect(armoryCharacterFraming(Number.NaN)).toEqual(ARMORY_CHARACTER_FRAMING);
    expect(armoryCharacterFraming(Number.POSITIVE_INFINITY)).toEqual(ARMORY_CHARACTER_FRAMING);
  });

  it('pulls back about the ground for a taller body, so the frame grows with it', () => {
    const tall = armoryCharacterFraming(1.2);
    expect(tall.y).toBeCloseTo(1.8, 10);
    expect(tall.z).toBeCloseTo(6.48, 10);
    expect(tall.lookY).toBeCloseTo(1.5, 10);
    // the frame's top rises in step: a body 1.2 times as tall fills the same share of it
    expect(topOfFrame(tall)).toBeCloseTo(topOfFrame(ARMORY_CHARACTER_FRAMING) * 1.2, 10);
  });

  it('keeps the plain framing for a shorter body: a gnome stands smaller, true to its size', () => {
    expect(armoryCharacterFraming(0.7)).toEqual(ARMORY_CHARACTER_FRAMING);
    expect(armoryCharacterFraming(0)).toEqual(ARMORY_CHARACTER_FRAMING);
    expect(armoryCharacterFraming(-3)).toEqual(ARMORY_CHARACTER_FRAMING);
  });

  it('gives every race that stands taller than a human more frame, and no race less', () => {
    const plainTop = topOfFrame(ARMORY_CHARACTER_FRAMING);
    let taller = 0;
    for (const race of ['human', 'orc', 'gnome', 'goblin'] as const) {
      for (const fit of ['male', 'female'] as const) {
        const tall = wocRaceDrawnHeight(race, fit);
        const top = topOfFrame(armoryCharacterFraming(tall));
        if (tall > 1) {
          taller++;
          expect(top / plainTop, `${race} ${fit}`).toBeCloseTo(tall, 10);
        } else {
          expect(top, `${race} ${fit}`).toBe(plainTop);
        }
      }
    }
    // (the orcs: a case that never ran would prove nothing)
    expect(taller).toBeGreaterThanOrEqual(2);
  });
});
