// Riftforged Band tooltip lines, the thin painter over rift/riftforged_band.ts
// (docs/design/riftforged-band.md). The legacy Riftbound band keeps its own
// lines in rift_band_tooltip.ts; the two families never share a line.
//
// A band copy states its bind, rank, gem cap and every socket in layout
// order (an empty main or secondary socket, or the socketed gem's name and
// the stat it grants). A gem states its rank, its socket kind, the lowest
// band rank that holds it and the stat it grants, so a bag gem is legible
// before the player walks it to the Rift Forge.
import { ITEMS } from '../sim/data';
import {
  RIFT_BAND_RANKS,
  RIFTFORGED_BAND_GEM_CAP,
  RIFTFORGED_BAND_SOCKETS,
  type RiftGemDef,
  type RiftGemRank,
  riftBandAcceptsGemRank,
  riftGemDef,
} from '../sim/rift/riftforged_band';
import type { ItemDef, ItemInstancePayload, RiftTier } from '../sim/types';
import { itemDisplayName } from './entity_i18n';
import { esc } from './esc';
import { t } from './i18n';
import { itemNumber, itemStatName } from './item_instance_tooltip';

function subLine(text: string): string {
  return `<div class="tt-sub">${esc(text)}</div>`;
}

function gemStatText(gem: RiftGemDef): string {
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
    subLine(t('hudChrome.itemTooltip.riftforgedRank', { rank: band.rank })) +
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
          bonus: gemStatText(gem),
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
    `<div class="tt-green">${esc(gemStatText(gem))}</div>` +
    (legacyBandGem ? subLine(t('hudChrome.itemTooltip.riftforgedGemLegacyBand')) : '')
  );
}
