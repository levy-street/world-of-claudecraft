// Tholaris's Mirror of the Self (src/sim/rift/rift_boss_kit/reflections.ts):
// a void reflection of every player steps out beside them and hunts them with
// their own attacks; each takes half damage from its own player, full damage
// from everyone else; a survivor collapses into its player at the time limit.
// The pure rules (reflection_rules.ts) are pinned at the bottom.
import { describe, expect, it } from 'vitest';
import { RIFT_KIT_NAMES, RIFT_KIT_TUNING } from '../src/sim/content/rift/rift_boss_kit_tuning';
import {
  isRiftVoidReflection,
  RIFT_VOID_REFLECTION_CLASSES,
  RIFT_VOID_REFLECTION_MOBS,
  riftVoidReflectionLook,
  riftVoidReflectionTemplate,
} from '../src/sim/content/rift/void_reflections';
import { MOBS } from '../src/sim/data';
import {
  isCopyableAttack,
  type ReflectionAttack,
  type ReflectionKitEntry,
  reflectionAttacksFor,
  reflectionFightsInMelee,
  reflectionHitMult,
  reflectionStep,
} from '../src/sim/rift/rift_boss_kit/reflection_rules';
import { riftKitCadence } from '../src/sim/rift/rift_boss_kit/rules';
import type { RiftKitEffectView } from '../src/sim/rift/rift_boss_kit/types';
import type { RiftInstance } from '../src/sim/rift/types';
import type { Sim } from '../src/sim/sim';
import { addThreat } from '../src/sim/threat';
import type { Entity, RiftTier, SimEvent } from '../src/sim/types';
import { bossFloor } from './util/rift_kit_floor';

const RF = RIFT_KIT_TUNING.reflections;
type ReflectionView = Extract<RiftKitEffectView, { kind: 'reflection' }>;

/** Keep a body standing: a player on a deep pool, the boss topped up at his
 *  own rank health (his pool sizes the reflections). */
