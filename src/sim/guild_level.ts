// Guild level: the guild's roster size read as a level, and the two rules that
// hang off it.
//
// A guild's LEVEL is one plus the roster pages it has bought
// (src/sim/guild_roster.ts): a new guild is level 1 with the base roster, and
// every page the Guild Master buys adds a level. Nothing else raises it.
//
// 1. The account rule. Buying the next page needs a share of the guild's
//    CURRENT seats filled by different player accounts
//    (GUILD_LEVEL_ACCOUNT_SHARE_PERCENT, so a 100-seat guild needs 10 accounts
//    to reach level 2). Several characters on one account count once. The
//    server counts the accounts inside the purchase itself
//    (server/guild_roster_page_db.ts); this module only answers the number.
//
// 2. The guild bank's size. The bank's item slots come from the level alone
//    (GUILD_BANK_LEVEL_SLOTS), never from gold: a level 1 guild has no bank
//    slots at all, so a guild of one player cannot use it as extra storage or
//    to move items between characters. Level 2 opens it at 70 slots, then each
//    level adds 15 slots through level 12 and 10 slots through level 20, where
//    it stops at 300.
//
// 3. The guild material vault's size. Like the slots, it comes from the level
//    alone, never from gold: nothing at level 1, then 100 units of EACH
//    material at level 2, 100 more every level, up to 1000 at level 11.
//
// `src/sim`-pure: no DOM/Three/render-ui-game-net imports, no Math.random or
// Date.now (enforced by tests/architecture.test.ts). Draws NO rng.

import { GUILD_ROSTER_MAX_PAGES, guildRosterCap, guildRosterPagesBought } from './guild_roster';

/** The level every guild starts at. */
export const GUILD_LEVEL_MIN = 1;

/** The highest level a guild can reach: one per bought roster page. */
export const GUILD_LEVEL_MAX = GUILD_LEVEL_MIN + GUILD_ROSTER_MAX_PAGES;

/** The share of the guild's current seats (a whole percent) that must be
 *  filled by different player accounts before the next level can be bought. */
export const GUILD_LEVEL_ACCOUNT_SHARE_PERCENT = 10;

/** The guild level a persisted roster page count reads as (floored into the
 *  ladder through the roster's one load path, so a tampered or legacy count
 *  can never read as a level it did not buy). */
export function guildLevelForPages(pages: unknown): number {
  return GUILD_LEVEL_MIN + guildRosterPagesBought(pages);
}

/** Different player accounts the guild needs before it can buy the page after
 *  `pages`: the account share of the seats it has NOW, rounded up, in integer
 *  arithmetic so every host computes the same count. */
export function guildLevelAccountsRequired(pages: unknown): number {
  const seats = guildRosterCap(guildRosterPagesBought(pages));
  return Math.floor((seats * GUILD_LEVEL_ACCOUNT_SHARE_PERCENT + 99) / 100);
}

/** The level that opens the guild bank. */
export const GUILD_BANK_OPEN_LEVEL = 2;

/** Slots the bank opens with at GUILD_BANK_OPEN_LEVEL. */
export const GUILD_BANK_OPEN_SLOTS = 70;

/** Slots each level adds from the opening level through GUILD_BANK_FAST_TOP_LEVEL. */
export const GUILD_BANK_FAST_STEP_SLOTS = 15;
export const GUILD_BANK_FAST_TOP_LEVEL = 12;

/** Slots each level adds above GUILD_BANK_FAST_TOP_LEVEL, until the bank
 *  reaches GUILD_BANK_MAX_SLOTS at GUILD_BANK_TOP_LEVEL. */
export const GUILD_BANK_SLOW_STEP_SLOTS = 10;
export const GUILD_BANK_TOP_LEVEL = 20;

/** Bank slots per guild level, indexed by level (index 0 is unused and reads
 *  as no bank). Materialised once so every capacity read is a table lookup
 *  by level. tests/guild_level.test.ts pins the anchors as literals (70 at
 *  level 2, 220 at 12, 300 at 20), so a drift in the rule reddens there. */
