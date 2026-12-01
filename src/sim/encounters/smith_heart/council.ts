// The Hammer Council (docs/design/raid/smith_heart.md section 7.1): the
// Quarry's first boss is two stone beings sharing the Hammer's strength, the
// Guardian of the Hammer (the melee tank boss: Mountain's Wrath and Hammer's
// Weight, council_wrath.ts; Mountain's Rush, council_rush.ts) and the Seam
// Singer (the caster: Seam Bolt, the song and Resonance, council_song.ts;
// Wake the Stone and Falling Rock, council_stone.ts), fought round the
// quarry's pillars (council_pillars.ts). (The prototype's third member, the
// Slabwright, left in the two-boss rework: "two melee bosses" was redundant.)
//
//   One pull       the two share one authored pack: pulling one pulls both,
//                  and a member whose foe fell is put back on the fight with
//                  its sibling's hate while the other fights.
//   The entrance   before all of it, the first time the raid comes down
//                  into the Quarry: the Guardian tears itself out of the
//                  rock, the Singer out of her crystal, both held out of
//                  reach until the scene ends (council_intro.ts).
//   One wipe       the fight ends when no living member is fighting: a fallen
//                  member stands up whole at its place (no reward twice,
//                  Entity.regrown), the five columns stand whole again, the
//                  risen pillars, marks, rubble and stacks go.
//   One kill       complete only when both are dead: the Slab, the heart
//                  seal's Hammer vein and every credit wait on both
//                  (content/smith_heart.ts gate, seal.ts). The risen pillars
//                  sink back into the floor and the columns stand again.
//   Grieving Fury  when one falls, its soul flies to the survivor and lands
//                  3 s later (council_fury.ts): the survivor mends a share of
//                  its health, deals more damage (Memory of Stone), swings,
//                  casts and runs its clocks faster (Grieving Fury), and takes
//                  up the fallen one's kit at FULL strength (council_scope.ts
//                  jobHolder): the Guardian fallen, the Singer casts his very
//                  Wrath (and his Weight on Heroic); the Singer fallen, the
//                  Guardian casts her Wake the Stone and her song (and her
//                  bolt on Heroic). The two must fall together.
//
// Difficulty: the claim's (heroic: Resonance, the Wake and the Rush may overlap
// the Wrath, three Wake marks, the pillars pulse), with a dev switch for a run
// while the raid has no heroic tier of its own (setCouncilDevHeroic). Mythic, a
// prototype behind its own dev switch until the game has a mythic tier
// (setCouncilDevTier), is one more COUNCIL_DIFFICULTY row: stronger
// inheritances, the rock outliving the Singer, and Soul in the Stone
// (council_soul.ts: a fallen member's soul takes a pillar).
//
// Deterministic: every pick is hashed or ordered (roles, roster, entity ids);
// the only rng draws are damage rolls, in claim-player order. Every visible
// state rides existing entity fields (cast bars with their targets, the
// energy as the holder's resource, auras on the players and on the council,
// the pillar, rubble and rise-spot objects, `spellfx` cues), so the online
// client mirrors the whole fight with no wire or IWorld change.

