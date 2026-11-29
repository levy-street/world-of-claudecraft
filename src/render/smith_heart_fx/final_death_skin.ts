// The Masterless Strength's skin through its death cinematic: its metal
// cooling off the anvil (final_death_core.ts deathTemper): white-hot, red,
// cold grey stone. Written on whatever materials the boss's view draws this
// frame (its shared ones or a glow pulse's clones), from the values each was
// authored with, stamped the first time this skin meets it; given back the
// moment the scene lets go (a dev replay's end, the body gone). Scalar and
// colour uniforms only, never a program change; no allocation per frame (the
// traversal's callback is bound once). The values are final_death_skin_core.ts's:
// cold, the gold paint is tinted to ash grey and the metal goes dull.

import * as THREE from 'three';
import { finalBodyRoot } from './final_body_root';
import { installFinalAshShader, setFinalAsh } from './final_death_ash_shader';
import type { DeathTemperLook } from './final_death_core';
import {
  type DeathSkinPristine,
  type DeathSkinValues,
  deathSkinValues,
} from './final_death_skin_core';

type Skin = THREE.Material & {
  emissiveIntensity?: number;
  emissive?: THREE.Color;
  color?: THREE.Color;
  metalness?: number;
  roughness?: number;
  map?: THREE.Texture | null;
};

/** Each material's authored look (module-wide). */
const PRISTINE = new WeakMap<THREE.Material, DeathSkinPristine>();
const newColor = () => new THREE.Color(0, 0, 0);
const _vals: DeathSkinValues = {
  mix: 0,
  tr: 0,
  tg: 0,
  tb: 0,
  gr: 0,
  gg: 0,
  gb: 0,
  intensity: 0,
  er: 0,
  eg: 0,
  eb: 0,
  r: 0,
  g: 0,
  b: 0,
  metalness: 0,
  roughness: 1,
};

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
        name: mat.name,
        textured: !!mat.map,
        intensity: mat.emissiveIntensity,
        er: mat.emissive.r,
        eg: mat.emissive.g,
        eb: mat.emissive.b,
        r: mat.color.r,
        g: mat.color.g,
        b: mat.color.b,
        metalness: mat.metalness ?? 0,
        roughness: mat.roughness ?? 1,
      };
      PRISTINE.set(mat, p);
    }
    if (!this.touched.includes(mat)) this.touched.push(mat);
    const v = deathSkinValues(p, L, _vals);
    mat.emissive.setRGB(v.er, v.eg, v.eb);
    mat.emissiveIntensity = v.intensity;
    mat.color.setRGB(v.r, v.g, v.b);
    if (mat.metalness !== undefined) mat.metalness = v.metalness;
    if (mat.roughness !== undefined) mat.roughness = v.roughness;
    // The paint itself (a view built before its hook was hung takes it now).
    installFinalAshShader(mat, newColor);
    setFinalAsh(mat, v.mix, v.tr, v.tg, v.tb, v.gr, v.gg, v.gb);
  }

  /** Give every written material its authored values back. */
  restore(): void {
    for (const mat of this.touched) {
      const p = PRISTINE.get(mat);
      if (!p || mat.emissiveIntensity === undefined || !mat.emissive || !mat.color) continue;
      mat.emissiveIntensity = p.intensity;
      mat.emissive.setRGB(p.er, p.eg, p.eb);
      mat.color.setRGB(p.r, p.g, p.b);
      if (mat.metalness !== undefined) mat.metalness = p.metalness;
      if (mat.roughness !== undefined) mat.roughness = p.roughness;
      setFinalAsh(mat, 0, 0, 0, 0, 0, 0, 0);
    }
    this.touched.length = 0;
    this.look = null;
  }

  /** Is the skin written now? */
  get holding(): boolean {
    return this.touched.length > 0;
  }
}
