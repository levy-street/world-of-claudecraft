// The roguelike descent system (docs/prd/delves-roguelike.md): per-player
// Votives, Omens, Candles and offers; floor-clear banking; the shrine; the
// failed-run settlement; and the wire projection the HUD reads. A sibling of
// runs.ts behind the SimContext seam: state lives on the DelveRun (and the
// PlayerMeta.delveBoons pointer into it), this module holds functions only.
//
// Determinism: every draw here comes from a run-local Rng derived from the run
// seed (votive_core.ts and the copper stream below), never the shared ctx.rng,
// so the descent never perturbs the shared draw order the parity gate pins.
//
// src/sim-pure: no DOM/Three, no Math.random/Date.now (tests/architecture.test.ts).

import type { DelveRunInfo } from '../../world_api';
import { CURSED_ALTAR, PACT_CURSES, weeklyTwist } from '../content/delves/descent_extras';
import {
  DESCENT_FLOOR_CYCLE,
  DESCENT_RANK_TUNING,
  DESCENT_TUNING,
  ENDLESS_MILESTONES,
  STANDARD_DELVE_CANDLES,
} from '../content/delves/escalation';
import { PERIL_REWARD } from '../content/delves/perilous_paths';
import {
  DELVE_OMENS,
  DELVE_RESONANCES,
  DELVE_SHRINE_REST,
  DELVE_VOTIVES,
  DESCENT_UNLOCKS,
  type DescentUnlockId,
} from '../content/delves/votives';
import { DELVES, isDelvePos } from '../data';
import * as deedsMod from '../deeds';
import { dailyDelveBoardId, recordDescentDaily, weeklyDelveBoardId } from '../descent_daily';
import { stampDescentBest } from '../descent_tier';
import {
  abyssalPressureStacks,
  descentTierCopperMult,
  endlessDelveBoardId,
  endlessLevelBonus,
  pressuredHeal,
  recordDescentEndless,
} from '../endless_descent';
import { recalcPlayerStats } from '../entity';
import { Rng } from '../rng';
import type { PlayerMeta } from '../sim';
import type { SimContext } from '../sim_context';
import type {
  DelveBoonState,
  DelveFloorKind,
  DelveFloorPlan,
  DelveRun,
  DelveVotiveOffer,
  DelveVotiveTier,
  DelveVow,
  DescentRank,
  Entity,
} from '../types';
import { MAX_LEVEL } from '../types';
import { DELVE_DAILY_FULL_CLEARS, delveBonusMarksFor, refreshDelveDaily } from './daily_window';
import {
  ALTAR_LEAVE,
  activeCombos,
  altarChoices,
  isCursedRest,
  parseBargain,
} from './descent_extras';
import { codexCleared, codexCombo, codexDepth, codexTaken } from './descent_journal';
import { endlessPayShare } from './descent_levels';
import {
  DESCENT_LEVEL_STEP,
  descentEnemyLevel,
  descentLevelSteps,
  isDescentRun,
} from './descent_mob';
import { readPace, startFloorClock, stopFloorClock } from './descent_pace';
import { canSaveDescent } from './descent_save';
import { delveActiveAffixCount, delveDepthAt, descentFloorBoss } from './floor_plan';
import { betPrize, PACT_BET, parseBetChoice, rollPrismatic, settleBet } from './pact_bet';
import { activeEvolutions } from './pact_evolutions';
import {
  afterBurning,
  FORGE_BURNS,
  FORGE_OPEN,
  type ForgeDeal,
  forgeAllows,
  parseForgeChoice,
} from './pact_forge';
import {
  isPathOffer,
  PATH_SAFE,
  pathChoiceId,
  perilAhead,
  perilEndsHere,
  perilOf,
  perilOfChoice,
} from './perilous_path';
import {
  bestTier,
  boonsTouchMods,
  descentLuck,
  descentUnlocksFor,
  drawShrineChoices,
  drawVotiveChoices,
  heldCount,
  leadingVow,
  missingResonance,
  resonanceStacks,
  sumBoonSpecial,
  VOTIVE_RARITY,
  type VotiveDrawInput,
  votiveDrawSeed,
  votiveRuntime,
  votiveStride,
} from './votive_core';
import {
  clearVotiveAuras,
  descentXpBar,
  isTierAtLeast,
  onVotiveFloorCleared,
  onVotiveFloorEntered,
  votiveRespawnPct,
  votiveTick,
} from './votive_effects';

const FLOOR_COPPER_SALT = 0x0c0ffe75;

// ----- floor plan accessors ---------------------------------------------------

/** The floor the party is on (null for a free slot or a pre-descent run). */
export function currentDelveFloor(run: DelveRun): DelveFloorPlan | null {
  return run.floors[run.floorIndex] ?? null;
}

/** True on the descent's last floor (the finale). */
export function isDelveFinaleFloor(run: DelveRun): boolean {
  if (run.floors.length > 0) return run.floorIndex >= run.floors.length - 1;
  return run.moduleIndex >= run.modules.length - 1;
}

/**
 * The slot's two-bay physical chain for a floor: the current floor's module in
 * bay floorIndex % 2 and the NEXT floor's module pre-staged in the other bay,
 * so its interior is built (render) and its colliders are known (sim and the
 * client predictor) before the party walks through. On the finale the other
 * bay keeps the floor just left.
 */
export function delveBayWindow(floors: readonly DelveFloorPlan[], floorIndex: number): string[] {
  const here = floors[floorIndex]?.moduleId ?? floors[0]?.moduleId ?? '';
  const other = floors[floorIndex + 1]?.moduleId ?? floors[floorIndex - 1]?.moduleId ?? here;
  return floorIndex % 2 === 0 ? [here, other] : [other, here];
}

/**
 * Stage an exact room chain on a claimed run: one floor per module (the delve's
 * finale module is the finale; every other room a plain fight at the tier's
 * level bonus, no depth scaling), starting on the first. For tests and dev
 * tooling that need a specific room; a real descent builds its plan from the
 * seed (floor_plan.ts).
 */
export function stageDelveFloors(run: DelveRun, moduleIds: readonly string[]): void {
  const delve = DELVES[run.delveId];
  const tier = delve?.tiers.find((t) => t.id === run.tierId) ?? delve?.tiers[0];
  run.floors = moduleIds.map((moduleId) => ({
    kind: moduleId === delve?.finaleModuleId ? 'finale' : 'combat',
    moduleId,
    levelBonus: tier?.enemyLevelBonus ?? 0,
    scalePct: 0,
  }));
  run.floorIndex = 0;
  run.modules = delveBayWindow(run.floors, 0);
  run.moduleIndex = 0;
}

// ----- unlocks ---------------------------------------------------------------

export function delveUnlocksForMeta(meta: PlayerMeta): DescentUnlockId[] {
  const out = ladderUnlocksForMeta(meta);
  // The Endless milestones ride on their deeds.
  for (const m of ENDLESS_MILESTONES) {
    if (m.unlock && meta.deedsEarned?.has(m.deedId)) out.push(m.unlock);
  }
  return out;
}

/** The descent ladder's rungs alone (DESCENT_UNLOCKS), without the milestones. */
function ladderUnlocksForMeta(meta: PlayerMeta): DescentUnlockId[] {
  return descentUnlocksFor({ delveDeepest: meta.delveDeepest, delveClears: meta.delveClears });
}

/** Emit a delveUnlock for every rung earned since `before`. */
function announceNewUnlocks(
  ctx: SimContext,
  meta: PlayerMeta,
  before: readonly DescentUnlockId[],
): void {
  const now = ladderUnlocksForMeta(meta);
  for (const id of now) {
    if (!before.includes(id)) ctx.emit({ type: 'delveUnlock', unlockId: id, pid: meta.entityId });
  }
  deedsMod.onDescentUnlocksForDeeds(ctx, meta, now.length, DESCENT_UNLOCKS.length);
}

/** Exported for the finish path in runs.ts (a clear can earn a rung too). */
export function announceDescentUnlocks(
  ctx: SimContext,
  meta: PlayerMeta,
  before: readonly DescentUnlockId[],
): void {
  announceNewUnlocks(ctx, meta, before);
}

// ----- per-player state --------------------------------------------------------

