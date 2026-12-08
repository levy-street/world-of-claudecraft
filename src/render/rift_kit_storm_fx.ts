// Ixavor, Stormcaller (ranked-rift storm kit boss): the Chain Lightning
// charge on the boss with the target's mark (and its jump radius), the
// released bolt hopping boss -> hops[0] -> hops[1] ... with an impact flash at
// every hop, and the Lightning Tether: a living beam between two bodies that
// crackles harder as its timer runs out, snaps in sparks when broken, and
// discharges on both ends on overload.
//
// The arcs ride the shared BoltBatch (the Buried Hoard orbital lightning's
// core + halo segment technique and its stable trunk, rescaled). The beam,
// the mark and the jump ring are actionable and draw on every preset; the
// sparks are garnish.

import * as THREE from 'three';
import type {
  RiftKitChainBoltView,
  RiftKitChainCastView,
  RiftKitTetherView,
} from '../sim/rift/rift_boss_kit/types';
import { floorVfxRenderOrder } from './floor_vfx_layer';
import {
  type RiftKitPalette,
  riftKitChainHopAlpha,
  riftKitEffectKey,
  riftKitJitterBucket,
  riftKitPalette,
  riftKitProgress,
  riftKitTetherIntensity,
  riftKitTetherJitterHz,
  riftKitTetherStretch,
} from './rift_boss_kit_fx_core';
import { type KitAnchor, type KitFx, kitCount, PhaseEdges } from './rift_kit_fx_kit';
import { type RiftKitTetherLook, riftKitTetherLookInto } from './rift_kit_phase2_fx_core';

const P: RiftKitPalette = riftKitPalette('storm');
const CHARGE_ARCS = 6;
const TETHER_SLOTS = 2;

type Glow = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

interface TetherEnds {
  ringA: Glow;
  ringB: Glow;
  orbA: Glow;
  orbB: Glow;
  /** The glow tube round the whole link (an oriented open cylinder). */
  tube: Glow;
  /** Two shackle bands per slowed body (ankle + waist), spinning. */
  shackleA: [Glow, Glow];
  shackleB: [Glow, Glow];
}

const UP = new THREE.Vector3(0, 1, 0);

export class RiftKitStormFx {
  private readonly edges = new PhaseEdges();
  private readonly charge: Glow;
  private readonly chargeCore: Glow;
  private readonly chargeRing: Glow;
  private readonly markRing: Glow;
  private readonly markInner: Glow;
  private readonly jumpRing: Glow;
  private readonly tethers: TetherEnds[] = [];
  /** The cast pieces reset() hides each frame (built once). */
  private readonly castPieces: readonly Glow[];
  private tetherSlot = 0;
  /** Hops already flashed per chain bolt (bit per hop). */
  private readonly hopFlashed = new Map<number, number>();
  private sparkClock = 0;
  private readonly look: RiftKitTetherLook = {
    core: 0,
    tube: 0,
    tubeAlpha: 0,
    branches: 2,
    branchAmp: 0,
    whiteHot: 0,
    burstEvery: 1,
    shackleSpin: 0,
  };
  private readonly hot = new THREE.Color();
  private readonly white = new THREE.Color(0xffffff);
  private readonly dir = new THREE.Vector3();
  /** Per-tether seconds until the next end spark burst. */
  private readonly burstDue = new Map<number, number>();
  private dt = 0;

