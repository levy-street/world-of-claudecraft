// The hourly skill event self readout split (server/skill_event_wire.ts):
// the viewer-identical `sevg` is built and stringified ONCE per broadcast pass
// by the realm-readout memo (the dfb pattern, server/world_pvp_wire.ts), only
// joined / canJoin / yourKills / score / hearts / kit ride the per-viewer
// `sevt`, and the client merges the two back into one SkillEventInfo of the
// same shape the offline Sim returns (src/net/skill_event_wire.ts).
import { describe, expect, it, vi } from 'vitest';

vi.mock('../server/db', () => ({
  pool: { query: vi.fn(async () => ({ rows: [] })) },
  saveCharacterState: vi.fn(async () => {}),
  openPlaySession: vi.fn(async () => 1),
  touchCharacterLogin: vi.fn(async () => {}),
  closePlaySession: vi.fn(async () => {}),
  insertChatLogs: vi.fn(async () => {}),
  walletForAccount: vi.fn(async () => null),
  markAccountQuestComplete: vi.fn(async () => ({ completedQuestIds: [], mechChromaIds: [] })),
  grantAccountMechChroma: vi.fn(async () => ({ completedQuestIds: [], mechChromaIds: [] })),
}));

import { GameServer } from '../server/game';
import {
  SKILL_EVENT_VIEWER_KEYS,
  skillEventSharedWire,
  skillEventViewerWire,
} from '../server/skill_event_wire';
import { skillEventReadoutOf, WPVP_WIRE_INTERVAL_TICKS } from '../server/world_pvp_wire';
import { applySkillEventWire, mergeSkillEventWire } from '../src/net/skill_event_wire';
import { SKILL_EVENT_SITES } from '../src/sim/content/skill_event_sites';
import type { ActiveSkillEvent } from '../src/sim/pvp/skill_events';
import type { SkillEventInfo } from '../src/world_api';
import { broadcast, type FakeClient, fakeWs, joinServer, lastSnap } from './helpers/bare_client';

function info(over: Partial<SkillEventInfo> = {}): SkillEventInfo {
  return {
    kind: 'bankshot',
    phase: 'running',
    zoneId: 'eastbrook_vale',
    x: 10,
    z: 20,
    radius: 25,
    fieldRadius: 17.234567,
    minutesLeft: 4,
    joined: true,
    canJoin: false,
    participants: 3,
    yourKills: 1,
    score: null,
    hearts: 2,
    maxHearts: 3,
    kit: { verbs: [{ id: 'bolt', readyIn: 0 }], keepsake: null, choices: [] },
    stones: [{ x: 12.3456, z: 18.7654, r: 1.5 }],
    hand: null,
    ...over,
  };
}

describe('the split and the merge', () => {
  it('partitions every SkillEventInfo member into exactly one half', () => {
    const full = info();
    const shared = skillEventSharedWire(full);
    const viewer = skillEventViewerWire(full);
    expect(Object.keys(viewer ?? {}).sort()).toEqual([...SKILL_EVENT_VIEWER_KEYS].sort());
    for (const key of SKILL_EVENT_VIEWER_KEYS) expect(shared).not.toHaveProperty(key);
    expect([...Object.keys(shared ?? {}), ...Object.keys(viewer ?? {})].sort()).toEqual(
      Object.keys(full).sort(),
    );
  });

  it('rounds the moving numbers to a tenth of a yard', () => {
    const shared = skillEventSharedWire(info());
    expect(shared?.fieldRadius).toBe(17.2);
    expect(shared?.stones).toEqual([{ x: 12.3, z: 18.8, r: 1.5 }]);
  });

  it('merges back into the same readout, in the IWorld member order', () => {
    const full = info({ fieldRadius: 17.2, stones: [{ x: 12.3, z: 18.8, r: 1.5 }] });
    const merged = mergeSkillEventWire(skillEventSharedWire(full), skillEventViewerWire(full));
    expect(merged).toEqual(full);
    expect(Object.keys(merged ?? {})).toEqual(Object.keys(full));
    expect(skillEventSharedWire(null)).toBeNull();
    expect(skillEventViewerWire(null)).toBeNull();
    expect(mergeSkillEventWire(skillEventSharedWire(full), null)).toBeNull();
  });

  it('keeps the other half when only one key arrives, and an absent pair changes nothing', () => {
    const mirror: { skillEventInfo: SkillEventInfo | null } = { skillEventInfo: null };
    const full = info({ fieldRadius: 17.2, stones: [{ x: 12.3, z: 18.8, r: 1.5 }] });
    applySkillEventWire(mirror, skillEventSharedWire(full), skillEventViewerWire(full));
    expect(mirror.skillEventInfo).toEqual(full);
    // Only the shared half moved (the field closed): the viewer half is kept.
    applySkillEventWire(mirror, skillEventSharedWire({ ...full, fieldRadius: 16.9 }), undefined);
    expect(mirror.skillEventInfo).toEqual({ ...full, fieldRadius: 16.9 });
    // Only the viewer half moved (a heart lost): the shared half is kept.
    applySkillEventWire(mirror, undefined, skillEventViewerWire({ ...full, hearts: 1 }));
    expect(mirror.skillEventInfo).toEqual({ ...full, fieldRadius: 16.9, hearts: 1 });
    const kept = mirror.skillEventInfo;
    applySkillEventWire(mirror, undefined, undefined);
    expect(mirror.skillEventInfo).toBe(kept);
    // The event is over: both halves go null.
    applySkillEventWire(mirror, null, null);
    expect(mirror.skillEventInfo).toBeNull();
  });
});

