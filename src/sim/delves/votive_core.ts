// Pure Votive core (docs/prd/delves-roguelike.md section 5.3, and the Votive
// catalog design): the unlock ladder, Luck, the rarity roll behind every offer,
// and the fold of held Votives, Resonances and the Omen into a player's
// TalentModifiers. No SimContext, no shared Rng: every draw comes from a
// run-local stream seeded from the run seed, the player's join slot and their
// draw count, so a replay re-offers identical cards (the Daily stays fair) and
// drawing never perturbs the shared sim draw order.
//
// src/sim-pure: no DOM/Three, no Math.random/Date.now (tests/architecture.test.ts).

import { PACT_CURSES } from '../content/delves/descent_extras';
import { DESCENT_TUNING } from '../content/delves/escalation';
import {
  DELVE_OMENS,
  DELVE_RESONANCE_THRESHOLD,
  DELVE_RESONANCES,
  DELVE_VOTIVE_IDS,
  DELVE_VOTIVE_MULT_KEYS,
  DELVE_VOTIVES,
  DELVE_VOWS,
  DESCENT_UNLOCKS,
  type DelveVotiveEffect,
  type DelveVotiveSpecial,
  type DescentUnlockId,
} from '../content/delves/votives';
import type { Role, TalentModifiers } from '../content/talents';
import { Rng } from '../rng';
import type {
  DelveBoonState,
  DelveVotiveRuntime,
  DelveVotiveTier,
  DelveVow,
  PlayerClass,
} from '../types';
import { activeCombos } from './descent_extras';
import { activeEvolutions, copiesToEvolve, isEvolutionPiece } from './pact_evolutions';

const VOTIVE_SALT = 0x7e117e5;
const SHRINE_SALT = 0x5b21e7;
/** Weakest to strongest. */
export const VOTIVE_TIER_ORDER: readonly DelveVotiveTier[] = ['d', 'c', 'b', 'a', 's'];

/** The rarity roll (Votive catalog, "Luck"): each tier's base weight, tilted
 * toward the top by Luck and depth. */
export const VOTIVE_RARITY = {
  baseWeights: [40, 30, 18, 9, 3] as readonly number[],
  /** Boost per point of Luck above 1. */
  perLuck: 0.05,
  /** Boost per floor cleared this descent. */
  perFloor: 0.03,
  /** The most a card's roll can favour S tier; what Luck and depth add past it goes to A. */
  maxS: 0.15,
  /** Cards in a normal offer, and the most any offer can show. */
  cards: 3,
  maxCards: 8,
  /** Cards of A tier or better a boss floor's offer always shows. */
  bossACards: 2,
  /** Luck never goes past this, Fortune's Crown and Gilded Wings included. */
  luckCap: 40,
  /** Luck at which Snake Eyes adds its card. */
  snakeEyesLuck: 20,
  /** Fortune Runner: speed per point of Luck, and the most speed one copy gives. */
  speedPerLuckPerCopy: 0.0025,
  speedPerLuckCapPerCopy: 0.15,
};

/** The persisted facts the unlock ladder reads. */
export interface DescentProgressFacts {
  /** Most floors cleared in any single descent. */
  delveDeepest: number;
  /** Finished descents keyed `${delveId}:${tierId}` (PlayerMeta.delveClears). */
  delveClears: Readonly<Record<string, number>>;
}

function clearsFor(facts: DescentProgressFacts, tier?: 'heroic'): number {
  let n = 0;
  for (const key in facts.delveClears) {
    if (tier && !key.endsWith(`:${tier}`)) continue;
    n += facts.delveClears[key] ?? 0;
  }
  return n;
}

/** Every unlock rung the character has earned, in ladder order. */
export function descentUnlocksFor(facts: DescentProgressFacts): DescentUnlockId[] {
  const out: DescentUnlockId[] = [];
  for (const rung of DESCENT_UNLOCKS) {
    const req = rung.requirement;
    const earned =
      req.kind === 'deepest'
        ? // A finished descent passed its elite, so any clear also proves the rung.
          facts.delveDeepest >= req.floors || clearsFor(facts) > 0
        : clearsFor(facts, req.tier) >= req.count;
    if (earned) out.push(rung.id);
  }
  return out;
}

/** Stable per-draw seed: run seed x player join slot x draw number. */
export function votiveDrawSeed(runSeed: number, memberSlot: number, draw: number): number {
  return (
    (runSeed ^
      VOTIVE_SALT ^
      Math.imul(memberSlot + 1, 0x9e3779b1) ^
      Math.imul(draw + 1, 0x85ebca6b)) >>>
    0
  );
}

