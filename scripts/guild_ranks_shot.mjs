// Dev-only capture tool for the per-rank guild bank rights: the Social window's
// Ranks tab and the bank's Guild tab for a rank that may only deposit. Runs the
// OFFLINE client with display-only socialInfo / guildBankInfo snapshots laid
// over the Sim (offline play never has a guild), so it needs no server or DB.
//
//   GAME_URL=http://localhost:5173 PREFIX=after node scripts/guild_ranks_shot.mjs
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
import { BROWSER_PATH } from './browser_path.mjs';
import { dismissEntryOverlays, enterOfflineGame } from './enter_offline_game.mjs';
import { suppressGpuNotice } from './lib/gpu_notice_suppress.mjs';

const GAME_URL = process.env.GAME_URL ?? 'http://localhost:5173';
const OUT = process.env.SHOTS_DIR ?? 'pr-shots';
const PREFIX = process.env.PREFIX ?? 'after';
const MOBILE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function seedGuild(legacy) {
  const sim = window.__game.sim;
  const bank = legacy
    ? ['bank']
    : [
        'bankDepositGold',
        'bankWithdrawGold',
        'bankDepositItems',
        'bankWithdrawItems',
        'bankDepositMaterials',
        'bankWithdrawMaterials',
      ];
  const crafter = legacy ? ['bank'] : ['bankDepositItems', ...bank.slice(4)];
  const member = (id, name, rank, level) => ({
    id,
    name,
    cls: 'warrior',
    level,
    realm: 'Claudemoon',
    activeTitle: null,
    online: true,
    rank,
    lastLogin: null,
    joinedAt: null,
  });
  const socialInfo = {
    friends: [],
    blocks: [],
    ignores: [],
    myPledge: null,
    guild: {
      id: 1,
      name: 'Gilded Vanguard',
      rank: 'leader',
      ranks: [
        { id: 'leader', name: '', perms: [] },
        { id: 'officer', name: '', perms: ['invite', 'remove', ...bank, 'officerChat', 'motd'] },
        { id: 'r1', name: 'Crafter', perms: crafter },
        {
          id: 'member',
          name: '',
          perms: legacy ? [] : ['bankDepositGold', 'bankDepositMaterials'],
        },
      ],
      motd: '',
      motdSetBy: '',
      members: [
        member(1, 'Aurelia', 'leader', 20),
        member(2, 'Borin', 'officer', 20),
        member(3, 'Celes', 'r1', 18),
        member(4, 'Dagny', 'member', 12),
      ],
      events: [],
      pledgeSettings: { enabled: true, minLevel: 1, note: '', newPlayerFriendly: false },
      pledges: [],
      tier: 0,
      memberCap: 100,
    },
  };
  const guildBankInfo = {
    treasury: 300000,
    slots: [
      { itemId: 'bone_fragments', count: 12 },
      { itemId: 'wolf_fang', count: 9 },
      { itemId: 'baked_bread', count: 5 },
    ],
    capacity: 30,
    generalCapacity: 30,
    materialsCapacity: 0,
    generalUsed: 3,
    materialsUsed: 0,
    purchasedSlots: 0,
    level: 3,
    nextLevelSlots: 100,
    socketsUnlocked: 1,
    socketBags: ['linen_pouch', null, null, null],
    nextSocketLevel: 6,
    canEdit: !legacy,
    ...(legacy ? {} : { rights: ['bankDepositGold', 'bankDepositMaterials'] }),
  };
  Object.defineProperty(sim, 'socialInfo', { configurable: true, value: socialInfo });
  Object.defineProperty(sim, 'guildBankInfo', { configurable: true, value: guildBankInfo });
  const banker = sim.entities.get(sim.bankerIds[0]);
  sim.player.pos = { ...banker.pos };
  sim.player.prevPos = { ...banker.pos };
  document.querySelector('.tut-skip')?.click();
}

