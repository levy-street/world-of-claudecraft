import type { GuildBankRight } from '../sim/guild_bank_rights';
import type { MaterialSourceTransferSelection } from '../sim/material_source_transfer_selection';
import type { InvSlot } from '../sim/types';

// ---------------------------------------------------------------------------
// The Guild Bank: a shared, guild-owned treasury plus pooled item store, the
// guild-scale sibling of the personal bank (bank.ts). Every guild member can
// SEE it (the snapshot streams to any stamped member at a banker), but ACTING
// needs a right the member's guild rank holds: deposit and retrieve are granted
// separately for gold, items, and materials, and buying a vault rung needs
// retrieve gold. Every op re-checks its right server-side; the client only
// disables what the snapshot's `rights` do not allow. guildBankInfo streams
// only while a member stands at a banker NPC (the bankInfo pattern); offline
// play never has a guild, so the offline Sim reads null and every command is
// inert. The bank's item slots and bag sockets come from the GUILD LEVEL, never
// from gold (src/sim/guild_level.ts): a level 1 guild has no slots and takes no
// item deposits (treasury gold ops still work), level 2 opens it at 70 slots,
// it grows with each level up to 300, and sockets open at levels 3, 6, 9 and
// 12. A bank holding more than its level allows keeps every item and may
// withdraw them; it only refuses new deposits. The treasury is capped and
// deposits beyond the cap are refused, never truncated.
//
// The guild_bank_* wire tokens, dispatch, and the snapshot mirror are live:
// ClientWorld sends them and the server acts through the sim's pid-first
// guildBank*For entry points. The offline Sim arm is inert forever (offline
// play never has a guild). Books are not persisted until Phase 3.
// ---------------------------------------------------------------------------

export interface GuildBankInfo {
  treasury: number; // copper the guild holds, within [0, GUILD_BANK_TREASURY_CAP]
  slots: InvSlot[]; // the pooled contents (a boundary clone, never a live sim reference)
  // Total slot budget for DISPLAY: the level's slots plus every bag in an
  // OPEN socket (generalCapacity + materialsCapacity). Never a fit answer: a
  // materials bag's slots take only materials.
  capacity: number;
  // The two-pool split the deposit gate enforces (src/sim/bag_pools.ts): the
  // level slots plus general bags feed `general`, materials bags feed
  // `materials`; the used counts follow the same materials-first allocation.
  generalCapacity: number;
  materialsCapacity: number;
  generalUsed: number;
  materialsUsed: number;
  // Bag sockets the guild LEVEL has opened (levels 3, 6, 9 and 12), each
  // holding one bag whose slots join the budget above.
  socketsUnlocked: number; // 0..GUILD_BANK_BAG_SOCKETS
  // Bare bag id per socket, null = empty (a boundary clone). A bag can sit in a
  // socket past socketsUnlocked (a book from the retired paid unlock): it adds
  // no slots and can be taken out.
  socketBags: (string | null)[];
  // The guild level that opens the NEXT socket, null once all four are open.
  nextSocketLevel: number | null;
  // Slots the book paid for on the RETIRED gold ladder (0 once refunded). It no
  // longer sizes the bank; the server's escrow carries it as a witness.
  purchasedSlots: number;
  // The guild's level (one plus its bought roster pages), server-stamped.
  level: number;
  // Bank slots at the next guild level, or null when the next level adds none.
  nextLevelSlots: number | null;
  // True when the viewer holds ANY guild bank right; false renders the whole
  // pane READ-ONLY. Server-computed from the membership stamp, never
  // client-derived: the sim refuses every op regardless of what a tampered
  // client sends.
  canEdit: boolean;
  // Exactly what the viewer may do, from the same stamp the op gates check.
  // Read it through guildBankViewerCan (src/sim/guild_bank_rights.ts): a
  // snapshot from a server that predates the rights carries only canEdit.
  rights?: GuildBankRight[];
}

/** The guild MATERIAL VAULT (src/sim/guild_vault.ts): bulk material stock beside
 *  the item slots, identical for every member (what the viewer may DO stays on
 *  GuildBankInfo.rights). Crafting never draws from it. */
export interface GuildVaultInfo {
  rungs: number; // rungs bought from the treasury, 0 while the vault is LOCKED
  capacityPerMaterial: number; // units of EACH material it holds, 0 while locked
  nextRungPrice: number | null; // treasury copper of the next rung (the first unlocks), null at max
  rows: InvSlot[]; // one row per material identity; a withdraw names the row's index
}

// ---------------------------------------------------------------------------
// The guild bank ACTIVITY LOG: the social trust mechanism the per-rank
// EDIT design rests on. Every guild bank op already writes an append-only
// `bank_ledger` row; this read is what lets the guild SEE those rows, so a
// quiet drain by one member is visible to the rest instead of being knowledge
// that exists only in the operator's database. Readable by EVERY guild member
// (the same membership gate as the bank view itself), which is the point:
// the members whose pooled goods the officers steward can see what moved.
//
// COLD DATA. It is fetched on demand when the log view opens (the
// guildBankLog() read requests it), never on the 20 Hz snapshot stream: it is
// identical for every member of a guild, it changes only when the book does,
// and 50 rows of prose have no business riding a movement frame.
//
// What a player is shown is deliberately NARROWER than what the ledger holds:
// the internal anomaly ops (`escrow_deficit`, `counterparty_orphan`) are
// operator forensics, not guild history, and never reach the client at all.
// ---------------------------------------------------------------------------

