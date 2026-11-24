// The Masterless Strength's skin through its death cinematic: its metal
// cooling off the anvil (final_death_core.ts deathTemper): white-hot, red,
// cold grey stone. Written on whatever materials the boss's view draws this
// frame (its shared ones or a glow pulse's clones), from the values each was
// authored with, stamped the first time this skin meets it; given back the
// moment the scene lets go (a dev replay's end, the body gone). Scalar and
// colour uniforms only, never a program change; no allocation per frame (the
// traversal's callback is bound once).

import type * as THREE from 'three';
import { finalBodyRoot } from './final_body_root';
import type { DeathTemperLook } from './final_death_core';

type Skin = THREE.Material & {
  emissiveIntensity?: number;
  emissive?: THREE.Color;
  color?: THREE.Color;
};

interface Pristine {
  intensity: number;
  er: number;
  eg: number;
  eb: number;
  r: number;
  g: number;
  b: number;
}

/** Each material's authored look (module-wide). */
const PRISTINE = new WeakMap<THREE.Material, Pristine>();

/** White-hot's colour, the forge red's, cold stone's grey (linear). */
const WHITE = { r: 1, g: 0.86, b: 0.62 } as const;
const RED = { r: 1, g: 0.16, b: 0.03 } as const;
const ASH = { r: 0.24, g: 0.235, b: 0.23 } as const;

export class FinalDeathSkin {
  private readonly touched: Skin[] = [];
  private look: DeathTemperLook | null = null;
  private readonly visit = (o: THREE.Object3D): void => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const m = mesh.material;
    if (Array.isArray(m)) for (let i = 0; i < m.length; i++) this.write(m[i] as Skin);
    else this.write(m as Skin);
  };

  /** Write the skin at `look` (null: give the authored values back). */
  apply(look: DeathTemperLook | null): void {
    if (!look) {
      this.restore();
      return;
    }
    const root = finalBodyRoot();
    if (!root) return;
    this.look = look;
    root.traverse(this.visit);
  }

  private write(mat: Skin): void {
    const L = this.look;
    if (!L || mat.emissiveIntensity === undefined || !mat.emissive || !mat.color) return;
    let p = PRISTINE.get(mat);
    if (!p) {
      p = {
        intensity: mat.emissiveIntensity,
        er: mat.emissive.r,
        eg: mat.emissive.g,
        eb: mat.emissive.b,
        r: mat.color.r,
        g: mat.color.g,
        b: mat.color.b,
      };
      PRISTINE.set(mat, p);
    }
    if (!this.touched.includes(mat)) this.touched.push(mat);
    // The emissive's colour: its own, pushed white-gold, then forge red.
    const w = L.white;
    const rd = L.red;
    let er = p.er + (WHITE.r - p.er) * w;
    let eg = p.eg + (WHITE.g - p.eg) * w;
    let eb = p.eb + (WHITE.b - p.eb) * w;
    er += (RED.r - er) * rd;
    eg += (RED.g - eg) * rd;
    eb += (RED.b - eb) * rd;
    mat.emissive.setRGB(er, eg, eb);
    mat.emissiveIntensity = p.intensity * L.glow;
    // The stone: lifted white while it burns, cold grey once it cools.
    const lift = 1 + 0.35 * w;
    // (A multiplier over the painted texture: cold, it is dark and dull.)
    const g = L.grey;
    mat.color.setRGB(
      p.r * lift * (1 - g) + ASH.r * g,
      p.g * lift * (1 - g) + ASH.g * g,
      p.b * lift * (1 - g) + ASH.b * g,
    );
  }

  /** Give every written material its authored values back. */
  restore(): void {
    for (const mat of this.touched) {
      const p = PRISTINE.get(mat);
      if (!p || mat.emissiveIntensity === undefined || !mat.emissive || !mat.color) continue;
      mat.emissiveIntensity = p.intensity;
      mat.emissive.setRGB(p.er, p.eg, p.eb);
      mat.color.setRGB(p.r, p.g, p.b);
    }
    this.touched.length = 0;
    this.look = null;
  }

  /** Is the skin written now? */
  get holding(): boolean {
    return this.touched.length > 0;
  }
}
