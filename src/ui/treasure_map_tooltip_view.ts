import { HOARD_SUGGESTED_PLAYERS } from '../sim/content/treasure_maps';
import type { ItemDef } from '../sim/types';
import { esc } from './esc';
import {
  type TreasureMapStatusWorld,
  treasureMapStatusLines,
} from './hud/treasure/treasure_map_status_view';
import { formatNumber, t } from './i18n';

/** The same fixed party size used by the encounter, shown before spending a map,
 *  then whether this map is followed or set aside and any wait before another. */
export function treasureMapTooltipLine(item: ItemDef, world?: TreasureMapStatusWorld): string {
  if (item.use?.type !== 'treasureMap') return '';
  const lines = [
    t('questUi.log.suggestedPlayers', {
      count: formatNumber(HOARD_SUGGESTED_PLAYERS[item.use.rarity]),
    }),
    ...(world ? treasureMapStatusLines(world, item.use.rarity) : []),
  ];
  return lines.map((line) => `<div class="tt-sub">${esc(line)}</div>`).join('');
}
