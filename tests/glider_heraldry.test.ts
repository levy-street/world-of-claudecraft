// Rift Feather Glider canopy heraldry (src/sim/glider_heraldry.ts + the
// set_glider_design wire command): the packed-design codec (and the shared
// heraldry_codec.ts it rides, which the standard's codec rides too), the
// sparse JSONB save, and the `gdn` identity wire end to end, including the
// part the feature exists for: a PEER's client knows both that a player is
// gliding (the aura) and which canopy to paint over them (gdn).
import { describe, expect, it, vi } from 'vitest';

vi.mock('../server/db', () => ({
  pool: { query: vi.fn(async () => ({ rows: [] })) },
  saveCharacterState: vi.fn(async () => {}),
  saveCharacterAndMarketState: vi.fn(async () => {}),
  saveMarketState: vi.fn(async () => {}),
  saveMailState: vi.fn(async () => {}),
  loadMarketState: vi.fn(async () => null),
  loadMailState: vi.fn(async () => null),
  openPlaySession: vi.fn(async () => 1),
  touchCharacterLogin: vi.fn(async () => {}),
  closePlaySession: vi.fn(async () => {}),
  insertChatLogs: vi.fn(async () => {}),
  walletForAccount: vi.fn(async () => null),
  markAccountQuestComplete: vi.fn(async () => ({ completedQuestIds: [], mechChromaIds: [] })),
  grantAccountMechChroma: vi.fn(async () => ({ completedQuestIds: [], mechChromaIds: [] })),
  revokeAccountMechChroma: vi.fn(async () => ({ completedQuestIds: [], mechChromaIds: [] })),
  insertBankLedgerRow: vi.fn(async () => {}),
  insertBankLedgerRows: vi.fn(async () => {}),
  acquireCharacterLease: vi.fn(async () => true),
  releaseCharacterLease: vi.fn(async () => {}),
  heartbeatCharacterLeases: vi.fn(async () => {}),
  releaseAllCharacterLeases: vi.fn(async () => {}),
}));

import { GameServer, wireEntity } from '../server/game';
import { GLIDER_FRAMES, GLIDER_SHAPES } from '../src/sim/content/glider_heraldry';
import {
  STANDARD_EMBLEMS,
  STANDARD_PATTERNS,
  STANDARD_TINCTURES,
} from '../src/sim/content/standard_heraldry';
import {
  DEFAULT_GLIDER_DESIGN,
  DEFAULT_GLIDER_DESIGN_PACKED,
  decodeGliderDesign,
  encodeGliderDesign,
  type GliderDesign,
  gliderDesignCapacity,
  RIFT_GLIDER_AURA_ID,
} from '../src/sim/glider_heraldry';
import { createHeraldryCodec } from '../src/sim/heraldry_codec';
import { Sim } from '../src/sim/sim';
import { DEFAULT_STANDARD_DESIGN_PACKED } from '../src/sim/standard_heraldry';
import { bareClient, fakeWs, joinServer, lastSnap } from './helpers/bare_client';

const CUSTOM: GliderDesign = {
  shape: GLIDER_SHAPES.findIndex((s) => s.id === 'batwing'),
  field: STANDARD_TINCTURES.findIndex((t) => t.id === 'sable'),
  accent: STANDARD_TINCTURES.findIndex((t) => t.id === 'crimson'),
  pattern: STANDARD_PATTERNS.indexOf('saltire'),
  emblem: STANDARD_EMBLEMS.indexOf('skull'),
  emblemColor: STANDARD_TINCTURES.findIndex((t) => t.id === 'silver'),
  frame: GLIDER_FRAMES.findIndex((f) => f.id === 'ebony'),
};
const CUSTOM_PACKED = encodeGliderDesign(CUSTOM);

