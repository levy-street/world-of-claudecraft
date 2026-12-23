// The reactive Votives (Votive catalog: the "Hook" and run-state cards): the
// descent effects that answer to combat, movement, casting, healing and the
// floor's rhythm instead of folding into the stat pass. Every entry point is a
// no-op for anyone without descent boons, so the open world and every other
// instance are untouched.
//
// Determinism: chance-based effects (Echo Flame, Coin Toss, Candlemaker, Lucky
// Drip) draw from a run-local stream keyed on the run seed, the player's join
// order and a per-player proc counter, never the shared ctx.rng.
//
// src/sim-pure: no DOM/Three, no Math.random/Date.now (tests/architecture.test.ts).

import { DESCENT_TUNING } from '../content/delves/escalation';
import { DELVE_VOTIVES } from '../content/delves/votives';
import { MOBS } from '../data';
import { effectiveAttackPowerOf } from '../effective_stats';
import { pressuredHeal } from '../endless_descent';
import { Rng } from '../rng';
import type { PlayerMeta } from '../sim';
import type { SimContext } from '../sim_context';
import {
  type Aura,
  type DelveBoonState,
  type DelveVotiveRuntime,
  type DelveVow,
  type Entity,
  xpForLevel,
} from '../types';
import { endlessPayShare } from './descent_levels';
import {
  descentLuck,
  heldCount,
  resonanceStacks,
  VOTIVE_TIER_ORDER,
  votiveRuntime,
  votiveStride,
  vowCount,
} from './votive_core';

const PROC_SALT = 0x5eed70f;

/** Tuning for the reactive Votives (per copy unless said otherwise). */
export const VOTIVE_FX = {
  executeBelow: 0.3,
  risingHeatMaxStacks: 5,
  stillAfterSec: 2,
  echoFraction: 0.5,
  chainRange: 6,
  explodeRange: 10,
  /** Abyss Eater: kills explode within this many yards. */
  abyssExplodeRange: 6,
  /** Living Fury: Ember Votives needed before crits explode, and the blast radius. */
  emberBlastAt: 5,
  emberBlastRange: 5,
  /** Everburning Pitch: share of a tick its echo deals. */
  dotEchoFraction: 0.5,
  /** Depthfire: floors cleared per step of its burn. */
  depthBurnEvery: 5,
  spreadRange: 8,
  /** Wildfire Wax: yards and spread-DoT damage each copy past the first adds. */
  spreadRangePerCopy: 4,
  spreadDmgPerCopy: 0.1,
  burnSec: 4,
  lanternBaseSec: 5,
  lanternMinSec: 1,
  wickstormEvery: 3,
  stormWindowSec: 1.5,
  pressureDmgPerStack: 0.1,
  vigilEverySec: 3,
  vigilStepPct: 0.01,
  gutterBelow: 0.25,
  gutterSec: 6,
  bigHitFrac: 0.15,
  martyrImmuneSec: 5,
  phoenixImmuneSec: 5,
  bracingBaseSec: 8,
  bracingPerCopySec: 4,
  bracingCut: 0.5,
  bulwarkEverySec: 15,
  windWardIcd: 10,
  critCdrIcd: 1,
  floorShieldSec: 10,
  lowHpGuardBelow: 0.5,
  /** Hardening Shell: immunity and the heal it gives. */
  shellImmuneSec: 2,
  shellHealPct: 0.25,
  /** Unbroken Vigil: seconds between wards, one sooner per copy. */
  vigilWardBaseSec: 8,
  vigilWardMinSec: 4,
  /** Ironheart Pact: seconds between shields. */
  ironEverySec: 15,
  /** Comet Trail and Flicker: yards moved per charge. */
  cometYards: 20,
  flickerYards: 10,
  cutPerLuckCap: 0.2,
  driftBaseSec: 10,
  driftPerCopySec: 2,
  driftMinSec: 5,
  wayfarerYards: 100,
  trailRange: 4,
  everwickEvery: 5,
  luckyDripCopperMult: 3,
  cinderStepSec: 10,
  /** Eye of the Storm: seconds between strikes, its reach, and enemies struck. */
  stormEverySec: 2,
  stormRange: 12,
  stormTargets: 3,
  /** Crown of the Pyre King: seconds ablaze after an elite or a boss falls. */
  ablazeSec: 20,
  /** Breaking Bulwark: how far the returning shield strikes. */
  bulwarkPulseRange: 8,
};

const STRIDE_AURA = 'votive_stride';
const DRIFT_AURA = 'votive_drifting_wick';
const WALKING_AURA = 'votive_walking_flame';
const VIGIL_AURA = 'votive_unbroken_vigil';
const FLICKER_AURA = 'votive_flicker';
const COMET_AURA = 'votive_comet';
const TIDEWAX_AURA = 'votive_tidewax';
const ABLAZE_AURA = 'votive_ablaze';
/** On every player whose Blazing Path is lit; hidden from the buff bar (auras_view.ts). */
export const BLAZING_PATH_AURA = 'votive_blazing_trail';

/** One-hit wards: absorbs that take a whole hit, then fall away (combat/damage.ts). */
export const VOTIVE_ONE_HIT_WARDS: ReadonlySet<string> = new Set([VIGIL_AURA, FLICKER_AURA]);

// ----- lookups ------------------------------------------------------------------------

function boonsOf(ctx: SimContext, e: Entity | null | undefined): DelveBoonState | null {
  if (e?.kind !== 'player') return null;
  return ctx.players.get(e.id)?.delveBoons ?? null;
}

/** The descent boons behind a hit: the player's own, or their pet's owner's. */
function attackerBoons(ctx: SimContext, e: Entity | null): DelveBoonState | null {
  if (!e) return null;
  if (e.kind === 'player') return boonsOf(ctx, e);
  if (e.kind === 'mob' && e.ownerId !== null) return boonsOf(ctx, ctx.entities.get(e.ownerId));
  return null;
}

function isEliteOrBoss(e: Entity): boolean {
  const t = MOBS[e.templateId];
  return !!(t?.elite || t?.boss);
}

/** One draw from the player's run-local proc stream (also the descent gear drop's). */
export function descentProcRoll(b: DelveBoonState, pid: number): number {
  const fx = votiveRuntime(b);
  fx.procs += 1;
  return new Rng(
    (b.runSeed ^ PROC_SALT ^ Math.imul(pid + 1, 0x9e3779b1) ^ Math.imul(fx.procs, 0x85ebca6b)) >>>
      0,
  ).next();
}

/** How many times a hit strikes again at this chance, copies summed: every full 100%
 *  is a sure echo and the rest rolls for one more (150% = one, half the time two).
 *  One roll per hit whatever the chance, so the stream never depends on the copies. */
export function echoCount(chance: number, roll: number): number {
  const sure = Math.floor(chance + 1e-9);
  return sure + (roll < chance - sure ? 1 : 0);
}

function restorePct(e: Entity, pct: number): void {
  if (pct <= 0 || e.dead) return;
  e.hp = Math.min(e.maxHp, e.hp + Math.round(e.maxHp * pct));
  if (e.resourceType === 'mana') {
    e.resource = Math.min(e.maxResource, e.resource + Math.round(e.maxResource * pct));
  }
}

