// The Riftforged Band Forge (docs/design/riftforged-band.md "Building the
// band", "Ranking up", "Forge operations"): forge the band from a Rift Core
// and a Band Frame, insert and remove gems, rank the band up, transmute gems,
// and buy transmute patterns from the Riftwright. Plus the bag-use arm that
// teaches a transmute pattern (items.ts useItem calls learnRiftTransmutePattern).
//
// Mirrors the legacy forge pair (progression.ts upgradeRiftItem /
// socketRiftGem): the dead gate, the resolve and the place gate are returned
// single-surface refusals; every later refusal and every success emits one
// riftBandForgeResult event, and a success also logs one English line the
// client re-localizes (src/ui/sim_i18n.ts, the sim.rift.band* rules).
//
// Every operation checks its whole cost (items, essence, bag room) BEFORE it
// mutates anything, so a refusal never spends. Draws no rng.

import { bagPools, canGrantCopies, removeStacked } from '../bags';
import { RIFT_ESSENCE_ITEM_ID } from '../content/rift/items';
import { ITEMS } from '../data';
import { refusedWhileDead } from '../dead_gate';
import { consumeSelectedInventorySlot, selectedInventorySlot } from '../item_copy_ref';
import { recordTrackedChange, recordTrackedConsumed } from '../item_tracking';
import { playerHoldsQuestItem } from '../quests/quest_item_presence';
import type { PlayerMeta } from '../sim';
import type { SimContext } from '../sim_context';
import type { InvSlot, ItemInstancePayload } from '../types';
import { compareBandFrames, replaceBandFrame } from './band_frame';
import { BAND_RECOVERY_COST, RIFT_CORE_IDS } from './band_quest_data';
import { bandForgeRank, canRankUpBand, recordBandForged } from './band_quests';
import { nearRiftForge, RIFT_FORGE_TOO_FAR_TEXT } from './forge_gate';
import {
  BAND_OF_TRANSCENDENCE_NAME,
  BAND_REFRAME_FEE,
  BEZEL_CLASP_ITEM_ID,
  nextRiftBandRank,
  RELEASING_SIGIL_ITEM_ID,
  RIFT_GEM_COLOURS,
  RIFT_GEM_REMOVAL_FEE,
  RIFT_GEM_SOCKET_FEE,
  RIFT_GEM_TRANSMUTE_FEE,
  RIFT_SETTING_ITEM_IDS,
  RIFT_TRANSMUTE_PATTERN_PRICE,
  RIFTFORGED_BAND_FRAME_ITEM_ID,
  RIFTFORGED_BAND_ITEM_ID,
  RIFTFORGED_BAND_SOCKETS,
  type RiftGemColour,
  riftBandAcceptsGemRank,
  riftGemDef,
  riftTransmuteKnownKey,
  riftTransmutePatternItemId,
  riftTransmuteResult,
} from './riftforged_band';
import { recordBandDeeds } from './riftforged_deeds';
import type {
  RiftBandForgeOp,
  RiftBandForgeReason,
  RiftBandForgeRequest,
  RiftBandForgeResult,
} from './riftforged_forge_types';
import { createRiftforgedBandInstance, rebuildRiftforgedBandStats } from './riftforged_instance';

/** The colour of the success log lines, the legacy forge's. */
const FORGE_LOG_COLOR = '#c9f';

function itemName(itemId: string): string {
  return ITEMS[itemId]?.name ?? itemId;
}

function isGemColour(colour: unknown): colour is RiftGemColour {
  return typeof colour === 'string' && (RIFT_GEM_COLOURS as readonly string[]).includes(colour);
}

function isSocketIndex(socket: unknown): socket is number {
  return (
    typeof socket === 'number' &&
    Number.isInteger(socket) &&
    socket >= 0 &&
    socket < RIFTFORGED_BAND_SOCKETS.length
  );
}

/** The band the forge works on: the NEWEST bag copy carrying a band record
 *  (one band per character, so in practice the only one). Worn, banked or
 *  mailed bands are out of reach: the forge needs the band in the bags. */