  constructor(
    root: THREE.Group,
    private readonly fx: KitFx,
  ) {
    const { res, geo } = fx;
    const glow = (g: THREE.BufferGeometry, color: number, name: string, step: number): Glow => {
      const m = new THREE.Mesh(g, res.glow(color, 0));
      m.name = name;
      m.visible = false;
      m.frustumCulled = false;
      m.renderOrder = floorVfxRenderOrder('encounter', step);
      root.add(m);
      return m;
    };
    this.charge = glow(geo.sphere, P.primary, 'rift-kit-chain-charge', 21);
    this.chargeCore = glow(geo.sphere, P.core, 'rift-kit-chain-charge-core', 22);
    this.chargeRing = glow(geo.ring, P.primary, 'rift-kit-chain-charge-ring', 13);
    this.markRing = glow(geo.ring, P.primary, 'rift-kit-chain-mark', 15);
    this.markInner = glow(geo.thinRing, P.core, 'rift-kit-chain-mark-inner', 16);
    this.jumpRing = glow(geo.thinRing, P.accent, 'rift-kit-chain-jump-radius', 11);
    this.castPieces = [
      this.charge,
      this.chargeCore,
      this.chargeRing,
      this.markRing,
      this.markInner,
      this.jumpRing,
    ];
    const tubeGeo = res.geo(new THREE.CylinderGeometry(1, 1, 1, 10, 1, true));
    for (let i = 0; i < TETHER_SLOTS; i++) {
      this.tethers.push({
        ringA: glow(geo.ring, P.primary, `rift-kit-tether-ring-a-${i}`, 15),
        ringB: glow(geo.ring, P.primary, `rift-kit-tether-ring-b-${i}`, 15),
        orbA: glow(geo.sphere, P.core, `rift-kit-tether-orb-a-${i}`, 22),
        orbB: glow(geo.sphere, P.core, `rift-kit-tether-orb-b-${i}`, 22),
        tube: glow(tubeGeo, P.primary, `rift-kit-tether-tube-${i}`, 20),
        shackleA: [
          glow(geo.thinRing, P.core, `rift-kit-tether-shackle-a0-${i}`, 21),
          glow(geo.thinRing, P.core, `rift-kit-tether-shackle-a1-${i}`, 21),
        ],
        shackleB: [
          glow(geo.thinRing, P.core, `rift-kit-tether-shackle-b0-${i}`, 21),
          glow(geo.thinRing, P.core, `rift-kit-tether-shackle-b1-${i}`, 21),
        ],
      });
    }
  }

  begin(): void {
    this.edges.begin();
    this.tetherSlot = 0;
  }

  reset(): void {
    for (const m of this.castPieces) m.visible = false;
    for (const t of this.tethers) {
      t.ringA.visible = t.ringB.visible = t.orbA.visible = t.orbB.visible = false;
      t.tube.visible = false;
      t.shackleA[0].visible = t.shackleA[1].visible = false;
      t.shackleB[0].visible = t.shackleB[1].visible = false;
    }
  }

  end(dt: number): void {
    this.edges.end();
    this.dt = dt;
    if (this.burstDue.size > 8) this.burstDue.clear();
    this.sparkClock += dt;
    if (this.sparkClock > 0.09) this.sparkClock = 0;
    if (this.hopFlashed.size > 8) this.hopFlashed.clear();
  }

  clear(): void {
    this.edges.clear();
    this.hopFlashed.clear();
    this.burstDue.clear();
  }

  // ------------------------------------------------------------ chain cast

