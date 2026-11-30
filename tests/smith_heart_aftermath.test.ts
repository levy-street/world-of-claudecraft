// Captain Thessaly's aftermath in the Smith's Heart (src/sim/encounters/
// smith_heart/final_aftermath.ts, docs/design/raid/smith_heart.md section
// 7.7): nobody during the death cinematic, then she walks in over the Heart
// Bridge, kneels by the husk, says her six lines on their beats and stays
// with the raid's hook onward. Only the real fall begins it (never Mythic's
// false death), once a claim, again on a dev replay, offline and online.

import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';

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

import { GameServer } from '../server/game';
import { VOICE_LINES } from '../src/game/voice_manifest.generated';
import {
  SMITH_HEART_AFTERMATH_NPC,
  SMITH_HEART_AFTERMATH_QUEST,
} from '../src/sim/content/smith_heart_aftermath';
import {
  HEART_ARRIVAL,
  HEART_BRIDGE_GATE,
  HEART_EXIT_PORTAL,
  HEART_ROOM,
  HEART_TERRACE,
} from '../src/sim/content/smith_heart_layout';
import { NPCS, QUESTS } from '../src/sim/data';
import { thessalyOf } from '../src/sim/encounters/smith_heart/breath_gale';
import { BREATH_THESSALY_NPC } from '../src/sim/encounters/smith_heart/breath_ids';
import {
  AFTERMATH_ENTER_AT,
  AFTERMATH_HUSK_FOOTPRINT,
  AFTERMATH_LINE_AT,
  AFTERMATH_STAND_OFF,
  AFTERMATH_WALK_SPEED,
  aftermathNpcOf,
  aftermathPath,
  aftermathStage,
} from '../src/sim/encounters/smith_heart/final_aftermath';
import {
  AFTERMATH_LINES,
  AFTERMATH_MOMENTS,
  aftermathLineKey,
} from '../src/sim/encounters/smith_heart/final_aftermath_lines';
import { DEATH_RITE_SECONDS } from '../src/sim/encounters/smith_heart/final_death_rite';
import { SMITH_HEART_VOICE_LINES } from '../src/sim/encounters/smith_heart/voice_lines';
import { acceptQuest, questState } from '../src/sim/quests/quest_commands';
import { npcQuestMarkerKind } from '../src/sim/quests/quest_marker_kind';
import type { Entity, SimEvent } from '../src/sim/types';
import { yellVoiceKey } from '../src/ui/hud_voice_cues';
import { t } from '../src/ui/i18n';
import { bareClient } from './helpers/bare_client';
import { type FinalFight, finalFight } from './helpers/final_fight';

// biome-ignore lint/suspicious/noExplicitAny: the in-process server idiom (afk_wire.test.ts)
type Any = any;

const sec = (s: number) => Math.round(s * 20);
const P = 'hudChrome.heartAftermath.say.';

/** Her lines one player heard, in order (the moments' catalog tails). */
function heard(events: SimEvent[], pid: number, fromId?: number): string[] {
  return events
    .filter(
      (e): e is Extract<SimEvent, { type: 'chat' }> =>
        e.type === 'chat' && (e as { pid?: number }).pid === pid,
    )
    .filter((e) => (e.textKey ?? '').startsWith(P))
    .filter((e) => fromId === undefined || e.entityId === fromId)
    .map((e) => (e.textKey ?? '').slice(P.length));
}

const TAILS = AFTERMATH_MOMENTS.map((m) => aftermathLineKey(m).slice(P.length));

/** The nameplate's fold (render/nameplate_painter.ts questMarker) over an
 *  NPC entity's own quest list: '!' for an available offer, '' for none. */
function bang(
  npc: Pick<Entity, 'questIds' | 'templateId'>,
  state: (q: string) => ReturnType<typeof questState>,
  done: ReadonlySet<string>,
): string {
  for (const q of npc.questIds) {
    const k = npcQuestMarkerKind(QUESTS[q], npc.templateId, state(q), done);
    if (k === 'available' || k === 'repeat') return '!';
  }
  return '';
}