describe('the server wire: sevg once per pass, sevt per viewer', () => {
  function riposteWarning(server: GameServer): void {
    const site = SKILL_EVENT_SITES[0];
    server.sim.skillEventState.active = {
      ordinal: 0,
      kind: 'riposte',
      siteId: site.id,
      zoneId: site.zoneId,
      x: site.x,
      z: site.z,
      phase: 'warning',
      startsAt: server.sim.time + 300,
      endsAt: server.sim.time + 1020,
      participants: [],
      joined: new Set(),
      left: new Set(),
      presence: new Map(),
      hearts: new Map(),
      heartLostAt: new Map(),
      heartsTaken: new Map(),
      kits: new Map(),
      verbHitFrom: null,
      kills: new Map(),
      winner: null,
    } as unknown as ActiveSkillEvent;
  }

  function threeViewers(): { server: GameServer; fcs: FakeClient[] } {
    const server = new GameServer();
    const fcs = [fakeWs(), fakeWs(), fakeWs()];
    fcs.forEach((fc, i) => {
      joinServer(server, fc, 71 + i, `Viewer${i}`);
    });
    return { server, fcs };
  }

  it('builds and stringifies the shared half once for every viewer in the pass', () => {
    const { server, fcs } = threeViewers();
    riposteWarning(server);
    const memo = skillEventReadoutOf(server.sim);
    broadcast(server);
    expect(memo.objectBuilds).toBe(1);
    expect(memo.stringifies).toBe(1);
    for (const fc of fcs) {
      const self = lastSnap(fc.sent).self;
      expect(JSON.stringify(self.sevg)).toBe(memo.json);
      for (const key of SKILL_EVENT_VIEWER_KEYS) expect(self.sevg).not.toHaveProperty(key);
      expect(Object.keys(self.sevt).sort()).toEqual([...SKILL_EVENT_VIEWER_KEYS].sort());
    }
  });

  it('elides an unchanged shared half on the next due pass, rebuilding it once', () => {
    const { server, fcs } = threeViewers();
    riposteWarning(server);
    const memo = skillEventReadoutOf(server.sim);
    broadcast(server);
    const from = fcs.map((fc) => fc.sent.length);
    for (let i = 0; i < WPVP_WIRE_INTERVAL_TICKS; i++) server.sim.tick();
    broadcast(server);
    expect(memo.objectBuilds).toBe(2);
    expect(memo.stringifies).toBe(2);
    fcs.forEach((fc, i) => {
      const resent = fc.sent
        .slice(from[i])
        .filter((m) => m.t === 'snap' && m.self && ('sevg' in m.self || 'sevt' in m.self));
      expect(resent).toHaveLength(0);
    });
  });

  it('builds the null readout once per pass while no event stands', () => {
    const { server, fcs } = threeViewers();
    const memo = skillEventReadoutOf(server.sim);
    broadcast(server);
    expect(memo.objectBuilds).toBe(1);
    expect(memo.stringifies).toBe(1);
    for (const fc of fcs) {
      const self = lastSnap(fc.sent).self;
      expect(self.sevg).toBeNull();
      expect(self.sevt).toBeNull();
    }
  });
});
