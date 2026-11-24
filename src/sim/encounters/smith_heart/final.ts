// The Masterless Strength (docs/design/raid/smith_heart.md section 7.5), part
// 1 of its mechanics: the quarter rules and the four quarter kits, on every
// difficulty. The strength without its master fights on the Anvil of the
// World; the quarter it stands in is the strength it drinks.
//
//   The rules     the Overload bars, Vein Shock (Heroic), Taking Root, Heart
//                 Unbound in the centre, the base form (final_rules.ts).
//   Its own       all fight, wherever it stands: Forge Fist (its swing
//                 cleave, the frontal) and Weight of the Anvil, the fight's
//                 only group soak (Mythic's turning Anvil;
//                 final_hammer.ts).
//   The stars     the rework of 2026-11-18: the first time it enters a
//                 quarter that quarter's guardian's star wakes for the rest
//                 of the fight (final_stars.ts): Wake the Stone's pillars,
//                 Sky Strike, Crossing Blade, Fire Whirl; full pace in the
//                 quarter it stands in, reduced in the others. They interact
//                 (a strike by a pillar charges it, a blade shatters it).
//   The Heat      while it stands there: Basalt Fist and its Molten Swells;
//                 Heroic's Ember Marks; Mythic's Forge Fire (final_heat.ts).
//   The Quench    while it stands there: Heroic's Groaning Ice; Mythic's
//                 Numbing Frost (final_quench.ts; its cold is gone).
//   The Breath    while it stands there: Leaping Bolt; Heroic's Drawn
//                 Lightning; Mythic's Storm Orbs (final_breath.ts; its wind
//                 is gone).
//   The Hammer    while it stands there: Tremor Cracks; Heroic's Stone Shell
//                 (final_hammer.ts).
//   One wipe      the fight ends when the boss stops fighting: every bar,
//                 footprint and mark gone.
//
//   Part 2        the intermissions at 70 and 40 percent and their Splinters
//                 (final_intermission.ts, final_adds.ts), the elements a
//                 surviving Splinter pours into it and the final phase at 15
//                 percent with its soft enrage (final_last.ts), Mythic's hidden
//                 phase at 1 percent (final_hidden.ts). Not built: loot. The pull's arrival scene, the body
//                 and the room's light are the renderer's
//                 (render/smith_heart_fx/final_fx.ts, render/smith_heart/).
//
// Difficulty: the claim's, with a dev switch for a run while the raid has no
// heroic or mythic tier of its own (FINAL_DIFFICULTY rows). Deterministic:
// every pick is hashed or ordered; the only rng draws are the damage rolls, in
// claim-player order. Every visible state rides existing entity fields
// (final_ids.ts says which): no wire or IWorld change.

