// Table-wide magnitude invariants for the enchant table (the finishing-bonus
// convention stated in the header of src/sim/content/enchants.ts). The
// aggregate stacks and the tier ladder are enforced here rather than
// eyeballed, because resolveApplyEnchant bakes statBonus into the item
// instance at apply time: an oversized table cannot be walked back after
// launch without stranding grandfathered items, so the table's power level
// has to be pinned before players can enchant at all.

import { describe, expect, it } from 'vitest';
import { ENCHANTS, type EnchantDef } from '../src/sim/content/enchants';
import { APEX_TIER_REAGENT, resolveApplyEnchant } from '../src/sim/professions/enchanting';
import { Sim } from '../src/sim/sim';
import { xpForLevel } from '../src/sim/types';

type Axis = 'str' | 'agi' | 'sta' | 'int' | 'spi' | 'armor';
const AXES: readonly Axis[] = ['str', 'agi', 'sta', 'int', 'spi', 'armor'];
const PROC_ENCHANT_ID = 'enchant_weapon_lastflame_zeal';
// The LEARNED class: Zeal plus the four faction formulas
// (content/faction_vendors.ts, docs/design/factions.md). Every learned row is
// `acquisition: 'drop'`, skill-gated at 100, and sized against the raid
// budgets rather than the static ladder; the static sweeps below exclude
// exactly this set, and the learned block at the end pins each row by hand
// so a new learned row is still a deliberate red here, never a quiet pass.
const LEARNED_ENCHANT_IDS = [
  PROC_ENCHANT_ID,
  // The three quartermaster formulas (Buried Hoards / World Quest marks).
  'enchant_offhand_spirit',
  // Retired at +2 Agility (it duplicated the base Boot Agility line); the
  // Haste Rating rank below supersedes it.
  'enchant_feet_shadowstride',
  'enchant_feet_shadowstride_ii',
  // Retired at +3 (it duplicated the base Glove Strength line) and kept only
  // so a worn copy still peels exactly; the +6 rank below supersedes it.
  'enchant_gloves_forged_might',
  'enchant_gloves_forged_might_ii',
  'enchant_weapon_riftwalkers_grace',
  'enchant_weapon_dawnfire_etching',
  'enchant_weapon_dawns_benediction',
  'enchant_weapon_piston_drive',
  // The two Automaton Champion hit-rating formulas.
  'enchant_waist_precision',
  'enchant_feet_precision',
] as const;
const isLearnedEnchant = (enchant: EnchantDef) => enchant.acquisition === 'drop';
// Retired defs are frozen ledger rows kept only so worn copies peel exactly
// (EnchantDef.retired); nobody can apply them, so the static tier and stack
// sweeps read LIVE rows only. The frozen-magnitude ledger below still pins them.
const isStaticEnchant = (enchant: EnchantDef) => !isLearnedEnchant(enchant) && !enchant.retired;
// The three combat ratings the Lucent ring rungs carry (EnchantStatAxis): the
// one static place a rating may appear, outside the primary-stat band.
const LUCENT_RATING_AXES = ['critRating', 'hasteRating', 'hitRating'] as const;
const ratingAxisOf = (e: EnchantDef) =>
  LUCENT_RATING_AXES.filter((a) => (e.statBonus[a] ?? 0) !== 0);

// Tier identity is derived from the reagent contract, exactly the doctrine the
// table's section comments state: Lucent (the apex tier) consumes
// lucent_reagent, Greater is the arcane_shard consumer, Runed consumes a
// resonant_* typed disenchant secondary, base is everything else. Apex is
// tested FIRST and subtracted from the other three, the same top-down
// precedence src/ui/hud/professions/enchant_apply_view.ts enchantTier and the sim's
// enchantGainTier use: every Lucent enchant also draws on the tier below it
// (shard or dust), so an apex-blind predicate would read three of the four as
// Greater and quietly widen that tier's pinned id list.
// Read from the sim's own APEX_TIER_REAGENT rather than re-spelling the id:
// the tier identity here and the gain tier enchantGainTier scores are the
// same claim about the same reagent, and a rename that reached only one of
// them would leave this predicate silently matching nothing.
const isApex = (e: EnchantDef) => e.reagents.some((r) => r.itemId === APEX_TIER_REAGENT);
const isGreater = (e: EnchantDef) =>
  isStaticEnchant(e) && !isApex(e) && e.reagents.some((r) => r.itemId === 'arcane_shard');
const isRuned = (e: EnchantDef) =>
  isStaticEnchant(e) && !isApex(e) && e.reagents.some((r) => r.itemId.startsWith('resonant_'));
const isBase = (e: EnchantDef) => isStaticEnchant(e) && !isApex(e) && !isGreater(e) && !isRuned(e);

const axisOf = (e: EnchantDef): Axis => AXES.filter((a) => (e.statBonus[a] ?? 0) > 0)[0];

/** Best statBonus value on `axis` among enchants passing `include`, per slot,
 *  summed with the ring slot counted twice (a character wears two rings). */
