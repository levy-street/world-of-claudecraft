// Fishing bobber visual (Professions 2.0): a small procedural float
// on the water ahead of any entity whose castingAbility is the fishing
// sentinel, so bystanders see who is fishing. The renderer composes one
// instance and drives it per frame; the personal fishingBite SimEvent flips
// the owning player's bobber into the bite state. Bite and sink events disturb
// the shared persistent surface, so feedback remains visible without a
// per-angler transparent ring draw. Graphics-preset-identical on purpose: the
// bobber and bite state are player-actionable feedback, so nothing here reads
// GFX tiers or the frame-budget governor.
//
// Who is fishing comes from the renderer's per-view entity loop, which already
// reads every drawn entity's cast each frame (noteAngler), so this module never
// walks the roster itself: a frame with nobody fishing and no bobber afloat
// touches no entity at all.
import * as THREE from 'three';
import { type Entity, FISHING_CAST_ID } from '../sim/types';
import { fishingRodMaterials } from './characters/fishing_rod_prop';
import { type BobberAnchor, bobberAnchorInto } from './fishing_bobber_core';
import { FISHING_LINE_POINTS, fishingLineInto } from './fishing_line_core';
import { surfaceMat } from './gfx';

const IDLE_BOB_AMPLITUDE = 0.05;
const IDLE_BOB_SPEED = 2.2;
const BITE_DUNK_DEPTH = 0.16;
const BITE_JITTER_AMPLITUDE = 0.09;
const BITE_JITTER_SPEED = 14;
const SPLASH_PERIOD = 0.55;
const SINK_DURATION = 0.35;
/** The float lands as the keyed cast releases (Woc_Fish_Cast); no bite comes
 *  sooner than three seconds, so nothing actionable waits on it. */
const LAND_DELAY = 0.7;
/** Far more anglers than a view set can hold: only a frame that skipped
 *  update could ever reach it. */
const MAX_NOTED_ANGLERS = 512;

interface BobberInstance {
  group: THREE.Group;
  phase: number;
  biting: boolean;
  splashT: number;
  /** seconds left of the sink-out despawn; 0 while the cast is live */
  sinkT: number;
  /** Noted as a live cast this frame; cleared by update. */
  live: boolean;
  /** Seconds since the cast began. */
  age: number;
  /** Rod tip to float, drawn only while the angler's body holds a rod. */
  line: THREE.Line;
}

/** The angler's drawn body, which knows where its rod tip is (CharacterVisual). */
export interface RodHolder {
  fishingRodTip(out: THREE.Vector3): boolean;
}

let sharedBodyGeo: THREE.SphereGeometry | null = null;
let sharedTipGeo: THREE.SphereGeometry | null = null;

function bodyGeometry(): THREE.SphereGeometry {
  if (!sharedBodyGeo) sharedBodyGeo = new THREE.SphereGeometry(0.11, 10, 8);
  return sharedBodyGeo;
}

function tipGeometry(): THREE.SphereGeometry {
  if (!sharedTipGeo) sharedTipGeo = new THREE.SphereGeometry(0.075, 10, 8);
  return sharedTipGeo;
}

const scratchAnchor: BobberAnchor = { x: 0, y: 0, z: 0 };
const scratchTip = new THREE.Vector3();

export class FishingBobberVisual {
  private instances = new Map<number, BobberInstance>();
  private time = 0;
  /** The entities the renderer saw casting the fishing sentinel this frame. */
  private readonly anglers: number[] = [];
  /** Each noted angler's drawn body, in step with `anglers`. */
  private readonly holders: (RodHolder | null)[] = [];

  constructor(
    private scene: THREE.Scene,
    private onSplash?: (x: number, z: number, radius: number, strength: number) => void,
  ) {}

  /** Switch an angler's current bobber into the actionable bite state. */
  bite(entityId: number): void {
    const inst = this.instances.get(entityId);
    if (inst && inst.sinkT <= 0) {
      inst.biting = true;
      inst.splashT = 0;
      this.onSplash?.(inst.group.position.x, inst.group.position.z, 0.34, 0.65);
    }
  }

  /** Called once per frame per viewed entity whose cast is the fishing
   *  sentinel; the next update drives that angler's bobber and drains the
   *  list. Bounded so a frame that never reaches update cannot grow it. */
  noteAngler(id: number, holder: RodHolder | null = null): void {
    if (this.anglers.length >= MAX_NOTED_ANGLERS) return;
    this.anglers.push(id);
    this.holders.push(holder);
  }

