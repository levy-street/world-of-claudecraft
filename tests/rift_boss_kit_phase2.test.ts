// Ranked-rift boss kits, phase 2 (src/sim/rift/rift_boss_kit/frost.ts,
// venom.ts, necro.ts, ember.ts), end to end on real ranked boss floors: rank
// gating, every mechanic's counterplay and failure, the reusable extra action
// buttons they press, the phase-1 duel fixes, determinism and the online
// mirror. The pure rules are pinned in tests/rift_boss_kit_rules.test.ts.
import { describe, expect, it } from 'vitest';
import { RiftBossKitMirror } from '../src/net/rift_boss_kit_mirror';
import {
  RIFT_KIT_AURA,
  RIFT_KIT_NAMES,
  RIFT_KIT_TUNING,
} from '../src/sim/content/rift/rift_boss_kit_tuning';
import {
  EXTRA_ACTION_SLOT_ABILITY_IDS,
  extraActionById,
  extraActionCooldownKey,
  extraActionForSlot,
} from '../src/sim/extra_action';
import { clearRiftBossKit } from '../src/sim/rift/rift_boss_kit/kit';
import type { RiftKitEffectView } from '../src/sim/rift/rift_boss_kit/types';
import type { RiftInstance } from '../src/sim/rift/types';
import type { Sim } from '../src/sim/sim';
import type { Entity, SimEvent } from '../src/sim/types';
import { bossFloor, seenKinds } from './util/rift_kit_floor';

/** Keep a test body alive: a stat recompute (an aura landing) resets the harness's
 *  60k health pool to the class's own, so it is re-pinned every tick. */
function sturdy(e: Entity): void {
  if (e.dead) return;
  if (e.maxHp < 60000) e.maxHp = 60000;
  e.hp = e.maxHp;
}

/** Tick until `pred` holds (or `maxSec` passes); keeps `keep` alive throughout. */
function until(sim: Sim, pred: () => boolean, maxSec: number, keep: Entity[] = []): SimEvent[] {
  const out: SimEvent[] = [];
  for (let i = 0; i < maxSec * 20 && !pred(); i++) {
    for (const e of keep) sturdy(e);
    out.push(...sim.tick(), ...sim.drainEvents());
  }
  return out;
}

/** Tick for `sec` seconds, keeping `keep` alive. */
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

/** Hold every kit clock but `key` and fire `key` on the next tick. */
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

function wears(e: Entity, auraId: string): boolean {
  return e.auras.some((a) => a.id === auraId);
}

