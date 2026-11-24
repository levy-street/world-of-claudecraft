// The Masterless Strength's death cinematic: the sim's half
// (src/sim/encounters/smith_heart/final_death_rite.ts, its two lines in
// final_voice.ts DEATH_LINE_AT), the camera's pure core
// (src/render/smith_heart_fx/final_death_camera_core.ts), the scripted
// cinematic channel (src/render/scripted_cinematic_core.ts), the viewer's
// gate (final_death_cinematic.ts), the client's hold and skip
// (src/game/cinematic_hold.ts, src/ui/cinematic_overlay.ts), and the scene
// offline (a Sim) and online (the real server snapshot path into a
// ClientWorld) alike:
//   - every difficulty's kill begins the scene: its two lines on their beats,
//     every player in the Heart warded for its length, the ward lifted after;
//   - nothing in the Heart hurts anyone through it (a blow lands nothing),
//     and the ward never outlives the scene or covers a player who left;
//   - `/dev heart cinematic` replays it (and `/dev heart final death`);
//   - the camera's shots in order, framing what each beat shows, held still
//     under reduced motion; the bars and the hand-back; the subtitles;
//   - the channel: one owner, a skip ends the scene for this viewer only;
//   - the hold and the skip: tests/cinematic_hold.test.ts (a DOM suite);
//   - parity: FinalFx over the offline Sim and over the online mirror both
//     play the scene for a viewer in the Heart.

import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../server/db', () => ({
  pool: { query: vi.fn(async () => ({ rows: [] })) },
  saveCharacterState: vi.fn(async () => {}),
  openPlaySession: vi.fn(async () => 1),
  touchCharacterLogin: vi.fn(async () => {}),
  closePlaySession: vi.fn(async () => {}),
  insertChatLogs: vi.fn(async () => {}),
  loadAccountFlair: vi.fn(async () => null),
  walletForAccount: vi.fn(async () => null),
  markAccountQuestComplete: vi.fn(async () => ({ completedQuestIds: [], mechChromaIds: [] })),
  grantAccountMechChroma: vi.fn(async () => ({ completedQuestIds: [], mechChromaIds: [] })),
}));

import { existsSync } from 'node:fs';
import { GameServer } from '../server/game';
import { VOICE_LINES } from '../src/game/voice_manifest.generated';
import { sharedUniforms } from '../src/render/gfx';
import {
  beginScriptedScene,
  claimScriptedCinematic,
  releaseScriptedCinematic,
  resetScriptedCinematicForTest,
  scriptedCinematic,
  scriptedSceneSkipped,
  skipScriptedCinematic,
} from '../src/render/scripted_cinematic_core';
import { clearHeartArrivalLightForTest } from '../src/render/smith_heart/heart_arrival_light_core';
import { clearHeartFinalMemoryForTest } from '../src/render/smith_heart/heart_final_core';
import { FinalFx } from '../src/render/smith_heart_fx';
import {
  DEATH_BARS_IN,
  DEATH_HAND_BACK,
  DEATH_SHOTS,
  type DeathCameraInput,
  deathBars,
  deathBlend,
  deathCamera,
  deathShotAt,
  deathSubtitle,
} from '../src/render/smith_heart_fx/final_death_camera_core';
import {
  deathCinematicStarts,
  viewerInHeart,
} from '../src/render/smith_heart_fx/final_death_cinematic';
import {
  DEATH_END,
  DEATH_FACE,
  DEATH_LAUNCH,
  DEATH_RETURN,
  DEATH_TEAR,
  DEATH_VOICE,
} from '../src/render/smith_heart_fx/final_death_core';
import { HEART_ROOM } from '../src/sim/content/smith_heart_layout';
import {
  DEATH_RITE_SECONDS,
  deathRiteLeft,
} from '../src/sim/encounters/smith_heart/final_death_rite';
import {
  DEATH_LINE_AT,
  FINAL_LINES,
  finalLineKey,
} from '../src/sim/encounters/smith_heart/final_voice';
import type { SimEvent } from '../src/sim/types';
import { yellVoiceKey } from '../src/ui/hud_voice_cues';
import type { IWorld } from '../src/world_api';
import { bareClient } from './helpers/bare_client';
import { finalFight } from './helpers/final_fight';

// biome-ignore lint/suspicious/noExplicitAny: the in-process server idiom (afk_wire.test.ts)
type Any = any;

const sec = (s: number) => Math.round(s * 20);
const P = 'hudChrome.finalBoss.say.';

