// Ossenth's role rules (src/sim/rift/rift_boss_kit/necro_roles.ts) and the cost of
// Burst (necro.ts boneBurst): the Skeletal Curse takes damage dealers only, the tank
// and the healer are never Grave Divide bones together, and every Burst in a Divide
// heals Ossenth more than the last.
import { describe, expect, it } from 'vitest';
import type { Role } from '../src/sim/content/talents';
import { TALENTS } from '../src/sim/content/talents';
import {
  boneBurst,
  startDivide,
  startSkeleton,
  tickNecroEffects,
} from '../src/sim/rift/rift_boss_kit/necro';
import {
  curseTargets,
  necroRoles,
  pickDivideBones,
} from '../src/sim/rift/rift_boss_kit/necro_roles';
import { Rng } from '../src/sim/rng';
import type { Entity } from '../src/sim/types';
import { bossFloor } from './util/rift_kit_floor';

const room = (...roles: Role[]) => roles.map((role, i) => ({ id: i + 1, role }));
const ids = (specs: { id: number }[]) => specs.map((s) => s.id);

describe('necro roles', () => {
  it('the curse may take damage dealers only', () => {
    const specs = room('tank', 'healer', 'dps', 'dps', 'dps');
    expect(curseTargets(ids(specs), necroRoles(specs, 1), false)).toEqual([3, 4, 5]);
    // A damage dealer who pulled Ossenth off a real tank is still a damage dealer.
    expect(curseTargets(ids(specs), necroRoles(specs, 3), false)).toEqual([3, 4, 5]);
    const noDps = room('tank', 'healer');
    expect(curseTargets(ids(noDps), necroRoles(noDps, 1), false)).toEqual([]);
  });

  it('with no tank spec the damage dealer holding him is the tank, never the healer', () => {
    const specs = room('dps', 'dps', 'healer');
    expect(curseTargets(ids(specs), necroRoles(specs, 1), false)).toEqual([2]);
    expect(necroRoles(specs, 3).get(3)).toBe('healer');
  });

  it.each(['tank', 'healer', 'dps'] as const)('a lone %s still gets the curse', (role) => {
    const specs = room(role);
    expect(curseTargets([1], necroRoles(specs, 1), true)).toEqual([1]);
  });

  it.each([
    ['a standard five', room('tank', 'healer', 'dps', 'dps', 'dps')],
    ['a pair', room('tank', 'healer')],
    ['two healers', room('tank', 'healer', 'healer', 'dps', 'dps')],
    ['three healers', room('tank', 'healer', 'healer', 'healer', 'dps')],
    ['two tanks', room('tank', 'tank', 'healer', 'dps', 'dps')],
  ])('%s: neither window ever holds a tank and a healer', (_name, specs) => {
    const roles = necroRoles(specs, 1);
    const firstRoles = new Set<string>();
    for (let seed = 1; seed <= 200; seed++) {
      const rng = new Rng(seed);
      const int = (lo: number, hi: number) => rng.int(lo, hi);
      const first = pickDivideBones(ids(specs), Math.floor(specs.length / 2), roles, int);
      const rest = ids(specs).filter((id) => !first.includes(id));
      const second = pickDivideBones(rest, 3, roles, int);
      for (const bones of [first, second]) {
        expect(bones.length).toBeGreaterThan(0);
        const worn = bones.map((id) => roles.get(id));
        expect(worn.includes('tank') && worn.includes('healer')).toBe(false);
      }
      // Everyone still takes one turn.
      expect([...first, ...second].sort()).toEqual(ids(specs));
      firstRoles.add(first.some((id) => roles.get(id) === 'tank') ? 'tank' : 'healer');
    }
    // Either role may go first whenever both fit the smaller window.
    if (specs.filter((s) => s.role === 'healer').length <= Math.floor(specs.length / 2))
      expect(firstRoles.size).toBe(2);
  });
});

/** A real group on his floor, specced by role. The first player is the warrior the
 *  harness made, so `roles` starts with the tank. */
function groupOnOssenth(roles: Role[] = ['tank', 'healer', 'dps', 'dps', 'dps']) {
  const { sim, inst, boss } = bossFloor('rift_boss_necro', 'B');
  const CLASS = { tank: 'warrior', healer: 'priest', dps: 'mage' } as const;
  const players = roles.map((role, i) => {
    const cls = CLASS[role];
    const e =
      i === 0
        ? sim.player
        : (sim.entities.get(sim.addPlayer(cls, `Member${i}`, { autoEquip: false })) as Entity);
    e.level = 20;
    e.gm = true;
    e.pos = { ...sim.player.pos };
    inst.memberIds.add(e.id);
    const spec = TALENTS[cls].specs.find((s) => s.role === role)?.id as string;
    expect(sim.setSpec(spec, e.id)).toBe(true);
    return e;
  });
  sim.tick();
  const state = inst.riftBossKit;
  if (!state) throw new Error('kit did not start');
  const of = (role: Role) => players.filter((_p, i) => roles[i] === role);
  const divide = () => {
    const dv = state.effects.find((e) => e.kind === 'divide');
    if (dv?.kind !== 'divide') throw new Error('no divide');
    return dv;
  };
  /** Close the current window now. */
  const swap = () => {
    divide().remaining = 0.01;
    tickNecroEffects(sim.ctx, inst, boss, state, players);
    expect(divide().window).toBe(2);
  };
  return { sim, inst, boss, state, players, of, divide, swap };
}

