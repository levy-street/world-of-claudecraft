// The Heart's tall backdrop columns (its four roots, rising out of their
// landmarks into the sky), as the death cinematic's camera reads them
// (final_death_camera_core.ts keeps them from standing beside or behind the
// husk's silhouette in the breach shots). The roots' frame is the room kit's
// own plan (heart_room_kit_plan_core.ts heartRootFrame).
//
// Node-only (RENDER_PURE_CORES): no three.js, no DOM, deterministic.

import {
  HEART_ALTARS,
  HEART_BRIDGE_GATE,
  HEART_EXIT_PORTAL,
  HEART_RETURN_PORTAL,
  HEART_ROOM,
  SMITH_HEART_VEINS,
} from '../../sim/content/smith_heart_layout';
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

/** How far along its run (yards out from its foot, the way the piece leans
 *  as it climbs: heart_room_kit_plan_core.ts heartRootFrame's outward) a
 *  root's silhouette is sampled: its foot, its bend, its crest (measured off
 *  the drawn kit: the crest stands about fifty yards out, sixty up). */
export const HEART_ROOT_RUN: readonly number[] = [0, 18, 36, 50];

/** The four roots' silhouettes in world yards (the slot's origin `ox`, `oz`,
 *  on the floor at `y`): each root's foot and points along its leaning run
 *  (`HEART_ROOT_RUN`), written into `out` (reused; no allocation once
 *  filled). */
export function heartBackdrop(ox: number, oz: number, y: number, out: P3[]): P3[] {
  let n = 0;
  for (const r of ROOTS) {
    const dx = -Math.sin(r.rot);
    const dz = -Math.cos(r.rot);
    for (const s of HEART_ROOT_RUN) {
      const p = out[n] ?? { x: 0, y: 0, z: 0 };
      p.x = ox + r.x + dx * s;
      p.y = y;
      p.z = oz + r.z + dz * s;
      out[n++] = p;
    }
  }
  out.length = n;
  return out;
}

/** How far out from the room's centre the heat quarter's great lava fall
 *  stands (heart_env_dress_core.ts: its hero piece, square behind the heat
 *  landmark on the near tier), yards. */
export const HEART_LAVA_FALL_R = 118;

const HEAT = HEART_ALTARS.find((a) => a.vein === 'heat') ?? HEART_ALTARS[0];
const HEAT_LEN = Math.hypot(HEAT.x - HEART_ROOM.x, HEAT.z - HEART_ROOM.z) || 1;
/** The room's doorway look-alikes (instance-local): the exit and the way
 *  back (shut while a scene plays, still never framed where it can be
 *  helped), the bridge's lit gate, and the heat quarter's lava fall. */
export const HEART_LOOKALIKES: readonly { x: number; z: number }[] = [
  { x: HEART_EXIT_PORTAL.x, z: HEART_EXIT_PORTAL.z },
  { x: HEART_RETURN_PORTAL.x, z: HEART_RETURN_PORTAL.z },
  { x: HEART_BRIDGE_GATE.x, z: HEART_BRIDGE_GATE.z },
  {
    x: HEART_ROOM.x + ((HEAT.x - HEART_ROOM.x) / HEAT_LEN) * HEART_LAVA_FALL_R,
    z: HEART_ROOM.z + ((HEAT.z - HEART_ROOM.z) / HEAT_LEN) * HEART_LAVA_FALL_R,
  },
];

/** The look-alikes in the world for the slot at (`ox`, `oz`), on the floor
 *  at `y`, written into `out` (reused). */
/** What the breach shots look away from (instance-local): the heat
 *  quarter's lit lava (its altar's field, its great fall, the red glare over
 *  it) and the bridge's lit gate. The exit and the way back stay shut while
 *  the scene plays, so only what is drawn counts here. */
export const HEART_BREACH_AVOID: readonly { x: number; z: number }[] = [
  { x: HEAT.x, z: HEAT.z },
  HEART_LOOKALIKES[3],
  { x: HEART_BRIDGE_GATE.x, z: HEART_BRIDGE_GATE.z },
];

/** The four altars' places in world yards (the slot's origin `ox`, `oz`):
 *  their statues and ice stand tall over the floor, so a low camera keeps
 *  well off them (written into `out`, reused). */
export function heartAltarSpots(ox: number, oz: number, y: number, out: P3[]): P3[] {
  for (let i = 0; i < HEART_ALTARS.length; i++) {
    const p = out[i] ?? { x: 0, y: 0, z: 0 };
    p.x = ox + HEART_ALTARS[i].x;
    p.y = y;
    p.z = oz + HEART_ALTARS[i].z;
    out[i] = p;
  }
  out.length = HEART_ALTARS.length;
  return out;
}

/** `HEART_BREACH_AVOID` in world yards (see `heartLookalikes`). */
export function heartBreachAvoid(ox: number, oz: number, y: number, out: P3[]): P3[] {
  for (let i = 0; i < HEART_BREACH_AVOID.length; i++) {
    const p = out[i] ?? { x: 0, y: 0, z: 0 };
    p.x = ox + HEART_BREACH_AVOID[i].x;
    p.y = y;
    p.z = oz + HEART_BREACH_AVOID[i].z;
    out[i] = p;
  }
  out.length = HEART_BREACH_AVOID.length;
  return out;
}

export function heartLookalikes(ox: number, oz: number, y: number, out: P3[]): P3[] {
  for (let i = 0; i < HEART_LOOKALIKES.length; i++) {
    const p = out[i] ?? { x: 0, y: 0, z: 0 };
    p.x = ox + HEART_LOOKALIKES[i].x;
    p.y = y;
    p.z = oz + HEART_LOOKALIKES[i].z;
    out[i] = p;
  }
  out.length = HEART_LOOKALIKES.length;
  return out;
}
