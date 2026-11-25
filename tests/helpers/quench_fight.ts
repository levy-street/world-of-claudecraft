// A Guardian of the Quench fight over a REAL Sim (tests/smith_heart_quench*.
// test.ts): a claim of the Smith's Heart, a few players placed on the Frozen
// Lake, and the handles the quench tests read.

import { SMITH_HEART_DUNGEON } from '../../src/sim/content/smith_heart';
import { BUILTIN_WORLD, DUNGEONS, instanceOrigin } from '../../src/sim/data';
import { displacePlayerForDev } from '../../src/sim/dev/dev_displace';
import { handleSmithHeartDevChat } from '../../src/sim/dev/smith_heart_dev';
import {
  QUENCH_AURAS,
  type QuenchFightState,
  quenchGuardian,
} from '../../src/sim/encounters/smith_heart';
import { enterDungeon } from '../../src/sim/instances/dungeons';
import type { InstanceSlot } from '../../src/sim/sim';
import { Sim } from '../../src/sim/sim';
import type { Entity, PlayerClass, SimEvent, WorldContent } from '../../src/sim/types';

const WORLD: WorldContent = { ...BUILTIN_WORLD, camps: [], npcs: {}, groundObjects: [] };

export interface QuenchFight {
  sim: Sim;
  inst: InstanceSlot;
  pids: number[];
  players: Entity[];
  dev: (line: string, pid?: number) => boolean;
  world: (x: number, z: number) => { x: number; z: number };
  local: (e: Entity) => { x: number; z: number };
  put: (e: Entity, x: number, z: number) => void;
  boss: () => Entity;
  state: () => QuenchFightState | null;
  objects: (prefix: string) => Entity[];
  /** A player's cold as the aura carries it (undefined: no bar). */
  cold: (e: Entity) => number | undefined;
  /** Keep the raid alive through the run (the tests measure hits). */
  tick: (n?: number, keepAlive?: boolean) => SimEvent[];
}

/** A claim with `n` warriors (or the given `classes`, by index) on the
 *  Frozen Lake, south of the guardian. */
export function quenchFight(n = 6, seed = 29, classes: PlayerClass[] = []): QuenchFight {
  const sim = new Sim({
    seed,
    playerClass: 'warrior',
    noPlayer: true,
    world: WORLD,
    devCommands: true,
  });
  const pids: number[] = [];
  for (let i = 0; i < n; i++) pids.push(sim.addPlayer(classes[i] ?? 'warrior', `Raider${i + 1}`));
  // Raid-level raiders: a fresh level-1 body's real health is about 100, and
  // any aura landing mid-tick recomputes it back from the 50,000 pinned below,
  // so a mechanic hit right after an aura (Tempering Strike's own blow, after
  // its Rime-Tempered stack) would kill a level-1 tank the raid never fields.
  for (const pid of pids) sim.chat('/dev level 20', pid);
  if (!enterDungeon(sim.ctx, SMITH_HEART_DUNGEON, pids[0])) throw new Error('enter');
  const inst = sim.ctx.instances.find(
    (i) => i.dungeonId === SMITH_HEART_DUNGEON && i.partyKey !== null,
  ) as InstanceSlot;
  const o = instanceOrigin(DUNGEONS[SMITH_HEART_DUNGEON].index, inst.slot);
  const world = (x: number, z: number) => ({ x: o.x + x, z: o.z + z });
  const local = (e: Entity) => ({ x: e.pos.x - o.x, z: e.pos.z - o.z });
  const put = (e: Entity, x: number, z: number) =>
    displacePlayerForDev(sim.ctx, e, o.x + x, o.z + z);
  const players = pids.map((pid) => sim.ctx.entities.get(pid) as Entity);
  // Spread far apart (no huddle) south of the guardian, out of its reach
  // (a raid waits for its pull).
  // They stand on the lake's ice, so her entrance wakes on the first tick
  // (quench_intro.ts): pull with `/dev heart quench pull` or a dev mechanic
  // (both spend it); a proximity pull waits out the scene first.
  players.forEach((p, i) => {
    put(p, 183 + i * 7, -27);
    p.maxHp = 50000;
    p.hp = 50000;
  });
  sim.tick();
  const dev = (line: string, pid = pids[0]) => handleSmithHeartDevChat(sim.ctx, line, pid);
  const boss = () => {
    const b = quenchGuardian(sim.ctx, inst);
    if (!b) throw new Error('no guardian');
    return b;
  };
  const objects = (prefix: string) =>
    inst.objectIds
      .map((id) => sim.ctx.entities.get(id))
      .filter((e): e is Entity => !!e && e.templateId.startsWith(prefix));
  return {
    sim,
    inst,
    pids,
    players,
    dev,
    world,
    local,
    put,
    boss,
    state: () => boss().smithHeartQuench ?? null,
    objects,
    cold: (e) => e.auras.find((a) => a.id === QUENCH_AURAS.cold)?.value,
    tick: (k = 1, keepAlive = true) => {
      const out: SimEvent[] = [];
      for (let i = 0; i < k; i++) {
        if (keepAlive) for (const p of players) if (!p.dead) p.hp = Math.max(p.hp, 40000);
        out.push(...sim.tick());
      }
      return out;
    },
  };
}
