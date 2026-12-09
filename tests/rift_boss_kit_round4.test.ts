// Ranked-rift boss kits, playtest round 4 (src/sim/rift/rift_boss_kit/):
// Tholaris's corner mirrors and B-rank void shards, Krellun's standing
// tentacles and held corruption, Ossenth's Claw on the boss, Durgan's solo
// notice and closed duel ring, Mavrok's discharge and Cinderfall, Zhyra's
// slowing silk, and the rank damage line every new hit rides.
import { describe, expect, it } from 'vitest';
import { identityFields } from '../server/entity_identity_wire';
import { RIFT_BOSS_ALIASES } from '../src/sim/content/rift/rift_boss_aliases';
import { RIFT_KIT_TUNING } from '../src/sim/content/rift/rift_boss_kit_tuning';
import { EXTRA_ACTION_ABILITY_ID } from '../src/sim/extra_action';
import { emberRainLandTimes } from '../src/sim/rift/rift_boss_kit/ember_rain';
import {
  type FloorProbe,
  roomCornerAnchors,
  shelterSpot,
} from '../src/sim/rift/rift_boss_kit/placement';
import type { RiftKitEffectView } from '../src/sim/rift/rift_boss_kit/types';
import type { RiftInstance } from '../src/sim/rift/types';
import type { Sim } from '../src/sim/sim';
import type { Entity, SimEvent } from '../src/sim/types';
import { entityDisplayName, mobHoverIdentity } from '../src/ui/entity_display_core';
import { extraActionState } from '../src/ui/hud/extra_action/extra_action_view';
import { riftBossAliasNameFor, riftBossAliasNameFromSource } from '../src/ui/rift_boss_alias_name';
import { bossFloor, run, seenKinds } from './util/rift_kit_floor';

function sturdy(e: Entity): void {
  if (e.dead) return;
  if (e.maxHp < 60000) e.maxHp = 60000;
  e.hp = e.maxHp;
}

