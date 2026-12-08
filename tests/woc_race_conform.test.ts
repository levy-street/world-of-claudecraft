// A race body's fit under worn armor: the arithmetic (woc_race_conform_core.ts) and the
// geometry a character draws for its kit (woc_race_conform.ts).
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  geometryLodLevelOf,
  geometryLodSourceOf,
  geometryLodVariant,
  setGeometryLod,
} from '../src/render/assets/geometry_lod';
import { recordWocArmorFitCopy } from '../src/render/characters/woc_race_armor_fit_core';
import {
  prepareWocRaceConform,
  releaseWocRaceConform,
  resetWocConformFieldsForTest,
  WOC_CONFORM_POOL,
  WocRaceConform,
  wocConformKit,
} from '../src/render/characters/woc_race_conform';
import {
  addArmorCells,
  type ConformGrid,
  type ConformNeck,
  conformBack,
  conformCellKey,
  conformCellWeight,
  conformCollarSectors,
  conformField,
  conformKitFit,
  conformNeck,
  conformPositions,
  conformWeights,
  sampleConformField,
  WOC_CONFORM_BACK,
  WOC_CONFORM_BACK_FAR,
  WOC_CONFORM_BACK_HIGH,
  WOC_CONFORM_BACK_LOW,
  WOC_CONFORM_BACK_SIDE,
  WOC_CONFORM_CELL,
  WOC_CONFORM_COLLAR_ALL,
  WOC_CONFORM_COLLAR_HIGH,
  WOC_CONFORM_COLLAR_NEAR,
  WOC_CONFORM_NECK_TARGET,
  WOC_CONFORM_RINGS,
  WOC_CONFORM_ROBE,
  WOC_CONFORM_ROBE_TARGET,
  WOC_CONFORM_TARGET,
} from '../src/render/characters/woc_race_conform_core';

const CELL = WOC_CONFORM_CELL;

afterEach(() => resetWocConformFieldsForTest());

describe('the armor grid', () => {
  it('marks the cells a triangle passes through, its middle as well as its corners', () => {
    // one large plate, twenty cells across: a corner-only test would mark three cells
    const cells = new Set<number>();
    addArmorCells(cells, [0, 0, 0, 20 * CELL, 0, 0, 0, 20 * CELL, 0], null);
    expect(cells.has(conformCellKey(0, 0, 0))).toBe(true);
    expect(cells.has(conformCellKey(19, 0, 0))).toBe(true);
    expect(cells.has(conformCellKey(0, 19, 0))).toBe(true);
    // well inside the face
    expect(cells.has(conformCellKey(5, 5, 0))).toBe(true);
    expect(cells.has(conformCellKey(9, 9, 0))).toBe(true);
    // and nothing beyond the hypotenuse or off the plate's plane
    expect(cells.has(conformCellKey(15, 15, 0))).toBe(false);
    expect(cells.has(conformCellKey(5, 5, 2))).toBe(false);
    // every cell under the triangle is marked: no hole a body vertex could show through
    for (let x = 0; x < 19; x++) {
      for (let y = 0; x + y < 18; y++) {
        expect(cells.has(conformCellKey(x, y, 0)), `${x},${y}`).toBe(true);
      }
    }
  });

  it('reads an index list and takes the vertices through a matrix', () => {
    const positions = [0, 0, 0, CELL, 0, 0, 0, CELL, 0, 9, 9, 9];
    const plain = new Set<number>();
    addArmorCells(plain, positions, [0, 1, 2]);
    expect(plain.has(conformCellKey(0, 0, 0))).toBe(true);
    // the unindexed fourth vertex draws nothing
    expect(plain.has(conformCellKey(180, 180, 180))).toBe(false);
    // moved ten cells along x and three along z
    const moved = new Set<number>();
    const matrix = new THREE.Matrix4().makeTranslation(10 * CELL, 0, 3 * CELL).elements;
    addArmorCells(moved, positions, [0, 1, 2], matrix);
    expect(moved.has(conformCellKey(10, 0, 3))).toBe(true);
    expect(moved.has(conformCellKey(0, 0, 0))).toBe(false);
  });

  it('falls from 1 at the armor to nothing a few cells out, evenly', () => {
    const field = conformField([conformCellKey(0, 0, 0)]);
    expect(conformCellWeight(field, 0, 0, 0)).toBe(1);
    for (let ring = 1; ring <= WOC_CONFORM_RINGS; ring++) {
      const expected = 1 - ring / (WOC_CONFORM_RINGS + 1);
      expect(conformCellWeight(field, ring, 0, 0), `ring ${ring}`).toBeCloseTo(expected, 12);
      expect(conformCellWeight(field, 0, -ring, 0), `ring ${ring}`).toBeCloseTo(expected, 12);
    }
    expect(conformCellWeight(field, WOC_CONFORM_RINGS + 1, 0, 0)).toBe(0);
    // a ring is cells one FACE away: the diagonal neighbour is two rings out
    expect(conformCellWeight(field, 1, 1, 0)).toBeCloseTo(1 - 2 / (WOC_CONFORM_RINGS + 1), 12);
  });

  it('is one dense block round the armor: every ring inside it, nothing kept beyond', () => {
    // two armor cells ten apart on x, far from the grid's origin, one of them named twice
    const a = conformCellKey(-40, 7, 3);
    const b = conformCellKey(-30, 7, 3);
    const field = conformField([a, b, a]);
    const r = WOC_CONFORM_RINGS;
    expect([field.x0, field.y0, field.z0]).toEqual([-40 - r, 7 - r, 3 - r]);
    expect([field.nx, field.ny, field.nz]).toEqual([11 + 2 * r, 1 + 2 * r, 1 + 2 * r]);
    expect(field.level).toHaveLength(field.nx * field.ny * field.nz);
    expect(field.top).toBe(r + 1);
    expect(conformCellWeight(field, -40, 7, 3)).toBe(1);
    expect(conformCellWeight(field, -30, 7, 3)).toBe(1);
    // between the two, past both reaches
    expect(conformCellWeight(field, -35, 7, 3)).toBe(0);
    // the outermost ring sits on the block's own face, and one cell further is outside it
    expect(conformCellWeight(field, -40 - r, 7, 3)).toBeCloseTo(1 / (r + 1), 12);
    expect(conformCellWeight(field, -41 - r, 7, 3)).toBe(0);
    expect(conformCellWeight(field, -40, 7 + r, 3)).toBeCloseTo(1 / (r + 1), 12);
    expect(conformCellWeight(field, -40, 7, 3 - r - 1)).toBe(0);
    // no armor at all: an empty field that reads nothing anywhere
    const none = conformField([]);
    expect(none.level).toHaveLength(0);
    expect(conformCellWeight(none, 0, 0, 0)).toBe(0);
    expect(sampleConformField(none, 0, 0, 0)).toBe(0);
  });

  it('samples smoothly between cell centres and reads nothing far from the armor', () => {
    const field = conformField([conformCellKey(0, 0, 0)], 0);
    const centre = CELL / 2;
    expect(sampleConformField(field, centre, centre, centre)).toBeCloseTo(1, 12);
    // half way to the next (empty) cell centre along x
    expect(sampleConformField(field, CELL, centre, centre)).toBeCloseTo(0.5, 12);
    expect(sampleConformField(field, 1.5 * CELL, centre, centre)).toBeCloseTo(0, 12);
    expect(sampleConformField(field, 40 * CELL, 0, 0)).toBe(0);
    // outside the grid's reach altogether
    expect(sampleConformField(field, 1e6, 0, 0)).toBe(0);
  });
});

