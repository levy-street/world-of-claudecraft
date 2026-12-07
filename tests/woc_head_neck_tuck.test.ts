// @vitest-environment happy-dom
// A human head's neck tucked under a collar (src/render/characters/woc_head_neck_tuck_core.ts and
// its three.js half woc_head_neck_tuck.ts): the race faces' rule (race_face_features.mjs
// raceNeckOf and raceNeckTuckMove) held equal number for number and vertex for vertex, the shape
// it makes, how it lands on a piece's own geometry, and what it does to the two shipped human
// heads (the human woman's nape stood through the back of every hood), read the way the store
// reads them.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { type Document, Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  RACE_NECK_TUCK,
  raceNeckOf,
  raceNeckTuckMove,
} from '../scripts/assets/woc_character/race_face_features.mjs';
import { WocLodExtension } from '../scripts/assets/woc_character/woc_lod_extension.mjs';
import {
  WOC_HEAD_NECK_TUCKED_MORPH,
  WOC_HEAD_TYPES,
  WOC_RACE_NECK_TUCKED_MORPH,
  wocHeadCoreUrl,
} from '../src/render/characters/woc_head_catalog';
import {
  wocHeadCollarMorphs,
  wocHeadLookFromAppearance,
} from '../src/render/characters/woc_head_look_core';
import { addWocHeadNeckTuck } from '../src/render/characters/woc_head_neck_tuck';
import {
  WOC_HEAD_NECK_TUCK,
  wocHeadNeckOf,
  wocHeadNeckTuckMoves,
  wocHumanHeadBaseOf,
} from '../src/render/characters/woc_head_neck_tuck_core';
import {
  hangWocHeadPieces,
  resetWocHeadFilesForTest,
  setWocHeadFileForTest,
} from '../src/render/characters/woc_head_packs';
import { wocHeadDrawnMorphs } from '../src/render/characters/woc_head_stream_core';
import { WOC_HEAD_LANDMARKS } from '../src/render/characters/woc_race_head_warp_core';

/** A made-up bust in the head bone's space: a neck (an elliptic tube 9 cm wide and 7 deep, its
 *  middle `mid` across and 1 cm forward) from 5 cm under the bone to 10 cm over it, in rings of
 *  24 every 5 mm. Flat x, y, z. */
function bust(mid: number): Float32Array {
  const out: number[] = [];
  for (let y = -0.05; y <= 0.1 + 1e-9; y += 0.005) {
    for (let a = 0; a < 24; a++) {
      const t = (a / 24) * Math.PI * 2;
      out.push(mid + 0.045 * Math.cos(t), y, 0.01 + 0.035 * Math.sin(t));
    }
  }
  return new Float32Array(out);
}

const triples = (flat: ArrayLike<number>): number[][] => {
  const out: number[][] = [];
  for (let i = 0; i + 2 < flat.length; i += 3) out.push([flat[i], flat[i + 1], flat[i + 2]]);
  return out;
};

describe('the human neck tuck is the race faces rule', () => {
  it('has the race build numbers', () => {
    expect(WOC_HEAD_NECK_TUCK).toEqual(RACE_NECK_TUCK);
  });

  it('reads the same neck and moves every vertex the same as the race build does', () => {
    for (const mid of [0, 0.0115, -0.02]) {
      const places = bust(mid);
      const neck = wocHeadNeckOf(places);
      expect(neck).toEqual(raceNeckOf(triples(places)));
      if (!neck) throw new Error('no neck');
      const moves = wocHeadNeckTuckMoves(places, neck, mid);
      const built = triples(places).map((p) => raceNeckTuckMove(p, neck, mid) ?? [0, 0, 0]);
      expect(Array.from(moves)).toEqual(Array.from(new Float32Array(built.flat())));
      // (and it moves something: a rule that moved nothing would pass the line above too)
      expect(moves.some((d) => Math.abs(d) > 0.005)).toBe(true);
    }
  });
});

