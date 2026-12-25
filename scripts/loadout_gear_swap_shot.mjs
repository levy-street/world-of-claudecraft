// Screenshot what a saved build does to worn gear, in the offline client.
//
// Two builds share two rings, worn the other way round. The first build's amulet and
// girdle are locked in the bags after the save, as a player protecting them would.
// The capture applies the first build and shoots the character window and the chat. A
// second shot applies it again with the amulet gone.
//
// Without the fix nothing changes: a lock makes a copy differ from the saved one, and
// a ring worn on the other hand is not looked for.
//
// Env: GAME_URL, SHOT_VIEWPORT (desktop|mobile), SHOT_OUT_PREFIX.

import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

import { BROWSER_PATH } from './browser_path.mjs';
import { enterOfflineGame } from './enter_offline_game.mjs';

const URL = process.env.GAME_URL ?? 'http://localhost:5173';
const OUT_PREFIX = process.env.SHOT_OUT_PREFIX ?? 'tmp/loadout_gear_swap';
const isMobile = process.env.SHOT_VIEWPORT === 'mobile';
// Mobile HUD is landscape-only on the web client.
const metrics = isMobile
  ? { width: 844, height: 390, deviceScaleFactor: 2, mobile: true }
  : { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false };
fs.mkdirSync(path.dirname(OUT_PREFIX), { recursive: true });

const browser = await puppeteer.launch({
  executablePath: BROWSER_PATH,
  headless: 'new',
  args: [
    `--window-size=${metrics.width},${metrics.height}`,
    // SHOT_ANGLE=metal (macOS) boots on the real GPU, several times faster.
    `--use-angle=${process.env.SHOT_ANGLE ?? 'swiftshader'}`,
    '--enable-unsafe-swiftshader',
  ],
  defaultViewport: { width: metrics.width, height: metrics.height },
});
try {
  const page = await browser.newPage();
  const cdp = await page.createCDPSession();
  await cdp.send('Emulation.setDeviceMetricsOverride', metrics);
  if (isMobile) await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  page.on('pageerror', (e) => console.log(`PAGEERROR: ${e.message}`));
  // Standing capture rule: seed the lowest graphics preset before the app boots.
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('woc_settings', JSON.stringify({ graphicsPreset: 1 }));
  });
  await page.goto(URL, { waitUntil: 'load', timeout: 60000 });
  if (
    !(await enterOfflineGame(page, {
      charClass: 'warrior',
      charName: 'Harrowgate',
      gameBootTimeoutMs: 60000,
    }))
  )
    throw new Error('world did not boot');

  await page.evaluate(() => {
    const { sim } = window.__game;
    sim.setPlayerLevel(20);
    sim.player.gm = true;
    const none = Array(12).fill(null);
    const wearAndSave = (name, set) => {
      // Everything off first, so a ring both builds use is not granted twice.
      for (const slot of Object.keys(set)) if (sim.equipment[slot]) sim.unequipItem(slot);
      for (const id of Object.values(set)) if (sim.countItem(id) === 0) sim.addItem(id, 1);
      for (const [slot, id] of Object.entries(set)) sim.equipItem(id, undefined, slot);
      for (const [slot, id] of Object.entries(set))
        if (sim.equipment[slot] !== id) throw new Error(`setup: ${slot} is not ${id}`);
      return sim.saveLoadout(name, none, sim.talents, true);
    };
    const tank = wearAndSave('Tank', {
      neck: 'burnished_thorium_amulet',
      waist: 'boundstone_girdle',
      ring1: 'weighted_thorium_band',
      ring2: 'gleaming_thorium_loop',
    });
    const damage = wearAndSave('Damage', {
      neck: 'wyrmfall_pendant',
      waist: 'spiritweld_girdle',
      ring1: 'gleaming_thorium_loop',
      ring2: 'weighted_thorium_band',
    });
    for (const id of ['burnished_thorium_amulet', 'boundstone_girdle']) {
      const slotIndex = sim.inventory.findIndex((s) => s.itemId === id);
      sim.setItemLocked(id, true, { slotIndex });
      if (!sim.inventory.some((s) => s.itemId === id && s.instance?.locked))
        throw new Error(`setup: ${id} is not locked`);
    }
    window.__builds = { tank, damage };
  });
  const chatText = () => page.evaluate(() => document.querySelector('#chatlog').innerText);
  const chatShows = (text) =>
    page.waitForFunction((t) => document.querySelector('#chatlog').innerText.includes(t), {}, text);
  // The setup chatter (receipts, deeds) ends with the curator rank line.
  await chatShows('Curator rank');

  const clipTo = (sel) =>
    page.evaluate((s) => {
      const r = document.querySelector(s).getBoundingClientRect();
      return { x: r.left, y: r.top, width: r.width, height: r.height };
    }, sel);

  const apply = async (build, suffix, remove) => {
    const worn = await page.evaluate(
      ([name, gone]) => {
        const { sim } = window.__game;
        if (gone) sim.removeItem(gone, 1);
        document.querySelector('#chatlog').replaceChildren();
        sim.switchLoadout(window.__builds[name]);
        const { neck, waist, ring1, ring2 } = sim.equipment;
        return { neck, waist, ring1, ring2 };
      },
      [build, remove ?? null],
    );
    await chatShows('Loadout');
    console.log(suffix, JSON.stringify(worn), '\nCHAT:', await chatText());
    // The touch layout keeps the chat closed, so only desktop shoots it.
    if (!isMobile) {
      const chat = await clipTo('#chatlog-wrap');
      await page.screenshot({ path: `${OUT_PREFIX}-${suffix}-chat.png`, clip: chat });
    }
    // Opened fresh so it paints the gear worn after the swap.
    await page.evaluate(() => window.__game.hud.toggleChar());
    await new Promise((r) => setTimeout(r, 1000));
    const win = await clipTo('#char-window');
    await page.screenshot({ path: `${OUT_PREFIX}-${suffix}-gear.png`, clip: win });
    await page.evaluate(() => window.__game.hud.toggleChar());
  };
  await apply('tank', 'swap');
  await page.evaluate(() => window.__game.sim.switchLoadout(window.__builds.damage));
  await chatShows('Damage');
  await apply('tank', 'missing', 'burnished_thorium_amulet');
} finally {
  await browser.close();
}