function shield(
  ctx: SimContext,
  e: Entity,
  id: string,
  name: string,
  amount: number,
  sec: number,
): void {
  if (amount <= 0 || e.dead) return;
  e.auras = e.auras.filter((a) => a.id !== id);
  ctx.applyAura(e, {
    id,
    name,
    kind: 'absorb',
    value: Math.round(amount),
    remaining: sec,
    duration: sec,
    sourceId: e.id,
    school: 'holy',
  });
}

/** A shield sized by a Pact, thinned by Abyssal Pressure like a Pact heal. */
function pactShield(
  ctx: SimContext,
  e: Entity,
  id: string,
  name: string,
  amount: number,
  sec: number,
): void {
  shield(ctx, e, id, name, pressuredHeal(boonsOf(ctx, e), amount), sec);
}

function ward(
  ctx: SimContext,
  e: Entity,
  id: string,
  name: string,
  cut: number,
  sec: number,
): void {
  e.auras = e.auras.filter((a) => a.id !== id);
  ctx.applyAura(e, {
    id,
    name,
    kind: 'shield_wall',
    value: cut,
    remaining: sec,
    duration: sec,
    sourceId: e.id,
    school: 'holy',
  });
}

/** A ward that takes the whole of the next hit (Unbroken Vigil, Flicker). The
 *  absorb is far past any one hit; damage.ts drops it after the hit it took. */
function oneHitWard(ctx: SimContext, e: Entity, id: string, name: string): void {
  shield(ctx, e, id, name, e.maxHp * 10, 3600);
}

/** A buff-bar marker with no effect of its own (Comet charge, Tidewax). */
function marker(ctx: SimContext, e: Entity, id: string, name: string, sec: number): void {
  e.auras = e.auras.filter((a) => a.id !== id);
  ctx.applyAura(e, {
    id,
    name,
    kind: 'internal_cd',
    value: 0,
    remaining: sec,
    duration: sec,
    sourceId: e.id,
    school: 'fire',
  });
}

/** A Votive burn: `total` fire damage over VOTIVE_FX.burnSec, replacing the last one. */
function burn(
  ctx: SimContext,
  source: Entity,
  target: Entity,
  id: string,
  name: string,
  total: number,
): void {
  const ticks = VOTIVE_FX.burnSec / 2;
  ctx.applyAura(target, {
    id,
    name,
    kind: 'dot',
    value: Math.max(1, Math.round(total / ticks)),
    remaining: VOTIVE_FX.burnSec,
    duration: VOTIVE_FX.burnSec,
    tickInterval: 2,
    tickTimer: 2,
    sourceId: source.id,
    school: 'fire',
  });
}

/** Votive follow-up damage from `player` to `target`, credited to `abilityId`. */
function votiveStrike(
  ctx: SimContext,
  player: Entity,
  target: Entity,
  amount: number,
  school: string,
  name: string,
  abilityId: string,
  aoe = false,
): void {
  ctx.dealDamage(
    player,
    target,
    Math.max(1, Math.round(amount)),
    false,
    school,
    name,
    'hit',
    false,
    undefined,
    false,
    false,
    true,
    abilityId,
    aoe,
  );
}

/** A Vow's Resonance stacks (Kindled Pact, Ironheart Pact). */
function stacksOf(b: DelveBoonState, vow: DelveVow): number {
  return resonanceStacks(b.votives, vow);
}

// ----- damage ---------------------------------------------------------------------------

export interface VotiveHitInfo {
  crit: boolean;
  school: string;
  abilityId: string | null;
  direct: boolean;
  aoe: boolean;
}

/** The Votive card each of the descent's own damage sources is credited to. */
const VOTIVE_DAMAGE_CARD: Readonly<Record<string, string>> = {
  votive_echo_flame: 'vot_echo_flame',
  votive_ember_chain: 'vot_ember_chain',
  votive_thornwick: 'vot_thornwick',
  votive_vengeful_ward: 'vot_vengeful_ward',
  votive_conflagration: 'vot_conflagration',
  votive_living_fury: 'vot_living_pyre',
  votive_abyss_eater: 'vot_abyss_eater',
  votive_everburning_pitch: 'vot_everburning_pitch',
  votive_grace_ascendant: 'vot_grace_ascendant',
  votive_radiant_overflow: 'vot_radiant_overflow',
  votive_blazing_path: 'vot_blazing_path',
  // Pact Evolutions count toward the Pact that evolved.
  votive_eye_of_the_storm: 'vot_wickstorm',
  votive_wildfire_unbound: 'vot_wildfire_wax',
  votive_breaking_bulwark: 'vot_renewing_bulwark',
};

/** The Votive a hit by this ability id is credited to, or null. */
export function votiveCreditForAbility(abilityId: string | null): string | null {
  return abilityId ? (VOTIVE_DAMAGE_CARD[abilityId] ?? null) : null;
}

/** The Votive a DoT's ticks are credited to: a Wildfire Wax spread copy, or
 *  Sparkcatch's burn. Null for every other DoT. */
export function votiveDotCredit(aura: Aura): string | null {
  if (aura.votiveSpread) return 'vot_wildfire_wax';
  if (aura.id.startsWith('votive_sparkcatch_')) return 'vot_sparkcatch';
  if (aura.id.startsWith('votive_kindled_')) return 'vot_kindled_pact';
  if (aura.id.startsWith('votive_depthfire_')) return 'vot_depthfire';
  return null;
}

/** True for the descent's own follow-up damage, which never re-triggers Votives. */
function isVotiveDamage(abilityId: string | null): boolean {
  return !!abilityId && abilityId.startsWith('votive_');
}

/**
 * The attacker-side multiplier: every additive damage Votive summed, then
 * applied once. Only hits on mobs inside a descent count.
 */