describe('wocHeadNeckOf', () => {
  it('reads the cut, and the middle and half depth of the band just above it', () => {
    const neck = wocHeadNeckOf(bust(0));
    expect(neck?.lowest).toBeCloseTo(-0.05, 6);
    expect(neck?.z).toBeCloseTo(0.01, 6);
    expect(neck?.depth).toBeCloseTo(0.035, 6);
  });

  it('reads no neck off a piece with no ring above its lowest vertex', () => {
    // a nose: a handful of vertices, none in the band
    expect(wocHeadNeckOf(new Float32Array([0, 0, 0.1, 0.01, 0.05, 0.1, -0.01, 0.05, 0.1]))).toBe(
      null,
    );
    expect(wocHeadNeckOf(new Float32Array(0))).toBe(null);
  });
});

describe('wocHeadNeckTuckMoves', () => {
  const mid = 0.0115;
  const places = bust(mid);
  const neck = wocHeadNeckOf(places) as NonNullable<ReturnType<typeof wocHeadNeckOf>>;
  const moves = wocHeadNeckTuckMoves(places, neck, mid);
  const at = (x: number, y: number, z: number) => {
    const p = new Float32Array([x, y, z]);
    return Array.from(wocHeadNeckTuckMoves(p, neck, mid));
  };

  it('draws the back of the neck at its cut a third of the way in, never up or down', () => {
    const back = at(mid, neck.lowest, neck.z - 0.035);
    expect(back[0]).toBeCloseTo(0, 9);
    expect(back[1]).toBe(0);
    expect(back[2]).toBeCloseTo(0.035 * WOC_HEAD_NECK_TUCK.tuck, 6);
    // and its side in toward the middle across
    const side = at(mid + 0.045, neck.lowest, neck.z);
    expect(side[0]).toBeCloseTo(-0.045 * WOC_HEAD_NECK_TUCK.tuck, 6);
    expect(side[2]).toBeCloseTo(0, 9);
    for (let i = 1; i < moves.length; i += 3) expect(moves[i]).toBe(0);
  });

  it('leaves the throat, and everything from 8 cm over the cut, where it is', () => {
    expect(at(mid, neck.lowest, neck.z + 0.035)).toEqual([0, 0, 0]);
    expect(at(mid, neck.lowest + WOC_HEAD_NECK_TUCK.none, neck.z - 0.035)).toEqual([0, 0, 0]);
    // (and eases between: halfway up, part of the way)
    const half = at(mid, neck.lowest + 0.055, neck.z - 0.035)[2];
    expect(half).toBeGreaterThan(0);
    expect(half).toBeLessThan(0.035 * WOC_HEAD_NECK_TUCK.tuck);
  });
});

describe('wocHumanHeadBaseOf', () => {
  it('names the two human heads base pieces and nothing else', () => {
    expect(wocHumanHeadBaseOf('WocHead_A_base')).toBe('a');
    expect(wocHumanHeadBaseOf('WocHead_B_base')).toBe('b');
    // a race face ships its own tuck; any other piece has no neck
    for (const name of ['WocHead_OA_base', 'WocHead_B_nose_default', 'WocHead_A_base_1', 'base']) {
      expect(wocHumanHeadBaseOf(name), name).toBe(null);
    }
  });
});

