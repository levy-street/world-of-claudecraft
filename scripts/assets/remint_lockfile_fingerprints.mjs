#!/usr/bin/env node
// Fingerprint-only re-stamp after a lockfile leaf rename (for example
// package-lock.json -> pnpm-lock.yaml). Preserves shipping GLB sizes by
// in-place replacing the 64-hex sourceFingerprint string inside each GLB
// (document + asset extras). Does not re-encode meshopt/geometry.
//
// Usage (from repo root, after the source_fingerprint.mjs leaves point at the
// new lockfile and the lockfile exists):
//   node scripts/assets/remint_lockfile_fingerprints.mjs
//
// Then re-pin test SOURCE_FINGERPRINT / ASSET_SHA256 literals from the printed
// table, run remint_polish_provenance.mjs, and regenerate the media manifest.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { balgathBoulderSourceFingerprint } from './balgath_boulder/source_fingerprint.mjs';
import { balgathStarwakeSourceFingerprint } from './balgath_starwake/source_fingerprint.mjs';
import { craterglassStaveSourceFingerprint } from './craterglass_stave/source_fingerprint.mjs';
import { eastbrookGrandArmourySourceFingerprint } from './eastbrook_grand_armoury/source_fingerprint.mjs';
import { eastbrookMailboxSourceFingerprint } from './eastbrook_mailbox/source_fingerprint.mjs';
import { eastbrookNoticeboardSourceFingerprint } from './eastbrook_noticeboard/source_fingerprint.mjs';
import { eastbrookTownSourceFingerprint } from './eastbrook_town/source_fingerprint.mjs';
import { eastbrookSurfaceAtlasFingerprint } from './eastbrook_town/surface_atlas.mjs';
import { FARM_PROP_CONTRACTS, FARM_PROP_IDS } from './farm_props/model.js';
import { farmPropsSourceFingerprint } from './farm_props/source_fingerprint.mjs';
import { FENBRIDGE_TOWN_ASSET_IDS, FENBRIDGE_TOWN_CONTRACTS } from './fenbridge_town/model.js';
import { fenbridgeTownSourceFingerprint } from './fenbridge_town/source_fingerprint.mjs';
import { gutteredEyeSourceFingerprint } from './guttered_eye/source_fingerprint.mjs';
import { hoardEntranceSourceFingerprint } from './hoard_entrance/source_fingerprint.mjs';
import { inscriptionTomesSourceFingerprint } from './inscription_tomes/source_fingerprint.mjs';
import { MUSTER_CAMP_PIECES } from './muster_camp/contract.mjs';
import { musterCampSourceFingerprint } from './muster_camp/source_fingerprint.mjs';
import { musterEffigySourceFingerprint } from './muster_effigy/source_fingerprint.mjs';
import { musterGrapnelSourceFingerprint } from './muster_grapnel/source_fingerprint.mjs';
import { musterStandardSourceFingerprint } from './muster_standard/source_fingerprint.mjs';
import { tankSourceFingerprint } from './terrorspark_groundshaker/source_fingerprint.mjs';
import { voidsongSourceFingerprint } from './voidsong/source_fingerprint.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

// Fenbridge ships one stamped GLB per contract and its output path is already
// declared there, so deriving the list keeps a newly authored asset covered
// instead of silently dropping out of the re-mint.
const FENBRIDGE_ASSETS = FENBRIDGE_TOWN_ASSET_IDS.map((id) => ({
  rel: path.posix.join(
    'public',
    FENBRIDGE_TOWN_CONTRACTS[id].outputDirectory,
    FENBRIDGE_TOWN_CONTRACTS[id].outputName,
  ),
  kind: 'fenbridge',
}));

// The farm props ship one stamped GLB per contract too, so their rows derive
// the same way and for the same reason: sixteen beds, growth stages and the
// feast table, plus whatever a later farm prop adds. Their contract declares
// one `out` that already carries the directory (`models/props/farm_bed.glb`),
// where Fenbridge splits it in two, so the join takes only the `public` prefix.
const FARM_PROPS_ASSETS = FARM_PROP_IDS.map((id) => ({
  rel: path.posix.join('public', FARM_PROP_CONTRACTS[id].out),
  kind: 'farm',
}));

