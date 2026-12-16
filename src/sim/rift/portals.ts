// Natural (world-spawned) Rift portals and their C/B/A/S rank system.
//
// A portal is the discoverable overworld entrance to one shared RiftEvent. Each
// group entering it receives an independent RiftInstance, while every instance
// points back to the same event and races for its single first-clear claim.
//
// Population policy: every eligible zone runs its own hourly respawn boundary
// (RIFT_PORTAL_ZONE_CYCLE), anchored on that zone's previous opening. At a
// boundary the zone opens a new rift UNLESS its current one is still open, in
// which case the boundary is skipped and the zone is re-judged at the next
// one. A first-cleared (sealed) zone stays empty until the first boundary at
// or after the seal (unless a rank floor holds it, see below), while an uncleared portal
// collapses at RIFT_PORTAL_LIFETIME (an exact multiple of the cycle), which
// lands on a boundary, so its replacement is due immediately. "Still open"
// for this scheduling purpose excludes a WON portal standing only for its
// loot-recovery grace (activeRiftZoneIds skips recoveryOnly entries): the
// zone's next rift is never delayed by a lingering, already-decided entrance,
// even though that entity is still physically standing in the world.
//
// Rank floors (content/rift/rank_floors.ts) sit on top of that cadence: before
// the hourly roll, every scheduler pass checks the minimum open rifts per rank
// (a C rift always in The Farshore and The Willowfen, S, S, A across the
// northern row, at least one of every rank world-wide) and opens any missing
// one AT ONCE with its rank forced, in an empty zone that can roll it. So a
// floor-held rift is replaced the moment it is sealed or collapses; the
// no-instant-refarm rule above applies only to rifts no floor is holding.
//
// Determinism: portal placement uses streams derived only from the realm seed
// and spawn ordinal. They never consume ctx.rng, so enabling Rifts cannot
// perturb combat, loot, or any other pre-existing simulation stream.

import { isBlocked } from '../colliders';
import {
  RIFT_FLOOR_CLEAR_HOLD,
  RIFT_RANK_FLOORS,
  type RiftRankFloor,
} from '../content/rift/rank_floors';
import { STRIP_MAX_X, STRIP_MIN_X, WORLD_MAX_X, WORLD_MIN_X, ZONES, zoneAt } from '../data';
import { createGroundObject } from '../entity';
import { Rng } from '../rng';
import type { SimContext } from '../sim_context';
import { RIFT_TIER_COLORS, type RiftTier, type ZoneDef } from '../types';
import { inWispMazeFootprint } from '../wisp_maze_ground';
import { groundHeight, inGardenMaze, terrainSteepnessAt, WATER_LEVEL } from '../world';
import { riftFx } from './fx';
import {
  planRiftRankFloorSpawn,
  type RiftRecentClear,
  riftFloorsAfterRecentClears,
} from './rank_floors';
import { RIFT_RANK_BASE_LEVEL } from './ranks';
import { generateRiftPlan } from './rift_gen';
import type { RiftEvent } from './types';
import {
  buildHeuristicRiftUpgrade,
  buildRiftDungeonDraft,
  installRiftUpgrade,
} from './upgrader_draft';

export const RIFT_MIN_LEVEL = 20;

export const RIFT_PORTAL_FIRST_AT = 120;
export const RIFT_PORTAL_LIFETIME = 2 * 60 * 60;
/** Each eligible zone gets its own hourly respawn boundary, anchored on the
 * zone's own last opening (NOT tied to RIFT_PORTAL_LIFETIME: a portal can
 * outlive one boundary and still be judged against the next). The lifetime
 * must stay an exact multiple of this cycle so an uncleared portal's collapse
 * lands exactly on a boundary and its replacement is due immediately. */
export const RIFT_PORTAL_ZONE_CYCLE = 60 * 60;
/** Backoff after a deterministic placement failure before rescanning zones. */
export const RIFT_PORTAL_RETRY_DELAY = 60;
/** Completed events retained for history. Each zone's newest event (the
 * cadence anchor riftZoneNextOpenAt reads) is exempt from the trim, so a burst
 * of fast floor refills can never push a sealed zone's anchor out. */
