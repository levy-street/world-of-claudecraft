import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/render/assets/loader', () => ({
  loadTexture: vi.fn(async () => ({ image: null })),
  releaseTexture: vi.fn(),
}));
vi.mock('../src/render/assets/preload', () => ({
  registerPreload: vi.fn(),
  registerDeferredPreload: vi.fn(),
}));

import { GLOAM_CUE_PRESENT } from '../src/render/characters/gloam_climb_core';
import { Vfx } from '../src/render/vfx';

interface VfxProbe {
  points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  cloudWarmed: boolean;
  pos: Float32Array;
  vel: Float32Array;
  col: Float32Array;
  size: Float32Array;
  life: Float32Array;
  alphaAttr: Float32Array;
  spriteAttr: Float32Array;
  rotAttr: Float32Array;
  activeSlots: Int32Array;
  activeCount: number;
  ignivarJudgmentFireAccumulator: number;
  ignivarJudgmentFireSerial: number;
  head: number;
  drawBuffer: THREE.InterleavedBuffer;
  spriteRadiusSq: Float32Array;
  onContextRestored(): void;
  syncIgnivarJudgmentGroundFire(
    sourceId: number,
    active: boolean,
    centerX: number,
    groundY: number,
    centerZ: number,
    safeX: number,
    safeZ: number,
    dt: number,
  ): void;
  spawn(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    color: number,
    size: number,
    lifetime: number,
    gravity: number,
    sprite: number,
    rot: number,
  ): void;
}

