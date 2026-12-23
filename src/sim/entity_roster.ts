// Entity roster + tick prologue plumbing, extracted from the Sim monolith (E1).
//
// This module owns the roster maintenance every other game system depends on:
// add/drop/rebucket against the two spatial grids, the despawn/decay prologue that
// runs at the top of the entity loop, the delayed-event drain, the ground-AoE drain,
// and the player release-spirit flow (graveyard respawn + in-delve respawn).
//
// PRIME DIRECTIVE: this is a MOVE, not a rewrite. Every function below is the former
// `Sim` method verbatim, with `this.X` rewritten to `ctx.X` (the SimContext seam) or
// to a sibling function in this module. Statement order, branch order, and the in-place
// mutation (the refactor's immutability waiver) are preserved exactly so the parity
// gate's full-state trace AND rng draw-order log stay byte-identical.
//
// STATE STAYS ON Sim. `entities`/`grid`/`playerGrid` are a public seam consumed by
// `server/game.ts`, and `delayedEvents`/`groundAoEs`/`dungeonDoorIds` are pushed to by
// out-of-scope schedulers that still live on `Sim` (N1/M3 delayed-event scheduling,
// C1/C4b ground-AoE scheduling). So the fields remain on `Sim` and this module reaches
// them through SimContext live views; only the behavior moved here.
//
// `src/sim`-pure: no DOM/Three/render/ui/game/net imports, no Math.random/Date.now
// (enforced by tests/architecture.test.ts).

import { burstSporeBurst, type SporeBurstGroundState } from './combat/druid_spore_burst';
import { pulseArmoredGroundAoE } from './combat/hunter_ground_zone';
import { tickHunterTrap } from './combat/hunter_trap';
import { isTemporaryNecromancyUndead } from './combat/necromancy';
import { cleanupPaladinAegis } from './combat/paladin_aegis';
import { stripSunGodVerdicts } from './combat/paladin_sun_verdict';
import { stripPaladinDevotionsFromSource } from './combat/paladin_support';
import { tickSpiritBombResidual } from './combat/priest/spirit_bomb_residual';
import { tickRingOfFrost } from './combat/ring_of_frost';
import { tickTemporalHourglassGround } from './combat/temporal_hourglass';
import { DELVES, DUNGEON_X_THRESHOLD, dungeonAt, getActiveWorldContent, zoneAt } from './data';
import { delveRespawnPct, spendDelveCandle } from './delves/descent';
import { clearDrownedLitanyBellsAndMarks } from './delves/drowned_litany_boss';
import { onVotiveRespawn, votiveRespawnInPlace } from './delves/votive_effects';
import { recalcPlayerStats } from './entity';
import { guardAndReportPose, isPosFinite } from './finite_pose_guard';
import { dungeonDoorPos } from './moved_objects';
import { restorePetOnOwnerRevive } from './pet/pet_owner_revive';
import { cancelCorpseHarvestForCorpse } from './professions/corpse_harvest_session';
import { aurasSurvivingDeath } from './resurrection';
import { isRiftEntranceTemplate } from './rift/vault_seed';
import type { SimContext } from './sim_context';
import type { Entity, SimEvent, Vec3 } from './types';
import { CAST_COMPLETE_EPS, DT, emptyMoveInput } from './types';

// Mobs that despawn after sitting out of combat too long (boss adds that should not
// litter the world). The idle timer is reset to DAMAGE_IDLE_DESPAWN_SECONDS whenever
// they take damage (that reset still lives on Sim in the damage path, C1).
//
// `dragonkin_whelp` is here because a hatchling is the one summoned add with no
// summoner to clean it up. mob/locomotion.ts acts on `summonedAdd` only in the
// DEAD branch (a slain add unravels with its corpse), and the brood hatch does
// not register the whelp on the egg's `summonedIds`, so respawnMob's
// despawnSummonedAdds cannot reach one either. A whelp nobody killed therefore
// lived forever while its egg re-clutched on the trash cadence and hatched
// another for the next passer-by: measured at 92 live whelps after one walk of
// the Drakemaw belt, 184 after two, 267 after three, out of 75 authored eggs.
// The idle timer only runs out of combat, so an engaged whelp is never yanked
// out of a fight (pinned by tests/dragonkin_whelp_litter.test.ts).
export const DAMAGE_IDLE_DESPAWN_SECONDS = 60;
export const DAMAGE_IDLE_DESPAWN_MOB_IDS = new Set([
  'varkas_boneguard',
  'bound_guardian',
  'dragonkin_whelp',
]);