describe('how far a body tucks', () => {
  /** A plate in the z = 0 plane covering x and y from 0 to ten cells. */
  function plateField(): ConformGrid {
    const cells = new Set<number>();
    const s = 10 * CELL;
    addArmorCells(cells, [0, 0, 0, s, 0, 0, 0, s, 0, s, 0, 0, s, s, 0, 0, s, 0], null);
    return conformField(cells);
  }
  const mid = 5 * CELL;

  it('tucks a vertex the armor covers all the way, and leaves a bare one alone', () => {
    const field = plateField();
    // vertex 0 pokes two cells out through the middle of the plate, its tucked place on it;
    // vertex 1 is the same bulge thirty cells away from any armor
    const base = [mid, mid, 2 * CELL, 40 * CELL, mid, 2 * CELL];
    const delta = [0, 0, -2 * CELL, 0, 0, -2 * CELL];
    const weights = new Float32Array(2);
    expect(conformWeights(base, delta, field, weights)).toBe(true);
    expect(weights[0]).toBe(1);
    expect(weights[1]).toBe(0);
    const out = new Float32Array(6);
    conformPositions(base, delta, weights, out);
    expect([...out.slice(0, 3)]).toEqual([
      Math.fround(mid),
      Math.fround(mid),
      Math.fround(2 * CELL - 2 * CELL),
    ]);
    expect([...out.slice(3)]).toEqual([
      Math.fround(40 * CELL),
      Math.fround(mid),
      Math.fround(2 * CELL),
    ]);
  });

  it('counts armor near the tucked place even when the body stands far off it', () => {
    // a belly a whole eight cells proud of the plate that sits on the shared body's surface:
    // nothing is near the vertex itself, but its tucked place is right under the plate
    const field = plateField();
    const base = [mid, mid, 8 * CELL];
    const delta = [0, 0, -8 * CELL];
    expect(sampleConformField(field, base[0], base[1], base[2])).toBe(0);
    const weights = new Float32Array(1);
    conformWeights(base, delta, field, weights);
    expect(weights[0]).toBe(1);
  });

  it('never moves a vertex whose tucked place is its own, however much armor is on it', () => {
    const field = plateField();
    const weights = new Float32Array([0.7]);
    expect(conformWeights([mid, mid, 0], [0, 0, 0], field, weights)).toBe(false);
    expect(weights[0]).toBe(0);
  });

  it('blends at the edge of a piece, and moves two vertices at one place alike', () => {
    const field = plateField();
    const weights = new Float32Array(6);
    // along x, from inside the plate out past its edge at ten cells, all the same bulge
    const xs = [8, 11, 12.5, 13, 16];
    const base: number[] = [];
    const delta: number[] = [];
    for (const x of xs) {
      base.push(x * CELL, mid, CELL);
      delta.push(0, 0, -CELL);
    }
    // a texture seam: a second vertex exactly where the third one stands, in the blend
    base.push(12.5 * CELL, mid, CELL);
    delta.push(0, 0, -CELL);
    conformWeights(base, delta, field, weights);
    expect(weights[0]).toBe(1);
    // still whole just past the edge: a piece's rim never shows the body's own build
    expect(weights[1]).toBe(1);
    expect(weights[4]).toBe(0);
    // falling across the blend, in more than one step
    for (let i = 1; i < xs.length; i++) {
      expect(weights[i], `x=${xs[i]}`).toBeLessThanOrEqual(weights[i - 1]);
    }
    for (const i of [2, 3]) {
      expect(weights[i], `x=${xs[i]}`).toBeGreaterThan(0);
      expect(weights[i], `x=${xs[i]}`).toBeLessThan(1);
    }
    expect(weights[3]).toBeLessThan(weights[2]);
    expect(weights[5]).toBe(weights[2]);
  });
});

// A rig in bind space: x to its left, y up, z to its front; the chest joint at the origin
// and the neck joint U above it, an upper arm out to each side.
const U = 4 * CELL;
const RIG = {
  chest: [0, 0, 0],
  neck: [0, U, 0],
  left: [U, U, 0],
  right: [-U, U, 0],
} as const;
const rigNeck = (): ConformNeck => {
  const neck = conformNeck(RIG.chest, RIG.neck, RIG.left, RIG.right);
  if (!neck) throw new Error('the test rig has a neck');
  return neck;
};
/** A flat quad facing the neck from behind, `behind` neck units back, from `x0` to `x1`
 *  across and `up0` to `up1` above the neck joint (all in neck units), as two triangles. */
function quadBehind(behind: number, x0: number, x1: number, up0: number, up1: number): number[] {
  const z = -behind * U;
  const lo = U + up0 * U;
  const hi = U + up1 * U;
  return [
    ...[x0 * U, lo, z, x1 * U, lo, z, x0 * U, hi, z],
    ...[x1 * U, lo, z, x1 * U, hi, z, x0 * U, hi, z],
  ];
}

describe('the neck of a rig', () => {
  it('reads up the spine and straight behind the neck off the joints, at any size', () => {
    const neck = rigNeck();
    expect([neck.x, neck.y, neck.z]).toEqual([0, U, 0]);
    expect([neck.ux, neck.uy, neck.uz]).toEqual([0, 1, 0]);
    // x to the left, y up, z to the front: behind is -z
    expect(neck.bx).toBeCloseTo(0, 12);
    expect(neck.by).toBeCloseTo(0, 12);
    expect(neck.bz).toBeCloseTo(-1, 12);
    expect(neck.unit).toBe(U);
    // the same rig lying on its back and a hundred times the size: the same frame, turned
    const turned = conformNeck([0, 0, 0], [0, 0, 100], [100, 0, 100], [-100, 0, 100]);
    expect(turned?.unit).toBe(100);
    expect([turned?.ux, turned?.uy, turned?.uz]).toEqual([0, 0, 1]);
    expect(turned?.by).toBeCloseTo(1, 12);
    // arms that are not level still give a behind that is square to the spine
    const tilted = conformNeck(RIG.chest, RIG.neck, [U, 2 * U, 0], [-U, 0, 0]);
    expect(tilted?.bz).toBeCloseTo(-1, 12);
    expect(tilted?.by).toBeCloseTo(0, 12);
  });

  it('is nothing on a rig whose joints give no frame', () => {
    // the chest and the neck at one place: no way up
    expect(conformNeck([0, 1, 0], [0, 1, 0], RIG.left, RIG.right)).toBeNull();
    // both arms at one place, and arms in line with the spine: no way round
    expect(conformNeck(RIG.chest, RIG.neck, [1, 1, 0], [1, 1, 0])).toBeNull();
    expect(conformNeck(RIG.chest, RIG.neck, [0, 3 * U, 0], [0, -U, 0])).toBeNull();
    expect(conformNeck(RIG.chest, [Number.NaN, U, 0], RIG.left, RIG.right)).toBeNull();
  });
});

describe('a collar on the neck', () => {
  it('is armor close behind the neck, all the way across its back', () => {
    const neck = rigNeck();
    // a band a third of a neck unit behind the spine, a little above the neck joint
    expect(conformCollarSectors(neck, quadBehind(0.3, -0.4, 0.4, 0.05, 0.3), null)).toBe(
      WOC_CONFORM_COLLAR_ALL,
    );
    // one triangle of it is enough when it spans the back
    expect(
      conformCollarSectors(neck, quadBehind(0.3, -0.4, 0.4, 0.05, 0.3), [0, 1, 2]),
    ).toBeGreaterThan(0);
  });

  it('is not a neckline that stands off the neck, however wide', () => {
    const neck = rigNeck();
    // a breastplate's back: right behind the neck, but past the reach of a collar
    const off = WOC_CONFORM_COLLAR_NEAR + 0.1;
    expect(conformCollarSectors(neck, quadBehind(off, -1, 1, 0, 0.3), null)).toBe(0);
  });

  it('is not armor below the neck or above it', () => {
    const neck = rigNeck();
    expect(conformCollarSectors(neck, quadBehind(0.3, -0.4, 0.4, -0.6, -0.05), null)).toBe(0);
    const above = WOC_CONFORM_COLLAR_HIGH + 0.05;
    expect(conformCollarSectors(neck, quadBehind(0.3, -0.4, 0.4, above, above + 0.4), null)).toBe(
      0,
    );
  });

  it('is not a pauldron either side of the neck: they never meet behind it', () => {
    const neck = rigNeck();
    // two pieces as near the spine as a collar, each from the side round to the back
    // corner, with the back of the neck open between them
    const leftPad = quadBehind(0.2, 0.08, 0.4, 0.05, 0.3);
    const rightPad = quadBehind(0.2, -0.4, -0.08, 0.05, 0.3);
    const left = conformCollarSectors(neck, leftPad, null);
    const right = conformCollarSectors(neck, rightPad, null);
    expect(left).toBeGreaterThan(0);
    expect(right).toBeGreaterThan(0);
    expect(left | right).not.toBe(WOC_CONFORM_COLLAR_ALL);
    // and a piece in front of the neck is no collar at all
    const front = quadBehind(-0.3, -0.4, 0.4, 0.05, 0.3);
    expect(conformCollarSectors(neck, front, null)).toBe(0);
  });

  it('samples a huge triangle in bounded steps, and still reads a collar off it', () => {
    // guards: a stretched or broken triangle crossing the back of the neck was sampled at a
    // collar's own spacing whatever its size (thousands of steps a side: a stalled dressing
    // pass). One a thousand neck units long, right behind the neck, is read at once.
    const neck = rigNeck();
    const z = -0.3 * U;
    const huge = [-500 * U, U + 0.1 * U, z, 500 * U, U + 0.1 * U, z, 0, U + 0.3 * U, z];
    const started = performance.now();
    const sectors = conformCollarSectors(neck, huge, null);
    expect(performance.now() - started).toBeLessThan(250);
    // (it spans the whole back of the neck: straight behind it at least is found)
    expect(sectors & 0b010).toBe(0b010);
  });

  it('reads the piece through its matrix, like the grid does', () => {
    const neck = rigNeck();
    const band = quadBehind(0.3, -0.4, 0.4, 0.05, 0.3);
    // authored a long way off, brought back by its placement
    const away = band.map((value, i) => (i % 3 === 0 ? value + 50 : value));
    expect(conformCollarSectors(neck, away, null)).toBe(0);
    const back = new THREE.Matrix4().makeTranslation(-50, 0, 0);
    expect(conformCollarSectors(neck, away, null, back.elements)).toBe(WOC_CONFORM_COLLAR_ALL);
  });
});

