// A race's head: its own sculpted face wearing the human head's hairstyles and facial hair
// (woc_race_face_core.ts, woc_race_head_warp_core.ts and its three.js half
// woc_race_head_warp.ts). The fit of each race face is held here to the shipped files: the
// human head's scalp, carried through a race's map, lands on that race's own face file. The
// landmarks the helm falloff reads are held to the shipped human heads too.
import path from 'node:path';
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { WocLodExtension } from '../scripts/assets/woc_character/woc_lod_extension.mjs';
import type { WocRigidTemplate } from '../src/render/characters/woc_armor_bind';
import {
  WOC_HEAD_TYPES,
  WOC_RACE_EARS_FOLDED_MORPH,
  type WocHeadType,
  wocHeadBaseNode,
  wocHeadCoreUrl,
} from '../src/render/characters/woc_head_catalog';
import { WOC_RACE_DEFS, wocRaceHeightFactor } from '../src/render/characters/woc_race_core';
import {
  decodeWocRaceFaceRatios,
  WOC_RACE_FACE_GRID,
  wocRaceFaceMapOf,
  wocRaceFaceRatio,
} from '../src/render/characters/woc_race_face_core';
import { WOC_RACE_FACE_FITS } from '../src/render/characters/woc_race_face_fit.generated';
import {
  warpWocHeadGeometry,
  warpWocHeadTemplates,
  wocHeadTemplateAwaitsWarp,
} from '../src/render/characters/woc_race_head_warp';
import {
  WOC_HEAD_LANDMARKS,
  type WocHeadWarp,
  wocHeadPiercingSiteOf,
  wocHeadWarpCrownRise,
  wocHeadWarpOf,
  wocHeadWarpPoint,
  wocHeadWarpSurface,
  wocSettleMove,
  wocShapeMoveAt,
} from '../src/render/characters/woc_race_head_warp_core';

const RACE_TYPES = ['oa', 'ob', 'ga', 'gb', 'na', 'nb'] as const;
const PUBLIC = path.resolve(__dirname, '..', 'public');

const map = (warp: WocHeadWarp, p: readonly number[]): number[] => {
  const out = new Float64Array(3);
  wocHeadWarpPoint(warp, p[0], p[1], p[2], out);
  return [out[0], out[1], out[2]];
};

function warpOf(type: string): WocHeadWarp {
  const warp = wocHeadWarpOf(type);
  if (!warp) throw new Error(`no warp for ${type}`);
  return warp;
}

