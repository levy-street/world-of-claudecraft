// Delve run/session subsystem (I2a), MOVED verbatim out of the 17.5k-line Sim
// class behind SimContext. This module owns the delve RUN LIFECYCLE: entering /
// leaving, module generation + progression (plates, exits, affixes, bad-air,
// restless graves), reward/lore/Marks payout on clear, and the Marks shop. The
// adjacent lockpick controller (I2b) and the companion AI (I2c) split out
// separately and are consumed via SimContext (ctx.abandonLockpick /
// ctx.tickLockpickTimeout, ctx.spawnDelveCompanion / ctx.despawnDelveCompanion /
// ctx.maybeCompanionBark), never moved here.
//
// Move-not-rewrite: every statement, branch, and iteration order is preserved from
// the original Sim methods; `this.X` became `ctx.X` (seam primitive/callback) or a
// direct sibling call. The five shared `new Rng(seed ^ ...)` sub-streams (module
// gen, spawn-set, affix, bountiful, lockpick board) stay distinct from the two
// shared-stream draws (copper `rng.int`, marks `rng.chance`); see the parity gate.
//
// Per the refactor's immutability waiver, the in-place mutation of DelveRun /
// Entity / PlayerMeta is intentional and preserved (the engine aliases these live
// objects); do NOT rewrite to immutable copies. This module is src/sim-pure (no
// DOM/Three, no Math.random/Date.now), so it runs unchanged in Node, the browser,
// and the headless RL env (enforced by tests/architecture.test.ts).

import type { DelveCompanionInfo } from '../../world_api';
import { bagsFullError } from '../bags';
import { CURSED_ALTAR_NAME, weeklyTwist } from '../content/delves/descent_extras';
import {
  DESCENT_RANK_TUNING,
  DESCENT_RIFT_BOSS_BUDGET,
  DESCENT_TUNING,
  descentRankTierToken,
  parseDescentRankToken,
} from '../content/delves/escalation';
import { REST_MERCHANT_NAME, REST_MERCHANT_STOCK } from '../content/delves/rest_merchant';
import type { DelveShopGate, DelveShopOffer } from '../data';
import {
  COMPANION_UPGRADE_COSTS,
  DELVE_COMPANIONS,
  DELVE_LIST,
  DELVE_MODULES,
  DELVE_SHOPS,
  DELVE_SLOT_COUNT,
  DELVES,
  delveAt,
  delveModuleZOffset as delveModuleZOffsetLayout,
  delveOrigin,
  delveShopGateUnlocked,
  dungeonAt,
  ITEMS,
  isArenaPos,
  isDelvePos,
  MOBS,
  NPCS,
  resolveDelveShopOffers,
} from '../data';
import * as deedsMod from '../deeds';
import {
  DELVE_MODULE_LAYOUTS,
  type DelveModuleId,
  delveModuleEntry as delveLayoutEntry,
} from '../delve_layout';
import { isLitanyModuleId, litanyModuleGeometry } from '../delve_litany_layout';
import { dailyDelveBoardId, descentDailySeed, weeklyDelveBoardId } from '../descent_daily';
import { stampDescentBest } from '../descent_tier';
import { applyEndlessScaling, descentTierCopperMult, setAbyssalPressure } from '../endless_descent';
import { createGroundObject, createMob, createNpc, recalcPlayerStats } from '../entity';
import { grantFreshLoot } from '../loot/fresh_quality_grant';
import { RIFT_MECHANIC_SPACING_SEC } from '../mob/mechanic_spacing';
import { restorePetFromDelveStash } from '../pet/pet_commands';
import { restorePetOnOwnerRevive } from '../pet/pet_owner_revive';
import { cancelProfessionSessionOnDisplacement } from '../professions/session_teardown';
import { delveExitDropZ } from '../prop_layout';
import { aurasSurvivingDeath } from '../resurrection';
import { Rng } from '../rng';
import type { PlayerMeta } from '../sim';
import type { SimContext } from '../sim_context';
import { settleTeleportArrival } from '../teleport_arrival';
import {
  DELVE_COMPANION_MAX_RANK,
  DELVE_PLATE_RADIUS,
  type DelveDef,
  type DelveEntryMode,
  type DelveFloorPlan,
  type DelveModuleDef,
  type DelveRun,
  type DescentRank,
  DT,
  dist2d,
  type Entity,
  emptyMoveInput,
  INSTANCE_EMPTY_TIMEOUT,
  MAX_LEVEL,
  type RiteIntensity,
  type Vec3,
} from '../types';
import { DELVE_DAILY_FULL_CLEARS, delveBonusMarksFor, refreshDelveDaily } from './daily_window';
import { bringPetToOwner, stowPetUnlessKept } from './delve_pet';
import {
  announceDescentUnlocks,
  currentDelveFloor,
  cursedAltarStands,
  delveBayWindow,
  delveUnlocksForMeta,
  descentStartAffixes,
  descentWire,
  forgeStands,
  grantDescentFinish,
  grantRestFloorRewards,
  isDelveFinaleFloor,
  joinDelveDescent,
  onDelveFloorCleared,
  onDelveFloorEntered,
  openDelveShrine,
  openPactForge,
  openPerilousPassage,
  planNextEndlessFloor,
  releaseDelveBoons,
  settleDescentForPlayer,
  sweepStaleDelveBoons,
} from './descent';
import { descentLeaveOutcome, reportDescentEnd } from './descent_end';
import { descentWeekKey, twistOfWeek } from './descent_extras';
import {
  type DescentJournal,
  loadDescentJournal,
  type SavedDescent,
  setSavedDescent,
} from './descent_journal';
import { delveEntryLevel, descentEased } from './descent_levels';
import { descentEnemyLevel, followPartyLevel, isDescentRun, stageDescentMob } from './descent_mob';
import { foldDescent, unfoldPlayer, unfoldRun } from './descent_save';
import {
  clearDrownedLitanyBossState,
  initDrownedLitanyBossState,
  tickDrownedLitanyBoss,
} from './drowned_litany_boss';
import {
  chooseDrownedLitanyRiteIntensity,
  clearDrownedLitanyRiteState,
  interactDrownedLitanyRite,
  spawnDrownedLitanyRite,
  tickDrownedLitanyRite,
} from './drowned_litany_rite';
import {
  initLitanyBaptistryModule,
  isDelvePuzzleKind,
  pullLitanyBellRope,
  tickDrownedLitanyRooms,
} from './drowned_litany_rooms';
import {
  applyDelveFloorScaling,
  buildDelveAffixPlan,
  buildDelveFloorPlan,
  buildStandardDelveFloorPlan,
  DELVE_IMPLEMENTED_AFFIXES,
  delveDepthAt,
  descentFloorBoss,
} from './floor_plan';
import {
  clampDelveDoorSolids,
  clampDelveModuleBounds,
  type DelveDoorClampSolid,
  delveModuleZOffset,
  isDelveDoorClampKind,
} from './geometry';
import { meetNemesis, nemesisDue, nemesisJoinsRoom, raiseNemesis, tickNemesis } from './nemesis';
import { carryPeril, perilAhead, perilOf } from './perilous_path';
import { dropRunaway, tickRunaway } from './runaway';

const DELVE_INTERACT_RANGE = 6;
const DELVE_BAD_AIR_INTERVAL = 8;
// Static Blackwater hazard: while a player stands in a module hazard zone, deal a
// fraction of their max HP every interval. Low on Normal, moderate on Heroic. No
// debuff in MVP (PRD section 6); the damage source label localizes like 'Falling'.
const DELVE_BLACKWATER_INTERVAL = 1;
const DELVE_BLACKWATER_PCT_NORMAL = 0.04;
const DELVE_BLACKWATER_PCT_HEROIC = 0.08;
const DELVE_RAISE_DEAD_CHANNEL = 5;
const DELVE_EXIT_PORTAL_RADIUS = 3.5;
/** With two ways down (delves/perilous_path.ts), each stands this far off the middle of
 *  the hallway, both this far in from the end wall. Clear floor in every module. */
const TWIN_DOOR_OFFSET = { x: 5, z: 7 };
export const DELVE_MODULE_NAMES: Record<string, string> = {
  reliquary_sunken_ossuary: 'The Sunken Ossuary',
  reliquary_bell_niche: 'The Bell Niche',
  reliquary_saintless_hall: 'The Saintless Hall',
  reliquary_finale: 'The Bell-Buried Chamber',
  litany_sluice: 'The Crescent Sluice',
  litany_ledger: 'The Island Ledger',
  litany_ring: 'The Ring Reliquary',
  litany_baptistry: 'The Sinkhole Baptistry',
  litany_choir_loft: 'The Reedsong Gallery',
  litany_causeway: 'The Y-Split Causeway',
  litany_apse: 'The Drowned Apse',
};
// Lore journal entries unlocked one-per-clear across repeat runs (PRD §6.4 / §7.6).
// Ids match the `delveUi.lore.*` i18n keys.
const DELVE_LORE_ORDER = [
  'eastbrook_ledger',
  'first_collapse',
  'gravecaller_mark',
  'bell_below',
  'tessa_note',
] as const;
// ----- run pool ----------------------------------------------------------------

/** One free run slot (MOVED out of the Sim constructor, field for field, plus
 * the descent's fields at their empty defaults). */
export function createDelveRun(delve: DelveDef, slot: number): DelveRun {
  const origin = delveOrigin(delve.index, slot);
  return {
    delveId: delve.id,
    slot,
    partyKey: null,
    seed: 0,
    tierId: 'normal',
    mode: 'descent',
    rank: null,
    affixes: [],
    affixPlan: [],
    modules: [],
    moduleIndex: 0,
    floors: [],
    floorIndex: 0,
    candles: {},
    candlesSpent: {},
    boons: {},
    memberOrder: [],
    eliteMarks: {},
    settled: [],
    finished: [],
    origin: { x: origin.x, z: origin.z },
    mobIds: [],
    objectIds: [],
    objective: { kind: delve.objective, counts: [0], complete: false },
    completed: false,
    emptyFor: 0,
    deathsThisRun: {},
    objectState: {},
    raiseDeadChannel: null,
    restlessPending: [],
    badAirTimer: 0,
    blackwaterTimer: 0,
    companionBarks: [],
    companionReviveUsed: false,
    exitPortalOpen: false,
    bountiful: false,
    rewardChestId: null,
    surfaceExitId: null,
    lockpick: null,
  };
}

/** The whole pool the Sim seeds at construction: DELVE_SLOT_COUNT slots per delve. */
export function createDelveRunPool(): DelveRun[] {
  const pool: DelveRun[] = [];
  for (const delve of DELVE_LIST) {
    for (let i = 0; i < DELVE_SLOT_COUNT; i++) pool.push(createDelveRun(delve, i));
  }
  return pool;
}

/** Highest deepest-descent floor a save may hold. Endless has no last floor and the Descent
 * Sigil ladder reads this count past 150, so the bound only stops a tampered row. */
export const DELVE_DEEPEST_MAX = 1_000_000;

/** Load hardening for the persisted deepest-descent count (a tampered row
 * loads as 0, never NaN or past DELVE_DEEPEST_MAX). */
export function sanitizeDelveDeepest(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(DELVE_DEEPEST_MAX, Math.floor(value)));
}

/** Restore the saved deepest floor on load (and the descent journal beside it) and
 *  stamp the Descent Sigil on the entity. */
export function restoreDelveDeepest(
  entities: ReadonlyMap<number, { descentBest?: number }>,
  meta: { entityId: number; descentJournal?: DescentJournal },
  value: unknown,
  journal?: unknown,
): number {
  meta.descentJournal = loadDescentJournal(journal);
  const deepest = sanitizeDelveDeepest(value);
  stampDescentBest(entities.get(meta.entityId), deepest);
  return deepest;
}

// ----- geometry / lookup helpers ---------------------------------------------

export function delveOriginOf(run: DelveRun): { x: number; z: number } {
  return delveOrigin(DELVES[run.delveId].index, run.slot);
}

export function delveOccupancyRadius(run: DelveRun): number {
  const mi = Math.max(0, run.modules.length - 1);
  const modId = run.modules[mi] as DelveModuleId;
  const layout = DELVE_MODULE_LAYOUTS[modId];
  const span = layout ? layout.zMax - layout.zMin : 50;
  return delveModuleZOffsetLayout(run.modules, mi) + span + 40;
}

/** South edge of the occupancy band, in units south of a run's origin. Module 0
 *  starts at DELVE_MODULE_Z_START + layout.zMin (about -11, the walkable south
 *  lip), so 40 leaves ~29u of slack while staying ~100u clear of the neighbor
 *  slot's rooms (they end 143u south). Pinned from both sides by the two
 *  south-margin tests in tests/delves.test.ts. */
export const DELVE_OCCUPANCY_SOUTH_MARGIN = 40;

/** True when a player entity stands inside a run's rooms. The band is asymmetric
 *  on purpose (see DELVE_OCCUPANCY_SOUTH_MARGIN): a symmetric one reaches into the
 *  south neighbor slot's rooms, so it could bind a player to the wrong slot's run. */
function insideDelveRunBand(e: Entity, run: DelveRun): boolean {
  const dz = e.pos.z - run.origin.z;
  return (
    Math.abs(e.pos.x - run.origin.x) < 120 &&
    dz > -DELVE_OCCUPANCY_SOUTH_MARGIN &&
    dz < delveOccupancyRadius(run)
  );
}

/** Move a live run onto `key` after its stamped key went stale. partyKey is stamped
 *  once at claimDelveRun, so any membership change mid-run (an invite accepted, a duo
 *  disbanding) flips instanceKeyFor and strands the run: no plates, no exit portal,
 *  no respawn, no way out. Two guards keep the move safe: the run only leaves its old
 *  key when NO member still holds it, so a splintering duo keeps the run with whoever
 *  kept the party; and it never lands on a key another run already owns, so two solo
 *  delvers who party up mid-run cannot end up sharing one member list. */
function rebindDelveRun(ctx: SimContext, run: DelveRun, key: string): boolean {
  if (run.partyKey === null || run.partyKey === key) return false;
  if (ctx.partyMembersForKey(run.partyKey).length > 0) return false;
  if (ctx.delveRuns.some((other) => other !== run && other.partyKey === key)) return false;
  run.partyKey = key;
  return true;
}

