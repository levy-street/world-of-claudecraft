// Riftforged Band tooltip lines, the thin painter over rift/riftforged_band.ts
// (docs/design/riftforged-band.md). The legacy Riftbound band keeps its own
// lines in rift_band_tooltip.ts; the two families never share a line.
//
// A band copy states its bind, rank, gem cap and every socket in layout
// order (an empty main or secondary socket, or the socketed gem's name and
// the stat it grants). A gem states its rank, its socket kind, the lowest
// band rank that holds it and the stat it grants, so a bag gem is legible
// before the player walks it to the Rift Forge. Every other band item (the
// Rift Core, the Band Frame, the rank-up Settings, the two Forge consumables
// and the transmute patterns) states what it is spent on, read off the same
// live tables the Forge (rift/riftforged_forge.ts) charges.

import { ITEMS } from '../sim/data';
import { BAND_RECOVERY_COST, RIFT_CORE_IDS } from '../sim/rift/band_quest_data';
import {
  BAND_REFRAME_FEE,
  BEZEL_CLASP_ITEM_ID,
  nextRiftBandRank,
  RELEASING_SIGIL_ITEM_ID,
  RIFT_BAND_RANKS,
  RIFT_GEM_REMOVAL_FEE,
  RIFT_GEM_SOCKET_FEE,
  RIFT_GEM_TRANSMUTE_FEE,
  RIFT_SETTING_ITEM_IDS,
  RIFTFORGED_BAND_FRAME_ITEM_ID,
  RIFTFORGED_BAND_GEM_CAP,
  RIFTFORGED_BAND_MASTERWORK_STAMINA,
  RIFTFORGED_BAND_SOCKETS,
  RIFTFORGED_BAND_STAMINA,
  type RiftGemColour,
  type RiftGemDef,
  type RiftGemRank,
  riftBandAcceptsGemRank,
  riftGemDef,
  riftGemExists,
  riftGemKindOf,
  riftTransmuteKnownKey,
  riftTransmutePatternColour,
} from '../sim/rift/riftforged_band';
import type { ItemDef, ItemInstancePayload, RiftTier } from '../sim/types';
import { itemDisplayName } from './entity_i18n';
import { esc } from './esc';
import { type TranslationKey, t } from './i18n';
import { itemNumber, itemStatName } from './item_instance_tooltip';
import { tooltipLine } from './tooltip_line_core';

function subLine(text: string): string {
  return `<div class="tt-sub">${esc(text)}</div>`;
}

function descLine(text: string): string {
  return `<div class="tt-desc">${esc(text)}</div>`;
}

/** A gem's stat line, e.g. "+6 Strength": the ONE source the tooltip and the
 *  Rift Forge window (hud/rift_forge/riftforged_band_section.ts) share. */
export function riftGemStatText(gem: RiftGemDef): string {
  return t('itemUi.tooltip.stat', { value: itemNumber(gem.value), stat: itemStatName(gem.stat) });
}

/** The lowest band rank that may hold a gem of `rank` (the band caps only
 *  ever rise with rank, so every higher band holds it too). */
export function lowestBandRankFor(rank: RiftGemRank): RiftTier | undefined {
  return RIFT_BAND_RANKS.find((band) => riftBandAcceptsGemRank(band, rank));
}

/** The bind, rank, gem cap and socket lines of a Riftforged Band copy ('' for
 *  any other copy). Bound to the forger, stated with the classic Soulbound
 *  line like the legacy band. */
export function riftforgedBandTooltipLines(instance?: ItemInstancePayload): string {
  const band = instance?.riftBand;
  if (!band) return '';
  let html =
    `<div class="tt-sub" style="color:var(--gold)">${esc(t('hudChrome.itemSoulbound'))}</div>` +
    `<div class="tt-sub" style="color:var(--gold)">${esc(
      t('hudChrome.itemTooltip.riftforgedOnePerCharacter'),
    )}</div>` +
    subLine(
      t(
        band.rank === 'S'
          ? 'hudChrome.riftForge.band.rank'
          : 'hudChrome.itemTooltip.riftforgedRank',
        { rank: band.rank },
      ),
    ) +
    subLine(
      t('hudChrome.itemTooltip.riftforgedGemCap', { rank: RIFTFORGED_BAND_GEM_CAP[band.rank] }),
    );
  RIFTFORGED_BAND_SOCKETS.forEach((kind, i) => {
    const id = band.gems[i];
    const gem = id ? riftGemDef(id) : undefined;
    const item = id ? ITEMS[id] : undefined;
    if (gem && item) {
      html += `<div class="tt-green">${esc(
        t('hudChrome.itemTooltip.riftforgedSocketGem', {
          gem: itemDisplayName(item),
          bonus: riftGemStatText(gem),
        }),
      )}</div>`;
      return;
    }
    html += subLine(
      t(
        kind === 'main'
          ? 'hudChrome.itemTooltip.riftforgedSocketEmptyMain'
          : 'hudChrome.itemTooltip.riftforgedSocketEmptySecondary',
      ),
    );
  });
  if (band.rank === 'S') html += descLine(t('riftwalk.description'));
  return html;
}

