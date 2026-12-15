// The character-save halves of every standing cosmetic preference a player
// sets on their own body: the sheathed weapon, the hidden helm, and the two
// heraldries (the Dawn Battle Standard, standard_heraldry.ts; the Rift Feather
// Glider canopy, glider_heraldry.ts). sim.ts's addPlayer and
// serializeCharacter each make ONE call for all of them (monolith ratchet).
//
// Every field is sparse: absent while the player keeps the default (drawn
// weapon, shown helm, default heraldry), so pre-feature saves stay
// byte-identical, and the save fragment keeps the keys in their historical
// order (weaponStowed, helmHidden, standardDesign, then gliderDesign).

import type { CharacterState } from './character_state';
import { gliderDesignSaveFragment, loadGliderDesign } from './glider_heraldry';
import { loadStandardDesign, standardDesignSaveFragment } from './standard_heraldry';
import type { Entity } from './types';

type CosmeticPreferenceState = Pick<
  CharacterState,
  'weaponStowed' | 'helmHidden' | 'standardDesign' | 'gliderDesign'
>;

/** Restore every saved preference (absent or invalid loads as the default). */
export function loadCosmeticPreferences(player: Entity, saved: CosmeticPreferenceState): void {
  // Resume with the weapon sheathed exactly as saved (absent = drawn).
  if (saved.weaponStowed) player.weaponStowed = true;
  if (saved.helmHidden) player.helmHidden = true;
  loadStandardDesign(player, saved.standardDesign);
  loadGliderDesign(player, saved.gliderDesign);
}

/** The sparse CharacterState fragment for every preference. */
export function cosmeticPreferenceSaveFragment(
  player: Pick<Entity, 'weaponStowed' | 'helmHidden' | 'standardDesign' | 'gliderDesign'>,
): CosmeticPreferenceState {
  return {
    ...(player.weaponStowed ? { weaponStowed: true } : {}),
    ...(player.helmHidden ? { helmHidden: true } : {}),
    ...standardDesignSaveFragment(player),
    ...gliderDesignSaveFragment(player),
  };
}
