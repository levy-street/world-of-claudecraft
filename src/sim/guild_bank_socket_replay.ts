// The guild bank SOCKET STORE's half of the escrow replay: the forward
// applier and the inverse for the three socket deltas (`unlock_socket`,
// `socket_bag`, `unsocket_bag`), split out of guild_bank.ts so the socket
// rules sit in one small module the ordered applier and the inverse both call.
//
// The ladder rule, carried over to sockets: every socket delta is recorded
// ABSOLUTELY, never relatively. `socketIndex` names the one socket the op
// touched, and both directions are compare-and-swaps on it:
//
//   - unlock_socket: socket `i` was the next locked socket, so the op moved
//     `unlockedSockets` from i to i + 1 and charged the treasury. Forward
//     replays only onto a base standing exactly at i; the inverse undoes only
//     while the book still stands at i + 1 (and socket i holds no bag, so an
//     undo can never strand a bag in a locked socket).
//   - socket_bag: socket `i` went from empty to `itemId`. Forward needs socket
//     i empty in the base; the inverse empties it only while it still holds
//     that bag.
//   - unsocket_bag: socket `i` went from `itemId` to empty. Forward needs the
//     base to hold exactly that bag there; the inverse puts it back only while
//     the socket is still empty.
//
// Sockets OPEN WITH THE GUILD LEVEL (guild_level.ts GUILD_BANK_SOCKET_LEVELS),
// which is session-only and never in the durable base a save replays onto, so
// the replay never asks whether a socket is open: the sim judged that when the
// op ran, and a guild's level never falls. `unlock_socket` is the RETIRED paid
// unlock: nothing produces it any more, and its arms stay only so a legacy
// delta still replays exactly as it was recorded.
//
// A base that does not match REFUSES the whole replay (the caller's
// all-or-nothing contract), exactly like a ladder rung on the wrong rung: the
// session's save retries once the session it depends on commits, and is
// rolled back if that session never can.
//
// `src/sim`-pure: no DOM/Three imports, no rng, no clock.

import type { GuildBankDeltaDeficit, GuildBankOpDelta, GuildBankState } from './guild_bank';

/** The three socket ops, as a guard the appliers branch on. */
export type GuildBankSocketOp = 'unlock_socket' | 'socket_bag' | 'unsocket_bag';

export function isGuildBankSocketOp(op: GuildBankOpDelta['op']): op is GuildBankSocketOp {
  return op === 'unlock_socket' || op === 'socket_bag' || op === 'unsocket_bag';
}

/** The delta's socket index as a usable array index, or null when the delta
 *  carries none (or a malformed one): a socket delta without a readable index
 *  cannot be replayed honestly in either direction. */
function socketIndexOf(d: GuildBankOpDelta, book: GuildBankState): number | null {
  const i = d.socketIndex;
  if (typeof i !== 'number' || !Number.isInteger(i) || i < 0 || i >= book.socketBags.length) {
    return null;
  }
  return i;
}

function conflict(d: GuildBankOpDelta): GuildBankDeltaDeficit {
  return {
    kind: 'socket_conflict',
    op: d.op,
    itemId: d.itemId,
    shortfall: 1,
    copperDelta: d.copperDelta,
  };
}

/** Replay ONE socket delta forward onto `book`. Returns null when it landed,
 *  else the deficit (and the book is untouched by this delta). `treasuryCap`
 *  is passed in rather than imported so this module keeps a type-only edge to
 *  guild_bank.ts. */
export function applyGuildBankSocketDelta(
  book: GuildBankState,
  d: GuildBankOpDelta,
  treasuryCap: number,
): GuildBankDeltaDeficit | null {
  const i = socketIndexOf(d, book);
  if (i === null) return conflict(d);
  if (d.op === 'unlock_socket') {
    if (book.unlockedSockets !== i) return conflict(d);
    // A socket is only ever unlocked on an OPENED bank (guild_bank_sockets.ts),
    // and durable truth must keep that rule: if the opening this unlock relied
    // on belongs to another session that never commits, an unlock replayed onto
    // the unopened base would give socket capacity without the opening. It
    // waits on the ladder instead, like a rung on the wrong rung.
    if (book.purchasedSlots <= 0) {
      return {
        kind: 'ladder_behind',
        op: d.op,
        itemId: null,
        shortfall: 1,
        copperDelta: d.copperDelta,
      };
    }
    // The unlock spent TREASURY copper: granting the socket without its charge
    // would be a free socket in durable truth, so a treasury that cannot cover
    // it refuses the whole delta.
    const next = book.treasury + d.copperDelta;
    if (next < 0 || next > treasuryCap) {
      return {
        kind: next < 0 ? 'treasury_underflow' : 'treasury_overflow',
        op: d.op,
        itemId: null,
        shortfall: next < 0 ? -next : next - treasuryCap,
        copperDelta: d.copperDelta,
      };
    }
    book.treasury = next;
    book.unlockedSockets = i + 1;
    return null;
  }
  if (typeof d.itemId !== 'string' || d.itemId === '') return conflict(d);
  if (d.op === 'socket_bag') {
    if (book.socketBags[i] !== null) return conflict(d);
    book.socketBags[i] = d.itemId;
    return null;
  }
  // unsocket_bag
  if (book.socketBags[i] !== d.itemId) return conflict(d);
  book.socketBags[i] = null;
  return null;
}

/** Undo ONE socket delta on `book` (the inverse direction). Clamps rather than
 *  throws, the revert contract: when the book no longer stands where this
 *  delta left it, the undo is skipped whole, never half-applied. */
export function revertGuildBankSocketDelta(
  book: GuildBankState,
  d: GuildBankOpDelta,
  treasuryCap: number,
): void {
  const i = socketIndexOf(d, book);
  if (i === null) return;
  if (d.op === 'unlock_socket') {
    if (book.unlockedSockets !== i + 1 || book.socketBags[i] !== null) return;
    book.unlockedSockets = i;
    book.treasury = Math.max(0, Math.min(treasuryCap, book.treasury - d.copperDelta));
    return;
  }
  if (typeof d.itemId !== 'string' || d.itemId === '') return;
  if (d.op === 'socket_bag') {
    if (book.socketBags[i] === d.itemId) book.socketBags[i] = null;
    return;
  }
  // unsocket_bag
  if (book.socketBags[i] === null) book.socketBags[i] = d.itemId;
}
