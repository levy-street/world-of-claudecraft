// How worn armor follows a race's own build (woc_race_armor_fit_core.ts, and its three.js half
// woc_race_armor_fit.ts): an armor vertex takes the reshape of the body vertices that ride
// its own joints, eased off far from the body. Held here to made-up bodies whose answers are
// known; tests/woc_race_armor_fit_shipped.test.ts holds the rule to the shipped bodies and sets.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { setBuildSpanSink } from '../src/render/build_spans';
import {
  fitWocArmorToRace,
  prefitWocArmorForRace,
  prepareWocRaceArmorFit,
  resetWocRaceArmorFitForTest,
  WOC_ARMOR_FIT_SPAN,
  wocArmorFittedFor,
  wocRaceArmorFitReady,
} from '../src/render/characters/woc_race_armor_fit';
import {
  type ArmorFitBody,
  armorFitBody,
  armorFitPositions,
  armorFitWeight,
  armorHeadShare,
  WOC_ARMOR_DROP_BELOW,
  WOC_ARMOR_FIT_FAR,
  WOC_ARMOR_FIT_NEAR,
  WOC_ARMOR_HEAD_FAR,
  WOC_ARMOR_HEAD_NEAR,
  WOC_ARMOR_NECK_BELOW,
  WOC_ARMOR_NECK_KEEP,
  WOC_ARMOR_ROOM,
  WOC_RACE_BASE_TARGET,
  wocArmorFitDesignOf,
} from '../src/render/characters/woc_race_armor_fit_core';
import { stampWocRaceBody } from '../src/render/characters/woc_race_body';
import {
  WOC_HEAD_LANDMARKS,
  wocHeadWarpOf,
  wocHeadWarpPoint,
} from '../src/render/characters/woc_race_head_warp_core';

/** Joints of the made-up rig: a hip, two legs on it, and a skirt flap on the left leg that
 *  no body vertex rides. */
const HIPS = 0;
const LEG_L = 1;
const LEG_R = 2;
const FLAP_L = 3;
const PARENTS = [-1, HIPS, HIPS, LEG_L];

interface Made {
  positions: number[];
  toBase: number[];
  skinIndex: number[];
  skinWeight: number[];
}

/** A leg: rings of vertices round a vertical axis at x = cx, each `grow` thicker on the race
 *  than on the base body (the race's place out from the axis; `toBase` back in). */
function leg(made: Made, cx: number, radius: number, grow: number, joint: number): void {
  for (let ring = 0; ring <= 10; ring++) {
    const y = -0.5 + ring * 0.05;
    for (let a = 0; a < 24; a++) {
      const th = (a / 24) * Math.PI * 2;
      const ux = Math.cos(th);
      const uz = Math.sin(th);
      made.positions.push(cx + ux * (radius + grow), y, uz * (radius + grow));
      made.toBase.push(-ux * grow, 0, -uz * grow);
      made.skinIndex.push(joint, 0, 0, 0);
      made.skinWeight.push(1, 0, 0, 0);
    }
  }
}

const empty = (): Made => ({ positions: [], toBase: [], skinIndex: [], skinWeight: [] });

/** Two legs 0.3 apart, each 0.03 thicker on the race. */
function legs(): ArmorFitBody {
  const made = empty();
  leg(made, 0.15, 0.08, 0.03, LEG_L);
  leg(made, -0.15, 0.08, 0.03, LEG_R);
  return armorFitBody({ ...made, parents: PARENTS });
}

/** A flat patch of body on the hips joint, every vertex moved by `move`. */
function patch(move: [number, number, number]): ArmorFitBody {
  const made = empty();
  for (let i = 0; i <= 20; i++) {
    for (let j = 0; j <= 20; j++) {
      const x = -0.5 + i * 0.05;
      const y = -0.5 + j * 0.05;
      made.positions.push(x + move[0], y + move[1], move[2]);
      made.toBase.push(-move[0], -move[1], -move[2]);
      made.skinIndex.push(HIPS, 0, 0, 0);
      made.skinWeight.push(1, 0, 0, 0);
    }
  }
  return armorFitBody({ ...made, parents: PARENTS });
}

