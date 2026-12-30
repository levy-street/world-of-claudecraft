// The guild bank activity log's SERVER gate and answer frame, driven against a
// REAL GameServer + Sim with the db layer mocked (the guild_stamp_fence /
// guild_bank_persistence idiom).
//
// The gate is the point of the feature's permission model: the log is the
// social check that makes an officer-only bank defensible, and it must be
// exactly as restricted as the bank itself. A MEMBER reading it would be a side
// channel around the officer-only design; an officer NOT being able to read it
// would remove the check. Both arms are pinned, plus the mid-flight demotion
// (the read is awaited, so authority is re-checked at DELIVERY time) and the
// fact that the guild is taken from the server's own membership stamp rather
// than from anything the client sent.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const dbMock = vi.hoisted(() => ({
  // The page statement (server/guild_bank_log_db.ts). Tests set its rows
  // through `rows`; the reader's `more` probe is answered with `more`.
  // biome-ignore lint/suspicious/noExplicitAny: the hoisted double predates its typed impl
  loadGuildBankLogPage: vi.fn(async (..._args: any[]) => ({ rows: [] as unknown[], more: false })),
  saveCharacterAndGuildBankState: vi.fn(async () => true),
}));

vi.mock('../server/guild_bank_log_db', () => ({
  GUILD_BANK_LOG_TIMEOUT_MS: 2_000,
  loadGuildBankLogPage: dbMock.loadGuildBankLogPage,
  loadGuildBankLogRows: vi.fn(async () => []),
}));

vi.mock('../server/db', () => ({
  pool: { query: vi.fn(async () => ({ rows: [] })) },
  GUILD_BANK_ROW_MAX_BYTES: 262144,
  saveCharacterState: vi.fn(async () => true),
  saveCharacterAndGuildBankState: dbMock.saveCharacterAndGuildBankState,
  saveCharacterAndMarketState: vi.fn(async () => true),
  insertBankLedgerRow: vi.fn(async () => {}),
  insertBankLedgerRows: vi.fn(async () => {}),
  loadGuildBankRows: vi.fn(async (): Promise<unknown[]> => []),
  openPlaySession: vi.fn(async () => 1),
  walletForAccount: vi.fn(async () => null),
  loadAccountFlair: vi.fn(async () => ({ ai: false, streamer: false, links: {} })),
  touchCharacterLogin: vi.fn(async () => {}),
  closePlaySession: vi.fn(async () => {}),
  insertChatLogs: vi.fn(async () => {}),
  markAccountQuestComplete: vi.fn(async () => ({ completedQuestIds: [], mechChromaIds: [] })),
  grantAccountMechChroma: vi.fn(async () => ({ completedQuestIds: [], mechChromaIds: [] })),
  releaseCharacterLease: vi.fn(async () => {}),
}));

import { type ClientSession, GameServer } from '../server/game';
import { resetGuildBankLogCacheForTests } from '../server/guild_bank_log';
import {
  type GuildBankIncident,
  noopGameMetricsCounters,
  setGameMetricsCounters,
} from '../server/http/game_signals';
import type { Entity } from '../src/sim/types';

const GUILD_ID = 913;
const OTHER_GUILD_ID = 914;
const BANKERS = ['bursar_fernando', 'bursar_petra_vell', 'bursar_aldous_crane'];
const AT = 1_770_000_000_000;

function fakeWs(): { sent: Record<string, unknown>[]; ws: unknown } {
  const sent: Record<string, unknown>[] = [];
  return {
    sent,
    ws: {
      readyState: 1,
      send: (payload: string) => sent.push(JSON.parse(payload)),
      close: () => {},
      terminate: () => {},
    },
  };
}

function joinServer(
  server: GameServer,
  characterId: number,
  name: string,
): { session: ClientSession; sent: Record<string, unknown>[] } {
  const fc = fakeWs();
  const session = server.join(fc.ws as never, characterId, characterId, name, 'warrior', null);
  if ('error' in session) throw new Error(session.error);
  session.blockListLoaded = true;
  return { session, sent: fc.sent };
}

// biome-ignore lint/suspicious/noExplicitAny: the tests span the private dispatch seam
const priv = (server: GameServer): any => server as any;

