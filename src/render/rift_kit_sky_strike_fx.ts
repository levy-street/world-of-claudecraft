// Ixavor, Stormcaller: Skyfall. Lightning falls from the sky on telegraphed
// circles (the Breath Guardian's strike telegraph approach, ported onto the
// kit's pooled toolkit): the circle fills from its centre at an honest rate,
// its exact-radius rim pulsing faster and heating from storm blue to white,
// a ragged fill front and small arcs crawling over the swept stone; a storm
// cloud gathers overhead, crackling, and a faint stepped leader feels down in
// the last moments. Then the strike: a forked bolt from the cloud with
// restrike flickers, a white flash of the whole circle, a shock ring, a light
// pillar, sparks and rock chips, and a scorch with glowing cracks that
// lingers a few seconds after the effect is gone.
//
// The fill, rim and front (sky-telegraph) and the bolt (sky-bolt) are
// REQUIRED and draw on every preset; the cloud, leader, floor arcs, impact
// garnish and the scorch are cosmetic. Built once (the kit's compile gate);
// per frame only transforms, colours and opacities move.

import * as THREE from 'three';
import type { RiftKitSkyStrikeView } from '../sim/rift/rift_boss_kit/types';
import { floorVfxRenderOrder } from './floor_vfx_layer';
import {
  type RiftKitPalette,
  riftKitEffectKey,
  riftKitJitterBucket,
  riftKitPalette,
} from './rift_boss_kit_fx_core';
import { type KitFx, type KitResources, kitCount, PhaseEdges } from './rift_kit_fx_kit';
import {
  RIFT_KIT_ARC_POINTS,
  RIFT_KIT_BRANCH_POINTS,
  type RiftKitBranchPlan,
  riftKitArcHash,
  riftKitArcInto,
  riftKitBranchInto,
} from './rift_kit_lightning_core';
import {
  RIFT_KIT_SKY_HEIGHT,
  type RiftKitSkyLook,
  riftKitSkyLookInto,
} from './rift_kit_mechanics_fx_core';
import { inkVeinGeometry } from './rift_kit_tide_geometry';

const P: RiftKitPalette = riftKitPalette('storm');
const SLOTS = 6;
const SCORCHES = 6;
const SCORCH_SEC = 4;
const PUFFS = 3;

type Glow = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

/** The fill disc (XZ, radius 1): faint inside, a bright band just behind the
 *  front, soft beyond it, so the swept area reads as charged stone. */
function fillGeometry(res: KitResources): THREE.BufferGeometry {
  const radii = [0, 0.55, 0.86, 0.97, 1];
  const shade = [0.28, 0.36, 0.62, 1, 0];
  const segs = 64;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  for (let r = 0; r < radii.length; r++) {
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      positions.push(Math.cos(a) * radii[r], 0, Math.sin(a) * radii[r]);
      colors.push(shade[r], shade[r], shade[r]);
    }
  }
  for (let r = 0; r < radii.length - 1; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * segs + s;
      const b = r * segs + ((s + 1) % segs);
      indices.push(a, b, a + segs, b, b + segs, a + segs);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  return res.geo(g);
}

interface Strike {
  key: number;
  seen: number;
  y: number;
  shade: Glow;
  fill: Glow;
  rim: Glow;
  rimCore: Glow;
  front: Glow;
  cloudGlow: Glow;
  puffs: Glow[];
}

interface Scorch {
  life: number;
  dark: Glow;
  veins: Glow;
}

export class RiftKitSkyStrikeFx {
  private readonly edges = new PhaseEdges();
  private readonly strikes: Strike[] = [];
  private readonly scorches: Scorch[] = [];
  private scorchCursor = 0;
  private readonly look: RiftKitSkyLook = {
    fill: 0,
    fillAlpha: 0,
    rim: 0,
    front: 0,
    heat: 0,
    cloud: 0,
    leader: 0,
    bolt: 0,
    flash: 0,
  };
  private readonly arc = new Float32Array(RIFT_KIT_ARC_POINTS * 3);
  private readonly twig = new Float32Array(RIFT_KIT_BRANCH_POINTS * 3);
  private readonly branch: RiftKitBranchPlan = { from: 0, tx: 0, ty: 0, tz: 0 };
  private readonly white = new THREE.Color(P.core);
  private frame = 0;

