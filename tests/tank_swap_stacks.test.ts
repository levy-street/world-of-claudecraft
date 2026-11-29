// The held-time tank-swap stacks shared by Ignivar (Molten Armor) and
// Nythraxis (Dread Curse): src/sim/encounters/tank_swap_stacks.ts.
//
// Driven against a minimal SimContext (the module touches only entities,
// applyAura and emit), so every rule is pinned tick-exactly without a world.
// The live encounters, real damage included, are covered in
// tests/ignivar_encounter.test.ts and tests/nythraxis_encounter.test.ts.

import { describe, expect, it } from 'vitest';
import {
  IGNIVAR_FORGE_STRIKE_EVERY,
  IGNIVAR_FORGE_STRIKE_MAX_HP,
  IGNIVAR_MOLTEN_ARMOR_PER_STACK,
  IGNIVAR_MOLTEN_ARMOR_TANK_SWAP_STACKS,
} from '../src/sim/encounters/ignivar';
import {
  enforceNythraxisDreadCurseSwap,
  nythraxisMechanicState,
} from '../src/sim/encounters/nythraxis';
import {
  TANK_SWAP_DROP_SECONDS,
  TANK_SWAP_STACK_SECONDS,
  TANK_SWAP_STACKS,
  type TankSwapAuraSpec,
  tankSwapAuraStacks,
  tankSwapStacks,
  tickTankSwapStacks,
} from '../src/sim/encounters/tank_swap_stacks';
import {
  NYTHRAXIS_DREAD_CURSE_AURA_ID,
  NYTHRAXIS_DREAD_CURSE_EVERY,
  NYTHRAXIS_DREAD_CURSE_TANK_SWAP_STACKS,
  nythraxisDreadCurseAuraSpec,
  nythraxisDreadCurseHitMaxHp,
} from '../src/sim/nythraxis_dread_curse';
import type { SimContext } from '../src/sim/sim_context';
import type { Aura, Entity, SimEvent, TankSwapHold } from '../src/sim/types';

const TICKS_PER_SECOND = 20;
const BOSS_ID = 900;

const SPEC: TankSwapAuraSpec = {
  id: 'test_swap_aura',
  name: 'Test Swap',
  school: 'fire',
  perStack: 0.35,
};

function player(id: number): Entity {
  return {
    id,
    kind: 'player',
    dead: false,
    auras: [] as Aura[],
    pos: { x: 0, y: 0, z: 0 },
  } as unknown as Entity;
}

function rig(playerIds: number[] = [1, 2]) {
  const boss = {
    id: BOSS_ID,
    kind: 'mob',
    aggroTargetId: null,
    spawnPos: { x: 0, y: 0, z: 0 },
  } as unknown as Entity;
  const players = playerIds.map(player);
  const entities = new Map<number, Entity>([[boss.id, boss], ...players.map((p) => [p.id, p])] as [
    number,
    Entity,
  ][]);
  const events: SimEvent[] = [];
  const ctx = {
    entities,
    applyAura: (target: Entity, aura: Aura) => {
      target.auras.push(aura);
    },
    emit: (event: SimEvent) => {
      events.push(event);
    },
  } as unknown as SimContext;
  const holds: TankSwapHold[] = [];
  const living = () => players.filter((p) => !p.dead);
  /** Run `seconds` of ticks; returns how many of them raised the swap call. */
  const run = (
    seconds: number,
    targetId: number | null,
    fighting = true,
    spec: TankSwapAuraSpec = SPEC,
  ): number => {
    let calls = 0;
    const ticks = Math.round(seconds * TICKS_PER_SECOND);
    for (let i = 0; i < ticks; i++) {
      if (tickTankSwapStacks(ctx, boss, holds, spec, living(), targetId, fighting)) calls++;
    }
    return calls;
  };
  const aura = (p: Entity, id = SPEC.id) =>
    p.auras.find((candidate) => candidate.id === id && candidate.sourceId === BOSS_ID);
  return { boss, players, ctx, holds, events, run, aura };
}