/** What the Votive offers, picks and Candles need from a delve run. */
export type VotiveHost = Pick<
  DelveRun,
  'seed' | 'boons' | 'candles' | 'candlesSpent' | 'memberOrder' | 'twist' | 'endless'
>;

/** A player's join slot in the run (stable across party reshuffles). */
export function delveMemberSlot(run: VotiveHost, pid: number): number {
  const at = run.memberOrder.indexOf(pid);
  return at >= 0 ? at : run.memberOrder.length;
}

export function newBoonState(
  run: { seed: number; slot: number; delveId: string },
  unlocks: readonly DescentUnlockId[],
): DelveBoonState {
  return {
    runSeed: run.seed,
    runSlot: run.slot,
    delveId: run.delveId,
    votives: [],
    omen: null,
    offers: [],
    rerolls:
      (unlocks.includes('kindling') ? DESCENT_TUNING.rerollsWhenUnlocked : 0) +
      (unlocks.includes('deep_50') ? 1 : 0),
    // Endless milestones: Into the Deep's extra ban, Riftbound's four-card first offer.
    ...(unlocks.includes('deep_25') ? { extraBans: 1 } : {}),
    ...(unlocks.includes('deep_100') ? { firstOfferCards: 4 } : {}),
    draws: 0,
    resonance: [],
    shrine: null,
    shrineUsed: false,
    special: {},
    rev: 0,
    cache: null,
  };
}

/** Re-bake a player's derived stats after their descent modifiers changed,
 * keeping the health fraction (a +max health pick grows the bar, never heals). */
export function refreshDelveStats(ctx: SimContext, meta: PlayerMeta): void {
  const e = ctx.entities.get(meta.entityId);
  if (!e) return;
  const frac = e.maxHp > 0 ? e.hp / e.maxHp : 1;
  recalcPlayerStats(e, meta.cls, meta.equipment, ctx.playerMods(meta), meta.equipmentInstance);
  e.hp = e.dead ? 0 : Math.max(1, Math.round(e.maxHp * frac));
}

/**
 * A player arrives in a run (first entry or a re-entry). The first time, they
 * get their Candles, a boon state, a starting Tallow offer once the Candlewatch
 * rung is unlocked, and catch-up offers when they join a descent already under
 * way. Re-entering only re-points the PlayerMeta at the state they left.
 */
export function joinDelveDescent(ctx: SimContext, run: DelveRun, pid: number): void {
  const meta = ctx.players.get(pid);
  if (!meta || run.floors.length === 0) return;
  if (run.mode === 'standard') {
    // The classic run: no Votives, offers or Omens. One Candle is the old
    // two-death rule (the first death respawns, the second ends the run).
    if (!run.memberOrder.includes(pid)) run.memberOrder.push(pid);
    run.candles[pid] ??= STANDARD_DELVE_CANDLES;
    return;
  }
  let b = run.boons[pid];
  if (!b) {
    const unlocks = delveUnlocksForMeta(meta);
    b = newBoonState(run, unlocks);
    run.boons[pid] = b;
    if (!run.memberOrder.includes(pid)) run.memberOrder.push(pid);
    // No Light Remains (Endless 75): a second starting Candle.
    const twist = weeklyTwist(run.twist);
    run.candles[pid] ??= twist?.noCandles
      ? 0
      : DESCENT_TUNING.startingCandles + (unlocks.includes('deep_75') ? 1 : 0);
    if (twist?.luck) b.luckEarned = twist.luck;
    b.bestBefore = meta.delveDeepest;
    if ((ctx.entities.get(pid)?.level ?? MAX_LEVEL) < MAX_LEVEL) b.leveling = true;
    if (run.floorIndex === 0 && unlocks.includes('candlewatch')) {
      queueVotiveOffer(ctx, run, pid, 0);
    }
    const votiveFloorsCleared = run.floors
      .slice(0, run.floorIndex)
      .filter((f) => f.kind === 'combat' || f.kind === 'elite').length;
    const catchUp = Math.min(DESCENT_TUNING.maxCatchUpOffers, votiveFloorsCleared);
    for (let i = 0; i < catchUp; i++) queueVotiveOffer(ctx, run, pid, run.floorIndex - 1);
  }
  if (meta.delveBoons !== b) {
    meta.delveBoons = b;
    // Only re-bake when the held boons change the modifiers: a fresh join holds
    // none, and re-baking would reset stats for nothing.
    if (boonsTouchMods(b)) refreshDelveStats(ctx, meta);
  }
}

/** Detach a player from their descent boons (they left, failed or finished). */
export function releaseDelveBoons(ctx: SimContext, meta: PlayerMeta): void {
  const b = meta.delveBoons;
  if (!b) return;
  meta.delveBoons = null;
  const e = ctx.entities.get(meta.entityId);
  if (e) clearVotiveAuras(e);
  refreshDelveStats(ctx, meta);
}

/** Once a second: drop any boon pointer whose run no longer holds the player
 * (a disconnect sweep, a party rebind, a slot freed under them). Catches every
 * exit path the explicit releases might miss, so a Votive can never leak out
 * of the descent. */
export function sweepStaleDelveBoons(ctx: SimContext): void {
  for (const meta of ctx.players.values()) {
    const b = meta.delveBoons;
    if (!b) {
      // Re-attach a player the run still holds but whose pointer was lost (a
      // reconnect rebuilds PlayerMeta, a party rebind skips enterDelve).
      const e = ctx.entities.get(meta.entityId);
      if (!e || !isDelvePos(e.pos.x)) continue;
      const run = ctx.delveRunForPlayer(meta.entityId);
      const held = run?.boons[meta.entityId];
      if (held && held.runSeed === run.seed) {
        meta.delveBoons = held;
        if (boonsTouchMods(held)) refreshDelveStats(ctx, meta);
      }
      continue;
    }
    const run = ctx.delveRunForPlayer(meta.entityId);
    if (run && run.boons[meta.entityId] === b && run.seed === b.runSeed) continue;
    releaseDelveBoons(ctx, meta);
  }
  // The reactive Votives' once-a-second pass (delves/votive_effects.ts).
  for (const meta of ctx.players.values()) if (meta.delveBoons) votiveTick(ctx, meta);
}

// ----- offers and picks --------------------------------------------------------

/** What an offer promises, kept on it so a Rekindle or a ban keeps the promise. */
type OfferPromise = Pick<DelveVotiveOffer, 'guaranteedS' | 'guaranteedA' | 'spread' | 'pieces'>;

/** Queue a Votive offer. `forceTier` makes every card that tier (Shrine
 * Blessing); otherwise each card rolls its tier from Luck and depth. */
export function queueVotiveOffer(
  ctx: SimContext,
  run: VotiveHost,
  pid: number,
  floorIndex: number,
  forceTier?: DelveVotiveTier,
  promise: OfferPromise = {},
): void {
  const meta = ctx.players.get(pid);
  const b = run.boons[pid];
  if (!meta || !b) return;
  const offer = drawOffer(run, pid, meta, b, Math.max(0, floorIndex), forceTier, promise);
  if (offer.choices.length === 0) return;
  b.offers.push(offer);
  ctx.emit({ type: 'delveVotiveOffer', floorIndex: offer.floorIndex, tier: offer.tier, pid });
}

/** Everything one draw reads from the player's state (Luck, depth, card count). */
function drawInput(
  run: VotiveHost,
  pid: number,
  meta: PlayerMeta,
  b: DelveBoonState,
  forceTier?: DelveVotiveTier,
): VotiveDrawInput {
  const sp = b.special;
  const luck = descentLuck(b);
  const twist = weeklyTwist(run.twist);
  let cards = VOTIVE_RARITY.cards + Math.round(sp.extraCards ?? 0) + (twist?.extraCards ?? 0);
  if (sp.snakeEyes && luck >= VOTIVE_RARITY.snakeEyesLuck) cards += Math.round(sp.snakeEyes);
  if ((b.smallOffers ?? 0) > 0) cards = 2;
  // Riftbound (Endless 100): the run's first offer shows four cards.
  if (b.draws === 0 && b.firstOfferCards) cards = Math.max(cards, b.firstOfferCards);
  return {
    seed: votiveDrawSeed(run.seed, delveMemberSlot(run, pid), b.draws),
    cls: meta.cls,
    role: meta.talentMods.role,
    owned: b.votives,
    unlocks: delveUnlocksForMeta(meta),
    luck,
    floorsCleared: votiveRuntime(b).floorsCleared,
    cards: Math.min(VOTIVE_RARITY.maxCards, cards),
    jackpot: Math.round(sp.jackpot ?? 0),
    wheel: Math.round(sp.wheel ?? 0),
    forceTier,
    // Loaded Dice; an offer of one fixed tier has no room for it.
    pieces: forceTier ? 0 : Math.round(sp.pieceCards ?? 0),
    // From the rest floor behind the finale on, before the first Endless fight.
    endless: !!run.endless,
    // A banned Votive never comes back this run.
    exclude: b.banned ?? [],
    vow: twist?.vow,
  };
}

