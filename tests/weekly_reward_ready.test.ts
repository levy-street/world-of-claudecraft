// The character list's "a Weekly Vault reward is waiting" bit. Every case is judged twice: from
// the raw save, and by logging that same save into a real Sim at the same clock and trying to
// open and claim at the keeper, so the list can never promise what the vault does not hold.
import { describe, expect, it } from 'vitest';
import { BUILTIN_WORLD, NPCS } from '../src/sim/data';
import { Sim } from '../src/sim/sim';
import type { PlayerClass } from '../src/sim/types';
import { WEEKLY_LOOT_PROFILES } from '../src/sim/weekly_loot_spec';
import { weeklyRewardAvailability } from '../src/sim/weekly_reward_availability';
import { weeklyVaultReady } from '../src/sim/weekly_reward_ready';
import { WEEKLY_BOSS_TABLES, weeklyBossLootPool } from '../src/sim/weekly_reward_tables';
import {
  emptyWeeklyRewards,
  setWeeklyLootSpec,
  WEEKLY_KEEPER_ENTITY_ID,
  WEEKLY_KEEPER_ID,
  type WeeklyRewardState,
  weeklyLootPool,
  weeklyRewardInfoFor,
} from '../src/sim/weekly_rewards';

const WEEK = 604_800_000;
const RESET = 1_800_000_000_000;

type State = NonNullable<ReturnType<Sim['serializeCharacter']>>;

function host(now: number) {
  return new Sim({
    seed: 42,
    noPlayer: true,
    playerClass: 'mage',
    lockoutNowMs: () => now,
    weeklyRaidResetMs: (at) => at + WEEK,
    world: {
      ...BUILTIN_WORLD,
      camps: [],
      npcs: { [WEEKLY_KEEPER_ID]: NPCS[WEEKLY_KEEPER_ID] },
      groundObjects: [],
    },
  });
}

function save(
  weekly: Partial<WeeklyRewardState> & Record<string, unknown>,
  { cls = 'mage' as PlayerClass, level = 20, clears = {} as Record<string, number> } = {},
): State {
  const sim = host(RESET - 1);
  const pid = sim.addPlayer(cls, 'Collector');
  const state = JSON.parse(JSON.stringify(sim.serializeCharacter(pid)!)) as State;
  state.level = level;
  state.weeklyRewards = { ...emptyWeeklyRewards(RESET), ...weekly } as WeeklyRewardState;
  if (Object.keys(clears).length)
    state.deedStats = { ...state.deedStats, dungeonClears: clears } as State['deedStats'];
  return state;
}

/** Log in, open everything the keeper offers, claim one item. */
function collect(state: State, now: number, cls: PlayerClass = 'mage', clearFocus = false) {
  const sim = host(now);
  const pid = sim.addPlayer(cls, 'Collector', { state: JSON.parse(JSON.stringify(state)) });
  sim.entities.get(pid)!.pos = { ...sim.entities.get(WEEKLY_KEEPER_ENTITY_ID)!.pos };
  if (clearFocus) setWeeklyLootSpec(sim.ctx, null, pid);
  const batch = weeklyRewardInfoFor(sim.ctx, pid)!.state.vaults[0];
  const before = sim.players.get(pid)!.weeklyRewards!.claimSequence;
  if (batch) {
    const live = sim.players.get(pid)!.weeklyRewards!.vaults[0];
    live.choices.forEach((choice, i) => {
      const tables = weeklyRewardAvailability(
        { ...live, bossUnlocks: batch.bossUnlocks },
        choice,
        cls,
        sim.entities.get(pid)!.level,
      ).tables;
      sim.openWeeklyReward(`${live.resetAtMs}:${i}`, tables[0]?.id, pid);
    });
    const index = live.choices.findIndex((choice) => choice.itemId);
    sim.claimWeeklyReward(`${live.resetAtMs}:${index}`, pid);
  }
  const claimed = sim.players.get(pid)!.weeklyRewards!.claimSequence > before;
  return { claimed, after: sim.serializeCharacter(pid)! };
}

function expectReady(state: State, now: number, expected: boolean, cls: PlayerClass = 'mage') {
  expect(weeklyVaultReady(state, cls, state.level, now)).toBe(expected);
  expect(collect(state, now, cls).claimed).toBe(expected);
}