function said(events: SimEvent[], pid: number): string[] {
  return events
    .filter(
      (e): e is Extract<SimEvent, { type: 'chat' }> =>
        e.type === 'chat' && (e as { pid?: number }).pid === pid,
    )
    .map((e) => e.textKey ?? '')
    .filter((k) => k.startsWith(P))
    .map((k) => k.slice(P.length));
}

afterEach(() => {
  resetScriptedCinematicForTest();
  clearHeartArrivalLightForTest();
  clearHeartFinalMemoryForTest();
  sharedUniforms.uTime.value = 0;
});

describe("the sim's half: the kill, the lines, the ward", () => {
  for (const tier of ['normal', 'heroic', 'mythic'] as const) {
    it(`a ${tier} kill begins the scene: its two lines on their beats, the Heart warded`, () => {
      const f = finalFight(4);
      f.dev(`/dev heart final ${tier}`);
      f.pullIn('heat');
      f.tick(sec(2));
      const pid = f.pids[0];
      f.dev('/dev heart kill final');
      let ev = f.tick(1);
      expect(f.boss().dead).toBe(true);
      expect(deathRiteLeft(f.sim.ctx, f.inst)).toBeGreaterThan(DEATH_RITE_SECONDS - 0.2);
      for (const p of f.players) expect(p.damageImmune, p.name).toBe(true);
      // Nothing said at the kill itself; the first line on its beat, the
      // second on its own.
      expect(said(ev, pid)).toEqual([]);
      ev = f.tick(sec(DEATH_LINE_AT[0].at - 0.2));
      expect(said(ev, pid)).toEqual([]);
      ev = f.tick(sec(0.4));
      expect(said(ev, pid)).toEqual(['death']);
      ev = f.tick(sec(DEATH_LINE_AT[1].at - DEATH_LINE_AT[0].at));
      expect(said(ev, pid)).toEqual(['deathDoor']);
      // The ward holds to the scene's end, then lifts.
      f.tick(sec(DEATH_RITE_SECONDS - DEATH_LINE_AT[1].at - 1));
      for (const p of f.players) expect(p.damageImmune).toBe(true);
      f.tick(sec(1.5));
      expect(deathRiteLeft(f.sim.ctx, f.inst)).toBe(0);
      for (const p of f.players) expect(p.damageImmune).toBe(false);
    });
  }

  it('nothing in the Heart hurts anyone through the scene; a blow after it lands', () => {
    const f = finalFight(3);
    f.pullIn('breath');
    f.tick(sec(3));
    f.dev('/dev heart kill final');
    f.tick(1);
    const hp = f.players.map((p) => p.hp);
    let hits = 0;
    for (let i = 0; i < sec(DEATH_RITE_SECONDS - 1); i++) {
      // A blow from the corpse itself, every second: it lands nothing.
      if (i % 20 === 0)
        f.sim.ctx.dealDamage(f.boss(), f.players[0], 5000, false, 'fire', 'Test', 'hit');
      for (const e of f.tick(1, false))
        if (e.type === 'damage' && f.pids.includes(e.targetId) && e.amount > 0) hits++;
    }
    expect(hits).toBe(0);
    f.players.forEach((p, i) => {
      expect(p.hp, p.name).toBe(hp[i]);
    });
    expect(f.players.every((p) => !p.dead)).toBe(true);
    f.tick(sec(2), false);
    f.sim.ctx.dealDamage(f.boss(), f.players[0], 50, false, 'fire', 'Test', 'hit');
    expect(f.players[0].hp).toBeLessThan(hp[0]);
  });

  it("a player who leaves the Heart loses the ward at once; another system's ward is never taken", () => {
    const f = finalFight(3);
    f.pullIn('heat');
    f.tick(sec(2));
    f.players[2].damageImmune = true;
    f.dev('/dev heart kill final');
    f.tick(2);
    expect(f.players[0].damageImmune).toBe(true);
    // Far out of the Heart (outside its listening radius).
    f.put(f.players[0], HEART_ROOM.x - 200, HEART_ROOM.z - 200);
    f.tick(2);
    expect(f.players[0].damageImmune).toBe(false);
    f.tick(sec(DEATH_RITE_SECONDS));
    // The ward it never set is left alone.
    expect(f.players[2].damageImmune).toBe(true);
  });

  it('`/dev heart cinematic` replays it on the living boss: the cue, the lines, the ward', () => {
    const f = finalFight(2);
    const pid = f.pids[0];
    const hp = f.boss().hp;
    expect(f.dev('/dev heart cinematic')).toBe(true);
    let ev = f.tick(1);
    expect(ev.some((e) => e.type === 'spellfx' && e.ability === 'heart_final_death_replay')).toBe(
      true,
    );
    expect(f.boss().dead).toBe(false);
    expect(f.boss().hp).toBe(hp);
    expect(f.players[0].damageImmune).toBe(true);
    ev = f.tick(sec(17));
    // (The unpulled heart's own arrival lines may ride along.)
    expect(said(ev, pid).filter((m) => m.startsWith('death'))).toEqual(['death', 'deathDoor']);
    // The old verb plays the same.
    f.tick(sec(DEATH_RITE_SECONDS));
    expect(f.dev('/dev heart final death')).toBe(true);
    expect(deathRiteLeft(f.sim.ctx, f.inst)).toBeGreaterThan(DEATH_RITE_SECONDS - 0.2);
  });

  it('over the corpse too', () => {
    const f = finalFight(2);
    f.pullIn('quench');
    f.tick(sec(2));
    f.dev('/dev heart kill final');
    f.tick(sec(DEATH_RITE_SECONDS + 1));
    expect(f.dev('/dev heart cinematic')).toBe(true);
    const ev = f.tick(1);
    expect(ev.some((e) => e.type === 'spellfx' && e.ability === 'heart_final_death_replay')).toBe(
      true,
    );
    expect(f.players[0].damageImmune).toBe(true);
  });
});