import {
  beginSpiritBombRaidPull,
  resetSpiritBombRaidPull,
} from '../../combat/priest/spirit_bomb_raid';
import { HEART_ROOM, HEART_TERRACE } from '../../content/smith_heart_layout';
import { HEART_QUARTER_ORDER } from '../../content/smith_heart_quarters';
import type { InstanceSlot } from '../../sim';
import type { SimContext } from '../../sim_context';
import { clearThreat } from '../../threat';
import { DT, type Entity } from '../../types';
import { claimBoss, clearCastIf } from '../sunken_bastion/claim';
import { watchFeatDeaths } from './feat_attempt';
import { settleSmithHeartFeat } from './feats';
import { clearAdds, stepAdds, stepCoals, stepRings } from './final_adds';
import { startBlades } from './final_blades';
import {
  clearBreath,
  drawLightning,
  landBolt,
  raiseDevils,
  raiseOrbs,
  startBolt,
  stepDrawn,
  stepOrbs,
} from './final_breath';
import { beginDeathRite } from './final_death_rite';
import {
  clearElements,
  elementsDev,
  elementsReadout,
  quarterChanged,
  stepElements,
} from './final_elements';
import { ELEMENT_AURAS, ELEMENT_CASTS } from './final_elements_ids';
import { fusionHolds, landFusion } from './final_fusion';
import {
  clearAnvil,
  clearHammer,
  crackTremors,
  landAnvil,
  startAnvil,
  stepAnvil,
  stepTremors,
  stoneShell,
} from './final_hammer';
import {
  clearFist,
  clearHeat,
  forgeFire,
  landFist,
  markEmbers,
  raiseWhirls,
  startFist,
  stepEmbersAndPools,
  stepSwells,
  stepWhirls,
} from './final_heat';
import { showHidden, stepHidden, watchHidden } from './final_hidden';
import {
  FINAL_AURAS,
  FINAL_BOSS,
  FINAL_CASTS,
  FINAL_CUES,
  FINAL_DIFFICULTY,
  FINAL_OVERLOAD,
  type FinalDifficulty,
  FINAL_TUNING as T,
} from './final_ids';
import {
  beginCall,
  clearPhaseAuras,
  freshPhase,
  holdShaken,
  holdShielded,
  holdThreshold,
  rulesFrozen,
  showPhase,
  stepCall,
  stepStride,
  watchThresholds,
} from './final_intermission';
import { beginFinalPhase, stepFinal } from './final_last';
import { finalPhaseDev, finalPhaseReadout } from './final_phase_dev';
import {
  chargePillar,
  pillarSpotClear,
  pulseCharged,
  raisePillars,
  shatterPillar,
  stoneThrum,
} from './final_pillars';
import { clearPlunges } from './final_plunge';
import { clearQuench, crackIce, numbingFrost, stepCracks } from './final_quench';
import {
  bossZone,
  burstBar,
  clearRules,
  enterZone,
  followTank,
  showState,
  stepOverload,
  stepUnbound,
  veinShock,
} from './final_rules';
import {
  anvilPlayers,
  bossFree,
  cueOn,
  dropAura,
  dropFightObject,
  type FinalScope,
  heartListeners,
  holdPlanted,
  living,
} from './final_scope';
import { skyAtPillar, skyVolley } from './final_sky';
import {
  clearStars,
  fireStar,
  freshStars,
  starPace,
  stepStarClocks,
  stepStarFloor,
  wakeStar,
} from './final_stars';
import type { FinalFightState, FinalKitClocks } from './final_state';
import { freshElements } from './final_strike';
import { finalSay, freshFinalVoice, stepFinalVoice } from './final_voice';
import { clearHardEnrage, hardEnrageOf, stepHardEnrage } from './hard_enrage';
import { hardEnrageSeconds } from './hard_enrage_ids';
import { applyTierHealth, restoreTierHealth, showTierHealth, tierPoolMult } from './tier_health';
import { applyTierSwing, restoreTierSwing } from './tier_swing';

// ---- the dev difficulty switch ------------------------------------------------------------

/** Claims a dev playtest switched to heroic or mythic (`/dev heart final
 *  heroic|mythic`), keyed by the claim's identity and its exit so a recycled
 *  slot never inherits it. Dev-gated by its one caller. */
const devTier = new WeakMap<InstanceSlot, { exitId: number; tier: FinalDifficulty }>();

/** Set this claim's dev tier (`normal` clears it). */
export function setFinalDevTier(inst: InstanceSlot, tier: FinalDifficulty): void {
  if (tier !== 'normal' && inst.exitId !== null) devTier.set(inst, { exitId: inst.exitId, tier });
  else devTier.delete(inst);
}

/** The fight's difficulty in a claim. */
export function finalDifficulty(inst: InstanceSlot): FinalDifficulty {
  const dev = inst.exitId !== null ? devTier.get(inst) : undefined;
  if (dev && dev.exitId === inst.exitId) return dev.tier;
  return inst.difficulty === 'heroic' ? 'heroic' : 'normal';
}

// ---- the body and the state ---------------------------------------------------------------

/** The claim's boss (dead or alive), or null. */
export function finalBoss(ctx: SimContext, inst: InstanceSlot): Entity | null {
  return claimBoss(ctx, inst, FINAL_BOSS);
}

/** In its fight: pulled, alive, not walking home. */
function fighting(e: Entity): boolean {
  return (
    living(e) &&
    e.inCombat &&
    e.aiState !== 'evade' &&
    (e.aiState === 'chase' || e.aiState === 'attack')
  );
}

/** The active quarter's kit clocks, fresh on entering it. */
export function freshKit(): FinalKitClocks {
  return {
    fist: T.fistFirst,
    ember: T.emberFirst,
    ice: T.iceFirst,
    bolt: T.boltFirst,
    drawn: T.drawnFirst,
    orb: T.orbFirst,
    tremor: T.tremorFirst,
    shell: T.shellFirst,
    devil: T.devilFirst,
  };
}

