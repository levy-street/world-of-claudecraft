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
import {
  divideMaxBones,
  divideShadeCount,
  divideSkeletonCount,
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

/** Durgan's floor with two duelists, the bout forced and already in its fight phase. */
function duelInFight() {
  const floor = bossFloor('rift_boss_brute', 'C', { partner: true });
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
  return { ...floor, duel, a, b };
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
  it('the bout is 15 seconds and both duelists get 20% of their health back', () => {
    expect(D.fightSec).toBe(15);
    expect(D.endHealShare).toBe(0.2);
    expect(D.collusionShare).toBe(0.2);
    // The loser's penalty reuses the Dazed multiplier Durgan himself takes.
    expect(D.humbledDamageTakenMult).toBe(RIFT_KIT_TUNING.charge.dazedDamageTakenMult);
  });

  it('a clean win: the emptied duelist loses, the other wins', () => {
    expect(duelVerdict(1, 2, 400, 0, 1000, 0.2)).toEqual({
      kind: 'clean',
      winnerId: 1,
      loserIds: [2],
    });
    expect(duelVerdict(1, 2, 0, 1000, 1000, 0.2)).toEqual({
      kind: 'clean',
      winnerId: 2,
      loserIds: [1],
    });
  });

  it('the timeout goes to whoever dealt more stamina damage', () => {
    // 1 dealt 700 to 2, 2 dealt 400 to 1: 1 wins.
    expect(duelVerdict(1, 2, 600, 300, 1000, 0.2)).toEqual({
      kind: 'timeout',
      winnerId: 1,
      loserIds: [2],
    });
    expect(duelVerdict(1, 2, 300, 600, 1000, 0.2).winnerId).toBe(2);
    // Dead even with a real fight: no winner and no loser.
    expect(duelVerdict(1, 2, 500, 500, 1000, 0.2)).toEqual({
      kind: 'timeout',
      winnerId: null,
      loserIds: [],
    });
  });

  it('a thrown duel (under a fifth of one pool dealt in total) makes both losers', () => {
    expect(duelVerdict(1, 2, 950, 900, 1000, 0.2)).toEqual({
      kind: 'collusion',
      winnerId: null,
      loserIds: [1, 2],
    });
    expect(duelVerdict(1, 2, 1000, 1000, 1000, 0.2).kind).toBe('collusion');
    // Exactly the threshold is a real fight, and its leader wins.
    const edge = duelVerdict(1, 2, 950, 850, 1000, 0.2);
    expect(edge.kind).toBe('timeout');
    expect(edge.winnerId).toBe(1);
  });
});