export function votiveDamageDealtMult(
  ctx: SimContext,
  source: Entity | null,
  target: Entity,
  info: VotiveHitInfo,
): number {
  const b = attackerBoons(ctx, source);
  if (!b || target.kind !== 'mob' || target.ownerId !== null || isVotiveDamage(info.abilityId))
    return 1;
  const sp = b.special;
  const fx = votiveRuntime(b);
  const player =
    source?.kind === 'player'
      ? source
      : source?.ownerId != null
        ? ctx.entities.get(source.ownerId)
        : null;
  let add = 0;
  if (sp.firstHitPct && info.direct && !fx.hitEnemies.includes(target.id)) add += sp.firstHitPct;
  if (sp.executePct && target.hp < target.maxHp * VOTIVE_FX.executeBelow) add += sp.executePct;
  if (sp.eliteBanePct && isEliteOrBoss(target)) add += sp.eliteBanePct;
  if (sp.fullHpPct && target.hp >= target.maxHp) add += sp.fullHpPct;
  if (
    sp.vsDottedPct &&
    source &&
    target.auras.some((a) => a.kind === 'dot' && a.sourceId === (player?.id ?? source.id))
  )
    add += sp.vsDottedPct;
  if (sp.killStackPct)
    add += sp.killStackPct * Math.min(VOTIVE_FX.risingHeatMaxStacks, fx.floorKills);
  if (sp.perEmberPct) add += sp.perEmberPct * vowCount(b.votives, 'ember');
  if (sp.stillPct && player && !fx.moving && ctx.time - fx.movedAt >= VOTIVE_FX.stillAfterSec)
    add += sp.stillPct;
  if (sp.missingHpCap && player && player.maxHp > 0) {
    const missing = 1 - player.hp / player.maxHp;
    add += Math.min(sp.missingHpCap, missing);
  }
  if (sp.emberResPct) add += sp.emberResPct * stacksOf(b, 'ember');
  if (sp.eliteKillPct) add += sp.eliteKillPct * fx.eliteKills;
  if (sp.ablazePct && ctx.time < (fx.ablazeUntil ?? 0)) add += sp.ablazePct;
  if (sp.pyreDealt) add += sp.pyreDealt;
  if (sp.candleSpentPct) add += sp.candleSpentPct * (fx.candlesSpent ?? 0);
  if (sp.perFloorPct) add += sp.perFloorPct * fx.floorsCleared;
  if (sp.pressurePct) add += sp.pressurePct * fx.pressure;
  if (sp.dmgPerLuck) add += sp.dmgPerLuck * descentLuck(b);
  if (sp.dmgPerSpeed) add += sp.dmgPerSpeed * votiveStride(b);
  if (sp.perCandleDmg) add += sp.perCandleDmg * fx.candles;
  let mult = 1 + add;
  // Comet Trail: a charged Comet doubles the next direct hit, then is spent.
  if (sp.comet && info.direct && source?.kind === 'player') {
    const comet = source.auras.findIndex((a) => a.id === COMET_AURA);
    if (comet >= 0) {
      source.auras.splice(comet, 1);
      ctx.emit({ type: 'aura', targetId: source.id, name: 'Comet', gained: false });
      mult *= 1 + sp.comet;
    }
  }
  // Wickstorm: the cast that armed it lands double (more copies add 100% each).
  if (
    sp.wickstorm &&
    fx.stormAbility &&
    info.abilityId === fx.stormAbility &&
    ctx.time <= fx.stormUntil
  ) {
    mult *= 1 + sp.wickstorm;
  }
  return mult;
}

/** The target-side multiplier for a player in a descent taking damage. */
export function votiveDamageTakenMult(
  ctx: SimContext,
  source: Entity | null,
  target: Entity,
  info: VotiveHitInfo,
): number {
  const b = boonsOf(ctx, target);
  if (!b) return 1;
  const sp = b.special;
  const fx = votiveRuntime(b);
  let mult = 1 + (sp.pyreTaken ?? 0) + (sp.gamblerTaken ?? 0);
  const cut = (pct: number | undefined): void => {
    if (pct && pct > 0) mult *= 1 - Math.min(0.95, pct);
  };
  if (sp.cutPerLuck)
    cut(
      Math.min(
        VOTIVE_FX.cutPerLuckCap * heldCount(b, 'vot_charmed_hide'),
        sp.cutPerLuck * descentLuck(b),
      ),
    );
  if (sp.vigilCap && fx.combatSince >= 0) {
    const steps = Math.floor((ctx.time - fx.combatSince) / VOTIVE_FX.vigilEverySec);
    cut(Math.min(sp.vigilCap, steps * VOTIVE_FX.vigilStepPct));
  }
  if (sp.aoeCut && info.aoe) cut(sp.aoeCut);
  if (sp.firstHitCut && source && info.direct && !fx.struckBy.includes(source.id))
    cut(sp.firstHitCut);
  // Affix and hazard damage: sourceless hits, or an affix's own ability ids.
  if (sp.hazardCut && (!source || (info.abilityId?.startsWith('delve_') ?? false)))
    cut(sp.hazardCut);
  // Pressure Seal weakens Abyssal Pressure's +10% per stack enemy damage.
  if (sp.pressureSeal && fx.pressure > 0 && source?.kind === 'mob') {
    const extra = VOTIVE_FX.pressureDmgPerStack * fx.pressure;
    mult *= (1 + extra * (1 - sp.pressureSeal)) / (1 + extra);
  }
  return mult;
}

/** Lantern Strike: whether this hit should be turned into a critical strike. */
export function votiveLanternReady(
  ctx: SimContext,
  source: Entity | null,
  target: Entity,
  info: VotiveHitInfo,
): boolean {
  if (info.crit || !info.direct || target.kind !== 'mob' || source?.kind !== 'player') return false;
  const b = boonsOf(ctx, source);
  const copies = b?.special.lantern ?? 0;
  if (!b || copies <= 0 || isVotiveDamage(info.abilityId)) return false;
  const fx = votiveRuntime(b);
  if (ctx.time < fx.lanternAt) return false;
  const every = Math.max(VOTIVE_FX.lanternMinSec, VOTIVE_FX.lanternBaseSec - (copies - 1));
  fx.lanternAt = ctx.time + every;
  return true;
}

