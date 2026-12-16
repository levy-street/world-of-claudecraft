// The ranked-rift boss kit VFX coordinator: reads IWorld.riftBossKit() (the
// wire-safe view both worlds hand the renderer) and drives the four per-boss
// painters (rift_kit_void_fx.ts and rift_kit_reflection_fx.ts Tholaris, rift_kit_storm_fx.ts Ixavor,
// rift_kit_tide_fx.ts Krellun, rift_kit_duel_fx.ts Durgan) plus the S-rank
// Rift Fury aura, all on the pooled toolkit in rift_kit_fx_kit.ts. Pure
// planning lives in rift_boss_kit_fx_core.ts.
//
// Lifecycle: RiftDeathZoneVisuals builds it with the rest of the rift scope
// and syncs it beside the hoard cues (no renderer.ts wiring). Everything is
// built ONCE here and attached through the compile gate
// (attachSceneGroupGated), every pool hidden until used: no live-frame
// material, geometry, light or scene attach. The void shard's falling read is
// the reused raid meteor (MageGroundFx, fed by riftKitShardWarningsInto).
//
// Render never mutates the world: entity positions are read, smoothed and
// drawn; nothing is written back.

import * as THREE from 'three';
import type { RiftBossKitView } from '../sim/rift/rift_boss_kit/types';
import type { IWorld } from '../world_api';
import { floorVfxRenderOrder } from './floor_vfx_layer';
import { attachSceneGroupGated } from './gated_scene_attach';
import { GFX, type GfxTier } from './gfx';
import { setRenderCategory } from './renderer_diagnostics';
import {
  RIFT_KIT_FURY_COLOR,
  riftKitFuryStrength,
  riftKitLayerVisible,
  riftKitParticleScale,
} from './rift_boss_kit_fx_core';
import { RiftKitBodyFootprints } from './rift_kit_body_footprint';
import { RiftKitDuelFx } from './rift_kit_duel_fx';
import { RiftKitEmberFx } from './rift_kit_ember_fx';
import { RiftKitFrostFx } from './rift_kit_frost_fx';
import {
  BoltBatch,
  BurstPool,
  ColumnPool,
  FlashPool,
  KitAnchors,
  type KitFx,
  KitGeometry,
  KitResources,
  RingPool,
} from './rift_kit_fx_kit';
import { RiftKitNecroFx } from './rift_kit_necro_fx';
import { RiftKitReflectionFx } from './rift_kit_reflection_fx';
import { RiftKitStormFx } from './rift_kit_storm_fx';
import { RiftKitTideFx } from './rift_kit_tide_fx';
import { RiftKitVenomFx } from './rift_kit_venom_fx';
import { RiftKitVoidFx } from './rift_kit_void_fx';
import { buildRiftVoidMeteorStandIn } from './rift_void_meteor_stand_in';

type Glow = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

export class RiftBossKitFx {
  readonly readyForEntry: Promise<void>;
  private readonly root = new THREE.Group();
  private readonly res = new KitResources();
  private readonly fx: KitFx;
  private readonly voidFx: RiftKitVoidFx;
  private readonly reflectionFx: RiftKitReflectionFx;
  private readonly stormFx: RiftKitStormFx;
  private readonly tideFx: RiftKitTideFx;
  private readonly duelFx: RiftKitDuelFx;
  private readonly frostFx: RiftKitFrostFx;
  private readonly venomFx: RiftKitVenomFx;
  private readonly necroFx: RiftKitNecroFx;
  private readonly emberFx: RiftKitEmberFx;
  private readonly furyShell: Glow;
  private readonly furyRing: Glow;
  private readonly bursts: readonly BurstPool[];
  private readonly oneShots: readonly { update(dt: number): void }[];
  private view: RiftBossKitView | null = null;
  private lastInstance = -1;
  private disposed = false;

