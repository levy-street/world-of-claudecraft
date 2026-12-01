import { beforeEach, describe, expect, it, vi } from 'vitest';

// The World Market autosave gate (server/market_autosave_gate.ts): the 30 s
// periodic save writes the whole-book blob only when Market.saveRev moved since
// the last successful write, or the forced-write floor elapsed. Two layers:
// the gate itself over a fake source, then the real GameServer autosave with
// Postgres mocked (the character_lease_game idiom), counting saveMarketState.
// The per-verb revision pins live in tests/market_save_rev.test.ts.
vi.mock('../../server/db', () => ({
  pool: { query: vi.fn(async () => ({ rows: [] })) },
  saveCharacterState: vi.fn(async () => {}),
  saveCharacterAndMarketState: vi.fn(async () => {}),
  saveMarketState: vi.fn(async () => {}),
  saveMailState: vi.fn(async () => {}),
  saveMailPartitions: vi.fn(async () => {}),
  saveRiftState: vi.fn(async () => {}),
  loadMarketState: vi.fn(async () => null),
  loadMailState: vi.fn(async () => null),
  openPlaySession: vi.fn(async () => 1),
  touchCharacterLogin: vi.fn(async () => {}),
  closePlaySession: vi.fn(async () => {}),
  insertChatLogs: vi.fn(async () => {}),
  walletForAccount: vi.fn(async () => null),
  markAccountQuestComplete: vi.fn(async () => ({ completedQuestIds: [], mechChromaIds: [] })),
  grantAccountMechChroma: vi.fn(async () => ({ completedQuestIds: [], mechChromaIds: [] })),
  revokeAccountMechChroma: vi.fn(async () => ({ completedQuestIds: [], mechChromaIds: [] })),
  insertBankLedgerRow: vi.fn(async () => {}),
  insertBankLedgerRows: vi.fn(async () => {}),
  acquireCharacterLease: vi.fn(async () => true),
  releaseCharacterLease: vi.fn(async () => {}),
  heartbeatCharacterLeases: vi.fn(async () => {}),
  releaseAllCharacterLeases: vi.fn(async () => {}),
}));

import { saveMarketState } from '../../server/db';
import { GameServer } from '../../server/game';
import {
  MARKET_FORCED_SAVE_SECONDS,
  type MarketAutosaveSource,
  marketAutosaveGateFor,
} from '../../server/market_autosave_gate';

// server/game.ts AUTOSAVE_SECONDS (module-private): one call is one autosave.
const AUTOSAVE_SECONDS = 30;
const settle = () => new Promise((r) => setTimeout(r, 0));

function fakeSource() {
  const state = { market: { saveRev: 0 }, time: 0 };
  const source = (): MarketAutosaveSource => state;
  return { state, gate: marketAutosaveGateFor(source) };
}

describe('marketAutosaveGateFor', () => {
  it('is due before any write, then not until the revision moves', async () => {
    const { state, gate } = fakeSource();
    expect(gate.due()).toBe(true);
    await gate.track(async () => {});
    expect(gate.due()).toBe(false);
    state.market.saveRev++;
    expect(gate.due()).toBe(true);
    await gate.track(async () => {});
    expect(gate.due()).toBe(false);
  });

  it('forces a write once MARKET_FORCED_SAVE_SECONDS of sim time pass on a quiet book', async () => {
    const { state, gate } = fakeSource();
    await gate.track(async () => {});
    state.time += MARKET_FORCED_SAVE_SECONDS - 1;
    expect(gate.due()).toBe(false);
    state.time += 1;
    expect(gate.due()).toBe(true);
    // The floor is a coarse bound (10 minutes), not the 30 s cadence again.
    expect(MARKET_FORCED_SAVE_SECONDS).toBe(600);
  });

  it('records the revision captured BEFORE the write, so a mid-write change still saves', async () => {
    const { state, gate } = fakeSource();
    await gate.track(async () => {
      state.market.saveRev++; // a mutation lands while the write is in flight
    });
    expect(gate.due()).toBe(true);
  });

  it('records nothing when the write rejects, so the next autosave retries', async () => {
    const { gate } = fakeSource();
    await expect(
      gate.track(async () => {
        throw new Error('db down');
      }),
    ).rejects.toThrow('db down');
    expect(gate.due()).toBe(true);
  });

  it('treats a swapped Market object as unsaved even at an equal revision', async () => {
    const { state, gate } = fakeSource();
    await gate.track(async () => {});
    state.market = { saveRev: state.market.saveRev };
    expect(gate.due()).toBe(true);
  });

  it('ifDue runs the save only when due', async () => {
    const { gate } = fakeSource();
    const save = vi.fn(async () => {});
    await gate.ifDue(() => gate.track(save));
    await gate.ifDue(() => gate.track(save));
    expect(save).toHaveBeenCalledTimes(1);
  });
});

// Building a GameServer takes tens of seconds on a loaded host; the default
// 20 s timeout would cut a test mid-flight and bleed its writes into the next.
describe('GameServer periodic market autosave', { timeout: 180_000 }, () => {
  beforeEach(() => vi.clearAllMocks());

  const autosave = async (server: GameServer) => {
    (server as unknown as { flushPeriodicSaves(dt: number): void }).flushPeriodicSaves(
      AUTOSAVE_SECONDS,
    );
    await settle();
  };

  it('a quiet book causes no write and a change causes exactly one', async () => {
    const server = new GameServer();
    const writes = () => vi.mocked(saveMarketState).mock.calls.length;

    await autosave(server); // first autosave of the process always writes
    expect(writes()).toBe(1);
    await autosave(server);
    await autosave(server);
    expect(writes()).toBe(1);

    server.sim.loadMarket({ listings: [], collections: [], nextListingId: 1_000_000 });
    await autosave(server);
    expect(writes()).toBe(2);
    await autosave(server);
    expect(writes()).toBe(2);

    server.sim.time += MARKET_FORCED_SAVE_SECONDS;
    await autosave(server);
    expect(writes()).toBe(3);
  });

  it('every non-autosave saveMarket stays unconditional and counts as the latest write', async () => {
    const server = new GameServer();
    await autosave(server);
    vi.mocked(saveMarketState).mockClear();
    await server.saveMarket();
    await server.saveMarket();
    expect(vi.mocked(saveMarketState)).toHaveBeenCalledTimes(2);

    server.sim.loadMarket({ listings: [], collections: [], nextListingId: 1_000_000 });
    await server.saveMarket(); // e.g. a rekey save: writes the change
    vi.mocked(saveMarketState).mockClear();
    await autosave(server); // so the next quiet autosave has nothing to add
    expect(vi.mocked(saveMarketState)).not.toHaveBeenCalled();
  });

  it('a failed autosave write is retried on the next autosave', async () => {
    const server = new GameServer();
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(saveMarketState).mockRejectedValueOnce(new Error('db down'));
    await autosave(server);
    await autosave(server);
    expect(vi.mocked(saveMarketState)).toHaveBeenCalledTimes(2);
    await autosave(server);
    expect(vi.mocked(saveMarketState)).toHaveBeenCalledTimes(2);
    quiet.mockRestore();
  });
});