describe('Kaelvyr, the Rimebound', () => {
  it('rank C: the Frozen Heart only; solo it chills but never shatters', () => {
    const { sim, inst } = bossFloor('rift_boss_frost', 'C', { gm: false });
    const events = hold(sim, 45, [sim.player]);
    const seen = seenKinds(events);
    expect(seen.has('heart')).toBe(true);
    expect(seen.has('frostStrike')).toBe(false);
    expect(seen.has('echo')).toBe(false);
    expect(inst.riftBossKit?.boss).toBe('frost');
    // Solo: the hold limit is the whole heart, so it only ever thaws.
    const shattered = events.some(
      (e) =>
        e.type === 'riftBossKit' &&
        e.view?.effects.some((x) => x.kind === 'heart' && x.phase === 'shatter'),
    );
    expect(shattered).toBe(false);
    const chills = events.filter(
      (e) =>
        e.type === 'damage' && e.ability === RIFT_KIT_NAMES.heart && e.targetId === sim.player.id,
    );
    expect(chills.length).toBeGreaterThan(5);
  });

  it('rank B: the extra action passes the heart, each pass colder; a held heart shatters', () => {
    const { sim, inst, partner } = bossFloor('rift_boss_frost', 'B', { partner: true, gm: false });
    const p = partner as Entity;
    engage(sim);
    force(inst, 'heart');
    until(sim, () => !!effect(inst, 'heart'), 2, [sim.player, p]);
    const heart = effect(inst, 'heart');
    expect(heart?.phase).toBe('held');
    const carrier = heart?.carrierId === sim.player.id ? sim.player : p;
    const other = carrier === sim.player ? p : sim.player;
    expect(wears(carrier, RIFT_KIT_AURA.frozenHeart)).toBe(true);
    // The button exists and names the pass.
    expect(extraActionForSlot(carrier, 0)?.id).toBe('rift_heart_pass');
    // A fresh carrier is pass-locked for a moment.
    sim.castAbility(EXTRA_ACTION_SLOT_ABILITY_IDS[0], carrier.id);
    expect(effect(inst, 'heart')?.carrierId).toBe(carrier.id);
    hold(sim, RIFT_KIT_TUNING.heart.passLockSec + 0.1, [sim.player, p]);
    sim.castAbility(EXTRA_ACTION_SLOT_ABILITY_IDS[0], carrier.id);
    const passed = effect(inst, 'heart');
    expect(passed?.carrierId).toBe(other.id);
    expect(passed?.passes).toBe(1);
    expect(passed?.held).toBe(0);
    expect(wears(carrier, RIFT_KIT_AURA.frozenHeart)).toBe(false);
    expect(wears(other, RIFT_KIT_AURA.frozenHeart)).toBe(true);
    expect(passed?.power).toBeGreaterThan(1);
    expect(inst.riftBossKit?.effects.some((e) => e.kind === 'heartPass')).toBe(true);
    // Nobody takes it off this carrier: past the hold limit it shatters on both.
    const events = until(
      sim,
      () => effect(inst, 'heart')?.phase === 'shatter',
      RIFT_KIT_TUNING.heart.holdLimitSec + 1,
      [sim.player, p],
    );
    expect(effect(inst, 'heart')?.phase).toBe('shatter');
    const shatterHits = events.filter(
      (e) => e.type === 'damage' && e.ability === RIFT_KIT_NAMES.heartShatter,
    );
    expect(new Set(shatterHits.map((e) => (e as { targetId: number }).targetId))).toEqual(
      new Set([sim.player.id, p.id]),
    );
    expect(wears(other, RIFT_KIT_AURA.frozenHeart)).toBe(false);
  });

  it('rank B: telegraphed strikes, and an echo that repeats his last strike then shatters', () => {
    const { sim, inst, boss } = bossFloor('rift_boss_frost', 'B');
    engage(sim);
    force(inst, 'frostStrike');
    until(sim, () => !!effect(inst, 'frostStrike'), 2);
    const strike = effect(inst, 'frostStrike');
    expect(strike?.phase).toBe('cast');
    expect(strike?.echo).toBe(false);
    expect(boss.castingAbility).toMatch(/^Rime (Breath|Nova)$/);
    const last = inst.riftBossKit?.lastStrike;
    expect(last?.shape).toBe(strike?.shape);
    until(sim, () => !effect(inst, 'frostStrike'), 4);
    force(inst, 'echo');
    until(sim, () => !!effect(inst, 'echo'), 2);
    const echo = effect(inst, 'echo');
    const body = sim.entities.get(echo?.echoId ?? -1) as Entity;
    expect(body.templateId).toBe(boss.templateId);
    expect(body.damageImmune).toBe(true);
    expect(body.riftKitHold).toBe(true);
    const hp = body.hp;
    sim.dealDamage(sim.player, body, 500, false, 'physical', null, 'hit');
    expect(body.hp).toBe(hp);
    until(sim, () => effect(inst, 'echo')?.phase === 'repeat', RIFT_KIT_TUNING.echo.holdSec + 1);
    const repeat = inst.riftBossKit?.effects.find(
      (e): e is Extract<RiftKitEffectView, { kind: 'frostStrike' }> =>
        e.kind === 'frostStrike' && e.echo,
    );
    expect(repeat?.shape).toBe(last?.shape);
    expect(repeat?.angle).toBeCloseTo(last?.angle ?? 99, 6);
    expect(repeat?.sourceId).toBe(echo?.echoId);
    until(sim, () => effect(inst, 'echo')?.phase === 'shatter', 4);
    expect(sim.entities.has(echo?.echoId ?? -1)).toBe(false);
  });
});