/** Every Captain Thessaly (the Breath's and the husk's) in a claim. */
function thessalys(f: FinalFight): Entity[] {
  return f.inst.npcIds
    .map((id) => f.sim.ctx.entities.get(id) as Entity)
    .filter(
      (e) =>
        e && (e.templateId === BREATH_THESSALY_NPC || e.templateId === SMITH_HEART_AFTERMATH_NPC),
    );
}

/** Try to take her quest from beside her; true when it went into the log. */
function tryAccept(f: FinalFight, her: Entity, pid: number): boolean {
  const me = f.sim.ctx.entities.get(pid) as Entity;
  const at = f.local(her);
  f.put(me, at.x + 1.5, at.z);
  f.tick(1);
  acceptQuest(f.sim.ctx, SMITH_HEART_AFTERMATH_QUEST, pid);
  return questState(f.sim.ctx, SMITH_HEART_AFTERMATH_QUEST, pid) === 'active';
}

/** The whole walk's length, from the terrace to her spot. */
function walkSeconds(f: FinalFight): number {
  const b = f.local(f.boss());
  const pts = aftermathPath(b.x, b.z);
  let len = 0;
  for (let i = 1; i < pts.length; i++)
    len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  return len / AFTERMATH_WALK_SPEED;
}

function killIn(f: FinalFight): void {
  f.pullIn('heat');
  f.tick(sec(2));
  f.dev('/dev heart kill final');
  f.tick(1);
  expect(f.boss().dead).toBe(true);
}

