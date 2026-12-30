// The Riftforged Band: the one place its gems, ranks, stats, item level and
// essence prices are defined (docs/design/riftforged-band.md).
//
// The band replaces the first-clear Riftbound band drop for new bands. Its
// per-copy state rides ItemInstancePayload.riftBand (rank, four sockets, the
// Frame's masterwork mark); the static ItemDef is a stat-free ring shell and
// every stat it grants lives in the rolled aggregate riftforgedBandStats
// prices. The three legacy riftbound_band_of_* shells keep their own ladder
// (band_ladder.ts) and never read anything here except the gem table.
//
// Pure and host-agnostic (no ctx, no rng): the sim, the client tooltips and
// the Forge window all read the same numbers from here.
import type { ItemInstancePayload, RiftTier } from '../types';

export const RIFTFORGED_BAND_ITEM_ID = 'riftforged_band';
export const BAND_OF_TRANSCENDENCE_NAME = 'Band of Transcendence';

/** The name and rarity change on the copy. Its item id and lineage stay intact. */
export function isBandOfTranscendence(
  itemId: string,
  instance?: ItemInstancePayload | null,
): boolean {
  return itemId === RIFTFORGED_BAND_ITEM_ID && instance?.riftBand?.rank === 'S';
}

export const RIFT_CORE_ITEM_ID = 'rift_core';
export const RIFTFORGED_BAND_FRAME_ITEM_ID = 'riftforged_band_frame';
export const BEZEL_CLASP_ITEM_ID = 'bezel_clasp';
export const RELEASING_SIGIL_ITEM_ID = 'releasing_sigil';

/** Gem ranks, weakest first. The ORDER is load-bearing: rank arithmetic
 *  (one above, two above, the band cap) indexes this array. */
export const RIFT_GEM_RANKS = ['D', 'C', 'B', 'A', 'S', 'SS', 'SSS'] as const;
export type RiftGemRank = (typeof RIFT_GEM_RANKS)[number];

export const RIFT_MAIN_GEM_COLOURS = ['amber', 'ivory', 'violet', 'golden', 'onyx'] as const;
export const RIFT_SECONDARY_GEM_COLOURS = [
  'crimson',
  'azure',
  'verdant',
  'sapphire',
  'pearl',
] as const;
export const RIFT_GEM_COLOURS = [...RIFT_MAIN_GEM_COLOURS, ...RIFT_SECONDARY_GEM_COLOURS] as const;
export type RiftGemColour = (typeof RIFT_GEM_COLOURS)[number];
export type RiftGemKind = 'main' | 'secondary';

export type RiftGemStat =
  | 'str'
  | 'agi'
  | 'int'
  | 'spi'
  | 'sta'
  | 'critRating'
  | 'hasteRating'
  | 'hitRating'
  | 'spellPower'
  | 'healingPower';

export const RIFT_GEM_COLOUR_STAT: Readonly<Record<RiftGemColour, RiftGemStat>> = {
  amber: 'str',
  ivory: 'agi',
  violet: 'int',
  golden: 'spi',
  onyx: 'sta',
  crimson: 'critRating',
  azure: 'hasteRating',
  verdant: 'hitRating',
  sapphire: 'spellPower',
  pearl: 'healingPower',
};

/** Display name prefix per rank; A has none (its gems keep the plain name). */
export const RIFT_GEM_RANK_PREFIX: Readonly<Record<RiftGemRank, string>> = {
  D: 'Cracked',
  C: 'Clouded',
  B: 'Uncut',
  A: '',
  S: 'Exceptional',
  SS: 'Magnificent',
  SSS: 'Transcendent',
};

/** Stat value of one gem: Strength, Agility and Stamina gems. */
const PHYSICAL_VALUE: Readonly<Record<RiftGemRank, number>> = {
  D: 2,
  C: 3,
  B: 4,
  A: 5,
  S: 6,
  SS: 7,
  SSS: 8,
};
/** Intellect and Spirit gems: about 1.5x, because a caster's Stamina is a
 *  free baseline under the ring budget model (item_budget.ts). */