describe('Zhyra, the Silkmother', () => {
  it('rank C: she climbs out of reach, her shadow stalks, she drops on whoever is under it', () => {
    const { sim, inst, boss } = bossFloor('rift_boss_venom', 'C', { gm: false });
    engage(sim);
    const groundY = boss.pos.y;
    force(inst, 'ambush');
    until(sim, () => effect(inst, 'ambush')?.phase === 'stalk', 4, [sim.player]);
    expect(boss.pos.y).toBeGreaterThan(groundY + RIFT_KIT_TUNING.ambush.ceilingHeight - 1);
    expect(boss.damageImmune).toBe(true);
    const hp = boss.hp;
    sim.dealDamage(sim.player, boss, 500, false, 'fire', 'Fireball', 'hit');
    expect(boss.hp).toBe(hp);
    // The shadow moves toward its prey (the only player).
    const a = effect(inst, 'ambush') as Extract<RiftKitEffectView, { kind: 'ambush' }>;
    const d0 = Math.hypot(a.x - sim.player.pos.x, a.z - sim.player.pos.z);
    hold(sim, 1, [sim.player]);
    const a1 = effect(inst, 'ambush') as Extract<RiftKitEffectView, { kind: 'ambush' }>;
    expect(Math.hypot(a1.x - sim.player.pos.x, a1.z - sim.player.pos.z)).toBeLessThan(d0);
    // Stand still under it: the drop lands.
    const events = until(sim, () => effect(inst, 'ambush')?.phase === 'drop', 10, [sim.player]);
    const shadow = effect(inst, 'ambush') as Extract<RiftKitEffectView, { kind: 'ambush' }>;
    const under =
      Math.hypot(shadow.x - sim.player.pos.x, shadow.z - sim.player.pos.z) <= shadow.radius;
    const hit = events.some(
      (e) =>
        e.type === 'damage' && e.ability === RIFT_KIT_NAMES.ambush && e.targetId === sim.player.id,
    );
    expect(hit).toBe(under);
    expect(boss.damageImmune).toBe(false);
    expect(boss.pos.y).toBeLessThan(groundY + 1);
  });

  it('a raised boss floor: she still hangs from the ceiling over the tier, then lands on it', () => {
    // liftRiftEntities re-stands every rift mob on the raised tier each tick
    // with an absolute Y; before riftKitLift it flattened her back onto the
    // floor and she stalked in plain sight (playtest capture zhyra-ambush-stalk).
    const { sim, inst, boss } = bossFloor('rift_boss_venom', 'C', { gm: false, raised: true });
    engage(sim);
    const tierY = boss.pos.y;
    force(inst, 'ambush');
    until(sim, () => effect(inst, 'ambush')?.phase === 'stalk', 4, [sim.player]);
    hold(sim, 0.5, [sim.player]);
    expect(boss.riftKitLift).toBe(RIFT_KIT_TUNING.ambush.ceilingHeight);
    expect(boss.pos.y).toBeGreaterThan(tierY + RIFT_KIT_TUNING.ambush.ceilingHeight - 1);
    until(sim, () => effect(inst, 'ambush')?.phase === 'drop', 10, [sim.player]);
    sim.tick();
    expect(boss.riftKitLift).toBeUndefined();
    expect(Math.abs(boss.pos.y - tierY)).toBeLessThan(1);
  });

  it('rank C: walking out from under the shadow dodges the drop', () => {
    const { sim, inst } = bossFloor('rift_boss_venom', 'C', { gm: false });
    engage(sim);
    force(inst, 'ambush');
    until(sim, () => effect(inst, 'ambush')?.phase === 'lock', 10, [sim.player]);
    const a = effect(inst, 'ambush') as Extract<RiftKitEffectView, { kind: 'ambush' }>;
    sim.player.pos = { ...sim.player.pos, x: a.x + a.radius + 1.5, z: a.z };
    const events = until(sim, () => effect(inst, 'ambush')?.phase === 'drop', 3, [sim.player]);
    expect(events.some((e) => e.type === 'damage' && e.ability === RIFT_KIT_NAMES.ambush)).toBe(
      false,
    );
    expect(
      events.some((e) => e.type === 'damage' && e.ability === RIFT_KIT_NAMES.ambushSplash),
    ).toBe(true);
  });

  it('rank B: touching a silk thread snaps it and she pounces on the toucher', () => {
    const { sim, inst, boss, partner } = bossFloor('rift_boss_venom', 'B', {
      partner: true,
      gm: false,
    });
    const p = partner as Entity;
    engage(sim);
    force(inst, 'threads');
    until(sim, () => effect(inst, 'threads')?.phase === 'set', 4, [sim.player, p]);
    const threads = effect(inst, 'threads');
    expect(threads?.threads.length).toBeGreaterThan(0);
    // Never strung across a player.
    const t = threads?.threads[0];
    if (!t) return;
    p.pos = { ...p.pos, x: (t.ax + t.bx) / 2, z: (t.az + t.bz) / 2 };
    const events = until(sim, () => !effect(inst, 'pounce') && events0(), 3, [sim.player, p]);
    function events0(): boolean {
      return inst.riftBossKit?.effects.some((e) => e.kind === 'threads' && e.threads[0].snapped)
        ? !effect(inst, 'pounce')
        : false;
    }
    expect(
      events.some(
        (e) => e.type === 'damage' && e.ability === RIFT_KIT_NAMES.pounce && e.targetId === p.id,
      ),
    ).toBe(true);
    expect(Math.hypot(boss.pos.x - p.pos.x, boss.pos.z - p.pos.z)).toBeLessThan(3);
  });
});

