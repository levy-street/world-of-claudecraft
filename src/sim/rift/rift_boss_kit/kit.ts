// The ranked-rift boss kit driver: one pass per tick over the live rift
// instances (called from rift/runs.ts updateRiftInstances, right after the
// Buried Hoard kits, which only ever run in VAULTS; this one never does).
//
// Per kit boss: build state on engage, tick every live effect, count the
// mechanic clocks down, start the next one when the busy gate and the spacing
// allow, grow the S-rank soft enrage, and push the derived view to every
// player on the floor when it changed. Teardown on evade/death/floor reset.
// Rng: drawn only at a mechanic's start/landing (target picks, damage rolls),
// in fixed instance + effect order.

import {
  RIFT_KIT_AURA,
  RIFT_KIT_NAMES,
  RIFT_KIT_TUNING,
  type RiftKitBoss,
  riftKitBossFor,
} from '../../content/rift/rift_boss_kit_tuning';
import type { SimContext } from '../../sim_context';
import { DT, type Entity } from '../../types';
import { riftRankForBaseLevel } from '../ranks';
import type { RiftInstance } from '../types';
import { clearArcane, startVoidShards, tickArcaneEffects } from './arcane';
import { clearBrute, startCharge, startDuel, startPillars, tickBruteEffects } from './brute';
import { clearEmber, startEruption, startHeat, tickEmberEffects } from './ember';
import { startEmberRain } from './ember_rain';
import { clearFrost, startEcho, startFrostStrike, startHeart, tickFrostEffects } from './frost';
import { clearNecro, startDivide, startSkeleton, tickNecroEffects } from './necro';
import { startReflections } from './reflections';
import { riftKitCadence, riftKitSlots, softEnrageStacks } from './rules';
import { kitPlayers, removeAuraById } from './shared';
import { clearStorm, startChain, startSkyStrike, startTether, tickStormEffects } from './storm';
import { clearTide, startCorruption, startUndertow, tickTideEffects } from './tide';
import { startTentacles } from './tide_tentacles';
import type { RiftBossKitState, RiftBossKitView } from './types';
import { clearVenom, startAmbush, startThreads, tickVenomEffects } from './venom';
import { riftBossKitView } from './view';

/** One mechanic a kit can start: its clock key, first/interval seconds, the
 *  slot that opens it, and whether it takes the busy gate. */
interface KitMechanic {
  key: string;
  firstSec: number;
  everySec: number;
  slot: 'a' | 'b' | 'tempo';
  busy: boolean;
  /** When set, a refused start retries after this many seconds instead of
   *  waiting out a whole interval (a start blocked by a brief clash). */
  retrySec?: number;
  start: (
    ctx: SimContext,
    inst: RiftInstance,
    boss: Entity,
    state: RiftBossKitState,
    players: readonly Entity[],
  ) => boolean;
}

const T = RIFT_KIT_TUNING;