  constructor(
    root: THREE.Group,
    private readonly fx: KitFx,
  ) {
    const { res, geo } = fx;
    const mesh = (
      g: THREE.BufferGeometry,
      m: THREE.MeshBasicMaterial,
      name: string,
      step: number,
    ): Glow => {
      const out = new THREE.Mesh(g, m);
      out.name = name;
      out.visible = false;
      out.frustumCulled = false;
      out.renderOrder = floorVfxRenderOrder('encounter', step);
      root.add(out);
      return out;
    };
    const tinted = (color: number): THREE.MeshBasicMaterial => {
      const m = res.gradient(0);
      m.color.setHex(color);
      return m;
    };
    const fillGeo = fillGeometry(res);
    const veinGeo = res.geo(inkVeinGeometry(11));
    for (let i = 0; i < SLOTS; i++) {
      const puffs: Glow[] = [];
      for (let k = 0; k < PUFFS; k++) {
        puffs.push(mesh(geo.sphere, res.wash(0x0c1628, 0), `rift-kit-sky-cloud-${i}-${k}`, 18));
      }
      this.strikes.push({
        key: -1,
        seen: -1,
        y: 0,
        shade: mesh(geo.disc, res.wash(P.deep, 0), `rift-kit-sky-shade-${i}`, 8),
        fill: mesh(fillGeo, tinted(P.primary), `rift-kit-sky-fill-${i}`, 10),
        rim: mesh(geo.ring, res.glow(P.primary, 0), `rift-kit-sky-rim-${i}`, 12),
        rimCore: mesh(geo.thinRing, res.glow(P.core, 0), `rift-kit-sky-rim-core-${i}`, 13),
        front: mesh(geo.thinRing, res.glow(P.accent, 0), `rift-kit-sky-front-${i}`, 11),
        cloudGlow: mesh(geo.sphere, res.softGlow(P.primary, 0), `rift-kit-sky-cloud-glow-${i}`, 19),
        puffs,
      });
    }
    for (let i = 0; i < SCORCHES; i++) {
      this.scorches.push({
        life: 0,
        dark: mesh(geo.disc, res.wash(0x05070c, 0), `rift-kit-sky-scorch-${i}`, 7),
        veins: mesh(veinGeo, tinted(P.primary), `rift-kit-sky-scorch-veins-${i}`, 9),
      });
    }
  }

  begin(): void {
    this.edges.begin();
    this.frame++;
  }

  reset(): void {
    for (const s of this.strikes) {
      s.shade.visible = s.fill.visible = s.rim.visible = s.rimCore.visible = false;
      s.front.visible = s.cloudGlow.visible = false;
      for (const p of s.puffs) p.visible = false;
    }
  }

  clear(): void {
    this.edges.clear();
    for (const s of this.strikes) s.key = -1;
    for (const s of this.scorches) {
      s.life = 0;
      s.dark.visible = s.veins.visible = false;
    }
  }

