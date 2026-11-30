// Leaving a skill event (src/sim/pvp/skill_events.ts leaveSkillEvent and the
// per-tick sweep): the event's rules hold only AT the event. A fighter who walks
// off, teleports, runs out of hearts or logs out leaves it, and with them go the
// hearts, the cast lock and the kit. Joining is always the prompt's Accept:
// nobody is pulled in by walking through a running arena.

import { describe, expect, it } from 'vitest';
import { applyHeal } from '../src/sim/combat/heal';
import { BUILTIN_WORLD, MOBS } from '../src/sim/data';
import { createMob } from '../src/sim/entity';
import { COMMON_HAND_HEAL_SHARE } from '../src/sim/pvp/skill_event_common_hand';
import {
  SKILL_EVENT_HEART_GRACE_SECONDS,
  SKILL_EVENT_HEARTS,
  SKILL_EVENT_PROMPT_MARGIN,
  SKILL_EVENT_RADIUS,
  SKILL_EVENT_WARNING_SECONDS,
} from '../src/sim/pvp/skill_event_rules';
import {
  SKILL_EVENT_KEEPSAKE_ONLY_LINE,
  SKILL_EVENT_LEFT_LINE,
  SKILL_EVENT_NO_KEEPSAKE_LINE,
  SKILL_EVENT_OUT_LINE,
  skillEventAction,
  skillEventCastAllowed,
  skillEventPickKeepsake,
} from '../src/sim/pvp/skill_events';
import { Sim } from '../src/sim/sim';
import type { Entity, SimEvent, WorldContent } from '../src/sim/types';
import { DT } from '../src/sim/types';
import { groundHeight } from '../src/sim/world';
import { localizeSimText } from '../src/ui/sim_i18n';

const SEED = 7;
const EMPTY_WORLD: WorldContent = { ...BUILTIN_WORLD, camps: [], npcs: {}, groundObjects: [] };
const RIPOSTE = 0;
const BANKSHOT = 3;
const COMMON_HAND = 4;
/** Well past the join prompt's reach. */
const FAR = SKILL_EVENT_RADIUS + SKILL_EVENT_PROMPT_MARGIN + 40;

function ent(sim: Sim, pid: number): Entity {
  return sim.entities.get(pid)!;
}
function tickSeconds(sim: Sim, seconds: number): SimEvent[] {
  const seen: SimEvent[] = [];
  for (let i = 0; i < Math.round(seconds / DT); i++) seen.push(...sim.tick());
  return seen;
}
function place(sim: Sim, pid: number, dx: number, dz = 0): void {
  const ev = sim.skillEventState.active!;
  const e = ent(sim, pid);
  const x = ev.x + dx;
  const z = ev.z + dz;
  e.pos = { x, y: groundHeight(x, z, SEED), z };
  e.prevPos = { ...e.pos };
}
function lines(events: SimEvent[], pid: number): string[] {
  return events
    .filter((ev): ev is Extract<SimEvent, { type: 'log' }> => ev.type === 'log')
    .filter((ev) => ev.pid === pid)
    .map((ev) => ev.text);
}

/** Two fighters, Aleph and Bet, in a running event of hour `ordinal`. */
function running(ordinal: number): { sim: Sim; a: number; b: number } {
  const sim = new Sim({ seed: SEED, playerClass: 'warrior', noPlayer: true, world: EMPTY_WORLD });
  sim.resetDay = '2026-11-12';
  const add = (name: string) => {
    const pid = sim.addPlayer('warrior', name, {
      autoEquip: true,
      characterId: 8000 + sim.players.size,
    });
    sim.setPlayerLevel(20, pid);
    ent(sim, pid).hp = ent(sim, pid).maxHp;
    return pid;
  };
  const a = add('Aleph');
  const b = add('Bet');
  sim.skillEventState.plan = { ordinal, startsAt: sim.time + SKILL_EVENT_WARNING_SECONDS };
  tickSeconds(sim, 1.1);
  const ev = sim.skillEventState.active!;
  place(sim, a, 0);
  place(sim, b, 0, 3);
  sim.joinSkillEvent(a);
  sim.joinSkillEvent(b);
  ev.startsAt = sim.time;
  tickSeconds(sim, 1.1);
  return { sim, a, b };
}

function mobNear(sim: Sim, pid: number): Entity {
  const p = ent(sim, pid);
  const mob = createMob(9600, MOBS.training_dummy, 20, { x: p.pos.x, y: p.pos.y, z: p.pos.z + 2 });
  mob.hostile = true;
  (sim as unknown as { addEntity(e: Entity): void }).addEntity(mob);
  return mob;
}