/** After a player's (or their pet's) hit landed on a mob. */
export function onVotiveHitDealt(
  ctx: SimContext,
  source: Entity | null,
  target: Entity,
  dealt: number,
  info: VotiveHitInfo,
): void {
  const b = attackerBoons(ctx, source);
  if (!b || !source || target.kind !== 'mob' || dealt <= 0 || isVotiveDamage(info.abilityId))
    return;
  const sp = b.special;
  const fx = votiveRuntime(b);
  const player =
    source.kind === 'player' ? source : (ctx.entities.get(source.ownerId ?? -1) ?? source);
  if (info.direct && !fx.hitEnemies.includes(target.id)) fx.hitEnemies.push(target.id);
  // Eye of the Storm gathers everything dealt until its next strike (votiveTick).
  if (sp.stormShare) fx.stormBank = (fx.stormBank ?? 0) + dealt;
  // Fiz Echo answers ALL of the player's damage: direct, area, damage over time and
  // their pet's. The echo is Votive damage itself, so it never echoes again (guard above).
  // Several echoes land as one hit, so a deep stack does not flood the screen.
  const echoes =
    sp.echoChance && player.kind === 'player' && !target.dead
      ? echoCount(sp.echoChance, descentProcRoll(b, player.id))
      : 0;
  if (echoes > 0) {
    ctx.dealDamage(
      player,
      target,
      Math.round(dealt * (VOTIVE_FX.echoFraction + (sp.echoPower ?? 0)) * echoes),
      false,
      info.school,
      'Fiz Echo',
      'hit',
      false,
      undefined,
      false,
      false,
      true,
      'votive_echo_flame',
    );
  }
  // Everburning Pitch: a damage over time tick may strike again.
  const tickEchoes =
    sp.dotEchoChance && player.kind === 'player' && !info.direct && !info.aoe && !target.dead
      ? echoCount(sp.dotEchoChance, descentProcRoll(b, player.id))
      : 0;
  if (tickEchoes > 0) {
    votiveStrike(
      ctx,
      player,
      target,
      dealt * VOTIVE_FX.dotEchoFraction * tickEchoes,
      info.school,
      'Everburning Pitch',
      'votive_everburning_pitch',
    );
  }
  if (source.kind !== 'player') return;
  if (info.crit && sp.critBurnPct && !target.dead)
    burn(
      ctx,
      source,
      target,
      `votive_sparkcatch_${source.id}`,
      'Sparkcatch',
      dealt * sp.critBurnPct,
    );
  // Kindled Pact: crits burn for a share per Ember Resonance stack.
  const emberStacks = sp.emberResBurnPct ? stacksOf(b, 'ember') : 0;
  if (info.crit && emberStacks > 0 && !target.dead)
    burn(
      ctx,
      source,
      target,
      `votive_kindled_${source.id}`,
      'Kindled Pact',
      dealt * (sp.emberResBurnPct ?? 0) * emberStacks,
    );
  // Living Fury: with enough Ember Votives, crits explode around the target.
  const embers = sp.emberCritBlast ? vowCount(b.votives, 'ember') : 0;
  if (info.crit && embers >= VOTIVE_FX.emberBlastAt) {
    const blast = dealt * (sp.emberCritBlast ?? 0) * embers;
    for (const m of ctx.hostilesInRadius(source, target.pos, VOTIVE_FX.emberBlastRange)) {
      if (m.id === target.id || m.dead || m.kind !== 'mob') continue;
      votiveStrike(ctx, source, m, blast, 'fire', 'Living Fury', 'votive_living_fury', true);
    }
  }
  // Depthfire: every 5th floor cleared adds a step to the burn on direct hits.
  const depthSteps = sp.depthBurnPct ? Math.floor(fx.floorsCleared / VOTIVE_FX.depthBurnEvery) : 0;
  if (info.direct && depthSteps > 0 && !target.dead)
    burn(
      ctx,
      source,
      target,
      `votive_depthfire_${source.id}`,
      'Depthfire',
      dealt * (sp.depthBurnPct ?? 0) * depthSteps,
    );
  if (info.crit && sp.critCdrSec && ctx.time >= fx.critCdrAt) {
    fx.critCdrAt = ctx.time + VOTIVE_FX.critCdrIcd;
    shaveCooldowns(player, sp.critCdrSec);
  }
  if (!info.direct || info.aoe) return;
  if (sp.chainPct && info.school !== 'physical') {
    const next = ctx
      .hostilesInRadius(player, target.pos, VOTIVE_FX.chainRange)
      .find((m) => m.id !== target.id && !m.dead && m.kind === 'mob');
    if (next)
      ctx.dealDamage(
        player,
        next,
        Math.round(dealt * sp.chainPct),
        false,
        info.school,
        'Ember Chain',
        'hit',
        false,
        undefined,
        false,
        false,
        true,
        'votive_ember_chain',
      );
  }
}

/** After a mob's hit landed on a player in a descent. */
export function onVotiveHitTaken(
  ctx: SimContext,
  source: Entity | null,
  target: Entity,
  dealt: number,
  info: VotiveHitInfo,
): void {
  const b = boonsOf(ctx, target);
  if (!b || dealt <= 0) return;
  const sp = b.special;
  const fx = votiveRuntime(b);
  if (source && info.direct && !fx.struckBy.includes(source.id)) fx.struckBy.push(source.id);
  if (source?.kind === 'mob' && !source.dead) {
    if (sp.thornPct && info.direct && !info.aoe && info.school === 'physical') {
      ctx.dealDamage(
        target,
        source,
        Math.max(1, Math.round(dealt * sp.thornPct)),
        false,
        'fire',
        'Thornwick',
        'hit',
        false,
        undefined,
        false,
        false,
        true,
        'votive_thornwick',
      );
    }
    if (sp.vengeful && dealt > target.maxHp * VOTIVE_FX.bigHitFrac) {
      ctx.dealDamage(
        target,
        source,
        Math.round(dealt * sp.vengeful),
        false,
        'holy',
        'Vengeful Ward',
        'hit',
        false,
        undefined,
        false,
        false,
        true,
        'votive_vengeful_ward',
      );
    }
  }
  if (
    sp.gutter &&
    fx.gutterUsed < sp.gutter &&
    !target.dead &&
    target.hp < target.maxHp * VOTIVE_FX.gutterBelow
  ) {
    fx.gutterUsed += 1;
    pactShield(
      ctx,
      target,
      'votive_guttering_guard',
      'Guttering Guard',
      target.maxHp * 0.2,
      VOTIVE_FX.gutterSec,
    );
  }
  if (
    sp.windWard &&
    ctx.time >= fx.windAt &&
    target.auras.some((a) => a.kind === 'slow' || a.kind === 'root')
  ) {
    const copies = heldCount(b, 'vot_wind_ward');
    fx.windAt = ctx.time + Math.max(4, VOTIVE_FX.windWardIcd - 2 * (copies - 1));
    target.auras = target.auras.filter((a) => a.kind !== 'slow' && a.kind !== 'root');
  }
  // Hardening Shell: dropping below half health, once per floor per copy.
  if (
    sp.lowHpGuard &&
    (fx.shellUsed ?? 0) < sp.lowHpGuard &&
    !target.dead &&
    target.hp < target.maxHp * VOTIVE_FX.lowHpGuardBelow
  ) {
    fx.shellUsed = (fx.shellUsed ?? 0) + 1;
    ward(ctx, target, 'votive_hardening_shell', 'Hardening Shell', 1, VOTIVE_FX.shellImmuneSec);
    const heal = Math.min(
      target.maxHp - target.hp,
      Math.round(target.maxHp * pressuredHeal(b, VOTIVE_FX.shellHealPct)),
    );
    if (heal > 0) {
      target.hp += heal;
      ctx.emit({ type: 'heal', targetId: target.id, amount: heal });
    }
  }
}

/** Martyr's Candle: a killing blow with no Candles left. Returns the amount the
 * blow should deal instead (null when it does not save the player). */
export function votiveMartyrSave(ctx: SimContext, target: Entity, amount: number): number | null {
  const b = boonsOf(ctx, target);
  if (!b || target.dead || amount < target.hp) return null;
  const fx = votiveRuntime(b);
  if (fx.martyrUsed >= (b.special.martyr ?? 0) || fx.candles > 0) return null;
  fx.martyrUsed += 1;
  ward(ctx, target, 'votive_martyrs_candle', "Martyr's Candle", 1, VOTIVE_FX.martyrImmuneSec);
  ctx.emit({
    type: 'log',
    pid: target.id,
    text: "Martyr's Candle flares: you cling to life.",
    color: '#ffd100',
  });
  return Math.max(0, target.hp - 1);
}

/** Light Feet: a dodge or parry by a player in a descent. */
export function onVotiveAvoid(ctx: SimContext, target: Entity): void {
  const b = boonsOf(ctx, target);
  if (!b?.special.dodgeHealPct || target.dead) return;
  const heal = Math.round(target.maxHp * b.special.dodgeHealPct);
  const gained = Math.min(heal, target.maxHp - target.hp);
  if (gained <= 0) return;
  target.hp += gained;
  ctx.emit({ type: 'heal', targetId: target.id, amount: gained });
}

