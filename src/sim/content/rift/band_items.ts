// Riftforged Band content (docs/design/riftforged-band.md): the band, its Rift
// Core and Band Frame, the rank-up Settings, the two Forge consumables, the
// ten transmute patterns and every new rift gem. The numbers behind these
// records (gem values, fees, caps) live in rift/riftforged_band.ts; this file
// only declares the items.
//
// The gem records are generated from RIFT_GEM_DEFS so the id, name and table
// can never disagree. The three A-rank secondary gems already exist as the
// legacy rift_gem_crimson / azure / verdant (items.ts) and are skipped here.
import { RIFT_CORE_IDS } from '../../rift/band_quest_data';
import {
  BEZEL_CLASP_ITEM_ID,
  RELEASING_SIGIL_ITEM_ID,
  RIFT_GEM_COLOURS,
  RIFT_GEM_DEFS,
  RIFT_GEM_RANK_PREFIX,
  RIFT_SETTING_ITEM_IDS,
  RIFTFORGED_BAND_FRAME_ITEM_ID,
  RIFTFORGED_BAND_ITEM_ID,
  type RiftGemDef,
  type RiftGemRank,
  riftTransmutePatternItemId,
} from '../../rift/riftforged_band';
import type { ItemDef } from '../../types';

/** The legacy gems that are the A-rank secondary set (declared in items.ts). */
const LEGACY_GEM_IDS = new Set(['rift_gem_crimson', 'rift_gem_azure', 'rift_gem_verdant']);

const COLOUR_NAME: Readonly<Record<string, string>> = {
  amber: 'Amber',
  ivory: 'Ivory',
  violet: 'Violet',
  golden: 'Golden',
  onyx: 'Onyx',
  crimson: 'Crimson',
  azure: 'Azure',
  verdant: 'Verdant',
  sapphire: 'Sapphire',
  pearl: 'Pearl',
};

const GEM_QUALITY: Readonly<Record<RiftGemRank, NonNullable<ItemDef['quality']>>> = {
  D: 'uncommon',
  C: 'uncommon',
  B: 'rare',
  A: 'epic',
  S: 'epic',
  SS: 'epic',
  SSS: 'epic',
};

export function riftGemDisplayName(gem: Pick<RiftGemDef, 'colour' | 'rank'>): string {
  const prefix = RIFT_GEM_RANK_PREFIX[gem.rank];
  const base = `${COLOUR_NAME[gem.colour]} Rift Gem`;
  return prefix ? `${prefix} ${base}` : base;
}

/** Every NEW gem item (the legacy A-rank secondary gems excluded). */
export const RIFTFORGED_GEM_ITEMS: Record<string, ItemDef> = Object.fromEntries(
  RIFT_GEM_DEFS.filter((gem) => !LEGACY_GEM_IDS.has(gem.id)).map((gem) => [
    gem.id,
    {
      id: gem.id,
      name: riftGemDisplayName(gem),
      kind: 'tool',
      quality: GEM_QUALITY[gem.rank],
      stackSize: 20,
      sellValue: 0,
    } satisfies ItemDef,
  ]),
);

const TRANSMUTE_PATTERN_ITEMS: Record<string, ItemDef> = Object.fromEntries(
  RIFT_GEM_COLOURS.map((colour) => {
    const id = riftTransmutePatternItemId(colour);
    return [
      id,
      {
        id,
        name: `Pattern: Transmute to ${COLOUR_NAME[colour]}`,
        kind: 'tool',
        quality: 'epic',
        sellValue: 100,
        teachesRiftTransmute: colour,
      } satisfies ItemDef,
    ];
  }),
);

export const RIFTFORGED_BAND_ITEMS: Record<string, ItemDef> = {
  // The band itself: a stat-free ring shell; every stat lives in the copy's
  // rolled aggregate, rebuilt from instance.riftBand (rift/riftforged_band.ts).
  [RIFTFORGED_BAND_ITEM_ID]: {
    id: RIFTFORGED_BAND_ITEM_ID,
    name: 'Riftforged Band',
    kind: 'armor',
    slot: 'ring',
    quality: 'epic',
    requiredLevel: 20,
    // Never vendor-sold (docs/design/riftforged-band.md): disenchant, salvage
    // or destroy it instead, each of which returns its gems.
    sellValue: 0,
    noVendorSell: true,
    noMarketList: true,
  },
  ...Object.fromEntries(
    (['C', 'B', 'A', 'S'] as const).map((rank) => [
      RIFT_CORE_IDS[rank],
      {
        id: RIFT_CORE_IDS[rank],
        name: {
          C: 'Rift Core',
          B: 'Condensed Rift Core',
          A: 'Resonating Rift Core',
          S: 'Prismatic Rift Core',
        }[rank],
        kind: 'quest',
        quality: 'epic',
        soulbound: true,
        noVendorSell: true,
        noMarketList: true,
        unique: true,
        sellValue: 0,
      } satisfies ItemDef,
    ]),
  ),
  // The Jewelcrafting half of the band. A masterwork craft (+1 Stamina) and
  // the loot-quality tier ride this copy into the band it forges.
  [RIFTFORGED_BAND_FRAME_ITEM_ID]: {
    id: RIFTFORGED_BAND_FRAME_ITEM_ID,
    name: 'Band Frame',
    kind: 'tool',
    quality: 'rare',
    sellValue: 0,
    lootQualityCarrier: true,
  },
  [RIFT_SETTING_ITEM_IDS.B]: {
    id: RIFT_SETTING_ITEM_IDS.B,
    name: 'Rift Setting: Rank B',
    kind: 'tool',
    quality: 'rare',
    stackSize: 20,
    sellValue: 0,
  },
  [RIFT_SETTING_ITEM_IDS.A]: {
    id: RIFT_SETTING_ITEM_IDS.A,
    name: 'Rift Setting: Rank A',
    kind: 'tool',
    quality: 'epic',
    stackSize: 20,
    sellValue: 0,
  },
  [RIFT_SETTING_ITEM_IDS.S]: {
    id: RIFT_SETTING_ITEM_IDS.S,
    name: 'Rift Setting: Rank S',
    kind: 'tool',
    quality: 'epic',
    stackSize: 20,
    sellValue: 0,
  },
  [BEZEL_CLASP_ITEM_ID]: {
    id: BEZEL_CLASP_ITEM_ID,
    name: 'Bezel Clasp',
    kind: 'tool',
    quality: 'uncommon',
    stackSize: 20,
    sellValue: 50,
  },
  [RELEASING_SIGIL_ITEM_ID]: {
    id: RELEASING_SIGIL_ITEM_ID,
    name: 'Releasing Sigil',
    kind: 'tool',
    quality: 'uncommon',
    stackSize: 20,
    sellValue: 50,
  },
  ...TRANSMUTE_PATTERN_ITEMS,
  ...RIFTFORGED_GEM_ITEMS,
};