// A ticking ground hazard (e.g. Consecration). Scheduled by the damage/effect path
// (C1/C4b, still on Sim) and drained here by tickGroundAoEs.
export type GroundAoE = {
  sourceId: number;
  pos: Vec3;
  radius: number;
  min: number;
  max: number;
  remaining: number;
  interval: number;
  tickTimer: number;
  school: string;
  ability: string;
  // The casting ability's stable id (`ability` above is the display NAME, kept
  // for aura/damage attribution); the zone pulse events carry this so the
  // renderer can identify which ground cast is pulsing.
  abilityId: string;
  // Spell Power added per tick, snapshotted at cast time (caster ground AoEs).
  spBonus?: number;
  // Rune of Power (mage choice row): a FRIENDLY zone. When set, each pulse
  // buffs allies inside (+allyBuffPct damage done, refreshed while they stand
  // near) instead of damaging hostiles; min/max are ignored and the pulse
  // draws NO rng (the damage roll is skipped entirely).
  allyBuffPct?: number;
  // Meteor: Ignite each struck enemy for this fraction of the resolved pulse
  // damage (fire_mage.applyIgnite copies the number; no re-roll).
  igniteFrac?: number;
  // Blizzard riders: the per-pulse snare and the Frostglobe cooldown shave.
  slowMult?: number;
  slowDuration?: number;
  orbCdr?: boolean;
  threat?: { flat?: number; mult?: number };
  devotionOnFirstHit?: number;
  devotionGranted?: boolean;
  consecration?: { id: string; duration: number; protectionDamageReduction?: number };
  // Ring of Frost: annular contact trap state. Its duration uses `remaining`;
  // targets are remembered so standing on or re-entering one ring cannot chain-root.
  frostRing?: {
    id: string;
    abilityId: string;
    duration: number;
    freezeDuration: number;
    innerRadius: number;
    triggeredIds: Set<number>;
  };
  // Physical ground zones (Volley) roll armor per struck target, the rule the
  // old channel path applied; combat/hunter_ground_zone.ts owns that pulse.
  armorMitigated?: boolean;
  // Hunter trap (combat/hunter_trap.ts): placed at the owner's feet or aimed
  // point, arms after armRemaining, springs on the first enemy contact, then is
  // consumed. A concealed trap's cues reach only its owner and their group.
  hunterTrap?: {
    abilityId: string;
    armRemaining: number;
    freezeDuration: number;
    triggered: boolean;
    rootInstead?: boolean;
    slowMult?: number;
    slowDuration?: number;
    concealed?: boolean;
    // Bear Trap: the victim bleeds instead of being rooted. Total is resolved
    // (Ranged AP included) when the trap is placed.
    bleed?: { total: number; duration: number; interval: number };
  };
  temporalHourglass?: {
    id: string;
    abilityId: string;
    protectiveDuration: number;
    hostilePveDuration: number;
    hostilePvpDuration: number;
    groundDuration: number;
    healMaxHpPct: number;
    selfCooldownRate: number;
    allyCooldownRate: number;
    createdTick: number;
    sourceOrigin: Vec3;
    sourceZoneId: string;
  };
  spiritBombResidual?: {
    sourceClaim: string | null;
    sourceOrigin: Vec3;
    sourceZoneId: string;
    pulses: number;
  };
  // Spore Burst (combat/druid_spore_burst.ts): a growing mushroom whose fuse is
  // `remaining`; it bursts once when the fuse runs out, then is removed.
  sporeBurst?: SporeBurstGroundState;
};