describe('the race faces and the map that fits the human pieces to them', () => {
  it('is a map for every race head type, of the human head the catalog names', () => {
    for (const type of RACE_TYPES) {
      const warp = warpOf(type);
      expect(warp.source).toBe(WOC_HEAD_TYPES[type].source);
      expect(WOC_HEAD_TYPES[type].fit).toBe(
        WOC_HEAD_TYPES[WOC_HEAD_TYPES[type].source as WocHeadType].fit,
      );
      expect(warp.face).toBe(wocRaceFaceMapOf(type));
    }
    expect(wocHeadWarpOf('a')).toBeNull();
    expect(wocHeadWarpOf('b')).toBeNull();
    expect(wocRaceFaceMapOf('a')).toBeNull();
    for (const race of ['orc', 'gnome', 'goblin'] as const) {
      for (const fit of ['male', 'female'] as const) {
        expect(wocHeadWarpOf(WOC_RACE_DEFS[race].heads[fit])).not.toBeNull();
      }
    }
  });

  it('decodes every fit to a full grid of sane ratios, its centre inside the human skull', () => {
    const { lat, lon, lowest, highest } = WOC_RACE_FACE_GRID;
    expect(Object.keys(WOC_RACE_FACE_FITS).sort()).toEqual([...RACE_TYPES].sort());
    for (const type of RACE_TYPES) {
      const grid = decodeWocRaceFaceRatios(WOC_RACE_FACE_FITS[type].ratios);
      expect(grid.length, type).toBe(lat * lon);
      for (const v of grid) {
        expect(v).toBeGreaterThanOrEqual(lowest);
        expect(v).toBeLessThanOrEqual(highest);
      }
      const warp = warpOf(type);
      const L = WOC_HEAD_LANDMARKS[warp.source];
      const [x, y, z] = warp.face.centre;
      expect(Math.abs(x - L.mid), type).toBeLessThan(0.01);
      expect(y, type).toBeGreaterThan(L.chinY);
      expect(y, type).toBeLessThan(L.crownY);
      expect(z, type).toBeGreaterThan(L.back);
      expect(z, type).toBeLessThan(L.front);
    }
    // the decoder reads the build's 16 bit steps: the lowest and the highest
    const steps = new Uint8Array(lat * lon * 2);
    steps[2] = 0xff;
    steps[3] = 0xff;
    let text = '';
    for (const b of steps) text += String.fromCharCode(b);
    const decoded = decodeWocRaceFaceRatios(btoa(text));
    expect([decoded[0], decoded[1], decoded[2]]).toEqual(
      [lowest, highest, lowest].map(Math.fround),
    );
  });

  it('keeps every point on its own line from the human middle, moved to the race middle', () => {
    for (const type of RACE_TYPES) {
      const warp = warpOf(type);
      const c = warp.face.centre;
      const s = warp.face.shift;
      // the human middle lands on the race's
      const mid = map(warp, c);
      for (let k = 0; k < 3; k++) expect(mid[k]).toBeCloseTo(c[k] + s[k], 9);
      for (const d of [
        [0, 1, 0],
        [0.6, 0.3, 0.2],
        [-0.2, -0.4, 0.7],
        [0, 0, -1],
      ]) {
        const p = [c[0] + d[0] * 0.08, c[1] + d[1] * 0.08, c[2] + d[2] * 0.08];
        const q = map(warp, p);
        const o = [q[0] - c[0] - s[0], q[1] - c[1] - s[1], q[2] - c[2] - s[2]];
        // the same direction, scaled by the ratio there
        const ratio = wocRaceFaceRatio(warp.face, d[0], d[1], d[2]);
        for (let k = 0; k < 3; k++) expect(o[k]).toBeCloseTo((p[k] - c[k]) * ratio, 9);
        expect(ratio).toBeGreaterThan(0);
      }
    }
  });

  it('is smooth: a small step anywhere round the head moves a little', () => {
    for (const type of RACE_TYPES) {
      const warp = warpOf(type);
      const L = WOC_HEAD_LANDMARKS[warp.source];
      let worst = 0;
      // (the scalp and the face down past the chin: where hairstyles and beards sit)
      for (let y = L.chinY - 0.02; y <= L.crownY + 0.02; y += 0.006) {
        for (let x = -0.08; x <= 0.08; x += 0.008) {
          for (let z = L.back - 0.02; z <= L.front + 0.02; z += 0.008) {
            const a = map(warp, [L.mid + x, y, z]);
            const b = map(warp, [L.mid + x + 0.001, y + 0.001, z + 0.001]);
            worst = Math.max(worst, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
          }
        }
      }
      // a 1.7 mm step moves under a centimetre anywhere (no fold, no tear)
      expect(worst, type).toBeLessThan(0.01);
    }
  });

  it('carries a slider move through the map and turns the normals with it', () => {
    const warp = warpOf('ga');
    const L = WOC_HEAD_LANDMARKS.a;
    // a chin point, nudged down by a slider, its normal facing forward
    const positions = [L.mid, L.chinY + 0.005, L.front - 0.01];
    const identity = new THREE.Matrix4().elements;
    const out = wocHeadWarpSurface(warp, {
      positions,
      normals: [0, 0, 1],
      morphs: [[0, -0.004, 0]],
      toHead: identity,
      fromHead: identity,
    });
    const at = map(warp, positions);
    const moved = map(warp, [positions[0], positions[1] - 0.004, positions[2]]);
    for (let k = 0; k < 3; k++) {
      expect(out.positions[k]).toBeCloseTo(at[k], 5);
      expect(out.morphs[0][k]).toBeCloseTo(moved[k] - at[k], 5);
    }
    const n = out.normals;
    if (!n) throw new Error('normals');
    expect(Math.hypot(n[0], n[1], n[2])).toBeCloseTo(1, 5);
    expect(n[2]).toBeGreaterThan(0.5);
  });

  it('raises the crown by what the face file adds, and the nameplate rides it', () => {
    for (const type of RACE_TYPES) {
      const warp = warpOf(type);
      expect(wocHeadWarpCrownRise(warp), type).toBe(warp.face.crownRise);
    }
    for (const race of ['orc', 'gnome', 'goblin'] as const) {
      for (const fit of ['male', 'female'] as const) {
        const rise = wocHeadWarpCrownRise(warpOf(WOC_RACE_DEFS[race].heads[fit]));
        expect(rise > 0, `${race} ${fit}`).toBe(wocRaceHeightFactor(race, fit) > 1);
      }
    }
  });
});

/** Every triangle of one piece in its file's head bone space (9 floats each). */
async function pieceTriangles(
  io: NodeIO,
  file: string,
  name: string,
  morph?: string,
): Promise<Float64Array> {
  const doc = await io.read(file);
  const nodes = doc.getRoot().listNodes();
  const head = nodes.find((n) => n.getName() === 'head');
  const node = nodes.find((n) => n.getName() === name);
  if (!head || !node) throw new Error(`${file}: no head or no ${name}`);
  const m = new THREE.Matrix4()
    .fromArray(head.getWorldMatrix())
    .invert()
    .multiply(new THREE.Matrix4().fromArray(node.getWorldMatrix()));
  // with `morph`, the piece with that shape of it at its full weight
  const names = (node.getMesh()?.getExtras().targetNames as string[] | undefined) ?? [];
  const k = morph === undefined ? -1 : names.indexOf(morph);
  if (morph !== undefined && k < 0) throw new Error(`${file}: ${name} has no ${morph}`);
  const out: number[] = [];
  const el = [0, 0, 0];
  const dv = [0, 0, 0];
  const v = new THREE.Vector3();
  for (const prim of node.getMesh()?.listPrimitives() ?? []) {
    const pos = prim.getAttribute('POSITION');
    const idx = prim.getIndices();
    if (!pos) continue;
    const move = k >= 0 ? prim.listTargets()[k]?.getAttribute('POSITION') : null;
    const count = idx ? idx.getCount() : pos.getCount();
    for (let t = 0; t < count; t++) {
      const at = idx ? idx.getScalar(t) : t;
      pos.getElement(at, el);
      if (move) {
        move.getElement(at, dv);
        el[0] += dv[0];
        el[1] += dv[1];
        el[2] += dv[2];
      }
      v.set(el[0], el[1], el[2]).applyMatrix4(m);
      out.push(v.x, v.y, v.z);
    }
  }
  return Float64Array.from(out);
}

/** The nearest hit of a ray on a triangle soup, or null. */
function nearestHit(tris: Float64Array, o: number[], d: number[]): number | null {
  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i < tris.length; i += 9) {
    const e1 = [tris[i + 3] - tris[i], tris[i + 4] - tris[i + 1], tris[i + 5] - tris[i + 2]];
    const e2 = [tris[i + 6] - tris[i], tris[i + 7] - tris[i + 1], tris[i + 8] - tris[i + 2]];
    const p = [
      d[1] * e2[2] - d[2] * e2[1],
      d[2] * e2[0] - d[0] * e2[2],
      d[0] * e2[1] - d[1] * e2[0],
    ];
    const det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
    if (Math.abs(det) < 1e-12) continue;
    const t0 = [o[0] - tris[i], o[1] - tris[i + 1], o[2] - tris[i + 2]];
    const u = (t0[0] * p[0] + t0[1] * p[1] + t0[2] * p[2]) / det;
    if (u < 0 || u > 1) continue;
    const q = [
      t0[1] * e1[2] - t0[2] * e1[1],
      t0[2] * e1[0] - t0[0] * e1[2],
      t0[0] * e1[1] - t0[1] * e1[0],
    ];
    const w = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det;
    if (w < 0 || u + w > 1) continue;
    const t = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
    if (t > 1e-6 && t < best) best = t;
  }
  return Number.isFinite(best) ? best : null;
}

