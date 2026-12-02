// Locked-out helpers (src/sim/loot/locked_helper_loot.ts): who counts as a
// helper, how far a lockout boss's loot shrinks for the eligible headcount, the
// corpse gate, and the helperBossKills producer behind the dgn_helper_* titles.

import { describe, expect, it } from 'vitest';
import { DEEDS } from '../src/sim/content/deeds';
import {
  claimLockoutId,
  helperLootRatio,
  helperLootScaleFor,
  holdsClaimLockout,
  isCorpseLootBarred,
  isHelperOnlyKill,
  isHelperScaledBoss,
  scaleHelperLoot,
  splitLootHelpers,
} from '../src/sim/loot/locked_helper_loot';
import { Rng } from '../src/sim/rng';
import type { LootSlot } from '../src/sim/types';
import { deedCrestId } from '../src/ui/deeds_view';

const NOW = 1_000_000;
const LATER = NOW + 60_000;
const NYTHRAXIS = { dungeonId: 'nythraxis_boss_arena', difficulty: 'normal' } as const;
const HEROIC_CRYPT = { dungeonId: 'hollow_crypt', difficulty: 'heroic' } as const;
const NORMAL_CRYPT = { dungeonId: 'hollow_crypt', difficulty: 'normal' } as const;
const NYTHRAXIS_BOSS = 'nythraxis_scourge_of_thornpeak';

function slots(n: number): LootSlot[] {
  return Array.from({ length: n }, (_, i) => ({ itemId: `item_${i}`, count: 1 }));
}

describe('lockout claims and helpers', () => {
  it('names the lockout a kill in each claim stamps', () => {
    expect(claimLockoutId(HEROIC_CRYPT)).toBe('hollow_crypt:heroic');
    expect(claimLockoutId(NYTHRAXIS)).toBe('nythraxis_boss_arena');
    expect(claimLockoutId({ dungeonId: 'nythraxis_boss_arena', difficulty: 'heroic' })).toBe(
      'nythraxis_boss_arena:heroic',
    );
    expect(claimLockoutId({ dungeonId: 'ignivar_raid_arena', difficulty: 'normal' })).toBe(
      'ignivar_raid_arena',
    );
    // A normal five-player run stamps no lockout, so nobody there is ever a helper.
    expect(claimLockoutId(NORMAL_CRYPT)).toBeNull();
  });

  it('reads only a live lockout of the claim difficulty', () => {
    const lockouts = new Map([['hollow_crypt:heroic', LATER]]);
    expect(holdsClaimLockout(lockouts, HEROIC_CRYPT, NOW)).toBe(true);
    expect(holdsClaimLockout(lockouts, NORMAL_CRYPT, NOW)).toBe(false);
    expect(holdsClaimLockout(lockouts, HEROIC_CRYPT, LATER)).toBe(false);
    expect(holdsClaimLockout(lockouts, null, NOW)).toBe(false);
  });

  it('splits a kill roster into eligible players and helpers, order kept', () => {
    const fresh = { name: 'fresh', raidLockouts: new Map<string, number>() };
    const locked = { name: 'locked', raidLockouts: new Map([['nythraxis_boss_arena', LATER]]) };
    const expired = { name: 'expired', raidLockouts: new Map([['nythraxis_boss_arena', NOW]]) };
    const split = splitLootHelpers([locked, fresh, expired], NYTHRAXIS, NOW);
    expect(split.eligible.map((p) => p.name)).toEqual(['fresh', 'expired']);
    expect(split.helpers.map((p) => p.name)).toEqual(['locked']);
    expect(splitLootHelpers([locked], null, NOW).helpers).toEqual([]);
  });
});