describe('addWocHeadNeckTuck', () => {
  const targetsOf = (mesh: THREE.Mesh) => mesh.geometry.morphAttributes.position ?? [];
  /** A base piece standing at `place` on the head bone (its geometry in its own space, as a
   *  pack's dequantization leaves it), with one face slider already. */
  function piece(name: string, place: THREE.Matrix4, normals = false) {
    const bone = bust(WOC_HEAD_LANDMARKS.b.mid);
    const toLocal = place.clone().invert();
    const local = new Float32Array(bone.length);
    const v = new THREE.Vector3();
    for (let i = 0; i < bone.length; i += 3) {
      v.fromArray(bone, i).applyMatrix4(toLocal).toArray(local, i);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(local, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(local.length), 3));
    const slider = new THREE.BufferAttribute(new Float32Array(local.length).fill(0.001), 3);
    slider.name = 'FS_Eyes_Size';
    geometry.morphAttributes.position = [slider];
    if (normals) geometry.morphAttributes.normal = [slider.clone()];
    geometry.morphTargetsRelative = true;
    const mesh = new THREE.Mesh(geometry);
    mesh.name = name;
    mesh.updateMorphTargets();
    place.decompose(mesh.position, mesh.quaternion, mesh.scale);
    return { mesh, bone };
  }
  const place = new THREE.Matrix4().compose(
    new THREE.Vector3(0.011, -0.43, 0.07),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.087),
    new THREE.Vector3(0.61, 0.61, 0.61),
  );

  it('adds the tuck as a face shape of its own, at rest, its moves the rule in the bone', () => {
    const { mesh, bone } = piece('WocHead_B_base', place);
    addWocHeadNeckTuck(mesh);
    const targets = targetsOf(mesh);
    expect(targets.map((t) => t.name)).toEqual(['FS_Eyes_Size', WOC_HEAD_NECK_TUCKED_MORPH]);
    expect(mesh.morphTargetDictionary).toEqual({
      FS_Eyes_Size: 0,
      [WOC_HEAD_NECK_TUCKED_MORPH]: 1,
    });
    expect(mesh.morphTargetInfluences).toEqual([0, 0]);
    // the target's moves, carried into the bone, are the rule's moves there
    const neck = wocHeadNeckOf(bone);
    if (!neck) throw new Error('no neck');
    const want = wocHeadNeckTuckMoves(bone, neck, WOC_HEAD_LANDMARKS.b.mid);
    const linear = new THREE.Matrix3().setFromMatrix4(place);
    const got = new THREE.Vector3();
    let most = 0;
    for (let i = 0; i < want.length; i += 3) {
      got.fromBufferAttribute(targets[1] as THREE.BufferAttribute, i / 3).applyMatrix3(linear);
      expect(got.x, `${i / 3}`).toBeCloseTo(want[i], 6);
      expect(got.y, `${i / 3}`).toBeCloseTo(want[i + 1], 6);
      expect(got.z, `${i / 3}`).toBeCloseTo(want[i + 2], 6);
      most = Math.max(most, got.length());
    }
    expect(most).toBeGreaterThan(0.005);
    // a clone carries it, at rest
    const clone = mesh.clone();
    expect(clone.morphTargetDictionary?.[WOC_HEAD_NECK_TUCKED_MORPH]).toBe(1);
    expect(clone.morphTargetInfluences).toEqual([0, 0]);
  });

  it('reads the same place for a piece still on its bone, wherever the bone stands', () => {
    const { mesh: loose } = piece('WocHead_B_base', place);
    const { mesh: hung } = piece('WocHead_B_base', place);
    const head = new THREE.Bone();
    head.position.set(0.3, 1.6, -0.2);
    head.rotation.set(0.4, 1.1, -0.2);
    head.add(hung);
    addWocHeadNeckTuck(loose);
    addWocHeadNeckTuck(hung);
    const a = targetsOf(loose)[1].array as Float32Array;
    const b = targetsOf(hung)[1].array as Float32Array;
    for (let i = 0; i < a.length; i++) expect(b[i], `${i}`).toBeCloseTo(a[i], 6);
  });

  it('adds it once per geometry, brings a later clone of an older mesh up to it', () => {
    const { mesh } = piece('WocHead_B_base', place);
    const older = mesh.clone();
    addWocHeadNeckTuck(mesh);
    addWocHeadNeckTuck(mesh);
    expect(mesh.geometry.morphAttributes.position).toHaveLength(2);
    expect(mesh.morphTargetInfluences).toEqual([0, 0]);
    // a mesh over the same geometry cloned before: only its dictionary is brought up
    addWocHeadNeckTuck(older);
    expect(older.geometry.morphAttributes.position).toHaveLength(2);
    expect(older.morphTargetDictionary?.[WOC_HEAD_NECK_TUCKED_MORPH]).toBe(1);
    expect(older.morphTargetInfluences).toEqual([0, 0]);
  });

  it('keeps normal targets in step with the position targets', () => {
    const { mesh } = piece('WocHead_B_base', place, true);
    addWocHeadNeckTuck(mesh);
    const normal = mesh.geometry.morphAttributes.normal ?? [];
    expect(normal).toHaveLength(targetsOf(mesh).length);
    expect(normal[1]?.name).toBe(WOC_HEAD_NECK_TUCKED_MORPH);
    expect(Array.from(normal[1].array as Float32Array).every((d) => d === 0)).toBe(true);
  });

  it('leaves a race face, any other piece and a base with no neck untouched', () => {
    for (const name of ['WocHead_OA_base', 'WocHead_B_nose_default']) {
      const { mesh } = piece(name, place);
      addWocHeadNeckTuck(mesh);
      expect(mesh.geometry.morphAttributes.position, name).toHaveLength(1);
      expect(Object.keys(mesh.morphTargetDictionary ?? {}), name).toEqual(['FS_Eyes_Size']);
    }
    // a base with no ring of neck, and no morphs at all: no empty morph list either (three
    // keys a program on the list being there)
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    const bare = new THREE.Mesh(geometry);
    bare.name = 'WocHead_A_base';
    addWocHeadNeckTuck(bare);
    expect(geometry.morphAttributes.position).toBeUndefined();
    expect(bare.morphTargetDictionary).toBeUndefined();
  });
});