function bestPerSlotTotal(
  axis: Axis,
  include: (e: EnchantDef) => boolean = isStaticEnchant,
): number {
  const bySlot = new Map<string, number>();
  for (const e of Object.values(ENCHANTS)) {
    if (!include(e)) continue;
    const v = e.statBonus[axis] ?? 0;
    if (v <= 0) continue;
    bySlot.set(e.itemSlot, Math.max(bySlot.get(e.itemSlot) ?? 0, v));
  }
  let total = 0;
  for (const [slot, v] of bySlot) total += slot === 'ring' ? v * 2 : v;
  return total;
}

/** The same best-per-slot stack, but over a LOADOUT rather than the slot list.
 *  bestPerSlotTotal counts each ItemSlot once (rings twice) and treats the
 *  offhand as a slot with its own enchant line. A DUAL-WIELDER's offhand holds
 *  a 'mainhand'-kind item, so it takes a MAINHAND enchant and no offhand one:
 *  the reachable stack is different in both directions, and it is the one the
 *  R5 envelope pays for. */
function loadoutStack(axis: Axis, loadout: 'shieldOrHeld' | 'dualWield'): number {
  const best = (slot: string): number => bestValue(slot, axis, isStaticEnchant);
  const slots = [
    'mainhand',
    'chest',
    'feet',
    'gloves',
    'helmet',
    'legs',
    'neck',
    'shoulder',
    'waist',
  ];
  let total = slots.reduce((a, slot) => a + best(slot), 0);
  total += best('ring') * 2;
  total += loadout === 'dualWield' ? best('mainhand') : best('offhand');
  return total;
}

/** Best value on `slot`+`axis` among enchants passing `include`, 0 when none. */
function bestValue(slot: string, axis: Axis, include: (e: EnchantDef) => boolean): number {
  let best = 0;
  for (const e of Object.values(ENCHANTS)) {
    if (e.itemSlot !== slot || !include(e)) continue;
    best = Math.max(best, e.statBonus[axis] ?? 0);
  }
  return best;
}

