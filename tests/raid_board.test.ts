// The raid board's scoring leaf (src/sim/raid_board.ts): which recorded
// clears count, how much a heroic kill weighs, and the shared ?board= words.
import { describe, expect, it } from 'vitest';
import { FINAL_BOSS_DUNGEONS } from '../src/sim/deeds';
import {
  heroicClearKey,
  RAID_BOARD_QUERY,
  RAID_BOARD_ROOM_IDS,
  RAID_HEROIC_WEIGHT,
  raidBoardKindForQuery,
  raidClearsFromRecord,
  raidScore,
} from '../src/sim/raid_board';
import { DAILY_LOCKOUT_RAID_ROOMS, WEEKLY_LOCKOUT_RAID_ROOMS } from '../src/sim/raid_rooms';

describe('raid board scoring rule', () => {
  it('every scored raid room has a boss that writes its clear record', () => {
    // A room only gains a dungeonClears count when its boss is in
    // FINAL_BOSS_DUNGEONS; a lockout room missing there would silently score 0.
    const credited = new Set(Object.values(FINAL_BOSS_DUNGEONS));
    expect(RAID_BOARD_ROOM_IDS.length).toBeGreaterThan(0);
    for (const room of RAID_BOARD_ROOM_IDS) expect(credited.has(room), room).toBe(true);
  });

  it('weighs a heroic kill as three normal kills', () => {
    expect(RAID_HEROIC_WEIGHT).toBe(3);
    expect(raidScore(0, 0)).toBe(0);
    expect(raidScore(5, 0)).toBe(5);
    expect(raidScore(0, 2)).toBe(6);
    expect(raidScore(4, 1)).toBe(7);
  });

  it('counts every daily and weekly lockout raid room, each one separately', () => {
    expect(RAID_BOARD_ROOM_IDS).toEqual([
      'ignivar_inner_crucible',
      'ignivar_raid_arena',
      'nythraxis_boss_arena',
    ]);
    for (const room of [...DAILY_LOCKOUT_RAID_ROOMS, ...WEEKLY_LOCKOUT_RAID_ROOMS]) {
      expect(RAID_BOARD_ROOM_IDS).toContain(room);
    }
  });

  it('keys a heroic kill the way the deeds recorder writes it', () => {
    expect(heroicClearKey('ignivar_raid_arena')).toBe('ignivar_raid_arena:heroic');
  });

  it('sums raid rooms only, normal and heroic apart, ignoring junk counts', () => {
    const totals = raidClearsFromRecord({
      nythraxis_boss_arena: 4,
      'nythraxis_boss_arena:heroic': 1,
      ignivar_raid_arena: 2,
      'ignivar_inner_crucible:heroic': 3,
      // A five-player dungeon's final boss: not a raid, never counted.
      dungeon_some_final_room: 50,
      ignivar_inner_crucible: -2,
      'ignivar_raid_arena:heroic': 'x',
    });
    expect(totals).toEqual({ normalClears: 6, heroicClears: 4 });
    expect(raidScore(totals.normalClears, totals.heroicClears)).toBe(18);
    expect(raidClearsFromRecord({})).toEqual({ normalClears: 0, heroicClears: 0 });
  });

  it('maps the shared ?board= words both ways and nothing else', () => {
    expect(RAID_BOARD_QUERY).toEqual({ players: 'raids', guilds: 'raidGuilds' });
    expect(raidBoardKindForQuery('raids')).toBe('players');
    expect(raidBoardKindForQuery('raidGuilds')).toBe('guilds');
    for (const other of ['guilds', 'deeds', 'devs', '', undefined, null, 'RAIDS']) {
      expect(raidBoardKindForQuery(other)).toBeNull();
    }
  });
});
