// Cinder Grip has no limit to its stacks (the owner's call of 2026-11-30).
// Capped at 10, a tank who never swapped settled at about 150 Fire a second,
// which two healers hold, so the grip never forced the swap. This drives the
// real fight: the guardian's own landed swings keep stacking past the old cap,
// and the burn keeps the tier's per-stack value at every count.
import { describe, expect, it } from 'vitest';
import { MOBS } from '../src/sim/data';
import {
  HEAT_AURAS,
  HEAT_DIFFICULTY,
  HEAT_TUNING as T,
} from '../src/sim/encounters/smith_heart/heat_ids';
import { heatFight } from './helpers/heat_fight';

const OLD_CAP = 10;

describe("Smith's Heart: the Heat's Cinder Grip has no stack limit", () => {
  it('the template sets no limit', () => {
    expect(MOBS.heart_heat_guardian.stackPoison?.maxStacks).toBe(Number.POSITIVE_INFINITY);
    expect(T.gripSwap).toBe(5);
  });

  it("the guardian's landed swings stack it past the old cap of 10", () => {
    const f = heatFight(3);
    f.dev('/dev heart heat pull');
    const tank = f.players[0];
    f.boss().threat.set(tank.id, 1e6);
    f.tick(2);
    const st = f.state();
    if (!st) throw new Error('no fight');
    // Only the swings: no Basalt Fist or Hearth Flare in the way.
    st.fistTimer = 999;
    st.flareTimer = 999;
    const grip = () => tank.auras.find((x) => x.id === HEAT_AURAS.grip);
    for (let i = 0; i < 20 * 120 && (grip()?.stacks ?? 0) <= OLD_CAP + 1; i++) f.tick(1);
    const a = grip();
    if (!a) throw new Error('no grip');
    expect(a.stacks ?? 0).toBeGreaterThan(OLD_CAP + 1);
    // The burn is still the tier's per-stack value times the stacks.
    expect(a.value).toBe(HEAT_DIFFICULTY.normal.gripPerTick * (a.stacks ?? 0));
  });
});
