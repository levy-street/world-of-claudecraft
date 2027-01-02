// The sim reverse-map name-collision guard (Phase 18).
//
// src/ui/sim_i18n.ts localizes the English item/mob/ability/zone names the sim
// splices into its text by mapping the name BACK to an entity id. An English
// display name is not unique, so every such map has a collision problem, and the
// bare `map.set(name, id)` loops these maps used to be resolved it by catalog
// spread order: last write wins, silently. Three ability lines shipped
// mistranslated that way, each losing to a record no player can reach.
//
// This suite holds the recorded collision set (`NAME_COLLISIONS`) against what the
// entity dictionary actually renders. A collision is acceptable only two ways:
// every colliding id renders the SAME string in every locale (so which one wins
// cannot matter), or exactly one of them is reachable and the map resolves to it.
// Anything else is a player reading the wrong name, and lands here as a review
// item rather than as a silent map entry.
import { describe, expect, it } from 'vitest';
import { ABILITIES, CLASSES, MOBS } from '../src/sim/data';
import { tEntity } from '../src/ui/entity_i18n';
import { ensureLocaleLoaded, setLanguage, supportedLanguages } from '../src/ui/i18n';
import { localizeSimText, NAME_COLLISIONS } from '../src/ui/sim_i18n';

// The LITERAL record, not a re-derivation: a list agreeing with itself is exactly
// the failure this pin exists to catch. Every row's `resolved` is the assertion
// that the preference rule (and, for the mobs, the sorted-id tiebreak) still picks
// what it picked when this was reviewed.
const EXPECTED: readonly {
  kind: string;
  name: string;
  ids: readonly string[];
  resolved: string;
}[] = [
  // The Hollow Crypt rework (df3bb72577e, PR 4352): Sexton Marrow's grave adds
  // are "the zone's Restless Bones at the crypt's level" (content/hollow_crypt.ts),
  // named as the zone1 mob on purpose. Neither is a boss, so the sorted id picks.
  {
    kind: 'mob',
    name: 'Restless Bones',
    ids: ['marrow_restless_bones', 'restless_bones'],
    resolved: 'marrow_restless_bones',
  },
  {
    kind: 'mob',
    name: 'Training Dummy',
    ids: ['hub_training_dummy', 'training_dummy'],
    resolved: 'hub_training_dummy',
  },
  // The Sunken Bastion rework: Vael's Fog Veil shades wear the boss's name on
  // purpose. The boss preference picks Vael (the sorted id alone would pick the
  // shade, and Vael's own lines would read the shade's rendering).
  {
    kind: 'mob',
    name: 'Vael the Fogbinder',
    ids: ['vael_fog_shade', 'vael_the_mistcaller'],
    resolved: 'vael_the_mistcaller',
  },
  {
    kind: 'mob',
    name: 'Raised Bonewalker',
    ids: ['raised_bonewalker', 'reliquary_bonewalker'],
    resolved: 'raised_bonewalker',
  },
  {
    kind: 'mob',
    name: 'Rime Elemental',
    ids: ['rift_rime_elemental', 'rime_elemental'],
    resolved: 'rift_rime_elemental',
  },
  // The ranked-rift Tholaris kit's Void Reflections, one per class and body, are
  // one kind of copy like the Tideglass Reflections: one string everywhere.
  {
    kind: 'mob',
    name: 'Void Reflection',
    ids: [
      'rift_void_reflection_druid',
      'rift_void_reflection_druid_female',
      'rift_void_reflection_hunter',
      'rift_void_reflection_hunter_female',
      'rift_void_reflection_mage',
      'rift_void_reflection_mage_female',
      'rift_void_reflection_paladin',
      'rift_void_reflection_paladin_female',
      'rift_void_reflection_priest',
      'rift_void_reflection_priest_female',
      'rift_void_reflection_rogue',
      'rift_void_reflection_rogue_female',
      'rift_void_reflection_shaman',
      'rift_void_reflection_shaman_female',
      'rift_void_reflection_warlock',
      'rift_void_reflection_warlock_female',
      'rift_void_reflection_warrior',
      'rift_void_reflection_warrior_female',
    ],
    resolved: 'rift_void_reflection_druid',
  },
  // The Drowned Temple rework: the Mere Hydra's three heads are one creature
  // and its per-class Tideglass Reflections one kind of copy; each set renders
  // one string everywhere, so which id the name resolves to cannot show.
  {
    kind: 'mob',
    name: 'Mere Hydra',
    ids: ['mere_hydra_head_center', 'mere_hydra_head_left', 'mere_hydra_head_right'],
    resolved: 'mere_hydra_head_center',
  },
  {
    kind: 'mob',
    name: 'Tideglass Reflection',
    ids: [
      'tideglass_reflection',
      'tideglass_reflection_druid',
      'tideglass_reflection_hunter',
      'tideglass_reflection_mage',
      'tideglass_reflection_paladin',
      'tideglass_reflection_priest',
      'tideglass_reflection_rogue',
      'tideglass_reflection_shaman',
      'tideglass_reflection_warlock',
      'tideglass_reflection_warrior',
    ],
    resolved: 'tideglass_reflection',
  },
  {
    kind: 'ability',
    name: 'Sacred Goad',
    ids: ['holy_taunt', 'sacred_challenge'],
    resolved: 'sacred_challenge',
  },
  {
    kind: 'ability',
    name: 'Aether Surge',
    ids: ['arcane_power', 'arcane_surge'],
    resolved: 'arcane_surge',
  },
  { kind: 'ability', name: 'Patch Up', ids: ['mend_pet', 'revive_pet'], resolved: 'revive_pet' },
];

