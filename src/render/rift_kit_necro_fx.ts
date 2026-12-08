// Ossenth, the Bonewright (ranked-rift necro kit boss): the Skeletal Curse
// and Grave Divide skeletons (the body itself rides the polymorph slot as the
// shipped skeleton rig, form_visual_selection_core.ts; here a soul-fire aura
// and ground sigil round it, a green rise burst on entry and a crumble of
// bone dust when it ends), the Grave Divide split (a coloured side marker over
// every player: bone white for the skeleton half, soul green for the living
// half, plus a soul glow on each shade only the bones can hurt, and a swap
// flash on every player when the halves trade), and each skeleton button's
// landing (Claw slash, Bone Wall shell, Burst nova).
//
// The aura, side markers, shade glows and the action flashes are REQUIRED
// layers on every preset; drifting soul embers are garnish.

import type * as THREE from 'three';
import type {
  RiftKitBoneActView,
  RiftKitDivideView,
  RiftKitSkeletonView,
} from '../sim/rift/rift_boss_kit/types';
import {
  type RiftKitPalette,
  riftKitEffectKey,
  riftKitPalette,
  riftKitProgress,
} from './rift_boss_kit_fx_core';
import { type KitFx, kitCount, PhaseEdges } from './rift_kit_fx_kit';
import { GlowSlots } from './rift_kit_fx_slots';

const P: RiftKitPalette = riftKitPalette('necro');
/** The skeleton half's marker: bone white. */
const BONE = 0xf2ecd8;
const MARKER_SLOTS = 10;
const SKELETON_SLOTS = 6;
const SHADE_SLOTS = 6;

export class RiftKitNecroFx {
  private readonly edges = new PhaseEdges();
  private readonly auras: GlowSlots;
  private readonly sigils: GlowSlots;
  private readonly markerHeads: GlowSlots;
  private readonly markerRings: GlowSlots;
  private readonly shadeGlows: GlowSlots;
  private emberClock = 0;

  constructor(
    root: THREE.Group,
    private readonly fx: KitFx,
  ) {
    const { res, geo } = fx;
    this.auras = new GlowSlots(
      root,
      res,
      geo.column,
      P.primary,
      SKELETON_SLOTS,
      'rift-kit-skeleton-aura',
      19,
    );
    this.sigils = new GlowSlots(
      root,
      res,
      geo.ring,
      P.primary,
      SKELETON_SLOTS,
      'rift-kit-skeleton-sigil',
      12,
    );
    this.markerHeads = new GlowSlots(
      root,
      res,
      geo.shard,
      BONE,
      MARKER_SLOTS,
      'rift-kit-divide-marker',
      22,
    );
    this.markerRings = new GlowSlots(
      root,
      res,
      geo.thinRing,
      BONE,
      MARKER_SLOTS,
      'rift-kit-divide-ring',
      13,
    );
    this.shadeGlows = new GlowSlots(
      root,
      res,
      geo.ring,
      BONE,
      SHADE_SLOTS,
      'rift-kit-divide-shade',
      13,
    );
  }

  begin(): void {
    this.edges.begin();
  }

  reset(): void {
    this.auras.reset();
    this.sigils.reset();
    this.markerHeads.reset();
    this.markerRings.reset();
    this.shadeGlows.reset();
  }

  end(dt: number): void {
    this.edges.end();
    this.emberClock += dt;
    if (this.emberClock > 0.14) this.emberClock = 0;
  }

  clear(): void {
    this.edges.clear();
  }

  skeleton(e: RiftKitSkeletonView, instanceId: number): void {
    const fx = this.fx;
    const entered = this.edges.enter(riftKitEffectKey(instanceId, e.id), e.phase);
    const t = fx.anchors.get(e.targetId);
    if (!t) return;
    const color = e.mode === 'divide' ? BONE : P.primary;
    if (e.phase === 'ended') {
      if (!entered) return;
      // The bones fall away: dust down, a soft flash where the body returns.
      fx.flashes.spawn(t.x, t.y + t.height * 0.5, t.z, 0.4, 2, 0.5, P.core, 0.8);
      fx.shards.emit(
        t.x,
        t.y + t.height * 0.6,
        t.z,
        kitCount(fx, 22),
        3,
        2,
        BONE,
        1,
        0.16,
        14,
        0.4,
      );
      fx.sparks.emit(t.x, t.y + 0.5, t.z, kitCount(fx, 16), 2, 2, P.primary, 0.9, 0.1, -1, 0.5);
      fx.rings.spawn(t.x, t.y + 0.1, t.z, 0.3, 2.2, 0.5, P.primary, 0.8);
      return;
    }
    const pulse = fx.calm ? 1 : 0.8 + 0.2 * Math.sin(fx.time * 3.1 + e.targetId);
    const aura = this.auras.take();
    if (aura) {
      aura.position.set(t.x, t.y, t.z);
      aura.scale.set(0.55, t.height * 1.05, 0.55);
      aura.material.color.setHex(color);
      aura.material.opacity = 0.26 * pulse;
    }
    const sigil = this.sigils.take();
    if (sigil) {
      sigil.position.set(t.x, t.y + 0.11, t.z);
      sigil.scale.set(1.2, 1, 1.2);
      sigil.rotation.y = fx.time * 0.9;
      sigil.material.color.setHex(color);
      sigil.material.opacity = 0.7 * pulse;
    }
    if (entered) {
      fx.columns.spawn(t.x, t.y, t.z, 0.4, 1.1, 0.6, P.primary, 0.9, t.height * 1.6);
      fx.flashes.spawn(t.x, t.y + t.height * 0.5, t.z, 0.4, 2.4, 0.45, P.core, 0.9);
      fx.rings.spawn(t.x, t.y + 0.12, t.z, 0.3, 2.8, 0.55, P.primary, 1);
      fx.shards.emit(t.x, t.y + 0.2, t.z, kitCount(fx, 18), 4, 6, BONE, 0.9, 0.18, 12, 0.5);
    }
    if (!fx.low && this.emberClock === 0) {
      fx.sparks.emit(t.x, t.y + t.height * 0.4, t.z, 2, 0.6, 1.6, P.primary, 1.1, 0.09, -0.8, 0.4);
    }
  }