describe('the lines and their clips', () => {
  it("the sim's beats are the scene's, and the scene outlasts neither", () => {
    expect(DEATH_LINE_AT.map((l) => [l.at, l.moment])).toEqual(
      DEATH_VOICE.map((v) => [v.at, v.moment]),
    );
    expect(DEATH_RITE_SECONDS).toBeGreaterThanOrEqual(DEATH_END);
    expect(DEATH_RITE_SECONDS).toBeLessThanOrEqual(DEATH_END + 2);
  });

  it("says the owner's two lines, each voiced in the shipped pack", () => {
    expect(FINAL_LINES.death).toBe('We sealed the mountain... for you. And you have broken us.');
    expect(FINAL_LINES.deathDoor).toBe('Now nothing guards the door. They are already coming.');
    for (const v of DEATH_VOICE) {
      const key = yellVoiceKey(FINAL_LINES[v.moment]);
      expect(VOICE_LINES[key], key).toBeDefined();
      expect(existsSync(`public/audio/voice/heart_masterless_strength/${key}.mp3`)).toBe(true);
      expect(finalLineKey(v.moment)).toBe(`${P}${v.moment}`);
    }
  });
});

describe("the camera's shots", () => {
  const input = (t: number, calm = false): DeathCameraInput => ({
    t,
    foot: { x: 100, y: 10, z: 200 },
    facing: Math.PI / 4,
    head: { x: 100, y: 22, z: 200 },
    chest: { x: 100, y: 18, z: 200 },
    height: 14,
    rent: { x: 100, y: 150, z: 296 },
    crystal: {
      x: 100,
      y: 30 + Math.max(0, t - DEATH_LAUNCH) * 100,
      z: 200 + Math.max(0, t - DEATH_LAUNCH) * 80,
    },
    center: { x: 95, y: 10, z: 195 },
    viewer: { x: 70, y: 10, z: 170 },
    portal: { x: 120, y: 10, z: 220 },
    calm,
  });
  const dist = (
    s: { px: number; py: number; pz: number },
    p: { x: number; y: number; z: number },
  ) => Math.hypot(s.px - p.x, s.py - p.y, s.pz - p.z);

  it('cuts through its shots in order, each at its beat', () => {
    const order = DEATH_SHOTS.map((s) => s.shot);
    expect(order).toEqual(['fall', 'veins', 'face', 'cooling', 'heart', 'call', 'return']);
    for (let i = 1; i < DEATH_SHOTS.length; i++)
      expect(DEATH_SHOTS[i].at).toBeGreaterThan(DEATH_SHOTS[i - 1].at);
    expect(deathShotAt(DEATH_FACE + 0.1).shot).toBe('face');
    expect(deathShotAt(DEATH_TEAR).shot).toBe('heart');
    expect(deathShotAt(DEATH_LAUNCH).shot).toBe('call');
    expect(deathShotAt(DEATH_RETURN + 0.1).shot).toBe('return');
  });

  it('frames what each beat shows', () => {
    const c = (t: number) => deathCamera(input(t));
    // The face: close on the eyes (inside one body height), from a little
    // under them, on a long lens.
    const face = c(DEATH_FACE + 2);
    const eyes = input(0).head;
    expect(dist(face, eyes)).toBeLessThan(14);
    expect(face.py).toBeLessThan(eyes.y);
    expect(Math.abs(face.ty - eyes.y)).toBeLessThan(14 * 0.06);
    expect(face.fov).toBeLessThanOrEqual(30);
    // The veins: high over the Anvil, looking down at its centre.
    const veins = c(3.5);
    expect(veins.py - input(0).center.y).toBeGreaterThan(50);
    expect(Math.hypot(veins.tx - 95, veins.tz - 195)).toBeLessThan(6);
    // The call: craning up after the crystal on a tightening lens (it stays
    // big in the frame as it climbs).
    const call0 = c(DEATH_LAUNCH);
    const call1 = c(DEATH_LAUNCH + 1.2);
    expect(call1.ty).toBeGreaterThan(call0.ty);
    expect(call1.py).toBeGreaterThan(call0.py);
    expect(call1.fov).toBeLessThan(call0.fov);
    // The return: behind the viewer, the portal ahead.
    const back = c(DEATH_RETURN + 1);
    const v = input(0).viewer;
    const portal = input(0).portal;
    expect(Math.hypot(back.px - portal.x, back.pz - portal.z)).toBeGreaterThan(
      Math.hypot(v.x - portal.x, v.z - portal.z),
    );
  });

  it('holds every shot still under reduced motion, and moves it otherwise', () => {
    const a = deathCamera(input(DEATH_FACE + 0.2, true));
    const b = deathCamera(input(DEATH_FACE + 5, true));
    expect(b.px).toBeCloseTo(a.px, 5);
    expect(b.pz).toBeCloseTo(a.pz, 5);
    const m0 = deathCamera(input(DEATH_FACE + 0.2));
    const m1 = deathCamera(input(DEATH_FACE + 5));
    expect(Math.abs(m1.px - m0.px) + Math.abs(m1.pz - m0.pz)).toBeGreaterThan(0.5);
  });

  it('brings the bars in at the start and hands the camera back at the end', () => {
    expect(deathBars(-0.1)).toBe(0);
    expect(deathBars(DEATH_BARS_IN / 2)).toBeGreaterThan(0);
    expect(deathBars(DEATH_BARS_IN + 0.1)).toBe(1);
    expect(deathBlend(0.01)).toBe(1);
    expect(deathBlend(DEATH_END - DEATH_HAND_BACK - 0.01)).toBe(1);
    expect(deathBlend(DEATH_END - DEATH_HAND_BACK / 2)).toBeGreaterThan(0);
    expect(deathBlend(DEATH_END - DEATH_HAND_BACK / 2)).toBeLessThan(1);
    expect(deathBlend(DEATH_END)).toBe(0);
    expect(deathBars(DEATH_END)).toBe(0);
  });

  it("subtitles each line for its clip's length on its beat", () => {
    expect(deathSubtitle(DEATH_VOICE[0].at - 0.5).key).toBeNull();
    expect(deathSubtitle(DEATH_VOICE[0].at + 1).key).toBe(`${P}death`);
    expect(deathSubtitle(DEATH_VOICE[0].at + 1).alpha).toBe(1);
    expect(deathSubtitle(DEATH_VOICE[1].at + 1).key).toBe(`${P}deathDoor`);
    expect(deathSubtitle(DEATH_VOICE[1].at + DEATH_VOICE[1].seconds + 0.5).key).toBeNull();
  });

  it('plays only for a viewer in the Heart who saw it start', () => {
    expect(deathCinematicStarts(-1, 0.05, true)).toBe(true);
    expect(deathCinematicStarts(-1, 0.05, false)).toBe(false);
    // A late sight (a body first seen long dead) never starts it.
    expect(deathCinematicStarts(-1, DEATH_END + 1, true)).toBe(false);
    expect(deathCinematicStarts(0.05, 0.1, true)).toBe(false);
    // A replay over the corpse restarts the clock: it starts again.
    expect(deathCinematicStarts(DEATH_END + 40, 0.05, true)).toBe(true);
    expect(viewerInHeart(HEART_ROOM.x + 10, HEART_ROOM.z)).toBe(true);
    expect(viewerInHeart(HEART_ROOM.x + 400, HEART_ROOM.z)).toBe(false);
  });
});