function bandSlot(meta: PlayerMeta): InvSlot | null {
  for (let i = meta.inventory.length - 1; i >= 0; i--) {
    const slot = meta.inventory[i];
    if (slot.itemId === RIFTFORGED_BAND_ITEM_ID && slot.instance?.riftBand) return slot;
  }
  return null;
}

/** Whether `grant` fits once `removals` have left the bags: a scratch copy of
 *  the inventory takes the removals exactly as the live consume will (an
 *  indexed copy by its cell, the rest through removeStacked, which mirrors
 *  ctx.removeItem's walk), then asks the shared capacity check. */
function fitsAfter(
  meta: PlayerMeta,
  removals: readonly { itemId: string; count: number; index?: number }[],
  grant: { itemId: string; instance?: ItemInstancePayload },
): boolean {
  const scratch = meta.inventory.map((s) => ({ ...s }));
  for (const r of removals) {
    if (r.index === undefined) continue;
    const cell = scratch[r.index];
    if (!cell) continue;
    cell.count -= r.count;
    if (cell.count <= 0) scratch.splice(r.index, 1);
  }
  for (const r of removals) if (r.index === undefined) removeStacked(scratch, r.itemId, r.count);
  return canGrantCopies(scratch, bagPools(meta.bags), grant.itemId, 1, grant.instance);
}

function emitBandResult(
  ctx: SimContext,
  pid: number,
  result: RiftBandForgeResult,
): RiftBandForgeResult {
  ctx.emit({ type: 'riftBandForgeResult', pid, ...result });
  return result;
}

function refused(
  ctx: SimContext,
  pid: number,
  op: RiftBandForgeOp,
  reason: RiftBandForgeReason,
): RiftBandForgeResult {
  return emitBandResult(ctx, pid, { ok: false, op, reason });
}

/** The band changed in place: its ledger lineage row and the self-snapshot
 *  revision, as the legacy forge does after an upgrade or socket. */
function bandChanged(ctx: SimContext, meta: PlayerMeta, slot: InvSlot, detail: string): void {
  if (slot.instance) rebuildRiftforgedBandStats(slot.instance);
  recordBandDeeds(ctx, meta, slot.instance?.riftBand);
  recordTrackedChange(ctx, meta, slot.itemId, slot.instance, 'modify', 'riftBandForge', detail);
  meta.wireRev++;
}

function forgeBand(
  ctx: SimContext,
  meta: PlayerMeta,
  frameSlot: number | undefined,
): RiftBandForgeResult {
  const pid = meta.entityId;
  if (playerHoldsQuestItem(ctx, meta, RIFTFORGED_BAND_ITEM_ID))
    return refused(ctx, pid, 'forge', 'has_band');
  const rank = bandForgeRank(meta);
  if (!rank) return refused(ctx, pid, 'forge', 'no_core');
  const coreId = RIFT_CORE_IDS[rank];
  const cost = meta.highestBandRank ? BAND_RECOVERY_COST[rank] : 0;
  if (ctx.countItem(coreId, pid) < 1) return refused(ctx, pid, 'forge', 'no_core');
  if (ctx.countItem(RIFT_ESSENCE_ITEM_ID, pid) < cost)
    return refused(ctx, pid, 'forge', 'insufficient_essence');
  let frameIndex = -1;
  if (frameSlot !== undefined) {
    const frame = selectedInventorySlot(meta.inventory, RIFTFORGED_BAND_FRAME_ITEM_ID, frameSlot);
    if (frame && !frame.instance?.locked) frameIndex = frameSlot;
  } else {
    for (let i = meta.inventory.length - 1; i >= 0; i--) {
      const s = meta.inventory[i];
      if (s.itemId === RIFTFORGED_BAND_FRAME_ITEM_ID && s.count > 0 && !s.instance?.locked) {
        frameIndex = i;
        break;
      }
    }
  }
  if (frameIndex < 0) return refused(ctx, pid, 'forge', 'no_frame');
  const band = createRiftforgedBandInstance(pid, meta.inventory[frameIndex].instance);
  if (band.riftBand) band.riftBand.rank = rank;
  rebuildRiftforgedBandStats(band);
  const fits = fitsAfter(
    meta,
    [
      { itemId: RIFTFORGED_BAND_FRAME_ITEM_ID, count: 1, index: frameIndex },
      { itemId: coreId, count: 1 },
      ...(cost ? [{ itemId: RIFT_ESSENCE_ITEM_ID, count: cost }] : []),
    ],
    { itemId: RIFTFORGED_BAND_ITEM_ID, instance: band },
  );
  if (!fits) return refused(ctx, pid, 'forge', 'bags_full');
  // The Frame leaves by its cell first (the index is only valid before the
  // Core's removal can shift the array), then the Core through the hub.
  spendFrame(ctx, meta, frameIndex);
  if (cost) ctx.removeItem(RIFT_ESSENCE_ITEM_ID, cost, pid);
  const core = ctx.removeItem(coreId, 1, pid);
  recordTrackedConsumed(ctx, meta, coreId, core, 'riftBandForge');
  ctx.addItemInstance(RIFTFORGED_BAND_ITEM_ID, band, pid, 1, { callerLogs: true });
  recordBandForged(ctx, meta, rank);
  recordBandDeeds(ctx, meta, band.riftBand);
  meta.wireRev++;
  const name = rank === 'S' ? BAND_OF_TRANSCENDENCE_NAME : itemName(RIFTFORGED_BAND_ITEM_ID);
  ctx.emit({ type: 'log', text: `Rift band forged: ${name}.`, color: FORGE_LOG_COLOR, pid });
  return emitBandResult(ctx, pid, {
    ok: true,
    op: 'forge',
    rank,
    ...(cost ? { essenceSpent: cost } : {}),
  });
}

