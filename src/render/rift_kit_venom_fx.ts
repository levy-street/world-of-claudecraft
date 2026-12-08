// Zhyra, the Silkmother (ranked-rift venom kit boss): the Ceiling Ambush (a
// silk line hauling her up, then ONLY her spider shadow creeping across the
// floor after its prey with a venom danger rim, a hot flare while it locks,
// and a heavy impact with a venom splash when she drops), the Silken Snare
// threads (faint glowing silk lines on the floor, a slow shimmer, a recoil
// when one snaps), and her pounce (a web strand from where she leapt to the
// player who touched a thread).
//
// The shadow, its rim and lock flare, the impact and the threads are REQUIRED
// layers and draw on every preset: a thread is subtle by design but never
// fades below RIFT_KIT_THREAD_MIN_CORE once set. The silk line and the
// shimmer motes are garnish.

import * as THREE from 'three';
import type {
  RiftKitAmbushView,
  RiftKitPounceView,
  RiftKitThreadsView,
} from '../sim/rift/rift_boss_kit/types';
import { floorVfxRenderOrder } from './floor_vfx_layer';
import {
  type RiftKitPalette,
  riftKitEffectKey,
  riftKitJitterBucket,
  riftKitPalette,
  riftKitProgress,
} from './rift_boss_kit_fx_core';
import { type KitFx, kitCount, PhaseEdges } from './rift_kit_fx_kit';
import { GlowSlots, type KitGlow } from './rift_kit_fx_slots';
import {
  RIFT_KIT_SPIDER_FLOATS,
  type RiftKitShadowPlan,
  type RiftKitThreadLook,
  riftKitShadowPlanInto,
  riftKitSpiderShadowInto,
  riftKitThreadLookInto,
} from './rift_kit_phase2_fx_core';

const P: RiftKitPalette = riftKitPalette('venom');
/** The silk's pale green-white (threads and strands). */
const SILK = 0xe6ffd0;
const SHADOW = 0x050803;
const THREAD_SLOTS = 10;

export class RiftKitVenomFx {
  private readonly edges = new PhaseEdges();
  private readonly shadow: KitGlow;
  private readonly shadowCore: KitGlow;
  private readonly rim: KitGlow;
  private readonly splashReach: KitGlow;
  private readonly lock: KitGlow;
  private readonly threadCore: GlowSlots;
  private readonly threadGlow: GlowSlots;
  private readonly threadAnchors: GlowSlots;
  private readonly plan: RiftKitShadowPlan = { size: 1, dark: 0, rim: 0, flare: 0, sway: 0 };
  private readonly look: RiftKitThreadLook = { length: 1, core: 0, halo: 0 };
  /** Threads already snapped per web (bit per thread), for the one-shot recoil. */
  private readonly snapped = new Map<number, number>();
  private moteClock = 0;

