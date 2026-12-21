// Unit tests for the deed name/desc/title resolver (src/ui/deed_i18n.ts):
// English resolution from the live catalog, the unknown-id fallbacks, the
// ''-for-non-title gate (load-bearing: the hud inspect/nameplate surfaces
// hide entirely on ''), and the release-fill manifest shape.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { DEEDS } from '../src/sim/content/deeds';
import {
  DEED_LOCALE_LOADERS,
  type DeedLocaleTable,
  deedBroadcastLine,
  deedDesc,
  deedName,
  deedTitleText,
  deedTranslationManifest,
  ensureDeedLocalesLoaded,
  titledDisplayName,
  titledNameDecoration,
} from '../src/ui/deed_i18n';
import { setLanguage } from '../src/ui/i18n';

describe('deed_i18n English resolution', () => {
  it('resolves name and desc from the catalog def', () => {
    expect(deedName('prog_first_steps')).toBe('First Steps');
    expect(deedDesc('prog_first_steps')).toBe(
      'Reach level 2 and take your first step on a long road.',
    );
  });

  it('falls back for catalog-unknown ids (content drift)', () => {
    expect(deedName('removed_deed')).toBe('removed_deed');
    expect(deedDesc('removed_deed')).toBe('');
    expect(deedTitleText('removed_deed')).toBe('');
    // Prototype keys index truthy on a plain object; the hasOwn guard keeps
    // the raw-id contract for a hostile or drifted id.
    expect(deedName('__proto__')).toBe('__proto__');
    expect(deedDesc('constructor')).toBe('');
    expect(deedTitleText('__proto__')).toBe('');
  });

  it("returns title text only for title-reward deeds, '' otherwise (the hide gate)", () => {
    expect(deedTitleText('prog_veteran')).toBe('Veteran');
    expect(deedTitleText('hid_saul_footnote')).toBe('the Footnote');
    // No reward at all, and a border (non-title) reward: both hide.
    expect(deedTitleText('prog_first_steps')).toBe('');
    expect(deedTitleText('prog_prestige_10')).toBe('');
    expect(deedTitleText('dgn_deepward')).toBe('');
  });

  it('manifests one row per name and desc plus one per title reward', () => {
    const manifest = deedTranslationManifest();
    // Every deed x (name + desc) + every shipped title reward (both counts
    // pinned by tests/deeds_content.test.ts against DEED_ORDER, not here): the
    // farming absorb (masterwrought Phase 11d) carried this branch's 279 and 44
    // to those figures with its seven deeds and the Harvestmaster title on
    // prog_farming_100. The chain below is the 279/44 history it extends: the
    // Drakelands brood pair, the
    // four Thornhollow Fields battleground deeds, the Rift coverage pair
    // (dgn_rift, dgn_rift_s_rank), the nine per-craft rare-tier profession
    // deeds (jewelcrafting joined with the Masterwrought phase 05 catalog,
    // then its 50-skill and Grandmaster milestones at the phase 05 QA, the
    // Grandmaster carrying the 43rd title; inscription's three followed at
    // phase 06, its Grandmaster carrying the 44th), the twelve remaining
    // starter-zone chronicle pairs, the four Reliquary Curator rank bridges
    // (3 titles + 1 border; the border has no title manifest row), the three
    // WARFARE lifetime-honor rank titles, the five Phase 18 Reliquary
    // completion-ladder titles, and the release's walk-in castle visit pair
    // (no title reward).
    // 288 deeds since masterwrought Phase 11i: two rows each (name and desc)
    // plus the 45 title rewards, which col_deepest_cast does not join.
    // 290 since the release/v0.41.0 merge appended the Proving Shore
    // graduation deed prog_ready_for_an_adventure (no title reward): the
    // release's own chain read 274 * 2 + 42 (its seven per-craft rare-tier
    // profession deeds against this branch's nine, and 42 titles against
    // this branch's 45), and the merge adds exactly that one deed to this
    // branch's 289 while the title count stays at 45.
    // 291 since masterwrought Phase 13 (2026-08-27) appended the promotion
    // capstone prog_legendmaker, which carries NO title reward (R3 gives the
    // prestige to the named item itself), so the title count stays at 45.
    // 293 since the release/v0.41.0 merge (2026-08-29) brought in the bank
    // socket ladder pair (Bank Storage phase 06: soc_strongbox_outfitter and
    // soc_four_bags_deep, both reward-free), so the title count stays at 45.
    // MEASURED on the merged tree (274 base + 17 packet + 2 release).
    // 298 since the release/v0.41.0 merge (2026-08-30) brought in the five
    // Crucible raid deeds; the Varkhul flawless task carries a title (the
    // release's own chain read 281 * 2 + 43), so the title count moves to 46.
    // The personal hammer quest adds a name and desc, but no title reward.
    // 300 since THIS release/v0.42.0 merge brought in the Roots' Bramblehide
    // set collection (col_set_bramblehide, no title reward; the release's own
    // chain read 282 * 2 + 43), so the title count stays at 46.
    // Retired Vale Cup and Fiesta deeds keep names but drop 19 descriptions.
    // 308 at the release/v0.43.0 merge: plus the eight world-quest deeds.
    // 315 with the seven faction standing deeds (Trusted and Champion per
    // allied faction plus the all-factions meta), each with a name and desc.
    // 317 with the two Clue Scroll casket deeds, each with a name and desc;
    // the tenth carries the Treasure Hunter title.
    // 318 with the release's Eastbrook ferry round trip (exp_harbor_to_harbor: a
    // name and a desc, no title) at the fourth release/v0.44.0 base merge.
    // 319 with the Buried Hoards Coinsack catch (cmb_coinsack_caught: a name and a
    // desc, no title) at the 2026-09-28 merge into feature/buried-hoards.
    // 322 with the Mirefen world-boss branch's three combat deeds (cmb_balgath,
    // cmb_balgath_ten, cmb_point_taken), each a name and a desc, no title.
    // + the five-dungeon rework (PR 4352) on the v0.45.0 integration: 346.
    // 352 with Lantern Hall's six (three contract milestones, three bought titles).
    // 377 with the roguelike descent's eight delve deeds (a name and a desc each).
    // 378 with the Endless floor 100 deed. 383 with the floor 25, 50, 75 and 250 deeds
    // and the secret Riftbound Boulder deed.
    expect(manifest.filter((row) => row.field === 'name').length).toBe(383);
    // 289 descs at the release/v0.43.0 merge: plus the eight world-quest deeds.
    // 296 with the seven faction standing deeds. 298 with the two Clue Scroll
    // casket deeds. 300 with the Coinsack deed, 303 with the Mirefen three.
    // + the five-dungeon rework (PR 4352) on the v0.45.0 integration: 327.
    // 333 with Lantern Hall's six. 358 with the descent's eight. 359 with Riftbound.
    // 364 with the floor 25, 50, 75 and 250 deeds and the secret Riftbound Boulder deed.
    expect(manifest.filter((row) => row.field === 'desc').length).toBe(364);
    // 668 rows: 318 names + 299 descs + 51 titles (the three faction Champion
    // titles Riftwarden, Dawnkeeper and Forgemaster join the 47, then the
    // Clue Scroll Treasure Hunter title); 670 with the Coinsack deed's name and desc;
    // 676 with the Mirefen three.
    // 740 with Lantern Hall's six names, six descs and three titles.
    // 801 with the descent's eight deeds (a name and a desc each, no titles).
    // 803 with Riftbound; 817 with the four Endless milestones (a name, a desc and a
    // title each) and the secret Riftbound Boulder deed (a name and a desc).
    expect(manifest.length).toBe(817);
    // + the five-dungeon rework (PR 4352) on the v0.45.0 integration: 725 rows, 52 titles
    // (the Drowned Temple lore guide's Witness of the Choir).
    // 55 with Lantern Hall's three (Writ-Runner, Hallsworn, of Lantern Hall).
    // 70 with the Endless titles Deepdelver, the Unfathomed, Abyssbound and the Infinite.
    expect(manifest.filter((row) => row.field === 'title').length).toBe(70);
    expect(manifest.filter((row) => row.id === 'cmb_balgath')).toEqual([
      { id: 'cmb_balgath', field: 'name', source: 'Foreman No More' },
      {
        id: 'cmb_balgath',
        field: 'desc',
        source: 'Put the Buried Foreman back in his barrow.',
      },
    ]);
    expect(manifest.filter((row) => row.id === 'hid_forgebreaker')).toEqual([
      { id: 'hid_forgebreaker', field: 'name', source: 'A Spring Unchained' },
      {
        id: 'hid_forgebreaker',
        field: 'desc',
        source: 'Shape Forgebreaker yourself and return to Maelin with the finished hammer.',
      },
    ]);
    expect(manifest).toContainEqual({
      id: 'prog_veteran',
      field: 'title',
      source: 'Veteran',
    });
    for (const row of manifest) expect(row.source.length).toBeGreaterThan(0);
  });
});

