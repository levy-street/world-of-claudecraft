// Ranked-rift boss kits, the playtest feedback round (src/sim/rift/rift_boss_kit/):
// Mavrok's Forge Eruption, Durgan's pillars and charge, Tholaris's spaced shards,
// Kaelvyr's solo heart throw and echo blink, Zhyra's flat-floor silk, Ixavor's
// Skyfall and knockback-free melee, Krellun's tentacles. The pure placement rules
// (placement.ts) are pinned against a fake room; the mechanics run on real
// ranked boss floors through the shared harness.
import { describe, expect, it } from 'vitest';
import {
  RIFT_KIT_AURA,
  RIFT_KIT_NAMES,
  RIFT_KIT_TUNING,
} from '../src/sim/content/rift/rift_boss_kit_tuning';
import { MOBS } from '../src/sim/data';
import { EXTRA_ACTION_SLOT_ABILITY_IDS } from '../src/sim/extra_action';
import { riftKitShoveSuppressed } from '../src/sim/rift/rift_boss_kit';
import {
  chargeLane,
  type FloorProbe,
  fissureCentres,
  onAnyLine,
  spacedSpots,
  strandOnFlatFloor,
  trimLineToFloor,
} from '../src/sim/rift/rift_boss_kit/placement';
import { kitFloorProbe } from '../src/sim/rift/rift_boss_kit/shared';
import type { RiftKitEffectView } from '../src/sim/rift/rift_boss_kit/types';
import type { RiftInstance } from '../src/sim/rift/types';
import type { Sim } from '../src/sim/sim';
import type { Entity, SimEvent } from '../src/sim/types';
import { bossFloor } from './util/rift_kit_floor';

function sturdy(e: Entity): void {
  if (e.dead) return;
  if (e.maxHp < 60000) e.maxHp = 60000;
  e.hp = e.maxHp;
}

function until(sim: Sim, pred: () => boolean, maxSec: number, keep: Entity[] = []): SimEvent[] {
  const out: SimEvent[] = [];
  for (let i = 0; i < maxSec * 20 && !pred(); i++) {
    for (const e of keep) sturdy(e);
    out.push(...sim.tick(), ...sim.drainEvents());
  }
  return out;
}

function hold(sim: Sim, sec: number, keep: Entity[] = []): SimEvent[] {
  return until(sim, () => false, sec, keep);
}

function effect<K extends RiftKitEffectView['kind']>(
  inst: RiftInstance,
  kind: K,
): Extract<RiftKitEffectView, { kind: K }> | undefined {
  return inst.riftBossKit?.effects.find((e) => e.kind === kind) as
    | Extract<RiftKitEffectView, { kind: K }>
    | undefined;
}

function effects<K extends RiftKitEffectView['kind']>(
  inst: RiftInstance,
  kind: K,
): Extract<RiftKitEffectView, { kind: K }>[] {
  return (inst.riftBossKit?.effects.filter((e) => e.kind === kind) ?? []) as Extract<
    RiftKitEffectView,
    { kind: K }
  >[];
}

function force(inst: RiftInstance, key: string): void {
  const st = inst.riftBossKit;
  if (!st) throw new Error('kit not running');
  for (const k of Object.keys(st.timers)) st.timers[k] = k === key ? 0.05 : 999;
  st.busy = null;
  st.spacing = 0;
}

function engage(sim: Sim): void {
  sim.tick();
  sim.drainEvents();
}

function hits(events: SimEvent[], ability: string, targetId?: number): number {
  return events.filter(
    (e) =>
      e.type === 'damage' &&
      e.ability === ability &&
      (targetId === undefined || e.targetId === targetId) &&
      e.amount > 0,
  ).length;
}

/** A flat open room of half-size 30 with a step up (a stair) along z > `stairZ`. */
function fakeRoom(stairZ = 1e9, walls: { x: number; z: number; r: number }[] = []): FloorProbe {
  return {
    open: (x, z, r) =>
      Math.abs(x) <= 30 - r &&
      Math.abs(z) <= 30 - r &&
      walls.every((w) => Math.hypot(x - w.x, z - w.z) > w.r + r),
    lift: (_x, z) => (z > stairZ ? Math.min(2, (z - stairZ) * 0.5) : 0),
  };
}

