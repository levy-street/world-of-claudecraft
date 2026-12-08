// The race face build's feature places (scripts/assets/woc_character/race_face_features.mjs
// raceLandmarks), on a small made-up face: the fit carries the human head's mouth and nose
// onto a race's face, and where a sculpt misreads (an orc's jaw juts further forward than his
// flat nose, and the fit carries the human mouth onto that jaw), the face's job states its
// mouth line and nose tip (RACE_FACE_HINTS). A nostril stud is carried out to the race's own
// nostril wing (nostrilOnWing), and a lip piercing off the race's own lower lip edge
// (lipOnEdge). The shipped faces' own places are pinned off their bytes in
// tests/woc_race_files.test.ts.
import { describe, expect, it } from 'vitest';
import {
  type HumanLandmarks,
  lipOnEdge,
  nostrilOnWing,
  raceLandmarks,
} from '../scripts/assets/woc_character/race_face_features.mjs';

/** A face down the midline (y up, z forward, metres): a flat nose whose tip stands at 8.5 cm,
 *  a mouth line at 4.75 cm, and under it a jaw jutting out past the nose; with a ring of neck
 *  below and a few places off the midline so its middle is x = 0. */
function face(): number[][] {
  const verts: number[][] = [];
  const profile: [number, number][] = [
    [0.11, 0.065], // brow
    [0.1, 0.068],
    [0.095, 0.072],
    [0.09, 0.076], // bridge
    [0.085, 0.079], // nose tip
    [0.08, 0.077],
    [0.07, 0.072],
    [0.0625, 0.07], // under the nose
    [0.055, 0.08], // upper lip
    [0.0475, 0.0815], // mouth line
    [0.044, 0.087], // lower lip
    [0.0375, 0.089], // the jaw, furthest forward
    [0.03, 0.084],
    [0.02, 0.078], // chin
  ];
  for (const [y, z] of profile) for (const x of [-0.002, 0, 0.002]) verts.push([x, y, z]);
  // the neck's ring, above its cut
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    verts.push([0.04 * Math.cos(a), -0.05, 0.04 * Math.sin(a)]);
  }
  verts.push([0, -0.07, 0]);
  return verts;
}

/** Where the fit carries the human head's places: onto that jaw (an orc's sculpt). */
const human: Pick<
  HumanLandmarks,
  | 'eyeA'
  | 'eyeB'
  | 'browA'
  | 'browB'
  | 'tip'
  | 'root'
  | 'mouth'
  | 'cornerA'
  | 'cornerB'
  | 'chin'
  | 'earA'
  | 'earB'
> = {
  eyeA: [0.027, 0.098, 0.05],
  eyeB: [-0.027, 0.098, 0.05],
  browA: [0.03, 0.11, 0.06],
  browB: [-0.03, 0.11, 0.06],
  tip: [0, 0.062, 0.076],
  root: [0, 0.093, 0.073],
  mouth: [0, 0.03, 0.083],
  cornerA: [0.029, 0.024, 0.077],
  cornerB: [-0.029, 0.025, 0.077],
  chin: [0, 0.012, 0.086],
  earA: [0.066, 0.081, -0.029],
  earB: [-0.064, 0.081, -0.029],
};

const read = (
  hints?: { mouthY?: number; tipY?: number; browY?: number; lipY?: number },
  extra: number[][] = [],
) => {
  const verts = [...face(), ...extra];
  return raceLandmarks({
    verts,
    plain: verts.map(() => false),
    human,
    // the fit as it is, and no surface to settle on (each place stands where it is carried)
    toRace: (p) => [p[0], p[1], p[2]],
    hit: () => null,
    raceMiddle: [0, 0.06, -0.02],
    hints,
  });
};