function freshState(difficulty: FinalDifficulty): FinalFightState {
  return {
    kind: 'final',
    difficulty,
    finished: false,
    clock: 0,
    zone: 'ring',
    baseForm: null,
    lastQuarter: null,
    overload: { breath: 0, quench: 0, hammer: 0, heat: 0 },
    pulseTimer: FINAL_OVERLOAD.pulseEvery,
    shakenLeft: 0,
    switches: 0,
    bursts: 0,
    unbound: 0,
    unboundTimer: T.unboundDelay,
    bar: null,
    gap: 0,
    kit: freshKit(),
    casts: 0,
    fist: null,
    swells: [],
    whirls: [],
    devilShoves: [],
    embers: [],
    pools: [],
    poolTick: T.poolTick,
    cracks: [],
    boltTarget: null,
    drawn: [],
    drawnTick: T.drawnTick,
    orbs: [],
    tremors: [],
    anvil: null,
    anvilClock: T.anvilFirst,
    stars: freshStars(),
    cleaveSeen: 0,
    elements: freshElements(),
    phase: freshPhase(),
    voice: freshFinalVoice(),
  };
}

function scopeOf(
  ctx: SimContext,
  inst: InstanceSlot,
  st: FinalFightState,
  boss: Entity,
): FinalScope {
  return {
    ctx,
    inst,
    st,
    boss,
    players: anvilPlayers(ctx, inst),
    rules: FINAL_DIFFICULTY[st.difficulty],
  };
}

// ---- the zone ------------------------------------------------------------------------------

/** Watch the zone the boss stands in: a change into a NEW quarter enters it
 *  (its root, its kit's fresh clocks, the switch's shock); back into the
 *  quarter it last stood in, its kit runs on where it was. */
function watchZone(s: FinalScope, first: boolean): void {
  const zone = bossZone(s, first);
  if (!first && zone === s.st.zone) return;
  if (zone !== 'ring' && zone !== s.st.lastQuarter) s.st.kit = freshKit();
  const from = s.st.lastQuarter;
  // A change into a new quarter fuses the one it left with it (never the
  // pull's first quarter: there is none to leave).
  if (enterZone(s, zone) && !first && zone !== 'ring') quarterChanged(s, from, zone);
  // Its quarter's star wakes for the rest of the fight (final_stars.ts).
  if (zone !== 'ring') wakeStar(s, zone);
}

// ---- the bar ------------------------------------------------------------------------------

function landBar(s: FinalScope, castId: string): void {
  s.st.bar = null;
  s.st.gap = T.barGap;
  if (castId === FINAL_CASTS.fist) landFist(s);
  else if (castId === FINAL_CASTS.bolt) landBolt(s);
  else if (castId === FINAL_CASTS.anvil) landAnvil(s);
  else if (castId === ELEMENT_CASTS.fusion) landFusion(s);
}

/** The bar in flight: planted, counting down, landing. A bar cut by anything
 *  still lands (its footprint never strands). */
function stepBar(s: FinalScope): void {
  s.st.gap = Math.max(0, s.st.gap - DT);
  const bar = s.st.bar;
  if (!bar) return;
  const b = s.boss;
  if (b.castingAbility !== bar.castId) {
    landBar(s, bar.castId);
    return;
  }
  holdPlanted(s);
  b.swingTimer = Math.max(b.swingTimer, 0.6);
  b.castRemaining = Math.max(0, b.castRemaining - DT);
  if (b.castRemaining > 1e-9) return;
  clearCastIf(b, bar.castId);
  landBar(s, bar.castId);
}

// ---- the kits -----------------------------------------------------------------------------

/** One clock of the active kit: true when it ran out this tick. */
function due(s: FinalScope, key: keyof FinalKitClocks, needsBar = false): boolean {
  const k = s.st.kit;
  k[key] -= DT;
  if (k[key] > 1e-9) return false;
  if (needsBar && !bossFree(s)) {
    k[key] = 0;
    return false;
  }
  return true;
}