function rebindDelveRunToOccupant(ctx: SimContext, e: Entity, key: string): DelveRun | null {
  for (const run of ctx.delveRuns) {
    if (run.partyKey === null || run.partyKey === key) continue;
    if (!insideDelveRunBand(e, run)) continue;
    if (rebindDelveRun(ctx, run, key)) return run;
  }
  return null;
}

function ejectStaleDelveOccupants(ctx: SimContext, run: DelveRun, pids: readonly number[]): void {
  const delve = DELVES[run.delveId];
  pids.forEach((pid, i) => {
    restorePetFromDelveStash(ctx, pid);
    ejectToDelveDoor(ctx, pid, delve, i);
  });
}

export function delveRunForEntity(ctx: SimContext, e: Entity): DelveRun | null {
  // A player's owned mob (a hunter's beast, a warlock's demon, a pet or guardian
  // summoned inside the delve) walks its owner's run, so it collides with the same room walls and doors.
  // It is never in run.mobIds, and the player lookup below keys on the entity's own
  // id. The delve companion keeps its existing (unclamped) movement.
  if (e.kind === 'mob' && e.ownerId !== null && !ctx.isDelveCompanionMob(e)) {
    return delveRunForPlayer(ctx, e.ownerId);
  }
  const byPlayer = delveRunForPlayer(ctx, e.id);
  if (byPlayer) return byPlayer;
  return delveRunForMob(ctx, e.id);
}

// Module-bounds clamp + the door/prop solids clamp are pure delve interior
// geometry shared with src/render/ (the self-motion predictor): they live in
// the sibling leaf module geometry.ts, which carries no SimContext, rather
// than here (imported above). Re-exported so runsMod.clampDelveModuleBounds /
// runsMod.delveModuleZOffset (sim.ts, unstuck.ts) keep resolving unchanged.
// The daily Marks window moved to daily_window.ts; re-exported for every caller.
// The implemented-affix set moved to floor_plan.ts with the affix plan.
export {
  clampDelveModuleBounds,
  DELVE_DAILY_FULL_CLEARS,
  DELVE_IMPLEMENTED_AFFIXES,
  delveBonusMarksFor,
  delveModuleZOffset,
  refreshDelveDaily,
};

// Closed portcullis doors block the full walkable aisle until all plates fire;
// solid props (chests, cracked graves, an intact destructible wall) block as
// circles so you cannot walk through them. Pressure plates and open passages
// stay walkable. Mobs and the companion route through the same clamp. Builds
// the explicit solids list from the run's authoritative object state (same
// iteration order and kind checks as before the extraction) and delegates the
// actual clamp math to clampDelveDoorSolids.
export function clampDelveDoors(
  ctx: SimContext,
  run: DelveRun,
  x: number,
  z: number,
  r: number,
): { x: number; z: number } {
  const solids: DelveDoorClampSolid[] = [];
  for (const id of run.objectIds) {
    const state = run.objectState[id];
    if (!state) continue;
    const obj = ctx.entities.get(id);
    if (!obj) continue;
    if (state.kind === 'locked_door') {
      if (state.open) continue;
      solids.push({ kind: 'locked_door', x: obj.pos.x, z: obj.pos.z, hp: obj.hp });
      continue;
    }
    if (isDelveDoorClampKind(state.kind)) {
      solids.push({ kind: state.kind, x: obj.pos.x, z: obj.pos.z, hp: obj.hp });
    }
  }
  return clampDelveDoorSolids(solids, x, z, r);
}

export function delveModuleEntry(ctx: SimContext, run: DelveRun): Vec3 {
  const moduleId = run.modules[run.moduleIndex] as DelveModuleId;
  const layout = DELVE_MODULE_LAYOUTS[moduleId];
  const entry = layout ? delveLayoutEntry(layout) : { x: 0, z: 8 };
  const zBase = delveModuleZOffset(run);
  return ctx.groundPos(run.origin.x + entry.x, run.origin.z + zBase + entry.z);
}

// Party members placed at a shared entry/door point are spread around it so they
// never land coincident (stacked hitboxes read as "glitched into each other" and
// let one player's movement visually drag another's overlapping model).
const DELVE_MEMBER_SPAWN_SPREAD = 2.2;

export function delveMemberSpawnPos(ctx: SimContext, entry: Vec3, slotIndex: number): Vec3 {
  if (slotIndex <= 0) return entry;
  const angle = (slotIndex * Math.PI * 2) / 6;
  return ctx.groundPos(
    entry.x + Math.cos(angle) * DELVE_MEMBER_SPAWN_SPREAD,
    entry.z + Math.sin(angle) * DELVE_MEMBER_SPAWN_SPREAD,
  );
}

export function delveRunForPlayer(ctx: SimContext, pid: number): DelveRun | null {
  // The vault craft gate's membership arm probes this EVERY snapshot per
  // connected session (the cvault wire signature). With no live runs there is
  // nothing either scan below could find (both are keyed into ctx.delveRuns),
  // so return before touching the entity at all; and when runs DO exist, the
  // party key (a minted template-literal string) is lazily built only once a
  // run's cheap dx band admits the position or the player stands in the delve
  // band, so the common open-world session allocates nothing here. Inside the
  // loop the order is dx band, then key, then the occupancy-radius walk: the
  // key reject stays ahead of the O(modules) radius walk (same-delve runs at
  // different slots share origin.x, so an in-delve session would otherwise
  // pay that walk per foreign run), and every continue keeps the ORIGINAL
  // comparison sense via negation, so a non-finite coordinate still matches
  // nothing (NaN > 120 is as false as NaN <= 120; a bare `> 120` continue
  // would fall through and bind a corrupt position to its party's live run).
  // The predicate is the same conjunction as before, so the first match over
  // delveRuns order is unchanged and no draw or outcome can move.
  if (ctx.delveRuns.length === 0) return null;
  const e = ctx.entities.get(pid);
  if (!e) return null;
  let key: string | null = null;
  const keyOf = (): string => {
    if (key === null) key = ctx.instanceKeyFor(pid);
    return key;
  };
  for (const run of ctx.delveRuns) {
    const dx = Math.abs(e.pos.x - run.origin.x);
    if (!(dx <= 120)) continue;
    if (run.partyKey !== keyOf()) continue;
    // Symmetric band ON PURPOSE, unlike the updateDelveRuns empty sweep's
    // asymmetric one: this lookup is key-gated (one run per delveId+key, and
    // delves sit 600u apart in x), so it can never bind a player to a NEIGHBOR
    // slot's run; the generous band only ever re-finds the caller's own run.
    const dz = Math.abs(e.pos.z - run.origin.z);
    if (!(dz <= delveOccupancyRadius(run))) continue;
    return run;
  }
  if (!isDelvePos(e.pos.x)) return null;
  const delve = delveAt(e.pos.x);
  if (!delve) return null;
  // keyOf(), not the bare `key`: the loop above only mints the key lazily, so a
  // session whose dx band admitted no run still holds null here and would match
  // a run whose partyKey is null. Resolving it first also gives the rebind a
  // definite string.
  const partyKey = keyOf();
  return (
    ctx.delveRuns.find((r) => r.delveId === delve.id && r.partyKey === partyKey) ??
    rebindDelveRunToOccupant(ctx, e, partyKey)
  );
}

export function delveRunForMob(ctx: SimContext, mobId: number): DelveRun | null {
  return ctx.delveRuns.find((r) => r.partyKey !== null && r.mobIds.includes(mobId)) ?? null;
}

// ----- pet stash (links to pets, P1) -----------------------------------------
// stowPetForDelve / restorePetFromDelveStash live in pet/pet_commands.ts (P1b, the
// pet domain owner) and are imported above; the delve lifecycle just calls them.

// ----- enter / leave / claim / spawn / free ----------------------------------

export function canEnterDelve(ctx: SimContext, pid: number): string | null {
  const r = ctx.resolve(pid);
  if (!r || r.e.dead) return 'You cannot enter a delve right now.';
  if (dungeonAt(r.e.pos.x)) return 'Leave the dungeon first.';
  if (isArenaPos(r.e.pos.x)) return 'Leave the arena first.';
  if (isDelvePos(r.e.pos.x)) return 'You are already in a delve.';
  if (ctx.tradeFor(pid)) return 'You cannot enter a delve while trading.';
  if (ctx.duelFor(pid)) return 'You cannot enter a delve during a duel.';
  if (ctx.arenaMatches.has(pid)) return 'You cannot enter a delve during an arena match.';
  if (ctx.bgMatches.has(pid)) return 'You cannot enter a delve during a battleground.';
  return null;
}

export function enterDelve(
  ctx: SimContext,
  delveId: string,
  tierPick: string,
  pid?: number,
  mode: DelveEntryMode = 'descent',
): void {
  const r = ctx.resolve(pid);
  const delve = DELVES[delveId];
  if (!r || !delve) return;
  // Resume: the saved descent decides the rank and tier, whatever the board sent.
  const saved = mode === 'resume' ? (r.meta.descentJournal?.saved ?? null) : null;
  if (mode === 'resume' && saved?.delveId !== delveId) {
    ctx.error(r.meta.entityId, 'You have no saved descent here.');
    return;
  }
  if (saved) tierPick = descentRankTierToken(saved.rank);
  // A descent's rank rides the tier as "rank_S"; it runs on the rank's base tier.
  // A Standard run has no rank and plays the rank's base tier.
  const rankPick = parseDescentRankToken(tierPick);
  const rank = mode === 'standard' ? null : rankPick;
  const tierId = rankPick ? DESCENT_RANK_TUNING[rankPick].tierId : tierPick;
  const gate = canEnterDelve(ctx, r.meta.entityId);
  if (gate) {
    ctx.error(r.meta.entityId, gate);
    return;
  }
  if (!delve.tiers.some((t) => t.id === tierId)) {
    ctx.error(r.meta.entityId, 'Unknown delve tier.');
    return;
  }
  const tierDef = delve.tiers.find((t) => t.id === tierId);
  const entryLevel = delveEntryLevel(delve, mode, tierId);
  // A Standard run on Heroic names the tier below; every other gate is the level alone.
  const tierGate = mode === 'standard' && r.e.level >= delve.minLevel;
  if (r.e.level < entryLevel && !tierGate) {
    const minLevel = mode === 'standard' ? delve.minLevel : entryLevel;
    ctx.error(r.meta.entityId, `You must be level ${minLevel} to enter ${delve.name}.`);
    return;
  }
  if (tierGate && tierDef?.minPlayerLevel && r.e.level < tierDef.minPlayerLevel) {
    ctx.error(
      r.meta.entityId,
      `You must be level ${tierDef.minPlayerLevel} to enter ${delve.name} on ${tierDef.label}.`,
    );
    return;
  }
  const party = ctx.partyOf(r.meta.entityId);
  if (party && party.members.length > delve.maxPlayers) {
    ctx.error(
      r.meta.entityId,
      `${delve.name} is meant for solo or duo delves. Parties of ${delve.maxPlayers + 1} or more may not enter.`,
    );
    return;
  }
  const crowded = !!party && party.members.length > 1;
  if (crowded && (mode === 'weekly' || mode === 'resume')) {
    ctx.error(
      r.meta.entityId,
      mode === 'weekly'
        ? 'The Weekly Descent is a solo run. Leave your party to enter.'
        : 'A saved descent is a solo run. Leave your party to continue it.',
    );
    return;
  }
  if (mode === 'daily' && crowded) {
    ctx.error(r.meta.entityId, 'The Daily Descent is a solo run. Leave your party to enter.');
    return;
  }
  const key = ctx.instanceKeyFor(r.meta.entityId);
  let run = ctx.delveRuns.find((d) => d.delveId === delveId && d.partyKey === key);
  if (!run) {
    run = ctx.delveRuns.find((d) => d.delveId === delveId && d.partyKey === null);
    if (!run) {
      ctx.error(r.meta.entityId, `All instances of ${delve.name} are busy. Try again soon.`);
      return;
    }
    claimDelveRun(ctx, run, key, delveId, tierId, mode, r.e.level, rank, saved);
    if (saved) {
      // The save is spent as the descent resumes: it pauses a run, never rewinds one.
      unfoldPlayer(run, r.meta.entityId, saved);
      if (run.endless) setAbyssalPressure(run.boons, run.endless.floor);
      setSavedDescent(r.meta, null);
    }
  } else {
    run.emptyFor = 0;
  }
  stowPetUnlessKept(ctx, r.meta.entityId);
  const entry = delveModuleEntry(ctx, run);
  const slotIndex = ctx.partyMembersForKey(key).length;
  const pos = delveMemberSpawnPos(ctx, entry, slotIndex);
  const p = r.e;
  // A live gather/fishing session never survives a delve teleport.
  cancelProfessionSessionOnDisplacement(ctx, p);
  p.pos = pos;
  p.prevPos = { ...pos };
  ctx.rebucket(p);
  settleTeleportArrival(p);
  p.facing = 0;
  p.prevFacing = 0;
  p.targetId = null;
  p.autoAttack = false;
  bringPetToOwner(ctx, r.meta.entityId);
  run.emptyFor = 0;
  // Whole-run roster watermark, taken after the teleport so the count includes
  // this player; it only ever grows for the life of the run.
  run.deedMaxParty = Math.max(run.deedMaxParty ?? 0, ctx.partyMembersForKey(key).length);
  if (key.startsWith('solo:') && delve.autoCompanionId && !run.companion) {
    ctx.spawnDelveCompanion(run, r.meta.entityId, delve.autoCompanionId);
  }
  joinDelveDescent(ctx, run, r.meta.entityId);
  ctx.emit({ type: 'log', text: delve.enterText, color: '#b9f', pid: r.meta.entityId });
  // A descent opens on a rest floor: its Pact, Candle and heal land now.
  if (isDescentRun(run)) grantRestFloorRewards(ctx, run, r.meta.entityId);
  ctx.emit({ type: 'delveEntered', delveId, tierId, pid: r.meta.entityId });
}

