// One batch for every visible Riftwalk. Vertex alpha lets the Onyx facets stay
// dark while the refracting edges bloom. No per-gem material, texture, light,
// or history buffer: even the ribbons are sampled analytically.
import * as THREE from 'three';
import { RIFTWALK_CAST_ID, type SimEvent } from '../sim/types';
import { floorVfxRenderOrder } from './floor_vfx_layer';
import { attachSceneGroupGated } from './gated_scene_attach';
import { GFX } from './gfx';
import { tagVfxSubtree } from './renderer_diagnostics';
import {
  type Crystal,
  RIFTWALK_ARRIVAL_SECONDS,
  RiftwalkPose,
  riftwalkCrystals,
  riftwalkTrailSegments,
} from './riftwalk_core';
import { spellEffectsEnabled } from './spell_effects_switch';
import type { VfxAnchorResolver } from './vfx_anchor';

const CAPACITY = 12;
const SIDES = 32;
const TAU = Math.PI * 2;
const STRIDE = 7;
// Per segment: floor lip, violet skirt, aperture and luminous rim. Per
// crystal: eight facets, ten ribbon sections, two crossed flares and four sparks.
// The last term reserves the four spiral arms of the aperture.
const VERTICES = SIDES * 24 + 4 * (24 + 60 + 12 + 24) + 4 * 12 * 6;
const VIOLET = 0x8336e8;
const RIM = 0xe0b9ff;

interface Ceremony {
  entity: number;
  arrival: boolean;
  x: number;
  y: number;
  z: number;
  dx: number;
  dz: number;
  placed: boolean;
  duration: number;
  elapsed: number;
  gems: Crystal[];
}

