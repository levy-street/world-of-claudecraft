import type { RiftBossKitView, RiftKitEffectView } from '../sim/rift/rift_boss_kit/types';
import type { SimEvent } from '../sim/types';

interface MirroredEffect {
  effect: RiftKitEffectView;
  expiresAtMs: number;
}

/** Client-side clock mirror of the authoritative ranked-rift boss kit view
 *  (the personal `riftBossKit` event): every snapshot replaces the last, and
 *  each effect's `remaining` counts down locally between snapshots, the same
 *  way the Hoard cue mirror does. */
export class RiftBossKitMirror {
  private view: Omit<RiftBossKitView, 'effects'> | null = null;
  private effects: MirroredEffect[] = [];
  private cache: RiftBossKitView | null = null;
  private cacheAtMs = -1;

  constructor(private readonly nowMs: () => number) {}

  apply(event: SimEvent): void {
    if (event.type !== 'riftBossKit') return;
    const now = this.nowMs();
    this.cacheAtMs = -1;
    if (!event.view) {
      this.clear();
      return;
    }
    const { effects, ...rest } = event.view;
    this.view = rest;
    this.effects = effects.map((effect) => ({
      effect,
      expiresAtMs: now + effect.remaining * 1000,
    }));
  }

  /** Drop the fight: the mirrored rift floor was reset. */
  clear(): void {
    this.view = null;
    this.effects = [];
    this.cache = null;
    this.cacheAtMs = -1;
  }

  /** The live view, timers counted down to now. One object per frame time, so
   *  several per-frame readers share it. */
  current(): RiftBossKitView | null {
    if (!this.view) return null;
    const now = this.nowMs();
    if (this.cacheAtMs === now && this.cache) return this.cache;
    this.cache = {
      ...this.view,
      effects: this.effects.map(({ effect, expiresAtMs }) => ({
        ...effect,
        remaining: Math.max(0, (expiresAtMs - now) / 1000),
      })),
    };
    this.cacheAtMs = now;
    return this.cache;
  }
}