function sturdy(e: Entity): void {
  if (e.dead) return;
  if (e.kind === 'player' && e.maxHp < 60000) e.maxHp = 60000;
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

function views(inst: RiftInstance): ReflectionView[] {
  return (inst.riftBossKit?.effects.filter((e) => e.kind === 'reflection') ??
    []) as ReflectionView[];
}

/** Every timer far away but the reflections' (the void shards stay out). */
function force(sim: Sim, inst: RiftInstance): void {
  if (!inst.riftBossKit) hold(sim, 0.05);
  const st = inst.riftBossKit;
  if (!st) throw new Error('kit not running');
  for (const k of Object.keys(st.timers)) st.timers[k] = k === 'reflections' ? 0.05 : 999;
  st.busy = null;
  st.spacing = 0;
}

/** Summon and wait until every reflection stood up (hunt). */
function summon(sim: Sim, inst: RiftInstance, keep: Entity[]): SimEvent[] {
  force(sim, inst);
  return hold(sim, 0.2 + RF.summonSec, keep);
}

function reflectionOf(sim: Sim, owner: Entity): Entity | undefined {
  return [...sim.entities.values()].find((e) => e.riftKitReflectionOf === owner.id && !e.dead);
}

/** A floor with `extra` more players beside the leader (all in the room). */
function group(
  tier: RiftTier,
  extra: number,
  opts: { gm?: boolean } = {},
): { sim: Sim; inst: RiftInstance; boss: Entity; players: Entity[] } {
  const { sim, inst, boss } = bossFloor('rift_boss_arcane', tier, { gm: opts.gm });
  const players = [sim.player];
  const classes = ['mage', 'priest', 'rogue', 'hunter', 'paladin', 'druid', 'shaman', 'warlock'];
  for (let i = 0; i < extra; i++) {
    const cls = classes[i % classes.length] as 'mage';
    const pid = sim.addPlayer(cls, `Member${i}`, { autoEquip: true });
    const p = sim.entities.get(pid) as Entity;
    p.level = sim.player.level;
    p.maxHp = 60000;
    p.hp = 60000;
    p.gm = opts.gm ?? true;
    const a = (i / Math.max(1, extra)) * Math.PI * 2;
    p.pos = { x: boss.pos.x + Math.sin(a) * 6, y: boss.pos.y, z: boss.pos.z + Math.cos(a) * 6 };
    inst.memberIds.add(pid);
    addThreat(boss, pid, 10);
    players.push(p);
  }
  return { sim, inst, boss, players };
}

describe('Tholaris: Mirror of the Self', () => {
  it('summons one reflection per player beside them, on their class body, named after them', () => {
    const { sim, inst, boss, players } = group('B', 2);
    const events = summon(sim, inst, [boss, ...players]);
    // The telegraph: his yell, and a cast bar while the rifts open.
    expect(
      events.some(
        (e) => e.type === 'chat' && e.channel === 'yell' && e.text === 'Face the void within you.',
      ),
    ).toBe(true);
    for (const p of players) {
      const r = reflectionOf(sim, p);
      expect(r, p.name).toBeDefined();
      if (!r) continue;
      const look = riftVoidReflectionLook(r.templateId);
      expect(look?.cls).toBe(p.templateId);
      expect(r.name).toBe(`Reflection of ${p.name}`);
      expect(r.maxHp).toBe(Math.round(boss.maxHp * RF.healthShare));
      expect(Math.hypot(r.pos.x - p.pos.x, r.pos.z - p.pos.z)).toBeLessThan(RF.spawnDist + 1.5);
      // It is Tholaris's add: it leaves with him.
      expect(boss.summonedIds).toContain(r.id);
      expect(inst.mobIds).toContain(r.id);
    }
    expect(views(inst).filter((v) => v.phase === 'hunt')).toHaveLength(players.length);
    // Each player is told what to do, once.
    for (const p of players) {
      const lines = events.filter(
        (e) => e.type === 'log' && 'pid' in e && e.pid === p.id && /Your reflection/.test(e.text),
      );
      expect(lines).toHaveLength(1);
      expect(lines[0].type === 'log' && lines[0].text).toMatch(/trade targets/);
    }
  });

  it('hunts its own player with copies of their own attacks', () => {
    const { sim, inst, boss, players } = group('B', 1, { gm: false });
    summon(sim, inst, [boss]);
    const events = hold(sim, 8, [...players, boss]);
    for (const p of players) {
      const r = reflectionOf(sim, p) as Entity;
      const hits = events.filter(
        (e) => e.type === 'damage' && e.sourceId === r.id && e.amount > 0,
      ) as Extract<SimEvent, { type: 'damage' }>[];
      expect(hits.length, p.name).toBeGreaterThan(0);
      // Only ever its own player.
      for (const h of hits) expect(h.targetId).toBe(p.id);
      const kit = sim.players.get(p.id)?.known ?? [];
      const own = new Set(kit.map((k) => k.def.name));
      for (const h of hits)
        expect(own.has(h.ability ?? '') || h.ability === RIFT_KIT_NAMES.reflectionBlow).toBe(true);
      // Rift scale, never a one-shot: well under a quarter of a sturdy pool.
      for (const h of hits) expect(h.amount).toBeLessThan(p.maxHp * 0.25);
    }
  });

  it('takes half damage from its own player, full damage from anyone else (trading targets)', () => {
    const { sim, inst, boss, players } = group('A', 1);
    summon(sim, inst, [boss, ...players]);
    const [a, b] = players;
    const ra = reflectionOf(sim, a) as Entity;
    const rb = reflectionOf(sim, b) as Entity;
    const hit = (from: Entity, to: Entity): number => {
      const before = to.hp;
      sim.dealDamage(from, to, 100, false, 'physical', null, 'hit');
      return before - to.hp;
    };
    const own = hit(a, ra);
    const swapped = hit(b, ra);
    expect(own).toBeGreaterThan(0);
    expect(swapped).toBeGreaterThan(0);
    expect(own / swapped).toBeCloseTo(RF.ownDamageMult, 1);
    // And the other way round.
    expect(hit(b, rb) / hit(a, rb)).toBeCloseTo(RF.ownDamageMult, 1);
  });

  it('a group that trades targets kills every reflection before the limit; a kill shatters it', () => {
    const { sim, inst, boss, players } = group('S', 1, { gm: false });
    summon(sim, inst, [boss]);
    const [a, b] = players;
    const ra = reflectionOf(sim, a) as Entity;
    const rb = reflectionOf(sim, b) as Entity;
    // ~180 DPS each, swapped: each kills the OTHER player's reflection.
    const dps = 180;
    let t = 0;
    while ((!ra.dead || !rb.dead) && t < RF.limitSec) {
      for (const p of players) sturdy(p);
      if (!ra.dead) sim.dealDamage(b, ra, dps / 20, false, 'physical', null, 'hit');
      if (!rb.dead) sim.dealDamage(a, rb, dps / 20, false, 'physical', null, 'hit');
      sim.tick();
      sim.drainEvents();
      t += 1 / 20;
    }
    expect(ra.dead && rb.dead).toBe(true);
    expect(t).toBeLessThan(RF.limitSec);
    hold(sim, 0.1, [boss]);
    expect(views(inst).map((v) => v.phase)).toEqual(['shatter', 'shatter']);
    // At S, beating your own alone at the same DPS would NOT make the limit.
    const own = (boss.maxHp * RF.healthShare) / (dps * RF.ownDamageMult);
    expect(own).toBeGreaterThan(RF.limitSec);
  });

  it('a reflection left standing collapses into its player at the limit: heavy, never lethal', () => {
    const { sim, inst, boss } = bossFloor('rift_boss_arcane', 'S', { gm: false });
    summon(sim, inst, [boss, sim.player]);
    const r = reflectionOf(sim, sim.player) as Entity;
    expect(r).toBeDefined();
    // Survive the hunt untouched (nobody hits the reflection).
    hold(sim, RF.limitSec - 0.3, [boss, sim.player]);
    expect(sim.entities.has(r.id)).toBe(true);
    // The last moment: a realistic S-rank pool, full, and Tholaris held still
    // so only the collapse can land.
    boss.riftKitHold = true;
    // (His melee's Spell Vulnerability would amplify it like any spell: off
    // here, so the cap itself is what is pinned.)
    sim.player.auras = sim.player.auras.filter((a) => a.kind !== 'spellvuln');
    sim.player.maxHp = 1126;
    sim.player.hp = 1126;
    const events: SimEvent[] = [];
    for (let i = 0; i < 12; i++) events.push(...sim.tick(), ...sim.drainEvents());
    const collapse = events.find(
      (e) => e.type === 'damage' && e.ability === RIFT_KIT_NAMES.reflectionCollapse,
    ) as Extract<SimEvent, { type: 'damage' }> | undefined;
    expect(collapse).toBeDefined();
    expect(collapse?.targetId).toBe(sim.player.id);
    // Heavy: most of the pool, more than three copied hits together ...
    expect(collapse?.amount ?? 0).toBeGreaterThan(RF.max * 22.4 * 3);
    // ... but capped below a one-shot from full health.
    expect(collapse?.amount ?? 0).toBeLessThan(1126);
    expect(sim.player.dead).toBe(false);
    expect(sim.entities.has(r.id)).toBe(false);
    expect(views(inst).some((v) => v.phase === 'collapse')).toBe(true);
  });

  it('solo: no one to trade with, so the player hits it at full damage and can beat the clock', () => {
    const { sim, inst, boss } = bossFloor('rift_boss_arcane', 'S');
    const events = summon(sim, inst, [boss, sim.player]);
    const r = reflectionOf(sim, sim.player) as Entity;
    const before = r.hp;
    sim.dealDamage(sim.player, r, 100, false, 'physical', null, 'hit');
    expect(before - r.hp).toBeGreaterThan(90);
    // The solo line says so.
    const line = events.find((e) => e.type === 'log' && /Your reflection/.test(e.text));
    expect(line?.type === 'log' && line.text).toMatch(/Strike it down/);
    // ~180 DPS kills even the S reflection well inside the limit.
    expect(r.maxHp / 180).toBeLessThan(RF.limitSec * 0.7);
  });

  it('a reflection whose player left the room fades harmlessly', () => {
    const { sim, inst, boss, players } = group('B', 1);
    summon(sim, inst, [boss, ...players]);
    const [, b] = players;
    const rb = reflectionOf(sim, b) as Entity;
    inst.memberIds.delete(b.id);
    b.pos = { x: b.pos.x + 500, y: b.pos.y, z: b.pos.z };
    const events = hold(sim, 0.5, [boss, sim.player]);
    expect(sim.entities.has(rb.id)).toBe(false);
    expect(views(inst).find((v) => v.ownerId === b.id)?.phase).toBe('fade');
    expect(
      events.some((e) => e.type === 'damage' && e.ability === RIFT_KIT_NAMES.reflectionCollapse),
    ).toBe(false);
  });

  it('caps at five reflections in a raid-size room', () => {
    const { sim, inst, boss, players } = group('B', 9);
    expect(players).toHaveLength(10);
    summon(sim, inst, [boss, ...players]);
    const live = [...sim.entities.values()].filter((e) => e.riftKitReflectionOf !== undefined);
    expect(live).toHaveLength(5);
    expect(new Set(live.map((e) => e.riftKitReflectionOf)).size).toBe(5);
  });

  it('rank scaling: slow at C and B, faster at A and S; health and hits grow with rank', () => {
    expect(riftKitCadence(RF.everySec, 2)).toBe(RF.everySec);
    expect(riftKitCadence(RF.everySec, 3)).toBeLessThan(RF.everySec);
    expect(riftKitCadence(RF.attackEverySec, 4)).toBeLessThan(RF.attackEverySec);
    const hp: number[] = [];
    for (const tier of ['C', 'B', 'A', 'S'] as const) {
      const { sim, inst, boss } = bossFloor('rift_boss_arcane', tier);
      summon(sim, inst, [boss, sim.player]);
      const r = reflectionOf(sim, sim.player) as Entity;
      expect(r, tier).toBeDefined();
      hp.push(r.maxHp);
    }
    for (let i = 1; i < hp.length; i++) expect(hp[i], hp.join(',')).toBeGreaterThan(hp[i - 1]);
    // The rank's own fight: the second summon follows the first on the cadence.
    const { sim, inst, boss } = bossFloor('rift_boss_arcane', 'A');
    const starts: number[] = [];
    let tick = 0;
    let summoning = false;
    for (let i = 0; i < 20 * 120 && starts.length < 2; i++) {
      sturdy(boss);
      sturdy(sim.player);
      sim.tick();
      sim.drainEvents();
      tick++;
      // Kill each reflection at once, so the next summon is not held up.
      for (const e of sim.entities.values())
        if (e.riftKitReflectionOf !== undefined && !e.dead)
          sim.dealDamage(sim.player, e, 1e6, false, 'physical', null, 'hit');
      const now = views(inst).some((v) => v.phase === 'summon');
      if (now && !summoning) starts.push(tick / 20);
      summoning = now;
    }
    expect(starts).toHaveLength(2);
    expect(starts[0]).toBeCloseTo(RF.firstSec, 0);
    expect(starts[1] - starts[0]).toBeLessThan(RF.everySec);
  });

  it('is deterministic: two sims on the same seed produce the same reflections and hits', () => {
    const stream = (): string => {
      const { sim, inst, boss, players } = group('A', 2, { gm: false });
      summon(sim, inst, [boss]);
      const out = hold(sim, 6, [boss, ...players]).filter(
        (e) => e.type === 'damage' || e.type === 'riftBossKit',
      );
      return JSON.stringify(out);
    };
    const a = stream();
    expect(a.length).toBeGreaterThan(100);
    expect(stream()).toBe(a);
  });
});

describe('Tholaris: reflection templates', () => {
  it('one template per class and body, all named Void Reflection, no loot and no xp', () => {
    expect(Object.keys(RIFT_VOID_REFLECTION_MOBS)).toHaveLength(
      RIFT_VOID_REFLECTION_CLASSES.length * 2,
    );
    for (const cls of RIFT_VOID_REFLECTION_CLASSES) {
      for (const body of ['male', 'female'] as const) {
        const id = riftVoidReflectionTemplate(cls, body);
        expect(isRiftVoidReflection(id)).toBe(true);
        expect(riftVoidReflectionLook(id)).toEqual({ cls, body });
        const t = MOBS[id];
        expect(t?.name).toBe('Void Reflection');
        expect(t?.loot ?? []).toHaveLength(0);
      }
    }
    expect(isRiftVoidReflection('rift_boss_arcane')).toBe(false);
    expect(riftVoidReflectionLook('rift_boss_arcane')).toBeNull();
  });
});

describe('Tholaris: reflection rules', () => {
  const fallback: ReflectionAttack = {
    name: 'Mirrored Blow',
    abilityId: null,
    school: 'arcane',
    melee: true,
    castSec: 0,
  };
  const entry = (
    id: string,
    over: Partial<ReflectionKitEntry['def']> = {},
    effect = 'directDamage',
    castTime = 0,
  ): ReflectionKitEntry => ({
    def: {
      id,
      name: id,
      school: 'fire',
      range: 30,
      passive: false,
      requiresTarget: true,
      targetType: 'enemy',
      targetMode: undefined,
      learnLevel: 1,
      ...over,
    } as ReflectionKitEntry['def'],
    castTime,
    effects: [{ type: effect as 'directDamage' }],
  });

  it('copies only attacks that hurt an enemy target', () => {
    expect(isCopyableAttack(entry('bolt'))).toBe(true);
    expect(isCopyableAttack(entry('heal', {}, 'heal'))).toBe(false);
    expect(isCopyableAttack(entry('aura', { passive: true }))).toBe(false);
    expect(isCopyableAttack(entry('rain', { targetMode: 'position' } as never))).toBe(false);
    expect(isCopyableAttack(entry('buff', { targetType: 'friendly' } as never))).toBe(false);
  });

  it('picks the three most advanced attacks; a healer still gets attacks; none falls back', () => {
    const kit = [
      entry('smite', { learnLevel: 1 }, 'directDamage', 2.5),
      entry('flash_heal', { learnLevel: 4 }, 'heal'),
      entry('pain', { learnLevel: 4 }, 'dot'),
      entry('holy_fire', { learnLevel: 10 }, 'directDamage', 3),
      entry('mind_blast', { learnLevel: 8 }),
    ];
    const picks = reflectionAttacksFor(kit, RF.maxCastSec, fallback);
    expect(picks.map((p) => p.abilityId)).toEqual(['holy_fire', 'mind_blast', 'pain']);
    // Casts are clamped so the cast bar stays a short, readable tell.
    expect(picks[0].castSec).toBe(RF.maxCastSec);
    expect(reflectionAttacksFor([entry('h', {}, 'heal')], 1.5, fallback)).toEqual([fallback]);
  });

  it('melee or ranged by what it copied', () => {
    const melee = { ...fallback, melee: true };
    const ranged = { ...fallback, melee: false };
    expect(reflectionFightsInMelee([melee, melee, ranged])).toBe(true);
    expect(reflectionFightsInMelee([ranged, ranged, melee])).toBe(false);
  });

  it('own damage is cut only while someone else can trade', () => {
    expect(reflectionHitMult(1, 1, 2, 0.5)).toBe(0.5);
    expect(reflectionHitMult(2, 1, 2, 0.5)).toBe(1);
    expect(reflectionHitMult(1, 1, 1, 0.5)).toBe(1);
  });

  it('glides toward its player and stops at reach', () => {
    const s = reflectionStep({ x: 0, z: 0 }, { x: 10, z: 0 }, 2, 1);
    expect(s).toEqual({ x: 1, z: 0, moved: true });
    const last = reflectionStep({ x: 7.5, z: 0 }, { x: 10, z: 0 }, 2, 1);
    expect(last.x).toBeCloseTo(8, 5);
    expect(reflectionStep({ x: 8, z: 0 }, { x: 10, z: 0 }, 2, 1).moved).toBe(false);
  });
});
