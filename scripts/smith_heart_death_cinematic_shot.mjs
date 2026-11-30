// Evidence captures for the Masterless Strength's death cinematic (src/render/
// smith_heart_fx/final_death_core.ts, framed by final_death_camera_core.ts,
// held by src/game/cinematic_hold.ts): the scene replayed with
// `/dev heart cinematic` (or, with SHOT_KILL=1, the real trigger:
// `/dev heart kill final` after a pull) and filmed through the game's own
// cinematic camera with the HUD's own hold (no style overrides), as a CDP
// screencast; one still per beat; an mp4 with the two voice clips laid on
// their beats when ffmpeg is at hand, and a contact sheet of a frame every
// two seconds. A few dev-only raiders (and the exit portal, spawned by hand
// when the dev instance has none) stand in the room: the cinematic itself
// must keep every one of them out of its frame. Evidence tooling, not a repo
// test. Needs a dev Vite serving the worktree.
//
//   node scripts/smith_heart_death_cinematic_shot.mjs <outDir>
//
// Env: SHOT_URL (http://127.0.0.1:5195/), SHOT_W / SHOT_H (1920x1080),
// SHOT_PRESET (4), SHOT_KILL (0), SHOT_SETTLE (16000: the arrival plays out
// first), SHOT_BEATS (comma list of scene seconds for the stills),
// SHOT_VIDEO (1), SHOT_SECONDS (30.5: the scene to the end of its fade back
// in), SHOT_BOSS_AT ("dx,dz": move the boss that far off the Anvil's centre
// before the kill, to prove the framing holds anywhere), SHOT_AUDIO (1: the
// game's own WebAudio (its SFX) recorded in the page and laid under the
// voice clips).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { BROWSER_PATH } from './browser_path.mjs';
import { enterOfflineGame } from './enter_offline_game.mjs';

const URL = process.env.SHOT_URL ?? 'http://127.0.0.1:5195/';
const OUT = process.argv[2] ?? path.join('tmp', 'smith_heart_death_cinematic');
const W = Number(process.env.SHOT_W ?? 1920);
const H = Number(process.env.SHOT_H ?? 1080);
const PRESET = Number(process.env.SHOT_PRESET ?? 4);
const KILL = process.env.SHOT_KILL === '1';
const VIDEO = process.env.SHOT_VIDEO !== '0';
const SECONDS = Number(process.env.SHOT_SECONDS ?? 30.5);
const AUDIO = process.env.SHOT_AUDIO !== '0';
const BOSS_AT = (process.env.SHOT_BOSS_AT ?? '0,0').split(',').map(Number);
const BEATS = (process.env.SHOT_BEATS ?? '1.2,3.6,8.5,13.5,18.2,20.4,23.8').split(',').map(Number);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The terrace's arrival and the platform's centre (instance-local). */
const ARRIVAL = { x: 128.25, z: 112.25 };
const BOSS = { x: 188, z: 172 };
/** The two lines' beats and clips (final_death_core.ts DEATH_VOICE). */
const VOICE = [
  {
    at: 5.4,
    clip: 'public/audio/voice/heart_masterless_strength/yell__we_sealed_the_mountain_for_you_and_you_have_broken_us.mp3',
  },
  {
    at: 16.1,
    clip: 'public/audio/voice/heart_masterless_strength/yell__now_nothing_guards_the_door_they_are_already_coming.mp3',
  },
];

