// Kaelvyr, the Rimebound (ranked-rift frost kit boss): the Frozen Heart on its
// carrier (a beating glacial crystal at the chest, a frost aura and a ground
// ring that closes in and turns white-hot as the hold limit nears), the heart
// lobbed from carrier to carrier on a pass, its room-wide shatter or quiet
// thaw; the Rime Breath cone and Rime Nova ring telegraphs (a fill sweep over
// the cast so the timing reads) and their icy blasts; and his Frozen Echoes
// (an ice shell round the copy, a rotating sigil under it, a big shard burst
// when it shatters).
//
// Every telegraph, the heart ring and the echo read are REQUIRED layers and
// draw on every preset; mist and debris are garnish thinned by the preset.

import * as THREE from 'three';
import { RIFT_KIT_TUNING } from '../sim/content/rift/rift_boss_kit_tuning';
import type {
  RiftKitEchoView,
  RiftKitFrostStrikeView,
  RiftKitHeartPassView,
  RiftKitHeartView,
} from '../sim/rift/rift_boss_kit/types';
import { floorVfxRenderOrder } from './floor_vfx_layer';
import {
  type RiftKitPalette,
  riftKitEffectKey,
  riftKitPalette,
  riftKitProgress,
} from './rift_boss_kit_fx_core';
import { type KitFx, kitCount, PhaseEdges } from './rift_kit_fx_kit';
import { GlowSlots, type KitGlow } from './rift_kit_fx_slots';
import {
  RIFT_KIT_FAN_SEGMENTS,
  type RiftKitHeartPlan,
  riftKitArcPointInto,
  riftKitFanFloats,
  riftKitFanInto,
  riftKitFanRimFloats,
  riftKitFanRimInto,
  riftKitHeartPlanInto,
  riftKitStrikeSweep,
} from './rift_kit_phase2_fx_core';

const P: RiftKitPalette = riftKitPalette('frost');
/** The echo's cast reads paler (it is the copy repeating, not the boss). */
const ECHO_TINT = 0xbfeaff;
const HOT = 0xffffff;
const HEART_SLOTS = 2;
const CONE_SLOTS = 5;
const NOVA_SLOTS = 5;
const ECHO_SLOTS = 4;

interface ConeSlot {
  fill: KitGlow;
  sweep: KitGlow;
  rim: KitGlow;
  fan: THREE.BufferGeometry;
  band: THREE.BufferGeometry;
  arc: number;
}

export class RiftKitFrostFx {
  private readonly edges = new PhaseEdges();
  private readonly crystals: GlowSlots;
  private readonly halos: GlowSlots;
  private readonly heartRings: GlowSlots;
  private readonly heartCounts: GlowSlots;
  private readonly passCrystals: GlowSlots;
  private readonly cones: ConeSlot[] = [];
  private coneUsed = 0;
  private coneShown = 0;
  private readonly novaFill: GlowSlots;
  private readonly novaSweep: GlowSlots;
  private readonly novaRim: GlowSlots;
  private readonly shells: GlowSlots;
  private readonly shellCores: GlowSlots;
  private readonly sigils: GlowSlots;
  private readonly sigilInner: GlowSlots;
  /** Every glow pool, listed once so the per-frame reset allocates nothing. */
  private readonly pools: readonly GlowSlots[];
  private readonly plan: RiftKitHeartPlan = {
    urgency: 0,
    beatHz: 1,
    crystal: 0.3,
    ring: 2,
    beat: 0,
  };
  private readonly pt = { x: 0, y: 0, z: 0 };
  private readonly pt2 = { x: 0, y: 0, z: 0 };
  private readonly color = new THREE.Color();
  private readonly hotColor = new THREE.Color(HOT);
  private mistClock = 0;