// Early-abandon path: drop the player back at the board door without completing
// (despawns the companion, restores the stowed pet, tears down any lockpick). The
// shipped in-delve exit instead runs through the 'surface_exit' interactable ->
// freeDelveRun, so this IWorld method (and its server 'leave_delve' command) is
// currently only reachable as scaffolding for a future explicit "Abandon Delve"
// control; kept wired in both worlds so that control needs no new plumbing.
/** Save a solo descent on a rest floor and leave by the same door (descent_save.ts). */
export function saveDescent(ctx: SimContext, pid?: number): void {
  const r = ctx.resolve(pid);
  if (!r || r.e.dead) return;
  const id = r.meta.entityId;
  const run = delveRunForPlayer(ctx, id);
  if (!run || !foldDescent(ctx, run, r.meta)) {
    ctx.error(id, 'You can only save a solo descent on a rest floor.');
    return;
  }
  // The banked Marks travel in the save, and a paused run has no end to report.
  if (!run.settled.includes(id)) run.settled.push(id);
  run.boons[id].reported = true;
  leaveDelve(ctx, id);
  ctx.emit({
    type: 'log',
    text: 'Your descent is saved. Continue it at the delve board.',
    color: '#b9f',
    pid: id,
  });
}

export function leaveDelve(ctx: SimContext, pid?: number): void {
  const r = ctx.resolve(pid);
  if (!r || r.e.dead) return;
  const run = delveRunForPlayer(ctx, r.meta.entityId);
  if (!run) return;
  const delve = DELVES[run.delveId];
  // Tear down the leaver's live lockpick session, if any (preserves the attempt).
  if (run.lockpick && run.lockpick.ownerId === r.meta.entityId) ctx.abandonLockpick(run);
  if (run?.companion) ctx.despawnDelveCompanion(run);
  restorePetFromDelveStash(ctx, r.meta.entityId);
  // Abandoning the descent: banked elite Marks settle (inside the daily window),
  // and the run's Votives and Omen fall away.
  settleDescentForPlayer(ctx, run, r.meta.entityId);
  reportDescentEnd(ctx, run, r.meta.entityId, descentLeaveOutcome(run));
  releaseDelveBoons(ctx, r.meta);
  const p = r.e;
  cancelProfessionSessionOnDisplacement(ctx, p);
  p.pos = ctx.groundPos(delve.doorPos.x, delveExitDropZ(delve.doorPos.z, delve.id));
  p.prevPos = { ...p.pos };
  ctx.rebucket(p);
  settleTeleportArrival(p);
  p.targetId = null;
  p.autoAttack = false;
  bringPetToOwner(ctx, r.meta.entityId);
  ctx.emit({ type: 'log', text: delve.leaveText, color: '#b9f', pid: r.meta.entityId });
  // An abandoned descent is over: with nobody left inside, free the slot now
  // rather than idling out the empty timeout (a re-entry starts a fresh seed).
  if (run.partyKey && ctx.partyMembersForKey(run.partyKey).length === 0) freeDelveRun(ctx, run);
}

export function claimDelveRun(
  ctx: SimContext,
  run: DelveRun,
  key: string,
  delveId: string,
  tierId: string,
  mode: DelveEntryMode = 'descent',
  entryLevel = 0,
  rank: DescentRank | null = null,
  saved: SavedDescent | null = null,
): void {
  const delve = DELVES[delveId];
  run.partyKey = key;
  run.rank = mode === 'standard' ? null : rank;
  // A descent scales to the player who opens it: their level against the delve's
  // minimum lifts or lowers every enemy, and each rest floor reads the party again
  // (descent_mob.ts followPartyLevel).
  run.levelLift = mode === 'standard' || entryLevel <= 0 ? 0 : entryLevel - delve.minLevel;
  // The Daily keeps the global draw (rng order stays the same) but plays the day's
  // shared seed, so every player meets the same floors, offers and affixes.
  const rolledSeed = ctx.rng.int(1, 0x7fffffff);
  const weekly = mode === 'weekly';
  run.daily = weekly ? descentWeekKey(ctx.resetDay) : mode === 'daily' ? ctx.resetDay : null;
  const twist = weekly ? twistOfWeek(ctx.resetDay) : null;
  run.twist = twist?.id ?? null;
  run.endless = null;
  run.seed = run.daily
    ? descentDailySeed(
        run.daily,
        (weekly ? weeklyDelveBoardId : dailyDelveBoardId)(delveId, tierId),
      )
    : (saved?.seed ?? rolledSeed);
  run.startedAt = ctx.time;
  run.tierId = tierId;
  // §7.6, roll Bountiful once at run start (Heroic 20% / Normal 8%; raised 4x
  // from the original 5%/2% launch tuning). This roll is DELVE-AGNOSTIC (keyed
  // only on tierId, not delveId), so the bump applies to every delve sharing
  // it, currently both the Collapsed Reliquary and The Drowned Litany, not
  // Drowned Litany alone: deliberate, to keep one canonical roll rather than
  // forking it per delve, and because Collapsed Reliquary's own Bountiful
  // Coffer (higher item-level ceiling, docs/prd/DELVE_HANDOFF.md §7.7) was
  // equally under-tuned. The motivating report was Drowned Litany's chase
  // epics landing near 1-in-700 per heroic clear once compounded with the
  // epic roll below (see drownedLitanyChestItemsForTier). Derived from
  // run.seed in its own stream (like affixes/modules): the ROLL ITSELF never
  // consumes a global ctx.rng draw. What happens downstream still depends on
  // the delve's own chest-loot function: drownedLitanyChestItemsForTier below
  // draws a fixed 2 global draws on every branch, so the Litany draw order is
  // rng-stable across the bountiful flip; the sibling delveChestItemsForTier
  // (lockpick_tiers.ts, Collapsed Reliquary) draws a variable count per
  // branch instead, a pre-existing asymmetry this bump exercises 4x more
  // often but does not introduce.
  run.bountiful = new Rng((run.seed ^ 0x600dc0ff) >>> 0).chance(tierId === 'heroic' ? 0.2 : 0.08);
  // The descent (docs/prd/delves-roguelike.md): a seeded floor plan, the affix
  // plan that wakes with depth, and the two-bay physical window (floor_plan.ts,
  // descent.ts). All run-local streams; no shared draw. A Standard delve stages
  // the classic fixed run through the same bays: its rooms and the finale, the
  // tier's affixes from the start and none waking later.
  const runMode = mode === 'standard' ? mode : 'descent';
  run.mode = runMode;
  run.floors =
    runMode === 'standard'
      ? buildStandardDelveFloorPlan(delve, tierId, run.seed)
      : buildDelveFloorPlan(delve, tierId, run.seed, !!run.rank);
  if (twist?.bossRush) {
    run.floors.forEach((floor, i) => {
      if (floor.kind !== 'elite') return;
      floor.kind = 'boss';
      floor.bossMobId = descentFloorBoss(run.seed, i);
      delete floor.eliteMobId;
    });
  }
  run.floorIndex = 0;
  const startAffixes = run.rank ? descentStartAffixes(run.rank, run.twist) : undefined;
  run.affixPlan =
    runMode === 'standard' ? [] : buildDelveAffixPlan(delve, tierId, run.seed, true, startAffixes);
  run.affixes =
    runMode === 'standard'
      ? rollDelveAffixes(delve, tierId, run.seed)
      : run.affixPlan.slice(
          0,
          startAffixes ?? (delve.tiers.find((t) => t.id === tierId) ?? delve.tiers[0]).affixCount,
        );
  run.modules = delveBayWindow(run.floors, 0);
  run.moduleIndex = 0;
  run.candles = {};
  run.candlesSpent = {};
  run.boons = {};
  run.memberOrder = [];
  run.eliteMarks = {};
  run.settled = [];
  run.finished = [];
  run.completed = false;
  run.emptyFor = 0;
  run.deathsThisRun = {};
  run.deedMaxParty = 0;
  run.objectState = {};
  run.raiseDeadChannel = null;
  run.restlessPending = [];
  run.badAirTimer = 0;
  run.blackwaterTimer = 0;
  run.companionBarks = [];
  run.companionReviveUsed = false;
  run.companion = undefined;
  run.exitPortalOpen = false;
  run.rewardChestId = null;
  run.surfaceExitId = null;
  run.objective = { kind: delve.objective, counts: [0], complete: false };
  clearDrownedLitanyBossState(run);
  clearDrownedLitanyRiteState(run);
  const origin = delveOriginOf(run);
  run.origin = { x: origin.x, z: origin.z };
  if (saved) {
    unfoldRun(ctx, run, saved);
    // A save resumes on a rest floor, perhaps levels later: its enemies catch up there.
    if (entryLevel > 0) followPartyLevel(run, [entryLevel]);
  }
  spawnDelveModule(ctx, run);
}

export function spawnDelveModule(ctx: SimContext, run: DelveRun): void {
  for (const id of run.mobIds) {
    if (!ctx.entities.has(id)) continue;
    for (const meta of ctx.players.values()) {
      const e = ctx.entities.get(meta.entityId);
      if (e?.targetId === id) e.targetId = null;
    }
    ctx.dropEntity(id);
  }
  run.mobIds = [];
  dropRunaway(ctx, run);
  for (const id of run.objectIds) {
    if (ctx.entities.has(id)) ctx.dropEntity(id);
  }
  run.objectIds = [];
  run.objectState = {};
  run.raiseDeadChannel = null;
  // Pending Restless Graves spawns are room state: a spawn queued in the old
  // room must die with it, or it rises there after the advance and joins the
  // NEW room's mob list, sealing that room's portal forever.
  run.restlessPending = [];
  run.exitPortalOpen = false;
  run.rewardChestId = null;
  run.surfaceExitId = null;
  clearDrownedLitanyBossState(run);
  clearDrownedLitanyRiteState(run);
  run.litanyBaptistry = undefined;

  const moduleId = run.modules[run.moduleIndex];
  const mod = DELVE_MODULES[moduleId];
  if (!mod) return;
  const delve = DELVES[run.delveId];
  const tier = delve.tiers.find((t) => t.id === run.tierId) ?? delve.tiers[0];
  const zBase = delveModuleZOffset(run);
  // The floor's staging (docs/prd/delves-roguelike.md section 4): its kind, the
  // depth's level bonus and health/damage scale. A pre-descent run (no floor
  // plan) stages a plain fight at the tier's bonus, exactly as before.
  const floor = currentDelveFloor(run);
  const levelBonus = (floor?.levelBonus ?? tier.enemyLevelBonus) + (run.levelLift ?? 0);
  const scalePct = floor?.scalePct ?? 0;
  const spawnSet = pickDelveSpawnSet(mod, run.seed, run.floorIndex);
  if (!spawnSet) return;
  const spawnMob = (mobId: string, x: number, z: number, prep?: (mob: Entity) => void): void => {
    const template = MOBS[mobId];
    if (!template) return;
    const mob = createMob(
      ctx.nextId++,
      template,
      isDescentRun(run)
        ? descentEnemyLevel(run)
        : Math.min(MAX_LEVEL, template.minLevel + levelBonus),
      ctx.groundPos(run.origin.x + x, run.origin.z + zBase + z),
    );
    mob.facing = Math.PI;
    mob.prevFacing = mob.facing;
    prep?.(mob);
    if (isDescentRun(run)) stageDescentMob(mob, run, floor);
    else {
      applyDelveFloorScaling(mob, scalePct);
      if (floor?.endless) applyEndlessScaling(mob, floor.endless);
    }
    if (run.affixes.includes('belligerent_dead') && mobId === 'grave_silt_bulwark') {
      mob.maxHp = Math.round(mob.maxHp * 1.1);
      mob.hp = mob.maxHp;
    }
    ctx.addEntity(mob);
    run.mobIds.push(mob.id);
  };
  const baptistry = mod.id === 'litany_baptistry' && run.delveId === 'drowned_litany';
  // The Nemesis (nemesis.ts): one more enemy in a plain fight, or this floor's boss.
  const nemesis = nemesisDue(ctx, run, floor);
  let raised: Entity | null = null;
  const raise = (mob: Entity): void => {
    raiseNemesis(run, mob);
    raised = mob;
  };
  if (nemesis && floor?.kind === 'boss') floor.bossMobId = nemesis.mobId;
  if (floor?.kind === 'shrine') {
    // A quiet floor: no enemies, no room puzzle, one shrine at the room's heart.
    spawnDescentShrine(ctx, run, zBase);
  } else if (floor?.kind === 'rest') {
    // A rest floor: no enemies. Its Pact offer, Candle and full heal land on
    // entry (descent.ts onDelveFloorEntered). About one in three also holds a
    // Cursed Altar once First Light is earned: an S tier Pact for a curse that lasts the run.
    if (cursedAltarStands(ctx, run)) spawnDescentShrine(ctx, run, zBase, CURSED_ALTAR_NAME);
  } else if (floor?.kind === 'boss') {
    // A boss floor: a random rift boss alone where the room's last pack stood.
    // Its health and weapon are the delve's own boss's at this level, so the
    // floor keeps the tuned difficulty and only the kit changes; then it is
    // scaled like the floor. Its rift kit runs to the rank's budget.
    const delveBossId = DELVES[run.delveId]?.bosses[0];
    const bossId = floor.bossMobId ?? delveBossId;
    const anchor = spawnSet.spawns[spawnSet.spawns.length - 1] ?? { x: 0, z: 40 };
    if (bossId) {
      spawnMob(bossId, anchor.x, anchor.z, (mob) => {
        const ref = delveBossId ? MOBS[delveBossId] : undefined;
        if (!ref || bossId === delveBossId) return;
        if (nemesis) raised = mob;
        const twin = createMob(-1, ref, mob.level, mob.pos);
        mob.maxHp = twin.maxHp;
        mob.hp = twin.maxHp;
        if (twin.weapon) mob.weapon = { ...twin.weapon };
        mob.riftMechanicLimit = DESCENT_RIFT_BOSS_BUDGET[run.rank ?? 'C'];
        mob.riftMechanicSpacing = RIFT_MECHANIC_SPACING_SEC;
        if (nemesis) raiseNemesis(run, mob);
      });
    }
  } else if (floor?.kind === 'elite' && floor.eliteMobId) {
    // The elite stands where the room's last pack stood; the first two of the
    // room's mobs are its escort.
    const spawns = spawnSet.spawns;
    const peril = perilOf(floor);
    spawns.slice(0, Math.min(2, spawns.length - 1)).forEach((spawn, i) => {
      // A Vanguard's escorts are elites too, one of each kind the delve has.
      const elites = i < (peril?.extraElites ?? 0) ? (DELVES[run.delveId]?.elitePool ?? []) : [];
      const elite = elites[i % Math.max(1, elites.length)];
      spawnMob(elite ?? spawn.mobId, spawn.x, spawn.z);
      if (!elite && peril?.doubled) {
        spawnMob(spawn.mobId, spawn.x + (spawn.x > 0 ? -1.6 : 1.6), spawn.z - 1.2);
      }
    });
    const anchor = spawns[spawns.length - 1] ?? { x: 0, z: 40 };
    spawnMob(floor.eliteMobId, anchor.x, anchor.z);
  } else if (baptistry) {
    initLitanyBaptistryModule(ctx, run, levelBonus, zBase);
  } else {
    // A descent's plain fight swaps one of its mobs for one of the delve's
    // elites (seeded per floor, so every client and a replay agree).
    const swaps = descentEliteSwaps(run, floor, spawnSet.spawns.length);
    spawnSet.spawns.forEach((spawn, i) => {
      const elite = swaps.find((s) => s.index === i)?.mobId;
      const waits = !raised && nemesis?.mobId === spawn.mobId && floor?.kind === 'finale';
      spawnMob(elite ?? spawn.mobId, spawn.x, spawn.z, waits ? raise : undefined);
      // A Swarm (perilous_path.ts): every ordinary enemy brings a second, a step away
      // toward the room's centre aisle.
      if (!elite && perilOf(floor)?.doubled) {
        spawnMob(spawn.mobId, spawn.x + (spawn.x > 0 ? -1.6 : 1.6), spawn.z - 1.2);
      }
    });
  }
  if (nemesis && nemesisJoinsRoom(nemesis.mobId)) {
    // Where the last pack stands, a step toward the room's middle.
    const anchor = spawnSet.spawns[spawnSet.spawns.length - 1] ?? { x: 0, z: 40 };
    spawnMob(nemesis.mobId, anchor.x + (anchor.x > 0 ? -2.5 : 2.5), anchor.z - 2, raise);
  }
  if (nemesis && raised) meetNemesis(ctx, run, raised, nemesis);
  // A descent's rooms are plain fights: no plates, valves, doors, walls or graves
  // (the floor hazards stay). Only a Standard delve stages its room puzzles.
  const quiet = floor?.kind === 'shrine' || floor?.kind === 'rest' || floor?.kind === 'boss';
  if (!quiet && !isDescentRun(run)) spawnDelveInteractables(ctx, run, mod, zBase);
  const isFinale = isDelveFinaleFloor(run);
  if (!isFinale) spawnDelveModuleExit(ctx, run, mod, zBase);
  else if (run.delveId === 'drowned_litany') initDrownedLitanyBossState(run);
  if (!isFinale && perilAhead(run)) spawnPerilousPassage(ctx, run, mod, zBase);
  if (forgeStands(run)) spawnPactForge(ctx, run, zBase);
  if (isDescentRun(run) && floor?.kind === 'rest') spawnRestVendor(ctx, run, zBase);
  emitDelveModuleEnter(ctx, run, mod);
  if (run.companion) {
    const companion = ctx.entities.get(run.companion.entityId);
    if (companion) {
      const entry = delveModuleEntry(ctx, run);
      companion.pos = ctx.groundPos(entry.x + 1.5, entry.z);
      companion.prevPos = { ...companion.pos };
      ctx.rebucket(companion);
    }
  }
}

