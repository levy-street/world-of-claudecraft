// What the map tooltip and the parchment say about following a treasure map
// (src/sim/treasure_map_focus.ts): which map is followed, where a set-aside
// map's X lies, and how long until another may be followed. DOM-free; the
// tooltip (treasure_map_tooltip_view.ts) and the window only print these lines.

import { TREASURE_SITES_BY_ID, type TreasureMapRarity } from '../../../sim/content/treasure_maps';
import type { IWorld } from '../../../world_api';
import { durationText } from '../../duration_text';
import { zoneDisplayName } from '../../entity_i18n';
import { t } from '../../i18n';

export type TreasureMapStatusWorld = Pick<IWorld, 'treasureMap' | 'treasureMapStatus'>;

/** Whole minutes rounded up (never 0), whole hours from an hour on: the same
 *  figure the sim's own refusals print. */
export function treasureWaitText(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  return durationText(minutes >= 60 ? Math.ceil(minutes / 60) * 3600 : minutes * 60);
}

/** The wait that stands between the player and another map, or '' when none.
 *  The switch timer only matters while a map is followed. */
export function treasureMapWaitLine(world: TreasureMapStatusWorld): string {
  const { switchMs, restMs, openHoardMs } = world.treasureMapStatus();
  if (restMs > 0) return t('hudChrome.treasureMap.restWait', { time: treasureWaitText(restMs) });
  if (openHoardMs > 0)
    return t('hudChrome.treasureMap.openHoardWait', { time: treasureWaitText(openHoardMs) });
  if (switchMs > 0 && world.treasureMap)
    return t('hudChrome.treasureMap.switchWait', { time: treasureWaitText(switchMs) });
  return '';
}

/** The tooltip's lines for a map of `rarity`: its own state, then any wait. */
export function treasureMapStatusLines(
  world: TreasureMapStatusWorld,
  rarity: TreasureMapRarity,
): string[] {
  const followed = world.treasureMap?.rarity === rarity;
  const siteId = followed ? world.treasureMap?.siteId : world.treasureMapStatus().setAside[rarity];
  const zoneId = siteId ? TREASURE_SITES_BY_ID[siteId]?.zoneId : undefined;
  const state = zoneId
    ? t(followed ? 'hudChrome.treasureMap.followed' : 'hudChrome.treasureMap.setAside', {
        zone: zoneDisplayName(zoneId),
      })
    : '';
  return [state, treasureMapWaitLine(world)].filter((line) => line !== '');
}
