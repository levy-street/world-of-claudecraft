// The pooled building blocks every ranked-rift kit painter draws with
// (rift_boss_kit_fx.ts owns one instance; the per-boss painters borrow it):
// - BoltBatch: instanced lightning segments, a hot core plus a 3.5x halo, the
//   Buried Hoard orbital lightning's segment technique
//   (hoard_orbital_lightning.ts) with per-bolt instance colour, so every boss
//   (void bolts, storm arcs, the tether) shares two draw calls;
// - BurstPool: instanced shard/spark particles with velocity and gravity;
// - RingPool / FlashPool / ColumnPool: one-shot expanding rings, flash
//   spheres and light columns.
//
// Everything is built ONCE at construction under the kit's compile gate
// (attachSceneGroupGated): no live-frame material, geometry or scene attach.
// Per-frame work writes matrices, colours and opacities into preallocated
// storage only. All pools are cosmetic one-shots except the bolt batch, which
// also draws the actionable tether beam and chain arcs (never tier-gated).

import * as THREE from 'three';
import type { IWorld } from '../world_api';
import { floorVfxRenderOrder } from './floor_vfx_layer';
import { remoteEntityAlpha } from './net_interp_core';
import { riftKitBoltPointsInto } from './rift_boss_kit_fx_core';
import type { RiftKitBodyFootprints } from './rift_kit_body_footprint';
import {
  RIFT_KIT_FLAME_TONGUES,
  riftKitFlameCrownFloats,
  riftKitFlameCrownInto,
} from './rift_kit_phase2_fx_core';

export const KIT_UP = new THREE.Vector3(0, 1, 0);

/** softGlow's facing term: 1 where the surface faces the camera, 0 at its rim. */
const SOFT_GLOW_VERTEX =
  'vKitSoft = abs(dot(normalize(normalMatrix * normal), normalize(-mvPosition.xyz)));';
const SOFT_GLOW_FRAGMENT =
  'diffuseColor.a *= vKitSoft * vKitSoft;\noutgoingLight *= 0.75 + 0.5 * vKitSoft;';

/** Owns every material and geometry the kit builds, for one dispose. */
export class KitResources {
  readonly materials = new Set<THREE.Material>();
  readonly geometries = new Set<THREE.BufferGeometry>();

  /** An additive, unlit, untonemapped glow material (blooms on composer tiers). */
  glow(
    color: number,
    opacity: number,
    side: THREE.Side = THREE.DoubleSide,
  ): THREE.MeshBasicMaterial {
    return this.mat(
      new THREE.MeshBasicMaterial({
        color,
        opacity,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
        side,
      }),
    );
  }

  /** A normal-blended translucent material (ink, washes, solid cloth). */
  wash(
    color: number,
    opacity: number,
    side: THREE.Side = THREE.DoubleSide,
  ): THREE.MeshBasicMaterial {
    return this.mat(
      new THREE.MeshBasicMaterial({
        color,
        opacity,
        transparent: true,
        depthWrite: false,
        side,
      }),
    );
  }

