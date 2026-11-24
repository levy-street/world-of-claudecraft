// The sky over the Heart tearing open for its crystal, painted (plan:
// final_death_rent_core.ts): the dark vault high over the husk (its own
// plate shader, final_death_rent_glsl.ts: cracks of gold light racing out,
// then whole stone plates falling away from the middle so the gap's edge is
// broken stone, its lip lit gold), the sky's light through the gap, the shaft of it
// pouring down onto the crystal (the Breath's death shaft shader), slabs of
// the vault breaking off the rims and falling (one instanced draw of the
// husk's own debris stone), dust and grit raining down. Hosted by
// final_death_fx.ts, which hands it the scene's clock and the crystal's
// hover point. Presentation only: no geometry of the room is touched.
//
// Rules (src/render/CLAUDE.md): every material is built in the constructor
// under the host's group (linked with the arrival's by the host's compile
// gate; the shaft program is the Breath death's, the slabs share
// the debris material and program); no light; no per-frame allocation;
// disposed with the host.

import * as THREE from 'three';
import { sharedUniforms } from '../gfx';
import type { SanctumPuffOptions } from '../gravewyrm_sanctum_fx/sanctum_fx_core';
import { radialGlowTexture } from '../textures';
import { SHAFT_FRAG, SHAFT_VERT } from './breath_death_glsl';
import type { FinalDeathHost } from './final_death_fx';
import {
  DEATH_RENT,
  DEATH_RENT_PIECES,
  DEATH_RENT_PIERCE,
  DEATH_RENT_R,
  type DeathRentLook,
  deathRent,
  deathRentPieceAt,
  deathRentPoint,
} from './final_death_rent_core';
import { RENT_FRAG, RENT_VERT } from './final_death_rent_glsl';

const DUST: readonly [number, number, number] = [0.36, 0.33, 0.31];
const GRIT: readonly [number, number, number] = [0.16, 0.14, 0.13];
const SIZE_DUST: readonly [number, number] = [3, 7];
const SIZE_GRIT: readonly [number, number] = [0.6, 0.45];
const UP = new THREE.Vector3(0, 1, 0);
const _v = new THREE.Vector3();
const _d = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _axis = new THREE.Vector3();
const _piece = { x: 0, y: 0, z: 0, scale: 0, turn: 0 };

/** The shaft's radius at the crystal and at the gap (yards). */
const SHAFT = { foot: 7, top: 20 } as const;