/** Salt for the per-floor elite swap stream (distinct from the run's other streams). */
const ELITE_SWAP_SALT = 0x3e11e7e5;

/** Which spawn of a descent's plain fight becomes an elite, and which elite; null
 * outside a descent's combat floor or when the delve has no elites. */
export function descentEliteSwap(
  run: DelveRun,
  floor: DelveFloorPlan | null,
  spawnCount: number,
): { index: number; mobId: string } | null {
  if (!isDescentRun(run) || floor?.kind !== 'combat' || spawnCount <= 0) return null;
  const pool = DELVES[run.delveId]?.elitePool ?? [];
  if (pool.length === 0) return null;
  const rng = new Rng(
    (run.seed ^ ELITE_SWAP_SALT ^ Math.imul(run.floorIndex + 1, 0x9e3779b1)) >>> 0,
  );
  const index = rng.int(0, spawnCount - 1);
  return { index, mobId: pool[rng.int(0, pool.length - 1)] };
}

/** Every elite a plain fight stages: the usual swap, then a Weekly twist's and a peril's
 *  extra ones on the spawns after it. */
export function descentEliteSwaps(
  run: DelveRun,
  floor: DelveFloorPlan | null,
  spawnCount: number,
): { index: number; mobId: string }[] {
  const first = descentEliteSwap(run, floor, spawnCount);
  if (!first) return [];
  // The usual elite stays away while the descent is eased (descent_levels.ts).
  const usual = descentEased(DELVES[run.delveId], descentEnemyLevel(run)) ? 0 : 1;
  const want = Math.min(
    spawnCount,
    (weeklyTwist(run.twist)?.elitesPerFight ?? usual) + (perilOf(floor)?.extraElites ?? 0),
  );
  return Array.from({ length: want }, (_, i) => ({
    index: (first.index + i) % spawnCount,
    mobId: first.mobId,
  }));
}

export function freeDelveRun(ctx: SimContext, run: DelveRun): void {
  // Any member the run never settled (an idle timeout after a hearth, a stale
  // eject) still collects their banked elite Marks; settle is idempotent.
  for (const pid of run.memberOrder) {
    settleDescentForPlayer(ctx, run, pid);
    reportDescentEnd(ctx, run, pid, descentLeaveOutcome(run));
  }
  for (const [pid, b] of Object.entries(run.boons)) {
    const meta = ctx.players.get(Number(pid));
    if (meta && meta.delveBoons === b) releaseDelveBoons(ctx, meta);
  }
  ctx.abandonLockpick(run);
  dropRunaway(ctx, run);
  run.runawaySpent = undefined;
  run.runawayForced = undefined;
  run.peril = undefined;
  run.nemesis = undefined;
  run.nemesisMet = undefined;
  run.floorClockAt = undefined;
  run.fightSeconds = undefined;
  run.splits = undefined;
  if (run.companion) ctx.despawnDelveCompanion(run);
  for (const id of run.mobIds) {
    if (!ctx.entities.has(id)) continue;
    for (const meta of ctx.players.values()) {
      const e = ctx.entities.get(meta.entityId);
      if (e?.targetId === id) e.targetId = null;
    }
    ctx.dropEntity(id);
  }
  for (const id of run.objectIds) {
    if (ctx.entities.has(id)) ctx.dropEntity(id);
  }
  run.partyKey = null;
  run.seed = 0;
  run.tierId = 'normal';
  run.mode = 'descent';
  run.affixes = [];
  run.affixPlan = [];
  run.modules = [];
  run.moduleIndex = 0;
  run.floors = [];
  run.floorIndex = 0;
  run.candles = {};
  run.candlesSpent = {};
  run.boons = {};
  run.memberOrder = [];
  run.eliteMarks = {};
  run.settled = [];
  run.finished = [];
  run.mobIds = [];
  run.objectIds = [];
  run.objective = { kind: DELVES[run.delveId].objective, counts: [0], complete: false };
  run.rank = null;
  run.twist = null;
  run.completed = false;
  run.emptyFor = 0;
  run.deathsThisRun = {};
  run.deedMaxParty = 0;
  run.objectState = {};
  run.raiseDeadChannel = null;
  run.restlessPending = [];
  run.badAirTimer = 0;
  run.blackwaterTimer = 0;
  run.companionBarks = [];
  run.companionReviveUsed = false;
  run.companion = undefined;
  run.exitPortalOpen = false;
  run.bountiful = false;
  run.rewardChestId = null;
  run.surfaceExitId = null;
  run.lockpick = null;
  clearDrownedLitanyBossState(run);
  clearDrownedLitanyRiteState(run);
}

// ----- tick driver + run progression -----------------------------------------

export function updateDelveRuns(ctx: SimContext): void {
  for (const run of ctx.delveRuns) {
    // The lockpick per-step clock is enforced for EVERY run slot. partyKey ===
    // null means a FREE (unclaimed) slot, skipped by tickDelveRun below; a
    // claimed solo run carries `solo:<pid>` (claimDelveRun via instanceKeyFor),
    // so it ticks like any party run and its lock times out identically.
    ctx.tickLockpickTimeout(run);
    if (run.partyKey !== null) tickDelveRun(ctx, run);
  }
  if (ctx.tickCount % 20 !== 0) return;
  sweepStaleDelveBoons(ctx);
  for (const run of ctx.delveRuns) {
    if (run.partyKey === null) continue;
    let occupied = false;
    let ownerOccupied = false;
    const staleOccupants = new Map<string, number[]>();
    for (const meta of ctx.players.values()) {
      const e = ctx.entities.get(meta.entityId);
      // insideDelveRunBand is the asymmetric band: the old symmetric +-radius check
      // reached into the SOUTH neighbor's rooms, letting busy neighbors pin an
      // abandoned run claimed forever. delveRunForPlayer keeps its symmetric band on
      // purpose: it is key-gated, so cross-slot binding is unreachable there.
      if (!e || !insideDelveRunBand(e, run)) continue;
      occupied = true;
      const key = ctx.instanceKeyFor(meta.entityId);
      if (key === run.partyKey) {
        ownerOccupied = true;
        continue;
      }
      const occupants = staleOccupants.get(key);
      if (occupants) occupants.push(meta.entityId);
      else staleOccupants.set(key, [meta.entityId]);
    }
    // Catches an occupant who changed party and then never moved or acted, so the
    // on-demand re-bind in delveRunForPlayer never ran for them. If the stale
    // occupant split from a still-owned run, or their new key already owns a
    // different slot, send them back to the door instead of leaving a claimed run
    // pinned under a key no current player can resolve.
    if (staleOccupants.size > 0) {
      const stalePids = [...staleOccupants.values()].flat();
      if (ownerOccupied) {
        ejectStaleDelveOccupants(ctx, run, stalePids);
      } else if (staleOccupants.size === 1) {
        const [[strandedKey, strandedPids]] = [...staleOccupants];
        if (!rebindDelveRun(ctx, run, strandedKey)) {
          ejectStaleDelveOccupants(ctx, run, strandedPids);
          freeDelveRun(ctx, run);
          continue;
        }
      } else {
        ejectStaleDelveOccupants(ctx, run, stalePids);
        freeDelveRun(ctx, run);
        continue;
      }
    }
    if (occupied) run.emptyFor = 0;
    else {
      run.emptyFor += 1;
      if (run.emptyFor >= INSTANCE_EMPTY_TIMEOUT) freeDelveRun(ctx, run);
    }
  }
}

export function ejectToDelveDoor(
  ctx: SimContext,
  pid: number,
  delve: DelveDef,
  slotIndex = 0,
): void {
  const r = ctx.resolve(pid);
  if (!r) return;
  const p = r.e;
  // A live free eject (nobody died) still displaces: end any session first.
  cancelProfessionSessionOnDisplacement(ctx, p);
  const wasDead = p.dead;
  p.dead = false;
  const door = ctx.groundPos(delve.doorPos.x, delveExitDropZ(delve.doorPos.z, delve.id));
  p.pos = delveMemberSpawnPos(ctx, door, slotIndex);
  p.prevPos = { ...p.pos };
  ctx.rebucket(p);
  p.facing = 0;
  p.prevFacing = 0;
  // The Keeper's Toll survives a delve eject too (see resurrection.ts), and so
  // does a FLASK aura: this is an EJECT rather than a death, so reusing the
  // death filter here means the flask deliberately rides through it. That is
  // the consistent answer (a player ejected from a delve has not died, and
  // taking their flask would be a harsher outcome than dying), and it is a
  // deliberate widening of the marker's reach recorded in the phase ledger.
  // Every other aura clears.
  p.auras = aurasSurvivingDeath(p.auras);
  p.ccDr.clear();
  // Leaving the descent ends its Votives and Omen (re-baked from talents below).
  r.meta.delveBoons = null;
  recalcPlayerStats(p, r.meta.cls, r.meta.equipment, r.meta.talentMods, r.meta.equipmentInstance);
  p.hp = p.maxHp;
  p.resource =
    p.resourceType === 'mana'
      ? p.maxResource
      : p.resourceType === 'energy' || p.resourceType === 'focus'
        ? 100
        : 0;
  p.targetId = null;
  p.combatTimer = 99;
  p.inCombat = false;
  p.autoAttack = false;
  Object.assign(r.meta.moveInput, emptyMoveInput());
  // Ejecting a dead member (a party run that fails while they lie dead) stands them
  // back up, so it hands back the pet their death took, like every resurrection.
  if (wasDead) restorePetOnOwnerRevive(ctx, p);
  bringPetToOwner(ctx, pid);
}

export function failDelveRun(ctx: SimContext, run: DelveRun): void {
  const delve = DELVES[run.delveId];
  const members = run.partyKey ? ctx.partyMembersForKey(run.partyKey) : [];
  const floorIndex = run.floorIndex;
  const floorCount = run.floors.length;
  members.forEach((pid, i) => {
    // A wipe keeps what each floor banked; the elite's Marks settle here.
    settleDescentForPlayer(ctx, run, pid);
    restorePetFromDelveStash(ctx, pid);
    ejectToDelveDoor(ctx, pid, delve, i);
    ctx.emit({
      type: 'delveFailed',
      delveId: run.delveId,
      tierId: run.tierId,
      floorIndex,
      floorCount,
      pid,
    });
    ctx.emit({ type: 'log', text: `${delve.name} run failed.`, color: '#f66', pid });
    reportDescentEnd(ctx, run, pid, 'fallen');
  });
  freeDelveRun(ctx, run);
}