function spendFrame(ctx: SimContext, meta: PlayerMeta, frameIndex: number) {
  const frame = consumeSelectedInventorySlot(
    meta.inventory,
    RIFTFORGED_BAND_FRAME_ITEM_ID,
    frameIndex,
  );
  ctx.onInventoryChangedForQuests(meta);
  recordTrackedConsumed(
    ctx,
    meta,
    RIFTFORGED_BAND_FRAME_ITEM_ID,
    [frame?.instance],
    'riftBandForge',
  );
}

function reframeBand(
  ctx: SimContext,
  meta: PlayerMeta,
  req: Extract<RiftBandForgeRequest, { op: 'reframe' }>,
): RiftBandForgeResult {
  const pid = meta.entityId;
  const slot = bandSlot(meta);
  const copy = slot?.instance;
  if (!slot || !copy?.riftBand) return refused(ctx, pid, 'reframe', 'no_band');
  const frame = selectedInventorySlot(meta.inventory, RIFTFORGED_BAND_FRAME_ITEM_ID, req.frameSlot);
  if (!frame || frame.instance?.locked) return refused(ctx, pid, 'reframe', 'no_frame');
  if (compareBandFrames(copy, frame.instance).preview !== req.preview)
    return refused(ctx, pid, 'reframe', 'invalid');
  if (ctx.countItem(RIFT_ESSENCE_ITEM_ID, pid) < BAND_REFRAME_FEE)
    return refused(ctx, pid, 'reframe', 'insufficient_essence');
  spendFrame(ctx, meta, req.frameSlot);
  ctx.removeItem(RIFT_ESSENCE_ITEM_ID, BAND_REFRAME_FEE, pid);
  replaceBandFrame(copy, frame.instance);
  bandChanged(ctx, meta, slot, 'replace frame');
  return emitBandResult(ctx, pid, {
    ok: true,
    op: 'reframe',
    rank: copy.riftBand.rank,
    essenceSpent: BAND_REFRAME_FEE,
  });
}

