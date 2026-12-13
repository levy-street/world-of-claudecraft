// Travel granted by a worn S band. The cooldown lives on the character, never
// on the replaceable ring. Both end points use the same cast and travel gates.
import { isStunned } from '../combat/cc';
import { getItemCooldownDuration } from '../content/item_cooldowns';
import { isArenaPos, isBgPos, isDelvePos, NPCS } from '../data';
import { displacePlayer } from '../displacement';
import { gliderActionsLocked } from '../glider_action_lock';
import { claimedInstanceAt, nythraxisInstanceSealed } from '../instances/dungeons';
import { ignivarExitSealed } from '../instances/ignivar_exit';
import { shadowActionsLocked } from '../shadow_action_lock';
import type { PlayerMeta } from '../sim';
import type { SimContext } from '../sim_context';
import { type Entity, RIFTWALK_CAST_ID } from '../types';
import { wispMazeActionsLocked } from '../wisp_maze_action_lock';
import { RIFTFORGED_BAND_ITEM_ID, riftforgedBandGemIds, wornRiftwalkBand } from './riftforged_band';

const CAST_SECONDS = 10;

// Like the Allied Hearthstone, a cast can leave a dungeon or a Rift. Never
// bypass a raid boss seal. Only the press and finish inspect the encounter.
function sealedExit(ctx: SimContext, p: Entity): boolean {
  const inst = claimedInstanceAt(ctx, p.pos);
  if (!inst) return false;
  return inst.dungeonId === 'nythraxis_boss_arena'
    ? nythraxisInstanceSealed(ctx, inst)
    : ignivarExitSealed(inst.dungeonId, inst.mobIds, ctx.entities);
}

/** Recheck the worn slot, combat and activity locks even during the cast.
 * All reads during the countdown are bounded lookups on the caster. */
export function canContinueRiftwalk(
  ctx: SimContext,
  p: Entity,
  meta: PlayerMeta,
  endpoint: boolean,
): boolean {
  let error: string | undefined;
  if (p.dead || p.ghost) error = "You can't do that while dead.";
  else if (p.inCombat) error = "You can't do that while in combat.";
  else if (!wornRiftwalkBand(meta.equipment, meta.equipmentInstance))
    error = 'Equip the Band of Transcendence first.';
  else if ((p.cooldowns.get(RIFTFORGED_BAND_ITEM_ID) ?? 0) > 0)
    error = 'That item is not ready yet.';
  else if (
    p.jailed ||
    meta.vehicle ||
    ctx.duels.has(p.id) ||
    ctx.bgMatches.has(p.id) ||
    isBgPos(p.pos.x) ||
    ctx.arenaMatches.has(p.id) ||
    isArenaPos(p.pos.x) ||
    isDelvePos(p.pos.x) ||
    (endpoint && ctx.delveRunForPlayer(p.id)) ||
    wispMazeActionsLocked(meta.worldQuestLog) ||
    shadowActionsLocked(meta.worldQuestLog) ||
    gliderActionsLocked(meta.worldQuestLog) ||
    (endpoint && sealedExit(ctx, p))
  )
    error = 'You cannot return to the Rift Forge from here.';
  if (!error) return true;
  ctx.error(p.id, error);
  return false;
}

export function startRiftwalk(ctx: SimContext, p: Entity, meta: PlayerMeta): void {
  if (p.castingAbility) {
    ctx.error(p.id, 'You are busy.');
    return;
  }
  if (isStunned(p)) {
    ctx.error(p.id, "Can't do that while incapacitated.");
    return;
  }
  if (!canContinueRiftwalk(ctx, p, meta, true)) return;
  const band = wornRiftwalkBand(meta.equipment, meta.equipmentInstance);
  if (!band) return;
  p.castingAbility = RIFTWALK_CAST_ID;
  p.castRemaining = CAST_SECONDS;
  p.castTotal = CAST_SECONDS;
  p.channeling = false;
  ctx.emit({
    type: 'castStart',
    entityId: p.id,
    ability: RIFTWALK_CAST_ID,
    time: CAST_SECONDS,
    riftGems: riftforgedBandGemIds(band),
  });
}

/** Called only by the cast lifecycle on a successful final validation. */
export function completeRiftwalk(ctx: SimContext, p: Entity, meta: PlayerMeta): void {
  const band = wornRiftwalkBand(meta.equipment, meta.equipmentInstance);
  if (!band) return;
  // Two yards in front of the Riftwright on the Watch Meadow's flat NPC pad.
  const { x, z } = NPCS.riftwright_maelis.pos;
  displacePlayer(
    ctx,
    p,
    { x, z: z - 2, facing: 0 },
    'You step out of the rift beside the Rift Forge.',
  );
  p.cooldowns.set(RIFTFORGED_BAND_ITEM_ID, getItemCooldownDuration(RIFTFORGED_BAND_ITEM_ID));
  ctx.emit({
    type: 'riftwalkArrival',
    entityId: p.id,
    x: p.pos.x,
    z: p.pos.z,
    riftGems: riftforgedBandGemIds(band),
  });
}