/** The active quarter's kit, each mechanic on its clock. */
function runKit(s: FinalScope): void {
  const r = s.rules;
  // Through Weight of the Anvil's bar the quarter's kit holds its clocks too
  // (the bot raids of 2026-11-18: Tremor Cracks laid under the stacked
  // soakers killed the stack): the raid gathers, then the kit comes back.
  if (s.st.anvil) return;
  // So does Elemental Fusion's (final_fusion.ts): its combo never lands on
  // the kit's opener.
  if (fusionHolds(s)) return;
  switch (s.st.zone) {
    case 'heat':
      if (due(s, 'fist', true)) startFist(s);
      if (r.embers && due(s, 'ember')) markEmbers(s);
      return;
    case 'quench':
      if (r.breakingIce && due(s, 'ice')) crackIce(s);
      return;
    case 'breath':
      if (due(s, 'bolt', true)) startBolt(s);
      if (due(s, 'devil')) raiseDevils(s);
      if (r.drawnLightning && due(s, 'drawn')) drawLightning(s);
      if (r.stormOrbs && due(s, 'orb')) raiseOrbs(s);
      return;
    case 'hammer':
      if (due(s, 'tremor')) crackTremors(s);
      if (r.stoneShell && due(s, 'shell')) stoneShell(s);
      return;
    default:
  }
}

/** Weight of the Anvil, its own, all fight wherever it stands (the quarter
 *  fight and the final phase): a bar, so it waits for the boss to be free. */
function runAnvil(s: FinalScope): void {
  const st = s.st;
  st.anvilClock -= DT;
  if (st.anvilClock > 1e-9) return;
  if (!bossFree(s)) {
    st.anvilClock = 0;
    return;
  }
  startAnvil(s);
}

/** Mythic's watch on the frontal (Forge Fist, the swing cleave): a reset of
 *  its swing count is the cleave landing. */
function watchFrontal(s: FinalScope): void {
  const now = s.boss.swingCleaveCount ?? 0;
  const seen = s.st.cleaveSeen;
  s.st.cleaveSeen = now;
  if (!(now === 0 && seen > 0)) return;
  if (s.st.zone === 'heat' && s.rules.forgeFire) forgeFire(s);
  if (s.st.zone === 'quench' && s.rules.numbingFrost) numbingFrost(s);
}

// ---- the start, the reset, the end --------------------------------------------------------

/** The player marks the fight lays (cleared at its end). */
const PLAYER_MARKS = [
  FINAL_AURAS.shaken,
  FINAL_AURAS.numbing,
  FINAL_AURAS.skyMark,
  FINAL_AURAS.bladeMark,
  FINAL_AURAS.ember,
  FINAL_AURAS.drawn,
  FINAL_AURAS.shell,
] as const;

function clearFight(
  ctx: SimContext,
  inst: InstanceSlot,
  boss: Entity,
  st: FinalFightState | null,
): void {
  const players = heartListeners(ctx, inst);
  if (st) {
    const s = { ctx, inst, st, boss };
    clearPlunges(s);
    clearAdds(s, players);
    clearHeat(s);
    clearQuench(s, players);
    clearBreath(s, players);
    clearHammer(s, players);
    clearStars(s, players);
    clearElements({ ...s, boss }, players);
  }
  for (const p of players) for (const id of PLAYER_MARKS) dropAura(p, id);
  clearCastIf(boss, FINAL_CASTS.fist, FINAL_CASTS.bolt, FINAL_CASTS.anvil, ELEMENT_CASTS.fusion);
  clearRules(boss);
  clearPhaseAuras({ boss });
  clearHardEnrage(boss);
}

/** The boss's authored home (world yards and facing): the middle of the
 *  Anvil, facing the terrace it is first seen from. The dungeon's spawn
 *  record (content/smith_heart.ts) puts it there; a reset, a wipe and the
 *  dev verbs bring it back here, never to wherever a dev move set it. */
export function finalHome(
  ctx: SimContext,
  inst: InstanceSlot,
): { x: number; y: number; z: number; facing: number } {
  const o = ctx.instanceOriginOf(inst);
  const g = ctx.groundPos(o.x + HEART_ROOM.x, o.z + HEART_ROOM.z);
  const facing = Math.atan2(HEART_TERRACE.x - HEART_ROOM.x, HEART_TERRACE.z - HEART_ROOM.z);
  return { x: g.x, y: g.y, z: g.z, facing };
}

/** Its home is its authored one again (a stale dev move undone), so the
 *  evade that ends a wipe walks it there. */
