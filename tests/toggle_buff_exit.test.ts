import { describe, expect, it } from 'vitest';
import { leavingRestrictedToggle } from '../src/sim/combat/toggle_buff';
import { ABILITIES } from '../src/sim/data';

// The exit press of a restricted toggle skips the combat/instance gate. Ember Form
// lost its dungeon flag (it now follows the mount rule), so the exit must key on it
// being an action-locking form, while stealth-style toggles keep their combat gate.
describe('leavingRestrictedToggle', () => {
  it('lets a worn Ember Form toggle off without the dungeon flag', () => {
    const ember = ABILITIES.fireball_form;
    expect(ember.requiresOutsideInstance).toBeUndefined();
    expect(leavingRestrictedToggle(ember, [{ id: 'fireball_form' }])).toBe(true);
    expect(leavingRestrictedToggle(ember, [])).toBe(false);
  });

  it('keeps the combat gate on worn out-of-combat toggles that are not forms', () => {
    for (const id of ['stealth', 'prowl', 'tactical_camo']) {
      const def = ABILITIES[id];
      expect(def.requiresOutOfCombat, id).toBe(true);
      expect(leavingRestrictedToggle(def, [{ id }]), id).toBe(false);
    }
  });

  it('still treats any toggle with the dungeon flag as a restricted exit', () => {
    const flagged = { ...ABILITIES.stealth, requiresOutsideInstance: true };
    expect(leavingRestrictedToggle(flagged, [{ id: 'stealth' }])).toBe(true);
  });
});