function drawOffer(
  run: VotiveHost,
  pid: number,
  meta: PlayerMeta,
  b: DelveBoonState,
  floorIndex: number,
  forceTier?: DelveVotiveTier,
  promise: OfferPromise = {},
): DelveVotiveOffer {
  const input = drawInput(run, pid, meta, b, forceTier);
  const choices = drawVotiveChoices({
    ...input,
    ...promise,
    pieces: Math.max(input.pieces ?? 0, promise.pieces ?? 0),
  });
  b.draws += 1;
  // Loaded Wick: the small offer is spent once it is drawn.
  if ((b.smallOffers ?? 0) > 0 && !forceTier) b.smallOffers = (b.smallOffers ?? 0) - 1;
  return {
    floorIndex,
    tier: bestTier(choices),
    choices,
    ...promise,
    ...prismaticOf(rollPrismatic(input.seed, choices)),
    serial: b.draws,
  };
}

/** An offer's Prismatic cards, left out when there are none. */
function prismaticOf(ids: string[]): Pick<DelveVotiveOffer, 'prismatic'> {
  return { prismatic: ids.length > 0 ? ids : undefined };
}

function boonsFor(
  ctx: SimContext,
  pid?: number,
): {
  run: VotiveHost;
  members: number[];
  b: DelveBoonState;
  meta: PlayerMeta;
  e: Entity;
} | null {
  const r = ctx.resolve(pid);
  if (!r) return null;
  const id = r.meta.entityId;
  const run = ctx.delveRunForPlayer(id);
  const b = run?.boons[id];
  if (run && b) {
    return { run, members: runMembers(ctx, run), b, meta: r.meta, e: r.e };
  }
  return null;
}

/** Light one Votive from the front offer, or bet it (pact_bet.ts betChoiceId). */
export function delveVotivePick(ctx: SimContext, choiceId: string, pid?: number): void {
  const s = boonsFor(ctx, pid);
  if (!s) return;
  const { b, meta } = s;
  const bet = parseBetChoice(choiceId);
  const votiveId = bet ?? choiceId;
  const offer = b.offers[0];
  if (!offer) {
    ctx.error(meta.entityId, 'You have no Pact to choose right now.');
    return;
  }
  if (!offer.choices.includes(votiveId) || !DELVE_VOTIVES[votiveId]) {
    ctx.error(meta.entityId, 'That Pact is not on offer.');
    return;
  }
  if (bet) {
    betPact(ctx, s, offer, bet);
    return;
  }
  b.offers.shift();
  takePact(ctx, s, votiveId, offer.prismatic?.includes(votiveId));
}

/** Double or Nothing: flip a coin on one card of the front offer. A win replaces the
 *  whole offer with the risen card, to take or bet again; a loss ends the offer. */
function betPact(ctx: SimContext, s: PactTaker, offer: DelveVotiveOffer, pactId: string): void {
  const { run, b, meta } = s;
  const pid = meta.entityId;
  if (!betPrize(offer, pactId)) {
    ctx.error(pid, 'That Pact cannot be bet.');
    return;
  }
  const won = settleBet(drawInput(run, pid, meta, b), offer, pactId);
  b.draws += 1;
  b.offers.shift();
  if (won) {
    b.offers.unshift({
      floorIndex: offer.floorIndex,
      tier: bestTier([won.pactId]),
      choices: [won.pactId],
      ...prismaticOf(won.prismatic ? [won.pactId] : []),
      bet: (offer.bet ?? 0) + 1,
      serial: b.draws,
    });
  }
  b.rev += 1;
  ctx.emit({ type: 'descentBet', pactId, won: won?.pactId ?? null, pid });
}

/** Hand a player one Pact outside any offer (the /dev pact command). */
export function grantPact(ctx: SimContext, votiveId: string, pid: number): void {
  const s = boonsFor(ctx, pid);
  if (s && DELVE_VOTIVES[votiveId]) takePact(ctx, s, votiveId);
}

interface PactTaker {
  run: VotiveHost;
  members: number[];
  b: DelveBoonState;
  meta: PlayerMeta;
}

/** Add one Pact to a player's build (a Prismatic one counts as two copies): its grants, any Resonance or combo it wakes, the
 *  Codex, the stat re-bake, and the events the party hears. */
function takePact(ctx: SimContext, taker: PactTaker, votiveId: string, prismatic = false): void {
  const { run, b, meta, members } = taker;
  const combosBefore = activeCombos(b.votives).map((c) => c.id);
  const evolvedBefore = activeEvolutions(b.votives).map((e) => e.pact);
  if (codexTaken(meta, votiveId)) b.found = (b.found ?? 0) + 1;
  const copies = prismatic ? PACT_BET.prismaticCopies : 1;
  for (let i = 0; i < copies; i++) b.votives.push(votiveId);
  if (prismatic) b.prismatic = [...new Set([...(b.prismatic ?? []), votiveId])];
  const picked = DELVE_VOTIVES[votiveId].special ?? {};
  // Recompute first so the Candle cap and Fate's Ledger read the new card.
  b.special = sumBoonSpecial(b);
  grantCandles(run, meta.entityId, (picked.candles ?? 0) * copies);
  if (picked.rerolls) b.rerolls += Math.round(picked.rerolls) * copies;
  if (picked.nextOfferSmall)
    b.smallOffers = (b.smallOffers ?? 0) + Math.round(picked.nextOfferSmall) * copies;
  if (b.special.ledger && isTierAtLeast(votiveId, 'b')) {
    b.luckEarned = (b.luckEarned ?? 0) + Math.round(b.special.ledger) * copies;
  }
  // Pact Hoard: a random B tier card of the leading Vow, dealt face down as an offer of
  // its own, ahead of any other: the player turns it and takes it.
  for (let i = 0; i < Math.round(picked.hoard ?? 0) * copies; i++) {
    const vow = leadingVow(b.votives);
    const pool = Object.values(DELVE_VOTIVES).filter(
      (def) => def.tier === 'b' && def.vow === vow && !def.special?.hoard,
    );
    if (pool.length === 0) break;
    const seed = votiveDrawSeed(run.seed, delveMemberSlot(run, meta.entityId), b.draws);
    b.draws += 1;
    const floorIndex = ctx.delveRunForPlayer(meta.entityId)?.floorIndex ?? 0;
    b.offers.unshift({
      floorIndex,
      tier: 'b',
      choices: [pool[seed % pool.length].id],
      gift: true,
      serial: b.draws,
    });
    ctx.emit({ type: 'delveVotiveOffer', floorIndex, tier: 'b', pid: meta.entityId });
  }
  // Resonance stacks too: one more per three Votives of a Vow.
  const woke = missingResonance(b.votives, b.resonance);
  for (const vow of woke) {
    b.resonance.push(vow);
    grantCandles(run, meta.entityId, DELVE_RESONANCES[vow].special?.candles ?? 0);
    deedsMod.onDescentResonanceForDeeds(ctx, meta);
  }
  const combos = activeCombos(b.votives).filter((c) => !combosBefore.includes(c.id));
  const evolved = activeEvolutions(b.votives).filter((e) => !evolvedBefore.includes(e.pact));
  b.special = sumBoonSpecial(b);
  for (const combo of combos) grantCandles(run, meta.entityId, combo.special.candles ?? 0);
  syncCandleMirror(run, meta.entityId);
  b.rev += 1;
  refreshDelveStats(ctx, meta);
  const firsts = combos.filter((c) => codexCombo(meta, c.id)).map((c) => c.id);
  b.found = (b.found ?? 0) + firsts.length;
  for (const member of members) {
    ctx.emit({
      type: 'delveVotiveChosen',
      votiveId,
      playerId: meta.entityId,
      ...(prismatic ? { prismatic: true as const } : {}),
      pid: member,
    });
    for (const vow of woke) {
      ctx.emit({ type: 'delveResonance', vow, playerId: meta.entityId, pid: member });
    }
    for (const { id } of combos) {
      const first = firsts.includes(id);
      ctx.emit({
        type: 'descentCombo',
        comboId: id,
        first,
        playerId: meta.entityId,
        pid: member,
      });
    }
    for (const { pact } of evolved) {
      ctx.emit({ type: 'descentEvolved', pactId: pact, playerId: meta.entityId, pid: member });
    }
  }
}

