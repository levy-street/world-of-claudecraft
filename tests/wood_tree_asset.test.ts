import { readFileSync } from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { describe, expect, it } from 'vitest';
import { MEDIA_ASSETS } from '../src/render/assets/manifest.generated';
import {
  WOOD_GROUP_CUT,
  woodBarkGroup,
  woodGroupOf,
  woodLeafGroup,
  woodTreeMaterials,
  woodTreeStandIn,
} from '../src/render/wood_tree_assets';

// The choppable trees' kit (built by scripts/wood/build_wood_tree_models.py, packed by
// scripts/wood/pack_wood_tree_models.mjs). src/render/wood_tree_assets.ts reads it by
// NODE NAME and maps each primitive to a material list group by MATERIAL NAME PREFIX
// (woodGroupOf), so a rename in either script silently drops a piece back to its
// stand-in or a sheet to the plain cut material. These pins name both contracts, and
// the stand-in's attribute set, which must match the kit's so the swap relinks no
// program.

const REPO_ROOT = path.join(__dirname, '..');
const FILE = 'models/foliage/wood_nodes/wood_trees.glb';
/** The shipped kit stays small: it reuses the forest's sheets and is meshopt packed. */
const MAX_BYTES = 450_000;

/** Node name to the materials its primitives use, spelled out (not derived). */
const NODES: Record<string, string[]> = {
  ironbark: ['Bark_TwistedTree', 'Leaves_NormalTree', 'WoodCut'],
  ashwood: ['Bark_TwistedTree', 'Leaves_NormalTree', 'WoodCut'],
  highpine: ['Bark_NormalTree', 'Leaves_Pine', 'WoodCut'],
  ironbark_stump: ['Bark_TwistedTree', 'WoodCut'],
  ashwood_stump: ['Bark_TwistedTree', 'WoodCut'],
  highpine_stump: ['Bark_NormalTree', 'WoodCut'],
};

async function shippedRoot() {
  await MeshoptDecoder.ready;
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const bytes = readFileSync(path.join(REPO_ROOT, 'public', FILE));
  return { bytes, root: (await io.readBinary(bytes)).getRoot() };
}

describe('wood tree kit GLB', () => {
  it('is in the media manifest and under its size cap', async () => {
    expect(MEDIA_ASSETS[FILE]).toMatch(/^\/media\/models\/foliage\/wood_nodes\/wood_trees\./);
    const { bytes } = await shippedRoot();
    expect(bytes.length).toBeLessThanOrEqual(MAX_BYTES);
  });

  it('carries exactly the six named pieces with their materials', async () => {
    const { root } = await shippedRoot();
    const seen: Record<string, string[]> = {};
    for (const node of root.listNodes()) {
      const mesh = node.getMesh();
      if (!mesh) continue;
      seen[node.getName()] = mesh
        .listPrimitives()
        .map((p) => p.getMaterial()?.getName() ?? '')
        .sort();
    }
    expect(seen).toEqual(NODES);
  });

  it('gives every primitive the attribute set the runtime bakes', async () => {
    const { root } = await shippedRoot();
    for (const node of root.listNodes()) {
      for (const prim of node.getMesh()?.listPrimitives() ?? []) {
        const name = prim.getMaterial()?.getName() ?? '';
        expect(prim.getAttribute('POSITION'), name).toBeTruthy();
        expect(prim.getAttribute('NORMAL'), name).toBeTruthy();
        // The exporter writes RGB or RGBA; bakeNode keeps RGB only, so the kit and the
        // stand-ins agree on three's vertexAlphas (pinned on the stand-in below).
        expect([3, 4], name).toContain(prim.getAttribute('COLOR_0')?.getElementSize());
        if (name !== 'WoodCut') expect(prim.getAttribute('TEXCOORD_0'), name).toBeTruthy();
      }
    }
  });

  it('ships every bark and leaf sheet as KTX2, leaves cut out and double sided', async () => {
    const { root } = await shippedRoot();
    const sheets = root.listMaterials().filter((m) => m.getName() !== 'WoodCut');
    expect(sheets.length).toBe(4);
    for (const mat of sheets) {
      expect(mat.getBaseColorTexture()?.getMimeType(), mat.getName()).toBe('image/ktx2');
      const leaf = mat.getName().startsWith('Leaves_');
      expect(mat.getAlphaMode(), mat.getName()).toBe(leaf ? 'MASK' : 'OPAQUE');
      expect(mat.getDoubleSided(), mat.getName()).toBe(leaf);
    }
    const used = root.listExtensionsUsed().map((e) => e.extensionName);
    expect(used).not.toContain('KHR_lights_punctual');
    expect(used).not.toContain('KHR_materials_transmission');
    expect(used).not.toContain('KHR_materials_volume');
  });
});

describe('wood tree material groups', () => {
  it('maps the kit material names to each wood own groups', () => {
    for (const tier of [1, 2, 3] as const) {
      expect(woodGroupOf('Bark_TwistedTree', tier)).toBe(woodBarkGroup(tier));
      expect(woodGroupOf('Bark_NormalTree', tier)).toBe(woodBarkGroup(tier));
      expect(woodGroupOf('Leaves_NormalTree', tier)).toBe(woodLeafGroup(tier));
      expect(woodGroupOf('Leaves_Pine', tier)).toBe(woodLeafGroup(tier));
      expect(woodGroupOf('WoodCut', tier)).toBe(WOOD_GROUP_CUT);
    }
    const groups = [1, 2, 3].flatMap((t) => [woodBarkGroup(t as 1), woodLeafGroup(t as 1)]);
    expect(new Set([WOOD_GROUP_CUT, ...groups]).size).toBe(7);
    expect(woodTreeMaterials().length).toBe(7);
  });

  it('builds stand-ins with the kit attribute set and a group for each material', () => {
    for (const tier of [1, 2, 3] as const) {
      for (const piece of ['tree', 'stump'] as const) {
        const geo = woodTreeStandIn(tier, piece);
        expect(Object.keys(geo.attributes).sort()).toEqual(['color', 'normal', 'position', 'uv']);
        expect(geo.getAttribute('color').itemSize).toBe(3);
        expect(geo.groups.map((g) => g.materialIndex)).toEqual([
          WOOD_GROUP_CUT,
          woodBarkGroup(tier),
          woodLeafGroup(tier),
        ]);
      }
    }
  });
});