// The residue: a collision no rule at this seam can resolve, because BOTH records
// are live content a player meets and the sim line carrying the name ("Raised
// Bonewalker dies.") carries no id to disambiguate with. Listing one here is a
// REVIEWED admission, not a waiver: the fix is upstream (rename one record in
// English, or reconcile the two renderings in the locale overlays), and both are
// content/translation work outside this module. A new entry must argue its way in.
const UNRESOLVABLE: readonly { name: string; why: string }[] = [
  {
    name: 'Raised Bonewalker',
    why: "raised_bonewalker is Velkhar's summoned add, reliquary_bonewalker the restless_graves Heroic-affix add; both live, and 8 locales translate them apart.",
  },
  {
    name: 'Rime Elemental',
    why: 'rime_elemental is the Frostveil mob, rift_rime_elemental the rift elite; both live, and 5 locales translate them apart.',
  },
  {
    name: 'Restless Bones',
    why: "marrow_restless_bones is Sexton Marrow's Hollow Crypt add, a copy of the zone1 restless_bones named alike on purpose; the non-Latin locales already copy the zone mob's rendering onto it, but its Latin-locale names are still pending, so those locales show it in English. The release fill must copy the zone mob's rendering onto it, and this row then leaves.",
  },
  {
    name: 'Vael the Fogbinder',
    why: "vael_fog_shade is the Fog Veil's copy of vael_the_mistcaller, named as the boss on purpose; the map resolves to the boss, but the shade's Latin-locale names are still pending, so 15 locales show it in English. The release fill must copy the boss's rendering onto the shade, and this row then leaves.",
  },
];

