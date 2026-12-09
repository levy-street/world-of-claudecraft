// Krellun, the Depthmaw: the corruption pools and the abyssal tentacles.
//
// Pool: where a player's Purify washed the corruption out, a puddle of
// abyssal ink spreads (a near-black liquid body with a wet sheen, faint teal
// veins stirring under the surface and a crisp teal rim at the exact sting
// radius), dark wisps and teal bubbles rising off it; it fades over its last
// moments. The cleanse itself flashes holy light where the pool forms.
//
// Tentacle: the telegraph is a dark well opening at the exact radius (teal
// rim, a front filling inward-out, glowing cracks splitting the floor,
// ripples); then an abyssal tentacle bursts up through it (the hit: ink
// spikes, a shock ring), curls its tip into a hook and sways, suckers glowing
// teal along its belly, and sinks back into the floor.
//
// pool-surface, tentacle-telegraph and tentacle-body are REQUIRED and draw on
// every preset; the wisps, ripples and impact garnish are cosmetic. Built
// once under the kit's compile gate. The tentacle is ONE tube per slot whose
// vertices are rewritten from a pure spine (riftKitTentacleSpineInto) while it
// stands: a small fixed buffer, no allocation, no new GPU resource.

import * as THREE from 'three';
import type {
  RiftKitPoolView,
  RiftKitTentacleLashView,
  RiftKitTentacleView,
} from '../sim/rift/rift_boss_kit/types';
import { floorVfxRenderOrder } from './floor_vfx_layer';
import { surfaceMat } from './gfx';
import {
  RIFT_KIT_CORRUPTION_INK,
  RIFT_KIT_PURIFY_COLOR,
  type RiftKitPalette,
  riftKitEffectKey,
  riftKitPalette,
} from './rift_boss_kit_fx_core';
import { type KitFx, kitCount, PhaseEdges } from './rift_kit_fx_kit';
import {
  RIFT_KIT_TENTACLE_POINTS,
  type RiftKitPoolLook,
  type RiftKitTentacleWarn,
  riftKitHash01,
  riftKitPoolLookInto,
  riftKitTentacleRadius,
  riftKitTentacleSpineInto,
  riftKitTentacleWarnInto,
} from './rift_kit_mechanics_fx_core';
import {
  puddleGeometry,
  puddleGlossGeometry,
  TENTACLE_SIDES,
  tentacleGlowColors,
  tentacleIndices,
  tentacleSkinColors,
} from './rift_kit_mechanics_geometry';
import { inkVeinGeometry, softRingGeometry } from './rift_kit_tide_geometry';

const P: RiftKitPalette = riftKitPalette('tide');
/** The tentacle skin's emissive floor (a deep abyssal teal). */
const TENTACLE_SELF_GLOW = 0x0e4a50;
const POOLS = 8;
const TENTACLES = 4;
const LASHES = 6;
/** The standing arm's spine clock: past the burst, never into the slam's sink. */
const STAND_SPINE_TOTAL = 1e6;
const POOL_BODY = 0x02070c;
const N = RIFT_KIT_TENTACLE_POINTS;
const M = TENTACLE_SIDES;

type Glow = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

interface PoolSlot {
  key: number;
  seen: number;
  y: number;
  body: Glow;
  gloss: Glow;
  veins: Glow;
  rim: Glow;
  bubbles: number;
}

interface LashSlot {
  key: number;
  seen: number;
  y: number;
  fill: Glow;
  rim: Glow;
  front: Glow;
}

/** Where a standing tentacle is striking (its lash's spot), one per frame. */
interface LashAim {
  frame: number;
  yaw: number;
}

interface TentacleSlot {
  key: number;
  seen: number;
  y: number;
  well: Glow;
  rim: Glow;
  rimCore: Glow;
  front: Glow;
  cracks: Glow;
  ripple: Glow;
  burrow: Glow;
  body: THREE.Mesh;
  glow: Glow;
  pos: THREE.BufferAttribute;
  nrm: THREE.BufferAttribute;
}

