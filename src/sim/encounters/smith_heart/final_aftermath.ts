// The Smith's Heart's aftermath (docs/design/raid/smith_heart.md section
// 7.7): once the Masterless Strength's death cinematic has played
// (final_death_rite.ts DEATH_RITE_SECONDS), Captain Thessaly comes into the
// Heart the way the raid did, from the Arrival Terrace over the Heart Bridge
// (never through the exit portal), walks to its stone husk, kneels by it and
// says her six lines (final_aftermath_lines.ts) while the raid is free to
// move; then she stays by the husk with the raid's hook onward
// (content/smith_heart_aftermath.ts: the heart fled north, the Vigil must
// hear it).
//
//   waiting   from the fall (or a dev replay of it) until the scene ends:
//             nobody, so she never stands in a shot of the cinematic
//   walking   spawned on the terrace at the portal's landing (the Breath
//             fight's Thessaly leaving the claim the same tick: one
//             Thessaly), her quest held (quests/quest_offer_hold.ts: no '!',
//             no accept), she walks the bridge and the Anvil to a spot clear
//             of the husk's whole footprint
//   speaking  she kneels, then her lines on their beats (AFTERMATH_LINE_AT,
//             each after the clip before it has played); she turns to the
//             raid for the last two
//   settled   her sixth line said, she stays, offering her quest
//
// Her sword and shield stay sheathed on her back throughout (the Z-key
// sheathe's own `weaponStowed` bit).
//
// Only the REAL fall begins it (final.ts finishFinal, through
// beginDeathRite): Mythic's false death at 1 percent (final_hidden.ts, the
// kneel and the rebirth) is no fall and never wakes it. Once a claim; a dev
// replay of the cinematic (`/dev heart cinematic`) plays it again, and only
// over the corpse (a replay on the living body brings nobody). A body that
// falls outside its fight (a dev kill: no rite, but every client in the Heart
// still plays the cinematic on the death it sees) begins the same scene from
// the tick the sim first finds it dead with nobody by it. A raid arriving
// later finds her by the husk: she stays for the claim's life.
//
// She is a friendly NPC in the claim's npcIds (spawned here, freed with the
// claim): never attacked, no collision, no threat. Zero rng, no clock but
// the claim's; positions are written directly on the floor's heights.

import { SMITH_HEART_AFTERMATH_NPC } from '../../content/smith_heart_aftermath';
import { HEART_ARRIVAL, HEART_ROOM, HEART_TERRACE } from '../../content/smith_heart_layout';
import { NPCS } from '../../data';
import { stepAlongPath } from '../../dungeon_guide/follow';
import { createNpc } from '../../entity';
import { holdQuestOffers, releaseQuestOffers } from '../../quests/quest_offer_hold';
import type { InstanceSlot } from '../../sim';
import type { SimContext } from '../../sim_context';
import { angleTo, DT, type Entity, type Vec3 } from '../../types';
import { thessalyOf } from './breath_gale';
import { AFTERMATH_LINES, type AftermathMoment, aftermathLineKey } from './final_aftermath_lines';
import { FINAL_BODY_RADIUS } from './final_ids';
import { heartListeners } from './final_scope';

/** Seconds after the fall she steps onto the terrace: the cinematic's whole
 *  length (final_death_rite.ts DEATH_RITE_SECONDS, the renderer's DEATH_END
 *  plus the client's slack; pinned equal by tests/smith_heart_aftermath.test.ts
 *  and kept a literal here, as the rite begins this scene), so no shot of the
 *  scene ever holds her. */
export const AFTERMATH_ENTER_AT = 31;
/** Her walk (yards a second): an unhurried walk, under the run gait. */
export const AFTERMATH_WALK_SPEED = 3.4;
/** The husk's real footprint: the farthest its kneeling stone body reaches
 *  over the floor below head height (6 yd), on any bearing from its centre,
 *  measured off the rendered corpse after the cinematic (every vertex of the
 *  skinned mesh at its template scale; 9.9 yd on its widest side, 4.6 on
 *  her side of it, but its arm and knee rocks reach past 7 a few degrees
 *  off her line). The body's sim radius (FINAL_BODY_RADIUS) is half of it:
 *  she stopped at 7.5 and brushed its rocks. */
export const AFTERMATH_HUSK_FOOTPRINT = 9.9;
/** How far short of the husk's centre she stops: past its whole footprint on
 *  every bearing with three yards to spare, so no camera angle sets her
 *  against its rocks (about 7 yd clear of the nearest stone on her line; at
 *  11 yd its knee and fist still read against her from the raid's side). */