// ----- kills ----------------------------------------------------------------------------

/** A player (or their pet) killed a mob inside a descent. */
export function onVotiveKill(
  ctx: SimContext,
  killer: Entity | null,
  victim: Entity,
  /** The DoTs the victim died with (death strips them before this runs). */
  dyingDots: readonly Aura[] = victim.auras,
): void {
  if (victim.kind !== 'mob' || victim.ownerId !== null) return;
  const b = attackerBoons(ctx, killer);
  if (!b || !killer) return;
  const player = killer.kind === 'player' ? killer : ctx.entities.get(killer.ownerId ?? -1);
  if (player?.kind !== 'player') return;
  const sp = b.special;
  const fx = votiveRuntime(b);
  fx.floorKills += 1;
  fx.kills = (fx.kills ?? 0) + 1;
  const elite = isEliteOrBoss(victim);
  if (elite) fx.eliteKills += 1;
  // Crown of the Pyre King: ablaze after each elite or boss.
  if (elite && sp.ablazePct && !player.dead) {
    fx.ablazeUntil = ctx.time + VOTIVE_FX.ablazeSec;
    marker(ctx, player, ABLAZE_AURA, 'Ablaze', VOTIVE_FX.ablazeSec);
  }
  if (sp.killCdrSec) shaveCooldowns(player, sp.killCdrSec);
  if (sp.killRestorePct) restorePct(player, pressuredHeal(b, sp.killRestorePct));
  if (sp.killExplodePct) {
    for (const m of ctx.hostilesInRadius(player, victim.pos, VOTIVE_FX.explodeRange)) {
      if (m.id === victim.id || m.dead || m.kind !== 'mob') continue;
      ctx.dealDamage(
        player,
        m,
        Math.round(victim.maxHp * sp.killExplodePct),
        false,
        'fire',
        'Conflagration',
        'hit',
        false,
        undefined,
        false,
        false,
        true,
        'votive_conflagration',
        true,
      );
    }
  }
  // Abyss Eater: with any Pressure, kills explode harder per stack.
  if (sp.pressureExplodePct && fx.pressure > 0) {
    const blast = victim.maxHp * sp.pressureExplodePct * fx.pressure;
    for (const m of ctx.hostilesInRadius(player, victim.pos, VOTIVE_FX.abyssExplodeRange)) {
      if (m.id === victim.id || m.dead || m.kind !== 'mob') continue;
      votiveStrike(ctx, player, m, blast, 'shadow', 'Abyss Eater', 'votive_abyss_eater', true);
    }
  }
  // Tidewax: abilities cost no mana for a few seconds after a kill.
  if (sp.killFreeCastSec && !player.dead) {
    fx.freeCastUntil = ctx.time + sp.killFreeCastSec;
    marker(ctx, player, TIDEWAX_AURA, 'Tidewax', sp.killFreeCastSec);
  }
  // Wildfire Wax: every DoT of yours the victim died with lands, at full
  // duration, on every enemy in range (refreshing one already there). Each copy
  // past the first adds range and makes the spread copies hit harder.
  if (sp.dotSpread) {
    const dots = dyingDots.filter(
      (a) => a.kind === 'dot' && a.sourceId === player.id && a.remaining > 0,
    );
    if (dots.length > 0) {
      const extra = Math.max(0, Math.round(sp.dotSpread) - 1);
      const range = VOTIVE_FX.spreadRange + VOTIVE_FX.spreadRangePerCopy * extra;
      const boost = 1 + VOTIVE_FX.spreadDmgPerCopy * extra;
      const near = ctx
        .hostilesInRadius(player, victim.pos, range)
        .filter((m) => m.id !== victim.id && !m.dead && m.kind === 'mob');
      for (const m of near)
        for (const dot of dots)
          ctx.applyAura(m, {
            ...dot,
            remaining: dot.duration || dot.remaining,
            tickTimer: undefined,
            votiveDmgMult: boost > 1 ? boost : undefined,
            votiveSpread: true,
          });
      // Wildfire Unbound: the fire also bursts on everyone it reached.
      if (sp.spreadBurstPct) {
        for (const m of near) {
          if (m.dead) continue;
          votiveStrike(
            ctx,
            player,
            m,
            victim.maxHp * sp.spreadBurstPct,
            'fire',
            'Wildfire Unbound',
            'votive_wildfire_unbound',
            true,
          );
        }
      }
    }
  }
  // Lucky Drip: the kill's copper drop is tripled. The kill hook runs before
  // the loot roll (combat/damage.ts), and loot_roll.ts scales by copperMult.
  if (sp.lootChance && !elite && descentProcRoll(b, player.id) < Math.min(1, sp.lootChance)) {
    victim.copperMult = (victim.copperMult ?? 1) * VOTIVE_FX.luckyDripCopperMult;
  }
  if (sp.killSpeedPct && !player.dead) {
    ctx.applyAura(player, {
      id: 'votive_cinder_step',
      name: 'Cinder Step',
      kind: 'buff_speed',
      value: 1 + sp.killSpeedPct,
      remaining: VOTIVE_FX.cinderStepSec,
      duration: VOTIVE_FX.cinderStepSec,
      sourceId: player.id,
      school: 'fire',
    });
  }
}

// ----- casting ----------------------------------------------------------------------------

/** Resource cost multiplier for a player's abilities (Inferno Heart, Tidewax). */
export function votiveCostMult(meta: PlayerMeta | undefined, p?: Entity, time = 0): number {
  const b = meta?.delveBoons;
  // Tidewax: abilities cost nothing (mana, rage, energy, Focus) for a moment after a kill.
  if (b?.special.killFreeCastSec && p && time < (b.fx?.freeCastUntil ?? 0)) return 0;
  const cut = b?.special.costCut ?? 0;
  return cut > 0 ? 1 - Math.min(0.9, cut) : 1;
}

/** The share of an all-in spend a player gets back: a spell that empties a resource has
 *  no price for votiveCostMult to cut, so Inferno Heart returns its share afterwards.
 *  Tidewax is left out on purpose: a free all-in spell could be cast without end. */
export function votiveSpendRefund(ctx: SimContext, p: Entity): number {
  return Math.min(0.9, Math.max(0, boonsOf(ctx, p)?.special.costCut ?? 0));
}

/** Take seconds off every active cooldown. */
function shaveCooldowns(p: Entity, sec: number): void {
  for (const [id, left] of p.cooldowns) {
    if (left <= sec) p.cooldowns.delete(id);
    else p.cooldowns.set(id, left - sec);
  }
}

/** A player used an ability inside a descent. `timed` is true for a cast or
 * channel; one finished while moving spends a Drifting Wick charge. */
