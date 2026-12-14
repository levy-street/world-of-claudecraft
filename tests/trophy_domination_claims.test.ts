// The TROPHY_RECIPES header's domination and exclusion claims, RECOMPUTED.
//
// The 11l-RUNG EXCLUSION RECORD in src/sim/content/recipes.ts explains, one
// trophy id at a time, why a junk drop got no consumer recipe: either no
// uncrafted item of the right register sits in its value band, or every one that
// does is strictly dominated by a row the trainer already teaches. Those are
// numeric selections over ALL_RECIPES and ITEMS, and nothing checked them,
// because the outcome each one asserts is the ABSENCE of a row. The header says
// so itself about the weapon band: "the counts below were measured 2026-08-24
// and no test pins them, so re-derive them when a weapon lands in the band."
// This file is that re-derivation, so a stronger uncrafted in-band weapon reds
// here instead of leaving a paragraph of prose quietly false.
//
// It is the sibling of tests/helpers/adopted_trophy_ids.test.ts, which pins the
// derivation of WHICH trophies were adopted; this pins the reasoning behind the
// ones that were not.
//
// THE JEWELCRAFTING CLAIM WAS AMENDED at masterwrought Phase 19
// (qr-19-jewelcrafting-exclusion-stale, 2026-09-01), and its arm below pins the
// live census the amended record now states.
import { describe, expect, it } from 'vitest';
import { ALL_RECIPES } from '../src/sim/content/recipes';
import { ITEMS } from '../src/sim/data';
import { expectedStatBudget } from '../src/sim/item_level';
import type { ItemDef } from '../src/sim/types';
import { expectDefined } from './helpers/defined';

/** Everything a shipped recipe produces, trophy rows included: the header's own
 *  "uncrafted" predicate (recipeForResultItem) read over the merged table. */
const CRAFTED = new Set(ALL_RECIPES.map((r) => r.resultItemId));

/** Uncrafted, and authored: a generated heroic variant is not an authorable
 *  trophy output, and counting them would drift the census with generation. */
function uncrafted(def: ItemDef): boolean {
  return !CRAFTED.has(def.id) && def.heroicOf === undefined && def.heroic !== true;
}

/** The header's band shape: strictly above the trophy's sellValue, at most the
 *  rung's crafted-output ceiling. */
function inBand(def: ItemDef, trophyValue: number, ceiling: number): boolean {
  return def.sellValue > trophyValue && def.sellValue <= ceiling;
}

/** The dps derivation the header prints, and the one item_level.ts uses. */
function dps(def: ItemDef): number {
  return def.weapon ? (def.weapon.min + def.weapon.max) / 2 / def.weapon.speed : 0;
}

/** A caster weapon carries a caster primary or spell power; everything else in
 *  the band is a physical row. The header splits the weapon census this way. */
function isCasterWeapon(def: ItemDef): boolean {
  return (def.stats?.int ?? 0) > 0 || (def.stats?.spi ?? 0) > 0 || (def.spellPower ?? 0) > 0;
}

function pool(predicate: (def: ItemDef) => boolean): ItemDef[] {
  return Object.values(ITEMS)
    .filter((def) => uncrafted(def) && predicate(def))
    .sort((a, b) => (a.id < b.id ? -1 : 1));
}

