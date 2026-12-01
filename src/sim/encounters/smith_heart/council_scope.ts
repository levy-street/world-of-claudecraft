// The Hammer Council's per-tick scope: the claim, the shared state, the two
// bodies, the players on the Quarry floor, the difficulty's rules and the bar
// plumbing every member module uses. A leaf the council's member modules
// (council_wrath.ts, council_rush.ts, council_stone.ts, council_song.ts) and the coordinator
// (council.ts) share, so none of them reaches into another. Zero rng.

import { HAMMER_PIT } from '../../content/smith_heart_layout';
import type { InstanceSlot } from '../../sim';
import type { SimContext } from '../../sim_context';
import type { Entity } from '../../types';
import { pickMarkTargets, startBar } from '../sunken_bastion/claim';
import {
  COUNCIL_DIFFICULTY,
  COUNCIL_ROLES,
  COUNCIL_SECOND_JOBS,
  type CouncilDifficultyRules,
  type CouncilJob,
  type CouncilRole,
  JOB_HEIRS,
  JOB_OWNER,
} from './council_ids';
import type { CouncilFightState } from './council_state';
import { type DodgeTierRules, rollDodgeTier } from './dodge_tiers';

/** How far from the Quarry's middle the council's mechanics reach (the pit
 *  floor and its first step: a player on the Gallery's stair is out of it). */
export const COUNCIL_ARENA_R = 52;

export interface CouncilScope {
  ctx: SimContext;
  inst: InstanceSlot;
  st: CouncilFightState;
  bodies: Readonly<Record<CouncilRole, Entity | null>>;
  /** Living players on the Quarry floor, entity-id order. */
  players: readonly Entity[];
  rules: CouncilDifficultyRules;
}

/** Living, present players of a claim standing in the Quarry, entity-id order. */
export function quarryPlayers(ctx: SimContext, inst: InstanceSlot): Entity[] {
  const o = ctx.instanceOriginOf(inst);
  const out: Entity[] = [];
  for (const meta of ctx.players.values()) {
    const e = ctx.entities.get(meta.entityId);
    if (!e || e.dead || e.ghost) continue;
    const d = Math.hypot(e.pos.x - o.x - HAMMER_PIT.x, e.pos.z - o.z - HAMMER_PIT.z);
    if (d <= COUNCIL_ARENA_R) out.push(e);
  }
  return out.sort((a, b) => a.id - b.id);
}

export function rulesOf(st: CouncilFightState): CouncilDifficultyRules {
  return COUNCIL_DIFFICULTY[st.difficulty];
}

/** A body that stands and fights (alive). */
export function living(e: Entity | null): e is Entity {
  return e !== null && !e.dead && e.hp > 0;
}

/** Who holds a job now: its own member while it lives, else the survivor
 *  once Grieving Fury has reached it (the fallen one's soul landed; a second
 *  job only on a tier with `inheritSecond`), else nobody. */
export function jobHolder(
  s: Pick<CouncilScope, 'bodies' | 'st' | 'rules'>,
  job: CouncilJob,
): { role: CouncilRole; body: Entity; heir: boolean } | null {
  const own = JOB_OWNER[job];
  const b = s.bodies[own];
  if (living(b)) return { role: own, body: b, heir: false };
  if (COUNCIL_SECOND_JOBS.has(job) && !s.rules.inheritSecond) return null;
  const fury = s.st.fury;
  if (!fury?.arrived) return null;
  for (const r of JOB_HEIRS[job]) {
    const h = s.bodies[r];
    if (r === fury.survivor && living(h)) return { role: r, body: h, heir: true };
  }
  return null;
}

/** Grieving Fury's haste on everything the council runs (its clocks, its
 *  bars, the Wrath's fill): 1 until the fallen one's soul has landed. */
export function councilHaste(s: Pick<CouncilScope, 'st' | 'rules'>): number {
  return s.st.fury?.arrived ? 1 + s.rules.furyHaste : 1;
}

/** Is this member free to begin a bar now? */
export function memberFree(s: CouncilScope, role: CouncilRole): boolean {
  const b = s.bodies[role];
  if (!living(b)) return false;
  if (s.st.bars[role] || b.castingAbility !== null) return false;
  if (s.st.gaps[role] > 0) return false;
  // The Guardian mid-Rush begins nothing else.
  if (role === 'guardian' && s.st.rush !== null) return false;
  return !s.ctx.isStunned(b);
}

/** Begin a council bar on a member: a real cast bar every client mirrors,
 *  its feet planted where it began. */