describe('glider design codec', () => {
  it('round-trips every in-range value of every field', () => {
    const tables: Record<keyof GliderDesign, number> = {
      shape: GLIDER_SHAPES.length,
      field: STANDARD_TINCTURES.length,
      accent: STANDARD_TINCTURES.length,
      pattern: STANDARD_PATTERNS.length,
      emblem: STANDARD_EMBLEMS.length,
      emblemColor: STANDARD_TINCTURES.length,
      frame: GLIDER_FRAMES.length,
    };
    for (const [key, count] of Object.entries(tables) as [keyof GliderDesign, number][]) {
      for (let i = 0; i < count; i++) {
        const design = { ...DEFAULT_GLIDER_DESIGN, [key]: i };
        expect(decodeGliderDesign(encodeGliderDesign(design))).toEqual(design);
      }
    }
    expect(decodeGliderDesign(CUSTOM_PACKED)).toEqual(CUSTOM);
  });

  it('rejects untrusted values that are not a valid design', () => {
    for (const bad of [-1, 1.5, Number.NaN, 2 ** 40, '5', null, undefined, {}]) {
      expect(decodeGliderDesign(bad)).toBeNull();
    }
    const maxIndex: Record<keyof GliderDesign, number> = {
      shape: 7,
      field: 15,
      accent: 15,
      pattern: 15,
      emblem: 31,
      emblemColor: 15,
      frame: 7,
    };
    for (const key of Object.keys(maxIndex) as (keyof GliderDesign)[]) {
      const tooBig = { ...DEFAULT_GLIDER_DESIGN, [key]: maxIndex[key] };
      expect(decodeGliderDesign(encodeGliderDesign(tooBig)), key).toBeNull();
    }
  });

  it('every option table still fits its packed bit width', () => {
    for (const field of gliderDesignCapacity()) {
      expect(field.count, field.key).toBeLessThanOrEqual(2 ** field.bits);
    }
  });

  it('keeps the frozen default: an azure delta, silver border and wings, wooden frame', () => {
    expect(GLIDER_SHAPES[DEFAULT_GLIDER_DESIGN.shape].id).toBe('delta');
    expect(STANDARD_TINCTURES[DEFAULT_GLIDER_DESIGN.field].id).toBe('azure');
    expect(STANDARD_TINCTURES[DEFAULT_GLIDER_DESIGN.accent].id).toBe('silver');
    expect(STANDARD_PATTERNS[DEFAULT_GLIDER_DESIGN.pattern]).toBe('bordure');
    expect(STANDARD_EMBLEMS[DEFAULT_GLIDER_DESIGN.emblem]).toBe('wings');
    expect(STANDARD_TINCTURES[DEFAULT_GLIDER_DESIGN.emblemColor].id).toBe('silver');
    expect(GLIDER_FRAMES[DEFAULT_GLIDER_DESIGN.frame].id).toBe('wood');
    expect(DEFAULT_GLIDER_DESIGN_PACKED).toBe(encodeGliderDesign(DEFAULT_GLIDER_DESIGN));
  });

  it("the standard's frozen packing survives the shared codec (saved designs keep decoding)", () => {
    // swallowtail 0, gold 0, silver 1, bordure 9, sun 1, silver 1, spear 0,
    // packed low bits first at widths 3/4/4/4/5/4/3.
    const expected = 0 + 0 * 2 ** 3 + 1 * 2 ** 7 + 9 * 2 ** 11 + 1 * 2 ** 15 + 1 * 2 ** 20;
    expect(DEFAULT_STANDARD_DESIGN_PACKED).toBe(expected);
  });

  it('every glider shape is mirror-symmetric, so it reads as a glider', () => {
    for (const shape of GLIDER_SHAPES) {
      const key = (x: number, y: number) => `${x.toFixed(4)},${y.toFixed(4)}`;
      const points = new Set(shape.outline.map(([x, y]) => key(x, y)));
      for (const [x, y] of shape.outline) {
        expect(points.has(key(1 - x, y)), `${shape.id} ${x},${y}`).toBe(true);
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(1);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(1);
      }
      expect(shape.emblem[0], shape.id).toBe(0.5);
      expect(shape.w, shape.id).toBeGreaterThan(shape.h); // wider than long: a wing
      expect(new Set(GLIDER_SHAPES.map((s) => s.id)).size).toBe(GLIDER_SHAPES.length);
    }
  });
});