const browser = await puppeteer.launch({
  executablePath: BROWSER_PATH,
  headless: 'new',
  args: [
    `--window-size=${W},${H}`,
    '--use-angle=d3d11',
    '--ignore-gpu-blocklist',
    '--autoplay-policy=no-user-gesture-required',
  ],
  defaultViewport: { width: W, height: H },
  protocolTimeout: 240000,
});
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR:', e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' || /THREE\.|shader|WebGL/i.test(m.text()))
      console.log('CONSOLE:', m.type(), m.text().slice(0, 400));
  });
  // The game's own sound: every WebAudio graph that reaches a speaker is
  // teed into a recorder stream (the page's SFX; the voices are HTMLAudio and
  // are laid in from their clips below).
  await page.evaluateOnNewDocument(() => {
    const streams = new Set();
    window.__recStreams = streams;
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (dest, ...rest) {
      const out = connect.call(this, dest, ...rest);
      try {
        if (dest instanceof AudioDestinationNode) {
          const ctx = dest.context;
          if (!ctx.__rec) {
            ctx.__rec = ctx.createMediaStreamDestination();
            streams.add(ctx.__rec.stream);
          }
          connect.call(this, ctx.__rec);
        }
      } catch {
        /* a node that cannot tee keeps its own route */
      }
      return out;
    };
    window.__startRec = () => {
      window.__recs = [];
      for (const st of streams) {
        const r = new MediaRecorder(st, { mimeType: 'audio/webm;codecs=opus' });
        const chunks = [];
        r.ondataavailable = (e) => chunks.push(e.data);
        r.start(250);
        window.__recs.push({ r, chunks });
      }
      return Date.now() / 1000;
    };
    window.__stopRec = async () => {
      const out = [];
      for (const { r, chunks } of window.__recs ?? []) {
        await new Promise((res) => {
          r.onstop = res;
          r.stop();
        });
        const buf = await new Blob(chunks, { type: 'audio/webm' }).arrayBuffer();
        let bin = '';
        const bytes = new Uint8Array(buf);
        for (let i = 0; i < bytes.length; i += 0x8000)
          bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
        out.push(btoa(bin));
      }
      return out;
    };
  });
  await page.evaluateOnNewDocument((preset) => {
    try {
      localStorage.setItem('woc_settings', JSON.stringify({ graphicsPreset: preset }));
    } catch {
      /* ignore */
    }
  }, PRESET);
  await page.goto(URL, { waitUntil: 'networkidle0', timeout: 180000 });
  const booted = await enterOfflineGame(page, {
    charClass: 'warrior',
    charName: 'Deathwitness',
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
  // The viewer and a few raiders on the Anvil, a little in front of the boss.
  await page.evaluate(
    ([ox, oz, ax, az, bx, bz]) => {
      const w = window.__game.world;
      const p = w.player;
      const x = ax + (bx - ax) * 0.62;
      const z = az + (bz - az) * 0.62;
      const g = w.ctx.groundPos(ox + x, oz + z);
      p.pos = { ...g };
      p.prevPos = { ...g };
      p.facing = Math.atan2(bx - x, bz - z);
      p.prevFacing = p.facing;
      w.ctx.rebucket(p);
      ['paladin', 'mage', 'priest', 'rogue', 'hunter'].forEach((c, i) => {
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
      const input = window.__game.input;
      input.camYaw = p.facing + Math.PI;
      input.camPitch = 0.32;
      input.camDist = 14;
    },
    [O.x, O.z, ARRIVAL.x, ARRIVAL.z, BOSS.x, BOSS.z],
  );
  await sleep(1500);
  await page.waitForFunction(
    () => !document.querySelector('#loading-screen')?.classList.contains('visible'),
    { timeout: 240000, polling: 500 },
  );
  await sleep(Number(process.env.SHOT_SETTLE ?? 16000));
  fs.mkdirSync(OUT, { recursive: true });
  // The screencast: every frame Chrome paints, stamped.
  const cdp = await page.createCDPSession();
  // The screencast films the window, not the emulated viewport: size the
  // window to the frame first (else a headless 800x600 window crops it).
  try {
    const { windowId } = await cdp.send('Browser.getWindowForTarget');
    await cdp.send('Browser.setWindowBounds', { windowId, bounds: { width: W, height: H } });
  } catch {
    /* not every host exposes the window */
  }
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: W,
    height: H,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await sleep(1500);
  const frames = [];
  const frameDir = path.join(OUT, 'frames');
  fs.mkdirSync(frameDir, { recursive: true });
  let t0 = 0;
  cdp.on('Page.screencastFrame', async (ev) => {
    const t = ev.metadata.timestamp - t0;
    if (t0 > 0 && t >= 0 && t <= SECONDS) {
      const file = path.join(frameDir, `f_${String(frames.length).padStart(4, '0')}.jpg`);
      fs.writeFileSync(file, Buffer.from(ev.data, 'base64'));
      frames.push({ file, t });
    }
    await cdp.send('Page.screencastFrameAck', { sessionId: ev.sessionId }).catch(() => {});
  });
  if (VIDEO)
    await cdp.send('Page.startScreencast', {
      format: 'jpeg',
      quality: 88,
      maxWidth: W,
      maxHeight: H,
      everyNthFrame: 1,
    });
  if (KILL) await chat('/dev heart final pull', 3000);
  // The exit the real kill opens (a dev instance may never spawn it): set
  // down by hand so the capture proves the scene keeps it out of frame.
  await page.evaluate(
    async ([bx, bz]) => {
      const w = window.__game.world;
      const c = w.ctx;
      if ([...w.entities.values()].some((e) => e.templateId === 'dungeon_exit')) return;
      const m = await import('/src/sim/entity.ts');
      const p = w.player;
      const boss = [...w.entities.values()].find(
        (e) => e.templateId === 'heart_masterless_strength',
      );
      const o = boss ? { x: boss.pos.x - bx, z: boss.pos.z - bz } : { x: p.pos.x, z: p.pos.z };
      const e = m.createGroundObject(
        c.nextId++,
        '',
        'Exit',
        c.groundPos(o.x + bx + 20, o.z + bz + 20),
      );
      e.templateId = 'dungeon_exit';
      e.dungeonId = 'smith_heart';
      e.objectItemId = null;
      e.lootable = true;
      c.addEntity(e);
    },
    [BOSS.x, BOSS.z],
  );
  if (BOSS_AT[0] !== 0 || BOSS_AT[1] !== 0) {
    // Somewhere else on the Anvil: the boss (and the viewer beside it) moved
    // off the centre before the kill.
    await page.evaluate(([dx, dz]) => {
      const w = window.__game.world;
      const boss = [...w.entities.values()].find(
        (e) => e.templateId === 'heart_masterless_strength',
      );
      if (!boss) return;
      const g = w.ctx.groundPos(boss.pos.x + dx, boss.pos.z + dz);
      boss.pos = { ...g };
      boss.prevPos = { ...g };
      w.ctx.rebucket(boss);
      // The viewer fought beside it: it stands the same way off the body.
      const p = w.player;
      const q = w.ctx.groundPos(p.pos.x + dx, p.pos.z + dz);
      p.pos = { ...q };
      p.prevPos = { ...q };
      w.ctx.rebucket(p);
    }, BOSS_AT);
    await sleep(1500);
  }
  // Every UI celebration cue during the take, logged with its caller (the
  // dev server's own module instance, so the app's calls are the ones seen).
  page.on('console', (m) => {
    if (m.text().startsWith('CUE ')) console.log(m.text());
  });
  await page.evaluate(async () => {
    const mod = await import('/src/game/audio.ts');
    const proto = Object.getPrototypeOf(mod.audio);
    const t0 = performance.now();
    for (const name of ['achievement', 'cosmeticUnlock', 'levelUp', 'play', 'playFeedback']) {
      const orig = proto[name];
      proto[name] = function (...args) {
        const at = ((performance.now() - t0) / 1000).toFixed(2);
        const stack = (new Error().stack ?? '')
          .split(String.fromCharCode(10))
          .slice(2, 6)
          .join(' | ');
        console.log(`CUE ${name}(${String(args[0] ?? '')}) +${at}s ${stack}`);
        return orig.apply(this, args);
      };
    }
  });
  let recAt = 0;
  if (AUDIO) recAt = await page.evaluate(() => window.__startRec());
  t0 = Date.now() / 1000;
  await chat(KILL ? '/dev heart kill final' : '/dev heart cinematic', 0);
  // The stills on their beats.
  for (const at of BEATS) {
    const wait = t0 * 1000 + at * 1000 - Date.now();
    if (wait > 0) await sleep(wait);
    const file = path.join(OUT, `beat_${at.toFixed(1)}s.png`);
    fs.writeFileSync(file, await page.screenshot({ type: 'png' }));
    console.log('STILL', file);
  }
  const rest = t0 * 1000 + SECONDS * 1000 - Date.now();
  if (rest > 0) await sleep(rest);
  if (VIDEO) await cdp.send('Page.stopScreencast');
  // The chase camera the scene handed back to: how far from the husk.
  const back = await page.evaluate(() => {
    const g = window.__game;
    const cam = g.renderer.camera.position;
    const boss = [...g.world.entities.values()].find(
      (e) => e.templateId === 'heart_masterless_strength',
    );
    const p = g.world.player;
    return boss
      ? {
          camToHusk: Math.hypot(cam.x - boss.pos.x, cam.z - boss.pos.z),
          viewerToHusk: Math.hypot(p.pos.x - boss.pos.x, p.pos.z - boss.pos.z),
          camHeight: cam.y - boss.pos.y,
        }
      : null;
  });
  console.log('RETURNCAM', JSON.stringify(back));
  const recs = AUDIO ? await page.evaluate(() => window.__stopRec()) : [];
  const recFiles = recs
    .map((b64, i) => {
      const f = path.join(OUT, `game_audio_${i}.webm`);
      fs.writeFileSync(f, Buffer.from(b64, 'base64'));
      return f;
    })
    .filter((f) => fs.statSync(f).size > 2000);
  console.log('AUDIO', recFiles.length, 'streams');
  console.log('frames', frames.length);
  if (VIDEO && frames.length > 1) {
    try {
      const require = createRequire(import.meta.url);
      const ffmpeg = require('ffmpeg-static');
      const list = path.join(OUT, 'frames.txt');
      const lines = [];
      for (let i = 0; i < frames.length; i++) {
        const d = i + 1 < frames.length ? frames[i + 1].t - frames[i].t : 0.05;
        lines.push(`file '${path.resolve(frames[i].file).replace(/\\/g, '/')}'`, `duration ${d}`);
      }
      lines.push(`file '${path.resolve(frames[frames.length - 1].file).replace(/\\/g, '/')}'`);
      fs.writeFileSync(list, lines.join('\n'));
      const lead = frames[0].t;
      const voice = VOICE.flatMap((v) => ['-i', v.clip]);
      const delays = VOICE.map(
        (v, i) => `[${i + 1}:a]adelay=${Math.round((v.at - lead) * 1000)}:all=1[a${i}]`,
      );
      // The recorded game audio: sample tau of a recording is wall time
      // recAt + tau, video time recAt + tau - t0 - lead.
      const skip = Math.max(0, t0 + lead - recAt);
      const games = recFiles.map(
        (_, i) =>
          `[${VOICE.length + 1 + i}:a]atrim=start=${skip.toFixed(3)},asetpts=PTS-STARTPTS[g${i}]`,
      );
      const inputs = [...VOICE.map((_, i) => `[a${i}]`), ...recFiles.map((_, i) => `[g${i}]`)];
      const mix = `${[...delays, ...games].join(';')};${inputs.join('')}amix=inputs=${inputs.length}:normalize=0[aout]`;
      voice.push(...recFiles.flatMap((f) => ['-i', f]));
      execFileSync(ffmpeg, [
        '-y',
        '-f',
        'concat',
        '-safe',
        '0',
        '-i',
        list,
        ...voice,
        '-filter_complex',
        mix,
        '-map',
        '0:v',
        '-map',
        '[aout]',
        '-vf',
        'fps=30,format=yuv420p',
        '-c:v',
        'libx264',
        '-crf',
        '20',
        '-c:a',
        'aac',
        '-b:a',
        '160k',
        path.join(OUT, 'cinematica_muerte.mp4'),
      ]);
      console.log('VIDEO', path.join(OUT, 'cinematica_muerte.mp4'));
      // A contact sheet: one frame every two seconds, four across.
      execFileSync(ffmpeg, [
        '-y',
        '-i',
        path.join(OUT, 'cinematica_muerte.mp4'),
        '-vf',
        'fps=0.5,scale=480:-1,tile=4x4:padding=4:color=black',
        '-frames:v',
        '1',
        '-update',
        '1',
        path.join(OUT, 'contact_sheet.jpg'),
      ]);
      console.log('SHEET', path.join(OUT, 'contact_sheet.jpg'));
    } catch (e) {
      console.log('no video:', e.message);
    }
  }
} finally {
  await browser.close();
}