/** A fresh runtime block for the reactive Votives. */
export function newVotiveRuntime(): DelveVotiveRuntime {
  return {
    hitEnemies: [],
    struckBy: [],
    floorKills: 0,
    eliteKills: 0,
    floorsCleared: 0,
    pressure: 0,
    movedAt: 0,
    lastX: Number.NaN,
    lastZ: Number.NaN,
    moving: false,
    travel: 0,
    combatSince: -1,
    lanternAt: 0,
    casts: 0,
    stormAbility: null,
    stormUntil: 0,
    gutterUsed: 0,
    martyrUsed: 0,
    bracingUntil: 0,
    bulwarkAt: 0,
    windAt: 0,
    critCdrAt: 0,
    driftAt: 0,
    diedOnFloor: false,
    candles: 0,
    procs: 0,
  };
}

/** The runtime block of a boon state, created on first use. */
export function votiveRuntime(b: DelveBoonState): DelveVotiveRuntime {
  b.fx ??= newVotiveRuntime();
  return b.fx;
}

/** How many copies of a Votive the state holds. */
export function heldCount(b: Pick<DelveBoonState, 'votives'>, id: string): number {
  let n = 0;
  for (const held of b.votives) if (held === id) n += 1;
  return n;
}

/** Votives of one Vow held (stacked copies count). */
export function vowCount(owned: readonly string[], vow: DelveVow): number {
  let n = 0;
  for (const id of owned) if (DELVE_VOTIVES[id]?.vow === vow) n += 1;
  return n;
}

// ----- Luck and Votive Stride -------------------------------------------------------

type BoonView = Pick<DelveBoonState, 'votives' | 'resonance' | 'omen' | 'special' | 'luckEarned'>;

/** Movement speed from cards alone, before Fortune Runner (which reads Luck). */
function flatStride(b: BoonView): number {
  return b.special.stride ?? 0;
}

/**
 * A player's Luck in the descent: 1, plus the cards and Fortune Resonance, plus
 * what the run has earned, plus Gilded Wings (1 per 5% of card movement speed),
 * all multiplied by Fortune's Crown (x2 with one copy, x3 with two), capped at
 * VOTIVE_RARITY.luckCap.
 */
export function descentLuck(b: BoonView): number {
  const sp = b.special;
  // Gilded Wings: luckPerSpeed is Luck per 1% of card movement speed (0.2 = 1 per 5%).
  const wings = Math.floor(flatStride(b) * 100 * (sp.luckPerSpeed ?? 0) + 1e-9);
  const raw = 1 + (sp.luck ?? 0) + (b.luckEarned ?? 0) + wings;
  const luck = Math.floor(raw * (1 + (sp.crown ?? 0)) + 1e-9);
  return Math.max(1, Math.min(VOTIVE_RARITY.luckCap, luck));
}

/** Votive movement speed (the Votive Stride aura's bonus), uncapped. */
export function votiveStride(b: BoonView): number {
  const sp = b.special;
  let stride = flatStride(b);
  if (sp.speedPerLuck) {
    const copies = Math.round(sp.speedPerLuck / VOTIVE_RARITY.speedPerLuckPerCopy);
    const fromLuck = sp.speedPerLuck * descentLuck(b);
    stride += Math.min(VOTIVE_RARITY.speedPerLuckCapPerCopy * copies, fromLuck);
  }
  return Math.round(stride * 1000) / 1000;
}

/** Each tier's share of the rarity roll for this Luck and depth (sums to 1). */
export function votiveTierWeights(luck: number, floorsCleared: number): number[] {
  const boost =
    VOTIVE_RARITY.perLuck * Math.max(0, luck - 1) +
    VOTIVE_RARITY.perFloor * Math.max(0, floorsCleared);
  const w = VOTIVE_RARITY.baseWeights.map((base, step) => base * (1 + boost) ** step);
  const sum = w.reduce((a, c) => a + c, 0);
  const shares = w.map((x) => x / sum);
  const over = Math.max(0, shares[4] - VOTIVE_RARITY.maxS);
  shares[4] -= over;
  shares[3] += over;
  return shares;
}

function rollTier(rng: Rng, weights: readonly number[]): number {
  let r = rng.next();
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r < 0) return i;
  }
  return weights.length - 1;
}

// ----- the offer --------------------------------------------------------------------

