// Ranked-rift boss kits (src/sim/rift/rift_boss_kit/): the rift-only names, the
// rank gating, each mechanic end to end on a real boss floor, the vault
// exclusion, and determinism. The pure rules are pinned separately in
// tests/rift_boss_kit_rules.test.ts.
import { describe, expect, it } from 'vitest';
import { identityFields } from '../server/entity_identity_wire';
import { RiftBossKitMirror } from '../src/net/rift_boss_kit_mirror';
import { RIFT_BOSS_ALIASES } from '../src/sim/content/rift/rift_boss_aliases';
import { RIFT_KIT_AURA, RIFT_KIT_TUNING } from '../src/sim/content/rift/rift_boss_kit_tuning';
import { BUILTIN_WORLD, MOBS } from '../src/sim/data';
import { EXTRA_ACTION_ABILITY_ID } from '../src/sim/extra_action';
import { RIFT_TIER_INFO } from '../src/sim/rift/portals';
import type { RiftBossKitView } from '../src/sim/rift/rift_boss_kit/types';
import { generateRiftFloor, isSetPieceSeed, riftFloorCount } from '../src/sim/rift/rift_gen';
import type { RiftInstance } from '../src/sim/rift/types';
import { makeVaultSeed } from '../src/sim/rift/vault_seed';
import { Sim } from '../src/sim/sim';
import { addThreat } from '../src/sim/threat';
import type { Entity, RiftTier, SimEvent, WorldContent } from '../src/sim/types';

const WORLD: WorldContent = { ...BUILTIN_WORLD, camps: [], npcs: {}, groundObjects: [] };

function active(sim: Sim): RiftInstance {
  const inst = sim.riftInstances.find((i) => i.partyKey !== null);
  if (!inst) throw new Error('no active rift');
  return inst;
}

function killTrash(sim: Sim): void {
  const inst = active(sim);
  for (const id of inst.mobIds) {
    if (id === inst.bossId) continue;
    const e = sim.entities.get(id);
    if (e) {
      e.hp = 0;
      e.dead = true;
    }
  }
}

const seedCache = new Map<string, number>();
function seedWithFinalBoss(templateId: string, baseLevel: number): number {
  const key = `${templateId}:${baseLevel}`;
  const hit = seedCache.get(key);
  if (hit !== undefined) return hit;
  for (let s = 1; s < 1500; s++) {
    if (isSetPieceSeed(s)) continue;
    const fc = riftFloorCount(s);
    const boss = generateRiftFloor(s, baseLevel, fc - 1).spawns.find((sp) => sp.boss);
    if (boss?.templateId === templateId) {
      seedCache.set(key, s);
      return s;
    }
  }
  throw new Error(`no seed whose final boss is ${templateId}`);
}

/** Enter a ranked rift of `tier` and descend to its boss floor (the
 *  rift_rank_tuning recipe), with an optional second party member. */
function bossFloor(
  templateId: string,
  tier: RiftTier,
  opts: { partner?: boolean; gm?: boolean } = {},
): { sim: Sim; inst: RiftInstance; boss: Entity; partner: Entity | null } {
  const baseLevel = RIFT_TIER_INFO[tier].baseLevel;
  const seed = seedWithFinalBoss(templateId, baseLevel);
  const sim = new Sim({
    seed,
    playerClass: 'warrior',
    autoEquip: true,
    devCommands: true,
    world: WORLD,
  });
  sim.enterRift(seed, baseLevel, sim.player.id);
  const inst = active(sim);
  for (let guard = 0; guard < 10 && inst.floorIndex < inst.floorCount - 1; guard++) {
    killTrash(sim);
    inst.litPylons = new Set(inst.pylonIds);
    inst.puzzleSolved = true;
    for (let i = 0; i < 21; i++) {
      sim.player.hp = sim.player.maxHp;
      sim.tick();
    }
    if (inst.descentId === null) break;
    const desc = sim.entities.get(inst.descentId);
    if (!desc) break;
    sim.player.pos = { ...desc.pos };
    sim.tick();
  }
  expect(inst.floorIndex).toBe(inst.floorCount - 1);
  killTrash(sim);
  const boss = sim.entities.get(inst.bossId as number) as Entity;
  expect(boss.templateId).toBe(templateId);
  sim.player.level = baseLevel;
  sim.player.maxHp = 60000;
  sim.player.hp = 60000;
  sim.player.gm = opts.gm ?? true;
  sim.player.pos = { x: boss.pos.x, y: boss.pos.y, z: boss.pos.z + 3 };
  let partner: Entity | null = null;
  if (opts.partner) {
    const pid = sim.addPlayer('mage', 'Partner', { autoEquip: true });
    partner = sim.entities.get(pid) as Entity;
    partner.level = baseLevel;
    partner.maxHp = 60000;
    partner.hp = 60000;
    partner.gm = true;
    partner.pos = { x: boss.pos.x + 2, y: boss.pos.y, z: boss.pos.z + 3 };
    inst.memberIds.add(pid);
    addThreat(boss, pid, 10);
  }
  boss.aiState = 'attack';
  boss.inCombat = true;
  boss.aggroTargetId = sim.player.id;
  addThreat(boss, sim.player.id, 1000);
  sim.drainEvents();
  return { sim, inst, boss, partner };
}

