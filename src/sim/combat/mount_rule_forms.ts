// The mount rule for travel transforms. Ember Form follows the same rules as a
// mount (owner decision, 2026-12-15): usable in dungeons and raids, refused in
// combat, refused during a battleground match, on a ship's deck, and while
// carrying freight. The flags it carries for that (requiresOutsideBattleground,
// requiresOffShip, requiresNoFreight) gate the cast here. Seating a battleground
// fighter already strips every aura (the arena clean slate); a ship casting off
// and picking up freight drop the flagged auras through dropMountRuleAuras, so a
// form put on beforehand does not ride along.
import { ABILITIES } from '../data';
import { onShipDeck } from '../ship_deck_presence';
import type { SimContext } from '../sim_context';
import type { AbilityDef, Entity } from '../types';
import { hasWorldQuestDeliveryCargo } from '../world_quest_delivery';
import { cancelPlayerAura } from './aura_cancel_command';

export type MountRuleRestriction = 'battleground' | 'ship' | 'freight';

export const IN_BATTLEGROUND_CAST_MSG = "You can't do that in a battleground.";
export const ABOARD_SHIP_CAST_MSG = "You can't do that aboard a ship.";
export const CARRYING_FREIGHT_CAST_MSG = "You can't do that while carrying freight.";

/** Which mount-rule place refuses this cast right now, if any. A battleground
 *  match covers the whole match (form-up, play, post-match hold), the mount's
 *  bgInMatch rule; a deck counts moored or under way, the mount's onShipDeck. */
export function mountRuleRestriction(
  ctx: SimContext,
  player: Entity,
  ability: Pick<
    AbilityDef,
    'requiresOutsideBattleground' | 'requiresOffShip' | 'requiresNoFreight'
  >,
): MountRuleRestriction | null {
  if (ability.requiresOutsideBattleground && ctx.bgMatches.has(player.id)) return 'battleground';
  if (ability.requiresOffShip && onShipDeck(ctx, player)) return 'ship';
  if (ability.requiresNoFreight && hasWorldQuestDeliveryCargo(player)) return 'freight';
  return null;
}

export function mountRuleRestrictionMessage(restriction: MountRuleRestriction): string {
  if (restriction === 'battleground') return IN_BATTLEGROUND_CAST_MSG;
  return restriction === 'ship' ? ABOARD_SHIP_CAST_MSG : CARRYING_FREIGHT_CAST_MSG;
}

/** Take off every worn aura whose ability is barred from `place`, through the
 *  ordinary buff-cancel path (aura event, stat recalc). Called alongside
 *  forceDismount when a ship casts off or freight is picked up. */
export function dropMountRuleAuras(ctx: SimContext, e: Entity, place: MountRuleRestriction): void {
  const ids = new Set<string>();
  for (const aura of e.auras) {
    const def = aura.id ? ABILITIES[aura.id] : undefined;
    if (!def) continue;
    const barred =
      place === 'battleground'
        ? def.requiresOutsideBattleground
        : place === 'ship'
          ? def.requiresOffShip
          : def.requiresNoFreight;
    if (barred && aura.id) ids.add(aura.id);
  }
  for (const id of ids) cancelPlayerAura(ctx, id, e.id);
}
