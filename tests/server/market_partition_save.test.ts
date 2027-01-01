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

import { saveCharacterAndMarketState, saveMailPartitions, saveMarketState } from '../../server/db';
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
  vi.mocked(saveMailPartitions).mockReset().mockResolvedValue(undefined);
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

  // The next write is already queued when the first one fails. It is the one
  // that matters at shutdown, where no later save follows it.
  const queuedBehindFailure = async (
    first: 'autosave' | 'leave',
    failWith: 'throw' | 'fence miss',
  ) => {
    const { server, session } = serverWithDirtySeller();
    const quiet = [
      vi.spyOn(console, 'error').mockImplementation(() => {}),
      vi.spyOn(console, 'warn').mockImplementation(() => {}),
    ];
    let fail: () => void = () => {};
    const failing = (...args: unknown[]) => {
      void args;
      return new Promise<never>((resolve, reject) => {
        fail = () =>
          failWith === 'throw' ? reject(new Error('db down')) : resolve(false as never);
      });
    };
    const flush = () =>
      (server as unknown as PrivateServer).saveCharacter(session, { withMarket: true });
    try {
      if (first === 'autosave') vi.mocked(saveMarketState).mockImplementationOnce(failing);
      else vi.mocked(saveCharacterAndMarketState).mockImplementationOnce(failing);
      const a = (first === 'autosave' ? server.saveMarket() : flush()).catch(() => {});
      await vi.waitFor(() =>
        expect(
          first === 'autosave' ? saveMarketState : saveCharacterAndMarketState,
        ).toHaveBeenCalledTimes(1),
      );
      const b = first === 'autosave' ? flush() : server.saveMarket();
      await new Promise((resolve) => setTimeout(resolve, 5));
      fail();
      await Promise.all([a, b]);
      const market =
        first === 'autosave'
          ? vi.mocked(saveCharacterAndMarketState).mock.calls[0][3]
          : vi.mocked(saveMarketState).mock.calls[0][0];
      return market?.partitions.map((p) => p.sellerKey);
    } finally {
      for (const spy of quiet) spy.mockRestore();
    }
  };

  it('a leave flush queued behind a failed autosave carries its sellers', async () => {
    expect(await queuedBehindFailure('autosave', 'throw')).toEqual([SELLER]);
  });

  it('an autosave queued behind a failed or fenced leave flush carries its sellers', async () => {
    expect(await queuedBehindFailure('leave', 'throw')).toEqual([SELLER]);
    vi.mocked(saveMarketState).mockClear();
    vi.mocked(saveCharacterAndMarketState).mockClear();
    expect(await queuedBehindFailure('leave', 'fence miss')).toEqual([SELLER]);
  });

  // Mail rides the same leave flush and the same queue.
  it.each(['throw', 'fence miss'] as const)(
    'a mail save queued behind a leave flush that failed (%s) carries its mailboxes',
    async (failWith) => {
      const { server, session } = serverWithDirtySeller();
      const quiet = [
        vi.spyOn(console, 'error').mockImplementation(() => {}),
        vi.spyOn(console, 'warn').mockImplementation(() => {}),
      ];
      server.sim.takeDirtyMailPartitions();
      server.sim.markMailPartitionsDirty([SELLER]);
      let fail: () => void = () => {};
      vi.mocked(saveCharacterAndMarketState).mockImplementationOnce(
        () =>
          new Promise((resolve, reject) => {
            fail = () => (failWith === 'throw' ? reject(new Error('db down')) : resolve(false));
          }),
      );
      try {
        const leave = (server as unknown as PrivateServer)
          .saveCharacter(session, { withMarket: true })
          .catch(() => {});
        await vi.waitFor(() => expect(saveCharacterAndMarketState).toHaveBeenCalledTimes(1));
        const drained = vi.mocked(saveCharacterAndMarketState).mock.calls[0][4];
        expect(drained?.map((p) => p.recipientKey)).toEqual([SELLER]);
        const mail = server.saveMail();
        await new Promise((resolve) => setTimeout(resolve, 5));
        fail();
        await Promise.all([leave, mail]);
        const sent = vi.mocked(saveMailPartitions).mock.calls.map(([p]) => p);
        expect(sent.map((parts) => parts.map((p) => p.recipientKey))).toEqual([[SELLER]]);
      } finally {
        for (const spy of quiet) spy.mockRestore();
      }
    },
  );
});
