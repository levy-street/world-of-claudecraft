// Mavrok, the Forgeheart (ranked-rift ember kit boss): every player's forge
// heat (invisible near zero, a low crown of forge flame licking up the body
// that grows as it heats, a roaring white-hot inner crown and a burning ground
// ring at max, the "discharge now" read) and the discharge itself (a molten
// lance from the player into him scaled by the heat they dumped, a blast where
// it lands). Forge Eruption's fissures are rift_kit_fissure_fx.ts, driven from
// here.
//
// The heat aura, the max-heat burn ring and the discharge lance are REQUIRED
// layers on every preset; rising embers are garnish.

import type * as THREE from 'three';
import { IGNIVAR_JUDGMENT_SHELTER_RADIUS } from '../sim/ignivar_forge_judgment';
import type {
  RiftKitDischargeView,
  RiftKitEmberRainView,
  RiftKitFissureView,
  RiftKitHeatView,
} from '../sim/rift/rift_boss_kit/types';
import { buildIgnivarForgeShelterVisual } from './ignivar_forge_judgment';
import {
  type RiftKitPalette,
  riftKitEffectKey,
  riftKitJitterBucket,
  riftKitPalette,
  riftKitProgress,
} from './rift_boss_kit_fx_core';
import { RiftKitFissureFx } from './rift_kit_fissure_fx';
import { type KitFx, kitCount, PhaseEdges } from './rift_kit_fx_kit';
import { GlowSlots } from './rift_kit_fx_slots';
import { type RiftKitHeatPlan, riftKitHeatPlanInto } from './rift_kit_phase2_fx_core';

const P: RiftKitPalette = riftKitPalette('ember');
const HEAT_SLOTS = 10;

export class RiftKitEmberFx {
  private readonly edges = new PhaseEdges();
  private readonly columns: GlowSlots;
  private readonly cores: GlowSlots;
  private readonly burnRings: GlowSlots;
  /** Forge Eruption (rift_kit_fissure_fx.ts). */
  private readonly fissures: RiftKitFissureFx;
  /** Cinder Hail's safe circle: the raid fire boss's own Forge Judgment
   *  shelter, scaled to the rift's radius (REQUIRED: it is where to stand). */
  private readonly shelter: THREE.Group;
  private shelterKey = -1;
  private shelterY = 0;
  private readonly plan: RiftKitHeatPlan = {
    frac: 0,
    burning: false,
    aura: 0,
    height: 0,
    embersPerSec: 0,
  };
  /** Ember debt per player slot so emission follows embersPerSec smoothly. */
  private readonly debt = new Float32Array(HEAT_SLOTS);
  private dt = 0;
  /** Which roster slots were burning last frame (one-shot ignite burst). */
  private burningMask = 0;

