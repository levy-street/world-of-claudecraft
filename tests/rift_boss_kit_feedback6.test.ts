// Ranked-rift boss kits, reviewer feedback round 6 (PR #4854):
//   - Durgan's duel: a clean win ends it at once, the timeout goes to whoever
//     dealt more stamina damage, both duelists heal a fifth of their health,
//     the winner gains Champion's Fury, the loser is Humbled (Durgan hits them
//     harder), and a thrown duel Humbles both and feeds Durgan Scorn. Nobody
//     ever loses health to the duel itself.
//   - Ossenth's Burst ends the Skeletal Curse from anywhere: in range it still
//     hits him, out of range it only breaks the curse.
//   - Every kit count stops growing at five players (kitGroupSize), so a
//     raid-size party that gets into a ranked rift meets the five-player kit.
import { describe, expect, it } from 'vitest';
import {
  RIFT_KIT_AURA,
  RIFT_KIT_MAX_PLAYERS,
  RIFT_KIT_TUNING,
} from '../src/sim/content/rift/rift_boss_kit_tuning';
import { riftInstanceOrigin } from '../src/sim/data';
import { EXTRA_ACTION_SLOT_ABILITY_IDS, extraActionById } from '../src/sim/extra_action';
import { riftKitHitHook } from '../src/sim/rift/rift_boss_kit/hit_hook';
import { startSkeleton } from '../src/sim/rift/rift_boss_kit/necro';
import {
  divideMaxBones,
  divideShadeCount,
  divideSkeletonCount,
  duelFought,
  duelVerdict,
  kitGroupSize,
  skyStrikeCount,
  voidShardCount,
} from '../src/sim/rift/rift_boss_kit/rules';
import { kitDamageMult } from '../src/sim/rift/rift_boss_kit/shared';
import { purifyCorruption } from '../src/sim/rift/rift_boss_kit/tide';
import { tentacleCap } from '../src/sim/rift/rift_boss_kit/tide_tentacles';
import type { RiftKitEffectView } from '../src/sim/rift/rift_boss_kit/types';
import type { RiftInstance } from '../src/sim/rift/types';
import type { Sim } from '../src/sim/sim';
import { addThreat } from '../src/sim/threat';
import type { Entity, SimEvent } from '../src/sim/types';
import { extraActionTooltipHtml } from '../src/ui/hud/extra_action/extra_action_tooltip';
import { t } from '../src/ui/i18n';
import { riftKitAuraEffectDescriptor } from '../src/ui/rift_kit_aura_effect';
import { bossFloor } from './util/rift_kit_floor';

const D = RIFT_KIT_TUNING.duel;

function tick(sim: Sim, n = 1): SimEvent[] {
  const out: SimEvent[] = [];
  for (let i = 0; i < n; i++) out.push(...sim.tick(), ...sim.drainEvents());
  return out;
}

function effect<K extends RiftKitEffectView['kind']>(
  inst: RiftInstance,
  kind: K,
): Extract<RiftKitEffectView, { kind: K }> | undefined {
  return inst.riftBossKit?.effects.find((e) => e.kind === kind) as
    | Extract<RiftKitEffectView, { kind: K }>
    | undefined;
}

/** Hold every kit clock but `key` and fire `key` on the next tick. */
function force(inst: RiftInstance, key: string): void {
  const st = inst.riftBossKit;
  if (!st) throw new Error('kit not running');
  for (const k of Object.keys(st.timers)) st.timers[k] = k === key ? 0.05 : 999;
  st.busy = null;
  st.spacing = 0;
}

function wears(e: Entity, auraId: string): boolean {
  return e.auras.some((a) => a.id === auraId);
}

/** Durgan's floor with two duelists (a warrior and a priest, the healer), the
 *  bout forced and already in its fight phase. */
