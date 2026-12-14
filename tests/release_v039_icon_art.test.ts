import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ABILITIES, ITEMS } from '../src/sim/data';
import { ActionBarController } from '../src/ui/hud/action_bar/action_bar_controller';
import {
  ABILITY_ART_PENDING,
  abilityImageUrl,
  ITEM_ART_PENDING,
  itemImageUrl,
} from '../src/ui/icons';

interface AcceptedAsset {
  kind: 'ability' | 'aura';
  id: string;
  runtimeUrl: string;
  sourcePath: string;
  sourceBytes: number;
  sourceSha256: string;
  acceptedBytes: number;
  acceptedSha256: string;
  references: string[];
  prompt: string;
}

interface MappingAsset {
  id: string;
  runtimeUrl: string;
  sourcePath: string;
  sourceSha256: string;
  acceptedBytes: number;
  acceptedSha256: string;
  references: string[];
}

const repoRoot = process.cwd();
const recordPath = path.join(
  repoRoot,
  'docs/achievements/release-v039-icon-art-first-pass-2026-08-16/accepted-art.json',
);
const ACCEPTED_ART_SHA256 = '3d8cb36726050e3a708720b650744005f4ce23d3ac49c0323761441beb50eb51';
const SECOND_PASS_RECORD =
  'docs/achievements/release-v039-icon-art-second-pass-2026-08-16/accepted-art.json';
// Advanced at the feature/masterwrought release/v0.40.0 sync: the branch's
// three role foods (stonepot_stew, warspice_skewers, sageleaf_chowder) join
// the live isHotbarItemId census, so the sealed runtimeClosure.hotbarItems
// moves 72 to 75 (each food ships committed painted art, so painted moves
// with live and the no-gap assertions below still bind). Carried unchanged
// through the farming absorb (Phase 11d): farming's sixteen pending hotbar
// items are ITEM_ART_PENDING debt, outside the art-subject universe the
// record seals, so the record bytes did not move.
const SECOND_PASS_RECORD_SHA256 =
  // RE-MINTED at the Phase 11k QA release sync: each parent moved exactly one
  // number in the sealed record (ours the hotbar census 72 to 75 for the three
  // role foods, the release the ability census 410 to 412), the record
  // auto-merged carrying BOTH, and this seal is the merged file's own bytes.
  // RE-MINTED again at the release/v0.41.0 sync: the release moved the
  // ability census 412 to 402 (the ten Vale Cup sport abilities retired with
  // the Sowfield demolition), this branch holds the hotbar census at 75, the
  // record auto-merged carrying both again, and this seal is the merged
  // file's own bytes (shasum -a 256 of the record).
  // RE-MINTED at the v0.42.0 sync on 2026-08-31 (ours 2ab5c2f7d0, theirs
  // 22e909839f, base e6b8edb375). Both parents moved exactly one number in the
  // sealed record again, and nothing else: a line-by-line diff of the three
  // sides shows base->ours and base->theirs each touching only the two
  // runtimeClosure.hotbarItems lines. The base read 72 / 72; ours moved it to
  // 75 / 75 for the three phase 10 role foods; the release moved it to 73 / 73
  // for the Bonebound Rickshaw reins. Both additions are real hotbar items that
  // ship committed painted art, so the merged census is 76 / 76, and the record
  // was hand-merged to exactly that by substituting the two lines (never a JSON
  // round trip, which would reformat bytes the merge never touched). 76 is not
  // arithmetic: the "derives the sealed ability and hotbar-item totals from live
  // production inventories" case below computes artSubjectHotbarItemIds from the
  // live ITEMS inventory and independently asserts 76, and it read 76 against
  // the un-merged 73 record before the fix. The seal is `shasum -a 256` of the
  // merged file. The final v0.42 union adds the Lanternback Troll and
  // Chimeglass Tortoise reins, advancing the historical census to 78 / 78.
  // The Cluckwork Mech Bird then advances the final union to 79 / 79.
  // OSSBrain PR #3781 reconcile: the release's own arm (79) and the OSSBrain
  // candidate's arm (78, its two disjoint reins items on the shared 76 base)
  // are additive, so 76 + 3 + 2 = 81. Substituted the two hotbarItems lines
  // by hand again, never a JSON round trip. No capture or asset was retaken.
  // PR #3898 adds the four painted elixirs to the hotbar-eligible set, advancing
  // the sealed hotbarItems census 81 -> 85 without retaking any captures.
  // Groveheart's Sporemender Form (sporemender_form) advances the live ability
  // census 408 -> 409, two lines substituted by hand, no capture retaken.
  // Spore Burst (spore_burst) and the Nature's Boon passive (natures_boon)
  // advance it 409 -> 411 the same way.
  // Fieldcraft's Play Dead and Tactical Camo advance it 411 -> 413 the same way.
  // Bear Trap, Scatterbolt and Phosphor Flask advance it 413 -> 416.
  'b37dc011f28aae2d7b47f537d2c95787127242ee8971bd78ebf5c95e0c124f3d';
