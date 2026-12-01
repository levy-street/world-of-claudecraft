// The Masterless Strength's death cinematic, the world's half (the owner's
// script of 2026-11-24; src/render/smith_heart_fx/final_death_core.ts,
// painted by final_death_fx.ts, hosted by final_fx.ts; the camera, the
// channel, the hold and the sim's half are tests/smith_heart_death_cinematic.
// test.ts):
//   - the timeline's beats in order, about 25 s, timed to the two clips;
//   - the four veins going out one by one, fire, storm, stone, frost, each
//     altar dying to an ember and staying dark;
//   - the metal cooling white-hot, red, cold grey, and the ash after;
//   - the crystal torn out at the tear, hanging, then flown up and NORTH;
//   - the broken stone: a fixed plan that lands and stays, thinned on the
//     low tier;
//   - every sound a shipped sample on a beat inside the scene;
//   - the clock: a death, a dev replay, neither;
//   - the rig: the corpse kneels (its Kneel clip is its death clip) and no
//     glow fade fights the skin;
//   - FinalFx over a fake world: a death seen live plays the scene (the
//     altars dark one by one, the crystal flown, the skin written cold), a
//     body first seen long dead shows the cold husk and no scene, a dev
//     replay on the living body kneels it and stands it back up with its own
//     look, a replay over the corpse plays it again; the low tier sheds only
//     its named doubles.

import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { SFX_FIXED_CATALOG_KEYS } from '../src/game/sfx_manifest.generated';
import {
  MASTERLESS_STRENGTH_CLIPS,
  SMITH_HEART_BOSS_LOOKS,
} from '../src/render/characters/smith_heart_boss_looks';
import { gfxInternalsForTest, sharedUniforms } from '../src/render/gfx';
import { materialProgramSignature } from '../src/render/prewarm_policy';
import { resetScriptedCinematicForTest } from '../src/render/scripted_cinematic_core';
import {
  clearHeartArrivalLightForTest,
  heartArrivalDeathT,
  heartArrivalVein,
} from '../src/render/smith_heart/heart_arrival_light_core';
import {
  clearHeartFinalMemoryForTest,
  heartFinalDarkness,
} from '../src/render/smith_heart/heart_final_core';
import { heartSealSlotKey, observeHeartSealMask } from '../src/render/smith_heart/heart_seal_core';
import { FinalFx } from '../src/render/smith_heart_fx';
import { DEATH_SECONDARY_LAYERS } from '../src/render/smith_heart_fx/entrance_budget_core';
import { FINAL_BODY_GESTURES } from '../src/render/smith_heart_fx/final_body_core';
import { attachFinalBodyRoot } from '../src/render/smith_heart_fx/final_body_root';
import {
  DEATH_COOL,
  DEATH_CROWN_CRACK,
  DEATH_CROWN_LAND,
  DEATH_CROWN_SPLIT,
  DEATH_DARK,
  DEATH_DEBRIS,
  DEATH_EMBER,
  DEATH_EMBER_SHOT,
  DEATH_END,
  DEATH_FACE,
  DEATH_FADE,
  DEATH_FLIGHT,
  DEATH_GONE,
  DEATH_HOVER_AT,
  DEATH_KNEE_STRIKE,
  DEATH_LAUNCH,
  DEATH_OUT_ORDER,
  DEATH_REPLAY_SECONDS,
  DEATH_RETURN,
  DEATH_RISE,
  DEATH_SOUNDS,
  DEATH_TEAR,
  DEATH_VOICE,
  deathAltarLevel,
  deathAsh,
  deathBeatCrossed,
  deathCrownShardAt,
  deathCrystal,
  deathCrystalPoint,
  deathDebrisAt,
  deathDebrisKept,
  deathEmberLight,
  deathKneel,
  deathSceneTime,
  deathSkyFlareLen,
  deathTemper,
  deathVeinOutAt,
} from '../src/render/smith_heart_fx/final_death_core';
import {
  DEATH_RENT,
  deathShaftGlow,
  deathShaftOnHusk,
} from '../src/render/smith_heart_fx/final_death_rent_core';
import { FINAL_BOSS } from '../src/render/smith_heart_fx/final_fx_core';
import { colossusRockMaterial } from '../src/render/smith_heart_fx/final_kit_shapes';
import { HEART_ROOM } from '../src/sim/content/smith_heart_layout';
import { DUNGEONS, instanceOrigin } from '../src/sim/data';
import {
  SMITH_HEART_AWAKE_BIT,
  SMITH_HEART_PORTAL_BIT,
  SMITH_HEART_SEAL_FULL,
} from '../src/sim/encounters/smith_heart';
import { FINAL_DEV_CUES } from '../src/sim/encounters/smith_heart/final_ids';
import type { Entity, SimEvent } from '../src/sim/types';
import type { IWorld } from '../src/world_api';

