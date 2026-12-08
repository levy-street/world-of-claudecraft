// The Grand Angling Tournament: a catch-and-release fishing contest held on the
// first and third Saturday of every month. Declarative data only; the mechanics
// live in src/sim/fishing_tournament/ and the schools it borrows in
// src/sim/professions/fishing_schools.ts.
//
// Weights are stored in hundredths of a pound (cg, "centi-pounds") everywhere
// the sim, the wire and the database touch them, so a total never picks up
// float drift. The client divides by 100 for display.

import type { NpcDef } from '../types';

export const GRAND_ANGLING_EVENT_ID = 'grand_angling';

/** The scoreboard token an angler must carry to fish a tournament pool. */
export const CATCH_BASKET_ITEM_ID = 'grand_angling_catch_basket';

/** The prize-row sentinel a tournament pool carries in place of a prized fish.
 *  It is never an item id, so no catch table or item lookup can ever match it. */
export const TOURNAMENT_POOL_CATCH = 'grand_angling_pool';

export type TournamentSpeciesId = 'spritefin_darter' | 'ribbonback_bream' | 'crowned_kingjaw';

export interface TournamentSpecies {
  id: TournamentSpeciesId;
  /** English display name; the client shows the localized
   *  `fishingTournament.species.<id>` key instead. */
  name: string;
  /** Inclusive weight range, hundredths of a pound. */
  minCg: number;
  maxCg: number;
  /** Relative share of all tournament catches. */
  odds: number;
  /** Which item-quality color the catch line wears. */
  quality: 'common' | 'uncommon' | 'rare';
}

/** The three tournament fish, smallest and most common first. */
export const TOURNAMENT_SPECIES: readonly TournamentSpecies[] = Object.freeze([
  {
    id: 'spritefin_darter',
    name: 'Spritefin Darter',
    minCg: 50,
    maxCg: 200,
    odds: 60,
    quality: 'common',
  },
  {
    id: 'ribbonback_bream',
    name: 'Ribbonback Bream',
    minCg: 200,
    maxCg: 700,
    odds: 30,
    quality: 'uncommon',
  },
  {
    id: 'crowned_kingjaw',
    name: 'Crowned Kingjaw',
    minCg: 700,
    maxCg: 2500,
    odds: 10,
    quality: 'rare',
  },
] as const);

export const TOURNAMENT_SPECIES_IDS: readonly TournamentSpeciesId[] = Object.freeze(
  TOURNAMENT_SPECIES.map((s) => s.id),
);

/** How strongly a weight leans toward the light end of its range: the fraction
 *  of the range is raised to this power, so the heaviest fish of each species
 *  are the rare ones. 1 would be flat. */
export const TOURNAMENT_WEIGHT_SKEW = 1.8;

// ---------------------------------------------------------------------------
// The calendar. Heats are UTC instants so they never move with a daylight-saving
// change anywhere: 10:00, 18:00 and 02:00 (the Sunday) UTC, which is 11:00, 19:00
// and 03:00 CET. The weekend belongs to the UTC Saturday of its first heat.
// ---------------------------------------------------------------------------

/** Which Saturdays of a month hold a tournament, 1-based. */
export const TOURNAMENT_SATURDAYS: readonly number[] = Object.freeze([1, 3]);
/** Each heat's start, hours after 00:00 UTC on the Saturday. */
export const TOURNAMENT_HEAT_START_HOURS: readonly number[] = Object.freeze([10, 18, 26]);
export const TOURNAMENT_HEAT_LENGTH_SEC = 60 * 60;

// ---------------------------------------------------------------------------
// The pools. During a heat every school slot in the world holds a tournament
// pool instead of its usual fish; the placement rules are the schools' own.
// ---------------------------------------------------------------------------

/** How many fish each angler may take out of one pool, each end inclusive. */
export const TOURNAMENT_POOL_FISH: readonly [number, number] = [8, 14];
/** A pool's life; much shorter than a school's so anglers keep moving. */
export const TOURNAMENT_POOL_LIFETIME_SEC = 15 * 60;
export const TOURNAMENT_POOL_REST_MIN_SEC = 30;
export const TOURNAMENT_POOL_REST_MAX_SEC = 90;