describe('shared heraldry codec', () => {
  const codec = createHeraldryCodec<{ a: number; b: number }>(
    [
      { key: 'a', bits: 2, count: () => 3 },
      { key: 'b', bits: 1, count: () => 2 },
    ],
    { a: 1, b: 0 },
  );

  it('packs low bits first and decodes back', () => {
    expect(codec.encode({ a: 2, b: 1 })).toBe(2 + 1 * 4);
    expect(codec.decode(6)).toEqual({ a: 2, b: 1 });
    expect(codec.defaultPacked).toBe(1);
  });

  it('refuses an index past its table even inside its bits, and anything wider', () => {
    expect(codec.decode(3)).toBeNull(); // a = 3, table of 3
    expect(codec.decode(8)).toBeNull(); // past 3 bits
    expect(codec.orDefault(3)).toBe(codec.defaultPacked);
    expect(codec.orDefault(6)).toBe(6);
  });
});

describe('the glider command and its save', () => {
  it('sets the primary player, and an invalid design changes nothing', () => {
    const sim = new Sim({ seed: 21, playerClass: 'priest', autoEquip: false });
    sim.setGliderDesign(2 ** 40);
    sim.setGliderDesign(-3);
    expect(sim.player.gliderDesign).toBeUndefined();
    sim.setGliderDesign(CUSTOM_PACKED);
    expect(sim.player.gliderDesign).toBe(CUSTOM_PACKED);
  });

  it("never touches another player's canopy", () => {
    const sim = new Sim({ seed: 22, playerClass: 'priest', autoEquip: false });
    const other = sim.addPlayer('warrior', 'Other');
    sim.setGliderDesign(CUSTOM_PACKED, other);
    expect(sim.entities.get(other)?.gliderDesign).toBe(CUSTOM_PACKED);
    expect(sim.player.gliderDesign).toBeUndefined();
  });

  it('is cosmetic: the glide aura is the same with any canopy', () => {
    const glide = (design?: number) => {
      const sim = new Sim({ seed: 23, playerClass: 'priest', autoEquip: false });
      if (design !== undefined) sim.setGliderDesign(design);
      sim.addItem('rift_feather_glider', 1);
      sim.useItem('rift_feather_glider');
      const aura = sim.player.auras.find((a) => a.id === RIFT_GLIDER_AURA_ID);
      return aura && { kind: aura.kind, duration: aura.duration, value: aura.value };
    };
    expect(glide()).toEqual({ kind: 'slow_fall', duration: 30, value: 1 });
    expect(glide(CUSTOM_PACKED)).toEqual(glide());
  });

  it('says what it does: it unfolds, it does not push you forward', () => {
    const sim = new Sim({ seed: 24, playerClass: 'priest', autoEquip: false });
    sim.addItem('rift_feather_glider', 1);
    sim.drainEvents();
    sim.useItem('rift_feather_glider');
    const logs = sim.drainEvents().filter((ev) => ev.type === 'log');
    expect(logs.map((ev) => (ev as { text: string }).text)).toContain(
      'You unfold the Rift Feather Glider.',
    );
  });

  it('saves only a non-default canopy and restores it', () => {
    const sim = new Sim({ seed: 25, playerClass: 'priest', autoEquip: false });
    expect('gliderDesign' in (sim.serializeCharacter(sim.playerId) ?? {})).toBe(false);
    sim.setGliderDesign(DEFAULT_GLIDER_DESIGN_PACKED);
    expect('gliderDesign' in (sim.serializeCharacter(sim.playerId) ?? {})).toBe(false);
    sim.setGliderDesign(CUSTOM_PACKED);
    const state = sim.serializeCharacter(sim.playerId);
    if (!state) throw new Error('no state');
    expect(state.gliderDesign).toBe(CUSTOM_PACKED);
    expect('standardDesign' in state).toBe(false); // the two heraldries stay independent
    const resume = new Sim({ seed: 25, playerClass: 'priest', noPlayer: true });
    const pid = resume.addPlayer('priest', 'Aeronaut', { state });
    expect(resume.entities.get(pid)?.gliderDesign).toBe(CUSTOM_PACKED);
  });

  it('a tampered saved canopy loads as the default', () => {
    const sim = new Sim({ seed: 26, playerClass: 'priest', autoEquip: false });
    const state = sim.serializeCharacter(sim.playerId);
    if (!state) throw new Error('no state');
    const resume = new Sim({ seed: 26, playerClass: 'priest', noPlayer: true });
    const pid = resume.addPlayer('priest', 'Forger', {
      state: { ...state, gliderDesign: 2 ** 40 },
    });
    expect(resume.entities.get(pid)?.gliderDesign).toBeUndefined();
  });
});

