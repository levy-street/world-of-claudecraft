// Dawn Battle Standard heraldry (src/sim/standard_heraldry.ts + the
// set_standard_design wire command): the packed-design codec, the plant and
// replant paths, the sparse JSONB save, and the `sdn` identity wire end to end
// (server encode -> ClientWorld decode). The helm_visibility.test.ts harness.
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
import {
  STANDARD_EMBLEMS,
  STANDARD_FINIALS,
  STANDARD_PATTERNS,
  STANDARD_SHAPES,
  STANDARD_TINCTURES,
} from '../src/sim/content/standard_heraldry';
import { Sim } from '../src/sim/sim';
import {
  DEFAULT_STANDARD_DESIGN,
  DEFAULT_STANDARD_DESIGN_PACKED,
  decodeStandardDesign,
  encodeStandardDesign,
  type StandardDesign,
  standardDesignCapacity,
} from '../src/sim/standard_heraldry';
import type { Entity } from '../src/sim/types';
import { bareClient, fakeWs, joinServer, lastSnap } from './helpers/bare_client';

const CUSTOM: StandardDesign = {
  shape: STANDARD_SHAPES.findIndex((s) => s.id === 'gonfalon'),
  field: STANDARD_TINCTURES.findIndex((t) => t.id === 'azure'),
  accent: STANDARD_TINCTURES.findIndex((t) => t.id === 'silver'),
  pattern: STANDARD_PATTERNS.indexOf('chevron'),
  emblem: STANDARD_EMBLEMS.indexOf('tower'),
  emblemColor: STANDARD_TINCTURES.findIndex((t) => t.id === 'gold'),
  finial: STANDARD_FINIALS.indexOf('orb'),
};
const CUSTOM_PACKED = encodeStandardDesign(CUSTOM);

function standards(sim: Sim): Entity[] {
  return [...sim.entities.values()].filter(
    (e) => e.kind === 'object' && e.templateId === 'dawn_battle_standard',
  );
}

function planted(seed = 7): Sim {
  const sim = new Sim({ seed, playerClass: 'priest', autoEquip: false });
  sim.addItem('dawn_battle_standard', 1);
  sim.player.pos = { x: -100, y: 0, z: 200 };
  sim.useItem('dawn_battle_standard');
  sim.drainEvents();
  return sim;
}

describe('design codec', () => {
  it('round-trips every in-range value of every field', () => {
    const tables: Record<keyof StandardDesign, number> = {
      shape: STANDARD_SHAPES.length,
      field: STANDARD_TINCTURES.length,
      accent: STANDARD_TINCTURES.length,
      pattern: STANDARD_PATTERNS.length,
      emblem: STANDARD_EMBLEMS.length,
      emblemColor: STANDARD_TINCTURES.length,
      finial: STANDARD_FINIALS.length,
    };
    for (const [key, count] of Object.entries(tables) as [keyof StandardDesign, number][]) {
      for (let i = 0; i < count; i++) {
        const design = { ...DEFAULT_STANDARD_DESIGN, [key]: i };
        expect(decodeStandardDesign(encodeStandardDesign(design))).toEqual(design);
      }
    }
    expect(decodeStandardDesign(CUSTOM_PACKED)).toEqual(CUSTOM);
  });

  it('rejects untrusted values that are not a valid design', () => {
    for (const bad of [-1, 1.5, Number.NaN, 2 ** 40, '5', null, undefined, {}]) {
      expect(decodeStandardDesign(bad)).toBeNull();
    }
    // An index past its table, per field (each one alone, so every arm is hit).
    for (const key of Object.keys(DEFAULT_STANDARD_DESIGN) as (keyof StandardDesign)[]) {
      const tooBig = { ...DEFAULT_STANDARD_DESIGN, [key]: 15 };
      if (key === 'emblem') tooBig.emblem = 31;
      if (key === 'shape' || key === 'finial') tooBig[key] = 7;
      expect(decodeStandardDesign(encodeStandardDesign(tooBig)), key).toBeNull();
    }
  });

  it('every option table still fits its packed bit width', () => {
    for (const field of standardDesignCapacity()) {
      expect(field.count, field.key).toBeLessThanOrEqual(2 ** field.bits);
    }
  });

  it('keeps the frozen default: a gold swallowtail, silver border and sun, spear', () => {
    expect(STANDARD_SHAPES[DEFAULT_STANDARD_DESIGN.shape].id).toBe('swallowtail');
    expect(STANDARD_TINCTURES[DEFAULT_STANDARD_DESIGN.field].id).toBe('gold');
    expect(STANDARD_PATTERNS[DEFAULT_STANDARD_DESIGN.pattern]).toBe('bordure');
    expect(STANDARD_EMBLEMS[DEFAULT_STANDARD_DESIGN.emblem]).toBe('sun');
    expect(STANDARD_FINIALS[DEFAULT_STANDARD_DESIGN.finial]).toBe('spear');
  });
});