import {
  beginSpiritBombRaidEncounter,
  resetSpiritBombRaidPull,
} from '../../combat/priest/spirit_bomb_raid';
import { instanceHalfWidthOf } from '../../instances/instance_footprint';
import type { InstanceSlot } from '../../sim';
import type { SimContext } from '../../sim_context';
import { addThreat, clearThreat } from '../../threat';
import { DT, type Entity } from '../../types';
import { regrowHead } from '../drowned_temple/hydra_regrowth';
import { claimBoss, dropAuraById } from '../sunken_bastion/claim';
import { payCover } from './council_cover';
import { carryWrathHold, startFloorMechanics } from './council_floor';
import { beginFury, clearFury, stepFury } from './council_fury';
import {
  COUNCIL_AURAS,
  COUNCIL_CASTS,
  COUNCIL_CUES,
  COUNCIL_DIFFICULTY,
  COUNCIL_ROLES,
  COUNCIL_TEMPLATES,
  type CouncilDifficulty,
  type CouncilRole,
  COUNCIL_TUNING as T,
} from './council_ids';
import {
  councilIntroJustSpoke,
  councilIntroReadout,
  replayCouncilIntro,
  spendCouncilIntro,
  stepCouncilIntro,
} from './council_intro';
import {
  clearRubble,
  ensurePillarWalls,
  pulsePillars,
  restorePillars,
  settlePillars,
  stepRubble,
} from './council_pillars';
import { stepRisenPulse } from './council_risen_pulse';
import { clearRush, landRush, startRush, stepCursed, stepRush } from './council_rush';
import {
  type CouncilScope,
  councilDodge,
  councilHaste,
  damageMult,
  holdPlantedAt,
  living,
  quarryPlayers,
} from './council_scope';
import {
  applyResonance,
  clearSong,
  clearSongBars,
  landBolt,
  landSong,
  songKicked,
  startBolt,
  startSong,
  stepResonance,
} from './council_song';
import {
  crumbleSouls,
  soulDevTrigger,
  soulReadout,
  stepSouls,
  syncSoulsToTier,
  takeSoul,
} from './council_soul';
import type { CouncilFightState } from './council_state';
import {
  clearStone,
  clearStoneBars,
  landRockBar,
  landWake,
  startRock,
  startWake,
  stepRises,
  stepRock,
} from './council_stone';
import { councilSay, sayFallen, stepCouncilVoice, watchCouncilSlain } from './council_voice';
import {
  clearWrathBars,
  fillEnergy,
  landWeight,
  landWrath,
  startWeight,
  startWrath,
  syncEnergyBars,
} from './council_wrath';
import { breakFeat, COUNCIL_FEAT_FALL_WINDOW, countFeat } from './feat_attempt';
import { settleSmithHeartFeat } from './feats';
import { clearHardEnrage, hardEnrageOf, stepHardEnrage } from './hard_enrage';
import { hardEnrageSeconds } from './hard_enrage_ids';
import { applyTierHealth, restoreTierHealth, showTierHealth, tierPoolMult } from './tier_health';
import { applyTierSwing, restoreTierSwing } from './tier_swing';
import { freshSlainWatch } from './voice_slain';

// ---- the dev difficulty switches ------------------------------------------------------

/** Claims a dev playtest switched to heroic or mythic (`/dev heart council
 *  heroic|mythic`), keyed by the claim's identity and its exit so a recycled
 *  slot never inherits it; one tier at a time (switching one on switches
 *  the other off). Dev-gated by its one caller (sim/dev/smith_heart_dev.ts). */
const devTier = new WeakMap<InstanceSlot, { exitId: number; tier: 'heroic' | 'mythic' }>();

export function setCouncilDevTier(
  inst: InstanceSlot,
  tier: 'heroic' | 'mythic',
  on: boolean,
): void {
  if (on && inst.exitId !== null) devTier.set(inst, { exitId: inst.exitId, tier });
  else if (devTier.get(inst)?.tier === tier) devTier.delete(inst);
}

export function setCouncilDevHeroic(inst: InstanceSlot, on: boolean): void {
  setCouncilDevTier(inst, 'heroic', on);
}

/** The council's difficulty in a claim. */
export function councilDifficulty(inst: InstanceSlot): CouncilDifficulty {
  const dev = inst.exitId !== null ? devTier.get(inst) : undefined;
  const tier = dev && dev.exitId === inst.exitId ? dev.tier : null;
  // Mythic exists only behind its dev switch (the game has no mythic tier).
  if (tier === 'mythic') return 'mythic';
  if (inst.difficulty === 'heroic') return 'heroic';
  return tier === 'heroic' ? 'heroic' : 'normal';
}

// ---- the bodies and the state -----------------------------------------------------------

export type CouncilBodies = Record<CouncilRole, Entity | null>;

/** The claim's two council members (dead or alive), or null when the claim
 *  holds neither. */
export function councilBodies(ctx: SimContext, inst: InstanceSlot): CouncilBodies | null {
  const b: CouncilBodies = {
    guardian: claimBoss(ctx, inst, COUNCIL_TEMPLATES.guardian),
    singer: claimBoss(ctx, inst, COUNCIL_TEMPLATES.singer),
  };
  return b.guardian || b.singer ? b : null;
}

/** The council's shared state when a fight runs (or ran to its end). */
export function councilState(bodies: CouncilBodies): CouncilFightState | null {
  for (const r of COUNCIL_ROLES) {
    const st = bodies[r]?.smithHeartFight;
    if (st) return st;
  }
  return null;
}

