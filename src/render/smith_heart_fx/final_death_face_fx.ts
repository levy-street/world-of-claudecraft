// The Masterless Strength's close-up in its death cinematic, painted (plan:
// final_death_face_core.ts; the shot: final_death_camera_core.ts 'face'):
// its eyes' dying inner light (a soft glow and a hot core per eye, set
// on the rig's own head socket, final_body_sockets.ts, at the eye places
// measured on the close-up, so they ride the kneel), a warm rim of light
// behind its head that lifts the silhouette off the dark room, and embers
// drifting before the lens. Hosted by final_death_fx.ts.
//
// Rules (src/render/CLAUDE.md): every material is built in the constructor
// under the host's group (linked with the arrival's by the host's compile
// gate; the sprites share the scene's one sprite program); no light; no
// per-frame allocation; disposed with the host.

import * as THREE from 'three';
import type { SanctumPuffOptions } from '../gravewyrm_sanctum_fx/sanctum_fx_core';
import { radialGlowTexture } from '../textures';
import { finalSocketPoint } from './final_body_sockets';
import { deathEmberLight } from './final_death_core';
import {
  DEATH_EYE,
  DEATH_RIM_BACK,
  deathEyes,
  deathFaceEmbers,
  deathFaceRim,
} from './final_death_face_core';
import type { FinalDeathHost } from './final_death_fx';

const EMBER_A: readonly [number, number, number] = [1, 0.42, 0.1];
const EMBER_B: readonly [number, number, number] = [1, 0.72, 0.3];
const SIZE_EMBER: readonly [number, number] = [0.32, 0.06];
const DIR: [number, number, number] = [0, 1, 0];
const _v = new THREE.Vector3();
const _head = new THREE.Vector3();
const _chest = new THREE.Vector3();

export class FinalDeathFaceFx {
  private readonly materials: THREE.SpriteMaterial[] = [];
  private readonly eyes: THREE.Sprite[] = [];
  private readonly cores: THREE.Sprite[] = [];
  private readonly rim: THREE.Sprite;
  /** The last ember in the hollow chest (a soft glow and a hot core). */
  private readonly ember: THREE.Sprite;
  private readonly emberCore: THREE.Sprite;
  private emberWas = 0;
  private emberDebt = 0;
  private readonly puffO: SanctumPuffOptions = {
    speed: 1,
    life: 2,
    size: SIZE_EMBER,
    color: EMBER_A,
    alpha: 1,
    pool: 'glow',
    dir: DIR,
    spread: 0.35,
    drag: 0.3,
  };

  constructor(
    group: THREE.Group,
    private readonly host: FinalDeathHost,
  ) {
    const tex = typeof document !== 'undefined' ? radialGlowTexture() : null;
    const sprite = (name: string, color: number, depth: boolean): THREE.Sprite => {
      const m = new THREE.SpriteMaterial({
        map: tex,
        color,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: depth,
        toneMapped: false,
        fog: false,
        name,
      });
      this.materials.push(m);
      const s = new THREE.Sprite(m);
      s.name = name;
      s.visible = false;
      s.frustumCulled = false;
      s.renderOrder = 5;
      group.add(s);
      return s;
    };
    for (let i = 0; i < 2; i++) {
      this.eyes.push(sprite('smithHeartDeathEyeGlow', 0xff8a2a, true));
      this.cores.push(sprite('smithHeartDeathEyeCore', 0xffe6b0, true));
    }
    this.rim = sprite('smithHeartDeathFaceRim', 0xff9a50, true);
    this.ember = sprite('smithHeartDeathLastEmber', 0xff6a1c, true);
    this.emberCore = sprite('smithHeartDeathLastEmberCore', 0xffd08a, true);
  }

