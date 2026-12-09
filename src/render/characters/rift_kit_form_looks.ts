// Ossenth's Skeletal Curse / Grave Divide body (ranked-rift necro kit,
// src/sim/rift/rift_boss_kit/necro.ts): the player wears the skeleton
// minion's own rig and clips on the polymorph slot
// (form_visual_selection_core.ts RIFT_KIT_FORM_ASSETS).
//
// Playtest: it first borrowed Gourdlight Eve's trick skeleton, sized 2.05 for
// a few seconds of costume, which drew a head and a half shorter than the
// player it replaced and in the atlas's dark grey, so a cursed player was
// hard to find on the Boneyard's dark floor in the middle of the adds. This
// body stands a touch taller than a player, in pale bone with a soft
// atlas-scaled self-light, so it reads as YOU at a glance; the soul fire in
// its eyes and hands (rift_kit_necro_fx.ts) is sized from the same height.
import type { VisualDef } from './manifest';

/** The cursed skeleton's drawn height (a player stands about 2.8). */
export const RIFT_SKELETON_FORM_HEIGHT = 3.05;
/** Bleached bone: the tint pulls the minion's grey atlas toward it. */
export const RIFT_SKELETON_BONE = 0xf0e4c6;

/** The rift kit's form bodies, derived from the creature defs in `visuals`. */
export function riftKitFormLooks(
  visuals: Readonly<Record<string, VisualDef>>,
): Record<string, VisualDef> {
  const out: Record<string, VisualDef> = {};
  const skeleton = visuals.skel_minion;
  if (skeleton) {
    out.form_rift_skeleton = {
      ...skeleton,
      height: RIFT_SKELETON_FORM_HEIGHT,
      tint: RIFT_SKELETON_BONE,
      tintStrength: 0.5,
      selfIllumination: 0.32,
    };
  }
  return out;
}
