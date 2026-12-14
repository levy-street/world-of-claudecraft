import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ORE_VEIN_REPO_ROOT = path.resolve(HERE, '..', '..', '..');

// Every input that decides the shipped bytes. The look follows a reference image the
// designer supplied in conversation (not committed, nothing traced from it): it is
// described in the factory header and encoded entirely in model.py.
export const ORE_VEIN_SOURCE_FILES = Object.freeze([
  'scripts/assets/ore_veins/model.py',
  'scripts/assets/ore_veins/contract.mjs',
  'scripts/assets/ore_veins/export_ore_veins.mjs',
  'scripts/assets/ore_veins/source_fingerprint.mjs',
  'scripts/assets/specs/ore_veins.json',
  'scripts/assets/build_assets.mjs',
  'pnpm-lock.yaml',
]);

function lengthDelimiter(byteLength) {
  const delimiter = Buffer.alloc(8);
  delimiter.writeBigUInt64BE(BigInt(byteLength));
  return delimiter;
}

export function oreVeinSourceFingerprint(repoRoot = ORE_VEIN_REPO_ROOT) {
  const hash = createHash('sha256');
  for (const relativePath of ORE_VEIN_SOURCE_FILES) {
    const pathBytes = Buffer.from(relativePath, 'utf8');
    const fileBytes = readFileSync(path.join(repoRoot, relativePath));
    hash.update(lengthDelimiter(pathBytes.byteLength));
    hash.update(pathBytes);
    hash.update(lengthDelimiter(fileBytes.byteLength));
    hash.update(fileBytes);
  }
  return hash.digest('hex');
}
