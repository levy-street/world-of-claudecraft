// The synchronous host coordinator for one guild-bank mutation. This is the
// only place that pairs a live book mutation with its pre-reserved ledger
// evidence and escrow replay sidecar. The staged command is committed with the
// character and book by their later fenced save as one transaction. This
// module stays independent of GameServer: the host supplies the narrow Sim
// reads, lifecycle predicates, notices, scheduling, and fixed-cardinality
// observability sinks it owns.

import { type GuildBankOpDelta, guildBankRungsBought } from '../src/sim/guild_bank';
import { guildBankOpRight } from '../src/sim/guild_bank_op_rights';
import { guildBankViewerCan } from '../src/sim/guild_bank_rights';
import { type GuildVaultSnapshot, guildVaultSnapshot } from '../src/sim/guild_vault';
import type { SimContext } from '../src/sim/sim_context';
import type { InvSlot } from '../src/sim/types';
import type { GuildBankInfo } from '../src/world_api';
import { buildGuildBankLedgerRows, diffGuildBankOp, type GuildBankLedgerOp } from './bank_ledger';
import type { BankLedgerAdmission } from './bank_ledger_admission';
import {
  type CounterpartyActor,
  type CounterpartyMovement,
  counterpartyIdle,
  counterpartyMovement,
  counterpartyOrphan,
  counterpartyOrphanEvidence,
  counterpartySnapshot,
  stampCounterpartyDeltas,
} from './guild_bank_counterparty';
import {
  type GuildBankOpRequest,
  type GuildBookDependency,
  guildBankUnsettledRefusal,
  isGuildBankGatedOp,
  type UnsettledGuildBook,
} from './guild_bank_settle_gate';
import { diffGuildVault } from './guild_vault_ledger';

export type GuildBankOpTarget =
  | { readonly pid: number }
  | { readonly guildId: number; readonly actorAccountId: number };

export interface GuildBankOpSessionPort {
  readonly characterId: number;
  readonly accountId: number;
  readonly bankLedgerJournal: {
    readonly admission: BankLedgerAdmission;
  };
  readonly unflushedGuildBankOps: Map<number, GuildBankOpDelta[]>;
}

export interface GuildBankOpSimPort {
  /** The live books, for the vault snapshots GuildBankInfo does not carry. */
  readonly ctx: Pick<SimContext, 'guildBanks'>;
  meta(pid: number):
    | {
        readonly copper: number;
        readonly inventory: readonly InvSlot[];
        readonly guildMembership?: { readonly guildId: number } | null;
      }
    | null
    | undefined;
  guildBankInfoFor(pid: number): GuildBankInfo | null;
  guildBankInfoForGuild(guildId: number): GuildBankInfo | null;
}

export interface GuildBankOpHostPort {
  readonly sim: GuildBankOpSimPort;
  readonly guildBankDeleteInFlight: (guildId: number) => boolean;
  readonly sendPlayerNotice: (text: string) => void;
  readonly bankLedgerNeedsSave: () => boolean;
  readonly scheduleBankLedgerHighWaterSave: () => void;
  readonly markGuildBankDirty: (guildId: number) => void;
  /** Every OTHER live session's unflushed work on this guild's book,
   *  aggregated for the unsettled gate (server/guild_bank_settle_gate.ts). */
  readonly unsettledGuildBook: (guildId: number) => UnsettledGuildBook;
  /** Flush the holders whose work FEEDS the refused dependency, so a refused
   *  op's retry lands a round trip later rather than an autosave later. */
  readonly flushUnsettledGuildBook: (guildId: number, dependency: GuildBookDependency) => void;
  readonly recordGuildBankIncident: (kind: 'counterparty_orphan' | 'unsettled_refused') => void;
  readonly logError: (message: string) => void;
  /** Tell the guild that gold moved. Fired ONCE per committed player gold op
   *  with the positive magnitude the treasury moved by; never for item ops,
   *  operator purges, refusals, or no-op diffs (those stage nothing, so there
   *  is nothing to announce). The host fans it out to online members
   *  (server/guild_bank_gold_notice.ts). */
  readonly notifyGuildGoldMovement: (
    guildId: number,
    op: 'deposit_gold' | 'withdraw_gold',
    copper: number,
  ) => void;
}

/**
 * Run one guild-bank operation inside its pre-mutation admission and
 * before/after evidence bracket.
 *
 * Player targets derive both guild authority and counterparty state from the
 * live Sim. Operator targets name the guild and operator account explicitly;
 * their session is only the fenced character-save carrier.
 */