describe("the death cinematic's timeline", () => {
  it('runs its beats in order, about 25 seconds', () => {
    const beats = [
      0,
      DEATH_KNEE_STRIKE,
      deathVeinOutAt(0),
      deathVeinOutAt(3),
      DEATH_DARK,
      DEATH_FACE,
      DEATH_VOICE[0].at,
      DEATH_COOL.from,
      DEATH_COOL.red,
      DEATH_COOL.grey,
      DEATH_TEAR,
      DEATH_HOVER_AT,
      DEATH_LAUNCH,
      DEATH_GONE,
      DEATH_RETURN,
      DEATH_EMBER_SHOT,
      DEATH_EMBER.on,
      DEATH_EMBER.out,
      DEATH_RISE,
      DEATH_CROWN_LAND,
      DEATH_FADE.out,
      DEATH_FADE.black,
      DEATH_FADE.cut,
      DEATH_FADE.in,
      DEATH_END,
    ];
    for (let i = 1; i < beats.length; i++)
      expect(beats[i], `beat ${i}`).toBeGreaterThan(beats[i - 1]);
    expect(DEATH_END).toBeGreaterThanOrEqual(23);
    expect(DEATH_END).toBeLessThanOrEqual(32);
    // The last ray breathes: six to eight seconds from the crystal gone to black.
    expect(DEATH_FADE.black - DEATH_GONE).toBeGreaterThanOrEqual(6);
    expect(DEATH_FADE.black - DEATH_GONE).toBeLessThanOrEqual(8.5);
  });

  it('says its lines over the face and the heart, one after the other, inside the scene', () => {
    const [first, second] = DEATH_VOICE;
    expect(first.moment).toBe('death');
    expect(second.moment).toBe('deathDoor');
    expect(first.at).toBeGreaterThan(DEATH_FACE);
    // One voice at a time (src/game/voice.ts queues): the second waits for
    // the first clip to end, and starts with the heart torn free.
    expect(second.at).toBeGreaterThanOrEqual(first.at + first.seconds);
    expect(second.at).toBeGreaterThanOrEqual(DEATH_TEAR);
    expect(second.at + second.seconds).toBeLessThan(DEATH_END);
  });

  it('puts the four veins out one by one, fire, storm, stone, frost, to an ember', () => {
    expect([...DEATH_OUT_ORDER]).toEqual(['heat', 'breath', 'hammer', 'quench']);
    for (let i = 0; i < 4; i++) {
      const v = DEATH_OUT_ORDER[i];
      const at = deathVeinOutAt(i);
      expect(deathAltarLevel(at - 0.01, v)).toBe(1);
      // A last flare as it goes...
      expect(deathAltarLevel(at + 0.02, v)).toBeGreaterThan(1);
      // ...out before the next one goes, and dark from then on.
      expect(deathAltarLevel(at + 0.6, v)).toBeLessThan(0.1);
      expect(deathAltarLevel(DEATH_END + 100, v)).toBeLessThan(0.1);
      // The ones still to go burn on.
      for (let j = i + 1; j < 4; j++) expect(deathAltarLevel(at + 0.1, DEATH_OUT_ORDER[j])).toBe(1);
    }
  });

  it('cools the metal white-hot, then red, then cold grey stone that stays', () => {
    const hot = deathTemper(3, false);
    expect(hot.glow).toBeGreaterThan(1.6);
    expect(hot.white).toBeGreaterThan(0.9);
    expect(hot.grey).toBe(0);
    const red = deathTemper(DEATH_COOL.red, false);
    expect(red.red).toBeGreaterThan(0.9);
    expect(red.white).toBeLessThan(0.05);
    expect(red.glow).toBeLessThan(hot.glow);
    const cold = deathTemper(DEATH_COOL.grey + 0.5, false);
    expect(cold.grey).toBeCloseTo(1, 2);
    expect(cold.glow).toBeLessThan(0.05);
    // Dead stone: no glow at all once cold (never a lit husk).
    expect(deathTemper(DEATH_COOL.grey, false).glow).toBe(0);
    expect(deathTemper(DEATH_END + 600, false).glow).toBe(0);
    // The corpse stays cold long after; a replay gives the model back.
    expect(deathTemper(DEATH_END + 600, false).grey).toBe(1);
    expect(deathTemper(DEATH_END, true)).toEqual({ glow: 1, white: 0, red: 0, grey: 0 });
    // Embers off the red, ash after.
    expect(deathAsh(3).embers).toBe(0);
    expect(deathAsh(DEATH_COOL.red).embers).toBeGreaterThan(0.5);
    expect(deathAsh(DEATH_COOL.grey + 2).ash).toBeGreaterThan(0.5);
  });

  it('tears the crystal out, hangs it, then flies it up and to the north (+z)', () => {
    expect(deathCrystal(DEATH_TEAR - 0.1).shown).toBe(false);
    expect(deathCrystal(DEATH_TEAR - 0.1).halo).toBeGreaterThan(0);
    expect(deathCrystal(DEATH_TEAR + 0.05).shown).toBe(true);
    const hung = deathCrystal(DEATH_HOVER_AT + 0.5);
    expect(hung.lift).toBeCloseTo(1, 2);
    expect(hung.flight).toBe(0);
    const chest = { x: 10, y: 8, z: 20 };
    const at = (t: number) => deathCrystalPoint(t, chest, deathCrystal(t), { x: 0, y: 0, z: 0 });
    const hang = at(DEATH_LAUNCH - 0.01);
    expect(hang.y).toBeGreaterThan(chest.y + 5);
    let prev = hang;
    for (let t = DEATH_LAUNCH + 0.1; t < DEATH_GONE; t += 0.1) {
      const p = at(t);
      expect(p.y).toBeGreaterThan(prev.y);
      expect(p.z).toBeGreaterThan(prev.z);
      expect(p.x).toBe(chest.x);
      prev = p;
    }
    expect(deathCrystal(DEATH_GONE - 0.001).flight).toBeGreaterThan(0.99);
    expect(prev.z - chest.z).toBeGreaterThan(DEATH_FLIGHT.north * 0.8);
    expect(deathCrystal(DEATH_GONE).shown).toBe(false);
  });

  it('fires a beat once, only for a scene seen crossing it', () => {
    expect(deathBeatCrossed(0.6, 0.7, 0.65)).toBe(true);
    expect(deathBeatCrossed(0.7, 0.8, 0.65)).toBe(false);
    expect(deathBeatCrossed(-1, 0.7, 0.65)).toBe(false);
    expect(deathBeatCrossed(5, 6, 0.65)).toBe(false);
    expect(deathKneel(DEATH_KNEE_STRIKE)).toBeGreaterThan(0.5);
  });
});

