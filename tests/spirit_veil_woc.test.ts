import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  createSpiritVeilMaterial,
  SpiritVeilRig,
  spiritVeilDepthMaterial,
  spiritVeilPaletteOf,
} from '../src/render/characters/ghost_veil';
import {
  attachSpiritVeilWocStandIn,
  spiritVeilWocLayer,
} from '../src/render/characters/spirit_veil_woc';
import {
  attachWocHeadMergedTint,
  attachWocHeadTint,
  registerWocSkinMask,
  setWocHeadTint,
} from '../src/render/characters/woc_head_tint';
import { cloneMaterialWithHooks } from '../src/render/material_clone_hooks';

function compile(material: THREE.Material) {
  const shader = {
    uniforms: {} as Record<string, { value: unknown }>,
    vertexShader: THREE.ShaderLib.basic.vertexShader,
    fragmentShader: THREE.ShaderLib.basic.fragmentShader,
  };
  material.onBeforeCompile(shader as never, {} as never);
  return shader;
}

describe('WOC albedo in the spirit veil', () => {
  it('shares live tint uniforms without multiplying source colour twice or changing programs', () => {
    const source = new THREE.MeshStandardMaterial({ color: 0x804020 });
    const tint = attachWocHeadTint(source, 'hair', [0.2, 0.1, 0.05]);
    const veil = createSpiritVeilMaterial(source, 'march');
    const key = veil.customProgramCacheKey();
    const shader = compile(veil);
    expect(veil.color).toEqual(source.color);
    expect(shader.uniforms.uVeilSrcColor.value).toEqual(new THREE.Color(1, 1, 1));
    expect(shader.uniforms.uWocHtTint).toBe(tint.tint);
    setWocHeadTint(tint, [0.1, 0.5, 0.9]);
    expect(shader.uniforms.uWocHtTint.value).toEqual(new THREE.Vector3(0.1, 0.5, 0.9));
    expect(veil.customProgramCacheKey()).toBe(key);
  });

  it("keeps a race face's own skin band through the veil and an effect clone, on the same program", () => {
    const source = new THREE.MeshStandardMaterial({ color: 0xffffff });
    const tint = attachWocHeadTint(source, 'skin', [0.1, 0.09, 0.02], undefined, [45, 65]);
    // the veil draws the face's skin in its own band, through the very uniforms it shares
    const veil = createSpiritVeilMaterial(source, 'march');
    const shader = compile(veil);
    expect(shader.uniforms.uWocHtBand).toBe(tint.band);
    expect((shader.uniforms.uWocHtBand.value as THREE.Vector2).toArray()).toEqual([45, 65]);
    // ...linking the program the default-band stand-in links (the band is a value, not a key)
    const standIn = new THREE.MeshStandardMaterial({ color: 0xffffff });
    attachSpiritVeilWocStandIn(standIn, 'skin');
    expect(createSpiritVeilMaterial(standIn, 'march').customProgramCacheKey()).toBe(
      veil.customProgramCacheKey(),
    );
    // an effect clone (a buff glow, a form tint) shares them too
    const clone = cloneMaterialWithHooks(source);
    expect(compile(clone).uniforms.uWocHtBand).toBe(tint.band);
  });

  it('links for every tint layer the very program the veil of that layer draws', () => {
    // guards: the boot entry links one stand-in per family tuple and records the tuple as
    // linked. A layer whose stand-in wears another program (a race body's masked skin
    // prepared as a head piece's skin) leaves the real one to link on the frame a ghost
    // appears
    const layers = [
      { role: 'skin', surface: undefined, layer: 'skin' },
      { role: 'skin', surface: 'suit', layer: 'skin_suit' },
      { role: 'skin', surface: 'body', layer: 'skin_body' },
      { role: 'eye', surface: undefined, layer: 'eye' },
      { role: 'hair', surface: undefined, layer: 'hair' },
      { role: 'brow', surface: undefined, layer: 'brow' },
    ] as const;
    const keys = new Set<string>();
    for (const { role, surface, layer } of layers) {
      const map = new THREE.Texture();
      // a race body's map has a skin mask registered; no other layer reads one
      if (surface === 'body') {
        registerWocSkinMask(map, new THREE.DataTexture(new Uint8Array([255]), 1, 1));
      }
      const source = new THREE.MeshStandardMaterial({ map });
      attachWocHeadTint(source, role, [0.3, 0.2, 0.1], surface);
      expect(spiritVeilWocLayer(source), layer).toBe(layer);
      const drawn = createSpiritVeilMaterial(source, 'march');
      const standIn = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
      attachSpiritVeilWocStandIn(standIn, layer);
      expect(spiritVeilWocLayer(standIn), layer).toBe(layer);
      const prepared = createSpiritVeilMaterial(standIn, 'march');
      expect(prepared.customProgramCacheKey(), layer).toBe(drawn.customProgramCacheKey());
      expect(compile(prepared).fragmentShader, layer).toBe(compile(drawn).fragmentShader);
      keys.add(drawn.customProgramCacheKey());
    }
    // six layers, six programs: none stands in for another
    expect(keys.size).toBe(layers.length);
  });

  it('preserves grouped far-head discard, palette changes and owned-depth disposal', () => {
    const body = new THREE.MeshStandardMaterial();
    const head = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
    const slots = attachWocHeadMergedTint(head, true);
    const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.Material[]>(new THREE.BoxGeometry(), [
      createSpiritVeilMaterial(body, 'march'),
      createSpiritVeilMaterial(head, 'march'),
    ]);
    const rig = new SpiritVeilRig();
    rig.sync([mesh], []);
    const sibling = mesh.getObjectByName('spirit_veil_depth') as THREE.Mesh;
    const depths = sibling.material as THREE.MeshBasicMaterial[];
    expect(depths).toHaveLength(2);
    expect(depths[0]).toBe(spiritVeilDepthMaterial('depth:r:0', 'march'));
    const shader = compile(depths[1]);
    expect(shader.uniforms.uWocHmSurf).toBe(slots.surf);
    expect(shader.fragmentShader).toContain('!gl_FrontFacing) discard');
    const colorShader = compile(mesh.material[1]);
    expect(colorShader.fragmentShader).not.toContain('totalEmissiveRadiance');
    expect(colorShader.uniforms.uWocHmSurf).toBe(slots.surf);
    rig.sync([mesh], []);
    expect(sibling.material).toBe(depths);
    const disposeOwned = vi.fn();
    const disposeShared = vi.fn();
    depths[1].addEventListener('dispose', disposeOwned);
    depths[0].addEventListener('dispose', disposeShared);
    const previous = mesh.material;
    mesh.material = [
      createSpiritVeilMaterial(body, 'wolf'),
      createSpiritVeilMaterial(head, 'wolf'),
    ];
    rig.sync([mesh], []);
    const next = sibling.material as THREE.MeshBasicMaterial[];
    expect(next).not.toBe(depths);
    expect(next.map(spiritVeilPaletteOf)).toEqual(['wolf', 'wolf']);
    expect(compile(next[1]).uniforms.uWocHmSurf).toBe(slots.surf);
    previous[1].dispose();
    previous[1].dispose();
    expect(disposeOwned).toHaveBeenCalledTimes(1);
    expect(disposeShared).not.toHaveBeenCalled();
    mesh.material = [body, head];
    rig.sync([mesh], []);
    expect(sibling.parent).toBeNull();
  });
});
