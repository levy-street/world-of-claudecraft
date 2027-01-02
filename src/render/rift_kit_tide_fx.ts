// Krellun, the Depthmaw (ranked-rift tide kit boss): the Undertow (a water
// vortex forming at the centre, the inward current dragging everyone in, then
// a breaking ring wave thrown outward with spray) and Abyssal Corruption:
// every player's personal bar drawn on their body (a faint ink stain and a
// couple of short tendrils that grow with the bar; past ~60 % a dark shroud,
// taller tendrils and a tightening pressure ring that shifts red near full),
// a holy column while they Purify, and the violent dark rupture of a full
// bar. The pools a Purify leaves and the tentacles are rift_kit_abyss_fx.ts.
//
// The breaking wave reuses the Buried Hoard tide wave's look: its curled crest
// cross-section (HOARD_TIDE_CREST_PROFILE) swept round a ring, drawn with the
// tide wave's own undulating vertex-colour water materials and droplet
// (HoardTideWaveResources). The wave-radius danger zone, the knock reach, the
// flow rings, the corruption stain, its shroud and pressure ring are
// actionable and draw on every preset; spray, streaks, tendrils and motes are garnish. Soft edges are
// baked into vertex colour (rift_kit_tide_geometry.ts) so the water and the
// light read as translucent, never as opaque bands that hide players.

import * as THREE from 'three';
import type {
  RiftKitCorruptionView,
  RiftKitPoolView,
  RiftKitRuptureView,
  RiftKitTentacleLashView,
  RiftKitTentacleView,
  RiftKitUndertowView,
} from '../sim/rift/rift_boss_kit/types';
import { floorVfxRenderOrder } from './floor_vfx_layer';
import { createHoardTideWaveResources, type HoardTideWaveResources } from './hoard_tide_wave_fx';
import {
  RIFT_KIT_CORRUPTION_INK,
  RIFT_KIT_PURIFY_COLOR,
  type RiftKitPalette,
  type RiftKitWavePlan,
  riftKitEffectKey,
  riftKitPalette,
  riftKitProgress,
  riftKitSmooth,
  riftKitUndertowFlowFraction,
  riftKitUndertowWavePlanInto,
} from './rift_boss_kit_fx_core';
import { RiftKitAbyssFx } from './rift_kit_abyss_fx';
import { BurstPool, type KitAnchor, type KitFx, kitCount, PhaseEdges } from './rift_kit_fx_kit';
import {
  RIFT_KIT_CORRUPTION_TENDRILS,
  type RiftKitCorruptionLook,
  riftKitCorruptionLookInto,
} from './rift_kit_mechanics_fx_core';
import {
  funnelGeometry,
  inkVeinGeometry,
  ringWaveGeometry,
  softBeamGeometry,
  softRingGeometry,
  spiralGeometry,
  tendrilGeometry,
} from './rift_kit_tide_geometry';

const P: RiftKitPalette = riftKitPalette('tide');
/** The corruption's own glow: a deep abyssal teal, dimmer than the kit's
 *  primary (playtest: the full-strength teal veins and aura read as neon, not
 *  as ink welling up). The pressure ring keeps the bright primary. */
const ABYSS_GLOW = 0x148a80;
const DRAPE_SEGMENTS = 72;
const FLOW_RINGS = 5;
const STREAKS = 18;
const CORRUPTION_SLOTS = 5;
const TENDRILS = RIFT_KIT_CORRUPTION_TENDRILS;
const RUPTURE_RED = 0xff2a3a;

type Glow = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