export function onDelveBossDefeated(ctx: SimContext, run: DelveRun): void {
  // Guard against double-spawn (e.g. if called twice due to a race)
  if (run.rewardChestId !== null) return;
  const delve = DELVES[run.delveId];
  const moduleId = run.modules[run.moduleIndex] as DelveModuleId;
  if (moduleId !== delve.finaleModuleId) return;
  const layout = DELVE_MODULE_LAYOUTS[moduleId];
  const zBase = delveModuleZOffset(run);
  const dais = layout?.dais ?? { x: 0, z: 52 };
  const members = run.partyKey ? ctx.partyMembersForKey(run.partyKey) : [];
  for (const pid of members) {
    ctx.emit({ type: 'delveObjectiveComplete', delveId: run.delveId, tierId: run.tierId, pid });
  }
  // Drop any stale module_exit (same z as dais / north passage) before placing rewards.
  for (const id of [...run.objectIds]) {
    if (run.objectState[id]?.kind !== 'module_exit') continue;
    ctx.dropEntity(id);
    run.objectIds = run.objectIds.filter((oid) => oid !== id);
    delete run.objectState[id];
  }
  if (run.delveId === 'drowned_litany') {
    spawnDrownedLitanyRite(ctx, run, zBase, (c, r, kind, pos) =>
      createDelveObject(c, r, kind, pos),
    );
    return;
  }
  // Centre aisle, toward the entrance (south) edge of the dais and facing the
  // approaching player, clear of the north surface-exit stairs at dais.z+6.
  const chestLocalZ = dais.z - 14;
  const chestPos = ctx.groundPos(run.origin.x, run.origin.z + zBase + chestLocalZ);
  const chest = createDelveObject(ctx, run, 'locked_chest', chestPos);
  chest.facing = Math.PI; // face south, toward the player entering from the aisle
  chest.prevFacing = Math.PI;
  run.rewardChestId = chest.id;
  run.objectState[chest.id].attemptAvailable = true;
  if (!run.partyKey) return;
  for (const pid of members) {
    ctx.emit({
      type: 'log',
      text: 'The boss falls. A warded reliquary chest rises on the dais. Pick its lock to claim your spoils.',
      color: '#8f8',
      pid,
    });
  }
}

// Base Marks payout for one clear. PRD §6.5 FR-5.3: full Marks for the first 3
// completions per reset day (1 Normal / 2 Heroic), then a diminished payout
// (Heroic 1 guaranteed, Normal 50% chance of 1). Reads `markClears` BEFORE the
// caller increments it. NOTE: the §6.7 FR-7.1 Heroic "+30% Marks" rides the
// tier `rewardMult` (1.3) but rounds to no per-clear difference at this base;
// the real Heroic edge is the in-window 2-vs-1 plus the post-window
// guaranteed-vs-50% rule. Uses `ctx.rng` only (deterministic).
export function delveMarkPayout(ctx: SimContext, run: DelveRun, meta: PlayerMeta): number {
  const isHeroic = run.tierId === 'heroic';
  // The first DELVE_DAILY_FULL_CLEARS clears/day pay full: 1 Normal / 2 Heroic
  // (§7.4); this reads markClears BEFORE the caller increments it, hence `<`.
  // After that, Heroic still guarantees 1; Normal has a 50% shot. (The old
  // `Math.round(rewardMult)` rounded Heroic's 1.3 down to 1, silently erasing
  // the Heroic advantage.)
  if (meta.delveDaily.markClears < DELVE_DAILY_FULL_CLEARS) return isHeroic ? 2 : 1;
  if (isHeroic) return 1;
  return ctx.rng.chance(0.5) ? 1 : 0;
}

// Unlock the next un-owned lore journal entry (PRD §6.4 / §7.6, five entries
// across repeat clears). Emits a stable lore id (no English crosses the sim
// boundary); the client localises it via the `delveUi.lore.*` keys.
export function unlockNextDelveLore(ctx: SimContext, meta: PlayerMeta, pid: number): void {
  const idx = meta.delveLoreUnlocked.size;
  if (idx >= DELVE_LORE_ORDER.length) return;
  const loreId = DELVE_LORE_ORDER[idx];
  meta.delveLoreUnlocked.add(loreId);
  ctx.emit({ type: 'delveLoreUnlock', loreId, pid });
}

// Shared per-member clear economy used by BOTH completion paths so they cannot
// diverge: daily reset, first-vs-repeat XP, Marks (FR-5.3), clear tally, copper,
// next lore entry, pet restore, and the delveComplete event.
export function grantDelveClearTo(
  ctx: SimContext,
  run: DelveRun,
  delve: DelveDef,
  meta: PlayerMeta,
  pid: number,
): void {
  refreshDelveDaily(ctx, meta);
  const tier = delve.tiers.find((t) => t.id === run.tierId);
  const clearKey = `${run.delveId}:${run.tierId}`;
  const firstClear = !meta.delveDaily.firstClearXp.has(clearKey);
  // Per-tier reward overrides (Heroic 1050/650, copper 16-24) fall back to the
  // delve's Normal baseRewards when a tier omits them.
  const xp = firstClear
    ? (tier?.firstClearXp ?? delve.baseRewards.firstClearXp)
    : (tier?.repeatClearXp ?? delve.baseRewards.repeatClearXp);
  if (firstClear) meta.delveDaily.firstClearXp.add(clearKey);
  // The Drowned Litany pays double Marks per clear vs. the Collapsed Reliquary
  // (delve index 1 vs. 0): a deliberate currency-curve step, not a formula change.
  const marks = delveMarkPayout(ctx, run, meta) * (delve.id === 'drowned_litany' ? 2 : 1);
  meta.delveDaily.markClears += 1;
  meta.delveMarks += marks;
  const unlocksBefore = delveUnlocksForMeta(meta);
  meta.delveClears[clearKey] = (meta.delveClears[clearKey] ?? 0) + 1;
  if (!run.twist) {
    meta.delveDeepest = Math.max(meta.delveDeepest, run.floors.length);
    stampDescentBest(ctx.entities.get(meta.entityId), meta.delveDeepest);
  }
  ctx.grantXp(xp, meta);
  // A descent's clear pays the tier's descent copper multiplier (same single draw).
  const copper = Math.round(
    ctx.rng.int(
      tier?.copperMin ?? delve.baseRewards.copperMin,
      tier?.copperMax ?? delve.baseRewards.copperMax,
    ) * (run.mode === 'descent' ? descentTierCopperMult(run.tierId, run.rank) : 1),
  );
  meta.copper += copper;
  // The descent's finish extras: banked elite Marks, Votive and Omen payoffs
  // (descent.ts), then any unlock rung this finish just earned.
  grantDescentFinish(ctx, run, meta, pid, { xp, copper });
  announceDescentUnlocks(ctx, meta, unlocksBefore);
  unlockNextDelveLore(ctx, meta, pid);
  // Clear predicates re-check; a heroic run whose watermark never saw a second
  // player is the solo task.
  deedsMod.onDelveClearForDeeds(ctx, meta, run);
  ctx.maybeCompanionBark(run, pid, 'completion');
  restorePetFromDelveStash(ctx, pid);
  ctx.emit({ type: 'delveComplete', delveId: run.delveId, tierId: run.tierId, pid });
}

// Returns the members actually credited with this clear (empty when the run
// was already completed). The chest/rite bonus granters iterate THAT list, so
// a bonus can only ever ride a clear this call just granted: the per-member
// `markClears` tally the window check reads is the one this pass incremented,
// structurally, not by call-site convention.
export function grantDelveRewards(ctx: SimContext, run: DelveRun): number[] {
  // An already-completed run credits nobody, so the downstream granters pay NO
  // bonus at all (no marks, no copper, no lockpickBonus event); deliberate,
  // and safer than the old double-pay, but it couples the whole bonus to this
  // flag. A future second grant path must carry its own credited list rather
  // than fall back to party membership. Pinned by the "already-completed"
  // tests in tests/delves.test.ts.
  if (run.completed) return [];
  run.completed = true;
  const delve = DELVES[run.delveId];
  const members = run.partyKey ? ctx.partyMembersForKey(run.partyKey) : [];
  const credited: number[] = [];
  for (const pid of members) {
    const meta = ctx.players.get(pid);
    if (!meta) continue;
    grantDelveClearTo(ctx, run, delve, meta, pid);
    credited.push(pid);
  }
  return credited;
}

export function openDelveSurfaceExit(ctx: SimContext, run: DelveRun): void {
  if (run.surfaceExitId !== null) return;
  const moduleId = run.modules[run.moduleIndex] as DelveModuleId;
  const layout = DELVE_MODULE_LAYOUTS[moduleId];
  const zBase = delveModuleZOffset(run);
  const dais = layout?.dais ?? { x: 0, z: 52 };
  const exitLocalZ = Math.min(layout.zMax - 2, dais.z + 6);
  const exitPos = ctx.groundPos(run.origin.x + dais.x, run.origin.z + zBase + exitLocalZ);
  const exitObj = createDelveObject(ctx, run, 'surface_exit', exitPos);
  run.objectState[exitObj.id].open = true;
  run.surfaceExitId = exitObj.id;
  if (!run.partyKey) return;
  for (const pid of ctx.partyMembersForKey(run.partyKey)) {
    ctx.emit({
      type: 'log',
      text: 'A stairway to the surface opens. Press F at the stairs to leave.',
      color: '#8cf',
      pid,
    });
    // Endless: a descent's finale is done, so the party may keep going (the HUD asks).
    if (run.mode === 'descent' && !run.endless) {
      ctx.emit({
        type: 'endlessPrompt',
        pid,
        kind: 'delve',
        depth: delveDepthAt(run.floors, run.floors.length - 1),
      });
    }
  }
}

/** Place the shrine floor's Wayside Shrine at the room's heart (descent.ts
 * owns what kneeling at it offers). */
/** The Pact Forge (pact_forge.ts): to one side of the entry, clear floor in every module. */
function spawnPactForge(ctx: SimContext, run: DelveRun, zBase: number): void {
  const { x, z } = forgeSpot(run, zBase);
  createDelveObject(ctx, run, 'pact_forge', ctx.groundPos(x, z));
}

function forgeSpot(run: DelveRun, zBase: number): { x: number; z: number } {
  const layout = DELVE_MODULE_LAYOUTS[run.modules[run.moduleIndex] as DelveModuleId];
  const entry = layout ? delveLayoutEntry(layout) : { x: 0, z: 8 };
  return { x: run.origin.x + entry.x - 5, z: run.origin.z + zBase + entry.z + 8 };
}

/** The merchant on every rest floor (rest_merchant.ts): beside
 *  the Pact Forge on the aisle side, facing it; on the opening floor, where it would stand,
 *  facing whoever walks in. */
function spawnRestVendor(ctx: SimContext, run: DelveRun, zBase: number): void {
  const def = NPCS[DESCENT_TUNING.restVendorId];
  if (!def) return;
  const { x, z } = forgeSpot(run, zBase);
  const forge = forgeStands(run);
  const beside = forge ? DESCENT_TUNING.restVendorYards : 0;
  const npc = createNpc(ctx.nextId++, def, ctx.groundPos(x + beside, z));
  npc.name = REST_MERCHANT_NAME;
  npc.vendorItems = [...REST_MERCHANT_STOCK];
  npc.facing = forge ? -Math.PI / 2 : Math.PI;
  npc.prevFacing = npc.facing;
  ctx.addEntity(npc);
  run.objectIds.push(npc.id);
}

function spawnDescentShrine(ctx: SimContext, run: DelveRun, zBase: number, name?: string): void {
  const moduleId = run.modules[run.moduleIndex] as DelveModuleId;
  const layout = DELVE_MODULE_LAYOUTS[moduleId];
  // A few strides in from the entry on the centre aisle: always open floor in
  // every module (the entry spawn point sits on the same aisle).
  const entry = layout ? delveLayoutEntry(layout) : { x: 0, z: 8 };
  const pos = ctx.groundPos(run.origin.x + entry.x, run.origin.z + zBase + entry.z + 10);
  const shrine = createDelveObject(ctx, run, 'descent_shrine', pos);
  if (name) shrine.name = name;
  shrine.facing = Math.PI;
  shrine.prevFacing = Math.PI;
}

export function pickDelveSpawnSet(mod: DelveModuleDef, seed: number, moduleIndex: number) {
  if (!mod.spawnSets.length) return null;
  if (mod.spawnSets.length === 1) return mod.spawnSets[0];
  const rng = new Rng(seed ^ (moduleIndex * 7919));
  const total = mod.spawnSets.reduce((sum, set) => sum + set.weight, 0);
  let roll = rng.int(1, total);
  for (const set of mod.spawnSets) {
    roll -= set.weight;
    if (roll <= 0) return set;
  }
  return mod.spawnSets[0];
}

export function spawnDelveInteractables(
  ctx: SimContext,
  run: DelveRun,
  mod: DelveModuleDef,
  zBase: number,
): void {
  const spawned: { kind: string; id: number }[] = [];
  for (const slot of mod.interactableSlots) {
    for (const variant of slot.variants) {
      if (variant === 'darkness_zone') continue;
      const pos = ctx.groundPos(run.origin.x + slot.x, run.origin.z + zBase + slot.z);
      const obj = createDelveObject(ctx, run, variant, pos);
      spawned.push({ kind: variant, id: obj.id });
    }
  }
  // Link every pressure plate in this module to every locked door.
  // A door only opens once ALL plates that reference it are triggered.
  const plates = spawned.filter((s) => isDelvePuzzleKind(s.kind));
  const doors = spawned.filter((s) => s.kind === 'locked_door');
  for (const door of doors) {
    run.objectState[door.id].open = false;
  }
  for (const plate of plates) {
    run.objectState[plate.id].linkIds = doors.map((d) => d.id);
  }
}

export function createDelveObject(ctx: SimContext, run: DelveRun, kind: string, pos: Vec3): Entity {
  const names: Record<string, string> = {
    pressure_plate: 'Pressure Plate',
    sluice_valve: 'Sluice Valve',
    grave_tablet: 'Grave Tablet',
    corpse_candle: 'Corpse-Candle',
    bell_rope: 'Bell Rope',
    locked_door: 'Locked Door',
    cracked_grave: 'Cracked Grave',
    destructible_wall: 'Cracked Wall',
    module_exit: 'Sealed Passage',
    reward_chest: 'Reliquary Chest',
    locked_chest: 'Warded Reliquary Chest',
    drowned_reliquary: 'Drowned Reliquary',
    rite_shrine_bell: 'Bell Shrine',
    rite_shrine_candle: 'Candle Shrine',
    rite_shrine_reed: 'Reed Shrine',
    rite_shrine_skull: 'Skull Shrine',
    surface_exit: 'Ascend to the Surface',
    descent_shrine: 'Wayside Shrine',
    perilous_door: 'Perilous Passage',
    pact_forge: 'Pact Forge',
  };
  const maxHp = kind === 'destructible_wall' ? 80 : 1;
  const obj = createGroundObject(ctx.nextId++, '', names[kind] ?? kind, pos);
  obj.templateId = `delve_${kind}`;
  obj.maxHp = maxHp;
  obj.hp = maxHp;
  obj.lootable = kind === 'cracked_grave' || kind === 'destructible_wall' || kind === 'module_exit';
  const startOpen =
    kind !== 'locked_door' && kind !== 'locked_chest' && kind !== 'drowned_reliquary';
  run.objectState[obj.id] = {
    kind,
    triggered: false,
    hp: maxHp,
    maxHp,
    linkIds: [],
    open: startOpen,
  };
  run.objectIds.push(obj.id);
  ctx.addEntity(obj);
  return obj;
}