function reHome(ctx: SimContext, inst: InstanceSlot, boss: Entity): void {
  const h = finalHome(ctx, inst);
  boss.spawnPos = { x: h.x, y: h.y, z: h.z };
  if (boss.leashAnchor) boss.leashAnchor = { ...boss.spawnPos };
}

function resetFinal(ctx: SimContext, inst: InstanceSlot, boss: Entity): void {
  clearFight(ctx, inst, boss, boss.smithHeartFinal ?? null);
  restoreTierHealth(boss, boss.smithHeartFinal?.basePool);
  restoreTierSwing(boss, boss.smithHeartFinal?.baseSwing);
  boss.smithHeartFinal = undefined;
  // The next attempt is a fresh pull for the Spirit Bomb guard.
  resetSpiritBombRaidPull(boss);
  reHome(ctx, inst, boss);
}

function finishFinal(ctx: SimContext, inst: InstanceSlot, boss: Entity, st: FinalFightState): void {
  // A raider who fell on the boss's last tick still counts against the feat.
  watchFeatDeaths(st, heartListeners(ctx, inst), (id) => ctx.entities.get(id));
  st.finished = true;
  settleSmithHeartFeat(ctx, inst, { encounter: 'masterless', st });
  // The death cinematic: its two lines on their beats, the Heart warded.
  beginDeathRite(ctx, inst);
  cueOn(scopeOf(ctx, inst, st, boss), boss, FINAL_CUES.settle, 'arcane');
  clearFight(ctx, inst, boss, st);
}

function beginFinal(ctx: SimContext, inst: InstanceSlot, boss: Entity): FinalFightState {
  // A bank charged outside the fight is spent before any preloaded cast
  // resolves (combat/priest/spirit_bomb_raid.ts).
  beginSpiritBombRaidPull(ctx, boss);
  const st = freshState(finalDifficulty(inst));
  st.basePool = applyTierHealth(
    boss,
    tierPoolMult(inst, FINAL_DIFFICULTY[st.difficulty].healthMult),
  );
  st.baseSwing = applyTierSwing(boss, FINAL_DIFFICULTY[st.difficulty].swingMult);
  boss.smithHeartFinal = st;
  const s = scopeOf(ctx, inst, st, boss);
  watchZone(s, true);
  showState(s);
  finalSay(s, 'pull');
  return st;
}

/** One tick of the claim's Masterless Strength. */
export function tickFinalBoss(ctx: SimContext, inst: InstanceSlot): void {
  const boss = finalBoss(ctx, inst);
  if (!boss) return;
  const st0 = boss.smithHeartFinal ?? null;
  if (!living(boss)) {
    if (st0 && !st0.finished) finishFinal(ctx, inst, boss, st0);
    return;
  }
  // At rest: the tier's real pool on show from the start (tier_health.ts).
  if (!st0 && !fighting(boss))
    showTierHealth(boss, tierPoolMult(inst, FINAL_DIFFICULTY[finalDifficulty(inst)].healthMult));
  if (!fighting(boss)) {
    if (st0) {
      // The raid lies still on the Anvil: it says so.
      if (!st0.finished && anvilPlayers(ctx, inst).length === 0)
        finalSay(scopeOf(ctx, inst, st0, boss), 'wipe');
      resetFinal(ctx, inst, boss);
    }
    return;
  }
  const st = st0 ?? beginFinal(ctx, inst, boss);
  const s = scopeOf(ctx, inst, st, boss);
  const ph = st.phase;
  st.clock += DT;
  stepBar(s);
  if (ph.stage === 'fight') {
    ph.unboundGrace = Math.max(0, ph.unboundGrace - DT);
    followTank(s);
    watchZone(s, false);
    stepOverload(s);
    stepUnbound(s);
  } else stepStage(s);
  stepSwells(s);
  stepWhirls(s);
  stepEmbersAndPools(s);
  const live = ph.stage === 'fight' || ph.stage === 'final' || ph.stage === 'collapse';
  stepStarClocks(s, live);
  stepStarFloor(s, live);
  stepCracks(s);
  stepDrawn(s);
  stepOrbs(s);
  stepTremors(s);
  stepAnvil(s);
  stepAdds(s);
  stepCoals(s);
  stepRings(s);
  stepElements(s);
  watchFrontal(s);
  if (ph.stage === 'fight') runKit(s);
  else if (ph.stage === 'final') stepFinal(s);
  if (ph.stage === 'fight' || ph.stage === 'final') runAnvil(s);
  watchHidden(s);
  watchThresholds(s);
  holdThreshold(s);
  const frozen = rulesFrozen(s);
  if (frozen) holdShaken(s);
  showState(s, frozen);
  showPhase(s);
  showHidden(s);
  stepFinalVoice(s);
  // The feat watch: any raider's death in the fight breaks it.
  watchFeatDeaths(st, heartListeners(ctx, inst), (id) => ctx.entities.get(id));
  stepHardEnrage(
    { ctx, inst, bodies: [boss], players: s.players },
    hardEnrageOf(st),
    hardEnrageSeconds('final', st.difficulty),
  );
}