/** A seeded draw function (a tiny LCG) for the pure rules. */
function lcg(seed: number): (lo: number, hi: number) => number {
  let s = seed >>> 0;
  return (lo, hi) => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return lo + (s / 4294967296) * (hi - lo);
  };
}

describe('placement rules (pure)', () => {
  it('spacedSpots never puts two centres closer than the minimum spacing', () => {
    for (let seed = 1; seed < 40; seed++) {
      const spots = spacedSpots(lcg(seed), fakeRoom(), {
        center: { x: 0, z: 0 },
        anchors: [
          { x: 1, z: 1 },
          { x: 1.5, z: 0.5 },
        ],
        count: 5,
        scatter: 2.5,
        fieldRadius: 15,
        minSpacing: 10,
        radius: 3.5,
        refLift: 0,
        attempts: 10,
      });
      expect(spots.length).toBeGreaterThan(1);
      for (let i = 0; i < spots.length; i++)
        for (let j = i + 1; j < spots.length; j++)
          expect(
            Math.hypot(spots[i].x - spots[j].x, spots[i].z - spots[j].z),
          ).toBeGreaterThanOrEqual(10);
    }
  });

  it('strandOnFlatFloor rejects a strand across stairs or through a prop', () => {
    const room = fakeRoom(5, [{ x: -10, z: -10, r: 1 }]);
    const flat = { ax: -8, az: 0, bx: 8, bz: 0 };
    const stairs = { ax: 0, az: 0, bx: 0, bz: 12 };
    const prop = { ax: -16, az: -10, bx: -4, bz: -10 };
    expect(strandOnFlatFloor(flat, room, 9, 0, 0.08)).toBe(true);
    expect(strandOnFlatFloor(stairs, room, 9, 0, 0.08)).toBe(false);
    expect(strandOnFlatFloor(prop, room, 9, 0, 0.08)).toBe(false);
    // On the raised tier it is the flat floor that is "wrong".
    expect(strandOnFlatFloor({ ax: -8, az: 15, bx: 8, bz: 15 }, room, 9, 2, 0.08)).toBe(true);
    expect(strandOnFlatFloor(flat, room, 9, 2, 0.08)).toBe(false);
  });

  it('fissures are parallel lines a fixed gap apart, trimmed at walls; between them is safe', () => {
    const room = fakeRoom();
    const centres = fissureCentres({ x: 0, z: 0 }, 0, 3, 7, 0);
    expect(centres.map((c) => c.x)).toEqual([-7, 0, 7]);
    const lines = centres
      .map((c) => trimLineToFloor(room, c.x, c.z, 0, 1, 14, 0, 6))
      .filter((l) => l !== null);
    expect(lines.length).toBe(3);
    expect(onAnyLine({ x: 0.5, z: 3 }, lines, 1.4)).toBe(true);
    expect(onAnyLine({ x: 3.5, z: 3 }, lines, 1.4)).toBe(false);
    // A line that would run into the room edge stops at it.
    const edge = trimLineToFloor(room, 0, 25, 0, 1, 14, 0, 2);
    expect(edge && edge.bz).toBeLessThanOrEqual(30);
  });

  it('the charge lane stops at the first standing pillar in the way', () => {
    const room = fakeRoom();
    const pillars = [
      { id: 1, x: 0, z: 12, radius: 1.4, broken: false },
      { id: 2, x: 0, z: 6, radius: 1.4, broken: false },
      { id: 3, x: 5, z: 3, radius: 1.4, broken: false },
    ];
    const lane = chargeLane({ x: 0, z: 0 }, { x: 0, z: 15 }, 4, 22, pillars, 1.2, room, 0);
    expect(lane.pillarId).toBe(2);
    expect(lane.z).toBeLessThan(6);
    // A broken pillar is no obstacle; open floor runs to the overshoot.
    pillars[1].broken = true;
    pillars[0].broken = true;
    const open = chargeLane({ x: 0, z: 0 }, { x: 0, z: 10 }, 4, 22, pillars, 1.2, room, 0);
    expect(open.pillarId).toBeNull();
    expect(open.z).toBeCloseTo(14, 5);
  });
});

