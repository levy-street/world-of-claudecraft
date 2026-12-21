// The Rift Descent: a rift run a party takes on its own seed instead of
// racing the portal's shared one (picked at the portal, rift/runs.ts
// enterRift). It borrows the delve descent's Votives (the same pool, offers,
// picks and Resonances, delves/descent.ts) and Candles, and adds affixes that
// wake as the party goes deeper (content/rift/descent_affixes.ts).
//
// State lives on the RiftInstance (mode, boons, candles, memberOrder, affixes);
// a player's PlayerMeta.delveBoons points at their boon state while they stand
// in the rift, so the stat pass (Sim.playerMods) and the Votive specials read
// it exactly as they do in a delve. delves/descent.ts sweepStaleDelveBoons
// attaches and releases that pointer.
//
// Determinism: every draw here is a run-local Rng off the instance seed, never
// the shared ctx.rng, and a Standard run never reaches this module, so the
// race and the parity goldens draw exactly as before.
//
// This module never imports rift/runs (runs.ts imports it).
//
// src/sim-pure: no DOM/Three, no Math.random/Date.now.

import type { RiftDescentView } from '../../world_api/dungeons';
import {
  RIFT_DESCENT_AFFIX_IDS,
  RIFT_DESCENT_AFFIXES,
  RIFT_DESCENT_TUNING,
  riftDescentAffixCountForFloor,
} from '../content/rift/descent_affixes';
import { riftInstanceOrigin } from '../data';
import {
  delveBansLeft,
  delveMemberSlot,
  delveRespawnPct,
  delveUnlocksForMeta,
  grantCandles,
  newBoonState,
  queueVotiveOffer,
  refreshDelveStats,
  syncCandleMirror,
} from '../delves/descent';
import {
  descentLuck,
  drawShrineChoices,
  VOTIVE_RARITY,
  votiveRuntime,
  votiveStride,
} from '../delves/votive_core';
import {
  descentXpBar,
  onVotiveFloorCleared,
  onVotiveFloorEntered,
  onVotiveRespawn,
  votiveRespawnInPlace,
} from '../delves/votive_effects';
import { dailyRiftBoardId, recordDescentDaily } from '../descent_daily';
import {
  abyssalPressureStacks,
  descentCopperMult,
  endlessLapSeed,
  endlessRiftBoardId,
  pressuredHeal,
  recordDescentEndless,
} from '../endless_descent';
import { recalcPlayerStats } from '../entity';
import { restorePetOnOwnerRevive } from '../pet/pet_owner_revive';
import { aurasSurvivingDeath } from '../resurrection';
import { Rng } from '../rng';
import type { SimContext } from '../sim_context';
import { emptyMoveInput } from '../types';
import { riftDescentFloorCopperMult } from './rift_descent_scaling';
import { generateRiftFloor, isSetPieceRift } from './rift_gen';
import type { RiftInstance } from './types';

const SEED_SALT = 0x5eedd35c;
const AFFIX_SALT = 0x0aff1c5e;
const COPPER_SALT = 0x0c0c0a75;

/** A party's own seed: the portal's seed mixed with the instance's runtime
 * identity, so no two Rift Descents at one portal share a layout. Never 0, and
 * kept under 0x40000000 like every natural portal seed: the top two bits are the
 * Buried Hoard namespace (vault_seed.ts), which a rift seed must never enter. */
export function riftDescentSeed(portalSeed: number, instanceId: number): number {
  const s = (portalSeed ^ SEED_SALT ^ Math.imul(instanceId + 1, 0x9e3779b1)) & 0x3fffffff;
  return s === 0 ? 1 : s;
}

