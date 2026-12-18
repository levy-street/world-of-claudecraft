// Away-status transitions (/afk, /dnd), factored out so the meta<->entity sync
// has ONE source of truth. `PlayerMeta.away` is the authoritative presence
// state (it carries the mode and the auto-reply message); `Entity.afk` is a
// display mirror that rides the wire (`ak`) so other clients can tag the
// nameplate and color the social presence dot. Keeping both in step here means
// no call site can set one without the other and drift.
//
// Host-agnostic: no DOM/Three/i18n. Runs identically offline, on the server,
// and in the headless env. Consumers: src/sim/social/chat.ts (the /afk + /dnd
// command arms and the clear-on-chat path), src/sim/player_movement_modes.ts
// (clear-on-move), and the Sim player loop (updateAutoAfk, the idle timer).

import type { PlayerMeta } from '../sim';
import type { SimContext } from '../sim_context';
import { DT, type Entity, type MoveInput } from '../types';

/** Away-from-keyboard / do-not-disturb presence (`PlayerMeta.away`). `afk`
 *  still delivers whispers (the sender just gets a heads-up); `dnd` withholds
 *  them. `autoTick` is set only by the idle timer (updateAutoAfk): the
 *  `lastActiveTick` it fired on, so the next action clears the auto flag. */
export interface AwayStatus {
  mode: 'afk' | 'dnd';
  message: string;
  autoTick?: number;
}

/** Session-only presence clocks on PlayerMeta.
 *  - `lastMoveTick`: the last tick the character actually travelled on the
 *    ground plane under the player's own movement input. Holding a key into a
 *    wall, turning or jumping on the spot, aiming a cannon, or being knocked
 *    back or carried never stamps it. The server's idle logout
 *    (server/idle_logout.ts) reads it: only real movement cancels its countdown.
 *    Undefined until the player first moves.
 *  - `moveInputTick`: the last tick movement input was held (noteLocomotion).
 *  - `trackX`/`trackZ`: the position updateAutoAfk saw on the previous tick. */
export interface AwayPlayerState {
  lastMoveTick?: number;
  moveInputTick?: number;
  trackX?: number;
  trackZ?: number;
}

/** Ground-plane travel in one tick that counts as really moving: well under a
 *  walking step (about 0.35 yd per tick) and well over float noise. */
const REAL_MOVE_MIN_STEP = 0.05;

/** Idle time before a player is flagged AFK on their own: 15 minutes. */
export const AUTO_AFK_IDLE_SECONDS = 15 * 60;
export const AUTO_AFK_IDLE_TICKS = Math.round(AUTO_AFK_IDLE_SECONDS / DT);

const NO_LONGER_AFK = 'You are no longer Away From Keyboard.';

/** Set (or clear, with `null`) a player's away status, mirroring the `afk`
 *  display bit onto the entity. `afk` is true only for the `afk` mode, never
 *  for `dnd`, so a Do Not Disturb player carries no public nameplate tag. */
export function setAwayState(e: Entity, meta: PlayerMeta, away: AwayStatus | null): void {
  meta.away = away;
  e.afk = away?.mode === 'afk';
}

/** True while the player holds any walking control (move, strafe, turn, jump).
 *  The one definition of "trying to move" for the activity clocks. */
export function hasLocomotionInput(mv: MoveInput): boolean {
  return (
    mv.forward ||
    mv.back ||
    mv.strafeLeft ||
    mv.strafeRight ||
    mv.turnLeft ||
    mv.turnRight ||
    mv.jump
  );
}

/** One tick of deliberate movement input: stamps the activity clock and the
 *  input tick, and clears an AFK flag. Every movement mode (walking, a cannon
 *  seat, the glider, the wisp maze) calls this, so none can drift from the
 *  others. Whether the character really travelled is judged a tick later by
 *  trackRealMovement, once the movement step has run. */
export function noteLocomotion(ctx: SimContext, meta: PlayerMeta, e: Entity): void {
  meta.lastActiveTick = ctx.tickCount;
  meta.moveInputTick = ctx.tickCount;
  clearAfkOnMove(ctx, meta, e);
}

/** Stamp `lastMoveTick` when the character travelled since the previous tick
 *  AND movement input was held on that tick, so the travel was the player's
 *  own. Runs once per tick per player from updateAutoAfk (before this tick's
 *  movement step), comparing against the position it saw last tick. */
export function trackRealMovement(ctx: SimContext, meta: PlayerMeta, e: Entity): void {
  const px = meta.trackX;
  const pz = meta.trackZ;
  meta.trackX = e.pos.x;
  meta.trackZ = e.pos.z;
  if (px === undefined || pz === undefined) return;
  if (meta.moveInputTick !== ctx.tickCount - 1) return;
  const dx = e.pos.x - px;
  const dz = e.pos.z - pz;
  if (dx * dx + dz * dz >= REAL_MOVE_MIN_STEP * REAL_MOVE_MIN_STEP) {
    meta.lastMoveTick = ctx.tickCount - 1;
  }
}

/** Classic behavior: moving under your own input clears an AFK flag (Do Not
 *  Disturb is deliberate and survives movement). Emits the same "no longer
 *  Away From Keyboard" notice as toggling /afk off; a no-op unless the player
 *  is currently AFK, so it is safe to call every movement tick. */
export function clearAfkOnMove(ctx: SimContext, meta: PlayerMeta, e: Entity): void {
  if (meta.away?.mode !== 'afk') return;
  setAwayState(e, meta, null);
  ctx.emit({ type: 'log', text: NO_LONGER_AFK, color: '#ffd100', pid: meta.entityId });
}

/** Auto-AFK idle timer, run once per tick per player. A player who has not
 *  acted (moved, cast, attacked, commanded a pet: `meta.lastActiveTick`) or
 *  chatted for AUTO_AFK_IDLE_SECONDS is flagged AFK with the default message.
 *  An existing /afk or /dnd status is never overridden. An auto flag (and only
 *  an auto flag; a typed /afk keeps the classic rules) also clears on the first
 *  later action of any kind, not just movement; chat and movement already clear
 *  every AFK flag through their own paths. Tick-driven and rng-free, so every
 *  host flags the same player on the same tick. */
export function updateAutoAfk(ctx: SimContext, meta: PlayerMeta, e: Entity): void {
  trackRealMovement(ctx, meta, e);
  const away = meta.away;
  if (away) {
    if (away.autoTick !== undefined && meta.lastActiveTick > away.autoTick) {
      setAwayState(e, meta, null);
      ctx.emit({ type: 'log', text: NO_LONGER_AFK, color: '#ffd100', pid: meta.entityId });
    }
    return;
  }
  if (ctx.tickCount - meta.lastActiveTick < AUTO_AFK_IDLE_TICKS) return;
  // Chat is activity too, but it must not feed lastActiveTick (that clock also
  // gates the pet anti-AFK rule, which chat must not satisfy). The chat
  // throttle bucket already stamps the sim time of the player's last message.
  const chatAt = ctx.chatTokens.get(meta.entityId)?.at;
  if (chatAt !== undefined && ctx.time - chatAt < AUTO_AFK_IDLE_SECONDS) return;
  const message = 'Away From Keyboard';
  setAwayState(e, meta, { mode: 'afk', message, autoTick: meta.lastActiveTick });
  ctx.emit({
    type: 'log',
    text: `You are now Away From Keyboard: ${message}`,
    color: '#ffd100',
    pid: meta.entityId,
  });
}