describe('the chipped tusk weaponcrafting exclusion, recomputed', () => {
  // "of the 25 uncrafted weapons with sellValue in (15, 460], the 18 physical
  // rows are strictly dominated by the trainer's OWN rung-25 row
  // recipe_whetted_iron_dirk ... The 7 caster rows have no rung-25 comparand,
  // since weaponcrafting serves casters only at rung 50, where
  // recipe_elderwood_battle_staff dominates all seven."
  const band = () => pool((d) => d.kind === 'weapon' && inBand(d, 15, 460));

  it('the band still holds 25 weapons, 18 physical and 7 caster', () => {
    const weapons = band();
    expect(weapons.length, 'uncrafted weapons in (15, 460]').toBe(25);
    expect(weapons.filter((d) => !isCasterWeapon(d)).length, 'physical rows').toBe(18);
    // The caster half by ID, not just by count: the split is what decides which
    // comparand each row is judged against, so a row crossing it must be seen.
    expect(weapons.filter(isCasterWeapon).map((d) => d.id)).toEqual([
      'apprentice_staff',
      'corpse_candle_focus',
      'drovers_staff',
      'fenreed_staff',
      'hickory_shortstaff',
      'staff_of_drowned_prayers',
      'voss_sanctified_mace',
    ]);
  });

  it('no in-band PHYSICAL row reaches the trainer dirk, on the header numbers', () => {
    const dirk = ITEMS.whetted_iron_dirk;
    // The comparand's own figures, pinned as literals: the claim is about THIS
    // dirk, and a retune of it silently rewrites the whole exclusion.
    expect(dps(dirk).toFixed(1), 'dirk dps').toBe('11.1');
    expect(dirk.stats, 'dirk stats').toEqual({ agi: 5, sta: 2 });
    expect(dirk.requiredClass, 'the dirk carries no class lock').toBeUndefined();
    expect(CRAFTED.has(dirk.id), 'the dirk is the trainer row it claims to be').toBe(true);
    const stronger = band()
      .filter((d) => !isCasterWeapon(d) && dps(d) >= dps(dirk))
      .map((d) => `${d.id} (${dps(d).toFixed(2)} dps)`);
    expect(
      stronger,
      `these uncrafted physical weapons now match or beat the dirk: ${stronger.join(', ')}`,
    ).toEqual([]);
  });

  it('no in-band CASTER row reaches the rung-50 battle staff', () => {
    const staff = ITEMS.elderwood_battle_staff;
    expect(staff.quality, 'the staff is the rare rung-50 row').toBe('rare');
    // The stamina baseline model (src/sim/item_budget.ts) added the staff's
    // free caster baseline (int/spi, no str/agi) on top of its line.
    expect(staff.stats, 'staff stats').toEqual({ int: 9, spi: 4, sta: 3 });
    expect(dps(staff).toFixed(2), 'staff dps').toBe('8.33');
    expect(staff.requiredClass, 'the staff carries no class lock').toBeUndefined();
    const stronger = band()
      .filter((d) => isCasterWeapon(d) && dps(d) >= dps(staff))
      .map((d) => `${d.id} (${dps(d).toFixed(2)} dps)`);
    expect(stronger, `these uncrafted caster weapons now match the staff`).toEqual([]);
    // Non-vacuity: the sweep really ran over caster rows with real weapons, so
    // an empty result is a comparison and not an empty set.
    expect(
      band()
        .filter(isCasterWeapon)
        .every((d) => dps(d) > 0),
    ).toBe(true);
  });
});

describe('the cracked fetish inscription exclusion, recomputed', () => {
  // "its one in-register uncrafted output, valefire_lantern ... is strictly
  // dominated by the trainer's OWN rows recipe_goldleaf_folio and
  // recipe_silverleaf_primer ... No other uncrafted caster offhand sits in
  // (14, 178]".
  const CASTER_LOCK = ['mage', 'priest', 'warlock', 'shaman', 'paladin', 'druid'];

  it('exactly one uncrafted CASTER offhand sits in the band', () => {
    const inBandOffhands = pool((d) => d.kind === 'held_offhand' && inBand(d, 14, 178));
    const caster = inBandOffhands.filter(
      (d) => (d.stats?.int ?? 0) > 0 || (d.stats?.spi ?? 0) > 0 || (d.spellPower ?? 0) > 0,
    );
    expect(
      caster.map((d) => d.id),
      'in-register uncrafted offhands',
    ).toEqual(['valefire_lantern']);
    // The register filter is what narrows it, not the band: the hunter quiver
    // the header names IS in the band and is excluded by register, so a test
    // that dropped the register check would read two and still look right.
    expect(inBandOffhands.map((d) => d.id).sort()).toEqual([
      'moggers_hide_quiver',
      'valefire_lantern',
    ]);
    expect(ITEMS.moggers_hide_quiver.requiredClass, 'the quiver is hunter-locked').toEqual([
      'hunter',
    ]);
  });

  it('the lantern is strictly dominated by both trainer rows, axis by axis', () => {
    const lantern = ITEMS.valefire_lantern;
    const folio = ITEMS.goldleaf_folio;
    const primer = ITEMS.silverleaf_primer;
    for (const [name, dominator] of [
      ['folio', folio],
      ['primer', primer],
    ] as const) {
      expect(CRAFTED.has(dominator.id), `${name} is a trainer row`).toBe(true);
      expect(dominator.slot, `${name} slot`).toBe(lantern.slot);
      expect(dominator.quality, `${name} quality`).toBe(lantern.quality);
      expect(dominator.requiredClass, `${name} lock`).toEqual(CASTER_LOCK);
      // MORE stats and CHEAPER, which is the "strictly dominated" the header
      // claims: the lantern's only winning axis is its own sellValue.
      const sum = (d: ItemDef) => (d.stats?.int ?? 0) + (d.stats?.spi ?? 0);
      expect(sum(dominator), `${name} out-stats the lantern`).toBeGreaterThan(sum(lantern));
      expect(dominator.sellValue, `${name} is cheaper`).toBeLessThan(lantern.sellValue);
    }
    expect(lantern.requiredClass, 'the lantern lock').toEqual(CASTER_LOCK);
  });
});