  constructor(
    root: THREE.Group,
    private readonly fx: KitFx,
  ) {
    const { res, geo } = fx;
    this.crystals = new GlowSlots(
      root,
      res,
      geo.shard,
      P.core,
      HEART_SLOTS,
      'rift-kit-heart-crystal',
      22,
    );
    this.halos = new GlowSlots(
      root,
      res,
      geo.sphere,
      P.primary,
      HEART_SLOTS,
      'rift-kit-heart-halo',
      21,
      'soft',
    );
    this.heartRings = new GlowSlots(
      root,
      res,
      geo.ring,
      P.primary,
      HEART_SLOTS,
      'rift-kit-heart-ring',
      14,
    );
    this.heartCounts = new GlowSlots(
      root,
      res,
      geo.thinRing,
      P.core,
      HEART_SLOTS,
      'rift-kit-heart-countdown',
      15,
    );
    this.passCrystals = new GlowSlots(root, res, geo.shard, P.core, 2, 'rift-kit-heart-pass', 22);
    for (let i = 0; i < CONE_SLOTS; i++) {
      const fan = res.geo(new THREE.BufferGeometry());
      fan.setAttribute(
        'position',
        new THREE.BufferAttribute(new Float32Array(riftKitFanFloats(RIFT_KIT_FAN_SEGMENTS)), 3),
      );
      const band = res.geo(new THREE.BufferGeometry());
      band.setAttribute(
        'position',
        new THREE.BufferAttribute(new Float32Array(riftKitFanRimFloats(RIFT_KIT_FAN_SEGMENTS)), 3),
      );
      const mk = (g: THREE.BufferGeometry, color: number, name: string, step: number): KitGlow => {
        const m = new THREE.Mesh(g, res.glow(color, 0));
        m.name = `${name}-${i}`;
        m.visible = false;
        m.frustumCulled = false;
        m.renderOrder = floorVfxRenderOrder('encounter', step);
        root.add(m);
        return m;
      };
      const slot: ConeSlot = {
        fill: mk(fan, P.deep, 'rift-kit-frost-cone-fill', 11),
        sweep: mk(fan, P.primary, 'rift-kit-frost-cone-sweep', 12),
        rim: mk(band, P.core, 'rift-kit-frost-cone-rim', 13),
        fan,
        band,
        arc: -1,
      };
      // Seeded at the tuned arc, so the first cast in a slot uploads nothing.
      this.writeArc(slot, (RIFT_KIT_TUNING.frostStrike.coneArcDeg * Math.PI) / 180);
      this.cones.push(slot);
    }
    this.novaFill = new GlowSlots(
      root,
      res,
      geo.disc,
      P.deep,
      NOVA_SLOTS,
      'rift-kit-frost-nova-fill',
      11,
    );
    this.novaSweep = new GlowSlots(
      root,
      res,
      geo.disc,
      P.primary,
      NOVA_SLOTS,
      'rift-kit-frost-nova-sweep',
      12,
    );
    this.novaRim = new GlowSlots(
      root,
      res,
      geo.ring,
      P.core,
      NOVA_SLOTS,
      'rift-kit-frost-nova-rim',
      13,
    );
    const ice = res.geo(new THREE.IcosahedronGeometry(1, 1));
    this.shells = new GlowSlots(
      root,
      res,
      ice,
      P.primary,
      ECHO_SLOTS,
      'rift-kit-echo-shell',
      21,
      'glow',
      THREE.BackSide,
    );
    this.shellCores = new GlowSlots(
      root,
      res,
      ice,
      P.accent,
      ECHO_SLOTS,
      'rift-kit-echo-glaze',
      21,
      'glow',
      THREE.FrontSide,
    );
    this.sigils = new GlowSlots(
      root,
      res,
      geo.ring,
      P.primary,
      ECHO_SLOTS,
      'rift-kit-echo-sigil',
      12,
    );
    this.sigilInner = new GlowSlots(
      root,
      res,
      geo.thinRing,
      P.core,
      ECHO_SLOTS * 2,
      'rift-kit-echo-sigil-rune',
      12,
    );
    this.pools = [
      this.crystals,
      this.halos,
      this.heartRings,
      this.heartCounts,
      this.passCrystals,
      this.novaFill,
      this.novaSweep,
      this.novaRim,
      this.shells,
      this.shellCores,
      this.sigils,
      this.sigilInner,
    ];
  }

