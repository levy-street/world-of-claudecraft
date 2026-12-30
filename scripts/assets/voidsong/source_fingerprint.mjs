import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const VOIDSONG_REPO_ROOT = path.resolve(HERE, '..', '..', '..');

export const VOIDSONG_SOURCE_FILES = Object.freeze([
  'docs/achievements/voidsong-mace-2026-12-13/concept.png',
  'scripts/assets/voidsong/model.js',
  'scripts/assets/voidsong/export_entry.js',
  'scripts/assets/voidsong/export_voidsong.mjs',
  'scripts/assets/voidsong/source_fingerprint.mjs',
  'scripts/assets/specs/voidsong.json',
  'scripts/assets/build_assets.mjs',
  'pnpm-lock.yaml',
]);

function lengthDelimiter(byteLength) {
  const delimiter = Buffer.alloc(8);
  delimiter.writeBigUInt64BE(BigInt(byteLength));
  return delimiter;
}

export function voidsongSourceFingerprint(repoRoot = VOIDSONG_REPO_ROOT) {
  const hash = createHash('sha256');
  for (const relativePath of VOIDSONG_SOURCE_FILES) {
    const pathBytes = Buffer.from(relativePath, 'utf8');
    const fileBytes = readFileSync(path.join(repoRoot, relativePath));
    hash.update(lengthDelimiter(pathBytes.byteLength));
    hash.update(pathBytes);
    hash.update(lengthDelimiter(fileBytes.byteLength));
    hash.update(fileBytes);
  }
  return hash.digest('hex');
}
