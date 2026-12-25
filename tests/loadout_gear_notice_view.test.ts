// The chat lines a loadout switch prints for its gear (src/ui/loadout_gear_notice_view.ts).

import { describe, expect, it } from 'vitest';
import { HUD_LOG } from '../src/ui/hud_tones';
import { type LoadoutGearResult, loadoutGearNotice } from '../src/ui/loadout_gear_notice_view';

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

  it('prints one line per reason, then links the pieces', () => {
    const lines = loadoutGearNotice(
      result({
        equipped: 6,
        notHeld: 2,
        copyGone: 3,
        takenByOtherSlot: 4,
        blocked: 5,
        missed: ['wyrmfall_pendant', 'no_such_item'],
      }),
    );
    expect(lines.map((line) => line.text)).toEqual([
      'Restored 6 gear pieces from this build.',
      "You no longer have 2 of this build's saved pieces.",
      '3 saved pieces were not the copy this build pinned.',
      expect.stringContaining('4 '),
      '5 saved pieces could not be equipped.',
      'Not equipped: [[i:wyrmfall_pendant]] and no_such_item',
    ]);
    expect(lines.map((line) => line.color)).toEqual([
      HUD_LOG.NOTICE,
      ...Array(5).fill(HUD_LOG.SHORTFALL),
    ]);
  });

  it('survives a realm that does not send the newer fields', () => {
    const old = result({ equipped: 1 }) as Partial<LoadoutGearResult>;
    delete old.blocked;
    delete old.missed;
    expect(loadoutGearNotice(old as LoadoutGearResult)).toHaveLength(1);
  });
});
