// The guild MATERIAL VAULT's store: capacity, deposit routing, the load rule,
// and the escrow replay pair for the vault deltas. The command body lives
// beside it in guild_vault.ts.
//
// The vault is its own list on the guild book, beside the ordinary slots. A row
// holds one material identity whole (materials_vault.ts's row rule), so a
// thousand ore is one row, and the only capacity is per MATERIAL, summed over
// every row of that item id. The capacity comes from the guild level alone
// (guild_level.ts guildVaultCapacityForLevel: none at level 1, 100 at level 2,
// +100 a level to 1000 at level 11), never from gold.
//
// ROUTING. A deposited material goes to the vault first; whatever is past that
// material's limit goes to the ordinary slots, and if it does not fit there the
// whole deposit is refused. A level-1 bank takes no deposits at all (the level
// gate in guild_bank.ts), and a level-up moves nothing that is already there.
//
// NEVER A CRAFTING SOURCE. Nothing under professions/ may read this store:
// guild materials have to be withdrawn into the bags first
// (tests/guild_vault_crafting.test.ts pins it).
//
// `GuildBankState.vault` IS COPY-ON-WRITE: every change replaces the array and
// none edits it in place. The server's snapshot memo is keyed on the array's
// identity (server/guild_vault_wire.ts), so an in-place edit would be a change
// no client ever sees. The field is typed readonly to keep it that way.
//
// REPLAY. vault_deposit / vault_withdraw reuse the source-exact material move
// the slot ops use (guild_bank_material.ts), aimed at this list. Capacity is
// not re-checked on replay: the live op already passed it. The RETIRED
// buy_vault_rung delta (the vault used to be bought rung by rung from the
// treasury) is still PARSED, recorded ABSOLUTELY (`vaultRung`, the count before
// the purchase) and compare-and-swapped both ways; nothing records a new one.
// On a refunded book (`purchasedSlots` 0) its opened-bank check refuses it as
// `ladder_behind`, so an escrow an older process wrote fails closed (no
// treasury moves) rather than settling. Escrow lives in memory only, so this
// is reachable only beside a still-running old process.
//
// `src/sim`-pure: no DOM/Three imports, no rng, no clock.

import type { PoolCapacity } from './bag_pools';
import { addStacked, countFit } from './bags';
import { type MoveResult, moveBetweenContainers } from './bank';
import type { GuildBankDeltaDeficit, GuildBankOpDelta, GuildBankState } from './guild_bank';
import {
  applyGuildMaterialMove,
  guildMaterialMoveFor,
  revertGuildMaterialMove,
} from './guild_bank_material';
import { GUILD_LEVEL_MIN, guildVaultCapacityForLevel } from './guild_level';
import { isMaterialItemId } from './material_ids';
import type { MaterialComposition } from './material_sources';
import { type MaterialStackSlot, takeMaterialStack } from './material_stack';
import { stackProvenanceItemIds } from './stack_provenance_ids';
import type { InvSlot } from './types';
import { appliedVaultRowAdd, planVaultRowAdd } from './vault_slot_ops';

/** RETIRED: the copper price of each vault rung the treasury used to buy (20g,
 *  25g, 30g, 40g, 50g, 65g, 80g, 90g, 200g, 400g). The vault now grows with
 *  the guild level (guild_level.ts guildVaultCapacityForLevel), so nothing
 *  charges this; it stays only so an old buy_vault_rung escrow delta and
 *  ledger row still replay and audit (bank_audit.mjs keeps its own copy). */
export const GUILD_VAULT_RUNG_PRICES: readonly number[] = [
  200_000, 250_000, 300_000, 400_000, 500_000, 650_000, 800_000, 900_000, 2_000_000, 4_000_000,
];

/** The largest book a DEPOSIT may leave behind, in UTF-8 JSON bytes: 75% of
 *  the row bound (1,572,864 bytes, server/guild_bank_state.ts), which refuses
 *  the SAVE and would roll the depositor back; this refuses the deposit first,
 *  with room for the spaces Postgres adds when it measures jsonb as text. */
export const GUILD_BOOK_DEPOSIT_MAX_BYTES = 1_179_648;

/** How many units of each material this book's vault holds, from its stamped
 *  guild level alone (an unstamped book reads as level 1: 0, withdraw-only). */
export function guildVaultCapacity(book: Pick<GuildBankState, 'level'>): number {
  return guildVaultCapacityForLevel(book.level ?? GUILD_LEVEL_MIN);
}

/** RETIRED: the price of the next paid rung, read only by the replay of an old
 *  buy_vault_rung delta. Null once every rung is bought. */
export function guildVaultNextRungPrice(book: Pick<GuildBankState, 'vaultRungs'>): number | null {
  return GUILD_VAULT_RUNG_PRICES[book.vaultRungs] ?? null;
}