function insertGem(
  ctx: SimContext,
  meta: PlayerMeta,
  socket: unknown,
  gemId: unknown,
): RiftBandForgeResult {
  const pid = meta.entityId;
  const gem = typeof gemId === 'string' ? riftGemDef(gemId) : undefined;
  if (!isSocketIndex(socket) || !gem) return refused(ctx, pid, 'insert', 'invalid');
  const slot = bandSlot(meta);
  const band = slot?.instance?.riftBand;
  if (!slot || !band) return refused(ctx, pid, 'insert', 'no_band');
  if (band.gems[socket]) return refused(ctx, pid, 'insert', 'socket_full');
  if (gem.kind !== RIFTFORGED_BAND_SOCKETS[socket])
    return refused(ctx, pid, 'insert', 'wrong_socket');
  if (!riftBandAcceptsGemRank(band.rank, gem.rank))
    return refused(ctx, pid, 'insert', 'gem_rank_cap');
  if (ctx.countItem(gem.id, pid) < 1) return refused(ctx, pid, 'insert', 'no_gem');
  if (ctx.countItem(BEZEL_CLASP_ITEM_ID, pid) < 1) return refused(ctx, pid, 'insert', 'no_clasp');
  const fee = RIFT_GEM_SOCKET_FEE[gem.rank];
  if (ctx.countItem(RIFT_ESSENCE_ITEM_ID, pid) < fee)
    return refused(ctx, pid, 'insert', 'insufficient_essence');
  ctx.removeItem(gem.id, 1, pid);
  ctx.removeItem(BEZEL_CLASP_ITEM_ID, 1, pid);
  ctx.removeItem(RIFT_ESSENCE_ITEM_ID, fee, pid);
  band.gems[socket] = gem.id;
  bandChanged(ctx, meta, slot, `insert ${socket} ${gem.id}`);
  const name = band.rank === 'S' ? BAND_OF_TRANSCENDENCE_NAME : itemName(RIFTFORGED_BAND_ITEM_ID);
  const gemName = itemName(gem.id);
  ctx.emit({
    type: 'log',
    text: `Rift gem inserted into ${name}: ${gemName}.`,
    color: FORGE_LOG_COLOR,
    pid,
  });
  return emitBandResult(ctx, pid, {
    ok: true,
    op: 'insert',
    gemId: gem.id,
    essenceSpent: fee,
    rank: band.rank,
  });
}

function removeGem(ctx: SimContext, meta: PlayerMeta, socket: unknown): RiftBandForgeResult {
  const pid = meta.entityId;
  if (!isSocketIndex(socket)) return refused(ctx, pid, 'remove', 'invalid');
  const slot = bandSlot(meta);
  const band = slot?.instance?.riftBand;
  if (!slot || !band) return refused(ctx, pid, 'remove', 'no_band');
  const gemId = band.gems[socket];
  const gem = gemId ? riftGemDef(gemId) : undefined;
  // A socket holding an id the gem table does not know cannot be on a
  // sanitized band (the loader empties it); refuse rather than price it.
  if (!gemId || !gem) return refused(ctx, pid, 'remove', 'socket_empty');
  if (ctx.countItem(RELEASING_SIGIL_ITEM_ID, pid) < 1)
    return refused(ctx, pid, 'remove', 'no_sigil');
  const fee = RIFT_GEM_REMOVAL_FEE[gem.rank];
  if (ctx.countItem(RIFT_ESSENCE_ITEM_ID, pid) < fee)
    return refused(ctx, pid, 'remove', 'insufficient_essence');
  const fits = fitsAfter(
    meta,
    [
      { itemId: RELEASING_SIGIL_ITEM_ID, count: 1 },
      { itemId: RIFT_ESSENCE_ITEM_ID, count: fee },
    ],
    { itemId: gemId },
  );
  if (!fits) return refused(ctx, pid, 'remove', 'bags_full');
  ctx.removeItem(RELEASING_SIGIL_ITEM_ID, 1, pid);
  if (fee) ctx.removeItem(RIFT_ESSENCE_ITEM_ID, fee, pid);
  band.gems[socket] = null;
  // The gem was the player's before it was socketed: a relocation, never a
  // fresh obtain (InventoryGrantOptions.movement).
  ctx.addItem(gemId, 1, pid, { movement: true });
  bandChanged(ctx, meta, slot, `remove ${socket} ${gemId}`);
  const name = band.rank === 'S' ? BAND_OF_TRANSCENDENCE_NAME : itemName(RIFTFORGED_BAND_ITEM_ID);
  const gemName = itemName(gemId);
  ctx.emit({
    type: 'log',
    text: `Rift gem removed from ${name}: ${gemName}.`,
    color: FORGE_LOG_COLOR,
    pid,
  });
  return emitBandResult(ctx, pid, {
    ok: true,
    op: 'remove',
    gemId,
    essenceSpent: fee,
    rank: band.rank,
  });
}

