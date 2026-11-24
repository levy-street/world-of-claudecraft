// @vitest-environment happy-dom
// A scripted cinematic's hold on the client (src/game/cinematic_hold.ts over
// src/render/scripted_cinematic_core.ts, drawn by src/ui/cinematic_overlay.ts;
// the first scene is the Masterless Strength's death,
// tests/smith_heart_death_cinematic.test.ts): while a scene plays the HUD,
// the nameplates and the touch controls are hidden and every gameplay input
// is swallowed; Escape, a burst of four taps, or a pad's B or Start (on its
// press) skips the scene for this viewer; its end gives the HUD back.

import { afterEach, describe, expect, it } from 'vitest';
import {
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
import { cinematicOverlayView, cinematicSkipHint } from '../src/ui/cinematic_overlay';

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
    expect(document.getElementById('ui')?.style.display).toBe('none');
    expect(document.getElementById('mobile-controls')?.style.display).toBe('none');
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
    expect(document.getElementById('ui')?.style.display).toBe('');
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
    expect(document.getElementById('ui')?.style.display).toBe('');
    p.hold.dispose();
  });
});