/** One skinned vertex's place after the fit. */
function fitOne(
  body: ArmorFitBody,
  p: [number, number, number],
  skin: [number, number][],
): [number, number, number] {
  const skinIndex = [0, 0, 0, 0];
  const skinWeight = [0, 0, 0, 0];
  skin.forEach(([joint, weight], k) => {
    skinIndex[k] = joint;
    skinWeight[k] = weight;
  });
  const out = new Float32Array(3);
  armorFitPositions(body, { positions: p, skinIndex, skinWeight }, out);
  return [out[0], out[1], out[2]];
}

describe('the armor fit of a race body (the rule)', () => {
  it('moves a piece lying on the body by the body vertices it lies on', () => {
    const body = patch([0.02, -0.01, 0.04]);
    const [x, y, z] = fitOne(body, [0.1, 0.05, 0.02], [[HIPS, 1]]);
    expect(x).toBeCloseTo(0.12, 5);
    expect(y).toBeCloseTo(0.04, 5);
    expect(z).toBeCloseTo(0.06, 5);
  });

  it('follows the joints a vertex rides, never the nearest leg alone', () => {
    const body = legs();
    // a robe's front, just right of the middle (nearer the right leg, at x < 0)
    const at: [number, number, number] = [-0.01, 0, 0.12];
    const left = fitOne(body, at, [[LEG_L, 1]]);
    const right = fitOne(body, at, [[LEG_R, 1]]);
    // each leg grows away from its own bone: the left leg's move points right (-x), the
    // right's left (+x); a vertex takes its own leg's even where the other is nearer
    expect(left[0]).toBeLessThan(at[0] - 0.005);
    expect(right[0]).toBeGreaterThan(at[0] + 0.005);
    // a vertex on both legs takes both: across the middle the two cancel, and it only
    // comes forward (no fold down the front)
    const both = fitOne(
      body,
      [0, 0, 0.12],
      [
        [LEG_L, 0.5],
        [LEG_R, 0.5],
      ],
    );
    expect(Math.abs(both[0])).toBeLessThan(1e-6);
    expect(both[2]).toBeGreaterThan(0.12 + 0.005);
  });

  it('stands a joint the body has no vertices on on its nearest ancestor that has', () => {
    const body = legs();
    expect(body.stand[FLAP_L]).toBe(LEG_L);
    // the hip rides no vertex and has no ancestor: it moves nothing
    expect(body.stand[HIPS]).toBe(-1);
    const flap = fitOne(body, [0.15, 0, 0.12], [[FLAP_L, 1]]);
    const thigh = fitOne(body, [0.15, 0, 0.12], [[LEG_L, 1]]);
    expect(flap).toEqual(thigh);
    // a vertex on a joint that stands on nothing keeps its place, and so does that share of
    // a vertex split with one that does
    expect(fitOne(body, [0.15, 0, 0.12], [[HIPS, 1]])).toEqual([
      Math.fround(0.15),
      0,
      Math.fround(0.12),
    ]);
    const half = fitOne(
      body,
      [0.15, 0, 0.12],
      [
        [LEG_L, 0.5],
        [HIPS, 0.5],
      ],
    );
    expect(half[2] - 0.12).toBeCloseTo((thigh[2] - 0.12) / 2, 6);
  });

  it('eases the move off with distance from the body, to nothing past FAR', () => {
    expect(armorFitWeight(0)).toBe(1);
    expect(armorFitWeight(WOC_ARMOR_FIT_NEAR)).toBe(1);
    expect(armorFitWeight(WOC_ARMOR_FIT_FAR)).toBe(0);
    let last = 1;
    for (let d = WOC_ARMOR_FIT_NEAR; d <= WOC_ARMOR_FIT_FAR; d += 0.01) {
      const w = armorFitWeight(d);
      expect(w).toBeLessThanOrEqual(last);
      last = w;
    }
    const body = patch([0, 0, 0.05]);
    const near = fitOne(body, [0, 0, WOC_ARMOR_FIT_NEAR * 0.5], [[HIPS, 1]]);
    expect(near[2] - WOC_ARMOR_FIT_NEAR * 0.5).toBeCloseTo(0.05, 6);
    const mid = (WOC_ARMOR_FIT_NEAR + WOC_ARMOR_FIT_FAR) / 2;
    const between = fitOne(body, [0, 0, mid], [[HIPS, 1]]);
    expect(between[2] - mid).toBeCloseTo(0.05 * armorFitWeight(mid), 5);
    const far = fitOne(body, [0, 0, WOC_ARMOR_FIT_FAR + 0.05], [[HIPS, 1]]);
    expect(far[2]).toBeCloseTo(WOC_ARMOR_FIT_FAR + 0.05, 6);
  });

  it('moves two vertices at one place with one skin as one (a seam never opens)', () => {
    const body = legs();
    const positions = [0.02, 0.1, 0.11, 0.02, 0.1, 0.11];
    const skinIndex = [LEG_L, LEG_R, 0, 0, LEG_L, LEG_R, 0, 0];
    const skinWeight = [0.7, 0.3, 0, 0, 0.7, 0.3, 0, 0];
    const out = new Float32Array(6);
    armorFitPositions(body, { positions, skinIndex, skinWeight }, out);
    expect([out[0], out[1], out[2]]).toEqual([out[3], out[4], out[5]]);
  });

  it('is continuous: a vertex nudged a little moves a little', () => {
    const body = legs();
    let last: [number, number, number] | null = null;
    for (let x = -0.05; x <= 0.05; x += 0.002) {
      const now = fitOne(
        body,
        [x, 0, 0.12],
        [
          [LEG_L, 0.5],
          [LEG_R, 0.5],
        ],
      );
      if (last) {
        const step = Math.hypot(now[0] - last[0], now[1] - last[1], now[2] - last[2]);
        // the step taken (0.002) plus a change of move no bigger than it
        expect(step).toBeLessThan(0.006);
      }
      last = now;
    }
  });

  it('reads a rigid piece through the bone it hangs on, and gives it back in its own space', () => {
    const body = patch([0, 0, 0.04]);
    // the piece's own space is the bind space shifted one along x
    const toBind = new THREE.Matrix4().makeTranslation(1, 0, 0);
    const fromBind = toBind.clone().invert();
    const out = new Float32Array(3);
    const moved = armorFitPositions(
      body,
      {
        positions: [-0.9, 0.1, 0.02],
        skinIndex: null,
        skinWeight: null,
        joint: HIPS,
        toBind: toBind.elements,
        fromBind: fromBind.elements,
      },
      out,
    );
    expect(moved).toBe(1);
    expect(out[0]).toBeCloseTo(-0.9, 6);
    expect(out[1]).toBeCloseTo(0.1, 6);
    expect(out[2]).toBeCloseTo(0.06, 6);
  });

  it("moves the head's share as the head does, and the neck's share by both", () => {
    // a race's face is fitted over the human head: what rides the head bone (a helm) moves as
    // the face fit does there, and what rides the neck (a hood's face opening) takes that
    // move on top of the body's (as much as `near` says: none on the chest)
    const HEAD = 4;
    const made = empty();
    for (let i = 0; i <= 10; i++) {
      for (let j = 0; j <= 10; j++) {
        made.positions.push(-0.5 + i * 0.1, -0.5 + j * 0.1, 0.04);
        made.toBase.push(0, 0, -0.04);
        made.skinIndex.push(HIPS, 0, 0, 0);
        made.skinWeight.push(1, 0, 0, 0);
      }
    }
    const body = armorFitBody({ ...made, parents: [...PARENTS, HIPS] });
    const head = {
      joint: HEAD,
      also: [HIPS],
      move: (_x: number, _y: number, _z: number, out: Float64Array) => {
        out[0] = 0.01;
        out[1] = 0;
        out[2] = 0;
      },
    };
    const moveOf = (skinIndex: number[]): number[] => {
      const out = new Float32Array(3);
      armorFitPositions(
        body,
        { positions: [0, 0, 0.02], skinIndex, skinWeight: [1, 0, 0, 0], head },
        out,
      );
      return Array.from(out);
    };
    // on the head alone: the head's move, never the body's
    const onHead = moveOf([HEAD, 0, 0, 0]);
    expect(onHead[0]).toBeCloseTo(0.01, 6);
    expect(onHead[2]).toBeCloseTo(0.02, 6);
    // on the neck (here the hip stands for it): the body's move and the head's together
    const onNeck = moveOf([HIPS, 0, 0, 0]);
    expect(onNeck[0]).toBeCloseTo(0.01, 6);
    expect(onNeck[2]).toBeCloseTo(0.06, 6);
  });

  it('leaves the drop out of what rides the neck where it does not reach, never what rides the head', () => {
    // a face seated 3 cm lower than its sculpt: the head's move is that drop alone here, and
    // it reaches only places above y = 0. What rides the neck and the chest round the head (a
    // hood's face opening, its flap over the chest) takes it only where it reaches, so the flap
    // stays on the chest; what rides the head joint (a hood's crown, a plate collar) and a
    // rigid piece (a helm) keep their shape and take it whole
    const HEAD = 4;
    const made = empty();
    for (let i = 0; i <= 10; i++) {
      for (let j = 0; j <= 10; j++) {
        made.positions.push(-0.5 + i * 0.1, -0.5 + j * 0.1, 0.04);
        made.toBase.push(0, 0, 0);
        made.skinIndex.push(HIPS, 0, 0, 0);
        made.skinWeight.push(1, 0, 0, 0);
      }
    }
    const body = armorFitBody({ ...made, parents: [...PARENTS, HIPS] });
    // the hip stands for the neck here (`also`); `near` is left out, so the neck's share is
    // the head's whole move and only the drop's reach is in play
    const head = {
      joint: HEAD,
      also: [HIPS],
      move: (_x: number, _y: number, _z: number, out: Float64Array) => {
        out[0] = 0;
        out[1] = -0.03;
        out[2] = 0;
      },
      drop: [0, -0.03, 0] as const,
      dropReach: (_x: number, y: number, _z: number) => (y > 0 ? 1 : 0),
    };
    const fitted = (y: number, ride: 'neck' | 'head' | 'rigid'): number => {
      const out = new Float32Array(3);
      armorFitPositions(
        body,
        ride === 'rigid'
          ? { positions: [0, y, 0.02], skinIndex: null, skinWeight: null, joint: HEAD, head }
          : {
              positions: [0, y, 0.02],
              skinIndex: [ride === 'neck' ? HIPS : HEAD, 0, 0, 0],
              skinWeight: [1, 0, 0, 0],
              head,
            },
        out,
      );
      return out[1];
    };
    // riding the neck: the whole drop round the head, none where it does not reach
    expect(fitted(0.1, 'neck')).toBeCloseTo(0.1 - 0.03, 6);
    expect(fitted(-0.1, 'neck')).toBeCloseTo(-0.1, 6);
    // riding the head joint, or rigid: the whole drop everywhere
    expect(fitted(-0.1, 'head')).toBeCloseTo(-0.1 - 0.03, 6);
    expect(fitted(-0.1, 'rigid')).toBeCloseTo(-0.1 - 0.03, 6);
  });

  it('moves nothing on a body the reshape left as it was', () => {
    const body = patch([0, 0, 0]);
    expect(body.most).toBe(0);
    const out = new Float32Array(3);
    const moved = armorFitPositions(
      body,
      { positions: [0.1, 0.1, 0.02], skinIndex: [HIPS, 0, 0, 0], skinWeight: [1, 0, 0, 0] },
      out,
    );
    expect(moved).toBe(0);
    expect(Array.from(out)).toEqual([
      expect.closeTo(0.1, 6),
      expect.closeTo(0.1, 6),
      expect.closeTo(0.02, 6),
    ]);
  });
});