describe('a piece that hangs down the back', () => {
  it('is armor behind the spine at chest height', () => {
    const neck = rigNeck();
    // a back panel from the nape down to the waist, 0.6 neck units behind the spine
    expect(conformBack(neck, quadBehind(0.6, -0.4, 0.4, -2, 0.2), null)).toBe(true);
    // found off the middle of one large triangle too: no corner of it is at chest height
    expect(conformBack(neck, quadBehind(0.6, -1, 1, -2.2, 0.3), [0, 1, 2])).toBe(true);
  });

  it('is not a hood or a neck guard, which stop at the shoulders', () => {
    const neck = rigNeck();
    const above = WOC_CONFORM_BACK_HIGH + 0.1;
    expect(conformBack(neck, quadBehind(0.3, -0.4, 0.4, above, 0.4), null)).toBe(false);
  });

  it('is not a belt below the chest, a chest piece in front, or a pauldron to the side', () => {
    const neck = rigNeck();
    const below = WOC_CONFORM_BACK_LOW - 0.1;
    expect(conformBack(neck, quadBehind(0.6, -0.4, 0.4, below - 0.5, below), null)).toBe(false);
    expect(conformBack(neck, quadBehind(-0.6, -0.4, 0.4, -2, 0.2), null)).toBe(false);
    const beside = WOC_CONFORM_BACK_SIDE + 0.1;
    expect(conformBack(neck, quadBehind(0.6, beside, beside + 0.6, -2, 0.2), null)).toBe(false);
    expect(conformBack(neck, quadBehind(0.6, -beside - 0.6, -beside, -2, 0.2), null)).toBe(false);
    // nor anything hung far behind the body
    const off = WOC_CONFORM_BACK_FAR + 0.2;
    expect(conformBack(neck, quadBehind(off, -0.4, 0.4, -2, 0.2), null)).toBe(false);
  });

  it('is not a piece that passes chest height only out to one side', () => {
    // guards: a face is asked sample by sample. One that starts behind the nape, above the
    // box, and runs down and far out to the side (a cape's edge, a long shoulder guard) has
    // corners over the spine and a corner at chest height, and still hangs nowhere down the
    // back: every part of it at chest height is far to the side.
    const neck = rigNeck();
    const z = -0.6 * U;
    const y = (up: number): number => U + up * U;
    const slant = [0, y(-0.2), z, 0, y(-0.4), z, 3 * U, y(-1), z];
    expect(conformBack(neck, slant, null)).toBe(false);
  });

  it('samples a huge triangle in bounded steps, and reads the piece through its matrix', () => {
    const neck = rigNeck();
    const z = -0.6 * U;
    const huge = [-500 * U, 0, z, 500 * U, 0, z, 0, -900 * U, z];
    expect(conformBack(neck, huge, null)).toBe(true);
    // guards: a stretched or broken face near the back sampled at a panel's own spacing
    // whatever its size. This one lies level at chest height, a thousand units a side, with
    // the box just outside its long edge: nothing of it is in the box, so every sample is
    // asked. Capped that is a few hundred; uncapped, hundreds of millions.
    const y = 0;
    const miss = [
      ...[-1000 * U, y, -998 * U],
      ...[-1000 * U, y, 1000 * U],
      ...[998 * U, y, 1000 * U],
    ];
    const started = performance.now();
    expect(conformBack(neck, miss, null)).toBe(false);
    expect(performance.now() - started).toBeLessThan(250);
    const panel = quadBehind(0.6, -0.4, 0.4, -2, 0.2);
    const away = panel.map((value, i) => (i % 3 === 0 ? value + 50 : value));
    expect(conformBack(neck, away, null)).toBe(false);
    const back = new THREE.Matrix4().makeTranslation(-50, 0, 0);
    expect(conformBack(neck, away, null, back.elements)).toBe(true);
  });
});

describe('what a kit makes of the neck and the back', () => {
  const ALL = WOC_CONFORM_COLLAR_ALL;
  it('is a collar when its pieces fill the back of the neck between them', () => {
    expect(conformKitFit([0b011, 0b100])).toEqual({ collar: true, robe: false });
    expect(conformKitFit([0b011, 0b001])).toEqual({ collar: false, robe: false });
    expect(conformKitFit([])).toEqual({ collar: false, robe: false });
  });

  it('is a robe only when the pieces that hang down the back make the collar themselves', () => {
    // one garment: a collar and a back
    expect(conformKitFit([WOC_CONFORM_ROBE])).toEqual({ collar: true, robe: true });
    expect(WOC_CONFORM_ROBE).toBe(ALL | WOC_CONFORM_BACK);
    // a hood over a jerkin: the collar is the hood's, the back the jerkin's
    expect(conformKitFit([ALL, WOC_CONFORM_BACK])).toEqual({ collar: true, robe: false });
    // ...even when the jerkin's neckline reaches part of the way round
    expect(conformKitFit([ALL, WOC_CONFORM_BACK | 0b010])).toEqual({ collar: true, robe: false });
    // a robe cut in two halves, each with half the collar and half the back
    expect(conformKitFit([WOC_CONFORM_BACK | 0b011, WOC_CONFORM_BACK | 0b110])).toEqual({
      collar: true,
      robe: true,
    });
    // a breastplate alone: a back and no collar
    expect(conformKitFit([WOC_CONFORM_BACK])).toEqual({ collar: false, robe: false });
  });
});

/** A body mesh of one triangle whose `conform` target pulls every vertex `tuck` down z. */
function bodyMesh(tuck = 2 * CELL): THREE.SkinnedMesh {
  const s = 4 * CELL;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([0, 0, tuck, s, 0, tuck, 0, s, tuck], 3),
  );
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(12).fill(0), 4));
  geometry.setAttribute(
    'skinWeight',
    new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4),
  );
  geometry.setIndex([0, 1, 2]);
  geometry.morphAttributes.position = [
    new THREE.Float32BufferAttribute([0, 0, -tuck, 0, 0, -tuck, 0, 0, -tuck], 3),
  ];
  geometry.morphTargetsRelative = true;
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial());
  mesh.name = 'Character_Body_1';
  mesh.morphTargetDictionary = { [WOC_CONFORM_TARGET]: 0 };
  mesh.morphTargetInfluences = [0];
  const bone = new THREE.Bone();
  bone.name = 'chest';
  mesh.add(bone);
  mesh.bind(new THREE.Skeleton([bone]), new THREE.Matrix4());
  return mesh;
}

/** A skinned armor plate in the z = 0 plane over the body triangle (bind space, as a
 *  prepared armor part's geometry is), or `shift` cells away along x. */
function plate(shift = 0): THREE.SkinnedMesh {
  const s = 4 * CELL;
  const x = shift * CELL;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([x, 0, 0, x + s, 0, 0, x, s, 0, x + s, s, 0], 3),
  );
  geometry.setIndex([0, 1, 2, 1, 3, 2]);
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial());
  mesh.userData.wocArmorPart = true;
  return mesh;
}

/** A template root prepared once, and a character cloned from it (sharing its geometry). */
function prepared(tuck?: number): { template: THREE.Group; character: () => THREE.Group } {
  const template = new THREE.Group();
  template.add(bodyMesh(tuck));
  prepareWocRaceConform(template);
  return {
    template,
    character: () => {
      const root = new THREE.Group();
      const source = template.children[0] as THREE.SkinnedMesh;
      const mesh = new THREE.SkinnedMesh(source.geometry, source.material);
      mesh.name = source.name;
      mesh.bind(source.skeleton, new THREE.Matrix4());
      root.add(mesh);
      return root;
    },
  };
}