describe('the broken stone', () => {
  it('is a fixed plan that lands on the floor and stays there', () => {
    for (const p of DEATH_DEBRIS) {
      const landed = deathDebrisAt(p, 6, 5);
      expect(landed.y).toBe(-5);
      expect(landed.scale).toBe(p.size);
      expect(deathDebrisAt(p, 600, 5).scale).toBe(p.size);
    }
    expect(deathDebrisAt(DEATH_DEBRIS[0], -1, 5).scale).toBe(0);
  });

  it('keeps every piece on a detail tier and a share of them on the low tier', () => {
    const all = DEATH_DEBRIS.filter((_, i) => deathDebrisKept(i, 1)).length;
    const low = DEATH_DEBRIS.filter((_, i) => deathDebrisKept(i, 0.35)).length;
    expect(all).toBe(DEATH_DEBRIS.length);
    expect(low).toBeGreaterThan(0);
    expect(low).toBeLessThan(all);
  });

  it("draws the broken stone in the body rocks' own program", () => {
    const a = colossusRockMaterial('a');
    const b = colossusRockMaterial('b');
    expect(materialProgramSignature(a)).toBe(materialProgramSignature(b));
    a.dispose();
    b.dispose();
  });
});

describe("the death's sounds and clock", () => {
  it('every sound is a shipped raid sample on a beat inside the scene', () => {
    const keys = new Set<string>(SFX_FIXED_CATALOG_KEYS);
    for (const s of DEATH_SOUNDS) {
      expect(keys.has(s.key), s.key).toBe(true);
      expect(s.at).toBeGreaterThanOrEqual(0);
      expect(s.at).toBeLessThan(DEATH_END);
    }
  });

  it('runs off a death, off a dev replay on a living body, or not at all', () => {
    expect(deathSceneTime(10, 7, -1, true)).toBe(3);
    expect(deathSceneTime(0.05, 0.05 - DEATH_END - 1, -1, true)).toBeGreaterThan(DEATH_END);
    expect(deathSceneTime(10, -1, 8, false)).toBe(2);
    expect(deathSceneTime(10, -1, 10 - DEATH_REPLAY_SECONDS - 0.1, false)).toBe(-1);
    expect(deathSceneTime(10, -1, -1, false)).toBe(-1);
  });
});