function run(sim: Sim, seconds: number, keep: Entity[] = []): SimEvent[] {
  const out: SimEvent[] = [];
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    for (const e of keep) if (!e.dead) e.hp = Math.max(e.hp, e.maxHp * 0.5);
    out.push(...sim.tick(), ...sim.drainEvents());
  }
  return out;
}

function kinds(view: RiftBossKitView | null): string[] {
  return view ? view.effects.map((e) => e.kind) : [];
}

function seenKinds(events: SimEvent[]): Set<string> {
  const s = new Set<string>();
  for (const ev of events) if (ev.type === 'riftBossKit') for (const k of kinds(ev.view)) s.add(k);
  return s;
}

describe('rift-only boss names', () => {
  it('a ranked rift boss wears his alias; the template id is unchanged', () => {
    const { boss } = bossFloor('rift_boss_storm', 'C');
    expect(boss.name).toBe(RIFT_BOSS_ALIASES.rift_boss_storm);
    expect(boss.name).toBe('Ixavor, Stormcaller');
    // The online path: the alias rides the identity record the client copies
    // into ClientWorld's entity name.
    expect(identityFields(boss).nm).toBe('Ixavor, Stormcaller');
    expect(identityFields(boss).tid).toBe('rift_boss_storm');
  });

  it('a Buried Hoard vault boss keeps its old name and never runs the kit', () => {
    const sim = new Sim({
      seed: 9321,
      playerClass: 'warrior',
      autoEquip: false,
      devCommands: true,
    });
    sim.chat('/dev level 20', sim.player.id);
    const portal = {
      ...sim.player,
      id: -1,
      vaultOwnerPid: sim.player.id,
      vaultRarity: 'legendary' as const,
    };
    sim.enterRift(makeVaultSeed(3, 183), 23, sim.player.id, undefined, portal);
    const inst = active(sim);
    const boss = sim.entities.get(inst.bossId as number) as Entity;
    expect(inst.vault).toBeTruthy();
    expect(Object.values(RIFT_BOSS_ALIASES)).not.toContain(boss.name);
    expect(boss.name).toBe(MOBS[boss.templateId].name);
    expect(identityFields(boss).nm).toBe(MOBS[boss.templateId].name);
    boss.aiState = 'attack';
    boss.inCombat = true;
    boss.aggroTargetId = sim.player.id;
    sim.player.gm = true;
    sim.player.pos = { x: boss.pos.x, y: boss.pos.y, z: boss.pos.z + 4 };
    const events = run(sim, 20);
    expect(inst.riftBossKit).toBeUndefined();
    expect(events.some((e) => e.type === 'riftBossKit')).toBe(false);
  });
});

