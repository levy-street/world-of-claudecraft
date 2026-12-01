// The Masterless Strength's death, its last wide (the owner's note of
// 2026-11-30 on the approved v9 film): as the camera pulls back and rises over
// the husk, the four ridges that part the Anvil of the World into its quarters
// (design doc section 5.21, `heartRidgeBearingDeg`) light up along their veins
// of crystal one last time, the light running out of the central ring to the
// horns, then go out one by one as the mountain's strength dies: each ridge's
// light drains from its horn back in toward the husk, cooling from white-gold
// through ember to a dull red as it goes, a last bead of it burning at the
// retreating end, the last ridge out just before the fade to black.
//
// The pure half: what each ridge shows at the scene's clock `t` (seconds after
// the body died, final_death_core.ts). heart_quarters.ts paints it on the
// ridges' own glow slots (a uniform, no new material); final_fx.ts hands the
// clock to the interior through the arrival light's memory
// (../smith_heart/heart_arrival_light_core.ts `heartArrivalDeathT`). Outside
// the window every ridge reads exactly dark (level 0), so the fight's floor is
// untouched.
//
// Node-only (RENDER_PURE_CORES): no three.js, no DOM, deterministic in `t`.

import { HEART_QUARTERS } from '../../sim/content/smith_heart_quarters';
import { DEATH_FADE, DEATH_RISE } from './final_death_core';

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => {
  const c = clamp01(v);
  return c * c * (3 - 2 * c);
};

/** The ridges' last light (seconds of the scene, yards room-local). */
export const DEATH_RIDGES = {
  /** The light starts out of the ring a beat into the pull-back. */
  ignite: DEATH_RISE + 0.2,
  /** Each ridge's start after the one before (DEATH_RIDGE_ORDER). */
  igniteStep: 0.12,
  /** How long its light takes to run from the ring to its horn's tip. */
  run: 0.85,
  /** The first ridge starts to drain... */
  drain: DEATH_RISE + 1.6,
  /** ...each next one this much later... */
  drainStep: 0.4,
  /** ...its light running back in from the horn toward the husk over this... */
  drainRun: 1.0,
  /** ...and the stub of it left by the ring dies over this. */
  afterglow: 0.35,
  /** Where the light starts and how far out it runs: the ring's edge to the
   *  horn's tip past the rim. */
  fromR: HEART_QUARTERS.ringR - 0.5,
  toR: HEART_QUARTERS.rimR + 3,
  /** Where a draining front comes home: a short stub by the ring, the last
   *  of it, nearest the husk. */
  homeR: HEART_QUARTERS.ringR + 3.5,
} as const;

/** The order the ridges light and go out (ridge k parts quarter k from
 *  k + 1: `heartRidgeNeighbours`). Fixed, so every death plays the same. */
export const DEATH_RIDGE_ORDER: readonly number[] = [1, 3, 0, 2];

/** One ridge's last light. */
export interface DeathRidgeLight {
  /** How bright its vein burns (0 dark, 1 full). */
  level: number;
  /** The radius its light reaches (yards): lit inside it, dark past it. */
  front: number;
  /** Its colour's heat: 1 white-gold, 0 a dull dying red. */
  heat: number;
  /** The bead burning at the retreating end (0 none, 1 full). */
  bead: number;
}

/** When ridge `k`'s light has wholly gone out (its front back at the ring
 *  and its ember dead). */
export function deathRidgeOutAt(k: number): number {
  const i = DEATH_RIDGE_ORDER.indexOf(k);
  const R = DEATH_RIDGES;
  return R.drain + i * R.drainStep + R.drainRun + R.afterglow;
}

/** The last ridge out: before the picture is black. */
export const DEATH_RIDGES_DARK = Math.max(...[0, 1, 2, 3].map(deathRidgeOutAt));

/** Ridge `k`'s light at the scene's clock `t` (any `t`: dark outside the
 *  window). Allocation-free with `out`. */
export function deathRidgeLight(
  t: number,
  k: number,
  out: DeathRidgeLight = { level: 0, front: 0, heat: 0, bead: 0 },
): DeathRidgeLight {
  const R = DEATH_RIDGES;
  const i = DEATH_RIDGE_ORDER.indexOf(k);
  out.level = 0;
  out.front = R.fromR;
  out.heat = 0;
  out.bead = 0;
  if (i < 0 || !(t >= R.ignite) || t >= DEATH_FADE.cut) return out;
  const on = R.ignite + i * R.igniteStep;
  const off = R.drain + i * R.drainStep;
  const span = R.toR - R.fromR;
  if (t < on) return out;
  if (t < off) {
    // Running out of the ring to the horn, the bead at its head; then held,
    // breathing a little.
    const run = smooth((t - on) / R.run);
    out.front = R.fromR + span * run;
    out.level = smooth((t - on) / 0.35) * (0.94 + 0.06 * Math.cos((t - on) * 2.6));
    out.heat = 1;
    out.bead = 1 - smooth((t - on - R.run * 0.7) / 0.4);
    return out;
  }
  // Draining back in toward the husk, cooling as it goes; once the front is
  // home the last ember dies.
  const d = (t - off) / R.drainRun;
  out.front = R.toR - (R.toR - R.homeR) * smooth(d);
  out.heat = 1 - clamp01(d) * 0.85;
  out.bead = clamp01(d * 6) * (1 - smooth((d - 0.8) / 0.2));
  const ember = 1 - smooth((t - off - R.drainRun) / R.afterglow);
  // From the level it held (no step where the drain takes over).
  const held = 0.94 + 0.06 * Math.cos((off - on) * 2.6);
  out.level = held * (1 - 0.35 * clamp01(d)) * ember;
  if (out.level <= 0.001) {
    out.level = 0;
    out.bead = 0;
  }
  return out;
}
