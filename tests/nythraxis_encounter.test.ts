// Direct unit tests for the extracted Nythraxis encounter module (N1). These import
// the module functions and drive them against a real Sim's SimContext, asserting the
// behaviors the parity full-pull golden covers end to end: the CC-immunity predicates,
// the 70% phase transition (room stun + Aldric + lit wardstones), the Soul Rend rng.int
// marks pick, the Deathless Rage wardstone-channel interrupt, the same-item-id ward
// fall-through, and the raid lockout grant.

import { describe, expect, it } from 'vitest';
import { MOBS } from '../src/sim/data';
import * as nythraxis from '../src/sim/encounters/nythraxis';
import { createMob } from '../src/sim/entity';
import { Sim } from '../src/sim/sim';
import type { SimContext } from '../src/sim/sim_context';
import { dist2d, type Entity, NYTHRAXIS_BOSS_ID, NYTHRAXIS_ROOM_RADIUS } from '../src/sim/types';
import { groundHeight } from '../src/sim/world';
import { EMPTY_TEST_WORLD } from './sim_shared';

type AnySim = Sim & Record<string, any>;
type AnyEntity = Entity & Record<string, any>;

const ctxOf = (sim: Sim): SimContext => (sim as unknown as { ctx: SimContext }).ctx;

function teleport(sim: AnySim, e: AnyEntity, x: number, z: number, y?: number): void {
  e.pos.x = x;
  e.pos.z = z;
  e.pos.y = y ?? groundHeight(x, z, sim.cfg.seed);
  e.prevPos = { ...e.pos };
  sim.rebucket(e);
}

// Enter the Nythraxis arena with a full attuned raid, then pull the tank + the
// dps into the throne room so playersInNythraxisRoom sees them (enterDungeon
// only places the entering tank, at the door). Heroic claims and a larger raid
// are opt-in so the default keeps every pre-heroic assertion byte-identical.
function setup(opts: { difficulty?: 'normal' | 'heroic'; dpsCount?: number } = {}) {
  const { difficulty = 'normal', dpsCount = 4 } = opts;
  const sim = new Sim({
    seed: 42,
    playerClass: 'warrior',
    noPlayer: true,
    world: EMPTY_TEST_WORLD,
  }) as AnySim;
  const tankPid = sim.addPlayer('warrior', 'Tank') as number;
  sim.players.get(tankPid)!.questsDone.add('q_nythraxis_bound_guardian');
  const dpsPids: number[] = [];
  for (let i = 0; i < dpsCount; i++) {
    const pid = sim.addPlayer('mage', `Dps${i}`) as number;
    sim.partyInvite(pid, tankPid);
    sim.partyAccept(pid);
    dpsPids.push(pid);
  }
  sim.convertPartyToRaid(tankPid);
  if (difficulty === 'heroic') sim.setDungeonDifficulty('heroic', tankPid);
  sim.enterDungeon('nythraxis_boss_arena', tankPid);
  const tank = sim.entities.get(tankPid) as AnyEntity;
  const boss = [...sim.entities.values()].find(
    (e: AnyEntity) => e.kind === 'mob' && e.templateId === NYTHRAXIS_BOSS_ID && !e.dead,
  ) as AnyEntity;
  teleport(sim, tank, boss.pos.x, boss.pos.z - 6, boss.pos.y);
  const dps = dpsPids.map((pid) => sim.entities.get(pid) as AnyEntity);
  dps.forEach((e, i) => {
    teleport(sim, e, boss.spawnPos.x + (i - 1.5), boss.spawnPos.z - 20, boss.pos.y);
  });
  // engage so the encounter keeps the boss locked on the tank.
  boss.inCombat = true;
  boss.aiState = 'attack';
  boss.aggroTargetId = tank.id;
  boss.threat.set(tank.id, 1000);
  return { sim, ctx: ctxOf(sim), tank, dps, boss };
}

const curseOf = (e: AnyEntity) => e.auras.find((a) => a.id === 'nythraxis_dread_curse');

// Run the Dread Curse driver for `ticks` sim ticks with the HIT parked, so the
// only thing moving is the held-time stacks (one driver call is one tick).
function holdDreadCurse(
  ctx: SimContext,
  boss: AnyEntity,
  st: NonNullable<Entity['nythraxis']>,
  ticks: number,
): void {
  for (let i = 0; i < ticks; i++) {
    st.dreadCurseTimer = 999;
    nythraxis.updateNythraxisDreadCurse(ctx, boss, st);
  }
}