export class RiftKitAbyssFx {
  private readonly edges = new PhaseEdges();
  private readonly pools: PoolSlot[] = [];
  private readonly tentacles: TentacleSlot[] = [];
  private readonly lashes: LashSlot[] = [];
  private readonly aims = new Map<number, LashAim>();
  private readonly hideEachFrame: THREE.Object3D[] = [];
  private readonly poolLook: RiftKitPoolLook = { scale: 0, alpha: 0, rim: 0 };
  private readonly warn: RiftKitTentacleWarn = { fill: 0, rim: 0, crack: 0, well: 0 };
  private readonly spine = new Float32Array(N * 3);
  private readonly t = new THREE.Vector3();
  private readonly n = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  private frame = 0;
  private dt = 0;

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
      this.hideEachFrame.push(out);
      return out;
    };
    const tinted = (color: number): THREE.MeshBasicMaterial => {
      const m = res.gradient(0);
      m.color.setHex(color);
      return m;
    };
    const puddle = res.geo(puddleGeometry(2.3));
    const gloss = res.geo(puddleGlossGeometry());
    const veins = res.geo(inkVeinGeometry(12));
    const ripple = res.geo(softRingGeometry(0.82));
    for (let i = 0; i < POOLS; i++) {
      this.pools.push({
        key: -1,
        seen: -1,
        y: 0,
        body: mesh(puddle, res.wash(POOL_BODY, 0), `rift-kit-pool-surface-${i}`, 8),
        gloss: mesh(gloss, tinted(0xbfeff0), `rift-kit-pool-gloss-${i}`, 10),
        veins: mesh(veins, tinted(P.primary), `rift-kit-pool-veins-${i}`, 9),
        rim: mesh(geo.thinRing, res.glow(P.primary, 0), `rift-kit-pool-rim-${i}`, 11),
        bubbles: 0,
      });
    }
    // A faint abyssal self-glow (round 5): on the dark Sunken floor the
    // unlit back of the arm went black, so the whole tube keeps a deep-teal
    // floor of light and its silhouette always reads against the stone.
    const skinMat = surfaceMat({
      vertexColors: true,
      roughness: 0.32,
      metalness: 0.05,
      emissive: TENTACLE_SELF_GLOW,
      emissiveIntensity: 0.55,
    });
    const index = tentacleIndices();
    const skin = tentacleSkinColors();
    const glowCol = tentacleGlowColors();
    for (let i = 0; i < TENTACLES; i++) {
      const pos = new THREE.BufferAttribute(new Float32Array(N * M * 3), 3);
      const nrm = new THREE.BufferAttribute(new Float32Array(N * M * 3), 3);
      pos.setUsage(THREE.DynamicDrawUsage);
      nrm.setUsage(THREE.DynamicDrawUsage);
      const bodyGeo = res.geo(new THREE.BufferGeometry());
      bodyGeo.setAttribute('position', pos);
      bodyGeo.setAttribute('normal', nrm);
      bodyGeo.setAttribute('color', new THREE.BufferAttribute(skin, 3));
      bodyGeo.setIndex(index);
      const glowGeo = res.geo(new THREE.BufferGeometry());
      glowGeo.setAttribute('position', pos);
      glowGeo.setAttribute('color', new THREE.BufferAttribute(glowCol, 3));
      glowGeo.setIndex(index);
      const body = new THREE.Mesh(bodyGeo, skinMat);
      body.name = `rift-kit-tentacle-body-${i}`;
      body.visible = false;
      body.frustumCulled = false;
      root.add(body);
      this.hideEachFrame.push(body);
      this.tentacles.push({
        key: -1,
        seen: -1,
        y: 0,
        well: mesh(geo.disc, res.wash(0x03121c, 0), `rift-kit-tentacle-well-${i}`, 8),
        rim: mesh(geo.ring, res.glow(P.primary, 0), `rift-kit-tentacle-rim-${i}`, 12),
        rimCore: mesh(geo.thinRing, res.glow(P.core, 0), `rift-kit-tentacle-rim-core-${i}`, 13),
        front: mesh(geo.thinRing, res.glow(P.accent, 0), `rift-kit-tentacle-front-${i}`, 11),
        cracks: mesh(veins, tinted(P.primary), `rift-kit-tentacle-cracks-${i}`, 10),
        ripple: mesh(ripple, tinted(P.accent), `rift-kit-tentacle-ripple-${i}`, 10),
        burrow: mesh(geo.disc, res.wash(0x010407, 0), `rift-kit-tentacle-burrow-${i}`, 9),
        body,
        glow: mesh(glowGeo, tinted(P.primary), `rift-kit-tentacle-glow-${i}`, 20),
        pos,
        nrm,
      });
    }
    for (let i = 0; i < LASHES; i++) {
      this.lashes.push({
        key: -1,
        seen: -1,
        y: 0,
        fill: mesh(geo.disc, res.wash(0x03121c, 0), `rift-kit-tentacle-lash-fill-${i}`, 8),
        rim: mesh(geo.ring, res.glow(P.primary, 0), `rift-kit-tentacle-lash-rim-${i}`, 12),
        front: mesh(geo.thinRing, res.glow(P.accent, 0), `rift-kit-tentacle-lash-front-${i}`, 11),
      });
    }
  }

  begin(): void {
    this.edges.begin();
    this.frame++;
  }

  reset(): void {
    for (const o of this.hideEachFrame) o.visible = false;
  }

  end(dt: number): void {
    this.edges.end();
    this.dt = dt;
  }

  clear(): void {
    this.edges.clear();
    for (const p of this.pools) p.key = -1;
    for (const t of this.tentacles) t.key = -1;
    for (const l of this.lashes) l.key = -1;
    this.aims.clear();
  }

  // ------------------------------------------------------------ pools

  pool(e: RiftKitPoolView, instanceId: number): void {
    const fx = this.fx;
    const key = riftKitEffectKey(instanceId, e.id);
    const slot = this.slot(this.pools, key);
    if (!slot) return;
    if (slot.key !== key) {
      slot.key = key;
      slot.y = fx.groundY(e.x, e.z);
      slot.bubbles = 0;
    }
    slot.seen = this.frame;
    const entered = this.edges.enter(key, 'pool');
    const look = riftKitPoolLookInto(this.poolLook, e.remaining, e.total, fx.time, fx.calm);
    const y = slot.y;
    const r = e.radius * look.scale;
    const spin = riftKitHash01(e.id * 2.9) * Math.PI * 2;
    slot.body.visible = slot.gloss.visible = slot.veins.visible = slot.rim.visible = true;
    slot.body.position.set(e.x, y + 0.07, e.z);
    slot.body.scale.set(r, 1, r);
    slot.body.rotation.y = spin;
    slot.body.material.opacity = 0.86 * look.alpha;
    slot.gloss.position.set(e.x, y + 0.085, e.z);
    slot.gloss.scale.set(r, 1, r);
    slot.gloss.rotation.y = spin;
    slot.gloss.material.opacity = 0.16 * look.alpha;
    slot.veins.position.set(e.x, y + 0.08, e.z);
    slot.veins.scale.set(r * 0.9, 1, r * 0.9);
    slot.veins.rotation.y = spin + (fx.calm ? 0 : fx.time * 0.08);
    slot.veins.material.opacity =
      (0.22 + (fx.calm ? 0 : 0.1 * Math.sin(fx.time * 1.3 + e.id))) * look.alpha;
    // The rim sits at the full radius once spread: the sting's exact edge.
    slot.rim.position.set(e.x, y + 0.1, e.z);
    slot.rim.scale.set(r, 1, r);
    slot.rim.material.opacity = look.rim;
    if (entered) {
      // The cleanse that made it: holy light up, ink splashed down.
      fx.flashes.spawn(e.x, y + 1.1, e.z, 0.5, 3, 0.5, RIFT_KIT_PURIFY_COLOR, 0.9);
      fx.rings.spawn(e.x, y + 0.12, e.z, 0.4, e.radius * 1.7, 0.7, RIFT_KIT_PURIFY_COLOR, 0.9);
      fx.columns.spawn(e.x, y, e.z, 0.25, 0.6, 0.55, RIFT_KIT_PURIFY_COLOR, 0.35, 7);
      fx.sparks.emit(
        e.x,
        y + 0.5,
        e.z,
        kitCount(fx, 22),
        3,
        7,
        RIFT_KIT_PURIFY_COLOR,
        1.1,
        0.12,
        -2,
        0.6,
      );
      fx.ink.emit(
        e.x,
        y + 0.2,
        e.z,
        kitCount(fx, 12),
        4,
        3,
        RIFT_KIT_CORRUPTION_INK,
        0.6,
        0.3,
        14,
        0.5,
      );
    }
    if (fx.low || look.alpha < 0.2) return;
    // Wisps and bubbles rising off the ink (garnish).
    slot.bubbles += 3 * this.dt * fx.particleScale;
    if (slot.bubbles < 1) return;
    slot.bubbles -= 1;
    const a = riftKitHash01(fx.time * 7.1 + e.id) * Math.PI * 2;
    const d = r * 0.8 * Math.sqrt(riftKitHash01(fx.time * 3.3 + e.id * 1.7));
    const bx = e.x + Math.cos(a) * d;
    const bz = e.z + Math.sin(a) * d;
    fx.dust.emit(bx, y + 0.15, bz, 1, 0.2, 1.1, 0x061218, 1.6, 0.35, -0.2, 0.2);
    fx.sparks.emit(bx, y + 0.1, bz, 1, 0.1, 0.9, P.primary, 0.7, 0.05, -0.3, 0.1);
  }

  // ------------------------------------------------------------ tentacles

  tentacle(e: RiftKitTentacleView, instanceId: number): void {
    const fx = this.fx;
    const key = riftKitEffectKey(instanceId, e.id);
    const slot = this.slot(this.tentacles, key);
    if (!slot) return;
    if (slot.key !== key) {
      slot.key = key;
      slot.y = fx.groundY(e.x, e.z);
    }
    slot.seen = this.frame;
    const entered = this.edges.enter(key, e.phase);
    const y = slot.y;
    const r = e.radius;
    if (e.phase === 'warn') {
      const w = riftKitTentacleWarnInto(this.warn, e.remaining, e.total, fx.time, fx.calm);
      slot.well.visible = slot.rim.visible = slot.rimCore.visible = true;
      slot.front.visible = slot.cracks.visible = true;
      slot.well.position.set(e.x, y + 0.065, e.z);
      slot.well.scale.set(r, 1, r);
      slot.well.material.opacity = w.well;
      slot.rim.position.set(e.x, y + 0.11, e.z);
      slot.rim.scale.set(r, 1, r);
      slot.rim.material.opacity = w.rim;
      slot.rimCore.position.set(e.x, y + 0.12, e.z);
      slot.rimCore.scale.set(r, 1, r);
      slot.rimCore.material.opacity = w.rim * 0.8;
      const fr = Math.max(0.05, r * w.fill);
      slot.front.position.set(e.x, y + 0.115, e.z);
      slot.front.scale.set(fr, 1, fr);
      slot.front.material.opacity = 0.85;
      slot.cracks.position.set(e.x, y + 0.09, e.z);
      const cr = r * (0.3 + 0.65 * w.crack);
      slot.cracks.scale.set(cr, 1, cr);
      slot.cracks.rotation.y = riftKitHash01(e.id * 5.3) * Math.PI * 2;
      slot.cracks.material.opacity = 0.35 + 0.6 * w.crack;
      if (!fx.low) {
        // Ripples welling up from below (garnish).
        const cyc = fx.calm ? 0.5 : (fx.time * 1.4 + e.id * 0.37) % 1;
        slot.ripple.visible = true;
        slot.ripple.position.set(e.x, y + 0.1, e.z);
        const rr = r * (0.2 + 0.8 * cyc);
        slot.ripple.scale.set(rr, 1, rr);
        slot.ripple.material.opacity = 0.55 * Math.sin(cyc * Math.PI);
      }
      if (entered) fx.rings.spawn(e.x, y + 0.12, e.z, r * 1.6, r, 0.4, P.primary, 0.8);
      return;
    }
    // Up: the arm stands over the mob's root collar (the hoard tentacle's
    // trunk) until it is cut down, curling toward whoever it lashes; killed,
    // it sinks back into the floor.
    const aim = this.aims.get(key);
    const yaw =
      aim && aim.frame >= this.frame - 1 ? aim.yaw : riftKitHash01(e.id * 3.7) * Math.PI * 2;
    const sinking = e.phase === 'sink';
    const sinkT = sinking ? Math.max(0, 1 - e.remaining / Math.max(1e-3, e.total)) : 0;
    const elapsed =
      e.phase === 'slam'
        ? Math.max(0, e.total - e.remaining)
        : e.phase === 'stand'
          ? 0.8 + (fx.calm ? 0 : fx.time % 600)
          : 1 + 0.4 * sinkT;
    // The slam and the stand never run the spine's own sink; the sink phase does.
    this.writeTube(slot, e.x, y, e.z, elapsed, sinking ? 1.4 : STAND_SPINE_TOTAL, yaw, e.id * 1.3);
    slot.body.visible = slot.glow.visible = slot.burrow.visible = true;
    const pulse = fx.calm ? 1 : 0.7 + 0.3 * Math.sin(fx.time * 6 + e.id);
    slot.glow.material.opacity = 0.95 * pulse * (1 - sinkT);
    const fade = e.phase === 'slam' || e.phase === 'stand' ? 1 : 1 - sinkT;
    slot.burrow.position.set(e.x, y + 0.07, e.z);
    slot.burrow.scale.set(r * 0.55, 1, r * 0.55);
    slot.burrow.material.opacity = 0.9 * fade;
    slot.cracks.visible = true;
    slot.cracks.position.set(e.x, y + 0.09, e.z);
    slot.cracks.scale.set(r * 0.95, 1, r * 0.95);
    slot.cracks.material.opacity = 0.7 * fade;
    if (entered && e.phase === 'slam') {
      const cy = y + 0.4;
      fx.ink.emit(
        e.x,
        cy,
        e.z,
        kitCount(fx, 18),
        7,
        9,
        RIFT_KIT_CORRUPTION_INK,
        0.9,
        0.42,
        18,
        0.6,
      );
      fx.rings.spawn(e.x, y + 0.13, e.z, 0.4, r * 1.6, 0.55, P.primary, 1);
      fx.flashes.spawn(e.x, y + 1.2, e.z, 0.4, r * 0.9, 0.35, P.accent, 0.6);
      fx.sparks.emit(e.x, cy, e.z, kitCount(fx, 16), 5, 7, P.accent, 0.8, 0.1, 10, 0.5);
      if (!fx.low) fx.dust.emit(e.x, y + 0.2, e.z, 6, 3, 1, 0x0a1a22, 1, 0.6, 0.3, r * 0.5);
      fx.shake(0.25);
    }
  }

  // ------------------------------------------------------------ lashes

  /** A standing tentacle's lash: the circle it is about to strike fills like the
   *  burst's own telegraph (REQUIRED: it is the dodge), then the hit splashes ink
   *  there. The tentacle curls toward it meanwhile. */
  tentacleLash(e: RiftKitTentacleLashView, instanceId: number): void {
    const fx = this.fx;
    this.aims.set(riftKitEffectKey(instanceId, e.tentacleId), {
      frame: this.frame,
      yaw: Math.atan2(e.x - e.fromX, e.z - e.fromZ),
    });
    const key = riftKitEffectKey(instanceId, e.id);
    const entered = this.edges.enter(key, e.phase);
    const slot = this.slot(this.lashes, key);
    if (!slot) return;
    if (slot.key !== key) {
      slot.key = key;
      slot.y = fx.groundY(e.x, e.z);
    }
    slot.seen = this.frame;
    const y = slot.y;
    const r = e.radius;
    if (e.phase === 'warn') {
      const w = riftKitTentacleWarnInto(this.warn, e.remaining, e.total, fx.time, fx.calm);
      slot.fill.visible = slot.rim.visible = slot.front.visible = true;
      slot.fill.position.set(e.x, y + 0.066, e.z);
      slot.fill.scale.set(r, 1, r);
      slot.fill.material.opacity = w.well;
      slot.rim.position.set(e.x, y + 0.112, e.z);
      slot.rim.scale.set(r, 1, r);
      slot.rim.material.opacity = w.rim;
      const fr = Math.max(0.05, r * w.fill);
      slot.front.position.set(e.x, y + 0.116, e.z);
      slot.front.scale.set(fr, 1, fr);
      slot.front.material.opacity = 0.85;
      return;
    }
    if (!entered) return;
    fx.ink.emit(
      e.x,
      y + 0.3,
      e.z,
      kitCount(fx, 10),
      5,
      6,
      RIFT_KIT_CORRUPTION_INK,
      0.7,
      0.36,
      14,
      0.4,
    );
    fx.rings.spawn(e.x, y + 0.13, e.z, 0.3, r * 1.4, 0.45, P.primary, 1);
    fx.sparks.emit(e.x, y + 0.3, e.z, kitCount(fx, 8), 4, 5, P.accent, 0.6, 0.08, 8, 0.4);
  }

  /** The tube round the pure spine: rings of M around each point, radial
   *  normals (so the lit body shades round), written into the shared buffer. */
  private writeTube(
    slot: TentacleSlot,
    x: number,
    y: number,
    z: number,
    elapsed: number,
    total: number,
    yaw: number,
    seed: number,
  ): void {
    const sp = riftKitTentacleSpineInto(this.spine, elapsed, total, yaw, seed, this.fx.calm);
    const pos = slot.pos.array as Float32Array;
    const nrm = slot.nrm.array as Float32Array;
    // The plane the tentacle curls in has this normal (horizontal).
    this.side.set(Math.cos(yaw), 0, -Math.sin(yaw));
    for (let i = 0; i < N; i++) {
      const i0 = Math.max(0, i - 1) * 3;
      const i1 = Math.min(N - 1, i + 1) * 3;
      this.t.set(sp[i1] - sp[i0], sp[i1 + 1] - sp[i0 + 1], sp[i1 + 2] - sp[i0 + 2]);
      if (this.t.lengthSq() < 1e-8) this.t.set(0, 1, 0);
      this.t.normalize();
      this.n.crossVectors(this.t, this.side);
      if (this.n.lengthSq() < 1e-8) this.n.set(1, 0, 0);
      this.n.normalize();
      this.b.crossVectors(this.n, this.t).normalize();
      const rad = riftKitTentacleRadius(i / (N - 1));
      const cx = x + sp[i * 3];
      const cy = y + sp[i * 3 + 1];
      const cz = z + sp[i * 3 + 2];
      for (let j = 0; j < M; j++) {
        const a = (j / M) * Math.PI * 2;
        const c = Math.cos(a);
        const s = Math.sin(a);
        const nx = c * this.n.x + s * this.b.x;
        const ny = c * this.n.y + s * this.b.y;
        const nz = c * this.n.z + s * this.b.z;
        const o = (i * M + j) * 3;
        pos[o] = cx + nx * rad;
        pos[o + 1] = cy + ny * rad;
        pos[o + 2] = cz + nz * rad;
        nrm[o] = nx;
        nrm[o + 1] = ny;
        nrm[o + 2] = nz;
      }
    }
    slot.pos.needsUpdate = true;
    slot.nrm.needsUpdate = true;
  }

  private slot<T extends { key: number; seen: number }>(slots: T[], key: number): T | null {
    let free: T | null = null;
    for (const s of slots) {
      if (s.key === key) return s;
      if (!free && (s.key < 0 || s.seen < this.frame - 1)) free = s;
    }
    return free;
  }
}
