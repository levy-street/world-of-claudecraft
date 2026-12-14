// Zhyra, the Silkmother (ranked-rift venom kit boss): the Ceiling Ambush
// (she leaps for the ceiling in a kick of dust and is hauled up on a silk
// line; while she hangs up there in the dark, the only floor cue is her
// spider shadow, crisp silhouette over a soft penumbra and a venom halo so it
// reads on any floor, creeping after its prey with a plumb line of silk down
// to it; on lock a ring closes in on the danger radius; on the drop the silk
// whips back up and she lands in a shockwave, a ring of dust, stone chips and
// a venom splash), the Silken Snare threads (thin silk strands a hand above
// the floor catching the light, a glint sliding along each, small radial web
// tufts at both anchors; subtle at range, the shimmer swelling as the local
// player closes in; a snapped strand whips back to its anchors and fades),
// and her pounce (a web strand from where she leapt to the player who
// touched a thread).
//
// The shadow, its rim and lock flare, the impact and the threads are REQUIRED
// layers and draw on every preset: a thread is subtle by design but never
// fades below RIFT_KIT_THREAD_MIN_CORE once set. Her silk lines also draw on
// every preset (thin and cheap); the trailing strands and motes are garnish.
//
// Her height is the sim's (venom.ts lifts her riftKitLift yards over the
// floor, kept over a raised tier by runs.ts liftRiftEntities): render never
// moves her.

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
  RIFT_KIT_WEB_TUFT_FLOATS,
  type RiftKitShadowPlan,
  type RiftKitThreadLook,
  type RiftKitThreadRecoil,
  riftKitShadowPlanInto,
  riftKitSpiderShadowInto,
  riftKitThreadLookInto,
  riftKitThreadNearness,
  riftKitThreadRecoilInto,
  riftKitWebTuftInto,
} from './rift_kit_phase2_fx_core';

const P: RiftKitPalette = riftKitPalette('venom');
/** The silk's pale green-white (threads and strands). */
const SILK = 0xe6ffd0;
const SHADOW = 0x050803;
/** Landing dust and floor stone (normal-blended puffs and chips). */
const DUST = 0x6a6256;
const STONE = 0x3b362f;
/** How far above her back her silk line runs up into the dark (yards). */
const CEILING_LINE = 9;
const THREAD_SLOTS = 10;
/** Silk height over the floor at its anchors and its sag at the middle. */
const SILK_LIFT = 0.16;
/** The silk core's width (yards) at range; riftKitThreadLookInto widens it close up. */
const SILK_WIDTH = 0.045;
/** Threads tracked per web for the snap recoil (the tempo slot strings six). */
const WEB_MAX = 16;

