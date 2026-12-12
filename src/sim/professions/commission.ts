// Commissions and the Maker's Bond (Professions 2.0, issue #2207).
//
// An opt-in commission craft arms its output with the bind-on-trade
// primitive (ItemInstancePayload.bindOnTrade; boundTo IS the lock, stamped by
// trade.ts grantOffer on first trade), so a piece made FOR someone binds to
// its recipient the moment it changes hands and the existing trade gate
// refuses to pass it on. This module owns the two facts that make a
// commission a commission, plus the master unbind service that clears the
// bond for gold:
//
// - Eligibility: the 2026-07-20 maintainer ruling scopes the opt-in to
//   EQUIPMENT ONLY (weapon, armor, held_offhand: the kinds that already carry
//   instances), excluding soulbound equipment that cannot be delivered. The
//   craft resolver consults isCommissionEligible and silently ignores the
//   flag for ineligible output, so a tampered command can never arm
//   a potion (server authority: the flag is a boolean, the marker is minted
//   server-side).
// - The unbind fee: tier-scaled on the training-fee family by the item DEF's
//   quality (the same DEF-quality doctrine the masterwork discovery ruling
//   settled): uncommon 2500, rare 10000, epic 40000 copper, clamped to the
//   last entry above (legendary pays the epic fee) and to the first below
//   (a commissioned common piece pays the uncommon fee; the ruling's ladder
//   starts at uncommon, and a free unbind would leak the sink).
//
// Unbinding clears boundTo ONLY. The bindOnTrade arm stays on the payload,
// so an unbound commission piece re-binds to whoever receives it next (the
// bond is provenance, not a one-shot flag), and every other marker (signer,
// rolled.masterwork, enchant, charges) survives untouched. NPCs only sink
// gold: the fee buys a field clear, never a stat or item change.
//
// This module is `src/sim`-pure (src/sim/CLAUDE.md): no DOM/render/ui/game/
// net imports, no randomness at all (commissions draw nothing), no Sim
// import (PlayerMeta arrives type-only, the crafting.ts/training.ts idiom).

import { bagPools, countFit } from '../bags';
import { ITEMS } from '../data';
import { recordTrackedChange } from '../item_tracking';
import { RIFTFORGED_BAND_ITEM_ID } from '../rift/riftforged_band';
import type { PlayerMeta } from '../sim';
import type { SimContext } from '../sim_context';
import {
  cloneItemInstancePayload,
  type ItemDef,
  type ItemInstancePayload,
  type StationDef,
} from '../types';
import { MASTERWORK_QUALITY_LADDER } from './masterwork';
import { isAtAnyStation } from './stations';

/** The opt-in item classes (2026-07-20 maintainer ruling: equipment only),
 *  as a kind-level predicate so presentation code holding only a kind (the
 *  tooltip module) shares the ONE rule. */
export function isCommissionEligibleKind(kind: ItemDef['kind'] | undefined): boolean {
  return kind === 'weapon' || kind === 'armor' || kind === 'held_offhand';
}

/** The def-level form of the opt-in rule. Soulbound equipment is owner-only,
 *  not a deliverable commission, and the Riftforged Band is bound by design
 *  (one per character), so the Maker's Bond never offers it. Everything
 *  ineligible ignores the flag at craft time. */
export function isCommissionEligible(def: ItemDef | undefined): boolean {
  return (
    !!def &&
    !def.soulbound &&
    def.id !== RIFTFORGED_BAND_ITEM_ID &&
    isCommissionEligibleKind(def.kind)
  );
}

// The unbind fee ladder, in copper, indexed from the uncommon rung of
// MASTERWORK_QUALITY_LADDER (uncommon / rare / epic). Clamp-to-last above
// (the ruling's wording), clamp-to-first below (see the header rationale).
export const UNBIND_FEE_BY_QUALITY_TIER: readonly number[] = Object.freeze([2500, 10000, 40000]);