/** In its fight: pulled, alive, not walking home (a momentary target loss,
 *  the tank falling, still counts). */
function fighting(e: Entity | null): boolean {
  return (
    living(e) &&
    e.inCombat &&
    e.aiState !== 'evade' &&
    (e.aiState === 'chase' || e.aiState === 'attack')
  );
}

function freshState(difficulty: CouncilDifficulty): CouncilFightState {
  return {
    kind: 'council',
    difficulty,
    finished: false,
    clock: 0,
    energy: 0,
    wraths: 0,
    weightTimer: T.weightFirst,
    rushTimer: T.rushFirst,
    rush: null,
    cursed: null,
    collapse: null,
    wakeTimer: T.wakeFirst,
    rockTimer: T.rockFirst,
    boltTimer: T.boltFirst,
    songTimer: T.songFirst,
    songDue: null,
    pulseTimer: T.pulseEvery,
    risenPulseTimer: T.risenPulseFirst,
    quiet: 0,
    bars: {},
    gaps: { guardian: 0, singer: 0 },
    kickable: null,
    wakeMarks: [],
    rock: null,
    resonance: [],
    rubble: [],
    fallen: [],
    fury: null,
    lines: [],
    said: {},
    slain: freshSlainWatch(),
    casts: 0,
    souls: [],
    soulsSpent: [],
    lastFloorAt: null,
    floorHeld: {},
    coverOwed: false,
    coverKicked: false,
    coverHeld: 0,
  };
}

function scopeOf(
  ctx: SimContext,
  inst: InstanceSlot,
  st: CouncilFightState,
  bodies: CouncilBodies,
): CouncilScope {
  return {
    ctx,
    inst,
    st,
    bodies,
    players: quarryPlayers(ctx, inst),
    rules: COUNCIL_DIFFICULTY[st.difficulty],
  };
}

// ---- Grieving Fury ------------------------------------------------------------------------

/** A member fell this tick: its soul sets out for the survivor (it lands and
 *  wakes the fury in council_fury.ts stepFury). */
function noteFallen(s: CouncilScope, role: CouncilRole, dead: Entity): void {
  s.st.fallen.push(role);
  s.st.firstFallAt ??= s.st.clock;
  // Its own bars go with it (a kickable one too).
  const bar = s.st.bars[role];
  delete s.st.bars[role];
  if (bar && s.st.kickable === bar.castId) s.st.kickable = null;
  const survivor = COUNCIL_ROLES.map((r) => s.bodies[r]).find(living);
  // The Rush dies with the Guardian; his energy waits for the Singer where he
  // left it (she takes it up when his soul reaches her).
  if (role === 'guardian') clearRush(s);
  if (survivor) beginFury(s, role, dead);
  // Mythic: its soul takes the most intact pillar (council_soul.ts).
  const soul = survivor && s.rules.soulInTheStone ? takeSoul(s, role, dead) !== null : false;
  if (survivor) sayFallen(s, role, soul);
}

// ---- the bars -----------------------------------------------------------------------------

function landBar(s: CouncilScope, role: CouncilRole, body: Entity): void {
  const bar = s.st.bars[role];
  if (!bar) return;
  delete s.st.bars[role];
  s.st.gaps[role] = T.barGap;
  if (s.st.kickable === bar.castId) s.st.kickable = null;
  switch (bar.castId) {
    case COUNCIL_CASTS.wrath:
      landWrath(s, body);
      carryWrathHold(s.st, s.rules.enrageAfterWraths, councilHaste(s));
      return;
    case COUNCIL_CASTS.weight:
      landWeight(s, body, bar.targetId);
      return;
    case COUNCIL_CASTS.rush:
      landRush(s, body, bar.targetId);
      return;
    case COUNCIL_CASTS.wake:
      landWake(s, body);
      payCover(s.st, false);
      return;
    case COUNCIL_CASTS.rock:
      landRockBar(s, body);
      return;
    case COUNCIL_CASTS.bolt:
      landBolt(s, body, bar.targetId);
      return;
    case COUNCIL_CASTS.song:
      landSong(s, body);
      return;
  }
}

/** Every running bar: planted, counting down, landing; a cut kickable bar is
 *  a kick. */
