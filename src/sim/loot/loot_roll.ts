// Loot distribution core, extracted from the Sim monolith (L1).
//
// This module owns the loot-distribution layer: party-loot strategy resolution,
// the per-entry loot roller (rollLoot), the copper split (looter-takes-all vs
// fair-split), and the need-greed roll lifecycle (start/award/resolve/return),
// plus the corpse-loot helpers the interaction handler calls (lootSlotVisibleTo,
// pruneCorpseLoot). It sits downstream of C1 (combat/damage.ts), whose handleDeath
// drives rollLoot through ctx.rollLoot.
//
// PRIME DIRECTIVE: this is a MOVE, not a rewrite. Every function below is the former
// `Sim` method verbatim, with `this.X` rewritten to `ctx.X` (the SimContext seam) or
// to a sibling function in this module. Statement order, branch order, and the
// in-place mutation (the refactor's immutability waiver) are preserved exactly so the
// parity gate's full-state trace AND rng draw-order log stay byte-identical.
//
// That directive governs the EXTRACTION, not the file forever: behavior fixes have
// landed here since, each argued at its own site against its own issue (the corpse
// grace-vs-fast arm in pruneCorpseLoot is the one to read first, #1141 then #2513).
// Read a "verbatim" claim as "verbatim as of the move", and check `git log` before
// treating any line below as untouched since.
//
// Authored drop selection and distribution retain their relative draw order.
// Quality adds draws after the completed ordinary/Heroic selection, so the current
// drop identities stay unchanged while the subsequent shared stream advances:
//  - producer (rollLoot): per template.loot entry, in array order -- exactly ONE
//    ctx.rng.next() per rollGroup (partitioned across the group), then for non-group
//    entries ctx.rng.chance(entry.chance) and, if entry.copper, ctx.rng.int(...).
//    The class-lock gate (class_locked_drop.ts) reweights a group or drops a won row
//    AFTER its draw, so the eligible classes never change THIS phase's draws. A
//    withheld gear copy does skip its later quality draws (none today: the only
//    locked drops are the non-equipment Crucible sigils).
//    A `normalOnly` entry draws NOTHING on a heroic claim (loot_difficulty_gate.ts):
//    the normal trace is unchanged, the heroic trace simply omits those draws.
//    A Rift Essence entry inside a ranked rift run draws its one chance at the
//    rank's price (rift/rift_essence_drop.ts); the roll-site draw count never
//    changes, though a changed hit changes the corpse's item count and so the
//    downstream need/greed draws.
//  - quality: one tier draw per eligible copy, then enhanced allocation draws.
//  - consumer: tryAwardCopperByFairSplit's Fisher-Yates ctx.rng.int(i, len-1) on the
//    remainder, and submitLootRoll's ctx.rng.int(1, 100) for need/greed (null for pass).
//
// `src/sim`-pure: no DOM/Three/render/ui/game/net imports, no Math.random/Date.now
// (enforced by tests/architecture.test.ts).

import { bagPools, canGrantItemInstance } from '../bags';
import { HEROIC_BOSS_LOOT } from '../content/heroic_loot';
import { ITEMS, MOBS, QUESTS } from '../data';
import { formatMoney } from '../format_money';
import { publicInstanceView } from '../item_instance_transfer';
import { effectiveMasterLooter, meetsMasterThreshold } from '../loot_master';
import { corpseKeepsBody } from '../mob/boss_corpse_sink';
import { isHarvestableCorpse } from '../professions/gathering';
import { isRiftEssenceEntry, riftRankedEssenceChances } from '../rift/rift_essence_drop';
import type { PlayerMeta } from '../sim';
import type { SimContext } from '../sim_context';
import type {
  CurrencyLootStrategy,
  Entity,
  ItemDef,
  ItemInstancePayload,
  ItemLootStrategy,
  LootEntry,
  LootRollChoice,
  LootRollGroupStatus,
  LootRollPrompt,
  LootSlot,
  LootStrategies,
  MasterLootPrompt,
  MasterLootThreshold,
} from '../types';
import { cloneItemInstancePayload, dist2d, PARTY_XP_RANGE } from '../types';
import { grantAwardedLootItem, grantOrHoldAwardedLoot, mobLootSource } from './awarded_loot_hold';
import { announceBossDrops } from './boss_drop_announce';
import { lootItemUsableByClasses, usableRollGroup } from './class_locked_drop';
import { rollEnemyLootQuality } from './enemy_quality';
import { heroicLootItemId } from './heroic_item';
import { type HelperLootScale, scaleHelperLoot } from './locked_helper_loot';
import { lootEntryRollsOnClaim } from './loot_difficulty_gate';
import { isTapGroupMember, LOOT_FFA_DELAY } from './loot_ffa';

// How long (seconds) a need-greed roll stays open before it auto-resolves. Sole
// users are startNeedGreedRoll + pruneCorpseLoot, so the constant lives with them.
const LOOT_ROLL_TIMEOUT = 60;

// How long (seconds) the master looter has to curate a threshold drop before it
// falls back to a need/greed roll for all candidates. Longer than a need/greed
// window because assigning loot by hand (deciding who gets the drop) is a
// deliberate call, not a quick roll. On timeout convertMasterRollToNeedGreed
// refreshes the roll to a fresh LOOT_ROLL_TIMEOUT need/greed window.
const MASTER_LOOT_TIMEOUT = 300;

// Lifecycle decoupling: how long (seconds) a corpse stays open for
// its remaining half once one half is consumed, an unclaimed harvest after the
// loot empties (pruneCorpseLoot) or leftover loot after the harvest claim is
// spent (harvestCorpse). Shorter than the full decay window, longer than the
// both-halves-consumed fast collapse below.
export const CORPSE_INTERACT_GRACE_SECONDS = 30;

// The server-authoritative pending need-greed roll record. Sim-internal (the public
// projection clients see is LootRollPrompt); the `pendingLootRolls` map lives on Sim
// and is reached through the SimContext seam.
export interface PendingLootRoll {
  id: number;
  mobId: number;
  itemId: string;
  itemName: string;
  // The exact corpse copy, held for custody (granted verbatim to the winner or
  // returned to the corpse). Every cross-player projection of it (roll prompts,
  // status rows, loot events) goes through publicInstanceView, the same
  // allowlist the exchange pipes use, so a future custody field on the copy
  // never reaches the other candidates by default.
  instance?: ItemInstancePayload;
  quality: ItemDef['quality'];
  candidates: number[];
  // Name snapshot for every candidate, captured when the roll opened. A winner who
  // disconnects before resolution is gone from ctx.players by then, so loot-line
  // text falls back to this instead of rendering "Unknown".
  candidateNames: Map<number, string>;
  // Full party/raid membership snapshot captured when the roll opened. Whole-group
  // loot broadcasts target this, NOT the live party of a candidate: a snapshot stays
  // anchored to the roll's own party even if a member re-groups during the window.
  partyMembers: number[];
  choices: Map<number, { choice: LootRollChoice; roll: number | null }>;
  expiresAt: number;
  // When set, this is a master-loot assignment (not a need/greed vote): only the
  // master looter pid decides, and a timeout returns the item to the corpse.
  masterLooter?: number;
  // The bind-on-pickup window's eligibility snapshot, captured when the roll
  // OPENED from the mob's kill-time recipient set (killSnapshotEligibility
  // below). Kept on the roll because the corpse can be gone by resolution
  // time; empty names mean the mob carried no death-time snapshot and the
  // award grants windowless rather than stamping a loot-time roster.
  windowEligible: { names: string[]; characterIds: number[] };
}

