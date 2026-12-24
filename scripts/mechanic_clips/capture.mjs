// Films the boss mechanic clips from the real offline client, one video frame
// at a time, so a slow machine makes the capture slower and never choppy.
//
//   node scripts/mechanic_clips/capture.mjs [id-substring ...]
//
// Serves this worktree's own dev client and stops it again. Writes
// <id>.<hash>.mp4, its .webp poster and <id>.sheet.jpg (review frames) into
// tmp/mechanic_clips/, and the clip's row into the manifest the guide reads.
//
// Env: CLIP_PORT (5197), CLIP_OUT (tmp/mechanic_clips), CLIP_ANGLE (metal on a
// Mac; swiftshader works anywhere but is slow), CLIP_PRESET (4).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import ffmpegPath from 'ffmpeg-static';
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';
import { BROWSER_PATH } from '../browser_path.mjs';
import { enterOfflineGame } from '../enter_offline_game.mjs';

const PORT = Number(process.env.CLIP_PORT ?? 5197);
const OUT = process.env.CLIP_OUT ?? path.join('tmp', 'mechanic_clips');
const ANGLE = process.env.CLIP_ANGLE ?? (process.platform === 'darwin' ? 'metal' : 'swiftshader');
const PRESET = Number(process.env.CLIP_PRESET ?? 4);
const FPS = 30;
// Drawn at twice the clip size and scaled down, which is the antialiasing.
const DRAWN = { width: 1280, height: 720 };
const CLIP = { width: 640, height: 360 };
/** Kilobits per second for a clip that stays under 1 MB, players may be on mobile data. */
const rateFor = (seconds) => Math.min(1000, Math.floor(7400 / seconds));
const DIRECTOR = '/scripts/mechanic_clips/page.ts';
const wanted = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const ffmpeg = (...args) => execFileSync(ffmpegPath, ['-y', '-loglevel', 'error', ...args]);

/** This worktree's dev client. Not watching files: an edit must not reload a take. */
async function serve() {
  const server = await createServer({
    logLevel: 'error',
    server: { port: PORT, strictPort: true, hmr: false, watch: null },
  });
  await server.listen();
  return server;
}

/** Runs before any page script: a clock and a frame loop the capture can hold. */
function installHold(preset) {
  localStorage.setItem(
    'woc_settings',
    JSON.stringify({ graphicsPreset: preset, brightness: 1.25 }),
  );
  const clock = { held: false, now: 0, random: 1 };
  window.__clipClock = clock;
  const realNow = performance.now.bind(performance);
  performance.now = () => (clock.held ? clock.now : realNow());
  const realRaf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => (clock.held ? 0 : realRaf((t) => clock.held || cb(t)));
  const realRandom = Math.random;
  Math.random = () => {
    if (!clock.held) return realRandom();
    clock.random = (clock.random + 0x6d2b79f5) | 0;
    const state = clock.random;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const call = (page, name, ...args) =>
  page.evaluate(
    async (url, fn, params) => (await import(url))[fn](...params),
    DIRECTOR,
    name,
    args,
  );

async function newGame(browser) {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  await page.evaluateOnNewDocument(installHold, PRESET);
  let booted = false;
  // On a busy machine the first load can stall before the class cards appear.
  for (let tries = 1; !booted; tries++) {
    try {
      await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'load', timeout: 180000 });
      booted = await enterOfflineGame(page, {
        charName: 'Tank',
        gameBootTimeoutMs: 180000,
        selectorTimeoutMs: 60000,
        settleMs: 3000,
      });
      if (!booted) break;
    } catch (error) {
      if (tries === 3) throw error;
      console.log(`start ${tries} stalled, loading again: ${error.message}`);
    }
  }
  if (!booted) throw new Error('the offline world did not boot');
  return page;
}

/** Give the opening frame real time to load, and until the whole cast is drawn. */
async function settle(page) {
  for (let i = 0; i < 200; i++) {
    const ready = await call(page, 'idle');
    if (ready && i >= 25) return;
    await sleep(60);
  }
  throw new Error('someone in the scene never got drawn');
}

