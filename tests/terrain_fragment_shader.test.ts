// @vitest-environment jsdom
//
// The splat material packs its six albedo photos through a 2D canvas
// (buildSplatAlbedoArray), so compiling it needs a document. Without this
// docblock the whole suite errors out in the default Node env before a single
// pin runs, which is how it was sitting: every assertion below was reporting
// nothing at all. jsdom stays scoped to this file per tests/CLAUDE.md.
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { sharedUniforms } from '../src/render/gfx';

interface FakeShader {
  uniforms: Record<string, THREE.IUniform>;
  vertexShader: string;
  fragmentShader: string;
}

let material: THREE.MeshStandardMaterial;
let vertexShader = '';
let fragmentShader = '';
let finishChunkGeometry: typeof import('../src/render/terrain').terrainInternalsForTest.finishChunkGeometry;

function braceDepthAt(source: string, offset: number): number {
  let depth = 0;
  for (let i = 0; i < offset; i++) {
    if (source[i] === '{') depth++;
    if (source[i] === '}') depth--;
  }
  return depth;
}

async function compileTerrainShader(preset: string, nightLights = false): Promise<FakeShader> {
  vi.resetModules();
  vi.stubGlobal('location', { search: `?gfx=${preset}` });
  if (nightLights) (await import('../src/render/night_light_field')).ensureNightLightField();
  const { terrainInternalsForTest } = await import('../src/render/terrain');
  const shader: FakeShader = {
    uniforms: {},
    vertexShader: THREE.ShaderLib.physical.vertexShader,
    fragmentShader: THREE.ShaderLib.physical.fragmentShader,
  };
  terrainInternalsForTest
    .createSplatMaterial()
    .onBeforeCompile(
      shader as unknown as THREE.WebGLProgramParametersWithUniforms,
      null as unknown as THREE.WebGLRenderer,
    );
  return shader;
}

beforeAll(async () => {
  vi.doMock('../src/render/assets/loader', () => ({
    loadTexture: () => Promise.resolve(new THREE.Texture()),
  }));
  vi.doMock('../src/render/assets/preload', () => ({
    registerPreload: () => undefined,
    registerDeferredPreload: () => undefined,
  }));
  vi.doMock('../src/render/textures', () => ({
    groundDetailTexture: () => new THREE.Texture(),
    groundSplatMaps: () => ({}),
    macroNoiseTexture: () => new THREE.Texture(),
  }));

  const shader = await compileTerrainShader('insane');
  const { terrainInternalsForTest } = await import('../src/render/terrain');
  material = terrainInternalsForTest.createSplatMaterial();
  finishChunkGeometry = terrainInternalsForTest.finishChunkGeometry;
  vertexShader = shader.vertexShader;
  fragmentShader = shader.fragmentShader;
}, 30_000);

afterAll(() => {
  vi.unstubAllGlobals();
  vi.doUnmock('../src/render/assets/loader');
  vi.doUnmock('../src/render/assets/preload');
  vi.doUnmock('../src/render/textures');
});

