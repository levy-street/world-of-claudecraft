// Swing vulnerability (aura kind 'swing_vuln'): a boss's stacking tank-swap
// debuff that makes ITS OWN auto-attacks land harder on the one carrying it,
// and nothing else. The aura's `sourceId` is the boss that laid it and its
// `value` the summed increase (a stack's step times the stacks). Ability
// hits (a named physical blow such as Hammer's Weight), other attackers,
// spells and the raid's mechanics are untouched, so a tank with a partial
// debuff still takes the next tank-buster at its plain size: the stacks only
// make staying under the boss costly. The Smith's Heart's guardians lay it
// (council_wrath.ts, breath_blow.ts, quench_temper.ts).
//
// Pure over the auras; no rng, no clock. `src/sim`-pure.

import type { Aura } from '../types';

/** Is a hit an auto-attack swing? A mob's melee swing is the one physical
 *  hit that carries no ability label (swing cleaves and every boss ability
 *  name themselves). */
export function isAutoAttackHit(ability: string | null, school: string): boolean {
  return ability === null && school === 'physical';
}

/** The summed increase `auras` grant to `sourceId`'s auto-attacks (0: none). */
export function swingVulnAmp(auras: readonly Aura[], sourceId: number): number {
  let amp = 0;
  for (const a of auras) if (a.kind === 'swing_vuln' && a.sourceId === sourceId) amp += a.value;
  return amp;
}