/** Units of one material the vault can still take. 0 for anything else. */
export function guildVaultRoom(
  book: Pick<GuildBankState, 'vault' | 'level'>,
  itemId: string,
): number {
  if (!isMaterialItemId(itemId)) return 0;
  let held = 0;
  for (const row of book.vault) if (row.itemId === itemId) held += row.count;
  return Math.max(0, guildVaultCapacity(book) - held);
}

/** Clamp a persisted (RETIRED) rung count onto the old ladder. The count no
 *  longer sizes anything; it stays the witness an old buy_vault_rung delta
 *  compare-and-swaps on. */
export function sanitizeGuildVaultRungs(raw: unknown): number {
  return Math.max(0, Math.min(GUILD_VAULT_RUNG_PRICES.length, Math.floor(Number(raw)) || 0));
}

/** Split loaded vault rows: a row stays only while it is a material the guild
 *  bank still lets through. Anything else moves to the ordinary slots, where
 *  the operator purge can reach it, so a later content change can never strand
 *  a row in the vault and block a disband forever. Nothing is destroyed. */
export function routeLoadedVaultRows(
  rows: readonly InvSlot[],
  inventory: InvSlot[],
  movable: (slot: InvSlot) => boolean,
): InvSlot[] {
  const vault: InvSlot[] = [];
  for (const row of rows) {
    if (isMaterialItemId(row.itemId) && movable(row)) vault.push(row);
    else inventory.push(row);
  }
  return vault;
}

function utf8Length(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    // A surrogate pair is 4 bytes over two code units, so each half counts 2.
    bytes += code < 0x80 ? 1 : code < 0x800 || (code >= 0xd800 && code <= 0xdfff) ? 2 : 3;
  }
  return bytes;
}

/** Bytes deposits may still add to this book. Serializes the whole book. */
export function guildBookDepositBudget(book: GuildBankState): number {
  return GUILD_BOOK_DEPOSIT_MAX_BYTES - utf8Length(JSON.stringify(book));
}

/** What one deposit of this slot may cost. Counted twice, since a deposit may
 *  open one row in each store, so it errs toward refusing a little early. */
export function guildDepositBytes(incoming: InvSlot): number {
  return 2 * utf8Length(JSON.stringify(incoming));
}

/** Whether taking this carried slot could push the saved book past the bound. */
export function guildBookTooLargeFor(book: GuildBankState, incoming: InvSlot): boolean {
  return guildDepositBytes(incoming) > guildBookDepositBudget(book);
}

/** The vault with one more stack folded in, as a new array. Null when the
 *  shared material model cannot read the stack or a row it would join. */
function vaultRowsWith(
  rows: readonly InvSlot[],
  incoming: MaterialStackSlot,
): readonly InvSlot[] | null {
  const plan = planVaultRowAdd(rows, incoming, stackProvenanceItemIds());
  return plan === null ? null : appliedVaultRowAdd(rows, plan);
}

/** Move a carried stack into the book: the vault up to the material's limit,
 *  the rest into the ordinary slots. All or nothing across both stores. */
export function depositIntoGuildBook(
  source: InvSlot[],
  slotIndex: number,
  count: number | undefined,
  book: GuildBankState,
  pools: PoolCapacity,
  selectedSources?: MaterialComposition,
): MoveResult {
  const slot = source[slotIndex];
  const room = guildVaultRoom(book, slot.itemId);
  if (room === 0) {
    return moveBetweenContainers(source, slotIndex, count, book.inventory, pools, selectedSources);
  }
  const ids = stackProvenanceItemIds();
  const take = takeMaterialStack(slot, count ?? slot.count, ids, selectedSources);
  if (!take.ok) return { moved: 0, refusal: 'invalid' };
  const incoming = take.value.taken;
  const split = takeMaterialStack(incoming, Math.min(room, incoming.count), ids);
  if (!split.ok) return { moved: 0, refusal: 'invalid' };
  const vault = vaultRowsWith(book.vault, split.value.taken);
  if (vault === null) return { moved: 0, refusal: 'invalid' };
  const rest = split.value.remaining;
  if (rest !== null) {
    const { itemId, instance, craftedRecipeId, materialSources } = rest;
    const fit = countFit(
      book.inventory,
      pools,
      itemId,
      rest.count,
      instance,
      craftedRecipeId,
      materialSources,
    );
    if (fit < rest.count) return { moved: 0, refusal: 'no_fit', noFitCause: 'space' };
    // The one step that can raise, so it runs before anything else is written.
    addStacked(book.inventory, itemId, rest.count, instance, craftedRecipeId, materialSources);
  }
  book.vault = vault;
  if (take.value.remaining) source[slotIndex] = take.value.remaining;
  else source.splice(slotIndex, 1);
  return { moved: incoming.count };
}