describe('reverse-map name collisions are resolved on purpose', () => {
  it('records exactly the reviewed collision set', () => {
    expect(
      NAME_COLLISIONS.map((c) => ({
        kind: c.kind,
        name: c.name,
        ids: [...c.ids],
        resolved: c.resolved,
      })),
    ).toEqual(EXPECTED.map((c) => ({ ...c, ids: [...c.ids] })));
  });

  it('no ITEM name collides once the Heroic copies collapse', () => {
    // itemNameToId keys on `heroicOf ?? id`, so the 64 base/Heroic name pairs
    // resolve to one id and are not collisions. If that collapse ever breaks, the
    // pairs arrive here in a flood rather than as a subtle mistranslation.
    expect(NAME_COLLISIONS.filter((c) => c.kind === 'item')).toEqual([]);
  });

  it('every colliding ABILITY resolves to the one a player can reach', () => {
    // The rule that fixed the three shipped mistranslations, asserted on its own
    // terms: of each colliding pair exactly one id is in a class kit and not
    // hidden, and that is the one the map returns.
    const kit = new Set(Object.values(CLASSES).flatMap((c) => c.abilities));
    const reachable = (id: string) => kit.has(id) && !ABILITIES[id]?.hiddenFromPlayer;
    const abilities = NAME_COLLISIONS.filter((c) => c.kind === 'ability');
    expect(abilities.length, 'no ability collisions: the arm is vacuous').toBeGreaterThanOrEqual(3);
    for (const c of abilities) {
      const live = c.ids.filter(reachable);
      expect(live, `${c.name} must have exactly one reachable id`).toHaveLength(1);
      expect(c.resolved, `${c.name} must resolve to its reachable id`).toBe(live[0]);
    }
  });

  it('a mob name shared with a boss resolves to the boss', () => {
    // The mob map's preference, asserted on its own terms like the ability arm:
    // where exactly one colliding id is a boss, the name is the boss's, since
    // every sim line that splices it (a yell, a death, a deed) is the boss's.
    const bossShared = NAME_COLLISIONS.filter(
      (c) => c.kind === 'mob' && c.ids.filter((id) => MOBS[id]?.boss).length === 1,
    );
    expect(bossShared.length, 'no boss-shared mob name: the arm is vacuous').toBeGreaterThan(0);
    for (const c of bossShared) {
      expect(MOBS[c.resolved]?.boss, `${c.name} must resolve to its boss`).toBe(true);
    }
  });

  it('every colliding MOB id is real content, so the residue is honest', () => {
    for (const c of NAME_COLLISIONS.filter((c) => c.kind === 'mob')) {
      for (const id of c.ids) expect(MOBS[id], `${id} is not a live mob`).toBeTruthy();
    }
  });

  it('a collision either renders identically everywhere or is a reviewed residue', async () => {
    // The decisive arm. Walks every supported locale and asks whether the choice
    // the map made can be observed by a player. Where it can, the name must be on
    // the reviewed UNRESOLVABLE list with its reason.
    const observable: string[] = [];
    let comparisons = 0;
    for (const c of NAME_COLLISIONS) {
      for (const lang of supportedLanguages) {
        await ensureLocaleLoaded(lang);
        setLanguage(lang);
        const rendered = c.ids.map((id) =>
          tEntity({ kind: c.kind as 'mob' | 'ability' | 'item' | 'zone', id, field: 'name' }),
        );
        comparisons++;
        if (new Set(rendered).size > 1) observable.push(`${c.kind} ${c.name} (${lang})`);
      }
    }
    setLanguage('en');
    expect(comparisons, 'the locale walk is vacuous').toBeGreaterThan(80);
    const names = [
      ...new Set(observable.map((o) => o.split(' (')[0].split(' ').slice(1).join(' '))),
    ];
    expect(names.sort(), 'a collision players can see must be a reviewed residue').toEqual(
      [
        ...UNRESOLVABLE.map((u) => u.name),
        ...EXPECTED.filter((e) => e.kind === 'ability').map((e) => e.name),
      ].sort(),
    );
    // The ability half is observable only because the two records genuinely differ;
    // what matters there is that the RIGHT one wins, which the next test proves.
    for (const u of UNRESOLVABLE) {
      expect(u.why.length, `${u.name} needs a reason`).toBeGreaterThan(40);
      expect(NAME_COLLISIONS.some((c) => c.name === u.name)).toBe(true);
    }
  });

  it('the learned-ability line localizes to the reachable ability, end to end', async () => {
    // The player-visible proof, through the real exported entry point: before the
    // fix these three read as the retired record's name.
    const cases: readonly [line: string, id: string, loser: string][] = [
      ['You have learned a new ability: Aether Surge.', 'arcane_surge', 'arcane_power'],
      ['You have learned a new ability: Patch Up.', 'revive_pet', 'mend_pet'],
      ['You have learned a new ability: Sacred Goad.', 'sacred_challenge', 'holy_taunt'],
    ];
    let distinguishing = 0;
    for (const lang of supportedLanguages) {
      await ensureLocaleLoaded(lang);
      setLanguage(lang);
      for (const [line, id, loser] of cases) {
        const winnerName = tEntity({ kind: 'ability', id, field: 'name' });
        const loserName = tEntity({ kind: 'ability', id: loser, field: 'name' });
        // Where the pair happens to share a rendering (de_DE spells both hunter
        // ids 'Zusammenflicken') the line cannot tell the two apart, so it
        // evidences nothing either way. Only count the locales that can.
        if (winnerName === loserName) continue;
        distinguishing++;
        const out = localizeSimText(line);
        expect(out, `${lang} ${line}`).toContain(winnerName);
        expect(out, `${lang} must not name ${loser}`).not.toContain(loserName);
      }
    }
    setLanguage('en');
    // Non-vacuity: 14 + 15 + 9 locales distinguish the three pairs today.
    expect(distinguishing, 'no locale distinguished any pair').toBeGreaterThan(30);
  });
});
