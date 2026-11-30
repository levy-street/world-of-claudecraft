// Celebrations held while a scripted cinematic plays (the Masterless
// Strength's death is the first): the kill itself earns deeds and Reliquary
// pages, and their chime used to ring over the scene's opening. The kill's
// events drain in the very frame before the scene claims the camera, so a
// celebration waits a beat (`CINEMATIC_CELEBRATION_BEAT`, a few frames) to see
// whether a scene opens. While a scene plays, the achievement chime is
// dropped and every celebration banner is held; when the scene lets go the
// held banners are shown, silently, and a short quiet follows so an unlock
// that lands with the hand-back (a server-side deed a beat late) does not
// ring over the fade in either. The deed itself, its chat line and its
// announcer copy are never touched: only the chime and the banner's moment.
//
// Pure apart from its default scene probe; hud.ts owns one and calls `tick`
// once a frame (handleEvents), `banner` and `chime` from its unlock arms.

import { scriptedCinematic } from '../render/scripted_cinematic_core';

/** Seconds a celebration waits to see whether a scene opens (the kill's
 *  frame drains before the scene claims the camera). */
export const CINEMATIC_CELEBRATION_BEAT = 0.12;
/** Seconds after a scene lets go during which no achievement chime plays. */
export const CINEMATIC_CELEBRATION_QUIET = 2;

export interface CinematicCelebrationGate {
  /** Once a frame: settles what waited a beat, releases the held banners
   *  as the scene lets go. */
  tick(nowSec: number): void;
  /** Show `show` once the beat has passed with no scene, or hold it until
   *  the scene lets go. */
  banner(show: () => void): void;
  /** Ring the achievement chime once the beat has passed, unless a scene
   *  plays or just let go. */
  chime(): void;
  /** How many banners are held through a scene (tests, dev). */
  held(): number;
}

export function createCinematicCelebrationGate(deps: {
  play: () => void;
  active?: () => boolean;
  /** The beat a celebration waits (0: none, for a host with no scenes). */
  beat?: number;
}): CinematicCelebrationGate {
  const active = deps.active ?? (() => scriptedCinematic().active);
  const beat = deps.beat ?? CINEMATIC_CELEBRATION_BEAT;
  const held: (() => void)[] = [];
  const waiting: { at: number; show: (() => void) | null }[] = [];
  let was = false;
  let now = 0;
  let quietUntil = Number.NEGATIVE_INFINITY;
  const settle = (): void => {
    const on = active();
    while (waiting.length > 0 && (on || now - waiting[0].at >= beat)) {
      const w = waiting.shift();
      if (!w) break;
      if (w.show) {
        if (on) held.push(w.show);
        else w.show();
      } else if (!on && now >= quietUntil) deps.play();
    }
  };
  return {
    tick(nowSec: number): void {
      now = nowSec;
      const on = active();
      if (was && !on) {
        quietUntil = now + CINEMATIC_CELEBRATION_QUIET;
        for (const show of held.splice(0)) show();
      }
      was = on;
      settle();
    },
    banner(show: () => void): void {
      if (active()) held.push(show);
      else if (beat <= 0) show();
      else waiting.push({ at: now, show });
    },
    chime(): void {
      if (active() || now < quietUntil) return;
      if (beat <= 0) deps.play();
      else waiting.push({ at: now, show: null });
    },
    held: () => held.length,
  };
}
