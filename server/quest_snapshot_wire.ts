import { guildContractsView } from '../src/sim/guild_contracts';
import { livePlaytimeSeconds } from '../src/sim/playtime';
import { hauntedPumpkinsFoundView, knockedTodayView } from '../src/sim/seasonal';
import type { PlayerMeta, Sim } from '../src/sim/sim';
import { treasureMapFocusWire } from '../src/sim/treasure_map_focus';
import type { Entity } from '../src/sim/types';
import {
  activePublicWorldQuestTracePids,
  nearbyWorldQuestTraces,
  PUBLIC_WORLD_QUEST_TRACE_RADIUS,
  type PublicTraceCandidate,
  type PublicTraceWorld,
} from '../src/sim/world_quest_trace_public';
import { worldQuestProgressForWire } from '../src/sim/world_quest_trace_wire';

type EmitSelfKey = (key: string, value: unknown) => void;

export type { PublicTraceCandidate };

/** Small activity/progression mirrors must reconcile outside the heavy gate.
 * Session events missed while linkdead are not replayed on resume. Emit explicit
 * null/false clears, and preserve the host's byte-diff and ordering contract. */
export function emitActivitySelfKeys(
  emit: EmitSelfKey,
  sim: Sim,
  meta: PlayerMeta,
  pid: number,
): void {
  // Riding skill: persisted, so the client knows whether to show the riding
  // trainer UI without waiting on a mount/select command to fail. Wire key
  // `mntRtd`; delta-guarded, only changes once (false to true, never back).
  emit('mntRtd', meta.ridingTrained === true ? true : null);
  // Session-only lesson and race state must still reconcile after linkdead:
  // events sent while the socket is absent are not replayed on resume. These
  // self deltas are authoritative and clear stale client mirrors with false/null.
  emit('mntLesson', sim.mountLessonActiveFor(pid));
  emit('mntRace', sim.mountRaceViewFor(pid));
  emit('vehicle', sim.vehicleSessionFor(pid));
  // Book of Deeds: the Renown total and the two selected cosmetic ids
  // (title and nameplate border), cheap scalars diffed per tick (grants land
  // from sim sites that never mark this session dirty, and neither cosmetic
  // echo must wait on the heavy gate).
  emit('renown', meta.renown);
  // Heroic Marks balance (src/sim/heroic_marks.ts): a cheap scalar diffed per
  // tick for the same reason, since a kill, cache or mail take credits it from
  // sim sites that never mark this session dirty.
  emit('hmarks', meta.heroicMarks);
  emit('atitle', meta.activeTitle);
  emit('aborder', meta.activeBorder);
  // Lifetime played time (IWorldProgressionXp.playtimeSeconds), quantized to
  // whole minutes so the serialized form changes about once a minute and the
  // delta gate drops it from every other tick; the sheet displays minutes at
  // most, so no read loses precision.
  emit('ptime', Math.floor(livePlaytimeSeconds(meta, sim.time) / 60) * 60);
  // Seasonal events (src/sim/seasonal/): the running event (realm-wide, null when
  // none) and this character's trick-or-treat knocks for the reset day. Both are
  // tiny and change rarely, so the per-tick delta elides them almost always.
  emit('season', sim.activeSeasonalEvent);
  emit('tot', knockedTodayView(meta, sim.resetDay));
  // This personal ledger is bounded by the GOURDLIGHT_PUMPKINS content catalog.
  emit('hpf', hauntedPumpkinsFoundView(meta));
}
/** Per-viewer, unconditional snapshot suffix: absence is an explicit clear. */
export { activePublicWorldQuestTracePids, PUBLIC_WORLD_QUEST_TRACE_RADIUS };

/** Keep one observed entity as a public trace candidate: it must be an active tracer
 *  within the public trace radius of the viewer (squared distance, as the grid walk has). */
