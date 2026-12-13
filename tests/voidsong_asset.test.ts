import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { getBounds, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { expect, it } from 'vitest';
import { voidsongSourceFingerprint } from '../scripts/assets/voidsong/source_fingerprint.mjs';

it('ships the reviewed Voidsong with its original sources, centered grip and three opaque surfaces', async () => {
  const bytes = readFileSync('public/models/weapons/hammer_legendary_voidsong.glb');
  expect(bytes.length).toBe(96524);
  expect(createHash('sha256').update(bytes).digest('hex')).toBe(
    '399a81df0a3e76e8009b93498011af041598f55f5f20fd2c999ab459c62c9763',
  );
  const fingerprint = voidsongSourceFingerprint();
  expect(fingerprint).toBe('3446981cdd2693055aaf76466c9d243a67f85220daa795890effa7083ac6893a');
  await MeshoptDecoder.ready;
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const root = (await io.readBinary(bytes)).getRoot();
  expect(root.getExtras().sourceFingerprint).toBe(fingerprint);
  expect(root.getAsset().extras).toMatchObject({ sourceFingerprint: fingerprint });
  expect(root.listExtensionsRequired().map((e) => e.extensionName)).toContain(
    'EXT_meshopt_compression',
  );
  expect([...root.listTextures(), ...root.listAnimations(), ...root.listSkins()]).toHaveLength(0);
  expect(root.listMaterials()).toHaveLength(3);
  const primitives = root.listMeshes().flatMap((mesh) => mesh.listPrimitives());
  expect(
    primitives.map((p) => [p.getMaterial()?.getName(), (p.getIndices()?.getCount() ?? 0) / 3]),
  ).toEqual([
    ['Gilt', 3576],
    ['Aubergine', 432],
    ['Amethyst', 176],
  ]);
  for (const p of primitives) {
    expect(p.getMaterial()?.getAlphaMode()).toBe('OPAQUE');
    expect(p.getAttribute('COLOR_0')?.getType()).toBe('VEC4');
    expect(p.listSemantics().sort()).toEqual(['COLOR_0', 'NORMAL', 'POSITION']);
  }
  const [scene] = root.listScenes();
  const [model] = scene.listChildren();
  expect(model.getExtras().sculptRuntime).toEqual({ front: '+Z', grip: 'Socket_Grip', flanges: 7 });
  expect(
    model
      .listChildren()
      .find((n) => n.getName() === 'Socket_Grip')
      ?.getWorldTranslation(),
  ).toEqual([0, 0, 0]);
  const { min, max } = getBounds(scene);
  expect([...min, ...max].map((v) => Math.round(v * 1000))).toEqual([
    -435, -329, -145, 435, 1171, 180,
  ]);
});
