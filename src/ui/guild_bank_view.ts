// Pure view-core for the Guild tab of the Bank window (#bank-window), the
// guild pooled store read off the IWorld guildBankInfo mirror. DOM/Three/
// i18n-free: it maps the proximity+membership-gated GuildBankInfo snapshot
// (null for the guildless, offline, away from a banker, dead, or while the
// book is not loaded; its `rights` say which controls the viewer may use, and a
// viewer holding none sees the pane READ-ONLY) to a flat render model the thin pane painter
// (guild_bank_window.ts) draws.
// Money stays RAW COPPER here; the painter formats it through the i18n
// formatMoney / moneyHtml at the boundary (the BankBuySlotsModel.nextCost
// precedent). Registered in UI_PURE_CORES; unit-tested against both Sim- and
// ClientWorld-shaped inputs in tests/guild_bank_view.test.ts.
//
// DORMANT slots are the one place this core diverges from bank_view.ts: the
// guild bank is an anonymous exchange pipe, so a slot the pipe policy refuses
// (quest / soulbound / noMarketList / a per-copy transfer lock) is
// unwithdrawable BOTH ways (src/sim/guild_bank.ts guildBankPipeRefusal) and
// also blocks guild disband (the documented v1 limitation in
// docs/guild-bank/state.md). Such a slot MUST render visibly distinct and must
// NEVER be hidden the way the personal bank drops unknown-id slots. The
// predicate here mirrors the sim's def-level rules plus the per-copy lock;
// a tampered row whose ONLY refusal dimension was a transfer lock arrives with
// its lock fields stripped by the publicInstanceView projection, so that copy
// renders as an ordinary slot and its withdraw round-trips to the sim's own
// localized refusal (the wire deliberately does not broadcast bind identity).
// An UNKNOWN item id is a separate dormant-shaped state (a content update
// removed the def): it renders distinct too, but the sim allows withdrawing it
// (the recovery path), so it stays actionable.
//
// THE GUILD LEVEL sizes the bank (src/sim/guild_level.ts): no gold buys slots.
// Below the opening level the bank is CLOSED (0 slots): the treasury works as
// normal, nothing can be deposited, and anything already stored still renders
// and can be withdrawn. A bank holding more than its level allows is in
// OVERFLOW: every item stays visible and withdrawable, deposits are refused
// until it is back under, and the pane says so in always-visible text.
//
// BAG SOCKETS (src/sim/guild_bank_sockets.ts) open FREE with the guild level
// (levels 3, 6, 9 and 12). A socket the level has not opened renders LOCKED
// with the level that opens it; a bag still sitting in such a socket (a book
// from the retired paid unlock) renders filled but INACTIVE: it adds no slots
// and can be taken out. The filled-cell facts reuse the personal bank's rule
// (bank_view.ts bankSocketCells).

import { GUILD_BANK_TREASURY_CAP } from '../sim/guild_bank';
import { guildBankItemRight } from '../sim/guild_bank_op_rights';
import { GUILD_BANK_RIGHTS, guildBankViewerCan } from '../sim/guild_bank_rights';
import {
  GUILD_BANK_OPEN_LEVEL,
  GUILD_BANK_SOCKET_LEVELS,
  guildBankSlotsForLevel,
} from '../sim/guild_level';
import { isTransferLockedInstance } from '../sim/item_instance_transfer';
import type { MaterialComposition } from '../sim/material_sources';
import type { InvSlot, ItemInstancePayload } from '../sim/types';
import type { GuildBankInfo } from '../world_api';
import { bagQualityKey } from './bags_view';
import { type BankSocketCellModel, bankSocketCells } from './bank_view';

/** The item facts the guild grid needs from the item table: the quality tint
 *  plus the pipe-policy def dimensions. A miss (unknown id) marks the slot
 *  unknown rather than dropping it (slots are never hidden here). */
export type GuildBankItemLookup = (itemId: string) =>
  | {
      quality?: string;
      kind?: string;
      soulbound?: boolean;
      noMarketList?: boolean;
      bagSlots?: number;
      materialsOnly?: boolean;
    }
  | undefined;

