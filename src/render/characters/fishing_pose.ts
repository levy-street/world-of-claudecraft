// How a player body fishes: the keyed clips it plays and the rule that puts its
// weapons on its back while the rod is out. Pure and three-free, so a test reads
// it directly; visual.ts and manifest.ts are its thin consumers.
import { FISHING_CAST_ID } from '../../sim/types';
import type { ClipMap } from './manifest';

/** The cast out (one-shot), then the wait (loop), keyed per fit in
 *  scripts/assets/woc_keyed_anims/keyed/fishing.mjs. */
export const FISH_CAST_CLIP = 'Woc_Fish_Cast';
export const FISH_WAIT_CLIP = 'Woc_Fish_Wait';

/** Every WOC body fishes the same way, whatever its class routes for its spells. */
export function withFishingClips(clips: ClipMap): ClipMap {
  return {
    ...clips,
    castByAbility: { ...clips.castByAbility, [FISHING_CAST_ID]: FISH_WAIT_CLIP },
    castIntroByAbility: { ...clips.castIntroByAbility, [FISHING_CAST_ID]: FISH_CAST_CLIP },
  };
}

/** The one-shot a cast opens with before its looping clip, if the rig has one. */
export function castIntroClip(
  intros: Readonly<Record<string, string>> | undefined,
  ability: string | null,
): string | undefined {
  return ability ? intros?.[ability] : undefined;
}

/** True while the body holds the rod: weapons go to the back as when seated. */
export function holdsFishingRod(castingAbility: string | null | undefined): boolean {
  return castingAbility === FISHING_CAST_ID;
}