describe('the scripted cinematic channel', () => {
  it('one owner at a time; a skip ends the scene for this viewer only', () => {
    const a = beginScriptedScene();
    const f = claimScriptedCinematic('a', a);
    expect(f?.active).toBe(true);
    // Another owner cannot take the channel while it plays.
    expect(claimScriptedCinematic('b', beginScriptedScene())).toBeNull();
    skipScriptedCinematic(a);
    expect(scriptedSceneSkipped(a)).toBe(true);
    expect(scriptedCinematic().active).toBe(false);
    expect(claimScriptedCinematic('a', a)).toBeNull();
    // A new scene plays again.
    const b = beginScriptedScene();
    expect(claimScriptedCinematic('a', b)?.active).toBe(true);
    releaseScriptedCinematic('a');
    expect(scriptedCinematic().active).toBe(false);
  });
});

describe('the scene offline and online alike', () => {
  /** A FinalFx over `world` (one painter for the whole run, as the
   *  renderer keeps it): `watch` steps it with `tick` each frame and returns
   *  the shots the channel published. */
  function painter(world: IWorld, tick: () => void) {
    const fx = new FinalFx(new THREE.Scene(), () => 0, world);
    const watch = (seconds: number) => {
      const shots: string[] = [];
      let active = 0;
      for (let i = 0; i < Math.round(seconds * 20); i++) {
        tick();
        sharedUniforms.uTime.value += 0.05;
        fx.update(0.05);
        const f = scriptedCinematic();
        if (f.active) {
          active++;
          const s = deathShotAt(f.t).shot;
          if (shots[shots.length - 1] !== s) shots.push(s);
        }
      }
      return { shots, active };
    };
    return { watch, dispose: () => fx.dispose() };
  }

  function offline() {
    const f = finalFight(2);
    f.pullIn('heat');
    f.tick(sec(2));
    // The offline world seen by its first raider (the headless Sim has no
    // local player of its own).
    const pid = f.pids[0];
    const world = new Proxy(f.sim, {
      get: (target, key) =>
        key === 'playerId'
          ? pid
          : key === 'player'
            ? target.ctx.entities.get(pid)
            : Reflect.get(target, key),
    }) as unknown as IWorld;
    return { world, kill: () => f.dev('/dev heart kill final'), tick: () => f.tick(1) };
  }

  function online() {
    const saved = process.env.ALLOW_DEV_COMMANDS;
    process.env.ALLOW_DEV_COMMANDS = '1';
    let server: Any;
    try {
      server = new GameServer();
    } finally {
      if (saved === undefined) delete process.env.ALLOW_DEV_COMMANDS;
      else process.env.ALLOW_DEV_COMMANDS = saved;
    }
    const sim = server.sim;
    const frames: Any[] = [];
    const ws = {
      readyState: 1,
      send: (payload: string) => {
        const m = JSON.parse(payload);
        if (m.t === 'snap') frames.push(m);
      },
    };
    const session = server.join(ws, 1, 1, 'Aleph', 'warrior', null, false, {});
    if ('error' in session) throw new Error(session.error);
    session.blockListLoaded = true;
    const pid = session.pid as number;
    sim.setPlayerLevel(20, pid);
    sim.chat('/dev heart enter', pid);
    sim.chat('/dev heart tp final', pid);
    sim.chat('/dev god', pid);
    sim.chat('/dev heart final pull', pid);
    const client: Any = bareClient(pid);
    const tick = () => {
      server.routeEvents(sim.tick());
      server.broadcastSnapshots();
      for (const m of frames.splice(0)) client.applySnapshot(m);
    };
    for (let i = 0; i < sec(2); i++) tick();
    return { world: client as IWorld, kill: () => sim.chat('/dev heart kill final', pid), tick };
  }

  it('the kill plays the same scene for a viewer in the Heart, offline and online', () => {
    const runs = [offline(), online()].map((h) => {
      resetScriptedCinematicForTest();
      const p = painter(h.world, h.tick);
      const before = p.watch(1);
      h.kill();
      const after = p.watch(DEATH_END + 1);
      p.dispose();
      return { before, after };
    });
    for (const r of runs) {
      expect(r.before.active).toBe(0);
      expect(r.after.shots).toEqual([
        'fall',
        'veins',
        'face',
        'cooling',
        'heart',
        'call',
        'return',
      ]);
      expect(r.after.active).toBeGreaterThan(sec(DEATH_END - 1.5));
    }
    expect(runs[1].after.shots).toEqual(runs[0].after.shots);
  });
});