  /** Additive with per-vertex colour (a vertical gradient that fades to black
   *  at the top reads as a soft glow wall under additive blending). */
  gradient(opacity: number): THREE.MeshBasicMaterial {
    return this.mat(
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        opacity,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
        side: THREE.DoubleSide,
      }),
    );
  }

  /** An additive glow that fades toward its silhouette (bright where it faces
   *  the camera, soft at the rim): a flash sphere reads as a ball of light,
   *  a beam tube as a soft beam, never a flat disc or a hard-edged cylinder.
   *  `.color` and `.opacity` drive it like glow(). One program for the kit. */
  softGlow(color: number, opacity: number): THREE.MeshBasicMaterial {
    const material = this.glow(color, opacity, THREE.FrontSide);
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nvarying float vKitSoft;`)
        .replace('#include <project_vertex>', `#include <project_vertex>\n${SOFT_GLOW_VERTEX}`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying float vKitSoft;`)
        // Anchored after envmap_fragment, the last chunk before the opaque write in
        // MeshBasic: the same spot, and the NaN-guarded opaque chunk stays untouched.
        .replace('#include <envmap_fragment>', `#include <envmap_fragment>\n${SOFT_GLOW_FRAGMENT}`);
    };
    material.customProgramCacheKey = () => 'rift-kit-soft-glow';
    return material;
  }

  lines(color: number, opacity: number): THREE.LineBasicMaterial {
    return this.mat(
      new THREE.LineBasicMaterial({
        color,
        opacity,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
  }

  mat<T extends THREE.Material>(material: T): T {
    this.materials.add(material);
    return material;
  }

  geo<T extends THREE.BufferGeometry>(geometry: T): T {
    this.geometries.add(geometry);
    return geometry;
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    this.geometries.clear();
    this.materials.clear();
  }
}

/** Shared unit geometries (radius 1 / height 1), built once. */
export class KitGeometry {
  /** Flat ring band, inner 0.86, in the XZ plane. */
  readonly ring: THREE.BufferGeometry;
  /** Thin flat ring line band, inner 0.96. */
  readonly thinRing: THREE.BufferGeometry;
  /** Flat disc in the XZ plane. */
  readonly disc: THREE.BufferGeometry;
  /** Open cylinder, base at y 0, top at y 1. */
  readonly column: THREE.BufferGeometry;
  /** Open cylinder centred on the origin (bolt segments). */
  readonly segment: THREE.BufferGeometry;
  /** Unit sphere. */
  readonly sphere: THREE.BufferGeometry;
  /** Low-poly crystal shard (an elongated octahedron). */
  readonly shard: THREE.BufferGeometry;
  /** Unit plane facing +Z (sprite-like quads, banners). */
  readonly plane: THREE.BufferGeometry;
  /** A crown of flame tongues (base radius 1, height ~1) with a greyscale
   *  vertex colour: draw it with a gradient() material tinted by `.color`. */
  readonly flameCrown: THREE.BufferGeometry;
  /** A shockwave band (inner 0.74 to 1) whose greyscale vertex colour is
   *  brightest at the leading edge and fades to nothing inward. */
  readonly shockRing: THREE.BufferGeometry;
  /** The column (base y 0, top y 1) with a greyscale vertex colour bright at
   *  the base and fading to nothing at the top: a light pillar, not a tube. */
  readonly beam: THREE.BufferGeometry;

  constructor(res: KitResources) {
    this.ring = res.geo(new THREE.RingGeometry(0.86, 1, 96).rotateX(-Math.PI / 2));
    this.thinRing = res.geo(new THREE.RingGeometry(0.965, 1, 96).rotateX(-Math.PI / 2));
    this.disc = res.geo(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2));
    this.column = res.geo(new THREE.CylinderGeometry(1, 1, 1, 24, 1, true).translate(0, 0.5, 0));
    this.segment = res.geo(new THREE.CylinderGeometry(1, 1, 1, 5, 1, true));
    this.sphere = res.geo(new THREE.SphereGeometry(1, 20, 14));
    this.shard = res.geo(new THREE.OctahedronGeometry(1, 0).scale(0.45, 1.3, 0.45));
    this.plane = res.geo(new THREE.PlaneGeometry(1, 1));
    const n = riftKitFlameCrownFloats(RIFT_KIT_FLAME_TONGUES);
    const pos = new Float32Array(n);
    const col = new Float32Array(n);
    riftKitFlameCrownInto(pos, col, RIFT_KIT_FLAME_TONGUES);
    this.flameCrown = res.geo(new THREE.BufferGeometry());
    this.flameCrown.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.flameCrown.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.flameCrown.computeBoundingSphere();
    this.shockRing = res.geo(new THREE.RingGeometry(0.74, 1, 96, 3).rotateX(-Math.PI / 2));
    const sp = this.shockRing.getAttribute('position');
    const sc = new Float32Array(sp.count * 3);
    for (let i = 0; i < sp.count; i++) {
      const r = Math.hypot(sp.getX(i), sp.getZ(i));
      const c = Math.max(0, Math.min(1, (r - 0.74) / 0.26)) ** 2;
      sc[i * 3] = sc[i * 3 + 1] = sc[i * 3 + 2] = c;
    }
    this.shockRing.setAttribute('color', new THREE.BufferAttribute(sc, 3));
    this.beam = res.geo(new THREE.CylinderGeometry(1, 1, 1, 24, 6, true).translate(0, 0.5, 0));
    const bp = this.beam.getAttribute('position');
    const bc = new Float32Array(bp.count * 3);
    for (let i = 0; i < bp.count; i++) {
      const c = (1 - Math.max(0, Math.min(1, bp.getY(i)))) ** 1.6;
      bc[i * 3] = bc[i * 3 + 1] = bc[i * 3 + 2] = c;
    }
    this.beam.setAttribute('color', new THREE.BufferAttribute(bc, 3));
  }
}

// ---------------------------------------------------------------- bolts

const BOLT_POINTS = 13;

/** Instanced lightning: core + halo segments, per-bolt instance colour. */
export class BoltBatch {
  readonly core: THREE.InstancedMesh;
  readonly halo: THREE.InstancedMesh;
  private count = 0;
  private readonly capacity: number;
  private readonly dummy = new THREE.Object3D();
  private readonly dir = new THREE.Vector3();
  private readonly color = new THREE.Color();
  private readonly haloColor = new THREE.Color();
  private readonly points = new Float32Array(BOLT_POINTS * 3);

  constructor(root: THREE.Group, res: KitResources, geo: KitGeometry, capacity: number) {
    this.capacity = capacity;
    this.core = new THREE.InstancedMesh(geo.segment, res.glow(0xffffff, 0.95), capacity);
    this.halo = new THREE.InstancedMesh(geo.segment, res.glow(0xffffff, 0.32), capacity);
    for (const mesh of [this.core, this.halo]) {
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      for (let i = 0; i < capacity; i++) mesh.setColorAt(i, this.color.setRGB(1, 1, 1));
      mesh.instanceColor?.setUsage(THREE.DynamicDrawUsage);
      mesh.renderOrder = floorVfxRenderOrder('encounter', 23);
      mesh.count = 0;
      root.add(mesh);
    }
    this.core.name = 'rift-kit-bolt-core';
    this.halo.name = 'rift-kit-bolt-halo';
  }

  begin(): void {
    this.count = 0;
  }

  /** One jagged bolt a to b. `alpha` scales its brightness (instance colour). */
  bolt(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    seed: number,
    bucket: number,
    color: number,
    width: number,
    alpha: number,
    amplitude: number,
    forks: boolean,
  ): void {
    if (alpha <= 0.001) return;
    const p = riftKitBoltPointsInto(ax, ay, az, bx, by, bz, seed, bucket, amplitude, this.points);
    this.haloColor.setHex(color).multiplyScalar(alpha);
    this.color
      .setHex(color)
      .lerp(WHITE, 0.65)
      .multiplyScalar(alpha * 1.3);
    for (let i = 1; i < BOLT_POINTS; i++) {
      const a = (i - 1) * 3;
      const b = i * 3;
      this.segment(p[a], p[a + 1], p[a + 2], p[b], p[b + 1], p[b + 2], width);
      if (forks && i % 4 === 2) {
        const fx = Math.sin(seed * 3.1 + i * 7.7 + bucket) * amplitude * 2.2;
        const fz = Math.cos(seed * 1.7 + i * 5.3 - bucket) * amplitude * 2.2;
        this.segment(
          p[b],
          p[b + 1],
          p[b + 2],
          p[b] + fx,
          p[b + 1] - amplitude * 1.4,
          p[b + 2] + fz,
          width * 0.55,
        );
      }
    }
  }

  private segment(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    width: number,
  ): void {
    if (this.count >= this.capacity) return;
    this.dir.set(bx - ax, by - ay, bz - az);
    const length = this.dir.length();
    if (length < 1e-4) return;
    this.dummy.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    this.dummy.quaternion.setFromUnitVectors(KIT_UP, this.dir.multiplyScalar(1 / length));
    this.dummy.scale.set(width, length, width);
    this.dummy.updateMatrix();
    this.core.setMatrixAt(this.count, this.dummy.matrix);
    this.core.setColorAt(this.count, this.color);
    this.dummy.scale.set(width * 3.5, length, width * 3.5);
    this.dummy.updateMatrix();
    this.halo.setMatrixAt(this.count, this.dummy.matrix);
    this.halo.setColorAt(this.count, this.haloColor);
    this.count++;
  }

  /** A pre-planned polyline (`count` xyz points in `p`, e.g. a
   *  riftKitArcInto arc) drawn as core + halo segments; `taper` narrows it
   *  toward its far end (0 none, 1 to a point), so a branch fades to a tip. */
  strand(
    p: Float32Array,
    count: number,
    color: number,
    width: number,
    alpha: number,
    taper = 0,
  ): void {
    if (alpha <= 0.001 || count < 2) return;
    this.haloColor.setHex(color).multiplyScalar(alpha);
    this.color
      .setHex(color)
      .lerp(WHITE, 0.65)
      .multiplyScalar(alpha * 1.3);
    for (let i = 1; i < count; i++) {
      const a = (i - 1) * 3;
      const b = i * 3;
      const w = width * (1 - taper * ((i - 0.5) / count));
      this.segment(p[a], p[a + 1], p[a + 2], p[b], p[b + 1], p[b + 2], w);
    }
  }

  end(): void {
    this.core.count = this.count;
    this.halo.count = this.count;
    this.core.visible = this.halo.visible = this.count > 0;
    if (this.count === 0) return;
    this.core.instanceMatrix.needsUpdate = true;
    this.halo.instanceMatrix.needsUpdate = true;
    if (this.core.instanceColor) this.core.instanceColor.needsUpdate = true;
    if (this.halo.instanceColor) this.halo.instanceColor.needsUpdate = true;
  }
}

const WHITE = new THREE.Color(1, 1, 1);

// ---------------------------------------------------------------- bursts

/** Instanced shard/spark particles with simple ballistic motion. */
export class BurstPool {
  readonly mesh: THREE.InstancedMesh;
  private readonly capacity: number;
  private readonly pos: Float32Array;
  private readonly vel: Float32Array;
  private readonly life: Float32Array;
  private readonly maxLife: Float32Array;
  private readonly size: Float32Array;
  private readonly gravity: Float32Array;
  private readonly spin: Float32Array;
  private readonly rgb: Float32Array;
  private cursor = 0;
  private live = 0;
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();

  constructor(
    root: THREE.Group,
    res: KitResources,
    geometry: THREE.BufferGeometry,
    capacity: number,
    name: string,
    private readonly seed: number,
    material: THREE.Material = res.glow(0xffffff, 1),
  ) {
    this.capacity = capacity;
    this.pos = new Float32Array(capacity * 3);
    this.vel = new Float32Array(capacity * 3);
    this.life = new Float32Array(capacity);
    this.maxLife = new Float32Array(capacity);
    this.size = new Float32Array(capacity);
    this.gravity = new Float32Array(capacity);
    this.spin = new Float32Array(capacity);
    this.rgb = new Float32Array(capacity * 3);
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.name = name;
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < capacity; i++) {
      this.mesh.setColorAt(i, this.color.setRGB(0, 0, 0));
      this.dummy.scale.setScalar(0);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceColor?.setUsage(THREE.DynamicDrawUsage);
    this.mesh.renderOrder = floorVfxRenderOrder('encounter', 22);
    this.mesh.visible = false;
    root.add(this.mesh);
  }

  /** A deterministic pseudo-random in [0, 1) (render-side; never Math.random). */
  private rnd(i: number): number {
    const s = Math.sin(i * 12.9898 + this.seed * 78.233) * 43758.5453;
    return s - Math.floor(s);
  }

  /** Emit `count` particles from (x, y, z): `speed` outward, `up` vertical
   *  bias, `spread` horizontal start jitter. */
  emit(
    x: number,
    y: number,
    z: number,
    count: number,
    speed: number,
    up: number,
    color: number,
    life: number,
    size: number,
    gravity: number,
    spread = 0.3,
  ): void {
    this.color.setHex(color);
    for (let n = 0; n < count; n++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.capacity;
      const k = i * 7 + n * 13 + this.live;
      const angle = this.rnd(k) * Math.PI * 2;
      const r = this.rnd(k + 1);
      const s = speed * (0.45 + 0.55 * this.rnd(k + 2));
      const o = i * 3;
      this.pos[o] = x + Math.cos(angle) * spread * r;
      this.pos[o + 1] = y;
      this.pos[o + 2] = z + Math.sin(angle) * spread * r;
      this.vel[o] = Math.cos(angle) * s;
      this.vel[o + 1] = up * (0.5 + this.rnd(k + 3));
      this.vel[o + 2] = Math.sin(angle) * s;
      this.maxLife[i] = life * (0.6 + 0.4 * this.rnd(k + 4));
      this.life[i] = this.maxLife[i];
      this.size[i] = size * (0.55 + 0.6 * this.rnd(k + 5));
      this.gravity[i] = gravity;
      this.spin[i] = (this.rnd(k + 6) - 0.5) * 14;
      this.rgb[o] = this.color.r;
      this.rgb[o + 1] = this.color.g;
      this.rgb[o + 2] = this.color.b;
    }
    this.live += count;
  }

  update(dt: number): void {
    if (this.live <= 0) {
      this.mesh.visible = false;
      return;
    }
    let alive = 0;
    for (let i = 0; i < this.capacity; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const o = i * 3;
      if (this.life[i] <= 0) {
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      alive++;
      this.vel[o + 1] -= this.gravity[i] * dt;
      this.vel[o] *= 1 - Math.min(1, dt * 1.2);
      this.vel[o + 2] *= 1 - Math.min(1, dt * 1.2);
      this.pos[o] += this.vel[o] * dt;
      this.pos[o + 1] += this.vel[o + 1] * dt;
      this.pos[o + 2] += this.vel[o + 2] * dt;
      const t = this.life[i] / this.maxLife[i];
      const s = this.size[i] * (0.35 + 0.65 * t);
      this.dummy.position.set(this.pos[o], this.pos[o + 1], this.pos[o + 2]);
      this.dummy.rotation.set(this.spin[i] * t, this.spin[i] * 0.7 * t, 0);
      this.dummy.scale.setScalar(s);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      const k = t * 1.6;
      this.mesh.setColorAt(
        i,
        this.color.setRGB(this.rgb[o] * k, this.rgb[o + 1] * k, this.rgb[o + 2] * k),
      );
    }
    this.live = alive;
    this.mesh.visible = alive > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- one-shots

interface OneShot {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  life: number;
  maxLife: number;
  r0: number;
  r1: number;
  h: number;
  opacity: number;
}

/** A fixed set of one-shot meshes that grow from r0 to r1 and fade. */
class OneShotPool {
  private readonly slots: OneShot[] = [];
  private cursor = 0;

  constructor(
    root: THREE.Group,
    res: KitResources,
    geometry: THREE.BufferGeometry,
    count: number,
    name: string,
    step: number,
    private readonly kind: 'ring' | 'flash' | 'column',
  ) {
    for (let i = 0; i < count; i++) {
      // A flash is a ball of light (soft to its rim); a shock ring a wave with
      // a bright leading edge and a column a pillar bright at its foot (both
      // vertex gradients): never a flat bubble, band or tube.
      const material = kind === 'flash' ? res.softGlow(0xffffff, 0) : res.gradient(0);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = `${name}-${i}`;
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = floorVfxRenderOrder('encounter', step);
      root.add(mesh);
      this.slots.push({ mesh, life: 0, maxLife: 1, r0: 0, r1: 1, h: 1, opacity: 1 });
    }
  }

  spawn(
    x: number,
    y: number,
    z: number,
    r0: number,
    r1: number,
    life: number,
    color: number,
    opacity: number,
    height = 1,
  ): void {
    const slot = this.slots[this.cursor];
    this.cursor = (this.cursor + 1) % this.slots.length;
    slot.mesh.position.set(x, y, z);
    slot.mesh.material.color.setHex(color);
    slot.mesh.material.opacity = opacity;
    slot.mesh.visible = true;
    slot.life = slot.maxLife = Math.max(0.05, life);
    slot.r0 = r0;
    slot.r1 = r1;
    slot.h = height;
    slot.opacity = opacity;
    this.pose(slot, 0);
  }

  private pose(slot: OneShot, p: number): void {
    const ease = 1 - (1 - p) * (1 - p) * (1 - p);
    const r = slot.r0 + (slot.r1 - slot.r0) * ease;
    if (this.kind === 'column') slot.mesh.scale.set(r, slot.h * (0.6 + 0.4 * ease), r);
    else if (this.kind === 'ring') slot.mesh.scale.set(r, 1, r);
    else slot.mesh.scale.setScalar(r);
  }

  update(dt: number): void {
    for (const slot of this.slots) {
      if (slot.life <= 0) continue;
      slot.life -= dt;
      if (slot.life <= 0) {
        slot.mesh.visible = false;
        continue;
      }
      const p = 1 - slot.life / slot.maxLife;
      this.pose(slot, p);
      const fade = this.kind === 'flash' ? (1 - p) ** 2 : 1 - p * p;
      slot.mesh.material.opacity = slot.opacity * fade;
    }
  }
}

export class RingPool extends OneShotPool {
  constructor(root: THREE.Group, res: KitResources, geo: KitGeometry, count: number) {
    super(root, res, geo.shockRing, count, 'rift-kit-shock-ring', 14, 'ring');
  }
}

export class FlashPool extends OneShotPool {
  constructor(root: THREE.Group, res: KitResources, geo: KitGeometry, count: number) {
    super(root, res, geo.sphere, count, 'rift-kit-flash', 21, 'flash');
  }
}

export class ColumnPool extends OneShotPool {
  constructor(root: THREE.Group, res: KitResources, geo: KitGeometry, count: number) {
    super(root, res, geo.beam, count, 'rift-kit-column', 20, 'column');
  }
}

// ---------------------------------------------------------------- edges

/** Phase-entry detection keyed by effect: true on the first frame a key is
 *  seen in a phase (a one-shot burst fires there). Keys not seen in a frame
 *  are dropped at end(). */
export class PhaseEdges {
  private readonly phases = new Map<number, string>();
  private readonly stamps = new Map<number, number>();
  private frame = 0;

  begin(): void {
    this.frame++;
  }

  enter(key: number, phase: string): boolean {
    this.stamps.set(key, this.frame);
    if (this.phases.get(key) === phase) return false;
    this.phases.set(key, phase);
    return true;
  }

  end(): void {
    for (const [key, stamp] of this.stamps) {
      if (stamp === this.frame) continue;
      this.stamps.delete(key);
      this.phases.delete(key);
    }
  }

  clear(): void {
    this.phases.clear();
    this.stamps.clear();
  }
}

// ---------------------------------------------------------------- anchors

/** A smoothed world anchor for one entity. */
export interface KitAnchor {
  x: number;
  y: number;
  z: number;
  /** Approximate body height (feet to crown) in yards. */
  height: number;
  /** False when the entity is gone or dead this frame. */
  live: boolean;
  /** The entity's facing (radians, atan2(dx, dz)), unsmoothed. */
  facing: number;
}

const ANCHOR_POOL = 24;
const BODY_HEIGHT = 2.1;

/** Where the renderer DRAWS a body this frame, on the x/z plane plus y: the
 *  entity loop's own pose (renderer.ts entityRenderPose: prevPos to pos by
 *  the per-entity net clock, remoteEntityAlpha). Online, a body that jumped
 *  (a blink or a charge puts it somewhere new) glides there and can rest up
 *  to the extrapolation cap past its wire position until its next record;
 *  an effect pinned to the raw `pos` then sat on empty floor beside him.
 *  Offline (no net clock) it is the sim position. */
export function riftKitDrawnPosInto(
  out: { x: number; y: number; z: number },
  e: {
    pos: { x: number; y: number; z: number };
    prevPos: { x: number; y: number; z: number };
    netUpdatedAt?: number;
    netInterval?: number;
  },
  nowMs: number,
): { x: number; y: number; z: number } {
  if (e.netUpdatedAt === undefined || !e.prevPos) {
    out.x = e.pos.x;
    out.y = e.pos.y;
    out.z = e.pos.z;
    return out;
  }
  const a = remoteEntityAlpha(nowMs, e.netUpdatedAt, e.netInterval, 1);
  out.x = e.prevPos.x + (e.pos.x - e.prevPos.x) * a;
  out.y = e.prevPos.y + (e.pos.y - e.prevPos.y) * a;
  out.z = e.prevPos.z + (e.pos.z - e.prevPos.z) * a;
  return out;
}

/** Reads entity positions off IWorld once per frame and smooths them, so an
 *  effect pinned to a body glides instead of stepping at the 20 Hz sim rate
 *  (a jump of over 6 yd is a teleport and snaps). It follows where the body is
 *  DRAWN (riftKitDrawnPosInto), never just the wire position. Fixed record
 *  pool. */
export class KitAnchors {
  private readonly byId = new Map<number, KitAnchor>();
  private readonly free: KitAnchor[] = [];
  private readonly touched = new Set<number>();
  private readonly drawn = { x: 0, y: 0, z: 0 };
  private dt = 0;
  private nowMs = 0;

  constructor(
    private readonly world: IWorld | undefined,
    private readonly clock: () => number = () => performance.now(),
    /** The renderer's floor sampler. A body's wire y can sit under the floor it
     *  is drawn on (a raised tier the sim's y does not carry, or a y left stale
     *  while a charge moves only x and z), so an anchor never sits below it. */
    private readonly ground?: (x: number, z: number) => number,
  ) {
    for (let i = 0; i < ANCHOR_POOL; i++) {
      this.free.push({ x: 0, y: 0, z: 0, height: BODY_HEIGHT, live: false, facing: 0 });
    }
  }

  beginFrame(dt: number): void {
    this.dt = dt;
    this.nowMs = this.clock();
    this.touched.clear();
  }

  /** The anchor for `id`, refreshed once per frame (null when unknown). */
  get(id: number): KitAnchor | null {
    const entity = this.world?.entities.get(id);
    let anchor = this.byId.get(id);
    if (!entity) {
      // Keep the last known spot while an effect still asks for it (a copy
      // the sim already removed still shatters where it stood).
      if (!anchor) return null;
      anchor.live = false;
      this.touched.add(id);
      return anchor;
    }
    if (!anchor) {
      anchor = this.free.pop();
      if (!anchor) return null;
      const p = riftKitDrawnPosInto(this.drawn, entity, this.nowMs);
      anchor.x = p.x;
      anchor.y = p.y;
      anchor.z = p.z;
      this.floorClamp(anchor);
      this.byId.set(id, anchor);
      this.touched.add(id);
    }
    if (!this.touched.has(id)) {
      this.touched.add(id);
      const p = riftKitDrawnPosInto(this.drawn, entity, this.nowMs);
      const dx = p.x - anchor.x;
      const dz = p.z - anchor.z;
      const blend = dx * dx + dz * dz > 36 || this.dt <= 0 ? 1 : 1 - Math.exp(-18 * this.dt);
      anchor.x += dx * blend;
      anchor.y += (p.y - anchor.y) * blend;
      anchor.z += dz * blend;
      this.floorClamp(anchor);
    }
    anchor.height = BODY_HEIGHT * (entity.scale > 0 ? entity.scale : 1);
    anchor.live = !entity.dead;
    anchor.facing = Number.isFinite(entity.facing) ? entity.facing : 0;
    return anchor;
  }

  private floorClamp(anchor: KitAnchor): void {
    if (!this.ground) return;
    const floor = this.ground(anchor.x, anchor.z);
    if (Number.isFinite(floor) && floor > anchor.y) anchor.y = floor;
  }

  /** The local player's anchor (null without a world or a player). */
  self(): KitAnchor | null {
    const id = this.world?.playerId;
    return id === undefined ? null : this.get(id);
  }

  /** Release anchors not read this frame (call after every painter ran). */
  endFrame(): void {
    for (const [id, anchor] of this.byId) {
      if (this.touched.has(id)) continue;
      this.byId.delete(id);
      this.free.push(anchor);
    }
  }
}

// ---------------------------------------------------------------- context

/** What every kit painter borrows from the coordinator. */
export interface KitFx {
  readonly res: KitResources;
  readonly geo: KitGeometry;
  readonly bolts: BoltBatch;
  /** Small glowing sparks and motes. */
  readonly sparks: BurstPool;
  /** Crystal shards (void glass, stone chips, spray). */
  readonly shards: BurstPool;
  /** Dark normal-blended spikes (abyssal ink). */
  readonly ink: BurstPool;
  /** Soft normal-blended puffs (landing dust, bone dust, smoke). */
  readonly dust: BurstPool;
  readonly rings: RingPool;
  readonly flashes: FlashPool;
  readonly columns: ColumnPool;
  readonly anchors: KitAnchors;
  /** Where bodies are DRAWN on the floor (a model can stand off its entity
   *  point): for rings that must sit under a body. */
  readonly bodies: RiftKitBodyFootprints;
  readonly groundY: (x: number, z: number) => number;
  /** True on the low preset: garnish is thinned (never a required read). */
  readonly low: boolean;
  /** Cosmetic particle count multiplier for the preset. */
  readonly particleScale: number;
  readonly shake: (amount: number) => void;
  /** Render clock (seconds) and the reduced-motion flag, set per frame. */
  time: number;
  calm: boolean;
}

/** A cosmetic particle count thinned for the preset (at least one). */
export function kitCount(fx: KitFx, n: number): number {
  return Math.max(1, Math.round(n * fx.particleScale));
}