describe('Ixavor', () => {
  it('rank C: chain lightning only, never the tether', () => {
    const { sim, inst } = bossFloor('rift_boss_storm', 'C', { partner: true });
    const events = run(sim, 45);
    const seen = seenKinds(events);
    expect(seen.has('chainCast')).toBe(true);
    expect(seen.has('chainBolt')).toBe(true);
    expect(seen.has('tether')).toBe(false);
    expect(inst.riftBossKit?.boss).toBe('storm');
  });

  it('rank B: the tether links two players, slows both, and breaks when they spread', () => {
    const { sim, inst, partner } = bossFloor('rift_boss_storm', 'B', { partner: true });
    const p = partner as Entity;
    let linked = false;
    for (let i = 0; i < 60 * 20 && !linked; i++) {
      sim.tick();
      sim.drainEvents();
      linked = !!inst.riftBossKit?.effects.some((e) => e.kind === 'tether' && e.phase === 'linked');
    }
    expect(linked).toBe(true);
    const slowed = (e: Entity) => e.auras.some((a) => a.id === RIFT_KIT_AURA.tetherSlow);
    expect(slowed(sim.player)).toBe(true);
    expect(slowed(p)).toBe(true);
    p.pos = { ...sim.player.pos, x: sim.player.pos.x + RIFT_KIT_TUNING.tether.breakDistance + 1 };
    sim.tick();
    const tether = inst.riftBossKit?.effects.find((e) => e.kind === 'tether');
    expect(tether && tether.kind === 'tether' ? tether.phase : null).toBe('broken');
    expect(slowed(sim.player)).toBe(false);
    expect(slowed(p)).toBe(false);
  });
});

describe('Krellun', () => {
  it('rank C: the undertow pulls toward him, then the wave knocks back', () => {
    const { sim, boss } = bossFloor('rift_boss_tide', 'C');
    sim.player.pos = { x: boss.pos.x, y: boss.pos.y, z: boss.pos.z + 12 };
    const events = run(sim, RIFT_KIT_TUNING.undertow.firstSec + 0.2);
    expect(seenKinds(events).has('undertow')).toBe(true);
    const startZ = sim.player.pos.z;
    run(sim, RIFT_KIT_TUNING.undertow.castSec + 1);
    expect(sim.player.pos.z).toBeLessThan(startZ);
  });

  it('rank B: Purify through the extra action button clears the corruption', () => {
    const { sim, inst } = bossFloor('rift_boss_tide', 'B');
    const corrupted = () => sim.player.auras.some((a) => a.id === RIFT_KIT_AURA.corruption);
    for (let i = 0; i < 60 * 20 && !corrupted(); i++) {
      sim.tick();
      sim.drainEvents();
    }
    expect(corrupted()).toBe(true);
    sim.castAbility(EXTRA_ACTION_ABILITY_ID, sim.player.id);
    expect(sim.player.castingAbility).toBe('extra_action_channel');
    run(sim, RIFT_KIT_TUNING.corruption.purifySec + 0.2);
    expect(corrupted()).toBe(false);
    expect(sim.player.dead).toBe(false);
    const eff = inst.riftBossKit?.effects.find((e) => e.kind === 'corruption');
    expect(eff === undefined || (eff.kind === 'corruption' && eff.phase === 'purified')).toBe(true);
  });

  it('a corrupted player who leaves the floor is not ruptured', () => {
    const { sim, inst } = bossFloor('rift_boss_tide', 'B', { gm: false });
    const corrupted = () => sim.player.auras.some((a) => a.id === RIFT_KIT_AURA.corruption);
    for (let i = 0; i < 60 * 20 && !corrupted(); i++) {
      sim.player.hp = sim.player.maxHp;
      sim.tick();
    }
    expect(corrupted()).toBe(true);
    // Keep the boss engaged on a second member while the victim walks out.
    sim.player.pos = { x: sim.player.pos.x + 5000, y: sim.player.pos.y, z: sim.player.pos.z };
    for (let i = 0; i < 2 * 20; i++) sim.tick();
    expect(corrupted()).toBe(false);
    expect(sim.player.dead).toBe(false);
    expect(inst.riftBossKit?.effects.some((e) => e.kind === 'corruption') ?? false).toBe(false);
  });

  it('rank B: an unpurified corruption ruptures and kills', () => {
    const { sim } = bossFloor('rift_boss_tide', 'B', { gm: false });
    const corrupted = () => sim.player.auras.some((a) => a.id === RIFT_KIT_AURA.corruption);
    for (let i = 0; i < 60 * 20 && !corrupted(); i++) {
      sim.player.hp = sim.player.maxHp;
      sim.tick();
      sim.drainEvents();
    }
    expect(corrupted()).toBe(true);
    for (
      let i = 0;
      i < (RIFT_KIT_TUNING.corruption.durationSec + 1) * 20 && !sim.player.dead;
      i++
    ) {
      sim.player.hp = sim.player.maxHp;
      sim.tick();
      sim.drainEvents();
    }
    expect(sim.player.dead).toBe(true);
  });
});