  update(
    dt: number,
    entities: ReadonlyMap<number, Entity>,
    seed: number,
    schools: readonly { x: number; z: number }[] = [],
  ): void {
    this.time += dt;
    for (let i = 0; i < this.anglers.length; i++) {
      const id = this.anglers[i];
      const e = entities.get(id);
      if (!e || e.dead || e.castingAbility !== FISHING_CAST_ID) continue;
      let inst = this.instances.get(id);
      if (!inst) {
        inst = this.spawn(id);
        this.instances.set(id, inst);
      }
      inst.live = true;
      inst.sinkT = 0;
      inst.age += dt;
      if (!bobberAnchorInto(scratchAnchor, e.pos.x, e.pos.z, e.facing, seed, schools)) {
        inst.group.visible = false;
        inst.line.visible = false;
        continue;
      }
      // Placed even while it lands, so a bite splash always marks the right water;
      // a bite ends the landing hold at once (a body that came into view mid-cast).
      inst.group.position.set(scratchAnchor.x, scratchAnchor.y, scratchAnchor.z);
      if (inst.age < LAND_DELAY && !inst.biting) {
        inst.group.visible = false;
        inst.line.visible = false;
        continue;
      }
      inst.group.visible = true;
      this.animate(inst, dt);
      this.drawLine(inst, this.holders[i]);
    }
    this.anglers.length = 0;
    this.holders.length = 0;

    for (const [id, inst] of this.instances) {
      const live = inst.live;
      inst.live = false;
      if (live) continue;
      if (inst.sinkT <= 0) {
        inst.sinkT = SINK_DURATION;
        inst.biting = false;
        this.onSplash?.(inst.group.position.x, inst.group.position.z, 0.3, 0.35);
      }
      inst.sinkT -= dt;
      inst.line.visible = false;
      if (inst.sinkT <= 0 || !inst.group.visible) {
        this.dispose(id, inst);
        continue;
      }
      const k = inst.sinkT / SINK_DURATION;
      inst.group.position.y -= dt * 1.2;
      inst.group.scale.setScalar(Math.max(0.2, k));
    }
  }

  private spawn(id: number): BobberInstance {
    const group = new THREE.Group();
    const body = new THREE.Mesh(bodyGeometry(), surfaceMat({ color: 0xf5f0e6, roughness: 0.5 }));
    const tip = new THREE.Mesh(tipGeometry(), surfaceMat({ color: 0xc93a2e, roughness: 0.5 }));
    tip.position.y = 0.1;
    group.add(body, tip);
    this.scene.add(group);
    const line = new THREE.Line(
      new THREE.BufferGeometry().setAttribute(
        'position',
        new THREE.BufferAttribute(new Float32Array(FISHING_LINE_POINTS * 3), 3),
      ),
      fishingRodMaterials().line,
    );
    line.frustumCulled = false;
    line.visible = false;
    this.scene.add(line);
    return {
      group,
      phase: (id % 17) * 0.37,
      biting: false,
      splashT: 0,
      sinkT: 0,
      live: false,
      age: 0,
      line,
    };
  }

  /** The line from the rod tip to the float, sagging a little between them. */
  private drawLine(inst: BobberInstance, holder: RodHolder | null): void {
    if (!holder?.fishingRodTip(scratchTip)) {
      inst.line.visible = false;
      return;
    }
    const attr = inst.line.geometry.getAttribute('position') as THREE.BufferAttribute;
    const p = inst.group.position;
    fishingLineInto(
      attr.array as Float32Array,
      scratchTip.x,
      scratchTip.y,
      scratchTip.z,
      p.x,
      p.y + 0.12,
      p.z,
    );
    attr.needsUpdate = true;
    inst.line.visible = true;
  }

  private animate(inst: BobberInstance, dt: number): void {
    inst.group.scale.setScalar(1);
    if (inst.biting) {
      inst.group.position.y +=
        -BITE_DUNK_DEPTH +
        Math.sin(this.time * BITE_JITTER_SPEED + inst.phase) * BITE_JITTER_AMPLITUDE;
      inst.splashT += dt;
      if (inst.splashT >= SPLASH_PERIOD) {
        inst.splashT %= SPLASH_PERIOD;
        this.onSplash?.(inst.group.position.x, inst.group.position.z, 0.3, 0.38);
      }
    } else {
      inst.group.position.y +=
        0.02 + Math.sin(this.time * IDLE_BOB_SPEED + inst.phase) * IDLE_BOB_AMPLITUDE;
    }
  }

  private dispose(id: number, inst: BobberInstance): void {
    this.scene.remove(inst.group);
    this.scene.remove(inst.line);
    inst.line.geometry.dispose();
    this.instances.delete(id);
  }
}
