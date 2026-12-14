// Tholaris, the Voidseer (ranked-rift arcane kit boss): the void shards. The
// falling shard itself is the reused Ignivar raid meteor (MageGroundFx's void
// flavour, fed by riftKitShardWarningsInto, dropped from
// RIFT_VOID_SHARD_DROP_HEIGHT so the whole fall reads in frame); this module
// rides it with a big bright crystal, a trail and a sky beam down to the
// impact point while it falls (the actionable 'shard-fall' read), then the
// void shockwave, crystal spikes and flash at the landing. His Mirror of the
// Self reflections are rift_kit_reflection_fx.ts.

import type * as THREE from 'three';
import type { RiftKitShardView } from '../sim/rift/rift_boss_kit/types';
import {
  RIFT_VOID_SHARD_DROP_HEIGHT,
  type RiftKitPalette,
  type RiftVoidShardFall,
  riftKitEffectKey,
  riftKitPalette,
  riftVoidShardFallInto,
} from './rift_boss_kit_fx_core';
import { type KitFx, kitCount, PhaseEdges } from './rift_kit_fx_kit';
import { GlowSlots } from './rift_kit_fx_slots';

const P: RiftKitPalette = riftKitPalette('arcane');
/** Void shards falling at once (Tholaris drops a few per volley). */
const SHARD_SLOTS = 6;

export class RiftKitVoidFx {
  private readonly edges = new PhaseEdges();
  // The falling shard's ride-along: crystal, its halo, the sky beam onto the
  // impact point and the landing ring that tightens as it drops.
  private readonly shardCrystals: GlowSlots;
  private readonly shardHalos: GlowSlots;
  private readonly shardBeams: GlowSlots;
  private readonly shardBeamCores: GlowSlots;
  private readonly fall: RiftVoidShardFall = { falling: false, height: 0, t: 0 };
  private trailClock = 0;

  constructor(
    root: THREE.Group,
    private readonly fx: KitFx,
  ) {
    const { res, geo } = fx;
    this.shardCrystals = new GlowSlots(
      root,
      res,
      geo.shard,
      P.core,
      SHARD_SLOTS,
      'rift-kit-shard-fall',
      22,
    );
    this.shardHalos = new GlowSlots(
      root,
      res,
      geo.sphere,
      P.primary,
      SHARD_SLOTS,
      'rift-kit-shard-fall-halo',
      21,
    );
    this.shardBeams = new GlowSlots(
      root,
      res,
      geo.column,
      P.primary,
      SHARD_SLOTS,
      'rift-kit-shard-beam',
      18,
    );
    this.shardBeamCores = new GlowSlots(
      root,
      res,
      geo.column,
      P.core,
      SHARD_SLOTS,
      'rift-kit-shard-beam-core',
      18,
    );
  }

  begin(): void {
    this.edges.begin();
  }

  /** Called once per frame before any effect: hides the persistent pieces;
   *  the effect calls below show what is live. */
  reset(): void {
    this.shardCrystals.reset();
    this.shardHalos.reset();
    this.shardBeams.reset();
    this.shardBeamCores.reset();
  }

  end(dt = 0): void {
    this.edges.end();
    this.trailClock += dt;
    if (this.trailClock > 0.05) this.trailClock = 0;
  }

  clear(): void {
    this.edges.clear();
  }

  // ------------------------------------------------------------ shards

  shard(e: RiftKitShardView, instanceId: number): void {
    const fx = this.fx;
    const key = riftKitEffectKey(instanceId, e.id);
    const entered = this.edges.enter(key, e.phase);
    const y = fx.groundY(e.x, e.z);
    if (e.phase === 'falling') {
      this.shardFalling(e, y);
      return;
    }
    if (!entered) return;
    fx.flashes.spawn(e.x, y + 0.6, e.z, 0.6, e.radius * 1.1, 0.45, 0xffffff, 1);
    fx.flashes.spawn(e.x, y + 0.6, e.z, 0.4, e.radius * 0.7, 0.4, P.core, 1);
    fx.rings.spawn(e.x, y + 0.13, e.z, 0.3, e.radius * 1.35, 0.6, P.primary, 1);
    fx.rings.spawn(e.x, y + 0.11, e.z, 0.2, e.radius * 0.9, 0.45, P.accent, 0.8);
    fx.columns.spawn(e.x, y, e.z, e.radius * 0.25, e.radius * 0.45, 0.45, P.primary, 0.85, 6);
    fx.shards.emit(
      e.x,
      y + 0.3,
      e.z,
      kitCount(fx, 14),
      6,
      9,
      P.accent,
      1,
      0.38,
      16,
      e.radius * 0.4,
    );
    fx.sparks.emit(e.x, y + 0.3, e.z, kitCount(fx, 20), 8, 4, P.core, 0.6, 0.12, 6, e.radius * 0.3);
    fx.shards.emit(e.x, y + 0.6, e.z, kitCount(fx, 18), 11, 6, P.core, 1.2, 0.5, 14, 0.4);
    fx.ink.emit(e.x, y + 0.4, e.z, kitCount(fx, 12), 5, 3, P.deep, 1.2, 0.5, 4, e.radius * 0.3);
    fx.shake(0.32);
  }

  /** The crystal riding the meteor body down, its trail, and a sky beam
   *  pinning the impact point (REQUIRED: 'shard-fall'). */
  private shardFalling(e: RiftKitShardView, y: number): void {
    const fx = this.fx;
    const fall = riftVoidShardFallInto(this.fall, e.remaining, e.total);
    const pulse = fx.calm ? 1 : 0.85 + 0.15 * Math.sin(fx.time * 14 + e.id);
    // The beam stands from the first frame (the reveal lead included): it is
    // the "it lands HERE" read even before the crystal shows.
    const beam = this.shardBeams.take();
    const beamTop = RIFT_VOID_SHARD_DROP_HEIGHT + 4;
    if (beam) {
      beam.position.set(e.x, y, e.z);
      const w = 0.5 + 0.4 * fall.t;
      beam.scale.set(w, beamTop, w);
      beam.material.opacity = (0.16 + 0.22 * fall.t) * pulse;
    }
    const core = this.shardBeamCores.take();
    if (core) {
      core.position.set(e.x, y, e.z);
      core.scale.set(0.12 + 0.1 * fall.t, beamTop, 0.12 + 0.1 * fall.t);
      core.material.opacity = (0.35 + 0.4 * fall.t) * pulse;
    }
    if (!fall.falling) return;
    const cy = y + fall.height;
    const crystal = this.shardCrystals.take();
    if (crystal) {
      crystal.position.set(e.x, cy, e.z);
      crystal.rotation.set(0.3, fx.time * 5 + e.id, Math.PI);
      crystal.scale.set(0.9, 1.9, 0.9);
      crystal.material.opacity = 1;
    }
    const halo = this.shardHalos.take();
    if (halo) {
      halo.position.set(e.x, cy, e.z);
      halo.scale.setScalar(1.8 + 0.4 * pulse);
      halo.material.opacity = 0.42 * pulse;
    }
    // A trail of void motes shed behind it (garnish, thinned on low).
    if (this.trailClock === 0) {
      fx.sparks.emit(e.x, cy + 0.8, e.z, fx.low ? 1 : 3, 0.8, 2.5, P.accent, 0.5, 0.16, -1, 0.4);
    }
  }
}