describe('Mavrok, Cinder Overseer: Forge Eruption', () => {
  it('rank B: the cracks telegraph, then erupt on anyone on a line and spike their heat', () => {
    const { sim, inst, boss } = bossFloor('rift_boss_ember', 'B', { gm: false });
    sim.player.inCombat = true;
    engage(sim);
    force(inst, 'eruption');
    until(sim, () => effect(inst, 'fissure') !== undefined, 2, [sim.player]);
    const f = effect(inst, 'fissure');
    if (!f) throw new Error('no fissure');
    expect(f.phase).toBe('crack');
    expect(f.lines.length).toBeGreaterThan(0);
    expect(boss.castingAbility).toBe(RIFT_KIT_NAMES.eruption);
    // Stand on the middle of the first line.
    const l = f.lines[0];
    sim.player.pos = { ...sim.player.pos, x: (l.ax + l.bx) / 2, z: (l.az + l.bz) / 2 };
    const book = inst.riftBossKit?.heat.get(sim.player.id);
    if (!book) throw new Error('no heat');
    book.heat = 0;
    const events = until(sim, () => effect(inst, 'fissure')?.phase === 'erupt', 4, [sim.player]);
    expect(hits(events, RIFT_KIT_NAMES.eruption, sim.player.id)).toBe(1);
    expect(book.heat).toBeGreaterThanOrEqual(RIFT_KIT_TUNING.eruption.heatSpike);
  });

  it('standing between the lines takes nothing', () => {
    const { sim, inst } = bossFloor('rift_boss_ember', 'B', { gm: false });
    sim.player.inCombat = true;
    engage(sim);
    force(inst, 'eruption');
    until(sim, () => effect(inst, 'fissure') !== undefined, 2, [sim.player]);
    const f = effect(inst, 'fissure');
    if (!f) throw new Error('no fissure');
    // Find a floor point off every line, next to the first line.
    const l = f.lines[0];
    const len = Math.hypot(l.bx - l.ax, l.bz - l.az);
    const nx = -(l.bz - l.az) / len;
    const nz = (l.bx - l.ax) / len;
    let spot = { x: 0, z: 0 };
    for (const side of [1, -1]) {
      const c = {
        x: (l.ax + l.bx) / 2 + nx * side * RIFT_KIT_TUNING.eruption.spacing * 0.5,
        z: (l.az + l.bz) / 2 + nz * side * RIFT_KIT_TUNING.eruption.spacing * 0.5,
      };
      if (!onAnyLine(c, f.lines, f.halfWidth)) spot = c;
    }
    sim.player.pos = { ...sim.player.pos, ...spot };
    const events = until(sim, () => effect(inst, 'fissure')?.phase === 'erupt', 4, [sim.player]);
    expect(hits(events, RIFT_KIT_NAMES.eruption)).toBe(0);
  });
});