function hold(sim: Sim, sec: number, keep: Entity[] = []): SimEvent[] {
  const out: SimEvent[] = [];
  for (let i = 0; i < Math.round(sec * 20); i++) {
    for (const e of keep) sturdy(e);
    out.push(...sim.tick(), ...sim.drainEvents());
  }
  return out;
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

function force(sim: Sim, inst: RiftInstance, key: string): void {
  if (!inst.riftBossKit) hold(sim, 0.05);
  const st = inst.riftBossKit;
  if (!st) throw new Error('kit not running');
  for (const k of Object.keys(st.timers)) st.timers[k] = k === key ? 0.05 : 999;
  st.busy = null;
  st.spacing = 0;
}

/** A flat open room, half-size 15 x 10, centred on (100, 50). */
function box(): FloorProbe {
  return {
    open: (x, z, r) => Math.abs(x - 100) <= 15 - r && Math.abs(z - 50) <= 10 - r,
    lift: () => 0,
  };
}

describe('Tholaris: the mirrors stand in the corners', () => {
  it('roomCornerAnchors finds one point per corner of the room, inset from the walls', () => {
    // From an off-centre spot the centre is still the room's own.
    const pts = roomCornerAnchors(box(), { x: 92, z: 46 }, 0, {
      bodyRadius: 1,
      inset: 2.5,
      maxReach: 30,
      minReach: 5,
    });
    expect(pts).toHaveLength(4);
    const quadrants = new Set(pts.map((p) => `${Math.sign(p.x - 100)}:${Math.sign(p.z - 50)}`));
    expect(quadrants.size).toBe(4);
    for (const p of pts) {
      expect(box().open(p.x, p.z, 1)).toBe(true);
      // Out in the corner, not a tight ring round the middle.
      expect(Math.hypot(p.x - 100, p.z - 50)).toBeGreaterThan(8);
    }
  });

  it('a real room: the boss and his three copies stand far apart, one per corner', () => {
    const { sim, inst, boss } = bossFloor('rift_boss_arcane', 'C');
    force(sim, inst, 'mirror');
    hold(sim, 0.3, [sim.player, boss]);
    const mirror = effects(inst, 'mirror')[0];
    expect(mirror).toBeDefined();
    const bodies = [boss, ...mirror.copyIds.map((id) => sim.entities.get(id) as Entity)];
    expect(bodies).toHaveLength(4);
    let closest = Infinity;
    for (let i = 0; i < bodies.length; i++)
      for (let j = i + 1; j < bodies.length; j++)
        closest = Math.min(
          closest,
          Math.hypot(bodies[i].pos.x - bodies[j].pos.x, bodies[i].pos.z - bodies[j].pos.z),
        );
    // The old ring put neighbours ~9.9 yd apart; corners are far wider.
    expect(closest).toBeGreaterThan(14);
  });
});

describe('Tholaris: the void shards fall at B (regression)', () => {
  it('a natural rank B fight drops void shards and they hit whoever stands under one', () => {
    const natural = bossFloor('rift_boss_arcane', 'B');
    const events = run(natural.sim, 40, [natural.sim.player, natural.boss]);
    expect(seenKinds(events).has('shard')).toBe(true);
    // The landing is a real hit on a (non-GM) player standing in a circle.
    const { sim, inst } = bossFloor('rift_boss_arcane', 'B', { gm: false });
    force(sim, inst, 'voidShards');
    let shard: Extract<RiftKitEffectView, { kind: 'shard' }> | undefined;
    for (let i = 0; i < 20 && !shard; i++) {
      hold(sim, 0.05, [sim.player]);
      shard = effects(inst, 'shard').find((s) => s.phase === 'falling');
    }
    if (!shard) throw new Error('no shard');
    const at = shard;
    sim.player.pos = { x: at.x, y: sim.player.pos.y, z: at.z };
    const landing = hold(sim, RIFT_KIT_TUNING.voidShards.fallSec + 0.3, [sim.player]);
    sim.player.pos = { x: at.x, y: sim.player.pos.y, z: at.z };
    expect(
      landing.some(
        (e) =>
          e.type === 'damage' &&
          e.targetId === sim.player.id &&
          e.ability === 'Void Shards' &&
          e.amount > 0,
      ),
    ).toBe(true);
  });

  it('rank C keeps only the mirror', () => {
    const { sim, boss } = bossFloor('rift_boss_arcane', 'C');
    const events = run(sim, 40, [sim.player, boss]);
    expect(seenKinds(events).has('shard')).toBe(false);
  });
});

describe('Ossenth: the skeleton Claw on the boss', () => {
  it('Claw rakes Ossenth from melee when he is the target (no "Out of range")', () => {
    const { sim, inst, boss } = bossFloor('rift_boss_necro', 'C');
    force(sim, inst, 'skeleton');
    hold(sim, 0.2, [sim.player]);
    expect(sim.player.riftKitForm).toBe('curse');
    // Kill the raised adds: only the boss is left to claw.
    for (const id of inst.riftBossKit?.raisedIds ?? []) {
      const add = sim.entities.get(id);
      if (add) {
        add.hp = 0;
        add.dead = true;
      }
    }
    // Melee on his body's edge: further than the Claw's own 6 yd from his pivot.
    sim.player.pos = { x: boss.pos.x, y: boss.pos.y, z: boss.pos.z + 6.5 };
    sim.targetEntity(boss.id);
    const hp0 = boss.hp;
    sim.drainEvents();
    sim.castAbility('extra_action', sim.player.id);
    const events = sim.drainEvents();
    expect(events.some((e) => e.type === 'error')).toBe(false);
    const expected = Math.round(boss.maxHp * RIFT_KIT_TUNING.skeleton.claw.bossMaxHpShare);
    expect(hp0 - boss.hp).toBeGreaterThan(0);
    expect(hp0 - boss.hp).toBeLessThanOrEqual(expected * 1.5);
  });

  it('a Grave Divide skeleton still cannot claw him', () => {
    const { sim, inst, boss } = bossFloor('rift_boss_necro', 'C');
    force(sim, inst, 'skeleton');
    hold(sim, 0.2, [sim.player]);
    sim.player.riftKitForm = 'divide';
    for (const id of inst.riftBossKit?.raisedIds ?? []) {
      const add = sim.entities.get(id);
      if (add) {
        add.hp = 0;
        add.dead = true;
      }
    }
    sim.player.pos = { x: boss.pos.x, y: boss.pos.y, z: boss.pos.z + 2 };
    sim.targetEntity(boss.id);
    const hp0 = boss.hp;
    sim.castAbility('extra_action', sim.player.id);
    expect(boss.hp).toBe(hp0);
  });
});

describe('Krellun: the tentacles stay and keep lashing', () => {
  it('a risen tentacle stands as a killable mob and lashes the nearest player again and again', () => {
    const { sim, inst, boss } = bossFloor('rift_boss_tide', 'B', { gm: false });
    force(sim, inst, 'tentacles');
    let tentacle: Extract<RiftKitEffectView, { kind: 'tentacle' }> | undefined;
    for (let i = 0; i < 60 && !tentacle; i++) {
      hold(sim, 0.05, [sim.player]);
      tentacle = effects(inst, 'tentacle')[0];
    }
    if (!tentacle) throw new Error('no tentacle');
    const T = RIFT_KIT_TUNING.tentacles;
    const t = tentacle;
    // Keep his other clocks quiet and his body out of the way.
    const st = inst.riftBossKit;
    if (!st) throw new Error('no kit');
    for (const k of Object.keys(st.timers)) st.timers[k] = 999;
    boss.riftKitHold = true;
    hold(sim, T.warnSec + T.slamSec + 0.2, [sim.player]);
    expect(t.phase).toBe('stand');
    const mob = t.entityId !== null ? sim.entities.get(t.entityId) : undefined;
    expect(mob?.templateId).toBe('hoard_abyssal_tentacle');
    // It wears the rift's name everywhere a client reads it (nameplate, target
    // frame, tooltip, combat log), never the vault's "Tentacle of the Maw".
    if (!mob) throw new Error('no tentacle mob');
    expect(mob.name).toBe(RIFT_BOSS_ALIASES.hoard_abyssal_tentacle);
    expect(mob.name).toBe('Depthmaw Tentacle');
    expect(identityFields(mob).nm).toBe('Depthmaw Tentacle');
    expect(entityDisplayName(mob)).toBe('Depthmaw Tentacle');
    expect(mobHoverIdentity(mob).name).toBe('Depthmaw Tentacle');
    // A log line naming it by its English source reverses to the same rift name.
    expect(riftBossAliasNameFromSource(mob.name)).toBe('Depthmaw Tentacle');
    expect(riftBossAliasNameFor(mob.templateId, mob.name)).toBe('Depthmaw Tentacle');
    expect(mob?.maxHp).toBe(Math.round(boss.maxHp * T.healthShare));
    // A player standing within reach is lashed: telegraph first, then the hit.
    const events: SimEvent[] = [];
    let lashes = 0;
    for (
      let i = 0;
      i < Math.round((T.firstLashSec + T.lashEverySec * 2 + T.lashWarnSec) * 20);
      i++
    ) {
      sim.player.pos = { x: t.x + 4, y: sim.player.pos.y, z: t.z };
      sturdy(sim.player);
      events.push(...sim.tick(), ...sim.drainEvents());
      lashes = Math.max(lashes, effects(inst, 'tentacleLash').length);
    }
    const hitsOnPlayer = events.filter(
      (e) => e.type === 'damage' && e.targetId === sim.player.id && e.ability === 'Abyssal Lash',
    ).length;
    expect(hitsOnPlayer).toBeGreaterThanOrEqual(2);
    expect(t.phase).toBe('stand');
    // Cut down: it sinks and its mob leaves the floor.
    if (mob) {
      mob.hp = 0;
      mob.dead = true;
    }
    hold(sim, 0.1, [sim.player]);
    expect(t.phase).toBe('sink');
    expect(mob ? sim.entities.has(mob.id) : false).toBe(false);
    hold(sim, T.sinkSec + 0.1, [sim.player]);
    expect(effects(inst, 'tentacle').some((e) => e.id === t.id)).toBe(false);
  });

  it('never stands more than the cap, and the boss dying takes every tentacle with him', () => {
    const { sim, inst, boss } = bossFloor('rift_boss_tide', 'A');
    const T = RIFT_KIT_TUNING.tentacles;
    for (let round = 0; round < 3; round++) {
      force(sim, inst, 'tentacles');
      hold(sim, T.warnSec + T.slamSec + 0.5, [sim.player, boss]);
    }
    const live = effects(inst, 'tentacle').filter((e) => e.phase !== 'sink');
    expect(live.length).toBeGreaterThan(0);
    expect(live.length).toBeLessThanOrEqual(T.count);
    const ids = live.map((e) => e.entityId).filter((id): id is number => id !== null);
    expect(ids.length).toBe(live.length);
    boss.hp = 0;
    boss.dead = true;
    hold(sim, 0.1);
    for (const id of ids) expect(sim.entities.has(id)).toBe(false);
  });
});

describe('Krellun: a full corruption bar holds', () => {
  it('the bar never resets itself; the ruptures are capped below a one-shot', () => {
    const { sim, inst, boss } = bossFloor('rift_boss_tide', 'S', { gm: false });
    hold(sim, 1.5, [sim.player]);
    const st = inst.riftBossKit;
    if (!st) throw new Error('no kit');
    boss.riftKitHold = true;
    st.corruption.set(sim.player.id, RIFT_KIT_TUNING.corruption.max);
    const events: SimEvent[] = [];
    for (let i = 0; i < 5 * 20; i++) {
      // A real (small) health pool: each rupture must stay under a one-shot.
      sim.player.maxHp = 800;
      sim.player.hp = 800;
      events.push(...sim.tick(), ...sim.drainEvents());
    }
    expect(st.corruption.get(sim.player.id)).toBe(RIFT_KIT_TUNING.corruption.max);
    expect(sim.player.dead).toBe(false);
    const ruptures = events.filter(
      (e) => e.type === 'damage' && e.targetId === sim.player.id && e.ability === 'Abyssal Rupture',
    );
    expect(ruptures.length).toBeGreaterThanOrEqual(2);
    for (const r of ruptures) if (r.type === 'damage') expect(r.amount).toBeLessThan(800);
    expect(
      events.some((e) => e.type === 'log' && e.text.startsWith('The abyss ruptures inside you!')),
    ).toBe(true);
  });
});

describe('Durgan: the duel', () => {
  it('solo: the challenge never starts and says once why', () => {
    const { sim, inst, boss } = bossFloor('rift_boss_brute', 'C');
    const events: SimEvent[] = [];
    for (let i = 0; i < 2; i++) {
      force(sim, inst, 'duel');
      events.push(...hold(sim, 1, [sim.player, boss]));
    }
    expect(seenKinds(events).has('duel')).toBe(false);
    const notes = events.filter(
      (e) =>
        e.type === 'log' &&
        e.text.startsWith("Riftsunder's Challenge needs two players") &&
        e.pid === sim.player.id,
    );
    expect(notes).toHaveLength(1);
  });

  it('only the two duelists stand in the ring: anyone else is thrown back out', () => {
    const { sim, inst, boss, partner } = bossFloor('rift_boss_brute', 'C', { partner: true });
    if (!partner) throw new Error('no partner');
    const thirdId = sim.addPlayer('priest', 'Third', { autoEquip: true });
    const third = sim.entities.get(thirdId) as Entity;
    third.gm = true;
    third.pos = { x: boss.pos.x - 2, y: boss.pos.y, z: boss.pos.z + 3 };
    inst.memberIds.add(thirdId);
    force(sim, inst, 'duel');
    let duel: Extract<RiftKitEffectView, { kind: 'duel' }> | undefined;
    for (let i = 0; i < 40 && !duel; i++) {
      hold(sim, 0.05, [sim.player, partner, third, boss]);
      duel = effects(inst, 'duel')[0];
    }
    if (!duel) throw new Error('no duel');
    const ring = duel;
    const outsider = [sim.player, partner, third].find(
      (p) => p.id !== ring.aId && p.id !== ring.bId,
    ) as Entity;
    // Walk the outsider into the middle of the ring: next tick they are out.
    outsider.pos = { x: ring.x + 0.3, y: outsider.pos.y, z: ring.z };
    hold(sim, 0.05, [sim.player, partner, third, boss]);
    const d = Math.hypot(outsider.pos.x - ring.x, outsider.pos.z - ring.z);
    expect(d).toBeGreaterThanOrEqual(ring.radius + RIFT_KIT_TUNING.duel.outsiderBody - 1e-6);
    expect(effects(inst, 'duelRepel').some((e) => e.targetId === outsider.id)).toBe(true);
    // The duelists themselves are untouched by it (still inside).
    for (const id of [ring.aId, ring.bId]) {
      const p = sim.entities.get(id) as Entity;
      expect(Math.hypot(p.pos.x - ring.x, p.pos.z - ring.z)).toBeLessThan(ring.radius);
    }
  });
});

describe('Zhyra: the silk slows', () => {
  it('touching a strand snares the toucher with a visible slow, besides her pounce', () => {
    const { sim, inst, boss } = bossFloor('rift_boss_venom', 'B');
    force(sim, inst, 'threads');
    let threads: Extract<RiftKitEffectView, { kind: 'threads' }> | undefined;
    for (let i = 0; i < 40 && !threads; i++) {
      hold(sim, 0.05, [sim.player, boss]);
      threads = effects(inst, 'threads')[0];
    }
    if (!threads) throw new Error('no threads');
    hold(sim, RIFT_KIT_TUNING.threads.weaveSec + 0.1, [sim.player, boss]);
    const t = threads.threads[0];
    sim.player.pos = { x: (t.ax + t.bx) / 2, y: sim.player.pos.y, z: (t.az + t.bz) / 2 };
    hold(sim, 0.1, [sim.player, boss]);
    const snare = sim.player.auras.find((a) => a.id === 'rift_kit_silk_snare');
    expect(snare?.kind).toBe('slow');
    expect(snare?.value).toBe(RIFT_KIT_TUNING.threads.slowMult);
    expect(snare?.duration).toBe(RIFT_KIT_TUNING.threads.slowSec);
    expect(t.snapped).toBe(true);
    expect(effects(inst, 'pounce').length + effects(inst, 'ambush').length).toBeGreaterThan(0);
  });
});

describe('Mavrok: the heat discharge button (regression)', () => {
  const HT = RIFT_KIT_TUNING.heat;
  const heatBook = (inst: RiftInstance, id: number) => inst.riftBossKit?.heat.get(id);

  it('after a real fight the press vents the bar and bursts him', () => {
    const { sim, inst, boss } = bossFloor('rift_boss_ember', 'B');
    // Fight him for real: face him and auto attack until the bar is past the minimum.
    sim.player.pos = { x: boss.pos.x, y: boss.pos.y, z: boss.pos.z - 2.5 };
    sim.player.facing = Math.atan2(boss.pos.x - sim.player.pos.x, boss.pos.z - sim.player.pos.z);
    sim.player.targetId = boss.id;
    sim.player.autoAttack = true;
    for (let i = 0; i < 20 * 20 && (heatBook(inst, sim.player.id)?.heat ?? 0) < 40; i++)
      hold(sim, 0.05, [sim.player, boss]);
    const book = heatBook(inst, sim.player.id);
    if (!book) throw new Error('no heat');
    expect(book.dealt).toBeGreaterThan(0);
    const before = boss.hp;
    sim.castAbility(EXTRA_ACTION_ABILITY_ID, sim.player.id);
    const events = hold(sim, 0.1, [sim.player]);
    expect(book.heat).toBeLessThan(HT.minHeat);
    expect(
      events.some(
        (e) => e.type === 'damage' && e.targetId === boss.id && e.ability === 'Heat Discharge',
      ),
    ).toBe(true);
    expect(boss.hp).toBeLessThan(before);
  });

  it('a bar past the minimum always vents, even before any hit landed', () => {
    const { sim, inst, boss } = bossFloor('rift_boss_ember', 'B');
    hold(sim, 0.2, [sim.player, boss]);
    const book = heatBook(inst, sim.player.id);
    if (!book) throw new Error('no heat');
    book.dealt = 0;
    book.heat = 60;
    // One tick so the worn heat (what the button reads) catches up.
    hold(sim, 0.05, [sim.player, boss]);
    sim.castAbility(EXTRA_ACTION_ABILITY_ID, sim.player.id);
    const events = hold(sim, 0.05, [sim.player, boss]);
    expect(book.heat).toBeLessThan(HT.minHeat);
    expect(events.some((e) => e.type === 'error' && e.pid === sim.player.id)).toBe(false);
  });

  it('below the minimum it is refused and the button reads not ready', () => {
    const { sim, inst, boss } = bossFloor('rift_boss_ember', 'B');
    hold(sim, 0.2, [sim.player, boss]);
    const book = heatBook(inst, sim.player.id);
    if (!book) throw new Error('no heat');
    book.heat = HT.minHeat - 5;
    hold(sim, 0.05, [sim.player, boss]);
    const state = extraActionState({
      dead: false,
      auras: sim.player.auras,
      slot: 0,
      cooldowns: sim.player.cooldowns,
      castingAbility: null,
      castTotal: 0,
      castRemaining: 0,
      keyLabel: '',
    });
    expect(state.meter).toBe(true);
    expect(state.short).toBe(true);
    const heat = book.heat;
    sim.castAbility(EXTRA_ACTION_ABILITY_ID, sim.player.id);
    hold(sim, 0.05, [sim.player, boss]);
    expect(book.heat).toBeGreaterThanOrEqual(heat);
  });
});

describe('Mavrok: Cinder Hail (meteors and a safe spot)', () => {
  const CH = RIFT_KIT_TUNING.emberRain;

  it('shelterSpot: open floor, away from the boss, within a walk of every player', () => {
    let seed = 7;
    const draw = (lo: number, hi: number) => {
      seed = (seed * 16807) % 2147483647;
      return lo + ((seed - 1) / 2147483646) * (hi - lo);
    };
    const players = [
      { x: 95, z: 48 },
      { x: 104, z: 53 },
    ];
    const boss = { x: 100, z: 50 };
    const at = shelterSpot(draw, box(), {
      players,
      boss,
      radius: CH.shelterRadius,
      minBossDist: CH.shelterMinBossDist,
      maxReach: CH.shelterReach,
      refLift: 0,
      attempts: 10,
    });
    if (!at) throw new Error('no shelter');
    expect(box().open(at.x, at.z, CH.shelterRadius)).toBe(true);
    expect(Math.hypot(at.x - boss.x, at.z - boss.z)).toBeGreaterThanOrEqual(CH.shelterMinBossDist);
    for (const p of players)
      expect(Math.hypot(at.x - p.x, at.z - p.z)).toBeLessThanOrEqual(CH.shelterReach);
    // A room too small for it: no shelter (the call retries later).
    const tiny: FloorProbe = {
      open: (x, z, r) => Math.hypot(x - 100, z - 50) <= 3 - r,
      lift: () => 0,
    };
    expect(
      shelterSpot(draw, tiny, {
        players,
        boss,
        radius: CH.shelterRadius,
        minBossDist: CH.shelterMinBossDist,
        maxReach: CH.shelterReach,
        refLift: 0,
        attempts: 4,
      }),
    ).toBeNull();
  });

  it('the meteors land one after another, all before the blast', () => {
    const times = emberRainLandTimes(5);
    for (let i = 1; i < times.length; i++) expect(times[i]).toBeGreaterThan(times[i - 1]);
    expect(times[0]).toBeGreaterThanOrEqual(CH.fallSec);
    expect(times[times.length - 1]).toBeLessThan(CH.castSec);
  });

  it('rank B: meteors fall outside the shelter, and the blast spares only who stands in it', () => {
    const { sim, inst, boss, partner } = bossFloor('rift_boss_ember', 'B', {
      gm: false,
      partner: true,
    });
    if (!partner) throw new Error('no partner');
    partner.gm = false;
    force(sim, inst, 'emberRain');
    let rain: Extract<RiftKitEffectView, { kind: 'emberRain' }> | undefined;
    for (let i = 0; i < 40 && !rain; i++) {
      hold(sim, 0.05, [sim.player, partner, boss]);
      rain = effects(inst, 'emberRain')[0];
    }
    if (!rain) throw new Error('no cinder hail');
    const r = rain;
    expect(r.meteors.length).toBeGreaterThan(0);
    for (const m of r.meteors)
      expect(Math.hypot(m.x - r.shelterX, m.z - r.shelterZ)).toBeGreaterThan(r.shelterRadius);
    expect(Math.hypot(r.shelterX - boss.pos.x, r.shelterZ - boss.pos.z)).toBeGreaterThanOrEqual(
      CH.shelterMinBossDist - 1e-6,
    );
    // The player shelters; the partner stays out by the boss.
    const events: SimEvent[] = [];
    for (let i = 0; i < Math.round((CH.castSec + 0.3) * 20); i++) {
      sim.player.pos = { x: r.shelterX, y: sim.player.pos.y, z: r.shelterZ };
      partner.pos = { x: boss.pos.x + 2, y: partner.pos.y, z: boss.pos.z };
      sturdy(sim.player);
      sturdy(partner);
      events.push(...sim.tick(), ...sim.drainEvents());
    }
    expect(r.meteors.every((m) => m.landed)).toBe(true);
    const blasts = (id: number) =>
      events.filter((e) => e.type === 'damage' && e.targetId === id && e.ability === 'Forge Blast');
    expect(blasts(sim.player.id)).toHaveLength(0);
    expect(blasts(partner.id)).toHaveLength(1);
    expect(boss.riftKitHold).toBeFalsy();
  });

  it('rank C has no Cinder Hail', () => {
    const { sim, boss } = bossFloor('rift_boss_ember', 'C');
    const events = run(sim, 45, [sim.player, boss]);
    expect(seenKinds(events).has('emberRain')).toBe(false);
  });
});