describe('planting and replanting', () => {
  it('plants broadside to the planter: the standard takes their facing', () => {
    const sim = new Sim({ seed: 6, playerClass: 'priest', autoEquip: false });
    sim.player.facing = -Math.PI / 2;
    sim.addItem('dawn_battle_standard', 1);
    sim.useItem('dawn_battle_standard');
    expect(standards(sim)[0].facing).toBe(-Math.PI / 2);
  });

  it('a fresh character plants the default design', () => {
    const [standard] = standards(planted());
    expect(standard.standardDesign).toBe(DEFAULT_STANDARD_DESIGN_PACKED);
    expect(standard.tappedById).not.toBeNull();
  });

  it('a saved choice is worn by the next standard planted', () => {
    const sim = new Sim({ seed: 8, playerClass: 'priest', autoEquip: false });
    sim.setStandardDesign(CUSTOM_PACKED);
    sim.addItem('dawn_battle_standard', 1);
    sim.useItem('dawn_battle_standard');
    expect(standards(sim)[0].standardDesign).toBe(CUSTOM_PACKED);
  });

  it('changing the design replants the standing standard in place', () => {
    const sim = planted(9);
    for (let i = 0; i < 20 * 30; i++) sim.tick(); // let 30 s of its lifetime run
    const [before] = standards(sim);
    const lifetime = before.hardDespawnTimer ?? 0;
    sim.setStandardDesign(CUSTOM_PACKED);
    const after = standards(sim);
    expect(after).toHaveLength(1);
    expect(after[0].id).not.toBe(before.id); // a new view on every client
    expect(after[0].standardDesign).toBe(CUSTOM_PACKED);
    expect(after[0].pos).toEqual(before.pos);
    expect(after[0].hardDespawnTimer).toBe(lifetime);
    expect(after[0].hardDespawnTimer).toBeLessThan(300);
    expect(after[0].tappedById).toBe(before.tappedById);
    expect(after[0].facing).toBe(before.facing); // the replant never swings the cloth
  }, 120_000);

  it('the replanted standard still blesses (the regen aura reads the template)', () => {
    const sim = planted(10);
    sim.setStandardDesign(CUSTOM_PACKED);
    sim.drainEvents();
    const events = [];
    for (let i = 0; i < 20 * 20; i++) events.push(...sim.tick());
    expect(sim.player.auras.some((a) => a.id === 'blessing_of_the_dawn')).toBe(true);
  }, 120_000);

  it('an invalid design changes nothing', () => {
    const sim = planted(11);
    const [before] = standards(sim);
    sim.setStandardDesign(2 ** 40);
    sim.setStandardDesign(-3);
    expect(standards(sim)[0].id).toBe(before.id);
    expect(sim.player.standardDesign).toBeUndefined();
  });

  it("never touches another player's standard", () => {
    const sim = planted(12);
    const other = sim.addPlayer('warrior', 'Other');
    sim.addItem('dawn_battle_standard', 1, other);
    sim.useItem('dawn_battle_standard', other);
    const otherStandard = standards(sim).find((s) => s.tappedById === other);
    if (!otherStandard) throw new Error('other standard missing');
    sim.setStandardDesign(CUSTOM_PACKED); // the primary player
    const still = standards(sim).find((s) => s.tappedById === other);
    expect(still?.id).toBe(otherStandard.id);
    expect(still?.standardDesign).toBe(DEFAULT_STANDARD_DESIGN_PACKED);
  });
});

