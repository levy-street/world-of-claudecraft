// Skip-when-unchanged gate for the World Market's periodic whole-book save.
//
// The 30 s autosave (server/game.ts flushPeriodicSaves -> saveMarket) used to
// re-serialize and re-write the WHOLE book every time, changed or not. Measured
// by scripts/market_autosave_bench.ts, a 60k-listing book is a ~14 MB JSONB blob
// that costs ~80 ms of main-thread serialize + stringify per write (more than a
// whole 50 ms tick) before Postgres rewrites and WAL-logs all of it. Most of
// those writes on a quiet realm carried nothing new.
//
// The gate reads Market.saveRev, a revision every player- or host-driven
// saved-state mutation advances (src/sim/market.ts; one pin per mutating verb
// in tests/market_save_rev.test.ts), and lets the AUTOSAVE skip while it holds
// still since the last successful write.
//
// THE CLOCK, and why there is a forced-write floor. A listing is saved as
// `secondsLeft` (expiresAt minus the sim clock) and an order the same way,
// because sim.time resets each boot. Those values change every second without
// any mutation, so a skipped save is not byte-identical to the one it skipped:
// after a crash, every listing restores with the time it had at the last real
// write, that is, slightly MORE time left than it should. Expiry is treated the
// same way on purpose (Market.bumpBookByClock): it is a pure function of the
// saved state and the clock, so a save from before an expiry restores the row
// live with its last-written secondsLeft (still buyable or fillable for at most
// the bound below), then the sweep expires it again into the same collection.
// Counting expiry as a change would keep a big book permanently due (a 60k book
// expires about ten rows per 30 s window), which is the case this gate exists
// for. Left unbounded the drift is the length of the quiet spell, which on an
// empty overnight realm could be hours, so the gate forces a write once
// MARKET_FORCED_SAVE_SECONDS (10 minutes) of sim time has passed since the last
// one. It fires on the first autosave past that mark, so the bound is about ten
// and a half minutes plus the crash window the 30 s cadence always had: on a 48
// hour listing (and an order's week) that is small, while a quiet book drops
// from 120 writes an hour to 6.
//
// SCOPE. Only the autosave consults `due()` (through `ifDue`). Every other market write (shutdown,
// rekey, purge, the admin paths) stays unconditional, and the leave path's
// combined character+market transaction does not go through here at all. All
// writes that DO go through GameServer.saveMarket call `track`, so a rekey save
// also counts as the latest write and the next quiet autosave can skip.
//
// The market is reached as `sim.market` (a public Sim field) rather than through
// a new Sim delegate, to keep src/sim/sim.ts inside its monolith ceiling
// (tests/monolith_budget.test.ts); the read is a single number.

/** Sim seconds after which a quiet book is written anyway (see the header). */
export const MARKET_FORCED_SAVE_SECONDS = 600;

/** The narrow slice of Sim the gate reads. */
export interface MarketAutosaveSource {
  readonly market: { readonly saveRev: number };
  readonly time: number;
}

export interface MarketAutosaveGate {
  /** Whether the periodic autosave should write now. Cheap: no serialization. */
  due(): boolean;
  /** The autosave arm: run `save` only when due(), else resolve at once. */
  ifDue(save: () => Promise<void>): Promise<void>;
  /**
   * Run one market write and, when it resolves, record the revision and time
   * it captured as the latest durable state. `write` must serialize
   * synchronously before its first await (saveMarketState(sim.serializeMarket())
   * does), so the revision read here describes exactly the snapshot written.
   * A rejected write records nothing, so the next autosave retries.
   */
  track(write: () => Promise<void>): Promise<void>;
}

export function marketAutosaveGateFor(
  source: () => MarketAutosaveSource,
  forcedSeconds = MARKET_FORCED_SAVE_SECONDS,
): MarketAutosaveGate {
  // Keyed on the Market object too: a swapped Sim starts its counter over, and
  // a coincidentally equal revision from the old book must not read as clean.
  let saved: { market: object; rev: number; at: number } | null = null;
  const due = (): boolean => {
    const sim = source();
    if (!saved || saved.market !== sim.market) return true;
    if (sim.market.saveRev !== saved.rev) return true;
    return sim.time - saved.at >= forcedSeconds;
  };
  return {
    due,
    ifDue: (save) => (due() ? save() : Promise.resolve()),
    async track(write) {
      const sim = source();
      const captured = { market: sim.market, rev: sim.market.saveRev, at: sim.time };
      await write();
      saved = captured;
    },
  };
}
