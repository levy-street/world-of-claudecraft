// What a school of fish looks like (sim/professions/fishing_schools.ts): dark
// silhouettes circling just under the surface, the prized few larger and lit in
// their own color, fish of the school's kinds breaking the water, and slow rings
// spreading over it. Everything is four instanced draws whatever the number of
// schools in view. Where the fish are is actionable, so nothing here reads a
// graphics tier.
//
// The meshes are built once at boot and stay hidden until the renderer's compile
// gate has linked them, so a school sailing into view never links a program.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  TOURNAMENT_POOL_CATCH,
  TOURNAMENT_SPECIES_IDS,
  type TournamentSpeciesId,
} from '../sim/content/fishing_tournament';
import { waterLevel } from '../sim/world';
import { loadGltf } from './assets/loader';
import { fishLeapPose, loadedLeapingFish } from './fish';
import { fishTint } from './fish_tint_core';
import { surfaceMat } from './gfx';
import {
  TOURNAMENT_FISH_SCALE,
  TOURNAMENT_FISH_URL,
  tournamentFishFromScene,
  tournamentFishGeometry,
} from './tournament_fish_models';

/** Schools drawn at once: the nearest ones to the player. */
const MAX_SHOWN = 5;
const SHOW_RADIUS = 150;
const SILHOUETTES = 16;
/** A fixed look per pool: the numbers it holds are hidden, so it must not count. */
const PRIZED_SILHOUETTES = 4;
const JUMPERS = 4;
/** A rich pool (a School) shows twice the fish over a wider patch. */
const RICH = 2;
const RICH_SPREAD = 1.3;
const RINGS = 3;
const SURFACE_LIFT = 0.16;
const LEAP_SEC = 1.15;
const LEAP_HEIGHT = 1.7;
const LEAP_TRAVEL = 2.6;

export interface DrawnSchool {
  readonly id: number;
  readonly x: number;
  readonly z: number;
  readonly regularItemIds: readonly string[];
  readonly prizedItemId: string;
  readonly rich: boolean;
}

interface Shown {
  school: DrawnSchool;
  /** Per-jumper leap clock: negative while under water. */
  clocks: number[];
  leaps: number[];
}

/** A flat fish seen from above, nose along +z. */
function silhouetteGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.62);
  shape.quadraticCurveTo(0.24, 0.3, 0.16, -0.14);
  shape.lineTo(0.05, -0.4);
  shape.lineTo(0.22, -0.68);
  shape.lineTo(0, -0.56);
  shape.lineTo(-0.22, -0.68);
  shape.lineTo(-0.05, -0.4);
  shape.lineTo(-0.16, -0.14);
  shape.quadraticCurveTo(-0.24, 0.3, 0, 0.62);
  const geo = new THREE.ShapeGeometry(shape, 5);
  geo.rotateX(Math.PI / 2);
  return geo;
}

function jumperGeometry(): THREE.BufferGeometry {
  const body = new THREE.SphereGeometry(0.2, 10, 7);
  body.scale(0.5, 0.85, 2.3);
  const tail = new THREE.ConeGeometry(0.28, 0.42, 5);
  tail.rotateX(-Math.PI / 2);
  tail.scale(0.22, 1, 1);
  tail.translate(0, 0.02, -0.58);
  const fin = new THREE.ConeGeometry(0.12, 0.24, 4);
  fin.scale(0.25, 1, 1.4);
  fin.translate(0, 0.22, -0.02);
  return mergeGeometries([body, tail, fin]);
}

/** The fish model's painting reduced to light and shade, so the instance color
 *  alone says which fish this is. A copy: the ambient fish keep their paint. */