// The Mirefen muster camp ships one stamped prop GLB per contract piece, so its
// rows derive from the contract for the same reason as Fenbridge and the farm.
const MUSTER_CAMP_ASSETS = MUSTER_CAMP_PIECES.map((piece) => ({
  rel: path.posix.join('public', 'models', 'props', `${piece.file}.glb`),
  kind: 'musterCamp',
}));

const ASSETS = [
  { rel: 'public/models/props/hoard_entrance.glb', kind: 'hoard' },
  { rel: 'public/models/props/eastbrook_bank.glb', kind: 'town' },
  { rel: 'public/models/props/eastbrook_smithy.glb', kind: 'town' },
  { rel: 'public/models/props/eastbrook_inn.glb', kind: 'town' },
  { rel: 'public/models/props/eastbrook_chapel.glb', kind: 'town' },
  { rel: 'public/models/props/eastbrook_weaving_workshop.glb', kind: 'town' },
  { rel: 'public/models/props/eastbrook_toolworks.glb', kind: 'town' },
  { rel: 'public/models/props/eastbrook_market_stall.glb', kind: 'town' },
  { rel: 'public/models/props/eastbrook_wall_wing.glb', kind: 'town' },
  { rel: 'public/models/props/eastbrook_civic_well_beacon.glb', kind: 'town' },
  { rel: 'public/models/props/eastbrook_grand_armoury.glb', kind: 'armoury' },
  { rel: 'public/models/props/eastbrook_noticeboard.glb', kind: 'notice' },
  { rel: 'public/models/props/mailbox_pillar.glb', kind: 'mailbox' },
  { rel: 'public/models/mounts/terrorspark_groundshaker.glb', kind: 'tank' },
  { rel: 'public/models/weapons/tome_silverleaf.glb', kind: 'tomes' },
  { rel: 'public/models/weapons/tome_goldleaf.glb', kind: 'tomes' },
  { rel: 'public/models/weapons/tome_sunpetal.glb', kind: 'tomes' },
  { rel: 'public/models/weapons/tome_voidbound.glb', kind: 'tomes' },
  { rel: 'public/models/vfx/balgath_boulder.glb', kind: 'balgathBoulder' },
  { rel: 'public/models/vfx/balgath_starwake.glb', kind: 'balgathStarwake' },
  { rel: 'public/models/weapons/craterglass_stave.glb', kind: 'craterglassStave' },
  { rel: 'public/models/weapons/hammer_legendary_voidsong.glb', kind: 'voidsong' },
  { rel: 'public/models/vfx/guttered_eye.glb', kind: 'gutteredEye' },
  { rel: 'public/models/creatures/muster_effigy.glb', kind: 'musterEffigy' },
  { rel: 'public/models/weapons/muster_mallet.glb', kind: 'musterEffigy' },
  { rel: 'public/models/vfx/muster_grapnel.glb', kind: 'musterGrapnel' },
  { rel: 'public/models/vfx/muster_standard.glb', kind: 'musterStandard' },
  ...FENBRIDGE_ASSETS,
  ...FARM_PROPS_ASSETS,
  ...MUSTER_CAMP_ASSETS,
];

const requestedAssets = new Set(
  (process.env.ONLY ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean),
);
const selectedAssets = requestedAssets.size
  ? ASSETS.filter((asset) => requestedAssets.has(asset.rel))
  : ASSETS;
if (requestedAssets.size && selectedAssets.length !== requestedAssets.size) {
  const known = new Set(ASSETS.map((asset) => asset.rel));
  const unknown = [...requestedAssets].filter((asset) => !known.has(asset));
  throw new Error(`unknown ONLY asset path(s): ${unknown.join(', ')}`);
}

function findSourceFingerprint(buf) {
  const text = buf.toString('utf8');
  const match = text.match(/"sourceFingerprint"\s*:\s*"([0-9a-f]{64})"/);
  return match?.[1] ?? null;
}

