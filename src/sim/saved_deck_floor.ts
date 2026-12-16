// A character who logs out standing on an authored deck rejoins ON it.
//
// The durable save carried only (x, z), so a rejoin always seated the body on
// the TERRAIN under the save point (groundPos). Where the floor a player walks
// is an authored prop top rather than terrain (the Forgefather's Isle fortress
// courts, whose floor plates ride 0.64 above their court ground, and every
// other walkable deck in the open world), the body came back a hand's width
// INSIDE the plate. The collision migration in addPlayer (findSafePos) then
// read that plate as a wall and spiralled the character out of the fortress
// onto the bare terrain outside its walls, where the walls and the cliff box
// them in: a raider who logged out by the Crucible Quartermaster had to
// /unstuck to leave.
//
// The same migration was height-blind, so it also walled the staircase treads:
// a body that logged out ON the fortress stairs (terrain there, the stair ramps
// are folded into groundHeight) was spiralled out the same way.
//
// The save now records the feet height when, and only when, the body stands
// on a prop top above the terrain (an ordinary ground save is byte-identical
// to before). On rejoin the body keeps its exact spot when it fits STANDING on
// its floor (the saved deck when it is still there, else the terrain);
// otherwise (a newly built prop on the spot, a deck that moved) the existing
// findSafePos path runs unchanged. Legacy x/z saves on a low plate (one step
// over its ground, like the fortress courts) are recovered too.
import { isInstancedRegion, resolvePosition, supportHeightAt } from './colliders';
import { DUNGEON_X_THRESHOLD, isBgPos } from './data';
import { PLAYER_BODY_RADIUS } from './pathfind';
import { MAX_STEP_HEIGHT } from './physics/character';
import type { SavedPosExit } from './saved_pos_exit';
import { ferrySavePosition } from './transport_ferry';
import type { Entity } from './types';
import { groundHeight } from './world';

/** How far the deck found on rejoin may sit from the saved feet height and
 *  still count as the same floor. Generous enough for float noise and a
 *  resting body's settle, far below any storey gap. */
export const SAVED_DECK_TOLERANCE = 0.25;

/** A feet height this little over the terrain is the terrain itself. */
const ON_TERRAIN_EPS = 0.05;

function openWorld(x: number): boolean {
  return !isInstancedRegion(x) && !(x > DUNGEON_X_THRESHOLD) && !isBgPos(x);
}

function deckUnder(seed: number, x: number, z: number, r: number, y: number): number | null {
  const ground = groundHeight(x, z, seed);
  if (!(y > ground + ON_TERRAIN_EPS)) return null;
  const deck = supportHeightAt(seed, x, z, r, y + SAVED_DECK_TOLERANCE);
  if (!Number.isFinite(deck) || deck <= ground + ON_TERRAIN_EPS) return null;
  return Math.abs(deck - y) <= SAVED_DECK_TOLERANCE ? deck : null;
}

/**
 * The feet height a save should record for a body at `pos`: its y when it
 * stands on an open-world prop top above the terrain, else undefined (the
 * save stays x/z only).
 */
export function savedDeckHeight(
  seed: number,
  pos: { x: number; y: number; z: number },
  r: number,
): number | undefined {
  if (!Number.isFinite(pos.y) || !openWorld(pos.x)) return undefined;
  return deckUnder(seed, pos.x, pos.z, r, pos.y) === null ? undefined : pos.y;
}

/**
 * The feet height a rejoin at (x, z) should stand at, or null when the body
 * does not fit standing there (the caller then runs the collision migration,
 * findSafePos). The floor is the saved deck when it is still there, else
 * `groundY` (the terrain, stair ramps folded in) or a prop top one step above
 * it. The fit is resolved as a
 * body STANDING on that floor, the movement kernel's own contract: a
 * height-blind resolve walls the staircase treads and every floor plate, and
 * spiralled a body that logged out on the fortress stairs out past the walls.
 * `savedY` comes from untrusted JSONB, so anything non-finite is "no deck".
 */
export function rejoinStandingY(
  seed: number,
  x: number,
  z: number,
  savedY: unknown,
  groundY: number,
  r = PLAYER_BODY_RADIUS,
): number | null {
  if (!openWorld(x)) return null;
  const deck =
    typeof savedY === 'number' && Number.isFinite(savedY) ? deckUnder(seed, x, z, r, savedY) : null;
  // No saved deck (a legacy save, or a ground save): the floor a walker
  // there stands on, the terrain or a prop top within one step above it (a
  // court plate rides 0.64 over its ground), exactly what the movement
  // kernel's step-up lands on.
  const floor =
    deck ?? Math.max(groundY, supportHeightAt(seed, x, z, r, groundY + MAX_STEP_HEIGHT));
  const res = resolvePosition(seed, x, z, r, false, undefined, { y: floor, lift: 0 });
  return Math.abs(res.x - x) < 1e-4 && Math.abs(res.z - z) < 1e-4 ? floor : null;
}

/** The position a character save records: a rift's return spot, a ferry's
 *  destination pier, else where the body stands, plus the feet height when it
 *  stands on an authored deck there. */
export function savePosition(
  seed: number,
  e: Entity,
  riftPos?: { x: number; z: number },
): { x: number; z: number; y?: number } {
  const pos = riftPos ?? ferrySavePosition(e);
  if (riftPos || pos.x !== e.pos.x || pos.z !== e.pos.z) return pos;
  const y = savedDeckHeight(seed, e.pos, PLAYER_BODY_RADIUS);
  return y === undefined ? pos : { ...pos, y };
}

/**
 * Where an open-world save rejoins. Authored towns can grow across release
 * boundaries: a living character saved on what used to be open overworld
 * ground must not resume trapped inside a newly added solid prop, so the save
 * migrates (findSafePos, collision-only with the real player body radius, which
 * preserves valid shoreline and swimming saves). A body that fits STANDING on
 * its floor keeps its exact spot and floor height (`y`) instead. Instance and
 * delve exits keep their authored door spot untouched.
 */
export function rejoinSavedPos(
  sim: {
    cfg: { seed: number };
    groundPos(x: number, z: number): { y: number };
    findSafePos(x: number, z: number, minHeight: number, r: number): { x: number; z: number };
  },
  exit: SavedPosExit,
  savedY: unknown,
): { x: number; z: number; y?: number } | null {
  const pos = exit.pos;
  if (!pos || exit.instanceExit) return pos;
  const y = rejoinStandingY(sim.cfg.seed, pos.x, pos.z, savedY, sim.groundPos(pos.x, pos.z).y);
  if (y !== null) return { x: pos.x, z: pos.z, y };
  return sim.findSafePos(pos.x, pos.z, -Infinity, PLAYER_BODY_RADIUS);
}