describe('Ossenth, the Gravecaller', () => {
  it('rank C: the Skeletal Curse locks the spellbook, hands over Claw and Bone Wall, and cannot be ended early', () => {
    const { sim, inst, boss, partner } = bossFloor('rift_boss_necro', 'C', {
      partner: true,
      gm: false,
    });
    const p = partner as Entity;
    engage(sim);
    force(inst, 'skeleton');
    until(sim, () => !!effect(inst, 'skeleton'), 2, [sim.player, p]);
    const sk = effect(inst, 'skeleton');
    const bones = sk?.targetId === sim.player.id ? sim.player : p;
    expect(bones.riftKitForm).toBe('curse');
    expect(wears(bones, RIFT_KIT_AURA.skeleton)).toBe(true);
    expect(extraActionForSlot(bones, 0)?.id).toBe('rift_bone_claw');
    expect(extraActionForSlot(bones, 1)?.id).toBe('rift_bone_wall');
    expect(extraActionForSlot(bones, 2)).toBeNull();
    // The spellbook is locked.
    const errors: SimEvent[] = [];
    sim.castAbility(bones.id === sim.player.id ? 'heroic_strike' : 'fireball', bones.id);
    errors.push(...sim.drainEvents());
    expect(bones.castingAbility).toBeNull();
    // Bonewalkers rose with the curse.
    const adds = (inst.riftBossKit?.raisedIds ?? [])
      .map((id) => sim.entities.get(id))
      .filter((e): e is Entity => !!e && !e.dead && e.templateId === 'rift_bonewalker');
    expect(adds.length).toBe(RIFT_KIT_TUNING.skeleton.adds);
    // Claw tears the nearest add.
    const add = adds[0];
    bones.pos = { ...add.pos, x: add.pos.x + 1 };
    const addHp = add.hp;
    sim.castAbility(EXTRA_ACTION_SLOT_ABILITY_IDS[0], bones.id);
    expect(add.hp).toBeLessThan(addHp);
    const claw = extraActionById('rift_bone_claw');
    expect(bones.cooldowns.get(extraActionCooldownKey(claw as never))).toBeGreaterThan(0);
    // A skeleton's ordinary swing never lands.
    const bossHp = boss.hp;
    sim.dealDamage(bones, boss, 400, false, 'physical', null, 'hit');
    expect(boss.hp).toBe(bossHp);
    // Bone Wall shields the ally.
    const ally = bones === sim.player ? p : sim.player;
    ally.pos = { ...bones.pos, x: bones.pos.x + 3 };
    bones.targetId = ally.id;
    sim.castAbility(EXTRA_ACTION_SLOT_ABILITY_IDS[1], bones.id);
    expect(wears(ally, RIFT_KIT_AURA.boneWall)).toBe(true);
    // Burst is not on this bar: the press changes nothing, and the clock ends the form.
    bones.pos = { ...boss.pos, x: boss.pos.x + 4 };
    const beforePress = boss.hp;
    sim.castAbility(EXTRA_ACTION_SLOT_ABILITY_IDS[2], bones.id);
    expect(boss.hp).toBe(beforePress);
    expect(bones.riftKitForm).toBe('curse');
    hold(sim, RIFT_KIT_TUNING.skeleton.durationSec - 2, [sim.player, p]);
    expect(bones.riftKitForm).toBe('curse');
    until(sim, () => bones.riftKitForm === undefined, RIFT_KIT_TUNING.skeleton.durationSec + 1, [
      sim.player,
      p,
    ]);
    expect(bones.riftKitForm).toBeUndefined();
    expect(wears(bones, RIFT_KIT_AURA.skeleton)).toBe(false);
    void errors;
  });

  it('rank B: Grave Divide splits the room, gates who can hurt what, and swaps', () => {
    const { sim, inst, boss, partner } = bossFloor('rift_boss_necro', 'B', {
      partner: true,
      gm: false,
    });
    const p = partner as Entity;
    engage(sim);
    force(inst, 'divide');
    until(sim, () => !!effect(inst, 'divide'), 2, [sim.player, p]);
    const dv = effect(inst, 'divide') as Extract<RiftKitEffectView, { kind: 'divide' }>;
    expect(dv.skeletonIds).toHaveLength(1);
    expect(dv.livingIds).toHaveLength(1);
    expect(dv.shadeIds.length).toBe(
      RIFT_KIT_TUNING.divide.shadesBase + RIFT_KIT_TUNING.divide.shadesPerSkeleton,
    );
    const bones = sim.entities.get(dv.skeletonIds[0]) as Entity;
    const living = sim.entities.get(dv.livingIds[0]) as Entity;
    expect(bones.riftKitForm).toBe('divide');
    expect(living.riftKitForm).toBeUndefined();
    // A divide skeleton keeps Burst so it can always return to flesh.
    expect(extraActionForSlot(bones, 2)?.id).toBe('rift_bone_burst');
    const shade = sim.entities.get(dv.shadeIds[0]) as Entity;
    expect(shade.templateId).toBe('rift_grave_shade');
    expect(shade.riftKitShade).toBe(boss.id);
    // The living cannot hurt a shade; the bones cannot hurt the boss.
    const shadeHp = shade.hp;
    sim.dealDamage(living, shade, 300, false, 'fire', 'Fireball', 'hit');
    expect(shade.hp).toBe(shadeHp);
    const bossHp = boss.hp;
    sim.dealDamage(bones, boss, 300, false, 'physical', null, 'hit');
    expect(boss.hp).toBe(bossHp);
    sim.dealDamage(living, boss, 300, false, 'physical', null, 'hit');
    expect(boss.hp).toBeLessThan(bossHp);
    // The bones Claw the shade.
    bones.pos = { ...shade.pos, x: shade.pos.x + 1 };
    bones.targetId = shade.id;
    sim.castAbility(EXTRA_ACTION_SLOT_ABILITY_IDS[0], bones.id);
    expect(shade.hp).toBeLessThan(shadeHp);
    // The shades hunt the living.
    sim.tick();
    expect(shade.forcedTargetId).toBe(living.id);
    // Let the window run out with shades standing: they heal him, and the halves swap.
    boss.hp = Math.round(boss.maxHp * 0.5);
    const before = boss.hp;
    until(sim, () => (effect(inst, 'divide')?.window ?? 0) >= 2, 25, [sim.player, p]);
    const dv2 = effect(inst, 'divide') as Extract<RiftKitEffectView, { kind: 'divide' }>;
    expect(dv2.skeletonIds).toEqual([living.id]);
    expect(dv2.livingIds).toEqual([bones.id]);
    expect(living.riftKitForm).toBe('divide');
    expect(bones.riftKitForm).toBeUndefined();
    expect(boss.hp).toBeGreaterThan(before - 1);
    expect(sim.entities.has(shade.id)).toBe(false);
  });

  it('Grave Divide Burst returns a skeleton to flesh and heals Ossenth', () => {
    const { sim, inst, boss, partner } = bossFloor('rift_boss_necro', 'B', {
      partner: true,
      gm: false,
    });
    const p = partner as Entity;
    engage(sim);
    force(inst, 'divide');
    until(sim, () => !!effect(inst, 'divide'), 2, [sim.player, p]);
    const divide = effect(inst, 'divide') as Extract<RiftKitEffectView, { kind: 'divide' }>;
    const bones = sim.entities.get(divide.skeletonIds[0]) as Entity;
    const originalLiving = [...divide.livingIds];
    bones.pos = { ...boss.pos };
    boss.hp = Math.round(boss.maxHp * 0.5);
    const bossHp = boss.hp;

    sim.castAbility(EXTRA_ACTION_SLOT_ABILITY_IDS[2], bones.id);

    expect(bones.riftKitForm).toBeUndefined();
    expect(divide.skeletonIds).not.toContain(bones.id);
    expect(divide.livingIds).toContain(bones.id);
    expect(boss.hp - bossHp).toBe(Math.round(boss.maxHp * 0.02));
    expect(wears(bones, RIFT_KIT_AURA.skeletonDivide)).toBe(false);
    expect(extraActionForSlot(bones, 2)).toBeNull();

    until(sim, () => divide.window === 2, 25, [sim.player, p]);
    expect(divide.skeletonIds).toEqual(originalLiving);
    expect(divide.livingIds).toEqual([bones.id]);
    expect(bones.riftKitForm).toBeUndefined();
  });
});