  constructor(
    scene: THREE.Scene,
    groundY: (x: number, z: number) => number,
    world: IWorld | undefined,
    compileGate?: (target: THREE.Object3D) => Promise<unknown>,
    private readonly reducedMotion: () => boolean = () => false,
    shake?: (amount: number) => void,
    tier: GfxTier = GFX.tier,
  ) {
    this.root.name = 'rift-boss-kit-fx';
    setRenderCategory(this.root, 'ui3d');
    const res = this.res;
    const geo = new KitGeometry(res);
    const low = !riftKitLayerVisible('chain-sparks', tier);
    const sparks = new BurstPool(this.root, res, geo.shard, 320, 'rift-kit-sparks', 3);
    const shards = new BurstPool(this.root, res, geo.shard, 160, 'rift-kit-shards', 5);
    const ink = new BurstPool(
      this.root,
      res,
      geo.shard,
      96,
      'rift-kit-ink',
      11,
      res.wash(0xffffff, 0.92),
    );
    const dust = new BurstPool(
      this.root,
      res,
      geo.sphere,
      120,
      'rift-kit-dust',
      13,
      res.wash(0xffffff, 0.5),
    );
    const rings = new RingPool(this.root, res, geo, 16);
    const flashes = new FlashPool(this.root, res, geo, 16);
    const columns = new ColumnPool(this.root, res, geo, 8);
    this.fx = {
      res,
      geo,
      bolts: new BoltBatch(this.root, res, geo, 900),
      sparks,
      shards,
      ink,
      dust,
      rings,
      flashes,
      columns,
      anchors: new KitAnchors(world, undefined, groundY),
      bodies: new RiftKitBodyFootprints(scene),
      groundY,
      low,
      particleScale: riftKitParticleScale(tier),
      shake: (amount) => {
        if (!this.reducedMotion()) shake?.(amount);
      },
      time: 0,
      calm: false,
    };
    this.bursts = [sparks, shards, ink, dust];
    this.oneShots = [rings, flashes, columns];
    this.voidFx = new RiftKitVoidFx(this.root, this.fx);
    this.reflectionFx = new RiftKitReflectionFx(this.root, this.fx);
    this.stormFx = new RiftKitStormFx(this.root, this.fx);
    this.tideFx = new RiftKitTideFx(this.root, this.fx);
    this.duelFx = new RiftKitDuelFx(this.root, this.fx);
    this.frostFx = new RiftKitFrostFx(this.root, this.fx);
    this.venomFx = new RiftKitVenomFx(this.root, this.fx);
    this.necroFx = new RiftKitNecroFx(this.root, this.fx);
    this.emberFx = new RiftKitEmberFx(this.root, this.fx);
    this.furyShell = new THREE.Mesh(geo.sphere, res.glow(RIFT_KIT_FURY_COLOR, 0, THREE.BackSide));
    this.furyShell.name = 'rift-kit-fury-aura';
    this.furyRing = new THREE.Mesh(geo.ring, res.glow(RIFT_KIT_FURY_COLOR, 0));
    this.furyRing.name = 'rift-kit-fury-ring';
    this.furyShell.renderOrder = floorVfxRenderOrder('encounter', 19);
    this.furyRing.renderOrder = floorVfxRenderOrder('encounter', 12);
    for (const m of [this.furyShell, this.furyRing]) {
      m.visible = false;
      m.frustumCulled = false;
      this.root.add(m);
    }
    // The void shard's reused raid meteor mints its `:void` materials at the
    // first shard; their hidden twin links under this same gate.
    this.root.add(buildRiftVoidMeteorStandIn(res));
    // Every pool is built and present (hidden) when the gate compiles the root,
    // so each program links before the first kit fight ever draws it.
    this.readyForEntry = attachSceneGroupGated(
      scene,
      this.root,
      compileGate,
      () => this.disposed,
    ).catch(() => {});
  }

  /** The live kit view for this frame (null outside a ranked kit fight). */
  sync(view: RiftBossKitView | null): void {
    if (this.disposed) return;
    this.view = view;
  }

