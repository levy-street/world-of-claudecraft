// Who stands in a scripted cinematic's frame (src/render/cinematic_cast_core.ts,
// called by the renderer once a frame after its entity views are placed):
// while a scene plays for this viewer, every player model (its own and every
// raider's), every pet or summon, and the dungeon's exit portal are hidden,
// as are the renderer's player-facing overlays; the subject (the boss) and
// the world stay. Nothing is touched when no scene plays.

import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import {
  applyCinematicCast,
  type CinematicCastEntity,
  cinematicHidesEntity,
  cinematicHidesNow,
} from '../src/render/cinematic_cast_core';
import {
  beginScriptedScene,
  claimScriptedCinematic,
  resetScriptedCinematicForTest,
} from '../src/render/scripted_cinematic_core';
import { heartExitOpen, heartExitSinceShown } from '../src/render/smith_heart/heart_portal_core';

afterEach(() => resetScriptedCinematicForTest());

const boss: CinematicCastEntity = {
  kind: 'mob',
  templateId: 'heart_masterless_strength',
  ownerId: null,
};
const viewer: CinematicCastEntity = { kind: 'player', templateId: 'warrior', ownerId: null };
const raider: CinematicCastEntity = { kind: 'player', templateId: 'mage', ownerId: null };
const pet: CinematicCastEntity = { kind: 'mob', templateId: 'hunter_pet_wolf', ownerId: 7 };
const exit: CinematicCastEntity = { kind: 'object', templateId: 'dungeon_exit', ownerId: null };
const altar: CinematicCastEntity = { kind: 'object', templateId: 'sh_altar_heat', ownerId: null };

describe('the cast decision', () => {
  it('hides players, their pets and summons, and the exit; keeps the boss and the room', () => {
    expect(cinematicHidesEntity(viewer)).toBe(true);
    expect(cinematicHidesEntity(raider)).toBe(true);
    expect(cinematicHidesEntity(pet)).toBe(true);
    expect(cinematicHidesEntity({ ...pet, ownerId: 0 })).toBe(true);
    expect(cinematicHidesEntity(exit)).toBe(true);
    expect(cinematicHidesEntity(boss)).toBe(false);
    expect(cinematicHidesEntity(altar)).toBe(false);
    expect(cinematicHidesEntity({ kind: 'mob', templateId: 'x' })).toBe(false);
  });
});

describe('the pass', () => {
  const world = new Map<number, CinematicCastEntity>([
    [1, viewer],
    [2, raider],
    [3, pet],
    [4, exit],
    [5, boss],
    [6, altar],
  ]);
  const views = () =>
    new Map<number, { group: { visible: boolean } }>(
      [...world.keys()].map((id) => [id, { group: { visible: true } }]),
    );

  it('touches nothing while no scene plays', () => {
    const v = views();
    const reticle = { visible: true };
    expect(applyCinematicCast(v, (id) => world.get(id), [reticle])).toBe(0);
    for (const x of v.values()) expect(x.group.visible).toBe(true);
    expect(reticle.visible).toBe(true);
  });

  it('while a scene plays, hides the cast and the overlays and keeps the subject', () => {
    const f = claimScriptedCinematic('test', beginScriptedScene());
    expect(f?.active).toBe(true);
    if (f) f.weight = 1;
    const v = views();
    const reticle = { visible: true };
    const rings = { visible: true };
    expect(applyCinematicCast(v, (id) => world.get(id), [reticle, rings, null])).toBe(4);
    expect(v.get(1)?.group.visible).toBe(false);
    expect(v.get(2)?.group.visible).toBe(false);
    expect(v.get(3)?.group.visible).toBe(false);
    expect(v.get(4)?.group.visible).toBe(false);
    expect(v.get(5)?.group.visible).toBe(true);
    expect(v.get(6)?.group.visible).toBe(true);
    expect(reticle.visible).toBe(false);
    expect(rings.visible).toBe(false);
  });

  it('gives the players back on the fade in after the cut, the exit still shut', () => {
    const f = claimScriptedCinematic('test', beginScriptedScene());
    // Cut back to the chase camera (no scripted weight), the fade coming up.
    if (f) f.weight = 0;
    const v = views();
    const reticle = { visible: true };
    applyCinematicCast(v, (id) => world.get(id), [reticle]);
    for (const [id, e] of world) {
      const exit = e.kind === 'object' && e.templateId === 'dungeon_exit';
      expect(v.get(id)?.group.visible, `entity ${id}`).toBe(!exit);
    }
    // The overlays (reticle, rings, markers) wait for the scene to let go.
    expect(reticle.visible).toBe(false);
  });
});