// ---------------------------------------------------------------------------
// The three.js half
// ---------------------------------------------------------------------------

/** A made-up race body root: one bone, one skinned patch of body moved +0.04 in z on the
 *  race (its `base` target back in), as a prepared race body root stands. */
function bodyRoot(): { root: THREE.Group; skeleton: THREE.Skeleton } {
  const root = new THREE.Group();
  const bone = new THREE.Bone();
  bone.name = 'hips';
  root.add(bone);
  const positions: number[] = [];
  const base: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= 10; i++) {
    for (let j = 0; j <= 10; j++) {
      positions.push(-0.5 + i * 0.1, -0.5 + j * 0.1, 0.04);
      base.push(0, 0, -0.04);
    }
  }
  for (let i = 0; i < 10; i++) {
    for (let j = 0; j < 10; j++) {
      const a = i * 11 + j;
      index.push(a, a + 11, a + 1, a + 1, a + 11, a + 12);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const count = positions.length / 3;
  geometry.setAttribute(
    'skinIndex',
    new THREE.Uint16BufferAttribute(new Array(count * 4).fill(0), 4),
  );
  geometry.setAttribute(
    'skinWeight',
    new THREE.Float32BufferAttribute(
      Array.from({ length: count * 4 }, (_, k) => (k % 4 === 0 ? 1 : 0)),
      4,
    ),
  );
  geometry.setIndex(index);
  geometry.morphAttributes.position = [new THREE.Float32BufferAttribute(base, 3)];
  geometry.morphTargetsRelative = true;
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial());
  mesh.morphTargetDictionary = { [WOC_RACE_BASE_TARGET]: 0 };
  mesh.morphTargetInfluences = [0];
  const skeleton = new THREE.Skeleton([bone]);
  root.add(mesh);
  mesh.bind(skeleton, new THREE.Matrix4());
  return { root, skeleton };
}

