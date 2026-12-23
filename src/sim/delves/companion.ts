// Delve companion AI: the per-tick brain of Acolyte Tessa and Edda Reedhand. She stands at
// her owner's level, heals the worst hurt ally and herself, and throws bolts from range at
// what her owner has already attacked, never at what they merely select.
//
// She runs INSIDE the shared updateMob mob-AI pass, in entity-iteration order,
// dispatched BEFORE the hunter/warlock pet branch (the mob-AI coordinator calls
// `ctx.updateDelveCompanion(mob)` for an owned, non-stunned companion mob). Her
// rng-drawing callees (updateRangedPetAttack -> resist and damage rolls) therefore fire at the
// global stream position set by where she sits in `entities.values()` order, so the
// statement + branch + draw order here is load-bearing.
//
// Lifecycle (spawn/despawn/identity) and the vendor upgrade/read-API stay on Sim;
// this slice is the per-tick brain only. `updateRangedPetAttack`/`moveToward` are shared entry
// points consumed via the seam (still defined on Sim); `maybeCompanionBark` stays on
// Sim (foreign quest/delve callers). The heal is a DIRECT hp mutation + heal/spellfx
// emit (no aura). `src/sim`-pure: no DOM/Three/Math.random.

import { DELVE_COMPANIONS } from '../content/delves';
import { MOBS } from '../data';
import * as deedsMod from '../deeds';
import { createMob } from '../entity';
import type { SimContext } from '../sim_context';
import {
  DELVE_COMPANION_HEAL_INTERVAL,
  DELVE_COMPANION_MAX_RANK,
  DT,
  dist2d,
  type Entity,
  emptyMoveInput,
  PET_TELEPORT_DISTANCE,
} from '../types';

const DELVE_COMPANION_HEAL_RANGE = 22;
const DELVE_COMPANION_FOLLOW = 4;
// Tessa heals a PERCENT of the target's max HP each tick, indexed by rank (1-3), so
// her output stays relevant as player HP grows, the old flat `8 + rank*4` decayed to
// noise by level 9. Tuned (combat spec) so L7 Normal is sustainable, L7 Heroic is not
// savable by Tessa alone, and L9 Heroic is sustainable from rank 2.
const DELVE_COMPANION_HEAL_PCT = [0, 0.06, 0.08, 0.1];

function companionHealPct(rank: number): number {
  return (
    DELVE_COMPANION_HEAL_PCT[Math.min(rank, DELVE_COMPANION_MAX_RANK)] ??
    DELVE_COMPANION_HEAL_PCT[1]
  );
}

/** The bolt she fights with from the back (Sim.updateRangedPetAttack adds her level). */
const COMPANION_BOLT = {
  name: 'Scouring Hymn',
  school: 'holy',
  min: 4,
  max: 7,
  range: 18,
  every: 2,
} as const;
/** She drops a fight to walk back once her owner is this far: inside her heal range. */
const COMPANION_STAY_WITHIN = 18;

/** An enemy she may join in on: one her owner, or their pet, has already hurt. Merely
 *  selecting it, or being chased by it, sends her nowhere. */
function ownerAttacked(ctx: SimContext, companion: Entity, owner: Entity, mob: Entity): boolean {
  return (
    mob.kind === 'mob' &&
    !mob.dead &&
    mob.tappedById === owner.id &&
    ctx.isHostileTo(companion, mob)
  );
}

/** The owner's own target once they have hurt it, else the nearest enemy they still fight. */
function companionTarget(ctx: SimContext, companion: Entity, owner: Entity): Entity | null {
  const chosen = owner.targetId !== null ? ctx.entities.get(owner.targetId) : undefined;
  if (chosen && ownerAttacked(ctx, companion, owner, chosen)) return chosen;
  let best: Entity | null = null;
  let bestD = 40;
  for (const m of ctx.entities.values()) {
    if (!ownerAttacked(ctx, companion, owner, m) || m.aggroTargetId === null) continue;
    const d = dist2d(companion.pos, m.pos);
    if (d < bestD) {
      best = m;
      bestD = d;
    }
  }
  return best;
}

/** A level gained mid-run lifts her too, keeping the share of health she had. */
function followOwnerLevel(companion: Entity, level: number): void {
  const template = MOBS[companion.templateId];
  if (!template) return;
  const share = companion.maxHp > 0 ? companion.hp / companion.maxHp : 1;
  const grown = createMob(-1, template, level, companion.pos);
  companion.level = grown.level;
  companion.maxHp = grown.maxHp;
  companion.hp = Math.max(1, Math.round(grown.maxHp * share));
  companion.weapon = grown.weapon;
  companion.stats.armor = grown.stats.armor;
}