describe('Tholaris', () => {
  it('rank C: splits into three copies; hitting a copy hurts the attacker, not the copy', () => {
    const { sim, inst, boss } = bossFloor('rift_boss_arcane', 'C');
    let copies: Entity[] = [];
    for (let i = 0; i < 30 * 20 && copies.length === 0; i++) {
      sim.tick();
      sim.drainEvents();
      copies = [...sim.entities.values()].filter((e) => e.riftKitCopyOf === boss.id && !e.dead);
    }
    expect(copies).toHaveLength(RIFT_KIT_TUNING.mirror.copies);
    sim.tick();
    for (const c of copies) {
      expect(c.templateId).toBe(boss.templateId);
      expect(c.name).toBe(boss.name);
      // No unit-frame tell: the copies wear his health and cast bar.
      expect(c.hp).toBe(boss.hp);
      expect(c.castingAbility).toBe(boss.castingAbility);
      expect(c.castingAbility).not.toBeNull();
      expect(c.castRemaining).toBeCloseTo(boss.castRemaining, 5);
    }
    const copy = copies[0];
    const copyHp = copy.hp;
    sim.player.gm = false;
    const hpBefore = sim.player.hp;
    sim.dealDamage(sim.player, copy, 500, false, 'physical', null, 'hit');
    expect(copy.hp).toBe(copyHp);
    expect(sim.player.hp).toBeLessThan(hpBefore);
    expect(inst.riftBossKit?.effects.some((e) => e.kind === 'mirror')).toBe(true);
  });
});

describe('Durgan', () => {
  it('rank C: a stamina duel between two players; health never moves, the winner is crowned', () => {
    const { sim, inst, partner } = bossFloor('rift_boss_brute', 'C', { partner: true });
    const p = partner as Entity;
    let duel = false;
    for (let i = 0; i < 40 * 20 && !duel; i++) {
      sim.tick();
      sim.drainEvents();
      duel = !!inst.riftBossKit?.effects.some((e) => e.kind === 'duel');
    }
    expect(duel).toBe(true);
    run(sim, RIFT_KIT_TUNING.duel.countdownSec + 0.1);
    const e = inst.riftBossKit?.effects.find((x) => x.kind === 'duel');
    expect(e?.kind === 'duel' && e.phase).toBe('fight');
    if (e?.kind !== 'duel') return;
    const [winner, loser] = e.aId === sim.player.id ? [sim.player, p] : [p, sim.player];
    const loserHp = loser.hp;
    // The winner lands a full stamina pool in one blow: it ends the bout early.
    sim.dealDamage(winner, loser, e.maxStamina + 10, false, 'physical', null, 'hit');
    expect(loser.hp).toBe(loserHp);
    sim.tick();
    const after = inst.riftBossKit?.effects.find((x) => x.kind === 'duel');
    expect(after?.kind === 'duel' && after.phase).toBe('result');
    expect(after?.kind === 'duel' && after.winnerId).toBe(winner.id);
    expect(winner.auras.some((a) => a.id === RIFT_KIT_AURA.champion)).toBe(true);
    expect(loser.auras.some((a) => a.id === RIFT_KIT_AURA.champion)).toBe(false);
  });

  it('a duelist who leaves the floor ends the bout; the ring never pulls them back', () => {
    const { sim, inst, partner } = bossFloor('rift_boss_brute', 'B', { partner: true });
    const p = partner as Entity;
    let duel = false;
    for (let i = 0; i < 40 * 20 && !duel; i++) {
      sim.tick();
      duel = !!inst.riftBossKit?.effects.some((e) => e.kind === 'duel');
    }
    expect(duel).toBe(true);
    run(sim, RIFT_KIT_TUNING.duel.countdownSec + 1);
    // Teleport the partner far outside the rift region (a hearth, say).
    p.pos = { x: p.pos.x + 5000, y: p.pos.y, z: p.pos.z + 5000 };
    const away = { ...p.pos };
    run(sim, 1);
    expect(p.pos.x).toBe(away.x);
    expect(p.pos.z).toBe(away.z);
    expect(inst.riftBossKit?.effects.some((e) => e.kind === 'duel')).toBe(false);
    expect(p.riftKitDuel).toBeUndefined();
    expect(sim.player.riftKitDuel).toBeUndefined();
    const left = sim.duels.get(sim.player.id);
    expect(left === undefined || left.endedTick !== undefined).toBe(true);
  });

  it('solo: no duel is ever started (it needs two players)', () => {
    const { sim } = bossFloor('rift_boss_brute', 'S');
    const events = run(sim, 60);
    expect(seenKinds(events).has('duel')).toBe(false);
  });
});