/**
 * How many rows one read returns: the window the server answers with, the hard
 * bound the client decoder truncates at, AND the number the pane's scope line
 * says out loud. It lives on the SEAM because all three of those are the same
 * fact: with the constant duplicated per layer, raising the cap would have left
 * the copy lying in every language while the decoder silently dropped rows.
 *
 * A short recent history rather than an archive, which is what a guild actually
 * reads after "who took the ore?"; it also bounds the frame and the index scan.
 * The full history stays in bank_ledger forever for the audit.
 */
export const GUILD_BANK_LOG_LIMIT = 50;

/** The ops a guild can SEE. A strict subset of the `bank_ledger` op vocabulary
 *  (server/db.ts BankLedgerRow['op']): the two diagnostic anomaly ops are never
 *  projected here, so a client can never render one. */
export type GuildBankLogOp =
  | 'deposit' // an item went into the book
  | 'withdraw' // an item came out of it
  | 'deposit_gold' // copper into the treasury
  | 'withdraw_gold' // copper out of it
  | 'buy_slots' // a treasury-paid expansion rung
  | 'open_bank' // ladder rung 0, opened from the officer's own purse
  | 'refund_slots' // the one-time refund of retired ladder and socket gold into the treasury
  | 'create_fee' // the founder's charter fee (a purse payment, not a treasury move)
  | 'admin_purge' // an operator removed a stuck item; NEVER a guildmate's doing
  | 'unlock_socket' // a treasury-paid bag socket unlock
  | 'socket_bag' // a bag went into a bag socket (one bag, item fields set)
  | 'unsocket_bag' // a bag came out of a bag socket
  | 'vault_deposit' // a material went into the material vault
  | 'vault_withdraw' // a material came out of it
  | 'buy_vault_rung'; // a treasury-paid vault unlock or upgrade

/**
 * The TRANSACTION HISTORY filter: which slice of the visible ops one read asks
 * for. `all` is every visible op; `items` is the two item moves, the two bag
 * socket moves and the operator purge (the ops that change the book's
 * contents); `money` is every copper movement (treasury moves, the
 * treasury-paid socket unlocks and the purse-paid ladder/charter payments). A
 * CLOSED vocabulary on the seam because the server turns it into
 * the SQL op predicate: the client never names ops on the wire, only a kind,
 * so a tampered request can widen nothing (a kind outside this set is read as
 * `all`, which is the widest thing a member may see anyway).
 */
export type GuildBankLogKind = 'all' | 'items' | 'money';

/** The filter vocabulary in display order (the pane's chip strip). */
export const GUILD_BANK_LOG_KINDS: readonly GuildBankLogKind[] = ['all', 'items', 'money'];

/**
 * Which filter slice one visible op belongs to. Exhaustive by construction
 * (the Record type), so a new visible op cannot ship without being classified,
 * and the server's SQL predicate and the client's chip strip read the SAME
 * classification rather than two lists that could drift.
 */
export const GUILD_BANK_LOG_OP_KIND: Readonly<
  Record<GuildBankLogOp, Exclude<GuildBankLogKind, 'all'>>
> = {
  deposit: 'items',
  withdraw: 'items',
  admin_purge: 'items',
  deposit_gold: 'money',
  withdraw_gold: 'money',
  buy_slots: 'money',
  open_bank: 'money',
  refund_slots: 'money',
  create_fee: 'money',
  unlock_socket: 'money',
  socket_bag: 'items',
  unsocket_bag: 'items',
  vault_deposit: 'items',
  vault_withdraw: 'items',
  buy_vault_rung: 'money',
};

/** Coerce anything (a wire field, a remembered setting) to a kind, `all` when
 *  it is not one: the widest slice a member may read is the safe default. */
export function guildBankLogKindOf(raw: unknown): GuildBankLogKind {
  return raw === 'items' || raw === 'money' ? raw : 'all';
}

/** One rendered line of guild bank history. Carries no account id, no character
 *  id, no realm, and no IP: an actor is a DISPLAY NAME or nothing at all. */
