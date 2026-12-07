// The shipped race files, held to the contract the runtime relies on. A race's own body
// (base_<race>_<fit>.glb) is the fit's shipped base body RESHAPED to the race's build: the same
// mesh, rig and weights, each vertex moved, with the race's outfit painted on. A race's face is
// a sculpt of its own (head_type_<type>_core.glb, woc_race_face_core.ts) carrying the face
// shapes the runtime drives on it by name. Everything here is read off the bytes that ship:
//
//   - a body keeps the fit's rig exactly: the same nodes at the same rest pose, the same
//     joints in the same order, and inverse binds that differ from the shipped base's by ONE
//     transform on every joint, which is what lets the runtime rebake the body into the
//     fit's bind space once (woc_race_body.ts bindWocRaceBodyToRig) so every armor file
//     binds to it unchanged;
//   - a body ships as two surfaces over one texture, `skin_body` (the faces the skin tone
//     takes) and `plain_body` (its clothes), which the runtime draws as one mesh behind a
//     mask of the skin faces' texels (woc_race_body.ts, woc_skin_mask_core.ts);
//   - it carries where each vertex sits on the shared body as the morph target `base` (worn
//     armor is moved by the same reshape, woc_race_armor_fit.ts), and the shared body's own
//     tuck under armor as `conform`, with its neck's further tuck under a collar as
//     `conform_neck` and its further depth under a robe as `conform_robe`
//     (woc_race_conform_core.ts): the body under armor sits as the shared body does;
//   - a face carries exactly the shapes its look drives (the creator's sliders, one shape for
//     every face part variant, its ears folded under a helm and its neck tucked under a
//     collar), on every one of its surfaces.
//
// The bodies are written by scripts/assets/woc_character/build_woc_races.mjs, the faces by
// build_woc_race_faces.mjs (race_face_features.mjs names their shapes). Their bytes,
// triangles and textures are budgeted beside every other character file
// (tests/woc_character_size_budget.test.ts, tests/woc_triangle_budget.test.ts,
// tests/woc_texture_budget.test.ts); the race table itself is tests/woc_race.test.ts.
import { existsSync } from 'node:fs';
import path from 'node:path';
import {
  type Document,
  Logger,
  type Node,
  NodeIO,
  type PrimitiveTarget,
} from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  HUMAN_LIP_EDGE_Y,
  RACE_FACE_DROP,
  RACE_FACE_HINTS,
  RACE_NECK_TUCK,
  raceNeckOf,
  raceNeckTuckMove,
} from '../scripts/assets/woc_character/race_face_features.mjs';
import { WocLodExtension } from '../scripts/assets/woc_character/woc_lod_extension.mjs';
import { ktx2MipCapFor } from '../src/render/assets/ktx2_mip_cap';
import { WOC_SPLIT_DIR, type WocFit } from '../src/render/characters/woc_armor_core';
import {
  WOC_HEAD_MORPHS,
  WOC_HEAD_TYPES,
  WOC_PIERCING_SITES,
  WOC_RACE_EARS_FOLDED_MORPH,
  WOC_RACE_FACE_SLOTS,
  WOC_RACE_NECK_TUCKED_MORPH,
  type WocHeadType,
  wocHeadBaseNode,
  wocHeadCoreUrl,
  wocHeadPiercingNode,
  wocHeadPiercingUrl,
  wocHeadSourceType,
} from '../src/render/characters/woc_head_catalog';
import { wocHeadLookFromAppearance } from '../src/render/characters/woc_head_look_core';
import { wocHeadDrawnMorphs } from '../src/render/characters/woc_head_stream_core';
import { WOC_RACE_BASE_TARGET } from '../src/render/characters/woc_race_armor_fit_core';
import { WOC_CONFORM_NECK_JOINTS } from '../src/render/characters/woc_race_conform';
import {
  WOC_CONFORM_NECK_TARGET,
  WOC_CONFORM_ROBE_TARGET,
  WOC_CONFORM_TARGET,
} from '../src/render/characters/woc_race_conform_core';
import {
  WOC_RACE_BODY_SKIN_MATERIAL,
  type WocRace,
  wocRaceBodyUrls,
  wocRaceHeadType,
} from '../src/render/characters/woc_race_core';
import { WOC_RACE_FACE_FITS } from '../src/render/characters/woc_race_face_fit.generated';
import {
  WOC_SKIN_MASK_SIZE,
  wocSkinMask,
  wocSkinMaskCoverage,
} from '../src/render/characters/woc_skin_mask_core';
import { signedDistanceTo } from './helpers/surface_distance';
import { readWocGlb, wocFilesOnDisk, wocGlbTextures } from './helpers/woc_shipped_files';

const PUBLIC = path.resolve(__dirname, '..', 'public');

/** Every race body that ships, written out: a new race or a dropped file changes this list. */
const BODIES: readonly { race: WocRace; fit: WocFit }[] = [
  { race: 'human', fit: 'male' },
  { race: 'human', fit: 'female' },
  { race: 'orc', fit: 'male' },
  { race: 'orc', fit: 'female' },
  { race: 'gnome', fit: 'male' },
  { race: 'gnome', fit: 'female' },
  { race: 'goblin', fit: 'male' },
  { race: 'goblin', fit: 'female' },
];

/** Every race face that ships. */
const FACES: readonly WocHeadType[] = ['oa', 'ob', 'ga', 'gb', 'na', 'nb'];

const BODY_NODE = 'Character_Body';
const bodyUrl = (race: string, fit: string) => `${WOC_SPLIT_DIR}/base_${race}_${fit}.glb`;
/** The shapes a body ships, in order. */
const SHAPES = ['conform', 'conform_neck', 'conform_robe', 'base'] as const;
type Shape = (typeof SHAPES)[number];

const docs = new Map<string, Document>();

async function read(io: NodeIO, url: string): Promise<void> {
  docs.set(url, await io.read(path.join(PUBLIC, url)));
}

beforeAll(async () => {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
  const io = new NodeIO()
    .setLogger(new Logger(Logger.Verbosity.ERROR))
    .registerExtensions([...ALL_EXTENSIONS, WocLodExtension])
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  for (const fit of ['male', 'female']) await read(io, `${WOC_SPLIT_DIR}/base_${fit}.glb`);
  for (const { race, fit } of BODIES) await read(io, bodyUrl(race, fit));
  for (const type of FACES) await read(io, wocHeadCoreUrl(type));
  // the human heads whose piercings the race faces wear
  for (const url of new Set(FACES.map(wocHeadPiercingUrl))) await read(io, url);
}, 120_000);

const doc = (url: string): Document => {
  const found = docs.get(url);
  if (!found) throw new Error(`${url} was not read`);
  return found;
};