// ---------------------------------------------------------------------------
// The payout, in tournament tokens, decided once the weekend's last heat ends.
// An account's best single heat is its score for the weekend.
// ---------------------------------------------------------------------------

/** Tokens for places 1 to 10. */
export const TOURNAMENT_PLACE_TOKENS: readonly number[] = Object.freeze([
  15, 12, 10, 9, 8, 7, 6, 5, 4, 3,
]);
/** Paid on top to every account that landed at least one fish that weekend. */
export const TOURNAMENT_PARTICIPATION_TOKENS = 1;

// ---------------------------------------------------------------------------
// The token shop: what tournament tokens buy from the Tournament Master. The
// server debits the account's tokens and mails an item reward to the buying
// character in one transaction (server/fishing_tournament_shop_db.ts); buying
// needs that character beside a Tournament Master. A rod skin is no item: the
// receipt itself is the account-wide unlock, worn from the Cosmetics window.
// ---------------------------------------------------------------------------

/** The writ the Grand Angler title Feat is earned by (content/deeds.ts
 *  feat_grand_angler). */
export const GRAND_ANGLER_WRIT_ITEM_ID = 'grand_angler_writ';

// Rod skins: cosmetic looks for the rod a player holds while fishing. Account
// wide (every character may wear one the account bought), never a stat: the
// rod in the bags still decides the catch. `model` is the GLB basename under
// public/models/tools/rod_skins/ (scripts/fishing_tournament/blender/rod_skins.py);
// the sim never loads it, it only carries the id so every client draws the same rod.
export const ROD_SKIN_IDS = [
  'gilded_reel',
  'osmium_glowreel',
  'emberdrake_rod',
  'cogwound_rod',
  'sweetheart_rod',
] as const;
export type RodSkinId = (typeof ROD_SKIN_IDS)[number];

export function isRodSkinId(value: unknown): value is RodSkinId {
  return typeof value === 'string' && (ROD_SKIN_IDS as readonly string[]).includes(value);
}

/** What a rod skin costs in tournament tokens. */
export const ROD_SKIN_TOKENS = 25;

/** The shop reward id that unlocks a rod skin (its receipt is the ownership). */
export function rodSkinRewardId(skin: RodSkinId): string {
  return `rod_skin_${skin}`;
}

/** The shop window's shelves, in order. */
export type TournamentShopShelf = 'rods' | 'goods' | 'skins';

interface TournamentShopRowBase {
  /** Stable reward id the purchase receipt records. */
  id: string;
  tokens: number;
  shelf: TournamentShopShelf;
}

export type TournamentShopRow =
  | (TournamentShopRowBase & {
      kind: 'item';
      itemId: string;
      /** One per account, ever (the title writ). */
      oncePerAccount?: true;
    })
  | (TournamentShopRowBase & { kind: 'rodSkin'; rodSkin: RodSkinId; oncePerAccount: true });

/** Rods by tier at two tokens a tier, the Sunglint Lure, the title writ, and the
 *  five rod skins. */
export const TOURNAMENT_SHOP: readonly TournamentShopRow[] = Object.freeze([
  { id: 'rod_t1', shelf: 'rods', kind: 'item', itemId: 'simple_fishing_pole', tokens: 2 },
  { id: 'rod_t2', shelf: 'rods', kind: 'item', itemId: 'ironreel_fishing_rod', tokens: 4 },
  { id: 'rod_t3', shelf: 'rods', kind: 'item', itemId: 'silverstream_fishing_rod', tokens: 6 },
  { id: 'rod_t4', shelf: 'rods', kind: 'item', itemId: 'stormreel_fishing_rod', tokens: 8 },
  { id: 'rod_t5', shelf: 'rods', kind: 'item', itemId: 'tidewrought_fishing_rod', tokens: 10 },
  { id: 'rod_t6', shelf: 'rods', kind: 'item', itemId: 'clockreel_fishing_rod', tokens: 12 },
  { id: 'sunglint_lure', shelf: 'goods', kind: 'item', itemId: 'sunglint_lure', tokens: 2 },
  {
    id: 'grand_angler',
    shelf: 'goods',
    kind: 'item',
    itemId: GRAND_ANGLER_WRIT_ITEM_ID,
    tokens: 75,
    oncePerAccount: true,
  },
  ...ROD_SKIN_IDS.map(
    (rodSkin): TournamentShopRow => ({
      id: rodSkinRewardId(rodSkin),
      shelf: 'skins',
      kind: 'rodSkin',
      rodSkin,
      tokens: ROD_SKIN_TOKENS,
      oncePerAccount: true,
    }),
  ),
]);

