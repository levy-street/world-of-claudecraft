// Evidence rig for the opt-in chat translation control (PR: chat translation).
// The feature is online-only (the realm translates), so the offline client has
// no translator; this rig installs a canned one on the world's chatTranslator
// seam, logs a few other-player lines through the real Hud.chatLogFrom path,
// presses the translate glyph on each, and shoots the chat frame, the
// Esc -> Interface -> Chat tab, and the mobile landscape chat panel.
// The canned translator stands in for the server ONLY: the button, the request
// call, the label, and the body rendering are the shipped client code.
// COMPOSE=1 shoots the composer side instead: a line typed in Portuguese, before
// and after pressing the composer's translate glyph.
//   GAME_URL=http://localhost:5173 OUT=tmp/shots TAG=after [MOBILE=1] [OFF=1] [COMPOSE=1] \
//     node scripts/chat_translate_shot.mjs
// OFF=1 seeds the option off, which is also exactly what a realm without a
// provider (or the base branch) looks like: no glyphs at all.
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
import { BROWSER_PATH } from './browser_path.mjs';
import { enterOfflineGame } from './enter_offline_game.mjs';

const URL = process.env.GAME_URL ?? 'http://localhost:5173';
const OUT = process.env.OUT ?? 'tmp/chat-translate';
const TAG = process.env.TAG ?? 'after';
const MOBILE = process.env.MOBILE === '1';
const OFF = process.env.OFF === '1';
const COMPOSE = process.env.COMPOSE === '1';
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const vw = MOBILE ? 932 : 1600;
const vh = MOBILE ? 430 : 900;
const browser = await puppeteer.launch({
  executablePath: BROWSER_PATH,
  headless: 'new',
  args: [
    `--window-size=${vw},${vh}`,
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--no-sandbox',
  ],
  defaultViewport: { width: vw, height: vh, isMobile: MOBILE, hasTouch: MOBILE },
});
const page = await browser.newPage();
if (MOBILE) {
  await page.setUserAgent(
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  );
}
page.on('pageerror', (e) => console.log('PAGEERROR:', e.message));

// Standing capture rule: lowest graphics preset.
await page.evaluateOnNewDocument(`(() => {
  try {
    localStorage.setItem('woc_settings', JSON.stringify({ graphicsPreset: 1, graphicsDefaultApplied: true, chatTranslate: ${!OFF} }));
  } catch {}
})()`);

await page.goto(URL, { waitUntil: 'networkidle0', timeout: 60000 });
await enterOfflineGame(page, { charClass: 'druid', charName: 'Reader' });
await sleep(1500);

// String-form body (see the pr-screenshots skill: tsx keepNames trap).
const logged = await page.evaluate(`(() => {
  const hud = window.__game && window.__game.hud;
  if (!hud) return 'no hud';
  const world = hud.sim;
  const canned = {
    'Drowned heroik icin tank ariyoruz, 2 kisi eksik': ['Looking for a tank for Drowned heroic, we are 2 short', 'tr'],
    'alguem pra Gravewyrm normal? sou healer': ['Anyone for Gravewyrm normal? I am a healer', 'pt'],
    '谢谢大家，明天晚上见': ['Thanks everyone, see you tomorrow night', 'zh'],
    'alguém para a Drowned heroica? falta um tanque': ['anyone for Drowned heroic? we need a tank', 'pt'],
  };
  world.chatTranslator = {
    availability: () => true,
    translate: async (text) => {
      const hit = canned[text];
      await new Promise((r) => setTimeout(r, 150));
      return hit ? { ok: true, translation: hit[0], source: hit[1] } : { ok: false, code: 'chat_translate.failed' };
    },
  };
  // Start from an empty log so the four lines (and their translations) fit the frame.
  if (hud.chatLogEl) hud.chatLogEl.replaceChildren();
  const me = world.playerId;
  const lines = [
    ['Thrainn', 'Drowned heroik icin tank ariyoruz, 2 kisi eksik', 'hud.chat.templates.general', 'general', 9001, 'warrior'],
    ['Maelis', 'alguem pra Gravewyrm normal? sou healer', 'hud.chat.templates.lfg', 'lfg', 9002, 'priest'],
    ['Reader', 'I can tank, inv me', 'hud.chat.templates.general', 'general', me, 'druid'],
    ['Vorn', '谢谢大家，明天晚上见', 'hud.chat.templates.guild', 'guild', 9003, 'mage'],
  ];
  for (const [name, text, key, chan, pid, cls] of lines) {
    hud.chatLogFrom(name, text, key, chan, pid, undefined, undefined, cls);
  }
  return document.querySelectorAll('.chat-translate-btn').length;
})()`);
console.log('translate buttons drawn:', logged);
await sleep(300);

