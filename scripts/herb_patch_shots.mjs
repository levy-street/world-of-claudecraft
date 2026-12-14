// Captures of the herb patches in the offline dev client, driven through window.__game:
// each herb beside a player, one patch per zone on its meadow, and a whole picking run
// (the kneel, the sickle, the pluck and the picked patch only the picker sees).
//   npx vite --port 5207
//   GAME_URL=http://localhost:5207 SHOTS_DIR=tmp/herb GPU=1 node scripts/herb_patch_shots.mjs
// GRAPHICS_PRESET picks the preset, ONLY a comma list of shot names, CLASS the picker.
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
import { BROWSER_PATH } from './browser_path.mjs';
import { enterOfflineGame } from './enter_offline_game.mjs';

const URL = process.env.GAME_URL ?? 'http://localhost:5207';
const OUT = process.env.SHOTS_DIR ?? 'tmp/herb';
const PRESET = Number(process.env.GRAPHICS_PRESET ?? 2);
const ONLY = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null;
const want = (name) => !ONLY || ONLY.has(name);
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: BROWSER_PATH,
  headless: 'new',
  protocolTimeout: 600000,
  args: [
    '--window-size=1600,900',
    ...(process.env.GPU === '1'
      ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']
      : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
  ],
  defaultViewport: { width: 1600, height: 900 },
});
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR:', e.message));
await page.evaluateOnNewDocument(`
  { const real = Date.now.bind(Date); const c = 45 * 60000; const t0 = real(); const noon = Math.floor(t0 / c) * c + c * ${process.env.PHASE ?? 0.45}; Date.now = () => noon + (real() - t0) / 4; }
  try { localStorage.setItem('woc_settings', JSON.stringify({ graphicsPreset: ${PRESET}, graphicsDefaultApplied: true })); } catch {}
`);
await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 300000 });
// A cold dev server can still be loading the client when the hidden offline hook is
// clicked, and that click is lost: keep clicking until the class picker opens.
for (let i = 0; i < 400; i++) {
  const open = await page
    .evaluate(() => {
      const card = document.querySelector('#offline-select .mini-class');
      if (card && card.getBoundingClientRect().width > 0) return true;
      document.querySelector('#btn-offline')?.click();
      return false;
    })
    .catch(() => false);
  if (open) break;
  await sleep(1000);
}
const booted = await enterOfflineGame(page, {
  charName: 'Herbwise',
  charClass: process.env.CLASS ?? 'hunter',
  gameBootTimeoutMs: 400000,
  selectorTimeoutMs: 200000,
});
if (!booted) throw new Error('offline world did not boot');
const loaded = () =>
  page.waitForFunction(
    () => {
      const el = document.querySelector('#loading-screen');
      if (!el) return true;
      const style = getComputedStyle(el);
      return style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0';
    },
    { timeout: 500000, polling: 500 },
  );
await loaded();
await sleep(5000);

/** Stand `dist` yards from a site's herb, looking at it (`side` yards off the line). */
const visit = (zoneId, index, tier, dist, side = 0.8) =>
  page.evaluate(
    async (zone, i, t, d, sd) => {
      const { groundHeight } = await import('/src/sim/world.ts');
      const { lineOfSightClear } = await import('/src/sim/colliders.ts');
      const { sim } = window.__game;
      const site = sim.woodTrees.sites.filter(
        (s) => s.row.zoneId === zone && s.row.type === 'herb',
      )[i];
      if (!site) return null;
      sim.woodTrees.hold(site.row.id, 0, t);
      for (const e of sim.entities.values()) {
        if (e.kind !== 'mob') continue;
        e.dead = true;
        e.hp = 0;
        e.respawnTimer = 99999;
      }
      const at = sim.gatherNodes.find((n) => n.id === site.row.id).pos;
      const p = sim.player;
      // Face the herb from the low side: the bearing whose far point sits lowest with
      // a clear sight line.
      let facing = 0;
      let lowest = Number.POSITIVE_INFINITY;
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const far = { x: at.x - Math.sin(a) * (d + 8), z: at.z - Math.cos(a) * (d + 8) };
        if (!lineOfSightClear(sim.cfg.seed, far, at)) continue;
        const y = groundHeight(far.x, far.z, sim.cfg.seed);
        if (y < lowest) {
          lowest = y;
          facing = a;
        }
      }
      p.pos.x = at.x - Math.sin(facing) * d + Math.cos(facing) * sd;
      p.pos.z = at.z - Math.cos(facing) * d - Math.sin(facing) * sd;
      p.pos.y = groundHeight(p.pos.x, p.pos.z, sim.cfg.seed);
      p.prevPos = { ...p.pos };
      p.facing = facing;
      window.__shotYaw = facing;
      p.hp = p.maxHp;
      p.level = Math.max(p.level, 20);
      return { id: site.row.id, x: at.x, z: at.z };
    },
    zoneId,
    index,
    tier,
    dist,
    side,
  );
const settle = async () => {
  await sleep(2500);
  await loaded();
  await sleep(4000);
};
const look = (dist, pitch, yaw = 0) =>
  page.evaluate(
    (d, pt, yw) => {
      const input = window.__game.input;
      if (!input) return;
      input.camDist = d;
      input.camPitch = pt;
      input.camYaw = (window.__shotYaw ?? 0) + yw;
    },
    dist,
    pitch,
    yaw,
  );
const shot = async (name) => {
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log('shot', name);
};

for (const [name, zone, tier] of [
  ['sheenleaf', 'eastbrook_vale', 1],
  ['goldleaf', 'mirefen_marsh', 2],
  ['sunpetal', 'willowfen', 3],
]) {
  if (!want(name)) continue;
  const at = await visit(zone, 3, tier, 2.4);
  await settle();
  await look(4.2, 0.22, 0.45);
  await sleep(1200);
  console.log(name, JSON.stringify(at));
  await shot(name);
  await visit(zone, 3, tier, 12);
  await look(8, 0.24, 0);
  await sleep(1500);
  await shot(`${name}_far`);
}