const bodyOf = (root: THREE.Object3D): THREE.SkinnedMesh => root.children[0] as THREE.SkinnedMesh;
const zOf = (mesh: THREE.Mesh): number[] => {
  const pos = mesh.geometry.getAttribute('position');
  return [0, 1, 2].map((i) => pos.getZ(i));
};

describe('preparing a race body', () => {
  it('takes the tucked shape off the morph path, so the body draws as a plain skinned mesh', () => {
    const { template } = prepared();
    const mesh = bodyOf(template);
    expect(mesh.geometry.morphAttributes).toEqual({});
    expect(mesh.geometry.morphTargetsRelative).toBe(false);
    expect(mesh.morphTargetDictionary).toBeUndefined();
    expect(mesh.morphTargetInfluences).toBeUndefined();
    // and it still tucks: the shape is CPU data now
    expect(new WocRaceConform(template).active).toBe(true);
  });

  it('leaves a mesh that carries another morph beside its tucked shape on the morph path', () => {
    // guards: clearing the morph path of a face the sliders move, for its tucked shape's sake
    const root = new THREE.Group();
    const mesh = bodyMesh();
    mesh.geometry.morphAttributes.position = [
      ...(mesh.geometry.morphAttributes.position ?? []),
      new THREE.Float32BufferAttribute(new Array(9).fill(0), 3),
    ];
    mesh.morphTargetDictionary = { [WOC_CONFORM_TARGET]: 0, smile: 1 };
    mesh.morphTargetInfluences = [0, 0];
    root.add(mesh);
    prepareWocRaceConform(root);
    expect(mesh.geometry.morphAttributes.position).toHaveLength(2);
    expect(mesh.morphTargetDictionary).toEqual({ [WOC_CONFORM_TARGET]: 0, smile: 1 });
    expect(new WocRaceConform(root).active).toBe(false);
  });

  it('leaves a body with no tucked shape exactly as it is', () => {
    const root = new THREE.Group();
    const mesh = bodyMesh();
    // a face morph of some other name is no fit under armor
    mesh.morphTargetDictionary = { smile: 0 };
    root.add(mesh);
    prepareWocRaceConform(root);
    expect(mesh.geometry.morphAttributes.position).toHaveLength(1);
    expect(mesh.morphTargetDictionary).toEqual({ smile: 0 });
    expect(new WocRaceConform(root).active).toBe(false);
  });
});

describe('a character under its kit', () => {
  it('draws the tucked geometry under armor and its own body with none', () => {
    const { character } = prepared();
    const root = character();
    const mesh = bodyOf(root);
    const own = mesh.geometry;
    const conform = new WocRaceConform(root);
    const armor = plate();
    conform.sync('chest|file', () => [armor]);
    expect(mesh.geometry).not.toBe(own);
    // every vertex lies under the plate: all the way down to it
    for (const z of zOf(mesh)) expect(z).toBeCloseTo(0, 6);
    // the body's own vertices were never written
    expect(own.getAttribute('position').getZ(0)).toBeCloseTo(2 * CELL, 6);
    // it shares every other buffer of the body, so nothing else is uploaded twice
    expect(mesh.geometry.getAttribute('uv')).toBe(own.getAttribute('uv'));
    expect(mesh.geometry.getAttribute('skinIndex')).toBe(own.getAttribute('skinIndex'));
    expect(mesh.geometry.index).toBe(own.index);
    // the armor comes off: the body's own geometry, the very object
    conform.sync('', () => []);
    expect(mesh.geometry).toBe(own);
  });

  it('leaves the body alone under armor that covers none of it', () => {
    const { character } = prepared();
    const root = character();
    const mesh = bodyOf(root);
    const conform = new WocRaceConform(root);
    // a plate thirty cells away along x
    conform.sync('boots|file', () => [plate(30)]);
    for (const z of zOf(mesh)) expect(z).toBeCloseTo(2 * CELL, 6);
  });

  it('reads a rigid piece through the bone it hangs from', () => {
    const { character } = prepared();
    const root = character();
    const mesh = bodyOf(root);
    // the plate is authored thirty cells off, and its wrapper on the bone brings it back
    const armor = plate(30);
    const rigid = new THREE.Mesh(armor.geometry, armor.material);
    const wrapper = new THREE.Group();
    wrapper.position.set(-30 * CELL, 0, 0);
    wrapper.add(rigid);
    mesh.skeleton.bones[0].add(wrapper);
    new WocRaceConform(root).sync('pads|file', () => [wrapper]);
    for (const z of zOf(mesh)) expect(z).toBeCloseTo(0, 6);
  });

  it('shares one tucked geometry between characters in the same kit, and asks for the armor once', () => {
    const { character } = prepared();
    const a = character();
    const b = character();
    let asked = 0;
    const parts = () => {
      asked++;
      return [plate()];
    };
    new WocRaceConform(a).sync('chest|file', parts);
    new WocRaceConform(b).sync('chest|file', parts);
    expect(bodyOf(b).geometry).toBe(bodyOf(a).geometry);
    expect(asked).toBe(1);
  });

  it('does nothing on a repeat of the same kit', () => {
    const { character } = prepared();
    const root = character();
    const conform = new WocRaceConform(root);
    conform.sync('chest|file', () => [plate()]);
    const drawn = bodyOf(root).geometry;
    conform.sync('chest|file', () => {
      throw new Error('a repeat reads no armor');
    });
    expect(bodyOf(root).geometry).toBe(drawn);
  });

  it('keeps the level of detail the body draws', () => {
    const template = new THREE.Group();
    const source = bodyMesh();
    setGeometryLod(source.geometry, {
      mid: new THREE.BufferAttribute(new Uint16Array([0, 1, 2]), 1),
      far: new THREE.BufferAttribute(new Uint16Array([0, 1, 2]), 1),
    });
    template.add(source);
    prepareWocRaceConform(template);
    const mesh = bodyOf(template);
    const own = mesh.geometry;
    mesh.geometry = geometryLodVariant(own, 'far');
    expect(mesh.geometry).not.toBe(own);
    expect(geometryLodLevelOf(mesh.geometry)).toBe('far');
    const conform = new WocRaceConform(template);
    expect(conform.active).toBe(true);
    conform.sync('chest|file', () => [plate()]);
    expect(geometryLodLevelOf(mesh.geometry)).toBe('far');
    // a level of the TUCKED geometry, not of the body's own
    expect(geometryLodSourceOf(mesh.geometry)).not.toBe(own);
    for (const z of zOf(mesh)) expect(z).toBeCloseTo(0, 6);
    conform.sync('', () => []);
    expect(geometryLodLevelOf(mesh.geometry)).toBe('far');
    expect(geometryLodSourceOf(mesh.geometry)).toBe(own);
  });

  it('bounds the kits one body keeps: an idle one is rewritten, and past the pool a kit draws the fully tucked body', () => {
    const { character } = prepared();
    // a half-covering plate per kit: each kit tucks only part of the way at some vertex
    const holders: WocRaceConform[] = [];
    const drawn = new Set<THREE.BufferGeometry>();
    for (let i = 0; i < WOC_CONFORM_POOL; i++) {
      const root = character();
      const conform = new WocRaceConform(root);
      conform.sync(`kit${i}|file`, () => [plate(30)]);
      holders.push(conform);
      drawn.add(bodyOf(root).geometry);
    }
    expect(drawn.size).toBe(WOC_CONFORM_POOL);
    // every slot is drawn by somebody: the next kit takes the fully tucked body, though
    // its own armor (thirty cells away) covers nothing
    const over = character();
    const overflow = new WocRaceConform(over);
    overflow.sync('kit-over|file', () => [plate(30)]);
    expect(drawn.has(bodyOf(over).geometry)).toBe(false);
    for (const z of zOf(bodyOf(over))) expect(z).toBeCloseTo(0, 6);
    // a holder lets go: its slot is rewritten for the next kit, no new geometry
    holders[0].dispose();
    const next = character();
    new WocRaceConform(next).sync('kit-new|file', () => [plate()]);
    expect(drawn.has(bodyOf(next).geometry)).toBe(true);
    for (const z of zOf(bodyOf(next))) expect(z).toBeCloseTo(0, 6);
  });
});

/** A prepared body on the test rig above (chest, neck and an upper arm each side): a nape
 *  vertex behind the neck, a back vertex below it, and a third far off both. The back and
 *  the far one tuck 0.15 neck units toward the spine in the body's tucked shape; the nape
 *  only in its neck shape (the further tuck a collar asks for). With `robe`, the body ships
 *  a third shape too: the back goes as far again under a robe. */
