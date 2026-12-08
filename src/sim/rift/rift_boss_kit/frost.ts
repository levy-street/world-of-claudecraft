// Kaelvyr, the Rimebound (rift_boss_frost) in a ranked rift.
//   (a) Frozen Heart: one player carries a heart of ice that chills them every
//       second, harder the longer they hold it. The EXTRA ACTION button passes
//       it to their chosen ally (their current target) or else the nearest
//       one; every pass makes it colder for good. A carrier who holds it past
//       the hold limit lets it shatter on the whole room. It thaws when its
//       own clock runs out, so the group trades it a few times and is done.
//   (b) Frozen Echoes: he strikes with a telegraphed frost attack (Rime Breath,
//       a cone, or Rime Nova, a ring) every few seconds, and every 20 seconds
//       he leaves a frozen copy of himself where he stands. The echo holds,
//       repeats his LAST strike once from where it stands, then shatters, so
//       the room watches him and his echoes at once.

import {
  RIFT_KIT_AURA,
  RIFT_KIT_NAMES,
  RIFT_KIT_TUNING,
} from '../../content/rift/rift_boss_kit_tuning';
import { MOBS } from '../../data';
import { createMob } from '../../entity';
import { extraActionById, extraActionCooldownKey } from '../../extra_action';
import type { SimContext } from '../../sim_context';
import { DT, type Entity } from '../../types';
import type { RiftInstance } from '../types';
import { heartHoldLimit, heartPower, heartRecipient, inFrostStrike } from './rules';
import {
  addEffect,
  clearBossBar,
  kitHit,
  kitPlayers,
  kitYell,
  nextEffectId,
  removeAuraById,
  removeEffect,
  setBossBar,
} from './shared';
import type {
  RiftBossKitState,
  RiftKitEchoView,
  RiftKitFrostStrikeView,
  RiftKitHeartView,
} from './types';

const H = RIFT_KIT_TUNING.heart;
const FS = RIFT_KIT_TUNING.frostStrike;
const E = RIFT_KIT_TUNING.echo;
const PASS = extraActionById('rift_heart_pass');

function finishMechanic(state: RiftBossKitState): void {
  state.busy = null;
  state.spacing = RIFT_KIT_TUNING.spacingSec;
}

function giveHeart(ctx: SimContext, boss: Entity, to: Entity, remaining: number): void {
  ctx.applyAura(to, {
    id: RIFT_KIT_AURA.frozenHeart,
    name: RIFT_KIT_NAMES.heart,
    kind: 'internal_cd',
    remaining,
    duration: H.durationSec,
    value: 0,
    sourceId: boss.id,
    school: 'frost',
    encounterOwned: true,
  });
  // A fresh carrier cannot throw it straight back.
  if (PASS) to.cooldowns.set(extraActionCooldownKey(PASS), H.passLockSec);
}

export function startHeart(
  ctx: SimContext,
  boss: Entity,
  state: RiftBossKitState,
  players: readonly Entity[],
): void {
  if (players.length === 0) return;
  const others = players.filter((p) => p.id !== boss.aggroTargetId);
  const pool = others.length > 0 ? others : players;
  const carrier = pool[ctx.rng.int(0, pool.length - 1)];
  giveHeart(ctx, boss, carrier, H.durationSec);
  addEffect(state, {
    kind: 'heart',
    id: nextEffectId(state),
    phase: 'held',
    carrierId: carrier.id,
    passes: 0,
    held: 0,
    holdLimit: heartHoldLimit(players.length, H),
    power: 1,
    remaining: H.durationSec,
    total: H.durationSec,
  });
  state.heartTick = H.tickSec;
  state.busy = 'heart';
  ctx.emit({
    type: 'log',
    text: 'A Frozen Heart beats in your chest. Pass it on before it shatters!',
    color: '#9fe3ff',
    pid: carrier.id,
  });
  kitYell(ctx, boss, 'Carry my heart, if you can bear the cold.');
}

/** The extra action: hand the heart to the chosen (targeted) ally, else the
 *  nearest one in range. True when it changed hands. */
export function passHeart(ctx: SimContext, p: Entity): boolean {
  for (const inst of ctx.riftInstances) {
    const state = inst.riftBossKit;
    if (!state || state.boss !== 'frost') continue;
    const e = state.effects.find(
      (x): x is RiftKitHeartView =>
        x.kind === 'heart' && x.phase === 'held' && x.carrierId === p.id,
    );
    if (!e) continue;
    const boss = ctx.entities.get(state.bossId);
    if (!boss) return false;
    const players = kitPlayers(ctx, inst);
    const toId = heartRecipient(
      { id: p.id, x: p.pos.x, z: p.pos.z },
      p.targetId ?? null,
      players.map((q) => ({ id: q.id, x: q.pos.x, z: q.pos.z })),
      H.passRange,
    );
    const to = toId !== null ? ctx.entities.get(toId) : undefined;
    if (!to) {
      ctx.error(p.id, 'Out of range.');
      return false;
    }
    removeAuraById(ctx, p, RIFT_KIT_AURA.frozenHeart);
    giveHeart(ctx, boss, to, e.remaining);
    e.carrierId = to.id;
    e.passes += 1;
    e.held = 0;
    e.power = heartPower(0, e.passes, H);
    addEffect(state, {
      kind: 'heartPass',
      id: nextEffectId(state),
      fromId: p.id,
      toId: to.id,
      remaining: 0.5,
      total: 0.5,
    });
    ctx.emit({
      type: 'log',
      text: 'A Frozen Heart beats in your chest. Pass it on before it shatters!',
      color: '#9fe3ff',
      pid: to.id,
    });
    return true;
  }
  ctx.error(p.id, 'That ability is not ready yet.');
  return false;
}