describe('the scene over a real Sim', () => {
  it('waits out the cinematic, walks the bridge, kneels, speaks six lines, stays with the quest', () => {
    const f = finalFight(3);
    const pid = f.pids[0];
    killIn(f);
    const husk = f.local(f.boss());
    // The Breath fight's Thessaly still stands at her post on the Cornice.
    const breathOne = thessalyOf(f.sim.ctx, f.inst) as Entity;
    expect(breathOne).not.toBeNull();
    // Nobody through the whole cinematic.
    let ev: SimEvent[] = [];
    for (let i = 0; i < sec(AFTERMATH_ENTER_AT) - 2; i++) {
      ev.push(...f.tick(1));
      expect(aftermathNpcOf(f.sim.ctx, f.inst), `tick ${i}`).toBeNull();
    }
    expect(heard(ev, pid)).toEqual([]);
    ev = f.tick(3);
    const her = aftermathNpcOf(f.sim.ctx, f.inst) as Entity;
    expect(her).not.toBeNull();
    expect(her.templateId).toBe(SMITH_HEART_AFTERMATH_NPC);
    expect(her.kind).toBe('npc');
    expect(her.name).toBe('Captain Thessaly');
    // One Thessaly in the claim from now on: the Breath's left as she came.
    expect(thessalyOf(f.sim.ctx, f.inst)).toBeNull();
    expect(f.sim.ctx.entities.has(breathOne.id)).toBe(false);
    expect(thessalys(f)).toEqual([her]);
    // Her sword and shield on her back (the Z-key sheathe's bit).
    expect(her.weaponStowed).toBe(true);
    // Her quest is held: no '!', and no accept, until her last line.
    expect(her.questsHeld).toBe(true);
    expect(her.questIds).toEqual([]);
    // She comes in where the raid did: the terrace, at the portal's landing.
    const start = f.local(her);
    expect(Math.hypot(start.x - HEART_TERRACE.x, start.z - HEART_TERRACE.z)).toBeLessThan(
      HEART_TERRACE.r,
    );
    expect(Math.hypot(start.x - HEART_ARRIVAL.x, start.z - HEART_ARRIVAL.z)).toBeLessThan(1);
    // The walk: over the bridge's gate line, never near the exit portal.
    let crossedGate = false;
    let nearestExit = Number.POSITIVE_INFINITY;
    let speaking = false;
    for (let i = 0; i < sec(walkSeconds(f) + 2); i++) {
      ev.push(...f.tick(1));
      const at = f.local(her);
      if (Math.hypot(at.x - HEART_BRIDGE_GATE.x, at.z - HEART_BRIDGE_GATE.z) < 1.5) {
        crossedGate = true;
        // On the bridge's deck, between the terrace and the Anvil: never the chasm.
        const floor = f.boss().pos.y;
        expect(her.pos.y - floor).toBeGreaterThan(-0.5);
        expect(her.pos.y - floor).toBeLessThan(HEART_TERRACE.h + 0.5);
      }
      nearestExit = Math.min(
        nearestExit,
        Math.hypot(at.x - HEART_EXIT_PORTAL.x, at.z - HEART_EXIT_PORTAL.z),
      );
      if (aftermathStage(f.inst) === 'speaking') {
        speaking = true;
        break;
      }
    }
    expect(crossedGate).toBe(true);
    expect(nearestExit).toBeGreaterThan(15);
    expect(speaking).toBe(true);
    // By the husk, facing it, kneeling; nothing said yet.
    const at = f.local(her);
    expect(Math.hypot(at.x - husk.x, at.z - husk.z)).toBeCloseTo(AFTERMATH_STAND_OFF, 0);
    expect(Math.abs(Math.atan2(husk.x - at.x, husk.z - at.z) - her.facing)).toBeLessThan(1e-6);
    expect(her.overheadEmoteId).toBe('kneel');
    expect(heard(ev, pid)).toEqual([]);
    const sim = f.sim.ctx;
    const stateOf = (q: string) => questState(sim, q, pid);
    const done = f.sim.meta(pid)?.questsDone ?? new Set<string>();
    // Her lines, each on its beat, in order, from her; her quest held until
    // the sixth: no '!' over her before it.
    let t0 = 0;
    for (const line of AFTERMATH_LINE_AT) {
      ev = f.tick(sec(line.at - t0) - 1);
      expect(heard(ev, pid), `${line.moment} early`).toEqual([]);
      expect(her.questsHeld, line.moment).toBe(true);
      expect(bang(her, stateOf, done), line.moment).toBe('');
      ev = f.tick(1);
      expect(heard(ev, pid, her.id), line.moment).toEqual([
        aftermathLineKey(line.moment).slice(P.length),
      ]);
      expect(her.weaponStowed, line.moment).toBe(true);
      t0 = line.at;
    }
    expect(aftermathStage(f.inst)).toBe('settled');
    // The sixth said: her quest is offered at once.
    expect(her.questsHeld).toBe(false);
    expect(bang(her, stateOf, done)).toBe('!');
    // Every player in the Heart hears them.
    // Once a claim: nothing more, and she stays.
    ev = f.tick(sec(90));
    expect(heard(ev, pid)).toEqual([]);
    expect(aftermathNpcOf(f.sim.ctx, f.inst)).toBe(her);
    expect(f.inst.npcIds.filter((id) => id === her.id)).toHaveLength(1);
    // She offers her quest, and a level-20 raider takes it.
    expect(her.questIds).toEqual([SMITH_HEART_AFTERMATH_QUEST]);
    expect(questState(f.sim.ctx, SMITH_HEART_AFTERMATH_QUEST, pid)).toBe('available');
    expect(her.weaponStowed).toBe(true);
    expect(thessalys(f)).toEqual([her]);
    expect(tryAccept(f, her, pid)).toBe(true);
  });

  it('refuses her quest from beside her while she speaks, and gives it after the sixth line', () => {
    const f = finalFight(2);
    const pid = f.pids[0];
    killIn(f);
    f.tick(sec(AFTERMATH_ENTER_AT + walkSeconds(f) + 1));
    expect(aftermathStage(f.inst)).toBe('speaking');
    const her = aftermathNpcOf(f.sim.ctx, f.inst) as Entity;
    const errors: string[] = [];
    const spy = vi.spyOn(f.sim.ctx, 'error').mockImplementation((_p, text) => {
      errors.push(text);
    });
    // A breath before her sixth line.
    const arrived = f.sim.ctx.time;
    const last = AFTERMATH_LINE_AT[AFTERMATH_LINE_AT.length - 1].at;
    f.tick(sec(last - 2));
    expect(f.sim.ctx.time - arrived).toBeLessThan(last);
    expect(aftermathStage(f.inst)).toBe('speaking');
    expect(tryAccept(f, her, pid)).toBe(false);
    expect(errors).toContain('That quest is not available.');
    spy.mockRestore();
    // The sixth line: she gives it.
    f.tick(sec(4));
    expect(aftermathStage(f.inst)).toBe('settled');
    expect(tryAccept(f, her, pid)).toBe(true);
  });

  it("stops clear of the husk's whole footprint", () => {
    // The footprint was measured off the rendered corpse (final_aftermath.ts
    // AFTERMATH_HUSK_FOOTPRINT): she stands past it on every bearing with a
    // stride to spare, far wider than the body's sim radius.
    expect(AFTERMATH_STAND_OFF).toBeGreaterThanOrEqual(AFTERMATH_HUSK_FOOTPRINT + 1);
    const f = finalFight(2);
    killIn(f);
    f.tick(sec(AFTERMATH_ENTER_AT + walkSeconds(f) + 2));
    const her = aftermathNpcOf(f.sim.ctx, f.inst) as Entity;
    const at = f.local(her);
    const husk = f.local(f.boss());
    expect(Math.hypot(at.x - husk.x, at.z - husk.z)).toBeGreaterThan(
      AFTERMATH_HUSK_FOOTPRINT + 0.9,
    );
    // Still on the Anvil, not back on the bridge.
    expect(Math.hypot(at.x - HEART_ROOM.x, at.z - HEART_ROOM.z)).toBeLessThan(HEART_ROOM.r);
  });

  it('every player in the Heart hears every line, in order', () => {
    const f = finalFight(3);
    killIn(f);
    const ev = f.tick(sec(AFTERMATH_ENTER_AT + walkSeconds(f) + 60));
    for (const pid of f.pids) expect(heard(ev, pid), String(pid)).toEqual(TAILS);
  });

  it('is deterministic: the same seed walks her the same way', () => {
    const trace = () => {
      const f = finalFight(2, 77);
      killIn(f);
      f.tick(sec(AFTERMATH_ENTER_AT + 6));
      const her = aftermathNpcOf(f.sim.ctx, f.inst) as Entity;
      return [her.id, her.pos.x, her.pos.y, her.pos.z, her.facing];
    };
    expect(trace()).toEqual(trace());
  });

  it('a dev replay over the husk sends her out and brings her in again', () => {
    const f = finalFight(2);
    const pid = f.pids[0];
    killIn(f);
    f.tick(sec(AFTERMATH_ENTER_AT + walkSeconds(f) + 60));
    expect(aftermathStage(f.inst)).toBe('settled');
    f.dev('/dev heart cinematic');
    f.tick(1);
    expect(aftermathNpcOf(f.sim.ctx, f.inst)).toBeNull();
    f.tick(sec(AFTERMATH_ENTER_AT) - 4);
    expect(aftermathNpcOf(f.sim.ctx, f.inst)).toBeNull();
    const ev = f.tick(sec(walkSeconds(f) + 60));
    expect(aftermathNpcOf(f.sim.ctx, f.inst)).not.toBeNull();
    expect(heard(ev, pid)).toEqual(TAILS);
  });

  it('a dev replay over the living body brings nobody', () => {
    const f = finalFight(2);
    f.dev('/dev heart cinematic');
    f.tick(sec(AFTERMATH_ENTER_AT + 30));
    expect(f.boss().dead).toBe(false);
    expect(aftermathNpcOf(f.sim.ctx, f.inst)).toBeNull();
  });

  it('a body killed outside its fight still waits out the cinematic, then the scene plays once', () => {
    const f = finalFight(2);
    const pid = f.pids[0];
    // No fight, so no rite: but every client in the Heart still plays the
    // cinematic on the death it sees, so she waits it out all the same.
    f.dev('/dev heart kill final');
    f.tick(1);
    expect(f.boss().dead).toBe(true);
    for (let i = 0; i < sec(AFTERMATH_ENTER_AT) - 3; i++) {
      f.tick(1);
      expect(aftermathNpcOf(f.sim.ctx, f.inst), `tick ${i}`).toBeNull();
    }
    const ev = f.tick(sec(walkSeconds(f) + 60));
    const her = aftermathNpcOf(f.sim.ctx, f.inst) as Entity;
    expect(her).not.toBeNull();
    const at = f.local(her);
    const husk = f.local(f.boss());
    expect(Math.hypot(at.x - husk.x, at.z - husk.z)).toBeCloseTo(AFTERMATH_STAND_OFF, 0);
    expect(her.questIds).toEqual([SMITH_HEART_AFTERMATH_QUEST]);
    expect(heard(ev, pid)).toEqual(TAILS);
    // A raid arriving later finds her there; she says nothing again.
    expect(heard(f.tick(sec(120)), pid)).toEqual([]);
    expect(aftermathNpcOf(f.sim.ctx, f.inst)).toBe(her);
  });

  it('gone after her scene, she comes back by the husk silent; a husk that stands up sends her away', () => {
    const f = finalFight(2);
    const pid = f.pids[0];
    killIn(f);
    f.tick(sec(AFTERMATH_ENTER_AT + walkSeconds(f) + 60));
    const first = aftermathNpcOf(f.sim.ctx, f.inst) as Entity;
    expect(first).not.toBeNull();
    // Dropped by hand (a GM despawn): back at once, by the husk, saying nothing.
    f.sim.ctx.dropEntity(first.id);
    f.inst.npcIds = f.inst.npcIds.filter((id) => id !== first.id);
    let ev = f.tick(3);
    const again = aftermathNpcOf(f.sim.ctx, f.inst) as Entity;
    expect(again).not.toBeNull();
    expect(again.id).not.toBe(first.id);
    const at = f.local(again);
    const husk = f.local(f.boss());
    expect(Math.hypot(at.x - husk.x, at.z - husk.z)).toBeCloseTo(AFTERMATH_STAND_OFF, 0);
    // Back after her speech: her quest offered at once, her blades still sheathed.
    expect(again.questsHeld).toBeFalsy();
    expect(again.questIds).toEqual([SMITH_HEART_AFTERMATH_QUEST]);
    expect(again.weaponStowed).toBe(true);
    expect(thessalys(f)).toEqual([again]);
    ev = [...ev, ...f.tick(sec(120))];
    expect(heard(ev, pid)).toEqual([]);
    expect(aftermathStage(f.inst)).toBe('settled');
    // The body stands up again (a reset that revives it): she leaves the arena.
    const b = f.boss();
    b.dead = false;
    b.hp = b.maxHp;
    f.tick(2);
    expect(aftermathNpcOf(f.sim.ctx, f.inst)).toBeNull();
    expect(aftermathStage(f.inst)).toBeNull();
  });

  it("Mythic's false death brings nobody; the real fall after the rebirth does", () => {
    const f = finalFight(5, 41);
    const pid = f.pids[0];
    f.dev('/dev heart final mythic');
    f.pullIn('heat');
    f.tick(sec(1));
    f.dev('/dev heart final fill all 0');
    f.dev('/dev heart final last');
    f.gather(HEART_ROOM.x, HEART_ROOM.z, 5);
    for (let i = 0; i < sec(8) && f.state()?.phase.stage !== 'final'; i++) f.tick(1);
    expect(f.state()?.phase.stage).toBe('final');
    // Down to its 1 percent floor: it kneels (the false death).
    const b = f.boss();
    b.hp = Math.max(1, Math.floor(b.maxHp * 0.01));
    let ev = f.tick(2);
    expect(f.state()?.phase.stage).toBe('kneel');
    expect(b.dead).toBe(false);
    // Through the kneel and the rebirth, and long past a cinematic's length.
    for (let i = 0; i < sec(AFTERMATH_ENTER_AT + 40); i++) {
      ev.push(...f.tick(1));
      expect(aftermathNpcOf(f.sim.ctx, f.inst), `tick ${i}`).toBeNull();
    }
    expect(['rebirth', 'collapse']).toContain(f.state()?.phase.stage);
    expect(aftermathStage(f.inst)).toBeNull();
    expect(heard(ev, pid)).toEqual([]);
    // The real fall: the cinematic, then Thessaly.
    f.dev('/dev heart kill final');
    f.tick(1);
    expect(b.dead).toBe(true);
    f.tick(sec(AFTERMATH_ENTER_AT) - 4);
    expect(aftermathNpcOf(f.sim.ctx, f.inst)).toBeNull();
    ev = f.tick(sec(walkSeconds(f) + 60));
    expect(aftermathNpcOf(f.sim.ctx, f.inst)).not.toBeNull();
    expect(heard(ev, pid)).toEqual(TAILS);
  });
});

