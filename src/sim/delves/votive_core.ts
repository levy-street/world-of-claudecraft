// Pure Votive core (docs/prd/delves-roguelike.md section 5.3): the unlock ladder,
// the pick-one-of-three offer draw, and the fold of held Votives, Resonances and
// the Omen into a player's TalentModifiers. No SimContext, no shared Rng: every
// draw comes from a run-local stream seeded from the run seed, the player's join
// slot and their draw count, so a replay re-offers identical cards and drawing
// never perturbs the shared sim draw order.
//
// src/sim-pure: no DOM/Three, no Math.random/Date.now (tests/architecture.test.ts).

import { DESCENT_TUNING } from '../content/delves/escalation';
import {
  DELVE_OMENS,
  DELVE_RESONANCE_THRESHOLD,
  DELVE_RESONANCES,
  DELVE_VOTIVE_IDS,
  DELVE_VOTIVES,
  DELVE_VOWS,
  DESCENT_UNLOCKS,
  type DelveVotiveEffect,
  type DelveVotiveSpecial,
  type DescentUnlockId,
} from '../content/delves/votives';
import type { Role, TalentModifiers } from '../content/talents';
import { Rng } from '../rng';
import type { DelveBoonState, DelveVotiveTier, DelveVow, PlayerClass } from '../types';

const VOTIVE_SALT = 0x7e117e5;
const SHRINE_SALT = 0x5b21e7;
const TIER_ORDER: DelveVotiveTier[] = ['tallow', 'beeswax', 'hallowed'];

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

export interface VotiveDrawInput {
  seed: number;
  cls: PlayerClass;
  role: Role | null;
  tier: DelveVotiveTier;
  /** Votives already held. They stack, so they stay on offer; this only steers
   * the leading-Vow card. */
  owned: readonly string[];
  /** Cards this draw must not show (a Rekindle's previous cards). */
  exclude?: readonly string[];
  unlocks: readonly DescentUnlockId[];
}

/** True when the player may be offered this Votive at all (class, role, rung). */
export function votiveEligible(
  id: string,
  cls: PlayerClass,
  role: Role | null,
  unlocks: readonly DescentUnlockId[],
): boolean {
  const def = DELVE_VOTIVES[id];
  if (!def) return false;
  if (def.classes && !def.classes.includes(cls)) return false;
  if (def.roles && (!role || !def.roles.includes(role))) return false;
  if (def.requires && !unlocks.includes(def.requires)) return false;
  return true;
}

/** The Vow the player leans into: most Votives held, ties to the latest pick. */
export function leadingVow(owned: readonly string[]): DelveVow | null {
  const counts: Record<DelveVow, number> = { ember: 0, ward: 0, grace: 0 };
  let lead: DelveVow | null = null;
  for (const id of owned) {
    const vow = DELVE_VOTIVES[id]?.vow;
    if (!vow) continue;
    counts[vow] += 1;
    if (lead === null || counts[vow] >= counts[lead]) lead = vow;
  }
  return lead;
}

/**
 * Draw up to three distinct Votives for one offer. Votives stack without limit
 * (a second Keen Flame adds its effect again), so a held card can come back. Build coherence (the core of
 * a good boon system): once the player holds a Votive, one card is drawn from
 * their leading Vow when that Vow still has an eligible card, so a build can
 * actually reach its Resonance. The other cards come from the whole eligible
 * tier, so a pivot is always possible. A tier too thin to fill three cards tops
 * up from the next tier down, then up.
 */
