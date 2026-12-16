// Quality modifies the original item line. Enchants and gems retain attribution.
import { lootQualityBonuses, lootQualityWeapon } from '../sim/loot_quality';
import { perfectedCollectionTopUp } from '../sim/professions/perfecting_bonus';
import type { ItemDef, ItemInstancePayload } from '../sim/types';
import { esc } from './esc';
import { t } from './i18n';
import { itemAffixTooltipLines, itemRatingTooltipLines } from './item_affix_tooltip';
import { instanceBonusStatLines, itemNumber, itemStatName } from './item_instance_tooltip';
import { riftBandTooltipLines, riftGemTooltipLines } from './rift_band_tooltip';
import { riftforgedBandTooltipLines, riftforgedItemTooltipLines } from './riftforged_band_tooltip';

export function itemCombatTooltipLines(item: ItemDef, instance?: ItemInstancePayload): string {
  // A band copy's quality Stamina already rides its rebuilt rolled line.
  const bonuses: Partial<Record<string, number>> =
    instance?.rift || instance?.riftBand ? {} : { ...lootQualityBonuses(item, instance) };
  // A Perfected Crucible collection piece reads at its raised item level on
  // every line. Its frozen primary record already renders as the instance
  // bonus lines below (rolled.stats); the derived rest (armor, ratings, Spell
  // and Healing Power, any primary difference) folds into the base lines here,
  // the loot-quality idiom, so the instance lines never count it twice.
  for (const [key, value] of Object.entries(perfectedCollectionTopUp(item, instance) ?? {})) {
    bonuses[key] = (bonuses[key] ?? 0) + value;
  }
  const stats = { ...item.stats };
  for (const key of ['armor', 'str', 'agi', 'sta', 'int', 'spi'] as const) {
    if (bonuses[key]) stats[key] = (stats[key] ?? 0) + bonuses[key];
  }
  const resolved = { ...item, stats };
  // Every lane qualityBonusesAtLevel emits, so the Warfare line (the lower of
  // the two PvP ratings) resolves like combat does in recalcPlayerStats.
  for (const key of [
    'spellPower',
    'healPower',
    'hitRating',
    'critRating',
    'hasteRating',
    'pvpOffenseRating',
    'pvpDefenseRating',
  ] as const) {
    const bonus = bonuses[key === 'healPower' ? 'healingPower' : key];
    if (bonus) resolved[key] = (item[key] ?? 0) + bonus;
  }
  let html = '';
  const weapon = lootQualityWeapon(item, instance);
  if (weapon) {
    html += `<div class="tt-stat">${esc(
      t('itemUi.tooltip.damageSpeed', {
        min: itemNumber(weapon.min),
        max: itemNumber(weapon.max),
        speed: itemNumber(weapon.speed, 1),
      }),
    )}</div>`;
    html += `<div class="tt-stat">${esc(
      t('itemUi.tooltip.dps', {
        dps: itemNumber((weapon.min + weapon.max) / 2 / weapon.speed, 1),
      }),
    )}</div>`;
  }
  for (const [key, value] of Object.entries(stats)) {
    if (value === undefined) continue;
    html +=
      key === 'armor'
        ? `<div class="tt-stat">${esc(t('itemUi.tooltip.armorStat', { value: itemNumber(value) }))}</div>`
        : `<div class="tt-green">${esc(t('itemUi.tooltip.stat', { value: itemNumber(value), stat: itemStatName(key) }))}</div>`;
  }
  return (
    html +
    instanceBonusStatLines(instance, instance?.rift ? item : undefined) +
    riftBandTooltipLines(instance) +
    riftforgedBandTooltipLines(instance) +
    itemAffixTooltipLines(resolved) +
    riftGemTooltipLines(item) +
    riftforgedItemTooltipLines(item) +
    itemRatingTooltipLines(resolved)
  );
}