describe('enchant table magnitude invariants', () => {
  it('every static enchant grants exactly one stat axis (the tier and stack sweeps below rely on it)', () => {
    const statics = Object.values(ENCHANTS).filter(isStaticEnchant);
    expect(statics).toHaveLength(52);
    for (const e of statics) {
      // Nonzero, not positive: a negative side axis would slip past the
      // positive-only filters in axisOf and bestPerSlotTotal unseen. A Lucent
      // ring rating row counts its one rating axis instead of a primary one.
      const axes = [...AXES.filter((a) => (e.statBonus[a] ?? 0) !== 0), ...ratingAxisOf(e)];
      expect(axes, e.id).toHaveLength(1);
      expect(e.statBonus[axes[0]] ?? 0, e.id).toBeGreaterThan(0);
      expect(Object.keys(e.statBonus), `${e.id}: no unlisted axis`).toEqual(axes);
    }
  });

  it('the learned class is exactly Zeal plus the seven faction formulas, and Zeal bakes no permanent stats', () => {
    expect(
      Object.values(ENCHANTS)
        .filter((enchant) => enchant.weaponProc)
        .map((enchant) => enchant.id),
    ).toEqual([PROC_ENCHANT_ID, 'enchant_weapon_riftwalkers_grace']);
    expect(
      Object.values(ENCHANTS)
        .filter(isLearnedEnchant)
        .map((e) => e.id),
    ).toEqual([...LEARNED_ENCHANT_IDS]);
    const zeal = ENCHANTS[PROC_ENCHANT_ID];
    expect(zeal.statBonus).toEqual({});
    expect(zeal.weaponProc).toEqual({ ppm: 1, strength: 50, duration: 15, heal: 200 });
    expect(zeal.itemSlot).toBe('mainhand');
    expect(zeal.acquisition).toBe('drop');
    expect(zeal.skillReq).toBe(100);
    expect(zeal.requiresPerfected).toBeUndefined();
    expect(zeal.reagents).toEqual([
      { itemId: 'lastflame_core', count: 3 },
      { itemId: 'arcane_shard', count: 2 },
    ]);
  });

  it('the best-per-slot stack per axis (rings twice) stays at the finishing-bonus totals', () => {
    // Sized against the recomputed level-20 BiS gear budgets (best item per
    // equip slot across the live tables, dual wield and masterwork variants
    // included): str 125, agi 130, sta 113, int 120, spi 93. The enchant
    // layer lands at roughly 15 to 25 percent of that budget per axis, the
    // "finishing bonus" target, instead of the pre-trim 30 to 43 percent.
    // These are BEST-per-slot totals over the whole table, so since the
    // Masterwrought Lucent tier landed (phase 10) four of them describe an
    // apex enchanter at skill 100 or above, not the ordinary stack: the four
    // axes the Lucent tier touches each moved by exactly its own slot's step
    // (str +1 on the weapon since Phase 15 trimmed the rung 7 to 6, int +1 on
    // the weapon via the Spellpower twin the
    // phase 10 QA D10-D1 ruling added, agi +1 on the boots, sta +6 on the
    // chest, which is the Perfected-only Lucent Infusion at 13 over the
    // Greater 7, a rung NO live item can take until phase 12 mints a
    // Perfected copy). spi and armor are untouched by the tier and keep
    // their pre-phase values.
    // The percentages below still name the level-20 BiS budgets, so the sta
    // line reads high by design; phase 15 owns the envelope verification.
    // The 2026-12 enchant review stays inside the band: the trainer-known
    // offhand Intellect (+3) moves int 25 to 28 (23 percent of 120), the
    // re-ranked Lucent boots (+5 over the retired +3) move agi 26 to 28, and
    // the Lucent chest Spirit (+15 over Runeweave's 5) moves spi 12 to 22,
    // just under its 23 ceiling. The Lucent rings carry ratings, off this band.
    // NOTE: the budgets above predate the trinket slot, the raid and
    // five-dungeon loot and Warfare Season 2; a best-per-slot recount over the
    // current tables runs well above them, so they likely need re-deriving.
    expect(bestPerSlotTotal('int')).toBe(28); // 25 before the offhand int line
    // 27 before the Lucent tier (24 plus offhand's enchant_offhand_stamina,
    // #2825: the offhand slot had no base enchant at all before that fix).
    // The HP pin below covers the x10 conversion, over its own fixed 5-slot
    // gear list that includes neither offhand nor a Lucent enchant, so it is
    // unaffected by this stack.
    expect(bestPerSlotTotal('sta')).toBe(33);
    expect(bestPerSlotTotal('agi')).toBe(28); // 26 before the Lucent boots re-rank (3 to 5)
    expect(bestPerSlotTotal('str')).toBe(20);
    // Spirit rides only neck, chest, and the two rings; it sat at 12 (13
    // percent) until the Lucent chest Spirit rung gave it a real apex step.
    expect(bestPerSlotTotal('spi')).toBe(22); // 24 percent of the 93 spi budget
    expect(bestPerSlotTotal('armor')).toBe(35); // helmet 15 plus chest 20, the halved reinforcement pair
  });

  it('the LOADOUT-aware stacks: a dual-wielder reaches a different ceiling', () => {
    // ADDED AT PHASE 15. The stack above is a per-ItemSlot model: rings count
    // twice, the mainhand once, and the offhand is treated as a slot with its
    // own enchant line. A dual-wielder's offhand holds a 'mainhand'-kind item,
    // so it takes a MAINHAND enchant and never enchant_offhand_stamina, and
    // the reachable stack moves in BOTH directions: str, agi and int go UP by
    // one weapon rung, sta goes DOWN by the offhand line it forfeits. The
    // per-slot model cannot see the loadout that maximises three of the four
    // axes it exists to bound, which is exactly how the apex weapon rung's
    // real per-character size went unnoticed until the R5 measurement.
    // Literals in both columns so a rung retune re-cuts this table beside the
    // defs, and the same-loadout column is asserted equal to the per-slot
    // model so the two can never silently disagree about a non-weapon axis.
    for (const axis of ['str', 'agi', 'sta', 'int'] as const) {
      expect(loadoutStack(axis, 'shieldOrHeld'), `${axis} shield/held`).toBe(
        bestPerSlotTotal(axis),
      );
    }
    expect(loadoutStack('str', 'dualWield')).toBe(26);
    expect(loadoutStack('agi', 'dualWield')).toBe(30);
    expect(loadoutStack('int', 'dualWield')).toBe(31);
    expect(loadoutStack('sta', 'dualWield')).toBe(30);
    // The per-axis dual-wield lead, pinned as LITERALS (the Phase 15 QA,
    // round 2: a relation comparing loadoutStack's columns to
    // bestValue(mainhand) - bestValue(offhand) is an algebraic identity of
    // loadoutStack's own construction and can never red on a content change,
    // proven by mutation). The leads: a second weapon rung on str and int, a
    // second boot-adjacent weapon line on agi, and a NEGATIVE sta lead from
    // trading enchant_offhand_stamina away for the second weapon.
    const dwLead = (axis: 'str' | 'agi' | 'sta' | 'int'): number =>
      loadoutStack(axis, 'dualWield') - loadoutStack(axis, 'shieldOrHeld');
    expect(dwLead('str')).toBe(6);
    expect(dwLead('agi')).toBe(2);
    // 3, not 6: the dual-wielder trades enchant_offhand_intellect (+3) away
    // for the second weapon rung (+6).
    expect(dwLead('int')).toBe(3);
    expect(dwLead('sta')).toBe(-3);
    // The sta lead's two DIRECT def welds, bypassing the shared helper: the
    // forfeited line is exactly enchant_offhand_stamina's own magnitude, and
    // no mainhand enchant carries stamina to offset it.
    expect(ENCHANTS.enchant_offhand_stamina.statBonus.sta, 'the forfeited offhand line').toBe(3);
    expect(
      bestValue('mainhand', 'sta', () => true),
      'no mainhand stamina enchant exists',
    ).toBe(0);
  });

  it('every Greater enchant beats the best base option on its slot and axis by at least 3', () => {
    // If the shard tier collapses to a point or two over base, nobody
    // disenchants an epic and the arcane_shard sink dies.
    const greaters = Object.values(ENCHANTS).filter(isGreater);
    expect(greaters.map((e) => e.id).sort()).toEqual([
      'enchant_chest_greater_stamina',
      'enchant_gloves_greater_agility',
      'enchant_helmet_greater_fortitude',
      'enchant_legs_greater_stamina',
      'enchant_weapon_greater_might',
      'enchant_weapon_greater_spellpower',
    ]);
    for (const g of greaters) {
      const axis = axisOf(g);
      const base = bestValue(g.itemSlot, axis, isBase);
      expect(base, `${g.id}: base sibling exists`).toBeGreaterThan(0);
      expect((g.statBonus[axis] ?? 0) - base, `${g.id}: step over base`).toBeGreaterThanOrEqual(3);
    }
  });

  it('every Runed enchant sits strictly between base and Greater on its slot and axis', () => {
    const runed = Object.values(ENCHANTS).filter(isRuned);
    expect(runed.map((e) => e.id).sort()).toEqual([
      'enchant_chest_runeweave',
      'enchant_helmet_runed_links',
      'enchant_legs_runed_hide',
      'enchant_weapon_runed_edge',
      'enchant_weapon_runed_focus',
    ]);
    for (const r of runed) {
      const axis = axisOf(r);
      const v = r.statBonus[axis] ?? 0;
      const base = bestValue(r.itemSlot, axis, isBase);
      const greater = bestValue(r.itemSlot, axis, isGreater);
      if (base > 0) expect(v, `${r.id}: above base`).toBeGreaterThan(base);
      if (greater > 0) expect(v, `${r.id}: below Greater`).toBeLessThan(greater);
    }
    // Two runed rows lack a full ladder on their own slot and axis, so the
    // relational sweep above cannot see them regress: chest spirit has no
    // Greater (runeweave is the chest spirit ceiling) and legs agility has no
    // sibling at all. Pin their magnitudes as literals.
    expect(ENCHANTS.enchant_chest_runeweave.statBonus).toEqual({ spi: 5 });
    expect(ENCHANTS.enchant_legs_runed_hide.statBonus).toEqual({ agi: 4 });
  });

  it('every Lucent enchant stands strictly above every lower tier on its slot and axis', () => {
    // Live rungs only: the retired +3 boots def is a frozen ledger row.
    const apex = Object.values(ENCHANTS).filter((e) => isApex(e) && !e.retired);
    expect(apex.map((e) => e.id).sort()).toEqual([
      'enchant_chest_lucent_spirit',
      'enchant_chest_lucent_stamina',
      'enchant_feet_lucent_agility_ii',
      'enchant_lucent_infusion',
      'enchant_ring_lucent_crit',
      'enchant_ring_lucent_haste',
      'enchant_ring_lucent_hit',
      'enchant_weapon_lucent_might',
      'enchant_weapon_lucent_spellpower',
    ]);
    // The three Lucent ring RATING rows have no lower tier at all (ratings
    // are otherwise learned-formula-only), so the relational sweep below cannot
    // see them regress. Pin their magnitudes as literals instead.
    const NO_LOWER_SIBLING = [
      'enchant_ring_lucent_crit',
      'enchant_ring_lucent_haste',
      'enchant_ring_lucent_hit',
    ];
    expect(NO_LOWER_SIBLING.map((id) => ENCHANTS[id].statBonus)).toEqual([
      { critRating: 12 },
      { hasteRating: 12 },
      { hitRating: 12 },
    ]);
    for (const a of apex) {
      if (NO_LOWER_SIBLING.includes(a.id)) {
        expect(a.itemSlot, a.id).toBe('ring');
        continue;
      }
      const axis = axisOf(a);
      // The previous top on this slot and axis is the best of the three
      // non-apex tiers, whichever of them the slot happens to have (the boots
      // line has only base, the weapon and chest lines have Greater).
      const below = Math.max(
        bestValue(a.itemSlot, axis, isBase),
        bestValue(a.itemSlot, axis, isRuned),
        bestValue(a.itemSlot, axis, isGreater),
      );
      expect(below, `${a.id}: a lower-tier sibling exists`).toBeGreaterThan(0);
      expect(a.statBonus[axis] ?? 0, `${a.id}: step over the tier below`).toBeGreaterThan(below);
    }
  });

  it('gates the Lucent tier: every one skill-gated, exactly one Perfected-only', () => {
    // The tier's identity is the gate, not just the magnitude: these are the
    // first enchants in the table that are not free-floor, and the Infusion is
    // the one def the phase 12 Perfecting stage flips live.
    for (const a of Object.values(ENCHANTS).filter(isApex)) {
      expect(a.skillReq, `${a.id}: skill gate`).toBeGreaterThan(0);
    }
    expect(
      Object.values(ENCHANTS)
        .filter((e) => e.requiresPerfected)
        .map((e) => e.id),
    ).toEqual(['enchant_lucent_infusion']);
    // Ordinary static enchants outside Lucent keep the historical free floor.
    // The learned class's separate skill-100 contract is pinned in its own block.
    for (const e of Object.values(ENCHANTS).filter((x) => isStaticEnchant(x) && !isApex(x))) {
      expect(e.skillReq, `${e.id}: free floor`).toBeUndefined();
      expect(e.requiresPerfected, `${e.id}: any-copy`).toBeUndefined();
    }
    // The two rungs the design settled on: the apex quartet at the skill-100
    // product rung, the capstone Infusion at the 125 cap.
    expect(ENCHANTS.enchant_weapon_lucent_might.skillReq).toBe(100);
    expect(ENCHANTS.enchant_weapon_lucent_spellpower.skillReq).toBe(100);
    expect(ENCHANTS.enchant_chest_lucent_stamina.skillReq).toBe(100);
    expect(ENCHANTS.enchant_feet_lucent_agility.skillReq).toBe(100);
    expect(ENCHANTS.enchant_feet_lucent_agility_ii.skillReq).toBe(100);
    expect(ENCHANTS.enchant_chest_lucent_spirit.skillReq).toBe(100);
    expect(ENCHANTS.enchant_ring_lucent_crit.skillReq).toBe(100);
    expect(ENCHANTS.enchant_ring_lucent_haste.skillReq).toBe(100);
    expect(ENCHANTS.enchant_ring_lucent_hit.skillReq).toBe(100);
    expect(ENCHANTS.enchant_lucent_infusion.skillReq).toBe(125);
  });
});