function partyLootStrategiesForMob(ctx: SimContext, mob: Entity): LootStrategies | null {
  if (mob.tappedById === null) return null;
  return ctx.partyOf(mob.tappedById)?.lootStrategies ?? null;
}

// An FFA corpse opened by someone outside the tapper's group: the rights model handed
// them the corpse, so distribution must follow it and let them keep what they loot.
// Without this the tapping party's strategies split the copper and route the items to
// members who are not there, emptying the corpse and paying the looter nothing.
function ffaLooterTakesAll(
  ctx: SimContext,
  mob: Entity,
  looter: PlayerMeta,
  ffaUnlocked: boolean,
): boolean {
  if (!ffaUnlocked) return false;
  const tapperParty = mob.tappedById !== null ? ctx.partyOf(mob.tappedById) : null;
  return !isTapGroupMember(
    looter.entityId,
    mob.tappedById,
    tapperParty?.members ?? null,
    mob.lootRecipientIds ?? null,
  );
}

export function partyLootCandidatesForMob(ctx: SimContext, mob: Entity): PlayerMeta[] {
  if (mob.lootRecipientIds && mob.lootRecipientIds.length > 0) {
    return mob.lootRecipientIds.flatMap((pid) => {
      const candidate = ctx.players.get(pid);
      return candidate && !candidate.leaving ? [candidate] : [];
    });
  }
  if (mob.tappedById === null) return [];
  const party = ctx.partyOf(mob.tappedById);
  if (!party || party.members.length <= 1) return [];
  const candidates: PlayerMeta[] = [];
  for (const pid of party.members) {
    const candidate = ctx.players.get(pid);
    const e = ctx.entities.get(pid);
    // Before a corpse has a death-time snapshot, fall back to current range.
    // Do not filter on `e.dead`: a downed member whose corpse is still in
    // range keeps loot rights.
    if (candidate && !candidate.leaving && e && dist2d(e.pos, mob.pos) <= PARTY_XP_RANGE)
      candidates.push(candidate);
  }
  return candidates;
}

// The full party/raid membership behind a roll (for whole-group broadcasts), vs
// partyLootCandidatesForMob which is only the in-range, loot-eligible subset. Read
// from the creation-time snapshot; falls back to the candidate set for any roll that
// predates the snapshot (defensive, since partyMembers is set at every creation site).
function partyMembersForRoll(roll: PendingLootRoll): number[] {
  return roll.partyMembers.length > 0 ? roll.partyMembers : roll.candidates;
}

function effectiveCurrencyLootStrategy(ctx: SimContext, mob: Entity): CurrencyLootStrategy {
  return partyLootStrategiesForMob(ctx, mob)?.currency ?? 'looter-takes-all';
}

function effectiveItemLootStrategy(ctx: SimContext, itemId: string, mob: Entity): ItemLootStrategy {
  const q = ITEMS[itemId]?.quality ?? 'common';
  const strategies = partyLootStrategiesForMob(ctx, mob);
  if (!strategies) return 'looter-takes-all';
  return q === 'poor' || q === 'common' ? strategies.commonItems : strategies.premiumItems;
}

// Resolves a single exclusive rollGroup draw to its winning entry. Pure partition
// math; the caller supplies the one rng draw so the draw-order/parity contract
// (exactly one ctx.rng.next() per group) is unaffected by the dedup below.
//
// When the partition lands on an item id already awarded by an earlier group in
// this same loot event, this falls forward deterministically to the next entry in
// the SAME group (wrapping), rather than dropping the slot entirely: that is what
// actually raises drop variety per kill (a plain skip just deletes the duplicate,
// leaving the surviving item set unchanged and costing the raid a guaranteed
// drop). Only when every entry in the group is already awarded does the slot
// legitimately produce nothing.
export function pickRollGroupWinner(
  roll: number,
  group: readonly LootEntry[],
  awardedItemIds: Set<string>,
): LootEntry | null {
  let cumulative = 0;
  let winnerIndex = -1;
  for (let i = 0; i < group.length; i++) {
    cumulative += group[i].chance;
    if (roll < cumulative) {
      winnerIndex = i;
      break;
    }
  }
  if (winnerIndex === -1) return null;
  for (let offset = 0; offset < group.length; offset++) {
    const candidate = group[(winnerIndex + offset) % group.length];
    if (!candidate.itemId || !awardedItemIds.has(candidate.itemId)) return candidate;
  }
  return null;
}

function needsQuestDrop(ctx: SimContext, entry: LootEntry, meta: PlayerMeta): boolean {
  if (!entry.questId || !entry.itemId) return false;
  const qp = meta.questLog.get(entry.questId);
  if (qp?.state !== 'active') return false;
  const quest = QUESTS[entry.questId];
  const objIdx = quest.objectives.findIndex(
    (o) => o.type === 'collect' && o.itemId === entry.itemId,
  );
  // A quest-gated drop is only "needed" while the player has an actual collect
  // objective for this item that is still short of its required count. If the
  // quest has no matching collect objective, the player never needs the item,
  // so it must not drop (fail closed rather than dropping unconditionally).
  return objIdx >= 0 && ctx.countItem(entry.itemId, meta.entityId) < quest.objectives[objIdx].count;
}

