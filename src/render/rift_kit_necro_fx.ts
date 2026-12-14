// Ossenth, the Bonewright (ranked-rift necro kit boss): the Skeletal Curse
// and Grave Divide skeletons (the body itself rides the polymorph slot as the
// shipped skeleton rig, form_visual_selection_core.ts: the BODY is the read,
// so the soul fire here is only an accent that never covers it, see
// riftKitSkeletonAccentInto: flames in the eye sockets and cupped in the
// hands, a faint ring at the feet, a green rise burst on entry and a crumble
// of bone dust when it ends), the Grave Divide split (a coloured side marker over
// every player: bone white for the skeleton half, soul green for the living
// half, plus a soul glow on each shade only the bones can hurt, and a swap
// flash on every player when the halves trade), and each skeleton button's
// landing (Claw slash, Bone Wall shell, Burst nova).
//
// The accents (the 'skeleton-aura' read), side markers, shade glows and the
// action flashes are REQUIRED layers on every preset; drifting soul embers
// are garnish.

import type * as THREE from 'three';
import type {
  RiftKitBoneActView,
  RiftKitDivideView,
  RiftKitSkeletonView,
} from '../sim/rift/rift_boss_kit/types';
import { RIFT_SKELETON_FORM_HEIGHT } from './characters/rift_kit_form_looks';
import {
  type RiftKitPalette,
  riftKitEffectKey,
  riftKitPalette,
  riftKitProgress,
} from './rift_boss_kit_fx_core';
import { type KitFx, kitCount, PhaseEdges } from './rift_kit_fx_kit';
import { GlowSlots } from './rift_kit_fx_slots';
import { type RiftKitSkeletonAccent, riftKitSkeletonAccentInto } from './rift_kit_phase2_fx_core';

const P: RiftKitPalette = riftKitPalette('necro');
/** The skeleton half's marker: bone white. */
const BONE = 0xf2ecd8;
/** The black half of the soul fire: grave smoke (normal-blended puffs). */
const SMOKE = 0x08130b;
const BONE_DUST = 0xb8b09a;
const MARKER_SLOTS = 10;
const SKELETON_SLOTS = 6;
/** The cursed body's height over a kit anchor's (anchors are 2.1 x scale; the
 *  form is drawn RIFT_SKELETON_FORM_HEIGHT x scale), so the soul fire sits in
 *  its sockets and hands and the side marker clears its skull. */
const FORM_OVER_ANCHOR = RIFT_SKELETON_FORM_HEIGHT / 2.1;
/** The accents below were placed on the first 2.05-tall skeleton: lateral
 *  offsets scale with the body. */
const FORM_WIDTH = RIFT_SKELETON_FORM_HEIGHT / 2.05;
const SHADE_SLOTS = 6;