export class RiftwalkVfx {
  private readonly root = new THREE.Group();
  private readonly geometry = new THREE.BufferGeometry();
  private readonly buffer = new THREE.InterleavedBuffer(
    new Float32Array(CAPACITY * VERTICES * STRIDE),
    STRIDE,
  ).setUsage(THREE.DynamicDrawUsage);
  private readonly material = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  private readonly mesh = new THREE.Mesh(this.geometry, this.material);
  private readonly events: Ceremony[] = [];
  private readonly pose = new RiftwalkPose();
  private readonly at = new THREE.Vector3();
  private readonly start = new THREE.Vector3();
  private readonly end = new THREE.Vector3();
  private readonly deltaA = new THREE.Vector3();
  private readonly deltaB = new THREE.Vector3();
  private readonly tint = new THREE.Color();
  private used = 0;
  private disposed = false;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly anchor: VfxAnchorResolver,
    private readonly ground: (x: number, z: number) => number,
    private readonly gate?: (root: THREE.Object3D) => Promise<unknown>,
  ) {
    this.geometry.setAttribute('position', new THREE.InterleavedBufferAttribute(this.buffer, 3, 0));
    this.geometry.setAttribute('color', new THREE.InterleavedBufferAttribute(this.buffer, 4, 3));
    this.geometry.setDrawRange(0, 0);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = floorVfxRenderOrder('player', 2);
    this.root.name = 'riftwalk';
    this.root.add(this.mesh);
    tagVfxSubtree(this.root);
    this.onContextRestored();
  }

  onContextRestored(): void {
    if (this.disposed) return;
    attachSceneGroupGated(this.scene, this.root, this.gate, () => this.disposed).catch(() => {
      // The owner was disposed with the link still pending.
    });
  }

  handleEvent(ev: SimEvent): void {
    if (this.disposed) return;
    if (ev.type === 'castStop' || ev.type === 'riftwalkArrival' || ev.type === 'castStart') {
      for (let i = this.events.length - 1; i >= 0; i--) {
        const event = this.events[i];
        // The server can send the arrival before it closes the cast bar.
        if (ev.entityId === event.entity && (!event.arrival || ev.type === 'riftwalkArrival'))
          this.events.splice(i, 1);
      }
      if (ev.type === 'castStop' || !spellEffectsEnabled()) return;
      if (ev.type === 'castStart' && ev.ability !== RIFTWALK_CAST_ID) return;
      if (this.events.length === CAPACITY) this.events.shift();
      this.events.push({
        entity: ev.entityId,
        arrival: ev.type === 'riftwalkArrival',
        x: ev.type === 'riftwalkArrival' ? ev.x : 0,
        z: ev.type === 'riftwalkArrival' ? ev.z : 0,
        y: 0,
        dx: 0,
        dz: 0,
        placed: false,
        elapsed: 0,
        duration: ev.type === 'riftwalkArrival' ? RIFTWALK_ARRIVAL_SECONDS : ev.time,
        gems: riftwalkCrystals(ev.riftGems ?? []),
      });
    }
  }

  update(dt: number, still: boolean): void {
    if (!this.events.length && !this.mesh.visible) return;
    if (!spellEffectsEnabled()) {
      this.clear();
      return;
    }
    this.used = 0;
    const lite = GFX.effectsTier === 'low';
    for (let i = this.events.length - 1; i >= 0; i--) {
      const e = this.events[i];
      e.elapsed += dt;
      if (e.elapsed >= e.duration || !this.place(e)) {
        this.events.splice(i, 1);
        continue;
      }
      this.pose.set(e.elapsed / e.duration, e.arrival, still);
      this.fracture(e, lite || still);
      for (let j = 0; j < e.gems.length; j++) {
        this.crystal(e, e.gems[j], j, lite, still);
      }
    }
    this.mesh.visible = this.used > 0;
    this.geometry.setDrawRange(0, this.used);
    if (this.used) {
      this.buffer.clearUpdateRanges();
      this.buffer.addUpdateRange(0, this.used * STRIDE);
      this.buffer.needsUpdate = true;
    }
  }

  // A stationary caster needs just four ground readings ONCE, to fit the
  // tiny lip to the slope. Keep the real foot height on a bridge or ledge.
  private place(e: Ceremony): boolean {
    if (!e.arrival) {
      const p = this.anchor(e.entity, 0, this.at);
      if (!p) return false;
      e.x = p.x;
      e.y = p.y;
      e.z = p.z;
    }
    if (!e.placed) {
      const { x, z } = e;
      if (e.arrival) e.y = this.ground(x, z);
      const dx = (this.ground(x + 1, z) - this.ground(x - 1, z)) / 2;
      const dz = (this.ground(x, z + 1) - this.ground(x, z - 1)) / 2;
      e.dx = Math.abs(dx) < 0.8 ? dx : 0;
      e.dz = Math.abs(dz) < 0.8 ? dz : 0;
      e.placed = true;
    }
    return true;
  }

  private vertex(x: number, y: number, z: number, light: number, opacity: number): void {
    const a = this.buffer.array;
    let n = this.used++ * STRIDE;
    a[n++] = x;
    a[n++] = y;
    a[n++] = z;
    a[n++] = this.tint.r * light;
    a[n++] = this.tint.g * light;
    a[n++] = this.tint.b * light;
    a[n] = opacity;
  }

  // An outer edge and two offsets to its inner edge. Use different offsets
  // to keep adjacent strips joined around corners and on tapering trails.
  private strip(light: number, alpha: number, inner: number, da: THREE.Vector3, db = da): void {
    const { start: a, end: b } = this;
    this.vertex(a.x, a.y, a.z, light, alpha);
    this.vertex(b.x, b.y, b.z, light, alpha);
    this.vertex(a.x + da.x, a.y + da.y, a.z + da.z, light, inner);
    this.vertex(b.x, b.y, b.z, light, alpha);
    this.vertex(b.x + db.x, b.y + db.y, b.z + db.z, light, inner);
    this.vertex(a.x + da.x, a.y + da.y, a.z + da.z, light, inner);
  }

  private fracture(e: Ceremony, lite: boolean): void {
    const { ring, opacity, portal, angle } = this.pose;
    const steps = SIDES;
    const radius = e.arrival ? 0.82 : 1.12;
    let px = radius,
      pz = 0;
    for (let j = 1; j <= steps; j++) {
      const a = (j * TAU) / steps;
      const r = radius * (1 + 0.065 * Math.sin(a * 11) + 0.045 * Math.sin(a * 5));
      const x = r * Math.cos(a),
        z = r * Math.sin(a);
      const y = e.y + 0.075 + (x * e.dx + z * e.dz);
      const py = e.y + 0.075 + (px * e.dx + pz * e.dz);
      this.start.set(e.x + px, py, e.z + pz);
      this.end.set(e.x + x, y, e.z + z);
      if (j <= steps * ring) {
        this.tint.setHex(VIOLET);
        this.deltaA.set(-px, e.y + 0.075 - py, -pz);
        this.deltaB.set(-x, e.y + 0.075 - y, -z);
        this.strip(
          2.4,
          0.96 * opacity,
          0,
          this.deltaA.multiplyScalar(0.44),
          this.deltaB.multiplyScalar(0.44),
        );
        this.tint.setHex(RIM);
        this.strip(
          1.75,
          opacity,
          0.3 * opacity,
          this.deltaA.multiplyScalar(0.085),
          this.deltaB.multiplyScalar(0.085),
        );
      }
      if (portal > 0) {
        // A luminous, torn funnel rises up around the caster.
        const h = portal * (2.26 + 0.19 * Math.sin(a * 5 + angle));
        const ph = portal * (2.26 + 0.19 * Math.sin((a - TAU / steps) * 5 + angle));
        this.tint.setHex(VIOLET);
        this.deltaA.set(-0.85 * px, ph, -0.85 * pz);
        this.deltaB.set(-0.85 * x, h, -0.85 * z);
        this.strip(1.5, portal * 0.67, 0, this.deltaA, this.deltaB);
        this.tint.setHex(0x200948);
        this.deltaA.set(-px, 0.1 - py + e.y, -pz);
        this.deltaB.set(-x, 0.1 - y + e.y, -z);
        this.strip(1, 0, portal, this.deltaA, this.deltaB);
      }
      px = x;
      pz = z;
    }
    // Four tapered streams mark the torn aperture. They wind up from the
    // floor, climb past the stones, then close over the caster.
    if (lite || portal <= 0) return;
    for (let arm = 0; arm < 4; arm++) {
      const theta = (arm * TAU) / 4 + angle;
      this.tint.setHex(arm % 2 ? VIOLET : RIM);
      this.start.set(e.x + radius * Math.cos(theta), e.y, e.z + radius * Math.sin(theta));
      for (let step = 1; step <= 12; step++) {
        const t = step / 12;
        const a = theta + t * 5;
        const r = radius * (1 - t * t);
        this.end.set(e.x + Math.cos(a) * r, e.y + t * 2.4 * portal, e.z + Math.sin(a) * r);
        this.strip(2.5, portal * Math.sin(t * Math.PI), 0, this.deltaA.set(0, -0.12, 0));
        this.start.copy(this.end);
      }
    }
  }

  private crystal(e: Ceremony, gem: Crystal, index: number, lite: boolean, still: boolean): void {
    const { radius, angle, height, scale, opacity } = this.pose;
    if (scale <= 0) return;
    const a = (TAU * index) / e.gems.length + angle;
    const x = e.x + radius * Math.cos(a);
    const z = e.z + radius * Math.sin(a);
    const y = e.y + height + 0.14 * Math.sin(a * 1.5);
    const size = (0.105 + 0.009 * gem.tier) * scale;
    const glow = 1 + 0.16 * gem.tier;
    const trail = angle > 0 ? riftwalkTrailSegments(gem.tier, lite, still) : 0;
    this.tint.setHex(gem.edge);
    this.start.set(x, y, z);
    for (let i = 1; i <= trail; i++) {
      const t = i / trail;
      const b = a - t * Math.min(angle, 0.18 * (gem.tier - 1));
      this.end.set(
        e.x + radius * Math.cos(b),
        e.y + height + 0.14 * Math.sin(b * 1.5),
        e.z + radius * Math.sin(b),
      );
      this.deltaA.set(0, -size * (1 - t + 1 / trail), 0);
      this.deltaB.set(0, -size * (1 - t), 0);
      this.strip(glow, (1 - t) * opacity, 0, this.deltaA, this.deltaB);
      this.start.copy(this.end);
    }
    // Four asymmetric faces above and below a spinning square girdle.
    for (let i = 0; i < 4; i++) {
      const b = a * 2 + (i * TAU) / 4;
      const dx = size * Math.cos(b),
        dz = size * Math.sin(b);
      const light = glow * (i % 2 ? 0.48 : 1);
      this.tint.setHex(gem.color);
      this.vertex(x + dx, y, z + dz, light, opacity);
      this.vertex(x - dz, y, z + dx, light * 0.66, opacity);
      this.tint.setHex(gem.edge);
      this.vertex(x, y + size * 1.45, z, gem.color === gem.edge ? glow * 2 : 0.53, opacity);
      this.tint.setHex(gem.color);
      this.vertex(x - dz, y, z + dx, light, opacity);
      this.vertex(x + dx, y, z + dz, light, opacity);
      this.vertex(x, y - size * 1.7, z, light * 0.3, opacity);
    }
    if (gem.tier >= 4 && !lite && !still) {
      // Flecks split off the stone as small rising diamonds. Absolute phase
      // keeps them stable at low frame rates without persistent particles.
      const count = gem.tier === 6 ? 4 : gem.tier - 3;
      this.tint.setHex(gem.edge);
      for (let i = 0; i < count; i++) {
        const phase = (e.elapsed * 1.35 + i / count) % 1;
        const b = a + (TAU * i) / count;
        const u = x + Math.cos(b) * size * (0.9 + phase);
        const w = z + Math.sin(b) * size * (0.9 + phase);
        const v = y + size * (3 * phase - 1);
        const d = Math.sin(phase * Math.PI) * size * 0.18;
        this.vertex(u, v - d * 2, w, 3, opacity);
        this.vertex(u - d, v, w, 2, opacity);
        this.vertex(u + d, v, w, 2, opacity);
        this.vertex(u, v + d * 2, w, 3, opacity);
        this.vertex(u, v, w - d, 2, opacity);
        this.vertex(u, v, w + d, 2, opacity);
      }
      const sparkle = 0.5 + 0.5 * Math.cos(a * 4 + e.elapsed * 3);
      const length = size * (gem.tier === 6 ? 2.3 : 1.4);
      for (let i = 0; i < 2; i++) {
        const dx = i === 0 ? length : 0,
          dz = i === 0 ? 0 : length;
        this.start.set(x - dx, y, z - dz);
        this.end.set(x + dx, y, z + dz);
        this.strip(glow * 2, sparkle * opacity, 0, this.deltaA.set(0, 0.035, 0));
      }
    }
  }

  clear(): void {
    this.events.length = 0;
    this.geometry.setDrawRange(0, 0);
    this.mesh.visible = false;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clear();
    this.root.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}