function stepBars(s: CouncilScope): void {
  for (const role of COUNCIL_ROLES) {
    const b = s.bodies[role];
    const bar = s.st.bars[role];
    s.st.gaps[role] = Math.max(0, s.st.gaps[role] - DT);
    if (!bar || !living(b)) continue;
    if (b.castingAbility !== bar.castId) {
      // Cut: between two passes only a player interrupt clears a council bar.
      delete s.st.bars[role];
      s.st.gaps[role] = T.barGap;
      // A kick, unless the bar went with an evade (the leash clears it).
      if (s.st.kickable === bar.castId) {
        s.st.kickable = null;
        if (b.aiState !== 'evade') {
          songKicked(s, b, bar.castId);
          // A kicked Wake pays the next Wrath's cover: the raid's choice.
          if (bar.castId === COUNCIL_CASTS.wake) payCover(s.st, true);
        }
      }
      continue;
    }
    holdPlantedAt(s.ctx, b, bar.at);
    b.swingTimer = Math.max(b.swingTimer, 0.6);
    if (bar.targetId !== null) {
      const t = s.ctx.entities.get(bar.targetId);
      if (t && !t.dead) b.facing = Math.atan2(t.pos.x - b.pos.x, t.pos.z - b.pos.z);
    }
    b.castRemaining = Math.max(0, b.castRemaining - DT);
    if (b.castRemaining > 1e-9) continue;
    b.castingAbility = null;
    b.castRemaining = 0;
    b.castTotal = 0;
    b.castTargetId = null;
    landBar(s, role, b);
  }
}

/** Begin whatever each member has due, the most dangerous first. */
function startBars(s: CouncilScope): void {
  const st = s.st;
  // Grieving Fury runs every clock faster.
  const dt = DT * councilHaste(s);
  st.weightTimer -= dt;
  st.wakeTimer -= dt;
  st.rockTimer -= dt;
  st.rushTimer -= dt;
  st.boltTimer -= dt;
  st.songTimer -= dt;
  if (st.songDue !== null) st.songDue -= dt;
  // An owed song that could not start soon after its Wrath is dropped (sung
  // late it would run into the next one).
  if (st.songDue !== null && st.songDue < -T.songLateDrop) st.songDue = null;
  st.quiet = Math.max(0, st.quiet - DT);
  // The floor mechanics first, the Wrath at their head, one per floor gap
  // (council_floor.ts: the Wrath, the Echo, Wake the Stone, the Rush, the
  // rock).
  startFloorMechanics(s);
  // The song next: on normal it is owed only just after a Wrath.
  startSong(s);
  if (st.weightTimer <= 0) startWeight(s);
  if (st.boltTimer <= 0) startBolt(s);
}

// ---- keeping the two together ---------------------------------------------------------

/** A living member out of the fight while a sibling fights (its foe fell, or
 *  the pack pull missed it) joins it again on the sibling's foe and hate. */
function keepTogether(s: CouncilScope): void {
  const lead = COUNCIL_ROLES.map((r) => s.bodies[r]).find(
    (b): b is Entity => b !== null && fighting(b) && b.aggroTargetId !== null,
  );
  if (!lead || lead.aggroTargetId === null) return;
  const foe = s.ctx.entities.get(lead.aggroTargetId);
  if (!foe || foe.dead) return;
  for (const r of COUNCIL_ROLES) {
    const b = s.bodies[r];
    // A member walking home keeps its leash; once home and idle it rejoins.
    if (!living(b) || b === lead || fighting(b) || b.aiState === 'evade') continue;
    b.aiState = 'chase';
    b.aggroTargetId = foe.id;
    b.inCombat = true;
    b.leashAnchor ??= { ...b.pos };
    for (const [id, amount] of lead.threat) if (!b.threat.has(id)) addThreat(b, id, amount * 0.5);
    addThreat(b, foe.id, 1);
  }
}

// ---- the start, the reset, the end ------------------------------------------------------

function attach(bodies: CouncilBodies, st: CouncilFightState | undefined): void {
  for (const r of COUNCIL_ROLES) {
    const b = bodies[r];
    if (b) b.smithHeartFight = st;
  }
}

function clearBars(bodies: CouncilBodies): void {
  for (const r of COUNCIL_ROLES) {
    const b = bodies[r];
    if (!b) continue;
    clearWrathBars(b);
    clearStoneBars(b);
    clearSongBars(b);
  }
}

