// Glints on the ore veins (wood_trees.ts draws the veins): small stars on the bands.
// Every so often a shimmer runs across a vein, its glints flashing one after another
// (ore_glint_core.ts), so a vein catches the eye the way worked metal catches the
// light. Cosmetic only: the vein itself, its rubble and its tooltip carry every fact
// a player acts on. The number of glints per vein follows the static preset
// (ore_vein_detail_core.ts); every preset shimmers.
//
// GPU. Three instanced meshes (one tint per ore) on the shared surfaceMat family,
// built at boot inside the vein group: the glow is the emissive uniform, never a new
// program key. Only veins near the camera carry glints, and only they cost per frame.
import * as THREE from 'three';
import type { OreTier } from '../sim/content/ore_sites';
import { surfaceMat } from './gfx';
import { glintScale } from './ore_glint_core';
import { buildGlintGeometry, oreGlintColor, oreGlintSpots } from './ore_vein_models';

const TIERS: readonly OreTier[] = [1, 2, 3];

interface Glint {
  readonly mesh: number;
  readonly base: THREE.Matrix4;
  readonly veinPhase: number;
  readonly order: number;
  readonly spin: number;
}

/** Where spot k falls in a sweep across the vein (its rank along x). */
function sweepRank(spots: readonly THREE.Vector3[], k: number): number {
  return spots.filter((s) => s.x < spots[k].x).length;
}

export class OreGlints {
  private readonly meshes: THREE.InstancedMesh[];
  private readonly spots: (readonly THREE.Vector3[])[];
  private glints: Glint[] = [];
  private time = 0;
  private readonly m = new THREE.Matrix4();
  private readonly turn = new THREE.Matrix4();
  private readonly size = new THREE.Matrix4();

  constructor(
    group: THREE.Group,
    veins: number,
    private readonly perVein: number,
  ) {
    this.spots = TIERS.map((t) => oreGlintSpots(t, perVein));
    const geometry = buildGlintGeometry();
    this.meshes = TIERS.map((t, i) => {
      const tint = oreGlintColor(t);
      const room = veins * perVein;
      const mesh = new THREE.InstancedMesh(
        geometry,
        surfaceMat({ color: tint, emissive: tint, emissiveIntensity: 1.4, flatShading: true }),
        Math.max(1, room),
      );
      mesh.name = `oreGlints:${t}`;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.count = 0;
      mesh.frustumCulled = false;
      // Never a pick target: the vein under it is (gather_nodes.ts resolveGatherNodePick).
      mesh.raycast = () => {};
      group.add(mesh);
      return mesh;
    });
  }

  /** The kit's own glint points (ore_vein_kit.ts) replace the stand-in's, as many as
   *  this preset carries. Takes effect from the next plan. */
  setSpots(tier: OreTier, spots: readonly THREE.Vector3[]): void {
    this.spots[tier - 1] = spots.slice(0, this.perVein);
  }

  /** Start a new plan: the veins that carry glints are added again after this. */
  clear(): void {
    this.glints = [];
    for (const mesh of this.meshes) mesh.count = 0;
  }

  /** A standing vein of this ore, placed by `matrix`, carries its glints. */
  add(tier: OreTier, matrix: THREE.Matrix4): void {
    const mesh = this.meshes[tier - 1];
    const spots = this.spots[tier - 1];
    // Seeded by where the vein stands, so it shimmers on the same beat for everybody.
    const veinSeed = Math.abs(
      Math.sin(matrix.elements[12] * 12.9898 + matrix.elements[14] * 78.233),
    );
    const veinPhase = (veinSeed * 43758.5453) % 1;
    spots.forEach((spot, k) => {
      if (mesh.count >= mesh.instanceMatrix.count) return;
      const base = matrix.clone().multiply(new THREE.Matrix4().makeTranslation(spot));
      // The shimmer sweeps across the vein along x, the order its glints flash in.
      const order = spots.length > 1 ? sweepRank(spots, k) / (spots.length - 1) : 0;
      this.glints.push({ mesh: tier - 1, base, veinPhase, order, spin: veinSeed * 6 + k });
      mesh.count++;
    });
  }

  /** Once per frame: each glint at its size for this moment. */
  tick(dt: number, reducedMotion: boolean): void {
    if (this.glints.length === 0) return;
    this.time += dt;
    const slots = [0, 0, 0];
    for (const g of this.glints) {
      const s = glintScale(this.time, g.veinPhase, g.order, reducedMotion);
      this.m
        .copy(g.base)
        .multiply(this.turn.makeRotationY(g.spin + this.time * 0.9))
        .multiply(this.size.makeScale(s, s, s));
      this.meshes[g.mesh].setMatrixAt(slots[g.mesh]++, this.m);
    }
    for (const mesh of this.meshes) if (mesh.count > 0) mesh.instanceMatrix.needsUpdate = true;
  }
}