/** The unbind fee for one item def, in copper: DEF quality only ('poor' and
 *  absent normalize to 'common', the defOutputQuality convention; a legacy
 *  rolled.quality payload never moves the fee, matching the masterwork
 *  discovery-deed DEF-quality ruling). */
export function unbindFeeFor(def: ItemDef): number {
  const quality = def.quality === undefined || def.quality === 'poor' ? 'common' : def.quality;
  const ladderIdx = (MASTERWORK_QUALITY_LADDER as readonly string[]).indexOf(quality);
  const feeIdx = Math.min(Math.max(ladderIdx - 1, 0), UNBIND_FEE_BY_QUALITY_TIER.length - 1);
  return UNBIND_FEE_BY_QUALITY_TIER[feeIdx];
}

// Stable deny reasons, not player-facing prose (the client renders localized
// copy off the code; see the unbindResult SimEvent in ../types.ts).
export type UnbindDenyReason =
  | 'unbind_not_eligible'
  | 'unbind_not_bound'
  // Masterwrought phase 12: the bound copy is on the Perfecting track or
  // Perfected (masterwrought R2 binds a piece the moment Perfecting begins,
  // and that bind is not the fee-reversible Maker's Bond even though it
  // rides the same boundTo lock).
  | 'unbind_perfecting'
  | 'unbind_out_of_range'
  | 'unbind_no_space'
  | 'unbind_cannot_afford';

/** A copy carrying permanent collection binding, mid-track progress, or
 *  Perfected status. Says nothing about boundTo by itself (a
 *  head-started craft carries `perfecting: 1` unbound); every caller checks
 *  the bind first. Shared by the resolver's serviceable-copy walk and the
 *  unbind window's row predicate (src/ui/hud/vendor/unbind_view.ts), so the
 *  listed rows and the resolver skip the same copies. */
export function isPerfectingBound(instance: ItemInstancePayload | undefined): boolean {
  return (
    instance?.perfectingBound === true ||
    instance?.perfecting !== undefined ||
    instance?.perfected === true
  );
}

export interface UnbindResult {
  ok: boolean;
  itemId: string;
  // Present only when !ok, and absent entirely for a malformed/unknown item
  // id (a silent deny: nothing to render a reason against).
  reason?: UnbindDenyReason;
  // The fee this unbind costs (copper): charged exactly once, only on ok.
  // Carried on denials too (0 for an unknown id) so a UI probe can price an
  // unbind it cannot yet perform.
  fee: number;
}

/** The first (lowest bag index) inventory slot holding a bound copy of
 *  `itemId` that the service can clear, or -1. Deterministic selection: when
 *  several bound copies of the same item exist, the earliest slot is always
 *  the one unbound. A Perfecting-bound copy (Masterwrought phase 12,
 *  isPerfectingBound) is SKIPPED, never picked: its bind is not serviceable,
 *  so an ordinary Maker's Bond copy of the same id behind it still unbinds
 *  (the unbind window omits the Perfecting copies and lists that one). */
function firstBoundSlotIndex(meta: PlayerMeta, itemId: string): number {
  const inventory = meta.inventory ?? [];
  for (let i = 0; i < inventory.length; i++) {
    const slot = inventory[i];
    if (
      slot.itemId === itemId &&
      slot.instance?.boundTo !== undefined &&
      !isPerfectingBound(slot.instance)
    ) {
      return i;
    }
  }
  return -1;
}

/** Whether the player holds ANY bound copy of `itemId` carrying the
 *  Perfecting fields: with no serviceable bound copy, this splits the
 *  unbind_perfecting refusal from unbind_not_bound. */
function holdsPerfectingBoundCopy(meta: PlayerMeta, itemId: string): boolean {
  return (meta.inventory ?? []).some(
    (slot) =>
      slot.itemId === itemId &&
      slot.instance?.boundTo !== undefined &&
      isPerfectingBound(slot.instance),
  );
}