describe('the race faces that ship, against the human heads that ship', () => {
  const io = new NodeIO()
    .setLogger(new Logger(Logger.Verbosity.ERROR))
    .registerExtensions([...ALL_EXTENSIONS, WocLodExtension])
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const human = new Map<string, Float64Array>();
  const faces = new Map<string, Float64Array>();
  // each race face with its ears folded in (its WR_Ears_folded shape at full weight)
  const skulls = new Map<string, Float64Array>();

  beforeAll(async () => {
    await MeshoptDecoder.ready;
    for (const source of ['a', 'b'] as const) {
      human.set(
        source,
        await pieceTriangles(
          io,
          path.join(PUBLIC, wocHeadCoreUrl(source)),
          `WocHead_${source.toUpperCase()}_base`,
        ),
      );
    }
    for (const type of RACE_TYPES) {
      const file = path.join(PUBLIC, wocHeadCoreUrl(type));
      faces.set(type, await pieceTriangles(io, file, wocHeadBaseNode(type)));
      skulls.set(
        type,
        await pieceTriangles(io, file, wocHeadBaseNode(type), WOC_RACE_EARS_FOLDED_MORPH),
      );
    }
  }, 120_000);

  it('lands the human scalp on every race face: a hairstyle sits on the race skull', () => {
    for (const type of RACE_TYPES) {
      const warp = warpOf(type);
      const L = WOC_HEAD_LANDMARKS[warp.source];
      const scalp = human.get(warp.source);
      // measured with its ears folded in: a race's ear stands out of the hair behind the
      // temple (the orc woman's 2 cm proud of her skull there), and a ray from the skull's
      // middle that meets a standing ear first says nothing of the skull a hairstyle sits on
      const face = skulls.get(type);
      if (!scalp || !face) throw new Error(`${type}: files`);
      const raceMid = warp.face.centre.map((v, k) => v + warp.face.shift[k]);
      const misses: number[] = [];
      // every 7th corner of the human head above the brow: the scalp a hairstyle covers
      for (let i = 0; i < scalp.length; i += 21) {
        if (scalp[i + 1] < L.browY) continue;
        const q = map(warp, [scalp[i], scalp[i + 1], scalp[i + 2]]);
        const d = [q[0] - raceMid[0], q[1] - raceMid[1], q[2] - raceMid[2]];
        const reach = Math.hypot(d[0], d[1], d[2]);
        const hit = nearestHit(face, raceMid, [d[0] / reach, d[1] / reach, d[2] / reach]);
        if (hit !== null) misses.push(Math.abs(reach - hit));
      }
      misses.sort((x, y) => x - y);
      expect(misses.length, type).toBeGreaterThan(20);
      // within 4 mm for most of the scalp, never as much as two centimetres
      expect(misses[Math.floor(misses.length * 0.9)], type).toBeLessThan(0.004);
      expect(misses[misses.length - 1], type).toBeLessThan(0.02);
    }
  });

  it("raises each crown by the face file's own height over the human head's", () => {
    for (const type of RACE_TYPES) {
      const warp = warpOf(type);
      const top = (tris: Float64Array): number => {
        let y = Number.NEGATIVE_INFINITY;
        for (let i = 1; i < tris.length; i += 3) y = Math.max(y, tris[i]);
        return y;
      };
      const rise =
        top(faces.get(type) as Float64Array) - top(human.get(warp.source) as Float64Array);
      expect(warp.face.crownRise, type).toBeCloseTo(rise, 3);
    }
  });
});

