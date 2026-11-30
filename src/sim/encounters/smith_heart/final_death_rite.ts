// The Masterless Strength's death cinematic, the sim's half: the fight is
// over, and for the length of the scene (DEATH_RITE_SECONDS) nothing in the
// Heart may hurt anyone who stands in it. The client plays the scene itself
// (src/render/smith_heart_fx/final_death_camera_core.ts, the letterboxed
// camera; src/game/heart_death_cinematic.ts, the held input and the skip),
// driven by the boss's death as IWorld shows it, so offline and online play
// it the same; the sim decides the kill, speaks the scene's two lines on
// their beats (final_voice.ts DEATH_LINE_AT) and wards every player in the
// Heart (`Entity.damageImmune`, the encounter-owned hard immunity every
// damage path checks first) until the scene ends.
//
// Every difficulty, every kill (finishFinal), and a dev replay
// (`/dev heart cinematic`). A player who skips the scene on their screen
// keeps the ward until it ends (nothing stands to fight; the ward only
// covers the scene's seconds). Only the ward this module set is ever
// cleared: a player who leaves the Heart loses it at once.
//
// Zero rng, no clock but the claim's.

import type { InstanceSlot } from '../../sim';
import type { SimContext } from '../../sim_context';
import type { Entity } from '../../types';
import { beginAftermath } from './final_aftermath';
import { heartListeners } from './final_scope';
import { beginDeathVoice, stepDeathVoice } from './final_voice';

/** How long the scene runs (seconds after the fall): the renderer's
 *  DEATH_END (src/render/smith_heart_fx/final_death_core.ts, pinned equal by
 *  tests/smith_heart_death_cinematic.test.ts) plus a breath for a client a
 *  little behind the server. */
export const DEATH_RITE_SECONDS = 31;

interface Rite {
  exitId: number | null;
  from: number;
  /** The players this rite warded (and only those are ever unwarded). */
  warded: Set<number>;
}

const rites = new WeakMap<InstanceSlot, Rite>();

/** The fall (or a dev replay of it): the scene's lines and its ward begin. */
export function beginDeathRite(ctx: SimContext, inst: InstanceSlot): void {
  const old = rites.get(inst);
  if (old) unward(ctx, old, null);
  rites.set(inst, { exitId: inst.exitId, from: ctx.time, warded: new Set() });
  beginDeathVoice(ctx, inst);
  // Captain Thessaly comes in once the scene has ended (final_aftermath.ts).
  beginAftermath(ctx, inst);
}

/** Is the claim's death scene running (seconds left, 0 none)? */
export function deathRiteLeft(ctx: SimContext, inst: InstanceSlot): number {
  const r = rites.get(inst);
  if (!r || r.exitId !== inst.exitId) return 0;
  return Math.max(0, DEATH_RITE_SECONDS - (ctx.time - r.from));
}

function unward(ctx: SimContext, r: Rite, keep: ReadonlySet<number> | null): void {
  for (const id of r.warded) {
    if (keep?.has(id)) continue;
    const e = ctx.entities.get(id);
    if (e) e.damageImmune = false;
    r.warded.delete(id);
  }
}

const _here = new Set<number>();

/** One tick of the claim's scene: the lines on their beats; every player in
 *  the Heart warded while it runs, the ward lifted from anyone who left and
 *  from everyone at its end. */
export function stepDeathRite(ctx: SimContext, inst: InstanceSlot, boss: Entity | null): void {
  stepDeathVoice(ctx, inst, boss);
  const r = rites.get(inst);
  if (!r) return;
  if (r.exitId !== inst.exitId || ctx.time - r.from >= DEATH_RITE_SECONDS) {
    unward(ctx, r, null);
    rites.delete(inst);
    return;
  }
  _here.clear();
  for (const p of heartListeners(ctx, inst)) {
    _here.add(p.id);
    if (p.dead) continue;
    // A ward some other system set is never taken over (nor cleared).
    if (!p.damageImmune) {
      p.damageImmune = true;
      r.warded.add(p.id);
    }
  }
  unward(ctx, r, _here);
}