describe('what drives it', () => {
  it('tucks every neck under a hood, under a bare collar only the faces that stand through', () => {
    // the faces whose necks stand as sculpted under a collar worn with the hair out: the two
    // human heads, and the orc and gnome women (tucked there, their necks bared the body's
    // painted shirt collar under the hair); the goblin woman's stands through a robe's collar
    const bareStands = ['a', 'b', 'ob', 'nb'];
    for (const type of Object.keys(WOC_HEAD_TYPES) as (keyof typeof WOC_HEAD_TYPES)[]) {
      const race = Boolean(WOC_HEAD_TYPES[type].face);
      const name = race ? WOC_RACE_NECK_TUCKED_MORPH : WOC_HEAD_NECK_TUCKED_MORPH;
      expect(wocHeadCollarMorphs(type, false, false), type).toEqual({ [name]: 0 });
      // a helm with no collar (no neck guard) leaves every neck as it is
      expect(wocHeadCollarMorphs(type, false, true), type).toEqual({ [name]: 0 });
      // a robe's collar with the hair out
      expect(wocHeadCollarMorphs(type, true, false), type).toEqual({
        [name]: bareStands.includes(type) ? 0 : 1,
      });
      // a hood (a collar and the hair hidden): every neck tucks
      expect(wocHeadCollarMorphs(type, true, true), type).toEqual({ [name]: 1 });
    }
    const human = wocHeadLookFromAppearance({ gender: 'female', race: 'human' }, 'b');
    expect(human.morphs[WOC_HEAD_NECK_TUCKED_MORPH]).toBe(0);
    const drawn = (helm: boolean, collar: boolean) =>
      wocHeadDrawnMorphs(human, human.look, helm, collar)[WOC_HEAD_NECK_TUCKED_MORPH];
    expect([drawn(true, true), drawn(false, true), drawn(true, false)]).toEqual([1, 0, 0]);
  });
});

