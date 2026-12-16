import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { validateAcceptedArtManifest } from '../scripts/lib/icon_asset_audit.mjs';
import { ITEM_ART_AUDIT_RENDERER_FINGERPRINT } from '../scripts/lib/item_art_audit.mjs';
import { heroicVariantId } from '../src/sim/content/heroic_variants';
import { HOARD_ITEMS } from '../src/sim/content/hoard_loot';
import { QUEST_LEVELING_GEAR_ITEMS } from '../src/sim/content/quest_leveling_gear';
import { ITEMS } from '../src/sim/data';
import { ITEM_ART_PENDING } from '../src/ui/icons';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const evidenceDir = 'docs/achievements/item-art-consistency-2026-08-09';
const manifestPath = path.join(repoRoot, evidenceDir, 'accepted-art.json');
const BATCH_ID = 'item-art-consistency-2026-08-09';
const CURRENT_EVIDENCE_DIR = 'docs/achievements/masterwrought-art-completion-2026-09-02';
const CURRENT_VERDICT_PATH = `${CURRENT_EVIDENCE_DIR}/final-item-art-audit-verdict.json`;
const CURRENT_BATCH_ID = 'masterwrought-art-completion-2026-09-02';
const FIELD_KIT_EVIDENCE_DIR = 'docs/achievements/intentional-gathering-field-kit-2026-09-06';
const FIELD_KIT_BATCH_ID = 'intentional-gathering-field-kit-2026-09-06';
const CRUCIBLE_BATCH_ID = 'crucible-professions-2026-09-05';
const LICENSE = 'World of ClaudeCraft project-generated art, project asset, rights reserved';

// Integration45 current owners, also pinned by per-batch accepted-art tests.
const BACKLOG_BATCH_IDS = [
  'warfare-season2-warrior-icons-2026-10-22',
  'warfare-season2-paladin-icons-2026-10-22',
  'warfare-season2-hunter-icons-2026-10-22',
  'warfare-season2-rogue-icons-2026-10-22',
  'warfare-season2-priest-icons-2026-10-22',
  'warfare-season2-shaman-icons-2026-10-22',
  'warfare-season2-mage-icons-2026-10-22',
  'warfare-season2-warlock-icons-2026-10-22',
  'warfare-season2-druid-icons-2026-10-22',
  'horse-whistle-icon-v045-2026-10-22',
  'referral-reward-icons-v045-2026-10-22',
  'hoard-arcane-painted-icons-v045-2026-10-22',
  'hoard-frost-painted-icons-v045-2026-10-22',
  'hoard-ember-painted-icons-v045-2026-10-22',
  'hoard-storm-painted-icons-v045-2026-10-22',
  'hoard-brute-painted-icons-v045-2026-10-22',
  'hoard-venom-painted-icons-v045-2026-10-22',
  'hoard-necro-painted-icons-v045-2026-10-22',
  'hoard-tide-painted-icons-v045-2026-10-22',
  'faction-rift-painted-icons-v045-2026-10-22',
  'faction-church-painted-icons-v045-2026-10-22',
  'faction-automaton-painted-icons-v045-2026-10-22',
  'clue-painted-icons-v045-2026-10-22',
  'rewards-painted-icons-v045-2026-10-22',
  'dungeon-bastion-painted-icons-v045-2026-10-22',
  'dungeon-temple-painted-icons-v045-2026-10-22',
  'dungeon-wildheart-painted-icons-v045-2026-10-22',
  'dungeon-gravewyrm-painted-icons-v045-2026-10-22',
  'dungeon-crypt-painted-icons-v045-2026-10-22',
  'dungeon-bastion-blues-painted-icons-v045-2026-10-22',
  'dungeon-temple-blues-painted-icons-v045-2026-10-22',
  'dungeon-crypt-blues-painted-icons-v045-2026-10-22',
];

// Preserve historical membership through explicit supersession records.
function replacedBatchItemIds(mapping: ItemMapping, oldBatchId: string): string[] {
  return mapping.generatedBatches
    .filter(({ batchId }) => BACKLOG_BATCH_IDS.includes(batchId ?? ''))
    .flatMap(({ provenanceRecord }) => {
      const manifest = readJson<{
        assets: Array<{ id: string; superseded?: { batchId: string } }>;
      }>(String(provenanceRecord));
      return manifest.assets
        .filter((asset) => asset.superseded?.batchId === oldBatchId)
        .map(({ id }) => id);
    });
}

type ReportPin = {
  chunk: string;
  path: string;
  acceptedSha256: string;
  acceptedBytes: number;
  itemIds: string[];
};

type ReplacementAsset = {
  kind: 'item';
  id: string;
  batch: string;
  runtimeUrl: string;
  acceptedSha256: string;
  acceptedBytes: number;
  generationReport: string;
};

type SupersessionRecord = {
  itemId: string;
  historicalAcceptedArt?: {
    path: string;
    assetKey: string;
  };
  previous: {
    shipping: {
      commit: string;
      sha256: string;
      bytes: number;
    };
    provenanceClass: string;
    owner: Record<string, unknown>;
  };
  replacementReason: string;
  replacement: {
    batchId: string;
    acceptedSha256: string;
    acceptedBytes: number;
    generationReport: string;
  };
};

type ItemArtConsistencyManifest = {
  schemaVersion: 1;
  batch: {
    id: string;
    acceptedDate: string;
    rasterGenerator: string;
    owner: string;
    license: string;
    styleContractId: string;
  };
  scope: {
    itemPaintings: number;
    formerCraftPixIdentityReferences: number;
    formerMountRenderIdentityReferences: number;
    formerGeneratedPaintings: number;
    generationReports: number;
  };
  supersessionAuditAdditions: Array<{
    id: string;
    preTaskShipping: SupersessionRecord['previous']['shipping'];
    oldProvenanceClass: string;
    oldProvenanceOwner: Record<string, unknown>;
  }>;
  contracts: {
    item: {
      width: number;
      height: number;
      maxBytes: number;
      alpha: 'opaque';
    };
  };
  styleContract: {
    id: string;
    document: string;
  };
  sourceEvidence: Array<{
    path: string;
    acceptedSha256: string;
    acceptedBytes: number;
  }>;
  generationReports: ReportPin[];
  targetSets: {
    items: string[];
    formerCraftPixIdentityReferences: string[];
    formerMountRenderIdentityReferences: string[];
    formerGeneratedPaintings: string[];
  };
  assets: ReplacementAsset[];
  supersedes: SupersessionRecord[];
};

type ItemMapping = {
  license?: string;
  note: string;
  entries: Array<{ itemId: string; license?: string }>;
  generatedBatches: Array<{
    batchId?: string;
    source: string;
    owner?: string;
    license: string;
    styleReference: string;
    styleContract?: { id: string; document: string };
    commonPrompt: string;
    provenanceRecord?: string;
    provenanceRecords?: string[];
    provenance?: string;
    itemIds: string[];
  }>;
};

type FinalAuditShippingPin = {
  id: string;
  path: string;
  sha256: string;
  bytes: number;
};

type FinalAuditVerdict = {
  schemaVersion: 1;
  generatedAt: string;
  auditScope: {
    baselineCommit: string;
    branch: string;
    shippingDirectory: string;
    itemArtFilesReviewed: number;
    liveItemDefinitions: number;
    generatedHeroicDefinitions: number;
    heroicDefinitionsWithOwnWebp: number;
    heroicWeaponArtAliases: number;
    modifiedItemArtCount: number;
    modifiedItemArtPaths: string[];
    groups: Record<string, number>;
    incrementalReviews: Array<{
      reviewedAt: string;
      branch: string;
      reviewer: string;
      addedIds?: string[];
      replacedIds?: string[];
      provenance: string[];
      note: string;
    }>;
  };
  reviewContract: {
    everyShippingFileReviewedInModes: string[];
  };
  machineChecks: {
    passed: boolean;
    requiredDimensions: number[];
    requiredFormat: string;
    requiredColorspace: string;
    requiredOpaque: boolean;
    maximumBytes: number;
    invalidIds: string[];
    duplicateHashGroups: unknown[];
  };
  visualVerdict: {
    status: string;
    passCount: number;
    passIds: string[];
    watchCount: number;
    watch: unknown[];
    rejectCount: number;
    reject: unknown[];
    summary: string;
  };
  nonVisualContentWatch: Array<{
    id: string;
    severity: string;
    reason: string;
    recommendation: string;
  }>;
  resolvedDuringAudit: Array<{
    ids: string[];
    finalDisposition: string;
    finalShipping: FinalAuditShippingPin[];
  }>;
  evidence: {
    catalog: { path: string; sha256: string; bytes: number };
    rendererFingerprint: string;
    sheetCount: number;
    sheetModeCounts: Record<string, number>;
    sheetSetSha256: string;
    sheets: Array<{
      path: string;
      sha256: string;
      bytes: number;
      width: number;
      height: number;
      format: string;
    }>;
    shippingCatalogSha256: string;
  };
};

const sha256 = (bytes: Buffer): string => createHash('sha256').update(bytes).digest('hex');
const sorted = (values: Iterable<string>): string[] => [...values].sort();

function readJson<T>(relativePath: string): T {
  return JSON.parse(readFileSync(path.join(repoRoot, relativePath), 'utf8')) as T;
}

function manifest(): ItemArtConsistencyManifest {
  expect(existsSync(manifestPath), 'item-art consistency accepted-art manifest').toBe(true);
  return JSON.parse(readFileSync(manifestPath, 'utf8')) as ItemArtConsistencyManifest;
}

function duplicateValues(values: string[]): string[] {
  return sorted(new Set(values.filter((value, index) => values.indexOf(value) !== index)));
}

function requireSameIds(label: string, left: string[], right: string[]): void {
  const leftSorted = sorted(left);
  const rightSorted = sorted(right);
  if (JSON.stringify(leftSorted) !== JSON.stringify(rightSorted)) {
    throw new Error(`${label} must name the same item IDs`);
  }
}

function validateSupersessionGraph(value: ItemArtConsistencyManifest): void {
  const targetIds = value.targetSets.items;
  const assetIds = value.assets.map(({ id }) => id);
  const supersededIds = value.supersedes.map(({ itemId }) => itemId);
  const reportIds = value.generationReports.flatMap(({ itemIds }) => itemIds);

  for (const [label, ids] of [
    ['targetSets.items', targetIds],
    ['assets', assetIds],
    ['supersedes', supersededIds],
    ['generationReports.itemIds', reportIds],
  ] as const) {
    const duplicates = duplicateValues(ids);
    if (duplicates.length > 0)
      throw new Error(`${label} has duplicate IDs: ${duplicates.join(', ')}`);
  }
  const assetById = new Map(value.assets.map((asset) => [asset.id, asset]));
  for (const record of value.supersedes) {
    if (!assetById.has(record.itemId)) {
      throw new Error(`dangling supersession record ${record.itemId}`);
    }
  }
  requireSameIds('assets and targetSets.items', assetIds, targetIds);
  requireSameIds('supersedes and targetSets.items', supersededIds, targetIds);
  requireSameIds('generation reports and targetSets.items', reportIds, targetIds);

  for (const record of value.supersedes) {
    const asset = assetById.get(record.itemId);
    if (!asset) throw new Error(`dangling supersession record ${record.itemId}`);
    if (record.replacement.batchId !== value.batch.id) {
      throw new Error(`${record.itemId} replacement batch does not match the manifest batch`);
    }
    if (
      record.replacement.acceptedSha256 !== asset.acceptedSha256 ||
      record.replacement.acceptedBytes !== asset.acceptedBytes ||
      record.replacement.generationReport !== asset.generationReport
    ) {
      throw new Error(`${record.itemId} replacement pins do not match its accepted asset`);
    }
    if (record.previous.shipping.sha256 === record.replacement.acceptedSha256) {
      throw new Error(`${record.itemId} did not replace its previous shipping bytes`);
    }
    if (!record.replacementReason.trim()) {
      throw new Error(`${record.itemId} needs a replacement reason`);
    }
  }
}

function reportShipping(record: Record<string, unknown>): Record<string, unknown> {
  const shippingRecord = record.shipping;
  const shipping =
    shippingRecord && typeof shippingRecord === 'object' && !Array.isArray(shippingRecord)
      ? ((shippingRecord as Record<string, unknown>).public ?? shippingRecord)
      : record.final;
  if (!shipping || typeof shipping !== 'object' || Array.isArray(shipping)) {
    throw new Error(`report record ${String(record.id)} has no shipping or final record`);
  }
  return shipping as Record<string, unknown>;
}

/** The trinket slot's icon batch: additive beyond the whole historical chain,
 *  like the Field Kit and the reins icons. */
const TRINKET_ICON_BATCH_ID = 'trinket-slot-icons-2026-09-23';
function trinketIconIds(batches: Array<{ batchId?: unknown; itemIds: string[] }>): string[] {
  const ids = batches.find(({ batchId }) => batchId === TRINKET_ICON_BATCH_ID)?.itemIds ?? [];
  expect(ids).toHaveLength(18);
  return ids;
}

