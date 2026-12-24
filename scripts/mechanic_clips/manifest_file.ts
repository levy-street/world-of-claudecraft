// Writes the clip manifest the boss guide reads. The rows are the only part
// that changes; everything above them stays as it is in the file.

import { readFileSync, writeFileSync } from 'node:fs';
import {
  MECHANIC_CLIPS,
  type MechanicClipRow,
} from '../../src/ui/boss_journal/mechanic_clip_manifest';

export const MANIFEST = 'src/ui/boss_journal/mechanic_clip_manifest.ts';
const ROWS = 'export const MECHANIC_CLIPS';

export function withRows(source: string, clips: Readonly<Record<string, MechanicClipRow>>): string {
  const at = source.indexOf(ROWS);
  if (at < 0) throw new Error(`${MANIFEST} has no rows`);
  const rows = Object.keys(clips)
    .sort()
    .map((id) => {
      const { file, behaviour, looks, status } = clips[id];
      return `  '${id}': {\n    file: '${file}',\n    behaviour: '${behaviour}',\n    looks: '${looks}',\n    status: '${status}',\n  },\n`;
    });
  return `${source.slice(0, at)}${ROWS}: Readonly<Record<string, MechanicClipRow>> = {\n${rows.join('')}};\n`;
}

/** Replace the given rows and keep the others. */
export function saveRows(changed: Readonly<Record<string, MechanicClipRow>>): void {
  const source = readFileSync(MANIFEST, 'utf8');
  writeFileSync(MANIFEST, withRows(source, { ...MECHANIC_CLIPS, ...changed }));
}