/** An armor piece lying 0.02 off the base body's patch, skinned to the one bone. */
function armorPiece(skeleton: THREE.Skeleton): THREE.SkinnedMesh {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([0, 0, 0.02, 0.1, 0, 0.02, 0, 0.1, 0.02], 3),
  );
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(12).fill(0), 4));
  geometry.setAttribute(
    'skinWeight',
    new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4),
  );
  geometry.setIndex([0, 1, 2]);
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial());
  mesh.bind(skeleton, new THREE.Matrix4());
  return mesh;
}

describe("the head's share of a race's armor fit", () => {
  const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const warp = wocHeadWarpOf('oa');
  if (!warp) throw new Error('the orc man has a face fit');
  const L = WOC_HEAD_LANDMARKS[warp.source];
  const depth = (L.front + L.back) / 2;
  const share = armorHeadShare(warp, IDENTITY, IDENTITY);

  it("is whole round the head and none on the chest or out at a pauldron's reach", () => {
    // the head's middle, the chin at the face's front, the nape a little under the neck rim
    expect(share.near(L.mid, L.eyeY, depth)).toBe(1);
    expect(share.near(L.mid, L.chinY, L.front)).toBe(1);
    expect(share.near(L.mid, L.neckY - WOC_ARMOR_NECK_KEEP, L.back)).toBe(1);
    // a robe's collar on the breastbone, well under the chin in front: none
    expect(share.near(L.mid, L.chinY - WOC_ARMOR_NECK_BELOW, L.front)).toBe(0);
    // behind, it eases out over WOC_ARMOR_NECK_BELOW under the nape's level
    const nape = L.neckY - WOC_ARMOR_NECK_KEEP;
    expect(share.near(L.mid, nape - WOC_ARMOR_NECK_BELOW, L.back)).toBe(0);
    const half = share.near(L.mid, nape - WOC_ARMOR_NECK_BELOW / 2, L.back);
    expect(half).toBeGreaterThan(0.4);
    expect(half).toBeLessThan(0.6);
    // out to the side at jaw height (a pauldron's top): whole inside NEAR, none past FAR
    expect(share.near(L.mid + WOC_ARMOR_HEAD_NEAR * 0.9, L.chinY, depth)).toBe(1);
    expect(share.near(L.mid + WOC_ARMOR_HEAD_FAR * 1.01, L.chinY, depth)).toBe(0);
  });

  it("reaches the orc man's drop whole round the head, easing to none under where the move is whole", () => {
    // his face sits 3 cm lower than his sculpt (RACE_FACE_DROP), down the head bone's up
    expect(warp.face.drop).toBe(0.03);
    expect(share.drop[0]).toBeCloseTo(0, 12);
    expect(share.drop[1]).toBeCloseTo(-0.03, 12);
    expect(share.drop[2]).toBeCloseTo(0, 12);
    // whole at the chin in front and at the nape's level behind, none WOC_ARMOR_DROP_BELOW under
    expect(share.dropReach(L.mid, L.chinY, L.front)).toBe(1);
    expect(share.dropReach(L.mid, L.chinY - WOC_ARMOR_DROP_BELOW, L.front)).toBe(0);
    const nape = L.neckY - WOC_ARMOR_NECK_KEEP;
    expect(share.dropReach(L.mid, nape, L.back)).toBe(1);
    expect(share.dropReach(L.mid, nape - WOC_ARMOR_DROP_BELOW, L.back)).toBe(0);
    const half = share.dropReach(L.mid, nape - WOC_ARMOR_DROP_BELOW / 2, L.back);
    expect(half).toBeGreaterThan(0.4);
    expect(half).toBeLessThan(0.6);
    // a face seated where its sculpt was: nothing to leave out anywhere
    const plain = wocHeadWarpOf('ob');
    if (!plain) throw new Error('the orc woman has a face fit');
    const none = armorHeadShare(plain, IDENTITY, IDENTITY);
    expect(plain.face.drop).toBe(0);
    expect(none.dropReach(L.mid, L.chinY - 0.2, L.front)).toBe(1);
  });

  it('eases with no step: a place nudged a little changes it a little', () => {
    // a walk from the crown down the front past the chest, and down the back of the neck
    for (const z of [L.front, depth, L.back]) {
      let last = share.near(L.mid, L.crownY, z);
      for (let y = L.crownY; y > L.neckY - 0.2; y -= 0.002) {
        const now = share.near(L.mid, y, z);
        expect(Math.abs(now - last)).toBeLessThan(0.08);
        expect(Number.isFinite(now)).toBe(true);
        last = now;
      }
    }
  });

  it("moves a place by the face fit, standing it WOC_ARMOR_ROOM further from the race's skull middle", () => {
    const race = warp.face.centre.map((v, k) => v + warp.face.shift[k]);
    const fitted = new Float64Array(3);
    const out = new Float64Array(3);
    for (const p of [
      [L.mid, L.crownY + 0.01, depth],
      [L.mid + 0.07, L.eyeY, depth],
      [L.mid, L.chinY, L.front + 0.01],
      [L.mid, L.neckY, L.back - 0.01],
    ]) {
      wocHeadWarpPoint(warp, p[0], p[1], p[2], fitted);
      share.move(p[0], p[1], p[2], out);
      for (let k = 0; k < 3; k++) {
        const want = race[k] + (fitted[k] - race[k]) * (1 + WOC_ARMOR_ROOM);
        expect(p[k] + out[k]).toBeCloseTo(want, 9);
      }
    }
  });

  it("reads a bind-space place through the head bone's frame, and gives the move back in bind space", () => {
    // the head bone one unit up and a quarter turn round y: a place there is the same place
    // of the head, and its move turns with the bone
    const c = Math.cos(Math.PI / 2);
    const s = Math.sin(Math.PI / 2);
    // fromHead: head space to bind space (turn, then lift); toHead its inverse
    const fromHead = [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 1, 0, 1];
    const toHead = [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, -1, 0, 1];
    const turned = armorHeadShare(warp, toHead, fromHead);
    const head = [L.mid + 0.03, L.eyeY, L.front];
    const bind = [
      fromHead[0] * head[0] + fromHead[4] * head[1] + fromHead[8] * head[2] + fromHead[12],
      fromHead[1] * head[0] + fromHead[5] * head[1] + fromHead[9] * head[2] + fromHead[13],
      fromHead[2] * head[0] + fromHead[6] * head[1] + fromHead[10] * head[2] + fromHead[14],
    ];
    expect(turned.near(bind[0], bind[1], bind[2])).toBeCloseTo(
      share.near(head[0], head[1], head[2]),
      12,
    );
    const inHead = new Float64Array(3);
    const inBind = new Float64Array(3);
    share.move(head[0], head[1], head[2], inHead);
    turned.move(bind[0], bind[1], bind[2], inBind);
    // the move turned by the bone's quarter turn
    expect(inBind[0]).toBeCloseTo(fromHead[0] * inHead[0] + fromHead[8] * inHead[2], 12);
    expect(inBind[1]).toBeCloseTo(inHead[1], 12);
    expect(inBind[2]).toBeCloseTo(fromHead[2] * inHead[0] + fromHead[10] * inHead[2], 12);
  });
});