const CASTER_VALUE: Readonly<Record<RiftGemRank, number>> = {
  D: 3,
  C: 5,
  B: 6,
  A: 8,
  S: 9,
  SS: 10,
  SSS: 12,
};
/** Rating gem values. D and C rating gems do not exist. */
const RATING_VALUE: Readonly<Record<RiftGemRank, number>> = {
  D: 0,
  C: 0,
  B: 9,
  A: 12,
  S: 14,
  SS: 17,
  SSS: 21,
};

/** Direct Spell Power gem values. Like the rating gems, this secondary lane
 * starts at B rank. The A-rank value matches the four Spell Power carried by
 * an endgame ring, while Intellect remains the route that also supplies mana
 * and spell critical chance. */
const SPELL_POWER_VALUE: Readonly<Record<RiftGemRank, number>> = {
  D: 0,
  C: 0,
  B: 3,
  A: 4,
  S: 5,
  SS: 6,
  SSS: 7,
};

/** Direct Healing Power gem values. Healing Power is a healing-only affix and
 * follows the existing two-for-one jewelry precedent against Spell Power.
 * This secondary lane starts at B rank. */
const HEALING_POWER_VALUE: Readonly<Record<RiftGemRank, number>> = {
  D: 0,
  C: 0,
  B: 6,
  A: 8,
  S: 10,
  SS: 12,
  SSS: 14,
};

/** Item levels one socketed gem adds to the band's shown level (colour-blind). */
export const RIFT_GEM_ITEM_LEVEL_STEP: Readonly<Record<RiftGemRank, number>> = {
  D: 1,
  C: 1,
  B: 1,
  A: 2,
  S: 2,
  SS: 3,
  SSS: 4,
};

/** Essence one gem insert costs, by the gem's rank. */
export const RIFT_GEM_SOCKET_FEE: Readonly<Record<RiftGemRank, number>> = {
  D: 1,
  C: 2,
  B: 3,
  A: 5,
  S: 8,
  SS: 12,
  SSS: 20,
};

/** Every removal also consumes one Releasing Sigil, even at D. */
export const RIFT_GEM_REMOVAL_FEE: Readonly<Record<RiftGemRank, number>> = {
  D: 0,
  C: 1,
  B: 2,
  A: 3,
  S: 4,
  SS: 5,
  SSS: 6,
};
export const BAND_REFRAME_FEE = 10;

/** Essence one transmute costs, by the gem's rank. */
export const RIFT_GEM_TRANSMUTE_FEE: Readonly<Record<RiftGemRank, number>> = {
  D: 2,
  C: 3,
  B: 5,
  A: 8,
  S: 15,
  SS: 35,
  SSS: 60,
};

/** Essence one gem disenchants into, by the gem's rank. */
export const RIFT_GEM_DISENCHANT_YIELD: Readonly<Record<RiftGemRank, number>> = {
  D: 1,
  C: 1,
  B: 2,
  A: 3,
  S: 6,
  SS: 15,
  SSS: 25,
};

/** Essence the Riftwright charges for one transmute pattern. */
export const RIFT_TRANSMUTE_PATTERN_PRICE = 40;

export interface RiftGemDef {
  id: string;
  colour: RiftGemColour;
  rank: RiftGemRank;
  kind: RiftGemKind;
  stat: RiftGemStat;
  value: number;
}

export function riftGemKindOf(colour: RiftGemColour): RiftGemKind {
  return (RIFT_SECONDARY_GEM_COLOURS as readonly string[]).includes(colour) ? 'secondary' : 'main';
}

/** A gem's item id. A-rank gems keep the plain id, so the three legacy gems
 *  (rift_gem_crimson / azure / verdant) ARE the A-rank secondary gems. */