export const AFTERMATH_STAND_OFF = FINAL_BODY_RADIUS + 8;
/** How long her kneel by the husk shows. */
export const AFTERMATH_KNEEL_SECONDS = 4;

/** Seconds after she reaches the husk each line is said: a beat to kneel,
 *  then each line once the clip before it has played (the clips run 5.3,
 *  10.3, 10.8, 4.5, 11.2 and 3.8 s; tests/smith_heart_aftermath.test.ts
 *  holds every gap to its clip), a longer breath before the worry turns to
 *  what comes next. `face` turns her from the husk to the raid. */
export const AFTERMATH_LINE_AT: readonly {
  at: number;
  moment: AftermathMoment;
  face?: 'raid';
  emote?: 'bow';
}[] = [
  { at: 3.0, moment: 'aftermath_standDown' },
  { at: 9.4, moment: 'aftermath_generations' },
  { at: 20.8, moment: 'aftermath_promise', emote: 'bow' },
  { at: 33.1, moment: 'aftermath_seal' },
  { at: 38.8, moment: 'aftermath_north', face: 'raid' },
  { at: 51.4, moment: 'aftermath_rest', face: 'raid' },
];

/** The Heart Bridge's walk, instance-local: the portal's landing on the
 *  terrace, then the bridge's far end a few yards onto the Anvil. */
const TERRACE_TO_ROOM = (() => {
  const dx = HEART_ROOM.x - HEART_TERRACE.x;
  const dz = HEART_ROOM.z - HEART_TERRACE.z;
  const l = Math.hypot(dx, dz);
  return { x: dx / l, z: dz / l, length: l };
})();
const BRIDGE_FOOT = { x: HEART_ARRIVAL.x, z: HEART_ARRIVAL.z };
/** The Anvil's rim lies HEART_ROOM.r from its centre; the bridge lands there. */
const BRIDGE_LANDING = {
  x: HEART_TERRACE.x + TERRACE_TO_ROOM.x * (TERRACE_TO_ROOM.length - HEART_ROOM.r + 2),
  z: HEART_TERRACE.z + TERRACE_TO_ROOM.z * (TERRACE_TO_ROOM.length - HEART_ROOM.r + 2),
};

/** Where she stands by a husk at instance-local (hx, hz): on the line from
 *  the bridge's landing, AFTERMATH_STAND_OFF short of it (the landing itself
 *  for a husk lying at the bridge). Instance-local; pure. */
export function aftermathStandSpot(hx: number, hz: number): { x: number; z: number } {
  const dx = hx - BRIDGE_LANDING.x;
  const dz = hz - BRIDGE_LANDING.z;
  const d = Math.hypot(dx, dz);
  if (d <= AFTERMATH_STAND_OFF + 1) return { ...BRIDGE_LANDING };
  const k = (d - AFTERMATH_STAND_OFF) / d;
  return { x: BRIDGE_LANDING.x + dx * k, z: BRIDGE_LANDING.z + dz * k };
}

/** Her walk to a husk at instance-local (hx, hz): the terrace, the bridge's
 *  landing, her spot. Instance-local; pure. */
export function aftermathPath(hx: number, hz: number): { x: number; z: number }[] {
  return [{ ...BRIDGE_FOOT }, { ...BRIDGE_LANDING }, aftermathStandSpot(hx, hz)];
}

type Stage = 'waiting' | 'walking' | 'speaking' | 'settled';

interface Scene {
  exitId: number | null;
  /** Claim time of the fall. */
  from: number;
  stage: Stage;
  npcId: number | null;
  /** World path and the next point. */
  path: Vec3[];
  index: number;
  /** The husk's world spot she faces. */
  husk: { x: number; z: number };
  arrivedAt: number;
  next: number;
}

const scenes = new WeakMap<InstanceSlot, Scene>();
/** The claim (its exit id) whose scene has already brought her in: if she is
 *  ever gone again while the husk lies there, she comes back silent. */
const played = new WeakMap<InstanceSlot, number | null>();

/** Thessaly by the husk in this claim, or null. */
export function aftermathNpcOf(ctx: SimContext, inst: InstanceSlot): Entity | null {
  for (const id of inst.npcIds) {
    const e = ctx.entities.get(id);
    if (e && e.templateId === SMITH_HEART_AFTERMATH_NPC) return e;
  }
  return null;
}