export const RIFT_KIT_MECHANICS: Record<RiftKitBoss, readonly KitMechanic[]> = {
  arcane: [
    {
      key: 'reflections',
      firstSec: T.reflections.firstSec,
      everySec: T.reflections.everySec,
      slot: 'a',
      busy: true,
      retrySec: 1,
      start: (ctx, inst, boss, state, players) => startReflections(ctx, inst, boss, state, players),
    },
    {
      // B and up (playtest round 4: it rode the A-only tempo slot, so the
      // default B fight never dropped a single shard).
      key: 'voidShards',
      firstSec: T.voidShards.firstSec,
      everySec: T.voidShards.everySec,
      slot: 'b',
      busy: false,
      start: (ctx, inst, boss, state, players) => (
        startVoidShards(ctx, inst, boss, state, players), true
      ),
    },
  ],
  storm: [
    {
      key: 'chain',
      firstSec: T.chain.firstSec,
      everySec: T.chain.everySec,
      slot: 'a',
      busy: true,
      start: (ctx, _i, boss, state, players) => (startChain(ctx, boss, state, players), true),
    },
    {
      key: 'tether',
      firstSec: T.tether.firstSec,
      everySec: T.tether.everySec,
      slot: 'b',
      busy: true,
      start: (ctx, _i, boss, state, players) => (startTether(ctx, boss, state, players), true),
    },
    {
      // Skyfall rides (b) with the tether and lands on top of anything.
      key: 'skyStrike',
      firstSec: T.skyStrike.firstSec,
      everySec: T.skyStrike.everySec,
      slot: 'b',
      busy: false,
      retrySec: 1,
      start: (ctx, inst, boss, state, players) => startSkyStrike(ctx, inst, boss, state, players),
    },
  ],
  tide: [
    {
      key: 'undertow',
      firstSec: T.undertow.firstSec,
      everySec: T.undertow.everySec,
      slot: 'a',
      busy: true,
      start: (ctx, _i, boss, state) => (startUndertow(ctx, boss, state), true),
    },
    {
      // Every player's bar lights once and fills for the whole fight.
      key: 'corruption',
      firstSec: T.corruption.firstSec,
      everySec: T.corruption.everySec,
      slot: 'b',
      busy: false,
      start: (ctx, _i, boss, state) => startCorruption(ctx, boss, state),
    },
    {
      key: 'tentacles',
      firstSec: T.tentacles.firstSec,
      everySec: T.tentacles.everySec,
      slot: 'b',
      busy: false,
      retrySec: 1,
      start: (ctx, inst, boss, state, players) => startTentacles(ctx, inst, boss, state, players),
    },
  ],
  brute: [
    {
      key: 'duel',
      firstSec: T.duel.firstSec,
      everySec: T.duel.everySec,
      slot: 'a',
      busy: true,
      start: (ctx, inst, boss, state, players) => startDuel(ctx, inst, boss, state, players),
    },
    {
      // The pillars rise at the pull, and again once every one is rubble.
      key: 'pillars',
      firstSec: 0,
      everySec: 2,
      slot: 'b',
      busy: false,
      start: (ctx, inst, boss, state) => startPillars(ctx, inst, boss, state),
    },
    {
      key: 'charge',
      firstSec: T.charge.firstSec,
      everySec: T.charge.everySec,
      slot: 'b',
      busy: true,
      retrySec: 1,
      start: (ctx, inst, boss, state, players) => startCharge(ctx, inst, boss, state, players),
    },
  ],
  frost: [
    {
      key: 'heart',
      firstSec: T.heart.firstSec,
      everySec: T.heart.everySec,
      slot: 'a',
      busy: true,
      start: (ctx, _i, boss, state, players) => (startHeart(ctx, boss, state, players), true),
    },
    {
      // His telegraphed strikes are what the echoes repeat: they open with (b).
      key: 'frostStrike',
      firstSec: T.frostStrike.firstSec,
      everySec: T.frostStrike.everySec,
      slot: 'b',
      busy: false,
      start: (ctx, _i, boss, state, players) => startFrostStrike(ctx, boss, state, players),
    },
    {
      key: 'echo',
      firstSec: T.echo.firstSec,
      everySec: T.echo.everySec,
      slot: 'b',
      busy: false,
      retrySec: 1,
      start: (ctx, inst, boss, state) => startEcho(ctx, inst, boss, state),
    },
  ],
  venom: [
    {
      key: 'ambush',
      firstSec: T.ambush.firstSec,
      everySec: T.ambush.everySec,
      slot: 'a',
      busy: true,
      retrySec: 1,
      start: (ctx, _i, boss, state, players) => startAmbush(ctx, boss, state, players),
    },
    {
      key: 'threads',
      firstSec: T.threads.firstSec,
      everySec: T.threads.everySec,
      slot: 'b',
      busy: false,
      start: (ctx, inst, boss, state, players) => startThreads(ctx, inst, boss, state, players),
    },
  ],
  necro: [
    {
      key: 'skeleton',
      firstSec: T.skeleton.firstSec,
      everySec: T.skeleton.everySec,
      slot: 'a',
      busy: true,
      start: (ctx, inst, boss, state, players) => {
        // Solo is the run's membership: a group's last survivor is not solo.
        const members = [...inst.memberIds].filter((id) => ctx.entities.has(id));
        return startSkeleton(ctx, boss, state, players, members.length === 1);
      },
    },
    {
      key: 'divide',
      firstSec: T.divide.firstSec,
      everySec: T.divide.everySec,
      slot: 'b',
      busy: true,
      start: (ctx, _i, boss, state, players) => startDivide(ctx, boss, state, players),
    },
  ],
  ember: [
    {
      // The furnace lights once at engage and burns for the whole fight; the
      // tempo slot speeds the heat itself (rules.ts heatRate).
      key: 'heat',
      firstSec: 0,
      everySec: 3600,
      slot: 'a',
      busy: false,
      start: (_c, _i, _b, state) => startHeat(state),
    },
    {
      key: 'eruption',
      firstSec: T.eruption.firstSec,
      everySec: T.eruption.everySec,
      slot: 'b',
      busy: true,
      retrySec: 1,
      start: (ctx, inst, boss, state) => startEruption(ctx, inst, boss, state),
    },
    {
      // Playtest round 4: meteors and a safe spot, like the raid fire boss.
      key: 'emberRain',
      firstSec: T.emberRain.firstSec,
      everySec: T.emberRain.everySec,
      slot: 'b',
      busy: true,
      retrySec: 1,
      start: (ctx, inst, boss, state, players) => startEmberRain(ctx, inst, boss, state, players),
    },
  ],
};

