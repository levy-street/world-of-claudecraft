// partyIncomingHealsOf (src/sim/social/party_incoming_heals.ts), moved out of
// the Sim: a party member casting a heal or HoT on another member adds the
// heal's average (or the HoT's total) to that target; casts outside the party,
// non-heals and unknown abilities add nothing; two healers on one target sum.

import { describe, expect, it } from 'vitest';
import type { SimContext } from '../src/sim/sim_context';
import { partyIncomingHealsOf } from '../src/sim/social/party_incoming_heals';

type Effect = { type: string; min?: number; max?: number; total?: number };

function ctx(
  casters: {
    id: number;
    casting?: string;
    target?: number | null;
    known?: Record<string, Effect[]>;
  }[],
): SimContext {
  const entities = new Map<number, unknown>();
  const players = new Map<number, unknown>();
  for (const c of casters) {
    entities.set(c.id, {
      id: c.id,
      castingAbility: c.casting ?? null,
      castTargetId: c.target ?? null,
    });
    players.set(c.id, {
      known: Object.entries(c.known ?? {}).map(([id, effects]) => ({ def: { id }, effects })),
    });
  }
  return { entities, players } as unknown as SimContext;
}

describe('partyIncomingHealsOf', () => {
  it('adds a heal average and a HoT total to the party target, summing healers', () => {
    const heals = partyIncomingHealsOf(
      ctx([
        {
          id: 1,
          casting: 'mend',
          target: 3,
          known: { mend: [{ type: 'heal', min: 10, max: 21 }] },
        },
        { id: 2, casting: 'renew', target: 3, known: { renew: [{ type: 'hot', total: 40 }] } },
        { id: 3 },
      ]),
      [1, 2, 3],
    );
    expect([...heals]).toEqual([[3, 16 + 40]]);
  });

  it('ignores a target outside the party, a damage cast, an unknown ability and no cast', () => {
    const heals = partyIncomingHealsOf(
      ctx([
        {
          id: 1,
          casting: 'mend',
          target: 9,
          known: { mend: [{ type: 'heal', min: 10, max: 10 }] },
        },
        {
          id: 2,
          casting: 'smite',
          target: 1,
          known: { smite: [{ type: 'damage', min: 5, max: 5 }] },
        },
        { id: 3, casting: 'mystery', target: 1, known: {} },
        {
          id: 4,
          casting: 'mend',
          target: null,
          known: { mend: [{ type: 'heal', min: 1, max: 1 }] },
        },
      ]),
      [1, 2, 3, 4],
    );
    expect(heals.size).toBe(0);
  });
});