  private writeArc(slot: ConeSlot, arc: number): void {
    if (Math.abs(slot.arc - arc) < 1e-4) return;
    slot.arc = arc;
    const fan = slot.fan.getAttribute('position') as THREE.BufferAttribute;
    riftKitFanInto(fan.array as Float32Array, arc, RIFT_KIT_FAN_SEGMENTS);
    fan.needsUpdate = true;
    const band = slot.band.getAttribute('position') as THREE.BufferAttribute;
    riftKitFanRimInto(band.array as Float32Array, arc, RIFT_KIT_FAN_SEGMENTS, 0.94, 0.035);
    band.needsUpdate = true;
  }

  begin(): void {
    this.edges.begin();
  }

  reset(): void {
    for (const s of this.pools) s.reset();
    for (let i = 0; i < this.coneShown; i++) {
      const c = this.cones[i];
      c.fill.visible = c.sweep.visible = c.rim.visible = false;
    }
    this.coneShown = 0;
    this.coneUsed = 0;
  }

  end(dt: number): void {
    this.edges.end();
    this.mistClock += dt;
    if (this.mistClock > 0.12) this.mistClock = 0;
    this.coneShown = this.coneUsed;
  }

  clear(): void {
    this.edges.clear();
  }

  // ------------------------------------------------------------ heart

  heart(e: RiftKitHeartView, instanceId: number): void {
    const fx = this.fx;
    const entered = this.edges.enter(riftKitEffectKey(instanceId, e.id), e.phase);
    const c = fx.anchors.get(e.carrierId);
    if (!c) return;
    const chest = c.y + c.height * 0.62;
    if (e.phase === 'shatter') {
      if (!entered) return;
      fx.flashes.spawn(c.x, chest, c.z, 0.5, 4.5, 0.5, HOT, 1);
      fx.flashes.spawn(c.x, chest, c.z, 1, 8, 0.8, P.primary, 0.5);
      fx.rings.spawn(c.x, c.y + 0.12, c.z, 0.5, 16, 0.9, P.primary, 1);
      fx.rings.spawn(c.x, c.y + 0.1, c.z, 0.3, 10, 0.7, P.core, 0.9);
      fx.columns.spawn(c.x, c.y, c.z, 0.8, 2.6, 0.7, P.primary, 0.9, 12);
      fx.shards.emit(c.x, chest, c.z, kitCount(fx, 40), 14, 7, P.accent, 1.3, 0.5, 12, 0.6);
      fx.sparks.emit(c.x, chest, c.z, kitCount(fx, 36), 12, 5, P.core, 0.9, 0.14, 5);
      fx.shake(0.55);
      return;
    }
    if (e.phase === 'thawed') {
      if (!entered) return;
      fx.flashes.spawn(c.x, chest, c.z, 0.3, 1.6, 0.5, P.core, 0.7);
      fx.rings.spawn(c.x, c.y + 0.1, c.z, 0.3, 3, 0.7, P.accent, 0.7);
      fx.sparks.emit(c.x, chest, c.z, kitCount(fx, 18), 2.5, 3, P.accent, 1.1, 0.12, -1.5, 0.4);
      return;
    }
    const plan = riftKitHeartPlanInto(this.plan, e.held, e.holdLimit, e.power, fx.time);
    const beat = fx.calm ? 0.5 : plan.beat;
    const crystal = this.crystals.take();
    const halo = this.halos.take();
    const ring = this.heartRings.take();
    const count = this.heartCounts.take();
    // The heart hovers just in front of the chest, turning slowly.
    const ox = Math.sin(fx.time * 0.9) * 0.15;
    const oz = Math.cos(fx.time * 0.9) * 0.15;
    const hot = this.color.setHex(P.primary).lerp(this.hotColor, plan.urgency).getHex();
    if (crystal) {
      crystal.position.set(c.x + ox, chest + 0.55, c.z + oz);
      crystal.rotation.set(0, fx.time * 1.6, 0.25);
      crystal.scale.setScalar(plan.crystal * (1 + 0.28 * beat));
      crystal.material.opacity = 0.85 + 0.15 * beat;
    }
    if (halo) {
      halo.position.set(c.x + ox, chest + 0.55, c.z + oz);
      halo.scale.setScalar(plan.crystal * (2.6 + 1.6 * beat + plan.urgency));
      halo.material.color.setHex(hot);
      halo.material.opacity = 0.22 + 0.3 * beat + 0.2 * plan.urgency;
    }
    if (ring) {
      ring.position.set(c.x, c.y + 0.12, c.z);
      const r = 2.6 + 0.25 * beat;
      ring.scale.set(r, 1, r);
      ring.material.color.setHex(hot);
      ring.material.opacity = 0.55 + 0.35 * plan.urgency + 0.1 * beat;
    }
    if (count) {
      // The hold clock: a bright band closing in on the carrier.
      count.position.set(c.x, c.y + 0.13, c.z);
      count.scale.set(plan.ring, 1, plan.ring);
      count.rotation.y = fx.time * 0.8;
      count.material.color.setHex(plan.urgency > 0.6 ? HOT : P.core);
      count.material.opacity = 0.7 + 0.3 * plan.urgency;
    }
    if (entered) {
      fx.flashes.spawn(c.x, chest + 0.5, c.z, 0.2, 1.6, 0.4, P.core, 0.9);
      fx.rings.spawn(c.x, c.y + 0.12, c.z, 0.3, 3.2, 0.5, P.primary, 0.9);
    }
    if (!fx.low && this.mistClock === 0) {
      fx.sparks.emit(
        c.x,
        c.y + 0.3,
        c.z,
        2 + Math.round(3 * plan.urgency),
        1.2,
        1.6,
        P.accent,
        1,
        0.09,
        -0.6,
        0.8,
      );
    }
  }