describe('the landmarks the helm falloff reads, on the shipped human heads', () => {
  const pieces = new Map<string, { lo: number[]; hi: number[] }>();

  beforeAll(async () => {
    await MeshoptDecoder.ready;
    const io = new NodeIO()
      .setLogger(new Logger(Logger.Verbosity.ERROR))
      .registerExtensions([...ALL_EXTENSIONS, WocLodExtension])
      .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
    for (const type of ['a', 'b']) {
      const doc = await io.read(
        path.join(PUBLIC, `models/chars/players/woc/head_type_${type}_core.glb`),
      );
      const nodes = doc.getRoot().listNodes();
      const head = nodes.find((n) => n.getName() === 'head');
      if (!head) throw new Error('no head bone');
      const toHead = new THREE.Matrix4().fromArray(head.getWorldMatrix()).invert();
      for (const node of nodes) {
        const mesh = node.getMesh();
        if (!mesh) continue;
        const m = toHead.clone().multiply(new THREE.Matrix4().fromArray(node.getWorldMatrix()));
        const lo = [Infinity, Infinity, Infinity];
        const hi = [-Infinity, -Infinity, -Infinity];
        const el = [0, 0, 0];
        const v = new THREE.Vector3();
        for (const prim of mesh.listPrimitives()) {
          const pos = prim.getAttribute('POSITION');
          if (!pos) continue;
          for (let i = 0; i < pos.getCount(); i++) {
            pos.getElement(i, el);
            v.set(el[0], el[1], el[2]).applyMatrix4(m);
            for (let k = 0; k < 3; k++) {
              lo[k] = Math.min(lo[k], v.getComponent(k));
              hi[k] = Math.max(hi[k], v.getComponent(k));
            }
          }
        }
        pieces.set(node.getName(), { lo, hi });
      }
    }
  }, 60_000);

  const centre = (name: string): number[] => {
    const box = pieces.get(name);
    if (!box) throw new Error(`no ${name}`);
    return box.lo.map((x, k) => (x + box.hi[k]) / 2);
  };

  it.each(['a', 'b'] as const)(
    'stand where Type %s draws its eyes, nose, mouth and ears',
    (type) => {
      const T = type.toUpperCase();
      const L = WOC_HEAD_LANDMARKS[type];
      const eyeL = centre(`WocHead_${T}_eyes_default_L`);
      const eyeR = centre(`WocHead_${T}_eyes_default_R`);
      // the face's midline is halfway between the eyes
      expect((eyeL[0] + eyeR[0]) / 2).toBeCloseTo(L.mid, 2);
      expect((eyeL[0] - eyeR[0]) / 2).toBeCloseTo(L.eyeX, 2);
      expect(eyeL[1]).toBeCloseTo(L.eyeY, 2);
      expect(eyeL[2]).toBeCloseTo(L.eyeZ, 2);
      expect(centre(`WocHead_${T}_nose_default`)[1]).toBeCloseTo(L.noseY, 2);
      expect(centre(`WocHead_${T}_mouth_default`)[1]).toBeCloseTo(L.mouthY, 2);
      expect(centre(`WocHead_${T}_ears_default_L`)[1]).toBeCloseTo(L.earY, 2);
      const base = pieces.get(`WocHead_${T}_base`);
      if (!base) throw new Error('no base');
      expect(base.lo[1]).toBeCloseTo(L.neckY, 2);
      expect(base.hi[1]).toBeCloseTo(L.crownY, 2);
      expect(base.hi[2]).toBeCloseTo(L.front, 2);
      expect(base.lo[2]).toBeCloseTo(L.back, 2);
    },
  );
});