/** The client mirror of the sim's guildBankPipeRefusal for a slot ALREADY IN
 *  the book: true when the withdraw side would refuse it (dormant). The def
 *  dimensions come from the lookup; the per-copy lock reads the slot payload
 *  (a projected dormant copy has its lock fields stripped, see the header).
 *  An unknown def is NOT dormant by this predicate: the sim withdraw allows it. */
export function guildBankSlotDormant(
  slot: Pick<InvSlot, 'itemId' | 'instance'>,
  item: ReturnType<GuildBankItemLookup>,
): boolean {
  if (item) {
    if (item.kind === 'quest') return true;
    if (item.soulbound) return true;
    if (item.noMarketList) return true;
  }
  return isTransferLockedInstance(slot.instance);
}

/** One guild bank cell. `slotIndex` is the index into GuildBankInfo.slots and
 *  is the exact wire argument for guildBankWithdraw (order preserved verbatim;
 *  the guild tab has no search/sort layer, so nothing reorders or drops slots:
 *  a dormant slot must stay visible). */
export interface GuildBankSlotModel {
  slotIndex: number;
  itemId: string;
  /** False when the item table has no def for this id (a removed item): the
   *  painter renders the recoverable-unknown cell instead of an icon. */
  known: boolean;
  count: number;
  showCount: boolean; // count > 1 (a lone item hides its "1")
  qualityKey: string; // instance-effective quality ?? 'common' (bagQualityKey semantics)
  /** Pipe-refused (unwithdrawable) slot: renders visibly distinct, never hidden. */
  dormant: boolean;
  /** The viewer's rank may take this item out (the items or the materials
   *  right, by what the item is). Independent of `dormant`. */
  canWithdraw: boolean;
  /** Per-copy payload passthrough for the tooltip's instance lines. Dormant
   *  slots arrive already projected (publicInstanceView) by the sim read. */
  instance?: ItemInstancePayload;
  /** Plain-stack crafting provenance, part of semantic focus identity even
   *  when no per-instance payload exists. */
  craftedRecipeId?: string;
  /** Per-unit material provenance carried by the guild slot snapshot. */
  materialSources?: MaterialComposition;
}

/** The header counter: occupied slots over the total budget. */
export interface GuildBankCapacityModel {
  used: number;
  total: number;
  /** The two-pool split, read off the wire verbatim (the deposit gate's own
   *  numbers), or null while the book has no materials pool to speak of (no
   *  materials bag socketed and nothing counted there): the simple used/total
   *  line then says everything. */
  pools: {
    generalUsed: number;
    generalTotal: number;
    materialsUsed: number;
    materialsTotal: number;
  } | null;
}

/** The guild level line: the level, the slots it gives, the slots the next
 *  level gives (null when it adds none), and whether the bank is open yet. */
export interface GuildBankLevelModel {
  level: number;
  slots: number;
  nextSlots: number | null;
  /** The guild level that opens the next bag socket, or null when all four
   *  are open. Shown as text (never tooltip-only: touch has no hover). */
  nextSocketLevel: number | null;
  open: boolean;
  openLevel: number;
}

/** One guild socket cell: the personal row's open cells, a LOCKED cell naming
 *  the guild level that opens it (null for a socket past the level table),
 *  and a filled cell flagged `inactive` when its socket is past the open
 *  count (the bag adds no slots and can be taken out). */
export type GuildBankSocketCellModel =
  | { kind: 'locked'; socket: number; openLevel: number | null }
  | { kind: 'empty'; socket: number }
  | (Extract<BankSocketCellModel, { kind: 'filled' }> & { inactive: boolean });

/** The guild bank's bag-socket row. The two `can*` flags withhold each socket
 *  action the viewer's rank does not allow (the bags stay visible). */
export interface GuildBankSocketRowModel {
  cells: GuildBankSocketCellModel[];
  canSocket: boolean;
  canUnsocket: boolean;
}