  heartPass(e: RiftKitHeartPassView, instanceId: number): void {
    const fx = this.fx;
    const entered = this.edges.enter(riftKitEffectKey(instanceId, e.id), 'pass');
    const a = fx.anchors.get(e.fromId);
    const b = fx.anchors.get(e.toId);
    if (!a || !b) return;
    const ay = a.y + a.height * 0.62 + 0.55;
    const by = b.y + b.height * 0.62 + 0.55;
    const t = riftKitProgress(e.remaining, e.total);
    const p = riftKitArcPointInto(this.pt, t, a.x, ay, a.z, b.x, by, b.z, 2.2);
    const crystal = this.passCrystals.take();
    if (crystal) {
      crystal.position.set(p.x, p.y, p.z);
      crystal.rotation.set(fx.time * 6, fx.time * 4, 0);
      crystal.scale.setScalar(0.42);
      crystal.material.opacity = 1;
    }
    // An icy streak from the thrower to the heart in flight.
    const q = riftKitArcPointInto(this.pt2, Math.max(0, t - 0.25), a.x, ay, a.z, b.x, by, b.z, 2.2);
    fx.bolts.bolt(q.x, q.y, q.z, p.x, p.y, p.z, e.id * 13, 0, P.primary, 0.08, 0.9, 0.02, false);
    if (entered) {
      fx.flashes.spawn(a.x, ay, a.z, 0.2, 1.4, 0.35, P.core, 0.9);
      fx.sparks.emit(a.x, ay, a.z, kitCount(fx, 12), 4, 2, P.accent, 0.5, 0.1, 2);
    }
    if (t > 0.92) fx.flashes.spawn(b.x, by, b.z, 0.2, 1.2, 0.25, P.core, 0.6);
  }

  // ------------------------------------------------------------ strikes

