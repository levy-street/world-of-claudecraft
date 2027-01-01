import { describe, expect, it } from 'vitest';
import {
  GUILD_BANK_LEVEL_SLOTS,
  GUILD_BANK_MAX_SLOTS,
  GUILD_BANK_OPEN_LEVEL,
  GUILD_LEVEL_MAX,
  guildBankNextLevelSlots,
  guildBankSlotsForLevel,
  guildLevelAccountsRequired,
  guildLevelForPages,
  guildVaultCapacityForLevel,
  guildVaultNextLevelCapacity,
} from '../src/sim/guild_level';
import { GUILD_ROSTER_MAX_PAGES } from '../src/sim/guild_roster';

describe('guild level', () => {
  it('is the roster pages bought plus one, clamped to the roster ladder', () => {
    expect(guildLevelForPages(0)).toBe(1);
    expect(guildLevelForPages(1)).toBe(2);
    expect(guildLevelForPages(7)).toBe(8);
    expect(guildLevelForPages(GUILD_ROSTER_MAX_PAGES)).toBe(GUILD_LEVEL_MAX);
    expect(guildLevelForPages(GUILD_ROSTER_MAX_PAGES + 10)).toBe(GUILD_LEVEL_MAX);
    expect(guildLevelForPages(-3)).toBe(1);
    expect(guildLevelForPages('nope')).toBe(1);
    expect(GUILD_LEVEL_MAX).toBe(46);
  });

  it('needs 10% of the current seats (rounded up) as different accounts', () => {
    // 100 seats at level 1, 20 more per roster page.
    expect(guildLevelAccountsRequired(0)).toBe(10);
    expect(guildLevelAccountsRequired(1)).toBe(12);
    expect(guildLevelAccountsRequired(2)).toBe(14);
    expect(guildLevelAccountsRequired(7)).toBe(24);
    // 100 + 45 * 20 = 1000 seats at the top.
    expect(guildLevelAccountsRequired(GUILD_ROSTER_MAX_PAGES)).toBe(100);
  });
});

describe('guild bank slots by level (Curve C)', () => {
  it('opens at level 2 with 70 slots and nothing below', () => {
    expect(GUILD_BANK_OPEN_LEVEL).toBe(2);
    expect(guildBankSlotsForLevel(1)).toBe(0);
    expect(guildBankSlotsForLevel(0)).toBe(0);
    expect(guildBankSlotsForLevel(2)).toBe(70);
  });

  it('grows 15 a level to 220 at level 12, then 10 a level to 300 at level 20', () => {
    expect(guildBankSlotsForLevel(3)).toBe(85);
    expect(guildBankSlotsForLevel(12)).toBe(220);
    expect(guildBankSlotsForLevel(13)).toBe(230);
    expect(guildBankSlotsForLevel(20)).toBe(300);
    expect(GUILD_BANK_MAX_SLOTS).toBe(300);
    for (let level = 3; level <= 20; level += 1) {
      const step = guildBankSlotsForLevel(level) - guildBankSlotsForLevel(level - 1);
      expect(step, `level ${level}`).toBe(level <= 12 ? 15 : 10);
    }
  });

  it('stays at 300 past level 20 and reports no further growth there', () => {
    expect(guildBankSlotsForLevel(21)).toBe(300);
    expect(guildBankSlotsForLevel(GUILD_LEVEL_MAX)).toBe(300);
    expect(guildBankSlotsForLevel(999)).toBe(300);
    expect(guildBankNextLevelSlots(20)).toBeNull();
    expect(guildBankNextLevelSlots(GUILD_LEVEL_MAX)).toBeNull();
    expect(guildBankNextLevelSlots(1)).toBe(70);
    expect(guildBankNextLevelSlots(2)).toBe(85);
    expect(guildBankNextLevelSlots(19)).toBe(300);
  });

  it('the level table is non-decreasing', () => {
    for (let i = 1; i < GUILD_BANK_LEVEL_SLOTS.length; i += 1) {
      expect(GUILD_BANK_LEVEL_SLOTS[i]).toBeGreaterThanOrEqual(GUILD_BANK_LEVEL_SLOTS[i - 1]);
    }
  });
});

describe('guild material vault size by level', () => {
  it('is closed at level 1, 100 of each material at level 2, +100 a level', () => {
    expect(guildVaultCapacityForLevel(1)).toBe(0);
    expect(guildVaultCapacityForLevel(2)).toBe(100);
    expect(guildVaultCapacityForLevel(3)).toBe(200);
    expect(guildVaultCapacityForLevel(10)).toBe(900);
    expect(guildVaultCapacityForLevel(11)).toBe(1000);
  });

  it('stops at 1000 from level 11 up, and a bad level reads as closed', () => {
    expect(guildVaultCapacityForLevel(12)).toBe(1000);
    expect(guildVaultCapacityForLevel(GUILD_LEVEL_MAX)).toBe(1000);
    expect(guildVaultCapacityForLevel(999)).toBe(1000);
    expect(guildVaultCapacityForLevel(0)).toBe(0);
    expect(guildVaultCapacityForLevel(2.5)).toBe(0);
    expect(guildVaultCapacityForLevel(Number.NaN)).toBe(0);
  });

  it('quotes the next level until the vault is full', () => {
    expect(guildVaultNextLevelCapacity(1)).toBe(100);
    expect(guildVaultNextLevelCapacity(2)).toBe(200);
    expect(guildVaultNextLevelCapacity(10)).toBe(1000);
    expect(guildVaultNextLevelCapacity(11)).toBeNull();
    expect(guildVaultNextLevelCapacity(12)).toBeNull();
    expect(guildVaultNextLevelCapacity(GUILD_LEVEL_MAX)).toBeNull();
  });
});
