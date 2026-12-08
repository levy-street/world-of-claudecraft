// Captures of the schools of fish: in the water (lake and coast, each prized
// catch), the hover tooltip, the minimap and zone map marks and a live cast.
// Offline dev client, driven through window.__game.
//   npx vite --port 5199
//   GAME_URL=http://localhost:5199 SHOTS_DIR=tmp/fish GPU=1 node scripts/fishing_school_shots.mjs
// GRAPHICS_PRESET picks the preset, ONLY a comma list of shot names, MOBILE=1 a
// phone viewport.
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
import { BROWSER_PATH } from './browser_path.mjs';
import { enterOfflineGame } from './enter_offline_game.mjs';

const URL = process.env.GAME_URL ?? 'http://localhost:5199';
const OUT = process.env.SHOTS_DIR ?? 'tmp/fish';
const PRESET = Number(process.env.GRAPHICS_PRESET ?? 1);
const ONLY = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null;
const MOBILE = process.env.MOBILE === '1';
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const want = (name) => !ONLY || ONLY.has(name);
const view = MOBILE
  ? { width: 844, height: 390, isMobile: true, hasTouch: true }
  : { width: 1600, height: 900 };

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
  defaultViewport: view,
});
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR:', e.message));
await page.evaluateOnNewDocument(`
  try { localStorage.setItem('woc_settings', JSON.stringify({ graphicsPreset: ${PRESET}, graphicsDefaultApplied: true })); } catch {}
`);
await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 300000 });
const booted = await enterOfflineGame(page, {
  charName: 'Angler',
  gameBootTimeoutMs: 400000,
  selectorTimeoutMs: 200000,
});
if (!booted) throw new Error('offline world did not boot');
/** A long teleport streams its zone behind the loading screen again. */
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
await sleep(4000);
await sleep(1500);
// Fixed spots and the dry ground to look at them from.
const SITES = [
  {
    id: 'eastbrook_vale_lake_1',
    zoneId: 'eastbrook_vale',
    kind: 'lake',
    x: -98,
    z: 70,
    stand: {
      x: -93.2,
      z: 68.7,
    },
  },
  {
    id: 'eastbrook_vale_coast_1',
    zoneId: 'eastbrook_vale',
    kind: 'coast',
    x: 22,
    z: -158,
    stand: {
      x: 28.5,
      z: -146.7,
    },
  },
  {
    id: 'galecrest_coast_1',
    zoneId: 'galecrest',
    kind: 'coast',
    x: 450,
    z: 386,
    stand: {
      x: 455,
      z: 377.3,
    },
  },
  {
    id: 'frostveil_lake_1',
    zoneId: 'frostveil',
    kind: 'lake',
    x: 50,
    z: 1638,
    stand: {
      x: 47.5,
      z: 1633.7,
    },
  },
  {
    id: 'mirefen_marsh_lake_1',
    zoneId: 'mirefen_marsh',
    kind: 'lake',
    x: 50,
    z: 362,
    stand: {
      x: 48.4,
      z: 356.2,
    },
  },
];
const run = (body) => page.evaluate(`(async () => { ${body} })()`);
await run(`
  window.__sites = ${JSON.stringify(SITES)};
  const g = window.__game; g.sim.setPlayerLevel(20);
`);
await page.evaluate(() => {
  const chat = document.querySelector('#chat-input');
  if (!chat) return;
  chat.value = '/daynight day';
  chat.dispatchEvent(new Event('input', { bubbles: true }));
  chat.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
});

/** Put a school at a surveyed site and stand the player on its stand. */
async function go(siteId, prized, { pitch = 0.5, dist = 8, back = 0, rich = false } = {}) {
  await run(`
    const g = window.__game, sim = g.sim, p = sim.player;
    const s = window.__sites.find((x) => x.id === '${siteId}');
    for (const c of [...sim.fishingSchoolState.schools.values()])
      if (Math.hypot(c.x - s.x, c.z - s.z) < 60) sim.fishingSchoolState.schools.delete(c.id);
    window.__school = sim.fishingSchoolState.add(s, '${prized}', sim.tickCount + 36000, { rich: ${rich}, regular: 20, prized: 5 });
    const yaw = Math.atan2(s.x - s.stand.x, s.z - s.stand.z);
    const x = s.stand.x - Math.sin(yaw) * ${back}, z = s.stand.z - Math.cos(yaw) * ${back};
    const pos = sim.groundPos(x, z);
    p.pos = { ...pos }; p.prevPos = { ...pos };
    p.facing = yaw; p.prevFacing = yaw; p.vx = p.vy = p.vz = 0; p.hp = p.maxHp;
    g.input.camYaw = g.renderer.camYaw = yaw;
    g.input.camPitch = g.renderer.camPitch = ${pitch};
    g.input.camDist = g.renderer.camDist = ${dist};
  `);
  await sleep(2500);
  await loaded();
  await sleep(4000);
  await loaded();
  await sleep(Number(process.env.SETTLE ?? 5000));
  await loaded();
}
const shot = async (name, clip) => {
  await run(
    `for (const b of document.querySelectorAll("button")) if (/^got it$/i.test(b.textContent.trim()) && b.offsetParent) b.click();`,
  );
  await sleep(150);
  await page.screenshot({ path: `${OUT}/${name}.png`, ...(clip ? { clip } : {}) });
  console.log('shot', name);
};
const at = () =>
  run(`
    const g = window.__game, c = g.renderer.camera, s = window.__school;
    const v = new (c.position.constructor)(s.x, -4.3, s.z).project(c);
    return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight };
  `);