describe('held-time tank-swap stacks', () => {
  it('pins the shared tuning literally, and both bosses publish the same swap point', () => {
    expect(TANK_SWAP_STACK_SECONDS).toBe(6);
    expect(TANK_SWAP_DROP_SECONDS).toBe(14);
    expect(TANK_SWAP_STACKS).toBe(3);
    expect(IGNIVAR_MOLTEN_ARMOR_TANK_SWAP_STACKS).toBe(3);
    expect(NYTHRAXIS_DREAD_CURSE_TANK_SWAP_STACKS).toBe(3);
    // The tank swapped out is clean before the new tank reaches the swap
    // point, so the taunt back never lands on live stacks.
    expect(TANK_SWAP_DROP_SECONDS).toBeLessThan(TANK_SWAP_STACKS * TANK_SWAP_STACK_SECONDS);
  });

  it('keeps the big hits at their size and cadence', () => {
    expect(IGNIVAR_FORGE_STRIKE_MAX_HP).toBe(0.35);
    expect(IGNIVAR_FORGE_STRIKE_EVERY).toBe(14);
    expect(NYTHRAXIS_DREAD_CURSE_EVERY).toBe(12);
    expect(nythraxisDreadCurseHitMaxHp('normal')).toBe(0.25);
    expect(nythraxisDreadCurseHitMaxHp('heroic')).toBe(0.3);
  });

  it('gains one stack per 6 s of holding the boss, on the exact tick, with no cap', () => {
    const { players, events, run, aura } = rig();
    const [tank] = players;
    run(6 - 1 / TICKS_PER_SECOND, tank.id);
    expect(aura(tank)).toBeUndefined();
    run(1 / TICKS_PER_SECOND, tank.id);
    expect(aura(tank)).toMatchObject({
      kind: 'vuln_source',
      stacks: 1,
      value: 0.35,
      sourceId: BOSS_ID,
      school: 'fire',
      encounterOwned: true,
    });
    events.length = 0;
    run(6, tank.id);
    expect(aura(tank)).toMatchObject({ stacks: 2, value: 0.7 });
    // The in-place stack gain announces itself (the combat log's reapply).
    expect(events).toEqual([{ type: 'aura', targetId: tank.id, name: SPEC.name, gained: true }]);
    // Far past any old cap of three.
    run(6 * 8, tank.id);
    expect(aura(tank)?.stacks).toBe(10);
    expect(aura(tank)?.value).toBeCloseTo(3.5, 10);
    expect(tankSwapAuraStacks(tank, SPEC.id, BOSS_ID)).toBe(10);
    // Only the holder is marked.
    expect(aura(players[1])).toBeUndefined();
  });

  it('does not gain while the boss keeps his target without fighting it', () => {
    const { players, holds, run, aura } = rig();
    const [tank] = players;
    run(7, tank.id);
    expect(aura(tank)?.stacks).toBe(1);
    // A 30 s transition: the boss keeps his target, the clock stands still.
    run(30, tank.id, false);
    expect(aura(tank)?.stacks).toBe(1);
    expect(holds[0].heldTicks).toBe(7 * TICKS_PER_SECOND);
    // Still no countdown on the holder: nothing is running down.
    expect(aura(tank)?.permanent).toBe(true);
    // The clock resumes where it stopped: 5 more seconds makes 12 held.
    run(5, tank.id);
    expect(aura(tank)?.stacks).toBe(2);
  });

  it('does not gain, and does not drop, while the boss has no target', () => {
    const { players, holds, run, aura } = rig();
    const [tank] = players;
    run(13, tank.id);
    expect(aura(tank)?.stacks).toBe(2);
    run(40, null);
    expect(aura(tank)?.stacks).toBe(2);
    expect(holds).toEqual([{ playerId: tank.id, heldTicks: 13 * TICKS_PER_SECOND, offTicks: 0 }]);
    // A fight with no target never opens a hold for anyone.
    const idle = rig();
    idle.run(30, null);
    expect(idle.holds).toEqual([]);
  });

  it('a threat flicker barely moves the count', () => {
    const { players, run, aura } = rig();
    const [tank, other] = players;
    run(5, tank.id);
    // Two ticks on someone else, then straight back.
    run(2 / TICKS_PER_SECOND, other.id);
    run(1, tank.id);
    expect(aura(tank)?.stacks).toBe(1);
    // The flicker target gained two ticks of held time and no stack.
    expect(aura(other)).toBeUndefined();
  });

  it('drops every stack at once after 14 s off-aggro, with a real countdown until then', () => {
    const { players, holds, events, run, aura } = rig();
    const [tank, other] = players;
    run(18, tank.id);
    expect(aura(tank)).toMatchObject({ stacks: 3, permanent: true });
    run(1, other.id);
    // Off-aggro the aura carries the true time left before the drop.
    expect(aura(tank)?.permanent).toBeUndefined();
    expect(aura(tank)?.duration).toBe(14);
    expect(aura(tank)?.remaining).toBeCloseTo(13, 10);
    expect(aura(tank)?.stacks).toBe(3);
    run(13 - 1 / TICKS_PER_SECOND, other.id);
    expect(aura(tank)?.stacks).toBe(3);
    expect(aura(tank)?.remaining).toBeCloseTo(1 / TICKS_PER_SECOND, 10);
    events.length = 0;
    run(1 / TICKS_PER_SECOND, other.id);
    expect(aura(tank)).toBeUndefined();
    expect(holds.some((hold) => hold.playerId === tank.id)).toBe(false);
    expect(events).toContainEqual({
      type: 'aura',
      targetId: tank.id,
      name: SPEC.name,
      gained: false,
    });
    // The new holder has been counting the whole time: 14 s is two stacks.
    expect(aura(other)?.stacks).toBe(2);
    // Coming back, the old tank starts from zero.
    run(5, tank.id);
    expect(aura(tank)).toBeUndefined();
    run(1, tank.id);
    expect(aura(tank)?.stacks).toBe(1);
  });

  it('regaining aggro before the drop resets the off-aggro clock and keeps the stacks', () => {
    const { players, holds, run, aura } = rig();
    const [tank, other] = players;
    run(12, tank.id);
    run(13, other.id);
    expect(aura(tank)).toMatchObject({ stacks: 2 });
    expect(aura(tank)?.permanent).toBeUndefined();
    run(1, tank.id);
    const hold = holds.find((candidate) => candidate.playerId === tank.id);
    expect(hold?.offTicks).toBe(0);
    expect(aura(tank)).toMatchObject({ stacks: 2, permanent: true });
    // A fresh 13 s off-aggro does not drop them: the clock restarted.
    run(13, other.id);
    expect(aura(tank)?.stacks).toBe(2);
    run(1, other.id);
    expect(aura(tank)).toBeUndefined();
  });

  it('raises the swap call at three stacks and again on every stack past it', () => {
    const { players, run } = rig();
    const [tank] = players;
    expect(run(18 - 1 / TICKS_PER_SECOND, tank.id)).toBe(0);
    expect(run(1 / TICKS_PER_SECOND, tank.id)).toBe(1);
    // No repeat between stacks.
    expect(run(6 - 1 / TICKS_PER_SECOND, tank.id)).toBe(0);
    expect(run(1 / TICKS_PER_SECOND, tank.id)).toBe(1);
    expect(run(18, tank.id)).toBe(3);
  });

  it('applies the per-stack value of each boss and tier', () => {
    expect(IGNIVAR_MOLTEN_ARMOR_PER_STACK).toBe(0.35);
    const normal = nythraxisDreadCurseAuraSpec('normal');
    const heroic = nythraxisDreadCurseAuraSpec('heroic');
    expect(normal.perStack).toBe(0.35);
    expect(heroic.perStack).toBe(0.5);
    for (const [spec, perStack, hit] of [
      [normal, 0.35, 0.25],
      [heroic, 0.5, 0.3],
    ] as const) {
      const { players, run, aura } = rig();
      run(12, players[0].id, true, spec);
      expect(aura(players[0], NYTHRAXIS_DREAD_CURSE_AURA_ID)).toMatchObject({
        name: 'Dread Curse',
        kind: 'vuln_source',
        school: 'shadow',
        stacks: 2,
        value: 2 * perStack,
        // The hit fraction rides the aura for the tooltip.
        value2: hit,
      });
    }
  });

  it('drops a hold with its aura when the tank dies or leaves the fight', () => {
    const { boss, players, ctx, holds, run, aura } = rig();
    const [tank, other] = players;
    run(12, tank.id);
    expect(aura(tank)?.stacks).toBe(2);
    // Left the room: no longer among the living raiders the driver passes.
    tickTankSwapStacks(ctx, boss, holds, SPEC, [other], other.id, true);
    expect(aura(tank)).toBeUndefined();
    expect(holds.map((hold) => hold.playerId)).toEqual([other.id]);
    run(12, other.id);
    // Dead but still listed by the driver: the dead check itself drops it.
    other.dead = true;
    tickTankSwapStacks(ctx, boss, holds, SPEC, players, tank.id, true);
    expect(aura(other)).toBeUndefined();
    expect(holds.map((hold) => hold.playerId)).toEqual([tank.id]);
  });

  it('counts whole ticks: tankSwapStacks is an exact integer division', () => {
    expect(tankSwapStacks({ playerId: 1, heldTicks: 119, offTicks: 0 })).toBe(0);
    expect(tankSwapStacks({ playerId: 1, heldTicks: 120, offTicks: 0 })).toBe(1);
    expect(tankSwapStacks({ playerId: 1, heldTicks: 359, offTicks: 0 })).toBe(2);
    expect(tankSwapStacks({ playerId: 1, heldTicks: 360, offTicks: 0 })).toBe(3);
  });
});