describe('loot scaling for the headcount', () => {
  it('scales a lockout boss: items by eligible players, gold by everyone present', () => {
    expect(helperLootRatio(6, 10)).toBeCloseTo(0.6);
    expect(helperLootRatio(12, 10)).toBe(1);
    expect(isHelperScaledBoss(NYTHRAXIS_BOSS)).toBe(true);
    // Full strength pays in full: no scale, so no extra rng draw.
    expect(helperLootScaleFor(NYTHRAXIS, NYTHRAXIS_BOSS, 10, 0)).toBeNull();
    // Six fresh players and four helpers: the items six fresh players would
    // earn, and the gold of a full ten (the helpers share it).
    expect(helperLootScaleFor(NYTHRAXIS, NYTHRAXIS_BOSS, 6, 4)).toEqual({
      itemRatio: 0.6,
      copperRatio: 1,
      minimumOne: false,
    });
    expect(helperLootScaleFor(NYTHRAXIS, NYTHRAXIS_BOSS, 6, 0)).toEqual({
      itemRatio: 0.6,
      copperRatio: 0.6,
      minimumOne: true,
    });
    // Heroic five-mans measure against five.
    expect(helperLootScaleFor(HEROIC_CRYPT, NYTHRAXIS_BOSS, 4, 1)?.itemRatio).toBeCloseTo(0.8);
    // No lockout claim pays in full; neither does trash with an eligible player.
    expect(helperLootScaleFor(NORMAL_CRYPT, NYTHRAXIS_BOSS, 1, 0)).toBeNull();
    expect(helperLootScaleFor(NYTHRAXIS, 'buddy_horse', 1, 3)).toBeNull();
    // Helpers alone: nobody is being helped, so neither items nor gold drop,
    // boss or trash. A fully locked group gains nothing by re-forming.
    expect(isHelperOnlyKill(0, 3)).toBe(true);
    expect(isHelperOnlyKill(1, 3)).toBe(false);
    expect(isHelperOnlyKill(0, 0)).toBe(false);
    const nothing = { itemRatio: 0, copperRatio: 0, minimumOne: false };
    expect(helperLootScaleFor(NYTHRAXIS, 'buddy_horse', 0, 3)).toEqual(nothing);
    expect(helperLootScaleFor(NYTHRAXIS, NYTHRAXIS_BOSS, 0, 5)).toEqual(nothing);
    // One eligible player among nine helpers: a tenth of the items, all the gold.
    expect(helperLootScaleFor(NYTHRAXIS, NYTHRAXIS_BOSS, 1, 9)).toEqual({
      itemRatio: 0.1,
      copperRatio: 1,
      minimumOne: false,
    });
  });

  it('keeps floor(n * ratio) shared slots plus the fractional one by chance, and every personal slot', () => {
    const quest: LootSlot = { itemId: 'quest_item', count: 1, personalFor: [7] };
    const items = [...slots(5), quest];
    const scale = { itemRatio: 0.5, copperRatio: 0.8, minimumOne: false };
    let total = 0;
    const runs = 2000;
    for (let seed = 1; seed <= runs; seed++) {
      const out = scaleHelperLoot(new Rng(seed), items, 1000, scale);
      const shared = out.items.filter((s) => !s.personalFor);
      expect([2, 3]).toContain(shared.length);
      expect(out.items).toContain(quest);
      expect(out.copper).toBe(800);
      total += shared.length;
    }
    // 5 * 0.5 = 2.5 expected shared slots per kill.
    expect(total / runs).toBeGreaterThan(2.4);
    expect(total / runs).toBeLessThan(2.6);
  });

  it('strips every shared item and the gold from a helper-only kill without drawing rng', () => {
    let draws = 0;
    const rng = new Rng(9);
    rng.setObserver(() => draws++);
    const quest: LootSlot = { itemId: 'quest_item', count: 1, personalFor: [7] };
    const out = scaleHelperLoot(rng, [...slots(4), quest], 300, {
      itemRatio: 0,
      copperRatio: 0,
      minimumOne: false,
    });
    expect(out.items).toEqual([quest]);
    expect(out.copper).toBe(0);
    expect(draws).toBe(0);
  });

  it('keeps one item when no helper is present, and none of the floor when helpers are', () => {
    const tiny = { itemRatio: 0.1, copperRatio: 1, minimumOne: true };
    for (let seed = 1; seed <= 200; seed++) {
      expect(scaleHelperLoot(new Rng(seed), slots(3), 0, tiny).items.length).toBeGreaterThanOrEqual(
        1,
      );
    }
    const carried = { itemRatio: 0.1, copperRatio: 1, minimumOne: false };
    const empties = Array.from({ length: 200 }, (_, i) =>
      scaleHelperLoot(new Rng(i + 1), slots(3), 0, carried),
    ).filter((out) => out.items.length === 0).length;
    expect(empties).toBeGreaterThan(0);
  });
});

describe('the corpse gate', () => {
  const instances = [{ ...NYTHRAXIS, partyKey: 'raid:1', mobIds: [42] }];
  const locked = new Map([['nythraxis_boss_arena', LATER]]);

  it('bars a kill-time helper and a locked late joiner from items, never an eligible looter', () => {
    const corpse = { id: 42, lootHelperIds: [2], lootRecipientIds: [1] };
    expect(isCorpseLootBarred(corpse, 2, locked, instances, NOW)).toBe(true);
    // The kill stamped player 1's lockout too, but they are on the loot roster.
    expect(isCorpseLootBarred(corpse, 1, locked, instances, NOW)).toBe(false);
    // Joined after the kill while already locked: no leftovers.
    expect(isCorpseLootBarred(corpse, 3, locked, instances, NOW)).toBe(true);
    // An unlocked late joiner keeps the ordinary party rules.
    expect(isCorpseLootBarred(corpse, 3, new Map(), instances, NOW)).toBe(false);
    // A corpse outside any lockout claim is untouched.
    expect(isCorpseLootBarred({ id: 99 }, 3, locked, instances, NOW)).toBe(false);
  });
});

describe('the dgn_helper_* title chain', () => {
  it('reads the helperBossKills counter at 10, 25, 50, 100 and 250', () => {
    const chain = [
      ['dgn_helper_helper', 10, 'the Helper'],
      ['dgn_helper_assistant', 25, 'the Assistant'],
      ['dgn_helper_oathkeeper', 50, 'the Oathkeeper'],
      ['dgn_helper_lightbearer', 100, 'the Lightbearer'],
      ['dgn_helper_selfless', 250, 'the Selfless'],
    ] as const;
    for (const [id, count, title] of chain) {
      expect(DEEDS[id].trigger).toEqual({ kind: 'stat', stat: 'helperBossKills', count });
      expect(DEEDS[id].reward).toEqual({ kind: 'title', text: title });
      expect(DEEDS[id].category).toBe('dungeon');
    }
  });
});

describe('the dgn_helper_* crest', () => {
  it('wears the heroic Nythraxis kill crest until its own paintings land', () => {
    for (const id of [
      'dgn_helper_helper',
      'dgn_helper_assistant',
      'dgn_helper_oathkeeper',
      'dgn_helper_lightbearer',
      'dgn_helper_selfless',
    ]) {
      expect(deedCrestId(id, DEEDS[id].category), id).toBe('deed_dgn_nythraxis_heroic');
    }
  });
});