describe('Mavrok, Cinder Overseer', () => {
  it('rank C: heat rises in combat, grows his damage taken, and burns at the cap', () => {
    const { sim, inst, boss } = bossFloor('rift_boss_ember', 'C', { gm: false });
    sim.player.inCombat = true;
    hold(sim, 5, [sim.player]);
    const book = inst.riftBossKit?.heat.get(sim.player.id);
    expect(book?.heat).toBeGreaterThan(RIFT_KIT_TUNING.heat.perSec * 4);
    expect(wears(sim.player, RIFT_KIT_AURA.heat)).toBe(true);
    expect(extraActionForSlot(sim.player, 0)?.id).toBe('rift_heat_discharge');
    // Same hit, hotter player: more damage.
    if (!book) return;
    book.heat = 0;
    let hp = boss.hp;
    sim.dealDamage(sim.player, boss, 1000, false, 'fire', 'Fireball', 'hit');
    const cold = hp - boss.hp;
    book.heat = RIFT_KIT_TUNING.heat.max;
    hp = boss.hp;
    sim.dealDamage(sim.player, boss, 1000, false, 'fire', 'Fireball', 'hit');
    const hot = hp - boss.hp;
    expect(hot).toBeGreaterThan(cold * 1.05);
    // Sitting at the cap burns.
    const events = hold(sim, 2.2, [sim.player]);
    expect(
      events.some(
        (e) =>
          e.type === 'damage' &&
          e.ability === RIFT_KIT_NAMES.overheat &&
          e.targetId === sim.player.id,
      ),
    ).toBe(true);
  });

  it('the discharge pours the heat into him, scaled by the player own average, and resets it', () => {
    const { sim, inst, boss } = bossFloor('rift_boss_ember', 'C', { gm: false });
    sim.player.inCombat = true;
    hold(sim, 1, [sim.player]);
    const book = inst.riftBossKit?.heat.get(sim.player.id);
    if (!book) throw new Error('no heat book');
    // Too little heat: refused.
    book.heat = RIFT_KIT_TUNING.heat.minHeat - 1;
    book.dealt = 20000;
    book.sec = 20;
    // One tick: the worn heat (what the button and its minimum read) catches up.
    sim.tick();
    const hp0 = boss.hp;
    sim.castAbility(EXTRA_ACTION_SLOT_ABILITY_IDS[0], sim.player.id);
    expect(boss.hp).toBe(hp0);
    book.heat = RIFT_KIT_TUNING.heat.max;
    sim.tick();
    sim.drainEvents();
    const events: SimEvent[] = [];
    sim.castAbility(EXTRA_ACTION_SLOT_ABILITY_IDS[0], sim.player.id);
    events.push(...sim.drainEvents());
    const hit = events.find((e) => e.type === 'damage' && e.ability === RIFT_KIT_NAMES.discharge) as
      | { amount: number }
      | undefined;
    expect(hit).toBeDefined();
    expect(boss.hp).toBeLessThan(hp0);
    expect(book.heat).toBe(0);
    // The discharge does not feed its own average.
    expect(book.dealt).toBe(20000);
    expect(effect(inst, 'discharge')?.sourceId).toBe(sim.player.id);
  });

  it('rank C has no eruption; rank A heats faster', () => {
    const c = bossFloor('rift_boss_ember', 'C', { gm: false });
    c.sim.player.inCombat = true;
    const eventsC = hold(c.sim, RIFT_KIT_TUNING.eruption.firstSec + 4, [c.sim.player]);
    expect([...seenKinds(eventsC)].sort()).toEqual(['heat']);
    const b = bossFloor('rift_boss_ember', 'B', { gm: false });
    b.sim.player.inCombat = true;
    hold(b.sim, 10, [b.sim.player]);
    const a = bossFloor('rift_boss_ember', 'A', { gm: false });
    a.sim.player.inCombat = true;
    hold(a.sim, 10, [a.sim.player]);
    const heatB = b.inst.riftBossKit?.heat.get(b.sim.player.id)?.heat ?? 0;
    const heatA = a.inst.riftBossKit?.heat.get(a.sim.player.id)?.heat ?? 0;
    expect(heatA).toBeGreaterThan(heatB);
  });

  it('teardown strips every heat bar', () => {
    const { sim, inst, boss } = bossFloor('rift_boss_ember', 'C', { gm: false });
    hold(sim, 2, [sim.player]);
    expect(wears(sim.player, RIFT_KIT_AURA.heat)).toBe(true);
    boss.hp = 0;
    boss.dead = true;
    sim.tick();
    expect(inst.riftBossKit).toBeUndefined();
    expect(wears(sim.player, RIFT_KIT_AURA.heat)).toBe(false);
  });
});