describe('JSONB persistence', () => {
  it('saves only a non-default design and restores it', () => {
    const sim = new Sim({ seed: 13, playerClass: 'priest', autoEquip: false });
    const fresh = sim.serializeCharacter(sim.playerId);
    expect(fresh && 'standardDesign' in fresh).toBe(false); // pre-feature byte-equality
    sim.setStandardDesign(DEFAULT_STANDARD_DESIGN_PACKED);
    expect('standardDesign' in (sim.serializeCharacter(sim.playerId) ?? {})).toBe(false);
    sim.setStandardDesign(CUSTOM_PACKED);
    const state = sim.serializeCharacter(sim.playerId);
    if (!state) throw new Error('no state');
    expect(state.standardDesign).toBe(CUSTOM_PACKED);
    const resume = new Sim({ seed: 13, playerClass: 'priest', noPlayer: true });
    const pid = resume.addPlayer('priest', 'Herald', { state });
    expect(resume.entities.get(pid)?.standardDesign).toBe(CUSTOM_PACKED);
  });

  it('a tampered saved design loads as the default', () => {
    const sim = new Sim({ seed: 14, playerClass: 'priest', autoEquip: false });
    const state = sim.serializeCharacter(sim.playerId);
    if (!state) throw new Error('no state');
    const resume = new Sim({ seed: 14, playerClass: 'priest', noPlayer: true });
    const pid = resume.addPlayer('priest', 'Forger', {
      state: { ...state, standardDesign: 2 ** 40 },
    });
    expect(resume.entities.get(pid)?.standardDesign).toBeUndefined();
  });
});

describe('standard heraldry over the wire', () => {
  it('wireEntity carries sdn on a standard, and on a player only once they chose', () => {
    const sim = planted(15);
    expect('sdn' in wireEntity(sim.player)).toBe(false); // never chose: absent
    sim.setStandardDesign(CUSTOM_PACKED);
    expect(wireEntity(standards(sim)[0]).sdn).toBe(CUSTOM_PACKED);
    expect(wireEntity(sim.player).sdn).toBe(CUSTOM_PACKED);
  });

  it("the player's own saved design reaches their client with no standard planted", () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Herald', 'priest');
    server.handleMessage(
      session,
      JSON.stringify({ t: 'cmd', cmd: 'set_standard_design', design: CUSTOM_PACKED }),
    );
    (server as any).broadcastSnapshots();
    const snap = lastSnap(fc.sent);
    expect(snap.self.sdn).toBe(CUSTOM_PACKED);
    const client = bareClient(session.pid);
    (client as any).applySnapshot(snap);
    expect(client.player.standardDesign).toBe(CUSTOM_PACKED);
  });

  it('set_standard_design dispatch -> replant -> snapshot -> ClientWorld', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Herald', 'priest');
    server.sim.addItem('dawn_battle_standard', 1, session.pid);
    server.sim.useItem('dawn_battle_standard', session.pid);
    server.handleMessage(
      session,
      JSON.stringify({ t: 'cmd', cmd: 'set_standard_design', design: CUSTOM_PACKED }),
    );
    (server as any).broadcastSnapshots();
    const snap = lastSnap(fc.sent);
    const record = (snap.ents as any[]).find((w) => w.tid === 'dawn_battle_standard');
    expect(record?.sdn).toBe(CUSTOM_PACKED);
    const client = bareClient(session.pid);
    (client as any).applySnapshot(snap);
    expect(client.entities.get(record.id)?.standardDesign).toBe(CUSTOM_PACKED);
  });

  it('a design flood is shed by the shared cosmetic-op bucket', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Flooder', 'priest');
    const spy = vi.spyOn(server.sim, 'setStandardDesign');
    for (let i = 0; i < 60; i++) {
      const design = i % 2 === 0 ? CUSTOM_PACKED : DEFAULT_STANDARD_DESIGN_PACKED;
      server.handleMessage(
        session,
        JSON.stringify({ t: 'cmd', cmd: 'set_standard_design', design }),
      );
    }
    // Burst of 10 plus at most a token or two of refill inside the loop.
    expect(spy.mock.calls.length).toBeGreaterThan(0);
    expect(spy.mock.calls.length).toBeLessThanOrEqual(12);
  });

  it('a forged payload is dropped (non-number, out of range)', () => {
    const server = new GameServer();
    const fc = fakeWs();
    const session = joinServer(server, fc, 1, 'Forger', 'priest');
    for (const design of ['1', 2 ** 40, -1, null]) {
      server.handleMessage(
        session,
        JSON.stringify({ t: 'cmd', cmd: 'set_standard_design', design }),
      );
    }
    expect(server.sim.entities.get(session.pid)?.standardDesign).toBeUndefined();
  });
});

describe('ClientWorld setStandardDesign', () => {
  it('sends the packed design and writes nothing optimistically', () => {
    (globalThis as any).WebSocket = { OPEN: 1 };
    const client = bareClient(7);
    const sent: any[] = [];
    (client as any).ws = { readyState: 1, send: (p: string) => sent.push(JSON.parse(p)) };
    client.setStandardDesign(CUSTOM_PACKED);
    expect(sent.filter((m) => m.t === 'cmd' && m.cmd === 'set_standard_design')).toEqual([
      { t: 'cmd', cmd: 'set_standard_design', design: CUSTOM_PACKED },
    ]);
  });
});