export const RIFT_EVENT_HISTORY_LIMIT = 64;

/** How long a WON rift's portal keeps standing after the clear, so a party that
 * wipes on (or just after) the killing blow with nobody left to resurrect can
 * still release, run back, and walk a ghost in to loot the corpse they already
 * earned (sealNaturalRiftPortalForRecovery). No living entrant can abuse this
 * window to farm the event: enterRift already turns away every living entrant
 * the instant the shared event reads 'cleared', whether or not the portal is
 * still standing; only a dead MEMBER of the winning instance can walk back
 * through it. rift/runs.ts mirrors this as the won-instance empty-timeout, so
 * neither the entrance nor the loot inside it outlives the other. */
export const RIFT_LOOT_RECOVERY_GRACE = 15 * 60;

/** Rank tuning. Rifts pay NO Heroic Marks at any rank (maintainer decision:
 * marks stay a heroic dungeon/raid currency; the rift prize is the clear-time
 * gear ladder, rings, essence, mounts, and coin). baseLevel comes from the
 * canonical rank map in ./ranks.ts, which every difficulty consumer inverts
 * back into the rank. */
export const RIFT_TIER_INFO: Record<RiftTier, { baseLevel: number; color: number }> = {
  C: { baseLevel: RIFT_RANK_BASE_LEVEL.C, color: RIFT_TIER_COLORS.C },
  B: { baseLevel: RIFT_RANK_BASE_LEVEL.B, color: RIFT_TIER_COLORS.B },
  A: { baseLevel: RIFT_RANK_BASE_LEVEL.A, color: RIFT_TIER_COLORS.A },
  S: { baseLevel: RIFT_RANK_BASE_LEVEL.S, color: RIFT_TIER_COLORS.S },
};

const TIERS: readonly RiftTier[] = ['C', 'B', 'A', 'S'];

/** Select a rank from content-authored relative weights. The roll is expected in
 * [0,1), but clamping keeps callers and persisted old values harmless. */
export function riftTierForZone(zone: ZoneDef, roll: number): RiftTier {
  const weights = zone.riftTierWeights;
  let total = 0;
  for (const tier of TIERS) total += Math.max(0, weights?.[tier] ?? 0);
  if (total <= 0) return 'C';
  let cursor = Math.max(0, Math.min(0.999999999, roll)) * total;
  for (const tier of TIERS) {
    cursor -= Math.max(0, weights?.[tier] ?? 0);
    if (cursor < 0) return tier;
  }
  return 'S';
}

/** One currently visible overworld portal. The longer-lived history and race
 * result live in RiftEvent; this record disappears when the entrance closes. */
export interface NaturalRiftPortal {
  id: number;
  eventId: string;
  tier: RiftTier;
  zoneId: string;
  zoneName: string;
  riftName: string;
  seed: number;
  baseLevel: number;
  openedAt: number;
  expiresAt: number;
  position: { x: number; z: number };
  /** Set once this portal's event has been WON: it no longer accepts new
   * instance entrants (enforced by enterRift's cleared-event check, not by
   * this flag) and its remaining `expiresAt` is the RIFT_LOOT_RECOVERY_GRACE
   * loot-recovery window, not the normal portal lifetime. The scheduler
   * excludes it from zone occupancy (activeRiftZoneIds) so a lingering,
   * already-decided portal never delays the zone's next natural rift, and its
   * eventual teardown stays quiet (no second world announce; "has been
   * sealed" already told everyone this rift is done). */
  recoveryOnly?: boolean;
}

interface RiftPortalSpawnOptions {
  /** Force the target zone (the per-zone scheduler); omitted picks by rng. */
  readonly zoneId?: string;
  /** Force the rank (a rank floor); omitted rolls the zone's weights. The roll
   * is still drawn, so a forced rank leaves the rest of the stream unchanged. */
  readonly tier?: RiftTier;
  readonly lifetime?: number;
}

function announce(ctx: SimContext, text: string, color: string): void {
  ctx.emit({ type: 'log', text, color });
}