export function beginBar(
  s: CouncilScope,
  role: CouncilRole,
  castId: string,
  seconds: number,
  targetId: number | null,
  heir: boolean,
): void {
  const b = s.bodies[role];
  if (!b) return;
  s.st.casts++;
  s.st.bars[role] = { castId, at: { ...b.pos }, heir, targetId };
  // Grieving Fury casts every bar faster.
  startBar(b, castId, seconds / councilHaste(s), targetId);
  if (targetId !== null) {
    const t = s.ctx.entities.get(targetId);
    if (t) b.facing = Math.atan2(t.pos.x - b.pos.x, t.pos.z - b.pos.z);
  }
}

/** The players any living council member is fighting (the tanks). */
export function councilTanks(s: Pick<CouncilScope, 'bodies'>): Set<number> {
  const tanks = new Set<number>();
  for (const r of COUNCIL_ROLES) {
    const b = s.bodies[r];
    if (living(b) && b.aggroTargetId !== null) tanks.add(b.aggroTargetId);
  }
  return tanks;
}

/** The players a mark takes: hashed among the living non-tanks of the floor
 *  (the tank only when nobody else is free). Zero rng. */
export function pickMarks(
  s: CouncilScope,
  hasher: Entity,
  count: number,
  busy: ReadonlySet<number> = new Set(),
): Entity[] {
  // Never the one any council member is fighting while anyone else stands.
  const tanks = councilTanks(s);
  const salt = s.st.casts * 11 + 3;
  const out = pickMarkTargets(
    hasher,
    s.players.filter((p) => !tanks.has(p.id)),
    count,
    salt,
    busy,
  );
  if (out.length >= count) return out;
  // Short of free players: the tanks make up the rest.
  const taken = new Set([...busy, ...out.map((p) => p.id)]);
  return out.concat(pickMarkTargets(hasher, s.players, count - out.length, salt + 1, taken));
}

/** Every mechanic's damage factor: the difficulty's and the body's own. */
export function damageMult(s: CouncilScope, body: Entity): number {
  return s.rules.damageMult * (body.mechanicDamageMult ?? 1);
}

/** A mechanic's damage roll (the only rng the council draws). */
export function roll(s: CouncilScope, body: Entity, min: number, max: number): number {
  return Math.max(1, Math.round(s.ctx.rng.range(min, max) * damageMult(s, body)));
}

/** A dodgeable mechanic's tier (council_ids.ts CouncilDifficultyRules
 *  `dodge`) as the pillar helpers take it: the row and `body`'s own factor. */
export interface CouncilDodge {
  row: DodgeTierRules | null;
  bodyMult: number;
}

/** `body`'s dodgeable hits on this tier. */
export function councilDodge(s: CouncilScope, body: Entity): CouncilDodge {
  return { row: s.rules.dodge, bodyMult: body.mechanicDamageMult ?? 1 };
}

/** A dodgeable strike on this tier (one rng draw), or null WITHOUT a draw on
 *  a tier with no dodge row (Normal), so the caller rolls as before. */
export function tierStrike(s: CouncilScope, body: Entity): number | null {
  return rollDodgeTier(s.ctx.rng, s.rules.dodge, 'strike', body.mechanicDamageMult ?? 1);
}

/** A dodgeable strike's roll: the tier's dodge strike, or on a tier with
 *  none (Normal) the tuned range times damageMult, the very roll it was. */
export function strikeRoll(s: CouncilScope, body: Entity, min: number, max: number): number {
  return tierStrike(s, body) ?? roll(s, body, min, max);
}

/** A dodgeable burn's tick of `tick` seconds: the tier's dodge burn, or on a
 *  tier with none (Normal) the tuned range times damageMult. */
export function burnRoll(
  s: CouncilScope,
  body: Entity,
  min: number,
  max: number,
  tick: number,
): number {
  return (
    rollDodgeTier(s.ctx.rng, s.rules.dodge, 'burn', body.mechanicDamageMult ?? 1, tick) ??
    roll(s, body, min, max)
  );
}

/** A lethal punishment's damage factor (Mountain's Wrath, Falling Rock): the
 *  tier's `punishMult` in place of its damageMult, and the body's own. */
export function punishMult(s: CouncilScope, body: Entity): number {
  return s.rules.punishMult * (body.mechanicDamageMult ?? 1);
}

/** A lethal punishment's roll, at `punishMult`. */
export function punishRoll(s: CouncilScope, body: Entity, min: number, max: number): number {
  return Math.max(1, Math.round(s.ctx.rng.range(min, max) * punishMult(s, body)));
}

/** Hold a member where its bar began (the mob AI may have walked it). */
export function holdPlantedAt(
  ctx: SimContext,
  mob: Entity,
  at: { x: number; y: number; z: number },
): void {
  if (mob.pos.x === at.x && mob.pos.z === at.z) return;
  mob.pos.x = at.x;
  mob.pos.y = at.y;
  mob.pos.z = at.z;
  ctx.rebucket(mob);
}