export function drawVotiveChoices(input: VotiveDrawInput): string[] {
  const rng = new Rng(input.seed);
  const eligible = (tier: DelveVotiveTier): string[] =>
    DELVE_VOTIVE_IDS.filter(
      (id) =>
        DELVE_VOTIVES[id].tier === tier &&
        !(input.exclude ?? []).includes(id) &&
        votiveEligible(id, input.cls, input.role, input.unlocks),
    );
  let pool = eligible(input.tier);
  const tierAt = TIER_ORDER.indexOf(input.tier);
  for (const fallback of [TIER_ORDER[tierAt - 1], TIER_ORDER[tierAt + 1]]) {
    if (pool.length >= 3 || !fallback) continue;
    pool = pool.concat(eligible(fallback));
  }
  const picks: string[] = [];
  const take = (from: string[]): void => {
    const left = from.filter((id) => !picks.includes(id));
    if (left.length === 0) return;
    picks.push(left[rng.int(0, left.length - 1)]);
  };
  const lead = leadingVow(input.owned);
  if (lead) take(pool.filter((id) => DELVE_VOTIVES[id].vow === lead));
  while (picks.length < 3 && picks.length < pool.length) take(pool);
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

/** Vows the held Votives have brought to the Resonance threshold. */
export function resonantVows(owned: readonly string[]): DelveVow[] {
  return DELVE_VOWS.filter((vow) => resonanceStacks(owned, vow) > 0);
}

/** Resonance stacks a Vow has earned: one per DELVE_RESONANCE_THRESHOLD held
 * Votives of that Vow (stacked copies count), without limit. */
export function resonanceStacks(owned: readonly string[], vow: DelveVow): number {
  const held = owned.filter((id) => DELVE_VOTIVES[id]?.vow === vow).length;
  return Math.floor(held / DELVE_RESONANCE_THRESHOLD);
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

/** Every effect source a boon state holds, in a stable order. */
function boonSources(
  b: Pick<DelveBoonState, 'votives' | 'resonance' | 'omen'>,
): { effect: DelveVotiveEffect; special?: DelveVotiveSpecial }[] {
  const out: { effect: DelveVotiveEffect; special?: DelveVotiveSpecial }[] = [];
  for (const id of b.votives) {
    const def = DELVE_VOTIVES[id];
    if (def) out.push(def);
  }
  for (const vow of b.resonance) out.push(DELVE_RESONANCES[vow]);
  if (b.omen && DELVE_OMENS[b.omen]) out.push(DELVE_OMENS[b.omen]);
  return out;
}

/** Sum the descent specials of a boon state (candle grants are applied at pick
 * time, not summed here). */
export function sumBoonSpecial(
  b: Pick<DelveBoonState, 'votives' | 'resonance' | 'omen'>,
): DelveVotiveSpecial {
  const sp: DelveVotiveSpecial = {};
  for (const src of boonSources(b)) {
    const s = src.special;
    if (!s) continue;
    if (s.leechPct) sp.leechPct = (sp.leechPct ?? 0) + s.leechPct;
    if (s.floorHealPct) sp.floorHealPct = (sp.floorHealPct ?? 0) + s.floorHealPct;
    if (s.fullRespawn) sp.fullRespawn = true;
    if (s.finishMarks) sp.finishMarks = (sp.finishMarks ?? 0) + s.finishMarks;
    if (s.finishCopperPct) sp.finishCopperPct = (sp.finishCopperPct ?? 0) + s.finishCopperPct;
    if (s.finishXpPct) sp.finishXpPct = (sp.finishXpPct ?? 0) + s.finishXpPct;
  }
  return sp;
}

/** True when the state holds anything that changes the player's modifiers. */
export function boonsTouchMods(b: Pick<DelveBoonState, 'votives' | 'resonance' | 'omen'>): boolean {
  return boonSources(b).some((src) => !!src.effect.stats || !!src.effect.global);
}

/**
 * Fold the held effects onto a copy of the base modifiers. Only the flat `stats`
 * and `global` groups are touched, additively; abilities, grants and procs are
 * shared by reference because no descent effect can change them. The base is
 * never mutated.
 */
export function foldDelveBoonMods(
  base: TalentModifiers,
  b: Pick<DelveBoonState, 'votives' | 'resonance' | 'omen'>,
): TalentModifiers {
  const stats = { ...base.stats } as Record<string, number>;
  const global = { ...base.global } as Record<string, number>;
  for (const src of boonSources(b)) {
    for (const [k, v] of Object.entries(src.effect.stats ?? {})) {
      if (typeof v === 'number') stats[k] = (stats[k] ?? 0) + v;
    }
    for (const [k, v] of Object.entries(src.effect.global ?? {})) {
      if (typeof v === 'number') global[k] = (global[k] ?? 0) + v;
    }
  }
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
  const mods = boonsTouchMods(b) ? foldDelveBoonMods(base, b) : base;
  b.cache = { base, rev: b.rev, mods };
  return mods;
}