  /** One frame at the scene's clock `t` (the body's `facing`). */
  update(t: number, facing: number, height: number, dt: number): void {
    const head = t >= 0 ? finalSocketPoint('head', _head) : null;
    const eyes = head ? deathEyes(t) : 0;
    const rim = head ? deathFaceRim(t) : 0;
    const S = Math.max(4, height);
    // Across the brow (the body's left), and its forward.
    const lx = Math.cos(facing);
    const lz = -Math.sin(facing);
    const fx = Math.sin(facing);
    const fz = Math.cos(facing);
    for (let i = 0; i < 2; i++) {
      const on = eyes > 0.002;
      this.eyes[i].visible = on;
      this.cores[i].visible = on;
      if (!on || !head) continue;
      const sd = DEATH_EYE.shift + (i === 0 ? 1 : -1) * DEATH_EYE.gap;
      _v.set(head.x + lx * sd, head.y - DEATH_EYE.drop, head.z + lz * sd);
      this.eyes[i].position.copy(_v);
      this.cores[i].position.copy(_v);
      this.eyes[i].scale.setScalar(S * 0.05 * (0.7 + 0.3 * eyes));
      this.cores[i].scale.setScalar(S * 0.016 * (0.6 + 0.4 * eyes));
      this.eyes[i].material.opacity = 0.9 * eyes;
      this.cores[i].material.opacity = Math.min(1, 1.25 * eyes);
    }
    this.rim.visible = rim > 0.002 && !!head;
    if (this.rim.visible && head) {
      this.rim.position.set(
        head.x - fx * S * DEATH_RIM_BACK,
        head.y + S * 0.02,
        head.z - fz * S * DEATH_RIM_BACK,
      );
      this.rim.scale.setScalar(S * 0.62);
      this.rim.material.opacity = 0.42 * rim;
    }
    this.embers(t, facing, S, dt, head);
    this.lastEmber(t, S);
  }

  /** The last ember in the hollow chest where the heart was (the rig's own
   *  Chest socket): kindled, flickering, one flare, out, a wisp rising. */
  private lastEmber(t: number, S: number): void {
    const k = t >= 0 ? deathEmberLight(t) : 0;
    const chest = k > 0.002 || this.emberWas > 0 ? finalSocketPoint('heart', _chest) : null;
    const on = k > 0.002 && !!chest;
    this.ember.visible = on;
    this.emberCore.visible = on;
    if (on && chest) {
      this.ember.position.copy(chest);
      this.emberCore.position.copy(chest);
      this.ember.scale.setScalar(S * 0.16 * (0.6 + 0.4 * k));
      this.emberCore.scale.setScalar(S * 0.04 * (0.5 + 0.5 * k));
      this.ember.material.opacity = Math.min(1, 1.1 * k);
      this.emberCore.material.opacity = Math.min(1, 1.3 * k);
    }
    // Out: a thin wisp and two sparks lift off where it died.
    if (this.emberWas > 0.05 && k <= 0.002 && chest) {
      const o = this.puffO;
      o.speed = 0.6;
      o.life = 2.4;
      o.color = EMBER_A;
      this.host.particles.puff(chest.x, chest.y + 0.2, chest.z, 2, o);
    }
    this.emberWas = k;
  }

  /** Embers drifting slowly up and across before the lens, between the
   *  face and the camera (depth in front of the subject). */
  private embers(
    t: number,
    facing: number,
    S: number,
    dt: number,
    head: THREE.Vector3 | null,
  ): void {
    const k = head ? deathFaceEmbers(t) : 0;
    if (k <= 0 || !head) {
      this.emberDebt = 0;
      return;
    }
    const h = this.host;
    _v.copy(head);
    const fx = Math.sin(facing);
    const fz = Math.cos(facing);
    const lx = Math.cos(facing);
    const lz = -Math.sin(facing);
    this.emberDebt += dt * 26 * k * h.density;
    if (this.emberDebt > 6) this.emberDebt = 6;
    while (this.emberDebt >= 1) {
      this.emberDebt -= 1;
      const ahead = S * (0.12 + 0.42 * h.rand());
      const side = (h.rand() * 2 - 1) * S * 0.2;
      const up = (h.rand() - 0.75) * S * 0.18;
      DIR[0] = lx * (h.rand() - 0.3);
      DIR[1] = 0.8 + 0.4 * h.rand();
      DIR[2] = lz * (h.rand() - 0.3);
      const o = this.puffO;
      o.speed = 0.5 + h.rand() * 0.9;
      o.life = 2.2 + h.rand() * 1.4;
      o.color = h.rand() < 0.5 ? EMBER_A : EMBER_B;
      h.particles.puff(
        _v.x + fx * ahead + lx * side,
        _v.y + up,
        _v.z + fz * ahead + lz * side,
        1,
        o,
      );
    }
  }

  dispose(): void {
    for (const m of this.materials) m.dispose();
  }
}