const node = (d: Document, name: string): Node => {
  const found = d
    .getRoot()
    .listNodes()
    .find((n) => n.getName() === name);
  if (!found) throw new Error(`no node named ${name}`);
  return found;
};

/** A head piece's vertices, in its head bone's space (the `head` node's). */
function placesOf(d: Document, name: string): THREE.Vector3[] {
  const toHead = new THREE.Matrix4()
    .fromArray(node(d, 'head').getWorldMatrix())
    .invert()
    .multiply(new THREE.Matrix4().fromArray(node(d, name).getWorldMatrix()));
  const out: THREE.Vector3[] = [];
  const p = [0, 0, 0];
  for (const prim of node(d, name).getMesh()?.listPrimitives() ?? []) {
    const own = prim.getAttribute('POSITION');
    for (let i = 0; i < (own?.getCount() ?? 0); i++) {
      own?.getElement(i, p);
      out.push(new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(toHead));
    }
  }
  return out;
}

/** The middle of a head piece's vertices, in its head bone's space. */
function middleOf(d: Document, name: string): THREE.Vector3 {
  const all = placesOf(d, name);
  if (all.length === 0) throw new Error(`${name} has no vertices`);
  return all.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(all.length);
}

/** A document's nodes as `name < parent` rows with their rest pose, sorted by name. */
function rig(d: Document): { name: string; parent: string; rest: number[] }[] {
  return d
    .getRoot()
    .listNodes()
    .map((n) => ({
      name: n.getName(),
      parent: n.getParentNode()?.getName() ?? '',
      rest: [...n.getTranslation(), ...n.getRotation(), ...n.getScale()],
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** The transform that takes the shipped base's bind of one joint to a body's: the inverse of
 *  the base's inverse bind, times the body's. */
function rebindOf(shipped: ArrayLike<number>, written: ArrayLike<number>, joint: number) {
  const at = (m: ArrayLike<number>) =>
    new THREE.Matrix4().fromArray(Array.from({ length: 16 }, (_, i) => m[joint * 16 + i]));
  return at(shipped).invert().multiply(at(written)).elements;
}

/** A body file's drawn vertices at rest, in model space: each one skinned through the file's
 *  own joints and binds at its own place, and the model-space move each of its shapes makes
 *  of it (at rest a shape's move is skinned by the same blend of joints), with the triangles
 *  they make and where the neck joint stands. */
function restPlaces(d: Document): {
  own: number[][];
  moves: Record<Shape, number[][]>;
  triangles: number[][];
  neck: number[];
} {
  const body = node(d, BODY_NODE);
  const skin = body.getSkin();
  const mesh = body.getMesh();
  const binds = skin?.getInverseBindMatrices();
  if (!skin || !mesh || !binds) throw new Error('a body has no skin');
  const world = new THREE.Matrix4().fromArray(body.getWorldMatrix());
  const joints = skin.listJoints();
  // model = SUM w * (jointWorld * inverseBind) * nodeWorld * p (three's attached bind)
  const mats = joints.map((joint, k) =>
    new THREE.Matrix4()
      .fromArray(joint.getWorldMatrix())
      .multiply(new THREE.Matrix4().fromArray(binds.getElement(k, [])))
      .multiply(world),
  );
  const neckJoint = joints.find((joint) => joint.getName() === 'neck');
  if (!neckJoint) throw new Error('the rig has no neck');
  const names = (mesh.getExtras().targetNames as string[] | undefined) ?? [];
  const own: number[][] = [];
  const moves = Object.fromEntries(SHAPES.map((s) => [s, [] as number[][]])) as Record<
    Shape,
    number[][]
  >;
  const triangles: number[][] = [];
  const p = [0, 0, 0];
  const dv = [0, 0, 0];
  const j = [0, 0, 0, 0];
  const w = [0, 0, 0, 0];
  const at = new THREE.Vector3();
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute('POSITION');
    const jointsOf = prim.getAttribute('JOINTS_0');
    const weightsOf = prim.getAttribute('WEIGHTS_0');
    const index = prim.getIndices();
    if (!pos || !jointsOf || !weightsOf || !index) throw new Error('a body surface is not whole');
    const targets = prim.listTargets();
    const first = own.length;
    for (let i = 0; i < pos.getCount(); i++) {
      pos.getElement(i, p);
      jointsOf.getElement(i, j);
      weightsOf.getElement(i, w);
      const sum = w[0] + w[1] + w[2] + w[3];
      const here = [0, 0, 0];
      for (let k = 0; k < 4; k++) {
        if (w[k] === 0) continue;
        at.set(p[0], p[1], p[2]).applyMatrix4(mats[j[k]]);
        here[0] += (at.x * w[k]) / sum;
        here[1] += (at.y * w[k]) / sum;
        here[2] += (at.z * w[k]) / sum;
      }
      own.push(here);
      for (const shape of SHAPES) {
        const target = targets[names.indexOf(shape)]?.getAttribute('POSITION');
        const move = [0, 0, 0];
        if (target) {
          target.getElement(i, dv);
          for (let k = 0; k < 4; k++) {
            if (w[k] === 0) continue;
            at.set(dv[0], dv[1], dv[2]).transformDirection(mats[j[k]]);
            // transformDirection normalizes: the linear part's own scale, put back
            const scale = new THREE.Vector3().setFromMatrixScale(mats[j[k]]).x;
            const len = Math.hypot(dv[0], dv[1], dv[2]) * scale;
            move[0] += (at.x * len * w[k]) / sum;
            move[1] += (at.y * len * w[k]) / sum;
            move[2] += (at.z * len * w[k]) / sum;
          }
        }
        moves[shape].push(move);
      }
    }
    for (let f = 0; f + 2 < index.getCount(); f += 3) {
      triangles.push([
        first + index.getScalar(f),
        first + index.getScalar(f + 1),
        first + index.getScalar(f + 2),
      ]);
    }
  }
  const m = neckJoint.getWorldMatrix();
  return { own, moves, triangles, neck: [m[12], m[13], m[14]] };
}

/** A place plus the moves of the named shapes. */
const plus = (at: number[], ...moves: number[][]): number[] =>
  [0, 1, 2].map((k) => at[k] + moves.reduce((sum, m) => sum + m[k], 0));
const length = (m: number[]): number => Math.hypot(m[0], m[1], m[2]);

const worst = (a: ArrayLike<number>, b: ArrayLike<number>): number => {
  let out = 0;
  for (let i = 0; i < a.length; i++) out = Math.max(out, Math.abs(a[i] - b[i]));
  return out;
};

describe('the race files that ship', () => {
  it('are exactly the race table: eight bodies and six faces, each on disk', () => {
    const bodies = BODIES.map(({ race, fit }) => bodyUrl(race, fit));
    expect(wocRaceBodyUrls()).toEqual(bodies);
    for (const url of bodies) expect(existsSync(path.join(PUBLIC, url)), url).toBe(true);
    // ...and nothing on disk is named like a race body without being one
    const named = wocFilesOnDisk().filter((url) => /\/base_[a-z]+_(male|female)\.glb$/.test(url));
    expect(named).toEqual([...bodies].sort());
    // every race but the human wears a sculpted face of its own per body fit, in its head
    // type's own core file (woc_race_face_core.ts), and nothing else is named like one
    const faces = BODIES.filter(({ race }) => race !== 'human').map(({ race, fit }) =>
      wocHeadCoreUrl(wocRaceHeadType(race, fit)),
    );
    expect(faces).toHaveLength(6);
    for (const url of faces) expect(existsSync(path.join(PUBLIC, url)), url).toBe(true);
    const heads = wocFilesOnDisk().filter((url) => /\/head_type_[a-z]{2}_core\.glb$/.test(url));
    expect(heads).toEqual([...faces].sort());
    expect([...faces].sort()).toEqual(FACES.map((type) => wocHeadCoreUrl(type)).sort());
  });
});

describe("the human heads' stated lower lip edges (what a race's lip piercing hangs by)", () => {
  it.each(['a', 'b'] as const)('%s: stands by its own lip piercing', (letter) => {
    const head = doc(wocHeadCoreUrl(letter));
    const T = letter.toUpperCase();
    const piece = middleOf(head, `WocHead_${T}_piercing_lip`);
    expect(Math.abs(piece.y - HUMAN_LIP_EDGE_Y[letter])).toBeLessThan(0.003);
    if (letter === 'a') {
      // the man's is his lips' lowest place by his piercing (the woman's lip piece runs on
      // down over her chin, so hers is read off a close render)
      const lips = placesOf(head, `WocHead_${T}_mouth_default`).filter(
        (p) => Math.abs(p.x - piece.x) < 0.002,
      );
      const lowest = Math.min(...lips.map((p) => p.y));
      expect(Math.abs(lowest - HUMAN_LIP_EDGE_Y.a)).toBeLessThan(0.0005);
    }
  });
});

describe.each(FACES)("the %s race face's shapes", (type) => {
  const mesh = () => {
    const found = node(doc(wocHeadCoreUrl(type)), wocHeadBaseNode(type)).getMesh();
    if (!found) throw new Error(`${type}: the face piece has no mesh`);
    return found;
  };

  it('are exactly what the runtime drives on the face by name, on every surface', () => {
    // the morphs a face draws, bare and under a hood (a helm and a collar at once): the
    // creator's sliders, a shape for every face part variant, its ears folded and its neck
    // tucked (the bald crown and the scalp tucks are the hairstyles' pieces' own)
    const state = wocHeadLookFromAppearance(null, type);
    const sliders: string[] = Object.values(WOC_HEAD_MORPHS);
    const driven = [
      ...new Set([
        ...Object.keys(wocHeadDrawnMorphs(state, state.look, false, false)),
        ...Object.keys(wocHeadDrawnMorphs(state, state.look, true, true)),
      ]),
    ]
      .filter((name) => sliders.includes(name) || name.startsWith('WR_'))
      .sort();
    const variants = WOC_RACE_FACE_SLOTS.reduce(
      (n, slot) => n + WOC_HEAD_TYPES[type].slots[slot].length - 1,
      0,
    );
    expect(driven).toContain(WOC_RACE_EARS_FOLDED_MORPH);
    expect(driven).toContain(WOC_RACE_NECK_TUCKED_MORPH);
    expect(driven).toHaveLength(sliders.length + variants + 2);
    // glTF names a mesh's targets in one place, its `targetNames` (every surface reads them)
    const names = (mesh().getExtras().targetNames as string[] | undefined) ?? [];
    expect([...names].sort()).toEqual(driven);
    const prims = mesh().listPrimitives();
    // its skin, its eyeballs and the rest of its paint, each with a move for every vertex of
    // every shape
    expect(prims).toHaveLength(3);
    for (const prim of prims) {
      const count = prim.getAttribute('POSITION')?.getCount();
      expect(prim.listTargets()).toHaveLength(names.length);
      for (const target of prim.listTargets()) {
        expect(target.getAttribute('POSITION')?.getCount()).toBe(count);
      }
    }
  });

  it("settles every piercing through the race's own part, each ear's on its own side", () => {
    const sites = WOC_RACE_FACE_FITS[type].piercings;
    const piece = node(doc(wocHeadCoreUrl(type)), wocHeadBaseNode(type));
    // the piece's own transform takes it into its head bone's space, in metres
    const toBone = new THREE.Matrix4().fromArray(piece.getMatrix());
    const toMetres = new THREE.Matrix3().setFromMatrix4(toBone);
    const names = mesh().getExtras().targetNames as string[];
    const of = (pattern: RegExp) => names.flatMap((name, i) => (pattern.test(name) ? [i] : []));
    // the part each site goes through: the shapes of that part move the place it is nearest
    const PART: Record<(typeof WOC_PIERCING_SITES)[number], RegExp> = {
      lobe_l: /^WR_Ears_(?!folded$)/,
      lobe_r: /^WR_Ears_(?!folded$)/,
      rim_l: /^WR_Ears_(?!folded$)/,
      rim_r: /^WR_Ears_(?!folded$)/,
      nostril: /^WR_Nose_/,
      septum: /^WR_Nose_/,
      brow: /^WR_Brows_/,
      lip: /^WR_Mouth_/,
    };
    const folded = names.indexOf(WOC_RACE_EARS_FOLDED_MORPH);
    interface Vert {
      readonly at: THREE.Vector3;
      /** the surface's own outward normal there, in the bone's space */
      readonly out: THREE.Vector3;
      move(target: number): number;
    }
    const toNormals = new THREE.Matrix3().getNormalMatrix(toBone);
    const p = [0, 0, 0];
    const q = [0, 0, 0];
    const verts: Vert[] = mesh()
      .listPrimitives()
      .flatMap((prim) => {
        const own = prim.getAttribute('POSITION');
        const normals = prim.getAttribute('NORMAL');
        if (!own || !normals) throw new Error(`${type}: a surface has no positions or normals`);
        const targets = prim.listTargets();
        return Array.from({ length: own.getCount() }, (_, i): Vert => {
          own.getElement(i, p);
          normals.getElement(i, q);
          return {
            at: new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(toBone),
            out: new THREE.Vector3(q[0], q[1], q[2]).applyMatrix3(toNormals).normalize(),
            move: (target) => {
              const d = [0, 0, 0];
              targets[target].getAttribute('POSITION')?.getElement(i, d);
              return new THREE.Vector3(d[0], d[1], d[2]).applyMatrix3(toMetres).length();
            },
          };
        });
      });
    const most = (v: Vert, targets: readonly number[]) =>
      Math.max(0, ...targets.map((target) => v.move(target)));
    // the midline, where the nose shapes move
    const noses = verts.filter((v) => most(v, of(/^WR_Nose_/)) > 1e-4);
    const midX = noses.reduce((sum, v) => sum + v.at.x, 0) / noses.length;
    // the face's triangles in the bone's space, and how far a ray goes before it meets one
    const tris: THREE.Triangle[] = [];
    let first = 0;
    for (const prim of mesh().listPrimitives()) {
      const index = prim.getIndices()?.getArray() ?? [];
      for (let t = 0; t < index.length; t += 3) {
        const [a, b, c] = [index[t], index[t + 1], index[t + 2]].map((k) => verts[first + k].at);
        tris.push(new THREE.Triangle(a, b, c));
      }
      first += prim.getAttribute('POSITION')?.getCount() ?? 0;
    }
    const rayOut = (origin: THREE.Vector3, dir: THREE.Vector3): number => {
      const ray = new THREE.Ray(origin, dir);
      const met = new THREE.Vector3();
      let best = Number.POSITIVE_INFINITY;
      for (const tri of tris) {
        if (ray.intersectTriangle(tri.a, tri.b, tri.c, false, met)) {
          best = Math.min(best, met.distanceTo(origin));
        }
      }
      return best;
    };
    for (const site of WOC_PIERCING_SITES) {
      const at = new THREE.Vector3(...sites[site]);
      const near = verts.reduce((a, b) => (b.at.distanceTo(at) < a.at.distanceTo(at) ? b : a));
      // a ring's or a stud's middle stands off the skin as the human head's do (theirs 1 to 4
      // mm), that stand-off sized by the face fit as the ring itself is (up to about twice),
      // never out in the air
      expect(near.at.distanceTo(at), `${type} ${site}`).toBeLessThan(0.008);
      // and never sunk in it: along the skin's own normal there its middle stands no deeper
      // than 2 mm behind the surface (a ring through an ear's rim or a septum hugs it from just
      // inside, the human head's own rim rings by 1.2 mm), however the fit turned its stand-off
      const depth = at.clone().sub(near.at).dot(near.out);
      expect(depth, `${type} ${site}`).toBeGreaterThan(-0.002);
      if (site === 'lobe_l' || site === 'lobe_r') {
        // a lobe's hangs from its ear's lowest place, which can be below what the ear's
        // shapes reach (a gnome man's great rounded lobe hangs to his jaw's height): it is on
        // the ear's thin flap (a ray from just inside it straight in toward the skull leaves
        // the face within a centimetre and a half; from a jowl or the neck it would cross the
        // whole head), and no face part's shape carries it off with the jaw or the cheek
        const side = Math.sign(near.at.x - midX);
        const into = rayOut(
          new THREE.Vector3(near.at.x - side * 5e-4, near.at.y, near.at.z),
          new THREE.Vector3(-side, 0, 0),
        );
        expect(into, `${type} ${site}`).toBeLessThan(0.015);
        expect(most(near, of(/^WR_(Mouth|Nose|Eyes|Brows)_/)), `${type} ${site}`).toBeLessThan(
          5e-4,
        );
        continue;
      }
      // and the place it is nearest is its part's, so it rides that part's shapes (the runtime
      // carries it with the shapes there: woc_race_piercings.ts): half a millimetre or more
      expect(most(near, of(PART[site])), `${type} ${site}`).toBeGreaterThan(5e-4);
      // a rim's sits on the ear proper, what stands out of the skull (what its fold moves),
      // never the cheek, the jaw or the neck by it
      if (PART[site].source.includes('Ears')) {
        expect(near.move(folded), `${type} ${site}`).toBeGreaterThan(5e-4);
      }
    }
    // each ear's lobe and rim on the side its human head's own piece of that site sits, and a
    // rim above its lobe
    const mid = midX;
    const human = doc(wocHeadPiercingUrl(type));
    for (const site of ['lobe_l', 'rim_l', 'lobe_r', 'rim_r'] as const) {
      const own = Math.sign(middleOf(human, wocHeadPiercingNode(type, site)).x);
      expect(own, `${type} ${site}`).not.toBe(0);
      expect(Math.sign(sites[site][0] - mid), `${type} ${site}`).toBe(own);
    }
    // the brow's and the nostril's on their human piece's side of the face too (a millimetre
    // of give at the midline)
    for (const site of ['brow', 'nostril'] as const) {
      const own = Math.sign(middleOf(human, wocHeadPiercingNode(type, site)).x);
      expect(own, `${type} ${site}`).not.toBe(0);
      expect((sites[site][0] - mid) * own, `${type} ${site}`).toBeGreaterThan(-0.001);
    }
    expect(sites.rim_l[1], type).toBeGreaterThan(sites.lobe_l[1]);
    expect(sites.rim_r[1], type).toBeGreaterThan(sites.lobe_r[1]);
  });

  it('centres its mouth shapes on its stated mouth line, and its nose shapes on a stated tip', () => {
    // the fit carries the human mouth by the skull's shape alone, so every face states its own
    // mouth line (and the orc man his nose tip, his jaw standing further out than his nose):
    // race_face_features.mjs RACE_FACE_HINTS. Read back off the bytes: the height of the face
    // weighted by the fuller mouth's forward move (the mouth shapes' own weight), and by how
    // far the nose shapes move each place
    const hints = RACE_FACE_HINTS[type];
    if (hints?.mouthY === undefined) throw new Error(`${type} states no mouth line`);
    const piece = node(doc(wocHeadCoreUrl(type)), wocHeadBaseNode(type));
    const toBone = new THREE.Matrix4().fromArray(piece.getMatrix());
    const toMetres = new THREE.Matrix3().setFromMatrix4(toBone);
    const names = mesh().getExtras().targetNames as string[];
    const full = names.indexOf('WR_Mouth_full');
    const noses = names.flatMap((name, i) => (name.startsWith('WR_Nose_') ? [i] : []));
    expect(full, type).toBeGreaterThanOrEqual(0);
    let mouthW = 0;
    let mouthY = 0;
    let noseW = 0;
    let noseY = 0;
    const p = [0, 0, 0];
    const d = [0, 0, 0];
    const moveOf = (targets: readonly PrimitiveTarget[], k: number, i: number) => {
      targets[k].getAttribute('POSITION')?.getElement(i, d);
      return new THREE.Vector3(d[0], d[1], d[2]).applyMatrix3(toMetres);
    };
    for (const prim of mesh().listPrimitives()) {
      const own = prim.getAttribute('POSITION');
      if (!own) continue;
      const targets = prim.listTargets();
      for (let i = 0; i < own.getCount(); i++) {
        own.getElement(i, p);
        const y = new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(toBone).y;
        const w = Math.max(0, moveOf(targets, full, i).z);
        mouthW += w;
        mouthY += w * y;
        const n = Math.max(0, ...noses.map((k) => moveOf(targets, k, i).length()));
        noseW += n;
        noseY += n * y;
      }
    }
    // the hints are stated where the sculpt was seated; a face seated lower (RACE_FACE_DROP)
    // ships that much further down its head bone's up
    const drop = RACE_FACE_DROP[type] ?? 0;
    expect(Math.abs(mouthY / mouthW - (hints.mouthY - drop)), type).toBeLessThan(0.0035);
    if (hints.tipY !== undefined) {
      expect(Math.abs(noseY / noseW - (hints.tipY - drop)), type).toBeLessThan(0.01);
    }
  });

  it("hangs its lip piercing off its stated lower lip edge as the human's hangs off its own", () => {
    // race_face_features.mjs lipOnEdge: the human man's ring sits just over his lower lip's
    // edge and the human woman's bar hangs from under hers; a race's lip piercing keeps that
    // side of its own stated edge (RACE_FACE_HINTS `lipY`), a few millimetres off it however
    // thick its lip (where the mouth line alone left it high on the lip, in its crease)
    const lipY = RACE_FACE_HINTS[type]?.lipY;
    if (lipY === undefined) throw new Error(`${type} states no lower lip edge`);
    const human = middleOf(doc(wocHeadPiercingUrl(type)), wocHeadPiercingNode(type, 'lip'));
    const humanOff = human.y - HUMAN_LIP_EDGE_Y[wocHeadSourceType(type)];
    const raceOff =
      WOC_RACE_FACE_FITS[type].piercings.lip[1] - (lipY - (RACE_FACE_DROP[type] ?? 0));
    expect(Math.sign(raceOff), type).toBe(Math.sign(humanOff));
    expect(Math.abs(raceOff), type).toBeLessThan(0.004);
  });

  it('tucks its neck by the rule the human heads share, read off its own vertices', () => {
    // (race_face_features.mjs raceNeckOf / raceNeckTuckMove: the human heads' tuck is held to
    // them in tests/woc_head_neck_tuck.test.ts, and they are held to every shipped face here)
    const piece = node(doc(wocHeadCoreUrl(type)), wocHeadBaseNode(type));
    const toBone = new THREE.Matrix4().fromArray(piece.getMatrix());
    const toMetres = new THREE.Matrix3().setFromMatrix4(toBone);
    const tucked = (mesh().getExtras().targetNames as string[]).indexOf(WOC_RACE_NECK_TUCKED_MORPH);
    const places: number[][] = [];
    const moves: number[][] = [];
    const e = [0, 0, 0];
    const v = new THREE.Vector3();
    for (const prim of mesh().listPrimitives()) {
      const own = prim.getAttribute('POSITION');
      const shape = prim.listTargets()[tucked]?.getAttribute('POSITION');
      if (!own || !shape) throw new Error(`${type}: a surface with no tucked neck`);
      for (let i = 0; i < own.getCount(); i++) {
        own.getElement(i, e);
        places.push(v.fromArray(e).applyMatrix4(toBone).toArray());
        shape.getElement(i, e);
        moves.push(v.fromArray(e).applyMatrix3(toMetres).toArray());
      }
    }
    const neck = raceNeckOf(places);
    // the rule's move with the middle across at 0: its z part needs no middle, its x part names
    // the one the face was built with
    const mids: number[] = [];
    let ruled = 0;
    for (let i = 0; i < places.length; i++) {
      const [x, , z] = places[i];
      const m = moves[i];
      const rule = raceNeckTuckMove(places[i], neck, 0);
      if (!rule) {
        // nothing the rule leaves moves (to the pack's rounding)
        expect(Math.hypot(m[0], m[1], m[2]), `${type} ${i}`).toBeLessThan(2e-4);
        continue;
      }
      ruled++;
      expect(Math.abs(m[1]), `${type} ${i}`).toBeLessThan(2e-4);
      expect(Math.abs(m[2] - rule[2]), `${type} ${i}`).toBeLessThan(2e-4);
      const k = -rule[2] / ((z - neck.z) * RACE_NECK_TUCK.tuck);
      if (Math.abs(z - neck.z) > 0.005 && k > 0.5) mids.push(x + m[0] / (RACE_NECK_TUCK.tuck * k));
    }
    expect(ruled, type).toBeGreaterThan(100);
    mids.sort((a, b) => a - b);
    const at = (f: number) => mids[Math.floor(f * (mids.length - 1))];
    expect(mids.length, type).toBeGreaterThan(20);
    expect(at(0.9) - at(0.1), type).toBeLessThan(0.001);
  });

  it('folds only its ears and tucks only its neck, both inward, never the face', () => {
    const piece = node(doc(wocHeadCoreUrl(type)), wocHeadBaseNode(type));
    // the piece's own transform (the pack's dequantization) takes it into its head bone's
    // space (y up, z forward), in metres
    const toBone = new THREE.Matrix4().fromArray(piece.getMatrix());
    const toMetres = new THREE.Matrix3().setFromMatrix4(toBone);
    const names = mesh().getExtras().targetNames as string[];
    const of = (pattern: RegExp) => names.flatMap((name, i) => (pattern.test(name) ? [i] : []));
    const folded = names.indexOf(WOC_RACE_EARS_FOLDED_MORPH);
    const tucked = names.indexOf(WOC_RACE_NECK_TUCKED_MORPH);
    const ears = of(/^WR_Ears_(?!folded$)/);
    const nose = of(/^WR_Nose_/);
    // the face seen in a hood's opening: what a nose, mouth, eye or brow shape, or an eye or
    // brow slider, moves
    const face = of(/^(WR_(Nose|Mouth|Eyes|Brows)_|FS_(Eyes|Brows)_)/);
    expect(ears.length * nose.length * face.length, type).toBeGreaterThan(0);
    // every vertex of every surface: its place, and any shape's move of it, in the bone's space
    interface Vert {
      readonly at: THREE.Vector3;
      move(target: number): THREE.Vector3;
    }
    const p = [0, 0, 0];
    const verts: Vert[] = mesh()
      .listPrimitives()
      .flatMap((prim) => {
        const own = prim.getAttribute('POSITION');
        if (!own) throw new Error(`${type}: a surface has no positions`);
        const targets = prim.listTargets();
        return Array.from({ length: own.getCount() }, (_, i): Vert => {
          own.getElement(i, p);
          return {
            at: new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(toBone),
            move: (target) => {
              const d = [0, 0, 0];
              targets[target].getAttribute('POSITION')?.getElement(i, d);
              return new THREE.Vector3(d[0], d[1], d[2]).applyMatrix3(toMetres);
            },
          };
        });
      });
    const moved = (v: Vert, targets: readonly number[]) =>
      targets.some((target) => v.move(target).length() > 1e-4);
    // the midline runs where the nose shapes move
    const noses = verts.filter((v) => moved(v, nose));
    const mid = noses.reduce((sum, v) => sum + v.at.x, 0) / noses.length;
    // EARS: each ear's outermost place (of what its ear shapes move, the farthest from the
    // midline on its side) folds in toward the head by half a centimetre or more
    for (const side of [1, -1]) {
      const ear = verts.filter((v) => moved(v, ears) && side * (v.at.x - mid) > 0);
      expect(ear.length, `${type} side ${side}`).toBeGreaterThan(0);
      const out = (v: Vert) => side * (v.at.x - mid);
      const tip = ear.reduce((a, b) => (out(b) > out(a) ? b : a));
      const after = side * (tip.at.x + tip.move(folded).x - mid);
      expect(out(tip) - after, `${type} side ${side}`).toBeGreaterThan(0.005);
    }
    // NECK: the band above the cut, its middle and half its depth off the ring as the build
    // reads them
    const lowest = Math.min(...verts.map((v) => v.at.y));
    const ring = verts.filter((v) => v.at.y > lowest + 0.01 && v.at.y < lowest + 0.035);
    const zs = ring.map((v) => v.at.z);
    const zMid = (Math.min(...zs) + Math.max(...zs)) / 2;
    const depth = (Math.max(...zs) - Math.min(...zs)) / 2;
    const band = verts.filter((v) => v.at.y < lowest + 0.03);
    // the back of the neck draws forward, toward its middle, by 3 mm or more
    const back = band.reduce((a, b) => (b.at.z < a.at.z ? b : a));
    expect(back.move(tucked).z, type).toBeGreaterThan(0.003);
    let throat = 0;
    let shared = 0;
    let most = 0;
    for (const v of verts) {
      const fold = v.move(folded).length();
      const tuck = v.move(tucked).length();
      most = Math.max(most, fold, tuck);
      if ((fold > 0 || tuck > 0) && moved(v, face)) shared++;
      // the throat stays (nothing well ahead of the neck's middle), and the fold leaves the
      // neck to the collar
      if (v.at.y < lowest + 0.03 && v.at.z - zMid > 0.6 * depth) throat = Math.max(throat, tuck);
      if (v.at.y < lowest + 0.03) expect(fold, type).toBe(0);
    }
    expect(throat, type).toBeLessThan(1e-4);
    expect(shared, type).toBe(0);
    // never by a head's width (a goblin woman's long ear folds in by about twelve centimetres)
    expect(most, type).toBeLessThan(0.2);
  });
});

describe('what a crowd of every race keeps resident', () => {
  // A mixed crowd can hold all eight bodies at once, each with a map of its own, and nothing
  // releases a character file within a session. Two things bound that on the devices where it
  // matters: every race file sits under the model root the iPhone profile caps at 512
  // (assets/ktx2_mip_cap.ts), and every race map ships its whole mip chain, so the cap has
  // levels to drop.
  const urls = BODIES.map(({ race, fit }) => bodyUrl(race, fit));

  it('is capped at 512 a side on the iPhone profile, every body', () => {
    const phone = { iosMemoryProfile: true, iosPhone: true };
    for (const url of urls) {
      expect(ktx2MipCapFor(url, phone), url).toBe(512);
      // no cap anywhere else: a tablet and a desktop draw the whole map
      expect(ktx2MipCapFor(url, { iosMemoryProfile: true, iosPhone: false }), url).toBeNull();
      expect(ktx2MipCapFor(url, { iosMemoryProfile: false, iosPhone: false }), url).toBeNull();
    }
  });

  it('ships one map a file with its whole mip chain, and stays under a stated worst case', () => {
    let texels = 0;
    for (const url of urls) {
      const textures = wocGlbTextures(readWocGlb(url));
      expect(textures, url).toHaveLength(1);
      const { ktx } = textures[0];
      expect([ktx.width, ktx.height], url).toEqual([1024, 1024]);
      // a whole chain: 1024 down to 1
      expect(ktx.levels, url).toBe(11);
      texels += ktx.width * ktx.height;
    }
    // every race body resident at once, at one byte a texel with its mips (BC7 or ASTC 4x4):
    // eight maps of 1024 x 1024, a little over 11 MB; a quarter of that under the cap
    const withMips = (bytes: number): number => Math.ceil((bytes * 4) / 3);
    expect(texels).toBe(8 * 1024 * 1024);
    expect(withMips(texels)).toBeLessThan(11.5 * 1024 * 1024);
    expect(withMips(8 * 512 * 512)).toBeLessThan(3 * 1024 * 1024);
    // ...and each resident body keeps its skin mask beside its map (woc_skin_mask_core.ts):
    // built, not shipped, so no cap trims it: one byte a texel with no mips, on the GPU and
    // again in memory (a lost context uploads it from there). All eight are about 4 MB
    const masks = BODIES.length * WOC_SKIN_MASK_SIZE * WOC_SKIN_MASK_SIZE;
    expect(masks).toBe(8 * 512 * 512);
    expect(2 * masks).toBeLessThan(4.5 * 1024 * 1024);
  });
});

describe.each(BODIES)("the $race $fit's own body", ({ race, fit }) => {
  const own = () => doc(bodyUrl(race, fit));
  const base = () => doc(`${WOC_SPLIT_DIR}/base_${fit}.glb`);

  it("keeps the fit's rig: the same nodes, parents and rest pose as the shipped base", () => {
    const mine = rig(own());
    const theirs = rig(base());
    expect(mine.map((n) => `${n.name} < ${n.parent}`)).toEqual(
      theirs.map((n) => `${n.name} < ${n.parent}`),
    );
    for (let i = 0; i < theirs.length; i++) {
      // (a rest pose survives the pack to a few millionths of a unit, never exactly)
      expect(worst(mine[i].rest, theirs[i].rest), mine[i].name).toBeLessThan(1e-5);
    }
    // the body carries no clip of its own: it plays the fit's library on the fit's rig
    expect(own().getRoot().listAnimations()).toHaveLength(0);
  });

  it('skins to the same joints in the same order, bound by one transform', () => {
    const mine = node(own(), BODY_NODE).getSkin();
    const theirs = node(base(), BODY_NODE).getSkin();
    if (!mine || !theirs) throw new Error('a body has no skin');
    expect(own().getRoot().listSkins()).toHaveLength(1);
    const names = mine.listJoints().map((j) => j.getName());
    expect(names).toEqual(theirs.listJoints().map((j) => j.getName()));
    expect(names).toHaveLength(34);
    const written = mine.getInverseBindMatrices()?.getArray();
    const shipped = theirs.getInverseBindMatrices()?.getArray();
    if (!written || !shipped) throw new Error('a skin has no inverse binds');
    expect(written.length).toBe(shipped.length);
    const first = rebindOf(shipped, written, 0);
    for (let k = 1; k < names.length; k++) {
      expect(worst(rebindOf(shipped, written, k), first), names[k]).toBeLessThan(1e-4);
    }
  });

  it('ships as skin and clothes over one texture', () => {
    const meshes = own().getRoot().listMeshes();
    expect(meshes).toHaveLength(1);
    const prims = meshes[0].listPrimitives();
    expect(prims.map((p) => p.getMaterial()?.getName())).toEqual(['skin_body', 'plain_body']);
    expect(WOC_RACE_BODY_SKIN_MATERIAL).toBe('skin_body');
    const textures = own().getRoot().listTextures();
    expect(textures.map((t) => t.getMimeType())).toEqual(['image/ktx2']);
    for (const prim of prims) {
      expect(prim.getMaterial()?.getBaseColorTexture()).toBe(textures[0]);
      // exactly what a skinned, lit, textured surface needs: no tangents, no vertex colour
      expect(prim.listSemantics().sort()).toEqual([
        'JOINTS_0',
        'NORMAL',
        'POSITION',
        'TEXCOORD_0',
        'WEIGHTS_0',
      ]);
    }
  });

  it('is the shared body reshaped: its base shape puts every vertex back on the shared body', () => {
    // guards: the armor a race wears is moved by this very reshape (woc_race_armor_fit.ts:
    // each armor vertex takes the moves of the body vertices it lies on, read off this
    // shape), so a body whose `base` shape missed the shared body would fit its armor to a
    // body that is not there: gaps where the body shows through, or armor sunk into it
    const shared = restPlaces(base());
    const mine = restPlaces(own());
    const onShared = signedDistanceTo(shared.own, shared.triangles);
    let off = 0;
    let farthest = 0;
    let reshaped = 0;
    for (let i = 0; i < mine.own.length; i++) {
      const there = plus(mine.own[i], mine.moves.base[i]);
      const d = Math.abs(onShared(there));
      farthest = Math.max(farthest, d);
      if (d > 0.0015) off++;
      if (length(mine.moves.base[i]) > 0.004) reshaped++;
    }
    // every vertex lands on the shared body to the files' quantization and the shapes' grid
    // of a millimetre (measured within 0.0011 on all eight)
    expect(off).toBe(0);
    expect(farthest).toBeLessThan(0.0015);
    // the shared body's very mesh: as many triangles a surface for surface
    expect(mine.triangles.length).toBe(shared.triangles.length);
    // ...and a race really is another build (the human's own, nearest the shared body, moves
    // the fewest of its vertices more than 4 mm)
    expect(reshaped / mine.own.length).toBeGreaterThan(race === 'human' ? 0.1 : 0.4);
  });

  it('tucks under armor as the shared body does: a few millimetres in from its place on it', () => {
    // guards: the body sinks under armor by the shared body's own tuck (the same move per
    // vertex for every race: the shared body under every set), with the neck left as drawn,
    // a neck's further tuck under a collar, and a robe's further depth under a robe
    // (woc_race_conform_core.ts). Read at each vertex's place on the shared body, the tucks
    // must take it inside that body and never far
    const shared = restPlaces(base());
    const mine = restPlaces(own());
    const onShared = signedDistanceTo(shared.own, shared.triangles);
    let tucked = 0;
    let outside = 0;
    let furthest = 0;
    let deep = 0;
    let neck = 0;
    let neckStill = 0;
    let neckTucked = 0;
    let neckFar = 0;
    for (let i = 0; i < mine.own.length; i++) {
      const at = plus(mine.own[i], mine.moves.base[i]);
      const plain = mine.moves.conform[i];
      const collar = mine.moves.conform_neck[i];
      const round = Math.hypot(at[0] - mine.neck[0], at[2] - mine.neck[2]);
      // the neck shape moves the neck alone
      if (length(collar) > 0.0015 && (at[1] < 0.84 || round > 0.2)) neckFar++;
      // the neck proper: close round the spine from the neck joint up
      if (at[1] > 0.95 && round < 0.065) {
        neck++;
        if (length(plain) < 0.002) neckStill++;
        if (onShared(plus(at, plain, collar)) < 0.0015) neckTucked++;
        continue;
      }
      if (length(plain) < 0.0015) continue;
      tucked++;
      const d = onShared(plus(at, plain));
      if (d > 0.0015) outside++;
      furthest = Math.max(furthest, d);
      if (d < -0.012) deep++;
    }
    // nearly the whole body tucks (the neck is the next count's), and a few thin places are
    // left a hair outside, where the nearest face is the far side's: the shared body's own
    // tuck leaves them so (measured 1.4% to 2.3% of the tucked vertices, the shapes' grid of a
    // millimetre included, never by more than 6 mm)
    expect(tucked / mine.own.length).toBeGreaterThan(0.8);
    expect(outside / tucked).toBeLessThan(0.03);
    expect(furthest).toBeLessThan(0.008);
    expect(deep / tucked).toBeLessThan(0.01);
    // the neck as drawn in the plain tuck, and tucked too under a collar
    expect(neck).toBeGreaterThan(4);
    expect(neckStill / neck).toBeGreaterThan(0.8);
    expect(neckTucked / neck).toBeGreaterThan(0.9);
    expect(neckFar).toBe(0);
  });

  it('goes about a centimetre deeper under a robe, on the torso alone and never outward', () => {
    // guards: a robe lies ON the shared body and is skinned apart from the body under it, so
    // a body tucked the plain margin showed through the cloth in patches as the idle pose
    // moved. The robe shape is the further depth a robe asks; it stays on the torso (an arm
    // or a leg would thin to a stick, and a robe's armholes, hem and neckline keep the plain
    // shapes) and only ever goes IN
    const shared = restPlaces(base());
    const mine = restPlaces(own());
    const onShared = signedDistanceTo(shared.own, shared.triangles);
    let moved = 0;
    let deep = 0;
    let farthest = 0;
    let outward = 0;
    let worstOut = 0;
    let offTorso = 0;
    for (let i = 0; i < mine.own.length; i++) {
      const robe = mine.moves.conform_robe[i];
      const went = length(robe);
      if (went < 0.0015) continue;
      moved++;
      if (went >= 0.008) deep++;
      farthest = Math.max(farthest, went);
      const at = plus(mine.own[i], mine.moves.base[i]);
      if (at[1] < 0.6 || Math.abs(at[0]) > 0.28) offTorso++;
      const from = plus(at, mine.moves.conform[i], mine.moves.conform_neck[i]);
      const to = plus(from, robe);
      // (two shapes' grids of a millimetre between `from` and `to`)
      // ...and only where it would show: a vertex deep in a thin place that goes in from one
      // side comes nearer the other, still well inside (no way out)
      const out = onShared(to) - Math.max(onShared(from), -0.008);
      if (onShared(to) < -0.004) continue;
      // (a move of a step or two of the grid is the grid's: the gnome woman's one seam on top
      // of a shoulder, 2 mm forward, reads 7 mm out where the surface turns over)
      if (went <= 0.0025) continue;
      if (out > 0.0025) outward++;
      worstOut = Math.max(worstOut, out);
    }
    expect(moved).toBeGreaterThan(500);
    expect(deep).toBeGreaterThan(300);
    expect(farthest).toBeLessThan(0.032);
    expect(offTorso).toBe(0);
    expect(outward).toBe(0);
    expect(worstOut).toBeLessThan(0.0025);
  });

  it("keeps its clothes off its skin mask, in coordinates that are the map's own", () => {
    // guards: the runtime draws both surfaces as ONE mesh on one material and keeps the skin
    // tone off the clothes by a mask of the texels the skin faces draw, read straight off
    // these coordinates (woc_race_body.ts prepareWocRaceBodySurfaces). So a coordinate in the
    // file must be the coordinate the map is sampled at, and clothes must not be painted on
    // skin's texels
    const used = own()
      .getRoot()
      .listExtensionsUsed()
      .map((e) => e.extensionName);
    expect(used).not.toContain('KHR_texture_transform');
    const [skin, plain] = own().getRoot().listMeshes()[0].listPrimitives();
    const flat = (prim: typeof skin): number[] => {
      const uv = prim.getAttribute('TEXCOORD_0');
      if (!uv) throw new Error('a body surface has no texture coordinates');
      const out: number[] = [];
      const el = [0, 0];
      for (let i = 0; i < uv.getCount(); i++) {
        uv.getElement(i, el);
        out.push(el[0], el[1]);
      }
      return out;
    };
    const skinUv = flat(skin);
    const clothUv = flat(plain);
    for (const value of [...skinUv, ...clothUv]) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
    const mask = wocSkinMask(skinUv, skin.getIndices()?.getArray() ?? null);
    // a body is mostly clothes: its skin is between a fifteenth and a quarter of the map
    // (the goblin man, in a ragged vest and shorts, the most: about 0.4)
    expect(wocSkinMaskCoverage(mask)).toBeGreaterThan(0.05);
    expect(wocSkinMaskCoverage(mask)).toBeLessThan(0.45);
    const index = plain.getIndices()?.getArray();
    if (!index) throw new Error('a body surface has no index');
    const texel = (c: number): number =>
      Math.min(WOC_SKIN_MASK_SIZE - 1, Math.max(0, Math.floor(c * WOC_SKIN_MASK_SIZE)));
    let inside = 0;
    for (let t = 0; t + 2 < index.length; t += 3) {
      const [a, b, c] = [index[t] * 2, index[t + 1] * 2, index[t + 2] * 2];
      const u = (clothUv[a] + clothUv[b] + clothUv[c]) / 3;
      const v = (clothUv[a + 1] + clothUv[b + 1] + clothUv[c + 1]) / 3;
      if (mask[texel(v) * WOC_SKIN_MASK_SIZE + texel(u)] !== 0) inside++;
    }
    // what lies inside is the row of clothes faces along a seam with skin, within the mask's
    // margin (measured 0.4% of the clothes faces for the human man to 5.2% for the orc
    // woman); clothes painted over skin's texels would read many times that
    expect(inside / (index.length / 3)).toBeLessThan(0.08);
  });

  it('weights every vertex to joints of its skin, summing to one', () => {
    const joints = node(own(), BODY_NODE).getSkin()?.listJoints().length ?? 0;
    const j = [0, 0, 0, 0];
    const w = [0, 0, 0, 0];
    for (const prim of own().getRoot().listMeshes()[0].listPrimitives()) {
      const jointsOf = prim.getAttribute('JOINTS_0');
      const weightsOf = prim.getAttribute('WEIGHTS_0');
      if (!jointsOf || !weightsOf) throw new Error('a body surface is not skinned');
      let offJoint = 0;
      let offSum = 0;
      for (let i = 0; i < jointsOf.getCount(); i++) {
        jointsOf.getElement(i, j);
        weightsOf.getElement(i, w);
        if (j.some((index, k) => w[k] > 0 && index >= joints)) offJoint++;
        if (Math.abs(w[0] + w[1] + w[2] + w[3] - 1) > 0.01) offSum++;
      }
      expect(offJoint).toBe(0);
      expect(offSum).toBe(0);
    }
  });

  it('names the joints the runtime reads its neck off', () => {
    // guards: the collar test reads the neck's frame off four joints by NAME
    // (woc_race_conform.ts WOC_CONFORM_NECK_JOINTS, as three names them: a glTF name loses
    // its dot in the loader). A rig that named them otherwise would read no collar on any
    // set, and every robe's collar would be come through again with no test failing.
    const joints = new Set(
      node(own(), BODY_NODE)
        .getSkin()
        ?.listJoints()
        .map((joint) => THREE.PropertyBinding.sanitizeNodeName(joint.getName())),
    );
    for (const name of WOC_CONFORM_NECK_JOINTS) expect(joints.has(name), name).toBe(true);
    expect([...WOC_CONFORM_NECK_JOINTS]).toEqual(['chest', 'neck', 'upperarml', 'upperarmr']);
  });

  it('carries its four shapes as the morph targets the runtime looks for', () => {
    const mesh = own().getRoot().listMeshes()[0];
    expect(WOC_CONFORM_TARGET).toBe('conform');
    expect(WOC_CONFORM_NECK_TARGET).toBe('conform_neck');
    expect(WOC_CONFORM_ROBE_TARGET).toBe('conform_robe');
    expect(WOC_RACE_BASE_TARGET).toBe('base');
    // three names a mesh's morph targets from the mesh's own list
    expect(mesh.getExtras().targetNames).toEqual([...SHAPES]);
    for (const prim of mesh.listPrimitives()) {
      const targets = prim.listTargets();
      expect(targets.map((t) => t.getName())).toEqual([...SHAPES]);
      const position = prim.getAttribute('POSITION');
      if (!position) throw new Error('a body surface has no positions');
      for (const target of targets) {
        // a place to move to and nothing else: the body keeps its own shading
        expect(target.listSemantics()).toEqual(['POSITION']);
        expect(target.getAttribute('POSITION')?.getCount()).toBe(position.getCount());
      }
    }
  });
});
