// Draining the World Market's changed sellers into a save, and putting them
// back when that save does not land. Both writers use it: the 30 s autosave
// (GameServer.saveMarket) and the leave flush, which carries the market in the
// character's own fenced transaction (saveCharacterAndMarketState).
//
// A drained seller is gone from the dirty set, and nothing re-dirties a seller
// nobody touches again. So a failed write that did not put its keys back would
// lose that seller's change for good at the next restart (the same rule as
// mail_partition_rearm.ts).
import type { MarketPartitionSave } from '../src/sim/market_partitions';
import { saveMarketState } from './db';

export interface MarketPartitionSource {
  takeDirtyPartitions(): MarketPartitionSave;
  markPartitionsDirty(sellerKeys: readonly string[]): void;
}

export interface MarketDrain {
  take(): MarketPartitionSave;
  /** Put back whatever take() drained. Safe before take(), and when repeated. */
  rearm(): void;
}

export function marketDrain(market: MarketPartitionSource): MarketDrain {
  let taken: string[] = [];
  return {
    take() {
      const save = market.takeDirtyPartitions();
      taken = save.partitions.map((p) => p.sellerKey);
      return save;
    },
    rearm() {
      market.markPartitionsDirty(taken);
    },
  };
}

/** Run one queued write and put its drain back unless it landed: a throw, or a
 *  lease fence miss (false). Call it INSIDE the queued write. The serial writer
 *  starts the next write before the failed one's caller hears about it, so a
 *  rearm in the caller's catch comes too late: the next save would commit
 *  without those sellers, and at shutdown there is no save after that. */
export async function rearmUnlessLanded<T>(write: () => Promise<T>, rearm: () => void): Promise<T> {
  let landed = false;
  try {
    const result = await write();
    landed = result !== false;
    return result;
  } finally {
    if (!landed) rearm();
  }
}

/** The autosave. Drains INSIDE the queued write, so a leave flush queued ahead
 *  of it keeps the sellers its own transaction needs. A failure is logged and
 *  retried by the next save. */
export async function writeDirtyMarketPartitions<Context = unknown>(
  market: MarketPartitionSource,
  enqueueWrite: <T>(write: () => Promise<T>, context?: Context) => Promise<T>,
  context?: Context,
): Promise<void> {
  const drain = marketDrain(market);
  try {
    await enqueueWrite(
      () => rearmUnlessLanded(() => saveMarketState(drain.take()), drain.rearm),
      context,
    );
  } catch (err) {
    console.error('failed to save world market:', err);
  }
}
