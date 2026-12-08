import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { itemWeaponModelUrl, mobVisualKey, VISUALS } from '../src/render/characters/manifest';
import { MOBS } from '../src/sim/data';

// The named elites whose loot carries a weapon of their own hold that weapon's own model in
// a closed fist (the main-map mob pass, 2026-11-28): what a player loots is what the mob
// swung. Each body's rig carries a non-deforming handslot.r in the KayKit frame the held-prop
// grips are tuned for, so the shared grip path seats the item model exactly as it does in a
// player's hand. A mob that drops no weapon (Brakka the Wallbreaker: copper and an Ogre Toe
// Ring) fights with his fists and is deliberately absent here.
const SIGNATURE: [mob: string, visual: string, item: string][] = [
  ['brutok_skullsmasher', 'mob_woc_brutok', 'brutoks_maul'],
  ['captain_verlan', 'mob_woc_captain_verlan', 'verlans_oathblade'],
  ['wraithbinder_maldrec', 'mob_woc_maldrec', 'maldrecs_soulbinder'],
  // Tidal Sweep is "a wide gaff-swing" (zone2.ts), so the gaff over his other two drops.
  ['sloomtooth_the_drowned', 'mob_woc_sloomtooth', 'tidereaver_gaff'],
  ['ironvein_foreman', 'mob_woc_ironvein_foreman', 'ironvein_pickblade'],
  ['mirejaw_the_ravenous', 'mob_woc_mirejaw', 'mirejaw_biteblade'],
];

function glbNodeNames(url: string): string[] {
  const buf = readFileSync(new URL(`../public/${url}`, import.meta.url));
  const json = JSON.parse(buf.toString('utf8', 20, 20 + buf.readUInt32LE(12))) as {
    nodes?: { name?: string }[];
  };
  return (json.nodes ?? []).map((n) => n.name ?? '');
}

describe('named elites hold the weapon they drop', () => {
  it.each(SIGNATURE)('%s holds its own drop', (mob, visual, item) => {
    expect(
      MOBS[mob]?.loot?.some((l) => l.itemId === item),
      `${mob} drops ${item}`,
    ).toBe(true);
    expect(mobVisualKey(mob)).toBe(visual);
    const def = VISUALS[visual]!;
    expect(def.attach).toHaveLength(1);
    const [held] = def.attach!;
    expect(held.bone).toBe('handslot.r');
    expect(held.url).toBe(itemWeaponModelUrl(item));
    expect(def.weaponSlots ?? []).toEqual([]);
    expect(glbNodeNames(def.url)).toContain('handslot.r');
  });
});