describe("Durgan's duel end to end", () => {
  it('a clean win opens the ring at once: both heal, the winner is Champion, the loser Humbled', () => {
    const { sim, inst, duel, a, b } = duelInFight();
    const maxHp = new Map([a, b].map((p) => [p.id, p.maxHp] as const));
    a.hp = Math.round(a.maxHp * 0.3);
    b.hp = Math.round(b.maxHp * 0.3);
    const loserHp = b.hp;
    // A lands a full pool in one blow: health never moves, the bout ends this tick.
    sim.dealDamage(a, b, duel.maxStamina + 10, false, 'physical', null, 'hit');
    expect(b.hp).toBe(loserHp);
    const elapsed = D.fightSec - (effect(inst, 'duel')?.remaining ?? 0);
    expect(elapsed).toBeLessThan(2);
    const events = tick(sim);
    const after = effect(inst, 'duel');
    expect(after?.phase).toBe('result');
    expect(after?.verdict).toBe('clean');
    expect(after?.winnerId).toBe(a.id);
    // The ring is open: neither is a duelist any more.
    expect(a.riftKitDuel).toBeUndefined();
    expect(b.riftKitDuel).toBeUndefined();
    expect(inst.riftBossKit?.busy).toBeNull();
    // Both heal 20% of their max health.
    for (const p of [a, b]) {
      const heal = events.find((e) => e.type === 'heal' && e.targetId === p.id);
      expect(heal && heal.type === 'heal' ? heal.amount : 0).toBe(
        Math.round((maxHp.get(p.id) ?? 0) * D.endHealShare),
      );
    }
    expect(wears(a, RIFT_KIT_AURA.champion)).toBe(true);
    expect(wears(a, RIFT_KIT_AURA.humbled)).toBe(false);
    expect(wears(b, RIFT_KIT_AURA.humbled)).toBe(true);
    expect(wears(b, RIFT_KIT_AURA.champion)).toBe(false);
    expect(inst.riftBossKit?.scornStacks).toBe(0);
  });

  it('losing on purpose never pays: the Humbled loser takes more from Durgan, melee and kit hits', () => {
    const { sim, inst, boss, duel, a, b } = duelInFight();
    sim.dealDamage(a, b, duel.maxStamina, false, 'physical', null, 'hit');
    tick(sim);
    expect(wears(b, RIFT_KIT_AURA.humbled)).toBe(true);
    const melee = (t: Entity) => riftKitHitHook(sim.ctx, boss, t, 1000, 'physical', true, null);
    const kit = (t: Entity) =>
      riftKitHitHook(sim.ctx, boss, t, 1000, 'physical', true, 'Riftsunder Charge');
    expect(melee(a)).toBe(1000);
    expect(melee(b)).toBeCloseTo(1000 * D.humbledDamageTakenMult, 6);
    expect(kit(a)).toBe(1000);
    expect(kit(b)).toBeCloseTo(1000 * D.humbledDamageTakenMult, 6);
    // The winner's Champion's Fury lands on Durgan; the loser's hits do not grow.
    expect(riftKitHitHook(sim.ctx, a, boss, 1000, 'physical', true, null)).toBeCloseTo(
      1000 * D.championDamageMult,
      6,
    );
    expect(riftKitHitHook(sim.ctx, b, boss, 1000, 'physical', true, null)).toBe(1000);
    void inst;
  });

  it('nobody wins in 15 s: the bigger stamina damage wins at the timeout', () => {
    const { sim, inst, duel, a, b } = duelInFight();
    sim.dealDamage(a, b, Math.round(duel.maxStamina * 0.3), false, 'physical', null, 'hit');
    sim.dealDamage(b, a, Math.round(duel.maxStamina * 0.1), false, 'physical', null, 'hit');
    let ticks = 0;
    while (effect(inst, 'duel')?.phase === 'fight' && ticks < (D.fightSec + 2) * 20) {
      tick(sim);
      ticks++;
    }
    // It ran the whole clock (no clean win), then settled.
    expect(ticks).toBeGreaterThanOrEqual(Math.floor(D.fightSec * 20) - 2);
    const after = effect(inst, 'duel');
    expect(after?.verdict).toBe('timeout');
    expect(after?.winnerId).toBe(a.id);
    expect(wears(a, RIFT_KIT_AURA.champion)).toBe(true);
    expect(wears(b, RIFT_KIT_AURA.humbled)).toBe(true);
    expect(inst.riftBossKit?.scornStacks).toBe(0);
  });

  it('a thrown duel Humbles both duelists and gives Durgan a stack of Scorn', () => {
    const { sim, inst, boss, a, b } = duelInFight();
    const before = kitDamageMult(boss, inst.riftBossKit as never);
    let events: SimEvent[] = [];
    for (let i = 0; i < (D.fightSec + 2) * 20 && effect(inst, 'duel')?.phase === 'fight'; i++)
      events = events.concat(tick(sim));
    const after = effect(inst, 'duel');
    expect(after?.verdict).toBe('collusion');
    expect(after?.winnerId).toBeNull();
    for (const p of [a, b]) {
      expect(wears(p, RIFT_KIT_AURA.humbled)).toBe(true);
      expect(wears(p, RIFT_KIT_AURA.champion)).toBe(false);
      expect(events.some((e) => e.type === 'heal' && e.targetId === p.id)).toBe(false);
    }
    // Full health: the heal had nothing to restore, but it never hurt either.
    expect(inst.riftBossKit?.scornStacks).toBe(1);
    expect(wears(boss, RIFT_KIT_AURA.scorn)).toBe(true);
    expect(kitDamageMult(boss, inst.riftBossKit as never)).toBeCloseTo(
      before * (1 + D.scornDmgPerStack),
      6,
    );
    // His melee on a Humbled thrower: Scorn and Humbled both apply.
    expect(riftKitHitHook(sim.ctx, boss, a, 1000, 'physical', true, null)).toBeCloseTo(
      1000 * (1 + D.scornDmgPerStack) * D.humbledDamageTakenMult,
      6,
    );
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
    expect(html).toContain('only breaks the curse');
    expect(html).toContain(`${RIFT_KIT_TUNING.skeleton.burst.range} yd`);
  });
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
