import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { type Node, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { describe, expect, it } from 'vitest';
import {
  ORE_VEIN_BURY,
  ORE_VEIN_FILE,
  ORE_VEIN_GLINTS,
  ORE_VEIN_MATERIALS,
  ORE_VEIN_MAX_BYTES,
  ORE_VEIN_NODES,
  ORE_VEIN_ORES,
  ORE_VEIN_ROOT,
} from '../scripts/assets/ore_veins/contract.mjs';
import {
  ORE_VEIN_SOURCE_FILES,
  oreVeinSourceFingerprint,
} from '../scripts/assets/ore_veins/source_fingerprint.mjs';
import { MEDIA_ASSETS } from '../src/render/assets/manifest.generated';

// The ore vein kit (Blender factory at scripts/assets/ore_veins/model.py): ONE GLB whose
// nine mesh NODE NAMES are the runtime contract src/render/ore_vein_kit.ts reads (each
// ore's standing vein at two detail levels and its rubble), plus the glint sockets.
// Pins the source inventory, the live source fingerprint, and the shipped file byte for
// byte, then re-measures every node independently of the exporter. A change to any
// fingerprinted file means re-running scripts/assets/ore_veins/export_ore_veins.mjs,
// then `node scripts/build_media_manifest.mjs generate`, then re-pinning below from the
// summary the exporter prints.

const REPO_ROOT = path.join(__dirname, '..');
const SOURCE_FINGERPRINT = 'ce321e40d74391bc5e9e2cc36b4c708653c005290b5c63dbc9eb3c85768a85d6';
const BYTES = 287_292;
const SHA256 = 'ca45d5c101a69f9710c5b37b8a1c2c1d90916b23d414a39ad4c11ff311c0c967';

const BOTH = ['crystal', 'stone'];
const PINS: Record<string, { triangles: number; primitives: number; materials: string[] }> = {
  vein_copper_hi: { triangles: 6088, primitives: 2, materials: BOTH },
  vein_copper_lo: { triangles: 2162, primitives: 2, materials: BOTH },
  rubble_copper: { triangles: 768, primitives: 2, materials: BOTH },
  vein_iron_hi: { triangles: 5727, primitives: 2, materials: BOTH },
  vein_iron_lo: { triangles: 2093, primitives: 2, materials: BOTH },
  rubble_iron: { triangles: 738, primitives: 2, materials: BOTH },
  vein_osmium_hi: { triangles: 5956, primitives: 2, materials: BOTH },
  vein_osmium_lo: { triangles: 2130, primitives: 2, materials: BOTH },
  rubble_osmium: { triangles: 796, primitives: 2, materials: BOTH },
};

/** The names the renderer reads, spelled out rather than derived, so a contract edit
 *  that renames a node cannot silently re-pin itself. */
const RUNTIME_NAMES = [
  'vein_copper_hi',
  'vein_copper_lo',
  'rubble_copper',
  'vein_iron_hi',
  'vein_iron_lo',
  'rubble_iron',
  'vein_osmium_hi',
  'vein_osmium_lo',
  'rubble_osmium',
];

async function io(): Promise<NodeIO> {
  await MeshoptDecoder.ready;
  return new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
}

async function shippedRoot() {
  const bytes = readFileSync(path.join(REPO_ROOT, 'public', ORE_VEIN_FILE));
  return (await (await io()).readBinary(bytes)).getRoot();
}

/** The node that carries a piece's mesh: the named node itself, or the unnamed child
 *  the optimizer hangs it on when the named node has socket children. */
function meshNodeOf(nodes: Node[], name: string): Node | undefined {
  const named = nodes.find((n) => n.getName() === name);
  if (named?.getMesh()) return named;
  return named?.listChildren().find((c) => c.getMesh() && c.getName() === '');
}

function worldPoints(node: Node): [number, number, number][] {
  const m = node.getWorldMatrix();
  const out: [number, number, number][] = [];
  for (const primitive of node.getMesh()?.listPrimitives() ?? []) {
    const position = primitive.getAttribute('POSITION');
    if (!position) continue;
    const p = [0, 0, 0];
    for (let i = 0; i < position.getCount(); i++) {
      position.getElement(i, p);
      out.push([
        m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
        m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
        m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
      ]);
    }
  }
  return out;
}

describe('the ore vein kit', () => {
  it('pins the deterministic source inventory, the live fingerprint and the optimizer spec', () => {
    expect(ORE_VEIN_SOURCE_FILES).toEqual([
      'scripts/assets/ore_veins/model.py',
      'scripts/assets/ore_veins/contract.mjs',
      'scripts/assets/ore_veins/export_ore_veins.mjs',
      'scripts/assets/ore_veins/source_fingerprint.mjs',
      'scripts/assets/specs/ore_veins.json',
      'scripts/assets/build_assets.mjs',
      'pnpm-lock.yaml',
    ]);
    expect(oreVeinSourceFingerprint(REPO_ROOT)).toBe(SOURCE_FINGERPRINT);
    const spec = JSON.parse(
      readFileSync(path.join(REPO_ROOT, 'scripts/assets/specs/ore_veins.json'), 'utf8'),
    );
    expect(spec.items).toEqual([
      {
        src: 'tmp/asset_src/ore_veins/ore_veins.glb',
        out: ORE_VEIN_FILE,
        type: 'static',
        keepExtras: true,
      },
    ]);
  });

  it('keeps the contract on exactly the node names the renderer reads', () => {
    expect(ORE_VEIN_FILE).toBe('models/resources/ore_veins.glb');
    expect(ORE_VEIN_NODES.map((node) => node.name)).toEqual(RUNTIME_NAMES);
    expect(Object.keys(PINS)).toEqual(RUNTIME_NAMES);
    expect([...ORE_VEIN_MATERIALS]).toEqual(['crystal', 'stone']);
  });

  it('pins the shipped file byte for byte and manifests it', () => {
    const bytes = readFileSync(path.join(REPO_ROOT, 'public', ORE_VEIN_FILE));
    const sha = createHash('sha256').update(bytes).digest('hex');
    expect(bytes.length).toBe(BYTES);
    expect(sha).toBe(SHA256);
    expect(bytes.length).toBeLessThanOrEqual(ORE_VEIN_MAX_BYTES);
    expect(MEDIA_ASSETS[ORE_VEIN_FILE]).toBe(
      `/media/models/resources/ore_veins.${sha.slice(0, 12)}.glb`,
    );
  });

  it('ships a texture-free, meshopt, fingerprinted kit under one root with its glints', async () => {
    const root = await shippedRoot();
    expect(root.listTextures()).toHaveLength(0);
    expect(root.listAnimations()).toHaveLength(0);
    expect(root.listSkins()).toHaveLength(0);
    expect(root.listExtensionsUsed().map((e) => e.extensionName)).toContain(
      'EXT_meshopt_compression',
    );
    const sceneRoots = root.listScenes()[0].listChildren();
    expect(sceneRoots.map((node) => node.getName())).toEqual([ORE_VEIN_ROOT]);
    expect(sceneRoots[0].getExtras().sculptRuntime).toMatchObject({
      schemaVersion: 1,
      assetId: 'ore-vein-kit',
    });
    expect(root.getExtras().sourceFingerprint).toBe(SOURCE_FINGERPRINT);
    for (const ore of ORE_VEIN_ORES) {
      const sockets = root
        .listNodes()
        .filter((n) => n.getName().startsWith(`Socket_glint_${ore}_`));
      expect(sockets, ore).toHaveLength(ORE_VEIN_GLINTS);
      // Every glint sits on the vein, above the ground line.
      for (const s of sockets) expect(s.getWorldTranslation()[1], s.getName()).toBeGreaterThan(0.1);
    }
  });

  for (const contract of ORE_VEIN_NODES) {
    it(`pins ${contract.name}: triangles, materials, COLOR_0, height and span`, async () => {
      const pin = PINS[contract.name];
      const root = await shippedRoot();
      const node = meshNodeOf(root.listNodes(), contract.name);
      expect(node, `${contract.name} carries no mesh`).toBeDefined();
      if (!node) return;
      let triangles = 0;
      const materials = new Set<string>();
      const primitives = node.getMesh()?.listPrimitives() ?? [];
      for (const primitive of primitives) {
        const position = primitive.getAttribute('POSITION');
        triangles += (primitive.getIndices()?.getCount() ?? position?.getCount() ?? 0) / 3;
        expect(primitive.getAttribute('COLOR_0'), contract.name).not.toBeNull();
        materials.add(primitive.getMaterial()?.getName() ?? '');
      }
      expect(triangles).toBe(pin.triangles);
      expect(triangles).toBeLessThanOrEqual(contract.maxTriangles);
      expect(primitives).toHaveLength(pin.primitives);
      expect([...materials].sort()).toEqual(pin.materials);
      // Measured in world space, independently of the exporter's own check.
      const points = worldPoints(node);
      const top = Math.max(...points.map((p) => p[1]));
      const foot = Math.min(...points.map((p) => p[1]));
      const span = Math.max(
        Math.max(...points.map((p) => p[0])) - Math.min(...points.map((p) => p[0])),
        Math.max(...points.map((p) => p[2])) - Math.min(...points.map((p) => p[2])),
      );
      expect(top).toBeGreaterThanOrEqual(contract.minHeight);
      expect(top).toBeLessThanOrEqual(contract.maxHeight);
      expect(span).toBeGreaterThanOrEqual(contract.minSpan);
      expect(span).toBeLessThanOrEqual(contract.maxSpan);
      if (contract.role === 'vein') expect(foot).toBeLessThanOrEqual(-ORE_VEIN_BURY * 0.5);
    });
  }

  it('makes a vein taller than the old procedural boulder while keeping its girth', async () => {
    // The procedural vein stood about 1.7 yd and spanned about 2.5 yd across.
    const root = await shippedRoot();
    for (const ore of ORE_VEIN_ORES) {
      const node = meshNodeOf(root.listNodes(), `vein_${ore}_hi`);
      if (!node) throw new Error(ore);
      const points = worldPoints(node);
      expect(Math.max(...points.map((p) => p[1]))).toBeGreaterThan(2.3);
      const span = Math.max(...points.map((p) => p[0])) - Math.min(...points.map((p) => p[0]));
      expect(span).toBeGreaterThan(2.0);
    }
  });
});
