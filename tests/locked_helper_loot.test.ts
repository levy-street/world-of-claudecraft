// Locked-out helpers (src/sim/loot/locked_helper_loot.ts): who counts as a
// helper, how far a lockout boss's loot shrinks for the helper share, which
// kill pays helpers, the corpse gate, and the helperBossKills producer behind
// the dgn_helper_* titles.

import { describe, expect, it } from 'vitest';
import { DEEDS } from '../src/sim/content/deeds';
import {
  claimLockoutId,
  helperLootScaleFor,
  holdsClaimLockout,
  isCorpseLootBarred,
  isHelperOnlyKill,
  isHelperPaidKill,
  isHelperScaledBoss,
  isLockoutStampingKill,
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
const CRYPT_FINAL_BOSS = 'morthen';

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

  it('keeps a player this claim locked eligible for the rest of the run', () => {
    // The final-boss kill stamped both lockouts; only `cleared` earned theirs
    // in this claim. Trash after the final boss still pays them.
    const cleared = { name: 'cleared', raidLockouts: new Map([['hollow_crypt:heroic', LATER]]) };
    const visitor = { name: 'visitor', raidLockouts: new Map([['hollow_crypt:heroic', LATER]]) };
    const split = splitLootHelpers(
      [cleared, visitor],
      HEROIC_CRYPT,
      NOW,
      (p) => p.name === 'cleared',
    );
    expect(split.eligible.map((p) => p.name)).toEqual(['cleared']);
    expect(split.helpers.map((p) => p.name)).toEqual(['visitor']);
  });
});

describe('which kill pays helpers', () => {
  it('pays only on the lockout-stamping final boss, with an eligible player in it', () => {
    expect(isLockoutStampingKill(HEROIC_CRYPT, CRYPT_FINAL_BOSS)).toBe(true);
    expect(isLockoutStampingKill(NYTHRAXIS, NYTHRAXIS_BOSS)).toBe(true);
    // A heroic five-man's earlier boss stamps nothing: one fresh player could
    // reset before the final boss and repeat it, so it pays helpers nothing.
    expect(isLockoutStampingKill(HEROIC_CRYPT, NYTHRAXIS_BOSS)).toBe(false);
    // A normal five-man stamps no lockout at all.
    expect(isLockoutStampingKill(NORMAL_CRYPT, CRYPT_FINAL_BOSS)).toBe(false);
    expect(isLockoutStampingKill(null, CRYPT_FINAL_BOSS)).toBe(false);
    expect(isHelperPaidKill(HEROIC_CRYPT, CRYPT_FINAL_BOSS, 1, 4)).toBe(true);
    expect(isHelperPaidKill(HEROIC_CRYPT, CRYPT_FINAL_BOSS, 0, 5)).toBe(false);
    expect(isHelperPaidKill(HEROIC_CRYPT, CRYPT_FINAL_BOSS, 5, 0)).toBe(false);
    expect(isHelperPaidKill(HEROIC_CRYPT, 'buddy_horse', 1, 4)).toBe(false);
  });
});

