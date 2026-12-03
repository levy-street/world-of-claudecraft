// Resolve an action-bar core icon key (action_bar_view.ts) to the slot label's
// background-image value. Kept out of the painter so it holds no icon table or
// literal URL; the painter calls this only when a slot's icon key changes.
// Extracted from hud.ts (a pure key-to-url resolver needs none of the
// coordinator's state), so the Hud passes it through as a bare function.

import { talentsFor } from '../../../sim/content/talents';
import type { PlayerClass } from '../../../sim/types';
import { iconDataUrl } from '../../icons';
import {
  talentIconDataUrl,
  talentSpecIconCssBackground,
  talentSpecIconRef,
} from '../../talent_icons';
import {
  ABILITY_ICON_PREFIX,
  ATTACK_ICON_KEY,
  EMPTY_ICON_KEY,
  ITEM_ICON_PREFIX,
} from './action_bar_view';
import { BUILD_ICON_PREFIX } from './build_slot_core';

export function actionBarIconBg(iconKey: string): string {
  if (iconKey === EMPTY_ICON_KEY) return '';
  if (iconKey === ATTACK_ICON_KEY) return `url(${iconDataUrl('ability', 'attack')})`;
  if (iconKey.startsWith(BUILD_ICON_PREFIX))
    return buildIconBg(iconKey.slice(BUILD_ICON_PREFIX.length));
  if (iconKey.startsWith(ITEM_ICON_PREFIX)) {
    return `url(${iconDataUrl('item', iconKey.slice(ITEM_ICON_PREFIX.length))})`;
  }
  return `url(${iconDataUrl('ability', iconKey.slice(ABILITY_ICON_PREFIX.length))})`;
}

// A saved-build slot wears its spec's art (the talents window's spec crest), or the
// generic talent crest for a build with no spec picked. The key is `<class>:<spec>`
// because two classes can share a spec id.
function buildIconBg(classAndSpec: string): string {
  const split = classAndSpec.indexOf(':');
  const cls = classAndSpec.slice(0, split) as PlayerClass;
  const specId = classAndSpec.slice(split + 1);
  const spec = talentsFor(cls)?.specs.find((candidate) => candidate.id === specId);
  const art = spec ? talentSpecIconCssBackground(talentSpecIconRef(spec)) : null;
  return art ?? `url(${talentIconDataUrl({ kind: 'crest', id: 'talent_choice' })})`;
}
