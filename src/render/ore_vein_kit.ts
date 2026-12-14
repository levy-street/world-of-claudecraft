// The Blender-built ore vein kit (public/models/resources/ore_veins.glb): each ore's
// standing vein at two detail levels and its rubble. Built by scripts/assets/ore_veins/
// (model.py plus its deterministic exporter) and pinned by tests/ore_vein_asset.test.ts.
//
// Loaded on the deferred world-content lane. Until it resolves (or if it fails, or in a
// Node test with no loader) the veins draw the procedural stand-ins of
// ore_vein_models.ts, which carry the SAME attribute set (position, normal, color) and
// the same two material groups, so the materials link the same programs either way and
// the swap relinks nothing. `oreVeinKitRevision()` moves once when the kit lands.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { OreTier } from '../sim/content/ore_sites';
import { loadGltf, releaseGltf } from './assets/loader';
import { registerDeferredPreload } from './assets/preload';

const ORE_VEIN_KIT_URL = '/models/resources/ore_veins.glb';
const ORES: Readonly<Record<OreTier, string>> = { 1: 'copper', 2: 'iron', 3: 'osmium' };

/** Which piece of an ore: the standing vein at a detail level, or its rubble. */
export type OreVeinPiece = 'hi' | 'lo' | 'rubble';

/** Material group order in every vein geometry: the stone, then the crystals. */
export const ORE_VEIN_GROUP_STONE = 0;
export const ORE_VEIN_GROUP_CRYSTAL = 1;

const nodeName = (ore: OreTier, piece: OreVeinPiece): string =>
  piece === 'rubble' ? `rubble_${ORES[ore]}` : `vein_${ORES[ore]}_${piece}`;

const geometries = new Map<string, THREE.BufferGeometry>();
const glints = new Map<OreTier, readonly THREE.Vector3[]>();
let revision = 0;

if (typeof window !== 'undefined') {
  registerDeferredPreload(() =>
    loadGltf(ORE_VEIN_KIT_URL)
      .then((gltf) => {
        gltf.scene.updateMatrixWorld(true);
        for (const ore of [1, 2, 3] as const) {
          for (const piece of ['hi', 'lo', 'rubble'] as const) {
            const node = gltf.scene.getObjectByName(nodeName(ore, piece));
            const geometry = node ? bakeNode(node) : null;
            if (geometry) geometries.set(nodeName(ore, piece), geometry);
          }
          const spots: THREE.Vector3[] = [];
          gltf.scene.traverse((o) => {
            if (o.name.startsWith(`Socket_glint_${ORES[ore]}_`))
              spots.push(new THREE.Vector3().setFromMatrixPosition(o.matrixWorld));
          });
          if (spots.length > 0) glints.set(ore, spots);
        }
        releaseGltf(ORE_VEIN_KIT_URL);
        revision++;
      })
      // A cosmetic kit must never fail world entry: on any load or bake failure the
      // veins keep their procedural stand-ins.
      .catch(() => undefined),
  );
}

/**
 * One piece as one geometry: every mesh under the node (a two-material piece loads as
 * a Group of meshes; the optimizer may also hang the mesh on an unnamed child) with its
 * transforms baked in, reduced to the three attributes the vertex-coloured materials
 * read, stone first and crystal second, one group each. Origin stays at the vein's
 * ground point. A shared copy every instance reuses and nothing disposes.
 */
function bakeNode(node: THREE.Object3D): THREE.BufferGeometry | null {
  const stone: THREE.BufferGeometry[] = [];
  const crystal: THREE.BufferGeometry[] = [];
  node.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    const src = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
    // Plain floats FIRST: meshopt ships quantized, normalized integer attributes, and
    // baking a scale into those in place would clamp the rock to the unit cube.
    const part = new THREE.BufferGeometry();
    part.setAttribute('position', toFloat3(src.getAttribute('position')));
    part.setAttribute('normal', toFloat3(src.getAttribute('normal')));
    part.setAttribute('color', toFloat3(src.getAttribute('color')));
    part.applyMatrix4(mesh.matrixWorld);
    const name = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material).name;
    (name === 'crystal' ? crystal : stone).push(part);
  });
  if (stone.length === 0) return null;
  const parts = [
    mergeGeometries(stone, false),
    ...(crystal.length ? [mergeGeometries(crystal, false)] : []),
  ];
  if (parts.some((p) => !p)) return null;
  // useGroups: one group per part, in order, so group 0 is stone and 1 crystal.
  const merged = mergeGeometries(parts as THREE.BufferGeometry[], true);
  if (!merged) return null;
  if (merged.groups.length === 1)
    merged.addGroup(merged.groups[0].count, 0, ORE_VEIN_GROUP_CRYSTAL);
  merged.computeBoundingSphere();
  return merged;
}

/** Any (possibly quantized, normalized, interleaved) vec attribute as plain float xyz. */
function toFloat3(
  attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
): THREE.BufferAttribute {
  const out = new Float32Array(attr.count * 3);
  for (let i = 0; i < attr.count; i++) {
    out[i * 3] = attr.getX(i);
    out[i * 3 + 1] = attr.getY(i);
    out[i * 3 + 2] = attr.getZ(i);
  }
  return new THREE.BufferAttribute(out, 3);
}

/** Moves once, when the kit lands: the veins swap to it then. */
export function oreVeinKitRevision(): number {
  return revision;
}

/** The kit's geometry for this piece, or null until it lands. */
export function oreVeinKitGeometry(ore: OreTier, piece: OreVeinPiece): THREE.BufferGeometry | null {
  return geometries.get(nodeName(ore, piece)) ?? null;
}

/** Where the kit puts this ore's glints (its Socket_glint empties), or null until it lands. */
export function oreVeinKitGlints(ore: OreTier): readonly THREE.Vector3[] | null {
  return glints.get(ore) ?? null;
}