/** A burst, so at least one frame has fish in the air. */
async function burst(name, n = 4) {
  for (let i = 1; i <= n; i++) {
    await shot(`${name}-${i}`);
    await sleep(450);
  }
}

if (want('lake')) {
  await go('eastbrook_vale_lake_1', 'raw_mirror_trout');
  await burst('lake');
}
if (want('coast')) {
  await go('galecrest_coast_1', 'raw_stillmere_salmon', { pitch: 0.5 });
  await burst('coast');
}
if (want('rich')) {
  await go('eastbrook_vale_lake_1', 'raw_mirror_trout', { rich: true });
  await burst('rich');
}
if (want('cold')) {
  await go('frostveil_lake_1', 'raw_hollowgill_sturgeon');
  await burst('cold');
}
if (want('marsh')) {
  await go('mirefen_marsh_lake_1', 'raw_deepbarb_catfish');
  await burst('marsh');
}
if (want('tip')) {
  await go('eastbrook_vale_coast_1', 'raw_stonescale_carp');
  const q = await at();
  await page.mouse.move(q.x - 20, q.y);
  await sleep(300);
  await page.mouse.move(q.x, q.y);
  await sleep(800);
  await shot('tip');
  await run(`
    const sim = window.__game.sim;
    sim.addItem('silverstream_fishing_rod', 1);
    sim.players.get(sim.playerId).gatheringProficiency.fishing = 160;
  `);
  await page.mouse.move(q.x + 4, q.y);
  await sleep(700);
  await shot('tip-allowed');
}
if (want('cast')) {
  await go('eastbrook_vale_lake_1', 'raw_mirror_trout', { dist: 7 });
  await run(`
    const sim = window.__game.sim;
    sim.addItem('silverstream_fishing_rod', 1);
    sim.useItem('silverstream_fishing_rod');
  `);
  await sleep(2500);
  await shot('cast');
  // Reel every bite for a while so the log and the ledger have something in them.
  await run(`
    const sim = window.__game.sim, p = sim.player, rod = 'silverstream_fishing_rod';
    const id = setInterval(() => {
      if (!p.castingAbility) sim.useItem(rod);
      else if (p.fishReelDeadlineTick > 0) sim.useItem(rod);
    }, 120);
    await new Promise((r) => setTimeout(r, 45000));
    clearInterval(id);
  `);
  await shot('cast-log');
  console.log('shares', await run('return JSON.stringify(window.__game.sim.fishedOutSchools)'));
}
if (want('trophy')) {
  await go('eastbrook_vale_lake_1', 'raw_mirror_trout');
  await run(`
    const sim = window.__game.sim, p = sim.player, rod = 'silverstream_fishing_rod';
    sim.addItem(rod, 1);
    sim.fishingSchoolState.rollTrophy = () => 'diamond_stillmere_salmon';
    for (let i = 0; i < 400 && sim.countItem('diamond_stillmere_salmon') === 0; i++) {
      if (!p.castingAbility || p.fishReelDeadlineTick > 0) sim.useItem(rod);
      await new Promise((r) => setTimeout(r, 120));
    }
    await new Promise((r) => setTimeout(r, 1200));
  `);
  await shot('trophy-catch');
  console.log(
    'trophy',
    await run(`
    const sim = window.__game.sim, m = sim.players.get(sim.playerId);
    return JSON.stringify([sim.countItem('diamond_stillmere_salmon'), m.deedsEarned.has('col_fifteen_thousand_casts'), m.renown]);
  `),
  );
  await run(`
    const g = window.__game;
    for (const id of ['topaz_river_perch', 'opal_mirror_trout', 'amethyst_deepbarb_catfish', 'jade_marsh_pike', 'emerald_bog_eel', 'ruby_hollowgill_sturgeon', 'sapphire_frostgill_trout', 'garnet_slatefin_carp']) g.sim.addItem(id, 1);
    const open = g.hud.toggleReliquary ?? g.hud.openReliquary;
    open?.call(g.hud);
  `);
  await sleep(2500);
  for (const label of ['Professions', "The Angler's Jewels"]) {
    const ok = await page.evaluate((text) => {
      const els = [
        ...document.querySelectorAll(
          'button, [role=button], [role=tab], [data-page], [data-page-id]',
        ),
      ].filter(
        (e) => e.offsetParent && e.textContent.includes(text) && e.closest('[id*=reliquary]'),
      );
      els.sort((a, b) => a.textContent.length - b.textContent.length);
      els[0]?.click();
      return els.length;
    }, label);
    console.log('click', label, ok);
    await sleep(1500);
  }
  await shot('trophy-reliquary');
}
if (want('map')) {
  await go('eastbrook_vale_lake_1', 'raw_mirror_trout');
  const mm = await run(`
    const r = (document.querySelector('#minimap-wrap') ?? document.querySelector('#minimap')).getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  `);
  await shot('minimap', mm);
  await run(`const h = window.__game.hud; (h.toggleMap ?? h.openMap).call(h);`);
  await sleep(4000);
  await shot('map');
}
await browser.close();