function portalRng(ctx: SimContext, ordinal: number): Rng {
  return new Rng((ctx.cfg.seed ^ Math.imul(ordinal + 1, 0x9e3779b9) ^ 0xa341316c) >>> 0);
}

export function eligibleRiftZones(): ZoneDef[] {
  return ZONES.filter((zone) => zone.riftPortalEligible && zone.riftTierWeights !== undefined);
}

/** First hourly boundary at or after a rift's close, counted from that rift's
 * own opening. Pure and rng-free: a zone's schedule is a deterministic
 * function of its own event history, never a random draw. `closedAt` equal to
 * a boundary (a rift that runs its full lifetime to collapse) yields that same
 * boundary, i.e. the replacement is due immediately, not one cycle later. */
export function riftZoneBoundaryAfterClose(
  openedAt: number,
  closedAt: number,
  cycle: number = RIFT_PORTAL_ZONE_CYCLE,
): number {
  const elapsed = Math.max(0, closedAt - openedAt);
  // Minus epsilon: sim time accumulates in DT-sized double additions, so an
  // expiry stored as openedAt + LIFETIME can read back a hair PAST the exact
  // boundary (elapsed / cycle = 2.0000000000000004). Without the guard that
  // rounds a collapse up a whole extra cycle and the zone sits empty an
  // extra hour instead of replacing immediately.
  return openedAt + Math.ceil(elapsed / cycle - 1e-9) * cycle;
}

/** The sim-time a zone's rift actually closed, or null while it is still open
 * (portal standing, or a party still racing inside it past its collapse). A
 * sealed rift closes at its first-clear claim; a collapsed one at its expiry. */
function riftEventClosedAt(event: RiftEvent): number | null {
  if (event.status === 'cleared') return event.firstClear?.clearedAt ?? event.expiresAt;
  if (event.status === 'collapsed') return event.expiresAt;
  return null;
}

/** When `zoneId` may open its next portal: the first hourly boundary at or
 * after its previous rift CLOSED (riftZoneBoundaryAfterClose). Derived from
 * the event history alone, so a server restart preserves the cadence without
 * any new persisted state; a zone with no recorded event is due at the world's
 * first-spawn warmup, and a zone whose rift is still open is not due at all
 * (that boundary is skipped and the zone re-judged at the next one). */
export function riftZoneNextOpenAt(ctx: SimContext, zoneId: string): number {
  let last: RiftEvent | null = null;
  for (const event of ctx.riftEvents) {
    if (event.zoneId !== zoneId) continue;
    if (last === null || event.openedAt > last.openedAt) last = event;
  }
  if (last === null) return RIFT_PORTAL_FIRST_AT;
  const closedAt = riftEventClosedAt(last);
  if (closedAt === null) return Number.POSITIVE_INFINITY;
  return riftZoneBoundaryAfterClose(last.openedAt, closedAt);
}

function contentHash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function eventForPortal(ctx: SimContext, portal: NaturalRiftPortal): RiftEvent | null {
  return ctx.riftEvents.find((event) => event.eventId === portal.eventId) ?? null;
}

/** Each zone's newest event, by opening time: the one riftZoneNextOpenAt
 * reads. History trimming and the save projection must never drop it. */
export function newestRiftEventPerZone(events: readonly RiftEvent[]): Set<RiftEvent> {
  const newest = new Map<string, RiftEvent>();
  for (const event of events) {
    const prior = newest.get(event.zoneId);
    if (!prior || event.openedAt > prior.openedAt) newest.set(event.zoneId, event);
  }
  return new Set(newest.values());
}

/** Rifts won inside the floor clear hold, read from the event history (each
 * won event carries its firstClear stamp; a restart rebases it). Bounded by
 * the trimmed history. */
function recentRiftClears(ctx: SimContext): RiftRecentClear[] {
  const out: RiftRecentClear[] = [];
  for (const event of ctx.riftEvents) {
    const at = event.firstClear?.clearedAt;
    if (at !== undefined && ctx.time - at < RIFT_FLOOR_CLEAR_HOLD) {
      out.push({ zoneId: event.zoneId, tier: event.tier });
    }
  }
  return out;
}