function moveToBanker(server: GameServer, pid: number): void {
  let banker: Entity | null = null;
  for (const e of server.sim.entities.values()) {
    if (e.kind === 'npc' && BANKERS.includes(e.templateId ?? '')) banker = e;
  }
  if (!banker) throw new Error('no banker NPC spawned in the server world');
  const p = server.sim.entities.get(pid);
  if (!p) throw new Error(`missing player ${pid}`);
  p.pos = { ...banker.pos };
  p.prevPos = { ...p.pos };
  server.sim.rebucket(p);
}

/** Stand `pid` at a banker with `rank` in GUILD_ID and its book loaded (opened:
 *  rung 0 bought, 24 slots). Everything the bank's own gate needs. */
function stand(
  server: GameServer,
  session: ClientSession,
  rank: 'leader' | 'officer' | 'member',
  guildId = GUILD_ID,
): void {
  moveToBanker(server, session.pid);
  server.sim.setPlayerGuildMembership(session.pid, { guildId, rank });
  server.sim.loadGuildBank(guildId, { treasury: 100_000, inventory: [], purchasedSlots: 24 });
}

/** Re-establish the standing state after an await. The live server keeps
 *  ticking and its join-time social snapshot resolves against the mocked db
 *  with no guild, which CLEARS the membership stamp; re-standing keeps each
 *  step's precondition explicit instead of letting an unrelated async path
 *  decide the outcome. */
function restand(
  server: GameServer,
  session: ClientSession,
  rank: 'leader' | 'officer' | 'member' = 'officer',
): void {
  stand(server, session, rank);
}

const dispatch = (server: GameServer, session: ClientSession) =>
  priv(server).dispatchMessage(
    session,
    { t: 'cmd', cmd: 'guild_bank_log' },
    JSON.stringify({ cmd: 'guild_bank_log' }),
    0,
  );

/** Let the awaited cached read and its send settle. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const logFrames = (sent: Record<string, unknown>[]) => sent.filter((m) => m.t === 'gbanklog');

/** Answer the page statement with these rows (and no older rows). */
const answerRows = (rows: unknown[], more = false) =>
  dbMock.loadGuildBankLogPage.mockResolvedValue({ rows, more });

beforeEach(() => {
  dbMock.loadGuildBankLogPage.mockClear();
  dbMock.saveCharacterAndGuildBankState.mockReset();
  dbMock.saveCharacterAndGuildBankState.mockResolvedValue(true);
  answerRows([
    {
      id: 5,
      at: AT,
      characterName: 'Kara',
      op: 'withdraw',
      itemId: 'iron_ore',
      count: 3,
      copperDelta: 0,
    },
  ]);
  // A cold cache per test, so one test's warm entry cannot answer the next.
  // minRefreshMs 0 disables the COALESCING FLOOR here on purpose: these tests
  // are about the WIRING (does a real op reach the cache at all), and the floor
  // itself is measured with an injected clock in tests/server/guild_bank_log.
  resetGuildBankLogCacheForTests({ minRefreshMs: 0 });
});