  chainCast(e: RiftKitChainCastView, instanceId: number): void {
    const fx = this.fx;
    const entered = this.edges.enter(riftKitEffectKey(instanceId, e.id), 'cast');
    const boss = fx.anchors.get(e.bossId);
    const target = fx.anchors.get(e.targetId);
    const p = riftKitProgress(e.remaining, e.total);
    const bucket = riftKitJitterBucket(fx.time, fx.calm ? 4 : 24);
    if (boss) {
      const cy = boss.y + boss.height * 0.72;
      const flicker = fx.calm ? 1 : 0.8 + 0.2 * Math.sin(fx.time * 37);
      const r = 0.35 + 0.75 * p;
      this.charge.visible = this.chargeCore.visible = this.chargeRing.visible = true;
      this.charge.position.set(boss.x, cy, boss.z);
      this.charge.scale.setScalar(r * 1.6);
      this.charge.material.opacity = (0.18 + 0.22 * p) * flicker;
      this.chargeCore.position.set(boss.x, cy, boss.z);
      this.chargeCore.scale.setScalar(r * 0.55);
      this.chargeCore.material.opacity = (0.6 + 0.4 * p) * flicker;
      // A ring at the boss's feet tightening as the cast completes.
      const ringR = 4.2 - 2.6 * p;
      this.chargeRing.position.set(boss.x, boss.y + 0.12, boss.z);
      this.chargeRing.scale.set(ringR, 1, ringR);
      this.chargeRing.material.opacity = 0.35 + 0.45 * p;
      // Crackling arcs leaping off the gathering charge.
      const arcs = fx.low ? 3 : CHARGE_ARCS;
      for (let i = 0; i < arcs; i++) {
        const a = i * 2.39996 + bucket * 1.3;
        const reach = r * 2.4 + 0.6;
        fx.bolts.bolt(
          boss.x,
          cy,
          boss.z,
          boss.x + Math.cos(a) * reach,
          cy + Math.sin(a * 1.7) * reach * 0.6,
          boss.z + Math.sin(a) * reach,
          e.id * 11 + i,
          bucket,
          P.primary,
          0.03,
          0.55 + 0.45 * p,
          0.22,
          false,
        );
      }
      if (entered) {
        fx.flashes.spawn(boss.x, cy, boss.z, 0.3, 1.8, 0.35, P.core, 0.8);
        fx.sparks.emit(boss.x, cy, boss.z, kitCount(fx, 14), 5, 2, P.accent, 0.5, 0.1, 0);
      }
      // A faint aiming arc so the raid sees WHO it is aimed at.
      if (target?.live) {
        fx.bolts.bolt(
          boss.x,
          cy,
          boss.z,
          target.x,
          target.y + target.height * 0.6,
          target.z,
          e.id * 3,
          bucket,
          P.primary,
          0.018,
          0.18 + 0.3 * p,
          0.3,
          false,
        );
      }
    }
    if (target) this.drawMark(target, e.jumpRadius, p);
  }

