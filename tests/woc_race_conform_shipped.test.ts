// The shipped armor sets, as the fit under armor reads them (woc_race_conform_core.ts): which
// sets have a collar on the neck, and which are robes. The unit tests beside this one
// (tests/woc_race_conform.test.ts) hold the rules to made-up panels; this holds the rules to
// the files that ship, read off their bytes:
//
//   - the three cloth sets (priest, mage, warlock) are robes on both fits, in the whole set,
//     without their hood, and in the chest alone (a new character's starting robe);
//   - a hood over a jerkin and a helm with a neck guard over plate are a collar and NOT a
//     robe (the hunter, the rogue and the paladin): the deeper shape a robe asks would pinch
//     the skin beside an open jerkin;
//   - nothing else has a collar at all.
//
// A re-exported set that moved a collar, grew a mantle down the back, or lost its robe's
// collar shows here, where a look at one character in the creator would miss it. Both
// geometry tiers are read (the low file a phone and a crowd draw, and the medium one): a
// coarser collar must still read as a collar.
import path from 'node:path';
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { WocLodExtension } from '../scripts/assets/woc_character/woc_lod_extension.mjs';
import { WOC_CONFORM_NECK_JOINTS } from '../src/render/characters/woc_race_conform';
import {
  type ConformNeck,
  conformBack,
  conformCollarSectors,
  conformKitFit,
  conformNeck,
  WOC_CONFORM_BACK,
  WOC_CONFORM_BACK_FAR,
  WOC_CONFORM_COLLAR_ALL,
  WOC_CONFORM_ROBE,
} from '../src/render/characters/woc_race_conform_core';

const ARMOR_DIR = path.join(process.cwd(), 'public/models/chars/players/woc/armor');
const FITS = ['male', 'female'] as const;
/** The armor files that carry geometry (a set's top file is its maps' top level alone). */
const TIERS = ['low', 'medium'] as const;
const CLASSES = [
  'warrior',
  'paladin',
  'hunter',
  'rogue',
  'priest',
  'shaman',
  'mage',
  'warlock',
  'druid',
] as const;
/** The sets whose chest is a robe, and the sets whose head piece alone makes a collar. */
const ROBES = new Set<string>(['priest', 'mage', 'warlock']);
const COLLARED_BY_HEAD = new Set<string>(['paladin', 'hunter', 'rogue']);

interface Part {
  /** The part's name without its set's prefix: Chest_Back, Hood, Shoulder_L. */
  name: string;
  /** Its bits as the runtime reads a part: collar sectors, and the back bit. */
  bits: number;
  /** The same, read one drawn surface at a time and joined. */
  joined: number;
  /** How far behind the spine its vertices stand at chest height, in chest-to-neck units. */
  behind: number[];
}

const sets = new Map<string, Part[]>();

/** Every drawn part of one shipped set, in model space at rest (a skinned part through its
 *  own joints and binds, a rigid one through its node), against the set's own rig. */
async function read(io: NodeIO, fit: string, cls: string, tier: string): Promise<Part[]> {
  const doc = await io.read(path.join(ARMOR_DIR, `${fit}_${cls}_${tier}.glb`));
  const nodes = doc.getRoot().listNodes();
  const joint = (name: string): number[] => {
    // (three names a joint without the dot a glTF name may carry: upperarm.l is upperarml)
    const hit = nodes.find((n) => THREE.PropertyBinding.sanitizeNodeName(n.getName()) === name);
    if (!hit) throw new Error(`${fit} ${cls}: the rig has no ${name}`);
    const m = hit.getWorldMatrix();
    return [m[12], m[13], m[14]];
  };
  const [chest, neckAt, left, right] = WOC_CONFORM_NECK_JOINTS.map(joint);
  const neck: ConformNeck | null = conformNeck(chest, neckAt, left, right);
  if (!neck) throw new Error(`${fit} ${cls}: the rig gives no neck`);
  // the third axis of the neck's frame, for the measure below
  const out: Part[] = [];
  const v = new THREE.Vector3();
  const p = [0, 0, 0];
  const j = [0, 0, 0, 0];
  const w = [0, 0, 0, 0];
  for (const node of nodes) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const skin = node.getSkin();
    const world = new THREE.Matrix4().fromArray(node.getWorldMatrix());
    const binds = skin?.getInverseBindMatrices();
    const mats =
      skin && binds
        ? skin.listJoints().map((each, k) =>
            new THREE.Matrix4()
              .fromArray(each.getWorldMatrix())
              .multiply(new THREE.Matrix4().fromArray(binds.getElement(k, [])))
              .multiply(world),
          )
        : null;
    const positions: number[] = [];
    const index: number[] = [];
    let joined = 0;
    for (const prim of mesh.listPrimitives()) {
      const first = positions.length / 3;
      const pos = prim.getAttribute('POSITION');
      const jointsOf = prim.getAttribute('JOINTS_0');
      const weightsOf = prim.getAttribute('WEIGHTS_0');
      const indices = prim.getIndices();
      if (!pos || !indices) throw new Error(`${fit} ${cls} ${node.getName()}: not a whole surface`);
      const own: number[] = [];
      for (let i = 0; i < pos.getCount(); i++) {
        pos.getElement(i, p);
        if (mats && jointsOf && weightsOf) {
          jointsOf.getElement(i, j);
          weightsOf.getElement(i, w);
          const sum = w[0] + w[1] + w[2] + w[3];
          let x = 0;
          let y = 0;
          let z = 0;
          for (let k = 0; k < 4; k++) {
            if (w[k] === 0) continue;
            v.set(p[0], p[1], p[2]).applyMatrix4(mats[j[k]]);
            x += (v.x * w[k]) / sum;
            y += (v.y * w[k]) / sum;
            z += (v.z * w[k]) / sum;
          }
          own.push(x, y, z);
        } else {
          v.set(p[0], p[1], p[2]).applyMatrix4(world);
          own.push(v.x, v.y, v.z);
        }
      }
      const ownIndex = Array.from({ length: indices.getCount() }, (_, i) => indices.getScalar(i));
      joined |= bitsOf(neck, own, ownIndex);
      positions.push(...own);
      for (const i of ownIndex) index.push(first + i);
    }
    const behind: number[] = [];
    for (let i = 0; i < positions.length; i += 3) {
      const dx = positions[i] - neck.x;
      const dy = positions[i + 1] - neck.y;
      const dz = positions[i + 2] - neck.z;
      const up = (dx * neck.ux + dy * neck.uy + dz * neck.uz) / neck.unit;
      const back = (dx * neck.bx + dy * neck.by + dz * neck.bz) / neck.unit;
      if (up >= -1.25 && up <= -0.75 && back > 0) behind.push(back);
    }
    out.push({
      name: node.getName().replace(/^Armor_(Female_)?[A-Za-z]+_/, ''),
      bits: bitsOf(neck, positions, index),
      joined,
      behind,
    });
  }
  return out;
}

