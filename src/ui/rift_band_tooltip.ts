// Riftbound band tooltip lines, the thin painter over rift/band_ladder.ts.
//
// A band is priced by its COPY (the rift record), not its stat-free ItemDef
// shell, so the item-level readout that hud.ts derives per definition for
// every other piece is derived per instance here, and the rank / upgrade /
// socket lines that explain the copy live beside it. The gem line tells a
// player what a bag gem will do before they walk it to the forge.
import type { RiftGemId } from '../sim/content/rift/items';
import { PRIMARY_STATS } from '../sim/item_budget';
import { activeItemInstanceStats } from '../sim/item_instance_stats';
import { itemInstanceLevel, itemScore } from '../sim/item_level';
import { lootQualityBonuses, lootQualityWeapon } from '../sim/loot_quality';
import { RIFT_GEM_RATING_STAT, riftBandItemLevel } from '../sim/rift/band_ladder';
import { riftforgedBandItemLevel } from '../sim/rift/riftforged_band';
import type { ItemDef, ItemInstancePayload } from '../sim/types';
import { esc } from './esc';
import { t } from './i18n';
import { itemNumber } from './item_instance_tooltip';
import { riftforgedGemTooltipLines } from './riftforged_band_tooltip';

export interface ItemLevelReadout {
  level: number;
  score: number;
}

/** The "Item Level N" / "Score S" pair for a tooltip: per definition for an
 *  authored piece (item_level.ts), per copy for a Riftbound band, whose level
 *  is its rank base plus essence upgrades and whose score is the rolled
 *  primary line the ladder priced onto it, and per copy for a Riftforged Band
 *  (rank base plus each socketed gem's step, rolled primary line scored). Undefined when the piece has no
 *  derivable level (the caller omits the lines). */
export function itemLevelReadout(
  item: ItemDef,
  instance?: ItemInstancePayload,
): ItemLevelReadout | undefined {
  const rift = instance?.rift;
  const riftBand = instance?.riftBand;
  if (rift || riftBand) {
    const rolled = activeItemInstanceStats(instance, item) ?? {};
    let score = itemScore(item);
    for (const stat of PRIMARY_STATS) score += rolled[stat] ?? 0;
    const fallback = riftBand
      ? riftforgedBandItemLevel(riftBand)
      : riftBandItemLevel(rift!.tier, rift!.upgradeLevel);
    return { level: itemInstanceLevel(item, instance) ?? fallback, score };
  }
  const level = itemInstanceLevel(item, instance);
  if (level === undefined) return undefined;
  const bonus = lootQualityBonuses(item, instance);
  const stats = { ...item.stats };
  for (const key of ['str', 'agi', 'sta', 'int', 'spi', 'armor'] as const) {
    if (bonus[key]) stats[key] = (stats[key] ?? 0) + bonus[key];
  }
  const weapon = lootQualityWeapon(item, instance);
  const resolved =
    item.kind === 'weapon' && weapon ? { ...item, stats, weapon } : { ...item, stats };
  return { level, score: itemScore(resolved) };
}

function subLine(text: string): string {
  return `<div class="tt-sub">${esc(text)}</div>`;
}

/** The bind, rank, upgrade, and socket lines of a band copy ('' for any other
 *  copy). A band is owner-bound personal reward gear, stated with the classic
 *  Soulbound line here rather than the commission bond line. */
export function riftBandTooltipLines(instance?: ItemInstancePayload): string {
  const rift = instance?.rift;
  if (!rift) return '';
  return (
    `<div class="tt-sub" style="color:var(--gold)">${esc(t('hudChrome.itemSoulbound'))}</div>` +
    subLine(t('hudChrome.itemTooltip.riftTier', { tier: rift.tier })) +
    subLine(
      t('hudChrome.itemTooltip.riftUpgrade', {
        level: itemNumber(rift.upgradeLevel),
        max: itemNumber(rift.maxUpgradeLevel),
      }),
    ) +
    subLine(
      t('hudChrome.itemTooltip.riftSockets', {
        used: itemNumber(rift.gems.length),
        total: itemNumber(rift.gemSlots),
      }),
    )
  );
}

/** What a Rift gem grants once socketed, stated on the gem itself so the
 *  choice is legible in the bag ('' for a non-gem). Every rift gem reads the
 *  Riftforged Band lines (riftforged_band_tooltip.ts); the three legacy gems
 *  are its A-rank secondary gems, whose rating equals the legacy band's
 *  RIFT_GEM_RATING, so one stat line is true for both bands. */
export function riftGemTooltipLines(item: ItemDef): string {
  const legacy = RIFT_GEM_RATING_STAT[item.id as RiftGemId] !== undefined;
  return riftforgedGemTooltipLines(item, legacy);
}
