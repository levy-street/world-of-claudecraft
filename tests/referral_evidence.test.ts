import { describe, expect, it } from 'vitest';
import { QUESTS } from '../src/sim/data';
import { turnInQuestCore } from '../src/sim/quests/quest_commands';
import { emitReferralBossEvidence, emitReferralQuestEvidence } from '../src/sim/referral_evidence';
import { referralRewardState } from '../src/sim/referral_reward_state';
import { Sim } from '../src/sim/sim';
import type { SimContext } from '../src/sim/sim_context';
import type { Entity } from '../src/sim/types';

function world() {
  const sim = new Sim({ seed: 42, playerClass: 'warrior', noPlayer: true });
  const a = sim.addPlayer('warrior', 'One', { characterId: 11 });
  const b = sim.addPlayer('priest', 'Two', { characterId: 22 });
  sim.meta(a)!.accountId = 1;
  sim.meta(b)!.accountId = 2;
  sim.partyInvite(b, a);
  sim.partyAccept(b);
  return { sim, a, b, ctx: (sim as unknown as { ctx: SimContext }).ctx };
}
describe('authoritative referral evidence', () => {
  it('finder groups name everyone new to the base party as joined', () => {
    const { sim, a, b, ctx } = world();
    const add = (cls: 'mage' | 'rogue' | 'hunter', name: string, id: number) => {
      const pid = sim.addPlayer(cls, name, { characterId: id });
      sim.meta(pid)!.accountId = id;
      return pid;
    };
    const c = add('mage', 'Three', 33);
    const d = add('rogue', 'Four', 44);
    const e = add('hunter', 'Five', 55);
    // A second premade (c, d) merges into the base premade (a, b), plus one solo (e).
    sim.partyInvite(d, c);
    sim.partyAccept(d);
    const formed = ctx.formDungeonFinderGroup(
      [
        { partyId: ctx.partyOf(a)!.id, leaderPid: a, members: [a, b] },
        { partyId: ctx.partyOf(c)!.id, leaderPid: c, members: [c, d] },
        { partyId: null, leaderPid: e, members: [e] },
      ],
      { raid: false },
    );
    expect(formed).not.toBeNull();
    const evidence = sim.events.filter((ev) => ev.type === 'referralEvidence').at(-1);
    expect(evidence).not.toHaveProperty('invited');
    expect(evidence).toMatchObject({ kind: 'party', joinedPids: [c, d, e] });
  });
  it('party joins capture stable identities, and disband captures loss of party', () => {
    const { sim, a, b } = world();
    const joined = sim.events.find((e) => e.type === 'referralEvidence');
    expect(joined).toMatchObject({
      kind: 'party',
      invited: true,
      joinedPids: [a, b],
      participants: [
        { accountId: 1, characterId: 11 },
        { accountId: 2, characterId: 22 },
      ],
    });
    // A later accept names only the newcomer, so the grouped pair is not told again.
    const c = sim.addPlayer('mage', 'Three', { characterId: 33 });
    sim.meta(c)!.accountId = 3;
    sim.partyInvite(c, a);
    sim.partyAccept(c);
    expect(sim.events.filter((e) => e.type === 'referralEvidence').at(-1)).toMatchObject({
      kind: 'party',
      invited: true,
      joinedPids: [c],
    });
    sim.partyLeave(c);
    sim.partyLeave(b);
    const left = sim.events.filter((e) => e.type === 'referralEvidence').at(-1);
    expect(left).not.toHaveProperty('invited');
    expect(left).not.toHaveProperty('joinedPids');
    expect(left).toMatchObject({
      kind: 'party',
      participants: expect.arrayContaining([
        {
          pid: a,
          accountId: 1,
          characterId: 11,
          name: 'One',
          level: 1,
          completedQuestIds: [],
          partyId: null,
        },
      ]),
    });
  });
  it('the real quest reward core emits evidence after recording completion', () => {
    const { sim, a, ctx } = world();
    const meta = sim.meta(a)!;
    const questId = 'q_ps_set_sail';
    meta.questLog.set(questId, { questId, state: 'ready', counts: [1] });
    expect(turnInQuestCore(ctx, questId, QUESTS[questId], meta)).toBe(true);
    expect(
      sim.events.find((e) => e.type === 'referralEvidence' && e.kind === 'quest'),
    ).toMatchObject({
      characterId: 11,
      questId,
      participants: [{ completedQuestIds: [questId] }, {}],
    });
  });
  it('quest evidence preserves completion and party at the event time', () => {
    const { sim, a, b, ctx } = world();
    sim.meta(a)!.questsDone.add('q_hollow');
    emitReferralQuestEvidence(ctx, sim.meta(a)!, 'q_hollow');
    const evidence = sim.events.filter((e) => e.type === 'referralEvidence').at(-1);
    sim.meta(a)!.questsDone.clear();
    sim.partyLeave(b);
    expect(evidence).toMatchObject({
      kind: 'quest',
      characterId: 11,
      questId: 'q_hollow',
      participants: [
        { completedQuestIds: ['q_hollow'], partyId: expect.any(Number) },
        { partyId: expect.any(Number) },
      ],
    });
  });
  it('only eligible recipients receive authored boss evidence', () => {
    const { sim, a, ctx } = world();
    sim.events.length = 0;
    emitReferralBossEvidence(
      ctx,
      { templateId: 'morthen' } as Entity,
      [sim.meta(a)!],
      'hollow_crypt',
    );
    expect(sim.events).toMatchObject([
      { kind: 'boss', dungeonId: 'hollow_crypt', participants: [{ characterId: 11 }] },
    ]);
    sim.events.length = 0;
    emitReferralBossEvidence(ctx, { templateId: 'boar' } as Entity, [sim.meta(a)!], 'hollow_crypt');
    expect(sim.events).toEqual([]);
  });
  it('sanitizes and detaches persisted reward receipts', () => {
    const input = {
      referralRewards: { '7': { redeemed: 3 }, bad: { redeemed: 31 }, '8': { redeemed: 99 } },
      referralInviterRewards: 3,
    };
    const result = referralRewardState(input);
    input.referralRewards['7'].redeemed = 31;
    expect(result).toEqual({
      referralRewards: { '7': { redeemed: 3 } },
      referralInviterRewards: 3,
    });
  });
  it('requires an owning dungeon even when the entity has a portal destination', () => {
    const { sim, a, ctx } = world();
    sim.events.length = 0;
    emitReferralBossEvidence(
      ctx,
      { templateId: 'morthen', dungeonId: 'hollow_crypt' } as Entity,
      [sim.meta(a)!],
      undefined,
    );
    expect(sim.events).toEqual([]);
  });
  it('keeps the authored raid activity and the supplied room roster', () => {
    const { sim, a, ctx } = world();
    sim.events.length = 0;
    emitReferralBossEvidence(
      ctx,
      { templateId: 'nythraxis_scourge_of_thornpeak', dungeonId: null } as Entity,
      [sim.meta(a)!],
      'nythraxis_boss_arena',
    );
    expect(sim.events).toMatchObject([
      {
        type: 'referralEvidence',
        kind: 'boss',
        mobId: 'nythraxis_scourge_of_thornpeak',
        activityId: 'nythraxis_boss_arena_normal',
        participants: [{ characterId: 11 }],
      },
    ]);
  });
});
