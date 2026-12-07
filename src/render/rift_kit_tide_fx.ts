// Krellun, the Depthmaw (ranked-rift tide kit boss): the Undertow (a water
// vortex forming at the centre, the inward current dragging everyone in, then
// a breaking ring wave thrown outward with spray) and Abyssal Corruption (ink
// and tendrils on the marked player with a countdown ring, a holy column while
// they Purify, a cleansing burst or a violent dark rupture at the end).
//
// The breaking wave reuses the Buried Hoard tide wave's look: its curled crest
// cross-section (HOARD_TIDE_CREST_PROFILE) swept round a ring, drawn with the
// tide wave's own undulating vertex-colour water materials and droplet
// (HoardTideWaveResources). The wave-radius danger zone, the knock reach, the
// flow rings, the mark and its countdown are actionable and draw on every
// preset; spray, streaks and motes are garnish.

import * as THREE from 'three';
import type { RiftKitCorruptionView, RiftKitUndertowView } from '../sim/rift/rift_boss_kit/types';
import { floorVfxRenderOrder } from './floor_vfx_layer';
import {
  createHoardTideWaveResources,
  HOARD_TIDE_CREST_PROFILE,
  type HoardTideWaveResources,
} from './hoard_tide_wave_fx';
import {
  RIFT_KIT_CORRUPTION_INK,
  RIFT_KIT_PURIFY_COLOR,
  type RiftKitCorruptionPlan,
  type RiftKitPalette,
  type RiftKitWavePlan,
  riftKitCorruptionPlanInto,
  riftKitEffectKey,
  riftKitPalette,
  riftKitProgress,
  riftKitSmooth,
  riftKitUndertowFlowFraction,
  riftKitUndertowWavePlanInto,
} from './rift_boss_kit_fx_core';
import { BurstPool, type KitFx, kitCount, PhaseEdges } from './rift_kit_fx_kit';

const P: RiftKitPalette = riftKitPalette('tide');
const DRAPE_SEGMENTS = 72;
const FLOW_RINGS = 5;
const STREAKS = 18;
const WAVE_SEGMENTS = 72;
const CORRUPTION_SLOTS = 3;
const TENDRILS = 5;
const RUPTURE_RED = 0xff2a3a;

type Glow = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

/** The breaking wave as a ring: the tide crest profile swept round a unit
 *  circle (+z of the profile faces outward, the curl leads the travel). */