/** One tick of a stage that is not the quarter fight: the stride into the
 *  centre (then the call, or the final phase), the call, the final phase
 *  held in the centre. */
function stepStage(s: FinalScope): void {
  const ph = s.st.phase;
  if (ph.stage === 'leap' || ph.stage === 'finalLeap') {
    holdShielded(s);
    if (!stepStride(s)) return;
    if (ph.stage === 'leap') beginCall(s);
    else beginFinalPhase(s);
    return;
  }
  if (ph.stage === 'call') stepCall(s);
  else stepHidden(s);
}

// ---- dev ----------------------------------------------------------------------------------

/** The fight's scope for a dev command or a test (starting the fight state
 *  if none runs yet), or null when the claim holds no living boss. */
/** A dev move of the boss mid-fight: its bar (and the bar's footprint) is
 *  dropped first, so nothing holds it where it was. */
export function releaseBarForDev(ctx: SimContext, inst: InstanceSlot): void {
  const boss = finalBoss(ctx, inst);
  const st = boss?.smithHeartFinal;
  if (!boss || !st) return;
  const s = scopeOf(ctx, inst, st, boss);
  if (!st.bar) return;
  st.bar = null;
  st.boltTarget = null;
  st.elements.casting = null;
  clearFist(s);
  clearAnvil(s);
  clearCastIf(boss, FINAL_CASTS.fist, FINAL_CASTS.bolt, FINAL_CASTS.anvil, ELEMENT_CASTS.fusion);
}

/** A dev verb takes the bar in flight away to plant its own: the bar's own
 *  footprint and mark go with it (a Weight of the Anvil or a Basalt Fist
 *  left with no bar to land it would strand on the floor until the fight's
 *  end, its mark holding the polarity rounds off). Footprints already
 *  landed (the Molten Swells) run on. */
function dropBarForDev(s: FinalScope): void {
  const st = s.st;
  st.bar = null;
  st.gap = 0;
  st.boltTarget = null;
  if (st.elements.casting) {
    st.elements.casting = null;
    dropAura(s.boss, ELEMENT_AURAS.fusion);
  }
  if (st.fist) {
    dropFightObject(s.ctx, s.inst, st.fist.objectId);
    for (const id of st.fist.lanes) dropFightObject(s.ctx, s.inst, id);
    st.fist = null;
  }
  clearAnvil(s);
  clearCastIf(s.boss, FINAL_CASTS.fist, FINAL_CASTS.bolt, FINAL_CASTS.anvil, ELEMENT_CASTS.fusion);
}

export function finalScopeForDev(ctx: SimContext, inst: InstanceSlot): FinalScope | null {
  const boss = finalBoss(ctx, inst);
  if (!boss || !living(boss)) return null;
  const st = boss.smithHeartFinal ?? beginFinal(ctx, inst, boss);
  return scopeOf(ctx, inst, st, boss);
}

/** The boss whole, home and out of its fight. Returns the reply. */
export function resetFinalForDev(ctx: SimContext, inst: InstanceSlot): string {
  const boss = finalBoss(ctx, inst);
  if (!boss) return 'This run holds no Masterless Strength.';
  resetFinal(ctx, inst, boss);
  if (boss.dead)
    return 'The Masterless Strength has fallen in this run (/dev heart reset for a fresh one).';
  // The shared evade reset (health, auras, threat, pins, the pull's own
  // state), then straight home: its authored spot and facing.
  ctx.resetEvadingMob(boss);
  boss.aggroTargetId = null;
  boss.castingAbility = null;
  boss.castRemaining = 0;
  boss.castTotal = 0;
  clearThreat(boss);
  const h = finalHome(ctx, inst);
  boss.pos = { x: h.x, y: h.y, z: h.z };
  boss.prevPos = { ...boss.pos };
  boss.facing = h.facing;
  boss.prevFacing = h.facing;
  ctx.rebucket(boss);
  return 'The Masterless Strength stands whole again, home and out of its fight.';
}