describe('the bogiron nugget armorcrafting exclusion, recomputed', () => {
  // "hobnail_boots ... is strictly dominated by the trainer's OWN rung-0 row
  // recipe_coppermail_sabatons ... No other uncrafted mail foot sits in
  // (12, 100]".
  it('exactly one uncrafted mail foot sits in the band, and the sabatons beat it', () => {
    const inBandFeet = pool(
      (d) =>
        d.kind === 'armor' &&
        (d as { armorType?: string }).armorType === 'mail' &&
        d.slot === 'feet' &&
        inBand(d, 12, 100),
    );
    expect(inBandFeet.map((d) => d.id)).toEqual(['hobnail_boots']);
    const boots = ITEMS.hobnail_boots;
    const sabatons = ITEMS.coppermail_sabatons;
    expect(CRAFTED.has(sabatons.id), 'the sabatons are a trainer row').toBe(true);
    expect(sabatons.slot).toBe(boots.slot);
    expect((sabatons as { armorType?: string }).armorType).toBe(
      (boots as { armorType?: string }).armorType,
    );
    expect(sabatons.quality).toBe(boots.quality);
    expect(sabatons.stats?.armor ?? 0, 'sabatons armour').toBeGreaterThan(boots.stats?.armor ?? 0);
    // Neither carries a stat, so armour is the whole comparison and the
    // domination is total rather than one-axis.
    for (const stat of ['str', 'agi', 'sta', 'int', 'spi'] as const) {
      expect(boots.stats?.[stat] ?? 0, `boots ${stat}`).toBe(0);
      expect(sabatons.stats?.[stat] ?? 0, `sabatons ${stat}`).toBe(0);
    }
  });
});

