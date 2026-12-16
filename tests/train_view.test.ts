// Pure view core for the recipe-training window: master-to-station
// resolution, the tri-state row predicate (known / teachable / locked,
// mirroring isRecipeKnown + teachTierMet exactly), the always-present locked
// ladder with its named requirement, the stable sort, fees and
// affordability, and the unknown-master arm. Driven with both a Sim-shaped
// and a ClientWorld-mirror-shaped deps bag (the identity mirror carries the
// same plain fields either way; sim-only junk must be ignored).
import { describe, expect, it } from 'vitest';
import { STATIONS } from '../src/sim/content/professions';
import { COMBO_RECIPES, recipeById, TROPHY_RECIPES } from '../src/sim/content/recipes';
import { ITEMS } from '../src/sim/data';
import { trainingFeeFor } from '../src/sim/professions/training';
import type { ProfessionRecipeRecord } from '../src/sim/professions/types';
import {
  availableTrainCopper,
  buildTrainView,
  isRecipeKnownForViewer,
  isStationMasterNpc,
  type TrainViewDeps,
} from '../src/ui/hud/vendor/train_view';

/** A drop-taught armorcrafting recipe: a PATTERN item teaches it, a trainer
 *  never can (resolveTrain refuses it as train_not_taught_here), and it homes
 *  to the forge, so it rides the same window as the trainer rows below. */
const PATTERN_ONLY_RECIPE = 'recipe_spiritweld_girdle';

// Base deps: nothing learned, no skill, comfortable purse.
function deps(over: Partial<TrainViewDeps> & Record<string, unknown> = {}): TrainViewDeps {
  return {
    stations: STATIONS,
    knownRecipes: [],
    craftSkills: {},
    copper: 100000,
    items: ITEMS,
    ...over,
  } as TrainViewDeps;
}

// The ClientWorld-mirror shape is the same plain bag; the Sim-shaped variant
// carries extra junk fields the core must ignore.
const SHAPES: Array<['sim' | 'client', Record<string, unknown>]> = [
  ['sim', { hp: 100, castingAbility: null, entities: new Map() }],
  ['client', {}],
];

describe('isStationMasterNpc', () => {
  it('is true for every STATIONS master and false for anyone else', () => {
    // ALL six masters, parametrized over the registry itself: dropping any
    // master from recognition (a non-combo master included) must fail here,
    // not just the two combo-teaching ones.
    for (const station of STATIONS) {
      expect(isStationMasterNpc(station.masterNpcId, STATIONS), station.masterNpcId).toBe(true);
    }
    expect(STATIONS).toHaveLength(6);
    expect(isStationMasterNpc('marshal_redbrook', STATIONS)).toBe(false);
    expect(isStationMasterNpc('smith_haldren', STATIONS)).toBe(false); // the stall smith is NOT the forge master
    expect(isStationMasterNpc('', STATIONS)).toBe(false);
    expect(isStationMasterNpc('forgemistress_darva', [])).toBe(false);
  });
});

describe('isRecipeKnownForViewer (the one shared viewer predicate)', () => {
  it('grandfathered (no/empty acquisition) always known; trainer recipes only via the set', () => {
    const grandfathered = COMBO_RECIPES[0] && { ...COMBO_RECIPES[0], acquisition: undefined };
    const trainer = COMBO_RECIPES[0];
    expect(isRecipeKnownForViewer(grandfathered, new Set())).toBe(true);
    expect(isRecipeKnownForViewer({ ...trainer, acquisition: [] }, new Set())).toBe(true);
    expect(isRecipeKnownForViewer(trainer, new Set())).toBe(false);
    expect(isRecipeKnownForViewer(trainer, new Set([trainer.id]))).toBe(true);
  });
});

