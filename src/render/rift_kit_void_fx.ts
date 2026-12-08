// Tholaris, the Voidseer (ranked-rift arcane kit boss): the Mirror of the
// Void split, the real boss's subtle tell, the copies' shatter nova or glass
// break, the Void Mirror reflect shield and its returned bolts, and the void
// shard impacts. The falling shard itself is the reused Ignivar raid meteor
// (MageGroundFx's void flavour, fed by riftKitShardWarningsInto, dropped from
// RIFT_VOID_SHARD_DROP_HEIGHT so the whole fall reads in frame); this module
// rides it with a big bright crystal, a trail and a sky beam down to the
// impact point while it falls (the actionable 'shard-fall' read), then the
// void shockwave, crystal spikes and flash at the landing.
//
// Fairness: the copies get NO illusion look (that would give the mechanic
// away); the split burst is identical on all four bodies. The only tell is on
// the real one and stays faint by design (RIFT_KIT_MIRROR_TELL_MAX). The
// reflect dome is the actionable "stop casting" read and draws on every preset.

import * as THREE from 'three';
import type {
  RiftKitMirrorView,
  RiftKitReflectHitView,
  RiftKitReflectView,
  RiftKitShardView,
} from '../sim/rift/rift_boss_kit/types';
import { floorVfxRenderOrder } from './floor_vfx_layer';
import {
  RIFT_VOID_SHARD_DROP_HEIGHT,
  type RiftKitDomePlan,
  type RiftKitMirrorTell,
  type RiftKitPalette,
  type RiftVoidShardFall,
  riftKitDomePlanInto,
  riftKitEffectKey,
  riftKitMirrorTellInto,
  riftKitPalette,
  riftKitProgress,
  riftVoidShardFallInto,
} from './rift_boss_kit_fx_core';
import { type KitAnchor, type KitFx, kitCount, PhaseEdges } from './rift_kit_fx_kit';
import { GlowSlots } from './rift_kit_fx_slots';

const P: RiftKitPalette = riftKitPalette('arcane');
const STREAM_MOTES = 9;
const STREAM_MOTES_LOW = 4;
const SIGIL_SLOTS = 4;
const DOME_SPARKLES = 14;
/** Void shards falling at once (Tholaris drops a few per volley). */
const SHARD_SLOTS = 6;

