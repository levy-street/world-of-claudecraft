// Uploads the filmed clips to the bucket behind updates.worldofclaudecraft.com
// and marks them published. A maintainer runs this after watching them.
//
//   node scripts/mechanic_clips/upload.mjs             show what would be uploaded
//   node scripts/mechanic_clips/upload.mjs --publish   upload, then mark them
//
// Same bucket, credentials and AWS profile as the app bundles
// (docs/ota-updates.md, "One-time setup"): OTA_S3_BUCKET, OTA_S3_ENDPOINT_URL.
// Names carry a content hash, so nothing is ever overwritten or deleted: older
// app versions keep the clips they were built with.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import { awsEndpointArgs } from '../ota/publish_bundle.mjs';
import { clipHash } from './clip_name.mjs';

const OUT = process.env.CLIP_OUT ?? path.join('tmp', 'mechanic_clips');
const PREFIX = 'mechanic-clips';
const TYPES = { mp4: 'video/mp4', webp: 'image/webp' };
const args = process.argv.slice(2);
const publish = args.includes('--publish');
const unknown = args.filter((arg) => arg !== '--publish');
if (unknown.length) throw new Error(`unknown option ${unknown.join(' ')}; only --publish exists`);
const bucket = process.env.OTA_S3_BUCKET;
if (publish && !bucket) throw new Error('set OTA_S3_BUCKET (docs/ota-updates.md)');
const endpoint = awsEndpointArgs(process.env.OTA_S3_ENDPOINT_URL);

const vite = await createServer({
  logLevel: 'error',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, watch: null, ws: false },
});
try {
  const { reportClips } = await vite.ssrLoadModule('/scripts/mechanic_clips/replay.ts');
  const { saveRows } = await vite.ssrLoadModule('/scripts/mechanic_clips/manifest_file.ts');
  const filmed = reportClips().filter((clip) => clip.row?.status === 'filmed');
  const stale = filmed.filter((clip) => clip.reasons.length);
  for (const { id, reasons } of stale) console.log(`skipped ${id}: ${reasons.join('; ')}`);
  const ready = filmed.filter((clip) => !clip.reasons.length);
  const files = ready.flatMap(({ row }) => Object.keys(TYPES).map((ext) => `${row.file}.${ext}`));
  // Look for every file first, so a half-present set uploads nothing.
  const missing = files.filter((file) => !fs.existsSync(path.join(OUT, file)));
  if (missing.length) throw new Error(`not in ${OUT}, film them again: ${missing.join(', ')}`);
  const altered = ready.filter(
    ({ row }) => clipHash(path.join(OUT, row.file)) !== row.file.split('.').pop(),
  );
  if (altered.length) {
    throw new Error(
      `changed since filming, film them again: ${altered.map((c) => c.id).join(', ')}`,
    );
  }
  for (const file of files) {
    const command = [
      ...['s3', 'cp', path.join(OUT, file), `s3://${bucket ?? 'BUCKET'}/${PREFIX}/${file}`],
      ...['--content-type', TYPES[file.split('.').pop()]],
      ...['--cache-control', 'public, max-age=31536000, immutable'],
      ...endpoint,
    ];
    if (publish) execFileSync('aws', command, { stdio: 'inherit' });
    else console.log(`would run: aws ${command.join(' ')}`);
  }
  if (publish) {
    saveRows(Object.fromEntries(ready.map((c) => [c.id, { ...c.row, status: 'published' }])));
  }
  console.log(`${ready.length} clips ${publish ? 'published; commit the manifest' : 'ready'}`);
} finally {
  await vite.close();
}