export interface VotiveDrawInput {
  seed: number;
  cls: PlayerClass;
  role: Role | null;
  /** Votives already held. They stack, so they stay on offer; this steers the
   * leading-Vow card and the cards a held one rules out (excludedBy). */
  owned: readonly string[];
  /** Cards this draw must not show (a Rekindle's previous cards). */
  exclude?: readonly string[];
  unlocks: readonly DescentUnlockId[];
  /** The player's Luck and the floors cleared: the rarity roll's two levers. */
  luck: number;
  floorsCleared: number;
  /** How many cards to show (3 normally; Fortune's Wick, Snake Eyes and Loaded
   * Wick change it). */
  cards?: number;
  /** Cards that roll their tier twice and keep the better (Jackpot). */
  jackpot?: number;
  /** Cards that roll A tier or better (Wheel of Fate). */
  wheel?: number;
  /** Every card is this tier (Shrine Blessing, Votive Hoard). */
  forceTier?: DelveVotiveTier;
  /** Cards that are S tier whatever they roll (a perilous floor's offer), then cards
   * that are A tier at least (a boss's); the hand is then shuffled so the face-down
   * ones do not always sit first. */
  guaranteedS?: number;
  guaranteedA?: number;
  /** Cards that are a Pact already held, one close to evolving first (Loaded Dice, a
   * perilous floor). They take the first slots, ahead of guaranteedS. */
  pieces?: number;
  /** Only this Vow's cards are offered (a Weekly twist). */
  vow?: DelveVow;
  /** True on an Endless floor (Endless-only cards join the pool). */
  endless?: boolean;
  /** A rest floor's offer: each card comes from a different Vow, the ones the
   * player holds least first. */
  spread?: boolean;
}

/** Copies of one card held before it starts showing up less often. */
export const VOTIVE_REPEAT_COPIES = 3;
/** Draw weight of a card held VOTIVE_REPEAT_COPIES times or more (others 1). */
export const VOTIVE_REPEAT_WEIGHT = 0.5;
/** Draw weight of a started Pact that needs one, or two, more copies to evolve. */
export const VOTIVE_EVOLVE_WEIGHTS: Readonly<Record<number, number>> = { 1: 3, 2: 2 };

/** A Pact paid in Marks at the finish or by an elite floor: nothing past the finish. */
function paysMarksOnly(def: (typeof DELVE_VOTIVES)[string]): boolean {
  return !!(def.special?.finishMarks || def.special?.eliteMarksBonus);
}

/** True when the player may be offered this Votive at all (class, role, rung). */
export function votiveEligible(
  id: string,
  cls: PlayerClass,
  role: Role | null,
  unlocks: readonly DescentUnlockId[],
  owned: readonly string[] = [],
  endless = false,
): boolean {
  const def = DELVE_VOTIVES[id];
  if (!def) return false;
  if (def.classes && !def.classes.includes(cls)) return false;
  if (def.roles && (!role || !def.roles.includes(role))) return false;
  if (def.requires && !unlocks.includes(def.requires)) return false;
  if (def.endlessOnly && !endless) return false;
  if (endless && paysMarksOnly(def)) return false;
  if (def.excludedBy && owned.includes(def.excludedBy)) return false;
  return true;
}

/** The Vow the player leans into: most Votives held, ties to the latest pick. */
export function leadingVow(owned: readonly string[]): DelveVow | null {
  const counts: Record<DelveVow, number> = { ember: 0, ward: 0, grace: 0, fortune: 0 };
  let lead: DelveVow | null = null;
  for (const id of owned) {
    const vow = DELVE_VOTIVES[id]?.vow;
    if (!vow) continue;
    counts[vow] += 1;
    if (lead === null || counts[vow] >= counts[lead]) lead = vow;
  }
  return lead;
}

/** The strongest tier among some cards (the offer's headline tier). */
export function bestTier(ids: readonly string[]): DelveVotiveTier {
  let best = 0;
  for (const id of ids) {
    const at = VOTIVE_TIER_ORDER.indexOf(DELVE_VOTIVES[id]?.tier ?? 'd');
    if (at > best) best = at;
  }
  return VOTIVE_TIER_ORDER[best];
}

/**
 * Draw one Votive offer. Every card first rolls a tier from Luck and depth, then
 * draws a card of that tier; a tier with nothing left to offer steps down, then
 * up. Votives stack, so a held card can come back, though a card held
 * VOTIVE_REPEAT_COPIES times is drawn half as often, and one close to evolving
 * (pact_evolutions.ts) more often. Build coherence: when the
 * player is one Votive short of their leading Vow's next Resonance, the first
 * card comes from that Vow, so a build can always close it. A rest floor's
 * offer (spread) instead deals one card per Vow, the least held first, and its
 * last card from the leading Vow. Jackpot
 * and Wheel of Fate improve the first rolls.
 */
