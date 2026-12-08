// Mavrok, Cinder Overseer (rift_boss_ember) in a ranked rift.
//   (a) Heat as a weapon: every player on his floor carries a personal heat
//       bar that rises while they fight. More heat means more damage dealt to
//       him; the EXTRA ACTION button discharges all of it as one fire burst on
//       him; a bar left at the top burns its owner every second. Discharge
//       before the cap and the heat is pure profit.
//   (b) Not decided yet: the 'riftKitB' slot is left empty on purpose (like
//       Durgan's), so B adds nothing and A/S only speed the heat up.
//
// The discharge is SELF-scaling (heat/max x a few seconds of the player's own
// average damage per second against him this fight), so what it adds to a
// player's output is the same share for every class and gear level:
// rules.ts heatShareEstimate is the closed form.

import {
  RIFT_KIT_AURA,
  RIFT_KIT_NAMES,
  RIFT_KIT_TUNING,
} from '../../content/rift/rift_boss_kit_tuning';
import type { SimContext } from '../../sim_context';
import { DT, type Entity } from '../../types';
import type { RiftInstance } from '../types';
import { dischargeAmount, heatDamageMult, heatRate } from './rules';
import { addEffect, kitPlayers, nextEffectId, removeAuraById, removeEffect } from './shared';
import type { RiftBossKitState, RiftKitHeatBook, RiftKitHeatView } from './types';

const HT = RIFT_KIT_TUNING.heat;
/** The view publishes heat in steps of this many points (wire churn). */
const HEAT_STEP = 2;

function quantize(heat: number): number {
  return Math.floor(heat / HEAT_STEP) * HEAT_STEP;
}

function heatView(state: RiftBossKitState): RiftKitHeatView | null {
  for (const e of state.effects) if (e.kind === 'heat') return e;
  return null;
}

/** Light the furnace (the mechanic's one start, at engage). */
export function startHeat(state: RiftBossKitState): boolean {
  if (heatView(state)) return false;
  addEffect(state, {
    kind: 'heat',
    id: nextEffectId(state),
    max: HT.max,
    entries: [],
    remaining: 3600,
    total: 3600,
  });
  return true;
}

function wearHeat(ctx: SimContext, boss: Entity, p: Entity, heat: number): void {
  const shown = Math.floor(heat);
  const aura = p.auras.find((a) => a.id === RIFT_KIT_AURA.heat);
  if (aura) {
    aura.value = shown;
    aura.stacks = shown;
    return;
  }
  ctx.applyAura(p, {
    id: RIFT_KIT_AURA.heat,
    name: RIFT_KIT_NAMES.heat,
    kind: 'internal_cd',
    remaining: 3600,
    duration: 3600,
    permanent: true,
    value: shown,
    stacks: shown,
    sourceId: boss.id,
    school: 'fire',
    encounterOwned: true,
  } as Parameters<SimContext['applyAura']>[1]);
}

export function tickEmberEffects(
  ctx: SimContext,
  _inst: RiftInstance,
  boss: Entity,
  state: RiftBossKitState,
  players: readonly Entity[],
): void {
  for (const e of [...state.effects]) {
    if (e.kind === 'discharge') {
      e.remaining -= DT;
      if (e.remaining <= 1e-6) removeEffect(state, e.id);
    }
  }
  const view = heatView(state);
  if (!view) return;
  const rate = heatRate(HT.perSec, state.budget);
  // Players who left the floor (or died) drop their bar.
  for (const id of [...state.heat.keys()]) {
    if (players.some((p) => p.id === id)) continue;
    const gone = ctx.entities.get(id);
    if (gone) removeAuraById(ctx, gone, RIFT_KIT_AURA.heat);
    state.heat.delete(id);
  }
  let changed = false;
  const entries: RiftKitHeatView['entries'] = [];
  for (const p of players) {
    let book = state.heat.get(p.id);
    if (!book) {
      book = { heat: 0, dealt: 0, sec: 0, burnTimer: HT.burnTickSec };
      state.heat.set(p.id, book);
      changed = true;
    }
    const before = quantize(book.heat);
    if (p.inCombat) {
      book.heat = Math.min(HT.max, book.heat + rate * DT);
      book.sec += DT;
    }
    if (book.heat >= HT.max - 1e-6) burn(ctx, boss, p, book);
    else book.burnTimer = HT.burnTickSec;
    wearHeat(ctx, boss, p, book.heat);
    if (quantize(book.heat) !== before) changed = true;
    entries.push({ id: p.id, heat: quantize(book.heat) });
  }
  if (changed || entries.length !== view.entries.length) {
    view.entries = entries;
    state.dirty = true;
  }
}

/** At the top of the bar the heat turns on its owner. */
function burn(ctx: SimContext, boss: Entity, p: Entity, book: RiftKitHeatBook): void {
  book.burnTimer -= DT;
  if (book.burnTimer > 1e-6) return;
  book.burnTimer += HT.burnTickSec;
  const amount = Math.max(1, Math.round(p.maxHp * HT.burnShare));
  ctx.dealDamage(boss, p, amount, false, 'fire', RIFT_KIT_NAMES.overheat, 'hit', true);
}

/** The extra action: pour all the heat into Mavrok as one burst. */
export function dischargeHeat(ctx: SimContext, p: Entity): boolean {
  for (const inst of ctx.riftInstances) {
    const state = inst.riftBossKit;
    if (!state || state.boss !== 'ember') continue;
    const book = state.heat.get(p.id);
    if (!book) continue;
    const boss = ctx.entities.get(state.bossId);
    if (!boss || boss.dead || !kitPlayers(ctx, inst).some((q) => q.id === p.id)) break;
    const amount = dischargeAmount(book.heat, HT.max, book.dealt, book.sec, HT);
    if (book.heat < HT.minHeat || amount <= 0) break;
    const power = book.heat / HT.max;
    book.heat = 0;
    book.burnTimer = HT.burnTickSec;
    wearHeat(ctx, boss, p, 0);
    const view = heatView(state);
    if (view) {
      for (const entry of view.entries) if (entry.id === p.id) entry.heat = 0;
    }
    addEffect(state, {
      kind: 'discharge',
      id: nextEffectId(state),
      sourceId: p.id,
      targetId: boss.id,
      power: Math.round(power * 100) / 100,
      remaining: 0.7,
      total: 0.7,
    });
    ctx.dealDamage(p, boss, amount, false, 'fire', RIFT_KIT_NAMES.discharge, 'hit', true);
    return true;
  }
  ctx.error(p.id, 'That ability is not ready yet.');
  return false;
}

/** Hit hook (hit_hook.ts): a player's hit on Mavrok banks toward their
 *  average and grows with their heat. The discharge itself is neither. */
export function emberHitScale(
  state: RiftBossKitState,
  attacker: Entity,
  amount: number,
  ability: string | null,
): number {
  if (ability === RIFT_KIT_NAMES.discharge) return amount;
  const book = state.heat.get(attacker.id);
  if (!book) return amount;
  book.dealt += amount;
  return amount * heatDamageMult(book.heat, HT.max, HT.damageBonus);
}

/** Teardown: every heat bar comes off. */
export function clearEmber(ctx: SimContext, state: RiftBossKitState): void {
  if (state.boss !== 'ember') return;
  for (const id of state.heat.keys()) {
    const p = ctx.entities.get(id);
    if (p) removeAuraById(ctx, p, RIFT_KIT_AURA.heat);
  }
  state.heat.clear();
}