describe('the event rules hold only at the event', () => {
  it('a mob hit on a fighter far from the arena lands as ordinary damage', () => {
    const { sim, a } = running(RIPOSTE);
    const ev = sim.skillEventState.active!;
    expect(ent(sim, a).eventHearts).toBe(SKILL_EVENT_HEARTS);
    // At the arena a monster cannot decide the fight.
    const mob = mobNear(sim, a);
    const hp = ent(sim, a).hp;
    sim.ctx.dealDamage(mob, ent(sim, a), 100, false, 'physical', null, 'hit');
    expect(ent(sim, a).hp).toBe(hp);
    // Walked off (moved this tick, before any sweep): the hearts protect nothing.
    place(sim, a, FAR);
    mob.pos = { ...ent(sim, a).pos, z: ent(sim, a).pos.z + 2 };
    sim.ctx.dealDamage(mob, ent(sim, a), 100, false, 'physical', null, 'hit');
    expect(ent(sim, a).hp).toBe(hp - 100);
    expect(ent(sim, a).eventHearts).toBeUndefined();
    expect(ev.joined.has(a)).toBe(false);
    // Falls and other sourceless damage too.
    sim.ctx.dealDamage(null, ent(sim, a), 50, false, 'physical', null, 'hit');
    expect(ent(sim, a).hp).toBe(hp - 150);
  });

  it('a fighter who walks out of reach leaves: cast lock, hearts and kit released', () => {
    const { sim, a } = running(RIPOSTE);
    const ev = sim.skillEventState.active!;
    expect(skillEventPickKeepsake(sim.ctx, a, 'charge')).toBe(true);
    expect(skillEventCastAllowed(sim.ctx, a, 'heroic_strike')).toBe(false);
    place(sim, a, FAR);
    const seen = tickSeconds(sim, DT);
    expect(lines(seen, a)).toContain(SKILL_EVENT_LEFT_LINE);
    expect(ev.participants).not.toContain(a);
    expect(ev.kits.has(a)).toBe(false);
    expect(ent(sim, a).eventHearts).toBeUndefined();
    expect(skillEventCastAllowed(sim.ctx, a, 'heroic_strike')).toBe(true);
    // A kit verb no longer works for them.
    expect(skillEventAction(sim.ctx, a, 'lunge')).toBe(false);
  });

  it('a fighter who left a running heart event cannot join again for fresh hearts', () => {
    const { sim, a } = running(RIPOSTE);
    place(sim, a, FAR);
    tickSeconds(sim, DT);
    place(sim, a, 0);
    expect(sim.skillEventInfoFor(a)?.canJoin).toBe(false);
    const seen: SimEvent[] = [];
    sim.joinSkillEvent(a);
    seen.push(...sim.tick());
    expect(sim.skillEventState.active!.joined.has(a)).toBe(false);
    expect(ent(sim, a).eventHearts).toBeUndefined();
    expect(
      seen.some((ev) => ev.type === 'error' && 'text' in ev && ev.text === SKILL_EVENT_OUT_LINE),
    ).toBe(true);
  });

  it('a fighter out of hearts leaves the event, and the last one in wins', () => {
    const { sim, a, b } = running(RIPOSTE);
    const ev = sim.skillEventState.active!;
    for (let i = 0; i < SKILL_EVENT_HEARTS; i++) {
      ev.verbHitFrom = a;
      sim.ctx.dealDamage(ent(sim, a), ent(sim, b), 10, false, 'physical', null, 'hit');
      ev.verbHitFrom = null;
      tickSeconds(sim, SKILL_EVENT_HEART_GRACE_SECONDS + 0.05);
    }
    expect(ent(sim, b).dead).toBe(true);
    expect(ev.joined.has(b)).toBe(false);
    expect(skillEventCastAllowed(sim.ctx, b, 'heroic_strike')).toBe(true);
    tickSeconds(sim, 1.1);
    expect(ev.winner).toBe(a);
  });

  it('a fighter who logs out leaves the event', () => {
    const { sim, a, b } = running(RIPOSTE);
    const ev = sim.skillEventState.active!;
    sim.removePlayer(b);
    sim.tick(); // the per-tick sweep drops a fighter whose player is gone
    expect(ev.joined.has(b)).toBe(false);
    expect(ev.hearts.has(b)).toBe(false);
    expect(ev.participants).toEqual([a]);
  });

  it('a flagged player passing through a running arena is offered the prompt, never pulled in', () => {
    const { sim } = running(RIPOSTE);
    const ev = sim.skillEventState.active!;
    const pid = sim.addPlayer('warrior', 'Gimel', { autoEquip: true, characterId: 8100 });
    sim.setPlayerLevel(20, pid);
    sim.setWorldPvpFlag(true, pid);
    expect(sim.worldPvpInfoFor(pid)?.flagged).toBe(true);
    place(sim, pid, 0, -3);
    tickSeconds(sim, 1.1);
    expect(ev.joined.has(pid)).toBe(false);
    expect(skillEventCastAllowed(sim.ctx, pid, 'heroic_strike')).toBe(true);
    expect(sim.skillEventInfoFor(pid)?.canJoin).toBe(true);
  });

  it('the cast lock says why it refused', () => {
    const { sim, a } = running(RIPOSTE);
    const errors = (seen: SimEvent[]) =>
      seen.filter((ev) => ev.type === 'error').map((ev) => (ev as { text: string }).text);
    let seen: SimEvent[] = [];
    sim.castAbility('heroic_strike', a);
    seen = sim.tick();
    expect(errors(seen)).toContain(SKILL_EVENT_NO_KEEPSAKE_LINE);
    skillEventPickKeepsake(sim.ctx, a, 'charge');
    sim.castAbility('heroic_strike', a);
    seen = sim.tick();
    expect(errors(seen)).toContain(SKILL_EVENT_KEEPSAKE_ONLY_LINE);
  });

  it('every new line re-localizes on the client', () => {
    for (const line of [
      SKILL_EVENT_LEFT_LINE,
      SKILL_EVENT_OUT_LINE,
      SKILL_EVENT_KEEPSAKE_ONLY_LINE,
      SKILL_EVENT_NO_KEEPSAKE_LINE,
    ]) {
      expect(localizeSimText(line), line).not.toBeNull();
    }
  });
});

