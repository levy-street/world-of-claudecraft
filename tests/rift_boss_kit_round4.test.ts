// Ranked-rift boss kits, playtest round 4 (src/sim/rift/rift_boss_kit/):
// Tholaris's corner mirrors and B-rank void shards, Krellun's standing
// tentacles and held corruption, Ossenth's Claw on the boss, Durgan's solo
// notice and closed duel ring, Mavrok's discharge and Cinderfall, Zhyra's
// slowing silk, and the rank damage line every new hit rides.
import { describe, expect, it } from 'vitest';
import { RIFT_KIT_TUNING } from '../src/sim/content/rift/rift_boss_kit_tuning';
import { type FloorProbe, roomCornerAnchors } from '../src/sim/rift/rift_boss_kit/placement';
import type { RiftKitEffectView } from '../src/sim/rift/rift_boss_kit/types';
import type { RiftInstance } from '../src/sim/rift/types';
import type { Sim } from '../src/sim/sim';
import type { Entity, SimEvent } from '../src/sim/types';
import { bossFloor, run, seenKinds } from './util/rift_kit_floor';

function sturdy(e: Entity): void {
  if (e.dead) return;
  if (e.maxHp < 60000) e.maxHp = 60000;
  e.hp = e.maxHp;
}

function hold(sim: Sim, sec: number, keep: Entity[] = []): SimEvent[] {
  const out: SimEvent[] = [];
  for (let i = 0; i < Math.round(sec * 20); i++) {
    for (const e of keep) sturdy(e);
    out.push(...sim.tick(), ...sim.drainEvents());
  }
  return out;
}

function effects<K extends RiftKitEffectView['kind']>(
  inst: RiftInstance,
  kind: K,
): Extract<RiftKitEffectView, { kind: K }>[] {
  return (inst.riftBossKit?.effects.filter((e) => e.kind === kind) ?? []) as Extract<
    RiftKitEffectView,
    { kind: K }
  >[];
}

function force(sim: Sim, inst: RiftInstance, key: string): void {
  if (!inst.riftBossKit) hold(sim, 0.05);
  const st = inst.riftBossKit;
  if (!st) throw new Error('kit not running');
  for (const k of Object.keys(st.timers)) st.timers[k] = k === key ? 0.05 : 999;
  st.busy = null;
  st.spacing = 0;
}

/** A flat open room, half-size 15 x 10, centred on (100, 50). */
function box(): FloorProbe {
  return {
    open: (x, z, r) => Math.abs(x - 100) <= 15 - r && Math.abs(z - 50) <= 10 - r,
    lift: () => 0,
  };
}

describe('Tholaris: the mirrors stand in the corners', () => {
  it('roomCornerAnchors finds one point per corner of the room, inset from the walls', () => {
    // From an off-centre spot the centre is still the room's own.
    const pts = roomCornerAnchors(box(), { x: 92, z: 46 }, 0, {
      bodyRadius: 1,
      inset: 2.5,
      maxReach: 30,
      minReach: 5,
    });
    expect(pts).toHaveLength(4);
    const quadrants = new Set(pts.map((p) => `${Math.sign(p.x - 100)}:${Math.sign(p.z - 50)}`));
    expect(quadrants.size).toBe(4);
    for (const p of pts) {
      expect(box().open(p.x, p.z, 1)).toBe(true);
      // Out in the corner, not a tight ring round the middle.
      expect(Math.hypot(p.x - 100, p.z - 50)).toBeGreaterThan(8);
    }
  });

  it('a real room: the boss and his three copies stand far apart, one per corner', () => {
    const { sim, inst, boss } = bossFloor('rift_boss_arcane', 'C');
    force(sim, inst, 'mirror');
    hold(sim, 0.3, [sim.player, boss]);
    const mirror = effects(inst, 'mirror')[0];
    expect(mirror).toBeDefined();
    const bodies = [boss, ...mirror.copyIds.map((id) => sim.entities.get(id) as Entity)];
    expect(bodies).toHaveLength(4);
    let closest = Infinity;
    for (let i = 0; i < bodies.length; i++)
      for (let j = i + 1; j < bodies.length; j++)
        closest = Math.min(
          closest,
          Math.hypot(bodies[i].pos.x - bodies[j].pos.x, bodies[i].pos.z - bodies[j].pos.z),
        );
    // The old ring put neighbours ~9.9 yd apart; corners are far wider.
    expect(closest).toBeGreaterThan(14);
  });
});

describe('Tholaris: the void shards fall at B (regression)', () => {
  it('a natural rank B fight drops void shards and they hit whoever stands under one', () => {
    const natural = bossFloor('rift_boss_arcane', 'B');
    const events = run(natural.sim, 40, [natural.sim.player, natural.boss]);
    expect(seenKinds(events).has('shard')).toBe(true);
    // The landing is a real hit on a (non-GM) player standing in a circle.
    const { sim, inst } = bossFloor('rift_boss_arcane', 'B', { gm: false });
    force(sim, inst, 'voidShards');
    let shard: Extract<RiftKitEffectView, { kind: 'shard' }> | undefined;
    for (let i = 0; i < 20 && !shard; i++) {
      hold(sim, 0.05, [sim.player]);
      shard = effects(inst, 'shard').find((s) => s.phase === 'falling');
    }
    if (!shard) throw new Error('no shard');
    const at = shard;
    sim.player.pos = { x: at.x, y: sim.player.pos.y, z: at.z };
    const landing = hold(sim, RIFT_KIT_TUNING.voidShards.fallSec + 0.3, [sim.player]);
    sim.player.pos = { x: at.x, y: sim.player.pos.y, z: at.z };
    expect(
      landing.some(
        (e) =>
          e.type === 'damage' &&
          e.targetId === sim.player.id &&
          e.ability === 'Void Shards' &&
          e.amount > 0,
      ),
    ).toBe(true);
  });

  it('rank C keeps only the mirror', () => {
    const { sim, boss } = bossFloor('rift_boss_arcane', 'C');
    const events = run(sim, 40, [sim.player, boss]);
    expect(seenKinds(events).has('shard')).toBe(false);
  });
});
