// Playtest captures for the ranked-rift boss kits (src/sim/rift/rift_boss_kit/):
// Tholaris, Ixavor, Krellun, Durgan, Kaelvyr, Zhyra, Ossenth and Mavrok, each
// mechanic on a real ranked-rift
// boss floor reached with /dev riftboss, in the OFFLINE client (dev build).
//
// Needs the dev client running (any port; GAME_URL, default
// http://localhost:5173). Writes PNGs to SHOTS_DIR (default
// the rift-boss-mechanics folder under the screenshots docs). One headed-GPU browser, no
// swiftshader. SCENES=mirror,reflect,... limits the run.
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { BROWSER_PATH } from './browser_path.mjs';
import { enterOfflineGame } from './enter_offline_game.mjs';

const URL = process.env.GAME_URL ?? 'http://localhost:5173';
const OUT = process.env.SHOTS_DIR ?? path.join('docs', 'screenshots', 'rift-boss-mechanics');
const PRESET = Number(process.env.PRESET ?? 4);
// Appended to every file name (e.g. NAME_SUFFIX=-low with PRESET=0 for the
// lowest-preset fairness shots next to the preset 4 set).
const NAME_SUFFIX = process.env.NAME_SUFFIX ?? '';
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

/** Make the partner the boss's tank (kits pick their marks off the tank). */
async function aggroPartner() {
  await page.evaluate(() => {
    const sim = window.__game.sim;
    const b = sim.entities.get(window.__kit.bossId);
    const pid = window.__kit.partnerId;
    b.aggroTargetId = pid;
    b.targetId = pid;
    b.threat.set(pid, 5000);
  });
}

async function kitKinds() {
  return page.evaluate(() => {
    const v = window.__game.world.riftBossKit?.();
    return v ? v.effects.map((e) => `${e.kind}${e.phase ? `:${e.phase}` : ''}`) : [];
  });
}

async function shot(name) {
  const file = path.join(OUT, `${name}${NAME_SUFFIX}.png`);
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
    // Spread the pair a little (still well inside the 13 yd break distance)
    // so the link reads across the frame.
    await page.evaluate(() => {
      const sim = window.__game.sim;
      const q = sim.entities.get(window.__kit.partnerId);
      q.pos = { ...sim.player.pos, x: sim.player.pos.x + 6.5, z: sim.player.pos.z + 2 };
      q.prevPos = { ...q.pos };
    });
    await force('tether');
    await hold(1500);
    await shot('ixavor-tether-linked');
    await hold(2900);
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
    await hold(2600);
    await shot('durgan-duel-start');
    await hold(1200);
    // Trade blows sized to the live pool, so the shot shows a bout in progress.
    await page.evaluate(() => {
      const sim = window.__game.sim;
      const inst = sim.riftInstances.find((i) => i.bossId === window.__kit.bossId);
      const d = inst?.riftBossKit?.effects.find((e) => e.kind === 'duel');
      const pool = d ? d.maxStamina : 1000;
      const q = sim.entities.get(window.__kit.partnerId);
      sim.dealDamage(sim.player, q, pool * 0.45, false, 'fire', 'Fireball', 'hit');
      sim.dealDamage(q, sim.player, pool * 0.2, false, 'physical', null, 'hit');
    });
    await hold(600);
    await shot('durgan-duel-fight');
    await leave();
  },
  async heart() {
    await setup('kaelvyr', 'B', { partner: true, dist: 9 });
    // The heart goes to someone other than the tank: make the partner the tank so
    // the camera's player carries it and shows the button.
    await aggroPartner();
    await force('heart');
    await hold(1500);
    await shot('kaelvyr-heart-held');
    await hold(400);
    await page.evaluate(() => {
      const sim = window.__game.sim;
      sim.player.targetId = window.__kit.partnerId;
      sim.castAbility('extra_action', sim.player.id);
    });
    await hold(250);
    await shot('kaelvyr-heart-pass');
    await hold(8200);
    await shot('kaelvyr-heart-shatter');
    await leave();
  },
  async frostStrike() {
    await setup('kaelvyr', 'B', { dist: 9 });
    await force('frostStrike');
    await hold(1100);
    await shot('kaelvyr-frost-strike-cast');
    await hold(900);
    await shot('kaelvyr-frost-strike-hit');
    await hold(2500);
    await force('echo');
    await hold(1200);
    await shot('kaelvyr-echo-frozen');
    await hold(2400);
    await shot('kaelvyr-echo-repeat');
    await leave();
  },
  async ambush() {
    await setup('zhyra', 'C', { dist: 10 });
    await force('ambush');
    await hold(2600);
    await shot('zhyra-ambush-stalk');
    await hold(5200);
    await shot('zhyra-ambush-lock');
    await hold(1300);
    await shot('zhyra-ambush-drop');
    await leave();
  },
  async threads() {
    await setup('zhyra', 'B', { partner: true, dist: 10 });
    await force('threads');
    await hold(1800);
    await shot('zhyra-threads-set');
    // Walk the partner onto the first thread: it snaps and she pounces.
    await page.evaluate(() => {
      const sim = window.__game.sim;
      const inst = sim.riftInstances.find((i) => i.bossId === window.__kit.bossId);
      const th = inst?.riftBossKit?.effects.find((e) => e.kind === 'threads');
      const t = th?.threads[0];
      const q = sim.entities.get(window.__kit.partnerId);
      if (t && q) {
        q.pos = { ...q.pos, x: (t.ax + t.bx) / 2, z: (t.az + t.bz) / 2 };
        q.prevPos = { ...q.pos };
      }
    });
    await hold(300);
    await shot('zhyra-threads-pounce');
    await leave();
  },
  async skeleton() {
    await setup('ossenth', 'C', { partner: true, dist: 9 });
    await aggroPartner();
    await force('skeleton');
    await hold(2200);
    await shot('ossenth-skeleton-bar');
    await page.evaluate(() => {
      const sim = window.__game.sim;
      sim.player.targetId = window.__kit.partnerId;
      sim.castAbility('extra_action_2', sim.player.id);
    });
    await hold(400);
    await shot('ossenth-skeleton-bone-wall');
    await page.evaluate(() => {
      const sim = window.__game.sim;
      sim.castAbility('extra_action_3', sim.player.id);
    });
    await hold(400);
    await shot('ossenth-skeleton-burst');
    await leave();
  },
  async divide() {
    await setup('ossenth', 'B', { partner: true, dist: 9 });
    await force('divide');
    await hold(2500);
    await shot('ossenth-divide-split');
    await hold(19000);
    await shot('ossenth-divide-swap');
    await leave();
  },
  async heat() {
    await setup('mavrok', 'C', { dist: 8 });
    await page.evaluate(() => {
      window.__game.sim.player.inCombat = true;
    });
    await hold(9000);
    await shot('mavrok-heat-rising');
    await page.evaluate(() => {
      const sim = window.__game.sim;
      const inst = sim.riftInstances.find((i) => i.bossId === window.__kit.bossId);
      const book = inst?.riftBossKit?.heat.get(sim.player.id);
      if (book) {
        book.heat = 100;
        // A modest own average (300 dps) so the burst reads without killing him.
        book.sec = Math.max(book.sec, 20);
        book.dealt = book.sec * 300;
      }
    });
    await hold(1500);
    await shot('mavrok-heat-overheated');
    await page.evaluate(() => {
      const sim = window.__game.sim;
      sim.castAbility('extra_action', sim.player.id);
    });
    await hold(250);
    await shot('mavrok-heat-discharge');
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