async function film(page, clip) {
  const started = Date.now();
  const count = Math.round(clip.seconds * FPS);
  await call(page, 'open', clip.id);
  await settle(page);
  for (let i = 0; i < count; i++) await call(page, 'frame', false);
  await call(page, 'open', clip.id);
  await settle(page);

  const base = path.join(OUT, clip.id.replaceAll('/', '_'));
  const frames = `${base}.frames`;
  fs.rmSync(frames, { recursive: true, force: true });
  fs.mkdirSync(frames, { recursive: true });
  const at = (i) => path.join(frames, `${String(i).padStart(4, '0')}.jpg`);
  for (let i = 0; i < count; i++) {
    const picture = await call(page, 'frame', true);
    fs.writeFileSync(at(i), Buffer.from(picture.slice(picture.indexOf(',') + 1), 'base64'));
  }
  const { problem, behaviour } = await call(page, 'verdict');
  const input = ['-framerate', String(FPS), '-i', path.join(frames, '%04d.jpg')];
  const scale = `scale=${CLIP.width}:${CLIP.height}:flags=lanczos`;
  ffmpeg(
    ...input,
    ...['-vf', scale, '-c:v', 'libx264', '-preset', 'slow', '-pix_fmt', 'yuv420p'],
    ...[
      '-crf',
      '23',
      '-maxrate',
      `${rateFor(clip.seconds)}k`,
      '-bufsize',
      `${rateFor(clip.seconds)}k`,
      '-movflags',
      '+faststart',
      `${base}.mp4`,
    ],
  );
  ffmpeg('-i', at(Math.round(clip.posterAt * FPS)), '-vf', scale, '-quality', '80', `${base}.webp`);
  ffmpeg(...input, '-vf', 'fps=2,scale=480:-1,tile=4x5', '-frames:v', '1', `${base}.sheet.jpg`);
  fs.rmSync(frames, { recursive: true, force: true });
  const mb = (fs.statSync(`${base}.mp4`).size / 1e6).toFixed(2);
  const took = ((Date.now() - started) / 1000).toFixed(0);
  console.log(`${problem ? 'BROKEN' : 'ok'} ${clip.id} ${mb} MB, ${took} s`);
  if (problem) {
    console.log(`  ${problem}`);
    return null;
  }
  return { id: clip.id, file: hashName(base), behaviour };
}

/** Content-hashed names, so a refilmed clip can be cached forever. */
function hashName(base) {
  const stem = path.basename(base);
  const hash = createHash('sha256')
    .update(fs.readFileSync(`${base}.mp4`))
    .digest('hex');
  for (const old of fs.readdirSync(OUT)) {
    if (new RegExp(`^${stem}\\.[0-9a-f]{8}\\.(mp4|webp)$`).test(old))
      fs.rmSync(path.join(OUT, old));
  }
  const file = `${stem}.${hash.slice(0, 8)}`;
  for (const ext of ['mp4', 'webp'])
    fs.renameSync(`${base}.${ext}`, path.join(OUT, `${file}.${ext}`));
  return file;
}

/** A refilmed clip is unpublished until its new file is uploaded. */
async function saveManifest(rows) {
  const load = (name) => vite.ssrLoadModule(`/scripts/mechanic_clips/${name}.ts`);
  const [{ sceneFor }, { looksFingerprint }, { saveRows }] = [
    await load('scenarios/index'),
    await load('looks'),
    await load('manifest_file'),
  ];
  const { MECHANIC_CLIPS } = await vite.ssrLoadModule(
    '/src/ui/boss_journal/mechanic_clip_manifest.ts',
  );
  const changed = {};
  for (const { id, file, behaviour } of rows) {
    const same = MECHANIC_CLIPS[id]?.file === file && MECHANIC_CLIPS[id].status === 'published';
    const looks = looksFingerprint(sceneFor(id).scenario);
    changed[id] = { file, behaviour, looks, status: same ? 'published' : 'filmed' };
  }
  saveRows(changed);
}

fs.mkdirSync(OUT, { recursive: true });
const began = Date.now();
const vite = await serve();
let browser;
let ok = true;
const filmed = [];
try {
  browser = await puppeteer.launch({
    executablePath: BROWSER_PATH,
    headless: 'new',
    args: [`--use-angle=${ANGLE}`, '--ignore-gpu-blocklist', '--mute-audio'],
    defaultViewport: DRAWN,
    protocolTimeout: 240000,
  });
  const page = await newGame(browser);
  console.log(`game up after ${((Date.now() - began) / 1000).toFixed(0)} s`);
  const all = await call(page, 'scenarios');
  const chosen = all.filter((c) => !wanted.length || wanted.some((w) => c.id.includes(w)));
  if (!chosen.length) throw new Error(`no clip matches ${wanted.join(', ')}`);
  for (const clip of chosen) {
    try {
      const row = await film(page, clip);
      if (row) filmed.push(row);
      else ok = false;
    } catch (error) {
      ok = false;
      console.log(`FAILED ${clip.id}: ${error.message}`);
    }
  }
  await saveManifest(filmed);
} finally {
  await browser?.close();
  await vite.close();
}
process.exit(ok ? 0 : 1);
