// Kaelvyr's frozen floor (ranked-rift frost kit; rift_kit_frost_fx.ts drives
// it): the Quench Guardian's frost-crawl approach (smith_heart_fx
// quench_telegraph_glsl.ts) rebuilt small on the kit's pooled toolkit.
// - Frost decals: one unit quad per slot drawn with ONE shader program (a
//   ShaderMaterial per slot for its own uniforms, the same program key): the
//   mark's floor frozen into glacier plates with fracture spokes out of the
//   source, a ragged crystallising front racing to the edge with the cast,
//   teeth of ice standing on every edge pointing inward and a crisp white rim
//   (the exact reach). A cone clips to its sector, a nova is the full disc.
//   After the hit the same decal lingers frozen (RIFT_KIT_FROST_LINGER_SEC).
// - Ice spikes: one instanced six-sided blade (deep at the root, pale at the
//   tip) erupting across the struck shape, rolling outward, then sinking.
//
// Built ONCE at construction under the kit's compile gate (every slot and the
// spike batch are present, hidden, when the gate compiles the root): per frame
// only uniforms, transforms and instance matrices change. Pure planning:
// rift_kit_frost_floor_core.ts.

import * as THREE from 'three';
import { floorVfxRenderOrder } from './floor_vfx_layer';
import {
  RIFT_KIT_FROST_LINGER_SEC,
  type RiftKitFrostLinger,
  type RiftKitIceSpike,
  riftKitFrostLingerInto,
  riftKitIceSpikeCount,
  riftKitIceSpikeInto,
  riftKitIceSpikeRise,
} from './rift_kit_frost_floor_core';
import type { KitFx } from './rift_kit_fx_kit';

const DECAL_SLOTS = 12;
const LINGER_SLOTS = 8;
const SPIKE_CAPACITY = 160;

const FROST_VERT = /* glsl */ `
varying vec2 vL;
void main() {
  vL = position.xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FROST_FRAG = /* glsl */ `
uniform float uHalfArc;
uniform float uRadius;
uniform float uFill;
uniform float uAlpha;
uniform float uUrgent;
uniform float uSeed;
uniform float uTime;
uniform float uFrozen;
uniform float uFlash;
uniform float uDetail;
uniform vec3 uTint;
varying vec2 vL;

float hh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hh(i), hh(i + vec2(1.0, 0.0)), f.x), mix(hh(i + vec2(0.0, 1.0)), hh(i + 1.0), f.x), f.y);
}
// Cell net: x = distance to the nearest plate seam, y = the plate's own shade.
vec2 cellNet(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float d1 = 8.0;
  float d2 = 8.0;
  float id = 0.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = vec2(hh(i + g), hh(i + g + 17.3));
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; id = hh(i + g + 5.1); }
      else if (d < d2) { d2 = d; }
    }
  }
  return vec2(sqrt(d2) - sqrt(d1), id);
}

