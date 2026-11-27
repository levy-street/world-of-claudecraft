// The Smith's Heart's tank-swap stacks (the owner's brief of 2026-11-28):
// each guardian's tank-buster lays one more stack of its swap debuff on the
// tank, with no limit, and every stack makes THAT guardian's own auto-attacks
// land `step` harder on the carrier (a `swing_vuln`, combat/swing_vuln.ts).
// The tank-busters themselves and every other hit keep their plain size, so
// a tank part-way up the stacks lives through the next one; past the swap
// count the swings alone outrun the healing, and the stacks fall off a tank
// that swapped out `seconds` after the last one landed.
//
// Hammer's Weight (council_wrath.ts), Wind-Battered and Thunder-Laden
// (breath_blow.ts) and Rime-Tempered (quench_temper.ts) ride it; each fight
// keeps its own aura's other jobs (the throw, the Leaping Bolt draw, the cold
// floor) on `value2` and the tier's swap count on `value3`.
//
// No rng; one aura event per stack. `src/sim`-pure.

import type { SimContext } from '../../sim_context';
import type { Aura, Entity } from '../../types';

export interface SwingStackSpec {
  id: string;
  name: string;
  /** A stack's raise to the guardian's auto-attacks (0.5: 50 percent). */
  step: number;
  /** How long the stacks last after the last one (each refreshes them). */
  seconds: number;
  school: Aura['school'];
  /** The fight's own number for the client (the throw, the draw, the cold). */
  value2?: number;
  /** The tier's swap count (the HUD's tank swap alert, the bots). */
  value3: number;
}

/** Stacks of `id` on `p` (0 without it). Pure. */
export function swingStacks(p: Pick<Entity, 'auras'>, id: string): number {
  const a = p.auras.find((x) => x.id === id);
  return a ? Math.max(1, a.stacks ?? 1) : 0;
}

/** One stack more of `spec` on `p`, laid by `boss` (whose swings it raises):
 *  the timer refreshed, the raise the step times the stacks. Returns the
 *  stacks it now carries. */
export function addSwingStack(
  ctx: SimContext,
  p: Entity,
  boss: Entity,
  spec: SwingStackSpec,
): number {
  const have = p.auras.find((x) => x.id === spec.id);
  const stacks = (have ? Math.max(1, have.stacks ?? 1) : 0) + 1;
  const value = spec.step * stacks;
  if (have) {
    have.kind = 'swing_vuln';
    have.stacks = stacks;
    have.value = value;
    have.value2 = spec.value2;
    have.value3 = spec.value3;
    have.remaining = spec.seconds;
    have.duration = spec.seconds;
    // The heir that took the job up (the council) swings with them now.
    have.sourceId = boss.id;
    // The refresh event carries what applyAura's does (the parse recorder
    // and the combat log read the stack count and the refresh mark).
    ctx.emit({
      type: 'aura',
      targetId: p.id,
      name: spec.name,
      gained: true,
      sourceId: boss.id,
      abilityId: spec.id,
      stacks,
      refresh: true,
    });
    return stacks;
  }
  ctx.applyAura(p, {
    id: spec.id,
    name: spec.name,
    kind: 'swing_vuln',
    remaining: spec.seconds,
    duration: spec.seconds,
    value,
    ...(spec.value2 !== undefined ? { value2: spec.value2 } : {}),
    value3: spec.value3,
    stacks,
    sourceId: boss.id,
    school: spec.school,
    undispellable: true,
  });
  return stacks;
}