describe('Durgan Riftsunder: pillars and Riftsunder Charge', () => {
  it('rank C raises no pillars; rank B raises two or three', () => {
    const c = bossFloor('rift_boss_brute', 'C');
    hold(c.sim, 3, [c.sim.player]);
    expect(effect(c.inst, 'pillars')).toBeUndefined();
    const b = bossFloor('rift_boss_brute', 'B');
    hold(b.sim, 3, [b.sim.player]);
    const p = effect(b.inst, 'pillars');
    expect(p?.pillars.length ?? 0).toBeGreaterThanOrEqual(2);
    expect(p?.pillars.length ?? 0).toBeLessThanOrEqual(3);
  });

  it('a charge baited into a pillar shatters it and dazes him: stunned, +25% damage taken', () => {
    const { sim, inst, boss } = bossFloor('rift_boss_brute', 'B');
    hold(sim, 2, [sim.player]);
    const pillars = effect(inst, 'pillars');
    if (!pillars) throw new Error('no pillars');
    const pillar = pillars.pillars[0];
    // Stand right behind the pillar, seen from him.
    const dx = pillar.x - boss.pos.x;
    const dz = pillar.z - boss.pos.z;
    const d = Math.hypot(dx, dz);
    sim.player.pos = { ...sim.player.pos, x: pillar.x + (dx / d) * 3, z: pillar.z + (dz / d) * 3 };
    force(inst, 'charge');
    until(sim, () => effect(inst, 'charge') !== undefined, 2, [sim.player]);
    expect(effect(inst, 'charge')?.targetId).toBe(sim.player.id);
    until(sim, () => effect(inst, 'charge')?.phase === 'dazed', 6, [sim.player]);
    const ch = effect(inst, 'charge');
    expect(ch?.phase).toBe('dazed');
    expect(ch?.pillarId).toBe(pillar.id);
    expect(pillars.pillars[0].broken).toBe(true);
    expect(boss.auras.some((a) => a.id === RIFT_KIT_AURA.dazed && a.kind === 'stun')).toBe(true);
    const hp0 = boss.hp;
    sim.dealDamage(sim.player, boss, 1000, false, 'physical', 'Test Strike', 'hit');
    expect(hp0 - boss.hp).toBeCloseTo(1000 * RIFT_KIT_TUNING.charge.dazedDamageTakenMult, -1);
  });

  it('the prey dying during the mark ends the charge and frees him', () => {
    const { sim, inst, boss, partner } = bossFloor('rift_boss_brute', 'B', { partner: true });
    if (!partner) throw new Error('no partner');
    hold(sim, 2, [sim.player, partner]);
    partner.pos = { ...partner.pos, x: boss.pos.x, z: boss.pos.z + 8 };
    force(inst, 'charge');
    until(sim, () => effect(inst, 'charge') !== undefined, 2, [sim.player, partner]);
    expect(effect(inst, 'charge')?.targetId).toBe(partner.id);
    partner.hp = 0;
    partner.dead = true;
    hold(sim, 4, [sim.player]);
    const c = effect(inst, 'charge');
    expect(c === undefined || c.phase === 'recover' || c.phase === 'dazed').toBe(true);
    hold(sim, 6, [sim.player]);
    expect(boss.riftKitHold).toBeFalsy();
  });

  it('a charge on open floor tramples whoever stands in the lane', () => {
    const { sim, inst, boss, partner } = bossFloor('rift_boss_brute', 'B', {
      partner: true,
      gm: false,
    });
    if (!partner) throw new Error('no partner');
    hold(sim, 2, [sim.player, partner]);
    // No pillars this time: break them all (and keep the next set away).
    const pillars = effect(inst, 'pillars');
    for (const p of pillars?.pillars ?? []) p.broken = true;
    // The partner is the prey (the player tanks); the player stands in the lane.
    sim.player.pos = { ...sim.player.pos, x: boss.pos.x, z: boss.pos.z + 4 };
    partner.pos = { ...partner.pos, x: boss.pos.x, z: boss.pos.z + 8 };
    force(inst, 'charge');
    const events = until(
      sim,
      () => {
        const c = effect(inst, 'charge');
        return c !== undefined && (c.phase === 'recover' || c.phase === 'dazed');
      },
      6,
      [sim.player, partner],
    );
    // The prey and the player standing in the lane are each trampled once.
    expect(hits(events, RIFT_KIT_NAMES.charge, partner.id)).toBe(1);
    expect(hits(events, RIFT_KIT_NAMES.charge, sim.player.id)).toBe(1);
  });
});

describe('Tholaris: spaced void shards', () => {
  it('rank A: every volley keeps its shards at least minSpacing apart', () => {
    const { sim, inst } = bossFloor('rift_boss_arcane', 'A');
    engage(sim);
    for (let v = 0; v < 4; v++) {
      force(inst, 'voidShards');
      until(sim, () => effects(inst, 'shard').some((s) => s.phase === 'falling'), 2, [sim.player]);
      const shards = effects(inst, 'shard').filter((s) => s.phase === 'falling');
      expect(shards.length).toBeGreaterThan(1);
      for (let i = 0; i < shards.length; i++)
        for (let j = i + 1; j < shards.length; j++)
          expect(
            Math.hypot(shards[i].x - shards[j].x, shards[i].z - shards[j].z),
          ).toBeGreaterThanOrEqual(RIFT_KIT_TUNING.voidShards.minSpacing - 1e-6);
      hold(sim, 3, [sim.player]);
    }
  });
});

