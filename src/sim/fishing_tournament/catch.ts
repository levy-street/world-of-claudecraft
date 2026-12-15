// A landed line in a tournament pool: which of the three fish bit, how heavy it
// is, and the score it adds. Catch and release: nothing enters the bags, no
// fishing skill is earned, no deed is credited, and no rod, skill or lure moves
// the odds. The one rng draw of the cast picks both the fish and its weight.

import {
  CATCH_BASKET_ITEM_ID,
  TOURNAMENT_SPECIES,
  TOURNAMENT_WEIGHT_SKEW,
  type TournamentSpecies,
} from '../content/fishing_tournament';
import {
  type FishingSchool,
  schoolShareFor,
  spendSchoolShare,
} from '../professions/fishing_schools';
import type { PlayerMeta } from '../sim';
import type { SimContext } from '../sim_context';
import type { Entity } from '../types';
import { recordTournamentCatch } from './state';

export interface TournamentCatch {
  species: TournamentSpecies;
  weightCg: number;
}

const TOTAL_ODDS = TOURNAMENT_SPECIES.reduce((sum, s) => sum + s.odds, 0);

/** Which fish and what weight one uniform draw in [0, 1) lands. Where the draw
 *  falls inside the chosen species' slice is itself uniform, so it sets the
 *  weight without a second draw, leaning light by TOURNAMENT_WEIGHT_SKEW. */
export function rollTournamentCatch(u: number): TournamentCatch {
  let at = Math.min(Math.max(u, 0), 1 - Number.EPSILON) * TOTAL_ODDS;
  for (const species of TOURNAMENT_SPECIES) {
    if (at < species.odds) {
      const f = (at / species.odds) ** TOURNAMENT_WEIGHT_SKEW;
      const weightCg = Math.round(species.minCg + f * (species.maxCg - species.minCg));
      return { species, weightCg };
    }
    at -= species.odds;
  }
  const last = TOURNAMENT_SPECIES[TOURNAMENT_SPECIES.length - 1];
  return { species: last, weightCg: last.maxCg };
}

/** completeFishing's tournament arm. Draws exactly one rng value on every path
 *  that reaches it, like the ordinary catch. */
export function landTournamentCatch(
  ctx: SimContext,
  p: Entity,
  meta: PlayerMeta,
  pool: FishingSchool,
): void {
  const u = ctx.rng.next();
  const heat = ctx.fishingSchools.tournament.heat;
  // The heat closed under a live line: the fish slips the hook, nothing scores.
  if (!heat || pool.heatId !== heat.heatId) {
    ctx.emit({ type: 'fishingTournament', kind: 'heatOver', pid: p.id });
    return;
  }
  const share = schoolShareFor(pool, meta);
  if (share.regular + share.prized <= 0) {
    ctx.error(meta.entityId, 'You have caught all the fish here.');
    return;
  }
  const landed = rollTournamentCatch(u);
  spendSchoolShare(ctx.fishingSchools, pool, meta, false);
  const entry = recordTournamentCatch(ctx, meta, landed.weightCg);
  ctx.emit({
    type: 'fishingTournament',
    kind: 'catch',
    pid: p.id,
    speciesId: landed.species.id,
    weightCg: landed.weightCg,
    totalCg: entry?.totalCg ?? landed.weightCg,
  });
}

/** startFishing's tournament gate, in place of the rod and skill gates an
 *  ordinary school asks for: any angler with a Catch Basket in their bags may
 *  cast, whatever their rod or skill. Draw-free. */
export function tournamentCastAllowed(
  ctx: SimContext,
  meta: PlayerMeta,
  pool: FishingSchool,
): boolean {
  if (ctx.countItem(CATCH_BASKET_ITEM_ID, meta.entityId) <= 0) {
    ctx.error(meta.entityId, 'You need a Catch Basket to fish in the Master Baiter Invitational.');
    return false;
  }
  const share = schoolShareFor(pool, meta);
  if (share.regular + share.prized <= 0) {
    ctx.error(meta.entityId, 'You have caught all the fish here.');
    return false;
  }
  return true;
}