function tintable(source: THREE.Material | THREE.Material[]): THREE.Material {
  const material = (Array.isArray(source) ? source[0] : source).clone();
  material.customProgramCacheKey = () => 'fishSchoolTint';
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      diffuseColor.rgb = vec3(0.12 + 1.5 * dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)));`,
    );
  };
  return material;
}

const jumpersOf = (school: DrawnSchool): number => JUMPERS * (school.rich ? RICH : 1);

const m4 = new THREE.Matrix4();
const quat = new THREE.Quaternion();
const euler = new THREE.Euler();
const pos = new THREE.Vector3();
const scale = new THREE.Vector3();
const color = new THREE.Color();
/** How long a school waits for the fish model before leaping in plain bodies. */
const MODEL_WAIT_SEC = 12;
/** Lifts the tint over the model's dark painted flank. */
const TINT_GAIN = 1.35;

export class FishSchoolsVisual {
  readonly group = new THREE.Group();
  private readonly shadows: THREE.InstancedMesh;
  private readonly prized: THREE.InstancedMesh;
  private jumpers: THREE.InstancedMesh;
  /** The fish model's own node transform, baked into every instance (its
   *  quantized vertices must not be rewritten). */
  private readonly jumperBake = new THREE.Matrix4();
  private readonly rings: THREE.InstancedMesh;
  /** A Master Baiter Invitational pool's leapers: one mesh per species, in
   *  TOURNAMENT_SPECIES_IDS order, with its own model (tournament_fish_models.ts). */
  private readonly tourney: THREE.InstancedMesh[];
  private readonly tourneyN: number[];
  private readonly shown = new Map<number, Shown>();
  private readonly near: DrawnSchool[] = [];
  private time = 0;
  private ready = false;
  private began = false;
  private gate: ((root: THREE.Object3D) => Promise<unknown>) | null = null;

  constructor(
    private readonly onSplash?: (x: number, z: number, radius: number, strength: number) => void,
  ) {
    this.group.name = 'fishSchools';
    const flat = silhouetteGeometry();
    const water = (opacity: number, hex: number): THREE.MeshBasicMaterial =>
      new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
    this.shadows = new THREE.InstancedMesh(
      flat,
      water(0.74, 0x06202c),
      MAX_SHOWN * SILHOUETTES * RICH,
    );
    this.prized = new THREE.InstancedMesh(
      flat,
      water(0.85, 0xffffff),
      MAX_SHOWN * PRIZED_SILHOUETTES * RICH,
    );
    const ring = new THREE.RingGeometry(0.975, 1, 48);
    ring.rotateX(-Math.PI / 2);
    this.rings = new THREE.InstancedMesh(ring, water(0.2, 0xdff4ff), MAX_SHOWN * RINGS);
    this.jumpers = new THREE.InstancedMesh(
      jumperGeometry(),
      surfaceMat({ color: 0xffffff, roughness: 0.35 }),
      MAX_SHOWN * JUMPERS * RICH,
    );
    this.tourney = TOURNAMENT_SPECIES_IDS.map((id) => {
      const mesh = new THREE.InstancedMesh(
        tournamentFishGeometry(id),
        surfaceMat({ color: 0xffffff, vertexColors: true, roughness: 0.4 }),
        MAX_SHOWN * JUMPERS * RICH,
      );
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.renderOrder = 5;
      mesh.count = 0;
      this.group.add(mesh);
      return mesh;
    });
    this.tourneyN = this.tourney.map(() => 0);
    // The Blender models replace the code-built stand-ins when they arrive: same
    // attributes and material, so the swap links nothing new.
    void loadGltf(TOURNAMENT_FISH_URL)
      .then((gltf) => {
        for (const [i, id] of TOURNAMENT_SPECIES_IDS.entries()) {
          const geo = tournamentFishFromScene(gltf.scene, id);
          if (!geo) continue;
          this.tourney[i].geometry.dispose();
          this.tourney[i].geometry = geo;
        }
      })
      .catch(() => undefined);
    const order = [3, 4, 3, 5];
    for (const [i, mesh] of this.meshes().entries()) {
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.renderOrder = order[i];
      // Allocated up front: the color attribute is part of the program key.
      if (mesh === this.prized || mesh === this.jumpers) {
        for (let n = 0; n < mesh.count; n++) mesh.setColorAt(n, color.setHex(0xffffff));
      }
      this.group.add(mesh);
    }
    this.group.visible = false;
  }

  private meshes(): THREE.InstancedMesh[] {
    return [this.shadows, this.prized, this.rings, this.jumpers];
  }

  /** Link the four programs off the live frame; null draws ungated. */
  setCompileGate(gate: ((root: THREE.Object3D) => Promise<unknown>) | null): void {
    this.gate = gate;
  }

  /** Swap in the fish model, then link. Runs once, while still hidden, so no
   *  body changes on screen and the model's program is linked before a leap. */
  private begin(): void {
    const source = loadedLeapingFish();
    if (!source && this.time < MODEL_WAIT_SEC) return;
    this.began = true;
    if (source) this.useModel(source);
    const gate = this.gate;
    if (!gate) {
      this.ready = true;
      return;
    }
    const done = (): void => {
      this.ready = true;
    };
    void gate(this.group).then(done, done);
  }

  private useModel(source: THREE.Group): void {
    let body: THREE.Mesh | null = null;
    source.updateMatrixWorld(true);
    source.traverse((child) => {
      if (!body && child instanceof THREE.Mesh) body = child;
    });
    if (!body) return;
    const mesh: THREE.Mesh = body;
    const old = this.jumpers;
    this.jumpers = new THREE.InstancedMesh(mesh.geometry, tintable(mesh.material), old.count);
    this.jumpers.frustumCulled = false;
    this.jumpers.renderOrder = old.renderOrder;
    for (let n = 0; n < old.count; n++) this.jumpers.setColorAt(n, color.setHex(0xffffff));
    this.jumperBake.copy(mesh.matrixWorld);
    this.group.remove(old);
    this.group.add(this.jumpers);
    old.geometry.dispose();
    old.dispose();
  }

  update(dt: number, px: number, pz: number, schools: readonly DrawnSchool[]): void {
    this.time += dt;
    if (!this.began) this.begin();
    const near = this.near;
    near.length = 0;
    for (const s of schools) {
      if ((s.x - px) ** 2 + (s.z - pz) ** 2 < SHOW_RADIUS * SHOW_RADIUS) near.push(s);
    }
    if (near.length > MAX_SHOWN) {
      near.sort((a, b) => (a.x - px) ** 2 + (a.z - pz) ** 2 - (b.x - px) ** 2 - (b.z - pz) ** 2);
      near.length = MAX_SHOWN;
    }
    for (const id of this.shown.keys()) {
      if (!near.some((s) => s.id === id)) this.shown.delete(id);
    }
    const visible = this.ready && near.length > 0;
    if (this.group.visible !== visible) this.group.visible = visible;
    if (!visible) return;
    const y = waterLevel();
    let shadowN = 0;
    let prizedN = 0;
    let ringN = 0;
    let jumpN = 0;
    this.tourneyN.fill(0);
    for (const school of near) {
      let state = this.shown.get(school.id);
      if (!state) {
        state = {
          school,
          clocks: Array.from({ length: jumpersOf(school) }, (_, k) => -0.4 - k * 0.9),
          leaps: Array.from({ length: jumpersOf(school) }, (_, k) => k),
        };
        this.shown.set(school.id, state);
      }
      const plain = SILHOUETTES * (school.rich ? RICH : 1);
      const total = plain + PRIZED_SILHOUETTES * (school.rich ? RICH : 1);
      for (let k = 0; k < total; k++) {
        const isPrized = k >= plain;
        this.placeSwimmer(school, k, y, isPrized);
        if (isPrized) {
          this.prized.setMatrixAt(prizedN, m4);
          this.prized.setColorAt(prizedN++, color.setHex(fishTint(school.prizedItemId)));
        } else this.shadows.setMatrixAt(shadowN++, m4);
      }
      for (let k = 0; k < RINGS; k++) {
        const t = (this.time * 0.28 + k / RINGS + school.id * 0.17) % 1;
        pos.set(school.x, y + SURFACE_LIFT + 0.02, school.z);
        scale.setScalar((0.6 + t * 4.2) * (school.rich ? RICH_SPREAD : 1));
        this.rings.setMatrixAt(ringN++, m4.compose(pos, quat.identity(), scale));
      }
      const tournament = school.prizedItemId === TOURNAMENT_POOL_CATCH;
      for (let k = 0; k < jumpersOf(school); k++) {
        if (tournament) this.placeTournamentJumper(state, k, dt, y);
        else if (this.placeJumper(state, k, dt, y, jumpN)) jumpN++;
      }
    }
    for (const [i, mesh] of this.tourney.entries()) this.flush(mesh, this.tourneyN[i]);
    this.flush(this.shadows, shadowN);
    this.flush(this.prized, prizedN);
    this.flush(this.rings, ringN);
    this.flush(this.jumpers, jumpN);
  }

  private flush(mesh: THREE.InstancedMesh, count: number): void {
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  /** Fish circle the middle in two opposed shoals, each on its own orbit. */
  private placeSwimmer(school: DrawnSchool, k: number, y: number, prized: boolean): void {
    const seed = k * 2.399 + school.id * 0.7;
    const dir = prized ? -1 : 1;
    const spread = school.rich ? RICH_SPREAD : 1;
    const radius = ((prized ? 1.1 : 0.8) + ((k * 0.618) % 1) * (prized ? 1.5 : 2.9)) * spread;
    const drift = Math.sin(this.time * 0.5 + seed) * 0.3;
    const a = seed + dir * this.time * (0.95 - (radius / spread) * 0.14);
    pos.set(
      school.x + Math.cos(a) * (radius + drift),
      y + SURFACE_LIFT + (prized ? 0.02 : 0),
      school.z + Math.sin(a) * (radius + drift),
    );
    // Nose along the orbit's tangent, with the tail beat as a yaw wobble.
    const heading = Math.atan2(-Math.sin(a) * dir, Math.cos(a) * dir);
    euler.set(0, heading + Math.sin(this.time * 7 + seed) * 0.2, 0);
    scale.setScalar((prized ? 1.15 : 0.78) + ((k * 0.37) % 1) * 0.3);
    m4.compose(pos, quat.setFromEuler(euler), scale);
  }

  /** A tournament pool's leap: six darters, three bream and one kingjaw in ten,
   *  each in its own model and size. */
  private placeTournamentJumper(s: Shown, k: number, dt: number, y: number): void {
    const leap = this.advanceLeap(s, k, dt, y);
    if (leap < 0) return;
    const roll = leap % 10;
    const species: TournamentSpeciesId =
      roll < 6 ? 'spritefin_darter' : roll < 9 ? 'ribbonback_bream' : 'crowned_kingjaw';
    const i = TOURNAMENT_SPECIES_IDS.indexOf(species);
    scale.setScalar(TOURNAMENT_FISH_SCALE[species]);
    m4.compose(pos, quat.setFromEuler(euler), scale);
    this.tourney[i].setMatrixAt(this.tourneyN[i]++, m4);
  }

  /** Step one leaper's clock; while it is in the air, leave its place and
   *  attitude in pos/euler and return its leap number, else -1. */
  private advanceLeap(s: Shown, k: number, dt: number, y: number): number {
    const { school } = s;
    const was = s.clocks[k];
    s.clocks[k] += dt;
    const t = s.clocks[k];
    if (t < 0) return -1;
    const leap = s.leaps[k];
    const seed = leap * 2.399 + k * 1.31 + school.id;
    const ox = school.x + Math.cos(seed) * 1.9;
    const oz = school.z + Math.sin(seed) * 1.9;
    const heading = seed * 1.7;
    const prog = Math.min(1, t / LEAP_SEC);
    const x = ox + Math.sin(heading) * prog * LEAP_TRAVEL;
    const z = oz + Math.cos(heading) * prog * LEAP_TRAVEL;
    if (was < 0) this.onSplash?.(ox, oz, 0.36, 0.45);
    if (t >= LEAP_SEC) {
      this.onSplash?.(x, z, 0.46, 0.65);
      s.clocks[k] = -(1.2 + ((seed * 7.13) % 1) * 2.6);
      s.leaps[k] += jumpersOf(school);
      return -1;
    }
    const pose = fishLeapPose(t, LEAP_SEC, LEAP_HEIGHT);
    pos.set(x, y + pose.y, z);
    euler.set(-pose.pitch, heading, Math.sin(t * 9) * 0.25, 'YXZ');
    return leap;
  }

  private placeJumper(s: Shown, k: number, dt: number, y: number, slot: number): boolean {
    const { school } = s;
    const was = s.clocks[k];
    s.clocks[k] += dt;
    const t = s.clocks[k];
    if (t < 0) return false;
    const leap = s.leaps[k];
    const seed = leap * 2.399 + k * 1.31 + school.id;
    const ox = school.x + Math.cos(seed) * 1.9;
    const oz = school.z + Math.sin(seed) * 1.9;
    const heading = seed * 1.7;
    const prog = Math.min(1, t / LEAP_SEC);
    const x = ox + Math.sin(heading) * prog * LEAP_TRAVEL;
    const z = oz + Math.cos(heading) * prog * LEAP_TRAVEL;
    if (was < 0) this.onSplash?.(ox, oz, 0.36, 0.45);
    if (t >= LEAP_SEC) {
      this.onSplash?.(x, z, 0.46, 0.65);
      s.clocks[k] = -(1.2 + ((seed * 7.13) % 1) * 2.6);
      s.leaps[k] += jumpersOf(school);
      return false;
    }
    // One leap in five is the prized catch, a head larger than the rest.
    const prized = leap % 5 === 0;
    const pose = fishLeapPose(t, LEAP_SEC, LEAP_HEIGHT * (prized ? 1.25 : 1));
    pos.set(x, y + pose.y, z);
    euler.set(-pose.pitch, heading, Math.sin(t * 9) * 0.25, 'YXZ');
    scale.setScalar(prized ? 1.7 : 1.15);
    m4.compose(pos, quat.setFromEuler(euler), scale).multiply(this.jumperBake);
    this.jumpers.setMatrixAt(slot, m4);
    const itemId = prized
      ? school.prizedItemId
      : school.regularItemIds[leap % school.regularItemIds.length];
    this.jumpers.setColorAt(slot, color.setHex(fishTint(itemId)).multiplyScalar(TINT_GAIN));
    return true;
  }
}