describe('rank S', () => {
  it('Rift Fury stacks after the soft-enrage threshold and the old kit stays off', () => {
    const { sim, inst, boss } = bossFloor('rift_boss_arcane', 'S');
    const events = run(sim, RIFT_KIT_TUNING.softEnrage.afterSec + 1, [sim.player]);
    expect(inst.riftBossKit?.furyStacks).toBeGreaterThanOrEqual(1);
    expect(boss.auras.some((a) => a.id === RIFT_KIT_AURA.softEnrage)).toBe(true);
    // The template's old gated drivers (death zones, big cast, stoneskin) never
    // fire on a kit boss: the rank list names only the kit slots.
    expect(events.some((e) => e.type === 'riftDeathZoneSpawn')).toBe(false);
    expect(boss.auras.some((a) => a.id === 'stoneskin')).toBe(false);
    // The A/S tempo: void shards fall too.
    expect(seenKinds(events).has('shard')).toBe(true);
  });
});

describe('/dev riftboss', () => {
  it('drops the player on the boss floor of the named kit boss', () => {
    const sim = new Sim({
      seed: 7,
      playerClass: 'warrior',
      autoEquip: true,
      devCommands: true,
      world: WORLD,
    });
    sim.chat('/dev riftboss krellun A', sim.player.id);
    const inst = active(sim);
    expect(inst.floorIndex).toBe(inst.floorCount - 1);
    expect(inst.baseLevel).toBe(RIFT_TIER_INFO.A.baseLevel);
    const boss = sim.entities.get(inst.bossId as number) as Entity;
    expect(boss.templateId).toBe('rift_boss_tide');
    expect(boss.name).toBe('Krellun, the Depthmaw');
  });
});

describe('determinism and the online mirror', () => {
  it('two sims on the same seed produce the same kit event stream', () => {
    const stream = () => {
      const { sim } = bossFloor('rift_boss_storm', 'A', { partner: true });
      return JSON.stringify(run(sim, 50).filter((e) => e.type === 'riftBossKit'));
    };
    const a = stream();
    expect(a.length).toBeGreaterThan(10);
    expect(stream()).toBe(a);
  });

  it('the client mirror counts effect timers down and clears on a null view', () => {
    let now = 1000;
    const m = new RiftBossKitMirror(() => now);
    m.apply({
      type: 'riftBossKit',
      pid: 1,
      view: {
        instanceId: 1,
        bossId: 5,
        boss: 'storm',
        rank: 'B',
        furyStacks: 0,
        effects: [
          {
            kind: 'chainCast',
            id: 1,
            bossId: 5,
            targetId: 2,
            jumpRadius: 6,
            remaining: 2,
            total: 2,
          },
        ],
      },
    } as SimEvent);
    now += 500;
    expect(m.current()?.effects[0].remaining).toBeCloseTo(1.5, 5);
    m.apply({ type: 'riftBossKit', pid: 1, view: null } as SimEvent);
    expect(m.current()).toBeNull();
  });
});