  divide(e: RiftKitDivideView, instanceId: number): void {
    const fx = this.fx;
    const entered = this.edges.enter(riftKitEffectKey(instanceId, e.id), `${e.phase}:${e.window}`);
    const bob = fx.calm ? 0 : Math.sin(fx.time * 2.4) * 0.12;
    const swapP = e.phase === 'swap' ? riftKitProgress(e.remaining, e.total) : 1;
    const nBones = e.skeletonIds.length;
    for (let i = 0; i < nBones + e.livingIds.length; i++) {
      const id = i < nBones ? e.skeletonIds[i] : e.livingIds[i - nBones];
      const side = i < nBones ? 'bones' : 'living';
      const a = fx.anchors.get(id);
      if (!a || !side) continue;
      const color = side === 'bones' ? BONE : P.primary;
      const head = this.markerHeads.take();
      if (head) {
        head.position.set(a.x, a.y + a.height + 0.75 + bob, a.z);
        head.rotation.set(Math.PI, fx.time * 1.4, 0);
        head.scale.setScalar(0.28);
        head.material.color.setHex(color);
        head.material.opacity = 0.95;
      }
      const ring = this.markerRings.take();
      if (ring) {
        ring.position.set(a.x, a.y + 0.11, a.z);
        ring.scale.set(1.05, 1, 1.05);
        ring.material.color.setHex(color);
        ring.material.opacity = 0.8;
      }
      if (entered && e.phase === 'swap') {
        fx.flashes.spawn(a.x, a.y + a.height * 0.6, a.z, 0.3, 2, 0.45, color, 0.9);
        fx.rings.spawn(a.x, a.y + 0.12, a.z, 0.3, 2.2, 0.5, color, 0.9);
      }
    }
    // The shades: only the skeleton half can hurt them, so they wear bone.
    for (const id of e.shadeIds) {
      const s = fx.anchors.get(id);
      if (!s) continue;
      const glow = this.shadeGlows.take();
      if (!glow) break;
      glow.position.set(s.x, s.y + 0.12, s.z);
      const r = 1.3 + (e.phase === 'swap' ? 0.5 * (1 - swapP) : 0);
      glow.scale.set(r, 1, r);
      glow.material.opacity = 0.75;
      if (!fx.low && this.emberClock === 0) {
        fx.sparks.emit(s.x, s.y + s.height * 0.5, s.z, 1, 0.5, 1, BONE, 0.9, 0.08, -0.5, 0.4);
      }
    }
  }

  boneAct(e: RiftKitBoneActView, instanceId: number): void {
    const fx = this.fx;
    if (!this.edges.enter(riftKitEffectKey(instanceId, e.id), e.action)) return;
    const src = fx.anchors.get(e.sourceId);
    const t = fx.anchors.get(e.targetId);
    if (!t) return;
    const ty = t.y + t.height * 0.55;
    if (e.action === 'claw') {
      if (src)
        fx.bolts.bolt(
          src.x,
          src.y + src.height * 0.6,
          src.z,
          t.x,
          ty,
          t.z,
          e.id,
          0,
          BONE,
          0.05,
          1,
          0.05,
          false,
        );
      fx.flashes.spawn(t.x, ty, t.z, 0.25, 1.4, 0.3, BONE, 1);
      fx.shards.emit(t.x, ty, t.z, kitCount(fx, 10), 5, 2, BONE, 0.5, 0.12, 8, 0.3);
      return;
    }
    if (e.action === 'wall') {
      fx.columns.spawn(t.x, t.y, t.z, 0.9, 1.3, 0.8, BONE, 0.9, t.height * 1.2);
      fx.rings.spawn(t.x, t.y + 0.12, t.z, 0.4, 1.8, 0.6, BONE, 1);
      fx.shards.emit(t.x, t.y + 0.2, t.z, kitCount(fx, 16), 2.5, 6, BONE, 0.8, 0.2, 12, 1);
      return;
    }
    // Burst: a soul nova on the boss.
    fx.flashes.spawn(t.x, ty, t.z, 0.5, t.height * 0.8, 0.5, P.core, 1);
    fx.rings.spawn(t.x, t.y + 0.12, t.z, 0.5, t.height * 1.4, 0.6, P.primary, 1);
    fx.sparks.emit(t.x, ty, t.z, kitCount(fx, 26), 9, 3, P.primary, 0.8, 0.14, 2, 0.6);
    if (src)
      fx.bolts.bolt(
        src.x,
        src.y + src.height * 0.6,
        src.z,
        t.x,
        ty,
        t.z,
        e.id,
        0,
        P.primary,
        0.09,
        1,
        0.12,
        true,
      );
    fx.shake(0.2);
  }
}
