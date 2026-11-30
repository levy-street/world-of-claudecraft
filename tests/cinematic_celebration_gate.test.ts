import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CINEMATIC_CELEBRATION_BEAT,
  CINEMATIC_CELEBRATION_QUIET,
  createCinematicCelebrationGate,
} from '../src/ui/cinematic_celebration_gate';

function gate() {
  const s = { active: false, chimes: 0, shown: [] as string[] };
  const g = createCinematicCelebrationGate({
    play: () => {
      s.chimes++;
    },
    active: () => s.active,
  });
  return { s, g };
}

describe('the cinematic celebration gate', () => {
  it('outside a scene: the banner and the chime come a beat later, as before', () => {
    const { s, g } = gate();
    g.tick(1);
    g.banner(() => s.shown.push('deed'));
    g.chime();
    expect(s.shown).toEqual([]);
    g.tick(1 + CINEMATIC_CELEBRATION_BEAT + 0.01);
    expect(s.shown).toEqual(['deed']);
    expect(s.chimes).toBe(1);
    // The beat is a few frames only.
    expect(CINEMATIC_CELEBRATION_BEAT).toBeLessThanOrEqual(0.15);
  });

  it("the kill's own frame: a scene opening within the beat drops the chime, holds the banner", () => {
    const { s, g } = gate();
    g.tick(1);
    // The kill's events drain before the scene claims the camera.
    g.banner(() => s.shown.push('deed'));
    g.chime();
    s.active = true;
    g.tick(1.016);
    expect(s.chimes).toBe(0);
    expect(s.shown).toEqual([]);
    expect(g.held()).toBe(1);
    s.active = false;
    g.tick(31);
    expect(s.shown).toEqual(['deed']);
    expect(s.chimes).toBe(0);
  });

  it('while a scene plays: no chime, the banners held', () => {
    const { s, g } = gate();
    s.active = true;
    g.tick(1);
    g.banner(() => s.shown.push('deed'));
    g.banner(() => s.shown.push('page'));
    g.chime();
    expect(s.chimes).toBe(0);
    expect(s.shown).toEqual([]);
    expect(g.held()).toBe(2);
  });

  it('as the scene lets go: the held banners show in order, silently, and a quiet follows', () => {
    const { s, g } = gate();
    s.active = true;
    g.tick(1);
    g.banner(() => s.shown.push('deed'));
    g.chime();
    s.active = false;
    g.tick(31);
    expect(s.shown).toEqual(['deed']);
    expect(g.held()).toBe(0);
    expect(s.chimes).toBe(0);
    // An unlock landing with the hand-back (a beat late) does not ring.
    g.tick(31 + CINEMATIC_CELEBRATION_QUIET - 0.1);
    g.chime();
    expect(s.chimes).toBe(0);
    // After the quiet, normal again (a beat later).
    g.tick(31 + CINEMATIC_CELEBRATION_QUIET + 0.1);
    g.chime();
    g.tick(31 + CINEMATIC_CELEBRATION_QUIET + 0.11 + CINEMATIC_CELEBRATION_BEAT);
    expect(s.chimes).toBe(1);
  });

  it('is wired into the HUD for the deed and Reliquary celebrations', () => {
    const hud = readFileSync('src/ui/hud.ts', 'utf8');
    expect(hud).toContain('this.cine.tick(performance.now() / 1000);');
    expect(hud.match(/if \(plan\.playSound\) this\.cine\.chime\(\);/g)?.length).toBe(2);
    expect(hud).toContain(
      "this.cine.banner(() => this.showCelebrationBanner(bannerText, 'deed', 'deed'));",
    );
    expect(hud).toContain(
      "this.cine.banner(() => this.showCelebrationBanner(bannerText, 'deed', 'deed', plan.motion));",
    );
  });
});