/** Lift Hammer's Weight off this claim's players (never another claim's). */
function dropClaimWeight(ctx: SimContext, inst: InstanceSlot): void {
  const o = ctx.instanceOriginOf(inst);
  // The claim's one shape in x (instances/instance_footprint.ts).
  const half = instanceHalfWidthOf(inst.dungeonId);
  for (const meta of ctx.players.values()) {
    const p = ctx.entities.get(meta.entityId);
    if (!p || Math.abs(p.pos.x - o.x) >= half || Math.abs(p.pos.z - o.z) >= 250) continue;
    dropAuraById(p, COUNCIL_AURAS.weight);
  }
}

/** The fight ended without the kill: everything stands as it was. */
function resetCouncil(ctx: SimContext, inst: InstanceSlot, bodies: CouncilBodies): void {
  const st = councilState(bodies);
  if (st) {
    const s = scopeOf(ctx, inst, st, bodies);
    clearStone(s);
    clearSong(s);
    clearRush(s);
    clearFury(s);
    clearRubble(ctx, inst, st);
    // The tank keeps no Weight past the fight.
    dropClaimWeight(ctx, inst);
  }
  clearBars(bodies);
  const anyAlive = COUNCIL_ROLES.some((r) => living(bodies[r]));
  for (const r of COUNCIL_ROLES) {
    const b = bodies[r];
    if (!b) continue;
    dropAuraById(b, COUNCIL_AURAS.memory);
    dropAuraById(b, COUNCIL_AURAS.fury);
    // The Rush's reel (its stun, the extra damage) never outlives the fight.
    dropAuraById(b, COUNCIL_AURAS.rushStunned);
    dropAuraById(b, COUNCIL_AURAS.rushExposed);
    clearHardEnrage(b);
    if (b.dead && anyAlive) regrowHead(ctx, b, 1);
    restoreTierHealth(b, st?.basePools?.[r]);
    restoreTierSwing(b, st?.baseSwings?.[r]);
    b.resource = 0;
    // The next attempt is a fresh pull for the Spirit Bomb guard.
    resetSpiritBombRaidPull(b);
  }
  attach(bodies, undefined);
  restorePillars(ctx, inst);
}

/** Both are down: the end is resolved once; the risen stone sinks. */
function finishCouncil(
  ctx: SimContext,
  inst: InstanceSlot,
  bodies: CouncilBodies,
  st: CouncilFightState,
): void {
  // The feat asks both to fall together: the last within the window of the first.
  if (st.firstFallAt !== undefined && st.clock - st.firstFallAt > COUNCIL_FEAT_FALL_WINDOW + 1e-9)
    breakFeat(st);
  st.finished = true;
  settleSmithHeartFeat(ctx, inst, { encounter: 'hammer_council', st });
  const s = scopeOf(ctx, inst, st, bodies);
  // The last to fall says its last line.
  const last = COUNCIL_ROLES.find((r) => !st.fallen.includes(r));
  if (last) councilSay(s, last, 'defeat');
  // Every soul pillar crumbles with the council.
  crumbleSouls(s);
  clearStone(s);
  clearSong(s);
  clearRush(s);
  clearRubble(ctx, inst, st);
  clearBars(bodies);
  dropClaimWeight(ctx, inst);
  settlePillars(ctx, inst);
  for (const r of COUNCIL_ROLES) {
    const b = bodies[r];
    if (b) b.resource = 0;
    clearHardEnrage(b);
  }
}

/** The pull's war cry (the team's playtest of 2026-11-25: "the Hammers have
 *  no entrance" on every pull after the first): each living member's cue,
 *  the renderer's short beat (render/smith_heart_fx/council_pull_fx.ts). A
 *  look only: nothing is held, the fight runs from this very tick. */
function cryPull(ctx: SimContext, bodies: CouncilBodies): void {
  for (const r of COUNCIL_ROLES) {
    const b = bodies[r];
    if (!living(b)) continue;
    ctx.emit({
      type: 'spellfx',
      sourceId: b.id,
      targetId: b.id,
      school: 'physical',
      fx: 'nova',
      ability: COUNCIL_CUES.pull,
    });
  }
}