describe('the full stamina path in HP', () => {
  it('enchanting every stamina slot adds exactly 240 HP on a level-20 pool', () => {
    const sim = new Sim({ seed: 7, playerClass: 'warrior', autoEquip: false });
    const pid = sim.playerId;
    while (sim.player.level < 20) sim.grantXp(xpForLevel(sim.player.level));
    expect(sim.player.level).toBe(20);

    // The best stamina path: Greater on helmet, chest, and legs, base on the
    // two slots without a Greater. The gear pieces are ordinary armor a
    // warrior can wear; their own stats cancel out of the delta below.
    const GEAR = [
      ['cryptbone_helm', 'helmet', 'enchant_helmet_greater_fortitude'],
      // Not recruit_tunic: the player spawns already wearing one (even with
      // autoEquip false), so equipping a bag copy just swaps with the worn
      // copy and the bag-empty probe below would see the displaced one.
      ['apprentice_robe', 'chest', 'enchant_chest_greater_stamina'],
      ['mistveil_cord', 'waist', 'enchant_waist_stamina'],
      ['quilted_trousers', 'legs', 'enchant_legs_greater_stamina'],
      ['oiled_boots', 'feet', 'enchant_feet_stamina'],
    ] as const;

    for (const [itemId] of GEAR) {
      sim.addItem(itemId, 1, pid);
      sim.equipItem(itemId);
      // countItem scans bags only, so 0 here proves the piece went on.
      expect(sim.countItem(itemId, pid), itemId).toBe(0);
    }
    const staBefore = sim.player.stats.sta;
    const hpBefore = sim.player.maxHp;
    // Past the soft knee every further stamina point converts to 10 HP
    // (hpFromStamina in src/sim/entity.ts), which is why stamina is the most
    // tightly trimmed axis: the 24-point stack below must land at exactly
    // plus 240 HP, inside the intended 230 to 250 band.
    expect(staBefore).toBeGreaterThanOrEqual(20);

    sim.addItem('arcane_shard', 3, pid);
    sim.addItem('arcane_essence', 8, pid);
    sim.addItem('arcane_dust', 8, pid);
    for (const [itemId, slot, enchantId] of GEAR) {
      expect(sim.unequipItem(slot), slot).toBe(true);
      const applied = resolveApplyEnchant(sim.ctx, pid, itemId, enchantId);
      expect(applied.ok, enchantId).toBe(true);
      sim.equipItem(itemId);
      expect(sim.countItem(itemId, pid), itemId).toBe(0);
    }
    expect(sim.player.stats.sta).toBe(staBefore + 24);
    expect(sim.player.maxHp).toBe(hpBefore + 240);
  });
});