// A SimEvent or deterministic simulation callback scheduled for a future sim time,
// optionally gated by a live-reference guard checked at fire time.
export type DelayedEvent =
  | { at: number; event: SimEvent; guard?: () => boolean; resolve?: never }
  | { at: number; resolve: () => void; guard?: () => boolean; event?: never };

// In-place vector copy (the engine mutates entity positions; see immutability waiver).
function copyPos(
  dst: { x: number; y: number; z: number },
  src: { x: number; y: number; z: number },
): void {
  dst.x = src.x;
  dst.y = src.y;
  dst.z = src.z;
}

// -------------------------------------------------------------------------
// Entity roster: every add/remove/teleport goes through these so the
// spatial indexes always match the entities map
// -------------------------------------------------------------------------

export function addEntityToRoster(ctx: SimContext, e: Entity): void {
  ctx.entities.set(e.id, e);
  ctx.entityRosterVersion++;
  ctx.grid.insert(e);
  if (e.kind === 'player') ctx.playerGrid.insert(e);
  if (e.templateId === 'dungeon_door' && ctx.dungeonDoorIds) ctx.dungeonDoorIds.push(e.id);
  if (isRiftEntranceTemplate(e.templateId) && ctx.riftPortalIds) ctx.riftPortalIds.push(e.id);
}

export function dropEntityFromRoster(ctx: SimContext, id: number): void {
  ctx.clearEntityMarker(id); // a despawned entity keeps no raid marker
  const e = ctx.entities.get(id);
  if (!e) return;
  ctx.entityRosterVersion++;
  // A corpse about to disappear for good must not leave a live harvester
  // reserving a body that no longer exists (Intentional Gathering, PR3); a
  // no-op for every entity that never carried a reservation.
  cancelCorpseHarvestForCorpse(ctx, e);
  // Paladin-sourced cleanup only when the despawner could have sourced any of
  // it (review 3050): each of these walks the full roster, two with a nested
  // per-aura loop, and a mass-despawn tick paid all three in a world with no
  // paladin in it.
  if (e.kind === 'player' && e.templateId === 'paladin') {
    cleanupPaladinAegis(ctx, id);
    stripSunGodVerdicts(ctx, id);
    stripPaladinDevotionsFromSource(ctx, id);
  }
  // A despawned mob keeps no per-attempt Book of Deeds state: freeInstance,
  // freeDelveRun, and spawnDelveModule drop boss mobs without a kill, so a leaked
  // encounter/taint entry (entity ids are monotonic and never reused) would linger
  // and be re-scanned by the 1 Hz sweep forever. bloatPending is deliberately NOT
  // cleared here: its delayed death-throes blast may still resolve against the
  // already-dropped corpse.
  if (e.kind === 'mob') {
    ctx.deedRuntime.encounters.delete(id);
    ctx.deedRuntime.menderTainted.delete(id);
  }
  ctx.grid.remove(e);
  if (e.kind === 'player') ctx.playerGrid.remove(e);
  // Mirror addEntityToRoster's trigger registries: natural rift portals expire
  // and reopen for the world's whole lifetime, so an unspliced id would leak
  // (and cost the walk-in scan) forever. Doors are never dropped today, but the
  // registries must stay symmetric either way.
  if (isRiftEntranceTemplate(e.templateId) && ctx.riftPortalIds) {
    const at = ctx.riftPortalIds.indexOf(id);
    if (at >= 0) ctx.riftPortalIds.splice(at, 1);
  }
  if (e.templateId === 'dungeon_door' && ctx.dungeonDoorIds) {
    const at = ctx.dungeonDoorIds.indexOf(id);
    if (at >= 0) ctx.dungeonDoorIds.splice(at, 1);
  }
  ctx.entities.delete(id);
}

export function rebucketEntity(ctx: SimContext, e: Entity): void {
  ctx.grid.update(e);
  if (e.kind === 'player') ctx.playerGrid.update(e);
}