/** Rekindle: replace the front offer with three fresh cards (once per run,
 * after the Kindling rung). */
export function delveVotiveReroll(ctx: SimContext, pid?: number): void {
  const s = boonsFor(ctx, pid);
  if (!s) return;
  const { run, b, meta } = s;
  const offer = b.offers[0];
  if (!offer) {
    ctx.error(meta.entityId, 'You have no Pact to choose right now.');
    return;
  }
  if (offer.gift) {
    ctx.error(meta.entityId, 'This Pact is a gift: it can only be taken.');
    return;
  }
  if (offer.bet) {
    ctx.error(meta.entityId, 'A Pact won on a bet can only be taken or bet again.');
    return;
  }
  if (b.rerolls <= 0) {
    ctx.error(meta.entityId, 'You cannot Rekindle again this descent.');
    return;
  }
  b.rerolls -= 1;
  // The redraw never repeats the cards it replaces.
  const held = b.offers.shift() as DelveVotiveOffer;
  const input = drawInput(run, meta.entityId, meta, b);
  const fresh = drawVotiveChoices({
    ...input,
    cards: held.choices.length,
    exclude: [...held.choices, ...(b.banned ?? [])],
    guaranteedS: held.guaranteedS,
    guaranteedA: held.guaranteedA,
    spread: held.spread,
    ...(held.pieces ? { pieces: held.pieces } : {}),
  });
  b.draws += 1;
  const choices = fresh.length > 0 ? fresh : held.choices;
  const shine = fresh.length > 0 ? rollPrismatic(input.seed, choices) : (held.prismatic ?? []);
  b.offers.unshift({ ...held, tier: bestTier(choices), choices, ...prismaticOf(shine) });
  b.rev += 1;
  ctx.emit({
    type: 'delveVotiveOffer',
    floorIndex: held.floorIndex,
    tier: held.tier,
    pid: meta.entityId,
  });
}

/** Votive bans the player has left this run. */
export function delveBansLeft(b: DelveBoonState | undefined): number {
  return Math.max(0, DESCENT_TUNING.bansPerRun + (b?.extraBans ?? 0) - (b?.banned?.length ?? 0));
}

/** Ban one card of the front offer: it leaves the pool for the rest of the run
 * and a fresh card takes its place (DESCENT_TUNING.bansPerRun a run). */
export function delveVotiveBan(ctx: SimContext, votiveId: string, pid?: number): void {
  const s = boonsFor(ctx, pid);
  if (!s) return;
  const { run, b, meta } = s;
  const offer = b.offers[0];
  if (!offer) {
    ctx.error(meta.entityId, 'You have no Pact to choose right now.');
    return;
  }
  if (!offer.choices.includes(votiveId)) {
    ctx.error(meta.entityId, 'That Pact is not on offer.');
    return;
  }
  if (offer.gift) {
    ctx.error(meta.entityId, 'This Pact is a gift: it can only be taken.');
    return;
  }
  if (offer.bet) {
    ctx.error(meta.entityId, 'A Pact won on a bet can only be taken or bet again.');
    return;
  }
  if (delveBansLeft(b) <= 0) {
    ctx.error(meta.entityId, 'You have no bans left this descent.');
    return;
  }
  const banned = [...(b.banned ?? []), votiveId];
  // An offer keeps what it promised: banning such a card draws another in its place.
  const left = offer.choices.filter((id) => id !== votiveId);
  const sLeft = left.filter((id) => DELVE_VOTIVES[id]?.tier === 's').length;
  const aLeft = left.filter((id) => isTierAtLeast(id, 'a')).length;
  const input = drawInput(run, meta.entityId, meta, b);
  const fresh = drawVotiveChoices({
    ...input,
    cards: 1,
    pieces: 0,
    exclude: [...offer.choices, ...banned],
    guaranteedS: sLeft < (offer.guaranteedS ?? 0) ? 1 : 0,
    guaranteedA: aLeft < (offer.guaranteedA ?? 0) ? 1 : 0,
    spread: offer.spread,
  });
  if (fresh.length === 0 && offer.choices.length === 1) {
    ctx.error(meta.entityId, 'No other Pact could take its place.');
    return;
  }
  b.banned = banned;
  b.draws += 1;
  const choices = offer.choices.flatMap((id) => (id === votiveId ? fresh.slice(0, 1) : [id]));
  const shine = [
    ...(offer.prismatic ?? []).filter((id) => id !== votiveId),
    ...rollPrismatic(input.seed, fresh.slice(0, 1)),
  ];
  b.offers[0] = { ...offer, tier: bestTier(choices), choices, ...prismaticOf(shine) };
  b.rev += 1;
}

// ----- candles -----------------------------------------------------------------

/** The most Candles a player can hold (Twin Wicks raises it). */
export function delveCandleCap(run: VotiveHost, pid: number): number {
  return DESCENT_TUNING.maxCandles + Math.round(run.boons[pid]?.special.candleCap ?? 0);
}

export function grantCandles(run: VotiveHost, pid: number, n: number): void {
  if (n <= 0) return;
  const have = run.candles[pid] ?? DESCENT_TUNING.startingCandles;
  run.candles[pid] = Math.min(delveCandleCap(run, pid), have + n);
  syncCandleMirror(run, pid);
}

/** Mirror a player's Candles onto their boon state (Undying Ember's stat fold
 * reads it) and rebuild their modifiers when it changed. */
export function syncCandleMirror(run: VotiveHost, pid: number): void {
  const b = run.boons[pid];
  if (!b) return;
  const fx = votiveRuntime(b);
  const now = run.candles[pid] ?? 0;
  if (fx.candles === now) return;
  fx.candles = now;
  if (b.special.perCandleHp) b.rev += 1;
}

/**
 * A player died in the descent. Returns true when a Candle carried them (they
 * respawn), false when they had none left (the caller fails the run). The
 * party hears about every Candle that goes out.
 */
export function spendDelveCandle(ctx: SimContext, run: DelveRun, pid: number): boolean {
  const have = run.candles[pid] ?? DESCENT_TUNING.startingCandles;
  if (have <= 0) return false;
  run.candles[pid] = have - 1;
  run.candlesSpent[pid] = (run.candlesSpent[pid] ?? 0) + 1;
  syncCandleMirror(run, pid);
  for (const member of runMembers(ctx, run)) {
    ctx.emit({ type: 'delveCandleSpent', candlesLeft: have - 1, playerId: pid, pid: member });
  }
  return true;
}

/** Health and mana fraction a Candle respawn returns with. */
export function delveRespawnPct(meta: PlayerMeta): number {
  return votiveRespawnPct(meta.delveBoons);
}

// ----- the shrine --------------------------------------------------------------

/** Whether a Cursed Altar stands on the current floor: the plan placed one, and at
 *  least one member has earned First Light (each member still kneels on their own). */
export function cursedAltarStands(ctx: SimContext, run: DelveRun): boolean {
  if (!currentDelveFloor(run)?.cursed) return false;
  // A resumed descent builds its floor just before its player steps in: ask who holds the run.
  const inside = runMembers(ctx, run);
  const pids =
    inside.length > 0
      ? inside
      : [...ctx.players.keys()].filter((id) => ctx.instanceKeyFor(id) === run.partyKey);
  return pids.some((id) => {
    const meta = ctx.players.get(id);
    return !!meta && delveUnlocksForMeta(meta).includes('first_light');
  });
}