describe('item-art consistency accepted-art provenance', () => {
  it('pins the exact scope, style contract, and byte-identical generation reports', () => {
    const value = manifest();
    expect(() => validateAcceptedArtManifest(value)).not.toThrow();
    expect(value.batch).toEqual({
      id: BATCH_ID,
      acceptedDate: '2026-08-09',
      rasterGenerator: 'OpenAI built-in image generation',
      owner: 'World of ClaudeCraft',
      license: LICENSE,
      styleContractId: 'woc-item-icon-v1',
    });
    expect(value.scope).toEqual({
      itemPaintings: 274,
      formerCraftPixIdentityReferences: 255,
      formerMountRenderIdentityReferences: 9,
      formerGeneratedPaintings: 10,
      generationReports: 9,
    });
    expect(value.contracts).toEqual({
      item: { width: 128, height: 128, maxBytes: 15_360, alpha: 'opaque' },
    });
    expect(value.styleContract).toEqual({
      id: 'woc-item-icon-v1',
      document: 'docs/design/item-icon-art-style.md',
    });
    expect(value.targetSets.items).toHaveLength(274);
    expect(value.targetSets.formerCraftPixIdentityReferences).toHaveLength(255);
    expect(value.targetSets.formerMountRenderIdentityReferences).toHaveLength(9);
    expect(value.targetSets.formerGeneratedPaintings).toHaveLength(10);
    expect(value.targetSets.items).toEqual(sorted(new Set(value.targetSets.items)));
    expect(value.assets.map(({ id }) => id)).toEqual(value.targetSets.items);
    expect(value.supersedes.map(({ itemId }) => itemId)).toEqual(value.targetSets.items);
    expect(
      sorted([
        ...value.targetSets.formerCraftPixIdentityReferences,
        ...value.targetSets.formerMountRenderIdentityReferences,
        ...value.targetSets.formerGeneratedPaintings,
      ]),
    ).toEqual(value.targetSets.items);

    expect(value.sourceEvidence).toEqual([
      {
        path: `${evidenceDir}/supersession-audit.json`,
        acceptedSha256: '1277db8f1d4257c412b40c3db1e9f096d0b6544e6019b2dfbe7b56f775faf094',
        acceptedBytes: 294_428,
      },
      {
        // Re-minted by the farming absorb's --refresh-verdict run: only the
        // catalog sha and the lib self-hash moved, so the byte count held.
        path: `${evidenceDir}/final-item-art-audit-verdict.json`,
        // Re-minted by the OSSBrain PR #3781 reconcile into release/v0.42.0: the
        // release side's 1153 (Masterwrought) and the candidate's 1071 (the
        // Goblin Rocket Sled and Rallycart RXT reins icons) are disjoint
        // additions over the shared 1069 base, so the merged scope is
        // 1069 + 84 + 2 = 1155.
        acceptedSha256: 'cc7a2254f1ad5a0335494d4afee6642d3a514d762a19e23bac00c979795b5832',
        acceptedBytes: 140_013,
      },
    ]);
    for (const evidence of [...value.sourceEvidence, ...value.generationReports]) {
      const bytes = readFileSync(path.join(repoRoot, evidence.path));
      expect(bytes.length, `${evidence.path} bytes`).toBe(evidence.acceptedBytes);
      expect(sha256(bytes), `${evidence.path} sha256`).toBe(evidence.acceptedSha256);
    }

    expect(
      value.generationReports.map(
        ({ chunk, path: reportPath, acceptedSha256, acceptedBytes, itemIds }) => ({
          chunk,
          path: reportPath,
          acceptedSha256,
          acceptedBytes,
          itemCount: itemIds.length,
        }),
      ),
    ).toEqual([
      {
        chunk: 'A',
        path: `${evidenceDir}/chunk-a-generation-report.json`,
        acceptedSha256: '2133e446fd170e6e6382c3ddddef24795ae69b20df8ebec9dd973cdf3d6c8ded',
        acceptedBytes: 587_553,
        itemCount: 45,
      },
      {
        chunk: 'B',
        path: `${evidenceDir}/chunk-b-generation-report.json`,
        acceptedSha256: '1ea2f46ece8ef41809302cf159556cdee08ce62ecb05aff7420ff70a6b0447f3',
        acceptedBytes: 738_345,
        itemCount: 45,
      },
      {
        chunk: 'C',
        path: `${evidenceDir}/chunk-c-generation-report.json`,
        acceptedSha256: '0f45e6a5ff56de805f3b535056682a5f64c4d03c941d79bf152d996e3c5f597e',
        acceptedBytes: 427_443,
        itemCount: 45,
      },
      {
        chunk: 'D',
        path: `${evidenceDir}/chunk-d-generation-report.json`,
        acceptedSha256: '2fc4c64159c83830910c92143f22c384d7b878bc31388a5c036fb09aeb0856bb',
        acceptedBytes: 609_056,
        itemCount: 44,
      },
      {
        chunk: 'E',
        path: `${evidenceDir}/chunk-e-generation-report.json`,
        acceptedSha256: '45abd0d3e40f743b1327d9ecc9b07656c9f107175a15e44d6c652f050d5aaed3',
        acceptedBytes: 695_492,
        itemCount: 44,
      },
      {
        chunk: 'F-main',
        path: `${evidenceDir}/chunk-f-main-generation-report.json`,
        acceptedSha256: '76b3fa86d05ba4a2dbf448e4639daa88eea646cef5bbf90bd4e11a59bca1d9e6',
        acceptedBytes: 583_735,
        itemCount: 34,
      },
      {
        chunk: 'F-tail',
        path: `${evidenceDir}/chunk-f-tail-generation-report.json`,
        acceptedSha256: '9b99a60216133745bb81675dd1941d63354cdcffb558edf6d9319bc61e647975',
        acceptedBytes: 135_422,
        itemCount: 10,
      },
      {
        chunk: 'G',
        path: `${evidenceDir}/chunk-g-generation-report.json`,
        acceptedSha256: '74276c1c09f025d58955831eb1a98368e9aa33b8f7ccbfcc8214dee5dbe842e9',
        acceptedBytes: 29_063,
        itemCount: 5,
      },
      {
        chunk: 'H',
        path: `${evidenceDir}/chunk-h-generation-report.json`,
        acceptedSha256: '5dd78c610532b28780091238c9bd1ad3df4e4cc31261dba38fd36b204144617e',
        acceptedBytes: 13_777,
        itemCount: 2,
      },
    ]);
    const assetById = new Map(value.assets.map((asset) => [asset.id, asset]));
    for (const reportPin of value.generationReports) {
      const report = readJson<{ records: Array<Record<string, unknown>> }>(reportPin.path);
      const reportIds = report.records.map(({ id }) => String(id));
      expect(reportIds, `${reportPin.chunk} report ids`).toEqual(reportPin.itemIds);
      for (const record of report.records) {
        const id = String(record.id);
        const shipping = reportShipping(record);
        const asset = assetById.get(id);
        expect(asset, `${reportPin.chunk}:${id} accepted asset`).toBeDefined();
        expect(asset?.generationReport).toBe(reportPin.path);
        expect(shipping.path, `${reportPin.chunk}:${id} shipping path`).toBe(
          `public/ui/items/${id}.webp`,
        );
        expect(shipping.sha256, `${reportPin.chunk}:${id} shipping hash`).toBe(
          asset?.acceptedSha256,
        );
        expect(shipping.bytes, `${reportPin.chunk}:${id} shipping bytes`).toBe(
          asset?.acceptedBytes,
        );
      }
    }
  });

  it('pins the sealed historical visual audit and its internal evidence digests', () => {
    const verdictPath = `${evidenceDir}/final-item-art-audit-verdict.json`;
    const readme = readFileSync(path.join(repoRoot, evidenceDir, 'README.md'), 'utf8');
    expect(readme).toContain('`final-item-art-audit-verdict.json`');
    expect(readme).toContain('node scripts/item_art_audit.mjs\n');
    expect(readme).toContain('node scripts/item_art_audit.mjs --refresh-verdict');
    const verdictBytes = readFileSync(path.join(repoRoot, verdictPath));
    expect(verdictBytes.length).toBe(140_013);
    expect(sha256(verdictBytes)).toBe(
      'cc7a2254f1ad5a0335494d4afee6642d3a514d762a19e23bac00c979795b5832',
    );
    const verdict = JSON.parse(verdictBytes.toString('utf8')) as FinalAuditVerdict;

    expect(verdict.schemaVersion).toBe(1);
    expect(verdict.generatedAt).toBe('2026-08-10T04:33:00.640Z');
    expect(verdict.auditScope).toMatchObject({
      baselineCommit: 'aee195551b5aef628eb7a72192117d7e3079818e',
      branch: 'feature/placeholder-art-completion-v036',
      shippingDirectory: 'public/ui/items',
      // 907 / 922 on the Masterwrought branch, 829 / 844 on release v0.41.0;
      // 913 / 928 at the merge (the release's six art-shipping ids join both
      // terms), measured as the committed .webp count under public/ui/items
      // and as live ITEMS minus ITEM_ART_PENDING. 920 / 935 at the v0.41.0
      // release-batch sync: the release's seven painted bank bags join both
      // terms. 1124 / 1139 at the v0.41.0 Crucible sync: the release's own
      // arm reached 1040 / 1055 (its 204 post-base Crucible ids: nine painted
      // raid weapons, two Varkhul legendary renders, the 192-piece set wave
      // and the Core of the Last Flame reagent), and those 204 join both
      // terms; the debt term stays this branch's 81.
      // 1125 / 1140 at the v0.42.0 sync: the release's own arm reached
      // 1041 / 1056 with one post-base id, the Bonebound Rickshaw reins
      // (reins_rickshaw_mount), which ships committed art, so it joins both
      // terms; the debt term stays this branch's 81. Re-counted on the merged
      // tree as 1125 committed .webp files under public/ui/items. The final
      // release union adds two reviewed mount icons and definitions.
      // v0.42.0 professions merge: this branch's own arm (1128 / 1143, heroic
      // terms 64 / 48 / 16) and the release's Nythraxis gap-fill plus Roots'
      // Bramblehide waves (1069 / 1087, heroic terms 78 / 59 / 19) both add
      // non-overlapping ids on top of the shared 1044 / 1059 base; the union
      // is base + this branch's delta + the release's delta, confirmed
      // against the re-minted historical report at
      // docs/achievements/item-art-consistency-2026-08-09/final-item-art-audit-verdict.json.
      // OSSBrain PR #3781 reconcile: the release's own arm reached 1153 / 1171
      // (the Masterwrought delta above) and the OSSBrain candidate's arm
      // reached 1071 / 1089 (two reins icons, reins_goblin_rocket_sled and
      // reins_rallycart_rxt, on top of the shared 1069 / 1087 base); the two
      // deltas are disjoint, so the union is 1069 + 84 + 2 = 1155 and
      // 1087 + 84 + 2 = 1173.
      itemArtFilesReviewed: 1155,
      liveItemDefinitions: 1173,
      generatedHeroicDefinitions: 78,
      heroicDefinitionsWithOwnWebp: 59,
      heroicWeaponArtAliases: 19,
      modifiedItemArtCount: 274,
    });
    expect(verdict.auditScope.modifiedItemArtPaths).toEqual(
      manifest().targetSets.items.map((id) => `public/ui/items/${id}.webp`),
    );
    expect(Object.values(verdict.auditScope.groups).reduce((sum, count) => sum + count, 0)).toBe(
      1155,
    );
    // 23 -> 24 at Masterwrought phase 10: the three apex flasks are a new item
    // kind, and the audit groups by kind, so they form their own census group
    // (and their own contact-sheet page, below).
    // 24 -> 25 at Masterwrought phase 11: the 28 apex recipe patterns are the
    // first kind:'recipe' items, forming their own census group and page.
    // The release side's own arm stayed at 22 groups (no new item kind); the
    // merged count keeps this branch's 25.
    expect(Object.keys(verdict.auditScope.groups)).toHaveLength(25);
    // The OSSBrain PR #3781 reconcile appends its own two entries
    // (goblin_rocket_sled, rallycart_rxt) after the existing five, so the
    // troll/tortoise pair that used to be the tail is now the middle two of
    // the last four.
    expect(verdict.auditScope.incrementalReviews.slice(-4, -2)).toEqual([
      {
        reviewedAt: '2026-08-15',
        branch: 'feature/troll-mount',
        reviewer: 'owner',
        addedIds: ['reins_lanternback_troll'],
        provenance: ['public/ui/items/mapping.json'],
        note: 'The Lanternback Troll mount reins icon. The owner supplied the painted 624x624 master and directed its use for this item; it was downscaled to the 128px opaque woc-item-icon-v1 shipping format with no other change, and owner-reviewed pass on 2026-08-15. The 2026-08-09 campaign review of the prior 817 files and the 2026-08-10 review of the five class-overhaul integration additions both stand unchanged.',
      },
      {
        reviewedAt: '2026-08-15',
        branch: 'feature/turtle-mount',
        reviewer: 'owner',
        addedIds: ['reins_chimeglass_tortoise'],
        provenance: ['public/ui/items/mapping.json'],
        note: "The Chimeglass Tortoise mount reins icon. Rendered from the shipped mount model (public/models/mounts/chimeglass_tortoise.glb) as a three-quarter head study, background keyed and flattened to the 128px opaque woc-item-icon-v1 shipping format, and owner-reviewed pass on 2026-08-15. Re-rendered on 2026-08-16 alongside the mount's lens-glow pass, which restyled the glowing lens pair the icon frames: same three-quarter head study, same shipping format, 3062 to 3784 bytes, owner-reviewed pass again on 2026-08-16. The 2026-08-09 campaign review of the prior 817 files, the 2026-08-10 review of the five class-overhaul integration additions, and the 2026-08-15 Lanternback Troll review all stand unchanged. Joined the 2026-08-09 record at the release/v0.42.0 sync of PR #3439 (which carries the troll of PR #3399), on top of the release side's 2026-08-12 through 2026-08-30 additions.",
      },
    ]);
    expect(verdict.auditScope.incrementalReviews.slice(-2)).toEqual([
      {
        reviewedAt: '2026-08-12',
        branch: 'feature/goblin-rocket-sled',
        reviewer: 'author and Codex visual review',
        addedIds: ['reins_goblin_rocket_sled'],
        provenance: ['docs/design/goblin_rocket_sled/icon-provenance.json'],
        note: "The Goblin Rocket Sled mount reins icon: the author generated a three-quarter vehicle portrait in ChatGPT from photo references of the shipped mount, normalized to the 128px opaque woc-item-icon-v1 shipping format, and accepted after an image-to-image V2 pass on 2026-08-12. Joined the 2026-08-09 record at the OSSBrain PR #3781 reconcile into release/v0.42.0, on top of the release side's 2026-08-10 through 2026-09-07 additions.",
      },
      {
        reviewedAt: '2026-08-20',
        branch: 'feature/rallycart-rxt',
        reviewer: 'author (Jamie), with an assisted measurement and small-size render pass',
        addedIds: ['reins_rallycart_rxt'],
        provenance: ['docs/design/rallycart_rxt/icon-provenance.json'],
        note: "The Rallycart RXT mount reins icon: the author generated a three-quarter vehicle portrait in ChatGPT from screenshots of the shipped mount, normalized to the 128px opaque woc-item-icon-v1 shipping format, and accepted on 2026-08-20 with a recorded sub-pixel glyph-like deviation (see the item's own knownDeviation record) too small to resolve at any shipped size. Joined the 2026-08-09 record at the OSSBrain PR #3781 reconcile into release/v0.42.0.",
      },
    ]);
    expect(
      verdict.auditScope.heroicDefinitionsWithOwnWebp + verdict.auditScope.heroicWeaponArtAliases,
    ).toBe(verdict.auditScope.generatedHeroicDefinitions);
    // The sealed verdict's heroic scope is the 2026-08-10 historical record, so it
    // is pinned as that record. The LIVE heroic census grew past it (the
    // five-dungeon rework's Heroic variants on the v0.45.0 integration) and is
    // pinned, with every later wave named, in the current-owner case below.
    expect(verdict.auditScope.generatedHeroicDefinitions).toBe(78);
    expect(verdict.auditScope.heroicDefinitionsWithOwnWebp).toBe(59);
    expect(verdict.auditScope.heroicWeaponArtAliases).toBe(19);
    expect(verdict.reviewContract.everyShippingFileReviewedInModes).toEqual([
      '128-color',
      '40-color',
      '28-color',
      '22-color',
      '28-grayscale',
      '64-circle',
      'small-multiview',
      'identity-display-name-and-id',
    ]);
    expect(verdict.machineChecks).toEqual({
      passed: true,
      requiredDimensions: [128, 128],
      requiredFormat: 'webp',
      requiredColorspace: 'srgb',
      requiredOpaque: true,
      maximumBytes: 15_360,
      invalidIds: [],
      duplicateHashGroups: [],
    });

    expect(verdict.visualVerdict).toMatchObject({
      status: 'pass',
      // Union of the release's Masterwrought arm (1153) and the OSSBrain PR
      // #3781 candidate's arm (1071, its two reins icons on the shared 1069
      // base) over the shared 1069 base; matches itemArtFilesReviewed above
      // and the historical report's own visualVerdict.passCount.
      passCount: 1155,
      watchCount: 0,
      watch: [],
      rejectCount: 0,
      reject: [],
      // The v0.41.0 Crucible sync splices the release's four Crucible clauses
      // in after the shared Passing Stone clause; the release's relocated
      // bank-storage clause is the base's mid-summary clause (kept there, once).
      // The v0.42.0 sync splices the release's one new clause (the Bonebound
      // Rickshaw reins, reviewed 2026-08-21) in date order, after the
      // pearl-detour clause and before the Passing Stone one. The release's
      // own string had also grown a duplicated second "All 830 shipping
      // item-art files pass..." recital of the whole chain; that is a stale
      // restatement contradicting its own leading count, so it does not
      // survive the merge, only its rickshaw clause does. The merged verdict
      // JSON carries exactly this string: it is what the hand-merge of
      // 2026-08-31 wrote into visualVerdict.summary before the
      // `--refresh-verdict` re-mint (see the sourceEvidence seal above).
      // The OSSBrain PR #3781 reconcile splices the candidate's two new mount
      // reins clauses (goblin_rocket_sled, rallycart_rxt) onto the tail of
      // the release's Masterwrought narrative, in the same "Additionally, ..."
      // join style already used above for the Nythraxis and Bramblehide
      // waves; the candidate's own terse replacement summary does not survive
      // the merge. The merged verdict JSON carries exactly this string.
      summary:
        "All 1155 shipping item-art files pass the visual contract: 817 reviewed in the 2026-08-09 campaign (documented retries included), plus the five class-overhaul integration additions owner-reviewed and passed on 2026-08-10, plus the seven bank-storage placeholder bag icons first accepted as opaque placeholder encodings on 2026-08-12 and superseded by distinct painted woc-item-icon-v1 replacements, implementation-agent reviewed and passed on 2026-08-26, plus the Dawnhold posy addition (project-authored vector illustration) owner-reviewed and passed on 2026-08-12, plus the three Masterwrought material placeholders (wyrmfall_core, sundered_essence, makers_ember) flattened onto the opaque house ground and reviewed at the feature/masterwrought v0.36.0 sync on 2026-08-10, plus the nine Masterwrought jewelcrafting placeholders (hammered_copper_band, polished_copper_loop, coiled_copper_torc, riveted_iron_signet, etched_iron_loop, iron_link_choker, weighted_thorium_band, gleaming_thorium_loop, burnished_thorium_amulet) authored as original SVG rasters on the opaque house ground and reviewed at the feature/masterwrought Phase 05 jewelcrafting admission on 2026-08-10, plus the six Masterwrought inscription placeholders (silverleaf_primer, goldleaf_folio, sunpetal_grimoire, silverleaf_scroll, goldleaf_scroll, sunpetal_scroll) authored as original SVG rasters on the opaque house ground and reviewed at the feature/masterwrought Phase 06 inscription admission on 2026-08-11, plus the ten Masterwrought skill-75 intermediate placeholders (duskforged_billet, forgefold_plating, wyrmhide_cording, sunspun_bolt, prismglass_setting, precision_chassis, quickening_catalyst, seasoned_stock, lucent_reagent, sablewax_vellum) authored as original SVG rasters on the opaque house ground and reviewed at the feature/masterwrought Phase 07 intermediates admission on 2026-08-11, plus the ten Masterwrought apex armor placeholders (spiritweld_girdle, forgefold_legguards, wardspeaker_sabatons, briarstep_jerkin, fenbloom_breeches, barksong_handguards, sunspun_vestments, sunspun_leggings, sunspun_handwraps, sunspun_haversack) authored as original SVG rasters on the opaque house ground and reviewed at the feature/masterwrought Phase 08 apex armor admission on 2026-08-12, plus the ten Masterwrought apex weapon, jewelry, and tool placeholders (duskforged_warblade, duskforged_bulwark, ridgebreaker, wyrmfall_pendant, warhewn_signet, prismglass_loop, makers_charm, gyrelens_array, masters_field_forge, voidbound_grimoire) authored as original SVG rasters on the opaque house ground and reviewed at the feature/masterwrought Phase 09 apex weapons, jewelry, and tools admission on 2026-08-13, plus the eight Masterwrought apex consumable and station placeholders (ironhusk_flask, warboar_flask, runewater_flask, stonepot_stew, warspice_skewers, sageleaf_chowder, grand_cauldron, laden_hearth) authored as original SVG rasters on the opaque house ground and reviewed at the feature/masterwrought Phase 10 apex consumables admission on 2026-08-14, plus the 28 Masterwrought apex recipe pattern placeholders (pattern_barksong_handguards, pattern_briarstep_jerkin, pattern_duskforged_bulwark, pattern_duskforged_warblade, pattern_fenbloom_breeches, pattern_forgefold_legguards, pattern_grand_cauldron, pattern_gyrelens_array, pattern_ironhusk_flask, pattern_laden_hearth, pattern_makers_charm, pattern_masters_field_forge, pattern_prismglass_loop, pattern_ridgebreaker, pattern_runewater_flask, pattern_sageleaf_chowder, pattern_spiritweld_girdle, pattern_stonepot_stew, pattern_sunspun_handwraps, pattern_sunspun_haversack, pattern_sunspun_leggings, pattern_sunspun_vestments, pattern_voidbound_grimoire, pattern_warboar_flask, pattern_wardspeaker_sabatons, pattern_warhewn_signet, pattern_warspice_skewers, pattern_wyrmfall_pendant) authored as original SVG rasters on the opaque house ground and reviewed at the feature/masterwrought Phase 11 apex patterns admission on 2026-08-16, plus the two Proving Shore prop renders (rendered from their own shipped world models) owner-reviewed and passed on 2026-08-17, plus the three pearl-detour icons (generated via the OpenAI proving-shore-mother-of-pearl-2026-08-20 batch) owner-reviewed and passed on 2026-08-20, plus the Bonebound Rickshaw reins icon (generated under woc-item-icon-v1 from a user-directed prompt, its own provenance recorded against its mapping.json owner) owner-reviewed against the regenerated mount contact sheet and passed on 2026-08-21, plus the Proving Shore Passing Stone render (rendered from its own shipped world model by the same deterministic pipeline as the 2026-08-17 pair) added on 2026-08-22, machine-checked and awaiting owner visual review, plus the nine Crucible raid weapon icons (generated via the OpenAI crucible-raid-weapons-2026-08-28 batch) added on 2026-08-28, machine-checked and awaiting owner visual review, plus the two Ignivar legendary drop renders (varkhul_forgebreaker and varkhul_emberward, rendered from their own shipped held-weapon models by the deterministic weapon-still pipeline) added on 2026-08-28, machine-checked and awaiting owner visual review, plus the 192 Crucible set-piece, sigil, and off-set icons (generated via the OpenAI crucible-set-icons-2026-08-29 batch) added on 2026-08-29, machine-checked and awaiting owner visual review, plus the Core of the Last Flame reagent icon (staged early from the crucible-raid-professions-2026-08-28 batch) added on 2026-08-30, machine-checked and awaiting owner visual review. The Lanternback Troll mount reins icon (owner-supplied painted master) and the Chimeglass Tortoise mount reins icon (rendered from its shipped mount model) were owner-reviewed and passed, joining this record at the release/v0.42.0 sync of PR #3439. The Cluckwork Mech Bird store-mount icon (project Blender render under the same contract) was added for owner review on 2026-08-17. Additionally, the three Nythraxis gap-fill one-hander renders (courtiers_bonefang, thornpeak_wardblade and gravecourt_hewer, rendered from their own shipped held-weapon models by the deterministic weapon-still pipeline) added on 2026-09-04, machine-checked and awaiting owner visual review, plus the twenty-two Roots' Bramblehide and Nythraxis gap-fill paintings (seven set pieces, the healer shield, the leather caster helm and the mail caster gloves and feet, each with its heroic variant, generated via the OpenAI roots-bramblehide-icons-2026-09-07 batch) added on 2026-09-07, machine-checked and awaiting owner visual review. Additionally, the Goblin Rocket Sled mount reins icon (author-generated three-quarter vehicle portrait, image-to-image V2 accepted) joined on 2026-08-12, and the Rallycart RXT mount reins icon (author-generated three-quarter vehicle portrait, accepted with a recorded sub-pixel glyph-like deviation too small to resolve at any shipped size) joined on 2026-08-20, both at the OSSBrain PR #3781 reconcile into release/v0.42.0.",
    });
    expect(verdict.visualVerdict.passIds).toHaveLength(verdict.visualVerdict.passCount);
    expect(new Set(verdict.visualVerdict.passIds).size).toBe(verdict.visualVerdict.passCount);
    expect(verdict.nonVisualContentWatch).toEqual([
      {
        id: 'skullsmasher_warbelt',
        severity: 'non-blocking',
        reason:
          "The art correctly depicts the runtime chest slot, but the player-facing name is Skullsmasher's Warbelt.",
        recommendation:
          'Resolve the content name/slot decision separately; do not repaint the chest icon as a belt while the item remains slot=chest.',
      },
    ]);

    const resolvedShipping = verdict.resolvedDuringAudit.flatMap(
      ({ finalDisposition, finalShipping }) => {
        expect(finalDisposition).toBe('pass');
        return finalShipping;
      },
    );
    expect(sorted(resolvedShipping.map(({ id }) => id))).toEqual([
      'acolytes_circlet',
      'captains_crest',
      'crypt_keystone',
      'cult_cipher',
      'hollow_vigil_staff',
      'priests_sigil',
      'starfall_shard',
      'tough_jerky',
      'trail_hardtack',
      'weathered_ledger_page',
    ]);
    for (const pin of resolvedShipping) {
      expect(pin.path, pin.id).toBe(`public/ui/items/${pin.id}.webp`);
      expect(pin.bytes, pin.id).toBeGreaterThan(0);
      expect(pin.sha256, pin.id).toMatch(/^[0-9a-f]{64}$/);
    }

    // Re-minted with the farming branch's ITEM_ART_PENDING exemption: the catalog sha follows the
    // audit lib's self-hash fingerprint; the reviewed 907-file evidence, the
    // catalog byte count, and the shipping catalog sha are untouched.
    expect(verdict.evidence.catalog).toEqual({
      path: 'tmp/imagegen/item-art-consistency/final-audit/catalog.json',
      // Measured by the --refresh-verdict re-mint over the merged tree at the
      // v0.41.0 release-batch sync (the release did not touch the audit lib,
      // so the lib fingerprint below is the Masterwrought arm's).
      // Measured again at the v0.41.0 Crucible sync: the release DID grow the
      // audit lib this time (its own art-pending sweep, folded into this
      // branch's pendingArtIds option), so the lib self-hash moved with the
      // merge and the catalog carries both arms' records (1124 files).
      // v0.42.0 sync: the release left the audit lib alone again, and the
      // catalog grows by exactly the one reins_rickshaw_mount record plus the
      // mount group's count digit (9 to 10), the 536-byte delta measured on
      // the release's own arm (567_150 to 567_686), so the bytes are
      // 613_422 + 536 = 613_958.
      // RE-MINTED at the v0.42.0 sync on 2026-08-31: the sha below is the
      // `node scripts/item_art_audit.mjs --refresh-verdict` run's printed
      // catalogSha256 over the merged tree (mapping.json hand-merged to its
      // 1125-owner union first). Parent values for the record: ours
      // e0c30df5 over 1124 files, the release de2dae43 over 1041; the merged
      // catalog is a third content and neither describes it. The predicted
      // byte count above held exactly, which is the arithmetic's own check.
      // The same sha is pinned in tests/item_art_audit_builder.test.ts.
      // OSSBrain PR #3781 reconcile: this evidence subtree is carried
      // unchanged from the release's own arm (it does not yet include the
      // OSSBrain candidate's two new reins icons); a real regeneration is
      // owed here, see the handoff report for the exact command.
      sha256: 'b9b2bd53e544c0b2c06e01b5c650e9bf6528af3f246081c63d5069f81d7a20db',
      bytes: 615_571,
    });
    expect(verdict.evidence.rendererFingerprint).toBe(
      '41f5404c4d6d9643c8f03b9d88a8546e44564cc03a1baabdd4a72cb9258a2da7',
    );
    expect(verdict.evidence.rendererFingerprint).toBe(ITEM_ART_AUDIT_RENDERER_FINGERPRINT);
    // 232 sheets over 29 pages on the Masterwrought arm, 216 over 27 on the
    // release's; the merged census keeps this branch's 25 groups and the
    // release's 204 ids split one more page: 240 sheets over 30 pages,
    // measured by the merged build.
    expect(verdict.evidence.sheetCount).toBe(240);
    expect(verdict.evidence.sheetModeCounts).toEqual({
      '128-color': 30,
      '40-color': 30,
      '28-color': 30,
      '22-color': 30,
      '28-grayscale': 30,
      '64-circle': 30,
      'small-multiview': 30,
      identity: 30,
    });
    expect(verdict.evidence.sheets).toHaveLength(240);
    expect(new Set(verdict.evidence.sheets.map(({ path: sheetPath }) => sheetPath)).size).toBe(240);
    const modesByPage = new Map<string, string[]>();
    for (const sheet of verdict.evidence.sheets) {
      const match = sheet.path.match(
        /\/([^/]+--p\d{2})--(128-color|40-color|28-color|22-color|28-grayscale|64-circle|small-multiview|identity)\.png$/,
      );
      expect(match, `canonical audit sheet path: ${sheet.path}`).not.toBeNull();
      const page = match?.[1] ?? '';
      const modes = modesByPage.get(page) ?? [];
      modes.push(match?.[2] ?? '');
      modesByPage.set(page, modes);
    }
    expect(modesByPage.size).toBe(30);
    for (const modes of modesByPage.values()) {
      expect(modes).toEqual([
        '128-color',
        '40-color',
        '28-color',
        '22-color',
        '28-grayscale',
        '64-circle',
        'small-multiview',
        'identity',
      ]);
    }
    const sheetSetDigest = createHash('sha256');
    for (const sheet of verdict.evidence.sheets) {
      expect(sheet.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(sheet.bytes).toBeGreaterThan(0);
      expect(sheet.width).toBeGreaterThan(0);
      expect(sheet.height).toBeGreaterThan(0);
      expect(sheet.format).toBe('png');
      sheetSetDigest.update(`${sheet.path}\0${sheet.sha256}\0${sheet.bytes}\n`);
    }
    // Re-rendered by the farming absorb's --refresh-verdict run (Phase 11d):
    // the 232 contact sheets reproduced byte-for-byte, so the set digest held;
    // the per-sheet consistency arm below keeps it honest either way.
    expect(verdict.evidence.sheetSetSha256).toBe(
      // Re-rendered by the --refresh-verdict re-mint over the merged tree at
      // the v0.41.0 release-batch sync: the seven repainted bags move their
      // sheets, so the set digest follows the fresh 232-sheet render.
      // Re-rendered again at the v0.41.0 Crucible sync: the release's 204
      // ids join their kinds' pages, so the set digest follows that render.
      // RE-RENDERED at the v0.42.0 sync on 2026-08-31: the release's one reins
      // id joins the 'mount' group (9 to 10), which repaints that group's eight
      // sheets, so the set digest moved. Parent values for the record: ours
      // 01746685 over the 1124-file render, the release 7139cd73 over its
      // 216-sheet one; the merged render is a third content and neither
      // describes it. The digest below is the `node scripts/item_art_audit.mjs
      // --refresh-verdict` run's printed sheetSetSha256, over all 240 sheets
      // actually re-rendered from the merged catalog. The page and mode counts
      // below are unchanged, as predicted: the mount group stays inside its
      // single 80-id page, so the render is still 240 sheets over 30 pages.
      // No capture or asset was retaken; these are the audit's own generated
      // contact sheets, not committed art.
      // OSSBrain PR #3781 reconcile: carried unchanged from the release's own
      // arm, same regeneration debt as evidence.catalog above.
      'ebb4b18ac8ef01b6d8599ac3818e1199841c8707dd4982a0b4acecbf50a0d8bb',
    );
    expect(sheetSetDigest.digest('hex')).toBe(verdict.evidence.sheetSetSha256);

    expect(verdict.evidence.shippingCatalogSha256).toBe(
      // Measured over the merged tree at the v0.42.0 sync: the 1125 committed
      // .webp files, digested id by id in sorted order (both arms' art in).
      'bca3e47acbe550a0ecc987c73ccf88c632f647d9983c4a29aee0f65475775265',
    );
  });

  it('binds the historical Masterwrought verdict to its dated item-art snapshot', () => {
    expect(existsSync(path.join(repoRoot, CURRENT_VERDICT_PATH)), 'current item-art verdict').toBe(
      true,
    );
    const verdict = readJson<FinalAuditVerdict>(CURRENT_VERDICT_PATH);
    const mapping = readJson<ItemMapping>('public/ui/items/mapping.json');
    // This verdict is a dated, frozen snapshot (1209 files / 1224 defs): additive art
    // (the Field Kit) has landed since, so the live mapping and live ITEMS have grown
    // past it. The checks below bind the verdict to its own recorded passIds, not to
    // a fresh read of the complete current catalog.
    const datedIds = sorted(verdict.visualVerdict.passIds);
    const currentOwnerIds = new Set([
      ...mapping.entries.map(({ itemId }) => itemId),
      ...mapping.generatedBatches.flatMap(({ itemIds }) => itemIds),
    ]);

    expect(verdict.schemaVersion).toBe(1);
    expect(verdict.auditScope).toMatchObject({
      shippingDirectory: 'public/ui/items',
      itemArtFilesReviewed: 1255,
      liveItemDefinitions: 1270,
      generatedHeroicDefinitions: 64,
      heroicDefinitionsWithOwnWebp: 48,
      heroicWeaponArtAliases: 16,
    });
    // Live count as of this merge: 1,270 (Masterwrought + Field Kit + Crucible
    // professions) plus the Forgebreaker quest's forgefathers_ember proof item,
    // plus the release's 28 Nythraxis gap-fill and Bramblehide item definitions
    // (14 base pieces + their 14 auto-generated heroic variants) = 1,299. The
    // OSSBrain PR #3781 reconcile's two disjoint reins item definitions
    // (reins_goblin_rocket_sled, reins_rallycart_rxt) add two more: 1,301.
    // The wq-reputation merge's 15 faction quartermaster items: 1,320.
    // The Emissary's Cache chest: 1,322. The Clue Scroll items (clue_scroll,
    // treasure_casket): 1,323. The faction ladder rework's 17 new rows
    // (13 periphery pieces + 4 formulas): 1,340. the Viridian Valestrider's reins (release/v0.44.0 base merge): 1,341. the trinket slot's 18 trinkets (PR 4173): 1,359. Warfare Season 2 (release/v0.44.0, second base merge 2026-09-26)'s 139 honor items: 1,498.
    // Plus the Mirefen world-boss branch (15 items) on the v0.45.0 integration: 2043.
    // + the five-dungeon rework (PR 4352) on the v0.45.0 integration: 2169.
    // The restored legacy whistle and charm definitions add 36 item ids.
    // All five referral rewards now own paintings; only the retired Phoenix remains pending.
    // Wobbles the Slime's reins (reins_wobbles_slime, a render of the shipped mount): 2,213.
    // + the sprite buddy's whistle (whistle_sprites): 2,214.
    // + the Riftforged Band rework (riftforged-band-derived-icons-2026-12-11): 66 items, 2,287.
    expect(Object.keys(ITEMS)).toHaveLength(2287);
    expect(Object.values(verdict.auditScope.groups).reduce((sum, count) => sum + count, 0)).toBe(
      1255,
    );
    expect(Object.keys(verdict.auditScope.groups)).toHaveLength(25);
    // This dated verdict already carries the Crucible professions additions,
    // recorded as two incremental reviews (1,209 Masterwrought base + 45
    // Crucible collection pieces + 1 forgefathers_ember Forgebreaker quest
    // proof item = 1,255); the Field Kit lands after it and is checked
    // separately below as the one remaining additive owner.
    expect(datedIds).toHaveLength(1255);
    expect(new Set(datedIds).size).toBe(1255);
    for (const id of datedIds) {
      expect(currentOwnerIds.has(id), `${id} still has a current mapping owner`).toBe(true);
    }

    // The art-pending ledger (ITEM_ART_PENDING) stages a wave's generated
    // heroic variants outside the audited catalog until their paintings land,
    // exactly as the sealed-audit test above and the audit CLI account them
    // (none is staged today: the Hollow Crypt's Heroic Cantor's Hymnal, the
    // last staged one, now ships its own painting).
    const generatedHeroics = Object.entries(ITEMS).filter(
      ([id, item]) =>
        'heroicOf' in item && typeof item.heroicOf === 'string' && !ITEM_ART_PENDING.has(id),
    );
    // Membership against the CURRENT mapping owners, not the dated snapshot: the
    // release's Bramblehide wave ships its own heroic art (own mapping owner),
    // while its three Nythraxis gap-fill weapons alias their base weapon's art
    // like every other heroic weapon variant.
    const heroicWithOwnWebp = generatedHeroics.filter(([id]) => currentOwnerIds.has(id));
    const heroicArtAliases = generatedHeroics.filter(([id]) => !currentOwnerIds.has(id));
    // 85 / 60 / 25 with the five-dungeon rework's seven unstaged Heroic
    // variants (named below): the Heroic Chorus Conch ships its own painting,
    // the six Heroic weapons alias their base weapon's art. 86 / 61 / 25 once
    // the Heroic Cantor's Hymnal leaves the art-pending ledger with its own
    // painting (hollow-crypt-icons-2026-10-03).
    // 116 / 86 / 30 with the lower dungeons' normal blues: 25 Heroic armour
    // clones with their own painting (lower-dungeon-blues-icons-2026-10-08) and five
    // Heroic weapons aliasing their base painting.
    expect(generatedHeroics).toHaveLength(116);
    expect(heroicWithOwnWebp).toHaveLength(86);
    expect(heroicArtAliases).toHaveLength(30);
    expect(heroicArtAliases.every(([, item]) => item.kind === 'weapon')).toBe(true);
    // The 14 new heroic defs the release's gap-fill and Bramblehide waves add
    // are named additions, never a silent side effect of widening the
    // membership test above: 11 own-art heroics (the Bramblehide set plus the
    // healer shield, the leather caster helm and the mail caster gloves/feet)
    // recorded in the roots-bramblehide-icons-2026-09-07 batch, plus the 3
    // Nythraxis gap-fill weapons' heroic variants, which alias their base
    // weapon's art from the nythraxis-gap-weapon-renders-2026-09-04 batch.
    const releaseBramblehideBatch = mapping.generatedBatches.find(
      ({ batchId }) => batchId === 'roots-bramblehide-icons-2026-09-07',
    );
    const releaseGapWeaponBatch = mapping.generatedBatches.find(
      ({ batchId }) => batchId === 'nythraxis-gap-weapon-renders-2026-09-04',
    );
    expect(releaseBramblehideBatch).toBeDefined();
    expect(releaseGapWeaponBatch).toBeDefined();
    const expectedNewHeroicIds = sorted([
      ...(releaseBramblehideBatch?.itemIds.filter((id) => id.startsWith('heroic_')) ?? []),
      ...(releaseGapWeaponBatch?.itemIds.map((id) => heroicVariantId(id)) ?? []),
    ]);
    expect(expectedNewHeroicIds).toHaveLength(14);
    // The five-dungeon rework's eight Heroic variants, named the same way: two
    // own-art offhands from their dungeon batches (the conch and the hymnal),
    // six weapon aliases.
    const reworkHeroicIds = [
      'heroic_cantors_hymnal',
      'heroic_chorus_conch',
      'heroic_falls_blessed_staff',
      'heroic_gaolyard_cudgel',
      'heroic_knight_commanders_longsword',
      'heroic_rimeweb_fang',
      'heroic_sextons_spadehaft',
      'heroic_tideglass_shiv',
    ];
    expect(heroicWithOwnWebp.map(([id]) => id)).toContain('heroic_chorus_conch');
    expect(heroicWithOwnWebp.map(([id]) => id)).toContain('heroic_cantors_hymnal');
    const heroicIdSet = new Set(generatedHeroics.map(([id]) => id));
    for (const id of [...expectedNewHeroicIds, ...reworkHeroicIds]) {
      expect(heroicIdSet.has(id), `${id} is a live heroic def`).toBe(true);
    }
    // The lower dungeons' normal blues add 30 more, named by their batch the
    // same way: its 25 own-art Heroic armour clones plus the generated Heroic
    // copies of its five weapons, which alias their base painting.
    const bluesBatchIds = [
      'dungeon-bastion-blues-painted-icons-v045-2026-10-22',
      'dungeon-temple-blues-painted-icons-v045-2026-10-22',
      'dungeon-crypt-blues-painted-icons-v045-2026-10-22',
    ];
    const bluesBatches = mapping.generatedBatches.filter(({ batchId }) =>
      bluesBatchIds.includes(batchId ?? ''),
    );
    expect(bluesBatches).toHaveLength(3);
    const bluesItemIds = bluesBatches.flatMap(({ itemIds }) => itemIds);
    expect(bluesItemIds).toHaveLength(55);
    const blueHeroicIds = [
      ...bluesItemIds.filter((id) => id.startsWith('heroic_')),
      ...bluesItemIds.filter((id) => ITEMS[id]?.kind === 'weapon').map(heroicVariantId),
    ];
    expect(blueHeroicIds).toHaveLength(30);
    for (const id of blueHeroicIds) {
      expect(heroicIdSet.has(id), `${id} is a live heroic def`).toBe(true);
    }
    // Everything else in the current heroic set is the dated 64: this proves
    // the release's 14 heroic defs and the rework's eight are exactly the
    // additive ones, not a silent expansion of what was already there.
    const expectedNewHeroicIdSet = new Set([
      ...expectedNewHeroicIds,
      ...reworkHeroicIds,
      ...blueHeroicIds,
    ]);
    const preReleaseHeroics = generatedHeroics.filter(([id]) => !expectedNewHeroicIdSet.has(id));
    expect(preReleaseHeroics).toHaveLength(64);

    expect(verdict.reviewContract.everyShippingFileReviewedInModes).toEqual([
      '128-color',
      '40-color',
      '28-color',
      '22-color',
      '28-grayscale',
      '64-circle',
      'small-multiview',
      'identity-display-name-and-id',
    ]);
    expect(verdict.machineChecks).toEqual({
      passed: true,
      requiredDimensions: [128, 128],
      requiredFormat: 'webp',
      requiredColorspace: 'srgb',
      requiredOpaque: true,
      maximumBytes: 15_360,
      invalidIds: [],
      duplicateHashGroups: [],
    });
    const completionQa = readJson<{
      result: { watchNoteCount: number };
      watchNotes: unknown[];
    }>(`${CURRENT_EVIDENCE_DIR}/generation-reports/all-items-qa.json`);
    expect(verdict.visualVerdict).toMatchObject({
      status: 'pass',
      passCount: 1255,
      watchCount: completionQa.result.watchNoteCount,
      watch: completionQa.watchNotes,
      rejectCount: 0,
      reject: [],
    });
    expect(verdict.visualVerdict.passIds).toEqual(datedIds);

    expect(verdict.evidence.catalog).toEqual({
      path: 'tmp/imagegen/item-art-consistency/final-audit/catalog.json',
      sha256: '218b9cdadae321ddecccd2c7a3a4bace2ec5dd5bd5d117053915f1e3f7df2a31',
      bytes: 683_834,
    });
    expect(verdict.evidence.rendererFingerprint).toBe(ITEM_ART_AUDIT_RENDERER_FINGERPRINT);
    expect(verdict.evidence.sheetCount).toBe(248);
    expect(verdict.evidence.sheetModeCounts).toEqual({
      '128-color': 31,
      '40-color': 31,
      '28-color': 31,
      '22-color': 31,
      '28-grayscale': 31,
      '64-circle': 31,
      'small-multiview': 31,
      identity: 31,
    });
    expect(verdict.evidence.sheets).toHaveLength(248);
    const sheetSetDigest = createHash('sha256');
    for (const sheet of verdict.evidence.sheets) {
      expect(sheet.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(sheet.bytes).toBeGreaterThan(0);
      expect(sheet.format).toBe('png');
      sheetSetDigest.update(`${sheet.path}\0${sheet.sha256}\0${sheet.bytes}\n`);
    }
    expect(sheetSetDigest.digest('hex')).toBe(verdict.evidence.sheetSetSha256);

    // Recomputed over exactly the dated passIds set (not the live shipping
    // directory), so this stays a check on the frozen snapshot's own bytes.
    const shippingCatalogDigest = createHash('sha256');
    const [mace] = readJson<{ supersedes: SupersessionRecord[] }>(
      'docs/achievements/voidsong-mace-2026-12-13/accepted-art.json',
    ).supersedes;
    expect(mace.itemId).toBe('voidsong_dirk');
    for (const id of datedIds) {
      const bytes = readFileSync(path.join(repoRoot, `public/ui/items/${id}.webp`));
      // Verify the live mace, then reconstruct the dated digest with the original dagger.
      if (id === mace.itemId) {
        expect(sha256(bytes)).toBe(mace.replacement.acceptedSha256);
        expect(bytes.length).toBe(mace.replacement.acceptedBytes);
        const original = mace.previous.shipping;
        shippingCatalogDigest.update(`${id}\0${original.sha256}\0${original.bytes}\n`);
      } else {
        shippingCatalogDigest.update(`${id}\0${sha256(bytes)}\0${bytes.length}\n`);
      }
    }
    expect(verdict.evidence.shippingCatalogSha256).toBe(
      // Verified by recomputing the same digest over the merged working tree's
      // public/ui/items webp bytes for exactly this dated 1255-id snapshot:
      // none of those ids overlap the OSSBrain candidate's two new reins
      // icons, so the release's own value holds unchanged.
      'e08ee4e613a4f3b777df8235f197a669fe39ef50217e8886f3bd7e6ba6f27df8',
    );
    expect(shippingCatalogDigest.digest('hex')).toBe(verdict.evidence.shippingCatalogSha256);
  });

  it('extends the dated catalog with the Field Kit as one additive current owner', () => {
    const mapping = readJson<ItemMapping>('public/ui/items/mapping.json');
    const currentOwnerIds = [
      ...mapping.entries.map(({ itemId }) => itemId),
      ...mapping.generatedBatches.flatMap(({ itemIds }) => itemIds),
    ];
    const shippingIds = readdirSync(path.join(repoRoot, 'public/ui/items'))
      .filter((name) => name.endsWith('.webp'))
      .map((name) => name.slice(0, -'.webp'.length));
    expect(sorted(currentOwnerIds)).toEqual(sorted(shippingIds));
    // 1,255 dated (including the Forgebreaker quest's forgefathers_ember proof
    // item, already recorded in the dated verdict) + the Field Kit (1) + the
    // release's 25 Nythraxis gap-fill and Bramblehide mapping owners
    // (nythraxis-gap-weapon-renders-2026-09-04 + roots-bramblehide-icons-2026-09-07)
    // = 1,281. The OSSBrain PR #3781 reconcile's two disjoint reins owners
    // (reins_goblin_rocket_sled, reins_rallycart_rxt) add two more: 1,283. The
    // release's Viridian Valestrider reins (reins_avian_strider) adds one: 1,284.
    // The world-quest branch's two batches (four quest-object icons) join at the
    // release/v0.43.0 merge: 1,288.
    // The faction quartermaster icons (faction-vendor-icons-2026-09-16, 15
    // SVG compositions) join at the wq-reputation merge: 1,302.
    // The Emissary's Cache chest (feature/weekly-quests): 1,303. The Clue
    // Scroll icons (clue-scroll-icons-2026-09-17, two SVG compositions) join:
    // 1,305. The faction ladder icons (faction-ladder-icons-2026-09-23, 17 SVG
    // compositions) join: 1,322. the Viridian Valestrider's reins (release/v0.44.0 base merge): 1,323. the trinket slot's 18 trinkets (PR 4173): 1,341. Warfare Season 2 (release/v0.44.0, second base merge 2026-09-26)'s four painted weapons: 1,345.
    // + the 245 choose-one leveling quest armor paintings
    // (quest-leveling-gear-icons-2026-10-06): 1,709 owners over 1,862 items.
    // + the 76 quest blue reward rares (quest-blue-rewards-icons-2026-10-07): 1,785 owners over
    // 1,938 items.
    // + the 8 membership and 7 referral paintings (PR 4281): 1,800 owners over
    // 1,953 items.
    // + the 75 quest role-fill paintings (quest-role-fill-icons-2026-10-07): 1,860 owners over
    // 2,013 items.
    // Both on the membership integration: 1,875 owners over 2,028 items.
    // Plus the Mirefen world-boss branch (nine items: the boss spoils, both Shardpikes and the
    // Wage rares) and Balgath's loot (five trinkets and the Craterglass Stave) on the v0.45.0
    // integration: 1,890 owners over 2,043 items.
    // + the five-dungeon rework (PR 4352) on the v0.45.0 integration: 2005, 2169.
    // Buddy provenance contributes 34 additional owners.
    // Icon backlog adds 135 Season 2 armour icons, five referral icons, the Horse Whistle, and Nightwing Chimaera.
    // Wobbles the Slime's reins (reins_wobbles_slime, a render of the shipped mount): 2,183.
    // + the sprite buddy's whistle: 2,184 owners / 2,214 items.
    // + the Riftforged Band rework (riftforged-band-derived-icons-2026-12-11): 66 more owners.
    expect(new Set(currentOwnerIds).size).toBe(2257);
    expect(shippingIds).toHaveLength(2257);
    // The restored legacy whistle and charm definitions add 36 item ids.
    // All five referral rewards now own paintings; only the retired Phoenix remains pending.
    // Wobbles the Slime's reins (reins_wobbles_slime, a render of the shipped mount): 2,213.
    expect(Object.keys(ITEMS)).toHaveLength(2287);

    const datedVerdict = readJson<FinalAuditVerdict>(CURRENT_VERDICT_PATH);
    const oldPassIds = sorted(datedVerdict.visualVerdict.passIds);
    // The dated verdict already carries the Crucible professions additions,
    // recorded as two incremental reviews (1,209 Masterwrought base + 45
    // Crucible collection pieces + 1 forgefathers_ember Forgebreaker quest
    // proof item = 1,255); the Field Kit and the release's two batches are the
    // owners still additive beyond it.
    expect(oldPassIds).toHaveLength(1255);
    expect(oldPassIds).toContain('forgefathers_ember');
    expect(oldPassIds).not.toContain('field_kit');
    const releaseBatchIds = mapping.generatedBatches
      .filter(
        ({ batchId }) =>
          typeof batchId === 'string' &&
          [
            'nythraxis-gap-weapon-renders-2026-09-04',
            'roots-bramblehide-icons-2026-09-07',
            // The buddy companion merge: rendered whistles + the two charm dyes.
            'buddy-whistle-icons-2026-08-28',
            'buddy-charm-icons-2026-09-09',
          ].includes(batchId),
      )
      .flatMap(({ itemIds }) => itemIds);
    // 60 with the sprite buddy's whistle render in the whistle batch.
    expect(releaseBatchIds).toHaveLength(25);
    // The world-quest branch's two batches are additive beyond the dated chain
    // as well (release/v0.43.0 merge into feature/world-quests).
    const worldQuestBatchIds = mapping.generatedBatches
      .filter(
        ({ batchId }) =>
          typeof batchId === 'string' &&
          [
            'world-quest-puzzle-activators-2026-09-01',
            'world-quest-freight-icons-2026-09-01',
          ].includes(batchId),
      )
      .flatMap(({ itemIds }) => itemIds);
    expect(sorted(worldQuestBatchIds)).toEqual([
      'confection_game_box',
      'eastbrook_freight_crate',
      'eastbrook_freight_wagon',
      'leyline_cache',
    ]);
    // The wq-reputation merge's faction quartermaster stock, one SVG batch
    // (faction-vendor-icons-2026-09-16), additive beyond the chain the same way.
    const factionVendorBatchIds = replacedBatchItemIds(mapping, 'faction-vendor-icons-2026-09-16');
    expect(sorted(factionVendorBatchIds)).toEqual([
      'artificers_welding_cowl',
      'automaton_cog_ring',
      'champion_dawn_medallion',
      'champion_forged_loop',
      'champion_rift_band',
      'clockwork_tinkers_pack',
      'dawnkeeper_consecrated_mace',
      'forgemaster_crag_cleaver',
      'order_prayer_beads',
      'rift_surveyors_satchel',
      'rift_watchers_band',
      'riftwalkers_tunic',
      'riftwarden_voidblade',
      'templar_dawn_shield',
      'vestments_of_the_acolyte',
    ]);
    // The faction ladder rework's periphery rows and formulas, one SVG batch
    // (faction-ladder-icons-2026-09-23), additive beyond the chain the same way.
    const factionLadderBatchIds = replacedBatchItemIds(mapping, 'faction-ladder-icons-2026-09-23');
    expect(sorted(factionLadderBatchIds)).toEqual([
      'acolytes_signet',
      'champions_dawn_loop',
      'cogwork_choker',
      'cord_of_the_dawn',
      'dawnkeepers_circle',
      'dawnlit_slippers',
      'forgemasters_girdle',
      'forgemasters_sabatons',
      'forgewall_gorget',
      'formula_dawnfire_etching',
      'formula_dawns_benediction',
      'formula_piston_drive',
      'formula_riftwalkers_grace',
      'riftwalkers_cord',
      'riftwalkers_treads',
      'riftwardens_pendant',
      'tidewatchers_locket',
    ]);
    // The Clue Scroll items, one SVG batch (clue-scroll-icons-2026-09-17),
    // additive beyond the chain the same way.
    const clueScrollBatchIds = replacedBatchItemIds(mapping, 'clue-scroll-icons-2026-09-17');
    expect(sorted(clueScrollBatchIds)).toEqual(['clue_scroll', 'treasure_casket']);
    // The faction reward items, one SVG batch (faction-rewards-icons-2026-09-17),
    // additive beyond the chain the same way.
    const factionRewardBatchIds = replacedBatchItemIds(mapping, 'faction-rewards-icons-2026-09-17');
    expect(sorted(factionRewardBatchIds)).toEqual([
      'allied_hearthstone',
      'allied_vanguard_duffel',
      'clockwork_shock_bomb',
      'clockwork_target_dummy',
      'dawn_battle_standard',
      'dense_sharpening_stone',
      'elixir_of_mana_regeneration',
      'formula_enchant_feet_shadowstride',
      'formula_enchant_gloves_forged_might',
      'formula_enchant_offhand_spirit',
      'pattern_reinforced_armor_kit',
      'plans_dense_sharpening_stone',
      'potion_of_invisibility',
      'recipe_elixir_of_mana_regeneration',
      'recipe_potion_of_invisibility',
      'reinforced_armor_kit',
      'rift_feather_glider',
      'schematic_clockwork_shock_bomb',
    ]);
    // The treasure maps and Cartographer's Ink (buried-hoard-treasure-maps-2026-09-19).
    const treasureMapBatchIds = mapping.generatedBatches
      .filter(({ batchId }) => batchId === 'buried-hoard-treasure-maps-2026-09-19')
      .flatMap(({ itemIds }) => itemIds);
    expect(sorted(treasureMapBatchIds)).toEqual([
      'cartographers_ink',
      'treasure_map_common',
      'treasure_map_epic',
      'treasure_map_legendary',
      'treasure_map_rare',
    ]);
    // The Buried Hoard boss loot (hoard-boss-loot-icons-2026-09-20): one icon per
    // generated item id, 32 pieces at three tiers, pinned against the live table
    // rather than as 96 literals.
    const hoardLootBatchIds = replacedBatchItemIds(mapping, 'hoard-boss-loot-icons-2026-09-20');
    expect(hoardLootBatchIds).toHaveLength(96);
    expect(sorted(hoardLootBatchIds)).toEqual(sorted(Object.keys(HOARD_ITEMS)));
    // The choose-one leveling quest armor (quest-leveling-gear-icons-2026-10-06)
    // and its rares (quest-blue-rewards-icons-2026-10-07) and role fill
    // (quest-role-fill-icons-2026-10-07): one painting per generated item id, pinned against the
    // live table.
    const questGearBatchIds = mapping.generatedBatches
      .filter(
        ({ batchId }) =>
          batchId === 'quest-leveling-gear-icons-2026-10-06' ||
          batchId === 'quest-blue-rewards-icons-2026-10-07' ||
          batchId === 'quest-role-fill-icons-2026-10-07',
      )
      .flatMap(({ itemIds }) => itemIds);
    expect(questGearBatchIds).toHaveLength(396);
    expect(sorted(questGearBatchIds)).toEqual(sorted(Object.keys(QUEST_LEVELING_GEAR_ITEMS)));
    const membershipBatchIds = mapping.generatedBatches
      .filter(({ batchId }) => batchId === 'membership-items-2026-10-05')
      .flatMap(({ itemIds }) => itemIds);
    expect(sorted(membershipBatchIds)).toEqual([
      'membership_chest',
      'membership_feet',
      'membership_gloves',
      'membership_helmet',
      'membership_legs',
      'membership_shoulder',
      'membership_token',
      'membership_waist',
    ]);
    const membershipArt = readJson<{
      assets: Array<{ id: string; acceptedSha256: string; acceptedBytes: number }>;
    }>('docs/achievements/membership-items-2026-10-05/accepted-art.json');
    expect(sorted(membershipArt.assets.map(({ id }) => id))).toEqual(sorted(membershipBatchIds));
    for (const asset of membershipArt.assets) {
      const bytes = readFileSync(path.join(repoRoot, `public/ui/items/${asset.id}.webp`));
      expect(bytes.length, asset.id).toBe(asset.acceptedBytes);
      expect(sha256(bytes), asset.id).toBe(asset.acceptedSha256);
    }
    const referralBatchIds = mapping.generatedBatches
      .filter(({ batchId }) => batchId === 'referral-items-2026-10-07')
      .flatMap(({ itemIds }) => itemIds);
    expect(sorted(referralBatchIds)).toEqual([
      'referral_chest',
      'referral_feet',
      'referral_gloves',
      'referral_helmet',
      'referral_legs',
      'referral_shoulder',
      'referral_waist',
    ]);
    const referralArt = readJson<{
      assets: Array<{ id: string; acceptedSha256: string; acceptedBytes: number }>;
    }>('docs/achievements/referral-items-2026-10-07/accepted-art.json');
    expect(sorted(referralArt.assets.map(({ id }) => id))).toEqual(sorted(referralBatchIds));
    for (const asset of referralArt.assets) {
      const bytes = readFileSync(path.join(repoRoot, `public/ui/items/${asset.id}.webp`));
      expect(bytes.length, asset.id).toBe(asset.acceptedBytes);
      expect(sha256(bytes), asset.id).toBe(asset.acceptedSha256);
    }
    // The OSSBrain PR #3781 reconcile's two reins owners are additive beyond
    // this whole historical chain too, the same way the Field Kit is, and so
    // are the Mirefen world boss's eight spoils: their three batches
    // (balgath-boss-icons-2026-08-18, shardpike-mechanic-icons-2026-08-20,
    // foremans-wage-icons-2026-08-25) all postdate this dated verdict.
    expect(
      sorted([
        ...oldPassIds,
        ...releaseBatchIds,
        ...worldQuestBatchIds,
        ...factionVendorBatchIds,
        ...factionLadderBatchIds,
        ...clueScrollBatchIds,
        ...factionRewardBatchIds,
        ...treasureMapBatchIds,
        ...hoardLootBatchIds,
        ...questGearBatchIds,
        ...membershipBatchIds,
        ...referralBatchIds,
        'field_kit',
        'reins_goblin_rocket_sled',
        'reins_rallycart_rxt',
        ...trinketIconIds(mapping.generatedBatches),
        // The weekly emissary's cache chest, additive the same way.
        'emissary_cache',
        'reins_avian_strider',
        'reins_nightwing_chimera',
        // Wobbles the Slime's reins (a render of the shipped mount model).
        'reins_wobbles_slime',
        // The World PvP trophy skull (pvp_trophy_skull), additive the same way.
        'pvp_trophy_skull',
        // The World PvP Skull Bag (pvp_skull_bag), additive the same way.
        'pvp_skull_bag',
        // Warfare Season 2's painted weapons (warfare-season2-weapons-2026-09-25).
        'vanguard_verdict_greatsword',
        'vanguard_oath_blade',
        'vanguard_fang_dagger',
        'vanguard_warstaff',
        'foremans_barrowmaul',
        'loomshard_eye',
        'barrowhide_pauldrons',
        'mirestone_stride',
        'skerrits_shardpike',
        'foremans_wage_band',
        'mirelight_locket',
        'fenwright_grips',
        // The Mirefen muster rework's lent pike (muster-shardpike-icon-2026-09-26).
        'muster_shardpike',
        // Balgath's loot (balgath-loot-icons-2026-09-28).
        'knucklebone_of_balgath',
        'muster_standard',
        'guttered_eye',
        'barrowstone_heart',
        'muster_grapnel',
        'craterglass_stave',
        // The membership Staff of Changing (membership-weapon-2026-10-14, PR 4281).
        'membership_staff',
        // Dungeon replacements plus 141 new files: Season 2, referral and horse.
        ...mapping.generatedBatches
          .filter(({ batchId }) =>
            [
              'warfare-season2-warrior-icons-2026-10-22',
              'warfare-season2-paladin-icons-2026-10-22',
              'warfare-season2-hunter-icons-2026-10-22',
              'warfare-season2-rogue-icons-2026-10-22',
              'warfare-season2-priest-icons-2026-10-22',
              'warfare-season2-shaman-icons-2026-10-22',
              'warfare-season2-mage-icons-2026-10-22',
              'warfare-season2-warlock-icons-2026-10-22',
              'warfare-season2-druid-icons-2026-10-22',
              'horse-whistle-icon-v045-2026-10-22',
              'referral-reward-icons-v045-2026-10-22',
              'dungeon-bastion-painted-icons-v045-2026-10-22',
              'dungeon-temple-painted-icons-v045-2026-10-22',
              'dungeon-wildheart-painted-icons-v045-2026-10-22',
              'dungeon-gravewyrm-painted-icons-v045-2026-10-22',
              'dungeon-crypt-painted-icons-v045-2026-10-22',
              'dungeon-bastion-blues-painted-icons-v045-2026-10-22',
              'dungeon-temple-blues-painted-icons-v045-2026-10-22',
              'dungeon-crypt-blues-painted-icons-v045-2026-10-22',
              // Lantern Hall's guild currency (the Blender-rendered seal) and its war horse's
              // reins (the Blender-rendered portrait).
              'warfare-season2-feral-staff-2026-09-29',
              'vanguard-jewelry-icons-2026-10-03',
              'lantern-hall-seal-2026-10-16',
              'lantern-hall-destrier-reins-2026-10-16',
              // Gourdlight Eve's four event items (Blender renders)
              'gourdlight-eve-icons-2026-10-16',
              'gourdlight-eve-thatchgrin-icons-2026-10-17',
              // ...and its later rounds: the shop's draughts, writs and broom, the candies,
              // the broom's sheaf, the dailies' errand items and Hester's toys
              'gourdlight-eve-shop-and-broom-icons-2026-10-17',
              'gourdlight-eve-candy-icons-2026-10-18',
              'gourdlight-eve-sheaf-icon-2026-10-18',
              'gourdlight-eve-daily-icons-2026-10-18',
              'gourdlight-eve-toy-icons-2026-10-18',
              // The Riftforged Band's derived icons (scripts/riftforged_item_art.mjs).
              'riftforged-band-derived-icons-2026-12-11',
            ].includes(batchId ?? ''),
          )
          .flatMap(({ itemIds }) => itemIds),
        'lychgate_buckler',
        'bastion_kite_shield',
        'barrowfield_tower_shield',
      ]),
    ).toEqual(sorted(currentOwnerIds));

    const fieldKitManifest = readJson<{
      targetSets: { items: string[] };
      assets: Array<{ id: string; acceptedSha256: string; acceptedBytes: number }>;
      review: { sizesInspected: Array<number | string> };
    }>(`${FIELD_KIT_EVIDENCE_DIR}/accepted-art.json`);
    expect(fieldKitManifest.targetSets.items).toEqual(['field_kit']);
    expect(fieldKitManifest.assets.map(({ id }) => id)).toEqual(['field_kit']);
    const asset = fieldKitManifest.assets[0];
    expect(asset.acceptedBytes).toBe(2914);
    expect(asset.acceptedSha256).toBe(
      '603d3b5da0f2aeee5773b7ca755c76ee5cc60b18a926abb0e81790f83d734d9d',
    );
    const shippingBytes = readFileSync(path.join(repoRoot, 'public/ui/items/field_kit.webp'));
    expect(shippingBytes.length).toBe(asset.acceptedBytes);
    expect(sha256(shippingBytes)).toBe(asset.acceptedSha256);
    // Only the review modes this record actually names: this batch was not put
    // through the full identity-display-name-and-id sheet review, and there is
    // no fresh global visual verdict over the current 1256-icon catalog (the
    // dated 1,255-item verdict, forgefathers_ember included, plus 1 Field Kit).
    expect(fieldKitManifest.review.sizesInspected).toEqual([
      512,
      128,
      40,
      28,
      22,
      '28-grayscale',
      '64-circle',
    ]);

    const fieldKitOwners = [
      ...mapping.entries.filter(({ itemId }) => itemId === 'field_kit'),
      ...mapping.generatedBatches.filter(({ itemIds }) => itemIds.includes('field_kit')),
    ];
    expect(fieldKitOwners).toHaveLength(1);
    expect(fieldKitOwners[0]).toMatchObject({
      batchId: FIELD_KIT_BATCH_ID,
      provenance: `${FIELD_KIT_EVIDENCE_DIR}/accepted-art.json`,
      itemIds: ['field_kit'],
    });
  });

  it('keeps an exact, non-dangling supersession graph and one current mapping owner', () => {
    const value = manifest();
    expect(() => validateSupersessionGraph(value)).not.toThrow();

    const audit = readJson<{
      validation: Record<string, unknown>;
      records: Array<{
        id: string;
        preTaskShipping: SupersessionRecord['previous']['shipping'];
        oldProvenanceClass: string;
        oldProvenanceOwner: Record<string, unknown>;
      }>;
    }>(`${evidenceDir}/supersession-audit.json`);
    expect(audit.validation).toMatchObject({
      expectedRecordCount: 272,
      actualRecordCount: 272,
      uniqueIdCount: 272,
      duplicateRequestedIds: [],
      allHaveExactlyOneOldOwner: true,
    });
    expect(value.supersessionAuditAdditions).toEqual([
      {
        id: 'starfall_shard',
        preTaskShipping: {
          commit: 'aee195551b5aef628eb7a72192117d7e3079818e',
          sha256: 'd1e9b23645e032f7f27ce022f8db10905044d2cc343305289e30c578c27dbbb2',
          bytes: 1158,
        },
        oldProvenanceClass: 'priorGeneratedBatch',
        oldProvenanceOwner: {
          ownerType: 'generatedBatch',
          batchIndex: 8,
          batchId: 'missing-painted-icons-zone-quest-items-and-curios-2026-08-01',
          itemIndex: 38,
          source: 'OpenAI built-in image generation',
          owner: 'World of ClaudeCraft',
          license: LICENSE,
          provenanceRecord: null,
        },
      },
      {
        id: 'hollow_vigil_staff',
        preTaskShipping: {
          commit: 'aee195551b5aef628eb7a72192117d7e3079818e',
          sha256: '7cda767b28a8ad5727d1aec5d53ca16fd6b12b4f9fcc82ad43e041c1cb513c64',
          bytes: 1166,
        },
        oldProvenanceClass: 'priorGeneratedBatch',
        oldProvenanceOwner: {
          ownerType: 'generatedBatch',
          batchIndex: 13,
          batchId: 'placeholder-art-completion-weapons-2026-08-09',
          itemIndex: 57,
          source: 'OpenAI built-in image generation',
          owner: 'World of ClaudeCraft',
          license: LICENSE,
          provenanceRecord: 'docs/achievements/placeholder-art-completion-2026-08-09/',
        },
      },
    ]);
    const auditById = new Map(
      [...audit.records, ...value.supersessionAuditAdditions].map((record) => [record.id, record]),
    );
    const idsForClass = (provenanceClass: string): string[] =>
      sorted(
        [...auditById.values()]
          .filter(({ oldProvenanceClass }) => oldProvenanceClass === provenanceClass)
          .map(({ id }) => id),
      );
    expect(value.targetSets.formerCraftPixIdentityReferences).toEqual(
      idsForClass('craftPixOrdinaryInheritedDefault'),
    );
    expect(value.targetSets.formerMountRenderIdentityReferences).toEqual(
      idsForClass('mountRenderOrdinaryOverride'),
    );
    expect(value.targetSets.formerGeneratedPaintings).toEqual(idsForClass('priorGeneratedBatch'));
    for (const supersession of value.supersedes) {
      const prior = auditById.get(supersession.itemId);
      expect(prior, `${supersession.itemId} pre-task audit record`).toBeDefined();
      expect(supersession.previous, `${supersession.itemId} exact old owner and pin`).toEqual({
        shipping: prior?.preTaskShipping,
        provenanceClass: prior?.oldProvenanceClass,
        owner: prior?.oldProvenanceOwner,
      });
      if (supersession.previous.provenanceClass === 'priorGeneratedBatch') {
        expect(
          supersession.historicalAcceptedArt,
          `${supersession.itemId} historical accepted-art link`,
        ).toBeDefined();
      } else {
        expect(
          supersession.historicalAcceptedArt,
          `${supersession.itemId} must not invent a generated-art manifest`,
        ).toBeUndefined();
      }
    }
    expect(
      value.supersedes.filter(({ historicalAcceptedArt }) => historicalAcceptedArt),
    ).toHaveLength(10);

    const mapping = readJson<ItemMapping>('public/ui/items/mapping.json');
    expect(
      mapping.license,
      'no ordinary item inherits the retired CraftPix default',
    ).toBeUndefined();
    // The completion wave consolidates 68 interim per-entry/SVG owners into
    // one generated batch. The surviving ordinary-art cohort stays explicit.
    // 43 -> 44 at the weekly emissary: the Emissary's Cache chest; 45 with
    // the Viridian Valestrider's reins (PR 4175, release/v0.44.0 base merge);
    // 46 with the Nightwing Chimaera's reins (reins_nightwing_chimera); 47 with
    // Wobbles the Slime's reins.
    expect(mapping.entries).toHaveLength(49);
    expect(mapping.entries.every(({ license }) => Boolean(license))).toBe(true);
    // 24 base + this branch's 3 Masterwrought-completion batches (fine
    // materials, apex-flask, professions coverage) + the release's 2
    // (nythraxis-gap-weapon-renders-2026-09-04, roots-bramblehide-icons-2026-09-07) = 29.
    // OSSBrain PR #3781 reconcile adds its own 2 disjoint batches
    // (goblin-rocket-sled-icon-2026-08-12, rallycart-rxt-icon-2026-08-20) = 31.
    // The world-quest branch adds its 2 batches (world-quest-puzzle-activators and
    // world-quest-freight-icons, 2026-09-01) at the release/v0.43.0 merge = 33.
    // The wq-reputation merge adds the faction quartermaster icons' batch
    // (faction-vendor-icons-2026-09-16) = 34. The Clue Scroll items add their
    // batch (clue-scroll-icons-2026-09-17) = 35. The faction ladder rework adds
    // its batch (faction-ladder-icons-2026-09-23) = 36. The trinket slot's icon batch
    // (trinket-slot-icons-2026-09-23) = 37. Warfare Season 2's weapon
    // batch (warfare-season2-weapons-2026-09-25) = 38. The choose-one leveling
    // quest gear batch (quest-leveling-gear-icons-2026-10-06) joins at 42, and its
    // rares (quest-blue-rewards-icons-2026-10-07) at 43, the role fill
    // (quest-role-fill-icons-2026-10-07) at 44; the membership and referral
    // batches (PR 4281) bring it to 46. The Mirefen world-boss branch's five batches
    // (balgath-boss, shardpike-mechanic, foremans-wage, muster-shardpike, balgath-loot)
    // bring it to 51 on the v0.45.0 integration.
    // + the five-dungeon rework (PR 4352) on the v0.45.0 integration: 57.
    // Buddy whistle and charm provenance add two batches.
    // The membership weapon batch (membership-weapon-2026-10-14, PR 4281): 60.
    // Backlog replacements consolidate old owners into a net 21 additional batches; Lantern
    // Hall's seal and its horse's reins add two: 83.
    // The Riftforged Band derived-icon batch adds one, and the Voidsong mace replaces its
    // original dagger painting in a separate batch: 92.
    expect(mapping.generatedBatches).toHaveLength(92);
    const batch = mapping.generatedBatches.find(({ batchId }) => batchId === BATCH_ID);
    expect(batch).toBeDefined();
    expect(batch).toMatchObject({
      source: 'OpenAI built-in image generation',
      owner: 'World of ClaudeCraft',
      license: LICENSE,
      styleContract: {
        id: 'woc-item-icon-v1',
        document: 'docs/design/item-icon-art-style.md',
      },
      provenanceRecord: `${evidenceDir}/`,
    });
    expect(batch?.itemIds).toEqual(value.targetSets.items);
    const completionBatch = mapping.generatedBatches.find(
      ({ batchId }) => batchId === CURRENT_BATCH_ID,
    );
    expect(completionBatch).toMatchObject({
      source: 'OpenAI built-in image generation',
      owner: 'World of ClaudeCraft',
      license: LICENSE,
      styleContract: {
        id: 'woc-item-icon-v1',
        document: 'docs/design/item-icon-art-style.md',
      },
      provenanceRecord: `${CURRENT_EVIDENCE_DIR}/`,
    });
    expect(completionBatch?.itemIds).toHaveLength(165);
    expect(completionBatch?.itemIds).toEqual(sorted(completionBatch?.itemIds ?? []));
    const mechBirdBatch = mapping.generatedBatches.find(
      ({ batchId }) => batchId === 'mech-bird-mount-icon-2026-08-17',
    );
    expect(mechBirdBatch).toMatchObject({
      source:
        'Project Blender render of the shipped mount model (Cycles) with painted-treatment post (median brushwork pass, warm and cool grade, vignette multiply)',
      owner: 'World of ClaudeCraft',
      license: LICENSE,
      styleContract: {
        id: 'woc-item-icon-v1',
        document: 'docs/design/item-icon-art-style.md',
      },
      itemIds: ['reins_mech_bird'],
    });

    const crucibleBatch = mapping.generatedBatches.find(
      ({ batchId }) => batchId === CRUCIBLE_BATCH_ID,
    );
    expect(crucibleBatch?.itemIds).toHaveLength(46);
    expect(crucibleBatch?.provenanceRecord).toBe(
      'docs/achievements/crucible-professions-2026-09-05/generation-report.json',
    );
    const priorGeneratedIds = mapping.generatedBatches
      .filter(
        ({ batchId }) =>
          batchId !== BATCH_ID && batchId !== CURRENT_BATCH_ID && batchId !== CRUCIBLE_BATCH_ID,
      )
      .flatMap(({ itemIds }) => itemIds);
    // 727 base + this branch's Field Kit batch (+1) + the release's three
    // Nythraxis gap-fill weapon renders and 22 Bramblehide wave paintings
    // (+25) = 753. OSSBrain PR #3781 reconcile adds its own two disjoint
    // batches (goblin-rocket-sled-icon-2026-08-12,
    // rallycart-rxt-icon-2026-08-20), one id each: 753 + 2 = 755. The
    // world-quest branch's two batches add four ids at the release/v0.43.0
    // merge: 759. The faction quartermaster batch adds 15 at the
    // wq-reputation merge: 774. The Clue Scroll batch adds 2: 776. The faction
    // ladder batch (faction-ladder-icons-2026-09-23) adds 17: 793. The
    // trinket-slot-icons-2026-09-23 batch adds its 18 trinkets: 811. Warfare
    // Season 2's weapon batch adds 4: 815. The Buried Hoards branch's three
    // batches (18 faction reward paintings, 5 treasure-map family, 96 hoard boss
    // loot) add 119 at the 2026-09-28 release merge: 934. The choose-one
    // leveling quest armor batch (quest-leveling-gear-icons-2026-10-06) adds 245:
    // 1179. Its rares (quest-blue-rewards-icons-2026-10-07) add 76: 1255. The
    // role fill (quest-role-fill-icons-2026-10-07) adds 75: 1330. Membership adds 8
    // and referral armour 7: 1345. The Mirefen world-boss branch's 15 batch ids: 1360.
    // + the five-dungeon rework (PR 4352) on the v0.45.0 integration: 1475.
    // Buddy batches add 34 owner ids to the integration inventory. The membership
    // Staff of Changing batch (PR 4281) adds one: 1510.
    // Backlog adds 141 files; replacements preserve the remaining owner count.
    // + the sprite buddy's whistle render (buddy-whistle-icons batch): 1,652.
    // + the Riftforged Band derived icons (66): 1,723.
    expect(priorGeneratedIds).toHaveLength(1723);
    const allCurrentOwnerIds = [
      ...mapping.entries.map(({ itemId }) => itemId),
      ...mapping.generatedBatches.flatMap(({ itemIds }) => itemIds),
    ];
    // Plus the Mirefen world-boss branch (15 items) on the v0.45.0 integration: 1890.
    // + the five-dungeon rework (PR 4352) on the v0.45.0 integration: 2005 + Nightwing Chimaera mount: 2182.
    // Wobbles the Slime's reins (reins_wobbles_slime, a render of the shipped mount) adds one ordinary entry: 2,183.
    // + the sprite buddy's whistle render: 2,184.
    // + the Riftforged Band derived icons (66): 2,257.
    expect(allCurrentOwnerIds).toHaveLength(2257);
    expect(new Set(allCurrentOwnerIds).size).toBe(2257);
    expect({
      entries: mapping.entries.length,
      priorGenerated: priorGeneratedIds.length,
      historicalAudit: batch?.itemIds.length,
      masterwroughtCompletion: completionBatch?.itemIds.length,
      crucibleProfessions: crucibleBatch?.itemIds.length,
    }).toEqual({
      // 46 entries (the release's mapping entries + Nightwing Chimaera; the hoard batches own no entries),
      // 47 with Wobbles the Slime's reins.
      entries: 49,
      // + the 2 Clue Scroll ids = 776 + the 17 faction ladder ids = 793.
      // + the 18 trinkets (trinket-slot-icons-2026-09-23) = 811.
      // + the 4 Warfare Season 2 weapons = 815.
      // + the Buried Hoards branch's 119 paintings (three batches) = 934.
      // + the 245 choose-one leveling quest armor paintings = 1179.
      // + the 76 quest blue reward rares = 1255.
      // + the 75 quest role-fill paintings = 1330.
      // + 8 membership paintings + 7 referral paintings = 1345.
      // + the Mirefen world-boss branch's 15 = 1360.
      // + the five-dungeon rework (PR 4352) on the v0.45.0 integration: 1475.
      // Plus 34 restored buddy provenance owners, and the membership staff: 1510.
      // Restored feral staff and eight Season 2 jewelry paintings.
      // + the Riftforged Band derived icons (66): 1,723.
      priorGenerated: 1723,
      historicalAudit: 274,
      masterwroughtCompletion: 165,
      crucibleProfessions: 46,
    });
    const historicalVerdict = readJson<FinalAuditVerdict>(
      `${evidenceDir}/final-item-art-audit-verdict.json`,
    );
    const completionIdSet = new Set(completionBatch?.itemIds ?? []);
    const supersededHistoricalIds = historicalVerdict.visualVerdict.passIds.filter((id) =>
      completionIdSet.has(id),
    );
    // 1153 (this branch's Masterwrought arm) union the OSSBrain candidate's
    // two disjoint reins ids (reins_goblin_rocket_sled, reins_rallycart_rxt) = 1155.
    expect(historicalVerdict.visualVerdict.passIds).toHaveLength(1155);
    expect(supersededHistoricalIds).toHaveLength(84);
    // Bound against the dated Masterwrought verdict's own passIds plus the
    // release's two batches: the merged historical catalog (1153, this
    // branch's 1128 union the release's 1069 over their shared 1044 base,
    // which already carries the release's 25 Nythraxis gap-fill and
    // Bramblehide ids) minus its 84 completion-superseded ids, plus the 165
    // completion paintings and the full 46-id Crucible batch (forgefathers_ember
    // included) = 1280, exactly the dated Masterwrought 1,255 plus the
    // release's 25, and plus the one owner still additive beyond that, the
    // Field Kit, is the full current 1,281-id catalog. The OSSBrain PR #3781
    // reconcile's two reins ids are additive beyond this whole historical
    // chain too (like the Field Kit): neither the dated Masterwrought verdict
    // nor the Nythraxis/Bramblehide release batches know about them, so they
    // join the same way the Field Kit does, bringing the total to 1,283.
    // The Mirefen world-boss forward-port's eight spoils are additive beyond
    // the whole chain in exactly the same way (their three batches postdate
    // every record above, which is why the frozen 2026-08-09 campaign record
    // does not carry them), bringing the total to 1,291.
    const datedMasterwroughtVerdict = readJson<FinalAuditVerdict>(CURRENT_VERDICT_PATH);
    const releaseBatchIdsForCatalog = mapping.generatedBatches
      .filter(
        ({ batchId }) =>
          typeof batchId === 'string' &&
          [
            'nythraxis-gap-weapon-renders-2026-09-04',
            'roots-bramblehide-icons-2026-09-07',
          ].includes(batchId),
      )
      .flatMap(({ itemIds }) => itemIds);
    expect(releaseBatchIdsForCatalog).toHaveLength(25);
    // The buddy companion merge's two batches (rendered whistles, charm dyes)
    // are additive beyond the whole historical chain, the way the Field Kit is.
    const buddyBatchIdsForCatalog = mapping.generatedBatches
      .filter(
        ({ batchId }) =>
          typeof batchId === 'string' &&
          ['buddy-whistle-icons-2026-08-28', 'buddy-charm-icons-2026-09-09'].includes(batchId),
      )
      .flatMap(({ itemIds }) => itemIds);
    // 35 with the sprite buddy's whistle render in the whistle batch.
    expect(buddyBatchIdsForCatalog).toHaveLength(0);
    expect(
      sorted([
        ...historicalVerdict.visualVerdict.passIds.filter(
          (id) =>
            !completionIdSet.has(id) &&
            id !== 'reins_goblin_rocket_sled' &&
            id !== 'reins_rallycart_rxt' &&
            id !== 'reins_avian_strider',
        ),
        ...(completionBatch?.itemIds ?? []),
        ...(crucibleBatch?.itemIds ?? []),
      ]),
      'historical carry-forward plus completion and Crucible waves is the dated Masterwrought catalog plus the release batches',
    ).toEqual(
      sorted([...datedMasterwroughtVerdict.visualVerdict.passIds, ...releaseBatchIdsForCatalog]),
    );
    expect(
      sorted([
        ...datedMasterwroughtVerdict.visualVerdict.passIds,
        ...releaseBatchIdsForCatalog,
        // The world-quest branch's two batches (release/v0.43.0 merge).
        ...mapping.generatedBatches
          .filter(
            ({ batchId }) =>
              typeof batchId === 'string' &&
              [
                'world-quest-puzzle-activators-2026-09-01',
                'world-quest-freight-icons-2026-09-01',
                'buried-hoard-treasure-maps-2026-09-19',
                'quest-leveling-gear-icons-2026-10-06',
                'quest-blue-rewards-icons-2026-10-07',
                'membership-items-2026-10-05',
                'membership-weapon-2026-10-14',
                'referral-items-2026-10-07',
                'quest-role-fill-icons-2026-10-07',
                // Current replacements for factions, hoards and dungeons, plus new art.
                ...BACKLOG_BATCH_IDS,
                // Lantern Hall's guild currency (the Blender-rendered seal) and its war
                // horse's reins.
                'lantern-hall-seal-2026-10-16',
                'lantern-hall-destrier-reins-2026-10-16',
                'quest-shield-icons-2026-10-23',
                'warfare-season2-feral-staff-2026-09-29',
                'vanguard-jewelry-icons-2026-10-03',
                'gourdlight-eve-icons-2026-10-16',
                'gourdlight-eve-thatchgrin-icons-2026-10-17',
                // Gourdlight Eve's later rounds (shop and broom, candies, sheaf, dailies, toys)
                'gourdlight-eve-shop-and-broom-icons-2026-10-17',
                'gourdlight-eve-candy-icons-2026-10-18',
                'gourdlight-eve-sheaf-icon-2026-10-18',
                'gourdlight-eve-daily-icons-2026-10-18',
                'gourdlight-eve-toy-icons-2026-10-18',
                // The Riftforged Band's derived icons (scripts/riftforged_item_art.mjs).
                'riftforged-band-derived-icons-2026-12-11',
              ].includes(batchId),
          )
          .flatMap(({ itemIds }) => itemIds),
        ...buddyBatchIdsForCatalog,
        'field_kit',
        'reins_goblin_rocket_sled',
        'reins_rallycart_rxt',
        ...trinketIconIds(mapping.generatedBatches),
        // The weekly emissary's cache chest (feature/weekly-quests), additive
        // beyond the historical chain like the Field Kit.
        'emissary_cache',
        'reins_avian_strider',
        'reins_nightwing_chimera',
        // Wobbles the Slime's reins (a render of the shipped mount model).
        'reins_wobbles_slime',
        // The World PvP trophy skull (pvp_trophy_skull), additive the same way.
        'pvp_trophy_skull',
        // The World PvP Skull Bag (pvp_skull_bag), additive the same way.
        'pvp_skull_bag',
        // Warfare Season 2's painted weapons (warfare-season2-weapons-2026-09-25).
        'vanguard_verdict_greatsword',
        'vanguard_oath_blade',
        'vanguard_fang_dagger',
        'vanguard_warstaff',
        // The Mirefen world boss's own batches (boss spoils, Shardpike, Foreman's Wage,
        // muster pike).
        'foremans_barrowmaul',
        'loomshard_eye',
        'barrowhide_pauldrons',
        'mirestone_stride',
        'skerrits_shardpike',
        'foremans_wage_band',
        'mirelight_locket',
        'fenwright_grips',
        'muster_shardpike',
        // Balgath's loot (balgath-loot-icons-2026-09-28).
        'knucklebone_of_balgath',
        'muster_standard',
        'guttered_eye',
        'barrowstone_heart',
        'muster_grapnel',
        'craterglass_stave',
      ]),
      'the dated catalog plus the release batches, the Field Kit, the OSSBrain reins icons, and the Mirefen world-boss spoils is the full current catalog',
    ).toEqual(sorted(allCurrentOwnerIds));
    expect(batch?.provenanceRecords).toEqual([
      `${evidenceDir}/accepted-art.json`,
      `${evidenceDir}/supersession-audit.json`,
      ...value.generationReports.map(({ path: reportPath }) => reportPath),
    ]);
    expect(completionBatch?.provenanceRecords).toEqual([
      `${CURRENT_EVIDENCE_DIR}/accepted-art.json`,
      `${CURRENT_EVIDENCE_DIR}/generation-reports/crops.json`,
      `${CURRENT_EVIDENCE_DIR}/generation-reports/farming.json`,
      `${CURRENT_EVIDENCE_DIR}/generation-reports/profession-new.json`,
      `${CURRENT_EVIDENCE_DIR}/generation-reports/placeholder-material-gear.json`,
      `${CURRENT_EVIDENCE_DIR}/generation-reports/placeholder-apex.json`,
      `${CURRENT_EVIDENCE_DIR}/generation-reports/placeholder-patterns.json`,
      `${CURRENT_EVIDENCE_DIR}/generation-reports/all-items-qa.json`,
      CURRENT_VERDICT_PATH,
    ]);

    const targetIds = new Set(value.targetSets.items);
    expect(mapping.entries.filter(({ itemId }) => targetIds.has(itemId))).toEqual([]);
    for (const id of targetIds) {
      const owners = [
        ...mapping.entries.filter(({ itemId }) => itemId === id),
        ...mapping.generatedBatches.filter(({ itemIds }) => itemIds.includes(id)),
      ];
      expect(owners, `${id} current mapping owner`).toEqual([batch]);
    }
    for (const id of completionBatch?.itemIds ?? []) {
      const owners = [
        ...mapping.entries.filter(({ itemId }) => itemId === id),
        ...mapping.generatedBatches.filter(({ itemIds }) => itemIds.includes(id)),
      ];
      expect(owners, `${id} current mapping owner`).toEqual([completionBatch]);
    }
  });

  it('rejects duplicate, missing, and dangling accepted-art records', () => {
    const duplicateAsset = structuredClone(manifest());
    duplicateAsset.assets.push(duplicateAsset.assets[0]);
    expect(() => validateSupersessionGraph(duplicateAsset)).toThrow('assets has duplicate IDs');

    const duplicateSupersession = structuredClone(manifest());
    duplicateSupersession.supersedes.push(duplicateSupersession.supersedes[0]);
    expect(() => validateSupersessionGraph(duplicateSupersession)).toThrow(
      'supersedes has duplicate IDs',
    );
    const duplicateTarget = structuredClone(manifest());
    duplicateTarget.targetSets.items.push(duplicateTarget.targetSets.items[0]);
    expect(() => validateSupersessionGraph(duplicateTarget)).toThrow(
      'targetSets.items has duplicate IDs',
    );
    const duplicateReport = structuredClone(manifest());
    duplicateReport.generationReports[0].itemIds.push(
      duplicateReport.generationReports[0].itemIds[0],
    );
    expect(() => validateSupersessionGraph(duplicateReport)).toThrow(
      'generationReports.itemIds has duplicate IDs',
    );

    const missingSupersession = structuredClone(manifest());
    missingSupersession.supersedes.pop();
    expect(() => validateSupersessionGraph(missingSupersession)).toThrow(
      'supersedes and targetSets.items must name the same item IDs',
    );
    const extraAsset = structuredClone(manifest());
    extraAsset.assets.push({ ...extraAsset.assets[0], id: 'not_a_replacement_target' });
    expect(() => validateSupersessionGraph(extraAsset)).toThrow(
      'assets and targetSets.items must name the same item IDs',
    );
    const missingReportItem = structuredClone(manifest());
    missingReportItem.generationReports[0].itemIds.pop();
    expect(() => validateSupersessionGraph(missingReportItem)).toThrow(
      'generation reports and targetSets.items must name the same item IDs',
    );

    const danglingSupersession = structuredClone(manifest());
    danglingSupersession.supersedes[0].itemId = 'not_a_replacement_target';
    expect(() => validateSupersessionGraph(danglingSupersession)).toThrow(
      'dangling supersession record not_a_replacement_target',
    );
    const mismatchedBatch = structuredClone(manifest());
    mismatchedBatch.supersedes[0].replacement.batchId = 'wrong-batch';
    expect(() => validateSupersessionGraph(mismatchedBatch)).toThrow(
      'replacement batch does not match the manifest batch',
    );
    const mismatchedPin = structuredClone(manifest());
    mismatchedPin.supersedes[0].replacement.acceptedBytes += 1;
    expect(() => validateSupersessionGraph(mismatchedPin)).toThrow(
      'replacement pins do not match its accepted asset',
    );
    const mismatchedSha = structuredClone(manifest());
    mismatchedSha.supersedes[0].replacement.acceptedSha256 = '0'.repeat(64);
    expect(() => validateSupersessionGraph(mismatchedSha)).toThrow(
      'replacement pins do not match its accepted asset',
    );
    const mismatchedReport = structuredClone(manifest());
    mismatchedReport.supersedes[0].replacement.generationReport = 'wrong-report.json';
    expect(() => validateSupersessionGraph(mismatchedReport)).toThrow(
      'replacement pins do not match its accepted asset',
    );
    const unchangedBytes = structuredClone(manifest());
    unchangedBytes.supersedes[0].previous.shipping.sha256 =
      unchangedBytes.supersedes[0].replacement.acceptedSha256;
    expect(() => validateSupersessionGraph(unchangedBytes)).toThrow(
      'did not replace its previous shipping bytes',
    );
    const blankReason = structuredClone(manifest());
    blankReason.supersedes[0].replacementReason = '   ';
    expect(() => validateSupersessionGraph(blankReason)).toThrow('needs a replacement reason');
  });

  it('keeps the full shipping icon catalog owned, decodable, opaque, budgeted, and unique', async () => {
    const mapping = readJson<ItemMapping>('public/ui/items/mapping.json');
    const ownerIds = [
      ...mapping.entries.map(({ itemId }) => itemId),
      ...mapping.generatedBatches.flatMap(({ itemIds }) => itemIds),
    ];
    const fileIds = readdirSync(path.join(repoRoot, 'public/ui/items'))
      .filter((name) => name.endsWith('.webp'))
      .map((name) => name.slice(0, -'.webp'.length));
    const ids = sorted(new Set([...ownerIds, ...fileIds]));
    const ownerCountById = new Map<string, number>();
    for (const id of ownerIds) ownerCountById.set(id, (ownerCountById.get(id) ?? 0) + 1);

    const violations: string[] = [];
    // Matches the mapping-owner sum above: 43 entries + 763 prior-generated
    // batch ids + 274 historical-audit batch ids + 165 Masterwrought-completion
    // batch ids + 46 Crucible-professions batch ids = 1283.
    // Plus the world-quest branch's four quest-item owners at the release/v0.43.0
    // merge = 1302. Plus the weekly emissary's cache chest = 1303. Plus the two
    // Clue Scroll owners = 1305. Plus the 17 faction ladder owners
    // (faction-ladder-icons-2026-09-23) = 1322. Plus the Viridian Valestrider's reins (release/v0.44.0 base merge) = 1323. Plus the 18 trinkets = 1341. Plus the 4 Warfare Season 2 weapons = 1345. Plus the Buried Hoard paintings (release/v0.44.0 merge into feature/buried-hoards (2026-09-28)) = 1464. Plus the 245 choose-one leveling quest armor paintings (quest-leveling-gear-icons-2026-10-06) = 1709. Plus the 76 quest blue reward rares (quest-blue-rewards-icons-2026-10-07) = 1785. Plus the 75 quest role-fill paintings (quest-role-fill-icons-2026-10-07) = 1860. Plus the 8 membership paintings and the 7 referral paintings = 1875.
    // Plus the Mirefen world-boss branch and Balgath's loot (15 items) = 1890.
    // + the five-dungeon rework (PR 4352) on the v0.45.0 integration: 2005.
    // Wobbles the Slime's reins: 2,183.
    // + the Riftforged Band derived icons (66): 2,257.
    if (ownerIds.length !== 2257)
      violations.push(`mapping owner count: ${ownerIds.length} != 2257`);
    if (fileIds.length !== 2257) violations.push(`shipping WebP count: ${fileIds.length} != 2257`);
    for (const id of ids) {
      const ownerCount = ownerCountById.get(id) ?? 0;
      if (ownerCount !== 1) violations.push(`${id}: current owner count ${ownerCount} != 1`);
    }

    const fileIdSet = new Set(fileIds);
    const hashOwners = new Map<string, string[]>();
    const concurrency = 24;
    for (let offset = 0; offset < ids.length; offset += concurrency) {
      await Promise.all(
        ids.slice(offset, offset + concurrency).map(async (id) => {
          if (!fileIdSet.has(id)) {
            violations.push(`${id}: mapped icon has no shipping WebP`);
            return;
          }
          const file = path.join(repoRoot, `public/ui/items/${id}.webp`);
          const bytes = readFileSync(file);
          if (
            bytes.length < 12 ||
            bytes.toString('ascii', 0, 4) !== 'RIFF' ||
            bytes.toString('ascii', 8, 12) !== 'WEBP'
          ) {
            violations.push(`${id}: shipping file is not a WebP container`);
          }
          if (bytes.length > 15_360) {
            violations.push(`${id}: ${bytes.length} bytes exceeds 15360`);
          }
          const hash = sha256(bytes);
          hashOwners.set(hash, [...(hashOwners.get(hash) ?? []), id]);
          try {
            const decoded = await sharp(bytes).raw().toBuffer({ resolveWithObject: true });
            if (decoded.info.width !== 128 || decoded.info.height !== 128) {
              violations.push(
                `${id}: decoded ${decoded.info.width}x${decoded.info.height}, expected 128x128`,
              );
            }
            if (decoded.info.channels !== 3 && decoded.info.channels !== 4) {
              violations.push(
                `${id}: decoded channel count ${decoded.info.channels}, expected 3/4`,
              );
            }
            if (decoded.info.channels === 4) {
              let nonOpaqueAlphaBytes = 0;
              for (let index = 3; index < decoded.data.length; index += 4) {
                if (decoded.data[index] !== 255) nonOpaqueAlphaBytes += 1;
              }
              if (nonOpaqueAlphaBytes > 0) {
                violations.push(`${id}: ${nonOpaqueAlphaBytes} non-opaque alpha bytes`);
              }
            }
          } catch (error) {
            violations.push(
              `${id}: decode failed: ${error instanceof Error ? error.message : String(error)}`,
            );
          }
        }),
      );
    }
    for (const [hash, hashIds] of hashOwners) {
      if (hashIds.length > 1) violations.push(`${hash}: duplicate bytes for ${hashIds.join(', ')}`);
    }

    expect(violations, `full item catalog violations:\n${violations.join('\n')}`).toEqual([]);
  }, 60_000);

  it('credits generated replacements without erasing reference or mount-model lineage', () => {
    const credits = readFileSync(path.join(repoRoot, 'CREDITS.md'), 'utf8');
    expect(credits).toContain('Historical CraftPix item identity references');
    expect(credits).toContain('Item-art consistency replacement paintings');
    expect(credits).toContain('255 licensed CraftPix');
    expect(credits).toContain('nine project-owned mount renders');
    expect(credits).toContain('ten prior project-generated paintings');
    expect(credits).toContain('[item-art consistency lineage]');
    expect(credits).toContain('Rideable mount models');
    expect(credits).toContain('thunderstrut_gobbler');
    expect(credits).toContain('drakemaw_raptor');
    expect(credits).toContain('Dreadspark Groundshaker rideable mount model');
    expect(credits).not.toContain('CraftPix class ability and curated item icons');
    expect(credits).not.toContain('| Curated item icons (`public/ui/items/*.webp`');
  });
});