describe('the jewelcrafting exclusion, recomputed: the amended census', () => {
  it('the neck and ring census holds at the amended figures', () => {
    // The header's census was RULED and amended at masterwrought Phase 19
    // (qr-19-jewelcrafting-exclusion-stale, 2026-09-01): the pool is 34 rows,
    // not 25, the high half is 24 rows rather than 16, and one row sits inside
    // the band the original sentence called empty. All four jewelcrafting
    // exclusions stand on the narrower ground the amendment states: the one
    // in-band row is mother_of_pearl, the Proving Shore keepsake ring, a
    // tutorial quest reward rather than a jewelcrafting-register output, and
    // dominated by the trainer's own rung-0 rings besides. This arm is the
    // derivation the record defers to, so these four numbers are re-derived
    // here and never pasted from prose: a second row landing in the band reds
    // this arm instead of leaving the amendment quietly false.
    // RE-DERIVED for the Mirefen world boss: the pool is 37 rows, not 34, and
    // the high half is 27 rather than 24. Balgath adds three uncrafted pieces,
    // all of them well above the 460 ceiling, so all three land in the high
    // half and NONE of them lands in the band: loomshard_eye (neck, epic,
    // 8,400), mirelight_locket (neck, rare, 1,200) and foremans_wage_band
    // (ring, rare, 1,150). The honor count is untouched at 9, because none of
    // the three is honor stock. The amendment's load-bearing claim is the
    // one-row band below, and it still holds.
    const jewelry = pool((d) => d.kind === 'armor' && (d.slot === 'neck' || d.slot === 'ring'));
    // 34 to 40 and 24 to 30 at the wq-reputation merge: the six faction
    // quartermaster necks and rings (content/faction_vendors.ts) all sell above
    // 600 and none sits inside the band, so the one-row amendment holds.
    // 40 to 47 and 30 to 37 at the faction ladder rework: thirteen faction
    // jewels now (a neck and a ring per lower tier, the Champion gap jewels),
    // every one selling above 600 and none inside the band, same amendment.
    // 47 to 62 and 37 to 52 at the 2026-09-28 release/v0.44.0 merge into
    // feature/buried-hoards: the fifteen Buried Hoard jewels (content/hoard_loot.ts,
    // five neck and ring bases at the rare, epic and legendary tiers) all sell
    // above 600 (4950, 11000, 15400) and none sits inside the band, same amendment.
    // 65 and 55 with the Mirefen world-boss branch's three jewels, all selling above
    // 600 and none inside the band.
    // The eight restored Season 2 jewels have zero sell value: 73 total, 17 honor pieces.
    // RE-MEASURED for the Riftforged Band rows: riftforged_band (ring, epic;
    // src/sim/content/rift/band_items.ts) is a new uncrafted ring (no recipe
    // row outputs it; the jewelcrafting rows make its Band Frame and Bezel
    // Clasp, not the ring). It is never vendor-sold (sell value 0), so 73 to 74
    // and 17 to 18 at zero, while the above-600 count and the one-row
    // amendment hold.
    expect(jewelry.length, 'uncrafted neck and ring pool').toBe(74);
    expect(jewelry.filter((d) => d.sellValue === 0).length, 'honor pieces at 0').toBe(18);
    expect(jewelry.filter((d) => d.sellValue > 600).length, 'pieces above 600').toBe(55);
    // Exactly one row sits here, and the amended record names it.
    expect(
      jewelry.filter((d) => inBand(d, 25, 460)).map((d) => d.id),
      'uncrafted neck/ring inside the rung ceiling band, the amended one-row set',
    ).toEqual(['mother_of_pearl']);
    expect(ITEMS.mother_of_pearl.sellValue, 'the in-band row value').toBe(50);
  });

  it('the in-band row is dominated by the trainer rings, the amendment load-bearing half', () => {
    // The census counts alone do NOT justify keeping the two output
    // exclusions: what justifies them is that the one in-band row is a
    // tutorial keepsake dominated by jewelcrafting's OWN rung-0 output. That
    // was prose only until this arm, in the one file whose stated purpose is
    // that a paragraph of prose is not quietly false. Derived, not pasted: a
    // re-stat or re-price of either trainer ring, or of the keepsake, reds.
    const keepsake = expectDefined(ITEMS.mother_of_pearl);
    const signet = expectDefined(ITEMS.riveted_iron_signet);
    const loop = expectDefined(ITEMS.etched_iron_loop);
    const points = (d: { stats?: Record<string, number> }): number =>
      Object.values(d.stats ?? {}).reduce((a, b) => a + b, 0);
    // The keepsake spreads five points one per stat. riveted_iron_signet is
    // physical, so the stamina baseline model (src/sim/item_budget.ts) keeps
    // its baseline inside the line and it still pays four points;
    // etched_iron_loop is a caster ring, so the model adds its free baseline
    // on top and its total now matches the keepsake's five. Either way, each
    // trainer ring concentrates three of its points in ONE primary against
    // the keepsake's flat one-per-stat spread, which is what "dominated"
    // means here and why the spread loses even where the total does not.
    expect(points(keepsake), 'keepsake total points').toBe(5);
    expect(Math.max(...Object.values(keepsake.stats ?? {})), 'keepsake best stat').toBe(1);
    for (const [ring, primary] of [
      [signet, 'str'],
      [loop, 'int'],
    ] as const) {
      // riveted_iron_signet is physical (its baseline lives inside the line,
      // per the stamina baseline model in src/sim/item_budget.ts) so its total
      // is still the bare budget; etched_iron_loop is a caster ring (int/spi,
      // no str/agi) so the model adds its free baseline on top, one point
      // higher. expectedStatBudget derives each ring's own total from its
      // live item level, independent of its authored stats, so this stays a
      // real check rather than a restated literal.
      expect(points(ring), `${ring.id} total points`).toBe(expectedStatBudget(ring));
      expect(ring.stats?.[primary], `${ring.id} focused primary`).toBe(3);
      expect(ring.sellValue, `${ring.id} sell value`).toBe(46);
      // The claim is domination by jewelcrafting's OWN rung-0 output, so the
      // ring being a CRAFTED row is half of it and was unchecked at first
      // draft. The sibling sabatons arm in this file pins its analogue the
      // same way. (The 3 > 1 comparison that sat here is gone: both operands
      // are pinned exactly above, so it could never fail.)
      expect(CRAFTED.has(ring.id), `${ring.id} is a crafted trainer row`).toBe(true);
    }
  });
});
