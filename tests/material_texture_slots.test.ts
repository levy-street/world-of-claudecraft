// The material texture-slot walk (material_texture_slots.ts): the one slot
// list the renderer's texture prewarm and boot scene collection share, and
// the visible-only contract of the object walk (the boot collection mirrors
// what the initial frame draws; a live entity view is walked in full).

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  collectObjectTextures,
  MATERIAL_HOOK_TEXTURE_KEY,
  MATERIAL_TEXTURE_KEYS,
  materialSlotTextures,
} from '../src/render/material_texture_slots';

describe('material texture slots', () => {
  it('names every built-in map slot once', () => {
    expect([...MATERIAL_TEXTURE_KEYS].sort()).toEqual(
      [
        'alphaMap',
        'aoMap',
        'bumpMap',
        'displacementMap',
        'emissiveMap',
        'envMap',
        'gradientMap',
        'lightMap',
        'map',
        'metalnessMap',
        'normalMap',
        'roughnessMap',
        'specularMap',
      ].sort(),
    );
    expect(new Set(MATERIAL_TEXTURE_KEYS).size).toBe(MATERIAL_TEXTURE_KEYS.length);
  });

  it('reads only the bound slots of a material', () => {
    const map = new THREE.Texture();
    const normalMap = new THREE.Texture();
    const material = new THREE.MeshStandardMaterial({ map, normalMap });
    expect(materialSlotTextures(material)).toEqual([map, normalMap]);
    expect(materialSlotTextures(new THREE.MeshBasicMaterial())).toEqual([]);
  });

  it("reads a material's hook texture beside its slots, and nothing else it holds", () => {
    // guards: a texture a compile hook binds as a uniform sits in no slot, so without this
    // the boot and zone uploads skip it and it lands inside the first drawn frame
    const map = new THREE.Texture();
    const bound = new THREE.Texture();
    const material = new THREE.MeshStandardMaterial({ map });
    const held = material as unknown as Record<string, unknown>;
    held[MATERIAL_HOOK_TEXTURE_KEY] = bound;
    expect(MATERIAL_HOOK_TEXTURE_KEY).toBe('hookTexture');
    expect(materialSlotTextures(material)).toEqual([map, bound]);
    // any other property is not a slot, and a value that is no texture is not uploaded
    held.someOtherTexture = new THREE.Texture();
    held[MATERIAL_HOOK_TEXTURE_KEY] = { isTexture: false };
    expect(materialSlotTextures(material)).toEqual([map]);
    held[MATERIAL_HOOK_TEXTURE_KEY] = null;
    expect(materialSlotTextures(material)).toEqual([map]);
    // through a subtree walk too
    held[MATERIAL_HOOK_TEXTURE_KEY] = bound;
    const root = new THREE.Mesh(new THREE.BufferGeometry(), material);
    expect(new Set(collectObjectTextures(root, true))).toEqual(new Set([map, bound]));
  });

  it('collects across a subtree, deduplicated, and skips hidden subtrees only when asked', () => {
    const shared = new THREE.Texture();
    const hiddenOnly = new THREE.Texture();
    const root = new THREE.Group();
    const a = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshStandardMaterial({ map: shared }),
    );
    const b = new THREE.Mesh(new THREE.BufferGeometry(), [
      new THREE.MeshStandardMaterial({ map: shared }),
      new THREE.MeshStandardMaterial({ emissiveMap: hiddenOnly }),
    ]);
    const hidden = new THREE.Group();
    hidden.visible = false;
    hidden.add(b);
    root.add(a, hidden);

    expect([...collectObjectTextures(root, true)]).toEqual([shared]);
    expect(new Set(collectObjectTextures(root, false))).toEqual(new Set([shared, hiddenOnly]));
    // traverseVisible skips a hidden ROOT too: the boot collection of a
    // hidden group yields nothing, the full walk still everything.
    root.visible = false;
    expect([...collectObjectTextures(root, true)]).toEqual([]);
    expect(new Set(collectObjectTextures(root, false))).toEqual(new Set([shared, hiddenOnly]));
    root.visible = true;
    // An existing set accumulates instead of being replaced.
    const into = new Set<THREE.Texture>([hiddenOnly]);
    expect(collectObjectTextures(root, true, into)).toBe(into);
    expect(into).toEqual(new Set([hiddenOnly, shared]));
  });

  it('skips staged prewarm subtrees during visibleOnly boot collection', () => {
    const visibleTex = new THREE.Texture();
    const prewarmCategoryTex = new THREE.Texture();
    const prewarmNamedTex = new THREE.Texture();
    const root = new THREE.Group();
    root.add(
      new THREE.Mesh(
        new THREE.BufferGeometry(),
        new THREE.MeshStandardMaterial({ map: visibleTex }),
      ),
    );
    const catGroup = new THREE.Group();
    catGroup.userData.renderCategory = 'prewarm';
    catGroup.add(
      new THREE.Mesh(
        new THREE.BufferGeometry(),
        new THREE.MeshStandardMaterial({ map: prewarmCategoryTex }),
      ),
    );
    const namedGroup = new THREE.Group();
    namedGroup.name = 'dungeon-material-prewarm';
    namedGroup.add(
      new THREE.Mesh(
        new THREE.BufferGeometry(),
        new THREE.MeshStandardMaterial({ map: prewarmNamedTex }),
      ),
    );
    root.add(catGroup, namedGroup);

    expect([...collectObjectTextures(root, true)]).toEqual([visibleTex]);
    expect(new Set(collectObjectTextures(root, false))).toEqual(
      new Set([visibleTex, prewarmCategoryTex, prewarmNamedTex]),
    );
  });
});
