// STORYBOARD rig (wip only, never ships): boots the offline world into the
// Heart, starts the death replay, then serves capture jobs dropped as JSON
// files into <jobDir>. Each job is a list of
//   { name, t, cam?: "<js body over (i, s)>", settle?: ms, eval?: "<js expr>" }
// `t` holds the scene's clock (final_fx.ts __wocDeathHold); `cam` reframes
// the shot (final_death_cinematic.ts __wocDeathCam). Stills land in <outDir>.
//
//   node scripts/death_storyboard_rig.mjs <jobDir> <outDir>
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { BROWSER_PATH } from './browser_path.mjs';
import { enterOfflineGame } from './enter_offline_game.mjs';

const URL = process.env.SHOT_URL ?? 'http://127.0.0.1:5195/';
const JOBS = process.argv[2];
const OUT = process.argv[3];
const W = 1600;
const H = 900;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ARRIVAL = { x: 128.25, z: 112.25 };
const BOSS = { x: 188, z: 172 };
fs.mkdirSync(JOBS, { recursive: true });
fs.mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: BROWSER_PATH,
  headless: 'new',
  args: [`--window-size=${W},${H}`, '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  defaultViewport: { width: W, height: H },
  protocolTimeout: 240000,
});
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR:', e.message));
page.on('console', (m) => {
  if (m.type() === 'error') console.log('CONSOLE:', m.text().slice(0, 300));
});
await page.evaluateOnNewDocument(
  (preset) => {
    try {
      localStorage.setItem('woc_settings', JSON.stringify({ graphicsPreset: preset }));
    } catch {
      /* ignore */
    }
  },
  Number(process.env.SHOT_PRESET ?? 4),
);
await page.goto(URL, { waitUntil: 'networkidle0', timeout: 180000 });
const booted = await enterOfflineGame(page, {
  charClass: 'warrior',
  charName: 'Witness',
  gameBootTimeoutMs: 180000,
  selectorTimeoutMs: 90000,
  settleMs: 4000,
});
if (!booted) throw new Error('offline world did not boot');
const chat = async (c, wait = 900) => {
  await page.evaluate((line) => window.__game.world.chat(line), c);
  await sleep(wait);
};
for (const c of ['/dev level 20', '/dev god', '/dev heart enter', '/dev noaggro'])
  await chat(c, 1500);
await chat('/dev heart kill trash', 600);
await chat('/dev heart gates', 600);
await chat('/dev heart tp final', 4000);
await page.waitForFunction(
  () => {
    let found = false;
    window.__game.renderer.scene.traverse((o) => {
      if (o.name === 'smith-heart-final-fx') found = true;
    });
    return found;
  },
  { timeout: 180000, polling: 1000 },
);
const O = await page.evaluate(
  ([ax, az]) => {
    const p = window.__game.world.player;
    return { x: p.pos.x - ax, z: p.pos.z - az };
  },
  [ARRIVAL.x, ARRIVAL.z],
);
// The viewer stands well back on the Anvil (inside the Heart) and is hidden
// from every camera (layer 31), re-applied as its visual pieces load.
await page.evaluate(
  ([ox, oz, ax, az, bx, bz]) => {
    const w = window.__game.world;
    const p = w.player;
    const x = ax + (bx - ax) * 0.45;
    const z = az + (bz - az) * 0.45;
    const g = w.ctx.groundPos(ox + x, oz + z);
    p.pos = { ...g };
    p.prevPos = { ...g };
    p.facing = Math.atan2(bx - x, bz - z);
    p.prevFacing = p.facing;
    w.ctx.rebucket(p);
    const input = window.__game.input;
    input.camYaw = p.facing + Math.PI;
    input.camPitch = 0.32;
    input.camDist = 14;
    // Raiders and a pet stand round the viewer: the cinematic itself must
    // keep every one of them (and the viewer) out of its frame.
    ['paladin', 'mage', 'priest', 'hunter', 'warlock'].forEach((c, i) => {
      const id = w.addPlayer(c, `Raider${i + 1}`);
      const e = w.entities.get(id);
      e.devGod = true;
      const a = p.facing + Math.PI / 2 + (i - 2) * 0.5;
      const r = 4 + (i % 2) * 3;
      const q = w.ctx.groundPos(g.x + Math.sin(a) * r, g.z + Math.cos(a) * r);
      e.pos = { ...q };
      e.prevPos = { ...q };
      e.facing = p.facing;
      w.ctx.rebucket(e);
    });
    window.__wocDeathCam = (i, s) => {
      window.__lastIn = JSON.parse(JSON.stringify(i));
      if (window.__camFn) {
        window.__camFn(i, s);
        s.bars = 1;
        s.weight = 1;
      }
      window.__lastShot = { ...s };
    };
  },
  [O.x, O.z, ARRIVAL.x, ARRIVAL.z, BOSS.x, BOSS.z],
);
await sleep(1500);
await page.waitForFunction(
  () => !document.querySelector('#loading-screen')?.classList.contains('visible'),
  { timeout: 240000, polling: 500 },
);
await sleep(12000);
const BOSS_AT = (process.env.SHOT_BOSS_AT ?? '0,0').split(',').map(Number);
if (BOSS_AT[0] !== 0 || BOSS_AT[1] !== 0) {
  // The off-centre take: the boss moved that far off the Anvil's centre.
  await page.evaluate(([dx, dz]) => {
    const w = window.__game.world;
    const boss = [...w.entities.values()].find((e) => e.templateId === 'heart_masterless_strength');
    if (!boss) return;
    const g = w.ctx.groundPos(boss.pos.x + dx, boss.pos.z + dz);
    boss.pos = { ...g };
    boss.prevPos = { ...g };
    w.ctx.rebucket(boss);
  }, BOSS_AT);
  await sleep(1500);
}
await chat('/dev heart cinematic', 1500);
await page.evaluate(() => {
  window.__wocDeathHold = 1;
});
console.log('READY');

for (;;) {
  const files = fs.readdirSync(JOBS).filter((f) => f.endsWith('.json'));
  if (files.length === 0) {
    await sleep(800);
    continue;
  }
  for (const f of files) {
    const fp = path.join(JOBS, f);
    let jobs;
    try {
      jobs = JSON.parse(fs.readFileSync(fp, 'utf8'));
    } catch {
      await sleep(300);
      continue;
    }
    fs.renameSync(fp, `${fp}.done`);
    if (jobs.quit) {
      await browser.close();
      process.exit(0);
    }
    for (const j of jobs) {
      try {
        if (j.eval) {
          const r = await page.evaluate(j.eval);
          fs.writeFileSync(path.join(OUT, `${j.name}.json`), JSON.stringify(r, null, 1));
          console.log('EVAL', j.name);
          continue;
        }
        await page.evaluate(
          (t, cam) => {
            window.__wocDeathHold = t;
            window.__camFn = cam ? new Function('i', 's', cam) : null;
          },
          j.t,
          j.cam ?? null,
        );
        await sleep(j.settle ?? 2500);
        fs.writeFileSync(path.join(OUT, `${j.name}.png`), await page.screenshot({ type: 'png' }));
        const meta = await page.evaluate(() => ({ i: window.__lastIn, s: window.__lastShot }));
        fs.writeFileSync(path.join(OUT, `${j.name}.meta.json`), JSON.stringify(meta, null, 1));
        console.log('SHOT', j.name);
      } catch (e) {
        console.log('JOBERR', j.name, e.message);
      }
    }
  }
}
