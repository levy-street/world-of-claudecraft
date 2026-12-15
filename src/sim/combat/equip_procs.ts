// Weapon and melee enchant procs ("chance on action" effects), a self-contained combat
// system behind the SimContext seam. When the wielder lands a melee swing, a
// damaging spell, or a heal, each matching proc on the equipped mainhand rolls once
// and, on success, fires its effects: a Thunderfury-style chain arc, an attack-speed
// slow, a damage-over-time, or a heal-over-time.
//
// Determinism / parity: ordinary, unenchanted gear draws no rng here. Legendary
// procs retain their trigger, dead-target, and duel-end grace guards BEFORE their
// rng draws. The self-only melee enchant rolls separately on a landed melee hit,
// including a killing blow; no living primary target is required for that buff.
// Each hand rolls at its own weapon's speed, but both hands feed ONE buff (one
// aura id per enchant), so a second trigger refreshes rather than stacks.
//
// src/sim-pure: reaches Sim only through SimContext (rng/emit/applyAura/dealDamage/
// hostilesInRadius); no DOM/Three/Math.random.

import { ENCHANTS, type EnchantDef } from '../content/enchants';
import { ITEMS } from '../data';
import { meetsLevelRequirement } from '../item_level_req';
import { isMembershipWeapon, membershipWeaponShape } from '../membership_weapon';
import type { SimContext } from '../sim_context';
import { duelJustEndedBetween } from '../social/duel';
import type { AbilityDef, Entity, WeaponProc, WeaponProcEffect, WeaponProcTrigger } from '../types';
import { baseSwingSpeed, isBearForm, isCatForm } from './form_swing';
import { runTrinketTrigger } from './trinkets';

// Roll every proc on the wielder's equipped mainhand that matches `trigger`, and
// apply the effects of each that fires. `target` is the primary target of the
// action (the struck enemy, the nuked enemy, or the healed ally).
export function runWeaponProcs(
  ctx: SimContext,
  wielder: Entity,
  target: Entity,
  trigger: WeaponProcTrigger,
  weaponItemId?: string | null,
  meleeHand?: 'mainhand' | 'offhand',
  autoAttack = false,
): void {
  // A worn trinket's on-hit passives ride every weapon hit (combat/trinkets.ts).
  if (trigger === 'weaponHit') runTrinketTrigger(ctx, wielder, target, 'weaponHit');
  // Which hand's weapon rolled procs. `undefined` = not specified: fall back to
  // the mainhand (back-compat for the spell/heal/ranged call sites and every
  // existing golden). An explicit id rolls THAT hand's weapon; an explicit
  // `null` means that hand is empty, so nothing procs (an off-hand auto with no
  // off-hand weapon must NOT roll the mainhand's proc, the old dual-wield bug).
  //
  // Entity.mainhandItemId stays populated for a worn OVER-LEVEL weapon (so the
  // model keeps rendering) while recalcPlayerStats treats that weapon as inert.
  // Mirror the level gate here so an inert weapon's procs are inert too (the
  // equip gate makes this unreachable today, but a restored save could carry
  // one). All these guards short-circuit BEFORE any rng draw.
  const id = weaponItemId === undefined ? wielder.mainhandItemId : weaponItemId;
  if (!id) return;
  // Only a player can own the adaptive membership weapon or a weapon enchant.
  const meta = wielder.kind === 'player' ? ctx.players.get(wielder.id) : undefined;
  const equippedId = meta?.equipment?.[meleeHand ?? 'mainhand'];
  const adaptive = equippedId !== undefined && isMembershipWeapon(equippedId);
  // Held-model ids are cosmetic donors. Proc identity and base cadence belong
  // to the owned item, and dormant membership weapons cannot proc enchants.
  if (adaptive && !wielder.membershipActive) return;
  const base = ITEMS[adaptive ? equippedId : id];
  const item =
    adaptive && base && meta ? membershipWeaponShape(base, meta.cls, meta.talents.spec) : base;
  if (item?.kind !== 'weapon') return;
  if (!meetsLevelRequirement(wielder.level, item)) return;
  // Keep the historical dead-target skip for the weapon's own procs, including
  // their rng draws, without suppressing the self-only enchant on a killing hit.
  const procs = target.dead ? [] : (item.weaponProcs ?? []);
  for (const proc of procs) {
    if (proc.trigger !== trigger) continue;
    // A hostile persistent-aura proc (dot/attackSlow) landing on the killing
    // blow's own opponent must not outlive the duel it just ended: see
    // duelJustEndedBetween (social/duel.ts). Scoped to persistent effects
    // only, so a heal/hot proc on an ally (or a self-buff) is unaffected. A
    // chainArc-ONLY proc is unaffected too: its damage already goes through
    // dealDamage's own duel-aware clamp, which is where that race is closed.
    // A proc that bundles chainArc WITH a persistent hostile effect (e.g.
    // Thronebane's arc + slow) is skipped whole when gated, which costs only
    // that one already-safe tick of arc damage.
    const isHostilePersistent = proc.effects.some(
      (eff) => eff.kind === 'dot' || eff.kind === 'attackSlow',
    );
    if (isHostilePersistent && duelJustEndedBetween(ctx, target, wielder)) continue;
    if (!ctx.rng.chance(proc.chance)) continue;
    for (const eff of proc.effects) fireEffect(ctx, wielder, target, proc, eff);
  }
  // Explicit hand comes only from the melee hit path. The historical ranged
  // weaponHit call keeps legendary behavior but cannot trigger a melee enchant.
  if (trigger !== 'weaponHit' || !meleeHand || wielder.dead || wielder.kind !== 'player') return;
  rollMeleeEnchant(ctx, wielder, meleeHand, item.weapon.speed, autoAttack);
}