describe('deedBroadcastLine (the guild-chat news line)', () => {
  it('composes the chrome key with the earner name and the localized deed name', () => {
    expect(deedBroadcastLine('Hilda', 'prog_veteran')).toBe(
      'Hilda has accomplished a deed: Veteran',
    );
  });

  it('a catalog-unknown id degrades to the raw id, never a crash or empty line', () => {
    expect(deedBroadcastLine('Hilda', 'removed_deed')).toBe(
      'Hilda has accomplished a deed: removed_deed',
    );
  });

  it('the HUD switch arm stays wired to this composer with the guild-chat green', () => {
    // hud.ts cannot be unit-driven (DOM monolith); the live wiring was
    // verified end to end against a real server, and this source pin keeps
    // the arm from being dropped or detached from the pinned composer. The
    // deed slot renders as the splice sentinel so the name lands as a
    // clickable jump node (deed_chat_line.ts); the template still comes from
    // this module (deedBroadcastRendered, which deedBroadcastLine shares).
    const hudSrc = readFileSync(new URL('../src/ui/hud.ts', import.meta.url), 'utf8');
    const arm = hudSrc.slice(hudSrc.indexOf("case 'deedBroadcast'"));
    expect(arm.length).toBeGreaterThan(0);
    expect(arm.slice(0, 900)).toContain('deedBroadcastRendered(ev.characterName, DEED_NAME_TOKEN)');
    // The broadcast register is named, never spelled (tests/hud_tones.test.ts
    // keeps hud.ts hex-free).
    expect(arm.slice(0, 900)).toContain('HUD_LOG.BROADCAST');
    expect(arm.slice(0, 900)).toContain('this.deedsWindow.openWithDeed(ev.deedId)');
  });
});

