// The mount rule for travel transforms. Ember Form follows the same rules as a
// mount (owner decision, 2026-12-15): usable in dungeons and raids, refused in
// combat, refused during a battleground match, and refused on a ship's deck.
// The two flags it carries for that (requiresOutsideBattleground,
// requiresOffShip) gate the cast here. Seating a battleground fighter already
// strips every aura (the arena clean slate), and a ship casting off drops the
// flagged auras through dropMountRuleAuras, so a form put on before boarding
// does not ride along.
import { ABILITIES } from '../data';
import { onShipDeck } from '../ship_deck_presence';
import type { SimContext } from '../sim_context';
import type { AbilityDef, Entity } from '../types';
import { cancelPlayerAura } from './aura_cancel_command';

export type MountRuleRestriction = 'battleground' | 'ship';

export const IN_BATTLEGROUND_CAST_MSG = "You can't do that in a battleground.";
export const ABOARD_SHIP_CAST_MSG = "You can't do that aboard a ship.";

/** Which mount-rule place refuses this cast right now, if any. A battleground
 *  match covers the whole match (form-up, play, post-match hold), the mount's
 *  bgInMatch rule; a deck counts moored or under way, the mount's onShipDeck. */
export function mountRuleRestriction(
  ctx: SimContext,
  player: Entity,
  ability: Pick<AbilityDef, 'requiresOutsideBattleground' | 'requiresOffShip'>,
): MountRuleRestriction | null {
  if (ability.requiresOutsideBattleground && ctx.bgMatches.has(player.id)) return 'battleground';
  if (ability.requiresOffShip && onShipDeck(ctx, player)) return 'ship';
  return null;
}

export function mountRuleRestrictionMessage(restriction: MountRuleRestriction): string {
  return restriction === 'battleground' ? IN_BATTLEGROUND_CAST_MSG : ABOARD_SHIP_CAST_MSG;
}

/** Take off every worn aura whose ability is barred from `place`, through the
 *  ordinary buff-cancel path (aura event, stat recalc). Called alongside
 *  forceDismount when a ship casts off. */
export function dropMountRuleAuras(ctx: SimContext, e: Entity, place: MountRuleRestriction): void {
  const ids = new Set<string>();
  for (const aura of e.auras) {
    const def = aura.id ? ABILITIES[aura.id] : undefined;
    if (!def) continue;
    const barred = place === 'battleground' ? def.requiresOutsideBattleground : def.requiresOffShip;
    if (barred && aura.id) ids.add(aura.id);
  }
  for (const id of ids) cancelPlayerAura(ctx, id, e.id);
}
