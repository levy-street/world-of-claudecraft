// Who stands in a scripted cinematic's frame (the scene's shot itself is
// scripted_cinematic_core.ts's; the first is the Masterless Strength's death):
// only the world and its subject. While a scene plays for THIS viewer, every
// player model (the viewer's own and every raider's), every pet or summon,
// and the dungeon's exit portal are hidden from the render, as are the
// renderer's player-facing overlays (the target reticle, the aura rings,
// world markers and pings). The HUD side (unit frames, nameplates, floating
// combat text, raid frames, toasts) is ../game/cinematic_hold.ts's. Handed
// back the moment the scene lets go: the renderer's own visibility pass runs
// first every frame, so nothing here needs restoring.
//
// The decision is pure (`cinematicHidesEntity`); the pass is a thin loop the
// renderer calls once a frame after its entity views are placed.

import { SMITH_HEART_AFTERMATH_NPC } from '../sim/content/smith_heart_aftermath';
import { scriptedCinematic } from './scripted_cinematic_core';

/** The slice of an entity the decision reads. */
export interface CinematicCastEntity {
  kind: string;
  templateId?: string | null;
  ownerId?: number | null;
}

/** Is `e` kept out of a playing cinematic's frame? Players and anything a
 *  player owns (pets, totems, summons), the dungeon exit (its door and its
 *  light column open only once the scene hands back), and Captain Thessaly
 *  of the Heart's aftermath (sim/encounters/smith_heart/final_aftermath.ts:
 *  the sim brings her in once the scene's seconds have run, but a client
 *  whose scene runs behind the sim must still never hold her in a shot). */
export function cinematicHidesEntity(e: CinematicCastEntity): boolean {
  if (e.kind === 'player') return true;
  if (e.ownerId !== undefined && e.ownerId !== null && e.ownerId >= 0) return true;
  if (e.kind === 'npc' && e.templateId === SMITH_HEART_AFTERMATH_NPC) return true;
  return e.kind === 'object' && e.templateId === 'dungeon_exit';
}

/** Is `e` kept out of the frame right now (a scene is playing)? For the
 *  renderer's per-entity draws that sit outside the entity's own view group
 *  (its floor contact blob). Once the scene has cut back to the chase
 *  camera (its weight 0, the fade coming up), the players and their pets
 *  stand in the room again; the exit stays shut until the scene lets go. */
export function cinematicHidesNow(e: CinematicCastEntity): boolean {
  const f = scriptedCinematic();
  if (!f.active || !cinematicHidesEntity(e)) return false;
  return f.weight > 0 || waitsForHandBack(e);
}

/** Kept out until the scene lets go (past its cut back to the chase camera):
 *  the exit, and Thessaly. */
function waitsForHandBack(e: CinematicCastEntity): boolean {
  if (e.kind === 'object') return e.templateId === 'dungeon_exit';
  return e.kind === 'npc' && e.templateId === SMITH_HEART_AFTERMATH_NPC;
}

/** Hide the cast (`views` the renderer's entity views, `extras` its
 *  player-facing overlay groups) while a scene plays. Returns how many views
 *  it hid (0 when no scene plays). */
export function applyCinematicCast(
  views: Iterable<[number, { group: { visible: boolean } }]>,
  entity: (id: number) => CinematicCastEntity | undefined,
  extras: readonly ({ visible: boolean } | null | undefined)[],
): number {
  if (!scriptedCinematic().active) return 0;
  let hidden = 0;
  for (const [id, v] of views) {
    const e = entity(id);
    if (!e || !cinematicHidesNow(e)) continue;
    v.group.visible = false;
    hidden++;
  }
  for (const g of extras) if (g) g.visible = false;
  return hidden;
}
