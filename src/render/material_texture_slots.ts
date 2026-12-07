// The named texture slots of three's built-in materials and the collectors
// that walk them: the shared vocabulary of the renderer's texture prewarm
// (upload the maps a material will sample before its first draw) and of the
// boot scene texture collection. Kept beside the material types it reads
// (renderer_diagnostics.ts) and free of renderer state, so the walk is
// Node-testable and the two renderer callers share ONE slot list.

import type * as THREE from 'three';
import type { RenderableDiagnosticObject } from './render_diagnostics';
import type { TextureBackedMaterial, TextureMaterialKey } from './renderer_diagnostics';

export const MATERIAL_TEXTURE_KEYS: readonly TextureMaterialKey[] = [
  'map',
  'alphaMap',
  'aoMap',
  'bumpMap',
  'displacementMap',
  'emissiveMap',
  'envMap',
  'lightMap',
  'metalnessMap',
  'normalMap',
  'roughnessMap',
  'specularMap',
  'gradientMap',
];

/**
 * A texture a material's compile hook binds as a uniform sits in none of three's
 * slots, so a slot walk never uploads it and it lands inside the material's
 * first drawn frame (the trap worn_stone.ts and canopy_detail.ts answer with a
 * boot list of their own). A producer whose hook-bound texture is made at
 * runtime keeps it on the material under this own property as well, one texture
 * a material: this walk reads it beside the slots, and texture_prewarm.ts
 * collectPrewarmTextures, which reads every own property, finds it too.
 */
export const MATERIAL_HOOK_TEXTURE_KEY = 'hookTexture';

/** Every texture bound in one material's named slots (unset slots skipped),
 *  then the one its compile hook binds, if it keeps one
 *  (MATERIAL_HOOK_TEXTURE_KEY). */
export function materialSlotTextures(material: THREE.Material): THREE.Texture[] {
  const textureMaterial = material as TextureBackedMaterial;
  const textures: THREE.Texture[] = [];
  for (const key of MATERIAL_TEXTURE_KEYS) {
    const texture = textureMaterial[key];
    if (texture) textures.push(texture);
  }
  const hook = (material as unknown as Record<string, unknown>)[MATERIAL_HOOK_TEXTURE_KEY];
  if (hook && (hook as THREE.Texture).isTexture === true) textures.push(hook as THREE.Texture);
  return textures;
}

function isStagedPrewarmSubtree(node: THREE.Object3D): boolean {
  return node.userData?.renderCategory === 'prewarm' || node.name.endsWith('-prewarm');
}

/**
 * Collect the slot textures of every material under `obj` into `textures`
 * (deduplicated by the Set). `visibleOnly` walks visible nodes while skipping
 * staged prewarm subtrees (`userData.renderCategory === 'prewarm'` or
 * `*-prewarm`), so the boot scene collection mirrors what the initial frame
 * will draw even while shader-compile prewarm roots are temporarily shown.
 */
export function collectObjectTextures(
  obj: THREE.Object3D,
  visibleOnly: boolean,
  textures = new Set<THREE.Texture>(),
): Set<THREE.Texture> {
  const collect = (child: THREE.Object3D): void => {
    const renderable = child as RenderableDiagnosticObject;
    const materials = Array.isArray(renderable.material)
      ? renderable.material
      : renderable.material
        ? [renderable.material]
        : [];
    for (const material of materials) {
      for (const texture of materialSlotTextures(material)) textures.add(texture);
    }
  };
  if (visibleOnly) {
    const walkVisible = (node: THREE.Object3D): void => {
      if (!node.visible || isStagedPrewarmSubtree(node)) return;
      collect(node);
      for (const child of node.children) walkVisible(child);
    };
    walkVisible(obj);
  } else {
    obj.traverse(collect);
  }
  return textures;
}