/** A player touches the shrine: offer Rest (and Omens, once unlocked), or an altar's bargains. */
export function openDelveShrine(ctx: SimContext, run: DelveRun, pid: number): boolean {
  const meta = ctx.players.get(pid);
  const b = run.boons[pid];
  if (!meta || !b) return false;
  if (b.shrineUsed) {
    ctx.error(pid, 'You have already knelt at this shrine.');
    return false;
  }
  const altar = !!currentDelveFloor(run)?.cursed;
  if (altar && !delveUnlocksForMeta(meta).includes('first_light')) {
    ctx.error(pid, 'The altar stays dark for you. Finish a descent to earn First Light.');
    return false;
  }
  if (isPathOffer(b.shrine)) b.shrine = null;
  b.shrine ??= altar
    ? drawAltarChoices(run, pid, meta, b)
    : drawShrineChoices(
        run.seed,
        delveMemberSlot(run, pid),
        run.floorIndex,
        delveUnlocksForMeta(meta),
      );
  b.rev += 1;
  ctx.emit({ type: 'delveShrineOffer', choices: [...b.shrine], pid });
  return true;
}

/** A player touches the perilous passage: offer its rule beside the safe way. */
export function openPerilousPassage(ctx: SimContext, run: DelveRun, pid: number): boolean {
  const b = run.boons[pid];
  const peril = perilAhead(run);
  if (!b || !peril) return false;
  b.shrine = [PATH_SAFE, pathChoiceId(peril.id)];
  b.rev += 1;
  ctx.emit({ type: 'delveShrineOffer', choices: [...b.shrine], pid });
  return true;
}

/** Take the perilous passage: the whole party goes down it, as with the passage beside
 *  it (runs.ts tickDelveModuleExit moves them). The safe way only closes the offer. */
function choosePath(ctx: SimContext, s: PactTaker, choiceId: string): void {
  const { b, meta, members } = s;
  const pid = meta.entityId;
  if (!b.shrine?.includes(choiceId)) {
    ctx.error(pid, 'That is not on offer at the shrine.');
    return;
  }
  b.shrine = null;
  b.rev += 1;
  const run = ctx.delveRunForPlayer(pid);
  const peril = perilOfChoice(choiceId);
  if (!run || !peril || perilAhead(run)?.id !== peril.id) return;
  run.peril = peril.id;
  for (const member of members) {
    ctx.emit({ type: 'delveShrineChosen', choiceId, playerId: pid, pid: member });
  }
}

const ALTAR_PACT_SALT = 0x2c0ffee5;

/** A Cursed Altar's bargains: S tier Pacts on a stream of their own (never the
 *  player's offer stream), each priced with a curse. */
function drawAltarChoices(
  run: DelveRun,
  pid: number,
  meta: PlayerMeta,
  b: DelveBoonState,
): string[] {
  const slot = delveMemberSlot(run, pid);
  const pacts = drawVotiveChoices({
    ...drawInput(run, pid, meta, b, 's'),
    seed: votiveDrawSeed((run.seed ^ ALTAR_PACT_SALT) >>> 0, slot, run.floorIndex),
    cards: CURSED_ALTAR.bargains,
    pieces: 0,
    jackpot: 0,
    wheel: 0,
  }).filter((id) => DELVE_VOTIVES[id].tier === 's');
  return altarChoices(run.seed, slot, run.floorIndex, pacts, b.curses ?? []);
}

/** Strike a bargain: the curse first, then its Pact, for the rest of the run. */
function takeBargain(
  ctx: SimContext,
  taker: PactTaker,
  bargain: { curseId: string; votiveId: string },
): void {
  const { run, b, meta } = taker;
  const curse = PACT_CURSES[bargain.curseId];
  b.curses = [...(b.curses ?? []), curse.id];
  if (curse.snuff) {
    run.candles[meta.entityId] = Math.max(0, (run.candles[meta.entityId] ?? 0) - curse.snuff);
  }
  takePact(ctx, taker, bargain.votiveId);
}

// ----- the Pact Forge ------------------------------------------------------------

/** Whether a Pact Forge burns on this floor: every rest floor but the opening one. */
export function forgeStands(run: DelveRun): boolean {
  return isDescentRun(run) && run.floorIndex > 0 && currentDelveFloor(run)?.kind === 'rest';
}

/** Whether this player can still strike a deal at the forge here. */
export function forgeReady(run: DelveRun, pid: number): boolean {
  const b = run.boons[pid];
  return !!b && forgeStands(run) && b.forgedAt !== run.floorIndex;
}

/** A player touches the forge: their client opens its window. */
export function openPactForge(ctx: SimContext, run: DelveRun, pid: number): boolean {
  if (!forgeReady(run, pid)) {
    ctx.error(pid, 'The forge is cold for you until the next rest floor.');
    return false;
  }
  if (run.boons[pid].votives.length <= FORGE_BURNS) {
    ctx.error(pid, 'The forge asks for three Pacts to burn, and one more to copy.');
    return false;
  }
  ctx.emit({ type: 'delveShrineOffer', choices: [FORGE_OPEN], pid });
  return true;
}

/** Burn three Pacts for one more copy of a held one. What the burned ones granted as they
 *  were taken (Candles, Rekindles) stays; the Resonance they held up does not. */
function strikeForge(ctx: SimContext, s: PactTaker, choiceId: string, deal: ForgeDeal): void {
  const { b, meta, members } = s;
  const pid = meta.entityId;
  const run = ctx.delveRunForPlayer(pid);
  if (!run || !forgeReady(run, pid) || !forgeAllows(b.votives, deal)) {
    ctx.error(pid, 'The forge cannot strike that deal.');
    return;
  }
  b.forgedAt = run.floorIndex;
  b.votives = afterBurning(b.votives, deal.burn) ?? b.votives;
  b.prismatic = b.prismatic?.filter((id) => b.votives.includes(id));
  const kept: Partial<Record<DelveVow, number>> = {};
  b.resonance = b.resonance.filter((vow) => {
    kept[vow] = (kept[vow] ?? 0) + 1;
    return (kept[vow] ?? 0) <= resonanceStacks(b.votives, vow);
  });
  for (const member of members) {
    ctx.emit({ type: 'delveShrineChosen', choiceId, playerId: pid, pid: member });
  }
  takePact(ctx, s, deal.pactId);
}

/** Choose Rest or an Omen at the shrine, or a bargain at a Cursed Altar. */
export function delveShrineChoose(ctx: SimContext, choiceId: string, pid?: number): void {
  const s = boonsFor(ctx, pid);
  if (!s) return;
  const { run, b, meta, e, members } = s;
  const deal = parseForgeChoice(choiceId);
  if (deal) {
    strikeForge(ctx, s, choiceId, deal);
    return;
  }
  if (isPathOffer(b.shrine)) {
    choosePath(ctx, s, choiceId);
    return;
  }
  if (!b.shrine || b.shrineUsed) {
    ctx.error(meta.entityId, 'The shrine has nothing to offer you.');
    return;
  }
  if (!b.shrine.includes(choiceId)) {
    ctx.error(meta.entityId, 'That is not on offer at the shrine.');
    return;
  }
  const bargain = parseBargain(choiceId);
  b.shrineUsed = true;
  b.shrine = null;
  if (bargain) {
    takeBargain(ctx, s, bargain);
  } else if (choiceId === ALTAR_LEAVE) {
    // Walking away from an altar costs nothing and gives nothing.
  } else if (choiceId === DELVE_SHRINE_REST) {
    // Rest: a full restore, and a Candle relit if every Candle had gone out.
    if (!e.dead) {
      e.hp = e.maxHp;
      if (e.resourceType === 'mana') e.resource = e.maxResource;
    }
    if ((run.candles[meta.entityId] ?? 0) <= 0) run.candles[meta.entityId] = 1;
    syncCandleMirror(run, meta.entityId);
    // Wishing Well and Shrine Blessing.
    if (b.special.restLuck) {
      b.luckEarned = (b.luckEarned ?? 0) + Math.round(b.special.restLuck);
      b.rev += 1;
      refreshDelveStats(ctx, meta);
    }
    for (let i = 0; i < Math.round(b.special.restOffer ?? 0); i++) {
      const floorIndex = ctx.delveRunForPlayer(meta.entityId)?.floorIndex ?? 0;
      queueVotiveOffer(ctx, run, meta.entityId, floorIndex, 'b');
    }
  } else {
    const omen = DELVE_OMENS[choiceId];
    if (!omen) return;
    b.omen = choiceId;
    if (omen.special.snuffCandles) run.candles[meta.entityId] = 0;
    b.special = sumBoonSpecial(b);
    // Bump the rev BEFORE the re-bake: playerMods caches on it, and the cache was
    // already rebuilt at the current rev on an earlier tick.
    b.rev += 1;
    refreshDelveStats(ctx, meta);
  }
  b.rev += 1;
  for (const member of members) {
    ctx.emit({ type: 'delveShrineChosen', choiceId, playerId: meta.entityId, pid: member });
  }
}