  update(dt: number): void {
    if (this.disposed) return;
    const fx = this.fx;
    const step = Math.max(0, Math.min(0.1, dt));
    fx.time += step;
    fx.calm = this.reducedMotion();
    const view = this.view;
    if (view && view.instanceId !== this.lastInstance) {
      this.lastInstance = view.instanceId;
      this.voidFx.clear();
      this.reflectionFx.clear();
      this.fx.bodies.clear();
      this.stormFx.clear();
      this.tideFx.clear();
      this.duelFx.clear();
      this.frostFx.clear();
      this.venomFx.clear();
      this.necroFx.clear();
      this.emberFx.clear();
    }
    fx.anchors.beginFrame(step);
    fx.bodies.tick(step);
    fx.bolts.begin();
    this.voidFx.begin();
    this.reflectionFx.begin();
    this.stormFx.begin();
    this.tideFx.begin();
    this.duelFx.begin();
    this.frostFx.begin();
    this.venomFx.begin();
    this.necroFx.begin();
    this.emberFx.begin();
    this.voidFx.reset();
    this.reflectionFx.reset();
    this.stormFx.reset();
    this.tideFx.reset();
    this.duelFx.reset();
    this.frostFx.reset();
    this.venomFx.reset();
    this.necroFx.reset();
    this.emberFx.reset();
    this.furyShell.visible = this.furyRing.visible = false;
    if (view) {
      const id = view.instanceId;
      for (const e of view.effects) {
        switch (e.kind) {
          case 'reflection':
            this.reflectionFx.reflection(e, id);
            break;
          case 'shard':
            this.voidFx.shard(e, id);
            break;
          case 'chainCast':
            this.stormFx.chainCast(e, id);
            break;
          case 'chainBolt':
            this.stormFx.chainBolt(e, id);
            break;
          case 'tether':
            this.stormFx.tether(e, id);
            break;
          case 'undertow':
            this.tideFx.undertow(e, id, step);
            break;
          case 'corruption':
            this.tideFx.corruptionMark(e, id);
            break;
          case 'rupture':
            this.tideFx.rupture(e, id);
            break;
          case 'pool':
            this.tideFx.pool(e, id);
            break;
          case 'tentacle':
            this.tideFx.tentacle(e, id);
            break;
          case 'tentacleLash':
            this.tideFx.tentacleLash(e, id);
            break;
          case 'skyStrike':
            this.stormFx.skyStrike(e, id);
            break;
          case 'pillars':
            this.duelFx.pillars(e, id);
            break;
          case 'charge':
            this.duelFx.charge(e, id);
            break;
          case 'fissure':
            this.emberFx.fissure(e, id);
            break;
          case 'emberRain':
            this.emberFx.emberRain(e, id);
            break;
          case 'duel':
            this.duelFx.duel(e, id);
            break;
          case 'duelRepel':
            this.duelFx.repel(e, id);
            break;
          case 'heart':
            this.frostFx.heart(e, id);
            break;
          case 'heartPass':
            this.frostFx.heartPass(e, id);
            break;
          case 'blink':
            this.frostFx.blink(e, id);
            break;
          case 'frostStrike':
            this.frostFx.strike(e, id);
            break;
          case 'echo':
            this.frostFx.echo(e, id);
            break;
          case 'ambush':
            this.venomFx.ambush(e, id);
            break;
          case 'threads':
            this.venomFx.threads(e, id);
            break;
          case 'pounce':
            this.venomFx.pounce(e, id);
            break;
          case 'skeleton':
            this.necroFx.skeleton(e, id);
            break;
          case 'divide':
            this.necroFx.divide(e, id);
            break;
          case 'boneAct':
            this.necroFx.boneAct(e, id);
            break;
          case 'heat':
            this.emberFx.heat(e, id);
            break;
          case 'discharge':
            this.emberFx.discharge(e, id);
            break;
        }
      }
      if (view.boss === 'brute') this.duelFx.accent(view.bossId);
      this.fury(view);
    }
    this.voidFx.end(step);
    this.reflectionFx.end(step);
    this.stormFx.end(step);
    this.tideFx.end(step);
    this.duelFx.end(step);
    this.frostFx.end(step);
    this.venomFx.end(step);
    this.necroFx.end(step);
    this.emberFx.end(step);
    fx.bolts.end();
    for (const b of this.bursts) b.update(step);
    for (const o of this.oneShots) o.update(step);
    fx.anchors.endFrame();
  }

  /** S rank: Rift Fury stacks swell a red aura round the boss. */
  private fury(view: RiftBossKitView): void {
    const k = riftKitFuryStrength(view.furyStacks);
    if (k <= 0) return;
    const boss = this.fx.anchors.get(view.bossId);
    if (!boss?.live) return;
    const pulse = 0.8 + 0.2 * Math.sin(this.fx.time * (2 + 4 * k));
    this.furyShell.visible = this.furyRing.visible = true;
    const r = boss.height * 0.55;
    this.furyShell.position.set(boss.x, boss.y + boss.height * 0.5, boss.z);
    this.furyShell.scale.set(r, boss.height * 0.62, r);
    this.furyShell.material.opacity = 0.22 * k * pulse;
    this.furyRing.position.set(boss.x, boss.y + 0.12, boss.z);
    const rr = r * (1.4 + 0.2 * k);
    this.furyRing.scale.set(rr, 1, rr);
    this.furyRing.material.opacity = 0.6 * k * pulse;
  }

  /** Idempotent. Every step runs even if an earlier one throws; the
   *  failures are rethrown together (MageGroundFx's disposal contract). */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.view = null;
    const errors: unknown[] = [];
    const step = (fn: () => void): void => {
      try {
        fn();
      } catch (error) {
        errors.push(error);
      }
    };
    step(() => this.root.removeFromParent());
    step(() =>
      this.root.traverse((o) => {
        if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
      }),
    );
    step(() => this.tideFx.dispose());
    step(() => this.res.dispose());
    // Drop the measured body references (they may outlive their entities).
    step(() => this.fx.bodies.clear());
    if (errors.length > 0) throw new AggregateError(errors, 'RiftBossKitFx disposal failed');
  }
}
