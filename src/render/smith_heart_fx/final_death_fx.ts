// The Masterless Strength's death cinematic, painted (plan:
// final_death_core.ts; the camera's half: final_death_camera_core.ts),
// hosted by final_fx.ts (the scene's clock off the boss's death in IWorld or
// a dev replay cue, the heart crystal lifted out of the chest and flown, the
// shared particles, flashes and camera thud are its):
//  - the fall: the knee's dust and ring on the Anvil, a thud;
//  - the veins: each altar's last flare in its colour as its light dies
//    (the room's altars themselves go dark through
//    ../smith_heart/heart_arrival_light_core.ts, final_fx.ts writes them);
//  - the cooling: the model's skin (final_death_skin.ts) white-hot to red to
//    grey; embers off the red, the cracks splitting it (a spall of stone, a
//    flash of the last heat), grey ash drifting up and away off the husk;
//  - the heart: the tear's burst of light and broken stone (one instanced
//    draw of the colossus's own chunks, landing and staying round the
//    husk), the crystal's heartbeat sparks while it hangs, the launch's
//    ring, its comet tail (the arrival's beam core program on a tapered
//    cylinder) and sparks up into the north, the sky's flare;
//  - no portal: the way out stays shut until the scene hands back (the
//    room's own exit, heart_portal_core.ts heartExitSinceShown);
//  - the scene's sounds on their beats (existing samples).
// Cosmetic layers thin on the low tier (the particles, the debris share, the
// tail's soft halo and the sky's wide flare, `DEATH_SECONDARY_LAYERS`) and
// under reduced motion (the thuds, the flashes' size); every beat plays on
// every tier.
//
// Rules (src/render/CLAUDE.md): every material is built in the constructor
// under the host's root, before the host's gated attach (the compile gate
// links it with the arrival's); no light; fixed meshes and pools, no
// per-frame allocation; disposed with the host.

import * as THREE from 'three';
import { sfx } from '../../game/sfx';
import { SMITH_HEART_VEIN_COLORS } from '../../sim/content/smith_heart_layout';
import { sharedUniforms } from '../gfx';
import type { SanctumPuffOptions } from '../gravewyrm_sanctum_fx/sanctum_fx_core';
import { radialGlowTexture } from '../textures';
import { DEATH_SECONDARY_LAYERS } from './entrance_budget_core';
import type { FinalArrivalHost } from './final_arrival_beam';
import { ARRIVAL_BEAM_VERT, ARRIVAL_CORE_FRAG } from './final_arrival_glsl';
import {
  DEATH_CRACKS,
  DEATH_CROWN_CRACK,
  DEATH_CROWN_LAND,
  DEATH_CROWN_SHARD,
  DEATH_CROWN_SPLIT,
  DEATH_DEBRIS,
  DEATH_END,
  DEATH_GONE,
  DEATH_HOVER_LIFT,
  DEATH_KNEE_STRIKE,
  DEATH_LAST_SMOKE,
  DEATH_LAUNCH,
  DEATH_OUT_ORDER,
  DEATH_SHAKES,
  DEATH_SOUNDS,
  DEATH_TEAR,
  type DeathTemperLook,
  deathAltar,
  deathAsh,
  deathBeatCrossed,
  deathCrownShardAt,
  deathDebrisAt,
  deathDebrisKept,
  deathSkyFlareLen,
  deathTemper,
  deathVeinOutAt,
} from './final_death_core';
import { FinalDeathFaceFx } from './final_death_face_fx';
import { FinalDeathRentFx } from './final_death_rent_fx';
import { FinalDeathSkin } from './final_death_skin';
import { colossusChunk, colossusRockMaterial } from './final_kit_shapes';

/** What the host lends: the arrival's host (particles, flashes, the camera's
 *  thud, dice, the floor) and the reduced-motion switch. */
export interface FinalDeathHost extends FinalArrivalHost {
  reducedMotion(): boolean;
}

/** The frame the host hands over: the scene's clock (`t`, -1 none) and the
 *  last frame's, whether it is a dev replay on a living body, the slot's
 *  origin, the body's feet (world yards) and its chest (instance-local, held
 *  from the tear), its facing, the crystal (world, where final_fx.ts flies
 *  it) and the exit portal (world). */