// ----- floor clears ------------------------------------------------------------

function runMembers(ctx: SimContext, run: DelveRun): number[] {
  return run.partyKey ? ctx.partyMembersForKey(run.partyKey) : [];
}

/** Restore a fraction of a player's health and mana (the floor-clear specials). */
function restorePct(e: Entity, pct: number): void {
  if (pct <= 0 || e.dead) return;
  e.hp = Math.min(e.maxHp, e.hp + Math.round(e.maxHp * pct));
  if (e.resourceType === 'mana') {
    e.resource = Math.min(e.maxResource, e.resource + Math.round(e.maxResource * pct));
  }
}

/**
 * The current floor fell (its passage just opened). Fight floors bank a slice
 * of XP and copper for everyone present and queue each player a Votive offer;
 * the elite floor also banks Marks and wakes the next planned affix. Every
 * floor, shrines included, advances each player's deepest-descent record.
 */
export function onDelveFloorCleared(ctx: SimContext, run: DelveRun): void {
  const floor = currentDelveFloor(run);
  // A Standard delve pays only at the finish, as delves always did: no floor
  // banking, no offers, no affixes waking, no deepest-descent record.
  if (!floor || floor.kind === 'finale' || run.mode === 'standard') return;
  const delve = DELVES[run.delveId];
  const tier = delve.tiers.find((t) => t.id === run.tierId) ?? delve.tiers[0];
  const fight = floor.kind === 'combat' || floor.kind === 'elite' || floor.kind === 'boss';
  const bigFloor = floor.kind === 'elite' || floor.kind === 'boss';
  const depth = delveDepthAt(run.floors, run.floorIndex);
  const copperMin = tier.copperMin ?? delve.baseRewards.copperMin;
  const copperMax = tier.copperMax ?? delve.baseRewards.copperMax;
  const doubled = run.delveId === 'drowned_litany' ? 2 : 1;
  if (fight) stopFloorClock(ctx, run, depth);
  for (const pid of runMembers(ctx, run)) {
    const meta = ctx.players.get(pid);
    const e = ctx.entities.get(pid);
    if (!meta || !e) continue;
    const before = delveUnlocksForMeta(meta);
    // A Weekly plays by its own rules: it never moves the all-time records.
    if (!run.twist) {
      meta.delveDeepest = Math.max(meta.delveDeepest, depth);
      stampDescentBest(e, meta.delveDeepest);
    }
    // Everyone the run holds shares the floor (copper, elite Marks, depth); XP
    // follows the classic kill-credit rule and skips a member who is dead.
    let xp = 0;
    let copper = 0;
    let eliteMarks = 0;
    const boons = run.boons[pid];
    if (boons) {
      boons.depth = Math.max(boons.depth ?? 0, depth);
      codexDepth(meta, boons.votives, depth);
    }
    const fxr = boons
      ? onVotiveFloorCleared(ctx, e, boons, fight, bigFloor)
      : { xpMult: 1, copperMult: 1, extraEliteMarks: 0, candles: 0 };
    if (fxr.candles > 0) grantCandles(run, pid, fxr.candles);
    if (boons) refreshDelveStats(ctx, meta);
    // An Endless floor pays only a character still leveling (the copper draw always
    // happens, so the stream stays in step).
    const share = floor.endless ? endlessPayShare(e.level) : 1;
    if (fight) {
      xp = Math.round(descentXpBar(e) * DESCENT_TUNING.floorXpPct * fxr.xpMult * share);
      const rng = new Rng(
        (run.seed ^
          FLOOR_COPPER_SALT ^
          Math.imul(run.floorIndex + 1, 0x9e3779b1) ^
          delveMemberSlot(run, pid)) >>>
          0,
      );
      copper = Math.round(
        rng.int(copperMin, copperMax) *
          DESCENT_TUNING.floorCopperPct *
          fxr.copperMult *
          descentTierCopperMult(run.tierId, run.rank),
      );
      if (share === 0) copper = 0;
      if (xp > 0 && !e.dead) ctx.grantXp(xp, meta);
      meta.copper += copper;
      restorePct(e, pressuredHeal(meta.delveBoons, meta.delveBoons?.special.floorHealPct ?? 0));
      if (bigFloor) {
        // The finish pays the banked Marks, so an Endless floor past it banks none.
        if (!floor.endless) {
          eliteMarks = (DESCENT_TUNING.eliteMarks[run.tierId] ?? 1) * doubled + fxr.extraEliteMarks;
          run.eliteMarks[pid] = (run.eliteMarks[pid] ?? 0) + eliteMarks;
        }
        if (floor.eliteMobId) deedsMod.onDescentEliteClearedForDeeds(ctx, meta, floor.eliteMobId);
      }
    }
    ctx.emit({
      type: 'delveFloorCleared',
      delveId: run.delveId,
      // The depth, not the plan index: rest floors are not counted.
      floorIndex: depth - 1,
      floorKind: floor.kind,
      xp,
      copper,
      eliteMarks,
      ...(fight ? readPace(run, meta, depth) : {}),
      pid,
    });
    // A boss floor's offer always holds VOTIVE_RARITY.bossACards cards of A tier or
    // better; the last perilous fight's holds PERIL_REWARD.
    if (fight) {
      const promise: OfferPromise =
        floor.kind === 'boss'
          ? { guaranteedA: VOTIVE_RARITY.bossACards }
          : perilEndsHere(run)
            ? { guaranteedS: PERIL_REWARD.sCards, pieces: PERIL_REWARD.pieces }
            : {};
      queueVotiveOffer(ctx, run, pid, run.floorIndex, undefined, promise);
    }
    // Endless: the last floor completed goes to the delve and tier's Endless board.
    if (floor.endless && run.endless && run.twist) {
      scoreRacedRun(ctx, run, meta, false);
    } else if (floor.endless && run.endless) {
      const board = endlessDelveBoardId(run.delveId, run.rank ?? run.tierId);
      const endlessDepth = run.endless.startDepth + floor.endless;
      if (!boons?.leveling) recordDescentEndless(ctx, meta, board, endlessDepth);
      deedsMod.onDescentEndlessDepthForDeeds(ctx, meta, endlessDepth);
    }
    announceNewUnlocks(ctx, meta, before);
  }
  if (floor.kind === 'elite') wakeDelveAffixes(ctx, run, run.floorIndex + 1);
}

/** Affixes awake from a ranked descent's first floor: the rank's, plus the twist's. */
export function descentStartAffixes(rank: DescentRank, twist?: string | null): number {
  return DESCENT_RANK_TUNING[rank].startAffixes + (weeklyTwist(twist)?.extraAffixes ?? 0);
}

/** Bring the active affixes up to what the plan allows after `floorsCleared`. */
export function wakeDelveAffixes(ctx: SimContext, run: DelveRun, floorsCleared: number): void {
  const want = delveActiveAffixCount(
    DELVES[run.delveId],
    run.tierId,
    run.floors,
    floorsCleared,
    run.rank ? descentStartAffixes(run.rank, run.twist) : undefined,
  );
  while (run.affixes.length < Math.min(want, run.affixPlan.length)) {
    const affixId = run.affixPlan[run.affixes.length];
    run.affixes.push(affixId);
    for (const pid of runMembers(ctx, run)) ctx.emit({ type: 'delveAffixAdded', affixId, pid });
  }
}