export const GUILD_BANK_LEVEL_SLOTS: readonly number[] = (() => {
  const slots: number[] = [];
  for (let level = 0; level <= GUILD_LEVEL_MAX; level += 1) {
    if (level < GUILD_BANK_OPEN_LEVEL) {
      slots.push(0);
      continue;
    }
    const fast = Math.min(level, GUILD_BANK_FAST_TOP_LEVEL) - GUILD_BANK_OPEN_LEVEL;
    const slow =
      Math.min(Math.max(level, GUILD_BANK_FAST_TOP_LEVEL), GUILD_BANK_TOP_LEVEL) -
      GUILD_BANK_FAST_TOP_LEVEL;
    slots.push(
      GUILD_BANK_OPEN_SLOTS + fast * GUILD_BANK_FAST_STEP_SLOTS + slow * GUILD_BANK_SLOW_STEP_SLOTS,
    );
  }
  return slots;
})();

/** The most slots any guild bank can have. */
export const GUILD_BANK_MAX_SLOTS = GUILD_BANK_LEVEL_SLOTS[GUILD_BANK_TOP_LEVEL];

/** Bank slots for a guild level (clamped into the level range). */
export function guildBankSlotsForLevel(level: number): number {
  if (!Number.isInteger(level) || level < GUILD_LEVEL_MIN) return 0;
  return GUILD_BANK_LEVEL_SLOTS[Math.min(level, GUILD_LEVEL_MAX)];
}

/** Bank slots at the NEXT level up, or null when the next level adds none
 *  (the bank is already at its largest, or the roster cannot grow). */
export function guildBankNextLevelSlots(level: number): number | null {
  const now = guildBankSlotsForLevel(level);
  if (!Number.isInteger(level) || level >= GUILD_LEVEL_MAX) return null;
  const next = guildBankSlotsForLevel(Math.max(level, GUILD_LEVEL_MIN) + 1);
  return next > now ? next : null;
}

/** The guild level that opens each guild bank bag socket, in socket order:
 *  socket 1 at level 3, then 6, 9 and 12. Sockets open free with the level
 *  (no gold), the same rule as the bank's slots. */
export const GUILD_BANK_SOCKET_LEVELS: readonly number[] = [3, 6, 9, 12];

/** How many bag sockets a guild level opens (0 to 4). */
export function guildBankSocketsForLevel(level: number): number {
  if (!Number.isInteger(level)) return 0;
  return GUILD_BANK_SOCKET_LEVELS.filter((open) => open <= level).length;
}

/** The level that opens the NEXT bag socket, or null once every socket is open. */
export function guildBankNextSocketLevel(level: number): number | null {
  return GUILD_BANK_SOCKET_LEVELS[guildBankSocketsForLevel(level)] ?? null;
}

/** Units of EACH material every level from GUILD_BANK_OPEN_LEVEL adds to the
 *  guild material vault (src/sim/guild_vault_store.ts). */
export const GUILD_VAULT_UNITS_PER_LEVEL = 100;

/** The most of one material the guild material vault ever holds (level 11). */
export const GUILD_VAULT_MAX_PER_MATERIAL = 1000;

/** Units of each material the vault holds at a guild level: 0 at level 1 (the
 *  closed bank), 100 at level 2, +100 a level, 1000 from level 11 up. */
export function guildVaultCapacityForLevel(level: number): number {
  if (!Number.isInteger(level) || level < GUILD_BANK_OPEN_LEVEL) return 0;
  const levels = Math.min(level, GUILD_LEVEL_MAX) - GUILD_BANK_OPEN_LEVEL + 1;
  return Math.min(GUILD_VAULT_MAX_PER_MATERIAL, levels * GUILD_VAULT_UNITS_PER_LEVEL);
}

/** The vault's per-material capacity at the NEXT level up, or null when the
 *  next level adds none (already at 1000, or the roster cannot grow). */
export function guildVaultNextLevelCapacity(level: number): number | null {
  if (!Number.isInteger(level) || level >= GUILD_LEVEL_MAX) return null;
  const now = guildVaultCapacityForLevel(level);
  const next = guildVaultCapacityForLevel(Math.max(level, GUILD_LEVEL_MIN) + 1);
  return next > now ? next : null;
}
