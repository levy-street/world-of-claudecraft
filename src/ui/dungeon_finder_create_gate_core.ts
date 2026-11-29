// Group creation gate for the Groups board: which activities a new listing
// may name, which ones the level rules lock away, and, when "Create Group"
// cannot show at all, the ONE reason the board should give instead. Pure,
// DOM-free and i18n-free (it emits reasons and level numbers; the painter in
// dungeon_finder_navigation.ts words them). Registered in UI_PURE_CORES
// (tests/architecture.test.ts), driven directly by
// tests/dungeon_finder_create_gate.test.ts.
//
// A listing only needs the activity's minLevel (src/sim/social/finder_level_band.ts
// finderListingLevelEligible, the same rule the sim enforces): a player above an
// activity's maxLevel may still list it, and the option says so (overLevelCap)
// so the form can warn that a member that far above the enemies turns off kill
// experience for the group. Quick Match keeps the strict band elsewhere.
//
// The caller passes the RELEASED activity list (FINDER_ACTIVITIES), so an
// unreleased activity (the Smith's Heart while SMITH_HEART_PLAYABLE is false)
// is never offered, never locked and never named as a level target.

import type { FinderActivity } from '../sim/content/dungeon_finder';
import { finderListingLevelEligible } from '../sim/social/finder_level_band';
import type { DungeonDifficulty } from '../sim/types';

/** Why the board shows a notice in place of the Create Group button, in
 *  priority order: an open listing, then leadership, then the level rules,
 *  then a party already as large as every activity open at this level. */
export type FinderCreateBlock =
  | { reason: 'exists' }
  | { reason: 'leader' }
  // nextLevel: the lowest level at which some group activity opens for this
  // party (null = none ever will). raidLevel: the lowest level at which a
  // raid opens (null = none ahead).
  | { reason: 'level'; nextLevel: number | null; raidLevel: number | null }
  | { reason: 'full'; raidLevel: number | null };

export interface FinderCreateOptionView {
  id: string;
  dungeonId: string;
  difficulty: DungeonDifficulty;
}

/** An activity my group can list now. `overLevelCap` is set when I am above
 *  its maxLevel (the form's anti-boost hint, naming `maxLevel`). */
export interface FinderCreateAvailableOptionView extends FinderCreateOptionView {
  maxLevel: number;
  overLevelCap: boolean;
}

/** An activity the create form lists, disabled, with the level it needs. */
export interface FinderCreateLockedOptionView extends FinderCreateOptionView {
  minLevel: number;
  maxLevel: number;
}

export interface FinderCreateGateInput {
  activities: readonly FinderActivity[];
  level: number;
  // Players already in my group (1 = solo).
  partySize: number;
  hasListing: boolean;
  isLeader: boolean;
}

function fitsLevel(activity: FinderActivity, level: number): boolean {
  return finderListingLevelEligible(activity, level);
}

// The kinds the create form offers (its Dungeons / Raids picker).
function creatable(activity: FinderActivity): boolean {
  return activity.kind === 'dungeon' || activity.kind === 'raid';
}

function option(activity: FinderActivity): FinderCreateOptionView {
  return { id: activity.id, dungeonId: activity.dungeonId, difficulty: activity.difficulty };
}

/** Every activity my group could list right now: a kind the create form
 *  offers, my level is at least its minLevel, and the group still has a free
 *  seat. */
export function finderCreateOptions(
  activities: readonly FinderActivity[],
  level: number,
  partySize: number,
): FinderCreateAvailableOptionView[] {
  return activities
    .filter((a) => creatable(a) && fitsLevel(a, level) && partySize < a.size)
    .map((a) => ({ ...option(a), maxLevel: a.maxLevel, overLevelCap: level > a.maxLevel }));
}

/** The create form's level-locked rows: activities my group has room for
 *  but my level has not reached yet. Shown disabled with their minLevel. */
export function finderCreateLockedOptions(
  activities: readonly FinderActivity[],
  level: number,
  partySize: number,
): FinderCreateLockedOptionView[] {
  return activities
    .filter((a) => creatable(a) && !fitsLevel(a, level) && partySize < a.size)
    .map((a) => ({ ...option(a), minLevel: a.minLevel, maxLevel: a.maxLevel }));
}

function lowestMinLevel(activities: readonly FinderActivity[]): number | null {
  return activities.length > 0 ? Math.min(...activities.map((a) => a.minLevel)) : null;
}

/** Null when the Create Group button can show; otherwise the reason. */
export function finderCreateBlock(input: FinderCreateGateInput): FinderCreateBlock | null {
  if (input.hasListing) return { reason: 'exists' };
  if (!input.isLeader) return { reason: 'leader' };
  const { activities, level, partySize } = input;
  if (finderCreateOptions(activities, level, partySize).length > 0) return null;
  const pool = activities.filter(creatable);
  // Activities still ahead of me that my group would have room in.
  const ahead = pool.filter((a) => a.minLevel > level && partySize < a.size);
  const raidLevel = lowestMinLevel(ahead.filter((a) => a.kind === 'raid'));
  if (pool.some((a) => fitsLevel(a, level))) return { reason: 'full', raidLevel };
  return { reason: 'level', nextLevel: lowestMinLevel(ahead), raidLevel };
}
