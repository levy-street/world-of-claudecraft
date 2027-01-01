// Ossenth's role rules (src/sim/rift/rift_boss_kit/necro_roles.ts) and the cost of
// Burst (necro.ts boneBurst): the Skeletal Curse takes damage dealers only, the tank
// and the healer are never Grave Divide bones together, and every Burst in a Divide
// heals Ossenth more than the last.
import { describe, expect, it } from 'vitest';
import type { Role } from '../src/sim/content/talents';
import { TALENTS } from '../src/sim/content/talents';
import { boneBurst, startDivide, startSkeleton } from '../src/sim/rift/rift_boss_kit/necro';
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
    expect(curseTargets(ids(specs), necroRoles(specs, 1))).toEqual([3, 4, 5]);
    // A damage dealer who pulled Ossenth off a real tank is still a damage dealer.
    expect(curseTargets(ids(specs), necroRoles(specs, 3))).toEqual([3, 4, 5]);
    const noDps = room('tank', 'healer');
    expect(curseTargets(ids(noDps), necroRoles(noDps, 1))).toEqual([]);
  });

  it('with no tank spec the damage dealer holding him is the tank, never the healer', () => {
    const specs = room('dps', 'dps', 'healer');
    expect(curseTargets(ids(specs), necroRoles(specs, 1))).toEqual([2]);
    expect(necroRoles(specs, 3).get(3)).toBe('healer');
  });

  it.each(['tank', 'healer', 'dps'] as const)('a lone %s still gets the curse', (role) => {
    const specs = room(role);
    expect(curseTargets([1], necroRoles(specs, 1))).toEqual([1]);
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

/** A real five: warrior tank, priest healer, three damage dealers, on his floor. */
function fiveOnOssenth() {
  const floor = bossFloor('rift_boss_necro', 'B', { partner: true, partnerClass: 'priest' });
  const { sim, inst, boss } = floor;
  const tank = sim.player;
  const healer = floor.partner as Entity;
  const spec = (cls: 'warrior' | 'priest' | 'mage', role: Role) =>
    TALENTS[cls].specs.find((s) => s.role === role)?.id as string;
  for (const e of [tank, healer]) e.level = 20;
  expect(sim.setSpec(spec('warrior', 'tank'), tank.id)).toBe(true);
  expect(sim.setSpec(spec('priest', 'healer'), healer.id)).toBe(true);
  const dps: Entity[] = [];
  for (let i = 0; i < 3; i++) {
    const e = sim.entities.get(sim.addPlayer('mage', `Mage${i}`, { autoEquip: false })) as Entity;
    e.pos = { ...healer.pos };
    e.gm = true;
    inst.memberIds.add(e.id);
    dps.push(e);
  }
  sim.tick();
  const state = inst.riftBossKit;
  if (!state) throw new Error('kit did not start');
  return { sim, boss, state, tank, healer, dps, players: [tank, healer, ...dps] };
}

describe('Ossenth in a real five', () => {
  it('the curse never lands on the tank or the healer', () => {
    const { sim, boss, state, dps, players } = fiveOnOssenth();
    const hit = new Set<number>();
    for (let i = 0; i < 40; i++) {
      for (const p of players) p.riftKitForm = undefined;
      state.effects = [];
      expect(startSkeleton(sim.ctx, boss, state, players)).toBe(true);
      const sk = state.effects.find((e) => e.kind === 'skeleton');
      hit.add(sk?.targetId as number);
    }
    expect([...hit].sort((a, b) => a - b)).toEqual(dps.map((p) => p.id).sort((a, b) => a - b));
  });

  it('each Burst in a Divide heals him more, and the next Divide starts over', () => {
    const { sim, boss, state, tank, healer, players } = fiveOnOssenth();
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
    const { sim, boss, state, players } = fiveOnOssenth();
    boss.hp = boss.maxHp - 1;
    startDivide(sim.ctx, boss, state, players);
    const p = players.find((q) => q.riftKitForm === 'divide') as Entity;
    expect(boneBurst(sim.ctx, p)).toBe(true);
    expect(boss.hp).toBe(boss.maxHp);
  });
});