interface CorruptionSlot {
  ink: Glow;
  inkVeins: Glow;
  aura: Glow;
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
  private readonly eyeCore: Glow;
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
  private readonly corruption: RiftKitCorruptionLook = {
    k: 0,
    shown: false,
    ink: 0,
    inkRadius: 0,
    veins: 0,
    heavy: 0,
    urgency: 0,
    tendrils: 0,
    tendrilHeight: 0,
    shroud: 0,
    ringRadius: 0,
    pulseHz: 0,
  };
  /** Roster slots purifying last frame (a fresh channel flashes once). */
  private purifyMask = 0;
  /** The corruption pools and the tentacles (rift_kit_abyss_fx.ts). */
  private readonly abyss: RiftKitAbyssFx;
  private readonly wave: RiftKitWavePlan = { radius: 0, height: 0, alpha: 0 };
  private readonly dummy = new THREE.Object3D();
  private readonly red = new THREE.Color(RUPTURE_RED);
  private moteClock = 0;

  constructor(
    root: THREE.Group,
    private readonly fx: KitFx,
  ) {
    const { res, geo } = fx;
    this.abyss = new RiftKitAbyssFx(root, fx);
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
    this.eyeCore = mesh(geo.disc, res.wash(0x000306, 0), 'rift-kit-undertow-eye-core', 11);
    const funnelMat = res.gradient(0);
    funnelMat.color.setHex(P.primary);
    this.funnel = mesh(res.geo(funnelGeometry()), funnelMat, 'rift-kit-undertow-funnel', 20);
    const flowGeo = res.geo(softRingGeometry(0.9));
    for (let i = 0; i < FLOW_RINGS; i++) {
      const flowMat = res.gradient(0);
      flowMat.color.setHex(P.accent);
      this.flow.push(mesh(flowGeo, flowMat, `rift-kit-undertow-flow-${i}`, 13));
    }
    const streakGeo = res.geo(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
    this.streaks = new THREE.InstancedMesh(streakGeo, res.glow(P.core, 0.4), STREAKS);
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
    const beamGeo = res.geo(softBeamGeometry());
    const auraGeo = res.geo(softBeamGeometry(0.2));
    const veinGeo = res.geo(inkVeinGeometry());
    const tinted = (color: number): THREE.MeshBasicMaterial => {
      const m = res.gradient(0);
      m.color.setHex(color);
      return m;
    };
    for (let s = 0; s < CORRUPTION_SLOTS; s++) {
      const tendrils = new THREE.InstancedMesh(
        tendrilGeo,
        res.wash(RIFT_KIT_CORRUPTION_INK, 0.88),
        TENDRILS,
      );
      const veins = new THREE.InstancedMesh(tendrilGeo, res.glow(ABYSS_GLOW, 0.5), TENDRILS);
      for (const [m, name, step] of [
        [tendrils, `rift-kit-corruption-tendrils-${s}`, 20],
        // After the ink so the teal glow shows through the dark tendrils.
        [veins, `rift-kit-corruption-veins-${s}`, 21],
      ] as const) {
        m.name = name;
        m.visible = false;
        m.frustumCulled = false;
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.renderOrder = floorVfxRenderOrder('encounter', step);
        root.add(m);
      }
      this.slots.push({
        ink: mesh(
          geo.disc,
          res.wash(RIFT_KIT_CORRUPTION_INK, 0),
          `rift-kit-corruption-ink-${s}`,
          11,
        ),
        inkVeins: mesh(veinGeo, tinted(P.primary), `rift-kit-corruption-ink-veins-${s}`, 12),
        aura: mesh(auraGeo, tinted(ABYSS_GLOW), `rift-kit-corruption-aura-${s}`, 22),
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
        column: mesh(beamGeo, tinted(RIFT_KIT_PURIFY_COLOR), `rift-kit-purify-column-${s}`, 20),
        columnCore: mesh(beamGeo, tinted(0xffffff), `rift-kit-purify-core-${s}`, 21),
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
      this.eyeCore,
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
        slot.inkVeins,
        slot.aura,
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
    this.abyss.begin();
  }

  reset(): void {
    for (const m of this.hideEachFrame) m.visible = false;
    this.abyss.reset();
  }

  end(dt: number): void {
    this.edges.end();
    this.spray.update(dt);
    this.moteClock += dt;
    if (this.moteClock > 0.1) this.moteClock = 0;
    this.abyss.end(dt);
  }

  clear(): void {
    this.edges.clear();
    this.undertowKey = -1;
    this.purifyMask = 0;
    this.abyss.clear();
  }

  pool(e: RiftKitPoolView, instanceId: number): void {
    this.abyss.pool(e, instanceId);
  }

  tentacle(e: RiftKitTentacleView, instanceId: number): void {
    this.abyss.tentacle(e, instanceId);
  }

  tentacleLash(e: RiftKitTentacleLashView, instanceId: number): void {
    this.abyss.tentacleLash(e, instanceId);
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
    // The fill is a faint deepening of the water; the crisp rims carry the read.
    this.dangerFill.material.opacity = (pull ? 0.22 : 0.09 + 0.1 * build) * urgent;
    this.dangerRim.material.opacity = (pull ? 1 : 0.55 + 0.4 * build) * urgent;
    this.knockRing.position.set(e.x, y + 0.1, e.z);
    this.knockRing.scale.set(e.knockRadius, 1, e.knockRadius);
    this.knockRing.material.opacity = pull ? 0.45 : 0.2 * build;
    this.spin += dt * (fx.calm ? 0.6 : pull ? 4.2 : 1.2 + 1.8 * build);
    this.spiral.visible = this.eye.visible = this.eyeCore.visible = this.funnel.visible = true;
    const sr = e.waveRadius * (0.5 + 0.45 * build);
    this.spiral.position.set(e.x, y + 0.16, e.z);
    this.spiral.scale.set(sr, 1, sr);
    this.spiral.rotation.y = this.spin;
    this.spiral.material.opacity = (pull ? 0.6 : 0.2 + 0.35 * build) * urgent;
    // The eye: a dark well with a near-black throat, deepening as it builds.
    const er = 0.7 + (pull ? 1.9 : 1.4 * build);
    this.eye.position.set(e.x, y + 0.13, e.z);
    this.eye.scale.set(er, 1, er);
    this.eye.material.opacity = 0.7 * build;
    this.eyeCore.position.set(e.x, y + 0.135, e.z);
    const ec = er * 0.5;
    this.eyeCore.scale.set(ec, 1, ec);
    this.eyeCore.material.opacity = 0.85 * build;
    this.funnel.position.set(e.x, y + 0.05, e.z);
    const fr = 0.8 + (pull ? 2.6 : 1.8 * build);
    this.funnel.scale.set(fr, 1.2 + (pull ? 2.4 : 1.8 * build), fr);
    this.funnel.rotation.y = -this.spin * 1.3;
    this.funnel.material.opacity = (pull ? 0.38 : 0.18 * build) * urgent;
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
      ring.material.opacity = 0.42 * Math.sin(f * Math.PI);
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
      this.dummy.scale.set(0.05, 1, len * Math.sin(f * Math.PI));
      this.dummy.updateMatrix();
      this.streaks.setMatrixAt(i, this.dummy.matrix);
    }
    this.streaks.instanceMatrix.needsUpdate = true;
    if (this.moteClock === 0) {
      // Foam flecks thrown up along the inward spiral.
      for (let i = 0; i < 3; i++) {
        const r = e.waveRadius * (0.35 + 0.32 * i);
        const a = t * 2.3 + i * 2.1 - this.spin * 0.5;
        this.spray.emit(
          e.x + Math.cos(a) * r,
          y + 0.25,
          e.z + Math.sin(a) * r,
          2,
          1.5,
          2.5,
          0xffffff,
          0.55,
          0.08,
          10,
          0.6,
        );
      }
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

  /** Every player's corruption bar on their body, and the Purify channel. */
  corruptionMark(e: RiftKitCorruptionView, _instanceId: number): void {
    const fx = this.fx;
    let used = 0;
    let mask = 0;
    for (let i = 0; i < e.entries.length && used < CORRUPTION_SLOTS; i++) {
      const entry = e.entries[i];
      const look = riftKitCorruptionLookInto(this.corruption, entry.value, e.max);
      if (!look.shown && !entry.purifying) continue;
      const a = fx.anchors.get(entry.id);
      if (!a?.live) continue;
      const slot = this.slots[used++];
      if (look.shown) this.drawCorruption(slot, a, look, i);
      if (!entry.purifying) continue;
      const bit = i < 30 ? 1 << i : 0;
      mask |= bit;
      this.drawPurify(slot, a, bit !== 0 && (this.purifyMask & bit) === 0);
    }
    this.purifyMask = mask;
  }

  /** A full bar ruptured: a violent burst of ink and abyssal light. */
  rupture(e: RiftKitRuptureView, instanceId: number): void {
    const fx = this.fx;
    if (!this.edges.enter(riftKitEffectKey(instanceId, e.id), 'rupture')) return;
    const a = fx.anchors.get(e.targetId);
    if (!a) return;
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

  /** One player's stain: ink and veins grow with the bar; past ~60 % the
   *  shroud, aura and the pressure ring join; tendrils are garnish. */
  private drawCorruption(
    slot: CorruptionSlot,
    a: KitAnchor,
    look: RiftKitCorruptionLook,
    index: number,
  ): void {
    const fx = this.fx;
    const t = fx.time;
    const pulse = fx.calm ? 1 : 0.75 + 0.25 * Math.sin(t * Math.PI * 2 * look.pulseHz + index);
    slot.ink.visible = slot.inkVeins.visible = true;
    slot.ink.position.set(a.x, a.y + 0.08, a.z);
    const ir = look.inkRadius * (fx.calm ? 1 : 1 + 0.05 * Math.sin(t * 1.3 + index));
    slot.ink.scale.set(ir, 1, ir);
    slot.ink.material.opacity = look.ink;
    slot.inkVeins.position.set(a.x, a.y + 0.1, a.z);
    const vr = ir * 1.08;
    slot.inkVeins.scale.set(vr, 1, vr);
    slot.inkVeins.rotation.y = t * 0.12 + index;
    slot.inkVeins.material.color.setHex(P.primary).lerp(this.red, look.urgency * 0.7);
    slot.inkVeins.material.opacity = look.veins * (0.7 + 0.3 * pulse);
    if (look.heavy > 0.01) {
      slot.countdown.visible = slot.rim.visible = slot.shell.visible = slot.aura.visible = true;
      slot.countdown.position.set(a.x, a.y + 0.14, a.z);
      slot.countdown.scale.set(look.ringRadius, 1, look.ringRadius);
      slot.countdown.material.color.setHex(P.primary).lerp(this.red, look.urgency);
      slot.countdown.material.opacity =
        Math.min(1, (0.8 + 0.3 * look.urgency) * pulse) * look.heavy;
      slot.rim.position.set(a.x, a.y + 0.12, a.z);
      slot.rim.scale.set(2.15, 1, 2.15);
      slot.rim.rotation.y = -t * 0.8;
      slot.rim.material.opacity = 0.38 * look.heavy;
      // A dark shroud hugging the body, edged by a teal abyssal glow that
      // still reads at distance on another player.
      slot.shell.position.set(a.x, a.y + a.height * 0.5, a.z);
      slot.shell.scale.set(a.height * 0.34, a.height * 0.6, a.height * 0.34);
      slot.shell.material.opacity = Math.min(0.8, look.shroud);
      slot.aura.position.set(a.x, a.y, a.z);
      const aw = a.height * (0.5 + 0.06 * pulse + 0.08 * look.urgency);
      slot.aura.scale.set(aw, a.height * (1.45 + 0.25 * look.urgency), aw);
      slot.aura.rotation.y = t * 0.4;
      slot.aura.material.color.setHex(ABYSS_GLOW).lerp(this.red, look.urgency * 0.6);
      slot.aura.material.opacity = Math.min(
        0.75,
        (0.32 + 0.2 * pulse + 0.25 * look.urgency) * look.heavy,
      );
      // Dark ink smoke boiling up off them (garnish; the shroud already reads).
      if (!fx.low && this.moteClock === 0) {
        fx.dust.emit(
          a.x,
          a.y + 0.25,
          a.z,
          1 + Math.round(2 * look.heavy + 2 * look.urgency),
          0.35,
          1.5 + look.urgency,
          RIFT_KIT_CORRUPTION_INK,
          1.1,
          0.5 + 0.2 * look.urgency,
          -0.4,
          0.45,
        );
      }
    }
    if (fx.low || look.tendrils <= 0) return;
    slot.tendrils.visible = slot.veins.visible = true;
    const n = Math.min(TENDRILS, look.tendrils);
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + index + t * (fx.calm ? 0.1 : 0.45);
      const wave = fx.calm ? 1 : 0.85 + 0.2 * Math.sin(t * 3 + i * 1.9);
      const d = 0.32 + 0.2 * look.k + 0.12 * look.heavy;
      this.dummy.position.set(a.x + Math.cos(ang) * d, a.y + 0.05, a.z + Math.sin(ang) * d);
      const writhe = fx.calm ? 0 : Math.sin(t * 2.3 + i * 1.3) * 0.35;
      this.dummy.rotation.set(writhe * 0.5, -ang + Math.PI / 2, Math.sin(t * 1.7 + i) * 0.3);
      const h = a.height * look.tendrilHeight * (0.75 + 0.3 * ((i * 0.618) % 1)) * wave;
      const w = 1 + 0.6 * look.k + 0.7 * look.heavy;
      this.dummy.scale.set(w, h, w);
      this.dummy.updateMatrix();
      slot.tendrils.setMatrixAt(i, this.dummy.matrix);
      this.dummy.scale.set(w * 0.55, h * 1.01, w * 0.55);
      this.dummy.updateMatrix();
      slot.veins.setMatrixAt(i, this.dummy.matrix);
    }
    slot.tendrils.count = slot.veins.count = n;
    slot.tendrils.instanceMatrix.needsUpdate = true;
    slot.veins.instanceMatrix.needsUpdate = true;
  }

  /** The Purify channel: a slim, soft additive shaft of light (bright at the
   *  foot, fading to nothing at the top) that lights the player instead of
   *  covering them, a holy ring, and motes rising through it. */
  private drawPurify(slot: CorruptionSlot, a: KitAnchor, fresh: boolean): void {
    const fx = this.fx;
    const t = fx.time;
    const k = fx.calm ? 1 : 0.85 + 0.15 * Math.sin(t * 7);
    slot.column.visible = slot.columnCore.visible = slot.holyRing.visible = true;
    slot.column.position.set(a.x, a.y, a.z);
    slot.column.scale.set(0.36, 10, 0.36);
    slot.column.rotation.y = t * 0.5;
    slot.column.material.opacity = 0.34 * k;
    slot.columnCore.position.set(a.x, a.y, a.z);
    slot.columnCore.scale.set(0.12, 10, 0.12);
    slot.columnCore.rotation.y = -t * 0.5;
    slot.columnCore.material.opacity = 0.3 * k;
    slot.holyRing.position.set(a.x, a.y + 0.15, a.z);
    slot.holyRing.scale.set(1.1, 1, 1.1);
    slot.holyRing.rotation.y = t;
    slot.holyRing.material.opacity = 0.7 * k;
    if (fresh) {
      fx.flashes.spawn(a.x, a.y + a.height * 0.6, a.z, 0.3, 1.4, 0.3, RIFT_KIT_PURIFY_COLOR, 0.5);
    }
    if (!fx.low && this.moteClock === 0) {
      fx.sparks.emit(
        a.x,
        a.y + 0.3,
        a.z,
        4,
        0.25,
        2.6,
        RIFT_KIT_PURIFY_COLOR,
        1.6,
        0.07,
        -1.2,
        0.35,
      );
    }
  }
}