  constructor(
    root: THREE.Group,
    private readonly fx: KitFx,
  ) {
    const { res, geo } = fx;
    this.columns = new GlowSlots(
      root,
      res,
      geo.flameCrown,
      P.primary,
      HEAT_SLOTS,
      'rift-kit-heat-aura',
      19,
      'gradient',
    );
    this.cores = new GlowSlots(
      root,
      res,
      geo.flameCrown,
      P.accent,
      HEAT_SLOTS,
      'rift-kit-heat-core',
      20,
      'gradient',
    );
    this.burnRings = new GlowSlots(
      root,
      res,
      geo.ring,
      P.primary,
      HEAT_SLOTS,
      'rift-kit-heat-burn',
      13,
    );
    this.fissures = new RiftKitFissureFx(root, fx);
    // Built and present (hidden) when the kit's gate compiles the root, its
    // geometries and materials owned by the kit's resources.
    this.shelter = buildIgnivarForgeShelterVisual(0);
    this.shelter.name = 'rift-kit-cinder-shelter';
    this.shelter.visible = false;
    this.shelter.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) res.geo(m.geometry);
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) for (const x of mat) res.mat(x);
      else if (mat) res.mat(mat);
      o.frustumCulled = false;
    });
    root.add(this.shelter);
  }

  begin(): void {
    this.edges.begin();
    this.fissures.begin();
  }

  reset(): void {
    this.columns.reset();
    this.cores.reset();
    this.burnRings.reset();
    this.fissures.reset();
    this.shelter.visible = false;
  }

  end(dt: number): void {
    this.edges.end();
    this.dt = dt;
    this.fissures.end(dt);
  }

  clear(): void {
    this.edges.clear();
    this.debt.fill(0);
    this.burningMask = 0;
    this.fissures.clear();
    this.shelterKey = -1;
  }

  /** Cinder Hail: the shelter stands through the fall (breathing faster as the
   *  bar runs out); the blast is a fire wave rolling out from him with the
   *  shelter holding a last beat. The meteors are MageGroundFx's. */
  emberRain(e: RiftKitEmberRainView, instanceId: number): void {
    const fx = this.fx;
    const key = riftKitEffectKey(instanceId, e.id);
    const entered = this.edges.enter(key, e.phase);
    if (key !== this.shelterKey) {
      this.shelterKey = key;
      this.shelterY = fx.groundY(e.shelterX, e.shelterZ);
    }
    const s = e.shelterRadius / IGNIVAR_JUDGMENT_SHELTER_RADIUS;
    const urgency = e.phase === 'falling' ? riftKitProgress(e.remaining, e.total) : 1;
    const breathe = fx.calm ? 1 : 1 + 0.025 * Math.sin(fx.time * (4 + 8 * urgency));
    this.shelter.visible = e.phase === 'falling' || e.remaining > e.total * 0.4;
    this.shelter.position.set(e.shelterX, this.shelterY, e.shelterZ);
    this.shelter.scale.set(s * breathe, 1, s * breathe);
    if (entered && e.phase === 'falling') {
      fx.rings.spawn(
        e.shelterX,
        this.shelterY + 0.15,
        e.shelterZ,
        e.shelterRadius * 2.2,
        e.shelterRadius,
        0.5,
        P.accent,
        0.9,
      );
    }
    if (entered && e.phase === 'blast') {
      const boss = fx.anchors.get(e.bossId);
      const bx = boss ? boss.x : e.shelterX;
      const bz = boss ? boss.z : e.shelterZ;
      const by = fx.groundY(bx, bz);
      fx.rings.spawn(bx, by + 0.2, bz, 1, 22, 0.8, P.primary, 1);
      fx.rings.spawn(bx, by + 0.3, bz, 0.5, 16, 0.6, P.accent, 0.9);
      fx.flashes.spawn(bx, by + 1.5, bz, 1, 8, 0.45, P.accent, 0.7);
      fx.sparks.emit(bx, by + 0.6, bz, kitCount(fx, 30), 6, 9, P.primary, 0.9, 0.12, 6, 3);
      fx.shake(0.35);
    }
  }

  fissure(e: RiftKitFissureView, instanceId: number): void {
    this.fissures.fissure(e, instanceId);
  }

  heat(e: RiftKitHeatView, _instanceId: number): void {
    const fx = this.fx;
    let mask = 0;
    for (let i = 0; i < e.entries.length && i < HEAT_SLOTS; i++) {
      const entry = e.entries[i];
      const a = fx.anchors.get(entry.id);
      if (!a) continue;
      const plan = riftKitHeatPlanInto(this.plan, entry.heat, e.max, fx.time + i * 0.37, fx.calm);
      if (plan.aura <= 0) {
        this.debt[i] = 0;
        continue;
      }
      const col = this.columns.take();
      if (col) {
        // A crown of forge flame licking up the body (taller as it heats).
        col.position.set(a.x, a.y + 0.02, a.z);
        const w = 0.5 + 0.25 * plan.frac;
        const lick = fx.calm ? 1 : 0.88 + 0.12 * Math.sin(fx.time * 8.3 + i * 1.7);
        col.scale.set(w, a.height * plan.height * lick, w);
        col.rotation.y = fx.calm ? i : fx.time * 1.2 + i;
        col.material.color.setHex(plan.burning ? P.accent : P.primary);
        col.material.opacity = Math.min(1, plan.aura * 1.6);
      }
      if (plan.frac > 0.5) {
        const core = this.cores.take();
        if (core) {
          core.position.set(a.x, a.y + 0.02, a.z);
          core.scale.set(0.32, a.height * plan.height * 0.8, 0.32);
          core.rotation.y = fx.calm ? -i : -fx.time * 2.1 - i;
          core.material.color.setHex(plan.burning ? P.core : P.accent);
          core.material.opacity = Math.min(1, plan.aura * 1.5);
        }
      }
      if (plan.burning) {
        mask |= 1 << i;
        const ring = this.burnRings.take();
        if (ring) {
          ring.position.set(a.x, a.y + 0.12, a.z);
          const r = 1.1 + (fx.calm ? 0 : 0.12 * Math.sin(fx.time * 9 + i));
          ring.scale.set(r, 1, r);
          ring.material.opacity = 0.9;
        }
        if ((this.burningMask & (1 << i)) === 0) {
          fx.flashes.spawn(a.x, a.y + a.height * 0.5, a.z, 0.3, 1.8, 0.4, P.core, 0.9);
          fx.sparks.emit(a.x, a.y + 0.4, a.z, kitCount(fx, 14), 4, 5, P.accent, 0.7, 0.12, -2, 0.5);
        }
      }
      if (!fx.low && plan.embersPerSec > 0) {
        this.debt[i] += plan.embersPerSec * this.dt * fx.particleScale;
        const n = Math.floor(this.debt[i]);
        if (n > 0) {
          this.debt[i] -= n;
          fx.sparks.emit(
            a.x,
            a.y + a.height * 0.3,
            a.z,
            Math.min(4, n),
            0.8,
            3.2,
            P.accent,
            0.9,
            0.08,
            -2.5,
            0.45,
          );
        }
      }
    }
    this.burningMask = mask;
  }

  discharge(e: RiftKitDischargeView, instanceId: number): void {
    const fx = this.fx;
    const entered = this.edges.enter(riftKitEffectKey(instanceId, e.id), 'discharge');
    const s = fx.anchors.get(e.sourceId);
    const t = fx.anchors.get(e.targetId);
    if (!s || !t) return;
    const p = riftKitProgress(e.remaining, e.total);
    const fade = 1 - p;
    const power = Math.max(0.2, Math.min(1, e.power));
    const sy = s.y + s.height * 0.6;
    const ty = t.y + t.height * 0.5;
    const bucket = riftKitJitterBucket(fx.time, fx.calm ? 2 : 14);
    const w = 0.08 + 0.16 * power;
    fx.bolts.bolt(s.x, sy, s.z, t.x, ty, t.z, e.id * 3, bucket, P.core, w * 0.5, fade, 0.04, false);
    fx.bolts.bolt(
      s.x,
      sy,
      s.z,
      t.x,
      ty,
      t.z,
      e.id * 3 + 1,
      bucket,
      P.primary,
      w,
      fade * 0.9,
      0.12,
      !fx.low,
    );
    if (entered) {
      fx.flashes.spawn(s.x, sy, s.z, 0.3, 1.5, 0.35, P.core, 0.9);
      fx.flashes.spawn(t.x, ty, t.z, 0.4, 1.6 + 2.4 * power, 0.45, P.core, 1);
      fx.rings.spawn(t.x, t.y + 0.12, t.z, 0.4, 2 + 4 * power, 0.55, P.primary, 1);
      fx.sparks.emit(
        t.x,
        ty,
        t.z,
        kitCount(fx, Math.round(10 + 24 * power)),
        6 + 6 * power,
        4,
        P.accent,
        0.8,
        0.14,
        6,
        0.6,
      );
      fx.shake(0.1 + 0.25 * power);
    }
  }
}