describe('teardown never strands a player or the boss', () => {
  it('Ossenth dying mid-curse gives the skeleton its flesh back and drops the adds', () => {
    const { sim, inst, boss, partner } = bossFloor('rift_boss_necro', 'C', {
      partner: true,
      gm: false,
    });
    const p = partner as Entity;
    engage(sim);
    force(inst, 'skeleton');
    until(sim, () => !!effect(inst, 'skeleton'), 2, [sim.player, p]);
    const bones = [sim.player, p].find((e) => e.riftKitForm === 'curse') as Entity;
    expect(bones).toBeDefined();
    const raised = [...(inst.riftBossKit?.raisedIds ?? [])];
    expect(raised.length).toBeGreaterThan(0);
    boss.hp = 0;
    boss.dead = true;
    sim.tick();
    expect(inst.riftBossKit).toBeUndefined();
    expect(bones.riftKitForm).toBeUndefined();
    expect(wears(bones, RIFT_KIT_AURA.skeleton)).toBe(false);
    for (const id of raised) {
      const e = sim.entities.get(id);
      expect(e === undefined || e.dead).toBe(true);
    }
  });

  it('a kit reset mid-ambush puts Zhyra back on the ground and harmable', () => {
    const { sim, inst, boss } = bossFloor('rift_boss_venom', 'C');
    engage(sim);
    const groundY = boss.pos.y;
    force(inst, 'ambush');
    until(sim, () => effect(inst, 'ambush')?.phase === 'stalk', 4, [sim.player]);
    expect(boss.damageImmune).toBe(true);
    // The run resets the kit mid-climb (a wipe reset, a floor teardown).
    clearRiftBossKit(sim.ctx, inst);
    expect(inst.riftBossKit).toBeUndefined();
    expect(boss.damageImmune).toBe(false);
    expect(boss.riftKitHold).toBeFalsy();
    expect(boss.pos.y).toBeLessThan(groundY + 1);
  });

  it('the Frozen Heart never shatters on a carrier left alone mid-heart', () => {
    const { sim, inst, partner } = bossFloor('rift_boss_frost', 'B', { partner: true, gm: false });
    const p = partner as Entity;
    engage(sim);
    force(inst, 'heart');
    until(sim, () => !!effect(inst, 'heart'), 2, [sim.player, p]);
    const carrier = effect(inst, 'heart')?.carrierId === sim.player.id ? sim.player : p;
    const other = carrier === sim.player ? p : sim.player;
    other.pos = { ...other.pos, x: other.pos.x + 5000 };
    const events = hold(sim, RIFT_KIT_TUNING.heart.durationSec + 1, [carrier]);
    expect(
      events.some((e) => e.type === 'damage' && e.ability === RIFT_KIT_NAMES.heartShatter),
    ).toBe(false);
  });

  it('an instant extra action never stops the player swinging', () => {
    const { sim, inst, boss } = bossFloor('rift_boss_ember', 'C', { gm: false });
    sim.player.inCombat = true;
    hold(sim, 1, [sim.player]);
    const book = inst.riftBossKit?.heat.get(sim.player.id);
    if (!book) throw new Error('no heat book');
    book.heat = RIFT_KIT_TUNING.heat.max;
    book.dealt = 20000;
    book.sec = 20;
    sim.player.targetId = boss.id;
    sim.player.autoAttack = true;
    sim.tick();
    sim.castAbility(EXTRA_ACTION_SLOT_ABILITY_IDS[0], sim.player.id);
    expect(book.heat).toBe(0);
    expect(sim.player.autoAttack).toBe(true);
  });
});