export function riftGemItemId(colour: RiftGemColour, rank: RiftGemRank): string {
  return rank === 'A' ? `rift_gem_${colour}` : `rift_gem_${colour}_${rank.toLowerCase()}`;
}

/** Whether `colour` exists at `rank`. All secondary lanes begin at B. */
export function riftGemExists(colour: RiftGemColour, rank: RiftGemRank): boolean {
  if (riftGemKindOf(colour) === 'main') return true;
  return RATING_VALUE[rank] > 0;
}

function gemValue(colour: RiftGemColour, rank: RiftGemRank): number {
  const stat = RIFT_GEM_COLOUR_STAT[colour];
  if (stat === 'spellPower') return SPELL_POWER_VALUE[rank];
  if (stat === 'healingPower') return HEALING_POWER_VALUE[rank];
  if (riftGemKindOf(colour) === 'secondary') return RATING_VALUE[rank];
  return stat === 'int' || stat === 'spi' ? CASTER_VALUE[rank] : PHYSICAL_VALUE[rank];
}

/** Every rift gem, rank-major then colour order. The ORDER is part of the
 *  draw contract wherever a drop picks by index from a filtered slice. */
export const RIFT_GEM_DEFS: readonly RiftGemDef[] = RIFT_GEM_RANKS.flatMap((rank) =>
  RIFT_GEM_COLOURS.filter((colour) => riftGemExists(colour, rank)).map((colour) => ({
    id: riftGemItemId(colour, rank),
    colour,
    rank,
    kind: riftGemKindOf(colour),
    stat: RIFT_GEM_COLOUR_STAT[colour],
    value: gemValue(colour, rank),
  })),
);

const GEM_BY_ID: ReadonlyMap<string, RiftGemDef> = new Map(RIFT_GEM_DEFS.map((g) => [g.id, g]));

export function riftGemDef(itemId: string): RiftGemDef | undefined {
  return GEM_BY_ID.get(itemId);
}

export function isRiftGemItem(itemId: string): boolean {
  return GEM_BY_ID.has(itemId);
}

export function riftGemRankIndex(rank: RiftGemRank): number {
  return RIFT_GEM_RANKS.indexOf(rank);
}

/** The rank `offset` steps from `rank`, or null off either end. */
export function riftGemRankOffset(rank: RiftGemRank, offset: number): RiftGemRank | null {
  return RIFT_GEM_RANKS[riftGemRankIndex(rank) + offset] ?? null;
}

// ---------------------------------------------------------------------------
// The band

export const RIFT_BAND_RANKS: readonly RiftTier[] = ['C', 'B', 'A', 'S'];

export const RIFTFORGED_BAND_BASE_ITEM_LEVEL: Readonly<Record<RiftTier, number>> = {
  C: 26,
  B: 30,
  A: 34,
  S: 38,
};

export const RIFTFORGED_BAND_STAMINA: Readonly<Record<RiftTier, number>> = {
  C: 4,
  B: 5,
  A: 6,
  S: 7,
};

/** The highest gem rank a band of each rank accepts. */
export const RIFTFORGED_BAND_GEM_CAP: Readonly<Record<RiftTier, RiftGemRank>> = {
  C: 'B',
  B: 'A',
  A: 'S',
  S: 'SSS',
};

/** Socket layout, identical on every rank: two main, then two secondary. */
export const RIFTFORGED_BAND_SOCKETS: readonly RiftGemKind[] = [
  'main',
  'main',
  'secondary',
  'secondary',
];

/** Stamina the Frame's masterwork mark adds to the band. */
export const RIFTFORGED_BAND_MASTERWORK_STAMINA = 1;

/** Stamina each loot-quality tier adds to the band (the item level bonus is
 *  the shared +2 per tier, loot_quality/core.ts lootQualityItemLevelBonus). */
export const RIFTFORGED_BAND_QUALITY_STAMINA_PER_TIER = 1;