describe('guild_bank_log: the read gate is the BANK gate', () => {
  it('serves an OFFICER standing at a banker', async () => {
    const server = new GameServer();
    const { session, sent } = joinServer(server, 1, 'Offi');
    stand(server, session, 'officer');
    dispatch(server, session);
    await settle();
    const [frame] = logFrames(sent);
    expect(frame?.ok).toBe(true);
    expect(frame?.entries).toEqual([
      { id: 5, at: AT, actor: 'Kara', op: 'withdraw', itemId: 'iron_ore', count: 3, copper: null },
    ]);
  });

  it('serves the LEADER too (leader is inside the officer-plus allowlist)', async () => {
    const server = new GameServer();
    const { session, sent } = joinServer(server, 1, 'Boss');
    stand(server, session, 'leader');
    dispatch(server, session);
    await settle();
    expect(logFrames(sent)[0]?.ok).toBe(true);
  });

  it('serves a plain MEMBER too (the guild-wide read-only view includes the log)', async () => {
    // The decisive arm of the v0.35 widening: the log is the trust surface
    // that lets the whole guild audit its officers, so the same membership
    // gate that streams the read-only bank view serves the history read.
    const server = new GameServer();
    const { session, sent } = joinServer(server, 2, 'Grunt');
    stand(server, session, 'member');
    dispatch(server, session);
    await settle();
    const [frame] = logFrames(sent);
    expect(frame?.ok).toBe(true);
    expect(frame?.entries).toEqual([
      { id: 5, at: AT, actor: 'Kara', op: 'withdraw', itemId: 'iron_ore', count: 3, copper: null },
    ]);
  });

  it('REFUSES an officer standing away from a banker (the proximity half of the gate)', async () => {
    const server = new GameServer();
    const { session, sent } = joinServer(server, 1, 'Offi');
    stand(server, session, 'officer');
    const p = server.sim.entities.get(session.pid);
    if (!p) throw new Error('missing player');
    p.pos = { ...p.pos, x: p.pos.x + 500 };
    server.sim.rebucket(p);
    dispatch(server, session);
    await settle();
    expect(logFrames(sent)[0]?.ok).toBe(false);
  });

  it('REFUSES a player with no guild at all', async () => {
    const server = new GameServer();
    const { session, sent } = joinServer(server, 3, 'Loner');
    moveToBanker(server, session.pid);
    dispatch(server, session);
    await settle();
    expect(logFrames(sent)[0]?.ok).toBe(false);
    expect(dbMock.loadGuildBankLogPage).not.toHaveBeenCalled();
  });

  it('reads the guild from the SERVER stamp, never from the request', async () => {
    // A client naming a guild would be the obvious escalation; there is no
    // guild field on the wire at all, and the id comes from the membership
    // stamp the server itself wrote.
    const server = new GameServer();
    const { session } = joinServer(server, 1, 'Offi');
    stand(server, session, 'officer');
    priv(server).dispatchMessage(
      session,
      { t: 'cmd', cmd: 'guild_bank_log', guildId: OTHER_GUILD_ID, container_id: OTHER_GUILD_ID },
      '{}',
      0,
    );
    await settle();
    expect(dbMock.loadGuildBankLogPage).toHaveBeenCalledTimes(1);
    expect(dbMock.loadGuildBankLogPage.mock.calls[0][0]).toBe(GUILD_ID);
  });

  it('re-checks authority AFTER the awaited read: a mid-flight guild LEAVE refuses', async () => {
    // The read can share an in-flight query, so a leave, kick, death, or
    // walk-away can land inside that window. The answer must reflect authority
    // at DELIVERY time, not at request time. (A mid-flight DEMOTE no longer
    // refuses: a member holds the membership gate, the next test.)
    const server = new GameServer();
    const { session, sent } = joinServer(server, 1, 'Offi');
    stand(server, session, 'officer');
    let release: (() => void) | undefined;
    dbMock.loadGuildBankLogPage.mockImplementation(
      () =>
        new Promise((resolve) => {
          release = () => resolve({ rows: [], more: false });
        }),
    );
    dispatch(server, session);
    await settle();
    // Still a full officer at this instant: the ONLY thing that changes below
    // is the membership, so the refusal can only come from the post-await
    // re-check.
    restand(server, session);
    expect(server.sim.guildBankInfoFor(session.pid)).not.toBeNull();
    server.sim.setPlayerGuildMembership(session.pid, null);
    release?.();
    await settle();
    expect(logFrames(sent)[0]).toEqual({ t: 'gbanklog', ok: false });
  });

  it('a mid-flight DEMOTE to member still serves: membership is the gate, not rank', async () => {
    const server = new GameServer();
    const { session, sent } = joinServer(server, 1, 'Offi');
    stand(server, session, 'officer');
    let release: (() => void) | undefined;
    dbMock.loadGuildBankLogPage.mockImplementation(
      () =>
        new Promise((resolve) => {
          release = () => resolve({ rows: [], more: false });
        }),
    );
    dispatch(server, session);
    await settle();
    restand(server, session);
    server.sim.setPlayerGuildMembership(session.pid, { guildId: GUILD_ID, rank: 'member' });
    release?.();
    await settle();
    expect(logFrames(sent)[0]?.ok).toBe(true);
  });

  it('answers one failed read with a refusal and records exactly one read incident', async () => {
    const server = new GameServer();
    const { session, sent } = joinServer(server, 1, 'Offi');
    stand(server, session, 'officer');
    const incidents: GuildBankIncident[] = [];
    setGameMetricsCounters({
      ...noopGameMetricsCounters,
      guildBankIncident: (kind) => incidents.push(kind),
    });
    const errs = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      dbMock.loadGuildBankLogPage.mockRejectedValue(new Error('database is down'));
      dispatch(server, session);
      await settle();

      expect(logFrames(sent)[0]).toEqual({ t: 'gbanklog', ok: false });
      expect(incidents).toEqual(['log_read_failed']);

      // A failed refresh installs no cache entry. The next successful read
      // therefore exercises the same real delivery wiring and proves ordinary
      // success does not inflate the incident counter.
      answerRows([]);
      restand(server, session);
      dispatch(server, session);
      await settle();
      expect(logFrames(sent)[1]).toEqual({
        t: 'gbanklog',
        ok: true,
        kind: 'all',
        before: null,
        entries: [],
        more: false,
      });
      expect(incidents).toEqual(['log_read_failed']);
    } finally {
      errs.mockRestore();
      setGameMetricsCounters(noopGameMetricsCounters);
    }
  });

  it('withholds the anomaly ops even when the statement layer hands them over', async () => {
    // Defence in depth: the SQL filters them, and the projection refuses them
    // again, so a loosened statement cannot leak operator forensics to a guild.
    const server = new GameServer();
    const { session, sent } = joinServer(server, 1, 'Offi');
    stand(server, session, 'officer');
    answerRows([
      {
        id: 9,
        at: AT,
        characterName: 'Kara',
        op: 'escrow_deficit',
        itemId: null,
        count: -2,
        copperDelta: -250,
      },
      {
        id: 8,
        at: AT,
        characterName: 'Kara',
        op: 'counterparty_orphan',
        itemId: 'iron_ore',
        count: 1,
        copperDelta: 0,
      },
      {
        id: 7,
        at: AT,
        characterName: 'Kara',
        op: 'deposit',
        itemId: 'iron_ore',
        count: 1,
        copperDelta: 0,
      },
    ]);
    dispatch(server, session);
    await settle();
    const frame = logFrames(sent)[0];
    expect(frame?.ok).toBe(true);
    expect(((frame?.entries ?? []) as { id: number }[]).map((e) => e.id)).toEqual([7]);
  });

  it('shows an operator purge with no actor at all', async () => {
    const server = new GameServer();
    const { session, sent } = joinServer(server, 1, 'Offi');
    stand(server, session, 'officer');
    answerRows([
      {
        id: 11,
        at: AT,
        characterName: 'Carrier',
        op: 'admin_purge',
        itemId: 'cursed_blade',
        count: 1,
        copperDelta: 0,
      },
    ]);
    dispatch(server, session);
    await settle();
    const entries = logFrames(sent)[0]?.entries as { actor: string | null; op: string }[];
    expect(entries[0].op).toBe('admin_purge');
    expect(entries[0].actor).toBeNull();
    // And the carrier's name is nowhere in the frame at all.
    expect(JSON.stringify(logFrames(sent)[0])).not.toContain('Carrier');
  });

  it('a REAL guild bank op refreshes history only after its atomic save commits', async () => {
    // The end-to-end freshness and truth contract. Staging an op must not
    // expose history that can still be lease-fenced away; once the exact
    // outbox prefix commits with the character and book, the warm cache must
    // refresh rather than hiding that durable action for a whole TTL.
    const server = new GameServer();
    const { session, sent } = joinServer(server, 1, 'Offi');
    stand(server, session, 'officer');
    const meta = server.sim.players.get(session.pid);
    if (!meta) throw new Error('missing meta');
    meta.copper = 500_000;

    dispatch(server, session);
    await settle();
    expect(dbMock.loadGuildBankLogPage).toHaveBeenCalledTimes(1);

    // A cached second read costs nothing. (See restand: the live server keeps
    // running across an await, so each step re-states its precondition.)
    restand(server, session);
    dispatch(server, session);
    await settle();
    expect(dbMock.loadGuildBankLogPage).toHaveBeenCalledTimes(1);

    // A real op through the real dispatch path stages one exact outbox prefix.
    restand(server, session);
    const meta2 = server.sim.players.get(session.pid);
    if (meta2) meta2.copper = 500_000;
    priv(server).dispatchMessage(
      session,
      { t: 'cmd', cmd: 'guild_bank_deposit_gold', amount: 5_000 },
      '{}',
      0,
    );
    expect(server.sim.guildBankInfoFor(session.pid)?.treasury).toBe(105_000);
    expect(session.bankLedgerJournal.outbox.snapshot().rowCount).toBeGreaterThan(0);

    // It is not history yet: another cached read remains warm before commit.
    restand(server, session);
    dispatch(server, session);
    await settle();
    expect(dbMock.loadGuildBankLogPage).toHaveBeenCalledTimes(1);

    // Model what the durable reader returns after the atomic save lands.
    answerRows([
      {
        id: 6,
        at: AT + 1,
        characterName: 'Offi',
        op: 'deposit_gold',
        itemId: null,
        count: null,
        copperDelta: 5_000,
      },
      {
        id: 5,
        at: AT,
        characterName: 'Kara',
        op: 'withdraw',
        itemId: 'iron_ore',
        count: 3,
        copperDelta: 0,
      },
    ]);
    expect(await priv(server).saveCharacter(session)).toBe(true);
    expect(session.bankLedgerJournal.outbox.snapshot().rowCount).toBe(0);

    await settle();
    restand(server, session);
    dispatch(server, session);
    await settle();
    expect(dbMock.loadGuildBankLogPage).toHaveBeenCalledTimes(2);
    expect(logFrames(sent).length).toBe(4);
    expect(logFrames(sent).at(-1)?.entries).toEqual([
      {
        id: 6,
        at: AT + 1,
        actor: 'Offi',
        op: 'deposit_gold',
        itemId: null,
        count: null,
        copper: 5_000,
      },
      {
        id: 5,
        at: AT,
        actor: 'Kara',
        op: 'withdraw',
        itemId: 'iron_ore',
        count: 3,
        copper: null,
      },
    ]);
  });

  it('a lease-fenced guild save keeps staged history out of the activity log', async () => {
    const server = new GameServer();
    const { session, sent } = joinServer(server, 1, 'Fenced');
    stand(server, session, 'officer');
    const meta = server.sim.players.get(session.pid);
    if (!meta) throw new Error('missing meta');
    meta.copper = 500_000;

    dispatch(server, session);
    await settle();
    expect(dbMock.loadGuildBankLogPage).toHaveBeenCalledTimes(1);

    restand(server, session);
    priv(server).dispatchMessage(
      session,
      { t: 'cmd', cmd: 'guild_bank_deposit_gold', amount: 5_000 },
      '{}',
      0,
    );
    expect(session.bankLedgerJournal.outbox.snapshot().rowCount).toBeGreaterThan(0);

    // A false save result is the lease-fence contract: the transaction
    // committed neither state nor evidence. Suppress the asynchronous kick so
    // this harness can issue the decisive post-fence read itself.
    dbMock.saveCharacterAndGuildBankState.mockResolvedValueOnce(false);
    session.left = true;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await priv(server).saveCharacter(session)).toBe(false);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('save fenced out'));
    warn.mockRestore();
    session.left = false;

    answerRows([
      {
        id: 6,
        at: AT + 1,
        characterName: 'Fenced',
        op: 'deposit_gold',
        itemId: null,
        count: null,
        copperDelta: 5_000,
      },
    ]);
    restand(server, session);
    dispatch(server, session);
    await settle();

    expect(dbMock.loadGuildBankLogPage).toHaveBeenCalledTimes(1);
    expect(logFrames(sent).at(-1)?.entries).toEqual([
      { id: 5, at: AT, actor: 'Kara', op: 'withdraw', itemId: 'iron_ore', count: 3, copper: null },
    ]);
  });

  it('two officers of the same guild share ONE query', async () => {
    const server = new GameServer();
    const a = joinServer(server, 1, 'Offi');
    const b = joinServer(server, 2, 'Ossi');
    stand(server, a.session, 'officer');
    stand(server, b.session, 'officer');
    dispatch(server, a.session);
    dispatch(server, b.session);
    await settle();
    expect(dbMock.loadGuildBankLogPage).toHaveBeenCalledTimes(1);
    expect(logFrames(a.sent)[0]).toEqual(logFrames(b.sent)[0]);
  });
});

