// The per-frame LOOK diffs of a live character view: the paperdoll helm eye,
// a redesigned authored look, and a WOC modular body's worn armor. Lifted out
// of the renderer's entity loop so the three rules sit together and a Vitest
// reads them directly; the renderer stays a thin consumer.
//
// Two of the rules RECOMPOSE (a composed KayKit body's helm and look are
// geometry, so the view's remembered visual key is nulled and the renderer's
// next-key diff reuses its whole base-visual replace path: click-target
// handoff, compile gating). The third is a visibility flip on the visual it
// already has (CharacterVisual.setWocEquipment), which is why it runs AFTER the
// base visual settles for the frame while the other two run before.
import type { Entity, EquipSlot, PlayerClass } from '../sim/types';
import { isMechWearer } from '../sim/types';
import { modularLookFor } from './characters';
import { wocBodyScaleOf } from './characters/modular';
import { modularLookChanged } from './characters/player_look_core';
import { drawsSeasonalHead, effectiveHelmHidden } from './characters/seasonal_head_core';
import type { WocHeadAppearanceInput } from './characters/woc_head_look_core';
import { classBodyComposes } from './characters/woc_parts_core';
import { type WocRace, wocRaceOf } from './characters/woc_race_core';

/**
 * The least time between two bodies being rebuilt because their race's body file became
 * ready. The file is ready for every body of that race in view in the same frame; rebuilt
 * together they would all be built inside that one frame. One at a time, a crowd of thirty
 * turns over in about a second and a half, and until its turn a body keeps drawing on the
 * shared one, named and clickable as ever. The render clock, never the sim's: this paces
 * drawing only.
 */
export const RACE_BODY_REBUILD_GAP_MS = 50;

let nextRaceRebuildAt = Number.NEGATIVE_INFINITY;

/** Whether a race body rebuild may be let through at `now`, taking the turn if so. */
function raceRebuildDue(now: number): boolean {
  if (now < nextRaceRebuildAt) return false;
  nextRaceRebuildAt = now + RACE_BODY_REBUILD_GAP_MS;
  return true;
}

/** Test seam: forget the last race body rebuild, so the next one is due at once. */
export function resetRaceRebuildPacingForTest(): void {
  nextRaceRebuildAt = Number.NEGATIVE_INFINITY;
}

/** The slice of the renderer's EntityView these diffs read and write. */
export interface LiveLookView {
  visualKey: string | null;
  /** last-rendered paperdoll eye toggle, diffed to recompose the kit helm */
  helmHidden: boolean;
  /** last-composed authored look: a plain reference copy of e.modularAppearance,
   *  never normalized, so an unchanged reference short-circuits without a
   *  stringify next frame */
  modularAppearance: Record<string, unknown> | null | undefined;
  /** The view's built body, as far as these diffs ask it anything: whether the race body
   *  it was built without has landed (CharacterVisual.wocRaceBodyLanded; it stands on the
   *  fit's shared body until then). Absent or null: nothing built yet. */
  visual?: { wocRaceBodyLanded?(): boolean } | null;
}

/** The dressing half of a character visual (CharacterVisual.setWocEquipment,
 *  setWocHeadLook for the modular head, and setBodyScale for the body size). */
export interface WocDressable {
  setWocEquipment(
    equipped: Readonly<Partial<Record<EquipSlot, string>>> | null | undefined,
    helmHidden: boolean,
  ): boolean;
  setWocHeadLook?(app: WocHeadAppearanceInput): boolean;
  setBodyScale?(scale: number): boolean;
  setRace?(race: WocRace): boolean;
  setSeasonalHead?(on: boolean): boolean;
}

/**
 * The recompose diffs, run BEFORE the frame's base-visual update.
 *
 * Live helm toggle: the composed kit's head piece is part of the geometry,
 * not a texture, so flipping it means recomposing the body. Composed entities
 * only: a fixed class rig has no kit helm to take off, and a mech wearer keeps
 * the mech body (index.ts skips their look), so neither may force a pointless
 * dispose/rebuild.
 *
 * Live redesign: the server pushed a changed authored look onto this live
 * entity and the client mirror reassigned e.modularAppearance from a fresh
 * wire read. Cheap reference check first, exactly like every other diff in the
 * renderer's pass; the reference alone is not a verdict because the SAME mirror
 * also reassigns it on every unrelated identity record (an equip, a level-up),
 * so modularLookChanged does the real by-value comparison before anything is
 * nulled. modularLookFor reads the NEW state, which is null exactly when a
 * cleared look needs the body to fall back to the class rig, so a previously
 * composed body (a non-null prev reference) recomposes too. The reference is
 * copied every time this fires, changed or not, so the cheap check stays quiet
 * until the next real reassignment.
 */