describe('insane terrain fragment shader', () => {
  it('culls only chunk-uniform absent splat and extra layers', () => {
    expect(vertexShader).toContain('attribute float aTerrainPresenceMask;');
    expect(vertexShader).toContain(
      `vTerrainSplatPresence = mod(
          floor(vec4(aTerrainPresenceMask) / vec4(1.0, 2.0, 4.0, 8.0)), 2.0);`,
    );
    expect(vertexShader).toContain(
      `vTerrainExtraPresence = mod(
          floor(vec2(aTerrainPresenceMask) / vec2(16.0, 32.0)), 2.0);`,
    );
    expect(fragmentShader).toContain('flat varying vec4 vTerrainSplatPresence;');
    expect(fragmentShader).toContain('flat varying vec2 vTerrainExtraPresence;');
    expect(fragmentShader).toContain(
      'if ( vTerrainSplatPresence.x > 0.5 || vTerrainSplatPresence.w > 0.5 )',
    );
    expect(fragmentShader).toContain('if ( vTerrainSplatPresence.y > 0.5 )');
    expect(fragmentShader).toContain('if ( vTerrainSplatPresence.z > 0.5 )');
    expect(fragmentShader).toContain('if ( wocHasGrass ) {');
    expect(fragmentShader).toContain('if ( wocHasDirt ) {');
    expect(fragmentShader).toContain('if ( wocHasRock ) {');
    expect(fragmentShader).toContain('if ( wocHasSand )');
    expect(fragmentShader).toContain('if ( wocHasMud )');
    expect(fragmentShader).toContain('if ( wocHasSnow )');
    expect(fragmentShader).toContain(
      `if ( wocHasGrass || wocHasRock )
          macro2 = texture2D(uMacro, vWPos.xz * 0.0045 + 0.37).r;`,
    );
    // The presence-mask cull composes with the detail-distance fade: the
    // fine octave taps skip both when a layer is chunk-uniform absent AND
    // past the wocDetailFade band where their maps have mipped flat.
    expect(fragmentShader).toContain(
      `if ( (wocHasDirt || wocHasRock) && wocNearDetail )
          fineHard = WOC_NRM(tuv * 2.4, WOC_N_ROCK).xy * 2.0 - 1.0;`,
    );
  });

  it('stores independent packed presence masks on consecutive chunk geometries', () => {
    const common = {
      positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 0, 1]),
      normals: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]),
      colors: new Float32Array([1, 1, 1, 1, 1, 1, 1, 1, 1]),
      uvs: new Float32Array([0, 0, 1, 0, 0, 1]),
      indices: new Uint16Array([0, 1, 2]),
      rim: null,
      clip: null,
    };
    const grassMud = finishChunkGeometry({
      ...common,
      splats: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]),
      extras: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]),
    });
    const rockSandSnow = finishChunkGeometry({
      ...common,
      splats: new Float32Array([0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1]),
      extras: new Float32Array([0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0]),
    });

    expect(Array.from(grassMud.getAttribute('aTerrainPresenceMask').array)).toEqual([17, 17, 17]);
    expect(Array.from(rockSandSnow.getAttribute('aTerrainPresenceMask').array)).toEqual([
      44, 44, 44,
    ]);
  });

  it('keeps the insane relief and final shading equations intact', () => {
    expect(fragmentShader.match(/wocGroundHeightSmooth\(tuv/g)).toHaveLength(2);
    expect(fragmentShader).toContain('const float WOC_PARALLAX_CLAMP = 0.04;');
    expect(fragmentShader).toContain('wocGroundHeight(tuv + sunStep, swShade) - cavH - 0.02');
    expect(fragmentShader).toContain(
      '(wocGroundHeight(tuv + sunStep * 2.2, swShade) - cavH) * 0.55 - 0.02',
    );
    expect(fragmentShader).toContain(
      'groundShade *= 1.0 - min(max(occl, 0.0) * 4.5, 0.42) * cavW * microFade;',
    );
    expect(fragmentShader).toContain(
      'diffuseColor.rgb *= alb * mix(vec3(1.0), vtint, 0.35) * macro * groundShade;',
    );
    expect(fragmentShader).toContain('normal = normalize(normal + tbn * vec3(detN, 0.0));');
  });

  it('keeps relief guards away from the base albedo path', () => {
    const mapDepth = braceDepthAt(fragmentShader, fragmentShader.indexOf('vec2 tuv ='));
    const parallaxSampleDepth = braceDepthAt(fragmentShader, fragmentShader.indexOf('vec2 pOff ='));
    const grassAlbedoDepth = braceDepthAt(
      fragmentShader,
      fragmentShader.indexOf('vec3 grassAlb ='),
    );
    const albedoBlendDepth = braceDepthAt(fragmentShader, fragmentShader.indexOf('vec3 alb ='));
    const finalAccumulationDepth = braceDepthAt(
      fragmentShader,
      fragmentShader.indexOf('diffuseColor.rgb *= alb'),
    );

    expect(fragmentShader).not.toContain('bvec3 active');
    expect(fragmentShader).not.toContain('pActive');
    expect(fragmentShader).toContain('vec3 wocReliefUnitN = normalize(vWNorm);');
    expect(fragmentShader.match(/normalize\(vWNorm\)/g)).toHaveLength(2);
    expect(fragmentShader).toContain('float wocCamDist = length(pRay);');
    // Studio gates parallax on the ground-UV plane's dominance (its pDir is a
    // world-XZ frame). The built-in world keeps the top-down UV with a zero
    // wocTAN, so `upW >= max(0, 0)` is implied by `upW > 0.55` there and the
    // shipped guard is unchanged in effect.
    expect(fragmentShader).toContain('vec3 wocTAN = vec3(0.0); vec2 wocTPlane = vWPos.xz;');
    expect(fragmentShader).toContain(
      'if (upW >= max(wocTAN.x, wocTAN.z) && upW > 0.55 && pDist < 36.0) {',
    );
    // The Studio merge names the splat weights wocHW so authored maps can
    // height-blend them; in the built-in world nothing runs between the copy
    // and the sum, so this is the release's plain vSplatR-weighted composite.
    expect(fragmentShader).toContain(
      'vec4 wocHW = vSplatR;\n' +
        '        vec3 alb = grassAlb * wocHW.x\n' +
        '                 + dirtAlb * wocHW.y\n' +
        '                 + rockAlb * wocHW.z\n' +
        '                 + sandAlb * wocHW.w;',
    );
    expect(fragmentShader).toContain(
      'diffuseColor.rgb *= alb * mix(vec3(1.0), vtint, 0.35) * macro * groundShade;',
    );
    expect(parallaxSampleDepth).toBeGreaterThan(mapDepth);
    expect(grassAlbedoDepth).toBe(mapDepth);
    expect(albedoBlendDepth).toBe(mapDepth);
    expect(finalAccumulationDepth).toBe(mapDepth);
  });

  it('skips the near-field-only relief taps once their signal has mipped away', () => {
    // Both gates exist to stop the shader paying texture taps for a value the
    // mip chain has already flattened. Each one has to be a real branch (the
    // taps must sit INSIDE it, not behind a multiply-by-zero) and each has to
    // carry a smoothstep so the boundary can never draw a ring.
    expect(fragmentShader).toContain('const float WOC_MICRO_SHADOW_NEAR = 40.0;');
    expect(fragmentShader).toContain('const float WOC_MICRO_SHADOW_FAR = 70.0;');
    expect(fragmentShader).toContain(
      'smoothstep(WOC_MICRO_SHADOW_NEAR, WOC_MICRO_SHADOW_FAR, wocCamDist)',
    );
    expect(fragmentShader).toContain('if (microFade > 0.0) {');
    const microGate = fragmentShader.indexOf('if (microFade > 0.0) {');
    expect(microGate).toBeGreaterThan(-1);
    expect(fragmentShader.indexOf('wocGroundHeight(tuv + sunStep')).toBeGreaterThan(microGate);

    expect(fragmentShader).toContain('const float WOC_DETAIL_N_NEAR = 120.0;');
    expect(fragmentShader).toContain('const float WOC_DETAIL_N_FAR = 220.0;');
    expect(fragmentShader).toContain(
      'float wocDetailN = 1.0 - smoothstep(WOC_DETAIL_N_NEAR, WOC_DETAIL_N_FAR, wocCamDist);',
    );
    expect(fragmentShader).toContain('if (wocDetailN > 0.0) {');
    const detailGate = fragmentShader.indexOf('if (wocDetailN > 0.0) {');
    for (const tap of [
      'WOC_NRM(combT + grassJitter, WOC_N_GRASS)',
      'WOC_NRM(tuv * 0.55, WOC_N_DIRT)',
      'WOC_NRM(tuv * 0.6, WOC_N_ROCK)',
      'WOC_NRM(tuv, WOC_N_SAND)',
      'WOC_NRM(tuv * 2.4, WOC_N_ROCK)',
      'WOC_NRM(combT * 3.0, WOC_N_GRASS)',
      'WOC_NRM(tuv * 1.8, WOC_N_ROCK)',
    ]) {
      expect(fragmentShader.indexOf(tap)).toBeGreaterThan(detailGate);
    }
    // The distance fade rides the same multiply as the slope fade, so a
    // fragment at the gate edge reaches it continuously.
    expect(fragmentShader).toContain('detN *= smoothstep(0.5, 0.82, vWNorm.y) * wocDetailN;');
    // The CLIFF wall normals stay OUTSIDE the gate: wall relief is what keeps
    // a mountainside reading as rock right out to the detail horizon.
    expect(fragmentShader.indexOf('WOC_NRM(vWPos.yz * 0.132, WOC_N_ROCK)')).toBeGreaterThan(
      fragmentShader.indexOf('normal = normalize(normal + tbn * vec3(detN, 0.0));'),
    );
  });

  it('keeps the shared terrain material opaque and depth-writing', () => {
    expect(material.transparent).toBe(false);
    expect(material.depthTest).toBe(true);
    expect(material.depthWrite).toBe(true);
  });

  it('softens visible snow highlights with and without the night light field', async () => {
    const enabled = await compileTerrainShader('high', true);
    const { nightLightUniforms } = await import('../src/render/night_light_field');
    expect(enabled.uniforms.uNightLightCount).toBe(nightLightUniforms().uNightLightCount);
    const lamp = 'reflectedLight.directDiffuse += wocNLIrradiance';
    expect(fragmentShader).not.toContain(lamp);
    for (const [frag, end] of [
      [fragmentShader, '#include <lights_fragment_end>'],
      [enabled.fragmentShader, lamp],
    ]) {
      const lights = frag.indexOf('#include <lights_fragment_begin>');
      expect(lights).toBeGreaterThan(-1);
      expect(frag.indexOf(end)).toBeGreaterThan(lights);
      const direct = frag.slice(lights, frag.indexOf(end));
      expect(direct).toContain('if ( wocHasSnow ) {');
      expect(direct).toContain('float visibleSnow = vExtra.y * (1.0 - wocPaintW);');
      expect(direct).toContain('reflectedLight.directSpecular *= 1.0 - 0.8 * visibleSnow;');
      expect(direct).toContain(
        'float sunlit = smoothstep(0.5, 1.0, luminance(reflectedLight.directDiffuse));',
      );
      expect(direct).toContain('reflectedLight.directDiffuse *= 1.0 - 0.2 * visibleSnow * sunlit;');
      expect(frag).toContain('roughnessFactor, 0.55, snowSpark * 0.8');
    }
  });

  it.each([
    ['medium', 'medium', 0, false],
    ['high', 'high', 0, false],
    ['ultra', 'ultra', 2, true],
    ['advanced relief 1', 'high&gfxo=terrainRelief:1', 0, false],
  ] as const)(
    'emits a balanced %s splat shader',
    async (_name, search, parallaxCalls, microShadow) => {
      const shader = await compileTerrainShader(search);

      expect(shader.vertexShader).toContain('attribute float aTerrainPresenceMask;');
      expect(shader.fragmentShader.match(/wocGroundHeightSmooth\(tuv/g) ?? []).toHaveLength(
        parallaxCalls,
      );
      expect(shader.fragmentShader.includes('// micro sun-shadow:')).toBe(microShadow);
      expect(shader.fragmentShader.match(/{/g) ?? []).toHaveLength(
        (shader.fragmentShader.match(/}/g) ?? []).length,
      );
    },
  );

  describe('terrain-detail shed (governed uReliefSteps)', () => {
    // compileTerrainShader calls vi.resetModules() and re-imports './gfx'
    // fresh each time, so the module-scope sharedUniforms this file imported
    // at the top is a stale instance by then: re-import it from the SAME
    // fresh module graph terrain.ts just loaded.
    async function liveSharedUniforms(): Promise<typeof sharedUniforms> {
      const mod = await import('../src/render/gfx');
      return mod.sharedUniforms;
    }

    it('an ultra material shares the live uReliefSteps uniform by reference', async () => {
      const shader = await compileTerrainShader('ultra');
      const live = await liveSharedUniforms();
      expect(shader.uniforms.uReliefSteps).toBe(live.uReliefSteps);
    });

    it('a medium/high material never attaches the uniform: no relief 2+ code compiled at all', async () => {
      for (const preset of ['medium', 'high']) {
        const shader = await compileTerrainShader(preset);
        expect(shader.uniforms.uReliefSteps).toBeUndefined();
        expect(shader.fragmentShader).not.toContain('uniform float uReliefSteps;');
      }
    });

    it('scales the EXISTING parallax and micro-shadow fades by the live level, inside the same gates', async () => {
      const shader = await compileTerrainShader('ultra');
      const frag = shader.fragmentShader;
      expect(frag).toContain('uniform float uReliefSteps;');
      // The parallax walk: its distance/incidence fade takes the relief weight
      // (0 at the floor's relief 1, 1 from relief 2 up) and the existing
      // pFade > 0.015 gate is what skips every tap below it.
      const parallaxFade = frag.indexOf('* clamp(uReliefSteps - 1.0, 0.0, 1.0);');
      expect(parallaxFade).toBeGreaterThan(-1);
      expect(frag.indexOf('if (pFade > 0.015) {')).toBeGreaterThan(parallaxFade);
      expect(frag.indexOf('wocGroundHeightSmooth(tuv, pAmp)')).toBeGreaterThan(parallaxFade);
      // The micro sun-shadow: its distance fade takes the level-3 weight and
      // the existing microFade > 0.0 gate skips its taps below relief 3.
      const microFade = frag.indexOf('* clamp(uReliefSteps - 2.0, 0.0, 1.0);');
      expect(microFade).toBeGreaterThan(-1);
      expect(frag.indexOf('if (microFade > 0.0) {')).toBeGreaterThan(microFade);
      expect(frag.indexOf('wocGroundHeight(tuv + sunStep')).toBeGreaterThan(microFade);
      // No `>=` uniform compare anywhere: the shed is a weight on a fade, so
      // a slewing level crossfades instead of switching a branch.
      expect(frag).not.toMatch(/uReliefSteps\s*>=/);
    });

    it('the default program cache key (the hook source) is identical across shed levels', async () => {
      await compileTerrainShader('ultra');
      const { terrainInternalsForTest } = await import('../src/render/terrain');
      const live = await liveSharedUniforms();
      const mat = terrainInternalsForTest.createSplatMaterial();
      const keyAtRequest = mat.customProgramCacheKey();
      live.uReliefSteps.value = 1;
      expect(mat.customProgramCacheKey()).toBe(keyAtRequest);
      live.uReliefSteps.value = 2.32;
      expect(mat.customProgramCacheKey()).toBe(keyAtRequest);
    });

    it('writing the shared uniform changes only the value the ALREADY-compiled ultra program reads, never its source', async () => {
      const shader = await compileTerrainShader('ultra');
      const live = await liveSharedUniforms();
      const before = shader.fragmentShader;
      live.uReliefSteps.value = 1;
      expect(shader.fragmentShader).toBe(before);
      expect(shader.uniforms.uReliefSteps.value).toBe(1);
    });
  });
});