export function drawVotiveChoices(input: VotiveDrawInput): string[] {
  const rng = new Rng(input.seed);
  const exclude = input.exclude ?? [];
  const eligible = DELVE_VOTIVE_IDS.filter(
    (id) =>
      !exclude.includes(id) &&
      (!input.vow || DELVE_VOTIVES[id].vow === input.vow) &&
      votiveEligible(id, input.cls, input.role, input.unlocks, input.owned, input.endless),
  );
  const byTier = VOTIVE_TIER_ORDER.map((tier) =>
    eligible.filter((id) => DELVE_VOTIVES[id].tier === tier),
  );
  const weights = votiveTierWeights(input.luck, input.floorsCleared);
  const want = Math.max(1, Math.min(VOTIVE_RARITY.maxCards, input.cards ?? VOTIVE_RARITY.cards));
  const picks: string[] = [];
  const leader = leadingVow(input.owned);
  // The leading Vow only claims the first card when one more closes a Resonance.
  const lead =
    leader !== null &&
    vowCount(input.owned, leader) % DELVE_RESONANCE_THRESHOLD === DELVE_RESONANCE_THRESHOLD - 1
      ? leader
      : null;
  // A rest floor's Vows: the others least held first (ties in a random order),
  // and the last card from the leading Vow, so the build can still grow there.
  const others = DELVE_VOWS.filter((v) => v !== leader);
  if (input.spread) {
    for (let i = others.length - 1; i > 0; i--) {
      const j = rng.int(0, i);
      [others[i], others[j]] = [others[j], others[i]];
    }
  }
  const spreadOrder = others.sort((a, b) => vowCount(input.owned, a) - vowCount(input.owned, b));
  const copies = (id: string): number => input.owned.filter((o) => o === id).length;
  const weightOf = (id: string): number =>
    copies(id) >= VOTIVE_REPEAT_COPIES
      ? VOTIVE_REPEAT_WEIGHT
      : isEvolutionPiece(id, input.owned)
        ? (VOTIVE_EVOLVE_WEIGHTS[copiesToEvolve(id, input.owned)] ?? 1)
        : 1;
  /** Search outward from a tier (down first, then up) for a card that passes. */
  const takeNear = (tierAt: number, ok: (id: string) => boolean): boolean => {
    const order = [tierAt];
    for (let d = 1; d < VOTIVE_TIER_ORDER.length; d++) order.push(tierAt - d, tierAt + d);
    for (const t of order) {
      const left = (byTier[t] ?? []).filter((id) => !picks.includes(id) && ok(id));
      if (left.length === 0) continue;
      const total = left.reduce((sum, id) => sum + weightOf(id), 0);
      let r = rng.next() * total;
      let pick = left[left.length - 1];
      for (const id of left) {
        r -= weightOf(id);
        if (r < 0) {
          pick = id;
          break;
        }
      }
      picks.push(pick);
      return true;
    }
    return false;
  };
  // A held Pact first: nearest to evolving, then any started one, then any held.
  const nearness = (id: string): number =>
    isEvolutionPiece(id, input.owned) ? copiesToEvolve(id, input.owned) : 9;
  for (let i = 0; i < Math.min(input.pieces ?? 0, want); i++) {
    const held = eligible.filter((id) => input.owned.includes(id) && !picks.includes(id));
    if (held.length === 0) break;
    const best = Math.min(...held.map(nearness));
    const nearest = held.filter((id) => nearness(id) === best);
    picks.push(nearest[rng.int(0, nearest.length - 1)]);
  }
  const pieces = picks.length;
  for (let slot = pieces; slot < want; slot++) {
    let tierAt: number;
    if (input.forceTier) tierAt = VOTIVE_TIER_ORDER.indexOf(input.forceTier);
    else {
      tierAt = rollTier(rng, weights);
      if (slot < (input.jackpot ?? 0)) tierAt = Math.max(tierAt, rollTier(rng, weights));
      if (slot < (input.wheel ?? 0)) tierAt = Math.max(tierAt, 3);
      const sCards = input.guaranteedS ?? 0;
      if (slot - pieces < sCards) tierAt = VOTIVE_TIER_ORDER.length - 1;
      else if (slot - pieces < sCards + (input.guaranteedA ?? 0)) tierAt = Math.max(tierAt, 3);
    }
    if (input.spread) {
      const vow =
        leader !== null && slot === want - 1 ? leader : spreadOrder[slot % spreadOrder.length];
      if (takeNear(tierAt, (id) => DELVE_VOTIVES[id].vow === vow)) continue;
    } else if (slot === 0 && lead !== null) {
      if (takeNear(tierAt, (id) => DELVE_VOTIVES[id].vow === lead)) continue;
    }
    if (!takeNear(tierAt, () => true)) break;
  }
  if ((input.guaranteedS ?? 0) + (input.guaranteedA ?? 0) > 0 || pieces > 0) {
    for (let i = picks.length - 1; i > 0; i--) {
      const j = rng.int(0, i);
      [picks[i], picks[j]] = [picks[j], picks[i]];
    }
  }
  return picks;
}