export function rollLoot(
  ctx: SimContext,
  mob: Entity,
  meta: PlayerMeta,
  eligible: PlayerMeta[] = [meta],
  // Extra players (currently: a rare's damage-contributor roster, see handleDeath in
  // combat/damage.ts) who are ALSO eligible for a guaranteed personal quest-item
  // drop (the questId branch below), even when they are outside the tap-credited
  // party. Never widens XP/party-loot eligibility: `eligible` (the tap/party set)
  // stays the source of truth for everything else this function does.
  contributors?: PlayerMeta[],
  // Locked-out helpers on this kill (loot/locked_helper_loot.ts): `scale` thins
  // a lockout corpse to the eligible share of the kill (null or absent pays in full and
  // draws nothing extra), and `helpers` join the bind-on-pickup trade group, so
  // an eligible winner may hand them the item they could not roll on.
  helperLoot?: { scale: HelperLootScale | null; helpers: readonly PlayerMeta[] } | null,
): void {
  const helperScale = helperLoot?.scale ?? null;
  const tradeGroup =
    helperLoot && helperLoot.helpers.length > 0 ? [...eligible, ...helperLoot.helpers] : eligible;
  const template = MOBS[mob.templateId];
  if (!template) return;
  let copper = 0;
  const items: LootSlot[] = [];
  const questSlots = new Set<LootSlot>();
  const rolledGroups = new Set<string>();
  // Cross-group duplicate guard: several exclusive rollGroups on the same mob (e.g.
  // Nythraxis's 4 helm/shoulder slots) can share item ids, and each group draws its
  // own independent rng.next(). Without this, one kill could hand out the same piece
  // twice (or more) instead of a spread across the raid; a repeated winner falls
  // forward to the next non-awarded entry in its own group instead (see
  // pickRollGroupWinner), preserving both the guaranteed per-group drop and the
  // single rng draw.
  const awardedItemIds = new Set<string>();
  // A heroic dungeon claim upgrades the mob's normal epic/rare drops to their
  // "Heroic" variant in place (content/heroic_variants.ts). Resolved once and
  // reused by the heroic-only append below. No rng is drawn here, so normal-run
  // draw order and the parity goldens are untouched.
  const heroicClaim =
    ctx.instances.find(
      (i) => i.partyKey !== null && i.difficulty === 'heroic' && i.mobIds.includes(mob.id),
    ) !== undefined;
  // Swap a base drop for its Heroic variant when the instance is heroic AND the
  // swap is an upgrade (raid epics, already item level 29, are left as-is).
  const heroicItem = (id: string): string => heroicLootItemId(id, heroicClaim);
  // Class-lock gate (loot/class_locked_drop.ts): a soulbound, class-restricted
  // drop only rolls when some loot-eligible class can use it. Draws NO rng, so
  // the party's class mix never changes the table draws below. Read from
  // `eligible` alone: it is the need/greed candidate list, and the tapper can
  // sit outside it (out of range), so their class must not unlock a drop.
  const eligibleClasses = new Set((eligible.length > 0 ? eligible : [meta]).map((m) => m.cls));
  const usable = (id: string): boolean => lootItemUsableByClasses(id, eligibleClasses);
  // Rank-scaled Rift Essence (rift/rift_essence_drop.ts): inside a ranked rift
  // run the template's essence entries roll at the rank's chances instead.
  // Draw-free lookup; each essence entry still draws its one chance below.
  const essenceChances = riftRankedEssenceChances(ctx, mob);
  let essenceIndex = 0;
  for (const entry of template.loot) {
    // A Normal-only row is not part of a heroic kill at all: skipped BEFORE the
    // group bookkeeping, so a normalOnly group never draws its partition and the
    // boss's heroic append below pays that slot instead.
    if (!lootEntryRollsOnClaim(entry, heroicClaim)) continue;
    // Exclusive groups: a single rng draw is partitioned by the group
    // entries' chances, so at most one matching entry drops.
    // Exactly one rng.next() per group keeps replays deterministic.
    if (entry.rollGroup) {
      if (rolledGroups.has(entry.rollGroup)) continue;
      rolledGroups.add(entry.rollGroup);
      const group = usableRollGroup(
        template.loot.filter((l) => l.rollGroup === entry.rollGroup),
        (id) => usable(heroicItem(id)),
      );
      const roll = ctx.rng.next();
      const winner = pickRollGroupWinner(roll, group, awardedItemIds);
      if (winner?.itemId) {
        const resolvedId = heroicItem(winner.itemId);
        items.push({ itemId: resolvedId, count: 1 });
        awardedItemIds.add(winner.itemId);
        awardedItemIds.add(resolvedId);
      }
      continue;
    }
    if (entry.questId) {
      // Union eligible (the tap/party set) with the rare's damage-contributor
      // roster, deduped by entityId, so a guaranteed personal quest item credits
      // every contributing quest-needer, not just whoever holds the tap. Sorted by
      // entityId for a fixed, deterministic iteration order (contributors arrives
      // pre-sorted from worldBossLootContributors, but eligible does not, so sort
      // the union explicitly).
      const pool =
        contributors && contributors.length > 0 ? [...eligible, ...contributors] : eligible;
      const seen = new Set<number>();
      const candidates = pool.filter((m) => {
        if (seen.has(m.entityId)) return false;
        seen.add(m.entityId);
        return true;
      });
      candidates.sort((a, b) => a.entityId - b.entityId);
      const questRecipients = candidates.filter((m) => needsQuestDrop(ctx, entry, m));
      if (questRecipients.length === 0) continue;
      if (!ctx.rng.chance(entry.chance)) continue;
      if (!entry.itemId) continue;
      const slot: LootSlot = {
        itemId: entry.itemId,
        count: 1,
        personalFor: questRecipients.map((m) => m.entityId),
      };
      items.push(slot);
      questSlots.add(slot);
      continue;
    }
    const chance =
      essenceChances && isRiftEssenceEntry(entry.itemId)
        ? (essenceChances[essenceIndex++] ?? entry.chance)
        : entry.chance;
    if (!ctx.rng.chance(chance)) continue;
    if (entry.copper) {
      // A heroic claim substitutes the raised finale money base (see
      // LootEntry.heroicCopper): a VALUE swap on the same single int draw at
      // THIS site, never an extra draw here. (Downstream, the fair-split
      // remainder loop draws per leftover coin, so a different rolled total
      // still changes ITS draw count; that was already true of any money
      // value change.)
      const moneyBase =
        heroicClaim && entry.heroicCopper !== undefined ? entry.heroicCopper : entry.copper;
      copper += ctx.rng.int(Math.ceil(moneyBase * 0.6), Math.ceil(moneyBase * 1.4));
    }
    if (entry.itemId && usable(heroicItem(entry.itemId)))
      items.push({ itemId: heroicItem(entry.itemId), count: 1 });
  }
  // Heroic-only drops: when the mob's claimed instance is heroic and it has a
  // heroic drop table (the final bosses), roll those entries into the SAME
  // corpse item list so party need/greed applies unchanged. These rng draws
  // happen ONLY for a heroic claim, so the normal loot trace and the parity
  // goldens are byte-identical. rollGroup names never overlap the base
  // table's, so sharing `rolledGroups` is safe.
  const heroicEntries = HEROIC_BOSS_LOOT[mob.templateId];
  if (heroicEntries) {
    if (heroicClaim) {
      for (const entry of heroicEntries) {
        if (entry.rollGroup) {
          if (rolledGroups.has(entry.rollGroup)) continue;
          rolledGroups.add(entry.rollGroup);
          const group = usableRollGroup(
            heroicEntries.filter((l) => l.rollGroup === entry.rollGroup),
            usable,
          );
          const roll = ctx.rng.next();
          const winner = pickRollGroupWinner(roll, group, awardedItemIds);
          if (winner?.itemId) {
            items.push({ itemId: winner.itemId, count: 1 });
            awardedItemIds.add(winner.itemId);
          }
          continue;
        }
        if (!ctx.rng.chance(entry.chance)) continue;
        if (entry.itemId && usable(entry.itemId)) items.push({ itemId: entry.itemId, count: 1 });
      }
    }
  }
  // Thin the finished table to the eligible share of the kill BEFORE quality
  // and the drop announcement, so neither ever names a slot that was cut.
  if (helperScale) {
    const scaled = scaleHelperLoot(ctx.rng, items, copper, helperScale);
    items.splice(0, items.length, ...scaled.items);
    copper = scaled.copper;
  }
  // Buddies are deliberately NOT corpse loot: the per-player companion roll
  // rides the boss death site instead (src/sim/buddy_drops.ts, content/
  // buddy_sources.ts), so no kill anywhere draws for one here.
  if (copper > 0 || items.length > 0) {
    // A soulbound drop pins its bind-on-pickup trade group NOW, from the
    // kill-time `eligible` set (plus any locked-out helpers), so a member who
    // disconnects before the roll resolves still counts
    // (killSnapshotEligibility prefers this snapshot).
    if (items.some((slot) => ITEMS[slot.itemId]?.soulbound)) {
      mob.lootPartyTradeEligibility = {
        names: tradeGroup.map((candidate) => candidate.name),
        characterIds: tradeGroup.flatMap((candidate) =>
          candidate.characterId === undefined ? [] : [candidate.characterId],
        ),
      };
    }
    mob.loot = { copper, items: rollEnemyLootQuality(ctx.rng, mob, items, questSlots) };
    mob.lootable = true;
    // After the quality roll, so each line links the exact copy on the corpse.
    announceBossDrops(ctx, mob, meta.entityId);
    // start the owner-lock countdown: after LOOT_FFA_DELAY the tap opens to all.
    mob.lootFfaTimer = LOOT_FFA_DELAY;
  } else if (isHarvestableCorpse(template.componentTags)) {
    // The regular loot table rolled empty (chance-based entries, no guaranteed
    // copper/item), but the corpse still owes a harvest. isHarvestableCorpse is
    // the single source of truth pruneCorpseLoot already uses to re-derive
    // lootable once existing loot empties out (#2513); this mirrors that here
    // so a zero-loot kill isn't permanently un-lootable before pruneCorpseLoot
    // ever runs. mob.loot stays null: no copper/items to show, just the harvest.
    mob.lootable = true;
  }
}

