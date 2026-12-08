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
/** The black half of the soul fire: grave smoke (normal-blended puffs). */
const SMOKE = 0x08130b;
const BONE_DUST = 0xb8b09a;
const BONES_PER_BODY = 5;
const MARKER_SLOTS = 10;
const SKELETON_SLOTS = 6;
const SHADE_SLOTS = 6;

export class RiftKitNecroFx {
  private readonly edges = new PhaseEdges();
  /** Two soul-fire crowns per skeleton (outer green, inner near white). */
  private readonly flames: GlowSlots;
  /** A soft soul glow through the ribs. */
  private readonly souls: GlowSlots;
  /** Bone chips orbiting each skeleton. */
  private readonly bones: GlowSlots;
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
    this.flames = new GlowSlots(
      root,
      res,
      geo.flameCrown,
      P.primary,
      SKELETON_SLOTS * 2,
      'rift-kit-skeleton-aura',
      19,
      'gradient',
    );
    this.souls = new GlowSlots(
      root,
      res,
      geo.sphere,
      P.primary,
      SKELETON_SLOTS,
      'rift-kit-skeleton-soul',
      18,
      'soft',
    );
    this.bones = new GlowSlots(
      root,
      res,
      geo.shard,
      BONE,
      SKELETON_SLOTS * BONES_PER_BODY,
      'rift-kit-skeleton-bone',
      21,
      'wash',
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
    this.flames.reset();
    this.souls.reset();
    this.bones.reset();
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
    const mid = t.y + t.height * 0.55;
    if (e.phase === 'ended') {
      if (!entered) return;
      // The bones fall away: chips and dust down, a soft flash where the
      // flesh returns, the soul fire guttering out in a last ring.
      fx.flashes.spawn(t.x, mid, t.z, 0.4, 2.2, 0.5, P.core, 0.8);
      fx.ink.emit(t.x, mid, t.z, kitCount(fx, 22), 3.5, 2.5, BONE, 1.1, 0.16, 14, 0.45);
      fx.shards.emit(t.x, mid, t.z, kitCount(fx, 12), 3, 2, BONE, 0.8, 0.12, 12, 0.4);
      fx.dust.emit(t.x, t.y + 0.4, t.z, kitCount(fx, 12), 1.6, 0.8, BONE_DUST, 1.3, 0.45, 0.4, 0.5);
      fx.sparks.emit(t.x, t.y + 0.5, t.z, kitCount(fx, 16), 2, 2, P.primary, 0.9, 0.08, -1, 0.5);
      fx.rings.spawn(t.x, t.y + 0.1, t.z, 0.3, 2.2, 0.5, P.primary, 0.8);
      return;
    }
    const flick = fx.calm ? 1 : 0.85 + 0.15 * Math.sin(fx.time * 13.7 + e.targetId);
    // Soul fire: two counter-turning crowns of flame tongues licking up the
    // bones (green outside, near white inside), a soft soul glow through the
    // ribs, a turning sigil on the floor, and bone chips orbiting the body.
    for (let c = 0; c < 2; c++) {
      const crown = this.flames.take();
      if (!crown) break;
      const inner = c === 1;
      const r = inner ? 0.42 : 0.62;
      const h =
        t.height *
        (inner ? 0.75 : 1.05) *
        (fx.calm ? 1 : 0.88 + 0.12 * Math.sin(fx.time * (inner ? 9.3 : 7.1) + c));
      crown.position.set(t.x, t.y + 0.02, t.z);
      crown.scale.set(r, h, r);
      crown.rotation.y = fx.calm ? c : fx.time * (inner ? -1.7 : 1.1) + e.targetId;
      crown.material.color.setHex(inner ? P.core : color);
      crown.material.opacity = (inner ? 0.75 : 0.95) * flick;
    }
    const soul = this.souls.take();
    if (soul) {
      soul.position.set(t.x, mid, t.z);
      soul.scale.set(0.5, t.height * 0.42, 0.5);
      soul.material.color.setHex(color);
      soul.material.opacity = 0.55 * flick;
    }
    const sigil = this.sigils.take();
    if (sigil) {
      sigil.position.set(t.x, t.y + 0.11, t.z);
      sigil.scale.set(1.15, 1, 1.15);
      sigil.rotation.y = fx.time * 0.9;
      sigil.material.color.setHex(color);
      sigil.material.opacity = 0.65 * flick;
    }
    for (let i = 0; i < BONES_PER_BODY; i++) {
      const bone = this.bones.take();
      if (!bone) break;
      const a = (fx.calm ? 0 : fx.time * 1.6) + (i / BONES_PER_BODY) * Math.PI * 2 + e.targetId;
      const r = 0.75 + 0.1 * Math.sin(a * 2.3);
      bone.position.set(
        t.x + Math.cos(a) * r,
        t.y + t.height * (0.35 + 0.35 * ((i * 0.37) % 1)) + 0.1 * Math.sin(fx.time * 2 + i),
        t.z + Math.sin(a) * r,
      );
      bone.rotation.set(a * 1.3, a, 0.6);
      bone.scale.set(0.07, 0.16, 0.07);
      bone.material.opacity = 0.95;
    }
    if (entered) {
      // The flesh burns off: a green column, the soul flash, a ring, bone
      // chips bursting out and up, and a dark puff of grave smoke.
      fx.columns.spawn(t.x, t.y, t.z, 0.4, 1.2, 0.6, P.primary, 0.9, t.height * 1.7);
      fx.flashes.spawn(t.x, mid, t.z, 0.4, 2.6, 0.45, P.core, 1);
      fx.rings.spawn(t.x, t.y + 0.12, t.z, 0.3, 3, 0.55, P.primary, 1);
      fx.ink.emit(t.x, t.y + 0.4, t.z, kitCount(fx, 22), 5, 7, BONE, 1, 0.17, 14, 0.5);
      fx.shards.emit(t.x, mid, t.z, kitCount(fx, 14), 4, 5, P.primary, 0.8, 0.12, 6, 0.4);
      fx.dust.emit(t.x, t.y + 0.2, t.z, kitCount(fx, 14), 3, 0.8, SMOKE, 1.2, 0.4, -0.6, 0.7);
    }
    if (this.emberClock === 0) {
      // Black grave smoke curling off the fire, green soul motes rising.
      fx.dust.emit(t.x, t.y + t.height * 1.05, t.z, 1, 0.35, 1, SMOKE, 1.2, 0.2, -1.4, 0.4);
      if (!fx.low) {
        fx.sparks.emit(t.x, t.y + t.height * 0.4, t.z, 3, 0.7, 2, P.primary, 1.1, 0.06, -1.2, 0.45);
      }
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