function duelInFight() {
  const floor = bossFloor('rift_boss_brute', 'C', { partner: true, partnerClass: 'priest' });
  const { sim, inst } = floor;
  tick(sim);
  force(inst, 'duel');
  for (let i = 0; i < 20 && !effect(inst, 'duel'); i++) tick(sim);
  for (let i = 0; i < (D.countdownSec + 1) * 20 && effect(inst, 'duel')?.phase !== 'fight'; i++)
    tick(sim);
  const duel = effect(inst, 'duel');
  if (!duel || duel.phase !== 'fight') throw new Error('no duel fight');
  const a = sim.entities.get(duel.aId) as Entity;
  const b = sim.entities.get(duel.bId) as Entity;
  const healer = floor.partner as Entity;
  const dps = healer.id === a.id ? b : a;
  return { ...floor, duel, a, b, healer, dps };
}

/** One fight tick where each of `busy` is using an ability (on the global
 *  cooldown, as after a cast or a self heal); the rest stand idle. */
function act(sim: Sim, busy: Entity[]): SimEvent[] {
  for (const p of busy) p.gcdRemaining = 1;
  return tick(sim);
}

/** Run the bout to its verdict, `busy` using abilities every tick and the
 *  `hitter` landing `perHit` stamina on `target` every second. */
function fightOut(
  sim: Sim,
  inst: RiftInstance,
  busy: Entity[],
  hit?: { hitter: Entity; target: Entity; perHit: number },
): SimEvent[] {
  const out: SimEvent[] = [];
  for (let i = 0; i < (D.fightSec + 2) * 20 && effect(inst, 'duel')?.phase === 'fight'; i++) {
    if (hit && i % 20 === 0)
      sim.dealDamage(hit.hitter, hit.target, hit.perHit, false, 'physical', null, 'hit');
    out.push(...act(sim, busy));
  }
  return out;
}

/** Add players to the room until it holds `n` (all on the boss floor). */
function fillRoom(sim: Sim, inst: RiftInstance, boss: Entity, n: number): Entity[] {
  const out: Entity[] = [];
  for (let i = 0; inst.memberIds.size < n; i++) {
    const pid = sim.addPlayer('mage', `Extra${i}`, { autoEquip: false });
    const e = sim.entities.get(pid) as Entity;
    e.level = sim.player.level;
    e.maxHp = 60000;
    e.hp = 60000;
    e.gm = true;
    e.pos = { x: boss.pos.x + ((i % 5) - 2) * 1.5, y: boss.pos.y, z: boss.pos.z + 4 + i * 0.5 };
    inst.memberIds.add(pid);
    addThreat(boss, pid, 1);
    out.push(e);
  }
  return out;
}

describe('duel verdict rules', () => {
  it('the bout is 15 seconds, both heal 20%, and fighting means busy half the time', () => {
    expect(D.fightSec).toBe(15);
    expect(D.endHealShare).toBe(0.2);
    expect(D.fightActiveShare).toBe(0.5);
    // The penalty reuses the Dazed multiplier Durgan himself takes.
    expect(D.humbledDamageTakenMult).toBe(RIFT_KIT_TUNING.charge.dazedDamageTakenMult);
  });

  it('duelFought: busy for at least half the elapsed fight', () => {
    expect(duelFought(7.5, 15, 0.5)).toBe(true);
    expect(duelFought(7.4, 15, 0.5)).toBe(false);
    expect(duelFought(0, 15, 0.5)).toBe(false);
    expect(duelFought(1, 2, 0.5)).toBe(true);
    expect(duelFought(0, 0, 0.5)).toBe(true);
  });

  it('a clean win or the bigger stamina damage at the timeout picks the winner', () => {
    expect(duelVerdict(1, 2, 400, 0, true, true)).toEqual({
      kind: 'clean',
      winnerId: 1,
      thrown: false,
      penalizedIds: [],
    });
    // Timeout: 1 dealt 700 to 2, 2 dealt 400 to 1, so 1 wins.
    expect(duelVerdict(1, 2, 600, 300, true, true)).toEqual({
      kind: 'timeout',
      winnerId: 1,
      thrown: false,
      penalizedIds: [],
    });
    expect(duelVerdict(1, 2, 300, 600, true, true).winnerId).toBe(2);
    expect(duelVerdict(1, 2, 500, 500, true, true).winnerId).toBeNull();
  });

  it('a loser who fought pays nothing; if either did not fight, both pay', () => {
    expect(duelVerdict(1, 2, 900, 0, true, true).penalizedIds).toEqual([]);
    for (const [af, bf] of [
      [true, false],
      [false, true],
      [false, false],
    ] as const) {
      const v = duelVerdict(1, 2, 900, 0, af, bf);
      expect(v.thrown).toBe(true);
      expect(v.penalizedIds).toEqual([1, 2]);
      // The winner is still the winner.
      expect(v.winnerId).toBe(1);
    }
  });
});

