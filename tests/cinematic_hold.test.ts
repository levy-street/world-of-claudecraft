// @vitest-environment happy-dom
// A scripted cinematic's hold on the client (src/game/cinematic_hold.ts over
// src/render/scripted_cinematic_core.ts, drawn by src/ui/cinematic_overlay.ts;
// the first scene is the Masterless Strength's death,
// tests/smith_heart_death_cinematic.test.ts): while a scene plays every
// page layer but the world's canvas and the scene's overlay is hidden (the
// body's CINEMATIC_HOLD_CLASS and its hud.css rule) and every gameplay input
// is swallowed; Escape, a burst of four taps, or a pad's B or Start (on its
// press) skips the scene for this viewer; its end gives the HUD back.

import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import {
  CINEMATIC_HOLD_CLASS,
  cinematicHoldDeps,
  cinematicHoldStep,
  createCinematicHold,
  isCinematicSkipKey,
  padSkipDown,
  padSkipPressed,
} from '../src/game/cinematic_hold';
import {
  beginScriptedScene,
  claimScriptedCinematic,
  releaseScriptedCinematic,
  resetScriptedCinematicForTest,
  scriptedSceneSkipped,
} from '../src/render/scripted_cinematic_core';
import { FINAL_LINES } from '../src/sim/encounters/smith_heart/final_voice';
import {
  CINEMATIC_HINT_SECONDS,
  cinematicOverlayView,
  cinematicSkipHint,
} from '../src/ui/cinematic_overlay';

const P = 'hudChrome.finalBoss.say.';

afterEach(() => {
  resetScriptedCinematicForTest();
  document.body.innerHTML = '';
});

describe('the overlay view', () => {
  it('names the skip for the input in use and clamps the bars', () => {
    expect(cinematicSkipHint(false, false)).toBe('hudChrome.cinematic.skipKey');
    expect(cinematicSkipHint(true, false)).toBe('hudChrome.cinematic.skipTouch');
    expect(cinematicSkipHint(true, true)).toBe('hudChrome.cinematic.skipPad');
    const v = cinematicOverlayView({ bars: 3, subtitle: null, subtitleAlpha: 1 }, false, false);
    expect(v.bars).toBe(1);
    expect(v.subtitleAlpha).toBe(0);
  });

  it('shows the skip hint as the scene opens, then leaves the frame to the film', () => {
    const at = (t: number) =>
      cinematicOverlayView({ bars: 1, subtitle: null, subtitleAlpha: 0, t }, false, false)
        .hintAlpha;
    expect(at(1)).toBe(1);
    expect(at(CINEMATIC_HINT_SECONDS + 0.3)).toBeGreaterThan(0);
    expect(at(CINEMATIC_HINT_SECONDS + 0.3)).toBeLessThan(1);
    expect(at(CINEMATIC_HINT_SECONDS + 1)).toBe(0);
    expect(at(20)).toBe(0);
  });
});

describe('the hold and the skip', () => {
  function page() {
    document.body.innerHTML =
      '<div id="ui">hud</div><div id="nameplates"></div><section id="mobile-controls"></section>';
    let stops = 0;
    const hold = createCinematicHold({
      win: window,
      doc: document,
      stopMoving: () => {
        stops++;
      },
      touch: () => false,
    });
    const play = () => {
      const scene = beginScriptedScene();
      const f = claimScriptedCinematic('test', scene);
      if (!f) throw new Error('no channel');
      f.bars = 1;
      f.subtitle = `${P}death`;
      f.subtitleAlpha = 1;
      return scene;
    };
    return { hold, play, stops: () => stops };
  }

  it('decides start, paint, stop', () => {
    expect(cinematicHoldStep(false, true)).toBe('start');
    expect(cinematicHoldStep(true, true)).toBe('paint');
    expect(cinematicHoldStep(true, false)).toBe('stop');
    expect(cinematicHoldStep(false, false)).toBe('none');
    expect(isCinematicSkipKey('Escape')).toBe(true);
    expect(isCinematicSkipKey('w')).toBe(false);
  });

  it('hides the HUD, swallows input, shows the bars and the subtitle; Escape skips', () => {
    const p = page();
    const scene = p.play();
    p.hold.tick(1);
    expect(p.hold.holding()).toBe(true);
    expect(p.stops()).toBe(1);
    expect(document.body.classList.contains(CINEMATIC_HOLD_CLASS)).toBe(true);
    const overlay = document.querySelector('.cinematic-overlay') as HTMLElement;
    expect(overlay.hidden).toBe(false);
    expect(document.querySelector('.cinematic-subtitle')?.textContent).toBe(FINAL_LINES.death);
    expect(document.querySelector('.cinematic-skip')?.textContent).toBe('Esc: skip');
    // A gameplay key never reaches the game.
    let reached = 0;
    const game = () => {
      reached++;
    };
    document.addEventListener('keydown', game);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '1' }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: '1', bubbles: true }));
    expect(reached).toBe(0);
    // Escape skips: this viewer's scene ends, the HUD is back.
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(p.hold.holding()).toBe(false);
    expect(scriptedSceneSkipped(scene)).toBe(true);
    expect(document.body.classList.contains(CINEMATIC_HOLD_CLASS)).toBe(false);
    expect(overlay.hidden).toBe(true);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: '1', bubbles: true }));
    expect(reached).toBe(1);
    document.removeEventListener('keydown', game);
    p.hold.dispose();
  });

  it('a quick burst of four taps skips (a lone tap does not)', () => {
    const p = page();
    const scene = p.play();
    p.hold.tick(10);
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    expect(p.hold.holding()).toBe(true);
    for (let i = 0; i < 3; i++)
      document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    expect(p.hold.holding()).toBe(false);
    expect(scriptedSceneSkipped(scene)).toBe(true);
    p.hold.dispose();
  });

  it("a pad's B or Start skips on its press, never on a button held from the fight", () => {
    const pad = (b: boolean, start = false) => [
      {
        buttons: Array.from({ length: 17 }, (_, i) => ({
          pressed: (i === 1 && b) || (i === 9 && start),
        })),
      },
    ];
    expect(padSkipDown(pad(true))).toBe(true);
    expect(padSkipDown(pad(false, true))).toBe(true);
    expect(padSkipDown(pad(false))).toBe(false);
    expect(padSkipDown(null)).toBe(false);
    expect(padSkipPressed(true, false)).toBe(true);
    expect(padSkipPressed(true, true)).toBe(false);
  });

  it("lets go at the scene's end and gives the HUD back", () => {
    const p = page();
    p.play();
    p.hold.tick(1);
    expect(p.hold.holding()).toBe(true);
    releaseScriptedCinematic('test');
    p.hold.tick(1.1);
    expect(p.hold.holding()).toBe(false);
    expect(document.body.classList.contains(CINEMATIC_HOLD_CLASS)).toBe(false);
    p.hold.dispose();
  });
});