describe('Kaelvyr: solo heart and the echo blink', () => {
  it('solo with an echo in range: the pass shatters the echo and the heart', () => {
    const { sim, inst } = bossFloor('rift_boss_frost', 'B', { gm: false });
    engage(sim);
    force(inst, 'echo');
    until(sim, () => effect(inst, 'echo') !== undefined, 2, [sim.player]);
    const echo = effect(inst, 'echo');
    if (!echo) throw new Error('no echo');
    force(inst, 'heart');
    until(sim, () => effect(inst, 'heart') !== undefined, 2, [sim.player]);
    sim.player.cooldowns.clear();
    sim.castAbility(EXTRA_ACTION_SLOT_ABILITY_IDS[0], sim.player.id);
    expect(effect(inst, 'heartPass')?.target).toBe('echo');
    expect(echo.phase).toBe('shatter');
    expect(sim.entities.has(echo.echoId)).toBe(false);
    expect(effect(inst, 'heart')?.phase).toBe('thawed');
    expect(sim.player.auras.some((a) => a.id === RIFT_KIT_AURA.frozenHeart)).toBe(false);
  });

  it('solo with no echo: hurled at Kaelvyr (stun + damage), then it comes back', () => {
    const { sim, inst, boss } = bossFloor('rift_boss_frost', 'C', { gm: false });
    engage(sim);
    force(inst, 'heart');
    until(sim, () => effect(inst, 'heart') !== undefined, 2, [sim.player]);
    sim.player.cooldowns.clear();
    const hp0 = boss.hp;
    sim.castAbility(EXTRA_ACTION_SLOT_ABILITY_IDS[0], sim.player.id);
    const heart = effect(inst, 'heart');
    expect(effect(inst, 'heartPass')?.target).toBe('boss');
    expect(heart?.phase).toBe('lodged');
    expect(heart?.carrierId).toBe(boss.id);
    expect(boss.hp).toBeLessThan(hp0);
    expect(boss.auras.some((a) => a.id === RIFT_KIT_AURA.heartStun && a.kind === 'stun')).toBe(
      true,
    );
    expect(sim.player.auras.some((a) => a.id === RIFT_KIT_AURA.frozenHeart)).toBe(false);
    until(
      sim,
      () => effect(inst, 'heart')?.phase === 'held',
      RIFT_KIT_TUNING.heart.hurl.lodgeSec + 1,
      [sim.player],
    );
    expect(effect(inst, 'heart')?.carrierId).toBe(sim.player.id);
    expect(sim.player.auras.some((a) => a.id === RIFT_KIT_AURA.frozenHeart)).toBe(true);
  });

  it('the heart is hurled at him once per heart; while stunned he neither blinks nor strikes', () => {
    const { sim, inst, boss } = bossFloor('rift_boss_frost', 'B', { gm: false });
    engage(sim);
    force(inst, 'heart');
    until(sim, () => effect(inst, 'heart') !== undefined, 2, [sim.player]);
    sim.player.cooldowns.clear();
    sim.castAbility(EXTRA_ACTION_SLOT_ABILITY_IDS[0], sim.player.id);
    expect(effect(inst, 'heart')?.phase).toBe('lodged');
    // Stunned: an echo (blink) and a frost strike both wait.
    const at = { x: boss.pos.x, z: boss.pos.z };
    force(inst, 'echo');
    hold(sim, 0.5, [sim.player]);
    expect(effect(inst, 'blink')).toBeUndefined();
    expect(effect(inst, 'frostStrike')).toBeUndefined();
    expect(Math.hypot(boss.pos.x - at.x, boss.pos.z - at.z)).toBeLessThan(0.5);
    // It comes back; a second hurl at him is refused, and he takes no second stun.
    until(
      sim,
      () => effect(inst, 'heart')?.phase === 'held',
      RIFT_KIT_TUNING.heart.hurl.lodgeSec + 1,
      [sim.player],
    );
    // No echo to throw into: the only target left is him.
    const kit = inst.riftBossKit;
    if (!kit) throw new Error('no kit');
    kit.effects = kit.effects.filter((x) => x.kind !== 'echo');
    sim.player.cooldowns.clear();
    const hp1 = boss.hp;
    sim.castAbility(EXTRA_ACTION_SLOT_ABILITY_IDS[0], sim.player.id);
    hold(sim, 0.1, [sim.player]);
    // Refused: the heart stays on the player, and he takes no second hurl.
    expect(effect(inst, 'heart')?.carrierId).toBe(sim.player.id);
    expect(effect(inst, 'heart')?.phase).toBe('held');
    expect(boss.hp).toBeGreaterThanOrEqual(hp1 - 1);
  });

  it('with an ally in range it still goes to the ally', () => {
    const { sim, inst, partner } = bossFloor('rift_boss_frost', 'B', { partner: true });
    if (!partner) throw new Error('no partner');
    engage(sim);
    force(inst, 'heart');
    until(sim, () => effect(inst, 'heart') !== undefined, 2, [sim.player, partner]);
    const heart = effect(inst, 'heart');
    if (!heart) throw new Error('no heart');
    const carrier = sim.entities.get(heart.carrierId) as Entity;
    carrier.cooldowns.clear();
    sim.castAbility(EXTRA_ACTION_SLOT_ABILITY_IDS[0], carrier.id);
    expect(effect(inst, 'heartPass')?.target).toBe('ally');
    expect(heart.carrierId).not.toBe(carrier.id);
  });

  it('an echo forms where he stood and he blinks clearly away from it', () => {
    const { sim, inst, boss } = bossFloor('rift_boss_frost', 'B');
    engage(sim);
    force(inst, 'echo');
    until(sim, () => effect(inst, 'echo') !== undefined, 3, [sim.player]);
    const echo = effect(inst, 'echo');
    const blink = effect(inst, 'blink');
    if (!echo || !blink) throw new Error('no echo/blink');
    const apart = Math.hypot(boss.pos.x - echo.x, boss.pos.z - echo.z);
    expect(apart).toBeGreaterThanOrEqual(RIFT_KIT_TUNING.echo.minBlinkDist - 0.5);
    expect(blink.fromX).toBeCloseTo(echo.x, 3);
  });
});