/** The treasury row: raw copper plus the two gold-action enablements. The
 *  enablement reads only SNAPSHOT state (never the live purse), so the render
 *  signature the window diffs stays purse-free: deposit is possible while the
 *  viewer holds deposit gold and the treasury is below its cap, withdraw while
 *  they hold withdraw gold and it holds anything. The per-prompt maxima are resolved at prompt-open time from the live purse (see
 *  guildBankGoldDepositMax / guildBankGoldWithdrawMax). */
export interface GuildBankTreasuryModel {
  copper: number;
  canDepositGold: boolean; // treasury below GUILD_BANK_TREASURY_CAP
  canWithdrawGold: boolean; // treasury > 0
  /** The gold moves the viewer's RANK rules out, for the pane to say in words: a
   *  disabled button alone also means an empty or a full treasury. Empty for a
   *  viewer with no bank right at all, whose pane note already says it. */
  rankBlocked: ('deposit' | 'withdraw')[];
}

/** The whole guild pane model: 'hidden' when guildBankInfo is null (guildless,
 *  offline, away, dead, or the book not loaded); else the treasury, the level
 *  line, the grid, and the socket row. `access` drives the note above the
 *  controls: 'none' is a viewer with no bank right (the read-only pane),
 *  'some' holds only part of them. `overflow` is true when the bank holds
 *  more slots than its level gives (a closed bank holding anything included):
 *  withdraw-only. */
export type GuildBankAccess = 'full' | 'some' | 'none';
export type GuildBankViewModel =
  | { kind: 'hidden' }
  | {
      kind: 'guild';
      treasury: GuildBankTreasuryModel;
      capacity: GuildBankCapacityModel;
      level: GuildBankLevelModel;
      slots: GuildBankSlotModel[];
      // Free cells to paint after the items. Over-capacity states clamp to 0,
      // never a negative pad.
      emptyCells: number;
      empty: boolean; // no occupied slots
      overflow: boolean;
      hasDormant: boolean; // any dormant slot present (drives the legend line)
      // The bag-socket row (always exactly socketBags.length cells; the
      // length rides the wire, never a client constant).
      sockets: GuildBankSocketRowModel;
      access: GuildBankAccess;
    };

/** Map the gated guild bank snapshot to the render model. `info` is null
 *  whenever the tab must not render (both worlds), which yields 'hidden'.
 *  Snapshot-only (purse-free). Slot order and indices are preserved verbatim;
 *  nothing is dropped. */
