import { describe, expect, it } from 'vitest';
import { updateAuras } from '../src/sim/combat/auras';
import { dropSelfFromHostileFocus } from '../src/sim/combat/effect_dispatch';
import { Sim } from '../src/sim/sim';
import { ECHO_ID, VOIDSONG_ID } from '../src/sim/voidsong';

function setup() {
  const sim = new Sim({ seed: 517, playerClass: 'priest', autoEquip: false });
  sim.setPlayerLevel(20);
  sim.addItem(VOIDSONG_ID, 1);
  sim.equipItem(VOIDSONG_ID);
  const p = sim.player;
  p.inCombat = true;
  p.maxHp = 10000;
  p.hp = 1000;
  const echo = () => p.auras.find((a) => a.id === ECHO_ID);
  const heal = (amount: number) => sim.ctx.applyHeal(p, p, amount, 'Heal', null, false);
  const tick = (n = 100) => {
    for (let i = 0; i < n; i++) updateAuras(sim.ctx, p);
  };
  return { sim, p, echo, heal, tick };
}

describe('Echo of Grace', () => {
  it('credits only real healing, carries fractions across small HoTs and caps at 500', () => {
    const { sim, p, echo, heal, tick } = setup();
    p.inCombat = false;
    heal(100);
    expect(echo()).toBeUndefined();
    p.inCombat = true;
    p.hp = p.maxHp;
    heal(500);
    expect(echo()).toBeUndefined();
    p.hp -= 9;
    heal(100);
    expect(echo()?.value).toBe(0);
    p.hp -= 6000;
    sim.ctx.applyAura(p, {
      id: 'renew',
      name: 'Renew',
      kind: 'hot',
      value: 1,
      duration: 1,
      remaining: 1,
      tickTimer: 1,
      tickInterval: 1,
      school: 'holy',
      sourceId: p.id,
    });
    tick(20);
    expect(echo()?.value).toBe(1);
    p.maxHp = 10000;
    p.hp = 1000;
    heal(5500);
    expect(echo()?.value).toBe(500);
  });
  it('uses effective crit healing once, never double dips or triggers itself', () => {
    const { sim, p, echo, tick } = setup();
    p.sharedCritBonus = 1;
    expect(sim.ctx.applyHeal(p, p, 400, 'Heal')).toBe(600);
    tick(99);
    expect(echo()?.value).toBe(60);
    const before = p.hp;
    sim.drainEvents();
    tick(1);
    expect(p.hp - before).toBe(60);
    expect(echo()?.value).toBe(0);
    expect(sim.drainEvents().filter((e) => e.type === 'heal2')).toMatchObject([
      {
        sourceId: p.id,
        targetId: p.id,
        ability: 'Echo of Grace',
        abilityId: 'voidsong_echo',
        amount: 60,
        crit: false,
      },
    ]);
  });
  it('chooses lowest health percentage in the raid with a stable tie and a 40 yard boundary', () => {
    const { sim, p, heal, tick, echo } = setup();
    heal(1000);
    p.hp = 8000;
    const ally = (distance: number, party = true) => {
      const id = sim.addPlayer('warrior', `Friend${sim.players.size}`);
      if (party) {
        sim.partyInvite(id, p.id);
        sim.partyAccept(id);
      }
      const a = sim.entities.get(id);
      if (!a) throw Error('Missing ally');
      a.pos = { ...p.pos, x: p.pos.x + distance };
      a.maxHp = 1000;
      a.hp = 100;
      return a;
    };
    const first = ally(40);
    const second = ally(1);
    const dead = ally(1);
    dead.dead = true;
    dead.hp = 0;
    const far = ally(40.01);
    far.hp = 5;
    const stranger = ally(1, false);
    stranger.hp = 1;
    sim.convertPartyToRaid();
    expect(sim.partyOf(p.id)?.raid).toBe(true);
    const higher = ally(2);
    higher.maxHp = 500;
    higher.hp = 250;
    expect(sim.partyOf(p.id)?.members).toHaveLength(6);
    first.hp = 400;
    second.maxHp = 2000;
    second.hp = 800;
    tick();
    expect([first.hp, second.hp, dead.hp, far.hp, stranger.hp, p.hp]).toEqual([
      500, 800, 0, 5, 1, 8000,
    ]);
    expect(higher.hp).toBe(250);
    expect(echo()?.value).toBe(0);
    sim.ctx.applyHeal(p, second, 250, 'Heal', null, false);
    expect(echo()?.value).toBe(25);
  });
  it('retains unused healing, spends absorbs and never charges from absorbed heals', () => {
    const { sim, p, heal, echo, tick } = setup();
    heal(1000);
    p.hp = p.maxHp;
    tick();
    expect(echo()?.value).toBe(100);
    p.hp -= 50;
    sim.ctx.applyAura(p, {
      id: 'blight',
      name: 'Blight',
      kind: 'heal_absorb',
      value: 40,
      duration: 20,
      remaining: 20,
      school: 'shadow',
      sourceId: p.id,
    });
    heal(10);
    tick();
    expect(p.hp).toBe(p.maxHp - 30);
    expect(echo()?.value).toBe(50);
    tick();
    expect(echo()?.value).toBe(20);
  });
  it('respects the new recipient’s healing reduction and spends the full attempted amount', () => {
    const { p, heal, tick, echo } = setup();
    heal(400);
    p.auras.push({
      id: 'wound',
      name: 'Wound',
      kind: 'mortal_wound',
      value: 0.5,
      duration: 30,
      remaining: 30,
      sourceId: p.id,
      school: 'physical',
    });
    const before = p.hp;
    tick();
    expect(p.hp - before).toBe(20);
    expect(echo()?.value).toBe(0);
  });
  it.each(['swap', 'timeout', 'escape', 'death'])('clears the reserve on %s', (mode) => {
    const { sim, p, heal, echo } = setup();
    heal(200);
    expect(echo()?.value).toBe(20);
    if (mode === 'swap') {
      sim.unequipItem('mainhand');
      p.hp -= 100;
      heal(100);
      expect(echo()).toBeUndefined();
      sim.equipItem(VOIDSONG_ID);
    }
    const tickEvents = [];
    if (mode === 'timeout') {
      p.combatTimer = 5;
      tickEvents.push(...sim.tick());
    }
    if (mode === 'escape') dropSelfFromHostileFocus(sim.ctx, p);
    if (mode === 'death') {
      sim.ctx.dealDamage(p, p, 20000, false, 'shadow', 'Test', 'hit', true);
      expect(p.dead).toBe(true);
    }
    expect(echo()).toBeUndefined();
    if (mode !== 'death')
      expect([...tickEvents, ...sim.drainEvents()]).toContainEqual(
        expect.objectContaining({ type: 'aura', gained: false, abilityId: ECHO_ID }),
      );
  });
});