describe("the hold's stylesheet rule", () => {
  // Every body layer (the HUD, unit and raid frames, nameplates, floating
  // combat text, chat bubbles, toasts, a loot roll window appended to the
  // body) is hidden; only the world's canvas and the scene's own overlay stay.
  const css = readFileSync('src/styles/hud.css', 'utf8');
  it('hides every body child but the canvas and the overlay, over inline styles', () => {
    const flat = css.replace(/\s+/g, ' ');
    expect(flat).toContain(
      `body.${CINEMATIC_HOLD_CLASS} > :not(#game-canvas):not(.cinematic-overlay) { display: none !important; }`,
    );
  });

  it('matches every page layer but the two it spares', () => {
    document.body.innerHTML =
      '<canvas id="game-canvas"></canvas><div id="ui"></div><div id="nameplates"></div>' +
      '<div class="loot-roll"></div><div class="cinematic-overlay"></div>';
    document.body.classList.add(CINEMATIC_HOLD_CLASS);
    const hidden = Array.from(
      document.querySelectorAll(
        `body.${CINEMATIC_HOLD_CLASS} > :not(#game-canvas):not(.cinematic-overlay)`,
      ),
    ).map((e) => e.id || e.className);
    expect(hidden).toEqual(['ui', 'nameplates', 'loot-roll']);
  });
});

describe('the fade and the cut back', () => {
  it('paints the black over the frame and turns the chase camera once as the scene cuts back', () => {
    document.body.innerHTML = '<div id="ui"></div>';
    const input = {
      autorun: true,
      cleared: 0,
      camYaw: 0,
      camDist: 8,
      camPitch: 0.2,
      zoomMax: 22,
      setAutorun(on: boolean) {
        this.autorun = on;
      },
      clearClickMove() {
        this.cleared++;
      },
    };
    let synced: boolean | null = null;
    const hold = createCinematicHold(
      cinematicHoldDeps(input, (on) => {
        synced = on;
      }),
    );
    const scene = beginScriptedScene();
    const f = claimScriptedCinematic('test', scene);
    if (!f) throw new Error('no channel');
    f.bars = 1;
    f.fade = 0.5;
    hold.tick(1);
    // The scene opened: autorun and click-to-move dropped.
    expect(input.autorun).toBe(false);
    expect(input.cleared).toBe(1);
    expect(synced).toBe(false);
    const black = document.querySelector('.cinematic-fade') as HTMLElement;
    expect(black.style.opacity).toBe('0.5');
    // Not cut yet: the camera is left alone.
    expect(input.camYaw).toBe(0);
    f.fade = 1;
    f.returnYaw = 2.5;
    hold.tick(1.1);
    expect(input.camYaw).toBe(2.5);
    // Pulled back so the subject sits at mid distance, never filling the
    // view however close the player stood (within the zoom's own cap), on
    // a shallow pitch so it sits mid frame beyond the player.
    expect(input.camDist).toBe(20);
    expect(input.camPitch).toBe(0.25);
    // Once per scene: the player may turn it again during the fade in.
    input.camYaw = 1;
    hold.tick(1.2);
    expect(input.camYaw).toBe(1);
    expect(black.style.opacity).toBe('1');
    hold.dispose();
  });
});
