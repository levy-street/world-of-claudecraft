// The nine raiders every raid clip is played by.

import type { RaiderSpec, Spot } from '../types';

/** Melee at the boss's back, casters in an arc on his flanks. */
export function raid(bossAt: Spot, overrides: Record<string, Spot> = {}): RaiderSpec[] {
  const [x, z] = bossAt;
  const at = (name: string, dx: number, dz: number): Spot => overrides[name] ?? [x + dx, z + dz];
  return [
    { name: 'axe', cls: 'warrior', at: at('axe', -2.5, 5) },
    { name: 'blade', cls: 'rogue', at: at('blade', 0.5, 5.6) },
    { name: 'hammer', cls: 'paladin', at: at('hammer', 3.2, 4.6) },
    { name: 'bow', cls: 'hunter', at: at('bow', 15, 0), spell: 'arcane_shot' },
    { name: 'frost', cls: 'mage', at: at('frost', -14, -3), spell: 'frostbolt' },
    { name: 'shadow', cls: 'warlock', at: at('shadow', 13, -7), spell: 'shadow_bolt' },
    { name: 'light', cls: 'priest', at: at('light', -11, -10), spell: 'smite' },
    { name: 'wild', cls: 'druid', at: at('wild', -16, 4), spell: 'wrath' },
    { name: 'storm', cls: 'shaman', at: at('storm', 6.5, -9.5), spell: 'lightning_bolt' },
  ];
}
