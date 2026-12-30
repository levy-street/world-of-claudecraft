// Before/after capture for the exact-copy chat item link fix.
//
// Puts a named, perfected, legendary, enchanted copy of a weapon in the offline
// player's bags, shift-clicks that bag row into the chat draft, sends it with
// Enter, then hovers the link in the chat log and shoots the chat region plus
// the item tooltip. Run once on the branch (AFTER) and once against a base
// checkout's dev server (BEFORE) with the same script.
//
// USAGE (needs `npm run dev`):
//   GAME_URL=http://localhost:5173/ OUT_PREFIX=tmp/chat_link_after node scripts/chat_item_link_shot.mjs
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { BROWSER_PATH } from './browser_path.mjs';
import { enterOfflineGame } from './enter_offline_game.mjs';

const URL = process.env.GAME_URL || 'http://localhost:5173/';
const OUT_PREFIX = process.env.OUT_PREFIX || 'tmp/chat_item_link';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

mkdirSync('tmp', { recursive: true });

const VIEWPORTS = [
  { name: 'desktop', width: 1600, height: 900, mobile: false },
  { name: 'mobile', width: 844, height: 390, mobile: true },
];

const browser = await puppeteer.launch({
  executablePath: BROWSER_PATH,
  headless: 'new',
  args: [
    '--no-sandbox',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
  ],
});
let failed = 0;
try {
  for (const vp of VIEWPORTS) {
    const page = await browser.newPage();
    page.on('pageerror', (e) => console.log('PAGEERROR:', String(e).slice(0, 200)));
    await page.evaluateOnNewDocument(() => {
      try {
        localStorage.setItem('woc_settings', JSON.stringify({ graphicsPreset: 1 }));
        localStorage.setItem('woc.tutorial.v1', 'done');
      } catch {
        // about:blank has no storage; the game document runs this again.
      }
    });
    if (vp.mobile) {
      // Real touch emulation (UA + hasTouch): a body class alone leaves the
      // client on its desktop layout.
      await page.setUserAgent(
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36',
      );
    }
    await page.setViewport({
      width: vp.width,
      height: vp.height,
      isMobile: vp.mobile,
      hasTouch: vp.mobile,
      deviceScaleFactor: 1,
    });
    await page.goto(URL, { waitUntil: 'networkidle2' });
    await enterOfflineGame(page, { charClass: 'warrior', charName: 'Linker', settleMs: 2500 });
    // Mobile keeps the composer closed; open it first through the strip's Chat seat.
    if (vp.mobile) {
      await page.evaluate(() => document.getElementById('mobile-menu-chat')?.click());
      await sleep(400);
    }

    // The copy: a renamed, perfected legendary with an enchant.
    await page.evaluate(() => {
      const sim = window.__game.sim;
      sim.player.godMode = true;
      sim.addItemInstance('redbrook_blade', {
        name: 'Dawnsplitter',
        perfected: true,
        rolled: { quality: 'legendary' },
        enchant: 'enchant_weapon_might',
      });
    });
    await sleep(300);
    await page.keyboard.press('b');
    await sleep(600);
    // Shift-click the bag row that holds the named copy (the real bound handler).
    const clicked = await page.evaluate(() => {
      const inv = window.__game.sim.inventory;
      const idx = inv.findIndex((s) => s?.itemId === 'redbrook_blade' && s.instance?.name);
      const row = document.querySelector(`#bags .bag-item[data-bag-index="${idx}"]`);
      if (!row) return false;
      row.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
      return true;
    });
    if (!clicked) {
      console.log(`[${vp.name}] could not find the bag row`);
      failed++;
    }
    await sleep(300);
    const draft = await page.evaluate(() => document.getElementById('chat-input')?.value ?? '');
    console.log(`[${vp.name}] draft: ${JSON.stringify(draft)}`);
    await page.focus('#chat-input');
    await page.keyboard.press('Enter');
    await sleep(600);
    await page.keyboard.press('b');
    await sleep(300);
    // Sending closes the mobile composer and its log with it; reopen to see the line.
    if (vp.mobile) {
      await page.evaluate(() => document.getElementById('mobile-menu-chat')?.click());
      await sleep(400);
    }

    const link = await page.$('#chatlog .chat-item-link:last-of-type');
    const links = await page.$$('#chatlog .chat-item-link');
    const target = links[links.length - 1] ?? link;
    if (!target) {
      console.log(`[${vp.name}] no chat item link rendered`);
      failed++;
      await page.close();
      continue;
    }
    const label = await target.evaluate((el) => el.textContent);
    console.log(`[${vp.name}] link label: ${label}`);
    await target.evaluate((el) => el.scrollIntoView({ block: 'nearest' }));
    // The headless SwiftShader run raises a "no GPU acceleration" notice that
    // only exists in the capture rig; hide it so it does not cover the chat.
    await page.evaluate(() => {
      for (const el of document.querySelectorAll('body *')) {
        if (el.children.length === 0 && /GPU acceleration/.test(el.textContent ?? '')) {
          const box = el.closest('[class*="toast"], [class*="notice"], [class*="banner"]') ?? el;
          box.style.display = 'none';
        }
      }
    });
    if (vp.mobile) {
      // Touch opens an item tooltip on a press-and-hold (TOOLTIP_PEEK_MS).
      await target.evaluate((el) => {
        const r = el.getBoundingClientRect();
        el.dispatchEvent(
          new PointerEvent('pointerdown', {
            bubbles: true,
            pointerType: 'touch',
            clientX: r.left + r.width / 2,
            clientY: r.top + r.height / 2,
          }),
        );
      });
      await sleep(1300);
    } else {
      await target.hover();
      await sleep(500);
    }
    const box = await page.evaluate(() => {
      const rects = ['#chatlog-wrap', '#tooltip']
        .map((s) => document.querySelector(s))
        .filter((el) => el && getComputedStyle(el).display !== 'none')
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.width > 0 && r.height > 0);
      const x0 = Math.min(...rects.map((r) => r.left));
      const y0 = Math.min(...rects.map((r) => r.top));
      const x1 = Math.max(...rects.map((r) => r.right));
      const y1 = Math.max(...rects.map((r) => r.bottom));
      return { x0, y0, x1, y1 };
    });
    const pad = 8;
    const clip = {
      x: Math.max(0, box.x0 - pad),
      y: Math.max(0, box.y0 - pad),
      width: Math.min(vp.width, box.x1 + pad) - Math.max(0, box.x0 - pad),
      height: Math.min(vp.height, box.y1 + pad) - Math.max(0, box.y0 - pad),
    };
    const out = `${OUT_PREFIX}-${vp.name}.png`;
    await page.screenshot({ path: out, clip });
    console.log(`[${vp.name}] wrote ${out}`);
    await page.close();
  }
} finally {
  await browser.close();
}
process.exit(failed > 0 ? 1 : 0);
