// Change-aware screenshot targets. Each target knows (a) which changed paths imply it
// (`when`, matched as path substrings) and (b) how to bring that screen up in the running
// offline client and which region to clip (`capture`). pr_screenshots.mjs maps a diff to
// the set of targets it implies and shoots exactly those, instead of a fixed tour.
//
// Adding coverage is one entry here, not a new script. Keep recipes offline-only (they
// drive window.__game directly: sim.addItem, hud.toggleBags/toggleMap, sim.player.pos).

import { dismissEntryOverlays } from './enter_offline_game.mjs';
import { hoardTideReviewTargets } from './lib/pr_shot_hoard_tide.mjs';
import { itemHistoryDoorTargets } from './lib/pr_shot_item_history.mjs';
import { masterwroughtReviewTargets } from './lib/pr_shot_masterwrought.mjs';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Poll up to ~10s for `selector` to report a non-zero layout size, checking every
// 500ms. Some windows (crafting: several icon-bearing rows) settle their layout
// noticeably slower than others in headless swiftshader; a fixed wait is either
// too short (flaky) or wastefully long, so this returns as soon as it is ready.
// The tutorial island's one-shot arrival greeting (#tutorial-greeting) spawns a
// beat after the reveal and sits over every window; a panel shot taken under it
// shows the greeting, not the panel. Wait for it briefly and dismiss it.
async function dismissArrivalGreeting(page) {
  if (await pollForSize(page, '#tutorial-greeting', 4, 500)) {
    await page.evaluate(() => {
      document.querySelector('#tutorial-greeting button')?.click();
      document.querySelector('#tutorial-greeting')?.remove();
    });
    await wait(200);
  }
}

async function pollForSize(page, selector, attempts = 20, intervalMs = 500) {
  for (let i = 0; i < attempts; i++) {
    await wait(intervalMs);
    const ready = await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el || getComputedStyle(el).display === 'none') return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    }, selector);
    if (ready) return true;
  }
  return false;
}

// Teleport-based recipes can raise the loading veil again after the shared
// entry flow has dismissed it. DOM geometry underneath that veil is real but
// not actionable, so interaction evidence must wait for the world paint that
// the player would actually receive.
async function awaitWorldPainted(page) {
  await page.waitForFunction(
    () => {
      const veil = document.getElementById('loading-screen');
      if (!veil) return true;
      const style = getComputedStyle(veil);
      return (
        style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0
      );
    },
    { timeout: 120000 },
  );
}

// The loading veil can rise more than once after a teleport (asset streaming
// re-arms it), and a clip taken under it shoots the curtain art. Wait until
// it has stayed hidden for a full streak, both before and after staging.
async function awaitVeilSettled(page, streakMs = 3000) {
  const deadline = Date.now() + 120000;
  let hiddenSince = null;
  while (Date.now() < deadline) {
    const hidden = await page.evaluate(() => {
      const veil = document.getElementById('loading-screen');
      if (!veil) return true;
      const style = getComputedStyle(veil);
      return (
        style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0
      );
    });
    if (!hidden) hiddenSince = null;
    else if (hiddenSince === null) hiddenSince = Date.now();
    else if (Date.now() - hiddenSince >= streakMs) return;
    await wait(250);
  }
  throw new Error('loading veil never settled');
}

// Seed the theme preset BEFORE the document loads (variant.beforeLoad), in string
// form because this script runs under tsx (keepNames breaks nested functions inside
// evaluate callbacks). Every themed variant seeds explicitly, never relies on a
// clean default: the harness profile's localStorage outlives page.close, so a
// prior variant's preset would silently leak into the next shot otherwise.
const themeSeed = (preset) => async (page) => {
  await page.evaluateOnNewDocument(
    `try { localStorage.setItem('woc_theme', JSON.stringify({ preset: '${preset}', custom: {} })); } catch {}`,
  );
};

// The band tooltip rig: the standing lowest graphics preset, plus the
// off-by-default item-level readout (Esc options), which is the line the
// Riftbound band ladder exists to make true. String form: this runs under tsx.
const riftBandRigSeed = async (page) => {
  await page.evaluateOnNewDocument(
    "try { localStorage.setItem('woc_settings', JSON.stringify({ graphicsPreset: 1, showItemLevel: true })); } catch {}",
  );
};

/** High-contrast theme plus the browser/OS forced-colors mode. Raw CDP is
 *  required because Puppeteer's media wrapper rejects this feature name on
 *  some bundled versions even though Chromium supports it. */
const forcedColorsThemeSeed = async (page) => {
  await themeSeed('highContrast')(page);
  const media = await page.createCDPSession();
  await media.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'forced-colors', value: 'active' }],
  });
};

// Seed the LOWEST graphics preset before the document loads, the same beforeLoad
// storage slot themeSeed uses and for the same reason: the renderer reads
// woc_settings.graphicsPreset during startup (tier choice gates preload), so a
// staging-time write lands too late. graphicsDefaultApplied rides along because
// main.ts otherwise probes the device on a first run and PERSISTS its own tier
// over the seed. A window/HUD shot is evidence about the DOM, never about render
// fidelity, so tier 1 is what it should cost: less to software-render under
// SwiftShader on a host that usually has other work on it.
/** The report's state: the target frame dragged off its stock seat (a
 *  persisted position, the same key a real drag writes) with the
 *  targetAurasBelowFrame setting on. On the base branch the setting is unknown
 *  and ignored, so the same seed shoots the before leg: strip above the frame.
 *  The layout-reset epoch is stamped too, or the one-shot reset
 *  (src/ui/frame_pos_reset.ts) wipes the seeded position on first boot. */
const targetAurasBelowSeed = async (page) => {
  await lowGraphicsSeed(page);
  await page.evaluateOnNewDocument(
    `try { const k = 'woc_settings'; const s = JSON.parse(localStorage.getItem(k) || '{}'); s.targetAurasBelowFrame = true; localStorage.setItem(k, JSON.stringify(s)); localStorage.setItem('woc_layout_reset_epoch', '1'); localStorage.setItem('woc_target_frame_pos', JSON.stringify({ left: 320, top: 140 })); } catch {}`,
  );
};

/** The same setting ON, but the frame left on its STOCK seat (no persisted
 *  position): the case a player report raised, where the below-frame strip
 *  used to paint across the action bar. The epoch stamp keeps the one-shot
 *  layout reset from running mid-capture; no position is written. */
const targetAurasBelowStockSeed = async (page) => {
  await lowGraphicsSeed(page);
  await page.evaluateOnNewDocument(
    `try { const k = 'woc_settings'; const s = JSON.parse(localStorage.getItem(k) || '{}'); s.targetAurasBelowFrame = true; s.showNameplateDots = true; localStorage.setItem(k, JSON.stringify(s)); localStorage.setItem('woc_layout_reset_epoch', '1'); localStorage.removeItem('woc_target_frame_pos'); } catch {}`,
  );
};

/** Seeds the local player's own debuffs on the nearest hostile training dummy,
 *  one of them a five-stack Armor Shear in the exact record shape the sim's
 *  sunder effect applies (src/sim/combat/effect_dispatch.ts), stands the player
 *  beside it and targets it. Seeded, not cast: the claims these shots carry
 *  are about where the strip hangs and whether a stack count is drawn, never
 *  about how the aura came to exist (the target-aura-side precedent). */
async function stageStackedTargetDebuffs(page) {
  const staged = await page.evaluate(() => {
    const game = window.__game;
    const sim = game?.sim;
    const player = sim?.player;
    if (!game || !sim || !player) return { ok: false, reason: 'offline world is unavailable' };
    const dummy = [...sim.entities.values()].find(
      (e) => e.templateId === 'training_dummy' && !e.dead && e.hostile,
    );
    if (!dummy) return { ok: false, reason: 'hostile training dummy is unavailable' };
    player.pos.x = dummy.pos.x - 4;
    player.pos.y = dummy.pos.y;
    player.pos.z = dummy.pos.z;
    player.prevPos = { ...player.pos };
    // Face plus x, straight at the dummy, with the chase camera on the same
    // heading so its plate sits mid-frame.
    player.facing = Math.PI / 2;
    game.input.camYaw = player.facing;
    game.input.camDist = 6;
    sim.rebucket?.(player);
    dummy.auras.length = 0;
    const auras = [
      ['sunder_armor', 'Armor Shear', 'sunder', 600, 40, 'physical', 5],
      ['rend', 'Rend', 'dot', 120, 20, 'physical', undefined],
      ['moonfire', 'Moonfire', 'dot', 120, 30, 'arcane', undefined],
      ['crippling_poison', 'Crippling Poison', 'slow', 600, 50, 'nature', 2],
    ];
    for (const [id, name, kind, remaining, value, school, stacks] of auras) {
      dummy.auras.push({
        id,
        name,
        kind,
        remaining,
        duration: remaining,
        value,
        sourceId: player.id,
        school,
        ...(stacks === undefined ? {} : { stacks }),
      });
    }
    sim.targetEntity(dummy.id, player.id);
    return { ok: true, dummyId: dummy.id };
  });
  if (!staged.ok) throw new Error(staged.reason);
  await waitForCurtainStreak(page);
  await page.waitForFunction(
    () => {
      const strip = document.getElementById('tf-debuffs');
      const frame = document.getElementById('target-frame');
      if (!strip || !frame) return false;
      return getComputedStyle(frame).display !== 'none' && strip.children.length > 0;
    },
    { timeout: 30000, polling: 200 },
  );
  await sweepOverlays(page, 4);
  await wait(900);
  return staged.dummyId;
}

const lowGraphicsSeed = async (page) => {
  await page.evaluateOnNewDocument(
    `try { const k = 'woc_settings'; const s = JSON.parse(localStorage.getItem(k) || '{}'); s.graphicsPreset = 1; s.graphicsDefaultApplied = true; localStorage.setItem(k, JSON.stringify(s)); } catch {}`,
  );
};

/** Wait until #loading-screen has stayed hidden for `streakMs` straight (the
 *  curtain can rise again a beat after a scripted teleport, and a single
 *  hidden read races the compositor). */
async function waitForCurtainStreak(page, streakMs = 3000, timeoutMs = 90000) {
  const start = Date.now();
  let hiddenSince = null;
  while (Date.now() - start < timeoutMs) {
    const hidden = await page.evaluate(
      () => !document.querySelector('#loading-screen')?.classList.contains('visible'),
    );
    if (!hidden) hiddenSince = null;
    else if (hiddenSince === null) hiddenSince = Date.now();
    else if (Date.now() - hiddenSince >= streakMs) return;
    await wait(250);
  }
  throw new Error('loading curtain never settled');
}

// A stored Advanced mix that a Low player lands on by flipping one dial (Character
// Detail to High): the Low seed (every ladder dial at its floor, Dynamic Lights and
// Particle Effects at High as Low seeds them) plus that one flip. graphicsPreset 5 is PRESET_ADVANCED
// and the dials are the GRAPHICS_REBUILD_KEYS ladders (src/game/graphics_rebuild_core.ts).
// The panel must display the STORED floors after a reload, never the High/Full/On
// defaults a partial boot-time capture leaked in.
const advancedLowMixSeed = async (page) => {
  await page.evaluateOnNewDocument(
    `try { const k = 'woc_settings'; const s = JSON.parse(localStorage.getItem(k) || '{}'); Object.assign(s, { graphicsPreset: 5, graphicsDefaultApplied: true, terrainDetail: 0, foliageDensity: 0, surfaceDetail: 0, effectsQuality: 0, shadowQuality: 0, antiAliasing: 0, bloomQuality: 0, ambientOcclusion: 0, viewDistance: 0, waterQuality: 0, characterDetail: 1, dynamicLights: 1, particleEffects: 1 }); localStorage.setItem(k, JSON.stringify(s)); } catch {}`,
  );
};

// The standing lowest preset, plus the Spell Effects switch at the value a
// variant names (the option is new, so a base checkout ignores the key).
const spellEffectsSeed = (on) => async (page) => {
  await page.evaluateOnNewDocument(
    `try { const k = 'woc_settings'; const s = JSON.parse(localStorage.getItem(k) || '{}'); s.graphicsPreset = 1; s.graphicsDefaultApplied = true; s.spellEffects = ${on}; localStorage.setItem(k, JSON.stringify(s)); } catch {}`,
  );
};

// Controller layout evidence needs the cross hotbar enabled, PlayStation glyphs,
// and the reported remap already staged: Cross jumps while Triangle is unbound.
// The Frame Rate Limit row at 30, on the standing lowest preset, so its status
// line (the rate really obtained on this display) is part of the shot.
const frameRateLimitSeed = async (page) => {
  await page.evaluateOnNewDocument(
    `try { const k = 'woc_settings'; const s = JSON.parse(localStorage.getItem(k) || '{}'); s.graphicsPreset = 1; s.graphicsDefaultApplied = true; s.frameRateCap = 3; localStorage.setItem(k, JSON.stringify(s)); } catch {}`,
  );
};

// Seed before boot so both the manager and the options painter read one state.
const controllerRemapSeed = async (page) => {
  await lowGraphicsSeed(page);
  await page.evaluateOnNewDocument(
    `try {
       const settingsKey = 'woc_settings';
       const settings = JSON.parse(localStorage.getItem(settingsKey) || '{}');
       settings.gamepadCrossHotbar = true;
       settings.gamepadGlyphStyle = 2;
       localStorage.setItem(settingsKey, JSON.stringify(settings));
       localStorage.setItem('woc_gamepad', JSON.stringify({ 0: 'jump', 3: 'none' }));
     } catch {}`,
  );
};

// --- The touch HUD tiers -----------------------------------------------------
// The touch rework ships two visibly different layouts and pr_screenshots'
// `mobile: true` emulation is one fixed phone box, so a tier frame restates its
// own metrics here. resolveMobileHudLayout picks the tier from them: 402px of
// height sits at or under the compact ceiling (a landscape phone), and 1180x820
// clears both tablet gates (short side and width).
const TOUCH_TIERS = {
  compact: { width: 874, height: 402, deviceScaleFactor: 2, tierClass: 'hud-mobile-compact' },
  tablet: { width: 1180, height: 820, deviceScaleFactor: 2, tierClass: 'hud-mobile-tablet' },
};

/** Both tiers as pr_screenshots variants: touch emulation and the phone UA from
 *  the first byte (so the client boots into touch mode), the lowest graphics
 *  preset, and the tier the capture re-measures the viewport to. */
const TOUCH_TIER_VARIANTS = [
  {
    key: 'compact-874x402',
    tier: 'compact',
    mobile: true,
    charClass: 'warrior',
    charName: 'Thorgar',
    beforeLoad: lowGraphicsSeed,
  },
  {
    key: 'tablet-1180x820',
    tier: 'tablet',
    mobile: true,
    charClass: 'warrior',
    charName: 'Thorgar',
    beforeLoad: lowGraphicsSeed,
  },
];

/** Past RADIAL_REVEAL_MS (180) with slack for a software-GL main thread. */
const TOUCH_REVEAL_HOLD_MS = 500;

/** Re-measure the page to one touch tier and wait until the HUD agrees. */
async function enterTouchTier(page, tierKey) {
  const tier = TOUCH_TIERS[tierKey];
  if (!tier) throw new Error(`unknown touch tier ${tierKey}`);
  // Both halves are load-bearing: setViewport keeps PUPPETEER's own idea of the
  // box in sync (the screenshot and the clip clamp are computed from it), and the
  // raw CDP override adds the screenWidth/screenHeight puppeteer omits, without
  // which headless fit-scales the page instead of honoring the metrics.
  await page.setViewport({
    width: tier.width,
    height: tier.height,
    deviceScaleFactor: tier.deviceScaleFactor,
    isMobile: true,
    hasTouch: true,
  });
  const cdp = await page.createCDPSession();
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: tier.width,
    height: tier.height,
    deviceScaleFactor: tier.deviceScaleFactor,
    mobile: true,
    screenWidth: tier.width,
    screenHeight: tier.height,
    positionX: 0,
    positionY: 0,
  });
  await cdp.send('Emulation.resetPageScaleFactor').catch(() => {});
  await page.evaluate(() => {
    document.body.classList.add('mobile-touch', 'game-active');
    window.dispatchEvent(new Event('resize'));
  });
  // The tier class AND a laid-out ring button, so nothing is measured while the
  // HUD is still reflowing into the new box.
  await page.waitForFunction(
    (cls) => {
      if (!document.body.classList.contains(cls)) return false;
      const slot = document.querySelector('#mobile-action-ring .mobile-action-slot');
      return !!slot && slot.getBoundingClientRect().width > 0;
    },
    { timeout: 30000, polling: 200 },
    tier.tierClass,
  );
  await wait(700);
}

/** The world behind every touch frame: a levelled character (so the ring pages
 *  and the radial carry real abilities), a bag of consumables (so the row has
 *  something to show) and one accepted quest (so the top band does). */
async function stageTouchWorld(page) {
  await dismissEntryOverlays(page);
  const staged = await page.evaluate(() => {
    document.querySelector('.gpu-notice-dismiss')?.click();
    document.querySelector('#gpu-notice')?.remove();
    const sim = window.__game?.sim;
    if (!sim?.player) return { ok: false, reason: 'offline world unavailable' };
    sim.setPlayerLevel?.(20);
    const consumables = [
      'healing_potion',
      'minor_healing_potion',
      'minor_mana_potion',
      'elixir_of_the_bear',
      'baked_bread',
      'spring_water',
    ];
    for (const id of consumables) sim.addItem?.(id, 5);
    // acceptQuest enforces the giver's proximity gate, so step onto Foreman
    // Odell, take it, and step back to where the shot is framed.
    const p = sim.player;
    const home = { x: p.pos.x, z: p.pos.z };
    let giver = null;
    for (const e of sim.entities?.values?.() ?? []) {
      if (e?.templateId === 'foreman_odell') giver = e;
    }
    if (giver?.pos) {
      p.pos.x = giver.pos.x;
      p.pos.z = giver.pos.z;
      sim.acceptQuest?.('q_prof_intro');
      p.pos.x = home.x;
      p.pos.z = home.z;
      p.prevPos = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
    }
    return { ok: true, quest: sim.questState?.('q_prof_intro') ?? 'none' };
  });
  if (!staged.ok) throw new Error(staged.reason);
  await wait(1500);
  await dismissEntryOverlays(page);
  // The level jump celebrates (a deed plate crosses the middle of the frame),
  // which is staging noise rather than anything these frames are about.
  await page.evaluate(() => {
    const banner = document.querySelector('#banner');
    if (banner) banner.style.opacity = '0';
  });
  return staged;
}

/** Viewport centre of the first element matching `selector`, or null when it is
 *  missing or has no box. */
async function touchPoint(page, selector) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return null;
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  }, selector);
}

/** One finger down on `selector`, held past the reveal timer and LEFT DOWN. The
 *  radial, its scrim and the ring's receded state all live exactly as long as
 *  the finger does, so the frame has to be taken with the touch still active;
 *  every tier variant owns its own page, which pr_screenshots closes right
 *  after the shot. */
async function holdOpen(page, selector, holdMs = TOUCH_REVEAL_HOLD_MS) {
  const pt = await touchPoint(page, selector);
  if (!pt) throw new Error(`no live touch target for ${selector}`);
  const touch = await page.touchscreen.touchStart(pt.x, pt.y);
  await wait(holdMs);
  return touch;
}

/** holdOpen, then carry the SAME finger onto one revealed item, so the row's
 *  live item (and the caption that names it) is what the frame shows. */
async function dragOpen(page, anchorSelector, itemSelector, holdMs = TOUCH_REVEAL_HOLD_MS) {
  const touch = await holdOpen(page, anchorSelector, holdMs);
  const item = await touchPoint(page, itemSelector);
  if (!item) throw new Error(`no live row item for ${itemSelector}`);
  await touch.move(item.x, item.y);
  await wait(400);
  return touch;
}

/** dragOpen, then RELEASE on the item, which is how the gesture path chooses:
 *  the pick runs on the release and the row closes behind it. */
async function dragPick(page, anchorSelector, itemSelector, holdMs = TOUCH_REVEAL_HOLD_MS) {
  const touch = await dragOpen(page, anchorSelector, itemSelector, holdMs);
  await touch.end();
  await wait(400);
}

/** A real tap through the input pipeline: these controls are pointer-bound, so a
 *  synthetic element.click() never reaches them. */
async function tapEl(page, selector) {
  const pt = await touchPoint(page, selector);
  if (!pt) throw new Error(`no live tap target for ${selector}`);
  await page.touchscreen.tap(pt.x, pt.y);
}

/** Wait for the surface a frame exists to show, and fail loudly when it never
 *  comes up rather than shooting a resting HUD that looks like a successful
 *  capture. POLLED, not probed once: the reveal is a page-side timer, and a
 *  software-GL main thread can hold it well past its 180ms. */
async function expectOpen(page, selector, attempts = 20, intervalMs = 400) {
  for (let i = 0; i < attempts; i++) {
    if (await page.evaluate((sel) => !!document.querySelector(sel), selector)) return;
    await wait(intervalMs);
  }
  throw new Error(`${selector} never opened`);
}

// Teleport onto the Merchant's stall (zone1, {0, 11.5}) so marketOpen's proximity gate
// passes, then open the Browse tab. Shared by the market filter-chrome targets below.
//
// Two deliberate display writes, mirroring the market-window target: #market-window is
// forced hidden FIRST so pollForSize cannot pass on a window that was already up (only
// openMarket's own display:flex clears it), and #bags is hidden because the market docks
// its companion alongside and, on mobile, over the top of it.
async function openMarketBrowse(page) {
  await page.evaluate(() => {
    const p = window.__game?.sim?.player;
    if (p?.pos) {
      p.pos.x = 0;
      p.pos.z = 11.5;
    }
    const el = document.querySelector('#market-window');
    if (el) el.style.display = 'none';
    window.__game?.hud?.openMarket?.();
    const bags = document.querySelector('#bags');
    if (bags) bags.style.display = 'none';
  });
  return pollForSize(page, '#market-window');
}

// Open the Esc game menu at its root. The window is force-hidden first so the
// toggle is deterministic regardless of prior state, the same trick the bags
// target uses, and the one-shot tutorial greeting (Ferryman Odo) is dismissed by
// its own button, the way a player does, so it never sits over the clip.
async function openGameMenu(page) {
  await page.evaluate(() => {
    document.querySelector('#tutorial-greeting button')?.click();
    const el = document.querySelector('#options-menu');
    if (el) el.style.display = 'none';
    window.__game?.hud?.toggleOptionsMenu?.();
  });
  await wait(400);
  return pollForSize(page, '#options-menu .opt-list');
}

// Open Esc options -> Interface -> the given tab by CLICKING the rendered controls
// rather than reaching past them, so the shot proves the row is reachable the way a
// player reaches it. The main-menu row is found by its data-menu-action hook (the
// sub-view id options_main_menu.ts stamps on every plate), never by index: the
// list's order shifts by host (the Unlock Interface row leads on desktop only).
// tabIndex indexes INTERFACE_TAB_ORDER (general, frames, chat, combat).
async function openInterfaceTab(page, tabIndex) {
  await openGameMenu(page);
  await page.evaluate(() => {
    document.querySelector('#options-menu .opt-btn[data-menu-action="interface"]')?.click();
  });
  await wait(400);
  await page.evaluate((i) => {
    document.querySelectorAll('#options-menu .opt-tab')[i]?.click();
  }, tabIndex);
  return pollForSize(page, '#options-menu');
}

// Frames is the 2nd tab (the Edit Frames entry row moved there when the tab was
// minted); Combat the 4th, where the aura-track and Target dots toggles live; Chat
// the 3rd, where the profanity filter row lives.
const openInterfaceFramesTab = (page) => openInterfaceTab(page, 1);
const openInterfaceChatTab = (page) => openInterfaceTab(page, 2);
const openInterfaceCombatTab = (page) => openInterfaceTab(page, 3);

// Press the real "Unlock interface" button (the first row of the Frames tabpanel,
// which interfaceUnlockRow appends ahead of the declarative list), then close the
// menu so the loosened HUD is what the camera sees.
async function unlockInterfaceThroughTheOption(page) {
  await openInterfaceFramesTab(page);
  await page.evaluate(() => {
    document.querySelector('#interface-tabpanel .set-row button')?.click();
  });
  await wait(300);
  await page.evaluate(() => window.__game?.hud?.toggleOptionsMenu?.());
  await wait(500);
}

// The home page's global board is a REST read (`/api/leaderboard?scope=global...`),
// and a screenshot host has no populated realm behind it, so answer that one request
// with a representative cross-realm page before the document loads. Everything after
// the fetch is the real code path: Api.leaderboard, the board module, the stylesheet.
// Installed via evaluateOnNewDocument, in string form because this script runs under
// tsx (whose keepNames rewrite breaks nested functions inside an evaluate callback).
async function stubGlobalLeaderboardFetch(page) {
  const leaders = [
    {
      rank: 1,
      name: 'Zyzz',
      cls: 'warrior',
      level: 20,
      lifetimeXp: 5200000,
      prestigeRank: 2,
      guild: 'Monarchs',
      realm: 'Claudemoon',
    },
    {
      rank: 2,
      name: 'Aldwin',
      cls: 'mage',
      level: 20,
      lifetimeXp: 4100000,
      prestigeRank: 0,
      guild: 'Monarchs',
      realm: 'Claudemoon',
    },
    {
      rank: 3,
      name: 'Selene',
      cls: 'priest',
      level: 19,
      lifetimeXp: 3650000,
      prestigeRank: 0,
      guild: 'Dawnward Company',
      realm: 'Duskhold',
    },
    {
      rank: 4,
      name: 'Brightoak',
      cls: 'druid',
      level: 19,
      lifetimeXp: 2900000,
      prestigeRank: 0,
      realm: 'Claudemoon',
    },
    {
      rank: 5,
      name: 'Morgatha',
      cls: 'warlock',
      level: 18,
      lifetimeXp: 2450000,
      prestigeRank: 0,
      guild: 'Ashen Pact',
      realm: 'Duskhold',
    },
  ].map((r) => ({ ...r, virtualLevel: 12, title: null }));
  await page.evaluateOnNewDocument(`(() => {
    const leaders = ${JSON.stringify(leaders)};
    const real = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url = String(typeof input === 'string' ? input : (input && input.url) || '');
      if (url.indexOf('/api/leaderboard') !== -1) {
        return Promise.resolve(new Response(JSON.stringify({ leaders }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }));
      }
      return real(input, init);
    };
  })()`);
}

// The desktop auto-update card only exists inside the Electron shell: an
// Electron user agent turns the DESKTOP_APP gate on and a wocDesktop bridge
// stub (installed before the document loads) captures the update callback at
// window.__updateEventCb so the capture recipe can replay the shell's
// whitelisted payloads. Absolute https fetches short-circuit to an empty JSON
// body: with the Electron UA the client targets the baked production API
// origin, and a screenshot host has no business calling the live site.
// String-form for the same tsx keepNames reason as the leaderboard stub above.
async function stubDesktopUpdateBridge(page) {
  await page.setUserAgent(
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) WorldOfClaudeCraft/0.0.0 Chrome/128.0.0.0 Electron/34.0.0 Safari/537.36',
  );
  await page.evaluateOnNewDocument(`(() => {
    window.wocDesktop = {
      openBrowserLogin: () => Promise.resolve(),
      takeLoginCode: () => Promise.resolve(null),
      onLoginCode: () => () => {},
      setShellStrings: () => Promise.resolve(null),
      onUpdateEvent: (cb) => { window.__updateEventCb = cb; return () => {}; },
      installUpdate: () => Promise.resolve(null),
    };
    const real = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url = String(typeof input === 'string' ? input : (input && input.url) || '');
      if (url.indexOf('https://') === 0) {
        return Promise.resolve(new Response('{}', {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }));
      }
      return real(input, init);
    };
  })()`);
}

// The landing-header wishlist shares space with the borderless desktop shell's
// Exit Game control. Seed the exact host shape which reveals that control and
// choose German, whose longer navigation/action labels exercise the supported
// compact desktop boundary in the screenshot rather than only in geometry tests.
async function stubBorderlessDesktopBridge(page) {
  await lowGraphicsSeed(page);
  await stubDesktopUpdateBridge(page);
  await page.evaluateOnNewDocument(`(() => {
    try { localStorage.setItem('locale', 'de_DE'); } catch {}
    Object.assign(window.wocDesktop, {
      getDisplayMode: () => Promise.resolve('borderless'),
      quitApp: () => Promise.resolve(true),
    });
  })()`);
}

// ---------------------------------------------------------------------------
// The Reliquary HUD tracker (#reliquary-tracker) bring-up, shared by every
// variant of the reliquary-tracker target below. The strip paints only when it
// HAS lines, so a capture has to earn them the way a player does: fill a few
// pages part-way, then pin them through the window's own pin buttons (the real
// path, storage and repaint included) rather than poking the view core.
// ---------------------------------------------------------------------------

/** Pages the capture pins. Under RELIQUARY_TRACK_CAP on purpose, so the shot
 *  shows a tracked set rather than the cap refusal. */
const RELIQUARY_TRACKER_PINS = 3;

/** Share of a page's item relics to grant, so every tracked line shows a
 *  PARTIAL bar: an empty one proves nothing and a full one illuminates the
 *  page, which retires it from the strip. */
const RELIQUARY_TRACKER_FILL = 0.5;

/** Wipe the per-character pin store before the document loads. The harness
 *  profile's localStorage outlives page.close, so an earlier variant's pins
 *  would otherwise decide what the next one shows, and the pin control is a
 *  TOGGLE: a second click on an already-pinned page unpins it. */
async function clearReliquaryPins(page) {
  await page.evaluateOnNewDocument(
    `try { for (const k of Object.keys(localStorage)) { if (k.indexOf('woc_reliquary_pins') === 0) localStorage.removeItem(k); } } catch {}`,
  );
}

/** Seed the LOW graphics preset before the document loads (the capture rule:
 *  every rig shoots the lowest preset so shots stay comparable across
 *  machines; only deliberate gfx-comparison shots keep their own preset).
 *  Merges over any existing woc_settings so unrelated persisted options
 *  survive; graphicsPreset 1 is PRESET_LOW in src/render/gfx.ts. The applied
 *  marker makes this an explicit choice, so first-run detection cannot replace
 *  the capture tier after boot. */
/** The mobile frame a variant shoots at.
 *
 *  844x390 is the house frame. A variant may name a DIFFERENT short-phone size
 *  when the change it documents is about the height budget itself: the Bank
 *  Storage phase 18 footer overflow is 30px worse at 740x360 than at 844x390,
 *  and one frame cannot show a range. Only width and height are overridable; the
 *  touch flags, the scale factor and the UA stay the house frame's, or two legs
 *  would differ in more than the thing being compared.
 *
 *  It lives HERE rather than in pr_screenshots.mjs, which launches a browser at
 *  import time and can never be imported by a test. The target table declaring
 *  a viewport proves nothing about whether the RUNNER applies it, and reading
 *  the wrong property there would silently shoot two identical house frames in
 *  the phase whose whole evidence is that the shorter one differs. */
export function resolveMobileViewport(variant) {
  const { width = 844, height = 390 } = variant?.viewport ?? {};
  return { width, height };
}

/** Colorblind Mode (Options > Interface) on top of the lowest preset: the
 *  Nythraxis hazard palette comparison seeds the switch the same way the
 *  preset is seeded, before the document loads. */
export async function seedLowGraphicsPresetColorblind(page) {
  await page.evaluateOnNewDocument(
    `try { const s = JSON.parse(localStorage.getItem('woc_settings') ?? '{}') || {}; s.graphicsPreset = 1; s.graphicsDefaultApplied = true; s.colorblindMode = true; localStorage.setItem('woc_settings', JSON.stringify(s)); } catch {}`,
  );
}

export async function seedLowGraphicsPreset(page) {
  await page.evaluateOnNewDocument(
    `try { const s = JSON.parse(localStorage.getItem('woc_settings') ?? '{}') || {}; s.graphicsPreset = 1; s.graphicsDefaultApplied = true; localStorage.setItem('woc_settings', JSON.stringify(s)); } catch {}`,
  );
}

/** Dismiss the tutorial-island greeting dialog if it has spawned: standalone
 *  pages enter at The Proving Shore, where Ferryman Odo's greeting pops a few
 *  beats after entry and would overlap (or swallow the clicks of) any staged
 *  window shot. Click its own confirm so the dismissal is the real path. */
async function dismissTutorialGreeting(page) {
  await page.evaluate(() => {
    for (const id of ['tutorial-greeting', 'profession-tutorial']) {
      const popup = document.getElementById(id);
      popup?.querySelector('button')?.click();
      popup?.remove();
    }
  });
  await wait(200);
}

/** The staged skill some recipes write crosses a profession tier, and the
 *  first-tier tutorial pops a variable beat LATER than any single dismissal:
 *  a one-shot clear races it and the shot then shows the tutorial, not the
 *  window under it. Sweep for the whole settle window instead. */
async function dismissTutorialGreetingUntilSettled(page, attempts = 8) {
  for (let i = 0; i < attempts; i++) {
    await dismissTutorialGreeting(page);
    const gone = await page.evaluate(
      () =>
        !document.getElementById('tutorial-greeting') &&
        !document.getElementById('profession-tutorial'),
    );
    if (gone && i >= 3) return;
    await wait(300);
  }
}

/** Deliberate MEDIUM leg for treatments hidden below the medium effects tier
 *  (renderer gates like gfxTierAtLeast(GFX.effectsTier, 'medium')). Preset 2 is
 *  the LOWEST numeric preset whose tier passes such a gate (gfx.ts
 *  tierFromHints maps 2 to 'medium', and an explicit stored preset is honored
 *  even on software GL), so this stays as close to the standing lowest-preset
 *  rule as the subject allows. */
async function seedMediumGraphicsPreset(page) {
  await page.evaluateOnNewDocument(
    `try { const s = JSON.parse(localStorage.getItem('woc_settings') ?? '{}') || {}; s.graphicsPreset = 2; s.graphicsDefaultApplied = true; localStorage.setItem('woc_settings', JSON.stringify(s)); } catch {}`,
  );
}

/** A distinctive authored look for the composed-portrait shots, seeded into the
 *  creator draft (src/main.ts MODULAR_APPEARANCE_KEY) the offline quick-start
 *  reads, on top of the lowest graphics preset. */
async function seedComposedLookOnLowPreset(page) {
  await seedLowGraphicsPreset(page);
  await page.evaluateOnNewDocument(
    `try { localStorage.setItem('woc.modularAppearance', JSON.stringify({ gender: 'female', hair: 'curlycap', skinHue: 25, skinSat: 0.55, skinLight: 0.32, hairHue: 285, hairSat: 0.55, hairLight: 0.45, lashes: true })); } catch {}`,
  );
}

/** Persist the "Current / Max (Percent)" health text mode (4) for the player and
 *  target frames before boot, on top of the lowest graphics preset. */
async function seedHealthTextPercentMode(page) {
  await seedLowGraphicsPreset(page);
  await page.evaluateOnNewDocument(
    `try { const s = JSON.parse(localStorage.getItem('woc_settings') ?? '{}') || {}; s.playerFrameHealthText = 4; s.targetFrameHealthText = 4; localStorage.setItem('woc_settings', JSON.stringify(s)); } catch {}`,
  );
}

/** Deliberate HIGH comparison leg for identity-versus-bloom evidence. */
async function seedHighGraphicsPreset(page) {
  await page.evaluateOnNewDocument(
    `try { const s = JSON.parse(localStorage.getItem('woc_settings') ?? '{}') || {}; s.graphicsPreset = 3; s.graphicsDefaultApplied = true; localStorage.setItem('woc_settings', JSON.stringify(s)); } catch {}`,
  );
}

async function seedClassicOnLowPreset(page) {
  await seedLowGraphicsPreset(page);
  await themeSeed('classic')(page);
}

async function seedClassicOnHighPreset(page) {
  await seedHighGraphicsPreset(page);
  await themeSeed('classic')(page);
}

/** Parchment on the low preset: the light-panel acid test for inspect and picker metal. */
async function seedParchmentOnLowPreset(page) {
  await seedLowGraphicsPreset(page);
  await themeSeed('parchment')(page);
}

/** Forced colors on the low preset, with both browser and authored contrast. */
async function seedForcedColorsOnLowPreset(page) {
  await seedLowGraphicsPreset(page);
  await forcedColorsThemeSeed(page);
}

/** The tracker variants need BOTH pre-load seeds: the pin-store wipe and the
 *  low preset (a variant carries one beforeLoad, so this composes the pair). */
async function clearPinsOnLowPreset(page) {
  await clearReliquaryPins(page);
  await seedLowGraphicsPreset(page);
}

/** The recipe-tracker twin: wipe the per-character recipe pin store (the pin
 *  chip is a TOGGLE, so a prior variant's pins would flip off) and seed the
 *  low preset before the document loads. */
async function clearRecipePinsOnLowPreset(page) {
  await page.evaluateOnNewDocument(
    `try { for (const k of Object.keys(localStorage)) { if (k.indexOf('woc_recipe_pins') === 0) localStorage.removeItem(k); } } catch {}`,
  );
  await seedLowGraphicsPreset(page);
}

/** Recipes the capture pins, under RECIPE_TRACK_CAP so the shot shows a
 *  tracked set rather than the cap refusal. */
const RECIPE_TRACKER_PINS = 3;

/** Open the crafting window with a PARTIAL reagent grant (so every tracked
 *  line shows a mix of farmed and missing materials), then pin the first few
 *  recipes through the window's own pin chips: the real path, storage and
 *  tracker repaint included, never the view core. Leaves the window open. */
async function pinRecipeTrackerRecipes(page) {
  await page.evaluate(() => {
    document.querySelector('#gpu-notice')?.remove();
    // The island's greeting note would sit over both the window and the
    // strip; dismiss it through its own control.
    document
      .getElementById('tutorial-greeting')
      ?.querySelector('[data-close], [data-skip]')
      ?.click();
    const sim = window.__game?.sim;
    for (const [id, n] of [
      ['linen_scrap', 3],
      ['silverleaf_herb', 1],
      ['bone_fragments', 1],
    ]) {
      try {
        sim?.addItem(id, n);
      } catch {}
    }
    const el = document.querySelector('#crafting-window');
    if (el) el.style.display = 'none';
    window.__game?.hud?.toggleCrafting?.();
  });
  const open = await pollForSize(page, '#crafting-window');
  if (!open) throw new Error('crafting window did not open');
  const pinned = await page.evaluate((limit) => {
    const chips = Array.from(
      document.querySelectorAll('#crafting-window .crafting-pin-chip'),
    ).filter((c) => c.getAttribute('aria-pressed') !== 'true');
    let n = 0;
    for (const chip of chips) {
      if (n >= limit) break;
      chip.click();
      n++;
    }
    return n;
  }, RECIPE_TRACKER_PINS);
  if (pinned === 0) throw new Error('no crafting pin chip to click');
  await wait(400);
}

/** Open The Reliquary on the Conquerors shelf and return its page ids in shelf
 *  order. That shelf is item-only, which is what makes the partial fill below
 *  predictable (marks, mounts, titles and skins live in other stores). */
async function openReliquaryConquerorsShelf(page) {
  await page.evaluate(() => {
    document.querySelector('#gpu-notice')?.remove();
    document.querySelector('.camera-prompt-confirm')?.click();
    window.__game?.hud?.openReliquary?.();
  });
  const opened = await pollForSize(page, '#reliquary-window');
  if (!opened) throw new Error('reliquary window did not open');
  await page.evaluate(() => {
    document.querySelector('#reliquary-window [data-nav="conquerors"]')?.click();
  });
  await wait(300);
  return page.evaluate(() =>
    [...document.querySelectorAll('#reliquary-window .reliquary-page-row')].map(
      (row) => row.dataset.page,
    ),
  );
}

/** Grant part of one page's item relics by reading the page detail's OWN cells
 *  (data-cell-id / data-cell-kind), never a hard-coded relic list that content
 *  re-authoring would rot, then return to the shelf. Returns how many landed. */
async function fillReliquaryPagePartway(page, pageId) {
  await page.evaluate((id) => {
    document.querySelector(`#reliquary-window [data-page="${id}"]`)?.click();
  }, pageId);
  await wait(250);
  const granted = await page.evaluate((fraction) => {
    const cells = [...document.querySelectorAll('#reliquary-window .reliquary-cell')];
    const missing = [];
    for (const cell of cells) {
      if (cell.dataset.cellKind === 'item' && cell.dataset.cellOwned === '0') missing.push(cell);
    }
    // itemsDiscovered is the set every completion read folds; the offline Sim
    // hands out the live object, so adding to it is exactly what a real find
    // does minus the event.
    const discovered = window.__game?.sim?.deedStats?.itemsDiscovered;
    const want = Math.min(missing.length, Math.max(1, Math.round(cells.length * fraction)));
    let count = 0;
    for (const cell of missing) {
      if (count >= want) break;
      const relicId = cell.dataset.cellId;
      if (!relicId) continue;
      discovered?.add(relicId);
      count++;
    }
    document.querySelector('#reliquary-window [data-back]')?.click();
    return count;
  }, RELIQUARY_TRACKER_FILL);
  await wait(250);
  return granted;
}

/** Fill and pin RELIQUARY_TRACKER_PINS pages, leaving the window OPEN on the
 *  shelf list with its pin buttons in their pinned state. Small pages first, so
 *  every bar reads as progress rather than a sliver on a thirty-slot page. */
async function pinReliquaryTrackerPages(page) {
  const pageIds = await openReliquaryConquerorsShelf(page);
  if (pageIds.length === 0) throw new Error('reliquary shelf listed no pages');
  const sized = await page.evaluate((ids) => {
    const sim = window.__game?.sim;
    const rows = [];
    for (const id of ids) {
      const c = sim?.reliquaryPageCompletion?.(id);
      if (!c || c.complete || c.total < 4 || c.total > 14) continue;
      rows.push({ pageId: id, total: c.total });
    }
    rows.sort((a, b) => a.total - b.total || (a.pageId < b.pageId ? -1 : 1));
    return rows;
  }, pageIds);
  const picks = (sized.length > 0 ? sized.map((r) => r.pageId) : pageIds).slice(
    0,
    RELIQUARY_TRACKER_PINS,
  );
  for (const pageId of picks) await fillReliquaryPagePartway(page, pageId);
  // Pin only what is NOT already pinned: the control toggles, so a blind click
  // on a pinned page would take the line straight back off the strip.
  const pinned = await page.evaluate((ids) => {
    let count = 0;
    for (const id of ids) {
      const btn = document.querySelector(`#reliquary-window [data-pin="${id}"]`);
      // The at-cap refusal renders aria-disabled (still clickable, refused in
      // the handler), so honor both forms: a refused click would inflate the
      // pinned count and defeat the nothing-pinned throw below. (An at-cap
      // control is by construction unpinned, so no stale pin can flip.)
      if (
        !btn ||
        btn.disabled ||
        btn.getAttribute('aria-disabled') === 'true' ||
        btn.getAttribute('aria-pressed') === 'true'
      )
        continue;
      btn.click();
      count++;
    }
    return count;
  }, picks);
  if (pinned === 0) throw new Error('no reliquary page could be pinned');
  await wait(400);
  return picks;
}

// Standard-mapping button indices the cross-hotbar shots press (mirrors GP in
// src/game/gamepad_map.ts; duplicated as literals because this script cannot import
// from src/).
const GP_Y = 3;
const GP_LB = 4;
const GP_LT = 6;
const GP_RT = 7;

// Install a fake standard-mapping pad before the document loads. The cross hotbar
// only appears while one is connected, and headless Chrome exposes no Gamepad API,
// so without this every cross-hotbar shot is just the keyboard HUD. `window.__fakePad`
// is the handle the capture drives: the manager re-reads getGamepads every frame, so
// writing `pressed` is enough to hold a trigger. String form because this script runs
// under tsx (keepNames breaks nested functions inside evaluate callbacks).
const fakePadSeed = async (page) => {
  await page.evaluateOnNewDocument(
    `window.__fakePad = { pressed: [] };
     var fakeGetGamepads = function () {
       var down = window.__fakePad.pressed;
       var buttons = [];
       for (var i = 0; i < 17; i++) {
         var on = down.indexOf(i) >= 0;
         buttons.push({ pressed: on, touched: on, value: on ? 1 : 0 });
       }
       return [{
         index: 0,
         id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 02fd)',
         connected: true,
         mapping: 'standard',
         buttons: buttons,
         axes: [0, 0, 0, 0],
         timestamp: performance.now(),
       }];
     };
     // getGamepads lives on Navigator.prototype and is not writable through a
     // plain assignment on the instance, so define it on both.
     try { Object.defineProperty(Navigator.prototype, 'getGamepads', { value: fakeGetGamepads, configurable: true, writable: true }); } catch (e) {}
     try { Object.defineProperty(navigator, 'getGamepads', { value: fakeGetGamepads, configurable: true, writable: true }); } catch (e) {}
     // Headless pages can report themselves unfocused, and the pad manager takes
     // no input from an unfocused window. Say focused so the poll runs.
     try { Object.defineProperty(document, 'hasFocus', { value: function () { return true; }, configurable: true, writable: true }); } catch (e) {}`,
  );
};

// Pin the page's clock to a LOCAL Saturday noon before the app boots, so the
// weekly Double Honor surfaces render their active state through the real code
// path (feedSimCalendar reads the local clock; src/sim/pvp/honor_event.ts turns
// Saturday reset days into the event). A Date subclass shim rather than a sim
// poke: main.ts re-supplies resetDay every frame, so a staged write would be
// overwritten one frame later. String form for the usual tsx keepNames reason.
const saturdayClockSeed = async (page) => {
  await page.evaluateOnNewDocument(
    `(() => {
      const RealDate = Date;
      const offset = new RealDate(2026, 7, 22, 12, 0, 0).getTime() - RealDate.now();
      class SaturdayDate extends RealDate {
        constructor(...args) {
          if (args.length === 0) super(RealDate.now() + offset);
          else super(...args);
        }
        static now() {
          return RealDate.now() + offset;
        }
      }
      SaturdayDate.UTC = RealDate.UTC;
      SaturdayDate.parse = RealDate.parse;
      window.Date = SaturdayDate;
    })();`,
  );
};

// fakePadSeed's pad reports fixed axes; the placement shot steers the reticle
// with the left stick, so wrap the installed fake to read live axes from the
// same __fakePad handle the pressed list uses.
const fakePadAxesSeed = async (page) => {
  await fakePadSeed(page);
  await page.evaluateOnNewDocument(
    `var basePads = navigator.getGamepads.bind(navigator);
     var withAxes = function () {
       var pads = basePads();
       if (pads && pads[0]) pads[0].axes = window.__fakePad.axes || [0, 0, 0, 0];
       return pads;
     };
     try { Object.defineProperty(Navigator.prototype, 'getGamepads', { value: withAxes, configurable: true, writable: true }); } catch (e) {}
     try { Object.defineProperty(navigator, 'getGamepads', { value: withAxes, configurable: true, writable: true }); } catch (e) {}`,
  );
};

// The shared entry sweep plus the two overlays it does not own: the tutorial
// island's single-button greeting note (#tutorial-greeting, the `Understood`
// button) and the software-rendering notice, both of which land on their own
// schedule after entry and sit exactly where an in-world HUD shot needs to look.
// Swept rather than clicked once, for the same reason the skill-milestone recipe
// sweeps: one pass catches whichever overlay happens to be up at that instant.
async function sweepOverlays(page, passes = 8) {
  for (let i = 0; i < passes; i++) {
    await dismissEntryOverlays(page);
    await page
      .evaluate(() => {
        const visible = (el) => !!el && getComputedStyle(el).display !== 'none' && !el.hidden;
        const greeting = document.getElementById('tutorial-greeting');
        if (visible(greeting)) greeting.querySelector('[data-close], [data-skip]')?.click();
        for (const id of ['gpu-notice', 'perf-nudge']) {
          const notice = document.getElementById(id);
          if (!visible(notice)) continue;
          notice.querySelector('button')?.click();
          notice.hidden = true;
          notice.style.display = 'none';
        }
      })
      .catch(() => {});
    await wait(250);
  }
}

// Both dot surfaces ON, stated explicitly rather than left to the default: the
// harness profile's localStorage outlives page.close, so the "-off" variant
// below would otherwise leak its false into the very next shot (the same leak
// the themed variants seed against).
const dotsOnSeed = async (page) => {
  await lowGraphicsSeed(page);
  await page.evaluateOnNewDocument(
    `try { const k = 'woc_settings'; const s = JSON.parse(localStorage.getItem(k) || '{}'); s.showTargetDots = true; s.showNameplateDots = true; localStorage.setItem(k, JSON.stringify(s)); } catch {}`,
  );
};

// The BEFORE frames for the dot surfaces: both settings off is byte-identical
// to the base build (resolveDots and the tracker's core each return before
// drawing anything), so it is the honest before without a branch flip and
// without the stale-bundle trap a flip carries.
const dotsOffSeed = async (page) => {
  await lowGraphicsSeed(page);
  await page.evaluateOnNewDocument(
    `try { const k = 'woc_settings'; const s = JSON.parse(localStorage.getItem(k) || '{}'); s.showTargetDots = false; s.showNameplateDots = false; localStorage.setItem(k, JSON.stringify(s)); } catch {}`,
  );
};

// The "Dungeon mechanic hints" option (settings.showDungeonHints): stated ON
// before the document loads, on the standing lowest preset. The harness
// profile's localStorage outlives page.close, so a "hidden" variant's off
// (set through the real options row below) would otherwise leak into the next
// shot.
const dungeonHintsOnSeed = async (page) => {
  await lowGraphicsSeed(page);
  await page.evaluateOnNewDocument(
    `try { const k = 'woc_settings'; const s = JSON.parse(localStorage.getItem(k) || '{}'); s.showDungeonHints = true; localStorage.setItem(k, JSON.stringify(s)); } catch {}`,
  );
};

/** Turn the hints off the way a player does: Options, Interface, Combat, the
 *  row's own button. Throws unless the button then reads off. */
async function turnDungeonHintsOffThroughTheOption(page) {
  await openInterfaceCombatTab(page);
  const pressed = await page.evaluate(() => {
    const toggle = document.querySelector('#options-menu [data-setting-key="showDungeonHints"]');
    toggle?.click();
    return toggle?.getAttribute('aria-pressed') ?? null;
  });
  if (pressed !== 'false')
    throw new Error(`the Dungeon mechanic hints row did not turn off (aria-pressed=${pressed})`);
  await wait(300);
  await page.evaluate(() => window.__game?.hud?.toggleOptionsMenu?.());
  await wait(500);
}

/** A real Sunken Bastion fight for the hints shots: a fresh run, the jump to
 *  Knight-Commander Olen, the pull, then his Sentence of the Tide fired through
 *  the playtest trigger until the Sentenced mark is on the local player. The
 *  mark lasts five seconds, shorter than a software-rendered capture can be
 *  trusted to take, so its clock (and the fight's own copy) is HELD for the
 *  shot: the staging the frames disclose. Returns once the mark is up. */
async function stageOlenSentence(page) {
  const chat = async (line, ms) => {
    await page.evaluate((l) => window.__game.world.chat(l), line);
    await wait(ms);
  };
  for (const line of ['/dev level 20', '/dev god', '/dev bastion enter', '/dev bastion gates'])
    await chat(line, 1300);
  await chat('/dev bastion tp olen', 1500);
  await waitForCurtainStreak(page);
  await sweepOverlays(page, 3);
  const pulled = await page.evaluate(() => {
    const w = window.__game.world;
    for (const e of w.ctx.entities.values()) {
      if (e.kind !== 'mob' || e.templateId !== 'knight_commander_olen' || e.dead) continue;
      // A deep pool so the fight outlasts the capture.
      e.maxHp = 1e6;
      e.hp = 1e6;
      w.ctx.aggroMob(e, w.player, false);
      w.targetEntity(e.id);
      return true;
    }
    return false;
  });
  if (!pulled) throw new Error('Knight-Commander Olen is not in the room');
  let marked = false;
  for (let i = 0; i < 240 && !marked; i++) {
    await chat('/dev bastion trigger sentence', 250);
    marked = await page.evaluate(() =>
      window.__game.world.player.auras.some((a) => a.id === 'bastion_sentenced'),
    );
  }
  if (!marked) throw new Error('the Sentence of the Tide never marked the player');
  await page.evaluate(() => {
    const w = window.__game.world;
    const hold = () => {
      for (const a of w.player.auras) if (a.id === 'bastion_sentenced') a.remaining = 3;
      for (const e of w.ctx.entities.values()) {
        const sentence = e.bastionFight?.kind === 'olen' ? e.bastionFight.sentence : null;
        if (sentence) sentence.remaining = 3;
      }
    };
    hold();
    const timer = setInterval(hold, 50);
    setTimeout(() => clearInterval(timer), 30000);
  });
  // The trigger's own log lines scroll the chat; let the HUD paint the mark.
  await wait(1200);
}

// Hub practice lessons (hub_lesson_controller.ts / hub_lesson_view.ts): shared
// drivers for the two recipes below. Every one of these is a REAL interaction
// through the actual control the coach names, never a synthetic completion of
// its own internal state, which is what these exist to keep honest across two
// tracks and two device variants.

/** Open the Damage/Healing Meters window the same way the player actually
 *  would: the real Shift+H keybind on desktop, or the real touch path on
 *  mobile (there is deliberately no keyboard shortcut on touch) -- the real
 *  labelled Actions anchor (#mobile-menu-anchor, "Actions" in-game, never
 *  "Menu": confirmed against an actual touch playtest) -> More (#mobile-more)
 *  -> Meters (#mobile-meters, the same entry hub_lesson_controller.ts's
 *  open-window step glows via visibleMobileControl). Each tap is a REAL
 *  `page.tap()` (genuine touch input, not a page.evaluate() `.click()`), and
 *  each waits for its target to actually be visible first. */
async function openHubMetersWindow(page, variant) {
  if (variant?.key === 'mobile') {
    const anchorVisible = await pollForSize(page, '#mobile-menu-anchor');
    if (!anchorVisible) throw new Error('mobile Actions anchor is not visible');
    await clickOrTap(page, variant, '#mobile-menu-anchor');
    const stripOpen = await pollForSize(page, '#mobile-more');
    if (!stripOpen) throw new Error('mobile Actions strip did not open');
    await clickOrTap(page, variant, '#mobile-more');
    const moreOpen = await pollForSize(page, '#mobile-meters');
    if (!moreOpen) throw new Error('mobile More tray did not open');
    await clickOrTap(page, variant, '#mobile-meters');
  } else {
    await page.keyboard.down('Shift');
    await page.keyboard.press('KeyH');
    await page.keyboard.up('Shift');
  }
  const opened = await pollForSize(page, '#meters-window');
  if (!opened) {
    throw new Error(
      variant?.key === 'mobile'
        ? 'meters window did not open through Actions -> More -> Meters'
        : 'meters window did not open through the Shift+H keybind',
    );
  }
}

/** The coach's ack/replay buttons and every meter-window tab/history click in
 *  these two recipes: a real `page.tap()` on mobile, a real `page.click()` on
 *  desktop -- never a `page.evaluate()` synthetic `.click()`. Caller waits
 *  for the target's real visibility first. */
async function clickOrTap(page, variant, selector) {
  if (variant?.key === 'mobile') {
    const el = await page.$(selector);
    if (!el) throw new Error(`missing touch control: ${selector}`);
    await el.scrollIntoView();
    const point = await el.evaluate((node) => {
      const r = node.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    const session = await page.createCDPSession();
    try {
      // Queue both edges in order before waiting for renderer acknowledgments.
      // Slow software GL must not turn a short tap into a 180ms hold.
      const down = session.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [point],
      });
      const up = session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await Promise.all([down, up]);
    } finally {
      await session.detach();
    }
  } else {
    await page.click(selector);
  }
}

/** The coach's current one-line prompt text, or null while it is not
 *  rendering at all (`#hub-lesson-coach` empty/hidden). */
async function hlcLineText(page) {
  return page.evaluate(
    () => document.querySelector('#hub-lesson-coach .hlc-line')?.textContent ?? null,
  );
}

/** Poll for the coach's explicit acknowledgment button (hub_lesson_view.ts:
 *  a row merely rendering is never enough, the player has to press Continue/
 *  Done while it is visible), matched by its real rendered label so the two
 *  acks in the damage track (read-row's "Continue", review-comparison's
 *  "Done") are never confused for each other. */
async function waitForHlcAck(page, expectedText, attempts = 30, intervalMs = 300) {
  for (let i = 0; i < attempts; i++) {
    const found = await page.evaluate((text) => {
      const btn = document.querySelector('#hub-lesson-coach .hlc-ack');
      return !!btn && btn.textContent === text;
    }, expectedText);
    if (found) return true;
    await wait(intervalMs);
  }
  return false;
}

/** Poll until the coach's line actually changes from `previousText`: the only
 *  honest proof a real interaction (an ack click, a hover/long-press) moved
 *  the lesson to its next step, since this recipe cannot read the
 *  controller's private HubLessonProgress directly. Returns the new text, or
 *  null on timeout. */
async function waitForHlcLineChange(page, previousText, attempts = 30, intervalMs = 300) {
  for (let i = 0; i < attempts; i++) {
    const now = await hlcLineText(page);
    if (now !== null && now !== previousText) return now;
    await wait(intervalMs);
  }
  return null;
}

/** Reveal a meter row's per-ability breakdown through its OWN real
 *  interaction (src/ui/hud.ts attachTooltip): a real mouse hover on desktop
 *  (mouseenter), or a real held touch long-press on mobile -- raw CDP
 *  `Input.dispatchTouchEvent` at the row's actual screen bounds, held past
 *  TOOLTIP_PEEK_MS (src/ui/touch_peek.ts), never a dispatched synthetic
 *  PointerEvent (attachTooltip's mobile gate and its touch-only pointerdown
 *  listener need a real touch input source, which only the CDP protocol
 *  actually produces). */
async function triggerRowBreakdown(page, rowSelector, variant) {
  if (variant?.key === 'mobile') {
    const box = await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, rowSelector);
    if (!box) throw new Error(`row not found for the touch long-press: ${rowSelector}`);
    const cdp = await page.createCDPSession();
    try {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: box.x, y: box.y }],
      });
      await wait(1100); // > TOOLTIP_PEEK_MS (950ms): a real held press
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } finally {
      await cdp.detach();
    }
  } else {
    await page.hover(rowSelector);
  }
}

// Rebind camera zoom onto Ctrl+wheel and hand the freed bare notches to the
// first two ability slots, through the live Keybinds the Input owns (the same
// object the Key Bindings panel writes). On a base tree without the zoom
// actions the two zoom binds are no-ops and the notch codes label raw, which is
// exactly the BEFORE picture.
async function stageWheelBinds(page) {
  await page.evaluate(() => {
    const kb = window.__game?.input?.keybinds;
    if (!kb) return;
    kb.bind('zoomIn', 0, 'Ctrl+WheelUp');
    kb.bind('zoomOut', 0, 'Ctrl+WheelDown');
    kb.bind('slot1', 0, 'WheelUp');
    kb.bind('slot2', 0, 'WheelDown');
    window.__game?.hud?.optionsWindow?.repaintKeyboardWindow?.();
  });
}

export const TARGETS = [
  // The self portrait menu's dungeon difficulty rows after a refused change: the
  // group keeps a live Normal claim on its five-minute reset cooldown, so picking
  // Heroic is refused but stays selected, and the menu says the instances are
  // still Normal. The claim is staged on a free slot (the refusal path is what is
  // under review, not the dungeon walk); the menu opens from the real
  // contextmenu binding on #player-frame.
  {
    key: 'self-menu-unapplied-difficulty',
    label: 'Portrait menu: selected difficulty not yet applied',
    when: ['ui/player_context_menu'],
    variants: [
      { key: 'desktop', charClass: 'warrior', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, charClass: 'warrior', beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page) {
      await dismissEntryOverlays(page);
      await dismissArrivalGreeting(page);
      const staged = await page.evaluate(() => {
        const sim = window.__game?.sim;
        if (!sim?.instances || !sim.ctx) return false;
        const inst = sim.instances.find(
          (i) => i.dungeonId === 'hollow_crypt' && i.partyKey === null,
        );
        if (!inst) return false;
        inst.partyKey = sim.ctx.instanceKeyFor(sim.playerId);
        inst.difficulty = 'normal';
        inst.resetAvailableAt = sim.time + 300;
        sim.setDungeonDifficulty('heroic');
        return inst.difficulty === 'normal';
      });
      if (!staged) throw new Error('could not stage the refused difficulty change');
      const box = await page.evaluate(() => {
        const r = document.querySelector('#player-frame')?.getBoundingClientRect();
        return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
      });
      if (!box) throw new Error('#player-frame missing');
      await page.mouse.click(box.x, box.y, { button: 'right' });
      if (!(await pollForSize(page, '#ctx-menu', 10, 200))) throw new Error('menu did not open');
      await wait(300);
      return { clip: '#ctx-menu' };
    },
  },
  // The leveling quest shields: each quest's detail page, as a paladin (the
  // warrior reward archetype), so the reward row shows the shield. The base
  // shows the same quests with no item reward.
  {
    key: 'quest-shield-rewards',
    label: 'Quest reward shields (Eastbrook, Mirefen, Thornpeak)',
    when: ['src/sim/content/quest_shields.ts'],
    variants: [
      {
        key: 'eastbrook-desktop',
        charClass: 'paladin',
        charName: 'Dawnward',
        questId: 'q_bones',
        beforeLoad: seedLowGraphicsPreset,
      },
      {
        key: 'mirefen-desktop',
        charClass: 'paladin',
        charName: 'Dawnward',
        questId: 'q_bastion_door',
        beforeLoad: seedLowGraphicsPreset,
      },
      {
        key: 'thornpeak-desktop',
        charClass: 'paladin',
        charName: 'Dawnward',
        questId: 'q_revenants',
        beforeLoad: seedLowGraphicsPreset,
      },
      {
        key: 'eastbrook-mobile',
        mobile: true,
        charClass: 'paladin',
        charName: 'Dawnward',
        questId: 'q_bones',
        beforeLoad: seedLowGraphicsPreset,
      },
    ],
    async capture(page, variant) {
      await dismissEntryOverlays(page);
      const opened = await page.evaluate((questId) => {
        const hud = window.__game?.hud;
        if (!hud?.openLinkedQuestDialog) return false;
        hud.openLinkedQuestDialog(questId);
        return true;
      }, variant.questId);
      if (!opened) throw new Error('quest dialog hook unavailable');
      await page.waitForFunction(
        () => {
          const el = document.querySelector('#quest-dialog');
          return (
            !!el && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0
          );
        },
        { timeout: 15000, polling: 200 },
      );
      // On a short (mobile) screen the dialog body scrolls: bring the reward row
      // into view so the shot shows the item.
      await page.evaluate(() => {
        for (const el of document.querySelectorAll('#quest-dialog, #quest-dialog *')) {
          if (el.scrollHeight > el.clientHeight + 1) el.scrollTop = el.scrollHeight;
        }
      });
      // Let the reward icon and its item name settle.
      await wait(800);
      return { clip: '#quest-dialog' };
    },
  },
  ...hoardTideReviewTargets(),
  // World quests round 2: the forge workshop panel moved off the bottom-pinned
  // vehicle-bar family into the centred window family, so it no longer covers
  // the unit frames and the action bar. /dev forge arms the quest beside Smith
  // Mara; talking to her starts the workshop and the panel appears.
  {
    key: 'forge-workshop-window',
    label: 'The forge workshop panel (A Helping Hammer) over the HUD',
    when: ['ui/hud/vehicle/forge_action_bar_controller'],
    variants: [
      { key: 'desktop', beforeLoad: lowGraphicsSeed },
      { key: 'compact', mobile: true, tier: 'compact', beforeLoad: lowGraphicsSeed },
    ],
    async capture(page, variant) {
      await awaitWorldPainted(page);
      await dismissArrivalGreeting(page);
      if (variant.mobile) await enterTouchTier(page, variant.tier);
      const staged = await page.evaluate(async () => {
        const game = window.__game;
        const sim = game?.sim;
        const world = game?.world;
        if (!game || !sim || !world) return { ok: false, reason: 'offline world is unavailable' };
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        world.chat('/dev forge');
        await sleep(600);
        let smith = null;
        for (const e of sim.entities.values()) {
          if (e.kind === 'npc' && e.templateId === 'forge_instructor') smith = e;
        }
        if (!smith) return { ok: false, reason: 'Smith Mara is not in the roster' };
        const player = sim.player;
        // The dev arm parks the player four yards south of the smith's authored
        // spot, and the workshop only starts while the smith stands ON that spot
        // (world_quest_forging.ts startForgeWorkshop), so snap him back before
        // the talk in case he has drifted, and talk again until the session
        // exists (the countdown is what the frame shows).
        smith.pos = sim.groundPos(player.pos.x, player.pos.z - 4);
        smith.prevPos = { ...smith.pos };
        player.pos = sim.groundPos(smith.pos.x + 1, smith.pos.z);
        player.prevPos = { ...player.pos };
        sim.rebucket?.(player);
        for (let attempt = 0; attempt < 6; attempt++) {
          world.targetEntity(smith.id);
          world.interact();
          await sleep(400);
          if (world.worldQuestLog?.get('wq_evergarden_forging')?.forging) break;
        }
        game.hud.closeAll?.();
        return {
          ok: !!world.worldQuestLog?.get('wq_evergarden_forging')?.forging,
          reason: 'the forge workshop never started after six talks',
        };
      });
      if (!staged.ok) throw new Error(staged.reason);
      await awaitWorldPainted(page);
      await sweepOverlays(page, 4);
      // The smith's countdown chat and the window shell arrive a beat apart on
      // the touch tier; give the panel a full twenty seconds before giving up.
      if (!(await pollForSize(page, '#forge-action-bar', 40, 500))) {
        const diag = await page.evaluate(() => {
          const el = document.getElementById('forge-action-bar');
          const game = window.__game;
          const progress = game?.world?.worldQuestLog?.get('wq_evergarden_forging');
          return JSON.stringify({
            present: !!el,
            display: el ? getComputedStyle(el).display : null,
            rect: el ? el.getBoundingClientRect().toJSON() : null,
            hidden: el?.hidden ?? null,
            body: document.body.className,
            forging: progress?.forging ?? null,
            state: progress?.state ?? null,
          });
        });
        throw new Error(`the forge workshop panel never appeared: ${diag}`);
      }
      await wait(1500);
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      return { clip: '#ui' };
    },
  },
  // Existing western mountain: the approach trail and the east-facing launch wharf.
  {
    key: 'shear-launch-wharf',
    label: 'Mountain trail and glider launch wharf',
    when: ['sim/glider_approach_path', 'sim/glider_wharf_layout', 'render/gale_features'],
    variants: [
      {
        key: 'from-the-road',
        beforeLoad: lowGraphicsSeed,
        spot: { x: 222, z: 605, facing: Math.atan2(183 - 222, 610 - 605), pitch: 0.25, dist: 18 },
      },
      {
        key: 'on-the-planks',
        beforeLoad: lowGraphicsSeed,
        spot: { x: 194, z: 557, facing: Math.PI / 2, pitch: 0.3, dist: 12 },
      },
    ],
    async capture(page, variant) {
      await awaitWorldPainted(page);
      await dismissArrivalGreeting(page);
      const staged = await page.evaluate(async (spot) => {
        const game = window.__game;
        const sim = game?.sim;
        const world = game?.world;
        if (!game || !sim || !world) return { ok: false, reason: 'offline world is unavailable' };
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        world.chat('/dev level 20');
        await sleep(300);
        world.chat(`/dev tp ${spot.x} ${spot.z}`);
        await sleep(600);
        const player = sim.player;
        player.pos = sim.groundPos(spot.x, spot.z);
        player.prevPos = { ...player.pos };
        player.facing = spot.facing;
        game.input.camYaw = spot.facing;
        game.input.camPitch = spot.pitch;
        game.input.camDist = spot.dist;
        sim.rebucket?.(player);
        game.hud.closeAll?.();
        return { ok: true };
      }, variant.spot);
      if (!staged.ok) throw new Error(staged.reason);
      await wait(1500);
      await awaitWorldPainted(page);
      await sweepOverlays(page, 8);
      await wait(8000);
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      return { clip: '#ui' };
    },
  },
  // The Drowned Gate Tower (the Sunken Bastion's world entrance) at night: the
  // gate's own glow at the beacon's crest, and the gate from the east ridge
  // (where a sky beam once rose out of the hillside). Both legs seed the
  // medium preset, the lowest whose effects tier draws the whole gate layer
  // (low sheds the rosette's shafts and the marsh lights). Each leg holds the
  // shared shader clock at one turn of the beacon, so a before and an after
  // frame catch the beacon at the same point of its turn whatever the capture
  // timing, and moves the mobs nearby off, so the pair compares scenery.
  {
    key: 'sunken-bastion-entrance-night',
    label: "The Drowned Gate Tower at night: the gate's glow at the crest, and from the east ridge",
    when: ['render/sunken_bastion_entrance'],
    variants: [
      {
        key: 'gate-at-the-crest',
        beforeLoad: seedMediumGraphicsPreset,
        spot: { x: 45, z: 492, facing: 0, camYaw: 0, pitch: -0.05, dist: 13, turn: 0 },
      },
      {
        key: 'from-the-east-ridge',
        beforeLoad: seedMediumGraphicsPreset,
        spot: {
          x: -34,
          z: 574,
          facing: Math.atan2(40 + 34, 562 - 574),
          camYaw: 1.98,
          pitch: 0.18,
          dist: 15,
          turn: 255,
        },
      },
    ],
    async capture(page, variant) {
      await awaitWorldPainted(page);
      await dismissArrivalGreeting(page);
      await page.evaluate(async () => {
        const clock = await import('/src/render/day_night_clock.ts');
        clock.setDayNightPhaseOverride(0);
      });
      const staged = await page.evaluate(async (spot) => {
        const game = window.__game;
        const sim = game?.sim;
        const world = game?.world;
        if (!game || !sim || !world) return { ok: false, reason: 'offline world is unavailable' };
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        world.chat('/dev level 20');
        world.chat('/dev god');
        world.chat('/dev noaggro');
        await sleep(300);
        world.chat(`/dev tp ${spot.x} ${spot.z}`);
        await sleep(600);
        const player = sim.player;
        player.pos = sim.groundPos(spot.x, spot.z);
        player.prevPos = { ...player.pos };
        player.facing = spot.facing;
        sim.rebucket?.(player);
        // The east ridge is a wolf pack's ground and the road has its cultists:
        // relocate every mob nearby (the fen target's idiom), so neither leg of
        // a pair has a wanderer the other lacks.
        for (const e of sim.entities.values()) {
          if (e.kind !== 'mob' || e.id === player.id) continue;
          const dx = e.pos.x - player.pos.x;
          const dz = e.pos.z - player.pos.z;
          if (dx * dx + dz * dz > 90 * 90) continue;
          e.pos.x += 400;
          if (e.prevPos) {
            e.prevPos.x = e.pos.x;
            e.prevPos.y = e.pos.y;
            e.prevPos.z = e.pos.z;
          }
          if (e.spawnPos) e.spawnPos = { ...e.pos };
          if (e.leashAnchor) e.leashAnchor = { ...e.pos };
          sim.rebucket?.(e);
        }
        game.hud.closeAll?.();
        return { ok: true };
      }, variant.spot);
      if (!staged.ok) throw new Error(staged.reason);
      await wait(1500);
      await awaitWorldPainted(page);
      await sweepOverlays(page, 8);
      // The zone-entry vista owns the camera until it settles home.
      await page.waitForFunction(() => window.__game?.renderer?.camDirector?.kind == null, {
        timeout: 120000,
      });
      await page.evaluate(async (spot) => {
        const game = window.__game;
        game.input.camYaw = spot.camYaw;
        game.input.camPitch = spot.pitch;
        game.input.camDist = spot.dist;
        // Hold the shared shader clock at the beacon's turn, in degrees (0 is
        // the crest, when its light comes down the passage into the gate).
        const { sharedUniforms } = await import('/src/render/gfx.ts');
        const { BASTION_BEACON } = await import('/src/render/sunken_bastion_entrance_core.ts');
        const period = BASTION_BEACON.period;
        // (the next turn, so the clock never steps back under CPU readers)
        const start = Math.ceil(sharedUniforms.uTime.value / period) * period;
        const held = start + (period * spot.turn) / 360;
        Object.defineProperty(sharedUniforms.uTime, 'value', {
          configurable: true,
          get: () => held,
          set: () => {},
        });
      }, variant.spot);
      await wait(8000);
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      return { clip: '#ui' };
    },
  },
  // World quests round 2: the airborne glider is a built GLB now. /dev glider
  // start launches at once; three seconds of countdown, then the pilot is in
  // the air with the apparatus overhead and the chase camera behind.
  {
    key: 'windrider-glider-in-flight',
    label: 'The Windrider glider apparatus in flight',
    when: ['render/glider_course_visual'],
    variants: [{ key: 'desktop', beforeLoad: lowGraphicsSeed }],
    async capture(page) {
      await awaitWorldPainted(page);
      await dismissArrivalGreeting(page);
      // Stand on the wharf first (the arm without `start` only teleports), let
      // the crossing's veil and the overlays settle, THEN launch: an unsteered
      // glide leaves the course corridor a few seconds after the countdown,
      // so the frame has to be taken about a second into the flight.
      const parked = await page.evaluate(async () => {
        const game = window.__game;
        const sim = game?.sim;
        const world = game?.world;
        if (!game || !sim || !world) return { ok: false, reason: 'offline world is unavailable' };
        world.chat('/dev glider');
        game.hud.closeAll?.();
        return { ok: true };
      });
      if (!parked.ok) throw new Error(parked.reason);
      await wait(1500);
      await awaitWorldPainted(page);
      await sweepOverlays(page, 6);
      await page.evaluate(() => {
        const game = window.__game;
        game.world.chat('/dev glider start');
        game.input.camPitch = 0.25;
        game.input.camDist = 11;
      });
      // Three seconds of countdown, then a second and a bit of glide.
      await wait(4300);
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      return { clip: '#ui' };
    },
  },
  {
    key: 'fen-features-cull',
    label:
      'Willowfen dressing under the per-cell cull: expected visually identical on both tiers, judged on the census readout',
    when: [
      'render/fen_features',
      'render/zone_feature_cells_core',
      'render/zone_feature_sweep',
      'render/zone_feature_visibility_core',
    ],
    variants: [
      // Eastbrook, facing the fen: on low every fen cell is past the 340 yd fog
      // or past its own apparent-size reach, so the frame must not change while
      // the submitted triangles drop.
      {
        key: 'eastbrook-facing-fen-low',
        beforeLoad: lowGraphicsSeed,
        spot: { x: 0, z: -14, facing: -0.764 },
      },
      // The Bridgemere hub inside the fen: the cells behind the camera are
      // frustum-culled now, nothing in view moves.
      {
        key: 'bridgemere-hub-low',
        beforeLoad: lowGraphicsSeed,
        spot: { x: -360, z: 362, facing: 0 },
      },
      // Medium: the dressing cells shed by apparent size (a raft below 8 px at
      // the reference view) in clear air rather than behind fog, so this is the
      // pair where a shed would show if it were ever visible. It is not: judge
      // it on the census readout, like the low pair.
      {
        key: 'eastbrook-facing-fen-medium',
        beforeLoad: seedMediumGraphicsPreset,
        spot: { x: 0, z: -14, facing: -0.764 },
      },
      {
        key: 'bridgemere-hub-medium',
        beforeLoad: seedMediumGraphicsPreset,
        spot: { x: -360, z: 362, facing: 0 },
      },
    ],
    async capture(page, variant) {
      await page.waitForFunction(
        () => {
          const loading = document.querySelector('#loading-screen');
          const ui = document.querySelector('#ui');
          return (
            document.body.classList.contains('game-active') &&
            !!ui &&
            getComputedStyle(ui).display !== 'none' &&
            !!loading &&
            !loading.classList.contains('visible')
          );
        },
        { timeout: 90000, polling: 200 },
      );
      // Midday through the render-only override the /daynight dev command
      // drives (the reliquary targets' idiom), set BEFORE the teleport so the
      // grade has the whole streaming wait to settle: both arms of a pair
      // share one light and the far clutter is judged in full daylight.
      await page.evaluate(async () => {
        const clock = await import('/src/render/day_night_clock.ts');
        clock.setDayNightPhaseOverride(0.5);
      });
      const staged = await page.evaluate((spot) => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        if (!game || !sim || !player) return { ok: false, reason: 'offline world is unavailable' };
        player.pos.x = spot.x;
        player.pos.z = spot.z;
        player.prevPos = { ...player.pos };
        player.facing = spot.facing;
        game.input.camYaw = player.facing;
        game.input.camDist = 9;
        // A fixed pitch as well: the chase boom otherwise settles a little
        // differently per run and the pair stops comparing frame to frame.
        game.input.camPitch = 0.35;
        sim.rebucket?.(player);
        // Wandering hostiles walk into the frame and aggro the player mid-shot
        // (a wolf pack at the Eastbrook spot); relocate every mob nearby, the
        // weapon-vfx target's idiom, so the pair compares scenery to scenery.
        for (const e of sim.entities.values()) {
          if (e.kind !== 'mob' || e.id === player.id) continue;
          const dx = e.pos.x - player.pos.x;
          const dz = e.pos.z - player.pos.z;
          if (dx * dx + dz * dz > 90 * 90) continue;
          e.pos.x += 400;
          if (e.prevPos) {
            e.prevPos.x = e.pos.x;
            e.prevPos.y = e.pos.y;
            e.prevPos.z = e.pos.z;
          }
          if (e.spawnPos) e.spawnPos = { ...e.pos };
          if (e.leashAnchor) e.leashAnchor = { ...e.pos };
          sim.rebucket?.(e);
        }
        player.inCombat = false;
        player.combatTimer = 0;
        player.hp = player.maxHp ?? player.hp;
        return { ok: true };
      }, variant.spot);
      if (!staged.ok) throw new Error(staged.reason);
      // Crossing the world raises the streaming veil; the fen itself is built by
      // the background zone prepare a few seconds after the reveal.
      await wait(1500);
      await awaitWorldPainted(page);
      await sweepOverlays(page, 8);
      await wait(8000);
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      return { clip: '#ui' };
    },
  },
  // The account ledger (src/sim/account_ledger.ts): both books read the union
  // of the character's own state and what the account's other characters
  // earned or found. The capture stamps an ALT's entries straight onto the
  // live ledger (never onto the character's own deedsEarned / itemsDiscovered),
  // exactly what the server hands the sim for a sibling character's record, so
  // the earned card and the owned cells paint from the ledger alone and name
  // the alt. On a pre-ledger build the stamp is inert, which is the BEFORE.
  // The half-page stamp idea is jgyy's (PR #3933's reliquary-account-ledger
  // target), adapted to this ledger's keyed shape.
  {
    key: 'account-ledger-deeds',
    label: 'The Book of Deeds: a deed an ALT on the account earned, with its earner named',
    when: ['sim/account_ledger', 'sim/deeds_restore', 'net/book_wire', 'server/account_ledger'],
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page) {
      const seeded = await page.evaluate(() => {
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        const sim = window.__game?.sim;
        const meta = sim?.players?.get?.(sim.playerId);
        if (!sim || !meta) return { ok: false, reason: 'no sim' };
        const alt = { characterId: 99, name: 'Bram', cls: 'mage', day: '2026-09-01' };
        // A pre-ledger build (the BEFORE) has no ledger: the stamp is inert there
        // and the Book opens as it always did.
        const ledger = meta.accountLedger;
        if (ledger) {
          for (const id of ['dgn_deepward', 'col_discovery_250']) {
            const list = ledger.deeds.get(id) ?? [];
            ledger.deeds.set(id, [alt, ...list]);
          }
        }
        window.__game?.hud?.openDeeds?.('dungeon');
        return { ok: true };
      });
      if (!seeded.ok) throw new Error(`account ledger deeds seeding failed: ${seeded.reason}`);
      const opened = await pollForSize(page, '#deeds-window');
      if (!opened) throw new Error('deeds window did not open');
      // The Earned filter through the real chip, so the alt-earned cards (and
      // their "Earned by" foot) lead the list instead of sitting below the clip.
      await page.evaluate(() => {
        document.querySelector('#deeds-window [data-filter="earned"]')?.click();
      });
      await wait(400);
      return { clip: '#deeds-window' };
    },
  },
  {
    key: 'account-ledger-reliquary',
    label: 'The Reliquary: a page half-filled by an ALT on the account, finders in the tooltip',
    when: ['sim/account_ledger', 'net/book_wire', 'server/account_ledger'],
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page) {
      const pageIds = await openReliquaryConquerorsShelf(page);
      if (pageIds.length === 0) throw new Error('reliquary shelf listed no pages');
      const pick = await page.evaluate((ids) => {
        const sim = window.__game?.sim;
        for (const id of ids) {
          const c = sim?.reliquaryPageCompletion?.(id);
          if (c && c.total >= 4 && c.total <= 14) return id;
        }
        return ids[0];
      }, pageIds);
      await page.evaluate((id) => {
        document.querySelector(`#reliquary-window [data-page="${id}"]`)?.click();
      }, pick);
      await wait(250);
      await page.evaluate(() => {
        const cells = [...document.querySelectorAll('#reliquary-window .reliquary-cell')].filter(
          (c) => c.dataset.cellKind === 'item',
        );
        const ids = cells
          .slice(0, Math.ceil(cells.length / 2))
          .map((c) => c.dataset.cellId)
          .filter(Boolean);
        const sim = window.__game?.sim;
        const meta = sim?.players?.get?.(sim.playerId);
        if (!meta) return;
        const alt = { characterId: 99, name: 'Bram', cls: 'mage', day: '2026-09-01' };
        // Inert on a pre-ledger build (the BEFORE), exactly like the Book target.
        const ledger = meta.accountLedger;
        if (ledger) for (const id of ids) ledger.relics.set(`item:${id}`, [alt]);
      });
      // Re-enter the page through the real navigation so the shot is the
      // rebuilt detail, not a slow-band race.
      await page.evaluate(() => {
        document.querySelector('#reliquary-window [data-back]')?.click();
      });
      await wait(250);
      await page.evaluate((id) => {
        document.querySelector(`#reliquary-window [data-page="${id}"]`)?.click();
      }, pick);
      await wait(400);
      return { clip: '#reliquary-window' };
    },
  },
  {
    key: 'weekly-vault',
    label: 'Eastbrook stone vault and weekly reward choices',
    when: ['weekly_rewards', 'eastbrook_weekly_vault'],
    variants: [
      { key: 'desktop' },
      { key: 'mobile', mobile: true },
      { key: 'frontage', frontage: true },
    ].map((variant) => ({
      ...variant,
      navigationWaitUntil: 'domcontentloaded',
      async beforeLoad(page) {
        await page.evaluateOnNewDocument(() =>
          localStorage.setItem('woc_settings', JSON.stringify({ graphicsPreset: 1 })),
        );
      },
    })),
    async capture(page, variant) {
      await page.evaluate(async () => {
        const game = window.__game;
        const sim = game.sim;
        const keeper = [...sim.entities.values()].find(
          (e) => e.templateId === 'eastbrook_vault_keeper',
        );
        if (!keeper) throw new Error('Weekly Vault keeper is missing');
        sim.player.pos = { ...keeper.pos, x: keeper.pos.x - 1, z: keeper.pos.z - 1 };
        sim.player.prevPos = { ...sim.player.pos };
        sim.rebucket(sim.player);
        const { prepareWeeklyVaultPlaytest } = await import(
          '/src/sim/dev/weekly_vault_playtest.ts'
        );
        prepareWeeklyVaultPlaytest(sim.ctx, sim.playerId);
      });
      await awaitWorldPainted(page);
      // Consume the fixture's opening first, then independently exercise Talk.
      await page.evaluate(() => {
        const game = window.__game;
        const keeper = [...game.sim.entities.values()].find(
          (e) => e.templateId === 'eastbrook_vault_keeper',
        );
        game.hud.closeBank();
        if (getComputedStyle(document.querySelector('#bags')).display === 'none')
          game.hud.toggleBags();
        game.sim.talkToNpc(keeper.id);
      });
      await awaitWorldPainted(page);
      if (!(await pollForSize(page, '#weekly-rewards-panel')))
        throw new Error('Weekly reward panel did not open');
      const headings = await page.$$eval('.weekly-track h3', (nodes) =>
        nodes.map((n) => n.textContent),
      );
      if (headings.join('|') !== 'Raids|Dungeons|World Quests|PvP')
        throw new Error(`Missing reward tracks: ${headings}`);
      await dismissEntryOverlays(page);
      // Dismiss the stock tutorial strip and GPU notice through their existing buttons.
      await page.evaluate(() => {
        for (const button of document.querySelectorAll('button')) {
          if (button.textContent?.trim() === 'Dismiss' || button.classList.contains('tut-skip'))
            button.click();
        }
      });
      if (variant?.frontage) {
        await page.evaluate(() => {
          const game = window.__game;
          game.hud.closeBank();
          game.sim.player.pos = game.sim.ctx.groundPos(9, -121);
          game.sim.player.prevPos = { ...game.sim.player.pos };
          game.sim.rebucket(game.sim.player);
          game.input.camYaw = Math.PI / 2 - 0.22;
          game.input.camPitch = 0.26;
          game.input.camDist = 18;
        });
        await awaitWorldPainted(page);
        await wait(1200);
        return;
      }
      if (await page.$('.bank-tab')) throw new Error('Weekly vault exposed banking tabs');
      await page.waitForFunction(() => {
        const rect = document.querySelector('#bank-window').getBoundingClientRect();
        return (
          getComputedStyle(document.querySelector('#bags')).display === 'none' &&
          rect.width >= innerWidth * 0.85 &&
          rect.height >= innerHeight * 0.85
        );
      });
      await page.waitForFunction(() =>
        [...document.querySelectorAll('.weekly-choice img')].every(
          (img) => img.complete && img.naturalWidth > 0,
        ),
      );
      await page.click('.weekly-choice');
      // Capture the fixed candidates before collection, then separately verify the claim.
      await page.evaluate(() => (document.querySelector('#weekly-rewards-panel').scrollTop = 0));
      await wait(300);
      await awaitWorldPainted(page);
    },
  },
  ...masterwroughtReviewTargets({
    beforeLoad: lowGraphicsSeed,
    dismissOverlays: dismissEntryOverlays,
  }),
  ...itemHistoryDoorTargets({
    beforeLoad: lowGraphicsSeed,
    dismissOverlays: dismissEntryOverlays,
  }),
  {
    key: 'npc-role-tags',
    label: 'NPC nameplates: the <role> line that says what an NPC does',
    when: ['sim/npc_role', 'render/npc_role_label', 'render/nameplate_painter'],
    // Eastbrook's market row: the Provisioner and the World Market keeper stand
    // eleven yards apart along z, so one frame from the plus-x side carries a
    // copper vendor's tag and a service tag side by side (and, on the base
    // checkout, the same two bare names).
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      await sweepOverlays(page, 10);
      const staged = await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        if (!game || !sim || !player) return { ok: false, reason: 'offline world is unavailable' };
        const wilkes = [...sim.entities.values()].find(
          (e) => e.kind === 'npc' && e.templateId === 'trader_wilkes',
        );
        const merchant = [...sim.entities.values()].find(
          (e) => e.kind === 'npc' && e.templateId === 'the_merchant',
        );
        if (!wilkes || !merchant) return { ok: false, reason: 'the market row is unavailable' };
        player.pos.x = wilkes.pos.x + 9;
        player.pos.y = wilkes.pos.y;
        player.pos.z = (wilkes.pos.z + merchant.pos.z) / 2;
        player.prevPos = { ...player.pos };
        // Face down minus x, straight at the row, and swing the chase camera
        // onto the same heading so both plates are in frame.
        player.facing = -Math.PI / 2;
        game.input.camYaw = player.facing;
        game.input.camDist = 8;
        sim.rebucket?.(player);
        return { ok: true };
      });
      if (!staged.ok) return { skip: staged.reason };
      await wait(1500);
      await awaitWorldPainted(page);
      await sweepOverlays(page, 8);
      await wait(800);
      return {};
    },
  },
  {
    key: 'npc-quest-marker-range',
    label: 'NPC quest markers: the giver marker past the close NPC plate range',
    when: ['render/nameplate_view', 'render/nameplate_painter'],
    // The nearest quest giver with an offer, seen from 25 yards: past
    // NPC_NAMEPLATE_RANGE, so the base checkout draws no plate at all and the
    // marker-only plate draws the bare quest marker. Desktop only: the plate
    // paints identically on the compact tier, and the mobile chase camera
    // looks down past the giver.
    variants: [{ key: 'desktop' }],
    async capture(page) {
      await sweepOverlays(page, 10);
      const staged = await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        if (!game || !sim || !player) return { ok: false, reason: 'offline world is unavailable' };
        let giver = null;
        let best = Number.POSITIVE_INFINITY;
        for (const e of sim.entities.values()) {
          if (e.kind !== 'npc' || !e.questIds?.some((q) => sim.questState(q) === 'available')) {
            continue;
          }
          const d = Math.hypot(e.pos.x - player.pos.x, e.pos.z - player.pos.z);
          if (d < best) {
            best = d;
            giver = e;
          }
        }
        if (!giver) return { ok: false, reason: 'no quest giver with an offer' };
        // Back off along the line to the spawn point, which stands on dry land,
        // and face the giver with the chase camera on the same heading.
        const ux = (player.pos.x - giver.pos.x) / (best || 1);
        const uz = (player.pos.z - giver.pos.z) / (best || 1);
        player.pos.x = giver.pos.x + ux * 25;
        player.pos.z = giver.pos.z + uz * 25;
        player.pos.y = game.renderer?.groundSample?.(player.pos.x, player.pos.z) ?? giver.pos.y;
        player.prevPos = { ...player.pos };
        player.facing = Math.atan2(-ux, -uz);
        game.input.camYaw = player.facing;
        game.input.camDist = 8;
        sim.rebucket?.(player);
        return { ok: true };
      });
      if (!staged.ok) return { skip: staged.reason };
      await wait(1500);
      await awaitWorldPainted(page);
      await sweepOverlays(page, 8);
      await wait(800);
      return {};
    },
  },
  {
    key: 'floor-vfx-layer',
    label: 'Floor VFX ladder: a boss brand telegraph overlapping a mage meteor footprint',
    when: ['render/floor_vfx_layer'],
    // Both fills are normal-blended ground discs, so whichever paints last hides
    // the other where they overlap: on the base checkout the mage footprint
    // covers the brand telegraph, on the ladder the telegraph reads over it. The
    // two modules are the real renderer modules, imported through the dev
    // server and composed at the player's feet; the camera looks down on them.
    variants: [{ key: 'desktop' }],
    async capture(page) {
      await sweepOverlays(page, 10);
      const staged = await page.evaluate(async () => {
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        const renderer = game?.renderer;
        if (!game || !sim || !player || !renderer?.scene) {
          return { ok: false, reason: 'offline world is unavailable' };
        }
        const groundY = (x, z) => renderer.groundSample(x, z);
        const brandModule = await import('/src/render/ignivar_brand_telegraph.ts');
        const mageModule = await import('/src/render/mage_ground_fx.ts');
        const px = player.pos.x;
        const pz = player.pos.z;
        const brand = brandModule.buildIgnivarBrandTelegraph();
        brand.position.set(px + 1.6, groundY(px + 1.6, pz) + 0.02, pz);
        brandModule.syncIgnivarBrandTelegraph(brand, true, 3, 1, 1, 0.5);
        renderer.scene.add(brand);
        const mage = new mageModule.MageGroundFx(renderer.scene, groundY, () => {});
        mage.spawnMeteor({
          x: px - 1.2,
          z: pz + 0.4,
          radius: 5.5,
          duration: 600,
          warningLead: 600,
          showTelegraph: true,
        });
        for (let i = 0; i < 6; i++) mage.update(0.25);
        game.input.camPitch = 1.15;
        game.input.camDist = 15;
        return { ok: true };
      });
      if (!staged.ok) return { skip: staged.reason };
      await wait(1500);
      await awaitWorldPainted(page);
      await sweepOverlays(page, 8);
      await wait(800);
      return {};
    },
  },
  {
    key: 'target-dots',
    label: 'Target dots: the player-only tracker frame and the nameplate dot row',
    // Committed frames live in docs/screenshots/target-dots/ (before- and after-
    // desktop/mobile). Named here because this entry is what produces them, the
    // way wildheart_shots.mjs and admin_professions_shot.mjs each name their own
    // output subtree, and because the CI sparse-checkout cone is pinned as a set
    // equality against the subtrees the tree actually references.
    when: [
      'ui/hud/target_dots/',
      'render/nameplate_dots_core.ts',
      'render/nameplate_dot_row.ts',
      'render/nameplate_canvas.ts',
    ],
    // The practice row is the honest stage for a MULTI-target tracker: three
    // hostile dummies six yards apart, side by side from the Highwatch walk-up,
    // so one frame carries three plates and the tracker's own rows at once.
    variants: [
      { key: 'desktop-off', charClass: 'warlock', charName: 'Nyrra', beforeLoad: dotsOffSeed },
      { key: 'desktop', charClass: 'warlock', charName: 'Nyrra', beforeLoad: dotsOnSeed },
      {
        key: 'mobile-off',
        mobile: true,
        charClass: 'warlock',
        charName: 'Nyrra',
        beforeLoad: dotsOffSeed,
      },
      {
        key: 'mobile',
        mobile: true,
        charClass: 'warlock',
        charName: 'Nyrra',
        beforeLoad: dotsOnSeed,
      },
    ],
    async capture(page) {
      // The entry banners, the tutorial prompt and the first NPC greeting each
      // arrive on their own schedule, so sweep the dismissals rather than
      // clicking once: any one of them left open covers the tracker's corner.
      await sweepOverlays(page, 10);

      const staged = await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        if (!game || !sim || !player) return { ok: false, reason: 'offline world is unavailable' };
        sim.setPlayerLevel?.(20, player.id);
        // The practice row, not the nearest wild pack. Dummies never move, never
        // fight back and never die, so a rotation cast across three of them still
        // finds all three standing on their marks when the shot is taken; wild
        // mobs aggro, close on the player, and (at level 20 against the starting
        // zone) die to the first Burning Pact, which leaves nothing to track.
        const dummyIds = new Set(['training_dummy', 'normal_boss_dummy', 'heroic_boss_dummy']);
        const dummies = [...sim.entities.values()].filter(
          (e) => e.kind === 'mob' && !e.dead && dummyIds.has(e.templateId),
        );
        if (dummies.length < 2) return { ok: false, reason: 'the practice row is unavailable' };
        // The row runs along z, ascending; a player arrives on the plus-x side.
        dummies.sort((a, b) => a.pos.z - b.pos.z);
        const mid = dummies[Math.floor(dummies.length / 2)];
        player.pos.x = mid.pos.x + 9;
        player.pos.y = mid.pos.y;
        // Off the middle dummy's own axis: the row's one authored campfire sits
        // in FRONT of that dummy, which is exactly where a plus-x stand lands,
        // and it blocks line of sight to it ("Line of sight." in chat).
        player.pos.z = mid.pos.z + 4.5;
        player.prevPos = { ...player.pos };
        // Face down minus x, straight into the row, and swing the chase camera
        // onto the same heading so every plate is in frame.
        player.facing = -Math.PI / 2;
        game.input.camYaw = player.facing;
        game.input.camDist = 7;
        sim.rebucket?.(player);
        return { ok: true, ids: dummies.map((d) => d.id) };
      });
      if (!staged.ok) return { skip: staged.reason };

      // Crossing the world raises the streaming veil and, behind it, a fresh
      // round of zone banners.
      await wait(1500);
      await awaitWorldPainted(page);
      await sweepOverlays(page, 8);

      // Cast for real, through the same action-bar click a player uses: the
      // house rule for aura evidence is never to inject an aura or call
      // castAbility from the harness. Both dots on all three dummies, so the
      // frame shows a genuine multi-target spread with a real caster id on every
      // aura. Deliberately the two the BASE warlock knows (Blackrot and Hex of
      // Anguish): Burning Pact is Destruction-only, so an unspecced level 20
      // never learns it and every click on it is silently refused.
      const plan = [
        { index: 0, abilityId: 'corruption' },
        { index: 0, abilityId: 'curse_of_agony' },
        { index: 1, abilityId: 'corruption' },
        { index: 1, abilityId: 'curse_of_agony' },
        { index: 2, abilityId: 'corruption' },
        { index: 2, abilityId: 'curse_of_agony' },
      ];
      for (const step of plan) {
        const mobId = staged.ids[step.index];
        if (mobId === undefined) continue;
        const clicked = await page.evaluate(
          ({ mobId, abilityId }) => {
            const game = window.__game;
            const player = game?.sim?.player;
            const button = document.querySelector('.action-btn[data-hotbar-slot="1"]');
            if (!game || !player || !button) return false;
            game.sim.targetEntity(mobId, player.id);
            player.resource = player.maxResource;
            game.hud.hotbarActions[0] = { type: 'ability', id: abilityId };
            game.hud.saveSlotMap?.();
            button.click();
            return true;
          },
          { mobId, abilityId: step.abilityId },
        );
        if (!clicked) return { skip: 'primary action slot 1 is unavailable' };
        let landed = false;
        for (let poll = 0; poll < 30 && !landed; poll++) {
          await wait(200);
          landed = await page.evaluate(
            ({ mobId, abilityId }) => {
              const sim = window.__game?.sim;
              const mob = sim?.entities.get(mobId);
              return !!mob?.auras.some(
                (a) => a.id.startsWith(abilityId) && a.sourceId === sim.player.id,
              );
            },
            { mobId, abilityId: step.abilityId },
          );
        }
        // Let the global cooldown clear before the next click, or that click is
        // simply refused and the next poll burns its whole budget waiting for an
        // aura that was never cast.
        await wait(1700);
      }

      // The dummies never moved, so nothing needs re-placing: only re-aim the
      // camera (a cast can swing it) and end on the FIRST dummy, so the
      // tracker's current-target rows lead the list and carry their gold rule
      // while the target frame strip below shows the same dots the classic way.
      await page.evaluate((ids) => {
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        if (!game || !sim || !player) return;
        player.facing = -Math.PI / 2;
        game.input.camYaw = player.facing;
        game.input.camDist = 7;
        sim.targetEntity(ids[0], player.id);
      }, staged.ids);
      await sweepOverlays(page, 4);
      // Wait out any cast still in flight LAST, so no half-full cast bar rides
      // the frame.
      await page
        .waitForFunction(() => !window.__game?.sim?.player?.castingAbility, {
          timeout: 20000,
          polling: 250,
        })
        .catch(() => {});
      await wait(900);
      return {};
    },
  },
  {
    key: 'world-pvp',
    label: 'World PvP tab of the PvP window: flag down, the raise confirm, flag up, mobile',
    // The tab's own files plus the sim rules the copy resolves its numbers from.
    when: [
      'ui/hud/world_pvp/',
      'ui/pvp_hostile_core.ts',
      'sim/pvp/world_pvp.ts',
      'sim/pvp/world_pvp_rules.ts',
    ],
    variants: [
      { key: 'tab-down', scene: 'down' },
      { key: 'tab-confirm', scene: 'confirm' },
      // Free-for-all ground: the offline character is stood in the Drakelands
      // first, so the ground line reads the hostile state with the flag down.
      { key: 'tab-ffa', scene: 'ffa' },
      // Last on purpose: it raises the flag, which the earlier scenes must not see.
      { key: 'tab-up', scene: 'up' },
      { key: 'tab-mobile', scene: 'down', mobile: true },
    ],
    async capture(page, variant) {
      const scene = variant?.scene ?? 'down';
      if (scene === 'ffa') {
        // Open ground in the Drakelands (a free-for-all zone, see
        // src/sim/pvp/world_pvp_zones.ts); the sim settles the height. The
        // window opens only once the HUD has seen the crossing (the zone pass
        // runs twice a second and the HUD reacts to the new zone on its own),
        // so the tab that opens is the one the ground line is read from.
        const moved = await page.evaluate(() => {
          const game = window.__game;
          if (!game?.sim) return false;
          const me = game.sim.player;
          me.pos = { x: 353.8, y: me.pos.y, z: 2262.4 };
          me.prevPos = { ...me.pos };
          return true;
        });
        if (!moved) throw new Error('offline world is unavailable');
        await wait(2_000);
      }
      const opened = await page.evaluate(() => {
        const game = window.__game;
        if (!game?.sim) return { ok: false, reason: 'offline world is unavailable' };
        // The raise is level-gated (WORLD_PVP_MIN_LEVEL), and the shot wants the
        // live button, so the offline character is levelled first.
        game.sim.setPlayerLevel(20);
        const root = document.querySelector('#arena-window');
        if (!(root instanceof HTMLElement)) return { ok: false, reason: 'no PvP window root' };
        if (root.style.display !== 'block') game.hud.toggleArena();
        return { ok: true };
      });
      if (!opened.ok) throw new Error(opened.reason);
      const ready = await pollForSize(page, '#arena-window');
      if (!ready) throw new Error('the PvP window never became visible');
      // The real tab button, not a debug hook: the strip is what the player uses.
      await page.click('[data-bracket="world"]');
      if (scene === 'ffa') {
        const ffa = await pollForSize(page, '.wpvp-zone.is-ffa');
        if (!ffa) throw new Error('the free-for-all ground line never appeared');
      }
      await pollForSize(page, '.wpvp-status, .bg-note');
      if (scene === 'confirm' || scene === 'up') {
        await page.click('[data-act="pvp-enable"]');
        const confirm = await pollForSize(page, '[data-act="pvp-confirm"]');
        if (!confirm) throw new Error('the raise confirm step never appeared');
      }
      if (scene === 'up') {
        await page.click('[data-act="pvp-confirm"]');
        const up = await pollForSize(page, '.wpvp-status.is-on');
        if (!up) throw new Error('the flag never came up');
      }
      return { clip: '#arena-window' };
    },
  },
  {
    key: 'hill',
    label: 'King of the Hill: the in-zone bar (desktop + mobile) and the circle on the ground',
    when: ['ui/hud/hill/', 'sim/pvp/hill.ts', 'sim/pvp/hill_rules.ts', 'render/hill_ring'],
    variants: [
      // The whole viewport first (the ring drawn on the ground beside the player):
      // the zone loading screen fades after the teleport, and the first variant on
      // a fresh page is the one that would catch its tail.
      { key: 'field', scene: 'field' },
      { key: 'bar', scene: 'bar' },
      { key: 'bar-mobile', scene: 'bar', mobile: true },
    ],
    async capture(page, variant) {
      const scene = variant?.scene ?? 'bar';
      // The first variant on a fresh page can arrive before the world exists.
      let worldReady = false;
      for (let attempt = 0; attempt < 120 && !worldReady; attempt++) {
        worldReady = await page.evaluate(() => !!window.__game?.sim?.player);
        if (!worldReady) await wait(500);
      }
      if (!worldReady) throw new Error('offline world never became available');
      // The /dev arm (offline dev commands) rises a hill in the Drakelands now
      // and stands the character on its rim, inside the zone, so the bar shows
      // and the ring is at their feet. The character is levelled first so the
      // trickle would pay them (not needed for the shot, but the honest state).
      const risen = await page.evaluate(() => {
        const game = window.__game;
        if (!game?.sim) return { ok: false, reason: 'offline world is unavailable' };
        game.sim.setPlayerLevel(20);
        game.sim.chat('/dev hill drakelands');
        return { ok: !!game.sim.hillInfo, reason: 'no hill rose (dev commands off?)' };
      });
      if (!risen.ok) throw new Error(risen.reason);
      // The teleport into the Drakelands shows the zone loading screen; the bar
      // and the ring are only honest evidence once it has cleared.
      let loaded = false;
      for (let attempt = 0; attempt < 120 && !loaded; attempt++) {
        loaded = await page.evaluate(() => {
          const el = document.getElementById('loading-screen');
          if (!el) return true;
          const cs = getComputedStyle(el);
          return cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0;
        });
        if (!loaded) await wait(500);
      }
      if (!loaded) throw new Error('the zone loading screen never cleared');
      await wait(3_000);
      const bar = await pollForSize(page, '#hill-bar');
      if (!bar) throw new Error('the hill bar never showed');
      if (scene === 'field') return {};
      const rect = await page.evaluate(() => {
        const el = document.querySelector('#hill-bar');
        if (!(el instanceof HTMLElement)) return null;
        const r = el.getBoundingClientRect();
        return { x: r.left, y: r.top, width: r.width, height: r.height };
      });
      if (!rect) throw new Error('the hill bar has no box');
      const pad = 12;
      return {
        clip: {
          x: Math.max(0, rect.x - pad),
          y: Math.max(0, rect.y - pad),
          width: rect.width + pad * 2,
          height: rect.height + pad * 2,
        },
      };
    },
  },
  {
    key: 'ravenrift',
    label:
      'Thornhollow Fields 5v5 battleground: field, gatehouse, carry, queue window, mobile scoreboard',
    // Match the SOURCE files (the `.ts` suffixes keep the sim/render tests from
    // classifying as visual).
    when: [
      'sim/battleground_layout.ts',
      'render/battleground.ts',
      'render/battleground_core.ts',
      'ui/hud/battleground/',
      'sim/social/battleground.ts',
    ],
    variants: [
      { key: 'queue-window', scene: 'queue' },
      // The same queue window under a Saturday clock: the weekly Double Honor
      // chip is only honest evidence when the event decision itself ran.
      { key: 'queue-window-double-honor', scene: 'queue', beforeLoad: saturdayClockSeed },
      // First staged scene on purpose: the match seating just placed the
      // player on their real spawn point, and the DEFAULT chase camera is the
      // honest witness for the spawn-clearance contract (no camDist override).
      { key: 'spawn-camera', scene: 'spawn' },
      { key: 'field', scene: 'field' },
      { key: 'gatehouse', scene: 'gatehouse' },
      { key: 'carry-scoreboard', scene: 'carry' },
      { key: 'scoreboard-mobile', scene: 'carry', mobile: true },
      { key: 'match-board', scene: 'board' },
      // The kill feed carries PLAYER NAMES, which run to 24 characters, so the
      // shot deliberately uses long ones: the shearing this scene exists to
      // witness only shows up once a name is wider than the banner.
      { key: 'kill-feed', scene: 'killfeed' },
      { key: 'field-map', scene: 'map' },
      // last on purpose: it kills the player, which would pollute later scenes
      { key: 'graveyard', scene: 'graveyard' },
    ],
    async capture(page, variant) {
      const scene = variant?.scene ?? 'field';
      if (scene === 'queue') {
        const opened = await page.evaluate(() => {
          const game = window.__game;
          if (!game?.sim) return { ok: false, reason: 'offline world is unavailable' };
          game.hud.toggleBattleground();
          return { ok: true };
        });
        if (!opened.ok) return { skip: opened.reason };
        const ready = await pollForSize(page, '#arena-window');
        if (!ready) return { skip: 'the PvP window never became visible' };
        return { clip: '#arena-window' };
      }
      // Stage a live 5v5 offline: nine bots + the player queue, the form-up is
      // fast-forwarded, and the camera frames the requested scene. Idempotent:
      // a match already staged by an earlier variant is reused.
      const staged = await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        if (!sim?.player) return { ok: false, reason: 'offline world is unavailable' };
        if (!sim.bgMatchFor(sim.player.id)) {
          const classes = [
            'warrior',
            'paladin',
            'hunter',
            'rogue',
            'mage',
            'priest',
            'shaman',
            'warlock',
            'druid',
          ];
          const names = ['Bryn', 'Cael', 'Dax', 'Eira', 'Finn', 'Gust', 'Hale', 'Ivo', 'Jor'];
          const botPids = [];
          for (let i = 0; i < 9; i++) {
            const pid = sim.addPlayer(classes[i], names[i]);
            const e = sim.entities.get(pid);
            e.level = 20;
            sim.bgQueueJoin(pid);
            botPids.push(pid);
          }
          sim.player.level = Math.max(20, sim.player.level);
          sim.bgQueueJoin();
          window.__bgShotBotPids = botPids;
        }
        return { ok: true };
      });
      if (!staged.ok) return { skip: staged.reason };
      await wait(400); // one tick pops the queue and opens the ready-check proposal
      // The queue pop is a ready-check now, not a direct seat: every one of the
      // ten has to accept before the match seats, which is also why a capture
      // that skipped this step shot the Accept/Decline popup instead of the
      // field. Answer for the player and all nine bots.
      await page.evaluate(() => {
        const sim = window.__game.sim;
        sim.bgRespond(true);
        for (const pid of window.__bgShotBotPids ?? []) sim.bgRespond(true, pid);
      });
      await wait(400); // one tick seats the accepted proposal
      const live = await page.evaluate(() => {
        const game = window.__game;
        const sim = game.sim;
        const match = sim.bgMatchFor(sim.player.id);
        if (!match) return { ok: false, reason: 'match never seated' };
        if (match.state === 'countdown') match.timer = 0.05; // skip the form-up
        return { ok: true };
      });
      if (!live.ok) return { skip: live.reason };
      await wait(600);
      await page.evaluate((sceneKey) => {
        const game = window.__game;
        const sim = game.sim;
        const match = sim.bgMatchFor(sim.player.id);
        const myTeam = match.teams[0].includes(sim.player.id) ? 0 : 1;
        const p = sim.player;
        const tp = (x, z) => {
          p.pos.x = x;
          p.pos.z = z;
          p.prevPos = { ...p.pos };
        };
        if (sceneKey === 'spawn') {
          // No teleport: the seating placed us on the spawn ring. Face the
          // enemy keep and put the chase camera behind at its defaults.
          p.facing = myTeam === 0 ? 0 : Math.PI;
          game.input.camYaw = p.facing;
        } else if (sceneKey === 'field') {
          // mid-field, camera pulled up and back over my keep's approach;
          // offset east of the approach rune so the shot shows it LIVE
          // instead of seizing it by standing on it
          const home = match.flags[myTeam].home;
          tp(home.x + 6, home.z + (myTeam === 0 ? 26 : -26));
          game.input.camYaw = p.facing = myTeam === 0 ? 0 : Math.PI;
          game.input.camDist = 24;
          game.input.camPitch = 0.72;
        } else if (sceneKey === 'gatehouse') {
          // inside the south gatehouse, on the courtyard-door line (x -30,
          // the 4yd door at x -32..-28), looking south through the room: the
          // ambush crates, the offset field-side door beyond. The camera backs
          // out through the courtyard door, so it never clips a wall.
          const home = match.flags[0].home;
          tp(home.x - 30, home.z + 66);
          p.facing = Math.PI;
          game.input.camYaw = Math.PI;
          game.input.camDist = 11;
          game.input.camPitch = 0.6;
        } else {
          // carry: stand on the ENEMY flag; the deliberate press follows
          const foe = match.flags[myTeam === 0 ? 1 : 0];
          tp(foe.pos.x, foe.pos.z);
        }
      }, scene);
      if (scene === 'carry' || scene === 'board') {
        await wait(300);
        await page.evaluate(() => {
          window.__game.sim.bgFlagAction();
          window.__game.input.camDist = 11;
          window.__game.input.camPitch = 0.4;
        });
        await wait(800);
      }
      if (scene === 'killfeed') {
        // Push straight at the feed rather than staging real deaths: the banner
        // is the subject, and real kills give no control over the NAME LENGTHS
        // that decide whether it shears.
        await page.evaluate(() => {
          const feed = window.__game.hud.bgKillFeed;
          const now = performance.now() / 1000;
          feed.push(
            { killerName: 'MYTxMeykolZ', victimName: 'PEEKOMAXIMUS', killerTeam: 1, victimTeam: 0 },
            now,
          );
          feed.push(
            { killerName: 'Nine', victimName: 'NUNCHUCKS', killerTeam: 0, victimTeam: 1 },
            now,
          );
          feed.push(
            {
              killerName: 'Bramblethornwick',
              victimName: 'Stormhammerfel',
              killerTeam: 1,
              victimTeam: 0,
            },
            now,
          );
        });
        await wait(400);
        return { clip: '#bg-killfeed' };
      }
      if (scene === 'board') {
        // pin the hover-expanded match board open and shoot just the strip
        await page.evaluate(() => {
          document.querySelector('#bg-scoreboard')?.classList.add('expanded');
        });
        await wait(400);
        return { clip: '#bg-scoreboard' };
      }
      if (scene === 'map') {
        // the M-key world map's Thornhollow Fields surface (schematic + honest markers)
        const mapOk = await page.evaluate(() => {
          const game = window.__game;
          if (!game.sim.bgMatchFor(game.sim.player.id)) return false; // staging lost
          game.hud.toggleMap();
          return true;
        });
        if (!mapOk) return { skip: 'match staging lost before the map scene' };
        await wait(600);
        return { clip: '#map-window' };
      }
      if (scene === 'graveyard') {
        await page.evaluate(() => {
          const sim = window.__game.sim;
          const p = sim.player;
          sim.ctx.dealDamage(null, p, 9_999_999, false, 'physical', null, 'hit');
        });
        await wait(400);
        await page.evaluate(() => {
          // Drive the REAL death-overlay button, not the sim hook: this shot
          // is also the regression check that the Release path works in a
          // battleground (the sim-hook version masked a dead button once).
          document.querySelector('#release-btn')?.click();
          window.__game.input.camDist = 13;
          window.__game.input.camPitch = 0.55;
        });
        await wait(600);
        await page.evaluate(() => {
          const game = window.__game;
          game.input.camYaw = game.sim.player.facing; // chase behind the spirit
        });
        await wait(1200);
      }
      await wait(2600); // let the field build + banners settle
      return {};
    },
  },
  {
    key: 'cosmetics-window',
    label: 'Cosmetics window: account mount skins, weapon skins, and mech chromas',
    when: ['ui/hud/cosmetics/cosmetics', 'i18n.catalog/cosmetics', 'sim/content/mount_skins'],
    variants: [
      { key: 'desktop', beforeLoad: lowGraphicsSeed },
      { key: 'mobile', mobile: true, beforeLoad: lowGraphicsSeed },
    ],
    async capture(page) {
      const opened = await page.evaluate(() => {
        const game = window.__game;
        if (!game?.hud || !game?.sim) return { ok: false, reason: 'offline world is unavailable' };
        const sim = game.sim;
        // An owned mount (so the "needs a ride" hint stays away), the whole mount
        // skin catalog owned with one worn, a couple of Armory skins, and one mech
        // chroma: every tab has something to show. Offline-only seams.
        sim.addItem('reins_valorsteed', 1);
        sim.accountCosmetics = {
          ...sim.accountCosmetics,
          mountSkinIds: [
            'mech_bird',
            'chimeglass_tortoise',
            'rickshaw_mount',
            'goblin_rocket_sled',
            'rallycart_rxt',
          ],
          weaponSkinIds: ['ice_fang_sword', 'glaciersplit_axe'],
          mechChromaIds: ['amber_crimson', 'onyx_gold'],
        };
        sim.changeMountSkin('mech_bird');
        return { ok: true };
      });
      if (!opened.ok) return { skip: opened.reason };
      // The first-spawn greeting (#tutorial-greeting, Ferryman Odo) is a
      // window on top of the spawn: close it the way a player does, then open.
      await page.evaluate(() => {
        const greeting = document.getElementById('tutorial-greeting');
        if (greeting instanceof HTMLElement && getComputedStyle(greeting).display !== 'none') {
          [...greeting.querySelectorAll('button')].at(-1)?.click();
        }
      });
      await wait(400);
      await page.evaluate(() => {
        window.__game?.hud?.toggleCosmetics?.();
      });
      await wait(400);
      const ready = await pollForSize(page, '#cosmetics-window');
      if (!ready) return { skip: 'the cosmetics window never became visible' };
      return { clip: '#cosmetics-window' };
    },
  },
  {
    key: 'mount-inspect',
    label: 'WOC Store mount skin preview: the player riding the skin before Buy',
    when: [
      'ui/mount_inspect_controller',
      'ui/store_mount_card_view',
      'ui/store_inspect_deps',
      'render/mount_preview',
      'ui/daily_rewards_window',
    ],
    variants: [
      { key: 'desktop', beforeLoad: lowGraphicsSeed },
      { key: 'mobile', mobile: true, beforeLoad: lowGraphicsSeed },
    ],
    async capture(page) {
      await dismissArrivalGreeting(page);
      // A stub Claudium service pricing the mount skins (kind 'skin'), so the
      // Machine Stable strip paints priced cards and the overlay offers Buy.
      // An owned mount keeps the "needs a ride" hint away once a skin is owned.
      const staged = await page.evaluate(() => {
        const game = window.__game;
        if (!game?.hud || !game?.sim) return { ok: false, reason: 'offline world is unavailable' };
        game.sim.addItem('reins_valorsteed', 1);
        const storeItems = [
          'mech_bird',
          'chimeglass_tortoise',
          'rickshaw_mount',
          'goblin_rocket_sled',
        ].map((itemId, i) => ({
          itemId,
          name: itemId,
          kind: 'skin',
          costClaudium: 1200 + i * 100,
          owned: false,
        }));
        game.hud.attachClaudium({
          balance: async () => 5000,
          storeSnapshot: async () => ({ available: true, balance: 5000, storeItems }),
          snapshot: async () => ({ available: false, packs: [], rails: [] }),
          buy: async () => {},
          spend: async () => ({
            granted: false,
            balance: 5000,
            costClaudium: null,
            reason: 'unavailable',
          }),
        });
        game.hud.toggleDailyRewards();
        return { ok: true };
      });
      if (!staged.ok) return { skip: staged.reason };
      const card = await pollForSize(page, '[data-store-mount-inspect="mech_bird"]');
      if (!card) return { skip: 'the Machine Stable card never painted' };
      await page.evaluate(() => {
        document.querySelector('[data-store-mount-inspect="mech_bird"]')?.click();
      });
      const overlay = await pollForSize(
        page,
        '.mount-inspect-overlay .armory-inspect-stage canvas',
      );
      if (!overlay) return { skip: 'the mount inspect overlay never opened' };
      // The mount GLB is lazy: give the fetch, the rig build and the first
      // frames time to land so the shot shows the rider on the saddle.
      await wait(6000);
      return { clip: '.mount-inspect-overlay .armory-inspect' };
    },
  },
  {
    key: 'town-focus',
    label: 'Town Focus panel: a queued free-tier re-spec (the Saved line and the countdown)',
    when: [
      'ui/town_focus_view.ts',
      'ui/town_focus_window.ts',
      'sim/professions/town_focus_pending.ts',
      'sim/professions/town_focus_commands.ts',
    ],
    variants: [
      { key: 'desktop', beforeLoad: lowGraphicsSeed },
      { key: 'mobile', beforeLoad: lowGraphicsSeed, mobile: true },
    ],
    async capture(page) {
      await dismissArrivalGreeting(page);
      await awaitVeilSettled(page);
      // Stand in the Eastbrook hub (zone 1, `ZONES[0].hub`; the panel is
      // town-gated), the reliquary targets' teleport idiom.
      const moved = await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        const game = window.__game;
        const sim = game?.sim;
        const p = sim?.player;
        if (!game || !sim || !p) return { ok: false, reason: 'offline world is unavailable' };
        const ground = sim.groundPos(-14, -100);
        p.pos.x = ground.x;
        p.pos.y = ground.y;
        p.pos.z = ground.z;
        p.prevPos = { ...p.pos };
        sim.rebucket?.(p);
        return { ok: true };
      });
      if (!moved.ok) return { skip: moved.reason };
      // The cross-zone teleport re-arms the loading veil while the hub streams
      // in; the panel and its shot must both land on a painted world.
      await awaitVeilSettled(page);
      const staged = await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        if (!sim || !game?.hud) return { ok: false, reason: 'offline world is unavailable' };
        // Queue a free-tier re-spec the way a player does: ten points on silk,
        // Save. The baseline shows the same panel with the old committed rows.
        sim.setTownFocus({ silk: 10 }, 'time');
        game.hud.toggleTownFocus?.();
        return { ok: true, open: game.hud.townFocusOpen === true };
      });
      if (!staged.ok) return { skip: staged.reason };
      if (!staged.open) return { skip: 'the Town Focus panel never opened' };
      const ready = await pollForSize(page, '#town-focus-window');
      if (!ready) return { skip: 'the Town Focus panel never became visible' };
      await wait(400);
      return { clip: '#town-focus-window' };
    },
  },
  {
    key: 'dev-command-travel',
    label: 'Developer Command Center: the Travel tab (teleport, town hub, dungeon, raid cards)',
    when: ['ui/dev_command_view.ts', 'ui/dev_command_window.ts', 'sim/dev/town_teleport.ts'],
    variants: [{ key: 'desktop', beforeLoad: lowGraphicsSeed }],
    async capture(page) {
      // The dev GUI is gated on import.meta.env.DEV (the Vite dev client this
      // rig drives), so toggling it offline is the real player path.
      const opened = await page.evaluate(() => {
        const game = window.__game;
        if (!game?.hud) return { ok: false, reason: 'offline world is unavailable' };
        if (!game.hud.toggleDevCommandWindow?.()) {
          return { ok: false, reason: 'dev commands are unavailable on this client' };
        }
        return { ok: true };
      });
      if (!opened.ok) return { skip: opened.reason };
      const ready = await pollForSize(page, '#dev-command-window');
      if (!ready) return { skip: 'the developer command window never became visible' };
      await page.evaluate(() => {
        document.querySelector('[data-dev-category="travel"]')?.click();
      });
      await wait(300);
      return { clip: '#dev-command-window' };
    },
  },
  {
    key: 'hide-interface',
    label: 'Hide Interface (Alt+Z): the whole HUD hidden for a clean screenshot',
    when: ['ui/interface_visibility', 'game/pet_commands'],
    // Two legs on the lowest preset: the HUD as it stands, then the REAL bound
    // key (Alt+Z through the keyboard, never the debug hook) hiding it.
    variants: [
      { key: 'shown', beforeLoad: seedLowGraphicsPreset },
      { key: 'hidden', beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page, variant) {
      await dismissArrivalGreeting(page);
      await awaitVeilSettled(page);
      if (variant?.key === 'hidden') {
        await page.keyboard.down('Alt');
        await page.keyboard.press('KeyZ');
        await page.keyboard.up('Alt');
        // The first #ui children are the visually-hidden a11y live regions,
        // which the hide set deliberately leaves alone: probe a real frame.
        const state = await page.evaluate(() => ({
          bodyClass: document.body.classList.contains('interface-hidden'),
          frame: getComputedStyle(document.querySelector('#ui > :not(.visually-hidden)'))
            .visibility,
          plates: getComputedStyle(document.getElementById('nameplates')).visibility,
        }));
        if (!state.bodyClass || state.frame !== 'hidden' || state.plates !== 'hidden') {
          throw new Error(`Alt+Z did not hide the interface: ${JSON.stringify(state)}`);
        }
        await wait(600);
      }
      return { clip: null };
    },
  },
  {
    key: 'guild-board',
    label: 'Guild Signpost window: category filter, new-player-friendly chip, officers online',
    // Committed frames live in docs/screenshots/guild-pledge-board/ (categories-*).
    when: ['ui/hud/guild_board/', 'ui/guild_leaderboard_view.ts', 'sim/guild_board_category.ts'],
    // The offline Sim ranks no guilds, so the recipe seeds a fixture page on
    // the IWorld seam the window reads (guildLeaderboard + socialInfo), the
    // way the sim.addItem recipes seed bags: the painter renders exactly what
    // the online mirror would hand it. The Proving Shore variants open with
    // the board id the tutorial island's signpost emits (the filter ticked);
    // the town variant opens on the whole ranking.
    variants: [
      { key: 'proving-shore-desktop', boardId: 'proving_shore_noticeboard' },
      { key: 'town-desktop', boardId: 'eastbrook_noticeboard' },
      { key: 'proving-shore-mobile', boardId: 'proving_shore_noticeboard', mobile: true },
    ],
    async capture(page, variant) {
      await dismissArrivalGreeting(page);
      const opened = await page.evaluate((boardId) => {
        const game = window.__game;
        if (!game?.hud || !game?.sim) return { ok: false, reason: 'offline world is unavailable' };
        const guild = (rank, name, xp, members, top, extra) => ({
          rank,
          name,
          memberCount: members,
          totalLifetimeXp: xp,
          topLevel: top,
          pledgesOpen: true,
          ...extra,
        });
        const all = [
          guild(1, 'Stormcallers', 2_600_000, 38, 60, {
            pledgeMinLevel: 20,
            pledgeNote: 'Raid nights Tue and Thu, alts welcome.',
            onlineOfficers: [
              { name: 'Brannoc', rank: 'leader' },
              { name: 'Wrenfield', rank: 'officer' },
            ],
          }),
          guild(2, 'Lanternmere Wardens', 1_140_000, 27, 58, {
            pledgeNote: 'Chill, invites open, we help you gear.',
            newPlayerFriendly: true,
            onlineOfficers: [{ name: 'Maelis', rank: 'officer' }],
          }),
          guild(3, 'Hollow Crown', 620_000, 12, 44, { pledgesOpen: false }),
          guild(4, 'The Long Ferry', 310_000, 19, 31, {
            pledgeNote: 'New to ClaudeCraft? Start here.',
            newPlayerFriendly: true,
          }),
          guild(5, 'Gullhaven Rovers', 96_000, 6, 18, { newPlayerFriendly: true }),
        ];
        game.sim.guildLeaderboard = async (pg = 0, size = 20, category = null) => {
          const rows = category ? all.filter((g) => g.newPlayerFriendly) : all;
          // The served page echoes the category it applied (the window
          // renders the filter it GOT, not the one it asked for).
          return {
            leaders: rows.slice(0, size),
            page: pg,
            pageCount: 1,
            total: rows.length,
            pageSize: size,
            ...(category ? { category } : {}),
          };
        };
        game.sim.socialInfo = { friends: [], blocks: [], ignores: [], guild: null, myPledge: null };
        game.hud.openGuildBoard(boardId);
        return { ok: true };
      }, variant.boardId);
      if (!opened.ok) return { skip: opened.reason };
      const ready = await pollForSize(page, '#guild-board-window .lb-guild-entry');
      if (!ready) return { skip: 'the guild board never rendered its rows' };
      // The arrival greeting can spawn a beat after the board opens and sit
      // over it; sweep its confirm through the settle window (the
      // professions target's idiom) so the frame shows the board alone.
      for (let i = 0; i < 6; i++) {
        await page.evaluate(() => {
          document.querySelector('#tutorial-greeting button')?.click();
          document.querySelector('#tutorial-greeting')?.remove();
          document.querySelector('.tut-skip')?.click();
        });
        await wait(400);
      }
      return { clip: '#guild-board-window' };
    },
  },
  {
    key: 'guild-pledge-settings',
    label: 'Social window Pledges tab: the recruiting editor with the new-player-friendly opt-in',
    // Committed frames live in docs/screenshots/guild-pledge-board/ (categories-*).
    when: ['ui/social_window.ts', 'ui/social_view.ts', 'sim/guild_board_category.ts'],
    // The Pledges tab exists for officer-plus members only and guilds are
    // online-only, so the recipe seeds a Guild Master's social mirror on the
    // IWorld seam and clicks the real tab.
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      await dismissArrivalGreeting(page);
      const opened = await page.evaluate(() => {
        const game = window.__game;
        if (!game?.hud || !game?.sim) return { ok: false, reason: 'offline world is unavailable' };
        game.sim.socialInfo = {
          friends: [],
          blocks: [],
          ignores: [],
          myPledge: null,
          guild: {
            id: 1,
            name: 'Lanternmere Wardens',
            rank: 'leader',
            motd: '',
            motdSetBy: '',
            members: [],
            events: [],
            pledgeSettings: {
              enabled: true,
              minLevel: 1,
              note: 'Chill, invites open, we help you gear.',
              newPlayerFriendly: true,
            },
            pledges: [
              { id: 21, name: 'Hopeful', cls: 'mage', level: 12, realm: 'Test', sinceMs: 1 },
            ],
            tier: 1,
          },
        };
        game.hud.toggleSocial();
        return { ok: true };
      });
      if (!opened.ok) return { skip: opened.reason };
      const ready = await pollForSize(page, '#social-window');
      if (!ready) return { skip: 'the social window never became visible' };
      const tabbed = await page.evaluate(() => {
        const tab = document.querySelector('#social-window [data-tab="pledges"]');
        if (!(tab instanceof HTMLElement)) return false;
        tab.click();
        return true;
      });
      if (!tabbed) return { skip: 'the Pledges tab did not render (not officer-plus?)' };
      const editor = await pollForSize(page, '#social-window .soc-pledge-settings');
      if (!editor) return { skip: 'the pledge settings editor never rendered' };
      await wait(400);
      return { clip: '#social-window' };
    },
  },
  {
    key: 'event-calendar',
    label: 'Event Calendar window: recurring system-event rows',
    when: ['ui/calendar_view.ts', 'ui/calendar_window.ts'],
    // Saturday clock on purpose: the month grid rings "today" on a Saturday,
    // the day both weekly PvP rows (Arena Clash, Double Honor Day) land on.
    variants: [{ key: 'calendar-window', beforeLoad: saturdayClockSeed }],
    async capture(page) {
      const opened = await page.evaluate(() => {
        const game = window.__game;
        if (!game?.hud) return { ok: false, reason: 'offline world is unavailable' };
        game.hud.toggleCalendar();
        return { ok: true };
      });
      if (!opened.ok) return { skip: opened.reason };
      const ready = await pollForSize(page, '#calendar-window');
      if (!ready) return { skip: 'the calendar window never became visible' };
      return { clip: '#calendar-window' };
    },
  },
  {
    key: 'skill-milestone-plate',
    label: 'Banner: gathering skill milestone plate (#2934)',
    when: ['ui/hud/professions/skill_level_toast_view'],
    // Drives the REAL observation path: the handleEvents tail baselines the
    // live meta proficiency on one drain, then a later mutation crosses 25 (a
    // milestone, safely below the 100/200 deed bands so no deed plate
    // contends for the slot) and the copper plate paints through the live
    // 20 Hz drain with its crest, fade, and chime. On a base build without
    // the feature nothing paints and the shot falls back to the whole HUD,
    // which is the honest BEFORE frame.
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      // The camera choice, tutorial prompt, and GPU notice each appear on
      // their own schedule after entry, so sweep the dismissals through the
      // settle window instead of clicking once. The window also lets the
      // zone-entry banner clear: a live ambient banner would hold the slot
      // and queue the celebration plate past the shot.
      for (let i = 0; i < 12; i++) {
        await page.evaluate(() => {
          document.querySelector('.camera-prompt-confirm')?.click();
          document.querySelector('.tut-skip')?.click();
          document.querySelector('.gpu-notice-dismiss')?.click();
        });
        await wait(500);
      }
      // The offline world can lag the page's load event by several seconds on
      // a cold transform cache, so poll for the player meta instead of
      // failing one probe.
      let staged = { ok: false, reason: 'player meta is unavailable' };
      for (let i = 0; i < 20 && !staged.ok; i++) {
        staged = await page.evaluate(() => {
          const sim = window.__game?.sim;
          const meta = sim?.players?.get?.(sim?.playerId);
          if (!meta?.gatheringProficiency)
            return { ok: false, reason: 'player meta is unavailable' };
          meta.gatheringProficiency.mining = 24.2;
          return { ok: true };
        });
        if (!staged.ok) await wait(500);
      }
      if (!staged.ok) throw new Error(staged.reason);
      // One drain observes 24.2 (a chat line, no plate), then the crossing
      // below celebrates.
      await wait(600);
      const crossed = await page.evaluate(() => {
        const sim = window.__game?.sim;
        const meta = sim?.players?.get?.(sim?.playerId);
        if (!meta?.gatheringProficiency) return { ok: false, reason: 'world went away' };
        meta.gatheringProficiency.mining = 25.1;
        return { ok: true };
      });
      if (!crossed.ok) throw new Error(crossed.reason);
      // Poll for the SKILL plate at full opacity and shoot immediately: the
      // class check keeps a live ambient banner (the Ravenpost mail line has
      // raced this shot) from satisfying the poll while the celebration sits
      // queued behind it, and the generous window covers that queued case
      // (ambient hold plus advance gap plus the 1.2s fade). On a base build
      // without the feature the poll exhausts and the frame is the honest
      // BEFORE. Whole HUD, not a tight '#banner' crop: the plate reads in
      // context and the BEFORE frame keeps identical framing.
      for (let i = 0; i < 60; i++) {
        const visible = await page.evaluate(() => {
          // Overlays keep their own schedules (the tutorial re-prompts), so
          // keep dismissing right up to the shot.
          document.querySelector('.camera-prompt-confirm')?.click();
          document.querySelector('.tut-skip')?.click();
          document.querySelector('.gpu-notice-dismiss')?.click();
          const el = document.querySelector('#banner');
          return (
            el?.classList.contains('banner-skill') && Number(getComputedStyle(el).opacity) > 0.95
          );
        });
        if (visible) break;
        await wait(100);
      }
      return { clip: '#ui' };
    },
  },
  {
    key: 'longbuff-vfx',
    label: 'Long-worn buff read: buffed character idle past the cast moment',
    when: ['render/ability_vfx'],
    variants: [
      {
        key: 'aether-insight-desktop',
        charClass: 'mage',
        charName: 'Aetherwise',
        abilityId: 'arcane_intellect',
      },
      // The cast MOMENT is the policy's untouched half: shoot the warrior
      // shout mid-ring so the expanding ground ring is proven to still run.
      {
        key: 'iron-bellow-cast-desktop',
        charClass: 'warrior',
        charName: 'Thorgar',
        abilityId: 'battle_shout',
        castMomentMs: 450,
      },
    ],
    async capture(page, variant) {
      await page.waitForFunction(
        () => {
          const loading = document.querySelector('#loading-screen');
          const ui = document.querySelector('#ui');
          return (
            document.body.classList.contains('game-active') &&
            !!ui &&
            getComputedStyle(ui).display !== 'none' &&
            !!loading &&
            !loading.classList.contains('visible')
          );
        },
        { timeout: 90000, polling: 200 },
      );
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      const staged = await page.evaluate((shot) => {
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        if (!game || !sim || !player) {
          return { ok: false, reason: 'offline world is unavailable' };
        }
        sim.setPlayerLevel?.(20, player.id);
        player.resource = player.maxResource;
        player.targetId = null;
        game.hud.hotbarActions[0] = { type: 'ability', id: shot.abilityId };
        game.hud.saveSlotMap?.();
        return { ok: true };
      }, variant);
      if (!staged.ok) throw new Error(staged.reason);
      // A cast-moment shot happens seconds after entry, where the level-up
      // deed banners still occupy mid-screen; let them clear first.
      if (variant.castMomentMs) await wait(5200);

      // Exercise the same click handler a player uses on the primary action
      // bar (an untargeted party buff self-casts); never inject the aura.
      let auraApplied = false;
      for (let attempt = 0; attempt < 2 && !auraApplied; attempt++) {
        const clicked = await page.evaluate((abilityId) => {
          const game = window.__game;
          const player = game?.sim?.player;
          const button = document.querySelector('.action-btn[data-hotbar-slot="1"]');
          if (!game || !player || !button) return false;
          player.resource = player.maxResource;
          game.hud.hotbarActions[0] = { type: 'ability', id: abilityId };
          game.hud.saveSlotMap?.();
          button.click();
          return true;
        }, variant.abilityId);
        if (!clicked) throw new Error('primary action slot 1 is unavailable');
        for (let poll = 0; poll < 24 && !auraApplied; poll++) {
          await wait(200);
          auraApplied = await page.evaluate(
            (abilityId) => !!window.__game?.sim?.player?.auras.some((a) => a.id === abilityId),
            variant.abilityId,
          );
        }
      }
      if (!auraApplied) throw new Error('buff aura never applied');

      // A castMomentMs variant shoots INSIDE the cast ceremony (the shout
      // ring mid-expansion); the default waits the whole cast moment out
      // (shell flash 1.2s + linger 2s + gain swirl) so whatever remains is a
      // HELD read, which is what the before/after pair is meant to show.
      await wait(variant.castMomentMs ?? 4500);
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      return {};
    },
  },
  {
    key: 'cc-bands',
    label: 'Held crowd-control bands (stun, root, fear) worn past the cast moment',
    // How long to wait for the cast to land its aura. Generous on purpose:
    // the offline sim advances on the client's own frame loop, which under
    // headless SwiftShader runs in stalled bursts, so a 1.5s cast has taken
    // anywhere from 3s to past 12s of wall clock on a loaded host. Expiring
    // early reports "aura never applied", which reads as bad target data
    // rather than a slow machine.
    ccAuraPollBudgetMs: 25000,
    // One token, and it covers the whole shipping surface: the bands live in
    // 'render/ability_vfx_core.ts' plus 'render/ability_vfx/{fx,painter,
    // sequencer}.ts', all of which this prefix matches. (An earlier
    // 'stun_stars' token named no shipping module at all, so it only ever
    // matched the test file.)
    when: ['render/ability_vfx'],
    variants: [
      // One variant per band type, each staged on a class that actually owns
      // the ability. `level` is the ability's own learn level (the rank the
      // duration below refers to), `auraKind`/`auraId` are exactly what the
      // band rule keys off, and `settleMs` is how long past the aura landing
      // the shutter waits.
      //
      // settleMs is set per variant against ONE constraint: land inside the
      // band's full-alpha read (the alpha fades over the aura's final second)
      // while clearing the sequencer's cast-moment burst (~1.8s). The capture
      // pipeline spends another ~0.7s between the aura poll and the shutter.
      {
        // Sundering Gavel rank 2 (4s stun) rather than Storm Bolt (3s): the
        // longer stun is what keeps the shot inside the full-alpha read.
        key: 'sundering-gavel-desktop',
        charClass: 'paladin',
        charName: 'Aurelius',
        abilityId: 'hammer_of_justice',
        level: 16,
        auraKind: 'stun',
        settleMs: 1900,
      },
      {
        // Icebind (frost_nova): 8s, instant, and self-centred, so the nearby
        // victim is rooted with no cast to stall on. Chosen over Gripping
        // Roots deliberately. Every player root ability has an authored vfx
        // spec, so all of them ALREADY wear a spec-coloured worn-debuff
        // ground band, and shot against the nature-green Gripping Roots the
        // new band is green on green and proves nothing. Icebind's spec is
        // frost BLUE, so the green ankle shards this change adds are
        // unmistakably the new read. (The genuinely uncovered root sources
        // are the unspec'd ones, above all the mob ensnare affix, but those
        // land on an rng chance during a mob swing and cannot be staged
        // deterministically in a screenshot.)
        // Staged wider off-axis and a yard further out than the head-space
        // variants: a first capture put the victim's feet behind the
        // player's own rig.
        key: 'icebind-desktop',
        charClass: 'mage',
        charName: 'Frosthollow',
        abilityId: 'frost_nova',
        level: 5,
        auraKind: 'root',
        offsetAngle: 1,
        distance: 5.5,
        settleMs: 1900,
      },
      {
        // Harrow: 8s. A feared mob RUNS, and that is the one framing problem
        // in this family: a first capture at 1.1s found the victim already
        // across the square and illegible. So this variant shoots as soon as
        // the aura lands rather than settling past the cast-moment burst,
        // which is safe precisely because of the handoff this change adds:
        // the held band stands the cast stars down the frame it wins a slot,
        // so what is on screen is already the violet band, not yellow stars.
        // (On the BEFORE side of the pair that same moment shows the yellow
        // stun stars this archetype flashed for every control ability alike,
        // which is exactly the misread the band replaces.)
        key: 'harrow-desktop',
        charClass: 'warlock',
        charName: 'Vexmoor',
        abilityId: 'fear',
        level: 14,
        auraKind: 'incapacitate',
        auraId: 'fear_incap',
        // Left on the default off-axis placement. Swinging it to the player's
        // other side to clear the town NPCs from the flee path stopped the
        // cast landing at all (two runs, "aura never applied"), so the
        // occasional frame where the victim ends up behind a guard is the
        // better trade against a variant that does not capture.
        pollMs: 150,
        settleMs: 0,
      },
    ],
    async capture(page, variant) {
      await page.waitForFunction(
        () => {
          const loading = document.querySelector('#loading-screen');
          const ui = document.querySelector('#ui');
          return (
            document.body.classList.contains('game-active') &&
            !!ui &&
            getComputedStyle(ui).display !== 'none' &&
            !!loading &&
            !loading.classList.contains('visible')
          );
        },
        { timeout: 90000, polling: 200 },
      );
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      // Stage: level to the ability's learn level, stand a durable mob in
      // front of the player (pumped hp so stray aggro damage cannot kill it:
      // the shot needs the mob ALIVE and controlled), and arm the ability on
      // slot 1. The control aura itself is applied by the real cast click
      // below, never injected.
      const staged = await page.evaluate((shot) => {
        // The entry overlays can race the shared dismissal on a cold profile;
        // clear them here too (the bags-target idiom) so they cannot sit over
        // the world at shutter time.
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        if (!game || !sim || !player) return { ok: false, reason: 'offline world is unavailable' };
        sim.setPlayerLevel?.(shot.level, player.id);
        player.resource = player.maxResource;
        let mob = null;
        let best = Infinity;
        for (const e of sim.entities.values()) {
          if (e.kind !== 'mob' || e.hp <= 0 || e.id === player.id) continue;
          const d = (e.pos.x - player.pos.x) ** 2 + (e.pos.z - player.pos.z) ** 2;
          if (d < best) {
            best = d;
            mob = e;
          }
        }
        if (!mob) return { ok: false, reason: 'no living mob in the offline world' };
        mob.maxHp = 4000;
        mob.hp = 4000;
        // Re-home the mob in front of the player (spawn/leash anchors too, or
        // its AI walks it back home during the banner wait below, out of the
        // Gavel's 10 yd range; the corpse-target recipe's idiom).
        mob.pos.x = player.pos.x + Math.sin(player.facing) * 6;
        mob.pos.z = player.pos.z + Math.cos(player.facing) * 6;
        mob.pos.y = player.pos.y;
        if (mob.prevPos) {
          mob.prevPos.x = mob.pos.x;
          mob.prevPos.y = mob.pos.y;
          mob.prevPos.z = mob.pos.z;
        }
        mob.spawnPos = { ...mob.pos };
        mob.leashAnchor = { ...mob.pos };
        sim.rebucket?.(mob);
        player.targetId = mob.id;
        game.hud.hotbarActions[0] = { type: 'ability', id: shot.abilityId };
        game.hud.saveSlotMap?.();
        return { ok: true, mobId: mob.id };
      }, variant);
      if (!staged.ok) throw new Error(staged.reason);
      // The level-up deed banners occupy mid-screen for a few seconds.
      await wait(5200);

      // Exercise the same click a player uses; poll the MOB's auras for the
      // worn control aura (the kind, plus the shared fear id where the kind
      // alone does not say fear: exactly what the band rule keys off).
      let ccApplied = false;
      for (let attempt = 0; attempt < 2 && !ccApplied; attempt++) {
        const clicked = await page.evaluate(
          (shot) => {
            document.querySelector('.camera-prompt-confirm')?.click();
            document.querySelector('.tut-skip')?.click();
            const game = window.__game;
            const sim = game?.sim;
            const player = sim?.player;
            const mob = sim?.entities?.get(shot.mobId);
            const button = document.querySelector('.action-btn[data-hotbar-slot="1"]');
            if (!game || !player || !mob || !button) return false;
            // The banner wait gave the mob seconds to drift: re-place it just
            // before the click, at melee-cast range and nudged off the facing
            // axis so the player's own rig cannot occlude it, and pull the
            // chase camera in so the band reads at PR-screenshot size. Melee
            // range suits the ranged casts here too (Gripping Roots is 30 yd,
            // Harrow 20 yd). The ROOT variant swings further off-axis than the
            // others because its band rides the ANKLES, the one screen region
            // the player's own body reliably covers at this camera distance.
            game.input.camDist = 6;
            const offAxis = shot.offsetAngle ?? 0.5;
            const range = shot.distance ?? 4.5;
            mob.pos.x = player.pos.x + Math.sin(player.facing + offAxis) * range;
            mob.pos.z = player.pos.z + Math.cos(player.facing + offAxis) * range;
            mob.pos.y = player.pos.y;
            if (mob.prevPos) {
              mob.prevPos.x = mob.pos.x;
              mob.prevPos.y = mob.pos.y;
              mob.prevPos.z = mob.pos.z;
            }
            mob.spawnPos = { ...mob.pos };
            mob.leashAnchor = { ...mob.pos };
            sim.rebucket?.(mob);
            player.resource = player.maxResource;
            player.targetId = shot.mobId;
            button.click();
            return true;
          },
          { ...variant, mobId: staged.mobId },
        );
        if (!clicked) throw new Error('primary action slot 1 is unavailable');
        // ~12s of polling, not the 4.8s an instant stun needed. Harrow has a
        // 1.5s cast, and the offline sim advances on the client's own frame
        // loop, which under headless SwiftShader runs in stalled bursts: a
        // measured 1.5s cast took over 4s of wall clock to spend its first
        // 1.1s of cast time. The old window expired mid-cast and reported
        // "aura never applied", which reads as a target-data bug rather than
        // a slow host.
        //
        // The poll INTERVAL is the shutter latency for a victim that moves,
        // so the fear variant tightens it: a feared mob starts running the
        // moment the aura lands, and at a 200ms interval how far it got by
        // the shot was pure luck (one capture framed it, the next lost it
        // across the square). Everything else holds still and keeps the
        // cheaper interval.
        const pollMs = variant.pollMs ?? 200;
        const budgetMs = this.ccAuraPollBudgetMs;
        for (let poll = 0; poll < Math.ceil(budgetMs / pollMs) && !ccApplied; poll++) {
          await wait(pollMs);
          ccApplied = await page.evaluate(
            (shot) =>
              !!window.__game?.sim?.entities
                ?.get(shot.mobId)
                ?.auras.some(
                  (a) => a.kind === shot.auraKind && (!shot.auraId || a.id === shot.auraId),
                ),
            { ...variant, mobId: staged.mobId },
          );
        }
      }
      if (!ccApplied) throw new Error(`${variant.auraKind} aura never applied to the mob`);

      // Settle past the sequencer's cast-moment burst (see settleMs on each
      // variant): what remains on screen is the held, aura-driven band this
      // change adds.
      await wait(variant.settleMs);
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      return { clip: '#ui' };
    },
  },
  {
    key: 'weapon-skin-offhand',
    label: 'Armory skin on an offhand-held weapon type (rogue dagger + offhand mace, mace skin)',
    when: ['sim/content/weapon_skin_rules'],
    variants: [
      { key: 'desktop', charClass: 'rogue', charName: 'Vesper', beforeLoad: lowGraphicsSeed },
      {
        key: 'mobile',
        mobile: true,
        charClass: 'rogue',
        charName: 'Vesper',
        beforeLoad: lowGraphicsSeed,
      },
    ],
    async capture(page) {
      await page.waitForFunction(
        () => {
          const loading = document.querySelector('#loading-screen');
          return (
            document.body.classList.contains('game-active') &&
            !!loading &&
            !loading.classList.contains('visible')
          );
        },
        { timeout: 90000, polling: 200 },
      );
      // Stage the reported setup on the LOCAL player: a rogue keeps the dagger
      // mainhand and holds Forgefather's Warhammer (a mace) in the offhand; the
      // account owns the legendary mace skin and applies it through the real
      // IWorld action, so BEFORE (rules read the mainhand alone) leaves the
      // hammer bare and AFTER dresses the offhand. Ownership is seeded
      // directly: the store cannot grant offline, and the apply gate is the
      // rule under test, not the purchase.
      const staged = await page.evaluate(async () => {
        document.getElementById('tutorial-greeting')?.remove();
        const game = window.__game;
        const sim = game?.sim;
        const world = game?.world;
        if (!game || !sim || !world) return { ok: false, reason: 'offline world is unavailable' };
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        world.chat('/dev level 30');
        await sleep(300);
        world.chat('/dev give forgefathers_warhammer');
        await sleep(300);
        world.equipItemToSlot('forgefathers_warhammer', 'offhand');
        await sleep(300);
        sim.accountCosmetics = { ...sim.accountCosmetics, weaponSkinIds: ['starfall_mace'] };
        world.changeWeaponSkin('starfall_mace');
        game.hud.closeAll?.();
        game.hud.toggleChar();
        return {
          ok: true,
          offhand: sim.player.offhandItemId,
          skin: sim.player.weaponSkinId,
        };
      });
      if (!staged.ok) throw new Error(staged.reason);
      if (staged.offhand !== 'forgefathers_warhammer')
        throw new Error(`offhand did not take the warhammer: ${staged.offhand}`);
      // The skin GLB streams on demand; give the paperdoll turntable and the
      // world rig time to swap it in (a bare hammer after this hold is the
      // honest BEFORE frame, not a capture defect).
      await wait(7000);
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      return {};
    },
  },
  {
    key: 'weapon-vfx-shed',
    label: 'Weapon-skin VFX fade with wearer distance (a legendary skin worn by another player)',
    when: ['render/weapon_vfx', 'render/characters/visual.ts'],
    variants: [
      // Inside the full-strength band the pair must be IDENTICAL in rig
      // strength: that is the fairness half of the shed's contract.
      { key: 'near-12yd-desktop', charClass: 'warrior', charName: 'Thorgar', wearerDist: 12 },
      // Past the ease-in knee and still well inside the articulated-rig band
      // on every tier (58yd at this crowd size), so the fade is unmistakable
      // while the rig on screen is the real one, not the baked far mesh.
      { key: 'far-52yd-desktop', charClass: 'warrior', charName: 'Thorgar', wearerDist: 52 },
    ],
    async capture(page, variant) {
      await page.waitForFunction(
        () => {
          const loading = document.querySelector('#loading-screen');
          const ui = document.querySelector('#ui');
          return (
            document.body.classList.contains('game-active') &&
            !!ui &&
            getComputedStyle(ui).display !== 'none' &&
            !!loading &&
            !loading.classList.contains('visible')
          );
        },
        { timeout: 90000, polling: 200 },
      );
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      // Stage: a second offline player wearing the legendary solheim_sword
      // skin (the loudest shipped rig, so the fade is legible at range), stood
      // a fixed distance along the entry camera's own facing (so no camera
      // steering is needed), on open ground east of town where the sightline
      // is clear. The skin id is written directly: it is the display-only
      // cosmetic the render diff applies; ownership and loadout resolution
      // are sim-side concerns a staged dummy has no business exercising.
      const staged = await page.evaluate((shot) => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        if (!game || !sim || !player) return { ok: false, reason: 'offline world is unavailable' };
        if (typeof sim.addPlayer !== 'function')
          return { ok: false, reason: 'sim.addPlayer is unavailable offline' };
        // Flattest dry stretch with a clear 55yd sightline along the entry
        // facing (probed against the fixed-seed terrain: relief under a yard).
        player.pos.x = 100;
        player.pos.z = -80;
        const wearerId = sim.addPlayer('warrior', 'Frostbearer', { autoEquip: true });
        const w = sim.entities.get(wearerId);
        if (!w) return { ok: false, reason: 'wearer entity missing after addPlayer' };
        const ray = player.facing + 0.1; // nudged off-axis so the local rig cannot occlude
        w.pos.x = player.pos.x + Math.sin(ray) * shot.wearerDist;
        w.pos.z = player.pos.z + Math.cos(ray) * shot.wearerDist;
        w.pos.y = player.pos.y;
        if (w.prevPos) {
          w.prevPos.x = w.pos.x;
          w.prevPos.y = w.pos.y;
          w.prevPos.z = w.pos.z;
        }
        // Face the wearer at the camera so the skinned blade reads, computed
        // explicitly in the sim's forward = (sin f, cos f) convention.
        w.facing = Math.atan2(player.pos.x - w.pos.x, player.pos.z - w.pos.z);
        w.weaponSkinId = 'solheim_sword';
        sim.rebucket?.(w);
        // The stage sits in the open world, so wandering hostiles walk through
        // the frame and aggro the pair mid-shot (a bandit occluding the wearer,
        // FCT over the local player). Relocate every mob near the sightline;
        // the re-home mirrors the stun-stars idiom, just pointed away.
        for (const e of sim.entities.values()) {
          if (e.kind !== 'mob' || e.id === player.id) continue;
          const dx = e.pos.x - player.pos.x;
          const dz = e.pos.z - player.pos.z;
          if (dx * dx + dz * dz > 90 * 90) continue;
          e.pos.x += 400;
          if (e.prevPos) {
            e.prevPos.x = e.pos.x;
            e.prevPos.y = e.pos.y;
            e.prevPos.z = e.pos.z;
          }
          if (e.spawnPos) e.spawnPos = { ...e.pos };
          if (e.leashAnchor) e.leashAnchor = { ...e.pos };
          sim.rebucket?.(e);
        }
        player.hp = player.maxHp;
        game.input.camDist = shot.wearerDist > 25 ? 8 : 6.5;
        return { ok: true, wearerId };
      }, variant);
      if (!staged.ok) throw new Error(staged.reason);
      // The skin apply rides the deferred per-frame queue; hold until the
      // wearer's view carries it, AND until the VFX rig itself exists: the
      // skin model arrives over an async GLB load, so the blade can be on
      // screen seconds before the rig (light, motes, aurora) is built, and a
      // shutter in that gap captures a bare blade on both sides of a pair.
      await page.waitForFunction(
        (id) => window.__game?.renderer?.views?.get(id)?.weaponSkinId === 'solheim_sword',
        { timeout: 30000, polling: 250 },
        staged.wearerId,
      );
      await page.waitForFunction(
        (id) => (window.__game?.renderer?.views?.get(id)?.visual?.weaponVfx?.length ?? 0) > 0,
        { timeout: 45000, polling: 400 },
        staged.wearerId,
      );
      await wait(1800);
      // The frame-budget governor's vfx bucket also feeds the fade. A
      // software-GL host can sit shedding after entry, which would taint the
      // pair with dim that is NOT the distance arm; hold the shutter until
      // the applied level reads 1 so distance is the only live input. On a
      // host where the governor never settles (swiftshader at full size),
      // run the capture with GAME_URL=...?governor=off, the sanctioned
      // debug override (gfx.ts shouldUseAutoGovernor), which pins every
      // bucket at 1 and leaves distance as the only input by construction.
      let calm = false;
      for (let poll = 0; poll < 40 && !calm; poll++) {
        calm = await page.evaluate(
          () => (window.__game?.renderer?.appliedBudgetLevels?.vfx ?? 1) >= 1,
        );
        if (!calm) await wait(500);
      }
      if (!calm)
        throw new Error('frame-budget governor never settled; the pair would overstate the fade');
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      // Companion crop around the wearer: at range the full frame leaves the
      // rig a few dozen pixels tall, and the pair is about the rig.
      const spot = await page.evaluate((id) => {
        const r = window.__game?.renderer;
        const v = r?.views?.get?.(id);
        if (!r || !v) return null;
        const p = v.group.position.clone();
        p.y += (v.height ?? 1.8) * 0.6;
        p.project(r.camera);
        return {
          x: (p.x * 0.5 + 0.5) * window.innerWidth,
          y: (-p.y * 0.5 + 0.5) * window.innerHeight,
          w: window.innerWidth,
          h: window.innerHeight,
        };
      }, staged.wearerId);
      if (spot) {
        const box = variant.wearerDist > 25 ? { w: 320, h: 360 } : { w: 560, h: 560 };
        const width = Math.min(box.w, spot.w);
        const height = Math.min(box.h, spot.h);
        const x = Math.max(0, Math.min(spot.w - width, spot.x - width / 2));
        const y = Math.max(0, Math.min(spot.h - height, spot.y - height / 2));
        await page.screenshot({
          path: `${process.env.SHOTS_DIR ?? 'pr-shots'}/weapon-vfx-shed-${variant.key}-closeup.png`,
          clip: { x, y, width, height },
        });
      }
      return {};
    },
  },
  {
    key: 'stonebound-shell',
    label: 'Stonebound weapon shell: wireframe on an antialiased tier, solid sheath with no AA',
    when: ['characters/stonebound_shell_core', 'render/characters/visual.ts'],
    variants: [
      // The bug arm: Low runs with no antialiasing pass at all, so the wireframe
      // shell crawled over the weapon. This is a graphics COMPARISON, the one
      // sanctioned reason a shot keeps a preset other than the lowest.
      {
        key: 'low-desktop',
        charClass: 'shaman',
        charName: 'Ashka',
        beforeLoad: lowGraphicsSeed,
      },
      // The control arm: Medium carries the fused FXAA grade pass, so the
      // wireframe stays and the pair must be IDENTICAL before and after.
      {
        key: 'medium-desktop',
        charClass: 'shaman',
        charName: 'Ashka',
        beforeLoad: async (page) => {
          await page.evaluateOnNewDocument(
            `try { const k = 'woc_settings'; const s = JSON.parse(localStorage.getItem(k) || '{}'); s.graphicsPreset = 2; s.graphicsDefaultApplied = true; localStorage.setItem(k, JSON.stringify(s)); } catch {}`,
          );
        },
      },
    ],
    async capture(page, variant) {
      await awaitWorldPainted(page);
      await awaitVeilSettled(page);
      // The shell is a DISPLAY derivation of the worn aura ids
      // (character_effects.ts characterWeaponAuraMode), so the recipe seeds the
      // Stonebound Weapon aura directly: the claim is about how the shell is
      // drawn, never about how the buff came to exist.
      const staged = await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        const game = window.__game;
        const sim = game?.sim;
        const p = sim?.player;
        if (!game || !sim || !p || !Array.isArray(p.auras)) {
          return { ok: false, reason: 'offline world is unavailable' };
        }
        if (!p.auras.some((a) => a.id === 'rockbiter_weapon')) {
          p.auras.push({
            id: 'rockbiter_weapon',
            name: 'Stonebound Weapon',
            kind: 'buff_ap',
            remaining: 1800,
            duration: 1800,
            value: 0,
            sourceId: p.id,
            school: 'nature',
          });
        }
        // Face the camera so the held weapon reads, and pull the camera in.
        p.facing = Math.PI;
        p.prevFacing = p.facing;
        game.input.camDist = 4.5;
        return { ok: true, id: p.id };
      });
      if (!staged.ok) throw new Error(staged.reason);
      // Hold until the rig has actually built the shell meshes: the aura mode
      // rides the per-frame view sync and the held weapon its own GLB load.
      await page.waitForFunction(
        (id) =>
          (window.__game?.renderer?.views?.get(id)?.visual?.weaponAuraMeshes?.length ?? 0) > 0,
        { timeout: 45000, polling: 250 },
        staged.id,
      );
      await wait(1500);
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      const spot = await page.evaluate((id) => {
        const r = window.__game?.renderer;
        const v = r?.views?.get?.(id);
        if (!r || !v) return null;
        const p = v.group.position.clone();
        p.y += (v.height ?? 1.8) * 0.55;
        p.project(r.camera);
        return {
          x: (p.x * 0.5 + 0.5) * window.innerWidth,
          y: (-p.y * 0.5 + 0.5) * window.innerHeight,
          w: window.innerWidth,
          h: window.innerHeight,
        };
      }, staged.id);
      if (spot) {
        const width = Math.min(640, spot.w);
        const height = Math.min(640, spot.h);
        const x = Math.max(0, Math.min(spot.w - width, spot.x - width / 2));
        const y = Math.max(0, Math.min(spot.h - height, spot.y - height / 2));
        await page.screenshot({
          path: `${process.env.SHOTS_DIR ?? 'pr-shots'}/stonebound-shell-${variant.key}-closeup.png`,
          clip: { x, y, width, height },
        });
      }
      return {};
    },
  },
  {
    key: 'target-auras',
    label: 'Target aura window with offensive and healing-over-time effects',
    when: ['target_auras'],
    variants: [
      {
        key: 'lunar-tempest-desktop',
        charClass: 'druid',
        charName: 'Morphalo',
        abilityId: 'moonfire',
        friendly: false,
      },
      {
        key: 'second-bloom-desktop',
        charClass: 'druid',
        charName: 'Morphalo',
        abilityId: 'regrowth',
        friendly: true,
      },
    ],
    async capture(page, variant) {
      // enterOfflineGame can expose window.__game just before startGame paints the
      // loading overlay. Observe that transition first so the following hidden
      // check cannot pass during the brief pre-loading race.
      try {
        await page.waitForFunction(
          () => document.querySelector('#loading-screen')?.classList.contains('visible'),
          { timeout: 10000 },
        );
      } catch {
        // A warm load can finish before this recipe starts; the hidden-state
        // check below remains the authoritative readiness condition.
      }
      await page.waitForFunction(
        () => {
          const loading = document.querySelector('#loading-screen');
          const ui = document.querySelector('#ui');
          return (
            document.body.classList.contains('game-active') &&
            !!ui &&
            getComputedStyle(ui).display !== 'none' &&
            !!loading &&
            !loading.classList.contains('visible')
          );
        },
        { timeout: 90000, polling: 200 },
      );
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      const staged = await page.evaluate((shot) => {
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        if (!game || !sim || !player) {
          return { ok: false, reason: 'offline world is unavailable' };
        }
        sim.setPlayerLevel?.(20, player.id);
        player.resource = player.maxResource;
        if (
          shot.friendly &&
          ![...sim.entities.values()].some(
            (entity) => entity.friendlyPracticeTarget || entity.name === 'Healing Dummy',
          )
        ) {
          sim.spawnHealerPracticeDummy?.();
        }
        const dummy = [...sim.entities.values()].find(
          (entity) =>
            entity.templateId === 'training_dummy' &&
            !entity.dead &&
            (shot.friendly
              ? entity.friendlyPracticeTarget || entity.name === 'Healing Dummy'
              : entity.hostile && entity.name !== 'Healing Dummy'),
        );
        if (!dummy) return { ok: false, reason: 'requested training dummy is unavailable' };
        player.pos.x = dummy.pos.x - 4;
        player.pos.y = dummy.pos.y;
        player.pos.z = dummy.pos.z;
        player.prevPos = { ...player.pos };
        sim.rebucket?.(player);
        sim.targetEntity(dummy.id, player.id);
        game.hud.hotbarActions[0] = { type: 'ability', id: shot.abilityId };
        game.hud.saveSlotMap?.();
        return { ok: true, dummyId: dummy.id, dummyName: dummy.name };
      }, variant);
      if (!staged.ok) throw new Error(staged.reason);

      // Moving beside a distant practice dummy can trigger the normal zone
      // streaming overlay on the following frame. Let that transition start,
      // then wait until the world is visible again before interacting or shooting.
      await wait(1000);
      await page.waitForFunction(
        () => !document.querySelector('#loading-screen')?.classList.contains('visible'),
        { timeout: 90000, polling: 200 },
      );

      const panelExists = await page.evaluate(
        () => !!document.querySelector('#target-auras-window'),
      );
      // biome-ignore lint/suspicious/noUndeclaredEnvVars: Screenshot-only CLI input is not a Turbo task dependency.
      const allowMissingPanel = process.env.PR_SHOTS_ALLOW_MISSING_TARGET_AURAS === '1';
      if (!panelExists && !allowMissingPanel) {
        throw new Error('target aura window is unavailable');
      }
      if (panelExists) {
        const panelVisible = await page.evaluate(
          () => getComputedStyle(document.querySelector('#target-auras-window')).display !== 'none',
        );
        if (!panelVisible) {
          await page.keyboard.down('Shift');
          await page.keyboard.press('j');
          await page.keyboard.up('Shift');
        }
      }
      await wait(500);

      // Exercise the same click handler a player uses on the primary action bar;
      // do not inject an aura or call sim.castAbility from the capture harness.
      let auraApplied = false;
      for (let attempt = 0; attempt < 2 && !auraApplied; attempt++) {
        const clicked = await page.evaluate(
          ({ dummyId, abilityId }) => {
            const game = window.__game;
            const player = game?.sim?.player;
            const button = document.querySelector('.action-btn[data-hotbar-slot="1"]');
            if (!game || !player || !button) return false;
            player.targetId = dummyId;
            player.resource = player.maxResource;
            game.hud.hotbarActions[0] = { type: 'ability', id: abilityId };
            game.hud.saveSlotMap?.();
            button.click();
            return true;
          },
          { dummyId: staged.dummyId, abilityId: variant.abilityId },
        );
        if (!clicked) throw new Error('primary action slot 1 is unavailable');
        for (let poll = 0; poll < 24 && !auraApplied; poll++) {
          await wait(200);
          auraApplied = await page.evaluate(
            ({ dummyId, abilityId }) =>
              !!window.__game?.sim?.entities.get(dummyId)?.auras.some((a) => a.id === abilityId),
            { dummyId: staged.dummyId, abilityId: variant.abilityId },
          );
        }
      }

      if (panelExists && auraApplied) {
        const expectedName = variant.friendly ? 'Second Bloom' : 'Lunar Tempest';
        await page.waitForFunction(
          (name) =>
            [...document.querySelectorAll('#target-auras-window .ta-name')].some(
              (el) => el.textContent === name,
            ),
          { timeout: 5000, polling: 100 },
          expectedName,
        );
      }

      const proof = await page.evaluate(
        ({ dummyId, abilityId, expectedName, hasPanel }) => {
          const target = window.__game?.sim?.entities.get(dummyId);
          return {
            targetName: target?.name ?? '',
            auraApplied: !!target?.auras.some((a) => a.id === abilityId),
            windowVisible:
              !hasPanel ||
              getComputedStyle(document.querySelector('#target-auras-window')).display !== 'none',
            auraPainted:
              !hasPanel ||
              [...document.querySelectorAll('#target-auras-window .ta-name')].some(
                (el) => el.textContent === expectedName,
              ),
          };
        },
        {
          dummyId: staged.dummyId,
          abilityId: variant.abilityId,
          expectedName: variant.friendly ? 'Second Bloom' : 'Lunar Tempest',
          hasPanel: panelExists,
        },
      );
      if (!proof.auraApplied || !proof.windowVisible || !proof.auraPainted) {
        throw new Error(`target aura proof failed: ${JSON.stringify(proof)}`);
      }
      return {};
    },
  },
  {
    key: 'target-aura-side',
    label: 'Target frame moved off its stock seat, aura strip below it (targetAurasBelowFrame)',
    when: ['ui/aura_bar_side', 'ui/target_frame_pos'],
    variants: [
      { key: 'desktop', beforeLoad: targetAurasBelowSeed },
      // The touch leg seeds NO setting: the mobile sheet hangs the strip below
      // unconditionally (the touch seat pins the frame to the top edge), so
      // the shot proves the device default, not the toggle.
      { key: 'mobile', mobile: true, beforeLoad: lowGraphicsSeed },
    ],
    async capture(page) {
      await awaitWorldPainted(page);
      // SEEDS the target's auras rather than casting, for the same reason the
      // aura-strip target does: the claim is about where the strip HANGS, not
      // how an aura came to exist, and a moved frame with a wrapped strip is
      // the state the report describes.
      const staged = await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        if (!game || !sim || !player) return { ok: false, reason: 'offline world is unavailable' };
        const dummy = [...sim.entities.values()].find(
          (e) => e.templateId === 'training_dummy' && !e.dead && e.hostile,
        );
        if (!dummy) return { ok: false, reason: 'hostile training dummy is unavailable' };
        player.pos.x = dummy.pos.x - 4;
        player.pos.y = dummy.pos.y;
        player.pos.z = dummy.pos.z;
        player.prevPos = { ...player.pos };
        sim.rebucket?.(player);
        const auras = [
          ['rend', 'Rend', 'dot', 12, 20, 'physical'],
          ['sunder', 'Sunder Armor', 'attackspeed', 30, 450, 'physical'],
          ['curse_weak', 'Curse of Weakness', 'debuff_ap', 110, 30, 'shadow'],
          ['crippling_poison', 'Crippling Poison', 'slow', 8, 50, 'nature'],
          ['frostbite', 'Frostbite', 'slow', 5, 60, 'frost'],
          ['moonfire', 'Moonfire', 'dot', 12, 30, 'arcane'],
          ['enrage', 'Enrage', 'buff_ap', 20, 25, 'physical'],
        ];
        dummy.auras.length = 0;
        for (const [id, name, kind, remaining, value, school] of auras) {
          dummy.auras.push({
            id,
            name,
            kind,
            remaining,
            duration: remaining,
            value,
            sourceId: kind.startsWith('buff') ? dummy.id : player.id,
            school,
          });
        }
        sim.targetEntity(dummy.id, player.id);
        return { ok: true };
      });
      if (!staged.ok) throw new Error(staged.reason);
      // Moving beside the dummy can raise the zone-streaming curtain a beat
      // later, and it can rise more than once: wait until it has stayed down
      // for a full 3s streak, since a same-tick "hidden" read is not proof the
      // compositor caught up.
      await waitForCurtainStreak(page);
      await page.waitForFunction(
        () => {
          const strip = document.getElementById('tf-debuffs');
          const frame = document.getElementById('target-frame');
          if (!strip || !frame) return false;
          return getComputedStyle(frame).display !== 'none' && strip.children.length > 0;
        },
        { timeout: 30000, polling: 200 },
      );
      await wait(900);
      // Union of the frame and its strip, so the same region frames both legs of
      // the pair whichever side the strip hangs on.
      const region = await page.evaluate(() => {
        const f = document.getElementById('target-frame').getBoundingClientRect();
        const s = document.getElementById('tf-debuffs').getBoundingClientRect();
        const pad = 24;
        const x = Math.max(0, Math.min(f.x, s.x) - pad);
        const y = Math.max(0, Math.min(f.y, s.y) - pad);
        return {
          x,
          y,
          width: Math.min(window.innerWidth - x, Math.max(f.right, s.right) - x + pad),
          height: Math.min(window.innerHeight - y, Math.max(f.bottom, s.bottom) - y + pad + 14),
        };
      });
      return { clip: region };
    },
  },
  {
    key: 'target-aura-stock-seat',
    label:
      'Target auras below the frame on the STOCK seat: the frame rises, the strip clears the hotbar',
    when: ['ui/aura_bar_side'],
    // Desktop only: the touch sheet pins its own seat and already hangs the
    // strip below unconditionally (the target-aura-side mobile leg).
    variants: [
      {
        key: 'desktop',
        beforeLoad: targetAurasBelowStockSeed,
        // The entry flow waits for its own #btn-offline, so DOMContentLoaded
        // is enough; networkidle0 can stall on the shell's API polling when no
        // local server is up.
        navigationWaitUntil: 'domcontentloaded',
      },
    ],
    async capture(page) {
      await awaitWorldPainted(page);
      await stageStackedTargetDebuffs(page);
      // The player frame, the target frame, its strip and the action bar in one
      // region, so the pair shows whether the strip lands on the hotbar.
      const region = await page.evaluate(() => {
        const boxes = ['player-frame', 'target-frame', 'tf-debuffs', 'actionbar']
          .map((id) => document.getElementById(id))
          .filter(Boolean)
          .map((el) => el.getBoundingClientRect());
        const pad = 16;
        const x = Math.max(0, Math.min(...boxes.map((b) => b.left)) - pad);
        const y = Math.max(0, Math.min(...boxes.map((b) => b.top)) - pad);
        const right = Math.min(window.innerWidth, Math.max(...boxes.map((b) => b.right)) + pad);
        const bottom = Math.min(window.innerHeight, Math.max(...boxes.map((b) => b.bottom)) + pad);
        return { x, y, width: right - x, height: bottom - y };
      });
      return { clip: region };
    },
  },
  {
    key: 'nameplate-dot-stacks',
    label: 'Nameplate dot row: a stacking debuff badges its stack count on the icon',
    when: ['render/nameplate_dot_row.ts', 'render/nameplate_dots_core.ts'],
    variants: [
      {
        key: 'desktop',
        beforeLoad: targetAurasBelowStockSeed,
        // The entry flow waits for its own #btn-offline, so DOMContentLoaded
        // is enough; networkidle0 can stall on the shell's API polling when no
        // local server is up.
        navigationWaitUntil: 'domcontentloaded',
      },
    ],
    async capture(page) {
      await awaitWorldPainted(page);
      const dummyId = await stageStackedTargetDebuffs(page);
      // Crop around the dummy's plate: at chase distance the dot row is a few
      // dozen pixels wide in a full frame, and the claim is about one corner.
      const spot = await page.evaluate((id) => {
        const r = window.__game?.renderer;
        const v = r?.views?.get?.(id);
        if (!r || !v) return null;
        // The plate's dot row floats well above the head (measured at about
        // 1.9 model heights at this chase distance), not at the head itself.
        const p = v.group.position.clone();
        p.y += (v.height ?? 2.3) * 1.9;
        p.project(r.camera);
        return {
          x: (p.x * 0.5 + 0.5) * window.innerWidth,
          y: (-p.y * 0.5 + 0.5) * window.innerHeight,
          w: window.innerWidth,
          h: window.innerHeight,
        };
      }, dummyId);
      if (!spot) return {};
      const width = Math.min(320, spot.w);
      const height = Math.min(160, spot.h);
      const x = Math.max(0, Math.min(spot.w - width, spot.x - width / 2));
      const y = Math.max(0, Math.min(spot.h - height, spot.y - height / 2));
      return { clip: { x, y, width, height } };
    },
  },
  {
    key: 'aura-strip',
    label: 'Player buff and debuff strips under a full raid-buff load',
    when: ['aura_strip_order', 'auras_view', 'auras_painter', 'aura_overflow'],
    variants: [
      { key: 'desktop', beforeLoad: lowGraphicsSeed },
      { key: 'mobile', mobile: true, beforeLoad: lowGraphicsSeed },
    ],
    async capture(page, variant) {
      await awaitWorldPainted(page);
      // This recipe SEEDS player.auras rather than casting. That is deliberate and it
      // is the opposite of what the sibling `target-auras` target does, so the reason
      // matters: this target's claim is about STRIP LAYOUT (how many rows the buffs
      // wrap to, and whether the debuff row clears their duration labels), never about
      // how an aura came to exist. No reachable sequence of real casts puts a raid's
      // worth of buffs plus four debuffs on one player inside a capture, and the empty
      // strip a cast-only recipe could reach is exactly the state that hid the overlap
      // bug. Same array and same move as scripts/mobile_hud_overlap_audit.mjs, which
      // seeds for the same layout reason. `target-auras` casts for real because its
      // claim IS that an ability applies an aura; that rule is scoped to that claim.
      const seeded = await page.evaluate(() => {
        const sim = window.__game?.sim;
        const p = sim?.player;
        if (!sim || !p || !Array.isArray(p.auras)) {
          return { ok: false, reason: 'offline world is unavailable' };
        }
        p.auras.length = 0;
        // A realistic raid-buffed spread: long upkeep applied FIRST (as a real pull
        // does), the short cooldowns a player actually times applied last, so the shot
        // shows what the ordering pass does rather than a pre-sorted list.
        const buffs = [
          ['bl_might', 'Blessing of Might', 'buff_ap', 1800, 25],
          ['bl_kings', 'Blessing of Kings', 'buff_str', 1800, 10],
          ['arcane_int', 'Arcane Intellect', 'buff_int', 1800, 20],
          ['mark_wild', 'Mark of the Wild', 'buff_agi', 1800, 12],
          ['power_word_fort', 'Power Word: Fortitude', 'buff_sta', 1800, 30],
          ['divine_spirit', 'Divine Spirit', 'buff_spirit', 1800, 18],
          ['battle_shout', 'Battle Shout', 'buff_ap', 120, 40],
          ['horn_winter', 'Horn of Winter', 'buff_str', 120, 15],
          ['well_fed', 'Well Fed', 'buff_sta', 900, 8],
          ['flask_titans', 'Flask of Titans', 'buff_sta', 3600, 60],
          ['sprint', 'Sprint', 'buff_speed', 9, 50],
          ['heroism', 'Heroism', 'buff_haste', 34, 30],
        ];
        for (const [id, name, kind, remaining, value] of buffs) {
          p.auras.push({
            id,
            name,
            kind,
            remaining,
            duration: remaining,
            value,
            sourceId: sim.primaryId,
            school: 'physical',
          });
        }
        // One debuff per school border tint, so the shot also carries the school
        // colouring the strip already ships.
        const debuffs = [
          ['rend', 'Rend', 'dot', 12, 20, 'physical'],
          ['curse_weak', 'Curse of Weakness', 'debuff_ap', 110, 30, 'shadow'],
          ['crippling_poison', 'Crippling Poison', 'slow', 8, 50, 'nature'],
          ['frostbite', 'Frostbite', 'slow', 5, 60, 'frost'],
        ];
        for (const [id, name, kind, remaining, value, school] of debuffs) {
          p.auras.push({
            id,
            name,
            kind,
            remaining,
            duration: remaining,
            value,
            sourceId: 0,
            school,
          });
        }
        return { ok: true, count: p.auras.length };
      });
      if (!seeded.ok) throw new Error(seeded.reason);

      // Wait for the painter to actually lay both strips out. Polling the DEBUFF row
      // matters: it is the one that used to be drawn underneath the wrapped buff rows,
      // so a shot taken before it has a box would hide the very thing being compared.
      await page.waitForFunction(
        () => {
          const buffs = document.getElementById('buff-bar');
          const debuffs = document.getElementById('debuff-bar');
          if (!buffs || !debuffs) return false;
          return buffs.getBoundingClientRect().height > 0 && debuffs.children.length > 0;
        },
        { timeout: 30000, polling: 200 },
      );
      await wait(600);

      // A close-up over the UNION of the two strips, taken here rather than returned
      // as a `clip` selector: `clip` resolves one element, and the whole point of the
      // comparison is the space BETWEEN the two. A union rect also frames the same
      // region on both sides of a before/after pair, where the after tree has a
      // wrapper element the before tree does not. Same shape as the weapon-vfx-shed
      // target's closeup; returning {} below still keeps the full-frame shot too.
      const region = await page.evaluate(() => {
        const b = document.getElementById('buff-bar').getBoundingClientRect();
        const d = document.getElementById('debuff-bar').getBoundingClientRect();
        const pad = 16;
        const x = Math.max(0, Math.min(b.x, d.x) - pad);
        const y = Math.max(0, Math.min(b.y, d.y) - pad);
        // The duration labels hang out of flow BELOW the last row, so the bottom pad
        // is deliberately deeper than the others or the shot crops the evidence off.
        return {
          x,
          y,
          width: Math.min(window.innerWidth - x, Math.max(b.right, d.right) - x + pad),
          height: Math.min(window.innerHeight - y, Math.max(b.bottom, d.bottom) - y + pad + 14),
        };
      });
      if (region.width > 0 && region.height > 0) {
        await page.screenshot({
          // biome-ignore lint/suspicious/noUndeclaredEnvVars: Screenshot-only CLI input is not a Turbo task dependency.
          path: `${process.env.SHOTS_DIR ?? 'pr-shots'}/aura-strip-${variant.key}-closeup.png`,
          clip: region,
        });
      }
      return {};
    },
  },
  {
    key: 'player-tooltip',
    label: 'Player hover tooltip',
    when: ['player_tooltip'],
    async capture(page) {
      const staged = await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        if (!game || !sim || !player) return { ok: false, reason: 'offline world is unavailable' };
        const id = sim.addPlayer('mage', 'Aldwin');
        const other = sim.entities.get(id);
        if (!other) return { ok: false, reason: 'player spawn failed' };
        other.level = 18;
        other.guild = 'The Azure Order';
        // Put the bot in front of the camera's focal point. Renderer places the
        // camera behind the player along the opposite of this vector.
        other.pos.x = player.pos.x + Math.sin(game.input.camYaw) * 3;
        other.pos.z = player.pos.z + Math.cos(game.input.camYaw) * 3;
        return { ok: true, id };
      });
      if (!staged.ok) throw new Error(staged.reason);
      await wait(500);
      let point = null;
      for (let attempt = 0; attempt < 12 && !point; attempt++) {
        point = await page.evaluate((id) => {
          const game = window.__game;
          const other = game?.sim?.entities.get(id);
          if (!game || !other) return null;
          const anchor = game.renderer.worldToScreen(other.pos.x, other.pos.y + 0.8, other.pos.z);
          if (anchor.behind) return null;
          for (let dy = -120; dy <= 120; dy += 12) {
            for (let dx = -80; dx <= 80; dx += 12) {
              const x = anchor.x + dx;
              const y = anchor.y + dy;
              if (game.renderer.pick(x, y) === id) return { x, y };
            }
          }
          return null;
        }, staged.id);
        if (!point) await wait(250);
      }
      if (!point) throw new Error('no renderer pick point for staged player');
      await page.hover('#game-canvas');
      await page.mouse.move(point.x, point.y);
      await wait(500);
      const shown = await page.evaluate((id) => {
        const game = window.__game;
        const tip = document.querySelector('#tooltip');
        return (
          game?.renderer.pick(game.input.hoverX, game.input.hoverY) === id &&
          tip?.classList.contains('mob-tooltip') &&
          getComputedStyle(tip).display !== 'none' &&
          tip.textContent?.includes('Aldwin') &&
          tip.textContent?.includes('The Azure Order')
        );
      }, staged.id);
      if (!shown) throw new Error('player tooltip did not appear through the hover path');
      return {};
    },
  },
  {
    key: 'tank-defensive-cds',
    // Widened past the tank when Dawnreaver grew a defensive of its own: the recipe
    // is the same (learn it, arm it, shoot the spellbook row plus the armed slot),
    // so the spec rides in as a variant rather than a copy of the capture body.
    label: 'Defensive cooldowns',
    when: ['tests/tank_defensive_cds.test.ts', 'combat/paladin_debt_of_light'],
    variants: [
      {
        key: 'paladin-desktop',
        charClass: 'paladin',
        charName: 'Dawnward',
        // Faithwarden's authored defensives. Sacred Bulwark is retired kit
        // (PALADIN_LEGACY_ABILITY_IDS), and the replacements are spec-gated, so
        // the recipe specializes before it resolves them.
        spec: 'protection',
        abilityId: 'holy_shield',
        nearbyAbilityId: 'bastion_rite',
      },
      {
        key: 'druid-desktop',
        charClass: 'druid',
        charName: 'Leafward',
        abilityId: 'primal_reflexes',
        nearbyAbilityId: 'barkskin',
      },
      {
        key: 'paladin-mobile',
        charClass: 'paladin',
        charName: 'Sunward',
        spec: 'protection',
        abilityId: 'holy_shield',
        nearbyAbilityId: 'bastion_rite',
        mobile: true,
      },
      {
        // Dawnreaver's Debt of Light: armed before the blow, answers one hit.
        key: 'paladin-retribution-desktop',
        charClass: 'paladin',
        charName: 'Dawnreaver',
        spec: 'retribution',
        abilityId: 'faithforged_guard',
        nearbyAbilityId: 'final_edict',
      },
    ],
    async capture(page, variant) {
      await page.keyboard.press('Escape');
      await wait(400);
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
      });
      await wait(300);
      const setup = await page.evaluate((shot) => {
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        if (!sim || !player) return { known: false };
        sim.setPlayerLevel?.(20, player.id);
        if (shot.spec) sim.setSpec?.(shot.spec);
        player.gm = true;
        player.resource = player.maxResource;
        const resolved = sim.resolvedAbility?.(shot.abilityId);
        const known = !!resolved;
        if (known) {
          game.hud.hotbarActions[0] = { type: 'ability', id: shot.abilityId };
          game.hud.saveSlotMap?.();
          sim.castAbility?.(shot.abilityId, player.id);
        }
        game.hud.toggleSpellbook?.();
        return { known, abilityName: resolved?.def.name ?? shot.abilityId };
      }, variant);
      if (!setup.known) throw new Error(`${variant.abilityId} is not known at level 20`);
      const open = await pollForSize(page, '#spellbook', 20, 250);
      if (!open) throw new Error('spellbook did not open');
      await page.evaluate((shot) => {
        const row =
          document.querySelector(`.spell-row[data-ability-id="${shot.abilityId}"]`) ??
          document.querySelector(`.spell-row[data-ability-id="${shot.nearbyAbilityId}"]`);
        row?.scrollIntoView({ block: 'center' });
        if (row?.dataset.abilityId === shot.abilityId) {
          row.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
          row.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
        }
      }, variant);
      await wait(500);
      const surfaces = await page.evaluate(
        (shot, abilityName) => {
          const row = document.querySelector(`.spell-row[data-ability-id="${shot.abilityId}"]`);
          const actionSelector = shot.mobile
            ? '#mobile-action-ring .mobile-action-slot'
            : '#actionbar .action-btn';
          const action = Array.from(document.querySelectorAll(actionSelector)).find((button) =>
            button.getAttribute('aria-label')?.includes(abilityName),
          );
          const actionIcon = action?.querySelector('.icon-label');
          const game = window.__game;
          const player = game?.sim?.player;
          return {
            exactSpellRow: !!row && getComputedStyle(row).display !== 'none',
            exactAction: !!action && getComputedStyle(action).display !== 'none',
            actionIcon: !!actionIcon && getComputedStyle(actionIcon).backgroundImage !== 'none',
            auraActive: !!player?.auras.some((a) => a.id === shot.abilityId),
            auraPainted: document.querySelectorAll('#buff-bar .buff').length > 0,
            cooldownArmed: (player?.cooldowns.get(shot.abilityId) ?? 0) > 0,
          };
        },
        variant,
        setup.abilityName,
      );
      if (Object.values(surfaces).some((present) => !present)) {
        throw new Error(`missing ability surfaces: ${JSON.stringify(surfaces)}`);
      }
      return {};
    },
  },
  {
    key: 'buff-vfx-mounted',
    // The body-attached buff visuals (the pooled absorb shell, the Ascension
    // crown) must ride the saddle with a mounted player instead of staying at
    // the dismounted body (src/render/rider_anchor.ts, view_vfx_pose.ts).
    label: 'Mounted rider: absorb shell and Ascension crown ride the saddle',
    when: [
      'src/render/rider_anchor.ts',
      'src/render/view_vfx_pose.ts',
      'src/render/paladin_ascension_visual.ts',
      'buff-vfx-mounted',
    ],
    variants: [
      { key: 'desktop', charClass: 'paladin', charName: 'Dawnrise' },
      { key: 'mobile', charClass: 'paladin', charName: 'Dawnrise', mobile: true },
    ],
    async capture(page, variant) {
      const armed = await page.evaluate(() => {
        const game = window.__game;
        const p = game?.sim?.player;
        const devotion = p?.paladinDevotion;
        if (!game || !p || !devotion) return false;
        // The crown: Divine Ascension up with its charges.
        devotion.value = 0;
        devotion.ascensionCharges = 7;
        devotion.ascensionRemaining = 45;
        // The shell: a worn absorb whose spec authors the barrier shell.
        p.auras.push({
          id: 'ice_barrier',
          name: 'Ice Barrier',
          kind: 'absorb',
          remaining: 40,
          duration: 60,
          value: 300,
          sourceId: p.id,
          school: 'frost',
        });
        // Seated on the starter steed: the tick re-validates ownership, so the
        // rider must be trained and hold the reins before the key is set.
        const meta = game.sim.players.get(p.id);
        if (!meta) return false;
        meta.ridingTrained = true;
        game.sim.addItem('reins_valorsteed', 1, p.id);
        p.mountKey = 'valorsteed';
        p.mountCastRemaining = 0;
        p.mountCastKey = '';
        // Face the camera and pull it in so the rider fills the frame.
        game.input.camDist = 9;
        game.input.camYaw = Math.PI;
        p.facing = 0;
        return true;
      });
      if (!armed) throw new Error('player has no paladinDevotion state');
      // The mount rig links in asynchronously: wait until the rider is lifted.
      await page.waitForFunction(
        () => {
          const game = window.__game;
          const view = game?.renderer?.views?.get?.(game?.sim?.playerId);
          return !!view && view.mountLift > 0 && view.mountVisual !== null;
        },
        { timeout: 20000, polling: 250 },
      );
      await wait(2500);
      // Ferryman Odo's arrival line rides the talking-head panel (bootcamp.ts
      // showCaption) a few beats after the spawn and lands over the rider on
      // the mobile layout; it carries no player control, so clear the panel.
      await page.evaluate(() => {
        for (const el of document.querySelectorAll('.talking-head')) el.remove();
        document.getElementById('tutorial-greeting')?.remove();
      });
      await wait(300);
      const vp = page.viewport() ?? { width: 1600, height: 900 };
      const width = Math.min(vp.width, 900);
      const height = Math.min(vp.height, 760);
      await page.screenshot({
        path: `${process.env.SHOTS_DIR ?? 'pr-shots'}/buff-vfx-mounted-${variant.key}.png`,
        clip: {
          x: Math.floor((vp.width - width) / 2),
          y: Math.max(0, Math.floor((vp.height - height) / 2) - 20),
          width,
          height,
        },
      });
      return {};
    },
  },
  {
    key: 'paladin-ascension-charges',
    // Extended Dawn (pal_r17_extended_dawn) raises Divine Ascension from 5 to 7
    // charges; the HUD medallion must light all 7 pips, not just the base 5.
    label: 'Ascension charge pips (Extended Dawn bonus)',
    when: [
      'src/ui/paladin_devotion_view.ts',
      'src/render/paladin_ascension_core.ts',
      'paladin-ascension-charges',
    ],
    variants: [
      { key: 'desktop', charClass: 'paladin', charName: 'Dawnrise' },
      { key: 'mobile', charClass: 'paladin', charName: 'Dawnrise', mobile: true },
    ],
    async capture(page, variant) {
      // enterOfflineGame already dismissed the intro/tutorial/camera-prompt
      // overlays before capture() runs; a stray Escape here has nothing left
      // to close and instead TOGGLES the Options window open.
      const armed = await page.evaluate(() => {
        const devotion = window.__game?.sim?.player?.paladinDevotion;
        if (!devotion) return false;
        devotion.value = 0;
        devotion.ascensionCharges = 7;
        devotion.ascensionRemaining = 45;
        return true;
      });
      if (!armed) throw new Error('player has no paladinDevotion state');
      const ready = await pollForSize(
        page,
        '.paladin-devotion.ascended .paladin-ascension-charges',
        20,
        250,
      );
      if (!ready) throw new Error('ascension charges did not become visible');
      // The charge-pip strip (.paladin-ascension-charges) is positioned partly
      // outside the 96x96 medallion frame box (top:-6px, and its right edge
      // overflows the frame's own width), plus each lit pip's glow extends a
      // few px further: pad generously rather than clip it off.
      const box = await page.evaluate(() => {
        const frame = document.getElementById('paladin-devotion-frame');
        if (!frame) return null;
        const r = frame.getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: r.height };
      });
      if (!box) throw new Error('#paladin-devotion-frame not found');
      const pad = 28;
      const vp = page.viewport() ?? { width: 1600, height: 900 };
      const x = Math.max(0, box.x - pad);
      const y = Math.max(0, box.y - pad);
      const width = Math.min(vp.width, box.x + box.width + pad) - x;
      const height = Math.min(vp.height, box.y + box.height + pad) - y;
      await page.screenshot({
        path: `${process.env.SHOTS_DIR ?? 'pr-shots'}/paladin-ascension-charges-${variant.key}-closeup.png`,
        clip: { x, y, width, height },
      });
      return {};
    },
  },
  {
    key: 'aura-tracks',
    label: 'Aura tracks: the six bars of the buffs you have out, and their Combat toggles',
    // Output lands in docs/screenshots/aura-tracks/, the subtree the ci.yml
    // sparse-checkout cone carries; this entry is what references it.
    when: ['ui/hud/aura_tracks', 'hud/aura_tracks'],
    // TWO CLASSES, because between them they cover all three ROW SHAPES and no
    // single class does. The druid shows the two timer tracks and the MODE row
    // (Travel Form, a toggle drawn with no countdown); the priest shows the
    // POINTS row, since an absorb bar drains with damage rather than with the
    // clock, and the ally row that carries a unit name.
    //
    // Offensive Cooldowns is deliberately not staged. It is a plain timer row,
    // identical in shape to the two the druid already shows, and reaching it
    // would need a third class for no new information.
    //
    // Every spell here is castable in caster form and lands where it is aimed:
    // an earlier cut reached for Dash and Tigers Fury (cat-form only) and shot
    // two empty frames, then for Power Infusion, which lands nowhere at all.
    variants: [
      // The frames on both layouts (the mobile seat is its own stylesheet rule,
      // so it is a real second surface rather than a resize), then the options
      // rows that turn them on, which is where a player meets the feature at all
      // given every track ships off.
      { key: 'frames-desktop', shot: 'frames', charClass: 'druid', charName: 'Morphalo' },
      {
        key: 'frames-mobile',
        shot: 'frames',
        mobile: true,
        charClass: 'druid',
        charName: 'Morphalo',
      },
      { key: 'shields-desktop', shot: 'frames', charClass: 'priest', charName: 'Elowen' },
      // The Chronomancer, the mage healer spec. Its spells are authored with
      // bespoke effect types and were absent from every track; this plate is the
      // ally HoT row (Temporal Echo) beside the two output windows, which is the
      // whole of what the before/after pair has to show.
      { key: 'chronomancer-desktop', shot: 'frames', charClass: 'mage', charName: 'Sable' },
      {
        key: 'chronomancer-mobile',
        shot: 'frames',
        mobile: true,
        charClass: 'mage',
        charName: 'Sable',
      },
      { key: 'options-desktop', shot: 'options' },
      { key: 'options-mobile', shot: 'options', mobile: true },
    ],
    async capture(page, variant) {
      // Turn every track on through the SETTINGS STORE the option rows write, not
      // by poking the frames: what is being shot has to be the state a player can
      // actually reach, and all six ship off.
      await page.evaluate(() => {
        const settings = window.__game?.hud?.optionsHooks?.settings;
        if (!settings) return;
        for (const key of [
          'showDefensivesTrack',
          'showSelfBuffTrack',
          'showOffensiveTrack',
          'showUtilityTrack',
          'showFriendlyTrack',
          'showShieldTrack',
        ]) {
          // Per-key try/catch so this target can also run against a tree where
          // these settings do not exist yet, which is what a BEFORE capture is.
          // Without it the whole recipe throws on the first unknown key and the
          // before/after pair has to come from two different targets shot under
          // two different recipes, which is not a comparison.
          try {
            settings.set(key, true);
          } catch {}
        }
      });
      // Clear the two windows the entry flow leaves behind. They are NOT the ids a
      // reader would guess: the greeter is #tutorial-greeting (there is a
      // #quest-dialog, and it is a different window that is not up here), and the
      // tutorial step is .tut-card behind button.tut-skip. dismissEntryOverlays
      // ran before entry and cannot see either, since the tutorial only advances
      // to this step once the world is live.
      //
      // This runs for BOTH shot kinds, ahead of the options branch: the greeter
      // sits centre-screen, so it lands squarely across the options panel too,
      // and an earlier cut cleared it only on the world plates and shipped an
      // options plate with two of the new rows hidden behind it.
      for (let attempt = 0; attempt < 4; attempt++) {
        const cleared = await page.evaluate(() => {
          document.querySelector('button.tut-skip')?.click();
          for (const btn of document.querySelectorAll('#tutorial-greeting button')) btn.click();
          const up = (sel) => {
            const el = document.querySelector(sel);
            return !!el && getComputedStyle(el).display !== 'none';
          };
          return !up('#tutorial-greeting') && !up('.tut-card');
        });
        if (cleared) break;
        await wait(600);
      }
      if (variant.shot === 'options') {
        await openInterfaceCombatTab(page);
        return { clip: '#options-menu' };
      }
      // The shared entry flow's overlays (the loading veil, the intro cards).
      await dismissEntryOverlays(page);
      // MOVE OFF THE BEACH FIRST. The spawn point puts the camera on the Proving
      // Shore greeter, whose dialog and the first-login deed banner then sit over
      // the world for the rest of the session; neither can be dismissed by a
      // style write (the Hud repaints it next frame) or by clicking its confirm.
      // The practice ground is the answer: it is ~670 units away, has no greeter,
      // and is where the ally being healed already stands, so one teleport buys a
      // clean plate AND puts the friendly track's subject in frame. Nudging a few
      // paces along the beach is NOT enough and puts the camera over open water.
      await page.evaluate(() => {
        const sim = window.__game?.sim;
        const player = sim?.player;
        if (!sim || !player) return;
        if (
          ![...sim.entities.values()].some(
            (e) => e.friendlyPracticeTarget || e.name === 'Healing Dummy',
          )
        ) {
          sim.spawnHealerPracticeDummy?.();
        }
        const dummy = [...sim.entities.values()].find(
          (e) => e.friendlyPracticeTarget || e.name === 'Healing Dummy',
        );
        if (!dummy) return;
        player.pos.x = dummy.pos.x - 5;
        player.pos.y = dummy.pos.y;
        player.pos.z = dummy.pos.z - 3;
        player.prevPos = { ...player.pos };
        sim.rebucket?.(player);
      });
      // A teleport across the map raises the zone-streaming veil again; let that
      // transition start, then wait for the world the player would actually see.
      await wait(1200);
      await awaitWorldPainted(page);
      // The teleport can advance the tutorial a step, so sweep once more.
      for (let attempt = 0; attempt < 3; attempt++) {
        const cleared = await page.evaluate(() => {
          document.querySelector('button.tut-skip')?.click();
          for (const btn of document.querySelectorAll('#tutorial-greeting button')) btn.click();
          const up = (sel) => {
            const el = document.querySelector(sel);
            return !!el && getComputedStyle(el).display !== 'none';
          };
          return !up('#tutorial-greeting') && !up('.tut-card');
        });
        if (cleared) break;
        await wait(600);
      }
      // Cast real abilities rather than injecting auras: a tracker shot whose rows
      // came from a harness write proves the painter and nothing else, and the
      // whole claim of this change is that the SIM's auras reach the right track.
      await page.evaluate((cls) => {
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        if (!sim || !player) return;
        sim.setPlayerLevel?.(30, player.id);
        // The SPEC is picked here rather than beside the casts, and the wait
        // below is why. Chronomancy is a spec, not the mage default, and
        // switching one re-grants abilities: that fires the learn-ability
        // celebration (a full-screen phoenix) and a deed banner across the middle
        // of the plate. Done late it is still on screen at shutter time, which is
        // how the first chronomancer capture came back with its Friendly row
        // behind a bird. Done here it has the same settle the level bump gets.
        if (cls === 'mage') sim.setSpec?.('arcane');
        player.resource = player.maxResource;
        if (
          ![...sim.entities.values()].some(
            (e) => e.friendlyPracticeTarget || e.name === 'Healing Dummy',
          )
        ) {
          sim.spawnHealerPracticeDummy?.();
        }
      }, variant.charClass);
      // Long enough for the level-up and spec-change celebrations to finish.
      await wait(variant.charClass === 'mage' ? 6000 : 600);
      // The level bump above grants the ranks; every spell here is learned well
      // under the cap. The GCD is cleared between casts because the recipe stages
      // a STATE rather than simulating a rotation, and the resource is topped up
      // for the same reason.
      const staged = await page.evaluate((cls) => {
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        if (!sim || !player) return { ok: false, reason: 'offline world is unavailable' };
        const ally = [...sim.entities.values()].find(
          (e) => e.friendlyPracticeTarget || e.name === 'Healing Dummy',
        );
        const cast = (id) => {
          player.gcdRemaining = 0;
          player.resource = player.maxResource;
          sim.castAbility?.(id, player.id);
        };
        if (cls === 'mage') {
          // The spec was picked in the block above, with time to settle.
          // The headline row: an ally-targeted mark. Target BEFORE the cast, for
          // the reason the priest arm below already names.
          if (ally) {
            sim.targetEntity?.(ally.id, player.id);
            cast('temporal_echo');
          }
          // The two output windows, so the plate also carries the Offensive
          // Cooldowns track this spec was equally absent from.
          cast('temporal_acceleration');
          cast('perfect_moment');
        } else if (cls === 'priest') {
          // The POINTS row, then an ally row. The target is set BEFORE the heal,
          // not after: a priest heal with no target lands on the priest, which is
          // how an earlier cut put Renew in the self track and left the friendly
          // one empty while claiming to have filled it.
          cast('power_word_shield');
          if (ally) {
            sim.targetEntity?.(ally.id, player.id);
            cast('renew');
          }
        } else {
          // A long-cooldown guard, a self HoT, and a toggle: the two timer tracks
          // and the MODE row.
          //
          // NO ALLY CAST HERE, and that is game behaviour rather than an
          // oversight: casting drops Travel Form, so a druid cannot hold the
          // toggle and a heal-on-someone-else in the same frame. The ally row is
          // the priest's plate to show; this one shows the mode.
          cast('barkskin');
          cast('rejuvenation');
          cast('travel_form');
        }
        return { ok: true, allyId: ally?.id ?? 0 };
      }, variant.charClass);
      if (!staged.ok) throw new Error(staged.reason);
      // Prove the rows exist before shooting. An empty track renders as a HIDDEN
      // frame, so a capture that staged nothing looks exactly like a clean HUD:
      // without this the rig would happily ship a screenshot as evidence of a
      // feature that never appeared in it, which is what the first cut did.
      // Wait for the tracks THIS variant is supposed to fill, by name, not for a
      // count. A count is satisfied the moment the two fastest casts land, which
      // is how an earlier plate shipped with the ally heal still on its cast bar
      // and the toggle absent: two tracks were up, so the rig called it staged.
      const expected =
        variant.charClass === 'priest'
          ? ['#aura-track-shields', '#aura-track-friendly']
          : variant.charClass === 'mage'
            ? ['#aura-track-friendly', '#aura-track-power']
            : ['#aura-track-defensives', '#aura-track-self', '#aura-track-utility'];
      //
      // PR_SHOTS_BEFORE=1 turns this into a best-effort wait, for the one run
      // where an empty track is the POINT: a before/after pair shoots the second
      // plate against the base tree, where the feature does not exist yet and the
      // frames it would fill are legitimately hidden. Same reasoning as the
      // per-key try/catch on the settings above, which already exists so this
      // recipe can run against a tree that lacks them. It is opt-in and never set
      // for a normal capture, so the guard above still fails an AFTER plate that
      // staged nothing, which is the regression it was written for.
      const beforePlate = process.env.PR_SHOTS_BEFORE === '1';
      const rowsUp = (sels) =>
        sels.every((sel) => {
          const el = document.querySelector(sel);
          return el && getComputedStyle(el).display !== 'none';
        });
      try {
        await page.waitForFunction(
          rowsUp,
          { timeout: beforePlate ? 6000 : 25000, polling: 250 },
          expected,
        );
      } catch (err) {
        if (!beforePlate) throw err;
      }
      // CLEAN PLATE, asserted on the selectors that are ACTUALLY up rather than
      // the ones a reader would guess. Two earlier cuts of this check got it
      // wrong in both directions and each mistake is worth naming:
      //   - it first listed #quest-dialog and #banner. Neither is the greeter
      //     (that is #tutorial-greeting; #quest-dialog is a different window that
      //     is not up here), so the guard passed on a plate with a dialog parked
      //     across the middle. A guard naming the wrong element is worse than no
      //     guard, because it reads as proof.
      //   - it then added .banner-copy, which is not an overlay at all: it is the
      //     PERSISTENT subzone label, part of the HUD every player sees. Waiting
      //     for it to clear timed out forever and shot nothing.
      // Every selector below was read off the live DOM and watched for 30s.
      await page.waitForFunction(
        () =>
          ['#tutorial-greeting', '.tut-card', '#prompt-stack'].every((sel) => {
            const el = document.querySelector(sel);
            if (!el) return true;
            const st = getComputedStyle(el);
            return (
              st.display === 'none' ||
              st.visibility === 'hidden' ||
              st.opacity === '0' ||
              !el.textContent.trim()
            );
          }),
        { timeout: 30000, polling: 300 },
      );
      return { clip: '#ui' };
    },
  },
  {
    key: 'graphics-options-spell-effects',
    label: 'Graphics options panel (Display card, Spell Effects row)',
    when: ['render/spell_effects_switch'],
    variants: [
      { key: 'desktop', beforeLoad: lowGraphicsSeed },
      { key: 'mobile', mobile: true, beforeLoad: lowGraphicsSeed },
    ],
    async capture(page) {
      await dismissArrivalGreeting(page);
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        const hud = window.__game?.hud;
        if (!hud) return;
        const win = document.querySelector('#options-menu');
        if (win && getComputedStyle(win).display !== 'none') hud.toggleOptionsMenu();
        hud.toggleOptionsMenu();
        document.querySelector('#options-menu .opt-btn[data-menu-action="graphics"]')?.click();
      });
      const open = await pollForSize(page, '#options-menu .set-rows');
      if (!open) return {};
      // On a base without the row the Weather row beside it is the "before".
      await page.evaluate(() => {
        const row =
          document.querySelector('[data-focus-key="spellEffects"]') ??
          document.querySelector('[data-focus-key^="spellEffects"]') ??
          document.querySelector('[data-focus-key^="weather"]');
        row?.scrollIntoView({ block: 'center' });
      });
      await wait(300);
      return { clip: '#options-menu' };
    },
  },
  {
    key: 'spell-effects-in-world',
    label: 'The same scripted spell volley with Spell Effects on and off',
    when: ['render/spell_effects_switch'],
    variants: [
      { key: 'on', beforeLoad: spellEffectsSeed(true) },
      { key: 'off', beforeLoad: spellEffectsSeed(false) },
    ],
    async capture(page) {
      await dismissArrivalGreeting(page);
      // One identical event stream on both variants, all cast by the player:
      // projectiles, a beam and a nova from the generic arm, a spec'd Fireball
      // through the ability painter, and an aimed blast whose area ring must
      // survive the option.
      // Refired on a short interval so a slow software rasterizer still
      // catches the volley mid-flight when the runner shoots.
      await page.evaluate(() => {
        const g = window.__game;
        const r = g?.renderer;
        const sim = g?.sim;
        if (!r || !sim) return;
        const pid = sim.playerId;
        const me = sim.entities.get(pid);
        let target = null;
        let best = Infinity;
        for (const e of sim.entities.values()) {
          if (e.id === pid || e.dead || !r.views?.get?.(e.id)) continue;
          const d = Math.hypot(e.pos.x - me.pos.x, e.pos.z - me.pos.z);
          if (d > 2 && d < best) {
            best = d;
            target = e;
          }
        }
        const tid = target?.id ?? pid;
        const fire = () => {
          r.handleEvent({
            type: 'spellfx',
            sourceId: pid,
            targetId: tid,
            school: 'fire',
            fx: 'projectile',
          });
          r.handleEvent({
            type: 'spellfx',
            sourceId: pid,
            targetId: tid,
            school: 'arcane',
            fx: 'beam',
          });
          r.handleEvent({
            type: 'spellfx',
            sourceId: pid,
            targetId: tid,
            school: 'fire',
            fx: 'heavyBolt',
            ability: 'fireball',
          });
          r.handleEvent({
            type: 'spellfx',
            sourceId: pid,
            targetId: tid,
            school: 'frost',
            fx: 'nova',
          });
          r.handleEvent({
            type: 'spellfx',
            sourceId: pid,
            targetId: pid,
            school: 'holy',
            fx: 'procSurge',
          });
          r.handleEvent({
            type: 'spellfxAt',
            sourceId: pid,
            x: me.pos.x + 3,
            z: me.pos.z + 3,
            school: 'fire',
            fx: 'burst',
            radius: 4,
          });
        };
        fire();
        // Left running: the runner's screenshot lands after this returns, and
        // each variant boots its own page.
        setInterval(fire, 150);
      });
      await wait(1600);
      return {};
    },
  },
  {
    key: 'graphics-advanced-low-mix',
    label: 'Graphics options after a reload on a stored Advanced mix with every dial at Low',
    when: ['game/graphics_rebuild_core', 'ui/options_window'],
    variants: [
      { key: 'desktop', beforeLoad: advancedLowMixSeed },
      { key: 'mobile', mobile: true, beforeLoad: advancedLowMixSeed },
    ],
    async capture(page) {
      await page.evaluate(() => {
        // The Proving Shore greeting note would overlap the panel.
        const greeting = document.getElementById('tutorial-greeting');
        if (greeting) {
          greeting.querySelector('[data-close], [data-skip], button')?.click();
          greeting.hidden = true;
          greeting.style.display = 'none';
        }
        const el = document.querySelector('#options-menu');
        if (el) el.style.display = 'none';
        window.__game?.hud?.toggleOptionsMenu?.();
      });
      await wait(400);
      await page.evaluate(() => {
        document.querySelector('#options-menu .opt-btn[data-menu-action="graphics"]')?.click();
      });
      // Poll the rendered dial rows, not the shell, so the shot never lands on
      // the main menu before the Graphics sub-panel paints.
      await pollForSize(page, '#options-menu .set-rows');
      return { clip: '#options-menu' };
    },
  },
  {
    key: 'interface-unlock-option',
    label: 'Interface options, Frames tab: the Edit Frames entry row',
    when: ['ui/interface_unlock', 'ui/options_window', 'ui/options_view'],
    // Desktop and mobile: the tab is an ordinary options panel on both (the entry
    // row itself is desktop-only), and the template asks for the mobile arm of any
    // options-panel change.
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      await openInterfaceFramesTab(page);
      return { clip: '#options-menu' };
    },
  },
  {
    key: 'game-menu-unlock-interface',
    label: 'Esc game menu: the Unlock Interface row leads the list (desktop only)',
    // Keyed on the list painter alone (not options_view) so the options_view
    // target order pinned in tests/pr_shot_targets.test.ts stays as it is.
    when: ['ui/options_main_menu'],
    // Both hosts: the row is desktop-only, so the mobile arm is the evidence
    // that the touch menu still leads with Key Bindings. The unlocked arm
    // presses the row for real and shoots the whole viewport: the plate
    // relabels Lock Interface and the HUD behind the menu grows its frame
    // chrome plus the floating Lock Interface control, which proves the press
    // reaches Hud.toggleInterfaceUnlock rather than stopping at the window.
    variants: [
      { key: 'desktop' },
      { key: 'desktop-unlocked', unlocked: true },
      { key: 'mobile', mobile: true },
    ],
    async capture(page, variant) {
      await openGameMenu(page);
      if (!variant?.unlocked) return { clip: '#options-menu' };
      await page.evaluate(() => {
        document
          .querySelector('#options-menu .opt-btn[data-menu-action="interfaceUnlock"]')
          ?.click();
      });
      await pollForSize(page, '#interface-edit-controls');
      return {};
    },
  },
  {
    key: 'interface-chat-tab',
    label: 'Interface options, Chat tab: the chat rows (profanity filter lives here)',
    when: ['ui/options_window', 'ui/options_view'],
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      await openInterfaceChatTab(page);
      return { clip: '#options-menu' };
    },
  },
  {
    // The "Dungeon mechanic hints" option (settings.showDungeonHints): its row,
    // and one boss alert with the hints on and off. Keyed on the prompts' own
    // modules (not options_view) so the options_view target order pinned in
    // tests/pr_shot_targets.test.ts stays as it is.
    key: 'dungeon-hints',
    label:
      'Dungeon mechanic hints: the Interface, Combat row, and a boss alert over the action bar with the hints on and off',
    when: ['ui/hud/dungeon/dungeon_prompt'],
    variants: [
      { key: 'options-desktop', beforeLoad: dungeonHintsOnSeed },
      { key: 'options-mobile', mobile: true, beforeLoad: dungeonHintsOnSeed },
      { key: 'fight-shown-desktop', fight: true, hints: true, beforeLoad: dungeonHintsOnSeed },
      { key: 'fight-hidden-desktop', fight: true, hints: false, beforeLoad: dungeonHintsOnSeed },
      {
        key: 'fight-shown-mobile',
        mobile: true,
        fight: true,
        hints: true,
        beforeLoad: dungeonHintsOnSeed,
      },
      {
        key: 'fight-hidden-mobile',
        mobile: true,
        fight: true,
        hints: false,
        beforeLoad: dungeonHintsOnSeed,
      },
    ],
    async capture(page, variant) {
      await sweepOverlays(page);
      if (!variant?.fight) {
        await openInterfaceCombatTab(page);
        const row = await pollForSize(page, '#options-menu [data-setting-key="showDungeonHints"]');
        if (!row) throw new Error('the Dungeon mechanic hints row is not in the Combat tab');
        // A phone's panel is short enough to cut the row's button off under
        // the footer: bring the row to the middle of the list when (and only
        // when) its button is not wholly on screen, then prove it is.
        const framed = await page.evaluate(() => {
          const toggle = document.querySelector(
            '#options-menu [data-setting-key="showDungeonHints"]',
          );
          const row = toggle?.closest('.set-row');
          if (!toggle || !row) return false;
          let scroller = row.parentElement;
          while (scroller && scroller.scrollHeight <= scroller.clientHeight + 1)
            scroller = scroller.parentElement;
          const inView = () => {
            const box = (scroller ?? document.documentElement).getBoundingClientRect();
            const r = toggle.getBoundingClientRect();
            return r.height > 0 && r.top >= box.top && r.bottom <= box.bottom;
          };
          if (!inView()) row.scrollIntoView({ block: 'center' });
          return inView();
        });
        if (!framed) throw new Error('the Dungeon mechanic hints button is cut off in the panel');
        await wait(300);
        return { clip: '#options-menu' };
      }
      // The hidden arm flips the real row first, then fights the same fight.
      if (!variant.hints) await turnDungeonHintsOffThroughTheOption(page);
      await stageOlenSentence(page);
      const state = await page.evaluate(() => {
        const alert = document.querySelector('#bastion-alert');
        return {
          marked: window.__game.world.player.auras.some((a) => a.id === 'bastion_sentenced'),
          alertShown: !!alert && getComputedStyle(alert).display !== 'none',
          setting: window.__game.hud.optionsHooks?.settings.get('showDungeonHints'),
        };
      });
      if (!state.marked || state.setting !== variant.hints || state.alertShown !== variant.hints)
        throw new Error(`dungeon hints (${variant.key}) staged wrong: ${JSON.stringify(state)}`);
      return {};
    },
  },
  {
    key: 'keybinds-input-toggles',
    label: 'Key Bindings panel: the input toggles above the key list',
    when: ['ui/options_window'],
    variants: [{ key: 'desktop' }],
    async capture(page) {
      await page.evaluate(() => {
        document.querySelector('#tutorial-greeting button')?.click();
        const el = document.querySelector('#options-menu');
        if (el) el.style.display = 'none';
        window.__game?.hud?.toggleOptionsMenu?.();
      });
      await wait(400);
      await page.evaluate(() => {
        document.querySelector('#options-menu .opt-btn[data-menu-action="keybinds"]')?.click();
      });
      const open = await pollForSize(page, '#options-menu .kb-cols');
      return open ? { clip: '#options-menu' } : {};
    },
  },
  {
    key: 'keybinds-wheel-zoom-rows',
    label:
      'Key Bindings panel: the Zoom Camera rows moved to Ctrl+wheel, the bare notches on slots',
    when: ['game/wheel_binds', 'game/keybinds', 'ui/keybind_device_notes_core'],
    variants: [{ key: 'desktop' }],
    async capture(page) {
      await stageWheelBinds(page);
      await page.evaluate(() => {
        document.querySelector('#tutorial-greeting button')?.click();
        const el = document.querySelector('#options-menu');
        if (el) el.style.display = 'none';
        window.__game?.hud?.toggleOptionsMenu?.();
      });
      await wait(400);
      await page.evaluate(() => {
        document.querySelector('#options-menu .opt-btn[data-menu-action="keybinds"]')?.click();
      });
      const open = await pollForSize(page, '#options-menu .kb-cols');
      return open ? { clip: '#options-menu' } : {};
    },
  },
  {
    key: 'actionbar-wheel-keycaps',
    label: 'Action bar: slots 1 and 2 wearing the wheel-notch keycaps',
    when: ['game/wheel_binds', 'game/keybinds'],
    variants: [{ key: 'desktop' }],
    async capture(page) {
      await stageWheelBinds(page);
      await page.evaluate(() => {
        document.querySelector('#tutorial-greeting button')?.click();
      });
      // The per-frame ActionBarPainter rewrites the keycaps on the next update().
      await wait(600);
      return { clip: '#actionbar' };
    },
  },
  {
    // The Key Bindings panel's Interface rows, where a new bindable action lands.
    // Shot by ROW TEXT rather than an index: the registry order shifts whenever an
    // action is added, and a stale index would quietly frame the wrong row.
    key: 'keybinds-interface-rows',
    label: 'Key Bindings panel: the Interface action rows and their keys',
    when: ['game/keybinds', 'ui/keybind_action_names_core'],
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      await page.evaluate(() => {
        document.querySelector('#tutorial-greeting button')?.click();
        const el = document.querySelector('#options-menu');
        if (el) el.style.display = 'none';
        window.__game?.hud?.toggleOptionsMenu?.();
      });
      await wait(400);
      await page.evaluate(() => {
        document.querySelector('#options-menu .opt-btn[data-menu-action="keybinds"]')?.click();
      });
      const open = await pollForSize(page, '#options-menu .kb-cols');
      if (!open) return {};
      await page.evaluate(() => {
        document.getElementById('tutorial-greeting')?.remove();
        const rows = Array.from(document.querySelectorAll('#options-menu .kb-row'));
        const match = rows.find((row) =>
          (row.querySelector('.kb-label')?.textContent ?? '').includes('Nameplates'),
        );
        match?.scrollIntoView({ block: 'center' });
      });
      await wait(120);
      return { clip: '#options-menu' };
    },
  },
  {
    key: 'interface-unlock-hud',
    label: 'HUD with the interface unlocked: move buttons and resize grips on every live frame',
    when: ['ui/interface_unlock', 'ui/movable_frame'],
    // Desktop only, and that is the feature rather than a gap: MovableFrame refuses
    // every gesture on the mobile layout and the stylesheet hides the chrome there,
    // so the mobile shot would be identical to the locked one.
    variants: [{ key: 'desktop' }],
    async capture(page) {
      await unlockInterfaceThroughTheOption(page);
      return { clip: '#ui' };
    },
  },
  {
    key: 'interface-unlock-moved',
    label: 'HUD after frames have been dragged and scaled (the persisted boxes replayed)',
    when: ['ui/interface_unlock', 'ui/target_frame_pos'],
    variants: [
      {
        key: 'desktop',
        // Seed the SAME localStorage keys a real drag persists, before the document
        // loads, so the shot exercises the real parse-and-apply path a returning
        // player hits rather than a synthetic pointer script. String form because
        // this script runs under tsx (keepNames breaks nested evaluate functions).
        beforeLoad: async (page) => {
          await page.evaluateOnNewDocument(
            `try {
               localStorage.setItem('woc_hud_frame_castbar', JSON.stringify({ left: 240, top: 300, scale: 1.4 }));
               localStorage.setItem('woc_hud_frame_minimap', JSON.stringify({ left: 40, top: 60, scale: 0.8 }));
               localStorage.setItem('woc_hud_frame_side_buttons', JSON.stringify({ left: 1180, top: 120, scale: 1 }));
               // The primary action bar covers the OTHER half of the feature: it
               // lives under #bottom-bar's centering transform, so it only lands
               // here if the re-home onto #ui and the .hud-frame-detached
               // positioning both work. A frame that is already absolute would
               // move without either of them and prove nothing.
               localStorage.setItem('woc_hud_frame_actionbar', JSON.stringify({ left: 620, top: 470, scale: 1 }));
             } catch {}`,
          );
        },
      },
    ],
    async capture(page) {
      await unlockInterfaceThroughTheOption(page);
      return { clip: '#ui' };
    },
  },
  {
    key: 'inventory',
    label: 'Inventory / bags',
    when: ['ui/bags', 'ui/inventory', 'ui/item', 'ui/vendor', 'ui/loot', 'sim/content/items'],
    // Fill the bags with a spread so the window has content, then open it and clip to #bags.
    // The desktop and mobile variants share the recipe: the instanced-slot
    // marker must be visible on both (the acceptance's mobile arm).
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      await page.evaluate(() => {
        const sim = window.__game?.sim;
        const ids = [
          'eastbrook_arming_sword',
          'apprentice_staff',
          'cryptbone_helm',
          'baked_bread',
          'minor_healing_potion',
          'minor_mana_potion',
          'boar_hide',
          'glade_pelt',
          // Fine grades beside their base materials: the fine-grade rim/wash/
          // seal (bag_fine_mark_view) must be visible against the unmarked
          // base stack in the same grid.
          'copper_ore',
          'fine_copper_ore',
          'silverleaf_herb',
          'fine_silverleaf_herb',
        ];
        for (const id of ids) {
          try {
            sim?.addItem(id, 1);
          } catch {}
        }
        // Two same-signer copies grant through the real hub; on the
        // instanced tree they MERGE into one counted instanced stack (marker + count
        // badge in one cell), while the same recipe on the base tree honestly
        // shows two separate unmarked slots.
        try {
          sim?.addItemInstance?.('wolf_fang', { signer: 'Toralin' });
          sim?.addItemInstance?.('wolf_fang', { signer: 'Toralin' });
        } catch {}
        // Lock one plain-gear stack (issue 3042, item_lock.ts): the padlock
        // badge (bottom-left) must be visible in the same grid as the other
        // instance marks above, composing rather than fighting for a corner.
        // Resolved by itemId rather than a hardcoded index, since the exact
        // slot a fresh bag lands an item in is an implementation detail.
        try {
          const slotIndex = sim?.inventory?.findIndex((s) => s.itemId === 'cryptbone_helm');
          if (typeof slotIndex === 'number' && slotIndex >= 0) {
            sim?.setItemLocked?.('cryptbone_helm', true, { slotIndex });
          }
        } catch {}
        // Force-hide then toggle so the open is deterministic regardless of prior state
        // (the same trick the bag_filter screenshot harness uses).
        const el = document.querySelector('#bags');
        if (el) el.style.display = 'none';
        window.__game?.hud?.toggleBags?.();
      });
      await wait(700);
      return { clip: '#bags' };
    },
  },
  {
    key: 'bag-tabs-sizes',
    label: 'Bag tabs (Favorites, Junk) and view sizes (Compact, Large, List)',
    when: ['ui/bag_view_size', 'ui/bag_category_labels', 'ui/bag_filter'],
    // One standalone page per view: each seeds the lowest graphics preset and its
    // bag view size before boot (the size is read at window construction), then
    // fills the bags with gear, consumables, materials, grey junk and one locked
    // favorite, opens the bags, and clicks the variant's tab through the real chip.
    variants: [
      { key: 'desktop-list', size: 'list' },
      { key: 'desktop-large', size: 'large' },
      { key: 'desktop-junk-tab', size: 'compact', tab: 'junk' },
      { key: 'desktop-favorites-tab', size: 'list', tab: 'favourite' },
      { key: 'mobile-list', size: 'list', mobile: true },
    ].map((v) => ({
      ...v,
      async beforeLoad(page) {
        await page.evaluateOnNewDocument((size) => {
          localStorage.setItem('woc_settings', JSON.stringify({ graphicsPreset: 1 }));
          localStorage.setItem('woc_bag_view_size', size);
          localStorage.removeItem('woc_bag_filter');
        }, v.size);
      },
    })),
    async capture(page, variant) {
      await page.evaluate(() => {
        const sim = window.__game?.sim;
        const ids = [
          'eastbrook_arming_sword',
          'apprentice_staff',
          'cryptbone_helm',
          'baked_bread',
          'minor_healing_potion',
          'minor_mana_potion',
          'copper_ore',
          'fine_copper_ore',
          'silverleaf_herb',
          'soggy_boot',
          'chipped_tusk',
          'cracked_fetish',
        ];
        for (const id of ids) {
          try {
            sim?.addItem(id, 1);
          } catch {}
        }
        try {
          const slotIndex = sim?.inventory?.findIndex((s) => s.itemId === 'cryptbone_helm');
          if (typeof slotIndex === 'number' && slotIndex >= 0) {
            sim?.setItemLocked?.('cryptbone_helm', true, { slotIndex });
          }
        } catch {}
        const el = document.querySelector('#bags');
        if (el) el.style.display = 'none';
        window.__game?.hud?.toggleBags?.();
      });
      await wait(700);
      if (variant?.tab) {
        await page.click(`#bags [data-focus-key="bagchip:${variant.tab}"]`);
        await wait(400);
      }
      return { clip: '#bags' };
    },
  },
  {
    key: 'bag-sections',
    label: 'Bag captions: slot sub-headings, the All view Sections toggle, gear-set Favorites',
    when: ['ui/bag_sections_core', 'ui/bag_gear_sets_core'],
    // Lowest preset and the List size seeded before boot (Sections is seeded per
    // variant too, so the All shots need no click). The bags hold weapons of both
    // hands, armor of several slots, consumables, materials and grey junk; the
    // Favorites variant first saves the worn gear as the "Tank set" loadout and
    // takes two pieces off, so the set's caption has something in the bags to list.
    variants: [
      { key: 'desktop-weapons-tab', tab: 'weapon', sections: 'off' },
      { key: 'desktop-armor-tab', tab: 'armor', sections: 'off' },
      { key: 'desktop-all-sections', sections: 'on' },
      { key: 'desktop-favorites-sets', tab: 'favourite', sections: 'off', gearSet: true },
      { key: 'mobile-all-sections', sections: 'on', mobile: true },
    ].map((v) => ({
      ...v,
      async beforeLoad(page) {
        await page.evaluateOnNewDocument((sections) => {
          localStorage.setItem('woc_settings', JSON.stringify({ graphicsPreset: 1 }));
          localStorage.setItem('woc_bag_view_size', 'list');
          localStorage.setItem('woc_bag_sections', sections);
          localStorage.removeItem('woc_bag_filter');
        }, v.sections);
      },
    })),
    async capture(page, variant) {
      await page.evaluate((gearSet) => {
        const sim = window.__game?.sim;
        if (gearSet) {
          try {
            sim?.saveLoadout?.('Tank set', [], undefined, true);
            sim?.unequipItem?.('mainhand');
            sim?.unequipItem?.('chest');
          } catch {}
        }
        const ids = [
          'eastbrook_arming_sword',
          'eastbrook_greatsword',
          'rusty_dagger',
          'cryptbone_helm',
          'recruit_tunic',
          'homespun_hood',
          'valefire_lantern',
          'baked_bread',
          'minor_healing_potion',
          'copper_ore',
          'silverleaf_herb',
          'soggy_boot',
          'chipped_tusk',
        ];
        for (const id of ids) {
          try {
            sim?.addItem(id, 1);
          } catch {}
        }
        try {
          const slotIndex = sim?.inventory?.findIndex((s) => s.itemId === 'cryptbone_helm');
          if (typeof slotIndex === 'number' && slotIndex >= 0) {
            sim?.setItemLocked?.('cryptbone_helm', true, { slotIndex });
          }
        } catch {}
        const el = document.querySelector('#bags');
        if (el) el.style.display = 'none';
        window.__game?.hud?.toggleBags?.();
      }, !!variant?.gearSet);
      await wait(700);
      if (variant?.tab) {
        await page.click(`#bags [data-focus-key="bagchip:${variant.tab}"]`);
        await wait(400);
      }
      return { clip: '#bags' };
    },
  },
  {
    key: 'vendor-goods-tabs',
    label: 'Shop goods tabs, search and slot headings (Quartermaster Bree)',
    when: ['ui/hud/vendor/vendor_goods_filter_core'],
    // Lowest preset. Quartermaster Bree stocks food, armor of several slots,
    // tools and a material, so her counter offers tabs and (at her stock size)
    // the search box. Each variant opens her shop, then clicks a tab or types
    // into the search through the real controls.
    variants: [
      { key: 'desktop-armor-tab', tab: 'armor' },
      { key: 'mobile-all', mobile: true },
      { key: 'desktop-all' },
      { key: 'desktop-search', search: 'potion' },
    ].map((v) => ({
      ...v,
      async beforeLoad(page) {
        await page.evaluateOnNewDocument(() => {
          localStorage.setItem('woc_settings', JSON.stringify({ graphicsPreset: 1 }));
        });
      },
    })),
    async capture(page, variant) {
      // The shop must open on a settled world, not under the loading curtain.
      await waitForCurtainStreak(page);
      const setup = await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        if (!sim) return { ok: false, reason: 'no sim' };
        const vendor = [...sim.entities.values()].find(
          (e) => e.templateId === 'quartermaster_bree',
        );
        if (!vendor) return { ok: false, reason: 'no vendor entity' };
        const p = sim.player;
        if (!p?.pos) return { ok: false, reason: 'no player' };
        p.pos.x = vendor.pos.x + 2;
        p.pos.z = vendor.pos.z;
        p.prevPos = { ...p.pos };
        const el = document.querySelector('#vendor-window');
        if (el) el.style.display = 'none';
        game.hud.openVendor(vendor.id);
        return { ok: true };
      });
      if (!setup.ok) throw new Error(`vendor-goods-tabs setup failed: ${setup.reason}`);
      if (!(await pollForSize(page, '#vendor-window'))) {
        throw new Error('vendor window did not open');
      }
      // Moving beside the vendor can raise the curtain again for a beat.
      await waitForCurtainStreak(page, 1500);
      await wait(400);
      if (variant?.tab) {
        await page.click(`#vendor-window [data-focus-key="vchip:${variant.tab}"]`);
        await wait(300);
      }
      if (variant?.search) {
        await page.type('#vendor-window .vendor-search', variant.search);
        await wait(300);
      }
      return { clip: '#vendor-window' };
    },
  },
  {
    key: 'char-slot-picker',
    label: 'Character sheet slot picker: click a slot to list what fits, best first',
    when: ['ui/slot_picker_core', 'ui/slot_picker_controller'],
    // Lowest preset. A few weapons go into the bags, the character sheet opens,
    // and the real main-hand slot row is clicked; the shot is the union of the
    // sheet and the picker popup.
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }].map((v) => ({
      ...v,
      async beforeLoad(page) {
        await page.evaluateOnNewDocument(() => {
          localStorage.setItem('woc_settings', JSON.stringify({ graphicsPreset: 1 }));
        });
      },
    })),
    async capture(page) {
      await page.evaluate(() => {
        const sim = window.__game?.sim;
        for (const id of [
          'eastbrook_arming_sword',
          'eastbrook_greatsword',
          'rusty_dagger',
          'apprentice_staff',
          'baked_bread',
        ]) {
          try {
            sim?.addItem(id, 1);
          } catch {}
        }
        const el = document.querySelector('#char-window');
        if (el) el.style.display = 'none';
        window.__game?.hud?.toggleChar?.();
      });
      await wait(900);
      await page.click('#char-window #equip-slot-mainhand');
      await wait(500);
      const clip = await page.evaluate(() => {
        const rects = ['#char-window', '#ctx-menu']
          .map((sel) => document.querySelector(sel))
          .filter((el) => el && el.getBoundingClientRect().width > 0)
          .map((el) => el.getBoundingClientRect());
        if (rects.length === 0) return null;
        const x = Math.min(...rects.map((r) => r.left));
        const y = Math.min(...rects.map((r) => r.top));
        const r = Math.max(...rects.map((q) => q.right));
        const b = Math.max(...rects.map((q) => q.bottom));
        return { x, y, width: r - x, height: b - y };
      });
      return { clip: clip ?? '#char-window' };
    },
  },
  {
    key: 'char-sets',
    label: 'Character sheet Sets tab: saved sets beside the paperdoll',
    when: ['ui/hud/sets/', 'sim/progression/class_sets'],
    // Lowest preset. Two sets are saved from the real offline sim (one with the
    // worn gear), then the sheet opens on its Sets tab. On a base without sets the
    // same recipe opens the talents window's build menu, which is what sets replace.
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }].map((v) => ({
      ...v,
      async beforeLoad(page) {
        await page.evaluateOnNewDocument(() => {
          localStorage.setItem('woc_settings', JSON.stringify({ graphicsPreset: 1 }));
        });
      },
    })),
    async capture(page) {
      const hasSets = await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        if (sim?.saveSet) {
          sim.saveSet({ name: 'Tank', bar: [], captureGear: true });
          sim.saveSet({ name: 'PvP Burst', bar: [], captureGear: true });
        } else {
          sim?.saveLoadout?.('Tank', [], undefined, true);
          sim?.saveLoadout?.('PvP Burst', [], undefined, true);
        }
        const charWindow = game?.hud?.charWindow;
        if (charWindow?.openTab) {
          charWindow.openTab('sets');
          return true;
        }
        game?.hud?.toggleTalents?.();
        return false;
      });
      await wait(900);
      if (!hasSets) {
        await page.click('#talents-window [data-act="loadout-menu"]').catch(() => {});
        await wait(400);
        return { clip: '#talents-window' };
      }
      // On touch the rail stacks under the paperdoll: scroll it into view and
      // shoot the rail itself.
      const touch = await page.evaluate(() => {
        const rail = document.querySelector('#char-window .char-sets-rail');
        rail?.scrollIntoView({ block: 'end' });
        return document.body.classList.contains('mobile-touch');
      });
      await wait(300);
      return { clip: touch ? '#char-window .char-sets-rail' : '#char-window' };
    },
  },
  {
    key: 'set-tag-tooltip',
    label: 'Gear tooltip naming the saved sets a piece belongs to',
    when: ['ui/hud/sets/set_controller', 'ui/bag_gear_sets_core'],
    // Lowest preset. The worn chest is saved into two sets, then the real
    // paperdoll chest slot is hovered so the shared tooltip paints.
    variants: [{ key: 'desktop' }].map((v) => ({
      ...v,
      async beforeLoad(page) {
        await page.evaluateOnNewDocument(() => {
          localStorage.setItem('woc_settings', JSON.stringify({ graphicsPreset: 1 }));
        });
      },
    })),
    async capture(page) {
      await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        for (const name of ['Tank', 'PvP Burst']) {
          if (sim?.saveSet) sim.saveSet({ name, bar: [], captureGear: true });
          else sim?.saveLoadout?.(name, [], undefined, true);
        }
        game?.hud?.toggleChar?.();
      });
      await wait(900);
      const slot = (await page.$('#char-window #equip-slot-chest'))
        ? '#char-window #equip-slot-chest'
        : '#char-window .equip-slot';
      await page.hover(slot);
      await wait(600);
      const clip = await page.evaluate((sel) => {
        const rects = [document.querySelector(sel), document.querySelector('#tooltip')]
          .filter((el) => el && el.getBoundingClientRect().width > 0)
          .map((el) => el.getBoundingClientRect());
        if (rects.length === 0) return null;
        const pad = 8;
        const x = Math.max(0, Math.min(...rects.map((r) => r.left)) - pad);
        const y = Math.max(0, Math.min(...rects.map((r) => r.top)) - pad);
        const r = Math.max(...rects.map((q) => q.right)) + pad;
        const b = Math.max(...rects.map((q) => q.bottom)) + pad;
        return { x, y, width: r - x, height: b - y };
      }, slot);
      return { clip: clip ?? '#tooltip' };
    },
  },
  {
    key: 'ink-map-picker',
    label: "Cartographer's Ink map picker",
    when: ['ui/hud/treasure/ink_map_picker', 'sim/treasure_vault'],
    // Read one map, hold two more rarities and a few inks, then click the ink
    // in the real bag grid: the picker lists the read map, the unread copies,
    // and greys the row the held ink cannot pay for.
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      await page.evaluate(() => {
        const sim = window.__game?.sim;
        sim?.addItem('treasure_map_rare', 1);
        sim?.useItem('treasure_map_rare');
        sim?.addItem('treasure_map_common', 2);
        sim?.addItem('treasure_map_epic', 1);
        sim?.addItem('cartographers_ink', 4);
      });
      await wait(700);
      await page.evaluate(() => {
        document.querySelector('#treasure-map-window [data-close]')?.click();
        const el = document.querySelector('#bags');
        if (el) el.style.display = 'none';
        window.__game?.hud?.toggleBags?.();
      });
      await wait(700);
      await page.click('#bags [data-coach-item="cartographers_ink"]');
      await wait(500);
      // The touch HUD answers a tap with the bag action menu; its first row is
      // the same default action a desktop click runs.
      if (!(await page.$('#prompt-stack .tmap-ink-prompt'))) {
        await page.click('.ctx-item[data-act]');
        await wait(500);
      }
      return { clip: '#prompt-stack .tmap-ink-prompt' };
    },
  },
  {
    key: 'bags-materials-pool',
    label:
      'Bags with a materials-only satchel: the general pool full, the satchel room marked, and the pool-honest refusal',
    when: ['sim/bags', 'sim/bag_pools', 'ui/bags_view', 'ui/bags_window'],
    // Issue #3795: a materials satchel equipped, the general pool filled with
    // gear and one material stack in the satchel. The counter names both pools
    // inline, the free squares only a material may take are tinted, and an
    // unequip that needs a general slot is refused with the pool-honest line
    // (the base checkout shows the summed counter, plain squares, and "Your
    // bags are full."). Full-viewport shot so the refusal toast is in frame.
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      await page.evaluate(() => {
        // The shore greeting (Ferryman Odo) docks over the bag grid: dismiss it
        // the way a player would, so the squares under it stay in frame.
        for (const b of document.querySelectorAll('button')) {
          if (/understood/i.test(b.textContent ?? '')) b.click();
        }
        const sim = window.__game?.sim;
        try {
          sim?.addItem('burlap_reagent_pouch', 1);
          sim?.equipBag?.('burlap_reagent_pouch');
        } catch {}
        const gear = [
          'eastbrook_arming_sword',
          'apprentice_staff',
          'cryptbone_helm',
          'worn_sword',
          'baked_bread',
          'minor_healing_potion',
        ];
        // Fill the GENERAL pool (16 backpack slots) with never-stacking gear
        // and 1-per-slot consumables; the satchel's 8 squares stay free.
        for (let i = 0; sim && sim.inventory.length < 16 && i < 64; i++) {
          try {
            sim.addItem(gear[i % gear.length], 1);
          } catch {}
        }
        try {
          sim?.addItem('copper_ore', 5);
        } catch {}
        const el = document.querySelector('#bags');
        if (el) el.style.display = 'none';
        window.__game?.hud?.toggleBags?.();
      });
      await wait(500);
      // The refusal: a chest unequip needs a general-pool square, and none is free.
      await page.evaluate(() => {
        try {
          window.__game?.sim?.unequipItem?.('chest');
        } catch {}
      });
      await wait(400);
      return { clip: null };
    },
  },
  {
    key: 'inventory-sort',
    label: 'Bags after the one-shot Sort (stacks consolidated, ladder order)',
    when: ['sim/inventory_sort', 'ui/bags_window'],
    // A deliberately messy bag (scattered partial stacks of the same material,
    // fine grades split from their base, gear and trash interleaved), then the
    // REAL Sort button press. On a base checkout the button does not exist and
    // the click is skipped, so the same recipe shoots the honest BEFORE state.
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      await page.evaluate(() => {
        const sim = window.__game?.sim;
        const meta = sim?.players?.values?.().next?.()?.value;
        const scramble = [
          { itemId: 'copper_ore', count: 12 },
          { itemId: 'baked_bread', count: 3 },
          { itemId: 'copper_ore', count: 7 },
          { itemId: 'fine_copper_ore', count: 4 },
          { itemId: 'silverleaf_herb', count: 9 },
          { itemId: 'copper_ore', count: 5 },
          { itemId: 'fine_silverleaf_herb', count: 2 },
          { itemId: 'silverleaf_herb', count: 6 },
        ];
        if (meta) for (const s of scramble) meta.inventory.push({ ...s });
        for (const id of ['eastbrook_arming_sword', 'cryptbone_helm', 'minor_healing_potion']) {
          try {
            sim?.addItem(id, 1);
          } catch {}
        }
        const el = document.querySelector('#bags');
        if (el) el.style.display = 'none';
        window.__game?.hud?.toggleBags?.();
      });
      await wait(500);
      await page.evaluate(() => {
        document.querySelector('button.bag-sort-btn')?.click();
      });
      // Past the settle ripple (160ms + capped stagger) so the shot is stable.
      await wait(900);
      return { clip: '#bags' };
    },
  },
  {
    key: 'vendor-sell-confirm',
    label:
      'Vendor: a plain click on a valuable item confirms before selling; junk still sells instantly',
    when: ['ui/bags_view', 'ui/bags_window'],
    // On a base checkout the click sells the sword outright (no dialog exists yet),
    // so the SAME recipe shoots the honest BEFORE state (the bag empties on the
    // spot). On the fix, the same click opens the confirm prompt instead and the
    // sword stays put until the player actually confirms.
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('.gpu-notice-dismiss')?.click();
        document.querySelector('#gpu-notice')?.remove();
      });
      await wait(300);
      const setup = await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        if (!sim) return { ok: false, reason: 'no sim' };
        const vendor = [...sim.entities.values()].find(
          (e) => e.templateId === 'quartermaster_bree',
        );
        if (!vendor) return { ok: false, reason: 'no vendor entity' };
        const p = sim.player;
        if (!p?.pos) return { ok: false, reason: 'no player' };
        p.pos.x = vendor.pos.x + 2;
        p.pos.z = vendor.pos.z;
        p.prevPos = { ...p.pos };
        // A common-quality sword (needs confirm) beside a poor-quality junk stack
        // (still sells on the spot): the same click, two different outcomes.
        try {
          sim.addItem('eastbrook_arming_sword', 1);
        } catch {}
        try {
          sim.addItem('tangled_weed', 1);
        } catch {}
        // Force hidden first so the poll below cannot pass on a window left up
        // by an earlier target in the same run (the vendor-tool-gate precedent).
        // openVendor opens its bags companion itself (hud.ts: renderBags plus
        // an explicit display:flex), so no separate toggleBags call is needed
        // or wanted here (that would TOGGLE an already-open companion closed).
        const el = document.querySelector('#vendor-window');
        if (el) el.style.display = 'none';
        game.hud.openVendor(vendor.id);
        return { ok: true };
      });
      if (!setup.ok) throw new Error(`vendor-sell-confirm setup failed: ${setup.reason}`);
      if (!(await pollForSize(page, '#vendor-window'))) {
        throw new Error('vendor window did not open');
      }
      if (!(await pollForSize(page, '#bags'))) throw new Error('bags window did not open');
      await wait(300);
      await page.evaluate(() => {
        const cell = Array.from(document.querySelectorAll('#bags button')).find((b) =>
          b.getAttribute('aria-label')?.includes('Eastbrook Arming Sword'),
        );
        cell?.click();
      });
      await wait(400);
      return {};
    },
  },
  {
    key: 'faction-quartermaster-ladder',
    label: 'Faction quartermaster: the standing ladder at Vanguard (Champion rows still gated)',
    when: ['sim/content/faction_vendors'],
    // The Church Order quartermaster in Eastbrook Vale with the buyer at
    // Vanguard standing: every row through the Vanguard weapon and shield is
    // open, the Champion jewels still show their gate line. On a base
    // checkout the same recipe shoots the old five-row stock.
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('.gpu-notice-dismiss')?.click();
        document.querySelector('#gpu-notice')?.remove();
      });
      await wait(300);
      const setup = await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        if (!sim) return { ok: false, reason: 'no sim' };
        const vendor = [...sim.entities.values()].find(
          (e) => e.templateId === 'npc_church_order_quartermaster',
        );
        if (!vendor) return { ok: false, reason: 'no quartermaster entity' };
        const p = sim.player;
        if (!p?.pos) return { ok: false, reason: 'no player' };
        const meta = sim.players.get(p.id);
        if (!meta) return { ok: false, reason: 'no player meta' };
        meta.factions = { ...meta.factions, church_order: 13_000 };
        meta.copper = 1_000_000;
        p.pos.x = vendor.pos.x + 2;
        p.pos.z = vendor.pos.z;
        p.prevPos = { ...p.pos };
        const el = document.querySelector('#vendor-window');
        if (el) el.style.display = 'none';
        game.hud.openVendor(vendor.id);
        return { ok: true };
      });
      if (!setup.ok) throw new Error(`faction-quartermaster-ladder setup failed: ${setup.reason}`);
      if (!(await pollForSize(page, '#vendor-window'))) {
        throw new Error('vendor window did not open');
      }
      // The lowest-preset first boot can keep the loading curtain up past the
      // entry settle (main.ts hideLoadingScreen fades it on the first painted
      // frame); shoot only once it has cleared, or the curtain is the shot.
      for (let i = 0; i < 60; i++) {
        const curtainUp = await page.evaluate(() =>
          document.querySelector('#loading-screen')?.classList.contains('visible'),
        );
        if (!curtainUp) break;
        await wait(500);
      }
      await wait(600);
      return {};
    },
  },
  {
    key: 'warfare-shop-season2',
    label:
      'Warfare shop at Fury: the Season 2 jewelry section (hovered ring) and a Season 2 helm tooltip with its new rating',
    when: ['ui/hud/vendor/warfare_vendor', 'sim/content/pvp_honor_season2'],
    // The offline warrior at Fury with Honor to spend. Two shots per viewport:
    // the end of the Season 2 group with the first jewelry ring hovered (on a
    // base checkout there is no jewelry section, so the shot lands on the
    // Season 2 weapons instead), and the Arms helm hovered, whose tooltip
    // gains a Crit Rating line on this branch.
    variants: [
      { key: 'desktop-jewelry', hover: 'jewelry' },
      { key: 'desktop-helm', hover: 'helm' },
      { key: 'mobile-jewelry', mobile: true, hover: 'jewelry' },
      { key: 'mobile-helm', mobile: true, hover: 'helm' },
    ],
    async capture(page, variant) {
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('.gpu-notice-dismiss')?.click();
        document.querySelector('#gpu-notice')?.remove();
      });
      await wait(300);
      const setup = await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        if (!sim) return { ok: false, reason: 'no sim' };
        const vendor = [...sim.entities.values()].find((e) => e.templateId === 'fury');
        if (!vendor) return { ok: false, reason: 'no fury entity' };
        const p = sim.player;
        if (!p?.pos) return { ok: false, reason: 'no player' };
        const meta = sim.players.get(p.id);
        if (!meta) return { ok: false, reason: 'no player meta' };
        meta.honor = 50_000;
        meta.copper = 1_000_000;
        p.pos.x = vendor.pos.x + 2;
        p.pos.z = vendor.pos.z;
        p.prevPos = { ...p.pos };
        const el = document.querySelector('#warfare-window');
        if (el) el.style.display = 'none';
        game.hud.openWarfareVendor(vendor.id);
        return { ok: true };
      });
      if (!setup.ok) throw new Error(`warfare-shop-season2 setup failed: ${setup.reason}`);
      if (!(await pollForSize(page, '#warfare-window'))) {
        throw new Error('warfare window did not open');
      }
      for (let i = 0; i < 60; i++) {
        const curtainUp = await page.evaluate(() =>
          document.querySelector('#loading-screen')?.classList.contains('visible'),
        );
        if (!curtainUp) break;
        await wait(500);
      }
      await wait(600);
      const hoverKey =
        variant?.hover === 'helm'
          ? 'buy:vanguard_warrior_arms:vanguard_warrior_arms_helmet'
          : (await page.$('#warfare-window [data-grid="season2_jewelry"]'))
            ? 'buy:season2_jewelry:vanguard_band_of_might'
            : 'buy:season2_weapons:vanguard_verdict_greatsword';
      const selector = `#warfare-window button[data-focus-key="${hoverKey}"]`;
      await page.evaluate((sel) => {
        document.querySelector(sel)?.scrollIntoView({ block: 'center' });
      }, selector);
      await wait(300);
      if (await page.$(selector)) await page.hover(selector);
      await wait(500);
      return {};
    },
  },
  {
    key: 'bank-chips',
    label: 'Bank window with its bags companion: category chips and Deposit materials',
    when: ['ui/bank', 'ui/bag_filter', 'sim/material_taxonomy'],
    // Full frame: the bank docks the bags companion beside it and a
    // single-selector clip cannot union the two windows.
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        // One representative per taxonomy class, so the Materials and Tools
        // chips and the Deposit materials button all have honest content:
        // node yield, harvest component, vendor staple, implement, grey
        // trash, trophy oddment, raw fish, and a consumable control.
        const ids = [
          'iron_ore',
          'rough_hide',
          'arcanite_bar',
          'simple_fishing_pole',
          'amber_hide',
          'guardian_core',
          'raw_river_perch',
          'baked_bread',
        ];
        for (const id of ids) {
          try {
            sim?.addItem(id, 1);
          } catch {}
        }
        // Stand beside the banker so the proximity-gated bank snapshot is
        // live (bankInfo is null out of reach and the window reports away).
        try {
          for (const e of sim.entities.values()) {
            if (e.kind === 'npc' && e.templateId === 'bursar_fernando') {
              const p = sim.entities.get(sim.playerId);
              p.pos = { ...e.pos };
              p.prevPos = { ...p.pos };
              sim.rebucket(p);
              break;
            }
          }
        } catch {}
        game?.hud?.openBank?.();
      });
      // Loud failure over a silent full-frame shot: the addItem/teleport steps
      // above are try/catch-swallowed and openBank is optional-chained, so this
      // poll is the only place a broken recipe can surface.
      if (!(await pollForSize(page, '#bank-window'))) {
        throw new Error('bank window did not open');
      }
      // Deposit-all fills the vault, which mounts the bank's OWN chip row and
      // toolbar (an empty bank renders chipless), so the shot shows both
      // windows' chips AND the narrowed sweep itself: only the honest
      // materials cross while the pole, grey hide, trophy, and raw fish stay
      // in the bags. The bank_mobile_buyrow_check.mjs recipe. The button
      // no-ops silently when disabled, so assert it is clickable first: a
      // recipe drift that granted no materials would otherwise surface as the
      // misleading chip-row error below.
      const depositReady = await page.evaluate(() => {
        const btn = document.querySelector('#bank-window .bank-deposit-all');
        return !!btn && !btn.disabled;
      });
      if (!depositReady) throw new Error('deposit-all button missing or disabled');
      await page.evaluate(() => document.querySelector('#bank-window .bank-deposit-all')?.click());
      if (!(await pollForSize(page, '#bank-window .bag-chips'))) {
        throw new Error('bank chip row did not mount after deposit-all');
      }
      await wait(700);
      return {};
    },
  },
  {
    key: 'vault-material-rows',
    label:
      'Materials Vault: one row per material, the chosen-quantity button, and the source picker',
    when: [
      'ui/vault_window',
      'ui/vault_view',
      'ui/material_sources_dialog',
      'ui/bank_quantity_prompt',
      'sim/vault_slot_ops',
      'sim/materials_vault',
    ],
    // The rows shot clips to the bank window (the Vault tab is inside it);
    // the picker shot stays full frame because the source dialog mounts in
    // #prompt-stack, outside the bank window's box.
    variants: [
      { key: 'rows', beforeLoad: seedClassicOnLowPreset },
      { key: 'picker', picker: true, beforeLoad: seedClassicOnLowPreset },
      { key: 'rows-mobile', mobile: true, beforeLoad: seedClassicOnLowPreset },
      { key: 'picker-mobile', picker: true, mobile: true, beforeLoad: seedClassicOnLowPreset },
    ],
    async capture(page, variant) {
      await page.waitForFunction(() => window.__game?.sim?.player, { timeout: 90000 });
      await dismissEntryOverlays(page);
      await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        try {
          const meta = sim.players.get(sim.playerId);
          // A rung-2 vault (a 200-unit ceiling) so four bag stacks of one herb
          // fit, then four SOURCED stacks deposited one after another: the
          // rows shot shows whether they pack as one row or four, and the
          // per-unit gatherers give the picker honest source rows. A
          // bind-on-trade stack (the disenchant secondary's payload) shows
          // whether a payload row offers the chosen-quantity button.
          meta.vault.upgrades = Math.max(2, meta.vault.upgrades);
          const ana = { gatherer: { kind: 'character', id: 11, name: 'Ana' } };
          const bru = { gatherer: { kind: 'character', id: 22, name: 'Bru' } };
          meta.inventory.push(
            { itemId: 'goldleaf_herb', count: 20, materialSources: [{ source: ana, count: 20 }] },
            { itemId: 'goldleaf_herb', count: 20, materialSources: [{ source: bru, count: 20 }] },
            {
              itemId: 'goldleaf_herb',
              count: 20,
              materialSources: [
                { source: ana, count: 10 },
                { source: bru, count: 10 },
              ],
            },
            { itemId: 'goldleaf_herb', count: 20, materialSources: [{ source: ana, count: 20 }] },
            { itemId: 'arcane_essence', count: 3, instance: { bindOnTrade: true } },
            { itemId: 'rough_hide', count: 11, materialSources: [{ source: bru, count: 11 }] },
          );
          // Stand beside the banker (the bank-chips idiom): every vault op and
          // the proximity snapshot are nearBanker-gated.
          for (const e of sim.entities.values()) {
            if (e.kind === 'npc' && e.templateId === 'bursar_fernando') {
              const p = sim.entities.get(sim.playerId);
              p.pos = { ...e.pos };
              p.prevPos = { ...p.pos };
              sim.rebucket(p);
              break;
            }
          }
          // Deposit from the END so the earlier indices stay valid.
          for (let i = meta.inventory.length - 1; i >= 0; i--) {
            const slot = meta.inventory[i];
            if (
              slot.itemId === 'goldleaf_herb' ||
              slot.itemId === 'arcane_essence' ||
              slot.itemId === 'rough_hide'
            ) {
              sim.vaultDeposit(i);
            }
          }
        } catch {}
      });
      // The banker stands in another zone than the spawn, so the teleport
      // raises the zone streaming veil on the next frame. Let it start, then
      // wait until the world is visible again before opening the window (the
      // target-auras idiom); a shot under the veil is a clipped loading logo.
      await wait(1000);
      await page.waitForFunction(
        () => !document.querySelector('#loading-screen')?.classList.contains('visible'),
        { timeout: 300000, polling: 200 },
      );
      await page.evaluate(() => window.__game?.hud?.openBank?.());
      if (!(await pollForSize(page, '#bank-window'))) throw new Error('bank window did not open');
      await page.evaluate(() =>
        document.querySelector('#bank-window .bank-tab[data-tab="vault"]')?.click(),
      );
      if (!(await pollForSize(page, '#bank-window .vault-row'))) {
        throw new Error('vault rows did not mount');
      }
      // Loud failure over a partial shot: the staging above is try/catch
      // swallowed, so assert the herb really landed in the vault.
      const staged = await page.evaluate(() =>
        Array.from(document.querySelectorAll('#bank-window .vault-row-name')).some((n) =>
          /Goldleaf/i.test(n.textContent || ''),
        ),
      );
      if (!staged) throw new Error('vault staging incomplete');
      if (variant?.picker) {
        // The herb row's chosen-quantity button opens the exact-source picker
        // (or, before that change, the plain quantity prompt).
        await page.evaluate(() => {
          const wrap = Array.from(document.querySelectorAll('#bank-window .vault-row-wrap')).find(
            (w) => /Goldleaf/i.test(w.querySelector('.vault-row-name')?.textContent || ''),
          );
          wrap?.querySelector('.vault-row-partial')?.click();
        });
        await wait(700);
        return {};
      }
      await wait(500);
      return { clip: '#bank-window' };
    },
  },
  {
    key: 'bank-sockets',
    label: 'Bank bag sockets: filled, empty, priced next-unlock, and later locked cells',
    when: ['ui/bank_view', 'ui/bank_window', 'sim/bank_sockets', 'server/bank_wire'],
    // Full frame like bank-chips: the bank docks the bags companion beside it,
    // and the companion matters here (its bag cell is the socketing click).
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        try {
          // Fund two unlocks (750000 + 1000000 copper) and carry two bags, so
          // the row shows every cell state at once after the staging below: a
          // filled satchel, an empty unlocked socket, the priced next-unlock,
          // and a later locked cell; the pouch stays in the bags companion as
          // the visible socketing affordance.
          const meta = sim.players.get(sim.playerId);
          meta.copper += 3000000;
          sim.addItem('linen_pouch', 1);
          sim.addItem('burlap_reagent_pouch', 1);
          // Stand beside the banker (the bank-chips idiom): every socket op
          // and the proximity snapshot are nearBanker-gated.
          for (const e of sim.entities.values()) {
            if (e.kind === 'npc' && e.templateId === 'bursar_fernando') {
              const p = sim.entities.get(sim.playerId);
              p.pos = { ...e.pos };
              p.prevPos = { ...p.pos };
              sim.rebucket(p);
              break;
            }
          }
          sim.bankUnlockSocket();
          sim.bankUnlockSocket();
          sim.bankSocketBag('burlap_reagent_pouch', undefined);
        } catch {}
        game?.hud?.openBank?.();
      });
      if (!(await pollForSize(page, '#bank-window .bank-sockets'))) {
        throw new Error('bank socket row did not mount');
      }
      // Loud failure over a partial shot: the staging above is try/catch
      // swallowed, so assert every cell state actually rendered.
      const staged = await page.evaluate(() => {
        const row = document.querySelector('#bank-window .bank-sockets');
        if (!row) return false;
        return (
          !!row.querySelector('.bank-socket .item-icon') &&
          !!row.querySelector('.bank-socket.empty') &&
          row.querySelectorAll('.bank-socket.locked').length === 2 &&
          !!row.querySelector('.bank-socket.locked:not([aria-disabled])')
        );
      });
      if (!staged) throw new Error('socket row staging incomplete');
      await wait(500);
      return {};
    },
  },
  {
    key: 'vault-search',
    label: 'Materials Vault: the name search box narrowing a stocked list, and the no-match line',
    // The vault_search core is the filter itself; the window mounts the box.
    when: ['ui/vault_search', 'ui/vault_window'],
    // Clipped to the bank window (the Vault tab is inside it): the search row
    // and the narrowed list are the whole subject; the bags companion adds
    // nothing here.
    variants: [
      { key: 'all', beforeLoad: seedClassicOnLowPreset },
      { key: 'query', query: 'ore', beforeLoad: seedClassicOnLowPreset },
      { key: 'nomatch', query: 'wyvern', beforeLoad: seedClassicOnLowPreset },
      { key: 'query-mobile', query: 'ore', mobile: true, beforeLoad: seedClassicOnLowPreset },
    ],
    async capture(page, variant) {
      await page.waitForFunction(() => window.__game?.sim?.player, { timeout: 90000 });
      await dismissEntryOverlays(page);
      const staged = await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        let rows = 0;
        try {
          // Stand beside the banker FIRST (the bank-vault idiom): the vault
          // ops and the proximity snapshot are both nearBanker-gated.
          for (const e of sim.entities.values()) {
            if (e.kind === 'npc' && e.templateId === 'bursar_fernando') {
              const p = sim.entities.get(sim.playerId);
              p.pos = { ...e.pos };
              p.prevPos = { ...p.pos };
              sim.rebucket(p);
              break;
            }
          }
          const meta = sim.players.get(sim.playerId);
          meta.copper = 200000;
          // A LONG stocked list, the report's shape ("with this many items
          // it is hard to find my ore"): enough distinct materials that the
          // list scrolls and a name search earns its place.
          for (const id of [
            'copper_ore',
            'iron_ore',
            'thorium_ore',
            'rough_hide',
            'boar_hide',
            'homespun_cloth',
            'spider_silk',
            'goldleaf_herb',
            'silverleaf_herb',
            'sunpetal_herb',
            'arcane_essence',
            'arcane_dust',
            'game_meat',
            'venom_gland',
          ]) {
            try {
              sim.addItem(id, 5);
            } catch {}
          }
          sim.vaultBuyUpgrade(); // rung 0: the unlock, ceiling 100
          sim.vaultDepositAll(); // the one batched sweep stocks the rows
          rows = Object.keys(meta.vault.stock).length;
        } catch {}
        game?.hud?.openBank?.();
        return { rows };
      });
      if (staged.rows < 6) throw new Error(`vault staging incomplete: ${staged.rows} rows`);
      if (!(await pollForSize(page, '#bank-window'))) throw new Error('bank window did not open');
      if (!(await pollForSize(page, '#bank-window .bank-tab[data-tab="vault"]'))) {
        throw new Error('vault tab did not render');
      }
      await page.evaluate(() =>
        document.querySelector('#bank-window .bank-tab[data-tab="vault"]')?.click(),
      );
      if (!(await pollForSize(page, '#bank-window .vault-row'))) {
        throw new Error('vault rows did not mount');
      }
      await awaitWorldPainted(page);
      await dismissEntryOverlays(page);
      await dismissTutorialGreetingUntilSettled(page);
      if (variant?.query) {
        // Drive the REAL input through the keyboard (not a value poke) so the
        // shot proves the keystroke rebuild keeps the box focused and typed.
        const box = await page.$('#bank-window .vault-search');
        if (!box) {
          // The BEFORE tree has no box; shoot the unfiltered list so the
          // pair reads as "no search here" vs "search here".
          await wait(500);
          return { clip: '#bank-window' };
        }
        await box.click();
        await page.keyboard.type(variant.query, { delay: 60 });
        await wait(400);
        const state = await page.evaluate(() => ({
          focused: document.activeElement?.classList.contains('vault-search') ?? false,
          value: document.querySelector('#bank-window .vault-search')?.value ?? '',
          rows: document.querySelectorAll('#bank-window .vault-row').length,
          none: !!document.querySelector('#bank-window .vault-search-empty'),
        }));
        if (!state.focused || state.value !== variant.query) {
          throw new Error(`search box lost the typed query: ${JSON.stringify(state)}`);
        }
        if (variant.key.startsWith('nomatch') ? !state.none : state.rows === 0) {
          throw new Error(`search did not narrow as expected: ${JSON.stringify(state)}`);
        }
      }
      await wait(500);
      return { clip: '#bank-window' };
    },
  },
  {
    key: 'bank-vault',
    label: 'Materials Vault tab: the locked unlock offer and the stocked per-material rows',
    // bank_buy_prompt is the shared confirm chrome all three bank panes
    // mount; a change to it re-shoots this target so the vault confirms
    // stay capture-verified.
    when: ['ui/vault_view', 'ui/vault_window', 'ui/bank_buy_prompt', 'sim/materials_vault'],
    // Full frame like bank-chips: the bank docks the bags companion beside it
    // and a single-selector clip cannot union the two windows.
    // locked-mobile exists because the locked pane is the ONE vault arm with
    // no .bank-scroll (nothing scrolls if it overflows a short phone), so its
    // phone rendering is verified by capture, not arithmetic (QA finding).
    variants: [
      { key: 'locked', beforeLoad: seedClassicOnLowPreset },
      { key: 'locked-mobile', mobile: true, beforeLoad: seedClassicOnLowPreset },
      { key: 'desktop', beforeLoad: seedClassicOnLowPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedClassicOnLowPreset },
      { key: 'parchment', beforeLoad: seedParchmentOnLowPreset },
      {
        key: 'high-contrast',
        forcedColors: true,
        beforeLoad: seedForcedColorsOnLowPreset,
      },
      // Phase 04 QA (the v0.36.0 merge-drift repair): the fine-grade pair.
      // The base-only 'desktop'/'mobile' shots above double as the BEFORE
      // images (a base-only stock renders byte-identically to the pre-repair
      // pane); these stage a fine grade beside its base so the seal, the rim,
      // and the base-adjacent sort are capture-verified on both form factors.
      { key: 'fine', fine: true, beforeLoad: seedClassicOnLowPreset },
      {
        key: 'fine-mobile',
        fine: true,
        mobile: true,
        beforeLoad: seedClassicOnLowPreset,
      },
    ],
    async capture(page, variant) {
      // A LATE swiftshader boot can outlive the shared flow's fallback; wait
      // for the real player, then re-dismiss the overlays a late boot
      // re-raises (the material-usedby recipe).
      await page.waitForFunction(() => window.__game?.sim?.player, { timeout: 90000 });
      await dismissEntryOverlays(page);
      const locked = variant.key.startsWith('locked');
      const staged = await page.evaluate(
        (staging) => {
          const isLocked = staging.locked;
          const game = window.__game;
          const sim = game?.sim;
          let signedSpecial = false;
          try {
            // Stand beside the banker FIRST: the vault ops and the proximity
            // snapshot are both nearBanker-gated (the bank-chips idiom).
            for (const e of sim.entities.values()) {
              if (e.kind === 'npc' && e.templateId === 'bursar_fernando') {
                const p = sim.entities.get(sim.playerId);
                p.pos = { ...e.pos };
                p.prevPos = { ...p.pos };
                sim.rebucket(p);
                break;
              }
            }
            const meta = sim.players.get(sim.playerId);
            meta.copper = 200000;
            // Honest materials in mixed states plus a consumable control that
            // never crosses; the stocked variants sweep them in with the real
            // batched command, then re-grant a couple so the bags stay busy.
            sim.addItem('iron_ore', 12);
            sim.addItem('rough_hide', 5);
            // One identity-bearing material proves the Vault preserves and
            // paints the same signed-copy glyph players see in bags/bank.
            meta.inventory.push({
              itemId: 'copper_ore',
              count: 1,
              instance: { signer: 'Evidence Crafter' },
            });
            sim.addItem('baked_bread', 3);
            if (staging.fine) {
              // The fine pair rides the same sweep: base and fine grades land
              // as adjacent rows with the seal on the fine one.
              sim.addItem('copper_ore', 6);
              sim.addItem('fine_copper_ore', 2);
            }
            if (!isLocked) {
              sim.vaultBuyUpgrade(); // rung 0: the 2g unlock, ceiling 100
              sim.vaultDepositAll(); // the one batched sweep stocks the rows
              sim.addItem('iron_ore', 4);
              signedSpecial = meta.vault.special.some(
                (slot) => slot.instance?.signer === 'Evidence Crafter',
              );
            }
          } catch {}
          game?.hud?.openBank?.();
          return { signedSpecial };
        },
        {
          locked,
          // NAMED HERE because this reduced object is the whole staging
          // contract (the recorded first-capture gotcha: an unnamed variant
          // flag is silently dropped).
          fine: Boolean(variant?.fine),
        },
      );
      if (!locked && !staged.signedSpecial) {
        throw new Error('signed special row did not reach the staged vault');
      }
      if (!(await pollForSize(page, '#bank-window'))) {
        throw new Error('bank window did not open');
      }
      // The strip renders because vaultInfo is live at the banker; a missing
      // tab means the recipe (or the collapse rule) broke, so fail loudly.
      const tabReady = await pollForSize(page, '#bank-window .bank-tab[data-tab="vault"]');
      if (!tabReady) throw new Error('vault tab did not render');
      await page.evaluate(() => {
        const tab = document.querySelector('#bank-window .bank-tab[data-tab="vault"]');
        if (tab) tab.click();
      });
      if (!(await pollForSize(page, '#bank-window .vault-pane'))) {
        throw new Error('vault pane did not render after the tab click');
      }
      await awaitWorldPainted(page);
      await dismissEntryOverlays(page);
      // The first-spawn greeting is a window, not the tutorial overlay the
      // shared entry helper owns. It can arrive after the banker teleport and
      // cover the Vault while every underlying DOM geometry check still looks
      // healthy, so dismiss it at the last responsible moment.
      const dismissedGreeting = await page.evaluate(() => {
        const greeting = document.getElementById('tutorial-greeting');
        if (!(greeting instanceof HTMLElement) || getComputedStyle(greeting).display === 'none') {
          return false;
        }
        const close = [...greeting.querySelectorAll('button')].at(-1);
        close?.click();
        return true;
      });
      if (dismissedGreeting) await wait(400);
      const geometry = await page.evaluate(
        ({ touch, isLocked, fine, forcedColors }) => {
          const root = document.getElementById('bank-window');
          const title = root?.querySelector('.panel-title');
          const tab = root?.querySelector('.bank-tab[data-tab="vault"]');
          const pane = root?.querySelector('.vault-pane');
          if (!(root instanceof HTMLElement) || !(title instanceof HTMLElement)) return 'no-title';
          if (!(tab instanceof HTMLElement) || !(pane instanceof HTMLElement)) return 'no-pane';
          if (!title.textContent?.trim() || !tab.textContent?.trim()) return 'empty-label';
          if (forcedColors && !matchMedia('(forced-colors: active)').matches) {
            return 'forced-colors-inactive';
          }
          const painted = (el) => {
            const r = el.getBoundingClientRect();
            const cs = getComputedStyle(el);
            return (
              cs.display !== 'none' &&
              cs.visibility !== 'hidden' &&
              r.width > 0 &&
              r.height > 0 &&
              r.right > 0 &&
              r.bottom > 0 &&
              r.left < innerWidth &&
              r.top < innerHeight
            );
          };
          const hit = (el) => {
            const r = el.getBoundingClientRect();
            const x = Math.max(0, Math.min(innerWidth - 1, r.left + r.width / 2));
            const y = Math.max(0, Math.min(innerHeight - 1, r.top + r.height / 2));
            if (x < r.left || x > r.right || y < r.top || y > r.bottom) return false;
            const at = document.elementFromPoint(x, y);
            return !!at && (at === el || el.contains(at));
          };
          if (![root, title, tab, pane].every(painted)) return 'chrome-clipped';
          const fineTouchRow =
            touch && fine
              ? pane.querySelector('.vault-row.bag-fine')?.closest('.vault-row-wrap')
              : null;
          const control = isLocked
            ? pane.querySelector('.vault-unlock-btn')
            : (fineTouchRow?.querySelector('.vault-row-partial') ??
              pane.querySelector('.vault-row-partial'));
          if (!(control instanceof HTMLElement))
            return isLocked ? 'no-unlock' : 'no-partial-action';
          // On the short touch viewport only one stocked row fits above the
          // pinned footer. Reveal the explicit amount action by scrolling the
          // Vault-owned scroller, never the page/window (which would lose the
          // title and tab labels this frame also proves).
          if (touch && !isLocked) {
            const scroller = pane.querySelector('.bank-scroll');
            if (scroller instanceof HTMLElement) {
              const row = control.closest('.vault-row-wrap');
              const scrollerRect = scroller.getBoundingClientRect();
              if (row instanceof HTMLElement) {
                // Align to an exact row boundary: revealing only the minimum
                // bottom edge left a stray two-pixel sliver of the previous
                // row in the touch evidence. Fine-mobile intentionally aligns
                // the fine row so that variant proves its seal and amount
                // action together.
                scroller.scrollTop += row.getBoundingClientRect().top - scrollerRect.top;
              }
            }
          }
          if (!painted(control) || !hit(control)) {
            const controlRect = control.getBoundingClientRect();
            const x = Math.max(
              0,
              Math.min(innerWidth - 1, controlRect.left + controlRect.width / 2),
            );
            const y = Math.max(
              0,
              Math.min(innerHeight - 1, controlRect.top + controlRect.height / 2),
            );
            const interceptor = document.elementFromPoint(x, y);
            return `control-not-hittable-${controlRect.left}x${controlRect.top}x${controlRect.width}x${controlRect.height}-at-${interceptor?.id || interceptor?.className || interceptor?.tagName || 'none'}`;
          }
          const required = touch ? 44 : 40;
          const rect = control.getBoundingClientRect();
          if (rect.width < required || rect.height < required)
            return `undersized-${rect.width}x${rect.height}`;
          if (!isLocked) {
            const row = pane.querySelector('.vault-row');
            const glyph = pane.querySelector('.vault-row-special .bi-glyph-signed');
            const label = control.querySelector('.vault-row-partial-label');
            if (
              !(row instanceof HTMLElement) ||
              !row.getAttribute('aria-label')?.toLowerCase().includes('withdraw')
            ) {
              return 'row-action-unnamed';
            }
            if (!(glyph instanceof HTMLElement)) {
              const specialRows = pane.querySelectorAll('.vault-row-special').length;
              const liveSpecial = window.__game?.sim?.vaultInfo?.special?.length ?? -1;
              const marks = [...pane.querySelectorAll('.vault-row-special [class*="bi-"]')]
                .map((mark) => mark.className)
                .join(',');
              return `special-glyph-absent-rows${specialRows}-live${liveSpecial}-marks${marks}`;
            }
            // Desktop/theme frames prove the glyph is painted. The short
            // touch frame deliberately scrolls to the sibling quantity
            // action; there it proves the canonical glyph still exists in
            // the DOM while the reachable touch control is the painted arm.
            if (!touch && !painted(glyph)) {
              const glyphRect = glyph.getBoundingClientRect();
              return `special-glyph-clipped-${glyphRect.left}x${glyphRect.top}x${glyphRect.width}x${glyphRect.height}`;
            }
            if (
              !control.getAttribute('aria-label') ||
              !control.title ||
              !label?.textContent?.trim()
            ) {
              return 'partial-action-undiscoverable';
            }
          }
          return 'ok';
        },
        {
          touch: Boolean(variant.mobile),
          isLocked: locked,
          fine: Boolean(variant.fine),
          forcedColors: Boolean(variant.forcedColors),
        },
      );
      if (geometry !== 'ok') throw new Error(`vault evidence geometry failed: ${geometry}`);
      await wait(700);
      return {};
    },
  },
  {
    key: 'vault-deposit-all-notable',
    label: 'Materials Vault Deposit All: names an epic-or-better material instead of a bare count',
    when: ['ui/vault_view', 'ui/vault_window'],
    variants: [{ key: 'desktop', beforeLoad: seedClassicOnLowPreset }],
    async capture(page) {
      await page.waitForFunction(() => window.__game?.sim?.player, { timeout: 90000 });
      await dismissEntryOverlays(page);
      await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        try {
          // Stand beside the banker first: the vault ops are nearBanker-gated
          // (the bank-vault target's idiom).
          for (const e of sim.entities.values()) {
            if (e.kind === 'npc' && e.templateId === 'bursar_fernando') {
              const p = sim.entities.get(sim.playerId);
              p.pos = { ...e.pos };
              p.prevPos = { ...p.pos };
              sim.rebucket(p);
              break;
            }
          }
          const meta = sim.players.get(sim.playerId);
          meta.copper = 200000;
          sim.vaultBuyUpgrade(); // rung 0: the 2g unlock
          // An ordinary common material plus lastflame_core (the epic raid
          // reagent the reported "items vanished" case turned on): the click
          // must name the epic one, not fold it into a bare count.
          sim.addItem('copper_ore', 5);
          sim.addItem('lastflame_core', 1);
        } catch {}
        game?.hud?.openBank?.();
      });
      if (!(await pollForSize(page, '#bank-window'))) {
        throw new Error('bank window did not open');
      }
      const tabReady = await pollForSize(page, '#bank-window .bank-tab[data-tab="vault"]');
      if (!tabReady) throw new Error('vault tab did not render');
      await page.evaluate(() => {
        const tab = document.querySelector('#bank-window .bank-tab[data-tab="vault"]');
        if (tab instanceof HTMLElement) tab.click();
      });
      if (!(await pollForSize(page, '#bank-window .vault-pane'))) {
        throw new Error('vault pane did not render after the tab click');
      }
      await awaitWorldPainted(page);
      await dismissEntryOverlays(page);
      // The first-spawn greeting is a window, not the tutorial overlay the
      // shared entry helper owns (the bank-vault target's idiom above). It can
      // arrive after the banker teleport and cover the pane while every
      // underlying DOM geometry check still looks healthy, so dismiss it at
      // the last responsible moment, before the deposit-all click.
      const dismissedGreeting = await page.evaluate(() => {
        const greeting = document.getElementById('tutorial-greeting');
        if (!(greeting instanceof HTMLElement) || getComputedStyle(greeting).display === 'none') {
          return false;
        }
        const close = [...greeting.querySelectorAll('button')].at(-1);
        close?.click();
        return true;
      });
      if (dismissedGreeting) await wait(400);
      const depositReady = await pollForSize(page, '#bank-window .vault-deposit-all');
      if (!depositReady) throw new Error('deposit-all button did not render');
      await page.evaluate(() => {
        const btn = document.querySelector('#bank-window .vault-deposit-all');
        if (btn instanceof HTMLElement) btn.click();
      });
      const statusReady = await pollForSize(page, '#bank-window .vault-status');
      if (!statusReady) throw new Error('deposit-all status line did not render');
      const text = await page.evaluate(
        () => document.querySelector('#bank-window .vault-status')?.textContent ?? '',
      );
      if (!text.includes('Core of the Last Flame')) {
        throw new Error(`status line did not name the notable item: ${text}`);
      }
      await wait(400);
      return {};
    },
  },
  {
    key: 'bank-instance-marks',
    label: 'Bank grid corner marks: masterwork seal, per-copy glyphs, and the fine-grade mark',
    when: [
      'ui/bank_window',
      'ui/guild_bank_window',
      'ui/item_instance_glyph_mark',
      'ui/bag_fine_mark',
      'ui/bag_corner_mark',
    ],
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        // One copy per corner-mark kind plus a plain control stack, so the
        // vault shows the masterwork seal and the enchanted / signed / bound
        // glyphs beside an unmarked cell. The personal bank has no transfer
        // lock, so every copy deposits. A fine grade beside its base material
        // shows the fine rim/wash/seal surviving deposit against the unmarked
        // base stack (the bags `inventory` target's contrast idiom).
        try {
          sim?.addItemInstance?.('worn_sword', {
            signer: 'Thorgar',
            rolled: { masterwork: true, stats: { str: 2, sta: 1 } },
          });
          sim?.addItemInstance?.('wolf_fang', { enchant: 'enchant_chest_stamina' });
          sim?.addItemInstance?.('wolf_fang', { signer: 'Toralin' });
          // rough_hide, not a quest-kind hide: the bank refuses quest items,
          // so a quest-flagged fixture would silently drop the bound cell.
          sim?.addItemInstance?.('rough_hide', { bindOnTrade: true });
          sim?.addItem?.('baked_bread', 3);
          sim?.addItem?.('copper_ore', 2);
          sim?.addItem?.('fine_copper_ore', 2);
        } catch {}
        // Stand beside the banker so the proximity-gated bank snapshot is
        // live (bankInfo is null out of reach; the bank-chips recipe idiom).
        try {
          for (const e of sim.entities.values()) {
            if (e.kind === 'npc' && e.templateId === 'bursar_fernando') {
              const p = sim.entities.get(sim.playerId);
              p.pos = { ...e.pos };
              p.prevPos = { ...p.pos };
              sim.rebucket(p);
              break;
            }
          }
        } catch {}
        game?.hud?.openBank?.();
      });
      if (!(await pollForSize(page, '#bank-window'))) {
        throw new Error('bank window did not open');
      }
      // Deposit through the real world command. Indices shift as slots empty,
      // so always re-find the first instanced slot; the plain stack follows as
      // the unmarked contrast cell.
      await page.evaluate(() => {
        const world = window.__game?.sim;
        for (let guard = 0; guard < 8; guard++) {
          const idx = world.inventory.findIndex((s) => s?.instance);
          if (idx < 0) break;
          world.bankDeposit(idx);
        }
        for (const id of ['baked_bread', 'copper_ore', 'fine_copper_ore']) {
          const at = world.inventory.findIndex((s) => s?.itemId === id);
          if (at >= 0) world.bankDeposit(at);
        }
      });
      // Poll for the deposited cells, not the marks: the same recipe shoots
      // the BEFORE tree, where the bank paints no corner mark at all.
      if (!(await pollForSize(page, '#bank-window .bank-item'))) {
        throw new Error('bank grid never filled after deposits');
      }
      await wait(700);
      return { clip: '#bank-window' };
    },
  },
  {
    key: 'bank-meter',
    label: 'Bank capacity meter footer: both pool segments, staged in the gilded near-full state',
    // No 'styles/components' entry: the shared stylesheet deliberately
    // classifies to the generic HUD fallback (tests/pr_shot_targets.test.ts).
    // A stylesheet-only meter retune therefore trades meter-specific evidence
    // for the HUD frame BY POLICY (naming the shared sheet here would strip
    // that fallback from every unrelated components.css diff).
    //
    // The two extracted siblings are here because the pixels went with them: a
    // prefix list routes on the CHANGED path, so a diff confined to a module the
    // painter now delegates to would capture no bank evidence and nothing would
    // notice (Bank Storage phase 17's guard census; bank_rung_view.ts had been
    // outside the route since phase 13, which is a gap that census surfaced
    // rather than one phase 17 introduced).
    when: [
      'ui/bank_view',
      'ui/bank_window',
      'ui/bank_bonus_view',
      'ui/bank_rung_view',
      // The rung CONTROLLER paints nothing itself, and is here anyway: it decides
      // WHICH result band the footer shows, whether the top-up handoff opens
      // instead of a band, and whether a re-prompt reopens. Every one of those is
      // a visible change to the strip beside the meter, and routing on the
      // changed PATH is the only signal this list gets.
      'ui/bank_rung_purchase_core',
      // The short-phone chrome contract (Bank Storage phase 18). It decides
      // whether the footer this target exists to photograph is inside the
      // window at all, and it carries the pane's scroll offset, so a change
      // confined to it is a change to these pixels.
      'ui/bank_chrome_layout_core',
      // The meter's own copy: its accessible name and tooltip body.
      'ui/bank_meter_view',
    ],
    // TWO mobile frames, because this footer's defect was a HEIGHT budget and
    // the shorter phone is 30px worse. The house 844x390 frame plus the
    // 740x360 floor the live geometry check also drives.
    // LOW preset on every leg (the standing capture rule): the mobile frames go
    // FULL FRAME, so the world behind the pane is in the shot and the tier is
    // not the no-op it is for a clipped, pure-DOM surface.
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
      {
        key: 'mobile-short',
        mobile: true,
        viewport: { width: 740, height: 360 },
        beforeLoad: seedLowGraphicsPreset,
      },
    ],
    async capture(page) {
      await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        try {
          // Stand beside the banker FIRST (the bank-sockets idiom): every
          // bank op and the proximity snapshot are nearBanker-gated.
          for (const e of sim.entities.values()) {
            if (e.kind === 'npc' && e.templateId === 'bursar_fernando') {
              const p = sim.entities.get(sim.playerId);
              p.pos = { ...e.pos };
              p.prevPos = { ...p.pos };
              sim.rebucket(p);
              break;
            }
          }
          // Fund the first socket unlock and socket the 8-slot materials
          // pouch, so the meter honestly shows BOTH pool segments and the
          // hairline divider, not a general-only bar.
          const meta = sim.players.get(sim.playerId);
          meta.copper += 1100000;
          sim.addItem('burlap_reagent_pouch', 1);
          sim.bankUnlockSocket();
          sim.bankSocketBag('burlap_reagent_pouch', undefined);
          // Partially stock the materials pool: 40 ore = 2 stacks = 2 of the
          // pouch's 8 slots (materials-first allocation), a visible calm fill
          // beside the near-full gold segment.
          sim.addItem('iron_ore', 40);
          for (let guard = 0; guard < 4; guard++) {
            const at = sim.inventory.findIndex((s) => s?.itemId === 'iron_ore');
            if (at < 0) break;
            sim.bankDeposit(at);
          }
          // Drive the GENERAL pool to the gilded threshold (at or above 85
          // percent) with unstackable tools (kind 'tool': one slot per copy),
          // in add-then-deposit waves so the carried bags never overflow.
          // Reading generalUsed/generalCapacity off the live bankInfo keeps
          // the staging honest against future base-capacity retunes.
          for (let wave = 0; wave < 8; wave++) {
            const info = sim.bankInfo;
            if (!info) break;
            const target = Math.ceil(info.generalCapacity * 0.85);
            if (info.generalUsed >= target) break;
            const missing = Math.min(8, target - info.generalUsed);
            for (let j = 0; j < missing; j++) sim.addItem('simple_fishing_pole', 1);
            for (let guard = 0; guard < 12; guard++) {
              const at = sim.inventory.findIndex((s) => s?.itemId === 'simple_fishing_pole');
              if (at < 0) break;
              sim.bankDeposit(at);
            }
          }
        } catch {}
        game?.hud?.openBank?.();
      });
      if (!(await pollForSize(page, '#bank-window'))) {
        throw new Error('bank window did not open');
      }
      // Loud failure over a partial shot (the staging above is try/catch
      // swallowed): the footer, both meter segments, the visible numbers, and
      // the staged near-full class must all actually be up. Distinct messages
      // so a drift names the broken half: staging (near-full missing) vs
      // markup (footer/meter missing).
      const staged = await page.evaluate(() => {
        const footer = document.querySelector('#bank-window .bank-footer');
        if (!footer) return 'no-footer';
        const meter = footer.querySelector('.bank-meter');
        if (
          !meter?.querySelector('.bank-meter-seg-general .bank-meter-fill') ||
          !meter.querySelector('.bank-meter-seg-materials .bank-meter-fill')
        ) {
          return 'no-meter';
        }
        if (!footer.querySelector('.bank-meter-text')?.textContent) return 'no-text';
        if (!footer.classList.contains('near-full')) return 'not-near-full';
        return 'ok';
      });
      if (staged === 'no-footer') throw new Error('bank footer did not mount');
      if (staged === 'no-meter') throw new Error('meter did not render both pool segments');
      if (staged === 'no-text') throw new Error('meter numbers line is empty');
      if (staged === 'not-near-full') {
        throw new Error('general pool staging missed the near-full threshold');
      }
      await wait(700);
      // Desktop clips to the window; the mobile pairing goes full frame like
      // bank-chips (the docked bags companion breaks a single-selector clip,
      // and the full frame is what verifies the footer on the phone layout).
      const mobile = await page.evaluate(() => document.body.classList.contains('mobile-touch'));
      return mobile ? {} : { clip: '#bank-window' };
    },
  },
  {
    key: 'farming-hoe-ladder',
    label: 'The hoe ladder in the bags, with the tier-2 Bronze Hoe hovered',
    // The wield gate's farming ladder and the degrade line both render on the
    // hoe tooltip, which is where the "seed says 25, hoe says 40" report lived.
    when: ['professions/wield_gate', 'content/farm_crops'],
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      await page.evaluate(() => {
        const sim = window.__game?.sim;
        for (const id of [
          'garden_hoe',
          'bronze_hoe',
          'skysilver_hoe',
          'osmium_hoe',
          'evergarden_hoe',
          'marsh_rice_seed',
        ]) {
          try {
            sim?.addItem(id, id === 'marsh_rice_seed' ? 4 : 1);
          } catch {}
        }
        document.getElementById('tutorial-greeting')?.remove();
        const el = document.querySelector('#bags');
        if (el) el.style.display = 'none';
        window.__game?.hud?.toggleBags?.();
      });
      await wait(500);
      // Hover the tier-2 rung through the REAL pointer path so the tooltip is
      // the one a player sees, not a hand-built string.
      await page.evaluate(() => {
        const cells = [...document.querySelectorAll('#bags *')];
        const el = cells.find((c) => {
          const bg = c instanceof HTMLElement ? c.style.backgroundImage : '';
          const img = c.querySelector?.('img');
          return bg?.includes('bronze_hoe') || img?.getAttribute('src')?.includes('bronze_hoe');
        });
        if (!el) return;
        const r = el.getBoundingClientRect();
        for (const type of [
          'pointerenter',
          'pointerover',
          'mouseenter',
          'mouseover',
          'pointermove',
          'mousemove',
        ]) {
          el.dispatchEvent(
            new MouseEvent(type, {
              bubbles: true,
              clientX: r.left + r.width / 2,
              clientY: r.top + r.height / 2,
            }),
          );
        }
      });
      await wait(600);
      return { clip: '#ui' };
    },
  },
  {
    key: 'fishing-rod-ladder',
    label: 'The rod ladder in the bags, with the top rung hovered',
    when: ['professions/fishing', 'fishing_zones', 'gather_tool_tooltip', 'content/recipes'],
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      await page.evaluate(() => {
        const sim = window.__game?.sim;
        for (const id of [
          'simple_fishing_pole',
          'ironreel_fishing_rod',
          'silverstream_fishing_rod',
          'stormreel_fishing_rod',
          'tidewrought_fishing_rod',
          'glimmerfin_koi',
          'raw_stonescale_carp',
        ]) {
          try {
            sim?.addItem(id, id === 'glimmerfin_koi' ? 4 : id === 'raw_stonescale_carp' ? 8 : 1);
          } catch {}
        }
        const el = document.querySelector('#bags');
        if (el) el.style.display = 'none';
        window.__game?.hud?.toggleBags?.();
      });
      await wait(500);
      // Hover the top rung through the REAL pointer path so the tooltip is the
      // one a player sees, not a hand-built string.
      await page.evaluate(() => {
        // Find the top rung's cell by the art it paints, which is the one
        // thing every bag-cell implementation has in common.
        const cells = [...document.querySelectorAll('#bags *')];
        const el = cells.find((c) => {
          const bg = c instanceof HTMLElement ? c.style.backgroundImage : '';
          const img = c.querySelector?.('img');
          return (
            bg?.includes('tidewrought_fishing_rod') ||
            img?.getAttribute('src')?.includes('tidewrought_fishing_rod')
          );
        });
        if (!el) return;
        const r = el.getBoundingClientRect();
        for (const type of [
          'pointerenter',
          'pointerover',
          'mouseenter',
          'mouseover',
          'pointermove',
          'mousemove',
        ]) {
          el.dispatchEvent(
            new MouseEvent(type, {
              bubbles: true,
              clientX: r.left + r.width / 2,
              clientY: r.top + r.height / 2,
            }),
          );
        }
      });
      await wait(600);
      return { clip: '#ui' };
    },
  },
  {
    key: 'fishing-koi-catch-log',
    label: 'The chat log lines a landed Sunglint Koi prints, koi-specific wording',
    when: ['professions/fishing'],
    variants: [{ key: 'desktop' }],
    async capture(page) {
      // Fed through the REAL event pipeline (hud.handleEvents), not a
      // hand-built log() string: the 'log' case runs the emitted English
      // through localizeSystemText/localizeSimText exactly like a live catch
      // would, and 'fishingResult' composes the reel-in line from the real
      // catalog key. Reproducing the koi's true drop odds offline would need
      // many casts against its FISHING_TABLES_BY_BAND weight, so this drives
      // the same two events completeFishing emits on a landed koi instead of
      // waiting one out.
      await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        const pid = sim?.playerId;
        if (!game?.hud || pid === undefined) return;
        game.hud.handleEvents([
          {
            type: 'log',
            text: 'Something golden flashes beneath the surface!',
            color: '#1eff00',
            pid,
          },
          {
            type: 'fishingResult',
            pid,
            itemId: 'glimmerfin_koi',
            quality: 'uncommon',
            zoneId: 'eastbrook_vale',
            band: 0,
          },
        ]);
      });
      await wait(600);
      return { clip: '#chatlog-wrap' };
    },
  },
  {
    key: 'stack-size-tooltip',
    label: 'A single potion hovered in the bags, with the Max stack line',
    when: ['stack_size_tooltip'],
    // Desktop only, the material-usedby precedent: the synthetic hover path
    // does not raise #tooltip on the touch layout, and the tooltip content is
    // byte-identical on mobile anyway. ONE copy on purpose: the line exists
    // for the player with no stack badge to learn from.
    async capture(page) {
      // Same SwiftShader boot patience as the material-usedby recipe: wait
      // for the boot hook, then clear the overlays a late boot re-raises.
      await page.waitForFunction(() => window.__game?.sim?.player, { timeout: 90000 });
      await dismissEntryOverlays(page);
      await page.evaluate(() => {
        const sim = window.__game?.sim;
        try {
          sim?.addItem('silverleaf_healing_draught', 1);
        } catch {}
        const el = document.querySelector('#bags');
        if (el) el.style.display = 'none';
        window.__game?.hud?.toggleBags?.();
      });
      await pollForSize(page, '#bags');
      // Hover through the REAL pointer path so the tooltip is the one a
      // player sees, not a hand-built string.
      await page.evaluate(() => {
        const cells = [...document.querySelectorAll('#bags *')];
        const el = cells.find((c) => {
          const bg = c instanceof HTMLElement ? c.style.backgroundImage : '';
          const img = c.querySelector?.('img');
          return (
            bg?.includes('silverleaf_healing_draught') ||
            img?.getAttribute('src')?.includes('silverleaf_healing_draught')
          );
        });
        if (!el) return;
        const r = el.getBoundingClientRect();
        for (const type of [
          'pointerenter',
          'pointerover',
          'mouseenter',
          'mouseover',
          'pointermove',
          'mousemove',
        ]) {
          el.dispatchEvent(
            new MouseEvent(type, {
              bubbles: true,
              clientX: r.left + r.width / 2,
              clientY: r.top + r.height / 2,
            }),
          );
        }
      });
      await wait(600);
      return { clip: '#ui' };
    },
  },
  {
    key: 'riftbound-band-tooltip',
    label: 'Riftbound band and Rift gem tooltips on the item-level ladder',
    when: ['rift/band_ladder', 'rift_band_tooltip', 'rift/progression', 'content/rift/items'],
    // Two standalone shots, desktop only (the synthetic hover path does not
    // raise #tooltip on the touch layout, and the tooltip content is
    // byte-identical on mobile): a bagged band beside its worn twin (the
    // per-copy item level, the ladder-priced stat line, the gem rating line,
    // and the instance-aware compare block) and a Rift gem's own tooltip
    // (its socket-bonus line).
    variants: [
      { key: 'band', charClass: 'warrior', charName: 'Thorgar', beforeLoad: riftBandRigSeed },
      { key: 'gem', charClass: 'warrior', charName: 'Thorgar', beforeLoad: riftBandRigSeed },
    ],
    async capture(page, variant) {
      await page.waitForFunction(() => window.__game?.sim?.player, { timeout: 90000 });
      await dismissEntryOverlays(page);
      const hoverId = variant?.key === 'gem' ? 'rift_gem_verdant' : 'riftbound_band_of_might';
      await page.evaluate((id) => {
        const sim = window.__game?.sim;
        try {
          sim?.setPlayerLevel?.(20);
        } catch {}
        if (id === 'rift_gem_verdant') {
          for (const gem of ['rift_gem_verdant', 'rift_gem_crimson']) {
            try {
              sim?.addItem(gem, 1);
            } catch {}
          }
        } else {
          // The dev kit mints two maxed S bands on the fingers; moving one to
          // the bags lets the hover show the copy AND the compare against its
          // worn twin.
          try {
            sim?.chat?.('/dev bis prot');
          } catch {}
          try {
            sim?.unequipItem?.('ring2');
          } catch {}
        }
        const el = document.querySelector('#bags');
        if (el) el.style.display = 'none';
        window.__game?.hud?.toggleBags?.();
      }, hoverId);
      await pollForSize(page, '#bags');
      // Hover through the REAL pointer path so the tooltip is the one a player
      // sees, not a hand-built string (the rod-ladder recipe).
      await page.evaluate((id) => {
        const cells = [...document.querySelectorAll('#bags *')];
        const el = cells.find((c) => {
          const bg = c instanceof HTMLElement ? c.style.backgroundImage : '';
          const img = c.querySelector?.('img');
          return bg?.includes(id) || img?.getAttribute('src')?.includes(id);
        });
        if (!el) return;
        const r = el.getBoundingClientRect();
        for (const type of [
          'pointerenter',
          'pointerover',
          'mouseenter',
          'mouseover',
          'pointermove',
          'mousemove',
        ]) {
          el.dispatchEvent(
            new MouseEvent(type, {
              bubbles: true,
              clientX: r.left + r.width / 2,
              clientY: r.top + r.height / 2,
            }),
          );
        }
      }, hoverId);
      await wait(600);
      return { clip: '#ui' };
    },
  },
  {
    key: 'material-usedby-tooltip',
    label: 'Rough Hide tooltip with the Used-by craft affinity line',
    when: [
      'material_profession_hint_view',
      'material_profession_affinity',
      'craft_name_view',
      'ui/hud/professions/material_hint',
    ],
    // Classic AND Parchment presets: the line's craft tint is a theme-emitted
    // token repaired per preset (src/ui/theme.ts --color-material-use), and the light
    // Parchment panel is where an unrepaired accent mix fell below the
    // large-text contrast floor, so it is the preset worth proving. Desktop
    // only: the synthetic hover path does not raise #tooltip on the touch
    // layout, and the tooltip content is byte-identical on mobile anyway.
    variants: [
      { key: 'classic', beforeLoad: themeSeed('classic') },
      { key: 'parchment', beforeLoad: themeSeed('parchment') },
    ],
    async capture(page) {
      // Under SwiftShader the offline world can outlast enterOfflineGame's
      // default boot patience (the loading bar sits at "Entering the world"
      // past its 30s waitForFunction), and that fallback is silent: staging
      // against a world that never booted shoots the loading screen. Wait for
      // the boot hook here with real patience, then clear the entry overlays
      // that a LATE boot re-raises after the shared flow already tried.
      await page.waitForFunction(() => window.__game?.sim?.player, { timeout: 90000 });
      await dismissEntryOverlays(page);
      await page.evaluate(() => {
        const sim = window.__game?.sim;
        // Rough Hide is the multi-craft exemplar; the neighbors cover the
        // single-craft, fine-grade, and superseded-enchanting shapes so the
        // bag itself documents the feature's range.
        for (const id of ['rough_hide', 'game_meat', 'fine_iron_ore', 'arcane_dust']) {
          try {
            sim?.addItem(id, id === 'rough_hide' ? 5 : 1);
          } catch {}
        }
        const el = document.querySelector('#bags');
        if (el) el.style.display = 'none';
        window.__game?.hud?.toggleBags?.();
      });
      await pollForSize(page, '#bags');
      // Hover Rough Hide through the REAL pointer path so the tooltip is the
      // one a player sees, not a hand-built string (the rod-ladder recipe).
      await page.evaluate(() => {
        const cells = [...document.querySelectorAll('#bags *')];
        const el = cells.find((c) => {
          const bg = c instanceof HTMLElement ? c.style.backgroundImage : '';
          const img = c.querySelector?.('img');
          return bg?.includes('rough_hide') || img?.getAttribute('src')?.includes('rough_hide');
        });
        if (!el) return;
        const r = el.getBoundingClientRect();
        for (const type of [
          'pointerenter',
          'pointerover',
          'mouseenter',
          'mouseover',
          'pointermove',
          'mousemove',
        ]) {
          el.dispatchEvent(
            new MouseEvent(type, {
              bubbles: true,
              clientX: r.left + r.width / 2,
              clientY: r.top + r.height / 2,
            }),
          );
        }
      });
      await wait(600);
      return { clip: '#ui' };
    },
  },
  {
    key: 'elixir-use-tooltip',
    label: 'Elixir of the Boar tooltip with its Use line',
    when: ['ui/hud/professions/elixir_tooltip_view'],
    // Desktop only, the material-usedby-tooltip rationale: the synthetic
    // hover path does not raise #tooltip on the touch layout, and the
    // tooltip content is byte-identical on mobile.
    async capture(page) {
      // Same SwiftShader boot patience as the material-usedby recipe: wait
      // for the boot hook, then clear the overlays a late boot re-raises.
      await page.waitForFunction(() => window.__game?.sim?.player, { timeout: 90000 });
      await dismissEntryOverlays(page);
      await page.evaluate(() => {
        const sim = window.__game?.sim;
        // The boar elixir is the reported item; the serpent rung beside it
        // shows the ladder's top numbers on the same shot.
        for (const id of ['elixir_of_the_boar', 'elixir_of_the_serpent']) {
          try {
            sim?.addItem(id, 1);
          } catch {}
        }
        const el = document.querySelector('#bags');
        if (el) el.style.display = 'none';
        window.__game?.hud?.toggleBags?.();
      });
      await pollForSize(page, '#bags');
      // Hover the boar elixir through the REAL pointer path so the tooltip
      // is the one a player sees, not a hand-built string.
      await page.evaluate(() => {
        const cells = [...document.querySelectorAll('#bags *')];
        const el = cells.find((c) => {
          const bg = c instanceof HTMLElement ? c.style.backgroundImage : '';
          const img = c.querySelector?.('img');
          const aria = c.getAttribute?.('aria-label') ?? '';
          return (
            bg?.includes('elixir_of_the_boar') ||
            img?.getAttribute('src')?.includes('elixir_of_the_boar') ||
            aria.startsWith('Elixir of the Boar')
          );
        });
        if (!el) return;
        const r = el.getBoundingClientRect();
        for (const type of [
          'pointerenter',
          'pointerover',
          'mouseenter',
          'mouseover',
          'pointermove',
          'mousemove',
        ]) {
          el.dispatchEvent(
            new MouseEvent(type, {
              bubbles: true,
              clientX: r.left + r.width / 2,
              clientY: r.top + r.height / 2,
            }),
          );
        }
      });
      await wait(600);
      return { clip: '#ui' };
    },
  },
  {
    key: 'fishing-zone-denial',
    label: 'Casting into Thornpeak water with a rod the water does not take',
    when: ['professions/fishing', 'fishing_zones', 'gathering_view'],
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      await page.evaluate(() => {
        const sim = window.__game?.sim;
        const p = sim?.player;
        if (!p) return;
        // The Glimmermere, Thornpeak's fishable water. The shore is PROBED
        // rather than assumed: the zone rod gate answers after the water
        // check, so a spot that is merely near the lake would capture the
        // water line instead of the denial under test. The probe casts with a
        // rod the peaks accept, keeps the first spot that starts a session,
        // then puts the angler back on the tier-2 rod.
        const lake = { x: -70, z: 760, radius: 18 };
        try {
          sim.addItem('silverstream_fishing_rod', 1);
        } catch {}
        let found = false;
        for (let r = lake.radius * 0.7; r <= lake.radius + 10 && !found; r += 1) {
          for (let i = 0; i < 72 && !found; i++) {
            const a = (i / 72) * Math.PI * 2;
            const x = lake.x + Math.cos(a) * r;
            const z = lake.z + Math.sin(a) * r;
            p.pos.x = x;
            p.pos.z = z;
            p.prevPos = { ...p.pos };
            p.facing = Math.atan2(lake.x - x, lake.z - z);
            p.inCombat = false;
            p.combatTimer = 0;
            try {
              sim.useItem('silverstream_fishing_rod');
            } catch {}
            if (p.castingAbility) {
              p.castingAbility = null;
              p.castRemaining = 0;
              p.fishBiteAtTick = 0;
              p.fishReelDeadlineTick = 0;
              // Remembered so the press below can put the angler back exactly
              // here: the world keeps ticking through the banner wait, and a
              // shoreline slide into the water answers with the swimming arm
              // instead of the rod one.
              window.__shotSpot = { x, z, y: p.pos.y, facing: p.facing };
              found = true;
            }
          }
        }
        try {
          sim.removeItem('silverstream_fishing_rod', 1);
        } catch {}
        try {
          sim.addItem('ironreel_fishing_rod', 1);
        } catch {}
        // Lay the shore pack to rest BEFORE the banner wait as well as at the
        // press: the peaks put ogres on this water, and a level-1 angler
        // standing still for five seconds photographs a death screen.
        for (const e of sim.entities.values()) {
          if (e.kind !== 'mob' || e.dead) continue;
          e.dead = true;
          e.aiState = 'dead';
          e.hp = 0;
          e.respawnTimer = 9999;
          e.corpseTimer = 9999;
        }
        p.inCombat = false;
        p.combatTimer = 0;
        p.hp = p.maxHp ?? p.hp;
      });
      // Long enough for the zone-entry banner to fade before the toast fires,
      // short enough that the live world does not drown or kill a level-1
      // angler standing on a Thornpeak shore while it waits.
      await wait(2600);
      // Combat is cleared in the SAME evaluate as the press: the world keeps
      // ticking between evaluates, and a shore pack re-tags the angler inside
      // that gap, which captures the combat arm instead of the rod arm.
      await page.evaluate(() => {
        const sim = window.__game?.sim;
        const p = sim?.player;
        if (!p) return;
        for (const e of sim.entities.values()) {
          if (e.kind !== 'mob' || e.dead) continue;
          e.dead = true;
          e.aiState = 'dead';
          e.hp = 0;
          e.respawnTimer = 9999;
          e.corpseTimer = 9999;
        }
        p.inCombat = false;
        p.combatTimer = 0;
        p.dead = false;
        p.hp = p.maxHp ?? p.hp;
        const spot = window.__shotSpot;
        if (spot) {
          p.pos.x = spot.x;
          p.pos.z = spot.z;
          // The HEIGHT too: restoring x and z alone leaves the angler at swim
          // depth after a shoreline slide, and the swimming arm answers first.
          p.pos.y = spot.y;
          p.prevPos = { ...p.pos };
          p.facing = spot.facing;
          p.swimming = false;
        }
        try {
          sim.useItem('ironreel_fishing_rod');
        } catch {}
      });
      await wait(400);
      return { clip: '#ui' };
    },
  },
  {
    key: 'corpse-intentional-interaction',
    label: 'Corpse interaction: ordinary loot and deliberate harvest choices',
    when: [
      'loot_window_controller',
      'corpse_harvest_window',
      'corpse_harvest_view',
      'nearby_interaction',
    ],
    // Compare the real Interact outcome and corpse choices on each revision.
    // The current revision keeps harvesting separate from ordinary loot.
    variants: [
      { key: 'chat-outcome' },
      { key: 'picker', picker: true },
      // The centered mobile-touch layout of the same picker window (the
      // legibility pass renamed the corpse arm's button and added the footer
      // hint, both of which render on mobile too).
      { key: 'picker-mobile', picker: true, mobile: true },
      // A MIXED corpse (#2514). forest_wolf's tags both map to an item, so its
      // picker can never show a marked row: the wild boar carries `tusk` beside
      // hide and meat, which is the shape the whole issue is about. Same rig,
      // one template swapped, rather than a bespoke script.
      { key: 'picker-mixed', picker: true, templateId: 'wild_boar' },
      { key: 'picker-mixed-mobile', picker: true, templateId: 'wild_boar', mobile: true },
      // The real Interact key on a HARVEST-ONLY body (ordinary loot already
      // gone) with a Field Kit in the bags: the keyboard, pad and mobile-button
      // route to the corpse choice. The baseline answers with the
      // nothing-to-interact toast; the current revision opens the centered
      // corpse popup with its own Harvest control. Whole HUD, so the toast
      // and the popup both show where the player sees them.
      { key: 'harvest-choice-press', harvestOnlyPress: true },
      { key: 'harvest-choice-press-mobile', harvestOnlyPress: true, mobile: true },
    ],
    async capture(page, variant) {
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('.gpu-notice-dismiss')?.click();
      });
      await page.evaluate((templateId) => {
        const game = window.__game;
        const sim = game?.sim;
        const p = sim?.player;
        if (!sim || !p) return;
        // Match the intended hide choice through each revision's public setting.
        // The older baseline has town focus; the new explicit harvest path also
        // needs its reusable kit and remembered material preference.
        sim.setTownFocus?.({ hide: 5 });
        if (typeof sim.setHarvestPreference === 'function') {
          sim.addItem('field_kit', 1);
          sim.setHarvestPreference('rough_hide');
        }
        let wolf = null;
        let best = Infinity;
        for (const e of sim.entities.values()) {
          if (e.kind !== 'mob' || e.templateId !== templateId || e.dead) continue;
          const dx = e.pos.x - p.pos.x;
          const dz = e.pos.z - p.pos.z;
          const d2 = dx * dx + dz * dz;
          if (d2 < best) {
            best = d2;
            wolf = e;
          }
        }
        if (!wolf) return;
        p.pos.x = wolf.pos.x + 2;
        p.pos.y = wolf.pos.y;
        p.pos.z = wolf.pos.z;
        p.facing = Math.atan2(wolf.pos.x - p.pos.x, wolf.pos.z - p.pos.z);
        wolf.hp = 1;
        sim.targetEntity?.(wolf.id);
        sim.startAutoAttack?.();
        window.__p12dShotWolfId = wolf.id;
      }, variant?.templateId ?? 'forest_wolf');
      // One auto-attack swing at 1 hp kills the wolf; the live 20 Hz loop needs
      // real time for the swing timer and the death resolution.
      await wait(3000);
      if (variant?.harvestOnlyPress) {
        // The kill above can re-arm the loading veil; the press and the shot
        // must both land on a painted world (see awaitVeilSettled).
        await awaitVeilSettled(page);
        await page.evaluate(() => {
          const game = window.__game;
          const sim = game?.sim;
          const wolf = sim?.entities.get(window.__p12dShotWolfId);
          if (!wolf) return;
          // Ordinary loot taken already: the body is harvest-only, exactly the
          // state a player reaches after one Interact press.
          wolf.loot = null;
          wolf.corpseTimer = 9999;
          game.hud?.closeLoot?.();
          const down = new KeyboardEvent('keydown', { code: 'KeyF', key: 'f', bubbles: true });
          const up = new KeyboardEvent('keyup', { code: 'KeyF', key: 'f', bubbles: true });
          window.dispatchEvent(down);
          window.dispatchEvent(up);
        });
        await wait(900);
        await awaitVeilSettled(page);
        return { clip: '#ui' };
      }
      if (variant?.picker) {
        await page.evaluate(() => {
          const game = window.__game;
          const id = window.__p12dShotWolfId;
          if (id)
            game?.hud?.openLoot?.(id, Math.round(innerWidth / 2), Math.round(innerHeight / 2));
        });
        await wait(700);
        return { clip: '#loot-window' };
      }
      await page.evaluate(() => {
        // Use the real bound Interact key so the capture shows that revision
        // executing its own input behavior.
        const down = new KeyboardEvent('keydown', { code: 'KeyF', key: 'f', bubbles: true });
        const up = new KeyboardEvent('keyup', { code: 'KeyF', key: 'f', bubbles: true });
        window.dispatchEvent(down);
        window.dispatchEvent(up);
      });
      await wait(900);
      return { clip: '#chatlog-wrap' };
    },
  },
  {
    key: 'profession-grant-lines',
    label: 'Chat log: one line per profession grant (#2430)',
    when: ['ui/grant_line_view', 'ui/hud/professions/enchanting_view', 'sim/professions'],
    // Runs four profession actions back to back through the REAL sim commands
    // (craft, salvage, disenchant, apply enchant) and clips the chat log, so
    // the before/after pair shows the same four actions producing eight grant
    // lines versus four. The whole set runs TWICE: the first pass burns the
    // once-ever deed unlocks and the profession nudge, which would otherwise
    // push the oldest line out of the fixed-height log, and the shot is taken
    // on the second pass with a cleared log so every line fits. Eight actions
    // stay under the shared 10-per-60s action throttle. Deliberately not a
    // harvest: a gather is a 2.5s cast needing a node underfoot and a matching
    // tool, and these four already cover every line family the change touches.
    // The mobile variant is the same chat log at the touch layout's width,
    // where the longer yield-naming lines have the least room to sit.
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page, variant) {
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('.gpu-notice-dismiss')?.click();
      });
      const staged = await page.evaluate(() => {
        const sim = window.__game?.sim;
        const pid = sim?.playerId;
        if (!sim || pid === undefined) return { ok: false, reason: 'offline world is unavailable' };
        if (!sim.players?.get(pid)) return { ok: false, reason: 'player meta is unavailable' };
        // Two swords broken down per pass (one salvaged, one disenchanted)
        // plus one enchanted per pass; apply-enchant prefers an UNENCHANTED
        // copy, so the second pass takes a fresh one rather than tripping the
        // same-enchant deny. Reagents cover both passes.
        sim.addItem('eastbrook_arming_sword', 6, pid);
        sim.addItem('arcane_dust', 40, pid);
        sim.addItem('spider_leg', 8, pid);
        return { ok: true };
      });
      if (!staged.ok) throw new Error(staged.reason);
      await wait(400);
      const runPass = () =>
        page.evaluate(() => {
          const sim = window.__game?.sim;
          const pid = sim?.playerId;
          if (!sim || pid === undefined) return { ok: false, reason: 'world went away' };
          sim.craftItem?.('recipe_tough_jerky', false, pid);
          sim.salvageItem?.('eastbrook_arming_sword', pid);
          sim.disenchantItem?.('eastbrook_arming_sword', pid);
          sim.applyEnchant?.('eastbrook_arming_sword', 'enchant_weapon_might');
          return { ok: true };
        });
      const warmup = await runPass();
      if (!warmup.ok) throw new Error(warmup.reason);
      // The commands resolve on the tick they arrive on, but the events reach
      // the HUD through the live 20 Hz drain, so give the loop real time.
      await wait(1500);
      // Clear the log so the shot holds ONLY the second pass's four actions.
      await page.evaluate(() => {
        document.querySelector('#chatlog')?.replaceChildren();
      });
      const shot = await runPass();
      if (!shot.ok) throw new Error(shot.reason);
      await wait(1500);
      if (variant?.mobile) {
        // The touch layout parks the chat panel behind its own button; without
        // this the clip target is not visible and the shot silently falls back
        // to the whole HUD.
        await page.evaluate(() => {
          document
            .getElementById('mobile-chat')
            ?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
        });
        await wait(700);
      }
      return { clip: '#chatlog-wrap' };
    },
  },
  {
    key: 'corpse-harvest-lines',
    label: 'Chat log: one line and one cue per corpse harvest (#2457)',
    when: [
      'sim/interaction',
      'professions/harvest_yields',
      'ui/grant_line_view',
      'professions/corpse_harvest_session',
      'professions/harvest_admission',
      'professions/corpse_harvest_grant',
      'ui/hud/professions/gathering_result_feedback',
    ],
    // Corpse harvest is the sibling of the profession-grant-lines target above:
    // it was the last flow still logging through the grant hub, so it printed a
    // flat "You receive:" line and a generic ding PER COMPONENT. It is a
    // separate entry rather than a variant of that one because the bring-up is
    // completely different (a dead corpse underfoot, not four bag commands).
    //
    // Two forest_wolf corpses are harvested back to back: that template carries
    // hide and fang, the two-component everyday case, so the pair shows four
    // grant lines from two keypresses. The shared rng stream is pinned to a
    // fixed value immediately before the first cast starts, so the before and
    // after shots differ ONLY by this change; the exact rolled tier/rarity
    // quantities are NOT pinned or asserted here (the real 1.5s cast between
    // the two harvests advances the sim's own tick loop, which can draw rng on
    // paths unrelated to this pinned start, e.g. mob AI elsewhere in the
    // offline world), so this is a starting-stream pin for run-to-run shot
    // stability, never a claim that the two runs draw byte-identical grants.
    // Real API (PR3): `sim.harvestCorpse(id, pid?)` starts a real 1.5s cast
    // (requires a carried Field Kit, refuses dead/inCombat/busy) rather than
    // granting instantly, so each corpse is harvested sequentially: start the
    // cast, let the real game loop tick it to completion (exact claim landed
    // for THIS player), then start the next. The stored harvest preference
    // alone resolves what a cast extracts (PR3), so it is set to 'all'
    // explicitly during staging rather than trusting whatever a prior target
    // or a loaded save left on the account.
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page, variant) {
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('.gpu-notice-dismiss')?.click();
      });
      const staged = await page.evaluate(() => {
        const sim = window.__game?.sim;
        const player = sim?.player;
        const pid = sim?.playerId;
        if (!sim || !player || pid === undefined) {
          return { ok: false, reason: 'offline world is unavailable' };
        }
        const wolves = [...sim.entities.values()]
          .filter((e) => e.kind === 'mob' && e.templateId === 'forest_wolf')
          .slice(0, 2);
        if (wolves.length < 2) return { ok: false, reason: 'fewer than two forest_wolf spawns' };
        for (const wolf of wolves) {
          wolf.pos.x = player.pos.x;
          wolf.pos.y = player.pos.y;
          wolf.pos.z = player.pos.z;
          wolf.dead = true;
          wolf.aiState = 'dead';
          wolf.corpseTimer = 9999;
          wolf.respawnTimer = 9999;
          wolf.harvestClaimedBy = null;
          // Harvest only: corpse LOOT is a different flow with its own lines,
          // and leaving it on would put unrelated "You receive:" lines in the
          // shot that look like the bug this change fixes.
          wolf.lootable = false;
          wolf.loot = null;
        }
        // The real cast's admission requires a carried Field Kit; it is never
        // consumed, so one grant covers both sequential harvests. The actor
        // is already grounded and at rest beside the corpses (their position
        // was just snapped to the player's own), so admission's range and
        // displacement checks are satisfied without touching movement.
        sim.addItem('field_kit', 1, pid);
        // PR3: the stored harvest preference alone resolves what a cast
        // extracts, not a per-call components override; set it explicitly
        // rather than leaving whatever a prior target or a loaded save left
        // on this account to silently narrow the two-component shot.
        sim.setHarvestPreference('all', pid);
        // Clear so the shot holds only the two harvests below.
        document.querySelector('#chatlog')?.replaceChildren();
        return { ok: true, ids: wolves.map((wolf) => wolf.id) };
      });
      if (!staged.ok) throw new Error(staged.reason);
      await wait(400);
      // Pin the shared stream immediately before the FIRST cast starts, not
      // during staging above: `wait(400)` runs real game-loop frames first,
      // and those frames CAN draw ambient rng (mob AI etc.) elsewhere in the
      // offline world, so pinning any earlier would not guarantee this is the
      // stream value in effect when the first cast's own rolls actually run.
      const pinned = await page.evaluate(() => {
        const sim = window.__game?.sim;
        if (!sim) return { ok: false, reason: 'world went away' };
        // `s` is TypeScript-private, which is compile time only.
        sim.rng.s = 20457;
        return { ok: true };
      });
      if (!pinned.ok) throw new Error(pinned.reason);
      for (const id of staged.ids) {
        const started = await page.evaluate((id) => {
          const sim = window.__game?.sim;
          const pid = sim?.playerId;
          if (!sim || pid === undefined) return { ok: false, reason: 'world went away' };
          return { ok: sim.harvestCorpse(id, pid) };
        }, id);
        if (!started.ok) {
          throw new Error(started.reason ?? `corpse harvest cast did not start for id ${id}`);
        }
        // The cast resolves over real game-loop ticks (HARVEST_CAST_SECONDS,
        // 1.5s); wait for the EXACT claim (this player, not merely "someone")
        // rather than draining ticks by hand or assuming a fixed delay, and
        // require it before starting the next corpse's cast.
        await page.waitForFunction(
          (id) => {
            const sim = window.__game?.sim;
            const pid = sim?.playerId;
            const mob = sim?.entities?.get(id);
            return !!sim && pid !== undefined && !!mob && mob.harvestClaimedBy === pid;
          },
          { timeout: 5000 },
          id,
        );
      }
      // The events reach the HUD through the live 20 Hz drain; give the loop
      // real time after the second claim before clipping the log.
      await wait(1500);
      if (variant?.mobile) {
        // The touch layout parks the chat panel behind its own button; without
        // this the clip target is not visible and the shot silently falls back
        // to the whole HUD.
        await page.evaluate(() => {
          document
            .getElementById('mobile-chat')
            ?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
        });
        await wait(700);
      }
      return { clip: '#chatlog-wrap' };
    },
  },
  {
    key: 'ferry-port-map',
    label: 'Ferry ports and live departure timetable',
    when: ['ui/ferry_port_map', 'hud/map/map_marker_interaction_controller'],
    variants: [
      { key: 'zone-desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'continent-desktop', overview: true, beforeLoad: seedLowGraphicsPreset },
      { key: 'zone-mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
      { key: 'continent-mobile', overview: true, mobile: true, beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page, variant) {
      await awaitVeilSettled(page);
      await page.evaluate(() => {
        const { sim, hud } = window.__game;
        sim.player.pos.x = 65;
        sim.player.pos.z = 0;
        hud.closeAll();
      });
      await wait(400);
      await awaitVeilSettled(page);
      await dismissEntryOverlays(page);
      await page.evaluate(() => window.__game.hud.toggleMap());
      if (!(await pollForSize(page, '#map-window'))) return { skip: 'map did not open' };
      if (variant?.overview) await page.evaluate(() => window.__game.hud.setMapLevel('continent'));
      await wait(600);
      const point = await page.evaluate(() => {
        const canvas = document.querySelector('#map-canvas');
        const rect = canvas.getBoundingClientRect();
        const marker = window.__game.hud.mapMarkerInteraction.navigation.find(
          (port) => port.kind === 'ferry-port',
        );
        if (!marker) return null; // baseline capture has no ferry markers
        return {
          x: rect.left + (marker.mx * rect.width) / canvas.width,
          y: rect.top + (marker.my * rect.height) / canvas.height,
        };
      });
      if (point) {
        if (variant?.mobile) await page.touchscreen.tap(point.x, point.y);
        else await page.mouse.move(point.x, point.y);
        await wait(1000);
      }
      return {};
    },
  },
  {
    key: 'world-map',
    label: 'World map / zone',
    when: [
      'ui/map',
      'map_window',
      'minimap',
      'sim/content/zones',
      'sim/zone',
      'render/terrain',
      'render/world',
      // Gather-node placement is visible on three surfaces, and the
      // gather-quest-map-areas target below only covers one of them (the quest
      // blobs, which need an active gather objective). A placement-only change
      // still moves the minimap markers and the in-world props, so it should
      // shoot the plain map and an in-world frame too.
      'sim/content/gather_nodes',
      'render/gather_nodes',
    ],
    // Desktop and mobile variants: the touch layout downscales the fixed 560px
    // map canvas (hud.mobile.css --mobile-map-size), so every on-canvas label is
    // resampled on the way to the screen. Label legibility therefore has to be
    // checked on both, not just at the desktop 1:1.
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    // Teleport to a known landmark (offline, no dev command), open the world-map window,
    // and clip to it; fall back to the full frame if the window did not open.
    async capture(page) {
      await page.evaluate(() => {
        const p = window.__game?.sim?.player;
        if (p?.pos) {
          p.pos.x = 65; // Boar Meadow, Eastbrook Vale
          p.pos.z = 0;
        }
      });
      await wait(400);
      await page.evaluate(() => window.__game?.hud?.toggleMap?.());
      await wait(600);
      const open = await page.evaluate(() => {
        const w = document.querySelector('#map-window');
        return !!w && getComputedStyle(w).display !== 'none';
      });
      return open ? { clip: '#map-window' } : {};
    },
  },
  {
    key: 'world-map-resize',
    label: 'World map resized by its corner grip',
    when: ['ui/hud/map/map_canvas_size', 'ui/window_drag_handle'],
    // Desktop only: the touch sheet stands the grip down by design, so a
    // mobile shot would match the plain world-map one.
    variants: [{ key: 'desktop', beforeLoad: lowGraphicsSeed }],
    // Open the map where the character stands, then drag its SE corner with
    // real mouse input, the way a player resizes it. On a build without the
    // feature the press lands on the drag band instead, which is the honest
    // "before". Clips the whole HUD so the new size reads in context.
    async capture(page) {
      await awaitWorldPainted(page);
      await dismissArrivalGreeting(page);
      await page.evaluate(() => window.__game?.hud?.toggleMap?.());
      if (!(await pollForSize(page, '#map-window'))) return {};
      const corner = await page.evaluate(() => {
        const w = document.querySelector('#map-window');
        const r = w.getBoundingClientRect();
        const z = r.width / Math.max(1, w.offsetWidth);
        return {
          x: r.left + (w.clientLeft + w.clientWidth) * z - 4,
          y: r.top + (w.clientTop + w.clientHeight) * z - 4,
        };
      });
      await page.mouse.move(corner.x, corner.y);
      await page.mouse.down();
      await page.mouse.move(corner.x + 8, corner.y + 8, { steps: 2 });
      await page.mouse.move(corner.x + 380, corner.y + 220, { steps: 12 });
      await page.mouse.up();
      await wait(800);
      await sweepOverlays(page, 4);
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      return { clip: '#ui' };
    },
  },
  {
    key: 'world-map-rail-divider',
    label: 'World map atlas rail widened with its divider',
    when: ['ui/hud/map/map_rail', 'ui/hud/map/map_window_sizing'],
    // Desktop only: the divider (like the whole rail) is hidden on the touch
    // layout.
    variants: [{ key: 'desktop', beforeLoad: lowGraphicsSeed }],
    // Open the map, then drag the rail divider 180px to the right with real
    // mouse input. A build without the divider has nothing to grab, so the
    // press lands on the stage and the shot is the shipped 300px rail.
    async capture(page) {
      await awaitWorldPainted(page);
      await dismissArrivalGreeting(page);
      await page.evaluate(() => window.__game?.hud?.toggleMap?.());
      if (!(await pollForSize(page, '#map-window'))) return {};
      const grip = await page.evaluate(() => {
        const divider = document.querySelector('#map-window .map-atlas-splitter');
        const stage = document.querySelector('#map-window .map-atlas-stage');
        const r = (divider ?? stage)?.getBoundingClientRect();
        if (!r) return null;
        return divider
          ? { x: r.left + r.width / 2, y: r.top + r.height / 2 }
          : { x: r.left + 6, y: r.top + r.height / 2 };
      });
      if (grip) {
        await page.mouse.move(grip.x, grip.y);
        await page.mouse.down();
        await page.mouse.move(grip.x + 180, grip.y, { steps: 12 });
        await page.mouse.up();
      }
      await wait(800);
      await sweepOverlays(page, 4);
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      return { clip: '#ui' };
    },
  },
  {
    key: 'map-atlas-sidebar-collapse',
    label: 'World map atlas rail collapse toggle',
    when: ['ui/map_sidebar_controller', 'ui/map_sidebar_view', 'ui/tracker_collapse_settings'],
    // Desktop only: the toggle (and the whole atlas rail it collapses) is
    // hidden on body.mobile-touch by design, so a mobile shot of this target
    // would be identical to the plain world-map one above.
    variants: [{ key: 'desktop' }],
    // Same landmark as the world-map target (Boar Meadow, Eastbrook Vale), open
    // the map, then click the rail's own collapse toggle if it exists (the
    // market-collapse-toggle precedent: present only on this branch, absent on
    // the base commit, which leaves the "before" half of the pair the plain
    // uncollapsed rail).
    async capture(page) {
      await page.evaluate(() => {
        const p = window.__game?.sim?.player;
        if (p?.pos) {
          p.pos.x = 65;
          p.pos.z = 0;
        }
      });
      await wait(400);
      await page.evaluate(() => window.__game?.hud?.toggleMap?.());
      await wait(600);
      const open = await page.evaluate(() => {
        const w = document.querySelector('#map-window');
        return !!w && getComputedStyle(w).display !== 'none';
      });
      if (!open) return {};
      await page.evaluate(() => {
        const toggle = document.querySelector('[data-map-sidebar-toggle]');
        if (toggle instanceof HTMLElement) toggle.click();
      });
      await wait(300);
      return { clip: '#map-window' };
    },
  },
  // The Wildheart Basin's light grade: the caldera used to add its own fill
  // pair to the world scene (a light census change that relinked every
  // material for the rest of the session); the grade now lives in
  // interior_light_rig.ts's wildheartBasin state. A lighting comparison, so
  // the shot keeps the app's default preset rather than the standing lowest.
  {
    key: 'wildheart-basin-light-rig',
    label: 'Wildheart Basin: the caldera grade through the one sun/hemi pair',
    when: ['render/wildheart_basin/', 'render/interior_light_rig'],
    variants: [{ key: 'desktop' }],
    async capture(page) {
      const entered = await page.evaluate(() => {
        const sim = window.__game?.sim;
        return typeof sim?.enterDungeon === 'function'
          ? sim.enterDungeon('wildheart_basin')
          : false;
      });
      if (!entered) return { skip: 'offline world could not enter the Wildheart Basin' };
      await wait(1500);
      // The entry pad sits under the gate arch, which fills the frame; step
      // into the open field so the shot shows the grade on the caldera.
      await page.evaluate(() => {
        const sim = window.__game?.sim;
        const player = sim?.player;
        if (!player?.pos) return;
        // Tour god mode (visual_tour.mjs): the 20+ camp mobs at the gate
        // otherwise kill the level-one photographer before the shot.
        player.maxHp = 99999;
        player.hp = 99999;
        player.pos.z += 16;
        player.prevPos = { ...player.pos };
      });
      // The interior attaches through the compile gate (10 s watchdog at
      // worst) and the rig settles on the fog state; give both their time.
      await wait(12000);
      await awaitWorldPainted(page);
      await dismissTutorialGreetingUntilSettled(page);
      // The tutorial step card (.tut-card behind button.tut-skip) sits centre
      // screen; the greeter helper above cannot see it.
      await page.evaluate(() => document.querySelector('button.tut-skip')?.click());
      await wait(400);
      return {};
    },
  },
  // The world-map level cycle inside an instance and the party plan from
  // outside (map_surface_core.ts). Each target is one press further along the
  // cycle: on a build that predates the cycle the toggle is hidden / inert, so
  // the BEFORE half of every frame shows the same locked instance plan, which
  // is exactly the reported bug.
  ...[
    {
      key: 'instance-map-plan',
      label: 'World map inside a dungeon: the instance plan',
      presses: 0,
    },
    {
      key: 'instance-map-zone',
      label: 'World map inside a dungeon: one press, the zone map',
      presses: 1,
    },
    {
      key: 'instance-map-world',
      label: 'World map inside a dungeon: two presses, the continent overview',
      presses: 2,
    },
  ].map(({ key, label, presses }) => ({
    key,
    label,
    when: ['map_surface_core', 'interior_map_controller'],
    variants: [{ key: 'desktop' }, ...(presses === 1 ? [{ key: 'mobile', mobile: true }] : [])],
    async capture(page) {
      await page.evaluate(() => window.__game?.sim?.enterDungeon?.('hollow_crypt'));
      await wait(1500); // let the instance teleport and its zone stream settle
      await awaitWorldPainted(page);
      await dismissTutorialGreeting(page);
      await page.evaluate(() => window.__game?.hud?.toggleMap?.());
      await wait(600);
      for (let i = 0; i < presses; i++) {
        await page.evaluate(() => document.querySelector('#map-level-toggle')?.click());
        await wait(600);
      }
      const open = await page.evaluate(() => {
        const w = document.querySelector('#map-window');
        return !!w && getComputedStyle(w).display !== 'none';
      });
      return open ? { clip: '#map-window' } : {};
    },
  })),
  // The zoom-out gesture on the instance plan (map_pinch_zoom_core.ts
  // zoomOutLevelExit): the minus button, a wheel-down, and a pinch all funnel
  // through Hud.zoomMap, so one press of the button stands for all three. On a
  // build that predates the rule the zoom cluster is hidden on the plan and the
  // press is swallowed, so the BEFORE frame is the unchanged instance plan.
  {
    key: 'instance-map-zoom-out',
    label: 'World map inside a dungeon: one zoom-out, the zone map',
    when: ['map_pinch_zoom_core', 'map_pan_core'],
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      await page.evaluate(() => window.__game?.sim?.enterDungeon?.('hollow_crypt'));
      await wait(1500);
      await awaitWorldPainted(page);
      await dismissTutorialGreeting(page);
      await page.evaluate(() => window.__game?.hud?.toggleMap?.());
      await wait(600);
      await page.evaluate(() => document.querySelector('#map-zoom-out')?.click());
      await wait(600);
      const open = await page.evaluate(() => {
        const w = document.querySelector('#map-window');
        return !!w && getComputedStyle(w).display !== 'none';
      });
      return open ? { clip: '#map-window' } : {};
    },
  },
  {
    key: 'party-dungeon-map-outside',
    label: "World map outside: the party member's dungeon plan (two presses from the zone map)",
    when: ['map_surface_core', 'interior_map_controller'],
    variants: [{ key: 'desktop' }],
    // Offline there is no party, so the roster is overridden on the Sim instance
    // (the getter lives on the prototype) with one member standing in the crypt
    // instance the player just left: the same IWorld read the online mirror
    // streams from the server.
    async capture(page) {
      await page.evaluate(() => {
        const sim = window.__game?.sim;
        if (!sim) return;
        sim.enterDungeon?.('hollow_crypt');
        const inside = { x: sim.player.pos.x + 6, z: sim.player.pos.z - 4 };
        // A raw position write back to the meadow (like the world-map target),
        // not leaveDungeon: the exit teleport raises the loading curtain again.
        const p = sim.player;
        p.pos.x = 65; // Boar Meadow, Eastbrook Vale
        p.pos.z = 0;
        Object.defineProperty(sim, 'partyInfo', {
          configurable: true,
          get: () => ({
            leader: p.id,
            raid: false,
            master: { enabled: false, looter: 0, threshold: 'uncommon' },
            members: [
              {
                pid: p.id,
                name: p.name,
                cls: 'warrior',
                level: p.level,
                hp: 100,
                mhp: 100,
                res: 0,
                mres: 0,
                rtype: null,
                x: p.pos.x,
                z: p.pos.z,
                dead: 0,
                inCombat: 0,
                group: 1,
              },
              {
                pid: 9001,
                name: 'Selene',
                cls: 'mage',
                level: 20,
                hp: 90,
                mhp: 100,
                res: 50,
                mres: 100,
                rtype: 'mana',
                x: inside.x,
                z: inside.z,
                dead: 0,
                inCombat: 0,
                group: 1,
              },
            ],
          }),
        });
      });
      await wait(1500);
      await awaitWorldPainted(page);
      await dismissTutorialGreeting(page);
      await page.evaluate(() => window.__game?.hud?.toggleMap?.());
      await wait(600);
      for (let i = 0; i < 2; i++) {
        await page.evaluate(() => document.querySelector('#map-level-toggle')?.click());
        await wait(600);
      }
      const open = await page.evaluate(() => {
        const w = document.querySelector('#map-window');
        return !!w && getComputedStyle(w).display !== 'none';
      });
      return open ? { clip: '#map-window' } : {};
    },
  },
  {
    key: 'continent-map',
    label: 'World map: continent overview (land-masked zone highlight)',
    when: ['ui/continent_', 'map_pinch_zoom_core'],
    // Desktop shows the hover highlight (mouse only); mobile shows the resting
    // overview, which is what a touch player sees before tapping a zone.
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page, shot) {
      await page.evaluate(() => {
        const p = window.__game?.sim?.player;
        if (p?.pos) {
          p.pos.x = 65; // Boar Meadow, Eastbrook Vale (the current-zone highlight)
          p.pos.z = 0;
        }
      });
      await wait(400);
      await page.evaluate(() => window.__game?.hud?.toggleMap?.());
      await wait(600);
      // Reach the overview the way a player now does: one zoom-out click at the
      // zone map's full extent leaves the zone level entirely. The level toggle is
      // the fallback, so this recipe also brings the overview up on a base build
      // that predates the zoom-out escape (the before half of a comparison).
      await page.evaluate(() => document.querySelector('#map-zoom-out')?.click());
      await wait(600);
      await page.evaluate(() => {
        const hud = window.__game?.hud;
        if (hud && hud.mapLevel !== 'continent') hud.toggleMapLevel?.();
      });
      await wait(500);
      if (!shot?.mobile) {
        // Hover a zone the player is NOT standing in, through the real pointer
        // path (the painter reads Hud's hovered zone id, nothing synthetic).
        await page.evaluate(() => {
          const hud = window.__game?.hud;
          const canvas = document.querySelector('#map-canvas');
          if (!hud || !canvas) return;
          const box = canvas.getBoundingClientRect();
          const region =
            hud.continentRegions?.find((r) => r.zoneId === 'nightbloom') ??
            hud.continentRegions?.[0];
          if (!region) return;
          canvas.dispatchEvent(
            new PointerEvent('pointermove', {
              pointerType: 'mouse',
              bubbles: true,
              clientX: box.left + ((region.rect.mx + region.rect.w / 2) * box.width) / canvas.width,
              clientY:
                box.top + ((region.rect.my + region.rect.h / 2) * box.height) / canvas.height,
            }),
          );
        });
        await wait(400);
      }
      const open = await page.evaluate(() => {
        const w = document.querySelector('#map-window');
        return !!w && getComputedStyle(w).display !== 'none';
      });
      return open ? { clip: '#map-window' } : {};
    },
  },
  {
    key: 'gather-quest-map-areas',
    label: 'World map: gather-objective blobs',
    when: ['sim/quest_targets', 'sim/content/gather_nodes'],
    // The quest-objective blobs are the only WORLD-MAP layer that reads
    // GATHER_NODES (the minimap reads it directly, and the world-map target above
    // covers that), and they only render while a gather objective is INCOMPLETE,
    // so the recipe has to accept the quest rather than just open the map.
    // q_prof_intro's objective is
    // "harvest 5 ore veins", which puts the ore layer on the map. Standing at the
    // Copper Dig is what makes the shot legible: every Eastbrook vein sits inside one
    // 20-yard ring there, so it is where a circle-per-node layer piles up.
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      const setup = await page.evaluate(() => {
        const sim = window.__game?.sim;
        if (!sim) return { ok: false, reason: 'no sim' };
        const p = sim.player;
        if (!p?.pos) return { ok: false, reason: 'no player' };
        // acceptQuest enforces the giver's proximity gate, so step onto Foreman
        // Odell before taking it rather than calling it from across the zone.
        let giver = null;
        for (const e of sim.entities?.values?.() ?? []) {
          if (e?.templateId === 'foreman_odell') giver = e;
        }
        if (!giver?.pos) return { ok: false, reason: 'foreman_odell not in the roster' };
        p.pos.x = giver.pos.x;
        p.pos.z = giver.pos.z;
        sim.acceptQuest?.('q_prof_intro');
        if (sim.questState?.('q_prof_intro') !== 'active')
          return { ok: false, reason: `quest state ${sim.questState?.('q_prof_intro')}` };
        p.pos.x = -144; // Copper Dig, Eastbrook Vale (the dig headland)
        p.pos.z = -88;
        const el = document.querySelector('#map-window');
        // Force hidden first so pollForSize cannot pass on a window that was already
        // up from an earlier target in the same run (the market recipe's precedent).
        if (el) el.style.display = 'none';
        return { ok: true };
      });
      if (!setup.ok) throw new Error(`gather-quest map setup failed: ${setup.reason}`);
      await wait(400);
      await page.evaluate(() => window.__game?.hud?.toggleMap?.());
      const open = await pollForSize(page, '#map-window');
      if (!open) throw new Error('map window did not open');
      return { clip: '#map-window' };
    },
  },
  {
    key: 'quest-marker-repeat',
    label: 'Repeatable work-order marker (the blue "!")',
    when: ['sim/quests/quest_marker_kind'],
    // The four marker surfaces derive from the one classifier, so the pairs
    // stage the classifier's INPUTS (questsDone history, the cadence window)
    // rather than styling anything: the nameplate + minimap read live sim
    // state, and the map variant opens the window over the same state. The
    // work order and its sibling attune quest are seeded done so the giver
    // offers ONLY the repeatable again (a live attune offer would win the
    // fold with the first-offer gold and hide the blue under test).
    variants: [
      { key: 'repeat-desktop', stage: 'repeat' },
      { key: 'cooldown-desktop', stage: 'cooldown' },
      { key: 'repeat-map-desktop', stage: 'repeat', map: true },
      { key: 'repeat-mobile', stage: 'repeat', mobile: true },
    ],
    async capture(page, variant) {
      // Dismiss the overlays that can outlive entry, the leaderboard target's
      // pre-shot sweep. No Escape: that OPENS the game menu over the frame.
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('.gpu-notice-dismiss')?.click();
      });
      await wait(300);
      const staged = await page.evaluate((shot) => {
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        if (!game || !sim || !player) return { ok: false, reason: 'offline world unavailable' };
        const QUEST = 'q_prof_workorder_forge';
        const ATTUNE = 'q_prof_attune_smith';
        let giver = null;
        for (const e of sim.entities?.values?.() ?? []) {
          if (e?.kind === 'npc' && e.templateId === 'forgemistress_darva') giver = e;
        }
        if (!giver?.pos) return { ok: false, reason: 'forgemistress_darva not in the roster' };
        // Face the giver: the camera looks along camYaw past the player, so
        // standing 4yd behind the NPC on that axis puts her plate mid-frame
        // (the player-tooltip target's placement, inverted for a fixed NPC).
        // A tighter camera than the 12yd default so the 24px marker glyph
        // reads at PR-thumbnail size.
        player.pos.x = giver.pos.x - Math.sin(game.input.camYaw) * 4;
        player.pos.z = giver.pos.z - Math.cos(game.input.camYaw) * 4;
        game.input.camDist = 7;
        sim.questsDone.add(ATTUNE);
        sim.questsDone.add(QUEST);
        if (shot.stage === 'cooldown') {
          const meta = sim.players?.get?.(player.id);
          if (!meta?.questCadence) return { ok: false, reason: 'quest cadence store unavailable' };
          meta.questCadence.set(QUEST, (sim.tickCount ?? 0) + 36000);
        }
        return { ok: true };
      }, variant);
      if (!staged.ok) throw new Error(`quest-marker staging failed: ${staged.reason}`);
      // The nameplate repaints on its own cadence; poll for the classified
      // marker instead of trusting a fixed wait. SHOT_BASELINE=1 is the
      // before/after protocol's BEFORE pass (base sources under the branch
      // harness), where the base tree legitimately shows gold or nothing, so
      // only the settle wait applies there.
      const expected = variant.stage === 'cooldown' ? 'cooldown' : 'repeat';
      // biome-ignore lint/suspicious/noUndeclaredEnvVars: Screenshot-only CLI input is not a Turbo task dependency.
      if (process.env.SHOT_BASELINE === '1') {
        await wait(1200);
      } else {
        let classified = false;
        for (let attempt = 0; attempt < 16 && !classified; attempt++) {
          await wait(250);
          classified = await page.evaluate((cls) => {
            const markers = Array.from(document.querySelectorAll('.np-marker'));
            return markers.some(
              (m) =>
                m.className === `np-marker ${cls}` &&
                m.textContent === '!' &&
                getComputedStyle(m).display !== 'none',
            );
          }, expected);
        }
        if (!classified) throw new Error(`no nameplate classified np-marker ${expected}`);
      }
      // The Ravenpost mail toast lands a few seconds into every offline
      // session and can straddle the capture; hide the banner slot for the
      // shot (state, not styling: the marker under test is elsewhere).
      await page.evaluate(() => {
        const banner = document.querySelector('#banner');
        if (banner) banner.style.display = 'none';
      });
      if (variant.map) {
        await page.evaluate(() => {
          const el = document.querySelector('#map-window');
          // Force hidden first so pollForSize cannot pass on a window already
          // up from an earlier target (the market recipe's precedent).
          if (el) el.style.display = 'none';
        });
        await page.evaluate(() => window.__game?.hud?.toggleMap?.());
        const open = await pollForSize(page, '#map-window');
        if (!open) throw new Error('map window did not open');
        // Zoom toward the player (the map opens centered on them) so the
        // giver's glyph color is legible in the clipped window.
        for (let i = 0; i < 3; i++) {
          await page.evaluate(() => document.querySelector('#map-zoom-in')?.click());
          await wait(250);
        }
        return { clip: '#map-window' };
      }
      return {};
    },
  },
  {
    key: 'crafting',
    label: 'Crafting window',
    when: [
      'ui/hud/professions/crafting_view',
      'ui/hud/professions/crafting_window',
      'sim/content/recipes',
      'sim/professions',
      'ui/hud/professions/profession_identity_card',
      'ui/hud/professions/profession_identity_view',
    ],
    // Desktop and mobile variants: the legibility rows (skill line,
    // difficulty label, station badge, combo reason) are actionable info and
    // must read on both form factors. The window shows one craft per tab, so
    // the difficulty ladder splits across two framings: four-states
    // stages a mid-skill unattuned character whose weaponcrafting tab shows
    // the gain ladder (commons two tiers below = minimal green, a known
    // rung-25 recipe = reduced yellow, a known rung-50 recipe = full orange),
    // and ceiling-state switches to the armorcrafting tab where the 75 row
    // sits above the pre-attunement ceiling (none, gray). The discount
    // variants stage the #1134 specialization scene: an armorcrafter at
    // skill 80 holding EXACTLY the discounted reagent amounts for the chain
    // vest (listed 4 copper / 9 flux, charged 3 / 7 at the 0.8 multiplier),
    // so the reagent line and the Craft gate show the discounted requirement.
    variants: [
      { key: 'desktop' },
      { key: 'mobile', mobile: true },
      { key: 'desktop-four-states', fourStates: true },
      { key: 'desktop-ceiling-state', fourStates: true, selectTab: 'armorcrafting' },
      { key: 'desktop-discount', discount: true, selectTab: 'armorcrafting' },
      { key: 'mobile-discount', discount: true, mobile: true, selectTab: 'armorcrafting' },
      // Issue #2375, the bag-freshness scene, and the one variant whose point
      // is WHEN the window repaints rather than how it looks: the default
      // grant leaves the minor healing potion at 2 of its 3 reagents, so the
      // window opens with that row disabled, and the missing silverleaf is
      // granted AFTERWARDS (the shopkeeper handing it over). The shot is taken
      // a slow band later. Before the fix the row is still disabled and the
      // reagent still reads 0/2; after it, the row is live.
      // Craft Cast System: the mid-cast scene, the PR's whole point: the
      // in-window strip (gold fill, recipe label in the bar, timer, batch
      // counter) as the SINGLE craft-cast progress surface. The desktop
      // framing shoots the FULL viewport so the suppressed overlay #castbar
      // is provably absent; mobile clips the window with its 40px controls.
      { key: 'desktop-mid-cast', midCast: true },
      { key: 'mobile-mid-cast', midCast: true, mobile: true },
      { key: 'desktop-bag-freshness', bagFreshness: true, selectTab: 'alchemy' },
      { key: 'mobile-bag-freshness', bagFreshness: true, mobile: true, selectTab: 'alchemy' },
      // Phase 22 (crafting identity table legibility): the identity card at
      // the top of the window, framed rather than scrolled past. The attuned
      // stub (the professions target's cap-legal Smith) is what lights the
      // per-row role/cap chips; the plain desktop variant above already
      // frames the unattuned collapse. The compact variant re-runs the
      // attuned framing at 1366x768 (DESIGN.md's supported compact target)
      // so the recipe pane's remaining height is the shot.
      // selectTab pins the tab deterministically: the woc_crafting_tab memory
      // is read at HUD boot, BEFORE the staging evaluate can clear it, so
      // without the explicit click these framings inherited whatever tab an
      // earlier variant left in the shared browser's localStorage (alchemy,
      // via the bag-freshness pair), and a solo re-shoot differed from a
      // full-run one.
      // Bank Storage Phase 04 (craft-from-vault): the arming sword ONE
      // wolf_fang short in the bags. The -before pair stages the identical
      // scene with an EMPTY vault, which renders byte-identically to the
      // pre-phase window (the null-vault byte-identity is test-pinned), so
      // the pair is an honest before/after without a second checkout: before
      // reads x1/2 disabled, after reads x2/2 with the "(draws 1 from your
      // vault)" suffix and a live Craft button.
      { key: 'desktop-vault-draw-before', vaultDraw: 'before', selectTab: 'weaponcrafting' },
      { key: 'desktop-vault-draw', vaultDraw: 'after', selectTab: 'weaponcrafting' },
      {
        key: 'mobile-vault-draw-before',
        vaultDraw: 'before',
        mobile: true,
        selectTab: 'weaponcrafting',
      },
      { key: 'mobile-vault-draw', vaultDraw: 'after', mobile: true, selectTab: 'weaponcrafting' },
      // Phase 04 QA: the place-blocked vault note. The after arm stands the
      // SAME one-fang-short scene (vault stocked) on the instance plane,
      // where craftVaultStock is null and the window states the reason in
      // words. The -before arm stages the shortfall in the open world with
      // an empty vault, which renders byte-identically to the pre-fix
      // blocked window (bare short row, no note; the null-default
      // byte-identity is test-pinned), so the pair is honest without a
      // second checkout.
      { key: 'desktop-vault-note-before', vaultNote: 'before', selectTab: 'weaponcrafting' },
      { key: 'desktop-vault-note', vaultNote: 'after', selectTab: 'weaponcrafting' },
      {
        key: 'mobile-vault-note-before',
        vaultNote: 'before',
        mobile: true,
        selectTab: 'weaponcrafting',
      },
      { key: 'mobile-vault-note', vaultNote: 'after', mobile: true, selectTab: 'weaponcrafting' },
      // The ordinary-grade note (the Bronze Hoe report): seven Vale Wheat in
      // the bags against recipe_bronze_hoe's Fine Vale Wheat bill. The row is
      // short (farm twins never substitute) and the note beside the 0/4 says
      // the plain wheat is what the player holds and why it does not count.
      // BEFORE is the same scene on the base checkout (no note).
      { key: 'desktop-ordinary-held', ordinaryHeld: true, selectTab: 'engineering' },
      { key: 'mobile-ordinary-held', ordinaryHeld: true, mobile: true, selectTab: 'engineering' },
      // The charm-bill retune (five Chime Shards to one): the two charm
      // recipes on the enchanting tab, with the FULL old bill in the bags
      // (five shards, fourteen essence, ten dust) so both arms read
      // craftable and the reagent line, not affordability, is the subject.
      { key: 'desktop-charm-bill', charmBill: true, selectTab: 'enchanting' },
      { key: 'mobile-charm-bill', charmBill: true, mobile: true, selectTab: 'enchanting' },
      { key: 'desktop-identity-attuned', identity: true, selectTab: 'alchemy' },
      { key: 'mobile-identity-attuned', identity: true, mobile: true, selectTab: 'alchemy' },
      {
        key: 'desktop-identity-compact',
        identity: true,
        selectTab: 'alchemy',
        async beforeLoad(page) {
          await page.setViewport({ width: 1366, height: 768 });
        },
      },
    ],
    // Grant a spread of reagents across a few professions so several recipes read
    // craftable, force-hide then toggle so the open is deterministic, and clip to
    // the window.
    async capture(page, variant) {
      await page.evaluate(
        (staging) => {
          document.querySelector('#gpu-notice')?.remove();
          const sim = window.__game?.sim;
          const ids = ['bone_fragments', 'linen_scrap', 'spider_leg'];
          for (const id of ids) {
            try {
              sim?.addItem(id, 10);
            } catch {}
          }
          if (staging.fourStates) {
            const meta = sim?.players?.get(sim.primaryId);
            if (meta) {
              meta.craftSkills = { ...meta.craftSkills, weaponcrafting: 60 };
              meta.knownRecipes.add('recipe_ironedge_longsword');
              meta.knownRecipes.add('recipe_thorium_warblade');
            }
          }
          if (staging.discount) {
            try {
              sim?.addItem('copper_ore', 3);
              sim?.addItem('smithing_flux', 7);
            } catch {}
            const meta = sim?.players?.get(sim.primaryId);
            if (meta) meta.craftSkills = { ...meta.craftSkills, armorcrafting: 80 };
          }
          if (staging.vaultDraw) {
            // Phase 04: one wolf_fang short in the bags; the after arm stocks
            // the vault so the shortfall becomes a stated vault draw. One try
            // per grant so a single bad id cannot silently starve the rest.
            for (const [id, n] of [
              ['wolf_fang', 1],
              ['bone_fragments', 4],
              ['smithing_flux', 6],
            ]) {
              try {
                sim?.addItem(id, n);
              } catch {}
            }
            const meta = sim?.players?.get(sim.primaryId);
            if (meta) {
              meta.knownRecipes.add('recipe_eastbrook_arming_sword');
              if (staging.vaultDraw === 'after') {
                meta.vault.upgrades = 1;
                meta.vault.stock = { wolf_fang: 4 };
              }
            }
          }
          if (staging.vaultNote) {
            // Phase 04 QA: the same one-wolf_fang-short bag state as the
            // vault-draw pair. The after arm ALSO stocks the vault (the
            // narrative point: the vault that satisfies this craft in town
            // cannot help here) and stands the body east of the dungeon
            // threshold, where vaultDrawBlocked's geometry backstop refuses:
            // the row reads short and the note renders. The before arm stays
            // in the open world with the vault untouched.
            for (const [id, n] of [
              ['wolf_fang', 1],
              ['bone_fragments', 4],
              ['smithing_flux', 6],
            ]) {
              try {
                sim?.addItem(id, n);
              } catch {}
            }
            const meta = sim?.players?.get(sim.primaryId);
            if (meta) meta.knownRecipes.add('recipe_eastbrook_arming_sword');
            if (staging.vaultNote === 'after' && meta) {
              meta.vault.upgrades = 1;
              meta.vault.stock = { wolf_fang: 4 };
              try {
                const p = sim?.entities?.get(sim.playerId);
                if (p) {
                  p.pos = { ...p.pos, x: 200000 };
                  p.prevPos = { ...p.pos };
                  sim.rebucket(p);
                }
              } catch {}
            }
          }
          if (staging.ordinaryHeld) {
            // The Bronze Hoe report: plain wheat and the quest hoe in the bags,
            // the tier-0 engineering recipe known, no fine wheat at all.
            for (const [id, n] of [
              ['vale_wheat', 7],
              ['garden_hoe', 1],
            ]) {
              try {
                sim?.addItem(id, n);
              } catch {}
            }
            const meta = sim?.players?.get(sim.primaryId);
            if (meta) meta.knownRecipes.add('recipe_bronze_hoe');
          }
          if (staging.charmBill) {
            for (const [id, n] of [
              ['arcane_shard', 5],
              ['arcane_essence', 14],
              ['arcane_dust', 10],
            ]) {
              try {
                sim?.addItem(id, n);
              } catch {}
            }
            const meta = sim?.players?.get(sim.primaryId);
            if (meta) {
              meta.craftSkills = { ...meta.craftSkills, enchanting: 30 };
              meta.knownRecipes.add('recipe_gatherers_cache');
              meta.knownRecipes.add('recipe_artisans_eye');
            }
          }
          if (staging.identity) {
            // The identity-card framings (phase 22): stub the IWorld read with
            // the professions target's cap-legal attuned Smith, so the card
            // renders the per-row role/cap chips (major, hobby, dormant
            // knowledge, near-tier) instead of the unattuned collapse.
            // Tab determinism lives in the variants' explicit selectTab, not
            // here: the woc_crafting_tab memory is read at HUD boot, before
            // this staging runs, and localStorage survives page.close() in
            // the one shared browser, so an earlier variant's click would
            // otherwise decide what these framings open on.
            const game = window.__game;
            if (game?.world) {
              Object.defineProperty(game.world, 'craftingIdentity', {
                value: {
                  version: 1,
                  synced: true,
                  craftSkills: {
                    weaponcrafting: 125,
                    armorcrafting: 87,
                    tailoring: 23,
                    leatherworking: 0,
                    cooking: 26,
                    alchemy: 4,
                    engineering: 51,
                    enchanting: 0,
                    jewelcrafting: 0,
                    inscription: 61,
                  },
                  activeArchetype: 'weaponcrafting',
                  pairedMajor: 'armorcrafting',
                  hobbyCraft: 'cooking',
                  attunedPairs: ['weaponcrafting+armorcrafting'],
                  switchCount: 1,
                  amendsProgress: 2,
                  amendsRequired: 8,
                  knownRecipes: [],
                },
                configurable: true,
              });
            }
          }
          const el = document.querySelector('#crafting-window');
          if (el) el.style.display = 'none';
          window.__game?.hud?.toggleCrafting?.();
        },
        {
          fourStates: Boolean(variant?.fourStates),
          discount: Boolean(variant?.discount),
          identity: Boolean(variant?.identity),
          // 'before' | 'after' | null (Phase 04): a string, not a boolean,
          // because the two arms stage the same scene with and without the
          // stocked vault.
          vaultDraw: variant?.vaultDraw ?? null,
          // 'before' | 'after' | null (Phase 04 QA): the place-blocked note
          // pair. NAMED HERE because this reduced object is the whole staging
          // contract: an unnamed variant flag is silently dropped (the
          // recorded first-capture gotcha).
          vaultNote: variant?.vaultNote ?? null,
          // The Bronze Hoe ordinary-grade note (named here for the same reason).
          ordinaryHeld: Boolean(variant?.ordinaryHeld),
          charmBill: Boolean(variant?.charmBill),
        },
      );
      // A first-open crafting window with several icon-bearing recipe rows takes
      // noticeably longer to lay out in headless swiftshader than the plain-list
      // bags/map windows do (getBoundingClientRect can report 0x0 for 2-4s), so
      // poll for a real size instead of guessing a fixed wait.
      const open = await pollForSize(page, '#crafting-window');
      if (open && (variant?.fourStates || variant?.discount || variant?.charmBill)) {
        // Staging mid-tier craft skills trips the once-ever first-tier
        // explainer modal over the window, on a drain-window delay rather
        // than synchronously; poll-dismiss it so the shot frames the recipe
        // pane, not the tutorial.
        for (let i = 0; i < 10; i++) {
          const dismissed = await page.evaluate(() => {
            const ok = document.querySelector('#profession-tutorial .cd-ok');
            if (ok) ok.click();
            return Boolean(ok);
          });
          if (dismissed) break;
          await wait(300);
        }
        await wait(200);
      }
      if (open && variant?.selectTab) {
        // The window shows one craft per tab; a variant that frames another
        // craft clicks its tab (the real control, not a state poke).
        await page.evaluate((craft) => {
          document.querySelector(`#crafting-window .crafting-tab[data-craft="${craft}"]`)?.click();
        }, variant.selectTab);
        await wait(300);
      }
      if (open && variant?.bagFreshness) {
        // The whole point of the scene: the bag changes while the window is
        // already open and the player never touches it. Grant the missing
        // reagent through the sim (the same mutation a vendor buy, a loot, or
        // a trade lands) and wait past the 500ms slow band, so the shot shows
        // what the window says a moment after the reagent arrived.
        await page.evaluate(() => {
          try {
            window.__game?.sim?.addItem('silverleaf_herb', 2);
          } catch {}
        });
        await wait(900);
      }
      if (open && variant?.midCast) {
        // Start a real batch through the REAL control: walk the tabs until a
        // row's Create All is enabled (the granted reagents feed several
        // crafts; the persisted-tab localStorage can point anywhere), click
        // it, then shoot mid-cast so the fill, timer, and batch counter are
        // live entity-field truth, never a staged style.
        await page.evaluate(() => {
          const win = document.querySelector('#crafting-window');
          if (!win) return;
          const enabledCreateAll = () =>
            [...win.querySelectorAll('.crafting-create-all-btn')].find((b) => !b.disabled);
          let btn = enabledCreateAll();
          if (!btn) {
            for (const tab of win.querySelectorAll('.crafting-tab')) {
              tab.click();
              btn = enabledCreateAll();
              if (btn) break;
            }
          }
          btn?.click();
        });
        // Field casts run 1.75s: 900ms in, the strip reads about half full.
        await wait(900);
      }
      if (open && variant?.identity && variant?.mobile) {
        // The stacked mobile card caps its height and scrolls internally
        // (hud.mobile.css), which leaves the skill rows below the fold; the
        // rows ARE the mobile subject (the unlabeled wrapped Cap defect and
        // its fix), so bring the list to the top of the card's own scroll.
        await page.evaluate(() => {
          document
            .querySelector('#crafting-window .profession-skill-list')
            ?.scrollIntoView({ block: 'start' });
        });
        await wait(300);
      }
      if (
        open &&
        !variant?.identity &&
        (variant?.mobile || variant?.fourStates || variant?.discount || variant?.bagFreshness)
      ) {
        // The identity card fills the top of the window (all of it on the short
        // landscape viewport); scroll the first recipe section into view so the
        // legibility rows, and for four-states the whole difficulty ladder
        // (weaponcrafting green/yellow/orange plus the armorcrafting gray 75
        // row), are the shot. The identity variants are the exception: the
        // card itself is their subject, so they keep the top framing.
        await page.evaluate(() => {
          document
            .querySelector('#crafting-window .vendor-section-title')
            ?.scrollIntoView({ block: 'start' });
        });
        await wait(300);
      }
      if (open && variant?.ordinaryHeld) {
        // The subject is the Bronze Hoe row (skill 0, listed below the six
        // default engineering rows): bring it to the top of the pane so the
        // reagent line with the note is the shot on both form factors.
        await page.evaluate(() => {
          const row = [...document.querySelectorAll('#crafting-window .crafting-recipe-item')].find(
            (el) => el.textContent?.includes('Bronze Hoe'),
          );
          row?.scrollIntoView({ block: 'start' });
        });
        await wait(300);
      }
      if (open && variant?.midCast && !variant?.mobile) {
        // Full viewport on purpose: the shot must also prove the overlay
        // #castbar stays hidden while the window owns the craft cast.
        return {};
      }
      return open ? { clip: '#crafting-window' } : {};
    },
  },
  {
    key: 'commission-board',
    label: 'Commission order board (issue #1298)',
    when: [
      'ui/hud/professions/commission_order_view',
      'ui/hud/professions/commission_order_window',
      'sim/professions/commission_order',
    ],
    // Stages one order per section: an open request the viewer posted
    // ("My Requests"), an order a second player accepted from the viewer
    // ("My Requests" showing Accepted), and an open-board order from a third
    // player the viewer could take ("Open Board"). The "open a new order"
    // form is always visible above the sections.
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      await page.evaluate(() => {
        document.querySelector('#gpu-notice')?.remove();
        const sim = window.__game?.sim;
        if (!sim) return;
        const pid = sim.primaryId;
        const meta = sim.players?.get(pid);
        if (meta) meta.knownRecipes.add('recipe_eastbrook_arming_sword');
        // A second, offline "player" the shot can show as the board's
        // requester (no server needed offline: addPlayer seats a bot-like
        // entity the sim otherwise ignores).
        let otherPid;
        try {
          otherPid = sim.addPlayer('warrior', 'Borin');
        } catch {}
        sim.openCommissionOrder?.('recipe_eastbrook_arming_sword', 'open', undefined, pid);
        if (otherPid !== undefined) {
          sim.openCommissionOrder?.('recipe_eastbrook_arming_sword', 'open', undefined, otherPid);
        }
        const el = document.querySelector('#commission-board-window');
        if (el) el.style.display = 'none';
        window.__game?.hud?.openCommissionBoard?.();
      });
      const open = await pollForSize(page, '#commission-board-window');
      return open ? { clip: '#commission-board-window' } : {};
    },
  },
  {
    key: 'gather-tool-tooltip',
    label: 'Bag tooltip: gathering implement kind/requirement/use/bonus lines (#2343)',
    when: ['ui/gather_tool_tooltip', 'professions/tools'],
    // Grant the implements, open bags, focus one cell: the new tooltip lines
    // (kind, required-to, use, speed or bite/reel/band bonuses) read in one
    // frame. Full-frame shot: the tooltip renders beside the bags window.
    variants: [
      { key: 'pick', hover: 'Iron Mining Pick' },
      { key: 'rod', hover: 'Ironreel Fishing Rod' },
    ],
    async capture(page, variant) {
      await page.evaluate(() => {
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        const sim = window.__game?.sim;
        try {
          sim?.addItem?.('iron_mining_pick', 1);
          sim?.addItem?.('ironreel_fishing_rod', 1);
        } catch {}
        const el = document.querySelector('#bags');
        if (el) el.style.display = 'none';
        window.__game?.hud?.toggleBags?.();
      });
      let open = await pollForSize(page, '#bags');
      if (!open) {
        await page.evaluate(() => window.__game?.hud?.toggleBags?.());
        open = await pollForSize(page, '#bags');
      }
      if (!open) return {};
      await page.evaluate((name) => {
        document.querySelector('.camera-prompt-confirm')?.click();
        const banner = document.querySelector('#banner');
        if (banner) banner.style.opacity = '0';
        // Real focus fires attachTooltip's focusin arm (keyboard-nav path), a
        // sturdier trigger than synthetic mouseenter under headless.
        const cell = Array.from(document.querySelectorAll('#bags button')).find((b) =>
          b.getAttribute('aria-label')?.includes(name),
        );
        cell?.scrollIntoView({ block: 'center' });
        cell?.focus();
      }, variant?.hover ?? 'Iron Mining Pick');
      await pollForSize(page, '#tooltip');
      await wait(300);
      return {};
    },
  },
  {
    key: 'gather-node-hover-tooltip',
    label: 'World hover: gather-node requirement and wield lines (#2343, R22)',
    when: [
      'ui/gather_node_tooltip_controller',
      'ui/hud/professions/gathering_view',
      'professions/gathering',
    ],
    // Teleport onto the starter ore vein and sweep the REAL mouse over it: the
    // hover tooltip only paints through the live pointermove raycast, so the
    // sweep proves the actual path. Toolless shows the red requires-a-pick
    // line; tooled shows it neutral; unwieldable is the R22 third state (a
    // COVERING tier-2 pick owned at mining 0), where the tooltip carries the
    // wield line naming the counter instead of the tool requirement.
    variants: [
      { key: 'toolless' },
      { key: 'tooled', tooled: true },
      { key: 'unwieldable', unwieldable: true },
    ],
    async capture(page, variant) {
      await page.evaluate((mode) => {
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        const banner = document.querySelector('#banner');
        if (banner) banner.style.opacity = '0';
        const sim = window.__game?.sim;
        try {
          // The vein sits inside the Copper Dig mob camp: silence the camp
          // FIRST (the test-suite despawnMobs idiom) or the level-1 subject
          // dies mid-hover, then teleport beside ore_eastbrook_1 at (-130,-77).
          for (const e of sim?.entities?.values?.() ?? []) {
            if (e.kind !== 'mob') continue;
            e.dead = true;
            e.hp = 0;
            e.aiState = 'dead';
            e.respawnTimer = 9999;
            e.corpseTimer = 9999;
            e.inCombat = false;
          }
          sim?.chat?.('/dev tp -130 -76');
          if (mode === 'tooled') sim?.addItem?.('copper_mining_pick', 1);
          // A tier-2 pick at mining 0: covering but unwieldable, the state
          // R22 added. The tooltip must show the wield line, not a downgrade.
          if (mode === 'unwieldable') sim?.addItem?.('iron_mining_pick', 1);
        } catch {}
      }, variant?.key ?? 'toolless');
      await wait(800); // let the teleport settle and the camera follow
      const vp = page.viewport() ?? { width: 1280, height: 720 };
      let shown = false;
      // The vein sits at the player's feet after the teleport, so sweep the
      // lower-center screen region; each stop outwaits the 120ms pick
      // throttle, and the x range stays off the right-edge icon column.
      outer: for (const dy of [60, 100, 140, 20, 180, -20]) {
        for (const dx of [0, -60, 60, -120, 120]) {
          await page.mouse.move(vp.width / 2 + dx, vp.height / 2 + dy);
          await wait(170);
          const visible = await page.evaluate(() => {
            const tip = document.getElementById('tooltip');
            return !!tip && getComputedStyle(tip).display !== 'none' && tip.offsetWidth > 0;
          });
          if (visible) {
            shown = true;
            break outer;
          }
        }
      }
      // No honest hover, no shot: never fake the tooltip into the DOM.
      if (!shown) throw new Error('node hover tooltip never appeared through the live raycast');
      if (variant?.unwieldable) {
        // The frame must carry what it claims: the R22 wield line (the
        // covering pick's counter, Mining 40), not the toolless line.
        const carries = await page.evaluate(() => {
          const text = document.getElementById('tooltip')?.textContent ?? '';
          return text.includes('You need Mining 40 to swing the pick already in your bags.');
        });
        if (!carries) throw new Error('unwieldable hover frame lacks the wield line');
      }
      await wait(200);
      return {};
    },
  },
  {
    key: 'masterwork-tooltip',
    label: 'Bag tooltip: masterwork seal, enchanted marker, makers mark',
    when: ['ui/item_instance_tooltip', 'ui/painter_host', 'ui/bank_view'],
    // Grant a signed masterwork copy, open bags, hover its slot: the tooltip's
    // per-copy lines (gold seal, green baked bonus stats, Crafted by) all read
    // in one frame. Full-frame shot: the tooltip renders beside the window and
    // the single-selector clip cannot union the two rects. The
    // gathered variant hovers a signed harvest material instead: the same
    // signer line reads Gathered by there (Crafted by on the base tree, the
    // honest before side).
    variants: [
      { key: 'crafted' },
      { key: 'gathered', gathered: true },
      // A commissioned copy bound to its recipient, so the gold
      // Maker's Bond line reads beside the maker's mark.
      { key: 'commission-bound', commission: true },
    ],
    async capture(page, variant) {
      await page.evaluate(
        (mode) => {
          document.querySelector('#gpu-notice')?.remove();
          document.querySelector('.camera-prompt-confirm')?.click();
          const game = window.__game;
          try {
            if (mode === 'gathered') {
              game?.sim?.addItemInstance('pristine_hide', { signer: 'Thorgar' });
            } else if (mode === 'commission') {
              // A commissioned (bindOnTrade) copy already bound to
              // its recipient; the tooltip composes the bound line with the
              // maker's mark.
              game?.sim?.addItemInstance('gravewyrm_gauntlets', {
                signer: 'Thorgar',
                bindOnTrade: true,
                boundTo: game?.sim?.playerId,
              });
            } else {
              // A dungeon-drop def the starter bag can never contain, so the
              // aria-label lookup below is unambiguous.
              game?.sim?.addItemInstance('gravewyrm_gauntlets', {
                signer: 'Thorgar',
                rolled: { masterwork: true, stats: { str: 2, sta: 1 } },
              });
            }
          } catch {}
          const el = document.querySelector('#bags');
          if (el) el.style.display = 'none';
          game?.hud?.toggleBags?.();
        },
        variant?.gathered ? 'gathered' : variant?.commission ? 'commission' : 'crafted',
      );
      // toggleBags tracks logical open state, so a shared page where an earlier
      // target left the bags logically open needs a second toggle to reopen.
      let open = await pollForSize(page, '#bags');
      if (!open) {
        await page.evaluate(() => window.__game?.hud?.toggleBags?.());
        open = await pollForSize(page, '#bags');
      }
      if (!open) return {};
      await page.evaluate((gathered) => {
        // The grant can pop a transient deed banner and the camera prompt on
        // the shared page; clear both so the tooltip is the frame's subject.
        document.querySelector('.camera-prompt-confirm')?.click();
        const banner = document.querySelector('#banner');
        if (banner) banner.style.opacity = '0';
        // Real focus fires attachTooltip's focusin arm (keyboard-nav path), a
        // sturdier trigger than synthetic mouseenter under headless.
        const name = gathered ? 'Pristine Hide' : 'Gravewyrm Gauntlets';
        const cell = Array.from(document.querySelectorAll('#bags button')).find((b) =>
          b.getAttribute('aria-label')?.includes(name),
        );
        cell?.scrollIntoView({ block: 'center' });
        cell?.focus();
      }, Boolean(variant?.gathered));
      await pollForSize(page, '#tooltip');
      await wait(300);
      return {};
    },
  },
  {
    key: 'weapon-type-tooltip',
    label: 'Item tooltip: weapon type on the slot line (Dagger / Polearm)',
    when: ['ui/weapon_type_label'],
    // Grant a spread of weapons, open bags, hover one: the new type label reads
    // on its own plain line above the slot line. The dagger variant is the
    // headline case (rogues need daggers, and it replaces the old standalone
    // "Dagger" sub-line); the polearm variant shows the added label.
    // Full-frame shot: the tooltip renders beside the bags window and a single
    // selector clip cannot union the two rects.
    variants: [
      { key: 'dagger', hover: 'Fang of Korzul' },
      { key: 'polearm', hover: 'Tidereaver Gaff' },
    ],
    async capture(page, variant) {
      await page.evaluate(() => {
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        const sim = window.__game?.sim;
        // A sword, a dagger, a staff, a wand and a polearm so several types read
        // in the bag; the hovered one carries the tooltip. Dungeon-drop ids the
        // starter bag can never contain, so the aria-label lookup is unambiguous.
        for (const id of [
          'worn_sword',
          'fang_of_korzul',
          'gnarled_staff',
          'drowned_tide_scepter',
          'tidereaver_gaff',
        ]) {
          try {
            sim?.addItem(id, 1);
          } catch {}
        }
        const el = document.querySelector('#bags');
        if (el) el.style.display = 'none';
        window.__game?.hud?.toggleBags?.();
      });
      let open = await pollForSize(page, '#bags');
      if (!open) {
        await page.evaluate(() => window.__game?.hud?.toggleBags?.());
        open = await pollForSize(page, '#bags');
      }
      if (!open) return {};
      await page.evaluate((name) => {
        document.querySelector('.camera-prompt-confirm')?.click();
        const banner = document.querySelector('#banner');
        if (banner) banner.style.opacity = '0';
        // Real focus fires attachTooltip's focusin arm (the keyboard-nav path), a
        // sturdier trigger than synthetic mouseenter under headless.
        const cell = Array.from(document.querySelectorAll('#bags button')).find((b) =>
          b.getAttribute('aria-label')?.includes(name),
        );
        cell?.scrollIntoView({ block: 'center' });
        cell?.focus();
      }, variant?.hover ?? 'Fang of Korzul');
      await pollForSize(page, '#tooltip');
      await wait(300);
      return {};
    },
  },
  {
    key: 'unbind-window',
    label: "Maker's Bond unbind window (station master service)",
    when: ['ui/hud/vendor/unbind', 'sim/professions/commission'],
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    // Grant a bound commissioned piece plus the fee, stand next to the forge
    // master (the walk-away proximity close needs the player within 8yd of
    // the NPC), and open the service window directly. The row lists the
    // DEF-quality fee off the sim's own unbindFeeFor, so the shot proves the
    // fee-before-confirm surface.
    async capture(page) {
      const staged = await page.evaluate(() => {
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        const game = window.__game;
        const sim = game?.sim;
        if (!game || !sim) return { ok: false, reason: 'offline world is unavailable' };
        try {
          sim.addItemInstance('eastbrook_arming_sword', {
            bindOnTrade: true,
            boundTo: sim.playerId,
            signer: 'Thorgar',
          });
        } catch {}
        const meta = sim.players?.get(sim.primaryId);
        if (meta) meta.copper = Math.max(meta.copper, 50000);
        let master = null;
        for (const e of sim.entities.values()) {
          if (e.templateId === 'forgemistress_darva') master = e;
        }
        if (!master) return { ok: false, reason: 'forge master not found' };
        const p = sim.player;
        p.pos.x = master.pos.x + 1.5;
        p.pos.z = master.pos.z;
        const el = document.querySelector('#unbind-window');
        if (el) el.style.display = 'none';
        game.hud?.openUnbind?.(master.id);
        return { ok: true };
      });
      if (!staged.ok) throw new Error(staged.reason);
      const open = await pollForSize(page, '#unbind-window');
      return open ? { clip: '#unbind-window' } : {};
    },
  },
  {
    key: 'market-window',
    label: 'World Market window (landscape multi-column listings)',
    when: ['ui/market_window', 'ui/market_view', 'ui/market_filters', 'sim/market'],
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    // Teleport onto the Merchant's stall (zone1, {0, 11.5}) so marketOpen's proximity
    // gate passes, then open the Browse tab directly. The Merchant always keeps some of
    // its own standing stock (market.ts), so the listing grid is never empty offline.
    async capture(page) {
      await page.evaluate(() => {
        const p = window.__game?.sim?.player;
        if (p?.pos) {
          p.pos.x = 0;
          p.pos.z = 11.5;
        }
        const el = document.querySelector('#market-window');
        if (el) el.style.display = 'none';
        const hud = window.__game?.hud;
        hud?.openMarket?.();
        // Market docks its Bags companion alongside (like vendor/bank; unlike
        // those, Market has no docking CSS pairing them side by side), and on
        // mobile both share the same edge-pinned sheet position, so Bags stacks
        // fully over Market. Hide the companion for this shot: the point of the
        // capture is the Market window's own multi-column relayout, not the
        // Bags pairing (a separate, pre-existing behavior this change does not
        // touch).
        const bags = document.querySelector('#bags');
        if (bags) bags.style.display = 'none';
      });
      const open = await pollForSize(page, '#market-window');
      return open ? { clip: '#market-window' } : {};
    },
  },
  {
    key: 'market-collapse-toggle',
    label: 'World Market Browse "lowest price only" toggle (issue 3103)',
    when: ['ui/market_window', 'sim/market', 'sim/market_query', 'sim/market_collapse'],
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    // Offline there is only one player, so four DIFFERENT sellers of the same item can
    // only be staged by seeding the book directly (the market-collect-ledger precedent),
    // not by driving four real marketList commands. Same seeded data on both commits: on
    // the base commit the toggle does not exist yet, so the shot is the full uncollapsed
    // list; on this branch the toggle exists, checking it collapses those four rows down
    // to the one cheapest, which is the contrast this pair is for.
    async capture(page) {
      await page.evaluate(() => {
        const sim = window.__game?.sim;
        const p = sim?.player;
        if (p?.pos) {
          p.pos.x = 0;
          p.pos.z = 11.5;
        }
        const book = sim?.market?.marketListings;
        if (book) {
          book.length = 0;
          book.push(
            {
              id: 1,
              sellerKey: 'Bramblefoot',
              sellerName: 'Bramblefoot',
              itemId: 'worn_sword',
              count: 1,
              price: 600,
              expiresAt: (sim?.time ?? 0) + 1000,
              house: false,
            },
            {
              id: 2,
              sellerKey: 'Rhaelin',
              sellerName: 'Rhaelin',
              itemId: 'worn_sword',
              count: 1,
              price: 400,
              expiresAt: (sim?.time ?? 0) + 1000,
              house: false,
            },
            {
              id: 3,
              sellerKey: 'Torvald',
              sellerName: 'Torvald',
              itemId: 'worn_sword',
              count: 1,
              price: 250,
              expiresAt: (sim?.time ?? 0) + 1000,
              house: false,
            },
            {
              id: 4,
              sellerKey: 'Mirelle',
              sellerName: 'Mirelle',
              itemId: 'worn_sword',
              count: 1,
              price: 100,
              expiresAt: (sim?.time ?? 0) + 1000,
              house: false,
            },
          );
        }
        const el = document.querySelector('#market-window');
        if (el) el.style.display = 'none';
        window.__game?.hud?.openMarket?.();
        const bags = document.querySelector('#bags');
        if (bags) bags.style.display = 'none';
      });
      if (!(await pollForSize(page, '#market-window'))) return {};
      // Present only on this branch; absent on the base commit, which leaves the
      // seeded four rows uncollapsed as the "before" half of the pair.
      await page.evaluate(() => {
        const box = document.querySelector('.mkt-collapse-checkbox');
        if (box instanceof HTMLInputElement) {
          box.checked = true;
          box.dispatchEvent(new Event('change'));
        }
      });
      await wait(300);
      return { clip: '#market-window' };
    },
  },
  {
    key: 'market-sweep',
    label: 'World Market Browse Market Sweep card (buy N units across sellers)',
    when: ['ui/market_sweep', 'sim/market_sweep', 'ui/market_window', 'sim/market'],
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    // Seed three other-seller ore stacks at different unit prices (the
    // market-collapse-toggle precedent: offline there is one player, so other
    // sellers can only be staged by writing the book), give the player the gold,
    // open Browse, then press the row's Sweep button and ask for 6 units. On the
    // base commit the Sweep button does not exist, so the shot is the plain
    // browse list; on this branch the card heads the list with the live quote.
    // Stands on the Merchant ENTITY rather than a remembered stall point: the
    // proximity gate closes the window a frame later when the point is stale.
    async capture(page) {
      await page.evaluate(() => {
        const sim = window.__game?.sim;
        const p = sim?.player;
        const merchant = [...(sim?.entities?.values?.() ?? [])].find(
          (e) => e.templateId === 'the_merchant',
        );
        if (p?.pos && merchant?.pos) {
          p.pos.x = merchant.pos.x;
          p.pos.z = merchant.pos.z;
          p.pos.y = merchant.pos.y;
        }
      });
      // The stall can sit in another zone than the spawn: let the streamed-in
      // world paint and the veil stay down before the window is opened over it.
      await awaitVeilSettled(page);
      await page.evaluate(() => {
        const sim = window.__game?.sim;
        const book = sim?.market?.marketListings;
        if (book) {
          book.length = 0;
          const rows = [
            ['Bramblefoot', 1, 9],
            ['Rhaelin', 5, 25],
            ['Torvald', 2, 12],
          ];
          rows.forEach(([name, count, price], i) => {
            book.push({
              id: i + 1,
              sellerKey: name,
              sellerName: name,
              itemId: 'copper_ore',
              count,
              price,
              expiresAt: (sim?.time ?? 0) + 1000,
              house: false,
            });
          });
        }
        const meta = sim?.players?.get?.(sim?.playerId);
        if (meta) meta.copper = 50000;
        const el = document.querySelector('#market-window');
        if (el) el.style.display = 'none';
        window.__game?.hud?.openMarket?.();
        const bags = document.querySelector('#bags');
        if (bags) bags.style.display = 'none';
      });
      if (!(await pollForSize(page, '#market-window'))) return {};
      // Present only on this branch.
      await page.evaluate(() => {
        const btn = document.querySelector('.mkt-sweep-btn');
        if (btn instanceof HTMLButtonElement) btn.click();
        const qty = document.querySelector('#mkt-sweep-qty');
        if (qty instanceof HTMLInputElement) {
          qty.value = '6';
          qty.dispatchEvent(new Event('input'));
          qty.blur();
        }
      });
      await awaitVeilSettled(page);
      await wait(600);
      return { clip: '#market-window' };
    },
  },
  {
    key: 'market-wanted-tab',
    label: 'World Market Wanted tab (buy orders and the not-on-the-market strip)',
    when: ['ui/market_orders', 'sim/market_orders'],
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    // Seed two other buyers' orders straight onto the board (the market-sweep
    // precedent: offline there is one player, so other buyers can only be staged by
    // writing the book), plus one of the viewer's own, hand the viewer some ore so a
    // Deliver button is live, then open the Wanted tab. On the base commit the tab
    // does not exist, so the shot falls back to the Browse tab: the contrast the
    // pair is for. The teleport reads the Merchant's LIVE position off the entity
    // table rather than a literal (the stall has moved before).
    async capture(page) {
      await page.evaluate(() => {
        const sim = window.__game?.sim;
        const p = sim?.player;
        let merchant = null;
        for (const e of sim?.entities?.values?.() ?? []) {
          if (e.kind === 'npc' && e.name === 'The Merchant') {
            merchant = e;
            break;
          }
        }
        if (p?.pos && merchant) {
          p.pos.x = merchant.pos.x + 1;
          p.pos.z = merchant.pos.z + 1;
          if (p.prevPos) {
            p.prevPos.x = p.pos.x;
            p.prevPos.z = p.pos.z;
          }
        }
        const now = sim?.time ?? 0;
        const meta = sim?.players?.get?.(sim?.playerId);
        if (meta) {
          meta.copper = 50000;
          meta.inventory?.push?.({ itemId: 'copper_ore', count: 4 });
        }
        const orders = sim?.market?.marketOrders;
        if (orders) {
          orders.length = 0;
          orders.push(
            {
              id: 1,
              buyerKey: 'Rhaelin',
              buyerName: 'Rhaelin',
              itemId: 'copper_ore',
              count: 10,
              unitPrice: 30,
              expiresAt: now + 1e6,
            },
            {
              id: 2,
              buyerKey: 'Torvald',
              buyerName: 'Torvald',
              itemId: 'raw_stillmere_salmon',
              count: 5,
              unitPrice: 45,
              expiresAt: now + 1e6,
            },
          );
          if (meta) {
            orders.push({
              id: 3,
              buyerKey: meta.name,
              buyerName: meta.name,
              itemId: 'goldleaf_herb',
              count: 3,
              unitPrice: 80,
              expiresAt: now + 1e6,
            });
          }
        }
        const el = document.querySelector('#market-window');
        if (el) el.style.display = 'none';
        window.__game?.hud?.openMarket?.();
        const bags = document.querySelector('#bags');
        if (bags) bags.style.display = 'none';
      });
      if (!(await pollForSize(page, '#market-window'))) return {};
      // Present only on this branch.
      await page.evaluate(() => {
        const tab = document.querySelector('[data-tab="orders"]');
        if (tab instanceof HTMLButtonElement) tab.click();
      });
      await awaitVeilSettled(page);
      await wait(600);
      return { clip: '#market-window' };
    },
  },
  {
    key: 'market-sell-price-ref',
    label: 'World Market Sell tab (current lowest listing price reference, issue 3043)',
    when: ['ui/market_window', 'ui/market_view', 'sim/market'],
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    // Grant a house-stocked food item (roasted_boar, seeded at 700c/5 = 140c/unit
    // by market.ts's standing stock, so the reference always has a real, non-zero
    // price to show), open the Sell tab, then stage the item through the REAL bag
    // click path (isMarketSell -> stageMarketSell), not a debug-hook shortcut:
    // bag rows carry a stable `bag:<itemId>:<ordinal>` focus key.
    async capture(page) {
      await page.evaluate(() => {
        const sim = window.__game?.sim;
        const p = sim?.player;
        if (p?.pos) {
          p.pos.x = 0;
          p.pos.z = 11.5;
        }
        sim?.addItem?.('roasted_boar', 5, p?.id);
        const el = document.querySelector('#market-window');
        if (el) el.style.display = 'none';
        window.__game?.hud?.openMarket?.();
      });
      if (!(await pollForSize(page, '#market-window'))) return {};
      const staged = await page.evaluate(() => {
        const tab = document.querySelector('#market-window [data-tab="sell"]');
        if (!tab) return false;
        tab.click();
        const row = document.querySelector('[data-focus-key^="bag:roasted_boar:"]');
        if (!row) return false;
        row.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        return true;
      });
      if (!staged) return {};
      await wait(300);
      return { clip: '#market-window' };
    },
  },
  {
    key: 'market-collect-ledger',
    label:
      'World Market Collect tab (proceeds + returned goods; the sale ledger moved to its own History tab)',
    when: ['ui/market_window', 'ui/market_view', 'sim/market'],
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    // Offline there is only one player and nobody can buy their own listing, so a real
    // sale cannot be driven from the client: seed the seller's collection directly (the
    // snapshots-fixture precedent) with proceeds, an itemized ledger, and one returned
    // stack, then open the Collect tab. On the BASE commit the ledger rendered inline
    // here, under the proceeds line; on this commit it moved to its own History tab
    // (see the market-history-ledger target below), so this pair contrasts the same
    // seeded state with and without the inline ledger.
    async capture(page) {
      await page.evaluate(() => {
        const sim = window.__game?.sim;
        const p = sim?.player;
        if (p?.pos) {
          p.pos.x = 0;
          p.pos.z = 11.5;
        }
        const meta = sim?.players?.get(p?.id);
        const key = String(meta?.characterId ?? meta?.entityId ?? p?.id);
        const sale = (itemId, count, price, buyerName) => ({
          itemId,
          count,
          price,
          proceeds: Math.floor(price * 0.95),
          buyerName,
        });
        sim?.market?.marketCollections?.set(key, {
          copper: 950 + 2850 + 1140,
          items: [{ itemId: 'bone_fragments', count: 3 }],
          sales: {
            entries: [
              sale('wolf_fang', 1, 1000, 'Rhaelin'),
              sale('greyjaw_pelt_cloak', 1, 3000, 'Torvald'),
              sale('roasted_boar', 4, 1200, 'Mirelle'),
            ],
            omitted: 0,
          },
        });
        const el = document.querySelector('#market-window');
        if (el) el.style.display = 'none';
        window.__game?.hud?.openMarket?.();
        const bags = document.querySelector('#bags');
        if (bags) bags.style.display = 'none';
      });
      if (!(await pollForSize(page, '#market-window'))) return {};
      const opened = await page.evaluate(() => {
        const tab = document.querySelector('#market-window [data-tab="collect"]');
        if (!tab) return false;
        tab.click();
        return true;
      });
      if (!opened) return {};
      await wait(300);
      return { clip: '#market-window' };
    },
  },
  {
    key: 'market-history-ledger',
    label: 'World Market History tab (the itemized sale ledger, split out of Collect)',
    when: ['ui/market_window', 'ui/market_view', 'sim/market'],
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    // Same seeded seller collection as market-collect-ledger above (the sale ledger
    // ridden by a NEW tab this commit adds), but opens the History tab instead of
    // Collect. On the BASE commit there is no History tab (data-tab="history" matches
    // nothing), so this pair has no "before": it exists to document the new surface.
    async capture(page) {
      await page.evaluate(() => {
        const sim = window.__game?.sim;
        const p = sim?.player;
        if (p?.pos) {
          p.pos.x = 0;
          p.pos.z = 11.5;
        }
        const meta = sim?.players?.get(p?.id);
        const key = String(meta?.characterId ?? meta?.entityId ?? p?.id);
        const sale = (itemId, count, price, buyerName) => ({
          itemId,
          count,
          price,
          proceeds: Math.floor(price * 0.95),
          buyerName,
        });
        sim?.market?.marketCollections?.set(key, {
          copper: 950 + 2850 + 1140,
          items: [{ itemId: 'bone_fragments', count: 3 }],
          sales: {
            entries: [
              sale('wolf_fang', 1, 1000, 'Rhaelin'),
              sale('greyjaw_pelt_cloak', 1, 3000, 'Torvald'),
              sale('roasted_boar', 4, 1200, 'Mirelle'),
            ],
            omitted: 0,
          },
        });
        const el = document.querySelector('#market-window');
        if (el) el.style.display = 'none';
        window.__game?.hud?.openMarket?.();
        const bags = document.querySelector('#bags');
        if (bags) bags.style.display = 'none';
      });
      if (!(await pollForSize(page, '#market-window'))) return {};
      const opened = await page.evaluate(() => {
        const tab = document.querySelector('#market-window [data-tab="history"]');
        if (!tab) return false;
        tab.click();
        return true;
      });
      if (!opened) return {};
      await wait(300);
      return { clip: '#market-window' };
    },
  },
  {
    key: 'market-buy-confirm',
    label: 'World Market buy confirmation prompt (Browse tab, Buy pressed)',
    when: ['ui/market_window', 'ui/market_buy_confirm_core'],
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    // Clips the whole HUD rather than #confirm-dialog: on the BASE commit the Buy click
    // buys outright and no dialog exists, so a dialog-only clip would capture nothing at
    // all and leave the pair with no "before" to contrast. The HUD frame shows both
    // states honestly (market alone, versus market with the prompt over it).
    async capture(page) {
      if (!(await openMarketBrowse(page))) return {};
      const pressed = await page.evaluate(() => {
        // The first row offering Buy (rows the viewer owns read Reclaim and carry the
        // .cancel modifier); the Merchant's standing stock guarantees at least one.
        const btn = [...document.querySelectorAll('.mkt-row .mkt-btn')].find(
          (el) => !el.classList.contains('cancel'),
        );
        if (!btn) return false;
        btn.click();
        return true;
      });
      if (!pressed) return {};
      await wait(400);
      return { clip: '#ui' };
    },
  },
  {
    key: 'market-armor-filters',
    label: 'World Market armor filters (responsive search and filter grid)',
    when: ['ui/market_window', 'ui/market_view', 'ui/market_filters'],
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page, shot) {
      if (!(await openMarketBrowse(page))) return {};
      const selected = await page.evaluate(() => {
        const option = document.querySelector(
          '[data-market-filter-menu="itemType"] [data-market-filter-option="armor"]',
        );
        if (!(option instanceof HTMLElement)) return false;
        option.click();
        document.activeElement instanceof HTMLElement && document.activeElement.blur();
        return true;
      });
      if (!selected) return {};
      await wait(250);
      if (shot?.mobile) {
        await page.evaluate(() => {
          const market = document.querySelector('#market-window');
          if (market) market.scrollTop = 150;
        });
      }
      return { clip: '#market-window' };
    },
  },
  // The market-window target above shoots the browse grid with every dropdown CLOSED, so
  // it is blind to the filter vocabulary itself. These two open the menus. Keyed on the
  // shared query module (which holds the option lists) plus the view core (which decides
  // WHICH menus a type raises), and deliberately NOT on ui/market_window, so an unrelated
  // painter layout change does not drag them along.
  {
    key: 'market-type-filter-list',
    label: 'World Market item-type filter list (open)',
    when: ['sim/market_query', 'ui/market_view'],
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      if (!(await openMarketBrowse(page))) return {};
      const opened = await page.evaluate(() => {
        const menu = document.querySelector('[data-market-filter-menu="itemType"]');
        const btn = menu?.querySelector('.mkt-select-btn');
        if (!btn) return false;
        btn.click();
        return true;
      });
      if (!opened) return {};
      await wait(250);
      return { clip: '#market-window' };
    },
  },
  {
    key: 'market-sort-filter-list',
    label: 'World Market sort control (name / price ascending, open)',
    // Same keying as market-type-filter-list above: the shared query module (which
    // now carries the sort axis, issue #3102) plus the view core, not ui/market_window,
    // so an unrelated painter layout change does not drag this along.
    when: ['sim/market_query', 'ui/market_view'],
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      if (!(await openMarketBrowse(page))) return {};
      const opened = await page.evaluate(() => {
        const menu = document.querySelector('[data-market-filter-menu="sort"]');
        const btn = menu?.querySelector('.mkt-select-btn');
        if (!btn) return false;
        btn.click();
        return true;
      });
      if (!opened) return {};
      await wait(250);
      return { clip: '#market-window' };
    },
  },
  {
    key: 'market-bag-size-filter',
    label: 'World Market bag capacity filter (Bags selected, sizes open)',
    when: ['sim/market_query', 'ui/market_view'],
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      // Skip rather than clip a selector that never appeared, matching the sibling
      // market-window target: a shot of the whole page is worse than no shot.
      if (!(await openMarketBrowse(page))) return {};
      // On the BASE commit there is no 'bag' option, so this is a no-op and the shot
      // is the plain browse tab: exactly the "before" this change is contrasted with.
      await page.evaluate(() => {
        document
          .querySelector('[data-market-filter-menu="itemType"] [data-market-filter-option="bag"]')
          ?.click();
      });
      await wait(250);
      await page.evaluate(() => {
        const menu = document.querySelector('[data-market-filter-menu="subtype"]');
        menu?.querySelector('.mkt-select-btn')?.click();
      });
      await wait(250);
      return { clip: '#market-window' };
    },
  },
  {
    key: 'market-collect-indicator',
    label: 'World Market collect indicator (minimap rim badge)',
    // Keyed on the feature's own test path (the tank-defensive-cds pattern), so a
    // broad ui/hud.ts or styles diff does not drag this focused shot along.
    when: ['tests/market_collect_indicator.test.ts'],
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    // Credit the primary player's market collection directly (TS-private fields
    // are plain properties at runtime), so the always-on badge lights without
    // staging a full sale; the slow HUD band repaints it within a beat. Desktop
    // clips to the minimap cluster; mobile keeps the full frame because the
    // badge row sits left of (outside) #minimap-wrap's box.
    async capture(page, shot) {
      await page.evaluate(() => {
        const sim = window.__game?.sim;
        if (!sim) return;
        sim.market.marketCollections.set(String(sim.playerId), {
          copper: 9500,
          items: [{ itemId: 'wolf_fang', count: 1 }],
        });
      });
      const lit = await pollForSize(page, '#market-indicator');
      if (!lit) throw new Error('#market-indicator did not light');
      return shot?.mobile ? {} : { clip: '#minimap-wrap' };
    },
  },
  {
    key: 'card-duel',
    label: 'Card Duel window (Card Master)',
    when: [
      'ui/card_duel',
      'sim/social/card_duel',
      'sim/content/card_master',
      'sim/minigames/card_hand',
    ],
    // Teleport next to the Card Master (Eastbrook zone1, {13, 2}) so joinCardDuelQueue's
    // range gate passes, then open the Card Duel window directly (idle state: this target
    // only covers the bring-up the diff implies; queued/in-match/complete states are
    // fixture-driven separately for the PR screenshot set, see docs/screenshots/card-duel).
    async capture(page) {
      await page.evaluate(() => {
        const p = window.__game?.sim?.player;
        if (p?.pos) {
          p.pos.x = 13;
          p.pos.z = 2;
        }
        const el = document.querySelector('#card-duel-window');
        if (el) el.style.display = 'none';
        window.__game?.hud?.toggleCardDuel?.();
      });
      const open = await pollForSize(page, '#card-duel-window');
      return open ? { clip: '#card-duel-window' } : {};
    },
  },
  {
    key: 'meters-interaction',
    label: 'Meters: tab right-click menu, moving a panel, and resizing one',
    // Two scenes are the menu, but the other three are move and resize, which
    // live in the frame controller and its geometry core (`ui/meters_frame`
    // matches both). Gating on the menu modules alone would let a frame-only
    // change ship without reshooting the drags it changed.
    when: ['ui/meters_menu', 'ui/simple_context_menu', 'ui/meters_frame'],
    variants: [
      { key: 'menu-separate', charClass: 'warlock', charName: 'Nyxaris', scene: 'separate' },
      { key: 'menu-regroup', charClass: 'warlock', charName: 'Nyxaris', scene: 'regroup' },
      { key: 'move', charClass: 'warlock', charName: 'Nyxaris', scene: 'move' },
      { key: 'resize-small', charClass: 'warlock', charName: 'Nyxaris', scene: 'resizeSmall' },
      { key: 'resize-large', charClass: 'warlock', charName: 'Nyxaris', scene: 'resizeLarge' },
    ],
    // One scene per thing being shown: the two menu states, a panel moved off
    // its HUD anchor, and the same panel at two sizes. Every gesture is a REAL
    // pointer drag or a REAL right-click, so each shot proves the shipped
    // interaction rather than a style write.
    async capture(page, variant) {
      await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        if (!sim || !player) return;
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        let mobId = null;
        for (const e of sim.entities.values()) {
          if (e.kind === 'mob' && e.ownerId == null && !e.dead) {
            mobId = e.id;
            break;
          }
        }
        const meters = game?.hud?.meters;
        if (meters === undefined || mobId === null) return;
        // Variants share one browser, so a previous scene's saved boxes and
        // popped-out set would leak in. Normalize to the stock layout first.
        meters.dock?.('heal');
        meters.dock?.('threat');
        meters.resetFrames?.();
        const hit = (amount, ability) =>
          meters.onEvent({
            type: 'damage',
            sourceId: player.id,
            targetId: mobId,
            amount,
            crit: false,
            school: 'physical',
            ability,
            kind: 'hit',
          });
        hit(1840, 'Shadow Bolt');
        hit(910, 'Corruption');
        hit(470, 'Immolate');
        const el = document.querySelector('#meters-window');
        if (el) el.style.display = 'none';
        game?.hud?.toggleMeters?.();
        const banner = document.querySelector('#banner');
        if (banner) banner.style.opacity = '0';
      });
      const open = await pollForSize(page, '#meters-window');
      if (!open) return {};
      await wait(1000);

      const titleDrag = async (selector, dx, dy) => {
        const at = await page.evaluate((sel) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        }, selector);
        if (!at) return;
        await page.mouse.move(at.x, at.y);
        await page.mouse.down();
        await page.mouse.move(at.x + dx, at.y + dy, { steps: 14 });
        await page.mouse.up();
        await wait(200);
      };
      const gripDrag = async (selector, dx, dy) => {
        const at = await page.evaluate((sel) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { x: r.right - 6, y: r.bottom - 6 };
        }, selector);
        if (!at) return;
        await page.mouse.move(at.x, at.y);
        await page.mouse.down();
        await page.mouse.move(at.x + dx, at.y + dy, { steps: 12 });
        await page.mouse.up();
        await wait(200);
      };
      const rightClickTab = async (tab) => {
        const at = await page.evaluate((name) => {
          const el = document.querySelector(`#meters-window .mt-tab[data-tab="${name}"]`);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        }, tab);
        if (!at) return;
        await page.mouse.click(at.x, at.y, { button: 'right' });
        await wait(400);
      };

      if (variant.scene === 'separate') {
        // Move the window up first so the menu opens over the world, not off
        // the bottom edge, then right-click the still-docked Threat tab.
        await titleDrag('#meters-window .mt-view', -120, -300);
        await rightClickTab('threat');
      } else if (variant.scene === 'regroup') {
        await titleDrag('#meters-window .mt-view', -120, -300);
        await page.evaluate(() => window.__game?.hud?.meters?.popOut?.('threat'));
        await wait(500);
        await rightClickTab('threat');
      } else if (variant.scene === 'move') {
        // Straight across the screen: the panel's home is the bottom-right HUD
        // stack, so landing upper-left is unambiguous.
        await titleDrag('#meters-window .mt-view', -820, -520);
      } else if (variant.scene === 'resizeSmall') {
        await titleDrag('#meters-window .mt-view', -520, -360);
        await gripDrag('#meters-window', -70, -40);
      } else if (variant.scene === 'resizeLarge') {
        await titleDrag('#meters-window .mt-view', -520, -360);
        await gripDrag('#meters-window', 240, 230);
      }
      await wait(500);
      return {};
    },
  },
  {
    key: 'meters-absorb-credit',
    label: 'Healing meter: absorbed damage credited to the shielder as healing',
    when: ['combat/absorb_credit', 'ui/meters.ts'],
    variants: [
      { key: 'desktop', charClass: 'mage', charName: 'Aeliss', beforeLoad: seedLowGraphicsPreset },
      {
        key: 'mobile',
        mobile: true,
        charClass: 'mage',
        charName: 'Aeliss',
        beforeLoad: seedLowGraphicsPreset,
      },
    ],
    // Drives the REAL sim pipeline, never a synthetic meter event: a Temporal
    // Aegis shield goes on the mage through Sim.applyAura, then hits land
    // through ctx.dealDamage, so the meter only shows what the shipped absorb
    // emit actually produced. A direct heal rides along so the Healing tab has
    // a row in the BEFORE shot too, which makes the missing shield line the
    // visible difference.
    async capture(page, variant) {
      await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        if (!sim || !player) return;
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        const meters = game?.hud?.meters;
        if (meters === undefined) return;
        meters.dock?.('heal');
        meters.dock?.('threat');
        meters.resetFrames?.();
        sim.applyAura(player, {
          id: 'temporal_aegis',
          name: 'Temporal Aegis',
          kind: 'absorb',
          remaining: 15,
          duration: 15,
          value: 900,
          sourceId: player.id,
          school: 'arcane',
        });
        sim.ctx.applyHeal(player, player, 260, 'Temporal Mend', null, false);
        player.hp = Math.max(1, player.hp - 40);
        for (const amount of [310, 275, 240]) {
          sim.ctx.dealDamage(null, player, amount, false, 'physical', 'Bite', 'hit');
        }
        const el = document.querySelector('#meters-window');
        if (el) el.style.display = 'none';
      });
      // Let the drained events reach the meter through the normal frame path.
      await wait(600);
      await openHubMetersWindow(page, variant);
      await wait(400);
      const tab = await page.$('#meters-window .mt-tab[data-tab="heal"]');
      if (tab) await clickOrTap(page, variant, '#meters-window .mt-tab[data-tab="heal"]');
      await wait(700);
      await page.evaluate(() => {
        const banner = document.querySelector('#banner');
        if (banner) banner.style.opacity = '0';
      });
      // A REAL hover on the healer's row opens the per-ability breakdown, where
      // the shield appears under its own name. The clip is the union of the
      // window and the shared #tooltip box so both land in one frame.
      const row = await page.evaluate(() => {
        const el = document.querySelector('#meters-window .mt-row');
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
      if (row) {
        await page.mouse.move(row.x, row.y);
        await wait(500);
      }
      const rect = await page.evaluate(() => {
        const boxes = ['#meters-window', '#tooltip']
          .map((sel) => document.querySelector(sel))
          .filter((el) => el && el.getBoundingClientRect().width > 0)
          .map((el) => el.getBoundingClientRect());
        if (boxes.length === 0) return null;
        const x0 = Math.min(...boxes.map((b) => b.left)) - 8;
        const y0 = Math.min(...boxes.map((b) => b.top)) - 8;
        const x1 = Math.max(...boxes.map((b) => b.right)) + 8;
        const y1 = Math.max(...boxes.map((b) => b.bottom)) + 8;
        return { x: Math.max(0, x0), y: Math.max(0, y0), width: x1 - x0, height: y1 - y0 };
      });
      return { clip: rect ?? '#meters-window' };
    },
  },
  {
    key: 'meters-detached',
    label: 'Damage meters: Threat and Healing popped out into their own movable windows',
    when: ['ui/meters_frame', 'ui/meters_rows', 'meters_frame_core'],
    variants: [{ key: 'desktop', charClass: 'warlock', charName: 'Nyxaris' }],
    // Feed a spread of combat through the real Meters.onEvent path, pop both
    // detachable meters out, then place the three panels apart so the shot shows
    // what the feature is for: three independently positioned meter windows.
    async capture(page) {
      await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        if (!sim || !player) return;
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        let mobId = null;
        for (const e of sim.entities.values()) {
          if (e.kind === 'mob' && e.ownerId == null && !e.dead) {
            mobId = e.id;
            break;
          }
        }
        const meters = game?.hud?.meters;
        if (meters === undefined || mobId === null) return;
        const hit = (sourceId, amount, ability) =>
          meters.onEvent({
            type: 'damage',
            sourceId,
            targetId: mobId,
            amount,
            crit: false,
            school: 'physical',
            ability,
            kind: 'hit',
          });
        hit(player.id, 1840, 'Shadow Bolt');
        hit(player.id, 910, 'Corruption');
        hit(player.id, 470, 'Immolate');
        meters.onEvent({
          type: 'heal2',
          sourceId: player.id,
          targetId: player.id,
          amount: 620,
          crit: false,
          ability: 'Drain Life',
        });
        const el = document.querySelector('#meters-window');
        if (el) el.style.display = 'none';
        game?.hud?.toggleMeters?.();
        meters.popOut?.('heal');
        meters.popOut?.('threat');
      });
      const open = await pollForSize(page, '#meters-window');
      if (!open) return {};
      await wait(1200);
      await page.evaluate(() => {
        const banner = document.querySelector('#banner');
        if (banner) banner.style.opacity = '0';
      });

      // Move each panel with a REAL pointer drag on its title bar and a REAL
      // drag on its corner grip, so the shot proves the shipped gesture rather
      // than a style write the feature does not actually perform.
      const dragFrom = async (selector, dx, dy) => {
        const at = await page.evaluate((sel) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        }, selector);
        if (!at) return;
        await page.mouse.move(at.x, at.y);
        await page.mouse.down();
        await page.mouse.move(at.x + dx, at.y + dy, { steps: 12 });
        await page.mouse.up();
        await wait(150);
      };
      const grip = async (id, dx, dy) => {
        const at = await page.evaluate((sel) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { x: r.right - 6, y: r.bottom - 6 };
        }, id);
        if (!at) return;
        await page.mouse.move(at.x, at.y);
        await page.mouse.down();
        await page.mouse.move(at.x + dx, at.y + dy, { steps: 10 });
        await page.mouse.up();
        await wait(150);
      };

      await dragFrom('#threat-window .panel-title', -300, -300);
      await grip('#threat-window', 70, 90);
      await dragFrom('#heal-window .panel-title', -620, -260);
      await grip('#heal-window', 70, 90);
      await dragFrom('#meters-window .panel-title', -40, -120);
      await grip('#meters-window', 70, 90);
      await wait(600);
      return {};
    },
  },
  {
    key: 'threat-meter',
    label: 'Threat tab: per-entity hate bars, the aggro marker, and the damage fallback',
    // The threat tab reads its bars from the row model and its SUBJECT from the
    // live-resolution core, so a change to either reshoots this. `ui/meters.ts`
    // is matched by the bare `ui/meters` prefix the other meters targets avoid,
    // which is deliberate: the subtitle and the row labels are painted there.
    when: ['ui/meters.ts', 'ui/meters_rows_view', 'ui/threat_subject_core'],
    variants: [
      { key: 'live', charClass: 'warlock', charName: 'Nyxaris', scene: 'live' },
      { key: 'fallback', charClass: 'warlock', charName: 'Nyxaris', scene: 'fallback' },
      { key: 'frozen', charClass: 'warlock', charName: 'Nyxaris', scene: 'frozen' },
    ],
    // A warlock with a real summoned Emberkin, because the pet is the whole
    // point: its hate is its own hate-table entry and the mob is swinging at it.
    // The hate values are written onto the real mob entity and the damage rides
    // the real Meters.onEvent path, so the panel resolves everything itself.
    async capture(page, variant) {
      await page.evaluate((scene) => {
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        if (!sim || !player) return;
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        let mob = null;
        for (const e of sim.entities.values()) {
          if (e.kind === 'mob' && e.ownerId == null && !e.dead) {
            mob = e;
            break;
          }
        }
        if (!mob) return;
        sim.summonPet?.(player, 'emberkin');
        let pet = null;
        for (const e of sim.entities.values()) {
          if (e.kind === 'mob' && e.ownerId === player.id && !e.dead) {
            pet = e;
            break;
          }
        }
        const meters = game?.hud?.meters;
        if (!meters) return;
        meters.dock?.('heal');
        meters.dock?.('threat');
        meters.resetFrames?.();
        // A world mob can carry incidental hate from something offscreen
        // before this scene ever touches it; start every scene from a known
        // empty table so none of them freeze on a snapshot the scene itself
        // never intended.
        mob.threat.clear();
        const hit = (sourceId, amount, ability) =>
          meters.onEvent({
            type: 'damage',
            sourceId,
            targetId: mob.id,
            amount,
            crit: false,
            school: 'shadow',
            ability,
            kind: 'hit',
          });

        if (scene === 'frozen') {
          // Seed the real hate table BEFORE the hits land: the panel's own
          // freeze latch only ever reads mob.threat live, through
          // Meters.onEvent, so it needs real numbers on the table while at
          // least one hit is processed to have anything to freeze once the
          // mob dies below.
          mob.threat.set(player.id, 3200);
          if (pet) mob.threat.set(pet.id, 4100);
        }
        hit(player.id, 2400, 'Shadow Bolt');
        hit(player.id, 800, 'Corruption');
        if (pet) hit(pet.id, 2600, 'Ashbolt');

        if (scene !== 'frozen') {
          // The hate table the mob really compares: the Emberkin is ahead of
          // its owner and is the one the mob is swinging at.
          mob.threat.clear();
          mob.threat.set(player.id, 3200);
          if (pet) mob.threat.set(pet.id, 4100);
        }
        mob.aggroTargetId = pet ? pet.id : player.id;

        if (scene === 'fallback') {
          // Nothing live left, and no live table was ever seen: the tab has
          // only the latched mob's damage to show, and must say so rather
          // than pass it off as hate.
          mob.dead = true;
          mob.threat.clear();
        } else if (scene === 'frozen') {
          // The kill: the server clears the hate table before the client
          // ever reads it again, exactly like the real death sequence. The
          // tab must keep the fight's real numbers on screen, not
          // recalculate down to the raw damage that landed the killing blow.
          mob.dead = true;
          mob.threat.clear();
        }
        const el = document.querySelector('#meters-window');
        if (el) el.style.display = 'none';
        game?.hud?.toggleMeters?.();
        const banner = document.querySelector('#banner');
        if (banner) banner.style.opacity = '0';
      }, variant.scene);
      const open = await pollForSize(page, '#meters-window');
      if (!open) return {};
      await wait(600);
      await page.evaluate(() => {
        const el = document.querySelector('#meters-window .mt-tab[data-tab="threat"]');
        if (el) el.click();
      });
      await wait(800);
      return { clip: '#meters-window' };
    },
  },
  {
    key: 'meters-hot-cooldown-reset',
    label:
      "Damage meters: the Current segment resets between pulls instead of being held open by a healer's lingering HoT",
    // The encounter-close clock lives in MeterData.onEvent/update (ui/meters.ts): a
    // HoT's periodic tick must not keep refreshing it, or a second pull silently
    // merges into the first's totals. Drives MeterData directly with synthetic
    // timestamps (the same deterministic-injection approach the threat-meter
    // target above uses) instead of waiting out the real 5s+ window: this is a
    // TIMING bug, so the same script run against the base commit and this
    // branch is what actually shows the fix, per the before/after protocol.
    when: ['ui/meters.ts'],
    variants: [{ key: 'desktop', charClass: 'warrior', charName: 'Rurik' }],
    async capture(page) {
      await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        if (!sim || !player) return;
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        let mob = null;
        for (const e of sim.entities.values()) {
          if (e.kind === 'mob' && e.ownerId == null && !e.dead) {
            mob = e;
            break;
          }
        }
        const meters = game?.hud?.meters;
        if (!meters || !mob) return;
        meters.resetFrames?.();
        const world = sim;
        const party = new Set([player.id]);
        const dmg = (amount, ability, t) =>
          meters.data.onEvent(
            {
              type: 'damage',
              sourceId: player.id,
              targetId: mob.id,
              amount,
              crit: false,
              school: 'physical',
              ability,
              kind: 'hit',
            },
            world,
            party,
            t,
          );
        const hotTick = (t) =>
          meters.data.onEvent(
            {
              type: 'heal2',
              sourceId: player.id,
              targetId: player.id,
              amount: 60,
              crit: false,
              ability: 'Renew',
              hot: true,
            },
            world,
            party,
            t,
          );
        // Pull 1: the kill.
        dmg(240, 'Mortal Strike', 1000);
        mob.dead = true;
        for (const e of sim.entities.values()) {
          if (e.kind === 'mob' && e.aggroTargetId === player.id) e.aggroTargetId = null;
        }
        // The healer keeps a Renew rolling on the tank well past the kill.
        hotTick(3000);
        hotTick(5000);
        // 5s past the LAST REAL activity (the kill at 1000): the segment must
        // already be closed here, regardless of the ticks at 3000/5000.
        meters.data.update(world, party, 6001);
        // Pull 2 starts, well after the close.
        mob.dead = false;
        mob.aggroTargetId = player.id;
        dmg(95, 'Whirlwind', 10_000);
        meters.data.update(world, party, 10_001);
        meters.render(true);
        const el = document.querySelector('#meters-window');
        if (el) el.style.display = 'none';
        game?.hud?.toggleMeters?.();
        const banner = document.querySelector('#banner');
        if (banner) banner.style.opacity = '0';
      });
      const open = await pollForSize(page, '#meters-window');
      if (!open) return {};
      await wait(600);
      return { clip: '#meters-window' };
    },
  },
  {
    key: 'meters-pvp',
    label: 'Damage meters: damage dealt to a player (duel) shows on the Damage tab',
    // The Damage tab used to drop every hit whose target was a player, so a
    // duel left the meter empty. The offline world has no second player to
    // duel, so this drives MeterData directly (the same approach the HoT
    // cooldown target above takes) against a world view carrying a stand-in
    // opponent entity: the same script on the base commit shows the empty
    // hint, on this branch it shows the duel damage.
    when: ['ui/meters.ts'],
    variants: [
      { key: 'desktop', charClass: 'warrior', charName: 'Rurik' },
      { key: 'mobile', charClass: 'warrior', charName: 'Rurik', mobile: true },
    ],
    async capture(page) {
      await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        if (!sim || !player) return;
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        const meters = game?.hud?.meters;
        if (!meters) return;
        meters.dock?.('heal');
        meters.dock?.('threat');
        meters.resetFrames?.();
        const rival = { id: 900_001, kind: 'player', name: 'Rival', templateId: 'rogue' };
        const world = {
          entities: new Map([
            [player.id, player],
            [rival.id, rival],
          ]),
          player,
        };
        const party = new Set([player.id]);
        const dmg = (amount, ability, t) =>
          meters.data.onEvent(
            {
              type: 'damage',
              sourceId: player.id,
              targetId: rival.id,
              amount,
              crit: false,
              school: 'physical',
              ability,
              kind: 'hit',
            },
            world,
            party,
            t,
          );
        // Anchored to the live clock so the HUD's own update() sees an OPEN
        // segment and the shot reads "Current", not a closed history entry.
        const t0 = performance.now();
        dmg(310, 'Mortal Strike', t0 - 2100);
        dmg(140, 'Heroic Strike', t0 - 1300);
        dmg(95, null, t0 - 700);
        dmg(210, 'Whirlwind', t0);
        meters.render(true);
        const el = document.querySelector('#meters-window');
        if (el) el.style.display = 'none';
        game?.hud?.toggleMeters?.();
        const banner = document.querySelector('#banner');
        if (banner) banner.style.opacity = '0';
      });
      const open = await pollForSize(page, '#meters-window');
      if (!open) return {};
      await wait(600);
      return { clip: '#meters-window' };
    },
  },
  {
    key: 'meters',
    label: 'Damage meters: bars plus the per-ability hover breakdown',
    when: ['ui/meters', 'meters_breakdown'],
    variants: [
      { key: 'desktop', charClass: 'warlock', charName: 'Nyxaris' },
      { key: 'mobile', charClass: 'warlock', charName: 'Nyxaris', mobile: true },
    ],
    // Summon a pet so the owner row folds pet output, feed a spread of combat
    // events through the REAL Meters.onEvent path (the same call handleEvents
    // makes, only the events are staged), then focus the top bar: attachTooltip's
    // focusin arm paints the breakdown, a sturdier trigger than a synthetic
    // mouseenter under headless. Full-frame shot: #tooltip sits beside the panel
    // and a single-selector clip cannot union the two rects.
    async capture(page) {
      // The summon lands its own entity, so it gets its own evaluate + settle:
      // scanning for the pet in the same turn raced it, and on the mobile page
      // window.__game is sometimes not published yet on the first try, so this
      // retries until a pet is actually in the world.
      const hasPet = () =>
        page.evaluate(() => {
          const sim = window.__game?.sim;
          if (!sim?.player) return false;
          for (const e of sim.entities.values()) {
            if (e.kind === 'mob' && e.ownerId === sim.player.id) return true;
          }
          return false;
        });
      for (let attempt = 0; attempt < 30 && !(await hasPet()); attempt++) {
        await page.evaluate(() => {
          const sim = window.__game?.sim;
          document.querySelector('#gpu-notice')?.remove();
          document.querySelector('.camera-prompt-confirm')?.click();
          if (!sim?.player) return;
          try {
            sim.summonPet?.(sim.player, 'emberkin');
          } catch {}
        });
        await wait(500);
      }
      await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        if (!sim || !player) return;
        let petId = null;
        for (const e of sim.entities.values()) {
          if (e.kind === 'mob' && e.ownerId === player.id) petId = e.id;
        }
        // A dummy target the party "fought", so the segment has a mob to name.
        let mobId = null;
        for (const e of sim.entities.values()) {
          if (e.kind === 'mob' && e.ownerId == null && !e.dead) {
            mobId = e.id;
            break;
          }
        }
        const meters = game?.hud?.meters;
        if (meters === undefined || mobId === null) return;
        const hit = (sourceId, amount, ability) =>
          meters.onEvent({
            type: 'damage',
            sourceId,
            targetId: mobId,
            amount,
            crit: false,
            school: 'physical',
            ability,
            kind: 'hit',
          });
        hit(player.id, 1840, 'Shadow Bolt');
        hit(player.id, 910, 'Corruption');
        hit(player.id, 470, 'Immolate');
        hit(player.id, 260, null);
        if (petId !== null) {
          hit(petId, 620, 'Firebolt');
          hit(petId, 180, null);
        }
        const el = document.querySelector('#meters-window');
        if (el) el.style.display = 'none';
        game?.hud?.toggleMeters?.();
      });
      const open = await pollForSize(page, '#meters-window');
      if (!open) return {};
      // The segment's duration (and so its rate column) is still settling right
      // after the events land, and the shared tooltip paints ONCE on focus: let
      // the panel settle first, or the breakdown header disagrees with the bar.
      await wait(2000);
      await page.evaluate(() => {
        const banner = document.querySelector('#banner');
        if (banner) banner.style.opacity = '0';
        const row = document.querySelector('#meters-window .mt-row');
        if (row instanceof HTMLElement) row.focus();
      });
      await pollForSize(page, '#tooltip');
      await wait(300);
      return {};
    },
  },
  {
    key: 'hunter-quiver-paperdoll',
    label: 'Hunter paperdoll: a two-hander and a quiver worn together',
    // Quivers are the first items that put anything in a hunter's off-hand, so
    // the paperdoll is the view that shows the change. Keyed on the quiver
    // records themselves rather than a ui/ path: the diff is content-only.
    //
    // The recipe equips a TWO-HANDER before the quiver on purpose. A quiver on
    // its own paints the same paperdoll either way, so it cannot show the
    // two-hand exclusion: on the base tree the quiver benches the greatblade and
    // the main hand shoots up EMPTY, which is the reported bug. Both slots
    // filled is the fix.
    when: ['content/zone3', 'content/items', 'equipment_rules', 'item_budget'],
    variants: [
      { key: 'desktop', charClass: 'hunter', charName: 'Fletcher' },
      { key: 'mobile', mobile: true, charClass: 'hunter', charName: 'Fletcher' },
    ],
    async capture(page) {
      await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        // The epic rung derives a required level from its quality, so raise the
        // player before equipping or the equip silently refuses.
        try {
          sim?.setPlayerLevel?.(20);
        } catch {}
        for (const id of [
          'moggers_hide_quiver',
          'cragmaw_huntquiver',
          'gravewyrm_bone_quiver',
          'direfang_quiver',
          'direfang_greatblade',
        ]) {
          try {
            sim?.addItem(id, 1);
          } catch {}
        }
        // Two-hander FIRST, then the quiver: this is the exact order a player
        // hits the bug in, and the order that leaves the main hand empty on the
        // base tree.
        try {
          sim?.equipItem('direfang_greatblade');
        } catch {}
        try {
          sim?.equipItem('direfang_quiver');
        } catch {}
        const el = document.querySelector('#char-window');
        if (el) el.style.display = 'none';
        game?.hud?.toggleChar?.();
      });
      await wait(900);
      const open = await page.evaluate(() => {
        const w = document.querySelector('#char-window');
        return !!w && getComputedStyle(w).display !== 'none';
      });
      return open ? { clip: '#char-window' } : {};
    },
  },
  {
    key: 'pet-frame',
    label: 'Pet frame: the pet health strip under the player frame',
    when: ['ui/pet_frame_view', 'pet_frame_paint'],
    // Hunter on purpose: it is the pet class players ask about most, and its pet is
    // the one that survives the owner's death as a revivable corpse.
    variants: [
      { key: 'desktop', charClass: 'hunter', charName: 'Rhoswen' },
      { key: 'mobile', charClass: 'hunter', charName: 'Rhoswen', mobile: true },
    ],
    // Summon a pet and wait for it to actually land, reusing the retry shape the
    // meters target established: the summon mints its own entity, so scanning for
    // it in the same evaluate races the spawn, and on the mobile page window.__game
    // is sometimes not published on the first try.
    //
    // The clip is #actionbar-stack (desktop), NOT #pet-frame: the BEFORE run shoots
    // this same target against a tree with no pet frame in it at all, and clipping
    // to an element that does not exist there would silently fall back to a
    // full-frame shot, making the pair uncomparable. The stack exists in both and
    // holds the player frame, the new strip, and the pet bar together, which is
    // exactly the region under review. Mobile takes the full frame instead, because
    // there the player and pet frames are position:fixed OUT of the stack.
    async capture(page, variant) {
      const hasPet = () =>
        page.evaluate(() => {
          const sim = window.__game?.sim;
          if (!sim?.player) return false;
          for (const e of sim.entities.values()) {
            if (e.kind === 'mob' && e.ownerId === sim.player.id) return true;
          }
          return false;
        });
      for (let attempt = 0; attempt < 30 && !(await hasPet()); attempt++) {
        await page.evaluate(() => {
          const sim = window.__game?.sim;
          document.querySelector('#gpu-notice')?.remove();
          document.querySelector('.camera-prompt-confirm')?.click();
          if (!sim?.player) return;
          try {
            sim.summonPet?.(sim.player, 'forest_wolf');
          } catch {}
        });
        await wait(500);
      }
      // Damage the pet so the health bar reads as a bar rather than a full block:
      // a strip pinned at 100% cannot show that the fill tracks anything.
      await page.evaluate(() => {
        const sim = window.__game?.sim;
        if (!sim?.player) return;
        for (const e of sim.entities.values()) {
          if (e.kind === 'mob' && e.ownerId === sim.player.id) {
            e.hp = Math.max(1, Math.round(e.maxHp * 0.62));
          }
        }
        const banner = document.querySelector('#banner');
        if (banner) banner.style.opacity = '0';
      });
      await wait(600);
      // #bottom-bar, not #actionbar-stack: the pet ACTION bar is absolutely
      // positioned above the stack's top edge, so a stack-clipped shot drops it
      // and cuts the player frame's health bar with it.
      return variant?.mobile ? {} : { clip: '#bottom-bar' };
    },
  },
  {
    key: 'party-pets',
    label: 'Party frames: pet health slivers on the rows of members with pets',
    when: ['party_frame_row', 'party_frames.ts'],
    variants: [
      { key: 'desktop', charClass: 'priest', charName: 'Lumina' },
      { key: 'mobile', charClass: 'priest', charName: 'Lumina', mobile: true },
    ],
    // A mixed party staged on the PartyMachine (same recipe as the class-color
    // target below), deliberately mixing pet classes with a petless one so the shot
    // shows both a row that grows a sliver and a row that does not. The local player
    // is the PETLESS priest, so every sliver in frame belongs to somebody else,
    // which is the case this change is actually about.
    async capture(page, variant) {
      // Party rows are ~170px wide, so a native-resolution clip of them is a
      // postage stamp and the sliver (5px tall) is unreadable in review. Render the
      // desktop shot at 2x device pixels: same layout and same CSS pixel geometry,
      // just a crisper PNG. Mobile already runs at deviceScaleFactor 2.
      if (!variant?.mobile) {
        const vp = page.viewport() ?? { width: 1600, height: 900 };
        await page.setViewport({ ...vp, deviceScaleFactor: 2 });
      }
      await page.evaluate(() => {
        const sim = window.__game.sim;
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        const me = sim.primaryId;
        const p = sim.player;
        const pm = sim.party;
        const roster = [
          ['Rhoswen', 'hunter', 'forest_wolf'],
          ['Nyxaris', 'warlock', 'emberkin'],
          ['Thorgar', 'warrior', null],
        ];
        const pids = roster.map(([name, cls, pet], i) => {
          const pid = sim.addPlayer(cls, name);
          const e = sim.entities.get(pid);
          if (e) {
            e.pos = { x: p.pos.x + (i % 4) * 2 - 3, y: p.pos.y, z: p.pos.z + 2 };
            e.prevPos = { ...e.pos };
            if (pet) {
              try {
                sim.summonPet(e, pet);
              } catch {}
            }
          }
          return pid;
        });
        const party = {
          id: pm.nextPartyId++,
          leader: me,
          members: [me, ...pids],
          raid: false,
          raidGroups: new Map(),
          lootStrategies: {},
        };
        pm.parties.set(party.id, party);
        pm.partyByPid.set(me, party.id);
        for (const q of pids) pm.partyByPid.set(q, party.id);
      });
      await wait(1500);
      // Damage each staged pet to a different fraction: a row of bars all pinned at
      // full cannot show that the sliver tracks anything.
      await page.evaluate(() => {
        const sim = window.__game.sim;
        const fracs = [0.42, 0.71];
        let i = 0;
        for (const e of sim.entities.values()) {
          if (e.kind === 'mob' && e.ownerId !== null && e.ownerId !== sim.primaryId) {
            e.hp = Math.max(1, Math.round(e.maxHp * (fracs[i % fracs.length] ?? 0.5)));
            i++;
          }
        }
        const banner = document.querySelector('#banner');
        if (banner) banner.style.opacity = '0';
        // Becoming party leader auto-opens Loot Settings, which sits over the party
        // frames. The id here is the REAL one: an earlier '#party-loot-settings'
        // matched nothing in the repo, so the hide was a silent no-op and the panel
        // covered the very rows this target exists to show.
        const loot = document.querySelector('#loot-settings-window');
        if (loot) loot.style.display = 'none';
      });
      // Party frames default to COLLAPSED (party_collapse.ts: anything but a stored
      // '0' collapses), so without expanding them the shot has no rows in it at all
      // and cannot show the sliver. Expand via the real control: the chip on mobile,
      // the Party N disclosure header on desktop.
      await page.evaluate((mobile) => {
        const rowsVisible = () => {
          const w = document.querySelector('.party-rows');
          return !!w && getComputedStyle(w).display !== 'none' && w.childNodes.length > 0;
        };
        if (rowsVisible()) return;
        document
          .querySelector(mobile ? '#party-chip' : '#party-frame-header')
          ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      }, !!variant?.mobile);
      await wait(600);
      await wait(800);
      return variant?.mobile ? {} : { clip: '#party-frames' };
    },
  },
  {
    key: 'party-role-sort-wolf-druid',
    label:
      'Raid frames sorted by role: a Wildfang druid in Wolf Form groups with the damage dealers',
    when: ['party_frame_info.ts'],
    variants: [
      { key: 'desktop', charClass: 'warrior', charName: 'Ironhide' },
      { key: 'mobile', charClass: 'warrior', charName: 'Ironhide', mobile: true },
    ],
    // A small raid on the PartyMachine (same struct as the class-color raid
    // variant) with two real tanks in the strip (a paladin and a warrior; the
    // local player is never a row of its own) and a
    // Wildfang druid shifted into Wolf Form. The strip is switched to role
    // order through the settings store the option row writes. Before the fix
    // the druid's tank spec role split the two tanks apart; after it the druid
    // sits with the damage dealers and the tanks are adjacent.
    async capture(page, variant) {
      if (!variant?.mobile) {
        const vp = page.viewport() ?? { width: 1600, height: 900 };
        await page.setViewport({ ...vp, deviceScaleFactor: 2 });
      }
      await page.evaluate(() => {
        const sim = window.__game.sim;
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        const settings = window.__game?.hud?.optionsHooks?.settings;
        try {
          settings?.set('partyFrameSort', 1);
        } catch {}
        const me = sim.primaryId;
        const p = sim.player;
        const pm = sim.party;
        const roster = [
          ['Brightoak', 'druid', 'tank', true],
          ['Aurelius', 'paladin', 'tank', false],
          ['Thorgar', 'warrior', 'tank', false],
          ['Selene', 'priest', 'healer', false],
          ['Nightblade', 'rogue', 'dps', false],
          ['Emberlyn', 'mage', 'dps', false],
        ];
        const pids = roster.map(([name, cls, role, wolf], i) => {
          const pid = sim.addPlayer(cls, name);
          const meta = sim.players.get(pid);
          if (meta) meta.talentMods.role = role;
          const e = sim.entities.get(pid);
          if (e) {
            e.pos = { x: p.pos.x + (i % 5) * 2 - 4, y: p.pos.y, z: p.pos.z + 2 };
            e.prevPos = { ...e.pos };
            if (wolf) {
              e.auras.push({
                id: 'cat_form',
                name: 'Wolf Form',
                kind: 'form_cat',
                remaining: 3600,
                duration: 3600,
                value: 0.71,
                sourceId: e.id,
                school: 'nature',
              });
            }
          }
          return pid;
        });
        const members = [me, ...pids];
        const party = {
          id: pm.nextPartyId++,
          leader: me,
          members,
          raid: true,
          raidGroups: new Map(members.map((pid) => [pid, 1])),
          lootStrategies: {},
        };
        pm.parties.set(party.id, party);
        for (const q of members) pm.partyByPid.set(q, party.id);
      });
      await wait(1500);
      await page.evaluate(() => {
        window.__game.hud.closeLootSettings?.();
        const banner = document.querySelector('#banner');
        if (banner) banner.style.opacity = '0';
        const loot = document.querySelector('#loot-settings-window');
        if (loot) loot.style.display = 'none';
      });
      // Both form factors default to COLLAPSED (party_collapse.ts): the desktop
      // header button and the mobile chip each hide the rows until tapped, so
      // expand through the real control or the shot has no rows in it.
      await page.evaluate((mobile) => {
        const sel = mobile ? '#party-chip' : '#party-frame-header';
        const ctl = document.querySelector(sel);
        if (ctl && ctl.getAttribute('aria-expanded') !== 'true') {
          ctl.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        }
      }, Boolean(variant?.mobile));
      await wait(800);
      // Echo the painted order so the capture log doubles as the proof of the
      // sort (the rig forwards page console lines).
      await page.evaluate(() => {
        const names = [...document.querySelectorAll('#party-frames .pfm-name-text')]
          .map((el) => el.textContent?.trim())
          .filter(Boolean);
        console.log(`party rows: ${names.join(' | ')}`);
      });
      return variant?.mobile ? {} : { clip: '#party-frames' };
    },
  },
  {
    key: 'char-window',
    label: 'Character window',
    when: ['ui/char_window', 'ui/char_view', 'ui/stat_tooltip_view'],
    // Desktop and mobile, each in two framings: the default top framing, plus
    // the gathering panel scrolled into view (it sits below the fold and is
    // per-player progression info a player reads on both form factors,
    // including the fishing row).
    variants: [
      { key: 'desktop' },
      { key: 'mobile', mobile: true },
      { key: 'desktop-gathering', scrollSel: '.char-progression' },
      { key: 'mobile-gathering', mobile: true, scrollSel: '.char-progression' },
    ],
    async capture(page, variant) {
      await page.evaluate(() => {
        const el = document.querySelector('#char-window');
        if (el) el.style.display = 'none';
        window.__game?.hud?.toggleChar?.();
      });
      await wait(700);
      const open = await page.evaluate(() => {
        const w = document.querySelector('#char-window');
        return !!w && getComputedStyle(w).display !== 'none';
      });
      if (open && variant?.scrollSel) {
        // The window repaints on world changes and a repaint resets the scroll
        // position, so a one-shot scrollIntoView can be undone before the
        // screenshot lands. Pin the scrollable ancestor to the bottom on an
        // interval that outlives this evaluate (cleared after 5s).
        await page.evaluate((sel) => {
          const pin = () => {
            const target = document.querySelector(sel);
            if (!target) return;
            let sc = target.parentElement;
            while (sc && sc.scrollHeight <= sc.clientHeight + 1) sc = sc.parentElement;
            if (sc) sc.scrollTop = sc.scrollHeight;
          };
          pin();
          const iv = setInterval(pin, 50);
          setTimeout(() => clearInterval(iv), 5000);
        }, variant.scrollSel);
        await wait(400);
      }
      return open ? { clip: '#char-window' } : {};
    },
  },
  {
    // The Crucible raid's Reliquary pages are the one in-game surface that
    // lists WHICH items each difficulty drops (the Normal pages derive from the
    // bosses' normalOnly partitions, the Heroic pages from HEROIC_BOSS_LOOT),
    // so a loot redistribution between the two difficulties is shot here.
    key: 'crucible-loot-pages',
    label: 'The Reliquary: Crucible of the Last Spring Normal and Heroic pages',
    when: ['sim/content/heroic_loot', 'prd/ignivar-raid-loot'],
    variants: [
      {
        key: 'ignivar-heroic',
        pageId: 'conquerors_ignivar_heroic',
        beforeLoad: seedLowGraphicsPreset,
      },
      {
        key: 'varkhul-heroic',
        pageId: 'conquerors_varkhul_heroic',
        beforeLoad: seedLowGraphicsPreset,
      },
      { key: 'ignivar-normal', pageId: 'conquerors_ignivar', beforeLoad: seedLowGraphicsPreset },
      { key: 'varkhul-normal', pageId: 'conquerors_varkhul', beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page, variant) {
      await page.evaluate(() => {
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
      });
      await clearReliquaryPins(page);
      await openReliquaryConquerorsShelf(page);
      // The Proving Shore greeting note would otherwise sit over the grid.
      await page.evaluate(() => {
        document.getElementById('tutorial-greeting')?.remove();
      });
      // Enter the page once to learn its relic ids, mark every one discovered
      // (the live itemsDiscovered set, exactly what a find does minus the
      // event) so the grid paints art instead of silhouettes, then re-enter so
      // the repaint shows the owned state.
      for (let pass = 0; pass < 2; pass++) {
        await page.evaluate((id) => {
          document.querySelector(`#reliquary-window [data-page="${id}"]`)?.click();
        }, variant.pageId);
        await wait(300);
        if (pass === 0) {
          await page.evaluate(() => {
            const discovered = window.__game?.sim?.deedStats?.itemsDiscovered;
            for (const cell of document.querySelectorAll('#reliquary-window .reliquary-cell')) {
              if (cell.dataset.cellKind === 'item' && cell.dataset.cellId)
                discovered?.add(cell.dataset.cellId);
            }
            document.querySelector('#reliquary-window [data-back]')?.click();
          });
          await wait(250);
        }
      }
      const entered = await page.evaluate(
        () => document.querySelectorAll('#reliquary-window .reliquary-cell').length > 0,
      );
      if (!entered) throw new Error(`reliquary page ${variant.pageId} did not open`);
      await wait(400);
      return { clip: '#reliquary-window' };
    },
  },
  {
    key: 'reliquary-window',
    label: 'The Reliquary: Overview shelf with completion and Curator rank',
    when: [
      'ui/reliquary_view',
      'ui/reliquary_window',
      'ui/reliquary_labels',
      'ui/reliquary_sheet_view',
      'sim/content/reliquary',
      'sim/reliquary',
      'reliquary_phase22_closeout',
    ],
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page) {
      await page.evaluate(() => {
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        // Seed a few catalogued discoveries so Overview is not an empty museum.
        // Phase 14: also fill the recent ring AND the firstFind record the
        // same way a live find would, so the recent strip shows its icon jump
        // chips resolving through the primary hinted path (a ring without
        // firstFind exercises only the authored-order fallback). The pageIds
        // are the pages that hold these items in src/sim/content/reliquary.ts.
        const game = window.__game;
        const sim = game?.sim;
        if (sim?.primary?.deedStats?.itemsDiscovered) {
          const finds = [
            ['cryptbone_helm', 'conquerors_hollow_crypt'],
            ['boundstone_helm', 'conquerors_gravewyrm_sanctum'],
            ['cryptbone_pauldrons', 'conquerors_hollow_crypt'],
          ];
          for (const [id, pageId] of finds) {
            sim.primary.deedStats.itemsDiscovered.add(id);
            sim.primary.reliquary?.recent?.push(id);
            const firstFind = sim.primary.reliquary?.firstFind;
            if (firstFind && !firstFind[id]) firstFind[id] = { pageId };
          }
        }
        game?.hud?.openReliquary?.();
      });
      const opened = await pollForSize(page, '#reliquary-window');
      if (!opened) throw new Error('reliquary window did not open');
      return { clip: '#reliquary-window' };
    },
  },
  {
    key: 'loot-explorer-crucible-heroic',
    label: 'Loot Explorer: Encounters tab searched to the Crucible Robe sigils (Heroic odds)',
    when: ['sim/content/heroic_loot'],
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page) {
      await page.evaluate(() => {
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        document.getElementById('tutorial-greeting')?.remove();
        window.__game?.hud?.toggleLootExplorer?.();
      });
      const opened = await pollForSize(page, '#loot-explorer-window');
      if (!opened) throw new Error('loot explorer window did not open');
      await page.evaluate(() => {
        const el = document.querySelector('#loot-explorer-window');
        el?.querySelector('.loot-explorer-tab[data-tab="encounters"]')?.click();
        const input = el?.querySelector('input[data-search]');
        if (input) {
          input.value = 'Robe Sigil';
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }
      });
      await wait(400);
      return { clip: '#loot-explorer-window' };
    },
  },
  {
    key: 'reliquary-clears-heroic',
    label: 'The Reliquary: Hollow Crypt page meter after four Heroic clears',
    when: ['sim/content/reliquary', 'sim/reliquary'],
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page) {
      // The player report: a Heroic-farmed five-man page whose relics all
      // drop on Heroic. Seed four Heroic clears and no Normal clear, plus
      // four of the five relics, then open the page so the "N clears" meter
      // is the shot. BEFORE reads 0 (the Normal-only filter); AFTER reads 4.
      await page.evaluate(() => {
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        const game = window.__game;
        const sim = game?.sim;
        const meta = sim?.primary;
        if (meta?.deedStats) {
          meta.deedStats.dungeonClears['hollow_crypt:heroic'] = 4;
          for (const id of [
            'cryptbone_greaves',
            'cryptbone_pauldrons',
            'greyjaw_hide_boots',
            'gravewoven_bag',
          ]) {
            meta.deedStats.itemsDiscovered.add(id);
          }
        }
        game?.hud?.openReliquary?.();
      });
      const opened = await pollForSize(page, '#reliquary-window');
      if (!opened) throw new Error('reliquary window did not open');
      await page.evaluate(() => {
        document.querySelector('#reliquary-window [data-nav="conquerors"]')?.click();
      });
      await wait(300);
      await page.evaluate(() => {
        document.querySelector('#reliquary-window [data-page="conquerors_hollow_crypt"]')?.click();
      });
      await wait(400);
      return { clip: '#reliquary-window' };
    },
  },
  {
    key: 'reliquary-overview-fresh',
    label: 'The Reliquary: fresh-character Overview (strip hints + shelf cards)',
    when: ['ui/reliquary_view', 'ui/reliquary_window'],
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page) {
      // Deliberately NO seeding: the acceptance shot is the fresh character's
      // front door (both strip labels with their hints, three shelf cards, the
      // reconciliation note, no dead-space stub).
      await page.evaluate(() => {
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        window.__game?.hud?.openReliquary?.();
      });
      const opened = await pollForSize(page, '#reliquary-window');
      if (!opened) throw new Error('reliquary window did not open');
      return { clip: '#reliquary-window' };
    },
  },
  {
    key: 'reliquary-shelf-filter',
    label: 'The Reliquary: Conquerors shelf under the Missing chip (illuminated page hidden)',
    when: ['ui/reliquary_view', 'ui/reliquary_window'],
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page) {
      await page.evaluate(() => document.getElementById('tutorial-greeting')?.remove());
      const pageIds = await openReliquaryConquerorsShelf(page);
      const target = pageIds.includes('conquerors_hollow_crypt')
        ? 'conquerors_hollow_crypt'
        : pageIds[0];
      if (!target) throw new Error('reliquary shelf listed no pages');
      // Illuminate ONE page by reading its own cells (never a hard-coded relic
      // list), then return to the shelf and press Missing: the shot is the
      // shelf with that page gone and the chip row pressed. On a base tree
      // with no shelf chips the click is a no-op, so the same recipe yields
      // the honest before shot (full list, illuminated badge showing).
      await page.evaluate((id) => {
        document.querySelector(`#reliquary-window [data-page="${id}"]`)?.click();
      }, target);
      await wait(250);
      await page.evaluate(() => {
        const discovered = window.__game?.sim?.deedStats?.itemsDiscovered;
        for (const cell of document.querySelectorAll('#reliquary-window .reliquary-cell')) {
          if (cell.dataset.cellKind === 'item' && cell.dataset.cellId) {
            discovered?.add(cell.dataset.cellId);
          }
        }
        document.querySelector('#reliquary-window [data-back]')?.click();
      });
      await wait(250);
      await page.evaluate(() => {
        document.querySelector('#reliquary-window [data-filter="missing"]')?.click();
      });
      await wait(300);
      return { clip: '#reliquary-window' };
    },
  },
  {
    key: 'reliquary-page',
    label: 'The Reliquary: multi-boss page detail with a focused missing cell',
    when: [
      'ui/reliquary_view',
      'ui/reliquary_window',
      'ui/reliquary_labels',
      'sim/content/reliquary',
      'sim/reliquary',
      'reliquary_phase22_closeout',
    ],
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page) {
      await page.evaluate(() => {
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        // Same seed set as the overview target so the page shows a mix of
        // catalogued and missing cells.
        const game = window.__game;
        const sim = game?.sim;
        if (sim?.primary?.deedStats?.itemsDiscovered) {
          for (const id of ['cryptbone_helm', 'boundstone_helm', 'cryptbone_pauldrons']) {
            sim.primary.deedStats.itemsDiscovered.add(id);
          }
        }
        game?.hud?.openReliquary?.();
      });
      const opened = await pollForSize(page, '#reliquary-window');
      if (!opened) throw new Error('reliquary window did not open');
      await page.evaluate(() => {
        const win = document.querySelector('#reliquary-window');
        win?.querySelector('[data-nav="conquerors"]')?.click();
        win?.querySelector('[data-page="conquerors_gravewyrm_sanctum"]')?.click();
      });
      await wait(200);
      await page.evaluate(() => {
        // Prefer a missing cell that actually HAS an authored source, so the
        // capture shows the source lines rather than a relic still on the
        // pending-ruling list (which paints the plain missing tooltip and makes
        // the screenshot look like the feature did not land). The painter stamps
        // data-cell-source on exactly those cells, carrying HOW MANY lines they
        // resolve; selecting on it survives copy rewords and non-English capture
        // locales, where the old aria-text match ('Drops from') silently
        // degraded to the fallback.
        //
        // Highest count wins, so the shot lands on whichever cell resolves the
        // most doors on the target page (content re-authoring moves the pick
        // automatically; no relic is named here) instead of a one-line cell
        // that shows nothing the previous release did not. A cell
        // with the attribute but no parseable number still beats one without,
        // and the first missing cell remains the last resort.
        const missing = [
          ...document.querySelectorAll('#reliquary-window .reliquary-cell[data-cell-owned="0"]'),
        ];
        const sourceCount = (node) => {
          if (!node.hasAttribute('data-cell-source')) return 0;
          const parsed = Number.parseInt(node.getAttribute('data-cell-source') ?? '', 10);
          return Number.isNaN(parsed) ? 1 : parsed;
        };
        let best = null;
        let bestCount = 0;
        for (const node of missing) {
          const count = sourceCount(node);
          if (count > bestCount) {
            best = node;
            bestCount = count;
          }
        }
        const cell = best ?? missing[0];
        if (cell) {
          // attachTooltip binds mouseenter/focusin (never pointerenter); focus
          // is the sturdier trigger here since no synthetic pointerdown has set
          // pointerFocusPending.
          cell.focus?.();
        }
      });
      await wait(300);
      return { clip: '#reliquary-window' };
    },
  },
  {
    key: 'reliquary-drowned-litany-vendor-gate',
    label: "The Reliquary: The Drowned Litany names a Marks relic's Heroic-clear gate",
    when: ['ui/reliquary_view', 'ui/reliquary_labels', 'sim/content/delves/shop'],
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page) {
      await page.evaluate(() => {
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        // A fresh offline character may receive Ferryman Odo's one-time
        // arrival note after entry settles; unrelated to this window and
        // otherwise sits on top of it.
        document.querySelector('#tutorial-greeting')?.remove();
        window.__game?.hud?.openReliquary?.();
      });
      const opened = await pollForSize(page, '#reliquary-window');
      if (!opened) throw new Error('reliquary window did not open');
      await page.evaluate(() => {
        const win = document.querySelector('#reliquary-window');
        win?.querySelector('[data-nav="conquerors"]')?.click();
        win?.querySelector('[data-page="conquerors_drowned_litany"]')?.click();
      });
      await wait(200);
      await page.evaluate(() => {
        // The Marks-only signature rare the bug report named: gated behind a
        // Heroic clear on the real vendor, which the page's source line never
        // used to say. attachTooltip binds focusin (never pointerenter), so
        // focus is the sturdier synthetic trigger here.
        document
          .querySelector('#reliquary-window [data-cell-id="sister_nhalia_choir_plate"]')
          ?.focus?.();
      });
      await wait(300);
      // No clip: the cell sits near the grid's right edge, so its tooltip
      // floats past the window's own bounding box and a window-cropped shot
      // would truncate the very sentence this target exists to show.
      return {};
    },
  },
  // ---- Phase 21 catalog-growth surfaces. Each variant seeds the LOW graphics
  // preset (the capture rule: every rig shoots the lowest preset so shots stay
  // comparable; only gfx-comparison rigs keep their own). ----
  {
    key: 'reliquary-rift-page',
    label:
      'The Rift page: dual clear meters (lifetime clears + S-rank clears) over the 16-slot chase',
    when: ['sim/content/reliquary', 'reliquary_phase21_qa'],
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page) {
      await page.evaluate(() => {
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        const sim = window.__game?.sim;
        // Both meters non-zero so the header shows the dual readout.
        if (sim?.primary?.deedStats?.counters) {
          sim.primary.deedStats.counters.riftClears = 12;
          sim.primary.deedStats.counters.riftSRankClears = 3;
        }
        window.__game?.hud?.openReliquary?.();
      });
      const opened = await pollForSize(page, '#reliquary-window');
      if (!opened) throw new Error('reliquary window did not open');
      await page.evaluate(() => {
        const win = document.querySelector('#reliquary-window');
        win?.querySelector('[data-nav="conquerors"]')?.click();
        win?.querySelector('[data-page="conquerors_the_rift"]')?.click();
      });
      await wait(300);
      return { clip: '#reliquary-window' };
    },
  },
  {
    key: 'reliquary-rares-page',
    label: 'Rares of the Realm: slain kill proofs with the trophy glyph on filled marks',
    when: ['sim/content/reliquary', 'reliquary_phase21_qa'],
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page) {
      await page.evaluate(() => {
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        const sim = window.__game?.sim;
        // Three slain proofs through both ledgers, the way the kill site
        // writes them, so the grid mixes trophy fills and silhouettes.
        if (sim?.primary) {
          for (const id of ['slain:old_greyjaw', 'slain:mogger', 'slain:sister_nhalia']) {
            sim.primary.deedStats?.visited?.add(id);
            sim.primary.reliquary?.marks?.add(id);
          }
        }
        window.__game?.hud?.openReliquary?.();
      });
      const opened = await pollForSize(page, '#reliquary-window');
      if (!opened) throw new Error('reliquary window did not open');
      await page.evaluate(() => {
        const win = document.querySelector('#reliquary-window');
        win?.querySelector('[data-nav="conquerors"]')?.click();
        win?.querySelector('[data-page="conquerors_rares_of_the_realm"]')?.click();
      });
      await wait(300);
      return { clip: '#reliquary-window' };
    },
  },
  {
    key: 'reliquary-vault-shelf',
    label: 'The Horizons shelf: the Vault of Ages row wearing the muted Retired chip',
    when: ['sim/content/reliquary', 'reliquary_phase21_qa'],
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page) {
      await page.evaluate(() => {
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        window.__game?.hud?.openReliquary?.();
      });
      const opened = await pollForSize(page, '#reliquary-window');
      if (!opened) throw new Error('reliquary window did not open');
      await page.evaluate(() => {
        document.querySelector('#reliquary-window [data-nav="horizons"]')?.click();
      });
      await wait(300);
      await page.evaluate(() => {
        document
          .querySelector('#reliquary-window [data-page="horizons_vault_of_ages"]')
          ?.scrollIntoView({ block: 'center' });
      });
      await wait(200);
      return { clip: '#reliquary-window' };
    },
  },
  {
    key: 'reliquary-vault-page',
    label: 'Vault of Ages page: the Retired chip on the header over the four retired relics',
    when: ['sim/content/reliquary', 'reliquary_phase21_qa'],
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page) {
      await page.evaluate(() => {
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        window.__game?.hud?.openReliquary?.();
      });
      const opened = await pollForSize(page, '#reliquary-window');
      if (!opened) throw new Error('reliquary window did not open');
      await page.evaluate(() => {
        const win = document.querySelector('#reliquary-window');
        win?.querySelector('[data-nav="horizons"]')?.click();
        win?.querySelector('[data-page="horizons_vault_of_ages"]')?.click();
      });
      await wait(300);
      return { clip: '#reliquary-window' };
    },
  },
  {
    key: 'reliquary-riftbound-page',
    label: 'Riftbound page: the Personal chip, holding your own band among the three',
    when: ['sim/content/reliquary', 'reliquary_phase21_qa'],
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page) {
      await page.evaluate(() => {
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        const sim = window.__game?.sim;
        // The realistic personal holding: exactly ONE band owned (the page can
        // never fill past 1 of 3 for a single character, which is its point).
        sim?.primary?.deedStats?.itemsDiscovered?.add('riftbound_band_of_might');
        window.__game?.hud?.openReliquary?.();
      });
      const opened = await pollForSize(page, '#reliquary-window');
      if (!opened) throw new Error('reliquary window did not open');
      await page.evaluate(() => {
        const win = document.querySelector('#reliquary-window');
        win?.querySelector('[data-nav="horizons"]')?.click();
        win?.querySelector('[data-page="horizons_riftbound"]')?.click();
      });
      await wait(300);
      return { clip: '#reliquary-window' };
    },
  },
  {
    key: 'reliquary-tracker',
    label: 'The Reliquary HUD tracker: pinned pages with live progress, and its compact count chip',
    // Scoped to the tracker's own two modules. The window targets above already
    // cover the shelf and page surfaces, and a wider when list would double the
    // capture set of every Reliquary window change.
    when: [
      'ui/reliquary_tracker_view',
      'ui/reliquary_tracker_painter',
      'reliquary_phase22_closeout',
    ],
    variants: [
      // The strip itself, expanded, with a line per pinned page.
      { key: 'desktop', beforeLoad: clearPinsOnLowPreset },
      // The same frame uncropped: where the strip actually sits in the HUD,
      // under the quest and deed trackers in #right-tracker-stack.
      { key: 'hud-desktop', beforeLoad: clearPinsOnLowPreset },
      // Compact touch tier (844x390 landscape lands there): the rows fold away
      // and the header becomes a count chip that opens The Reliquary.
      { key: 'mobile', mobile: true, beforeLoad: clearPinsOnLowPreset },
      // The pin control that feeds all of the above, on its shelf rows.
      { key: 'pin-desktop', beforeLoad: clearPinsOnLowPreset },
    ],
    async capture(page, variant) {
      const picks = await pinReliquaryTrackerPages(page);
      if (variant?.key === 'pin-desktop') {
        // Land the shelf on the rows that are actually pinned: the list is long
        // and its top rows are all unpinned, which would show the control in
        // one state only. Held on an interval because the window repaints on
        // world changes and a repaint resets the scroll (the char-window
        // target's idiom), cleared after 5s.
        await page.evaluate((pageId) => {
          const pin = () => {
            document
              .querySelector(`#reliquary-window [data-pin="${pageId}"]`)
              ?.scrollIntoView({ block: 'center' });
          };
          pin();
          const iv = setInterval(pin, 50);
          setTimeout(() => clearInterval(iv), 5000);
        }, picks[0]);
        await wait(400);
        return { clip: '#reliquary-window' };
      }
      // Close the window: the tracker is the always-on surface, and the open
      // window covers it.
      await page.evaluate(() => window.__game?.hud?.toggleReliquary?.());
      await wait(600);
      const shown = await pollForSize(page, '#reliquary-tracker');
      if (!shown) throw new Error('reliquary tracker painted no lines');
      if (variant?.key === 'mobile') {
        // Prove the compact tier is really on before shooting it: without
        // hud-mobile-compact this is the desktop disclosure strip, not the chip.
        const chip = await page.evaluate(
          () =>
            document.body.classList.contains('mobile-touch') &&
            document.body.classList.contains('hud-mobile-compact') &&
            document
              .querySelector('#reliquary-tracker .dt-header')
              ?.getAttribute('aria-haspopup') === 'dialog',
        );
        if (!chip) throw new Error('reliquary tracker is not in compact chip mode');
        return {};
      }
      return variant?.key === 'desktop' ? { clip: '#reliquary-tracker' } : {};
    },
  },
  {
    key: 'recipe-tracker',
    label:
      'The pinned-recipe HUD tracker: reagent have/need per pinned recipe, and the crafting window pin chip',
    // Scoped to the tracker's own modules; the crafting target already covers
    // the window, so a wider when list would double every crafting capture.
    when: ['ui/recipe_tracker_view', 'ui/recipe_tracker_painter', 'ui/recipe_pins_store'],
    variants: [
      // The strip itself, expanded, a block per pinned recipe.
      { key: 'desktop', beforeLoad: clearRecipePinsOnLowPreset },
      // The same frame uncropped: where the strip sits in #right-tracker-stack.
      { key: 'hud-desktop', beforeLoad: clearRecipePinsOnLowPreset },
      // The pin chips that feed it, on the crafting window's recipe rows.
      { key: 'pin-desktop', beforeLoad: clearRecipePinsOnLowPreset },
    ],
    async capture(page, variant) {
      await pinRecipeTrackerRecipes(page);
      if (variant?.key === 'pin-desktop') return { clip: '#crafting-window' };
      // Close the window: the tracker is the always-on surface, and the open
      // window covers it.
      await page.evaluate(() => window.__game?.hud?.toggleCrafting?.());
      await wait(700);
      const shown = await pollForSize(page, '#recipe-tracker');
      if (!shown) throw new Error('recipe tracker painted no lines');
      return variant?.key === 'desktop' ? { clip: '#recipe-tracker' } : {};
    },
  },
  {
    key: 'inspect-curator-standing',
    label: 'Inspect card: Reliquary standing line, border accent, Curator sigil',
    when: [
      'ui/inspect_view',
      'ui/inspect_window',
      'ui/curator_sigil',
      'ui/reliquary_sheet_view',
      'reliquary_phase22_closeout',
    ],
    // SELF-inspect, which is the only arm that renders offline: no server ever
    // stamps the crk/cro/crt wire fields in a single-player world, so a spawned
    // bystander would show an empty standing no matter what is seeded. Hud gates
    // the live read on the inspected pid being the viewer's, so opening the card
    // on sim.playerId is what exercises selfCuratorStanding.
    variants: [
      { key: 'desktop', beforeLoad: lowGraphicsSeed },
      { key: 'mobile', mobile: true, beforeLoad: lowGraphicsSeed },
    ],
    async capture(page) {
      const seeded = await page.evaluate(`(async () => {
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        const sim = window.__game?.sim;
        if (!sim) return { ok: false, reason: 'no sim' };
        // Own enough of the catalog to reach the top rung. The ids come from the
        // live page table rather than a hand-copied list, so a content edit that
        // renames or re-shelves a relic cannot quietly leave this seeding short
        // of the rank-5 threshold.
        const mod = await import('/src/sim/content/reliquary.ts');
        const itemIds = new Set();
        for (const page of mod.RELIQUARY_PAGES) {
          for (const relic of page.relics) if (relic.kind === 'item') itemIds.add(relic.itemId);
        }
        for (const id of itemIds) sim.primary.deedStats.itemsDiscovered.add(id);
        // Wear the rank-5 border through the REAL validator (which demands the
        // deed be earned and its reward be a border), so the accent on the name
        // row is the one a rank-5 Curator actually gets rather than a field
        // written past the gate.
        sim.deedsEarned.set('col_reliquary_rank_5', '2026-08-01');
        sim.setActiveBorder('col_reliquary_rank_5');
        window.__game.hud.openInspect(sim.playerId);
        return { ok: true, rank: sim.reliquaryCuratorRank() };
      })()`);
      if (!seeded.ok) throw new Error(`inspect standing seeding failed: ${seeded.reason}`);
      if (seeded.rank !== 5) throw new Error(`seeded Curator rank ${seeded.rank}, expected 5`);
      const opened = await pollForSize(page, '#inspect-window');
      if (!opened) throw new Error('inspect window did not open');
      return { clip: '#inspect-window' };
    },
  },
  {
    key: 'char-sheet-reliquary',
    label: 'Character sheet framed on the Reliquary progression row',
    when: ['ui/reliquary_sheet_view', 'ui/char_view', 'reliquary_phase22_closeout'],
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page) {
      await page.evaluate(() => {
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        // The same three-find seed as the window targets, so the pair reads a
        // real non-zero completion instead of a fresh 0/N.
        const sim = window.__game?.sim;
        if (sim?.primary?.deedStats?.itemsDiscovered) {
          for (const id of ['cryptbone_helm', 'boundstone_helm', 'cryptbone_pauldrons']) {
            sim.primary.deedStats.itemsDiscovered.add(id);
          }
        }
        window.__game?.hud?.toggleChar?.();
      });
      const opened = await pollForSize(page, '#char-window');
      if (!opened) throw new Error('char window did not open');
      // Frame ON the row: the sheet scrolls on small frames and the
      // progression block sits below the equipment columns.
      await page.evaluate(() => {
        document.querySelector('#char-window .cp-reliquary')?.scrollIntoView({ block: 'center' });
      });
      await wait(200);
      const hasRow = await page.evaluate(
        () => !!document.querySelector('#char-window .cp-reliquary'),
      );
      if (!hasRow) throw new Error('char sheet reliquary progression row not found');
      return { clip: '#char-window' };
    },
  },
  {
    key: 'nameplate-border',
    label: 'Rank-5 Curator Deed Heraldry seal and name ribbon, in world',
    when: [
      'ui/deed_border_view',
      'render/nameplate_view',
      'render/nameplate_canvas',
      'render/nameplate_heraldry_core',
      'reliquary_phase22_closeout',
    ],
    // Desktop only: the plate paints identically on the compact tier and the
    // full frame is the evidence (a canvas plate cannot be DOM-clipped).
    variants: [{ key: 'desktop', beforeLoad: seedClassicOnLowPreset }],
    async capture(page) {
      const seeded = await page.evaluate(`(async () => {
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        const sim = window.__game?.sim;
        if (!sim) return { ok: false, reason: 'no sim' };
        // Wear the rank-5 border through the REAL validator (the
        // inspect-curator-standing idiom): earn the catalog, earn the deed,
        // then pick the border, so the plate shows what a rank-5 Curator
        // actually gets.
        const mod = await import('/src/sim/content/reliquary.ts');
        for (const pageDef of mod.RELIQUARY_PAGES) {
          for (const relic of pageDef.relics) {
            if (relic.kind === 'item') sim.primary.deedStats.itemsDiscovered.add(relic.itemId);
          }
        }
        sim.deedsEarned.set('col_reliquary_rank_5', '2026-08-01');
        sim.setActiveBorder('col_reliquary_rank_5');
        return { ok: true, border: sim.players?.get?.(sim.playerId)?.activeBorder ?? null };
      })()`);
      if (!seeded.ok) throw new Error(`nameplate border seeding failed: ${seeded.reason}`);
      if (seeded.border !== 'col_reliquary_rank_5') {
        throw new Error(`activeBorder is ${seeded.border}, expected col_reliquary_rank_5`);
      }
      // Let the world render a few frames so the plate and the portrait ring
      // repaint with the border before the frame is taken.
      await wait(1200);
      return {};
    },
  },
  {
    key: 'deed-heraldry-unit-frames',
    label: 'Deed Heraldry on the player frame and a valid player target',
    when: [
      'ui/deed_border_view',
      'ui/unit_frame',
      'ui/unit_frame_painter',
      'ui/hud.ts',
      'styles/hud.css',
      'index.html',
      'play.html',
    ],
    variants: [
      { key: 'desktop-low', beforeLoad: seedClassicOnLowPreset },
      { key: 'desktop-high', beforeLoad: seedClassicOnHighPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedClassicOnLowPreset },
      { key: 'parchment', beforeLoad: seedParchmentOnLowPreset },
    ],
    async capture(page, variant) {
      if (variant.key === 'desktop-low' || variant.key === 'desktop-high') {
        await page.evaluate(() => {
          const chat = document.querySelector('#chat-input');
          if (!(chat instanceof HTMLTextAreaElement)) {
            throw new Error('chat composer is unavailable for daylight staging');
          }
          chat.value = '/daynight day';
          chat.dispatchEvent(new Event('input', { bubbles: true }));
          chat.dispatchEvent(
            new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter', bubbles: true }),
          );
        });
        await wait(8000);
      }
      const staged = await page.evaluate(() => {
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        if (!game || !sim || !player) {
          return { ok: false, reason: 'offline world is unavailable' };
        }
        const deedId = 'col_discovery_250';
        sim.deedsEarned.set(deedId, '2026-08-01');
        sim.setActiveBorder(deedId);
        const peerId = sim.addPlayer('mage', 'Aldwin');
        const peer = sim.entities.get(peerId);
        const peerMeta = sim.meta(peerId);
        if (!peer || !peerMeta) return { ok: false, reason: 'peer spawn failed' };
        peerMeta.deedsEarned.set(deedId, '2026-08-01');
        sim.setActiveBorder(deedId, peerId);
        peer.level = 18;
        peer.pos.x = player.pos.x + Math.sin(game.input.camYaw) * 4;
        peer.pos.z = player.pos.z + Math.cos(game.input.camYaw) * 4;
        sim.targetEntity(peerId);
        const root = document.documentElement;
        const settings = JSON.parse(localStorage.getItem('woc_settings') ?? '{}');
        return {
          ok: true,
          selfBorder: sim.activeBorder,
          peerBorder: peer.border,
          targeted: player.targetId === peerId,
          graphicsPreset: settings.graphicsPreset,
          graphicsDefaultApplied: settings.graphicsDefaultApplied === true,
          fxLevel: root.dataset.fxLevel ?? '',
          fxShadow: getComputedStyle(root).getPropertyValue('--fx-shadow').trim(),
        };
      });
      if (!staged.ok) throw new Error(staged.reason);
      const expectedGraphicsPreset = variant.key === 'desktop-high' ? 3 : 1;
      const expectedFxLevel = variant.key === 'desktop-high' ? 'high' : 'low';
      const expectedFxShadow = variant.key === 'desktop-high' ? '1' : '0';
      if (
        staged.selfBorder !== 'col_discovery_250' ||
        staged.peerBorder !== 'col_discovery_250' ||
        !staged.targeted ||
        staged.graphicsPreset !== expectedGraphicsPreset ||
        !staged.graphicsDefaultApplied ||
        staged.fxLevel !== expectedFxLevel ||
        staged.fxShadow !== expectedFxShadow
      ) {
        throw new Error(`Deed Heraldry unit-frame staging failed: ${JSON.stringify(staged)}`);
      }
      await wait(1200);
      await page.evaluate(() => {
        const menu = document.querySelector('#options-menu');
        if (menu instanceof HTMLElement && getComputedStyle(menu).display !== 'none') {
          window.__game?.hud?.toggleOptionsMenu?.();
        }
      });
      return {};
    },
  },
  {
    key: 'target-frame-raid-marker',
    label: 'Raid marker badge on the target frame for a party-marked mob',
    when: ['ui/target_frame_descriptor', 'ui/unit_frame_painter', 'ui/unit_frame.ts'],
    variants: [
      { key: 'desktop', beforeLoad: seedClassicOnLowPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedClassicOnLowPreset },
    ],
    async capture(page) {
      await sweepOverlays(page);
      const staged = await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        const p = sim?.player;
        if (!game || !sim || !p) return { ok: false, reason: 'offline world is unavailable' };
        // Raid markers are party-scoped: form a party with a spawned peer first
        // (the peer accepts its own invite through the same seam a client uses).
        const peerId = sim.addPlayer('priest', 'Maelis');
        sim.partyInvite(peerId);
        sim.partyAccept(peerId);
        if (!sim.partyOf(p.id)) return { ok: false, reason: 'party did not form' };
        const peer = sim.entities.get(peerId);
        if (peer) {
          peer.pos.x = p.pos.x - 3;
          peer.pos.y = p.pos.y;
          peer.pos.z = p.pos.z;
          sim.rebucket?.(peer);
        }
        // Stage IN PLACE (no far teleport, so the loading veil never re-arms):
        // the mob stands a few yards ahead of the player so its nameplate
        // marker and the frame badge share the shot.
        const mob = [...sim.entities.values()].find(
          (e) => e.kind === 'mob' && e.hostile && !e.dead && e.ownerId === null,
        );
        if (!mob) return { ok: false, reason: 'no hostile mob fixture available' };
        mob.pos.x = p.pos.x + Math.sin(game.input.camYaw) * 6;
        mob.pos.z = p.pos.z + Math.cos(game.input.camYaw) * 6;
        mob.pos.y = sim.groundPos ? sim.groundPos(mob.pos.x, mob.pos.z).y : p.pos.y;
        mob.spawnPos = { ...mob.pos };
        mob.leashAnchor = { ...mob.pos };
        sim.rebucket?.(mob);
        // Star (index 0) on the mob, then target it: the frame badge reads
        // IWorld.markerFor exactly as the nameplate does.
        sim.setMarker(mob.id, 0);
        sim.targetEntity(mob.id);
        return {
          ok: true,
          mobId: mob.id,
          marker: sim.markerFor(mob.id),
          targeted: p.targetId === mob.id,
        };
      });
      if (!staged.ok) throw new Error(staged.reason);
      if (staged.marker !== 0 || !staged.targeted) {
        throw new Error(`raid marker staging failed: ${JSON.stringify(staged)}`);
      }
      await wait(1500);
      // Forming the party opens Loot Settings, and the shore NPC greets on
      // approach; neither is the subject, so hide both before the frame.
      await sweepOverlays(page, 4);
      await page.evaluate(() => {
        for (const id of ['loot-settings-window', 'quest-dialog']) {
          const el = document.getElementById(id);
          if (el instanceof HTMLElement) el.style.display = 'none';
        }
      });
      await wait(500);
      const shown = await page.evaluate(() => {
        const badge = document.querySelector('#tf-raid-marker');
        return badge instanceof HTMLElement && getComputedStyle(badge).display !== 'none';
      });
      if (!shown) throw new Error('target frame raid marker badge is not visible');
      return {};
    },
  },
  {
    key: 'deed-border-picker',
    label: 'Book of Deeds Deed Heraldry seals, materials, and interaction preview',
    when: ['ui/deed_border_view', 'ui/deeds_window'],
    variants: [
      { key: 'desktop', beforeLoad: seedClassicOnLowPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedClassicOnLowPreset },
      { key: 'parchment', beforeLoad: seedParchmentOnLowPreset },
    ],
    async capture(page) {
      const seeded = await page.evaluate(() => {
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        const sim = window.__game?.sim;
        if (!sim) return { ok: false, reason: 'no sim' };
        sim.deedsEarned.set('prog_prestige_10', '2026-08-01');
        sim.deedsEarned.set('dgn_deepward', '2026-08-02');
        sim.deedsEarned.set('col_discovery_250', '2026-08-03');
        sim.deedsEarned.set('col_reliquary_rank_5', '2026-08-04');
        sim.setActiveBorder('col_discovery_250');
        window.__game?.hud?.openDeeds?.('titles');
        return { ok: true };
      });
      if (!seeded.ok) throw new Error(`deed border picker seeding failed: ${seeded.reason}`);
      const opened = await pollForSize(page, '#deeds-window');
      if (!opened) throw new Error('deeds window did not open');
      await page.evaluate(() => {
        document.querySelector('#deeds-window .deeds-borders')?.scrollIntoView({
          block: 'center',
        });
      });
      const previewed = await page.evaluate(() => {
        const sim = window.__game?.sim;
        const option = document.querySelector(
          '#deeds-window [data-border-pick="col_reliquary_rank_5"]',
        );
        if (!sim || !(option instanceof HTMLElement)) {
          return { ok: false, reason: 'heraldry preview option is unavailable' };
        }
        const before = sim.activeBorder;
        option.focus();
        const preview = document.querySelector('#deeds-window .deed-heraldry-preview');
        return {
          ok: true,
          before,
          after: sim.activeBorder,
          previewDeed: preview?.getAttribute('data-preview-deed') ?? null,
          previewBorder: preview?.getAttribute('data-border') ?? null,
        };
      });
      if (!previewed.ok) throw new Error(previewed.reason);
      if (
        previewed.before !== 'col_discovery_250' ||
        previewed.after !== previewed.before ||
        previewed.previewDeed !== 'col_reliquary_rank_5' ||
        previewed.previewBorder !== 'reliquary_gilt'
      ) {
        throw new Error(`Deed Heraldry preview staging failed: ${JSON.stringify(previewed)}`);
      }
      await wait(200);
      return { clip: '#deeds-window' };
    },
  },
  {
    key: 'deeds-fiesta-feat',
    label: 'Book of Deeds: Fiesta deeds marked Feat of Strength on PvP and Sport (#3672 report)',
    // Feat status never moves a deed off its home category shelf
    // (deedDisplayCategory keys only on `category`, not `feat`; the
    // col_reliquary_complete precedent stays on Collection), so the seven
    // pvp_fiesta_* deeds stay on the PvP and Sport tab. The visible change is
    // the feat ribbon chip plus the updated retirement sentence in the desc.
    when: ['sim/content/deeds.ts'],
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page) {
      const opened = await page.evaluate(() => {
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        // The Proving Shore's one-time Ferryman Odo arrival note (the shared
        // Card Duel modal shell, hudChrome.tutorialGreeting), which otherwise
        // pops over the freshly opened Book of Deeds.
        document.querySelector('button.cd-ok[data-close]')?.click();
        const game = window.__game;
        if (!game?.hud) return { ok: false, reason: 'offline world is unavailable' };
        game.hud.openDeeds('pvp');
        return { ok: true };
      });
      if (!opened.ok) return { skip: opened.reason };
      const ready = await pollForSize(page, '#deeds-window');
      if (!ready) return { skip: 'the deeds window never became visible' };
      // The arrival note can render on its own timer after entry, sometimes
      // landing on top of the already-open Book of Deeds; poll for it across
      // a short settle window and dismiss it once, rather than assuming a
      // single early click (before it exists) is enough.
      for (let i = 0; i < 6; i++) {
        const dismissed = await page.evaluate(() => {
          const btn = document.querySelector('button.cd-ok[data-close]');
          if (!(btn instanceof HTMLElement)) return false;
          btn.click();
          return true;
        });
        if (dismissed) break;
        await wait(300);
      }
      const scrolled = await page.evaluate(() => {
        const card = document.querySelector('.deed-card[data-deed="pvp_fiesta_first_bout"]');
        if (!card) return false;
        card.scrollIntoView({ block: 'center' });
        return true;
      });
      if (!scrolled) return { skip: 'the pvp_fiesta_first_bout card is not on the PvP tab' };
      await wait(300);
      return { clip: '#deeds-window' };
    },
  },
  {
    key: 'deeds-vale-cup-feat',
    label: 'Book of Deeds: Vale Cup deeds marked Feat of Strength on Chronicle and PvP and Sport',
    // Feat status never moves a deed off its home category shelf
    // (deedDisplayCategory keys only on `category`, not `feat`; the
    // col_reliquary_complete precedent stays on Collection), so
    // chr_vale_cup_debut stays on Chronicle and the ten pvp_vcup_* deeds stay
    // on the PvP and Sport tab. The visible change is the feat ribbon chip
    // plus the updated retirement sentence in the desc.
    when: ['sim/content/deeds.ts'],
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page) {
      const opened = await page.evaluate(() => {
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        // The Proving Shore's one-time Ferryman Odo arrival note (the shared
        // Card Duel modal shell, hudChrome.tutorialGreeting), which otherwise
        // pops over the freshly opened Book of Deeds.
        document.querySelector('button.cd-ok[data-close]')?.click();
        const game = window.__game;
        if (!game?.hud) return { ok: false, reason: 'offline world is unavailable' };
        game.hud.openDeeds('pvp');
        return { ok: true };
      });
      if (!opened.ok) return { skip: opened.reason };
      const ready = await pollForSize(page, '#deeds-window');
      if (!ready) return { skip: 'the deeds window never became visible' };
      // The arrival note can render on its own timer after entry, sometimes
      // landing on top of the already-open Book of Deeds; poll for it across
      // a short settle window and dismiss it once, rather than assuming a
      // single early click (before it exists) is enough.
      for (let i = 0; i < 6; i++) {
        const dismissed = await page.evaluate(() => {
          const btn = document.querySelector('button.cd-ok[data-close]');
          if (!(btn instanceof HTMLElement)) return false;
          btn.click();
          return true;
        });
        if (dismissed) break;
        await wait(300);
      }
      const scrolled = await page.evaluate(() => {
        const card = document.querySelector('.deed-card[data-deed="pvp_vcup_wins_25"]');
        if (!card) return false;
        card.scrollIntoView({ block: 'center' });
        return true;
      });
      if (!scrolled) return { skip: 'the pvp_vcup_wins_25 card is not on the PvP tab' };
      await wait(300);
      return { clip: '#deeds-window' };
    },
  },
  {
    key: 'inspect-border-cartouche',
    label: 'Inspect Deed Heraldry banner: seal, motif pattern, title, and granting deed',
    when: ['ui/deed_border_view', 'ui/inspect_window', 'ui/inspect_view', 'styles/shell.css'],
    variants: [
      { key: 'desktop', beforeLoad: seedClassicOnLowPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedClassicOnLowPreset },
      { key: 'parchment', beforeLoad: seedParchmentOnLowPreset },
    ],
    async capture(page) {
      const seeded = await page.evaluate(`(async () => {
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        const sim = window.__game?.sim;
        if (!sim) return { ok: false, reason: 'no sim' };
        const mod = await import('/src/sim/content/reliquary.ts');
        for (const pageDef of mod.RELIQUARY_PAGES) {
          for (const relic of pageDef.relics) {
            if (relic.kind === 'item') sim.primary.deedStats.itemsDiscovered.add(relic.itemId);
          }
        }
        sim.deedsEarned.set('col_reliquary_rank_5', '2026-08-01');
        sim.setActiveBorder('col_reliquary_rank_5');
        sim.deedsEarned.set('prog_grandmaster_armorcrafting', '2026-08-02');
        sim.setActiveTitle('prog_grandmaster_armorcrafting');
        window.__game.hud.openInspect(sim.playerId);
        const meta = sim.players?.get?.(sim.playerId);
        return {
          ok: true,
          border: meta?.activeBorder ?? null,
          title: meta?.activeTitle ?? null,
        };
      })()`);
      if (!seeded.ok) throw new Error(`inspect cartouche seeding failed: ${seeded.reason}`);
      if (
        seeded.border !== 'col_reliquary_rank_5' ||
        seeded.title !== 'prog_grandmaster_armorcrafting'
      ) {
        throw new Error(`inspect Deed Heraldry staging failed: ${JSON.stringify(seeded)}`);
      }
      const opened = await pollForSize(page, '#inspect-window');
      if (!opened) throw new Error('inspect window did not open');
      return { clip: '#inspect-window' };
    },
  },
  {
    key: 'cheater-mark',
    label: 'Operator Cheater tag: own plate, a peer plate, the target frame, and the debuff',
    // Narrow on purpose: only this feature touches src/sim/moderation or
    // src/ui/cheater_tag, so the pair of shots below is the whole evidence for
    // it and no unrelated diff pays for the run.
    when: ['sim/moderation', 'ui/cheater_tag'],
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page) {
      // Brand BOTH the viewer and a staged peer, then target the peer: one full
      // frame then carries every surface the tag reaches (the peer's overhead
      // plate, the viewer's own plate, the target frame's name line, and the
      // countdown debuff on the viewer's own bar).
      //
      // setCheaterMark is the REAL operator entry point (the server calls
      // exactly this on a sanction and at join restore), so the frame shows what
      // a marked account actually looks like, not a hand-stamped flag.
      const staged = await page.evaluate(() => {
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        if (!game || !sim || !player) return { ok: false, reason: 'offline world is unavailable' };
        if (typeof sim.setCheaterMark !== 'function') {
          return { ok: false, reason: 'sim.setCheaterMark is unavailable' };
        }
        const peerId = sim.addPlayer('mage', 'Aldwin');
        const peer = sim.entities.get(peerId);
        if (!peer) return { ok: false, reason: 'peer spawn failed' };
        peer.level = 18;
        // In front of the camera's focal point (the player-tooltip recipe's
        // placement): the renderer sits the camera behind the player along the
        // opposite of this vector, so the peer's plate faces us.
        peer.pos.x = player.pos.x + Math.sin(game.input.camYaw) * 4;
        peer.pos.z = player.pos.z + Math.cos(game.input.camYaw) * 4;
        const threeHours = 3 * 60 * 60;
        sim.setCheaterMark(threeHours, peerId);
        sim.setCheaterMark(threeHours);
        sim.targetEntity(peerId);
        return {
          ok: true,
          peerId,
          peerMarked: peer.cheaterMark === true,
          selfMarked: player.cheaterMark === true,
          debuffed: player.auras.some((a) => a.id === 'cheater_mark'),
          targeted: player.targetId === peerId,
        };
      });
      if (!staged.ok) throw new Error(staged.reason);
      // Gate on the SANCTION being applied, never on the tag being rendered:
      // this same recipe shoots the BEFORE frame on a build where the sim core
      // exists and no client surface renders it yet.
      if (!staged.peerMarked || !staged.selfMarked || !staged.debuffed || !staged.targeted) {
        throw new Error(`cheater mark staging failed: ${JSON.stringify(staged)}`);
      }
      // The plate repaints on the nameplate cadence, not per frame.
      await wait(1500);
      return {};
    },
  },
  {
    key: 'deed-unlock-banner',
    label: 'Deed unlock banner (its own plate, not the level-up gold text)',
    when: ['ui/deeds_view', 'ui/deed_tracker', 'styles/hud.css'],
    // Drives the REAL earned moment (Hud.handleDeedUnlocks -> the pure
    // buildDeedUnlockPlan -> showBanner), never showBanner directly, so the
    // capture exercises the actual paint path including the variant argument.
    // prog_first_steps is the level-2 deed, i.e. exactly the one that used to
    // fire looking identical to the level-up banner it shares an element with.
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      await page.evaluate(() => {
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        window.__game?.hud?.handleDeedUnlocks?.([{ deedId: 'prog_first_steps' }]);
      });
      // The banner holds for 2600 ms before it starts fading; shoot inside it.
      await wait(500);
      const shown = await page.evaluate(() => {
        const el = document.querySelector('#banner');
        return !!el && el.style.opacity === '1' && (el.textContent ?? '').length > 0;
      });
      return shown ? { clip: '#banner' } : {};
    },
  },
  {
    key: 'deed-chat-link-lines',
    label: 'Chat: deed unlock and broadcast announcements carry a clickable deed link',
    when: ['ui/hud/chat/deed_chat_line', 'ui/deeds_window', 'ui/deeds_view'],
    // Drives the REAL earned moment (handleDeedUnlocks) plus the guild
    // broadcast event arm, so the capture exercises the actual splice path
    // (logNodes -> deed_chat_line), then shoots the chat pane with both
    // announcement lines in it. The same recipe shoots the BEFORE (plain
    // text) frame: the gate below counts lines, not links.
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      await page.evaluate(() => {
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        const hud = window.__game?.hud;
        hud?.handleDeedUnlocks?.([{ deedId: 'prog_first_steps' }]);
        hud?.handleEvents?.([
          { type: 'deedBroadcast', characterName: 'Hilda', deedId: 'cmb_first_blood' },
        ]);
      });
      await wait(400);
      // Mobile: the chat pane sits behind the Chat button; tap it open first.
      await page.evaluate(() => {
        const wrap = document.querySelector('#chatlog-wrap');
        const hidden = !(wrap instanceof HTMLElement) || wrap.offsetParent === null;
        if (hidden) document.querySelector('#mobile-chat')?.click();
      });
      await wait(400);
      const shown = await page.evaluate(
        () => document.querySelectorAll('#chatlog > div').length >= 2,
      );
      return shown ? { clip: '#chatlog-wrap' } : {};
    },
  },
  {
    key: 'deed-recent-strip-jump',
    label: 'Book of Deeds: clickable recent strip and the jump-to-card spotlight',
    when: ['ui/hud/chat/deed_chat_line', 'ui/deeds_window', 'ui/deeds_view'],
    // Seed two earned deeds, fire the real unlock drain (which also feeds the
    // session recency order), then activate the newest chat deed link with a
    // real click so the Book opens through openWithDeed: category switched,
    // card scrolled and flashed, the recent strip rendered as jump buttons.
    // On the BEFORE build no link exists, so the recipe falls back to a plain
    // openDeeds and shoots the old non-clickable strip.
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      await page.evaluate(() => {
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        const game = window.__game;
        if (!game?.sim || !game.hud) return;
        game.sim.deedsEarned.set('cmb_first_blood', '2026-08-01');
        game.sim.deedsEarned.set('prog_first_steps', '2026-08-03');
        game.hud.handleDeedUnlocks([{ deedId: 'cmb_first_blood' }, { deedId: 'prog_first_steps' }]);
      });
      await wait(300);
      let opened = false;
      for (let attempt = 0; attempt < 3 && !opened; attempt++) {
        await page.evaluate(() => {
          const links = document.querySelectorAll('#chatlog .chat-deed-link');
          const last = links[links.length - 1];
          if (last instanceof HTMLElement) last.click();
          else window.__game?.hud?.openDeeds?.();
        });
        opened = await pollForSize(page, '#deeds-window', 10, 500);
      }
      if (!opened) throw new Error('deeds window did not open');
      await wait(400);
      return { clip: '#deeds-window' };
    },
  },
  {
    key: 'worn-enchant-tooltip',
    label: 'Paperdoll tooltip after enchanting the WORN piece in place',
    when: ['professions/enchanting', 'ui/hud/professions/enchant_apply_view'],
    // Equip a plain sword, apply an enchant to it IN PLACE (the worn arm), then
    // hover its paperdoll row: the enchanted marker and the green bonus stat line
    // read off equippedInstances without the piece ever leaving the slot. Full
    // frame, since the tooltip renders beside the window and one selector cannot
    // union the two rects.
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      const staged = await page.evaluate(() => {
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        const sim = window.__game?.sim;
        if (!sim?.player) return { ok: false, reason: 'offline world unavailable' };
        sim.addItem('eastbrook_arming_sword', 1);
        sim.equipItemToSlot('eastbrook_arming_sword', 'mainhand');
        sim.addItem('arcane_dust', 5);
        // The command entry point, exactly what the picker's worn row dispatches
        // (never a hand-written payload): item id, enchant id, worn slot.
        sim.applyEnchant('eastbrook_arming_sword', 'enchant_weapon_might', 'mainhand');
        return { ok: true };
      });
      if (!staged.ok) throw new Error(staged.reason);
      await page.evaluate(() => {
        const el = document.querySelector('#char-window');
        if (el) el.style.display = 'none';
        window.__game?.hud?.toggleChar?.();
      });
      if (!(await pollForSize(page, '#char-window')))
        throw new Error('character window did not open');
      const shown = await page.evaluate(() => {
        const banner = document.querySelector('#banner');
        if (banner) banner.style.opacity = '0';
        // Real focus fires attachTooltip's focusin arm, the sturdier headless
        // trigger (the masterwork-tooltip target's precedent).
        const row = [...document.querySelectorAll('#char-window [data-equip-slot]')].find(
          (r) => r.getAttribute('data-equip-slot') === 'mainhand',
        );
        if (!row) return false;
        row.focus?.();
        row.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false }));
        return true;
      });
      if (!shown) throw new Error('no mainhand paperdoll row to hover');
      await wait(500);
      return { clip: '#ui' };
    },
  },
  {
    key: 'social-window',
    label: 'Social window (Friends tab, landscape layout)',
    when: ['ui/social_window'],
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      await page.evaluate(() => {
        const el = document.querySelector('#social-window');
        if (el) el.classList.remove('open');
        window.__game?.hud?.toggleSocial?.();
      });
      const open = await pollForSize(page, '#social-window');
      return open ? { clip: '#social-window' } : {};
    },
  },
  {
    key: 'graphics-options-shadow-dial',
    label: 'Graphics options panel (Shadow Quality dial)',
    when: ['ui/options_view'],
    variants: [{ key: 'desktop' }],
    async capture(page) {
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        const hud = window.__game?.hud;
        if (!hud) return;
        const win = document.querySelector('#options-menu');
        if (win && getComputedStyle(win).display !== 'none') hud.toggleOptionsMenu();
        hud.toggleOptionsMenu();
        document.querySelector('#options-menu .opt-btn[data-menu-action="graphics"]')?.click();
      });
      const open = await pollForSize(page, '#options-menu .set-rows');
      if (!open) return {};
      // Bring the lighting dial card (Shadow Quality row) into the clip.
      await page.evaluate(() => {
        document
          .querySelector('[data-focus-key="shadowQuality:1"]')
          ?.scrollIntoView({ block: 'center' });
      });
      return { clip: '#options-menu' };
    },
  },
  {
    key: 'graphics-options-frame-rate-limit',
    label: 'Graphics options panel (System card, Frame Rate Limit row)',
    when: ['game/frame_rate_cap_setting', 'game/frame_cadence'],
    variants: [
      { key: 'desktop', beforeLoad: frameRateLimitSeed },
      { key: 'mobile', mobile: true, beforeLoad: frameRateLimitSeed },
    ],
    async capture(page) {
      await dismissArrivalGreeting(page);
      // The row states what the limit does on the display as measured, and the
      // reading needs a few seconds of frames before it exists.
      await wait(4000);
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        const hud = window.__game?.hud;
        if (!hud) return;
        const win = document.querySelector('#options-menu');
        if (win && getComputedStyle(win).display !== 'none') hud.toggleOptionsMenu();
        hud.toggleOptionsMenu();
        document.querySelector('#options-menu .opt-btn[data-menu-action="graphics"]')?.click();
      });
      const open = await pollForSize(page, '#options-menu .set-rows');
      if (!open) return {};
      // On a base without the row the System card itself is the "before".
      await page.evaluate(() => {
        const row =
          document.querySelector('[data-focus-key="frameRateCap:0"]') ??
          document.querySelector('[data-focus-key="browserEffects:0"]');
        row?.scrollIntoView({ block: 'center' });
      });
      await wait(300);
      return { clip: '#options-menu' };
    },
  },
  {
    key: 'controller-options-button-layout',
    label: 'Controller options panel (remapped face-button layout)',
    when: ['ui/options_window', 'game/gamepad_bindings', 'game/gamepad_map'],
    variants: [
      { key: 'desktop', beforeLoad: controllerRemapSeed },
      { key: 'mobile', mobile: true, beforeLoad: controllerRemapSeed },
    ],
    async capture(page) {
      // Fresh offline characters can surface the one-time greeting after the
      // shared entry helper has returned. Close both its choice and note forms
      // through their real buttons so they cannot cover the settings evidence.
      await pollForSize(page, '#tutorial-greeting', 32, 250);
      for (let i = 0; i < 3; i++) {
        await page.evaluate(() => {
          const greeting = document.querySelector('#tutorial-greeting');
          const close = greeting?.querySelector('[data-close], [data-skip]');
          if (close instanceof HTMLElement) close.click();
        });
        await wait(300);
      }
      await page.evaluate(() => {
        const hud = window.__game?.hud;
        if (!hud) return;
        const win = document.querySelector('#options-menu');
        if (win && getComputedStyle(win).display !== 'none') hud.toggleOptionsMenu();
        hud.toggleOptionsMenu();
        document.querySelector('#options-menu .opt-btn[data-menu-action="controller"]')?.click();
      });
      const open = await pollForSize(page, '#options-menu .set-rows');
      if (!open) return {};
      await page.evaluate(() => {
        const heading = document.querySelector('#options-menu .kb-cat');
        const cross = document.querySelector('#options-menu [aria-label="Cross"]');
        if (heading) heading.scrollIntoView({ block: 'start' });
        else if (cross) cross.closest('.set-row')?.scrollIntoView({ block: 'start' });
      });
      return { clip: '#options-menu' };
    },
  },
  {
    key: 'interface-options-tabs',
    label: 'Interface options panel (four-tab split)',
    when: ['ui/options_window', 'ui/options_view'],
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      await page.evaluate(() => {
        const hud = window.__game?.hud;
        if (!hud) return;
        // Land on a fresh main menu, then route to the Interface sub-panel. The
        // main menu lists Key Bindings, Controller, Graphics, Interface, Audio,
        // Performance, [Report a Bug (online only)], Log Out, Return; offline has
        // no bug-report row, so Interface is the fourth button.
        const win = document.querySelector('#options-menu');
        if (win && getComputedStyle(win).display !== 'none') hud.toggleOptionsMenu();
        hud.toggleOptionsMenu();
        document.querySelector('#options-menu .opt-btn[data-menu-action="interface"]')?.click();
      });
      const open = await pollForSize(page, '#options-menu .set-rows');
      return open ? { clip: '#options-menu' } : {};
    },
  },
  {
    // Interface > Frames: the Player / Target Health Text choice rows (and the
    // fifth "Current / Max (Percent)" mode) the unit frames now share with the
    // party frames.
    key: 'interface-options-unit-frame-health-text',
    label: 'Interface options panel: Player / Target Health Text rows',
    when: ['ui/hud_frames'],
    variants: [{ key: 'desktop' }],
    async capture(page) {
      await page.evaluate(() => {
        const hud = window.__game?.hud;
        if (!hud) return;
        document.getElementById('tutorial-greeting')?.remove();
        const win = document.querySelector('#options-menu');
        if (win && getComputedStyle(win).display !== 'none') hud.toggleOptionsMenu();
        hud.toggleOptionsMenu();
        document.querySelector('#options-menu .opt-btn[data-menu-action="interface"]')?.click();
      });
      let open = await pollForSize(page, '#options-menu .set-rows');
      if (!open) return {};
      // The Frames tab is the second tab of the Interface strip.
      await page.evaluate(() => {
        const tabs = Array.from(document.querySelectorAll('#options-menu .opt-tab'));
        tabs[1]?.click();
      });
      open = await pollForSize(page, '[data-focus-key="playerFrameHealthText:0"]');
      if (!open) return {};
      await page.evaluate(() => {
        document.getElementById('tutorial-greeting')?.remove();
        document
          .querySelector('[data-focus-key="playerFrameHealthText:0"]')
          ?.closest('.set-row')
          ?.scrollIntoView({ block: 'center' });
      });
      return { clip: '#options-menu' };
    },
  },
  {
    // A player's composed (authored) face in every frame that holds a player,
    // not only the player's own: the target frame (self-targeted, the offline
    // world has no peers) and the player menu's title chip beside the player
    // frame, then the Inspect card's turntable. The look is seeded before boot
    // and made deliberately unlike the stock warrior art (female body, dark
    // skin, violet hair) so the composed face and the class headshot cannot be
    // mistaken for each other in the frame.
    key: 'composed-player-portraits',
    label: 'Composed player face in the target frame, the player menu chip and the Inspect card',
    when: ['ui/player_portrait_core', 'ui/unit_portrait_painter', 'ui/portrait_chip'],
    variants: [
      { key: 'frames', beforeLoad: seedComposedLookOnLowPreset },
      { key: 'inspect', beforeLoad: seedComposedLookOnLowPreset, clip: '#inspect-window' },
    ],
    async capture(page, variant) {
      await sweepOverlays(page);
      const staged = await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        const p = sim?.player;
        if (!game || !sim || !p) return { ok: false, reason: 'offline world is unavailable' };
        if (!p.modularAppearance) {
          return { ok: false, reason: 'the seeded look did not reach the offline player' };
        }
        // The target frame holds a PLAYER only when one is targeted; self is the
        // one player an offline world has (the F1 targetSelf keybind's path).
        sim.targetEntity(p.id);
        return { ok: true, targeted: p.targetId === p.id };
      });
      if (!staged.ok) throw new Error(staged.reason);
      if (!staged.targeted) throw new Error('self-target did not take');
      // The composed portrait is captured off the frame that asks for it and
      // lands a beat later (longer under software GL); give it room.
      await wait(5000);
      await sweepOverlays(page, 4);
      if (variant.key === 'inspect') {
        await page.evaluate(() => {
          const game = window.__game;
          game.hud.openInspect(game.sim.player.id);
        });
        if (!(await pollForSize(page, '#inspect-window'))) {
          throw new Error('inspect window did not open');
        }
        await wait(2500);
        return { clip: variant.clip };
      }
      // The player menu opens above the frames so its chip shares the region
      // with the player frame and the target frame.
      const region = await page.evaluate(() => {
        const game = window.__game;
        const p = game.sim.player;
        const frame = document.getElementById('player-frame').getBoundingClientRect();
        game.hud.openContextMenu(p.id, p.name, Math.round(frame.left), Math.round(frame.top - 260));
        const rects = ['#player-frame', '#target-frame', '#ctx-menu']
          .map((sel) => document.querySelector(sel)?.getBoundingClientRect())
          .filter((r) => r && r.width > 0 && r.height > 0);
        const x0 = Math.min(...rects.map((r) => r.left));
        const y0 = Math.min(...rects.map((r) => r.top));
        const x1 = Math.max(...rects.map((r) => r.right));
        const y1 = Math.max(...rects.map((r) => r.bottom));
        return { x: x0, y: y0, width: x1 - x0, height: y1 - y0, count: rects.length };
      });
      if (region.count < 3) throw new Error('player menu or a unit frame is not visible');
      await wait(800);
      return { clip: region };
    },
  },
  {
    // The player and target frames printing the "Current / Max (Percent)" mode
    // (seeded through the persisted settings), against a living mob.
    key: 'unit-frame-health-text-percent',
    label: 'Player and target frames: Current / Max (Percent) health text',
    when: ['ui/hud_frames'],
    variants: [
      { key: 'player-frame', beforeLoad: seedHealthTextPercentMode, clip: '#player-frame' },
      { key: 'target-frame', beforeLoad: seedHealthTextPercentMode, clip: '#target-frame' },
    ],
    async capture(page, variant) {
      const staged = await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.getElementById('tutorial-greeting')?.remove();
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        if (!game || !sim || !player) return { ok: false };
        const win = document.querySelector('#options-menu');
        if (win && getComputedStyle(win).display !== 'none') game.hud.toggleOptionsMenu();
        // Nearest living mob, skipping the practice effigies (the sim refills them
        // every tick, which would pin the percent at 100%).
        let mob = null;
        let best = Infinity;
        for (const e of sim.entities.values()) {
          if (e.kind !== 'mob' || e.hp <= 0 || e.id === player.id) continue;
          if (/dummy|effigy/i.test(e.templateId ?? '')) continue;
          const d = (e.pos.x - player.pos.x) ** 2 + (e.pos.z - player.pos.z) ** 2;
          if (d < best) {
            best = d;
            mob = e;
          }
        }
        if (!mob) return { ok: false };
        player.targetId = mob.id;
        window.__healthTextShotMob = mob;
        return { ok: true };
      });
      if (!staged.ok) return {};
      await wait(600);
      // Off-full values so the percent is visibly not 100%, written right before
      // the shutter (a training effigy refills itself between ticks).
      await page.evaluate(() => {
        const player = window.__game?.sim?.player;
        const mob = window.__healthTextShotMob;
        if (mob) mob.hp = Math.max(1, Math.round(mob.maxHp * 0.62));
        if (player) player.hp = Math.max(1, Math.round(player.maxHp * 0.87));
      });
      await wait(120);
      return { clip: variant.clip };
    },
  },
  {
    key: 'interface-options-confirm-vendor-sell',
    label: 'Interface options panel: new "Confirm Before Selling" toggle',
    when: ['ui/options_view', 'game/settings'],
    variants: [{ key: 'desktop' }],
    async capture(page) {
      await page.evaluate(() => {
        const hud = window.__game?.hud;
        if (!hud) return;
        // Clear any zone-greeting note an earlier target's teleport left up;
        // incidental to this shot and would otherwise sit on top of it.
        document.getElementById('tutorial-greeting')?.remove();
        const win = document.querySelector('#options-menu');
        if (win && getComputedStyle(win).display !== 'none') hud.toggleOptionsMenu();
        hud.toggleOptionsMenu();
        document.querySelector('#options-menu .opt-btn[data-menu-action="interface"]')?.click();
      });
      const open = await pollForSize(page, '#options-menu .set-rows');
      if (!open) return {};
      await page.evaluate(() => {
        document.getElementById('tutorial-greeting')?.remove();
        document
          .querySelector('[data-setting-key="confirmVendorSell"]')
          ?.scrollIntoView({ block: 'center' });
      });
      return { clip: '#options-menu' };
    },
  },
  {
    // The Key Bindings panel's keyboard overview: the live board coloured by
    // category, the option rows under it, and the Hotkey Setup export row at
    // the foot. Falls back to the plain panel on a base without the board, so
    // a before shot still frames the same window.
    key: 'keybinds-keyboard-overview',
    label: 'Key Bindings panel: keyboard overview, options and Hotkey Setup row',
    when: ['ui/keyboard_map', 'ui/keybind_transfer', 'ui/keyboard_layout_pref'],
    variants: [{ key: 'desktop' }],
    async capture(page) {
      await page.evaluate(() => {
        const hud = window.__game?.hud;
        if (!hud) return;
        const win = document.querySelector('#options-menu');
        if (win && getComputedStyle(win).display !== 'none') hud.toggleOptionsMenu();
        hud.toggleOptionsMenu();
        document.querySelector('#options-menu .opt-btn[data-menu-action="keybinds"]')?.click();
      });
      const open = await pollForSize(page, '#options-menu .kb-actionbar-edit');
      const board = await pollForSize(page, '#options-menu .kbm-key', 6);
      await dismissArrivalGreeting(page);
      // The panel outgrows the capture viewport, so clip the overview section
      // itself (the board, its legend and option rows); a base without the
      // board frames the whole panel instead.
      if (!open) return {};
      return board ? { clip: '#options-menu .kbm' } : { clip: '#options-menu' };
    },
  },
  {
    // The Hotkey Setup export pane open on the Key Bindings panel: the code box
    // with its Copy button (text based, no file).
    key: 'keybinds-hotkey-setup-export',
    label: 'Key Bindings panel: Hotkey Setup export code',
    when: ['ui/keybind_transfer'],
    variants: [{ key: 'desktop' }],
    async capture(page) {
      await page.evaluate(() => {
        const hud = window.__game?.hud;
        if (!hud) return;
        const win = document.querySelector('#options-menu');
        if (win && getComputedStyle(win).display !== 'none') hud.toggleOptionsMenu();
        hud.toggleOptionsMenu();
        document.querySelector('#options-menu .opt-btn[data-menu-action="keybinds"]')?.click();
      });
      const open = await pollForSize(page, '#options-menu .kb-transfer .set-toggle');
      if (!open) return {};
      await page.evaluate(() => {
        document.querySelector('#options-menu .kb-transfer .set-toggle')?.click();
      });
      await pollForSize(page, '#options-menu .kb-transfer .transfer-code');
      await dismissArrivalGreeting(page);
      // The row sits at the foot of a panel taller than the viewport: clip it.
      return { clip: '#options-menu .kb-transfer' };
    },
  },
  {
    // The keyboard overview popped out into its own movable window over the
    // world (the menu closes).
    key: 'keybinds-keyboard-popout',
    label: 'Keyboard overview pop-out window',
    when: ['ui/keyboard_map_window'],
    variants: [{ key: 'desktop' }],
    async capture(page) {
      await page.evaluate(() => {
        const hud = window.__game?.hud;
        if (!hud) return;
        const win = document.querySelector('#options-menu');
        if (win && getComputedStyle(win).display !== 'none') hud.toggleOptionsMenu();
        hud.toggleOptionsMenu();
        document.querySelector('#options-menu .opt-btn[data-menu-action="keybinds"]')?.click();
      });
      const ready = await pollForSize(page, '#options-menu .kbm-popout');
      if (!ready) return {};
      await page.evaluate(() => document.querySelector('#options-menu .kbm-popout')?.click());
      const open = await pollForSize(page, '#keyboard-map-window .kbm-key');
      await dismissArrivalGreeting(page);
      return open ? { clip: '#keyboard-map-window' } : {};
    },
  },
  {
    // The Game Menu's Import / Export sub-panel: the Full Settings row with its
    // export code open.
    key: 'options-import-export',
    label: 'Game Menu: Import / Export Settings panel with the full settings code',
    when: ['ui/settings_transfer'],
    variants: [{ key: 'desktop' }],
    async capture(page) {
      await page.evaluate(() => {
        const hud = window.__game?.hud;
        if (!hud) return;
        const win = document.querySelector('#options-menu');
        if (win && getComputedStyle(win).display !== 'none') hud.toggleOptionsMenu();
        hud.toggleOptionsMenu();
        // The entry sits between Performance Overlay and Wiki; find it by its
        // transfer panel rather than a fixed index.
        const buttons = Array.from(document.querySelectorAll('#options-menu .opt-btn'));
        const entry = buttons.find((b) => /Import/.test(b.textContent ?? ''));
        entry?.click();
      });
      const open = await pollForSize(page, '#options-menu .transfer-body .set-toggle', 6);
      if (!open) return {};
      await page.evaluate(() =>
        document.querySelector('#options-menu .transfer-body .set-toggle')?.click(),
      );
      await pollForSize(page, '#options-menu .transfer-body .transfer-code');
      await dismissArrivalGreeting(page);
      return { clip: '#options-menu' };
    },
  },
  {
    // The on-bar key-binding mode's conflict prompt: a slot selected, a key
    // another action already holds pressed, the are-you-sure dialog up.
    key: 'actionbar-keybind-conflict',
    label: 'On-bar key-binding mode: key already bound prompt',
    when: ['ui/hud/action_bar/action_bar_bind_controller'],
    variants: [{ key: 'desktop' }],
    async capture(page) {
      await page.evaluate(() => {
        const hud = window.__game?.hud;
        if (!hud) return;
        const win = document.querySelector('#options-menu');
        if (win && getComputedStyle(win).display !== 'none') hud.toggleOptionsMenu();
        hud.toggleOptionsMenu();
        document.querySelector('#options-menu .opt-btn[data-menu-action="keybinds"]')?.click();
      });
      await pollForSize(page, '#options-menu .kb-actionbar-edit');
      await page.evaluate(() => document.querySelector('.kb-actionbar-edit')?.click());
      const open = await pollForSize(page, '#actionbar-bind-banner');
      if (!open) return {};
      await page.evaluate(() => {
        document.querySelectorAll('#actionbar .action-btn')[3]?.click();
      });
      await wait(300);
      // W is Move Forward by default: pressing it for a bar slot raises the prompt.
      await page.keyboard.press('KeyW');
      const prompt = await pollForSize(page, '#confirm-dialog', 6);
      await dismissArrivalGreeting(page);
      return prompt ? { clip: '#confirm-dialog' } : {};
    },
  },
  {
    // The three alternative proc-notification channels the Auras panel can route a
    // spell to: the hotbar ready glow, the reticle tick ring, and rumble. Drives
    // the real controls and then holds a live proc so the glow and a lit tick are
    // both on screen at the shutter.
    key: 'proc-signal-channels',
    label: 'Aura proc channels: hotbar glow and reticle tick, live',
    when: ['ui/reticle_ticks', 'ui/proc_ready_glow_core', 'game/haptic'],
    variants: [{ key: 'desktop' }],
    async capture(page) {
      await page.evaluate(() => {
        const sim = window.__game?.sim;
        const hud = window.__game?.hud;
        if (!sim || !hud) return;
        sim.setPlayerLevel?.(20);
        const win = document.querySelector('#options-menu');
        if (win && getComputedStyle(win).display !== 'none') hud.toggleOptionsMenu();
        hud.toggleOptionsMenu();
        // Auras sits under Overlays; a base commit that predates the Overlays row
        // still lists it on the Game Menu root, so the Overlays click is optional.
        document.querySelector('#options-menu .opt-btn[data-menu-action="overlays"]')?.click();
        document.querySelector('#options-menu .opt-btn[data-menu-action="auras"]')?.click();
      });
      const open = await pollForSize(page, '#options-menu .aura-settings-intro');
      if (!open) return {};
      // Route the first proc to both on-screen channels through the real controls.
      await page.evaluate(() => {
        const rows = Array.from(document.querySelectorAll('#options-menu .set-row'));
        for (const row of rows) {
          const name = row.querySelector('.set-name');
          if (!name) continue;
          const label = (name.textContent || '').trim();
          if (label !== 'Hotbar Glow' && label !== 'Reticle Tick') continue;
          const toggle = row.querySelector('button');
          if (toggle instanceof HTMLButtonElement && !/On/.test(toggle.textContent || '')) {
            toggle.click();
          }
        }
      });
      await wait(200);
      // Keep the panel open and framed on the three new rows: the controls ARE
      // the change, and the lit tick is 3px wide at rest, so a world shot shows
      // a reviewer nothing.
      await page.evaluate(() => {
        const row = Array.from(document.querySelectorAll('#options-menu .set-row')).find(
          (r) => (r.querySelector('.set-name')?.textContent || '').trim() === 'Hotbar Glow',
        );
        row?.scrollIntoView({ block: 'center' });
      });
      await wait(300);
      return { clip: '#options-menu' };
    },
  },
  {
    // The Auras panel, where the Watched Spells picker lets a player put an
    // aura overlay on any known spell that buffs them, on top of the curated
    // class procs. Polls the proc GRID rather than the picker itself, so the
    // same target also captures the BEFORE frame on a base commit that has no
    // picker at all.
    key: 'aura-watchlist',
    label: 'Auras options: the Watched Spells picker above the proc cards',
    when: [
      'ui/aura_watchlist_core',
      'ui/aura_overlay_settings',
      'ui/aura_overlay_controller',
      'ui/aura_overlay_config',
    ],
    variants: [
      // Warrior is the class with the richest AUTHORED proc list, so its frame
      // shows the picker sitting on top of curated cards.
      { key: 'warrior-desktop', charClass: 'warrior', charName: 'Thorgar' },
      // Shaman is the case that motivated the feature: exactly ONE authored proc,
      // so before the picker its Auras panel was nearly empty.
      { key: 'shaman-desktop', charClass: 'shaman', charName: 'Stormcaller' },
      { key: 'shaman-mobile', charClass: 'shaman', charName: 'Stormcaller', mobile: true },
    ],
    async capture(page) {
      await page.evaluate(() => {
        const sim = window.__game?.sim;
        const hud = window.__game?.hud;
        if (!sim || !hud) return;
        // A level-1 spellbook holds almost nothing to watch. setPlayerLevel is the
        // sim's own dev/test level jump: it re-learns the abilities and recalcs
        // stats, so the picker derives from a REAL level-60 spellbook. Setting
        // entity.level directly is not enough, since meta.known is a stored field
        // the level-up path recomputes.
        sim.setPlayerLevel?.(60);
        const win = document.querySelector('#options-menu');
        if (win && getComputedStyle(win).display !== 'none') hud.toggleOptionsMenu();
        hud.toggleOptionsMenu();
        // Auras sits under Overlays; a base commit that predates the Overlays row
        // still lists it on the Game Menu root, so the Overlays click is optional.
        document.querySelector('#options-menu .opt-btn[data-menu-action="overlays"]')?.click();
        document.querySelector('#options-menu .opt-btn[data-menu-action="auras"]')?.click();
      });
      // Poll the panel INTRO, not the proc grid: a class with no authored proc
      // (Shaman, the case this feature exists for) renders no grid at all, and a
      // base commit with no picker renders only the intro. The intro is the one
      // node present in every arm, so one target covers before and after.
      const open = await pollForSize(page, '#options-menu .aura-settings-intro');
      if (!open) return {};
      // Pick two spells, so the frame shows both chip states and the cards the
      // picks add. Driving the real chip click, not the controller hook.
      //
      // Drive to a TARGET STATE rather than blind-toggling. The watchlist is
      // persisted per character (localStorage, key woc_aura_overlays:<class>:<name>),
      // so the shaman-desktop variant's pick is still stored when shaman-mobile
      // runs against the same browser profile: a bare click there UNWATCHES it and
      // the second frame silently reads "0 watched" with no cards, which is a lie
      // about the feature rather than a fact about it. aria-pressed carries the
      // real state, so only click a chip that is not already pressed. Each call
      // re-reads the list because picking re-renders it.
      const watchChip = (index) =>
        page.evaluate((i) => {
          const chip = Array.from(document.querySelectorAll('.aura-watch-chip'))[i];
          if (chip instanceof HTMLButtonElement && chip.getAttribute('aria-pressed') !== 'true') {
            chip.click();
          }
        }, index);
      await watchChip(0);
      await wait(150);
      await watchChip(2);
      await wait(250);
      // Give the first picked spell an alert sound, so the frame shows the cue
      // picker with its volume slider and preview revealed (they only exist once
      // a cue is chosen).
      await page.evaluate(() => {
        const select = document.querySelector('.aura-sound-select');
        if (!(select instanceof HTMLSelectElement)) return;
        select.value = 'ui_aura_cat_meow';
        select.dispatchEvent(new Event('change'));
      });
      await wait(250);
      // Choosing a cue grows the card, which scrolls the Watched Spells chip row
      // out of frame: the picker IS the feature, so pin the panel back to the top
      // before the shutter.
      await page.evaluate(() => {
        for (const el of document.querySelectorAll('#options-menu, #options-menu *')) {
          if (el instanceof HTMLElement && el.scrollTop > 0) el.scrollTop = 0;
        }
      });
      await wait(200);
      return { clip: '#options-menu' };
    },
  },
  {
    // The Key Bindings panel with the per-slot action-bar rows replaced by a
    // single "Edit action bar keys" entry (issue #1238).
    key: 'actionbar-keybind-menu-entry',
    label: 'Key Bindings menu: single "Edit action bar keys" entry',
    when: ['ui/hud/action_bar/action_bar_bind_core', 'ui/options_window.ts', 'game/keybinds.ts'],
    variants: [{ key: 'desktop' }],
    async capture(page) {
      await page.evaluate(() => {
        const hud = window.__game?.hud;
        if (!hud) return;
        const win = document.querySelector('#options-menu');
        if (win && getComputedStyle(win).display !== 'none') hud.toggleOptionsMenu();
        hud.toggleOptionsMenu();
        document.querySelector('#options-menu .opt-btn[data-menu-action="keybinds"]')?.click();
      });
      const open = await pollForSize(page, '#options-menu .kb-actionbar-edit');
      return open ? { clip: '#options-menu' } : {};
    },
  },
  {
    // Choosing the entry above closes the menu and opens the on-bar mode: a
    // banner over the live action bar, a slot selected and highlighted, and
    // the "press a key" status line (issue #1238).
    key: 'actionbar-keybind-mode-banner',
    label: 'On-bar key-binding mode: banner + a selected slot',
    when: ['ui/hud/action_bar/action_bar_bind_core', 'ui/hud.ts', 'styles/hud.css'],
    variants: [{ key: 'desktop' }],
    async capture(page) {
      await page.evaluate(() => {
        const hud = window.__game?.hud;
        if (!hud) return;
        const win = document.querySelector('#options-menu');
        if (win && getComputedStyle(win).display !== 'none') hud.toggleOptionsMenu();
        hud.toggleOptionsMenu();
        document.querySelector('#options-menu .opt-btn[data-menu-action="keybinds"]')?.click();
      });
      await pollForSize(page, '#options-menu .kb-actionbar-edit');
      await page.evaluate(() => document.querySelector('.kb-actionbar-edit')?.click());
      const open = await pollForSize(page, '#actionbar-bind-banner');
      if (open) {
        await page.evaluate(() => {
          document.querySelectorAll('#actionbar .action-btn')[3]?.click();
        });
        await wait(400);
      }
      return open ? { clip: '#bottom-bar' } : {};
    },
  },
  {
    // Reset (behind a confirm) restores bar 1's defaults and unbinds every
    // other bar; Keybinds.resetSlots() backs it (issue #1238).
    key: 'actionbar-keybind-reset-confirm',
    label: 'On-bar key-binding mode: Reset confirm dialog',
    when: ['ui/hud/action_bar/action_bar_bind_core', 'ui/hud.ts', 'game/keybinds.ts'],
    variants: [{ key: 'desktop' }],
    async capture(page) {
      await page.evaluate(() => {
        const hud = window.__game?.hud;
        if (!hud) return;
        const win = document.querySelector('#options-menu');
        if (win && getComputedStyle(win).display !== 'none') hud.toggleOptionsMenu();
        hud.toggleOptionsMenu();
        document.querySelector('#options-menu .opt-btn[data-menu-action="keybinds"]')?.click();
      });
      await pollForSize(page, '#options-menu .kb-actionbar-edit');
      await page.evaluate(() => document.querySelector('.kb-actionbar-edit')?.click());
      await pollForSize(page, '#actionbar-bind-banner');
      await page.evaluate(() => {
        const buttons = Array.from(document.querySelectorAll('#actionbar-bind-banner button'));
        buttons[0]?.click(); // Reset (Done is the second button)
      });
      const open = await pollForSize(page, '#confirm-dialog');
      return open ? { clip: '#confirm-dialog' } : {};
    },
  },
  {
    // Cheap Trick (rogue row 11) retires Gut Punch's stealth requirement. The
    // bar's usable gate and the tooltip's requirement line both read the
    // RESOLVED ability, so this shoots the talented rogue standing in the open,
    // where the slot must paint live and the tooltip must carry no
    // "Requires stealth" row. Deliberately never enters Duskveil: out of
    // stealth is the entire point of the talent.
    key: 'cheap-trick-gut-punch',
    label: 'Gut Punch out of Duskveil with Cheap Trick: live slot + stealth-free tooltip',
    when: ['ui/hud/action_bar/ability_requirement_keys', 'ui/hud/action_bar/action_bar_view.ts'],
    // Two frames because the two surfaces cannot share one: the tooltip opens
    // OVER the bar, hiding the very slot whose usable state is the other half
    // of the fix.
    variants: [
      { key: 'slot', charClass: 'rogue', charName: 'Sly', beforeLoad: lowGraphicsSeed },
      {
        key: 'tooltip',
        charClass: 'rogue',
        charName: 'Sly',
        hover: true,
        beforeLoad: lowGraphicsSeed,
      },
    ],
    async capture(page, variant) {
      await page.waitForFunction(() => window.__game?.sim?.player, { timeout: 90000 });
      await dismissEntryOverlays(page);
      await page.evaluate(() => {
        const sim = window.__game?.sim;
        const hud = window.__game?.hud;
        sim?.setPlayerLevel?.(20);
        sim?.applyTalents?.({ spec: null, rows: { 11: 'rog_r11_cheap_trick' } });
        hud?.addAbilityToHotbar?.('cheap_shot');
      });
      await wait(800);
      // Levelling to the talent tier fires a run of deed banners over the
      // scene. They are unrelated to this change and would only obscure it.
      await page.evaluate(() => {
        for (const sel of ['#banner', '#quest-banner', '#subzone-banner']) {
          const el = document.querySelector(sel);
          if (el) el.style.display = 'none';
        }
      });
      if (!variant?.hover) return { clip: '#bottom-bar' };
      // Hover through the REAL pointer path so the tooltip is the one a player
      // sees, not a hand-built string (the stack-size-tooltip precedent).
      const hovered = await page.evaluate(() => {
        const slots = [...document.querySelectorAll('#actionbar .action-btn')];
        const btn = slots.find((b) => (b.getAttribute('aria-label') ?? '').includes('Gut Punch'));
        if (!btn) return false;
        const r = btn.getBoundingClientRect();
        for (const type of [
          'pointerenter',
          'pointerover',
          'mouseenter',
          'mouseover',
          'pointermove',
          'mousemove',
        ]) {
          btn.dispatchEvent(
            new MouseEvent(type, {
              bubbles: true,
              clientX: r.left + r.width / 2,
              clientY: r.top + r.height / 2,
            }),
          );
        }
        return true;
      });
      if (!hovered) throw new Error('Gut Punch never reached the action bar');
      await wait(800);
      return { clip: '#tooltip' };
    },
  },
  {
    key: 'guild-roster',
    label: 'Social window: Guild tab roster grouped by online status',
    // Match the SOURCE files (the `.ts` suffix keeps `ui/social_view` from also
    // matching `src/ui/social_view.test.ts`, which classifyDiff treats as non-visual).
    when: ['ui/social_window.ts', 'ui/social_view.ts', 'ui/guild_hide_offline.ts'],
    // Social is an online-only feature, so the offline Sim reports socialInfo=null.
    // Inject a guild fixture through the debug hook (the sanctioned offline-staging
    // fallback), open the social window, and switch to the Guild tab. The
    // `desktop-hidden` variant also engages the hide-offline toggle.
    variants: [
      { key: 'desktop', charName: 'Rueweaver', charClass: 'paladin' },
      { key: 'desktop-hidden', charName: 'Rueweaver', charClass: 'paladin', hide: true },
      { key: 'mobile', charName: 'Rueweaver', charClass: 'paladin', mobile: true },
    ],
    async capture(page, variant) {
      const staged = await page.evaluate(() => {
        const sim = window.__game?.sim;
        if (!sim?.player) return { ok: false, reason: 'offline world is unavailable' };
        const me = sim.player.name;
        const m = (over) => ({
          id: over.id,
          name: over.name,
          cls: over.cls,
          level: over.level,
          realm: 'Aurora',
          online: over.online,
          status: over.status,
          zone: over.zone,
          rank: over.rank ?? 'member',
          lastLogin: over.lastLogin ?? null,
          activeTitle: over.activeTitle ?? null,
          joinedAt: over.joinedAt ?? null,
        });
        // Role staging (one chip per row): the leader and the officer show their
        // rank labels; a regular member shows the tenure tier AS the role
        // (Recruit under 7 days, Member 7 to 29 days, Veteran at 30+). Both
        // groups carry every member tier so one shot shows every arm.
        const day = 24 * 60 * 60 * 1000;
        const now = Date.now();
        // A leaf assignment: socialInfo is typed `null` on the offline Sim, but at
        // runtime it is a plain field the HUD reads through IWorld.
        sim.socialInfo = {
          friends: [],
          blocks: [],
          ignores: [],
          guild: {
            id: 1,
            name: 'Emberwatch Vanguard',
            rank: 'leader',
            members: [
              m({
                id: 1,
                name: me,
                cls: 'paladin',
                level: 60,
                online: true,
                status: 'online',
                zone: 'zone:stormwind',
                rank: 'leader',
                joinedAt: now - 400 * day, // rank label wins: Guild Master
              }),
              m({
                id: 2,
                name: 'Seraphine',
                cls: 'priest',
                level: 58,
                online: true,
                status: 'dungeon',
                zone: 'zone:deadmines',
                rank: 'officer',
                joinedAt: now - 40 * day, // rank label wins: Officer
              }),
              m({
                id: 3,
                name: 'Gorehowl',
                cls: 'warrior',
                level: 55,
                online: true,
                status: 'combat',
                zone: 'zone:elwynn',
                rank: 'member',
                joinedAt: now - 5 * day, // Recruit (under 7 days)
              }),
              // The Member and Veteran tiers ride the SHORT offline names (Wisp,
              // Lyria): an offline row's wide last-seen meta leaves the name span
              // little room, and a long name (Thornbeard) ellipsizes the chip away
              // in either desktop grid column.
              m({
                id: 6,
                name: 'Wisp',
                cls: 'druid',
                level: 22,
                online: false,
                rank: 'member',
                lastLogin: null,
                joinedAt: now - 15 * day, // Member (7 to 29 days)
              }),
              m({
                id: 4,
                name: 'Lyria',
                cls: 'mage',
                level: 44,
                online: false,
                rank: 'member',
                lastLogin: '2026-07-18T20:15:00.000Z',
                joinedAt: now - 120 * day, // Veteran (30 days or more)
              }),
              m({
                id: 5,
                name: 'Thornbeard',
                cls: 'hunter',
                level: 39,
                online: false,
                rank: 'member',
                lastLogin: '2026-07-10T11:00:00.000Z',
                joinedAt: now - 45 * day, // Veteran (name truncates, Lyria shows the chip)
              }),
            ],
          },
        };
        const el = document.querySelector('#social-window');
        if (el) el.classList.remove('open');
        window.__game?.hud?.toggleSocial?.();
        return { ok: true };
      });
      if (!staged.ok) throw new Error(staged.reason);
      const open = await pollForSize(page, '#social-window');
      if (!open) return {};
      // Switch to the Guild tab (the strip fires on data-tab), then drive the
      // hide-offline toggle to the variant's state. The toggle PERSISTS to
      // localStorage, so a click-only "engage" would leak the hidden state from
      // the desktop-hidden variant into the mobile shot (same browser profile);
      // syncing on aria-pressed makes every variant deterministic.
      await page.evaluate((hide) => {
        document.querySelector('.soc-tab[data-tab="guild"]')?.click();
        const toggle = document.querySelector('[data-act="toggle-hide-offline"]');
        const on = toggle?.getAttribute('aria-pressed') === 'true';
        if (hide !== on) toggle?.click();
      }, variant?.hide === true);
      await wait(400);
      // The roster sits below the billboard editor in the scrollable body. On
      // desktop, scroll the first group header into view so both groups' role
      // chips are in frame (Guild Master / Officer / Recruit online, Member /
      // Veteran offline). The short mobile viewport fits only about three rows,
      // so there anchor the LAST ONLINE row (the Recruit) instead: the frame then
      // holds the member-tier run (Recruit / Member / Veteran), the part of the
      // roster the one-chip role change is about.
      await page.evaluate((mobile) => {
        if (mobile) {
          // Anchor the Recruit row's TEXT (skip its top padding) so the ~3-row
          // viewport reaches one line further down, far enough that the first
          // offline Veteran row's name line and chip clear the fold too.
          const body = document.querySelector('#social-window .soc-body');
          const rows = document.querySelectorAll('#social-window .soc-row');
          const row = rows[2];
          if (body && row) {
            const delta = row.getBoundingClientRect().top - body.getBoundingClientRect().top;
            body.scrollTop += delta + 8;
          }
        } else {
          document
            .querySelector('#social-window .soc-group-head')
            ?.scrollIntoView({ block: 'start' });
        }
      }, variant?.mobile === true);
      await wait(300);
      return { clip: '#social-window' };
    },
  },
  {
    key: 'guild-roster-expand',
    label: 'Social window: Guild tab footer (Expand roster beside Disband) and its confirm prompt',
    // Match the SOURCE files (`.ts` suffix, same reason as guild-roster above); the
    // coin-icon readout module renders the confirm prompt's price.
    when: ['ui/social_window.ts', 'ui/money_html.ts'],
    // Social is online-only, so the offline Sim reports socialInfo=null: inject a
    // two-member guild led by the player with a roster page still for sale, so the
    // footer shows Expand roster AND Disband guild on one row. The `confirm`
    // variants then click Expand roster and clip the prompt stack (the price there
    // is the coin-icon readout with bare digits).
    variants: [
      {
        key: 'desktop',
        charName: 'Rueweaver',
        charClass: 'paladin',
        beforeLoad: seedLowGraphicsPreset,
      },
      {
        key: 'desktop-confirm',
        charName: 'Rueweaver',
        charClass: 'paladin',
        confirm: true,
        beforeLoad: seedLowGraphicsPreset,
      },
      {
        key: 'mobile',
        charName: 'Rueweaver',
        charClass: 'paladin',
        mobile: true,
        beforeLoad: seedLowGraphicsPreset,
      },
      {
        key: 'mobile-confirm',
        charName: 'Rueweaver',
        charClass: 'paladin',
        mobile: true,
        confirm: true,
        beforeLoad: seedLowGraphicsPreset,
      },
    ],
    async capture(page, variant) {
      await dismissTutorialGreeting(page);
      // Under load the entry flow can hand over before the offline Sim has a
      // player; give the world a few seconds to appear before staging on it.
      for (let i = 0; i < 20; i++) {
        if (await page.evaluate(() => Boolean(window.__game?.sim?.player))) break;
        await wait(500);
      }
      const staged = await page.evaluate(() => {
        const sim = window.__game?.sim;
        if (!sim?.player) return { ok: false, reason: 'offline world is unavailable' };
        const me = sim.player.name;
        const member = (over) => ({
          realm: 'Aurora',
          status: 'online',
          lastLogin: null,
          activeTitle: null,
          joinedAt: null,
          ...over,
        });
        // A leaf assignment: socialInfo is typed `null` on the offline Sim, but at
        // runtime it is a plain field the HUD reads through IWorld.
        sim.socialInfo = {
          friends: [],
          blocks: [],
          ignores: [],
          guild: {
            id: 1,
            name: 'Emberwatch Vanguard',
            rank: 'leader',
            memberCap: 300,
            // A four-digit page price, so the prompt shows the bare-digit reading.
            nextRosterPrice: 1736 * 10000,
            members: [
              member({
                id: 1,
                name: me,
                cls: 'paladin',
                level: 60,
                online: true,
                zone: 'zone:stormwind',
                rank: 'leader',
              }),
              member({
                id: 2,
                name: 'Seraphine',
                cls: 'priest',
                level: 58,
                online: true,
                zone: 'zone:deadmines',
                rank: 'officer',
              }),
            ],
          },
        };
        const el = document.querySelector('#social-window');
        if (el) el.classList.remove('open');
        window.__game?.hud?.toggleSocial?.();
        return { ok: true };
      });
      if (!staged.ok) throw new Error(staged.reason);
      if (!(await pollForSize(page, '#social-window'))) return {};
      await page.evaluate(() => {
        document.querySelector('.soc-tab[data-tab="guild"]')?.click();
      });
      await wait(400);
      if (!variant?.confirm) return { clip: '#social-window' };
      await page.evaluate(() => {
        document.querySelector('[data-act="guild-expand"]')?.click();
      });
      if (!(await pollForSize(page, '#prompt-stack .prompt'))) {
        return { skip: 'the roster confirm prompt never opened' };
      }
      await wait(300);
      return { clip: '#prompt-stack' };
    },
  },
  {
    key: 'guild-billboard',
    label: 'Social window: Guild tab billboard (officer edit vs member read-only)',
    // Match the SOURCE files (`.ts` suffix, same reason as guild-roster above).
    when: ['ui/social_window.ts', 'ui/social_view.ts'],
    // Same sanctioned offline-staging fallback as guild-roster: inject a guild
    // fixture (now carrying motd/motdSetBy) through the debug hook and open the
    // Guild tab. The officer variant shows the enabled edit input + save button;
    // the member variant shows the disabled input with no save.
    variants: [
      { key: 'desktop-officer', charName: 'Rueweaver', charClass: 'paladin', rank: 'officer' },
      { key: 'desktop-member', charName: 'Rueweaver', charClass: 'paladin', rank: 'member' },
      { key: 'mobile', charName: 'Rueweaver', charClass: 'paladin', rank: 'officer', mobile: true },
    ],
    async capture(page, variant) {
      const staged = await page.evaluate((rank) => {
        const sim = window.__game?.sim;
        if (!sim?.player) return { ok: false, reason: 'offline world is unavailable' };
        const me = sim.player.name;
        const m = (over) => ({
          id: over.id,
          name: over.name,
          cls: over.cls,
          level: over.level,
          realm: 'Aurora',
          online: over.online,
          status: over.status,
          zone: over.zone,
          rank: over.rank ?? 'member',
          lastLogin: over.lastLogin ?? null,
          activeTitle: over.activeTitle ?? null,
        });
        sim.socialInfo = {
          friends: [],
          blocks: [],
          ignores: [],
          guild: {
            id: 1,
            name: 'The Loud Ones',
            rank,
            motd: 'Raid night Friday, 8pm server. Bring flasks. Discord: discord.gg/example',
            motdSetBy: 'Gizzelda',
            members: [
              m({
                id: 1,
                name: me,
                cls: 'paladin',
                level: 60,
                online: true,
                status: 'online',
                zone: 'zone:stormwind',
                rank,
              }),
              m({
                id: 2,
                name: 'Gizzelda',
                cls: 'mage',
                level: 60,
                online: true,
                status: 'dungeon',
                zone: 'zone:deadmines',
                rank: 'leader',
              }),
              m({
                id: 3,
                name: 'Bramble',
                cls: 'druid',
                level: 41,
                online: false,
                rank: 'member',
                lastLogin: '2026-07-15T09:30:00.000Z',
              }),
            ],
            events: [],
          },
        };
        const el = document.querySelector('#social-window');
        if (el) el.classList.remove('open');
        window.__game?.hud?.toggleSocial?.();
        return { ok: true };
      }, variant?.rank ?? 'officer');
      if (!staged.ok) throw new Error(staged.reason);
      const open = await pollForSize(page, '#social-window');
      if (!open) return {};
      await page.evaluate(() => {
        document.querySelector('.soc-tab[data-tab="guild"]')?.click();
      });
      await wait(400);
      return { clip: '#social-window' };
    },
  },
  {
    key: 'guild-login-line',
    label: 'Chat log: guild billboard echoed as a login line (guild channel)',
    when: ['ui/guild_motd_login'],
    // The echo is a value-diffed latch on the Hud slow band reading socialInfo
    // through IWorld, so staging a guild with a MOTD through the debug hook (the
    // same sanctioned offline-staging fallback as guild-roster) fires the real
    // code path: decideGuildMotdLine, the profanity mask, and the guild-channel
    // chat append.
    variants: [
      { key: 'desktop', charName: 'Rueweaver', charClass: 'paladin' },
      { key: 'mobile', charName: 'Rueweaver', charClass: 'paladin', mobile: true },
    ],
    async capture(page, variant) {
      const staged = await page.evaluate(() => {
        const sim = window.__game?.sim;
        if (!sim?.player) return { ok: false, reason: 'offline world is unavailable' };
        sim.socialInfo = {
          friends: [],
          blocks: [],
          ignores: [],
          guild: {
            id: 1,
            name: 'Emberwatch Vanguard',
            rank: 'member',
            motd: 'Raid night Friday, 8pm server. Bring flasks and water.',
            motdSetBy: 'Gizzelda',
            members: [],
            events: [],
          },
        };
        return { ok: true };
      });
      if (!staged.ok) throw new Error(staged.reason);
      // The line lands on the next slow-band pass; give the loop real time.
      await wait(1500);
      if (variant?.mobile) {
        // The touch layout parks the chat panel behind its own button; without
        // this the clip target is not visible and the shot silently falls back
        // to the whole HUD.
        await page.evaluate(() => {
          document
            .getElementById('mobile-chat')
            ?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
        });
        await wait(700);
      }
      // The billboard line is the newest entry; pin the log to its bottom so
      // the short mobile panel does not crop it out of the shot.
      await page.evaluate(() => {
        const log = document.querySelector('#chatlog');
        if (log) log.scrollTop = log.scrollHeight;
      });
      await wait(200);
      return { clip: '#chatlog-wrap' };
    },
  },
  {
    key: 'chat-general-tab',
    label: 'Chat window: General/Chat tab',
    when: ['log_event_route'],
    // Synthesize one entityId-anchored mob combat-flavor 'log' event (routes to the
    // Combat Log tab on this branch, General/Chat before the fix) and one anchorless
    // system 'log' event (always stays in General/Chat) through the real dispatch
    // (hud.handleEvents), then show the General/Chat tab so the routing is visible
    // without needing a live mob fight.
    async capture(page) {
      // Under CPU contention the #ui template clone (and window.__game) can land
      // well after enterOfflineGame's fixed settleMs; wait for it explicitly so
      // this target does not race a slow machine into an empty full-frame shot.
      await pollForSize(page, '#chatlog-wrap', 60, 500);
      await page.evaluate(() => {
        const hud = window.__game?.hud;
        if (!hud) return;
        hud.handleEvents([
          {
            type: 'log',
            text: 'The Greyjaw Ravager flies into a frenzy!',
            color: '#ff7a6a',
            entityId: 999999,
          },
          {
            type: 'log',
            text: 'Talents updated.',
            color: '#ffd100',
            pid: window.__game?.sim?.player?.id,
          },
        ]);
      });
      await wait(300);
      await page.evaluate(() => {
        document
          .querySelector('#chatlog-tabs button[data-tab="all"]')
          ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      await wait(200);
      return { clip: '#chatlog-wrap' };
    },
  },
  {
    key: 'chat-combat-tab',
    label: 'Chat window: Combat Log tab',
    when: ['log_event_route'],
    // Runs on the same page right after chat-general-tab (targets share one browser
    // session in pr_screenshots.mjs), so the two synthetic lines from that capture
    // are still in the log; this just switches to the Combat Log tab to show them.
    async capture(page) {
      await page.evaluate(() => {
        document
          .querySelector('#chatlog-tabs button[data-tab="combat"]')
          ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      await wait(200);
      return { clip: '#chatlog-wrap' };
    },
  },
  {
    key: 'chat-tab-reorder-before',
    label: 'Chat tab strip: World then Guild opened, before reordering (#1365)',
    when: ['ui/hud/chat/chat_channels', 'ui/hud/chat/chat_window_controller'],
    // Opens two channel tabs (World, then Guild) through the real "+" add-channel
    // picker, in that order, so the "before" strip reads World, Guild left to
    // right. chat-tab-reorder-after (next target, same shared page/session) then
    // reorders them and shoots the strip again.
    async capture(page) {
      await pollForSize(page, '#chatlog-wrap', 60, 500);
      for (const action of ['world', 'guild']) {
        await page.evaluate(() => {
          document
            .querySelector('.chat-tab-add')
            ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        });
        await wait(200);
        await page.evaluate((act) => {
          document
            .querySelector(`.ctx-item[data-act="${act}"]`)
            ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        }, action);
        await wait(200);
      }
      await page.evaluate(() => {
        document
          .querySelector('#chatlog-tabs button[data-tab="all"]')
          ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      await wait(200);
      return { clip: '#chatlog-wrap' };
    },
  },
  {
    key: 'chat-tab-reorder-after',
    label: 'Chat tab strip: World moved past Guild via Alt+ArrowRight (#1365)',
    when: ['ui/hud/chat/chat_channels', 'ui/hud/chat/chat_window_controller'],
    // Runs right after chat-tab-reorder-before on the same shared page, so the
    // World/Guild tabs opened there are still present. Drives the real
    // Alt+ArrowRight keyboard reorder path bound on the World tab button (the
    // same reorderChatTabs/persist path a drag uses), so the strip flips to
    // Guild, World.
    async capture(page) {
      await page.evaluate(() => {
        document
          .querySelector('#chatlog-tabs button[data-tab="world"]')
          ?.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'ArrowRight', altKey: true, bubbles: true }),
          );
      });
      await wait(200);
      return { clip: '#chatlog-wrap' };
    },
  },
  {
    key: 'chat-flair-class-color',
    label: 'Chat: class-colored name + verified-streamer badge',
    when: ['ui/hud/chat/chat_line'],
    // Mage: a bright, unmistakably-not-default-white class color, so the
    // before/after class-color diff is obvious at a glance (the default
    // 'warrior' tan reads close to the plain sender-name white already).
    variants: [
      { key: 'desktop', charClass: 'mage', charName: 'Lyravel' },
      { key: 'mobile', charClass: 'mage', charName: 'Lyravel', mobile: true },
    ],
    // Synthesizes one party-channel 'chat' SimEvent, anchored on the real player
    // entity (so its class resolves and the sender name colors accordingly) with
    // a fabricated streamer flair, through the real dispatch (hud.handleEvents).
    // Mirrors the log_event_route targets above: no live second player needed.
    async capture(page, variant) {
      // On mobile the chat log is collapsed behind the overlay toggle (body
      // .mobile-chat-open); a real tap on the chat-open control sets this same
      // class (src/game/mobile_controls.ts), so this reproduces that state
      // directly rather than re-deriving the touch gesture. Also drop the
      // headless-swiftshader GPU notice: it is a capture-environment artifact
      // (no real GPU in CI/headless), not part of what this target shows.
      await page.evaluate(() => {
        document.querySelector('#gpu-notice')?.remove();
      });
      if (variant?.mobile) {
        await page.evaluate(() => document.body.classList.add('mobile-chat-open'));
      }
      await pollForSize(page, '#chatlog-wrap', 60, 500);
      await page.evaluate(() => {
        const hud = window.__game?.hud;
        const sim = window.__game?.sim;
        if (!hud || !sim) return;
        hud.handleEvents([
          {
            type: 'chat',
            channel: 'party',
            from: sim.player?.name ?? 'Zyx',
            fromPid: sim.playerId,
            text: 'checking flair: class-colored name and verified-streamer badge render correctly',
            flair: { links: { twitch: 'https://twitch.tv/zyx' } },
          },
          // A trailing filler line, so the flair line above is not the very
          // bottom row: the mobile chat log fades its bottom-most row under a
          // "more content below" peek gradient (see hud.mobile.css), which
          // would otherwise wash out the exact line this target exists to show.
          { type: 'log', text: 'ready.', color: '#8a8a8a' },
        ]);
      });
      await wait(300);
      await page.evaluate(() => {
        document
          .querySelector('#chatlog-tabs button[data-tab="all"]')
          ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      await wait(200);
      return { clip: '#chatlog-wrap' };
    },
  },
  {
    key: 'ability-tooltip',
    label: 'Ability tooltip + spellbook row (what a kit change actually reads as)',
    // An ability's COPY is its whole player-facing surface: what the spellbook row
    // and the hovered #tooltip say. No in-world HUD frame shows it, so a kit change
    // (a reworded tooltip, a new requirement line, a newly learned ability) has no
    // reviewable evidence without this target. Keyed to the modules that decide that
    // copy rather than to a class table, so it fires for the change that owns the
    // wording and not for every content edit.
    when: [
      'ui/hud/action_bar/ability_requirement_keys',
      'sim/incapacitate_dr',
      'sim/combat/stealth_focus',
      'sim/combat/auto_attack',
      // Weapon coats decide the whole rogue-poison tooltip family: what the
      // coat does per swing, and whether the row asks for a target at all.
      'sim/combat/poison_coating',
      'ui/ability_imbue_text',
      // The Thundercall rework's new kit and reworded vent copy.
      'sim/combat/shaman_thundercall',
    ],
    variants: [
      // Every variant enters as the class that OWNS the ability: the standalone
      // page enters with variant.charClass, and the default (warrior) knows none
      // of these, which reads as "not known at level 20".
      // The four rogue poisons. All are weapon coats now (issue #3774 turned the
      // two utility ones back from 40-energy targeted nukes into coatings), so
      // the row copy is the only place a player reads what each one does.
      {
        key: 'melting-acid',
        charClass: 'rogue',
        charName: 'Nightsliver',
        abilityId: 'melting_acid',
      },
      {
        key: 'instant-poison',
        charClass: 'rogue',
        charName: 'Nightsliver',
        abilityId: 'instant_poison',
      },
      {
        key: 'deadly-poison',
        charClass: 'rogue',
        charName: 'Nightsliver',
        abilityId: 'deadly_poison',
        level: 14,
        talentRow: {},
        spec: 'assassination',
        beforeLoad: lowGraphicsSeed,
      },
      {
        key: 'deadly-poison-mobile',
        charClass: 'rogue',
        charName: 'Nightsliver',
        abilityId: 'deadly_poison',
        talentRow: {},
        spec: 'assassination',
        beforeLoad: lowGraphicsSeed,
        mobile: true,
      },
      {
        key: 'nightshade-coating',
        charClass: 'rogue',
        charName: 'Nightsliver',
        abilityId: 'nightshade_coating',
      },
      // Reworded copy: Sap gained its no-fight clause.
      { key: 'sap', charClass: 'rogue', charName: 'Nightsliver', abilityId: 'sap' },
      // Reworded copy: Eye Jab now resets the caster's own swing timer.
      { key: 'eye-jab', charClass: 'rogue', charName: 'Nightsliver', abilityId: 'gouge' },
      // Shadeslip is a row-5 talent grant, so the recipe allocates before it
      // resolves. It carries the new "Enemy or friendly target" requirement line.
      {
        key: 'shadeslip',
        charClass: 'rogue',
        charName: 'Nightsliver',
        abilityId: 'shadowstep',
        talentRow: { 5: 'rog_r5_shadeslip' },
      },
      {
        key: 'shadeslip-mobile',
        charClass: 'rogue',
        charName: 'Nightsliver',
        abilityId: 'shadowstep',
        talentRow: { 5: 'rog_r5_shadeslip' },
        mobile: true,
      },
      // Thundercall rework: the three new spells plus the reworded partial-vent
      // copy on Earthen Jolt, as an Elemental Shaman at level 20.
      ...[
        ['magma-burst', 'lava_burst'],
        ['arc-overload', 'lightning_overload'],
        ['stormbreak', 'thunderstorm'],
        ['earthen-jolt', 'earth_shock'],
      ].map(([key, abilityId]) => ({
        key: `thundercall-${key}`,
        charClass: 'shaman',
        charName: 'Stormcaller',
        abilityId,
        spec: 'elemental',
        talentRow: {},
        beforeLoad: lowGraphicsSeed,
      })),
      {
        key: 'thundercall-magma-burst-mobile',
        charClass: 'shaman',
        charName: 'Stormcaller',
        abilityId: 'lava_burst',
        spec: 'elemental',
        talentRow: {},
        beforeLoad: lowGraphicsSeed,
        mobile: true,
      },
    ],
    async capture(page, variant) {
      await page.keyboard.press('Escape');
      await wait(400);
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('#gpu-notice')?.remove();
        // The Escape above dismisses the entry overlays but also opens the game
        // menu, which then sits behind the spellbook in frame. Close it through
        // its own control so the shot is only the surface under review.
        document.querySelector('#options-menu [data-close]')?.click();
      });
      await wait(300);
      const setup = await page.evaluate((shot) => {
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        if (!sim || !player) return { known: false };
        sim.setPlayerLevel?.(20, player.id);
        if (shot.level) sim.setPlayerLevel?.(shot.level, player.id);
        if (shot.talentRow) {
          sim.applyTalents?.({ spec: shot.spec ?? null, rows: shot.talentRow }, player.id);
        }
        const resolved = sim.resolvedAbility?.(shot.abilityId);
        game.hud.toggleSpellbook?.();
        return { known: !!resolved, abilityName: resolved?.def.name ?? shot.abilityId };
      }, variant);
      if (!setup.known) throw new Error(`${variant.abilityId} is not known at level 20`);
      if (!(await pollForSize(page, '#spellbook', 20, 250))) {
        throw new Error('spellbook did not open');
      }
      // Hover the row through the real listeners so the SHARED #tooltip paints the
      // copy under test, rather than asserting on the row markup alone.
      await page.evaluate((shot) => {
        const row = document.querySelector(`.spell-row[data-ability-id="${shot.abilityId}"]`);
        row?.scrollIntoView({ block: 'center' });
        row?.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
        row?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      }, variant);
      if (variant.mobile) {
        await triggerRowBreakdown(
          page,
          `.spell-row[data-ability-id="${variant.abilityId}"] .spell-icon`,
          { key: 'mobile' },
        );
      }
      await wait(500);
      const shown = await page.evaluate((shot) => {
        const row = document.querySelector(`.spell-row[data-ability-id="${shot.abilityId}"]`);
        const tip = document.querySelector('#tooltip');
        return {
          row: !!row && getComputedStyle(row).display !== 'none',
          tooltip: !!tip && getComputedStyle(tip).display !== 'none' && !!tip.textContent?.trim(),
        };
      }, variant);
      if (!shown.row) throw new Error(`no spellbook row for ${variant.abilityId}`);
      // A held touch reveals the same tooltip as a pointer hover.
      if (!shown.tooltip) {
        throw new Error(`tooltip did not paint for ${variant.abilityId}`);
      }
      // Full frame on purpose: the shared #tooltip renders OUTSIDE #spellbook, so
      // clipping to the window would cut off the copy this target exists to show.
      return {};
    },
  },
  {
    key: 'class-colors',
    label: 'Class color palette: chat names, party frames + minimap dots, character model',
    // .ts-suffixed so the substring does NOT also fire on tests/class_colors.test.ts
    // (classifyDiff treats .test.ts as non-visual).
    when: ['sim/content/classes.ts', 'styles/shell.css'],
    // The palette is one shared value (CLASSES[cls].color), so a refresh must be
    // eyeballed on every surface that reads it: the chat sender names (all nine
    // classes across channels), the party-frame class accents plus the minimap
    // party dots, and the 3D model tint (priest moved the furthest, off pure white).
    variants: [
      { key: 'chat', charClass: 'warrior', charName: 'Thorgar' },
      // The class names paint on whatever panel the active UI theme sets
      // (src/ui/theme.ts presets), so legibility must be checked per theme,
      // not only on the shipped classic dark panel.
      { key: 'chat-midnight', charClass: 'warrior', charName: 'Thorgar', theme: 'midnight' },
      { key: 'chat-parchment', charClass: 'warrior', charName: 'Thorgar', theme: 'parchment' },
      {
        key: 'chat-highcontrast',
        charClass: 'warrior',
        charName: 'Thorgar',
        theme: 'highContrast',
      },
      { key: 'party', charClass: 'priest', charName: 'Lumina' },
      { key: 'raid', charClass: 'warrior', charName: 'Thorgar' },
      { key: 'model', charClass: 'priest', charName: 'Lumina' },
    ],
    async capture(page, variant) {
      // Headless-swiftshader GPU notice is a capture-environment artifact; the
      // camera prompt can arrive late and overlay the scene.
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('#gpu-notice')?.remove();
      });
      if (variant.key.startsWith('chat')) {
        if (variant.theme) {
          // Switch the UI theme through the REAL options hook (store +
          // applyTheme), the same path the Options panel preset buttons take.
          await page.evaluate((preset) => {
            window.__game?.hud?.optionsHooks?.theme?.setPreset(preset);
          }, variant.theme);
          await wait(300);
        }
        await pollForSize(page, '#chatlog-wrap', 60, 500);
        // One line per class, spread across channels, through the real dispatch
        // (hud.handleEvents; mirrors the chat-flair-class-color target). pid-less
        // events pass the personal-event gate; classId is what colors the name.
        // Mage sits in PARTY on purpose: the old cyan collided with the party
        // channel tint, which is the collision this refresh fixes.
        await page.evaluate(() => {
          const hud = window.__game?.hud;
          if (!hud) return;
          const lines = [
            ['warrior', 'Thorgar', 'yell', 'Form up at the gate, pulling in ten.'],
            ['mage', 'Emberlyn', 'party', 'Sheep is on the moon marker, do not break it.'],
            ['druid', 'Brightoak', 'party', 'Innervate is ready when you need it.'],
            ['shaman', 'Stormcaller', 'general', 'Dropping totems at the bridge camp.'],
            ['warlock', 'Morgatha', 'general', 'Summons up at the stone in two minutes.'],
            ['priest', 'Selene', 'guild', 'Renew rolling on the tank, save your potions.'],
            ['rogue', 'Nightblade', 'whisper', 'Meet me behind the mill after this pull.'],
            ['paladin', 'Aurelius', 'world', 'Selling arcane dust stacks, whisper me.'],
            ['hunter', 'Fletcher', 'lfg', 'LF healer for the delve, last spot.'],
          ];
          hud.handleEvents(
            lines.map(([classId, from, channel, text], i) => ({
              type: 'chat',
              channel,
              from,
              fromPid: 9000 + i,
              classId,
              text,
            })),
          );
        });
        await wait(300);
        await page.evaluate(() => {
          document
            .querySelector('#chatlog-tabs button[data-tab="all"]')
            ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        });
        await wait(200);
        return { clip: '#chatlog-wrap' };
      }
      if (variant.key === 'party') {
        // Mixed-class party staged on the PartyMachine (the party-below-target
        // recipe); full frame so the shot shows the frame accents AND the
        // minimap party dots reading the same shared color.
        await page.evaluate(() => {
          const sim = window.__game.sim;
          const me = sim.primaryId;
          const p = sim.player;
          const pm = sim.party;
          const roster = [
            ['Thorgar', 'warrior'],
            ['Stormcaller', 'shaman'],
            ['Emberlyn', 'mage'],
            ['Brightoak', 'druid'],
          ];
          const pids = roster.map(([name, cls], i) => {
            const pid = sim.addPlayer(cls, name);
            const e = sim.entities.get(pid);
            if (e) {
              e.pos = { x: p.pos.x + (i % 4) * 2 - 3, y: p.pos.y, z: p.pos.z + 2 };
              e.prevPos = { ...e.pos };
            }
            return pid;
          });
          const party = {
            id: pm.nextPartyId++,
            leader: me,
            members: [me, ...pids],
            raid: false,
            raidGroups: new Map(),
            lootStrategies: {},
          };
          pm.parties.set(party.id, party);
          pm.partyByPid.set(me, party.id);
          for (const q of pids) pm.partyByPid.set(q, party.id);
        });
        await wait(1200);
        // Becoming leader auto-opens Loot Settings; close it after the HUD
        // noticed the party so the scene stays clean.
        await page.evaluate(() => window.__game.hud.closeLootSettings?.());
        await wait(600);
        return {};
      }
      if (variant.key === 'raid') {
        // Two-group raid covering all nine classes (me = warrior makes ten), so
        // the raid-style frames show every class accent at once; same
        // PartyMachine struct as the party variant with raid: true and each
        // member placed into a raid group.
        await page.evaluate(() => {
          const sim = window.__game.sim;
          const me = sim.primaryId;
          const p = sim.player;
          const pm = sim.party;
          const roster = [
            ['Aurelius', 'paladin'],
            ['Fletcher', 'hunter'],
            ['Nightblade', 'rogue'],
            ['Selene', 'priest'],
            ['Stormcaller', 'shaman'],
            ['Emberlyn', 'mage'],
            ['Morgatha', 'warlock'],
            ['Brightoak', 'druid'],
            ['Ironhide', 'warrior'],
          ];
          const pids = roster.map(([name, cls], i) => {
            const pid = sim.addPlayer(cls, name);
            const e = sim.entities.get(pid);
            if (e) {
              e.pos = {
                x: p.pos.x + (i % 5) * 2 - 4,
                y: p.pos.y,
                z: p.pos.z + 2 + Math.floor(i / 5) * 2,
              };
              e.prevPos = { ...e.pos };
            }
            return pid;
          });
          const members = [me, ...pids];
          const party = {
            id: pm.nextPartyId++,
            leader: me,
            members,
            raid: true,
            raidGroups: new Map(members.map((pid, i) => [pid, i < 5 ? 1 : 2])),
            lootStrategies: {},
          };
          pm.parties.set(party.id, party);
          for (const q of members) pm.partyByPid.set(q, party.id);
        });
        await wait(1200);
        await page.evaluate(() => window.__game.hud.closeLootSettings?.());
        await wait(600);
        return {};
      }
      // model: the character sheet's 3D stage, tinted via the shared class color
      // (partial lerp, so the shift is subtle; priest moved the furthest).
      await page.evaluate(() => window.__game.hud.toggleChar());
      await pollForSize(page, '#char-window');
      await wait(600);
      return { clip: '#char-window' };
    },
  },
  {
    key: 'gpu-notice',
    label: 'Software rendering notice',
    when: ['ui/gpu_notice', 'render/software_renderer', 'game/software_render_notice'],
    variants: [
      { key: 'web-desktop', desktopShell: false },
      { key: 'desktop-shell', desktopShell: true },
      { key: 'web-mobile', desktopShell: false, mobile: true },
    ],
    // The toast only shows when the session resolved to a software rasterizer, which a
    // capture machine with a real GPU never does; import the module directly (Vite serves
    // /src in dev) and force the state, exactly what src/game/software_render_notice.ts
    // would pass on a WARP box. Clearing the persisted dismissal and any prior element
    // keeps the recipe rerunnable; the two desktopShell variants show both copy branches.
    async capture(page, variant) {
      await page.evaluate(async (desktopShell) => {
        localStorage.removeItem('woc_gpu_notice_dismissed');
        document.querySelector('#gpu-notice')?.remove();
        const mod = await import('/src/ui/gpu_notice_toast.ts');
        mod.initGpuNotice({ softwareRendering: true, desktopShell });
      }, Boolean(variant?.desktopShell));
      const open = await pollForSize(page, '#gpu-notice');
      return open ? { clip: '#gpu-notice' } : {};
    },
  },
  {
    key: 'ota-update',
    label: 'Native OTA update overlay',
    when: ['ui/ota_update_overlay', 'net/ota_update_gate'],
    variants: [
      { key: 'downloading', model: { phase: 'downloading', percent: 42, fatal: false } },
      {
        key: 'downloading-mobile',
        model: { phase: 'downloading', percent: 42, fatal: false },
        mobile: true,
      },
      { key: 'incompatible-fatal', model: { phase: 'downloading', percent: 70, fatal: true } },
    ],
    // The overlay only mounts on a native shell mid-OTA-download (installOtaUpdateGate
    // is inert off NATIVE_APP), which a browser capture never is; import the painter
    // directly (Vite serves /src in dev) and render the model the gate would reduce,
    // the gpu-notice recipe exactly. The model carries showContinue and the second
    // argument carries an inert action so the SAME recipe renders the pre-removal
    // painter during a before/after flip; the current painter ignores both extras.
    async capture(page, variant) {
      await page.evaluate(async (model) => {
        const mod = await import('/src/ui/ota_update_overlay.ts');
        mod.hideOtaUpdateOverlay();
        mod.renderOtaUpdateOverlay({ showContinue: true, ...model }, { onContinue: () => {} });
      }, variant?.model ?? { phase: 'downloading', percent: 42, fatal: false });
      const open = await pollForSize(page, '#ota-update-backdrop');
      return open ? { clip: '.ota-update-dialog' } : {};
    },
  },
  {
    key: 'perf-nudge',
    label: 'Performance nudge toast (perf-doctor machine-local causes)',
    when: ['ui/perf_nudge', 'game/perf_nudge'],
    variants: [
      { key: 'web-integrated', ids: ['integrated-gpu'], desktopShell: false },
      { key: 'web-software', ids: ['hardware-acceleration'], desktopShell: false },
      { key: 'desktop-shell-software', ids: ['hardware-acceleration'], desktopShell: true },
      { key: 'web-mobile-integrated', ids: ['integrated-gpu'], desktopShell: false, mobile: true },
    ],
    // The nudge fires only when the live perf-doctor finds a machine-local cause
    // (software GL, or a hybrid laptop pinned to its integrated GPU), which a
    // healthy capture machine never produces; import the module directly (Vite
    // serves /src in dev) and force the id set, exactly what src/game/perf_nudge.ts
    // would pass on an affected box. Clearing the persisted dismissal and any prior
    // element keeps the recipe rerunnable; removing #gpu-notice keeps the sibling
    // toast slot out of the clip.
    async capture(page, variant) {
      await page.evaluate(
        async (opts) => {
          localStorage.removeItem('woc_perf_nudge_dismissed');
          document.querySelector('#perf-nudge')?.remove();
          document.querySelector('#gpu-notice')?.remove();
          const mod = await import('/src/ui/perf_nudge_toast.ts');
          mod.initPerfNudgeToast({
            suggestionIds: opts.ids,
            softwareNoticeAlreadyShown: false,
            desktopShell: opts.desktopShell,
          });
        },
        { ids: variant?.ids ?? ['integrated-gpu'], desktopShell: Boolean(variant?.desktopShell) },
      );
      const open = await pollForSize(page, '#perf-nudge');
      return open ? { clip: '#perf-nudge' } : {};
    },
  },
  {
    key: 'gather-node',
    label: 'Gather node (click/tap-to-harvest #1866; tool tier gating, Professions 2.0)',
    when: ['gather_node', 'gather_nodes', 'gathering_view', 'professions/tools'],
    // The variants stand at the mirefen tier-2 ore vein (falling back
    // to the nearest base-tree mirefen vein when the id does not exist, so the
    // SAME recipe shoots the before side on the base tree): bare hands for the
    // locked tooltip + minimap lock tint, an iron pick for the unlocked
    // contrast, and a mobile tap-harvest whose outcome line is the denial
    // toast on the gated tree and a plain gather line before it.
    variants: [
      { key: 'desktop-approach' },
      { key: 'desktop-locked-hover' },
      { key: 'desktop-unlocked-hover', pickup: 'iron_mining_pick' },
      { key: 'desktop-minimap-locked', clipMinimap: true, standOff: true },
      { key: 'mobile-harvest-outcome', mobile: true, harvest: true },
    ],
    async capture(page, variant) {
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('.gpu-notice-dismiss')?.click();
      });
      await page.evaluate(
        (opts) => {
          const game = window.__game;
          const meshes = game?.renderer?.gatherNodeMeshes ?? [];
          // The nodes are InstancedMesh batches (the v0.33.0 draw-call diet):
          // resolve (batch, instance index) through userData.gatherNodeIds and
          // read the stand position out of the instance matrix's translation
          // column (a batch's own .position is the origin).
          const byId = (id) => {
            for (const m of meshes) {
              const ids = m.userData?.gatherNodeIds;
              const i = Array.isArray(ids) ? ids.indexOf(id) : -1;
              if (i !== -1) {
                const e = m.instanceMatrix.array;
                return { id, x: e[i * 16 + 12], y: e[i * 16 + 13], z: e[i * 16 + 14] };
              }
            }
            return null;
          };
          // ore_mirefen_t2 exists only on the reworked tree; ore_mirefen_1 is the
          // base-tree vein 12 yd away, the honest before-side stand-in.
          const node =
            byId('ore_mirefen_t2') ??
            byId('ore_mirefen_1') ??
            byId(meshes[0]?.userData?.gatherNodeIds?.[0]);
          const p = game?.world?.player;
          if (!node || !p) return;
          if (opts.pickup) game.world.addItem(opts.pickup, 1);
          // The minimap variant stands off the vein so the lock-tinted marker
          // is not hidden under the player arrow at the map centre.
          const off = opts.standOff ? 14 : 2.5;
          p.pos.x = node.x + off;
          p.pos.y = node.y;
          p.pos.z = node.z + off;
          p.facing = Math.atan2(node.x - p.pos.x, node.z - p.pos.z);
          window.__p12ShotNodeId = node.id ?? null;
        },
        { pickup: variant?.pickup ?? null, standOff: Boolean(variant?.standOff) },
      );
      await wait(1200);
      if (variant?.harvest) {
        // Tap-harvest through the real IWorld command: denied on the gated
        // tree (error toast), a plain gather line before it.
        await page.evaluate(() => {
          const game = window.__game;
          if (window.__p12ShotNodeId) game.world.harvestNode(window.__p12ShotNodeId);
        });
        await wait(600);
        return {};
      }
      if (variant?.key?.includes('hover')) {
        // Project the node mesh to client coords and dispatch real pointermove
        // events on the canvas (two, spaced past the tooltip's 120 ms pick
        // throttle). On the base tree no hover listener exists and the frame
        // simply shows no tooltip, which IS the before shot.
        for (let i = 0; i < 4; i++) {
          // Recompute the projection immediately before every dispatch (the
          // camera settles over several frames) and aim at the rock's upper
          // half so neither the ground nor the player steals the pick. The
          // listener lives on #game-canvas specifically (main.ts wiring).
          await page.evaluate(() => {
            const game = window.__game;
            const meshes = game?.renderer?.gatherNodeMeshes ?? [];
            let nodePos = null;
            for (const m of meshes) {
              const ids = m.userData?.gatherNodeIds;
              const i = Array.isArray(ids) ? ids.indexOf(window.__p12ShotNodeId) : -1;
              if (i !== -1) {
                const e = m.instanceMatrix.array;
                nodePos = { x: e[i * 16 + 12], y: e[i * 16 + 13], z: e[i * 16 + 14] };
                break;
              }
            }
            const canvas = document.querySelector('#game-canvas');
            const cam = game?.renderer?.camera;
            if (!nodePos || !canvas || !cam) return;
            // Borrow a live Vector3 (the camera's clone) so the projection
            // runs without importing THREE into the page context.
            const v = cam.position.clone().set(nodePos.x, nodePos.y + 0.4, nodePos.z);
            v.project(cam);
            const rect = canvas.getBoundingClientRect();
            canvas.dispatchEvent(
              new PointerEvent('pointermove', {
                pointerType: 'mouse',
                clientX: rect.left + ((v.x + 1) / 2) * rect.width,
                clientY: rect.top + ((1 - v.y) / 2) * rect.height,
                bubbles: true,
              }),
            );
          });
          await wait(200);
        }
        await wait(300);
        return {};
      }
      if (variant?.clipMinimap) return { clip: '#minimap' };
      return {};
    },
  },
  {
    key: 'player-board-guild',
    label: 'High-score window: the player board with each name guild-tagged',
    when: ['src/ui/leaderboard_view.ts', 'src/ui/leaderboard_window.ts'],
    variants: [
      { key: 'desktop', charClass: 'warrior', charName: 'Thorgar' },
      { key: 'mobile', charClass: 'warrior', charName: 'Thorgar', mobile: true },
    ],
    // Guilds are a server-only social system, so the offline Sim's own board
    // carries no guild names (Entity.guild stays '' offline). Stub the IWorld read
    // with a representative ranked page the way the Renown target does: the real
    // pure core plus painter then render the tag exactly as the live board would,
    // including the unguilded row that must show no tag at all.
    async capture(page) {
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('.gpu-notice-dismiss')?.click();
      });
      await wait(300);
      await page.evaluate(() => {
        const game = window.__game;
        if (!game) return;
        const row = (rank, name, cls, level, lifetimeXp, guild) => ({
          rank,
          name,
          cls,
          level,
          virtualLevel: 12,
          lifetimeXp,
          prestigeRank: rank === 1 ? 2 : 0,
          title: null,
          ...(guild ? { guild } : {}),
        });
        const fakePage = {
          leaders: [
            row(1, 'Zyzz', 'warrior', 20, 5_200_000, 'Monarchs'),
            row(2, 'Aldwin', 'mage', 20, 4_100_000, 'Monarchs'),
            row(3, 'Selene', 'priest', 19, 3_650_000, 'Dawnward Company'),
            row(4, 'Brightoak', 'druid', 19, 2_900_000),
            row(5, 'Morgatha', 'warlock', 18, 2_450_000, 'Ashen Pact'),
          ],
          page: 0,
          pageCount: 1,
          total: 5,
          pageSize: 50,
        };
        game.world.leaderboard = async () => fakePage;
        game.hud.toggleLeaderboard();
      });
      const open = await pollForSize(page, '#leaderboard-window .lb-row-players', 10, 300);
      if (!open) throw new Error('player board rows did not render');
      return { clip: '#leaderboard-window' };
    },
  },
  {
    key: 'home-highscores-guild',
    label: 'Home page High Scores board with each name guild-tagged',
    when: ['src/ui/highscore_board.ts', 'styles/shell.css'],
    // The pre-game marketing shell, so `landing` (no world entry): the board is a
    // home-page view, and entering the world replaces the shell with the HUD.
    variants: [
      { key: 'desktop', landing: true, beforeLoad: stubGlobalLeaderboardFetch },
      { key: 'mobile', landing: true, mobile: true, beforeLoad: stubGlobalLeaderboardFetch },
    ],
    async capture(page) {
      // Open the real view through its nav button, then wait for the board the
      // stubbed /api/leaderboard response feeds.
      await page.evaluate(() => {
        document.querySelector('#nav-btn-highscores')?.click();
      });
      // :not(.hs-head) on purpose: the header row is display:none on mobile-touch,
      // so polling the first .hs-row would never report a size there.
      const open = await pollForSize(page, '#hs-leaderboard .hs-row:not(.hs-head)', 20, 300);
      if (!open) throw new Error('home-page high-score rows did not render');
      return { clip: '#highscores-view .hs-panel' };
    },
  },
  {
    key: 'renown-board',
    label: 'High-score window: the Renown (deeds) board tab',
    when: [
      'src/ui/leaderboard_window.ts',
      'src/ui/deeds_leaderboard_view.ts',
      'src/world_api/deeds.ts',
      'server/deeds_board.ts',
    ],
    variants: [
      { key: 'desktop', charClass: 'warrior', charName: 'Chronicler' },
      { key: 'mobile', charClass: 'warrior', charName: 'Chronicler', mobile: true },
    ],
    // The offline Sim resolves an EMPTY Renown board (a sandbox has no account
    // population), so stub the IWorld read with a representative ranked page
    // before opening: the real pure core + painter render it exactly as the
    // live board would, self line and me-row highlight included.
    async capture(page) {
      // Dismiss the overlays that can outlive entry (camera-mode prompt,
      // tutorial, the headless-swiftshader GPU notice), the same pre-shot
      // sweep the tank target does. No Escape: that opens the game menu
      // behind the window.
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('.gpu-notice-dismiss')?.click();
      });
      await wait(300);
      await page.evaluate(() => {
        const game = window.__game;
        if (!game) return;
        const fakePage = {
          leaders: [
            {
              rank: 1,
              name: 'Aldwin',
              realm: 'Claudemoon',
              cls: 'warrior',
              level: 20,
              renown: 1620,
              title: 'prog_veteran',
            },
            {
              rank: 2,
              name: 'Berrin',
              realm: 'Duskhold',
              cls: 'mage',
              level: 20,
              renown: 1490,
              title: null,
            },
            {
              rank: 3,
              name: 'Cifern',
              realm: 'Claudemoon',
              cls: 'priest',
              level: 19,
              renown: 1390,
              title: null,
            },
            {
              rank: 4,
              name: 'Doran',
              realm: 'Claudemoon',
              cls: 'rogue',
              level: 20,
              renown: 1350,
              title: 'prog_veteran',
            },
            {
              rank: 5,
              name: 'Elvane',
              realm: 'Duskhold',
              cls: 'druid',
              level: 18,
              renown: 1245,
              title: null,
            },
          ],
          page: 0,
          pageCount: 1,
          total: 5,
          pageSize: 50,
          self: { rank: 1, topPercent: 1, renown: 1620 },
        };
        game.world.deedsLeaderboard = async () => fakePage;
        game.hud.toggleLeaderboard();
      });
      let open = await pollForSize(page, '#leaderboard-window', 10, 300);
      if (!open) throw new Error('leaderboard window did not open');
      await page.evaluate(() => {
        document.querySelector('button[data-leaderboard-tab="deeds"]')?.click();
      });
      open = await pollForSize(
        page,
        '#leaderboard-window .lb-row-deeds, #leaderboard-window .lb-self',
        10,
        300,
      );
      if (!open) throw new Error('Renown board rows did not render');
      return { clip: '#leaderboard-window' };
    },
  },
  {
    key: 'professions',
    label: 'Professions wheel window',
    // content/professions: registering or retuning a profession in the content
    // table changes what this window renders (the farming Phase 1 lesson).
    when: [
      'src/ui/hud/professions/professions_view.ts',
      'src/ui/hud/professions/professions_window.ts',
      'content/professions',
    ],
    variants: [
      { key: 'desktop-full', charClass: 'warrior', charName: 'Forgeheart' },
      { key: 'desktop-simplified', charClass: 'mage', charName: 'Newhand', simplified: true },
      { key: 'mobile', charClass: 'warrior', charName: 'Anvilmar', mobile: true },
      // The gathering section sits below the craft-skill fold; a fourth
      // framing scrolls it into view.
      {
        key: 'desktop-gathering',
        charClass: 'warrior',
        charName: 'Forgeheart',
        scrollSel: '.prof-gathering',
      },
      {
        key: 'mobile-gathering',
        charClass: 'warrior',
        charName: 'Anvilmar',
        mobile: true,
        scrollSel: '.prof-gathering',
      },
    ],
    // The offline sandbox starts unattuned with zero craft skill, which IS the
    // simplified variant. The full variants stub the two IWorld reads with a
    // representative attuned Smith (the renown-board precedent: the real pure
    // core and painter render it exactly as a live identity), picking values
    // that light every section: both majors specialized, a tier-1 hobby, a
    // dormant-knowledge craft, a near-tier craft, and mixed gathering skill.
    async capture(page, variant) {
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('.gpu-notice-dismiss')?.click();
      });
      await wait(300);
      await page.evaluate((shot) => {
        const game = window.__game;
        if (!game) return;
        if (!shot.simplified) {
          const identity = {
            version: 1,
            synced: true,
            craftSkills: {
              // Cap-legal staging: 125 is the enforced
              // craft cap, staging the mastered state honestly; a live
              // character can never exceed it, so the stub must not either.
              weaponcrafting: 125,
              armorcrafting: 87,
              tailoring: 23,
              leatherworking: 0,
              cooking: 26,
              alchemy: 4,
              engineering: 51,
              enchanting: 0,
              jewelcrafting: 0,
              inscription: 61,
            },
            activeArchetype: 'weaponcrafting',
            pairedMajor: 'armorcrafting',
            hobbyCraft: 'cooking',
            attunedPairs: ['weaponcrafting+armorcrafting'],
            switchCount: 1,
            amendsProgress: 2,
            amendsRequired: 8,
            knownRecipes: [],
          };
          Object.defineProperty(game.world, 'craftingIdentity', {
            value: identity,
            configurable: true,
          });
          const gathering = {
            // Cap-legal staging: the enforced caps are
            // 100/100/100/200 (content/professions.ts maxSkill) and skills
            // can never exceed them; herbalism stages a mastered row at cap.
            skills: [
              { professionId: 'mining', skill: 88, maxSkill: 100 },
              { professionId: 'logging', skill: 45, maxSkill: 100 },
              { professionId: 'herbalism', skill: 100, maxSkill: 100 },
              { professionId: 'fishing', skill: 68, maxSkill: 200 },
              // Farming is registered but ungainable until its growth phase
              // ships, so the honest staged value is the only live one: 0.
              { professionId: 'farming', skill: 0, maxSkill: 100 },
            ],
          };
          // professionsState is a data read on BOTH world shapes (a getter on
          // Sim, a field on ClientWorld), so typeof never yields 'function'
          // and a plain-object value shadows either shape correctly.
          Object.defineProperty(game.world, 'professionsState', {
            value: gathering,
            configurable: true,
          });
        }
        const el = document.querySelector('#professions-window');
        if (el) el.style.display = 'none';
        game.hud.toggleProfessions?.();
      }, variant);
      const open = await pollForSize(page, '#professions-window');
      if (!open) throw new Error('professions window did not open');
      if (variant?.scrollSel) {
        // Same repaint-vs-scroll race as the char-window target: pin the
        // scrollable ancestor to the bottom until the screenshot lands.
        await page.evaluate((sel) => {
          const pin = () => {
            const target = document.querySelector(sel);
            if (!target) return;
            let sc = target.parentElement;
            while (sc && sc.scrollHeight <= sc.clientHeight + 1) sc = sc.parentElement;
            if (sc) sc.scrollTop = sc.scrollHeight;
          };
          pin();
          const iv = setInterval(pin, 50);
          setTimeout(() => clearInterval(iv), 5000);
        }, variant.scrollSel);
        await wait(400);
      }
      return { clip: '#professions-window' };
    },
  },
  {
    key: 'tool-charm-cards',
    label: 'Tool charm explainer cards: bag item tooltip and Professions live-row hover card',
    when: ['src/ui/tool_effect_tooltip.ts'],
    variants: [{ key: 'bag-tooltip' }, { key: 'professions-live-row' }],
    async capture(page, variant) {
      // The entry helper RETURNS false rather than throwing when the world
      // boot outlasts its budget on a contended machine, and every step
      // below silently no-ops without __game; gate on the hook so a slow
      // boot reads as a retryable error, not a missing window.
      let booted = false;
      for (let attempt = 0; attempt < 60 && !booted; attempt++) {
        booted = await page.evaluate(() =>
          Boolean(window.__game?.hud && window.__game?.sim?.player),
        );
        if (!booted) await wait(1000);
      }
      if (!booted) throw new Error('world did not boot');
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('.gpu-notice-dismiss')?.click();
      });
      await wait(300);
      if (variant?.key === 'bag-tooltip') {
        // Grant the charm, open bags, hover its row: the tooltip card is the
        // whole change, so the clip is the shared #tooltip box itself.
        await page.evaluate(() => {
          const game = window.__game;
          if (!game) return;
          try {
            game.sim?.addItem('gatherers_cache', 1);
          } catch {}
          const el = document.querySelector('#bags');
          if (el) el.style.display = 'none';
          game.hud.toggleBags?.();
        });
        const bagsOpen = await pollForSize(page, '#bags');
        if (!bagsOpen) throw new Error('bags window did not open');
        // Poll for the granted charm's row: the grant and the bag paint can
        // land a beat after the toggle on a cold contended run.
        let hovered = false;
        for (let attempt = 0; attempt < 10 && !hovered; attempt++) {
          hovered = await page.evaluate(() => {
            // The exact handle: bag rows key their focus by item id
            // (bags_window.ts stackOrdinal mint), so the charm cannot be
            // confused with any other rare the starter kit carries.
            const row = document.querySelector('#bags [data-focus-key^="bag:gatherers_cache:"]');
            if (!row) return false;
            row.dispatchEvent(new MouseEvent('mouseenter'));
            return true;
          });
          if (!hovered) await wait(500);
        }
        if (!hovered) {
          const diag = await page.evaluate(() => ({
            rows: document.querySelectorAll('#bags .bag-item').length,
            classes: [...document.querySelectorAll('#bags .bag-item')]
              .slice(0, 8)
              .map((r) => r.className),
          }));
          throw new Error(`charm bag row not found to hover: ${JSON.stringify(diag)}`);
        }
        await wait(400);
        return { clip: '#tooltip' };
      }
      // The live-row card: stage a slotted effect through the IWorld read (the
      // professions target's renown-board precedent), open the window, hover
      // the row the wiring marked with data-effect-tip.
      await page.evaluate(() => {
        const game = window.__game;
        if (!game) return;
        // Gathering (and its effect lines) renders only in FULL mode, and the
        // sandbox character is unattuned (simplified), so stage an attuned
        // identity plus a mining row (the professions target's stub precedent).
        Object.defineProperty(game.world, 'craftingIdentity', {
          value: {
            version: 1,
            synced: true,
            craftSkills: {
              weaponcrafting: 125,
              armorcrafting: 87,
              tailoring: 0,
              leatherworking: 0,
              cooking: 26,
              alchemy: 0,
              engineering: 0,
              enchanting: 0,
              jewelcrafting: 0,
              inscription: 0,
            },
            activeArchetype: 'weaponcrafting',
            pairedMajor: 'armorcrafting',
            hobbyCraft: 'cooking',
            attunedPairs: ['weaponcrafting+armorcrafting'],
            switchCount: 1,
            amendsProgress: 2,
            amendsRequired: 8,
            knownRecipes: [],
          },
          configurable: true,
        });
        Object.defineProperty(game.world, 'professionsState', {
          value: { skills: [{ professionId: 'mining', skill: 88, maxSkill: 100 }] },
          configurable: true,
        });
        Object.defineProperty(game.world, 'toolEffectSlots', {
          value: [
            {
              professionId: 'mining',
              effectId: 'gatherers_cache',
              charges: 12,
              maxCharges: 30,
              confirmMode: 'always',
            },
          ],
          configurable: true,
        });
        const el = document.querySelector('#professions-window');
        if (el) el.style.display = 'none';
        game.hud.toggleProfessions?.();
      });
      const open = await pollForSize(page, '#professions-window');
      if (!open) throw new Error('professions window did not open');
      // Repaint to pick the stubs up in case the first paint raced them, then
      // poll for the marked row.
      await page.evaluate(() => {
        window.__game?.hud?.toggleProfessions?.();
        window.__game?.hud?.toggleProfessions?.();
      });
      let hovered = false;
      for (let attempt = 0; attempt < 10 && !hovered; attempt++) {
        hovered = await page.evaluate(() => {
          const row = document.querySelector('#professions-window [data-effect-tip]');
          if (!row) return false;
          row.scrollIntoView({ block: 'center' });
          row.dispatchEvent(new MouseEvent('mouseenter'));
          return true;
        });
        if (!hovered) await wait(500);
      }
      if (!hovered) {
        const diag = await page.evaluate(() => ({
          effects: document.querySelectorAll('#professions-window .prof-effect').length,
          gatherRows: document.querySelectorAll('#professions-window .prof-gather-row').length,
          slots: (() => {
            try {
              return JSON.stringify(window.__game?.world?.toolEffectSlots);
            } catch (e) {
              return String(e);
            }
          })(),
        }));
        throw new Error(`live effect row with data-effect-tip not found: ${JSON.stringify(diag)}`);
      }
      await wait(400);
      return { clip: '#tooltip' };
    },
  },
  {
    key: 'vendor-tool-gate',
    label: 'Vendor goods: advisory wield-requirement lines on the tool ladder (R22)',
    when: [
      'sim/content/vendor_row_gates',
      'ui/hud/vendor/vendor_view',
      'ui/hud/vendor/vendor_window',
      // The shared profession-name table renders INTO the requirement line, so
      // a change there changes this frame.
      'ui/hud/professions/gathering_profession_name',
    ],
    // Quartermaster Bree is the only counter carrying all three rungs of a
    // ladder at once (Highwatch has tier-1 through tier-3 ground), so one frame
    // shows the whole rule: the tier-1 pick plain, the tier-2 and tier-3 rows
    // carrying their ADVISORY "Requires Mining 40" / "Requires Mining 70"
    // sub-lines. The purchase deny is RETIRED (R22): every row sells, the
    // gate lives at the harvest, and .vendor-locked survives purely as the
    // style hook that tints the sub-line. Mining is left at 0 rather than
    // staged part-way, because a fresh counter is the state a player actually
    // walks up to first and it is the only one that renders BOTH thresholds.
    //
    // Copper is set high so an affordability disable cannot be mistaken for
    // the advisory state: only the requirement sub-line marks the rows apart.
    //
    // The same recipe runs unchanged on the base tree, where Bree stocks the
    // same three picks at the old prices and no row carries a requirement, so
    // the before and after frames differ only by this change.
    variants: [
      { key: 'desktop', charClass: 'warrior', charName: 'Oreseeker' },
      { key: 'mobile', charClass: 'warrior', charName: 'Oreseeker', mobile: true },
    ],
    async capture(page, variant) {
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('.gpu-notice-dismiss')?.click();
        document.querySelector('#gpu-notice')?.remove();
      });
      await wait(300);
      // One evaluate for state + open: the HUD closes the vendor window once the
      // player is more than 8 yards from the merchant, so the teleport and the
      // open have to land in the same frame as the ticking sim.
      const setup = await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        if (!sim) return { ok: false, reason: 'no sim' };
        const bree = [...sim.entities.values()].find((e) => e.templateId === 'quartermaster_bree');
        if (!bree) return { ok: false, reason: 'no quartermaster_bree entity' };
        const p = sim.player;
        if (!p?.pos) return { ok: false, reason: 'no player' };
        p.pos.x = bree.pos.x + 2;
        p.pos.z = bree.pos.z;
        p.prevPos = { ...p.pos };
        sim.copper = 100000;
        const el = document.querySelector('#vendor-window');
        // Force hidden first so the size poll cannot pass on a window left up
        // by an earlier target in the same run (the market recipe's precedent).
        if (el) el.style.display = 'none';
        game.hud.openVendor(bree.id);
        return { ok: true };
      });
      if (!setup.ok) throw new Error(`vendor-tool-gate setup failed: ${setup.reason}`);
      const open = await pollForSize(page, '#vendor-window');
      if (!open) throw new Error('vendor window did not open');
      await wait(200);
      // Verify the frame carries what the shot claims. On the BASE tree there
      // are no requirement rows at all, so a zero count is the correct before
      // state and only the after side is checked. The advisory contract has
      // three legs: the sub-line renders on both gated rungs, the rows still
      // SELL (never disabled for the requirement), and the accessible name
      // folds the advisory in (the combined buyAriaWithRequirement key).
      const advisory = await page.evaluate(() => {
        const rows = [...document.querySelectorAll('#vendor-window .vendor-item')];
        const withSub = rows.filter((r) => r.querySelector('.vi-sub'));
        return {
          shipped: withSub.length > 0,
          count: withSub.length,
          anyDisabledForRequirement: withSub.some((r) => r.disabled),
          ariaCarriesRequirement: withSub.every((r) => {
            const sub = r.querySelector('.vi-sub')?.textContent ?? '';
            return sub.length > 0 && (r.getAttribute('aria-label') ?? '').includes(sub);
          }),
        };
      });
      if (advisory.shipped) {
        if (advisory.count < 2) {
          throw new Error(`expected both gated rungs to carry the sub-line, saw ${advisory.count}`);
        }
        if (advisory.anyDisabledForRequirement) {
          throw new Error('a requirement row is disabled: the advisory turn promises it sells');
        }
        if (!advisory.ariaCarriesRequirement) {
          throw new Error('a requirement row aria-label lacks the folded advisory');
        }
      }
      if (variant?.mobile) {
        // The short landscape viewport cannot show the whole goods grid, and the
        // picks sit well below the consumables, so the frame has to be scrolled
        // to them. Anchor on the tool's NAME, not on the .vendor-locked class:
        // that class does not exist on the base tree, so a class anchor silently
        // fell back to the first row and shot the food while the after side
        // showed the picks, which is a wrong-but-plausible pair rather than a
        // failure. Matching by English display name is this file's shipped idiom
        // for reaching a specific row (the gather-tool-tooltip target hovers
        // 'Iron Mining Pick' the same way), and it resolves identically on both
        // trees, which is the whole requirement for a comparable pair.
        const anchored = await page.evaluate(() => {
          const rows = [...document.querySelectorAll('#vendor-window .vendor-item')];
          const row = rows.find((r) => (r.textContent ?? '').includes('Iron Mining Pick'));
          row?.scrollIntoView({ block: 'center' });
          return Boolean(row);
        });
        if (!anchored) throw new Error('no Iron Mining Pick row to anchor the mobile frame on');
        await wait(300);
      }
      return { clip: '#vendor-window' };
    },
  },
  {
    key: 'vendor-buy-count',
    label: 'Vendor goods: the 1x/5x/10x/custom purchase control row (phase 21)',
    when: [
      'ui/hud/vendor/vendor_view',
      'ui/hud/vendor/vendor_window',
      'ui/hud/vendor/buy_quantity_prompt_window',
      'sim/vendor_buy_stack',
    ],
    // Trader Wilkes stocks the staple food/potion counter, the count verb's
    // home case: bread rows show the 5x chip beside a whole-count total while
    // the Buy Stack tile keeps its own bulk read next to them. The frame is
    // shot with the 5x multiple SELECTED through a real click on the control,
    // so the pressed state, the re-priced rows, and the count-tracking
    // disable state are all live behavior, not staged DOM.
    //
    // On the base tree the control row does not exist: the click finds no
    // button, `shipped` stays false, and the plain window is the correct
    // BEFORE frame; every after-side assertion is gated on shipped.
    variants: [
      { key: 'desktop', charClass: 'warrior', charName: 'Stackbuyer' },
      { key: 'mobile', charClass: 'warrior', charName: 'Stackbuyer', mobile: true },
    ],
    async capture(page) {
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('.gpu-notice-dismiss')?.click();
        document.querySelector('#gpu-notice')?.remove();
      });
      await wait(300);
      // One evaluate for state + open, the vendor-tool-gate precedent: the
      // HUD closes the vendor once the player drifts from the merchant, so
      // the teleport and the open must land against the same ticking frame.
      const setup = await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        if (!sim) return { ok: false, reason: 'no sim' };
        const wilkes = [...sim.entities.values()].find((e) => e.templateId === 'trader_wilkes');
        if (!wilkes) return { ok: false, reason: 'no trader_wilkes entity' };
        const p = sim.player;
        if (!p?.pos) return { ok: false, reason: 'no player' };
        p.pos.x = wilkes.pos.x + 2;
        p.pos.z = wilkes.pos.z;
        p.prevPos = { ...p.pos };
        sim.copper = 100000;
        const el = document.querySelector('#vendor-window');
        if (el) el.style.display = 'none';
        game.hud.openVendor(wilkes.id);
        return { ok: true };
      });
      if (!setup.ok) throw new Error(`vendor-buy-count setup failed: ${setup.reason}`);
      if (!(await pollForSize(page, '#vendor-window'))) {
        throw new Error('vendor window did not open');
      }
      await wait(200);
      // Select the 5x multiple through the REAL control (never a hud call):
      // the click re-renders the window, so the pressed state and the count
      // rows in the frame are the wired path end to end.
      const state = await page.evaluate(() => {
        const btn = document.querySelector(
          '#vendor-window .vendor-qty-btn[data-focus-key="qty:5"]',
        );
        btn?.click();
        return { shipped: Boolean(btn) };
      });
      await wait(200);
      if (state.shipped) {
        const after = await page.evaluate(() => {
          const pressed = document.querySelector(
            '#vendor-window .vendor-qty-btn[data-focus-key="qty:5"]',
          );
          const chips = [...document.querySelectorAll('#vendor-window .vendor-item .vi-qty')];
          const chipRow = chips[0]?.closest('.vendor-item');
          return {
            pressed: pressed?.getAttribute('aria-pressed') === 'true',
            chipCount: chips.length,
            ariaNamesCount: (chipRow?.getAttribute('aria-label') ?? '').includes('5'),
          };
        });
        if (!after.pressed) throw new Error('the 5x control did not take the pressed state');
        if (after.chipCount === 0) throw new Error('no goods row carries the 5x count chip');
        if (!after.ariaNamesCount) throw new Error('a count row aria-label does not name the qty');
      }
      return { clip: '#vendor-window' };
    },
  },
  {
    key: 'warfare-tier',
    label: 'WARFARE honor tier: the sectioned shop, the Highwatch quartermaster, the sheet line',
    when: [
      'ui/hud/vendor/warfare_vendor',
      'sim/content/pvp_honor',
      'sim/pvp/power',
      'content/zone3',
    ],
    // Four scenes behind one entry, because they are four views of ONE change
    // and each has to be shot the same way on both trees for the pair to mean
    // anything. `scene` selects the recipe, the battleground target's precedent.
    //
    //   shop          FURY in Eastbrook, the vendor both trees carry, so the
    //                 before (flat #vendor-window grid) and the after (sectioned
    //                 #warfare-window) are the same NPC and the same stock.
    //   quartermaster Warmarshal Draven Kole in Highwatch. He does not exist on
    //                 the base tree, so the recipe frames the AUTHORED POINT
    //                 rather than the entity: the before frame is the same
    //                 corner of the hub with nobody in it.
    //   sheet         The character sheet with a complete 11-slot WARFARE kit
    //                 worn, which is where the Warfare rating line moved (the
    //                 0.20 caps went to 0.30 and a full kit now reaches them).
    //   tooltip       A WARFARE armor piece hovered in the bag while a PARTIAL
    //                 kit is worn, so the tooltip's set block shows a lit tier
    //                 beside two dim ones. AFTER only, and honestly so: the base
    //                 tree tags no WARFARE item with a set, so there is no set
    //                 block to shoot on that side at all.
    variants: [
      { key: 'shop-desktop', scene: 'shop', charClass: 'warrior', charName: 'Warbrand' },
      {
        key: 'shop-mobile',
        scene: 'shop',
        charClass: 'warrior',
        charName: 'Warbrand',
        mobile: true,
      },
      {
        key: 'quartermaster-desktop',
        scene: 'quartermaster',
        charClass: 'warrior',
        charName: 'Warbrand',
      },
      { key: 'char-sheet-desktop', scene: 'sheet', charClass: 'warrior', charName: 'Warbrand' },
      {
        key: 'item-tooltip-set-bonuses-desktop',
        scene: 'tooltip',
        charClass: 'warrior',
        charName: 'Warbrand',
      },
    ],
    async capture(page, variant) {
      // The overlays that can outlive entry, the vendor-tool-gate sweep. No
      // Escape: that OPENS the game menu over the frame.
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('.gpu-notice-dismiss')?.click();
        document.querySelector('#gpu-notice')?.remove();
      });
      await wait(300);

      if (variant.scene === 'shop') {
        // One evaluate for state, teleport and open: the HUD closes an honor
        // shop once the player is out of range of the merchant (the
        // openWarfareVendorNpcId proximity check mirrors openVendorNpcId), so
        // the move and the open must land against the same ticking frame.
        //
        // The open is FEATURE-DETECTED rather than branched on a flag: the base
        // tree has no openWarfareVendor at all, and falling back to openVendor
        // at the same NPC is what makes this a like-for-like pair instead of
        // two unrelated frames.
        const setup = await page.evaluate(() => {
          const game = window.__game;
          const sim = game?.sim;
          if (!sim) return { ok: false, reason: 'no sim' };
          const fury = [...sim.entities.values()].find((e) => e.templateId === 'fury');
          if (!fury) return { ok: false, reason: 'no fury entity' };
          const p = sim.player;
          if (!p?.pos) return { ok: false, reason: 'no player' };
          const meta = sim.players.get(sim.primaryId);
          if (!meta) return { ok: false, reason: 'no primary player meta' };
          // Honor well past the dearest tile so every price reads affordable
          // and the disabled state cannot be mistaken for the owned marker.
          meta.honor = 250000;
          // The tier is level 20, so raise the player before equipping or the
          // equip silently refuses and no tile can read as owned.
          try {
            sim.setPlayerLevel?.(20);
          } catch {}
          // Part of ONE family owned, and worn: the per-tile Owned marker needs
          // a viewer who is part way through a set, never an empty or a
          // finished one, so one section carries both treatments at once.
          for (const id of [
            'furyforged_warhelm',
            'furyforged_warspaulders',
            'furyforged_warplate',
          ]) {
            try {
              sim.addItem(id, 1);
              sim.equipItem(id);
            } catch {}
          }
          p.pos.x = fury.pos.x + 2;
          p.pos.z = fury.pos.z;
          p.prevPos = { ...p.pos };
          // Force both windows hidden first so the size poll cannot pass on a
          // window left up by an earlier target (the market recipe's precedent).
          for (const sel of ['#vendor-window', '#warfare-window']) {
            const el = document.querySelector(sel);
            if (el) el.style.display = 'none';
          }
          if (typeof game.hud.openWarfareVendor === 'function') {
            game.hud.openWarfareVendor(fury.id);
            return { ok: true, sectioned: true };
          }
          game.hud.openVendor(fury.id);
          return { ok: true, sectioned: false };
        });
        if (!setup.ok) throw new Error(`warfare shop setup failed: ${setup.reason}`);
        const sel = setup.sectioned ? '#warfare-window' : '#vendor-window';
        if (!(await pollForSize(page, sel))) throw new Error(`${sel} did not open`);
        await wait(400);
        // Verify the frame carries what the shot claims, on the AFTER side only:
        // on the base tree there is no sectioned window at all, and the flat
        // grid is the correct before frame.
        if (setup.sectioned) {
          const shape = await page.evaluate(() => ({
            sections: document.querySelectorAll('#warfare-window .vendor-section-title').length,
            progress: document.querySelectorAll('#warfare-window .warfare-set-progress').length,
            bonuses: document.querySelectorAll('#warfare-window .warfare-set-bonus').length,
            tiles: document.querySelectorAll('#warfare-window .vendor-goods-grid .vendor-item')
              .length,
            owned: document.querySelectorAll('#warfare-window .vendor-item.warfare-owned').length,
            balance: Boolean(document.querySelector('#warfare-window .warfare-balance')),
          }));
          if (shape.sections < 4) {
            throw new Error(`expected the four armor sections at least, saw ${shape.sections}`);
          }
          // A section is now a name header straight onto its item tiles, so the
          // tiles are what the header has to be verified against: a headers-only
          // window would otherwise pass on the section count alone.
          if (shape.tiles === 0) throw new Error('no section renders any item tile');
          // Both set-text lines were CUT from the window (the item tooltip's set
          // block carries the tiers, and the per-tile Owned marker carries the
          // count), so the frame is only honest when neither renders. Asserted
          // as absences rather than dropped, or a re-added line would slip back
          // into the shot unnoticed.
          if (shape.progress > 0) {
            throw new Error('the owned-count progress line is still rendered');
          }
          if (shape.bonuses > 0) throw new Error('the set bonus tier lines are still rendered');
          if (shape.owned === 0) throw new Error('no tile is marked owned');
          if (!shape.balance) throw new Error('the shop shows no honor balance');
        }
        // The Ravenpost mail toast lands a few seconds into every offline
        // session and can straddle the capture.
        await page.evaluate(() => {
          const banner = document.querySelector('#banner');
          if (banner) banner.style.display = 'none';
        });
        return { clip: sel };
      }

      if (variant.scene === 'quartermaster') {
        // Frame the authored POINT (content/zone3.ts warmarshal_draven_kole),
        // never the entity: he is new on this branch, and a recipe that resolved
        // the entity would simply fail on the base tree instead of producing the
        // before frame that shows the same corner of Highwatch empty.
        const framed = await page.evaluate(() => {
          const game = window.__game;
          const sim = game?.sim;
          const p = sim?.player;
          if (!game || !sim || !p?.pos) return { ok: false, reason: 'offline world unavailable' };
          const spot = { x: -11, z: 669 };
          // Stand off the spot along the camera axis so the chase camera looks
          // past the player straight at it (the quest-marker target's
          // placement), pulled in from the 12yd default so the NPC reads at
          // PR-thumbnail size. The extra step SIDEWAYS is this scene's own
          // correction: dead on the axis the player model stands directly in
          // front of the NPC and occludes exactly the thing under review.
          const yaw = game.input.camYaw;
          p.pos.x = spot.x - Math.sin(yaw) * 4.5 + Math.cos(yaw) * 2.2;
          p.pos.z = spot.z - Math.cos(yaw) * 4.5 - Math.sin(yaw) * 2.2;
          p.prevPos = { ...p.pos };
          game.input.camDist = 7;
          const npc = [...sim.entities.values()].find(
            (e) => e.templateId === 'warmarshal_draven_kole',
          );
          return { ok: true, present: Boolean(npc) };
        });
        if (!framed.ok) throw new Error(`quartermaster framing failed: ${framed.reason}`);
        // The teleport crosses two zones, so give the renderer time to stream
        // the hub in and the camera time to settle behind the player.
        await wait(2500);
        // The zone crossing fires the subzone plate over the middle of the
        // frame, on its own hold timer, and the Ravenpost mail toast lands a
        // few seconds into every offline session: both would sit on top of the
        // NPC under review.
        await page.evaluate(() => {
          for (const sel of ['#banner', '#subzone-banner']) {
            const el = document.querySelector(sel);
            if (el) el.style.display = 'none';
          }
        });
        return {};
      }

      if (variant.scene === 'tooltip') {
        // The item tooltip's set block, which is the surface the shop's
        // owned-count sentence was cut in favor of. A PARTIAL kit is the whole
        // point of the frame: three pieces worn lights the 2-piece tier and
        // leaves the 4- and 7-piece tiers dim, so one shot carries both
        // treatments. A complete kit would light every row and prove nothing.
        //
        // The HOVERED piece is deliberately not one of the worn three: it sits
        // in the bag, so the hover runs the real bag tooltip path and the
        // header's count stays the honest worn count.
        const staged = await page.evaluate(() => {
          const game = window.__game;
          const sim = game?.sim;
          if (!sim) return { ok: false, reason: 'no sim' };
          // The tier is level 20, so raise the player before equipping or the
          // equip silently refuses and no tier can read as met.
          try {
            sim.setPlayerLevel?.(20);
          } catch {}
          for (const id of ['furyforged_warhelm', 'furyforged_warspaulders', 'furyforged_girdle']) {
            try {
              sim.addItem(id, 1);
              sim.equipItem(id);
            } catch {}
          }
          try {
            sim.addItem('furyforged_warplate', 1);
          } catch {}
          const meta = sim.players.get(sim.primaryId);
          const worn = Object.values(meta?.equipment ?? {}).filter((id) =>
            String(id).startsWith('furyforged_'),
          ).length;
          const el = document.querySelector('#bags');
          if (el) el.style.display = 'none';
          game?.hud?.toggleBags?.();
          return { ok: true, worn };
        });
        if (!staged.ok) throw new Error(`warfare tooltip setup failed: ${staged.reason}`);
        if (staged.worn !== 3) {
          throw new Error(`expected the partial 3-piece kit, saw ${staged.worn} worn`);
        }
        // toggleBags tracks logical open state, so a page where the bags are
        // already logically open needs a second toggle to reopen (the
        // masterwork-tooltip target's precedent).
        let open = await pollForSize(page, '#bags');
        if (!open) {
          await page.evaluate(() => window.__game?.hud?.toggleBags?.());
          open = await pollForSize(page, '#bags');
        }
        if (!open) throw new Error('the bags window did not open');
        await page.evaluate(() => {
          document.querySelector('.camera-prompt-confirm')?.click();
          // The Ravenpost mail toast lands a few seconds into every offline
          // session and can straddle the capture.
          const banner = document.querySelector('#banner');
          if (banner) banner.style.display = 'none';
          // Real focus fires attachTooltip's focusin arm (the keyboard-nav
          // path), a sturdier trigger than a synthetic mouseenter in headless.
          const cell = Array.from(document.querySelectorAll('#bags button')).find((b) =>
            b.getAttribute('aria-label')?.includes('Furyforged Warplate'),
          );
          cell?.scrollIntoView({ block: 'center' });
          cell?.focus();
        });
        if (!(await pollForSize(page, '#tooltip'))) {
          throw new Error('the item tooltip never appeared through the hover path');
        }
        await wait(300);
        // Verify the frame carries exactly what the shot claims: the set
        // header, the three tiers, and ONE of them lit. No contrast, no shot.
        const block = await page.evaluate(() => {
          const tip = document.querySelector('#tooltip');
          const rows = [...(tip?.querySelectorAll('.tt-set-bonus') ?? [])];
          return {
            header: tip?.querySelector('.tt-set-name')?.textContent ?? '',
            rows: rows.length,
            lit: rows.filter((r) => r.classList.contains('active')).length,
          };
        });
        if (!block.header) throw new Error('the tooltip carries no set-name header');
        if (block.rows !== 3) {
          throw new Error(`expected the 2, 4 and 7 piece tiers, saw ${block.rows} rows`);
        }
        if (block.lit !== 1) throw new Error(`expected one lit tier, saw ${block.lit}`);
        return { clip: '#tooltip' };
      }

      // scene 'sheet': a complete 11-slot WARFARE kit worn, which is the only
      // state in which the sheet's Warfare line reads the tier's new ceiling.
      // Warrior on purpose: the plate family and the two-hander are the one kit
      // a single class can wear end to end.
      const kitted = await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        if (!sim) return { ok: false, reason: 'no sim' };
        try {
          sim.setPlayerLevel?.(20);
        } catch {}
        const kit = [
          'furyforged_warhelm',
          'furyforged_warspaulders',
          'furyforged_warplate',
          'furyforged_girdle',
          'furyforged_legguards',
          'furyforged_gauntlets',
          'furyforged_sabatons',
          'final_argument_greatblade',
          'final_oath_medallion',
          'iron_vow_band',
          'unbroken_circle',
        ];
        for (const id of kit) {
          try {
            sim.addItem(id, 1);
            sim.equipItem(id);
          } catch {}
        }
        const meta = sim.players.get(sim.primaryId);
        const worn = Object.values(meta?.equipment ?? {}).filter((id) => kit.includes(id)).length;
        const el = document.querySelector('#char-window');
        if (el) el.style.display = 'none';
        game?.hud?.toggleChar?.();
        return { ok: true, worn };
      });
      if (!kitted.ok) throw new Error(`warfare kit setup failed: ${kitted.reason}`);
      if (kitted.worn < 11) {
        throw new Error(`only ${kitted.worn} of the 11 WARFARE pieces equipped`);
      }
      if (!(await pollForSize(page, '#char-window'))) throw new Error('char window did not open');
      await wait(500);
      return { clip: '#char-window' };
    },
  },
  {
    key: 'train-window',
    label: 'Train view: station-master recipe training ladder',
    when: ['ui/hud/vendor/train_view', 'ui/hud/vendor/train_window'],
    // Desktop and mobile: the three-state teaching ladder is actionable info (a
    // player decides what to train), so it must read on both form factors.
    variants: [
      { key: 'desktop', charClass: 'warrior', charName: 'Forgeheart' },
      { key: 'mobile', charClass: 'warrior', charName: 'Anvilmar', mobile: true },
    ],
    // Show all three row states in one frame at Forgemistress Darva's forge. Set
    // the viewer's craft skills so the forge ladder renders every state at once:
    // weaponcrafting at tier 1 (skill 30) makes recipe_forgeguard_bulwark_gauntlets
    // TEACHABLE at a 25s fee; armorcrafting at tier 0 (skill 10) leaves
    // recipe_ironbound_warplate_helm LOCKED with its named "Taught at ... 25"
    // requirement; the acquisition-free commons of both crafts read KNOWN. The two
    // combo recipes are grandfathered into knownRecipes for existing saves, so drop
    // them from the set first or they would read KNOWN too. Give the player enough
    // copper that the fee reads affordable. openTrain takes the master's ENTITY id
    // (renderTrain does sim.entities.get(id).templateId), so resolve the entity, not
    // the template id.
    async capture(page, variant) {
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('.gpu-notice-dismiss')?.click();
        document.querySelector('#gpu-notice')?.remove();
      });
      await wait(300);
      // Set state and open the window in ONE evaluate: the ticking sim would drift
      // between two evaluates, and renderTrain reads the state synchronously here.
      const setup = await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        if (!sim) return { ok: false, reason: 'no sim' };
        const master = [...sim.entities.values()].find(
          (e) => e.templateId === 'forgemistress_darva',
        );
        if (!master) return { ok: false, reason: 'no forgemistress_darva entity' };
        const meta = sim.players.get(sim.primaryId);
        if (!meta) return { ok: false, reason: 'no primary player meta' };
        meta.craftSkills = { ...meta.craftSkills, weaponcrafting: 30, armorcrafting: 10 };
        meta.knownRecipes.delete('recipe_forgeguard_bulwark_gauntlets');
        meta.knownRecipes.delete('recipe_ironbound_warplate_helm');
        sim.copper = 100000;
        // The HUD auto-closes the train window when the player is more than 8yd
        // from the master (hud.ts openTrainNpcId proximity check), so stand the
        // player right beside Darva in this SAME evaluate or the next tick closes it.
        const p = sim.player;
        if (p?.pos) {
          p.pos.x = master.pos.x;
          p.pos.z = master.pos.z - 2;
        }
        const el = document.querySelector('#train-window');
        if (el) el.style.display = 'none';
        game.hud.openTrain(master.id);
        return { ok: true };
      });
      if (!setup.ok) throw new Error(`train-window setup failed: ${setup.reason}`);
      const open = await pollForSize(page, '#train-window');
      if (!open) throw new Error('train window did not open');
      // Staging tier-1 weaponcrafting trips the once-ever first-tier explainer
      // modal on a drain-window delay rather than synchronously (the crafting
      // target's trap); poll-dismiss it so the frame carries the ladder.
      for (let i = 0; i < 10; i++) {
        const dismissed = await page.evaluate(() => {
          const ok = document.querySelector('#profession-tutorial .cd-ok');
          if (ok) ok.click();
          return Boolean(ok);
        });
        if (dismissed) break;
        await wait(300);
      }
      await wait(200);
      // Verify the ladder rendered all three states (the whole point of the shot).
      const states = await page.evaluate(() => ({
        known: document.querySelectorAll('#train-window .train-known').length,
        teachable: document.querySelectorAll('#train-window .train-teachable').length,
        locked: document.querySelectorAll('#train-window .train-locked').length,
      }));
      if (!(states.known > 0 && states.teachable > 0 && states.locked > 0)) {
        throw new Error(`train ladder missing a state: ${JSON.stringify(states)}`);
      }
      if (variant?.mobile) {
        // The short landscape viewport cannot show the whole ladder at once, and
        // the teachable (AVAILABLE) row sits last; scroll it to the bottom so the
        // frame carries all three states (a KNOWN and the LOCKED row stay above it).
        await page.evaluate(() => {
          document
            .querySelector('#train-window .train-teachable')
            ?.scrollIntoView({ block: 'end' });
        });
        await wait(300);
      }
      return { clip: '#train-window' };
    },
  },
  {
    key: 'train-window-pending',
    label: 'Train view: Learn in flight (pending row disables, issue #2342)',
    when: ['ui/hud/vendor/train_learn_core'],
    // Desktop and mobile: the pending row IS the first-click feedback (the
    // button reads a disabled Learning state until the trainResult lands), so
    // it must read on both form factors.
    variants: [
      { key: 'desktop', charClass: 'warrior', charName: 'Pendaline' },
      { key: 'mobile', charClass: 'warrior', charName: 'Pendamora', mobile: true },
    ],
    // The forge staging of train-window above (weaponcrafting 30 makes
    // recipe_forgeguard_bulwark_gauntlets the TEACHABLE row), then stage the
    // in-flight state exactly as trainRecipeClicked paints it: open the learn
    // flight on the HUD tracker and repaint. The staged flight never sends the
    // command, because offline the sim answers synchronously and the very next
    // event drain would resolve the row back out of pending; online this state
    // is what the window shows for the whole round trip.
    async capture(page, _variant) {
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('.gpu-notice-dismiss')?.click();
        document.querySelector('#gpu-notice')?.remove();
      });
      await wait(300);
      const setup = await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        if (!sim) return { ok: false, reason: 'no sim' };
        const master = [...sim.entities.values()].find(
          (e) => e.templateId === 'forgemistress_darva',
        );
        if (!master) return { ok: false, reason: 'no forgemistress_darva entity' };
        const meta = sim.players.get(sim.primaryId);
        if (!meta) return { ok: false, reason: 'no primary player meta' };
        meta.craftSkills = { ...meta.craftSkills, weaponcrafting: 30, armorcrafting: 10 };
        meta.knownRecipes.delete('recipe_forgeguard_bulwark_gauntlets');
        meta.knownRecipes.delete('recipe_ironbound_warplate_helm');
        sim.copper = 100000;
        const p = sim.player;
        if (p?.pos) {
          p.pos.x = master.pos.x;
          p.pos.z = master.pos.z - 2;
        }
        const el = document.querySelector('#train-window');
        if (el) el.style.display = 'none';
        game.hud.openTrain(master.id);
        return { ok: true };
      });
      if (!setup.ok) throw new Error(`train-window-pending setup failed: ${setup.reason}`);
      const open = await pollForSize(page, '#train-window');
      if (!open) throw new Error('train window did not open');
      // The once-ever first-tier explainer fires on a drain-window delay
      // (the train-window target's trap); poll-dismiss it before staging the
      // flight so the 5s pending TTL cannot lapse under the dismiss loop.
      for (let i = 0; i < 10; i++) {
        const dismissed = await page.evaluate(() => {
          const ok = document.querySelector('#profession-tutorial .cd-ok');
          if (ok) ok.click();
          return Boolean(ok);
        });
        if (dismissed) break;
        await wait(300);
      }
      const staged = await page.evaluate(() => {
        const game = window.__game;
        const hud = game?.hud;
        if (!hud?.trainLearns) return { ok: false, reason: 'no trainLearns tracker on hud' };
        hud.trainLearns.begin('recipe_forgeguard_bulwark_gauntlets', performance.now());
        hud.renderTrain();
        // The staged skills leave SEVERAL rows teachable (both crafts' tier-0
        // rungs plus the tier-1 weaponcrafting ones); exactly the begun one
        // must read disabled-pending, every copper check passes (affordable
        // rows never disable on their own at the staged purse).
        const disabled = document.querySelectorAll('#train-window .train-teachable:disabled');
        if (disabled.length !== 1) {
          return { ok: false, reason: `expected 1 disabled pending row, got ${disabled.length}` };
        }
        return { ok: true, state: disabled[0].querySelector('.train-state')?.textContent ?? '' };
      });
      if (!staged.ok) throw new Error(`pending staging failed: ${staged.reason}`);
      // Bring the pending row into the frame (the ladder scrolls on both form
      // factors and the combo row sits deep in the weaponcrafting section).
      await page.evaluate(() => {
        document
          .querySelector('#train-window .train-teachable:disabled')
          ?.scrollIntoView({ block: 'center' });
      });
      await wait(300);
      return { clip: '#train-window' };
    },
  },
  {
    key: 'attunement-legibility',
    label: 'Attunement legibility: quest-dialog preview with return cost, first-tier tutorial',
    when: [
      'ui/hud/quest/quest_dialog_controller',
      'sim/quests/profession_quest_effects',
      'ui/hud/professions/profession_tutorial_window',
      'ui/hud/professions/profession_identity_view.ts',
    ],
    // The legibility rule: the full pre-commit picture (majors, hobby,
    // dormancy, and the escalating make-amends return cost) must be visible in
    // the lore-quest dialog BEFORE the player commits, and the one-time tier
    // tutorial must fire at the first tier-1 crossing. The quest variants shoot
    // the q_prof_attune_smith detail at Forgemistress Darva for a fresh
    // unattuned character; the tutorial variant crosses weaponcrafting to
    // skill 26 and lets the REAL 1 Hz sweep emit the event that opens the panel.
    variants: [
      { key: 'quest-desktop' },
      { key: 'quest-mobile', mobile: true },
      { key: 'tutorial-desktop', tutorial: true },
      { key: 'tutorial-mobile', tutorial: true, mobile: true },
    ],
    async capture(page, variant) {
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('#gpu-notice')?.remove();
      });
      await wait(300);
      if (variant?.tutorial) {
        const armed = await page.evaluate(() => {
          const sim = window.__game?.sim;
          const meta = sim?.players?.get(sim.primaryId);
          if (!meta) return { ok: false, reason: 'no primary player meta' };
          meta.craftSkills = { ...meta.craftSkills, weaponcrafting: 26 };
          return { ok: true };
        });
        if (!armed.ok) throw new Error(`tutorial setup failed: ${armed.reason}`);
        // The prof-nudges sweep runs at 1 Hz on sim ticks; the panel opens on
        // the resulting profTierTutorial event, so poll rather than guess.
        const open = await pollForSize(page, '#profession-tutorial');
        if (!open) throw new Error('profession tutorial did not open');
        return { clip: '#profession-tutorial' };
      }
      // Quest-dialog variants: stand beside Darva (the dialog auto-closes on
      // distance like the train window) and open her quest list, then the
      // lore-quest detail row.
      const setup = await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        if (!sim) return { ok: false, reason: 'no sim' };
        const master = [...sim.entities.values()].find(
          (e) => e.templateId === 'forgemistress_darva',
        );
        if (!master) return { ok: false, reason: 'no forgemistress_darva entity' };
        const p = sim.player;
        if (p?.pos) {
          p.pos.x = master.pos.x;
          p.pos.z = master.pos.z - 2;
        }
        const el = document.querySelector('#quest-dialog');
        if (el) el.style.display = 'none';
        game.hud.openQuestDialog(master.id);
        return { ok: true };
      });
      if (!setup.ok) throw new Error(`quest-dialog setup failed: ${setup.reason}`);
      const open = await pollForSize(page, '#quest-dialog');
      if (!open) throw new Error('quest dialog did not open');
      await page.evaluate(() => {
        document.querySelector('#quest-dialog [data-quest="q_prof_attune_smith"]')?.click();
      });
      await wait(400);
      // The detail must carry the pinned-pair preview with the return-cost
      // sentence (the whole point of the shot).
      const hasPreview = await page.evaluate(() =>
        Boolean(document.querySelector('#quest-dialog [data-profession-preview]')),
      );
      if (!hasPreview) throw new Error('attunement preview line missing from the quest detail');
      return { clip: '#quest-dialog' };
    },
  },
  {
    key: 'quest-reward-choice',
    label: 'Choose-one quest reward cards at turn-in (Wolves at the Gate, Marshal Redbrook)',
    when: [
      'ui/hud/quest/quest_reward_choice_view',
      'ui/hud/quest/quest_dialog_controller',
      'sim/content/quest_choice_rewards',
    ],
    // A warrior (the offline default) wears every armor weight, so the turn-in
    // shows every card with the spec default checked. The quest is forced ready
    // in the offline log (its collect items in the bags) and the player parked
    // beside the quest's turn-in NPC (the marshal by default). The old-wolf
    // variant shoots The Old Wolf, whose authored Greyjaw's Pelt Leggings sit in
    // the same list as the band set; the olen variant a dungeon-boss quest, whose
    // authored blue sits beside the rares generated for the other roles.
    variants: [
      { key: 'desktop', beforeLoad: lowGraphicsSeed },
      { key: 'compact', mobile: true, tier: 'compact', beforeLoad: lowGraphicsSeed },
      {
        key: 'old-wolf-desktop',
        quest: { id: 'q_greyjaw', counts: [1], collect: 'greyjaw_fang' },
        beforeLoad: lowGraphicsSeed,
      },
      {
        key: 'olen-desktop',
        quest: { id: 'q_olen', counts: [1], npc: 'scout_maren' },
        beforeLoad: lowGraphicsSeed,
      },
    ],
    async capture(page, variant) {
      const quest = variant.quest ?? { id: 'q_wolves', counts: [8] };
      const questId = quest.id;
      await awaitWorldPainted(page);
      await dismissArrivalGreeting(page);
      if (variant.mobile) await enterTouchTier(page, variant.tier);
      const setup = await page.evaluate((quest) => {
        const game = window.__game;
        const sim = game?.sim;
        if (!sim) return { ok: false, reason: 'no sim' };
        const npcId = quest.npc ?? 'marshal_redbrook';
        const marshal = [...sim.entities.values()].find(
          (e) => e.kind === 'npc' && e.templateId === npcId,
        );
        if (!marshal) return { ok: false, reason: `no ${npcId} entity` };
        if (quest.collect) sim.addItem(quest.collect, 1);
        sim.questLog.set(quest.id, { questId: quest.id, counts: quest.counts, state: 'ready' });
        const p = sim.player;
        p.pos = sim.groundPos(marshal.pos.x + 1.5, marshal.pos.z);
        p.prevPos = { ...p.pos };
        sim.rebucket?.(p);
        game.hud.openQuestDialog(marshal.id);
        return { ok: true };
      }, quest);
      if (!setup.ok) throw new Error(`quest-reward-choice setup failed: ${setup.reason}`);
      if (!(await pollForSize(page, '#quest-dialog'))) throw new Error('quest dialog did not open');
      await page.evaluate((questId) => {
        document.querySelector(`#quest-dialog [data-quest="${questId}"]`)?.click();
      }, questId);
      await wait(600);
      await sweepOverlays(page, 4);
      // The dialog focuses the checked card, whose focus opens its tooltip; drop
      // focus and park the pointer so the shot shows the whole card grid.
      await page.mouse.move(2, 2);
      await page.evaluate(() => {
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      });
      await wait(400);
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      return { clip: '#quest-dialog' };
    },
  },
  {
    key: 'gossip-crafting-shortcut',
    label: "Station master gossip Crafting shortcut (crafting window to the master's craft)",
    when: ['ui/hud/quest/master_craft_core.ts', 'ui/hud/quest/quest_dialog_controller.ts'],
    // The dialog variants shoot Forgemistress Darva's gossip menu (the
    // Crafting row between Training and Unbinding). The window variant seeds
    // a stale persisted tab (cooking; the boot-time woc_crafting_tab read, so
    // it must land in beforeLoad, never capture staging), then either clicks
    // the new row (AFTER: the window opens straight to Weaponcrafting) or
    // falls back to the plain toggle the row replaces (BEFORE source state:
    // the window opens on the stale cooking tab), so ONE recipe photographs
    // both halves of the pair.
    //
    // beforeLoad also marks the first-run camera-mode prompt as already shown
    // (woc.cameraModePrompt.shown): page.screenshot clips paint overlapping
    // page chrome into the #quest-dialog region, and a live camera prompt
    // was covering Training/Crafting/Unbinding in the after-desktop dialog
    // shot. Capture still clicks/removes residual overlays as belt-and-braces.
    variants: [
      {
        key: 'dialog-desktop',
        beforeLoad: (page) =>
          page.evaluateOnNewDocument("localStorage.setItem('woc.cameraModePrompt.shown', '1')"),
      },
      {
        key: 'dialog-mobile',
        mobile: true,
        beforeLoad: (page) =>
          page.evaluateOnNewDocument("localStorage.setItem('woc.cameraModePrompt.shown', '1')"),
      },
      {
        key: 'window-desktop',
        beforeLoad: (page) =>
          page.evaluateOnNewDocument(`
            localStorage.setItem('woc.cameraModePrompt.shown', '1');
            localStorage.setItem('woc_crafting_tab', '"cooking"');
          `),
      },
    ],
    async capture(page, variant) {
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.camera-prompt-backdrop')?.remove();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('#gpu-notice')?.remove();
        // Welcome-mail and other ambient banners paint into the dialog clip
        // the same way the camera prompt does; clear the shared slot.
        const banner = document.querySelector('#banner');
        if (banner) {
          banner.textContent = '';
          banner.style.display = 'none';
        }
      });
      await wait(300);
      // Stand beside Darva (the dialog auto-closes on distance) and open her
      // gossip menu, the attunement-legibility target's idiom. window.__game
      // attaches a beat after the entry flow returns, so retry the staging
      // rather than trusting one fixed wait.
      let setup = { ok: false, reason: 'staging never ran' };
      for (let attempt = 0; attempt < 20 && !setup.ok; attempt++) {
        setup = await page.evaluate(() => {
          const game = window.__game;
          const sim = game?.sim;
          if (!sim) return { ok: false, reason: 'no sim' };
          const master = [...sim.entities.values()].find(
            (e) => e.templateId === 'forgemistress_darva',
          );
          if (!master) return { ok: false, reason: 'no forgemistress_darva entity' };
          const p = sim.player;
          if (p?.pos) {
            p.pos.x = master.pos.x;
            p.pos.z = master.pos.z - 2;
          }
          const el = document.querySelector('#quest-dialog');
          if (el) el.style.display = 'none';
          game.hud.openQuestDialog(master.id);
          return { ok: true };
        });
        if (!setup.ok) await wait(500);
      }
      if (!setup.ok) throw new Error(`gossip setup failed: ${setup.reason}`);
      const open = await pollForSize(page, '#quest-dialog');
      if (!open) throw new Error('quest dialog did not open');
      // Re-clear overlays after the dialog opens: a delayed camera prompt or
      // welcome-mail banner can still land on top of the clip region.
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-backdrop')?.remove();
        const banner = document.querySelector('#banner');
        if (banner) {
          banner.textContent = '';
          banner.style.display = 'none';
        }
      });
      if (variant?.key !== 'window-desktop') {
        // The mobile dialog scrolls internally and the service rows sit at
        // the bottom: bring the subject row (Crafting; the Unbind row on a
        // BEFORE source tree) into frame or the shot photographs the fold.
        // Assert the row exists so a contaminated or empty dialog cannot
        // ship as the PR's before/after evidence.
        const hasSubject = await page.evaluate(() => {
          const row =
            document.querySelector('#quest-dialog [data-crafting]') ??
            document.querySelector('#quest-dialog [data-unbind]');
          row?.scrollIntoView({ block: 'center' });
          return Boolean(row);
        });
        if (!hasSubject) {
          throw new Error(
            'quest dialog missing Crafting/Unbinding subject row for gossip-crafting-shortcut',
          );
        }
        await wait(300);
        return { clip: '#quest-dialog' };
      }
      await page.evaluate(() => {
        const row = document.querySelector('#quest-dialog [data-crafting]');
        if (row) {
          row.click();
        } else {
          document.querySelector('#quest-dialog [data-close]')?.click();
          window.__game?.hud?.toggleCrafting?.();
        }
      });
      const windowOpen = await pollForSize(page, '#crafting-window');
      if (!windowOpen) throw new Error('crafting window did not open');
      return { clip: '#crafting-window' };
    },
  },
  {
    key: 'station-props',
    label: 'Crafting-station scenery (Eastbrook forge)',
    when: ['render/stations', 'src/sim/content/professions'],
    variants: [{ key: 'desktop', charClass: 'warrior', charName: 'Forgeheart' }],
    // A world-scene shot of the Eastbrook forge station props (anvil + reused
    // crate/barrel clutter) beside Forgemistress Darva, framed the way a player
    // walks up to it. The station sits at STATIONS station_eastbrook_forge
    // {x:7, z:16.5} (content/professions.ts); stand a few yards south-east and
    // face it (the gather-node facing idiom: atan2(dx, dz) toward the target).
    // The GLB streams in on first view, so wait generously before the frame.
    // Full-viewport shot (return {}), no selector clip: this is scenery, not a
    // window, and the corner minimap with its new station diamond marker rides
    // along.
    async capture(page) {
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('.gpu-notice-dismiss')?.click();
        document.querySelector('#gpu-notice')?.remove();
        const p = window.__game?.sim?.player;
        if (p?.pos) {
          // Eastbrook forge station (content/professions.ts station_eastbrook_forge).
          const forge = { x: 7, z: 16.5 };
          p.pos.x = 10;
          p.pos.z = 10;
          p.facing = Math.atan2(forge.x - p.pos.x, forge.z - p.pos.z);
        }
      });
      // The anvil GLB and station clutter stream in on first view; wait generously.
      await wait(4500);
      await page.evaluate(() => document.querySelector('#gpu-notice')?.remove());
      return {};
    },
  },
  {
    key: 'party-below-target',
    label: 'Party frames clear the target buff strip',
    when: ['party_below_target'],
    variants: [
      { key: 'desktop', charClass: 'paladin', charName: 'Overlap' },
      { key: 'mobile', charClass: 'paladin', charName: 'Overlap', mobile: true },
      // The common case: an unwrapped strip, where the full 2x2 party fits
      // above the move joystick (the 18-aura variant shows the degraded
      // one-row-plus-scroll extreme).
      { key: 'mobile-light', charClass: 'paladin', charName: 'Overlap', mobile: true, auras: 6 },
    ],
    async capture(page, variant) {
      await page.evaluate((auraCount) => {
        const sim = window.__game.sim;
        const me = sim.primaryId;
        const p = sim.player;
        // Party state lives on the PartyMachine (sim.party); assemble the
        // struct directly (offline invites queue stale cards).
        const pm = sim.party;
        const roster = [
          ['Brightoak', 'druid'],
          ['Stormcaller', 'shaman'],
          ['Nightblade', 'rogue'],
          ['Emberlyn', 'mage'],
        ];
        const pids = roster.map(([name, cls], i) => {
          const pid = sim.addPlayer(cls, name);
          const e = sim.entities.get(pid);
          if (e) {
            e.pos = { x: p.pos.x + (i % 4) * 2 - 3, y: p.pos.y, z: p.pos.z + 2 };
            e.prevPos = { ...e.pos };
          }
          return pid;
        });
        const party = {
          id: pm.nextPartyId++,
          leader: me,
          members: [me, ...pids],
          raid: false,
          raidGroups: new Map(),
          lootStrategies: {},
        };
        pm.parties.set(party.id, party);
        pm.partyByPid.set(me, party.id);
        for (const q of pids) pm.partyByPid.set(q, party.id);
        // Target a nearby mob and load its strip with enough auras that the
        // wrapped rows exceed the old hand-tuned below-target offset.
        let mob = null;
        for (const e of sim.entities.values()) {
          if (e.kind === 'mob' && e.ownerId === null && !e.dead) {
            mob = e;
            break;
          }
        }
        if (!mob) return;
        mob.pos = { x: p.pos.x + 2, y: p.pos.y, z: p.pos.z + 8 };
        mob.prevPos = { ...mob.pos };
        sim.rebucket(mob);
        sim.targetEntity(mob.id);
        for (let i = 0; i < auraCount; i++) {
          sim.applyAura(mob, {
            id: `overlap_probe_${i}`,
            name: `Probe ${i}`,
            kind: 'dot',
            value: 1,
            remaining: 600,
            duration: 600,
            sourceId: me,
            school: 'shadow',
          });
        }
      }, variant.auras ?? 18);
      await wait(1200);
      // Becoming leader auto-opens Loot Settings on the frame the HUD notices
      // the new party; close it AFTER that frame so the corner stays clean.
      await page.evaluate(() => window.__game.hud.closeLootSettings?.());
      if (variant.mobile) {
        // Expand the party chip (persisted-collapse default) so the member
        // frames render below the strip; poll its own aria-expanded state.
        for (let i = 0; i < 8; i++) {
          const state = await page.evaluate(() => {
            const chip = document.querySelector('#party-frames [aria-expanded]');
            if (!chip) return 'no-chip';
            if (chip.getAttribute('aria-expanded') === 'true') return 'expanded';
            chip.click();
            return 'clicked';
          });
          if (state === 'expanded' || state === 'no-chip') break;
          await wait(400);
        }
      }
      await wait(600);
      return {};
    },
  },
  {
    key: 'target-of-target',
    label: 'Target-of-target mini-frame beside the target frame, clear of the aura strip',
    when: ['totarget', 'ui/target_of_target'],
    variants: [
      { key: 'desktop', charClass: 'warrior', charName: 'Marksman' },
      // Slider maximum: the mini zoom compounds --target-frame-scale, so the
      // 18px gap and the top-aligned anchor must hold at the largest frame.
      { key: 'desktop-scale-max', charClass: 'warrior', charName: 'Marksman', frameScale: 1.15 },
      // Move mode: the unlocked frame grows a dashed outline and the corner
      // button lights gold; the mini must stay clear of both.
      { key: 'desktop-unlocked', charClass: 'warrior', charName: 'Marksman', unlockFrame: true },
      // Party pushed below the target: the painter measures frame + strip only,
      // so the beside-the-frame mini must no longer interact with the pushed rows.
      { key: 'desktop-party', charClass: 'paladin', charName: 'Marksman', party: true },
      // Boss rank: the move button moves to right: -30px and the dragon emblem
      // overhangs the portrait side, so the mini takes the widened boss gap.
      { key: 'desktop-boss', charClass: 'warrior', charName: 'Marksman', boss: true },
      { key: 'mobile', charClass: 'mage', charName: 'Marksman', mobile: true },
      // The mini as the interface editor now sees it, moved by a REAL pointer drag
      // (see the capture below) rather than a seeded localStorage box: the drag
      // runs MovableFrame end to end and proves BOTH halves of the move, the
      // re-home onto #ui and the .hud-frame-detached rules that restate the mini
      // zoom, the portrait-left order and the bar-height var it stops inheriting
      // from #target-frame. Docked, the mini is anchored beside the target frame
      // and cannot land anywhere else at all.
      { key: 'desktop-arranged', charClass: 'warrior', charName: 'Marksman', arranged: true },
    ],
    async capture(page, variant) {
      // The spawn greeting (Ferryman Odo) is a #tutorial-greeting MODAL that
      // dismissEntryOverlays does not cover. It sits over the middle of every frame
      // shot and, worse, swallows the pointer events an arrange-mode drag needs, so
      // clear it (and any leftover entry chrome) before anything else runs.
      await page.evaluate(() => {
        document.querySelector('#tutorial-greeting [data-close]')?.click();
        document.querySelector('#tutorial-greeting [data-skip]')?.click();
        document.querySelector('button.tut-skip')?.click();
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('#gpu-notice')?.remove();
      });
      await wait(400);
      await page.evaluate(
        ({ withParty, asBoss }) => {
          const game = window.__game;
          const sim = game.sim;
          const me = sim.primaryId;
          const p = sim.player;
          if (withParty) {
            // Party state lives on the PartyMachine (sim.party); assemble the
            // struct directly (offline invites queue stale cards).
            const pm = sim.party;
            const roster = [
              ['Brightoak', 'druid'],
              ['Stormcaller', 'shaman'],
              ['Nightblade', 'rogue'],
              ['Emberlyn', 'mage'],
            ];
            const pids = roster.map(([name, cls], i) => {
              const pid = sim.addPlayer(cls, name);
              const e = sim.entities.get(pid);
              if (e) {
                e.pos = { x: p.pos.x + (i % 4) * 2 - 3, y: p.pos.y, z: p.pos.z + 2 };
                e.prevPos = { ...e.pos };
              }
              return pid;
            });
            const party = {
              id: pm.nextPartyId++,
              leader: me,
              members: [me, ...pids],
              raid: false,
              raidGroups: new Map(),
              lootStrategies: {},
            };
            pm.parties.set(party.id, party);
            pm.partyByPid.set(me, party.id);
            for (const q of pids) pm.partyByPid.set(q, party.id);
          }
          // Target a nearby mob, make it target US (a mob's target-of-target is
          // its aggro target), and load the strip so its first wrapped row
          // reaches the frame's right edge, the old collision band.
          let mob = null;
          for (const e of sim.entities.values()) {
            if (e.kind === 'mob' && e.ownerId === null && !e.dead) {
              mob = e;
              break;
            }
          }
          if (!mob) return;
          // Boss variant: re-template the mob to a boss record so the HUD's
          // rank resolution (MOBS[templateId].boss) applies the .boss chrome.
          if (asBoss) mob.templateId = 'mirefen_broodmother';
          mob.pos = { x: p.pos.x + 2, y: p.pos.y, z: p.pos.z + 8 };
          mob.prevPos = { ...mob.pos };
          sim.rebucket(mob);
          sim.targetEntity(mob.id);
          mob.aggroTargetId = me;
          // The same call the options row lands on (applySetting delegates here).
          game.hud.setShowTargetOfTarget(true);
          for (let i = 0; i < 9; i++) {
            sim.applyAura(mob, {
              id: `tot_probe_${i}`,
              name: `Probe ${i}`,
              kind: 'dot',
              value: 1,
              remaining: 600,
              duration: 600,
              sourceId: me,
              school: 'shadow',
            });
          }
        },
        { withParty: !!variant.party, asBoss: !!variant.boss },
      );
      if (variant.frameScale) {
        await page.evaluate((scale) => {
          document.documentElement.style.setProperty('--target-frame-scale', String(scale));
        }, variant.frameScale);
      }
      await wait(1200);
      if (variant.party) {
        // Becoming leader auto-opens Loot Settings on the frame the HUD notices
        // the new party; close it AFTER that frame so the scene stays clean.
        await page.evaluate(() => window.__game.hud.closeLootSettings?.());
      }
      if (variant.unlockFrame) {
        await page.evaluate(() => document.querySelector('#target-frame > .tf-move-btn')?.click());
      }
      // The global toggle, not the target frame's own button: the mini has no
      // corner button of its own while locked, so this is its only route loose.
      // Then DRAG it with real pointer events, the same gesture a player makes,
      // so the shot is evidence that MovableFrame actually moves this frame
      // rather than that a seeded localStorage box parses.
      if (variant.arranged) {
        // The public seam the "Unlock interface" option row itself calls, NOT
        // unlockInterfaceThroughTheOption: that helper drives hud.toggleOptionsMenu,
        // a TOGGLE, and this capture's staging leaves it out of phase, so it closed
        // the menu instead of opening it and the interface stayed LOCKED. The drag
        // below then fell through to the world and click-to-move walked the player
        // across the shot. The option row is covered by interface-unlock-option.
        await page.evaluate(() => window.__game?.hud?.toggleInterfaceUnlock?.());
        await wait(500);
        const grab = await page.evaluate(() => {
          const el = document.getElementById('totarget-frame');
          if (!el) return null;
          const r = el.getBoundingClientRect();
          // The frame BODY, clear of the corner move button and the SE grip, which
          // own their own gestures (MovableFrame skips a drag started on a button).
          return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
        });
        if (grab) {
          await page.mouse.move(grab.x, grab.y);
          await page.mouse.down();
          // Stepped, because MovableFrame positions from pointermove deltas and a
          // single jump would leave the drag untested at every intermediate point.
          await page.mouse.move(grab.x + 300, grab.y + 250, { steps: 12 });
          await page.mouse.up();
        }
      }
      await wait(600);
      return {};
    },
  },
  {
    key: 'confirm-gates',
    label: 'Confirm dialogs: spirit-healer revive + marks purchases',
    when: ['ui/hud/delve/delve_board_controller', 'tests/hud_confirm_gates'],
    variants: [
      { key: 'healer-desktop', scene: 'healer' },
      { key: 'heroic-desktop', scene: 'heroic' },
      { key: 'delve-desktop', scene: 'delve' },
      { key: 'healer-mobile', scene: 'healer', mobile: true },
      { key: 'heroic-mobile', scene: 'heroic', mobile: true },
    ],
    // Each scene stages the pre-existing one-tap action and takes it through the
    // REAL button so the shot proves the confirm dialog now gates it. Full-frame
    // shots: the dialog matters together with the scene it interrupts (ghost
    // prompt / vendor window / delve board).
    async capture(page, variant) {
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('#gpu-notice')?.remove();
      });
      await wait(300);
      if (variant.scene === 'healer') {
        // Die, release through the real death overlay button, then stand at the
        // Pale Keeper so the ghost prompt offers the healer revive.
        await page.evaluate(() => {
          const sim = window.__game?.sim;
          if (!sim) return;
          sim.player.hp = 1;
          sim.player.dead = true;
        });
        await wait(600);
        await page.evaluate(() => document.querySelector('#release-btn')?.click());
        await wait(600);
        await page.evaluate(() => {
          const sim = window.__game?.sim;
          if (!sim) return;
          for (const ent of sim.entities.values()) {
            if (ent.kind === 'npc' && ent.templateId === 'spirit_healer') {
              sim.player.pos.x = ent.pos.x + 2;
              sim.player.pos.z = ent.pos.z + 2;
              break;
            }
          }
        });
        await wait(600);
        // The Keeper's raise is a conversation now (no ghost-prompt button): open the
        // same gate the world click and the interact key reach.
        await page.evaluate(() => window.__game?.hud.requestSpiritHealerResurrect());
      } else if (variant.scene === 'heroic') {
        await page.evaluate(() => {
          const game = window.__game;
          const sim = game?.sim;
          if (!sim) return;
          sim.addItem('heroic_mark', 60);
          for (const ent of sim.entities.values()) {
            if (ent.kind === 'npc' && ent.templateId === 'heroic_quartermaster') {
              game.hud.openHeroicVendor(ent.id);
              break;
            }
          }
        });
        await wait(500);
        await page.evaluate(() =>
          document.querySelector('#vendor-window .vendor-item:not([disabled])')?.click(),
        );
      } else {
        // Unlock the delve shop stock and fund the marks wallet, then buy
        // through the real shop-tab button.
        await page.evaluate(() => {
          const game = window.__game;
          const sim = game?.sim;
          if (!sim) return;
          const meta = sim.players.get(sim.player.id);
          if (meta) {
            meta.delveMarks = 99;
            meta.delveClears = {
              'collapsed_reliquary:normal': 20,
              'collapsed_reliquary:heroic': 20,
            };
          }
          for (const ent of sim.entities.values()) {
            if (ent.kind === 'npc' && ent.templateId === 'brother_halven') {
              game.hud.delveBoard.open(ent.id);
              break;
            }
          }
        });
        await wait(500);
        await page.evaluate(() =>
          document.querySelector('#delve-board [data-board-tab="shop"]')?.click(),
        );
        await wait(400);
        await page.evaluate(() =>
          document.querySelector('#delve-board [data-buy]:not([disabled])')?.click(),
        );
      }
      await pollForSize(page, '#confirm-dialog');
      return {};
    },
  },
  {
    key: 'held-weapon-variants',
    label: 'Held weapon model variants (mainhand + dual-wield offhand)',
    when: ['src/ui/weapon_variants.ts', 'tests/held_weapon_models.test.ts'],
    variants: [
      {
        key: 'cleaver-mainhand',
        charClass: 'warrior',
        charName: 'Cleaverjaw',
        items: ['gravewyrm_cleaver'],
        // Mirrored three-quarter: the mainhand (the subject) is the RIGHT hand.
        yawFactor: 1.28,
      },
      {
        key: 'dual-fang',
        charClass: 'rogue',
        charName: 'Twinfang',
        items: ['mirejaw_fang_knife', 'mirejaw_fang_knife'],
      },
    ],
    // A world-scene shot of the character facing the camera with the listed items
    // equipped (second item, when present, goes to the offhand slot: the
    // dual-wield case). Full-viewport shot (return {}): the subject is the 3D
    // held model, not a window.
    async capture(page, variant) {
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('#gpu-notice')?.remove();
      });
      await wait(300);
      await page.evaluate((shot) => {
        const game = window.__game;
        const sim = game.sim;
        const player = sim.player;
        sim.setPlayerLevel?.(30, player.id);
        // Draw the weapons: the held (not sheathed) pose is the subject.
        if (player.weaponStowed) game.world.toggleWeaponStow();
        const [mainId, offId] = shot.items;
        // Aim each hand explicitly: the no-slot resolver (desiredEquipSlot) routes
        // a dual-wielder's one-hander into an empty offhand, which would leave the
        // starter weapon in the mainhand.
        sim.addItem(mainId, 1, player.id);
        sim.equipItemToSlot(mainId, 'mainhand', player.id);
        if (offId) {
          sim.addItem(offId, 1, player.id);
          sim.equipItemToSlot(offId, 'offhand', player.id);
        }
        // Step away from the spawn campfire so the held models read against clean
        // ground, then park the camera in front of the character, pulled back and
        // level, so the whole body and both hands are in frame.
        player.pos.x += 6;
        player.pos.z += 4;
        game.input.camDist = 5.5;
        game.input.camPitch = 0.1;
        // Three-quarter front view: an edge-on blade reads as a sliver from dead
        // ahead; the off-angle shows the weapon's profile. The factor picks which
        // hand is nearest the camera (below PI favors the left, above the right).
        game.input.camYaw = player.facing + Math.PI * (shot.yawFactor ?? 0.72);
      }, variant);
      // The weapon GLBs and the rig settle, and the levelup/deed banners fade.
      await wait(4500);
      const equipped = await page.evaluate(() => {
        const player = window.__game.sim.player;
        return { mainhand: player.mainhandItemId, offhand: player.offhandItemId };
      });
      if (equipped.mainhand !== variant.items[0]) {
        throw new Error(`mainhand equip failed: ${JSON.stringify(equipped)}`);
      }
      if (variant.items[1] && equipped.offhand !== variant.items[1]) {
        throw new Error(`offhand equip failed: ${JSON.stringify(equipped)}`);
      }
      return {};
    },
  },
  {
    key: 'perf-overlay-ornament',
    label: 'Performance Overlay window: gilded ornament pilot',
    when: ['ui/perf_ornament_svg', 'ui/perf_overlay_settings'],
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      // The first-spawn "Choose Your Camera" prompt can still be up (or
      // reappear) at this point even after enterOfflineGame's own dismissal
      // pass; confirm it before touching the options menu, or it sits on top
      // of (and dims) the window this target is trying to shoot.
      await page.evaluate(() => document.querySelector('.camera-prompt-confirm')?.click());
      await wait(300);
      // The whole point of this target is the gilded ornament, which sheds
      // itself at the low effect tier by design (see tokens.css); this
      // sandbox auto-detects low under software rendering, so force the
      // attribute the drop rule actually reads rather than skip the shot.
      await page.evaluate(() => document.documentElement.setAttribute('data-fx-level', 'ultra'));
      await page.evaluate(() => {
        const el = document.querySelector('#options-menu');
        if (el) el.style.display = 'none';
        window.__game?.hud?.toggleOptionsMenu?.();
      });
      const open = await pollForSize(page, '#options-menu');
      if (!open) return {};
      await page.evaluate(() => {
        const btns = [
          ...document.querySelectorAll('#options-menu button, #options-menu .opt-tile'),
        ];
        const perfBtn = btns.find((b) => /performance overlay/i.test(b.textContent || ''));
        perfBtn?.click();
      });
      const wide = await pollForSize(page, '#options-menu.perf-wide');
      if (!wide) return {};
      // Scroll the panel body all the way down: issue #2569 (the ornament
      // scrolling with the content) only shows up once the panel has
      // actually scrolled. Try the post-fix `.perf-scroll` wrapper first and
      // fall back to the pre-fix scrolling host itself, so this one capture
      // works for both a before and an after shot.
      await page.evaluate(() => {
        const scrollHost =
          document.querySelector('#options-menu.perf-wide .perf-scroll') ??
          document.querySelector('#options-menu.perf-wide');
        if (scrollHost) scrollHost.scrollTop = scrollHost.scrollHeight;
      });
      await wait(150);
      return { clip: '#options-menu' };
    },
  },
  {
    key: 'gathering-rhythm',
    label: 'Gathering rhythm: gather cast bar + fishing bobber and bite (Professions 2.0)',
    when: [
      'professions/fishing',
      'professions/gathering',
      'combat/casting_lifecycle',
      'render/fishing_bobber',
      'render/cast_bar',
    ],
    // The gather rework turns the instant harvest into a short visible cast and the
    // fixed 5 s fishing cast into a bite minigame. The gather variants shoot
    // mid-cast at the eastbrook ore vein (the base tree grants instantly, so
    // the SAME recipe degrades honestly to the post-harvest frame). The
    // fishing variants stand at the hunted Mirror Lake shore spot: the wait
    // shot shows the constant waiting bar plus the new bobber (base: the old
    // filling bar, no bobber); the bite shot polls the chat log for the bite
    // line and shoots inside the reaction window (base: the poll times out
    // after the old cast lands, degrading to the post-catch frame). Both
    // bring-ups still the local mobs first: mob damage cancels a cast and a
    // boar camp sits near the vale vein.
    variants: [
      { key: 'desktop-gather-cast' },
      { key: 'mobile-gather-cast', mobile: true },
      { key: 'desktop-fishing-wait', fishing: true },
      { key: 'desktop-fishing-bite', fishing: true, bite: true },
    ],
    async capture(page, variant) {
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('.gpu-notice-dismiss')?.click();
        for (const e of window.__game?.world?.entities?.values?.() ?? []) {
          if (e.kind !== 'mob') continue;
          e.dead = true;
          e.hp = 0;
          e.aiState = 'dead';
          e.respawnTimer = 9999;
          e.corpseTimer = 9999;
          e.inCombat = false;
        }
      });
      if (variant?.fishing) {
        await page.evaluate(async () => {
          const game = window.__game;
          const p = game?.world?.player;
          if (!p) return;
          const { groundHeight, waterLevelAt } = await import('/src/sim/world.ts');
          const { PLAYER_SWIM_DEPTH } = await import('/src/sim/pathfind.ts');
          const { LAKE } = await import('/src/sim/content/zone1.ts');
          const seed = game.world.cfg.seed;
          const dists = [4, 8, 12, 16, 20, 24];
          const fishable = (x, z, facing) => {
            const sin = Math.sin(facing);
            const cos = Math.cos(facing);
            return dists.some(
              (d) =>
                groundHeight(x + sin * d, z + cos * d, seed) <
                waterLevelAt(x + sin * d, z + cos * d) - PLAYER_SWIM_DEPTH,
            );
          };
          let spot = null;
          for (let r = LAKE.radius * 0.7; r <= LAKE.radius * 1.8 && !spot; r += 1) {
            for (let i = 0; i < 72 && !spot; i++) {
              const a = (i / 72) * Math.PI * 2;
              const x = LAKE.x + Math.cos(a) * r;
              const z = LAKE.z + Math.sin(a) * r;
              if (groundHeight(x, z, seed) < waterLevelAt(x, z)) continue;
              const facing = Math.atan2(LAKE.x - x, LAKE.z - z);
              if (fishable(x, z, facing)) spot = { x, z, facing };
            }
          }
          if (!spot) return;
          p.pos.x = spot.x;
          p.pos.y = groundHeight(spot.x, spot.z, seed);
          p.pos.z = spot.z;
          p.facing = spot.facing;
          game.world.addItem('simple_fishing_pole', 1);
        });
        await wait(1200);
        await page.evaluate(() => {
          window.__game.world.useItem('simple_fishing_pole');
        });
        if (variant?.bite) {
          // The hidden delay tops out at 8 s bare-handed; the reaction window
          // (3 s) is generous enough for the settle frame plus the shot.
          for (let i = 0; i < 45; i++) {
            const bit = await page.evaluate(() =>
              (document.querySelector('#chatlog')?.textContent ?? '').includes('takes the bait'),
            );
            if (bit) break;
            await wait(250);
          }
          await wait(250);
          return {};
        }
        await wait(1500);
        return {};
      }
      await page.evaluate(() => {
        const game = window.__game;
        const meshes = game?.renderer?.gatherNodeMeshes ?? [];
        // Instanced batches (the v0.33.0 draw-call diet): resolve the vein to
        // (batch, index) and read the instance matrix translation.
        const byId = (id) => {
          for (const m of meshes) {
            const ids = m.userData?.gatherNodeIds;
            const i = Array.isArray(ids) ? ids.indexOf(id) : -1;
            if (i !== -1) {
              const e = m.instanceMatrix.array;
              return { id, x: e[i * 16 + 12], y: e[i * 16 + 13], z: e[i * 16 + 14] };
            }
          }
          return null;
        };
        const node = byId('ore_eastbrook_1') ?? byId(meshes[0]?.userData?.gatherNodeIds?.[0]);
        const p = game?.world?.player;
        if (!node || !p) return;
        p.pos.x = node.x + 2.5;
        p.pos.y = node.y;
        p.pos.z = node.z + 2.5;
        p.facing = Math.atan2(node.x - p.pos.x, node.z - p.pos.z);
        window.__p12bShotNodeId = node.id ?? null;
      });
      await wait(1200);
      await page.evaluate(() => {
        const game = window.__game;
        if (window.__p12bShotNodeId) game.world.harvestNode(window.__p12bShotNodeId);
      });
      // Mid-cast at the 2.5 s base duration; on the base tree the grant has
      // already landed and the frame shows the harvest outcome instead.
      await wait(900);
      return {};
    },
  },
  {
    // $WOC holder-tier badges (Ascendant Sigils reskin). Stages a row of players
    // whose holderTier spans all four bands (coin, gem, sigil, regalia) so one
    // frame shows the ladder on real nameplates, over a bright and a darkened
    // scene (exposure is dropped for the dark variant; the DOM badges float over
    // the canvas and stay bright, which is the whole legibility test), a close-up
    // for badge detail, and the inspect/player-card surface.
    key: 'holder-tier',
    label: 'Ascendant Sigils badges (holder + contributor)',
    // .ts-suffixed so the substring match does not also fire on the *.test.ts files.
    when: ['ui/holder_tier.ts', 'ui/dev_tier.ts', 'render/nameplate_painter.ts'],
    variants: [
      { key: 'ladder-bright' },
      { key: 'ladder-dark' },
      { key: 'closeup' },
      { key: 'card' },
      { key: 'dev-ladder-bright' },
      { key: 'dev-ladder-dark' },
      { key: 'dev-card' },
    ],
    async capture(page, variant) {
      const mode = variant?.key ?? 'ladder-bright';
      const staged = await page.evaluate((mode) => {
        const g = window.__game;
        const sim = g?.sim;
        const p = sim?.player;
        if (!g || !sim || !p) return { ok: false, reason: 'offline world is unavailable' };
        g.renderer.showDevBadges = true;
        // A holder ladder spanning every band: Ember/Gilded (coins), Whale (gem),
        // Titanforged/Worldforger (sigils), Worldbearer/Sovereign (regalia).
        const HOLDER = [
          { holderTier: 1, name: 'Emberlyn', cls: 'mage', bal: 1 },
          { holderTier: 5, name: 'Goldwyn', cls: 'paladin', bal: 10000 },
          { holderTier: 7, name: 'Whalimir', cls: 'warrior', bal: 1000000 },
          { holderTier: 12, name: 'Titanys', cls: 'druid', bal: 50000000 },
          { holderTier: 16, name: 'Forgemara', cls: 'priest', bal: 90000000 },
          { holderTier: 17, name: 'Worlding', cls: 'hunter', bal: 100000000 },
          { holderTier: 18, name: 'Sovryn', cls: 'rogue', bal: 1000000000 },
        ];
        // The contributor ladder: five merged-PR rungs (Tinkerer to Worldwright).
        const DEV = [
          { devTier: 1, name: 'Tinkwyn', cls: 'mage', prs: 1 },
          { devTier: 2, name: 'Artifica', cls: 'rogue', prs: 5 },
          { devTier: 3, name: 'Runael', cls: 'warlock', prs: 15 },
          { devTier: 4, name: 'Archibald', cls: 'paladin', prs: 30 },
          { devTier: 5, name: 'Wrightlynn', cls: 'druid', prs: 70 },
        ];
        // Verified-empty open terrain so nothing clutters the row.
        p.pos.x = -200;
        p.pos.z = 0;
        let set;
        let dark = false;
        let camDist = 22;
        let camPitch = 0.3;
        let spacing = 4;
        let zAhead = 9;
        if (mode === 'closeup') {
          set = HOLDER.slice(4);
          camDist = 6.5;
          camPitch = 0.14;
          spacing = 3.4;
          zAhead = 6;
        } else if (mode === 'card') {
          set = [HOLDER[6]]; // Sovereign holder card
        } else if (mode === 'dev-card') {
          set = [DEV[4]]; // Worldwright contributor card
        } else if (mode === 'dev-ladder-bright' || mode === 'dev-ladder-dark') {
          set = DEV;
          dark = mode === 'dev-ladder-dark';
        } else {
          set = HOLDER; // ladder-bright / ladder-dark
          dark = mode === 'ladder-dark';
        }
        const isCard = mode.indexOf('card') >= 0;
        const ids = [];
        set.forEach((row, i) => {
          const pid = sim.addPlayer(row.cls, row.name);
          const e = sim.entities.get(pid);
          if (!e) return;
          e.level = 60;
          if (row.holderTier != null) {
            e.holderTier = row.holderTier;
            e.holderBalance = row.bal;
          }
          if (row.devTier != null) {
            e.devTier = row.devTier;
            e.devMergedPrs = row.prs;
          }
          e.hp = e.maxHp;
          e.dead = false;
          e.pos.x = p.pos.x + (i - (set.length - 1) / 2) * spacing;
          e.pos.z = p.pos.z + zAhead;
          e.pos.y = p.pos.y;
          ids.push(pid);
        });
        p.facing = 0; // look +z toward the line-up
        g.input.camYaw = 0;
        g.input.camPitch = camPitch;
        g.input.camDist = camDist;
        // Darken the 3D scene for the dark variants: the DOM nameplate badges are
        // positioned over the canvas, so they keep full brightness while the world
        // behind them goes dark. A display-only harness tweak, not shipped code.
        g.renderer.setBrightness(dark ? 0.1 : 1);
        window.__ladderIds = ids;
        window.__ladderCardPid = isCard ? ids[0] : null;
        return { ok: true, count: ids.length };
      }, mode);
      if (!staged.ok) throw new Error(staged.reason);
      await wait(1200);
      // Re-assert pose right before the shot so no drift/fall/combat sneaks in.
      await page.evaluate(() => {
        const g = window.__game;
        const p = g.sim.player;
        (window.__ladderIds || []).forEach((id) => {
          const e = g.sim.entities.get(id);
          if (!e) return;
          e.hp = e.maxHp;
          e.dead = false;
          e.inCombat = false;
          e.pos.y = p.pos.y;
        });
      });
      if (mode.indexOf('card') >= 0) {
        const shown = await page.evaluate(() => {
          const g = window.__game;
          const pid = window.__ladderCardPid;
          if (pid == null) return false;
          g.hud.openInspect(pid);
          const el = document.querySelector('#inspect-window');
          return !!el && getComputedStyle(el).display !== 'none';
        });
        if (!shown) throw new Error('inspect/player-card window did not open');
        await wait(400);
        return { clip: '#inspect-window' };
      }
      await wait(300);
      return {};
    },
  },
  {
    key: 'p13-bag-actions',
    label: 'Bag item action menu (disenchant / salvage / apply enchant)',
    when: [
      'bag_item_context_menu',
      'bag_item_action_menu',
      'enchant_apply_view',
      'item_slot_labels',
    ],
    // Four states of the bag-action surface: the desktop right-click menu, the same
    // menu from a mobile tap (the mobile arm), the stronger
    // destruction warning (the only held copy is signed masterwork), and the
    // Apply Enchant picker (the first render sink for enchant names). The recipe
    // branches on variant.key; menu opening goes through the REAL bound events
    // (contextmenu / click on the bag row), never a debug hook.
    variants: [
      { key: 'menu-desktop' },
      { key: 'menu-mobile', mobile: true },
      { key: 'confirm-special', confirm: true },
      { key: 'picker', picker: true },
      { key: 'picker-mobile', picker: true, mobile: true },
      // The TARGET step (step two of the picker): worn gear is enchanted in
      // place, so an equipped copy lists there beside the bagged ones, tagged
      // with its equipment slot. The dual-wield variant is a rogue with the SAME
      // sword in both hands, the case the slot discriminator exists for: two
      // identical item ids, two separate rows.
      { key: 'targets', targets: true },
      { key: 'targets-mobile', targets: true, mobile: true },
      { key: 'targets-dualwield', targets: true, dualWield: true, charClass: 'rogue' },
      // #2466: the two holdings that painted two rows with ONE accessible name.
      // A heroic variant renders its BASE item's display name (classic
      // behavior), so a plain base beside a plain heroic copy was two rows of
      // identical text; and both fingers share the one "Finger" slot label, so
      // identical rings worn on each hand read alike. Each is its own scene
      // because they land in different families (bagged vs worn) and carry
      // different discriminators.
      { key: 'targets-heroic', targets: true, heroicPair: true },
      { key: 'targets-heroic-mobile', targets: true, heroicPair: true, mobile: true },
      { key: 'targets-rings', targets: true, rings: true, drill: 'Ring' },
      { key: 'targets-rings-mobile', targets: true, rings: true, drill: 'Ring', mobile: true },
      // Riftbound bands take ring enchants at every rung: a worn S band and a
      // bagged upgraded, gemmed band both list as plain target rows (they were
      // once refused by id and never offered).
      { key: 'targets-riftband', targets: true, riftBand: true, drill: 'Ring' },
      {
        key: 'targets-riftband-mobile',
        targets: true,
        riftBand: true,
        drill: 'Ring',
        mobile: true,
      },
      // The #2415 replace flow: already-enchanted copies list as FLAGGED
      // replace rows (worn and bagged families both, the meta naming the
      // enchant a confirm would destroy), and accepting one runs the
      // destroy-confirm dialog that names the doomed enchant, the no-refund
      // ruling, and the reagent cost.
      { key: 'targets-replace', targets: true, replace: true },
      { key: 'targets-replace-mobile', targets: true, replace: true, mobile: true },
      { key: 'replace-confirm', targets: true, replace: true, replaceConfirm: true },
      // The confirm on touch: this dialog carries the most copy of any state
      // here (what dies, the no-refund ruling, what survives, the price), so
      // the narrow landscape viewport is where it is most likely to wrap or
      // clip, and it needs its own capture rather than a desktop stand-in.
      {
        key: 'replace-confirm-mobile',
        targets: true,
        replace: true,
        replaceConfirm: true,
        mobile: true,
      },
      // QoL re-apply: a copy (worn AND bagged) already carrying the PICKED
      // enchant. The sim now allows this (a normal replace netting to the
      // same stats: the accept just burns reagents and trains Enchanting),
      // so both rows stay enabled, tagged "Already applied" in the plain
      // meta style rather than the destructive one.
      { key: 'targets-same-enchant', targets: true, sameEnchant: true },
      { key: 'targets-same-enchant-mobile', targets: true, sameEnchant: true, mobile: true },
      // Accepting a same-enchant row still routes through the ONE confirm
      // family (same dialog, same no-refund line): only the picker row's
      // tag and enabled state changed, not the confirm step itself.
      {
        key: 'same-enchant-confirm',
        targets: true,
        sameEnchant: true,
        replaceConfirm: true,
      },
    ],
    async capture(page, variant) {
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('.gpu-notice-dismiss')?.click();
      });
      const staged = await page.evaluate(
        (
          wantsConfirm,
          wantsPicker,
          wantsTargets,
          wantsDualWield,
          wantsReplace,
          wantsHeroicPair,
          wantsRings,
          wantsSameEnchant,
          wantsRiftBand,
        ) => {
          const game = window.__game;
          const sim = game?.sim;
          if (!game || !sim?.player) return { ok: false, reason: 'offline world unavailable' };
          if (wantsRiftBand) {
            // The dev kit mints two maxed (essenced, gemmed) S bands on the
            // fingers through the real rift path (the band tooltip target's
            // idiom); unequipping one gives a WORN band and a BAGGED band.
            sim.setPlayerLevel?.(20);
            sim.chat?.('/dev bis prot');
            sim.unequipItem?.('ring2');
            sim.addItem('arcane_dust', 6);
            return { ok: true, itemName: 'Chime Dust' };
          }
          if (wantsSameEnchant) {
            // The QoL re-apply scene: a WORN copy and a BAGGED copy both
            // already carrying enchant_weapon_might, the same enchant the
            // drill step targets by default ('Might'), so both families
            // land on the sim's now-enabled same-enchant row instead of the
            // old disabled one. Real ids only, never a hand-written payload.
            sim.addItemInstance('eastbrook_arming_sword', {
              enchant: 'enchant_weapon_might',
              rolled: { stats: { str: 2 } },
            });
            sim.equipItemToSlot('eastbrook_arming_sword', 'mainhand');
            sim.addItemInstance('eastbrook_arming_sword', {
              enchant: 'enchant_weapon_might',
              rolled: { stats: { str: 2 } },
            });
            sim.addItem('arcane_dust', 6);
            return { ok: true, itemName: 'Chime Dust' };
          }
          if (wantsHeroicPair) {
            // #2466: a base item and its HEROIC variant, two ids that resolve to
            // ONE display name. Both copies stay PLAIN, which is the worst case:
            // no state tag separates them either, so the heroic mark is the only
            // thing between the two rows. Real content ids, never a hand-written
            // name.
            sim.addItem('gravewyrm_thornmaul', 1);
            sim.addItem('heroic_gravewyrm_thornmaul', 1);
            sim.addItem('arcane_dust', 6);
            return { ok: true, itemName: 'Chime Dust' };
          }
          if (wantsRings) {
            // #2466: one ring id worn on BOTH fingers. ring1 and ring2 share the
            // single "Finger" label, so the two rows were identical down to the
            // byte and both stayed activatable. The rings are epic and carry a
            // level requirement, so the player is levelled first (the ladder
            // target's own idiom) or equipItem refuses them.
            const p = sim.entities.get(sim.playerId);
            if (p) p.level = 60;
            sim.addItem('iron_vow_band', 1);
            sim.equipItemToSlot('iron_vow_band', 'ring1');
            sim.addItem('iron_vow_band', 1);
            sim.equipItemToSlot('iron_vow_band', 'ring2');
            sim.addItem('arcane_dust', 6);
            return { ok: true, itemName: 'Chime Dust' };
          }
          if (wantsReplace) {
            // The #2415 scene: a WORN enchanted copy (the in-place replace
            // target), a bagged copy carrying a DIFFERENT enchant (the flagged
            // bagged replace row, signed so the swap's carry-through is the
            // one on screen), and a plain bagged copy (the classic target), so
            // the target step paints all three families at once. Real ids
            // only, never hand-written display strings.
            //
            // The bagged victim carries ALL THREE surviving facts (#2421): the
            // signature, a masterwork bake (str, distinct from the int the
            // enchant contributes, so the confirm's kept line and the tooltip's
            // own attribution split agree), and an armed bind-on-trade lock.
            // That is what puts a full "Kept: ..." line on screen; the worn
            // copy stays plain-enchanted, so the same shot also shows the arm
            // that deliberately claims no bind state. The bagged plain copy of
            // the SAME item id is the mixed holding whose twin now says so.
            sim.addItemInstance('eastbrook_arming_sword', {
              enchant: 'enchant_weapon_agility',
              rolled: { stats: { agi: 2 } },
            });
            sim.equipItemToSlot('eastbrook_arming_sword', 'mainhand');
            sim.addItemInstance('eastbrook_arming_sword', {
              signer: 'Aldric',
              enchant: 'enchant_weapon_intellect',
              rolled: { masterwork: true, stats: { int: 2, str: 3 } },
              bindOnTrade: true,
            });
            sim.addItem('eastbrook_arming_sword', 1);
            sim.addItem('arcane_dust', 6);
            return { ok: true, itemName: 'Chime Dust' };
          }
          if (wantsTargets) {
            // One sword WORN (the in-place target) and one in the bags (the
            // classic target), so the target step shows both families at once.
            // The dual-wield scene aims BOTH hands explicitly.
            sim.addItem('eastbrook_arming_sword', 1);
            sim.equipItemToSlot('eastbrook_arming_sword', 'mainhand');
            if (wantsDualWield) {
              sim.addItem('eastbrook_arming_sword', 1);
              sim.equipItemToSlot('eastbrook_arming_sword', 'offhand');
            }
            sim.addItem('eastbrook_arming_sword', 1);
            sim.addItem('arcane_dust', 6);
            sim.addItem('arcane_essence', 1);
            return { ok: true, itemName: 'Chime Dust' };
          }
          if (wantsPicker) {
            // Chime Essence is the one reagent that reaches ALL THREE tiers, so
            // the picker opened on it is the motivating case for the tier
            // grouping. Held counts leave a mix of ready and short rows, so the
            // affordability lines stay exercised too.
            sim.addItem('arcane_essence', 4);
            sim.addItem('arcane_dust', 6);
            sim.addItem('resonant_steel', 1);
            return { ok: true, itemName: 'Chime Essence' };
          }
          if (wantsConfirm) {
            // The ONLY held copy is a signed masterwork instance, so the confirm
            // must take the stronger-warning path.
            sim.addItemInstance('eastbrook_arming_sword', {
              signer: 'Aldric',
              rolled: { masterwork: true, stats: { str: 2 } },
            });
            return { ok: true, itemName: 'Eastbrook Arming Sword' };
          }
          sim.addItem('eastbrook_arming_sword', 1);
          return { ok: true, itemName: 'Eastbrook Arming Sword' };
        },
        Boolean(variant?.confirm),
        Boolean(variant?.picker),
        Boolean(variant?.targets),
        Boolean(variant?.dualWield),
        Boolean(variant?.replace),
        Boolean(variant?.heroicPair),
        Boolean(variant?.rings),
        Boolean(variant?.sameEnchant),
        Boolean(variant?.riftBand),
      );
      if (!staged.ok) throw new Error(staged.reason);
      await page.evaluate(() => {
        const game = window.__game;
        if (!document.querySelector('#bags')?.checkVisibility?.()) game.hud.toggleBags();
      });
      if (!(await pollForSize(page, '#bags'))) throw new Error('bags window did not open');
      // Open the menu through the real handler: contextmenu on desktop, a plain
      // tap (click) on the mobile-touch variant, on the granted item's bag row.
      const opened = await page.evaluate((itemName) => {
        // Occupied squares only: empty cells share the bag-item class (with
        // .empty) and would swallow the dispatch. The staged stack is found by
        // its aria-label (which carries the localized display name).
        const rows = [...document.querySelectorAll('#bags .bag-item:not(.empty)')];
        const el =
          rows.find((r) => (r.getAttribute('aria-label') ?? '').includes(itemName)) ??
          rows[rows.length - 1];
        if (!el) return false;
        const r = el.getBoundingClientRect();
        const ev = new MouseEvent(
          document.body.classList.contains('mobile-touch') ? 'click' : 'contextmenu',
          {
            bubbles: true,
            cancelable: true,
            clientX: r.x + r.width / 2,
            clientY: r.y + r.height / 2,
          },
        );
        el.dispatchEvent(ev);
        return true;
      }, staged.itemName);
      if (!opened) throw new Error('no bag row to open the action menu on');
      if (!(await pollForSize(page, '#ctx-menu'))) throw new Error('action menu did not open');
      if (variant?.confirm) {
        // Click the Disenchant row (row two: the classic action is row one).
        await page.evaluate(() => {
          const rows = [...document.querySelectorAll('#ctx-menu .ctx-item')];
          rows[1]?.click();
        });
        if (!(await pollForSize(page, '#confirm-dialog')))
          throw new Error('destruction confirm did not open');
        await wait(300);
        return { clip: '#ui' };
      }
      if (variant?.picker || variant?.targets) {
        // Click the Apply Enchant row by its act token: the reagent's menu is no
        // longer a single-action list (the per-copy Lock Item row sits LAST since
        // #3042), so the old last-row click shot the lock instead of the picker.
        const drilled = await page.evaluate(() => {
          const row =
            document.querySelector('#ctx-menu .ctx-item[data-act="applyEnchant"]') ??
            [...document.querySelectorAll('#ctx-menu .ctx-item')].find((r) =>
              (r.textContent ?? '').includes('Apply Enchant'),
            );
          if (!row) return false;
          row.click();
          return true;
        });
        // A missed drill must FAIL, not shoot the still-open action menu
        // labelled as the picker (both share #ctx-menu, so pollForSize alone
        // cannot tell them apart).
        if (!drilled) throw new Error('no Apply Enchant row on the reagent menu');
        await wait(500);
        if (!(await pollForSize(page, '#ctx-menu'))) throw new Error('enchant picker did not open');
        if (variant?.targets) {
          // Drill one step further into the TARGET list by clicking the weapon
          // enchant's own row (matched by its localized name, so a reordered
          // enchant table cannot silently shoot the wrong step).
          // Matched by the enchant's own localized name, so a reordered enchant
          // table cannot silently shoot the wrong step. The ring scenes need a
          // RING enchant rather than the weapon default.
          const drilled = await page.evaluate((match) => {
            const rows = [...document.querySelectorAll('#ctx-menu .ctx-item[data-act]')];
            const row = rows.find((r) => (r.textContent ?? '').includes(match)) ?? rows[0];
            if (!row) return false;
            row.click();
            return true;
          }, variant?.drill ?? 'Might');
          if (!drilled) throw new Error('no affordable enchant row to drill into');
          await wait(500);
          if (!(await pollForSize(page, '#ctx-menu')))
            throw new Error('enchant target step did not open');
          if (variant?.replaceConfirm) {
            // Accept path of the #2415 flow: click the BAGGED replace row
            // (its act token is the discriminator) and shoot the confirm
            // dialog that names the doomed enchant, the no-refund ruling,
            // and the reagent cost.
            const clicked = await page.evaluate(() => {
              const row = document.querySelector('#ctx-menu .ctx-item[data-act^="replace:"]');
              if (!row) return false;
              row.click();
              return true;
            });
            if (!clicked) throw new Error('no bagged replace row to confirm');
            if (!(await pollForSize(page, '#confirm-dialog')))
              throw new Error('replace confirm did not open');
          }
        }
        await wait(300);
        return { clip: '#ui' };
      }
      await wait(300);
      return { clip: '#ui' };
    },
  },
  {
    key: 'p14-vendor-sell-all',
    label:
      'Vendor right-click menu Sell all (N), and the destroy prompt defaulting to the full stack',
    when: [
      'bag_item_context_menu',
      'bag_item_action_menu',
      'ui/bags_window',
      'ui/vendor_sell_quantity',
    ],
    // Two states this diff adds: the vendor right-click/tap menu's new Sell
    // all (N) row (desktop and mobile), and the destroy-quantity prompt now
    // defaulting to the FULL held count instead of 1. The destroy variant
    // never opens a vendor: discardQuest only reaches the prompt outside
    // vendor mode (bagItemAction resolves the vendor branch first).
    variants: [
      { key: 'sell-all-desktop' },
      { key: 'sell-all-mobile', mobile: true },
      { key: 'destroy-default', destroy: true },
    ],
    async capture(page, variant) {
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('.gpu-notice-dismiss')?.click();
        document.querySelector('#gpu-notice')?.remove();
      });
      await wait(300);
      if (variant?.destroy) {
        // A held quest stack, no vendor: boar_hide is a real inert quest item
        // (no `use`), so a plain click resolves to discardQuest.
        const staged = await page.evaluate(() => {
          const game = window.__game;
          const sim = game?.sim;
          if (!sim?.player) return { ok: false, reason: 'offline world unavailable' };
          sim.addItem('boar_hide', 4);
          return { ok: true };
        });
        if (!staged.ok) throw new Error(`destroy-default setup failed: ${staged.reason}`);
        await page.evaluate(() => {
          const game = window.__game;
          if (!document.querySelector('#bags')?.checkVisibility?.()) game.hud.toggleBags();
        });
        if (!(await pollForSize(page, '#bags'))) throw new Error('bags window did not open');
        const clicked = await page.evaluate(() => {
          const rows = [...document.querySelectorAll('#bags .bag-item:not(.empty)')];
          const el =
            rows.find((r) => (r.getAttribute('aria-label') ?? '').includes('Bristly Boar Hide')) ??
            rows[rows.length - 1];
          if (!el) return false;
          el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
          return true;
        });
        if (!clicked) throw new Error('no bag row to click for the destroy prompt');
        if (!(await pollForSize(page, '.discard-item-prompt')))
          throw new Error('destroy prompt did not open');
        await wait(200);
        return { clip: '#ui' };
      }
      // The vendor Sell all (N) scene: open a vendor (its bags companion opens
      // automatically, openVendor's own wiring; calling toggleBags() again
      // here would just close it, per PR #3547's screenshot post-mortem), grant
      // a multi-copy sellable stack, then right-click it (desktop) or tap it
      // (mobile) to open the menu through the real handler.
      const setup = await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        if (!sim) return { ok: false, reason: 'no sim' };
        const bree = [...sim.entities.values()].find((e) => e.templateId === 'quartermaster_bree');
        if (!bree) return { ok: false, reason: 'no quartermaster_bree entity' };
        const p = sim.player;
        if (!p?.pos) return { ok: false, reason: 'no player' };
        p.pos.x = bree.pos.x + 2;
        p.pos.z = bree.pos.z;
        p.prevPos = { ...p.pos };
        sim.addItem('baked_bread', 8);
        const el = document.querySelector('#vendor-window');
        // Force hidden first so the size poll cannot pass on a window left up
        // by an earlier target in the same run (the vendor-tool-gate precedent).
        if (el) el.style.display = 'none';
        game.hud.openVendor(bree.id);
        return { ok: true };
      });
      if (!setup.ok) throw new Error(`vendor-sell-all setup failed: ${setup.reason}`);
      if (!(await pollForSize(page, '#vendor-window')))
        throw new Error('vendor window did not open');
      if (!(await pollForSize(page, '#bags'))) throw new Error('bags companion did not open');
      await wait(200);
      const opened = await page.evaluate(() => {
        const rows = [...document.querySelectorAll('#bags .bag-item:not(.empty)')];
        const el =
          rows.find((r) => (r.getAttribute('aria-label') ?? '').includes('Cottage Loaf')) ??
          rows[rows.length - 1];
        if (!el) return false;
        const r = el.getBoundingClientRect();
        const ev = new MouseEvent(
          document.body.classList.contains('mobile-touch') ? 'click' : 'contextmenu',
          {
            bubbles: true,
            cancelable: true,
            clientX: r.x + r.width / 2,
            clientY: r.y + r.height / 2,
          },
        );
        el.dispatchEvent(ev);
        return true;
      });
      if (!opened) throw new Error('no bag row to open the vendor menu on');
      if (!(await pollForSize(page, '#ctx-menu'))) throw new Error('vendor menu did not open');
      const hasSellAll = await page.evaluate(() =>
        [...document.querySelectorAll('#ctx-menu .ctx-item')].some(
          (r) => r.getAttribute('data-act') === 'sellAll',
        ),
      );
      if (!hasSellAll) throw new Error('the Sell all row did not paint');
      await wait(300);
      return { clip: '#ui' };
    },
  },
  {
    key: 'chrome-icons',
    label: 'HUD chrome icons (side rail, mobile bar, More tray)',
    when: ['ui/ui_icons', 'ui/chrome_icon_art', 'public/ui/chrome'],
    // The icons live on three surfaces, and each is its own clip: the desktop rail is a
    // narrow column a full-HUD frame renders too small to judge, and the mobile set splits
    // between the always-visible bottom bar and the More tray behind a toggle.
    variants: [
      { key: 'desktop-rail' },
      { key: 'mobile-bar', mobile: true },
      { key: 'mobile-more-tray', mobile: true, moreTray: true },
    ],
    async capture(page, variant) {
      if (variant?.moreTray) {
        await dismissEntryOverlays(page);
        await page.evaluate(() => {
          // A fresh offline character may receive Ferryman Odo's one-time
          // arrival note after the shared entry helper has settled. It is
          // unrelated to chrome-icon review and otherwise covers the tray.
          document.querySelector('#tutorial-greeting')?.remove();
          document.querySelector('#mobile-more')?.click();
        });
        if (!(await pollForSize(page, '#mobile-extra-controls')))
          throw new Error('mobile More tray did not open');
        await wait(400);
        return { clip: '#mobile-extra-controls' };
      }
      // Both remaining clips are persistent chrome, already on screen after entry; the wait
      // only lets the launcher art decode so a shot never lands on a half-painted rail.
      await wait(600);
      const sel = variant?.mobile ? '#mobile-combat-controls' : '#side-buttons';
      if (!(await pollForSize(page, sel))) throw new Error(`${sel} never laid out`);
      return { clip: sel };
    },
  },
  {
    key: 'landing-play-console',
    label: 'Landing page play console (world picker, Play button, tip) on the web shell',
    // The pre-game home page: any index.html or shell.css change can move what a
    // first-time visitor sees before they log in, so shoot the console itself.
    // Web only: the native and desktop shells hide parts of the console (see the
    // body.native-app / desktop-app rules in hud.css); the phone variant shows the
    // trimmed mode-select layout hud.mobile.css owns.
    when: ['index.html', 'styles/shell.css'],
    variants: [
      { key: 'desktop-web', landing: true, beforeLoad: lowGraphicsSeed },
      { key: 'mobile-web', landing: true, mobile: true, beforeLoad: lowGraphicsSeed },
    ],
    async capture(page) {
      if (!(await pollForSize(page, '#mode-select'))) {
        throw new Error('landing play console did not render');
      }
      await page.evaluate(() => {
        document.querySelector('#mode-select')?.scrollIntoView({ block: 'center' });
      });
      await wait(300);
      return { clip: '#mode-select' };
    },
  },
  {
    key: 'steam-wishlist',
    label: 'Steam wishlist reminder on the landing shell and desktop/mobile chrome',
    when: ['src/ui/steam_wishlist'],
    variants: [
      { key: 'homepage-header-web', landing: true, beforeLoad: lowGraphicsSeed },
      {
        key: 'homepage-header-borderless-1366',
        landing: true,
        beforeLoad: stubBorderlessDesktopBridge,
        borderless: true,
      },
      { key: 'homepage-footer-web', landing: true, beforeLoad: lowGraphicsSeed, footer: true },
      {
        key: 'desktop-community-tray',
        beforeLoad: lowGraphicsSeed,
        communityTray: true,
        charClass: 'warrior',
        charName: 'Thorgar',
      },
      {
        key: 'mobile-more-tray',
        landing: true,
        mobile: true,
        beforeLoad: lowGraphicsSeed,
        moreTray: true,
      },
    ],
    async capture(page, variant) {
      if (variant?.communityTray) {
        await page.setViewport({ width: 1120, height: 560 });
        await dismissEntryOverlays(page);
        await page.waitForFunction(
          () => !document.body.classList.contains('steam-wishlist-pending'),
          { timeout: 10000, polling: 100 },
        );
        await page.evaluate(() => {
          document.querySelector('#tutorial-greeting')?.remove();
          const menu = document.querySelector('#community-menu');
          if (menu instanceof HTMLDetailsElement) menu.open = true;
        });
        if (!(await pollForSize(page, '#community-hud .community-tray'))) {
          const state = await page.evaluate(() => {
            const box = (selector) => {
              const element = document.querySelector(selector);
              if (!(element instanceof HTMLElement)) return null;
              const rect = element.getBoundingClientRect();
              return {
                display: getComputedStyle(element).display,
                width: rect.width,
                height: rect.height,
              };
            };
            return {
              start: box('#start-screen'),
              ui: box('#ui'),
              hud: box('#community-hud'),
              tray: box('#community-hud .community-tray'),
            };
          });
          throw new Error(`desktop Community tray did not open: ${JSON.stringify(state)}`);
        }
        await wait(400);
        return { clip: '#community-hud .community-tray' };
      }
      if (variant?.moreTray) {
        await page.evaluate(() => {
          // This frame reviews the static tray composition, not world state.
          // Stage the same open classes/ARIA that Hud's real mobile-more click
          // owns, while staying on the landing boot so a cold renderer cannot
          // make a UI-only screenshot nondeterministic.
          document.body.classList.add('game-active', 'mobile-touch', 'mobile-more-open');
          const ui = document.querySelector('#ui');
          if (ui instanceof HTMLElement) ui.style.display = 'block';
          document.querySelector('#mobile-extra-controls')?.setAttribute('aria-hidden', 'false');
          document.querySelector('#mobile-more')?.setAttribute('aria-expanded', 'true');
        });
        if (!(await pollForSize(page, '#mobile-extra-controls'))) {
          throw new Error('mobile More tray did not open');
        }
        await wait(400);
        return { clip: '#mobile-extra-controls' };
      }
      if (variant?.borderless) {
        await page.setViewport({ width: 1366, height: 768 });
        await page.waitForFunction(
          () => document.querySelector('#desktop-login-exit')?.hidden === false,
          { timeout: 10000, polling: 100 },
        );
      }
      if (variant?.footer) {
        await page.evaluate(() => {
          document.querySelector('.homepage-footer')?.scrollIntoView({ block: 'end' });
        });
        await wait(300);
        return { clip: '.homepage-footer' };
      }
      if (!(await pollForSize(page, '.homepage-header', 10, 200))) {
        throw new Error('home-page header did not render');
      }
      return { clip: '.homepage-header' };
    },
  },
  {
    key: 'p14-instance-tooltip',
    label: 'Bag tooltip: enchant attribution on the per-copy bonus stat lines',
    when: ['item_instance_tooltip'],
    // The two shapes the attribution has to get right: a plain enchanted copy
    // (the whole bonus is the enchant's) and an enchanted MASTERWORK copy (the
    // bonus splits between the enchant and the masterwork bake). Both stage one
    // copy per page and read the tooltip through the real focus path.
    variants: [
      {
        key: 'enchanted',
        instance: { enchant: 'enchant_chest_stamina', rolled: { stats: { sta: 4 } } },
      },
      {
        key: 'enchanted-masterwork',
        instance: {
          signer: 'Aldric',
          enchant: 'enchant_chest_stamina',
          rolled: { masterwork: true, stats: { sta: 7 } },
        },
      },
    ],
    async capture(page, variant) {
      // The DEF name, not the id-shaped guess: militia_vest displays as
      // "Militia Chainvest", and the cell lookup keys on the accessible name.
      await openBagsWithInstance(page, 'militia_vest', variant.instance);
      await focusBagCell(page, 'Militia Chainvest');
      await pollForSize(page, '#tooltip');
      await wait(300);
      return { clip: '#ui' };
    },
  },
  {
    key: 'p14-material-hint',
    label: 'Bag tooltip: purpose hint on an enchanting material',
    when: ['material_hint_view'],
    // One arcane tier and one typed resonant, so both hint wordings (quality
    // band vs armor/weapon material) are visible.
    variants: [
      { key: 'dust', itemId: 'arcane_dust', name: 'Chime Dust' },
      { key: 'timber', itemId: 'resonant_timber', name: 'Resonant Timber' },
    ],
    async capture(page, variant) {
      await openBagsWithInstance(page, variant.itemId, null);
      await focusBagCell(page, variant.name);
      await pollForSize(page, '#tooltip');
      await wait(300);
      return { clip: '#ui' };
    },
  },
  {
    key: 'p14-bag-glyphs',
    label: 'Bag grid: per-kind instance corner glyphs',
    when: ['bag_instance_glyph_view'],
    // One stack of every marker kind side by side, which is the only way to see
    // whether the corner actually distinguishes them: signed, enchanted,
    // bind-on-trade, masterwork, and a plain copy for the baseline.
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('.gpu-notice-dismiss')?.click();
        document.querySelector('#gpu-notice')?.remove();
        const sim = window.__game?.sim;
        if (!sim?.player) throw new Error('offline world unavailable');
        sim.addItemInstance('copper_ore', { signer: 'Aldric' }, undefined, 4);
        sim.addItemInstance('militia_vest', {
          enchant: 'enchant_chest_stamina',
          rolled: { stats: { sta: 4 } },
        });
        sim.addItemInstance('resonant_steel', { bindOnTrade: true }, undefined, 2);
        sim.addItemInstance('worn_sword', {
          signer: 'Aldric',
          rolled: { masterwork: true, stats: { str: 2 } },
        });
        sim.addItem('arcane_dust', 7);
        const game = window.__game;
        if (!document.querySelector('#bags')?.checkVisibility?.()) game.hud.toggleBags();
      });
      if (!(await pollForSize(page, '#bags'))) throw new Error('bags window did not open');
      await wait(500);
      return { clip: '#bags' };
    },
  },
  {
    key: 'deed-missing-poi-places',
    label:
      'Book of Deeds: an unearned wayfarer deed names which places are still missing, not just a bare count',
    when: ['sim/deeds.ts', 'ui/deeds_window', 'ui/deeds_view', 'ui/entity_i18n'],
    // Nine of Thornpeak Heights' ten named places already visited, one held
    // back deliberately (Gravewyrm Sanctum), so the card's new missing-places
    // line has exactly one name to show instead of an empty or ten-item list.
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      let opened = false;
      for (let attempt = 0; attempt < 3 && !opened; attempt++) {
        await page.evaluate(() => {
          const sim = window.__game?.sim;
          if (sim?.primary?.deedStats?.visited) {
            const visited = [
              'poi:thornpeak_heights:highwatch',
              'poi:thornpeak_heights:stalker_ridge',
              'poi:thornpeak_heights:deeprock_burrows',
              'poi:thornpeak_heights:ogre_foothills',
              'poi:thornpeak_heights:drogmars_war_camp',
              'poi:thornpeak_heights:stormcrag',
              'poi:thornpeak_heights:the_glimmermere',
              'poi:thornpeak_heights:wyrmcult_tents',
              'poi:thornpeak_heights:revenant_fields',
            ];
            for (const id of visited) sim.primary.deedStats.visited.add(id);
          }
          const el = document.querySelector('#deeds-window');
          if (el) el.style.display = 'none';
          window.__game?.hud?.openDeeds?.('exploration');
        });
        opened = await pollForSize(page, '#deeds-window', 10, 500);
      }
      if (!opened) throw new Error('deeds window did not open');
      await page.evaluate(() => {
        const input = document.querySelector('#deeds-window .deed-search');
        if (!(input instanceof HTMLInputElement)) return;
        input.value = 'Thornpeak Heights';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await wait(400);
      return { clip: '#deeds-window' };
    },
  },
  {
    key: 'desktop-update-card',
    label: 'Desktop (Electron) auto-update card: checking / downloading / ready',
    // `when` deliberately omits src/styles/shell.css and src/ui/ui_icons.ts even
    // though both carry part of this card's look: each is a large shared surface
    // whose mostly-unrelated edits would re-shoot these three variants on a big
    // fraction of PRs. A pure styling pass on the card should list one of the
    // four owning files (or this script) in its diff anyway.
    when: [
      'src/ui/desktop_update_toast.ts',
      'src/ui/desktop_update_view.ts',
      'electron/updater.cjs',
      'electron/update_events.cjs',
    ],
    // The card is shell-level (pre-game and in-world alike), so `landing`
    // shots on the marketing shell frame it against a stable background. Each
    // variant replays the whitelisted event sequence the Electron shell would
    // send for that state.
    variants: [
      {
        key: 'checking',
        landing: true,
        beforeLoad: stubDesktopUpdateBridge,
        events: [{ type: 'checking' }],
      },
      {
        key: 'downloading',
        landing: true,
        beforeLoad: stubDesktopUpdateBridge,
        events: [
          { type: 'checking' },
          { type: 'available', version: '0.34.1' },
          { type: 'progress', percent: 40 },
        ],
      },
      {
        key: 'ready',
        landing: true,
        beforeLoad: stubDesktopUpdateBridge,
        events: [
          { type: 'checking' },
          { type: 'available', version: '0.34.1' },
          { type: 'downloaded', version: '0.34.1' },
        ],
      },
    ],
    async capture(page, variant) {
      const armed = await page.evaluate((events) => {
        if (typeof window.__updateEventCb !== 'function') return false;
        for (const e of events) window.__updateEventCb(e);
        return true;
      }, variant.events);
      if (!armed) throw new Error('desktop update bridge did not initialize');
      if (!(await pollForSize(page, '#desktop-update-toast', 10, 300))) {
        throw new Error('desktop update card did not render');
      }
      return { clip: '#desktop-update-toast' };
    },
  },
  {
    key: 'bow-cast-pose',
    label: 'Hunter mid-cast with a bow: the drawn hold, not the caster gesture',
    when: ['render/characters/skin_attack', 'players/bow_hold_anim', 'build_bow_hold_anim'],
    variants: [{ key: 'long-draw-desktop', charClass: 'hunter', charName: 'Drawick' }],
    async capture(page, _variant) {
      // Entry is async: stage against the world global, not a fixed settle.
      await page.waitForFunction(() => !!window.__game?.sim?.player, {
        timeout: 90000,
        polling: 250,
      });
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('#gpu-notice')?.remove();
      });
      await wait(300);
      const staged = await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        if (!game || !sim || !player) return { ok: false, reason: 'offline world unavailable' };
        sim.setPlayerLevel?.(60, player.id);
        sim.addItem('direfang_greatblade', 1);
        sim.equipItem('direfang_greatblade');
        sim.changeWeaponSkin('winterbite');
        return { ok: true };
      });
      if (!staged.ok) throw new Error(`bow cast staging failed: ${staged.reason}`);
      // Level-up deed banners cross mid-screen for seconds after the grant.
      await wait(9000);
      await page.evaluate(() => {
        const b = document.querySelector('#banner');
        if (b) b.style.display = 'none';
        const game = window.__game;
        const sim = game?.sim;
        const p = sim?.player;
        if (game?.input) game.input.camDist = 6;
        // Long Draw is a 35yd damage cast and the nearest spawn sits past it.
        let best = null;
        let bestD = Infinity;
        for (const e of sim?.entities?.values?.() ?? []) {
          if (e === p || e.kind !== 'mob' || e.dead) continue;
          const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
          if (d < bestD) {
            bestD = d;
            best = e;
          }
        }
        if (best) {
          // 15yd: outside Long Draw's minRange 8 dead zone (the classic ranged
          // rule casting_lifecycle enforces, and the reason a 6yd stance was
          // refused with no error line) and well inside its 35yd range.
          p.pos.x = best.pos.x - 15;
          p.pos.z = best.pos.z;
          // prevPos MUST follow the teleport (tests/CLAUDE.md's recipe). Without
          // it the next tick sees a 40yd delta, reads the player as moving, and
          // movement cancels the cast: the whole reason this shot would not fire.
          p.prevPos = { ...p.pos };
          p.facing = Math.atan2(best.pos.x - p.pos.x, best.pos.z - p.pos.z);
          p.prevFacing = p.facing;
          sim.targetEntity(best.id);
        }
        // Assign the slot in the SAME evaluate as the click: the HUD repaints
        // from its saved slot map and drops an older assignment.
        game.hud.hotbarActions[0] = { type: 'ability', id: 'aimed_shot' };
        game.hud.saveSlotMap?.();
      });
      await page.click('.action-btn[data-hotbar-slot="1"]');
      // Shoot INSIDE the 3s cast, past the fade-in so the pose is fully driven.
      await wait(1200);
      const cast = await page.evaluate(() => {
        const p = window.__game?.sim?.player;
        return { casting: !!p?.castingAbility, ability: p?.castingAbility ?? null };
      });
      // biome-ignore lint/suspicious/noUndeclaredEnvVars: Screenshot-only CLI input is not a Turbo task dependency.
      if (!cast.casting && process.env.SHOT_BASELINE !== '1') {
        throw new Error(`the cast never started: ${JSON.stringify(cast)}`);
      }
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      return {};
    },
  },
  {
    key: 'mech-weapon-skins',
    label: 'Weapon skins on the Combat Mech: which weapon shows, and in which hand',
    // The rule module decides WHICH types apply, the manifest and assets decide
    // what the body actually holds, and skin_attack decides how it is swung.
    when: [
      'sim/content/weapon_skin_rules',
      'render/characters/skin_attack',
      'render/characters/manifest',
      'render/characters/assets',
    ],
    // One hunter, one greatblade, four looks. The class-rig variant is the
    // CONTROL: it must be pixel-identical before and after, since the whole
    // change is scoped to the body that shows the equipped weapon.
    variants: [
      {
        key: 'hunter-classrig-bow-desktop',
        charClass: 'hunter',
        charName: 'Fenwick',
        catalog: 'class',
        skinId: 'winterbite',
      },
      {
        key: 'hunter-mech-bow-desktop',
        charClass: 'hunter',
        charName: 'Fenwick',
        catalog: 'mech',
        skinId: 'winterbite',
      },
      {
        key: 'hunter-mech-gun-desktop',
        charClass: 'hunter',
        charName: 'Fenwick',
        catalog: 'mech',
        skinId: 'encore_bow',
      },
      {
        key: 'hunter-mech-sword-desktop',
        charClass: 'hunter',
        charName: 'Fenwick',
        catalog: 'mech',
        skinId: 'ice_fang_sword',
      },
    ],
    async capture(page, variant) {
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('.gpu-notice-dismiss')?.click();
        document.querySelector('#gpu-notice')?.remove();
      });
      await wait(300);
      const staged = await page.evaluate((shot) => {
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        if (!game || !sim || !player) return { ok: false, reason: 'offline world unavailable' };
        // Level for the equip gate, then equip through the real inventory path
        // so the mainhand lands the way a player's would.
        sim.setPlayerLevel?.(60, player.id);
        sim.addItem('direfang_greatblade', 1);
        sim.equipItem('direfang_greatblade');
        sim.changeSkin(0, shot.catalog);
        sim.changeWeaponSkin(shot.skinId);
        return {
          ok: sim.equipment?.mainhand === 'direfang_greatblade',
          reason: 'the greatblade did not equip',
          // Reported, never asserted: on the BEFORE pass a mech sword skin is
          // legitimately rejected, which is the regression being shown.
          applied: player.weaponSkinId ?? null,
        };
      }, variant);
      if (!staged.ok) throw new Error(`mech weapon skin staging failed: ${staged.reason}`);
      // The mech body is lazy-loaded and every skin model is streamed, so the
      // first frames after staging can still show the class rig or the plain
      // item model. Poll for the swap rather than trusting a fixed wait.
      if (variant.catalog === 'mech') {
        await page.waitForFunction(() => window.__game?.sim?.player?.skinCatalog === 'mech', {
          timeout: 30000,
          polling: 250,
        });
      }
      // Levelling to 60 fires a cascade of deed banners plus the Ravenpost mail
      // banner across mid-screen, exactly where the character stands. Let them
      // run out, then hide the plate so a late one cannot land on the frame.
      await wait(9000);
      // Shoot the character sheet's paperdoll turntable, not the world.
      // The in-world camera was tried first and is the wrong instrument here:
      // the body drifts to face nearby mobs between variants, the world camera
      // frames a 2.6yd character inside a whole town, and the held weapon came
      // out a smudge at the default distance while a closer camera clipped it
      // against the unit frame. The paperdoll is centered, lit, uncluttered,
      // identical across variants, and it runs the same resolveActiveWeaponSkin
      // call the world does (hud.ts mountCharPreview), so it is a real read of
      // this change rather than a staged one.
      await page.evaluate(() => {
        const banner = document.querySelector('#banner');
        if (banner) banner.style.display = 'none';
        window.__game?.hud?.toggleChar?.();
      });
      if (!(await pollForSize(page, '#char-model-preview'))) {
        throw new Error('character sheet paperdoll did not open');
      }
      // The turntable needs a beat to mount the rig, stream the skin GLB and
      // settle its pose before it is worth shooting.
      await wait(3500);
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      return { clip: '#char-model-preview' };
    },
  },
  {
    key: 'auto-acquire-target',
    label: 'Target frame after auto-acquiring the nearest attacking mob (issue #2787)',
    when: ['casting_lifecycle', 'auto_acquire_target'],
    variants: [{ key: 'desktop', charClass: 'mage', charName: 'Cassia' }],
    async capture(page) {
      const staged = await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        const p = sim?.player;
        if (!game || !sim || !p) return { ok: false, reason: 'offline world unavailable' };
        p.resource = p.maxResource;
        p.targetId = null;
        p.gcdRemaining = 0;
        p.castingAbility = null;
        if (p.cooldowns?.clear) p.cooldowns.clear();
        const mob = [...sim.entities.values()].find(
          (e) => e.kind === 'mob' && e.hostile && !e.dead,
        );
        if (!mob) return { ok: false, reason: 'no hostile mob fixture available' };
        // A quiet open lane away from the Eastbrook Vale town clutter.
        p.pos.x = 0;
        p.pos.z = -1000;
        if (sim.groundPos) p.pos.y = sim.groundPos(0, -1000).y;
        p.facing = 0;
        mob.pos.x = p.pos.x;
        mob.pos.y = p.pos.y;
        mob.pos.z = p.pos.z + 8;
        mob.maxHp = Math.max(mob.maxHp, 5000);
        mob.hp = mob.maxHp;
        mob.aiState = 'chase';
        mob.aggroTargetId = p.id;
        mob.inCombat = true;
        // A real threat-table entry, not just aggroTargetId, so the live tick
        // loop's mob-AI retarget pass does not reset the staged "attacking"
        // state back to null before the click below fires.
        mob.threat = new Map([[p.id, 100]]);
        mob.spawnPos = { ...mob.pos };
        mob.leashAnchor = { ...mob.pos };
        sim.rebucket?.(mob);
        sim.rebucket?.(p);
        game.hud.hotbarActions[0] = { type: 'ability', id: 'fireball' };
        game.hud.saveSlotMap?.();
        return { ok: true, mobId: mob.id };
      });
      if (!staged.ok) throw new Error(staged.reason);
      await wait(2000); // let the long-distance teleport's zone stream settle

      // Exercise the same click handler a player uses on the primary action bar,
      // like the target-auras target above: no offensive ability was pressed with
      // a target already selected, so a successful cast here IS the auto-acquire
      // proof, not just a state injection.
      const clicked = await page.evaluate(() => {
        const button = document.querySelector('.action-btn[data-hotbar-slot="1"]');
        if (!button) return false;
        button.click();
        return true;
      });
      if (!clicked) throw new Error('primary action slot 1 is unavailable');
      await wait(1200);

      const proof = await page.evaluate(
        (mobId) => window.__game?.sim?.player?.targetId === mobId,
        staged.mobId,
      );
      if (!proof) throw new Error('auto-acquire did not select the attacking mob');
      return {};
    },
  },
  {
    key: 'bow-skin-scale',
    label: 'Bow skin size against the character, on the paperdoll turntable',
    when: ['characters/weapon_grip'],
    variants: [
      { key: 'winterbite-desktop', charClass: 'hunter', charName: 'Sizewick', skin: 'winterbite' },
      {
        key: 'fletcher-desktop',
        charClass: 'hunter',
        charName: 'Sizewick',
        skin: 'fletcher_s_guild_bow',
      },
    ],
    async capture(page, variant) {
      await page.waitForFunction(() => !!window.__game?.sim?.player, {
        timeout: 90000,
        polling: 250,
      });
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('#gpu-notice')?.remove();
      });
      const staged = await page.evaluate((shot) => {
        const sim = window.__game?.sim;
        const player = sim?.player;
        if (!sim || !player) return { ok: false, reason: 'offline world unavailable' };
        sim.setPlayerLevel?.(60, player.id);
        sim.addItem('direfang_greatblade', 1);
        sim.equipItem('direfang_greatblade');
        sim.changeWeaponSkin(shot.skin);
        return { ok: true };
      }, variant);
      if (!staged.ok) throw new Error(`bow scale staging failed: ${staged.reason}`);
      // The level grant fires a run of deed banners across mid-screen.
      await wait(9000);
      // The paperdoll turntable frames the character identically every run, so
      // the weapon's size against the BODY is comparable shot to shot, which a
      // world camera at a variable distance is not.
      await page.evaluate(() => {
        const b = document.querySelector('#banner');
        if (b) b.style.display = 'none';
        window.__game?.hud?.toggleChar?.();
      });
      if (!(await pollForSize(page, '#char-model-preview'))) {
        throw new Error('character sheet paperdoll did not open');
      }
      await wait(3500);
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      return { clip: '#char-model-preview' };
    },
  },
  {
    key: 'pick-priority-live-over-corpse',
    label: 'Click-pick prefers a live mob over an overlapping corpse (issue #2787)',
    when: ['pick_resolution'],
    variants: [{ key: 'desktop', charClass: 'warrior', charName: 'Thorgar' }],
    async capture(page) {
      const staged = await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        const p = sim?.player;
        if (!game || !sim || !p) return { ok: false, reason: 'offline world unavailable' };
        const mobs = [...sim.entities.values()].filter((e) => e.kind === 'mob' && e.hostile);
        if (mobs.length < 2) return { ok: false, reason: 'need two mob fixtures' };
        const [corpse, live] = mobs;
        const yaw = game.input.camYaw;
        const dx = Math.sin(yaw);
        const dz = Math.cos(yaw);
        const dist = 5;
        // The corpse sits nearer the camera; the live mob is placed a touch
        // FARTHER along the very same bearing, so their capsules overlap on
        // screen with the corpse's body visually in front, the exact bug
        // shape issue #2787 describes.
        corpse.pos.x = p.pos.x + dx * dist;
        corpse.pos.y = p.pos.y;
        corpse.pos.z = p.pos.z + dz * dist;
        corpse.dead = true;
        corpse.hp = 0;
        corpse.lootable = true;
        corpse.tappedById = p.id;
        corpse.harvestClaimedBy = p.id;
        corpse.loot = { copper: 12, items: [] };
        corpse.aiState = 'dead';

        live.pos.x = p.pos.x + dx * (dist + 0.4);
        live.pos.y = p.pos.y;
        live.pos.z = p.pos.z + dz * (dist + 0.4);
        live.dead = false;
        live.maxHp = Math.max(live.maxHp, 5000);
        live.hp = live.maxHp;
        live.hostile = true;
        live.aiState = 'chase';
        live.aggroTargetId = p.id;
        live.inCombat = true;
        live.threat = new Map([[p.id, 100]]);
        live.spawnPos = { ...live.pos };
        live.leashAnchor = { ...live.pos };

        p.targetId = null;
        p.facing = Math.atan2(dx, dz);
        sim.rebucket?.(corpse);
        sim.rebucket?.(live);
        sim.rebucket?.(p);
        return { ok: true, corpseId: corpse.id, liveId: live.id };
      });
      if (!staged.ok) throw new Error(staged.reason);
      await wait(800);

      // Find a screen point where the direct raycast currently sees the
      // corpse, proving the two capsules genuinely overlap at that pixel (the
      // same technique the player-tooltip target above uses to locate a click
      // point from a world position).
      const point = await page.evaluate(({ corpseId }) => {
        const game = window.__game;
        const corpse = game?.sim?.entities.get(corpseId);
        if (!game || !corpse) return null;
        const anchor = game.renderer.worldToScreen(corpse.pos.x, corpse.pos.y + 0.6, corpse.pos.z);
        if (anchor.behind) return null;
        for (let dy = -100; dy <= 100; dy += 8) {
          for (let dx = -80; dx <= 80; dx += 8) {
            const x = anchor.x + dx;
            const y = anchor.y + dy;
            if (game.renderer.pickDirect(x, y) === corpseId) return { x, y };
          }
        }
        return null;
      }, staged);
      if (!point) throw new Error('no screen point resolves the corpse via pickDirect');

      await page.mouse.move(point.x, point.y);
      await page.mouse.click(point.x, point.y, { button: 'left' });
      await wait(1000);

      const proof = await page.evaluate(
        ({ liveId }) => window.__game?.sim?.player?.targetId === liveId,
        staged,
      );
      if (!proof) throw new Error('click did not resolve to the live mob over the corpse');
      return {};
    },
  },
  {
    key: 'wiki-launcher',
    label: 'Wiki launcher: micro-bar button, Esc game-menu row, confirm dialog, mobile More tray',
    when: ['ui/wiki_link'],
    variants: [
      { key: 'microbar' },
      { key: 'game-menu' },
      { key: 'confirm' },
      { key: 'more-tray', mobile: true },
    ],
    async capture(page, variant) {
      const scene = variant?.key ?? 'microbar';
      if (scene === 'microbar') {
        const ready = await pollForSize(page, '#side-buttons');
        if (!ready) return { skip: 'the micro-button bar never became visible' };
        return { clip: '#side-buttons' };
      }
      if (scene === 'game-menu') {
        await page.evaluate(() => window.__game?.hud?.toggleOptionsMenu?.());
        const ready = await pollForSize(page, '#options-menu');
        if (!ready) return { skip: 'the game menu never became visible' };
        return { clip: '#options-menu' };
      }
      if (scene === 'confirm') {
        // Guarded so a BEFORE capture on the base build (no hud.openWiki yet)
        // skips cleanly instead of throwing.
        const opened = await page.evaluate(() => {
          const hud = window.__game?.hud;
          if (!hud?.openWiki) return { ok: false, reason: 'hud.openWiki is not present' };
          hud.openWiki();
          return { ok: true };
        });
        if (!opened.ok) return { skip: opened.reason };
        const ready = await pollForSize(page, '#confirm-dialog');
        if (!ready) return { skip: 'the wiki confirm dialog never became visible' };
        return { clip: '#confirm-dialog' };
      }
      // more-tray (mobile): open the tray through the real More button handler,
      // the same path a player taps, so the shot proves the binding is live.
      await page.evaluate(() => document.getElementById('mobile-more')?.click());
      const ready = await pollForSize(page, '#mobile-extra-controls');
      if (!ready) return { skip: 'the mobile More tray never opened' };
      return { clip: '#mobile-extra-controls' };
    },
  },
  {
    key: 'farm-patches',
    label: 'Farming hub garden beds with per-viewer growth stages (Eastbrook patch)',
    when: ['render/farm_patches', 'assets/farm_props', 'content/farm_patches'],
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page) {
      await page.waitForFunction(
        () => {
          const loading = document.querySelector('#loading-screen');
          const ui = document.querySelector('#ui');
          return (
            document.body.classList.contains('game-active') &&
            !!ui &&
            getComputedStyle(ui).display !== 'none' &&
            !!loading &&
            !loading.classList.contains('visible')
          );
        },
        { timeout: 90000, polling: 200 },
      );
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      const staged = await page.evaluate(() => {
        const sim = window.__game?.sim;
        const player = sim?.player;
        if (!sim || !player?.pos) return { ok: false, reason: 'offline world is unavailable' };
        // Stand in the middle of the Eastbrook patch (beds at x -24/-19, z
        // -84/-79 since release/v0.41.0 moved the patch onto the town's own
        // ground, src/sim/content/farm_patches.ts; walkable by the no-collider
        // ruling) so beds frame the player whichever way the camera faces, and
        // every bed sits 3.54 yd away, inside plantCrop's INTERACT_RANGE (a
        // stand point out of range plants nothing: the sim refuses silently
        // with a farmDenied range event).
        player.pos.x = -21.5;
        player.pos.z = -81.5;
        sim.addItem?.('garden_hoe', 1);
        sim.addItem?.('vale_wheat_seed', 4);
        sim.addItem?.('brook_carrot_seed', 4);
        // The patch sits in Forest Wolf territory and a hit interrupts the
        // plant cast, so shove every nearby hostile far away before staging.
        const ents = sim.entities?.values?.();
        if (ents) {
          for (const e of ents) {
            if (!e?.hostile || !e.pos) continue;
            const dx = e.pos.x - player.pos.x;
            const dz = e.pos.z - player.pos.z;
            if (dx * dx + dz * dz < 60 * 60) {
              e.pos.x += 500;
              e.pos.z += 500;
            }
          }
        }
        return { ok: true };
      });
      if (!staged.ok) throw new Error(staged.reason);
      // Plant the four beds ONE AT A TIME: plantCrop starts a real cast, so a
      // second plant while the first is casting refuses with "You are busy".
      // Poll for the plot row to exist (cast complete) before the next plant,
      // and retry a bed whose cast got interrupted. On the base build the
      // plots still plant sim-side but no bed or crop renders, which is the
      // honest BEFORE at identical framing.
      const PLANTS = [
        ['bed_eastbrook_1', 'vale_wheat'],
        ['bed_eastbrook_2', 'brook_carrot'],
        ['bed_eastbrook_3', 'vale_wheat'],
        ['bed_eastbrook_4', 'brook_carrot'],
      ];
      for (const [bedId, cropId] of PLANTS) {
        let planted = false;
        for (let attempt = 0; attempt < 4 && !planted; attempt++) {
          await page.evaluate(
            (bed, crop) => window.__game?.sim?.plantCrop?.(bed, crop),
            bedId,
            cropId,
          );
          for (let i = 0; i < 10; i++) {
            planted = await page.evaluate((bed) => {
              const sim = window.__game?.sim;
              return !!sim?.players?.get?.(sim?.playerId)?.farmPlots?.get?.(bed);
            }, bedId);
            if (planted) break;
            await wait(400);
          }
        }
      }
      // Spread the timers so one frame shows the whole ladder: sprout,
      // seedling, maturing, ready. Direct PlotState edits are the offline
      // shot idiom (the skill-toast target mutates player meta the same
      // way); the adapter re-reads on its uniform cadence.
      await page.evaluate(() => {
        const sim = window.__game?.sim;
        const plots = sim?.players?.get?.(sim?.playerId)?.farmPlots;
        const now = sim?.farmNowMs?.();
        if (!plots?.get || typeof now !== 'number') return;
        const shape = (bedId, elapsedMs, totalMs) => {
          const p = plots.get(bedId);
          if (!p) return;
          p.plantedAtMs = now - elapsedMs;
          p.readyAtMs = p.plantedAtMs + totalMs;
        };
        shape('bed_eastbrook_1', 5_000, 100_000);
        shape('bed_eastbrook_2', 40_000, 100_000);
        shape('bed_eastbrook_3', 75_000, 100_000);
        shape('bed_eastbrook_4', 200_000, 100_000);
      });
      // Give the adapter's 0.5s read cadence and the deferred farm GLBs time
      // to land; keep dismissing overlays right up to the shot.
      for (let i = 0; i < 12; i++) {
        await page.evaluate(() => {
          document.querySelector('.camera-prompt-confirm')?.click();
          document.querySelector('.tut-skip')?.click();
          document.querySelector('.gpu-notice-dismiss')?.click();
        });
        await wait(500);
      }
      return { clip: '#ui' };
    },
  },
  {
    key: 'farm-feast',
    label: 'Placed harvest feast beside the Eastbrook garden beds (the shared feast)',
    when: ['sim/professions/feast', 'game/feast_interact', 'ui/hud/professions/feast_tooltip_view'],
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page) {
      // The beds give the shot its farming context; the staging helper owns
      // the game-active wait, the framing stand point, and the hostile shove.
      await stageEastbrookBeds(page);
      // Grant and place the feast, then take the placer's own bite so the
      // shot shows the sit-and-eat beside the spread. Optional-chained on
      // purpose: on the BASE build neither verb exists, so the staging
      // degrades to the plain beds at identical framing, the honest BEFORE
      // (the Phase 8 base-shot precedent).
      await page.evaluate(() => {
        const sim = window.__game?.sim;
        sim?.addItem?.('harvest_feast', 1);
        sim?.placeFeast?.();
      });
      await wait(600);
      await page.evaluate(() => {
        const sim = window.__game?.sim;
        const feastId = sim?.feasts ? [...sim.feasts.keys()][0] : undefined;
        if (feastId !== undefined) sim?.consumeFeast?.(feastId);
      });
      // Give the adapter's 0.5s read cadence and the deferred feast GLB time
      // to land; keep dismissing overlays right up to the shot.
      for (let i = 0; i < 12; i++) {
        await page.evaluate(() => {
          document.querySelector('.camera-prompt-confirm')?.click();
          document.querySelector('.tut-skip')?.click();
          document.querySelector('.gpu-notice-dismiss')?.click();
        });
        await wait(500);
      }
      return { clip: '#ui' };
    },
  },
  {
    key: 'mobile-station',
    label: 'Placed mobile crafting station beside the Eastbrook garden beds (the visible prop)',
    when: [
      'sim/professions/mobile_station',
      'render/mobile_stations',
      'ui/hud/professions/mobile_station_title',
    ],
    variants: [
      { key: 'desktop-cauldron', item: 'grand_cauldron', beforeLoad: seedLowGraphicsPreset },
      { key: 'desktop-hearth', item: 'laden_hearth', beforeLoad: seedLowGraphicsPreset },
      {
        key: 'mobile-hearth',
        item: 'laden_hearth',
        mobile: true,
        beforeLoad: seedLowGraphicsPreset,
      },
    ],
    async capture(page, variant) {
      await stageEastbrookBeds(page);
      // Grant and use the capstone tool: the sim places the station at the
      // player's feet, and (after this change) spawns its world object. Then
      // target the object so the target frame reads its title, and step back
      // so the cluster sits in frame. Optional-chained on purpose: on the BASE
      // build the station has no entity, so the target stays empty and the
      // ground stays bare at identical framing, the honest BEFORE.
      await page.evaluate((item) => {
        const sim = window.__game?.sim;
        const player = sim?.player;
        if (!sim || !player?.pos) return;
        sim.addItem?.(item, 1);
        sim.useItem?.(item);
        const station = sim.players?.get?.(sim.playerId)?.mobileStation;
        const id = station?.entityId;
        if (id !== undefined) player.targetId = id;
        player.pos.x -= 0.4;
        player.pos.z -= 3.2;
        player.prevPos = { ...player.pos };
      }, variant.item);
      for (let i = 0; i < 12; i++) {
        await page.evaluate(() => {
          document.querySelector('.camera-prompt-confirm')?.click();
          document.querySelector('.tut-skip')?.click();
          document.querySelector('.gpu-notice-dismiss')?.click();
        });
        await wait(500);
      }
      return { clip: '#ui' };
    },
  },
  {
    key: 'harvest-journal',
    label: 'Harvest Journal window with staged growth ladder (Eastbrook beds)',
    when: ['ui/hud/professions/harvest_journal'],
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page, shot) {
      await stageEastbrookBeds(page);
      // Open through the real toggle the keybind dispatches to; the window's
      // own 1 Hz countdown driver needs a beat to stamp the time cells.
      await page.evaluate(() => window.__game?.hud?.toggleHarvestJournal?.());
      const open = await pollForSize(page, '#harvest-journal-window');
      if (!open) return { skip: 'the harvest journal never opened' };
      await wait(1600);
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.gpu-notice-dismiss')?.click();
      });
      // Mobile clips the whole HUD so the shot also proves safe-area placement
      // and shows the minimap farm-patch pin beside the open window.
      return { clip: shot?.mobile ? '#ui' : '#harvest-journal-window' };
    },
  },
  {
    // The shared corpse-harvest preference picker, reached the way a player
    // reaches it: the Professions window's own preference entry button. The
    // picker is content inside #harvest-preference-window, so the desktop
    // clip is that window; mobile clips the HUD to prove the sheet placement.
    key: 'harvest-preference-picker',
    label: 'The shared harvest preference picker (radio rows, Apply and Cancel)',
    when: ['ui/hud/professions/harvest_preference_picker'],
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page, shot) {
      await dismissTutorialGreeting(page);
      await page.evaluate(() => {
        const el = document.querySelector('#professions-window');
        if (el) el.style.display = 'none';
        window.__game?.hud?.toggleProfessions?.();
      });
      if (!(await pollForSize(page, '#professions-window'))) {
        return { skip: 'the professions window never opened' };
      }
      await page.evaluate(() => {
        document.querySelector('#professions-window [data-harvest-preference]')?.click();
      });
      if (!(await pollForSize(page, '#harvest-preference-window'))) {
        return { skip: 'the harvest preference picker never opened' };
      }
      await wait(400);
      return { clip: shot?.mobile ? '#ui' : '#harvest-preference-window' };
    },
  },
  {
    key: 'farm-map-pins',
    label: 'World map farm-patch pins from the Eastbrook garden beds',
    when: [
      'ui/map_window_view',
      'ui/map_window_painter',
      'ui/minimap_markers',
      'ui/minimap_painter',
    ],
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page) {
      await stageEastbrookBeds(page);
      await page.evaluate(() => window.__game?.hud?.toggleMap?.());
      const open = await pollForSize(page, '#map-window');
      if (!open) return { skip: 'the map window never opened' };
      await wait(600);
      return { clip: '#map-window' };
    },
  },
  {
    key: 'farmer-jessica',
    label: 'Farmer Jessica beside the Eastbrook garden beds (the farming go-live face)',
    when: ['professions/farmer_npcs', 'content/zone1'],
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page) {
      await stageFarmerJessica(page);
      // Let the deferred farm GLBs and the NPC mesh land; keep dismissing
      // overlays right up to the shot.
      for (let i = 0; i < 10; i++) {
        await page.evaluate(() => {
          document.querySelector('.camera-prompt-confirm')?.click();
          document.querySelector('.tut-skip')?.click();
          document.querySelector('.gpu-notice-dismiss')?.click();
        });
        await wait(500);
      }
      return { clip: '#ui' };
    },
  },
  {
    key: 'farm-intro-quest-dialog',
    label:
      'Farmer Jessica gossip menu and the First Furrow quest detail (magic sentence, journal pointer)',
    when: ['professions/farmer_npcs', 'hud/quest/gossip_menu', 'hud/quest/quest_dialog_controller'],
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page) {
      await stageFarmerJessica(page);
      const setup = await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        if (!sim) return { ok: false, reason: 'no sim' };
        const jess = [...sim.entities.values()].find((e) => e.templateId === 'farmer_jessica');
        if (!jess) return { ok: false, reason: 'no farmer_jessica entity (base build?)' };
        const el = document.querySelector('#quest-dialog');
        if (el) el.style.display = 'none';
        game.hud.openQuestDialog(jess.id);
        return { ok: true };
      });
      if (!setup.ok) throw new Error(`farm-intro-quest-dialog setup failed: ${setup.reason}`);
      const open = await pollForSize(page, '#quest-dialog');
      if (!open) throw new Error('quest dialog did not open');
      await wait(300);
      // The gossip menu itself (quest row, Browse Goods, Trade husks for
      // compost) is the first frame's claim; then the quest detail with the
      // intro text is the second. One target, two shots would need two
      // variants per viewport, so this shot holds the DETAIL view (the text
      // is the design promise) with the menu already proven by the row test.
      await page.evaluate(() => {
        document.querySelector('#quest-dialog [data-quest="q_farm_intro"]')?.click();
      });
      await wait(400);
      // The detail view is the narrative block plus the objectives sub-list;
      // the accept button is a plain <button> the controller appends after it.
      const detail = await page.evaluate(() => {
        const dialog = document.querySelector('#quest-dialog');
        return (
          Boolean(dialog?.querySelector('.qd-obj')) &&
          Boolean(dialog?.querySelector('button:not(.qd-list-item):not(.x-btn)'))
        );
      });
      if (!detail) throw new Error('the First Furrow detail did not render');
      return { clip: '#quest-dialog' };
    },
  },
  {
    key: 'farmer-gossip-menu',
    label: 'Farmer Jessica gossip menu: quest, Browse Goods, Trade husks for compost',
    when: ['professions/farmer_npcs', 'hud/quest/gossip_menu', 'hud/quest/quest_dialog_controller'],
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page) {
      await stageFarmerJessica(page);
      const setup = await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        if (!sim) return { ok: false, reason: 'no sim' };
        const jess = [...sim.entities.values()].find((e) => e.templateId === 'farmer_jessica');
        if (!jess) return { ok: false, reason: 'no farmer_jessica entity (base build?)' };
        const el = document.querySelector('#quest-dialog');
        if (el) el.style.display = 'none';
        game.hud.openQuestDialog(jess.id);
        return { ok: true };
      });
      if (!setup.ok) throw new Error(`farmer-gossip-menu setup failed: ${setup.reason}`);
      const open = await pollForSize(page, '#quest-dialog');
      if (!open) throw new Error('quest dialog did not open');
      await wait(400);
      const rows = await page.evaluate(() => ({
        quest: Boolean(document.querySelector('#quest-dialog [data-quest="q_farm_intro"]')),
        goods: Boolean(document.querySelector('#quest-dialog [data-vendor]')),
        husks: Boolean(document.querySelector('#quest-dialog [data-husk-trade]')),
      }));
      if (!rows.quest || !rows.goods || !rows.husks) {
        throw new Error(`gossip rows missing: ${JSON.stringify(rows)}`);
      }
      return { clip: '#quest-dialog' };
    },
  },
  {
    key: 'allied-hearthstone-attune-row',
    label: 'Church Order quartermaster gossip menu with the Allied Hearthstone attune row',
    when: ['hud/quest/hearthstone_attune_row_core', 'content/faction_rewards'],
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page) {
      // Reuses the Eastbrook staging (town loaded, hostiles cleared), then
      // steps up to Templar Althea, the Church Order quartermaster in the same
      // square, carrying an unbound Allied Hearthstone. On a base build the
      // row is absent and the shot shows the menu without it.
      await stageFarmerJessica(page);
      const setup = await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        if (!sim) return { ok: false, reason: 'no sim' };
        const qm = [...sim.entities.values()].find(
          (e) => e.templateId === 'npc_church_order_quartermaster',
        );
        if (!qm) return { ok: false, reason: 'no npc_church_order_quartermaster entity' };
        const player = sim.player;
        player.pos.x = qm.pos.x + 2;
        player.pos.z = qm.pos.z + 2;
        player.prevPos = { ...player.pos };
        if (sim.countItem('allied_hearthstone') <= 0) sim.addItem('allied_hearthstone', 1);
        const el = document.querySelector('#quest-dialog');
        if (el) el.style.display = 'none';
        game.hud.openQuestDialog(qm.id);
        return { ok: true };
      });
      if (!setup.ok) throw new Error(`allied-hearthstone-attune-row setup failed: ${setup.reason}`);
      const open = await pollForSize(page, '#quest-dialog');
      if (!open) throw new Error('quest dialog did not open');
      // The step over to the quartermaster can bring the loading curtain back
      // while the square streams in; shoot only once it has lifted again.
      await page.waitForFunction(
        () => !document.querySelector('#loading-screen')?.classList.contains('visible'),
        { timeout: 90000, polling: 200 },
      );
      await wait(800);
      return { clip: '#quest-dialog' };
    },
  },
  {
    key: 'farmer-vendor-grid',
    label: 'Farmer Jessica vendor grid: tier-1 seeds, brook carrot, compost, garden hoe',
    when: ['professions/farmer_npcs', 'content/zone1'],
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page) {
      await stageFarmerJessica(page);
      const setup = await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        if (!sim) return { ok: false, reason: 'no sim' };
        const jess = [...sim.entities.values()].find((e) => e.templateId === 'farmer_jessica');
        if (!jess) return { ok: false, reason: 'no farmer_jessica entity (base build?)' };
        sim.copper = 5000;
        const el = document.querySelector('#vendor-window');
        if (el) el.style.display = 'none';
        game.hud.openVendor(jess.id);
        return { ok: true };
      });
      if (!setup.ok) throw new Error(`farmer-vendor-grid setup failed: ${setup.reason}`);
      const open = await pollForSize(page, '#vendor-window');
      if (!open) throw new Error('vendor window did not open');
      await wait(400);
      // Count the GOODS grid's item rows only: the window also lists the
      // buyback grid, and every stackable good carries a bulk-buy row under
      // it (.vendor-item-bulk), so Jessica's five goods paint as nine rows.
      const rows = await page.evaluate(
        () =>
          document.querySelectorAll(
            '#vendor-window .vendor-goods-grid[data-grid="goods"] .vendor-item:not(.vendor-item-bulk)',
          ).length,
      );
      if (rows !== 5) throw new Error(`expected 5 goods rows, saw ${rows}`);
      return { clip: '#vendor-window' };
    },
  },
  {
    // The Phase 9b plant surface: standing on a FREE Eastbrook bed with the
    // tier-1 farming kit in the bags, the real interact gesture (KeyF on
    // desktop, the mobile-interact button on touch) opens the plant sheet
    // with the seed rows and the three knob toggles. The press goes through
    // the real input funnel, never hud.openPlantSheet directly, so the shot
    // proves the binding is live end to end.
    key: 'farm-plant-sheet',
    label: 'The plant sheet opened from a free garden bed by the interact press (Phase 9b)',
    when: ['ui/hud/professions/farming_plant_sheet', 'game/farm_bed_interact'],
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page, shot) {
      await stagePlantSheetBed(page);
      await page.evaluate(() => {
        const el = document.activeElement;
        if (el && el !== document.body) el.blur?.();
      });
      const touch = await page.evaluate(() => document.body.classList.contains('mobile-touch'));
      if (shot?.mobile && touch) {
        await page.evaluate(() => document.getElementById('mobile-interact')?.click());
      } else {
        await page.keyboard.press('KeyF');
      }
      const open = await pollForSize(page, '#plant-sheet-window');
      if (!open) return { skip: 'the plant sheet never opened from the bed press' };
      await wait(400);
      // Mobile clips the whole HUD so the shot also proves the sheet fits the
      // 844x390 landscape viewport beside the touch cluster.
      return { clip: shot?.mobile ? '#ui' : '#plant-sheet-window' };
    },
  },
  {
    // Auto-unshift (src/sim/combat/form_auto_unshift.ts). The change is a
    // behavior, so the evidence is a MOMENT, not a window: the same press, one
    // second in. Before the change the druid is still wearing the beast and the
    // refusal is on screen; after it, the beast is gone and the heal is casting.
    // Both variants press through sim.castAbility rather than a bar slot,
    // because the bear bar is a separate page a player has to populate and the
    // shot must not depend on that.
    key: 'druid-auto-unshift',
    label: 'Wildmend pressed while shapeshifted: the form falls away and the cast runs',
    when: ['sim/combat/form_auto_unshift', 'ui/hud/action_bar/action_bar_view.ts'],
    variants: [
      {
        key: 'bruin-form-desktop',
        charClass: 'druid',
        charName: 'Thornmane',
        formAbility: 'bear_form',
        beforeLoad: lowGraphicsSeed,
      },
      {
        key: 'fleet-form-desktop',
        charClass: 'druid',
        charName: 'Thornmane',
        formAbility: 'travel_form',
        beforeLoad: lowGraphicsSeed,
      },
      {
        key: 'bruin-form-mobile',
        charClass: 'druid',
        charName: 'Thornmane',
        formAbility: 'bear_form',
        mobile: true,
        beforeLoad: lowGraphicsSeed,
      },
    ],
    async capture(page, variant) {
      await page.waitForFunction(
        () => {
          const loading = document.querySelector('#loading-screen');
          const ui = document.querySelector('#ui');
          return (
            document.body.classList.contains('game-active') &&
            !!ui &&
            getComputedStyle(ui).display !== 'none' &&
            !!loading &&
            !loading.classList.contains('visible')
          );
        },
        { timeout: 90000, polling: 200 },
      );
      // Stage: high enough to know every rank of the kit, full mana, self-targeted
      // so the friendly heal has somewhere to land, then shift through the REAL
      // cast so the form aura, the parked mana, and the beast model are all live.
      const staged = await page.evaluate((formAbility) => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        const sim = window.__game?.sim;
        const player = sim?.player;
        if (!sim || !player) return { ok: false, reason: 'offline world is unavailable' };
        sim.setPlayerLevel?.(20, player.id);
        player.resource = player.maxResource;
        sim.targetEntity?.(player.id, player.id);
        sim.castAbility?.(formAbility, player.id);
        return { ok: true };
      }, variant.formAbility);
      if (!staged.ok) throw new Error(staged.reason);
      // Wait for the shift to resolve AND its global cooldown to lapse. Polled,
      // not slept: the offline sim advances on animation frames, so the seconds
      // just after game-active run at whatever rate the loading tail leaves, and
      // a press inside the GCD returns silently (classic spams that button), which
      // would shoot a frame where nothing happened at all.
      await page.waitForFunction(
        () => {
          const player = window.__game?.sim?.player;
          return (
            !!player &&
            player.auras.some((a) => a.kind.startsWith('form_')) &&
            player.gcdRemaining <= 0 &&
            player.castingAbility === null
          );
        },
        { timeout: 30000, polling: 100 },
      );
      // The press, with an explicit pid (an omitted one is a silent no-op here,
      // which shoots a frame where nothing happened at all). Read the event
      // buffer's LENGTH around the call rather than draining it: draining would
      // eat the very refusal the before-arm frame is supposed to show, and both
      // arms must run this same recipe.
      const pressed = await page.evaluate(() => {
        const sim = window.__game?.sim;
        const player = sim?.player;
        if (!sim || !player) return { ok: false, reason: 'offline world is unavailable' };
        const before = sim.events?.length ?? 0;
        sim.castAbility?.('healing_touch', player.id);
        return {
          ok: (sim.events?.length ?? 0) > before || player.castingAbility !== null,
          reason: 'the press reached no gate: no cast started and the sim said nothing',
        };
      });
      if (!pressed.ok) throw new Error(pressed.reason);
      // One second in: long enough for the refusal to be painted on the old
      // behavior, and short enough that the 2.5s heal is still visibly casting
      // on the new one.
      await wait(1000);
      return { clip: '#ui' };
    },
  },
  {
    // Nature's Boon (src/sim/combat/druid_natures_boon.ts). The change is a HUD
    // STATE, not a window, so the evidence is the action bar while a window is
    // live: an ability the window pays for wears the golden rim
    // (.action-btn.natures-boon, src/styles/hud.css).
    //
    // The pair of desktop variants IS the proof, and the Cat one is the
    // negative half: the same armed window, the same Oakhide slot, no rim,
    // because Oakhide is a Bruin payoff and naturesBoonFormAllows refuses it
    // out of Bruin Form. A positive frame alone would not tell a working form
    // gate from a rim painted on everything. The window's other member
    // (Sporemending) is not in the curated druid form-bar defaults
    // (ui/hud/action_bar/owned_class_spec_defaults.ts DRUID_FORM_DEFAULTS), so
    // it has no slot to light on a stock form bar and is deliberately not what
    // these frames are shot against.
    //
    // The window is armed the way a player arms it, by auto-attacking in form
    // until the 1-in-15 roll lands, because the rim is painted off the real
    // aura and nothing shorter proves the auto-attack hook fires at all. On the
    // BASE branch the passive does not exist, so the identical recipe waits out
    // its window and shoots the plain bar: that is the honest BEFORE frame, and
    // the reason this recipe must never throw when the aura never arrives.
    key: 'natures-boon-glow',
    label: "Nature's Boon armed: Oakhide rims in Bruin Form and nowhere else",
    when: [
      'sim/combat/druid_natures_boon',
      'ui/hud/action_bar/action_bar_painter',
      'ui/hud/action_bar/action_bar_view.ts',
    ],
    variants: [
      {
        key: 'cat-form-desktop',
        charClass: 'druid',
        charName: 'Wildfang',
        formAbility: 'cat_form',
        beforeLoad: lowGraphicsSeed,
      },
      {
        key: 'bruin-form-desktop',
        charClass: 'druid',
        charName: 'Wildfang',
        formAbility: 'bear_form',
        beforeLoad: lowGraphicsSeed,
      },
    ],
    async capture(page, variant) {
      await page.waitForFunction(
        () => {
          const loading = document.querySelector('#loading-screen');
          const ui = document.querySelector('#ui');
          return (
            document.body.classList.contains('game-active') &&
            !!ui &&
            getComputedStyle(ui).display !== 'none' &&
            !!loading &&
            !loading.classList.contains('visible')
          );
        },
        { timeout: 90000, polling: 200 },
      );
      // Stage: high enough to know both members of the window, committed to the
      // feral spec (the passive's gate reads playerMods().spec, so a specless
      // druid never rolls at all), then shifted through the REAL cast so the
      // form aura and the form's own bar page are both live.
      const staged = await page.evaluate((formAbility) => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        const sim = window.__game?.sim;
        const player = sim?.player;
        if (!sim || !player) return { ok: false, reason: 'offline world is unavailable' };
        sim.setPlayerLevel?.(40, player.id);
        if (sim.setSpec?.('feral', player.id) !== true) {
          return { ok: false, reason: 'the feral spec never took' };
        }
        player.resource = player.maxResource;
        player.hp = player.maxHp;
        sim.castAbility?.(formAbility, player.id);
        return { ok: true };
      }, variant.formAbility);
      if (!staged.ok) throw new Error(staged.reason);
      await page.waitForFunction(
        () => {
          const player = window.__game?.sim?.player;
          return (
            !!player &&
            player.auras.some((a) => a.kind.startsWith('form_')) &&
            player.gcdRemaining <= 0 &&
            player.castingAbility === null
          );
        },
        { timeout: 30000, polling: 100 },
      );
      // Let the level-up deed banners clear the middle of the screen before the
      // bar shot, the way the swing-timer target does.
      await wait(5200);
      // Plant a durable hostile inside the (now feral) melee reach and engage
      // auto-attack through the public toggle: the roll hangs off a LANDED
      // melee swing, so nothing arms without a real target being really hit.
      const engaged = await page.evaluate(() => {
        const sim = window.__game?.sim;
        const player = sim?.player;
        if (!sim || !player) return { ok: false, reason: 'offline world is unavailable' };
        let mob = null;
        let best = Infinity;
        for (const e of sim.entities.values()) {
          if (e.kind !== 'mob' || e.hp <= 0 || e.id === player.id) continue;
          const d = (e.pos.x - player.pos.x) ** 2 + (e.pos.z - player.pos.z) ** 2;
          if (d < best) {
            best = d;
            mob = e;
          }
        }
        if (!mob) return { ok: false, reason: 'no living mob in the offline world' };
        // Deep enough to outlast a full arming window at level 40 in form, so
        // the shot is never a corpse and the swings never stop.
        mob.maxHp = 200000;
        mob.hp = 200000;
        mob.hostile = true;
        mob.pos.x = player.pos.x + Math.sin(player.facing) * 2;
        mob.pos.z = player.pos.z + Math.cos(player.facing) * 2;
        mob.pos.y = player.pos.y;
        if (mob.prevPos) {
          mob.prevPos.x = mob.pos.x;
          mob.prevPos.y = mob.pos.y;
          mob.prevPos.z = mob.pos.z;
        }
        mob.spawnPos = { ...mob.pos };
        mob.leashAnchor = { ...mob.pos };
        sim.rebucket?.(mob);
        player.targetId = mob.id;
        sim.startAutoAttack?.(player.id);
        return { ok: true, mobId: mob.id };
      });
      if (!engaged.ok) throw new Error(engaged.reason);
      // Poll for the armed window rather than sleeping a fixed span: the offline
      // sim advances on animation frames, so a wall-clock guess is either short
      // (an unarmed AFTER frame, the exact false negative this target exists to
      // avoid) or wastefully long. Topped up each pass so the druid never dies,
      // runs out of resource, or loses the target mid-wait.
      const armed = await page
        .waitForFunction(
          (mobId) => {
            const sim = window.__game?.sim;
            const player = sim?.player;
            if (!sim || !player) return false;
            player.hp = player.maxHp;
            player.resource = player.maxResource;
            const mob = sim.entities?.get(mobId);
            if (mob) {
              mob.hp = mob.maxHp;
              if (player.targetId !== mob.id) player.targetId = mob.id;
            }
            return player.auras.some((a) => a.id === 'natures_boon');
          },
          { timeout: 120000, polling: 100 },
          engaged.mobId,
        )
        .then(() => true)
        .catch(() => false);
      // Deliberately NOT a throw: on the base branch nothing ever arms, and that
      // plain bar is the BEFORE half of this comparison.
      if (!armed) console.log(`[shot] ${variant.key}: no window armed (expected on the base arm)`);
      // Desktop only, deliberately: the rim is painted by action_bar_painter
      // onto a .action-btn, and the mobile radial ring is a different painter
      // that never receives the class, so a touch variant here would shoot a
      // frame that cannot show the change either way.
      return { clip: '#actionbar' };
    },
  },
  {
    key: 'swing-timer',
    label: 'Swing-timer bar sweep for a Wolf Form druid on a slow staff',
    when: ['src/ui/swing_timer', 'src/sim/combat/form_swing'],
    variants: [
      {
        key: 'wolf-form-desktop',
        charClass: 'druid',
        charName: 'Pawsteps',
        beforeLoad: lowGraphicsSeed,
      },
    ],
    async capture(page, variant) {
      await page.waitForFunction(
        () => {
          const loading = document.querySelector('#loading-screen');
          const ui = document.querySelector('#ui');
          return (
            document.body.classList.contains('game-active') &&
            !!ui &&
            getComputedStyle(ui).display !== 'none' &&
            !!loading &&
            !loading.classList.contains('visible')
          );
        },
        { timeout: 90000, polling: 200 },
      );
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      // Stage: level to Wolf Form's learn level, shift through the real cast,
      // stand a durable mob at melee range, and engage auto-attack through the
      // public toggle. The proof is the BAR'S SWEEP between swings, so the
      // burst below samples the #swingbar element at off-period intervals: on
      // the fixed 1.0s Wolf Form cadence the fill sweeps the whole range,
      // while a period wrongly stretched to the staff speed never empties.
      const staged = await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        if (!game || !sim || !player) return { ok: false, reason: 'offline world is unavailable' };
        sim.setPlayerLevel?.(5, player.id);
        player.resource = player.maxResource;
        sim.castAbility?.('cat_form', player.id);
        let mob = null;
        let best = Infinity;
        for (const e of sim.entities.values()) {
          if (e.kind !== 'mob' || e.hp <= 0 || e.id === player.id) continue;
          const d = (e.pos.x - player.pos.x) ** 2 + (e.pos.z - player.pos.z) ** 2;
          if (d < best) {
            best = d;
            mob = e;
          }
        }
        if (!mob) return { ok: false, reason: 'no living mob in the offline world' };
        mob.maxHp = 4000;
        mob.hp = 4000;
        mob.hostile = true;
        mob.pos.x = player.pos.x + Math.sin(player.facing) * 2;
        mob.pos.z = player.pos.z + Math.cos(player.facing) * 2;
        mob.pos.y = player.pos.y;
        if (mob.prevPos) {
          mob.prevPos.x = mob.pos.x;
          mob.prevPos.y = mob.pos.y;
          mob.prevPos.z = mob.pos.z;
        }
        mob.spawnPos = { ...mob.pos };
        mob.leashAnchor = { ...mob.pos };
        sim.rebucket?.(mob);
        player.targetId = mob.id;
        return { ok: true, mobId: mob.id };
      });
      if (!staged.ok) throw new Error(staged.reason);
      // Let the level-up deed banners clear the mid-screen before the burst.
      await wait(5200);
      const engaged = await page.evaluate((mobId) => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        const mob = sim?.entities?.get(mobId);
        if (!game || !sim || !player || !mob) return { ok: false, reason: 'staged mob vanished' };
        mob.hp = mob.maxHp;
        mob.pos.x = player.pos.x + Math.sin(player.facing) * 2;
        mob.pos.z = player.pos.z + Math.cos(player.facing) * 2;
        mob.pos.y = player.pos.y;
        if (mob.prevPos) {
          mob.prevPos.x = mob.pos.x;
          mob.prevPos.y = mob.pos.y;
          mob.prevPos.z = mob.pos.z;
        }
        mob.spawnPos = { ...mob.pos };
        mob.leashAnchor = { ...mob.pos };
        sim.rebucket?.(mob);
        player.targetId = mob.id;
        player.hp = player.maxHp;
        sim.startAutoAttack?.(player.id);
        const inForm = player.auras.some((a) => a.kind === 'form_cat');
        const bar = document.getElementById('swingbar');
        if (!bar) return { ok: false, reason: '#swingbar is not in the DOM' };
        const r = bar.getBoundingClientRect();
        return { ok: true, inForm, rect: { x: r.x, y: r.y, w: r.width, h: r.height } };
      }, staged.mobId);
      if (!engaged.ok) throw new Error(engaged.reason);
      if (!engaged.inForm) throw new Error('Wolf Form never landed');
      // 12 samples at 170ms (~2s): off-period for both the 1.0s cadence and
      // the old staff-stretched period, so the burst catches the full sweep.
      const pad = 10;
      for (let shotIndex = 0; shotIndex < 12; shotIndex++) {
        await wait(170);
        const r = await page.evaluate(() => {
          const bar = document.getElementById('swingbar');
          if (!bar) return null;
          const rect = bar.getBoundingClientRect();
          return rect.width > 0 ? { x: rect.x, y: rect.y, w: rect.width, h: rect.height } : null;
        });
        if (!r) continue;
        await page.screenshot({
          path: `${process.env.SHOTS_DIR ?? 'pr-shots'}/swing-timer-${variant.key}-t${String(shotIndex).padStart(2, '0')}.png`,
          clip: {
            x: Math.max(0, r.x - pad),
            y: Math.max(0, r.y - pad),
            width: r.w + pad * 2,
            height: r.h + pad * 2,
          },
        });
      }
      return {};
    },
  },
  {
    key: 'cross-hotbar',
    label: 'Cross hotbar: resting, a held trigger, the expanded set, arrange mode',
    when: [
      'game/cross_hotbar',
      'game/pad_focus_action',
      'game/gamepad.ts',
      'game/gamepad_map.ts',
      'ui/hud/cross_hotbar/',
      // hud.css carries the whole .xhb rule family (the overlay's own layout
      // plus the body.mobile-touch .xhb standdown), so a change there is a
      // cross-hotbar visual change too.
      'styles/hud.css',
      'styles/hud.mobile.css',
    ],
    // The bar only exists while a pad is connected, and headless Chrome has no
    // Gamepad API surface at all, so every variant except `no-pad` installs a
    // fake pad before the document loads. `no-pad` is the honest BEFORE frame:
    // it is what a keyboard player still sees, in the same run.
    variants: [
      { key: 'no-pad' },
      { key: 'resting', beforeLoad: fakePadSeed, pad: [] },
      { key: 'left-trigger', beforeLoad: fakePadSeed, pad: [GP_LT] },
      { key: 'expanded', beforeLoad: fakePadSeed, expand: true },
      { key: 'arranging', beforeLoad: fakePadSeed, pad: [], arrange: true },
      // Pairing a pad to a phone: the touch interface AND a connected
      // controller at once (an MFi/Bluetooth pad on iOS). In .xhb-mode the XHB
      // stands up as the pad surface while the touch action ring stands down.
      { key: 'mobile-controller', beforeLoad: fakePadSeed, pad: [], mobile: true },
    ],
    async capture(page, variant) {
      for (let i = 0; i < 12; i++) {
        await page.evaluate(() => {
          document.querySelector('.camera-prompt-confirm')?.click();
          document.querySelector('.tut-skip')?.click();
          document.querySelector('.gpu-notice-dismiss')?.click();
        });
        await wait(500);
      }
      if (!variant?.beforeLoad) return {};
      // Arrange mode is a CHORD, so it has to be pressed and released like one
      // rather than set as a steady state; the poll runs on the render loop, so
      // each step needs frames either side of it.
      // The expanded set is reached by HOLDING one trigger and TAPPING the other,
      // not by pressing both: pressed in the same poll they tie and resolve to the
      // left half, which is why setting both at once photographed the plain bar.
      if (variant.expand) {
        await page.evaluate(`window.__fakePad.pressed = [${GP_LT}]`);
        await wait(300);
        await page.evaluate(`window.__fakePad.pressed = [${GP_LT}, ${GP_RT}]`);
        await wait(300);
        await page.evaluate(`window.__fakePad.pressed = [${GP_LT}]`);
        await wait(500);
      } else if (variant.arrange) {
        await page.evaluate(`window.__fakePad.pressed = [${GP_LB}]`);
        await wait(200);
        await page.evaluate(`window.__fakePad.pressed = [${GP_LB}, ${GP_Y}]`);
        await wait(200);
        await page.evaluate('window.__fakePad.pressed = []');
        await wait(400);
      } else {
        await page.evaluate(`window.__fakePad.pressed = ${JSON.stringify(variant.pad ?? [])}`);
        await wait(600);
      }
      // A fake pad that never reached the manager produces a frame identical to
      // the no-pad one, which reads as "no change" rather than as a broken rig.
      const seen = await page.evaluate(() => {
        const el = document.querySelector('#cross-hotbar');
        return {
          pads: navigator.getGamepads?.().filter(Boolean).length ?? 0,
          focused: document.hasFocus(),
          padMode: document.body.classList.contains('xhb-mode'),
          barShown: !!el && getComputedStyle(el).display !== 'none',
        };
      });
      if (!seen.barShown) {
        console.log(`SHOT cross-hotbar: bar not shown (${JSON.stringify(seen)})`);
      }
      return {};
    },
  },
  {
    key: 'masterwrought-phase10-consumables',
    label: 'Masterwrought phase 10: flask and role-food tooltips, and the Lucent picker gates',
    when: [
      'content/profession_items',
      'hud/action_bar/consumable_bar_view',
      'ui/hud/professions/elixir_tooltip_view',
      'ui/hud/professions/enchant_apply_view',
      // The painter that mints the gate sub-lines and the row routing. NOT the
      // mobile stylesheet: a whole-sheet path in a specific target would turn a
      // hud.mobile.css-only diff from the generic desktop+mobile HUD frames into
      // these few states (tests/pr_shot_targets.test.ts pins that a mobile CSS
      // change shoots the generic mobile HUD), which is a narrowing.
      'ui/bag_item_action_menu',
    ],
    // Four states of the phase 10 consumables and enchant surface, each brought
    // up through the REAL bound events (pointer hover on a bag row, contextmenu
    // or tap on the reagent's row), never a hand-built
    // string: the flask tooltip (the shared Use line plus its three rules, the
    // ranked clean-slate clause included), the role-food tooltip (the Well Fed
    // line with its one-effect rule), the enchant picker at Enchanting 99 (every
    // Lucent row inert with its floor line, "Requires Enchanting 100" and 125),
    // and the same picker at 125 (the three apex rows actionable, the Infusion
    // inert behind its "Only a Perfected item" line, the honest replacement of
    // the "No eligible item" answer).
    //
    // THE MOBILE TRAY VARIANT IS RETIRED (Phase 11i QA, at the release/v0.40.0
    // sync). It drove #mobile-consumables-toggle and asserted the
    // mobile-consumables-open body class, and the touch UI rework replaced that
    // chip with the ring's 5th-arc consumables SEAT
    // (hud/action_bar/consumable_seat_controller.ts, #mobile-consumable-seat and
    // #mobile-consumable-strip, opened by a hold or a leftward swipe rather than
    // a tap). The old arm did not degrade, it THREW on every capture. It is
    // removed rather than repointed because driving the new row means driving a
    // gesture controller, and the release already committed its own before and
    // after captures of that control under docs/screenshots/touch-ui-rework/.
    // The six-kind ORDER this variant existed to show is pinned in
    // tests/consumable_bar_view.test.ts, which is where it belongs.
    // Tooltips are desktop only, the
    // elixir-use-tooltip rationale (the synthetic hover does not raise #tooltip
    // on the touch layout); the picker states shoot both layouts because the
    // gate lines are the only explanation of an untappable row on touch.
    // Every variant seeds the LOWEST graphics preset before the document loads
    // (the standing capture rule): under SwiftShader an unseeded boot resolves
    // to the low tier in effect, but the seed makes the rule explicit rather
    // than incidental.
    variants: [
      {
        key: 'flask-tooltip',
        tooltip: 'ironhusk_flask',
        itemName: 'Ironhusk Flask',
        beforeLoad: lowGraphicsSeed,
      },
      {
        key: 'food-tooltip',
        tooltip: 'stonepot_stew',
        itemName: 'Stonepot Stew',
        beforeLoad: lowGraphicsSeed,
      },
      { key: 'picker-skill-gated', picker: true, skill: 99, beforeLoad: lowGraphicsSeed },
      {
        key: 'picker-skill-gated-mobile',
        picker: true,
        skill: 99,
        mobile: true,
        beforeLoad: lowGraphicsSeed,
      },
      { key: 'picker-perfected', picker: true, skill: 125, beforeLoad: lowGraphicsSeed },
      {
        key: 'picker-perfected-mobile',
        picker: true,
        skill: 125,
        mobile: true,
        beforeLoad: lowGraphicsSeed,
      },
    ],
    async capture(page, variant) {
      await page.waitForFunction(() => window.__game?.sim?.player, { timeout: 90000 });
      await dismissEntryOverlays(page);
      const staged = await page.evaluate(
        (tooltipId, wantsPicker, skill) => {
          const game = window.__game;
          const sim = game?.sim;
          if (!game || !sim?.player) return { ok: false, reason: 'offline world unavailable' };
          if (tooltipId) {
            // ONE copy of the reported item, so the bag-cell lookup by display
            // name below is unambiguous.
            sim.addItem(tooltipId, 1);
            return { ok: true };
          }
          if (wantsPicker) {
            // The whole Lucent bill at once so affordability never masks the
            // gate under test: weapon and chest take lucent 1 + shard 1 +
            // essence 2/3, boots lucent 1 + dust 4, the Infusion lucent 3 +
            // shard 2. The applier's flat Enchanting skill is written on the
            // primary meta, the same map craftingIdentity derives from live.
            sim.addItem('lucent_reagent', 6);
            sim.addItem('arcane_shard', 4);
            sim.addItem('arcane_essence', 6);
            sim.addItem('arcane_dust', 8);
            const meta = sim.players.get(sim.playerId);
            if (!meta?.craftSkills) return { ok: false, reason: 'no primary meta craftSkills' };
            meta.craftSkills.enchanting = skill;
            return { ok: true };
          }
          return { ok: false, reason: 'unknown variant' };
        },
        variant?.tooltip ?? null,
        Boolean(variant?.picker),
        variant?.skill ?? 0,
      );
      if (!staged.ok) throw new Error(staged.reason);
      // Writing the skill trips the once-ever first-tier tutorial modal
      // (profTierTutorial) a tick or two later; wait for it and dismiss it
      // through its own OK button so the picker is not shot behind a modal.
      // Polled rather than a fixed wait: the tick that raises it lands at a
      // different delay per boot, and a too-early click misses it.
      const dismissTierTutorial = async () => {
        if (await pollForSize(page, '#profession-tutorial', 8, 250)) {
          await page.evaluate(() => {
            document.querySelector('#profession-tutorial .cd-ok')?.click();
          });
          await wait(300);
        }
      };
      if (variant?.picker) await dismissTierTutorial();
      // Bags for the tooltip hover and the reagent's action menu.
      await page.evaluate(() => {
        const el = document.querySelector('#bags');
        if (el) el.style.display = 'none';
        window.__game?.hud?.toggleBags?.();
      });
      if (!(await pollForSize(page, '#bags'))) throw new Error('bags window did not open');
      if (variant?.tooltip) {
        const hovered = await page.evaluate((itemName) => {
          const rows = [...document.querySelectorAll('#bags .bag-item:not(.empty)')];
          const el = rows.find((r) => (r.getAttribute('aria-label') ?? '').includes(itemName));
          if (!el) return false;
          const r = el.getBoundingClientRect();
          for (const type of [
            'pointerenter',
            'pointerover',
            'mouseenter',
            'mouseover',
            'pointermove',
            'mousemove',
          ]) {
            el.dispatchEvent(
              new MouseEvent(type, {
                bubbles: true,
                clientX: r.left + r.width / 2,
                clientY: r.top + r.height / 2,
              }),
            );
          }
          return true;
        }, variant.itemName);
        if (!hovered) throw new Error(`no bag row for ${variant.itemName}`);
        await wait(600);
        return { clip: '#ui' };
      }
      // Open the reagent's action menu through the real handler (contextmenu on
      // desktop, a tap on the mobile-touch layout), then its Apply Enchant row.
      const opened = await page.evaluate(() => {
        const rows = [...document.querySelectorAll('#bags .bag-item:not(.empty)')];
        const el = rows.find((r) =>
          (r.getAttribute('aria-label') ?? '').includes('Lucent Reagent'),
        );
        if (!el) return false;
        const r = el.getBoundingClientRect();
        el.dispatchEvent(
          new MouseEvent(
            document.body.classList.contains('mobile-touch') ? 'click' : 'contextmenu',
            {
              bubbles: true,
              cancelable: true,
              clientX: r.x + r.width / 2,
              clientY: r.y + r.height / 2,
            },
          ),
        );
        return true;
      });
      if (!opened) throw new Error('no Lucent Reagent bag row to open the action menu on');
      if (!(await pollForSize(page, '#ctx-menu'))) throw new Error('action menu did not open');
      // By act token, never by position: the reagent's menu is Use / Apply
      // Enchant / Lock Item, and the lock row is last (#3042).
      const drilled = await page.evaluate(() => {
        const row = document.querySelector('#ctx-menu .ctx-item[data-act="applyEnchant"]');
        if (!row) return false;
        row.click();
        return true;
      });
      if (!drilled) throw new Error('no Apply Enchant row on the Lucent Reagent menu');
      await wait(500);
      if (!(await pollForSize(page, '#ctx-menu'))) throw new Error('enchant picker did not open');
      // A late modal must not sit over the picker; the picker itself stays
      // open (the modal is not a click on the menu's outside).
      await page.evaluate(() => {
        document.querySelector('#profession-tutorial .cd-ok')?.click();
      });
      await wait(300);
      return { clip: '#ui' };
    },
  },
  {
    key: 'practice-row',
    label: 'The Highwatch practice row seen from the approach',
    when: ['practice_dummies'],
    // Deliberately branch-agnostic: the camera is staged from FIXED world
    // coordinates and the target frame locks onto whichever dummy stands
    // furthest west (the heroic end of the row; engine east is minus x), so the
    // same recipe runs unchanged on the base commit (one training dummy) and on
    // the branch (four). That is what makes the before and after frames
    // comparable instead of two differently-composed shots.
    variants: [
      { key: 'desktop', charClass: 'priest', charName: 'Wardmara', beforeLoad: lowGraphicsSeed },
      {
        key: 'mobile',
        charClass: 'priest',
        charName: 'Wardmara',
        mobile: true,
        beforeLoad: lowGraphicsSeed,
      },
    ],
    async capture(page) {
      await page.waitForFunction(
        () => {
          const loading = document.querySelector('#loading-screen');
          const ui = document.querySelector('#ui');
          return (
            document.body.classList.contains('game-active') &&
            !!ui &&
            getComputedStyle(ui).display !== 'none' &&
            !!loading &&
            !loading.classList.contains('visible')
          );
        },
        { timeout: 90000, polling: 200 },
      );
      const staged = await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        if (!game || !sim || !player) return { ok: false, reason: 'offline world is unavailable' };
        sim.setPlayerLevel?.(20, player.id);
        // The anchor is the shipped training dummy, which exists on both sides
        // of this comparison; its ground height is what the viewpoint stands on.
        const anchor = [...sim.entities.values()].find(
          (e) => e.templateId === 'training_dummy' && !e.dead && e.name !== 'Healing Dummy',
        );
        if (!anchor) return { ok: false, reason: 'the training dummy is unavailable' };
        // Ten yards south of the row, looking north up the hill, so all of it is
        // in frame with room for the nameplates.
        player.pos.x = anchor.pos.x + 1;
        player.pos.y = anchor.pos.y;
        player.pos.z = anchor.pos.z - 10;
        player.prevPos = { ...player.pos };
        player.facing = 0;
        player.prevFacing = 0;
        sim.rebucket?.(player);
        const westmost = [...sim.entities.values()]
          .filter((e) => e.kind === 'mob' && !e.dead && e.name.toLowerCase().includes('dummy'))
          .sort((a, b) => b.pos.x - a.pos.x)[0];
        if (westmost) sim.targetEntity(westmost.id, player.id);
        return { ok: true, targetName: westmost?.name ?? '', dummies: westmost ? 1 : 0 };
      });
      if (!staged.ok) throw new Error(staged.reason);
      // Moving across zones can start the streaming overlay on the next frame.
      await wait(1500);
      await page.waitForFunction(
        () => !document.querySelector('#loading-screen')?.classList.contains('visible'),
        { timeout: 90000, polling: 200 },
      );
      // The dummy body is lazy-preloaded (manifest.ts mob_training_dummy): the
      // fetch only starts once one is in view, so a short settle races it and
      // the mobile frame shot an empty hillside. This settle is sized for that
      // round trip under SwiftShader, not for the HUD.
      await wait(15000);
      return {};
    },
  },
  // ---------------------------------------------------------------------------
  // The touch HUD rework. Every surface below is REACHED THE WAY A FINGER
  // REACHES IT: the rows and radials are opened by a real touch sequence
  // (page.touchscreen), never by calling the controller through window.__game,
  // because the whole claim of these frames is that the gesture brings the
  // surface up. window.__game is used only to STAGE the world behind them (a
  // level, a bag of consumables, an accepted quest).
  {
    key: 'touch-hud-overview',
    label: 'Touch HUD at rest: the reworked combat cluster, both tiers',
    // The three surfaces the RESTING touch HUD is made of. Deliberately not
    // `styles/hud.mobile` or `game/mobile_controls`: those two are the pinned
    // generic-fallback probes (tests/pr_shot_targets.test.ts), and claiming them
    // here would silently retire the generic desktop-plus-mobile pair.
    when: [
      'ui/hud/quest/quest_strip',
      'ui/hud/stance/',
      'action_bar/mobile_action_ring_controller',
    ],
    variants: TOUCH_TIER_VARIANTS,
    async capture(page, variant) {
      await enterTouchTier(page, variant.tier);
      await stageTouchWorld(page);
      return {};
    },
  },
  {
    key: 'touch-engine-indicator-drag',
    label:
      'Class engine indicator on touch, carried toward the top-left corner with one real finger (before the change it stays put): the fire phoenix, and the paladin devotion medallion',
    when: ['ui/touch_frame_drag'],
    // Two of the three indicators on the compact tier, where a parked indicator
    // matters most: a fire mage's phoenix (lit through the login preview class,
    // the state the touch layer makes grabbable) and a paladin's medallion (always
    // showing for the class, so always grabbable).
    variants: [
      {
        ...TOUCH_TIER_VARIANTS[0],
        key: 'mage-compact-874x402',
        charClass: 'mage',
        charName: 'Aldwin',
      },
      {
        ...TOUCH_TIER_VARIANTS[0],
        key: 'paladin-compact-874x402',
        charClass: 'paladin',
        charName: 'Elric',
      },
    ],
    async capture(page, variant) {
      await enterTouchTier(page, variant.tier);
      await dismissEntryOverlays(page);
      const frame = variant.charClass === 'paladin' ? '#paladin-devotion-frame' : '#proc-overlay';
      if (variant.charClass === 'mage') {
        // The offline mage boots in another spec, whose painter hides the fire
        // bird every frame: switch to Fire first, then stamp the Hot Streak
        // look (the dim login preview reads as nothing at the touch scale) so
        // the frame shows the bird a fire mage actually drags mid-fight.
        await page.evaluate(() => {
          window.__game?.sim?.setSpec?.('fire');
        });
        await wait(400);
        await page.evaluate(() => {
          document.getElementById('proc-overlay')?.classList.add('preview', 'heating', 'hot');
        });
        await wait(300);
      }
      const pt = await touchPoint(page, frame);
      if (!pt) throw new Error(`no live engine indicator to grab (${frame})`);
      // One real finger through the input pipeline, carried in two legs so the
      // move path (not just the drop) is what places the frame.
      const touch = await page.touchscreen.touchStart(pt.x, pt.y);
      await wait(120);
      await touch.move(pt.x - 150, pt.y - 40);
      await wait(120);
      await touch.move(130, 90);
      await wait(120);
      await touch.end();
      await wait(500);
      // The proof the gesture landed, printed into the rig log beside the frame.
      const placed = await page.evaluate((sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return {
          placed: el.classList.contains('tf-touch-placed'),
          fx: el.style.getPropertyValue('--touch-fx'),
          fy: el.style.getPropertyValue('--touch-fy'),
          center: { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) },
        };
      }, frame);
      console.log(`[touch-engine-indicator-drag] ${frame} ${JSON.stringify(placed)}`);
      return {};
    },
  },
  {
    key: 'touch-frames-tab',
    label:
      'Options > Interface > Frames on touch: neither the Edit Frames row nor the layout export / import rows are offered',
    when: ['ui/touch_frame_drag'],
    variants: [TOUCH_TIER_VARIANTS[0]],
    async capture(page, variant) {
      await enterTouchTier(page, variant.tier);
      await dismissEntryOverlays(page);
      await openInterfaceFramesTab(page);
      await wait(400);
      return {};
    },
  },
  {
    key: 'touch-radial',
    label: 'Action radial held open: four petals, the local scrim, the receded ring',
    when: ['action_bar/radial_gesture_controller', 'action_bar/radial_petal_painter'],
    variants: TOUCH_TIER_VARIANTS,
    async capture(page, variant) {
      await enterTouchTier(page, variant.tier);
      await stageTouchWorld(page);
      // Held, not released: the petals, the scrim and the ring's receded state
      // all live for exactly as long as the finger does, so the frame is taken
      // with the touch still down (each variant owns its own page, which
      // pr_screenshots closes straight after the shot).
      await holdOpen(page, '#mobile-action-ring .mobile-action-slot[data-mobile-index="1"]');
      await expectOpen(page, '#mobile-action-radial.open');
      return {};
    },
  },
  {
    key: 'touch-consumable-strip',
    label: 'Consumables row held open off the ring seat, cancel X over the seat',
    when: ['action_bar/consumable_strip', 'action_bar/consumable_seat_controller'],
    variants: TOUCH_TIER_VARIANTS,
    async capture(page, variant) {
      await enterTouchTier(page, variant.tier);
      await stageTouchWorld(page);
      await holdOpen(page, '#mobile-consumable-seat');
      await expectOpen(page, '#mobile-consumable-strip.open');
      return {};
    },
  },
  {
    key: 'touch-quick-actions',
    label: 'Quick Actions row open with the live caption naming the item under the finger',
    when: ['ui/hud/menu/menu_strip', 'ui/hud/menu/menu_control_controller'],
    variants: TOUCH_TIER_VARIANTS,
    async capture(page, variant) {
      await enterTouchTier(page, variant.tier);
      await stageTouchWorld(page);
      // The caption names whatever the finger is OVER, so the hold that opens
      // the row is continued onto one item rather than released: a released tap
      // opens the same row with no live item and an empty caption.
      await dragOpen(page, '#mobile-menu-anchor', '#mobile-menu-map');
      await expectOpen(page, '#mobile-menu-strip.open');
      return {};
    },
  },
  {
    key: 'touch-bar-editor',
    label: 'Bar editor reached from Quick Actions > More > Edit Bars, one binding picked up',
    when: ['action_bar/bar_editor'],
    variants: TOUCH_TIER_VARIANTS,
    async capture(page, variant) {
      await enterTouchTier(page, variant.tier);
      await stageTouchWorld(page);
      // The player's own route to it: hold Quick Actions and swipe to its More
      // item, then tap the tray's Edit Bars control. The gesture pick rather
      // than a tap on the revealed item, because a tap there activates the item
      // TWICE (the row's own pick synthesizes the button's click while the
      // finger's click reaches it as well), which opens the tray and closes it
      // again in one press.
      await dragPick(page, '#mobile-menu-anchor', '#mobile-more');
      await wait(700);
      await tapEl(page, '#mobile-bar-editor');
      if (!(await pollForSize(page, '#bar-editor'))) throw new Error('bar editor did not open');
      await wait(400);
      // Tapping a bound cell picks that binding up, which is the state the
      // caption speaks ("picked up X, tap a cell to move it").
      const armed = await page.evaluate(() => {
        const cell = document.querySelector('#bar-editor .bar-editor-cell:not(.empty)');
        if (!cell) return null;
        const r = cell.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      });
      if (armed) {
        await page.touchscreen.tap(armed.x, armed.y);
        await wait(400);
      }
      return { clip: '#bar-editor' };
    },
  },
  {
    // Masterwrought phase 14: the character sheet's cap visibility over a
    // worn at-cap pair (warblade + bulwark, both masterwrought): the
    // "Masterwrought slots: 2 / 2" row, the per-slot marks, and the worn
    // tooltip line all read from the same masterwrought_cap_view readout.
    key: 'masterwrought-cap',
    label: 'The character sheet at the Masterwrought equip cap (phase 14)',
    when: ['ui/masterwrought_cap_view'],
    variants: [{ key: 'desktop', beforeLoad: seedLowGraphicsPreset }],
    async capture(page) {
      await dismissTutorialGreeting(page);
      await page.evaluate(() => {
        const g = window.__game;
        g?.sim?.setPlayerLevel?.(30);
        g?.sim?.addItem?.('duskforged_warblade', 1);
        g?.sim?.addItem?.('duskforged_bulwark', 1);
        g?.sim?.equipItem?.('duskforged_warblade');
        g?.sim?.equipItem?.('duskforged_bulwark');
        g?.hud?.toggleChar?.();
      });
      const open = await pollForSize(page, '#char-window');
      if (!open) return { skip: 'the character window never opened' };
      await wait(400);
      return { clip: '#char-window' };
    },
  },
  {
    // Masterwrought phase 14: the Perfecting window over a bagged apex piece
    // with the attempt bill in reach, so the shot carries the candidate
    // radiogroup, the shared prof-track rank track, the materials rows, and
    // the R2 bind warning in one frame. Opened through the Hud entry the
    // crafting title-bar button routes to. On a base checkout the optional
    // chains degrade to a skip (the window does not exist there; the honest
    // BEFORE is the crafting window's own shot).
    key: 'perfecting-window',
    label: 'The Perfecting window: candidates, rank track, bill, bind warning (phase 14)',
    when: ['ui/hud/professions/perfecting_view', 'ui/hud/professions/perfecting_window'],
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page, shot) {
      await dismissTutorialGreeting(page);
      await page.evaluate(() => {
        const g = window.__game;
        const meta = g?.sim?.players?.get?.(g?.sim?.primaryId);
        if (meta?.craftSkills) meta.craftSkills.weaponcrafting = 125;
        g?.sim?.addItem?.('duskforged_warblade', 1);
        g?.sim?.addItem?.('makers_ember', 1);
        g?.sim?.addItem?.('sundered_essence', 1);
        g?.sim?.addItem?.('prismglass_setting', 1);
        g?.hud?.openPerfecting?.();
      });
      const open = await pollForSize(page, '#perfecting-window');
      if (!open) return { skip: 'the perfecting window never opened (base checkout?)' };
      // The staged skill crossing a tier pops the first-tier profession
      // tutorial AFTER the entry flow's dismissal already ran, on a variable
      // delay; sweep until it stays gone (the naming target's precedent).
      await dismissTutorialGreetingUntilSettled(page);
      // Mobile clips the whole HUD so the shot also proves the window fits
      // the 844x390 landscape viewport beside the touch cluster.
      return { clip: shot?.mobile ? '#ui' : '#perfecting-window' };
    },
  },
  {
    // The legendary naming dialog over a Perfected, promotion-ready bagged
    // copy: the 32-char cap, the live count, the shape hint, and the
    // debounce-armed submit, with a draft typed so the count reads real.
    key: 'perfecting-naming',
    label: 'The legendary naming dialog (phase 14)',
    when: ['ui/hud/professions/legendary_naming_controller'],
    variants: [{ key: 'desktop', beforeLoad: seedLowGraphicsPreset }],
    async capture(page) {
      await dismissTutorialGreeting(page);
      await page.evaluate(() => {
        const g = window.__game;
        const meta = g?.sim?.players?.get?.(g?.sim?.primaryId);
        if (meta?.craftSkills) meta.craftSkills.weaponcrafting = 125;
        g?.sim?.addItemInstance?.('duskforged_warblade', { perfected: true, boundTo: 1 });
        g?.sim?.addItem?.('deed_of_making', 1);
        g?.hud?.openPerfecting?.();
      });
      if (!(await pollForSize(page, '#perfecting-window'))) {
        return { skip: 'the perfecting window never opened (base checkout?)' };
      }
      // The staged skill crossing a tier can pop the first-tier profession
      // tutorial over the window; clear it before driving the action button.
      await dismissTutorialGreetingUntilSettled(page);
      await page.evaluate(() => {
        document.querySelector('#perfecting-window [data-action]')?.click();
      });
      if (!(await pollForSize(page, '.pf-name-prompt'))) {
        return { skip: 'the naming dialog never opened (no promote affordance?)' };
      }
      await page.type('.pf-name-input', 'Oathkeeper');
      await wait(300);
      return { clip: '#prompt-stack' };
    },
  },
  {
    // The kind-fair consumable tray (phase 14): a potion-and-elixir-heavy bag
    // seats the flask instead of starving it (the recorded residual this
    // phase fixed). Mobile only: the six-seat strip is the touch HUD's quick
    // tray, revealed from the consumable ring seat in tap mode.
    key: 'consumable-tray',
    label: 'The quick tray seating every present consumable kind (phase 14)',
    when: ['ui/hud/action_bar/consumable_bar_view'],
    variants: [{ key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset }],
    async capture(page) {
      await dismissTutorialGreeting(page);
      await page.evaluate(() => {
        const g = window.__game;
        for (const id of [
          'minor_healing_potion',
          'lesser_healing_potion',
          'minor_mana_potion',
          'lesser_mana_potion',
          'elixir_of_the_bear',
          'elixir_of_the_boar',
          'husk_flask',
        ]) {
          g?.sim?.addItem?.(id, 1);
        }
      });
      await wait(400);
      // The strip reveals on the HOLD gesture (the shared strip layer's
      // reveal timer); keep the touch held through the shot so the row stays
      // open, exactly as a player mid-gesture sees it.
      await holdOpen(page, '#mobile-consumable-seat');
      const expanded = await page.evaluate(
        () =>
          document.getElementById('mobile-consumable-seat')?.getAttribute('aria-expanded') ===
          'true',
      );
      if (!expanded) return { skip: 'the consumable strip never revealed from the seat hold' };
      await wait(300);
      return { clip: '#ui' };
    },
  },
  {
    // Masterwrought phase 16: the orange legendary regalia identity, the
    // world-space forge-mote drift over a wearer whose worn slot carries a
    // legendary-rolled payload (the renderer entity loop over
    // legendary_regalia_core.ts). PRESET NOTE: the treatment is hidden below
    // the medium effects tier by design (gfxTierAtLeast(GFX.effectsTier,
    // 'medium')), so the standing lowest-preset rule yields to the
    // graphics-comparison exception here: both variants seed preset 2 via
    // seedMediumGraphicsPreset, the lowest numeric preset that passes the
    // gate (see that helper's header for the mapping).
    key: 'p16-legendary-regalia',
    label: 'Legendary regalia forge-mote drift on a worn legendary-rolled piece (phase 16)',
    when: ['legendary_regalia_core'],
    variants: [
      { key: 'desktop', beforeLoad: seedMediumGraphicsPreset },
      {
        key: 'mobile',
        mobile: true,
        beforeLoad: seedMediumGraphicsPreset,
        // The runner's default iPhone UA lands gfx.ts's iOS memory profile,
        // which pins Lambert materials at EVERY preset, and the Lambert
        // outdoor branch never applies the day/night grade (updateAmbience),
        // so the evening staging cannot darken the frame there and full
        // daylight washes the additive motes out (verified: the override
        // reached the renderer, sunDir moved, the frame stayed noon). An
        // Android phone profile keeps standard materials at the medium
        // preset and shows the graded evening the way a real Android phone
        // does; iOS-profile devices genuinely never see the grade.
        userAgent:
          'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
      },
    ],
    async capture(page, variant) {
      await dismissTutorialGreeting(page);
      // Stage through the real item path: a legendary-rolled instance lands in
      // the bags and is equipped to its own slot, so the equip arm consumes the
      // bagged instance into PlayerMeta.equipmentInstance and recalcPlayerStats
      // mirrors it onto entity.equippedInstances, the exact read the renderer
      // predicate keys on. Never a hand-poked entity field.
      const staged = await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        if (!game || !sim || !player) return { ok: false, reason: 'offline world unavailable' };
        sim.addItemInstance('quilted_trousers', { rolled: { quality: 'legendary' } });
        sim.equipItemToSlot('quilted_trousers', 'legs');
        // The entry camp is thick with ambient fireflies and torch glow that
        // read exactly like sparse orange motes; relocate to the flat clear
        // stretch the weapon-vfx-shed target probed (open ground, clean dark
        // backdrop; a seaward nudge was tried and puts a fully opaque tree
        // right behind the wearer, worse than the faint high occluder ghost
        // this spot carries), and drop the entry self-target so the target
        // frame and overhead highlight stay out of the closeup.
        player.pos.x = 100;
        player.pos.z = -80;
        if (player.prevPos) {
          player.prevPos.x = player.pos.x;
          player.prevPos.y = player.pos.y;
          player.prevPos.z = player.pos.z;
        }
        sim.rebucket?.(player);
        player.targetId = null;
        // Camera aim happens AFTER the arrival settles (below): the arrival
        // director re-seats the orbit, so a yaw set here does not survive the
        // curtain. Only re-home nearby mobs now so nothing aggros through the
        // frame (the weapon-vfx-shed idiom).
        for (const e of sim.entities.values()) {
          if (e.kind !== 'mob' || e.id === player.id) continue;
          const dx = e.pos.x - player.pos.x;
          const dz = e.pos.z - player.pos.z;
          if (dx * dx + dz * dz > 90 * 90) continue;
          e.pos.x += 400;
          if (e.prevPos) {
            e.prevPos.x = e.pos.x;
            e.prevPos.y = e.pos.y;
            e.prevPos.z = e.pos.z;
          }
          if (e.spawnPos) e.spawnPos = { ...e.pos };
          if (e.leashAnchor) e.leashAnchor = { ...e.pos };
          sim.rebucket?.(e);
        }
        player.hp = player.maxHp;
        return { ok: true };
      });
      if (!staged.ok) throw new Error(staged.reason);
      // The relocation is a teleport-class arrival: it raises the loading
      // curtain while the destination streams and its programs link. Give the
      // curtain a beat to RAISE first (a check that runs before it mounts
      // passes vacuously), then hold until it is down or the shot is a
      // loading screen.
      await wait(1200);
      await page.waitForFunction(
        () => {
          const loading = document.querySelector('#loading-screen');
          return !loading || !loading.classList.contains('visible');
        },
        { timeout: 180000, polling: 300 },
      );
      // The worn mirror must carry the legendary roll before anything can emit.
      await page.waitForFunction(
        () => window.__game?.sim?.player?.equippedInstances?.legs?.rolled?.quality === 'legendary',
        { timeout: 10000, polling: 200 },
      );
      // And the renderer must have recomputed its per-view flag off the new
      // equippedInstances identity: that flag turning true is the proof the
      // predicate path ran, not just the sim state.
      await page.waitForFunction(
        () =>
          window.__game?.renderer?.views?.get?.(window.__game?.sim?.playerId)?.legendaryRegalia ===
          true,
        { timeout: 15000, polling: 250 },
      );
      // The zone change re-pops the tutorial quest banner (Seek the Marshal)
      // over the top of the frame, and the software-GL notice can outlast the
      // pre-goto suppression; clear both through their own controls before
      // the shot, then let sparks accumulate: at 1.8 motes a second with a
      // 1.1s to 1.6s life, a few are airborne in any shutter once the
      // emitter has run a while.
      await page.evaluate(() => {
        document.querySelector('.tut-skip')?.click();
        document.querySelector('.gpu-notice-dismiss')?.click();
        document.querySelector('#gpu-notice')?.remove();
        // Now that the arrival director is done re-seating the orbit: pull
        // the chase camera in so the sparse drift reads at PR-screenshot
        // size, aim it at the sea (probed: every landward yaw here backs the
        // frame with trees and their own fireflies, which read exactly like
        // motes), and face the wearer at the camera so the worn piece and
        // the drift share the frame.
        const game = window.__game;
        const player = game?.sim?.player;
        if (game && player) {
          game.input.camDist = 5;
          game.input.camYaw = Math.PI;
          player.facing = 0;
        }
      });
      // Evening light through the same render-only override the /daynight dev
      // command drives. The command itself is a main.ts closure over the
      // desktop chat composer's keydown, and the mobile HUD routes chat entry
      // through its own controls, so a synthetic composer Enter never lands
      // there; call the underlying module directly instead. Vite dev serves
      // the live module registry, so this import IS the instance the renderer
      // reads currentDayNightPhase() from every frame (the reliquary targets'
      // idiom). 0.8 is the 'evening' preset in main.ts DAY_NIGHT_PRESETS.
      const evening = await page.evaluate(async () => {
        const clock = await import('/src/render/day_night_clock.ts');
        clock.setDayNightPhaseOverride(0.8);
        // The direct call skips the command's dial refresh; nudge the minimap
        // dial the same way so the chrome agrees with the sky.
        window.__game?.hud?.refreshDayNightDial?.();
        return clock.currentDayNightPhase();
      });
      // The override is load-bearing for this shot (in daylight the additive
      // embers disappear against the dune): a direct call does not log, so
      // verify through the clock's own state rather than a chatlog line.
      if (Math.abs(evening - 0.8) > 1e-9) {
        throw new Error(`evening staging did not land (day/night phase ${evening})`);
      }
      // The light transition eases over several seconds (the classic-theme
      // target waits 8s for the same command); the spark accumulation rides
      // the same window.
      await wait(8000);
      // Ferryman Odo's greeting can pop mid-wait (it arrives a few beats
      // after entry, later than the entry helper's dismissal), and the
      // software-GL notice re-raises itself after slow frames; clear both
      // again so neither covers the frame.
      await dismissTutorialGreeting(page);
      await page.evaluate(() => {
        document.querySelector('#gpu-notice')?.remove();
      });
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      // Companion close crop around the wearer so the motes read at review
      // size (the weapon-vfx-shed idiom); the runner's own shot keeps the full
      // frame for context.
      const spot = await page.evaluate(() => {
        const r = window.__game?.renderer;
        const v = r?.views?.get?.(window.__game?.sim?.playerId);
        if (!r || !v) return null;
        const p = v.group.position.clone();
        // Center the crop on the torso: the drift anchors at the hips and
        // spreads most of a body height upward.
        p.y += (v.height ?? 1.8) * 0.55;
        p.project(r.camera);
        return {
          x: (p.x * 0.5 + 0.5) * window.innerWidth,
          y: (-p.y * 0.5 + 0.5) * window.innerHeight,
          w: window.innerWidth,
          h: window.innerHeight,
        };
      });
      if (spot) {
        const box = { w: 560, h: 520 };
        const width = Math.min(box.w, spot.w);
        const height = Math.min(box.h, spot.h);
        const x = Math.max(0, Math.min(spot.w - width, spot.x - width / 2));
        // Keep the crop above the self unit frame at the bottom of the HUD:
        // the closeup is about the world-space motes, not the chrome.
        const yMax = Math.max(0, spot.h - height - 190);
        const y = Math.max(0, Math.min(yMax, spot.y - height / 2));
        await page.screenshot({
          // biome-ignore lint/suspicious/noUndeclaredEnvVars: Screenshot-only CLI input is not a Turbo task dependency.
          path: `${process.env.SHOTS_DIR ?? 'pr-shots'}/p16-legendary-regalia-${variant?.key ?? 'desktop'}-closeup.png`,
          clip: { x, y, width, height },
        });
      }
      return {};
    },
  },
  {
    key: 'mailbox-deny-stacking',
    label:
      'Mailbox Send tab: a bind-on-trade material names the specific bound reason, and the deny toast stays above the window',
    when: ['ui/bags_view', 'ui/bags_window', 'styles/hud.css'],
    // On a base checkout, both denies (the hover hint AND the click toast) read
    // the same generic "This cannot be mailed." line, and the toast (#error-msg,
    // no z-index) renders BEHIND the mailbox window, visible only at its edges.
    // On the fix, the per-copy lock names the specific bound reason and the
    // toast clears the window (z-index 90).
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('.gpu-notice-dismiss')?.click();
        document.querySelector('#gpu-notice')?.remove();
        // The Proving Shore's proximity-triggered spawn greeting (Ferryman Odo)
        // is a scoped popup (z-index 95+, always topmost by design): left up,
        // it would visually cover the very toast this target exists to prove
        // now clears the window underneath it.
        document.getElementById('tutorial-greeting')?.remove();
      });
      await wait(300);
      const setup = await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        if (!sim?.player) return { ok: false, reason: 'no sim' };
        document.getElementById('tutorial-greeting')?.remove();
        // The exact shape a rare+ disenchant grants (professions/enchanting.ts
        // resolveDisenchant's typed secondary): armed bind-on-trade, never
        // freely resold or mailed until traded away in person.
        sim.addItemInstance('resonant_thread', { bindOnTrade: true });
        game.hud.openMailbox();
        document.querySelector('.mail-tab[data-tab="send"]')?.click();
        return { ok: true };
      });
      if (!setup.ok) throw new Error(`mailbox setup failed: ${setup.reason}`);
      if (!(await pollForSize(page, '#mailbox-window'))) {
        throw new Error('mailbox window did not open');
      }
      if (!(await pollForSize(page, '#bags'))) throw new Error('bags window did not open');
      await wait(300);
      const clicked = await page.evaluate(() => {
        document.getElementById('tutorial-greeting')?.remove();
        const cell = [...document.querySelectorAll('#bags .bag-item:not(.empty)')].find((b) =>
          (b.getAttribute('aria-label') ?? '').includes('Resonant Thread'),
        );
        cell?.click();
        return !!cell;
      });
      if (!clicked) throw new Error('Resonant Thread bag cell not found');
      await wait(400);
      return { clip: '#ui' };
    },
  },
  {
    key: 'mailbox-potion-stacking',
    label:
      'Mailbox Send tab: several byte-equal signed potions bundle into one stacked slot instead of burning every attachment slot one-per-copy',
    when: ['sim/mail/post_office', 'ui/mailbox_window', 'ui/mailbox_view'],
    // On a base checkout, a rare-quality crafted consumable (a #1149 signed
    // instance) already merges into one bag stack, but the compose window
    // still staged one attachment slot PER COPY: clicking the bag cell three
    // times fills all three of the letter's attachment slots with the same
    // potion, leaving no room to also attach anything else. On the fix, one
    // click stages the whole owned stock as a single slot with a working
    // quantity stepper, so the letter still has two free slots.
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('.gpu-notice-dismiss')?.click();
        document.querySelector('#gpu-notice')?.remove();
        document.getElementById('tutorial-greeting')?.remove();
      });
      await wait(300);
      const setup = await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        if (!sim?.player) return { ok: false, reason: 'no sim' };
        document.getElementById('tutorial-greeting')?.remove();
        // Stand at a real raven pillar first: mailInfo (and so isSendTab's
        // window) is null away from one, and the window auto-closes a few
        // seconds after opening with no mailInfo (MAIL_INFO_GRACE_MS,
        // mailbox_window.ts refreshIfChanged), which a slow capture host can
        // trip well before this recipe's several clicks finish.
        const box = sim.entities.get(sim.postOffice.mailboxIds[0]);
        const p = sim.player;
        if (!box || !p) return { ok: false, reason: 'no mailbox or player' };
        p.pos.x = box.pos.x;
        p.pos.y = box.pos.y;
        p.pos.z = box.pos.z;
        p.prevPos = { ...p.pos };
        sim.rebucket?.(p);
        // Three units of the same signed potion: the real shape a rare-tier
        // alchemy craft mints (professions/crafting.ts mintsSignedCraftOutput),
        // byte-equal so they already share one bag stack.
        sim.addItemInstance(
          'sunpetal_healing_draught',
          { signer: sim.player.name ?? 'You' },
          undefined,
          3,
        );
        sim.addItem('wolf_fang', 2);
        sim.addItem('linen_scrap', 2);
        game.hud.openMailbox();
        document.querySelector('.mail-tab[data-tab="send"]')?.click();
        return { ok: true };
      });
      if (!setup.ok) throw new Error(`mailbox setup failed: ${setup.reason}`);
      // The teleport above can re-raise the loading veil (asset streaming).
      await awaitWorldPainted(page);
      if (!(await pollForSize(page, '#mailbox-window'))) {
        throw new Error('mailbox window did not open');
      }
      if (!(await pollForSize(page, '#bags'))) throw new Error('bags window did not open');
      await wait(300);
      // Click the potion cell three times, the way a player reasonably would
      // trying to attach all three; then try the two other stacks. On a base
      // checkout the potion clicks alone exhaust every attachment slot and
      // the two later clicks are refused (a toast may show); on the fix all
      // three land.
      const clicks = [
        'Sunpetal Healing Draught',
        'Sunpetal Healing Draught',
        'Sunpetal Healing Draught',
        'Wolf Fang',
        'Linen Scrap',
      ];
      for (const label of clicks) {
        const clicked = await page.evaluate((l) => {
          document.getElementById('tutorial-greeting')?.remove();
          const cell = [...document.querySelectorAll('#bags .bag-item:not(.empty)')].find((b) =>
            (b.getAttribute('aria-label') ?? '').includes(l),
          );
          cell?.click();
          return !!cell;
        }, label);
        if (!clicked) throw new Error(`${label} bag cell not found`);
        await wait(150);
      }
      await wait(300);
      return { clip: '#ui' };
    },
  },
  {
    key: 'vendor-sell-confirm-stacking',
    label:
      'Vendor sell-confirm prompt stays above the vendor window once its z-index has climbed past the old fixed 80',
    when: ['ui/bags_view', 'ui/bags_window', 'styles/hud.css'],
    // The window-focus band (hud.ts bringWindowToFront) cycles 50-89 across a
    // real session's window churn; a fixed inline override stands in for that
    // churn deterministically rather than looping dozens of real window
    // toggles through an async MutationObserver. 85 sits INSIDE that band, so
    // it is the honest "this vendor window happens to have focused recently"
    // case the report described as intermittent.
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('.gpu-notice-dismiss')?.click();
        document.querySelector('#gpu-notice')?.remove();
        // The Proving Shore's proximity-triggered spawn greeting (Ferryman Odo)
        // is a scoped popup (z-index 95+, always topmost by design): left up,
        // it would visually cover the very prompt this target exists to prove
        // now clears the window underneath it.
        document.getElementById('tutorial-greeting')?.remove();
      });
      await wait(300);
      const setup = await page.evaluate(() => {
        const game = window.__game;
        const sim = game?.sim;
        if (!sim) return { ok: false, reason: 'no sim' };
        document.getElementById('tutorial-greeting')?.remove();
        const vendor = [...sim.entities.values()].find(
          (e) => e.templateId === 'quartermaster_bree',
        );
        if (!vendor) return { ok: false, reason: 'no vendor entity' };
        const p = sim.player;
        if (!p?.pos) return { ok: false, reason: 'no player' };
        p.pos.x = vendor.pos.x + 2;
        p.pos.z = vendor.pos.z;
        p.prevPos = { ...p.pos };
        try {
          sim.addItem('eastbrook_arming_sword', 1);
        } catch {}
        const el = document.querySelector('#vendor-window');
        if (el) el.style.display = 'none';
        game.hud.openVendor(vendor.id);
        return { ok: true };
      });
      if (!setup.ok) throw new Error(`vendor setup failed: ${setup.reason}`);
      // The position jump above (to stand next to the vendor) can still be
      // mid-fade on the entry loading curtain under contention; wait it out
      // before trusting anything the poll below reports as "visible".
      await pollForNoLoadingCurtain(page);
      if (!(await pollForSize(page, '#vendor-window'))) {
        throw new Error('vendor window did not open');
      }
      if (!(await pollForSize(page, '#bags'))) throw new Error('bags window did not open');
      await wait(300);
      // Stand in for a session that already cycled window focus past the old
      // fixed #prompt-stack z-index (80): the vendor window itself is the one
      // most recently brought to front in the real flow this reproduces.
      await page.evaluate(() => {
        document.getElementById('tutorial-greeting')?.remove();
        const el = document.querySelector('#vendor-window');
        if (el) el.style.zIndex = '85';
      });
      const clicked = await page.evaluate(() => {
        document.getElementById('tutorial-greeting')?.remove();
        const cell = [...document.querySelectorAll('#bags .bag-item:not(.empty)')].find((b) =>
          (b.getAttribute('aria-label') ?? '').includes('Eastbrook Arming Sword'),
        );
        cell?.click();
        return !!cell;
      });
      if (!clicked) throw new Error('Eastbrook Arming Sword bag cell not found');
      // Longer than the other targets' closing wait on purpose: this target's
      // position jump right after entry can leave the loading curtain's
      // display:none flip a frame or two behind the DOM under SwiftShader
      // contention (observed: the curtain's classes were already correctly
      // cleared by the time of a same-tick diagnostic read, yet the very next
      // screenshot still painted it), so this settles the paint, not the DOM.
      await pollForNoLoadingCurtain(page);
      await wait(900);
      return { clip: '#ui' };
    },
  },
  {
    key: 'proc-overlay-behind-window',
    label:
      'The proc overlay (Rising Phoenix / soul-fragment bank) paints BEHIND an open window instead of over it',
    when: ['styles/hud.css'],
    // #proc-overlay is appended straight to <body> (a SIBLING of #ui, not a
    // descendant), so on a base checkout its z-index (30) sits ABOVE #ui's (10):
    // opening a window while a proc/resource meter is showing drew it over the
    // window content. The fix (z-index 5) puts it behind #ui instead.
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('.gpu-notice-dismiss')?.click();
        document.querySelector('#gpu-notice')?.remove();
        // The Proving Shore's proximity-triggered spawn greeting (Ferryman Odo)
        // is a scoped popup (z-index 95+, always topmost by design): left up,
        // it would visually cover the very overlay this target exists to prove
        // now paints behind the window underneath it.
        document.getElementById('tutorial-greeting')?.remove();
      });
      await wait(300);
      const setup = await page.evaluate(() => {
        const game = window.__game;
        if (!game?.sim?.player) return { ok: false, reason: 'no sim' };
        document.getElementById('tutorial-greeting')?.remove();
        const el = document.getElementById('proc-overlay');
        if (!el) return { ok: false, reason: 'no proc overlay' };
        // Force the Warlock soul-fragment bank fully lit: a persistent resource
        // readout (not a transient proc), the clearest demonstration case.
        el.classList.add('necromancy', 'n5');
        el.setAttribute('aria-hidden', 'false');
        // #bags docks permanently in its own bottom-right gap (components.css)
        // and never overlaps #proc-overlay's centered spot, so the fix would be
        // invisible against it. The Spellbook is a plain centered .window
        // (layout.css) tall enough to cover the overlay's position.
        if (!document.querySelector('#spellbook')?.checkVisibility?.()) game.hud.toggleSpellbook();
        return { ok: true };
      });
      if (!setup.ok) throw new Error(`proc overlay setup failed: ${setup.reason}`);
      if (!(await pollForSize(page, '#spellbook'))) throw new Error('spellbook did not open');
      await wait(400);
      return { clip: '#ui' };
    },
  },
  {
    key: 'dungeon-finder-catalogue',
    label: 'Dungeon Finder window: Catalogue tab list and activity detail pane',
    // FINDER_ACTIVITIES is hand-authored data-as-code (docs/prd/dungeon-finder.md); a new
    // entry there is exactly the kind of change this target exists to catch, since it never
    // touches a VISUAL_PREFIXES path on its own.
    when: ['src/sim/content/dungeon_finder.ts'],
    variants: [
      { key: 'catalogue-desktop', charClass: 'warrior', charName: 'Thorgar' },
      {
        key: 'raid-detail-desktop',
        charClass: 'warrior',
        charName: 'Thorgar',
        selectActivity: 'ignivar_raid_arena_normal',
      },
      {
        key: 'wildheart-detail-desktop',
        charClass: 'warrior',
        charName: 'Thorgar',
        selectActivity: 'wildheart_basin_heroic',
      },
      { key: 'catalogue-mobile', charClass: 'warrior', charName: 'Thorgar', mobile: true },
    ],
    async capture(page, variant) {
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('.gpu-notice-dismiss')?.click();
        // A fresh offline character can also fire the once-ever Proving Shore
        // spawn greeting (tutorial_greeting_window.ts, #tutorial-greeting); its
        // first button dismisses either the two-choice greeting or a one-button
        // note variant.
        document.getElementById('tutorial-greeting')?.querySelector('button')?.click();
      });
      await wait(300);
      await page.evaluate(() => window.__game?.hud.toggleDungeonFinder());
      const open = await pollForSize(page, '#dungeon-finder-window .df-row', 20, 300);
      if (!open) throw new Error('dungeon finder catalogue rows did not render');
      // The rail is a long scrollable list (docs/prd/dungeon-finder.md's hand-authored
      // registry order): scroll the newest activities into view before shooting or
      // selecting one, else they sit below the fold in every variant.
      const focusRow = variant?.selectActivity ?? 'ignivar_raid_arena_normal';
      await page.evaluate((id) => {
        const rows = document.querySelectorAll('#dungeon-finder-window .df-row');
        const row =
          document.querySelector(`#dungeon-finder-window [data-row="${id}"]`) ??
          rows[rows.length - 1];
        row?.scrollIntoView({ block: 'center' });
      }, focusRow);
      if (variant?.selectActivity) {
        const clicked = await page.evaluate((id) => {
          const btn = document.querySelector(`#dungeon-finder-window [data-row="${id}"]`);
          if (!(btn instanceof HTMLElement)) return false;
          btn.click();
          return true;
        }, variant.selectActivity);
        if (!clicked) throw new Error(`finder row ${variant.selectActivity} not found`);
        const detail = await pollForSize(page, '#dungeon-finder-window .df-detail', 20, 300);
        if (!detail) throw new Error('dungeon finder detail pane did not render');
      }
      await wait(400);
      return { clip: '#dungeon-finder-window' };
    },
  },
  {
    key: 'ground-aim-placement',
    when: [
      'action_bar/ground_aim',
      'render/ground_aim_reticle_visual',
      'game/pad_ground_aim',
      'combat/heroic_leap',
    ],
    // Arms a real ground aim (the first known position ability, seated on bar
    // slot 1) and shoots the world reticle plus the owning button's aiming
    // accent. On a BASE touch build the meteor-only gate instant-casts
    // instead, so the armed poll exhausts and the frame is the honest BEFORE:
    // spell fired, no reticle, no accent.
    variants: [
      { key: 'desktop', charClass: 'mage', charName: 'Aimwright', beforeLoad: lowGraphicsSeed },
      {
        key: 'mobile',
        mobile: true,
        charClass: 'mage',
        charName: 'Aimwright',
        beforeLoad: lowGraphicsSeed,
      },
      // Pad: the cross hotbar stands up off the fake pad, the armed aim enters
      // the placement mode for real, and the fake left stick steers the
      // reticle. On a BASE build the stick does nothing and no reticle paints,
      // which is the honest before frame beside the same visible bar.
      {
        key: 'pad',
        charClass: 'mage',
        charName: 'Aimwright',
        beforeLoad: async (page) => {
          await lowGraphicsSeed(page);
          await fakePadAxesSeed(page);
        },
      },
    ],
    async capture(page, variant) {
      for (let i = 0; i < 12; i++) {
        await page.evaluate(() => {
          document.querySelector('.camera-prompt-confirm')?.click();
          document.querySelector('.tut-skip')?.click();
          document.querySelector('.gpu-notice-dismiss')?.click();
        });
        await wait(500);
      }
      let staged = { ok: false, reason: 'world is unavailable' };
      for (let i = 0; i < 20 && !staged.ok; i++) {
        staged = await page.evaluate(() => {
          const game = window.__game;
          const sim = game?.sim;
          const hud = game?.hud;
          if (!sim?.player || !hud) return { ok: false, reason: 'world is unavailable' };
          sim.setPlayerLevel?.(20);
          // Baseline position spells ride the spec kit (Blizzard is frost's).
          sim.setSpec?.('frost');
          const known = sim.known?.find?.(
            (k) => k.def.targetMode === 'position' && !k.def.selfCentered,
          );
          if (!known)
            return {
              ok: false,
              reason:
                'no position ability known: class=' +
                (sim.player.class ?? '?') +
                ' level=' +
                sim.player.level +
                ' known=' +
                (sim.known?.map?.((k) => k.def.id).join(',') ?? 'none'),
            };
          hud.closeAll?.();
          const actions = hud.hotbarActions.slice();
          actions[0] = { type: 'ability', id: known.def.id };
          hud.hotbarActions = actions;
          hud.castSlot(1);
          return { ok: true };
        });
        if (!staged.ok) await wait(500);
      }
      if (!staged.ok) throw new Error(staged.reason);
      for (let i = 0; i < 20; i++) {
        const armed = await page.evaluate(() => window.__game?.hud?.isGroundAimActive?.() === true);
        if (armed) break;
        await wait(200);
      }
      // Let the entry deed banner and greeting fade; the aim stays armed.
      await wait(4500);
      await page.evaluate(() => {
        const hud = window.__game?.hud;
        hud?.closeAll?.();
        if (hud?.isGroundAimActive?.() !== true) hud?.castSlot?.(1);
      });
      if (variant?.key === 'pad') {
        // Steer with the fake left stick through the live placement mode, then
        // hold LT so the cross hotbar lights its held half for the frame.
        await page.evaluate('window.__fakePad.axes = [0.85, -0.35, 0, 0]');
        await wait(700);
        await page.evaluate('window.__fakePad.axes = [0, 0, 0, 0]');
        await page.evaluate(`window.__fakePad.pressed = [${GP_LT}]`);
        await wait(400);
      }
      await wait(800);
      return { clip: '#ui' };
    },
  },
  {
    key: 'hub-sparring-master',
    label: 'Drillmaster Hale beside the Eastbrook hub dummy, his greeting and quest open',
    when: ['tutorial/dummy_drill'],
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.camera-prompt-backdrop')?.remove();
        document.querySelector('.tut-skip')?.click();
        document.querySelector('#gpu-notice')?.remove();
      });
      // The loading curtain: observe it rise, then wait for it to lift with
      // the HUD painted (the entry-flow idiom used by the loading-screen
      // targets), or the shutter photographs "Entering the world".
      try {
        await page.waitForFunction(
          () => document.querySelector('#loading-screen')?.classList.contains('visible'),
          { timeout: 10000 },
        );
      } catch {
        // A warm load can finish before this recipe starts.
      }
      // The curtain rises more than once (the world load, the "Entering the
      // world" arrival warmup a beat later, and again for a few seconds after
      // the teleport below re-prepares the zone), so a single hidden check
      // can pass in a gap: require it to stay hidden for 3 continuous seconds.
      const curtainSettled = async () => {
        let hiddenStreak = 0;
        for (let i = 0; i < 450 && hiddenStreak < 15; i++) {
          const settled = await page.evaluate(() => {
            const loading = document.querySelector('#loading-screen');
            const ui = document.querySelector('#ui');
            return (
              document.body.classList.contains('game-active') &&
              !!ui &&
              getComputedStyle(ui).display !== 'none' &&
              !!loading &&
              !loading.classList.contains('visible') &&
              !!window.__game?.sim
            );
          });
          hiddenStreak = settled ? hiddenStreak + 1 : 0;
          await wait(200);
        }
        if (hiddenStreak < 15) throw new Error('loading curtain never settled');
      };
      await curtainSettled();
      // Stand a few yards south of Hale, facing north across him and the
      // dummy, then open his dialog (the gossip-crafting-shortcut idiom:
      // window.__game attaches a beat after the entry flow, so retry).
      let setup = { ok: false, reason: 'staging never ran' };
      for (let attempt = 0; attempt < 20 && !setup.ok; attempt++) {
        setup = await page.evaluate(() => {
          const game = window.__game;
          const sim = game?.sim;
          const player = sim?.player;
          if (!game || !sim || !player) return { ok: false, reason: 'no sim' };
          const hale = [...sim.entities.values()].find((e) => e.templateId === 'drillmaster_hale');
          if (!hale) return { ok: false, reason: 'no drillmaster_hale entity' };
          player.pos.x = hale.pos.x;
          player.pos.z = hale.pos.z + 3;
          player.pos.y = hale.pos.y;
          if (player.prevPos) {
            player.prevPos.x = player.pos.x;
            player.prevPos.y = player.pos.y;
            player.prevPos.z = player.pos.z;
          }
          player.facing = 0;
          game.input.camYaw = 0;
          sim.rebucket?.(player);
          player.targetId = hale.id;
          game.hud.openQuestDialog(hale.id);
          return { ok: true };
        });
        if (!setup.ok) await wait(500);
      }
      if (!setup.ok) throw new Error(`sparring master setup failed: ${setup.reason}`);
      await curtainSettled();
      const open = await pollForSize(page, '#quest-dialog');
      if (!open) throw new Error('quest dialog did not open');
      // The Proving Shore greeting (Ferryman Odo) can land over the scene;
      // dismiss it so the shot shows Hale's dialog, not the island's.
      await page.evaluate(() => {
        for (const button of document.querySelectorAll('button')) {
          if (/understood/i.test(button.textContent ?? '')) button.click();
        }
        document.querySelector('.camera-prompt-backdrop')?.remove();
        document.querySelector('#gpu-notice')?.remove();
      });
      await wait(800);
      return { clip: '#ui' };
    },
  },
  {
    key: 'dungeon-objectives-tracker',
    label:
      'Dungeon objectives tracker: the plate and boss rows at the top of the right tracker ' +
      'stack inside the Hollow Crypt (on entry, with one boss down, and a finished heroic ' +
      'run), plus the same run as a page of the quest strip on a landscape phone',
    // The tracker pair (dungeon_tracker_view.ts + dungeon_tracker_painter.ts) and the sim
    // read behind it. Three quests are tracked in every arm so the frame also shows the
    // tracker sharing the stack with the quest tracker.
    when: ['ui/hud/dungeon/dungeon_tracker', 'sim/instances/dungeon_run'],
    variants: [
      { key: 'entry', beforeLoad: lowGraphicsSeed },
      { key: 'boss-down', beforeLoad: lowGraphicsSeed, kills: ['marrow'] },
      { key: 'heroic-complete', beforeLoad: lowGraphicsSeed, heroic: true, complete: true },
      // On touch the plate stands down and the run is a quest strip page.
      { key: 'mobile', mobile: true, beforeLoad: lowGraphicsSeed, heroic: true, kills: ['marrow'] },
    ],
    async capture(page, variant) {
      await awaitWorldPainted(page);
      await dismissArrivalGreeting(page);
      const staged = await page.evaluate((heroic) => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        const sim = window.__game?.sim;
        if (!sim?.player) return { ok: false, reason: 'offline world is unavailable' };
        for (const id of ['q_wolves', 'q_af_goldmelt_road', 'q_dk_ash_on_the_wind'])
          sim.questLog.set(id, { questId: id, counts: [0, 0, 0], state: 'active' });
        sim.chat('/dev level 20');
        sim.chat('/dev god');
        sim.chat(heroic ? '/dev crypt enter heroic' : '/dev crypt enter');
        return { ok: true };
      }, variant?.heroic === true);
      if (!staged.ok) throw new Error(staged.reason);
      // The run is the sim's own read: wait for it rather than for a fixed delay.
      await page.waitForFunction(() => window.__game.sim.dungeonRun?.dungeonId === 'hollow_crypt', {
        timeout: 60000,
        polling: 250,
      });
      await awaitWorldPainted(page);
      const kills = variant?.complete ? ['marrow', 'rimeweb', 'ilvane'] : (variant?.kills ?? []);
      for (const boss of kills) {
        await page.evaluate((line) => window.__game.sim.chat(line), `/dev crypt kill ${boss}`);
        await wait(400);
      }
      if (variant?.complete) {
        // The last row belongs to Morthen AND the finale his dying rite summons:
        // slay him the way a group must (risen), then the Knellwyrm it calls down.
        await page.evaluate(() => window.__game.sim.chat('/dev crypt wyrm'));
        await page.waitForFunction(
          () => {
            const sim = window.__game.sim;
            for (const e of sim.entities.values()) {
              if (e.templateId !== 'crypt_knellwyrm' || e.dead) continue;
              sim.ctx.handleDeath(e, sim.player);
              return true;
            }
            return false;
          },
          { timeout: 60000, polling: 250 },
        );
        await page.waitForFunction(
          () => window.__game.sim.dungeonRun?.bosses.every((boss) => boss.defeated) === true,
          { timeout: 30000, polling: 250 },
        );
      }
      if (variant?.mobile) {
        // The strip page is the touch presentation; the plate must be gone.
        if (!(await pollForSize(page, '#quest-strip'))) throw new Error('quest strip not shown');
      } else if (!(await pollForSize(page, '#dungeon-tracker .dgt-plate'))) {
        throw new Error('dungeon tracker plate not shown');
      }
      // Past the kill highlight and the banner a boss death raises.
      await wait(4500);
      await page.evaluate(() => {
        for (const id of ['tutorial-greeting', 'profession-tutorial'])
          document.getElementById(id)?.remove();
      });
      // Full frame on every arm: the tracker's place in the whole HUD is the
      // evidence, and a clipped capture resizes the page under the chat frame.
      return {};
    },
  },
  {
    key: 'practice-dps-tracker',
    label: 'Eastbrook hub training dummy with the practice DPS tracker (live run + a previous run)',
    when: ['ui/hud/practice', 'content/practice_dummies'],
    // Desktop and the landscape mobile HUD: the strip rides #right-tracker-stack,
    // which re-seats on the touch layout, so both arms are evidence.
    variants: [{ key: 'desktop' }, { key: 'mobile', mobile: true }],
    async capture(page) {
      const staged = await page.evaluate(() => {
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        if (!game || !sim || !player) return { ok: false, reason: 'offline world is unavailable' };
        // Prefer the hub's own level-5 damage dummy (content/practice_dummies.ts
        // HUB_TRAINING_DUMMY_ID) once it exists; fall back to the nearest shared
        // training_dummy so a capture run before that content lands still finds
        // the hub's dummy (the Highwatch one is 700 yards north, so nearest is
        // still the hub's). Read the level off the dummy itself rather than
        // assuming one: the two templates level differently.
        let dummy = null;
        for (const e of sim.entities.values()) {
          if (e.kind === 'mob' && e.templateId === 'hub_training_dummy' && !e.dead) {
            dummy = e;
            break;
          }
        }
        if (!dummy) {
          let best = Infinity;
          for (const e of sim.entities.values()) {
            if (e.kind !== 'mob' || e.templateId !== 'training_dummy' || e.dead) continue;
            const d = (e.pos.x - player.pos.x) ** 2 + (e.pos.z - player.pos.z) ** 2;
            if (d < best) {
              best = d;
              dummy = e;
            }
          }
        }
        if (!dummy) return { ok: false, reason: 'no hub training dummy in the offline world' };
        // Stand two yards south of it, facing north onto the dummy, so both the
        // post and the tracker are in frame.
        player.pos.x = dummy.pos.x;
        player.pos.z = dummy.pos.z - 2.5;
        player.pos.y = dummy.pos.y;
        if (player.prevPos) {
          player.prevPos.x = player.pos.x;
          player.prevPos.y = player.pos.y;
          player.prevPos.z = player.pos.z;
        }
        player.facing = 0;
        game.input.camYaw = 0;
        sim.rebucket?.(player);
        sim.setPlayerLevel?.(dummy.maxLevel, player.id);
        player.targetId = dummy.id;
        player.autoAttack = true;
        return { ok: true };
      }, {});
      if (!staged.ok) throw new Error(staged.reason);
      // First run: swing for a few seconds, stop, and let the meters close the
      // segment (their idle window is 5s), so the strip has a "previous run".
      await wait(6000);
      await page.evaluate(() => {
        window.__game.sim.player.autoAttack = false;
      });
      await wait(6500);
      // Second run, live at shutter time.
      await page.evaluate(() => {
        const sim = window.__game.sim;
        sim.player.autoAttack = true;
      });
      await wait(4500);
      await pollForSize(page, '#practice-tracker');
      // The Proving Shore greeting (Ferryman Odo) lands over the scene during
      // the wait above; dismiss it so the shot shows the HUD, not the dialog.
      await page.evaluate(() => {
        for (const button of document.querySelectorAll('button')) {
          if (/understood/i.test(button.textContent ?? '')) button.click();
        }
      });
      await wait(400);
      return { clip: '#ui' };
    },
  },
  {
    key: 'hub-practice-lessons-damage',
    label:
      "Eastbrook hub damage dummy: Drillmaster Hale's guided Damage Meters coaching " +
      '(row read, ability breakdown, and the finished-run history comparison)',
    // hub_lesson_controller.ts (mounting #hub-lesson-coach in index.html, Meters-
    // driven) and the hub's own level-5 dummies both exist now: this recipe drives
    // the real damage track end to end and requires the coach container to
    // actually render, never captures an empty shell.
    when: [
      'content/practice_dummies',
      'sim/hub_practice',
      'sim/tutorial/dummy_drill',
      'ui/hud/practice',
    ],
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page, variant) {
      const staged = await page.evaluate(() => {
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        if (!game || !sim || !player) return { ok: false, reason: 'offline world is unavailable' };
        sim.setPlayerLevel?.(5, player.id);

        const hale = [...sim.entities.values()].find((e) => e.templateId === 'drillmaster_hale');
        if (!hale) return { ok: false, reason: 'no drillmaster_hale entity' };

        // Prefer the hub's own level-5 damage dummy (content/practice_dummies.ts
        // HUB_TRAINING_DUMMY_ID); fall back to the nearest shared training_dummy
        // so a capture run taken before that content existed (the original PR,
        // before this image) still finds a target rather than failing outright.
        let dummy = null;
        for (const e of sim.entities.values()) {
          if (e.kind === 'mob' && e.templateId === 'hub_training_dummy' && !e.dead) {
            dummy = e;
            break;
          }
        }
        if (!dummy) {
          let best = Infinity;
          for (const e of sim.entities.values()) {
            if (e.kind !== 'mob' || e.templateId !== 'training_dummy' || e.dead) continue;
            const d = (e.pos.x - hale.pos.x) ** 2 + (e.pos.z - hale.pos.z) ** 2;
            if (d < best) {
              best = d;
              dummy = e;
            }
          }
        }
        if (!dummy) return { ok: false, reason: 'no hub damage dummy in the offline world' };

        // Stand on Hale so acceptQuest's giver-proximity gate passes, accept
        // the real quest through the real command (no direct questLog/
        // questsDone poke), then move to the dummy and target it.
        player.pos.x = hale.pos.x;
        player.pos.z = hale.pos.z;
        player.pos.y = hale.pos.y;
        if (player.prevPos) {
          player.prevPos.x = player.pos.x;
          player.prevPos.y = player.pos.y;
          player.prevPos.z = player.pos.z;
        }
        sim.rebucket?.(player);
        sim.acceptQuest?.('q_hub_know_your_numbers');
        if (sim.questState?.('q_hub_know_your_numbers') !== 'active') {
          return { ok: false, reason: 'q_hub_know_your_numbers did not accept' };
        }

        player.pos.x = dummy.pos.x;
        player.pos.z = dummy.pos.z - 2.5;
        player.pos.y = dummy.pos.y;
        if (player.prevPos) {
          player.prevPos.x = player.pos.x;
          player.prevPos.y = player.pos.y;
          player.prevPos.z = player.pos.z;
        }
        player.facing = 0;
        game.input.camYaw = 0;
        sim.rebucket?.(player);
        sim.targetEntity?.(dummy.id, player.id);
        return { ok: true };
      });
      if (!staged.ok) throw new Error(staged.reason);

      // The teleport above can raise the loading veil again after the shared
      // entry flow already dismissed it once: a real touch playtest caught
      // this exact recipe tapping through a still-visible loading curtain.
      // Wait for it to actually settle before the first click.
      await awaitVeilSettled(page);

      await openHubMetersWindow(page, variant);
      // Opening a mobile modal can clear the staged world target. Stage it
      // again before the real casts; all meter observations still come from play.
      await page.evaluate(() => {
        const sim = window.__game.sim;
        const dummy = [...sim.entities.values()].find((e) => e.templateId === 'hub_training_dummy');
        sim.targetEntity(dummy.id, sim.player.id);
      });
      await page.evaluate(() => {
        document.querySelector('.mt-tab[data-tab="dmg"]')?.click();
      });
      await wait(300);

      // First attempt: swing the real dummy through the real auto-attack flag
      // (the same idiom practice-dps-tracker above uses).
      const attacked = await page.evaluate(() => {
        const player = window.__game?.sim?.player;
        if (!player) return false;
        player.autoAttack = true;
        return true;
      });
      if (!attacked) throw new Error('auto-attack command reached no sim');
      await wait(3500);
      const rowVisible = await pollForSize(page, '#meters-window .mt-row');
      if (!rowVisible) throw new Error('no meter row rendered for a landed attack');

      // Read-row: the coach only latches "read" on an explicit ack while the
      // row is actually visible (hub_lesson_view.ts), never merely because it
      // rendered, so wait for that real ack control before pressing it.
      const readRowAcked = await waitForHlcAck(page, 'Continue');
      if (!readRowAcked) throw new Error('coach never reached the read-row step (no Continue ack)');
      const beforeBreakdown = await hlcLineText(page);
      await clickOrTap(page, variant, '#hub-lesson-coach .hlc-ack');

      // View the breakdown through the row's OWN real interaction (a mouse
      // hover on desktop, a real touch long-press on mobile): never a
      // dispatched focus/mouseenter event, which attachTooltip's listeners
      // (src/ui/hud.ts) do not treat as either path at all.
      await triggerRowBreakdown(page, '#meters-window .mt-row', variant);
      const tooltipShown = await pollForSize(page, '#tooltip');
      if (!tooltipShown) throw new Error('tooltip did not appear from the row interaction');
      const afterBreakdown = await waitForHlcLineChange(page, beforeBreakdown);
      if (afterBreakdown === null) {
        throw new Error('coach did not progress past view-breakdown after the row interaction');
      }

      // Stop and let the encounter close (meters.ts ENCOUNTER_END_SECONDS = 5),
      // then use the real history "older segment" control to inspect the
      // finished run: the sequence hub_lesson_view.ts's damage track requires
      // before it will ask for a second, comparable attempt.
      await page.evaluate(() => {
        window.__game.sim.player.autoAttack = false;
      });
      await wait(5800);
      await page.evaluate(() => {
        document.querySelector('.mt-prev')?.click();
      });
      await wait(300);

      // Page back to the live view and land the comparison attempt.
      await page.evaluate(() => {
        document.querySelector('.mt-next')?.click();
      });
      await wait(300);
      const attacked2 = await page.evaluate(() => {
        const player = window.__game?.sim?.player;
        if (!player) return false;
        player.autoAttack = true;
        return true;
      });
      if (!attacked2) throw new Error('second auto-attack command reached no sim');
      await wait(3500);
      await page.evaluate(() => {
        window.__game.sim.player.autoAttack = false;
      });
      await wait(5800);

      // Real quest credit, not just a rendered row: creditDummyDrill only
      // advances q_hub_know_your_numbers off an actual landed blow on THIS
      // dummy, so a positive count is proof the attempts above really landed.
      const progressed = await page.evaluate(() => {
        const counts = window.__game?.sim?.questLog?.get('q_hub_know_your_numbers')?.counts;
        return (counts?.[0] ?? 0) > 0;
      });
      if (!progressed) throw new Error('no positive quest credit landed on the training dummy');

      // Review the finished comparison attempt and complete the track: the
      // coach only shows the replay affordance after an explicit "Done" ack
      // of that second, comparable run.
      const compareAcked = await waitForHlcAck(page, 'Done');
      if (!compareAcked) {
        throw new Error('coach never reached the review-comparison step (no Done ack)');
      }
      await clickOrTap(page, variant, '#hub-lesson-coach .hlc-ack');
      const replayShown = await pollForSize(page, '#hub-lesson-coach .hlc-replay');
      if (!replayShown) {
        throw new Error('coach did not complete the damage track (no replay affordance)');
      }

      // The Proving Shore greeting can land over the scene during staging;
      // dismiss it so the shot shows the yard, not the dialog.
      await page.evaluate(() => {
        for (const button of document.querySelectorAll('button')) {
          if (/understood/i.test(button.textContent ?? '')) button.click();
        }
        document.querySelector('.camera-prompt-backdrop')?.remove();
        document.querySelector('#gpu-notice')?.remove();
      });
      await wait(500);
      return { clip: '#ui' };
    },
  },
  {
    key: 'hub-practice-lessons-healing',
    label:
      "Eastbrook hub healing dummy: Drillmaster Hale's guided Healing Meters coaching " +
      '(effective-heal row read and the ability breakdown)',
    // Same controller as the damage track above; the healing track has no
    // end-run/history steps (hub_lesson_view.ts: healing asks for no second,
    // comparable attempt), so this recipe stops after the row + breakdown.
    when: [
      'content/practice_dummies',
      'sim/hub_practice',
      'sim/tutorial/hub_healing_lesson',
      'sim/tutorial/hub_healing_drill',
      'ui/hud/practice',
    ],
    variants: [
      {
        key: 'desktop',
        charClass: 'priest',
        charName: 'Averil',
        beforeLoad: seedLowGraphicsPreset,
      },
      {
        key: 'mobile',
        charClass: 'priest',
        charName: 'Averil',
        mobile: true,
        beforeLoad: seedLowGraphicsPreset,
      },
    ],
    async capture(page, variant) {
      const staged = await page.evaluate(() => {
        document.querySelector('#gpu-notice')?.remove();
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-skip')?.click();
        const game = window.__game;
        const sim = game?.sim;
        const player = sim?.player;
        if (!game || !sim || !player) return { ok: false, reason: 'offline world is unavailable' };
        sim.setPlayerLevel?.(5, player.id);

        const hale = [...sim.entities.values()].find((e) => e.templateId === 'drillmaster_hale');
        if (!hale) return { ok: false, reason: 'no drillmaster_hale entity' };
        const healingDummy = [...sim.entities.values()].find(
          (e) => e.kind === 'mob' && e.templateId === 'hub_healing_dummy' && !e.dead,
        );
        if (!healingDummy)
          return { ok: false, reason: 'no hub healing dummy in the offline world' };

        // The healing quest requiresQuest the damage one (practice_dummies.ts):
        // stage only that PREREQUISITE directly, and only because a fresh
        // capture character has no realistic way to have already run the
        // damage lesson in this same session. The healing quest itself goes
        // through the real sim.acceptQuest path below, so its class/level/
        // heal-known/proximity gates all actually run (quest_commands.ts,
        // hub_healing_lesson.ts). Flag for parent: this is the one staged
        // step in this recipe that is not a real player action.
        sim.questsDone.add('q_hub_know_your_numbers');

        // Stand on Hale so acceptQuest's giver-proximity gate passes.
        player.pos.x = hale.pos.x;
        player.pos.z = hale.pos.z;
        player.pos.y = hale.pos.y;
        if (player.prevPos) {
          player.prevPos.x = player.pos.x;
          player.prevPos.y = player.pos.y;
          player.prevPos.z = player.pos.z;
        }
        sim.rebucket?.(player);
        sim.acceptQuest?.('q_hub_healing_numbers');
        if (sim.questState?.('q_hub_healing_numbers') !== 'active') {
          return {
            ok: false,
            reason: 'q_hub_healing_numbers did not accept (class/level/heal-known gate?)',
          };
        }

        player.pos.x = healingDummy.pos.x;
        player.pos.z = healingDummy.pos.z - 2.5;
        player.pos.y = healingDummy.pos.y;
        if (player.prevPos) {
          player.prevPos.x = player.pos.x;
          player.prevPos.y = player.pos.y;
          player.prevPos.z = player.pos.z;
        }
        player.facing = 0;
        game.input.camYaw = 0;
        sim.rebucket?.(player);

        // Target the healing dummy through the real targeting path, then
        // resolve THIS character's own live direct-heal binding rather than
        // assuming an ability id: the same earliest-learned-friendly-heal
        // rule sim/tutorial/hub_healing_lesson.ts hubHealingAbilityId
        // applies, read here off the character's actual RESOLVED known
        // abilities (sim.known's own `effects`, not the unresolved `def.effects`
        // a lower rank could carry) since that sim module is not reachable
        // from this Node-side script.
        sim.targetEntity?.(healingDummy.id, player.id);
        const heals = (sim.known ?? []).filter(
          (k) => k.def.targetType === 'friendly' && k.effects?.some((e) => e.type === 'heal'),
        );
        if (heals.length === 0)
          return { ok: false, reason: 'priest knows no direct heal at level 5' };
        const healAbilityId = heals.reduce((a, b) => (b.def.learnLevel < a.def.learnLevel ? b : a))
          .def.id;
        player.resource = player.maxResource;

        return { ok: true, healAbilityId };
      });
      if (!staged.ok) throw new Error(staged.reason);

      // The teleport above can raise the loading veil again after the shared
      // entry flow already dismissed it once: a real touch playtest caught
      // this exact recipe tapping through a still-visible loading curtain.
      // Wait for it to actually settle before the first click.
      await awaitVeilSettled(page);

      await openHubMetersWindow(page, variant);
      await page.evaluate(() => {
        const sim = window.__game.sim;
        const dummy = [...sim.entities.values()].find((e) => e.templateId === 'hub_healing_dummy');
        sim.targetEntity(dummy.id, sim.player.id);
      });
      await page.evaluate(() => {
        document.querySelector('.mt-tab[data-tab="heal"]')?.click();
      });
      await wait(300);

      // Land real heals on the dummy (its own effective-heal credit: tutorial/
      // hub_healing_drill.ts, three landed), through the real cast command,
      // polling the GCD/cast state exactly like the other ability-press
      // recipes in this file rather than a fixed sleep per cast.
      for (let i = 0; i < 3; i++) {
        const cast = await page.evaluate((abilityId) => {
          const sim = window.__game?.sim;
          const player = sim?.player;
          if (!sim || !player) return false;
          sim.castAbility?.(abilityId, player.id);
          return true;
        }, staged.healAbilityId);
        if (!cast) throw new Error('cast command reached no sim');
        await page.waitForFunction(
          () => {
            const p = window.__game?.sim?.player;
            return !!p && p.gcdRemaining <= 0 && p.castingAbility === null;
          },
          { timeout: 15000, polling: 100 },
        );
        await wait(200);
      }

      // Real quest credit, not just a rendered row: creditHubHealingDrill only
      // advances q_hub_healing_numbers off a genuine EFFECTIVE direct heal, so
      // a positive count is proof the casts above actually restored health
      // rather than fully overhealing or missing the dummy.
      const progressed = await page.evaluate(() => {
        const counts = window.__game?.sim?.questLog?.get('q_hub_healing_numbers')?.counts;
        return (counts?.[0] ?? 0) > 0;
      });
      if (!progressed) throw new Error('no positive effective-heal credit landed on the dummy');

      const rowVisible = await pollForSize(page, '#meters-window .mt-row');
      if (!rowVisible) throw new Error('no meter row rendered for an effective heal');

      // Read-row: the coach only latches "read" on an explicit ack while the
      // row is actually visible (hub_lesson_view.ts), never merely because it
      // rendered, so wait for that real ack control before pressing it.
      const readRowAcked = await waitForHlcAck(page, 'Continue');
      if (!readRowAcked) throw new Error('coach never reached the read-row step (no Continue ack)');
      const beforeBreakdown = await hlcLineText(page);
      await clickOrTap(page, variant, '#hub-lesson-coach .hlc-ack');

      // View the breakdown through the row's OWN real interaction (a mouse
      // hover on desktop, a real touch long-press on mobile): never a
      // dispatched focus/mouseenter event, which attachTooltip's listeners
      // (src/ui/hud.ts) do not treat as either path at all. Healing has no
      // second-attempt round (hub_lesson_view.ts): an actual breakdown view
      // completes the whole track by itself, straight to the replay step.
      await triggerRowBreakdown(page, '#meters-window .mt-row', variant);
      const tooltipShown = await pollForSize(page, '#tooltip');
      if (!tooltipShown) throw new Error('tooltip did not appear from the row interaction');
      const afterBreakdown = await waitForHlcLineChange(page, beforeBreakdown);
      if (afterBreakdown === null) {
        throw new Error('coach did not progress past view-breakdown after the row interaction');
      }
      const replayShown = await pollForSize(page, '#hub-lesson-coach .hlc-replay');
      if (!replayShown) {
        throw new Error('coach did not complete the healing track (no replay affordance)');
      }

      // The Proving Shore greeting can land over the scene during staging;
      // dismiss it so the shot shows the yard, not the dialog.
      await page.evaluate(() => {
        for (const button of document.querySelectorAll('button')) {
          if (/understood/i.test(button.textContent ?? '')) button.click();
        }
        document.querySelector('.camera-prompt-backdrop')?.remove();
        document.querySelector('#gpu-notice')?.remove();
      });
      await wait(500);
      return { clip: '#ui' };
    },
  },
  {
    key: 'nythraxis-hazards',
    label:
      'Nythraxis arena: ground hazards (Grave Flame, Gravefire, Grave Eruption warning), ' +
      'the blue Binding Sigil, and Soul Rend markers (red solo, green stacked)',
    when: [
      'nythraxis_soul_rend_marker',
      'nythraxis_grave_flame_visual',
      'nythraxis_gravefire_visual',
      'nythraxis_sigil_visual',
      'nythraxis_mechanic_visuals',
      'nythraxis_grave_core',
      'nythraxis_gravefire_core',
      'nythraxis_sigil_core',
      'nythraxis_hazard_palette_core',
      'sim/nythraxis_',
      'sim/encounters/nythraxis',
    ],
    // A staged fixture, not a live pull: the real /dev practice raid spawns the
    // boss and nine invulnerable bots, then the tick is frozen and the four
    // ground-hazard readouts plus two bots' auras are overwritten directly so
    // every mechanic this PR touches is visible in one frame, never waiting on
    // the encounter's own cadence. See docs/screenshots/nythraxis-playtest-tuning.
    // The colorblind variants shoot the same frame with Colorblind Mode
    // (Options > Interface) seeded on, so the two palettes compare 1:1.
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
      { key: 'desktop-colorblind', beforeLoad: seedLowGraphicsPresetColorblind },
      { key: 'mobile-colorblind', mobile: true, beforeLoad: seedLowGraphicsPresetColorblind },
    ],
    async capture(page) {
      await page.waitForFunction(() => window.__game?.sim?.player, { timeout: 90000 });
      await dismissEntryOverlays(page);
      let staged = { ok: false, reason: 'world is unavailable' };
      for (let i = 0; i < 20 && !staged.ok; i++) {
        staged = await page.evaluate(() => {
          const game = window.__game;
          const sim = game?.sim;
          if (!sim?.player) return { ok: false, reason: 'offline world is unavailable' };
          document.querySelector('#gpu-notice')?.remove();
          document.querySelector('.camera-prompt-confirm')?.click();
          const banner = document.querySelector('#banner');
          if (banner) banner.style.opacity = '0';
          // A freshly-created character spawns into the New Adventurer tutorial
          // zone (the Proving Shore) and a nearby NPC auto-greets: neither is
          // dismissed by the shared entry flow's dismissEntryOverlays (that
          // only covers the intro cinematic, the FIRST tutorial overlay, and
          // the camera prompt), and both persist after /dev nythraxisraid
          // teleports the party into the arena. Becoming a raid leader also
          // auto-opens Loot Settings (see the party-pets target above).
          document.querySelector('.tut-card')?.remove();
          document.getElementById('tutorial-greeting')?.remove();
          const loot = document.querySelector('#loot-settings-window');
          if (loot) loot.style.display = 'none';
          // Unconditional and idempotent: setupNythraxisDevRaid reuses an
          // existing matching roster, so calling it again is a no-op. Never
          // skip it on the presence of SOME Nythraxis mob: an unclaimed
          // instance from an earlier claim in this same world would then be
          // mistaken for our player's own raid, and no bots would ever spawn.
          sim.chat('/dev nythraxisraid heroic');
          const player = sim.player;
          const bossCandidates = [...sim.entities.values()].filter(
            (e) => e.templateId === 'nythraxis_scourge_of_thornpeak' && !e.dead,
          );
          if (bossCandidates.length === 0) return { ok: false, reason: 'Nythraxis did not spawn' };
          // The boss in OUR player's own claimed instance: nearest to the
          // player, who /dev nythraxisraid just zoned in beside him.
          const boss = bossCandidates.reduce((closest, candidate) => {
            const d = (a) => (a.pos.x - player.pos.x) ** 2 + (a.pos.z - player.pos.z) ** 2;
            return d(candidate) < d(closest) ? candidate : closest;
          });
          const bots = [...sim.players.values()]
            .filter((meta) => meta.isDevBot && /^NythraxisBot\d$/.test(meta.name))
            .map((meta) => sim.entities.get(meta.entityId))
            .filter((e) => e && !e.dead);
          if (bots.length < 3) return { ok: false, reason: 'practice bots did not spawn' };

          // Freeze the encounter driver so the injected fixture below survives
          // to the screenshot instead of being overwritten by the next tick.
          sim.tick = () => [];

          const bx = boss.pos.x;
          const bz = boss.pos.z;

          // Two Soul Rend marks: one isolated (reads red), two close together
          // (reads green, the stack-range rule the redo introduced).
          const soulRendAura = (sourceId) => ({
            id: 'nythraxis_soul_rend',
            name: 'Soul Rend',
            kind: 'vulnerability',
            remaining: 8,
            duration: 8,
            value: 0,
            sourceId,
            school: 'shadow',
            encounterOwned: true,
          });
          const solo = bots[0];
          solo.pos = { x: bx - 14, y: solo.pos.y, z: bz + 6 };
          solo.prevPos = { ...solo.pos };
          solo.auras = [
            ...solo.auras.filter((a) => a.id !== 'nythraxis_soul_rend'),
            soulRendAura(boss.id),
          ];
          const [stackedA, stackedB] = [bots[1], bots[2]];
          stackedA.pos = { x: bx + 12, y: stackedA.pos.y, z: bz + 6 };
          stackedA.prevPos = { ...stackedA.pos };
          stackedB.pos = { x: bx + 14, y: stackedB.pos.y, z: bz + 8 };
          stackedB.prevPos = { ...stackedB.pos };
          for (const e of [stackedA, stackedB])
            e.auras = [
              ...e.auras.filter((a) => a.id !== 'nythraxis_soul_rend'),
              soulRendAura(boss.id),
            ];
          for (const e of [solo, stackedA, stackedB]) sim.rebucket(e);

          // Ground hazards, staged directly on the readout getters the
          // renderer consumes (IWorld combat facet), around the boss. Radius
          // and duration mirror the real heroic constants (grave flame radius 3
          // / duration 8s) so this staged fixture cannot be misread as a
          // balance change. No Soulfire pool: Soul Rend leaves nothing behind
          // since v0.42.2, so the fixture must not show a fire the fight
          // never produces.
          Object.defineProperty(sim, 'activeNythraxisGraveFlames', {
            configurable: true,
            value: [
              {
                id: 'shot:grave-flame',
                sourceId: boss.id,
                kind: 'grave',
                x: bx - 6,
                z: bz - 4,
                radius: 3,
                duration: 8,
                remaining: 5,
              },
            ],
          });
          Object.defineProperty(sim, 'activeNythraxisGraveEruptions', {
            configurable: true,
            value: [
              {
                id: 'shot:eruption',
                x: bx,
                z: bz + 10,
                radius: 3,
                duration: 2.5,
                remaining: 1.5,
                warningLead: 0.75,
              },
            ],
          });
          Object.defineProperty(sim, 'activeNythraxisGravefires', {
            configurable: true,
            value: [
              {
                id: 'shot:gravefire',
                sourceId: boss.id,
                x: bx,
                z: bz,
                dirX: 0,
                dirZ: 1,
                tail: 0,
                head: 11,
                halfWidth: 1.5,
                remaining: 4,
              },
            ],
          });
          Object.defineProperty(sim, 'activeNythraxisBindingSigils', {
            configurable: true,
            value: [
              {
                id: 'shot:sigil',
                sourceId: boss.id,
                x: bx,
                z: bz,
                radius: 6,
                duration: 20,
                remaining: 12,
              },
            ],
          });

          // In front of the boss, inside the hall: the arena room spans z
          // 16..116 with the boss dais near z 96, so +22 here would put the
          // player z 118, outside the back wall (the wall-blocked shot this
          // replaces). -22 keeps the player and camera inside the room.
          player.pos = { x: bx, y: player.pos.y, z: bz - 22 };
          player.prevPos = { ...player.pos };
          player.facing = Math.atan2(bx - player.pos.x, bz - player.pos.z);
          sim.rebucket(player);
          game.input.camYaw = player.facing;
          // Wide and raised: the two side bots sit +/-12 to 14 yd off the
          // boss, and a low angle hides the sigil's floor ring behind his
          // own model.
          game.input.camDist = 28;
          game.input.camPitch = 0.42;
          return { ok: true };
        });
        if (!staged.ok) await wait(300);
      }
      if (!staged.ok) throw new Error(staged.reason);
      // Let the frozen fixture's meshes build and the loading veil clear
      // before the shot (the arena door teleport re-raises it briefly).
      await awaitWorldPainted(page);
      await wait(1200);
      // A second pass: becoming raid leader / the arena teleport can pop the
      // tutorial banner, the greeting NPC, or Loot Settings back up after the
      // staging above ran, and any of the three would obscure the hazards.
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-card')?.remove();
        document.getElementById('tutorial-greeting')?.remove();
        const loot = document.querySelector('#loot-settings-window');
        if (loot) loot.style.display = 'none';
      });
      await wait(300);
      return {};
    },
  },
  {
    key: 'nythraxis-bone-spike',
    label:
      'Nythraxis arena: a live heroic Bone Spike wave (three spikes with their impaled ' +
      'raiders) in front of the boss on the flagstone floor',
    when: ['sim/nythraxis_bone_spike', 'nythraxis_bone_spike.glb', 'mob_nythraxis_bone_spike'],
    // A live cast, not a staged fixture: the practice raid is pulled with the
    // tester holding aggro and every bot lined up in front of the dais, so
    // whichever three the cast picks are in frame; then the tick is frozen so
    // the spikes and the impaled poses survive to the shot. The lowest preset
    // is deliberate (the standing capture rule): the spike's recolour has to
    // read on the Lambert tier too, since the tint is the actionable part
    // and the self-illumination lift is standard-tier polish only.
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page) {
      await page.waitForFunction(() => window.__game?.sim?.player, { timeout: 90000 });
      await dismissEntryOverlays(page);
      let staged = { ok: false, reason: 'world is unavailable' };
      for (let i = 0; i < 20 && !staged.ok; i++) {
        staged = await page.evaluate(() => {
          const game = window.__game;
          const sim = game?.sim;
          if (!sim?.player) return { ok: false, reason: 'offline world is unavailable' };
          document.querySelector('#gpu-notice')?.remove();
          document.querySelector('.camera-prompt-confirm')?.click();
          const banner = document.querySelector('#banner');
          if (banner) banner.style.opacity = '0';
          document.querySelector('.tut-card')?.remove();
          document.getElementById('tutorial-greeting')?.remove();
          const loot = document.querySelector('#loot-settings-window');
          if (loot) loot.style.display = 'none';
          // Idempotent: setupNythraxisDevRaid reuses a matching roster.
          sim.chat('/dev nythraxisraid heroic');
          const player = sim.player;
          const bossCandidates = [...sim.entities.values()].filter(
            (e) => e.templateId === 'nythraxis_scourge_of_thornpeak' && !e.dead,
          );
          if (bossCandidates.length === 0) return { ok: false, reason: 'Nythraxis did not spawn' };
          const boss = bossCandidates.reduce((closest, candidate) => {
            const d = (a) => (a.pos.x - player.pos.x) ** 2 + (a.pos.z - player.pos.z) ** 2;
            return d(candidate) < d(closest) ? candidate : closest;
          });
          const bots = [...sim.players.values()]
            .filter((meta) => meta.isDevBot && /^NythraxisBot\d$/.test(meta.name))
            .map((meta) => sim.entities.get(meta.entityId))
            .filter((e) => e && !e.dead);
          if (bots.length < 3) return { ok: false, reason: 'practice bots did not spawn' };
          const bx = boss.pos.x;
          const bz = boss.pos.z;
          // An invulnerable bot in melee holds aggro (a spike never picks the
          // aggro holder, and a fresh tester would die to the first swing);
          // the other bots stand in a line 14 yd in front of the dais so the
          // three victims, wherever the rng lands, share one frame with the
          // boss and the floor. The tester watches from the back.
          const [tankBot, ...lineBots] = bots;
          tankBot.pos = { x: bx, y: tankBot.pos.y, z: bz - 5 };
          tankBot.prevPos = { ...tankBot.pos };
          sim.rebucket(tankBot);
          lineBots.forEach((bot, index) => {
            bot.pos = { x: bx + (index - 3.5) * 3.5, y: bot.pos.y, z: bz - 14 };
            bot.prevPos = { ...bot.pos };
            bot.facing = 0;
            sim.rebucket(bot);
          });
          player.pos = { x: bx, y: player.pos.y, z: bz - 26 };
          player.prevPos = { ...player.pos };
          player.facing = 0;
          sim.rebucket(player);
          boss.inCombat = true;
          boss.aiState = 'attack';
          boss.aggroTargetId = tankBot.id;
          boss.threat.set(tankBot.id, 100000);
          return { ok: true };
        });
        if (!staged.ok) await wait(300);
      }
      if (!staged.ok) throw new Error(staged.reason);
      // Let the encounter initialize on the live loop (intro), then force the
      // spike cast and give the driver a few ticks to raise the spikes.
      await wait(1500);
      // ONE poke (a second would raise a second wave on other bots), then
      // poll for the three spikes it raises.
      await page.evaluate(() => window.__game.sim.chat('/dev nyx spike'));
      let spiked = { ok: false, reason: 'no spikes rose' };
      for (let i = 0; i < 12 && !spiked.ok; i++) {
        await wait(400);
        spiked = await page.evaluate(() => {
          const sim = window.__game?.sim;
          if (!sim?.player) return { ok: false, reason: 'offline world is unavailable' };
          const spikes = [...sim.entities.values()].filter(
            (e) => e.templateId === 'nythraxis_bone_spike' && !e.dead,
          );
          if (spikes.length < 3) return { ok: false, reason: `spikes: ${spikes.length}` };
          return { ok: true };
        });
      }
      if (!spiked.ok) throw new Error(spiked.reason);
      // Freeze the driver so the spikes and the impaled poses survive to the
      // shot, then pull the camera back behind the tester to frame boss,
      // spikes, and floor together.
      await page.evaluate(() => {
        const game = window.__game;
        const sim = game.sim;
        sim.tick = () => [];
        const player = sim.player;
        const boss = [...sim.entities.values()].find(
          (e) => e.templateId === 'nythraxis_scourge_of_thornpeak' && !e.dead,
        );
        const bx = boss.pos.x;
        const bz = boss.pos.z;
        // Close and low behind the spike line: the recolour is the subject,
        // so the spikes fill the frame with the boss and the floor behind.
        player.pos = { x: bx + 4, y: player.pos.y, z: bz - 21 };
        player.prevPos = { ...player.pos };
        player.facing = Math.atan2(bx - player.pos.x, bz - player.pos.z);
        sim.rebucket(player);
        game.input.camYaw = player.facing;
        game.input.camDist = 13;
        game.input.camPitch = 0.3;
      });
      await awaitWorldPainted(page);
      await wait(1500);
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-card')?.remove();
        document.getElementById('tutorial-greeting')?.remove();
        const loot = document.querySelector('#loot-settings-window');
        if (loot) loot.style.display = 'none';
      });
      await wait(300);
      return {};
    },
  },
  {
    key: 'nythraxis-sigil-side',
    label:
      "Nythraxis arena: the Binding Sigil on the flanking platform to the raid's right, and a " +
      'targeted ward spike whose health bar reads as hits remaining',
    when: [
      'sim/nythraxis_binding_sigil',
      'nythraxis_sigil_core',
      'nythraxis_sigil_visual',
      'sim/nythraxis_bone_spike',
    ],
    // A live cast, not a staged fixture: the practice raid is pulled with a
    // bot holding aggro, one spike wave is poked and one sigil, then the tick
    // is frozen and the tester targets a spike so the target frame shows the
    // hit-count pool. Lowest preset per the standing capture rule.
    variants: [
      { key: 'desktop', beforeLoad: seedLowGraphicsPreset },
      { key: 'mobile', mobile: true, beforeLoad: seedLowGraphicsPreset },
    ],
    async capture(page) {
      await page.waitForFunction(() => window.__game?.sim?.player, { timeout: 90000 });
      await dismissEntryOverlays(page);
      let staged = { ok: false, reason: 'world is unavailable' };
      for (let i = 0; i < 20 && !staged.ok; i++) {
        staged = await page.evaluate(() => {
          const game = window.__game;
          const sim = game?.sim;
          if (!sim?.player) return { ok: false, reason: 'offline world is unavailable' };
          document.querySelector('#gpu-notice')?.remove();
          document.querySelector('.camera-prompt-confirm')?.click();
          const banner = document.querySelector('#banner');
          if (banner) banner.style.opacity = '0';
          document.querySelector('.tut-card')?.remove();
          document.getElementById('tutorial-greeting')?.remove();
          const loot = document.querySelector('#loot-settings-window');
          if (loot) loot.style.display = 'none';
          sim.chat('/dev nythraxisraid normal');
          const player = sim.player;
          const bossCandidates = [...sim.entities.values()].filter(
            (e) => e.templateId === 'nythraxis_scourge_of_thornpeak' && !e.dead,
          );
          if (bossCandidates.length === 0) return { ok: false, reason: 'Nythraxis did not spawn' };
          const boss = bossCandidates.reduce((closest, candidate) => {
            const d = (a) => (a.pos.x - player.pos.x) ** 2 + (a.pos.z - player.pos.z) ** 2;
            return d(candidate) < d(closest) ? candidate : closest;
          });
          const bots = [...sim.players.values()]
            .filter((meta) => meta.isDevBot && /^NythraxisBot\d$/.test(meta.name))
            .map((meta) => sim.entities.get(meta.entityId))
            .filter((e) => e && !e.dead);
          if (bots.length < 3) return { ok: false, reason: 'practice bots did not spawn' };
          const bx = boss.pos.x;
          const bz = boss.pos.z;
          const [tankBot, ...lineBots] = bots;
          tankBot.pos = { x: bx, y: tankBot.pos.y, z: bz - 5 };
          tankBot.prevPos = { ...tankBot.pos };
          sim.rebucket(tankBot);
          lineBots.forEach((bot, index) => {
            bot.pos = { x: bx + (index - 3.5) * 3, y: bot.pos.y, z: bz - 12 };
            bot.prevPos = { ...bot.pos };
            bot.facing = 0;
            sim.rebucket(bot);
          });
          player.pos = { x: bx, y: player.pos.y, z: bz - 30 };
          player.prevPos = { ...player.pos };
          player.facing = 0;
          sim.rebucket(player);
          boss.inCombat = true;
          boss.aiState = 'attack';
          boss.aggroTargetId = tankBot.id;
          boss.threat.set(tankBot.id, 100000);
          return { ok: true };
        });
        if (!staged.ok) await wait(300);
      }
      if (!staged.ok) throw new Error(staged.reason);
      await wait(1500);
      await page.evaluate(() => {
        window.__game.sim.chat('/dev nyx spike');
        window.__game.sim.chat('/dev nyx sigil');
      });
      let ready = { ok: false, reason: 'no spike or sigil' };
      for (let i = 0; i < 12 && !ready.ok; i++) {
        await wait(400);
        ready = await page.evaluate(() => {
          const sim = window.__game?.sim;
          if (!sim?.player) return { ok: false, reason: 'offline world is unavailable' };
          const spikes = [...sim.entities.values()].filter(
            (e) => e.templateId === 'nythraxis_bone_spike' && !e.dead,
          );
          const sigils = sim.activeNythraxisBindingSigils ?? [];
          if (spikes.length < 2 || sigils.length < 1)
            return { ok: false, reason: `spikes ${spikes.length} sigils ${sigils.length}` };
          return { ok: true };
        });
      }
      if (!ready.ok) throw new Error(ready.reason);
      await page.evaluate(() => {
        const game = window.__game;
        const sim = game.sim;
        sim.tick = () => [];
        const player = sim.player;
        const boss = [...sim.entities.values()].find(
          (e) => e.templateId === 'nythraxis_scourge_of_thornpeak' && !e.dead,
        );
        const spike = [...sim.entities.values()].find(
          (e) => e.templateId === 'nythraxis_bone_spike' && !e.dead,
        );
        // The tester targets a spike so the target frame shows the ward pool.
        if (spike) player.targetId = spike.id;
        const bx = boss.pos.x;
        const bz = boss.pos.z;
        // High and wide from behind the raid so the sigil (on the flanking
        // platform 30 yd to the raid's right of the spawn, world -x, which
        // reads on the screen's right when looking up the hall), the spike
        // line, and the boss share one frame.
        player.pos = { x: bx - 10, y: player.pos.y, z: bz - 40 };
        player.prevPos = { ...player.pos };
        player.facing = Math.atan2(bx - player.pos.x, bz - player.pos.z);
        sim.rebucket(player);
        game.input.camYaw = player.facing;
        game.input.camDist = 36;
        game.input.camPitch = 0.6;
      });
      await awaitWorldPainted(page);
      await wait(1500);
      await page.evaluate(() => {
        document.querySelector('.camera-prompt-confirm')?.click();
        document.querySelector('.tut-card')?.remove();
        document.getElementById('tutorial-greeting')?.remove();
        const loot = document.querySelector('#loot-settings-window');
        if (loot) loot.style.display = 'none';
      });
      await wait(300);
      return {};
    },
  },
  {
    key: 'rift-forge',
    label: 'Rift Forge: the Riftwright in Gullhaven and the forge window',
    when: ['ui/hud/rift_forge/', 'sim/rift/forge_gate', 'content/farshore.ts'],
    variants: [
      // The meadow spot itself: on the base branch the NPC is absent (the
      // BEFORE frame), on the feature branch the Riftwright stands there.
      { key: 'meadow', scene: 'meadow' },
      { key: 'window', scene: 'window' },
      { key: 'window-mobile', scene: 'window', mobile: true },
    ],
    async capture(page, variant) {
      const scene = variant?.scene ?? 'window';
      await awaitVeilSettled(page);
      const staged = await page.evaluate((wantWindow) => {
        const game = window.__game;
        const sim = game?.sim;
        if (!sim?.player) return { ok: false, reason: 'offline world is unavailable' };
        const p = sim.player;
        let forge = null;
        for (const e of sim.entities.values()) {
          if (e.kind === 'npc' && e.templateId === 'riftwright_maelis') forge = e;
        }
        // The authored Watch Meadow spot (content/farshore.ts): the base branch
        // has no NPC to read it from, so the coordinates are restated here.
        const at = forge ? { x: forge.pos.x, z: forge.pos.z } : { x: 366, z: 10 };
        p.pos = { x: at.x - 2.5, y: p.pos.y, z: at.z + 2.5 };
        p.prevPos = { ...p.pos };
        p.facing = Math.PI * 0.25;
        sim.rebucket(p);
        game.input.camYaw = p.facing;
        game.input.camDist = 9;
        game.input.camPitch = 0.45;
        if (!wantWindow) return { ok: true, npc: !!forge };
        if (typeof game.hud?.openRiftForge !== 'function') {
          return { ok: false, reason: 'no forge window on this branch' };
        }
        try {
          // One S-rank band one step up the ladder, a bag of essence and one
          // gem: every row control renders enabled.
          sim.addItemInstance('riftbound_band_of_might', {
            rift: {
              sourceEventId: 'pr-shot',
              tier: 'S',
              power: 4,
              upgradeLevel: 1,
              maxUpgradeLevel: 5,
              baseStats: { str: 6, sta: 4 },
              gemSlots: 2,
              gems: [],
            },
          });
          sim.addItem('rift_essence', 9);
          sim.addItem('rift_gem_verdant', 1);
        } catch {}
        game.hud.openRiftForge();
        return { ok: true, npc: !!forge };
      }, scene === 'window');
      if (!staged.ok) return { skip: staged.reason };
      await awaitVeilSettled(page);
      await dismissEntryOverlays(page);
      const dismissed = await page.evaluate(() => {
        let any = false;
        const greeting = document.getElementById('tutorial-greeting');
        if (greeting instanceof HTMLElement && getComputedStyle(greeting).display !== 'none') {
          [...greeting.querySelectorAll('button')].at(-1)?.click();
          any = true;
        }
        const skip = document.querySelector('.tut-skip');
        if (skip instanceof HTMLElement && skip.offsetParent !== null) {
          skip.click();
          any = true;
        }
        return any;
      });
      if (dismissed) await wait(400);
      // Staging teleported and opened a window: the veil may rise again.
      await awaitVeilSettled(page);
      if (scene !== 'window') {
        await wait(2500); // let the meadow and the NPC body settle under swiftshader
        return {};
      }
      if (!(await pollForSize(page, '#rift-forge-window .rf-ring'))) {
        throw new Error('rift forge window did not render a band row');
      }
      return { clip: '#rift-forge-window' };
    },
  },
  {
    key: 'crucible-quartermaster',
    label: "Crucible Quartermaster at the raid entrance: the Forgefather keep's landing court",
    // The SOURCE files that place him (the vendor content module and the deck-floor
    // helper his spawn height rides on); the sim test suffixes stay non-visual.
    when: ['sim/content/ignivar_loot.ts', 'sim/deck_floor.ts'],
    variants: [
      // Looking up the upper stair from the tier-three court: the landing court,
      // the vendor at its west edge, and the keep flight to the raid door above.
      { key: 'landing-court', x: 503.6, z: 2231.5, facing: 0, dist: 11, pitch: 0.22 },
      // On the landing court itself, looking west over the parapet: the vendor
      // stands beside the player after the fix; before it he was down on the
      // terrain shelf outside the wall, thirteen yards under the door.
      { key: 'landing-parapet', x: 504.4, z: 2238.2, facing: Math.PI / 2, dist: 7, pitch: 0.55 },
    ],
    async capture(page, variant) {
      const placed = await page.evaluate(({ x, z, facing, dist, pitch }) => {
        const g = window.__game;
        if (!g?.sim?.player) return { ok: false, reason: 'offline world is unavailable' };
        g.sim.setPlayerLevel(20); // the Drakelands' own level band; no roadside decision
        const p = g.sim.player;
        const idle = {
          forward: false,
          back: false,
          turnLeft: false,
          turnRight: false,
          strafeLeft: false,
          strafeRight: false,
          jump: false,
        };
        p.pos.x = x;
        p.pos.z = z;
        p.pos.y = g.sim.groundPos(x, z).y + 2;
        p.prevPos = { ...p.pos };
        p.fallStartY = p.pos.y;
        p.facing = facing;
        p.prevFacing = facing;
        p.vy = 0;
        p.onGround = false;
        g.sim.rebucket(p);
        // Settle the drop through the sim's own motion; pin fallStartY so the
        // teleport never counts as a fall.
        for (let i = 0; i < 120 && !p.onGround; i++) {
          p.fallStartY = p.pos.y;
          Object.assign(g.sim.moveInput, idle);
          g.sim.tick();
        }
        // A spawn-side NPC dialog and the zone banners would sit across the
        // keep; the shot is evidence about the world, so hide them.
        document.querySelector('#tutorial-greeting button')?.click();
        for (const id of [
          'tutorial-greeting',
          'quest-dialog',
          'banner',
          'subzone-banner',
          'quest-banner',
        ]) {
          const el = document.getElementById(id);
          if (el) el.style.display = 'none';
        }
        // Chase camera behind the player, looking the way they face.
        g.input.camYaw = facing + Math.PI;
        g.input.camDist = dist;
        g.input.camPitch = pitch;
        return { ok: true, y: +p.pos.y.toFixed(2), onGround: p.onGround };
      }, variant);
      if (!placed.ok) return { skip: placed.reason };
      // A far teleport streams new chunks and can raise the loading veil again.
      await awaitWorldPainted(page);
      await wait(6000); // the zone banner fades
      return { clip: '#ui' };
    },
  },
  {
    key: 'dungeon-finder-heroic-loot',
    label:
      'Dungeon Finder heroic loot preview: the heroic-only mount rolls read as chance drops, not a guaranteed slot',
    // The heroic-only append had two shapes sharing one "always drops" header:
    // a real guaranteed equipment slot (a rollGroup whose chances sum to 1) and
    // the ungrouped low-chance singles (mount reins, 0.1% to 0.5% per clear).
    // Heroic Nythraxis's raid loot is the clearest repro: its heroic weapon
    // group IS guaranteed, but the four mount rows right below it are not, and
    // both used to render under the identical "Heroic bonus, one of these
    // always drops:" banner.
    when: ['ui/dungeon_finder_window', 'ui/dungeon_finder_view', 'content/heroic_loot'],
    variants: [
      { key: 'desktop', beforeLoad: lowGraphicsSeed },
      { key: 'mobile', mobile: true, beforeLoad: lowGraphicsSeed },
    ],
    async capture(page) {
      await dismissArrivalGreeting(page);
      const opened = await page.evaluate(() => {
        const hud = window.__game?.hud;
        if (!hud) return { ok: false, reason: 'hud is unavailable' };
        const el = document.querySelector('#dungeon-finder-window');
        if (el) el.style.display = 'none';
        hud.toggleDungeonFinder?.();
        return { ok: true };
      });
      if (!opened.ok) return { skip: opened.reason };
      if (!(await pollForSize(page, '#dungeon-finder-window', 10, 300))) {
        return { skip: 'the Dungeon Finder window never opened' };
      }
      const selected = await page.evaluate(() => {
        const row = document.querySelector('[data-row="nythraxis_boss_arena_heroic"]');
        if (!(row instanceof HTMLElement)) {
          return { ok: false, reason: 'the Heroic Nythraxis raid row is unavailable' };
        }
        row.click();
        return { ok: true };
      });
      if (!selected.ok) return { skip: selected.reason };
      await wait(400);
      // The heroic-only rows (the guaranteed weapon group, then the mount
      // singles) sit at the END of the loot list, after the encounter's normal
      // groups/singles. `scrollIntoView` (not a hand-picked scrollTop) walks up
      // to whichever ancestor actually clips: `.df-detail` scrolls internally on
      // desktop, but the mobile layout flattens it to `overflow: visible` and
      // scrolls the `#dungeon-finder-window` root itself instead (`.window`'s
      // base `overflow-y: auto`), so one fixed selector cannot serve both.
      await page.evaluate(() => {
        const rows = document.querySelectorAll('#dungeon-finder-window .df-loot-row');
        rows[rows.length - 1]?.scrollIntoView({ block: 'end' });
      });
      await wait(200);
      return { clip: '#dungeon-finder-window' };
    },
  },
];

// Shared staging for the farming Phase 8 shots: stand in the Eastbrook patch,
// plant the four beds one cast at a time, and spread the timers into a
// growth ladder (the farm-patches target above documents every step's why).
// Stand the player in front of Farmer Jessica (the farming go-live face) so
// she fills the camera's forward view beside the Eastbrook garden beds. On a
// base build without her the player still stands at her authored spot, which
// is the honest BEFORE at identical framing (empty ground beside the beds).
async function stageFarmerJessica(page) {
  await page.waitForFunction(
    () => {
      const loading = document.querySelector('#loading-screen');
      const ui = document.querySelector('#ui');
      return (
        document.body.classList.contains('game-active') &&
        !!ui &&
        getComputedStyle(ui).display !== 'none' &&
        !!loading &&
        !loading.classList.contains('visible')
      );
    },
    { timeout: 90000, polling: 200 },
  );
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  const staged = await page.evaluate(() => {
    const game = window.__game;
    const sim = game?.sim;
    const player = sim?.player;
    if (!game || !sim || !player?.pos) return { ok: false, reason: 'offline world is unavailable' };
    const jess = [...sim.entities.values()].find((e) => e.templateId === 'farmer_jessica');
    const spot = jess ? { x: jess.pos.x, z: jess.pos.z } : { x: -15.5, z: -81.5 };
    // Camera-forward is (sin yaw, cos yaw): stand 4.5 yd behind the spot along
    // that bearing so Jessica sits squarely ahead of the player.
    const yaw = game.input.camYaw;
    player.pos.x = spot.x - Math.sin(yaw) * 4.5;
    player.pos.z = spot.z - Math.cos(yaw) * 4.5;
    player.prevPos = { ...player.pos };
    // The patch sits at the town's edge, outside every camp disc, but shove
    // any hostile that wandered near away so nothing interrupts or walks
    // into the frame.
    for (const e of sim.entities.values()) {
      if (!e?.hostile || !e.pos) continue;
      const dx = e.pos.x - spot.x;
      const dz = e.pos.z - spot.z;
      if (dx * dx + dz * dz < 60 * 60) {
        e.pos.x += 500;
        e.pos.z += 500;
      }
    }
    return { ok: true, jessica: Boolean(jess) };
  });
  if (!staged.ok) throw new Error(staged.reason);
  for (let i = 0; i < 6; i++) {
    await page.evaluate(() => {
      document.querySelector('.camera-prompt-confirm')?.click();
      document.querySelector('.tut-skip')?.click();
      document.querySelector('.gpu-notice-dismiss')?.click();
      document.querySelector('#gpu-notice')?.remove();
    });
    await wait(400);
  }
  return staged;
}

async function stageEastbrookBeds(page) {
  await page.waitForFunction(
    () => {
      const loading = document.querySelector('#loading-screen');
      const ui = document.querySelector('#ui');
      return (
        document.body.classList.contains('game-active') &&
        !!ui &&
        getComputedStyle(ui).display !== 'none' &&
        !!loading &&
        !loading.classList.contains('visible')
      );
    },
    { timeout: 90000, polling: 200 },
  );
  const staged = await page.evaluate(() => {
    const sim = window.__game?.sim;
    const player = sim?.player;
    if (!sim || !player?.pos) return { ok: false, reason: 'offline world is unavailable' };
    // The patch centre (beds at x -24/-19, z -84/-79): inside plantCrop's
    // INTERACT_RANGE of all four beds, see the farm-patches target above.
    player.pos.x = -21.5;
    player.pos.z = -81.5;
    sim.addItem?.('garden_hoe', 1);
    sim.addItem?.('vale_wheat_seed', 4);
    sim.addItem?.('brook_carrot_seed', 4);
    const ents = sim.entities?.values?.();
    if (ents) {
      for (const e of ents) {
        if (!e?.hostile || !e.pos) continue;
        const dx = e.pos.x - player.pos.x;
        const dz = e.pos.z - player.pos.z;
        if (dx * dx + dz * dz < 60 * 60) {
          e.pos.x += 500;
          e.pos.z += 500;
        }
      }
    }
    return { ok: true };
  });
  if (!staged.ok) throw new Error(staged.reason);
  const PLANTS = [
    ['bed_eastbrook_1', 'vale_wheat'],
    ['bed_eastbrook_2', 'brook_carrot'],
    ['bed_eastbrook_3', 'vale_wheat'],
    ['bed_eastbrook_4', 'brook_carrot'],
  ];
  for (const [bedId, cropId] of PLANTS) {
    let planted = false;
    for (let attempt = 0; attempt < 4 && !planted; attempt++) {
      await page.evaluate((bed, crop) => window.__game?.sim?.plantCrop?.(bed, crop), bedId, cropId);
      for (let i = 0; i < 10; i++) {
        planted = await page.evaluate((bed) => {
          const sim = window.__game?.sim;
          return !!sim?.players?.get?.(sim?.playerId)?.farmPlots?.get?.(bed);
        }, bedId);
        if (planted) break;
        await wait(400);
      }
    }
  }
  await page.evaluate(() => {
    const sim = window.__game?.sim;
    const plots = sim?.players?.get?.(sim?.playerId)?.farmPlots;
    const now = sim?.farmNowMs?.();
    if (!plots?.get || typeof now !== 'number') return;
    const shape = (bedId, elapsedMs, totalMs) => {
      const p = plots.get(bedId);
      if (!p) return;
      p.plantedAtMs = now - elapsedMs;
      p.readyAtMs = p.plantedAtMs + totalMs;
    };
    shape('bed_eastbrook_1', 5_000, 100_000);
    shape('bed_eastbrook_2', 40_000, 100_000);
    shape('bed_eastbrook_3', 75_000, 100_000);
    shape('bed_eastbrook_4', 200_000, 100_000);
  });
  for (let i = 0; i < 6; i++) {
    await page.evaluate(() => {
      document.querySelector('.camera-prompt-confirm')?.click();
      document.querySelector('.tut-skip')?.click();
      document.querySelector('.gpu-notice-dismiss')?.click();
    });
    await wait(500);
  }
}

// Stand the player ON bed_eastbrook_1 (-24, -84) with the tier-1 farming kit in
// the bags and NOTHING planted, so the interact press resolves the free bed
// and opens the plant sheet (the farm-plant-sheet target above). Compost rides
// along so one knob paints affordable beside the two that honestly cannot pay.
async function stagePlantSheetBed(page) {
  await page.waitForFunction(
    () => {
      const loading = document.querySelector('#loading-screen');
      const ui = document.querySelector('#ui');
      return (
        document.body.classList.contains('game-active') &&
        !!ui &&
        getComputedStyle(ui).display !== 'none' &&
        !!loading &&
        !loading.classList.contains('visible')
      );
    },
    { timeout: 90000, polling: 200 },
  );
  const staged = await page.evaluate(() => {
    const sim = window.__game?.sim;
    const player = sim?.player;
    if (!sim || !player?.pos) return { ok: false, reason: 'offline world is unavailable' };
    player.pos.x = -24;
    player.pos.z = -84;
    player.prevPos = { ...player.pos };
    sim.addItem?.('garden_hoe', 1);
    sim.addItem?.('vale_wheat_seed', 3);
    sim.addItem?.('compost', 1);
    for (const e of sim.entities.values()) {
      if (!e?.hostile || !e.pos) continue;
      const dx = e.pos.x - player.pos.x;
      const dz = e.pos.z - player.pos.z;
      if (dx * dx + dz * dz < 60 * 60) {
        e.pos.x += 500;
        e.pos.z += 500;
      }
    }
    return { ok: true };
  });
  if (!staged.ok) throw new Error(staged.reason);
  for (let i = 0; i < 6; i++) {
    await page.evaluate(() => {
      document.querySelector('.camera-prompt-confirm')?.click();
      document.querySelector('.tut-skip')?.click();
      document.querySelector('.gpu-notice-dismiss')?.click();
      document.querySelector('#gpu-notice')?.remove();
    });
    await wait(400);
  }
  return staged;
}

// Grant one staged stack (a plain count, or a specific ItemInstancePayload) and
// open the bags window on it. Shared by the tooltip targets above, which each
// stage exactly ONE copy per page so the cell lookup by display name is
// unambiguous.
async function openBagsWithInstance(page, itemId, instance) {
  await page.evaluate(
    (id, payload) => {
      document.querySelector('.camera-prompt-confirm')?.click();
      document.querySelector('.tut-skip')?.click();
      document.querySelector('.gpu-notice-dismiss')?.click();
      document.querySelector('#gpu-notice')?.remove();
      const sim = window.__game?.sim;
      if (!sim?.player) throw new Error('offline world unavailable');
      if (payload) sim.addItemInstance(id, payload);
      else sim.addItem(id, 3);
      const game = window.__game;
      if (!document.querySelector('#bags')?.checkVisibility?.()) game.hud.toggleBags();
    },
    itemId,
    instance,
  );
  if (!(await pollForSize(page, '#bags'))) throw new Error('bags window did not open');
}

// Focus the bag cell whose accessible name carries `name`. Real focus fires
// attachTooltip's focusin arm (the keyboard-nav path), a sturdier tooltip
// trigger under headless than a synthetic mouseenter.
async function focusBagCell(page, name) {
  const found = await page.evaluate((wanted) => {
    document.querySelector('.camera-prompt-confirm')?.click();
    const banner = document.querySelector('#banner');
    if (banner) banner.style.opacity = '0';
    const cells = [...document.querySelectorAll('#bags .bag-item:not(.empty)')];
    // Match on the accessible name, but fall back to the LAST occupied square:
    // the staged stack is the most recently granted one, so a display-name
    // rename cannot silently turn this target into a no-shot.
    const cell =
      cells.find((b) => (b.getAttribute('aria-label') ?? '').includes(wanted)) ??
      cells[cells.length - 1];
    if (!cell) return false;
    cell.scrollIntoView({ block: 'center' });
    cell.focus();
    return true;
  }, name);
  if (!found) throw new Error(`no occupied bag cell to focus (wanted ${name})`);
}

// Map a list of changed file paths to the targets they imply (deduped, registry order).
export function resolveTargets(changedFiles) {
  return TARGETS.filter((t) => changedFiles.some((f) => t.when.some((w) => f.includes(w))));
}

// Every path a unified diff touches. Reads BOTH sides of each file header: an addition has
// only a real "+++ b/" path, a deletion only a real "--- a/" path (its "+++" side is
// /dev/null, which must still count as a visual change when a renderer/CSS file is removed).
export function diffChangedPaths(diff) {
  const paths = new Set();
  for (const m of diff.matchAll(/^(?:---|\+\+\+) [ab]\/(.+)$/gm)) paths.add(m[1]);
  return [...paths];
}

// Path prefixes/names that make a change "visual": the renderer, the HUD/UI, the extracted
// CSS, local input/camera/mobile controls, and the two HTML shells. A change here can alter
// what the client looks like even when it does not map to a specific window target above.
const VISUAL_PREFIXES = ['src/render/', 'src/ui/', 'src/styles/', 'src/game/'];
const VISUAL_FILES = ['index.html', 'play.html'];

// Not visual even under those prefixes: the i18n text tables (labels are text, not layout),
// and the test/doc files that sit alongside the code.
function isTextOrTest(path) {
  return (
    path.includes('i18n') ||
    path.includes('.test.') ||
    path.startsWith('tests/') ||
    path.endsWith('.md')
  );
}

function isVisualPath(path) {
  if (isTextOrTest(path)) return false;
  if (VISUAL_FILES.includes(path)) return true;
  return VISUAL_PREFIXES.some((p) => path.startsWith(p));
}

// A change touches the mobile/responsive surface: the mobile HUD CSS, the touch controls,
// or the /play shell (which carries its own chrome and mobile layout).
function isMobilePath(path) {
  return path.includes('hud.mobile') || path.includes('mobile') || path.includes('play.html');
}

// Decide, from the changed files alone, WHAT to shoot:
//   specific  the window targets the diff maps to (bags, world map, ...). Shot when non-empty.
//   generic   fallback HUD frames ('hud-desktop', optionally 'hud-mobile') used only when the
//             change is visual but maps to no specific window, so the reviewer still sees the
//             in-world view the change lives in.
//   isVisual  true when anything visual changed at all. When false, capture nothing: a
//             backend/data/i18n-only diff gets no screenshots.
// This is the whole "only shoot visual changes, and only the relevant sections" policy, kept
// pure so it is unit-tested without a browser.
export function classifyDiff(changedFiles) {
  const specific = resolveTargets(changedFiles);
  const visualFiles = changedFiles.filter(isVisualPath);
  const isVisual = specific.length > 0 || visualFiles.length > 0;

  let generic = [];
  if (specific.length === 0 && visualFiles.length > 0) {
    generic = ['hud-desktop'];
    if (visualFiles.some(isMobilePath)) generic.push('hud-mobile');
  }
  return { specific, generic, isVisual };
}
