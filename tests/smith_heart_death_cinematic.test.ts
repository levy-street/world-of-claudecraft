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
import { cinematicHidesEntity } from '../src/render/cinematic_cast_core';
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
  heartAltarSpots,
  heartBackdrop,
  heartBreachAvoid,
  heartLookalikes,
} from '../src/render/smith_heart_fx/final_death_backdrop_core';
import {
  breachClear,
  DEATH_BARS_IN,
  DEATH_CAMERA_AIR,
  DEATH_RETURN_SIDE,
  DEATH_SHOTS,
  type DeathCameraInput,
  type DeathCameraShot,
  deathBars,
  deathBlend,
  deathCamera,
  deathFade,
  deathReturnYaw,
  deathShotAt,
  deathSubtitle,
  rootMargin,
} from '../src/render/smith_heart_fx/final_death_camera_core';
import {
  deathCinematicStarts,
  viewerInHeart,
} from '../src/render/smith_heart_fx/final_death_cinematic';
import {
  DEATH_CROWN_LAND,
  DEATH_EMBER,
  DEATH_END,
  DEATH_FACE,
  DEATH_FADE,
  DEATH_LAUNCH,
  DEATH_RETURN,
  DEATH_RISE,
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
    expect(order).toEqual([
      'fall',
      'veins',
      'face',
      'cooling',
      'heart',
      'call',
      'ray',
      'ember',
      'rise',
    ]);
    for (let i = 1; i < DEATH_SHOTS.length; i++)
      expect(DEATH_SHOTS[i].at).toBeGreaterThan(DEATH_SHOTS[i - 1].at);
    expect(deathShotAt(DEATH_FACE + 0.1).shot).toBe('face');
    expect(deathShotAt(DEATH_TEAR).shot).toBe('heart');
    expect(deathShotAt(DEATH_LAUNCH).shot).toBe('call');
    expect(deathShotAt(DEATH_RETURN + 0.1).shot).toBe('ray');
    expect(deathShotAt(DEATH_EMBER.on).shot).toBe('ember');
    expect(deathShotAt(DEATH_CROWN_LAND).shot).toBe('rise');
  });

  it('frames what each beat shows', () => {
    const c = (t: number) => deathCamera(input(t));
    // The face: a medium close-up from a breath under the eyes, the crown
    // above them in frame (aimed over the eyes), on a long lens.
    const face = c(DEATH_FACE + 2);
    const eyes = input(0).head;
    expect(dist(face, eyes)).toBeLessThan(14 * 1.4);
    expect(face.py).toBeLessThan(eyes.y);
    expect(face.ty).toBeGreaterThan((eyes.y + input(0).chest.y) / 2);
    expect(face.fov).toBeLessThanOrEqual(36);
    // The veins: high over the Anvil, looking down at the body.
    const veins = c(3.5);
    expect(veins.py - input(0).foot.y).toBeGreaterThan(35);
    expect(Math.hypot(veins.tx - 100, veins.tz - 200)).toBeLessThan(6);
    // The call: tilting up after the crystal on a tightening lens.
    const call0 = c(DEATH_LAUNCH);
    const call1 = c(DEATH_LAUNCH + 1.2);
    expect(call1.ty).toBeGreaterThan(call0.ty);
    expect(call1.fov).toBeLessThan(call0.fov);
    // The ember: close on the hollow chest, on a long lens.
    const em = c(DEATH_EMBER.on + 0.5);
    expect(Math.hypot(em.tx - 100, em.tz - 200)).toBeLessThan(0.01);
    expect(em.ty).toBeGreaterThan(18);
    expect(dist(em, input(0).chest)).toBeLessThan(14 * 1.4);
    // The rise: pulled back and climbing, clearly moving, through the fade.
    const r0 = c(DEATH_RISE + 0.1);
    const r1 = c(DEATH_FADE.cut - 0.05);
    expect(r1.py - r0.py).toBeGreaterThan(14);
    expect(dist(r1, input(0).foot)).toBeGreaterThan(dist(r0, input(0).foot) + 14);
  });

  describe('the storyboard in the room (the body at the Anvil, its drawn size)', () => {
    // The live points as the room gives them (final_fx.ts frameCinematic):
    // the body knelt at the Anvil, its Head and Chest sockets, the breach
    // north of the crystal's hover, the exit 20 yd NE of the centre.
    const S = 21.6;
    const foot = { x: 0, y: 0, z: 0 };
    const facing = -2.356;
    const head = { x: -2.3, y: 10.7, z: -3.7 };
    const chest = { x: -2.3, y: 7.0, z: -3.7 };
    const crystalAt = (t: number) => {
      if (t < DEATH_TEAR) return { ...chest };
      // Torn out and lifted over the head (deathCrystalPoint's hover).
      if (t < DEATH_LAUNCH)
        return {
          x: -2.3,
          y: chest.y + (15.7 - chest.y) * Math.min(1, (t - DEATH_TEAR) / 0.8),
          z: -3.7,
        };
      const k = Math.min(1, (t - DEATH_LAUNCH) / 1.5);
      return { x: -2.3, y: 15.7 + 300 * k, z: -3.7 + 240 * k };
    };
    const room = (t: number, calm = false): DeathCameraInput => ({
      t,
      foot,
      facing,
      head,
      chest,
      height: S,
      rent: { x: -2.1, y: 137.6, z: 93.9 },
      crystal: crystalAt(t),
      center: { x: 0, y: 0, z: 0 },
      viewer: { x: -33, y: 0, z: -33 },
      portal: { x: 20, y: 0, z: 20 },
      // The room as final_fx.ts hands it (the room's centre at the origin).
      backdrop: heartBackdrop(-HEART_ROOM.x, -HEART_ROOM.z, 0, []),
      avoid: heartLookalikes(-HEART_ROOM.x, -HEART_ROOM.z, 0, []),
      breachAvoid: heartBreachAvoid(-HEART_ROOM.x, -HEART_ROOM.z, 0, []),
      altars: heartAltarSpots(-HEART_ROOM.x, -HEART_ROOM.z, 0, []),
      calm,
    });
    /** Where `p` lands in the letterboxed 16:9 frame (|x| <= 1 and
     *  |y| <= the bars' share is on screen; null when behind the lens). */
    const project = (s: DeathCameraShot, p: { x: number; y: number; z: number }) => {
      const f = new THREE.Vector3(s.tx - s.px, s.ty - s.py, s.tz - s.pz).normalize();
      const r = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize();
      const u = new THREE.Vector3().crossVectors(r, f);
      const d = new THREE.Vector3(p.x - s.px, p.y - s.py, p.z - s.pz);
      const z = d.dot(f);
      if (z <= 0) return null;
      const th = Math.tan(((s.fov / 2) * Math.PI) / 180);
      return { x: d.dot(r) / z / (th * (16 / 9)), y: d.dot(u) / z / th };
    };
    /** The letterbox's bars cover 12% of the height top and bottom. */
    const BAR = 0.76;
    const inFrame = (s: DeathCameraShot, p: { x: number; y: number; z: number }) => {
      const q = project(s, p);
      return !!q && Math.abs(q.x) <= 1 && Math.abs(q.y) <= BAR;
    };
    // The crown: the halo of crystals over the kneeling head, to its top.
    const crown = { x: head.x, y: head.y + 0.25 * S, z: head.z };
    const times = (from: number, to: number) => {
      const out: number[] = [];
      for (let t = from; t < to; t += 0.1) out.push(t);
      return out;
    };
    const span = (shot: string) => {
      const i = DEATH_SHOTS.findIndex((x) => x.shot === shot);
      const next = DEATH_SHOTS[i + 1]?.at ?? DEATH_FADE.black;
      return [DEATH_SHOTS[i].at + 0.05, next - 0.05] as const;
    };

    it('keeps the whole kneeling body, crown to knees, in every wide shot', () => {
      // The fall (a low hero angle: crown to knee, from the knee's strike;
      // before it the body stands), the veins, the cooling, the heart's
      // opening framing, the last ray, the rise: crown to feet.
      const knee = { x: 0, y: 0.15 * S, z: 0 };
      for (const t of times(0.7, span('fall')[1])) {
        const s = deathCamera(room(t));
        expect(inFrame(s, crown), `crown at ${t.toFixed(1)}`).toBe(true);
        expect(inFrame(s, knee), `knee at ${t.toFixed(1)}`).toBe(true);
      }
      const wide: [number, number][] = [
        [...span('veins')],
        [...span('cooling')],
        [span('heart')[0], 17.0],
        [...span('ray')],
        // The rise from where it has pulled back off the shoulder.
        [DEATH_RISE + 1.2, DEATH_FADE.black],
      ];
      for (const [a, b] of wide)
        for (const t of times(a, b)) {
          const s = deathCamera(room(t));
          expect(inFrame(s, crown), `crown at ${t.toFixed(1)}`).toBe(true);
          expect(inFrame(s, foot), `feet at ${t.toFixed(1)}`).toBe(true);
        }
    });

    it('keeps the standing crown in frame as the fall opens', () => {
      const standing = { x: 0, y: S, z: 0 };
      for (const t of times(0.6, 0.7)) expect(inFrame(deathCamera(room(t)), standing)).toBe(true);
      for (const t of [0.05, 0.2, 0.4])
        expect(inFrame(deathCamera(room(t)), standing), `crown at ${t}`).toBe(true);
    });

    it('holds the face with its crown and its chest gem through the close-up', () => {
      for (const t of times(...span('face'))) {
        const s = deathCamera(room(t));
        expect(inFrame(s, crown), `crown at ${t.toFixed(1)}`).toBe(true);
        expect(inFrame(s, head), `eyes at ${t.toFixed(1)}`).toBe(true);
        expect(inFrame(s, chest), `gem at ${t.toFixed(1)}`).toBe(true);
      }
    });

    it('frames the torn crystal over the husk, then the breach, then the flight', () => {
      for (const t of times(span('heart')[0], 17.0))
        expect(inFrame(deathCamera(room(t)), crystalAt(t))).toBe(true);
      // The far framing: the husk and the cracking vault in one frame.
      const far = deathCamera(room(18.8));
      expect(inFrame(far, crown)).toBe(true);
      expect(inFrame(far, { x: -2.1, y: 110, z: 80 })).toBe(true);
      // The call: the husk at the foot of the frame as the crystal goes.
      for (const t of times(...span('call'))) {
        const s = deathCamera(room(t));
        expect(inFrame(s, crown), `husk at ${t.toFixed(1)}`).toBe(true);
      }
    });

    it('never frames a doorway look-alike where the camera can help it, and the renderer hides the exit throughout', () => {
      // The exit (the boss's and the room's funnel), the way back, the bridge
      // gate, the lava fall: out of the frame's sides in the ray (the ember's
      // near-front view has them behind the husk's own body). The breach shots look across the room at the vault from its far
      // side, and the exit stands a few strides off the husk on that line:
      // no framing that keeps the husk and the breach can leave it out.
      const doors = [
        { x: 20, y: 0, z: 20 },
        ...heartLookalikes(-HEART_ROOM.x, -HEART_ROOM.z, 0, []),
      ];
      const sideways = (s: DeathCameraShot, p: { x: number; z: number }) => {
        const look = Math.atan2(s.tx - s.px, s.tz - s.pz);
        const off = Math.abs(
          ((((Math.atan2(p.x - s.px, p.z - s.pz) - look) % (2 * Math.PI)) + 3 * Math.PI) %
            (2 * Math.PI)) -
            Math.PI,
        );
        const half = Math.atan(Math.tan(((s.fov / 2) * Math.PI) / 180) * (16 / 9));
        return off - half;
      };
      for (const shot of ['ray'])
        for (const t of times(...span(shot))) {
          const s = { ...deathCamera(room(t)) };
          for (const p of doors)
            expect(sideways(s, p), `${shot} frames a door at ${t.toFixed(1)}`).toBeGreaterThan(0);
        }
      // Where no framing can leave it out (the breach shots, the wide over the
      // whole platform),
      // the exit is never drawn while the scene plays: the entity is hidden
      // and the room keeps its funnel, its beam and its way back shut
      // (tests/cinematic_cast.test.ts).
      expect(cinematicHidesEntity({ kind: 'object', templateId: 'dungeon_exit' })).toBe(true);
    });

    it('ends on a held, level, grand wide: the husk central, the far altars in frame', () => {
      const end = { ...deathCamera(room(DEATH_FADE.out)) };
      const hold = { ...deathCamera(room(DEATH_FADE.out - 1.4)) };
      // Held: barely moving over its last second and a half before the fade.
      expect(Math.hypot(end.px - hold.px, end.py - hold.py, end.pz - hold.pz)).toBeLessThan(3);
      // A level horizon: the aim is pitched down, never rolled (the camera's
      // up is the world's), and not steeply (no top-down floor pattern).
      const pitch = Math.atan2(end.py - end.ty, Math.hypot(end.tx - end.px, end.tz - end.pz));
      expect(pitch).toBeGreaterThan(0.2);
      expect(pitch).toBeLessThan(0.75);
      // The husk on the frame's middle third, whole.
      const q = project(end, foot);
      expect(Math.abs(q?.x ?? 9)).toBeLessThan(0.34);
      expect(inFrame(end, crown)).toBe(true);
      // The altars round the platform: at least three legible in the frame.
      const altars = [
        { x: 54, y: 4, z: 0 },
        { x: -54, y: 4, z: 0 },
        { x: 0, y: 4, z: 54 },
        { x: 0, y: 4, z: -54 },
      ];
      expect(altars.filter((a) => inFrame(end, a)).length).toBeGreaterThanOrEqual(3);
    });

    it('keeps the ending on its subject: the ray on the husk, the ember centred', () => {
      for (const t of times(...span('ray'))) {
        const s = deathCamera(room(t));
        expect(inFrame(s, crown), `crown at ${t.toFixed(1)}`).toBe(true);
        expect(inFrame(s, foot), `feet at ${t.toFixed(1)}`).toBe(true);
      }
      for (const t of times(...span('ember'))) {
        const s = deathCamera(room(t));
        const q = project(s, chest);
        expect(q).not.toBeNull();
        // The hollow chest on the frame's middle line, the lower face over it.
        expect(Math.abs(q?.x ?? 9)).toBeLessThan(0.05);
        expect(Math.abs(q?.y ?? 9)).toBeLessThan(0.5);
        expect(inFrame(s, head), `face at ${t.toFixed(1)}`).toBe(true);
      }
    });

    it('swings the breach shots and the ray clear of every Heart root', () => {
      const roots = heartBackdrop(0, 0, 0, []);
      const at = (dx: number, dz: number): DeathCameraInput => ({
        ...room(18.8),
        foot: { x: dx, y: 0, z: dz },
        head: { x: dx - 2.3, y: 10.7, z: dz - 3.7 },
        chest: { x: dx - 2.3, y: 7, z: dz - 3.7 },
        rent: { x: dx - 2.1, y: 137.6, z: dz + 93.9 },
        center: { x: HEART_ROOM.x, y: 0, z: HEART_ROOM.z },
        backdrop: roots,
        avoid: heartLookalikes(0, 0, 0, []),
        breachAvoid: heat,
        altars: heartAltarSpots(0, 0, 0, []),
      });
      const heat = heartBreachAvoid(0, 0, 0, []);
      // The body wherever it fell on the Anvil (round the room's centre).
      for (const [ox, oz] of [
        [0, 0],
        [20, 10],
        [-25, 15],
        [10, -30],
        [-20, -20],
        [24, -16],
      ]) {
        const c = at(HEART_ROOM.x + ox, HEART_ROOM.z + oz);
        for (const t of [18.8, 19.5, 20.4, DEATH_RETURN + 0.05]) {
          const s = deathCamera({ ...c, t });
          const look = Math.atan2(s.tx - s.px, s.tz - s.pz);
          const half = Math.atan(Math.tan(((s.fov / 2) * Math.PI) / 180) * (16 / 9));
          const m = rootMargin(s.px, s.pz, c.foot, roots, S, half, look);
          // The ray may spend most of its margin for a clean ground behind
          // the husk (ice or plain rock); the silhouettes never touch.
          expect(m, `root beside the husk at ${ox},${oz} t ${t}`).toBeGreaterThanOrEqual(
            t >= DEATH_RETURN ? -0.07 : 0,
          );
          // The ray's ground is ice or plain rock: never the lava fall
          // filling it (where the roots leave no other side, its very edge
          // may stand at the frame's side).
          if (t >= DEATH_RETURN) {
            const p = heat[1];
            const off = Math.abs(
              ((((Math.atan2(p.x - s.px, p.z - s.pz) - look) % (2 * Math.PI)) + 3 * Math.PI) %
                (2 * Math.PI)) -
                Math.PI,
            );
            expect(off - half, `lava fall behind the ray at ${ox},${oz}`).toBeGreaterThan(-0.15);
          }
          // The low ray never stands in an altar's statue or its ice.
          if (t >= DEATH_RETURN)
            for (const a of c.altars ?? [])
              expect(
                Math.hypot(s.px - a.x, s.pz - a.z),
                `in an altar at ${ox},${oz} t ${t}`,
              ).toBeGreaterThanOrEqual(12);
          // Looking up across the room, never into the heat quarter's lava
          // field and its red glare (the altar and the great fall; a body
          // fallen right by the heat altar keeps it at the very edge).
          if (t > 18.8 && t < DEATH_RETURN)
            for (const p of heat.slice(0, 2)) {
              const off = Math.abs(
                ((((Math.atan2(p.x - s.px, p.z - s.pz) - look) % (2 * Math.PI)) + 3 * Math.PI) %
                  (2 * Math.PI)) -
                  Math.PI,
              );
              expect(off - half, `heat in the call at ${ox},${oz} t ${t}`).toBeGreaterThan(-0.1);
            }
        }
        const br = Math.atan2(c.rent.x - c.foot.x, c.rent.z - c.foot.z);
        expect(Number.isFinite(breachClear(c, br))).toBe(true);
        // The final wide holds the breach's line wherever the body fell:
        // the shaft falls straight away from the lens, a vertical column
        // (any other bearing leans it across the frame), the husk centred.
        const w = deathCamera({ ...c, t: DEATH_FADE.out });
        const wl = Math.atan2(w.tx - w.px, w.tz - w.pz);
        const along = Math.abs(
          ((((wl - br) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI,
        );
        expect(along, `the wide leans its shaft at ${ox},${oz}`).toBeLessThan(0.05);
        expect(Math.hypot(w.tx - c.foot.x, w.tz - c.foot.z)).toBeLessThan(0.5);
      }
    });
    it('never stands inside the body or the rock, and never jumps within a shot', () => {
      let prev: DeathCameraShot | null = null;
      let prevShot = '';
      for (let t = 0.02; t < DEATH_FADE.cut; t += 1 / 60) {
        const s = { ...deathCamera(room(t)) };
        const shot = deathShotAt(t).shot;
        // Clear of the body (its kneeling bulk round its feet and chest).
        const across = Math.hypot(s.px - foot.x, s.pz - foot.z);
        expect(across > 0.5 * S || s.py > 1.2 * S, `inside the body at ${t.toFixed(2)}`).toBe(true);
        // In the chasm's open air.
        expect(Math.hypot(s.px, s.pz)).toBeLessThanOrEqual(DEATH_CAMERA_AIR + 1e-6);
        // A film's moves: within a shot, never more than a stride a frame.
        if (prev && shot === prevShot) {
          const step = Math.hypot(s.px - prev.px, s.py - prev.py, s.pz - prev.pz);
          expect(step, `jump at ${t.toFixed(2)} in ${shot}`).toBeLessThan(1.5);
          const aim = Math.hypot(s.tx - prev.tx, s.ty - prev.ty, s.tz - prev.tz);
          expect(aim, `aim jump at ${t.toFixed(2)} in ${shot}`).toBeLessThan(2.5);
        }
        prev = s;
        prevShot = shot;
      }
    });

    it('glides from the heart into the call with no jump cut', () => {
      const a = { ...deathCamera(room(DEATH_SHOTS[5].at - 0.01)) };
      const b = deathCamera(room(DEATH_SHOTS[5].at + 0.01));
      expect(Math.hypot(a.px - b.px, a.py - b.py, a.pz - b.pz)).toBeLessThan(0.5);
    });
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

  it('brings the bars in, fades to black, cuts under it and fades back in on the chase camera', () => {
    expect(deathBars(-0.1)).toBe(0);
    expect(deathBars(DEATH_BARS_IN / 2)).toBeGreaterThan(0);
    expect(deathBars(DEATH_BARS_IN + 0.1)).toBe(1);
    expect(deathBlend(0.01)).toBe(1);
    // The fade: clear until the rise's last second, black, held through the
    // cut, then up again on the chase camera by the scene's end.
    expect(deathFade(DEATH_FADE.out - 0.01)).toBe(0);
    expect(deathFade((DEATH_FADE.out + DEATH_FADE.black) / 2)).toBeGreaterThan(0.2);
    expect(deathFade(DEATH_FADE.black)).toBe(1);
    expect(deathFade(DEATH_FADE.cut)).toBe(1);
    expect(DEATH_FADE.cut).toBeGreaterThan(DEATH_FADE.black);
    expect(DEATH_FADE.in).toBeGreaterThan(DEATH_FADE.cut);
    expect(deathFade((DEATH_FADE.in + DEATH_END) / 2)).toBeLessThan(0.8);
    expect(deathFade(DEATH_END)).toBe(0);
    expect(DEATH_FADE.black - DEATH_FADE.out).toBeCloseTo(1, 5);
    // The cut happens under full black: the shot and the bars let go there,
    // never a glide from the crane through the husk to the chase camera.
    expect(deathBlend(DEATH_FADE.cut - 0.01)).toBe(1);
    expect(deathBlend(DEATH_FADE.cut)).toBe(0);
    expect(deathBars(DEATH_FADE.cut)).toBe(0);
    expect(deathBlend(DEATH_END)).toBe(0);
  });

  it('turns the chase camera to look past the viewer at the husk as it cuts back', () => {
    const viewer = { x: 10, y: 0, z: 0 };
    const foot = { x: 0, y: 0, z: 0 };
    expect(deathReturnYaw(DEATH_FADE.cut - 0.01, viewer, foot)).toBeNull();
    const yaw = deathReturnYaw(DEATH_FADE.cut + 0.01, viewer, foot) ?? Number.NaN;
    // The chase camera sits back along its yaw from the viewer (the yaw is
    // where it looks; measured in the capture: camera to husk distance):
    // away from the husk.
    const camX = viewer.x - Math.sin(yaw) * 14;
    const camZ = viewer.z - Math.cos(yaw) * 14;
    expect(Math.hypot(camX - foot.x, camZ - foot.z)).toBeGreaterThan(
      Math.hypot(viewer.x - foot.x, viewer.z - foot.z) + 13,
    );
    expect(deathReturnYaw(DEATH_END + 0.1, viewer, foot)).toBeNull();
  });

  it("hands back with the heart's hollow off to the side for a body fallen off the centre", () => {
    // The off-centre take: the viewer by the hollow, the husk out east of it.
    const center = { x: 0, y: 0, z: 0 };
    const viewer = { x: -23, y: 0, z: -23 };
    const foot = { x: 24, y: 0, z: -16 };
    const yaw = deathReturnYaw(DEATH_FADE.cut + 0.01, viewer, foot, center) ?? Number.NaN;
    const off = (a: number, b: number) =>
      Math.abs(((((a - b) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
    // The husk still in the view, off its middle; the hollow further off it
    // than the plain side would have put it.
    const toHusk = Math.atan2(foot.x - viewer.x, foot.z - viewer.z);
    const toHole = Math.atan2(center.x - viewer.x, center.z - viewer.z);
    expect(off(yaw, toHusk)).toBeLessThanOrEqual(0.76);
    expect(off(yaw, toHole)).toBeGreaterThan(off(toHusk + DEATH_RETURN_SIDE, toHole));
    expect(off(yaw, toHole)).toBeGreaterThan(1);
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
        'ray',
        'ember',
        'rise',
      ]);
      expect(r.after.active).toBeGreaterThan(sec(DEATH_END - 1.5));
    }
    expect(runs[1].after.shots).toEqual(runs[0].after.shots);
  });
});