describe('extra action buttons', () => {
  it('a channel lands the action that was pressed, by its own cast id', () => {
    const { sim, inst } = bossFloor('rift_boss_tide', 'B');
    engage(sim);
    force(inst, 'corruption');
    until(sim, () => wears(sim.player, RIFT_KIT_AURA.corruption), 2);
    inst.riftBossKit?.corruption.set(sim.player.id, 50);
    hold(sim, 0.1);
    sim.castAbility(EXTRA_ACTION_SLOT_ABILITY_IDS[0], sim.player.id);
    expect(sim.player.castingAbility).toBe('extra_action_channel:rift_purify');
    hold(sim, RIFT_KIT_TUNING.corruption.purifySec + 0.1);
    expect(inst.riftBossKit?.corruption.get(sim.player.id) ?? 99).toBeLessThan(5);
  });

  it('a slot with no granted action refuses without casting', () => {
    const { sim } = bossFloor('rift_boss_tide', 'C');
    sim.castAbility(EXTRA_ACTION_SLOT_ABILITY_IDS[2], sim.player.id);
    expect(sim.player.castingAbility).toBeNull();
  });
});

describe('Durgan duel fixes', () => {
  it('a decided bout stays decided: a same-tick return hit cannot turn a win into a draw', () => {
    const { sim, inst, partner } = bossFloor('rift_boss_brute', 'B', { partner: true });
    const p = partner as Entity;
    engage(sim);
    force(inst, 'duel');
    const events = until(sim, () => effect(inst, 'duel')?.phase === 'fight', 6, [sim.player, p]);
    // The generic duel banners stay silent: the kit frame owns the count.
    expect(events.some((e) => e.type === 'duelCountdown')).toBe(false);
    expect(
      events.some(
        (e) => e.type === 'log' && (e as { text: string }).text === 'The duel has begun!',
      ),
    ).toBe(false);
    const e = effect(inst, 'duel');
    if (!e) throw new Error('no duel');
    const a = sim.entities.get(e.aId) as Entity;
    const b = sim.entities.get(e.bId) as Entity;
    sim.dealDamage(a, b, e.maxStamina + 50, false, 'fire', 'Fireball', 'hit');
    sim.dealDamage(b, a, e.maxStamina + 50, false, 'physical', null, 'hit');
    sim.tick();
    const after = effect(inst, 'duel');
    expect(after?.phase).toBe('result');
    expect(after?.winnerId).toBe(a.id);
    expect(after?.aStamina).toBeGreaterThan(0);
  });
});