/** The fight starts: one state for both, the energy empty. */
function beginCouncil(
  ctx: SimContext,
  inst: InstanceSlot,
  bodies: CouncilBodies,
): CouncilFightState {
  // One attempt for both members: a bank charged outside the fight is spent
  // here, before any preloaded cast resolves (combat/priest/spirit_bomb_raid.ts).
  beginSpiritBombRaidEncounter(
    ctx,
    COUNCIL_ROLES.map((r) => bodies[r]),
  );
  const st = freshState(councilDifficulty(inst));
  const mult = tierPoolMult(inst, COUNCIL_DIFFICULTY[st.difficulty].healthMult);
  const swing = COUNCIL_DIFFICULTY[st.difficulty].swingMult;
  st.basePools = {};
  st.baseSwings = {};
  for (const r of COUNCIL_ROLES) {
    const b = bodies[r];
    if (!b) continue;
    st.basePools[r] = applyTierHealth(b, mult);
    st.baseSwings[r] = applyTierSwing(b, swing);
  }
  // A member already down when the pull began (a dev kill) has fallen, and
  // its soul is already in the survivor (no heal: it fell before the pull).
  for (const r of COUNCIL_ROLES) if (bodies[r] && !living(bodies[r])) st.fallen.push(r);
  if (st.fallen.length > 0) st.firstFallAt = 0;
  const fallen = st.fallen.length === 1 ? st.fallen[0] : null;
  const dead = fallen ? bodies[fallen] : null;
  if (fallen && dead) {
    const fury = beginFury(scopeOf(ctx, inst, st, bodies), fallen, dead);
    if (fury) {
      fury.arriveIn = 0;
      fury.heals = false;
    }
  }
  // Straight after the entrance a pull line it has just said would repeat,
  // and its war cry (the pull beat) would only repeat the scene's end.
  let quiet = false;
  for (const r of COUNCIL_ROLES)
    if (councilIntroJustSpoke(ctx, bodies, r)) {
      st.said[`${r}_pull`] = 0;
      quiet = true;
    }
  attach(bodies, st);
  if (!quiet) cryPull(ctx, bodies);
  return st;
}

/** One tick of the claim's Hammer Council. */
export function tickHammerCouncil(ctx: SimContext, inst: InstanceSlot): void {
  const bodies = councilBodies(ctx, inst);
  if (!bodies) return;
  ensurePillarWalls(ctx, inst);
  const st0 = councilState(bodies);
  const alive = COUNCIL_ROLES.filter((r) => living(bodies[r]));
  if (alive.length === 0) {
    // Both down before the quarry woke (a dev kill): nothing left asleep.
    spendCouncilIntro(ctx, bodies);
    if (st0 && !st0.finished) finishCouncil(ctx, inst, bodies, st0);
    return;
  }
  const engaged = alive.some((r) => fighting(bodies[r]));
  // At rest: the tier's real pools on show from the start (tier_health.ts).
  if (!st0 && !engaged) {
    const mult = tierPoolMult(inst, COUNCIL_DIFFICULTY[councilDifficulty(inst)].healthMult);
    for (const r of alive) {
      const b = bodies[r];
      if (b) showTierHealth(b, mult);
    }
  }
  // The entrance holds both out of reach until the scene ends.
  if (stepCouncilIntro(ctx, inst, bodies, engaged)) return;
  if (!engaged) {
    if (st0) {
      // The raid lies dead on the floor: a survivor says so.
      if (!st0.finished && quarryPlayers(ctx, inst).length === 0) {
        const speaker = alive[0];
        if (speaker) councilSay(scopeOf(ctx, inst, st0, bodies), speaker, 'wipe');
      }
      resetCouncil(ctx, inst, bodies);
    }
    return;
  }
  const st = st0 ?? beginCouncil(ctx, inst, bodies);
  const s = scopeOf(ctx, inst, st, bodies);
  st.clock += DT;
  keepTogether(s);
  // The fallen, in the order they fell this pull.
  for (const r of COUNCIL_ROLES) {
    const b = bodies[r];
    if (b && !living(b) && !st.fallen.includes(r)) noteFallen(s, r, b);
  }
  stepFury(s);
  stepCouncilVoice(s);
  watchCouncilSlain(s);
  stepBars(s);
  // The feat watch: a landed Rush either shatters the cursed pillar or breaks the feat
  // (a Rush that strikes anyone on its way breaks it too, council_rush.ts).
  const rush = stepRush(s);
  if (rush === 'cursed') countFeat(st);
  else if (rush) breakFeat(st);
  stepCursed(s);
  fillEnergy(s);
  syncEnergyBars(s);
  stepRises(s);
  stepRock(s);
  stepResonance(s);
  stepSouls(s);
  stepRisenPulse(s);
  const source = COUNCIL_ROLES.map((r) => bodies[r]).find(living);
  if (source) {
    stepRubble(ctx, inst, st, source, s.players, damageMult(s, source), councilDodge(s, source));
    if (s.rules.pillarPulse) {
      st.pulseTimer -= DT;
      if (st.pulseTimer <= 1e-9) {
        st.pulseTimer += T.pulseEvery;
        pulsePillars(ctx, inst, source, s.players, damageMult(s, source), councilDodge(s, source));
      }
    }
  }
  startBars(s);
  stepHardEnrage(
    { ctx, inst, bodies: COUNCIL_ROLES.map((r) => bodies[r]), players: s.players },
    hardEnrageOf(st),
    hardEnrageSeconds('council', st.difficulty),
  );
}