function grantLootCopper(ctx: SimContext, meta: PlayerMeta, amount: number): void {
  meta.copper += amount;
  meta.counters.lootCopper += amount;
  // The persisted lifetime twin of the session counter above.
  ctx.bumpDeedStat(meta, 'lootCopper', amount);
  ctx.emit({ type: 'loot', text: `You loot ${formatMoney(amount)}.`, pid: meta.entityId });
}

function awardAllCopperToLooter(ctx: SimContext, looter: PlayerMeta, copper: number): void {
  grantLootCopper(ctx, looter, copper);
}

function tryAwardCopperByFairSplit(ctx: SimContext, mob: Entity, copper: number): boolean {
  if (effectiveCurrencyLootStrategy(ctx, mob) !== 'fair-split') return false;
  const candidates = partyLootCandidatesForMob(ctx, mob);
  // Locked-out helpers roll on no item but share the gold of the kill that pays
  // them: the lockout-stamping kill with an eligible player in it
  // (loot/locked_helper_loot.ts isHelperPaidKill).
  for (const pid of mob.lootHelpersPaid ? (mob.lootHelperIds ?? []) : []) {
    const helper = ctx.players.get(pid);
    if (helper && !helper.leaving && !candidates.includes(helper)) candidates.push(helper);
  }
  if (candidates.length <= 1) return false;
  const base = Math.floor(copper / candidates.length);
  const remainder = copper % candidates.length;
  const shares = new Map<PlayerMeta, number>(candidates.map((candidate) => [candidate, base]));
  const order = [...candidates];
  for (let i = 0; i < remainder; i++) {
    const idx = ctx.rng.int(i, order.length - 1);
    [order[i], order[idx]] = [order[idx], order[i]];
    shares.set(order[i], (shares.get(order[i]) ?? 0) + 1);
  }
  for (const candidate of candidates) {
    const amount = shares.get(candidate) ?? 0;
    if (amount > 0) grantLootCopper(ctx, candidate, amount);
  }
  return true;
}

export function distributeLootCopper(
  ctx: SimContext,
  mob: Entity,
  looter: PlayerMeta,
  ffaUnlocked = false,
): void {
  if (!mob.loot || mob.loot.copper <= 0) return;
  const copper = mob.loot.copper;
  const takesAll = ffaLooterTakesAll(ctx, mob, looter, ffaUnlocked);
  if (takesAll || !tryAwardCopperByFairSplit(ctx, mob, copper))
    awardAllCopperToLooter(ctx, looter, copper);
  mob.loot.copper = 0;
}

function startNeedGreedRoll(
  ctx: SimContext,
  itemId: string,
  mob: Entity,
  instance?: ItemInstancePayload,
): boolean {
  if (effectiveItemLootStrategy(ctx, itemId, mob) !== 'need-greed') return false;
  const candidates = partyLootCandidatesForMob(ctx, mob);
  if (candidates.length <= 1) return false;
  const def = ITEMS[itemId];
  const itemName = def?.name ?? itemId;
  const party = mob.tappedById !== null ? ctx.partyOf(mob.tappedById) : null;
  const partyMembers = party ? [...party.members] : candidates.map((cand) => cand.entityId);
  const roll: PendingLootRoll = {
    id: ctx.nextLootRollId++,
    mobId: mob.id,
    itemId,
    itemName,
    ...(instance ? { instance: cloneItemInstancePayload(instance) } : {}),
    quality: def?.quality,
    candidates: candidates.map((candidate) => candidate.entityId),
    candidateNames: new Map(candidates.map((candidate) => [candidate.entityId, candidate.name])),
    partyMembers,
    choices: new Map(),
    expiresAt: ctx.time + LOOT_ROLL_TIMEOUT,
    windowEligible: killSnapshotEligibility(ctx, mob),
  };
  ctx.pendingLootRolls.set(roll.id, roll);
  mob.corpseTimer = Math.max(mob.corpseTimer, LOOT_ROLL_TIMEOUT + 2);
  for (const candidate of candidates) {
    ctx.emit({
      type: 'lootRoll',
      rollId: roll.id,
      itemId,
      itemName,
      quality: roll.quality,
      ...(roll.instance ? { instance: publicInstanceView(roll.instance) } : {}),
      expiresAt: roll.expiresAt,
      pid: candidate.entityId,
    });
  }
  for (const pid of partyMembers)
    ctx.emit({
      type: 'loot',
      text: `Rolling for [[i:${itemId}]].`,
      pid,
      rollId: roll.id,
      itemId,
      ...(roll.instance ? { instance: publicInstanceView(roll.instance) } : {}),
    });
  return true;
}

// Opens a master-loot assignment when the tapping party uses master loot and
// the drop is at/above the configured threshold. Returns false (so the caller
// falls through to need/greed or looter-takes-all) when master loot does not
// apply: disabled, below threshold, a solo looter, or no resolvable looter.
function startMasterLootRoll(
  ctx: SimContext,
  itemId: string,
  mob: Entity,
  instance?: ItemInstancePayload,
): boolean {
  const strategies = partyLootStrategiesForMob(ctx, mob);
  if (!strategies?.master.enabled) return false;
  const def = ITEMS[itemId];
  if (!meetsMasterThreshold(def?.quality, strategies.master.threshold)) return false;
  const candidates = partyLootCandidatesForMob(ctx, mob);
  if (candidates.length <= 1) return false;
  const party = mob.tappedById !== null ? ctx.partyOf(mob.tappedById) : null;
  if (!party) return false;
  const looterPid = effectiveMasterLooter(strategies.master, party.leader, party.members);
  if (looterPid === null || ctx.players.get(looterPid)?.leaving) return false;
  const itemName = def?.name ?? itemId;
  const roll: PendingLootRoll = {
    id: ctx.nextLootRollId++,
    mobId: mob.id,
    itemId,
    itemName,
    ...(instance ? { instance: cloneItemInstancePayload(instance) } : {}),
    quality: def?.quality,
    candidates: candidates.map((candidate) => candidate.entityId),
    candidateNames: new Map(candidates.map((candidate) => [candidate.entityId, candidate.name])),
    partyMembers: [...party.members],
    choices: new Map(),
    expiresAt: ctx.time + MASTER_LOOT_TIMEOUT,
    masterLooter: looterPid,
    windowEligible: killSnapshotEligibility(ctx, mob),
  };
  ctx.pendingLootRolls.set(roll.id, roll);
  mob.corpseTimer = Math.max(mob.corpseTimer, MASTER_LOOT_TIMEOUT + 2);
  // Sent only to the master looter; the candidate list is who they can assign to.
  ctx.emit({
    type: 'masterLoot',
    rollId: roll.id,
    itemId,
    itemName,
    quality: roll.quality,
    ...(roll.instance ? { instance: publicInstanceView(roll.instance) } : {}),
    expiresAt: roll.expiresAt,
    candidates: candidates.map((candidate) => ({ pid: candidate.entityId, name: candidate.name })),
    pid: looterPid,
  });
  return true;
}

