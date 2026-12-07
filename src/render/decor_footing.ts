// The masonry under a decor building whose ground falls away (decor_seat_core.ts decorFooting
// says where): a box or a drum in the castles' shared coursed stone, pale under the ashlar
// walls and dark under the towns' rubble, in one material each so the static merge bakes
// them with their neighbours.
import * as THREE from 'three';
import { castleStoneBox, castleStoneMat, tileCastleUv } from './castle_stone';
import { type DecorFooting, FOOTED_DECOR } from './decor_seat_core';

const TONE = { pale: 0x98a5ad, dark: 0x6d6a68 } as const;
const materials: Partial<Record<keyof typeof TONE, THREE.Material>> = {};

function stone(kind: keyof typeof TONE): THREE.Material {
  materials[kind] ??= castleStoneMat({ color: TONE[kind] });
  return materials[kind] as THREE.Material;
}

/** The footing mesh of one decor piece, standing in the world at its row's own spot and yaw. */
export function buildDecorFooting(
  key: string,
  row: { x: number; z: number; rot?: number },
  width: number,
  depth: number,
  footing: DecorFooting,
): THREE.Mesh {
  const spec = FOOTED_DECOR[key];
  const h = footing.top - footing.bottom;
  const w = width - spec.inset * 2;
  const d = depth - spec.inset * 2;
  let geo: THREE.BufferGeometry;
  if (spec.round) {
    const r = Math.min(w, d) / 2;
    geo = new THREE.CylinderGeometry(r, r * 1.08, h, 20, 1, true);
    tileCastleUv(geo, Math.PI * 2 * r, h);
  } else geo = castleStoneBox(w, h, d);
  const mesh = new THREE.Mesh(geo, stone(spec.stone));
  mesh.name = 'decor-footing';
  mesh.position.set(row.x, footing.bottom + h / 2, row.z);
  mesh.rotation.y = row.rot ?? 0;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