export class RiftKitNecroFx {
  private readonly edges = new PhaseEdges();
  /** A small soul-fire crown cupped in each hand of a skeleton. */
  private readonly flames: GlowSlots;
  /** The eye-socket flames (a soft glow and a hot point per eye). */
  private readonly souls: GlowSlots;
  private readonly eyeCores: GlowSlots;
  private readonly sigils: GlowSlots;
  private readonly accent: RiftKitSkeletonAccent = { eye: 0, hand: 0, handAlpha: 0, ring: 0 };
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
      SKELETON_SLOTS * 2,
      'rift-kit-skeleton-eye',
      23,
      'soft',
    );
    this.eyeCores = new GlowSlots(
      root,
      res,
      geo.sphere,
      P.core,
      SKELETON_SLOTS * 2,
      'rift-kit-skeleton-eye-core',
      23,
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
    this.eyeCores.reset();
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
    const a = riftKitSkeletonAccentInto(this.accent, fx.time, e.targetId, fx.calm);
    // The body faces where it walks: eyes forward, hands at its sides.
    const fwdX = Math.sin(t.facing);
    const fwdZ = Math.cos(t.facing);
    const rightX = Math.cos(t.facing);
    const rightZ = -Math.sin(t.facing);
    const h = t.height * FORM_OVER_ANCHOR;
    const w = FORM_WIDTH * (t.height / 2.1);
    // Soul fire burning in the eye sockets: a soft green glow and a hot point.
    const eyeY = t.y + h * 0.886;
    for (let k = -1; k <= 1; k += 2) {
      const ex = t.x + (fwdX * 0.11 + rightX * 0.055 * k) * w;
      const ez = t.z + (fwdZ * 0.11 + rightZ * 0.055 * k) * w;
      const glow = this.souls.take();
      if (glow) {
        glow.position.set(ex, eyeY, ez);
        glow.scale.setScalar(a.eye * 1.7);
        glow.material.color.setHex(color);
        glow.material.opacity = 0.75;
      }
      const hot = this.eyeCores.take();
      if (hot) {
        hot.position.set(ex + fwdX * 0.02 * w, eyeY, ez + fwdZ * 0.02 * w);
        hot.scale.setScalar(a.eye * 0.7 * w);
        hot.material.opacity = 1;
      }
    }
    // A small flame cupped in each hand (licking up, never past the wrist).
    const handY = t.y + h * 0.44;
    for (let k = -1; k <= 1; k += 2) {
      const crown = this.flames.take();
      if (!crown) break;
      crown.position.set(
        t.x + (rightX * 0.38 * k + fwdX * 0.12) * w,
        handY,
        t.z + (rightZ * 0.38 * k + fwdZ * 0.12) * w,
      );
      crown.scale.set(0.085 * w, a.hand * w, 0.085 * w);
      crown.rotation.y = fx.calm ? k : fx.time * 2.3 * k + e.targetId;
      crown.material.color.setHex(color);
      crown.material.opacity = a.handAlpha;
    }
    // A faint turning ring at the feet: who is cursed, from any angle.
    const sigil = this.sigils.take();
    if (sigil) {
      sigil.position.set(t.x, t.y + 0.11, t.z);
      sigil.scale.set(0.95 * w, 1, 0.95 * w);
      sigil.rotation.y = fx.time * 0.9;
      sigil.material.color.setHex(color);
      sigil.material.opacity = a.ring;
    }
    if (entered) {
      // The flesh burns off: a short green flare, the soul flash, a ring,
      // bone chips bursting out and a dark puff of grave smoke. Brief, so the
      // skeleton is plain the moment it stands.
      fx.columns.spawn(t.x, t.y, t.z, 0.4, 1, 0.45, P.primary, 0.7, h * 1.2);
      fx.flashes.spawn(t.x, mid, t.z, 0.4, 2.2, 0.35, P.core, 0.9);
      fx.rings.spawn(t.x, t.y + 0.12, t.z, 0.3, 3, 0.55, P.primary, 1);
      fx.ink.emit(t.x, t.y + 0.4, t.z, kitCount(fx, 22), 5, 7, BONE, 1, 0.17, 14, 0.5);
      fx.shards.emit(t.x, mid, t.z, kitCount(fx, 14), 4, 5, P.primary, 0.8, 0.12, 6, 0.4);
      fx.dust.emit(t.x, t.y + 0.2, t.z, kitCount(fx, 14), 3, 0.8, SMOKE, 1.2, 0.4, -0.6, 0.7);
    }
    if (this.emberClock === 0 && !fx.low) {
      // Soul motes guttering off the hand flames (garnish).
      fx.sparks.emit(
        t.x + rightX * 0.38 * w,
        handY + a.hand,
        t.z + rightZ * 0.38 * w,
        1,
        0.3,
        1.4,
        color,
        0.7,
        0.05,
        -1.2,
        0.05,
      );
      fx.sparks.emit(
        t.x - rightX * 0.38 * w,
        handY + a.hand,
        t.z - rightZ * 0.38 * w,
        1,
        0.3,
        1.4,
        color,
        0.7,
        0.05,
        -1.2,
        0.05,
      );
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
        const top = side === 'bones' ? a.height * FORM_OVER_ANCHOR : a.height;
        head.position.set(a.x, a.y + top + 0.75 + bob, a.z);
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
    // Burst: a soul nova on the boss (or, out of his reach, on the skeleton
    // itself: the curse breaks with no bolt and no hit).
    fx.flashes.spawn(t.x, ty, t.z, 0.5, t.height * 0.8, 0.5, P.core, 1);
    fx.rings.spawn(t.x, t.y + 0.12, t.z, 0.5, t.height * 1.4, 0.6, P.primary, 1);
    fx.sparks.emit(t.x, ty, t.z, kitCount(fx, 26), 9, 3, P.primary, 0.8, 0.14, 2, 0.6);
    if (e.sourceId === e.targetId) return;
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
