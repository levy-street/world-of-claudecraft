// The body a store stage draws for the player (the Armory try-on, the mount stage, a guild
// hall offer): their class rig as their OWN character. A WOC class body is built as the
// look's race (its body file and its head type are fixed at build, AssembleOptions.wocHead)
// and wears the look's head and size, the way the world builds a player (index.ts
// createCharacterVisual) and the turntable draws one (preview.ts applyWocLook). The Combat
// Mech and every other rig carry no look and are built exactly as before.
//
// One builder, so the stages cannot drift from each other, and none of them shows a
// stand-in human where the player made an orc. Handed the armor the player wears
// (PreviewAppearance.wornEquipment), the body is dressed in it the way the world dresses
// them; handed none, it keeps its class kit, as a body nobody dresses always has.
import { visualAssetsResident } from './assets';
import { VISUALS } from './manifest';
import { wocBodyScaleOf } from './modular';
import { type PreviewAppearance, previewAppearanceVisual } from './preview_appearance';
import { CharacterVisual } from './visual';
import type { WocHeadAppearanceInput } from './woc_head_look_core';
import { ensureWocHeadForAppearance } from './woc_head_packs';
import { type WocRace, wocRaceOf } from './woc_race_core';

/** The look a stage's body wears, and the race it is built as: the appearance's own on a
 *  WOC class body, none on any other rig (the mech has no head to dress and no race). */
function ownLook(a: PreviewAppearance): {
  key: string;
  look: WocHeadAppearanceInput;
  race: WocRace | null;
} {
  const key = previewAppearanceVisual(a).visualKey;
  const look: WocHeadAppearanceInput = a.appearance ?? null;
  return { key, look, race: VISUALS[key]?.wocCharacter ? wocRaceOf(look) : null };
}

/**
 * Whether every file the body of `a` is built from is resident: its rig, its clips and its
 * race's own body file. With `fetch` (the default) what is missing is asked for, and the
 * landing fires onCharacterAssetReady. Ask before building: a body built before its race's
 * file lands stands on the shared base, and a stage has no rebuild of its own.
 */
export function ownLookBodyResident(a: PreviewAppearance, fetch = true): boolean {
  const { key, race } = ownLook(a);
  return visualAssetsResident(key, fetch, race ?? undefined);
}

/**
 * Build the body of `a`. Its hands are the ones the appearance carries (an empty weapon
 * slot is an empty hand, as in the world) unless `mainhandItemId` names another mainhand
 * (the Armory's stand-in for a skin neither hand can show).
 */
export function createOwnLookBody(
  a: PreviewAppearance,
  mainhandItemId?: string | null,
): CharacterVisual {
  const pv = previewAppearanceVisual(a);
  const { look, race } = ownLook(a);
  const fit = VISUALS[pv.visualKey]?.wocCharacter?.fit;
  // the look's head files ride beside the body and never hold it back (the world's rule)
  if (fit && race) ensureWocHeadForAppearance(fit, look);
  const visual = new CharacterVisual(
    pv.visualKey,
    0xffffff,
    a.skin,
    mainhandItemId === undefined ? pv.weaponItemId : mainhandItemId,
    pv.weaponOverride,
    pv.offhandItemId,
    null,
    { bareWhenUnarmed: true, ...(race ? { wocHead: look } : {}) },
  );
  if (race) {
    visual.setWocHeadLook(look);
    visual.setBodyScale(wocBodyScaleOf(look));
    visual.setRace(race);
    // the armor they wear and their helm choice (a slot holding nothing is bare)
    if (a.wornEquipment !== undefined) {
      visual.setWocEquipment(a.wornEquipment, a.helmHidden ?? false);
    }
  }
  return visual;
}
