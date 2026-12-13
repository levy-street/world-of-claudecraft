// Captures of the tree nodes in the offline dev client, driven through window.__game:
// each wood beside a player, one tree per zone among its natural neighbours, the hover
// tooltip and the zone map.
//   npx vite --port 5207
//   GAME_URL=http://localhost:5207 SHOTS_DIR=tmp/wood GPU=1 node scripts/wood_tree_shots.mjs
// GRAPHICS_PRESET picks the preset, ONLY a comma list of shot names.
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
import { BROWSER_PATH } from './browser_path.mjs';
import { enterOfflineGame } from './enter_offline_game.mjs';

const URL = process.env.GAME_URL ?? 'http://localhost:5207';
const OUT = process.env.SHOTS_DIR ?? 'tmp/wood';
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
const booted = await enterOfflineGame(page, {
  charName: 'Logger',
  charClass: process.env.CLASS ?? 'warrior',
  gameBootTimeoutMs: 400000,
  selectorTimeoutMs: Number(process.env.SELECTOR_TIMEOUT_MS ?? 200000),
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

/** Stand `dist` yards from a site's tree, looking at it. Returns false with no site. */
const visit = (zoneId, index, tier, dist) =>
  page.evaluate(
    async (zone, i, t, d) => {
      const { groundHeight } = await import('/src/sim/world.ts');
      const { lineOfSightClear } = await import('/src/sim/colliders.ts');
      const { sim } = window.__game;
      const site = sim.woodTrees.sites.filter(
        (s) => s.row.zoneId === zone && s.row.type === 'wood',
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
      // Stand on a bearing the sight line is clear on, a step to the side of it.
      let facing = 0;
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        const far = { x: at.x - Math.sin(a) * (d + 8), z: at.z - Math.cos(a) * (d + 8) };
        if (!lineOfSightClear(sim.cfg.seed, far, at)) continue;
        facing = a;
        break;
      }
      p.pos.x = at.x - Math.sin(facing) * d + Math.cos(facing) * 1.5;
      p.pos.z = at.z - Math.cos(facing) * d - Math.sin(facing) * 1.5;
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
  );
const settle = async () => {
  await sleep(2500);
  await loaded();
  await sleep(4000);
  await page.evaluate(() => {
    const { sim } = window.__game;
    sim.player.hp = sim.player.maxHp;
  });
};
/** Camera behind the player, low enough to judge the tree's height against them. */
const look = (dist, pitch, yaw = 0) =>
  page.evaluate(
    (d, pt, yw) => {
      const g = window.__game;
      const input = g.input;
      if (!input) return;
      input.camDist = d;
      input.camPitch = pt;
      input.camYaw = (window.__shotYaw ?? 0) + yw;
    },
    dist,
    pitch,
    yaw,
  );
const shot = async (name, clip) => {
  await page.screenshot({ path: `${OUT}/${name}.png`, ...(clip ? { clip } : {}) });
  console.log('shot', name);
};

for (const [name, zone, tier] of [
  ['ironbark', 'eastbrook_vale', 1],
  ['ashwood', 'mirefen_marsh', 2],
  ['elderwood', 'thornpeak_heights', 3],
]) {
  if (!want(name)) continue;
  const at = await visit(zone, 3, tier, 2.6);
  await settle();
  await look(7, 0.16, 0);
  await sleep(1200);
  console.log(name, JSON.stringify(at));
  await shot(name);
  await visit(zone, 3, tier, 14);
  await look(9, 0.22, 0);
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
    await visit(zone, 5, zone === 'eastbrook_vale' || zone === 'farshore_isle' ? 1 : 3, 12);
    await settle();
    await look(10, 0.28, 0);
    await sleep(1500);
    await shot(`zone_${zone}`);
    console.log(
      await page.evaluate(() =>
        window.__game.renderer.gatherNodeMeshes
          .filter((m) => m.name.startsWith('woodTrees'))
          .map((m) => m.name + ' ' + m.count)
          .join(', '),
      ),
    );
  }
}

// One whole chop: the axe, the topple and the stump, as the player sees them.
if (want('chop')) {
  const at = await visit('eastbrook_vale', 2, 1, 2.8);
  await settle();
  await look(10, 0.2, 0.6);
  await page.evaluate((id) => {
    const { sim } = window.__game;
    sim.addItem('handaxe', 1);
    const site = sim.woodTrees.sites.find((s) => s.row.id === id);
    sim.player.pos.x =
      sim.gatherNodes.find((n) => n.id === site.row.id).pos.x - Math.sin(sim.player.facing) * 2.8;
    sim.player.pos.z =
      sim.gatherNodes.find((n) => n.id === site.row.id).pos.z - Math.cos(sim.player.facing) * 2.8;
    sim.player.inCombat = false;
    sim.harvestNode(id);
  }, at.id);
  for (let i = 0; i < 16; i++) {
    await sleep(120);
    await shot(`chop_${String(i).padStart(2, '0')}`);
  }
  await sleep(2500);
  await shot('chop_stump');
}

// A video of the whole thing: each wood chopped down in turn, the camera at the
// player's shoulder. Recorded inside the page off the game canvas (MediaRecorder at
// 30 fps; screenshots manage about 7), so the HUD is not in it. Each scene comes
// back as a WebM and the bundled ffmpeg joins them into one MP4.
if (want('video')) {
  const { execFileSync } = await import('node:child_process');
  const ffmpeg = (await import('ffmpeg-static')).default;
  const dir = `${OUT}/video_scenes`;
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const scenes = [
    ['eastbrook_vale', 2, 1],
    ['mirefen_marsh', 2, 2],
    ['thornpeak_heights', 2, 3],
  ];
  const parts = [];
  for (const [zone, index, tier] of scenes) {
    const at = await visit(zone, index, tier, 2.8);
    await settle();
    await look(7.5, 0.18, 0.75);
    await page.evaluate((id) => {
      const { sim } = window.__game;
      const meta = [...sim.players.values()][0];
      meta.gatheringProficiency.logging = 100;
      sim.addItem('ironbark_axe', 1);
      delete meta.nodeHarvestReadyAt[id];
      const site = sim.woodTrees.sites.find((s) => s.row.id === id);
      sim.player.pos.x =
        sim.gatherNodes.find((n) => n.id === site.row.id).pos.x - Math.sin(sim.player.facing) * 2.8;
      sim.player.pos.z =
        sim.gatherNodes.find((n) => n.id === site.row.id).pos.z - Math.cos(sim.player.facing) * 2.8;
      sim.player.prevPos = { ...sim.player.pos };
      sim.player.inCombat = false;
    }, at.id);
    await sleep(1500);
    const webm = await page.evaluate(async (id) => {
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
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      rec.start(250);
      await wait(900);
      window.__game.sim.harvestNode(id);
      await wait(6400);
      rec.stop();
      await done;
      const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer());
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000)
        bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(bin);
    }, at.id);
    const part = `${dir}/${zone}.webm`;
    fs.writeFileSync(part, Buffer.from(webm, 'base64'));
    parts.push(part);
    console.log('scene', zone, fs.statSync(part).size, 'bytes');
  }
  const outFile = process.env.VIDEO ?? `${OUT}/wood_chopping.mp4`;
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

if (want('tooltip')) {
  await visit('eastbrook_vale', 3, 1, 8);
  await settle();
  await look(8, 0.2, 0);
  await sleep(1500);
  const spot = await page.evaluate(() => {
    const g = window.__game;
    for (let y = 160; y < 700; y += 12)
      for (let x = 500; x < 1100; x += 12)
        if (g.renderer.picking.pickGatherNode(x, y)) return { x, y };
    return null;
  });
  console.log('tree under the cursor at', JSON.stringify(spot));
  if (spot) {
    await page.mouse.move(spot.x - 3, spot.y + 2);
    await page.mouse.move(spot.x, spot.y + 6, { steps: 5 });
    await sleep(1500);
  }
  await shot('tooltip');
}

if (want('map')) {
  await visit('frostveil', 4, 3, 10);
  await settle();
  await page.keyboard.press('m');
  await sleep(2500);
  await page.evaluate(() => {
    for (const b of document.querySelectorAll('button'))
      if (b.textContent.trim() === 'Gather' && b.getAttribute('aria-pressed') !== 'true') b.click();
  });
  await sleep(1500);
  await shot('map');
}
await browser.close();