// The drop-moment eligibility snapshot for a bind-on-pickup window stamp:
// names plus the stable character ids behind them (the trade gate prefers
// ids, because a display name can be freed by a rename and re-taken inside
// the 2 hour window). Deliberately EMPTY when the mob carries no kill-time
// recipient snapshot: partyLootCandidatesForMob would then read the CURRENT
// roster, which must never become a window's eligible set, so the award
// falls back to a windowless grant instead (the safe direction).
export function killSnapshotEligibility(
  ctx: SimContext,
  mob: Entity,
): { names: string[]; characterIds: number[] } {
  if (mob.lootPartyTradeEligibility) {
    return {
      names: [...mob.lootPartyTradeEligibility.names],
      characterIds: [...mob.lootPartyTradeEligibility.characterIds],
    };
  }
  if (!mob.lootRecipientIds || mob.lootRecipientIds.length === 0) {
    return { names: [], characterIds: [] };
  }
  const candidates = partyLootCandidatesForMob(ctx, mob);
  return {
    names: candidates.map((c) => c.name),
    characterIds: candidates.flatMap((c) => (c.characterId === undefined ? [] : [c.characterId])),
  };
}

// Rotates a common/junk drop over the kill-time eligible party members
// (`partyLootCandidatesForMob`, backed by `mob.lootRecipientIds`), never the
// loot-time in-range set: that is the fairness point. Mirrors
// tryAwardCopperByFairSplit's shape (strategy check, candidate-count guard,
// party lookup) but advances a per-party cursor instead of a Fisher-Yates split.
function tryAwardItemByRoundRobin(
  ctx: SimContext,
  itemId: string,
  mob: Entity,
  instance?: ItemInstancePayload,
): boolean {
  if (effectiveItemLootStrategy(ctx, itemId, mob) !== 'round-robin') return false;
  const candidates = partyLootCandidatesForMob(ctx, mob);
  if (candidates.length <= 1) return false;
  const party = mob.tappedById !== null ? ctx.partyOf(mob.tappedById) : null;
  if (!party) return false;
  const winner = candidates[party.lootTurn % candidates.length];
  party.lootTurn++;
  grantOrHoldAwardedLoot(
    ctx,
    mob.id,
    itemId,
    winner.entityId,
    killSnapshotEligibility(ctx, mob),
    instance,
  );
  return true;
}

// Returns true when the item was consumed off the corpse (a roll started, a
// round-robin winner took it, or it landed in the looter's bags); false when
// the looter-takes-all direct grant found the looter's bags full, so the
// caller leaves it on the corpse. The roll and round-robin paths resolve
// later for a winner who is not the looter, so the looter cannot free space
// on their behalf: a full-bags winner's award is HELD on the corpse for them
// instead (loot/awarded_loot_hold.ts), never force-added past capacity.
export function awardSharedLootItem(
  ctx: SimContext,
  itemId: string,
  mob: Entity,
  looter: PlayerMeta,
  ffaUnlocked = false,
  instance?: ItemInstancePayload,
): boolean {
  if (!ffaLooterTakesAll(ctx, mob, looter, ffaUnlocked)) {
    if (startMasterLootRoll(ctx, itemId, mob, instance)) return true;
    if (startNeedGreedRoll(ctx, itemId, mob, instance)) return true;
    if (tryAwardItemByRoundRobin(ctx, itemId, mob, instance)) return true;
  }
  if (
    instance
      ? !canGrantItemInstance(looter.inventory, bagPools(looter.bags), itemId, instance)
      : !ctx.canAddItem(itemId, 1, looter.entityId)
  )
    return false;
  grantAwardedLootItem(
    ctx,
    itemId,
    looter.entityId,
    killSnapshotEligibility(ctx, mob),
    instance,
    mobLootSource(mob),
  );
  return true;
}

// Open need-greed rolls the given player may still answer. Mirrors the
// `lootRoll` events but is reconciled from authoritative state, so a client
// that missed an event (reconnect, interest churn, a dropped frame) can
// re-show the prompt instead of losing the roll while groupmates roll.
export function activeLootRolls(ctx: SimContext, pid: number): LootRollPrompt[] {
  const out: LootRollPrompt[] = [];
  for (const roll of ctx.pendingLootRolls.values()) {
    // A curate-phase master roll is not a need/greed prompt anyone answers (the
    // master looter assigns it via assignMasterLoot), so it must never reconcile
    // onto a candidate's screen as a roll prompt. Mirrors submitLootRoll's guard.
    if (roll.masterLooter !== undefined) continue;
    if (!roll.candidates.includes(pid) || roll.choices.has(pid)) continue;
    out.push({
      rollId: roll.id,
      itemId: roll.itemId,
      itemName: roll.itemName,
      quality: roll.quality,
      ...(roll.instance ? { instance: publicInstanceView(roll.instance) } : {}),
      expiresAt: roll.expiresAt,
    });
  }
  return out;
}

// Group-visible status of every open need-greed roll the given player's party
// is voting on: who has answered and how (choice only, never the roll number,
// which stays hidden until resolveLootRoll broadcasts it). Read from the same
// authoritative state as activeLootRolls, so the HUD's per-player choice strip
// survives reconnects and missed events the same way the prompt does. Master
// rolls in their curate phase are excluded for the same reason they are in
// activeLootRolls: nobody is voting yet.
export function lootRollGroupStatus(ctx: SimContext, pid: number): LootRollGroupStatus[] {
  const out: LootRollGroupStatus[] = [];
  for (const roll of ctx.pendingLootRolls.values()) {
    if (roll.masterLooter !== undefined) continue;
    if (!partyMembersForRoll(roll).includes(pid)) continue;
    out.push({
      rollId: roll.id,
      itemId: roll.itemId,
      itemName: roll.itemName,
      quality: roll.quality,
      ...(roll.instance ? { instance: publicInstanceView(roll.instance) } : {}),
      expiresAt: roll.expiresAt,
      entries: roll.candidates.map((candidate) => ({
        pid: candidate,
        name: ctx.players.get(candidate)?.name ?? 'Unknown',
        choice: roll.choices.get(candidate)?.choice ?? null,
      })),
    });
  }
  return out;
}