function neckBody(opts: { absolute?: boolean; robe?: boolean } = {}): {
  character: () => THREE.Group;
} {
  const own = [0, 1.1 * U, -0.3 * U, 0, 0.3 * U, -0.75 * U, 0, -20 * U, -0.75 * U];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(own, 3));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(12).fill(0), 4));
  geometry.setAttribute(
    'skinWeight',
    new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4),
  );
  geometry.setIndex([0, 1, 2]);
  const tuck = [0, 0, 0.15 * U];
  const none = [0, 0, 0];
  const targets = [
    [...none, ...tuck, ...tuck],
    [...tuck, ...none, ...none],
  ];
  if (opts.robe) targets.push([...none, ...tuck, ...none]);
  // (an absolute target stores the place itself, not the move to it)
  geometry.morphAttributes.position = targets.map(
    (moves) =>
      new THREE.Float32BufferAttribute(
        opts.absolute ? moves.map((move, i) => own[i] + move) : moves,
        3,
      ),
  );
  geometry.morphTargetsRelative = !opts.absolute;
  const template = new THREE.Group();
  const source = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial());
  source.name = 'Character_Body_1';
  source.morphTargetDictionary = { [WOC_CONFORM_TARGET]: 0, [WOC_CONFORM_NECK_TARGET]: 1 };
  if (opts.robe) source.morphTargetDictionary[WOC_CONFORM_ROBE_TARGET] = 2;
  source.morphTargetInfluences = targets.map(() => 0);
  const bones = (
    [
      ['chest', RIG.chest],
      ['neck', RIG.neck],
      ['upperarml', RIG.left],
      ['upperarmr', RIG.right],
    ] as const
  ).map(([name, at]) => {
    const bone = new THREE.Bone();
    bone.name = name;
    bone.position.set(at[0], at[1], at[2]);
    source.add(bone);
    return bone;
  });
  source.updateMatrixWorld(true);
  source.bind(new THREE.Skeleton(bones), new THREE.Matrix4());
  template.add(source);
  prepareWocRaceConform(template);
  return {
    character: () => {
      const root = new THREE.Group();
      const mesh = new THREE.SkinnedMesh(source.geometry, source.material);
      mesh.name = source.name;
      mesh.bind(source.skeleton, new THREE.Matrix4());
      root.add(mesh);
      return root;
    },
  };
}

/** A skinned armor part of the given bind-space triangles. */
function armorOf(triangles: number[]): THREE.SkinnedMesh {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(triangles, 3));
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial());
  mesh.userData.wocArmorPart = true;
  return mesh;
}

describe("a character's neck under its kit", () => {
  // a breastplate's back (a neckline: behind the neck, well off it) and a robe's collar
  const plateBack = (): THREE.SkinnedMesh => armorOf(quadBehind(0.6, -1, 1, -1, 0.3));
  const collar = (): THREE.SkinnedMesh => armorOf(quadBehind(0.3, -0.4, 0.4, 0.05, 0.3));
  const NAPE = -0.3 * U;
  const BACK = -0.75 * U;
  const TUCK = 0.15 * U;
  /** How far the nape and the back went to their tucked places, 0..1. */
  const went = (root: THREE.Object3D): { nape: number; back: number } => {
    const pos = bodyOf(root).geometry.getAttribute('position');
    return { nape: (pos.getZ(0) - NAPE) / TUCK, back: (pos.getZ(1) - BACK) / TUCK };
  };

  it('keeps the neck as drawn under a set with no collar, and tucks the rest', () => {
    // guards: a breastplate's reach tucking the neck of a thick-necked head it never covers
    // (the plate stands right behind the nape, well within the field's reach of it)
    const root = neckBody().character();
    new WocRaceConform(root).sync('plate|file', () => [plateBack()]);
    const { nape, back } = went(root);
    expect(nape).toBeCloseTo(0, 5);
    expect(back).toBeCloseTo(1, 5);
  });

  it('reads the neck shape off an absolute target too, as a difference from the tucked one', () => {
    const body = neckBody({ absolute: true });
    const plated = body.character();
    new WocRaceConform(plated).sync('plate|file', () => [plateBack()]);
    expect(went(plated).nape).toBeCloseTo(0, 5);
    expect(went(plated).back).toBeCloseTo(1, 5);
    const robed = body.character();
    new WocRaceConform(robed).sync('robe|file', () => [plateBack(), collar()]);
    expect(went(robed).nape).toBeCloseTo(1, 5);
    expect(went(robed).back).toBeCloseTo(1, 5);
  });

  it('takes both shapes off the morph path', () => {
    const mesh = bodyOf(neckBody().character());
    expect(mesh.geometry.morphAttributes).toEqual({});
    expect(mesh.morphTargetDictionary).toBeUndefined();
  });

  it('tucks the neck too under a set with a collar on it', () => {
    // guards: a neck kept as drawn came straight through the back collar of every robe
    const root = neckBody().character();
    new WocRaceConform(root).sync('robe|file', () => [plateBack(), collar()]);
    const { nape, back } = went(root);
    expect(nape).toBeCloseTo(1, 5);
    expect(back).toBeCloseTo(1, 5);
  });

  it('tells a race face the same collar its body tucks the neck by', () => {
    // a race face keeps its morph path (its creator shapes), so its neck tucks there, by this
    const plated = new WocRaceConform(neckBody().character());
    plated.sync('plate|file', () => [plateBack()]);
    expect(plated.collarFor(() => [plateBack()])).toBe(false);
    const robed = new WocRaceConform(neckBody().character());
    robed.sync('robe|file', () => [plateBack(), collar()]);
    // the kit's fit is known once it is synced: asked again, nothing is read
    expect(
      robed.collarFor(() => {
        throw new Error('a fitted kit reads no armor');
      }),
    ).toBe(true);
    // no armor, or no body that tucks to read a kit against: no collar
    const bare = new WocRaceConform(neckBody().character());
    bare.sync('', () => []);
    expect(bare.collarFor(() => [collar()])).toBe(false);
    expect(new WocRaceConform(new THREE.Group()).collarFor(() => [collar()])).toBe(false);
  });

  it('reads a collar that hangs rigid from a bone (a hood, a neck guard)', () => {
    const body = neckBody();
    const root = body.character();
    const mesh = bodyOf(root);
    // the collar is authored thirty cells off, and its wrapper on the neck bone brings it
    // back: the neck bone rests at (0, U, 0), so the wrapper undoes that too
    const authored = quadBehind(0.3, -0.4, 0.4, 0.05, 0.3).map((value, i) =>
      i % 3 === 0 ? value + 30 * CELL : i % 3 === 1 ? value - U : value,
    );
    const rigid = new THREE.Mesh(armorOf(authored).geometry, new THREE.MeshStandardMaterial());
    const wrapper = new THREE.Group();
    wrapper.position.set(-30 * CELL, 0, 0);
    wrapper.add(rigid);
    mesh.skeleton.bones[1].add(wrapper);
    new WocRaceConform(root).sync('hood|file', () => [plateBack(), wrapper]);
    expect(went(root).nape).toBeCloseTo(1, 5);
  });

  it('gives a kit past the pool the fully tucked body with the neck its own kit would have had', () => {
    // guards: the one fallback body tucking the neck under every breastplate in a crowd
    const { character } = neckBody();
    const far = (): THREE.SkinnedMesh => armorOf(quadBehind(0.6, 199, 200, -1, 0.3));
    const holders: WocRaceConform[] = [];
    const drawn = new Set<THREE.BufferGeometry>();
    for (let i = 0; i < WOC_CONFORM_POOL; i++) {
      const root = character();
      const conform = new WocRaceConform(root);
      conform.sync(`kit${i}|file`, () => [far()]);
      holders.push(conform);
      drawn.add(bodyOf(root).geometry);
    }
    expect(drawn.size).toBe(WOC_CONFORM_POOL);
    // every slot is drawn by somebody. A kit with no collar: all tucked but the neck
    const plated = character();
    const platedFit = new WocRaceConform(plated);
    platedFit.sync('plate-over|file', () => [plateBack()]);
    expect(drawn.has(bodyOf(plated).geometry)).toBe(false);
    expect(went(plated).nape).toBeCloseTo(0, 5);
    expect(went(plated).back).toBeCloseTo(1, 5);
    // ...even where its own armor covers nothing (the third vertex is far off every piece)
    expect(bodyOf(plated).geometry.getAttribute('position').getZ(2)).toBeCloseTo(BACK + TUCK, 5);
    // a kit with a collar: the neck tucked too, in a body of its own
    const robed = character();
    const robedFit = new WocRaceConform(robed);
    robedFit.sync('robe-over|file', () => [plateBack(), collar()]);
    expect(drawn.has(bodyOf(robed).geometry)).toBe(false);
    expect(bodyOf(robed).geometry).not.toBe(bodyOf(plated).geometry);
    expect(went(robed).nape).toBeCloseTo(1, 5);
    expect(went(robed).back).toBeCloseTo(1, 5);
    // each is shared by every kit of its kind, and neither is ever rewritten
    const plated2 = character();
    new WocRaceConform(plated2).sync('plate-over-2|file', () => [plateBack()]);
    expect(bodyOf(plated2).geometry).toBe(bodyOf(plated).geometry);
    platedFit.dispose();
    robedFit.dispose();
    holders[0].dispose();
    const next = character();
    new WocRaceConform(next).sync('kit-new|file', () => [plateBack()]);
    expect(drawn.has(bodyOf(next).geometry)).toBe(true);
    const robed2 = character();
    new WocRaceConform(robed2).sync('robe-over-2|file', () => [plateBack(), collar()]);
    expect(bodyOf(robed2).geometry).toBe(bodyOf(robed).geometry);
    expect(went(robed2).nape).toBeCloseTo(1, 5);
  });

  it("reads a race copy's collar off the file's own shape, wherever the race's fit moved it", () => {
    // guards: an orc's hood, pushed back round his broad skull by the face fit, read as no
    // collar, so his body never tucked under the robe and its painted vest came through
    const moved = (): THREE.SkinnedMesh => armorOf(quadBehind(0.6, -0.4, 0.4, 0.05, 0.3));
    const file = collar();
    const copy = moved();
    recordWocArmorFitCopy(
      copy.geometry.getAttribute('position'),
      file.geometry.getAttribute('position'),
    );
    const raced = neckBody().character();
    new WocRaceConform(raced).sync('robe-orc|file', () => [plateBack(), copy]);
    // the same moved shape with no file behind it stands off the neck: no collar
    const loose = neckBody().character();
    new WocRaceConform(loose).sync('robe-loose|file', () => [plateBack(), moved()]);
    // without the file's shape behind it the neck is never tucked at all (exactly 0); read
    // through it, the copy makes a collar and the nape goes most of the way under it
    expect(went(loose).nape).toBeCloseTo(0, 5);
    expect(went(raced).nape).toBeGreaterThan(0.5);
  });

  it("tucks under where a race copy is drawn, never where its file's shape would be", () => {
    // guards the other half: only what a piece IS is read off the file; what the body tucks
    // under is the drawn copy, wherever the race's fit put it. A collar drawn far off to one
    // side tucks no nape, though its file is a collar right on it.
    const file = collar();
    const away = armorOf(quadBehind(0.3, 199, 200, 0.05, 0.3));
    recordWocArmorFitCopy(
      away.geometry.getAttribute('position'),
      file.geometry.getAttribute('position'),
    );
    const drawnAway = neckBody().character();
    new WocRaceConform(drawnAway).sync('collar-away|file', () => [away]);
    expect(went(drawnAway).nape).toBeCloseTo(0, 5);
    const drawnHere = neckBody().character();
    new WocRaceConform(drawnHere).sync('collar-here|file', () => [collar()]);
    expect(went(drawnHere).nape).toBeCloseTo(1, 5);
  });

  it('reads a collar off a piece a rig with no neck met first', () => {
    // guards: a piece's collar is kept with the piece; one first met by a rig that names no
    // neck joints must not be kept as "no collar" for every rig after it
    const band = collar();
    const neckless = prepared().character();
    new WocRaceConform(neckless).sync('robe-a|file', () => [plate(), band]);
    const root = neckBody().character();
    new WocRaceConform(root).sync('robe-b|file', () => [plateBack(), band]);
    expect(went(root).nape).toBeCloseTo(1, 5);
  });

  it('never reads a collar on a rig that names no neck, or on a body with no neck shape', () => {
    // the one-bone body of the tests above under the same collar: its one shape, as ever
    const { character } = prepared();
    const root = character();
    new WocRaceConform(root).sync('robe|file', () => [plate(), collar()]);
    for (const z of zOf(bodyOf(root))) expect(z).toBeCloseTo(0, 6);
  });
});