describe('Nythraxis encounter module (N1)', () => {
  it('CC-immunity predicates classify raid enemies and control auras', () => {
    const { ctx, boss } = setup();
    expect(nythraxis.isNythraxisRaidEnemy(boss)).toBe(true);
    expect(nythraxis.isNythraxisRaidEnemy({ kind: 'player' } as Entity)).toBe(false);
    // isNythraxisControlAura adds 'slow' on top of the general control kinds via ctx.
    expect(nythraxis.isNythraxisControlAura(ctx, 'slow')).toBe(true);
    expect(nythraxis.isNythraxisControlAura(ctx, 'stun')).toBe(true);
    expect(nythraxis.isNythraxisControlAura(ctx, 'dot')).toBe(false);
  });

  it('Raise Fallen seeds and re-arms on the 30 second cadence (both difficulties)', () => {
    const { ctx, boss } = setup();
    nythraxis.updateNythraxisEncounter(ctx, boss); // engage initializes the state
    const st = boss.nythraxis!;
    // The first wave is telegraphed one full interval after engage.
    expect(st.raiseFallenTimer).toBeCloseTo(30, 0);

    const before = (boss.summonedIds as number[]).length;
    st.raiseFallenTimer = 0.0001;
    nythraxis.updateNythraxisRaiseFallen(ctx, boss, st);

    expect((boss.summonedIds as number[]).length).toBe(before + 2);
    expect(st.raiseFallenTimer).toBe(30); // re-armed to the 30s cadence
  });

  it('transitions to phase two at 70%: room War Stomp stun + Aldric + lit wardstones', () => {
    const { sim, ctx, boss, tank } = setup();
    boss.hp = Math.floor(boss.maxHp * 0.69);
    nythraxis.updateNythraxisEncounter(ctx, boss);
    expect(boss.nythraxis?.phase).toBe('transition');
    expect(tank.auras.find((a) => a.id === 'nythraxis_transition_stun')).toMatchObject({
      unbreakableControl: true,
    });
    // The transition slam carries its VFX routing id: with none, the render
    // side could never resolve this cue to a spec (see the constant's header
    // for why it is not the display string 'Shuddering Stomp').
    expect(sim.events).toContainEqual(
      expect.objectContaining({
        type: 'spellfx',
        sourceId: boss.id,
        targetId: boss.id,
        school: 'physical',
        fx: 'nova',
        ability: nythraxis.NYTHRAXIS_SHUDDERING_STOMP_CAST_ID,
      }),
    );
    const aldric = [...ctx.entities.values()].find(
      (e) => e.templateId === 'brother_aldric_raid' && !e.dead,
    );
    expect(aldric?.kind).toBe('npc');
    const wards = [...ctx.entities.values()].filter(
      (e) =>
        e.kind === 'object' &&
        e.objectItemId === 'bastion_ward_stone' &&
        dist2d(e.pos, boss.spawnPos) < 100,
    );
    expect(wards.length).toBe(3);
    expect(wards.every((w) => w.auras.some((a) => a.id === 'nythraxis_wardstone_lit'))).toBe(true);
  });

  it('keeps the room stunned while queued dialogue extends the transition', () => {
    const { sim, ctx, boss, tank } = setup();
    nythraxis.updateNythraxisEncounter(ctx, boss);
    const st = boss.nythraxis!;
    st.dialogueBusyUntil = ctx.time + 6;
    boss.hp = Math.floor(boss.maxHp * 0.69);
    nythraxis.updateNythraxisEncounter(ctx, boss);

    const transitionStun = tank.auras.find((a) => a.id === 'nythraxis_transition_stun');
    expect(transitionStun?.remaining).toBeGreaterThan(st.transitionTimer);

    for (let tick = 0; tick < 22 * 20; tick++) sim.tick();
    expect(st.phase).toBe('transition');
    expect(tank.auras.some((a) => a.id === 'nythraxis_transition_stun')).toBe(true);

    for (let tick = 0; tick < 6 * 20; tick++) sim.tick();
    expect(st.phase).toBe(2);
    expect(tank.auras.some((a) => a.id === 'nythraxis_transition_stun')).toBe(false);
  });

  it('enforces transition control through death, immediate revival, and unexpected removal', () => {
    const { sim, ctx, boss, tank, dps } = setup();
    nythraxis.updateNythraxisEncounter(ctx, boss);
    const latePlayer = dps[0];
    sim.setPlayerLevel(20, latePlayer.id);
    latePlayer.dead = true;
    latePlayer.hp = 0;
    latePlayer.corpsePos = { ...latePlayer.pos };
    ctx.pendingResurrections.set(latePlayer.id, {
      casterId: tank.id,
      hpFrac: 0.35,
      fallbackDestination: { ...tank.pos },
      expiresAt: ctx.time + 30,
      maxRange: 40,
    });
    boss.hp = Math.floor(boss.maxHp * 0.69);
    nythraxis.updateNythraxisEncounter(ctx, boss);
    const st = boss.nythraxis!;
    expect(latePlayer.auras.some((a) => a.id === 'nythraxis_transition_stun')).toBe(true);

    sim.respondToResurrection(true, latePlayer.id);
    expect(latePlayer.dead).toBe(false);
    expect(latePlayer.auras.some((a) => a.id === 'nythraxis_transition_stun')).toBe(true);
    const revivedAt = { ...latePlayer.pos };
    const revivedResource = latePlayer.resource;
    sim.meta(latePlayer.id)!.moveInput.forward = true;
    sim.castAbility('blink', latePlayer.id);
    expect(latePlayer.resource).toBe(revivedResource);
    expect(latePlayer.cooldowns.has('blink')).toBe(false);
    sim.tick();
    expect(dist2d(latePlayer.pos, revivedAt)).toBeLessThan(0.01);

    latePlayer.auras = [
      ...latePlayer.auras.filter((a) => a.id !== 'nythraxis_transition_stun'),
      {
        id: 'nythraxis_transition_stun',
        name: 'Downgraded Stun',
        kind: 'stun',
        remaining: 1,
        duration: 1,
        value: 0,
        sourceId: boss.id,
        school: 'physical',
      },
    ];
    nythraxis.updateNythraxisTransition(ctx, boss, st);
    expect(latePlayer.auras.filter((a) => a.id === 'nythraxis_transition_stun')).toEqual([
      expect.objectContaining({
        name: 'Shuddering Stomp',
        sourceId: boss.id,
        unbreakableControl: true,
      }),
    ]);

    latePlayer.pos.x += 500;
    st.transitionTimer = 0.01;
    nythraxis.updateNythraxisTransition(ctx, boss, st);
    expect(latePlayer.auras.some((a) => a.id === 'nythraxis_transition_stun')).toBe(false);
  });

  it('pre-marks a released raider whose pending resurrection returns them to the room', () => {
    const { sim, ctx, boss, tank, dps } = setup();
    const releasedRaider = dps[0];
    releasedRaider.dead = true;
    releasedRaider.hp = 0;
    sim.releaseSpirit(releasedRaider.id);
    expect(dist2d(releasedRaider.pos, boss.spawnPos)).toBeGreaterThan(300);
    ctx.pendingResurrections.set(releasedRaider.id, {
      casterId: tank.id,
      hpFrac: 0.35,
      fallbackDestination: { ...tank.pos },
      expiresAt: ctx.time + 30,
      maxRange: 40,
    });

    boss.hp = Math.floor(boss.maxHp * 0.69);
    nythraxis.updateNythraxisEncounter(ctx, boss);
    expect(releasedRaider.auras.some((a) => a.id === 'nythraxis_transition_stun')).toBe(true);
    expect(releasedRaider.hp).toBe(releasedRaider.maxHp);

    sim.respondToResurrection(true, releasedRaider.id);
    const revivedAt = { ...releasedRaider.pos };
    sim.castAbility('blink', releasedRaider.id);

    expect(releasedRaider.dead).toBe(false);
    expect(releasedRaider.auras.some((a) => a.id === 'nythraxis_transition_stun')).toBe(true);
    expect(releasedRaider.pos).toEqual(revivedAt);
    expect(releasedRaider.cooldowns.has('blink')).toBe(false);
  });

  it('keeps a chained resurrection arrival controlled before the next encounter tick', () => {
    const { sim, ctx, boss, tank, dps } = setup();
    const [arrivalAnchor, chainedRaider] = dps;
    for (const raider of [arrivalAnchor, chainedRaider]) {
      raider.dead = true;
      raider.hp = 0;
      sim.releaseSpirit(raider.id);
      expect(dist2d(raider.pos, boss.spawnPos)).toBeGreaterThan(300);
    }
    // The chained raider's offer was made while its caster was still a distant
    // ghost, so its fallback does not reveal that the caster will revive in-room.
    ctx.pendingResurrections.set(chainedRaider.id, {
      casterId: arrivalAnchor.id,
      hpFrac: 0.35,
      fallbackDestination: { ...arrivalAnchor.pos },
      expiresAt: ctx.time + 30,
      maxRange: 40,
    });
    ctx.pendingResurrections.set(arrivalAnchor.id, {
      casterId: tank.id,
      hpFrac: 0.35,
      fallbackDestination: { ...tank.pos },
      expiresAt: ctx.time + 30,
      maxRange: 40,
    });

    boss.hp = Math.floor(boss.maxHp * 0.69);
    nythraxis.updateNythraxisEncounter(ctx, boss);
    expect(arrivalAnchor.auras.some((a) => a.id === 'nythraxis_transition_stun')).toBe(true);
    expect(chainedRaider.auras.some((a) => a.id === 'nythraxis_transition_stun')).toBe(false);

    sim.respondToResurrection(true, arrivalAnchor.id);
    sim.respondToResurrection(true, chainedRaider.id);
    const revivedAt = { ...chainedRaider.pos };
    sim.castAbility('blink', chainedRaider.id);

    expect(chainedRaider.dead).toBe(false);
    expect(chainedRaider.auras.some((a) => a.id === 'nythraxis_transition_stun')).toBe(true);
    expect(chainedRaider.pos).toEqual(revivedAt);
    expect(chainedRaider.cooldowns.has('blink')).toBe(false);
  });

  it('releases every transition marker when the boss dies mid-transition', () => {
    const { ctx, boss, tank, dps } = setup();
    const deadRaider = dps[0];
    deadRaider.dead = true;
    deadRaider.hp = 0;
    boss.hp = Math.floor(boss.maxHp * 0.69);
    nythraxis.updateNythraxisEncounter(ctx, boss);
    expect(boss.nythraxis?.phase).toBe('transition');
    expect(tank.auras.some((a) => a.id === 'nythraxis_transition_stun')).toBe(true);
    expect(deadRaider.auras.some((a) => a.id === 'nythraxis_transition_stun')).toBe(true);

    boss.dead = true;
    boss.hp = 0;
    nythraxis.onBossDeath(ctx, boss);

    expect(boss.nythraxis?.phase).toBe('dead');
    for (const entity of ctx.entities.values()) {
      expect(
        entity.auras.some((a) => a.id === 'nythraxis_transition_stun' && a.sourceId === boss.id),
      ).toBe(false);
    }
  });

  it('heroic Soul Rend marks six distinct non-tank players', () => {
    // Eight raiders total: seven non-tank candidates, so all six heroic marks
    // land and stay distinct (the same rng.int splice pick as normal).
    const { ctx, boss, tank } = setup({ difficulty: 'heroic', dpsCount: 7 });
    const st = nythraxis.initNythraxisEncounter(boss);
    st.phase = 2;
    nythraxis.castNythraxisSoulRend(ctx, boss, st);

    expect(st.soulRendMarks.length).toBe(6);
    const markedIds = st.soulRendMarks.map((m) => m.playerId);
    expect(new Set(markedIds).size).toBe(6); // distinct
    expect(markedIds).not.toContain(tank.id); // never the aggro target
    for (const id of markedIds) {
      const p = ctx.entities.get(id) as AnyEntity;
      expect(p.auras.some((a) => a.id === 'nythraxis_soul_rend')).toBe(true);
    }
  });

  it('heroic Soul Rend deals 150% of max hp split across the stack (75% for a pair)', () => {
    const { ctx, boss, dps } = setup({ difficulty: 'heroic', dpsCount: 7 });
    const st = nythraxis.initNythraxisEncounter(boss);
    st.phase = 2;
    // Two marked players standing on each other: each takes ceil(1.5x/2) = 75%.
    const [a, b] = dps;
    b.pos = { ...a.pos };
    a.maxHp = 1000;
    a.hp = 1000;
    b.maxHp = 1000;
    b.hp = 1000;
    st.soulRendMarks = [
      { playerId: a.id, remaining: 0 },
      { playerId: b.id, remaining: 0 },
    ];

    nythraxis.updateNythraxisSoulRend(ctx, boss, st);

    expect(a.hp).toBe(250);
    expect(b.hp).toBe(250);
  });

  it('a Direhowl debuff on the boss cannot save an unstacked heroic Soul Rend mark', () => {
    // Same fix and reasoning as the Deathless Rage case above: an unstacked
    // heroic mark (150% of max hp, share 1) is the "guaranteed kill through
    // any topped-off health bar" this file's own comment promises.
    const { ctx, boss, dps } = setup({ difficulty: 'heroic', dpsCount: 7 });
    const st = nythraxis.initNythraxisEncounter(boss);
    st.phase = 2;
    const [a] = dps;
    a.maxHp = 1000;
    a.hp = 1000;
    st.soulRendMarks = [{ playerId: a.id, remaining: 0 }];
    ctx.applyAura(boss, {
      id: 'demoralizing_shout_ap',
      name: 'Direhowl',
      kind: 'buff_dmg_done',
      remaining: 20,
      duration: 20,
      value: -0.2,
      sourceId: a.id,
      school: 'physical',
    });

    nythraxis.updateNythraxisSoulRend(ctx, boss, st);

    expect(a.dead).toBe(true);
  });

  it('a Direhowl debuff still mitigates a stacked heroic Soul Rend split', () => {
    // A stacked pair (75% each) was never claimed as a guaranteed kill, so
    // Direhowl mitigating it is the ability working as intended, not the bug
    // the unstacked case above guards against.
    const { ctx, boss, dps } = setup({ difficulty: 'heroic', dpsCount: 7 });
    const st = nythraxis.initNythraxisEncounter(boss);
    st.phase = 2;
    const [a, b] = dps;
    b.pos = { ...a.pos };
    a.maxHp = 1000;
    a.hp = 1000;
    b.maxHp = 1000;
    b.hp = 1000;
    st.soulRendMarks = [
      { playerId: a.id, remaining: 0 },
      { playerId: b.id, remaining: 0 },
    ];
    ctx.applyAura(boss, {
      id: 'demoralizing_shout_ap',
      name: 'Direhowl',
      kind: 'buff_dmg_done',
      remaining: 20,
      duration: 20,
      value: -0.2,
      sourceId: a.id,
      school: 'physical',
    });

    nythraxis.updateNythraxisSoulRend(ctx, boss, st);

    // Unmitigated leaves 250 each (see the 75%-per-pair test above); the -20%
    // Direhowl cut on top of the 75% hit leaves more.
    expect(a.hp).toBe(400);
    expect(b.hp).toBe(400);
  });

  it('heroic Deathless Rage is lethal on a failed wardstone channel (115% max hp)', () => {
    const heroic = setup({ difficulty: 'heroic' });
    let st = nythraxis.initNythraxisEncounter(heroic.boss);
    st.phase = 2;
    st.deathlessCastRemaining = 0.01; // completes this update, no channels ran
    for (const p of [heroic.tank, ...heroic.dps]) {
      p.maxHp = 1000;
      p.hp = 1000;
    }
    nythraxis.updateNythraxisDeathlessRage(heroic.ctx, heroic.boss, st);
    for (const p of [heroic.tank, ...heroic.dps]) expect(p.dead).toBe(true);

    // Normal keeps the survivable 82%.
    const normal = setup();
    st = nythraxis.initNythraxisEncounter(normal.boss);
    st.phase = 2;
    st.deathlessCastRemaining = 0.01;
    for (const p of [normal.tank, ...normal.dps]) {
      p.maxHp = 1000;
      p.hp = 1000;
    }
    nythraxis.updateNythraxisDeathlessRage(normal.ctx, normal.boss, st);
    for (const p of [normal.tank, ...normal.dps]) {
      expect(p.dead).toBe(false);
      expect(p.hp).toBe(180);
    }
  });

  it('a Direhowl debuff on the boss cannot save the raid from a failed heroic channel', () => {
    // Direhowl (demoralizing_shout) lands a -20% buff_dmg_done aura on the boss
    // (effect_dispatch.ts aoeAttackPower pct form). Deathless Rage on a failed
    // heroic channel is a scripted, rng-free wipe calibrated at 115% of max hp
    // specifically so it clears the raid outright; it must not be pulled back
    // under 100% just because a warrior timed a raid cooldown on the boss.
    const heroic = setup({ difficulty: 'heroic' });
    const st = nythraxis.initNythraxisEncounter(heroic.boss);
    st.phase = 2;
    st.deathlessCastRemaining = 0.01; // completes this update, no channels ran
    for (const p of [heroic.tank, ...heroic.dps]) {
      p.maxHp = 1000;
      p.hp = 1000;
    }
    heroic.ctx.applyAura(heroic.boss, {
      id: 'demoralizing_shout_ap',
      name: 'Direhowl',
      kind: 'buff_dmg_done',
      remaining: 20,
      duration: 20,
      value: -0.2,
      sourceId: heroic.tank.id,
      school: 'physical',
    });
    nythraxis.updateNythraxisDeathlessRage(heroic.ctx, heroic.boss, st);
    for (const p of [heroic.tank, ...heroic.dps]) expect(p.dead).toBe(true);
  });

  it('Veilbound Mark on the boss cannot save a full-health player from failed heroic Deathless Rage', () => {
    const heroic = setup({ difficulty: 'heroic' });
    const st = nythraxis.initNythraxisEncounter(heroic.boss);
    st.phase = 2;
    st.deathlessCastRemaining = 0.01; // completes this update, no channels ran
    heroic.tank.maxHp = 1000;
    heroic.tank.hp = 1000;
    heroic.ctx.applyAura(heroic.boss, {
      id: 'veilbound_mark',
      name: 'Veil Mark',
      kind: 'dot',
      remaining: 6,
      duration: 6,
      value: 12,
      sourceId: heroic.tank.id,
      school: 'holy',
    });

    nythraxis.updateNythraxisDeathlessRage(heroic.ctx, heroic.boss, st);

    expect(heroic.tank.dead).toBe(true);
  });

  it('a Direhowl debuff still mitigates the survivable normal-mode Deathless Rage hit', () => {
    // Normal's 82% was never calibrated as a guaranteed kill (unlike heroic's
    // 115%), so the alreadyFinal skip above must stay heroic-only: Direhowl
    // reducing an ordinary, survivable hit is the ability working as intended,
    // not the bug this file's heroic test guards against.
    const normal = setup();
    const st = nythraxis.initNythraxisEncounter(normal.boss);
    st.phase = 2;
    st.deathlessCastRemaining = 0.01;
    for (const p of [normal.tank, ...normal.dps]) {
      p.maxHp = 1000;
      p.hp = 1000;
    }
    normal.ctx.applyAura(normal.boss, {
      id: 'demoralizing_shout_ap',
      name: 'Direhowl',
      kind: 'buff_dmg_done',
      remaining: 20,
      duration: 20,
      value: -0.2,
      sourceId: normal.tank.id,
      school: 'physical',
    });
    nythraxis.updateNythraxisDeathlessRage(normal.ctx, normal.boss, st);
    // Unmitigated normal Deathless Rage leaves 180 hp (see the 115%/82% test
    // above); the -20% Direhowl cut on top of the 82% hit leaves more.
    for (const p of [normal.tank, ...normal.dps]) {
      expect(p.dead).toBe(false);
      expect(p.hp).toBe(344);
    }
  });

  it('Soul Rend marks up to three distinct non-tank players (the rng.int pick)', () => {
    const { ctx, boss, tank, dps } = setup();
    const st = nythraxis.initNythraxisEncounter(boss);
    st.phase = 2;
    nythraxis.castNythraxisSoulRend(ctx, boss, st);
    expect(st.soulRendMarks.length).toBe(3);
    const markedIds = st.soulRendMarks.map((m) => m.playerId);
    expect(new Set(markedIds).size).toBe(3); // distinct
    expect(markedIds).not.toContain(tank.id); // never the aggro target
    for (const id of markedIds) expect(dps.some((d) => d.id === id)).toBe(true);
    // The marked players carry the Soul Rend vulnerability aura.
    for (const id of markedIds) {
      const p = ctx.entities.get(id) as AnyEntity;
      expect(p.auras.some((a) => a.id === 'nythraxis_soul_rend')).toBe(true);
    }
  });

  it('a three-player wardstone channel interrupts Deathless Rage and self-stuns the boss', () => {
    const { sim, ctx, boss, dps } = setup();
    const st = nythraxis.initNythraxisEncounter(boss);
    st.phase = 2;
    nythraxis.startNythraxisDeathlessRage(ctx, boss, st);
    expect(st.deathlessCastRemaining).toBeGreaterThan(0);
    expect(st.wardChannels.length).toBe(3);
    const wards = [...ctx.entities.values()]
      .filter(
        (e) =>
          e.kind === 'object' &&
          e.objectItemId === 'bastion_ward_stone' &&
          dist2d(e.pos, boss.spawnPos) < 100,
      )
      .sort((a, b) => a.id - b.id) as AnyEntity[];
    // Three distinct players each claim a distinct wardstone via the object-click entry.
    wards.forEach((ward, i) => {
      const channeler = dps[i];
      teleport(sim, channeler, ward.pos.x, ward.pos.z, ward.pos.y);
      const handled = nythraxis.tryStartNythraxisWardChannel(ctx, ward, channeler);
      expect(handled).toBe(true);
    });
    // Mark every channel complete (the per-tick channel progress is covered by the
    // parity golden) and run one Deathless Rage tick: the interrupt should fire.
    for (const c of st.wardChannels) c.complete = true;
    nythraxis.updateNythraxisDeathlessRage(ctx, boss, st);
    expect(st.deathlessStunRemaining).toBeGreaterThan(0);
    expect(st.deathlessCastRemaining).toBe(0);
    expect(boss.auras.some((a) => a.id === 'nythraxis_deathless_stun')).toBe(true);
  });

  it('Dread Curse stacks from held time on BOTH difficulties, calls the swap at 3 and past it, and drops off-aggro', () => {
    for (const difficulty of ['normal', 'heroic'] as const) {
      const { sim, ctx, boss, tank, dps } = setup({ difficulty });
      const st = nythraxis.initNythraxisEncounter(boss);
      st.phase = 1;
      const perStack = difficulty === 'heroic' ? 0.5 : 0.35;
      const swapCallsFor = (pid: number) =>
        (sim.events as Array<{ type: string; call?: string; pid?: number }>).filter(
          (e) => e.type === 'nythraxisCallout' && e.call === 'dreadCurseSwap' && e.pid === pid,
        ).length;

      // One tick short of six seconds held: nothing yet.
      holdDreadCurse(ctx, boss, st, 6 * 20 - 1);
      expect(curseOf(tank), difficulty).toBeUndefined();
      holdDreadCurse(ctx, boss, st, 1);
      let curse = curseOf(tank);
      expect(curse?.stacks, difficulty).toBe(1);
      expect(curse?.value, difficulty).toBeCloseTo(perStack);
      expect(curse?.kind, difficulty).toBe('vuln_source');
      expect(curse?.encounterOwned, difficulty).toBe(true);
      // No countdown while he holds the boss: nothing is running down.
      expect(curse?.permanent, difficulty).toBe(true);

      holdDreadCurse(ctx, boss, st, 6 * 20);
      expect(curseOf(tank)?.stacks, difficulty).toBe(2);
      expect(swapCallsFor(tank.id), difficulty).toBe(0);
      // The third stack is the swap point: the raid gets the callout.
      holdDreadCurse(ctx, boss, st, 6 * 20);
      curse = curseOf(tank);
      expect(curse?.stacks, difficulty).toBe(3);
      expect(curse?.value, difficulty).toBeCloseTo(perStack * 3);
      expect(swapCallsFor(tank.id), difficulty).toBe(1);
      // No limit, and the call repeats on every stack past the swap point.
      holdDreadCurse(ctx, boss, st, 6 * 20);
      expect(curseOf(tank)?.stacks, difficulty).toBe(4);
      expect(swapCallsFor(tank.id), difficulty).toBe(2);

      // The swap: the new tank starts at zero while the old tank KEEPS his
      // stacks on a real 14 s countdown, which is what forces the rotation.
      boss.aggroTargetId = dps[0].id;
      teleport(sim, dps[0], boss.pos.x, boss.pos.z - 4, boss.pos.y);
      holdDreadCurse(ctx, boss, st, 1);
      expect(curseOf(dps[0]), difficulty).toBeUndefined();
      curse = curseOf(tank);
      expect(curse?.stacks, difficulty).toBe(4);
      expect(curse?.permanent, difficulty).not.toBe(true);
      expect(curse?.remaining, difficulty).toBeCloseTo(14 - 0.05);
      holdDreadCurse(ctx, boss, st, 6 * 20 - 1);
      expect(curseOf(dps[0])?.stacks, difficulty).toBe(1);
      expect(curseOf(tank)?.remaining, difficulty).toBeCloseTo(8);
      // One tick short of fourteen seconds off-aggro the stacks are all there;
      // on the tick that completes it they all drop at once.
      holdDreadCurse(ctx, boss, st, 8 * 20 - 1);
      expect(curseOf(tank)?.stacks, difficulty).toBe(4);
      holdDreadCurse(ctx, boss, st, 1);
      expect(curseOf(tank), difficulty).toBeUndefined();
      expect(
        st.dreadCurseHolds?.some((hold) => hold.playerId === tank.id),
        difficulty,
      ).toBe(false);
      expect(curseOf(dps[0])?.stacks, difficulty).toBe(2);
    }
  });

  it('the Dread Curse hit adds no stack and is amplified by the live stacks, with no limit', () => {
    for (const difficulty of ['normal', 'heroic'] as const) {
      const { ctx, boss, tank } = setup({ difficulty });
      const st = nythraxis.initNythraxisEncounter(boss);
      st.phase = 1;
      const perStack = difficulty === 'heroic' ? 0.5 : 0.35;
      const hit = difficulty === 'heroic' ? 0.3 : 0.25;
      const base = Math.ceil(tank.maxHp * hit);
      // Zero through four stacks: past the old cap of three, the last hit
      // still under max health on both tiers.
      for (let k = 0; k < 5; k++) {
        tank.hp = tank.maxHp;
        st.dreadCurseTimer = 0.01;
        nythraxis.updateNythraxisDreadCurse(ctx, boss, st);
        expect(st.dreadCurseTimer, difficulty).toBe(12);
        expect(tank.maxHp - tank.hp, `${difficulty} hit at ${k} stacks`).toBe(
          Math.round(base * (1 + k * perStack)),
        );
        // The hit itself never changes the count.
        expect(curseOf(tank)?.stacks ?? 0, difficulty).toBe(k);
        tank.hp = tank.maxHp;
        holdDreadCurse(ctx, boss, st, 6 * 20);
        expect(curseOf(tank)?.stacks, difficulty).toBe(k + 1);
      }
    }
  });

  it('Dread Curse swap holds: the boss stays on whichever tank has fewer stacks', () => {
    const { sim, ctx, boss, tank, dps } = setup();
    const st = nythraxis.initNythraxisEncounter(boss);
    st.phase = 1;

    // The tank holds to the swap point.
    holdDreadCurse(ctx, boss, st, 18 * 20);
    expect(curseOf(tank)?.stacks).toBe(3);

    // The other tank takes the boss, then the first tank immediately taunts
    // back. Into melee reach first: setup() parks dps back at range, and a
    // taunt does not by itself walk anyone in.
    teleport(sim, dps[0], boss.pos.x, boss.pos.z - 4, boss.pos.y);
    ctx.applyTaunt(dps[0], boss);
    holdDreadCurse(ctx, boss, st, 1);
    expect(boss.aggroTargetId).toBe(dps[0].id);
    ctx.applyTaunt(tank, boss);
    expect(boss.aggroTargetId).toBe(tank.id); // the taunt itself always lands...

    // ...but the swap sticks: the first tank carries more stacks than the
    // raider now holding the boss, so the very next pass settles him back.
    holdDreadCurse(ctx, boss, st, 1);
    expect(boss.aggroTargetId).toBe(dps[0].id);
    expect(st.dreadCurseHolderId).toBe(dps[0].id);
    // The refused taunt neither refreshed nor reset the old tank's stacks:
    // two ticks off-aggro, still counting down.
    expect(curseOf(tank)?.stacks).toBe(3);
    expect(curseOf(tank)?.remaining).toBeCloseTo(14 - 2 * 0.05);

    // Still refused while the new holder has gained stacks but fewer than
    // the old tank (2 against 3): the rule compares counts, not "clean".
    holdDreadCurse(ctx, boss, st, 12 * 20);
    expect(curseOf(dps[0])?.stacks).toBe(2);
    expect(curseOf(tank)?.stacks).toBe(3);
    ctx.applyTaunt(tank, boss);
    holdDreadCurse(ctx, boss, st, 1);
    expect(boss.aggroTargetId).toBe(dps[0].id);

    // Once the old tank's stacks have dropped he has fewer, and his taunt
    // goes through.
    holdDreadCurse(ctx, boss, st, 2 * 20);
    expect(curseOf(tank)).toBeUndefined();
    ctx.applyTaunt(tank, boss);
    holdDreadCurse(ctx, boss, st, 1);
    expect(boss.aggroTargetId).toBe(tank.id);
    expect(st.dreadCurseHolderId).toBe(tank.id);

    // A tie lets the taunt through too: both at two stacks.
    holdDreadCurse(ctx, boss, st, 12 * 20 - 1);
    expect(curseOf(tank)?.stacks).toBe(2);
    expect(curseOf(dps[0])?.stacks).toBe(2);
    ctx.applyTaunt(dps[0], boss);
    holdDreadCurse(ctx, boss, st, 1);
    expect(boss.aggroTargetId).toBe(dps[0].id);
  });

  it('regaining aggro before the drop resets the off-aggro clock and keeps the Dread Curse stacks', () => {
    const { sim, ctx, boss, tank, dps } = setup();
    const st = nythraxis.initNythraxisEncounter(boss);
    st.phase = 1;
    teleport(sim, dps[0], boss.pos.x, boss.pos.z - 4, boss.pos.y);

    holdDreadCurse(ctx, boss, st, 12 * 20);
    expect(curseOf(tank)?.stacks).toBe(2);
    // Twelve seconds off-aggro: two seconds from the drop.
    boss.aggroTargetId = dps[0].id;
    holdDreadCurse(ctx, boss, st, 12 * 20);
    expect(curseOf(tank)?.remaining).toBeCloseTo(2);
    expect(curseOf(dps[0])?.stacks).toBe(2);
    // He takes the boss back (a tie, so the swap rule allows it): the stacks
    // stay, the countdown is gone, and the held clock carries on from 12 s.
    boss.aggroTargetId = tank.id;
    holdDreadCurse(ctx, boss, st, 1);
    expect(boss.aggroTargetId).toBe(tank.id);
    expect(curseOf(tank)?.stacks).toBe(2);
    expect(curseOf(tank)?.permanent).toBe(true);
    holdDreadCurse(ctx, boss, st, 6 * 20 - 1);
    expect(curseOf(tank)?.stacks).toBe(3);
    // Off again: the off-aggro clock starts from zero, not from the 12 s it
    // had reached, so the stacks are still there 13.95 s later.
    boss.aggroTargetId = dps[0].id;
    holdDreadCurse(ctx, boss, st, 14 * 20 - 1);
    expect(boss.aggroTargetId).toBe(dps[0].id);
    expect(curseOf(tank)?.stacks).toBe(3);
    holdDreadCurse(ctx, boss, st, 1);
    expect(curseOf(tank)).toBeUndefined();
  });

  it('Dread Curse swap ignores a prior clean holder who has left the room', () => {
    const { sim, ctx, boss, tank, dps } = setup();
    const st = nythraxis.initNythraxisEncounter(boss);
    st.phase = 1;

    holdDreadCurse(ctx, boss, st, 6 * 20);
    expect(curseOf(tank)?.stacks).toBe(1);

    teleport(sim, dps[0], boss.pos.x, boss.pos.z - 4, boss.pos.y);
    ctx.applyTaunt(dps[0], boss);
    holdDreadCurse(ctx, boss, st, 1);
    expect(st.dreadCurseHolderId).toBe(dps[0].id);

    teleport(sim, dps[0], boss.spawnPos.x + NYTHRAXIS_ROOM_RADIUS + 5, boss.spawnPos.z, boss.pos.y);
    ctx.applyTaunt(tank, boss);
    holdDreadCurse(ctx, boss, st, 1);

    expect(boss.aggroTargetId).toBe(tank.id);
    expect(st.dreadCurseHolderId).toBe(tank.id);
    expect(curseOf(tank)?.stacks).toBe(1);
    expect(curseOf(tank)?.permanent).toBe(true);
    expect(curseOf(dps[0])).toBeUndefined();
    expect(st.dreadCurseHolds?.some((hold) => hold.playerId === dps[0].id)).toBe(false);
  });

  it('the Dread Curse held clock stands still through the Aldric transition', () => {
    const { ctx, boss, tank } = setup();
    const st = nythraxis.initNythraxisEncounter(boss);
    st.phase = 1;
    st.introSpoken = true;
    // One tick short of the first stack, then the transition begins.
    holdDreadCurse(ctx, boss, st, 6 * 20 - 1);
    st.phase = 'transition';
    st.transitionTimer = 20;
    for (let i = 0; i < 40; i++) {
      tank.hp = tank.maxHp;
      nythraxis.updateNythraxisEncounter(ctx, boss);
    }
    expect(boss.nythraxis?.phase).toBe('transition');
    expect(boss.aggroTargetId).toBe(tank.id);
    expect(curseOf(tank)).toBeUndefined();
    expect(st.dreadCurseHolds).toEqual([{ playerId: tank.id, heldTicks: 6 * 20 - 1, offTicks: 0 }]);
    // Back in the fight, the very next held tick completes the stack.
    st.phase = 2;
    holdDreadCurse(ctx, boss, st, 1);
    expect(curseOf(tank)?.stacks).toBe(1);
  });

  it('Bone Storm and the boss dying both clear the Dread Curse stacks and the held time', () => {
    for (const end of ['storm', 'death'] as const) {
      const { ctx, boss, tank } = setup();
      const st = nythraxis.initNythraxisEncounter(boss);
      st.phase = 2;
      holdDreadCurse(ctx, boss, st, 12 * 20);
      expect(curseOf(tank)?.stacks, end).toBe(2);
      expect(curseOf(tank)?.permanent, end).toBe(true);
      if (end === 'storm') nythraxis.startNythraxisBoneStorm(ctx, boss, st);
      else nythraxis.onBossDeath(ctx, boss);
      expect(curseOf(tank), end).toBeUndefined();
      expect(st.dreadCurseHolds, end).toEqual([]);
    }
  });

  it('a reset clears the timer-less Dread Curse from the holder, even one who stepped out', () => {
    for (const where of ['in the room', 'outside the room'] as const) {
      const { sim, ctx, boss, tank } = setup();
      const st = nythraxis.initNythraxisEncounter(boss);
      st.phase = 1;
      holdDreadCurse(ctx, boss, st, 18 * 20);
      expect(curseOf(tank), where).toMatchObject({ stacks: 3, permanent: true });
      if (where === 'outside the room') {
        teleport(sim, tank, boss.spawnPos.x + 500, boss.spawnPos.z, boss.pos.y);
      }
      nythraxis.resetNythraxisEncounter(ctx, boss);
      expect(curseOf(tank), where).toBeUndefined();
      // The next pull starts every tank's count from nothing.
      expect(
        nythraxis.nythraxisMechanicState(nythraxis.initNythraxisEncounter(boss)).dreadCurseHolds,
      ).toEqual([]);
    }
  });

  it('Dread Curse stacks amplify every hit from Nythraxis, and nothing from anyone else', () => {
    const { ctx, boss, tank, dps } = setup();
    const st = nythraxis.initNythraxisEncounter(boss);
    st.phase = 1;
    holdDreadCurse(ctx, boss, st, 12 * 20);
    expect(curseOf(tank)).toMatchObject({ stacks: 2, value: 0.7 });
    tank.maxHp = 100000;
    const taken = (source: AnyEntity, ability: string | null): number => {
      tank.hp = tank.maxHp;
      ctx.dealDamage(source, tank, 1000, false, 'shadow', ability, 'hit', true, undefined, false);
      return tank.maxHp - tank.hp;
    };
    const clean = dps[0];
    const baseline = (source: AnyEntity, ability: string | null): number => {
      const saved = tank.auras;
      tank.auras = saved.filter((a) => a.id !== 'nythraxis_dread_curse');
      const amount = taken(source, ability);
      tank.auras = saved;
      return amount;
    };
    // A melee swing (no ability name) and a named ability, both from the boss:
    // +70% at two stacks.
    for (const ability of [null, 'Gravebreaker']) {
      const base = baseline(boss, ability);
      expect(base).toBeGreaterThan(0);
      expect(taken(boss, ability)).toBe(Math.round(base * 1.7));
    }
    // The same blow from anyone else is not amplified.
    const other = baseline(clean, 'Shadow Bolt');
    expect(other).toBeGreaterThan(0);
    expect(taken(clean, 'Shadow Bolt')).toBe(other);
  });

  it('Dread Curse holds while the aggro holder is out of melee reach', () => {
    const { sim, ctx, boss, tank } = setup();
    const st = nythraxis.initNythraxisEncounter(boss);
    st.phase = 1;
    teleport(sim, tank, boss.pos.x, boss.pos.z - 30, boss.pos.y);
    st.dreadCurseTimer = 0.01;
    nythraxis.updateNythraxisDreadCurse(ctx, boss, st);
    expect(tank.auras.some((a) => a.id === 'nythraxis_dread_curse')).toBe(false);
    expect(st.dreadCurseTimer).toBe(1);
  });

  it('heroic wardstone interrupt raises no court while the redo fields no adds', () => {
    const { sim, ctx, boss, dps } = setup({ difficulty: 'heroic' });
    const st = nythraxis.initNythraxisEncounter(boss);
    st.phase = 2;
    nythraxis.startNythraxisDeathlessRage(ctx, boss, st);
    const wards = [...ctx.entities.values()]
      .filter(
        (e) =>
          e.kind === 'object' &&
          e.objectItemId === 'bastion_ward_stone' &&
          dist2d(e.pos, boss.spawnPos) < 100,
      )
      .sort((a, b) => a.id - b.id) as AnyEntity[];
    wards.forEach((ward, i) => {
      const channeler = dps[i];
      teleport(sim, channeler, ward.pos.x, ward.pos.z, ward.pos.y);
      expect(nythraxis.tryStartNythraxisWardChannel(ctx, ward, channeler)).toBe(true);
    });
    for (const c of st.wardChannels) c.complete = true;
    nythraxis.updateNythraxisDeathlessRage(ctx, boss, st);
    expect(st.deathlessStunRemaining).toBeGreaterThan(0);

    // Owner playtest call 2026-09-04 (NYTHRAXIS_ADDS_ENABLED in types.ts): the
    // encounter loop never starts the court summon behind the interrupt stun.
    st.deathlessStunRemaining = 0.01;
    const before = boss.summonedIds.length;
    nythraxis.updateNythraxisEncounter(ctx, boss);
    expect(st.heroicSummonChannelRemaining ?? 0).toBe(0);
    expect(boss.castingAbility).not.toBe('nythraxis_heroic_summon');
    expect(boss.summonedIds).toHaveLength(before);

    // The three second channel itself stays authored for the day the switch
    // flips back: started directly, it still resolves into the three court members.
    nythraxis.startNythraxisHeroicSummon(ctx, boss, st);
    expect(st.heroicSummonChannelRemaining).toBeGreaterThan(0);
    expect(boss.castingAbility).toBe('nythraxis_heroic_summon');
    for (let i = 0; i < 20 * 3 + 1; i++) nythraxis.updateNythraxisHeroicSummon(ctx, boss, st);
    const spawned = boss.summonedIds
      .slice(before)
      .map((id) => ctx.entities.get(id)?.templateId)
      .sort();
    expect(spawned).toEqual([
      'nythraxis_heroic_priest_add',
      'nythraxis_heroic_rogue_add',
      'nythraxis_heroic_warrior_add',
    ]);
  });

  it('a wardstone with no boss in range falls through (overworld Sunken Bastion stone)', () => {
    const { ctx, dps } = setup();
    // A lone ward stone far from any Nythraxis boss: tryStart must return false so the
    // normal quest pickup runs (same objectItemId, not a raid wardstone).
    const lone = {
      kind: 'object',
      objectItemId: 'bastion_ward_stone',
      pos: { x: -5000, y: 0, z: -5000 },
    } as Entity;
    expect(nythraxis.tryStartNythraxisWardChannel(ctx, lone, dps[0])).toBe(false);
    // A non-wardstone object also falls through.
    const other = { kind: 'object', objectItemId: 'iron_ore', pos: { x: 0, y: 0, z: 0 } } as Entity;
    expect(nythraxis.tryStartNythraxisWardChannel(ctx, other, dps[0])).toBe(false);
  });

  it('grants the 24h raid lockout to every player in the room on kill', () => {
    const { sim, ctx, boss, tank, dps } = setup();
    nythraxis.grantNythraxisLockout(ctx, boss);
    for (const e of [tank, ...dps]) {
      const meta = sim.players.get(e.id);
      expect(meta?.raidLockouts.has('nythraxis_boss_arena')).toBe(true);
      expect(meta?.raidLockouts.get('nythraxis_boss_arena')).toBeGreaterThan(ctx.lockoutNowMs());
    }
  });

  it('the lockout roster never crosses into the adjacent arena slot (z-band clip)', () => {
    const { sim, ctx, boss, tank } = setup();
    // A bystander parked in the ADJACENT slot's territory: arena slots sit
    // 500 apart in z with the spawn skewed high, so the raw 260 yd circle
    // around this slot's boss reaches past this slot's own z band. Membership
    // (the lockout) must clip to the band, exactly like the deed task window,
    // or a kill would lock out a player who was never in this raid's room.
    const outsiderPid = sim.addPlayer('mage', 'Bystander') as number;
    const outsider = sim.entities.get(outsiderPid) as AnyEntity;
    const inst = ctx.instances.find((i) => i.mobIds.includes(boss.id));
    expect(inst).toBeDefined();
    const origin = ctx.instanceOriginOf(inst!);
    const skewSide = boss.spawnPos.z >= origin.z ? 1 : -1;
    teleport(sim, outsider, origin.x, origin.z + skewSide * 252);
    // Geometry preconditions, so this test cannot rot into a vacuous pass:
    // inside the raw circle, outside the slot's z band.
    expect(dist2d(outsider.pos, boss.spawnPos)).toBeLessThanOrEqual(260);
    expect(Math.abs(outsider.pos.z - origin.z)).toBeGreaterThanOrEqual(250);

    nythraxis.grantNythraxisLockout(ctx, boss);
    expect(sim.players.get(tank.id)!.raidLockouts.has('nythraxis_boss_arena')).toBe(true);
    expect(sim.players.get(outsiderPid)!.raidLockouts.has('nythraxis_boss_arena')).toBe(false);
  });
});