function ringWaveGeometry(foam: boolean): THREE.BufferGeometry {
  const rows = foam ? 4 : HOARD_TIDE_CREST_PROFILE.length;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  for (let s = 0; s <= WAVE_SEGMENTS; s++) {
    const a = (s / WAVE_SEGMENTS) * Math.PI * 2;
    const c = Math.cos(a);
    const n = Math.sin(a);
    for (let j = 0; j < rows; j++) {
      const [z, y] = HOARD_TIDE_CREST_PROFILE[foam ? j + 5 : j];
      const r = 1 + z * 0.11;
      positions.push(c * r, y, n * r);
      const high = y / 4.3;
      colors.push(
        foam ? 0.7 + high * 0.3 : 0.035 + high * 0.08,
        foam ? 0.95 : 0.22 + high * 0.52,
        foam ? 1 : 0.4 + high * 0.53,
      );
    }
  }
  for (let s = 0; s < WAVE_SEGMENTS; s++) {
    for (let j = 0; j < rows - 1; j++) {
      const i = s * rows + j;
      indices.push(i, i + rows, i + 1, i + 1, i + rows, i + rows + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  return g;
}

/** Three spiral arms in the XZ plane (radius 1), vertex colour fading out at
 *  the rim and the eye so the additive arms melt into the water. */
function spiralGeometry(): THREE.BufferGeometry {
  const steps = 44;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  for (let arm = 0; arm < 3; arm++) {
    const base = positions.length / 3;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const r = 0.06 + 0.94 * t;
      const a = (arm / 3) * Math.PI * 2 + t * Math.PI * 2.4;
      const w = 0.03 + 0.13 * t;
      for (const side of [-1, 1]) {
        const rr = r + side * w * 0.5;
        positions.push(Math.cos(a) * rr, 0, Math.sin(a) * rr);
        const k = Math.sin(t * Math.PI) ** 0.8;
        colors.push(k, k, k);
      }
      if (i < steps) {
        const o = base + i * 2;
        indices.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  return g;
}

/** Open funnel (wide top), vertex colour bright at the throat, dark at the lip. */
function funnelGeometry(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(1, 0.1, 1, 28, 6, true).translate(0, 0.5, 0);
  const pos = g.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const k = (1 - pos.getY(i)) ** 1.5;
    colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

/** One curling tendril (unit height), base at the origin. */
function tendrilGeometry(): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.18, 0.35, 0.05),
    new THREE.Vector3(0.05, 0.7, 0.2),
    new THREE.Vector3(-0.2, 0.95, 0.1),
    new THREE.Vector3(-0.12, 1.12, -0.12),
  ]);
  return new THREE.TubeGeometry(curve, 20, 0.05, 5, false);
}

interface CorruptionSlot {
  ink: Glow;
  countdown: Glow;
  rim: Glow;
  shell: Glow;
  tendrils: THREE.InstancedMesh;
  veins: THREE.InstancedMesh;
  column: Glow;
  columnCore: Glow;
  holyRing: Glow;
}

export class RiftKitTideFx {
  private readonly edges = new PhaseEdges();
  private readonly water: HoardTideWaveResources;
  private readonly spray: BurstPool;
  // Undertow.
  private readonly dangerFill: Glow;
  private readonly dangerRim: Glow;
  private readonly knockRing: Glow;
  private readonly fillPositions: Float32Array;
  private readonly rimPositions: Float32Array;
  private readonly spiral: Glow;
  private readonly eye: Glow;
  private readonly funnel: Glow;
  private readonly flow: Glow[] = [];
  private readonly streaks: THREE.InstancedMesh;
  private readonly waveBody: THREE.Mesh;
  private readonly waveLip: THREE.Mesh;
  private readonly waveFoam: Glow;
  private undertowKey = -1;
  private undertowY = 0;
  private spin = 0;
  // Corruption.
  private readonly slots: CorruptionSlot[] = [];
  /** Built once in the constructor: never a per-frame array literal. */
  private readonly hideEachFrame: THREE.Object3D[] = [];
  private readonly waveMeshes: readonly THREE.Mesh[];
  private readonly drapeMeshes: readonly Glow[];
  private slotCursor = 0;
  private readonly corruption: RiftKitCorruptionPlan = { ringRadius: 0, urgency: 0, pulseHz: 0 };
  private readonly wave: RiftKitWavePlan = { radius: 0, height: 0, alpha: 0 };
  private readonly dummy = new THREE.Object3D();
  private readonly red = new THREE.Color(RUPTURE_RED);
  private moteClock = 0;

  constructor(
    root: THREE.Group,
    private readonly fx: KitFx,
  ) {
    const { res, geo } = fx;
    this.water = createHoardTideWaveResources();
    this.spray = new BurstPool(
      root,
      res,
      this.water.droplet,
      160,
      'rift-kit-undertow-spray',
      7,
      this.water.sprayMat,
    );
    const mesh = (
      g: THREE.BufferGeometry,
      m: THREE.MeshBasicMaterial,
      name: string,
      step: number,
    ): Glow => {
      const out = new THREE.Mesh(g, m);
      out.name = name;
      out.visible = false;
      out.frustumCulled = false;
      out.renderOrder = floorVfxRenderOrder('encounter', step);
      root.add(out);
      return out;
    };

    // Terrain-draped danger zone, rewritten once per undertow (sampled at its start).
    this.fillPositions = new Float32Array((DRAPE_SEGMENTS + 1) * 3);
    const fillGeo = res.geo(new THREE.BufferGeometry());
    fillGeo.setAttribute('position', new THREE.BufferAttribute(this.fillPositions, 3));
    const fillIdx: number[] = [];
    for (let i = 0; i < DRAPE_SEGMENTS; i++) fillIdx.push(0, 1 + i, 1 + ((i + 1) % DRAPE_SEGMENTS));
    fillGeo.setIndex(fillIdx);
    this.rimPositions = new Float32Array(DRAPE_SEGMENTS * 2 * 3);
    const rimGeo = res.geo(new THREE.BufferGeometry());
    rimGeo.setAttribute('position', new THREE.BufferAttribute(this.rimPositions, 3));
    const rimIdx: number[] = [];
    for (let i = 0; i < DRAPE_SEGMENTS; i++) {
      const n = (i + 1) % DRAPE_SEGMENTS;
      rimIdx.push(i * 2, n * 2, n * 2 + 1, i * 2, n * 2 + 1, i * 2 + 1);
    }
    rimGeo.setIndex(rimIdx);
    this.dangerFill = mesh(fillGeo, res.wash(P.deep, 0), 'rift-kit-undertow-danger-fill', 8);
    this.dangerRim = mesh(rimGeo, res.glow(P.accent, 0), 'rift-kit-undertow-danger-rim', 10);
    this.knockRing = mesh(geo.thinRing, res.glow(P.primary, 0), 'rift-kit-undertow-knock-reach', 9);

    const spiralMat = res.gradient(0);
    spiralMat.color.setHex(P.accent);
    this.spiral = mesh(res.geo(spiralGeometry()), spiralMat, 'rift-kit-undertow-vortex', 12);
    this.eye = mesh(geo.disc, res.wash(0x02121f, 0), 'rift-kit-undertow-eye', 11);
    const funnelMat = res.gradient(0);
    funnelMat.color.setHex(P.primary);
    this.funnel = mesh(res.geo(funnelGeometry()), funnelMat, 'rift-kit-undertow-funnel', 20);
    for (let i = 0; i < FLOW_RINGS; i++) {
      this.flow.push(mesh(geo.ring, res.glow(P.accent, 0), `rift-kit-undertow-flow-${i}`, 13));
    }
    const streakGeo = res.geo(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
    this.streaks = new THREE.InstancedMesh(streakGeo, res.glow(P.core, 0.55), STREAKS);
    this.streaks.name = 'rift-kit-undertow-current';
    this.streaks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.streaks.frustumCulled = false;
    this.streaks.visible = false;
    this.streaks.renderOrder = floorVfxRenderOrder('encounter', 14);
    root.add(this.streaks);
    this.waveBody = new THREE.Mesh(res.geo(ringWaveGeometry(false)), this.water.bodyMat);
    this.waveLip = new THREE.Mesh(res.geo(ringWaveGeometry(true)), this.water.lipMat);
    for (const [m, name] of [
      [this.waveBody, 'rift-kit-undertow-wave'],
      [this.waveLip, 'rift-kit-undertow-wave-lip'],
    ] as const) {
      m.name = name;
      m.visible = false;
      m.frustumCulled = false;
      m.renderOrder = floorVfxRenderOrder('encounter', 19);
      root.add(m);
    }
    this.waveFoam = mesh(geo.ring, res.glow(P.core, 0), 'rift-kit-undertow-foam', 15);

    const tendrilGeo = res.geo(tendrilGeometry());
    for (let s = 0; s < CORRUPTION_SLOTS; s++) {
      const tendrils = new THREE.InstancedMesh(
        tendrilGeo,
        res.wash(RIFT_KIT_CORRUPTION_INK, 0.88),
        TENDRILS,
      );
      const veins = new THREE.InstancedMesh(tendrilGeo, res.glow(P.primary, 0.55), TENDRILS);
      for (const [m, name] of [
        [tendrils, `rift-kit-corruption-tendrils-${s}`],
        [veins, `rift-kit-corruption-veins-${s}`],
      ] as const) {
        m.name = name;
        m.visible = false;
        m.frustumCulled = false;
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.renderOrder = floorVfxRenderOrder('encounter', 20);
        root.add(m);
      }
      this.slots.push({
        ink: mesh(
          geo.disc,
          res.wash(RIFT_KIT_CORRUPTION_INK, 0),
          `rift-kit-corruption-ink-${s}`,
          11,
        ),
        countdown: mesh(geo.ring, res.glow(P.primary, 0), `rift-kit-corruption-countdown-${s}`, 16),
        rim: mesh(geo.thinRing, res.glow(P.accent, 0), `rift-kit-corruption-rim-${s}`, 15),
        shell: mesh(
          geo.sphere,
          res.wash(RIFT_KIT_CORRUPTION_INK, 0, THREE.BackSide),
          `rift-kit-corruption-shell-${s}`,
          19,
        ),
        tendrils,
        veins,
        column: mesh(
          geo.column,
          res.glow(RIFT_KIT_PURIFY_COLOR, 0),
          `rift-kit-purify-column-${s}`,
          20,
        ),
        columnCore: mesh(geo.column, res.glow(0xffffff, 0), `rift-kit-purify-core-${s}`, 21),
        holyRing: mesh(
          geo.ring,
          res.glow(RIFT_KIT_PURIFY_COLOR, 0),
          `rift-kit-purify-ring-${s}`,
          17,
        ),
      });
    }
    this.waveMeshes = [this.waveBody, this.waveLip];
    this.drapeMeshes = [this.dangerFill, this.dangerRim];
    this.hideEachFrame.push(
      this.dangerFill,
      this.dangerRim,
      this.knockRing,
      this.spiral,
      this.eye,
      this.funnel,
      this.waveBody,
      this.waveLip,
      this.waveFoam,
      this.streaks,
      ...this.flow,
    );
    for (const slot of this.slots) {
      this.hideEachFrame.push(
        slot.ink,
        slot.countdown,
        slot.rim,
        slot.shell,
        slot.tendrils,
        slot.veins,
        slot.column,
        slot.columnCore,
        slot.holyRing,
      );
    }
  }

  begin(): void {
    this.edges.begin();
    this.slotCursor = 0;
  }

  reset(): void {
    for (const m of this.hideEachFrame) m.visible = false;
  }

  end(dt: number): void {
    this.edges.end();
    this.spray.update(dt);
    this.moteClock += dt;
    if (this.moteClock > 0.1) this.moteClock = 0;
  }

  clear(): void {
    this.edges.clear();
    this.undertowKey = -1;
  }

  dispose(): void {
    this.water.dispose();
  }

  // ------------------------------------------------------------ undertow

  undertow(e: RiftKitUndertowView, instanceId: number, dt: number): void {
    const fx = this.fx;
    const key = riftKitEffectKey(instanceId, e.id);
    const entered = this.edges.enter(key, e.phase);
    if (key !== this.undertowKey) {
      this.undertowKey = key;
      this.drape(e.x, e.z, e.waveRadius);
    }
    const y = this.undertowY;
    const p = riftKitProgress(e.remaining, e.total);
    const t = fx.time;
    if (e.phase === 'wave') {
      if (entered) {
        fx.flashes.spawn(e.x, y + 1, e.z, 1, e.waveRadius * 0.7, 0.4, P.core, 0.7);
        fx.rings.spawn(
          e.x,
          y + 0.14,
          e.z,
          e.waveRadius * 0.4,
          e.knockRadius * 1.05,
          0.9,
          P.core,
          0.9,
        );
        fx.rings.spawn(
          e.x,
          y + 0.12,
          e.z,
          e.waveRadius * 0.3,
          e.waveRadius * 1.3,
          0.6,
          P.primary,
          1,
        );
        const sprays = kitCount(fx, 12);
        for (let i = 0; i < sprays; i++) {
          const a = (i / sprays) * Math.PI * 2;
          const r = e.waveRadius * 0.6;
          this.spray.emit(
            e.x + Math.cos(a) * r,
            y + 0.5,
            e.z + Math.sin(a) * r,
            6,
            9,
            9,
            0xffffff,
            1.1,
            0.16,
            16,
            0.8,
          );
        }
        fx.shake(0.42);
      }
      const w = riftKitUndertowWavePlanInto(
        this.wave,
        e.remaining,
        e.total,
        e.waveRadius,
        e.knockRadius,
      );
      for (const m of this.waveMeshes) {
        m.visible = w.alpha > 0.01;
        m.position.set(e.x, y + 0.05, e.z);
        m.scale.set(w.radius, Math.max(0.02, w.height * 0.5), w.radius);
      }
      this.water.bodyMat.opacity = 0.78 * w.alpha;
      this.water.lipMat.opacity = 0.94 * w.alpha;
      this.waveFoam.visible = true;
      this.waveFoam.position.set(e.x, y + 0.12, e.z);
      const fr = w.radius * 1.04;
      this.waveFoam.scale.set(fr, 1, fr);
      this.waveFoam.material.opacity = 0.7 * w.alpha;
      // A spray curtain riding the crest.
      if (!fx.low && this.moteClock === 0) {
        for (let i = 0; i < 6; i++) {
          const a = t * 3 + i * 1.047;
          this.spray.emit(
            e.x + Math.cos(a) * w.radius,
            y + w.height * 1.8,
            e.z + Math.sin(a) * w.radius,
            3,
            4,
            5,
            0xffffff,
            0.7,
            0.12,
            14,
            0.5,
          );
        }
      }
      return;
    }
    // Cast and pull: the danger zone, the knock reach and the vortex.
    const pull = e.phase === 'pull';
    const build = pull ? 1 : riftKitSmooth(p);
    const urgent = pull ? 0.8 + 0.2 * Math.sin(t * 10) : 0.7 + 0.15 * Math.sin(t * 5);
    this.dangerFill.visible = this.dangerRim.visible = this.knockRing.visible = true;
    this.dangerFill.material.opacity = (pull ? 0.42 : 0.18 + 0.2 * build) * urgent;
    this.dangerRim.material.opacity = (pull ? 1 : 0.55 + 0.4 * build) * urgent;
    this.knockRing.position.set(e.x, y + 0.1, e.z);
    this.knockRing.scale.set(e.knockRadius, 1, e.knockRadius);
    this.knockRing.material.opacity = pull ? 0.45 : 0.2 * build;
    this.spin += dt * (fx.calm ? 0.6 : pull ? 4.2 : 1.2 + 1.8 * build);
    this.spiral.visible = this.eye.visible = this.funnel.visible = true;
    const sr = e.waveRadius * (0.5 + 0.45 * build);
    this.spiral.position.set(e.x, y + 0.16, e.z);
    this.spiral.scale.set(sr, 1, sr);
    this.spiral.rotation.y = this.spin;
    this.spiral.material.opacity = (pull ? 0.95 : 0.35 + 0.55 * build) * urgent;
    const er = 0.6 + (pull ? 1.6 : 1.2 * build);
    this.eye.position.set(e.x, y + 0.13, e.z);
    this.eye.scale.set(er, 1, er);
    this.eye.material.opacity = 0.55 * build;
    this.funnel.position.set(e.x, y + 0.05, e.z);
    const fr = 0.8 + (pull ? 2.6 : 1.8 * build);
    this.funnel.scale.set(fr, 1.2 + (pull ? 2.4 : 1.8 * build), fr);
    this.funnel.rotation.y = -this.spin * 1.3;
    this.funnel.material.opacity = (pull ? 0.65 : 0.3 * build) * urgent;
    if (entered && !pull) {
      fx.rings.spawn(
        e.x,
        y + 0.12,
        e.z,
        e.waveRadius * 1.6,
        e.waveRadius * 0.4,
        0.8,
        P.primary,
        0.7,
      );
    }
    if (!pull) return;
    if (entered) {
      fx.rings.spawn(e.x, y + 0.12, e.z, e.knockRadius, 0.5, 1, P.core, 0.8);
      fx.shake(0.15);
    }
    // The current: rings and streaks rushing toward the eye.
    for (let i = 0; i < FLOW_RINGS; i++) {
      const f = riftKitUndertowFlowFraction(i, FLOW_RINGS, fx.calm ? t * 0.4 : t);
      const ring = this.flow[i];
      ring.visible = true;
      const r = Math.max(0.3, f * e.knockRadius);
      ring.position.set(e.x, y + 0.13, e.z);
      ring.scale.set(r, 1, r);
      ring.material.opacity = 0.55 * Math.sin(f * Math.PI);
    }
    if (fx.low) return;
    this.streaks.visible = true;
    for (let i = 0; i < STREAKS; i++) {
      const f = riftKitUndertowFlowFraction(i % 6, 6, t * 1.1 + i * 0.037);
      const r = 1 + f * (e.knockRadius - 1);
      const a = i * 2.39996 + this.spin * 0.5 + (1 - f) * 2.2;
      this.dummy.position.set(e.x + Math.cos(a) * r, y + 0.15, e.z + Math.sin(a) * r);
      // Tangent to the inward spiral.
      this.dummy.rotation.set(0, -a + 0.6, 0);
      const len = 0.6 + 1.6 * f;
      this.dummy.scale.set(0.09, 1, len * Math.sin(f * Math.PI));
      this.dummy.updateMatrix();
      this.streaks.setMatrixAt(i, this.dummy.matrix);
    }
    this.streaks.instanceMatrix.needsUpdate = true;
    if (this.moteClock === 0) {
      const a = t * 2.3;
      this.spray.emit(
        e.x + Math.cos(a) * e.waveRadius,
        y + 0.3,
        e.z + Math.sin(a) * e.waveRadius,
        3,
        2,
        3,
        0xffffff,
        0.6,
        0.1,
        10,
        1,
      );
    }
  }

  /** Samples the floor ONCE per undertow (the rift groundY closure is costly). */
  private drape(x: number, z: number, radius: number): void {
    const gy = this.fx.groundY;
    this.undertowY = gy(x, z);
    const f = this.fillPositions;
    f[0] = x;
    f[1] = this.undertowY + 0.07;
    f[2] = z;
    const inner = radius - Math.max(0.35, radius * 0.06);
    for (let i = 0; i < DRAPE_SEGMENTS; i++) {
      const a = (i / DRAPE_SEGMENTS) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const ox = x + c * radius;
      const oz = z + s * radius;
      const oy = gy(ox, oz);
      const o = (1 + i) * 3;
      f[o] = x + c * inner;
      f[o + 1] = oy + 0.07;
      f[o + 2] = z + s * inner;
      const r = i * 6;
      this.rimPositions[r] = ox;
      this.rimPositions[r + 1] = oy + 0.1;
      this.rimPositions[r + 2] = oz;
      this.rimPositions[r + 3] = x + c * inner;
      this.rimPositions[r + 4] = oy + 0.1;
      this.rimPositions[r + 5] = z + s * inner;
    }
    for (const m of this.drapeMeshes) {
      const attr = m.geometry.getAttribute('position') as THREE.BufferAttribute;
      attr.needsUpdate = true;
      m.geometry.computeBoundingSphere();
    }
  }

  // ------------------------------------------------------------ corruption

  corruptionMark(e: RiftKitCorruptionView, instanceId: number): void {
    const fx = this.fx;
    const entered = this.edges.enter(
      riftKitEffectKey(instanceId, e.id),
      e.phase === 'marked' && e.purifying ? 'purifying' : e.phase,
    );
    const a = fx.anchors.get(e.targetId);
    if (!a) return;
    const t = fx.time;
    if (e.phase === 'purified') {
      if (entered) {
        const cy = a.y + a.height * 0.5;
        fx.flashes.spawn(a.x, cy, a.z, 0.5, 3.2, 0.55, RIFT_KIT_PURIFY_COLOR, 1);
        fx.rings.spawn(a.x, a.y + 0.12, a.z, 0.4, 5.5, 0.8, RIFT_KIT_PURIFY_COLOR, 1);
        fx.columns.spawn(a.x, a.y, a.z, 0.8, 2, 0.8, RIFT_KIT_PURIFY_COLOR, 0.9, 12);
        fx.sparks.emit(
          a.x,
          a.y + 0.5,
          a.z,
          kitCount(fx, 30),
          3.5,
          8,
          RIFT_KIT_PURIFY_COLOR,
          1.3,
          0.13,
          -2,
          0.8,
        );
        fx.shards.emit(a.x, cy, a.z, kitCount(fx, 12), 5, 4, P.primary, 0.8, 0.2, 8);
      }
      return;
    }
    if (e.phase === 'rupture') {
      if (entered) {
        const cy = a.y + a.height * 0.45;
        fx.ink.emit(
          a.x,
          a.y + 0.4,
          a.z,
          kitCount(fx, 26),
          8,
          10,
          RIFT_KIT_CORRUPTION_INK,
          1.1,
          0.5,
          18,
          0.6,
        );
        fx.flashes.spawn(a.x, cy, a.z, 0.5, 3.5, 0.5, P.primary, 0.85);
        fx.rings.spawn(a.x, a.y + 0.13, a.z, 0.4, 7, 0.8, P.primary, 1);
        fx.rings.spawn(a.x, a.y + 0.11, a.z, 0.3, 4.5, 0.6, RUPTURE_RED, 0.8);
        fx.columns.spawn(a.x, a.y, a.z, 0.9, 2.4, 0.6, P.deep, 0.9, 8);
        fx.sparks.emit(a.x, cy, a.z, kitCount(fx, 24), 9, 6, P.accent, 0.8, 0.14, 9);
        fx.shake(0.4);
      }
      return;
    }
    const slot = this.slots[this.slotCursor++ % CORRUPTION_SLOTS];
    const plan = riftKitCorruptionPlanInto(this.corruption, e.remaining, e.total);
    const pulse = 0.75 + 0.25 * Math.sin(t * Math.PI * 2 * plan.pulseHz);
    const appear = Math.min(1, (e.total - e.remaining) / 0.4);
    // Ink pool and the countdown ring (teal shifting to red near the rupture).
    slot.ink.visible = slot.countdown.visible = slot.rim.visible = slot.shell.visible = true;
    slot.ink.position.set(a.x, a.y + 0.08, a.z);
    const ir = 1.35 + 0.1 * Math.sin(t * 1.3);
    slot.ink.scale.set(ir, 1, ir);
    slot.ink.material.opacity = 0.6 * appear;
    slot.countdown.position.set(a.x, a.y + 0.14, a.z);
    slot.countdown.scale.set(plan.ringRadius, 1, plan.ringRadius);
    slot.countdown.material.color.setHex(P.primary).lerp(this.red, plan.urgency);
    slot.countdown.material.opacity = (0.75 + 0.25 * plan.urgency) * pulse * appear;
    slot.rim.position.set(a.x, a.y + 0.12, a.z);
    slot.rim.scale.set(2.15, 1, 2.15);
    slot.rim.rotation.y = -t * 0.8;
    slot.rim.material.opacity = 0.5 * appear;
    slot.shell.position.set(a.x, a.y + a.height * 0.5, a.z);
    slot.shell.scale.set(a.height * 0.36, a.height * 0.58, a.height * 0.36);
    slot.shell.material.opacity = (0.22 + 0.12 * plan.urgency) * appear;
    if (!fx.low) {
      slot.tendrils.visible = slot.veins.visible = true;
      for (let i = 0; i < TENDRILS; i++) {
        const ang = (i / TENDRILS) * Math.PI * 2 + t * (fx.calm ? 0.1 : 0.45);
        const wave = fx.calm ? 1 : 0.85 + 0.2 * Math.sin(t * 3 + i * 1.9);
        this.dummy.position.set(a.x + Math.cos(ang) * 0.55, a.y + 0.05, a.z + Math.sin(ang) * 0.55);
        this.dummy.rotation.set(0, -ang + Math.PI / 2, Math.sin(t * 1.7 + i) * 0.25);
        const h = a.height * (0.55 + 0.25 * ((i * 0.618) % 1)) * wave * appear;
        this.dummy.scale.set(1.6, h, 1.6);
        this.dummy.updateMatrix();
        slot.tendrils.setMatrixAt(i, this.dummy.matrix);
        this.dummy.scale.set(0.7, h * 1.01, 0.7);
        this.dummy.updateMatrix();
        slot.veins.setMatrixAt(i, this.dummy.matrix);
      }
      slot.tendrils.instanceMatrix.needsUpdate = true;
      slot.veins.instanceMatrix.needsUpdate = true;
    }
    if (entered && e.phase === 'marked' && !e.purifying) {
      fx.ink.emit(
        a.x,
        a.y + 0.2,
        a.z,
        kitCount(fx, 12),
        3,
        5,
        RIFT_KIT_CORRUPTION_INK,
        0.7,
        0.3,
        12,
        0.4,
      );
      fx.rings.spawn(a.x, a.y + 0.12, a.z, 2.6, 1, 0.5, P.primary, 0.8);
    }
    if (!e.purifying) return;
    // The holy column while the Purify channel runs.
    const k = 0.8 + 0.2 * Math.sin(t * 7);
    slot.column.visible = slot.columnCore.visible = slot.holyRing.visible = true;
    slot.column.position.set(a.x, a.y, a.z);
    slot.column.scale.set(1.05, 11, 1.05);
    slot.column.material.opacity = 0.32 * k;
    slot.columnCore.position.set(a.x, a.y, a.z);
    slot.columnCore.scale.set(0.38, 11, 0.38);
    slot.columnCore.material.opacity = 0.4 * k;
    slot.holyRing.position.set(a.x, a.y + 0.15, a.z);
    slot.holyRing.scale.set(1.5, 1, 1.5);
    slot.holyRing.rotation.y = t;
    slot.holyRing.material.opacity = 0.85 * k;
    if (entered)
      fx.flashes.spawn(a.x, a.y + a.height * 0.6, a.z, 0.4, 2, 0.35, RIFT_KIT_PURIFY_COLOR, 0.8);
    if (!fx.low && this.moteClock === 0) {
      fx.sparks.emit(a.x, a.y + 0.2, a.z, 3, 0.4, 4, RIFT_KIT_PURIFY_COLOR, 1.2, 0.1, -1.5, 0.9);
    }
  }
}