describe('weeklyVaultReady', () => {
  it('is false for a save without a ledger, an empty ledger, or malformed data', () => {
    for (const saved of [null, undefined, {}, { weeklyRewards: 7 }, { weeklyRewards: [] }])
      expect(weeklyVaultReady(saved as never, 'mage', 20, RESET)).toBe(false);
    expectReady(save({}), RESET - 1, false);
    expectReady(save({}), RESET + 5 * WEEK, false);
  });

  it('reads damaged saves as not ready instead of throwing', () => {
    const week = { resetAtMs: RESET - WEEK, choices: [{ pool: 'world' }] };
    const damaged = [null, 5, { resetAtMs: 1 }, { resetAtMs: 1, choices: [null, 7] }];
    for (const deedStats of [null, 7, { dungeonClears: null }, { dungeonClears: 'x' }])
      expect(
        weeklyVaultReady(
          {
            weeklyRewards: { resetAtMs: RESET, dungeons: [1], vaults: damaged },
            deedStats,
          } as never,
          'mage',
          20,
          RESET,
        ),
      ).toBe(false);
    const good = { weeklyRewards: { resetAtMs: RESET, lootSpec: 'fire', vaults: [week] } };
    expect(weeklyVaultReady(good as never, 'mage', 20, RESET - 1)).toBe(true);
    expect(weeklyVaultReady(good as never, 'retired' as PlayerClass, 20, RESET - 1)).toBe(false);
  });

  it('ignores progress in the running week and counts it once that week ends offline', () => {
    const state = save({ world: 8, pvp: 5 });
    expectReady(state, RESET - 1, false);
    expectReady(state, RESET, true);
    expectReady(state, RESET + 3 * WEEK, true);
  });

  it('does not count a finished week that missed every milestone', () => {
    expectReady(save({ world: 1 }), RESET, false);
  });

  it('counts a dungeon week only through the bosses killed in it', () => {
    const cleared = { dungeons: [1], bossUnlocks: { morthen: 1 as const } };
    expectReady(save({ ...cleared, weeklyBossUnlocks: { morthen: 1 } }), RESET, true);
    expectReady(save({ ...cleared, weeklyBossUnlocks: {} }), RESET, false);
  });

  it('imports proven clears for a save older than boss unlocks', () => {
    const old = { dungeons: [1] };
    expectReady(save(old, { clears: { hollow_crypt: 1 } }), RESET, true);
    expectReady(save(old), RESET, false);
  });

  it('counts the pending rolls of the oldest save shape', () => {
    const state = save({});
    state.weeklyRewards = { resetAtMs: RESET, pending: [0, 0, 0, 0, 1, 0] } as never;
    expectReady(state, RESET - 1, true);
  });

  it('counts a banked week while the current week is still running, until it is claimed', () => {
    const state = save({ vaults: [{ resetAtMs: RESET - WEEK, choices: [{ pool: 'world' }] }] });
    expectReady(state, RESET - 1, true);
    const { after } = collect(state, RESET - 1);
    expect(weeklyVaultReady(after, 'mage', 20, RESET - 1)).toBe(false);
  });

  it('stays on through a backlog until the last week is claimed', () => {
    const state = save({
      vaults: [
        { resetAtMs: RESET - 2 * WEEK, choices: [{ pool: 'world' }] },
        { resetAtMs: RESET - WEEK, choices: [{ pool: 'pvp' }] },
      ],
    });
    const first = collect(state, RESET - 1).after;
    expect(first.weeklyRewards!.vaults).toHaveLength(1);
    expectReady(first, RESET - 1, true);
    const second = collect(first, RESET - 1).after;
    expect(weeklyVaultReady(second, 'mage', 20, RESET - 1)).toBe(false);
  });

  it('judges only the oldest week, which blocks the ones behind it', () => {
    const later = {
      resetAtMs: RESET - WEEK,
      choices: [{ pool: 'world' as const, itemId: weeklyLootPool('world', 'mage')[0] }],
    };
    const blocked = { resetAtMs: RESET - 2 * WEEK, choices: [{ pool: 'world' as const }] };
    expectReady(save({ vaults: [later] }, { level: 5 }), RESET - 1, true);
    expectReady(save({ vaults: [blocked, later] }, { level: 5 }), RESET - 1, false);
  });

  it('counts opened rewards and openings interrupted before or after the save', () => {
    const itemId = weeklyLootPool('world', 'mage')[0];
    for (const choice of [
      { pool: 'world' as const, itemId, opened: true as const },
      { pool: 'world' as const, itemId },
    ])
      expectReady(
        save({ vaults: [{ resetAtMs: RESET - WEEK, choices: [choice] }] }),
        RESET - 1,
        true,
      );
  });

  it('is false when the oldest week has nothing the character can roll yet', () => {
    const vaults = [{ resetAtMs: RESET - WEEK, choices: [{ pool: 'world' as const }] }];
    expectReady(save({ vaults }, { level: 5 }), RESET - 1, false);
    expectReady(save({ vaults }, { level: 20 }), RESET - 1, true);
  });

  it('still counts a slot emptied only by the loot focus', () => {
    // Any boss table with loot for the class but none for one of its focuses will do.
    const found = (['mage', 'paladin', 'druid', 'shaman'] as PlayerClass[])
      .flatMap((cls) => Object.keys(WEEKLY_LOOT_PROFILES[cls]).map((focus) => ({ cls, focus })))
      .flatMap((entry) => WEEKLY_BOSS_TABLES.map(({ bossId }) => ({ ...entry, bossId })))
      .find(
        ({ cls, focus, bossId }) =>
          weeklyBossLootPool(bossId, 'dungeon', cls).length > 0 &&
          weeklyBossLootPool(bossId, 'dungeon', cls, focus).length === 0,
      )!;
    expect(found).toBeDefined();
    const state = save(
      {
        lootSpec: found.focus,
        vaults: [
          {
            resetAtMs: RESET - WEEK,
            bossUnlocks: { [found.bossId]: 1 },
            choices: [{ pool: 'dungeon' }],
          },
        ],
      },
      { cls: found.cls },
    );
    expect(weeklyVaultReady(state, found.cls, 20, RESET - 1)).toBe(true);
    // The live half: once the player clears the focus at the keeper, it opens and claims.
    expect(collect(state, RESET - 1, found.cls, true).claimed).toBe(true);
  });

  it('never mutates the save it reads', () => {
    const state = save({ world: 8, dungeons: [1] });
    const before = JSON.stringify(state);
    weeklyVaultReady(state, 'mage', 20, RESET);
    expect(JSON.stringify(state)).toBe(before);
  });
});