export class FinalDeathRentFx {
  private readonly group = new THREE.Group();
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly deck: THREE.Mesh;
  private readonly deckMat: THREE.ShaderMaterial;
  private readonly shaft: THREE.Mesh;
  private readonly shaftMat: THREE.ShaderMaterial;
  private readonly skyLight: THREE.Sprite;
  private readonly slabs: THREE.InstancedMesh;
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
    slabGeo: THREE.BufferGeometry,
    slabMat: THREE.Material,
  ) {
    this.group.name = 'smithHeartDeathRent';
    this.group.visible = false;
    parent.add(this.group);
    // ---- the vault: a disc seen from under it ----
    const disc = new THREE.CircleGeometry(1, 64).rotateX(Math.PI / 2);
    this.geometries.push(disc);
    this.deckMat = new THREE.ShaderMaterial({
      name: 'smithHeartDeathRentDeck',
      uniforms: {
        uAlpha: { value: 0 },
        uOpen: { value: 0 },
        uCrack: { value: 0 },
        uRim: { value: 0 },
        uTime: sharedUniforms.uTime,
      },
      vertexShader: RENT_VERT,
      fragmentShader: RENT_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.materials.push(this.deckMat);
    this.deck = new THREE.Mesh(disc, this.deckMat);
    this.deck.name = 'smithHeartDeathRentDeck';
    this.deck.frustumCulled = false;
    this.deck.scale.setScalar(DEATH_RENT_R);
    this.deck.renderOrder = 3;
    this.group.add(this.deck);
    // ---- the shaft of sky light ----
    const tube = new THREE.CylinderGeometry(1, 1, 1, 32, 1, true).translate(0, 0.5, 0);
    this.geometries.push(tube);
    this.shaftMat = new THREE.ShaderMaterial({
      name: 'smithHeartDeathRentShaft',
      uniforms: {
        uAlpha: { value: 0 },
        uTime: sharedUniforms.uTime,
        uFoot: { value: SHAFT.foot },
        uTop: { value: SHAFT.top },
        uColor: { value: new THREE.Color(1, 0.92, 0.72) },
      },
      vertexShader: SHAFT_VERT,
      fragmentShader: SHAFT_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.materials.push(this.shaftMat);
    this.shaft = new THREE.Mesh(tube, this.shaftMat);
    this.shaft.name = 'smithHeartDeathRentShaft';
    this.shaft.frustumCulled = false;
    this.shaft.renderOrder = 6;
    this.group.add(this.shaft);
    // ---- the sky's light in the gap ----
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
    // Under the vault's plates (drawn first): it shows through the gap only.
    this.skyLight.renderOrder = 2;
    this.group.add(this.skyLight);
    // ---- the slabs breaking off its rims (the debris stone, one draw) ----
    this.slabs = new THREE.InstancedMesh(slabGeo, slabMat, DEATH_RENT_PIECES.length);
    this.slabs.name = 'smithHeartDeathRentSlabs';
    this.slabs.frustumCulled = false;
    this.slabs.castShadow = false;
    this.slabs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < DEATH_RENT_PIECES.length; i++)
      this.slabs.setMatrixAt(i, _m.makeScale(0, 0, 0));
    this.group.add(this.slabs);
  }

  /** One frame: the scene's clock (`prev` last frame's) and the crystal's
   *  hover point (world). */
  update(t: number, prev: number, hx: number, hy: number, hz: number, dt: number): void {
    const L = deathRent(t, this.look);
    const on = L.deck > 0.002 || L.shaft > 0.002;
    this.group.visible = on;
    if (!on) {
      this.dustDebt = 0;
      this.gritDebt = 0;
      return;
    }
    this.hover.x = hx;
    this.hover.y = hy;
    this.hover.z = hz;
    const c = deathRentPoint(this.hover, this.at);
    this.deck.position.set(c.x, c.y, c.z);
    const u = this.deckMat.uniforms;
    u.uAlpha.value = L.deck;
    u.uOpen.value = L.open;
    u.uRim.value = L.rim;
    u.uCrack.value = L.crack;
    // The sky's light pouring through the gap.
    this.skyLight.visible = L.open > 0.01;
    this.skyLight.position.set(c.x, c.y + 6, c.z);
    this.skyLight.scale.setScalar(DEATH_RENT_R * (0.35 + 1.1 * L.open));
    this.skyLight.material.opacity = 0.45 * Math.min(1, L.open * 3) * L.deck;
    // The shaft from the gap down past the crystal to the floor.
    this.shaft.visible = L.shaft > 0.002;
    if (this.shaft.visible) {
      _d.set(c.x - hx, c.y - hy, c.z - hz);
      const toGap = _d.length();
      _d.multiplyScalar(1 / toGap);
      const under = Math.max(0, hy - this.host.groundY(hx, hz)) / Math.max(0.2, _d.y);
      this.shaft.position.set(hx - _d.x * under, hy - _d.y * under, hz - _d.z * under);
      this.shaft.quaternion.setFromUnitVectors(UP, _d);
      this.shaft.scale.set(1, toGap + under, 1);
      this.shaftMat.uniforms.uAlpha.value = 0.3 * L.shaft;
    }
    this.paintSlabs(t, c);
    this.rain(t, prev, c, L, dt);
  }

  private paintSlabs(t: number, c: { x: number; y: number; z: number }): void {
    const age = t - DEATH_RENT.split;
    this.slabs.visible = age >= 0 && age < 5;
    if (!this.slabs.visible) return;
    for (let i = 0; i < DEATH_RENT_PIECES.length; i++) {
      const p = deathRentPieceAt(DEATH_RENT_PIECES[i], age, _piece);
      if (p.scale <= 0) {
        this.slabs.setMatrixAt(i, _m.makeScale(0, 0, 0));
        continue;
      }
      _axis.set(Math.sin(i * 1.3), 0.5, Math.cos(i * 2.1)).normalize();
      _q.setFromAxisAngle(_axis, p.turn);
      _q2.setFromAxisAngle(UP, i * 1.1);
      _q.multiply(_q2);
      _m.compose(
        _v.set(c.x + p.x, c.y + p.y, c.z + p.z),
        _q,
        _s.set(p.scale * 1.4, p.scale * 0.7, p.scale),
      );
      this.slabs.setMatrixAt(i, _m);
    }
    this.slabs.instanceMatrix.needsUpdate = true;
  }

  /** Dust and grit raining off the torn rims; the crystal's flare as it
   *  goes through the gap. */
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
    this.dustDebt = Math.min(8, this.dustDebt + dt * 22 * L.dust * h.density);
    while (this.dustDebt >= 1) {
      this.dustDebt -= 1;
      const a = h.rand() * Math.PI * 2;
      const r = rim * (0.95 + 0.4 * h.rand());
      o.speed = 1 + h.rand() * 2;
      o.life = 2.4 + h.rand();
      o.size = SIZE_DUST;
      o.color = DUST;
      o.alpha = 0.32;
      o.pool = undefined;
      o.gravity = 6;
      o.drag = 0.8;
      h.particles.puff(c.x + Math.sin(a) * r, c.y - 1, c.z + Math.cos(a) * r, 1, o);
    }
    this.gritDebt = Math.min(8, this.gritDebt + dt * 40 * L.dust * h.density);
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
      h.particles.puff(c.x + Math.sin(a) * r, c.y - 1, c.z + Math.cos(a) * r, 1, o);
    }
    if (prev >= 0 && prev < DEATH_RENT_PIERCE && t >= DEATH_RENT_PIERCE) {
      const rm = h.reducedMotion() ? 0.55 : 1;
      h.flash(c.x, c.y, c.z, 90 * rm, 1.1, 0xfff2d6);
    }
  }

  dispose(): void {
    this.group.removeFromParent();
    this.slabs.dispose();
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