describe("Durgan's duel end to end", () => {
  it('healer against dps: the healer loses honestly at the timeout and pays nothing', () => {
    const { sim, inst, boss, duel, healer, dps } = duelInFight();
    // The dps hits the healer, who keeps casting (heals on themself) but never
    // out-damages them: the healer loses on stamina, yet fought the whole bout.
    const events = fightOut(sim, inst, [healer, dps], {
      hitter: dps,
      target: healer,
      perHit: Math.round(duel.maxStamina * 0.05),
    });
    const after = effect(inst, 'duel');
    expect(after?.phase).toBe('result');
    expect(after?.verdict).toBe('timeout');
    expect(after?.winnerId).toBe(dps.id);
    expect(wears(dps, RIFT_KIT_AURA.champion)).toBe(true);
    expect(wears(healer, RIFT_KIT_AURA.humbled)).toBe(false);
    expect(wears(dps, RIFT_KIT_AURA.humbled)).toBe(false);
    expect(inst.riftBossKit?.scornStacks).toBe(0);
    expect(wears(boss, RIFT_KIT_AURA.scorn)).toBe(false);
    expect(
      events.some(
        (e) => e.type === 'log' && e.text.startsWith('A thrown duel') && e.pid === healer.id,
      ),
    ).toBe(false);
  });

  it('an idle thrower Humbles both duelists and Durgan gains Scorn', () => {
    const { sim, inst, boss, duel, a, b } = duelInFight();
    const before = kitDamageMult(boss, inst.riftBossKit as never);
    // A fights (abilities every tick, a hit a second); B stands idle to lose.
    const events = fightOut(sim, inst, [a], {
      hitter: a,
      target: b,
      perHit: Math.round(duel.maxStamina * 0.05),
    });
    const after = effect(inst, 'duel');
    expect(after?.verdict).toBe('collusion');
    expect(after?.winnerId).toBe(a.id);
    for (const p of [a, b]) {
      expect(wears(p, RIFT_KIT_AURA.humbled)).toBe(true);
      expect(
        events.some(
          (e) => e.type === 'log' && e.pid === p.id && e.text.startsWith('A thrown duel'),
        ),
      ).toBe(true);
    }
    // The winner keeps the buff on the boss, but pays the penalty with the thrower.
    expect(wears(a, RIFT_KIT_AURA.champion)).toBe(true);
    expect(inst.riftBossKit?.scornStacks).toBe(1);
    expect(wears(boss, RIFT_KIT_AURA.scorn)).toBe(true);
    expect(kitDamageMult(boss, inst.riftBossKit as never)).toBeCloseTo(
      before * (1 + D.scornDmgPerStack),
      6,
    );
    // His melee and kit hits on a Humbled duelist: Scorn (melee) and Humbled.
    expect(riftKitHitHook(sim.ctx, boss, b, 1000, 'physical', true, null)).toBeCloseTo(
      1000 * (1 + D.scornDmgPerStack) * D.humbledDamageTakenMult,
      6,
    );
    expect(
      riftKitHitHook(sim.ctx, boss, b, 1000, 'physical', true, 'Riftsunder Charge'),
    ).toBeCloseTo(1000 * D.humbledDamageTakenMult, 6);
  });

  it('a clean early win between two fighters opens the ring at once, both heal, nobody pays', () => {
    const { sim, inst, duel, a, b } = duelInFight();
    for (let i = 0; i < 40; i++) act(sim, [a, b]);
    const maxHp = new Map([a, b].map((p) => [p.id, p.maxHp] as const));
    a.hp = Math.round(a.maxHp * 0.3);
    b.hp = Math.round(b.maxHp * 0.3);
    const loserHp = b.hp;
    // A lands a full pool in one blow: health never moves, the bout ends this tick.
    sim.dealDamage(a, b, duel.maxStamina + 10, false, 'physical', null, 'hit');
    expect(b.hp).toBe(loserHp);
    const events = act(sim, [a, b]);
    const after = effect(inst, 'duel');
    expect(after?.phase).toBe('result');
    expect(after?.verdict).toBe('clean');
    expect(after?.winnerId).toBe(a.id);
    // Long before the 15 s clock.
    expect(D.fightSec - (after?.total ?? 0)).toBeGreaterThan(0);
    // The ring is open: neither is a duelist any more.
    expect(a.riftKitDuel).toBeUndefined();
    expect(b.riftKitDuel).toBeUndefined();
    expect(inst.riftBossKit?.busy).toBeNull();
    for (const p of [a, b]) {
      const heal = events.find((e) => e.type === 'heal' && e.targetId === p.id);
      expect(heal && heal.type === 'heal' ? heal.amount : 0).toBe(
        Math.round((maxHp.get(p.id) ?? 0) * D.endHealShare),
      );
      expect(wears(p, RIFT_KIT_AURA.humbled)).toBe(false);
    }
    expect(wears(a, RIFT_KIT_AURA.champion)).toBe(true);
    expect(wears(b, RIFT_KIT_AURA.champion)).toBe(false);
    expect(inst.riftBossKit?.scornStacks).toBe(0);
  });

  it('throwing fast never pays: an idle loser emptied at once still Humbles both', () => {
    const { sim, inst, duel, a, b } = duelInFight();
    act(sim, [a]);
    sim.dealDamage(a, b, duel.maxStamina, false, 'physical', null, 'hit');
    act(sim, [a]);
    expect(effect(inst, 'duel')?.verdict).toBe('collusion');
    expect(wears(a, RIFT_KIT_AURA.humbled)).toBe(true);
    expect(wears(b, RIFT_KIT_AURA.humbled)).toBe(true);
    expect(inst.riftBossKit?.scornStacks).toBe(1);
  });

  it('the timeout goes to the bigger stamina damage even when both fought', () => {
    const { sim, inst, duel, a, b } = duelInFight();
    sim.dealDamage(b, a, Math.round(duel.maxStamina * 0.1), false, 'physical', null, 'hit');
    let ticks = 0;
    const events: SimEvent[] = [];
    while (effect(inst, 'duel')?.phase === 'fight' && ticks < (D.fightSec + 2) * 20) {
      if (ticks === 20)
        sim.dealDamage(a, b, Math.round(duel.maxStamina * 0.3), false, 'physical', null, 'hit');
      events.push(...act(sim, [a, b]));
      ticks++;
    }
    // It ran the whole clock (no clean win), then settled.
    expect(ticks).toBeGreaterThanOrEqual(Math.floor(D.fightSec * 20) - 2);
    const after = effect(inst, 'duel');
    expect(after?.verdict).toBe('timeout');
    expect(after?.winnerId).toBe(a.id);
    expect(wears(a, RIFT_KIT_AURA.champion)).toBe(true);
    expect(wears(b, RIFT_KIT_AURA.humbled)).toBe(false);
    // Nobody ever lost health to the duel itself.
    expect(
      events.some(
        (e) =>
          e.type === 'damage' &&
          (e.targetId === a.id || e.targetId === b.id) &&
          e.sourceId === b.id,
      ),
    ).toBe(false);
  });
});

