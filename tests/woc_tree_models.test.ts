// The shipped tree models themselves, read back from the files the game loads.
//
// Two things a rebuild has broken before and a picture is the only other way to
// catch:
//
// 1. GAPS IN A TRUNK. The two Tripo trunks import with every UV seam as two rows
//    of vertices at one place; cut down to their triangle budget unwelded, the
//    seams pulled apart and daylight showed through the bark as slivers. The
//    builder welds before the cut now (build_trees.py import_trunk). A trunk is
//    closed when no bark edge above its foot belongs to one triangle only.
// 2. A LEAF SHEET THAT CANNOT THIN. The crowns are leaf domes whose edges break
//    into leaves because the dome carries vertex alpha and the leaf sheet's alpha
//    is a ramp (render/CLAUDE.md, "A crown is LAYERS OF LEAF DOMES"). That only
//    works while the colour attribute keeps its fourth component and the leaf
//    material stays a cutout.
import { readFileSync } from 'node:fs';
import { NodeIO, type Primitive } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { beforeAll, describe, expect, it } from 'vitest';
import { WOC_BUSH_URLS, WOC_GREAT_TREE_URLS, WOC_TREE_URLS } from '../src/render/woc_trees_core';

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

beforeAll(async () => {
  await MeshoptDecoder.ready;
});

/** Every tree file that wears one of the two Tripo trunks. */
const TRIPO_TRUNK_FILES = [
  ...WOC_TREE_URLS.elder,
  ...WOC_TREE_URLS.spire,
  ...WOC_TREE_URLS.bare,
  ...WOC_TREE_URLS.oakheart,
  ...WOC_TREE_URLS.willow,
  WOC_GREAT_TREE_URLS.oak.slice(1),
  WOC_GREAT_TREE_URLS.town.slice(1),
  'models/props/willow_tree.glb',
];

/** Bark edges that belong to one triangle only, above the tree's foot, counted on
 *  positions (a UV seam splits vertices, never the surface). */
function openBarkEdges(prim: Primitive): number {
  const pos = prim.getAttribute('POSITION');
  const idx = prim.getIndices();
  if (!pos || !idx) return -1;
  const key = (i: number): string => pos.getElement(i, [0, 0, 0]).join(',');
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < pos.getCount(); i++) {
    const y = pos.getElement(i, [0, 0, 0])[1];
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  const foot = minY + (maxY - minY) * 0.03;
  const edges = new Map<string, { n: number; y: number }>();
  for (let t = 0; t < idx.getCount(); t += 3) {
    const tri = [idx.getScalar(t), idx.getScalar(t + 1), idx.getScalar(t + 2)];
    const keys = tri.map(key);
    // a zero-area triangle (the builder's bounding-box pins) has no edges to leave open
    if (keys[0] === keys[1] || keys[1] === keys[2] || keys[0] === keys[2]) continue;
    for (let e = 0; e < 3; e++) {
      const a = keys[e];
      const b = keys[(e + 1) % 3];
      const id = a < b ? `${a}|${b}` : `${b}|${a}`;
      const y = Math.max(
        pos.getElement(tri[e], [0, 0, 0])[1],
        pos.getElement(tri[(e + 1) % 3], [0, 0, 0])[1],
      );
      const seen = edges.get(id);
      if (seen) seen.n++;
      else edges.set(id, { n: 1, y });
    }
  }
  let open = 0;
  for (const edge of edges.values()) if (edge.n === 1 && edge.y > foot) open++;
  return open;
}

describe("the world's own tree models", () => {
  it('have no gaps in a trunk', async () => {
    for (const file of TRIPO_TRUNK_FILES) {
      const doc = await io.readBinary(new Uint8Array(readFileSync(`public/${file}`)));
      const bark = doc
        .getRoot()
        .listMeshes()
        .flatMap((mesh) => mesh.listPrimitives())
        .filter((prim) => prim.getMaterial()?.getName().startsWith('Bark'));
      expect(bark.length, file).toBeGreaterThan(0);
      for (const prim of bark) expect(openBarkEdges(prim), file).toBe(0);
    }
  });

  it('carry a cutout leaf sheet and four-component vertex colour on every crown', async () => {
    const leafy = [
      ...WOC_TREE_URLS.elder,
      ...WOC_TREE_URLS.spire,
      ...WOC_TREE_URLS.fir,
      ...WOC_TREE_URLS.oakheart,
      ...WOC_TREE_URLS.willow,
      ...WOC_TREE_URLS.kapok,
      ...WOC_TREE_URLS.colossus,
      ...Object.values(WOC_GREAT_TREE_URLS).map((url) => url.slice(1)),
      // the bushes are the family's too: the same leaf sheet, the same cut
      ...Object.values(WOC_BUSH_URLS),
    ];
    for (const file of leafy) {
      const doc = await io.readBinary(new Uint8Array(readFileSync(`public/${file}`)));
      const leaves = doc
        .getRoot()
        .listMeshes()
        .flatMap((mesh) => mesh.listPrimitives())
        .filter((prim) => /^Leaves_Woc(Broad|Needle)$/.test(prim.getMaterial()?.getName() ?? ''));
      expect(leaves.length, file).toBeGreaterThan(0);
      for (const prim of leaves) {
        const material = prim.getMaterial();
        expect(material?.getAlphaMode(), file).toBe('MASK');
        // the leaf cut the paint was made for (foliage.ts LEAF_ALPHA_TEST)
        expect(material?.getAlphaCutoff(), file).toBeCloseTo(0.4, 5);
        expect(prim.getAttribute('COLOR_0')?.getType(), file).toBe('VEC4');
      }
    }
  });

  it('builds a bush as leaf lobes alone, lighter than the kit bush it replaced', async () => {
    // The kit's bush was 495 triangles and its flowering one 869, on green paint
    // no tint could turn. These are a few low lobes on the trees' leaf sheet,
    // with no bark at all (nothing of a trunk shows), and a flowering one adds
    // only its blossoms, each a small cutout card on a near-white flower.
    const tris = async (file: string): Promise<Record<string, number>> => {
      const doc = await io.readBinary(new Uint8Array(readFileSync(`public/${file}`)));
      const out: Record<string, number> = {};
      for (const prim of doc
        .getRoot()
        .listMeshes()
        .flatMap((mesh) => mesh.listPrimitives())) {
        const name = prim.getMaterial()?.getName() ?? '';
        out[name] = (out[name] ?? 0) + (prim.getIndices()?.getCount() ?? 0) / 3;
        if (/^(Leaves|Flowers)/.test(name)) {
          expect(prim.getMaterial()?.getAlphaMode(), `${file} ${name}`).toBe('MASK');
        }
      }
      return out;
    };
    const bush = await tris(WOC_BUSH_URLS.bush);
    expect(Object.keys(bush)).toEqual(['Leaves_WocBroad']);
    expect(bush.Leaves_WocBroad).toBeLessThan(300);
    const flowering = await tris(WOC_BUSH_URLS.bushFlowers);
    expect(Object.keys(flowering).sort()).toEqual(['Flowers_Woc', 'Leaves_WocBroad']);
    expect(flowering.Leaves_WocBroad).toBe(bush.Leaves_WocBroad);
    expect(flowering.Flowers_Woc).toBeLessThan(80);
  });
});