describe('a race head type hangs its own copy of the human pieces', () => {
  /** A made-up head file's prepared pieces: a hairstyle with a slider, a beard, and a part on
   *  another bone. */
  function templates(): WocRigidTemplate[] {
    const mesh = (name: string, positions: number[], morph: number[] | null): THREE.Object3D => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute(
        'normal',
        new THREE.Float32BufferAttribute(
          positions.map((_, i) => (i % 3 === 1 ? 1 : 0)),
          3,
        ),
      );
      geometry.setIndex([0, 1, 2]);
      if (morph) {
        geometry.morphAttributes.position = [new THREE.Float32BufferAttribute(morph, 3)];
        geometry.morphTargetsRelative = true;
      }
      const node = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ name: 'hair_x' }));
      node.name = name;
      return node;
    };
    return [
      {
        bone: 'head',
        node: mesh(
          'WocHead_A_hair_swept',
          [0, 0.16, 0.03, 0.05, 0.13, 0.0, -0.05, 0.13, 0.0],
          [0, 0.001, 0, 0, 0, 0, 0, 0, 0],
        ),
      },
      {
        bone: 'head',
        node: mesh(
          'WocHead_A_beard_boxed',
          [0, -0.005, 0.1, 0.03, 0.01, 0.09, -0.03, 0.01, 0.09],
          null,
        ),
      },
      { bone: 'chest', node: mesh('Armor_Cape', [0, 0, 0, 1, 0, 0, 0, 1, 0], null) },
    ];
  }

  it('moves every head piece onto the race face, keeps names and sliders, leaves other bones alone', () => {
    const own = templates();
    const raced = warpWocHeadTemplates('ga', own);
    // nothing is made until a piece is read (an assertion that prints a template reads it)
    const waiting = raced.map((p) => wocHeadTemplateAwaitsWarp(p));
    expect(waiting).toEqual([true, true, false]);
    expect(raced[0] === own[0]).toBe(false);
    expect(raced.map((p) => p.node.name)).toEqual(own.map((p) => p.node.name));
    expect(wocHeadTemplateAwaitsWarp(raced[0])).toBe(false);
    // the cape on the chest is the very template
    expect(raced[2]).toBe(own[2]);
    for (const k of [0, 1]) {
      const a = (own[k].node as THREE.Mesh).geometry;
      const b = (raced[k].node as THREE.Mesh).geometry;
      expect(b).not.toBe(a);
      expect(b.getAttribute('position').array).not.toEqual(a.getAttribute('position').array);
      // the index and every other buffer are the file's own
      expect(b.index).toBe(a.index);
    }
    const hair = (raced[0].node as THREE.Mesh).geometry;
    expect(hair.morphAttributes.position).toHaveLength(1);
    expect(hair.morphTargetsRelative).toBe(true);
    // a human head type hangs the file's own pieces
    expect(warpWocHeadTemplates('a', own)).toBe(own);
  });

  it('never frees the human head buffers a race copy shares', () => {
    const own = templates();
    const goblin = warpWocHeadTemplates('ga', own);
    const copy = (goblin[0].node as THREE.Mesh).geometry;
    let freed = 0;
    copy.addEventListener('dispose', () => freed++);
    copy.dispose();
    expect(freed).toBe(0);
  });

  it("settles a piercing whole on the race's own part, the map's shape of it kept", () => {
    // a human ear rim stud: a small triangle by the human ear
    const positions = [0.07, 0.12, -0.01, 0.075, 0.125, -0.01, 0.072, 0.12, -0.005];
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex([0, 1, 2]);
    const stud = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ name: 'metal_gold' }));
    stud.name = 'WocHead_A_piercing_rim_l';
    for (const type of ['ga', 'oa', 'na'] as const) {
      const [raced] = warpWocHeadTemplates(type, [{ bone: 'head', node: stud }]);
      const settled = (raced.node as THREE.Mesh).geometry.getAttribute('position');
      // its middle on the fit's own rim site (the goblin's: up at its great ear's tip)
      const site = WOC_RACE_FACE_FITS[type].piercings.rim_l;
      const middle = [0, 1, 2].map(
        (c) =>
          (settled.getComponent(0, c) + settled.getComponent(1, c) + settled.getComponent(2, c)) /
          3,
      );
      for (let c = 0; c < 3; c++) expect(middle[c], `${type} ${c}`).toBeCloseTo(site[c], 5);
      // one move for every vertex: the map's shape of the stud, carried whole
      const warp = wocHeadWarpOf(type);
      if (!warp) throw new Error(`${type} has a warp`);
      const mapped = warpWocHeadGeometry(warp, geometry, new THREE.Matrix4()).getAttribute(
        'position',
      );
      const move = (i: number, c: number) => settled.getComponent(i, c) - mapped.getComponent(i, c);
      for (let i = 1; i < 3; i++) {
        for (let c = 0; c < 3; c++)
          expect(move(i, c), `${type} ${i} ${c}`).toBeCloseTo(move(0, c), 6);
      }
    }
    // a piece under a transform of its own (a file's node placed, turned and scaled): its
    // middle, through that transform, still settles on the site, and the node keeps it
    const placed = new THREE.Mesh(geometry.clone(), stud.material);
    placed.name = 'WocHead_A_piercing_rim_l';
    placed.position.set(0.01, -0.02, 0.005);
    placed.rotation.set(0.2, -0.4, 0.1);
    placed.scale.setScalar(0.5);
    for (const type of ['ga', 'nb'] as const) {
      const [raced] = warpWocHeadTemplates(type, [{ bone: 'head', node: placed }]);
      const node = raced.node as THREE.Mesh;
      node.updateMatrix();
      expect(node.matrix.equals(placed.matrix), type).toBe(true);
      const settled = node.geometry.getAttribute('position');
      const middle = new THREE.Vector3();
      for (let i = 0; i < settled.count; i++) {
        middle.add(new THREE.Vector3().fromBufferAttribute(settled, i).applyMatrix4(node.matrix));
      }
      middle.divideScalar(settled.count);
      const site = WOC_RACE_FACE_FITS[type].piercings.rim_l;
      for (let c = 0; c < 3; c++) {
        expect(middle.getComponent(c), `${type} placed ${c}`).toBeCloseTo(site[c], 5);
      }
    }
    // a piercing that carries the human head's slider shapes (a brow stud's brow lift) drops
    // them on a race face, whose own shapes carry it (woc_race_piercings.ts): with both, a
    // slider would move it twice. A hairstyle keeps its own (the first test)
    const lifted = new THREE.BufferGeometry();
    lifted.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    lifted.setIndex([0, 1, 2]);
    lifted.morphAttributes.position = [
      new THREE.Float32BufferAttribute([0, 0.004, 0, 0, 0.004, 0, 0, 0.004, 0], 3),
    ];
    lifted.morphTargetsRelative = true;
    const brow = new THREE.Mesh(lifted, stud.material);
    brow.name = 'WocHead_A_piercing_brow';
    brow.updateMorphTargets();
    expect(brow.morphTargetInfluences).toHaveLength(1);
    const [browRaced] = warpWocHeadTemplates('na', [{ bone: 'head', node: brow }]);
    const browMesh = browRaced.node as THREE.Mesh;
    expect(browMesh.geometry.morphAttributes.position).toBeUndefined();
    expect(browMesh.morphTargetDictionary).toBeUndefined();
    expect(browMesh.morphTargetInfluences).toBeUndefined();
    // the human head's own piece keeps its shape
    expect(lifted.morphAttributes.position).toHaveLength(1);
    expect(brow.morphTargetInfluences).toHaveLength(1);
    // a hairstyle or a beard is not a piercing: it keeps the map's place
    expect(wocHeadPiercingSiteOf('WocHead_A_hair_swept')).toBeNull();
    expect(wocHeadPiercingSiteOf('WocHead_B_piercing_septum')).toBe('septum');
    expect(wocHeadPiercingSiteOf('WocHead_A_piercing_nowhere')).toBeNull();
  });

  it('carries a place with the face shapes at their weights, the skipped ones left out', () => {
    expect(wocSettleMove([0, 0, 0, 2, 0, 0, 1, 3, 0], [1, 1, 1])).toEqual([0, 0, 1]);
    expect(wocSettleMove([], [1, 2, 3])).toEqual([0, 0, 0]);
    const moves = [
      [0.01, 0, 0],
      [0, 0.02, 0],
      [0, 0, 0.5],
    ];
    const at = wocShapeMoveAt(
      [1, 0.5, 1],
      (k, out) => {
        out[0] = moves[k][0];
        out[1] = moves[k][1];
        out[2] = moves[k][2];
      },
      (k) => k === 2,
    );
    expect(at[0]).toBeCloseTo(0.01, 9);
    expect(at[1]).toBeCloseTo(0.01, 9);
    expect(at[2]).toBe(0);
  });
});