export interface FinalDeathFrame {
  t: number;
  prev: number;
  replay: boolean;
  ox: number;
  oz: number;
  footX: number;
  footY: number;
  footZ: number;
  chestX: number;
  chestY: number;
  chestZ: number;
  facing: number;
  /** The body's drawn standing height (yards). */
  height: number;
  crystalX: number;
  crystalY: number;
  crystalZ: number;
  portalX: number;
  portalY: number;
  portalZ: number;
  /** The head socket (world, live): the crown's shard breaks off over it. */
  headX: number;
  headY: number;
  headZ: number;
  dt: number;
}

const rgb = (hex: number): readonly [number, number, number] => {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b] as const;
};
const VEIN_RGB = DEATH_OUT_ORDER.map((v) => rgb(SMITH_HEART_VEIN_COLORS[v]));
const WHITE: readonly [number, number, number] = [1, 0.96, 0.88];
const GOLD: readonly [number, number, number] = [1, 0.84, 0.5];
const EMBER: readonly [number, number, number] = [1, 0.36, 0.08];
const DUST: readonly [number, number, number] = [0.4, 0.36, 0.34];
const STONE: readonly [number, number, number] = [0.2, 0.17, 0.16];
const ASH: readonly [number, number, number] = [0.46, 0.44, 0.42];
const FLAKE: readonly [number, number, number] = [0.2, 0.19, 0.18];
const FLAKE_HOT: readonly [number, number, number] = [0.9, 0.3, 0.08];
const SMOKE: readonly [number, number, number] = [0.3, 0.29, 0.28];
const UP = new THREE.Vector3(0, 1, 0);
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
const _axis = new THREE.Vector3();
const _deb = { side: 0, fwd: 0, y: 0, scale: 0, turn: 0 };
const _crown = { side: 0, fwd: 0, y: 0, turn: 0, scale: 0 };
const _struck = { x: 0, y: 0, z: 0 };
/** Reused puff sizes and heading (no per-particle allocation). */
const SIZE_EMBER: readonly [number, number] = [0.5, 0.08];
const SIZE_FLAKE: readonly [number, number] = [0.22, 0.16];
const SIZE_WISP: readonly [number, number] = [2.5, 7];
const SIZE_SPARK: readonly [number, number] = [0.9, 0.12];
const SIZE_TAIL: readonly [number, number] = [1.5, 0.22];
const DIR: [number, number, number] = [0, 1, 0];
/** The comet tail's length (yards) and radius at the head. */
const TAIL = { length: 46, radius: 1.5 } as const;

export class FinalDeathFx {
  private readonly group = new THREE.Group();
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly tail: THREE.Mesh;
  private readonly tailMat: THREE.ShaderMaterial;
  private readonly tailHalo: THREE.Sprite;
  private readonly skyFlare: THREE.Sprite;
  private readonly debris: THREE.InstancedMesh;
  private readonly skin = new FinalDeathSkin();
  /** The close-up's eyes, rim and embers; the vault tearing open overhead. */
  private readonly face: FinalDeathFaceFx;
  private readonly rent: FinalDeathRentFx;
  private readonly temper: DeathTemperLook = { glow: 1, white: 0, red: 0, grey: 0 };
  /** The low tier sheds the cosmetic doubles (entrance_budget_core.ts). */
  private readonly rich: boolean;
  private emberDebt = 0;
  private ashDebt = 0;
  private wispDebt = 0;
  private sparkDebt = 0;
  /** The crystal's world point last frame (its tail and sparks). */
  private readonly lastCrystal = { x: 0, y: 0, z: 0, set: false };
  /** The kneel's foot point and facing, held from the tear (the debris
   *  lands round where the body knelt). */
  private readonly torn = { x: 0, y: 0, z: 0, chestY: 0, facing: 0, set: false };
  /** Where the crown's shard broke off (held from its crack), and the
   *  floor under it. */
  private readonly crown = { x: 0, y: 0, z: 0, floor: 0, facing: 0, set: false };
  private readonly puffO: SanctumPuffOptions = {
    speed: 3,
    life: 1,
    size: [1, 0.2],
    color: WHITE,
    alpha: 1,
    pool: 'glow',
  };