describe('a race face whose jaw the fit misreads', () => {
  it('reads the jaw as its nose and its mouth below its lips, with nothing stated', () => {
    const lm = read();
    // the most forward place between the carried mouth and the eyes is the jaw's
    expect(lm.tip[1]).toBeCloseTo(0.0375, 4);
    expect(lm.mouth[1]).toBeCloseTo(0.03, 4);
  });

  it('finds its nose tip round a stated height, past the jaw that juts further', () => {
    const lm = read({ tipY: 0.084 });
    expect(lm.tip[1]).toBeCloseTo(0.085, 4);
    expect(lm.tip[2]).toBeCloseTo(0.079, 4);
  });

  it('puts its mouth on a stated line, as far forward as its lips there, its corners lifted as far', () => {
    const lm = read({ mouthY: 0.0475 });
    expect(lm.mouth[1]).toBe(0.0475);
    // the most forward place within 4 mm of the line: the lower lip's front
    expect(lm.mouth[2]).toBeCloseTo(0.087, 4);
    // each corner lifted by the mouth's own lift (from 3 cm to 4.75 cm)
    expect(lm.cornerA[1]).toBeCloseTo(0.024 + 0.0175, 4);
    expect(lm.cornerB[1]).toBeCloseTo(0.025 + 0.0175, 4);
  });

  it('reads the orc face as his job states it: the nose above the mouth, the jaw neither', () => {
    const lm = read({ mouthY: 0.0475, tipY: 0.084 });
    expect(lm.tip[1]).toBeCloseTo(0.085, 4);
    expect(lm.mouth[1]).toBe(0.0475);
    expect(lm.tip[1] - lm.mouth[1]).toBeGreaterThan(0.03);
  });

  it('keeps the mouth on its lips when a long nose hangs in front of them at that height', () => {
    // a goblin's nose tip hangs in front of his mouth: the most forward place at the stated
    // line is the nose's, standing far out in front of where the fit carried the mouth
    const lm = read({ mouthY: 0.0475 }, [
      [-0.002, 0.047, 0.13],
      [0, 0.047, 0.13],
      [0.002, 0.047, 0.13],
    ]);
    expect(lm.mouth[1]).toBe(0.0475);
    expect(lm.mouth[2]).toBeCloseTo(0.087, 4);
  });

  it('throws when nothing of the face stands at a stated mouth line', () => {
    expect(() => read({ mouthY: 0.2 })).toThrow(/stated mouth line/);
  });

  it('refuses a hint it does not know, or one that is not a height', () => {
    expect(() => read({ mouthy: 0.05 } as never)).toThrow(/only mouthY, tipY, browY and lipY/);
    expect(() => read({ mouthY: '0.05' } as never)).toThrow(/only mouthY, tipY, browY and lipY/);
  });

  it('puts its brows on a stated brow line, as far forward as the face there', () => {
    // a woman's big eyes reach up where the human woman's brows are: her brows stated higher,
    // each on the face's own surface above its carried place (a brow ridge either side)
    const ridge: number[][] = [];
    for (const x of [-0.03, 0.03]) {
      for (const [y, z] of [
        [0.11, 0.06],
        [0.12, 0.065],
        [0.13, 0.062],
      ]) {
        ridge.push([x, y, z], [x, y, z - 0.01]);
      }
    }
    const carried = read(undefined, ridge);
    expect(carried.browA[1]).toBeCloseTo(0.11, 6);
    const lm = read({ browY: 0.12 }, ridge);
    expect(lm.browA[1]).toBe(0.12);
    expect(lm.browB[1]).toBe(0.12);
    // as far forward as the ridge there, each over its own carried brow
    expect(lm.browA[2]).toBeCloseTo(0.065, 6);
    expect(Math.abs(lm.browA[0])).toBeCloseTo(0.03, 6);
    // a line the face has no place on is refused, not guessed
    expect(() => read({ browY: 0.3 }, ridge)).toThrow(/stated brow line/);
  });

  it('hands on its stated lower lip edge for the lip piercing, and none it was not given', () => {
    expect(read({ mouthY: 0.0475, lipY: 0.036 }).lipEdge).toBe(0.036);
    expect(read({ mouthY: 0.0475 }).lipEdge).toBeUndefined();
  });
});

/** Rows of a made-up nose, each `[height, out on its -x side, out on its +x side]`, six places
 *  out each way from `mid` along it. */
function nose(mid: number, rows: [number, number, number][]): number[][] {
  const out: number[][] = [];
  for (const [y, left, right] of rows) {
    for (let k = 0; k <= 5; k++)
      out.push([mid - (k / 5) * left, y, 0.08], [mid + (k / 5) * right, y, 0.08]);
  }
  return out;
}

/** A row every 2 mm from `low` to `high`, each as wide as `width` says at its height. */
function rows(low: number, high: number, width: (y: number) => [number, number]) {
  const out: [number, number, number][] = [];
  for (let j = 0; low + j * 0.002 <= high + 1e-9; j++) {
    const y = low + j * 0.002;
    out.push([y, ...width(y)]);
  }
  return out;
}

