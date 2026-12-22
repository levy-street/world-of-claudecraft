// Half a second of slow motion for a big moment (a descent boss's death): the frame
// time the renderer animates with shrinks, then eases back to normal. The sim is never
// slowed, so nothing about a fight changes. The clock comes from the caller.
//
// Pure (RENDER_PURE_CORES): no three.js, no DOM, no clock.

export class SlowMotion {
  private from = Number.NEGATIVE_INFINITY;
  private holdMs = 0;
  private easeMs = 0;
  private slowest = 1;

  /** Play at `scale` for `holdMs`, then ease back over `easeMs`. */
  start(now: number, holdMs: number, easeMs: number, scale: number): void {
    this.from = now;
    this.holdMs = holdMs;
    this.easeMs = Math.max(1, easeMs);
    this.slowest = Math.min(1, Math.max(0.05, scale));
  }

  /** What to multiply this frame's time by. */
  scaleAt(now: number): number {
    const t = now - this.from;
    if (t < 0 || t >= this.holdMs + this.easeMs) return 1;
    if (t <= this.holdMs) return this.slowest;
    const back = (t - this.holdMs) / this.easeMs;
    return this.slowest + (1 - this.slowest) * back * back;
  }
}

/** The one the renderer reads each frame. */
export const slowMotion = new SlowMotion();
