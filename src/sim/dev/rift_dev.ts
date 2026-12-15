// /dev rift <C|B|A|S> (reached only through handleDevChat, behind the
// ctx.devCommands gate), plus the portal construction /dev portal and
// /dev riftmech share with it.
//
// Like /dev portal, the rift carries no RiftEvent: it plays at the grade's real
// difficulty but stays unranked, and the natural portal schedule never sees it.

import { isBlocked, lineOfSightClear } from '../colliders';
import { WORLD_MAX_X, WORLD_MAX_Z, WORLD_MIN_X, WORLD_MIN_Z } from '../data';
import { createGroundObject } from '../entity';
import { riftFx } from '../rift/fx';
import { RIFT_MIN_LEVEL, riftGroundClear } from '../rift/portals';
import { RIFT_RANK_BASE_LEVEL } from '../rift/ranks';
import { generateRiftPlan } from '../rift/rift_gen';
import type { SimContext } from '../sim_context';
import type { Entity, RiftTier } from '../types';
import { vaultDrawBlocked } from '../vault_craft_gate';

export const MAX_ORDINARY_RIFT_SEED = 1_000_000_000;

export const DEV_RIFT_GRADES: readonly RiftTier[] = ['C', 'B', 'A', 'S'];

// Yards ahead of the player, nearest preference first. All sit outside the
// portal's walk-in radius, so opening one never pulls the player straight in.
const DISTANCES = [5, 4, 6, 7, 8];

export interface DevRiftPortalSpec {
  seed: number;
  baseLevel: number;
  tier: RiftTier;
  x: number;
  z: number;
}

/** Opens an event-less rift portal at (x, z), facing back toward the player. */
export function openDevRiftPortal(
  ctx: SimContext,
  player: Entity,
  { seed, baseLevel, tier, x, z }: DevRiftPortalSpec,
): { portal: Entity; plan: ReturnType<typeof generateRiftPlan> } {
  const plan = generateRiftPlan(seed, baseLevel);
  const portal = createGroundObject(ctx.nextId++, '', plan.name, ctx.groundPos(x, z));
  portal.templateId = 'rift_portal';
  portal.objectItemId = null;
  portal.lootable = true;
  portal.riftSeed = seed;
  portal.riftBaseLevel = baseLevel;
  portal.riftTier = tier;
  portal.facing = player.facing + Math.PI;
  portal.prevFacing = portal.facing;
  ctx.addEntity(portal);
  riftFx(ctx, portal.pos.x, portal.pos.z, 'arcane', 'burst', 'rift_portal_spawn');
  return { portal, plan };
}

/** The spot straight ahead of the player where a rift can stand, or null. */
export function devRiftSpot(ctx: SimContext, player: Entity): { x: number; z: number } | null {
  const seed = ctx.cfg.seed;
  // A town teleport can land inside a prop, where every sight line starts
  // blocked; only the ground checks apply there.
  const embedded = isBlocked(seed, player.pos.x, player.pos.z, 0.05);
  for (const d of DISTANCES) {
    const x = player.pos.x + Math.sin(player.facing) * d;
    const z = player.pos.z + Math.cos(player.facing) * d;
    if (x < WORLD_MIN_X || x > WORLD_MAX_X || z < WORLD_MIN_Z || z > WORLD_MAX_Z) continue;
    if (!riftGroundClear(seed, x, z)) continue;
    if (!embedded && !lineOfSightClear(seed, player.pos, ctx.groundPos(x, z))) continue;
    return { x, z };
  }
  return null;
}

/** Handles /dev rift; false when `raw` is another command. */
export function handleRiftDevChat(ctx: SimContext, raw: string, pid: number): boolean {
  const match = /^\/dev\s+rift(?:\s+(.*?))?\s*$/i.exec(raw);
  if (!match) return false;
  const player = ctx.entities.get(pid);
  if (!player) return true;
  const tier = DEV_RIFT_GRADES.find((grade) => grade === (match[1] ?? '').toUpperCase());
  if (!tier) {
    ctx.error(pid, `[dev] Usage: /dev rift <${DEV_RIFT_GRADES.join('|')}>.`);
    return true;
  }
  if (player.dead) {
    ctx.error(pid, '[dev] You cannot open a rift while dead.');
    return true;
  }
  // The shared "is this player in the open world" predicate: refuses dungeons,
  // raids, delves, rifts, arenas and battlegrounds.
  if (vaultDrawBlocked(ctx, pid)) {
    ctx.error(pid, '[dev] A rift can only open in the open world.');
    return true;
  }
  const spot = devRiftSpot(ctx, player);
  if (!spot) {
    ctx.error(pid, '[dev] No clear ground ahead for a rift. Turn or move, then try again.');
    return true;
  }
  // One per player: the previous entrance closes, and a run already inside it
  // carries on (the natural collapse rule).
  for (const id of [...ctx.entities.values()]
    .filter((e) => e.templateId === 'rift_portal' && e.devSpawnOwnerId === pid)
    .map((e) => e.id)) {
    ctx.dropEntity(id);
  }
  const { portal, plan } = openDevRiftPortal(ctx, player, {
    seed: ctx.rng.int(1, MAX_ORDINARY_RIFT_SEED),
    baseLevel: RIFT_RANK_BASE_LEVEL[tier],
    tier,
    ...spot,
  });
  // Also what closes it when the player leaves (despawnMobsForDev in removePlayer).
  portal.devSpawnOwnerId = pid;
  ctx.emit({
    type: 'log',
    text: `[dev] Opened a rift of grade ${tier} to ${plan.name} (${plan.floorCount} floors, entry from level ${RIFT_MIN_LEVEL}).`,
    color: '#b9f',
    pid,
  });
  return true;
}