// The master looter's half of the reconcile surface: every roll still in its
// curate phase that THIS player is the master looter of, with the current
// candidate roster to assign from. Where the two reads above drop every roll with
// `masterLooter !== undefined`, so a candidate never sees a curate-phase roll as a
// need/greed prompt, this one keeps only `masterLooter === pid`, so a candidate
// reading it gets nothing (a plain `!==` covers the undefined case too, since `pid`
// is always a number). Not a partition of the three: a curate-phase roll belonging
// to a DIFFERENT master looter is in none of them for this player, which is the
// point.
//
// Without this the `masterLoot` event was the ONLY delivery of the prompt, so an
// assignment the sim refuses (assignMasterLoot's `targets.length === 0` arm, which
// deliberately leaves the roll open) stranded the looter until MASTER_LOOT_TIMEOUT:
// the client had already cleared the row and had nothing authoritative to restore
// it from (#2526). A reconnect or a dropped frame during the 300s window lost the
// prompt the same way.
//
// `candidates` is rebuilt per read rather than replayed from the event's open-time
// snapshot: removePlayerFromLootRolls shrinks roll.candidates when a player logs
// out mid-window, and that shrink is exactly what makes an assignment refusable,
// so a restored prompt must show the survivors instead of re-offering the pid that
// was just rejected.
export function activeMasterLootRolls(ctx: SimContext, pid: number): MasterLootPrompt[] {
  const out: MasterLootPrompt[] = [];
  for (const roll of ctx.pendingLootRolls.values()) {
    if (roll.masterLooter !== pid) continue;
    out.push({
      rollId: roll.id,
      itemId: roll.itemId,
      itemName: roll.itemName,
      quality: roll.quality,
      ...(roll.instance ? { instance: publicInstanceView(roll.instance) } : {}),
      expiresAt: roll.expiresAt,
      // Live name first, open-time snapshot second: the same fallback chain
      // resolveLootRoll uses. Both later arms are unreachable here rather than
      // load-bearing: preparePlayerLeave runs removePlayerFromLootRolls BEFORE the
      // ctx.players entry goes, so a pid still in roll.candidates always has a live
      // record. Kept for the shape resolveLootRoll needs (it reads candidates AFTER
      // a leave), and matching lootRollGroupStatus above, which ships the same
      // literal on the same kind of surface.
      candidates: roll.candidates.map((candidate) => ({
        pid: candidate,
        name: ctx.players.get(candidate)?.name ?? roll.candidateNames.get(candidate) ?? 'Unknown',
      })),
    });
  }
  return out;
}

export function submitLootRoll(
  ctx: SimContext,
  rollId: number,
  choice: LootRollChoice,
  pid?: number,
): void {
  const r = ctx.resolve(pid);
  if (!r) return;
  const roll = ctx.pendingLootRolls.get(rollId);
  // A master-loot roll is not a need/greed vote: the master looter assigns it
  // through assignMasterLoot, so reject any submitLootRoll against it.
  if (
    !roll ||
    roll.masterLooter !== undefined ||
    !roll.candidates.includes(r.meta.entityId) ||
    roll.choices.has(r.meta.entityId)
  )
    return;
  roll.choices.set(r.meta.entityId, {
    choice,
    roll: choice === 'need' || choice === 'greed' ? ctx.rng.int(1, 100) : null,
  });
  if (roll.choices.size >= roll.candidates.length) resolveLootRoll(ctx, roll);
}

// Explicit logout removes the character from the live Sim, unlike the server's
// linkdead grace reconnect path. Reconcile that departure before the entity is
// deleted so a stale winning pid can never consume a roll into a no-op addItem.
// The leaver forfeits the unresolved roll; every item remains with a live winner
// or returns to its corpse.
export function removePlayerFromLootRolls(ctx: SimContext, pid: number): void {
  for (const roll of [...ctx.pendingLootRolls.values()]) {
    const wasCandidate = roll.candidates.includes(pid);
    const wasMasterLooter = roll.masterLooter === pid;
    if (!wasCandidate && !wasMasterLooter && !roll.partyMembers.includes(pid)) continue;

    roll.partyMembers = roll.partyMembers.filter((member) => member !== pid);
    if (wasCandidate) {
      roll.candidates = roll.candidates.filter((candidate) => candidate !== pid);
      roll.choices.delete(pid);
    }

    if (roll.candidates.length === 0) {
      if (ctx.pendingLootRolls.delete(roll.id)) returnLootRollItemToCorpse(ctx, roll);
      continue;
    }

    if (wasMasterLooter) {
      convertMasterRollToNeedGreed(ctx, roll, [...roll.candidates]);
      continue;
    }

    if (roll.masterLooter === undefined && roll.choices.size >= roll.candidates.length) {
      resolveLootRoll(ctx, roll);
    }
  }
}

// A kick or a voluntary leave does not disconnect the player (unlike
// removePlayerFromLootRolls above), so an existing roll's candidacy is left
// untouched, exactly as it already is when a candidate simply regroups into a
// different party mid-roll: only curate-phase ASSIGN AUTHORITY is scoped to
// current party membership. Revoke it immediately on departure so a kicked or
// departed master looter can never resolve/assign a roll for a group they are
// no longer in, converting the roll to a normal need/greed prompt for the same
// candidates, exactly like the uncurated 5-minute timeout fallback in
// resolveLootRoll above.
export function revokeMasterLooterAuthority(ctx: SimContext, pid: number): void {
  // Snapshot before iterating, matching removePlayerFromLootRolls: the
  // conversion never deletes an entry today, but the sibling's convention keeps
  // this safe if it ever does.
  for (const roll of [...ctx.pendingLootRolls.values()]) {
    if (roll.masterLooter === pid) convertMasterRollToNeedGreed(ctx, roll, [...roll.candidates]);
  }
}

// The master looter's curate-then-roll choice. `targetPids` is the set of
// eligible players the looter checked: exactly one grants the item directly (the
// classic assign), two or more open a need/greed roll for just that subset. Only
// the master looter may decide, and only while the roll is still in its curate
// phase (masterLooter set).
export function assignMasterLoot(
  ctx: SimContext,
  rollId: number,
  targetPids: number[],
  pid?: number,
): void {
  const r = ctx.resolve(pid);
  if (!r) return;
  const roll = ctx.pendingLootRolls.get(rollId);
  if (!roll || roll.masterLooter === undefined) return;
  if (r.meta.entityId !== roll.masterLooter) return; // only the master looter decides
  // Defense in depth against the party-collapse exploit: a kick/leave that
  // shrinks the party to just the master looter disbands it (see
  // removeFromParty), which leaves `roll.masterLooter` still set with no other
  // member left to stop a self-assign. Re-check live party membership here,
  // not just the stale masterLooter field, so the same collapse is closed
  // regardless of which membership-mutating path caused it (kick, leave, or
  // disconnect). Anchor the check on THE ROLL'S OWN group (`roll.partyMembers`,
  // the creation-time snapshot the rest of this module already broadcasts to):
  // merely holding some party of 2+ would let a collapsed master looter regroup
  // with unrelated players inside the 5-minute curate window and assign anyway.
  // Treat a lost group the same as an explicit revoke: convert to need/greed
  // rather than silently deny, so the corpse stays distributable.
  const party = ctx.partyOf(roll.masterLooter);
  const stillGroupedWithTheRoll =
    !!party && party.members.some((m) => m !== roll.masterLooter && roll.partyMembers.includes(m));
  if (!stillGroupedWithTheRoll) {
    convertMasterRollToNeedGreed(ctx, roll, [...roll.candidates]);
    return;
  }
  // Keep only still-eligible targets, each counted once; ignore anyone no longer
  // a candidate. The pid list is client-supplied (the masterAssign wire case
  // checks that pids is a non-empty numeric array no longer than a full raid
  // roster, and nothing about the values), and a pid named twice would send that
  // player two lootRoll prompts, print their reveal line twice, and can put one
  // player in tiedWinners twice, drawing a tie-break ctx.rng.int the honest
  // single-candidate case never draws.
  // What is load-bearing is deduping BEFORE the length tests below, so [X, X]
  // takes the direct-grant arm exactly like [X] instead of converting to a
  // one-player need/greed roll (the dedupe and the filter commute, so their
  // relative order is not). Set iterates in first-seen order, which preserves the
  // caller's prompt and reveal order.
  const targets = [...new Set(targetPids)].filter((p) => roll.candidates.includes(p));
  if (targets.length === 0) return; // nothing valid selected: leave the prompt open
  if (targets.length === 1) {
    // The target can have logged out during the up-to-5min curate window
    // between the roll opening and the master looter's assignment click; a
    // grant to a departed pid would silently destroy the item (see the
    // matching guard in resolveLootRoll). Return it to the corpse instead.
    if (!isPidResolvable(ctx, targets[0])) {
      convertMasterRollToNeedGreed(ctx, roll, roll.candidates);
      return;
    }
    if (!ctx.pendingLootRolls.delete(roll.id)) return;
    const targetName = ctx.players.get(targets[0])?.name ?? 'Unknown';
    for (const pid of partyMembersForRoll(roll))
      ctx.emit({
        type: 'loot',
        rollId: roll.id,
        itemId: roll.itemId,
        ...(roll.instance ? { instance: publicInstanceView(roll.instance) } : {}),
        text: `${r.meta.name} assigned [[i:${roll.itemId}]] to ${targetName}.`,
        pid,
      });
    emitLootRollAwarded(ctx, roll, targets[0]);
    grantOrHoldAwardedLoot(
      ctx,
      roll.mobId,
      roll.itemId,
      targets[0],
      roll.windowEligible,
      roll.instance,
    );
    return;
  }
  convertMasterRollToNeedGreed(ctx, roll, targets);
}