describe('titledDisplayName + titledNameDecoration (the name-plus-title pattern)', () => {
  it('decorates a titled name through the hudChrome.deeds.titledName pattern', () => {
    expect(titledDisplayName('Hilda', 'prog_veteran')).toBe('Hilda [Veteran]');
    expect(titledDisplayName('Hilda', 'hid_saul_footnote')).toBe('Hilda [the Footnote]');
  });

  it('returns the bare name for null, undefined, stale, and non-title ids', () => {
    expect(titledDisplayName('Hilda', null)).toBe('Hilda');
    expect(titledDisplayName('Hilda', undefined)).toBe('Hilda');
    expect(titledDisplayName('Hilda', 'removed_deed')).toBe('Hilda');
    expect(titledDisplayName('Hilda', 'prog_first_steps')).toBe('Hilda'); // no reward
    expect(titledDisplayName('Hilda', 'prog_prestige_10')).toBe('Hilda'); // border reward
  });

  it('splits the pattern into pre/post decoration around the name', () => {
    // The English pattern places the whole decoration after the name.
    expect(titledNameDecoration('prog_veteran')).toEqual({ pre: '', post: ' [Veteran]' });
  });

  it('collapses to empty decoration for untitled, stale, and non-title ids', () => {
    const empty = { pre: '', post: '' };
    expect(titledNameDecoration(null)).toEqual(empty);
    expect(titledNameDecoration(undefined)).toEqual(empty);
    expect(titledNameDecoration('removed_deed')).toEqual(empty);
    expect(titledNameDecoration('prog_prestige_10')).toEqual(empty);
  });

  it('the chat sender span composes through titledDisplayName over the CLOSURED raw name', () => {
    // chatLogFrom decorates only the DISPLAYED text; the context-menu handlers
    // must keep closing over the raw `name` so whisper/social lookups work,
    // and the "To {name}" whisper echo must never receive the sender's title.
    const hudSrc = readFileSync(new URL('../src/ui/hud.ts', import.meta.url), 'utf8');
    const fn = hudSrc.slice(hudSrc.indexOf('private chatLogFrom('));
    // The window spans the sender-span setup: the name is now clickable/tappable as
    // well as right-clickable, so the contextmenu arm sits behind those handlers.
    // (widened from 2400: the classId doc comment above the --class-color stamp)
    expect(fn.slice(0, 3200)).toContain('sender.textContent = titledDisplayName(name, fromTitle);');
    expect(fn.slice(0, 3200)).toContain('this.openChatPlayerContextMenu(name, ev.clientX');
    const toWhisperArm = hudSrc.slice(hudSrc.indexOf('CHAT_TEMPLATE_KEYS.toWhisper') - 200);
    expect(toWhisperArm.slice(0, 400)).not.toContain('ev.fromTitle');
  });
});