/** The shrine's choices: Rest, plus Omens once First Light is unlocked. */
export function drawShrineChoices(
  runSeed: number,
  memberSlot: number,
  floorIndex: number,
  unlocks: readonly DescentUnlockId[],
): string[] {
  const choices = ['rest'];
  if (!unlocks.includes('first_light')) return choices;
  const rng = new Rng(
    (runSeed ^ SHRINE_SALT ^ Math.imul(memberSlot + 1, 0x9e3779b1) ^ (floorIndex * 7919)) >>> 0,
  );
  const omens = Object.keys(DELVE_OMENS);
  for (let i = 0; i < DESCENT_TUNING.shrineOmenChoices && omens.length > 0; i++) {
    choices.push(omens.splice(rng.int(0, omens.length - 1), 1)[0]);
  }
  return choices;
}

// ----- Resonance ----------------------------------------------------------------------

/** Vows the held Votives have brought to the Resonance threshold. */
export function resonantVows(owned: readonly string[]): DelveVow[] {
  return DELVE_VOWS.filter((vow) => resonanceStacks(owned, vow) > 0);
}

/** Resonance stacks a Vow has earned: one per DELVE_RESONANCE_THRESHOLD held
 * Votives of that Vow (stacked copies count), without limit. */
export function resonanceStacks(owned: readonly string[], vow: DelveVow): number {
  return Math.floor(vowCount(owned, vow) / DELVE_RESONANCE_THRESHOLD);
}

/** The Resonance stacks the held Votives call for that the state does not hold
 * yet, one entry per missing stack (a Vow can appear more than once). */
export function missingResonance(owned: readonly string[], have: readonly DelveVow[]): DelveVow[] {
  const out: DelveVow[] = [];
  for (const vow of DELVE_VOWS) {
    const missing = resonanceStacks(owned, vow) - have.filter((v) => v === vow).length;
    for (let i = 0; i < missing; i++) out.push(vow);
  }
  return out;
}

/** Group held ids into stacks, first-picked order, with their counts. */
export function stackCounts<T extends string>(ids: readonly T[]): { id: T; count: number }[] {
  const out: { id: T; count: number }[] = [];
  for (const id of ids) {
    const at = out.find((s) => s.id === id);
    if (at) at.count += 1;
    else out.push({ id, count: 1 });
  }
  return out;
}

// ----- the fold -------------------------------------------------------------------------

type BoonSourceView = Pick<DelveBoonState, 'votives' | 'resonance' | 'omen' | 'curses'>;

/** Every effect source a boon state holds, in a stable order. */
function boonSources(
  b: BoonSourceView,
): { effect: DelveVotiveEffect; special?: DelveVotiveSpecial }[] {
  const out: { effect: DelveVotiveEffect; special?: DelveVotiveSpecial }[] = [];
  for (const id of b.votives) {
    const def = DELVE_VOTIVES[id];
    if (def) out.push(def);
  }
  for (const vow of b.resonance) out.push(DELVE_RESONANCES[vow]);
  if (b.omen && DELVE_OMENS[b.omen]) out.push(DELVE_OMENS[b.omen]);
  for (const combo of activeCombos(b.votives)) out.push(combo);
  for (const evolution of activeEvolutions(b.votives)) out.push(evolution);
  for (const id of b.curses ?? []) if (PACT_CURSES[id]) out.push(PACT_CURSES[id]);
  return out;
}

/** Sum the descent specials of a boon state, one copy at a time: most keys add,
 * the damage, cost, cooldown and crowd-control cuts multiply (so they can
 * never reach 100%). Candle grants are applied at pick time and only summed
 * here for the record. */