/** Where the claim's scene stands (null: none running or settled). */
export function aftermathStage(inst: InstanceSlot): Stage | null {
  const s = scenes.get(inst);
  return s && s.exitId === inst.exitId ? s.stage : null;
}

function dropThessaly(ctx: SimContext, inst: InstanceSlot): void {
  const npc = aftermathNpcOf(ctx, inst);
  if (!npc) return;
  for (const meta of ctx.players.values()) {
    const e = ctx.entities.get(meta.entityId);
    if (e?.targetId === npc.id) e.targetId = null;
  }
  ctx.dropEntity(npc.id);
  inst.npcIds = inst.npcIds.filter((id) => id !== npc.id);
}

/** The Breath fight's Thessaly (at her post on the Cornice) leaves the claim
 *  as this one comes in: one Thessaly in the claim from then on. */
function dropBreathThessaly(ctx: SimContext, inst: InstanceSlot): void {
  const old = thessalyOf(ctx, inst);
  if (!old) return;
  for (const meta of ctx.players.values()) {
    const e = ctx.entities.get(meta.entityId);
    if (e?.targetId === old.id) e.targetId = null;
  }
  ctx.dropEntity(old.id);
  inst.npcIds = inst.npcIds.filter((id) => id !== old.id);
}

function spawnThessaly(ctx: SimContext, inst: InstanceSlot, at: Vec3, facing: number): Entity {
  dropBreathThessaly(ctx, inst);
  const npc = createNpc(ctx.nextId++, NPCS[SMITH_HEART_AFTERMATH_NPC], at);
  npc.facing = facing;
  npc.prevFacing = facing;
  // Her sword and shield on her back the whole scene (the Z-key sheathe's
  // own bit, wired as `ws`): she comes to mourn, not to fight.
  npc.weaponStowed = true;
  ctx.addEntity(npc);
  inst.npcIds.push(npc.id);
  return npc;
}

function place(ctx: SimContext, npc: Entity, x: number, z: number, facing: number): void {
  const g = ctx.groundPos(x, z);
  npc.pos.x = g.x;
  npc.pos.y = g.y;
  npc.pos.z = g.z;
  npc.facing = facing;
  ctx.rebucket(npc);
}

/** The fall (or a dev replay of it): she leaves the Heart if she stood in it
 *  (a replay), and comes in again once the scene has ended. */
export function beginAftermath(ctx: SimContext, inst: InstanceSlot): void {
  dropThessaly(ctx, inst);
  scenes.set(inst, {
    exitId: inst.exitId,
    from: ctx.time,
    stage: 'waiting',
    npcId: null,
    path: [],
    index: 0,
    husk: { x: 0, z: 0 },
    arrivedAt: 0,
    next: 0,
  });
}

function yell(ctx: SimContext, inst: InstanceSlot, from: Entity, moment: AftermathMoment): void {
  for (const p of heartListeners(ctx, inst)) {
    ctx.emit({
      type: 'chat',
      fromPid: from.id,
      from: from.name,
      entityId: from.id,
      text: AFTERMATH_LINES[moment],
      textKey: aftermathLineKey(moment),
      channel: 'yell',
      pid: p.id,
    });
  }
}

function emote(ctx: SimContext, npc: Entity, id: 'kneel' | 'bow', seconds: number): void {
  npc.overheadEmoteId = id;
  npc.overheadEmoteUntil = ctx.time + seconds;
  npc.overheadEmoteSeq += 1;
}

/** The living raid's middle in the Heart, or null. */
function raidMiddle(ctx: SimContext, inst: InstanceSlot): { x: number; z: number } | null {
  let x = 0;
  let z = 0;
  let n = 0;
  for (const p of heartListeners(ctx, inst)) {
    if (p.dead || p.ghost) continue;
    x += p.pos.x;
    z += p.pos.z;
    n++;
  }
  return n > 0 ? { x: x / n, z: z / n } : null;
}

/** The scene has played in this claim and she is gone: she stands by the
 *  husk again, silent. */
function settleAtHusk(ctx: SimContext, inst: InstanceSlot, boss: Entity): void {
  const o = ctx.instanceOriginOf(inst);
  const spot = aftermathStandSpot(boss.pos.x - o.x, boss.pos.z - o.z);
  const at = ctx.groundPos(o.x + spot.x, o.z + spot.z);
  const npc = spawnThessaly(ctx, inst, at, angleTo(at, boss.pos));
  scenes.set(inst, {
    exitId: inst.exitId,
    from: ctx.time,
    stage: 'settled',
    npcId: npc.id,
    path: [],
    index: 0,
    husk: { x: boss.pos.x, z: boss.pos.z },
    arrivedAt: ctx.time,
    next: AFTERMATH_LINE_AT.length,
  });
}