describe('the rig', () => {
  const look = SMITH_HEART_BOSS_LOOKS.smith_heart_masterless_strength;

  it('kneels as it dies (its Kneel clip, shipped), in every stance it can die in', () => {
    expect(MASTERLESS_STRENGTH_CLIPS).toContain('Kneel');
    expect(look.clips.death).toBe('Kneel');
    for (const phase of Object.values(look.phaseClips ?? {}))
      expect(phase.clips.death).toBe('Kneel');
  });

  it('never fades its own glow on death (the cinematic writes its cooling skin)', () => {
    expect(look.glowPulses?.deathFade).toBeUndefined();
  });
});

describe('FinalFx plays the death cinematic', () => {
  afterEach(() => {
    clearHeartArrivalLightForTest();
    clearHeartFinalMemoryForTest();
    resetScriptedCinematicForTest();
    sharedUniforms.uTime.value = 0;
  });

  function setup(reduced = false) {
    const o = instanceOrigin(DUNGEONS.smith_heart.index, 0);
    const key = heartSealSlotKey(o.x, o.z);
    const entities = new Map<number, Entity>();
    const mk = (id: number, kind: Entity['kind'], templateId: string, x: number, z: number) =>
      ({
        id,
        kind,
        templateId,
        name: templateId,
        pos: { x, y: 0, z },
        prevPos: { x, y: 0, z },
        facing: 0.6,
        scale: 1,
        hp: 100,
        maxHp: 100,
        dead: false,
        inCombat: false,
        auras: [],
        castingAbility: null,
        castRemaining: 0,
        castTotal: 0,
      }) as unknown as Entity;
    const me = mk(1, 'player', 'warrior', o.x + HEART_ROOM.x - 30, o.z + HEART_ROOM.z - 30);
    const boss = mk(2, 'mob', FINAL_BOSS, o.x + HEART_ROOM.x, o.z + HEART_ROOM.z);
    entities.set(me.id, me);
    entities.set(boss.id, boss);
    const world = { entities, player: me, playerId: me.id } as unknown as IWorld;
    const scene = new THREE.Scene();
    // A stand-in for the boss's view: one mesh in the model's emissive
    // material, in the scene (a live view).
    const skinMat = new THREE.MeshStandardMaterial({ name: 'Mat_Heat' });
    skinMat.emissive.setRGB(1, 1, 1);
    skinMat.emissiveIntensity = 2;
    skinMat.color.setRGB(0.5, 0.4, 0.3);
    const view = new THREE.Group();
    view.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), skinMat));
    scene.add(view);
    attachFinalBodyRoot(view);
    const sent: string[] = [];
    let shakes = 0;
    const fx = new FinalFx(
      scene,
      () => 0,
      world,
      undefined,
      () => reduced,
      () => {
        shakes++;
      },
      (_id, g) => sent.push(g),
    );
    sharedUniforms.uTime.value = 3000;
    observeHeartSealMask(
      key,
      SMITH_HEART_SEAL_FULL | SMITH_HEART_PORTAL_BIT | SMITH_HEART_AWAKE_BIT,
      3000,
    );
    const step = (seconds: number) => {
      for (let i = 0; i < Math.round(seconds * 20); i++) {
        sharedUniforms.uTime.value += 0.05;
        fx.update(0.05);
      }
    };
    const cue = (): SimEvent => ({
      type: 'spellfx',
      sourceId: boss.id,
      targetId: boss.id,
      school: 'arcane',
      fx: 'nova',
      ability: FINAL_DEV_CUES.deathReplay,
    });
    return { scene, fx, boss, sent, key, step, cue, skinMat, shakes: () => shakes };
  }

  const shown = (scene: THREE.Scene, name: string) => {
    const o = scene.getObjectByName(name);
    let v = !!o;
    for (let p: THREE.Object3D | null | undefined = o; p; p = p.parent) v = v && p.visible;
    return v;
  };

  it('a death seen live puts the veins out, cools the body grey and flies the heart', () => {
    const s = setup();
    s.step(1);
    expect(shown(s.scene, 'smithHeartFinalDeath')).toBe(false);
    s.boss.dead = true;
    s.step(3.3);
    // White-hot as it falls.
    expect(s.skinMat.emissiveIntensity).toBeGreaterThan(2 * 1.5);
    // Fire went out first; frost still burns.
    expect(heartArrivalVein(s.key, 'heat')).toBeLessThan(0.1);
    expect(heartArrivalVein(s.key, 'quench')).toBe(1);
    // The scene's clock handed to the interior (the ridges' last light reads it).
    expect(heartArrivalDeathT(s.key)).toBeGreaterThan(3);
    expect(heartArrivalDeathT(s.key)).toBeLessThan(3.7);
    s.step(DEATH_DARK + 0.1 - 3.3);
    for (const v of DEATH_OUT_ORDER) expect(heartArrivalVein(s.key, v), v).toBeLessThan(0.1);
    // Cold grey stone by the tear.
    s.step(DEATH_TEAR + 0.2 - (DEATH_DARK + 0.1));
    expect(s.skinMat.emissiveIntensity).toBeLessThan(0.2);
    // The crystal flies with its tail.
    s.step(DEATH_LAUNCH + 0.5 - (DEATH_TEAR + 0.2));
    expect(shown(s.scene, 'smithHeartDeathTail')).toBe(true);
    s.step(DEATH_END + 0.5 - (DEATH_LAUNCH + 0.5));
    expect(shown(s.scene, 'smithHeartDeathTail')).toBe(false);
    // The scene over: no clock left for the ridges (the fight's floor as it is).
    expect(heartArrivalDeathT(s.key)).toBe(-1);
    // The room's heart gone dark with it; the husk's stone lies there; the
    // skin stays cold on the corpse.
    expect(heartFinalDarkness(s.key, sharedUniforms.uTime.value)).toBe(1);
    expect(shown(s.scene, 'smithHeartDeathDebris')).toBe(true);
    s.step(5);
    expect(s.skinMat.emissiveIntensity).toBeLessThan(0.2);
    s.fx.dispose();
    // Disposed: the model's own look given back.
    expect(s.skinMat.emissiveIntensity).toBe(2);
  });

  it('thuds the camera at its beats, never under reduced motion', () => {
    for (const reduced of [false, true]) {
      const s = setup(reduced);
      s.step(0.5);
      s.boss.dead = true;
      s.step(DEATH_LAUNCH + 0.3);
      if (reduced) expect(s.shakes()).toBe(0);
      else expect(s.shakes()).toBeGreaterThan(3);
      expect(shown(s.scene, 'smithHeartDeathTail')).toBe(true);
      s.fx.dispose();
    }
  });

  it('a body first seen long dead shows the cold husk and none of the scene', () => {
    const s = setup();
    s.boss.dead = true;
    s.step(2);
    expect(shown(s.scene, 'smithHeartDeathTail')).toBe(false);
    expect(s.skinMat.emissiveIntensity).toBeLessThan(0.2);
    s.fx.dispose();
  });

  it('a dev replay on the living body kneels it, plays, and gives it back whole', () => {
    const s = setup();
    s.step(1);
    expect(s.fx.handleEvent(s.cue())).toBe(true);
    s.step(DEATH_LAUNCH + 0.4);
    expect(s.sent).toContain(FINAL_BODY_GESTURES.kneel);
    expect(shown(s.scene, 'smithHeartDeathTail')).toBe(true);
    const kneelAt = s.sent.lastIndexOf(FINAL_BODY_GESTURES.kneel);
    s.step(DEATH_REPLAY_SECONDS + 1);
    expect(s.sent.lastIndexOf(FINAL_BODY_GESTURES.stand)).toBeGreaterThan(kneelAt);
    expect(shown(s.scene, 'smithHeartFinalDeath')).toBe(false);
    expect(heartFinalDarkness(s.key, sharedUniforms.uTime.value)).toBe(0);
    expect(s.skinMat.emissiveIntensity).toBe(2);
    expect(s.boss.dead).toBe(false);
    s.fx.dispose();
  });

  it('a dev replay over the corpse plays the whole scene again', () => {
    const s = setup();
    s.step(0.5);
    s.boss.dead = true;
    s.step(DEATH_END + 2);
    expect(shown(s.scene, 'smithHeartDeathTail')).toBe(false);
    expect(s.fx.handleEvent(s.cue())).toBe(true);
    s.step(3);
    expect(heartArrivalVein(s.key, 'heat')).toBeLessThan(0.1);
    expect(heartArrivalVein(s.key, 'quench')).toBe(1);
    expect(s.skinMat.emissiveIntensity).toBeGreaterThan(3);
    s.fx.dispose();
  });

  it('plays every beat on the low tier and sheds only its named doubles', () => {
    const restore = gfxInternalsForTest.overrideSettings({ tier: 'low' });
    try {
      const s = setup();
      s.step(0.5);
      s.boss.dead = true;
      s.step(DEATH_LAUNCH + 1.4);
      expect(shown(s.scene, 'smithHeartDeathTail')).toBe(true);
      for (const layer of DEATH_SECONDARY_LAYERS) expect(shown(s.scene, layer), layer).toBe(false);
      s.fx.dispose();
    } finally {
      restore();
    }
  });

  it('the full tier draws its doubles in their windows', () => {
    const s = setup();
    s.step(0.5);
    s.boss.dead = true;
    s.step(DEATH_LAUNCH + 0.5);
    expect(shown(s.scene, DEATH_SECONDARY_LAYERS[0])).toBe(true);
    s.step(DEATH_GONE + 0.05 - (DEATH_LAUNCH + 0.5));
    expect(shown(s.scene, DEATH_SECONDARY_LAYERS[1])).toBe(true);
    s.fx.dispose();
  });
});