export function tickDelveRun(ctx: SimContext, run: DelveRun): void {
  tickDelvePressurePlates(ctx, run);
  tickDrownedLitanyRooms(ctx, run);
  tickDelveModuleExit(ctx, run);
  tickDelveRaiseDeadChannel(ctx, run);
  tickDelveBadAir(ctx, run);
  tickDelveBlackwater(ctx, run);
  tickDelveRestlessGraves(ctx, run);
  tickDrownedLitanyBoss(ctx, run);
  tickDrownedLitanyRite(ctx, run);
  if (run.mode === 'descent') {
    tickRunaway(ctx, run, () => delveRoomSpots(run));
    tickNemesis(ctx, run);
  }
}

/** The current room's spawn points, in world coordinates. */
function delveRoomSpots(run: DelveRun): { x: number; z: number }[] {
  const mod = DELVE_MODULES[run.modules[run.moduleIndex]];
  const set = mod ? pickDelveSpawnSet(mod, run.seed, run.floorIndex) : null;
  const zBase = delveModuleZOffset(run);
  return (set?.spawns ?? []).map((s) => ({
    x: run.origin.x + s.x,
    z: run.origin.z + zBase + s.z,
  }));
}

export function emitDelveModuleEnter(ctx: SimContext, run: DelveRun, mod: DelveModuleDef): void {
  if (!run.partyKey) return;
  const modName = DELVE_MODULE_NAMES[mod.id] ?? mod.id;
  const here = currentDelveFloor(run);
  const hereKind = here?.kind;
  // A boss floor reads like the finale. A rest floor has a shrine to kneel at only when
  // it holds a Cursed Altar; otherwise resting says it all.
  const isFinale = isDelveFinaleFloor(run) || hereKind === 'boss';
  const isShrine = hereKind === 'shrine' || cursedAltarStands(ctx, run);
  const quiet = hereKind === 'rest' && !isShrine;
  for (const pid of ctx.partyMembersForKey(run.partyKey)) {
    // Keep the objective as a literal at each emit site (not a variable) so the
    // S3 guard sees the full "<module>: Clear the room." / ": Defeat the boss."
    // strings the sim_i18n rules are anchored on.
    if (!quiet) {
      ctx.emit({
        type: 'log',
        text: isFinale
          ? `${modName}: Defeat the boss.`
          : isShrine
            ? `${modName}: Kneel at the shrine.`
            : `${modName}: Clear the room.`,
        color: '#cc9',
        pid,
      });
    }
    if (run.floorIndex === 0 && !isDelveFinaleFloor(run)) {
      ctx.emit({
        type: 'log',
        text: 'A tombstone passage opens to the north when the room is cleared.',
        color: '#aaa',
        pid,
      });
    }
  }
}

export function spawnDelveModuleExit(
  ctx: SimContext,
  run: DelveRun,
  mod: DelveModuleDef,
  zBase: number,
): void {
  const layout = DELVE_MODULE_LAYOUTS[mod.layout as DelveModuleId];
  if (!layout) return;
  // In the middle of the end wall, or stepped aside for a perilous passage.
  const twin = perilAhead(run) !== null;
  const pos = ctx.groundPos(
    run.origin.x - (twin ? TWIN_DOOR_OFFSET.x : 0),
    run.origin.z + zBase + layout.zMax - (twin ? TWIN_DOOR_OFFSET.z : 6),
  );
  const obj = createDelveObject(ctx, run, 'module_exit', pos);
  run.objectState[obj.id].open = false;
  obj.name = 'Sealed Passage';
}

/** The perilous passage (perilous_path.ts): across the hallway from the way down, on the
 *  rest floor after a boss. Touching it asks first; only a yes moves the party. */
function spawnPerilousPassage(
  ctx: SimContext,
  run: DelveRun,
  mod: DelveModuleDef,
  zBase: number,
): void {
  const layout = DELVE_MODULE_LAYOUTS[mod.layout as DelveModuleId];
  if (!layout) return;
  const { x, z } = TWIN_DOOR_OFFSET;
  const pos = ctx.groundPos(run.origin.x + x, run.origin.z + zBase + layout.zMax - z);
  createDelveObject(ctx, run, 'perilous_door', pos);
}

export function findDelveExitPortal(ctx: SimContext, run: DelveRun): Entity | null {
  for (const id of run.objectIds) {
    if (run.objectState[id]?.kind === 'module_exit') return ctx.entities.get(id) ?? null;
  }
  return null;
}

/** True while any mob tracked on this run's active module (spawn-set trash, waves,
 * or a boss's own summoned adds, e.g. Raise Dead bonewalkers / Sister Nhalia's
 * cantors) is still alive. Shared by every delve gate that must not open while a
 * fight is still live: the mid-run module exit portal and the finale-room reward
 * flows below. */
export function delveHasLiveMobs(ctx: SimContext, run: DelveRun): boolean {
  return run.mobIds.some((id) => {
    const e = ctx.entities.get(id);
    return e && !e.dead;
  });
}

export function tryOpenDelveExitPortal(ctx: SimContext, run: DelveRun): void {
  if (run.exitPortalOpen || isDelveFinaleFloor(run)) return;
  if (delveHasLiveMobs(ctx, run)) return;
  // Queued Restless Graves spawns count as live: killing the LAST trash in a
  // room must not open (and latch) the portal inside the 3s grave delay, or the
  // risen Bonewalkers appear behind an open portal and seal the NEXT room's
  // gate instead. The tick driver re-checks, so the portal opens normally once
  // the risen are down.
  if (run.restlessPending.length > 0) return;
  // Room puzzle gate: every pressure plate in the module must be triggered before
  // the exit opens (Drowned Litany "activate N valves/tablets/candles/ropes"; the
  // Reliquary's plated rooms already require all plates to raise the portcullis, so
  // requiring all here is a no-op for that delve).
  const puzzles = run.objectIds.filter((id) => isDelvePuzzleKind(run.objectState[id]?.kind));
  if (puzzles.length > 0 && !puzzles.every((id) => run.objectState[id].triggered)) return;
  openDelveExitPortal(ctx, run);
}

export function openDelveExitPortal(ctx: SimContext, run: DelveRun): void {
  if (run.exitPortalOpen) return;
  run.exitPortalOpen = true;
  // The floor fell: bank its rewards, queue Votive offers, wake affixes.
  onDelveFloorCleared(ctx, run);
  // Endless floors open no stairs up: Abandon Descent is the way out, and the
  // Endless board already holds every floor cleared.
  const portal = findDelveExitPortal(ctx, run);
  if (portal) {
    run.objectState[portal.id].open = true;
    portal.name = 'Exit to next chamber';
  }
  if (!run.partyKey) return;
  for (const pid of ctx.partyMembersForKey(run.partyKey)) {
    ctx.emit({
      type: 'log',
      text: 'A sealed tombstone passage grinds open to the north. Walk into it to continue.',
      color: '#8cf',
      pid,
    });
  }
}

export function advanceDelveModule(ctx: SimContext, run: DelveRun): void {
  if (!run.exitPortalOpen || isDelveFinaleFloor(run)) return;
  const members = run.partyKey ? ctx.partyMembersForKey(run.partyKey) : [];
  // Descend one floor: the next floor's module already stands in the other bay
  // (delveBayWindow); the bay just left is re-staged with the floor after it.
  // Endless keeps one floor planned past the one being entered, so the exit opens.
  while (run.endless && run.floors.length < run.floorIndex + 3) {
    // The next slot of the descent cycle: rest, fight, elite, fight, boss.
    run.floors.push(planNextEndlessFloor(run));
  }
  run.floorIndex += 1;
  carryPeril(run);
  const entering = run.floors[run.floorIndex];
  if (run.endless && entering?.endless) {
    run.endless.floor = entering.endless;
    setAbyssalPressure(run.boons, entering.endless);
  }
  run.moduleIndex = run.floorIndex % 2;
  run.modules = delveBayWindow(run.floors, run.floorIndex);
  // Enemies catch up with the party on rest floors only.
  if (entering?.kind === 'rest') {
    followPartyLevel(
      run,
      members.flatMap((pid) => ctx.entities.get(pid)?.level ?? []),
    );
  }
  spawnDelveModule(ctx, run);
  onDelveFloorEntered(ctx, run);
  const entry = delveModuleEntry(ctx, run);
  const modId = run.modules[run.moduleIndex];
  const modName = modId ? (DELVE_MODULE_NAMES[modId] ?? modId) : 'the next chamber';
  members.forEach((pid, i) => {
    const p = ctx.entities.get(pid);
    if (!p || p.dead) return;
    cancelProfessionSessionOnDisplacement(ctx, p);
    const pos = delveMemberSpawnPos(ctx, entry, i);
    p.pos = pos;
    p.prevPos = { ...pos };
    ctx.rebucket(p);
    p.facing = 0;
    p.prevFacing = 0;
    bringPetToOwner(ctx, pid);
    ctx.emit({
      type: 'log',
      text: `You pass through the tombstone into ${modName}.`,
      color: '#b9f',
      pid,
    });
  });
}

export function tickDelveModuleExit(ctx: SimContext, run: DelveRun): void {
  if (!run.exitPortalOpen) {
    tryOpenDelveExitPortal(ctx, run);
    return;
  }
  // Someone took the perilous passage: the party goes down it now.
  if (run.partyKey && run.peril && perilAhead(run)) {
    advanceDelveModule(ctx, run);
    return;
  }
  const portal = findDelveExitPortal(ctx, run);
  if (!portal || !run.partyKey) return;
  for (const pid of ctx.partyMembersForKey(run.partyKey)) {
    const p = ctx.entities.get(pid);
    if (!p || p.dead) continue;
    if (dist2d(p.pos, portal.pos) <= DELVE_EXIT_PORTAL_RADIUS) {
      advanceDelveModule(ctx, run);
      return;
    }
  }
}

export function tickDelvePressurePlates(ctx: SimContext, run: DelveRun): void {
  for (const id of run.objectIds) {
    const state = run.objectState[id];
    if (state?.kind !== 'pressure_plate' || state.triggered) continue;
    const plate = ctx.entities.get(id);
    if (!plate || !run.partyKey) continue;
    for (const pid of ctx.partyMembersForKey(run.partyKey)) {
      const p = ctx.entities.get(pid);
      if (!p || p.dead) continue;
      const d = dist2d(p.pos, plate.pos);
      // Companion warns when a party member first nears an un-triggered plate.
      if (d <= DELVE_PLATE_RADIUS + 4) ctx.maybeCompanionBark(run, pid, 'trap_spotted');
      if (d > DELVE_PLATE_RADIUS) continue;
      state.triggered = true;
      // Switch the visual to the triggered (green) variant, renderer rebuilds the view.
      plate.templateId = 'delve_pressure_plate_triggered';
      // Open each linked door only when ALL plates referencing it are triggered.
      for (const linkId of state.linkIds) {
        const linked = run.objectState[linkId];
        if (linked?.kind !== 'locked_door' || linked.open) continue;
        const allTriggered = run.objectIds.every((oid) => {
          const s = run.objectState[oid];
          if (!isDelvePuzzleKind(s?.kind)) return true;
          if (!s.linkIds.includes(linkId)) return true;
          return s.triggered;
        });
        if (!allTriggered) continue;
        linked.open = true;
        const doorEnt = ctx.entities.get(linkId);
        if (doorEnt) ctx.dropEntity(linkId);
        for (const party of ctx.partyMembersForKey(run.partyKey)) {
          ctx.emit({
            type: 'log',
            text: 'A mechanism clicks open nearby. A passage opens to the north. Find the exit portal ahead.',
            color: '#cc9',
            pid: party,
          });
        }
      }
      break;
    }
  }
}

export function tickDelveRaiseDeadChannel(ctx: SimContext, run: DelveRun): void {
  const channel = run.raiseDeadChannel;
  if (!channel) return;
  const boss = ctx.entities.get(channel.bossId);
  // The boss can enter 'evade' (leash break, or any other reset path) well before
  // it finishes walking home to resetEvadingMob's arrival check. Drop the channel
  // the moment that happens instead of letting it keep counting down in the
  // background: a wipe/leash mid-channel must not still ambush the next pull with
  // stale adds once the boss looks freshly reset.
  if (!boss || boss.dead || boss.aiState === 'evade') {
    run.raiseDeadChannel = null;
    return;
  }
  channel.remaining -= DT;
  if (channel.remaining > 0) return;
  run.raiseDeadChannel = null;
  if (boss && !boss.dead) {
    ctx.spawnBossAdds(boss, channel.mobId, channel.count);
    // Raise Dead resolved uninterrupted (PRD §7.4 telegraph): mirror of the
    // interrupt-success line emitted from delveInteract on the cracked grave.
    ctx.emit({
      type: 'log',
      text: "The dead answer Deacon Vandric's call!",
      color: '#f96',
      entityId: boss.id,
    });
  }
}

export function tickDelveBadAir(ctx: SimContext, run: DelveRun): void {
  const quietKind = currentDelveFloor(run)?.kind;
  if (quietKind === 'shrine' || quietKind === 'rest') return;
  if (!run.affixes.includes('bad_air')) return;
  run.badAirTimer += DT;
  if (run.badAirTimer < DELVE_BAD_AIR_INTERVAL) return;
  run.badAirTimer = 0;
  if (!run.partyKey) return;
  for (const pid of ctx.partyMembersForKey(run.partyKey)) {
    const p = ctx.entities.get(pid);
    if (!p || p.dead) continue;
    ctx.applyAura(p, {
      id: 'bad_air',
      name: 'Bad Air',
      kind: 'dot',
      school: 'nature',
      remaining: 4,
      duration: 4,
      value: 3,
      tickInterval: 2,
      tickTimer: 2,
      sourceId: p.id,
    });
  }
}