  strike(e: RiftKitFrostStrikeView, instanceId: number): void {
    const fx = this.fx;
    const entered = this.edges.enter(riftKitEffectKey(instanceId, e.id), e.phase);
    const y = fx.groundY(e.x, e.z);
    const tint = e.echo ? ECHO_TINT : P.primary;
    if (e.phase === 'cast') {
      const sweep = riftKitStrikeSweep(e.remaining, e.total);
      const urgent = sweep > 0.8;
      const pulse = fx.calm ? 1 : 0.8 + 0.2 * Math.sin(fx.time * (6 + 10 * sweep));
      if (e.shape === 'cone') {
        const slot = this.cones[this.coneUsed];
        if (!slot) return;
        this.coneUsed++;
        this.writeArc(slot, e.arc);
        for (let k = 0; k < 3; k++) {
          const m = k === 0 ? slot.fill : k === 1 ? slot.sweep : slot.rim;
          m.visible = true;
          m.position.set(e.x, y + 0.09, e.z);
          m.rotation.set(0, e.angle, 0);
        }
        slot.fill.scale.set(e.radius, 1, e.radius);
        slot.fill.material.color.setHex(P.deep);
        slot.fill.material.opacity = 0.28;
        slot.sweep.position.y = y + 0.1;
        slot.sweep.scale.set(e.radius * sweep, 1, e.radius * sweep);
        slot.sweep.material.color.setHex(tint);
        slot.sweep.material.opacity = 0.38 + 0.25 * sweep;
        slot.rim.position.y = y + 0.11;
        slot.rim.scale.set(e.radius, 1, e.radius);
        slot.rim.material.color.setHex(urgent ? HOT : tint);
        slot.rim.material.opacity = (0.75 + 0.25 * sweep) * pulse;
      } else {
        const fill = this.novaFill.take();
        const sw = this.novaSweep.take();
        const rim = this.novaRim.take();
        if (fill) {
          fill.position.set(e.x, y + 0.09, e.z);
          fill.scale.set(e.radius, 1, e.radius);
          fill.material.color.setHex(P.deep);
          fill.material.opacity = 0.28;
        }
        if (sw) {
          sw.position.set(e.x, y + 0.1, e.z);
          sw.scale.set(e.radius * sweep, 1, e.radius * sweep);
          sw.material.color.setHex(tint);
          sw.material.opacity = 0.36 + 0.25 * sweep;
        }
        if (rim) {
          rim.position.set(e.x, y + 0.11, e.z);
          rim.scale.set(e.radius, 1, e.radius);
          rim.material.color.setHex(urgent ? HOT : tint);
          rim.material.opacity = (0.75 + 0.25 * sweep) * pulse;
        }
      }
      if (entered) {
        const src = fx.anchors.get(e.sourceId);
        if (src)
          fx.flashes.spawn(src.x, src.y + src.height * 0.7, src.z, 0.3, 1.8, 0.45, P.core, 0.8);
      }
      return;
    }
    // Landed: a flash-frozen burst that rolls out over the telegraph.
    const p = riftKitProgress(e.remaining, e.total);
    if (e.shape === 'cone') {
      const slot = this.cones[this.coneUsed];
      if (slot) {
        this.coneUsed++;
        this.writeArc(slot, e.arc);
        slot.fill.visible = true;
        slot.fill.position.set(e.x, y + 0.1, e.z);
        slot.fill.rotation.set(0, e.angle, 0);
        const r = e.radius * (0.7 + 0.3 * p);
        slot.fill.scale.set(r, 1, r);
        slot.fill.material.opacity = 0.9 * (1 - p);
        slot.fill.material.color.setHex(P.core);
      }
    } else {
      const fill = this.novaFill.take();
      if (fill) {
        fill.position.set(e.x, y + 0.1, e.z);
        fill.scale.set(e.radius, 1, e.radius);
        fill.material.color.setHex(P.core);
        fill.material.opacity = 0.8 * (1 - p);
      }
    }
    if (!entered) return;
    if (e.shape === 'cone') {
      const dx = Math.sin(e.angle);
      const dz = Math.cos(e.angle);
      for (let k = 1; k <= 4; k++) {
        const d = (e.radius * k) / 4.4;
        const px = e.x + dx * d;
        const pz = e.z + dz * d;
        const gy = fx.groundY(px, pz);
        fx.flashes.spawn(px, gy + 0.6, pz, 0.3, 1.2 + k * 0.5, 0.45, P.core, 0.85);
        fx.shards.emit(px, gy + 0.2, pz, kitCount(fx, 8), 5, 7, P.accent, 1, 0.34, 14, d * 0.25);
      }
      fx.rings.spawn(e.x, y + 0.12, e.z, 0.4, 3, 0.4, P.core, 0.9);
    } else {
      fx.rings.spawn(e.x, y + 0.12, e.z, 0.5, e.radius * 1.15, 0.55, P.core, 1);
      fx.rings.spawn(e.x, y + 0.1, e.z, 0.3, e.radius * 0.8, 0.45, P.primary, 0.85);
      fx.columns.spawn(e.x, y, e.z, e.radius * 0.35, e.radius * 0.6, 0.45, P.primary, 0.7, 5);
      fx.shards.emit(
        e.x,
        y + 0.3,
        e.z,
        kitCount(fx, 26),
        10,
        6,
        P.accent,
        1.1,
        0.38,
        14,
        e.radius * 0.5,
      );
    }
    fx.sparks.emit(e.x, y + 0.5, e.z, kitCount(fx, 20), 8, 4, P.core, 0.7, 0.12, 4, 1);
    fx.shake(0.22);
  }

