// Playtest captures for the ranked-rift boss kits (src/sim/rift/rift_boss_kit/):
// Tholaris, Ixavor, Krellun and Durgan, each mechanic on a real ranked-rift
// boss floor reached with /dev riftboss, in the OFFLINE client (dev build).
//
// Needs the dev client running (any port; GAME_URL, default
// http://localhost:5173). Writes PNGs to SHOTS_DIR (default
// docs/screenshots/rift-boss-mechanics). One headed-GPU browser, no
// swiftshader. SCENES=mirror,reflect,... limits the run.
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { BROWSER_PATH } from './browser_path.mjs';
import { enterOfflineGame } from './enter_offline_game.mjs';

const URL = process.env.GAME_URL ?? 'http://localhost:5173';
const OUT = process.env.SHOTS_DIR ?? 'docs/screenshots/rift-boss-mechanics';
const PRESET = Number(process.env.PRESET ?? 4);
const ONLY = process.env.SCENES ? new Set(process.env.SCENES.split(',')) : null;
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: BROWSER_PATH,
  headless: 'new',
  args: ['--window-size=1600,900', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  defaultViewport: { width: 1600, height: 900 },
});
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR:', e.message));
page.on('console', (m) => {
  if (m.type() === 'error') console.log('CONSOLE ERROR:', m.text().slice(0, 300));
});
await page.evaluateOnNewDocument((preset) => {
  try {
    localStorage.setItem('woc_settings', JSON.stringify({ graphicsPreset: preset }));
  } catch {
    /* ignore */
  }
}, PRESET);

await page.goto(URL, { waitUntil: 'networkidle0', timeout: 60000 });
const booted = await enterOfflineGame(page, {
  charClass: 'mage',
  charName: 'Riftwalker',
  gameBootTimeoutMs: 90000,
});
if (!booted) {
  await page.screenshot({ path: path.join(OUT, '_boot_debug.png') });
  throw new Error('offline world did not boot');
}
await sleep(1500);

/** Enter a kit boss floor, engage the boss, and park the player in view. */
async function setup(boss, rank, { partner = false, dist = 9, side = 0 } = {}) {
  const info = await page.evaluate(
    (boss, rank, partner, dist, side) => {
      const sim = window.__game.sim;
      const p = sim.player;
      sim.setPlayerLevel(60, p.id);
      p.gm = true;
      sim.chat(`/dev riftboss ${boss} ${rank}`, p.id);
      // The run the player now stands in: the newest live instance whose
      // boss shares the player's floor (earlier scenes' runs linger).
      const inst = [...sim.riftInstances].reverse().find((i) => {
        if (i.partyKey === null || i.bossId === null) return false;
        const bb = sim.entities.get(i.bossId);
        return !!bb && !bb.dead && Math.hypot(bb.pos.x - p.pos.x, bb.pos.z - p.pos.z) < 160;
      });
      if (!inst || inst.bossId === null) return { error: 'no rift' };
      for (const id of inst.mobIds) {
        if (id === inst.bossId) continue;
        const e = sim.entities.get(id);
        if (e) {
          e.hp = 0;
          e.dead = true;
        }
      }
      const b = sim.entities.get(inst.bossId);
      p.hp = p.maxHp;
      p.pos = { x: b.pos.x + side, y: b.pos.y, z: b.pos.z - dist };
      p.prevPos = { ...p.pos };
      p.facing = Math.atan2(b.pos.x - p.pos.x, b.pos.z - p.pos.z);
      p.prevFacing = p.facing;
      let pid = null;
      if (partner) {
        pid = sim.addPlayer('warrior', 'Brannoc', { autoEquip: true });
        const q = sim.entities.get(pid);
        q.level = 60;
        q.gm = true;
        q.pos = { x: p.pos.x + 3, y: p.pos.y, z: p.pos.z + 1 };
        q.prevPos = { ...q.pos };
        inst.memberIds.add(pid);
        b.threat.set(pid, 50);
      }
      b.aiState = 'attack';
      b.inCombat = true;
      b.aggroTargetId = p.id;
      b.targetId = p.id;
      b.threat.set(p.id, 1000);
      window.__kit = { instId: inst.instanceId, bossId: b.id, partnerId: pid };
      return { name: b.name, templateId: b.templateId, partnerId: pid };
    },
    boss,
    rank,
    partner,
    dist,
    side,
  );
  if (info.error) throw new Error(info.error);
  console.log(`[setup] ${boss} ${rank}: ${info.name} (${info.templateId})`);
  await sleep(1200);
  return info;
}