describe('the scene online', () => {
  it('the server walks her in and the client mirrors her with her quest', () => {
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
    const tick = (n = 1) => {
      for (let i = 0; i < n; i++) {
        server.routeEvents(sim.tick());
        server.broadcastSnapshots();
        for (const m of frames.splice(0)) client.applySnapshot(m);
      }
    };
    tick(sec(2));
    sim.chat('/dev heart kill final', pid);
    tick(sec(AFTERMATH_ENTER_AT) - 4);
    const mirrored = () =>
      [...client.entities.values()].find(
        (e: Entity) => e.templateId === SMITH_HEART_AFTERMATH_NPC,
      ) as Entity | undefined;
    expect(mirrored()).toBeUndefined();
    const inst = sim.ctx.instances.find((i: Any) =>
      i.npcIds.some((id: number) => sim.ctx.entities.get(id)?.templateId === BREATH_THESSALY_NPC),
    );
    expect(inst).toBeDefined();
    // Until she kneels by the husk.
    for (let i = 0; i < sec(90) && aftermathStage(inst) !== 'speaking'; i++) tick(1);
    expect(aftermathStage(inst)).toBe('speaking');
    tick(sec(2));
    const real = aftermathNpcOf(sim.ctx, inst) as Entity;
    // The Breath's Thessaly is gone from the claim: one Thessaly.
    expect(thessalyOf(sim.ctx, inst)).toBeNull();
    // While she speaks the client mirrors her quest HELD: no '!', no list.
    const her = mirrored();
    expect(her).toBeDefined();
    expect(her?.kind).toBe('npc');
    expect(her?.questsHeld).toBe(true);
    expect(her?.questIds).toEqual([]);
    const clientState = (q: string) => client.questState(q);
    expect(bang(her as Entity, clientState, client.questsDone)).toBe('');
    // Her blades on her back, on the client too.
    expect(her?.weaponStowed).toBe(true);
    // An accept from beside her is refused by the server.
    const me = sim.entities.get(pid) as Entity;
    me.pos = { ...real.pos, x: real.pos.x + 1.5 };
    sim.ctx.rebucket(me);
    tick(1);
    sim.acceptQuest(SMITH_HEART_AFTERMATH_QUEST, pid);
    tick(1);
    expect(questState(sim.ctx, SMITH_HEART_AFTERMATH_QUEST, pid)).toBe('available');
    // Her sixth line said: the record re-sent with the hold cleared, and the
    // client offers her quest ('!').
    for (let i = 0; i < sec(70) && aftermathStage(inst) !== 'settled'; i++) tick(1);
    expect(aftermathStage(inst)).toBe('settled');
    tick(2);
    expect(her?.questsHeld).toBe(false);
    expect(her?.questIds).toEqual([SMITH_HEART_AFTERMATH_QUEST]);
    expect(bang(her as Entity, clientState, client.questsDone)).toBe('!');
    expect(her?.weaponStowed).toBe(true);
    expect(Math.hypot((her?.pos.x ?? 0) - real.pos.x, (her?.pos.z ?? 0) - real.pos.z)).toBeLessThan(
      0.5,
    );
  });
});