/** A fresh floor began: reset each player's shrine use for it. */
/**
 * A rest floor's rewards for one player, once per rest floor: a Candle (up to
 * the cap), health and mana to full, and a Pact offer. Runs on entering the
 * floor, and for a player who starts or joins the run standing on one.
 */
export function grantRestFloorRewards(ctx: SimContext, run: DelveRun, pid: number): void {
  if (currentDelveFloor(run)?.kind !== 'rest' || !run.boons[pid]) return;
  const key = `${run.floorIndex}:${pid}`;
  run.restPaid ??= [];
  if (run.restPaid.includes(key)) return;
  run.restPaid.push(key);
  const before = run.candles[pid] ?? 0;
  if (!weeklyTwist(run.twist)?.noCandles) grantCandles(run, pid, 1);
  const e = ctx.entities.get(pid);
  if (e && !e.dead) restorePct(e, 1);
  const b = run.boons[pid];
  if (b.special.restLuck) {
    b.luckEarned = (b.luckEarned ?? 0) + Math.round(b.special.restLuck);
    b.rev += 1;
    const meta = ctx.players.get(pid);
    if (meta) refreshDelveStats(ctx, meta);
  }
  for (let i = 0; i < Math.round(b.special.restOffer ?? 0); i++) {
    queueVotiveOffer(ctx, run, pid, run.floorIndex, 'b');
  }
  ctx.emit({
    type: 'log',
    text:
      (run.candles[pid] ?? 0) > before
        ? 'You rest, light a Candle and recover in full.'
        : 'You rest and recover in full.',
    color: '#ffd27a',
    pid,
  });
  queueVotiveOffer(ctx, run, pid, run.floorIndex, undefined, { spread: true });
}

export function onDelveFloorEntered(ctx: SimContext, run: DelveRun): void {
  const floor = currentDelveFloor(run);
  if (!floor) return;
  startFloorClock(ctx, run);
  const altar = cursedAltarStands(ctx, run);
  for (const [pid, b] of Object.entries(run.boons)) {
    b.shrineUsed = false;
    b.shrine = null;
    const e = ctx.entities.get(Number(pid));
    if (e) onVotiveFloorEntered(ctx, e, b);
  }
  // A rest floor lights a Candle for each member (up to their cap), heals them to
  // full and deals them a Pact offer.
  if (floor.kind === 'rest') {
    for (const pid of runMembers(ctx, run)) grantRestFloorRewards(ctx, run, pid);
  }
  for (const pid of runMembers(ctx, run)) {
    ctx.emit({
      type: 'delveFloorEntered',
      floorIndex: delveDepthAt(run.floors, run.floorIndex) - 1,
      floorCount: run.floors.length,
      floorKind: floor.kind,
      ...(altar ? { cursed: true as const } : {}),
      ...(floor.peril ? { peril: floor.peril } : {}),
      pid,
    });
  }
}

// ----- the finish and the settlement --------------------------------------------

/**
 * The descent extras a finishing player earns on top of the shipped clear
 * payout: banked elite Marks plus Votive and Omen finish Marks (inside the daily
 * window, like every bonus Mark), and the finish XP and copper multipliers.
 * Called by grantDelveClearTo AFTER it incremented markClears and paid the base
 * clear, so the window check reads the incremented tally (delveBonusMarksFor).
 */
export function grantDescentFinish(
  ctx: SimContext,
  run: DelveRun,
  meta: PlayerMeta,
  pid: number,
  base: { xp: number; copper: number },
): void {
  if (run.finished.includes(pid)) return;
  run.finished.push(pid);
  scoreRacedRun(ctx, run, meta, true);
  const held = run.boons[pid];
  if (held) {
    held.depth = Math.max(held.depth ?? 0, delveDepthAt(run.floors, run.floorIndex));
    codexDepth(meta, held.votives, held.depth);
    codexCleared(meta, held.votives);
  }
  // A Standard delve's finish is the shipped clear payout alone.
  if (run.mode === 'standard') return;
  // Banked elite Marks pay once: a player who abandoned (and settled them), then
  // came back to finish, still collects every other finish extra.
  const elite = run.settled.includes(pid) ? 0 : (run.eliteMarks[pid] ?? 0);
  if (!run.settled.includes(pid)) run.settled.push(pid);
  const boons = run.boons[pid];
  const sp = boons?.special ?? {};
  // Golden Hour: every copy past the first pays its Marks past the daily limit.
  const goldenExtra = boons ? Math.max(0, heldCount(boons, 'vot_golden_hour') - 1) : 0;
  const pastLimit = goldenExtra * (DELVE_VOTIVES.vot_golden_hour?.special?.finishMarks ?? 0);
  const marks =
    delveBonusMarksFor(meta, elite + Math.max(0, (sp.finishMarks ?? 0) - pastLimit)) + pastLimit;
  meta.delveMarks += marks;
  const xp = Math.round(base.xp * (sp.finishXpPct ?? 0));
  if (xp > 0) ctx.grantXp(xp, meta);
  meta.copper += Math.round(base.copper * (sp.finishCopperPct ?? 0));
  if (marks > 0) ctx.emit({ type: 'delveSettled', marks, pid });
  deedsMod.onDescentFinishForDeeds(ctx, meta, {
    tierId: run.tierId,
    cursed: !!run.boons[pid]?.omen || (run.boons[pid]?.curses?.length ?? 0) > 0,
    candlesSpent: run.candlesSpent[pid] ?? 0,
  });
}

/**
 * A player leaves a descent without finishing it (a wipe or an abandon). Their
 * floor XP and copper were paid as each floor fell; here their banked elite
 * Marks are paid, but only inside the daily window and by spending one of its
 * slots, so a run that reached the elite counts as a partial clear and an
 * abandon loop can never out-earn finishing.
 */
export function settleDescentForPlayer(ctx: SimContext, run: DelveRun, pid: number): void {
  if (run.settled.includes(pid)) return;
  run.settled.push(pid);
  const meta = ctx.players.get(pid);
  if (meta && !run.finished.includes(pid)) scoreRacedRun(ctx, run, meta, false);
  const banked = run.eliteMarks[pid] ?? 0;
  if (!meta || banked <= 0) return;
  refreshDelveDaily(ctx, meta);
  if (meta.delveDaily.markClears >= DELVE_DAILY_FULL_CLEARS) return;
  meta.delveDaily.markClears += 1;
  meta.delveMarks += banked;
  ctx.emit({ type: 'delveSettled', marks: banked, pid });
}

/** A raced run scored: a Daily as it ends, a Weekly then and on each Endless floor too
 *  (its board counts fight floors, so Endless carries on from the finale). */
function scoreRacedRun(ctx: SimContext, run: DelveRun, meta: PlayerMeta, cleared: boolean): void {
  if (!run.daily) return;
  if (run.twist) {
    const depth = cleared
      ? delveDepthAt(run.floors, run.floorIndex)
      : (run.boons[meta.entityId]?.depth ?? 0);
    recordDescentDaily(
      ctx,
      meta,
      weeklyDelveBoardId(run.delveId, run.rank ?? run.tierId),
      run.daily,
      {
        depth,
        floors: depth,
        seconds: ctx.time - (run.startedAt ?? ctx.time),
        cleared,
      },
    );
    return;
  }
  recordDescentDaily(ctx, meta, dailyDelveBoardId(run.delveId, run.rank ?? run.tierId), run.daily, {
    depth: cleared ? run.floors.length : run.floorIndex,
    floors: run.floors.length,
    seconds: ctx.time - (run.startedAt ?? ctx.time),
    cleared,
  });
}

// ----- wire --------------------------------------------------------------------

/** The descent half of DelveRunInfo: typed against the IWorld shape so a field
 * added on one side only fails tsc instead of drifting silently. */
export type DescentWire = Pick<
  DelveRunInfo,
  | 'mode'
  | 'rank'
  | 'floorIndex'
  | 'floorCount'
  | 'floorKinds'
  | 'peril'
  | 'perilAhead'
  | 'forge'
  | 'nemesis'
  | 'endlessFloor'
  | 'pressure'
  | 'levelBonus'
  | 'scalePct'
  | 'enemyLevel'
  | 'eliteMobId'
  | 'bossMobId'
  | 'affixesPending'
  | 'candles'
  | 'party'
  | 'votives'
  | 'prismatic'
  | 'leveling'
  | 'omen'
  | 'curses'
  | 'twist'
  | 'canSave'
  | 'resonance'
  | 'offer'
  | 'offersPending'
  | 'rerolls'
  | 'bans'
  | 'shrine'
  | 'shrineUsed'
  | 'eliteMarks'
  | 'luck'
  | 'luckFloors'
  | 'eliteKills'
  | 'candlesSpent'
  | 'stride'