// The frozen-magnitude ledger (#2415). The enchant replace arm subtracts the
// OLD enchant's CURRENT content magnitudes back out of the payload
// (replacedEnchantPayloadFor), which is exact only while every shipped
// magnitude stays byte-frozen after launch, the standing rule
// content/enchants.ts declares. This pins EVERY id's statBonus to a literal,
// so editing any shipped magnitude is a deliberate red test here first: a
// nerf would leave permanent residue on every already-replaced copy (and
// break structural stacking with fresh peers), a buff would delete masterwork
// baked stats on the same axis via the <= 0 prune. A NEW enchant id extends
// this table in the same change; an EDITED magnitude needs a migration story
// for saved payloads before this pin may move.
describe('frozen enchant magnitudes (the #2415 replace-exactness premise)', () => {
  it('pins every shipped statBonus to a literal, byte for byte', () => {
    const all = Object.fromEntries(
      Object.values(ENCHANTS).map((enchant) => [enchant.id, enchant.statBonus]),
    );
    expect(all).toEqual({
      enchant_weapon_lastflame_zeal: {},
      enchant_weapon_riftwalkers_grace: {},
      enchant_weapon_dawnfire_etching: { spellPower: 18 },
      enchant_weapon_dawns_benediction: { healingPower: 34 },
      enchant_weapon_piston_drive: { str: 12, critRating: 25 },
      enchant_weapon_might: { str: 2 },
      enchant_weapon_intellect: { int: 2 },
      enchant_offhand_stamina: { sta: 3 },
      enchant_offhand_intellect: { int: 3 },
      enchant_helmet_fortitude: { sta: 3 },
      enchant_neck_spirit: { spi: 3 },
      enchant_shoulder_agility: { agi: 2 },
      enchant_chest_stamina: { sta: 4 },
      enchant_waist_stamina: { sta: 3 },
      enchant_legs_stamina: { sta: 3 },
      enchant_gloves_agility: { agi: 3 },
      enchant_gloves_intellect: { int: 3 },
      enchant_feet_agility: { agi: 2 },
      enchant_ring_spirit: { spi: 2 },
      enchant_weapon_agility: { agi: 2 },
      enchant_helmet_intellect: { int: 4 },
      enchant_helmet_armor: { armor: 15 },
      enchant_neck_intellect: { int: 2 },
      enchant_neck_agility: { agi: 2 },
      enchant_shoulder_strength: { str: 2 },
      enchant_shoulder_intellect: { int: 2 },
      enchant_chest_spirit: { spi: 4 },
      enchant_chest_armor: { armor: 20 },
      enchant_waist_strength: { str: 3 },
      enchant_waist_agility: { agi: 3 },
      enchant_legs_intellect: { int: 4 },
      enchant_gloves_strength: { str: 3 },
      enchant_feet_strength: { str: 2 },
      enchant_feet_stamina: { sta: 2 },
      enchant_ring_strength: { str: 2 },
      enchant_ring_agility: { agi: 2 },
      enchant_ring_intellect: { int: 2 },
      enchant_weapon_greater_might: { str: 5 },
      enchant_weapon_greater_spellpower: { int: 5 },
      enchant_helmet_greater_fortitude: { sta: 6 },
      enchant_chest_greater_stamina: { sta: 7 },
      enchant_legs_greater_stamina: { sta: 6 },
      enchant_gloves_greater_agility: { agi: 6 },
      enchant_weapon_runed_edge: { str: 3 },
      enchant_weapon_runed_focus: { int: 3 },
      enchant_chest_runeweave: { spi: 5 },
      enchant_legs_runed_hide: { agi: 4 },
      enchant_helmet_runed_links: { sta: 5 },
      enchant_weapon_lucent_might: { str: 6 },
      enchant_weapon_lucent_spellpower: { int: 6 },
      enchant_chest_lucent_stamina: { sta: 10 },
      enchant_feet_lucent_agility: { agi: 3 },
      enchant_feet_lucent_agility_ii: { agi: 5 },
      enchant_chest_lucent_spirit: { spi: 15 },
      enchant_ring_lucent_crit: { critRating: 12 },
      enchant_ring_lucent_haste: { hasteRating: 12 },
      enchant_ring_lucent_hit: { hitRating: 12 },
      enchant_lucent_infusion: { sta: 13 },
      enchant_offhand_spirit: { spi: 3 },
      enchant_feet_shadowstride: { agi: 2 },
      enchant_feet_shadowstride_ii: { hasteRating: 15 },
      enchant_gloves_forged_might: { str: 3 },
      enchant_gloves_forged_might_ii: { str: 6 },
      enchant_waist_precision: { hitRating: 20 },
      enchant_feet_precision: { hitRating: 20 },
    });
  });
});

