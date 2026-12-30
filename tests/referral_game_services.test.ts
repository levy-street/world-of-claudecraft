import { afterEach, describe, expect, it, vi } from 'vitest';
import { decodeReferralAction } from '../server/referral_command';
import {
  type ReferralGameHost,
  ReferralGameServices,
  type ReferralSession,
} from '../server/referral_game_services';
import {
  type PgReferralStore,
  ReferralCommitAmbiguous,
  type ReferralPage,
} from '../server/referral_store_db';
import { createReferralCard, type ReferralCardContext } from '../src/sim/referral_cards';
import type { ReferralCardsSnapshot } from '../src/sim/referral_contract';

const BOOKED = '2026-01-01 00:00:00.123456+00';

const services: ReferralGameServices[] = [];
afterEach(async () => {
  for (const service of services) await service.stop();
  services.length = 0;
});
const flush = () => new Promise<void>((resolve) => setImmediate(resolve));
function setup() {
  const a: ReferralSession = {
    pid: 1,
    accountId: 10,
    characterId: 100,
    name: 'Inviter',
    left: false,
    escrowQuarantined: false,
    leaseNonce: 'a',
  };
  const b: ReferralSession = {
    pid: 2,
    accountId: 20,
    characterId: 200,
    name: 'Invitee',
    left: false,
    escrowQuarantined: false,
    leaseNonce: 'b',
  };
  const context: ReferralCardContext = {
    characters: [
      {
        accountId: 10,
        characterId: 100,
        name: a.name,
        level: 1,
        completedQuestIds: [],
        partyId: 1,
      },
      {
        accountId: 20,
        characterId: 200,
        name: b.name,
        level: 1,
        completedQuestIds: [],
        partyId: 1,
      },
    ],
  };
  let card = createReferralCard(20, 10, 20);
  const frames = new Map<number, ReferralCardsSnapshot>();
  const host: ReferralGameHost = {
    character: (s) => context.characters.find((c) => c.characterId === s.characterId) ?? null,
    sessionForAccount: (id, char) =>
      [a, b].find((s) => s.accountId === id && (char === undefined || char === s.characterId)) ??
      null,
    send: (s, snapshot) => {
      frames.set(s.characterId, snapshot);
    },
    enqueue: async (_id, job) => job(),
    serialize: () => null,
    conflict: () => false,
    withPermit: async (job) => job(),
    acknowledge: () => true,
    quarantine: vi.fn(),
    applyReward: () => true,
    canSummon: () => true,
    canInteract: () => true,
    summon: vi.fn(() => true),
    accountInviteUrl: async () => '/play?ref=abc',
    now: () => 1_000_000,
    observeCost: () => {},
    onError: vi.fn(),
  };
  const page = (): ReferralPage => ({
    links: [{ card, summonAt: [0, 0] }],
    nextCursor: null,
    completedFriends: 0,
    rewardedTiers: [],
    readyCount: 0,
  });
  const store: Pick<
    PgReferralStore,
    'page' | 'pairs' | 'mutate' | 'summon' | 'refundSummon' | 'acknowledgeCompletion'
  > = {
    acknowledgeCompletion: async () => {},
    page: vi.fn(async () => page()),
    pairs: vi.fn(async () => page().links),
    mutate: vi.fn(async (_link, _account, reduce) => {
      const result = reduce(card);
      card = result.state;
      return { result, saves: [] };
    }),
    summon: vi.fn(async (): Promise<string | null> => BOOKED),
    refundSummon: vi.fn(async () => {}),
  };
  const service = new ReferralGameServices(host, store);
  services.push(service);
  service.attach(a);
  service.attach(b);
  return { a, b, host, store, service, context, frames, card: () => card };
}
describe('referral game host', () => {
  it('acknowledges an issued completion notice through the production command decoder', async () => {
    const h = setup();
    await flush();
    h.store.page = async () => ({
      links: [],
      nextCursor: null,
      completedFriends: 3,
      rewardedTiers: [],
      readyCount: 0,
      completionNotice: { count: 3, friendName: 'Invitee' },
    });
    h.store.acknowledgeCompletion = vi.fn(async () => {});
    await h.service.page(h.a);
    const noticeId = h.frames.get(100)?.notices.find((n) => n.type === 'completed')?.id;
    expect(noticeId).toBe('completed:3');
    const action = decodeReferralAction({ type: 'acknowledgeNotice', noticeId });
    expect(action).not.toBeNull();
    if (!action) throw new Error('Completion notice rejected by decoder');
    await h.service.command(h.a, action);
    await flush();
    expect(h.store.acknowledgeCompletion).toHaveBeenCalledWith(10, 3);
  });
  it('finishes a committed reward projection before shutdown resolves', async () => {
    const h = setup();
    await flush();
    let release: () => void = () => {};
    const before = { state: {} } as Parameters<ReferralGameHost['acknowledge']>[0];
    h.host.applyReward = vi.fn(() => true);
    h.store.mutate = () =>
      new Promise((resolve) => {
        release = () =>
          resolve({
            result: { state: h.card(), intents: [] },
            saves: [{ before, after: before.state }],
          });
      });
    const command = h.service.command(h.a, {
      type: 'redeem',
      linkId: 20,
      expectedRevision: 0,
      milestone: 'tutorial',
    });
    const stopping = h.service.stop();
    release();
    await stopping;
    await command;
    expect(h.host.applyReward).toHaveBeenCalledOnce();
    expect(h.host.quarantine).not.toHaveBeenCalled();
  });
  it('drains admitted and queued evidence before shutdown resolves', async () => {
    const h = setup();
    await flush();
    let release: () => void = () => {};
    h.store.pairs = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            release = () => resolve([]);
          }),
      )
      .mockResolvedValue([]);
    const participants = h.context.characters.map((c, i) => ({ ...c, pid: i + 1 }));
    for (const questId of ['one', 'two'])
      h.service.observe({
        type: 'referralEvidence',
        kind: 'quest',
        participants,
        questId,
        characterId: 100,
      });
    let stopped = false;
    const stopping = h.service.stop().then(() => {
      stopped = true;
    });
    await Promise.resolve();
    expect(stopped).toBe(false);
    release();
    await stopping;
    expect(h.store.pairs).toHaveBeenCalledTimes(2);
  });
  it('rejects shutdown when accepted evidence cannot be persisted', async () => {
    const h = setup();
    await flush();
    h.store.pairs = vi.fn().mockRejectedValue(new Error('database unavailable'));
    h.service.observe({
      type: 'referralEvidence',
      kind: 'quest',
      participants: h.context.characters.map((c, i) => ({ ...c, pid: i + 1 })),
      questId: 'one',
      characterId: 100,
    });
    await flush();
    await expect(h.service.stop()).rejects.toThrow('could not be flushed');
    services.splice(services.indexOf(h.service), 1);
  });
  it('starts from trusted party evidence and requires both independent acceptances', async () => {
    const h = setup();
    await flush();
    h.service.observe({
      type: 'referralEvidence',
      kind: 'party',
      participants: h.context.characters.map((c, i) => ({ ...c, pid: i + 1 })),
    });
    await flush();
    expect(h.card().status).toBe('pending');
    expect(h.frames.get(100)?.notices.at(-1)?.type).toBe('start');
    expect(h.frames.get(200)?.notices.at(-1)?.type).toBe('start');
    await h.service.command(h.a, {
      type: 'respond',
      linkId: 20,
      expectedRevision: h.card().revision,
      accept: true,
    });
    expect(h.card().status).toBe('pending');
    await h.service.command(h.b, {
      type: 'respond',
      linkId: 20,
      expectedRevision: h.card().revision,
      accept: true,
    });
    expect(h.card().status).toBe('active');
  });
  /** Party evidence for the pair; `joinedPids` marks who this change brought in
   * (an accepted invite or a finder group), omitted for leaves and leader changes. */
  function pairParty(h: ReturnType<typeof setup>, joinedPids?: number[], invited = false) {
    h.service.observe({
      type: 'referralEvidence',
      kind: 'party',
      participants: h.context.characters.map((c, i) => ({ ...c, pid: i + 1 })),
      ...(invited ? { invited: true as const } : {}),
      ...(joinedPids ? { joinedPids } : {}),
    });
  }
  async function activeCardOnAlt(alt: { locked?: boolean; level?: number; tutorial?: boolean }) {
    const h = setup();
    await flush();
    pairParty(h);
    await flush();
    for (const session of [h.a, h.b])
      await h.service.command(session, {
        type: 'respond',
        linkId: 20,
        expectedRevision: h.card().revision,
        accept: true,
      });
    expect(h.card().status).toBe('active');
    await h.store.mutate(20, 10, (card) => {
      const state = structuredClone(card);
      state.participants[0].locked = alt.locked === true;
      return { state, intents: [] };
    });
    // The inviter logs in on another character and groups with the bound friend again.
    h.service.detach(h.a);
    h.a.characterId = 101;
    h.a.name = 'Alt';
    h.context.characters[0].characterId = 101;
    h.context.characters[0].name = 'Alt';
    h.context.characters[0].level = alt.level ?? 1;
    h.context.characters[0].completedQuestIds = alt.tutorial ? ['q_ps_set_sail'] : [];
    h.service.attach(h.a);
    await flush();
    h.frames.clear();
    pairParty(h, [1], true);
    await flush();
    return h;
  }
  const moves = (h: ReturnType<typeof setup>, id: number) =>
    (h.frames.get(id)?.notices ?? []).filter((n) => n.type === 'move').length;
  it('offers the card move once when a bound friend groups on an eligible other character', async () => {
    const h = await activeCardOnAlt({});
    expect(h.frames.get(101)?.notices.map((n) => n.type)).toEqual(['move']);
    // Leaves, leader changes and someone else joining do not ask again.
    pairParty(h);
    await flush();
    pairParty(h, [3], true);
    await flush();
    expect(moves(h, 101)).toBe(1);
    // A finder group that brings the pair together again does.
    pairParty(h, [1, 2]);
    await flush();
    expect(moves(h, 101)).toBe(2);
  });
  it.each([
    ['locked', { locked: true }],
    ['levelTooHigh', { level: 20 }],
    ['tutorialCompleted', { tutorial: true }],
  ] as const)(
    'stays silent when the card cannot move to the other character (%s)',
    async (reason, alt) => {
      const h = await activeCardOnAlt(alt);
      expect(h.frames.get(101)?.links[0].moveReason).toBe(reason);
      expect(h.frames.get(101)?.notices).toEqual([]);
      // The friend never acknowledged the original start prompt; nothing new joins it.
      expect(h.frames.get(200)?.notices.map((n) => n.type)).toEqual(['start']);
    },
  );
  it('re-asks an unanswered card start only when the pair regroups', async () => {
    const h = setup();
    await flush();
    const starts = (id: number) =>
      (h.frames.get(id)?.notices ?? []).filter((n) => n.type === 'start').length;
    pairParty(h, [1, 2], true);
    await flush();
    expect(h.card().status).toBe('pending');
    expect([starts(100), starts(200)]).toEqual([1, 1]);
    pairParty(h);
    await flush();
    pairParty(h, [3], true);
    await flush();
    expect([starts(100), starts(200)]).toEqual([1, 1]);
    pairParty(h, [2], true);
    await flush();
    expect([starts(100), starts(200)]).toEqual([2, 2]);
  });
  it('keeps a queued invite when a later change with the same members arrives before it drains', async () => {
    const h = setup();
    await flush();
    h.context.characters[0].level = 20;
    const reasons = (id: number) =>
      (h.frames.get(id)?.notices ?? []).filter((n) => n.type === 'reason').length;
    // Hold the drain on unrelated evidence so the next two wait in the queue.
    h.service.observe({
      type: 'referralEvidence',
      kind: 'quest',
      questId: 'q_unrelated',
      characterId: 100,
      participants: h.context.characters.map((c, i) => ({ ...c, pid: i + 1 })),
    });
    pairParty(h, [2], true);
    pairParty(h); // a leader change before the queue drains
    await flush();
    expect([reasons(100), reasons(200)]).toEqual([1, 1]);
  });
  it('never mixes an invite and a finder join that queue for the same members', async () => {
    const h = setup();
    await flush();
    h.context.characters[0].level = 20;
    const reasons = (id: number) =>
      (h.frames.get(id)?.notices ?? []).filter((n) => n.type === 'reason').length;
    h.service.observe({
      type: 'referralEvidence',
      kind: 'quest',
      questId: 'q_unrelated',
      characterId: 100,
      participants: h.context.characters.map((c, i) => ({ ...c, pid: i + 1 })),
    });
    // Someone else's invite, then a finder group that brings the pair in: neither is an
    // invite that brought the pair together, so no refusal dialog.
    pairParty(h, [3], true);
    pairParty(h, [1, 2]);
    await flush();
    expect([reasons(100), reasons(200)]).toEqual([0, 0]);
    // The pair's own invite, then a finder change that names the same newcomer: the
    // finder change must not replace the queued invite, so the refusal still comes once.
    h.service.observe({
      type: 'referralEvidence',
      kind: 'quest',
      questId: 'q_unrelated',
      characterId: 100,
      participants: h.context.characters.map((c, i) => ({ ...c, pid: i + 1 })),
    });
    pairParty(h, [2], true);
    pairParty(h, [2]);
    await flush();
    expect([reasons(100), reasons(200)]).toEqual([1, 1]);
  });
  it('explains why no card started only once per invite that a new character accepts', async () => {
    const h = setup();
    await flush();
    const reasons = (id: number) =>
      (h.frames.get(id)?.notices ?? []).filter(
        (n) => n.type === 'reason' && n.reason === 'levelTooHigh',
      ).length;
    // `joinedPids` names who the accepted invite brought in; omitted for other changes.
    const party = (joinedPids?: number[]) => {
      h.service.observe({
        type: 'referralEvidence',
        kind: 'party',
        participants: h.context.characters.map((c, i) => ({ ...c, pid: i + 1 })),
        ...(joinedPids ? { invited: true as const, joinedPids } : {}),
      });
      return flush();
    };
    // Two established characters could never start a card: grouping is not a failed start.
    h.context.characters[0].level = 20;
    h.context.characters[1].level = 20;
    await party([1, 2]);
    await party();
    expect([reasons(100), reasons(200)]).toEqual([0, 0]);
    // A new character grouped with an established one: a leave or a leader change
    // (party evidence without an invite) stays silent.
    h.context.characters[1].level = 1;
    await party();
    expect([reasons(100), reasons(200)]).toEqual([0, 0]);
    // Accepting the invite is the one moment the pair is told why no card started.
    await party([2]);
    expect([reasons(100), reasons(200)]).toEqual([1, 1]);
    await party();
    expect([reasons(100), reasons(200)]).toEqual([1, 1]);
    // Someone else accepting an invite into their party is not the pair's doing.
    await party([3]);
    expect([reasons(100), reasons(200)]).toEqual([1, 1]);
    // A finder group brings the pair in without an invite: no refusal dialog.
    pairParty(h, [1, 2]);
    await flush();
    expect([reasons(100), reasons(200)]).toEqual([1, 1]);
    // Regrouping later through a fresh invite explains again.
    await party([1, 2]);
    expect([reasons(100), reasons(200)]).toEqual([2, 2]);
    expect(h.card().status).toBe('idle');
    expect(h.frames.get(100)?.links[0].startReason).toBe('levelTooHigh');
  });
  it('explains unbound accounts only when new characters accept an invite together', async () => {
    const h = setup();
    await flush();
    h.store.pairs = vi.fn(async () => []);
    const reasons = (id: number) =>
      (h.frames.get(id)?.notices ?? []).filter(
        (n) => n.type === 'reason' && n.reason === 'newAccountsOnly',
      ).length;
    const participants = () => h.context.characters.map((c, i) => ({ ...c, pid: i + 1 }));
    // Leaving, disbanding and finder grouping report party changes without an invite.
    h.service.observe({ type: 'referralEvidence', kind: 'party', participants: participants() });
    await flush();
    expect([reasons(100), reasons(200)]).toEqual([0, 0]);
    // A character past the start rules could never start a card, so stays silent.
    h.context.characters[1].level = 5;
    h.service.observe({
      type: 'referralEvidence',
      kind: 'party',
      participants: participants(),
      invited: true,
      joinedPids: [1, 2],
    });
    await flush();
    expect([reasons(100), reasons(200)]).toEqual([0, 0]);
    h.context.characters[1].level = 1;
    h.service.observe({
      type: 'referralEvidence',
      kind: 'party',
      participants: participants(),
      invited: true,
      joinedPids: [1, 2],
    });
    await flush();
    expect([reasons(100), reasons(200)]).toEqual([1, 1]);
  });
  it('explains unbound accounts once, not again when someone else joins the party', async () => {
    const h = setup();
    await flush();
    h.store.pairs = vi.fn(async () => []);
    const reasons = (id: number) =>
      (h.frames.get(id)?.notices ?? []).filter(
        (n) => n.type === 'reason' && n.reason === 'newAccountsOnly',
      ).length;
    const pair = h.context.characters.map((c, i) => ({ ...c, pid: i + 1 }));
    const invite = (participants: typeof pair, joinedPids: number[]) => {
      h.service.observe({
        type: 'referralEvidence',
        kind: 'party',
        participants,
        invited: true,
        joinedPids,
      });
      return flush();
    };
    await invite(pair, [1, 2]);
    expect([reasons(100), reasons(200)]).toEqual([1, 1]);
    // An established character joins: nothing new to explain to the grouped pair.
    const veteran = { ...pair[1], pid: 3, accountId: 30, characterId: 300, name: 'Vet', level: 20 };
    await invite([...pair, veteran], [3]);
    expect([reasons(100), reasons(200)]).toEqual([1, 1]);
    // Another new, unbound character joins: each of the pair learns about the newcomer once.
    const newcomer = { ...pair[1], pid: 4, accountId: 40, characterId: 400, name: 'New' };
    await invite([...pair, veteran, newcomer], [4]);
    expect([reasons(100), reasons(200)]).toEqual([2, 2]);
  });
  it('does not explain unbound accounts to bound friends who accept an invite', async () => {
    const h = setup();
    await flush();
    h.card().status = 'active';
    h.service.observe({
      type: 'referralEvidence',
      kind: 'party',
      participants: h.context.characters.map((c, i) => ({ ...c, pid: i + 1 })),
      invited: true,
    });
    await flush();
    for (const id of [100, 200])
      expect(h.frames.get(id)?.notices.some((n) => n.type === 'reason')).toBeFalsy();
  });
  it('does not trust a client invented link or permit foreign revision acceptance', async () => {
    const h = setup();
    await flush();
    await h.service.command(h.a, { type: 'start', linkId: 999, expectedRevision: 0 });
    expect(h.store.mutate).not.toHaveBeenCalled();
    // A refusal of the player's own action names the link it answers.
    expect(h.frames.get(100)?.notices.at(-1)).toMatchObject({
      type: 'reason',
      reason: 'newAccountsOnly',
      linkId: 999,
    });
    await h.service.command(h.a, { type: 'start', linkId: 20, expectedRevision: 100 });
    expect(h.card().status).toBe('idle');
    expect(h.frames.get(100)?.notices.at(-1)).toMatchObject({
      reason: 'staleRevision',
      linkId: 20,
    });
    // The command never committing, and the store failing, are refusals of it too.
    h.host.conflict = () => true;
    await h.service.command(h.a, { type: 'start', linkId: 20, expectedRevision: 0 });
    expect(h.frames.get(100)?.notices.at(-1)).toMatchObject({
      reason: 'unavailable',
      linkId: 20,
    });
    h.host.conflict = () => false;
    vi.mocked(h.store.mutate).mockRejectedValueOnce(new Error('store down'));
    await h.service.command(h.a, { type: 'start', linkId: 20, expectedRevision: 0 });
    expect(h.host.onError).toHaveBeenCalled();
    expect(h.frames.get(100)?.notices.at(-1)).toMatchObject({
      reason: 'unavailable',
      linkId: 20,
    });
  });
  it('consumes cooldown only after the intended recipient consents', async () => {
    const h = setup();
    await flush();
    await h.service.command(h.a, { type: 'summon', linkId: 20, expectedRevision: 0 });
    expect(h.store.summon).not.toHaveBeenCalled();
    const request = h.frames.get(200)!.notices.at(-1)!;
    expect(request.type).toBe('summon');
    if (request.type !== 'summon') return;
    await h.service.command(h.a, {
      type: 'answerSummon',
      requestId: request.requestId,
      accept: true,
    });
    expect(h.store.summon).not.toHaveBeenCalled();
    await h.service.command(h.b, {
      type: 'answerSummon',
      requestId: request.requestId,
      accept: true,
    });
    expect(h.store.summon).toHaveBeenCalledWith(20, 10);
    expect(h.host.summon).toHaveBeenCalledOnce();
    await h.service.command(h.b, {
      type: 'answerSummon',
      requestId: request.requestId,
      accept: true,
    });
    expect(h.host.summon).toHaveBeenCalledOnce();
  });
  it('keeps the booked cooldown when the summon lands', async () => {
    const h = setup();
    await flush();
    await h.service.command(h.a, { type: 'summon', linkId: 20, expectedRevision: 0 });
    const request = h.frames.get(200)!.notices.at(-1)!;
    if (request.type !== 'summon') throw new Error('missing request');
    await h.service.command(h.b, {
      type: 'answerSummon',
      requestId: request.requestId,
      accept: true,
    });
    expect(h.host.summon).toHaveBeenCalledOnce();
    expect(h.store.refundSummon).not.toHaveBeenCalled();
  });
  it.each([
    [
      'the teleport is refused',
      (h: ReturnType<typeof setup>) => vi.mocked(h.host.summon).mockReturnValue(false),
    ],
    [
      'eligibility is lost while the cooldown is booking',
      (h: ReturnType<typeof setup>) =>
        vi.mocked(h.store.summon).mockImplementation(async () => {
          h.host.canSummon = () => false;
          return BOOKED;
        }),
    ],
    [
      'the two can no longer interact once the cooldown is booked',
      (h: ReturnType<typeof setup>) =>
        vi.mocked(h.store.summon).mockImplementation(async () => {
          h.host.canInteract = () => false;
          return BOOKED;
        }),
    ],
    [
      'the friend leaves while the cooldown is booking',
      (h: ReturnType<typeof setup>) =>
        vi.mocked(h.store.summon).mockImplementation(async () => {
          h.b.left = true;
          return BOOKED;
        }),
    ],
  ])('refunds the booked cooldown when %s', async (_name, arrange) => {
    const h = setup();
    await flush();
    await h.service.command(h.a, { type: 'summon', linkId: 20, expectedRevision: 0 });
    const request = h.frames.get(200)!.notices.at(-1)!;
    if (request.type !== 'summon') throw new Error('missing request');
    arrange(h);
    await h.service.command(h.b, {
      type: 'answerSummon',
      requestId: request.requestId,
      accept: true,
    });
    expect(h.store.summon).toHaveBeenCalledWith(20, 10);
    expect(h.store.refundSummon).toHaveBeenCalledExactlyOnceWith(20, 10, BOOKED);
    expect(h.frames.get(100)?.notices.at(-1)).toMatchObject({ reason: 'unavailable' });
  });
  it('refunds even when the summoner has other referral work queued behind the booking', async () => {
    const h = setup();
    await flush();
    await h.service.command(h.a, { type: 'summon', linkId: 20, expectedRevision: 0 });
    const request = h.frames.get(200)!.notices.at(-1)!;
    if (request.type !== 'summon') throw new Error('missing request');
    vi.mocked(h.host.summon).mockReturnValue(false);
    // A page reload asked for mid-booking is deferred behind the summoner's busy
    // slot and would otherwise claim that slot ahead of the refund.
    vi.mocked(h.store.summon).mockImplementation(async () => {
      void h.service.page(h.a);
      return BOOKED;
    });
    const pagesBefore = vi.mocked(h.store.page).mock.calls.length;
    await h.service.command(h.b, {
      type: 'answerSummon',
      requestId: request.requestId,
      accept: true,
    });
    expect(h.store.refundSummon).toHaveBeenCalledExactlyOnceWith(20, 10, BOOKED);
    // The reload really was queued behind the job: it runs exactly once, and only
    // after the refund has been written.
    await flush();
    const pages = vi.mocked(h.store.page).mock;
    expect(pages.calls.length).toBe(pagesBefore + 1);
    expect(pages.invocationCallOrder.at(-1)).toBeGreaterThan(
      vi.mocked(h.store.refundSummon).mock.invocationCallOrder[0],
    );
  });
  it('still tells the summoner when the refund cannot be written', async () => {
    const h = setup();
    await flush();
    await h.service.command(h.a, { type: 'summon', linkId: 20, expectedRevision: 0 });
    const request = h.frames.get(200)!.notices.at(-1)!;
    if (request.type !== 'summon') throw new Error('missing request');
    vi.mocked(h.host.summon).mockReturnValue(false);
    const failure = new Error('refund failed');
    vi.mocked(h.store.refundSummon).mockRejectedValue(failure);
    await h.service.command(h.b, {
      type: 'answerSummon',
      requestId: request.requestId,
      accept: true,
    });
    expect(h.host.onError).toHaveBeenCalledWith(failure);
    expect(h.frames.get(100)?.notices.at(-1)).toMatchObject({ reason: 'unavailable' });
  });
  it('never refunds a cooldown the store declined to book', async () => {
    const h = setup();
    await flush();
    await h.service.command(h.a, { type: 'summon', linkId: 20, expectedRevision: 0 });
    const request = h.frames.get(200)!.notices.at(-1)!;
    if (request.type !== 'summon') throw new Error('missing request');
    vi.mocked(h.store.summon).mockResolvedValue(null);
    await h.service.command(h.b, {
      type: 'answerSummon',
      requestId: request.requestId,
      accept: true,
    });
    expect(h.host.summon).not.toHaveBeenCalled();
    expect(h.store.refundSummon).not.toHaveBeenCalled();
    expect(h.frames.get(100)?.notices.at(-1)).toMatchObject({ reason: 'unavailable' });
  });
  it('does not summon across a changed session or restricted destination', async () => {
    const h = setup();
    await flush();
    await h.service.command(h.a, { type: 'summon', linkId: 20, expectedRevision: 0 });
    const request = h.frames.get(200)!.notices.at(-1)!;
    if (request.type !== 'summon') throw new Error('missing request');
    h.host.canSummon = () => false;
    await h.service.command(h.b, {
      type: 'answerSummon',
      requestId: request.requestId,
      accept: true,
    });
    expect(h.store.summon).not.toHaveBeenCalled();
    expect(h.host.summon).not.toHaveBeenCalled();
  });
  it('quarantines an ambiguous reward commit without live projection', async () => {
    const h = setup();
    await flush();
    h.store.mutate = vi.fn(async () => {
      throw new ReferralCommitAmbiguous('unknown');
    });
    await h.service.command(h.a, { type: 'start', linkId: 20, expectedRevision: 0 });
    expect(h.host.quarantine).toHaveBeenCalledWith(h.a, 'ambiguous', 'referral reward');
  });
  it('requires an issued keyset cursor and does not run reads from idle snapshots', async () => {
    const h = setup();
    await flush();
    const reads = vi.mocked(h.store.page).mock.calls.length;
    await h.service.page(h.a, 999);
    expect(vi.mocked(h.store.page).mock.calls.length).toBe(reads);
    await flush();
    expect(vi.mocked(h.store.page).mock.calls.length).toBe(reads);
  });
  it('captures quest party membership before asynchronous database reads', async () => {
    const h = setup();
    await flush();
    await h.service.command(h.a, { type: 'start', linkId: 20, expectedRevision: 0 });
    await h.service.command(h.a, {
      type: 'respond',
      linkId: 20,
      expectedRevision: h.card().revision,
      accept: true,
    });
    await h.service.command(h.b, {
      type: 'respond',
      linkId: 20,
      expectedRevision: h.card().revision,
      accept: true,
    });
    h.context.characters[0].completedQuestIds = ['q_ps_set_sail'];
    const participants = h.context.characters.map((c, i) => ({ ...c, pid: i + 1 }));
    h.service.observe({
      type: 'referralEvidence',
      kind: 'quest',
      participants,
      questId: 'q_ps_set_sail',
      characterId: 100,
    });
    h.context.characters[0].partyId = null;
    await flush();
    expect(h.card().participants[0].credited).toBe(1);
    expect(h.card().participants[1].credited).toBe(0);
  });
  it('rotates a failed evidence entry so another milestone can make progress', async () => {
    const h = setup();
    await flush();
    vi.mocked(h.store.pairs).mockRejectedValueOnce(new Error('temporary database failure'));
    const participants = h.context.characters.map((c, i) => ({ ...c, pid: i + 1 }));
    h.service.observe({
      type: 'referralEvidence',
      kind: 'quest',
      participants,
      questId: 'q_ps_set_sail',
      characterId: 100,
    });
    await flush();
    h.service.observe({
      type: 'referralEvidence',
      kind: 'quest',
      participants,
      questId: 'q_hollow',
      characterId: 100,
    });
    await flush();
    expect(h.host.onError).toHaveBeenCalledOnce();
    expect(h.store.mutate).toHaveBeenCalledOnce();
  });
  it('does not mark ordinary page reads as a critical inventory transaction', async () => {
    const h = setup();
    await flush();
    let release: (value: ReferralPage) => void = () => {};
    h.store.page = () =>
      new Promise((resolve) => {
        release = resolve;
      });
    const read = h.service.page(h.a);
    expect(h.service.isBusy(10)).toBe(false);
    release({ links: [], nextCursor: null, completedFriends: 0, rewardedTiers: [], readyCount: 0 });
    await read;
  });
  it('drains a thousand initial pages from admission completions with at most four database jobs', async () => {
    const h = setup();
    h.service.stop();
    const sessions = Array.from({ length: 1000 }, (_, i) => ({
      ...h.a,
      pid: 1000 + i,
      accountId: 1000 + i,
      characterId: 1000 + i,
    }));
    let reads = 0,
      inFlight = 0,
      maxInFlight = 0;
    h.host.sessionForAccount = (id) => sessions.find((s) => s.accountId === id) ?? null;
    h.host.character = (s) => ({
      accountId: s.accountId,
      characterId: s.characterId,
      name: s.name,
      level: 1,
      completedQuestIds: [],
      partyId: null,
    });
    h.store.page = async () => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await Promise.resolve();
      inFlight--;
      reads++;
      return { links: [], nextCursor: null, completedFriends: 0, rewardedTiers: [], readyCount: 0 };
    };
    const service = new ReferralGameServices(h.host, h.store);
    services.push(service);
    for (const session of sessions) service.attach(session);
    await flush();
    await flush();
    expect(reads).toBe(1000);
    expect(maxInFlight).toBeLessThanOrEqual(4);
  });
  it('measures synchronous work with a thousand stored links, fifty visible cards and a full evidence queue', async () => {
    const h = setup();
    await flush();
    const samples: number[] = [];
    h.host.observeCost = (ms) => {
      samples.push(ms);
    };
    const history = Array.from({ length: 1000 }, (_, i) => ({
      card: createReferralCard(20 + i, 10, 20 + i),
      summonAt: [0, 0] as const,
    }));
    h.store.page = async () => ({
      links: history.slice(0, 50),
      nextCursor: 69,
      completedFriends: 0,
      rewardedTiers: [],
      readyCount: 0,
    });
    for (let i = 0; i < 50; i++) await h.service.page(h.a);
    expect(h.frames.get(100)?.links).toHaveLength(50);
    const publish = [...samples].sort((a, b) => a - b);
    samples.length = 0;
    let release: () => void = () => {};
    h.store.pairs = () =>
      new Promise((resolve) => {
        release = () => resolve([]);
      });
    const participants = h.context.characters.map((c, i) => ({ ...c, pid: i + 1 }));
    for (let i = 0; i < 512; i++)
      h.service.observe({
        type: 'referralEvidence',
        kind: 'quest',
        participants,
        questId: `benchmark_${i}`,
        characterId: 100,
      });
    const queued = [...samples].sort((a, b) => a - b);
    process.stdout.write(
      'Referral bounded synchronous CPU ms ' +
        JSON.stringify({
          storedLinks: history.length,
          visibleCards: 50,
          evidence: 512,
          publishP50: publish[Math.floor(publish.length / 2)],
          publishMax: publish.at(-1),
          queueP50: queued[Math.floor(queued.length / 2)],
          queueMax: queued.at(-1),
        }) +
        '\n',
    );
    expect(publish.length).toBeGreaterThanOrEqual(50);
    expect(queued.length).toBe(512);
    expect(h.host.quarantine).not.toHaveBeenCalled();
    h.service.observe({
      type: 'referralEvidence',
      kind: 'quest',
      participants,
      questId: 'benchmark_overflow',
      characterId: 100,
    });
    expect(h.host.quarantine).toHaveBeenCalledTimes(2);
    h.store.pairs = async () => [];
    release();
    await flush();
  });
});