describe("Ossenth's Burst from anywhere", () => {
  function cursed() {
    const floor = bossFloor('rift_boss_necro', 'C', { partner: true, gm: false });
    const { sim, inst, partner } = floor;
    tick(sim);
    force(inst, 'skeleton');
    for (let i = 0; i < 40 && !effect(inst, 'skeleton'); i++) tick(sim);
    const sk = effect(inst, 'skeleton');
    const bones = sk?.targetId === sim.player.id ? sim.player : (partner as Entity);
    expect(bones.riftKitForm).toBe('curse');
    return { ...floor, bones };
  }

  it('out of range it breaks the curse without touching him', () => {
    const { sim, inst, boss, bones } = cursed();
    const origin = riftInstanceOrigin(inst.slot, inst.floorIndex);
    const far = RIFT_KIT_TUNING.skeleton.burst.range + 5;
    const dir = boss.pos.z > origin.z ? -1 : 1;
    bones.pos = { x: boss.pos.x, y: boss.pos.y, z: boss.pos.z + dir * far };
    const bossHp = boss.hp;
    sim.castAbility(EXTRA_ACTION_SLOT_ABILITY_IDS[2], bones.id);
    expect(bones.riftKitForm).toBeUndefined();
    expect(wears(bones, RIFT_KIT_AURA.skeleton)).toBe(false);
    expect(boss.hp).toBe(bossHp);
    tick(sim);
    expect(effect(inst, 'skeleton')?.phase).toBe('ended');
  });

  it('in range it still hits him and ends the form', () => {
    const { sim, boss, bones } = cursed();
    bones.pos = { ...boss.pos, x: boss.pos.x + 4 };
    const bossHp = boss.hp;
    sim.castAbility(EXTRA_ACTION_SLOT_ABILITY_IDS[2], bones.id);
    expect(bones.riftKitForm).toBeUndefined();
    expect(boss.hp).toBeLessThan(bossHp);
  });
});