  end(dt: number): void {
    this.edges.end();
    for (const s of this.scorches) {
      if (s.life <= 0) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.dark.visible = s.veins.visible = false;
        continue;
      }
      const f = s.life / SCORCH_SEC;
      s.dark.material.opacity = 0.55 * Math.min(1, f * 2);
      s.veins.material.opacity = 0.9 * f * f;
    }
  }

  skyStrike(e: RiftKitSkyStrikeView, instanceId: number): void {
    const fx = this.fx;
    const key = riftKitEffectKey(instanceId, e.id);
    const s = this.slotFor(key);
    if (!s) return;
    if (s.key !== key) {
      s.key = key;
      s.y = fx.groundY(e.x, e.z);
    }
    s.seen = this.frame;
    const entered = this.edges.enter(key, e.phase);
    const look = riftKitSkyLookInto(this.look, e.phase, e.remaining, e.total, fx.time, fx.calm);
    const y = s.y;
    const r = e.radius;
    const bucket = riftKitJitterBucket(fx.time, fx.calm ? 3 : 14);
    // The telegraph: dark underlay, the filled area, the exact rim, the front.
    s.shade.visible = s.fill.visible = s.rim.visible = s.rimCore.visible = true;
    s.shade.position.set(e.x, y + 0.06, e.z);
    s.shade.scale.set(r, 1, r);
    s.shade.material.opacity = e.phase === 'warn' ? 0.3 : 0.3 * look.rim;
    const fr = Math.max(0.05, r * look.fill);
    s.fill.position.set(e.x, y + 0.09, e.z);
    s.fill.scale.set(fr, 1, fr);
    s.fill.material.color.setHex(P.primary).lerp(this.white, look.heat * 0.6);
    s.fill.material.opacity = e.phase === 'warn' ? look.fillAlpha * 2.2 : look.fillAlpha * 1.6;
    s.rim.position.set(e.x, y + 0.11, e.z);
    s.rim.scale.set(r, 1, r);
    s.rim.material.color.setHex(P.primary).lerp(this.white, look.heat * 0.5);
    s.rim.material.opacity = look.rim;
    s.rimCore.position.set(e.x, y + 0.12, e.z);
    s.rimCore.scale.set(r, 1, r);
    s.rimCore.material.opacity = Math.min(1, look.rim * 0.9);
    if (look.front > 0 && look.fill < 0.98) {
      s.front.visible = true;
      s.front.position.set(e.x, y + 0.115, e.z);
      s.front.scale.set(fr, 1, fr);
      s.front.rotation.y = fx.calm ? 0 : fx.time * 1.7;
      s.front.material.opacity = look.front;
    }
    // Arcs crawling over the swept stone (garnish).
    if (!fx.low) {
      const arcs = e.phase === 'warn' ? 3 : 6;
      const reach = e.phase === 'warn' ? fr * 0.95 : r * 1.05;
      const alpha = e.phase === 'warn' ? 0.45 + 0.45 * look.heat : look.rim;
      for (let i = 0; i < arcs && reach > 0.3; i++) {
        const a = riftKitArcHash(e.id * 7.3 + i * 3.1 + bucket * 0.77) * Math.PI;
        const tip = reach * (0.6 + 0.4 * Math.abs(riftKitArcHash(i * 5.5 + bucket)));
        const pts = riftKitArcInto(
          this.arc,
          RIFT_KIT_ARC_POINTS,
          e.x,
          y + 0.14,
          e.z,
          e.x + Math.cos(a) * tip,
          y + 0.14,
          e.z + Math.sin(a) * tip,
          e.id * 13 + i,
          bucket,
          tip * 0.16,
        );
        fx.bolts.strand(pts, RIFT_KIT_ARC_POINTS, P.accent, 0.02, alpha, 0.7);
      }
    }
    const top = y + RIFT_KIT_SKY_HEIGHT;
    // The storm cloud gathering overhead (garnish).
    if (!fx.low && look.cloud > 0.01) {
      for (let k = 0; k < PUFFS; k++) {
        const puff = s.puffs[k];
        const a = k * 2.1 + (fx.calm ? 0 : fx.time * 0.6);
        const d = 0.9 * (1 - 0.35 * look.cloud);
        puff.visible = true;
        puff.position.set(e.x + Math.cos(a) * d, top + 0.3 * k, e.z + Math.sin(a) * d);
        const pr = (1.2 + 0.5 * k) * (0.5 + 0.5 * look.cloud);
        puff.scale.set(pr * 1.4, pr * 0.55, pr * 1.4);
        puff.material.opacity = 0.62 * look.cloud;
      }
      const flick = fx.calm ? 0.7 : 0.45 + 0.55 * Math.abs(riftKitArcHash(bucket * 1.3 + e.id));
      s.cloudGlow.visible = true;
      s.cloudGlow.position.set(e.x, top - 0.2, e.z);
      s.cloudGlow.scale.set(2.2, 0.9, 2.2);
      s.cloudGlow.material.opacity = 0.5 * look.cloud * flick;
      if (e.phase === 'warn' && look.cloud > 0.4) {
        // Arcs inside the cloud.
        const a = riftKitArcHash(bucket * 2.7 + e.id) * Math.PI;
        const pts = riftKitArcInto(
          this.twig,
          RIFT_KIT_BRANCH_POINTS,
          e.x + Math.cos(a) * 1.6,
          top,
          e.z + Math.sin(a) * 1.6,
          e.x - Math.cos(a) * 1.4,
          top - 0.3,
          e.z - Math.sin(a) * 1.4,
          e.id * 3 + 1,
          bucket,
          0.4,
        );
        fx.bolts.strand(pts, RIFT_KIT_BRANCH_POINTS, P.core, 0.025, 0.8 * look.cloud, 0.4);
      }
      if (look.leader > 0) {
        // The stepped leader feeling down from the cloud.
        const reachY = top - (top - y) * 0.55 * look.leader;
        this.forked(
          e.x + 0.4,
          top - 0.3,
          e.z - 0.3,
          e.x,
          reachY,
          e.z,
          e.id * 5,
          bucket,
          0.03,
          0.5,
          1,
        );
      }
    }
    if (e.phase !== 'bolt') return;
    // The strike: a forked bolt from the cloud with restrike flicker.
    if (look.bolt > 0.01) {
      const sx = e.x + riftKitArcHash(e.id * 1.9) * 1.2;
      const sz = e.z + riftKitArcHash(e.id * 2.3) * 1.2;
      const restrike = riftKitJitterBucket(fx.time, fx.calm ? 2 : 9);
      this.forked(
        sx,
        top,
        sz,
        e.x,
        y + 0.05,
        e.z,
        e.id * 11,
        restrike,
        0.14,
        look.bolt,
        fx.low ? 2 : 5,
      );
    }
    if (look.flash > 0.01) {
      // The whole circle flashes white as it lands.
      s.fill.material.color.copy(this.white);
    }
    if (entered) this.impact(e, y);
  }

  /** A main arc plus `branches` tapering forks (BoltBatch strands). */
  private forked(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    seed: number,
    bucket: number,
    width: number,
    alpha: number,
    branches: number,
  ): void {
    const fx = this.fx;
    const len = Math.hypot(bx - ax, by - ay, bz - az);
    const arc = riftKitArcInto(
      this.arc,
      RIFT_KIT_ARC_POINTS,
      ax,
      ay,
      az,
      bx,
      by,
      bz,
      seed,
      bucket,
      Math.min(2.2, len * 0.14),
    );
    fx.bolts.strand(arc, RIFT_KIT_ARC_POINTS, P.core, width, alpha);
    fx.bolts.strand(arc, RIFT_KIT_ARC_POINTS, P.primary, width * 1.8, alpha * 0.45);
    for (let i = 0; i < branches; i++) {
      const reach = Math.min(4, Math.max(1, len * (0.16 + 0.08 * riftKitArcHash(seed + i))));
      const plan = riftKitBranchInto(
        this.branch,
        arc,
        RIFT_KIT_ARC_POINTS,
        seed * 3 + i,
        bucket,
        reach,
      );
      const o = plan.from * 3;
      const twig = riftKitArcInto(
        this.twig,
        RIFT_KIT_BRANCH_POINTS,
        arc[o],
        arc[o + 1],
        arc[o + 2],
        plan.tx,
        plan.ty,
        plan.tz,
        seed * 5 + i,
        bucket,
        reach * 0.3,
      );
      fx.bolts.strand(twig, RIFT_KIT_BRANCH_POINTS, P.primary, width * 0.55, alpha * 0.8, 0.9);
    }
  }

  private impact(e: RiftKitSkyStrikeView, y: number): void {
    const fx = this.fx;
    const r = e.radius;
    fx.flashes.spawn(e.x, y + 0.6, e.z, 0.5, r * 1.1, 0.35, P.core, 1);
    fx.flashes.spawn(e.x, y + 0.4, e.z, 1, r * 1.5, 0.5, P.primary, 0.45);
    fx.rings.spawn(e.x, y + 0.13, e.z, 0.4, r * 1.8, 0.55, P.primary, 1);
    fx.rings.spawn(e.x, y + 0.12, e.z, 0.3, r * 1.1, 0.35, P.core, 0.9);
    fx.columns.spawn(e.x, y, e.z, 0.5, 1.1, 0.45, P.primary, 0.85, RIFT_KIT_SKY_HEIGHT);
    fx.sparks.emit(e.x, y + 0.3, e.z, kitCount(fx, 26), 9, 7, P.accent, 0.7, 0.1, 10, 0.4);
    fx.shards.emit(e.x, y + 0.2, e.z, kitCount(fx, 8), 5, 6, 0x8fa4c0, 0.8, 0.14, 16, 0.5);
    if (!fx.low) fx.dust.emit(e.x, y + 0.2, e.z, 5, 2.5, 1.5, 0x3a3f4a, 1, 0.5, 0.5, r * 0.5);
    fx.shake(0.18);
    // The scorch it leaves (garnish, lingers past the effect).
    if (fx.low) return;
    const sc = this.scorches[this.scorchCursor++ % SCORCHES];
    sc.life = SCORCH_SEC;
    sc.dark.visible = sc.veins.visible = true;
    sc.dark.position.set(e.x, y + 0.055, e.z);
    sc.dark.scale.set(r * 0.75, 1, r * 0.75);
    sc.dark.material.opacity = 0.55;
    sc.veins.position.set(e.x, y + 0.07, e.z);
    sc.veins.scale.set(r * 0.9, 1, r * 0.9);
    sc.veins.rotation.y = riftKitArcHash(e.id * 4.1) * Math.PI;
    sc.veins.material.opacity = 0.9;
  }

  private slotFor(key: number): Strike | null {
    let free: Strike | null = null;
    for (const s of this.strikes) {
      if (s.key === key) return s;
      if (!free && (s.key < 0 || s.seen < this.frame - 1)) free = s;
    }
    return free;
  }
}