export function buildGuildBankView(
  info: GuildBankInfo | null,
  lookup: GuildBankItemLookup,
): GuildBankViewModel {
  if (!info) return { kind: 'hidden' };
  const held = GUILD_BANK_RIGHTS.filter((right) => guildBankViewerCan(info, right));
  const access: GuildBankAccess =
    held.length === GUILD_BANK_RIGHTS.length ? 'full' : held.length > 0 ? 'some' : 'none';
  const canSpend = held.includes('bankWithdrawGold');
  const treasury: GuildBankTreasuryModel = {
    copper: info.treasury,
    canDepositGold: held.includes('bankDepositGold') && info.treasury < GUILD_BANK_TREASURY_CAP,
    canWithdrawGold: canSpend && info.treasury > 0,
    rankBlocked:
      access === 'some'
        ? [
            ...(held.includes('bankDepositGold') ? [] : (['deposit'] as const)),
            ...(canSpend ? [] : (['withdraw'] as const)),
          ]
        : [],
  };

  const slots: GuildBankSlotModel[] = info.slots.map((slot, slotIndex) => {
    const item = lookup(slot.itemId);
    return {
      slotIndex,
      itemId: slot.itemId,
      known: item !== undefined,
      count: slot.count,
      showCount: slot.count > 1,
      qualityKey: bagQualityKey(item ?? {}, slot.instance),
      dormant: guildBankSlotDormant(slot, item),
      canWithdraw: held.includes(guildBankItemRight('withdraw', slot.itemId)),
      instance: slot.instance,
      craftedRecipeId: slot.craftedRecipeId,
      ...(slot.materialSources === undefined ? {} : { materialSources: slot.materialSources }),
    };
  });
  const used = slots.length;
  const total = info.capacity;
  // An older server's snapshot carries no level: read it as level 1, the
  // closed bank, which only withholds deposits the server would judge anyway.
  const level = Number.isInteger(info.level) && info.level >= 1 ? info.level : 1;
  return {
    kind: 'guild',
    treasury,
    capacity: {
      used,
      total,
      pools:
        info.materialsCapacity > 0 || info.materialsUsed > 0
          ? {
              generalUsed: info.generalUsed,
              generalTotal: info.generalCapacity,
              materialsUsed: info.materialsUsed,
              materialsTotal: info.materialsCapacity,
            }
          : null,
    },
    level: {
      level,
      // The LEVEL's own slots, never `total`: socketed bags add their slots to
      // the capacity, and quoting them here would read as a next level smaller
      // than this one ("90 slots. Next level: 100").
      slots: guildBankSlotsForLevel(level),
      nextSlots: info.nextLevelSlots ?? null,
      nextSocketLevel: info.nextSocketLevel ?? null,
      open: level >= GUILD_BANK_OPEN_LEVEL,
      openLevel: GUILD_BANK_OPEN_LEVEL,
    },
    slots,
    emptyCells: Math.max(0, total - used),
    empty: used === 0,
    overflow: used > total,
    hasDormant: slots.some((s) => s.dormant),
    sockets: {
      // `?? []`: a snapshot from a server that predates the sockets carries no
      // socket fields during a rolling deploy; the row is then simply empty.
      cells: guildBankSocketCells(info.socketBags ?? [], info.socketsUnlocked ?? 0, lookup),
      canSocket: held.includes('bankDepositItems'),
      canUnsocket: held.includes('bankWithdrawItems'),
    },
    access,
  };
}

/** The guild socket cells, in socket order. `open` is the count the guild
 *  level has opened (GuildBankInfo.socketsUnlocked); a filled socket past it
 *  stays filled (inactive), an empty one past it is locked with the level
 *  that opens it. The filled-cell facts are the personal rule's, verbatim. */
export function guildBankSocketCells(
  socketBags: readonly (string | null)[],
  open: number,
  lookup: GuildBankItemLookup,
): GuildBankSocketCellModel[] {
  // Every socket read as unlocked, so the shared rule yields only filled and
  // empty cells; the level split is applied on top.
  const shared = bankSocketCells(socketBags, socketBags.length, null, lookup);
  return shared.map((cell): GuildBankSocketCellModel => {
    if (cell.kind === 'filled') return { ...cell, inactive: cell.socket >= open };
    if (cell.socket < open) return { kind: 'empty', socket: cell.socket };
    return {
      kind: 'locked',
      socket: cell.socket,
      openLevel: GUILD_BANK_SOCKET_LEVELS[cell.socket] ?? null,
    };
  });
}

/** True when a carried bag clicked on the Guild tab has somewhere to go RIGHT
 *  NOW: the viewer may deposit items and at least one unlocked guild socket is empty.
 *  The bags-side click ladder arms its guild socket action on this (a click
 *  with no open socket falls back to the plain guild deposit). Tolerant of
 *  thin world fakes: a missing or malformed socket shape reads as false. */
export function hasOpenGuildBankSocket(
  info:
    | Pick<GuildBankInfo, 'socketsUnlocked' | 'socketBags' | 'canEdit' | 'rights'>
    | null
    | undefined,
): boolean {
  if (!info || !guildBankViewerCan(info, 'bankDepositItems')) return false;
  if (!Array.isArray(info.socketBags)) return false;
  const unlocked = typeof info.socketsUnlocked === 'number' ? info.socketsUnlocked : 0;
  for (let i = 0; i < unlocked && i < info.socketBags.length; i++) {
    if (info.socketBags[i] === null) return true;
  }
  return false;
}

function canonicalFocusIdentity(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(canonicalFocusIdentity).join(',')}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalFocusIdentity(record[key])}`)
    .join(',')}}`;
}

