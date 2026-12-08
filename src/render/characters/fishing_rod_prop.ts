// The fishing rod a player holds while fishing: a small procedural prop hung on
// the right hand socket (`handslotr`, the bone held weapons ride) for exactly as
// long as the cast is the fishing sentinel. The weapons go to the back meanwhile
// (fishing_pose.ts), so the hand is free for it on every class.
//
// Built along the socket's +Y, the axis every held weapon points down, so the
// keyed fishing clips (scripts/assets/woc_keyed_anims/keyed/fishing.mjs) aim it
// with the same `blade` keys a sword uses. Geometry and materials are shared by
// every rod; the materials are registered in ABILITY_MATERIAL_SOURCES
// (ability_material_prewarm.ts), so the first rod after the curtain links nothing.
// A worn tournament rod skin (rod_skin_models.ts) replaces the procedural parts
// with its Blender model, scaled so its tip sits where the plain rod's does.
// Cosmetic only: hiding it (or the line) never hides anything a player acts on.
import * as THREE from 'three';
import { markSharedGeometry, markSharedMaterial } from '../shared_resource';
import {
  animateRodSkin,
  ROD_SKIN_TIP_Y,
  type RodSkinMotion,
  rodSkinMotion,
} from './rod_skin_models';

/** Socket units: a sword is 2 long here (assets.ts VARIANT_GRIPS). */
export const ROD_LENGTH = 3.4;
/** How far the butt reaches below the hand. */
export const ROD_BUTT = 0.42;
const GRIP_LENGTH = 0.55;

export interface FishingRodMaterials {
  blank: THREE.MeshStandardMaterial;
  grip: THREE.MeshStandardMaterial;
  reel: THREE.MeshStandardMaterial;
  line: THREE.LineBasicMaterial;
}

let materials: FishingRodMaterials | null = null;

/** The shared rod materials: one set for every rod and every line. */
export function fishingRodMaterials(): FishingRodMaterials {
  if (!materials) {
    const named = <T extends THREE.Material>(name: string, material: T): T => {
      // Named so a live-program report traces back here; shared by every rod.
      material.name = `fishing_rod:${name}`;
      return markSharedMaterial(material);
    };
    materials = {
      blank: named(
        'blank',
        new THREE.MeshStandardMaterial({ color: 0x6e4b2a, roughness: 0.62, metalness: 0 }),
      ),
      grip: named(
        'grip',
        new THREE.MeshStandardMaterial({ color: 0xa8825a, roughness: 0.9, metalness: 0 }),
      ),
      reel: named(
        'reel',
        new THREE.MeshStandardMaterial({ color: 0x8c9198, roughness: 0.4, metalness: 0.6 }),
      ),
      line: named('line', new THREE.LineBasicMaterial({ color: 0xe8e4da })),
    };
  }
  return materials;
}

interface RodGeometry {
  blank: THREE.CylinderGeometry;
  grip: THREE.CylinderGeometry;
  reel: THREE.CylinderGeometry;
  guide: THREE.TorusGeometry;
}
let geometry: RodGeometry | null = null;

function rodGeometry(): RodGeometry {
  if (!geometry) {
    const blankLength = ROD_LENGTH - GRIP_LENGTH + ROD_BUTT;
    const blank = new THREE.CylinderGeometry(0.012, 0.034, blankLength, 6, 1);
    // From the top of the grip to the tip.
    blank.translate(0, GRIP_LENGTH - ROD_BUTT + blankLength / 2, 0);
    const grip = new THREE.CylinderGeometry(0.05, 0.055, GRIP_LENGTH, 8, 1);
    grip.translate(0, GRIP_LENGTH / 2 - ROD_BUTT, 0);
    const reel = new THREE.CylinderGeometry(0.09, 0.09, 0.07, 10, 1);
    reel.rotateZ(Math.PI / 2);
    reel.translate(0, 0.32, 0.1);
    const guide = new THREE.TorusGeometry(0.028, 0.008, 4, 8);
    geometry = {
      blank: markSharedGeometry(blank),
      grip: markSharedGeometry(grip),
      reel: markSharedGeometry(reel),
      guide: markSharedGeometry(guide),
    };
  }
  return geometry;
}

/** Where the line leaves the rod, in socket units: the top of the blank. */
export const ROD_TIP = new THREE.Vector3(0, ROD_LENGTH, 0);

export class FishingRodProp {
  readonly root = new THREE.Group();
  private readonly motion: RodSkinMotion | null = null;
  private time = 0;

  /** `skin`: a resident rod-skin template (cloned here, its resources shared);
   *  null draws the plain procedural rod. `skinId` names what it draws. */
  constructor(
    skin: THREE.Object3D | null = null,
    readonly skinId: string | null = null,
  ) {
    this.root.name = 'fishingRod';
    if (skin) {
      const fitted = skin.clone(true);
      fitted.scale.setScalar(ROD_LENGTH / ROD_SKIN_TIP_Y);
      this.root.add(fitted);
      this.motion = rodSkinMotion(fitted);
      return;
    }
    const g = rodGeometry();
    const m = fishingRodMaterials();
    const parts: THREE.Mesh[] = [
      new THREE.Mesh(g.blank, m.blank),
      new THREE.Mesh(g.grip, m.grip),
      new THREE.Mesh(g.reel, m.reel),
    ];
    for (const y of [1.1, 1.8, 2.4]) {
      const guide = new THREE.Mesh(g.guide, m.reel);
      guide.position.set(0, y, 0.04);
      parts.push(guide);
    }
    for (const part of parts) {
      part.castShadow = false;
      // Never a weapon to any overlay, veil or caster sweep that walks held props.
      part.userData.weaponVfxMesh = true;
      this.root.add(part);
    }
  }

  /** Advance a skin's moving parts (cogs, heart, twinkle); the plain rod is still. */
  animate(dt: number): void {
    if (!this.motion) return;
    this.time += dt;
    animateRodSkin(this.motion, this.time);
  }

  /** True when the rod and every node above it are visible: a rod on a culled or
   *  far-LOD body draws nothing, so no line should hang from it. */
  drawn(): boolean {
    for (let node: THREE.Object3D | null = this.root; node; node = node.parent)
      if (!node.visible) return false;
    return true;
  }

  /** The rod tip in world space. */
  tip(out: THREE.Vector3): THREE.Vector3 {
    this.root.updateWorldMatrix(true, false);
    return out.copy(ROD_TIP).applyMatrix4(this.root.matrixWorld);
  }

  dispose(): void {
    this.root.removeFromParent();
    this.root.clear(); // Shared geometry and materials: never disposed here.
  }
}

/** A hidden rod and line for the boot prewarm (ABILITY_MATERIAL_SOURCES). */
export function buildFishingRodStandIn(): THREE.Object3D {
  const group = new THREE.Group();
  group.add(new FishingRodProp().root);
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 1, 0)]),
    fishingRodMaterials().line,
  );
  group.add(line);
  return group;
}