export function onVotiveCast(ctx: SimContext, p: Entity, abilityId: string, timed: boolean): void {
  const b = boonsOf(ctx, p);
  if (!b) return;
  const sp = b.special;
  const fx = votiveRuntime(b);
  const moved = timed && fx.moving;
  if (sp.wickstorm) {
    fx.casts += 1;
    if (fx.casts % VOTIVE_FX.wickstormEvery === 0) {
      fx.stormAbility = abilityId;
      fx.stormUntil = ctx.time + VOTIVE_FX.stormWindowSec;
    }
  }
  if (moved && sp.drift && !sp.walkingFlame) {
    const aura = p.auras.find((a) => a.id === DRIFT_AURA);
    if (aura) {
      aura.value -= 1;
      if (aura.value <= 0) p.auras = p.auras.filter((a) => a.id !== DRIFT_AURA);
      if (fx.driftAt <= ctx.time) fx.driftAt = ctx.time + driftRecharge(b);
    }
  }
}

/**
 * Wickstorm on a DoT: a DoT the armed 3rd cast applies keeps the storm's
 * multiplier on every tick for its whole duration (a recast replaces it with a
 * plain one). Called from Sim.applyAura for every DoT; a no-op outside a descent.
 */
export function votiveStampDot(
  b: DelveBoonState | null | undefined,
  aura: Aura,
  time: number,
): void {
  if (!b || aura.kind !== 'dot' || aura.votiveSpread) return;
  const sp = b.special;
  if (!sp.wickstorm) return;
  const fx = votiveRuntime(b);
  if (fx.stormAbility !== aura.id || time > fx.stormUntil) return;
  aura.votiveDmgMult = (aura.votiveDmgMult ?? 1) * (1 + sp.wickstorm);
}

function driftRecharge(b: DelveBoonState): number {
  const copies = heldCount(b, 'vot_drifting_wick');
  return Math.max(
    VOTIVE_FX.driftMinSec,
    VOTIVE_FX.driftBaseSec - VOTIVE_FX.driftPerCopySec * (copies - 1),
  );
}

// ----- healing and crowd control ------------------------------------------------------

/** Multiplier for every heal on a player in a descent (potions, food, bandages and
 *  abilities alike) and for the mana a warlock buys with health (Strong Brew). */
export function votiveConsumableHealMult(
  ctx: SimContext,
  target: Entity,
  abilityId: string | null,
): number {
  const b = boonsOf(ctx, target);
  const pct = b?.special.consumablePct ?? 0;
  return pct > 0 && abilityId ? 1 + pct : 1;
}

/** After a heal by a player in a descent (Overflow, Radiant Overflow). */
export function onVotiveHeal(
  ctx: SimContext,
  healer: Entity,
  target: Entity,
  effective: number,
  overheal: number,
): void {
  const b = boonsOf(ctx, healer);
  if (!b) return;
  const sp = b.special;
  if (sp.overflowCap && overheal > 0 && target.id === healer.id) {
    const cap = pressuredHeal(b, healer.maxHp * sp.overflowCap);
    const held = healer.auras.find((a) => a.id === 'votive_overflow')?.value ?? 0;
    const value = Math.min(cap, held + overheal);
    if (value > held) shield(ctx, healer, 'votive_overflow', 'Overflow', value, 10);
  }
  // Grace Ascendant: half of every overheal strikes the nearest enemy in combat.
  if (sp.overhealStrike && overheal > 0) {
    let foe: Entity | null = null;
    let best = Number.POSITIVE_INFINITY;
    for (const m of ctx.hostilesInRadius(healer, healer.pos, 30)) {
      if (m.dead || m.kind !== 'mob' || !m.inCombat) continue;
      const d = Math.hypot(m.pos.x - healer.pos.x, m.pos.z - healer.pos.z);
      if (d < best) {
        best = d;
        foe = m;
      }
    }
    if (foe)
      votiveStrike(
        ctx,
        healer,
        foe,
        overheal * sp.overhealStrike,
        'holy',
        'Grace Ascendant',
        'votive_grace_ascendant',
      );
  }
  if (sp.radiantPct && effective > 0) {
    const foe = ctx
      .hostilesInRadius(healer, healer.pos, 30)
      .find((m) => !m.dead && m.kind === 'mob' && m.inCombat);
    if (foe)
      ctx.dealDamage(
        healer,
        foe,
        Math.max(1, Math.round(effective * sp.radiantPct)),
        false,
        'holy',
        'Radiant Overflow',
        'hit',
        false,
        undefined,
        false,
        false,
        true,
        'votive_radiant_overflow',
      );
  }
}

/** Duration multiplier for crowd control landing on a player in a descent. */
export function votiveCcDurationMult(b: DelveBoonState | null | undefined, kind: string): number {
  if (!b) return 1;
  if (kind === 'slow' || kind === 'root') return 1 - (b.special.slowCut ?? 0);
  if (kind === 'stun' || kind === 'fear' || kind === 'incapacitate' || kind === 'polymorph') {
    return 1 - (b.special.ccCut ?? 0);
  }
  return 1;
}

// ----- floors and respawns ---------------------------------------------------------------

/** A player entered a fresh floor: per-floor bookkeeping and Pilot Light. */
export function onVotiveFloorEntered(ctx: SimContext, e: Entity, b: DelveBoonState): void {
  const fx = votiveRuntime(b);
  fx.hitEnemies = [];
  fx.struckBy = [];
  fx.floorKills = 0;
  fx.gutterUsed = 0;
  fx.shellUsed = 0;
  fx.diedOnFloor = false;
  // Dubbed Ward: a shield that grows with every floor cleared, held all floor.
  if (b.special.perFloorShield && fx.floorsCleared > 0) {
    pactShield(
      ctx,
      e,
      'votive_dubbed_ward',
      'Dubbed Ward',
      e.maxHp * b.special.perFloorShield * fx.floorsCleared,
      3600,
    );
  }
  if (b.special.floorShieldPct) {
    pactShield(
      ctx,
      e,
      'votive_pilot_light',
      'Pilot Light',
      e.maxHp * b.special.floorShieldPct,
      VOTIVE_FX.floorShieldSec,
    );
  }
}

export interface VotiveFloorClearResult {
  xpMult: number;
  copperMult: number;
  extraEliteMarks: number;
  candles: number;
}

/**
 * A floor fell. Counts the floor, then the floor-clear Votives: Lady's Grace,
 * Wellspring, Coin Toss, Candlemaker and Everwick. Returns the banking
 * multipliers and the Candles earned for the caller to grant.
 */
export function onVotiveFloorCleared(
  ctx: SimContext,
  e: Entity,
  b: DelveBoonState,
  fight: boolean,
  elite: boolean,
): VotiveFloorClearResult {
  const sp = b.special;
  const fx = votiveRuntime(b);
  fx.floorsCleared += 1;
  let candles = 0;
  if (sp.floorRestorePerLuck && fight)
    restorePct(e, pressuredHeal(b, sp.floorRestorePerLuck * descentLuck(b)));
  if (sp.floorCdrSec) shaveCooldowns(e, sp.floorCdrSec);
  if (sp.coinToss && descentProcRoll(b, e.id) < Math.min(1, sp.coinToss)) {
    b.luckEarned = (b.luckEarned ?? 0) + 1;
    ctx.emit({ type: 'log', pid: e.id, text: 'Coin Toss: you gain 1 Luck.', color: '#ffd76a' });
  }
  if (sp.candleChance && !fx.diedOnFloor && descentProcRoll(b, e.id) < Math.min(1, sp.candleChance))
    candles += 1;
  if (sp.everwick && fx.floorsCleared % VOTIVE_FX.everwickEvery === 0)
    candles += Math.round(sp.everwick);
  b.rev += 1;
  return {
    xpMult: fight ? 1 + (sp.floorXpBonus ?? 0) : 1,
    copperMult: fight ? 1 + (sp.floorCopperBonus ?? 0) : 1,
    extraEliteMarks: elite ? Math.round(sp.eliteMarksBonus ?? 0) : 0,
    candles,
  };
}

