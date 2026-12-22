// Blazing Path (a descent Pact): the fire trail its holder leaves at all times. The
// strokes are the Riftbound Boulder's molten trace (riftbound_boulder_fx.ts), laid at
// the player's feet, with a small ember glow under them so the fire also shows while
// they stand still. The sim marks the holder (BLAZING_PATH_AURA) and deals the burn;
// this file only draws.
//
// State lives in a WeakMap keyed by the player's view group: one update call per
// frame, and releaseBlazingPathFx on view disposal.

import * as THREE from 'three';
import { BLAZING_PATH_AURA } from '../sim/delves/votive_effects';
import type { Entity } from '../sim/types';
import {
  DecalLayer,
  FORM_LOOKS,
  glowStripTex,
  moltenStripTex,
  scorchTex,
  softTex,
} from './riftbound_boulder_fx';
import type { Vfx } from './vfx';

const FIRE = FORM_LOOKS.riftfire;
/** Stroke width in yards: narrower than the stone's, so the floor stays readable. */
const WIDTH = 0.9;
const SPACING = 0.25 * WIDTH;
const SCORCH_SPACING = 0.35 * WIDTH;
const LAYER_CAP = 200;
/** Strokes one frame may lay, and the longest step that is still a walk (not a floor change). */
const STROKES_PER_FRAME = 48;
const MAX_STEP = 4;
const EMBERS_PER_SEC = 10;
const SPARKS_PER_SEC = 24;
const GLOW_RADIUS = 0.9;

const WHITE = /* @__PURE__ */ new THREE.Color(1, 1, 1);
const FLAT = /* @__PURE__ */ new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const at = /* @__PURE__ */ new THREE.Vector3();
const feet = /* @__PURE__ */ new THREE.Vector3();
const color = /* @__PURE__ */ new THREE.Color();

class BlazingPathFx {
  private readonly scorch = new DecalLayer(scorchTex(), false, LAYER_CAP);
  private readonly molten = new DecalLayer(moltenStripTex(), false, LAYER_CAP);
  private readonly halo = new DecalLayer(glowStripTex(), true, LAYER_CAP);
  private readonly glow: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly last = new THREE.Vector3();
  private hasLast = false;
  private travel = 0;
  private scorchTravel = 0;
  private time = 0;