/** Every affix the run will wake, in order, shuffled once from the seed. */
export function riftDescentAffixPlan(seed: number): string[] {
  const rng = new Rng((seed ^ AFFIX_SALT) >>> 0);
  const ids = [...RIFT_DESCENT_AFFIX_IDS];
  for (let i = ids.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids;
}

function members(ctx: SimContext, inst: RiftInstance): number[] {
  return [...inst.memberIds].filter((pid) => ctx.players.has(pid));
}

/** Bring the awake affixes up to what the current floor allows; the party
 * hears about each one that wakes. Called as every floor spawns. */
export function syncRiftDescentAffixes(ctx: SimContext, inst: RiftInstance): void {
  if (inst.mode !== 'descent') return;
  const plan = riftDescentAffixPlan(inst.seed);
  const want = Math.min(plan.length, riftDescentAffixCountForFloor(inst.floorIndex));
  while (inst.affixes.length < want) {
    // The seed changes on a rest floor and every Endless lap, which reshuffles the
    // plan: take the first affix not already awake, never the same one twice.
    const id = plan.find((affix) => !inst.affixes.includes(affix));
    if (!id) break;
    inst.affixes.push(id);
    const def = RIFT_DESCENT_AFFIXES[id];
    if (inst.affixes.length === 1 || !def) continue; // the first is told on entry
    for (const pid of members(ctx, inst)) {
      ctx.emit({
        type: 'log',
        text: `The rift stirs: ${def.name}. ${def.description}`,
        color: '#f9a',
        pid,
      });
    }
  }
}

/** A player arrives in a Rift Descent (first entry or a re-entry). The first
 * time, they get their Candles and a Votive state (plus a starting offer once
 * the Candlewatch rung is unlocked, and catch-up offers when they join a run
 * already under way). Every entry re-points their PlayerMeta at that state. */
export function joinRiftDescent(ctx: SimContext, inst: RiftInstance, pid: number): void {
  const meta = ctx.players.get(pid);
  if (!meta || inst.mode !== 'descent') return;
  let b = inst.boons[pid];
  if (!b) {
    const unlocks = delveUnlocksForMeta(meta);
    b = newBoonState({ seed: inst.seed, slot: inst.slot, delveId: '' }, unlocks);
    b.riftInstanceId = inst.instanceId;
    inst.boons[pid] = b;
    if (!inst.memberOrder.includes(pid)) inst.memberOrder.push(pid);
    inst.candles[pid] ??= RIFT_DESCENT_TUNING.startingCandles;
    if (inst.floorIndex === 0 && unlocks.includes('candlewatch')) {
      queueVotiveOffer(ctx, inst, pid, 0);
    }
    const catchUp = Math.min(2, inst.floorIndex);
    for (let i = 0; i < catchUp; i++) queueVotiveOffer(ctx, inst, pid, inst.floorIndex - 1);
    const awake = inst.affixes.map((id) => RIFT_DESCENT_AFFIXES[id]?.name).filter(Boolean);
    ctx.emit({
      type: 'log',
      text:
        `A Rift Descent: this rift is yours alone and no race is run. ` +
        (riftCandlesLit(inst) ? `Candles: ${inst.candles[pid]}. ` : '') +
        `Awake: ${awake.join(', ') || 'nothing yet'}.`,
      color: '#f9a',
      pid,
    });
  }
  if (meta.delveBoons !== b) {
    meta.delveBoons = b;
    const e = ctx.entities.get(pid);
    if (e && b.votives.length > 0) {
      const frac = e.maxHp > 0 ? e.hp / e.maxHp : 1;
      recalcPlayerStats(e, meta.cls, meta.equipment, ctx.playerMods(meta), meta.equipmentInstance);
      e.hp = e.dead ? 0 : Math.max(1, Math.round(e.maxHp * frac));
    }
  }
}

/** True when `pid` belongs to this Rift Descent and has no Candle left: they
 * may not step back in (rift/runs.ts enterRift denies them). */
export function riftDescentCandlesOut(inst: RiftInstance, pid: number): boolean {
  return riftCandlesLit(inst) && inst.boons[pid] !== undefined && (inst.candles[pid] ?? 0) <= 0;
}

/** Candles only burn once a Rift Descent goes Endless. Its first floors play as a
 * normal rift: a death goes to the graveyard and the player walks back in. The
 * count is still kept (Votives may add to it), so Endless starts with it. A Daily
 * Rift is a scored board, so its Candles burn from the first floor as before. */
export function riftCandlesLit(inst: RiftInstance): boolean {
  return inst.mode === 'descent' && (inst.endless !== null || inst.daily !== null);
}

/**
 * A floor fell and its way down opened. Everyone in the run banks a slice of
 * XP (living members only) and copper, the floor-heal Votives restore, and each
 * player is offered a Votive for the next floor.
 */
export function onRiftDescentFloorCleared(ctx: SimContext, inst: RiftInstance, boss = false): void {
  if (inst.mode !== 'descent') return;
  const t = RIFT_DESCENT_TUNING;
  for (const pid of members(ctx, inst)) {
    const meta = ctx.players.get(pid);
    const e = ctx.entities.get(pid);
    if (!meta || !e || !inst.boons[pid]) continue;
    const fxr = onVotiveFloorCleared(ctx, e, inst.boons[pid], true, false);
    if (fxr.candles > 0) grantCandles(inst, pid, fxr.candles);
    refreshDelveStats(ctx, meta);
    const xp = Math.round(descentXpBar(e) * t.floorXpPct * fxr.xpMult);
    const rng = new Rng(
      (inst.seed ^
        COPPER_SALT ^
        Math.imul(inst.floorIndex + 1, 0x9e3779b1) ^
        delveMemberSlot(inst, pid)) >>>
        0,
    );
    const spread = 1 + (rng.next() * 2 - 1) * t.floorCopperSpread;
    const copper = Math.max(
      1,
      Math.round(
        inst.baseLevel *
          t.floorCopperPerLevel *
          spread *
          fxr.copperMult *
          descentCopperMult(inst.endless) *
          riftDescentFloorCopperMult(inst),
      ),
    );
    if (xp > 0 && !e.dead) ctx.grantXp(xp, meta);
    meta.copper += copper;
    const heal = pressuredHeal(meta.delveBoons, meta.delveBoons?.special.floorHealPct ?? 0);
    if (heal > 0 && !e.dead) {
      e.hp = Math.min(e.maxHp, e.hp + Math.round(e.maxHp * heal));
      if (e.resourceType === 'mana') {
        e.resource = Math.min(e.maxResource, e.resource + Math.round(e.maxResource * heal));
      }
    }
    ctx.emit({
      type: 'log',
      text: `Floor ${riftDescentDepth(inst)} cleared: you bank ${xp} experience and ${copper} copper.`,
      color: '#f9a',
      pid,
    });
    // A boss's offer always shows VOTIVE_RARITY.bossSCards S tier cards.
    queueVotiveOffer(
      ctx,
      inst,
      pid,
      inst.floorIndex,
      undefined,
      boss ? VOTIVE_RARITY.bossSCards : 0,
    );
  }
  scoreRiftEndless(ctx, inst);
}

/** The final boss of a Rift Descent fell (rift/runs.ts completeRiftClear pays
 * the rank's clear gear; there is no race to claim). Its floor banks and offers
 * a Votive like every other floor (as a delve's last floor does), so a party
 * that goes on into Endless carries the pick with it. */
export function onRiftDescentCleared(ctx: SimContext, inst: RiftInstance): void {
  onRiftDescentFloorCleared(ctx, inst, true);
  for (const pid of members(ctx, inst)) {
    scoreRiftDaily(ctx, inst, pid, true);
    const votives = inst.boons[pid]?.votives.length ?? 0;
    ctx.emit({
      type: 'log',
      text: `You conquered the Rift Descent with ${votives} Votive${votives === 1 ? '' : 's'} lit.`,
      color: '#ffd76a',
      pid,
    });
    // Endless: the last floor fell, so the party may keep going (the HUD asks).
    if (inst.endless === null) {
      ctx.emit({ type: 'endlessPrompt', pid, kind: 'rift', depth: inst.floorCount });
    }
  }
}

/**
 * Releasing the spirit inside a Rift Descent: with a Candle left the player
 * rises at the current floor's entry (the delve descent's rule); with none the
 * caller sends them to the graveyard as usual, and they may not return.
 * Returns true when this handled the release.
 */
export function releaseSpiritInRiftDescent(ctx: SimContext, pid: number): boolean {
  const r = ctx.resolve(pid);
  if (!r?.e.dead || r.e.ghost) return false;
  let inst: RiftInstance | null = null;
  for (const candidate of ctx.riftInstances) {
    if (candidate.partyKey === null || candidate.mode !== 'descent') continue;
    if (candidate.boons[pid] && candidate.memberIds.has(pid)) {
      inst = candidate;
      break;
    }
  }
  // Before Endless a death is a normal rift death: the graveyard, then walk back in.
  if (!inst || !riftCandlesLit(inst)) return false;
  const have = inst.candles[pid] ?? 0;
  const everyone = members(ctx, inst);
  if (have <= 0) {
    scoreRiftDaily(ctx, inst, pid, false);
    for (const member of everyone) {
      ctx.emit({
        type: 'log',
        text: `${r.e.name} has no Candle left and is lost to the rift.`,
        color: '#f66',
        pid: member,
      });
    }
    return false;
  }
  inst.candles[pid] = have - 1;
  inst.candlesSpent[pid] = (inst.candlesSpent[pid] ?? 0) + 1;
  syncCandleMirror(inst, pid);
  for (const member of everyone) {
    ctx.emit({ type: 'delveCandleSpent', candlesLeft: have - 1, playerId: pid, pid: member });
  }
  const p = r.e;
  const origin = riftInstanceOrigin(inst.slot, inst.floorIndex);
  const floor = generateRiftFloor(inst.seed, inst.baseLevel, inst.floorIndex, inst.upgrade);
  p.dead = false;
  // Phoenix Rise: rise where you fell instead of at the floor entry.
  if (!votiveRespawnInPlace(inst.boons[pid])) {
    p.pos = ctx.groundPos(origin.x + floor.entry.x, origin.z + floor.entry.z);
  }
  p.prevPos = { ...p.pos };
  ctx.rebucket(p);
  p.facing = 0;
  p.prevFacing = 0;
  Object.assign(r.meta.moveInput, emptyMoveInput());
  p.auras = aurasSurvivingDeath(p.auras);
  p.ccDr.clear();
  recalcPlayerStats(
    p,
    r.meta.cls,
    r.meta.equipment,
    ctx.playerMods(r.meta),
    r.meta.equipmentInstance,
  );
  const pct = delveRespawnPct(r.meta);
  p.hp = Math.max(1, Math.round(p.maxHp * pct));
  p.resource =
    p.resourceType === 'mana'
      ? Math.round(p.maxResource * pct)
      : p.resourceType === 'energy' || p.resourceType === 'focus'
        ? 100
        : 0;
  p.targetId = null;
  p.combatTimer = 99;
  p.inCombat = false;
  restorePetOnOwnerRevive(ctx, p);
  onVotiveRespawn(ctx, p, inst.boons[pid]);
  ctx.emit({
    type: 'log',
    text: `A Candle gutters out and you rise again (${have - 1} left).`,
    color: '#f9a',
    pid,
  });
  ctx.refreshRiftStateFor(pid);
  return true;
}

/** What the client shows of a Rift Descent for `pid` (null on a Standard run). */
export function riftDescentView(
  ctx: SimContext,
  inst: RiftInstance,
  pid: number,
): RiftDescentView | null {
  if (inst.mode !== 'descent') return null;
  const b = inst.boons[pid];
  const planned = Math.min(RIFT_DESCENT_TUNING.maxAffixes, RIFT_DESCENT_AFFIX_IDS.length);
  return {
    candles: inst.candles[pid] ?? 0,
    candlesLit: riftCandlesLit(inst),
    resting: !!inst.rest,
    party: members(ctx, inst)
      .filter((member) => member !== pid)
      .map((member) => ({ playerId: member, candles: inst.candles[member] ?? 0 })),
    votives: b ? [...b.votives] : [],
    resonance: b ? [...b.resonance] : [],
    offer: b?.offers[0] ? { ...b.offers[0], choices: [...b.offers[0].choices] } : null,
    offersPending: Math.max(0, (b?.offers.length ?? 0) - 1),
    rerolls: b?.rerolls ?? 0,
    bans: delveBansLeft(b),
    affixes: [...inst.affixes],
    affixesPending: Math.max(0, planned - inst.affixes.length),
    endless: inst.endless,
    pressure: abyssalPressureStacks(inst.endless ?? 0),
    luck: b ? descentLuck(b) : 1,
    luckFloors: b ? votiveRuntime(b).floorsCleared : 0,
    // The counters some Votives scale on, for their live tooltip lines (a delve
    // sends the same three in descentWire).
    eliteKills: b ? votiveRuntime(b).eliteKills : 0,
    candlesSpent: inst.candlesSpent[pid] ?? 0,
    stride: b ? votiveStride(b) : 0,
    depth: riftDescentDepth(inst),
  };
}

/** A Daily Rift ended for this player (a clear, or no Candle left): its depth and
 *  time go on the rank's board once. Not a Daily, or already scored: nothing. */
export function scoreRiftDaily(
  ctx: SimContext,
  inst: RiftInstance,
  pid: number,
  cleared: boolean,
): void {
  if (!inst.daily || inst.tier === null || inst.dailyScored.includes(pid)) return;
  const meta = ctx.players.get(pid);
  if (!meta) return;
  inst.dailyScored.push(pid);
  recordDescentDaily(ctx, meta, dailyRiftBoardId(inst.tier), inst.daily, {
    depth: cleared ? inst.floorCount : inst.floorIndex,
    floors: inst.floorCount,
    seconds: (inst.finishedAt ?? ctx.time) - inst.startedAt,
    cleared,
  });
}

/** The run is closing: everyone who walked away mid-run is scored where they left it. */
export function scoreRiftDailyLeftovers(ctx: SimContext, inst: RiftInstance): void {
  for (const pid of inst.memberOrder) scoreRiftDaily(ctx, inst, pid, false);
}

/** The floor the party stands on, counted through the endless climb (1-based). */
export function riftDescentDepth(inst: RiftInstance): number {
  return inst.endless !== null && inst.endless > 0
    ? inst.endlessStartDepth + inst.endless
    : inst.floorIndex + 1;
}

/** An endless floor fell: every member's last floor completed goes to the rank's
 *  Endless board (a rankless dev portal has none). */
export function scoreRiftEndless(ctx: SimContext, inst: RiftInstance): void {
  if (inst.endless === null || inst.endless <= 0 || inst.tier === null) return;
  const board = endlessRiftBoardId(inst.tier);
  for (const pid of members(ctx, inst)) {
    const meta = ctx.players.get(pid);
    if (meta) recordDescentEndless(ctx, meta, board, riftDescentDepth(inst));
  }
}

/**
 * Yes to Endless on a cleared Rift Descent: the climb starts from the run's seed,
 * level and floor count. The caller (rift/runs.ts) opens the way down beside the
 * egress; every later lap of floors takes a fresh seed off this one.
 */
export function startRiftEndless(ctx: SimContext, inst: RiftInstance): boolean {
  if (inst.mode !== 'descent' || inst.outcome !== 'won' || inst.endless !== null) return false;
  inst.endless = 0;
  inst.endlessLap = 0;
  inst.endlessBaseSeed = inst.seed;
  inst.endlessBaseLevel = inst.baseLevel;
  inst.endlessStartDepth = inst.floorCount;
  for (const pid of members(ctx, inst)) {
    ctx.emit({
      type: 'log',
      text:
        `The rift does not end here. A way down tears open beside the egress. ` +
        `Your Candles are lit (${inst.candles[pid] ?? 0}): from here, a death spends one.`,
      color: '#d9c7ff',
      pid,
    });
  }
  return true;
}

/** A Rift Descent moved to a fresh floor: reset each member's per-floor Votive
 * bookkeeping and raise Pilot Light (delves/votive_effects.ts). */
export function onRiftDescentFloorEntered(ctx: SimContext, inst: RiftInstance): void {
  if (inst.mode !== 'descent') return;
  for (const [pid, b] of Object.entries(inst.boons)) {
    const e = ctx.entities.get(Number(pid));
    if (e && inst.memberIds.has(e.id)) onVotiveFloorEntered(ctx, e, b);
  }
}

// ----- rest floors -----------------------------------------------------------

/** A rest floor comes after every this many floors of a Rift Descent's depth. */
export const RIFT_REST_EVERY = 10;
/** Who keeps shop on a rest floor (content/faction_vendors.ts). */
export const RIFT_REST_VENDOR_ID = 'npc_rift_watch_quartermaster';

/** True when leaving this floor should lead to a rest floor first: the depth just
 *  cleared is a multiple of RIFT_REST_EVERY and has not had its rest yet. */
export function riftRestDue(inst: RiftInstance): boolean {
  if (inst.mode !== 'descent' || inst.vault || inst.rest) return false;
  const depth = riftDescentDepth(inst);
  return depth > 0 && depth % RIFT_REST_EVERY === 0 && inst.lastRestDepth !== depth;
}

/** A rest floor lights one Candle for each member, up to their Candle cap; only
 *  someone who actually gained one hears about it. */
export function grantRiftRestCandle(ctx: SimContext, inst: RiftInstance): void {
  if (inst.mode !== 'descent') return;
  for (const pid of members(ctx, inst)) {
    const before = inst.candles[pid] ?? 0;
    grantCandles(inst, pid, 1);
    if ((inst.candles[pid] ?? 0) > before)
      ctx.emit({ type: 'log', text: 'You rest and light a Candle.', color: '#ffd27a', pid });
  }
}

/** The rest floor's seed: an Endless-namespace seed (so the floor carries no
 *  environmental mechanics, rift/vault_seed.ts) of its own, never the set piece. */
export function riftRestSeed(inst: RiftInstance): number {
  const depth = riftDescentDepth(inst);
  for (let salt = 0; salt < 16; salt++) {
    const seed = endlessLapSeed((inst.seed ^ 0x2e57f100 ^ salt) >>> 0, depth);
    if (!isSetPieceRift(seed, inst.baseLevel)) return seed;
  }
  return endlessLapSeed(inst.seed, depth);
}

/** Kneeling at a rest floor's Wayside Shrine: Rest or an Omen, once per rest
 *  floor (delves/descent.ts delveShrineChoose resolves the pick). */
export function useRiftRestShrine(ctx: SimContext, pid?: number): void {
  const r = ctx.resolve(pid);
  if (!r || r.e.dead) return;
  const id = r.meta.entityId;
  const inst = ctx.riftInstances.find((c) => c.rest && c.boons[id] && c.memberIds.has(id));
  if (!inst) return;
  const b = inst.boons[id];
  if (b.shrineUsed) {
    ctx.error(id, 'You have already knelt at this shrine.');
    return;
  }
  b.shrine ??= drawShrineChoices(
    inst.seed,
    delveMemberSlot(inst, id),
    riftDescentDepth(inst),
    delveUnlocksForMeta(r.meta),
  );
  b.rev += 1;
  ctx.emit({ type: 'delveShrineOffer', choices: [...b.shrine], pid: id });
}