function createState(inst: RiftInstance, boss: Entity, kit: RiftKitBoss): RiftBossKitState {
  const budget = boss.riftMechanicLimit ?? 0;
  const timers: Record<string, number> = {};
  for (const m of RIFT_KIT_MECHANICS[kit]) timers[m.key] = m.firstSec;
  return {
    boss: kit,
    bossId: boss.id,
    rank: riftRankForBaseLevel(inst.baseLevel),
    budget,
    combatSec: 0,
    nextEffectId: 0,
    timers,
    spacing: 0,
    busy: null,
    effects: [],
    furyStacks: 0,
    scornStacks: 0,
    duelActivity: new Map(),
    reflections: new Map(),
    duelForcedTargetId: null,
    duelBossHeld: false,
    lastStrike: null,
    heartTick: 0,
    raisedIds: [],
    heat: new Map(),
    corruption: new Map(),
    rupturePulse: new Map(),
    tentacleLash: new Map(),
    poolTick: 1,
    chargeHitIds: [],
    nextPillarId: 0,
    duelSoloNoted: false,
    heartHurled: false,
    dirty: true,
    lastEmitTick: -1,
  };
}

/** Is this rift boss running the new kit? Ranked rifts only (never a vault),
 *  only the eight kit bosses, and only with a rank budget stamped. */
export function riftKitFor(inst: RiftInstance, boss: Entity): RiftKitBoss | null {
  if (inst.vault) return null;
  if (boss.riftMechanicLimit === undefined) return null;
  return riftKitBossFor(boss.templateId);
}

/** Whether a ranked-rift kit boss's melee shove is off: a boss his active
 * rift gives a kit never shoves with his melee, whether or not the kit is
 * running yet (mob/mob_swing.ts). The `riftKitBoss` flag alone is not
 * enough: tickRiftBossKits sets it after the mob swings each tick, so on the
 * tick he engages it is still unset. */
export function riftKitShoveSuppressed(ctx: SimContext, mob: Entity): boolean {
  if (mob.riftKitBoss) return true;
  return ctx.riftInstances.some(
    (inst) => inst.partyKey !== null && inst.bossId === mob.id && riftKitFor(inst, mob) !== null,
  );
}

function emitView(ctx: SimContext, inst: RiftInstance, view: RiftBossKitView | null): void {
  for (const pid of [...inst.memberIds].sort((a, b) => a - b)) {
    if (!ctx.players.has(pid)) continue;
    ctx.emit({ type: 'riftBossKit', pid, view });
  }
}

/** Tear the kit down: every aura, reflection, duel and hold comes off. */
export function clearRiftBossKit(ctx: SimContext, inst: RiftInstance): void {
  const state = inst.riftBossKit;
  if (!state) return;
  const boss = ctx.entities.get(state.bossId);
  clearArcane(ctx, boss, state);
  clearStorm(ctx, boss, state);
  clearTide(ctx, inst, boss, state);
  clearBrute(ctx, boss, state);
  clearFrost(ctx, boss, state);
  clearVenom(ctx, boss, state);
  clearNecro(ctx, state);
  clearEmber(ctx, boss, state);
  if (boss) {
    boss.riftKitBoss = undefined;
    boss.riftKitHold = undefined;
    removeAuraById(ctx, boss, RIFT_KIT_AURA.softEnrage);
  }
  delete inst.riftBossKit;
  emitView(ctx, inst, null);
}

function tickFury(ctx: SimContext, boss: Entity, state: RiftBossKitState): void {
  if (!riftKitSlots(state.budget).enrage) return;
  const stacks = softEnrageStacks(state.combatSec, T.softEnrage);
  if (stacks === state.furyStacks) return;
  state.furyStacks = stacks;
  state.dirty = true;
  removeAuraById(ctx, boss, RIFT_KIT_AURA.softEnrage);
  ctx.applyAura(boss, {
    id: RIFT_KIT_AURA.softEnrage,
    name: RIFT_KIT_NAMES.softEnrage,
    kind: 'internal_cd',
    remaining: 3600,
    duration: 3600,
    permanent: true,
    value: stacks,
    stacks,
    sourceId: boss.id,
    school: 'arcane',
  } as Parameters<SimContext['applyAura']>[1]);
  if (stacks === 1) {
    ctx.emit({
      type: 'log',
      text: 'The rift feeds its master. Rift Fury grows!',
      color: '#ff5a5a',
      entityId: boss.id,
    });
  }
}