describe('tooltips state the new rules', () => {
  it('Humbled and Scorn hover cards carry the live numbers', () => {
    const h = riftKitAuraEffectDescriptor({
      id: RIFT_KIT_AURA.humbled,
      kind: 'internal_cd',
      value: 0,
    });
    expect(h).toEqual({
      key: 'hudChrome.auraEffect.riftKit.humbled',
      nums: { pct: 25, seconds: D.humbledDurationSec },
    });
    const sc = riftKitAuraEffectDescriptor({
      id: RIFT_KIT_AURA.scorn,
      kind: 'internal_cd',
      value: 2,
      stacks: 2,
    });
    expect(sc).toEqual({
      key: 'hudChrome.auraEffect.riftKit.scorn',
      nums: { pct: 20, per: 10, max: 50 },
    });
    expect(t('hudChrome.auraEffect.riftKit.humbled', { pct: '25', seconds: '20' })).toContain(
      'Durgan',
    );
  });

  it('the Burst card says it works from anywhere and only hits him in range', () => {
    const html = extraActionTooltipHtml(extraActionById('rift_bone_burst') as never);
    expect(html).toContain('from anywhere');
    expect(html).toContain('during Grave Divide it only ends the skeleton form');
    expect(html).toContain(`${RIFT_KIT_TUNING.skeleton.burst.range} yd`);
  });
});

it.each([
  { aggro: true, dpsThreat: 105 },
  { aggro: false, dpsThreat: 10 },
])('Skeletal Curse protects the tank with active aggro $aggro', ({ aggro, dpsThreat }) => {
  const { sim, inst, boss, partner } = bossFloor('rift_boss_necro', 'C', {
    partner: true,
    gm: false,
  });
  const tank = sim.player;
  const dps = partner as Entity;
  tick(sim);
  const state = inst.riftBossKit;
  if (!state) throw new Error('kit did not start');
  boss.threat.set(tank.id, 100);
  boss.threat.set(dps.id, dpsThreat);
  boss.aggroTargetId = aggro ? tank.id : null;
  startSkeleton(sim.ctx, boss, state, [tank, dps]);
  const skeleton = state.effects.find((entry) => entry.kind === 'skeleton');
  expect(skeleton?.targetId).toBe(dps.id);
  expect(tank.auras.some((a) => a.id === RIFT_KIT_AURA.skeleton)).toBe(false);
});