export class RiftKitVoidFx {
  private readonly edges = new PhaseEdges();
  // The real boss's tell.
  private readonly glint: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly glintHalo: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly stream: THREE.InstancedMesh;
  private readonly streamMat: THREE.MeshBasicMaterial;
  // The identical foot sigils under all four bodies while the mirror stands.
  private readonly sigils: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  // The reflect shield.
  private readonly dome = new THREE.Group();
  private readonly domeFrame: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private readonly domeOuter: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly domeInner: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly domeRing: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly domeRune: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly sparkles: THREE.InstancedMesh;
  /** The dome's three posed shells (built once; never a per-frame literal). */
  private readonly domeShells: readonly THREE.Object3D[];
  private readonly tell: RiftKitMirrorTell = { glint: 0, glintSize: 0, stream: 0 };
  private readonly dome_: RiftKitDomePlan = { scale: 0, edges: 0, fill: 0, ring: 0, spin: 0 };
  private readonly dummy = new THREE.Object3D();
  private domeSpin = 0;
  private mirrorActiveAt = 0;
  private gatherCentreX = 0;
  private gatherCentreZ = 0;
  private gatherCentreY = 0;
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
    this.glint = new THREE.Mesh(geo.sphere, res.glow(P.core, 0));
    this.glint.name = 'rift-kit-mirror-tell-glint';
    this.glintHalo = new THREE.Mesh(geo.sphere, res.glow(P.primary, 0));
    this.glintHalo.name = 'rift-kit-mirror-tell-halo';
    this.streamMat = res.glow(P.accent, 0);
    this.stream = new THREE.InstancedMesh(geo.shard, this.streamMat, STREAM_MOTES);
    this.stream.name = 'rift-kit-mirror-tell-stream';
    for (const m of [this.glint, this.glintHalo, this.stream]) {
      m.visible = false;
      m.frustumCulled = false;
      m.renderOrder = floorVfxRenderOrder('encounter', 22);
      root.add(m);
    }
    this.stream.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < SIGIL_SLOTS; i++) {
      const sigil = new THREE.Mesh(geo.thinRing, res.glow(P.primary, 0));
      sigil.name = `rift-kit-mirror-sigil-${i}`;
      sigil.visible = false;
      sigil.renderOrder = floorVfxRenderOrder('encounter', 12);
      this.sigils.push(sigil);
      root.add(sigil);
    }

    this.dome.name = 'rift-kit-reflect-dome';
    const domeGeo = res.geo(new THREE.IcosahedronGeometry(1, 1));
    const frameGeo = res.geo(new THREE.EdgesGeometry(domeGeo, 1));
    this.domeFrame = new THREE.LineSegments(frameGeo, res.lines(P.core, 0));
    this.domeFrame.name = 'rift-kit-reflect-frame';
    this.domeOuter = new THREE.Mesh(domeGeo, res.glow(P.primary, 0, THREE.FrontSide));
    this.domeOuter.name = 'rift-kit-reflect-glass';
    this.domeInner = new THREE.Mesh(domeGeo, res.glow(P.deep, 0, THREE.BackSide));
    this.domeInner.name = 'rift-kit-reflect-glass-inner';
    this.sparkles = new THREE.InstancedMesh(geo.shard, res.glow(P.core, 0.9), DOME_SPARKLES);
    this.sparkles.name = 'rift-kit-reflect-sparkles';
    this.sparkles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (const m of [this.domeFrame, this.domeOuter, this.domeInner, this.sparkles]) {
      m.frustumCulled = false;
      m.renderOrder = floorVfxRenderOrder('encounter', 21);
      this.dome.add(m);
    }
    this.domeShells = [this.domeFrame, this.domeOuter, this.domeInner];
    this.domeRing = new THREE.Mesh(geo.ring, res.glow(P.primary, 0));
    this.domeRing.name = 'rift-kit-reflect-ring';
    this.domeRing.renderOrder = floorVfxRenderOrder('encounter', 13);
    this.domeRune = new THREE.Mesh(geo.thinRing, res.glow(P.accent, 0));
    this.domeRune.name = 'rift-kit-reflect-rune';
    this.domeRune.renderOrder = floorVfxRenderOrder('encounter', 12);
    this.dome.add(this.domeRing, this.domeRune);
    this.dome.visible = false;
    root.add(this.dome);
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
    this.glint.visible = this.glintHalo.visible = this.stream.visible = false;
    for (const s of this.sigils) s.visible = false;
    this.dome.visible = false;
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

  // ------------------------------------------------------------ mirror

  mirror(e: RiftKitMirrorView, instanceId: number, dt: number): void {
    const fx = this.fx;
    const key = riftKitEffectKey(instanceId, e.id);
    const entered = this.edges.enter(key, e.phase);
    const real = fx.anchors.get(e.realId);
    if (e.phase === 'gather') {
      if (entered && real) {
        this.gatherCentreX = real.x;
        this.gatherCentreY = real.y;
        this.gatherCentreZ = real.z;
        // The split: an implosion at the centre, then every body flashes the same.
        fx.flashes.spawn(real.x, real.y + 1.4, real.z, 0.4, 3.2, 0.55, P.core, 0.9);
        fx.rings.spawn(real.x, real.y + 0.12, real.z, 0.6, 9.5, 0.9, P.primary, 0.95);
        fx.rings.spawn(real.x, real.y + 0.1, real.z, 9, 0.8, 0.7, P.accent, 0.6);
        fx.sparks.emit(
          real.x,
          real.y + 1.2,
          real.z,
          kitCount(fx, 34),
          7,
          3,
          P.accent,
          0.9,
          0.16,
          2,
        );
        fx.shake(0.18);
      }
      const p = riftKitProgress(e.remaining, e.total);
      this.splitStreak(e.realId, p, e.id, 0);
      for (let i = 0; i < e.copyIds.length; i++) this.splitStreak(e.copyIds[i], p, e.id, i + 1);
      if (entered) {
        this.bodyArrival(real);
        for (const id of e.copyIds) this.bodyArrival(fx.anchors.get(id));
      }
      this.footSigils(e, p);
      return;
    }
    if (e.phase === 'active') {
      if (entered) this.mirrorActiveAt = fx.time;
      this.footSigils(e, 1);
      if (real?.live) this.drawTell(real, fx.time - this.mirrorActiveAt, dt);
      return;
    }
    if (!entered) return;
    if (e.phase === 'shatter') {
      // Not found in time: every copy bursts in a void nova on the whole room.
      for (const id of e.copyIds) {
        const a = fx.anchors.get(id);
        if (!a) continue;
        const cy = a.y + a.height * 0.55;
        fx.flashes.spawn(a.x, cy, a.z, 0.6, 4.8, 0.65, P.core, 1);
        fx.flashes.spawn(a.x, cy, a.z, 1.2, 7.5, 0.8, P.primary, 0.45);
        fx.rings.spawn(a.x, a.y + 0.14, a.z, 0.6, 16, 0.95, P.primary, 1);
        fx.rings.spawn(a.x, a.y + 0.11, a.z, 0.4, 9, 0.75, P.accent, 0.8);
        fx.columns.spawn(a.x, a.y, a.z, 0.6, 2.2, 0.7, P.primary, 0.8, 11);
        fx.shards.emit(a.x, cy, a.z, kitCount(fx, 22), 11, 6, P.accent, 1.1, 0.42, 9);
        fx.sparks.emit(a.x, cy, a.z, kitCount(fx, 30), 13, 4, P.core, 0.8, 0.15, 3);
      }
      fx.shake(0.55);
      return;
    }
    // 'broken': the illusions crack like glass and fade harmlessly.
    for (const id of e.copyIds) {
      const a = fx.anchors.get(id);
      if (!a) continue;
      const cy = a.y + a.height * 0.5;
      fx.flashes.spawn(a.x, cy, a.z, 1.4, 0.3, 0.45, P.core, 0.75);
      fx.rings.spawn(a.x, a.y + 0.1, a.z, 0.3, 3, 0.6, P.core, 0.55);
      fx.shards.emit(a.x, cy, a.z, kitCount(fx, 26), 3.5, 3.5, P.core, 1.4, 0.24, 13, 0.7);
      fx.sparks.emit(a.x, cy, a.z, kitCount(fx, 14), 2, 1.5, P.accent, 1, 0.1, -0.5, 0.6);
    }
    fx.shake(0.12);
  }

  /** A void streak from the split centre to one standing point (identical
   *  for the real boss and every copy). */
  private splitStreak(id: number, p: number, seed: number, index: number): void {
    const a = this.fx.anchors.get(id);
    if (!a) return;
    const alpha = Math.max(0, 1 - p * 1.15);
    const cy = this.gatherCentreY + 1.3;
    this.fx.bolts.bolt(
      this.gatherCentreX,
      cy,
      this.gatherCentreZ,
      a.x,
      a.y + a.height * 0.55,
      a.z,
      seed * 13 + index * 5,
      Math.floor(this.fx.time * (this.fx.calm ? 3 : 20)),
      P.primary,
      0.07,
      alpha,
      0.35,
      !this.fx.low,
    );
  }

  private bodyArrival(a: KitAnchor | null): void {
    if (!a) return;
    const fx = this.fx;
    fx.columns.spawn(a.x, a.y, a.z, 0.5, 1.3, 0.9, P.primary, 0.85, 7.5);
    fx.flashes.spawn(a.x, a.y + a.height * 0.55, a.z, 0.3, 1.9, 0.45, P.core, 0.8);
    fx.rings.spawn(a.x, a.y + 0.12, a.z, 0.3, 2.8, 0.7, P.primary, 0.85);
  }

  /** The same rotating rune under all four bodies: it marks the mechanic as
   *  live without telling the copies apart. */
  private footSigils(e: RiftKitMirrorView, p: number): void {
    const ids = e.copyIds;
    const count = Math.min(SIGIL_SLOTS, ids.length + 1);
    const breath = 0.3 + 0.08 * Math.sin(this.fx.time * 2.4);
    for (let i = 0; i < count; i++) {
      const a = this.fx.anchors.get(i === 0 ? e.realId : ids[i - 1]);
      const sigil = this.sigils[i];
      if (!a) continue;
      sigil.visible = true;
      sigil.position.set(a.x, a.y + 0.1, a.z);
      const r = 1.25 + 0.15 * Math.sin(this.fx.time * 1.7);
      sigil.scale.set(r, 1, r);
      sigil.rotation.y = this.fx.time * 0.6;
      sigil.material.opacity = breath * Math.min(1, p * 1.5);
    }
  }

  private drawTell(real: KitAnchor, elapsed: number, dt: number): void {
    const t = riftKitMirrorTellInto(this.tell, elapsed);
    const fx = this.fx;
    const browY = real.y + real.height * 0.9;
    // The glint sits a touch off the crown and drifts on a slow loop, so it
    // reads as a living spark, not a marker.
    const drift = fx.calm ? 0 : elapsed * 0.8;
    const gx = real.x + Math.cos(drift) * 0.18;
    const gz = real.z + Math.sin(drift) * 0.18;
    this.glint.visible = this.glintHalo.visible = true;
    this.glint.position.set(gx, browY, gz);
    this.glint.scale.setScalar(t.glintSize * 0.45);
    this.glint.material.opacity = t.glint;
    this.glintHalo.position.copy(this.glint.position);
    this.glintHalo.scale.setScalar(t.glintSize * 1.5);
    this.glintHalo.material.opacity = t.glint * 0.35;
    // The thin sparkle stream: motes peeling off the shoulders and rising. It
    // is part of the tell, so it draws on every preset; low only thins it.
    const motes = fx.low ? STREAM_MOTES_LOW : STREAM_MOTES;
    this.stream.visible = true;
    this.stream.count = motes;
    this.streamMat.opacity = t.stream;
    for (let i = 0; i < motes; i++) {
      const phase = (elapsed * 0.35 + i / motes) % 1;
      const angle = i * 2.39996 + elapsed * (fx.calm ? 0.2 : 1.1);
      const r = 0.35 + 0.25 * phase;
      this.dummy.position.set(
        real.x + Math.cos(angle) * r,
        real.y + real.height * (0.45 + 0.75 * phase),
        real.z + Math.sin(angle) * r,
      );
      this.dummy.rotation.set(0, angle, 0);
      this.dummy.scale.setScalar(0.05 * (1 - phase) + 0.015);
      this.dummy.updateMatrix();
      this.stream.setMatrixAt(i, this.dummy.matrix);
    }
    this.stream.instanceMatrix.needsUpdate = true;
    void dt;
  }

  // ------------------------------------------------------------ reflect

  reflect(e: RiftKitReflectView, instanceId: number, dt: number): void {
    const fx = this.fx;
    const key = riftKitEffectKey(instanceId, e.id);
    const entered = this.edges.enter(key, e.phase);
    const boss = fx.anchors.get(e.bossId);
    if (!boss) return;
    const plan = riftKitDomePlanInto(this.dome_, e.phase, e.remaining, e.total, fx.time);
    const radius = Math.max(2.4, boss.height * 0.78);
    const cy = boss.y + radius * 0.3;
    if (entered && e.phase === 'active') {
      fx.flashes.spawn(boss.x, cy, boss.z, radius * 0.6, radius * 1.25, 0.4, P.core, 0.7);
      fx.rings.spawn(boss.x, boss.y + 0.12, boss.z, radius, radius * 2.2, 0.6, P.primary, 0.9);
      fx.sparks.emit(boss.x, cy, boss.z, kitCount(fx, 24), 6, 2, P.core, 0.7, 0.12, 0, radius);
    }
    this.domeSpin += dt * (fx.calm ? plan.spin * 0.25 : plan.spin);
    this.dome.visible = true;
    const r = radius * plan.scale;
    for (const m of this.domeShells) {
      m.position.set(boss.x, cy, boss.z);
      m.scale.set(r, r * 0.92, r);
      m.rotation.set(0, this.domeSpin, 0);
    }
    this.domeInner.rotation.y = -this.domeSpin * 0.6;
    // The inner glass layer is garnish (overdraw on the low preset); the
    // frame, outer glass and rings are the read and always draw.
    this.domeInner.visible = !fx.low;
    this.domeFrame.material.opacity = plan.edges;
    this.domeOuter.material.opacity = plan.fill;
    // Kept under the outer glass so the caster stays readable inside the dome.
    this.domeInner.material.opacity = plan.fill * 0.8;
    this.domeRing.position.set(boss.x, boss.y + 0.12, boss.z);
    this.domeRing.scale.set(r * 1.05, 1, r * 1.05);
    this.domeRing.material.opacity = plan.ring;
    this.domeRune.position.set(boss.x, boss.y + 0.1, boss.z);
    const rr = r * (1.2 + 0.06 * Math.sin(fx.time * 3));
    this.domeRune.scale.set(rr, 1, rr);
    this.domeRune.rotation.y = -this.domeSpin;
    this.domeRune.material.opacity = plan.ring * 0.55;
    this.sparkles.visible = !fx.low;
    if (!fx.low) {
      for (let i = 0; i < DOME_SPARKLES; i++) {
        // Glints sliding over the mirror's facets.
        const a = i * 2.39996 + this.domeSpin * (1 + (i % 3) * 0.3);
        const lat = ((i * 0.618034) % 1) * 1.1 - 0.2;
        const ring = Math.cos(lat);
        this.dummy.position.set(
          boss.x + Math.cos(a) * ring * r,
          cy + Math.sin(lat) * r * 0.92,
          boss.z + Math.sin(a) * ring * r,
        );
        this.dummy.rotation.set(0, a, 0);
        const tw = 0.5 + 0.5 * Math.sin(fx.time * 6 + i * 1.7);
        this.dummy.scale.setScalar(0.09 * tw * plan.scale);
        this.dummy.updateMatrix();
        this.sparkles.setMatrixAt(i, this.dummy.matrix);
      }
      this.sparkles.instanceMatrix.needsUpdate = true;
    }
  }

  reflectHit(e: RiftKitReflectHitView, instanceId: number): void {
    const fx = this.fx;
    const key = riftKitEffectKey(instanceId, e.id);
    const entered = this.edges.enter(key, 'hit');
    const boss = fx.anchors.get(e.bossId);
    const caster = fx.anchors.get(e.casterId);
    if (!boss || !caster) return;
    const p = riftKitProgress(e.remaining, e.total);
    const radius = Math.max(2.4, boss.height * 0.78);
    // Leave the shield at the point facing the caster.
    const dx = caster.x - boss.x;
    const dz = caster.z - boss.z;
    const len = Math.hypot(dx, dz) || 1;
    const sx = boss.x + (dx / len) * radius;
    const sz = boss.z + (dz / len) * radius;
    const sy = boss.y + radius * 0.45;
    const cy = caster.y + caster.height * 0.55;
    const alpha = p < 0.15 ? p / 0.15 : 1 - (p - 0.15) / 0.85;
    const bucket = Math.floor(fx.time * (fx.calm ? 4 : 30));
    fx.bolts.bolt(
      sx,
      sy,
      sz,
      caster.x,
      cy,
      caster.z,
      e.id * 7,
      bucket,
      P.primary,
      0.08,
      alpha,
      0.45,
      !fx.low,
    );
    fx.bolts.bolt(
      sx,
      sy,
      sz,
      caster.x,
      cy,
      caster.z,
      e.id * 7 + 3,
      bucket,
      P.core,
      0.035,
      alpha,
      0.25,
      false,
    );
    if (!entered) return;
    fx.flashes.spawn(sx, sy, sz, 0.3, 1.4, 0.3, P.core, 0.9);
    fx.flashes.spawn(caster.x, cy, caster.z, 0.3, 1.6, 0.45, P.primary, 0.95);
    fx.rings.spawn(caster.x, caster.y + 0.1, caster.z, 0.3, 2.4, 0.5, P.primary, 0.9);
    fx.sparks.emit(caster.x, cy, caster.z, kitCount(fx, 18), 6, 3, P.accent, 0.6, 0.12, 4);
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