describe('the lines, their voice and their keys', () => {
  it('enters exactly as the death rite ends', () => {
    expect(AFTERMATH_ENTER_AT).toBe(DEATH_RITE_SECONDS);
  });

  it('says each line only after the clip before it has played', () => {
    // The pack's clips are 192 kbps CBR mp3 (scripts/render_smith_heart_voice_pack.mjs),
    // so a clip's length is its size over the bitrate.
    const clipSeconds = (text: string) => {
      const url = VOICE_LINES[yellVoiceKey(text)];
      expect(url, text).toBeDefined();
      const file = path.join(__dirname, '..', 'public', url.split('?')[0]);
      return (statSync(file).size * 8) / 192000;
    };
    for (let i = 1; i < AFTERMATH_LINE_AT.length; i++) {
      const prev = AFTERMATH_LINE_AT[i - 1];
      const gap = AFTERMATH_LINE_AT[i].at - prev.at;
      const clip = clipSeconds(AFTERMATH_LINES[prev.moment]);
      expect(gap, prev.moment).toBeGreaterThan(clip + 0.5);
      // A pause, never a lull.
      expect(gap, prev.moment).toBeLessThan(clip + 2.5);
    }
    expect(AFTERMATH_LINE_AT.map((l) => l.moment)).toEqual([...AFTERMATH_MOMENTS]);
  });

  it("voices every line in the captain's voice, through the raid pack", () => {
    for (const m of AFTERMATH_MOMENTS) {
      const row = SMITH_HEART_VOICE_LINES.find((l) => l.text === AFTERMATH_LINES[m]);
      expect(row?.voiceNpc, m).toBe('captain_thessaly');
      expect(row?.id, m).toBe(`thessaly.${m}`);
      const url = VOICE_LINES[yellVoiceKey(AFTERMATH_LINES[m])];
      expect(url, m).toMatch(/^\/audio\/voice\/captain_thessaly\/yell__/);
      readFileSync(path.join(__dirname, '..', 'public', url.split('?')[0]));
    }
  });

  it('renders every line through its catalog key, the same English', () => {
    for (const m of AFTERMATH_MOMENTS)
      expect(t(aftermathLineKey(m) as never), m).toBe(AFTERMATH_LINES[m]);
  });

  it("her NPC and quest: Thessaly's name, a level-20 report to the captain at Highwatch", () => {
    const npc = NPCS[SMITH_HEART_AFTERMATH_NPC];
    expect(npc.dynamic).toBe(true);
    expect(npc.name).toBe('Captain Thessaly');
    const q = QUESTS[SMITH_HEART_AFTERMATH_QUEST];
    expect(q.giverNpcId).toBe(SMITH_HEART_AFTERMATH_NPC);
    expect(q.turnInNpcId).toBe('captain_thessaly');
    expect(NPCS.captain_thessaly.questIds).toContain(SMITH_HEART_AFTERMATH_QUEST);
    expect(q.minLevel).toBe(20);
    // No gear power: a report.
    expect(q.itemRewards).toEqual({});
    expect(q.choiceRewards ?? []).toEqual([]);
  });
});