// -------------------------------------------------------------------------
// Tick prologue: despawn/decay scan, delayed-event drain, ground-AoE drain
// -------------------------------------------------------------------------

// Top of the entity loop: copy prev pos/facing (movement bookkeeping), age the two
// despawn timers, expire overhead emotes. Collects ids first, then drops AFTER the
// loop so dropEntity never mutates the entities map under the iterator.
export function runDespawnDecay(ctx: SimContext): void {
  const despawnIds: number[] = [];
  for (const e of ctx.entities.values()) {
    // A player whose pose went non-finite since its last step (a forced
    // locomotion arm, a knockback, a teleport) is restored here, ahead of
    // movement; the movement kernel catches its own step in-line. Players
    // only, by design: the freeze class is the player scope plus the client
    // camera, and a NaN mob merely goes inert (every comparison against it
    // reads false) rather than breaking anything.
    if (e.kind === 'player') guardAndReportPose(ctx, e);
    // prevPos / prevFacing hold the last FINITE pose by contract, which is
    // what the finite-pose guard restores from (finite_pose_guard.ts).
    if (isPosFinite(e.pos)) copyPos(e.prevPos, e.pos);
    if (Number.isFinite(e.facing)) e.prevFacing = e.facing;
    if (e.despawnTimer !== undefined) {
      e.despawnTimer -= DT;
      if (e.despawnTimer <= 0) despawnIds.push(e.id);
    }
    if (e.hardDespawnTimer !== undefined) {
      e.hardDespawnTimer -= DT;
      if (e.hardDespawnTimer <= 0 && despawnIds.at(-1) !== e.id) despawnIds.push(e.id);
    }
    if (
      e.kind === 'mob' &&
      DAMAGE_IDLE_DESPAWN_MOB_IDS.has(e.templateId) &&
      !e.dead &&
      !e.inCombat
    ) {
      e.damageIdleDespawnTimer = (e.damageIdleDespawnTimer ?? DAMAGE_IDLE_DESPAWN_SECONDS) - DT;
      if (e.damageIdleDespawnTimer <= 0) despawnIds.push(e.id);
    }
    if (e.overheadEmoteId && ctx.time >= e.overheadEmoteUntil) {
      e.overheadEmoteId = null;
      e.overheadEmoteUntil = 0;
    }
  }
  for (const id of despawnIds) {
    const entity = ctx.entities.get(id);
    if (entity && isTemporaryNecromancyUndead(entity)) ctx.despawnPet(entity);
    else dropEntityFromRoster(ctx, id);
  }
}

// Fire delayed events whose time has come (subject to their guard), keep the rest.
// Iterates in insertion order; reordering events IS drift.
export function drainDelayedEvents(ctx: SimContext): void {
  if (ctx.delayedEvents.length === 0) return;
  const pending: DelayedEvent[] = [];
  for (const delayed of ctx.delayedEvents) {
    if (delayed.at <= ctx.time) {
      if (!delayed.guard || delayed.guard()) {
        if (delayed.resolve) delayed.resolve();
        else ctx.emit(delayed.event);
      }
    } else pending.push(delayed);
  }
  ctx.delayedEvents = pending;
}

