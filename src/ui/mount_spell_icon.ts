// The Summon Mount icon's image (the look comes from mount_spell_icon_core.ts):
// the same painting the Cosmetics window shows for that look, a store skin's art
// or a mount's reins art.

import { mountSkinArt } from './woc_store_view';

/** The image URL for a Summon Mount look (mountSpellLook's presentation key). */
export function mountSpellIconUrl(look: string): string {
  return mountSkinArt(look);
}
