// Putting drained market sellers back when a save does not land
// (server/market_partition_save.ts), and that GameServer does it on every path
// that can lose a drain: the autosave failing, the leave flush throwing, and the
// leave flush matching no row because the character's lease was taken over.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../server/db', () => ({
  acquireCharacterLease: vi.fn(async () => true),
  closeChatLog: vi.fn(async () => undefined),
  deedsRarityCounts: vi.fn(async () => ({ totalEligible: 0, earnersByDeed: {} })),
  heartbeatCharacterLeases: vi.fn(async () => undefined),
  insertChatLogs: vi.fn(async () => undefined),
  pool: { query: vi.fn(async () => ({ rows: [] })) },
  openPlaySession: vi.fn(async () => 1),
  closePlaySession: vi.fn(async () => undefined),
  insertBankLedgerRow: vi.fn(async () => undefined),
  insertBankLedgerRows: vi.fn(async () => undefined),
  releaseCharacterLease: vi.fn(async () => undefined),
  saveCharacterAndGuildBankState: vi.fn(async () => true),
  saveCharacterAndMarketState: vi.fn(async () => true),
  saveCharacterState: vi.fn(async () => true),
  saveMailPartitions: vi.fn(async () => undefined),
  saveMarketState: vi.fn(async () => undefined),
  saveRiftState: vi.fn(async () => undefined),
  touchCharacterLogin: vi.fn(async () => undefined),
  walletForAccount: vi.fn(async () => null),
}));
vi.mock('../../server/deeds_db', () => ({
  insertCharacterDeed: vi.fn(async () => undefined),
  setAccountDeed: vi.fn(async () => undefined),
}));

import { saveCharacterAndMarketState, saveMarketState } from '../../server/db';
import { GameServer } from '../../server/game';

const SELLER = '9001';
type PrivateServer = {
  saveCharacter(session: unknown, opts?: { withMarket?: boolean }): Promise<boolean>;
};

function serverWithDirtySeller() {
  const server = new GameServer();
  const ws = { readyState: 1, send: vi.fn(), close: vi.fn(), bufferedAmount: 0 };
  const session = server.join(ws as never, 100, 7, 'Saver', 'warrior', null, false, {
    leaseNonce: 'nonce-a',
  });
  if ('error' in session) throw new Error(session.error);
  server.sim.market.takeDirtyPartitions();
  server.sim.market.markPartitionsDirty([SELLER]);
  return { server, session };
}

const stillDirty = (server: GameServer) =>
  server.sim.market.takeDirtyPartitions().partitions.map((p) => p.sellerKey);

beforeEach(() => {
  vi.mocked(saveMarketState).mockReset().mockResolvedValue(undefined);
  vi.mocked(saveCharacterAndMarketState).mockReset().mockResolvedValue(true);
});

describe('market sellers survive a save that does not land', () => {
  it('autosave: a landed save clears them, a failed one is logged and retried', async () => {
    const { server } = serverWithDirtySeller();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      vi.mocked(saveMarketState).mockRejectedValueOnce(new Error('db down'));
      await expect(server.saveMarket()).resolves.toBeUndefined();
      expect(error).toHaveBeenCalledWith('failed to save world market:', expect.any(Error));

      await server.saveMarket();
      const sent = vi
        .mocked(saveMarketState)
        .mock.calls.map(([save]) => save.partitions.map((p) => p.sellerKey));
      expect(sent).toEqual([[SELLER], [SELLER]]);
      expect(stillDirty(server)).toEqual([]);
    } finally {
      error.mockRestore();
    }
  });

  it('leave flush: a landed save carries and clears them', async () => {
    const { server, session } = serverWithDirtySeller();
    await (server as unknown as PrivateServer).saveCharacter(session, { withMarket: true });
    const market = vi.mocked(saveCharacterAndMarketState).mock.calls[0][3];
    expect(market?.partitions.map((p) => p.sellerKey)).toEqual([SELLER]);
    expect(stillDirty(server)).toEqual([]);
  });

  it('leave flush: a throw puts them back', async () => {
    const { server, session } = serverWithDirtySeller();
    vi.mocked(saveCharacterAndMarketState).mockRejectedValueOnce(new Error('rolled back'));
    await expect(
      (server as unknown as PrivateServer).saveCharacter(session, { withMarket: true }),
    ).rejects.toThrow('rolled back');
    expect(stillDirty(server)).toEqual([SELLER]);
  });

  it('leave flush: a lease fence miss (false, not a throw) puts them back', async () => {
    const { server, session } = serverWithDirtySeller();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    // The miss also kicks the displaced session, whose own leave never saves.
    vi.mocked(saveCharacterAndMarketState).mockResolvedValue(false);
    try {
      expect(
        await (server as unknown as PrivateServer).saveCharacter(session, { withMarket: true }),
      ).toBe(false);
      expect(stillDirty(server)).toEqual([SELLER]);
    } finally {
      warn.mockRestore();
    }
  });
});