export function sumBoonSpecial(b: BoonSourceView): DelveVotiveSpecial {
  const sp: Record<string, number> = {};
  for (const src of boonSources(b)) {
    for (const [k, v] of Object.entries(src.special ?? {})) {
      if (typeof v !== 'number' || v === 0) continue;
      if (DELVE_VOTIVE_MULT_KEYS.has(k as keyof DelveVotiveSpecial)) {
        sp[k] = 1 - (1 - (sp[k] ?? 0)) * (1 - v);
      } else {
        sp[k] = (sp[k] ?? 0) + v;
      }
    }
  }
  return sp as DelveVotiveSpecial;
}

/** The stats and globals that depend on run state rather than on cards alone:
 * Luck (Charmed Wax), Votive movement speed (Untouchable Wax), Candles held
 * (Undying Ember), floors cleared (Second Skin) and Grace cards held (Grace
 * Ascendant). Folded on top of the cards; the rev bump on every change of that
 * state rebuilds the cache. */
function runStateMods(b: DelveBoonState): {
  stats: Record<string, number>;
  global: Record<string, number>;
} {
  const sp = b.special;
  const stats: Record<string, number> = {};
  const global: Record<string, number> = {};
  if (sp.critPer6Luck) stats.crit = Math.floor(descentLuck(b) / 6) * sp.critPer6Luck;
  if (sp.critDmgPerLuck) {
    const extra = descentLuck(b) * sp.critDmgPerLuck;
    global.critDmgPhysPct = extra;
    global.critDmgSpellPct = extra;
  }
  if (sp.dodgePerSpeed) stats.dodge = votiveStride(b) * sp.dodgePerSpeed;
  const fx = b.fx;
  let hp = 0;
  if (sp.perCandleHp && fx) hp += sp.perCandleHp * (fx.candles ?? 0);
  if (sp.perFloorHp && fx) hp += sp.perFloorHp * fx.floorsCleared;
  if (hp) stats.maxHpPct = hp;
  if (sp.perGraceHeal) {
    global.healPct = sp.perGraceHeal * vowCount(b.votives, 'grace');
  }
  return { stats, global };
}

/** True when the state holds anything that changes the player's modifiers. */
export function boonsTouchMods(b: BoonSourceView): boolean {
  return boonSources(b).some((src) => !!src.effect.stats || !!src.effect.global);
}

/** Globals that combine as cuts (1 - (1 - a)(1 - b)) instead of adding. */
const MULT_GLOBALS = new Set(['castPushbackReduction']);

/**
 * Fold the held effects onto a copy of the base modifiers. Only the flat `stats`
 * and `global` groups are touched; abilities, grants and procs are shared by
 * reference because no descent effect can change them. The base is never
 * mutated.
 */
export function foldDelveBoonMods(base: TalentModifiers, b: DelveBoonState): TalentModifiers {
  const stats = { ...base.stats } as Record<string, number>;
  const global = { ...base.global } as Record<string, number>;
  const add = (into: Record<string, number>, src: Record<string, unknown> | undefined): void => {
    for (const [k, v] of Object.entries(src ?? {})) {
      if (typeof v !== 'number') continue;
      into[k] = MULT_GLOBALS.has(k) ? 1 - (1 - (into[k] ?? 0)) * (1 - v) : (into[k] ?? 0) + v;
    }
  };
  for (const src of boonSources(b)) {
    add(stats, src.effect.stats as Record<string, unknown> | undefined);
    add(global, src.effect.global as Record<string, unknown> | undefined);
  }
  const live = runStateMods(b);
  add(stats, live.stats);
  add(global, live.global);
  return {
    ...base,
    stats: stats as TalentModifiers['stats'],
    global: global as TalentModifiers['global'],
  };
}

/** The modifiers the stat pass should read for a player holding these boons.
 * Cached on the state, keyed on the base's identity (every talent or gear
 * recompute replaces meta.talentMods with a fresh object) and the pick rev. */
export function delveBoonMods(base: TalentModifiers, b: DelveBoonState): TalentModifiers {
  const c = b.cache;
  if (c && c.base === base && c.rev === b.rev) return c.mods as TalentModifiers;
  const live = runStateMods(b);
  const touches =
    boonsTouchMods(b) || Object.keys(live.stats).length > 0 || Object.keys(live.global).length > 0;
  const mods = touches ? foldDelveBoonMods(base, b) : base;
  b.cache = { base, rev: b.rev, mods };
  return mods;
}