// Static Blackwater hazard (PRD section 6): every DELVE_BLACKWATER_INTERVAL while a
// player stands inside one of the active module's hazard zones, deal a fraction of
// their max HP. The zones are authored instance-local on the module def and offset
// to world space by the active module origin. Not a collider: it only damages
// standing players (mobs/companions and pathing ignore it).
// Airborne players (jumping) take no damage. For zones with tier: shallow applies
// 0.35x base damage; deep applies 2.0x. Only the worst tier zone a player is in
// counts (no stacking shallow+deep).
// Islands/the dais are documented as visual dry ground (not colliders), so a
// standing player on one must be exempt from the tick below or "safe stepping
// stone" and "fully dry route" are just cosmetic claims.
function standingOnLitanyDryGround(moduleId: string, localX: number, localZ: number): boolean {
  if (!isLitanyModuleId(moduleId)) return false;
  const geo = litanyModuleGeometry(moduleId);
  if (!geo) return false;
  if (Math.hypot(localX - geo.dais.x, localZ - geo.dais.z) <= geo.dais.r) return true;
  for (const isl of geo.islands) {
    if (Math.abs(localX - isl.x) <= isl.hw && Math.abs(localZ - isl.z) <= isl.hd) return true;
  }
  return false;
}

/** The active static Blackwater tier at a world point, or null on dry ground. */
export function delveBlackwaterTierAt(
  run: DelveRun,
  pos: Pick<Vec3, 'x' | 'z'>,
): 'shallow' | 'deep' | null {
  const moduleId = run.modules[run.moduleIndex];
  const zones = DELVE_MODULES[moduleId]?.hazards;
  if (!moduleId || !zones || zones.length === 0) return null;
  const ox = run.origin.x;
  const oz = run.origin.z + delveModuleZOffset(run);
  const localX = pos.x - ox;
  const localZ = pos.z - oz;
  if (standingOnLitanyDryGround(moduleId, localX, localZ)) return null;

  let worstTier: 'shallow' | 'deep' | null = null;
  for (const zone of zones) {
    const dx = localX - zone.x;
    const dz = localZ - zone.z;
    const rx = zone.rx ?? zone.r;
    const rz = zone.rz ?? zone.r;
    if ((dx * dx) / (rx * rx) + (dz * dz) / (rz * rz) > 1) continue;
    const tier = zone.tier ?? 'deep';
    if (tier === 'deep') return 'deep';
    worstTier = 'shallow';
  }
  return worstTier;
}

export function tickDelveBlackwater(ctx: SimContext, run: DelveRun): void {
  const here = currentDelveFloor(run);
  if (here?.kind === 'shrine' || here?.kind === 'rest') return;
  const mod = DELVE_MODULES[run.modules[run.moduleIndex]];
  const zones = mod?.hazards;
  if (!zones || zones.length === 0) return;
  run.blackwaterTimer += DT;
  const highWater = run.affixes.includes('high_water');
  const interval = DELVE_BLACKWATER_INTERVAL;
  if (run.blackwaterTimer < interval) return;
  run.blackwaterTimer = 0;
  if (!run.partyKey) return;
  const delveTier = DELVES[run.delveId]?.tiers.find((t) => t.id === run.tierId);
  let basePct =
    (delveTier?.enemyLevelBonus ?? 0) > 0
      ? DELVE_BLACKWATER_PCT_HEROIC
      : DELVE_BLACKWATER_PCT_NORMAL;
  if (highWater) basePct *= 1.35;
  for (const pid of ctx.partyMembersForKey(run.partyKey)) {
    const p = ctx.entities.get(pid);
    if (!p || p.dead) continue;
    // Airborne players dodge water damage.
    if (p.jumping) continue;
    const worstTier = delveBlackwaterTierAt(run, p.pos);
    if (worstTier === null) continue;
    const tierMult = worstTier === 'deep' ? 2.0 : 0.35;
    const dmg = Math.max(1, Math.round(p.maxHp * basePct * tierMult));
    // Environmental damage: no source, labelled like 'Falling' (sim.ts fall path).
    ctx.dealDamage(null, p, dmg, false, 'nature', 'Blackwater', 'hit', true);
  }
}

export function tickDelveRestlessGraves(ctx: SimContext, run: DelveRun): void {
  if (!run.restlessPending.length) return;
  const ready: typeof run.restlessPending = [];
  const pending: typeof run.restlessPending = [];
  for (const spawn of run.restlessPending) {
    if (spawn.at <= ctx.time) ready.push(spawn);
    else pending.push(spawn);
  }
  run.restlessPending = pending;
  for (const spawn of ready) {
    const template = MOBS[spawn.mobId];
    if (!template) continue;
    const mob = createMob(
      ctx.nextId++,
      template,
      isDescentRun(run)
        ? descentEnemyLevel(run)
        : Math.min(MAX_LEVEL, template.minLevel + (run.levelLift ?? 0)),
      ctx.groundPos(spawn.x, spawn.z),
    );
    mob.facing = Math.PI;
    mob.affixSpawned = true;
    stageDescentMob(mob, run, run.floors[run.floorIndex] ?? null);
    ctx.addEntity(mob);
    run.mobIds.push(mob.id);
  }
}

/** The affixes a run STARTS with: the first tier.affixCount entries of its
 * affix plan (floor_plan.ts buildDelveAffixPlan); the rest wake with depth. */
export function rollDelveAffixes(
  delve: DelveDef,
  tierId: string,
  seed: number,
  descent = false,
): string[] {
  const tier = delve.tiers.find((t) => t.id === tierId) ?? delve.tiers[0];
  if (tier.affixCount <= 0) return [];
  return buildDelveAffixPlan(delve, tierId, seed, descent).slice(0, tier.affixCount);
}

export function delveDetectMult(ctx: SimContext, player: Entity): number {
  const run = delveRunForPlayer(ctx, player.id);
  if (!run?.affixes.includes('candleblind')) return 1;
  return 0.65;
}

export function findDelveObject(ctx: SimContext, run: DelveRun, kind: string): Entity | null {
  for (const id of run.objectIds) {
    if (run.objectState[id]?.kind === kind) return ctx.entities.get(id) ?? null;
  }
  return null;
}

export function startDelveRaiseDeadChannel(
  ctx: SimContext,
  run: DelveRun,
  boss: Entity,
  mobId: string,
  count: number,
): boolean {
  const grave = findDelveObject(ctx, run, 'cracked_grave');
  if (!grave) return false;
  run.raiseDeadChannel = {
    graveId: grave.id,
    bossId: boss.id,
    mobId,
    count,
    remaining: DELVE_RAISE_DEAD_CHANNEL,
  };
  ctx.emit({
    type: 'log',
    text: `${boss.name} begins Raise Dead.`,
    color: '#f96',
    entityId: boss.id,
    telegraph: true,
  });
  return true;
}

// Evade/wipe reset: an in-flight Raise Dead channel is DelveRun-level state
// (not an Entity field), so the generic resetEvadingMob (mob/locomotion.ts)
// cannot reach it directly. If the boss going home mid-channel is the one who
// started it, drop it: mirrors the manual grave-interrupt cancel in
// delveInteract below, so a stale channel never outlives the reset and spawns
// unowned adds a few seconds after the pull was supposed to have ended.
export function clearDelveRaiseDeadChannel(ctx: SimContext, boss: Entity): void {
  const run = delveRunForMob(ctx, boss.id);
  if (run?.raiseDeadChannel?.bossId === boss.id) run.raiseDeadChannel = null;
}

// ----- interact + reward delivery --------------------------------------------

export function delveInteract(ctx: SimContext, objectId: number, pid?: number): boolean {
  const r = ctx.resolve(pid);
  if (!r) return false;
  let run = delveRunForPlayer(ctx, r.meta.entityId);
  if (!run) {
    run = ctx.delveRuns.find((d) => d.partyKey !== null && d.objectIds.includes(objectId)) ?? null;
  }
  if (!run) {
    ctx.error(r.meta.entityId, 'You are not in a delve.');
    return false;
  }
  const state = run.objectState[objectId];
  const obj = ctx.entities.get(objectId);
  if (!state || !obj || !run.objectIds.includes(objectId)) {
    ctx.error(r.meta.entityId, 'You cannot interact with that.');
    return false;
  }
  if (dist2d(r.e.pos, obj.pos) > DELVE_INTERACT_RANGE) {
    ctx.error(r.meta.entityId, 'You are too far away.');
    return false;
  }
  if (state.kind === 'cracked_grave') {
    if (run.raiseDeadChannel) {
      run.raiseDeadChannel = null;
      ctx.emit({
        type: 'log',
        text: 'The grave rite falters.',
        color: '#8f8',
        pid: r.meta.entityId,
      });
      return true;
    } else {
      ctx.error(r.meta.entityId, 'The grave is silent for now.');
    }
    return false;
  }
  if (state.kind === 'locked_door') {
    if (state.open)
      ctx.emit({
        type: 'log',
        text: 'The door is already open.',
        color: '#aaa',
        pid: r.meta.entityId,
      });
    else ctx.error(r.meta.entityId, 'The door is locked.');
    return false;
  }
  if (state.kind === 'destructible_wall') {
    ctx.error(r.meta.entityId, 'Strike the wall to break through.');
    return false;
  }
  if (state.kind === 'descent_shrine') {
    return openDelveShrine(ctx, run, r.meta.entityId);
  }
  if (state.kind === 'pact_forge') {
    return openPactForge(ctx, run, r.meta.entityId);
  }
  if (state.kind === 'perilous_door') {
    return openPerilousPassage(ctx, run, r.meta.entityId);
  }
  if (state.kind === 'bell_rope') {
    // Deliberate pull, the one litany puzzle that is an F-interact rather than
    // a walk-on trigger. An already-pulled rope falls through to the generic
    // "Nothing happens." so it reads inert.
    if (!state.triggered) {
      pullLitanyBellRope(ctx, run, obj, state);
      return true;
    }
    ctx.error(r.meta.entityId, 'Nothing happens.');
    return false;
  }
  if (state.kind === 'module_exit') {
    if (!state.open) {
      const spiderSacsBlocking =
        run.modules[run.moduleIndex] === 'litany_baptistry' && run.litanyBaptistry?.eggsEnabled;
      // Every plate/valve/tablet/candle/rope in the room gates the exit (see
      // tryOpenDelveExitPortal); hint at the specific blocker instead of the
      // generic sealed line so a cleared-room player knows what to look for.
      const untriggeredKinds = run.objectIds
        .filter((id) => isDelvePuzzleKind(run.objectState[id]?.kind))
        .filter((id) => !run.objectState[id]?.triggered)
        .map((id) => run.objectState[id].kind);
      let text = 'The passage is sealed.';
      if (spiderSacsBlocking) text = 'You should try to destroy the spider sacs.';
      else if (untriggeredKinds.includes('bell_rope'))
        text = 'You should try pulling the bell ropes.';
      else if (untriggeredKinds.length > 0)
        text = 'You need to open the seal by applying pressure somewhere in the room.';
      ctx.error(r.meta.entityId, text);
      return false;
    }
    if (dist2d(r.e.pos, obj.pos) > DELVE_EXIT_PORTAL_RADIUS + 2) {
      ctx.error(r.meta.entityId, 'Move closer to the passage.');
      return false;
    }
    advanceDelveModule(ctx, run);
    return true;
  }
  if (state.kind === 'drowned_reliquary' && !state.looted && delveHasLiveMobs(ctx, run)) {
    ctx.error(r.meta.entityId, 'Clear the remaining enemies first.');
    return false;
  }
  const riteOutcome = interactDrownedLitanyRite(ctx, run, objectId, r.meta.entityId);
  if (riteOutcome.handled) return riteOutcome.succeeded;
  if (state.kind === 'locked_chest') {
    if (dist2d(r.e.pos, obj.pos) > DELVE_PLATE_RADIUS + 2) {
      ctx.error(r.meta.entityId, 'Move closer to the chest.');
      return false;
    }
    // Boss-summoned adds (Raise Dead bonewalkers) can still be up when the boss
    // itself dies; the chest must wait for them the same way the mid-run module
    // exit waits for trash, or the surface exit opens while a fight is still live.
    if (!state.looted && delveHasLiveMobs(ctx, run)) {
      ctx.error(r.meta.entityId, 'Clear the remaining enemies first.');
      return false;
    }
    if (state.looted) {
      ctx.emit({
        type: 'log',
        text: 'The chest is empty.',
        color: '#aaa',
        pid: r.meta.entityId,
      });
      return false;
    }
    // attemptAvailable only ever goes false alongside `looted` (see
    // lockpick_controller.ts lockpickSucceed), so the `state.looted` check
    // above already covers a spent chest; no separate jammed guard is
    // reachable here.
    if (run.lockpick && run.lockpick.state === 'IN_PROGRESS') {
      // Someone is already picking it (single interactor, v1).
      if (run.lockpick.ownerId !== r.meta.entityId) {
        ctx.error(r.meta.entityId, 'Someone is already working the lock.');
      }
      return false;
    }
    // Open the ante selector on the client; no session yet. A Bountiful Coffer
    // (purple) tells the client to force the Hard/Premium ante (§7.6).
    const isCoffer = run.bountiful && objectId === run.rewardChestId;
    // No per-move budget on the offer: the clock is an ante dial, so the client
    // shows each ante's own time from ANTE_TO_STEP_TIMEOUT_MS in the selector.
    ctx.emit({ type: 'lockpickOffer', objectId, bountiful: isCoffer, pid: r.meta.entityId });
    return true;
  }
  if (state.kind === 'reward_chest') {
    if (dist2d(r.e.pos, obj.pos) > DELVE_PLATE_RADIUS + 2) {
      ctx.error(r.meta.entityId, 'Move closer to the chest.');
      return false;
    }
    if (state.open && state.triggered) {
      ctx.emit({
        type: 'log',
        text: 'The chest is empty.',
        color: '#aaa',
        pid: r.meta.entityId,
      });
      return false;
    }
    if (delveHasLiveMobs(ctx, run)) {
      ctx.error(r.meta.entityId, 'Clear the remaining enemies first.');
      return false;
    }
    grantDelveRewards(ctx, run);
    state.triggered = true;
    state.open = true;
    obj.name = 'Opened Chest';
    openDelveSurfaceExit(ctx, run);
    return true;
  }
  if (state.kind === 'surface_exit') {
    if (!state.open) {
      ctx.error(r.meta.entityId, 'The way out is not yet open.');
      return false;
    }
    if (dist2d(r.e.pos, obj.pos) > DELVE_EXIT_PORTAL_RADIUS + 2) {
      ctx.error(r.meta.entityId, 'Move closer to the stairs.');
      return false;
    }
    const delve = DELVES[run.delveId];
    const members = run.partyKey ? ctx.partyMembersForKey(run.partyKey) : [];
    members.forEach((pid, i) => {
      restorePetFromDelveStash(ctx, pid);
      ejectToDelveDoor(ctx, pid, delve, i);
    });
    freeDelveRun(ctx, run);
    return true;
  }
  ctx.error(r.meta.entityId, 'Nothing happens.');
  return false;
}