if (COMPOSE) {
  const typed = '/p alguém para a Drowned heroica? falta um tanque';
  if (MOBILE) {
    // Clear the arrival chrome (the NPC greeting, the no-GPU notice) without
    // pressing any of its buttons, then open chat the way a player does.
    await page.evaluate(`(() => {
      const q = document.getElementById('quest-dialog');
      if (q) q.style.display = 'none';
      for (const n of document.querySelectorAll('.gpu-notice-toast, #gpu-notice')) n.remove();
    })()`);
    // A tap on the Chat button (down then up; a lone down is the long-press peek)
    // opens the read panel with the composer at its top.
    await page.evaluate(`(() => {
      const chat = document.getElementById('mobile-chat');
      for (const type of ['pointerdown', 'pointerup']) {
        chat.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: 'touch' }));
      }
    })()`);
    await sleep(800);
  } else {
    await page.evaluate(
      `(() => { const g = document.getElementById('tutorial-greeting'); if (g) g.remove(); })()`,
    );
    await page.keyboard.press('Enter');
    await sleep(400);
  }
  await page.focus('#chat-input');
  await page.keyboard.type(typed);
  await sleep(400);
  const shoot = async (name) => {
    if (MOBILE) return page.screenshot({ path: `${OUT}/${TAG}-${name}.png` });
    const box = await page.evaluate(`(() => {
      const a = document.getElementById('chat-input').getBoundingClientRect();
      const b = document.getElementById('chatlog-wrap').getBoundingClientRect();
      return { x: Math.min(a.left, b.left) - 8, y: a.top - 8, w: Math.max(a.right, b.right) - Math.min(a.left, b.left) + 16, h: b.bottom - a.top + 16 };
    })()`);
    return page.screenshot({
      path: `${OUT}/${TAG}-${name}.png`,
      clip: { x: box.x, y: box.y, width: box.w, height: box.h },
    });
  };
  console.log(
    'composer control shown:',
    await page.evaluate(`(() => {
    const i = document.getElementById('chat-input');
    const r = document.querySelector('.chat-compose-translate');
    return JSON.stringify({ root: !!r, hidden: r ? r.hidden : null, display: i.style.display, parent: i.parentElement && i.parentElement.id, avail: window.__game.hud.sim.chatTranslator && window.__game.hud.sim.chatTranslator.availability() });
  })()`),
  );
  await shoot('compose-typed');
  await page.click('.chat-compose-translate-btn');
  await sleep(700);
  console.log('composer now:', await page.evaluate(`document.getElementById('chat-input').value`));
  await shoot('compose-translated');
  await browser.close();
  process.exit(0);
}

if (!OFF) {
  await page.evaluate(`(() => {
    for (const b of document.querySelectorAll('.chat-translate-btn')) b.click();
  })()`);
  await sleep(800);
  await page.evaluate(`(() => {
    const log = window.__game.hud.chatLogEl;
    if (log) log.scrollTop = log.scrollHeight;
  })()`);
}

if (MOBILE) {
  await page.evaluate(`(() => {
    const q = document.getElementById('quest-dialog');
    if (q) { const b = q.querySelector('button'); if (b) b.click(); }
    const toast = document.querySelector('.gpu-notice-toast, #gpu-notice');
    if (toast) toast.remove();
    const chat = document.getElementById('mobile-chat');
    if (chat) chat.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
  })()`);
  await sleep(800);
  await page.screenshot({ path: `${OUT}/${TAG}-mobile.png` });
} else {
  const chat = await page.$('#chatlog-wrap');
  if (chat) await chat.screenshot({ path: `${OUT}/${TAG}-chat-frame.png` });
  await page.screenshot({ path: `${OUT}/${TAG}-desktop.png` });
  if (!OFF) {
    // Esc -> Interface -> Chat (by the menu-action hook, then the 3rd tab).
    await page.evaluate(`(() => {
      const g = document.getElementById('tutorial-greeting');
      if (g) g.remove();
      window.__game.hud.toggleOptionsMenu();
    })()`);
    await sleep(400);
    await page.evaluate(`(() => {
      const b = document.querySelector('#options-menu .opt-btn[data-menu-action="interface"]');
      if (b) b.click();
    })()`);
    await sleep(400);
    await page.evaluate(`(() => {
      const t = document.querySelectorAll('#options-menu .opt-tab')[2];
      if (t) t.click();
    })()`);
    await sleep(600);
    const menu = await page.$('#options-menu');
    if (menu) await menu.screenshot({ path: `${OUT}/${TAG}-options-chat-tab.png` });
  }
}
await browser.close();
console.log('done', TAG);