  constructor(
    root: THREE.Group,
    private readonly host: FinalDeathHost,
  ) {
    this.rich = host.secondary;
    this.group.name = 'smithHeartFinalDeath';
    this.group.visible = false;
    root.add(this.group);
    // ---- the crystal's comet tail: the arrival's beam core program ----
    const tailGeo = new THREE.CylinderGeometry(0.12, 1, 1, 24, 8, true).translate(0, 0.5, 0);
    this.geometries.push(tailGeo);
    this.tailMat = new THREE.ShaderMaterial({
      name: 'smithHeartDeathTail',
      uniforms: {
        uTime: sharedUniforms.uTime,
        uHeight: { value: TAIL.length },
        uGlow: { value: 0 },
      },
      vertexShader: ARRIVAL_BEAM_VERT,
      fragmentShader: ARRIVAL_CORE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      fog: false,
      side: THREE.DoubleSide,
    });
    this.materials.push(this.tailMat);
    this.tail = new THREE.Mesh(tailGeo, this.tailMat);
    this.tail.name = 'smithHeartDeathTail';
    this.tail.frustumCulled = false;
    this.tail.renderOrder = 4;
    this.tail.visible = false;
    this.group.add(this.tail);
    // ---- the billboards: the tail's halo, the sky's flare ----
    const glowTex = typeof document !== 'undefined' ? radialGlowTexture() : null;
    const sprite = (name: string, color: number): THREE.Sprite => {
      const m = new THREE.SpriteMaterial({
        map: glowTex,
        color,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
        fog: false,
        name,
      });
      this.materials.push(m);
      const s = new THREE.Sprite(m);
      s.name = name;
      s.visible = false;
      s.frustumCulled = false;
      this.group.add(s);
      return s;
    };
    this.tailHalo = sprite(DEATH_SECONDARY_LAYERS[0], 0xffe2b0);
    this.skyFlare = sprite(DEATH_SECONDARY_LAYERS[1], 0xfff4dc);
    // ---- the husk's broken stone: one instanced draw, lit like the body's
    // own orbiting rocks (final_body_fx.ts: the same material, one program) ----
    const rockGeo = colossusChunk();
    this.geometries.push(rockGeo);
    const rockMat = colossusRockMaterial('smithHeartDeathDebris');
    // The cooled husk's stone: dark and dull (a colour, never a program change).
    rockMat.color.setHex(0x9a948c);
    rockMat.emissiveIntensity = 0.12;
    this.materials.push(rockMat);
    // One instance per thrown piece, and the crown's shard last.
    this.debris = new THREE.InstancedMesh(rockGeo, rockMat, DEATH_DEBRIS.length + 1);
    this.debris.name = 'smithHeartDeathDebris';
    this.debris.frustumCulled = false;
    this.debris.castShadow = false;
    this.debris.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i <= DEATH_DEBRIS.length; i++)
      this.debris.setMatrixAt(i, _m.makeScale(0, 0, 0));
    this.debris.visible = false;
    this.group.add(this.debris);
    this.face = new FinalDeathFaceFx(this.group, host);
    this.rent = new FinalDeathRentFx(this.group, host);
  }

  /** Paint the scene at the frame's clock (the moments fire as they pass). */
  update(f: FinalDeathFrame): void {
    // The skin: the cooling metal while the scene plays and the corpse
    // stays; the model's own the moment a replay ends.
    if (f.t >= 0 && !(f.replay && f.t >= DEATH_END))
      this.skin.apply(deathTemper(f.t, f.replay, this.temper));
    else if (this.skin.holding) this.skin.apply(null);
    const live = f.t >= 0 && f.t < DEATH_END;
    if (!live) {
      this.tail.visible = false;
      this.tailHalo.visible = false;
      this.skyFlare.visible = false;
      this.lastCrystal.set = false;
      if (f.t < 0 || f.replay) this.torn.set = false;
      this.face.update(-1, f.facing, f.height, f.dt);
      this.rent.update(-1, -1, 0, 0, 0, f.dt);
      // The stone lies round a corpse (a replay's end clears it).
      this.paintDebris(f);
      this.group.visible = this.debris.visible;
      return;
    }
    this.group.visible = true;
    if (!this.torn.set || f.t < DEATH_TEAR) {
      this.torn.x = f.footX;
      this.torn.y = f.footY;
      this.torn.z = f.footZ;
      this.torn.chestY = f.chestY;
      this.torn.facing = f.facing;
      this.torn.set = true;
    }
    this.paintDebris(f);
    this.cooling(f);
    this.face.update(f.t, f.facing, f.height, f.dt);
    this.rent.update(
      f.t,
      f.prev,
      f.ox + f.chestX,
      f.chestY + DEATH_HOVER_LIFT,
      f.oz + f.chestZ,
      f.dt,
      // The last ray lands on its back and shoulders, behind the hollow
      // chest: a rim of light on the grey stone, never a veil over its front.
      f.ox + f.chestX - Math.sin(f.facing) * f.height * 0.26,
      f.chestY + f.height * 0.12,
      f.oz + f.chestZ - Math.cos(f.facing) * f.height * 0.26,
    );
    this.paintCrystal(f);
    this.moments(f);
    this.sounds(f);
  }

  /** Nothing in view (no boss): the scene's draws off, the skin given back. */
  hide(): void {
    if (this.group.visible) this.group.visible = false;
    if (this.skin.holding) this.skin.apply(null);
  }

  /** The cooling body: embers lifting off the red, grey ash drifting up and
   *  away off the cold stone. */
  private cooling(f: FinalDeathFrame): void {
    const h = this.host;
    const P = h.particles;
    const a = deathAsh(f.t);
    const H = Math.max(4, f.chestY - f.footY);
    const o = this.puffO;
    this.emberDebt += f.dt * 60 * a.embers * h.density;
    while (this.emberDebt >= 1) {
      this.emberDebt -= 1;
      const ang = h.rand() * Math.PI * 2;
      const r = H * (0.15 + 0.3 * h.rand());
      o.speed = 0.6 + h.rand();
      o.up = 2 + h.rand() * 2.5;
      o.life = 1.4 + h.rand() * 0.8;
      o.size = SIZE_EMBER;
      o.color = h.rand() < 0.3 ? GOLD : EMBER;
      o.alpha = 1;
      o.pool = 'glow';
      o.dir = undefined;
      o.spread = undefined;
      o.drag = 0.6;
      o.gravity = undefined;
      o.radius = undefined;
      o.floor = undefined;
      P.puff(
        f.footX + Math.cos(ang) * r,
        f.footY + H * (0.2 + 1.0 * h.rand()),
        f.footZ + Math.sin(ang) * r,
        1,
        o,
      );
    }
    // Ash: flakes of the crust peeling off and tumbling away on the
    // Heart's slow draught (the first still glowing at their edge), never a
    // plume.
    this.ashDebt = Math.min(10, this.ashDebt + f.dt * 70 * a.ash * h.density);
    while (this.ashDebt >= 1) {
      this.ashDebt -= 1;
      const ang = h.rand() * Math.PI * 2;
      const r = H * (0.2 + 0.28 * h.rand());
      DIR[0] = Math.cos(ang) * 0.8 + 0.3;
      DIR[1] = 0.25 + 0.5 * h.rand();
      DIR[2] = Math.sin(ang) * 0.8 + 0.4;
      o.speed = 1 + h.rand() * 2.2;
      o.up = undefined;
      o.life = 2.2 + h.rand() * 1.6;
      o.size = SIZE_FLAKE;
      o.color = h.rand() < 0.2 * (1 - this.temper.grey) ? FLAKE_HOT : FLAKE;
      o.alpha = 0.95;
      o.pool = undefined;
      o.dir = DIR;
      o.spread = 0.6;
      o.drag = 0.5;
      o.gravity = 1.2;
      o.radius = undefined;
      o.floor = f.footY;
      P.puff(
        f.footX + Math.cos(ang) * r,
        f.footY + H * (0.25 + 0.95 * h.rand()),
        f.footZ + Math.sin(ang) * r,
        1,
        o,
      );
    }
    // Thin smoke off the hot metal, spreading wide as it rises (a haze, not
    // a column), dying with the heat.
    this.wispDebt = Math.min(4, this.wispDebt + f.dt * 5 * a.embers * h.density);
    while (this.wispDebt >= 1) {
      this.wispDebt -= 1;
      const ang = h.rand() * Math.PI * 2;
      const r = H * (0.15 + 0.3 * h.rand());
      DIR[0] = Math.cos(ang) * 0.9;
      DIR[1] = 0.7;
      DIR[2] = Math.sin(ang) * 0.9;
      o.speed = 1.6 + h.rand();
      o.up = undefined;
      o.life = 2.4;
      o.size = SIZE_WISP;
      o.color = SMOKE;
      o.alpha = 0.14;
      o.pool = undefined;
      o.dir = DIR;
      o.spread = 0.9;
      o.drag = 0.9;
      o.gravity = undefined;
      o.radius = undefined;
      o.floor = undefined;
      P.puff(
        f.footX + Math.cos(ang) * r,
        f.footY + H * (0.5 + 0.6 * h.rand()),
        f.footZ + Math.sin(ang) * r,
        1,
        o,
      );
    }
  }

  /** The crystal's tail and sparks: a heartbeat of motes while it hangs, a
   *  comet up into the northern sky once it is called. */
  private paintCrystal(f: FinalDeathFrame): void {
    const h = this.host;
    const flying = f.t >= DEATH_LAUNCH && f.t < DEATH_GONE;
    const hanging = f.t >= DEATH_TEAR && f.t < DEATH_LAUNCH;
    const x = f.crystalX;
    const y = f.crystalY;
    const z = f.crystalZ;
    const last = this.lastCrystal;
    // The tail: from the head back along the way it came.
    this.tail.visible = flying && last.set;
    this.tailHalo.visible = flying && this.rich;
    if (flying && last.set) {
      _v.set(last.x - x, last.y - y, last.z - z);
      if (_v.lengthSq() > 1e-6) {
        _v.normalize();
        _q.setFromUnitVectors(UP, _v);
        this.tail.quaternion.copy(_q);
      }
      const k = (f.t - DEATH_LAUNCH) / (DEATH_GONE - DEATH_LAUNCH);
      const len = TAIL.length * (0.4 + 0.9 * Math.min(1, k * 2));
      this.tail.position.set(x, y, z);
      this.tail.scale.set(TAIL.radius, len, TAIL.radius);
      this.tailMat.uniforms.uHeight.value = len;
      this.tailMat.uniforms.uGlow.value = 1.2 * (1 - 0.3 * k);
      // The halo trails a little behind the head and stays small, so the
      // gem itself reads crisp against it.
      this.tailHalo.position.set(
        x + _v.x * len * 0.18,
        y + _v.y * len * 0.18,
        z + _v.z * len * 0.18,
      );
      this.tailHalo.scale.setScalar(12 + 14 * k);
      (this.tailHalo.material as THREE.SpriteMaterial).opacity = 0.38;
    }
    // Sparks: a slow heartbeat of gold motes while it hangs; a stream along
    // the stretch it covered this frame while it flies.
    if (hanging || flying) {
      const rate = flying ? 320 : 40;
      this.sparkDebt += f.dt * rate * h.density;
      const o = this.puffO;
      while (this.sparkDebt >= 1) {
        this.sparkDebt -= 1;
        const s = h.rand();
        const along = last.set && flying;
        const px = along ? last.x + (x - last.x) * s : x;
        const py = along ? last.y + (y - last.y) * s : y;
        const pz = along ? last.z + (z - last.z) * s : z;
        const pick = h.rand();
        o.speed = flying ? 2 + h.rand() * 3 : 1.5 + h.rand() * 1.5;
        o.up = flying ? 0 : 0.6;
        o.life = flying ? 1.1 : 0.9;
        o.size = flying ? SIZE_TAIL : SIZE_SPARK;
        o.color = pick < 0.4 ? WHITE : pick < 0.75 ? GOLD : VEIN_RGB[Math.floor(pick * 16) % 4];
        o.alpha = 1;
        o.pool = 'glow';
        o.dir = undefined;
        o.spread = undefined;
        o.drag = 1.0;
        o.gravity = undefined;
        o.radius = flying ? 0.8 : 1.2;
        o.floor = py - 80;
        h.particles.puff(px, py, pz, 1, o);
      }
    }
    // The sky's flare where it pierces the cloud: spent before the last
    // ray (its sprite is drawn over the room, a veil over every low shot).
    const sky = f.t - (DEATH_GONE - 0.15);
    const skyLen = deathSkyFlareLen();
    this.skyFlare.visible = this.rich && sky >= 0 && sky < skyLen;
    if (this.skyFlare.visible) {
      this.skyFlare.position.set(last.x, last.y, last.z);
      const k = sky / skyLen;
      this.skyFlare.scale.setScalar(140 + 260 * k);
      (this.skyFlare.material as THREE.SpriteMaterial).opacity = 0.75 * (1 - k) * (1 - k);
    }
    // Held where it vanished once gone (the sky's flare sits there).
    if (flying || hanging) {
      last.x = x;
      last.y = y;
      last.z = z;
      last.set = true;
    } else if (f.t < DEATH_TEAR) last.set = false;
  }

  /** The husk's broken stone: thrown at the tear, tumbling, landing round
   *  where it knelt, and lying there with the corpse. */
  private paintDebris(f: FinalDeathFrame): void {
    const age = f.t - DEATH_TEAR;
    if (age < 0 || !this.torn.set) {
      this.debris.visible = false;
      return;
    }
    this.debris.visible = true;
    this.paintCrown(f);
    // Long settled: the stone lies still (no matrix rewrite).
    if (age > 4 && f.prev - DEATH_TEAR > 4) return;
    const T = this.torn;
    const s = Math.sin(T.facing);
    const c = Math.cos(T.facing);
    const H = Math.max(4, T.chestY - T.y);
    for (let i = 0; i < DEATH_DEBRIS.length; i++) {
      const piece = DEATH_DEBRIS[i];
      if (!deathDebrisKept(i, this.host.density)) {
        this.debris.setMatrixAt(i, _m.makeScale(0, 0, 0));
        continue;
      }
      const born = H * piece.from;
      const d = deathDebrisAt(piece, age, born - 0.4, _deb);
      // forward (sin f, cos f); the body's left (cos f, -sin f).
      const x = T.x + s * d.fwd + c * d.side;
      const z = T.z + c * d.fwd - s * d.side;
      _axis.set(Math.sin(i * 1.7), 0.6, Math.cos(i * 2.3)).normalize();
      _q.setFromAxisAngle(_axis, d.turn);
      _q2.setFromAxisAngle(UP, i * 0.9);
      _q.multiply(_q2);
      const sc = Math.max(0, d.scale);
      _m.compose(_v.set(x, T.y + born + d.y + sc * 0.3, z), _q, _s.set(sc, sc * 0.8, sc * 1.1));
      this.debris.setMatrixAt(i, _m);
    }
    this.debris.instanceMatrix.needsUpdate = true;
  }

  /** The crown's shard: held where it breaks off the halo until its crack,
   *  trembling, falling, then lying where it struck. */
  private paintCrown(f: FinalDeathFrame): void {
    const C = this.crown;
    if (f.t < DEATH_CROWN_CRACK || !C.set) {
      C.x = f.headX;
      C.y = f.headY + DEATH_CROWN_SHARD.up;
      C.z = f.headZ;
      C.facing = f.facing;
      C.floor = this.host.groundY(f.headX, f.headZ);
      C.set = true;
    }
    const i = DEATH_DEBRIS.length;
    // Long struck: it lies still (no matrix rewrite).
    if (f.t > DEATH_CROWN_LAND + 1 && f.prev > DEATH_CROWN_LAND + 1) return;
    const s = Math.sin(C.facing);
    const c = Math.cos(C.facing);
    const d = deathCrownShardAt(f.t, Math.max(0, C.y - C.floor - 0.5), _crown);
    if (d.scale <= 0) {
      this.debris.setMatrixAt(i, _m.makeScale(0, 0, 0));
      this.debris.instanceMatrix.needsUpdate = true;
      return;
    }
    const side = DEATH_CROWN_SHARD.side + d.side;
    const x = C.x + s * d.fwd + c * side;
    const z = C.z + c * d.fwd - s * side;
    _axis.set(0.4, 0.3, 1).normalize();
    _q.setFromAxisAngle(_axis, d.turn);
    const sc = d.scale;
    _m.compose(_v.set(x, C.y + d.y, z), _q, _s.set(sc * 1.3, sc * 0.7, sc));
    this.debris.setMatrixAt(i, _m);
    this.debris.instanceMatrix.needsUpdate = true;
  }

  /** Where the crown's shard struck (world), for its sound and its dust. */
  private crownStruck(out: { x: number; y: number; z: number }): void {
    const C = this.crown;
    const s = Math.sin(C.facing);
    const c = Math.cos(C.facing);
    const side = DEATH_CROWN_SHARD.side + DEATH_CROWN_SHARD.out;
    out.x = C.x + s * 0.6 + c * side;
    out.z = C.z + c * 0.6 - s * side;
    out.y = C.floor;
  }

  /** The beats as they pass (never replayed for a body first seen long
   *  dead: the host hands a clock long past them). */
  private moments(f: FinalDeathFrame): void {
    const prev = f.prev;
    const t = f.t;
    if (prev < 0 || t <= prev) return;
    const h = this.host;
    const P = h.particles;
    const rm = h.reducedMotion() ? 0.55 : 1;
    const cx = f.ox + f.chestX;
    const cz = f.oz + f.chestZ;
    // The knee striking the floor.
    if (deathBeatCrossed(prev, t, DEATH_KNEE_STRIKE)) {
      P.puff(f.footX, f.footY + 0.4, f.footZ, Math.round(36 * h.density) + 6, {
        speed: 10,
        up: 1.5,
        life: 1.8,
        size: [2, 6.5],
        color: DUST,
        alpha: 0.45,
        drag: 1.4,
        radius: 3,
      });
      P.shockRing(f.footX, f.footZ, 0xffe6b8, 18, 0.7);
      h.flash(cx, f.chestY, cz, 26 * rm, 0.6, 0xfff0d8);
      h.shakeNear(f.footX, f.footZ, DEATH_SHAKES.knee.amount, DEATH_SHAKES.knee.reach);
    }
    // Each vein's last light: its altar flares in its colour and dies.
    for (let i = 0; i < DEATH_OUT_ORDER.length; i++) {
      if (!deathBeatCrossed(prev, t, deathVeinOutAt(i))) continue;
      const p = deathAltar(DEATH_OUT_ORDER[i]);
      const x = f.ox + p.x;
      const z = f.oz + p.z;
      const y = h.groundY(x, z);
      const col = SMITH_HEART_VEIN_COLORS[DEATH_OUT_ORDER[i]];
      // A last burst off the altar itself, a column of its colour rising
      // (no ground ring: from high over the room a thin ring reads as a
      // target marker, never as the altar).
      h.flash(x, y + 4, z, 40 * rm, 0.8, col);
      h.flash(x, y + 12, z, 26 * rm, 1.2, col);
      P.puff(x, y + 1.5, z, Math.round(70 * h.density) + 12, {
        speed: 4,
        up: 14,
        life: 2,
        size: [1, 0.12],
        color: VEIN_RGB[i],
        alpha: 1,
        pool: 'glow',
        radius: 1.6,
        drag: 0.9,
      });
      // The body answers each: its chest throbs in that colour.
      h.flash(cx, f.chestY, cz, 14 * rm, 0.45, col);
      h.shakeNear(x, z, DEATH_SHAKES.vein.amount, DEATH_SHAKES.vein.reach);
    }
    // The cooling stone cracks: a spall of stone, the last heat flashing.
    for (let i = 0; i < DEATH_CRACKS.length; i++) {
      if (!deathBeatCrossed(prev, t, DEATH_CRACKS[i])) continue;
      const H = Math.max(4, f.chestY - f.footY);
      const a = i * 2.1 + f.facing;
      const x = f.footX + Math.sin(a) * H * 0.3;
      const z = f.footZ + Math.cos(a) * H * 0.3;
      const y = f.footY + H * (0.45 + 0.12 * i);
      h.flash(x, y, z, (9 - i) * rm, 0.3, i < 2 ? 0xff6a2a : 0xb83a18);
      P.puff(x, y, z, Math.round(18 * h.density) + 4, {
        speed: 4,
        up: 2,
        life: 1.4,
        size: [0.45, 0.35],
        color: STONE,
        alpha: 1,
        gravity: 22,
        radius: 0.8,
      });
      P.puff(x, y, z, Math.round(12 * h.density) + 2, {
        speed: 3,
        up: 1,
        life: 1.8,
        size: [1.4, 3.5],
        color: ASH,
        alpha: 0.35,
        drag: 1.2,
        radius: 1,
      });
      h.shakeNear(x, z, DEATH_SHAKES.crack.amount, DEATH_SHAKES.crack.reach);
    }
    if (deathBeatCrossed(prev, t, DEATH_LAST_SMOKE)) {
      // The last heat leaves it: one soft breath of smoke off the whole husk.
      const H = Math.max(4, f.chestY - f.footY);
      for (let i = 0; i < Math.round(26 * h.density) + 8; i++) {
        const a = h.rand() * Math.PI * 2;
        const r = H * (0.2 + 0.35 * h.rand());
        P.puff(
          f.footX + Math.cos(a) * r,
          f.footY + H * (0.2 + 1.0 * h.rand()),
          f.footZ + Math.sin(a) * r,
          1,
          {
            speed: 2 + h.rand() * 2,
            life: 2.6 + h.rand(),
            size: [3, 9],
            color: SMOKE,
            alpha: 0.3,
            dir: [Math.cos(a), 0.9, Math.sin(a)],
            spread: 0.5,
            drag: 1.1,
          },
        );
      }
    }
    if (deathBeatCrossed(prev, t, DEATH_TEAR)) {
      // The crystal rips out: white-gold light and broken stone.
      h.flash(cx, f.chestY, cz, 34 * rm, 0.5, 0xffffff);
      h.flash(cx, f.chestY + 2, cz, 56 * rm, 0.9, 0xffe0a8);
      P.shockRing(f.footX, f.footZ, 0xffe6b8, 22, 0.9, { wake: 0.25, crest: 0.07, strength: 0.7 });
      const fx = Math.sin(f.facing);
      const fz = Math.cos(f.facing);
      for (let i = 0; i < Math.round(80 * h.density) + 14; i++) {
        const a = h.rand() * Math.PI * 2;
        const fw = 0.6 + h.rand() * 0.6;
        P.puff(cx, f.chestY, cz, 1, {
          speed: 16 + h.rand() * 14,
          life: 0.9,
          size: [0.8, 0.12],
          color: i % 3 === 0 ? WHITE : GOLD,
          alpha: 1,
          pool: 'glow',
          dir: [fx * fw + Math.cos(a) * 0.7, 0.1 + h.rand() * 0.8, fz * fw + Math.sin(a) * 0.7],
          spread: 0.15,
          drag: 0.8,
        });
      }
      P.puff(cx, f.chestY - 1, cz, Math.round(24 * h.density) + 4, {
        speed: 7,
        up: 1,
        life: 2.2,
        size: [2.4, 6.5],
        color: ASH,
        alpha: 0.4,
        drag: 1.3,
        radius: 2,
      });
      h.shakeNear(cx, cz, DEATH_SHAKES.tear.amount, DEATH_SHAKES.tear.reach);
    }
    if (deathBeatCrossed(prev, t, DEATH_LAUNCH)) {
      // Called: a ring of light thrown down off it, and it is gone upward.
      h.flash(f.crystalX, f.crystalY, f.crystalZ, 48 * rm, 0.6, 0xffffff);
      P.shockRing(f.footX, f.footZ, 0xfff0d0, 34, 1.2, { wake: 0.1, crest: 0.06, strength: 0.6 });
      P.puff(f.crystalX, f.crystalY, f.crystalZ, Math.round(60 * h.density) + 10, {
        speed: 14,
        life: 1,
        size: [0.9, 0.12],
        color: GOLD,
        alpha: 1,
        pool: 'glow',
        drag: 0.9,
        radius: 0.8,
      });
      h.shakeNear(f.footX, f.footZ, DEATH_SHAKES.launch.amount, DEATH_SHAKES.launch.reach);
    }
    if (deathBeatCrossed(prev, t, DEATH_GONE - 0.15)) {
      h.flash(f.crystalX, f.crystalY, f.crystalZ, 120 * rm, 1.4, 0xfff4dc);
    }
    if (deathBeatCrossed(prev, t, DEATH_CROWN_CRACK + DEATH_CROWN_SPLIT)) {
      // The shard splits off the halo: a breath of grit where it broke.
      const C = this.crown;
      P.puff(C.x, C.y, C.z, Math.round(10 * h.density) + 3, {
        speed: 1.2,
        up: 0.4,
        life: 1.4,
        size: [0.5, 0.1],
        color: DUST,
        alpha: 0.8,
        pool: 'smoke',
        radius: 0.8,
        drag: 0.8,
      });
    }
    if (deathBeatCrossed(prev, t, DEATH_CROWN_LAND)) {
      // It strikes the floor: one dry puff of stone dust, low and wide.
      this.crownStruck(_struck);
      P.puff(_struck.x, _struck.y + 0.4, _struck.z, Math.round(26 * h.density) + 6, {
        speed: 3.2,
        up: 0.9,
        life: 1.8,
        size: [1.2, 0.3],
        color: DUST,
        alpha: 0.85,
        pool: 'smoke',
        radius: 1.2,
        drag: 0.85,
      });
    }
  }

  /** The sounds on their beats (only for a scene seen crossing them). */
  private sounds(f: FinalDeathFrame): void {
    const prev = f.prev;
    const t = f.t;
    if (prev < 0 || t <= prev) return;
    const h = this.host;
    for (const snd of DEATH_SOUNDS) {
      if (!deathBeatCrossed(prev, t, snd.at)) continue;
      let x = f.footX;
      let y = f.footY + 4;
      let z = f.footZ;
      if (snd.where === 'crystal') {
        x = f.crystalX;
        y = f.crystalY;
        z = f.crystalZ;
      } else if (snd.where === 'altar' && snd.vein !== undefined) {
        const p = deathAltar(snd.vein);
        x = f.ox + p.x;
        z = f.oz + p.z;
        y = h.groundY(x, z) + 2;
      } else if (snd.where === 'crown') {
        this.crownStruck(_struck);
        x = _struck.x;
        y = _struck.y + 1;
        z = _struck.z;
      }
      sfx.playAt(snd.key, x, y, z, {
        gain: snd.gain,
        rate: snd.rate,
        cooldown: 0.05,
        jitter: false,
        priority: true,
      });
    }
  }

  dispose(): void {
    this.skin.restore();
    this.face.dispose();
    this.rent.dispose();
    this.group.removeFromParent();
    this.debris.dispose();
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
