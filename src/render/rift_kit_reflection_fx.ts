// Tholaris's Mirror of the Self (ranked-rift arcane kit): the VFX round each
// player's void reflection. The reflection's BODY is the player's own class
// rig under the 'void-reflection' veil (ghost_style_core.ts); this painter
// draws what tells the story round it:
// - summon: a void rift tears open on the floor beside the player (a dark
//   pool, a violet rim and a light crack climbing out of it), the reflection
//   steps out of it in a burst;
// - hunt: a jagged violet tether from the reflection to its player (whose
//   reflection is whose, at a glance) and a countdown ring under the body
//   that closes in and pulses as the collapse nears; garnish: void wisps;
// - shatter (killed): void glass bursting outward;
// - collapse (timer ran out): a lance from where it stood into its player;
// - fade (its player is gone): a quiet scatter of wisps.
//
// Pure planning: rift_kit_reflection_core.ts. Built ONCE under the kit's
// compile gate with the other painters (rift_boss_kit_fx.ts): no live-frame
// material, geometry or scene attach. The body needs no encounter prewarm: it
// is its own player's class rig, already resident in the room, and the veil
// is the spirit-veil program family the boot manifest links for every rig.

import type * as THREE from 'three';
import type { RiftKitReflectionView } from '../sim/rift/rift_boss_kit/types';
import {
  type RiftKitPalette,
  riftKitEffectKey,
  riftKitJitterBucket,
  riftKitPalette,
} from './rift_boss_kit_fx_core';
import { type KitFx, kitCount, PhaseEdges } from './rift_kit_fx_kit';
import { GlowSlots } from './rift_kit_fx_slots';
import {
  type RiftKitReflectionClock,
  type RiftKitReflectionRift,
  riftKitReflectionClockInto,
  riftKitReflectionRiftInto,
  riftKitReflectionTetherAlpha,
  riftKitReflectionTetherWidth,
} from './rift_kit_reflection_core';

const P: RiftKitPalette = riftKitPalette('arcane');
/** Reflections live at once (the five-player cap). */
const SLOTS = 5;

export class RiftKitReflectionFx {
  private readonly edges = new PhaseEdges();
  private readonly riftPools: GlowSlots;
  private readonly riftRims: GlowSlots;
  private readonly riftBeams: GlowSlots;
  private readonly clockRings: GlowSlots;
  private readonly clockFloors: GlowSlots;
  private readonly clock: RiftKitReflectionClock = { radius: 0, alpha: 0, urgency: 0 };
  private readonly rift: RiftKitReflectionRift = { radius: 0, height: 0, alpha: 0 };
  private wispClock = 0;

  constructor(
    root: THREE.Group,
    private readonly fx: KitFx,
  ) {
    const { res, geo } = fx;
    this.riftPools = new GlowSlots(
      root,
      res,
      geo.disc,
      P.deep,
      SLOTS,
      'rift-kit-reflection-pool',
      10,
      'wash',
    );
    this.riftRims = new GlowSlots(
      root,
      res,
      geo.ring,
      P.primary,
      SLOTS,
      'rift-kit-reflection-rim',
      12,
    );
    this.riftBeams = new GlowSlots(
      root,
      res,
      geo.beam,
      P.accent,
      SLOTS,
      'rift-kit-reflection-crack',
      18,
      'gradient',
    );
    this.clockRings = new GlowSlots(
      root,
      res,
      geo.ring,
      P.accent,
      SLOTS,
      'rift-kit-reflection-clock',
      12,
    );
    this.clockFloors = new GlowSlots(
      root,
      res,
      geo.disc,
      P.deep,
      SLOTS,
      'rift-kit-reflection-clock-floor',
      10,
      'wash',
    );
  }

  begin(): void {
    this.edges.begin();
  }

  reset(): void {
    this.riftPools.reset();
    this.riftRims.reset();
    this.riftBeams.reset();
    this.clockRings.reset();
    this.clockFloors.reset();
  }

  end(dt = 0): void {
    this.edges.end();
    this.wispClock += dt;
    if (this.wispClock > 0.12) this.wispClock = 0;
  }