describe("a nostril stud on a race's own nose", () => {
  // the human's nose: 1 cm out either side, 5 cm to 7 cm up, its tip low on it at 5.6 cm. The
  // race's (an orc's or a gnome's) from 7 cm to 11 cm up, its middle 3 mm over, lopsided (1.6 cm
  // out to -x, 2.4 cm to +x) where its wings are (up to 8 cm), half that up its bridge, and
  // flaring widest of all at the top (so only its width at the stud's height can give the
  // place); its tip at 7.8 cm. The eye spacing alone carries the stud to x = 4 mm, a millimetre
  // off the race nose's middle, on its front
  const humanNose = nose(
    0,
    rows(0.05, 0.07, () => [0.01, 0.01]),
  );
  const raceNose = nose(
    0.003,
    rows(0.07, 0.11, (y) =>
      y <= 0.0801 ? [0.016, 0.024] : y < 0.0999 ? [0.008, 0.012] : [0.03, 0.03],
    ),
  );
  const carried = [0.004, 0.082, 0.118];
  const wing = (
    site: number[],
    over: Partial<Parameters<typeof nostrilOnWing>[0]> = {},
  ): number[] =>
    nostrilOnWing({
      site,
      humanNose,
      humanTip: [0, 0.056, 0.09],
      humanMid: 0,
      raceNose,
      raceTip: [0.003, 0.078, 0.12],
      raceMid: 0.003,
      carried,
      ...over,
    });
  // the human stud 60% of the way out on its +x side, 7/12 of the way up from its nose's lowest
  // place to its tip: the race's at 7/12 of the way up its own, at 7.47 cm
  const up = 0.07 + (0.0035 / 0.006) * 0.008;

  it('sits as far out across a wider nose as the human stud sits across its own, on its side', () => {
    const at = wing([0.006, 0.0535, 0.085]);
    expect(at[0]).toBeCloseTo(0.003 + 0.6 * 0.024, 6);
    expect(at[1]).toBeCloseTo(up, 6);
    // its depth is the carried one (the build settles it on the nose after)
    expect(at[2]).toBe(0.118);
    // the other side of the face takes the race nose's own width on that side
    expect(wing([-0.006, 0.0535, 0.085])[0]).toBeCloseTo(0.003 - 0.6 * 0.016, 6);
  });

  it("holds one past the human nose's edge to the race nose's edge, either side", () => {
    expect(wing([0.012, 0.0535, 0.085])[0]).toBeCloseTo(0.003 + 0.024, 6);
    expect(wing([-0.012, 0.0535, 0.085])[0]).toBeCloseTo(0.003 - 0.016, 6);
  });

  it("never takes the height past the race nose's own span", () => {
    // a stud under the human nose's lowest place sits at the race nose's lowest place
    expect(wing([0.006, 0.045, 0.085])[1]).toBeCloseTo(0.07, 6);
  });

  it('keeps the carried sideways place and depth where the race nose has no width on that side', () => {
    const oneSided = nose(
      0.003,
      rows(0.07, 0.11, () => [0.016, 0]),
    );
    const at = wing([0.006, 0.0535, 0.085], { raceNose: oneSided });
    expect(at[0]).toBe(0.004);
    expect(at[1]).toBeCloseTo(up, 6);
    expect(at[2]).toBe(0.118);
  });

  it('keeps the carried height when the race nose has no rise from its lowest place to its tip', () => {
    expect(wing([0.006, 0.0535, 0.085], { raceTip: [0.003, 0.07, 0.12] })[1]).toBe(0.082);
  });

  it('leaves the carried place when either nose is missing or too small to measure', () => {
    expect(wing([0.006, 0.0535, 0.085], { raceNose: raceNose.slice(0, 5) })).toEqual(carried);
    expect(wing([0.006, 0.0535, 0.085], { humanNose: undefined })).toEqual(carried);
    expect(wing([0.006, 0.0535, 0.085], { humanNose: [] })).toEqual(carried);
  });
});

describe("a lip piercing off a race's own lower lip edge", () => {
  const carried = [0.014, 0.0563, 0.1544];

  it("hangs a woman's bar as far under the race's lip edge as the human woman's hangs under hers", () => {
    // the human woman's bar middle 1.1 mm under her lip's edge; a race face 1.4 times as wide
    const at = lipOnEdge({
      site: [0.022, 0.0308, 0.091],
      humanEdge: 0.0319,
      raceEdge: 0.0542,
      scale: 1.4,
      carried,
    });
    expect(at[1]).toBeCloseTo(0.0542 - 0.0011 * 1.4, 6);
    // sideways and depth as carried (the build finds the face's front there after)
    expect(at[0]).toBe(0.014);
    expect(at[2]).toBe(0.1544);
    // under the race's edge, where the mouth line alone had it high on the lip
    expect(at[1]).toBeLessThan(0.0542);
    expect(carried[1]).toBeGreaterThan(0.0542);
  });

  it("sets a man's ring as far over the race's lip edge as the human man's sits over his", () => {
    const at = lipOnEdge({
      site: [0.01, 0.01475, 0.114],
      humanEdge: 0.0137,
      raceEdge: 0.0365,
      scale: 1.09,
      carried: [0.006, 0.0445, 0.0885],
    });
    expect(at[1]).toBeCloseTo(0.0365 + 0.00105 * 1.09, 6);
  });

  it('leaves the carried place without both edges stated', () => {
    const site = [0.022, 0.0308, 0.091];
    expect(lipOnEdge({ site, humanEdge: undefined, raceEdge: 0.05, scale: 1, carried })).toEqual(
      carried,
    );
    expect(lipOnEdge({ site, humanEdge: 0.0319, raceEdge: undefined, scale: 1, carried })).toEqual(
      carried,
    );
  });

  it('refuses a human edge its piece stands far off (the human head changed)', () => {
    expect(() =>
      lipOnEdge({
        site: [0.022, 0.045, 0.09],
        humanEdge: 0.0319,
        raceEdge: 0.05,
        scale: 1,
        carried,
      }),
    ).toThrow(/measure the edge again/);
  });
});
