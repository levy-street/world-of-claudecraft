// Is a player in an open-world PvP fight right now? A small leaf module over the
// world PvP books so callers outside the PvP system (the rift entry gate in
// rift/runs.ts) can ask without importing the whole world_pvp.ts graph.
//
// "In a fight" is the assist window the kill resolution already uses: an enemy
// player hit this player, or this player hit an enemy player, inside the last
// WORLD_PVP_ASSIST_WINDOW seconds. Only hits the world arm accepted are booked
// (world_pvp.ts worldPvpOnPlayerDamaged), so a duel, a battleground, or an arena
// match never counts. Host-agnostic: reads the books and the sim clock only.

import type { SimContext } from '../sim_context';
import type { Entity } from '../types';
import { WORLD_PVP_ASSIST_WINDOW } from './world_pvp_rules';

/** Bounded by the rosters of the players trading blows in the last window. */
export function isInWorldPvpFight(ctx: SimContext, e: Entity): boolean {
  const books = ctx.worldPvpBooks;
  const fresh = (at: number) => ctx.time - at <= WORLD_PVP_ASSIST_WINDOW;
  const hits = books.recentDamage.get(e.id);
  if (hits) for (const at of hits.values()) if (fresh(at)) return true;
  for (const roster of books.recentDamage.values()) {
    const at = roster.get(e.id);
    if (at !== undefined && fresh(at)) return true;
  }
  return false;
}