describe('the last ray (the ending after the crystal leaves)', () => {
  it('swings the sky light from the crystal onto the husk once the crystal is gone', () => {
    expect(deathShaftOnHusk(DEATH_GONE - 0.1)).toBe(0);
    expect(deathShaftOnHusk(DEATH_GONE + 1.2)).toBe(1);
    // Dimmed off the husk's front while the camera is close on the ember,
    // whole again for the ray and the wide.
    expect(deathShaftGlow(DEATH_EMBER.on + 0.3)).toBeLessThan(0.3);
    expect(deathShaftGlow(DEATH_RETURN + 0.5)).toBeCloseTo(1, 5);
    expect(deathShaftGlow(DEATH_RISE + 1.5)).toBeCloseTo(1, 5);
    // The breach stays open (and its light falling) until the fade.
    expect(DEATH_RENT.close).toBeGreaterThanOrEqual(DEATH_FADE.out);
    expect(DEATH_RENT.gone).toBeLessThanOrEqual(DEATH_END);
  });

  it('kindles one last ember in the hollow chest, flickers, flares once and dies', () => {
    expect(deathEmberLight(DEATH_EMBER.on - 0.01)).toBe(0);
    expect(deathEmberLight(DEATH_EMBER.on + 0.5)).toBeGreaterThan(0.3);
    let lo = 1;
    let hi = 0;
    for (let t = DEATH_EMBER.on + 0.35; t < DEATH_EMBER.flare - 0.2; t += 0.02) {
      lo = Math.min(lo, deathEmberLight(t));
      hi = Math.max(hi, deathEmberLight(t));
    }
    expect(hi - lo).toBeGreaterThan(0.15);
    expect(deathEmberLight(DEATH_EMBER.flare)).toBeGreaterThanOrEqual(hi * 0.95);
    expect(deathEmberLight(DEATH_EMBER.out)).toBe(0);
    // It lives inside the close shot on the chest.
    expect(DEATH_EMBER.on).toBeGreaterThan(DEATH_EMBER_SHOT);
    expect(DEATH_EMBER.out).toBeLessThan(DEATH_RISE);
  });

  it("cracks a shard off the crown that falls and lies where it struck, on the ending's one sound", () => {
    const drop = 15;
    expect(deathCrownShardAt(DEATH_CROWN_CRACK - 0.01, drop).scale).toBe(0);
    const tremble = deathCrownShardAt(DEATH_CROWN_CRACK + 0.2, drop);
    expect(tremble.scale).toBeGreaterThan(0);
    expect(Math.abs(tremble.y)).toBeLessThan(1e-9);
    expect(deathCrownShardAt(DEATH_CROWN_LAND, drop).y).toBeCloseTo(-drop, 5);
    expect(deathCrownShardAt(DEATH_CROWN_LAND + 2, drop).y).toBeCloseTo(-drop, 5);
    // Falling with gravity's curve: slow off the crown, fast at the floor.
    const a = deathCrownShardAt(DEATH_CROWN_CRACK + DEATH_CROWN_SPLIT + 0.25, drop).y;
    const b = deathCrownShardAt(DEATH_CROWN_LAND - 0.05, drop).y;
    expect(-a).toBeLessThan(drop * 0.15);
    expect(-b).toBeGreaterThan(drop * 0.85);
    // The strike is the only sound after the crystal has gone, and an
    // existing sample.
    const late = DEATH_SOUNDS.filter((s) => s.at > DEATH_GONE);
    expect(late.map((s) => [s.at, s.where])).toEqual([[DEATH_CROWN_LAND, 'crown']]);
    expect(SFX_FIXED_CATALOG_KEYS as readonly string[]).toContain(late[0].key);
    // It strikes during the rise, before the fade.
    expect(DEATH_CROWN_LAND).toBeGreaterThan(DEATH_RISE);
    expect(DEATH_CROWN_LAND).toBeLessThan(DEATH_FADE.out);
  });
});