describe('Dread Curse swap rule: the boss stays on the tank with fewer stacks', () => {
  function curse(target: Entity, stacks: number): void {
    target.auras = target.auras.filter((aura) => aura.id !== NYTHRAXIS_DREAD_CURSE_AURA_ID);
    if (stacks > 0) {
      target.auras.push({
        id: NYTHRAXIS_DREAD_CURSE_AURA_ID,
        sourceId: BOSS_ID,
        stacks,
      } as unknown as Aura);
    }
  }

  function swapRig(priorStacks: number, heldStacks: number) {
    const { boss, players, ctx } = rig();
    const [prior, held] = players;
    curse(prior, priorStacks);
    curse(held, heldStacks);
    const ms = nythraxisMechanicState({} as NonNullable<Entity['nythraxis']>);
    ms.dreadCurseHolderId = prior.id;
    boss.aggroTargetId = held.id;
    enforceNythraxisDreadCurseSwap(ctx, boss, ms);
    return { boss, prior, held, ms };
  }

  it('lets a taunt through onto the tank with fewer stacks', () => {
    // The real swap: the clean tank taunts off the tank at three.
    const { boss, held, ms } = swapRig(3, 0);
    expect(boss.aggroTargetId).toBe(held.id);
    expect(ms.dreadCurseHolderId).toBe(held.id);
  });

  it('refuses a taunt back by the tank who still carries more stacks', () => {
    // The new holder already has a stack of their own (the old rule only
    // refused while the settled holder had none, which lasts 6 s now).
    const { boss, prior, ms } = swapRig(1, 3);
    expect(boss.aggroTargetId).toBe(prior.id);
    expect(ms.dreadCurseHolderId).toBe(prior.id);
    const clean = swapRig(0, 2);
    expect(clean.boss.aggroTargetId).toBe(clean.prior.id);
  });

  it('lets a taunt through on a tie', () => {
    const tied = swapRig(2, 2);
    expect(tied.boss.aggroTargetId).toBe(tied.held.id);
    expect(tied.ms.dreadCurseHolderId).toBe(tied.held.id);
    const bothClean = swapRig(0, 0);
    expect(bothClean.boss.aggroTargetId).toBe(bothClean.held.id);
  });

  it('never hands the boss back to a prior holder who is dead', () => {
    const { boss, players, ctx } = rig();
    const [prior, held] = players;
    curse(held, 3);
    prior.dead = true;
    const ms = nythraxisMechanicState({} as NonNullable<Entity['nythraxis']>);
    ms.dreadCurseHolderId = prior.id;
    boss.aggroTargetId = held.id;
    enforceNythraxisDreadCurseSwap(ctx, boss, ms);
    expect(boss.aggroTargetId).toBe(held.id);
    expect(ms.dreadCurseHolderId).toBe(held.id);
  });
});