export function runGuildBankOp(
  host: GuildBankOpHostPort,
  session: GuildBankOpSessionPort,
  target: GuildBankOpTarget,
  op: GuildBankLedgerOp,
  run: () => void,
  // The op's inputs: read by the unsettled gate, and `kinds` by the reservation.
  request: GuildBankOpRequest = {},
): void {
  const playerTarget = 'pid' in target;
  const actingGuildId = playerTarget
    ? host.sim.meta(target.pid)?.guildMembership?.guildId
    : target.guildId;
  if (actingGuildId !== undefined && host.guildBankDeleteInFlight(actingGuildId)) {
    if (playerTarget) {
      host.sendPlayerNotice('The guild bank is closing. Try again in a moment.');
    }
    return;
  }

  // The unsettled gate (server/guild_bank_settle_gate.ts): a withdraw, a gold
  // withdraw, or a rung purchase that would consume value another session has
  // not made durable yet is refused BEFORE admission (nothing mutates, nothing
  // is reserved, no row and no mark), and the holders feeding that dependency
  // are flushed so the retry lands a round trip later. Player targets only:
  // the operator purge removes a dormant copy, which can only be durable.
  // AUTHORITY FIRST: guildBankInfoFor hands every guild member a view, and the
  // sim refuses an op whose right the member lacks. Such a request never
  // reaches the gate, so nobody can buy an incident or force a holder flush
  // with an op they may not run (the exact right, not "may do something"). The
  // notice is English on the wire, re-localized by the client matcher
  // (src/ui/server_i18n.ts guild.bankSettling).
  if (playerTarget && actingGuildId !== undefined && isGuildBankGatedOp(op)) {
    const live = host.sim.guildBankInfoFor(target.pid);
    const right = guildBankOpRight(op, live?.slots[request.slot ?? -1]?.itemId);
    const refusal =
      live === null || right === null || !guildBankViewerCan(live, right)
        ? null
        : guildBankUnsettledRefusal(
            op,
            request,
            live,
            host.unsettledGuildBook(actingGuildId),
            guildVaultSnapshot(host.sim.ctx, actingGuildId),
          );
    if (refusal !== null) {
      host.recordGuildBankIncident('unsettled_refused');
      host.sendPlayerNotice(
        'The guild bank is still saving a recent change. Try again in a moment.',
      );
      host.flushUnsettledGuildBook(actingGuildId, refusal);
      return;
    }
  }

  // One movement row plus one anomaly row; a deposit may split each material it
  // moves between the vault and the slots, which is two per material.
  const kinds = Math.max(1, request.kinds ?? 1);
  const maxRows = op === 'deposit' ? 2 * kinds + 1 : 2;
  const reservation = session.bankLedgerJournal.admission.tryReserve(maxRows, 2 * kinds, 'guild');
  if (!reservation) {
    if (playerTarget) host.sendPlayerNotice('You are busy. Try again in a moment.');
    return;
  }

  const readBook = (): GuildBankInfo | null =>
    playerTarget
      ? host.sim.guildBankInfoFor(target.pid)
      : host.sim.guildBankInfoForGuild(target.guildId);
  const readVault = (): GuildVaultSnapshot | null =>
    actingGuildId === undefined ? null : guildVaultSnapshot(host.sim.ctx, actingGuildId);
  const readCounterparty = () => {
    if (!playerTarget) return null;
    const meta = host.sim.meta(target.pid);
    const actor: CounterpartyActor | null = meta
      ? { copper: meta.copper, inventory: meta.inventory }
      : null;
    return counterpartySnapshot(actor);
  };

  let before: GuildBankInfo | null;
  let vaultBefore: GuildVaultSnapshot | null;
  let actorBefore: ReturnType<typeof readCounterparty>;
  try {
    before = readBook();
    vaultBefore = readVault();
    actorBefore = readCounterparty();
  } catch (error) {
    reservation.cancel();
    throw error;
  }

  try {
    run();
  } catch (error) {
    reservation.failAfterMutation(error);
    throw error;
  }

  let after: GuildBankInfo | null;
  try {
    after = readBook();
  } catch (error) {
    reservation.failAfterMutation(error);
    throw error;
  }

  try {
    const movement = counterpartyMovement(actorBefore, readCounterparty());
    const effectiveOp: GuildBankLedgerOp =
      op === 'buy_slots' && before !== null && guildBankRungsBought(before.purchasedSlots) === 0
        ? 'open_bank'
        : op;
    // Vault first: the order the sim filled the two stores in.
    const deltas = [
      ...diffGuildVault(effectiveOp, before, after, vaultBefore, readVault()),
      ...diffGuildBankOp(effectiveOp, before, after),
    ];
    const guildId = playerTarget
      ? host.sim.meta(target.pid)?.guildMembership?.guildId
      : target.guildId;
    const who = playerTarget
      ? session
      : { characterId: session.characterId, accountId: target.actorAccountId };

    const orphanRows = (unaccounted: CounterpartyMovement) => {
      if (guildId === undefined || counterpartyIdle(unaccounted)) return [];
      const orphan = counterpartyOrphan(unaccounted);
      if (!orphan) return [];
      host.recordGuildBankIncident('counterparty_orphan');
      host.logError(
        `guild bank counterparty orphan on ${effectiveOp} for guild ${guildId} (character ${session.characterId}): the acting character's purse/bags moved value no ledger row accounts for (copper ${orphan.copperDelta}${orphan.itemId ? `, ${orphan.count} x ${orphan.itemId}` : ''})`,
      );
      return buildGuildBankLedgerRows('counterparty_orphan', who, guildId, [
        {
          itemId: orphan.itemId,
          count: orphan.count,
          instance: counterpartyOrphanEvidence(effectiveOp, unaccounted),
          copperDelta: 0,
          purchasedSlotsBefore: after?.purchasedSlots ?? before?.purchasedSlots ?? 0,
          purchasedSlotsAfter: after?.purchasedSlots ?? before?.purchasedSlots ?? 0,
          counterpartyCopperDelta: orphan.copperDelta,
          counterpartyCount: orphan.count ?? 0,
        },
      ]);
    };

    if (deltas.length === 0) {
      const rows = orphanRows(movement);
      if (rows.length > 0) reservation.commit(rows);
      else reservation.cancel();
      if (host.bankLedgerNeedsSave()) host.scheduleBankLedgerHighWaterSave();
      return;
    }

    if (guildId === undefined) {
      reservation.failAfterMutation(new Error('guild bank mutation lost its guild identity'));
      return;
    }

    const unaccounted = stampCounterpartyDeltas(deltas, movement);
    const guildDeltas: GuildBankOpDelta[] = deltas.map((delta) => ({
      op: delta.op ?? effectiveOp,
      itemId: delta.itemId,
      count: delta.count,
      instance: (delta.instance ?? null) as GuildBankOpDelta['instance'],
      craftedRecipeId: delta.craftedRecipeId ?? null,
      copperDelta: delta.copperDelta,
      purchasedSlotsBefore: delta.purchasedSlotsBefore ?? 0,
      purchasedSlotsAfter: delta.purchasedSlotsAfter,
      // The exact per-source legs the differ read off the book. Threaded, not
      // recomputed: the sidecar's whole point is that the replay moves the units
      // this command really moved, and dropping the field here would silently
      // demote every material move back to a legacy whole-stack projection.
      materialSources: delta.materialSources ?? null,
      // The socket ops' compare-and-swap witness (src/sim/guild_bank_socket_replay.ts).
      // Spread, never an explicit undefined, so every non-socket delta keeps
      // exactly the keys it had before sockets existed.
      ...(typeof delta.socketIndex === 'number' ? { socketIndex: delta.socketIndex } : {}),
      ...(typeof delta.vaultRung === 'number' ? { vaultRung: delta.vaultRung } : {}),
    }));

    host.markGuildBankDirty(guildId);
    const log = session.unflushedGuildBankOps.get(guildId) ?? [];
    log.push(...guildDeltas);
    session.unflushedGuildBankOps.set(guildId, log);
    const rows = [
      ...buildGuildBankLedgerRows(effectiveOp, who, guildId, deltas),
      ...orphanRows(unaccounted),
    ];
    // Operator targets declare their staff attribution on the effect so the
    // outbox owner check validates rows against the PASSED actor, never
    // against the rows' own self-consistent accountId.
    reservation.commit(rows, {
      guildId,
      deltas: guildDeltas,
      ...(playerTarget ? {} : { actorAccountId: target.actorAccountId }),
    });
    if (host.bankLedgerNeedsSave()) host.scheduleBankLedgerHighWaterSave();
    // The notice rides the SAME success signal as the ledger row (a non-empty
    // book diff that committed), so a refused withdraw can never announce
    // itself and a committed one can never stay quiet.
    if (playerTarget && (effectiveOp === 'deposit_gold' || effectiveOp === 'withdraw_gold')) {
      const moved = guildDeltas.reduce((sum, d) => sum + Math.abs(d.copperDelta), 0);
      if (moved > 0) host.notifyGuildGoldMovement(guildId, effectiveOp, moved);
    }
  } catch (error) {
    reservation.failAfterMutation(error);
    throw error;
  }
}
