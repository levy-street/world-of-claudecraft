// The Heart's tall backdrop columns (its four roots, rising out of their
// landmarks into the sky), as the death cinematic's camera reads them
// (final_death_camera_core.ts keeps them from standing beside or behind the
// husk's silhouette in the breach shots). The roots' frame is the room kit's
// own plan (heart_room_kit_plan_core.ts heartRootFrame).
//
// Node-only (RENDER_PURE_CORES): no three.js, no DOM, deterministic.

import { SMITH_HEART_VEINS } from '../../sim/content/smith_heart_layout';
import { heartRootFrame } from '../smith_heart/heart_room_kit_plan_core';

interface P3 {
  x: number;
  y: number;
  z: number;
}

/** A backdrop column's drawn radius (yards): the Heart's roots are thick
 *  shafts of painted stone rising out of their landmarks into the sky. */
export const HEART_BACKDROP_R = 6;

const ROOTS = SMITH_HEART_VEINS.map((v) => heartRootFrame(v));

/** The four roots' feet in world yards (the slot's origin `ox`, `oz`, on the
 *  floor at `y`), written into `out` (reused; no allocation once filled). */
export function heartBackdrop(ox: number, oz: number, y: number, out: P3[]): P3[] {
  for (let i = 0; i < ROOTS.length; i++) {
    const p = out[i] ?? { x: 0, y: 0, z: 0 };
    p.x = ox + ROOTS[i].x;
    p.y = y;
    p.z = oz + ROOTS[i].z;
    out[i] = p;
  }
  out.length = ROOTS.length;
  return out;
}
