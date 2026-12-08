// The derived, wire-safe view of a live kit fight (pure: no SimContext).
// The offline IWorld read and the per-player wire event both build it here,
// so the two worlds hand the renderer/HUD the same shape.

import type { RiftInstance } from '../types';
import type { RiftBossKitState, RiftBossKitView, RiftKitEffectView } from './types';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function riftBossKitView(inst: RiftInstance, state: RiftBossKitState): RiftBossKitView {
  return {
    instanceId: inst.instanceId,
    bossId: state.bossId,
    boss: state.boss,
    rank: state.rank,
    furyStacks: state.furyStacks,
    effects: state.effects.map(
      (e) =>
        ({
          ...e,
          remaining: round2(Math.max(0, e.remaining)),
          total: round2(e.total),
          ...('copyIds' in e ? { copyIds: [...e.copyIds] } : {}),
          ...('hops' in e ? { hops: [...e.hops] } : {}),
          ...('aStamina' in e
            ? { aStamina: Math.round(e.aStamina), bStamina: Math.round(e.bStamina) }
            : {}),
          ...('threads' in e ? { threads: e.threads.map((t) => ({ ...t })) } : {}),
          ...('skeletonIds' in e
            ? {
                skeletonIds: [...e.skeletonIds],
                livingIds: [...e.livingIds],
                shadeIds: [...e.shadeIds],
              }
            : {}),
          ...('entries' in e ? { entries: e.entries.map((h) => ({ ...h })) } : {}),
          ...('held' in e ? { held: round2(e.held), power: round2(e.power) } : {}),
          ...('lines' in e ? { lines: e.lines.map((l) => ({ ...l })) } : {}),
          ...('pillars' in e ? { pillars: e.pillars.map((p) => ({ ...p })) } : {}),
        }) as RiftKitEffectView,
    ),
  };
}
