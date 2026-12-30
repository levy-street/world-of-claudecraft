// The guildStampSeq fence (server/game.ts): sendSocialSnapshot's async DB read
// must never re-apply a STALE guild membership over a fresher SYNCHRONOUS stamp
// from a committed mutation (onGuildMembershipChanged). A stale officer stamp
// is privilege-escalation-shaped: the guild bank's rights gate reads it
// (src/sim/guild_bank.ts requireGuildBankRight), so a demote must win against any
// in-flight snapshot whose read started before the commit. This suite drives
// the REAL GameServer + Sim with a controllable deferred social.snapshot.
import { describe, expect, it, vi } from 'vitest';

// Mock the db layer so no Postgres is needed (the holder_broadcast idiom).
vi.mock('../server/db', () => ({
  pool: { query: vi.fn(async () => ({ rows: [] })) },
  saveCharacterState: vi.fn(async () => {}),
  openPlaySession: vi.fn(async () => 1),
  touchCharacterLogin: vi.fn(async () => {}),
  closePlaySession: vi.fn(async () => {}),
  insertChatLogs: vi.fn(async () => {}),
  markAccountQuestComplete: vi.fn(async () => ({ completedQuestIds: [], mechChromaIds: [] })),
  grantAccountMechChroma: vi.fn(async () => ({ completedQuestIds: [], mechChromaIds: [] })),
}));

import { type ClientSession, GameServer } from '../server/game';
import { guildBankStampOf, type SocialSnapshot } from '../server/social';
import { GUILD_BANK_RIGHTS } from '../src/sim/guild_bank_rights';
import { defaultGuildRankLadder } from '../src/sim/guild_ranks';

function fakeWs(): { sent: unknown[]; ws: unknown } {
  const sent: unknown[] = [];
  return {
    sent,
    ws: { readyState: 1, send: (payload: string) => sent.push(JSON.parse(payload)) },
  };
}

function joinServer(server: GameServer, characterId: number, name: string): ClientSession {
  const fc = fakeWs();
  const session = server.join(fc.ws as never, characterId, characterId, name, 'warrior', null);
  if ('error' in session) throw new Error(session.error);
  session.blockListLoaded = true;
  return session;
}

const guildSnap = (rank: 'leader' | 'officer' | 'member'): SocialSnapshot => ({
  friends: [],
  blocks: [],
  ignores: [],
  myPledge: null,
  guild: {
    id: 7,
    name: 'Iron Vanguard',
    rank,
    ranks: defaultGuildRankLadder(),
    motd: '',
    motdSetBy: '',
    pledgeSettings: { enabled: true, minLevel: 1, note: '', newPlayerFriendly: false },
    pledges: [],
    tier: 0,
    memberCap: 100,
    nextRosterPrice: 400_000,
    members: [],
    events: [],
  },
});

// Reach the private seams the fence spans: the async chokepoint and the
// transport's combined stamp entry point.
// biome-ignore lint/suspicious/noExplicitAny: the fence spans two private seams
const priv = (server: GameServer): any => server as any;