describe('the shipped human heads', () => {
  const docs = new Map<'a' | 'b', Document>();
  beforeAll(async () => {
    await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
    const io = new NodeIO()
      .setLogger(new Logger(Logger.Verbosity.ERROR))
      .registerExtensions([...ALL_EXTENSIONS, WocLodExtension])
      .registerDependencies({
        'meshopt.decoder': MeshoptDecoder,
        'meshopt.encoder': MeshoptEncoder,
      });
    const PUBLIC = path.resolve(__dirname, '..', 'public');
    for (const letter of ['a', 'b'] as const) {
      docs.set(letter, await io.read(path.join(PUBLIC, wocHeadCoreUrl(letter))));
    }
  }, 60_000);

  /** A human head's base piece's vertices in its head bone's space, flat. */
  function basePlaces(letter: 'a' | 'b'): Float32Array {
    const doc = docs.get(letter);
    if (!doc) throw new Error(`${letter} was not read`);
    const nodes = doc.getRoot().listNodes();
    const head = nodes.find((n) => n.getName() === 'head');
    const base = nodes.find((n) => wocHumanHeadBaseOf(n.getName()) === letter);
    if (!head || !base) throw new Error(`${letter}: no head bone or base piece`);
    const toBone = new THREE.Matrix4()
      .fromArray(head.getWorldMatrix())
      .invert()
      .multiply(new THREE.Matrix4().fromArray(base.getWorldMatrix()));
    const position = base.getMesh()?.listPrimitives()[0]?.getAttribute('POSITION');
    if (!position) throw new Error(`${letter}: no positions`);
    const out = new Float32Array(position.getCount() * 3);
    const e = [0, 0, 0];
    const v = new THREE.Vector3();
    for (let i = 0; i < position.getCount(); i++) {
      position.getElement(i, e);
      v.fromArray(e)
        .applyMatrix4(toBone)
        .toArray(out, i * 3);
    }
    return out;
  }

  it.each(['a', 'b'] as const)('%s: its neck is read where its face says, and tucks', (letter) => {
    const places = basePlaces(letter);
    const neck = wocHeadNeckOf(places);
    if (!neck) throw new Error(`${letter}: no neck`);
    // the cut is the stated neck line, and the ring's middle across is the stated face middle
    // the tuck draws in toward (to a few millimetres: the woman's head stands 1.15 cm aside)
    expect(neck.lowest).toBeCloseTo(WOC_HEAD_LANDMARKS[letter].neckY, 2);
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < places.length; i += 3) {
      const y = places[i + 1];
      if (y <= neck.lowest + RACE_NECK_TUCK.ringLow || y >= neck.lowest + RACE_NECK_TUCK.ringHigh)
        continue;
      lo = Math.min(lo, places[i]);
      hi = Math.max(hi, places[i]);
    }
    expect(Math.abs((lo + hi) / 2 - WOC_HEAD_LANDMARKS[letter].mid)).toBeLessThan(0.002);
    // it moves the back of the neck in by at least half a centimetre, nothing of the face (no
    // vertex ahead of the neck's middle by half its depth, none 8 cm over the cut)
    const moves = wocHeadNeckTuckMoves(places, neck, WOC_HEAD_LANDMARKS[letter].mid);
    let most = 0;
    for (let i = 0; i < places.length; i += 3) {
      const m = Math.hypot(moves[i], moves[i + 1], moves[i + 2]);
      most = Math.max(most, m);
      if (m === 0) continue;
      expect(places[i + 1], `${i / 3}`).toBeLessThan(neck.lowest + RACE_NECK_TUCK.none);
      expect(places[i + 2] - neck.z, `${i / 3}`).toBeLessThan(RACE_NECK_TUCK.front * neck.depth);
    }
    expect(most).toBeGreaterThan(0.005);
  });
});