function endHeart(
  ctx: SimContext,
  state: RiftBossKitState,
  e: RiftKitHeartView,
  phase: 'shatter' | 'thawed',
): void {
  const carrier = ctx.entities.get(e.carrierId);
  if (carrier) removeAuraById(ctx, carrier, RIFT_KIT_AURA.frozenHeart);
  e.phase = phase;
  e.remaining = phase === 'shatter' ? 0.9 : 0.8;
  e.total = e.remaining;
  state.dirty = true;
  finishMechanic(state);
}

function tickHeart(
  ctx: SimContext,
  boss: Entity,
  state: RiftBossKitState,
  e: RiftKitHeartView,
  players: readonly Entity[],
): void {
  e.remaining -= DT;
  if (e.phase !== 'held') {
    if (e.remaining <= 1e-6) removeEffect(state, e.id);
    return;
  }
  const carrier = players.find((p) => p.id === e.carrierId);
  // The carrier died or left the floor: the heart thaws with them, it never
  // shatters on a room that could not have taken it.
  if (!carrier) {
    endHeart(ctx, state, e, 'thawed');
    return;
  }
  e.held += DT;
  e.power = heartPower(e.held, e.passes, H);
  // The live room decides the limit: a group that drops to one (a death, a
  // leaver) leaves a carrier with no one to pass to, so it only chills.
  const limit = heartHoldLimit(players.length, H);
  if (limit !== e.holdLimit) {
    e.holdLimit = limit;
    state.dirty = true;
  }
  if (ctx.tickCount % 5 === 0) state.dirty = true;
  state.heartTick -= DT;
  if (state.heartTick <= 1e-6) {
    state.heartTick += H.tickSec;
    const band = { min: H.min * e.power, max: H.max * e.power };
    kitHit(ctx, boss, state, carrier, band, 'frost', RIFT_KIT_NAMES.heart, true);
  }
  // Its own clock first: a heart that thaws on the same tick it would shatter
  // thaws (alone the hold limit is the whole heart, so solo it never shatters).
  if (e.remaining <= 1e-6) {
    endHeart(ctx, state, e, 'thawed');
    return;
  }
  if (e.held >= e.holdLimit - 1e-6) {
    for (const p of players) {
      kitHit(ctx, boss, state, p, H.shatter, 'frost', RIFT_KIT_NAMES.heartShatter, true);
    }
    endHeart(ctx, state, e, 'shatter');
  }
}

function strikeShape(
  x: number,
  z: number,
  shape: 'cone' | 'nova',
  angle: number,
): Pick<RiftKitFrostStrikeView, 'shape' | 'x' | 'z' | 'angle' | 'arc' | 'radius'> {
  return {
    shape,
    x,
    z,
    angle,
    arc: (FS.coneArcDeg * Math.PI) / 180,
    radius: shape === 'cone' ? FS.coneRadius : FS.novaRadius,
  };
}

export function startFrostStrike(
  ctx: SimContext,
  boss: Entity,
  state: RiftBossKitState,
  players: readonly Entity[],
): boolean {
  if (players.length === 0 || boss.riftKitHold) return false;
  const target = players.find((p) => p.id === boss.aggroTargetId) ?? players[0];
  const shape = ctx.rng.int(0, 1) === 0 ? 'cone' : 'nova';
  const angle = Math.atan2(target.pos.x - boss.pos.x, target.pos.z - boss.pos.z);
  boss.facing = angle;
  boss.riftKitHold = true;
  addEffect(state, {
    kind: 'frostStrike',
    id: nextEffectId(state),
    phase: 'cast',
    sourceId: boss.id,
    echo: false,
    ...strikeShape(boss.pos.x, boss.pos.z, shape, angle),
    remaining: FS.castSec,
    total: FS.castSec,
  });
  state.lastStrike = { shape, angle };
  const name = shape === 'cone' ? RIFT_KIT_NAMES.rimeBreath : RIFT_KIT_NAMES.rimeNova;
  setBossBar(boss, name, FS.castSec, FS.castSec);
  return true;
}

