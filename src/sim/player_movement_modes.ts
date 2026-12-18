// Ordered exclusive locomotion modes before ordinary charge/follow/fear/walking.
// True means this mode owns the step. Keep the order: vehicle freeze precedes
// rift lift stripping, and the race lock precedes leap/climb but follows Valkyr.

import { advanceCarried } from './carried_body';
import { advanceClimb, tryStartClimb } from './climb';
import { advanceHeroicLeap } from './combat/heroic_leap';
import { advanceValkyrsCalling } from './combat/paladin_valkyrs_calling';
import { advanceLanceBrace } from './lance_trial';
import type { PlayerMotionDeps } from './player_motion';
import { riftPlayerLift } from './rift/runs';
import type { PlayerMeta } from './sim';
import type { SimContext } from './sim_context';
import { hasLocomotionInput, noteLocomotion } from './social/away';
import { stepPassenger } from './transport_ferry';
import type { Entity } from './types';
import { advanceGliderMovement } from './world_quest_glider';
import { advanceWispMazeMovement } from './world_quest_wisp_maze';

export function advanceExclusiveMovement(
  ctx: SimContext,
  p: Entity,
  meta: PlayerMeta,
  motionDeps: PlayerMotionDeps,
): boolean {
  // A seated cannon gunner aims with the movement keys: deliberate input, so it
  // counts as activity. The seat never travels, so it never counts as real movement.
  if (meta.vehicle) {
    if (hasLocomotionInput(meta.moveInput)) noteLocomotion(ctx, meta, p);
    return true;
  }
  if (advanceWispMazeMovement(ctx, p, meta)) return true;
  if (advanceGliderMovement(ctx, p, meta)) return true;
  // Strip the previous raised-tier lift before any movement integration.
  // updateRiftTriggers reapplies it after the step; non-rift movement is unchanged.
  const preLift = riftPlayerLift(ctx, p);
  if (preLift !== 0) p.pos.y -= preLift;
  const mv = meta.moveInput;
  if (hasLocomotionInput(mv)) {
    // Deliberate locomotion: stamps the activity clocks, clears AFK (not DND).
    noteLocomotion(ctx, meta, p);
  }
  // An encounter carrying the body in the air owns its pose (carried_body.ts).
  if (p.carriedBy !== undefined && advanceCarried(p, ctx.entities.get(p.carriedBy))) return true;
  if (advanceValkyrsCalling(ctx, p)) return true;
  // A ferry passenger walks the sailing deck (transport_ferry.ts stepPassenger).
  if (p.ferryRide && stepPassenger(motionDeps, p, meta.moveInput)) return true;
  if (meta.mountRace?.phase === 'countdown') return true;
  if (advanceHeroicLeap(ctx, p)) return true;
  // A couched Shardpike owns movement while it holds (lance_trial.ts): the strafe axis
  // becomes the balance stick and locomotion is suppressed. A shove or a fumble ends the
  // session INSIDE the call and falls through, so the breaking tick resumes ordinary motion.
  if (advanceLanceBrace(ctx, p, meta.moveInput)) return true;
  // A running climb owns the body; airborne descending movement may grab a
  // reachable ledge automatically. No second input or frame-perfect QTE.
  if (advanceClimb(p)) return true;
  if (tryStartClimb(p, ctx.cfg.seed) && advanceClimb(p)) return true;
  return false;
}
