// The Nemesis: the enemy whose blow ended a player's descent waits in their next one,
// bigger, tougher, wrapped in a red aura, and counting its kills. Beating it pays everyone in the run a Pact
// offer with a card of A tier or better, and closes the account. It is kept in the
// character's descent journal; a raced run (Daily, Weekly) never stages one, so its
// floors stay the same for everyone.
//
//   an ordinary enemy or elite   joins a plain fight, from the third floor on
//   a Rift boss                  is the boss of the first boss floor
//   a delve's own boss           waits at that delve's finale, as it always does
//
// src/sim-pure: no DOM/Three, no Math.random/Date.now (tests/architecture.test.ts).

import { RIFT_BOSS_IDS } from '../content/rift/mobs';
import { DELVES, MOBS } from '../data';
import { createMob } from '../entity';
import { HOARD_GOBLIN_TEMPLATE_ID } from '../rift/hoard_goblin';
import type { SimContext } from '../sim_context';
import type { DelveFloorPlan, DelveRun, Entity, NemesisRecord } from '../types';
import { currentDelveFloor, queueVotiveOffer } from './descent';
import { clearNemesis, recordNemesis } from './descent_journal';
import { descentEased } from './descent_levels';
import { descentEnemyLevel, isDescentRun } from './descent_mob';

export const NEMESIS_TUNING = {
  /** Its health and damage over the enemy it was (or over an elite, if it was weaker). */
  healthMult: 1.5,
  damageMult: 1.2,
  /** Its size over the enemy it was. */
  scaleMult: 1.5,
  /** The first plan index an ordinary one can stand on. */
  fromFloorIndex: 3,
  /** Seconds after the floor is staged that it is named. */
  announceSec: 1.5,
  /** Cards of A tier or better in the offer it pays. */
  aCards: 1,
};

/** Whether this enemy can become a Nemesis at all. */
export function canBeNemesis(mobId: string): boolean {
  return !!MOBS[mobId] && mobId !== HOARD_GOBLIN_TEMPLATE_ID;
}

const isDelveBoss = (mobId: string): boolean =>
  Object.values(DELVES).some((d) => d.bosses.includes(mobId));

/** A player died: remember whose blow it was, in case it ended the descent. */
export function noteDescentDeath(ctx: SimContext, dead: Entity, killer: Entity | null): void {
  const b = ctx.players.get(dead.id)?.delveBoons;
  if (!b) return;
  const mob = killer?.kind === 'mob' && killer.ownerId === null ? killer : null;
  b.lastKiller = mob && canBeNemesis(mob.templateId) ? mob.templateId : undefined;
}

/** The descent ended in a fall: the last blow's owner is the Nemesis now. */
export function settleNemesis(ctx: SimContext, run: DelveRun, pid: number): NemesisRecord | null {
  const meta = ctx.players.get(pid);
  const mobId = run.boons[pid]?.lastKiller;
  return meta && mobId ? recordNemesis(meta, mobId) : null;
}

/** The Nemesis due on the floor being staged, first come by join order; null for most. */
export function nemesisDue(
  ctx: SimContext,
  run: DelveRun,
  floor: DelveFloorPlan | null,
): NemesisRecord | null {
  if (!floor || !isDescentRun(run) || run.daily || run.twist || run.nemesis || run.nemesisMet)
    return null;
  if (descentEased(DELVES[run.delveId], descentEnemyLevel(run))) return null;
  const pids =
    run.memberOrder.length > 0
      ? run.memberOrder
      : [...ctx.players.keys()].filter((id) => ctx.instanceKeyFor(id) === run.partyKey);
  for (const pid of pids) {
    const record = ctx.players.get(pid)?.descentJournal?.nemesis;
    if (record && standsOn(run, floor, record.mobId)) return record;
  }
  return null;
}

function standsOn(run: DelveRun, floor: DelveFloorPlan, mobId: string): boolean {
  if (isDelveBoss(mobId)) {
    return floor.kind === 'finale' && !!DELVES[run.delveId]?.bosses.includes(mobId);
  }
  if (RIFT_BOSS_IDS.includes(mobId)) return floor.kind === 'boss';
  return floor.kind === 'combat' && run.floorIndex >= NEMESIS_TUNING.fromFloorIndex;
}

/** True for a Nemesis that joins the room's enemies, rather than being its boss. */
export function nemesisJoinsRoom(mobId: string): boolean {
  return !isDelveBoss(mobId) && !RIFT_BOSS_IDS.includes(mobId);
}

/** Raise a freshly created enemy to a Nemesis, before the floor's own scaling. */
export function raiseNemesis(run: DelveRun, mob: Entity): void {
  const elite = MOBS[DELVES[run.delveId]?.elitePool[0] ?? ''];
  if (elite && nemesisJoinsRoom(mob.templateId)) {
    // An ordinary enemy grows into an elite's health and weapon first.
    const twin = createMob(-1, elite, mob.level, mob.pos);
    mob.maxHp = Math.max(mob.maxHp, twin.maxHp);
    if (twin.weapon && twin.weapon.max > (mob.weapon?.max ?? 0)) mob.weapon = { ...twin.weapon };
  }
  mob.scale *= NEMESIS_TUNING.scaleMult;
  mob.maxHp = Math.max(1, Math.round(mob.maxHp * NEMESIS_TUNING.healthMult));
  mob.hp = mob.maxHp;
  const mult = NEMESIS_TUNING.damageMult;
  if (mob.weapon) {
    mob.weapon = {
      ...mob.weapon,
      min: Math.max(1, Math.round(mob.weapon.min * mult)),
      max: Math.max(1, Math.round(mob.weapon.max * mult)),
    };
  }
  mob.mechanicDamageMult = (mob.mechanicDamageMult ?? 1) * mult;
}

/** It stands in the room. The party hears of it a moment later, once the floor's own
 *  banner has been read. */
export function meetNemesis(
  ctx: SimContext,
  run: DelveRun,
  mob: Entity,
  { mobId, kills }: NemesisRecord,
): void {
  run.nemesis = {
    entityId: mob.id,
    mobId,
    kills,
    announceAt: ctx.time + NEMESIS_TUNING.announceSec,
  };
  run.nemesisMet = true;
}

/** Per tick: name it once, and pay once it falls. */
export function tickNemesis(ctx: SimContext, run: DelveRun): void {
  const nemesis = run.nemesis;
  if (!nemesis) return;
  const mob = ctx.entities.get(nemesis.entityId);
  if (mob && !mob.dead) {
    if (nemesis.announceAt === null || ctx.time < nemesis.announceAt) return;
    nemesis.announceAt = null;
    for (const pid of run.partyKey ? ctx.partyMembersForKey(run.partyKey) : []) {
      const { mobId, kills } = nemesis;
      ctx.emit({ type: 'descentNemesis', phase: 'met', mobId, kills, pid });
    }
    return;
  }
  run.nemesis = undefined;
  if (!mob || !currentDelveFloor(run)) return;
  const { mobId, kills } = nemesis;
  const pids = run.partyKey ? ctx.partyMembersForKey(run.partyKey) : [];
  for (const pid of pids) {
    const meta = ctx.players.get(pid);
    if (meta?.descentJournal?.nemesis?.mobId === mobId) clearNemesis(meta);
    ctx.emit({ type: 'descentNemesis', phase: 'beaten', mobId, kills, pid });
    queueVotiveOffer(ctx, run, pid, run.floorIndex, undefined, {
      guaranteedA: NEMESIS_TUNING.aCards,
    });
  }
}
