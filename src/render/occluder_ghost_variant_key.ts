// The identity model of a camera-ghost program, shared by the fade records
// (occluder_fade.ts), the boot prewarm (occluder_ghost_prewarm.ts) and the fade
// gate (occluder_fade_gate.ts), plus the userData markers those three read.
// Kept apart from all of them so the fade side and the prewarm side import one
// neutral module instead of each other.
import type * as THREE from 'three';
import {
  AddEquation,
  CustomBlending,
  NormalBlending,
  OneMinusSrcAlphaFactor,
  SrcAlphaFactor,
  ZeroFactor,
} from 'three';

// THE GHOST INK MARK. A camera ghost keeps writing depth (occluder_fade.ts
// applyOccluderFade says why; a set piece's veil depends on it), and the ink
// outline reads scene depth (post_cel_ink_glsl.ts), so a wall a fifth visible
// was outlined along every edge and crease at full strength: thin dark polygon
// lines hanging in the air (the Veiled Hollow's shrine, 2026-11-24, the lowest
// still on the zone audit). So the ghost says where it is: while faded it
// blends its COLOUR exactly as normal blending does and writes ZERO into the
// colour target's alpha, which every opaque surface leaves at one, and the ink
// skips a pixel so marked. The dithered arms write the same zero from their
// own hooks (occluder_dither_fade.ts ghostInkMarkGlsl).
//
// It lives here because the live fade AND every pre-linked twin of it must
// wear it alike: a twin that differed from the fade it stands in for would be
// a different material to anything that compares the two, which is the one
// thing the twin exists not to be. three keys a program on `blending` only
// through its `opaque` bit, and a ghost is never opaque, so the mark links no
// new program.

/** Whether a material can wear the mark: only one on plain normal blending (a
 *  flame or a glow keeps the blend it was authored with and goes unmarked). */
export function takesGhostInkMark(material: THREE.Material): boolean {
  return material.blending === NormalBlending || wearsGhostInkMark(material);
}

/** True while a material blends with the mark. */
export function wearsGhostInkMark(material: THREE.Material): boolean {
  return (
    material.blending === CustomBlending &&
    material.blendSrc === SrcAlphaFactor &&
    material.blendDst === OneMinusSrcAlphaFactor &&
    material.blendSrcAlpha === ZeroFactor &&
    material.blendDstAlpha === ZeroFactor
  );
}

/** Put a faded (transparent) material on the mark's blend. */
export function applyGhostInkMark(material: THREE.Material): void {
  material.blending = CustomBlending;
  material.blendSrc = SrcAlphaFactor;
  material.blendDst = OneMinusSrcAlphaFactor;
  material.blendEquation = AddEquation;
  material.blendSrcAlpha = ZeroFactor;
  material.blendDstAlpha = ZeroFactor;
  material.blendEquationAlpha = AddEquation;
}

/**
 * userData marker every ghost material carries. It is what makes the boot
 * prewarm of the TRANSPARENT variants (occluder_ghost_prewarm.ts) complete by
 * construction: a registry that has to be fed separately gets forgotten by the
 * next hideable call site, while a material that skipped this constructor
 * cannot fade at all.
 */
const GHOST_MARKER = 'wocOccluderGhost';

/** userData marker on a twin, so a later scan never shadows a shadow. */
const TWIN_MARKER = 'wocOccluderGhostPrewarm';

type MarkedUserData = { [GHOST_MARKER]?: boolean; [TWIN_MARKER]?: boolean };

export function markOccluderGhostMaterial(mat: THREE.Material): void {
  (mat.userData as MarkedUserData)[GHOST_MARKER] = true;
}

/** True for a material some hideable registry handed to `occluderFadeMat`. */
export function isOccluderGhostMaterial(mat: THREE.Material): boolean {
  return (mat.userData as MarkedUserData)[GHOST_MARKER] === true;
}

/** Drop the marker from a clone of a ghost material (clone() copies userData). */
export function clearOccluderGhostMarker(mat: THREE.Material): void {
  delete (mat.userData as MarkedUserData)[GHOST_MARKER];
}

export function markOccluderGhostTwin(mat: THREE.Material): void {
  (mat.userData as MarkedUserData)[TWIN_MARKER] = true;
}

/** True for a hidden twin the prewarm or the fade gate minted. */
export function isOccluderGhostTwin(mat: THREE.Material): boolean {
  return (mat.userData as MarkedUserData)[TWIN_MARKER] === true;
}