  private drawMark(t: KitAnchor, jumpRadius: number, p: number): void {
    const fx = this.fx;
    const pulse = 0.75 + 0.25 * Math.sin(fx.time * (6 + 8 * p));
    this.markRing.visible = this.markInner.visible = this.jumpRing.visible = true;
    this.markRing.position.set(t.x, t.y + 0.13, t.z);
    this.markRing.scale.set(1.15, 1, 1.15);
    this.markRing.material.opacity = 0.9 * pulse;
    this.markInner.position.set(t.x, t.y + 0.14, t.z);
    const ir = 1.6 - 0.9 * p;
    this.markInner.scale.set(ir, 1, ir);
    this.markInner.rotation.y = fx.time * 2;
    this.markInner.material.opacity = 0.85;
    // The chain jump reach: stand outside it or eat the next hop.
    this.jumpRing.position.set(t.x, t.y + 0.1, t.z);
    this.jumpRing.scale.set(jumpRadius, 1, jumpRadius);
    this.jumpRing.material.opacity = 0.3 + 0.25 * p;
    // A crown of small bolts over the head.
    const top = t.y + t.height + 0.9;
    const bucket = riftKitJitterBucket(fx.time, fx.calm ? 3 : 18);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + fx.time * 1.5;
      fx.bolts.bolt(
        t.x + Math.cos(a) * 0.25,
        top + 0.9,
        t.z + Math.sin(a) * 0.25,
        t.x,
        t.y + t.height + 0.15,
        t.z,
        i * 17,
        bucket,
        P.primary,
        0.025,
        0.8,
        0.12,
        false,
      );
    }
  }

  // ------------------------------------------------------------ chain bolt

  chainBolt(e: RiftKitChainBoltView, instanceId: number): void {
    const fx = this.fx;
    const key = riftKitEffectKey(instanceId, e.id);
    if (this.edges.enter(key, 'bolt')) this.hopFlashed.set(key, 0);
    const elapsed = e.total - e.remaining;
    let from = fx.anchors.get(e.bossId);
    let fromY = from ? from.y + from.height * 0.72 : 0;
    let mask = this.hopFlashed.get(key) ?? 0;
    const bucket = riftKitJitterBucket(fx.time, fx.calm ? 4 : 30);
    for (let i = 0; i < e.hops.length; i++) {
      const to = fx.anchors.get(e.hops[i]);
      if (!to) continue;
      const toY = to.y + to.height * 0.55;
      const alpha = riftKitChainHopAlpha(elapsed, i, e.total);
      if (from && alpha > 0) {
        fx.bolts.bolt(
          from.x,
          fromY,
          from.z,
          to.x,
          toY,
          to.z,
          e.id * 31 + i,
          bucket,
          P.primary,
          0.09,
          alpha,
          0.55,
          !fx.low,
        );
        fx.bolts.bolt(
          from.x,
          fromY,
          from.z,
          to.x,
          toY,
          to.z,
          e.id * 31 + i + 7,
          bucket,
          P.core,
          0.035,
          alpha,
          0.35,
          false,
        );
        const bit = 1 << i;
        if ((mask & bit) === 0) {
          mask |= bit;
          fx.flashes.spawn(to.x, toY, to.z, 0.25, 1.5, 0.35, P.core, 1);
          fx.rings.spawn(to.x, to.y + 0.12, to.z, 0.3, 2.2, 0.45, P.primary, 0.95);
          fx.sparks.emit(to.x, toY, to.z, kitCount(fx, 14), 7, 3, P.accent, 0.5, 0.11, 6);
          if (i === 0) fx.shake(0.12);
        }
      }
      from = to;
      fromY = toY;
    }
    this.hopFlashed.set(key, mask);
  }

  // ------------------------------------------------------------ tether

  tether(e: RiftKitTetherView, instanceId: number): void {
    const fx = this.fx;
    const entered = this.edges.enter(riftKitEffectKey(instanceId, e.id), e.phase);
    const a = fx.anchors.get(e.aId);
    const b = fx.anchors.get(e.bId);
    if (!a || !b) return;
    const ay = a.y + a.height * 0.6;
    const by = b.y + b.height * 0.6;
    if (e.phase === 'linked') {
      this.tetherLinked(e, a, ay, b, by, entered);
      return;
    }
    const p = riftKitProgress(e.remaining, e.total);
    if (e.phase === 'broken') {
      // Snapped: the two halves whip back toward their owners and fizzle.
      const mx = (a.x + b.x) / 2;
      const mz = (a.z + b.z) / 2;
      const my = (ay + by) / 2;
      const reach = Math.max(0, 1 - p * 1.6);
      const bucket = riftKitJitterBucket(fx.time, fx.calm ? 3 : 26);
      fx.bolts.bolt(
        a.x,
        ay,
        a.z,
        a.x + (mx - a.x) * reach,
        ay + (my - ay) * reach,
        a.z + (mz - a.z) * reach,
        e.id,
        bucket,
        P.primary,
        0.04,
        1 - p,
        0.4,
        false,
      );
      fx.bolts.bolt(
        b.x,
        by,
        b.z,
        b.x + (mx - b.x) * reach,
        by + (my - by) * reach,
        b.z + (mz - b.z) * reach,
        e.id + 1,
        bucket,
        P.primary,
        0.04,
        1 - p,
        0.4,
        false,
      );
      if (entered) {
        fx.flashes.spawn(mx, my, mz, 0.3, 1.6, 0.3, P.core, 0.9);
        fx.rings.spawn(mx, Math.min(a.y, b.y) + 0.12, mz, 0.3, 2.6, 0.45, P.accent, 0.8);
        fx.sparks.emit(mx, my, mz, kitCount(fx, 28), 8, 3, P.accent, 0.7, 0.12, 8);
      }
      return;
    }
    // Overload: both ends discharge into the ground.
    const bucket = riftKitJitterBucket(fx.time, fx.calm ? 4 : 30);
    this.overloadEnd(e.id, a, ay, 1, bucket, p, entered);
    this.overloadEnd(e.id, b, by, 2, bucket, p, entered);
    if (entered) fx.shake(0.45);
  }

  /** The live link: a glow tube, a thick white-hot-shifting trunk, two or
   *  three branching arcs, end orbs + rings with periodic spark bursts, and
   *  the slowed state on BOTH bodies (spinning shackle bands, crawling
   *  sparks; the REQUIRED 'tether-shackle' read). */
  private tetherLinked(
    e: RiftKitTetherView,
    a: KitAnchor,
    ay: number,
    b: KitAnchor,
    by: number,
    entered: boolean,
  ): void {
    const fx = this.fx;
    const slot = this.tethers[this.tetherSlot++ % TETHER_SLOTS];
    const k = riftKitTetherIntensity(e.remaining, e.total);
    const dist = Math.hypot(b.x - a.x, b.z - a.z);
    const stretch = riftKitTetherStretch(dist, e.breakDistance);
    const look = riftKitTetherLookInto(this.look, k, stretch, fx.calm);
    const bucket = riftKitJitterBucket(fx.time, riftKitTetherJitterHz(k, fx.calm));
    const trunk = this.hot.setHex(P.primary).lerp(this.white, look.whiteHot).getHex();
    // The glow tube: one oriented cylinder from chest to chest.
    this.dir.set(b.x - a.x, by - ay, b.z - a.z);
    const len = this.dir.length();
    if (len > 0.05) {
      const tube = slot.tube;
      tube.visible = true;
      tube.position.set((a.x + b.x) / 2, (ay + by) / 2, (a.z + b.z) / 2);
      tube.quaternion.setFromUnitVectors(UP, this.dir.multiplyScalar(1 / len));
      const flick = fx.calm ? 1 : 0.85 + 0.15 * Math.sin(fx.time * 31);
      tube.scale.set(look.tube * flick, len, look.tube * flick);
      tube.material.color.setHex(trunk);
      tube.material.opacity = look.tubeAlpha * flick;
    }
    // The trunk: a fat hot bolt plus a white filament down its middle.
    fx.bolts.bolt(
      a.x,
      ay,
      a.z,
      b.x,
      by,
      b.z,
      e.id * 7,
      bucket,
      trunk,
      look.core,
      1,
      0.22 + 0.25 * k,
      !fx.low,
    );
    fx.bolts.bolt(
      a.x,
      ay,
      a.z,
      b.x,
      by,
      b.z,
      e.id * 7 + 1,
      bucket,
      0xffffff,
      look.core * 0.4,
      0.95,
      0.12,
      false,
    );
    // Branching arcs: wilder, thinner, each on its own seed, their own colour.
    for (let i = 0; i < look.branches; i++) {
      fx.bolts.bolt(
        a.x,
        ay + 0.1 * (i - 1),
        a.z,
        b.x,
        by + 0.1 * (i - 1),
        b.z,
        e.id * 7 + 2 + i,
        bucket + i + 1,
        i === 2 ? P.accent : P.core,
        look.core * (0.42 - 0.08 * i),
        0.55 + 0.35 * k,
        look.branchAmp * (1 + 0.35 * i),
        !fx.low && i === 0,
      );
    }
    this.drawEnd(slot.ringA, slot.orbA, a, ay, k);
    this.drawEnd(slot.ringB, slot.orbB, b, by, k);
    this.drawShackles(slot.shackleA, a, look.shackleSpin, k, 0);
    this.drawShackles(slot.shackleB, b, look.shackleSpin, k, 1.3);
    // End spark bursts on a clock that quickens as it heats.
    const key = e.id;
    const due = (this.burstDue.get(key) ?? 0) - this.dt;
    if (due <= 0 || entered) {
      this.burstDue.set(key, look.burstEvery);
      const n = kitCount(fx, 6 + Math.round(10 * k));
      fx.sparks.emit(a.x, ay, a.z, n, 4 + 4 * k, 2, P.core, 0.45, 0.1, 6, 0.25);
      fx.sparks.emit(b.x, by, b.z, n, 4 + 4 * k, 2, P.core, 0.45, 0.1, 6, 0.25);
      fx.flashes.spawn(a.x, ay, a.z, 0.15, 0.9 + 0.8 * k, 0.2, trunk, 0.8);
      fx.flashes.spawn(b.x, by, b.z, 0.15, 0.9 + 0.8 * k, 0.2, trunk, 0.8);
    } else {
      this.burstDue.set(key, due);
    }
    // Crawling sparks along both slowed bodies and the link (garnish).
    if (!fx.low && this.sparkClock === 0) {
      const t = (fx.time * 0.73) % 1;
      fx.sparks.emit(
        a.x + (b.x - a.x) * t,
        ay + (by - ay) * t,
        a.z + (b.z - a.z) * t,
        2 + Math.round(4 * k),
        3,
        2,
        P.accent,
        0.4,
        0.08,
        6,
      );
      for (let k2 = 0; k2 < 2; k2++) {
        const end = k2 === 0 ? a : b;
        const h = end.y + end.height * (0.15 + 0.6 * ((fx.time * 1.7) % 1));
        fx.sparks.emit(end.x, h, end.z, 2, 1.2, 0.6, P.core, 0.3, 0.07, 0, 0.45);
      }
    }
    if (entered) {
      fx.flashes.spawn(a.x, ay, a.z, 0.3, 1.8, 0.35, P.core, 1);
      fx.flashes.spawn(b.x, by, b.z, 0.3, 1.8, 0.35, P.core, 1);
      fx.rings.spawn(a.x, a.y + 0.12, a.z, 0.3, 1.8, 0.4, P.primary, 0.9);
      fx.rings.spawn(b.x, b.y + 0.12, b.z, 0.3, 1.8, 0.4, P.primary, 0.9);
    }
  }

  /** The slowed read: two tilted electric bands spinning round the body. */
  private drawShackles(
    bands: [Glow, Glow],
    at: KitAnchor,
    spin: number,
    k: number,
    phase: number,
  ): void {
    const fx = this.fx;
    const pulse = fx.calm ? 1 : 0.8 + 0.2 * Math.sin(fx.time * (8 + 12 * k) + phase);
    for (let i = 0; i < 2; i++) {
      const band = bands[i];
      band.visible = true;
      const h = at.y + at.height * (i === 0 ? 0.12 : 0.5);
      band.position.set(at.x, h, at.z);
      const r = (i === 0 ? 0.55 : 0.62) + 0.06 * k;
      band.scale.set(r, 1, r);
      band.rotation.set(
        0.28 * (i === 0 ? 1 : -1),
        fx.time * spin * (i === 0 ? 1 : -1) + phase,
        0.12,
      );
      band.material.opacity = (0.75 + 0.25 * k) * pulse;
    }
  }

  private overloadEnd(
    id: number,
    end: KitAnchor,
    endY: number,
    seed: number,
    bucket: number,
    p: number,
    entered: boolean,
  ): void {
    const fx = this.fx;
    for (let i = 0; i < 4; i++) {
      const ang = i * 1.5708 + seed;
      fx.bolts.bolt(
        end.x,
        endY,
        end.z,
        end.x + Math.cos(ang) * 3,
        end.y + 0.1,
        end.z + Math.sin(ang) * 3,
        id * 9 + i + seed * 4,
        bucket,
        P.primary,
        0.06,
        1 - p,
        0.4,
        !fx.low,
      );
    }
    if (entered) {
      fx.flashes.spawn(end.x, endY, end.z, 0.5, 3.6, 0.5, P.core, 1);
      fx.flashes.spawn(end.x, endY, end.z, 1, 5.5, 0.7, P.primary, 0.4);
      fx.rings.spawn(end.x, end.y + 0.12, end.z, 0.5, 6.5, 0.75, P.primary, 1);
      fx.columns.spawn(end.x, end.y, end.z, 0.6, 1.4, 0.55, P.primary, 0.85, 9);
      fx.sparks.emit(end.x, endY, end.z, kitCount(fx, 30), 10, 5, P.accent, 0.8, 0.13, 8);
    }
  }

  private drawEnd(ring: Glow, orb: Glow, at: KitAnchor, y: number, k: number): void {
    const fx = this.fx;
    const pulse = 0.7 + 0.3 * Math.sin(fx.time * (5 + 14 * k));
    ring.visible = orb.visible = true;
    ring.position.set(at.x, at.y + 0.12, at.z);
    const r = 0.9 + 0.25 * k;
    ring.scale.set(r, 1, r);
    ring.material.opacity = (0.6 + 0.35 * k) * pulse;
    orb.position.set(at.x, y, at.z);
    orb.scale.setScalar(0.16 + 0.14 * k);
    orb.material.opacity = 0.75 * pulse + 0.25;
  }
}