const ZONES = [
  'eastbrook_vale',
  'farshore_isle',
  'mirefen_marsh',
  'thornpeak_heights',
  'veiled_hollow',
  'drakelands',
  'frostveil',
  'amberfall',
  'willowfen',
  'nightbloom',
  'wraithwood',
  'palmreach',
  'evergarden',
  'galecrest',
];
if (want('zones')) {
  for (const zone of ZONES.filter(
    (z) => !process.env.ZONE || process.env.ZONE.split(',').includes(z),
  )) {
    await visit(zone, 5, zone === 'eastbrook_vale' || zone === 'farshore_isle' ? 1 : 3, 9);
    await settle();
    await look(8, 0.28, 0);
    await sleep(1500);
    await shot(`zone_${zone}`);
  }
}

// One whole picking run: the kneel, the sickle, the pluck and the picked patch, as the
// picker sees it.
if (want('pick')) {
  const at = await visit('eastbrook_vale', 2, 1, 1.5, 0.3);
  await settle();
  await look(4.8, 0.26, 1.5);
  await page.evaluate((id) => {
    const { sim } = window.__game;
    sim.addItem('gathering_sickle', 1);
    sim.player.inCombat = false;
    sim.harvestNode(id);
  }, at.id);
  console.log(
    'after harvest',
    await page.evaluate((id) => {
      const { sim } = window.__game;
      const node = sim.gatherNodes.find((n) => n.id === id);
      const p = sim.player;
      return JSON.stringify({
        casting: p.castingAbility,
        node: p.gatherCastNodeId,
        ready: sim.nodeHarvestableByMe(id),
        dist: node && Math.hypot(node.pos.x - p.pos.x, node.pos.z - p.pos.z),
        tier: node?.tier,
      });
    }, at.id),
  );
  for (let i = 0; i < 14; i++) {
    await sleep(160);
    await shot(`pick_${String(i).padStart(2, '0')}`);
  }
  await sleep(2500);
  await shot('pick_picked');
}

// A video: each herb up close, then one whole picking run. Recorded inside
// the page off the game canvas (MediaRecorder at 30 fps), so the HUD is not in it;
// the bundled ffmpeg joins the scenes into one MP4.
if (want('video')) {
  const { execFileSync } = await import('node:child_process');
  const ffmpeg = (await import('ffmpeg-static')).default;
  const dir = `${OUT}/video_scenes`;
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const record = (id, ms, mine) =>
    page.evaluate(
      async (nodeId, length, doMine) => {
        const canvas = [...document.querySelectorAll('canvas')].sort(
          (a, b) => b.width * b.height - a.width * a.height,
        )[0];
        const rec = new MediaRecorder(canvas.captureStream(30), {
          mimeType: 'video/webm;codecs=vp9',
          videoBitsPerSecond: 12_000_000,
        });
        const chunks = [];
        rec.ondataavailable = (e) => chunks.push(e.data);
        const done = new Promise((r) => {
          rec.onstop = r;
        });
        const wait = (t) => new Promise((r) => setTimeout(r, t));
        rec.start(250);
        await wait(700);
        if (doMine) window.__game.sim.harvestNode(nodeId);
        await wait(length);
        rec.stop();
        await done;
        const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer());
        let bin = '';
        for (let i = 0; i < bytes.length; i += 0x8000)
          bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        return btoa(bin);
      },
      id,
      ms,
      mine,
    );
  const parts = [];
  const scenes = [
    ['sheenleaf', 'eastbrook_vale', 3, 1, false],
    ['goldleaf', 'mirefen_marsh', 3, 2, false],
    ['sunpetal', 'willowfen', 3, 3, false],
    ['pick', 'eastbrook_vale', 2, 1, true],
    ['pick_sunpetal', 'willowfen', 4, 3, true],
  ];
  for (const [name, zone, index, tier, mine] of scenes) {
    const at = mine
      ? await visit(zone, index, tier, 1.5, 0.3)
      : await visit(zone, index, tier, 2.4);
    await settle();
    await look(mine ? 4.8 : 4.6, mine ? 0.26 : 0.22, mine ? 1.5 : 0.45);
    await page.evaluate(() => {
      const { sim } = window.__game;
      sim.addItem('silverleaf_sickle', 1);
      [...sim.players.values()][0].gatheringProficiency.herbalism = 100;
      sim.player.inCombat = false;
    });
    await sleep(1200);
    const webm = await record(at.id, mine ? 5600 : 7000, mine);
    const part = `${dir}/${name}.webm`;
    fs.writeFileSync(part, Buffer.from(webm, 'base64'));
    parts.push(part);
    console.log('scene', name, fs.statSync(part).size, 'bytes');
  }
  const outFile = process.env.VIDEO ?? `${OUT}/herb_patches.mp4`;
  const inputs = parts.flatMap((p) => ['-i', p]);
  const join = `${parts.map((_, i) => `[${i}:v]fps=30,scale=1600:-2,setsar=1[v${i}]`).join(';')};${parts.map((_, i) => `[v${i}]`).join('')}concat=n=${parts.length}:v=1:a=0[out]`;
  execFileSync(
    ffmpeg,
    [
      '-y',
      ...inputs,
      '-filter_complex',
      join,
      '-map',
      '[out]',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-crf',
      '19',
      '-movflags',
      '+faststart',
      outFile,
    ],
    { stdio: 'inherit' },
  );
  console.log('video', outFile);
}

await browser.close();