  clear(): void {
    this.edges.clear();
  }

  reflection(e: RiftKitReflectionView, instanceId: number): void {
    const key = riftKitEffectKey(instanceId, e.id);
    const entered = this.edges.enter(key, e.phase);
    switch (e.phase) {
      case 'summon':
        this.summon(e, entered);
        return;
      case 'hunt':
        this.hunt(e, entered);
        return;
      case 'shatter':
        if (entered) this.shatter(e);
        return;
      case 'collapse':
        this.collapse(e, entered);
        return;
      case 'fade':
        if (entered) this.fade(e);
    }
  }

  private summon(e: RiftKitReflectionView, entered: boolean): void {
    const fx = this.fx;
    const y = fx.groundY(e.x, e.z);
    const r = riftKitReflectionRiftInto(this.rift, e.remaining, e.total);
    if (entered) {
      fx.flashes.spawn(e.x, y + 0.5, e.z, 0.2, 0.9, 0.35, P.core, 0.9);
      fx.rings.spawn(e.x, y + 0.1, e.z, 0.2, 1.6, 0.5, P.primary, 0.9);
    }
    const pool = this.riftPools.take();
    if (pool) {
      pool.position.set(e.x, y + 0.05, e.z);
      pool.scale.set(r.radius, 1, r.radius);
      pool.material.opacity = 0.85 * r.alpha;
    }
    const rim = this.riftRims.take();
    if (rim) {
      rim.position.set(e.x, y + 0.08, e.z);
      rim.scale.set(r.radius * 1.05, 1, r.radius * 1.05);
      rim.rotation.y = fx.calm ? 0 : fx.time * 1.6;
      rim.material.opacity = r.alpha;
    }
    const beam = this.riftBeams.take();
    if (beam) {
      beam.position.set(e.x, y, e.z);
      beam.scale.set(r.radius * 0.35, r.height, r.radius * 0.35);
      beam.material.opacity = 0.9 * r.alpha;
    }
    if (!fx.low && this.wispClock === 0) {
      fx.sparks.emit(e.x, y + 0.2, e.z, kitCount(fx, 3), 0.6, 3, P.accent, 0.7, 0.09, -1, r.radius);
    }
  }

  private hunt(e: RiftKitReflectionView, entered: boolean): void {
    const fx = this.fx;
    const body = e.entityId !== null ? fx.anchors.get(e.entityId) : null;
    const x = body?.live ? body.x : e.x;
    const z = body?.live ? body.z : e.z;
    const y = fx.groundY(x, z);
    if (entered) {
      // The reflection steps out of its rift.
      fx.flashes.spawn(x, y + 1, z, 0.4, 1.6, 0.45, P.core, 1);
      fx.columns.spawn(x, y, z, 0.5, 1.1, 0.55, P.primary, 0.95, 4.5);
      fx.rings.spawn(x, y + 0.12, z, 0.3, 2.4, 0.6, P.accent, 1);
      fx.ink.emit(x, y + 0.6, z, kitCount(fx, 12), 4, 3, P.deep, 1, 0.45, 3, 0.6);
      fx.sparks.emit(x, y + 0.8, z, kitCount(fx, 16), 5, 4, P.accent, 0.7, 0.1, 5, 0.5);
    }
    const c = riftKitReflectionClockInto(this.clock, e.remaining, e.total, fx.time, fx.calm);
    const floor = this.clockFloors.take();
    if (floor) {
      floor.position.set(x, y + 0.05, z);
      floor.scale.set(c.radius, 1, c.radius);
      floor.material.opacity = 0.45 + 0.25 * c.urgency;
    }
    const ring = this.clockRings.take();
    if (ring) {
      ring.position.set(x, y + 0.09, z);
      ring.scale.set(c.radius, 1, c.radius);
      ring.material.opacity = c.alpha;
      ring.material.color.setHex(c.urgency > 0.5 ? P.core : P.accent);
    }
    // The tether to its player: whose reflection is whose.
    const owner = fx.anchors.get(e.ownerId);
    if (owner?.live) {
      const h = (body?.height ?? 2.1) * 0.55;
      const bucket = riftKitJitterBucket(fx.time, fx.calm ? 2 : 9 + 8 * c.urgency);
      fx.bolts.bolt(
        x,
        y + h,
        z,
        owner.x,
        owner.y + owner.height * 0.55,
        owner.z,
        e.id,
        bucket,
        P.primary,
        riftKitReflectionTetherWidth(c.urgency),
        riftKitReflectionTetherAlpha(c.urgency),
        0.12 + 0.18 * c.urgency,
        false,
      );
    }
    if (!fx.low && this.wispClock === 0) {
      fx.sparks.emit(x, y + 0.4, z, kitCount(fx, 2), 0.5, 2.5, P.accent, 0.8, 0.08, -1.5, 0.5);
    }
  }