describe('loot scaling for helpers', () => {
  it('thins a lockout boss only by the helper share, never by group size', () => {
    expect(isHelperScaledBoss(NYTHRAXIS_BOSS)).toBe(true);
    // No helper pays in full at any size: no scale, so no extra rng draw.
    expect(helperLootScaleFor(NYTHRAXIS, NYTHRAXIS_BOSS, 10, 0)).toBeNull();
    expect(helperLootScaleFor(NYTHRAXIS, NYTHRAXIS_BOSS, 2, 0)).toBeNull();
    expect(helperLootScaleFor(HEROIC_CRYPT, NYTHRAXIS_BOSS, 1, 0)).toBeNull();
    // Six fresh players and four helpers: four locked players take 40% of the
    // items off; the gold is not thinned.
    expect(helperLootScaleFor(NYTHRAXIS, NYTHRAXIS_BOSS, 6, 4)).toEqual({
      eligible: 6,
      present: 10,
    });
    expect(helperLootScaleFor(HEROIC_CRYPT, NYTHRAXIS_BOSS, 2, 2)).toEqual({
      eligible: 2,
      present: 4,
    });
    // No lockout claim pays in full; neither does trash with an eligible player.
    expect(helperLootScaleFor(NORMAL_CRYPT, NYTHRAXIS_BOSS, 1, 2)).toBeNull();
    expect(helperLootScaleFor(NYTHRAXIS, 'buddy_horse', 1, 3)).toBeNull();
    // Helpers alone: nobody is being helped, so neither items nor gold drop,
    // boss or trash. A fully locked group gains nothing by re-forming.
    expect(isHelperOnlyKill(0, 3)).toBe(true);
    expect(isHelperOnlyKill(1, 3)).toBe(false);
    expect(isHelperOnlyKill(0, 0)).toBe(false);
    expect(helperLootScaleFor(NYTHRAXIS, 'buddy_horse', 0, 3)).toEqual({ eligible: 0, present: 3 });
    expect(helperLootScaleFor(NYTHRAXIS, NYTHRAXIS_BOSS, 0, 5)).toEqual({
      eligible: 0,
      present: 5,
    });
  });

  it('keeps floor(n * eligible / present) shared slots plus the remainder by chance, and every personal slot', () => {
    const quest: LootSlot = { itemId: 'quest_item', count: 1, personalFor: [7] };
    const items = [...slots(5), quest];
    const scale = { eligible: 1, present: 2 };
    let total = 0;
    const runs = 2000;
    for (let seed = 1; seed <= runs; seed++) {
      const out = scaleHelperLoot(new Rng(seed), items, 1000, scale);
      const shared = out.items.filter((s) => !s.personalFor);
      expect([2, 3]).toContain(shared.length);
      expect(out.items).toContain(quest);
      expect(out.copper).toBe(1000);
      total += shared.length;
    }
    // 5 * 1 / 2 = 2.5 expected shared slots per kill.
    expect(total / runs).toBeGreaterThan(2.4);
    expect(total / runs).toBeLessThan(2.6);
  });

  it('draws no chance roll when the share divides evenly (integer math)', () => {
    // 10 slots at 7 of 10 eligible keep exactly 7: only the 3 removal picks
    // draw, never a near-zero chance roll from a float like 7.000000000000001.
    let draws = 0;
    const rng = new Rng(4);
    rng.setObserver(() => draws++);
    const out = scaleHelperLoot(rng, slots(10), 0, { eligible: 7, present: 10 });
    expect(out.items).toHaveLength(7);
    expect(draws).toBe(3);
  });

  it('strips every shared item and the gold from a helper-only kill without drawing rng', () => {
    let draws = 0;
    const rng = new Rng(9);
    rng.setObserver(() => draws++);
    const quest: LootSlot = { itemId: 'quest_item', count: 1, personalFor: [7] };
    const out = scaleHelperLoot(rng, [...slots(4), quest], 300, { eligible: 0, present: 3 });
    expect(out.items).toEqual([quest]);
    expect(out.copper).toBe(0);
    expect(draws).toBe(0);
  });

  it('has no one-item floor: a heavily carried kill can drop no shared item', () => {
    const carried = { eligible: 1, present: 10 };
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

  it('keeps an eligible looter who relogged (new entity id) through their durable key', () => {
    // Player 1 looted the kill, relogged as entity 5, and now holds the lockout
    // that very kill stamped. Their durable key is on the claim's return roster.
    const relogged = [{ ...instances[0], raidReturnKeys: new Set(['character:77']) }];
    const corpse = { id: 42, lootHelperIds: [2], lootRecipientIds: [1] };
    expect(isCorpseLootBarred(corpse, 5, locked, relogged, NOW, 'character:77')).toBe(false);
    // A different character holding the lockout is still a late joiner.
    expect(isCorpseLootBarred(corpse, 6, locked, relogged, NOW, 'character:78')).toBe(true);
    // A kill-time helper stays barred whatever their key.
    expect(isCorpseLootBarred(corpse, 2, locked, relogged, NOW, 'character:77')).toBe(true);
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
      // A normal five-man stamps no lockout, so the text must say heroic.
      expect(DEEDS[id].desc).toBe(
        `Help a group defeat the final boss of a heroic dungeon or a raid ${count} times while already holding that run's loot lockout.`,
      );
      // Deed names carry no leading article; the titles do.
      expect(DEEDS[id].name.startsWith('The ')).toBe(false);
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