describe('guild_bank_log: the read meter is not the op bucket', () => {
  it('a burst of history reads spends read tokens and leaves the op bucket untouched', async () => {
    // The review's scenario: a member toggling All / Items / Money and paging
    // used to drain the deposit bucket (burst 10), so their next deposit was
    // dropped on the floor. Reads now draw from their own bucket.
    const server = new GameServer();
    const { session } = joinServer(server, 1, 'Offi');
    stand(server, session, 'officer');
    const opTokensBefore = session.guildBankOpGuard.tokens;
    for (let i = 0; i < 15; i++) dispatch(server, session);
    await settle();
    expect(session.guildBankOpGuard.tokens).toBe(opTokensBefore);
    expect(session.guildBankLogReadGuard.tokens).toBeLessThan(opTokensBefore);
    // ...and a read past the read budget is refused without touching the ops.
    for (let i = 0; i < 20; i++) dispatch(server, session);
    expect(session.guildBankOpGuard.tokens).toBe(opTokensBefore);
    expect(session.guildBankLogReadGuard.tokens).toBeLessThan(1);
  });
});

describe('guild_bank_log: the transaction history query', () => {
  const dispatchQuery = (
    server: GameServer,
    session: ClientSession,
    query: Record<string, unknown>,
  ) =>
    priv(server).dispatchMessage(
      session,
      { t: 'cmd', cmd: 'guild_bank_log', ...query },
      JSON.stringify({ cmd: 'guild_bank_log', ...query }),
      0,
    );

  it('the plain request is the newest window of everything, echoed on the frame', async () => {
    const server = new GameServer();
    const { session, sent } = joinServer(server, 1, 'Offi');
    stand(server, session, 'officer');
    dispatch(server, session);
    await settle();
    const frame = logFrames(sent)[0];
    expect(frame?.kind).toBe('all');
    expect(frame?.before).toBeNull();
    expect(frame?.more).toBe(false);
    const call = dbMock.loadGuildBankLogPage.mock.calls[0];
    expect(call[0]).toBe(GUILD_ID);
    expect(call[3]).toBeNull();
  });

  it('a kind narrows the op predicate in SQL and is echoed; the cursor passes through', async () => {
    const server = new GameServer();
    const { session, sent } = joinServer(server, 1, 'Offi');
    stand(server, session, 'officer');
    answerRows([], true);
    dispatchQuery(server, session, { kind: 'money', before: 500 });
    await settle();
    const frame = logFrames(sent)[0];
    expect(frame?.ok).toBe(true);
    expect(frame?.kind).toBe('money');
    expect(frame?.before).toBe(500);
    expect(frame?.more).toBe(true);
    const call = dbMock.loadGuildBankLogPage.mock.calls[0];
    expect([...(call[2] as string[])].sort()).toEqual([
      'buy_slots',
      'buy_vault_rung',
      'create_fee',
      'deposit_gold',
      'open_bank',
      'refund_slots',
      'unlock_socket',
      'withdraw_gold',
    ]);
    expect(call[3]).toBe(500);
  });

  it('a tampered kind or cursor is re-validated server-side and gains nothing', async () => {
    const server = new GameServer();
    const { session, sent } = joinServer(server, 1, 'Offi');
    stand(server, session, 'officer');
    dispatchQuery(server, session, { kind: 'escrow_deficit', before: -3 });
    await settle();
    const frame = logFrames(sent)[0];
    expect(frame?.kind).toBe('all');
    expect(frame?.before).toBeNull();
    const call = dbMock.loadGuildBankLogPage.mock.calls[0];
    // The predicate is the closed allowlist, never anything the client named.
    expect(call[2]).not.toContain('escrow_deficit');
    expect(call[3]).toBeNull();
  });
});