describe('Ossenth in a real group', () => {
  it('the curse never lands on the tank or the healer', () => {
    const { sim, boss, state, of, players } = groupOnOssenth();
    const hit = new Set<number>();
    for (let i = 0; i < 40; i++) {
      for (const p of players) p.riftKitForm = undefined;
      state.effects = [];
      expect(startSkeleton(sim.ctx, boss, state, players, false)).toBe(true);
      const sk = state.effects.find((e) => e.kind === 'skeleton');
      hit.add(sk?.targetId as number);
    }
    expect([...hit].sort((a, b) => a - b)).toEqual(
      of('dps')
        .map((p) => p.id)
        .sort((a, b) => a - b),
    );
  });

  it('each Burst in a Divide heals him more, and the next Divide starts over', () => {
    const { sim, boss, state, of, players } = groupOnOssenth();
    const [tank] = of('tank');
    const [healer] = of('healer');
    for (const expected of [
      [0.02, 0.04],
      [0.02, 0.04],
    ]) {
      boss.hp = Math.round(boss.maxHp * 0.5);
      expect(startDivide(sim.ctx, boss, state, players)).toBe(true);
      const dv = state.effects.find((e) => e.kind === 'divide');
      if (dv?.kind !== 'divide') throw new Error('no divide');
      expect(dv.skeletonIds).toHaveLength(2);
      expect(dv.skeletonIds.includes(tank.id)).not.toBe(dv.skeletonIds.includes(healer.id));
      const bones = [...dv.skeletonIds].map((id) => sim.entities.get(id) as Entity);
      bones.forEach((p, i) => {
        const before = boss.hp;
        expect(boneBurst(sim.ctx, p)).toBe(true);
        expect(boss.hp - before).toBe(Math.round(boss.maxHp * expected[i]));
        expect(p.riftKitForm).toBeUndefined();
      });
      state.effects = [];
      state.divideReturned = undefined;
    }
  });

  it('Burst never heals him past full', () => {
    const { sim, boss, state, players } = groupOnOssenth();
    boss.hp = boss.maxHp - 1;
    startDivide(sim.ctx, boss, state, players);
    const p = players.find((q) => q.riftKitForm === 'divide') as Entity;
    expect(boneBurst(sim.ctx, p)).toBe(true);
    expect(boss.hp).toBe(boss.maxHp);
  });

  it("a group's last survivor is not solo: the curse spares a healer left alone", () => {
    const { sim, inst, boss, state, of, players } = groupOnOssenth();
    const [healer] = of('healer');
    for (const p of players) if (p !== healer) p.dead = true;
    // He has turned to the survivor.
    boss.threat.clear();
    boss.threat.set(healer.id, 1000);
    boss.aggroTargetId = healer.id;
    for (const k of Object.keys(state.timers)) state.timers[k] = k === 'skeleton' ? 0.05 : 999;
    state.busy = null;
    state.spacing = 0;
    for (let i = 0; i < 5; i++) sim.tick();
    expect(inst.riftBossKit).toBe(state);
    // The clock fired (and waits again), yet nobody was taken.
    expect(state.timers.skeleton).toBeGreaterThan(1);
    expect(healer.riftKitForm).toBeUndefined();
  });

  it('the swap keeps the roles apart when both are still waiting for their turn', () => {
    // Three of each: neither role fits the first window, so both reach the second.
    const { sim, boss, state, players, of, divide, swap } = groupOnOssenth([
      'tank',
      'tank',
      'tank',
      'healer',
      'healer',
      'healer',
    ]);
    const tanks = of('tank').map((p) => p.id);
    for (let i = 0; i < 12; i++) {
      expect(startDivide(sim.ctx, boss, state, players)).toBe(true);
      swap();
      const bones = divide().skeletonIds;
      expect(bones.length).toBeGreaterThan(0);
      const worn = bones.filter((id) => tanks.includes(id)).length;
      expect([0, bones.length]).toContain(worn);
      for (const p of players) p.riftKitForm = undefined;
      state.effects = [];
    }
  });

  it('the Burst price carries over the swap', () => {
    const { sim, boss, state, players, divide, swap } = groupOnOssenth();
    startDivide(sim.ctx, boss, state, players);
    const burst = () => {
      boss.hp = Math.round(boss.maxHp * 0.5);
      const before = boss.hp;
      expect(boneBurst(sim.ctx, sim.entities.get(divide().skeletonIds[0]) as Entity)).toBe(true);
      return boss.hp - before;
    };
    expect(burst()).toBe(Math.round(boss.maxHp * 0.02));
    swap();
    expect(burst()).toBe(Math.round(boss.maxHp * 0.04));
  });

  it('the sim itself refuses a Burst under the Skeletal Curse', () => {
    const { sim, boss, state, players } = groupOnOssenth();
    boss.hp = Math.round(boss.maxHp * 0.5);
    const before = boss.hp;
    expect(startSkeleton(sim.ctx, boss, state, players, false)).toBe(true);
    const cursed = players.find((p) => p.riftKitForm === 'curse') as Entity;
    expect(boneBurst(sim.ctx, cursed)).toBe(false);
    expect(cursed.riftKitForm).toBe('curse');
    expect(boss.hp).toBe(before);
  });
});