// The weapon speed a melee enchant's per-hit chance reads (chance = ppm * speed
// / 60, the classic procs-per-minute shape). Cat Form and Bruin Form autos roll
// at their real natural cadences, so fast form swings do not multiply a slow
// carried stat stick's proc frequency. A SPECIAL is different: its rate is
// gated by energy/rage and the global cooldown, never by swing speed, so it
// rolls at the carried weapon's own speed exactly like every other class's
// specials (a Bloodrush warrior's Twinstrike rolls at its greatsword's speed).
// Rolling feral specials at the form speed too was the Zeal uptime gap: a
// third the chance per Flense of a same-weapon warrior strike.
export function meleeEnchantRollSpeed(
  wielder: Entity,
  meleeHand: 'mainhand' | 'offhand',
  weaponSpeed: number,
  autoAttack: boolean,
): number {
  return meleeHand === 'mainhand' && autoAttack && (isCatForm(wielder) || isBearForm(wielder))
    ? baseSwingSpeed(wielder)
    : weaponSpeed;
}

// Roll the self-only melee enchant (Last Flame's Zeal and the faction weapon
// formulas) on one hand for one landed melee hit. Guards short-circuit BEFORE
// the rng draw, so a hand with no proc enchant draws nothing.
function rollMeleeEnchant(
  ctx: SimContext,
  wielder: Entity,
  meleeHand: 'mainhand' | 'offhand',
  weaponSpeed: number,
  autoAttack: boolean,
): void {
  const enchantId = ctx.players.get(wielder.id)?.equipmentInstance[meleeHand]?.enchant;
  const enchant = enchantId ? ENCHANTS[enchantId] : undefined;
  if (!enchant?.weaponProc) return;
  rollEnchantProc(
    ctx,
    wielder,
    enchant,
    meleeEnchantRollSpeed(wielder, meleeHand, weaponSpeed, autoAttack),
  );
}

// A landed physical Auto Shot rolls the mainhand's proc enchant when that
// enchant opts into ranged triggers (EnchantWeaponProc.ranged, Riftwalker's
// Grace), at the shot's own speed. There is no ranged weapon slot: Auto Shot
// strikes with the equipped mainhand, the same weapon the legendary weaponHit
// procs read on this path. Every guard short-circuits BEFORE the rng draw, so
// a shooter without a ranged proc enchant (Zeal included) draws nothing and
// every existing stream is unchanged.
export function rollRangedEnchant(ctx: SimContext, shooter: Entity, shotSpeed: number): void {
  if (shooter.dead || shooter.kind !== 'player') return;
  const meta = ctx.players.get(shooter.id);
  const enchantId = meta?.equipmentInstance.mainhand?.enchant;
  const enchant = enchantId ? ENCHANTS[enchantId] : undefined;
  if (!enchant?.weaponProc?.ranged) return;
  const id = meta?.equipment.mainhand;
  // A dormant membership weapon cannot proc enchants (runWeaponProcs' rule).
  if (id && isMembershipWeapon(id) && !shooter.membershipActive) return;
  const item = id ? ITEMS[id] : undefined;
  if (item?.kind !== 'weapon' || !meetsLevelRequirement(shooter.level, item)) return;
  rollEnchantProc(ctx, shooter, enchant, shotSpeed);
}

function rollEnchantProc(
  ctx: SimContext,
  wielder: Entity,
  enchant: EnchantDef,
  baseSpeed: number,
): void {
  const enchantProc = enchant.weaponProc;
  if (!enchantProc) return;
  const chance = Math.min(1, Math.max(0, (enchantProc.ppm * baseSpeed) / 60));
  if (!ctx.rng.chance(chance)) return;
  // ONE buff per wielder, keyed by the enchant alone: a dual-wielder with both
  // weapons enchanted must never stack two copies (the v0.42 live bug, where a
  // per-hand id suffix let the two hands grant 100 Strength together). Either
  // hand's trigger lands on the same id, which applyAura treats as a REFRESH
  // (timer back to full, no second application, `refresh: true` on the event).
  // The stat the buff grants is the proc's own axis: Zeal's Strength, or a
  // faction formula's Agility (Riftwalker's Grace). A haste term rides a
  // SIBLING aura keyed off the same id so it refreshes with the stat buff and
  // obeys the same never-stacks rule; buff_haste is a swing multiplier
  // (sim.ts swingIntervalMult), which is what "2% faster melee attacks" means.
  const statKind = enchantProc.agility !== undefined ? 'buff_agi' : 'buff_str';
  const statValue = enchantProc.agility ?? enchantProc.strength ?? 0;
  ctx.applyAura(wielder, {
    id: enchant.id,
    name: enchant.name,
    kind: statKind,
    value: statValue,
    remaining: enchantProc.duration,
    duration: enchantProc.duration,
    sourceId: wielder.id,
    school: 'holy',
  });
  if (enchantProc.hasteMult !== undefined) {
    ctx.applyAura(wielder, {
      id: `${enchant.id}_haste`,
      name: enchant.name,
      kind: 'buff_haste',
      value: enchantProc.hasteMult,
      remaining: enchantProc.duration,
      duration: enchantProc.duration,
      sourceId: wielder.id,
      school: 'holy',
    });
  }
  if (enchantProc.heal !== undefined && enchantProc.heal > 0) {
    ctx.applyHeal(wielder, wielder, enchantProc.heal, enchant.name, enchant.id, false, false);
  }
}