function rankUpBand(ctx: SimContext, meta: PlayerMeta): RiftBandForgeResult {
  const pid = meta.entityId;
  const slot = bandSlot(meta);
  const band = slot?.instance?.riftBand;
  if (!slot || !band) return refused(ctx, pid, 'rankUp', 'no_band');
  const next = nextRiftBandRank(band.rank);
  if (!next || next === 'C') return refused(ctx, pid, 'rankUp', 'max_rank');
  const setting = RIFT_SETTING_ITEM_IDS[next];
  if (ctx.countItem(setting, pid) < 1) return refused(ctx, pid, 'rankUp', 'no_setting');
  const coreId = RIFT_CORE_IDS[next];
  if (!canRankUpBand(meta, next) || ctx.countItem(coreId, pid) < 1)
    return refused(ctx, pid, 'rankUp', 'no_core');
  const core = ctx.removeItem(coreId, 1, pid);
  recordTrackedConsumed(ctx, meta, coreId, core, 'riftBandForge');
  ctx.removeItem(setting, 1, pid);
  // A rank-up keeps every socketed gem: the cap only ever rises.
  band.rank = next;
  recordBandForged(ctx, meta, next);
  bandChanged(ctx, meta, slot, `rank ${next}`);
  const name = band.rank === 'S' ? BAND_OF_TRANSCENDENCE_NAME : itemName(RIFTFORGED_BAND_ITEM_ID);
  ctx.emit({
    type: 'log',
    text: `Rift band ranked up: ${name} is now rank ${next}.`,
    color: FORGE_LOG_COLOR,
    pid,
  });
  return emitBandResult(ctx, pid, { ok: true, op: 'rankUp', rank: next });
}

function transmuteGem(
  ctx: SimContext,
  meta: PlayerMeta,
  gemId: unknown,
  colour: unknown,
): RiftBandForgeResult {
  const pid = meta.entityId;
  if (!isGemColour(colour) || typeof gemId !== 'string')
    return refused(ctx, pid, 'transmute', 'invalid');
  const out = riftTransmuteResult(gemId, colour);
  const gem = riftGemDef(gemId);
  if (!out || !gem) return refused(ctx, pid, 'transmute', 'bad_transmute');
  // A learned pattern works forever: Jewelcrafting gates the learn only
  // (learnRiftTransmutePattern), never the transmute itself.
  if (!meta.knownRecipes.has(riftTransmuteKnownKey(colour)))
    return refused(ctx, pid, 'transmute', 'pattern_unknown');
  if (ctx.countItem(gem.id, pid) < 1) return refused(ctx, pid, 'transmute', 'no_gem');
  const fee = RIFT_GEM_TRANSMUTE_FEE[gem.rank];
  if (ctx.countItem(RIFT_ESSENCE_ITEM_ID, pid) < fee)
    return refused(ctx, pid, 'transmute', 'insufficient_essence');
  const fits = fitsAfter(
    meta,
    [
      { itemId: gem.id, count: 1 },
      { itemId: RIFT_ESSENCE_ITEM_ID, count: fee },
    ],
    { itemId: out },
  );
  if (!fits) return refused(ctx, pid, 'transmute', 'bags_full');
  ctx.removeItem(gem.id, 1, pid);
  ctx.removeItem(RIFT_ESSENCE_ITEM_ID, fee, pid);
  ctx.addItem(out, 1, pid, { callerLogs: true });
  meta.wireRev++;
  const inName = itemName(gem.id);
  const outName = itemName(out);
  ctx.emit({
    type: 'log',
    text: `Rift gem transmuted: ${inName} into ${outName}.`,
    color: FORGE_LOG_COLOR,
    pid,
  });
  return emitBandResult(ctx, pid, {
    ok: true,
    op: 'transmute',
    gemId: gem.id,
    resultItemId: out,
    essenceSpent: fee,
  });
}