const VEINS: readonly string[] = HEART_QUARTER_ORDER;

/** `/dev heart final <what>` for player `pid` once a fight runs: the reply
 *  line, or null for an unknown verb. */
export function finalDevMechanic(
  ctx: SimContext,
  inst: InstanceSlot,
  what: string,
  pid: number,
): string | null {
  const [verb, arg, arg2] = what.trim().split(/\s+/);
  const s = finalScopeForDev(ctx, inst);
  if (!s) return 'This run holds no living Masterless Strength.';
  const me = ctx.entities.get(pid) ?? null;
  const o = ctx.instanceOriginOf(inst);
  const here = me ? { x: me.pos.x - o.x, z: me.pos.z - o.z } : undefined;
  const st = s.st;
  const clearBar = () => dropBarForDev(s);
  switch (verb) {
    case 'fill': {
      const pct = arg2 !== undefined ? Number(arg2) : Number(arg);
      const which = arg2 !== undefined || Number.isNaN(Number(arg)) ? arg : 'all';
      const share = Number.isFinite(pct) ? Math.max(0, Math.min(100, pct)) / 100 : 0.95;
      const veins =
        which === 'all' || which === undefined ? VEINS : VEINS.filter((v) => v === which);
      if (veins.length === 0) return null;
      for (const v of veins) st.overload[v as keyof typeof st.overload] = share;
      return `Overload ${veins.join(', ')} set to ${Math.round(share * 100)}%.`;
    }
    case 'burst': {
      const v = st.zone === 'ring' ? 'heat' : st.zone;
      return `Overload Burst (${v}): ${burstBar(s, v).length} struck.`;
    }
    case 'shock':
      return `Vein Shock: ${veinShock(s).length} struck.`;
    case 'fist':
      clearBar();
      return startFist(s, here) ? 'Basalt Fist: it comes down where you stand in 3 s.' : null;
    case 'devil':
    case 'devils':
      return `${raiseDevils(s)} Dust Devils.`;
    case 'whirl':
    case 'whirls':
    case 'tornado':
      return `${raiseWhirls(s)} Fire Whirls rise.`;
    case 'wake': {
      const v = HEART_QUARTER_ORDER.find((x) => x === arg);
      if (!v) return null;
      return wakeStar(s, v)
        ? `The ${v} quarter's star wakes for the rest of the fight.`
        : `The ${v} quarter's star is already awake.`;
    }
    case 'star': {
      const v = HEART_QUARTER_ORDER.find((x) => x === arg);
      if (!v) return null;
      wakeStar(s, v);
      return `The ${v} star fires: ${fireStar(s, v)} laid.`;
    }
    case 'pillar':
    case 'pillars': {
      if (arg === 'here' && here) {
        if (
          !pillarSpotClear(here, st.stars.pillars, { x: s.boss.pos.x - o.x, z: s.boss.pos.z - o.z })
        )
          return 'No pillar can rise where you stand (too near the ring, the rim, the boss or a pillar).';
        return `Wake the Stone: ${raisePillars(s, here)} pillar rises where you stand in 2 s.`;
      }
      const n = Number(arg);
      let laid = 0;
      for (let k = 0; k < (Number.isFinite(n) && n > 0 ? Math.min(12, n) : 1); k++)
        laid += raisePillars(s);
      return `Wake the Stone: ${laid} pillars rise (${st.stars.pillars.length} standing).`;
    }
    case 'thrum':
      return `Stone Thrum: ${stoneThrum(s).length} struck.`;
    case 'charge': {
      let n = 0;
      for (const p of st.stars.pillars) {
        if (p.charged) continue;
        chargePillar(s, p);
        n++;
      }
      return `${n} pillars Storm-Charged (${st.stars.pillars.filter((p) => p.charged).length} in all).`;
    }
    case 'chargedpulse':
      return `Storm-Charged pulse: ${pulseCharged(s).length} struck.`;
    case 'shatter': {
      const all = [...st.stars.pillars];
      for (const p of all) shatterPillar(s, p);
      return `${all.length} pillars shatter.`;
    }
    case 'sky':
    case 'lightning':
      return skyVerb(s, arg, here);
    case 'blade':
    case 'blades': {
      const marks = arg === 'me' && me ? startBlades(s, me) : startBlades(s);
      return marks.length > 0
        ? `Crossing Blade: ${marks.length} lines (the first through ${marks[0].name}).`
        : 'A round of blades is already flying.';
    }
    case 'embers':
    case 'ember':
      return `Ember Mark on ${markEmbers(s).length} ranged players.`;
    case 'ice':
      return `Groaning Ice under ${crackIce(s).length} players.`;
    case 'bolt':
      clearBar();
      return startBolt(s) ? 'Leaping Bolt: 2 s.' : null;
    case 'drawn':
      return `Drawn Lightning on ${drawLightning(s).length} players.`;
    case 'orbs':
    case 'orb':
      return `${raiseOrbs(s)} Storm Orbs.`;
    case 'tremor':
    case 'tremors':
      return `Tremor Cracks under ${crackTremors(s).length} players.`;
    case 'anvil':
      clearBar();
      return startAnvil(s, here, me ?? undefined) ? 'Weight of the Anvil: 6 s, on you.' : null;
    case 'shell':
      return `Stone Shell on ${stoneShell(s).length} players.`;
    case 'fusion':
      // Its bar takes the boss's hands: the bar in flight goes first, its
      // footprint with it (Jose's playtest of 2026-11-20: an Anvil cut by the
      // fusion's bar was left on the floor with nothing to land it). `now`
      // plants no bar: whatever is in flight lands as it would.
      if (arg !== 'now' && arg2 !== 'now') clearBar();
      return elementsDev(s, verb, arg, arg2, me);
    case 'strike':
      // Sky Strike keeps `strike pillar|here`; a bare `strike [n]` is Elemental Strike.
      if (arg === 'pillar' || arg === 'here') return skyVerb(s, arg, here);
      return elementsDev(s, verb, arg, arg2, me);
    default:
      return elementsDev(s, verb, arg, arg2, me) ?? finalPhaseDev(s, verb, arg, me);
  }
}