function tickFrostStrike(
  ctx: SimContext,
  boss: Entity,
  state: RiftBossKitState,
  e: RiftKitFrostStrikeView,
  players: readonly Entity[],
): void {
  e.remaining -= DT;
  const name = e.shape === 'cone' ? RIFT_KIT_NAMES.rimeBreath : RIFT_KIT_NAMES.rimeNova;
  const caster = ctx.entities.get(e.sourceId);
  if (e.phase === 'hit') {
    if (e.remaining <= 1e-6) removeEffect(state, e.id);
    return;
  }
  if (caster) setBossBar(caster, name, e.total, e.remaining);
  if (e.remaining > 1e-6) return;
  if (caster) clearBossBar(caster, name);
  for (const p of players) {
    if (inFrostStrike(p.pos, e)) kitHit(ctx, boss, state, p, FS, 'frost', name, false);
  }
  if (!e.echo) boss.riftKitHold = false;
  e.phase = 'hit';
  e.remaining = FS.hitSec;
  e.total = FS.hitSec;
  state.dirty = true;
}

export function startEcho(ctx: SimContext, boss: Entity, state: RiftBossKitState): boolean {
  const template = MOBS[boss.templateId];
  if (!template) return false;
  const at = ctx.groundPos(boss.pos.x, boss.pos.z);
  const echo = createMob(ctx.nextId++, template, boss.level, at);
  echo.name = boss.name;
  echo.color = boss.color;
  echo.scale = boss.scale;
  echo.maxHp = boss.maxHp;
  echo.hp = Math.max(1, boss.hp);
  echo.inCombat = true;
  echo.riftKitHold = true;
  echo.damageImmune = true;
  echo.facing = boss.facing;
  echo.prevFacing = boss.facing;
  ctx.addEntity(echo);
  state.raisedIds.push(echo.id);
  addEffect(state, {
    kind: 'echo',
    id: nextEffectId(state),
    phase: 'frozen',
    echoId: echo.id,
    x: at.x,
    z: at.z,
    facing: boss.facing,
    remaining: E.holdSec,
    total: E.holdSec,
  });
  return true;
}

function dropEcho(ctx: SimContext, state: RiftBossKitState, id: number): void {
  if (ctx.entities.has(id)) ctx.dropEntity(id);
  state.raisedIds = state.raisedIds.filter((x) => x !== id);
}

function tickEcho(ctx: SimContext, state: RiftBossKitState, e: RiftKitEchoView): void {
  e.remaining -= DT;
  if (e.remaining > 1e-6) return;
  if (e.phase === 'frozen') {
    // Repeat his LAST strike, from where the echo stands, in the same
    // direction he aimed it (a nova when he has not struck yet).
    const last = state.lastStrike ?? { shape: 'nova' as const, angle: e.facing };
    addEffect(state, {
      kind: 'frostStrike',
      id: nextEffectId(state),
      phase: 'cast',
      sourceId: e.echoId,
      echo: true,
      ...strikeShape(e.x, e.z, last.shape, last.angle),
      remaining: FS.castSec,
      total: FS.castSec,
    });
    const echo = ctx.entities.get(e.echoId);
    if (echo) echo.facing = last.angle;
    e.phase = 'repeat';
    e.remaining = FS.castSec + FS.hitSec * 0.5;
    e.total = e.remaining;
    state.dirty = true;
    return;
  }
  if (e.phase === 'repeat') {
    dropEcho(ctx, state, e.echoId);
    e.phase = 'shatter';
    e.remaining = E.shatterSec;
    e.total = E.shatterSec;
    state.dirty = true;
    return;
  }
  removeEffect(state, e.id);
}

export function tickFrostEffects(
  ctx: SimContext,
  _inst: RiftInstance,
  boss: Entity,
  state: RiftBossKitState,
  players: readonly Entity[],
): void {
  for (const e of [...state.effects]) {
    if (e.kind === 'heart') tickHeart(ctx, boss, state, e, players);
    else if (e.kind === 'frostStrike') tickFrostStrike(ctx, boss, state, e, players);
    else if (e.kind === 'echo') tickEcho(ctx, state, e);
    else if (e.kind === 'heartPass') {
      e.remaining -= DT;
      if (e.remaining <= 1e-6) removeEffect(state, e.id);
    }
  }
}

/** Teardown: the heart comes off, the echoes go, the boss is let go. */
export function clearFrost(ctx: SimContext, boss: Entity | undefined, state: RiftBossKitState) {
  for (const e of state.effects) {
    if (e.kind !== 'heart') continue;
    const carrier = ctx.entities.get(e.carrierId);
    if (carrier) removeAuraById(ctx, carrier, RIFT_KIT_AURA.frozenHeart);
  }
  if (state.boss === 'frost') {
    for (const id of state.raisedIds) if (ctx.entities.has(id)) ctx.dropEntity(id);
    state.raisedIds = [];
  }
  if (boss) {
    clearBossBar(boss, RIFT_KIT_NAMES.rimeBreath);
    clearBossBar(boss, RIFT_KIT_NAMES.rimeNova);
    if (state.boss === 'frost') boss.riftKitHold = false;
  }
}