function trimEventHistory(ctx: SimContext): void {
  // Floor-held zones refill the moment they close, so completions can pile up
  // faster than one per zone per hour: never trim a zone's newest event, or a
  // sealed zone would lose its cadence anchor and refarm at once.
  const keep = newestRiftEventPerZone(ctx.riftEvents);
  const completed = ctx.riftEvents.filter(
    (event) => (event.status === 'cleared' || event.status === 'collapsed') && !keep.has(event),
  );
  const excess = completed.length - RIFT_EVENT_HISTORY_LIMIT;
  if (excess <= 0) return;
  const remove = new Set(completed.slice(0, excess).map((event) => event.eventId));
  for (let i = ctx.riftEvents.length - 1; i >= 0; i--) {
    if (remove.has(ctx.riftEvents[i].eventId)) ctx.riftEvents.splice(i, 1);
  }
}

/** Recreate the runtime entity/registry side of a persisted open event. Event
 * validation and deadline conversion belong to persistence.ts. */
export function restoreNaturalRiftPortal(ctx: SimContext, event: RiftEvent): number {
  const entity = createGroundObject(
    ctx.nextId++,
    '',
    event.riftName,
    ctx.groundPos(event.position.x, event.position.z),
  );
  entity.templateId = 'rift_portal';
  entity.objectItemId = null;
  entity.lootable = true;
  entity.riftSeed = event.seed;
  entity.riftBaseLevel = event.baseLevel;
  entity.riftTier = event.tier;
  entity.riftEventId = event.eventId;
  ctx.addEntity(entity);
  event.portalId = entity.id;
  ctx.naturalRiftPortals.push({
    id: entity.id,
    eventId: event.eventId,
    tier: event.tier,
    zoneId: event.zoneId,
    zoneName: event.zoneName,
    riftName: event.riftName,
    seed: event.seed,
    baseLevel: event.baseLevel,
    openedAt: event.openedAt,
    expiresAt: event.expiresAt,
    position: { ...event.position },
  });
  return entity.id;
}

/** Spawn one deterministic event. False means no eligible/valid position was
 * available; the cadence scheduler leaves the ordinal pending and retries
 * later, while the floor pass burns it (spawnRankFloorPortal). */