/** The Setting item a rank-up INTO each rank consumes (C is the forge rank). */
export const RIFT_SETTING_ITEM_IDS: Readonly<Record<Exclude<RiftTier, 'C'>, string>> = {
  B: 'rift_setting_b',
  A: 'rift_setting_a',
  S: 'rift_setting_s',
};

export interface RiftforgedBandState {
  rank: RiftTier;
  /** One entry per RIFTFORGED_BAND_SOCKETS slot: a gem item id or null. */
  gems: (string | null)[];
  /** The Frame was a masterwork craft. */
  masterwork?: true;
}

export function nextRiftBandRank(rank: RiftTier): RiftTier | null {
  return RIFT_BAND_RANKS[RIFT_BAND_RANKS.indexOf(rank) + 1] ?? null;
}

/** Whether a band of `bandRank` may hold a gem of `gemRank`. */
export function riftBandAcceptsGemRank(bandRank: RiftTier, gemRank: RiftGemRank): boolean {
  return riftGemRankIndex(gemRank) <= riftGemRankIndex(RIFTFORGED_BAND_GEM_CAP[bandRank]);
}

/** The band's whole rolled stat line: rank Stamina, the masterwork and
 *  quality Stamina, and every socketed gem. Unknown gem ids add nothing. */
export function riftforgedBandStats(
  state: RiftforgedBandState,
  qualityTier = 0,
): Record<string, number> {
  const out: Record<string, number> = {
    sta:
      RIFTFORGED_BAND_STAMINA[state.rank] +
      (state.masterwork ? RIFTFORGED_BAND_MASTERWORK_STAMINA : 0) +
      Math.max(0, qualityTier) * RIFTFORGED_BAND_QUALITY_STAMINA_PER_TIER,
  };
  for (const id of state.gems) {
    const gem = id ? riftGemDef(id) : undefined;
    if (!gem) continue;
    out[gem.stat] = (out[gem.stat] ?? 0) + gem.value;
  }
  return out;
}

/** The band's item level before the shared loot-quality bonus: the rank's
 *  base plus each socketed gem's colour-blind step. */
export function riftforgedBandItemLevel(state: RiftforgedBandState): number {
  let level = RIFTFORGED_BAND_BASE_ITEM_LEVEL[state.rank];
  for (const id of state.gems) {
    const gem = id ? riftGemDef(id) : undefined;
    if (gem) level += RIFT_GEM_ITEM_LEVEL_STEP[gem.rank];
  }
  return level;
}

/** Rebuild a band record from untrusted input (JSONB or the wire). Null when
 *  the rank is not a band rank. Sockets are normalized to the layout: an
 *  unknown gem, a gem of the wrong kind for its socket, or a gem above the
 *  rank's cap empties that socket (the caller returns nothing for it: a gem
 *  is only ever lost this way through corrupt data). */
export function sanitizeRiftforgedBandState(input: unknown): RiftforgedBandState | null {
  if (!input || typeof input !== 'object') return null;
  const src = input as { rank?: unknown; gems?: unknown; masterwork?: unknown };
  if (typeof src.rank !== 'string' || !(RIFT_BAND_RANKS as readonly string[]).includes(src.rank))
    return null;
  const rank = src.rank as RiftTier;
  const raw = Array.isArray(src.gems) ? src.gems : [];
  const gems = RIFTFORGED_BAND_SOCKETS.map((kind, i) => {
    const id = raw[i];
    if (typeof id !== 'string') return null;
    const gem = riftGemDef(id);
    if (!gem || gem.kind !== kind || !riftBandAcceptsGemRank(rank, gem.rank)) return null;
    return id;
  });
  return { rank, gems, ...(src.masterwork === true && { masterwork: true as const }) };
}

/** Every gem id currently socketed, in socket order. */
export function riftforgedBandGemIds(state: RiftforgedBandState): string[] {
  return state.gems.filter((g): g is string => typeof g === 'string');
}

// ---------------------------------------------------------------------------
// Transmute