describe("a character's body under a robe", () => {
  // a breastplate's back (down the back, off the neck), a hood (a collar that stops at the
  // shoulders), and a robe's back: one piece, a collar at its top and a panel down the back
  const plateBack = (): THREE.SkinnedMesh => armorOf(quadBehind(0.6, -1, 1, -2, 0.3));
  const hood = (): THREE.SkinnedMesh => armorOf(quadBehind(0.3, -0.4, 0.4, 0.05, 0.3));
  const robeBack = (): THREE.SkinnedMesh =>
    armorOf([...quadBehind(0.3, -0.4, 0.4, 0.05, 0.3), ...quadBehind(0.6, -0.4, 0.4, -2, 0.05)]);
  const NAPE = -0.3 * U;
  const BACK = -0.75 * U;
  const TUCK = 0.15 * U;
  /** How far the nape and the back went, in tucks: 1 is the plain tucked place. */
  const went = (root: THREE.Object3D): { nape: number; back: number } => {
    const pos = bodyOf(root).geometry.getAttribute('position');
    return { nape: (pos.getZ(0) - NAPE) / TUCK, back: (pos.getZ(1) - BACK) / TUCK };
  };

  it('takes all three shapes off the morph path', () => {
    const mesh = bodyOf(neckBody({ robe: true }).character());
    expect(mesh.geometry.morphAttributes).toEqual({});
    expect(mesh.morphTargetDictionary).toBeUndefined();
  });

  it('goes the further depth under a robe, and only there', () => {
    // guards: the body showing through a robe's back in patches (a robe lies on the shared
    // body and the idle pose moves it through a body tucked the plain margin), and the same
    // depth pinching the skin beside a jerkin or a breastplate worn under a hood
    const { character } = neckBody({ robe: true });
    const plated = character();
    new WocRaceConform(plated).sync('plate|file', () => [plateBack()]);
    expect(went(plated).nape).toBeCloseTo(0, 5);
    expect(went(plated).back).toBeCloseTo(1, 5);
    const hooded = character();
    new WocRaceConform(hooded).sync('hood|file', () => [plateBack(), hood()]);
    expect(went(hooded).nape).toBeCloseTo(1, 5);
    expect(went(hooded).back).toBeCloseTo(1, 5);
    const robed = character();
    new WocRaceConform(robed).sync('robe|file', () => [robeBack()]);
    expect(went(robed).nape).toBeCloseTo(1, 5);
    expect(went(robed).back).toBeCloseTo(2, 5);
    // a hood over the robe changes nothing
    const both = character();
    new WocRaceConform(both).sync('robe-hood|file', () => [robeBack(), hood()]);
    expect(went(both).back).toBeCloseTo(2, 5);
  });

  it('reads the robe shape off an absolute target too, as a difference from the neck tucked', () => {
    const root = neckBody({ robe: true, absolute: true }).character();
    new WocRaceConform(root).sync('robe|file', () => [robeBack()]);
    expect(went(root).nape).toBeCloseTo(1, 5);
    expect(went(root).back).toBeCloseTo(2, 5);
  });

  it('takes the collar shape under a robe on a body that ships no robe shape', () => {
    const { character } = neckBody();
    const root = character();
    new WocRaceConform(root).sync('robe|file', () => [robeBack()]);
    expect(went(root).nape).toBeCloseTo(1, 5);
    expect(went(root).back).toBeCloseTo(1, 5);
    // ...and past the pool a robe and a hood share ONE fully tucked body on it: the shape
    // is the same, and a second copy of it would be vertex memory for nothing
    const far = (): THREE.SkinnedMesh => armorOf(quadBehind(0.6, 199, 200, -1, 0.3));
    const holders: WocRaceConform[] = [];
    for (let i = 0; i < WOC_CONFORM_POOL; i++) {
      const conform = new WocRaceConform(character());
      conform.sync(`kit${i}|file`, () => [far()]);
      holders.push(conform);
    }
    const robed = character();
    new WocRaceConform(robed).sync('robe-over|file', () => [robeBack()]);
    const hooded = character();
    new WocRaceConform(hooded).sync('hood-over|file', () => [plateBack(), hood()]);
    expect(bodyOf(robed).geometry).toBe(bodyOf(hooded).geometry);
    expect(holders).toHaveLength(WOC_CONFORM_POOL);
  });

  it('gives a kit past the pool the fully tucked body its own kit would have had: one of three', () => {
    // guards: a crowd of one race running the pool out and every robe after it drawing the
    // plain tucked body (the patches again), or every breastplate the body under a robe
    const { character } = neckBody({ robe: true });
    const far = (): THREE.SkinnedMesh => armorOf(quadBehind(0.6, 199, 200, -1, 0.3));
    const holders: WocRaceConform[] = [];
    const drawn = new Set<THREE.BufferGeometry>();
    for (let i = 0; i < WOC_CONFORM_POOL; i++) {
      const root = character();
      const conform = new WocRaceConform(root);
      conform.sync(`kit${i}|file`, () => [far()]);
      holders.push(conform);
      drawn.add(bodyOf(root).geometry);
    }
    const plated = character();
    new WocRaceConform(plated).sync('plate-over|file', () => [plateBack()]);
    const hooded = character();
    new WocRaceConform(hooded).sync('hood-over|file', () => [plateBack(), hood()]);
    const robed = character();
    new WocRaceConform(robed).sync('robe-over|file', () => [robeBack()]);
    const three = [plated, hooded, robed].map((root) => bodyOf(root).geometry);
    expect(new Set(three).size).toBe(3);
    for (const geometry of three) expect(drawn.has(geometry)).toBe(false);
    expect(went(plated)).toEqual({ nape: expect.closeTo(0, 5), back: expect.closeTo(1, 5) });
    expect(went(hooded)).toEqual({ nape: expect.closeTo(1, 5), back: expect.closeTo(1, 5) });
    expect(went(robed)).toEqual({ nape: expect.closeTo(1, 5), back: expect.closeTo(2, 5) });
    // each is shared by every kit of its kind, so a body never holds more than the pool
    // and these three
    const robed2 = character();
    new WocRaceConform(robed2).sync('robe-over-2|file', () => [robeBack(), hood()]);
    expect(bodyOf(robed2).geometry).toBe(bodyOf(robed).geometry);
    const more = [
      ['plate-over-2|file', () => [plateBack()]],
      ['hood-over-2|file', () => [plateBack(), hood()]],
      ['robe-over-3|file', () => [robeBack()]],
      ['plate-over-3|file', () => [plateBack()]],
    ] as const;
    for (const [key, parts] of more) {
      const root = character();
      new WocRaceConform(root).sync(key, parts);
      drawn.add(bodyOf(root).geometry);
    }
    for (const geometry of three) drawn.add(geometry);
    expect(drawn.size).toBe(WOC_CONFORM_POOL + 3);
    for (const geometry of three) drawn.delete(geometry);
    // and none of the three is ever rewritten for a kit: an idle pool slot is
    holders[0].dispose();
    const next = character();
    new WocRaceConform(next).sync('kit-new|file', () => [robeBack()]);
    expect(drawn.has(bodyOf(next).geometry)).toBe(true);
    expect(went(next).back).toBeCloseTo(2, 5);
    expect(went(robed).back).toBeCloseTo(2, 5);
    expect(went(plated).back).toBeCloseTo(1, 5);
  });

  it('reads a robe off a piece a rig with no neck met first', () => {
    const piece = robeBack();
    const neckless = prepared().character();
    new WocRaceConform(neckless).sync('robe-a|file', () => [plate(), piece]);
    const root = neckBody({ robe: true }).character();
    new WocRaceConform(root).sync('robe-b|file', () => [piece]);
    expect(went(root).back).toBeCloseTo(2, 5);
    // ...and off a whole KIT one met first: the kit's kept answer was "neither" only for
    // want of a neck to read it against
    const again = neckBody({ robe: true }).character();
    new WocRaceConform(again).sync('robe-a|file', () => [plate(), piece]);
    expect(went(again).nape).toBeCloseTo(1, 5);
    expect(went(again).back).toBeCloseTo(2, 5);
  });

  it('reads one garment off a part, however many surfaces it is cut into', () => {
    // guards: the bits read mesh by mesh. A robe drawn as two surfaces under one part (a
    // collar trim and a back panel, two materials) has its collar on one and its back on
    // the other: read apart it is a hood and a jerkin, and the patches come back.
    const { character } = neckBody({ robe: true });
    const trim = (): THREE.SkinnedMesh => armorOf(quadBehind(0.3, -0.4, 0.4, 0.05, 0.3));
    const panel = (): THREE.SkinnedMesh => armorOf(quadBehind(0.6, -0.4, 0.4, -2, 0.05));
    const robe = new THREE.Group();
    robe.add(trim(), panel());
    const robed = character();
    new WocRaceConform(robed).sync('robe-cut|file', () => [robe]);
    expect(went(robed).back).toBeCloseTo(2, 5);
    // ...or as two meshes under one part name, the way the loader hands over a part of
    // two materials (the kit lists each part's nodes together)
    const listed = character();
    new WocRaceConform(listed).sync('robe-listed|file', () => [[trim(), panel()]]);
    expect(went(listed).back).toBeCloseTo(2, 5);
    // the same two surfaces as two PARTS are a hood over a jerkin
    const apart = character();
    new WocRaceConform(apart).sync('hood-jerkin|file', () => [trim(), panel()]);
    expect(went(apart).nape).toBeCloseTo(1, 5);
    expect(went(apart).back).toBeCloseTo(1, 5);
  });

  it('keeps what it read with the piece and with the tucked body: a kit met again reads nothing', () => {
    // guards: a piece's triangles walked on every dressing pass that wears it, and a
    // character taking a kit already tucked building the kit's whole field to ask how it sits
    const { character } = neckBody({ robe: true });
    const piece = robeBack();
    const position = piece.geometry.getAttribute('position');
    const reads = vi.spyOn(position, 'getX');
    new WocRaceConform(character()).sync('robe-1|file', () => [piece]);
    const first = reads.mock.calls.length;
    expect(first).toBeGreaterThan(0);
    // the same piece in another kit: its cells and bits are the piece's own
    const second = character();
    new WocRaceConform(second).sync('robe-2|file', () => [piece, hood()]);
    expect(reads.mock.calls.length).toBe(first);
    expect(went(second).back).toBeCloseTo(2, 5);
    // the first kit again, on another character: nothing is asked for at all
    const parts = vi.fn(() => [piece]);
    const third = character();
    const fit = new WocRaceConform(third);
    fit.sync('robe-1|file', parts);
    expect(parts).not.toHaveBeenCalled();
    expect(went(third).back).toBeCloseTo(2, 5);
    // ...not even by its head's half of the fit, which asks how the kit sits (a head that
    // carries a tucked shape hangs on the model)
    const head = headPiece().hang(third);
    const sculpted = head.geometry;
    fit.syncHeads(third, parts);
    expect(parts).not.toHaveBeenCalled();
    // (it sits as a robe, which is a collar: the head took its tucked shape)
    expect(head.geometry).not.toBe(sculpted);
    reads.mockRestore();
  });
});