/** The rod skins a list of owned once-per-account reward ids unlocks. */
export function rodSkinsFromRewards(owned: readonly string[]): RodSkinId[] {
  return ROD_SKIN_IDS.filter((skin) => owned.includes(rodSkinRewardId(skin)));
}

export function tournamentShopRow(id: string): TournamentShopRow | null {
  return TOURNAMENT_SHOP.find((row) => row.id === id) ?? null;
}

/** How close to a Tournament Master a buyer must stand, in yards. */
export const TOURNAMENT_SHOP_RANGE = 8;

// ---------------------------------------------------------------------------
// The Tournament Master: one man, one NPC template, standing at all four ferry
// docks year round (he sells the Catch Basket even between weekends). Each post is
// its own entity under a reserved singleton id (types.ts
// STATIC_WORLD_SERVICE_ENTITY_ID_MIN's note; pinned in
// tests/reserved_singleton_entity_ids.test.ts), so no other entity's id moves.
// Each post stands on the quay or pier a few yards from the dock's route marker
// (content/harbor_route_markers.ts), facing the water.
// ---------------------------------------------------------------------------

export const TOURNAMENT_MASTER_NPC_ID = 'tournament_master';

export const TOURNAMENT_MASTER_NPC: NpcDef = {
  id: TOURNAMENT_MASTER_NPC_ID,
  name: 'Hollis Reedwater',
  title: 'Tournament Master',
  // Placeholder: every post spawns at its own position (TOURNAMENT_MASTER_POSTS).
  pos: { x: -94.5, z: -58.5 },
  facing: -Math.PI / 2,
  color: 0x4f6b3a,
  questIds: [],
  vendorItems: [CATCH_BASKET_ITEM_ID],
  dynamic: true,
  // An event keeper: his nameplate shows his title, not the General Goods role
  // his one-item shop would otherwise classify as (sim/npc_role.ts).
  seasonalKeeper: true,
  greeting:
    'Grand Angling Tournament, first and third Saturday of the month! Carry a Catch Basket and every fish you land counts.',
};

export interface TournamentMasterPost {
  id: 'eastbrook' | 'moonrest' | 'wickharbor' | 'wyrmwatch';
  entityId: number;
  pos: { x: number; z: number };
  facing: number;
}

export const TOURNAMENT_MASTER_POSTS: readonly TournamentMasterPost[] = Object.freeze([
  // Eastbrook quay, just shoreward of the ferry pier's marker.
  { id: 'eastbrook', entityId: 1_000_000_070, pos: { x: -95, z: -58.6 }, facing: -Math.PI / 2 },
  // Moonrest (the Nightbloom), at the sunset shore's pier root.
  { id: 'moonrest', entityId: 1_000_000_071, pos: { x: -488.5, z: 1501.6 }, facing: -Math.PI / 2 },
  // Wickharbor (the Galecrest), on the ferry wharf beside its marker.
  { id: 'wickharbor', entityId: 1_000_000_072, pos: { x: 462.4, z: 372.6 }, facing: 1.3 },
  // Wyrmwatch (the Drakelands), at the foot of the bluff stair.
  { id: 'wyrmwatch', entityId: 1_000_000_073, pos: { x: 491.2, z: 1894.9 }, facing: Math.PI / 2 },
]);