describe('deed locale chunks (the per-base-locale release fill)', () => {
  // The release-fill tables now live in per-base-locale chunks
  // (deed_i18n.locales/<locale>.ts) behind DEED_LOCALE_LOADERS, each fetched on
  // demand. The runtime pulls only one chunk per visitor; this suite assembles
  // all of them (and the two co-located dialect override layers) once for the
  // data checks.
  type BaseLocale = keyof typeof DEED_LOCALE_LOADERS;
  const tables = {} as Record<BaseLocale, DeedLocaleTable>;
  const overrides = {} as Record<'es_ES' | 'fr_CA', DeedLocaleTable>;

  beforeAll(async () => {
    const keys = Object.keys(DEED_LOCALE_LOADERS) as BaseLocale[];
    await Promise.all(
      keys.map(async (loc) => {
        tables[loc] = (await DEED_LOCALE_LOADERS[loc]()).table;
      }),
    );
    overrides.es_ES = (await DEED_LOCALE_LOADERS.es()).dialects?.es_ES ?? {};
    overrides.fr_CA = (await DEED_LOCALE_LOADERS.fr_FR()).dialects?.fr_CA ?? {};
    // Make every language the resolver test switches to resident (per-locale now,
    // so each is a distinct chunk): the test-harness mirror of the bootstrap's
    // await-before-paint.
    await Promise.all(
      (['de_DE', 'es', 'es_ES', 'fr_FR', 'fr_CA'] as const).map(ensureDeedLocalesLoaded),
    );
  });

  const tableLocales = (): BaseLocale[] => Object.keys(tables) as BaseLocale[];

  it('carries one chunk per base locale', () => {
    expect(tableLocales().length).toBe(18);
  });

  // RELEASE-TIER ONLY: a contributor adds new deeds ENGLISH-only (the deed
  // renders its authored English through the fallback, a legal pending state
  // on a PR); the maintainer fills every locale table at release. An explicit
  // entry that equals the English is the recorded deliberate-cognate form
  // (the talent titleOverrides semantics), so full coverage here plus the
  // copied-English desc guard in localization_coverage is the release bar.
  it.runIf(process.env.I18N_RELEASE_TIER === '1')(
    'covers every manifest row in all 18 base locale tables',
    () => {
      const manifest = deedTranslationManifest();
      for (const lang of tableLocales()) {
        const table = tables[lang];
        for (const row of manifest) {
          const value = table[row.id]?.[row.field];
          expect(
            value !== undefined && value.trim().length > 0,
            `${lang}.${row.id}.${row.field}`,
          ).toBe(true);
        }
      }
    },
  );

  it('carries only real catalog ids, and a title exactly where the deed rewards one', () => {
    for (const lang of tableLocales()) {
      for (const [id, entry] of Object.entries(tables[lang])) {
        const def = DEEDS[id];
        expect(def, `${lang}.${id} is not a catalog deed`).toBeDefined();
        if (entry.title !== undefined) {
          expect(def?.reward?.kind, `${lang}.${id} carries a title but the deed rewards none`).toBe(
            'title',
          );
        }
      }
    }
  });

  it('keeps every value free of em/en dashes and emoji (these files sit outside the overlay copy-scan exemption)', () => {
    const forbidden =
      /[\u{2013}\u{2014}\u{2015}]|[\u{1F000}-\u{1FAFF}]|[\u{1F1E6}-\u{1F1FF}]|[\u{2600}-\u{27BF}]|\u{FE0F}/u;
    // Prove the guard trips: a regex typo would otherwise make every assertion
    // below pass vacuously. Escape form on purpose, so this file stays clean
    // under the repo copy scan that the regex itself enforces.
    expect(forbidden.test('a\u2014b')).toBe(true);
    expect(forbidden.test('a-b')).toBe(false);
    for (const lang of tableLocales()) {
      for (const [id, entry] of Object.entries(tables[lang])) {
        for (const field of ['name', 'desc', 'title'] as const) {
          const value = entry[field];
          if (value !== undefined) {
            expect(forbidden.test(value), `${lang}.${id}.${field}: "${value}"`).toBe(false);
          }
        }
      }
    }
  });

  it('resolves per language, with es_ES and fr_CA inheriting their base under the delve-term overrides', () => {
    try {
      setLanguage('de_DE');
      expect(deedName('prog_first_steps')).toBe('Erste Schritte');
      expect(deedTitleText('prog_veteran')).toBe('Veteran');
      // Dialect inheritance: a non-overridden entry resolves byte-identically
      // to the base locale (the talent_i18n localeText dialect model).
      setLanguage('es_ES');
      const dialectName = deedName('prog_first_steps');
      const dialectDesc = deedDesc('col_discovery_250');
      // The delve deeds diverge with the dialect's own delve noun (the
      // shipped delveUi vocabulary: es_ES Profundidad, fr_CA excavation).
      expect(deedDesc('dlv_clears_50')).toContain('Profundidades');
      setLanguage('es');
      expect(deedName('prog_first_steps')).toBe(dialectName);
      expect(deedDesc('col_discovery_250')).toBe(dialectDesc);
      expect(deedDesc('dlv_clears_50')).not.toContain('Profundidades');
      setLanguage('fr_CA');
      expect(deedDesc('dlv_clears_50')).toContain('excavations');
      setLanguage('fr_FR');
      expect(deedDesc('dlv_clears_50')).toContain('plongées');
      // en_CA resolves to the authored English before the table is consulted.
      setLanguage('en_CA');
      expect(deedName('prog_first_steps')).toBe('First Steps');
      expect(deedTitleText('prog_veteran')).toBe('Veteran');
    } finally {
      setLanguage('en');
    }
  });

  it('dialect overrides carry only real catalog ids and obey the same copy rules', () => {
    const forbidden =
      /[\u{2013}\u{2014}\u{2015}]|[\u{1F000}-\u{1FAFF}]|[\u{1F1E6}-\u{1F1FF}]|[\u{2600}-\u{27BF}]|\u{FE0F}/u;
    // Prove the guard trips: a regex typo would otherwise make every assertion
    // below pass vacuously. Escape form on purpose, so this file stays clean
    // under the repo copy scan that the regex itself enforces.
    expect(forbidden.test('a\u2014b')).toBe(true);
    expect(forbidden.test('a-b')).toBe(false);
    for (const [dialect, table] of Object.entries(overrides)) {
      const base = dialect === 'es_ES' ? tables.es : tables.fr_FR;
      for (const [id, entry] of Object.entries(table)) {
        expect(DEEDS[id], `${dialect}.${id} is not a catalog deed`).toBeDefined();
        for (const field of ['name', 'desc', 'title'] as const) {
          const value = entry[field];
          if (value !== undefined) {
            expect(value.trim().length, `${dialect}.${id}.${field} empty`).toBeGreaterThan(0);
            expect(forbidden.test(value), `${dialect}.${id}.${field}: "${value}"`).toBe(false);
          }
        }
        // An override that is byte-identical to the base entry is dead weight
        // (the dialect gate philosophy: divergence-only).
        expect(
          JSON.stringify(entry) !== JSON.stringify(base[id]),
          `${dialect}.${id} is byte-identical to its base entry`,
        ).toBe(true);
      }
    }
  });
});
