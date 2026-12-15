// The Master Baiter Invitational rod skins' player-facing labels and card art,
// shared by the Tournament Master's shop window and the Cosmetics window's Rod
// Skins tab. The art is the Blender card render of each skin's own model
// (scripts/fishing_tournament/render_rod_skin_cards.mjs).

import type { RodSkinId } from '../sim/content/fishing_tournament';
import { t } from './i18n';
import type { TranslationKey } from './i18n.catalog';

export const ROD_SKIN_ART_DIR = '/ui/store/rod_skins';

const NAME_KEYS: Readonly<Record<RodSkinId, TranslationKey>> = {
  gilded_reel: 'hudChrome.fishingTournament.rodSkins.gilded_reel',
  osmium_glowreel: 'hudChrome.fishingTournament.rodSkins.osmium_glowreel',
  emberdrake_rod: 'hudChrome.fishingTournament.rodSkins.emberdrake_rod',
  cogwound_rod: 'hudChrome.fishingTournament.rodSkins.cogwound_rod',
  sweetheart_rod: 'hudChrome.fishingTournament.rodSkins.sweetheart_rod',
};

const DESC_KEYS: Readonly<Record<RodSkinId, TranslationKey>> = {
  gilded_reel: 'hudChrome.fishingTournament.rodSkinDescs.gilded_reel',
  osmium_glowreel: 'hudChrome.fishingTournament.rodSkinDescs.osmium_glowreel',
  emberdrake_rod: 'hudChrome.fishingTournament.rodSkinDescs.emberdrake_rod',
  cogwound_rod: 'hudChrome.fishingTournament.rodSkinDescs.cogwound_rod',
  sweetheart_rod: 'hudChrome.fishingTournament.rodSkinDescs.sweetheart_rod',
};

export function rodSkinName(id: RodSkinId): string {
  return t(NAME_KEYS[id]);
}

export function rodSkinDescription(id: RodSkinId): string {
  return t(DESC_KEYS[id]);
}

export function rodSkinArt(id: RodSkinId): string {
  return `${ROD_SKIN_ART_DIR}/${id}.webp`;
}