/** One level bar of XP for this player (descent floors and kills pay a share of it). */
export function descentXpBar(e: Entity): number {
  return xpForLevel(Math.max(1, e.level));
}

/**
 * Kill XP inside a descent (delve or rift): a flat share of the killer's level
 * bar, 3% for ordinary enemies and 15% for elites and bosses, instead of the
 * level-difference mob value; on an Endless floor, the leveling share of it. Null
 * outside a descent.
 */
export function descentKillXp(ctx: SimContext, member: Entity, victim: Entity): number | null {
  if (!boonsOf(ctx, member)) return null;
  const share = victim.descentEndless ? endlessPayShare(member.level) : 1;
  const pct = isEliteOrBoss(victim) ? DESCENT_TUNING.eliteKillXpPct : DESCENT_TUNING.killXpPct;
  return Math.round(descentXpBar(member) * pct * share);
}

/** The share of health and mana a Candle respawn restores, after Last Light and Deep Breath. */
export function votiveRespawnPct(b: DelveBoonState | null | undefined): number {
  if (!b) return DESCENT_TUNING.respawnPct;
  if (b.special.fullRespawn) return 1;
  return Math.min(1, DESCENT_TUNING.respawnPct + (b.special.respawnBonus ?? 0));
}

/** True when a Candle respawn should happen where the player fell (Phoenix Rise). */
export function votiveRespawnInPlace(b: DelveBoonState | null | undefined): boolean {
  return (b?.special.phoenix ?? 0) > 0;
}

/** Right after a Candle respawn: Phoenix Rise immunity and Bracing Wick. */
export function onVotiveRespawn(
  ctx: SimContext,
  p: Entity,
  b: DelveBoonState | null | undefined,
): void {
  if (!b) return;
  const sp = b.special;
  const fx = votiveRuntime(b);
  fx.diedOnFloor = true;
  fx.candlesSpent = (fx.candlesSpent ?? 0) + 1;
  if (sp.phoenix)
    ward(
      ctx,
      p,
      'votive_phoenix_rise',
      'Phoenix Rise',
      1,
      VOTIVE_FX.phoenixImmuneSec + (sp.phoenix - 1),
    );
  if (sp.bracing) {
    const sec = VOTIVE_FX.bracingBaseSec + VOTIVE_FX.bracingPerCopySec * (sp.bracing - 1);
    if (!sp.phoenix) ward(ctx, p, 'votive_bracing_wick', 'Bracing Wick', VOTIVE_FX.bracingCut, sec);
    else fx.bracingUntil = ctx.time + sec;
  }
  b.rev += 1;
}

// ----- the once-a-second tick ---------------------------------------------------------------

/** Keep a self aura at a value, adding, refreshing or removing it. */
function syncAura(
  ctx: SimContext,
  e: Entity,
  id: string,
  name: string,
  kind: 'votive_stride' | 'processional_grace' | 'buff_armor' | 'buff_dodge' | 'internal_cd',
  value: number,
): void {
  const at = e.auras.find((a) => a.id === id);
  if (value <= 0) {
    if (at) e.auras = e.auras.filter((a) => a.id !== id);
    return;
  }
  if (at) {
    at.value = value;
    at.remaining = at.duration = 3600;
    return;
  }
  ctx.applyAura(e, {
    id,
    name,
    kind,
    value,
    remaining: 3600,
    duration: 3600,
    sourceId: e.id,
    school: 'holy',
  });
}

/** Strip every Votive self aura (the player left the descent). */
export function clearVotiveAuras(e: Entity): void {
  e.auras = e.auras.filter((a) => !a.id.startsWith('votive_'));
}

/**
 * Once a second for every player holding descent boons: movement tracking,
 * Votive Stride and the cast-while-moving auras, Long Vigil's combat clock,
 * Hearthwatch, Runner's Breath, Wayfarer's Grace, Renewing Bulwark, Blazing
 * Path, Eye of the Storm, Unbroken Vigil, Ironheart Pact, Comet Trail, Flicker, Drifting Wick recharges and Bracing Wick after a
 * Phoenix Rise.
 */
