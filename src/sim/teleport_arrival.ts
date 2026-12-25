import type { Entity, MoveInput } from './types';

// Land settled: no carried-over jump arc or fall distance from the far side
// (otherwise a teleport with an elevation delta can deal fall damage on arrival).
export function settleTeleportArrival(p: Entity): void {
  p.vy = 0;
  p.jumping = false;
  p.onGround = true;
  p.fallStartY = p.pos.y;
  p.launchedBy = undefined; // a Typhoon throw does not follow a teleport
}

// Face an entrant into the instance, away from the way out just behind them. The new
// generation makes an online client adopt this heading instead of streaming its old
// camera heading back, which would walk a player holding forward straight out again.
export function faceInstanceEntry(p: Entity, moveInput: MoveInput): void {
  p.facing = 0;
  p.prevFacing = 0;
  p.dungeonEntrySeq = (p.dungeonEntrySeq ?? 0) + 1;
  moveInput.turnLeft = false;
  moveInput.turnRight = false;
}