// ---- dev ------------------------------------------------------------------------------------

/** The council's fight scope for a dev command or a test (starting the fight
 *  state if none runs yet, the entrance spent), or null when the claim holds
 *  no council. */
export function councilScopeForDev(ctx: SimContext, inst: InstanceSlot): CouncilScope | null {
  const bodies = councilBodies(ctx, inst);
  if (!bodies) return null;
  // A mechanic forced from the dev line starts the fight: no entrance left.
  spendCouncilIntro(ctx, bodies);
  const st = councilState(bodies) ?? beginCouncil(ctx, inst, bodies);
  return scopeOf(ctx, inst, st, bodies);
}

/** `/dev heart council <what>`: the reply line, or null for an unknown verb. */
export function councilDevTrigger(
  ctx: SimContext,
  inst: InstanceSlot,
  what: string,
): string | null {
  const [verb, arg] = what.trim().split(/\s+/);
  if (verb === 'reset' || verb === 'intro') {
    const bodies = councilBodies(ctx, inst);
    if (!bodies) return 'This run holds no council.';
    resetCouncil(ctx, inst, bodies);
    // Out of the fight and home, whole: the next pull is a fresh one.
    for (const r of COUNCIL_ROLES) {
      const b = bodies[r];
      if (!b) continue;
      if (b.dead) regrowHead(ctx, b, 1);
      b.hp = b.maxHp;
      b.aiState = 'idle';
      b.inCombat = false;
      b.aggroTargetId = null;
      clearThreat(b);
      b.pos = { ...b.spawnPos, y: ctx.groundPos(b.spawnPos.x, b.spawnPos.z).y };
      b.prevPos = { ...b.pos };
      ctx.rebucket(b);
    }
    if (verb === 'intro') {
      replayCouncilIntro(bodies);
      return 'The Hammer Council sleeps again in the rock and the crystal; the quarry wakes as the raid comes down.';
    }
    return 'The Hammer Council stands whole again, the five columns with it.';
  }
  if (verb === 'hp') {
    // `/dev heart council hp <guardian|singer|both> <pct>`: set a member's
    // health (to try a near-together kill and Grieving Fury's window).
    const [, who, pctArg] = what.trim().split(/\s+/);
    const pct = Number(pctArg);
    const bodies = councilBodies(ctx, inst);
    if (!bodies) return 'This run holds no council.';
    if (!Number.isFinite(pct) || pct <= 0 || pct > 100)
      return 'Name a member and a share: /dev heart council hp both 5.';
    const roles = who === 'both' ? COUNCIL_ROLES : COUNCIL_ROLES.filter((r) => r === who);
    if (roles.length === 0) return 'Name guardian, singer or both.';
    for (const r of roles) {
      const b = bodies[r];
      if (living(b)) b.hp = Math.max(1, Math.round((b.maxHp * pct) / 100));
    }
    return `Health set to ${pct}% (${roles.join(', ')}).`;
  }
  if (verb === 'heroic' || verb === 'mythic') {
    const on = arg !== 'off';
    setCouncilDevTier(inst, verb, on);
    const bodies = councilBodies(ctx, inst);
    const live = bodies ? councilState(bodies) : null;
    if (bodies && live && !live.finished) {
      // A fight in progress takes the new tier whole (council_soul.ts):
      // off mythic every soul leaves its pillar, onto it every fallen
      // member's soul takes one, as if it had fallen on mythic.
      live.difficulty = councilDifficulty(inst);
      syncSoulsToTier(scopeOf(ctx, inst, live, bodies));
    } else if (live) live.difficulty = councilDifficulty(inst);
    return on
      ? `The council fights on ${verb} for this run.`
      : `The council fights on ${councilDifficulty(inst)}.`;
  }
  const s = councilScopeForDev(ctx, inst);
  if (!s) return 'This run holds no council.';
  const cut = (role: CouncilRole) => {
    const b = s.bodies[role];
    if (!b || !s.st.bars[role]) return;
    clearBars({ ...s.bodies, [role]: b } as CouncilBodies);
    delete s.st.bars[role];
    s.st.gaps[role] = 0;
  };
  if (verb === 'energy') {
    const n = Number(arg);
    if (!Number.isFinite(n)) return 'Name an amount: /dev heart council energy 95.';
    s.st.energy = Math.max(0, Math.min(T.energyMax, n));
    syncEnergyBars(s);
    return `Energy set to ${Math.round(s.st.energy)}.`;
  }
  if (verb === 'wrath') {
    s.st.energy = T.energyMax;
    for (const r of COUNCIL_ROLES) {
      cut(r);
      s.st.gaps[r] = 0;
    }
    return startWrath(s) ? "Mountain's Wrath." : 'No council member can cast it.';
  }
  if (verb === 'weight') {
    cut('guardian');
    return startWeight(s) ? "Hammer's Weight." : 'The Guardian has no tank, or has fallen.';
  }
  if (verb === 'wake') {
    for (const r of COUNCIL_ROLES) cut(r);
    return startWake(s) ? 'Wake the Stone.' : 'No pillar can rise (the cap, or nobody holds it).';
  }
  if (verb === 'rock') {
    for (const r of COUNCIL_ROLES) cut(r);
    s.st.rock = null;
    return startRock(s) ? 'Falling Rock.' : 'Nobody can drop the rock (fallen or busy).';
  }
  if (verb === 'rush') {
    cut('guardian');
    s.st.rush = null;
    return startRush(s)
      ? "Mountain's Rush."
      : 'The Guardian has fallen, or nobody but a tank stands on the floor.';
  }
  if (verb === 'bolt') {
    cut('singer');
    s.st.quiet = 0;
    return startBolt(s) ? 'Seam Bolt.' : "Nobody in the Singer's sight.";
  }
  if (verb === 'song') {
    for (const r of COUNCIL_ROLES) cut(r);
    s.st.quiet = 0;
    return startSong(s, true) ? 'Song of the Seam.' : 'Nobody can sing it.';
  }
  const soulReply = soulDevTrigger(s, verb, arg);
  if (soulReply !== null) return soulReply;
  if (verb === 'resonance') {
    const holder = COUNCIL_ROLES.map((r) => s.bodies[r]).find(living);
    if (!holder) return 'The council has fallen.';
    const n = applyResonance(s, holder, Number(arg) > 0 ? Number(arg) : T.songMarks).length;
    return `Resonance on ${n}.`;
  }
  return null;
}