/** A rift gem's own lines: its rank, the socket kind it fits, the lowest band
 *  rank that holds it, and the stat it grants once socketed ('' for any other
 *  item). The three legacy gems are the A-rank secondary gems and also fit a
 *  legacy Riftbound band for the same rating, said on one extra line. */
export function riftforgedGemTooltipLines(item: ItemDef, legacyBandGem: boolean): string {
  const gem = riftGemDef(item.id);
  if (!gem) return '';
  const band = lowestBandRankFor(gem.rank);
  return (
    subLine(t('hudChrome.itemTooltip.riftforgedGemRank', { rank: gem.rank })) +
    subLine(
      t(
        gem.kind === 'main'
          ? 'hudChrome.itemTooltip.riftforgedGemMainSocket'
          : 'hudChrome.itemTooltip.riftforgedGemSecondarySocket',
      ),
    ) +
    (band === 'S'
      ? subLine(t('hudChrome.itemTooltip.riftforgedGemBandOnlyS'))
      : band
        ? subLine(t('hudChrome.itemTooltip.riftforgedGemBandMin', { rank: band }))
        : '') +
    `<div class="tt-green">${esc(riftGemStatText(gem))}</div>` +
    (legacyBandGem ? subLine(t('hudChrome.itemTooltip.riftforgedGemLegacyBand')) : '')
  );
}

/** The band rank a band is made at (the Forge mints rank C). */
const FORGED_BAND_RANK = RIFT_BAND_RANKS[0];

/** The localized colour name key per gem colour (tooltip and Forge window). */
export const RIFT_GEM_COLOUR_KEY: Readonly<Record<RiftGemColour, TranslationKey>> = {
  amber: 'hudChrome.riftForge.band.colour.amber',
  ivory: 'hudChrome.riftForge.band.colour.ivory',
  violet: 'hudChrome.riftForge.band.colour.violet',
  golden: 'hudChrome.riftForge.band.colour.golden',
  onyx: 'hudChrome.riftForge.band.colour.onyx',
  crimson: 'hudChrome.riftForge.band.colour.crimson',
  azure: 'hudChrome.riftForge.band.colour.azure',
  verdant: 'hudChrome.riftForge.band.colour.verdant',
};

/** The essence fee line: the cheapest and dearest gem rank of a fee table. */
function essenceFeeLine(key: TranslationKey, fees: Readonly<Record<RiftGemRank, number>>): string {
  const values = Object.values(fees);
  return subLine(
    t(key, {
      min: itemNumber(Math.min(...values)),
      max: itemNumber(Math.max(...values)),
    }),
  );
}

/** The rank a Setting raises a band FROM and TO, or null for any other item. */
function settingStep(itemId: string): { from: RiftTier; to: RiftTier } | null {
  for (const from of RIFT_BAND_RANKS) {
    const to = nextRiftBandRank(from);
    if (to && to !== 'C' && RIFT_SETTING_ITEM_IDS[to] === itemId) return { from, to };
  }
  return null;
}

/** The use lines of every Riftforged Band item that is not the band or a gem:
 *  the Rift Core, the Band Frame, the rank-up Settings, the Bezel Clasp, the
 *  Releasing Sigil ('' for any other item; a transmute pattern answers off the
 *  viewer, in riftTransmutePatternTooltipLines below). */