/** One ghost material plus the program-key context of the mesh wearing it. */
export interface OccluderGhostTarget {
  material: THREE.Material;
  geometry: THREE.BufferGeometry;
  instanced: boolean;
  instanceColor: boolean;
}

/** The program-key context of one mesh, read the way the live scan reads it. */
export function occluderGhostTargetOf(
  material: THREE.Material,
  mesh: THREE.Mesh,
): OccluderGhostTarget {
  const instanced = (mesh as THREE.Mesh & { isInstancedMesh?: boolean }).isInstancedMesh === true;
  return {
    material,
    geometry: mesh.geometry,
    instanced,
    instanceColor:
      instanced && (mesh as THREE.Mesh & { instanceColor?: unknown }).instanceColor != null,
  };
}

/**
 * Texture slots three folds into the program cache key. Only PRESENCE and the
 * uv channel matter (`<slot>Uv` in WebGLPrograms.getParameters); which image is
 * bound never does, which is why a whole town of recoloured, re-atlased kit
 * sheets collapses onto a handful of programs.
 */
const MAP_SLOTS = [
  'map',
  'aoMap',
  'lightMap',
  'bumpMap',
  'normalMap',
  'displacementMap',
  'emissiveMap',
  'metalnessMap',
  'roughnessMap',
  'anisotropyMap',
  'clearcoatMap',
  'clearcoatNormalMap',
  'clearcoatRoughnessMap',
  'iridescenceMap',
  'iridescenceThicknessMap',
  'sheenColorMap',
  'sheenRoughnessMap',
  'specularMap',
  'specularColorMap',
  'specularIntensityMap',
  'transmissionMap',
  'thicknessMap',
  'alphaMap',
  'gradientMap',
  'matcap',
  'envMap',
] as const;

/**
 * The identity of the program a faded twin of `target` would link.
 *
 * The hideable registries clone their materials PER STRUCTURE (a fade must not
 * bleed across buildings), so a town is thousands of ghost materials over a few
 * dozen programs; staging a twin each cost a measured 2.4s of extra boot
 * compile to link 38 of them. This models the inputs three keys on so the group
 * carries one twin per program instead.
 *
 * It errs toward SPLITTING: raw values go in rather than the derived booleans,
 * because an extra twin is one redundant cache hit while a wrong merge silently
 * drops a variant back onto the first live fade.
 */
export function occluderGhostVariantKey(
  target: OccluderGhostTarget,
  customProgramCacheKey: string = target.material.customProgramCacheKey(),
): string {
  const material = target.material as THREE.MeshPhysicalMaterial & Record<string, unknown>;
  const parts: unknown[] = [
    material.type,
    customProgramCacheKey,
    JSON.stringify(material.defines ?? null),
    material.side,
    // the ghost ink mark is a ghost's own blend, not a second variant of it
    wearsGhostInkMark(target.material) ? NormalBlending : material.blending,
    material.premultipliedAlpha,
    material.forceSinglePass,
    material.alphaTest,
    material.alphaHash,
    material.alphaToCoverage,
    material.vertexColors,
    material.flatShading,
    material.fog,
    material.dithering,
    material.depthPacking,
    material.combine,
    material.normalMapType,
    material.clearcoat,
    material.iridescence,
    material.anisotropy,
    material.transmission,
    material.sheen,
    material.dispersion,
  ];
  for (const slot of MAP_SLOTS) {
    const texture = material[slot] as THREE.Texture | null | undefined;
    parts.push(texture ? `${slot}:${texture.channel ?? 0}:${texture.mapping ?? 0}` : '');
  }
  parts.push(occluderGhostMeshVariant(target));
  return parts.join('|');
}

/**
 * The MESH half of the identity: the geometry attributes and the instancing
 * flags three keys on. Two meshes wearing one material draw two programs when
 * this differs, which is why a fade record is minted per (material, mesh
 * variant) rather than per material.
 */
export function occluderGhostMeshVariant(target: OccluderGhostTarget): string {
  const geometry = target.geometry;
  const color = geometry.getAttribute('color');
  return [
    geometry.getAttribute('tangent') ? 'tangent' : '',
    color ? `color${color.itemSize}` : '',
    geometry.morphAttributes.position?.length ?? 0,
    geometry.morphAttributes.normal?.length ?? 0,
    geometry.morphAttributes.color?.length ?? 0,
    target.instanced ? 'instanced' : '',
    target.instanceColor ? 'instanceColor' : '',
  ].join('|');
}
