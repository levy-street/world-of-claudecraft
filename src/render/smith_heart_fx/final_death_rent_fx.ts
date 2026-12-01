// The mountain over the Heart breaking open for its crystal, painted (plan:
// final_death_rent_core.ts; programs: final_death_rent_glsl.ts):
//  - the shell: the vault's dark rock, its gold cracks racing out, its hole
//    cut on the chunks' own jagged edge (one draw);
//  - the chunks: thick faceted rock hung from the shell, trembling as the
//    cracks reach them, breaking away from the middle out and tumbling down,
//    the grit shards with them; the ones never reached are the hole's dark,
//    jagged rim, their inner faces lit gold (one instanced draw for all);
//  - dust trailing off every falling chunk and raining off the rim;
//  - the sky's light in the hole, the shaft of it pouring down onto the
//    crystal and a wider haze round it (the Breath death's shaft program, two
//    draws), motes drifting in it;
//  - the crystal's flare as it goes through.
// Hosted by final_death_fx.ts, which hands it the scene's clock and the
// crystal's hover point. Presentation only: no geometry of the room, no
// collider, is touched.
//
// Rules (src/render/CLAUDE.md): every material is built in the constructor
// under the host's group (linked with the arrival's by the host's compile
// gate; the shaft and haze share the Breath death's shaft program); no light;
// fixed meshes and pools, no per-frame allocation; disposed with the host.

import * as THREE from 'three';
import { sharedUniforms } from '../gfx';
import type { SanctumPuffOptions } from '../gravewyrm_sanctum_fx/sanctum_fx_core';
import { radialGlowTexture } from '../textures';
import { SHAFT_FRAG, SHAFT_VERT } from './breath_death_glsl';
import type { FinalDeathHost } from './final_death_fx';
import {
  DEATH_RENT,
  DEATH_RENT_CHUNKS,
  DEATH_RENT_CRACK_YARDS,
  DEATH_RENT_OPEN,
  DEATH_RENT_PIERCE,
  DEATH_RENT_R,
  DEATH_RENT_SHELL_R,
  type DeathRentChunkPlace,
  type DeathRentLook,
  deathRent,
  deathRentChunkAt,
  deathRentPoint,
  deathShaftGlow,
  deathShaftOnHusk,
  deathShaftWide,
} from './final_death_rent_core';
import {
  RENT_CHUNK_FRAG,
  RENT_CHUNK_VERT,
  RENT_SHELL_FRAG,
  RENT_SHELL_VERT,
} from './final_death_rent_glsl';

const DUST: readonly [number, number, number] = [0.34, 0.31, 0.29];
const DUST_LIT: readonly [number, number, number] = [0.62, 0.5, 0.36];
const GRIT: readonly [number, number, number] = [0.14, 0.12, 0.11];
const MOTE: readonly [number, number, number] = [1, 0.86, 0.6];
const SIZE_DUST: readonly [number, number] = [3, 7];
const SIZE_TRAIL: readonly [number, number] = [2.2, 5.5];
const SIZE_GRIT: readonly [number, number] = [0.6, 0.45];
const SIZE_MOTE: readonly [number, number] = [0.5, 0.12];
const UP = new THREE.Vector3(0, 1, 0);
const _v = new THREE.Vector3();
const _d = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _axis = new THREE.Vector3();
const _place: DeathRentChunkPlace = { x: 0, y: 0, z: 0, scale: 0, turn: 0, falling: false };

/** The shaft's radius at the crystal and at the hole (yards), and its haze's. */
const SHAFT = { foot: 8, top: 22 } as const;
/** The last ray's narrower shaft once it has settled on the husk. */
const SHAFT_ON_HUSK = { foot: 3.6, top: 14 } as const;
const HAZE = { foot: 17, top: 34 } as const;
/** The column over the final wide: broad and soft round the husk. */
const SHAFT_WIDE = { foot: 6, top: 20 } as const;
const HAZE_WIDE = { foot: 12, top: 28 } as const;

/** A broken block of unit size: a coarse icosahedron, each corner pushed
 *  in or out (the same in every face it shares, so its facets stay whole
 *  and sharp), its top sheared flat where it tore from the vault. */
function rockGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, 0);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    _v.fromBufferAttribute(pos, i);
    const hx = Math.round(_v.x * 97 + _v.y * 41);
    const hz = Math.round(_v.z * 67 - _v.y * 29);
    const h = Math.abs(Math.sin(hx * 12.9898 + hz * 78.233) * 43758.5453) % 1;
    _v.multiplyScalar(0.62 + h * 0.7);
    if (_v.y > 0.45) _v.y = 0.45 + (_v.y - 0.45) * 0.15;
    pos.setXYZ(i, _v.x, _v.y, _v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

export class FinalDeathRentFx {
  private readonly group = new THREE.Group();
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly shell: THREE.Mesh;
  private readonly shellMat: THREE.ShaderMaterial;
  private readonly chunks: THREE.InstancedMesh;
  private readonly chunkMat: THREE.ShaderMaterial;
  private readonly shaft: THREE.Mesh;
  private readonly shaftMat: THREE.ShaderMaterial;
  private readonly haze: THREE.Mesh;
  private readonly hazeMat: THREE.ShaderMaterial;
  private readonly skyLight: THREE.Sprite;
  private readonly look: DeathRentLook = {
    deck: 0,
    open: 0,
    rim: 0,
    crack: 0,
    shaft: 0,
    dust: 0,
  };
  private readonly at = { x: 0, y: 0, z: 0 };
  private readonly hover = { x: 0, y: 0, z: 0 };
  private dustDebt = 0;
  private gritDebt = 0;
  private moteDebt = 0;
  private readonly puffO: SanctumPuffOptions = {
    speed: 1,
    life: 2,
    size: SIZE_DUST,
    color: DUST,
    alpha: 0.4,
  };

  constructor(
    parent: THREE.Group,
    private readonly host: FinalDeathHost,
  ) {
    this.group.name = 'smithHeartDeathRent';
    this.group.visible = false;
    parent.add(this.group);
    // ---- the shell: a disc seen from under it ----
    const disc = new THREE.CircleGeometry(1, 72).rotateX(Math.PI / 2);
    this.geometries.push(disc);
    this.shellMat = new THREE.ShaderMaterial({
      name: 'smithHeartDeathRentShell',
      uniforms: {
        uAlpha: { value: 0 },
        uOpenR: { value: 0 },
        uCrackR: { value: 0 },
        uHoleR: { value: DEATH_RENT_R * DEATH_RENT_OPEN },
        uRim: { value: 0 },
        uR: { value: DEATH_RENT_SHELL_R },
        uTime: sharedUniforms.uTime,
      },
      vertexShader: RENT_SHELL_VERT,
      fragmentShader: RENT_SHELL_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.materials.push(this.shellMat);
    this.shell = new THREE.Mesh(disc, this.shellMat);
    this.shell.name = 'smithHeartDeathRentShell';
    this.shell.frustumCulled = false;
    this.shell.scale.setScalar(DEATH_RENT_SHELL_R);
    this.shell.renderOrder = 3;
    this.group.add(this.shell);
    // ---- the chunks and their grit (one instanced draw) ----
    const rock = rockGeometry();
    const n = DEATH_RENT_CHUNKS.length;
    const data = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      data[i * 2] = DEATH_RENT_CHUNKS[i].tone;
      data[i * 2 + 1] = (i * 0.618034) % 1;
    }
    rock.setAttribute('aRock', new THREE.InstancedBufferAttribute(data, 2));
    this.geometries.push(rock);
    this.chunkMat = new THREE.ShaderMaterial({
      name: 'smithHeartDeathRentChunk',
      uniforms: {
        uCenter: { value: new THREE.Vector3() },
        uOpenR: { value: 0 },
        uCrackR: { value: 0 },
        uRim: { value: 0 },
        uSky: { value: 0 },
        uAlpha: { value: 0 },
        uR: { value: DEATH_RENT_R },
      },
      vertexShader: RENT_CHUNK_VERT,
      fragmentShader: RENT_CHUNK_FRAG,
    });
    this.materials.push(this.chunkMat);
    this.chunks = new THREE.InstancedMesh(rock, this.chunkMat, n);
    this.chunks.name = 'smithHeartDeathRentChunks';
    this.chunks.frustumCulled = false;
    this.chunks.castShadow = false;
    this.chunks.receiveShadow = false;
    this.chunks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < n; i++) this.chunks.setMatrixAt(i, _m.makeScale(0, 0, 0));
    this.group.add(this.chunks);
    // ---- the shaft of sky light and its haze (one program) ----
    const tube = new THREE.CylinderGeometry(1, 1, 1, 32, 1, true).translate(0, 0.5, 0);
    this.geometries.push(tube);
    const shaftMat = (foot: number, top: number, name: string) =>
      new THREE.ShaderMaterial({
        name,
        uniforms: {
          uAlpha: { value: 0 },
          uTime: sharedUniforms.uTime,
          uFoot: { value: foot },
          uTop: { value: top },
          uColor: { value: new THREE.Color(1, 0.9, 0.7) },
        },
        vertexShader: SHAFT_VERT,
        fragmentShader: SHAFT_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      });
    this.shaftMat = shaftMat(SHAFT.foot, SHAFT.top, 'smithHeartDeathRentShaft');
    this.hazeMat = shaftMat(HAZE.foot, HAZE.top, 'smithHeartDeathRentHaze');
    this.materials.push(this.shaftMat, this.hazeMat);
    this.shaft = new THREE.Mesh(tube, this.shaftMat);
    this.shaft.name = 'smithHeartDeathRentShaft';
    this.shaft.frustumCulled = false;
    this.shaft.renderOrder = 6;
    this.group.add(this.shaft);
    this.haze = new THREE.Mesh(tube, this.hazeMat);
    this.haze.name = 'smithHeartDeathRentHaze';
    this.haze.frustumCulled = false;
    this.haze.renderOrder = 5;
    this.group.add(this.haze);
    // ---- the sky's light in the hole ----
    const sm = new THREE.SpriteMaterial({
      map: typeof document !== 'undefined' ? radialGlowTexture() : null,
      color: 0xfff0d2,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      fog: false,
      name: 'smithHeartDeathRentLight',
    });
    this.materials.push(sm);
    this.skyLight = new THREE.Sprite(sm);
    this.skyLight.name = 'smithHeartDeathRentLight';
    this.skyLight.frustumCulled = false;
    // Over the hole, behind the shell (drawn first): it shows through the hole only.
    this.skyLight.renderOrder = 2;
    this.group.add(this.skyLight);
  }

  /** One frame: the scene's clock (`prev` last frame's) and the crystal's
   *  hover point (world). */
  update(
    t: number,
    prev: number,
    hx: number,
    hy: number,
    hz: number,
    dt: number,
    lx = hx,
    ly = hy,
    lz = hz,
  ): void {
    const L = deathRent(t, this.look);
    const on = L.deck > 0.002 || L.shaft > 0.002;
    this.group.visible = on;
    if (!on) {
      this.dustDebt = 0;
      this.gritDebt = 0;
      this.moteDebt = 0;
      return;
    }
    this.hover.x = hx;
    this.hover.y = hy;
    this.hover.z = hz;
    const c = deathRentPoint(this.hover, this.at);
    const openR = L.open * DEATH_RENT_R;
    const crackR = L.crack * DEATH_RENT_CRACK_YARDS;
    this.shell.position.set(c.x, c.y, c.z);
    const u = this.shellMat.uniforms;
    u.uAlpha.value = L.deck;
    u.uOpenR.value = openR;
    u.uRim.value = L.rim;
    u.uCrackR.value = crackR;
    const k = this.chunkMat.uniforms;
    (k.uCenter.value as THREE.Vector3).set(c.x, c.y, c.z);
    k.uOpenR.value = openR;
    k.uCrackR.value = crackR;
    k.uRim.value = L.rim;
    k.uSky.value = L.shaft;
    k.uAlpha.value = L.deck;
    // The sky's light pouring through the hole.
    this.skyLight.visible = L.open > 0.01;
    this.skyLight.position.set(c.x, c.y + 8, c.z);
    this.skyLight.scale.setScalar(DEATH_RENT_R * (0.3 + 1.0 * L.open));
    this.skyLight.material.opacity = 0.4 * Math.min(1, L.open * 3) * L.deck;
    // The shaft from the hole down past the crystal to the floor, its haze round it.
    this.shaft.visible = L.shaft > 0.002;
    this.haze.visible = this.shaft.visible;
    if (this.shaft.visible) {
      // Through the crystal while it hangs, then down onto the husk's
      // hollow chest (`l`) once it has gone: the last ray.
      const k = deathShaftOnHusk(t);
      const rx = hx + (lx - hx) * k;
      const ry = hy + (ly - hy) * k;
      const rz = hz + (lz - hz) * k;
      _d.set(c.x - rx, c.y - ry, c.z - rz);
      const toGap = _d.length();
      _d.multiplyScalar(1 / toGap);
      // It ends on the crystal while that hangs and climbs, then on the
      // stone it lands on: never on down through the husk's silhouette.
      const under = 0;
      this.layShaft(this.shaft, rx, ry, rz, under, toGap);
      this.layShaft(this.haze, rx, ry, rz, under, toGap);
      const glow = deathShaftGlow(t);
      // On the husk it narrows to a clean ray (its foot behind the chest),
      // then opens again over the final wide: a broad soft column of sky.
      const w = deathShaftWide(t);
      const nk = k * (1 - w);
      this.shaftMat.uniforms.uFoot.value =
        SHAFT.foot + (SHAFT_ON_HUSK.foot - SHAFT.foot) * nk + (SHAFT_WIDE.foot - SHAFT.foot) * w;
      this.shaftMat.uniforms.uTop.value =
        SHAFT.top + (SHAFT_ON_HUSK.top - SHAFT.top) * nk + (SHAFT_WIDE.top - SHAFT.top) * w;
      this.shaftMat.uniforms.uAlpha.value = 0.34 * L.shaft * glow * (1 - 0.35 * w);
      this.hazeMat.uniforms.uFoot.value = HAZE.foot + (HAZE_WIDE.foot - HAZE.foot) * w;
      this.hazeMat.uniforms.uTop.value = HAZE.top + (HAZE_WIDE.top - HAZE.top) * w;
      // Its haze thins as it settles on the husk (a clean ray, never a
      // wash) and fills the wide column again over the final wide.
      this.hazeMat.uniforms.uAlpha.value = 0.1 * L.shaft * (1 - 0.75 * nk + 0.15 * w);
    }
    this.paintChunks(t, c, dt);
    this.rain(t, prev, c, L, dt);
  }

  /** A shaft tube along `_d` from under the crystal up to the hole. */
  private layShaft(
    mesh: THREE.Mesh,
    hx: number,
    hy: number,
    hz: number,
    under: number,
    toGap: number,
  ): void {
    mesh.position.set(hx - _d.x * under, hy - _d.y * under, hz - _d.z * under);
    mesh.quaternion.setFromUnitVectors(UP, _d);
    mesh.scale.set(1, toGap + under, 1);
  }

  /** Every chunk and grit shard where the plan puts it; dust off the falling. */
  private paintChunks(t: number, c: { x: number; y: number; z: number }, dt: number): void {
    const h = this.host;
    const o = this.puffO;
    const trail = dt * 5 * h.density;
    for (let i = 0; i < DEATH_RENT_CHUNKS.length; i++) {
      const ch = DEATH_RENT_CHUNKS[i];
      const p = deathRentChunkAt(ch, t, _place);
      if (p.scale <= 0) {
        this.chunks.setMatrixAt(i, _m.makeScale(0, 0, 0));
        continue;
      }
      _e.set(ch.tilt, ch.yaw, ch.tilt * 0.6);
      _q2.setFromEuler(_e);
      if (p.turn !== 0) {
        _axis.set(ch.ax, ch.ay, ch.az);
        _q.setFromAxisAngle(_axis, p.turn).multiply(_q2);
      } else _q.copy(_q2);
      _v.set(c.x + p.x, c.y + p.y, c.z + p.z);
      _m.compose(_v, _q, _s.set(ch.w * p.scale, ch.d * p.scale, ch.l * p.scale));
      this.chunks.setMatrixAt(i, _m);
      // A falling chunk trails dust (the grit is too small to).
      if (p.falling && ch.of < 0 && h.rand() < trail) {
        o.speed = 0.6;
        o.up = 0;
        o.life = 1.8 + h.rand() * 0.8;
        o.size = SIZE_TRAIL;
        o.color = Math.hypot(p.x, p.z) < DEATH_RENT_R * 0.4 ? DUST_LIT : DUST;
        o.alpha = 0.3;
        o.pool = undefined;
        o.gravity = 1.5;
        o.drag = 1.4;
        o.dir = undefined;
        o.spread = undefined;
        o.radius = Math.max(ch.w, ch.l) * 0.5;
        o.floor = _v.y - 200;
        h.particles.puff(_v.x, _v.y, _v.z, 1, o);
      }
    }
    this.chunks.instanceMatrix.needsUpdate = true;
  }

  /** Dust and grit raining off the torn rim, motes drifting in the shaft;
   *  the crystal's flare as it goes through the hole. */
  private rain(
    t: number,
    prev: number,
    c: { x: number; y: number; z: number },
    L: DeathRentLook,
    dt: number,
  ): void {
    const h = this.host;
    const o = this.puffO;
    const rim = DEATH_RENT_R * Math.max(0.08, L.open);
    o.up = 0;
    o.dir = undefined;
    o.spread = undefined;
    o.radius = undefined;
    o.floor = c.y - 200;
    this.dustDebt = Math.min(8, this.dustDebt + dt * 18 * L.dust * h.density);
    while (this.dustDebt >= 1) {
      this.dustDebt -= 1;
      const a = h.rand() * Math.PI * 2;
      const r = rim * (0.95 + 0.35 * h.rand());
      o.speed = 1 + h.rand() * 2;
      o.life = 2.4 + h.rand();
      o.size = SIZE_DUST;
      o.color = DUST;
      o.alpha = 0.3;
      o.pool = undefined;
      o.gravity = 6;
      o.drag = 0.8;
      h.particles.puff(c.x + Math.sin(a) * r, c.y - 3, c.z + Math.cos(a) * r, 1, o);
    }
    this.gritDebt = Math.min(8, this.gritDebt + dt * 36 * L.dust * h.density);
    while (this.gritDebt >= 1) {
      this.gritDebt -= 1;
      const a = h.rand() * Math.PI * 2;
      const r = rim * (0.9 + 0.5 * h.rand());
      o.speed = 2 + h.rand() * 3;
      o.life = 2.6;
      o.size = SIZE_GRIT;
      o.color = GRIT;
      o.alpha = 1;
      o.pool = undefined;
      o.gravity = 26;
      o.drag = 0.1;
      h.particles.puff(c.x + Math.sin(a) * r, c.y - 3, c.z + Math.cos(a) * r, 1, o);
    }
    // Motes drifting down through the shaft, between the hole and the crystal.
    this.moteDebt = Math.min(8, this.moteDebt + dt * 30 * L.shaft * h.density);
    while (this.moteDebt >= 1) {
      this.moteDebt -= 1;
      const s = h.rand();
      const a = h.rand() * Math.PI * 2;
      const r = (8 + 10 * s) * Math.sqrt(h.rand());
      o.speed = 0.4;
      o.life = 2.2;
      o.size = SIZE_MOTE;
      o.color = MOTE;
      o.alpha = 0.8;
      o.pool = 'glow';
      o.gravity = 1.2;
      o.drag = 1.5;
      h.particles.puff(
        this.hover.x + (c.x - this.hover.x) * s + Math.sin(a) * r,
        this.hover.y + (c.y - this.hover.y) * s,
        this.hover.z + (c.z - this.hover.z) * s + Math.cos(a) * r,
        1,
        o,
      );
    }
    if (prev >= 0 && prev < DEATH_RENT_PIERCE && t >= DEATH_RENT_PIERCE) {
      const rm = h.reducedMotion() ? 0.55 : 1;
      h.flash(c.x, c.y, c.z, 60 * rm, 0.9, 0xfff2d6);
    }
    if (t >= DEATH_RENT.gone) this.moteDebt = 0;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.chunks.dispose();
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