async function shoot(page, selector, name, mobile) {
  const path = `${OUT}/${PREFIX}-${mobile ? 'mobile' : 'desktop'}-${name}.png`;
  const el = selector && (await page.$(selector));
  if (mobile || !el) await page.screenshot({ path });
  else await el.screenshot({ path });
  console.log('shot', path);
}

const press = (page, selector) =>
  page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) throw new Error(`missing ${s}`);
    el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  }, selector);

for (const mobile of [false, true]) {
  const browser = await puppeteer.launch({
    executablePath: BROWSER_PATH,
    headless: 'new',
    protocolTimeout: 400000,
    args: [
      '--window-size=1600,900',
      // Software rendering takes minutes to boot the world; a Mac has a GPU.
      ...(process.platform === 'darwin'
        ? ['--use-angle=metal']
        : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
    ],
    defaultViewport: mobile
      ? { width: 844, height: 390, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
      : { width: 1600, height: 900, deviceScaleFactor: 1 },
  });
  try {
    const page = await browser.newPage();
    page.on('pageerror', (e) => console.log('pageerror', e.message));
    await suppressGpuNotice(page);
    await page.evaluateOnNewDocument(() => {
      localStorage.setItem('woc_settings', JSON.stringify({ graphicsPreset: 1 }));
    });
    if (mobile) {
      await page.setUserAgent(MOBILE_UA);
      const cdp = await page.target().createCDPSession();
      await cdp.send('Emulation.setEmulatedMedia', {
        features: [
          { name: 'pointer', value: 'coarse' },
          { name: 'hover', value: 'none' },
        ],
      });
    }
    await page.goto(`${GAME_URL}/?boot=now`, { waitUntil: 'networkidle0', timeout: 120000 });
    await page.evaluate(() => {
      localStorage.setItem('woc_spawn_intro_seen:offline:warrior:Aurelia', '1');
    });
    // A cold dev server compiles the client for a while, and nothing in the page
    // says when its click handlers are wired: press until the menu opens.
    await page.waitForFunction(
      () => {
        const card = document.querySelector('#offline-select .mini-class[data-class="warrior"]');
        if (card?.getClientRects().length) return true;
        document.querySelector('#btn-offline')?.click();
        return false;
      },
      { timeout: 180000, polling: 1000 },
    );
    await enterOfflineGame(page, { charClass: 'warrior', charName: 'Aurelia', settleMs: 2500 });
    await page.waitForFunction(() => window.__game?.sim?.player, { timeout: 360000 });
    await page.evaluate(seedGuild, PREFIX === 'before');
    await sleep(1000);
    await dismissEntryOverlays(page);
    await page.evaluate(() => {
      document.querySelector('#tutorial-greeting button')?.click();
      document.querySelector('#tutorial-greeting')?.remove();
    });
    await page.evaluate(() => window.__game.hud.toggleSocial());
    await sleep(600);
    await press(page, '#social-window [data-tab="ranks"]');
    await sleep(600);
    await shoot(page, '#social-window', 'ranks', mobile);
    if (!mobile) {
      // The window resizes; past the card breakpoint the ranks are one table.
      await page.evaluate(() => {
        const win = document.querySelector('#social-window');
        Object.assign(win.style, { width: '1180px', maxWidth: 'none' });
      });
      await sleep(300);
      await shoot(page, null, 'ranks-wide', mobile);
    }
    if (mobile) {
      await page.evaluate(() => {
        document.querySelectorAll('.soc-ranks-table tbody tr')[2]?.scrollIntoView();
      });
      await sleep(300);
      await shoot(page, '#social-window', 'ranks-scrolled', mobile);
    }
    await page.evaluate(() => window.__game.hud.toggleSocial());
    await page.evaluate(() => window.__game.hud.openBank());
    await sleep(600);
    await press(page, '#bank-window .bank-tab[data-tab="guild"]');
    await sleep(600);
    await shoot(page, '#bank-window', 'guild-bank', mobile);
  } finally {
    await browser.close();
  }
}
