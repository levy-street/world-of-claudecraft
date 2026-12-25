// The chat lines a loadout switch prints for its gear (src/ui/loadout_gear_notice.ts).

import { describe, expect, it } from 'vitest';
import { type LoadoutGearResult, loadoutGearNotice } from '../src/ui/loadout_gear_notice';

const result = (over: Partial<LoadoutGearResult>): LoadoutGearResult =>
  ({
    type: 'loadoutGearResult',
    equipped: 0,
    alreadyWorn: 0,
    notHeld: 0,
    copyGone: 0,
    takenByOtherSlot: 0,
    blocked: 0,
    missed: [],
    ...over,
  }) as LoadoutGearResult;

describe('loadoutGearNotice', () => {
  it('says nothing when every piece was already worn', () => {
    expect(loadoutGearNotice(result({ alreadyWorn: 13 }))).toEqual([]);
  });

  it('prints one line per reason, then names the pieces', () => {
    const lines = loadoutGearNotice(
      result({ equipped: 2, notHeld: 1, blocked: 1, missed: ['no_such_a', 'no_such_b'] }),
    ).map((line) => line.text);
    expect(lines).toEqual([
      'Restored 2 gear pieces from this build.',
      "You no longer have 1 of this build's saved pieces.",
      '1 saved pieces could not be equipped.',
      'Not equipped: no_such_a no_such_b',
    ]);
  });

  it('survives a realm that does not send the newer fields', () => {
    const old = result({ equipped: 1 }) as Partial<LoadoutGearResult>;
    delete old.blocked;
    delete old.missed;
    expect(loadoutGearNotice(old as LoadoutGearResult)).toHaveLength(1);
  });
});