// Feral strikes that resolve OUTSIDE the meleeSwing shell are still landed melee
// attacks, so they roll the mainhand's melee enchant once per landed cast: the
// cat finishers (Ferocious Bite, Redharvest: finisherDamage), Marrowbreak
// (directDamage) and Sweeping Claws (aoeDamage, once per cast that struck
// anything, never once per target, so a pack cannot multiply it). Before this
// only autos and weaponStrike specials rolled, which left a bear rolling on its
// auto swings alone. Scoped to the feral form kit (an ability that requires Bear
// or Cat Form) and to physical strikes. A special, so it rolls at the carried
// weapon's speed (meleeEnchantRollSpeed). Draws no rng for a player whose
// mainhand carries no proc enchant, so every unenchanted stream is unchanged.
export function rollFeralStrikeEnchant(
  ctx: SimContext,
  wielder: Entity,
  ability: Pick<AbilityDef, 'requiresForm' | 'school'>,
): void {
  if (ability.requiresForm === undefined || ability.school !== 'physical') return;
  if (wielder.dead || wielder.kind !== 'player') return;
  const id = wielder.mainhandItemId;
  if (!id) return;
  const item = ITEMS[id];
  if (item?.kind !== 'weapon') return;
  if (!meetsLevelRequirement(wielder.level, item)) return;
  rollMeleeEnchant(ctx, wielder, 'mainhand', item.weapon.speed, false);
}

function fireEffect(
  ctx: SimContext,
  wielder: Entity,
  target: Entity,
  proc: WeaponProc,
  eff: WeaponProcEffect,
): void {
  switch (eff.kind) {
    case 'chainArc': {
      // Strike the primary target, then arc to nearby enemies for decaying damage.
      // Incidental damage (direct = false), so it never walks a mob's leash anchor.
      ctx.emit({
        type: 'spellfx',
        sourceId: wielder.id,
        targetId: target.id,
        school: eff.school,
        fx: 'projectile',
      });
      ctx.dealDamage(
        wielder,
        target,
        Math.max(1, Math.round(eff.damage)),
        false,
        eff.school,
        proc.name,
        'hit',
        true,
        undefined,
        false,
      );
      let dmg = eff.damage;
      let from = target;
      let hops = 0;
      // hostilesInRadius returns a materialized, deterministically ordered array, so
      // walking it while dealDamage may kill an entry is safe (no live re-bucketing).
      for (const m of ctx.hostilesInRadius(wielder, target.pos, eff.radius)) {
        if (hops >= eff.jumps) break;
        if (m.id === target.id || m.dead) continue;
        dmg *= eff.falloff;
        ctx.emit({
          type: 'spellfx',
          sourceId: from.id,
          targetId: m.id,
          school: eff.school,
          fx: 'projectile',
        });
        ctx.dealDamage(
          wielder,
          m,
          Math.max(1, Math.round(dmg)),
          false,
          eff.school,
          proc.name,
          'hit',
          true,
          undefined,
          false,
        );
        from = m;
        hops++;
      }
      break;
    }
    case 'attackSlow':
      ctx.applyAura(target, {
        id: `${proc.id}_slow`,
        name: eff.name,
        kind: 'attackspeed',
        remaining: eff.duration,
        duration: eff.duration,
        value: eff.mult, // > 1 lengthens the swing interval (slower attacks)
        sourceId: wielder.id,
        school: 'nature',
      });
      break;
    case 'dot':
      ctx.applyAura(target, {
        id: proc.id,
        name: eff.name,
        kind: 'dot',
        remaining: eff.duration,
        duration: eff.duration,
        value: Math.max(1, Math.round(eff.perTick)),
        tickInterval: eff.interval,
        tickTimer: eff.interval,
        sourceId: wielder.id,
        school: eff.school,
      });
      break;
    case 'hot':
      ctx.applyAura(target, {
        id: proc.id,
        name: eff.name,
        kind: 'hot',
        remaining: eff.duration,
        duration: eff.duration,
        value: Math.max(1, Math.round(eff.perTick)),
        tickInterval: eff.interval,
        tickTimer: eff.interval,
        sourceId: wielder.id,
        school: 'nature',
      });
      break;
  }
}