/** Sky Strike's dev verb (`sky`, `sky here`, `sky pillar`). */
function skyVerb(s: FinalScope, arg: string | undefined, here?: { x: number; z: number }): string {
  if (arg === 'pillar' && here)
    return skyAtPillar(s, here)
      ? 'Sky Strike: one strike beside the pillar nearest you (Arcing Stone).'
      : 'No pillar stands.';
  return arg === 'here' && here
    ? `Sky Strike: ${skyVolley(s, here)} strike on you.`
    : `Sky Strike: ${skyVolley(s)} strikes.`;
}

/** The readout for `/dev heart final` (state at a glance). */
export function finalReadout(ctx: SimContext, inst: InstanceSlot): string {
  const boss = finalBoss(ctx, inst);
  if (!boss) return '[dev] This run holds no Masterless Strength.';
  const head = `[dev] The Masterless Strength (${finalDifficulty(inst)}): ${boss.dead ? 'dead' : `${Math.round((boss.hp / boss.maxHp) * 100)}%`}`;
  const st = boss.smithHeartFinal;
  if (!st) return `${head}; not fighting.`;
  const bars = HEART_QUARTER_ORDER.map((v) => `${v} ${Math.round(st.overload[v] * 100)}`).join(
    ', ',
  );
  const stars = st.stars.awake.map((v) => `${v} x${starPace({ st }, v)}`).join(', ');
  const charged = st.stars.pillars.filter((p) => p.charged).length;
  const pillars = `${st.stars.pillars.length} pillars (${charged} charged), ${st.stars.shattered} shattered, ${st.stars.thrums} thrums`;
  return `${head}; in ${st.zone} (base ${st.baseForm ?? 'none'}), stars ${stars || 'none'}, ${pillars}, shaken ${st.shakenLeft.toFixed(0)} s, unbound ${st.unbound}; Overload ${bars}; switches ${st.switches}, bursts ${st.bursts}; ${elementsReadout({ st })}; ${finalPhaseReadout(ctx, st)}.`;
}
