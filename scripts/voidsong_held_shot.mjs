// Run from the repo root against a local Vite dev server.
//   node scripts/voidsong_held_shot.mjs after desktop
//   node scripts/voidsong_held_shot.mjs after mobile
// For the comparison run the same commands with "before" against a dev server
// with voidsong_dirk mapped to hammer_epic_spring_verdant_ivory (the temporary
// healer mace). Set GAME_URL to override either localhost port, e.g.
//   GAME_URL=http://127.0.0.1:5180 node scripts/voidsong_held_shot.mjs before mobile
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { BROWSER_PATH } from './browser_path.mjs';
import { enterOfflineGame } from './enter_offline_game.mjs';

if (
  !['before', 'after'].includes(process.argv[2]) ||
  !['mobile', 'desktop'].includes(process.argv[3])
)
  throw new Error('Expected before|after and desktop|mobile');
const out = 'docs/screenshots/voidsong/model';
mkdirSync(out, { recursive: true });
const before = process.argv[2] === 'before';
const isMobile = process.argv[3] === 'mobile';
const width = isMobile ? 896 : 1536,
  height = isMobile ? 414 : 864;
const browser = await puppeteer.launch({
  executablePath: BROWSER_PATH,
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  defaultViewport: { width, height, hasTouch: isMobile, isMobile, deviceScaleFactor: 1 },
});
const page = await browser.newPage();
const prefix = `${out}/${before ? 'before' : 'after'}${isMobile ? '-mobile-low' : '-desktop-ultra'}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const variant = before ? 'hammer_epic_spring_verdant_ivory' : 'hammer_legendary_voidsong';
try {
  page.on('pageerror', (e) => console.log('error', e.message));
  page.on('response', (r) => {
    if (r.url().includes(variant) || r.status() >= 400)
      console.log(r.status(), r.url().slice(0, 120));
  });
  if (isMobile)
    await page.setUserAgent(
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36',
    );
  await page.evaluateOnNewDocument(
    (low) =>
      localStorage.setItem(
        'woc_settings',
        JSON.stringify({ graphicsPreset: low ? 1 : 4, graphicsDefaultApplied: true }),
      ),
    isMobile,
  );
  await page.goto(
    process.env.GAME_URL || (before ? 'http://127.0.0.1:5180/' : 'http://127.0.0.1:5173/'),
    { waitUntil: 'domcontentloaded', timeout: 240000 },
  );
  if (
    !(await enterOfflineGame(page, {
      charClass: 'priest',
      charName: 'Serene',
      gameBootTimeoutMs: 240000,
      selectorTimeoutMs: 90000,
      dismissMobilePreflight: isMobile,
    }))
  )
    throw new Error('Offline world failed to boot');
  await page.waitForFunction(
    () => getComputedStyle(document.querySelector('#loading-screen')).display === 'none',
    { timeout: 180000 },
  );
  await page.evaluate(async () => {
    (await import('/src/render/day_night_clock.ts')).setDayNightPhaseOverride(0.5);
  });
  const [mainhand, preset] = await page.evaluate(() => {
    document.querySelector('.tut-skip')?.click();
    document.querySelector('.gpu-notice-dismiss')?.click();
    const { sim } = window.__game;
    sim.cfg.dayNightNowMs = () => 1350000;
    sim.player.weaponStowed = false;
    sim.setPlayerLevel(20);
    sim.addItem('voidsong_dirk', 1);
    sim.equipItem('voidsong_dirk');
    sim.player.facing = sim.player.prevFacing = 0.4;
    return [sim.equipment.mainhand, JSON.parse(localStorage.woc_settings).graphicsPreset];
  });
  if (mainhand !== 'voidsong_dirk' || preset !== (isMobile ? 1 : 4))
    throw new Error('Wrong main hand or graphics preset');
  await page.addStyleTag({
    content:
      'body>*:not(canvas):not(:has(canvas)), #ui, #banner, #tutorial-greeting, #gpu-notice, #talking-head { display:none!important }',
  });
  await sleep(4000);
  const meshes = await page.evaluate(() => {
    const { sim, renderer: r } = window.__game,
      p = sim.player;
    const root = r.views.get(p.id).visual.root;
    const nodes = [];
    root.traverse((n) => {
      if (n.isMesh && n.visible && n.userData.weaponMesh) nodes.push(n.name);
    });
    return nodes;
  });
  console.log(meshes);
  if (!meshes.some((n) => (before ? n.includes(variant) : n === 'Amethyst')))
    throw new Error('Missing equipped model');

  await page.evaluate(
    ({ yaw, dist, h }) => {
      const { sim, renderer: r } = window.__game,
        p = sim.player;
      const target = r.camera.position.clone().set(p.pos.x, p.pos.y + h, p.pos.z);
      target.x += Math.sin(p.facing) * 0.23;
      target.z += Math.cos(p.facing) * 0.23;
      const pos = target.clone();
      pos.x += Math.sin(p.facing + yaw) * dist;
      pos.y += 0.43;
      pos.z += Math.cos(p.facing + yaw) * dist;
      r.editorCam = { pos, target };
    },
    { yaw: -1.22, dist: 2.8, h: 1.29 },
  );
  await sleep(2000);
  await page.screenshot({ path: `${prefix}-held.png` });
} finally {
  await browser.close();
}