describe('buildTrainView', () => {
  it('an unknown master yields stationType null and zero rows', () => {
    const view = buildTrainView('trader_wilkes', deps());
    expect(view.stationType).toBeNull();
    expect(view.rows).toEqual([]);
  });

  it('the forge master lists ALL THREE forge crafts, sorted', () => {
    // Two of them are the forge's OWN crafts (STATION_TYPE_BY_CRAFT maps
    // weaponcrafting and armorcrafting to 'forge'). Jewelcrafting has no
    // station named after it and joins the same window per RECIPE, through the
    // stationType: 'forge' every record in its base catalog carries:
    // trainingStationTypeFor prefers a recipe's own stationType over its
    // craft's default station, so Forgemistress Darva teaches it by
    // derivation rather than by a new station type. Kept exact so a craft
    // that silently stops resolving to the forge, or a fourth that starts,
    // reds here.
    for (const [shape, junk] of SHAPES) {
      const view = buildTrainView('forgemistress_darva', deps(junk));
      expect(view.stationType, shape).toBe('forge');
      const crafts = new Set(view.rows.map((row) => row.professionId));
      expect([...crafts].sort(), shape).toEqual([
        'armorcrafting',
        'jewelcrafting',
        'weaponcrafting',
      ]);
      // Sort: craft, then skillReq, then id.
      const keys = view.rows.map((row) => [row.professionId, row.skillReq, row.recipeId] as const);
      const sorted = [...keys].sort((a, b) => {
        if (a[0] !== b[0]) return a[0] < b[0] ? -1 : 1;
        if (a[1] !== b[1]) return a[1] - b[1];
        return a[2] < b[2] ? -1 : 1;
      });
      expect(keys, shape).toEqual(sorted);
    }
  });

  it('tri-state: grandfathered rows read known, trainer rows split teachable vs locked at the exact tier', () => {
    // armorcrafting 25 meets the ironbound tier; weaponcrafting 24 leaves
    // forgeguard one point short: same window, all three states at once.
    const view = buildTrainView(
      'forgemistress_darva',
      deps({ craftSkills: { armorcrafting: 25, weaponcrafting: 24 } }),
    );
    const byId = new Map(view.rows.map((row) => [row.recipeId, row]));
    expect(byId.get('recipe_eastbrook_arming_sword')?.state).toBe('known'); // no acquisition
    expect(byId.get('recipe_ironbound_warplate_helm')?.state).toBe('teachable');
    expect(byId.get('recipe_forgeguard_bulwark_gauntlets')?.state).toBe('locked');
  });

  it('the SAME row flips locked to teachable across the 24/25 boundary', () => {
    // The tri-state test above splits the boundary across two different rows;
    // this pins the unlock moment the visible ladder points at: one row, one
    // skill point, locked becomes teachable.
    const at = (skill: number) =>
      buildTrainView(
        'forgemistress_darva',
        deps({ craftSkills: { armorcrafting: skill } }),
      ).rows.find((row) => row.recipeId === 'recipe_ironbound_warplate_helm');
    expect(at(24)?.state).toBe('locked');
    expect(at(24)?.requirement).toEqual({ craft: 'armorcrafting', skill: 25 });
    expect(at(25)?.state).toBe('teachable');
    expect(at(25)?.requirement).toBeUndefined();
  });

  it('a learned trainer recipe reads known (the mirrored knownRecipes arm)', () => {
    const view = buildTrainView(
      'forgemistress_darva',
      deps({ knownRecipes: ['recipe_ironbound_warplate_helm'] }),
    );
    const row = view.rows.find((entry) => entry.recipeId === 'recipe_ironbound_warplate_helm');
    expect(row?.state).toBe('known');
  });

  it('locked rows are ALWAYS present and carry the named tier requirement', () => {
    // Skill 0 everywhere: every trainer recipe above the free floor locks (the
    // skillReq-0 ladder rungs stay teachable at tier 0), and each
    // locked row names its craft and the flat threshold tier * TIER_SKILL_STEP.
    // forgemistress_darva serves all three forge crafts, so her locked ladder is
    // the two combo recipes, the tier-1 (skillReq 25) and tier-2 (skillReq 50)
    // weaponcrafting/armorcrafting rungs, and the six gated jewelcrafting base
    // recipes (three at skillReq 25, three at 50). Jewelcrafting reaches this
    // window through its recipes' own stationType: 'forge', not through a
    // station of its own. Its three skillReq-0 copper rungs are deliberately
    // absent: like every other free-floor rung they stay teachable at tier 0.
    // The three skillReq-75 Masterwrought intermediates lock here too, and so
    // does the one Masterwrought phase 11l forge trophy row (TROPHY_RECIPES:
    // recipe_fenshadow_maul at skillReq 50; the sixth fix round
    // output-excluded the chipped tusk and the 11l QA the bogiron nugget, so
    // the weaponcrafting and armorcrafting rung-25 rows are gone), 23 rows
    // to 24. RE-MEASURED for the Riftforged Band rows: the two
    // trainer-taught jewelcrafting forge rows (recipe_riftforged_band_frame and
    // recipe_bezel_clasp, both skillReq 50, src/sim/content/rift/
    // band_recipes.ts) lock here too, 24 rows to 26.
    const view = buildTrainView('forgemistress_darva', deps());
    const locked = view.rows.filter((row) => row.state === 'locked');
    expect(locked.map((row) => row.recipeId).sort()).toEqual([
      'recipe_arcanite_war_axe',
      'recipe_bezel_clasp',
      'recipe_burnished_thorium_amulet',
      'recipe_duskforged_billet',
      'recipe_elderwood_battle_staff',
      'recipe_etched_iron_loop',
      'recipe_fenshadow_maul',
      'recipe_forgefold_plating',
      'recipe_forgeguard_bulwark_gauntlets',
      'recipe_gleaming_thorium_loop',
      'recipe_iron_link_choker',
      'recipe_ironbound_warplate_helm',
      'recipe_ironedge_longsword',
      'recipe_ironlink_hauberk',
      'recipe_ironlink_legguards',
      'recipe_ironlink_spaulders',
      'recipe_ironshod_maul',
      'recipe_prismglass_setting',
      'recipe_riftforged_band_frame',
      'recipe_riveted_iron_signet',
      'recipe_thorium_warblade',
      'recipe_thoriumscale_cuirass',
      'recipe_thoriumscale_greathelm',
      'recipe_thoriumscale_leggings',
      'recipe_weighted_thorium_band',
      'recipe_whetted_iron_dirk',
    ]);
    // LITERAL requirement values per rung (never the production formula: an
    // expectation composed of tierForSkill * TIER_SKILL_STEP moves in
    // lockstep with the code and can never red on a wrong requirement).
    const REQUIRED_SKILL_BY_RUNG: Record<number, number> = { 25: 25, 50: 50, 75: 75 };
    for (const row of locked) {
      const skill = REQUIRED_SKILL_BY_RUNG[row.skillReq];
      expect(skill, `${row.recipeId} rung ${row.skillReq}`).toBeDefined();
      expect(row.requirement).toEqual({ craft: row.professionId, skill });
    }
    // The phase 07 forge rows get their craft half pinned LITERALLY too:
    // the loop above compares each row against its own professionId, so it
    // can never red on a mis-attributed craft (review round).
    const CRAFT_BY_PHASE07_ROW: Record<string, string> = {
      recipe_duskforged_billet: 'weaponcrafting',
      recipe_forgefold_plating: 'armorcrafting',
      recipe_prismglass_setting: 'jewelcrafting',
    };
    for (const [recipeId, craft] of Object.entries(CRAFT_BY_PHASE07_ROW)) {
      const row = locked.find((entry) => entry.recipeId === recipeId);
      expect(row?.requirement, recipeId).toEqual({ craft, skill: 75 });
    }
    // Known rows never carry a requirement.
    for (const row of view.rows.filter((entry) => entry.state === 'known')) {
      expect(row.requirement, row.recipeId).toBeUndefined();
    }
  });

  it('the tannery master lists every leatherworking trophy row, locked at its rung', () => {
    // PRESENCE-based, unlike the forge arm's exact locked ladder: the
    // tannery's whole list is not pinned here, only that each Masterwrought
    // phase 11l leatherworking trophy row (TROPHY_RECIPES) reaches Tanner
    // Hesk's window at skill 0 as a locked row naming its craft and rung.
    // The rung per row is a LITERAL, never recipe.skillReq echoed back.
    // 'locked' is hard-coded because no leather trophy row is skillReq 0
    // today; a future skillReq-0 row reds the key-set equality below first.
    const tannery = STATIONS.find((station) => station.type === 'tannery');
    expect(tannery?.masterNpcId).toBe('tanner_hesk');
    const leatherTrophyRows = TROPHY_RECIPES.filter((r) => r.professionId === 'leatherworking');
    const RUNG_BY_ROW: Record<string, number> = {
      recipe_oiled_boots: 25,
      recipe_gravewyrm_bone_quiver: 50,
      recipe_wildgrove_cinch: 50,
      recipe_cragprowl_belt: 50,
    };
    expect(leatherTrophyRows.map((r) => r.id).sort()).toEqual(Object.keys(RUNG_BY_ROW).sort());
    for (const [shape, junk] of SHAPES) {
      const view = buildTrainView('tanner_hesk', deps(junk));
      expect(view.stationType, shape).toBe('tannery');
      const byId = new Map(view.rows.map((row) => [row.recipeId, row]));
      for (const recipe of leatherTrophyRows) {
        const row = byId.get(recipe.id);
        expect(row, `${shape} ${recipe.id} present`).toBeDefined();
        expect(row?.state, `${shape} ${recipe.id}`).toBe('locked');
        expect(row?.requirement, `${shape} ${recipe.id}`).toEqual({
          craft: 'leatherworking',
          skill: RUNG_BY_ROW[recipe.id],
        });
      }
    }
  });

  it('fees come from trainingFeeFor and affordability compares the viewer copper', () => {
    const rich = buildTrainView(
      'forgemistress_darva',
      deps({ craftSkills: { armorcrafting: 25 }, copper: 2500 }),
    );
    const teachable = rich.rows.find((row) => row.recipeId === 'recipe_ironbound_warplate_helm');
    expect(teachable?.feeCopper).toBe(2500);
    expect(teachable?.affordable).toBe(true); // exact balance affords

    const poor = buildTrainView(
      'forgemistress_darva',
      deps({ craftSkills: { armorcrafting: 25 }, copper: 2499 }),
    );
    const short = poor.rows.find((row) => row.recipeId === 'recipe_ironbound_warplate_helm');
    expect(short?.affordable).toBe(false);
    // Grandfathered (known) rows are free.
    const known = poor.rows.find((row) => row.recipeId === 'recipe_eastbrook_arming_sword');
    expect(known?.feeCopper).toBe(0);
  });

  it('availableTrainCopper reserves every pending fee except the priced row', () => {
    // Pure helper pin: one ironlink fee (2500) in flight against a 2500 purse
    // leaves 0 for a sibling and the full 2500 when the pending row prices
    // itself (so its gold chip stays under the disabled pending opacity).
    const pending = new Set(['recipe_ironlink_hauberk']);
    expect(availableTrainCopper(2500, pending, 'recipe_ironlink_legguards')).toBe(0);
    expect(availableTrainCopper(2500, pending, 'recipe_ironlink_hauberk')).toBe(2500);
    expect(availableTrainCopper(2500, undefined)).toBe(2500);
    expect(availableTrainCopper(2500, new Set())).toBe(2500);
    // EVERY fee sums: two 2500 flights against a 10000 purse leave 5000 for a
    // third row (an accumulator downgraded to plain assignment fails here).
    expect(
      availableTrainCopper(
        10000,
        new Set(['recipe_ironlink_hauberk', 'recipe_ironlink_legguards']),
        'recipe_riveted_copper_girdle',
      ),
    ).toBe(5000);
    // The clamp is a LIVE arm, not defensive: online the debited copper can
    // mirror while a flight is still open, and an unclamped negative purse
    // would wrongly disable free tier-0 rows (fee 0 needs spendable >= 0).
    expect(availableTrainCopper(1000, pending)).toBe(0);
    // An id recipeById cannot resolve reserves nothing: a stale entry must
    // neither throw mid-ladder nor distort the purse.
    expect(availableTrainCopper(2500, new Set(['recipe_not_a_real_id']))).toBe(2500);
  });

  it('a pending Learn reserves its fee so sibling teachable rows reprice immediately', () => {
    // Two ironlink-rung armor recipes cost 25 silver each. With exactly one
    // fee on hand, learning the first must not leave the second gold-chip
    // ready while the flight is open (the click-then-cannot-afford trap).
    const pendingId = 'recipe_ironlink_hauberk';
    const siblingId = 'recipe_ironlink_legguards';
    const bothTeachable = {
      craftSkills: { armorcrafting: 25 },
      copper: 2500,
      knownRecipes: [] as string[],
    };
    // Baseline without a flight: both teachable rows advertise affordable
    // even though the purse covers only one fee (the pre-fix trap).
    const open = buildTrainView('forgemistress_darva', deps(bothTeachable));
    const openPending = open.rows.find((row) => row.recipeId === pendingId);
    const openSibling = open.rows.find((row) => row.recipeId === siblingId);
    expect(openPending?.state).toBe('teachable');
    expect(openPending?.feeCopper).toBe(2500);
    expect(openPending?.affordable).toBe(true);
    expect(openSibling?.state).toBe('teachable');
    expect(openSibling?.feeCopper).toBe(2500);
    expect(openSibling?.affordable).toBe(true);

    const inFlight = buildTrainView(
      'forgemistress_darva',
      deps({
        ...bothTeachable,
        pendingRecipes: new Set([pendingId]),
      }),
    );
    const flightPending = inFlight.rows.find((row) => row.recipeId === pendingId);
    const flightSibling = inFlight.rows.find((row) => row.recipeId === siblingId);
    // The row in flight keeps its own affordability (gold chip under pending
    // opacity) and carries the pending flag.
    expect(flightPending?.pending).toBe(true);
    expect(flightPending?.affordable).toBe(true);
    // The sibling no longer advertises a fee the reserved purse cannot cover.
    expect(flightSibling?.pending).toBeUndefined();
    expect(flightSibling?.affordable).toBe(false);
  });

  it('a mirror-known learn stops reserving: the debited purse is never double-counted', () => {
    // Offline shape: Sim.trainRecipe debits AND grants synchronously before
    // the click repaint, so the flight is still open while the mirror already
    // knows the recipe. The purse covered two fees (5000), one was debited
    // (2500 left): the sibling must stay affordable, not be priced at the
    // debited purse minus the same fee a second time.
    const view = buildTrainView(
      'forgemistress_darva',
      deps({
        craftSkills: { armorcrafting: 25 },
        copper: 2500,
        knownRecipes: ['recipe_ironlink_hauberk'],
        pendingRecipes: new Set(['recipe_ironlink_hauberk']),
      }),
    );
    const learned = view.rows.find((row) => row.recipeId === 'recipe_ironlink_hauberk');
    const sibling = view.rows.find((row) => row.recipeId === 'recipe_ironlink_legguards');
    expect(learned?.state).toBe('known');
    expect(sibling?.state).toBe('teachable');
    expect(sibling?.affordable).toBe(true);
  });

  it('a confirmed-but-unmirrored learn keeps its fee reserved until the mirror lands', () => {
    // Online shape: trainResult ok cleared the flight and joined the confirmed
    // overlay, but neither the cprof grant nor the copper debit has mirrored
    // yet. The sibling must NOT flash back to a gold chip on the stale purse.
    const confirmed = buildTrainView(
      'forgemistress_darva',
      deps({
        craftSkills: { armorcrafting: 25 },
        copper: 2500,
        knownRecipes: [],
        confirmedRecipes: new Set(['recipe_ironlink_hauberk']),
      }),
    );
    expect(confirmed.rows.find((row) => row.recipeId === 'recipe_ironlink_hauberk')?.state).toBe(
      'known',
    );
    expect(
      confirmed.rows.find((row) => row.recipeId === 'recipe_ironlink_legguards')?.affordable,
    ).toBe(false);
    // Once the self-frame lands (grant mirrored, copper debited) the reserve
    // must drop even if a stale confirmed entry lingers: the mirror-known
    // filter, not confirmedIds' pruning, is what guarantees no double-count.
    const settled = buildTrainView(
      'forgemistress_darva',
      deps({
        craftSkills: { armorcrafting: 25 },
        copper: 2500,
        knownRecipes: ['recipe_ironlink_hauberk'],
        confirmedRecipes: new Set(['recipe_ironlink_hauberk']),
      }),
    );
    expect(
      settled.rows.find((row) => row.recipeId === 'recipe_ironlink_legguards')?.affordable,
    ).toBe(true);
  });

  it('a fee-free pattern-item confirm reserves nothing (the unsolicited-learn over-reserve)', () => {
    // TrainLearnTracker.resolve accepts an UNSOLICITED trainResult, so a
    // pattern item (src/sim/professions/pattern_items.ts) read at a trainer
    // joins the confirmed overlay exactly like a Learn click. It charges no
    // fee at all: resolveTrain refuses a recipe with no 'trainer' acquisition
    // before any charging arm, so the trainer path can never have debited the
    // purse for one. Reserving its tier fee anyway (160 gold here) blanked the
    // gold chip on every sibling row for the one broadcast until the cprof
    // mirror landed.
    const pattern = recipeById(PATTERN_ONLY_RECIPE);
    expect(pattern?.acquisition, PATTERN_ONLY_RECIPE).toEqual(['drop']);
    // Non-vacuity: the fee this must NOT reserve genuinely exceeds the purse,
    // so a reserve of it would be visible on every arm below.
    expect(trainingFeeFor(pattern as ProfessionRecipeRecord)).toBeGreaterThan(2500);
    const view = buildTrainView(
      'forgemistress_darva',
      deps({
        craftSkills: { armorcrafting: 25 },
        copper: 2500,
        confirmedRecipes: new Set([PATTERN_ONLY_RECIPE]),
      }),
    );
    expect(view.rows.find((row) => row.recipeId === 'recipe_ironlink_legguards')?.affordable).toBe(
      true,
    );
    expect(view.rows.find((row) => row.recipeId === 'recipe_ironlink_hauberk')?.affordable).toBe(
      true,
    );
  });

  it('a trainer learn confirmed alongside it still reserves ITS fee', () => {
    // The narrowing must not become a blanket opt-out: a real trainer confirm
    // riding the same overlay keeps reserving, so the sibling still disables.
    const view = buildTrainView(
      'forgemistress_darva',
      deps({
        craftSkills: { armorcrafting: 25 },
        copper: 2500,
        confirmedRecipes: new Set([PATTERN_ONLY_RECIPE, 'recipe_ironlink_hauberk']),
      }),
    );
    expect(view.rows.find((row) => row.recipeId === 'recipe_ironlink_legguards')?.affordable).toBe(
      false,
    );
  });

  it('availableTrainCopper itself skips an un-chargeable id', () => {
    // The rule lives in the pure reserve derivation, so it holds for any
    // caller, not only through buildTrainView's own reserve construction.
    expect(availableTrainCopper(2500, new Set([PATTERN_ONLY_RECIPE]))).toBe(2500);
    expect(availableTrainCopper(2500, new Set(['recipe_ironlink_hauberk']))).toBe(0);
    // And the row under pricing is still excluded from its own reserve.
    expect(
      availableTrainCopper(
        2500,
        new Set([PATTERN_ONLY_RECIPE, 'recipe_ironlink_hauberk']),
        'recipe_ironlink_hauberk',
      ),
    ).toBe(2500);
  });

  it('the apothecary master lists BOTH apothecary crafts, with the alchemy combo teachable at tier 1', () => {
    // Alchemy is the apothecary's OWN craft (STATION_TYPE_BY_CRAFT maps it
    // there). Inscription has no station named after it and joins the same
    // window per RECIPE, through the stationType: 'apothecary' every record in
    // its base catalog carries (the jewelcrafting-at-the-forge precedent):
    // trainingStationTypeFor prefers a recipe's own stationType over its
    // craft's default station, so Alchemist Verane teaches it by derivation
    // rather than by a new station type. Kept exact so a craft that silently
    // stops resolving to the apothecary, or a third that starts, reds here.
    const view = buildTrainView('alchemist_verane', deps({ craftSkills: { alchemy: 25 } }));
    expect(view.stationType).toBe('apothecary');
    const combo = view.rows.find((row) => row.recipeId === 'recipe_volatile_flux_elixir');
    expect(combo?.state).toBe('teachable');
    const crafts = new Set(view.rows.map((row) => row.professionId));
    expect([...crafts].sort()).toEqual(['alchemy', 'inscription']);
    // Liveness for the per-recipe binding: all six inscription base recipes
    // must be PRESENT in this window (not merely allowed), so a record that
    // silently drops its stationType vanishes loudly instead of quietly.
    const ids = new Set(view.rows.map((row) => row.recipeId));
    for (const id of [
      'recipe_silverleaf_primer',
      'recipe_silverleaf_scroll',
      'recipe_goldleaf_folio',
      'recipe_goldleaf_scroll',
      'recipe_sunpetal_grimoire',
      'recipe_sunpetal_scroll',
    ]) {
      expect(ids.has(id), id).toBe(true);
    }
    // Sort: craft, then skillReq, then id (the same rule the forge arm pins).
    const keys = view.rows.map((row) => [row.professionId, row.skillReq, row.recipeId] as const);
    const sorted = [...keys].sort((a, b) => {
      if (a[0] !== b[0]) return a[0] < b[0] ? -1 : 1;
      if (a[1] !== b[1]) return a[1] - b[1];
      return a[2] < b[2] ? -1 : 1;
    });
    expect(keys).toEqual(sorted);
  });

  it('a pending flight marks ONLY its teachable row (issue #2342)', () => {
    // armorcrafting 25 makes ironbound teachable; forgeguard stays locked at
    // weaponcrafting 0 and the arming sword reads known: only the teachable
    // row may carry the pending flag, even when all three ids are in flight.
    const pending = new Set([
      'recipe_ironbound_warplate_helm',
      'recipe_forgeguard_bulwark_gauntlets',
      'recipe_eastbrook_arming_sword',
    ]);
    const view = buildTrainView(
      'forgemistress_darva',
      deps({ craftSkills: { armorcrafting: 25 }, pendingRecipes: pending }),
    );
    const byId = new Map(view.rows.map((row) => [row.recipeId, row]));
    expect(byId.get('recipe_ironbound_warplate_helm')?.state).toBe('teachable');
    expect(byId.get('recipe_ironbound_warplate_helm')?.pending).toBe(true);
    expect(byId.get('recipe_forgeguard_bulwark_gauntlets')?.pending).toBeUndefined();
    expect(byId.get('recipe_eastbrook_arming_sword')?.pending).toBeUndefined();
    // A teachable row NOT in flight stays flag-free.
    const untouched = view.rows.find(
      (row) => row.state === 'teachable' && !pending.has(row.recipeId),
    );
    expect(untouched?.pending).toBeUndefined();
  });

  it('a confirmed learn reads known before the mirror carries it, and knownness beats pending', () => {
    // The trainResult-ok overlay: knownRecipes (the cprof mirror) does NOT
    // list the recipe yet, but the confirmed set does; the row must already
    // read known, and a stale pending entry for the same id must not mark it.
    const id = 'recipe_ironbound_warplate_helm';
    const view = buildTrainView(
      'forgemistress_darva',
      deps({
        craftSkills: { armorcrafting: 25 },
        confirmedRecipes: new Set([id]),
        pendingRecipes: new Set([id]),
      }),
    );
    const row = view.rows.find((entry) => entry.recipeId === id);
    expect(row?.state).toBe('known');
    expect(row?.pending).toBeUndefined();
  });

  it('rows resolve their result item defs for the painter', () => {
    const view = buildTrainView('forgemistress_darva', deps());
    for (const row of view.rows) {
      expect(row.item, `${row.recipeId} result ${row.resultItemId}`).toBeDefined();
    }
  });

  it('every combo recipe is reachable from exactly one master window', () => {
    // The three trainer-taught combos each surface at their craft's station
    // and nowhere else (recipe coverage across the six masters).
    const masters = [
      'forgemistress_darva',
      'cook_marlow',
      'weaver_ottilie',
      'tinker_gizzel',
      'tanner_hesk',
      'alchemist_verane',
    ];
    for (const combo of COMBO_RECIPES) {
      const listing = masters.filter((master) =>
        buildTrainView(master, deps()).rows.some((row) => row.recipeId === combo.id),
      );
      expect(listing, combo.id).toHaveLength(1);
    }
  });
});