function installCanvasStub(): void {
  const context = {
    fillStyle: '',
    fillRect: vi.fn(),
    drawImage: vi.fn(),
    createRadialGradient: () => ({ addColorStop: vi.fn() }),
    getImageData: (_x: number, _y: number, width: number, height: number) => ({
      data: new Uint8ClampedArray(width * height * 4),
    }),
  };
  vi.stubGlobal('document', {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => context,
    }),
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('pooled VFX cloud', () => {
  it('emits bounded twin-nozzle rocket particles and resets its nozzle alternation', () => {
    installCanvasStub();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const vfx = new Vfx(new THREE.Scene(), () => null);
    const probe = vfx as unknown as VfxProbe;
    const left = new THREE.Vector3(-1, 2, 3);
    const right = new THREE.Vector3(1, 2, 3);
    const rear = new THREE.Vector3(0, 0, -1);

    vfx.mountRocketExhaust(left, right, rear, 0.1, 1, 0, false);
    expect(probe.activeCount).toBe(2);
    expect([...probe.pos.subarray(0, 6)]).toEqual([
      -1,
      2,
      expect.closeTo(2.92, 5),
      1,
      2,
      expect.closeTo(2.92, 5),
    ]);
    expect(probe.vel[2]).toBeLessThan(-5);
    expect(probe.vel[5]).toBeLessThan(-5);

    vfx.mountRocketExhaust(left, right, rear, 1, 0, 1, true);
    expect(probe.activeCount).toBe(2);
    vfx.clear();
    vfx.mountRocketExhaust(left, right, rear, 0.05, 1, 0, false);
    expect(probe.activeCount).toBe(1);
    expect(probe.pos[0]).toBe(-1);
  });

  it('emits one bounded ignition bloom with tiered sparks and smoke', () => {
    installCanvasStub();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const low = new Vfx(new THREE.Scene(), () => null) as unknown as VfxProbe;
    const left = new THREE.Vector3(-1, 2, 3);
    const right = new THREE.Vector3(1, 2, 3);
    const rear = new THREE.Vector3(0, 0, -1);

    (low as unknown as Vfx).mountRocketIgnition(left, right, rear, false);
    expect(low.activeCount).toBe(6);
    expect(low.vel[2]).toBeLessThan(0);
    expect(low.vel[5]).toBeLessThan(0);

    const full = new Vfx(new THREE.Scene(), () => null) as unknown as VfxProbe;
    (full as unknown as Vfx).mountRocketIgnition(left, right, rear, true);
    expect(full.activeCount).toBe(11);
  });

  it('emits restrained tiered takeoff and landing rocket pulses', () => {
    installCanvasStub();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const vfx = new Vfx(new THREE.Scene(), () => null);
    const probe = vfx as unknown as VfxProbe;
    const left = new THREE.Vector3(-1, 2, 3);
    const right = new THREE.Vector3(1, 2, 3);
    const rear = new THREE.Vector3(0, 0, -1);

    vfx.mountRocketAirbornePulse(left, right, rear, 'takeoff', false);
    expect(probe.activeCount).toBe(5);
    vfx.clear();
    vfx.mountRocketAirbornePulse(left, right, rear, 'landing', true);
    expect(probe.activeCount).toBe(5);
  });

  it('disposes the generic cloud and drain channel pool exactly once', () => {
    installCanvasStub();
    const scene = new THREE.Scene();
    const vfx = new Vfx(scene, () => new THREE.Vector3(0, 1, 0));
    vfx.burst(new THREE.Vector3(0, 0, 0), 'fire', 4);
    vfx.drainBeam(1, 2, 5);

    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    scene.traverse((object) => {
      const drawable = object as THREE.Mesh | THREE.Line | THREE.Points;
      if (drawable.geometry) geometries.add(drawable.geometry);
      const material = drawable.material;
      if (material) {
        for (const entry of Array.isArray(material) ? material : [material]) materials.add(entry);
      }
    });
    const geometryDisposals = [...geometries].map((geometry) => vi.spyOn(geometry, 'dispose'));
    const materialDisposals = [...materials].map((material) => vi.spyOn(material, 'dispose'));

    vfx.dispose();

    expect(scene.children).toHaveLength(0);
    for (const dispose of geometryDisposals) expect(dispose).toHaveBeenCalledOnce();
    for (const dispose of materialDisposals) expect(dispose).toHaveBeenCalledOnce();

    vfx.dispose();
    vfx.update(1);
    expect(scene.children).toHaveLength(0);
    for (const dispose of geometryDisposals) expect(dispose).toHaveBeenCalledOnce();
    for (const dispose of materialDisposals) expect(dispose).toHaveBeenCalledOnce();
  });

  it('removes a projectile before a throwing impact callback can replay it', () => {
    installCanvasStub();
    const impact = vi.fn(() => {
      throw new Error('projectile callback');
    });
    const vfx = new Vfx(new THREE.Scene(), () => new THREE.Vector3());

    vfx.soulTravel(0, 0, 0, 7, impact);
    expect(() => vfx.update(1)).toThrow('projectile callback');
    expect(impact).toHaveBeenCalledOnce();

    expect(() => vfx.update(0.1)).not.toThrow();
    expect(impact).toHaveBeenCalledOnce();
  });

  it('renders deterministic pooled flame, fire, spark and smoke sprites for Judgment', () => {
    installCanvasStub();
    const build = () => {
      const vfx = new Vfx(new THREE.Scene(), () => null);
      const probe = vfx as unknown as VfxProbe;
      vfx.setQuality(1);
      probe.syncIgnivarJudgmentGroundFire(77, true, 100, 3, -50, 113.25, -58.5, 0);
      const samples = [...probe.activeSlots.subarray(0, probe.activeCount)].map((slot) => ({
        x: probe.pos[slot * 3],
        y: probe.pos[slot * 3 + 1],
        z: probe.pos[slot * 3 + 2],
        sprite: probe.spriteAttr[slot],
        size: probe.size[slot],
      }));
      return { probe, samples };
    };

    const first = build();
    const second = build();
    expect(first.samples).toEqual(second.samples);
    expect(first.samples.length).toBeGreaterThan(200);
    expect(new Set(first.samples.map((sample) => sample.sprite))).toEqual(
      new Set([0, 2, 9, 10, 11]),
    );
    expect(
      first.samples
        .filter((sample) => sample.sprite === 9 || sample.sprite === 10)
        .every((sample) => sample.size >= 0.9),
    ).toBe(true);
    for (const sample of first.samples) {
      expect(Math.hypot(sample.x - 100, sample.z + 50)).toBeLessThan(34);
      expect(Math.hypot(sample.x - 113.25, sample.z + 58.5)).toBeGreaterThanOrEqual(6.85);
      expect(sample.y).toBeGreaterThanOrEqual(3);
    }

    const steadyCount = first.probe.activeCount;
    const steadySerial = first.probe.ignivarJudgmentFireSerial;
    first.probe.syncIgnivarJudgmentGroundFire(77, true, 100, 3, -50, 113.25, -58.5, 0);
    expect(first.probe.activeCount).toBe(steadyCount);
    expect(first.probe.ignivarJudgmentFireSerial).toBe(steadySerial);
    first.probe.syncIgnivarJudgmentGroundFire(77, true, 100, 3, -50, 113.25, -58.5, 1 / 460);
    expect(first.probe.ignivarJudgmentFireSerial).toBe(steadySerial);
    expect(first.probe.ignivarJudgmentFireAccumulator).toBeCloseTo(0.5, 8);
    first.probe.syncIgnivarJudgmentGroundFire(77, true, 100, 3, -50, 113.25, -58.5, 1 / 460);
    expect(first.probe.ignivarJudgmentFireSerial).toBe(steadySerial + 1);
    expect(first.probe.ignivarJudgmentFireAccumulator).toBeCloseTo(0, 8);

    const before = first.probe.activeCount;
    first.probe.syncIgnivarJudgmentGroundFire(77, false, 100, 3, -50, 113.25, -58.5, 1 / 60);
    first.probe.syncIgnivarJudgmentGroundFire(77, true, 100, 3, -50, 113.25, -58.5, 1 / 60);
    expect(first.probe.activeCount).toBeGreaterThan(before);
  });

  it('keeps low-tier Judgment flames actionable while omitting smoke', () => {
    installCanvasStub();
    const vfx = new Vfx(new THREE.Scene(), () => null);
    const probe = vfx as unknown as VfxProbe;
    vfx.setQuality(0);
    probe.syncIgnivarJudgmentGroundFire(91, true, 0, 0, 0, 12, -8, 0);

    const sprites = new Set(
      [...probe.activeSlots.subarray(0, probe.activeCount)].map((slot) => probe.spriteAttr[slot]),
    );
    expect(probe.ignivarJudgmentFireSerial).toBe(91 * 4099 + 136);
    expect(sprites).toEqual(new Set([0, 2, 9, 10]));
    expect(sprites.has(11)).toBe(false);
  });

  it('submits and uploads only the live ascending prefix with conservative culling', () => {
    installCanvasStub();
    const scene = new THREE.Scene();
    const vfx = new Vfx(scene, () => null);
    const probe = vfx as unknown as VfxProbe;
    const { points } = probe;
    const geometry = points.geometry;

    expect(geometry.drawRange.count).toBe(0);
    expect(points.visible).toBe(true);
    expect(points.frustumCulled).toBe(false);
    const position = geometry.getAttribute('position') as THREE.InterleavedBufferAttribute;
    expect(position.data.usage).toBe(THREE.DynamicDrawUsage);
    for (const name of ['aColor', 'aSize', 'aAlpha', 'aSprite', 'aRot', 'aRadiusSq']) {
      const attribute = geometry.getAttribute(name);
      expect(attribute, name).toBeInstanceOf(THREE.InterleavedBufferAttribute);
      expect((attribute as THREE.InterleavedBufferAttribute).data, name).toBe(position.data);
    }
    expect(points.material.transparent).toBe(true);
    expect(points.material.depthWrite).toBe(false);
    expect(points.material.blending).toBe(THREE.AdditiveBlending);
    expect(points.renderOrder).toBe(5);
    const atlas = points.material.uniforms.uAtlas.value as THREE.CanvasTexture;
    expect(atlas.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(atlas.minFilter).toBe(THREE.LinearFilter);
    expect(atlas.magFilter).toBe(THREE.LinearFilter);
    expect(atlas.generateMipmaps).toBe(false);

    probe.spriteRadiusSq[0] = 0.125;
    probe.spawn(-1, 0, -10, 0, 0, 0, 0xffffff, 1, 1, 0, 0, 0);
    probe.spawn(0, 0, -10, 0, 0, 0, 0xffffff, 1, 0.05, 0, 0, 0);
    probe.spawn(1, 0, -10, 0, 0, 0, 0xffffff, 1, 1, 0, 0, 0);
    probe.spawn(100, 0, -10, 0, 0, 0, 0xffffff, 1, 1, 0, 0, 0);
    vfx.update(0.1);
    expect([...probe.activeSlots.subarray(0, probe.activeCount)]).toEqual([0, 2, 3]);
    let lifeReads = 0;
    probe.life = new Proxy(probe.life, {
      get(target, property) {
        if (typeof property === 'string' && /^\d+$/.test(property)) lifeReads++;
        const value = Reflect.get(target, property, target);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });

    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    camera.lookAt(0, 0, -10);
    camera.updateMatrixWorld();
    vfx.prepareDraw(camera);
    expect(lifeReads).toBe(probe.activeCount);
    expect(geometry.drawRange.count).toBe(2);
    expect([position.getX(0), position.getX(1)]).toEqual([-1, 1]);
    expect(position.data.updateRanges).toEqual([{ start: 0, count: 22 }]);
    expect((geometry.getAttribute('aColor') as THREE.InterleavedBufferAttribute).getX(0)).toBe(1);
    expect((geometry.getAttribute('aSize') as THREE.InterleavedBufferAttribute).getX(0)).toBe(1);
    expect((geometry.getAttribute('aAlpha') as THREE.InterleavedBufferAttribute).getX(0)).toBe(1);
    expect((geometry.getAttribute('aSprite') as THREE.InterleavedBufferAttribute).getX(0)).toBe(0);
    expect((geometry.getAttribute('aRot') as THREE.InterleavedBufferAttribute).getX(0)).toBe(0);
    expect((geometry.getAttribute('aRadiusSq') as THREE.InterleavedBufferAttribute).getX(0)).toBe(
      0.125,
    );

    const visibleVersion = position.data.version;
    camera.position.set(1_000, 0, 0);
    camera.lookAt(1_000, 0, -10);
    camera.updateMatrixWorld();
    probe.cloudWarmed = true;
    vfx.prepareDraw(camera);
    expect(points.visible).toBe(false);
    expect(geometry.drawRange.count).toBe(0);
    expect(position.data.version).toBe(visibleVersion);

    vfx.clear();
    probe.spawn(6.4, 0, -10, 0, 0, 0, 0xffffff, 2, 1, 0, 0, 0);
    vfx.update(0);
    camera.position.set(0, 0, 0);
    camera.lookAt(0, 0, -10);
    camera.updateMatrixWorld();
    vfx.prepareDraw(camera);
    expect(geometry.drawRange.count).toBe(1);
    expect(points.visible).toBe(true);

    const historicalSortSphere = geometry.boundingSphere;
    expect(historicalSortSphere?.center.toArray()).toEqual([450, 0, 0]);
    expect(historicalSortSphere?.radius).toBe(2400);
    expect(points.material.vertexShader).toContain(`float idx = floor(aSprite + 0.5);
          vCell = vec2(mod(idx, 4.0), floor(idx / 4.0));
          vRotCs = vec2(cos(aRot), sin(aRot));
          vRadiusSq = aRadiusSq;`);
    expect(points.material.fragmentShader).toContain(`vec2 pc = gl_PointCoord - 0.5;
          if (dot(pc, pc) > vRadiusSq) discard;
          // rotate the point coord around its centre, clamped inside the cell
          pc = vec2(
            pc.x * vRotCs.x - pc.y * vRotCs.y,
            pc.x * vRotCs.y + pc.y * vRotCs.x
          );
          pc = clamp(pc + 0.5, 0.01, 0.99);
          vec2 uv = (vCell + pc) / 4.0;
          uv.y = 1.0 - uv.y; // canvas row 0 is the visual top
          vec3 tex = texture2D(uAtlas, uv).rgb;`);
    expect(points.material.fragmentShader).toContain(
      'if (lum * vAlpha < 0.012) discard;\n          gl_FragColor = vec4(vColor * tex, vAlpha);',
    );
    expect(points.material.fragmentShader.match(/texture2D/g)).toHaveLength(1);
    expect(points.material.fragmentShader).not.toContain('cos(');

    vfx.clear();
    probe.spawn(1_000, 0, -10, 0, 0, 0, 0xffffff, 1, 1, 0, 0, 0);
    const orthographic = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
    orthographic.updateMatrixWorld();
    vfx.prepareDraw(orthographic);
    expect(geometry.drawRange.count).toBe(1);
    expect(position.getX(0)).toBe(1_000);
  });

  it('preserves particle evolution, fade, attributes, expiry, and capacity overwrite', () => {
    installCanvasStub();
    const vfx = new Vfx(new THREE.Scene(), () => null);
    const probe = vfx as unknown as VfxProbe;
    const geometry = probe.points.geometry;
    probe.spriteRadiusSq[7] = 0.33;
    probe.spawn(1, 2, 3, 4, 5, 6, 0x804020, 2.5, 1, 2, 7, 0.75);

    vfx.update(0.2);
    expect([...probe.pos.subarray(0, 3)]).toEqual([
      expect.closeTo(1.8, 5),
      expect.closeTo(2.92, 5),
      expect.closeTo(4.2, 5),
    ]);
    expect(probe.vel[1]).toBeCloseTo(4.6);
    expect(probe.life[0]).toBeCloseTo(0.8);
    expect(probe.alphaAttr[0]).toBe(1);

    vfx.update(0.6);
    expect([...probe.pos.subarray(0, 3)]).toEqual([
      expect.closeTo(4.2, 5),
      expect.closeTo(4.96, 5),
      expect.closeTo(7.8, 5),
    ]);
    expect(probe.vel[1]).toBeCloseTo(3.4);
    expect(probe.alphaAttr[0]).toBeCloseTo(0.8);

    const camera = new THREE.OrthographicCamera(-100, 100, 100, -100, 0.1, 100);
    camera.position.z = 20;
    camera.updateMatrixWorld();
    vfx.prepareDraw(camera);
    expect(geometry.drawRange.count).toBe(1);
    const expectedColor = new THREE.Color(0x804020);
    const color = geometry.getAttribute('aColor') as THREE.InterleavedBufferAttribute;
    expect(color.getX(0)).toBeCloseTo(expectedColor.r);
    expect(color.getY(0)).toBeCloseTo(expectedColor.g);
    expect(color.getZ(0)).toBeCloseTo(expectedColor.b);
    expect((geometry.getAttribute('aSize') as THREE.InterleavedBufferAttribute).getX(0)).toBe(2.5);
    expect(
      (geometry.getAttribute('aAlpha') as THREE.InterleavedBufferAttribute).getX(0),
    ).toBeCloseTo(0.8);
    expect((geometry.getAttribute('aSprite') as THREE.InterleavedBufferAttribute).getX(0)).toBe(7);
    expect((geometry.getAttribute('aRot') as THREE.InterleavedBufferAttribute).getX(0)).toBe(0.75);
    expect(
      (geometry.getAttribute('aRadiusSq') as THREE.InterleavedBufferAttribute).getX(0),
    ).toBeCloseTo(0.33);

    vfx.update(0.21);
    vfx.prepareDraw(camera);
    expect(probe.activeCount).toBe(0);
    expect(probe.size[0]).toBe(0);
    expect(geometry.drawRange.count).toBe(0);
    vfx.clear();
    vfx.clear();
    expect(probe.activeCount).toBe(0);

    const capacityVfx = new Vfx(new THREE.Scene(), () => null);
    const capacityProbe = capacityVfx as unknown as VfxProbe;
    for (let i = 0; i <= 4_096; i++) {
      capacityProbe.spawn(i, 0, -10, 0, 0, 0, 0xffffff, 1, 1, 0, 0, 0);
    }
    capacityVfx.prepareDraw(camera);
    const capacityPosition = capacityProbe.points.geometry.getAttribute(
      'position',
    ) as THREE.InterleavedBufferAttribute;
    expect(capacityProbe.activeCount).toBe(4_096);
    expect(capacityProbe.points.geometry.drawRange.count).toBe(4_096);
    expect(capacityPosition.getX(0)).toBe(4_096);
    expect(capacityPosition.getX(1)).toBe(1);
    expect(capacityPosition.getX(4_095)).toBe(4_095);

    capacityProbe.life[0] = 0.05;
    capacityVfx.update(0.1);
    expect(capacityProbe.activeCount).toBe(4_095);
    expect(capacityProbe.activeSlots[0]).toBe(1);

    capacityProbe.head = 0;
    capacityProbe.spawn(8_192, 0, -10, 0, 0, 0, 0xffffff, 1, 1, 0, 0, 0);
    expect(capacityProbe.activeCount).toBe(4_096);
    expect([...capacityProbe.activeSlots.subarray(0, 3)]).toEqual([0, 1, 2]);
    capacityVfx.prepareDraw(camera);
    expect(capacityPosition.getX(0)).toBe(8_192);
    expect(capacityPosition.getX(1)).toBe(1);
  });

  it('keeps settled idle frames upload-free and rearms prewarm after context restore', () => {
    installCanvasStub();
    const vfx = new Vfx(new THREE.Scene(), () => null);
    const probe = vfx as unknown as VfxProbe;
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    camera.updateMatrixWorld();
    const initialVersion = probe.drawBuffer.version;
    const afterRender = probe.points.onAfterRender as unknown as () => void;

    expect(probe.points.visible).toBe(true);
    afterRender();
    expect(probe.cloudWarmed).toBe(true);
    expect(probe.points.visible).toBe(false);
    vfx.prepareDraw(camera);
    expect(probe.drawBuffer.version).toBe(initialVersion);
    expect(probe.drawBuffer.updateRanges).toEqual([]);
    expect(probe.points.visible).toBe(false);

    vfx.onContextRestored();
    expect(probe.cloudWarmed).toBe(false);
    expect(probe.points.visible).toBe(true);
    afterRender();
    expect(probe.cloudWarmed).toBe(true);
    expect(probe.points.visible).toBe(false);
  });

  it('builds the Gloamveil field behind the compile gate and forwards a context restore', () => {
    installCanvasStub();
    const scene = new THREE.Scene();
    const gated: THREE.Object3D[] = [];
    const sampled: [number, number][] = [];
    const vfx = new Vfx(
      scene,
      (_id, _frac, out) => (out ?? new THREE.Vector3()).set(7, 3, -2),
      undefined,
      (x, z) => {
        sampled.push([x, z]);
        return 0;
      },
      (target) => {
        gated.push(target);
        return new Promise(() => undefined);
      },
    );
    const root = scene.getObjectByName('gloam_field');
    // The renderer's gate holds the field from construction...
    expect(root).toBeDefined();
    const riftwalk = scene.getObjectByName('riftwalk');
    expect(riftwalk?.visible).toBe(false);
    expect(gated).toEqual([root, riftwalk]);
    expect(root?.visible).toBe(false);
    // ...its ground sampler is the one the pool is draped with...
    vfx.gloam.wearer(1, GLOAM_CUE_PRESENT, true, 0, 0);
    vfx.gloam.update(1 / 60, false);
    expect(sampled.length).toBeGreaterThan(1);
    expect(sampled[0]).toEqual([7, -2]);
    expect(vfx.gloam.stats().wearers).toBe(1);
    // ...and a restored context sends it back through the gate.
    if (root) root.visible = true;
    vfx.onContextRestored();
    expect(gated).toEqual([root, riftwalk, root, riftwalk]);
    expect(root?.visible).toBe(false);
    // clear and dispose reach it too.
    vfx.clear();
    expect(vfx.gloam.stats().wearers).toBe(0);
    vfx.dispose();
    expect(scene.getObjectByName('gloam_field')).toBeUndefined();
    expect(scene.getObjectByName('riftwalk')).toBeUndefined();
  });

  it('is driven by the renderer with its own ground sampler, gate and reduced-motion setting', () => {
    const source = readFileSync(
      fileURLToPath(new URL('../src/render/renderer.ts', import.meta.url)),
      'utf8',
    );
    // The field is draped with the renderer's seed-bound sampler and held by
    // its compile gate: both are handed to Vfx at construction.
    expect(source).toContain(
      'this.vfx = new Vfx(this.scene, vfxAnchor, offsetVfxAnchor, this.groundSample, gate);',
    );
    // One report per presented body in the form, never for the dead, with the
    // rig's own cue, whether it stands on something, its distance and where
    // its feet (or its mount's) touch the floor.
    const report = 'this.vfx.gloam.wearer(e.id, active.gloamCue(), settled, d2, ay);';
    const at = source.indexOf(report);
    expect(at).toBeGreaterThan(0);
    expect(source.indexOf(report, at + 1)).toBe(-1);
    const block = source.slice(source.lastIndexOf('if (!e.dead) {', at), at + report.length);
    expect(block.split('\n').length).toBeLessThan(8);
    expect(block).toContain('else if (hasShadowform) this.vfx.gloam.wearer(');
    // Inside the presented arm: a body out of view reports nothing.
    const presented = source.lastIndexOf('if (runCharacterPresentation) {', at);
    expect(presented).toBeGreaterThan(0);
    expect(at - presented).toBeLessThan(4000);
    expect(source).toContain('const settled = !airborne && !swimming && !visuallyDead;');
    // The frame is closed once, after the entity loop, with the viewer's
    // setting, right before the cloud it emits its glints into is advanced.
    const close = [
      ...source.matchAll(
        /this\.vfx\.gloam\.update\(dt, this\.reducedMotion\(\)\);\n\s*this\.vfx\.update\(dt, this\.reducedMotion\(\)\);/g,
      ),
    ];
    expect(close).toHaveLength(1);
    expect(close[0].index).toBeGreaterThan(at);
    // The form edge is forwarded every frame, and a body that is not
    // presented takes the off-screen tick, which is what calls an unseen
    // entry off (characters/gloam_climb.ts GloamPresence.idle).
    expect(source).toContain('active.setShadowform(hasShadowform);');
    expect(source).toContain('else active.advanceOffscreen(dt);');
  });

  it('packs particles against the final camera pose for every out-of-band render', () => {
    const source = readFileSync(
      fileURLToPath(new URL('../src/render/renderer.ts', import.meta.url)),
      'utf8',
    );
    // Every prepareDraw that feeds a render must pack against the FINAL camera
    // pose, so each render site is immediately preceded by updateMatrixWorld.
    // Pinned structurally: the previous version anchored on a neighbouring
    // block of unrelated camera-shake code, which drifted and left this test
    // failing for reasons that had nothing to do with the invariant.
    const renderSites = [
      ...source.matchAll(/this\.vfx\.prepareDraw\(this\.camera\);\n\s*if \(this\.post\)/g),
    ];
    expect(renderSites).toHaveLength(1);
    for (const site of renderSites) {
      // refreshFrozenWorldMatrix is the r185 explicit-refresh spelling for the
      // frozen camera (static_matrix.ts); a plain updateMatrixWorld() would
      // no longer compose it.
      expect(
        source.slice(0, site.index).trimEnd().endsWith('refreshFrozenWorldMatrix(this.camera);'),
      ).toBe(true);
    }
    // The main-path draw moved into presentFrame (src/render/frame_present.ts),
    // whose prepareDraw-then-render ORDER is behaviorally pinned in
    // tests/frame_present.test.ts; what remains here is the camera-pose
    // invariant at its call site: the only presentFrame call follows the
    // camera-shake updateMatrixWorld.
    // The call consumes its boolean return into the presented-frames counter
    // (phase 4 QA F4), so the pattern anchors the whole consuming statement.
    // Since the ClaudeCraft Studio import the call sits inside the authored-map
    // underworld mask's try/finally, so the result lands in `presented` first
    // and that flag feeds the counter straight after the unmask.
    const presentSites = [
      ...source.matchAll(/\n\s*presented = presentFrame\(host, dt, present\);/g),
    ];
    expect(presentSites).toHaveLength(1);
    expect(source.match(/presentFrame\(host, dt, present\)/g)).toHaveLength(1);
    expect(source).toMatch(
      /presented = presentFrame\(host, dt, present\);\n\s*\} finally \{\n\s*if \(underworld\) this\.underworld\.unmask\(\);\n\s*\}\n\s*if \(presented\) this\.presentedFrameCount\+\+;/,
    );
    for (const site of presentSites) {
      const before = source.slice(0, site.index).trimEnd();
      // The camera-shake refresh spells refreshFrozenWorldMatrix since the
      // r185 matrix gate (static_matrix.ts).
      expect(before.includes('refreshFrozenWorldMatrix(this.camera);')).toBe(true);
      expect(
        before.slice(before.lastIndexOf('refreshFrozenWorldMatrix(this.camera);')),
      ).not.toContain('this.camera.position');
    }
    expect(source).toContain(`async captureScreenshot(maxEdge = 1280, quality = 0.7)`);
    expect(source.match(/this\.vfx\.prepareDraw\(this\.camera\);/g)).toHaveLength(2);
    expect(source).toContain(`this.vfx.update(dt, this.reducedMotion());
    this.vfx.prepareDraw(this.camera);
    this.needleOfFateVfx.update(dt, this.reducedMotion());
    this.sentenceVfx.update(dt, this.reducedMotion());
    this.frozenOrbFx.update(dt);`);
    // A restore re-captures identity and rebinds the draw-stats session
    // (three replaces webgl.info on restore; see tests/draw_stats_core.test.ts)
    // BEFORE the reset registry notifies the vfx cloud, in that order.
    expect(source).toMatch(
      /rebindContextReaders: \(\) => \{\s+this\.captureGlIdentity\(\);\s+if \(this\.drawStats\) this\.drawStats = createLogicalFrameDrawStats\(this\.webgl\.info\);/,
    );
    const restore = readFileSync(
      fileURLToPath(new URL('../src/render/context_restore.ts', import.meta.url)),
      'utf8',
    );
    expect(restore).toMatch(
      /this\.surface\.rebindContextReaders\(\);[\s\S]{0,900}?runContextRestoreResets\(\);/,
    );
    const vfxSource = readFileSync(
      fileURLToPath(new URL('../src/render/vfx.ts', import.meta.url)),
      'utf8',
    );
    expect(vfxSource).toContain(
      "registerContextRestoreReset('vfx-cloud', this, (owner) => owner.onContextRestored());",
    );
  });
});