>;

export function descentWire(ctx: SimContext, run: DelveRun, pid: number): DescentWire {
  const floor = currentDelveFloor(run);
  const b = run.boons[pid];
  const eliteFloor = run.floors.find((f) => f.kind === 'elite');
  return {
    mode: run.mode,
    rank: run.rank ?? null,
    floorIndex: run.floorIndex,
    floorCount: run.floors.length,
    floorKinds: run.floors.map((f) => f.kind),
    peril: perilOf(floor)?.id ?? null,
    perilAhead: perilAhead(run)?.id ?? null,
    forge: forgeReady(run, pid),
    nemesis: run.nemesis
      ? { entityId: run.nemesis.entityId, mobId: run.nemesis.mobId, kills: run.nemesis.kills }
      : null,
    endlessFloor: floor?.endless ?? null,
    pressure: floor?.endless ? abyssalPressureStacks(floor.endless) : 0,
    // A descent holds enemies at the opener's level and turns its level steps
    // into health and damage (descent_mob.ts); a Standard run keeps levels.
    levelBonus: isDescentRun(run) ? 0 : (floor?.levelBonus ?? 0) + (run.levelLift ?? 0),
    scalePct: isDescentRun(run)
      ? Math.round(
          ((1 + DESCENT_LEVEL_STEP.pct * descentLevelSteps(run, floor)) *
            (1 + (floor?.scalePct ?? 0)) -
            1) *
            1000,
        ) / 1000
      : (floor?.scalePct ?? 0),
    enemyLevel: isDescentRun(run) ? descentEnemyLevel(run) : null,
    eliteMobId: eliteFloor?.eliteMobId ?? null,
    bossMobId: floor?.kind === 'boss' ? (floor.bossMobId ?? null) : null,
    affixesPending: Math.max(0, run.affixPlan.length - run.affixes.length),
    candles: run.candles[pid] ?? 0,
    party: runMembers(ctx, run)
      .filter((member) => member !== pid)
      .map((member) => ({ playerId: member, candles: run.candles[member] ?? 0 })),
    votives: b ? [...b.votives] : [],
    ...(b?.prismatic?.length ? { prismatic: [...b.prismatic] } : {}),
    ...(b?.leveling ? { leveling: true as const } : {}),
    omen: b?.omen ?? null,
    curses: b?.curses ? [...b.curses] : [],
    twist: run.twist ?? null,
    canSave: canSaveDescent(ctx, run, pid),
    resonance: b ? [...b.resonance] : [],
    offer: b?.offers[0] ? { ...b.offers[0], choices: [...b.offers[0].choices] } : null,
    offersPending: Math.max(0, (b?.offers.length ?? 0) - 1),
    rerolls: b?.rerolls ?? 0,
    bans: delveBansLeft(b),
    shrine: b?.shrine ? [...b.shrine] : null,
    // The passage's choice shows even after the altar beside it was used.
    shrineUsed: !isPathOffer(b?.shrine) && (b?.shrineUsed ?? false),
    eliteMarks: run.eliteMarks[pid] ?? 0,
    luck: b ? descentLuck(b) : 1,
    luckFloors: b ? votiveRuntime(b).floorsCleared : 0,
    eliteKills: b ? votiveRuntime(b).eliteKills : 0,
    candlesSpent: run.candlesSpent[pid] ?? 0,
    stride: b ? votiveStride(b) : 0,
  };
}

/** Lifesteal from Votives (Ember Tithe): heal the attacker for a share of the
 * damage they dealt to a mob inside the descent. A no-op for everyone else. */
export function applyDelveLeech(
  ctx: SimContext,
  source: Entity,
  target: Entity,
  amount: number,
): void {
  if (amount <= 0 || source.dead || target.kind !== 'mob') return;
  const boons = ctx.players.get(source.id)?.delveBoons;
  const leech = pressuredHeal(boons, boons?.special.leechPct ?? 0);
  if (leech <= 0 || source.hp >= source.maxHp) return;
  const heal = Math.max(1, Math.round(amount * leech));
  source.hp = Math.min(source.maxHp, source.hp + heal);
  ctx.emit({ type: 'heal', targetId: source.id, amount: heal });
}

const ENDLESS_MODULE_SALT = 0x3e7d1e55;

/**
 * Endless floor `n` of a delve (n = 1 is the first past the finale): a plain fight
 * in a room dealt from the delve's pool (never the finale room, never the room
 * just left), at the finale's level and depth scale plus the endless climb
 * (endless_descent.ts scales the mobs as they spawn).
 */
/** True when the Endless floor `n` is deep enough to be followed by a rest floor. */
export function delveRestDueAfter(run: DelveRun, n: number): boolean {
  const depth = run.floors.findIndex((f) => f.kind === 'finale') + 1 + n;
  return depth % DESCENT_TUNING.restEvery === 0;
}

/** A rest floor after Endless floor `n`: a quiet room (shrine, vendor, a Candle). */
export function delveRestFloor(run: DelveRun, n: number): DelveFloorPlan {
  // Its depth stats are the floor just cleared; its room is drawn on a stream of its own.
  const base = nextEndlessDelveFloor(run, Math.max(1, n));
  const room = nextEndlessDelveFloor(run, n + 0x10000);
  const cursed = isCursedRest(run.seed, run.floors.length);
  return {
    ...base,
    kind: 'rest',
    moduleId: room.moduleId,
    endless: n,
    ...(cursed ? { cursed } : {}),
  };
}

/** Plan the floor after the last one planned: the next slot of DESCENT_FLOOR_CYCLE.
 *  A rest floor keeps the last fight's number (rest floors are not depth). */
export function planNextEndlessFloor(run: DelveRun): DelveFloorPlan {
  const slot = run.floors.length;
  const cycle = DESCENT_FLOOR_CYCLE[slot % DESCENT_FLOOR_CYCLE.length] ?? 'combat';
  const kind = cycle === 'elite' && weeklyTwist(run.twist)?.bossRush ? 'boss' : cycle;
  const last = run.floors[run.floors.length - 1]?.endless ?? 0;
  if (kind === 'rest') return delveRestFloor(run, last);
  return nextEndlessDelveFloor(run, last + 1, kind);
}

export function nextEndlessDelveFloor(
  run: DelveRun,
  n: number,
  kind: DelveFloorKind = 'combat',
): DelveFloorPlan {
  const delve = DELVES[run.delveId];
  const finale = run.floors.find((f) => f.kind === 'finale') ?? run.floors[run.floors.length - 1];
  const prev = run.floors[run.floors.length - 1]?.moduleId;
  // The Litany baptistry is a set-piece room with its own mechanics: Endless skips it.
  const plain = (id: string): boolean => id !== delve.finaleModuleId && id !== 'litany_baptistry';
  const pool = delve.modules.filter((id) => plain(id) && id !== prev);
  const all = delve.modules.filter(plain);
  const deck = pool.length > 0 ? pool : all;
  const rng = new Rng((run.seed ^ ENDLESS_MODULE_SALT ^ Math.imul(n, 0x9e3779b1)) >>> 0);
  const plan: DelveFloorPlan = {
    kind,
    moduleId: deck[rng.int(0, deck.length - 1)] ?? delve.finaleModuleId,
    levelBonus: (finale?.levelBonus ?? 0) + endlessLevelBonus(n),
    scalePct: finale?.scalePct ?? 0,
    endless: n,
  };
  if (kind === 'elite' && delve.elitePool.length > 0) {
    plan.eliteMobId = delve.elitePool[rng.int(0, delve.elitePool.length - 1)];
  }
  if (kind === 'boss') {
    const bossMobId = descentFloorBoss(run.seed, run.floors.length);
    if (bossMobId) plan.bossMobId = bossMobId;
  }
  return plan;
}
