// Captures of the Master Baiter Invitational in the offline dev client, driven
// through window.__game: a tournament pool with the three tournament fish
// leaping, its tooltip, a run of catches in the chat log, and the K window's
// Fishing Tournament tab during a practice heat.
//   npx vite --port 5199
//   GAME_URL=http://localhost:5199 SHOTS_DIR=tmp/tourney GPU=1 node scripts/fishing_tournament_shots.mjs
// ONLY takes a comma list of shot names; MOBILE=1 a phone viewport.
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
import { BROWSER_PATH } from './browser_path.mjs';
import { enterOfflineGame } from './enter_offline_game.mjs';

const URL = process.env.GAME_URL ?? 'http://localhost:5199';
const OUT = process.env.SHOTS_DIR ?? 'tmp/tourney';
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
});
const page = await browser.newPage();
await page.setViewport(view);
await page.evaluateOnNewDocument(`
  try { localStorage.setItem('woc_settings', JSON.stringify({ graphicsPreset: 1, graphicsDefaultApplied: true })); } catch {}
`);
await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 300000 });
const booted = await enterOfflineGame(page, {
  charName: 'Angler',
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
const run = (body) => page.evaluate(`(async () => { ${body} })()`);
// Daylight, so colours read the same in every capture.
await page.evaluate(() => {
  const chat = document.querySelector('#chat-input');
  if (!chat) return;
  chat.value = '/daynight day';
  chat.dispatchEvent(new Event('input', { bubbles: true }));
  chat.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
});
const shot = async (name) => {
  await run(
    `for (const b of document.querySelectorAll("button")) if (/^got it$/i.test(b.textContent.trim()) && b.offsetParent) b.click();`,
  );
  await sleep(150);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log('shot', name);
};

// A practice heat, a Catch Basket, and a pool on the Eastbrook lake in front of us.
const LAKE = { x: -98, z: 70, stand: { x: -93.2, z: 68.7 } };
await run(`
  const g = window.__game, sim = g.sim, p = sim.player;
  sim.setPlayerLevel(20);
  sim.addItem('simple_fishing_pole', 1);
  sim.addItem('grand_angling_catch_basket', 1);
  const t = sim.fishingSchoolState.tournament;
  t.devOverride = { heatId: 'dev-shots', weekendId: 'dev', index: 1, endsInSec: 2400 };
`);
await sleep(2500);
await run(`
  const g = window.__game, sim = g.sim, p = sim.player, L = ${JSON.stringify(LAKE)};
  for (const c of [...sim.fishingSchoolState.schools.values()])
    if (Math.hypot(c.x - L.x, c.z - L.z) < 60) sim.fishingSchoolState.schools.delete(c.id);
  const heat = sim.fishingSchoolState.tournament.heat;
  window.__school = sim.fishingSchoolState.add({ zoneId: 'eastbrook_vale', x: L.x, z: L.z },
    'grand_angling_pool', heat.endsAtTick, { rich: false, regular: 60, prized: 0 }, heat.heatId);
  sim.fishingSchoolState.rev++;
  const yaw = Math.atan2(L.x - L.stand.x, L.z - L.stand.z);
  const pos = sim.groundPos(L.stand.x, L.stand.z);
  p.pos = { ...pos }; p.prevPos = { ...pos };
  p.facing = yaw; p.prevFacing = yaw; p.vx = p.vy = p.vz = 0;
  g.input.camYaw = g.renderer.camYaw = yaw;
  g.input.camPitch = g.renderer.camPitch = ${Number(process.env.CAM_PITCH ?? 0.42)};
  g.input.camDist = g.renderer.camDist = ${Number(process.env.CAM_DIST ?? 7)};
`);
await sleep(9000);
await loaded();

if (want('pool')) {
  for (let i = 1; i <= Number(process.env.FRAMES ?? 6); i++) {
    await shot(`pool-${i}`);
    await sleep(Number(process.env.FRAME_MS ?? 380));
  }
}
if (want('tip')) {
  const q = await run(`
    const g = window.__game, c = g.renderer.camera, s = window.__school;
    const v = new (c.position.constructor)(s.x, -4.3, s.z).project(c);
    return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight };
  `);
  await page.mouse.move(q.x - 20, q.y);
  await sleep(300);
  await page.mouse.move(q.x, q.y);
  await sleep(900);
  await shot('tip');
  await page.mouse.move(10, 10);
}
if (want('catches')) {
  // Reel every bite for a while: the chat fills with weighed-and-released lines.
  await run(`
    const sim = window.__game.sim, p = sim.player;
    window.__reel = setInterval(() => {
      if (!p.castingAbility) sim.useItem('simple_fishing_pole');
      else if (p.fishReelDeadlineTick > 0) sim.useItem('simple_fishing_pole');
    }, 150);
  `);
  await sleep(45000);
  await run(`clearInterval(window.__reel);`);
  await sleep(1000);
  await shot('catches');
}
if (want('ktab')) {
  await run(`window.__game.hud.leaderboardWindow?.open?.()`);
  await page.keyboard.press('KeyK');
  await sleep(1500);
  await run(`document.querySelector('[data-leaderboard-tab="fishingTournament"]')?.click()`);
  await sleep(2000);
  await shot('ktab');
  await run(
    `const b = document.querySelector('#leaderboard-window .lb-body'); if (b) b.scrollTop = b.scrollHeight;`,
  );
  await sleep(500);
  await shot('ktab-shop');
}
if (want('master')) {
  // Stand a few yards in front of the Eastbrook post and look at him.
  for (const post of [{ x: -95, z: -58.6 }]) {
    await run(`
      const g = window.__game, sim = g.sim, p = sim.player;
      const x = ${post.x} - 2.4, z = ${post.z} + 0.4;
      const pos = sim.groundPos(x, z);
      p.pos = { ...pos }; p.prevPos = { ...pos };
      const yaw = Math.atan2(${post.x} - x, ${post.z} - z);
      p.facing = yaw; p.prevFacing = yaw;
      g.input.camYaw = g.renderer.camYaw = yaw + 0.75;
      g.input.camPitch = g.renderer.camPitch = 0.1;
      g.input.camDist = g.renderer.camDist = 2.6;
    `);
    await sleep(9000);
    await loaded();
    await shot('master');
  }
}
if (want('hat')) {
  // The hat seat from the front, both sides and the back: the camera pulled in
  // to the player's own head (so the player's body leaves the frame), 2.2 yd out.
  const post = { x: -95, z: -58.6 };
  // PITCH raises the camera (0.4 looks down onto the shoulders).
  const pitch = Number(process.env.PITCH ?? 0.05);
  for (const [name, a] of [
    ['hat-front', -Math.PI / 2],
    ['hat-left', 0],
    ['hat-back', Math.PI / 2],
    ['hat-right', Math.PI],
  ]) {
    await run(`
      const g = window.__game, sim = g.sim, p = sim.player;
      const x = ${post.x} + Math.sin(${a}) * 2.6, z = ${post.z} + Math.cos(${a}) * 2.6;
      const pos = sim.groundPos(x, z);
      p.pos = { ...pos }; p.prevPos = { ...pos };
      const yaw = Math.atan2(${post.x} - x, ${post.z} - z);
      p.facing = yaw; p.prevFacing = yaw;
      g.input.camYaw = g.renderer.camYaw = yaw + 0.6;
      g.input.camPitch = g.renderer.camPitch = ${pitch};
      g.input.camDist = g.renderer.camDist = 2.2;
    `);
    await sleep(3500);
    await loaded();
    await shot(name);
  }
}
if (want('outfit')) {
  // Hollis's outfit from four sides and from above the shoulders, the camera close on
  // the NPC (the player stands behind the camera).
  const post = { x: -95, z: -58.6 };
  for (const [name, a, pitch, dist] of [
    ['outfit-front', -Math.PI / 2, 0.1, 2.6],
    ['outfit-left', 0, 0.1, 2.6],
    ['outfit-back', Math.PI / 2, 0.1, 2.6],
    ['outfit-right', Math.PI, 0.1, 2.6],
    ['outfit-top-front', -Math.PI / 2, 0.6, 2.6],
    ['outfit-top-back', Math.PI / 2, 0.6, 2.6],
  ]) {
    await run(`
      const g = window.__game, sim = g.sim, p = sim.player;
      const x = ${post.x} + Math.sin(${a}) * 3.6, z = ${post.z} + Math.cos(${a}) * 3.6;
      const pos = sim.groundPos(x, z);
      p.pos = { ...pos }; p.prevPos = { ...pos };
      const yaw = Math.atan2(${post.x} - x, ${post.z} - z);
      p.facing = yaw; p.prevFacing = yaw;
      g.input.camYaw = g.renderer.camYaw = yaw + 0.42;
      g.input.camPitch = g.renderer.camPitch = ${pitch};
      g.input.camDist = g.renderer.camDist = ${dist};
    `);
    await sleep(3500);
    await loaded();
    await shot(name);
  }
}
await browser.close();