describe('the guild membership stamp fence (guildStampSeq)', () => {
  it('a mid-flight demote wins: the stale officer snapshot must not re-stamp', async () => {
    const server = new GameServer();
    const session = joinServer(server, 1, 'Offi');
    const sim = server.sim;
    // Seed the pre-demote state: the player is a stamped officer.
    priv(server).social.tx.onGuildMembershipChanged(1, {
      guildId: 7,
      guildName: 'Iron Vanguard',
      rank: 'officer',
      bankRights: [...GUILD_BANK_RIGHTS],
    });
    expect(sim.players.get(session.pid)?.guildMembership).toEqual({
      guildId: 7,
      rank: 'officer',
      bankRights: [...GUILD_BANK_RIGHTS],
    });

    // An in-flight snapshot whose DB read STARTED before the demote resolves
    // with the stale officer rank.
    let resolveSnap: ((snap: SocialSnapshot) => void) | undefined;
    priv(server).social.snapshot = () =>
      new Promise<SocialSnapshot>((res) => {
        resolveSnap = res;
      });
    const inflight = priv(server).sendSocialSnapshot(1);

    // The demote COMMITS mid-flight: the synchronous combined stamp fires.
    priv(server).social.tx.onGuildMembershipChanged(1, {
      guildId: 7,
      guildName: 'Iron Vanguard',
      rank: 'member',
      bankRights: [],
    });
    expect(sim.players.get(session.pid)?.guildMembership).toEqual({
      guildId: 7,
      rank: 'member',
      bankRights: [],
    });

    // The stale read resolves AFTER the commit: the fence must discard it.
    resolveSnap?.(guildSnap('officer'));
    await inflight;
    expect(sim.players.get(session.pid)?.guildMembership).toEqual({
      guildId: 7,
      rank: 'member',
      bankRights: [],
    });
    // And so the guild bank officer gate stays closed.
    expect(sim.guildBankInfoFor(session.pid)).toBeNull();
  });

  it('a mid-flight kick wins: the stale guilded snapshot must not restore the stamp', async () => {
    const server = new GameServer();
    const session = joinServer(server, 2, 'Kicked');
    const sim = server.sim;
    priv(server).social.tx.onGuildMembershipChanged(2, {
      guildId: 7,
      guildName: 'Iron Vanguard',
      rank: 'officer',
      bankRights: [...GUILD_BANK_RIGHTS],
    });
    let resolveSnap: ((snap: SocialSnapshot) => void) | undefined;
    priv(server).social.snapshot = () =>
      new Promise<SocialSnapshot>((res) => {
        resolveSnap = res;
      });
    const inflight = priv(server).sendSocialSnapshot(2);
    priv(server).social.tx.onGuildMembershipChanged(2, null); // the kick commits
    expect(sim.players.get(session.pid)?.guildMembership).toBeNull();
    resolveSnap?.(guildSnap('officer'));
    await inflight;
    expect(sim.players.get(session.pid)?.guildMembership).toBeNull();
    expect(sim.entities.get(session.pid)?.guild).toBe(''); // the name stamp cleared with it
  });

  it('each guild_bank_* token routes to its OWN sim entry point with the right arguments', () => {
    // The command_schema counts prove four cases EXIST; nothing proved which
    // handler each reaches. pid and slot are both numbers, so a swapped case
    // or a transposed argument list type-checks and passes every other suite.
    const server = new GameServer();
    const session = joinServer(server, 6, 'Dispatcher');
    const pid = session.pid;
    const calls: string[] = [];
    for (const name of [
      'guildBankDepositGoldFor',
      'guildBankWithdrawGoldFor',
      'guildBankDepositFor',
      'guildBankWithdrawFor',
    ] as const) {
      // biome-ignore lint/suspicious/noExplicitAny: spying the pid-first facade seam
      (server.sim as any)[name] = (...args: unknown[]) => calls.push(`${name}(${args.join(',')})`);
    }
    const send = (msg: Record<string, unknown>) =>
      priv(server).dispatchMessage(session, { t: 'cmd', ...msg }, JSON.stringify(msg), 0);
    send({ cmd: 'guild_bank_deposit_gold', amount: 1500 });
    send({ cmd: 'guild_bank_withdraw_gold', amount: 2500 });
    send({ cmd: 'guild_bank_deposit', slot: 3, count: 2 });
    send({ cmd: 'guild_bank_deposit', slot: 4 });
    send({ cmd: 'guild_bank_withdraw', slot: 5, count: 1 });
    send({ cmd: 'guild_bank_withdraw', slot: 6 });
    // The retired buy-slots token reaches no sim entry point at all.
    send({ cmd: 'guild_bank_buy_slots' });
    expect(calls).toEqual([
      `guildBankDepositGoldFor(${pid},1500)`,
      `guildBankWithdrawGoldFor(${pid},2500)`,
      // The fourth argument is the material-source selection
      // (readMaterialSourceTransferWire); a plain wire message with no
      // explicit selection passes undefined through, same as an omitted count.
      `guildBankDepositFor(${pid},3,2,)`,
      `guildBankDepositFor(${pid},4,,)`, // count omitted stays undefined (whole stack)
      `guildBankWithdrawFor(${pid},5,1,)`,
      `guildBankWithdrawFor(${pid},6,,)`,
    ]);
    // Shape rejects never reach the sim at all.
    calls.length = 0;
    send({ cmd: 'guild_bank_deposit_gold', amount: 'lots' });
    send({ cmd: 'guild_bank_deposit_gold' });
    send({ cmd: 'guild_bank_deposit' });
    send({ cmd: 'guild_bank_withdraw', slot: '3' });
    expect(calls).toEqual([]);
  });

  it('a valid material-source selection reaches the sim as the exact 4th arg, and a mismatched one never reaches it', () => {
    // The routing pin above only proves the undefined arm; the selection
    // decode hop (server/material_source_transfer_wire.ts) is a separate
    // parse this pins directly, with the real object rather than a joined
    // string (String(object) would hide a shape regression).
    const server = new GameServer();
    const session = joinServer(server, 7, 'Selector');
    const pid = session.pid;
    const rawCalls: unknown[][] = [];
    for (const name of ['guildBankDepositFor', 'guildBankWithdrawFor'] as const) {
      // biome-ignore lint/suspicious/noExplicitAny: spying the pid-first facade seam
      (server.sim as any)[name] = (...args: unknown[]) => rawCalls.push(args);
    }
    const send = (msg: Record<string, unknown>) =>
      priv(server).dispatchMessage(session, { t: 'cmd', ...msg }, JSON.stringify(msg), 0);
    // A well-formed selection: one source bucket, its target pinned to the
    // command's own slot, its quantities summing to the command's count
    // (src/sim/material_source_transfer_selection.ts readMaterialSourceTransferSelection).
    const selection = (slotIndex: number, count: number) => ({
      itemId: 'copper_ore',
      target: { slotIndex, pin: '0'.repeat(32), anchor: { ordinal: 0, count: 1 } },
      quantities: [{ sourceIndex: 0, count }],
    });

    send({ cmd: 'guild_bank_deposit', slot: 3, count: 2, selection: selection(3, 2) });
    send({ cmd: 'guild_bank_withdraw', slot: 5, count: 1, selection: selection(5, 1) });
    expect(rawCalls).toEqual([
      [pid, 3, 2, selection(3, 2)],
      [pid, 5, 1, selection(5, 1)],
    ]);

    // A selection naming a slot other than msg.slot, or one whose quantities
    // disagree with msg.count, fails materialSourceTransferSelectionMatches:
    // the whole command is refused before dispatchMessage ever calls the sim.
    rawCalls.length = 0;
    send({ cmd: 'guild_bank_deposit', slot: 3, count: 2, selection: selection(4, 2) });
    send({ cmd: 'guild_bank_withdraw', slot: 5, count: 9, selection: selection(5, 1) });
    expect(rawCalls).toEqual([]);
  });

  it('a stamp BEFORE the flight does not fence it: the snapshot still applies', async () => {
    // The fence means "skip only when the seq moved DURING this flight", not
    // "skip whenever the seq is non-zero". Without this arm, a wrong check
    // (comparing against 0 instead of the captured seq) passes the whole
    // suite while silently freezing every later snapshot stamp.
    const server = new GameServer();
    const session = joinServer(server, 4, 'Prior');
    const sim = server.sim;
    priv(server).social.tx.onGuildMembershipChanged(4, {
      guildId: 7,
      guildName: 'Iron Vanguard',
      rank: 'member',
      bankRights: [],
    });
    expect(session.guildStampSeq).toBeGreaterThan(0); // the fence value is already non-zero
    // A LATER snapshot (its read started after that stamp) must be applied.
    priv(server).social.snapshot = async () => guildSnap('officer');
    await priv(server).sendSocialSnapshot(4);
    expect(sim.players.get(session.pid)?.guildMembership).toEqual({
      guildId: 7,
      rank: 'officer',
      bankRights: [...GUILD_BANK_RIGHTS],
    });
  });

  it('an offline character id stamps nothing and never throws', async () => {
    const server = new GameServer();
    joinServer(server, 5, 'Online');
    // disband stamps EVERY member, online or not: the offline arm must no-op.
    expect(() =>
      priv(server).social.tx.onGuildMembershipChanged(999999, {
        guildId: 7,
        guildName: 'Iron Vanguard',
        rank: 'officer',
        bankRights: [...GUILD_BANK_RIGHTS],
      }),
    ).not.toThrow();
    expect(() => priv(server).social.tx.onGuildMembershipChanged(999999, null)).not.toThrow();
    for (const meta of server.sim.players.values()) {
      expect(meta.guildMembership).toBeNull();
    }
  });

  it('with no mid-flight stamp the chokepoint stamps the PAIR (the join path)', async () => {
    const server = new GameServer();
    const session = joinServer(server, 3, 'Joiner');
    const sim = server.sim;
    priv(server).social.snapshot = async () => guildSnap('officer');
    await priv(server).sendSocialSnapshot(3);
    expect(sim.players.get(session.pid)?.guildMembership).toEqual({
      guildId: 7,
      rank: 'officer',
      bankRights: [...GUILD_BANK_RIGHTS],
    });
    expect(sim.entities.get(session.pid)?.guild).toBe('Iron Vanguard');
    // And back to guildless when a later push reads no guild.
    priv(server).social.snapshot = async (): Promise<SocialSnapshot> => ({
      friends: [],
      blocks: [],
      ignores: [],
      myPledge: null,
      guild: null,
    });
    await priv(server).sendSocialSnapshot(3);
    expect(sim.players.get(session.pid)?.guildMembership).toBeNull();
    expect(sim.entities.get(session.pid)?.guild).toBe('');
  });
});