describe('the armor fit of a race body (three.js)', () => {
  it('gives a race wearer a moved copy of each part, shared by every wearer of that race', () => {
    resetWocRaceArmorFitForTest();
    const { root, skeleton } = bodyRoot();
    prepareWocRaceArmorFit(root, 'orc', 'male');
    expect(wocRaceArmorFitReady('orc', 'male')).toBe(true);
    stampWocRaceBody(root, 'orc', 'male');
    const first = armorPiece(skeleton);
    const source = first.geometry;
    fitWocArmorToRace(root, 'male', [first], skeleton, new THREE.Matrix4());
    expect(first.geometry).not.toBe(source);
    const moved = first.geometry.getAttribute('position');
    expect(moved.getZ(0)).toBeCloseTo(0.06, 5);
    // every buffer but the positions is the file's own
    expect(first.geometry.getAttribute('skinIndex')).toBe(source.getAttribute('skinIndex'));
    expect(first.geometry.index).toBe(source.index);
    // its bounds are its own (it grew with the body), and the part is culled by them
    expect(first.geometry.boundingBox?.max.z).toBeCloseTo(0.06, 5);
    const sphere = first.geometry.boundingSphere;
    expect(sphere).not.toBeNull();
    expect(first.boundingSphere?.equals(sphere as THREE.Sphere)).toBe(true);
    expect(first.boundingSphere).not.toBe(sphere);
    // and its design is still the file's: a test of what the piece IS (a robe, a collar,
    // woc_race_conform.ts) reads the file's own positions through the copy's
    expect(wocArmorFitDesignOf(moved)).toBe(source.getAttribute('position'));
    expect(wocArmorFitDesignOf(source.getAttribute('position'))).toBe(
      source.getAttribute('position'),
    );
    // a second wearer of the race draws the same copy
    const second = armorPiece(skeleton);
    second.geometry = source;
    fitWocArmorToRace(root, 'male', [second], skeleton, new THREE.Matrix4());
    expect(second.geometry).toBe(first.geometry);
  });

  it('changes nothing on a body of no race, or a race body that ships no fit', () => {
    resetWocRaceArmorFitForTest();
    const { root, skeleton } = bodyRoot();
    prepareWocRaceArmorFit(root, 'orc', 'male');
    const piece = armorPiece(skeleton);
    const source = piece.geometry;
    // not stamped as any race's body
    fitWocArmorToRace(root, 'male', [piece], skeleton, new THREE.Matrix4());
    expect(piece.geometry).toBe(source);
    // stamped, but of a fit no body of that race was prepared for
    stampWocRaceBody(root, 'orc', 'female');
    fitWocArmorToRace(root, 'female', [piece], skeleton, new THREE.Matrix4());
    expect(piece.geometry).toBe(source);
  });

  it('frees the copies with the file geometry, and never frees one alone', () => {
    resetWocRaceArmorFitForTest();
    const { root, skeleton } = bodyRoot();
    prepareWocRaceArmorFit(root, 'gnome', 'male');
    stampWocRaceBody(root, 'gnome', 'male');
    const piece = armorPiece(skeleton);
    const source = piece.geometry;
    fitWocArmorToRace(root, 'male', [piece], skeleton, new THREE.Matrix4());
    const copy = piece.geometry;
    let freed = 0;
    copy.addEventListener('dispose', () => freed++);
    copy.dispose();
    expect(freed).toBe(0);
    source.dispose();
    expect(freed).toBe(1);
  });

  it('fits a file ahead off its templates: the attach after finds every copy made', () => {
    resetWocRaceArmorFitForTest();
    const { root, skeleton } = bodyRoot();
    prepareWocRaceArmorFit(root, 'orc', 'male');
    stampWocRaceBody(root, 'orc', 'male');
    // the bone rests one along x in bind space
    skeleton.boneInverses[0] = new THREE.Matrix4().makeTranslation(-1, 0, 0);
    // a prepared file: a skinned template, and a rigid part on the bone (its node a little up)
    const template = armorPiece(skeleton);
    const rigidGeometry = new THREE.BufferGeometry();
    rigidGeometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-1, 0.09, 0.02, -0.9, 0.09, 0.02], 3),
    );
    const node = new THREE.Group();
    node.position.set(0, 0.01, 0);
    node.add(new THREE.Mesh(rigidGeometry, new THREE.MeshStandardMaterial()));
    const prepared = {
      templates: [{ geometry: template.geometry }],
      rigid: [{ bone: 'hips', node }],
    };
    const rig = {
      boneNames: skeleton.bones.map((bone) => bone.name),
      boneInverses: skeleton.boneInverses,
    };
    const spans: string[] = [];
    setBuildSpanSink((kind) => spans.push(kind));
    try {
      expect(wocArmorFittedFor(prepared, 'orc', 'male')).toBe(false);
      expect(prefitWocArmorForRace(prepared, 'orc', 'male', rig, new THREE.Matrix4())).toBe(true);
      expect(wocArmorFittedFor(prepared, 'orc', 'male')).toBe(true);
      expect(wocArmorFittedFor(prepared, 'orc', 'female')).toBe(false);
      // one copy a part
      expect(spans.filter((k) => k === WOC_ARMOR_FIT_SPAN)).toHaveLength(2);
      // a wearer attaches it as the store hangs it: the skinned part over the template's
      // geometry, the rigid part's node cloned under a wrapper on the bone
      const worn = new THREE.SkinnedMesh(template.geometry, template.material);
      worn.bind(skeleton, new THREE.Matrix4());
      const wrapper = new THREE.Group();
      skeleton.bones[0].add(wrapper);
      wrapper.add(node.clone(true));
      fitWocArmorToRace(root, 'male', [worn, wrapper], skeleton, new THREE.Matrix4());
      // nothing fitted again: both copies were there, and both moved with the body
      expect(spans.filter((k) => k === WOC_ARMOR_FIT_SPAN)).toHaveLength(2);
      expect(worn.geometry).not.toBe(template.geometry);
      expect(worn.geometry.getAttribute('position').getZ(0)).toBeCloseTo(0.06, 5);
      const hung = wrapper.children[0].children[0] as THREE.Mesh;
      expect(hung.geometry).not.toBe(rigidGeometry);
      expect(hung.geometry.getAttribute('position').getZ(0)).toBeCloseTo(0.06, 5);
      // a race body with no fit gets nothing ahead
      expect(prefitWocArmorForRace(prepared, 'gnome', 'male', rig, new THREE.Matrix4())).toBe(
        false,
      );
      expect(wocArmorFittedFor(prepared, 'gnome', 'male')).toBe(false);
    } finally {
      setBuildSpanSink(null);
    }
  });

  it('fits a rigid part through the rest pose of the bone it hangs on', () => {
    resetWocRaceArmorFitForTest();
    const { root, skeleton } = bodyRoot();
    prepareWocRaceArmorFit(root, 'goblin', 'male');
    stampWocRaceBody(root, 'goblin', 'male');
    // the bone rests one along x in bind space; the part hangs on it, its own space the bone's
    const bone = skeleton.bones[0];
    skeleton.boneInverses[0] = new THREE.Matrix4().makeTranslation(-1, 0, 0);
    const wrapper = new THREE.Group();
    bone.add(wrapper);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0.1, 0.02], 3));
    const part = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial());
    wrapper.add(part);
    fitWocArmorToRace(root, 'male', [wrapper], skeleton, new THREE.Matrix4());
    const at = part.geometry.getAttribute('position');
    expect(at.getX(0)).toBeCloseTo(-1, 5);
    expect(at.getZ(0)).toBeCloseTo(0.06, 5);
  });
});
