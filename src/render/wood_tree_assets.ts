// The choppable trees' Blender-built kit (public/models/foliage/wood_nodes/wood_trees.glb):
// Ironbark, Ashwood and Highpine and their stumps, built by
// scripts/wood/build_wood_tree_models.py out of the forest's own bark and leaf sheets
// (packed by scripts/wood/pack_wood_tree_models.mjs), so they stand among the kit trees
// as the same kind of tree.
//
// What tells them apart from the forest is the GRADE: a sheet's brightness times one
// tint per wood (russet Ironbark, gold Ashwood, frosted blue Highpine), colours no
// forest canopy wears, plus the axe notch and the chips at the foot.
//
// MATERIALS. One list for every tree: the plain vertex-coloured surface for the cut
// wood, then a bark and a leaf material per wood. The six graded materials share ONE
// program per role (the tint is only a colour), and the leaves cast cut-out shadows
// through three's own depth variant (it copies map and alphaTest).
//
// LOADING. As the ore vein kit (ore_vein_kit.ts): loaded on the deferred world-content
// lane, and until it lands (or if it fails, or in a Node test) the trees draw the
// procedural stand-ins of wood_tree_models.ts. A stand-in carries the kit's attribute set
// and a degenerate triangle in each of its wood's groups, so every material links at
// boot and the swap relinks nothing. `woodTreeKitRevision()` moves once when it lands.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { WoodTier } from '../sim/content/wood_sites';
import { loadGltf, releaseGltf } from './assets/loader';
import { registerDeferredPreload } from './assets/preload';
import { configureMaskedDoubleSidedVegetationMaterial, GFX, surfaceMat } from './gfx';
import { buildWoodStumpGeometry, buildWoodTreeGeometry } from './wood_tree_models';

const WOOD_TREE_KIT_URL = '/models/foliage/wood_nodes/wood_trees.glb';
const MODEL_NAMES: Readonly<Record<WoodTier, string>> = {
  1: 'ironbark',
  2: 'ashwood',
  3: 'highpine',
};

/** Which piece of a wood: the standing tree, or the stump a felled one leaves. */
export type WoodTreePiece = 'tree' | 'stump';

/** Bark and leaf tint per wood: what the sheet's brightness is multiplied by. Mirrored
 *  in the Blender preview (TINTS in build_wood_tree_models.py). */
export const WOOD_TREE_TINTS: Readonly<
  Record<WoodTier, { readonly bark: readonly number[]; readonly leaf: readonly number[] }>
> = {
  1: { bark: [0.62, 0.6, 0.62], leaf: [1.15, 0.3, 0.09] },
  2: { bark: [1.9, 1.85, 1.7], leaf: [1.55, 1.18, 0.3] },
  3: { bark: [0.8, 0.62, 0.55], leaf: [0.42, 0.85, 1.45] },
};
/** The sheet's luminance is lifted by this before the tint, so a tint of 1 lands near
 *  the sheet's own brightness. */
export const WOOD_TREE_GRADE = 1.6;
/** The stand-ins were drawn this much larger than they are built. */
const STAND_IN_SCALE = 1.7;
const LEAF_CUTOFF = 0.4;

/** The material list index of the cut wood, and of a wood's bark and leaves. */
export const WOOD_GROUP_CUT = 0;
export const woodBarkGroup = (tier: WoodTier): number => tier * 2 - 1;
export const woodLeafGroup = (tier: WoodTier): number => tier * 2;

/** The material list group a GLB material name maps to, for this wood. */
export function woodGroupOf(materialName: string, tier: WoodTier): number {
  if (materialName.startsWith('Leaves_')) return woodLeafGroup(tier);
  if (materialName.startsWith('Bark_')) return woodBarkGroup(tier);
  return WOOD_GROUP_CUT;
}