export function collectPublicTraceCandidate(
  tracerPids: ReadonlySet<number>,
  entity: Entity,
  distanceSq: number,
  out: PublicTraceCandidate[],
): void {
  if (
    tracerPids.size > 0 &&
    distanceSq <= PUBLIC_WORLD_QUEST_TRACE_RADIUS * PUBLIC_WORLD_QUEST_TRACE_RADIUS &&
    tracerPids.has(entity.id)
  ) {
    out.push({ player: entity, distance: distanceSq });
  }
}

export function nearbyQuestTraceWireJson(
  world: PublicTraceWorld,
  viewerId: number,
  sharedCandidates?: readonly PublicTraceCandidate[],
): string {
  return `,"qtraces":${JSON.stringify(nearbyWorldQuestTraces(world, viewerId, sharedCandidates))}`;
}

/** Emit the heavy owner-only quest snapshot family through the host's delta gate. */
export function emitQuestSelfKeys(emit: EmitSelfKey, sim: Sim, meta: PlayerMeta): void {
  // qlog carries creditedObjects (the opened-crate per-viewer hide,
  // src/sim/quests/opened_object_view.ts): bounded, personal, on-change.
  emit('qlog', [...meta.questLog.values()]);
  emit('qdone', [...meta.questsDone]);
  emit('wqday', meta.worldQuestCycle);
  emit('wqexp', sim.worldQuestExpiresAtMs);
  emit('wqlog', [...meta.worldQuestLog.values()].map(worldQuestProgressForWire));
  // Faction standing and the daily reroll ride the same owner-only gate: a
  // completion (every worldQuest* event is heavy-self) or a reroll (which bumps
  // wireRev) re-diffs them, and the three-key record is cheap to compare.
  emit('fac', meta.factions);
  emit('facCur', meta.factionCurrencies);
  // Clue Scrolls: the active hunt cursor (null when none). Every hunt
  // transition bumps wireRev (src/sim/clue_scrolls.ts), so the heavy gate
  // re-diffs it the tick it moves; the explicit null clears a finished or
  // abandoned hunt on the client.
  emit('cluh', meta.clueHunt);
  // Treasure maps: the read map (rarity and site only; the vault seed stays
  // server-side). Null clears it. Moves with wireRev like the hunt cursor.
  emit(
    'tmap',
    meta.treasureMap ? { rarity: meta.treasureMap.rarity, siteId: meta.treasureMap.siteId } : null,
  );
  // When another map may be followed, and the dig sites of the maps set aside
  // (at most one per rarity; no seed). Absolute deadlines, so the value moves
  // only with a transition, and each one bumps wireRev.
  emit('tmapf', treasureMapFocusWire(meta));
  // The Allied Hearthstone's bound hub (null while unbound); every bind bumps
  // wireRev (src/sim/content/faction_rewards.ts) so the gate re-diffs it.
  emit('ahs', meta.alliedHearthstoneAttunement ?? null);
  emit('wqrr', meta.worldQuestRerollCycle);
  emit('wqrep', meta.worldQuestReplacements ?? {});
  emit('wkq', meta.weeklyQuest);
  emit('wkexp', sim.weeklyQuestResetAtMs);
  // Lantern Hall's contracts: the week's board and this character's progress on it (every
  // payment bumps wireRev, and a new week re-diffs the board on the next heavy pass).
  emit('gcon', guildContractsView(sim, meta));
}

// force the next snapshot to carry quest state even when a quest command
// changed nothing, so stale client UI converges back to the server's truth
export function resyncQuests(session: {
  lastSent: Record<string, string>;
  selfHeavyDirty: boolean;
}): void {
  delete session.lastSent.qlog;
  delete session.lastSent.qdone;
  session.selfHeavyDirty = true; // ensure the gated heavy block re-runs next snapshot
}

export function resyncDelves(session: { lastSent: Record<string, string> }): void {
  delete session.lastSent.drun;
  delete session.lastSent.dcompanion;
  delete session.lastSent.dmarks;
  delete session.lastSent.dcomp;
  delete session.lastSent.dclears;
  delete session.lastSent.delveDaily;
}