describe('Bankshot keeps only fighters at the arena inside its wall', () => {
  it('a fighter who teleports away is not pulled back into the field', () => {
    const { sim, a } = running(BANKSHOT);
    const ev = sim.skillEventState.active!;
    expect(ev.kind).toBe('bankshot');
    const far = { x: ev.x + 400, z: ev.z + 400 };
    const e = ent(sim, a);
    e.pos = { x: far.x, y: groundHeight(far.x, far.z, SEED), z: far.z };
    e.prevPos = { ...e.pos };
    tickSeconds(sim, 0.5);
    expect(Math.hypot(e.pos.x - far.x, e.pos.z - far.z)).toBeLessThan(0.5);
    expect(ev.joined.has(a)).toBe(false);
  });
});

describe('The Common Hand shares need two fighters at the event', () => {
  it("an outsider's heal on a fighter is an ordinary heal, not the fixed share", () => {
    const { sim, b } = running(COMMON_HAND);
    const ev = sim.skillEventState.active!;
    expect(ev.kind).toBe('common_hand');
    const outsider = sim.addPlayer('warrior', 'Dalet', { autoEquip: true, characterId: 8200 });
    sim.setPlayerLevel(20, outsider);
    place(sim, outsider, 0, -3);
    ev.commonHand!.dealt.add('healing_probe');
    const e = ent(sim, b);
    e.hp = Math.round(e.maxHp / 2);
    const before = e.hp;
    applyHeal(sim.ctx, ent(sim, outsider), e, 7, 'healing_probe', 'healing_probe', false);
    expect(e.hp - before).toBeLessThan(Math.round(e.maxHp * COMMON_HAND_HEAL_SHARE));
    // From a fighter at the event it is the fixed share.
    e.hp = before;
    applyHeal(sim.ctx, e, e, 7, 'healing_probe', 'healing_probe', false);
    expect(e.hp - before).toBe(Math.round(e.maxHp * COMMON_HAND_HEAL_SHARE));
  });

  it('a dealt hit from a fighter away from the event is not the equal share', () => {
    const { sim, a, b } = running(COMMON_HAND);
    const ev = sim.skillEventState.active!;
    const dealt = ev.commonHand!.hand[0];
    place(sim, a, FAR); // the sweep has not run yet this tick
    const hp = ent(sim, b).hp;
    sim.ctx.dealDamage(ent(sim, a), ent(sim, b), 3, false, 'physical', dealt, 'hit');
    expect(hp - ent(sim, b).hp).toBeLessThan(Math.round(ent(sim, b).maxHp * 0.2));
  });
});