export function riftTransmutePatternItemId(colour: RiftGemColour): string {
  return `pattern_rift_transmute_${colour}`;
}

export const RIFT_TRANSMUTE_PATTERN_ITEM_IDS: readonly string[] = RIFT_GEM_COLOURS.map(
  riftTransmutePatternItemId,
);

/** The PlayerMeta.knownRecipes entry a learned transmute pattern records. */
export function riftTransmuteKnownKey(colour: RiftGemColour): string {
  return `rift_transmute_${colour}`;
}

export function riftTransmutePatternColour(itemId: string): RiftGemColour | null {
  for (const colour of RIFT_GEM_COLOURS)
    if (riftTransmutePatternItemId(colour) === itemId) return colour;
  return null;
}

/** The gem a transmute of `gemId` into `colour` produces, or null when the
 *  transmute is not allowed (same colour, or a D/C gem into a secondary). */
export function riftTransmuteResult(gemId: string, colour: RiftGemColour): string | null {
  const gem = riftGemDef(gemId);
  if (!gem || gem.colour === colour || !riftGemExists(colour, gem.rank)) return null;
  return riftGemItemId(colour, gem.rank);
}

// ---------------------------------------------------------------------------
// Rift rewards (docs/design/riftforged-band.md "Rift rewards")

/** Chance one rift trash kill drops one essence, by the rift's rank. */
export const RIFT_TRASH_ESSENCE_CHANCE: Readonly<Record<RiftTier, number>> = {
  C: 0.1,
  B: 0.15,
  A: 0.2,
  S: 0.25,
};

/** Flat essence on a rift theme boss's corpse, by the rift's rank. */
export const RIFT_BOSS_ESSENCE: Readonly<Record<RiftTier, number>> = { C: 1, B: 1, A: 2, S: 2 };

/** Essence each race winner receives straight into the bags. */
export const RIFT_FIRST_CLEAR_ESSENCE: Readonly<Record<RiftTier, number>> = {
  C: 2,
  B: 3,
  A: 4,
  S: 5,
};

/** Per-winner gem rolls on a first clear. `perKill` chances are divided by
 *  the number of winners (each winner rolls independently at that share). */
export const RIFT_GEM_DROP_ROLLS: readonly {
  offset: number;
  chance: number;
  perKill: boolean;
  sOnly: boolean;
}[] = [
  { offset: -1, chance: 0.5, perKill: false, sOnly: false },
  { offset: 0, chance: 0.15, perKill: false, sOnly: false },
  { offset: 1, chance: 0.125, perKill: true, sOnly: false },
  { offset: 2, chance: 0.075, perKill: true, sOnly: true },
];

/** The gem rank a rift of `tier` drops as its "own" rank (C rift -> C gem). */
export function riftGemRankForTier(tier: RiftTier): RiftGemRank {
  return tier;
}

/** Chance of each transmute pattern on a first-clear boss corpse (one
 *  exclusive group over RIFT_TRANSMUTE_PATTERN_ITEM_IDS). */
export const RIFT_TRANSMUTE_PATTERN_CHANCE = 0.025;

/** Chance of one vault-boss gear piece on a first-clear boss corpse. */
export const RIFT_FIRST_CLEAR_VAULT_GEAR_CHANCE = 0.2;

/** Both ring slots support the legendary travel spell. Resolve the id and
 *  rank on the same slot, never on an arbitrary copy in the bags. */
export function wornRiftwalkBand(
  equipment?: Partial<Record<'ring1' | 'ring2', string>>,
  instances?: Partial<Record<'ring1' | 'ring2', ItemInstancePayload>>,
): RiftforgedBandState | undefined {
  if (equipment?.ring1 && isBandOfTranscendence(equipment.ring1, instances?.ring1))
    return instances?.ring1?.riftBand;
  if (equipment?.ring2 && isBandOfTranscendence(equipment.ring2, instances?.ring2))
    return instances?.ring2?.riftBand;
  return undefined;
}