/** Stable focus identities for a rebuilt guild grid. A preceding unrelated
 *  removal leaves the key untouched. Duplicate semantic identities include
 *  both group size and ordinal, so adding or removing an indistinguishable
 *  copy invalidates every key in that group and safely falls back instead of
 *  transferring focus to a different copy. */
export function guildBankSlotFocusKeys(slots: readonly GuildBankSlotModel[]): string[] {
  const identities = slots.map((slot) =>
    canonicalFocusIdentity([slot.itemId, slot.instance ?? null, slot.craftedRecipeId ?? null]),
  );
  const totals = new Map<string, number>();
  for (const identity of identities) totals.set(identity, (totals.get(identity) ?? 0) + 1);
  const ordinals = new Map<string, number>();
  return identities.map((identity) => {
    const ordinal = ordinals.get(identity) ?? 0;
    ordinals.set(identity, ordinal + 1);
    return `gbank:item:${identity}:copies:${totals.get(identity) ?? 0}:copy:${ordinal}`;
  });
}

/** What a click on a guild bank slot does: a whole-stack withdraw, the split
 *  prompt (shift on a multi-count fungible), or nothing (empty cell, or a
 *  viewer whose rank may not take this item out: their click inspects, never
 *  withdraws, since the pane already says so and the op would only bounce). A DORMANT
 *  slot still sends the plain withdraw (never the split prompt): the sim
 *  refuses it with its own localized line, so the refusal round-trips through
 *  the facet instead of being silenced client-side, and the same path covers
 *  the projected-lock copy this core cannot detect (see the header). */
export type GuildBankSlotAction =
  | { kind: 'withdraw'; slotIndex: number }
  | { kind: 'withdrawPartial'; slotIndex: number; max: number }
  | { kind: 'none' };

export function guildBankSlotAction(
  slot: InvSlot | undefined,
  slotIndex: number,
  shift: boolean,
  dormant: boolean,
  canWithdraw: boolean,
): GuildBankSlotAction {
  if (!slot || !canWithdraw) return { kind: 'none' };
  if (!dormant && shift && slot.count > 1 && !slot.instance) {
    return { kind: 'withdrawPartial', slotIndex, max: slot.count };
  }
  return { kind: 'withdraw', slotIndex };
}

// Copper-per-denomination (the market_view / mailbox_window constants).
const COPPER_PER_GOLD = 10_000;
const COPPER_PER_SILVER = 100;

/** Compose the three coin-prompt fields into copper. Each field is floored and
 *  clamped non-negative independently, so a malformed field never poisons the
 *  others (the mailbox read() semantics). */
export function coinFieldsToCopper(gold: number, silver: number, copper: number): number {
  const part = (v: number) => Math.max(0, Math.floor(Number(v)) || 0);
  return part(gold) * COPPER_PER_GOLD + part(silver) * COPPER_PER_SILVER + part(copper);
}

/** The most copper a gold DEPOSIT prompt may submit right now: bounded by the
 *  live purse and the treasury headroom. 0 when nothing can move. */
export function guildBankGoldDepositMax(purseCopper: number, treasuryCopper: number): number {
  return Math.max(
    0,
    Math.min(Math.floor(purseCopper), GUILD_BANK_TREASURY_CAP - Math.floor(treasuryCopper)),
  );
}

/** The most copper a gold WITHDRAW prompt may submit right now: bounded by the
 *  treasury and the integer-safe purse headroom (the sim's own refusal bound). */
export function guildBankGoldWithdrawMax(purseCopper: number, treasuryCopper: number): number {
  return Math.max(
    0,
    Math.min(Math.floor(treasuryCopper), Number.MAX_SAFE_INTEGER - Math.floor(purseCopper)),
  );
}

/** Clamp a composed prompt amount against its max. Null means REFUSE the
 *  submit (nothing to send: zero, negative, or no headroom at all), never a
 *  clamped-to-zero send the sim would treat as malformed. */
export function clampGoldAmount(amount: number, max: number): number | null {
  if (!Number.isFinite(amount)) return null;
  const a = Math.min(Math.floor(amount), Math.floor(max));
  return a > 0 ? a : null;
}