  constructor(private readonly group: THREE.Object3D) {
    (this.scorch.mesh.material as THREE.MeshBasicMaterial).opacity = FIRE.scorch;
    this.glow = new THREE.Mesh(
      FLAT,
      new THREE.MeshBasicMaterial({
        map: softTex(),
        color: FIRE.traceColor,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    );
    this.glow.renderOrder = 2;
    this.glow.position.y = 0.06;
    this.glow.scale.setScalar(GLOW_RADIUS * 2);
    group.add(this.glow);
  }

  /** `lit` lays new fire; the strokes already down fade out either way. True while any
   *  of it can still be seen. */
  update(dt: number, lit: boolean, airborne: boolean, reduced: boolean, vfx: Vfx | null): boolean {
    this.time += dt;
    let fading = false;
    for (const layer of this.layers()) {
      layer.update(this.time);
      if (layer.active) fading = true;
    }
    const burning = lit && !!vfx;
    this.glow.visible = burning;
    let scene: THREE.Object3D = this.group;
    while (scene.parent) scene = scene.parent;
    if (!burning || scene === this.group) {
      this.hasLast = false;
      return lit || fading;
    }
    for (const layer of this.layers()) {
      if (layer.mesh.parent !== scene) scene.add(layer.mesh);
    }
    // A slow breath while standing; steady under reduced motion.
    this.glow.material.opacity = reduced ? 0.2 : 0.2 + 0.05 * Math.sin(this.time * 3);
    this.group.updateWorldMatrix(true, false);
    feet.setFromMatrixPosition(this.group.matrixWorld);
    if (this.hasLast) {
      const dx = feet.x - this.last.x;
      const dz = feet.z - this.last.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 1e-4 && dist < MAX_STEP && !airborne) this.lay(dx / dist, dz / dist, dist);
      if (!reduced) this.sparks(vfx, dt, Math.min(1, dist / Math.max(dt, 1e-3) / 7));
    }
    this.last.copy(feet);
    this.hasLast = true;
    return true;
  }

  /** Strokes back along this step at even spacing, so a slow frame leaves no gap. */
  private lay(dirX: number, dirZ: number, dist: number): void {
    const yaw = Math.atan2(dirX, dirZ);
    let budget = STROKES_PER_FRAME;
    this.scorchTravel += dist;
    while (this.scorchTravel >= SCORCH_SPACING && budget-- > 0) {
      this.scorchTravel -= SCORCH_SPACING;
      const back = this.scorchTravel;
      at.set(feet.x - dirX * back, feet.y + 0.04, feet.z - dirZ * back);
      const life = FIRE.traceFade;
      this.scorch.stamp(at, yaw, WIDTH * 0.8, WIDTH * 1.15, WHITE, this.time, life);
    }
    this.scorchTravel %= SCORCH_SPACING;
    this.travel += dist;
    while (this.travel >= SPACING && budget-- > 0) {
      this.travel -= SPACING;
      const back = this.travel;
      at.set(feet.x - dirX * back, feet.y + 0.05, feet.z - dirZ * back);
      color.setHex(FIRE.traceColor).lerp(WHITE, FIRE.traceGlow * 0.3);
      const len = SPACING * 2.2;
      this.molten.stamp(at, yaw, len, WIDTH * 0.5, color, this.time, FIRE.traceFade);
      color.setHex(FIRE.traceColor).multiplyScalar(0.25 * FIRE.traceGlow);
      this.halo.stamp(at, yaw, len, WIDTH * 1.1, color, this.time, FIRE.traceFade);
    }
    this.travel %= SPACING;
  }

  private sparks(vfx: Vfx, dt: number, speed: number): void {
    const rate = EMBERS_PER_SEC + SPARKS_PER_SEC * speed;
    vfx.riftboundBoulderParticles(rate, dt, (out) => {
      out.x = feet.x + (Math.random() - 0.5) * WIDTH;
      out.y = feet.y + 0.08;
      out.z = feet.z + (Math.random() - 0.5) * WIDTH;
      out.vx = (Math.random() - 0.5) * 0.8;
      out.vy = 0.5 + Math.random() * 0.9;
      out.vz = (Math.random() - 0.5) * 0.8;
      out.color = color.setHex(FIRE.sparkColor);
      out.size = 0.06 + Math.random() * 0.05;
      out.life = 0.5 + Math.random() * 0.6;
      out.gravity = -0.2;
      out.sprite = 'ember';
    });
  }

  private layers(): readonly DecalLayer[] {
    return [this.scorch, this.molten, this.halo];
  }

  dispose(): void {
    for (const layer of this.layers()) layer.dispose();
    this.glow.removeFromParent();
    this.glow.material.dispose();
  }
}

const FX = new WeakMap<THREE.Object3D, BlazingPathFx>();

/** Drop the trail with its player's view. */
export function releaseBlazingPathFx(group: THREE.Object3D): void {
  FX.get(group)?.dispose();
  FX.delete(group);
}

/** Per frame, for every player view. `vfx` is null while the player is not presented. */
export function updateBlazingPathFx(
  group: THREE.Object3D,
  e: Pick<Entity, 'kind' | 'dead' | 'auras'>,
  dt: number,
  airborne: boolean,
  reduced: boolean,
  vfx: Vfx | null,
): void {
  if (e.kind !== 'player') return;
  let fx = FX.get(group);
  const lit = !e.dead && e.auras.some((a) => a.id === BLAZING_PATH_AURA);
  if (!fx) {
    if (!lit) return;
    fx = new BlazingPathFx(group);
    FX.set(group, fx);
  }
  if (!fx.update(dt, lit, airborne, reduced, vfx)) releaseBlazingPathFx(group);
}