/** A race's own head piece hung rigid on the model (as woc_head_packs.ts hangs one): two
 *  vertices of its neck stub. The lower one tucks 0.1 neck units toward the spine in the
 *  head's `conform` shape; the other never moves. Prepared once, cloned per character. */
function headPiece(): { hang: (root: THREE.Object3D) => THREE.Mesh } {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([0, 0.3 * U, -0.3 * U, 0, 0, -0.3 * U, 0.1, 0, -0.3 * U], 3),
  );
  geometry.setIndex([0, 1, 2]);
  geometry.morphAttributes.position = [
    new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0.1 * U, 0, 0, 0], 3),
  ];
  geometry.morphTargetsRelative = true;
  setGeometryLod(geometry, {
    mid: new THREE.BufferAttribute(new Uint16Array([0, 1, 2]), 1),
    far: new THREE.BufferAttribute(new Uint16Array([0, 1, 2]), 1),
  });
  const template = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial());
  template.morphTargetDictionary = { [WOC_CONFORM_TARGET]: 0 };
  template.morphTargetInfluences = [0];
  // hair beside the skin: it carries the target (a file's surfaces share theirs) and moves nothing
  const hairGeometry = geometry.clone();
  hairGeometry.morphAttributes.position = [
    new THREE.Float32BufferAttribute(new Array(9).fill(0), 3),
  ];
  const hair = new THREE.Mesh(hairGeometry, new THREE.MeshStandardMaterial());
  hair.morphTargetDictionary = { [WOC_CONFORM_TARGET]: 0 };
  hair.morphTargetInfluences = [0];
  const file = new THREE.Group();
  file.add(template, hair);
  prepareWocRaceConform(file);
  return {
    hang: (root) => {
      const wrapper = new THREE.Group();
      const skin = new THREE.Mesh(template.geometry, template.material);
      const other = new THREE.Mesh(hair.geometry, hair.material);
      for (const mesh of [skin, other]) {
        mesh.userData = { wocHeadPart: true, wocArmorPart: true };
        wrapper.add(mesh);
      }
      other.name = 'hair';
      // (under the model, as a hung head is: the test rig's bones live with its template)
      root.add(wrapper);
      return skin;
    },
  };
}