describe("the Heart's aftermath: Captain Thessaly never stands in the scene", () => {
  // The sim brings her in once the scene's seconds have run
  // (sim/encounters/smith_heart/final_aftermath.ts); a client whose scene runs
  // behind still keeps her out of every shot, and until the scene lets go.
  const thessaly: CinematicCastEntity = {
    kind: 'npc',
    templateId: 'heart_captain_thessaly_husk',
    ownerId: null,
  };
  const otherNpc: CinematicCastEntity = {
    kind: 'npc',
    templateId: 'heart_captain_thessaly',
    ownerId: null,
  };

  it('hides her, and no other NPC', () => {
    expect(cinematicHidesEntity(thessaly)).toBe(true);
    expect(cinematicHidesEntity(otherNpc)).toBe(false);
  });

  it('keeps her out through the fade in after the cut, and gives her back once it lets go', () => {
    expect(cinematicHidesNow(thessaly)).toBe(false);
    const f = claimScriptedCinematic('test', beginScriptedScene());
    if (f) f.weight = 1;
    expect(cinematicHidesNow(thessaly)).toBe(true);
    if (f) f.weight = 0;
    expect(cinematicHidesNow(thessaly)).toBe(true);
    expect(cinematicHidesNow(viewer)).toBe(false);
    resetScriptedCinematicForTest();
    expect(cinematicHidesNow(thessaly)).toBe(false);
  });
});

describe("the Heart's own exit portal (its funnel and light column)", () => {
  it('stays shut while the scene plays and whirls open only once it hands back', () => {
    // Opened by the kill 10 s ago, but the scene is still playing: shut.
    expect(heartExitSinceShown(10, true, 0)).toBe(-1);
    // The scene handed back 0.5 s ago: opening from that moment, not from the kill.
    expect(heartExitSinceShown(30, false, 0.5)).toBe(0.5);
    expect(heartExitOpen(heartExitSinceShown(30, false, 0.5))).toBeLessThan(1);
    // No scene ever played here (a raid that skipped it, or another room): as before.
    expect(heartExitSinceShown(3, false, Number.POSITIVE_INFINITY)).toBe(3);
    // Never opened: shut either way.
    expect(heartExitSinceShown(-1, false, 5)).toBe(-1);
  });

  it('is wired into the room so the scene can never show it', () => {
    const src = readFileSync('src/render/smith_heart/heart_interior.ts', 'utf8');
    expect(src).toMatch(
      /portals\.update\(\s*stage,\s*hop,\s*hopSide,\s*heartExitSinceShown\(view\.exitSince, scene, now - sceneSeenAt\),\s*scene,?\s*\)/,
    );
    expect(src).toContain('const scene = scriptedCinematic().active;');
  });
});

describe('residue outside the view groups', () => {
  it("drops a hidden player's floor contact blob while a scene plays (every tier)", () => {
    expect(cinematicHidesNow(raider)).toBe(false);
    const f = claimScriptedCinematic('test', beginScriptedScene());
    if (f) f.weight = 1;
    expect(cinematicHidesNow(raider)).toBe(true);
    expect(cinematicHidesNow(pet)).toBe(true);
    expect(cinematicHidesNow(boss)).toBe(false);
    // The renderer's blob for each body is planned visible only when the
    // body is drawn and the scene does not hide it.
    const src = readFileSync('src/render/renderer.ts', 'utf8');
    expect(src).toContain(
      'v.group.visible && active.root.visible && charOnScreen && !cinematicHidesNow(e),',
    );
  });
});
