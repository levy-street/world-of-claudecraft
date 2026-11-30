// Celebrations held while a scripted cinematic plays (the Masterless
// Strength's death is the first): the kill itself earns deeds and Reliquary
// pages, and their chime used to ring over the scene's opening and their
// banner over its hand-back. While a scene plays, the achievement chime is
// dropped and every celebration banner is held; when the scene lets go the
// held banners are shown, silently, and a short quiet follows so an unlock
// that lands with the hand-back (a server-side deed a beat late) does not
// ring over the fade in either. The deed itself, its chat line and its
// announcer copy are never touched: only the chime and the banner's moment.
//
// Pure apart from its default scene probe; hud.ts owns one and calls `tick`
// once a frame (handleEvents), `banner` and `chime` from its unlock arms.

import { scriptedCinematic } from '../render/scripted_cinematic_core';

/** Seconds after a scene lets go during which no achievement chime plays. */
export const CINEMATIC_CELEBRATION_QUIET = 2;

export interface CinematicCelebrationGate {
  /** Once a frame: releases the held banners as the scene lets go. */
  tick(nowSec: number): void;
  /** Show `show` now, or hold it until the scene lets go. */
  banner(show: () => void): void;
  /** Ring the achievement chime, unless a scene plays or just let go. */
  chime(): void;
  /** How many banners are held (tests, dev). */
  held(): number;
}

export function createCinematicCelebrationGate(deps: {
  play: () => void;
  active?: () => boolean;
}): CinematicCelebrationGate {
  const active = deps.active ?? (() => scriptedCinematic().active);
  const held: (() => void)[] = [];
  let was = false;
  let now = 0;
  let quietUntil = Number.NEGATIVE_INFINITY;
  return {
    tick(nowSec: number): void {
      now = nowSec;
      const on = active();
      if (was && !on) {
        quietUntil = now + CINEMATIC_CELEBRATION_QUIET;
        for (const show of held.splice(0)) show();
      }
      was = on;
    },
    banner(show: () => void): void {
      if (active()) held.push(show);
      else show();
    },
    chime(): void {
      if (active() || now < quietUntil) return;
      deps.play();
    },
    held: () => held.length,
  };
}