export function riftforgedItemTooltipLines(item: ItemDef): string {
  const id = item.id;
  const rank = RIFT_BAND_RANKS.find((r) => RIFT_CORE_IDS[r] === id);
  if (rank)
    return (
      descLine(
        rank === 'C'
          ? t('hudChrome.itemTooltip.riftforgedCoreUse', { rank })
          : t('hudChrome.itemTooltip.riftforgedUpgradeCore', {
              rank,
              setting: itemDisplayName(ITEMS[RIFT_SETTING_ITEM_IDS[rank]]),
            }),
      ) +
      subLine(t('hudChrome.itemTooltip.riftforgedCoreSource', { rank })) +
      subLine(
        t('hudChrome.itemTooltip.riftforgedRecovery', {
          rank,
          fee: itemNumber(BAND_RECOVERY_COST[rank]),
        }),
      )
    );
  if (id === RIFTFORGED_BAND_FRAME_ITEM_ID)
    return (
      descLine(t('hudChrome.itemTooltip.riftforgedFrameUse', { rank: FORGED_BAND_RANK })) +
      subLine(t('hudChrome.itemTooltip.riftforgedReplace', { fee: itemNumber(BAND_REFRAME_FEE) })) +
      subLine(
        t('hudChrome.itemTooltip.riftforgedFrameCarry', {
          value: itemNumber(RIFTFORGED_BAND_MASTERWORK_STAMINA),
        }),
      )
    );
  if (id === BEZEL_CLASP_ITEM_ID)
    return (
      descLine(t('hudChrome.itemTooltip.riftforgedClaspUse')) +
      essenceFeeLine('hudChrome.itemTooltip.riftforgedEssenceFee', RIFT_GEM_SOCKET_FEE)
    );
  if (id === RELEASING_SIGIL_ITEM_ID)
    return (
      descLine(t('hudChrome.itemTooltip.riftforgedSigilUse')) +
      essenceFeeLine('hudChrome.itemTooltip.riftforgedEssenceFee', RIFT_GEM_REMOVAL_FEE)
    );
  const step = settingStep(id);
  if (step) {
    const { from, to } = step;
    return (
      descLine(t('hudChrome.itemTooltip.riftforgedSettingUse', { from, to })) +
      subLine(
        t('hudChrome.itemTooltip.riftforgedNeedsCore', {
          core: itemDisplayName(ITEMS[RIFT_CORE_IDS[to]]),
        }),
      ) +
      subLine(
        t('hudChrome.itemTooltip.riftforgedSettingResult', {
          value: itemNumber(RIFTFORGED_BAND_STAMINA[to] - RIFTFORGED_BAND_STAMINA[from]),
          cap: RIFTFORGED_BAND_GEM_CAP[to],
        }),
      )
    );
  }
  return '';
}

/** What a transmute pattern's gate lines read off the viewer, satisfied
 *  structurally by IWorld's `craftingIdentity` from BOTH worlds. */
export interface RiftTransmuteViewer {
  /** False until an online client's first crafting snapshot lands: the two
   *  fields below are empty defaults until then, so neither gate may answer. */
  synced: boolean;
  knownRecipes: readonly string[];
  craftSkills: Readonly<Record<string, number>>;
}

/** A transmute pattern's lines ('' for any other item), in the order every
 *  other pattern reads (hud/professions/recipe_pattern_tooltip_view.ts): what
 *  it teaches, the craft gate (red when it would refuse), the red known line,
 *  then what a transmute costs. The gates mirror learnRiftTransmutePattern. */
export function riftTransmutePatternTooltipLines(
  item: ItemDef,
  viewer: RiftTransmuteViewer,
): string {
  const colour = riftTransmutePatternColour(item.id);
  if (!colour) return '';
  const name = t(RIFT_GEM_COLOUR_KEY[colour]);
  const unpracticed = viewer.synced && (viewer.craftSkills.jewelcrafting ?? 0) <= 0;
  const known = viewer.synced && viewer.knownRecipes.includes(riftTransmuteKnownKey(colour));
  // A D or C gem has no secondary colour to become (riftTransmuteResult).
  const lowRankBarred =
    riftGemKindOf(colour) === 'secondary' &&
    !riftGemExists(colour, 'D') &&
    !riftGemExists(colour, 'C');
  return (
    descLine(t('hudChrome.itemTooltip.riftforgedPatternUse', { colour: name })) +
    tooltipLine(
      unpracticed ? 'tt-red' : 'tt-sub',
      t('hudChrome.itemTooltip.riftforgedPatternRequires'),
    ) +
    (known ? tooltipLine('tt-red', t('hudChrome.training.alreadyKnown')) : '') +
    (lowRankBarred
      ? subLine(t('hudChrome.itemTooltip.riftforgedPatternNoLowRank', { colour: name }))
      : '') +
    essenceFeeLine('hudChrome.itemTooltip.riftforgedTransmuteFee', RIFT_GEM_TRANSMUTE_FEE)
  );
}