describe('determinism and the online mirror (phase 2)', () => {
  const cases: [string, boolean][] = [
    ['rift_boss_frost', true],
    ['rift_boss_venom', true],
    ['rift_boss_necro', true],
    ['rift_boss_ember', false],
  ];
  for (const [templateId, partner] of cases) {
    it(`${templateId}: two sims on the same seed produce the same kit event stream`, () => {
      const stream = () => {
        const { sim } = bossFloor(templateId, 'A', { partner });
        sim.player.inCombat = true;
        return JSON.stringify(hold(sim, 45).filter((e) => e.type === 'riftBossKit'));
      };
      const a = stream();
      expect(a.length).toBeGreaterThan(10);
      expect(stream()).toBe(a);
    });
  }

  it('the mirror deep-copies nested views and counts down', () => {
    let now = 0;
    const m = new RiftBossKitMirror(() => now);
    const threads = [{ ax: 0, az: 0, bx: 5, bz: 0, snapped: false }];
    m.apply({
      type: 'riftBossKit',
      pid: 1,
      view: {
        instanceId: 1,
        bossId: 5,
        boss: 'venom',
        rank: 'A',
        furyStacks: 0,
        effects: [
          { kind: 'threads', id: 1, phase: 'set', width: 0.6, threads, remaining: 4, total: 4 },
          {
            kind: 'heat',
            id: 2,
            max: 100,
            entries: [{ id: 7, heat: 42 }],
            remaining: 3600,
            total: 3600,
          },
        ],
      },
    } as SimEvent);
    now += 1000;
    const v = m.current();
    const t = v?.effects.find((e) => e.kind === 'threads');
    expect(t?.remaining).toBeCloseTo(3, 5);
    expect(t?.kind === 'threads' && t.threads[0].bx).toBe(5);
    const h = v?.effects.find((e) => e.kind === 'heat');
    expect(h?.kind === 'heat' && h.entries[0].heat).toBe(42);
  });
});