describe('the veins going out', () => {
  it('burst off each altar as a column of its colour, never a thin ground ring', () => {
    // From high over the room a thin ring round an altar's statue read as a
    // target marker round a figure: the altar's last light is a flash and a
    // column of its colour only.
    const src = readFileSync('src/render/smith_heart_fx/final_death_fx.ts', 'utf8');
    const from = src.indexOf("// Each vein's last light");
    const to = src.indexOf('// The cooling stone cracks', from);
    expect(from).toBeGreaterThan(-1);
    const block = src.slice(from, to);
    expect(block).not.toContain('shockRing');
    expect(block).toContain('h.flash(x, y + 12, z');
  });
});

describe("the sky's flare", () => {
  it('is spent before the last ray (its sprite never veils the low shots)', () => {
    expect(DEATH_GONE - 0.15 + deathSkyFlareLen()).toBeLessThan(DEATH_RETURN);
    expect(deathSkyFlareLen()).toBeGreaterThan(0.2);
  });
});

describe('the cold ash', () => {
  it('keeps a floor in proportion to the stone, so a face turned from every light reads as stone', () => {
    // The kneel turns the right foot's sole (one broad flat face) to a
    // camera behind the body: with no light on it, it read as a black slab.
    const src = readFileSync('src/render/smith_heart_fx/final_death_ash_shader.ts', 'utf8');
    expect(src).toContain('diffuseColor.rgb * (0.12 * uFinalAshMix)');
  });
});
