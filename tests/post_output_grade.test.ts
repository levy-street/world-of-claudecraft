import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  CEL_INK_FADE_NEAR,
  CEL_INK_GLSL,
  CEL_INK_LENS_CLEAR,
  CEL_INK_LENS_FULL,
  CEL_INK_MARK_CLEAR,
  CEL_INK_MARK_FULL,
} from '../src/render/post_cel_ink_glsl';
import { FINITE_GUARD_GLSL } from '../src/render/post_finite_guard_glsl';
import { OUTPUT_GRADE_FRAGMENT_SHADER, OutputGradePass } from '../src/render/post_output_grade';

describe('fused output and grade shader', () => {
  it('preserves both removed half-float boundaries and the exact grade operation order', () => {
    const shader = OUTPUT_GRADE_FRAGMENT_SHADER;
    const diffuseSampleAt = shader.indexOf('vec4 outputColor = texture(tDiffuse, inputUv);');
    const bloomSampleAt = shader.indexOf('vec4 bloom = texture(tBloom, inputUv);');
    const bloomBlendAt = shader.indexOf('outputColor.rgb = quantizeHalf(');
    const toneMapAt = shader.indexOf('outputColor.rgb = ACESFilmicToneMapping(outputColor.rgb);');
    const srgbAt = shader.indexOf('outputColor = sRGBTransferOETF(outputColor);');
    const halfAt = shader.indexOf('vec3 c = quantizeHalf(outputColor.rgb);');
    const liftAt = shader.indexOf('c = pow(max(vec3(0.0), c * GAIN + LIFT), GAMMA);');
    const curveAt = shader.indexOf('c = mix(c, c * c * (3.0 - 2.0 * c), 0.23);');
    const saturationAt = shader.indexOf('c = mix(vec3(l), c, 1.07);');
    const vignetteAt = shader.indexOf('c *= 1.0 - 0.08 * smoothstep(0.60, 0.95, dot(d, d) * 2.2);');
    const grainAt = shader.indexOf(
      'c += (fract(sin(dot(vUv * 731.7 + uTime, vec2(12.9898, 78.233))) * 43758.5) - 0.5) * 0.012;',
    );

    expect(diffuseSampleAt).toBeGreaterThan(-1);
    expect(bloomSampleAt).toBeGreaterThan(diffuseSampleAt);
    expect(bloomBlendAt).toBeGreaterThan(bloomSampleAt);
    expect(toneMapAt).toBeGreaterThan(bloomBlendAt);
    expect(srgbAt).toBeGreaterThan(toneMapAt);
    expect(halfAt).toBeGreaterThan(srgbAt);
    expect(liftAt).toBeGreaterThan(halfAt);
    expect(curveAt).toBeGreaterThan(liftAt);
    expect(saturationAt).toBeGreaterThan(curveAt);
    expect(vignetteAt).toBeGreaterThan(saturationAt);
    expect(grainAt).toBeGreaterThan(vignetteAt);
    expect(shader).toContain('const vec3 LIFT = vec3(0.010, 0.008, 0.010);');
    expect(shader).toContain('const vec3 GAIN = vec3(1.10, 1.035, 0.90);');
    expect(shader).toContain('const vec3 GAMMA = vec3(0.975);');
    expect(shader).toContain('unpackHalf2x16(packHalf2x16(value.rg))');
    expect(shader).toContain('unpackHalf2x16(packHalf2x16(vec2(value.b, 0.0))).x');
    expect(shader).toContain('pc_fragColor = vec4(c, 1.0);');
    expect(shader).toContain('vec2 inputUv = min(vUv * uInputUvRect.xy, uInputUvRect.zw);');
  });

  it('runs the FXAA arm on the display-referred image, between the transfer and the grade', () => {
    const shader = OUTPUT_GRADE_FRAGMENT_SHADER;
    // The whole reason the FXAA arm is a define on THIS pass: it reuses the
    // display-referred sample the grade already builds, so its edge detection
    // sees the tone-mapped, transfer-encoded image a player looks at rather
    // than the linear HDR buffer, where a bright sky swamps darker contours.
    const displayFnAt = shader.indexOf('vec4 displayColor(vec2 inputUv) {');
    const toneMapAt = shader.indexOf('outputColor.rgb = ACESFilmicToneMapping(outputColor.rgb);');
    const srgbAt = shader.indexOf('outputColor = sRGBTransferOETF(outputColor);');
    const displayReturnAt = shader.indexOf('return outputColor;');
    const fxaaGuardAt = shader.indexOf('#ifdef FXAA_GRADE');
    const fxaaTapAt = shader.indexOf('vec3 fxaaTap(vec2 inputUv, vec2 texelOffset) {');
    const fxaaCallAt = shader.indexOf('outputColor.rgb = fxaaFilter(inputUv, outputColor.rgb);');
    const gradeAt = shader.indexOf('vec3 c = quantizeHalf(outputColor.rgb);');

    expect(displayFnAt).toBeGreaterThan(-1);
    expect(toneMapAt).toBeGreaterThan(displayFnAt);
    expect(srgbAt).toBeGreaterThan(toneMapAt);
    expect(displayReturnAt).toBeGreaterThan(srgbAt);
    expect(fxaaGuardAt).toBeGreaterThan(displayReturnAt);
    expect(fxaaTapAt).toBeGreaterThan(fxaaGuardAt);
    // Taps go through displayColor, so there is no second, raw sampler read.
    expect(shader.match(/texture\(tDiffuse,/g)).toHaveLength(1);
    // FXAA resolves before the grade tail, never after: the lift/vignette/grain
    // are display-space cosmetics that must apply to the resolved pixel.
    expect(fxaaCallAt).toBeGreaterThan(fxaaTapAt);
    expect(gradeAt).toBeGreaterThan(fxaaCallAt);
  });

  it('clamps every FXAA tap into the rendered sub-rect so the region cannot bleed', () => {
    const shader = OUTPUT_GRADE_FRAGMENT_SHADER;
    // uInputUvRect.zw is the centre of the last RENDERED texel, so clamping to
    // it stops a bilinear tap reaching the stale pixels a reduced region leaves
    // in the rest of the target. Every tap goes through this one helper.
    expect(shader).toContain(
      'vec2 uv = clamp(inputUv + texelOffset * uInputTexelSize, vec2(0.0), uInputUvRect.zw);',
    );
    const tapBody = shader.slice(
      shader.indexOf('vec3 fxaaTap(vec2 inputUv, vec2 texelOffset) {'),
      shader.indexOf('vec3 fxaaFilter(vec2 inputUv, vec3 displayM) {'),
    );
    expect(tapBody).toContain('displayColor(uv)');
    const fxaaBody = shader.slice(
      shader.indexOf('vec3 fxaaFilter(vec2 inputUv, vec3 displayM) {'),
      shader.indexOf('void main() {'),
    );
    expect(fxaaBody).not.toContain('displayColor(');
    expect(fxaaBody.match(/fxaaTap\(inputUv,/g)).toHaveLength(8);
  });

  it('rewrites NaN to zero on both composer-target reads before the tonemap', () => {
    // A single NaN fragment in the HalfFloat beauty target is smeared frame-wide
    // by the bloom blur and tonemaps to black on the composer tiers, while the
    // UNSIGNED_BYTE direct-to-canvas tiers clamp it away. Some drivers (ANGLE's
    // OpenGL backend with NVIDIA on Linux) emit those NaNs from the IBL/PBR path,
    // so OutputGradePass must scrub NaN out of BOTH the beauty read and the
    // (already blur-spread) bloom read, on the bloom ADDEND itself: scrubbing
    // only the sum turns a NaN bloom tap into `beauty + NaN`, which is NaN
    // again, and the sum-sanitize would then rewrite the WHOLE pixel to 0
    // instead of just dropping the bloom contribution. Losing either scrub
    // brings the black back.
    const shader = OUTPUT_GRADE_FRAGMENT_SHADER;
    // Bit-exact, never a comparison: Mali evaluates NaN comparisons as finite
    // (see post_finite_guard_glsl.ts), which is how the phone went black with
    // the comparison form in place.
    expect(shader).toContain(FINITE_GUARD_GLSL);
    expect(shader).toContain('vec3 finite = wocSanitizeFinite(v);');
    expect(shader).not.toContain('v.x < 0.0 || v.x >= 0.0');
    const helperAt = shader.indexOf('vec3 sanitizeFinite(vec3 v) {');
    const beautyScrubAt = shader.indexOf('outputColor.rgb = sanitizeFinite(outputColor.rgb);');
    const diffuseSampleAt = shader.indexOf('vec4 outputColor = texture(tDiffuse, inputUv);');
    const bloomScrubAt = shader.indexOf('sanitizeFinite(bloom.rgb * bloom.a)');
    const toneMapAt = shader.indexOf('outputColor.rgb = ACESFilmicToneMapping(outputColor.rgb);');
    expect(helperAt).toBeGreaterThan(-1);
    expect(beautyScrubAt).toBeGreaterThan(diffuseSampleAt);
    expect(bloomScrubAt).toBeGreaterThan(-1);
    expect(toneMapAt).toBeGreaterThan(beautyScrubAt);
    expect(toneMapAt).toBeGreaterThan(bloomScrubAt);
  });

  it('caps finite overflow candidates before the SUM reaches quantizeHalf', () => {
    // The shared guard owns literal NaN and Inf, and maps both to zero for the
    // Android/Mali path. OutputGradePass still has to clamp finite runaway
    // values on both signs, and it must sanitize the SUM of the beauty and
    // bloom terms IN ADDITION TO the addend (see the NaN test above, a separate
    // invariant): two large finite terms can still add past 65504, which
    // packHalf2x16 cannot represent and rounds to +Infinity, reopening the
    // exact hole this pin exists to keep shut. Never one scrub instead of the
    // other.
    const shader = OUTPUT_GRADE_FRAGMENT_SHADER;
    expect(shader).toContain('vec3 finite = wocSanitizeFinite(v);');
    expect(shader).toContain('return clamp(finite, vec3(-65504.0), vec3(65504.0));');
    expect(shader).not.toContain('clamp(finite, vec3(0.0), vec3(65504.0))');
    expect(shader).not.toContain('return min(finite, vec3(65504.0));');
    expect(shader).toContain(
      'sanitizeFinite(outputColor.rgb + sanitizeFinite(bloom.rgb * bloom.a))',
    );
  });

  it('only calls tonemapping functions the installed three chunk defines', () => {
    // The shader includes <tonemapping_pars_fragment> and picks one arm by
    // define; a dormant arm naming a function three renamed (r185 dropped
    // OptimizedCineonToneMapping for CineonToneMapping) only explodes when
    // that arm's define is set at runtime, so pin every referenced name
    // against the installed chunk source here instead.
    const chunk = THREE.ShaderChunk.tonemapping_pars_fragment;
    const called = new Set(
      [...OUTPUT_GRADE_FRAGMENT_SHADER.matchAll(/(\w+ToneMapping)\(/g)].map((m) => m[1]),
    );
    expect(called.size).toBeGreaterThanOrEqual(6);
    for (const name of called) {
      expect(chunk, `${name} missing from three's tonemapping chunk`).toContain(
        `vec3 ${name}( vec3 color )`,
      );
    }
  });

  it('propagates exposure and selects the same ACES and sRGB defines as OutputPass', () => {
    const time = { value: 17 };
    const bloomTexture = new THREE.Texture();
    const pass = new OutputGradePass(time, bloomTexture);
    const write = new THREE.WebGLRenderTarget(16, 8);
    const read = new THREE.WebGLRenderTarget(16, 8);
    const setRenderTarget = vi.fn();
    const clear = vi.fn();
    const renderer = {
      autoClear: true,
      outputColorSpace: THREE.SRGBColorSpace,
      toneMapping: THREE.ACESFilmicToneMapping,
      toneMappingExposure: 0.73,
      autoClearColor: true,
      autoClearDepth: true,
      autoClearStencil: false,
      setRenderTarget,
      clear,
    } as unknown as THREE.WebGLRenderer;
    vi.spyOn(pass.fsQuad, 'render').mockImplementation(() => {});

    pass.clear = true;
    pass.render(renderer, write, read);

    expect(pass.uniforms.tDiffuse.value).toBe(read.texture);
    expect(pass.uniforms.tBloom.value).toBe(bloomTexture);
    expect(pass.uniforms.toneMappingExposure.value).toBe(0.73);
    expect(pass.uniforms.uTime).toBe(time);
    expect(pass.uniforms.uInputUvRect.value.toArray()).toEqual([1, 1, 1, 1]);
    expect(pass.material.defines).toEqual({
      BLOOM_PREPARED: '',
      SRGB_TRANSFER: '',
      ACES_FILMIC_TONE_MAPPING: '',
    });
    expect(pass.material.depthTest).toBe(false);
    expect(pass.material.depthWrite).toBe(false);
    expect(renderer.autoClear).toBe(true);
    expect(setRenderTarget).toHaveBeenCalledWith(write);
    expect(clear).toHaveBeenCalledWith(true, true, false);
    expect(pass.fsQuad.render).toHaveBeenCalledWith(renderer);

    pass.renderToScreen = true;
    pass.render(renderer, write, read);
    expect(setRenderTarget).toHaveBeenLastCalledWith(null);

    pass.setInputUvRect(0.75, 0.8, 0.7, 0.74);
    expect(pass.uniforms.uInputUvRect.value.toArray()).toEqual([0.75, 0.8, 0.7, 0.74]);
  });

  it('compiles the FXAA arm only where it is asked for and leaves the SMAA tiers alone', () => {
    const renderer = {
      autoClear: true,
      outputColorSpace: THREE.SRGBColorSpace,
      toneMapping: THREE.ACESFilmicToneMapping,
      toneMappingExposure: 1,
      autoClearColor: true,
      autoClearDepth: true,
      autoClearStencil: false,
      setRenderTarget: vi.fn(),
      clear: vi.fn(),
    } as unknown as THREE.WebGLRenderer;
    const write = new THREE.WebGLRenderTarget(16, 8);
    const read = new THREE.WebGLRenderTarget(64, 32);

    const graded = new OutputGradePass({ value: 0 }, new THREE.Texture());
    vi.spyOn(graded.fsQuad, 'render').mockImplementation(() => {});
    graded.render(renderer, write, read);
    expect(graded.fxaa).toBe(false);
    expect(graded.material.defines).toEqual({
      BLOOM_PREPARED: '',
      SRGB_TRANSFER: '',
      ACES_FILMIC_TONE_MAPPING: '',
    });
    // Nothing to drive, so the tiers that keep tail SMAA never pay the uniform
    // write either.
    expect(graded.uniforms.uInputTexelSize.value.toArray()).toEqual([0, 0]);

    const antialiased = new OutputGradePass({ value: 0 }, null, { fxaa: true });
    vi.spyOn(antialiased.fsQuad, 'render').mockImplementation(() => {});
    antialiased.render(renderer, write, read);
    expect(antialiased.fxaa).toBe(true);
    expect(antialiased.material.defines).toEqual({
      FXAA_GRADE: '',
      SRGB_TRANSFER: '',
      ACES_FILMIC_TONE_MAPPING: '',
    });
    // One texel of the READ target, which is what the rendered sub-rect is made
    // of, so the taps stay a texel apart at every region scale.
    expect(antialiased.uniforms.uInputTexelSize.value.toArray()).toEqual([1 / 64, 1 / 32]);
  });
});

describe('cel ink arm on the output grade (`?cel=on`)', () => {
  const fakeRenderer = (pixelRatio: number) =>
    ({
      autoClear: true,
      outputColorSpace: THREE.SRGBColorSpace,
      toneMapping: THREE.ACESFilmicToneMapping,
      toneMappingExposure: 1,
      autoClearColor: true,
      autoClearDepth: true,
      autoClearStencil: false,
      setRenderTarget: vi.fn(),
      clear: vi.fn(),
      getPixelRatio: () => pixelRatio,
    }) as unknown as THREE.WebGLRenderer;

  it('compiles only under CEL_INK, after the grain and before the spirit drain', () => {
    const shader = OUTPUT_GRADE_FRAGMENT_SHADER;
    const grainAt = shader.indexOf(
      'c += (fract(sin(dot(vUv * 731.7 + uTime, vec2(12.9898, 78.233))) * 43758.5) - 0.5) * 0.012;',
    );
    const armAt = shader.indexOf('c = celInkApply(c, inputUv, uInputUvRect.zw);');
    const spiritAt = shader.indexOf('if (uSpirit > 0.0) {');
    expect(armAt).toBeGreaterThan(grainAt);
    expect(spiritAt).toBeGreaterThan(armAt);
    expect(shader.lastIndexOf('#ifdef CEL_INK', armAt)).toBeGreaterThan(grainAt);
    expect(shader).toContain(`#ifdef CEL_INK\n  ${CEL_INK_GLSL}\n  #endif`);
  });

  it('draws no ink on what stands at the lens, and brings it in over a short band', () => {
    // Whatever is this close to the chase camera is something the camera is
    // inside or pressed against (a ghosted wall, a blade of grass on the glass).
    expect(CEL_INK_LENS_CLEAR).toBeGreaterThan(1);
    expect(CEL_INK_LENS_FULL).toBeGreaterThan(CEL_INK_LENS_CLEAR);
    // the player stands a boom away, well past the band, and inside the far fade
    expect(CEL_INK_LENS_FULL).toBeLessThan(CEL_INK_FADE_NEAR);
    expect(CEL_INK_GLSL).toContain(
      `smoothstep(${CEL_INK_LENS_CLEAR.toFixed(1)}, ${CEL_INK_LENS_FULL.toFixed(1)}, celDist)`,
    );
  });

  it('skips a pixel a camera ghost has marked in the scene alpha', () => {
    // one tap, taken only where there is ink to keep
    expect(CEL_INK_GLSL).toContain('uniform sampler2D tCelMask;');
    expect(CEL_INK_GLSL).toContain(
      `smoothstep(${CEL_INK_MARK_CLEAR.toFixed(1)}, ${CEL_INK_MARK_FULL.toFixed(1)}, texture(tCelMask, uv).a)`,
    );
    expect(CEL_INK_GLSL).toMatch(/if \(amount > 0\.0\) \{\s+amount \*= smoothstep/);
    // a ghost writes zero; a blended surface over an opaque one (alpha a over 1)
    // leaves a*a + 1 - a, never under three quarters: the band sits between
    const blendedFloor = Math.min(...[0, 0.25, 0.5, 0.75, 1].map((a) => a * a + 1 - a));
    expect(CEL_INK_MARK_CLEAR).toBeGreaterThan(0);
    expect(CEL_INK_MARK_FULL).toBeLessThan(blendedFloor);
  });

  it('clamps every ink tap into the rendered sub-rect so the region cannot bleed', () => {
    expect(CEL_INK_GLSL).toContain('celInvDist(clamp(uv - o, vec2(0.0), uvMax))');
    expect(CEL_INK_GLSL).toContain('celInvDist(clamp(uv + o, vec2(0.0), uvMax))');
  });

  it('defines CEL_INK and feeds depth, tap and camera only when the ink is on', () => {
    const write = new THREE.WebGLRenderTarget(16, 8);
    const read = new THREE.WebGLRenderTarget(16, 8);
    const depth = new THREE.WebGLRenderTarget(200, 100, {
      depthTexture: new THREE.DepthTexture(200, 100),
    });
    const camera = new THREE.PerspectiveCamera(60, 2, 0.2, 3000);

    const stock = new OutputGradePass({ value: 0 });
    vi.spyOn(stock.fsQuad, 'render').mockImplementation(() => {});
    stock.render(fakeRenderer(2), write, read);
    expect(stock.material.defines).not.toHaveProperty('CEL_INK');
    expect(stock.uniforms.tCelDepth.value).toBeNull();

    const inked = new OutputGradePass({ value: 0 }, null, {
      celInk: { depthTarget: () => depth, camera, ink: 0.85, saturation: 1.12, inkWidth: 1.5 },
    });
    vi.spyOn(inked.fsQuad, 'render').mockImplementation(() => {});
    inked.render(fakeRenderer(2), write, read);
    expect(inked.material.defines).toHaveProperty('CEL_INK', '');
    expect(inked.uniforms.tCelDepth.value).toBe(depth.depthTexture);
    // inkWidth x pixel ratio, over the DEPTH target's own size (not the read buffer's).
    expect(inked.uniforms.uCelTap.value.toArray()).toEqual([3 / 200, 3 / 100]);
    expect(inked.uniforms.uCelInk.value.toArray()).toEqual([0.85, 1.12, 0.2, 3000]);

    const ortho = new OutputGradePass({ value: 0 }, null, {
      celInk: {
        depthTarget: () => depth,
        camera: new THREE.OrthographicCamera(),
        ink: 0.85,
        saturation: 1.12,
        inkWidth: 1,
      },
    });
    vi.spyOn(ortho.fsQuad, 'render').mockImplementation(() => {});
    ortho.render(fakeRenderer(1), write, read);
    expect(ortho.uniforms.uCelInk.value.x).toBe(0);
    expect(ortho.uniforms.uCelInk.value.y).toBe(1.12);
  });
});