// ---------------------------------------------------------------------------
// The escrow replay pair
// ---------------------------------------------------------------------------

export type GuildVaultItemOp = 'vault_deposit' | 'vault_withdraw';
export type GuildVaultOp = GuildVaultItemOp | 'buy_vault_rung';

export function isGuildVaultItemOp(op: string): op is GuildVaultItemOp {
  return op === 'vault_deposit' || op === 'vault_withdraw';
}

export function isGuildVaultOp(op: string): op is GuildVaultOp {
  return isGuildVaultItemOp(op) || op === 'buy_vault_rung';
}

/** A vault item delta read as the slot op it mirrors, so the netting and the
 *  settle gate can run the one slot-op rule over the vault's own deltas. */
export function vaultDeltaAsSlotDelta(d: GuildBankOpDelta): GuildBankOpDelta {
  return { ...d, op: d.op === 'vault_deposit' ? 'deposit' : 'withdraw' };
}

/** The inverse of vaultDeltaAsSlotDelta. */
export function slotDeltaAsVaultDelta(d: GuildBankOpDelta): GuildBankOpDelta {
  return { ...d, op: d.op === 'deposit' ? 'vault_deposit' : 'vault_withdraw' };
}

function deficit(
  d: GuildBankOpDelta,
  kind: GuildBankDeltaDeficit['kind'],
  shortfall: number,
): GuildBankDeltaDeficit {
  return { kind, op: d.op, itemId: d.itemId, shortfall, copperDelta: d.copperDelta };
}

/** The vault's grant arm for a replayed move: one row per identity, whatever
 *  the item's bag stack size. Raises like addStacked on an unreadable row. */
function grantVaultRow(rows: InvSlot[], incoming: MaterialStackSlot): void {
  const next = vaultRowsWith(rows, incoming);
  if (next === null) throw new Error('guild vault row could not be read');
  rows.splice(0, rows.length, ...next);
}

/** Replay ONE vault delta forward. Null when it landed, else the deficit (the
 *  book is untouched by this delta). `treasuryCap` is passed in so this module
 *  keeps a type-only edge to guild_bank.ts. */
export function applyGuildVaultDelta(
  book: GuildBankState,
  d: GuildBankOpDelta,
  treasuryCap: number,
): GuildBankDeltaDeficit | null {
  if (d.op === 'buy_vault_rung') {
    if (d.vaultRung !== book.vaultRungs || guildVaultNextRungPrice(book) === null) {
      return deficit(d, 'vault_conflict', 1);
    }
    // Only an opened bank can unlock the vault, in durable truth too.
    if (book.purchasedSlots <= 0) return deficit(d, 'ladder_behind', 1);
    const next = book.treasury + d.copperDelta;
    if (next < 0) return deficit(d, 'treasury_underflow', -next);
    if (next > treasuryCap) return deficit(d, 'treasury_overflow', next - treasuryCap);
    book.treasury = next;
    book.vaultRungs += 1;
    return null;
  }
  const ids = stackProvenanceItemIds();
  const move = guildMaterialMoveFor(vaultDeltaAsSlotDelta(d), ids);
  const units = Math.max(1, Math.floor(Number(d.count)) || 0);
  if (!move.ok || move.value === null) return deficit(d, 'source_unreadable', units);
  const rows = [...book.vault];
  const applied = applyGuildMaterialMove(rows, move.value, ids, grantVaultRow);
  if (!applied.ok) {
    return applied.reason === 'missing'
      ? deficit(d, 'missing_items', applied.shortfall)
      : deficit(d, 'source_unreadable', units);
  }
  book.vault = rows;
  return null;
}

/** Undo ONE vault delta. Clamps rather than throws, and a rung is undone only
 *  while the book still stands exactly where this delta left it. */
export function revertGuildVaultDelta(
  book: GuildBankState,
  d: GuildBankOpDelta,
  treasuryCap: number,
): void {
  if (d.op === 'buy_vault_rung') {
    if (typeof d.vaultRung !== 'number' || book.vaultRungs !== d.vaultRung + 1) return;
    book.vaultRungs = d.vaultRung;
    book.treasury = Math.max(0, Math.min(treasuryCap, book.treasury - d.copperDelta));
    return;
  }
  const ids = stackProvenanceItemIds();
  const move = guildMaterialMoveFor(vaultDeltaAsSlotDelta(d), ids);
  if (!move.ok || move.value === null) return;
  const rows = [...book.vault];
  revertGuildMaterialMove(rows, move.value, ids, grantVaultRow);
  book.vault = rows;
}