function replaceAllHex(buf, fromHex, toHex) {
  if (fromHex.length !== toHex.length) {
    throw new Error(`fingerprint length mismatch ${fromHex.length} != ${toHex.length}`);
  }
  const from = Buffer.from(fromHex, 'utf8');
  const to = Buffer.from(toHex, 'utf8');
  let hits = 0;
  let idx = 0;
  while (true) {
    const at = buf.indexOf(from, idx);
    if (at < 0) break;
    to.copy(buf, at);
    hits += 1;
    idx = at + from.length;
  }
  return hits;
}

const fps = {
  hoard: hoardEntranceSourceFingerprint(ROOT),
  town: eastbrookTownSourceFingerprint(ROOT),
  mailbox: eastbrookMailboxSourceFingerprint(ROOT),
  notice: eastbrookNoticeboardSourceFingerprint(ROOT),
  armoury: eastbrookGrandArmourySourceFingerprint(ROOT),
  tank: tankSourceFingerprint(ROOT),
  tomes: inscriptionTomesSourceFingerprint(ROOT),
  atlas: eastbrookSurfaceAtlasFingerprint(ROOT),
  fenbridge: fenbridgeTownSourceFingerprint(ROOT),
  farm: farmPropsSourceFingerprint(ROOT),
  balgathBoulder: balgathBoulderSourceFingerprint(ROOT),
  balgathStarwake: balgathStarwakeSourceFingerprint(ROOT),
  craterglassStave: craterglassStaveSourceFingerprint(ROOT),
  voidsong: voidsongSourceFingerprint(ROOT),
  gutteredEye: gutteredEyeSourceFingerprint(ROOT),
  musterCamp: musterCampSourceFingerprint(ROOT),
  musterEffigy: musterEffigySourceFingerprint(ROOT),
  musterGrapnel: musterGrapnelSourceFingerprint(ROOT),
  musterStandard: musterStandardSourceFingerprint(ROOT),
};

console.log('live source fingerprints:');
for (const [k, v] of Object.entries(fps)) console.log(`  ${k.padEnd(16)} ${v}`);

const results = [];
for (const asset of selectedAssets) {
  const abs = path.join(ROOT, asset.rel);
  const buf = Buffer.from(readFileSync(abs));
  const before = buf.byteLength;
  const current = findSourceFingerprint(buf);
  const target = fps[asset.kind];
  if (!target) throw new Error(`no fingerprint for kind ${asset.kind}`);
  let hits = 0;
  if (current === target) {
    hits = 0;
  } else if (current) {
    hits = replaceAllHex(buf, current, target);
    if (hits === 0) throw new Error(`${asset.rel}: current fingerprint not found as raw bytes`);
    writeFileSync(abs, buf);
  } else {
    throw new Error(`${asset.rel}: no sourceFingerprint extras found`);
  }
  const after = readFileSync(abs);
  if (after.byteLength !== before) {
    throw new Error(`${asset.rel}: size changed ${before} -> ${after.byteLength}`);
  }
  const sha = createHash('sha256').update(after).digest('hex');
  results.push({
    rel: asset.rel,
    kind: asset.kind,
    hits,
    bytes: after.byteLength,
    sha,
    fp: target,
  });
  console.log(`${asset.rel}: hits=${hits} bytes=${after.byteLength} sha256=${sha}`);
}

// tmp/ is gitignored, so a fresh clone does not have it. Without this the script
// throws ENOENT here, AFTER every GLB has already been rewritten and verified,
// which reads as a failed re-mint when the work actually succeeded.
const outPath = path.join(ROOT, 'tmp/lockfile-fingerprint-remint.json');
mkdirSync(path.dirname(outPath), { recursive: true });
writeFileSync(outPath, `${JSON.stringify({ fps, results }, null, 2)}\n`);
console.log(`wrote ${outPath}`);
console.log(
  'Next: re-pin test hashes, node scripts/assets/eastbrook_grand_armoury/remint_polish_provenance.mjs, media manifest.',
);
