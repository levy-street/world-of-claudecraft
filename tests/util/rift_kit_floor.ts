// Shared ranked-rift boss floor harness for the kit suites
// (tests/rift_boss_kit.test.ts phase 1, tests/rift_boss_kit_phase2.test.ts):
// enter a ranked rift whose final floor rolls a given boss, descend to it, and
// engage him with a sturdy GM player (and an optional partner).
import { expect } from 'vitest';
import { BUILTIN_WORLD } from '../../src/sim/data';
import { RIFT_TIER_INFO } from '../../src/sim/rift/portals';
import type { RiftBossKitView } from '../../src/sim/rift/rift_boss_kit/types';
import { generateRiftFloor, isSetPieceSeed, riftFloorCount } from '../../src/sim/rift/rift_gen';
import type { RiftInstance } from '../../src/sim/rift/types';
import { Sim } from '../../src/sim/sim';
import { addThreat } from '../../src/sim/threat';
import type { Entity, RiftTier, SimEvent, WorldContent } from '../../src/sim/types';

export const WORLD: WorldContent = { ...BUILTIN_WORLD, camps: [], npcs: {}, groundObjects: [] };

export function active(sim: Sim): RiftInstance {
  const inst = sim.riftInstances.find((i) => i.partyKey !== null);
  if (!inst) throw new Error('no active rift');
  return inst;
}

export function killTrash(sim: Sim): void {
  const inst = active(sim);
  for (const id of inst.mobIds) {
    if (id === inst.bossId) continue;
    const e = sim.entities.get(id);
    if (e) {
      e.hp = 0;
      e.dead = true;
    }
  }
}

const seedCache = new Map<string, number>();
/** A seed whose final floor rolls `templateId`; `raised` asks for a boss floor
 *  with a raised sanctum tier (a platform: runs.ts liftRiftEntities re-stands
 *  every mob on it each tick). */
export function seedWithFinalBoss(templateId: string, baseLevel: number, raised = false): number {
  const key = `${templateId}:${baseLevel}:${raised}`;
  const hit = seedCache.get(key);
  if (hit !== undefined) return hit;
  for (let s = 1; s < 1500; s++) {
    if (isSetPieceSeed(s)) continue;
    const fc = riftFloorCount(s);
    const floor = generateRiftFloor(s, baseLevel, fc - 1);
    const boss = floor.spawns.find((sp) => sp.boss);
    if (boss?.templateId === templateId && (!raised || floor.platform)) {
      seedCache.set(key, s);
      return s;
    }
  }
  throw new Error(`no seed whose final boss is ${templateId}`);
}

/** Enter a ranked rift of `tier` and descend to its boss floor (the
 *  rift_rank_tuning recipe), with an optional second party member. */
export function bossFloor(
  templateId: string,
  tier: RiftTier,
  opts: {
    partner?: boolean;
    gm?: boolean;
    partnerClass?: 'mage' | 'warrior' | 'priest';
    raised?: boolean;
  } = {},
): { sim: Sim; inst: RiftInstance; boss: Entity; partner: Entity | null } {
  const baseLevel = RIFT_TIER_INFO[tier].baseLevel;
  const seed = seedWithFinalBoss(templateId, baseLevel, opts.raised ?? false);
  const sim = new Sim({
    seed,
    playerClass: 'warrior',
    autoEquip: true,
    devCommands: true,
    world: WORLD,
  });
  sim.enterRift(seed, baseLevel, sim.player.id);
  const inst = active(sim);
  for (let guard = 0; guard < 10 && inst.floorIndex < inst.floorCount - 1; guard++) {
    killTrash(sim);
    inst.litPylons = new Set(inst.pylonIds);
    inst.puzzleSolved = true;
    for (let i = 0; i < 21; i++) {
      sim.player.hp = sim.player.maxHp;
      sim.tick();
    }
    if (inst.descentId === null) break;
    const desc = sim.entities.get(inst.descentId);
    if (!desc) break;
    sim.player.pos = { ...desc.pos };
    sim.tick();
  }
  expect(inst.floorIndex).toBe(inst.floorCount - 1);
  killTrash(sim);
  const boss = sim.entities.get(inst.bossId as number) as Entity;
  expect(boss.templateId).toBe(templateId);
  sim.player.level = baseLevel;
  sim.player.maxHp = 60000;
  sim.player.hp = 60000;
  sim.player.gm = opts.gm ?? true;
  sim.player.pos = { x: boss.pos.x, y: boss.pos.y, z: boss.pos.z + 3 };
  let partner: Entity | null = null;
  if (opts.partner) {
    const pid = sim.addPlayer(opts.partnerClass ?? 'mage', 'Partner', { autoEquip: true });
    partner = sim.entities.get(pid) as Entity;
    partner.level = baseLevel;
    partner.maxHp = 60000;
    partner.hp = 60000;
    partner.gm = opts.gm ?? true;
    partner.pos = { x: boss.pos.x + 2, y: boss.pos.y, z: boss.pos.z + 3 };
    inst.memberIds.add(pid);
    addThreat(boss, pid, 10);
  }
  boss.aiState = 'attack';
  boss.inCombat = true;
  boss.aggroTargetId = sim.player.id;
  addThreat(boss, sim.player.id, 1000);
  sim.drainEvents();
  return { sim, inst, boss, partner };
}

export function run(sim: Sim, seconds: number, keep: Entity[] = []): SimEvent[] {
  const out: SimEvent[] = [];
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    for (const e of keep) if (!e.dead) e.hp = Math.max(e.hp, e.maxHp * 0.5);
    out.push(...sim.tick(), ...sim.drainEvents());
  }
  return out;
}

export function kinds(view: RiftBossKitView | null): string[] {
  return view ? view.effects.map((e) => e.kind) : [];
}

export function seenKinds(events: SimEvent[]): Set<string> {
  const s = new Set<string>();
  for (const ev of events) if (ev.type === 'riftBossKit') for (const k of kinds(ev.view)) s.add(k);
  return s;
}