const GRADE_FRAGMENT = `#ifdef USE_MAP
  vec4 sampledDiffuseColor = texture2D( map, vMapUv );
  float wocWoodLum = dot( sampledDiffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
  diffuseColor *= vec4( vec3( wocWoodLum * ${WOOD_TREE_GRADE.toFixed(3)} ), sampledDiffuseColor.a );
#endif`;

let materials: THREE.Material[] | null = null;
const placeholders = new Map<THREE.Material, THREE.Texture>();
/** The kit's sheet per material list group, kept past a graphics rebuild: the kit loads
 *  once, so a rebuilt list must find its sheets here, not wait for a load that never
 *  comes again. */
const sheets = new Map<number, THREE.Texture>();

function placeholderTexture(): THREE.Texture {
  const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function gradedMaterial(group: number, tint: readonly number[], leaf: boolean): THREE.Material {
  const sheet = sheets.get(group);
  const map = sheet ?? placeholderTexture();
  const common = {
    color: new THREE.Color(tint[0], tint[1], tint[2]),
    map,
    vertexColors: true,
    alphaTest: leaf ? LEAF_CUTOFF : 0,
  };
  const mat = GFX.standardMaterials
    ? new THREE.MeshStandardMaterial({ ...common, roughness: 0.92, metalness: 0 })
    : new THREE.MeshLambertMaterial(common);
  mat.name = leaf ? 'woodTreeLeaf' : 'woodTreeBark';
  if (leaf) configureMaskedDoubleSidedVegetationMaterial(mat);
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      GRADE_FRAGMENT,
    );
  };
  mat.customProgramCacheKey = () => `wood-tree-grade|${leaf ? 'leaf' : 'bark'}`;
  if (!sheet) placeholders.set(mat, map);
  return mat;
}

/** The trees' material list: cut wood, then bark and leaves for each wood in turn. */
export function woodTreeMaterials(): THREE.Material[] {
  if (!materials) {
    materials = [surfaceMat({ color: 0xffffff, vertexColors: true, flatShading: true })];
    for (const tier of [1, 2, 3] as const) {
      materials.push(gradedMaterial(woodBarkGroup(tier), WOOD_TREE_TINTS[tier].bark, false));
      materials.push(gradedMaterial(woodLeafGroup(tier), WOOD_TREE_TINTS[tier].leaf, true));
    }
  }
  return materials;
}

/** A graphics rebuild changes the material class (standard or Lambert) and retires the
 *  cut wood's surface material: the next call mints a fresh list, wearing the kit's
 *  sheets if they have landed. Registered in assets/graphics_profile.ts. */
export function resetWoodTreeProfileCaches(): void {
  materials = null;
  placeholders.clear();
}

/** A procedural tree or stump with the kit's attributes and groups: the old model in
 *  the cut group, and a degenerate triangle in its wood's bark and leaf groups. */
export function woodTreeStandIn(tier: WoodTier, piece: WoodTreePiece): THREE.BufferGeometry {
  const body = (piece === 'tree' ? buildWoodTreeGeometry(tier) : buildWoodStumpGeometry(tier))
    .clone()
    .scale(STAND_IN_SCALE, STAND_IN_SCALE, STAND_IN_SCALE);
  const parts = [body, degenerate(), degenerate()];
  for (const part of parts) {
    if (!part.getAttribute('uv'))
      part.setAttribute(
        'uv',
        new THREE.BufferAttribute(new Float32Array(part.getAttribute('position').count * 2), 2),
      );
  }
  const merged = mergeGeometries(parts, true);
  if (!merged) return body;
  merged.groups[0].materialIndex = WOOD_GROUP_CUT;
  merged.groups[1].materialIndex = woodBarkGroup(tier);
  merged.groups[2].materialIndex = woodLeafGroup(tier);
  return merged;
}

function degenerate(): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Array(9).fill(0), 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(new Array(9).fill(1), 3));
  return geo;
}

const geometries = new Map<string, THREE.BufferGeometry>();
let revision = 0;

