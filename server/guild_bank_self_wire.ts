// The guild bank's self-snapshot key (`guildBank`), built ONCE per change and
// shared by every member at a banker (server/CLAUDE.md "Hot paths": build once,
// serialize once).
//
// The view used to be rebuilt per member per pass: guildBankInfoFor deep-clones
// every slot, then the session's `maybe` stringified it. A book may now reach
// the deposit bound (about 1.2 MB: 300 level slots plus four socketed bags of
// per-unit material provenance), so ten members at a banker cost most of a
// 50 ms tick. Here the member view is built and stringified once per book
// change, and each distinct rights set (members of one rank share one) gets its
// final string once, so an unchanged book costs every member one gate read, one
// exact change check and a string identity compare in `maybeRaw`.
//
// WHAT "CHANGED" MEANS. The book's slots are edited IN PLACE (splice, count
// edits), so an identity key alone (the gvault shape) is not safe. Instead each
// build records a flat witness of everything the view reads: the book object
// (a load replaces it), treasury, level, purchasedSlots, the socket bags, and
// per slot its object, itemId, count, instance and materialSources references,
// materialSeparated, craftedRecipeId and cell. Every writer the audit found
// moves at least one of those: deposits, withdrawals and deposit-all change a
// count or the slot list; gold moves the treasury; socketing moves socketBags
// (and the pools derive from level, socket bags and slots); a level stamp moves
// level; a load or lazy load replaces the book; escrow reverts restore counts
// and slots; an operator purge removes a slot; a disband deletes the book (the
// gate then reads null). The vault rows are NOT in this view (they ride
// `gvault`). BACKSTOP: an in-place edit that moved none of those (no known
// writer does) is still picked up by a forced rebuild every
// GUILD_BANK_SELF_WIRE_REFRESH_TICKS ticks, one build per guild per window.

import {
  type GuildBankState,
  guildBankMemberWireSnapshot,
  guildBankViewerFor,
} from '../src/sim/guild_bank';
import type { GuildBankRight } from '../src/sim/guild_bank_rights';
import type { SimContext } from '../src/sim/sim_context';

/** The staleness backstop, in sim ticks (2 s at 20 Hz). */
export const GUILD_BANK_SELF_WIRE_REFRESH_TICKS = 40;

// Fields per slot in the witness.
const SLOT_FIELDS = 8;

interface Built {
  readonly tick: number;
  readonly treasury: number;
  readonly level: number | undefined;
  readonly purchasedSlots: number;
  readonly socketBags: readonly (string | null)[];
  readonly slots: readonly unknown[];
  /** The view stringified with no rights; `${base},"canEdit":..,"rights":..}`. */
  readonly base: string;
  /** Final strings per rights set, keyed by the rights joined. */
  readonly byRights: Map<string, string>;
}

const builtFor = new WeakMap<GuildBankState, Built>();

// The rights-free suffix every built view ends with (canEdit and rights are the
// snapshot's last two keys, src/sim/guild_bank.ts bookSnapshot).
const EMPTY_RIGHTS_SUFFIX = ',"canEdit":false,"rights":[]}';

function slotWitness(book: GuildBankState): unknown[] {
  const out = new Array<unknown>(book.inventory.length * SLOT_FIELDS);
  let i = 0;
  for (const slot of book.inventory) {
    out[i++] = slot;
    out[i++] = slot.itemId;
    out[i++] = slot.count;
    out[i++] = slot.instance;
    out[i++] = slot.materialSources;
    out[i++] = slot.materialSeparated;
    out[i++] = slot.craftedRecipeId;
    out[i++] = slot.slot;
  }
  return out;
}

function unchanged(built: Built, book: GuildBankState, tick: number): boolean {
  if (tick - built.tick >= GUILD_BANK_SELF_WIRE_REFRESH_TICKS || tick < built.tick) return false;
  if (
    built.treasury !== book.treasury ||
    built.level !== book.level ||
    built.purchasedSlots !== book.purchasedSlots ||
    built.socketBags.length !== book.socketBags.length ||
    built.slots.length !== book.inventory.length * SLOT_FIELDS
  ) {
    return false;
  }
  for (let s = 0; s < book.socketBags.length; s++) {
    if (built.socketBags[s] !== book.socketBags[s]) return false;
  }
  let i = 0;
  for (const slot of book.inventory) {
    if (
      built.slots[i] !== slot ||
      built.slots[i + 1] !== slot.itemId ||
      built.slots[i + 2] !== slot.count ||
      built.slots[i + 3] !== slot.instance ||
      built.slots[i + 4] !== slot.materialSources ||
      built.slots[i + 5] !== slot.materialSeparated ||
      built.slots[i + 6] !== slot.craftedRecipeId ||
      built.slots[i + 7] !== slot.slot
    ) {
      return false;
    }
    i += SLOT_FIELDS;
  }
  return true;
}

function build(book: GuildBankState, tick: number): Built {
  const base = JSON.stringify(guildBankMemberWireSnapshot(book, []));
  return {
    tick,
    treasury: book.treasury,
    level: book.level,
    purchasedSlots: book.purchasedSlots,
    socketBags: [...book.socketBags],
    slots: slotWitness(book),
    base,
    byRights: new Map(),
  };
}

function withRights(built: Built, book: GuildBankState, rights: readonly GuildBankRight[]): string {
  const key = rights.join(',');
  const held = built.byRights.get(key);
  if (held !== undefined) return held;
  // Splice the viewer's authority onto the shared body. The fallback (a body
  // that somehow does not end with the empty-rights suffix) builds this
  // viewer's view in full, so the output is always exactly what the old
  // per-viewer stringify produced.
  const json = built.base.endsWith(EMPTY_RIGHTS_SUFFIX)
    ? `${built.base.slice(0, -EMPTY_RIGHTS_SUFFIX.length)},"canEdit":${rights.length > 0},"rights":${JSON.stringify([...rights])}}`
    : JSON.stringify(guildBankMemberWireSnapshot(book, rights));
  built.byRights.set(key, json);
  return json;
}

/** The `guildBank` self key for this viewer, serialized: 'null' behind the
 *  guildBankInfoFor gate, else the member wire view, byte-identical to
 *  JSON.stringify(guildBankMemberWireView(guildBankInfoFor(ctx, pid))). */
export function guildBankSelfWireJson(ctx: SimContext, pid: number): string {
  const viewer = guildBankViewerFor(ctx, pid);
  if (viewer === null) return 'null';
  const { book, rights } = viewer;
  const tick = ctx.tickCount;
  let built = builtFor.get(book);
  if (built === undefined || !unchanged(built, book, tick)) {
    built = build(book, tick);
    builtFor.set(book, built);
  }
  return withRights(built, book, rights);
}
