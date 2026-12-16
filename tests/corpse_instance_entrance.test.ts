// The corpse marker's target for a body inside an instance (src/sim/instance_entrance.ts).
// Instances live in a far-off x band, so a ghost whose body lies inside one used to
// see its minimap corpse marker pinned to the rim pointing at that band, nowhere
// useful. The release now binds the corpse to its instance's overworld entrance (the
// dungeon door, or the spot the rift party stepped through its portal), and the
// marker leads there; a world corpse keeps pointing at the body.
import { describe, expect, it } from 'vitest';
import { DUNGEONS, dungeonAt, instanceOrigin, isRiftPos } from '../src/sim/data';
import {
  bindCorpseToInstance,
  corpseRunTarget,
  overworldEntranceAt,
} from '../src/sim/instance_entrance';
import { enterDungeon } from '../src/sim/instances/dungeons';
import { riftInstanceAtPos } from '../src/sim/rift/runs';
import { Sim } from '../src/sim/sim';
import type { Entity } from '../src/sim/types';
import { EMPTY_TEST_WORLD } from './sim_shared';

function makeSim(): Sim {
  return new Sim({ seed: 4417, playerClass: 'warrior', noPlayer: true, world: EMPTY_TEST_WORLD });
}

function killAndRelease(sim: Sim, pid: number): Entity {
  const p = sim.entities.get(pid);
  if (!p) throw new Error('player missing');
  sim.dealDamage(null, p, 999999, false, 'physical', 'test', 'hit');
  expect(p.dead).toBe(true);
  sim.releaseSpirit(pid);
  expect(p.ghost).toBe(true);
  return p;
}

describe('corpse instance entrance', () => {
  it('a dungeon death leads the corpse marker to the dungeon door, not the instance band', () => {
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'CryptFaller');
    expect(enterDungeon(sim.ctx, 'hollow_crypt', pid)).toBe(true);
    const p = killAndRelease(sim, pid);

    // The body itself still lies in the instance band (re-entry revives against it).
    expect(p.corpsePos).not.toBeNull();
    expect(dungeonAt(p.corpsePos?.x ?? 0)?.id).toBe('hollow_crypt');
    const door = DUNGEONS.hollow_crypt.doorPos;
    expect(p.corpseEntrance).toEqual({ x: door.x, z: door.z });
    expect(corpseRunTarget(p)).toEqual({ x: door.x, z: door.z });
  });

  it('a rift death leads the corpse marker to where the party stepped through the portal', () => {
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'RiftFaller');
    sim.setPlayerLevel(20, pid);
    sim.enterRift(4242, 20, pid);
    const inside = sim.entities.get(pid);
    if (!inside) throw new Error('player missing');
    const run = riftInstanceAtPos(sim.ctx, inside.pos);
    if (!run) throw new Error('rift entry failed');
    const p = killAndRelease(sim, pid);

    expect(isRiftPos(p.corpsePos?.x ?? 0)).toBe(true);
    expect(p.corpseEntrance).toEqual({ x: run.returnPos.x, z: run.returnPos.z });
    expect(corpseRunTarget(p)).toEqual({ x: run.returnPos.x, z: run.returnPos.z });
  });

  it('an open-world death keeps the marker on the body', () => {
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'FieldFaller');
    const p = killAndRelease(sim, pid);

    expect(p.corpseEntrance).toBeNull();
    expect(p.corpsePos).not.toBeNull();
    expect(corpseRunTarget(p)).toEqual(p.corpsePos);
  });

  it('a revive clears the entrance with the corpse', () => {
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'Revived');
    expect(enterDungeon(sim.ctx, 'hollow_crypt', pid)).toBe(true);
    const p = killAndRelease(sim, pid);
    expect(p.corpseEntrance).not.toBeNull();

    sim.revivePlayerAt(pid, p.pos, 1);
    expect(p.corpsePos).toBeNull();
    expect(p.corpseEntrance).toBeNull();
    expect(corpseRunTarget(p)).toBeNull();
  });

  it('an interior raid room resolves to its outer walk-up entrance', () => {
    const sim = makeSim();
    const arena = DUNGEONS.nythraxis_boss_arena;
    expect(arena.overworldDoor).toBe(false);
    const inArena = instanceOrigin(arena.index, 0);
    expect(overworldEntranceAt(sim.ctx, -1, inArena)).toEqual({
      x: arena.doorPos.x,
      z: arena.doorPos.z,
    });
    // An open-world spot has no entrance.
    expect(overworldEntranceAt(sim.ctx, -1, { x: 0, z: 0 })).toBeNull();
  });

  it('a ghost saved after a dungeon death rejoins still pointed at the door', () => {
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'CryptRelog');
    expect(enterDungeon(sim.ctx, 'hollow_crypt', pid)).toBe(true);
    killAndRelease(sim, pid);
    const state = sim.serializeCharacter(pid);
    if (!state) throw new Error('serialize failed');

    // The real saved-ghost restore path (Sim.addPlayer with a saved state).
    const restored = makeSim();
    const rid = restored.addPlayer('warrior', 'CryptRelog', { state });
    const p = restored.entities.get(rid);
    if (!p) throw new Error('restore failed');
    expect(p.ghost).toBe(true);
    expect(dungeonAt(p.corpsePos?.x ?? 0)?.id).toBe('hollow_crypt');
    const door = DUNGEONS.hollow_crypt.doorPos;
    expect(p.corpseEntrance).toEqual({ x: door.x, z: door.z });
  });

  it('binds a hand-set ghost whose claim is gone to the door', () => {
    const sim = makeSim();
    const pid = sim.addPlayer('warrior', 'Relogger');
    const p = sim.entities.get(pid);
    if (!p) throw new Error('player missing');
    // A saved ghost whose dungeon claim no longer exists: the claim id is gone,
    // but the door is still the way back.
    const origin = instanceOrigin(DUNGEONS.hollow_crypt.index, 0);
    p.dead = true;
    p.ghost = true;
    p.corpsePos = { x: origin.x, y: 0, z: origin.z };
    bindCorpseToInstance(sim.ctx, p);
    expect(p.corpseInstanceId).toBeNull();
    const door = DUNGEONS.hollow_crypt.doorPos;
    expect(p.corpseEntrance).toEqual({ x: door.x, z: door.z });
  });
});