describe('Zhyra: silk only on flat open floor', () => {
  it('on a raised boss floor no strand ever crosses the stairs', () => {
    const { sim, inst, boss } = bossFloor('rift_boss_venom', 'A', { raised: true });
    engage(sim);
    for (let v = 0; v < 3; v++) {
      force(inst, 'threads');
      until(sim, () => effect(inst, 'threads') !== undefined, 2, [sim.player]);
      const th = effect(inst, 'threads');
      if (!th) throw new Error('no threads');
      const probe = kitFloorProbe(sim.ctx, inst);
      const tier = probe.lift(boss.pos.x, boss.pos.z);
      expect(th.threads.length).toBeGreaterThan(0);
      for (const t of th.threads) {
        for (let k = 0; k <= 8; k++) {
          const x = t.ax + ((t.bx - t.ax) * k) / 8;
          const z = t.az + ((t.bz - t.az) * k) / 8;
          // Every sample sits on her tier, on open floor.
          expect(Math.abs(probe.lift(x, z) - tier)).toBeLessThan(0.1);
          expect(probe.open(x, z, 0.3)).toBe(true);
        }
      }
      const st = inst.riftBossKit;
      if (!st) throw new Error('no kit');
      st.effects = st.effects.filter((e) => e.kind !== 'threads');
    }
  });
});

