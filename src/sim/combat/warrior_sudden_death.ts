// Sudden Death (Arms passive): a landed melee hit, an auto-attack OR a weapon
// strike, has a chance to open a window in which Early Grave can be cast on a
// target at any health for no rage. The free cost and the health-gate bypass
// ride the 'sudden_death' aura (combat/empower_next.ts, combat/execute_threshold.ts);
// this module only rolls and applies it.
//
// Callers: the auto-attack driver (combat/auto_attack.ts, both hands) and the
// weaponStrike arm of combat/effect_dispatch.ts (every landed strike except
// Early Grave itself, so one window can never re-arm the next).
//
// Rng: exactly one draw per landed hit by a committed Arms warrior who knows
// the passive; zero for everyone else, so no other spec's stream moves.

import type { PlayerMeta } from '../sim';
import type { SimContext } from '../sim_context';
import type { Entity } from '../types';

/**
 * Chance per landed hit, auto-attack or weapon strike (raised from 0.10, autos
 * only, by the Battlecraft parity pass).
 */
export const SUDDEN_DEATH_CHANCE = 0.15;
/** How long the free Early Grave window stays open, in seconds. */
export const SUDDEN_DEATH_DURATION = 10;

/** Whether a landed weapon strike of `abilityId` rolls Sudden Death. */
export function weaponStrikeRollsSuddenDeath(abilityId: string): boolean {
  return abilityId !== 'execute';
}

export function maybeProcSuddenDeath(
  ctx: SimContext,
  p: Entity,
  meta: PlayerMeta,
  connected: boolean,
): void {
  if (!connected || meta.cls !== 'warrior') return;
  if (ctx.playerMods(meta).spec !== 'arms') return;
  if (!meta.known.some((known) => known.def.id === 'sudden_death' && known.def.passive)) return;
  if (!ctx.rng.chance(SUDDEN_DEATH_CHANCE)) return;
  ctx.applyAura(p, {
    id: 'sudden_death',
    name: 'Sudden Death',
    kind: 'sudden_death',
    remaining: SUDDEN_DEATH_DURATION,
    duration: SUDDEN_DEATH_DURATION,
    value: 0,
    sourceId: p.id,
    school: 'physical',
  });
}
