// The Dungeon Finder's two level rules, one leaf so the sim machine, the
// Groups board view and the create gate all read the same definition.
//
// QUICK MATCH keeps the activity's strict band: the matcher only seats players
// between minLevel and maxLevel, so an automatic group is always made of
// players the content was tuned for.
//
// PREMADE LISTINGS (the Groups board: creating a listing, applying, being
// accepted, the listing's sweeps and difficulty switches, and a running
// expedition's recruitment listing) only need minLevel. A friend above the
// band may lead or join a hand-picked group; the anti-boost kill XP rule
// (progression/anti_boost_xp.ts) is what stops that turning into a power
// level, not the board.
//
// Pure: content records in, a boolean out. No SimContext, no rng.

import type { FinderActivity } from '../content/dungeon_finder';

type LevelBand = Pick<FinderActivity, 'minLevel' | 'maxLevel'>;

/** Quick Match: the strict band, minLevel through maxLevel. */
export function finderLevelEligible(activity: LevelBand, level: number): boolean {
  return level >= activity.minLevel && level <= activity.maxLevel;
}

/** Premade listings: minLevel and up, never capped by maxLevel. */
export function finderListingLevelEligible(activity: LevelBand, level: number): boolean {
  return level >= activity.minLevel;
}