// The Lambert terrain (Terrain Detail Low on the Advanced mix, or any tier
// above low with the splat assets missing) runs under the standard-materials
// light rig, whose shadow fill is the IBL environment MeshLambertMaterial
// never samples. Without the fill boost every slope facing away from a low
// sun went solid black and the whole ground blacked out at dusk.
describe('lambert terrain fill under the standard-materials rig', () => {
  async function compileLambert(overrides: {
    standardMaterials: boolean;
    composer: boolean;
    gradePass: boolean;
  }): Promise<{
    shader: FakeShader;
    boost: number;
    shared: THREE.IUniform;
    sharedDayNight: THREE.IUniform;
    uniform: THREE.IUniform;
  }> {
    vi.resetModules();
    vi.stubGlobal('location', { search: '?gfx=high' });
    const { gfxInternalsForTest } = await import('../src/render/gfx');
    const restore = gfxInternalsForTest.overrideSettings(overrides);
    try {
      const { terrainInternalsForTest } = await import('../src/render/terrain');
      const shader: FakeShader = {
        uniforms: {},
        vertexShader: THREE.ShaderLib.lambert.vertexShader,
        fragmentShader: THREE.ShaderLib.lambert.fragmentShader,
      };
      terrainInternalsForTest
        .createLambertMaterial()
        .onBeforeCompile(
          shader as unknown as THREE.WebGLProgramParametersWithUniforms,
          null as unknown as THREE.WebGLRenderer,
        );
      return {
        shader,
        boost: shader.uniforms.uWocFillBoost.value as number,
        shared: gfxInternalsForTest.sharedUniforms().uTerrainFillBoost,
        sharedDayNight: gfxInternalsForTest.sharedUniforms().uDayNight,
        uniform: shader.uniforms.uWocFillBoost,
      };
    } finally {
      restore();
    }
  }

  it('scales the hemisphere irradiance, not the sun, and only after the lights are summed', async () => {
    const { shader } = await compileLambert({
      standardMaterials: true,
      composer: false,
      gradePass: true,
    });
    const begin = shader.fragmentShader.indexOf('#include <lights_fragment_begin>');
    const boost = shader.fragmentShader.indexOf('irradiance *= uWocFillBoost;');
    const end = shader.fragmentShader.indexOf('#include <lights_fragment_end>');
    expect(begin).toBeGreaterThan(-1);
    expect(boost).toBeGreaterThan(begin);
    expect(end).toBeGreaterThan(boost);
    expect(shader.fragmentShader).toContain('uniform float uWocFillBoost;');
    // irradiance only exists inside that chunk's RE_IndirectDiffuse block: a
    // three upgrade that moves the guard must degrade to a no-op, never a
    // compile failure (blank terrain).
    expect(shader.fragmentShader).toContain(
      `#if defined( RE_IndirectDiffuse )
        irradiance *= uWocFillBoost;
        #endif`,
    );
  });

  it('binds the SHARED renderer-eased uniform, not a build-time constant', async () => {
    // The renderer eases sharedUniforms.uTerrainFillBoost every frame (1 under
    // an interior rig, the rig ratio outdoors); the material must alias that
    // object so the easing reaches the shader without a per-frame lookup.
    const built = await compileLambert({
      standardMaterials: true,
      composer: false,
      gradePass: true,
    });
    expect(built.uniform).toBe(built.shared);
    expect(built.boost).toBe(1);
  });

  it('routes low-tier road and beach masks via vWocLowMask and restricts seabed tint below the waterline', async () => {
    const { shader, sharedDayNight } = await compileLambert({
      standardMaterials: false,
      composer: false,
      gradePass: false,
    });
    expect(shader.uniforms.uWocDayNight).toBe(sharedDayNight);
    expect(shader.vertexShader).toContain('varying vec2 vWocLowMask;');
    expect(shader.fragmentShader).toContain('diffuseColor *= texture2D( map, wocDetailUv );');
    expect(shader.fragmentShader).toContain('float wocRoadRaw = clamp(vWocLowMask.x, 0.0, 1.0);');
    expect(shader.fragmentShader).toContain('float wocSandRaw = clamp(vWocLowMask.y, 0.0, 1.0);');
    expect(shader.fragmentShader).toContain('float wocSubW = smoothstep(-0.06, -1.65, wocRelY);');
    expect(shader.fragmentShader).not.toContain('wocSurfFoam');
  });
});