export function updateDelveCompanion(ctx: SimContext, companion: Entity): void {
  const owner = companion.ownerId !== null ? ctx.entities.get(companion.ownerId) : null;
  if (owner?.kind !== 'player') {
    ctx.dropEntity(companion.id);
    return;
  }
  const run = ctx.delveRunForPlayer(owner.id);
  if (!run?.companion || run.companion.entityId !== companion.id) {
    ctx.dropEntity(companion.id);
    return;
  }
  // Rank 3 boon (the board's "revives a fallen ally once per run"): the owner,
  // or a dead party member in heal range, comes back at half health, mirroring
  // the in-delve respawn refill. Checked before the dead-owner despawn so a
  // solo owner's death can be caught. No rng draws; deterministic pick order
  // (owner first, then party-member order).
  const companionRank =
    ctx.players.get(owner.id)?.companionUpgrades[run.companion.companionId] ?? 1;
  if (companionRank >= DELVE_COMPANION_MAX_RANK && !run.companionReviveUsed) {
    let fallen: Entity | null = owner.dead ? owner : null;
    if (!fallen && run.partyKey) {
      for (const pid of ctx.partyMembersForKey(run.partyKey)) {
        const ally = ctx.entities.get(pid);
        if (ally?.dead && dist2d(companion.pos, ally.pos) <= DELVE_COMPANION_HEAL_RANGE) {
          fallen = ally;
          break;
        }
      }
    }
    if (fallen) {
      // Lives on the run (not the re-minted companion state) so leaving and
      // re-entering mid-run cannot recharge the boon.
      run.companionReviveUsed = true;
      fallen.dead = false;
      // Clear any movement intent held at death so the revived ally does not walk
      // off on its own with no key held (issue 1651, companion-revive path). fallen
      // is always a player (owner or a partyMembersForKey ally), so it has a meta.
      const fallenMeta = ctx.players.get(fallen.id);
      if (fallenMeta) Object.assign(fallenMeta.moveInput, emptyMoveInput());
      fallen.hp = Math.max(1, Math.round(fallen.maxHp * 0.5));
      if (fallen.resourceType === 'mana')
        fallen.resource = Math.max(fallen.resource, Math.round(fallen.maxResource * 0.5));
      ctx.emit({ type: 'heal', targetId: fallen.id, amount: fallen.hp });
      ctx.emit({
        type: 'spellfx',
        sourceId: companion.id,
        targetId: fallen.id,
        school: 'holy',
        fx: 'tick',
      });
      ctx.maybeCompanionBark(run, owner.id, 'ally_revive');
      // The rank 3 boon actually saved someone.
      deedsMod.onCompanionReviveForDeeds(ctx, owner.id);
    }
  }
  if (owner.dead) {
    ctx.despawnDelveCompanion(run);
    return;
  }
  if (owner.inCombat) ctx.maybeCompanionBark(run, owner.id, 'combat_start');
  if (owner.hp / Math.max(1, owner.maxHp) < 0.3) ctx.maybeCompanionBark(run, owner.id, 'low_hp');

  if (companion.level !== owner.level) followOwnerLevel(companion, owner.level);

  const combatTarget = companionTarget(ctx, companion, owner);
  companion.inCombat = combatTarget !== null;
  if (!combatTarget) {
    companion.swingTimer = Math.max(0, companion.swingTimer - DT);
  } else if (dist2d(companion.pos, owner.pos) > COMPANION_STAY_WITHIN) {
    // Never out of reach of the owner she keeps alive.
    companion.swingTimer = Math.max(0, companion.swingTimer - DT);
    if (!ctx.isRooted(companion)) {
      ctx.moveToward(companion, owner.pos, companion.moveSpeed * ctx.moveSpeedMult(companion));
    }
  } else {
    ctx.updateRangedPetAttack(companion, combatTarget, COMPANION_BOLT);
  }

  companion.wanderTimer = (companion.wanderTimer ?? 0) - DT;
  if (companion.wanderTimer <= 0) {
    companion.wanderTimer = DELVE_COMPANION_HEAL_INTERVAL;
    const rank = ctx.players.get(owner.id)?.companionUpgrades[run.companion.companionId] ?? 1;
    let target: Entity = owner;
    let lowest = owner.hp / owner.maxHp;
    if (run.partyKey) {
      for (const pid of ctx.partyMembersForKey(run.partyKey)) {
        const ally = ctx.entities.get(pid);
        if (!ally || ally.dead) continue;
        const frac = ally.hp / ally.maxHp;
        if (frac < lowest && dist2d(companion.pos, ally.pos) <= DELVE_COMPANION_HEAL_RANGE) {
          lowest = frac;
          target = ally;
        }
      }
    }
    if (
      target.hp < target.maxHp &&
      dist2d(companion.pos, target.pos) <= DELVE_COMPANION_HEAL_RANGE
    ) {
      const pct = companionHealPct(rank);
      const healed = Math.min(target.maxHp - target.hp, Math.round(target.maxHp * pct));
      target.hp += healed;
      ctx.emit({ type: 'heal', targetId: target.id, amount: healed });
      ctx.emit({
        type: 'spellfx',
        sourceId: companion.id,
        targetId: target.id,
        school: 'holy',
        fx: 'tick',
      });
    }
    // Her own wounds close on the same beat, on top of the ally she tends.
    if (companion.hp < companion.maxHp) {
      const mended = Math.min(
        companion.maxHp - companion.hp,
        Math.round(companion.maxHp * companionHealPct(rank)),
      );
      companion.hp += mended;
      ctx.emit({ type: 'heal', targetId: companion.id, amount: mended });
    }
  }
  if (combatTarget) return;
  const d = dist2d(companion.pos, owner.pos);
  if (d > PET_TELEPORT_DISTANCE) {
    companion.pos = { ...owner.pos };
    companion.prevPos = { ...companion.pos };
    ctx.rebucket(companion);
  } else if (d > DELVE_COMPANION_FOLLOW && !ctx.isRooted(companion)) {
    ctx.moveToward(companion, owner.pos, companion.moveSpeed * ctx.moveSpeedMult(companion));
  }
}

/** An owned mob whose template is a delve companion. Pure over the catalog;
 *  bound onto SimContext.isDelveCompanionMob by the Sim ctor. */
export function isDelveCompanionMob(mob: Entity): boolean {
  return (
    mob.ownerId !== null &&
    Object.values(DELVE_COMPANIONS).some((c) => c.mobTemplateId === mob.templateId)
  );
}
