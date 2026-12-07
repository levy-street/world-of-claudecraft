import * as THREE from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { setDitherFadeEnabledForTest } from '../src/render/occluder_dither_fade';
import { applyOccluderFade, occluderFadeMat } from '../src/render/occluder_fade';
import { stepOccluderFade } from '../src/render/occluder_fade_core';
import { buildOccluderFadeTwin } from '../src/render/occluder_fade_gate';
import {
  occluderGhostVariantKey,
  wearsGhostInkMark,
} from '../src/render/occluder_ghost_variant_key';

// These suites pin the BLENDED arm (the transparent twin and its gate); the
// dithered arm has its own suite, tests/occluder_dither_fade.test.ts.
beforeEach(() => setDitherFadeEnabledForTest(false));

describe('occluder fade material application', () => {
  it('drives the visible material to the literal ghost alpha and restores authored state', () => {
    const material = new THREE.MeshStandardMaterial({
      opacity: 0.75,
      transparent: false,
      depthWrite: false,
    });
    const fade = occluderFadeMat(
      material,
      new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material),
    );
    const opaqueVersion = material.version;

    const alpha = stepOccluderFade(1, true, 1 / 60);
    expect(alpha).toBe(0.2);
    applyOccluderFade([fade], alpha);

    expect(material.transparent).toBe(true);
    expect(material.opacity).toBeCloseTo(0.75 * 0.2);
    expect(material.depthWrite).toBe(true);
    expect(material.version).toBeGreaterThan(opaqueVersion);

    const fadedVersion = material.version;
    applyOccluderFade([fade], 1);
    expect(material.transparent).toBe(false);
    expect(material.opacity).toBe(0.75);
    expect(material.depthWrite).toBe(false);
    expect(material.version).toBeGreaterThan(fadedVersion);
  });

  it('marks a ghost in the colour target, keeps its depth, and restores the authored blend', () => {
    // The ink outline reads scene depth, and a ghost keeps writing it (a set
    // piece's veil depends on that), so while it is faded the ghost writes zero
    // into the target's alpha and the ink skips the pixel (occluder_fade.ts,
    // GHOST INK MARK; post_cel_ink_glsl.ts reads it).
    const material = new THREE.MeshStandardMaterial({ depthWrite: true });
    const fade = occluderFadeMat(
      material,
      new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material),
    );
    applyOccluderFade([fade], 0.2);
    expect(material.depthWrite).toBe(true);
    expect(material.blending).toBe(THREE.CustomBlending);
    // the colour blends exactly as normal blending does
    expect(material.blendSrc).toBe(THREE.SrcAlphaFactor);
    expect(material.blendDst).toBe(THREE.OneMinusSrcAlphaFactor);
    // and the alpha channel is written as zero
    expect(material.blendSrcAlpha).toBe(THREE.ZeroFactor);
    expect(material.blendDstAlpha).toBe(THREE.ZeroFactor);

    applyOccluderFade([fade], 1);
    expect(material.blending).toBe(THREE.NormalBlending);
    expect(material.blendSrcAlpha).toBeNull();
    expect(material.blendDstAlpha).toBeNull();
    expect(material.transparent).toBe(false);
  });

  it('gives the pre-linked twin the same mark, and keys the marked ghost as the same variant', () => {
    // The twin stands in for the faded material: one that differed from it in
    // its blend would not be the material the first live fade draws.
    const material = new THREE.MeshStandardMaterial();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
    const fade = occluderFadeMat(material, mesh);
    const target = { material, geometry: mesh.geometry, instanced: false, instanceColor: false };
    const atRest = occluderGhostVariantKey(target);
    const twin = buildOccluderFadeTwin(target, 'test').material as THREE.Material;
    applyOccluderFade([fade], 0.2);
    expect(wearsGhostInkMark(material)).toBe(true);
    expect(wearsGhostInkMark(twin)).toBe(true);
    expect(twin.blending).toBe(material.blending);
    expect(twin.blendSrcAlpha).toBe(material.blendSrcAlpha);
    // the mark is a ghost's own blend, not a second variant of it
    expect(occluderGhostVariantKey(target)).toBe(atRest);
    applyOccluderFade([fade], 1);
    expect(wearsGhostInkMark(material)).toBe(false);
    expect(occluderGhostVariantKey(target)).toBe(atRest);
  });

  it('leaves a material that is not on plain normal blending on its own blend', () => {
    const flame = new THREE.MeshBasicMaterial({
      blending: THREE.AdditiveBlending,
      transparent: true,
    });
    const fade = occluderFadeMat(flame, new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), flame));
    applyOccluderFade([fade], 0.2);
    expect(flame.blending).toBe(THREE.AdditiveBlending);
    applyOccluderFade([fade], 1);
    expect(flame.blending).toBe(THREE.AdditiveBlending);
  });

  it('keeps a double-sided structure on one pass, so its fade links one twin', () => {
    // three draws a transparent DoubleSide material as a back-face pass and a
    // front-face pass, each with its own program. The fade writes depth, so one
    // pass draws the same ghost; the twin is cloned from the record's material
    // and must inherit the opt-out, or the prewarm would still link both.
    const material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
    expect(material.forceSinglePass).toBe(false);
    occluderFadeMat(material, mesh);
    expect(material.forceSinglePass).toBe(true);

    const twin = buildOccluderFadeTwin(
      { material, geometry: mesh.geometry, instanced: false, instanceColor: false },
      'ghost-fade-prewarm',
    );
    const twinMaterial = twin.material as THREE.Material;
    expect(twinMaterial.transparent).toBe(true);
    expect(twinMaterial.side).toBe(THREE.DoubleSide);
    expect(twinMaterial.forceSinglePass).toBe(true);
  });

  it('leaves an authored transparent material on its two face passes', () => {
    // A window pane draws transparent all the time, not only while it ghosts.
    const pane = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, transparent: true });
    occluderFadeMat(pane, new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), pane));
    expect(pane.forceSinglePass).toBe(false);
  });
});