function bitsOf(neck: ConformNeck, positions: number[], index: number[]): number {
  return (
    conformCollarSectors(neck, positions, index) |
    (conformBack(neck, positions, index) ? WOC_CONFORM_BACK : 0)
  );
}

const isHeadPiece = (part: Part): boolean => /^(Helm|Hood)$/.test(part.name);
const partsOf = (fit: string, cls: string, tier: string): Part[] => {
  const parts = sets.get(`${fit}_${cls}_${tier}`);
  if (!parts) throw new Error(`${fit} ${cls} ${tier} was not read`);
  return parts;
};

beforeAll(async () => {
  await MeshoptDecoder.ready;
  const io = new NodeIO()
    .setLogger(new Logger(Logger.Verbosity.SILENT))
    .registerExtensions([...ALL_EXTENSIONS, WocLodExtension])
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  for (const fit of FITS) {
    for (const cls of CLASSES) {
      for (const tier of TIERS) sets.set(`${fit}_${cls}_${tier}`, await read(io, fit, cls, tier));
    }
  }
});

describe.each(
  FITS.flatMap((fit) => CLASSES.flatMap((cls) => TIERS.map((tier) => ({ fit, cls, tier })))),
)('the shipped $fit $cls set ($tier), as the fit under armor reads it', ({ fit, cls, tier }) => {
  it('is a robe, a collar or neither, as its kind of set should be', () => {
    const parts = partsOf(fit, cls, tier);
    const robe = ROBES.has(cls);
    const whole = conformKitFit(parts.map((part) => part.bits));
    expect(whole.robe).toBe(robe);
    expect(whole.collar).toBe(robe || COLLARED_BY_HEAD.has(cls));
    // without its helm or hood (a sculpted head wears none, and a helm can be hidden)
    const bare = conformKitFit(parts.filter((part) => !isHeadPiece(part)).map((p) => p.bits));
    expect(bare).toEqual({ collar: robe, robe });
    // the chest alone: what a new character of the class wears
    const chest = conformKitFit(
      parts.filter((part) => /^Chest_/.test(part.name)).map((p) => p.bits),
    );
    expect(chest).toEqual({ collar: robe, robe });
  });

  it('hangs down the back by its chest back alone, and makes a collar only by a robe or a head piece', () => {
    for (const part of partsOf(fit, cls, tier)) {
      const back = (part.bits & WOC_CONFORM_BACK) !== 0;
      expect(back, part.name).toBe(part.name === 'Chest_Back');
      const collar = part.bits & WOC_CONFORM_COLLAR_ALL;
      if (part.name === 'Chest_Back') {
        // a robe's back is a robe by itself; a breastplate's or a jerkin's has no collar
        expect(part.bits, part.name).toBe(ROBES.has(cls) ? WOC_CONFORM_ROBE : WOC_CONFORM_BACK);
        // every chest back stands well inside the reach it is asked within (0.01 to 0.55
        // chest-to-neck distances behind the spine at chest height)
        expect(part.behind.length, part.name).toBeGreaterThan(0);
        expect(Math.max(...part.behind), part.name).toBeLessThan(WOC_CONFORM_BACK_FAR / 2);
      } else if (isHeadPiece(part)) {
        // a hood, and the one helm with a neck guard, stand all the way round the nape;
        // every other helm stands clear of it
        const guards = part.name === 'Hood' || cls === 'paladin';
        expect(collar, part.name).toBe(guards ? WOC_CONFORM_COLLAR_ALL : 0);
      } else {
        expect(collar, part.name).toBe(0);
      }
    }
  });

  it('reads the same one drawn surface at a time as whole', () => {
    // the runtime joins the bits of every surface under one part (a part is one garment):
    // a part cut into two materials must read as it does in one
    for (const part of partsOf(fit, cls, tier)) expect(part.joined, part.name).toBe(part.bits);
  });
});
