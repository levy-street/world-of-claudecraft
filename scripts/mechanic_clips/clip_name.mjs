// The content hash in a clip's file name. It covers the video and its poster,
// so one name always means the same bytes and can be cached forever.
import { createHash } from 'node:crypto';
import fs from 'node:fs';

/** `base` is the path without its extension. */
export function clipHash(base) {
  const hash = createHash('sha256');
  for (const ext of ['mp4', 'webp']) hash.update(fs.readFileSync(`${base}.${ext}`));
  return hash.digest('hex').slice(0, 8);
}