/**
 * Pure validation of one unbind attempt: no side effect ever (the caller
 * charges/clears/emits on ok). The deny ORDER is load-bearing for replay
 * safety (a duplicate command must resolve unbind_not_bound before the
 * affordability arm can fire, so it never re-charges; the resolveTrain
 * deny-order doctrine):
 * 1. unknown itemId: ok:false with NO reason (silent malformed input);
 * 2. def not an opt-in equipment kind (isCommissionEligible; a bound
 *    disenchant reagent is deliberately NOT serviceable): unbind_not_eligible;
 * 3. no bound copy of itemId held (boundTo presence is the lock, its value
 *    is never compared: entity ids are not stable cross-session identities):
 *    unbind_not_bound;
 * 3b. no SERVICEABLE bound copy, but a bound copy carrying the Perfecting
 *    track (`perfecting`) or the Perfected stamp is held (Masterwrought phase
 *    12, professions/perfecting.ts): unbind_perfecting. masterwrought R2 binds
 *    a piece the moment Perfecting begins, and once the copy carries any
 *    progress that bind holds for good: a fee-reversible unbind would let a
 *    Perfected copy (its R5 bonus merged into rolled.stats) re-enter trade
 *    and the market, handing another character above-raid power without
 *    spending the Maker's Embers that pace the stage (qr-12-CADENCE). A copy
 *    from the original non-collection roster bound by a FAILED first attempt
 *    carries no marker (rank 0, no R5 bonus)
 *    and is byte-identical to an ordinary Maker's Bond, so this rung does not
 *    see it and the service clears it for the fee: the recorded rank-0 shape
 *    (pinned in tests/professions_commissions.test.ts). New collection copies
 *    retain perfectingBound even at rank zero, including after an exchange.
 *    firstBoundSlotIndex never picks a marker-carrying copy, so an ordinary
 *    Maker's Bond copy of the same id beside it still unbinds (the window
 *    lists exactly that copy); the refusal fires only when EVERY bound copy
 *    of the id is Perfecting-bound. Sharing rung 3's
 *    position keeps a duplicate command charge-free, and it sits before the
 *    range and fee arms so the refusal never depends on where the player
 *    stands;
 * 4. not within STATION_RADIUS of ANY static station (stations.ts
 *    isAtAnyStation; every station master offers the service, and a mobile
 *    station NEVER satisfies it, the training precedent): unbind_out_of_range;
 * 5. the bound slot holds several copies and the unbound copy the split arm
 *    peels off (unbindItem below) cannot fit anywhere (#2350: the split
 *    re-grants through the uncapped hub, so the boundary owns the check;
 *    modeled with the exact freed payload so an unbound armed stack with
 *    room still counts, and never checked for the count-1 in-place clear,
 *    which needs no room): unbind_no_space;
 * 6. fee unaffordable (meta.copper below unbindFeeFor): unbind_cannot_afford;
 * 7. otherwise ok, with the fee to charge.
 */
export function resolveUnbind(
  stations: readonly StationDef[],
  meta: PlayerMeta | undefined,
  pos: { x: number; z: number } | undefined,
  itemId: string,
): UnbindResult {
  const def = ITEMS[itemId];
  if (!def) return { ok: false, itemId, fee: 0 };
  const fee = unbindFeeFor(def);
  // The Riftforged Band is bound by design (one per character), and a load
  // re-binds it anyway: unbinding it would only waste the fee.
  if (!isCommissionEligible(def) || itemId === RIFTFORGED_BAND_ITEM_ID) {
    return { ok: false, itemId, reason: 'unbind_not_eligible', fee };
  }
  const boundIdx = meta ? firstBoundSlotIndex(meta, itemId) : -1;
  if (!meta || boundIdx === -1) {
    // No serviceable bound copy: the refusal names the Perfecting bind when
    // that is the only bind held, else plain not_bound.
    return {
      ok: false,
      itemId,
      reason:
        meta && holdsPerfectingBoundCopy(meta, itemId) ? 'unbind_perfecting' : 'unbind_not_bound',
      fee,
    };
  }
  if (!pos || !isAtAnyStation(stations, pos)) {
    return { ok: false, itemId, reason: 'unbind_out_of_range', fee };
  }
  const boundSlot = meta.inventory[boundIdx];
  if (boundSlot.count > 1 && boundSlot.instance) {
    const scratch = meta.inventory.map((s) => ({ ...s }));
    scratch[boundIdx] = { ...scratch[boundIdx], count: scratch[boundIdx].count - 1 };
    const freed = cloneItemInstancePayload(boundSlot.instance);
    delete freed.boundTo;
    if (countFit(scratch, bagPools(meta.bags), itemId, 1, freed) < 1) {
      return { ok: false, itemId, reason: 'unbind_no_space', fee };
    }
  }
  if (meta.copper < fee) {
    return { ok: false, itemId, reason: 'unbind_cannot_afford', fee };
  }
  return { ok: true, itemId, fee };
}