describe("a race's own head under its kit", () => {
  const plateBack = (): THREE.SkinnedMesh => armorOf(quadBehind(0.6, -1, 1, -1, 0.3));
  const collar = (): THREE.SkinnedMesh => armorOf(quadBehind(0.3, -0.4, 0.4, 0.05, 0.3));
  const stubZ = (mesh: THREE.Mesh): number => mesh.geometry.getAttribute('position').getZ(1);
  const OWN = -0.3 * U;
  const TUCKED = -0.2 * U;

  it('draws as sculpted under a set with no collar and takes its tucked shape under one', () => {
    // guards: the bottom rim of a thick neck swinging out through a robe's back collar and
    // back with the idle pose, and that same stretch of neck going missing above a breastplate
    const body = neckBody();
    const head = headPiece();
    const root = body.character();
    const skin = head.hang(root);
    const own = skin.geometry;
    expect(own.morphAttributes).toEqual({});
    const conform = new WocRaceConform(root);
    const plate = () => [plateBack()];
    const robe = () => [plateBack(), collar()];
    conform.sync('plate|file', plate);
    conform.syncHeads(root, plate);
    expect(skin.geometry).toBe(own);
    expect(stubZ(skin)).toBeCloseTo(OWN, 6);
    conform.sync('robe|file', robe);
    conform.syncHeads(root, robe);
    expect(skin.geometry).not.toBe(own);
    expect(stubZ(skin)).toBeCloseTo(TUCKED, 6);
    // only the stub moved, and the head's own vertices were never written
    expect(skin.geometry.getAttribute('position').getZ(0)).toBeCloseTo(OWN, 6);
    expect(own.getAttribute('position').getZ(1)).toBeCloseTo(OWN, 6);
    // a surface that moves nothing is left on its own geometry
    const hair = root.getObjectByName('hair') as THREE.Mesh;
    expect(geometryLodSourceOf(hair.geometry).getAttribute('position').getZ(1)).toBeCloseTo(OWN, 6);
    // the armor comes off: the head as sculpted again, the very object
    conform.sync('', () => []);
    conform.syncHeads(root, () => []);
    expect(skin.geometry).toBe(own);
  });

  it('tucks a head that hangs after its kit was fitted, and shares the shape between heads', () => {
    // guards: head pieces stream in after the armor; a repeat of the kit must still fit them
    const body = neckBody();
    const head = headPiece();
    const robe = () => [plateBack(), collar()];
    const a = body.character();
    const fitA = new WocRaceConform(a);
    fitA.sync('robe|file', robe);
    fitA.syncHeads(a, robe);
    const skinA = head.hang(a);
    expect(stubZ(skinA)).toBeCloseTo(OWN, 6);
    // the same kit again: the body is settled, the head is new
    fitA.sync('robe|file', () => {
      throw new Error('a repeat reads no armor');
    });
    fitA.syncHeads(a, robe);
    expect(stubZ(skinA)).toBeCloseTo(TUCKED, 6);
    const b = body.character();
    const skinB = head.hang(b);
    const fitB = new WocRaceConform(b);
    fitB.sync('robe|file', robe);
    fitB.syncHeads(b, robe);
    expect(skinB.geometry).toBe(skinA.geometry);
  });

  it('keeps the level of detail the head draws, and lets go of a piece that came down', () => {
    const body = neckBody();
    const head = headPiece();
    const robe = () => [plateBack(), collar()];
    const root = body.character();
    const skin = head.hang(root);
    const own = skin.geometry;
    skin.geometry = geometryLodVariant(own, 'far');
    const conform = new WocRaceConform(root);
    conform.sync('robe|file', robe);
    conform.syncHeads(root, robe);
    expect(geometryLodLevelOf(skin.geometry)).toBe('far');
    expect(geometryLodSourceOf(skin.geometry)).not.toBe(own);
    expect(stubZ(skin)).toBeCloseTo(TUCKED, 6);
    // the piece comes down (a look change): nothing of it is fitted again, whatever it
    // holds then (a mesh still on the fit's books would be handed the tucked shape back)
    const tucked = geometryLodSourceOf(skin.geometry);
    skin.parent?.removeFromParent();
    conform.syncHeads(root, robe);
    const elsewhere = new THREE.BufferGeometry();
    skin.geometry = elsewhere;
    conform.sync('robe-again|file', robe);
    conform.syncHeads(root, robe);
    expect(skin.geometry).toBe(elsewhere);
    // ...and the shape it drew is still the one the next head takes
    const next = body.character();
    const nextSkin = head.hang(next);
    const fit = new WocRaceConform(next);
    fit.sync('robe|file', robe);
    fit.syncHeads(next, robe);
    expect(nextSkin.geometry).toBe(tucked);
    fit.dispose();
  });
});

describe('dropping a prepared race body', () => {
  it('disposes every tucked geometry of its pool for real, and tucks afresh afterwards', () => {
    // guards: a pooled geometry's own dispose is a no-op (it shares its body's buffers), so
    // a graphics change left every kit's position buffer on the GPU for the renderer's life
    const { template, character } = prepared();
    const root = character();
    const mesh = bodyOf(root);
    const conform = new WocRaceConform(root);
    const armor = plate();
    conform.sync('chest|file', () => [armor]);
    const tucked = mesh.geometry;
    const freed = vi.fn();
    tucked.addEventListener('dispose', freed);
    // the pooled geometry never frees alone
    tucked.dispose();
    expect(freed).not.toHaveBeenCalled();
    releaseWocRaceConform(template);
    expect(freed).toHaveBeenCalledTimes(1);
    // the pool is empty: the same kit is tucked into a geometry of its own again
    const next = character();
    new WocRaceConform(next).sync('chest|file', () => [armor]);
    expect(bodyOf(next).geometry).not.toBe(tucked);
    for (const z of zOf(bodyOf(next))) expect(z).toBeCloseTo(0, 6);
    // a root with no tucked body is left alone
    expect(() => releaseWocRaceConform(new THREE.Group())).not.toThrow();
  });
});

describe('the kit a dressed model draws', () => {
  const node = (name: string): THREE.Object3D => {
    const o = new THREE.Object3D();
    o.name = name;
    return o;
  };
  const partNodes = new Map<string, readonly THREE.Object3D[]>([
    ['Character_Body', [node('Character_Body')]],
    ['Armor_Chest', [node('Armor_Chest')]],
    ['Armor_Boot_L', [node('Armor_Boot_L'), node('Armor_Boot_L_1')]],
  ]);
  const files = [{ url: 'b.glb' }, { url: 'a.glb' }];

  it('names the drawn armor parts and their files, in one order whatever order they came in', () => {
    const one = wocConformKit(
      partNodes,
      ['Armor_Chest', 'Character_Body', 'Armor_Boot_L'],
      ['Character_Body'],
      files,
    );
    const two = wocConformKit(
      partNodes,
      ['Armor_Boot_L', 'Armor_Chest', 'Character_Body'],
      ['Character_Body'],
      [...files].reverse(),
    );
    expect(one.key).toBe('Armor_Boot_L,Armor_Chest|a.glb,b.glb');
    expect(two.key).toBe(one.key);
    // part by part: a part's nodes together are one garment
    expect(one.nodes().map((part) => part.map((n) => n.name))).toEqual([
      ['Armor_Boot_L', 'Armor_Boot_L_1'],
      ['Armor_Chest'],
    ]);
  });

  it('is empty for a body in no armor, and never counts a part still streaming', () => {
    expect(wocConformKit(partNodes, ['Character_Body'], ['Character_Body'], files).key).toBe('');
    // a wanted part with no node yet (its file is on the wire) is not drawn
    const kit = wocConformKit(
      partNodes,
      ['Character_Body', 'Armor_Helm'],
      ['Character_Body'],
      files,
    );
    expect(kit.key).toBe('');
    expect(kit.nodes()).toEqual([]);
  });
});
