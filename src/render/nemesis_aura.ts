// The red aura around a Nemesis (sim/delves/nemesis.ts), so it reads across a dark room:
// a soft halo behind the body, which shows as a glow around its outline, a pool of light
// at its feet, and embers rising about it. ui/nemesis_mark.ts says which entity wears it.
// Sizes follow the body, in the view's own units, so a bigger enemy burns bigger.

import * as THREE from 'three';
import type { Entity } from '../sim/types';
import { isNemesisEntity } from '../ui/nemesis_mark';
import { softTex } from './riftbound_boulder_fx';
import type { Vfx } from './vfx';

const RED = 0xff1a0a;
const EMBER = /* @__PURE__ */ new THREE.Color(0xff3a18);
/** Two halos, a close bright one inside a wide faint one, so the glow fades out with no
 *  edge; then the floor pool. Sizes are per yard of body. */
const HALOS = [
  { size: 1.45, opacity: 0.1 },
  { size: 2.5, opacity: 0.05 },
] as const;
const POOL = { size: 1.6, opacity: 0.08 };
const PULSE = { perSec: 2.4, depth: 0.16 };
const EMBERS_PER_SEC = 46;

interface Aura {
  halos: THREE.Sprite[];
  pool: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
}

const auras = new WeakMap<THREE.Object3D, Aura>();
const FLAT = /* @__PURE__ */ new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const at = /* @__PURE__ */ new THREE.Vector3();
const size = /* @__PURE__ */ new THREE.Vector3();

function buildAura(): Aura {
  const glow = {
    map: softTex(),
    color: RED,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  };
  const halos = HALOS.map(() => {
    const halo = new THREE.Sprite(new THREE.SpriteMaterial(glow));
    // A click goes to the body, never to the light around it.
    halo.raycast = () => {};
    return halo;
  });
  const pool = new THREE.Mesh(FLAT, new THREE.MeshBasicMaterial(glow));
  pool.raycast = () => {};
  pool.renderOrder = 2;
  return { halos, pool };
}

function drop(view: THREE.Object3D, aura: Aura): void {
  view.remove(...aura.halos, aura.pool);
  for (const halo of aura.halos) halo.material.dispose();
  aura.pool.material.dispose();
  auras.delete(view);
}

/** Per frame for every view: lights the Nemesis, and goes out once it falls. `height` is
 *  the body's own height, `time` the renderer's clock; no `vfx` means no embers. */
export function updateNemesisAura(
  view: THREE.Object3D,
  e: Entity,
  height: number,
  time: number,
  dt: number,
  reduced: boolean,
  vfx: Vfx | null,
): void {
  const lit = auras.get(view);
  if (!isNemesisEntity(e.id) || e.dead) {
    if (lit) drop(view, lit);
    return;
  }
  const aura = lit ?? buildAura();
  if (!lit) {
    view.add(...aura.halos, aura.pool);
    auras.set(view, aura);
  }
  const breath = reduced ? 1 : 1 + PULSE.depth * Math.sin(time * PULSE.perSec);
  HALOS.forEach(({ size: wide, opacity }, i) => {
    const halo = aura.halos[i];
    halo.position.y = height * 0.52;
    halo.scale.set(height * wide * breath, height * wide * breath, 1);
    halo.material.opacity = opacity * breath;
  });
  aura.pool.position.y = 0.06;
  aura.pool.scale.setScalar(height * POOL.size);
  aura.pool.material.opacity = POOL.opacity * breath;
  if (reduced || !vfx) return;
  view.updateWorldMatrix(true, false);
  at.setFromMatrixPosition(view.matrixWorld);
  const tall = height * size.setFromMatrixScale(view.matrixWorld).y;
  vfx.riftboundBoulderParticles(EMBERS_PER_SEC, dt, (out) => {
    const angle = Math.random() * Math.PI * 2;
    const reach = tall * (0.3 + Math.random() * 0.2);
    out.x = at.x + Math.cos(angle) * reach;
    out.y = at.y + Math.random() * tall * 0.5;
    out.z = at.z + Math.sin(angle) * reach;
    out.vx = Math.cos(angle) * 0.15;
    out.vy = 0.9 + Math.random() * 1.2;
    out.vz = Math.sin(angle) * 0.15;
    out.color = EMBER;
    out.size = 0.14 + Math.random() * 0.14;
    out.life = 0.7 + Math.random() * 0.8;
    out.gravity = -0.3;
    out.sprite = 'ember';
  });
}