// The award-time signal (winner-scoped) that a roll granted its item: the one
// event a consumer may read as "this player received the drop". Emitted by
// both ROLL grant paths (the need/greed resolve and a direct master
// assignment) immediately before grantOrHoldAwardedLoot, so a held-on-corpse
// grant (full bags) still names its rightful owner. The no-roll award paths
// (round-robin, looter-takes-all, a solo pickup) deliberately never emit it:
// no roll happened, so there is no roll id to name.
function emitLootRollAwarded(ctx: SimContext, roll: PendingLootRoll, winnerPid: number): void {
  ctx.emit({
    type: 'lootRollAwarded',
    rollId: roll.id,
    itemId: roll.itemId,
    itemName: roll.itemName,
    quality: roll.quality,
    pid: winnerPid,
  });
}

// Turn a curate-phase master roll into a normal need/greed roll for `targets` (a
// subset of the original candidates). The roll keeps its id; the master flag is
// cleared, choices reset, and the timer refreshed to a full window so the chosen
// players get the standard need/greed/pass prompt.
function convertMasterRollToNeedGreed(
  ctx: SimContext,
  roll: PendingLootRoll,
  targets: number[],
): void {
  roll.candidates = targets;
  roll.masterLooter = undefined;
  roll.choices = new Map();
  roll.expiresAt = ctx.time + LOOT_ROLL_TIMEOUT;
  const mob = ctx.entities.get(roll.mobId);
  if (mob) mob.corpseTimer = Math.max(mob.corpseTimer, LOOT_ROLL_TIMEOUT + 2);
  for (const pid of targets) {
    ctx.emit({
      type: 'lootRoll',
      rollId: roll.id,
      itemId: roll.itemId,
      itemName: roll.itemName,
      quality: roll.quality,
      ...(roll.instance ? { instance: publicInstanceView(roll.instance) } : {}),
      expiresAt: roll.expiresAt,
      pid,
    });
  }
}

// Leader-only switch for the party's loot method. `looter === 0` keeps the
// looter pinned to whoever currently leads; a named non-member is ignored.
export function setPartyLootMaster(
  ctx: SimContext,
  enabled: boolean,
  looter: number,
  threshold: MasterLootThreshold,
  pid?: number,
): void {
  const r = ctx.resolve(pid);
  if (!r) return;
  const party = ctx.partyOf(r.meta.entityId);
  if (!party) return;
  if (party.leader !== r.meta.entityId) {
    ctx.error(r.e.id, 'Only the party leader can change the loot method.');
    return;
  }
  const looterPid = looter !== 0 && party.members.includes(looter) ? looter : 0;
  const prev = party.lootStrategies.master;
  const next = { enabled, looter: looterPid, threshold };
  party.lootStrategies.master = next;
  const looterName =
    ctx.players.get(looterPid === 0 ? party.leader : looterPid)?.name ?? 'the leader';
  const messages: string[] = [];
  if (prev.enabled !== next.enabled) {
    messages.push(
      next.enabled
        ? `Loot method set to Master Loot. Master Looter: ${looterName}.`
        : 'Loot method set to Group Loot.',
    );
  } else if (next.enabled) {
    if (prev.looter !== next.looter) messages.push(`Master Looter is now ${looterName}.`);
    if (prev.threshold !== next.threshold) messages.push(`Loot threshold set to ${threshold}.`);
  }
  for (const member of party.members)
    for (const text of messages) ctx.emit({ type: 'log', text, pid: member });
}