  // ------------------------------------------------------------ echoes

  echo(e: RiftKitEchoView, instanceId: number): void {
    const fx = this.fx;
    const entered = this.edges.enter(riftKitEffectKey(instanceId, e.id), e.phase);
    const body = fx.anchors.get(e.echoId);
    const x = body?.x ?? e.x;
    const z = body?.z ?? e.z;
    const gy = body?.y ?? fx.groundY(e.x, e.z);
    const h = body?.height ?? 5;
    if (e.phase === 'shatter') {
      if (!entered) return;
      const cy = gy + h * 0.5;
      fx.flashes.spawn(x, cy, z, 0.6, h * 0.9, 0.5, HOT, 1);
      fx.flashes.spawn(x, cy, z, 1, h * 1.4, 0.7, P.primary, 0.45);
      fx.rings.spawn(x, gy + 0.12, z, 0.6, 7, 0.7, P.core, 1);
      fx.shards.emit(x, cy, z, kitCount(fx, 46), 12, 8, P.accent, 1.4, 0.6, 14, h * 0.25);
      fx.shards.emit(x, cy, z, kitCount(fx, 20), 6, 10, P.core, 1.1, 0.3, 16, h * 0.2);
      fx.sparks.emit(x, cy, z, kitCount(fx, 30), 9, 4, P.core, 0.9, 0.12, 4, h * 0.2);
      fx.shake(0.3);
      return;
    }
    const repeating = e.phase === 'repeat';
    const pulse = fx.calm ? 1 : 0.85 + 0.15 * Math.sin(fx.time * (repeating ? 9 : 2.2));
    const shell = this.shells.take();
    const glaze = this.shellCores.take();
    const r = h * 0.38;
    if (shell) {
      shell.position.set(x, gy + h * 0.5, z);
      shell.scale.set(r, h * 0.58, r);
      shell.rotation.y = e.facing;
      shell.material.opacity = (repeating ? 0.55 : 0.38) * pulse;
    }
    if (glaze) {
      glaze.position.set(x, gy + h * 0.5, z);
      glaze.scale.set(r * 0.98, h * 0.57, r * 0.98);
      glaze.rotation.y = e.facing + 0.4;
      glaze.material.opacity = (repeating ? 0.22 : 0.12) * pulse;
    }
    const sigil = this.sigils.take();
    if (sigil) {
      sigil.position.set(x, gy + 0.11, z);
      const sr = 2.4 + (repeating ? 0.4 * pulse : 0);
      sigil.scale.set(sr, 1, sr);
      sigil.material.color.setHex(repeating ? HOT : P.primary);
      sigil.material.opacity = 0.75 * pulse;
    }
    for (let k = 0; k < 2; k++) {
      const rune = this.sigilInner.take();
      if (!rune) break;
      rune.position.set(x, gy + 0.12, z);
      const rr = k === 0 ? 1.7 : 3.1;
      rune.scale.set(rr, 1, rr);
      rune.rotation.y = (k === 0 ? 1 : -1) * fx.time * 0.6;
      rune.material.opacity = 0.6 * pulse;
    }
    if (entered && e.phase === 'frozen') {
      fx.flashes.spawn(x, gy + h * 0.5, z, 0.5, h * 0.7, 0.5, P.core, 0.9);
      fx.rings.spawn(x, gy + 0.12, z, 0.4, 4, 0.6, P.primary, 0.9);
      fx.shards.emit(x, gy + 0.4, z, kitCount(fx, 18), 4, 6, P.accent, 0.9, 0.3, 12, 1);
    }
    if (!fx.low && this.mistClock === 0) {
      fx.sparks.emit(x, gy + 0.3, z, 2, 1.4, 1.2, P.accent, 1.2, 0.1, -0.4, r);
    }
  }
}