export function spawnNaturalRiftPortal(
  ctx: SimContext,
  ordinal: number,
  options?: RiftPortalSpawnOptions,
): boolean {
  const eligible = eligibleRiftZones();
  if (eligible.length === 0) return false;

  const rng = portalRng(ctx, ordinal);
  const zone =
    options?.zoneId !== undefined
      ? (eligible.find((candidate) => candidate.id === options.zoneId) ?? null)
      : eligible[rng.int(0, eligible.length - 1)];
  if (zone === null) return false;
  const rolledTier = riftTierForZone(zone, rng.next());
  const tier = options?.tier ?? rolledTier;
  const info = RIFT_TIER_INFO[tier];
  const xMin = Math.max(WORLD_MIN_X, zone.xMin ?? STRIP_MIN_X) + 25;
  const xMax = Math.min(WORLD_MAX_X, zone.xMax ?? STRIP_MAX_X) - 25;
  const zMin = zone.zMin + 25;
  const zMax = zone.zMax - 25;
  if (xMin >= xMax || zMin >= zMax) return false;

  let position: { x: number; z: number } | null = null;
  for (let attempt = 0; attempt < 64; attempt++) {
    const x = rng.range(xMin, xMax);
    const z = rng.range(zMin, zMax);
    if (zoneAt(x, z).id !== zone.id) continue;
    if (Math.hypot(x - zone.hub.x, z - zone.hub.z) < zone.hub.radius + 30) continue;
    if (groundHeight(x, z, ctx.cfg.seed) < WATER_LEVEL + 0.5) continue;
    // A portal must open on standable ground: the natural-relief crags make
    // cliffside rolls real, and a portal on one is unreachable or a fall.
    if (terrainSteepnessAt(x, z, ctx.cfg.seed) > 0.9) continue;
    if (isBlocked(ctx.cfg.seed, x, z, 1.5)) continue;
    if (inWispMazeFootprint(x, z, 8)) continue;
    if (inGardenMaze(x, z)) continue;
    position = { x, z };
    break;
  }
  if (position === null) return false;

  const seed = rng.int(1, 1_000_000_000) >>> 0;
  const plan = generateRiftPlan(seed, info.baseLevel);
  const eventId = `rift-${ordinal + 1}-${seed.toString(36)}`;
  const contentId = `procedural-v1:${seed}:${info.baseLevel}`;
  const portalEntity = createGroundObject(
    ctx.nextId++,
    '',
    plan.name,
    ctx.groundPos(position.x, position.z),
  );
  portalEntity.templateId = 'rift_portal';
  portalEntity.objectItemId = null;
  portalEntity.lootable = true;
  portalEntity.riftSeed = seed;
  portalEntity.riftBaseLevel = info.baseLevel;
  portalEntity.riftTier = tier;
  portalEntity.riftEventId = eventId;
  ctx.addEntity(portalEntity);
  riftFx(ctx, position.x, position.z, 'arcane', 'burst', 'rift_portal_spawn');

  const portal: NaturalRiftPortal = {
    id: portalEntity.id,
    eventId,
    tier,
    zoneId: zone.id,
    zoneName: zone.name,
    riftName: plan.name,
    seed,
    baseLevel: info.baseLevel,
    openedAt: ctx.time,
    expiresAt: ctx.time + (options?.lifetime ?? RIFT_PORTAL_LIFETIME),
    position,
  };
  ctx.naturalRiftPortals.push(portal);
  ctx.riftEvents.push({
    eventId,
    ordinal,
    portalId: portal.id,
    status: 'open',
    tier,
    zoneId: zone.id,
    zoneName: zone.name,
    riftName: plan.name,
    seed,
    baseLevel: info.baseLevel,
    openedAt: portal.openedAt,
    expiresAt: portal.expiresAt,
    position: { ...position },
    contentId,
    contentHash: contentHash(`${contentId}:${plan.name}:${plan.floorCount}`),
    contentLocked: false,
    upgradeStatus: 'pending',
    upgrade: null,
    assetPipeline: { status: 'none', jobId: null, requestIds: [] },
    firstClear: null,
  });
  const heuristic = buildHeuristicRiftUpgrade(buildRiftDungeonDraft(seed, info.baseLevel));
  if (heuristic) installRiftUpgrade(ctx, eventId, heuristic, 'heuristic');
  trimEventHistory(ctx);
  announce(ctx, `A ${tier}-rank rift tears open in ${zone.name}!`, '#d9f');
  return true;
}

/** Remove a visible portal. A timed-out entrance becomes collapsed only when no
 * group is inside; active races may finish even after their entry closes. */
export function closeNaturalRiftPortal(
  ctx: SimContext,
  portalId: number,
  outcome: 'sealed' | 'collapsed',
): void {
  const index = ctx.naturalRiftPortals.findIndex((portal) => portal.id === portalId);
  if (index < 0) return;
  const portal = ctx.naturalRiftPortals[index];
  ctx.naturalRiftPortals.splice(index, 1);
  if (ctx.entities.has(portal.id)) ctx.dropEntity(portal.id);

  const event = eventForPortal(ctx, portal);
  if (event) {
    event.portalId = null;
    if (outcome === 'collapsed' && event.status !== 'cleared') {
      const hasLiveInstance = ctx.riftInstances.some(
        (instance) => instance.partyKey !== null && instance.eventId === event.eventId,
      );
      event.status = hasLiveInstance ? 'active' : 'collapsed';
    }
  }
  // A recovery-grace portal (sealNaturalRiftPortalForRecovery) already
  // announced "has been sealed" the instant its run was won; this later
  // teardown (reaped by its shortened expiry in the loop below) is a quiet
  // cleanup, never a second, confusingly-timed world announce.
  if (portal.recoveryOnly) return;
  if (outcome === 'sealed') {
    announce(ctx, `The ${portal.tier}-rank rift in ${portal.zoneName} has been sealed.`, '#9f9');
  } else {
    announce(ctx, `The ${portal.tier}-rank rift in ${portal.zoneName} collapses.`, '#a9c');
  }
}