export function resolveLootRoll(ctx: SimContext, roll: PendingLootRoll): void {
  // Master looter never curated in time: open the roll to every eligible member
  // rather than scrambling the item onto the corpse. Convert in place (same id)
  // instead of resolving, so the roll lives on as a normal need/greed roll.
  if (roll.masterLooter !== undefined) {
    convertMasterRollToNeedGreed(ctx, roll, roll.candidates);
    return;
  }
  if (!ctx.pendingLootRolls.delete(roll.id)) return;
  const entries = roll.candidates
    .map((pid) => ({
      pid,
      result: roll.choices.get(pid) ?? { choice: 'pass' as const, roll: null },
    }))
    .filter((entry) => entry.result.choice !== 'pass');
  const needers = entries.filter((entry) => entry.result.choice === 'need');
  const contenders =
    needers.length > 0 ? needers : entries.filter((entry) => entry.result.choice === 'greed');
  if (contenders.length === 0) {
    returnLootRollItemToCorpse(ctx, roll);
    for (const pid of partyMembersForRoll(roll))
      ctx.emit({
        type: 'loot',
        text: `Everyone passed on [[i:${roll.itemId}]].`,
        pid,
        rollId: roll.id,
        itemId: roll.itemId,
        ...(roll.instance ? { instance: publicInstanceView(roll.instance) } : {}),
      });
    return;
  }
  // Reveal one loot line per CONTENDING roller only: when anyone needed, need
  // beats greed, so the greed numbers cannot affect the outcome and revealing
  // them is noise. Nothing is hidden that matters: every choice (need, greed,
  // pass) was already visible live via lootRollGroupStatus while the roll was
  // open, and the winner line below still closes the roll. With no needers the
  // greed rolls are the contest and all of them are revealed as before (passes
  // have no number to reveal).
  for (const entry of contenders) {
    const rollerName =
      ctx.players.get(entry.pid)?.name ?? roll.candidateNames.get(entry.pid) ?? 'Unknown';
    for (const pid of partyMembersForRoll(roll)) {
      ctx.emit({
        type: 'loot',
        rollId: roll.id,
        itemId: roll.itemId,
        ...(roll.instance ? { instance: publicInstanceView(roll.instance) } : {}),
        text:
          entry.result.choice === 'need'
            ? `Need Roll - ${entry.result.roll ?? 0} for [[i:${roll.itemId}]] by ${rollerName}`
            : `Greed Roll - ${entry.result.roll ?? 0} for [[i:${roll.itemId}]] by ${rollerName}`,
        pid,
      });
    }
  }
  const highestRoll = Math.max(...contenders.map((contender) => contender.result.roll ?? 0));
  const tiedWinners = contenders.filter((contender) => contender.result.roll === highestRoll);
  const winner =
    tiedWinners.length === 1 ? tiedWinners[0] : tiedWinners[ctx.rng.int(0, tiedWinners.length - 1)];
  const winnerMeta = ctx.players.get(winner.pid);
  const winnerName = winnerMeta?.name ?? roll.candidateNames.get(winner.pid) ?? 'Unknown';
  for (const pid of partyMembersForRoll(roll)) {
    ctx.emit({
      type: 'loot',
      rollId: roll.id,
      itemId: roll.itemId,
      ...(roll.instance ? { instance: publicInstanceView(roll.instance) } : {}),
      text: `${winnerName} wins [[i:${roll.itemId}]] (${winner.result.roll ?? 0})`,
      pid,
    });
  }
  // The winner can have logged out during the up-to-60s roll window (need/greed)
  // or the up-to-5min master-loot curate window that converts into one: addItem
  // resolves nothing for a departed pid and silently no-ops, which would destroy
  // the item outright, violating the "items are never destroyed" grant guarantee
  // (see addItem's own comment in sim.ts). Fall back to returning it to the
  // corpse, exactly like the everyone-passed branch above, so it is never lost.
  if (!isPidResolvable(ctx, winner.pid)) {
    returnLootRollItemToCorpse(ctx, roll);
    for (const pid of partyMembersForRoll(roll))
      ctx.emit({
        type: 'loot',
        rollId: roll.id,
        itemId: roll.itemId,
        ...(roll.instance ? { instance: publicInstanceView(roll.instance) } : {}),
        text: `${winnerName} was offline; [[i:${roll.itemId}]] returned to the corpse.`,
        pid,
      });
    return;
  }
  emitLootRollAwarded(ctx, roll, winner.pid);
  grantOrHoldAwardedLoot(
    ctx,
    roll.mobId,
    roll.itemId,
    winner.pid,
    roll.windowEligible,
    roll.instance,
  );
  settleRolledCorpse(ctx, roll.mobId);
}

// pruneCorpseLoot's pending-roll arm keeps an emptied corpse lootable with no
// loot while its rolls run. Once the last one resolves into a winner's bags,
// settle the corpse exactly as if it had been emptied by hand. Without this an
// instance boss stayed lootable for its whole corpse hold (frozen while nobody
// is near) and refused the party's difficulty switch with "loot remains
// inside" (owner report 2026-10-27).
function settleRolledCorpse(ctx: SimContext, mobId: number): void {
  const mob = ctx.entities.get(mobId);
  if (!mob?.dead || !mob.lootable || hasPendingLootRollForMob(ctx, mobId)) return;
  mob.loot ??= { copper: 0, items: [] };
  pruneCorpseLoot(ctx, mob);
}

// Whether `pid` is a currently-connected player the loot hub's addItem/resolve
// machinery can actually grant to. Exactly Sim's private `resolve()` guard
// (both the player record AND the live entity must exist): kept as its own
// helper rather than calling ctx.resolve directly to skip that call's result-
// object allocation here, not because the semantics differ.
function isPidResolvable(ctx: SimContext, pid: number): boolean {
  return ctx.players.has(pid) && ctx.entities.has(pid);
}

function returnLootRollItemToCorpse(ctx: SimContext, roll: PendingLootRoll): void {
  const mob = ctx.entities.get(roll.mobId);
  if (!mob?.dead) return;
  if (!mob.loot) mob.loot = { copper: 0, items: [] };
  const existing = mob.loot.items.find(
    (slot) =>
      slot.openToAll &&
      slot.itemId === roll.itemId &&
      !slot.personalFor &&
      !slot.instance &&
      !roll.instance,
  );
  if (existing) existing.count += 1;
  else
    mob.loot.items.push({
      itemId: roll.itemId,
      count: 1,
      openToAll: true,
      ...(roll.instance ? { instance: cloneItemInstancePayload(roll.instance) } : {}),
    });
  mob.lootable = true;
}

export function lootSlotVisibleTo(slot: LootSlot, pid: number): boolean {
  return slot.openToAll || !slot.personalFor || slot.personalFor.includes(pid);
}

export function hasPendingLootRollForMob(ctx: SimContext, mobId: number): boolean {
  return [...ctx.pendingLootRolls.values()].some((roll) => roll.mobId === mobId);
}

export function pruneCorpseLoot(ctx: SimContext, mob: Entity): void {
  if (!mob.loot) return;
  mob.loot.items = mob.loot.items.filter(
    (s) => s.count > 0 && (!s.personalFor || s.personalFor.length > 0),
  );
  if (mob.loot.copper <= 0 && mob.loot.items.length === 0) {
    if (hasPendingLootRollForMob(ctx, mob.id)) {
      mob.loot = null;
      mob.lootable = true;
      mob.corpseTimer = Math.max(mob.corpseTimer, LOOT_ROLL_TIMEOUT + 2);
      return;
    }
    mob.loot = null;
    // An emptied corpse that still owes an unclaimed harvest stays
    // open for a short grace window (empty loot rows plus the picker; the
    // respawn gate in mob/locomotion.ts collapses it at corpseTimer 0). Only
    // a corpse with both halves consumed, or no harvest half at all, takes
    // the fast arm.
    //
    // "A harvest half" is isHarvestableCorpse, not a tag COUNT (#2513): a corpse
    // whose every family is unmapped (none shipped since #2905 mapped claw and
    // tusk; the fixtures retag one) owes nobody a harvest, because the command
    // boundary now refuses one. Counting its tags
    // here would hold the grace window open for 30 seconds waiting on a claim
    // that can never be spent, which is strictly worse than the pre-#2513
    // world, where a player could at least burn the claim and collapse it.
    // `lootable = false` on the fast arm is the load-bearing write, not the 4:
    // the respawn gate (mob/locomotion.ts) is `respawnTimer <= 0 && (corpseTimer
    // <= 0 || !lootable)`, so an emptied all-unmapped corpse now clears on its
    // respawn timer instead of sitting out the grace window first.
    if (isHarvestableCorpse(MOBS[mob.templateId]?.componentTags) && mob.harvestClaimedBy === null) {
      mob.lootable = true;
      mob.corpseTimer = Math.min(mob.corpseTimer, CORPSE_INTERACT_GRACE_SECONDS);
      return;
    }
    mob.lootable = false;
    // A body that sinks out at the end of its window (mob/boss_corpse_sink.ts) keeps
    // lying for the whole of it: nothing left to take, but no four-second vanish either.
    // After the harvest arm above, so a sinking body that still owes a harvest keeps it.
    if (corpseKeepsBody(MOBS[mob.templateId])) return;
    mob.corpseTimer = Math.min(mob.corpseTimer, 4);
  }
}

// The shared award grant moved to awarded_loot_hold.ts beside the hold that
// gates it; re-exported so interaction.ts and the tests resolve unchanged.
export { grantAwardedLootItem };