/**
 * Command entry point (the crafting.ts craftItem shape): resolves the
 * caller's own player entity, validates via resolveUnbind, and on ok charges
 * the fee exactly once and clears boundTo on EXACTLY ONE copy (the earliest
 * bound slot). A bound stack holding several byte-equal copies (identical-
 * payload stacking) is split, never blanket-cleared: one copy is
 * peeled off and re-granted through ctx.addItemInstance with the bond
 * removed (so it merges with any existing unbound armed stack), and the
 * remaining copies stay bound at full price each. A single-copy slot is
 * cleared in place (the grantOffer in-place-stamp precedent: slot payloads
 * are never aliased across slots). No other payload field is touched.
 * Runs on the deterministic tick the wire command arrives on, never off-tick.
 */
export function unbindItem(ctx: SimContext, itemId: string, pid?: number): UnbindResult {
  const r = ctx.resolve(pid);
  if (!r) return { ok: false, itemId, fee: 0 };
  const meta = r.meta;
  const result = resolveUnbind(ctx.stationPlacements, meta, r.e.pos, itemId);
  if (!result.ok) return result;
  const slotIdx = firstBoundSlotIndex(meta, itemId);
  const slot = meta.inventory[slotIdx];
  const instance = slot?.instance;
  // Unreachable: the resolver found a bound slot on this same meta within the
  // same synchronous call. Guarded BEFORE the charge below so that, were a
  // future refactor ever to let the resolver and the mutation diverge, the
  // failure mode is a no-op, never a fee charged with nothing cleared.
  if (instance === undefined) return result;
  meta.copper -= result.fee;
  if (slot.count === 1) {
    delete instance.boundTo;
    // The item ledger's lineage row (item_tracking.ts): the bond came off in
    // place and the copy keeps its guid, so it records a `modify`. Draw-free;
    // an untracked copy records nothing. (A tracked def is one per slot, so
    // the split arm below never holds one.)
    recordTrackedChange(ctx, meta, itemId, instance, 'modify', 'unbind');
  } else {
    slot.count -= 1;
    const freed = cloneItemInstancePayload(instance);
    delete freed.boundTo;
    // silent + callerLogs (#2430, #2458). This peel is an internal stack
    // split, not an acquisition: the player already held every copy, so the
    // hub's "You receive:" line here was the same falsehood the apply-enchant
    // re-mint printed, stacked on top of the unbindResult line the client
    // already logs (hudChrome.unbind.unbound, documented there as the ONE
    // success surface: no toast, no sound cue). `silent` stands the hub's
    // generic ding down for the same reason the line goes: the single-copy arm
    // above clears boundTo in place and never reaches the hub at all, so
    // leaving the cue on made ONE action sound different purely by how many
    // byte-equal copies happened to share a slot. Unbind owning the cue means
    // owning it as SILENCE (the trainResult single-surface rule), not as a cue
    // of its own.
    // movement: an internal stack split of copies the player already held (the
    // same fact silent + callerLogs encode), so it never counts as an obtain.
    ctx.addItemInstance(itemId, freed, meta.entityId, 1, {
      silent: true,
      callerLogs: true,
      movement: true,
    });
  }
  return result;
}