// Advance every ground hazard, pulsing it on its interval (the early-tick rng draw)
// and dropping it when expired. pulseGroundAoE stays on Sim (shared entry point) and
// is reached via the seam.
export function tickGroundAoEs(ctx: SimContext): void {
  for (let i = ctx.groundAoEs.length - 1; i >= 0; i--) {
    const effect = ctx.groundAoEs[i];
    const persistentSource = ctx.entities.get(effect.sourceId);
    const hourglassChangedRegion = Boolean(
      effect.temporalHourglass &&
        persistentSource &&
        ((effect.temporalHourglass.sourceOrigin.x <= DUNGEON_X_THRESHOLD &&
          persistentSource.pos.x <= DUNGEON_X_THRESHOLD &&
          effect.temporalHourglass.sourceZoneId !==
            zoneAt(persistentSource.pos.x, persistentSource.pos.z).id) ||
          (persistentSource.pos.x - effect.temporalHourglass.sourceOrigin.x) ** 2 +
            (persistentSource.pos.z - effect.temporalHourglass.sourceOrigin.z) ** 2 >
            300 ** 2),
    );
    if (
      ((effect.frostRing || effect.hunterTrap) && !persistentSource) ||
      ((effect.temporalHourglass || effect.sporeBurst) &&
        (!persistentSource || persistentSource.dead)) ||
      hourglassChangedRegion
    ) {
      ctx.groundAoEs.splice(i, 1);
      continue;
    }
    effect.remaining -= DT;
    if (effect.spiritBombResidual) {
      if (tickSpiritBombResidual(ctx, effect)) {
        const liveIndex = ctx.groundAoEs.indexOf(effect);
        if (liveIndex >= 0) ctx.groundAoEs.splice(liveIndex, 1);
      }
      continue;
    }
    if (effect.frostRing) {
      if (effect.remaining > CAST_COMPLETE_EPS) tickRingOfFrost(ctx, effect);
      if (effect.remaining <= CAST_COMPLETE_EPS) ctx.groundAoEs.splice(i, 1);
      continue;
    }
    if (effect.hunterTrap) {
      if (effect.remaining > CAST_COMPLETE_EPS) tickHunterTrap(ctx, effect);
      if (effect.remaining <= CAST_COMPLETE_EPS || effect.hunterTrap.triggered) {
        ctx.groundAoEs.splice(i, 1);
      }
      continue;
    }
    if (effect.temporalHourglass) {
      if (effect.remaining > CAST_COMPLETE_EPS && tickTemporalHourglassGround(ctx, effect)) {
        ctx.groundAoEs.splice(i, 1);
        continue;
      }
      if (effect.remaining <= CAST_COMPLETE_EPS) ctx.groundAoEs.splice(i, 1);
      continue;
    }
    if (effect.sporeBurst) {
      if (effect.remaining <= CAST_COMPLETE_EPS) {
        ctx.groundAoEs.splice(i, 1);
        burstSporeBurst(ctx, effect);
      }
      continue;
    }
    effect.tickTimer -= DT;
    while (effect.tickTimer <= CAST_COMPLETE_EPS && effect.remaining > CAST_COMPLETE_EPS) {
      effect.tickTimer += effect.interval;
      if (effect.armorMitigated) pulseArmoredGroundAoE(ctx, effect, effect.threat);
      else ctx.pulseGroundAoE(effect, effect.threat);
    }
    if (effect.remaining <= CAST_COMPLETE_EPS) ctx.groundAoEs.splice(i, 1);
  }
}

// -------------------------------------------------------------------------
// Player death / respawn
// -------------------------------------------------------------------------

