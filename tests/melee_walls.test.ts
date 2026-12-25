// Melee stops at the walls and shut gates of dungeons, raids and rifts
// (src/sim/melee_walls.ts), for a player and for a mob alike. The dungeon half
// stands a paladin against Gravewyrm Sanctum's sealed Vault Ward, two yards
// from Grand Necromancer Velkhar on the other side; the rift half probes a
// bare wall published as a rift floor.

import { afterEach, describe, expect, it } from 'vitest';
import {
  allocRiftCollisionToken,
  type Collider,
  clearRiftRegion,
  setRiftRegion,
} from '../src/sim/colliders';
import { ABILITIES, DUNGEONS, riftInstanceOrigin } from '../src/sim/data';
import { clearDungeonGateStateForTest } from '../src/sim/instances/dungeon_gate_state';
import { dungeonGateState } from '../src/sim/instances/dungeon_gates';
import { enterDungeon } from '../src/sim/instances/dungeons';
import { meleeWallBetween } from '../src/sim/melee_walls';
import { tryMobMeleeSwingInRange } from '../src/sim/mob/combat_profile';
import { Sim } from '../src/sim/sim';
import {
  type AbilityDef,
  type DungeonGateDef,
  dist2d,
  type Entity,
  MELEE_RANGE,
} from '../src/sim/types';
import { WORLD_SEED } from '../src/sim/world_seed';

const GRAVEWYRM_SANCTUM_ID = 'gravewyrm_sanctum';
const WARD = DUNGEONS[GRAVEWYRM_SANCTUM_ID].gates?.find(
  (g) => g.id === 'vault_ward',
) as DungeonGateDef;

/** The paladin just outside the Vault Ward, Velkhar just inside it, in reach. */
function atTheWard(sealed: boolean) {
  const sim = new Sim({ seed: 7, playerClass: 'paladin', autoEquip: true, devCommands: true });
  sim.setPlayerLevel(20);
  const ctx = sim.ctx;
  const player = sim.player;
  expect(enterDungeon(ctx, GRAVEWYRM_SANCTUM_ID, player.id, true)).toBe(true);
  const inst = ctx.instances.find(
    (slot) => slot.partyKey !== null && slot.dungeonId === GRAVEWYRM_SANCTUM_ID,
  );
  if (!inst) throw new Error('no Gravewyrm Sanctum claim');
  const boss = inst.mobIds
    .map((id) => ctx.entities.get(id))
    .find((e) => e?.templateId === 'grand_necromancer_velkhar') as Entity;
  const origin = ctx.instanceOriginOf(inst);
  // The rooms before the ward are cleared, so its door stands open.
  for (const id of inst.mobIds) {
    const mob = ctx.entities.get(id);
    if (mob && mob !== boss && !mob.dead) ctx.handleDeath(mob, null);
  }
  sim.tick();
  expect(dungeonGateState(ctx, inst, WARD)).toBe('open');
  const put = (e: Entity, z: number): void => {
    e.pos = ctx.groundPos(origin.x + WARD.x, origin.z + z);
    e.prevPos = { ...e.pos };
    ctx.rebucket(e);
  };
  player.maxHp = player.hp = 1_000_000;
  boss.maxHp = boss.hp = 1_000_000;
  if (sealed) {
    // The pull, with the boss brought to his own doorway: the ward shuts.
    put(player, boss.pos.z - origin.z - 6);
    ctx.dealDamage(player, boss, 500, false, 'physical', null, 'hit');
    put(player, WARD.z - 2);
    put(boss, WARD.z + 2);
    sim.tick();
    expect(dungeonGateState(ctx, inst, WARD)).toBe('sealed');
  }
  put(player, WARD.z - 2);
  put(boss, WARD.z + 2);
  expect(dist2d(player.pos, boss.pos)).toBeLessThan(MELEE_RANGE);
  player.targetId = boss.id;
  player.facing = 0;
  player.swingTimer = boss.swingTimer = 0;
  return { sim, ctx, player, boss };
}

describe('melee through a dungeon gate', () => {
  afterEach(() => clearDungeonGateStateForTest());

  it('a shut gate stops the player swing, and an open one lets it through', () => {
    for (const sealed of [true, false]) {
      const { sim, player, boss } = atTheWard(sealed);
      player.autoAttack = true;
      sim.tick();
      expect(player.swingTimer > 0, sealed ? 'sealed' : 'open').toBe(!sealed);
      clearDungeonGateStateForTest();
      expect(boss.dead).toBe(false);
    }
  });

  it('a shut gate blocks a melee ability, and an open one does not', () => {
    const melee: AbilityDef = {
      ...Object.values(ABILITIES)[0],
      requiresTarget: true,
      school: 'physical',
      range: MELEE_RANGE,
    };
    for (const sealed of [true, false]) {
      const { ctx, player, boss } = atTheWard(sealed);
      expect(ctx.lineOfSightBlocked(player, boss, melee)).toBe(sealed);
      clearDungeonGateStateForTest();
    }
  });

  it('a shut gate stops the mob swing, and an open one lets it through', () => {
    for (const sealed of [true, false]) {
      const { ctx, player, boss } = atTheWard(sealed);
      expect(tryMobMeleeSwingInRange(ctx, boss, player)).toBe(!sealed);
      expect(boss.swingTimer > 0).toBe(!sealed);
      clearDungeonGateStateForTest();
    }
  });
});

describe('meleeWallBetween', () => {
  it('stops at a rift wall but not at a low prop, and is off in the open world', () => {
    const origin = riftInstanceOrigin(0, 0);
    const token = allocRiftCollisionToken();
    const wall: Collider = { type: 'obb', x: 0, z: 0, hw: 4, hd: 0.5, rot: 0 };
    const between = () =>
      meleeWallBetween(
        WORLD_SEED,
        { x: origin.x, z: origin.z - 2 },
        { x: origin.x, z: origin.z + 2 },
        token,
      );
    setRiftRegion(token, origin.x, origin.z, [wall]);
    expect(between()).toBe(true);
    setRiftRegion(token, origin.x, origin.z, [{ ...wall, moveTopY: 0.9, standable: true }]);
    expect(between()).toBe(false);
    setRiftRegion(token, origin.x, origin.z, [{ ...wall, cameraTopY: 0.9 }]);
    expect(between()).toBe(false);
    clearRiftRegion(token, origin.x, origin.z);
    expect(meleeWallBetween(WORLD_SEED, { x: 0, z: 0 }, { x: 0, z: 4 })).toBe(false);
  });
});