/** A WON rift's portal does not vanish the instant the boss falls: it keeps
 * standing (still an entity, still walkable) for RIFT_LOOT_RECOVERY_GRACE so
 * the winning party can still release, run back, and walk a ghost in to loot
 * the corpse they already earned if they wipe with nobody left to
 * resurrect. Safe against farming: enterRift denies every LIVING entrant the
 * instant the shared event reads 'cleared', whether or not this portal is
 * still up; only a dead MEMBER of the winning instance can walk back through
 * it (enterRift's own membership + eventId match). Idempotent: a second call
 * on an already-recovery-only portal is a no-op, so a same-tick double
 * completion can never re-extend or re-announce it.
 *
 * Returns whether a portal now stands in recovery-only state. False means
 * there was nothing left to seal (its natural RIFT_PORTAL_LIFETIME already
 * collapsed it, e.g. an unusually long clear): the caller must not promise
 * the party an entrance that no longer exists. */
export function sealNaturalRiftPortalForRecovery(ctx: SimContext, portalId: number): boolean {
  const portal = ctx.naturalRiftPortals.find((candidate) => candidate.id === portalId);
  if (!portal) return false;
  if (portal.recoveryOnly) return true;
  portal.recoveryOnly = true;
  portal.expiresAt = ctx.time + RIFT_LOOT_RECOVERY_GRACE;
  announce(ctx, `The ${portal.tier}-rank rift in ${portal.zoneName} has been sealed.`, '#9f9');
  return true;
}

/** Portals still admitting entrants: a won portal standing only for its
 * loot-recovery grace is excluded from zone occupancy AND from the rank floors. */
function admittingRiftPortals(ctx: SimContext): NaturalRiftPortal[] {
  return ctx.naturalRiftPortals.filter((portal) => !portal.recoveryOnly);
}

function activeRiftZoneIds(ctx: SimContext): Set<string> {
  return new Set(admittingRiftPortals(ctx).map((portal) => portal.zoneId));
}

/** What one floor pass did: opened a rift, tried and failed every zone it
 * could use (the cadence roll must then sit this pass out, or it could fill
 * the zone the floor wanted with a rank the floor did not ask for), or had
 * nothing to do. */
export type RiftFloorPassResult = 'spawned' | 'failed' | 'idle';

/** Open the next rift a rank floor is owed, ignoring zone cadence. A zone
 * whose placement fails is skipped for the rest of this pass and arms the
 * retry backoff, the same as a failed cadence spawn, but unlike a cadence
 * failure it also burns the ordinal: a forced zone's placement rolls depend
 * only on (seed, ordinal), so retrying the same ordinal would fail identically
 * forever and leave the floor unmet until some unrelated spawn advanced it.
 * A later success in the same pass lifts that backoff again (the burned
 * ordinal already made the retry fresh, so nothing is gained by stalling).
 *
 * A displacement plan (planRiftRankFloorSpawn) spawns the floor rift FIRST and
 * only then closes the untouched surplus portal it replaces, so a failed
 * placement never leaves the zone emptier than it was. "Untouched" means its
 * event still reads 'open', no instance points at it, and no entrant was ever
 * turned away for a full pool (contentLocked).
 *
 * `spawn` is the real spawner in production; a unit test passes a fake to
 * force placement failures. */