describe('glider heraldry over the wire', () => {
  it('wireEntity carries gdn on a player only once they chose', () => {
    const sim = new Sim({ seed: 27, playerClass: 'priest', autoEquip: false });
    expect('gdn' in wireEntity(sim.player)).toBe(false);
    sim.setGliderDesign(CUSTOM_PACKED);
    expect(wireEntity(sim.player).gdn).toBe(CUSTOM_PACKED);
  });

  it("a peer's client sees the gliding aura and the canopy to paint", () => {
    const server = new GameServer();
    const watcherWs = fakeWs();
    const gliderWs = fakeWs();
    const watcher = joinServer(server, watcherWs, 1, 'Watcher', 'priest');
    const pilot = joinServer(server, gliderWs, 2, 'Pilot', 'warrior');
    server.handleMessage(
      pilot,
      JSON.stringify({ t: 'cmd', cmd: 'set_glider_design', design: CUSTOM_PACKED }),
    );
    server.sim.addItem('rift_feather_glider', 1, pilot.pid);
    server.sim.useItem('rift_feather_glider', pilot.pid);
    (server as any).broadcastSnapshots();
    const snap = lastSnap(watcherWs.sent);
    const record = (snap.ents as any[]).find((w) => w.id === pilot.pid);
    expect(record?.gdn).toBe(CUSTOM_PACKED);
    const client = bareClient(watcher.pid);
    (client as any).applySnapshot(snap);
    const seen = client.entities.get(pilot.pid);
    expect(seen?.gliderDesign).toBe(CUSTOM_PACKED);
    expect(seen?.auras.some((a) => a.id === RIFT_GLIDER_AURA_ID)).toBe(true);
  });

  it("the player's own saved canopy reaches their client (the window opens on it)", () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Aeronaut', 'priest');
    server.handleMessage(
      session,
      JSON.stringify({ t: 'cmd', cmd: 'set_glider_design', design: CUSTOM_PACKED }),
    );
    (server as any).broadcastSnapshots();
    const snap = lastSnap(fc.sent);
    expect(snap.self.gdn).toBe(CUSTOM_PACKED);
    const client = bareClient(session.pid);
    (client as any).applySnapshot(snap);
    expect(client.player.gliderDesign).toBe(CUSTOM_PACKED);
  });

  it('a canopy flood is shed by the shared cosmetic-op bucket', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Flooder', 'priest');
    const spy = vi.spyOn(server.sim, 'setGliderDesign');
    for (let i = 0; i < 60; i++) {
      const design = i % 2 === 0 ? CUSTOM_PACKED : DEFAULT_GLIDER_DESIGN_PACKED;
      server.handleMessage(session, JSON.stringify({ t: 'cmd', cmd: 'set_glider_design', design }));
    }
    expect(spy.mock.calls.length).toBeGreaterThan(0);
    expect(spy.mock.calls.length).toBeLessThanOrEqual(12);
  });

  it('a forged payload is dropped (non-number, out of range)', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Forger', 'priest');
    for (const design of ['1', 2 ** 40, -1, null]) {
      server.handleMessage(session, JSON.stringify({ t: 'cmd', cmd: 'set_glider_design', design }));
    }
    expect(server.sim.entities.get(session.pid)?.gliderDesign).toBeUndefined();
  });
});

describe('ClientWorld setGliderDesign', () => {
  it('sends the packed design and writes nothing optimistically', () => {
    (globalThis as any).WebSocket = { OPEN: 1 };
    const client = bareClient(7);
    const sent: any[] = [];
    (client as any).ws = { readyState: 1, send: (p: string) => sent.push(JSON.parse(p)) };
    client.setGliderDesign(CUSTOM_PACKED);
    expect(sent.filter((m) => m.t === 'cmd' && m.cmd === 'set_glider_design')).toEqual([
      { t: 'cmd', cmd: 'set_glider_design', design: CUSTOM_PACKED },
    ]);
    expect(client.player?.gliderDesign).toBeUndefined();
  });
});