  private shatter(e: RiftKitReflectionView): void {
    const fx = this.fx;
    const y = fx.groundY(e.x, e.z);
    fx.flashes.spawn(e.x, y + 1, e.z, 0.4, 1.8, 0.4, 0xffffff, 1);
    fx.rings.spawn(e.x, y + 0.12, e.z, 0.3, 3, 0.55, P.primary, 1);
    fx.shards.emit(e.x, y + 1, e.z, kitCount(fx, 22), 8, 6, P.accent, 1.1, 0.4, 14, 0.5);
    fx.ink.emit(e.x, y + 0.8, e.z, kitCount(fx, 10), 5, 3, P.deep, 1, 0.45, 4, 0.5);
    fx.sparks.emit(e.x, y + 1, e.z, kitCount(fx, 14), 7, 4, P.core, 0.6, 0.1, 6, 0.4);
  }

  private collapse(e: RiftKitReflectionView, entered: boolean): void {
    const fx = this.fx;
    const y = fx.groundY(e.x, e.z);
    const owner = fx.anchors.get(e.ownerId);
    if (!owner) return;
    const oy = owner.y + owner.height * 0.5;
    // The lance: where it stood into its player, fading over the phase.
    const fade = e.total > 0 ? Math.max(0, e.remaining / e.total) : 0;
    fx.bolts.bolt(
      e.x,
      y + 1.1,
      e.z,
      owner.x,
      oy,
      owner.z,
      e.id,
      riftKitJitterBucket(fx.time, fx.calm ? 2 : 14),
      P.primary,
      0.09,
      fade,
      0.22,
      true,
    );
    if (!entered) return;
    fx.flashes.spawn(e.x, y + 1, e.z, 0.6, 1.4, 0.35, P.core, 1);
    fx.ink.emit(e.x, y + 1, e.z, kitCount(fx, 14), 3, 2, P.deep, 0.9, 0.5, 2, 0.4);
    fx.flashes.spawn(owner.x, oy, owner.z, 0.5, 1.9, 0.5, P.primary, 1);
    fx.rings.spawn(owner.x, owner.y + 0.12, owner.z, 0.4, 3.2, 0.6, P.accent, 1);
    fx.columns.spawn(owner.x, owner.y, owner.z, 0.6, 1.2, 0.5, P.primary, 0.9, 5);
    fx.shards.emit(owner.x, oy, owner.z, kitCount(fx, 18), 6, 5, P.accent, 1, 0.38, 12, 0.4);
    fx.shake(0.28);
  }

  private fade(e: RiftKitReflectionView): void {
    const fx = this.fx;
    const y = fx.groundY(e.x, e.z);
    fx.rings.spawn(e.x, y + 0.1, e.z, 0.3, 1.6, 0.6, P.primary, 0.6);
    fx.flashes.spawn(e.x, y + 1, e.z, 0.3, 0.9, 0.4, P.accent, 0.6);
    fx.sparks.emit(e.x, y + 1, e.z, kitCount(fx, 12), 1.5, 2, P.accent, 1, 0.1, -1, 0.6);
    fx.ink.emit(e.x, y + 0.8, e.z, kitCount(fx, 8), 2, 1.5, P.deep, 1, 0.4, 1, 0.5);
  }
}