describe('death mid-wardstone-channel (issue #3400)', () => {
  // Claim a wardstone with dps[0], then resolve Deathless Rage while their channel is
  // still incomplete: on heroic the rage deals 115% max hp and kills the channeler,
  // exactly the prod chain behind fights 373/386/647/1765 on 2026-08-11.
  function killMidWardChannel(kit: ReturnType<typeof setup>): AnyEntity {
    const { sim, ctx, boss, dps } = kit;
    const st = nythraxis.initNythraxisEncounter(boss);
    st.phase = 2;
    nythraxis.startNythraxisDeathlessRage(ctx, boss, st);
    const ward = nythraxis.nythraxisWardstones(ctx, boss)[0] as AnyEntity;
    const victim = dps[0];
    teleport(sim, victim, ward.pos.x, ward.pos.z, ward.pos.y);
    expect(nythraxis.tryStartNythraxisWardChannel(ctx, ward, victim)).toBe(true);
    expect(victim.channeling).toBe(true);
    st.deathlessCastRemaining = 0.01;
    nythraxis.updateNythraxisDeathlessRage(ctx, boss, st);
    expect(victim.dead).toBe(true);
    return victim;
  }

  it('death leaves no channel state armed on the corpse', () => {
    const victim = killMidWardChannel(setup({ difficulty: 'heroic' }));
    // handleDeath owns this teardown: it nulls castingAbility, after which
    // clearNythraxisWardChannelCast can never match and clear the rest. If the
    // channeling flag survives the corpse, the victim's next hard cast runs the
    // channel tick branch with channelTickEvery still 0 and pulses every sim tick.
    expect(victim.castingAbility).toBe(null);
    expect(victim.channeling).toBe(false);
    expect(victim.castRemaining).toBe(0);
    expect(victim.channelTicksLeft).toBe(0);
    expect(victim.castAim).toBe(null);
    expect(victim.queuedCastAbility).toBe(null);
    expect(victim.queuedCastAim).toBe(null);
  });

  it('the next hard cast after the corpse run lands exactly one impact', () => {
    const kit = setup({ difficulty: 'heroic' });
    const { sim } = kit;
    const mage = killMidWardChannel(kit);

    // The prod flow: release, run back, spirit-resurrect at the corpse.
    sim.releaseSpirit(mage.id);
    const corpse = mage.corpsePos;
    expect(corpse).toBeTruthy();
    teleport(sim, mage, corpse!.x, corpse!.z);
    sim.resurrectAtCorpse(mage.id);
    expect(mage.dead).toBe(false);

    // A practice target far outside the room (x-ward: arena slots stack in z, so
    // distant x is empty world), so no encounter timer or dungeon geometry can
    // touch the assertion window. Same level as the caster: no resist roll noise.
    sim.setPlayerLevel(5, mage.id);
    teleport(sim, mage, mage.pos.x + 2000, mage.pos.z);
    const dummy = createMob((sim as AnySim).nextId++, MOBS.gravecaller_summoner, 5, {
      x: mage.pos.x + 20,
      y: mage.pos.y,
      z: mage.pos.z,
    }) as AnyEntity;
    dummy.hostile = true;
    dummy.maxHp = 100000;
    dummy.hp = 100000;
    (sim as AnySim).addEntity(dummy);
    mage.hp = mage.maxHp;
    mage.resource = mage.maxResource;

    mage.targetId = dummy.id;
    sim.castAbility('fireball', mage.id);
    const pressEvents = sim.tick() as Array<Record<string, unknown>>;
    // Surface any rejection reason (out of range, line of sight, mana) in the
    // failure output instead of a bare null castingAbility.
    expect(pressEvents.filter((ev) => ev.type === 'error' && ev.pid === mage.id)).toEqual([]);
    expect(mage.castingAbility).toBe('fireball');
    const stream: Array<Record<string, unknown>> = [...pressEvents];
    for (let i = 0; i < 20 * 6; i++) {
      stream.push(...(sim.tick() as Array<Record<string, unknown>>));
    }
    // amount > 1 excludes the rank 1 dot, whose ticks share the display name.
    const bolts = stream.filter(
      (ev) =>
        ev.type === 'damage' &&
        ev.sourceId === mage.id &&
        ev.ability === 'Cinderbolt' &&
        (ev.amount as number) > 1,
    );
    // The bug signature is the pulse stream: display-name-only hits with no
    // abilityId, one per sim tick for the whole cast bar (the 4 to 9k opener
    // spikes in prod fights 383/391/672/1800). A healthy cast has zero of them
    // and at most the one id-carrying impact (the real impact still rolls the
    // ordinary miss table, so 0 impacts is not a failure of THIS bug).
    const pulses = bolts.filter((ev) => ev.abilityId === undefined);
    const impacts = bolts.filter((ev) => ev.abilityId === 'fireball');
    expect(pulses.length).toBe(0);
    expect(impacts.length).toBeLessThanOrEqual(1);
    expect(pulses.length + impacts.length).toBe(bolts.length);
    // The cast itself completed: the discharge must not have eaten the cast.
    expect(
      stream.some((ev) => ev.type === 'castStop' && ev.entityId === mage.id && ev.success === true),
    ).toBe(true);
  });
});