export function diffComposedLook(e: Entity, v: LiveLookView, now?: number): void {
  // A WOC body built before its race's own body file landed stands on the fit's shared
  // body. Once the file is ready, the remembered key is nulled and the base-visual update
  // below this diff rebuilds the body on its race's own (the path a body-type change
  // takes). One read a frame, for a player's body and an NPC's alike. A file is ready for
  // every body of its race at once (a town of NPCs, a raid of one race), and each rebuild is
  // a whole body build, so they are let through one at a time (raceRebuildDue).
  if (v.visual?.wocRaceBodyLanded?.() && raceRebuildDue(now ?? performance.now())) {
    v.visualKey = null;
  }
  // The helm bit is the paperdoll eye OR a worn seasonal head (seasonal_head_core.ts).
  const helmHidden = effectiveHelmHidden(e);
  if (helmHidden !== v.helmHidden) {
    v.helmHidden = helmHidden;
    if (!isMechWearer(e) && modularLookFor(e)) v.visualKey = null;
  }
  if (e.modularAppearance !== v.modularAppearance) {
    if (modularLookChanged(v.modularAppearance, e.modularAppearance)) {
      const composedBefore = v.modularAppearance != null;
      // A WOC-bodied class composes nothing: only its BODY FILE follows the
      // appearance (the female pick, playerVisualKey), so only a body-type
      // change rebuilds it. Every other field it draws (the modular head's
      // picks, face controls and colours, and the body size) lands IN PLACE
      // through diffWornArmor's setWocHeadLook and setBodyScale, so a face or
      // size redesign never rebuilds it.
      const wocBody = e.kind === 'player' && !classBodyComposes(e.templateId as PlayerClass);
      const rebuild = wocBody
        ? bodyPickOf(v.modularAppearance) !== bodyPickOf(e.modularAppearance)
        : !!modularLookFor(e) || composedBefore;
      if (!isMechWearer(e) && rebuild) v.visualKey = null;
    }
    v.modularAppearance = e.modularAppearance;
  }
}

/** The body a stored appearance picks: the WOC body file (female or male) and the race,
 *  whose head type the built body hangs. A change of either is another body. */
function bodyPickOf(app: Record<string, unknown> | null | undefined): string {
  return `${app?.gender === 'female' ? 'female' : 'male'}:${wocRaceOf(app)}`;
}

/** The dressing diff, run AFTER the base visual settled: a WOC modular body
 *  dresses itself from the worn set (the six armor slots and the paperdoll eye)
 *  with a visibility flip per part, never a rebuild; every other rig answers
 *  false at once. Returns whether the body changed. */
export function diffWornArmor(e: Entity, visual: WocDressable): boolean {
  // Only a player has a worn set to dress from. A mob on a WOC body (the
  // Nythraxis court's vision of Captain Aldren rides the warrior def) keeps
  // the assembly's default kit rather than reading its empty slots as bare.
  if (e.kind !== 'player') return false;
  const dressed = visual.setWocEquipment(e.equippedItems, effectiveHelmHidden(e));
  // the worn seasonal pumpkin head on the head bone (a flag flip; lazy first build)
  visual.setSeasonalHead?.(drawsSeasonalHead(e));
  // the modular head: a reference compare per frame, a flag/uniform flip on change
  const head = visual.setWocHeadLook?.(e.modularAppearance) ?? false;
  // the body size: one read and a compare per frame, a pose-wrap scale on change
  // (it runs before the renderer reads the frame's height for the nameplate)
  const size = visual.setBodyScale?.(wocBodyScaleOf(e.modularAppearance)) ?? false;
  // the race: one read and a compare per frame, its size on the pose wrap on change
  const race = visual.setRace?.(wocRaceOf(e.modularAppearance)) ?? false;
  return dressed || head || size || race;
}