const EVIDENCE = {
  'icon-art-before-after-desktop.png': {
    sha256: '61d19fb321f2b30eb3749e0966f26efea0fa4df53edae4b253cfd70edb82cd7a',
  },
  'icon-art-before-after-mobile.png': {
    sha256: '9ae2dc510d304a3c3667fb611884055ef2b6cb3617f6806ed1e4f4c8dae69a8d',
  },
} as const;

const inventoryController = new ActionBarController({
  storage: {
    getItem: () => null,
    setItem: () => undefined,
    removeItem: () => undefined,
  },
  playerClass: 'warrior',
  playerName: 'IconArtInventory',
  playerLevel: () => 1,
  talentSpec: () => null,
  talentAllocation: () => ({ spec: null, rows: {} }),
  knownAbilityIds: () => [],
  hasAura: () => false,
  showAttackButton: () => true,
});

function shippingImageExists(runtimeUrl: string | null): boolean {
  if (!runtimeUrl?.startsWith('/')) return false;
  return existsSync(path.join(repoRoot, 'public', runtimeUrl.slice(1)));
}

describe('release v0.39 icon-art first-pass lineage', () => {
  it('pins every accepted painting to its prompt, references, and shipping bytes', () => {
    const recordBytes = readFileSync(recordPath);
    expect(createHash('sha256').update(recordBytes).digest('hex')).toBe(ACCEPTED_ART_SHA256);
    const record = JSON.parse(recordBytes.toString('utf8')) as {
      schemaVersion: number;
      batch: {
        id: string;
        acceptedDate: string;
        baseRelease: string;
        baseCommit: string;
        rasterGenerator: string;
        owner: string;
        license: string;
      };
      scope: {
        rasterPaintings: number;
        petActionCommands: number;
        exactRuntimeAuras: number;
      };
      generationContract: {
        oneCallPerDistinctAsset: boolean;
        freshDistinctCompositions: boolean;
        sourceRetention: string;
        processing: string;
        review: string;
      };
      assets: AcceptedAsset[];
    };
    const expectedIds = [
      'cheater_mark',
      'pet_aggressive',
      'pet_attack',
      'pet_defensive',
      'pet_feed',
      'pet_growl',
      'pet_mend',
      'pet_passive',
      'pet_water_jet',
    ];

    expect(record).toMatchObject({
      schemaVersion: 1,
      batch: {
        id: 'release-v039-icon-art-first-pass-2026-08-16',
        acceptedDate: '2026-08-16',
        baseRelease: 'release/v0.39.0',
        baseCommit: 'd2d1a8ad5c11',
        rasterGenerator: 'OpenAI built-in image generation',
        owner: 'World of ClaudeCraft',
        license: 'World of ClaudeCraft project-generated art, project asset, rights reserved',
      },
      scope: {
        rasterPaintings: 9,
        petActionCommands: 8,
        exactRuntimeAuras: 1,
      },
      generationContract: {
        oneCallPerDistinctAsset: true,
        freshDistinctCompositions: true,
        sourceRetention:
          'Accepted 1254px masters remain under the gitignored tmp/imagegen tree in this worktree.',
        processing:
          'Each square sRGB master was scaled to exact 128px and encoded as opaque WebP at quality 82 by scripts/convert_skill_icons_webp.mjs with its 15 KiB gate.',
        review:
          'Every source and shipping icon was inspected as a family at 128px and at its relevant 13px to 48px runtime sizes.',
      },
    });
    expect(record.assets.map(({ id }) => id).sort()).toEqual(expectedIds);

    const shippingHashes = new Set<string>();
    for (const asset of record.assets) {
      expect(asset.prompt, asset.id).toMatch(/^Use case: stylized-concept\n/);
      expect(asset.prompt, asset.id).toMatch(/\btext\b/i);
      expect(asset.prompt, asset.id).toMatch(/\bwatermark\b/i);
      expect(asset.sourcePath, asset.id).toMatch(/^tmp\/imagegen\//);
      expect(asset.sourceBytes, asset.id).toBeGreaterThan(0);
      expect(asset.sourceSha256, asset.id).toMatch(/^[0-9a-f]{64}$/);
      expect(asset.references.length, asset.id).toBeGreaterThanOrEqual(3);
      for (const reference of asset.references) {
        expect(existsSync(path.join(repoRoot, reference)), `${asset.id}: ${reference}`).toBe(true);
      }

      const file = path.join(repoRoot, 'public', asset.runtimeUrl.slice(1));
      const bytes = readFileSync(file);
      const hash = createHash('sha256').update(bytes).digest('hex');
      expect(bytes.length, asset.id).toBe(asset.acceptedBytes);
      expect(hash, asset.id).toBe(asset.acceptedSha256);
      shippingHashes.add(hash);
    }
    expect(shippingHashes.size).toBe(expectedIds.length);
  });

  it('retains desktop and mobile visual-review evidence', () => {
    const screenshotDir = path.join(
      repoRoot,
      'docs/screenshots/release-v039-icon-art-first-pass-2026-08-16',
    );
    const hashes = new Set<string>();
    for (const [file, expected] of Object.entries(EVIDENCE)) {
      const bytes = readFileSync(path.join(screenshotDir, file));
      expect(bytes.subarray(1, 4).toString('ascii'), file).toBe('PNG');
      expect(bytes.length, file).toBeGreaterThan(100_000);
      const hash = createHash('sha256').update(bytes).digest('hex');
      expect(hash, file).toBe(expected.sha256);
      hashes.add(hash);
    }
    expect(hashes.size).toBe(2);
  });

  it('keeps public mapping provenance identical to the sealed acceptance record', () => {
    const record = JSON.parse(readFileSync(recordPath, 'utf8')) as { assets: AcceptedAsset[] };
    const petMapping = JSON.parse(
      readFileSync(path.join(repoRoot, 'public/ui/skills/pet/mapping.json'), 'utf8'),
    ) as {
      abilities: Array<{
        abilityId: string;
        output: string;
        sourceFile: string;
        sourceSha256: string;
        acceptedBytes: number;
        acceptedSha256: string;
        references: Array<{ path: string }>;
      }>;
    };
    const auraMapping = JSON.parse(
      readFileSync(path.join(repoRoot, 'public/ui/auras/mapping.json'), 'utf8'),
    ) as {
      assets: Array<{
        auraId: string;
        output: string;
        sourceFile: string;
        sourceSha256: string;
        acceptedBytes: number;
        acceptedSha256: string;
        references: Array<{ path: string }>;
      }>;
    };
    const mapped: MappingAsset[] = [
      ...petMapping.abilities.map((entry) => ({
        id: entry.abilityId,
        runtimeUrl: `/ui/skills/pet/${entry.output}`,
        sourcePath: entry.sourceFile,
        sourceSha256: entry.sourceSha256,
        acceptedBytes: entry.acceptedBytes,
        acceptedSha256: entry.acceptedSha256,
        references: entry.references.map(({ path: referencePath }) => referencePath),
      })),
      ...auraMapping.assets
        .filter(({ auraId }) => auraId === 'cheater_mark')
        .map((entry) => ({
          id: entry.auraId,
          runtimeUrl: `/ui/auras/${entry.output}`,
          sourcePath: entry.sourceFile,
          sourceSha256: entry.sourceSha256,
          acceptedBytes: entry.acceptedBytes,
          acceptedSha256: entry.acceptedSha256,
          references: entry.references.map(({ path: referencePath }) => referencePath),
        })),
    ];
    const acceptedById = new Map(record.assets.map((asset) => [asset.id, asset]));

    expect(mapped.map(({ id }) => id).sort()).toEqual(record.assets.map(({ id }) => id).sort());
    for (const mapping of mapped) {
      const accepted = acceptedById.get(mapping.id);
      expect(accepted, `${mapping.id} accepted record`).toBeDefined();
      expect(mapping, mapping.id).toEqual({
        id: accepted?.id,
        runtimeUrl: accepted?.runtimeUrl,
        sourcePath: accepted?.sourcePath,
        sourceSha256: accepted?.sourceSha256,
        acceptedBytes: accepted?.acceptedBytes,
        acceptedSha256: accepted?.acceptedSha256,
        references: accepted?.references,
      });
    }
  });
});

describe('release v0.39 icon-art second-pass lineage', () => {
  it('seals every cohort and new-family shipping catalog behind one immutable record', () => {
    const aggregateBytes = readFileSync(path.join(repoRoot, SECOND_PASS_RECORD));
    expect(createHash('sha256').update(aggregateBytes).digest('hex')).toBe(
      SECOND_PASS_RECORD_SHA256,
    );
    const aggregate = JSON.parse(aggregateBytes.toString('utf8')) as {
      schemaVersion: number;
      batch: {
        id: string;
        baseRelease: string;
        baseCommit: string;
        rasterGenerator: string;
      };
      scope: {
        acceptedPaintings: number;
        newPaintedIdentities: number;
        legacySkillReplacements: number;
        families: Record<string, number>;
      };
      generation: {
        builtInImagegenCalls: number;
        acceptedPaintings: number;
        acceptedFirstOutputs: number;
        rejectedOutputs: number;
        retriedAssets: string[];
      };
      acceptedRecords: Array<{
        family: string;
        acceptedCount: number;
        path: string;
        sha256: string;
      }>;
      shippingCatalogs: Array<{
        family: string;
        assetCount: number;
        secondPassAssetCount: number;
        path: string;
        sha256: string;
      }>;
      runtimeClosure: {
        abilities: { live: number; painted: number };
        hotbarItems: { live: number; painted: number };
        fixedActions: { painted: number };
        mobAuraRouting: { paintedFamilies: number; exactRuntimeIds: number };
        fiesta: { augments: number; powerups: number; painted: number };
        rollableDelveAffixes: { live: number; painted: number };
        remainingExactLiveSemanticRasterGaps: number;
      };
    };

    expect(aggregate).toMatchObject({
      schemaVersion: 1,
      batch: {
        id: 'release-v039-icon-art-second-pass-2026-08-16',
        baseRelease: 'release/v0.39.0',
        baseCommit: 'd2d1a8ad5c11',
        rasterGenerator: 'OpenAI built-in image generation',
      },
      scope: {
        acceptedPaintings: 223,
        newPaintedIdentities: 165,
        legacySkillReplacements: 58,
        families: {
          runtimeAuras: 128,
          delveAffixes: 6,
          fiesta: 24,
          currency: 6,
          reliquary: 1,
          legacySkills: 58,
        },
      },
      generation: {
        builtInImagegenCalls: 224,
        acceptedPaintings: 223,
        acceptedFirstOutputs: 222,
        rejectedOutputs: 1,
        retriedAssets: ['dismiss_pet'],
      },
      runtimeClosure: {
        // 412 from the release side (its own two new abilities), 75 on this
        // branch: the three phase 10 role foods joined the census (see the
        // record-sha comment above). The art-subject universe, live minus
        // ITEM_ART_PENDING.
        // 402 at the release/v0.41.0 sync: the ten Vale Cup sport abilities
        // retired with the New Eastbrook program's Sowfield demolition, plus
        // the release arm's two new abilities riding the v0.40.0 sync merge.
        // The hotbar census stays at this branch's 75 (the release's own arm
        // read 72 without the three role foods).
        abilities: { live: 416, painted: 416 },
        // 76 at the first v0.42.0 sync: the release's one new hotbar item, the
        // Bonebound Rickshaw reins (reins_rickshaw_mount, kind 'mount'), joins
        // the census and ships committed painted art, so painted moves with
        // live (the release's own arm read 72 to 73, without the three role
        // foods).
        // The final union adds the two painted reins from PR #3439 and the
        // Cluckwork Mech Bird store-mount reins (79), then the OSSBrain PR
        // #3781 reconcile's own Goblin Rocket Sled and Rallycart RXT reins
        // (both committed painted art, kind 'mount') add two more: 81.
        // The four painted elixirs added by the action-bar eligibility change
        // advance the sealed hotbar item census to 85.
        hotbarItems: { live: 85, painted: 85 },
        fixedActions: { painted: 11 },
        mobAuraRouting: { paintedFamilies: 44, exactRuntimeIds: 89 },
        fiesta: { augments: 20, powerups: 4, painted: 24 },
        rollableDelveAffixes: { live: 6, painted: 6 },
        remainingExactLiveSemanticRasterGaps: 0,
      },
    });

    expect(aggregate.acceptedRecords).toHaveLength(9);
    const recordHashes = new Set<string>();
    for (const record of aggregate.acceptedRecords) {
      const bytes = readFileSync(path.join(repoRoot, record.path));
      expect(createHash('sha256').update(bytes).digest('hex'), record.family).toBe(record.sha256);
      expect(record.acceptedCount, record.family).toBeGreaterThan(0);
      recordHashes.add(record.sha256);
    }
    expect(recordHashes.size).toBe(aggregate.acceptedRecords.length);
    expect(
      aggregate.acceptedRecords
        .filter(({ family }) => family.includes('legacy-'))
        .reduce((sum, { acceptedCount }) => sum + acceptedCount, 0),
    ).toBe(58);
    expect(
      aggregate.acceptedRecords
        .filter(({ family }) => !family.includes('legacy-'))
        .reduce((sum, { acceptedCount }) => sum + acceptedCount, 0),
    ).toBe(140);

    expect(aggregate.shippingCatalogs.map(({ family }) => family).sort()).toEqual([
      'auras',
      'currency',
      'delve-affixes',
      'fiesta',
      'reliquary',
    ]);
    // These are historical census pins, not assertions that a live mapping
    // can never gain a later release's assets. The aggregate file itself is
    // byte-sealed above; keep its catalog snapshot internally coherent while
    // current catalog coverage is exercised by the live routing test below.
    const catalogHashes = new Set<string>();
    for (const catalog of aggregate.shippingCatalogs) {
      expect(catalog.assetCount, catalog.family).toBeGreaterThanOrEqual(
        catalog.secondPassAssetCount,
      );
      expect(catalog.path, catalog.family).toMatch(/^public\/ui\/.+\/mapping\.json$/);
      expect(catalog.sha256, catalog.family).toMatch(/^[0-9a-f]{64}$/);
      expect(catalogHashes.has(catalog.sha256), catalog.sha256).toBe(false);
      catalogHashes.add(catalog.sha256);
    }
    expect(
      aggregate.shippingCatalogs.reduce(
        (sum, { secondPassAssetCount }) => sum + secondPassAssetCount,
        0,
      ),
    ).toBe(aggregate.scope.newPaintedIdentities);
  });

  it('keeps the sealed historical totals while current production remains fully painted', () => {
    const aggregate = JSON.parse(readFileSync(path.join(repoRoot, SECOND_PASS_RECORD), 'utf8')) as {
      runtimeClosure: {
        abilities: { live: number; painted: number };
        hotbarItems: { live: number; painted: number };
      };
    };
    // The ART-SUBJECT split, the same rule the hotbar items use below: an
    // explicitly parked id (ABILITY_ART_PENDING, glyph-only until its art
    // pass) is outside the painted census, and a parked id that ships art
    // anyway is a stale entry.
    const pendingAbilityIds = Object.keys(ABILITIES).filter((id) => ABILITY_ART_PENDING.has(id));
    const liveAbilityIds = Object.keys(ABILITIES).filter((id) => !ABILITY_ART_PENDING.has(id));
    const paintedAbilityIds = new Set(
      liveAbilityIds.filter((id) => shippingImageExists(abilityImageUrl(id))),
    );
    expect(
      pendingAbilityIds.filter((id) =>
        shippingImageExists(`/ui/skills/${ABILITIES[id].class}/${id}.webp`),
      ),
      'no parked ability ships committed art (a stale ABILITY_ART_PENDING entry)',
    ).toEqual([]);
    const liveHotbarItemIds = Object.keys(ITEMS).filter((id) =>
      inventoryController.isHotbarItemId(id),
    );
    // The current ART-SUBJECT split uses the same rule as item_art_audit: any
    // explicitly parked id is excluded. The Masterwrought art wave clears the
    // park, while the v0.39 evidence below remains a sealed historical census.
    const pendingHotbarItemIds = liveHotbarItemIds.filter((id) => ITEM_ART_PENDING.has(id));
    const artSubjectHotbarItemIds = liveHotbarItemIds.filter((id) => !ITEM_ART_PENDING.has(id));
    const paintedHotbarItemIds = new Set(
      artSubjectHotbarItemIds.filter((id) => shippingImageExists(itemImageUrl(id))),
    );

    expect(new Set(liveAbilityIds).size, 'live ability ids remain unique').toBe(
      liveAbilityIds.length,
    );
    // Integration 45 paints the four previously parked abilities.
    expect(liveAbilityIds, 'live production ability inventory').toHaveLength(423);
    expect(
      liveAbilityIds.filter((id) => !paintedAbilityIds.has(id)),
      'every live ability resolves through production to committed painted art',
    ).toEqual([]);
    // Fieldcraft and druid reworks expand the painted production census by eight.
    expect(paintedAbilityIds.size).toBe(423);
    expect(aggregate.runtimeClosure.abilities).toEqual({ live: 416, painted: 416 });

    expect(new Set(liveHotbarItemIds).size, 'live hotbar item ids remain unique').toBe(
      liveHotbarItemIds.length,
    );
    // The 79 identities in the final historical census plus the 20
    // formerly parked farming, food, rod, and hoe hotbar items, plus
    // field_kit (Intentional Gathering, PR3: use.type 'harvestPreference'
    // joined the hotbar-eligible set, with committed art from launch) = 100.
    // The OSSBrain PR #3781 reconcile's two new mount reins items
    // (reins_goblin_rocket_sled, reins_rallycart_rxt) each ship committed
    // painted art and are never ITEM_ART_PENDING, so they join the
    // art-subject set directly: 102. Converting all five premium mounts to
    // skins retires their unusable reins from the hotbar: 102 - 5 = 97.
    // PR #3898 admits the four painted elixirs to the production hotbar item
    // inventory. The production set is broader than the sealed historical
    // second-pass record because it also includes later pending-art families.
    // The Viridian Valestrider's reins ship painted art the same way: 102.
    // The trinket slot (PR 4173) admits its 18 usable trinkets to the hotbar
    // (isHotbarItemId), each with committed painted art: 120.
    // The Buried Hoards quartermaster consumables (the 2026-09-28 release/v0.44.0
    // merge into feature/buried-hoards: potion_of_invisibility and
    // elixir_of_mana_regeneration) ship committed painted art: 122.
    // Balgath's five trinkets join the same way (the Barrowstone Heart too: its slot
    // shows the statue's internal cooldown), painted in balgath-loot-icons-2026-09-28: 127.
    // + the five-dungeon rework (PR 4352) on the v0.45.0 integration: 133.
    // + the referral stamp-card rewards on the same integration (referral_fog_charm,
    // referral_hollow_charm, reins_referral_raptor, reins_referral_tank): 137 live.
    // Their own paintings now ship in referral-reward-icons-v045-2026-10-22,
    // plus reins_nightwing_chimera, so all 138 live hotbar items are painted; none remain parked.
    // Wobbles the Slime's reins ship committed art (a render of the mount): 139.
    // Halloween adds 22 usable rewards with committed item art.
    // The equipped legendary band now grants the Riftwalk shortcut.
    expect(liveHotbarItemIds).toContain('riftforged_band');
    expect(liveHotbarItemIds, 'production isHotbarItemId inventory').toHaveLength(276);
    expect(
      artSubjectHotbarItemIds,
      'production isHotbarItemId art-subject inventory (live minus ITEM_ART_PENDING)',
    ).toHaveLength(276);
    expect([...pendingHotbarItemIds].sort(), 'ITEM_ART_PENDING hotbar items').toEqual([]);
    expect(
      pendingHotbarItemIds.filter((id) => shippingImageExists(`/ui/items/${id}.webp`)),
      'no pending hotbar item ships committed art (a stale ITEM_ART_PENDING entry)',
    ).toEqual([]);
    expect(
      artSubjectHotbarItemIds.filter((id) => !paintedHotbarItemIds.has(id)),
      'every art-subject hotbar item resolves to committed painted art',
    ).toEqual([]);
    expect(aggregate.runtimeClosure.hotbarItems).toEqual({ live: 85, painted: 85 });
  });
});