describe('ordinary EnchantDef rows stay stat-only, with one explicit Crucible proc exception', () => {
  // R7 still owns ordinary stat tiers. The approved Zeal row alone can add
  // its learned acquisition, weapon proc and mechanic description. Unknown
  // knobs fail by default for BOTH shapes; no movement or on-use allowance.
  const ALLOWED_ENCHANT_KEYS = [
    'id',
    'name',
    'itemSlot',
    'reagents',
    'statBonus',
    'skillReq',
    'requiresPerfected',
    // A shipped static rung superseded by a re-ranked one (the Lucent boots).
    'retired',
  ] as const;
  const ZEAL_KEYS = [...ALLOWED_ENCHANT_KEYS, 'acquisition', 'weaponProc', 'description'];
  // The faction formulas add the two-hander gate; a flat learned row still
  // has no proc, and no learned row gets movement or on-use either.
  // A superseded rank keeps its def (retired) so worn copies peel exactly,
  // and its successor names it (supersedes) so learners keep the recipe.
  const LEARNED_KEYS = [...ZEAL_KEYS, 'weaponHand', 'retired', 'supersedes'];

  it('every row carries only allowlisted keys, and the required ones', () => {
    const rows = Object.values(ENCHANTS);
    expect(rows.length, 'the table really loaded').toBeGreaterThanOrEqual(20);
    for (const enchant of rows) {
      for (const key of Object.keys(enchant)) {
        expect(
          enchant.id === PROC_ENCHANT_ID
            ? ZEAL_KEYS
            : isLearnedEnchant(enchant)
              ? LEARNED_KEYS
              : ALLOWED_ENCHANT_KEYS,
          `${enchant.id} carries "${key}": if this is a new authored field, decide against ` +
            'the static/proc contract before allowlisting it here',
        ).toContain(key);
      }
      // The floor in the other direction, so the sweep cannot pass over a row
      // that lost its stat line entirely.
      for (const required of ['id', 'name', 'itemSlot', 'reagents', 'statBonus']) {
        expect(Object.keys(enchant), `${enchant.id} is missing ${required}`).toContain(required);
      }
    }
  });

  it('the sweep really rejects an unknown knob (positive control)', () => {
    // Without this, an allowlist that silently matched everything would pass
    // the arm above forever.
    const rogue = { ...ENCHANTS.enchant_weapon_might, moveSpeed: 0.1 };
    const unknown = Object.keys(rogue).filter(
      (k) => !(ALLOWED_ENCHANT_KEYS as readonly string[]).includes(k),
    );
    expect(unknown).toEqual(['moveSpeed']);
  });
});