export function votiveTick(ctx: SimContext, meta: PlayerMeta): void {
  const b = meta.delveBoons;
  const e = ctx.entities.get(meta.entityId);
  if (!b || !e) return;
  const sp = b.special;
  const fx = votiveRuntime(b);
  // Movement since the last tick.
  const dist = Number.isNaN(fx.lastX) ? 0 : Math.hypot(e.pos.x - fx.lastX, e.pos.z - fx.lastZ);
  fx.lastX = e.pos.x;
  fx.lastZ = e.pos.z;
  fx.moving = dist > 0.25;
  if (fx.moving) fx.movedAt = ctx.time;
  // Long Vigil's clock.
  if (e.inCombat) {
    if (fx.combatSince < 0) fx.combatSince = ctx.time;
  } else {
    fx.combatSince = -1;
    fx.stormBank = 0;
  }
  if (fx.bracingUntil > ctx.time && !e.auras.some((a) => a.id === 'votive_phoenix_rise')) {
    ward(
      ctx,
      e,
      'votive_bracing_wick',
      'Bracing Wick',
      VOTIVE_FX.bracingCut,
      fx.bracingUntil - ctx.time,
    );
    fx.bracingUntil = 0;
  }
  if (e.dead) return;
  // Votive Stride (Pilgrim's Pace adds more out of combat).
  const stride = votiveStride(b) + (e.inCombat ? 0 : (sp.oocStride ?? 0));
  syncAura(ctx, e, STRIDE_AURA, 'Pact Stride', 'votive_stride', Math.round(stride * 1000) / 1000);
  // Cast while moving: Walking Flame always, Drifting Wick while it has charges.
  syncAura(ctx, e, WALKING_AURA, 'Walking Flame', 'processional_grace', sp.walkingFlame ? 1 : 0);
  if (sp.drift && !sp.walkingFlame) {
    const charges = heldCount(b, 'vot_drifting_wick');
    const at = e.auras.find((a) => a.id === DRIFT_AURA);
    const have = at?.value ?? 0;
    if (have < charges && ctx.time >= fx.driftAt) {
      syncAura(ctx, e, DRIFT_AURA, 'Drifting Wick', 'processional_grace', have + 1);
      fx.driftAt = have + 1 < charges ? ctx.time + driftRecharge(b) : 0;
    }
  } else syncAura(ctx, e, DRIFT_AURA, 'Drifting Wick', 'processional_grace', 0);
  // Unbroken Vigil: a one-hit ward, back a while after it took a hit
  // (vigilAt -1 = the ward is up; undefined = never raised, so it starts up).
  if (sp.vigilWard) {
    const up = e.auras.some((a) => a.id === VIGIL_AURA);
    if (!up && fx.vigilAt === -1) {
      const every = Math.max(
        VOTIVE_FX.vigilWardMinSec,
        VOTIVE_FX.vigilWardBaseSec - (heldCount(b, 'vot_unbroken_vigil') - 1),
      );
      fx.vigilAt = ctx.time + every;
    } else if (!up && ctx.time >= (fx.vigilAt ?? 0)) {
      oneHitWard(ctx, e, VIGIL_AURA, 'Unbroken Vigil');
      fx.vigilAt = -1;
    }
  }
  // Ironheart Pact: a shield per Ward Resonance stack, every 15 sec.
  const wardStacks = sp.wardResShield ? stacksOf(b, 'ward') : 0;
  if (wardStacks > 0 && ctx.time >= (fx.ironAt ?? 0)) {
    fx.ironAt = ctx.time + VOTIVE_FX.ironEverySec;
    pactShield(
      ctx,
      e,
      'votive_ironheart_pact',
      'Ironheart Pact',
      e.maxHp * (sp.wardResShield ?? 0) * wardStacks,
      VOTIVE_FX.ironEverySec,
    );
  }
  // Comet Trail and Flicker: yards moved charge the next hit, dealt or taken.
  if (sp.comet && fx.moving && !e.auras.some((a) => a.id === COMET_AURA)) {
    fx.cometTravel = (fx.cometTravel ?? 0) + dist;
    if (fx.cometTravel >= VOTIVE_FX.cometYards) {
      fx.cometTravel = 0;
      marker(ctx, e, COMET_AURA, 'Comet', 3600);
    }
  }
  if (sp.flicker && fx.moving && !e.auras.some((a) => a.id === FLICKER_AURA)) {
    fx.flickerTravel = (fx.flickerTravel ?? 0) + dist;
    if (fx.flickerTravel >= VOTIVE_FX.flickerYards) {
      fx.flickerTravel = 0;
      oneHitWard(ctx, e, FLICKER_AURA, 'Flicker');
    }
  }
  // Eye of the Storm: what was dealt since the last strike comes down again.
  if (sp.stormShare && (fx.stormBank ?? 0) > 0 && ctx.time >= (fx.stormStrikeAt ?? 0)) {
    const struck = ctx
      .hostilesInRadius(e, e.pos, VOTIVE_FX.stormRange)
      .filter((m) => !m.dead && m.kind === 'mob' && m.inCombat)
      .slice(0, VOTIVE_FX.stormTargets);
    if (struck.length > 0) {
      const bolt = (fx.stormBank ?? 0) * sp.stormShare;
      fx.stormBank = 0;
      fx.stormStrikeAt = ctx.time + VOTIVE_FX.stormEverySec;
      for (const m of struck) {
        votiveStrike(
          ctx,
          e,
          m,
          bolt,
          'nature',
          'Eye of the Storm',
          'votive_eye_of_the_storm',
          true,
        );
        ctx.emit({ type: 'spellfxAt', x: m.pos.x, z: m.pos.z, school: 'nature', fx: 'burst' });
      }
    }
  }
  // Regeneration.
  let regen = 0;
  if (sp.oocRegenPct && !e.inCombat) regen += sp.oocRegenPct;
  if (sp.movingRegen && fx.moving) regen += sp.movingRegen;
  if (regen > 0 && e.hp < e.maxHp) {
    const heal = Math.min(
      e.maxHp - e.hp,
      Math.max(1, Math.round(e.maxHp * pressuredHeal(b, regen))),
    );
    e.hp += heal;
  }
  if (sp.wayfarer && fx.moving) {
    fx.travel += dist;
    while (fx.travel >= VOTIVE_FX.wayfarerYards) {
      fx.travel -= VOTIVE_FX.wayfarerYards;
      restorePct(e, pressuredHeal(b, sp.wayfarer));
    }
  }
  // Fuse Wick: cooldowns recover faster (cut 6% = 1/0.94 speed), never past double.
  if (sp.cdrPct) shaveCooldowns(e, 1 / Math.max(0.5, 1 - sp.cdrPct) - 1);
  if (sp.bulwarkPct && ctx.time >= fx.bulwarkAt) {
    fx.bulwarkAt = ctx.time + VOTIVE_FX.bulwarkEverySec;
    if (!e.auras.some((a) => a.id === 'votive_renewing_bulwark')) {
      pactShield(
        ctx,
        e,
        'votive_renewing_bulwark',
        'Renewing Bulwark',
        e.maxHp * sp.bulwarkPct,
        VOTIVE_FX.bulwarkEverySec,
      );
      // Breaking Bulwark: the returning shield strikes everyone near.
      if (sp.bulwarkPulse && e.inCombat) {
        const pulse = pressuredHeal(b, e.maxHp * sp.bulwarkPct) * sp.bulwarkPulse;
        for (const m of ctx.hostilesInRadius(e, e.pos, VOTIVE_FX.bulwarkPulseRange)) {
          if (m.dead || m.kind !== 'mob') continue;
          votiveStrike(
            ctx,
            e,
            m,
            pulse,
            'holy',
            'Breaking Bulwark',
            'votive_breaking_bulwark',
            true,
          );
        }
        ctx.emit({ type: 'spellfxAt', x: e.pos.x, z: e.pos.z, school: 'holy', fx: 'nova' });
      }
    }
  }
  // Blazing Path: always lit, moving or not, in combat or not. The renderer draws the
  // trail from this marker (blazing_path_fx.ts). Stealth holds the burn back, since a
  // tick would break it.
  syncAura(ctx, e, BLAZING_PATH_AURA, 'Blazing Path', 'internal_cd', sp.trailPct ?? 0);
  if (sp.trailPct && !e.auras.some((a) => a.kind === 'stealth')) {
    const power = Math.max(effectiveAttackPowerOf(e), e.stats.int);
    // Scorched Earth widens the fire and doubles its burn.
    const dmg = Math.max(1, Math.round(power * sp.trailPct * (1 + (sp.trailPower ?? 0))));
    const reach = VOTIVE_FX.trailRange + (sp.trailReach ?? 0);
    for (const m of ctx.hostilesInRadius(e, e.pos, reach)) {
      if (m.dead || m.kind !== 'mob') continue;
      ctx.dealDamage(
        e,
        m,
        dmg,
        false,
        'fire',
        'Blazing Path',
        'hit',
        false,
        undefined,
        false,
        false,
        true,
        'votive_blazing_path',
        true,
      );
    }
  }
}

/** Offer tier index helper for the descent code (B tier and up feed Fate's Ledger). */
export function isTierAtLeast(id: string, tier: 'b' | 'a'): boolean {
  const def = DELVE_VOTIVES[id];
  return !!def && VOTIVE_TIER_ORDER.indexOf(def.tier) >= VOTIVE_TIER_ORDER.indexOf(tier);
}

export type { DelveVotiveRuntime };
/** Re-export for the descent's tracker and offers. */
export { descentLuck };