function buyTransmutePattern(
  ctx: SimContext,
  meta: PlayerMeta,
  colour: unknown,
): RiftBandForgeResult {
  const pid = meta.entityId;
  if (!isGemColour(colour)) return refused(ctx, pid, 'buyPattern', 'invalid');
  const pattern = riftTransmutePatternItemId(colour);
  const price = RIFT_TRANSMUTE_PATTERN_PRICE;
  if (ctx.countItem(RIFT_ESSENCE_ITEM_ID, pid) < price)
    return refused(ctx, pid, 'buyPattern', 'insufficient_essence');
  if (!fitsAfter(meta, [{ itemId: RIFT_ESSENCE_ITEM_ID, count: price }], { itemId: pattern }))
    return refused(ctx, pid, 'buyPattern', 'bags_full');
  ctx.removeItem(RIFT_ESSENCE_ITEM_ID, price, pid);
  ctx.addItem(pattern, 1, pid, { callerLogs: true, source: 'riftwright' });
  meta.wireRev++;
  const patternName = itemName(pattern);
  ctx.emit({
    type: 'log',
    text: `Rift pattern purchased: ${patternName}.`,
    color: FORGE_LOG_COLOR,
    pid,
  });
  return emitBandResult(ctx, pid, {
    ok: true,
    op: 'buyPattern',
    resultItemId: pattern,
    essenceSpent: price,
  });
}

/** Run one Riftforged Band Forge operation for `pid` (the primary player
 *  offline). The request is untrusted (it rides the wire): every field is
 *  re-validated here, and an unknown op answers 'invalid'. */
export function riftBandForge(
  ctx: SimContext,
  req: RiftBandForgeRequest,
  pid?: number,
): RiftBandForgeResult {
  const op = req.op;
  // Dead gate and place gate, matching the legacy forge: single-surface
  // refusals (the shared error line), never a result event.
  if (refusedWhileDead(ctx, pid)) return { ok: false, op, reason: 'dead' };
  const r = ctx.resolve(pid);
  if (!r) return { ok: false, op, reason: 'not_found' };
  if (!nearRiftForge(ctx, r.e)) {
    ctx.error(r.meta.entityId, RIFT_FORGE_TOO_FAR_TEXT);
    return { ok: false, op, reason: 'too_far' };
  }
  const meta = r.meta;
  switch (req.op) {
    case 'forge':
      return forgeBand(ctx, meta, Number.isInteger(req.frameSlot) ? req.frameSlot : undefined);
    case 'reframe':
      return reframeBand(ctx, meta, req);
    case 'insert':
      return insertGem(ctx, meta, req.socket, req.gemId);
    case 'remove':
      return removeGem(ctx, meta, req.socket);
    case 'rankUp':
      return rankUpBand(ctx, meta);
    case 'transmute':
      return transmuteGem(ctx, meta, req.gemId, req.colour);
    case 'buyPattern':
      return buyTransmutePattern(ctx, meta, req.colour);
    default: {
      const unknownOp: never = req;
      void unknownOp;
      return refused(ctx, meta.entityId, op, 'invalid');
    }
  }
}

/** The bag-use arm of a transmute pattern (items.ts useItem, an item whose
 *  def carries teachesRiftTransmute). Refusals never consume; a learn spends
 *  exactly the used copy through `consume` (useItem's consumeOneUnit, which
 *  honors the clicked slot). */
export function learnRiftTransmutePattern(
  ctx: SimContext,
  meta: PlayerMeta,
  itemId: string,
  colour: string,
  consume: () => ItemInstancePayload | undefined,
): void {
  if (!isGemColour(colour)) return;
  if ((meta.craftSkills.jewelcrafting ?? 0) <= 0) {
    ctx.error(meta.entityId, 'You have not practiced that profession.');
    return;
  }
  const key = riftTransmuteKnownKey(colour);
  if (meta.knownRecipes.has(key)) {
    ctx.error(meta.entityId, 'You already know that recipe.');
    return;
  }
  meta.knownRecipes.add(key);
  const spent = consume();
  recordTrackedConsumed(ctx, meta, itemId, [spent], 'pattern', key);
  meta.wireRev++;
  const patternName = itemName(itemId);
  ctx.emit({
    type: 'log',
    text: `Rift transmute pattern learned: ${patternName}.`,
    color: FORGE_LOG_COLOR,
    pid: meta.entityId,
  });
}