// The faction formulas (content/enchants.ts, "Faction formulas" block). Each
// figure is derived, never invented, and the derivation is restated here so a
// retune has to argue with the source it was sized from:
//   Grace     Zeal's 50 Strength times the classic Mongoose-to-Crusader ratio
//             (120 Agility to 100 Strength) = 60 Agility; the classic 2% haste.
//   Dawnfire  about a fifth of the raid caster lane's 86 Spell Power.
//   Benediction  about a fifth of the raid healer lane's 172 Healing Power.
//   Piston Drive  twice the Lucent weapon rung (6, halved for dual-wield) on a
//             weapon with no second hand, plus the raid jewel's 25 rating.
describe('the learned faction formulas (world-quest reputation)', () => {
  const ZEAL = ENCHANTS.enchant_weapon_lastflame_zeal;
  const GRACE = ENCHANTS.enchant_weapon_riftwalkers_grace;
  const DAWNFIRE = ENCHANTS.enchant_weapon_dawnfire_etching;
  const BENEDICTION = ENCHANTS.enchant_weapon_dawns_benediction;
  const PISTON = ENCHANTS.enchant_weapon_piston_drive;

  it('the three quartermaster formulas are skill-40 learned etchings, one small stat each', () => {
    expect(
      [
        'enchant_offhand_spirit',
        'enchant_feet_shadowstride',
        'enchant_feet_shadowstride_ii',
        'enchant_gloves_forged_might',
        'enchant_gloves_forged_might_ii',
      ].map((id) => [id, ENCHANTS[id].acquisition, ENCHANTS[id].skillReq, ENCHANTS[id].itemSlot]),
    ).toEqual([
      ['enchant_offhand_spirit', 'drop', 40, 'offhand'],
      ['enchant_feet_shadowstride', 'drop', 40, 'feet'],
      ['enchant_feet_shadowstride_ii', 'drop', 40, 'feet'],
      ['enchant_gloves_forged_might', 'drop', 40, 'gloves'],
      ['enchant_gloves_forged_might_ii', 'drop', 40, 'gloves'],
    ]);
    // The +3 rank duplicated the base Glove Strength line; it is retired (no
    // one can learn or apply it) and the +6 rank supersedes it.
    expect(ENCHANTS.enchant_gloves_forged_might.retired).toBe(true);
    expect(ENCHANTS.enchant_gloves_forged_might_ii.supersedes).toBe('enchant_gloves_forged_might');
    expect(
      Object.values(ENCHANTS)
        .filter((e) => e.retired)
        .map((e) => e.id),
    ).toEqual([
      'enchant_feet_lucent_agility',
      'enchant_feet_shadowstride',
      'enchant_gloves_forged_might',
    ]);
    // Shadowstride's +2 Agility duplicated the base Boot Agility line; its
    // successor is a rating no trainer etching carries.
    expect(ENCHANTS.enchant_feet_shadowstride_ii.supersedes).toBe('enchant_feet_shadowstride');
    expect(ENCHANTS.enchant_feet_shadowstride_ii.statBonus).toEqual({ hasteRating: 15 });
    // The Lucent boots re-rank is trainer-known, so it needs no supersedes link.
    expect(ENCHANTS.enchant_feet_lucent_agility_ii.supersedes).toBeUndefined();
  });

  it('every faction formula shares the learned contract: drop-acquired, skill 100, weapon slot, shard reagents', () => {
    for (const e of [GRACE, DAWNFIRE, BENEDICTION, PISTON]) {
      expect(e.acquisition, e.id).toBe('drop');
      expect(e.skillReq, e.id).toBe(100);
      expect(e.requiresPerfected, e.id).toBeUndefined();
      expect(e.itemSlot, e.id).toBe('mainhand');
      expect(e.reagents, e.id).toEqual([
        { itemId: 'arcane_shard', count: 2 },
        { itemId: 'arcane_essence', count: 4 },
      ]);
      expect(e.description?.trim().length ?? 0, e.id).toBeGreaterThan(0);
    }
  });

  it("Riftwalker's Grace is Zeal's Agility sibling at the classic Mongoose ratio, with haste and no heal", () => {
    expect(GRACE.statBonus).toEqual({});
    expect(GRACE.weaponProc).toEqual({
      ppm: 1,
      agility: 60,
      hasteMult: 1.02,
      duration: 15,
      ranged: true,
    });
    // Zeal stays melee-only: only Grace rolls on Auto Shot.
    expect(ZEAL.weaponProc?.ranged).toBeUndefined();
    expect(GRACE.weaponProc?.agility).toBe((ZEAL.weaponProc?.strength ?? 0) * 1.2);
    expect(GRACE.weaponProc?.ppm).toBe(ZEAL.weaponProc?.ppm);
    expect(GRACE.weaponProc?.duration).toBe(ZEAL.weaponProc?.duration);
    expect(GRACE.weaponProc?.heal).toBeUndefined();
    expect(GRACE.weaponHand).toBeUndefined();
  });

  it('the two Church Order etchings are flat power lines about a fifth of the raid lane totals', () => {
    expect(DAWNFIRE.statBonus).toEqual({ spellPower: 18 });
    expect(BENEDICTION.statBonus).toEqual({ healingPower: 34 });
    expect(DAWNFIRE.weaponProc).toBeUndefined();
    expect(BENEDICTION.weaponProc).toBeUndefined();
    // Neither touches a static axis, so the static stacks above are untouched.
    for (const axis of AXES) {
      expect(DAWNFIRE.statBonus[axis], `${DAWNFIRE.id} ${axis}`).toBeUndefined();
      expect(BENEDICTION.statBonus[axis], `${BENEDICTION.id} ${axis}`).toBeUndefined();
    }
  });

  it('Piston Drive is two-hander-only: twice the Lucent weapon rung plus one jewel rating', () => {
    expect(PISTON.weaponHand).toBe('twohand');
    expect(PISTON.statBonus).toEqual({ str: 12, critRating: 25 });
    expect(PISTON.statBonus.str).toBe(
      (ENCHANTS.enchant_weapon_lucent_might.statBonus.str ?? 0) * 2,
    );
  });

  it('the two Champion Precision etchings are flat 20 hit rating on belt and boots', () => {
    for (const id of ['enchant_waist_precision', 'enchant_feet_precision']) {
      const e = ENCHANTS[id];
      expect(e.statBonus, id).toEqual({ hitRating: 20 });
      expect(e.acquisition, id).toBe('drop');
      expect(e.skillReq, id).toBe(100);
      expect(e.weaponProc, id).toBeUndefined();
      expect(e.reagents, id).toEqual([
        { itemId: 'arcane_shard', count: 2 },
        { itemId: 'arcane_essence', count: 4 },
      ]);
    }
    expect(ENCHANTS.enchant_waist_precision.itemSlot).toBe('waist');
    expect(ENCHANTS.enchant_feet_precision.itemSlot).toBe('feet');
  });

  it('no static enchant carries a learned-only axis or the two-hander gate', () => {
    for (const e of Object.values(ENCHANTS).filter(isStaticEnchant)) {
      expect(e.weaponHand, e.id).toBeUndefined();
      // The narrow exception (EnchantStatAxis): a Lucent RING rung may carry
      // one combat rating. No other static row, and never a power axis.
      const ratingAllowed = isApex(e) && e.itemSlot === 'ring';
      for (const axis of ['spellPower', 'healingPower'] as const) {
        expect(e.statBonus[axis], `${e.id} ${axis}`).toBeUndefined();
      }
      for (const axis of LUCENT_RATING_AXES) {
        if (!ratingAllowed) expect(e.statBonus[axis], `${e.id} ${axis}`).toBeUndefined();
      }
    }
  });
});