if (typeof window !== 'undefined') {
  registerDeferredPreload(() =>
    loadGltf(WOOD_TREE_KIT_URL)
      .then((gltf) => {
        gltf.scene.updateMatrixWorld(true);
        const mats = woodTreeMaterials();
        for (const tier of [1, 2, 3] as const) {
          for (const piece of ['tree', 'stump'] as const) {
            const name = piece === 'tree' ? MODEL_NAMES[tier] : `${MODEL_NAMES[tier]}_stump`;
            const node = gltf.scene.getObjectByName(name);
            const geometry = node ? bakeNode(node, tier, mats) : null;
            if (geometry) geometries.set(`${tier}:${piece}`, geometry);
          }
        }
        releaseGltf(WOOD_TREE_KIT_URL);
        revision++;
      })
      // A kit must never fail world entry: the trees keep their stand-ins.
      .catch(() => undefined),
  );
}

/**
 * One piece as one geometry: every mesh under the node with its transform baked in,
 * reduced to the four attributes the materials read, one group per material in the
 * order of the material list. The first sheet each graded material meets becomes its
 * map (same program: only the sampled texture changes).
 */
function bakeNode(
  node: THREE.Object3D,
  tier: WoodTier,
  mats: readonly THREE.Material[],
): THREE.BufferGeometry | null {
  const byGroup = new Map<number, THREE.BufferGeometry[]>();
  node.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    const srcMat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as
      | THREE.MeshStandardMaterial
      | undefined;
    const group = woodGroupOf(srcMat?.name ?? '', tier);
    const src = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
    const count = src.getAttribute('position').count;
    // Plain floats FIRST: meshopt ships quantized attributes, and baking a transform
    // into those in place would clamp the tree to the unit cube.
    const part = new THREE.BufferGeometry();
    part.setAttribute('position', toFloat(src.getAttribute('position'), 3));
    part.setAttribute('normal', toFloat(src.getAttribute('normal'), 3));
    part.setAttribute('color', toFloat(src.getAttribute('color'), 3, count));
    part.setAttribute('uv', toFloat(src.getAttribute('uv'), 2, count));
    part.applyMatrix4(mesh.matrixWorld);
    const target = mats[group] as THREE.MeshLambertMaterial;
    const placeholder = placeholders.get(target);
    if (placeholder && srcMat?.map) {
      target.map = srcMat.map;
      sheets.set(group, srcMat.map);
      placeholder.dispose();
      placeholders.delete(target);
    }
    byGroup.set(group, [...(byGroup.get(group) ?? []), part]);
  });
  const order = [...byGroup.keys()].sort((a, b) => a - b);
  const merged = order.map((g) => mergeGeometries(byGroup.get(g) ?? [], false));
  if (merged.length === 0 || merged.some((m) => !m)) return null;
  const out = mergeGeometries(merged as THREE.BufferGeometry[], true);
  if (!out) return null;
  out.groups.forEach((g, i) => {
    g.materialIndex = order[i];
  });
  out.computeBoundingSphere();
  return out;
}

/** Any (possibly quantized, normalized, interleaved) attribute as plain floats; a
 *  missing one becomes white (colour) or zero (uv). */
function toFloat(
  attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined,
  size: number,
  count = attr?.count ?? 0,
): THREE.BufferAttribute {
  const out = new Float32Array(count * size);
  if (!attr) {
    if (size === 3) out.fill(1);
    return new THREE.BufferAttribute(out, size);
  }
  for (let i = 0; i < count; i++)
    for (let j = 0; j < size; j++) out[i * size + j] = attr.getComponent(i, j);
  return new THREE.BufferAttribute(out, size);
}

/** Moves once, when the kit lands: the trees swap to it then. */
export function woodTreeKitRevision(): number {
  return revision;
}

/** The kit's geometry for this piece, or null until it lands. */
export function woodTreeKitGeometry(
  tier: WoodTier,
  piece: WoodTreePiece,
): THREE.BufferGeometry | null {
  return geometries.get(`${tier}:${piece}`) ?? null;
}