describe('the head store makes it onto the shipped human heads', () => {
  const parsed = new Map<'a' | 'b', THREE.Group>();
  beforeAll(async () => {
    await MeshoptDecoder.ready;
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    // (a texture's texels are no part of this: every map stands in as one texel)
    loader.setKTX2Loader({
      load(_url: string, onLoad: (texture: THREE.Texture) => void) {
        onLoad(new THREE.DataTexture(new Uint8Array([200, 200, 200, 255]), 1, 1));
      },
    } as never);
    for (const letter of ['a', 'b'] as const) {
      const bytes = readFileSync(path.resolve(__dirname, '..', 'public', wocHeadCoreUrl(letter)));
      const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      parsed.set(letter, (await loader.parseAsync(buffer as ArrayBuffer, '')).scene);
    }
  }, 60_000);
  afterAll(() => resetWocHeadFilesForTest());

  /** A body the store can hang a head on: a skinned mesh over the rig's head bone. */
  function rigged(): THREE.Object3D {
    const root = new THREE.Group();
    const hips = new THREE.Bone();
    hips.name = 'hips';
    const head = new THREE.Bone();
    head.name = 'head';
    hips.add(head);
    root.add(hips);
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const n = geometry.getAttribute('position').count;
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4));
    geometry.setAttribute(
      'skinWeight',
      new THREE.Float32BufferAttribute(new Float32Array(n * 4).fill(0.25), 4),
    );
    const body = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial());
    body.name = 'Character_Body';
    root.add(body);
    root.updateMatrixWorld(true);
    body.bind(new THREE.Skeleton([hips, head]));
    return root;
  }

  it.each([
    ['a', 9],
    ['b', 6],
  ] as const)(
    '%s: its drawn base piece carries the tuck after its %i shipped shapes',
    (letter, shipped) => {
      const scene = parsed.get(letter);
      if (!scene) throw new Error(`${letter} was not parsed`);
      const url = wocHeadCoreUrl(letter);
      setWocHeadFileForTest(url, {
        scene,
        scenes: [scene],
        animations: [],
        cameras: [],
        asset: {},
        userData: {},
      });
      const name = `WocHead_${letter.toUpperCase()}_base`;
      const hang = hangWocHeadPieces(rigged(), letter, url, [name]);
      const mesh = hang?.meshes.find((m) => m.name === name);
      if (!mesh) throw new Error(`${letter}: the base piece did not hang`);
      // the GLTFLoader's own mesh, read by the store's name test, gets the shape last, at rest
      expect(mesh.morphTargetDictionary?.[WOC_HEAD_NECK_TUCKED_MORPH]).toBe(shipped);
      expect(mesh.morphTargetInfluences).toHaveLength(shipped + 1);
      expect(mesh.morphTargetInfluences?.[shipped]).toBe(0);
      const targets = mesh.geometry.morphAttributes.position ?? [];
      expect(targets).toHaveLength(shipped + 1);
      expect(targets[shipped].name).toBe(WOC_HEAD_NECK_TUCKED_MORPH);
      // driven whole, every vertex moves in the head bone's space exactly as the rule says,
      // read off the pack's quantized places through the piece's own matrix
      mesh.updateMatrix();
      const place = mesh.geometry.getAttribute('position');
      const places = new Float32Array(place.count * 3);
      const v = new THREE.Vector3();
      for (let i = 0; i < place.count; i++) {
        v.fromBufferAttribute(place, i)
          .applyMatrix4(mesh.matrix)
          .toArray(places, i * 3);
      }
      const neck = wocHeadNeckOf(places);
      if (!neck) throw new Error(`${letter}: no neck`);
      const want = wocHeadNeckTuckMoves(places, neck, WOC_HEAD_LANDMARKS[letter].mid);
      const influences = mesh.morphTargetInfluences ?? [];
      influences.fill(0);
      influences[shipped] = 1;
      const at = new THREE.Vector3();
      let most = 0;
      for (let i = 0; i < place.count; i++) {
        mesh.getVertexPosition(i, at);
        at.applyMatrix4(mesh.matrix);
        v.fromBufferAttribute(place, i).applyMatrix4(mesh.matrix);
        at.sub(v);
        expect(at.x, `${letter} ${i}`).toBeCloseTo(want[i * 3], 5);
        expect(at.y, `${letter} ${i}`).toBeCloseTo(want[i * 3 + 1], 5);
        expect(at.z, `${letter} ${i}`).toBeCloseTo(want[i * 3 + 2], 5);
        most = Math.max(most, at.length());
      }
      expect(most).toBeGreaterThan(0.01);
      influences.fill(0);
    },
  );
});