export interface GuildBankLogEntry {
  /** The `bank_ledger` row id: monotonic, the stable ordering and de-dupe key.
   *  Not an account-scoped identifier and not addressable by any other route. */
  id: number;
  /** Epoch milliseconds the row was written; rendered through the i18n
   *  date formatter at the painter boundary, never pre-formatted server-side. */
  at: number;
  /** The acting character's display name (player-authored text: the painter
   *  splices it verbatim into an escaping sink, never through t()).
   *  NULL means no guildmate acted, which has exactly two shapes: an
   *  `admin_purge` (whose ledger character column is only the escrow CARRIER, a
   *  bystander who did not order the removal, so naming them would be a lie),
   *  and the unreachable-in-practice deleted-character row. */
  actor: string | null;
  op: GuildBankLogOp;
  /** The item id the op moved, or null for a money/ladder op. */
  itemId: string | null;
  /** How many copies moved (a positive magnitude; the op names the direction). */
  count: number | null;
  /** RAW copper the op moved, a positive magnitude (the op names the
   *  direction); null for an item op. Formatted through the i18n formatMoney at
   *  the painter boundary, never here. */
  copper: number | null;
}

/** The whole log read. `loading` is the in-flight state (entries hold whatever
 *  the last successful response carried, so a refresh never blanks the pane);
 *  `refused` means the server declined the read (a lost guild, a kick
 *  mid-view, a walk-away), which the pane must say out loud rather than showing
 *  an empty list that reads as "no officer has ever done anything".
 *
 *  The TRANSACTION HISTORY shape: `entries` is every page loaded so far for
 *  `kind` (the newest window plus any older pages the viewer asked for,
 *  contiguous, newest first), `more` says whether the server holds rows older
 *  than the oldest one loaded, and `olderPending` says an older page is in
 *  flight. `more` is a server FACT (the page reader fetches one row past the
 *  window to learn it), never inferred from a full page, so "that is the whole
 *  history" is only ever said when it is true. */
export interface GuildBankLogView {
  state: 'loading' | 'ready' | 'refused';
  kind: GuildBankLogKind;
  entries: readonly GuildBankLogEntry[];
  more: boolean;
  olderPending: boolean;
}

export interface IWorldGuildBank {
  // Non-null only while a guild member (any rank) stands at a banker NPC;
  // `canEdit` says whether the viewer may act on it or only look.
  guildBankInfo: GuildBankInfo | null;
  // The material vault, null exactly when guildBankInfo is.
  guildVaultInfo: GuildVaultInfo | null;
  /** The guild bank activity log, fetched ON DEMAND: calling this is what
   *  REQUESTS it (there is no snapshot key for it), so a caller must only call
   *  it while the log view is actually on screen.
   *
   *  Two things bound the traffic, and they are different: this call is
   *  IDEMPOTENT inside its TTL, so a per-frame repaint of an open log view
   *  sends at most one request per TTL rather than one per frame; and while the
   *  view is CLOSED nobody calls it at all, so nothing is sent. Neither alone
   *  is enough (the second is the one a caller can get wrong), which is why the
   *  UI gates on the pane being visible rather than on its remembered sub-view.
   *  The offline Sim has no guild and always answers an empty ready view.
   *
   *  `kind` selects the history slice (default `all`). Reading a DIFFERENT
   *  kind than the last read drops the loaded pages and requests that kind's
   *  newest window at once: the pages belong to one filter, and a row set
   *  built under another must never be shown under this label. */
  guildBankLog(kind?: GuildBankLogKind): GuildBankLogView;
  /** Request the next OLDER page of the history slice last read (rows older
   *  than the oldest loaded one). A no-op while nothing is loaded, while an
   *  older page is already in flight, or once the view reports no `more`: the
   *  view is what says whether this has anything to ask for, so a caller
   *  never has to guard it. Offline: inert (no guild, nothing to page). */
  guildBankLogOlder(): void;
  guildBankDepositGold(amount: number): void;
  guildBankWithdrawGold(amount: number): void;
  guildBankDeposit(
    slotIndex: number,
    count?: number,
    selection?: MaterialSourceTransferSelection,
  ): void;
  guildBankWithdraw(
    slotIndex: number,
    count?: number,
    selection?: MaterialSourceTransferSelection,
  ): void;
  // --- Guild bank bag sockets: rights-gated, banker-gated, every rule in the
  // sim (src/sim/guild_bank_sockets.ts). Sockets open free with the guild
  // level; nothing buys one. Offline: inert (no guild). ---
  // Socket a carried bag into an open, EMPTY socket (the first empty one
  // when `socket` is omitted; an occupied socket is refused, never swapped).
  // `target` names the exact carried copy, the equipBag named-slot idiom.
  guildBankSocketBag(itemId: string, socket?: number, target?: { slotIndex: number }): void;
  // Return the socketed bag to the acting officer's bags (any socket).
  guildBankUnsocketBag(socket: number): void;
  // Deposit every carried material, vault first, as one command
  // (src/sim/guild_bank_deposit_all.ts).
  guildBankDepositMaterials(): void;
  // --- Guild material vault: same gates (src/sim/guild_vault.ts). Depositing has
  // no command here: guildBankDeposit fills the vault first. Offline: inert. ---
  // Take units of one guildVaultInfo row into the bags (omit count = all of it).
  guildVaultWithdraw(
    rowIndex: number,
    count?: number,
    selection?: MaterialSourceTransferSelection,
  ): void;
  // Buy the next vault rung from the guild treasury; the first unlocks the vault.
  guildVaultBuyRung(): void;
}
