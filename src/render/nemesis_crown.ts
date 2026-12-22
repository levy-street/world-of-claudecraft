// The crown over a Nemesis (sim/delves/nemesis.ts): a gold circlet that turns
// slowly just over the enemy's head, so it reads across a dark room. ui/nemesis_mark.ts says
// which entity wears it. Geometry and material are shared; one crown hangs per view.

import * as THREE from 'three';
import type { Entity } from '../sim/types';
import { isNemesisEntity } from '../ui/nemesis_mark';
import { markSharedGeometry, markSharedMaterial } from './shared_resource';

const POINTS = 6;
const RADIUS = 0.42;
/** Clear of the head, under the nameplate. */
const LIFT = 0.12;
/** The body height a crown of size 1 fits, and the largest it grows to. */
const FIT_HEIGHT = 2;
const MAX_SIZE = 2.2;
const TURN_PER_SEC = 0.7;

interface CrownParts {
  band: THREE.BufferGeometry;
  point: THREE.BufferGeometry;
  gold: THREE.Material;
}

const crowns = new WeakMap<THREE.Object3D, THREE.Group>();
let parts: CrownParts | null = null;

function crownParts(): CrownParts {
  if (parts) return parts;
  const band = new THREE.CylinderGeometry(RADIUS, RADIUS * 0.9, 0.2, POINTS * 3, 1, true);
  const point = new THREE.ConeGeometry(0.13, 0.34, 4);
  const gold = new THREE.MeshBasicMaterial({ color: 0xffc53d, side: THREE.DoubleSide });
  markSharedGeometry(band);
  markSharedGeometry(point);
  markSharedMaterial(gold);
  parts = { band, point, gold };
  return parts;
}

function buildCrown(): THREE.Group {
  const { band, point, gold } = crownParts();
  const crown = new THREE.Group();
  crown.name = 'nemesis-crown';
  crown.add(new THREE.Mesh(band, gold));
  for (let i = 0; i < POINTS; i++) {
    const angle = (i / POINTS) * Math.PI * 2;
    const spike = new THREE.Mesh(point, gold);
    spike.position.set(Math.cos(angle) * RADIUS * 0.97, 0.24, Math.sin(angle) * RADIUS * 0.97);
    crown.add(spike);
  }
  return crown;
}

/** Per frame for every view: hangs the crown on the Nemesis, and takes it off once it
 *  falls. `height` is the body's own height, `time` the renderer's clock. */
export function updateNemesisCrown(
  view: THREE.Object3D,
  e: Entity,
  height: number,
  time: number,
  reduced: boolean,
): void {
  const worn = crowns.get(view);
  if (!isNemesisEntity(e.id) || e.dead) {
    if (!worn) return;
    view.remove(worn);
    crowns.delete(view);
    return;
  }
  const crown = worn ?? buildCrown();
  if (!worn) {
    view.add(crown);
    crowns.set(view, crown);
  }
  crown.scale.setScalar(Math.min(MAX_SIZE, Math.max(1, height / FIT_HEIGHT)));
  crown.position.y = height + LIFT + (reduced ? 0 : Math.sin(time * 2) * 0.06);
  crown.rotation.y = reduced ? 0 : time * TURN_PER_SEC;
}