describe('guildBankStampOf (the snapshot chokepoint stamp, guild custom ranks)', () => {
  const ranks = [
    { id: 'leader', name: '', perms: [] },
    { id: 'officer', name: '', perms: ['invite' as const] },
    {
      id: 'r1',
      name: 'Quartermaster',
      perms: ['bankDepositGold' as const, 'bankDepositMaterials' as const],
    },
    { id: 'member', name: '', perms: [] },
  ];

  it('collapses a ladder rank to the built-in tier the bank gate reads', () => {
    expect(guildBankStampOf({ rank: 'leader', ranks }).rank).toBe('leader');
    expect(guildBankStampOf({ rank: 'r1', ranks }).rank).toBe('officer'); // holds the bank
    expect(guildBankStampOf({ rank: 'officer', ranks }).rank).toBe('member'); // bank revoked
    expect(guildBankStampOf({ rank: 'r9', ranks }).rank).toBe('member'); // unknown: fail closed
  });

  it('a snapshot without a ladder stamps the pre-ladder tiers unchanged', () => {
    for (const rank of ['leader', 'officer', 'member'] as const) {
      expect(guildBankStampOf({ rank }).rank).toBe(rank);
    }
  });

  it('the join-time snapshot stamps a custom bank rank with exactly its bank rights', async () => {
    const server = new GameServer();
    const session = joinServer(server, 1, 'Quar');
    const snap = guildSnap('member');
    snap.guild = { ...snap.guild!, rank: 'r1', ranks };
    priv(server).social.snapshot = vi.fn(async () => snap);
    await priv(server).sendSocialSnapshot(1);
    expect(server.sim.players.get(session.pid)?.guildMembership).toEqual({
      guildId: 7,
      rank: 'officer',
      bankRights: ['bankDepositGold', 'bankDepositMaterials'],
    });
  });
});