describe('Ixavor: Skyfall and no melee knockback', () => {
  it('his melee never knocks a player back while the kit runs', () => {
    const { sim, boss } = bossFloor('rift_boss_storm', 'C', { gm: false });
    sim.player.pos = { ...sim.player.pos, x: boss.pos.x, z: boss.pos.z + 2 };
    const events = hold(sim, 20, [sim.player]);
    const swings = events.filter(
      (e) => e.type === 'damage' && e.sourceId === boss.id && e.ability === null,
    ).length;
    expect(swings).toBeGreaterThan(3);
    // The shove's own cue (mob_swing.ts: a 'nova' spellfx from him onto the victim).
    const shoves = events.filter(
      (e) => e.type === 'spellfx' && e.sourceId === boss.id && e.fx === 'nova',
    ).length;
    expect(shoves).toBe(0);
  });

  it('his engage-tick swing never shoves either, before the kit tick marks him', () => {
    const { sim, boss } = bossFloor('rift_boss_storm', 'C', { gm: false });
    // bossFloor engages him between ticks: the kit tick has not run yet.
    expect(boss.riftKitBoss).toBeUndefined();
    expect(riftKitShoveSuppressed(sim.ctx, boss)).toBe(true);
    // A player is never a kit boss.
    expect(riftKitShoveSuppressed(sim.ctx, sim.player)).toBe(false);
    // Make every swing roll Thunder Slam, then let his first swing land.
    const tpl = MOBS.rift_boss_storm;
    const saved = tpl.knockback;
    if (!saved) throw new Error('Ixavor lost his Thunder Slam');
    tpl.knockback = { ...saved, chance: 1 };
    try {
      sim.player.pos = { ...sim.player.pos, x: boss.pos.x, z: boss.pos.z + 2 };
      const events = hold(sim, 3, [sim.player]);
      const swings = events.filter(
        (e) => e.type === 'damage' && e.sourceId === boss.id && e.ability === null,
      ).length;
      expect(swings).toBeGreaterThan(0);
      const shoves = events.filter(
        (e) => e.type === 'spellfx' && e.sourceId === boss.id && e.fx === 'nova',
      ).length;
      expect(shoves).toBe(0);
    } finally {
      tpl.knockback = saved;
    }
  });

  it('rank B: telegraphed circles land a dodgeable bolt; rank C has none', () => {
    const c = bossFloor('rift_boss_storm', 'C');
    hold(c.sim, RIFT_KIT_TUNING.skyStrike.firstSec + 3, [c.sim.player]);
    expect(effect(c.inst, 'skyStrike')).toBeUndefined();
    const { sim, inst } = bossFloor('rift_boss_storm', 'B', { gm: false });
    engage(sim);
    force(inst, 'skyStrike');
    until(sim, () => effect(inst, 'skyStrike') !== undefined, 2, [sim.player]);
    const strikes = effects(inst, 'skyStrike');
    expect(strikes.length).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < strikes.length; i++)
      for (let j = i + 1; j < strikes.length; j++)
        expect(
          Math.hypot(strikes[i].x - strikes[j].x, strikes[i].z - strikes[j].z),
        ).toBeGreaterThanOrEqual(RIFT_KIT_TUNING.skyStrike.minSpacing - 1e-6);
    // One is on the player: stay and take it.
    const events = until(
      sim,
      () => effects(inst, 'skyStrike').every((s) => s.phase === 'bolt'),
      3,
      [sim.player],
    );
    expect(hits(events, RIFT_KIT_NAMES.skyStrike, sim.player.id)).toBeGreaterThanOrEqual(1);
  });
});

describe('Krellun: tentacles', () => {
  it('rank B: tentacles telegraph and slam whoever stays on the spot', () => {
    const { sim, inst } = bossFloor('rift_boss_tide', 'B', { gm: false });
    engage(sim);
    force(inst, 'tentacles');
    until(sim, () => effect(inst, 'tentacle') !== undefined, 2, [sim.player]);
    const t = effect(inst, 'tentacle');
    if (!t) throw new Error('no tentacle');
    expect(t.phase).toBe('warn');
    sim.player.pos = { ...sim.player.pos, x: t.x, z: t.z };
    const events = until(sim, () => effect(inst, 'tentacle')?.phase === 'slam', 3, [sim.player]);
    expect(hits(events, RIFT_KIT_NAMES.tentacle, sim.player.id)).toBeGreaterThanOrEqual(1);
  });

  it('a death drops the bar: the revived player starts clean', () => {
    const { sim, inst } = bossFloor('rift_boss_tide', 'B');
    hold(sim, 2, [sim.player]);
    const st = inst.riftBossKit;
    if (!st) throw new Error('no kit');
    st.corruption.set(sim.player.id, 70);
    sim.player.dead = true;
    hold(sim, 0.5);
    expect(st.corruption.has(sim.player.id)).toBe(false);
    expect(sim.player.auras.some((a) => a.id === RIFT_KIT_AURA.corruption)).toBe(false);
  });

  it('standing in a corruption pool fills the bar faster', () => {
    const { sim, inst } = bossFloor('rift_boss_tide', 'B');
    hold(sim, 2, [sim.player]);
    const st = inst.riftBossKit;
    if (!st) throw new Error('no kit');
    st.corruption.set(sim.player.id, 0);
    hold(sim, 2, [sim.player]);
    const dry = st.corruption.get(sim.player.id) ?? 0;
    st.corruption.set(sim.player.id, 0);
    st.effects.push({
      kind: 'pool',
      id: 9999,
      ownerId: sim.player.id,
      x: sim.player.pos.x,
      z: sim.player.pos.z,
      radius: 3,
      remaining: 20,
      total: 20,
    });
    hold(sim, 2, [sim.player]);
    expect(st.corruption.get(sim.player.id) ?? 0).toBeGreaterThan(dry + 10);
  });
});
