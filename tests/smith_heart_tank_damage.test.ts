// The Smith's Heart's tank-swap hits carry real tank damage on Normal (the
// tank-damage pass of 2026-11-25). The dev parses of 2026-11-25 had the
// guardians' main tank taking about 52 to 65 damage a second (absorbs
// counted) against about 88 for a similarly geared protection paladin on a
// normal Crucible boss (Varkhul), with the gap in tank-directed ability damage:
// Hammer's Weight landed about 300, Bellows Blow and Thunder Lash about 200,
// and Tempering Strike never hit the tank at all (its arc strikes the others).
// These pins hold the floor of that pass so a later retune that quietly
// drops the tank back to pocket change has to say so here.
import { describe, expect, it } from 'vitest';
import { BREATH_DIFFICULTY, BREATH_TUNING } from '../src/sim/encounters/smith_heart/breath_ids';
import { COUNCIL_DIFFICULTY, COUNCIL_TUNING } from '../src/sim/encounters/smith_heart/council_ids';
import { QUENCH_DIFFICULTY, QUENCH_TUNING } from '../src/sim/encounters/smith_heart/quench_ids';

const avg = (min: number, max: number, mult: number) => ((min + max) / 2) * mult;

describe("Smith's Heart: Normal's tank-swap hits", () => {
  it("Hammer's Weight is a heavy blow: at least six of the Guardian's own swings", () => {
    const r = COUNCIL_DIFFICULTY.normal;
    // landWeight: weightMult x damageMult over the swing the weapon already carries.
    expect((COUNCIL_TUNING.weightMult * r.damageMult) / r.swingMult).toBeGreaterThanOrEqual(6);
  });

  it('Bellows Blow and Thunder Lash each land about 1,000 Nature before resistances', () => {
    const m = BREATH_DIFFICULTY.normal.damageMult;
    expect(avg(BREATH_TUNING.blowHitMin, BREATH_TUNING.blowHitMax, m)).toBeGreaterThanOrEqual(900);
    expect(avg(BREATH_TUNING.thunderMin, BREATH_TUNING.thunderMax, m)).toBeGreaterThanOrEqual(900);
    // Its bar every 10 s; with the throw and the calm one lands about every 18 s.
    expect(BREATH_TUNING.blowEvery).toBeLessThanOrEqual(10);
    expect(BREATH_TUNING.thunderEvery).toBeLessThanOrEqual(10);
  });

  it('Tempering Strike hits the tank it tempers for about 400 Frost', () => {
    const m = QUENCH_DIFFICULTY.normal.damageMult;
    expect(QUENCH_TUNING.temperHitMin).toBeGreaterThan(0);
    expect(QUENCH_TUNING.temperHitMax).toBeGreaterThanOrEqual(QUENCH_TUNING.temperHitMin);
    expect(avg(QUENCH_TUNING.temperHitMin, QUENCH_TUNING.temperHitMax, m)).toBeGreaterThanOrEqual(
      350,
    );
  });
});