function enter(ctx: SimContext, inst: InstanceSlot, s: Scene, boss: Entity): void {
  played.set(inst, inst.exitId);
  const o = ctx.instanceOriginOf(inst);
  s.husk = { x: boss.pos.x, z: boss.pos.z };
  s.path = aftermathPath(boss.pos.x - o.x, boss.pos.z - o.z).map((p) =>
    ctx.groundPos(o.x + p.x, o.z + p.z),
  );
  const start = s.path[0];
  const npc = spawnThessaly(ctx, inst, { ...start }, angleTo(start, s.path[1]));
  npc.prevPos = { ...npc.pos };
  // Her quest waits for her last line (no '!', no accept until then).
  holdQuestOffers(npc);
  s.npcId = npc.id;
  s.index = 1;
  s.stage = 'walking';
}

function walk(ctx: SimContext, s: Scene, npc: Entity): void {
  const step = stepAlongPath(npc.pos, npc.facing, s.path, s.index, AFTERMATH_WALK_SPEED, DT);
  s.index = step.index;
  place(ctx, npc, step.pos.x, step.pos.z, step.facing);
  if (s.index < s.path.length) return;
  npc.facing = angleTo(npc.pos, { x: s.husk.x, y: npc.pos.y, z: s.husk.z });
  s.stage = 'speaking';
  s.arrivedAt = ctx.time;
  emote(ctx, npc, 'kneel', AFTERMATH_KNEEL_SECONDS);
}

function speak(ctx: SimContext, inst: InstanceSlot, s: Scene, npc: Entity): void {
  const line = AFTERMATH_LINE_AT[s.next];
  if (!line) {
    settle(s, npc);
    return;
  }
  if (ctx.time - s.arrivedAt + 1e-9 < line.at) return;
  s.next++;
  if (line.face === 'raid') {
    const mid = raidMiddle(ctx, inst);
    if (mid) npc.facing = angleTo(npc.pos, { x: mid.x, y: npc.pos.y, z: mid.z });
  }
  if (line.emote) emote(ctx, npc, line.emote, 3);
  yell(ctx, inst, npc, line.moment);
  if (s.next >= AFTERMATH_LINE_AT.length) settle(s, npc);
}

/** Her last line said: she settles, and offers her quest from now on. */
function settle(s: Scene, npc: Entity): void {
  s.stage = 'settled';
  releaseQuestOffers(npc, NPCS[SMITH_HEART_AFTERMATH_NPC].questIds);
}

/** One tick of the claim's aftermath (seal.ts tickSmithHeart, after the
 *  death rite's tick). `boss` is the claim's Masterless Strength, alive or
 *  its corpse. */
export function stepAftermath(ctx: SimContext, inst: InstanceSlot, boss: Entity | null): void {
  let s = scenes.get(inst);
  if (s && s.exitId !== inst.exitId) {
    scenes.delete(inst);
    s = undefined;
  }
  if (!s) {
    if (!boss?.dead || aftermathNpcOf(ctx, inst)) return;
    // Already played in this claim and she is gone: back by the husk, silent.
    if (played.has(inst) && played.get(inst) === inst.exitId) settleAtHusk(ctx, inst, boss);
    // A fall with no rite (outside its fight): the clients still play the
    // cinematic, so she still waits it out.
    else beginAftermath(ctx, inst);
    return;
  }
  // The husk stands up again (a reset that revives it): she leaves the
  // arena, and its next fall brings her anew.
  if (boss && !boss.dead && s.stage !== 'waiting') {
    dropThessaly(ctx, inst);
    scenes.delete(inst);
    played.delete(inst);
    return;
  }
  if (s.stage === 'waiting') {
    if (ctx.time - s.from + 1e-9 < AFTERMATH_ENTER_AT) return;
    // A replay over the living body: nobody comes (and nobody stays).
    if (!boss?.dead) {
      scenes.delete(inst);
      return;
    }
    enter(ctx, inst, s, boss);
    return;
  }
  const npc = s.npcId !== null ? ctx.entities.get(s.npcId) : undefined;
  if (!npc) {
    // Gone (freed with the claim, dropped by hand): the scene with her.
    scenes.delete(inst);
    return;
  }
  if (s.stage === 'walking') walk(ctx, s, npc);
  else if (s.stage === 'speaking') speak(ctx, inst, s, npc);
}