/** The council's readout for `/dev heart council` (state at a glance). */
export function councilReadout(ctx: SimContext, inst: InstanceSlot): string {
  const bodies = councilBodies(ctx, inst);
  if (!bodies) return '[dev] This run holds no council.';
  const st = councilState(bodies);
  const part = (r: CouncilRole) => {
    const b = bodies[r];
    if (!b) return `${r} missing`;
    return `${r} ${b.dead ? 'dead' : `${Math.round((b.hp / b.maxHp) * 100)}%`}`;
  };
  const head = `[dev] Council (${councilDifficulty(inst)}): ${COUNCIL_ROLES.map(part).join(', ')}`;
  if (!st) return `${head}; not fighting (${councilIntroReadout(bodies)}).`;
  const souls = st.souls.length > 0 ? `, souls ${soulReadout({ ctx, inst, st })}` : '';
  const f = st.fury;
  const fury = f
    ? f.arrived
      ? `, ${f.survivor} in Grieving Fury (healed ${f.healed})`
      : `, ${f.fallen}'s soul lands on the ${f.survivor} in ${f.arriveIn.toFixed(1)} s`
    : '';
  return `${head}; energy ${Math.round(st.energy)}, wraths ${st.wraths}, fallen ${st.fallen.join(' > ') || 'none'}${fury}${souls}.`;
}