void main() {
  float r = length(vL);
  if (r > 1.0) discard;
  float ang = atan(vL.x, vL.y);
  float sector = uHalfArc - abs(ang);
  bool cone = uHalfArc < 3.1;
  if (cone && sector < 0.0) discard;
  float edgeArc = (1.0 - r) * uRadius;
  float edgeSide = cone ? sector * max(r, 0.02) * uRadius : 1e3;
  float edge = min(edgeArc, edgeSide);
  vec2 wp = vL * uRadius;
  // The crystallising front: ragged, racing out with the cast.
  float jag = (vn(wp * 1.1 + uSeed) - 0.5) * 0.9 + (vn(wp * 3.1 + uSeed * 2.0) - 0.5) * 0.3;
  float fillYards = uFill * uRadius;
  float ahead = r * uRadius + jag - fillYards;
  float swept = 1.0 - smoothstep(-0.15, 0.15, ahead);
  // Glacier plates and their seams.
  vec2 plate = cellNet(wp * 0.62 + vec2(uSeed, 2.7));
  float seam = 1.0 - smoothstep(0.0, 0.07, plate.x);
  // Fracture spokes out of the source.
  float spokes = 9.0;
  float aw = ang + (vn(vec2(r * 4.0, uSeed)) - 0.5) * 0.35;
  float sp = aw * spokes / 6.2832 + uSeed;
  float dArc = abs(fract(sp) - 0.5) * r * uRadius * 6.2832 / spokes;
  float spoke = (1.0 - smoothstep(0.03, 0.09, dArc)) * smoothstep(0.08, 0.3, r);
  // Teeth of ice on every edge, points inward, growing with the frost.
  float along = edgeSide < edgeArc ? r * uRadius : ang * r * uRadius;
  float tf = along / 0.8;
  float tt = fract(tf);
  float th = hh(vec2(floor(tf), uSeed + 4.2));
  float tLen = (0.35 + 0.8 * th) * (0.45 + 0.55 * max(swept, uFill));
  float prof = 1.0 - abs(tt * 2.0 - 1.0);
  float tooth = 1.0 - smoothstep(tLen * prof - 0.05, tLen * prof + 0.03, edge);
  float facet = tt < 0.5 ? 1.0 : 0.55;
  float rim = 1.0 - smoothstep(0.05, 0.17, edge);
  float rimeBand = 1.0 - smoothstep(0.0, 1.2, edge);
  float front = (1.0 - smoothstep(0.0, 0.45, abs(ahead))) * (1.0 - uFrozen);
  vec3 deep = vec3(0.04, 0.13, 0.28);
  vec3 white = vec3(0.92, 0.98, 1.0);
  float lines = max(seam * (0.25 + 0.75 * swept), spoke * swept);
  vec3 col = deep * (0.7 + 0.5 * plate.y) + uTint * 0.3 * swept;
  float a = 0.2 + 0.32 * swept;
  col = mix(col, uTint * 1.4, lines * 0.85);
  a = max(a, lines * 0.8 * (0.35 + 0.65 * swept));
  col = mix(col, white * (1.1 + 0.5 * facet), tooth * 0.9);
  a = max(a, tooth * 0.92);
  col += white * front * 1.3;
  a = max(a, front * 0.9);
  vec3 rimCol = mix(uTint, white, 0.55 + 0.45 * uUrgent) * (1.7 + 0.8 * uUrgent);
  col = mix(col, rimCol, rim);
  a = max(a, rim);
  col += uTint * rimeBand * 0.3;
  // Glints and fine crazing: the cosmetic layer the low preset sheds.
  float gl = step(0.982, hh(floor(wp * 3.0) + floor(uTime * 4.0))) * swept * uDetail;
  float craze = (1.0 - smoothstep(0.0, 0.03, cellNet(wp * 2.4 + uSeed).x)) * swept * 0.35 * uDetail;
  col += white * (gl * 1.6 + craze);
  a = max(a, gl * 0.8);
  col = mix(col, white * 1.6, uFlash * swept * 0.6);
  gl_FragColor = vec4(col, clamp(a, 0.0, 1.0) * uAlpha);
}
`;

interface DecalUniforms {
  uHalfArc: { value: number };
  uRadius: { value: number };
  uFill: { value: number };
  uAlpha: { value: number };
  uUrgent: { value: number };
  uSeed: { value: number };
  uTime: { value: number };
  uFrozen: { value: number };
  uFlash: { value: number };
  uDetail: { value: number };
  uTint: { value: THREE.Color };
}

interface DecalSlot {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  u: DecalUniforms;
}

interface Linger {
  live: boolean;
  x: number;
  y: number;
  z: number;
  angle: number;
  halfArc: number;
  radius: number;
  seed: number;
  tint: number;
  age: number;
  life: number;
}

/** The kit's frozen floor: telegraph decals, lingering frost, ice spikes. */
export class RiftKitFrostFloor {
  private readonly slots: DecalSlot[] = [];
  private used = 0;
  private shown = 0;
  private readonly lingers: Linger[] = [];
  private readonly spikes: THREE.InstancedMesh;
  /** Per spike: x, y, z, yaw, tilt, height, age, delay (8 floats). */
  private readonly spikeData = new Float32Array(SPIKE_CAPACITY * 8);
  private spikeCursor = 0;
  private spikesLive = 0;
  private readonly spike: RiftKitIceSpike = { dx: 0, dz: 0, height: 0, tilt: 0, yaw: 0, delay: 0 };
  private readonly look: RiftKitFrostLinger = { alpha: 0, flash: 0 };
  private readonly dummy = new THREE.Object3D();
  private readonly euler = new THREE.Euler(0, 0, 0, 'YXZ');

  constructor(
    root: THREE.Group,
    private readonly fx: KitFx,
  ) {
    const { res } = fx;
    const quad = res.geo(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2));
    for (let i = 0; i < DECAL_SLOTS; i++) {
      const u: DecalUniforms = {
        uHalfArc: { value: Math.PI },
        uRadius: { value: 1 },
        uFill: { value: 0 },
        uAlpha: { value: 0 },
        uUrgent: { value: 0 },
        uSeed: { value: i * 3.7 },
        uTime: { value: 0 },
        uFrozen: { value: 0 },
        uFlash: { value: 0 },
        uDetail: { value: fx.low ? 0 : 1 },
        uTint: { value: new THREE.Color(0x6fd8ff) },
      };
      const material = res.mat(
        new THREE.ShaderMaterial({
          name: 'rift-kit-frost-floor',
          uniforms: u as unknown as Record<string, THREE.IUniform>,
          vertexShader: FROST_VERT,
          fragmentShader: FROST_FRAG,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      const mesh = new THREE.Mesh(quad, material);
      mesh.name = `rift-kit-frost-floor-${i}`;
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = floorVfxRenderOrder('encounter', 11);
      root.add(mesh);
      this.slots.push({ mesh, u });
    }
    for (let i = 0; i < LINGER_SLOTS; i++) {
      this.lingers.push({
        live: false,
        x: 0,
        y: 0,
        z: 0,
        angle: 0,
        halfArc: Math.PI,
        radius: 1,
        seed: 0,
        tint: 0,
        age: 0,
        life: 1,
      });
    }
    // The ice blade: a six-sided cone flattened to a shard, deep at the root
    // and pale at the tip (vertex colour), normal-blended so it reads solid.
    const blade = res.geo(new THREE.ConeGeometry(0.3, 1, 6, 2).translate(0, 0.5, 0));
    const pos = blade.getAttribute('position');
    const col = new Float32Array(pos.count * 3);
    const deep = new THREE.Color(0x1d5a8a);
    const pale = new THREE.Color(0xe8fbff);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      pos.setZ(i, pos.getZ(i) * 0.55);
      c.copy(deep).lerp(pale, Math.min(1, pos.getY(i) * 1.15));
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    blade.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const bladeMat = res.mat(
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.spikes = new THREE.InstancedMesh(blade, bladeMat, SPIKE_CAPACITY);
    this.spikes.name = 'rift-kit-ice-spikes';
    this.spikes.frustumCulled = false;
    this.spikes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.dummy.scale.setScalar(0);
    this.dummy.updateMatrix();
    for (let i = 0; i < SPIKE_CAPACITY; i++) {
      this.spikes.setMatrixAt(i, this.dummy.matrix);
      this.spikeData[i * 8 + 6] = 99;
    }
    this.spikes.count = SPIKE_CAPACITY;
    this.spikes.visible = false;
    this.spikes.renderOrder = floorVfxRenderOrder('encounter', 20);
    root.add(this.spikes);
  }

  /** Hide what the last frame drew; called once per frame before effects. */
  reset(): void {
    for (let i = 0; i < this.shown; i++) this.slots[i].mesh.visible = false;
    this.shown = 0;
    this.used = 0;
  }

  /** Forget every linger and spike (a new fight). */
  clear(): void {
    for (const l of this.lingers) l.live = false;
    for (let i = 0; i < SPIKE_CAPACITY; i++) this.spikeData[i * 8 + 6] = 99;
    this.spikesLive = 0;
  }

  private take(): DecalSlot | null {
    const slot = this.slots[this.used];
    if (!slot) return null;
    this.used++;
    if (this.used > this.shown) this.shown = this.used;
    slot.mesh.visible = true;
    return slot;
  }

  private place(
    slot: DecalSlot,
    x: number,
    y: number,
    z: number,
    angle: number,
    halfArc: number,
    radius: number,
    seed: number,
    tint: number,
  ): void {
    slot.mesh.position.set(x, y + 0.1, z);
    slot.mesh.rotation.set(0, angle, 0);
    slot.mesh.scale.set(radius, 1, radius);
    slot.u.uHalfArc.value = halfArc;
    slot.u.uRadius.value = radius;
    slot.u.uSeed.value = seed;
    slot.u.uTime.value = this.fx.time;
    slot.u.uTint.value.setHex(tint);
  }

  /** A cast's frost-crawl telegraph: `fill` (0..1) is how far the frost has
   *  crept toward the edge, `urgent` (0..1) heats the rim white. */
  telegraph(
    x: number,
    y: number,
    z: number,
    angle: number,
    halfArc: number,
    radius: number,
    fill: number,
    urgent: number,
    tint: number,
    seed: number,
  ): void {
    const slot = this.take();
    if (!slot) return;
    this.place(slot, x, y, z, angle, halfArc, radius, seed, tint);
    slot.u.uFill.value = fill;
    slot.u.uUrgent.value = urgent;
    slot.u.uFrozen.value = 0;
    slot.u.uFlash.value = 0;
    slot.u.uAlpha.value = 1;
  }

  /** A held patch of frozen floor (a full disc, no front): under a Frozen
   *  Echo while it stands. */
  frozenPatch(
    x: number,
    y: number,
    z: number,
    radius: number,
    alpha: number,
    tint: number,
    seed: number,
  ): void {
    const slot = this.take();
    if (!slot) return;
    this.place(slot, x, y, z, 0, Math.PI, radius, seed, tint);
    slot.u.uFill.value = 1;
    slot.u.uUrgent.value = 0;
    slot.u.uFrozen.value = 1;
    slot.u.uFlash.value = 0;
    slot.u.uAlpha.value = alpha;
  }

  /** The strike landed: the floor freezes (a lingering decal) and ice spikes
   *  erupt across the shape. */
  freeze(
    shape: 'cone' | 'nova',
    x: number,
    y: number,
    z: number,
    angle: number,
    halfArc: number,
    radius: number,
    seed: number,
    tint: number,
    life = RIFT_KIT_FROST_LINGER_SEC,
  ): void {
    let rec = this.lingers[0];
    for (const l of this.lingers) {
      if (!l.live) {
        rec = l;
        break;
      }
      if (l.age > rec.age) rec = l;
    }
    rec.live = true;
    rec.x = x;
    rec.y = y;
    rec.z = z;
    rec.angle = angle;
    rec.halfArc = halfArc;
    rec.radius = radius;
    rec.seed = seed;
    rec.tint = tint;
    rec.age = 0;
    rec.life = life;
    const fx = this.fx;
    const n = Math.max(3, Math.round(riftKitIceSpikeCount(shape, radius) * (fx.low ? 0.5 : 1)));
    for (let i = 0; i < n; i++) {
      const s = riftKitIceSpikeInto(this.spike, i, n, shape, angle, halfArc, radius, seed);
      const k = this.spikeCursor;
      this.spikeCursor = (this.spikeCursor + 1) % SPIKE_CAPACITY;
      const o = k * 8;
      const sx = x + s.dx;
      const sz = z + s.dz;
      this.spikeData[o] = sx;
      this.spikeData[o + 1] = fx.groundY(sx, sz);
      this.spikeData[o + 2] = sz;
      this.spikeData[o + 3] = s.yaw;
      this.spikeData[o + 4] = s.tilt;
      this.spikeData[o + 5] = s.height;
      this.spikeData[o + 6] = 0;
      this.spikeData[o + 7] = s.delay;
    }
    this.spikesLive = SPIKE_CAPACITY;
  }

  /** Age and draw the lingering frost and the spikes (after every effect). */
  update(dt: number): void {
    for (const l of this.lingers) {
      if (!l.live) continue;
      l.age += dt;
      const look = riftKitFrostLingerInto(this.look, l.age, l.life);
      if (look.alpha <= 0) {
        l.live = false;
        continue;
      }
      const slot = this.take();
      if (!slot) continue;
      this.place(slot, l.x, l.y, l.z, l.angle, l.halfArc, l.radius, l.seed, l.tint);
      slot.u.uFill.value = 1;
      slot.u.uUrgent.value = 0;
      slot.u.uFrozen.value = 1;
      slot.u.uFlash.value = look.flash;
      slot.u.uAlpha.value = look.alpha * 0.9;
    }
    if (this.spikesLive <= 0) {
      this.spikes.visible = false;
      return;
    }
    let alive = 0;
    const d = this.spikeData;
    for (let i = 0; i < SPIKE_CAPACITY; i++) {
      const o = i * 8;
      if (d[o + 6] >= 50) continue;
      d[o + 6] += dt;
      const rise = riftKitIceSpikeRise(d[o + 6], d[o + 7]);
      if (rise <= 0 && d[o + 6] > d[o + 7]) {
        d[o + 6] = 99;
        this.dummy.scale.setScalar(0);
        this.dummy.position.set(0, -999, 0);
        this.dummy.updateMatrix();
        this.spikes.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      alive++;
      const h = d[o + 5] * rise;
      this.dummy.position.set(d[o], d[o + 1] - 0.05, d[o + 2]);
      this.euler.set(d[o + 4], d[o + 3], 0);
      this.dummy.quaternion.setFromEuler(this.euler);
      this.dummy.scale.set(0.6 + 0.4 * rise, Math.max(0.001, h), 0.6 + 0.4 * rise);
      this.dummy.updateMatrix();
      this.spikes.setMatrixAt(i, this.dummy.matrix);
    }
    this.spikesLive = alive;
    this.spikes.visible = alive > 0;
    this.spikes.instanceMatrix.needsUpdate = true;
  }
}
