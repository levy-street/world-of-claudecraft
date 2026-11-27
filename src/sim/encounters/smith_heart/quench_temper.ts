// The Guardian of the Quench's tank swap (docs/design/raid/smith_heart.md
// section 7.3; the owner's brief of 2026-11-16): Rime-Tempered.
//
//   Tempering Strike  her swing cleave (every 4th landed swing, the
//                     template's) tempers its target: a stack of
//                     Rime-Tempered (refreshed by each strike, gone
//                     `temperSeconds` after the last).
//   Each stack        holds the tank's cold bar at least the tier's
//                     `temperCold` a stack (a huddle warms it no lower), and
//                     makes her own auto-attacks land the tier's `temperStep`
//                     harder on them (swing_stack.ts; no limit to the stacks,
//                     the strike's own blow and every other hit unchanged).
//   Heroic, Mythic    15 a stack, and the fifth stack freezes the tank solid (quench_cold.ts `freezePlayer`,
//                     the fight's own threat: the rime cracks any immunity,
//                     double damage taken). The tanks swap at 3.
//   Normal            12 a stack, the floor six stacks' worth at most (72):
//                     never a freeze on its own; the swings force the swap.
//   Immunities        the cold is no damage (quench_bite.ts): the stack and
//                     its floor land on a warded tank too, the aura is
//                     undispellable, and the freeze it brings bites through.
//
// The strike is read off the swing kernel's count (a reset to 0 is the
// cleave landing, as final.ts watches the Forge Fist): the swing's target is
// the guardian's aggro target that tick. The only rng is the strike's own
// blow on the tank (its damage roll, after the stack).

import type { Entity } from '../../types';
import { addCold, chillOf, freezePlayer, isFrozen } from './quench_cold';
import { QUENCH_AURAS, QUENCH_NAMES, QUENCH_TUNING as T, temperFloor } from './quench_ids';
import { frostHit, type QuenchScope, roll } from './quench_scope';
import { addSwingStack } from './swing_stack';

/** Temper `p` once (a Tempering Strike landed on them): one stack more (no
 *  limit), the timer refreshed, her own swings on them raised (swing_stack.ts),
 *  the bar lifted to its floor (a floor at full freezes them, and the freeze
 *  takes the stacks). Exported for the dev trigger and the tests. */
export function temper(s: QuenchScope, p: Entity): number {
  if (p.dead || isFrozen(s, p.id)) return 0;
  const r = s.rules;
  const stacks = addSwingStack(s.ctx, p, s.boss, {
    id: QUENCH_AURAS.tempered,
    name: QUENCH_NAMES.tempered,
    step: r.temperStep,
    seconds: T.temperSeconds,
    school: 'frost',
    value2: r.temperCold,
    value3: r.temperSwap,
  });
  // Heroic and Mythic: the last stack freezes the tank solid (the freeze
  // spends the stacks).
  if (r.temperFreezes && stacks >= r.temperMax) {
    freezePlayer(s, p);
    return stacks;
  }
  // Normal: the floor climbs no higher than `temperMax` stacks' worth.
  const floor = temperFloor(p.auras, r.temperCold, r.temperMax);
  const c = chillOf(s, p.id);
  if (floor > c.cold) addCold(s, p, floor - c.cold);
  return stacks;
}

/** One tick: a Tempering Strike that landed this tick tempers its target. */
export function watchTemperingStrike(s: QuenchScope): void {
  const b = s.boss;
  const now = b.swingCleaveCount ?? 0;
  const seen = s.st.cleaveSeen ?? 0;
  s.st.cleaveSeen = now;
  if (!(now === 0 && seen > 0)) return;
  const id = b.aggroTargetId;
  if (id === null) return;
  const t = s.players.find((p) => p.id === id);
  if (!t || t.dead) return;
  temper(s, t);
  // The strike's own frost blow, after the stack (a named blow: the stacks
  // never raise it). A freeze the stack just brought (Heroic, Mythic) takes
  // the blow too.
  if (!t.dead && T.temperHitMax > 0)
    frostHit(s, t, roll(s, T.temperHitMin, T.temperHitMax), QUENCH_NAMES.strike);
}