function tickEffects(
  ctx: SimContext,
  inst: RiftInstance,
  boss: Entity,
  state: RiftBossKitState,
  players: readonly Entity[],
): void {
  if (state.boss === 'arcane') tickArcaneEffects(ctx, inst, boss, state, players);
  else if (state.boss === 'storm') tickStormEffects(ctx, inst, boss, state, players);
  else if (state.boss === 'tide') tickTideEffects(ctx, inst, boss, state, players);
  else if (state.boss === 'brute') tickBruteEffects(ctx, inst, boss, state, players);
  else if (state.boss === 'frost') tickFrostEffects(ctx, inst, boss, state, players);
  else if (state.boss === 'venom') tickVenomEffects(ctx, inst, boss, state, players);
  else if (state.boss === 'necro') tickNecroEffects(ctx, inst, boss, state, players);
  else tickEmberEffects(ctx, inst, boss, state, players);
}

function tickClocks(
  ctx: SimContext,
  inst: RiftInstance,
  boss: Entity,
  state: RiftBossKitState,
  players: readonly Entity[],
): void {
  const slots = riftKitSlots(state.budget);
  if (state.spacing > 0) state.spacing -= DT;
  for (const m of RIFT_KIT_MECHANICS[state.boss]) {
    if (!slots[m.slot]) continue;
    if (state.timers[m.key] > 0) state.timers[m.key] -= DT;
    if (state.timers[m.key] > 0) continue;
    if (m.busy && (state.busy !== null || state.spacing > 0)) continue;
    const every = riftKitCadence(m.everySec, state.budget);
    // A mechanic that cannot run (too few players for a duel, the empty slot)
    // waits out a full interval rather than retrying every tick.
    const started = m.start(ctx, inst, boss, state, players);
    state.timers[m.key] = !started && m.retrySec !== undefined ? m.retrySec : every;
  }
}

export function tickRiftBossKits(ctx: SimContext): void {
  for (const inst of ctx.riftInstances) {
    if (inst.partyKey === null) {
      if (inst.riftBossKit) clearRiftBossKit(ctx, inst);
      continue;
    }
    const bossId = inst.bossId;
    const boss = bossId !== null ? ctx.entities.get(bossId) : undefined;
    const kit = boss ? riftKitFor(inst, boss) : null;
    if (!boss || !kit || boss.dead || boss.hp <= 0) {
      if (inst.riftBossKit) clearRiftBossKit(ctx, inst);
      continue;
    }
    const engaged = boss.aiState === 'attack' || boss.aiState === 'chase' || !!boss.riftKitHold;
    if (!engaged || !boss.inCombat) {
      if (inst.riftBossKit) clearRiftBossKit(ctx, inst);
      continue;
    }
    if (!inst.riftBossKit || inst.riftBossKit.bossId !== boss.id) {
      inst.riftBossKit = createState(inst, boss, kit);
      boss.riftKitBoss = true;
    }
    const state = inst.riftBossKit;
    state.combatSec += DT;
    const players = kitPlayers(ctx, inst);
    tickEffects(ctx, inst, boss, state, players);
    tickClocks(ctx, inst, boss, state, players);
    tickFury(ctx, boss, state);
    // Push the view when it changed: structure changes go out at once, the
    // duel stamina ticks at most every other tick.
    // A slow refresh every two seconds covers a member who reconnects or
    // arrives mid-fight (the client mirror only knows what it was sent).
    if (ctx.tickCount - state.lastEmitTick >= 40) state.dirty = true;
    if (state.dirty && ctx.tickCount - state.lastEmitTick >= 2) {
      state.dirty = false;
      state.lastEmitTick = ctx.tickCount;
      emitView(ctx, inst, riftBossKitView(inst, state));
    }
  }
}

/** The kit view for the floor a player stands on (offline IWorld read). */
export function riftBossKitViewFor(inst: RiftInstance | null): RiftBossKitView | null {
  if (!inst || !inst.riftBossKit) return null;
  return riftBossKitView(inst, inst.riftBossKit);
}
