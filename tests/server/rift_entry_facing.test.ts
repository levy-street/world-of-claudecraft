vi.mock('../../server/db', () => ({
  pool: { query: vi.fn(async () => ({ rows: [] })) },
  saveCharacterState: vi.fn(async () => {}),
  saveCharacterAndMarketState: vi.fn(async () => {}),
  openPlaySession: vi.fn(async () => 1),
  touchCharacterLogin: vi.fn(async () => {}),
  closePlaySession: vi.fn(async () => {}),
  insertChatLogs: vi.fn(async () => {}),
  walletForAccount: vi.fn(async () => null),
  loadAccountFlair: vi.fn(async () => ({ ai: false, streamer: false, links: {} })),
  markAccountQuestComplete: vi.fn(async () => ({ completedQuestIds: [], mechChromaIds: [] })),
  grantAccountMechChroma: vi.fn(async () => ({ completedQuestIds: [], mechChromaIds: [] })),
  revokeAccountMechChroma: vi.fn(async () => ({ completedQuestIds: [], mechChromaIds: [] })),
  grantAccountWeaponSkins: vi.fn(async () => ({
    completedQuestIds: [],
    mechChromaIds: [],
    weaponSkinIds: [],
    weaponSkinLoadout: {},
  })),
  setAccountWeaponSkinLoadout: vi.fn(async () => ({
    completedQuestIds: [],
    mechChromaIds: [],
    weaponSkinIds: [],
    weaponSkinLoadout: {},
  })),
  setCharacterHotbarLayout: vi.fn(async () => {}),
  loadMarketState: vi.fn(async () => null),
  loadMailState: vi.fn(async () => null),
  loadRiftState: vi.fn(async () => null),
  saveMarketState: vi.fn(async () => {}),
  saveMailState: vi.fn(async () => {}),
  saveRiftState: vi.fn(async () => {}),
  releaseCharacterLease: vi.fn(async () => {}),
  heartbeatCharacterLeases: vi.fn(async () => {}),
}));

// A rift floor lands you three yards in front of its way-out beacon, facing away from it.
// A client steering with the camera used to stream its approach heading back over that
// landing, which turned the character round and walked it straight out again.
import { describe, expect, it, vi } from 'vitest';
import { GameServer } from '../../server/game';
import { consumeMovementFramesV2 } from '../../server/movement_input_timeline_v2';
import { isRiftPos } from '../../src/sim/data';
import { descendRift } from '../../src/sim/rift/runs';
import { DUNGEON_ENTRY_FACING_WIRE_VERSION } from '../../src/world_api';
import { bareClient, broadcast, fakeWs, joinServer, lastSnap } from '../helpers/bare_client';

/** One player holding forward with the camera pointed at PI, over a real server and a real
 *  client mirror, with `lagTicks` of delay each way. */
function rig(movementWireVersion: 1 | 2, lagTicks: number) {
  const server = new GameServer();
  const socket = fakeWs();
  const session = joinServer(server, socket, 301, 'Rift Walker', 'warrior', {
    dungeonEntryFacingWireVersion: DUNGEON_ENTRY_FACING_WIRE_VERSION,
    movementWireVersion,
  });
  const { sim } = server;
  const player = sim.entities.get(session.pid);
  if (!player) throw new Error('joined player missing');
  sim.setPlayerLevel(20, session.pid);
  player.facing = Math.PI;
  player.prevFacing = Math.PI;

  const client = bareClient(session.pid);
  const mirror = client as unknown as {
    dungeonEntrySeq: number | null;
    applySnapshot(snapshot: unknown): void;
  };
  let camYaw = Math.PI;
  let clientTick = 0;
  const upstream: string[] = [];
  const downstream: unknown[] = [];

  const step = () => {
    // Client frame: a snapshot lands, the camera follows a forced entry heading, input goes out.
    if (downstream.length > lagTicks) mirror.applySnapshot(downstream.shift());
    const forced = client.consumeDungeonEntryFacing();
    if (forced !== null) camYaw = forced;
    clientTick++;
    upstream.push(
      JSON.stringify({
        t: 'input',
        seq: clientTick,
        ...(movementWireVersion === 2 ? { mv: 2, mt: clientTick, ct: clientTick } : {}),
        mi: { f: 1 },
        facing: camYaw,
        ...(mirror.dungeonEntrySeq === null ? {} : { de: mirror.dungeonEntrySeq }),
      }),
    );
    // Server tick.
    if (upstream.length > lagTicks) server.handleMessage(session, upstream.shift() as string);
    consumeMovementFramesV2(sim, [session]);
    sim.tick();
    broadcast(server);
    downstream.push(structuredClone(lastSnap(socket.sent)));
  };
  const steps = (count: number) => {
    for (let i = 0; i < count; i++) step();
  };
  return {
    sim,
    player,
    pid: session.pid,
    steps,
    turnCamera: (yaw: number) => {
      camYaw = yaw;
    },
  };
}

describe('rift entry with the camera steering', () => {
  for (const wire of [1, 2] as const) {
    for (const lagTicks of [0, 3]) {
      it(`walks into the floor, not back out (movement wire ${wire}, lag ${lagTicks})`, () => {
        const { sim, player, pid, steps, turnCamera } = rig(wire, lagTicks);
        steps(10);
        expect(player.facing).toBeCloseTo(Math.PI, 5);

        sim.enterRift(4242, 20, pid);
        const entryZ = player.pos.z;
        expect(player.facing).toBe(0);
        steps(20);

        expect(isRiftPos(player.pos.x)).toBe(true);
        expect(player.facing).toBeCloseTo(0, 5);
        expect(player.pos.z).toBeGreaterThan(entryZ);

        // The landing heading is a handoff, not a lock: the camera steers again.
        turnCamera(0.5);
        steps(10);
        expect(player.facing).toBeCloseTo(0.5, 5);
      });
    }
  }

  it('does the same on the next floor down', () => {
    const { sim, player, pid, steps, turnCamera } = rig(2, 3);
    sim.enterRift(4242, 20, pid);
    steps(10);
    turnCamera(Math.PI);
    steps(10);
    const inst = sim.riftInstances.find((candidate) => candidate.memberIds.has(pid));
    if (!inst) throw new Error('no rift instance');
    if (!isRiftPos(player.pos.x)) throw new Error('left the rift before the descent');
    inst.descentOpen = true;
    descendRift(sim.ctx, pid);
    expect(inst.floorIndex).toBe(1);
    const entryZ = player.pos.z;
    steps(20);

    expect(isRiftPos(player.pos.x)).toBe(true);
    expect(player.facing).toBeCloseTo(0, 5);
    expect(player.pos.z).toBeGreaterThan(entryZ);
  });
});