  constructor(
    root: THREE.Group,
    private readonly fx: KitFx,
  ) {
    const { res, geo } = fx;
    const spider = res.geo(new THREE.BufferGeometry());
    spider.setAttribute(
      'position',
      new THREE.BufferAttribute(
        riftKitSpiderShadowInto(new Float32Array(RIFT_KIT_SPIDER_FLOATS)),
        3,
      ),
    );
    spider.computeBoundingSphere();
    const mk = (
      g: THREE.BufferGeometry,
      material: THREE.MeshBasicMaterial,
      name: string,
      step: number,
    ): KitGlow => {
      const m = new THREE.Mesh(g, material);
      m.name = name;
      m.visible = false;
      m.frustumCulled = false;
      m.renderOrder = floorVfxRenderOrder('encounter', step);
      root.add(m);
      return m;
    };
    // The silhouette is normal-blended dark (a shadow subtracts light); the
    // soft disc under it is the umbra that reads on any floor colour.
    this.shadowCore = mk(geo.disc, res.wash(SHADOW, 0), 'rift-kit-ambush-shadow-umbra', 10);
    this.shadow = mk(spider, res.wash(SHADOW, 0), 'rift-kit-ambush-shadow', 11);
    this.rim = mk(geo.ring, res.glow(P.primary, 0), 'rift-kit-ambush-rim', 13);
    this.splashReach = mk(geo.thinRing, res.glow(P.accent, 0), 'rift-kit-ambush-splash-reach', 12);
    this.lock = mk(geo.disc, res.glow(P.primary, 0), 'rift-kit-ambush-lock', 12);
    const strip = res.geo(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
    this.threadCore = new GlowSlots(
      root,
      res,
      strip,
      SILK,
      THREAD_SLOTS,
      'rift-kit-thread-core',
      13,
    );
    this.threadGlow = new GlowSlots(
      root,
      res,
      strip,
      P.primary,
      THREAD_SLOTS,
      'rift-kit-thread-glow',
      12,
    );
    this.threadAnchors = new GlowSlots(
      root,
      res,
      geo.sphere,
      SILK,
      THREAD_SLOTS * 2,
      'rift-kit-thread-anchor',
      14,
    );
  }

  begin(): void {
    this.edges.begin();
  }

  reset(): void {
    this.shadow.visible = this.shadowCore.visible = false;
    this.rim.visible = this.splashReach.visible = this.lock.visible = false;
    this.threadCore.reset();
    this.threadGlow.reset();
    this.threadAnchors.reset();
  }

  end(dt: number): void {
    this.edges.end();
    this.moteClock += dt;
    if (this.moteClock > 0.15) this.moteClock = 0;
    if (this.snapped.size > 8) this.snapped.clear();
  }

  clear(): void {
    this.edges.clear();
    this.snapped.clear();
  }

  // ------------------------------------------------------------ ambush

  ambush(e: RiftKitAmbushView, instanceId: number): void {
    const fx = this.fx;
    const entered = this.edges.enter(riftKitEffectKey(instanceId, e.id), e.phase);
    const y = fx.groundY(e.x, e.z);
    const boss = fx.anchors.get(e.bossId);
    if (e.phase === 'drop') {
      if (entered) {
        fx.flashes.spawn(e.x, y + 0.8, e.z, 0.5, e.radius * 1.1, 0.45, P.core, 1);
        fx.rings.spawn(e.x, y + 0.13, e.z, 0.4, e.radius * 1.4, 0.5, P.core, 1);
        fx.rings.spawn(e.x, y + 0.11, e.z, 0.6, e.splashRadius * 1.05, 0.75, P.primary, 0.95);
        fx.columns.spawn(e.x, y, e.z, e.radius * 0.4, e.radius * 0.7, 0.4, P.primary, 0.75, 5);
        fx.ink.emit(
          e.x,
          y + 0.3,
          e.z,
          kitCount(fx, 26),
          9,
          6,
          P.primary,
          1.1,
          0.4,
          14,
          e.radius * 0.4,
        );
        fx.shards.emit(e.x, y + 0.3, e.z, kitCount(fx, 18), 7, 7, P.accent, 1, 0.3, 14, 0.8);
        fx.sparks.emit(e.x, y + 0.4, e.z, kitCount(fx, 24), 10, 3, P.accent, 0.7, 0.12, 6, 1);
        fx.shake(0.5);
      }
      const p = riftKitProgress(e.remaining, e.total);
      // The splash stain lingers as the shadow lifts.
      this.shadowCore.visible = true;
      this.shadowCore.position.set(e.x, y + 0.07, e.z);
      const s = e.splashRadius * (0.6 + 0.4 * p);
      this.shadowCore.scale.set(s, 1, s);
      this.shadowCore.material.color.setHex(P.deep);
      this.shadowCore.material.opacity = 0.5 * (1 - p);
      return;
    }
    const plan = riftKitShadowPlanInto(
      this.plan,
      e.phase,
      e.remaining,
      e.total,
      e.radius,
      fx.time,
      fx.calm,
    );
    // Track the prey so the shadow's head points where it is creeping.
    const prey = fx.anchors.get(e.preyId);
    const facing = prey ? Math.atan2(prey.x - e.x, prey.z - e.z) : 0;
    this.shadow.visible = this.shadowCore.visible = this.rim.visible = true;
    this.shadow.position.set(e.x, y + 0.09, e.z);
    this.shadow.rotation.set(0, facing + plan.sway, 0);
    this.shadow.scale.set(plan.size, 1, plan.size);
    this.shadow.material.opacity = plan.dark;
    this.shadowCore.position.set(e.x, y + 0.08, e.z);
    this.shadowCore.scale.set(plan.size * 0.75, 1, plan.size * 0.75);
    this.shadowCore.material.color.setHex(SHADOW);
    this.shadowCore.material.opacity = plan.dark * 0.55;
    this.rim.position.set(e.x, y + 0.12, e.z);
    this.rim.scale.set(e.radius, 1, e.radius);
    this.rim.material.color.setHex(plan.flare > 0 ? P.core : P.primary);
    this.rim.material.opacity = plan.rim;
    this.splashReach.visible = true;
    this.splashReach.position.set(e.x, y + 0.1, e.z);
    this.splashReach.scale.set(e.splashRadius, 1, e.splashRadius);
    this.splashReach.material.opacity = 0.25 + 0.35 * plan.flare;
    if (e.phase === 'lock') {
      this.lock.visible = true;
      this.lock.position.set(e.x, y + 0.1, e.z);
      this.lock.scale.set(e.radius, 1, e.radius);
      this.lock.material.opacity = 0.45 * plan.flare;
      if (entered) {
        fx.flashes.spawn(e.x, y + 0.5, e.z, 0.3, e.radius, 0.3, P.primary, 0.8);
        fx.rings.spawn(e.x, y + 0.12, e.z, e.radius * 1.6, e.radius, 0.35, P.core, 0.9);
      }
    }
    // Her silk: from the ceiling down to her body (and while she climbs, the
    // haul line itself). Garnish: the shadow is the read.
    if (boss && !fx.low) {
      const bucket = riftKitJitterBucket(fx.time, 2);
      fx.bolts.bolt(
        boss.x,
        boss.y + boss.height + 9,
        boss.z,
        boss.x,
        boss.y + boss.height * 0.6,
        boss.z,
        e.id * 7,
        bucket,
        SILK,
        0.025,
        0.55,
        0.02,
        false,
      );
      // A faint plumb line down to her shadow: she is up there, over THAT.
      fx.bolts.bolt(
        boss.x,
        boss.y + boss.height * 0.3,
        boss.z,
        e.x,
        y + 0.2,
        e.z,
        e.id * 7 + 1,
        bucket,
        SILK,
        0.012,
        0.22,
        0.03,
        false,
      );
    }
    if (entered && e.phase === 'climb' && boss) {
      fx.sparks.emit(boss.x, boss.y + 0.4, boss.z, kitCount(fx, 16), 3, 6, SILK, 0.8, 0.09, 2, 1);
    }
  }

  // ------------------------------------------------------------ threads

  threads(e: RiftKitThreadsView, instanceId: number): void {
    const fx = this.fx;
    const key = riftKitEffectKey(instanceId, e.id);
    if (this.edges.enter(key, 'web')) this.snapped.set(key, 0);
    let mask = this.snapped.get(key) ?? 0;
    const width = Math.max(0.06, e.width);
    for (let i = 0; i < e.threads.length; i++) {
      const t = e.threads[i];
      const bit = 1 << i;
      const ay = fx.groundY(t.ax, t.az);
      const by = fx.groundY(t.bx, t.bz);
      if (t.snapped) {
        if ((mask & bit) === 0) {
          mask |= bit;
          const mx = (t.ax + t.bx) / 2;
          const mz = (t.az + t.bz) / 2;
          const my = (ay + by) / 2;
          fx.flashes.spawn(mx, my + 0.3, mz, 0.2, 1.2, 0.3, SILK, 0.8);
          fx.sparks.emit(t.ax, ay + 0.2, t.az, kitCount(fx, 10), 4, 3, SILK, 0.6, 0.08, 6);
          fx.sparks.emit(t.bx, by + 0.2, t.bz, kitCount(fx, 10), 4, 3, SILK, 0.6, 0.08, 6);
        }
        continue;
      }
      const look = riftKitThreadLookInto(
        this.look,
        e.phase,
        e.remaining,
        e.total,
        i,
        fx.time,
        fx.calm,
      );
      const ex = t.ax + (t.bx - t.ax) * look.length;
      const ez = t.az + (t.bz - t.az) * look.length;
      const len = Math.hypot(ex - t.ax, ez - t.az);
      if (len < 0.05) continue;
      const yaw = Math.atan2(t.bx - t.ax, t.bz - t.az);
      const mx = (t.ax + ex) / 2;
      const mz = (t.az + ez) / 2;
      // Silk stretched a hand above the floor (it catches the light).
      const my = (ay + by) / 2 + 0.18;
      const core = this.threadCore.take();
      if (core) {
        core.position.set(mx, my, mz);
        core.rotation.set(0, yaw, 0);
        core.scale.set(width * 0.35, 1, len);
        core.material.opacity = look.core;
      }
      const glow = this.threadGlow.take();
      if (glow) {
        glow.position.set(mx, my - 0.02, mz);
        glow.rotation.set(0, yaw, 0);
        glow.scale.set(width * 2.4, 1, len);
        glow.material.opacity = look.halo;
      }
      for (let k = 0; k < 2; k++) {
        const px = k === 0 ? t.ax : ex;
        const pz = k === 0 ? t.az : ez;
        const py = k === 0 ? ay : by;
        const peg = this.threadAnchors.take();
        if (!peg) break;
        peg.position.set(px, py + 0.18, pz);
        peg.scale.setScalar(0.09);
        peg.material.opacity = look.core;
      }
      if (!fx.low && this.moteClock === 0 && e.phase === 'set') {
        const s = (fx.time * 0.37 + i * 0.29) % 1;
        fx.sparks.emit(
          t.ax + (t.bx - t.ax) * s,
          my,
          t.az + (t.bz - t.az) * s,
          1,
          0.3,
          0.4,
          SILK,
          0.6,
          0.05,
          0,
        );
      }
    }
    this.snapped.set(key, mask);
  }

  // ------------------------------------------------------------ pounce

  pounce(e: RiftKitPounceView, instanceId: number): void {
    const fx = this.fx;
    const entered = this.edges.enter(riftKitEffectKey(instanceId, e.id), 'pounce');
    const p = riftKitProgress(e.remaining, e.total);
    const target = fx.anchors.get(e.targetId);
    const tx = target?.x ?? e.toX;
    const tz = target?.z ?? e.toZ;
    const fy = fx.groundY(e.fromX, e.fromZ);
    const ty = target?.y ?? fx.groundY(tx, tz);
    const fade = 1 - p;
    const bucket = riftKitJitterBucket(fx.time, fx.calm ? 2 : 10);
    // The web strand she rides: a high lob from her old spot to the victim.
    fx.bolts.bolt(
      e.fromX,
      fy + 3,
      e.fromZ,
      tx,
      ty + 1.2,
      tz,
      e.id * 5,
      bucket,
      SILK,
      0.05,
      fade,
      0.25,
      false,
    );
    fx.bolts.bolt(
      e.fromX,
      fy + 3,
      e.fromZ,
      tx,
      ty + 1.2,
      tz,
      e.id * 5 + 1,
      bucket,
      P.primary,
      0.025,
      fade,
      0.4,
      !fx.low,
    );
    if (entered) {
      fx.flashes.spawn(tx, ty + 1, tz, 0.4, 2.4, 0.4, P.core, 1);
      fx.rings.spawn(tx, ty + 0.12, tz, 0.3, 3.2, 0.5, P.primary, 1);
      fx.ink.emit(tx, ty + 0.5, tz, kitCount(fx, 16), 7, 5, P.primary, 0.9, 0.3, 12, 0.5);
      fx.sparks.emit(tx, ty + 1, tz, kitCount(fx, 16), 7, 3, SILK, 0.6, 0.1, 5);
      fx.shake(0.25);
    }
  }
}