export class RiftKitVenomFx {
  private readonly edges = new PhaseEdges();
  private readonly shadow: KitGlow;
  /** The same silhouette, wider and fainter: the soft edge of the shadow. */
  private readonly penumbra: KitGlow;
  /** A soft venom halo under the shadow so it reads on any floor colour. */
  private readonly underglow: KitGlow;
  private readonly shadowCore: KitGlow;
  private readonly rim: KitGlow;
  private readonly splashReach: KitGlow;
  private readonly lock: KitGlow;
  /** The ring that closes in on the danger radius while it locks. */
  private readonly lockRing: KitGlow;
  private readonly threadCore: GlowSlots;
  private readonly threadGlow: GlowSlots;
  private readonly threadAnchors: GlowSlots;
  private readonly threadGlints: GlowSlots;
  private readonly plan: RiftKitShadowPlan = { size: 1, dark: 0, rim: 0, flare: 0, sway: 0 };
  private readonly look: RiftKitThreadLook = {
    length: 1,
    core: 0,
    halo: 0,
    glint: 0,
    glintAt: 0,
    width: 1,
  };
  private readonly recoil: RiftKitThreadRecoil = { reach: 0.5, curl: 0, alpha: 1 };
  /** When each thread of a web snapped (render clock, -1 = whole), keyed by
   *  web: built once per web on its first frame, never per frame. */
  private readonly snapAt = new Map<number, Float32Array>();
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
    this.penumbra = mk(spider, res.wash(SHADOW, 0), 'rift-kit-ambush-shadow-penumbra', 10);
    this.shadow = mk(spider, res.wash(SHADOW, 0), 'rift-kit-ambush-shadow', 11);
    // The halo: a band from inside the silhouette out past it, bright in the
    // middle of the band and fading to nothing on both edges (additive, so
    // the dark spider drawn over it pops out of a black floor).
    const halo = res.geo(new THREE.RingGeometry(0.5, 1.2, 64, 4).rotateX(-Math.PI / 2));
    const hp = halo.getAttribute('position');
    const hc = new Float32Array(hp.count * 3);
    for (let i = 0; i < hp.count; i++) {
      const r = Math.hypot(hp.getX(i), hp.getZ(i));
      const k = r < 0.85 ? (r - 0.5) / 0.35 : 1 - (r - 0.85) / 0.35;
      const c = Math.max(0, Math.min(1, k)) ** 1.6;
      hc[i * 3] = hc[i * 3 + 1] = hc[i * 3 + 2] = c;
    }
    halo.setAttribute('color', new THREE.BufferAttribute(hc, 3));
    const haloMat = res.gradient(0);
    haloMat.color.setHex(P.primary);
    this.underglow = mk(halo, haloMat, 'rift-kit-ambush-underglow', 9);
    this.rim = mk(geo.thinRing, res.glow(P.primary, 0), 'rift-kit-ambush-rim', 13);
    this.splashReach = mk(geo.thinRing, res.glow(P.accent, 0), 'rift-kit-ambush-splash-reach', 12);
    this.lock = mk(geo.disc, res.glow(P.primary, 0), 'rift-kit-ambush-lock', 12);
    this.lockRing = mk(geo.ring, res.glow(P.core, 0), 'rift-kit-ambush-lock-ring', 14);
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
    const tuft = res.geo(new THREE.BufferGeometry());
    tuft.setAttribute(
      'position',
      new THREE.BufferAttribute(riftKitWebTuftInto(new Float32Array(RIFT_KIT_WEB_TUFT_FLOATS)), 3),
    );
    tuft.computeBoundingSphere();
    this.threadAnchors = new GlowSlots(
      root,
      res,
      tuft,
      SILK,
      THREAD_SLOTS * 2,
      'rift-kit-thread-anchor',
      14,
    );
    this.threadGlints = new GlowSlots(
      root,
      res,
      geo.sphere,
      0xffffff,
      THREAD_SLOTS,
      'rift-kit-thread-glint',
      15,
      'soft',
    );
  }

  begin(): void {
    this.edges.begin();
  }

  reset(): void {
    this.shadow.visible = this.shadowCore.visible = false;
    this.penumbra.visible = this.underglow.visible = this.lockRing.visible = false;
    this.rim.visible = this.splashReach.visible = this.lock.visible = false;
    this.threadCore.reset();
    this.threadGlow.reset();
    this.threadAnchors.reset();
    this.threadGlints.reset();
  }

  end(dt: number): void {
    this.edges.end();
    this.moteClock += dt;
    if (this.moteClock > 0.15) this.moteClock = 0;
    if (this.snapAt.size > 8) this.snapAt.clear();
  }

  clear(): void {
    this.edges.clear();
    this.snapAt.clear();
  }

  // ------------------------------------------------------------ ambush

  ambush(e: RiftKitAmbushView, instanceId: number): void {
    const fx = this.fx;
    const entered = this.edges.enter(riftKitEffectKey(instanceId, e.id), e.phase);
    const y = fx.groundY(e.x, e.z);
    const boss = fx.anchors.get(e.bossId);
    const bucket = riftKitJitterBucket(fx.time, fx.calm ? 1 : 3);
    if (e.phase === 'drop') {
      const p = riftKitProgress(e.remaining, e.total);
      if (entered) this.landing(e, y);
      // The cut silk whips back up into the dark for a moment.
      if (p < 0.35) {
        const k = 1 - p / 0.35;
        fx.bolts.bolt(
          e.x,
          y + 1.5,
          e.z,
          e.x,
          y + CEILING_LINE,
          e.z,
          e.id * 7 + 3,
          bucket,
          SILK,
          0.03,
          k,
          0.08,
          false,
        );
      }
      // The splash stain lingers as the shadow lifts.
      this.shadowCore.visible = true;
      this.shadowCore.position.set(e.x, y + 0.07, e.z);
      const s = e.splashRadius * (0.6 + 0.4 * p);
      this.shadowCore.scale.set(s, 1, s);
      this.shadowCore.material.color.setHex(P.deep);
      this.shadowCore.material.opacity = 0.55 * (1 - p);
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
    // Her shadow: a soft venom halo under it (so it reads on a black floor),
    // a wide faint penumbra, the umbra, and the crisp spider silhouette.
    this.underglow.visible = true;
    this.underglow.position.set(e.x, y + 0.06, e.z);
    const g = plan.size * (1.05 + 0.25 * plan.flare);
    this.underglow.scale.set(g, 1, g);
    this.underglow.material.opacity = 0.2 + 0.3 * plan.flare;
    this.shadow.visible = this.penumbra.visible = this.shadowCore.visible = this.rim.visible = true;
    this.penumbra.position.set(e.x, y + 0.085, e.z);
    this.penumbra.rotation.set(0, facing + plan.sway * 0.6, 0);
    this.penumbra.scale.set(plan.size * 1.14, 1, plan.size * 1.14);
    this.penumbra.material.opacity = plan.dark * 0.35;
    this.shadow.position.set(e.x, y + 0.09, e.z);
    this.shadow.rotation.set(0, facing + plan.sway, 0);
    this.shadow.scale.set(plan.size, 1, plan.size);
    this.shadow.material.opacity = plan.dark;
    this.shadowCore.position.set(e.x, y + 0.08, e.z);
    this.shadowCore.scale.set(plan.size * 0.7, 1, plan.size * 0.7);
    this.shadowCore.material.color.setHex(SHADOW);
    this.shadowCore.material.opacity = plan.dark * 0.6;
    this.rim.position.set(e.x, y + 0.12, e.z);
    this.rim.scale.set(e.radius, 1, e.radius);
    this.rim.material.color.setHex(plan.flare > 0 ? P.core : P.primary);
    this.rim.material.opacity = plan.rim;
    this.splashReach.visible = true;
    this.splashReach.position.set(e.x, y + 0.1, e.z);
    this.splashReach.scale.set(e.splashRadius, 1, e.splashRadius);
    this.splashReach.material.opacity = 0.14 + 0.4 * plan.flare;
    if (e.phase === 'lock') {
      // The last chance: a ring closing in on the danger radius, over and
      // over, and a faint venom wash inside it.
      this.lock.visible = this.lockRing.visible = true;
      this.lock.position.set(e.x, y + 0.1, e.z);
      this.lock.scale.set(e.radius, 1, e.radius);
      this.lock.material.opacity = 0.16 * plan.flare;
      const cycle = fx.calm ? 0.5 : (fx.time * 2.6) % 1;
      const lr = e.radius * (1.7 - 0.7 * cycle);
      this.lockRing.position.set(e.x, y + 0.13, e.z);
      this.lockRing.scale.set(lr, 1, lr);
      this.lockRing.material.opacity = 0.35 + 0.6 * cycle;
      if (entered) {
        fx.flashes.spawn(e.x, y + 0.5, e.z, 0.3, e.radius, 0.3, P.primary, 0.6);
        fx.rings.spawn(e.x, y + 0.12, e.z, e.radius * 1.6, e.radius, 0.35, P.core, 0.9);
      }
    }
    // Her silk: up from her back into the dark (she hangs from it), and a
    // faint plumb line from her down to her shadow (she is over THAT). Drawn
    // on every preset: thin, cheap, and it is where to look.
    if (boss) {
      const top = boss.y + boss.height;
      const sway = fx.calm ? 0 : Math.sin(fx.time * 1.3) * 0.25;
      fx.bolts.bolt(
        boss.x + sway,
        top + CEILING_LINE,
        boss.z,
        boss.x,
        boss.y + boss.height * 0.7,
        boss.z,
        e.id * 7,
        bucket,
        SILK,
        e.phase === 'climb' ? 0.05 : 0.035,
        0.9,
        0.03,
        false,
      );
      fx.bolts.bolt(
        boss.x,
        boss.y + boss.height * 0.2,
        boss.z,
        e.x,
        y + 0.25,
        e.z,
        e.id * 7 + 1,
        bucket,
        SILK,
        0.014,
        e.phase === 'climb' ? 0.2 : 0.32 + 0.4 * plan.flare,
        0.02,
        false,
      );
      // Strands trailing off her as she is hauled up.
      if (e.phase === 'climb' && !fx.low) {
        for (let i = 0; i < 3; i++) {
          const a = i * 2.1 + e.id;
          fx.bolts.bolt(
            boss.x + Math.cos(a) * 0.9,
            boss.y + boss.height * 0.4,
            boss.z + Math.sin(a) * 0.9,
            boss.x + Math.cos(a) * 1.6,
            top + CEILING_LINE * 0.6,
            boss.z + Math.sin(a) * 1.6,
            e.id * 7 + 4 + i,
            bucket,
            SILK,
            0.012,
            0.5,
            0.1,
            false,
          );
        }
      }
    }
    if (entered && e.phase === 'climb') {
      // She leaps for the ceiling: a kick of dust and silk off the floor.
      fx.dust.emit(e.x, y + 0.3, e.z, kitCount(fx, 18), 3.5, 0.6, DUST, 1.4, 0.55, -0.3, 1.2);
      fx.rings.spawn(e.x, y + 0.12, e.z, 0.6, e.radius * 1.3, 0.55, SILK, 0.7);
      fx.sparks.emit(e.x, y + 0.6, e.z, kitCount(fx, 16), 2.5, 7, SILK, 0.9, 0.08, 2, 1);
    }
  }

  /** She lands: the silk snaps, a shockwave and a ring of dust roll out, the
   *  floor spits stone chips, venom splashes, the camera kicks. */
  private landing(e: RiftKitAmbushView, y: number): void {
    const fx = this.fx;
    fx.flashes.spawn(e.x, y + 0.8, e.z, 0.5, e.radius * 1.2, 0.45, P.core, 1);
    fx.rings.spawn(e.x, y + 0.13, e.z, 0.4, e.radius * 1.6, 0.4, 0xffffff, 0.9);
    fx.rings.spawn(e.x, y + 0.11, e.z, 0.6, e.splashRadius * 1.1, 0.8, P.primary, 0.95);
    fx.columns.spawn(e.x, y, e.z, e.radius * 0.4, e.radius * 0.7, 0.4, P.primary, 0.7, 5);
    fx.dust.emit(
      e.x,
      y + 0.35,
      e.z,
      kitCount(fx, 34),
      7.5,
      1.2,
      DUST,
      1.6,
      0.75,
      -0.4,
      e.radius * 0.6,
    );
    fx.dust.emit(e.x, y + 0.2, e.z, kitCount(fx, 12), 2, 2.4, DUST, 1.9, 1.05, -0.6, 0.6);
    fx.ink.emit(e.x, y + 0.3, e.z, kitCount(fx, 18), 8, 6, STONE, 1, 0.22, 16, e.radius * 0.4);
    fx.ink.emit(
      e.x,
      y + 0.3,
      e.z,
      kitCount(fx, 18),
      9,
      6,
      P.primary,
      1.1,
      0.34,
      14,
      e.radius * 0.4,
    );
    fx.shards.emit(e.x, y + 0.3, e.z, kitCount(fx, 14), 7, 7, P.accent, 1, 0.26, 14, 0.8);
    fx.sparks.emit(e.x, y + 0.4, e.z, kitCount(fx, 24), 10, 3, P.accent, 0.7, 0.1, 6, 1);
    fx.shake(0.6);
  }

  // ------------------------------------------------------------ threads

  threads(e: RiftKitThreadsView, instanceId: number): void {
    const fx = this.fx;
    const key = riftKitEffectKey(instanceId, e.id);
    let snaps = this.snapAt.get(key);
    if (this.edges.enter(key, 'web') || !snaps) {
      snaps = snaps ?? new Float32Array(WEB_MAX);
      snaps.fill(-1);
      this.snapAt.set(key, snaps);
    }
    const self = fx.anchors.self();
    const n = Math.min(WEB_MAX, e.threads.length);
    for (let i = 0; i < n; i++) {
      const t = e.threads[i];
      const ay = fx.groundY(t.ax, t.az);
      const by = fx.groundY(t.bx, t.bz);
      const yaw = Math.atan2(t.bx - t.ax, t.bz - t.az);
      const full = Math.hypot(t.bx - t.ax, t.bz - t.az);
      if (t.snapped) {
        if (snaps[i] < 0) {
          snaps[i] = fx.time;
          const mx = (t.ax + t.bx) / 2;
          const mz = (t.az + t.bz) / 2;
          const my = (ay + by) / 2 + SILK_LIFT;
          fx.flashes.spawn(mx, my + 0.2, mz, 0.2, 1.2, 0.3, SILK, 0.8);
          fx.sparks.emit(mx, my, mz, kitCount(fx, 12), 4, 3, SILK, 0.6, 0.06, 6, 0.3);
        }
        const r = riftKitThreadRecoilInto(this.recoil, fx.time - snaps[i]);
        if (r.alpha <= 0 || full < 0.05) continue;
        // Both halves whip back toward their anchors, curling, and fade.
        for (let k = 0; k < 2; k++) {
          const sx = k === 0 ? t.ax : t.bx;
          const sz = k === 0 ? t.az : t.bz;
          const sy = k === 0 ? ay : by;
          const dir = k === 0 ? 1 : -1;
          const len = full * r.reach;
          const ex = sx + Math.sin(yaw) * len * dir + Math.cos(yaw) * r.curl * dir;
          const ez = sz + Math.cos(yaw) * len * dir - Math.sin(yaw) * r.curl * dir;
          const core = this.threadCore.take();
          if (core) {
            const segLen = Math.hypot(ex - sx, ez - sz);
            core.position.set((sx + ex) / 2, sy + SILK_LIFT, (sz + ez) / 2);
            core.rotation.set(0, Math.atan2(ex - sx, ez - sz), 0);
            core.scale.set(SILK_WIDTH, 1, segLen);
            core.material.opacity = 0.8 * r.alpha;
          }
          const peg = this.threadAnchors.take();
          if (peg) {
            peg.position.set(sx, sy + 0.06, sz);
            peg.scale.set(0.32, 1, 0.32);
            peg.rotation.set(0, yaw + k * 1.3, 0);
            peg.material.opacity = 0.7 * r.alpha;
          }
        }
        continue;
      }
      const near = self ? riftKitThreadNearness(self.x, self.z, t.ax, t.az, t.bx, t.bz) : 0;
      const look = riftKitThreadLookInto(
        this.look,
        e.phase,
        e.remaining,
        e.total,
        i,
        fx.time,
        fx.calm,
        near,
      );
      const ex = t.ax + (t.bx - t.ax) * look.length;
      const ez = t.az + (t.bz - t.az) * look.length;
      const len = Math.hypot(ex - t.ax, ez - t.az);
      if (len < 0.05) continue;
      const mx = (t.ax + ex) / 2;
      const mz = (t.az + ez) / 2;
      const ey = ay + (by - ay) * look.length;
      // Silk stretched a hand above the floor (it catches the light).
      const my = (ay + ey) / 2 + SILK_LIFT;
      const core = this.threadCore.take();
      if (core) {
        core.position.set(mx, my, mz);
        core.rotation.set(0, yaw, 0);
        core.scale.set(SILK_WIDTH * look.width, 1, len);
        core.material.opacity = look.core;
      }
      // A faint sheen on the floor under it: close up it widens to the real
      // touch width, so the player sees exactly how near is too near.
      const glow = this.threadGlow.take();
      if (glow) {
        glow.position.set(mx, my - 0.08, mz);
        glow.rotation.set(0, yaw, 0);
        glow.scale.set(Math.max(0.22, e.width * 2 * near), 1, len);
        glow.material.opacity = look.halo;
      }
      // The specular highlight sliding along the silk.
      const glint = this.threadGlints.take();
      if (glint) {
        const g = look.glintAt * look.length;
        glint.position.set(t.ax + (t.bx - t.ax) * g, my + 0.01, t.az + (t.bz - t.az) * g);
        glint.rotation.set(0, yaw, 0);
        glint.scale.set(0.05 * look.width, 0.05 * look.width, 0.45 + 0.35 * near);
        glint.material.opacity = look.glint;
      }
      // Tiny radial web tufts where the strand is pinned to the floor.
      for (let k = 0; k < 2; k++) {
        const px = k === 0 ? t.ax : ex;
        const pz = k === 0 ? t.az : ez;
        const py = k === 0 ? ay : ey;
        const peg = this.threadAnchors.take();
        if (!peg) break;
        const size = 0.3 + 0.12 * near;
        peg.position.set(px, py + 0.06, pz);
        peg.scale.set(size, 1, size);
        peg.rotation.set(0, yaw + i * 0.9 + k * 1.3, 0);
        peg.material.opacity = look.core * 0.85;
      }
      if (!fx.low && this.moteClock === 0 && e.phase === 'set' && near > 0.3) {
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
          0.04,
          0,
        );
      }
    }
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