// The outdoor/dungeon release-spirit flow MOVED to src/sim/spirit.ts (the WoW-style
// ghost loop). The in-delve respawn stays here (delves keep their own bounded
// death rules) and spirit.ts calls into it for delve positions.
// Returns false when no run owns this corpse, so the caller can fall back to the
// graveyard release instead of leaving the player dead with no way out.
export function releaseSpiritInDelve(ctx: SimContext, pid: number): boolean {
  const r = ctx.resolve(pid);
  if (!r?.e.dead) return false;
  const run = ctx.delveRunForPlayer(pid);
  if (!run) return false;
  run.deathsThisRun[pid] = (run.deathsThisRun[pid] ?? 0) + 1;
  // The descent's Candles (delves/descent.ts): a death with a Candle left
  // respawns at the floor entry; a death with none ends the run for the party.
  if (!spendDelveCandle(ctx, run, pid)) {
    r.e.dead = false;
    // Hand back the pet this death took before the eject, which then carries it
    // out to the door beside its owner (delves/delve_pet.ts bringPetToOwner).
    restorePetOnOwnerRevive(ctx, r.e);
    ctx.failDelveRun(run);
    return true;
  }
  const p = r.e;
  p.dead = false;
  // Phoenix Rise (descent Votive): rise where you fell instead of at the entry.
  if (!votiveRespawnInPlace(r.meta.delveBoons)) {
    const entry = ctx.delveModuleEntry(run);
    p.pos = entry;
    p.prevPos = { ...entry };
  }
  rebucketEntity(ctx, p);
  // The Drowned Litany finale: in-flight Tolling Bells and Blackwater Mark
  // puddles must not outlive the death, or the respawned player can be hit
  // (or insta-killed) by an effect that was already active before they died.
  clearDrownedLitanyBellsAndMarks(ctx, run);
  // prevFacing pairs with the forced facing reset (same convention as the graveyard
  // release/revive flow in spirit.ts), or the render-interpolated facing sweeps from
  // the pre-death heading instead of landing on 0 immediately.
  p.facing = 0;
  p.prevFacing = 0;
  // A held movement key at the moment of death must not carry over into the respawned
  // body, or it walks off on its own with no input held (same fix as the graveyard
  // release/revive flow in spirit.ts).
  Object.assign(r.meta.moveInput, emptyMoveInput());
  // The Keeper's Toll persists through a delve death too, and so does a FLASK
  // aura (Masterwrought phase 10: a flask is bought to survive a wipe, so it
  // survives death wherever death is handled). See resurrection.ts
  // aurasSurvivingDeath for the full list; every other aura clears on respawn.
  p.auras = aurasSurvivingDeath(p.auras);
  p.ccDr.clear();
  // playerMods, not raw talentMods: the run's Votives and Omen survive a death.
  recalcPlayerStats(
    p,
    r.meta.cls,
    r.meta.equipment,
    ctx.playerMods(r.meta),
    r.meta.equipmentInstance,
  );
  const respawnPct = delveRespawnPct(r.meta);
  p.hp = Math.max(1, Math.round(p.maxHp * respawnPct));
  p.resource =
    p.resourceType === 'mana'
      ? Math.round(p.maxResource * respawnPct)
      : p.resourceType === 'energy' || p.resourceType === 'focus'
        ? 100
        : 0;
  p.targetId = null;
  p.combatTimer = 99;
  p.inCombat = false;
  // The owner-dead arm of updateDelveCompanion despawns the auto-companion (and
  // clears run.companion) while the player is dead. Re-spawn her here so she is
  // back at the player's side promptly on release, same as a fresh delve entry.
  // Despawn any stale reference first (belt and suspenders: a caller that
  // releases without an intervening tick, e.g. a direct test/parity drive,
  // still has a live run.companion at this point) so the guard on
  // spawnDelveCompanion never no-ops. This draws no rng and does not touch
  // run.companionReviveUsed, so the once-per-run revive boon is unaffected.
  const delve = DELVES[run.delveId];
  if (run.partyKey?.startsWith('solo:') && delve?.autoCompanionId) {
    if (run.companion) ctx.despawnDelveCompanion(run);
    ctx.spawnDelveCompanion(run, pid, delve.autoCompanionId);
  }
  // The delve respawn is a resurrection like any other (spirit.ts reviveAt), so the
  // pet the death took comes back beside its owner: hunter and warlock pets fight in
  // delves (delves/delve_pet.ts). A no-op when the death took no pet.
  restorePetOnOwnerRevive(ctx, p);
  onVotiveRespawn(ctx, p, r.meta.delveBoons);
  ctx.emit({ type: 'respawn', pid });
  return true;
}

// Readout for "/graveyard": names the graveyard this position falls back to. Pure
// (zone lookups only); routed through this.error at the call site, so the S3 i18n
// guard does not see it as a literal emit.
export function graveyardReadout(p: Entity): string {
  const dungeon = dungeonAt(p.pos.x);
  const door = dungeon ? dungeonDoorPos(getActiveWorldContent().objectMoves, dungeon) : p.pos;
  const zone = zoneAt(door.x, door.z);
  const gy = zone.graveyard;
  return `If you fall here, your spirit returns to the ${zone.name} graveyard at (${Math.floor(gy.x)}, ${Math.floor(gy.z)}).`;
}