/** Claim item loot from an opened delve chest (shown on the loot overlay). */
export function collectDelveChestLoot(ctx: SimContext, chestId: number, pid?: number): boolean {
  const r = ctx.resolve(pid);
  if (!r) return false;
  const run = delveRunForPlayer(ctx, r.meta.entityId);
  if (!run) return false;
  const state = run.objectState[chestId];
  const obj = ctx.entities.get(chestId);
  if (state?.kind !== 'locked_chest' && state?.kind !== 'drowned_reliquary') {
    ctx.error(r.meta.entityId, 'There is nothing left to take.');
    return false;
  }
  if (!obj || dist2d(r.e.pos, obj.pos) > DELVE_PLATE_RADIUS + 2) {
    ctx.error(r.meta.entityId, 'Move closer to the chest.');
    return false;
  }
  if (state.kind === 'drowned_reliquary') {
    // Every party member rolled their own loot; collect only your own slice.
    const own = state.partyLoot?.[r.meta.entityId];
    if (!own?.length) {
      ctx.error(r.meta.entityId, 'There is nothing left to take.');
      return false;
    }
    for (const slot of own) {
      grantFreshLoot(ctx, slot.itemId, slot.count, r.meta.entityId);
    }
    state.partyLoot![r.meta.entityId] = [];
    return true;
  }
  if (!state.pendingLoot?.length) {
    ctx.error(r.meta.entityId, 'There is nothing left to take.');
    return false;
  }
  if (state.lootOwnerId != null && state.lootOwnerId !== r.meta.entityId) {
    ctx.error(r.meta.entityId, 'There is nothing left to take.');
    return false;
  }
  for (const slot of state.pendingLoot) {
    grantFreshLoot(ctx, slot.itemId, slot.count, r.meta.entityId);
  }
  state.pendingLoot = [];
  return true;
}

/** Player picked a rite difficulty (Easy/Medium/Hard) at the risen reliquary. */
export function delveRiteChoose(ctx: SimContext, intensity: RiteIntensity, pid?: number): void {
  const r = ctx.resolve(pid);
  if (!r) return;
  const run = delveRunForPlayer(ctx, r.meta.entityId);
  if (!run) return;
  // Geo-gate the shared difficulty commit to a player actually at the reliquary
  // (the prompt only opens on interacting with it). Without this any party
  // member anywhere in the run could commit the difficulty remotely. The gate
  // matches DELVE_INTERACT_RANGE, the radius the prompt itself opens at, so a
  // player who legitimately received the popup can always answer it.
  const st = run.drownedLitanyRite;
  const reliquary = st ? ctx.entities.get(st.reliquaryId) : undefined;
  if (!reliquary || dist2d(r.e.pos, reliquary.pos) > DELVE_INTERACT_RANGE) {
    ctx.error(r.meta.entityId, 'Move closer to the reliquary.');
    return;
  }
  // Sister Nhalia's own summoned cantors/choir thralls can still be up when she
  // dies; the rite must wait for them, the same way the mid-run module exit waits
  // for trash, or the surface exit opens while a fight is still live.
  if (delveHasLiveMobs(ctx, run)) {
    ctx.error(r.meta.entityId, 'Clear the remaining enemies first.');
    return;
  }
  chooseDrownedLitanyRiteIntensity(ctx, run, intensity);
}

// ----- companion economy + shop + wire getters -------------------------------

// Reach for Brother Halven's Marks shop and the companion upgrade board: the
// same 12-yard radius around the delve door the WS dispatch handler already
// pre-gates on (server/game.ts 'delve_buy' / 'companion_upgrade'), enforced
// here too as defense-in-depth, matching every other location-gated spend in
// the sim (market.ts nearMerchant, bank.ts nearBanker, mail/post_office.ts
// nearMailbox, items.ts buyItem's dist2d check, instances/heroic_vendor.ts
// heroicVendorInRange, professions/training.ts isAtStation).
const DELVE_SHOP_RANGE = 12;

function nearDelveDoor(pos: Pick<Vec3, 'x' | 'z'>, delve: DelveDef): boolean {
  return Math.hypot(pos.x - delve.doorPos.x, pos.z - delve.doorPos.z) <= DELVE_SHOP_RANGE;
}

export function companionUpgrade(ctx: SimContext, companionId: string, pid?: number): void {
  const r = ctx.resolve(pid);
  if (!r) return;
  const def = DELVE_COMPANIONS[companionId];
  if (!def) {
    ctx.error(r.meta.entityId, 'Unknown companion.');
    return;
  }
  // The companion is ranked up at Brother Halven, not from anywhere in the
  // world: find the delve this companion belongs to and require the player
  // stand at its door.
  const delve = Object.values(DELVES).find((d) => d.autoCompanionId === companionId);
  if (!delve || !nearDelveDoor(r.e.pos, delve)) {
    ctx.error(r.meta.entityId, 'Too far away.');
    return;
  }
  const rank = r.meta.companionUpgrades[companionId] ?? 1;
  if (rank >= DELVE_COMPANION_MAX_RANK) {
    ctx.error(r.meta.entityId, 'This companion is already fully upgraded.');
    return;
  }
  const next = rank + 1;
  const cost = COMPANION_UPGRADE_COSTS[next];
  if (!cost) return;
  if (r.meta.delveMarks < cost.marks) {
    ctx.error(r.meta.entityId, `You need ${cost.marks} Delve Marks to upgrade ${def.name}.`);
    return;
  }
  if (r.meta.copper < cost.copper) {
    ctx.error(r.meta.entityId, 'You cannot afford this upgrade.');
    return;
  }
  r.meta.delveMarks -= cost.marks;
  r.meta.copper -= cost.copper;
  r.meta.companionUpgrades[companionId] = next;
  // Companion-rank predicates read this map; re-evaluate on the next pass.
  ctx.markDeedsDirty(r.meta.entityId);
  ctx.emit({
    type: 'log',
    text: `${def.name} reaches rank ${next}.`,
    color: '#8f8',
    pid: r.meta.entityId,
  });
}

// Has the player unlocked a Marks-vendor entry? `available` is always open;
// `clears:N` counts total clears of this delve at ANY difficulty; `heroicClear`
// requires at least one Heroic (difficulty ≥ 2) completion. Delegates to the pure
// content helper so the server-authoritative buy and the client lock badge
// (ClientWorld) agree, same answer offline, on the server, and headless.
export function delveShopGateMet(meta: PlayerMeta, delveId: string, gate: DelveShopGate): boolean {
  return delveShopGateUnlocked(meta.delveClears, delveId, gate);
}

// Brother Halven's stock for `delveId`, each entry resolved against this player's
// clears (unlock state). The client renders the lock badge from this; the buy is
// re-validated server-side in delveBuyShopItem regardless of what the UI shows.
export function delveShopOffersFor(
  ctx: SimContext,
  delveId: string,
  pid: number,
): DelveShopOffer[] {
  return resolveDelveShopOffers(delveId, ctx.players.get(pid)?.delveClears ?? {});
}

// Per-player clears map for the self-snapshot wire (so the online client can
// resolve shop lock state without the server shipping the whole offer list).
export function delveClearsFor(ctx: SimContext, pid: number): Record<string, number> {
  return { ...(ctx.players.get(pid)?.delveClears ?? {}) };
}

// Server-authoritative Marks-vendor purchase. Re-validates the door range, the
// gate, and the balance here regardless of what the client shows; the client
// only sends intent. The WS dispatch (see the `delve_buy` command) pre-gates
// the same 12-yard door range so a player must be standing at Brother Halven,
// mirroring `enter_delve`; the check below is defense-in-depth.
export function delveBuyShopItem(
  ctx: SimContext,
  delveId: string,
  itemId: string,
  pid?: number,
): void {
  const r = ctx.resolve(pid);
  if (!r) return;
  const { meta } = r;
  const entry = DELVE_SHOPS[delveId]?.find((s) => s.itemId === itemId);
  if (!entry) {
    ctx.error(meta.entityId, 'That item is not sold here.');
    return;
  }
  const def = ITEMS[itemId];
  if (!def) {
    ctx.error(meta.entityId, 'That item is not for sale.');
    return;
  }
  const delve = DELVES[delveId];
  if (!delve || !nearDelveDoor(r.e.pos, delve)) {
    ctx.error(meta.entityId, 'Too far away.');
    return;
  }
  if (!delveShopGateMet(meta, delveId, entry.gate)) {
    ctx.error(meta.entityId, 'You have not unlocked that item yet.');
    return;
  }
  if (meta.delveMarks < entry.marks) {
    ctx.error(meta.entityId, `You need ${entry.marks} Delve Marks to buy ${def.name}.`);
    return;
  }
  // Capacity BEFORE the spend, the buyItem shape: the grant hub deliberately
  // never capacity-caps (a mid-flight grant must not vanish), so without this
  // gate a full-bag purchase landed PAST capacity, making the one counter
  // every other buy path gates an overflow loophole.
  if (!ctx.canAddItem(itemId, 1, meta.entityId)) {
    bagsFullError(ctx, meta.entityId);
    return;
  }
  meta.delveMarks -= entry.marks;
  ctx.addItem(itemId, 1, meta.entityId, { source: 'vendor' });
  // Feedback rides the 'vendor' event (the shop panel re-renders), matching the
  // regular buyItem path, no raw English log string emitted from the sim.
  ctx.emit({ type: 'vendor', action: 'buy', itemId, pid: meta.entityId });
}

export function delveCompanionWire(ctx: SimContext, pid: number): DelveCompanionInfo | null {
  const run = delveRunForPlayer(ctx, pid);
  if (!run?.companion) return null;
  const e = ctx.entities.get(run.companion.entityId);
  if (!e) return null;
  return {
    companionId: run.companion.companionId,
    entityId: e.id,
    rank: ctx.players.get(pid)?.companionUpgrades[run.companion.companionId] ?? 1,
    hp: e.hp,
    maxHp: e.maxHp,
  };
}

export function delveRunWire(ctx: SimContext, pid: number): object | null {
  const run = delveRunForPlayer(ctx, pid);
  if (!run?.partyKey) return null;
  // Drowned Reliquary Rite phase for the HUD guidance (world_api DelveRiteInfo).
  const rite = run.drownedLitanyRite;
  let riteInfo: { phase: string; current: number; total: number } | null = null;
  if (rite) {
    if (rite.opened) riteInfo = { phase: 'open', current: 0, total: 0 };
    else if (rite.awaitingChoice) riteInfo = { phase: 'choose', current: 0, total: 0 };
    else if (rite.sequencePlaying)
      riteInfo = { phase: 'playback', current: 0, total: rite.sequence.length };
    else if (rite.puzzleActive)
      riteInfo = { phase: 'input', current: rite.currentIndex, total: rite.sequence.length };
  }
  return {
    rite: riteInfo,
    delveId: run.delveId,
    tierId: run.tierId,
    slot: run.slot,
    origin: { x: run.origin.x, z: run.origin.z },
    moduleIndex: run.moduleIndex,
    moduleCount: run.modules.length,
    modules: run.modules,
    objective: run.objective,
    affixes: run.affixes,
    completed: run.completed,
    exitPortalOpen: run.exitPortalOpen,
    bountiful: run.bountiful,
    ...descentWire(ctx, run, pid),
  };
}

export function delveMarksFor(ctx: SimContext, pid: number): number {
  return ctx.players.get(pid)?.delveMarks ?? 0;
}

export function companionUpgradesFor(ctx: SimContext, pid: number): Record<string, number> {
  return { ...(ctx.players.get(pid)?.companionUpgrades ?? {}) };
}

export function delveDailyWire(
  ctx: SimContext,
  pid: number,
): { date: string; firstClearXp: string[]; markClears: number } {
  const meta = ctx.players.get(pid);
  if (!meta) return { date: '', firstClearXp: [], markClears: 0 };
  refreshDelveDaily(ctx, meta);
  return {
    date: meta.delveDaily.date,
    firstClearXp: [...meta.delveDaily.firstClearXp],
    markClears: meta.delveDaily.markClears,
  };
}

/**
 * Yes to Endless (IWorldDungeons.descentEndlessAccept) on a finished descent: the
 * party stands on the finale with its spoils claimed and the stairs open. The
 * first endless floor is planned and the party walks straight into it; every
 * later floor is planned one ahead (advanceDelveModule). False with no such run.
 */
export function delveEndlessAccept(ctx: SimContext, pid: number): boolean {
  const run = delveRunForPlayer(ctx, pid);
  if (!run || run.mode !== 'descent' || run.endless || !run.completed) return false;
  if (run.surfaceExitId === null || !isDelveFinaleFloor(run)) return false;
  // Depth counts fights only (rest floors are not depth), so the board agrees.
  run.endless = { floor: 0, startDepth: delveDepthAt(run.floors, run.floors.length - 1) };
  run.floors.push(planNextEndlessFloor(run));
  run.exitPortalOpen = true;
  for (const member of run.partyKey ? ctx.partyMembersForKey(run.partyKey) : []) {
    ctx.emit({
      type: 'log',
      text: 'The descent does not end here. The floor gives way to deeper halls.',
      color: '#d9c7ff',
      pid: member,
    });
  }
  advanceDelveModule(ctx, run);
  return true;
}