export function spawnRankFloorPortal(
  ctx: SimContext,
  floors: readonly RiftRankFloor[],
  spawn: typeof spawnNaturalRiftPortal = spawnNaturalRiftPortal,
): RiftFloorPassResult {
  if (floors.length === 0) return 'idle';
  const held = riftFloorsAfterRecentClears(floors, recentRiftClears(ctx));
  const zones = eligibleRiftZones();
  const admitting = admittingRiftPortals(ctx);
  const open = admitting.map((portal) => {
    const event = eventForPortal(ctx, portal);
    return {
      zoneId: portal.zoneId,
      tier: portal.tier,
      untouched:
        event?.status === 'open' &&
        !event.contentLocked &&
        !ctx.riftInstances.some((instance) => instance.eventId === portal.eventId),
    };
  });
  const failed = new Set<string>();
  const backoffBefore = ctx.riftPortalNextAt;
  for (;;) {
    const plan = planRiftRankFloorSpawn(held, open, zones, ctx.riftPortalSpawnCount, failed);
    if (plan === null) return failed.size > 0 ? 'failed' : 'idle';
    const resident = plan.displace
      ? admitting.find((portal) => portal.zoneId === plan.zoneId)
      : undefined;
    const spawned = spawn(ctx, ctx.riftPortalSpawnCount, {
      zoneId: plan.zoneId,
      tier: plan.tier,
    });
    ctx.riftPortalSpawnCount += 1;
    if (spawned) {
      if (failed.size > 0) ctx.riftPortalNextAt = backoffBefore;
      if (resident) {
        // Closed NOW, so its event's close time is this moment, not the
        // future deadline it was opened with.
        const event = eventForPortal(ctx, resident);
        if (event) event.expiresAt = ctx.time;
        resident.expiresAt = ctx.time;
        closeNaturalRiftPortal(ctx, resident.id, 'collapsed');
      }
      return 'spawned';
    }
    failed.add(plan.zoneId);
    ctx.riftPortalNextAt = ctx.time + RIFT_PORTAL_RETRY_DELAY;
  }
}

/** Once-per-second scheduler: each eligible zone is judged against its OWN
 * hourly boundary, gated on its previous rift having CLOSED
 * (riftZoneNextOpenAt). `riftPortalNextAt` survives only as the placement-failure
 * backoff gate (a failed ordinal re-rolls identical positions, so hammering it
 * every second is pointless; another zone's success advances the ordinal and
 * unwedges it). At most ONE portal spawns per pass: a spawn generates a full
 * rift plan plus its upgrade draft (~20 ms), so when many zones fall due in the
 * same second (fresh world, the shared hourly boundary, post-downtime restore)
 * the fill spreads over consecutive seconds instead of blowing the 50 ms tick
 * budget in one go. A failed zone does NOT consume the pass.
 *
 * The rank floors go first and share that one-spawn budget: an unmet floor is
 * filled before any cadence roll, from the first-spawn warmup on a fresh world
 * and at once on a restored one (subject to the restored retry backoff, at
 * most RIFT_PORTAL_RETRY_DELAY). A floor pass that spawned OR failed ends the
 * pass, so the cadence roll never fills a zone a failed floor still wants.
 * `floors` defaults to the shipped table; a cadence test passes [] to judge
 * the hourly schedule in isolation. */
export function updateRiftPortals(
  ctx: SimContext,
  floors: readonly RiftRankFloor[] = RIFT_RANK_FLOORS,
): void {
  if (ctx.tickCount % 20 !== 10) return;

  for (let i = ctx.naturalRiftPortals.length - 1; i >= 0; i--) {
    const portal = ctx.naturalRiftPortals[i];
    if (ctx.time >= portal.expiresAt) closeNaturalRiftPortal(ctx, portal.id, 'collapsed');
  }

  if (ctx.time < ctx.riftPortalNextAt) return;
  // Floors wait out the first-spawn warmup on a FRESH world only. After a
  // restart (sim time restarts near zero, but the restored event history is
  // there) a missing floor rift is owed at once, not two minutes later.
  const floorsLive = ctx.time >= RIFT_PORTAL_FIRST_AT || ctx.riftEvents.length > 0;
  if (floorsLive && spawnRankFloorPortal(ctx, floors) !== 'idle') return;
  const openZoneIds = activeRiftZoneIds(ctx);
  for (const zone of eligibleRiftZones()) {
    if (openZoneIds.has(zone.id)) continue;
    if (ctx.time < riftZoneNextOpenAt(ctx, zone.id)) continue;
    if (!spawnNaturalRiftPortal(ctx, ctx.riftPortalSpawnCount, { zoneId: zone.id })) {
      ctx.riftPortalNextAt = ctx.time + RIFT_PORTAL_RETRY_DELAY;
      continue;
    }
    ctx.riftPortalSpawnCount += 1;
    return;
  }
}
