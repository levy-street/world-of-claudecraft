// Lists the mechanic clips that no longer show the game. No graphics needed.
//
//   node scripts/mechanic_clips/report.mjs          list them
//   node scripts/mechanic_clips/report.mjs --hide   and hide them from the guide
//
// Exits 0 either way: an outdated clip is hidden and refilmed, never a blocker.
import { createServer } from 'vite';

const hide = process.argv.includes('--hide');
const vite = await createServer({
  logLevel: 'error',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, watch: null, ws: false },
});
try {
  const { reportClips } = await vite.ssrLoadModule('/scripts/mechanic_clips/replay.ts');
  const { saveRows } = await vite.ssrLoadModule('/scripts/mechanic_clips/manifest_file.ts');
  const clips = reportClips();
  const stale = clips.filter((clip) => clip.reasons.length);
  for (const { id, reasons } of stale) console.log(`outdated ${id}: ${reasons.join('; ')}`);
  console.log(`${clips.length - stale.length} of ${clips.length} clips are current`);
  if (stale.length) {
    const names = stale.map((clip) => clip.id).join(' ');
    console.log(`refilm: node scripts/mechanic_clips/capture.mjs ${names}`);
  }
  if (hide) {
    const rows = stale.filter((clip) => clip.row);
    saveRows(Object.fromEntries(rows.map((c) => [c.id, { ...c.row, status: 'outdated' }])));
    console.log(`${rows.length} hidden from the guide`);
  }
} finally {
  await vite.close();
}