/** Hold every kit clock but `key`, and fire `key` on the next tick. */
async function force(key) {
  await page.evaluate((key) => {
    const sim = window.__game.sim;
    const inst = sim.riftInstances.find((i) => i.bossId === window.__kit.bossId);
    const st = inst?.riftBossKit;
    if (!st) throw new Error('kit not running');
    for (const k of Object.keys(st.timers)) st.timers[k] = k === key ? 0.05 : 999;
    st.busy = null;
    st.spacing = 0;
  }, key);
}

/** Keep the player (and partner) alive and the boss engaged while waiting. */
async function hold(ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    await page.evaluate(() => {
      const sim = window.__game.sim;
      sim.player.hp = sim.player.maxHp;
      const pid = window.__kit?.partnerId;
      const q = pid ? sim.entities.get(pid) : null;
      if (q) q.hp = q.maxHp;
    });
    await sleep(Math.min(150, end - Date.now()));
  }
}

async function kitKinds() {
  return page.evaluate(() => {
    const v = window.__game.world.riftBossKit?.();
    return v ? v.effects.map((e) => `${e.kind}${e.phase ? `:${e.phase}` : ''}`) : [];
  });
}

async function shot(name) {
  const file = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: file });
  console.log(`[shot] ${file} effects=${JSON.stringify(await kitKinds())}`);
}

async function leave() {
  await page.evaluate(() => {
    const sim = window.__game.sim;
    const pid = window.__kit?.partnerId;
    sim.leaveRift?.(sim.player.id);
    if (pid) sim.removePlayer?.(pid);
  });
  await sleep(800);
}

const scenes = {
  async mirror() {
    await setup('tholaris', 'B', { dist: 13 });
    await force('mirror');
    await hold(700);
    await shot('tholaris-mirror-split');
    await hold(2500);
    await shot('tholaris-mirror-copies');
    await hold(10500);
    await shot('tholaris-mirror-shatter');
    await leave();
  },
  async reflect() {
    await setup('tholaris', 'B', { dist: 9 });
    await force('reflect');
    await hold(1300);
    await shot('tholaris-reflect-windup');
    await hold(1500);
    await shot('tholaris-reflect-dome');
    await leave();
  },
  async shards() {
    await setup('tholaris', 'A', { dist: 10 });
    await force('voidShards');
    await hold(1200);
    await shot('tholaris-void-shards-falling');
    await hold(1150);
    await shot('tholaris-void-shards-impact');
    await leave();
  },
  async chain() {
    await setup('ixavor', 'B', { partner: true, dist: 9 });
    await force('chain');
    await hold(1300);
    await shot('ixavor-chain-cast');
    await hold(800);
    await shot('ixavor-chain-bolt');
    await leave();
  },
  async tether() {
    await setup('ixavor', 'B', { partner: true, dist: 9 });
    await force('tether');
    await hold(1500);
    await shot('ixavor-tether-linked');
    await hold(3800);
    await shot('ixavor-tether-late');
    await leave();
  },
  async undertow() {
    await setup('krellun', 'C', { dist: 12 });
    await force('undertow');
    await hold(1500);
    await shot('krellun-undertow-cast');
    await hold(1700);
    await shot('krellun-undertow-pull');
    await hold(1500);
    await shot('krellun-undertow-wave');
    await leave();
  },
  async corruption() {
    await setup('krellun', 'B', { dist: 9 });
    await force('corruption');
    await hold(1500);
    await shot('krellun-corruption-marked');
    await page.evaluate(() =>
      window.__game.sim.castAbility('extra_action', window.__game.sim.player.id),
    );
    await hold(800);
    await shot('krellun-corruption-purifying');
    await leave();
  },
  async duel() {
    await setup('durgan', 'B', { partner: true, dist: 8 });
    await force('duel');
    await hold(1200);
    await shot('durgan-duel-countdown');
    await hold(3000);
    await page.evaluate(() => {
      const sim = window.__game.sim;
      const q = sim.entities.get(window.__kit.partnerId);
      sim.dealDamage(sim.player, q, 900, false, 'fire', 'Fireball', 'hit');
      sim.dealDamage(q, sim.player, 400, false, 'physical', null, 'hit');
    });
    await hold(600);
    await shot('durgan-duel-fight');
    await leave();
  },
};

for (const [name, run] of Object.entries(scenes)) {
  if (ONLY && !ONLY.has(name)) continue;
  try {
    await run();
  } catch (err) {
    console.log(`[scene ${name}] FAILED: ${err.message}`);
    await page.screenshot({ path: path.join(OUT, `_fail_${name}.png`) }).catch(() => {});
    await leave().catch(() => {});
  }
}
await browser.close();