describe('the five-player cap', () => {
  it('kitGroupSize never counts past five', () => {
    expect(RIFT_KIT_MAX_PLAYERS).toBe(5);
    expect(kitGroupSize(0)).toBe(0);
    expect(kitGroupSize(3)).toBe(3);
    expect(kitGroupSize(5)).toBe(5);
    expect(kitGroupSize(10)).toBe(5);
    expect(kitGroupSize(40)).toBe(5);
  });

  it('every scaled count is the same for 10 (or 40) players as for 5', () => {
    const S = RIFT_KIT_TUNING.voidShards;
    const K = RIFT_KIT_TUNING.skyStrike;
    for (const n of [10, 40]) {
      expect(voidShardCount(n, S.baseCount, S.maxCount)).toBe(
        voidShardCount(5, S.baseCount, S.maxCount),
      );
      expect(skyStrikeCount(n, K.count, K.maxCount)).toBe(skyStrikeCount(5, K.count, K.maxCount));
      expect(tentacleCap(n)).toBe(tentacleCap(5));
      expect(divideSkeletonCount(n)).toBe(divideSkeletonCount(5));
    }
    // ...and below five they still grow with the room.
    expect(skyStrikeCount(1, K.count, K.maxCount)).toBeLessThan(
      skyStrikeCount(5, K.count, K.maxCount),
    );
    expect(divideSkeletonCount(5)).toBe(2);
    expect(divideMaxBones()).toBe(3);
  });

  it.each([5, 10])(
    'Grave Divide with %i players: never more bones or shades than five make',
    (n) => {
      const { sim, inst, boss } = bossFloor('rift_boss_necro', 'B', { partner: true });
      fillRoom(sim, inst, boss, n);
      tick(sim);
      force(inst, 'divide');
      for (let i = 0; i < 40 && !effect(inst, 'divide'); i++) tick(sim);
      const dv = effect(inst, 'divide');
      expect(dv).toBeDefined();
      if (!dv) return;
      expect(dv.skeletonIds.length + dv.livingIds.length).toBe(n);
      expect(dv.skeletonIds).toHaveLength(divideSkeletonCount(5));
      const shades = (bones: number) =>
        divideShadeCount(
          bones,
          RIFT_KIT_TUNING.divide.shadesBase,
          RIFT_KIT_TUNING.divide.shadesPerSkeleton,
        );
      expect(dv.shadeIds).toHaveLength(shades(divideSkeletonCount(5)));
      for (let i = 0; i < (RIFT_KIT_TUNING.divide.windowSec + 1) * 20 && dv.window < 2; i++) {
        for (const id of inst.memberIds) {
          const p = sim.entities.get(id);
          if (p) p.hp = p.maxHp;
        }
        tick(sim);
      }
      expect(dv.window).toBe(2);
      expect(dv.skeletonIds).toHaveLength(divideMaxBones());
      expect(dv.skeletonIds.length + dv.livingIds.length).toBe(n);
      expect(dv.shadeIds.length).toBeLessThanOrEqual(shades(divideMaxBones()));
    },
  );

  it.each([5, 10])('Krellun with %i players: never more than five corruption pools stand', (n) => {
    const { sim, inst, boss } = bossFloor('rift_boss_tide', 'B', { partner: true });
    const room = [sim.player, ...fillRoom(sim, inst, boss, n)];
    tick(sim);
    force(inst, 'corruption');
    tick(sim, 3);
    for (const p of [...inst.memberIds].map((id) => sim.entities.get(id) as Entity)) {
      inst.riftBossKit?.corruption.set(p.id, RIFT_KIT_TUNING.corruption.max * 0.5);
      expect(purifyCorruption(sim.ctx, p)).toBe(true);
    }
    const pools = inst.riftBossKit?.effects.filter((e) => e.kind === 'pool') ?? [];
    expect(pools.length).toBe(Math.min(n, 5));
    void room;
  });
});
