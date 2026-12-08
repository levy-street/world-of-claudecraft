// The playable races (human, orc, gnome, goblin): the rules table, the body and head each
// race is built from, the visual that sizes them, the creator's model and the wire. A race
// is a look only, so the last block pins that nothing under the sim or the server ever
// reads it. The shipped race files are held to their contract in woc_race_files.test.ts,
// and the fit under armor in woc_race_conform.test.ts.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { decodeDesignCode, encodeDesignCode } from '../src/render/characters/design_code_core';
import { DEFAULT_APPEARANCE, normalizeAppearance } from '../src/render/characters/modular';
import { creationFocusPose, PREVIEW_FRAMING } from '../src/render/characters/preview_framing';
import { CharacterVisual } from '../src/render/characters/visual';
import { WOC_ANATOMY_TOP, wocBaseUrl } from '../src/render/characters/woc_armor_core';
import { WOC_FAR_SHARED_BODY, wocFarPartsKey } from '../src/render/characters/woc_far_bake';
import {
  resolveWocHeadLook,
  WOC_HEAD_BALD_CROWN_MORPH,
  WOC_HEAD_MORPH_KEYS,
  WOC_HEAD_MORPH_RANGE,
  WOC_HEAD_MORPHS,
  WOC_HEAD_NECK_TUCKED_MORPH,
  WOC_HEAD_SLOTS,
  WOC_HEAD_TYPES,
  WOC_PIERCING_PRESETS,
  WOC_RACE_EARS_FOLDED_MORPH,
  WOC_RACE_FACE_SLOTS,
  WOC_RACE_NECK_TUCKED_MORPH,
  WOC_RACE_PIERCINGS_HIDDEN_UNDER_HELM,
  wocHeadBaseNode,
  wocHeadCoreUrl,
  wocHeadLookUrls,
  wocHeadPiercingNode,
  wocHeadPiercingUrl,
  wocHeadTypeForGender,
  wocHeadVariantNodes,
  wocHeadVisibleNodes,
  wocHeadWearsHelm,
  wocRaceFeatureMorph,
} from '../src/render/characters/woc_head_catalog';
import {
  WOC_SKIN_TONE_BAND,
  wocBodySkinRef,
  wocHeadCollarMorphs,
  wocHeadHelmMorphs,
  wocHeadLookFromAppearance,
  wocHeadTintRef,
} from '../src/render/characters/woc_head_look_core';
import {
  WOC_HEAD_TINT_REF_KEY,
  WOC_HEAD_TINT_ROLE_KEY,
  WOC_HEAD_TINT_SURFACE_KEY,
} from '../src/render/characters/woc_head_packs';
import { wocHeadDrawnMorphs } from '../src/render/characters/woc_head_stream_core';
import { wocSkinMaskOf } from '../src/render/characters/woc_head_tint';
import {
  prepareWocRaceBodySurfaces,
  stampWocRaceBody,
  wocRaceBodyOf,
} from '../src/render/characters/woc_race_body';
import {
  parseWocRaceBodyUrl,
  WOC_DEFAULT_RACE,
  WOC_RACE_BODY_PLAIN_MATERIAL,
  WOC_RACE_BODY_SKIN_MATERIAL,
  WOC_RACE_DEFS,
  WOC_RACES,
  type WocRace,
  wocHeadTypeOfLook,
  wocRaceBodySkinRef,
  wocRaceBodyUrl,
  wocRaceBodyUrls,
  wocRaceDrawnHeight,
  wocRaceHeadType,
  wocRaceHeightFactor,
  wocRaceOf,
} from '../src/render/characters/woc_race_core';
import { WOC_RACE_FACE_FITS } from '../src/render/characters/woc_race_face_fit.generated';
import {
  wocHeadWarpCrownRise,
  wocHeadWarpOf,
} from '../src/render/characters/woc_race_head_warp_core';
import {
  WOC_SKIN_MASK_SIZE,
  wocSkinMaskCoverage,
} from '../src/render/characters/woc_skin_mask_core';
import { wocMeshTint, wocTintStrength } from '../src/render/characters/woc_skin_tint_core';
import {
  diffComposedLook,
  RACE_BODY_REBUILD_GAP_MS,
  resetRaceRebuildPacingForTest,
} from '../src/render/live_look_diff';
import type { Entity } from '../src/sim/types';
import { hasTranslation } from '../src/ui/i18n';
import {
  builderCategoriesFor,
  categorySections,
  faceOpeningOf,
  matchSwatch,
  pickOption,
  randomizeFace,
  readFace,
  resetFace,
  setBodyType,
  setColor,
  setRace,
  setShape,
  skinTonesFor,
  stepCategory,
  WOC_BUILDER_CATEGORIES,
  WOC_EYE_COLORS,
  WOC_FACE_RACE_CATEGORIES,
  WOC_GREENSKIN_TONES,
  WOC_HAIR_COLORS,
  WOC_SKIN_TONES,
} from '../src/ui/woc_head_builder_model';
import { APPEARANCE_WIRE_KEYS, sanitizeAppearance } from '../src/world_api/appearance';

const FITS = ['male', 'female'] as const;

describe('the race table', () => {
  it('offers exactly human, orc, gnome and goblin, human first and the default', () => {
    expect(WOC_RACES).toEqual(['human', 'orc', 'gnome', 'goblin']);
    expect(WOC_DEFAULT_RACE).toBe('human');
    expect(Object.keys(WOC_RACE_DEFS).sort()).toEqual([...WOC_RACES].sort());
    for (const race of WOC_RACES) {
      const def = WOC_RACE_DEFS[race];
      expect(def.id).toBe(race);
      expect(def.labelKey).toBe(`auth.wocRace.${race}`);
      expect(hasTranslation(def.labelKey), def.labelKey).toBe(true);
    }
  });

  it('draws a human at the size and height a body always had', () => {
    const human = WOC_RACE_DEFS.human;
    expect(human.bodyScale).toBe(1);
    expect(human.heads).toEqual({ male: 'a', female: 'b' });
    for (const fit of FITS) {
      expect(wocRaceHeightFactor('human', fit)).toBe(1);
      expect(wocRaceDrawnHeight('human', fit)).toBe(1);
    }
  });

  it('makes the gnome and the goblin small and the orc the big one', () => {
    for (const fit of FITS) {
      expect(wocRaceDrawnHeight('gnome', fit)).toBeLessThan(0.8);
      expect(wocRaceDrawnHeight('goblin', fit)).toBeLessThan(0.8);
      expect(
        Math.abs(wocRaceDrawnHeight('gnome', fit) - wocRaceDrawnHeight('goblin', fit)),
      ).toBeLessThan(0.06);
      // the big one: over 4% taller than a human of his fit (his size 1.05; the orc man's head
      // sits low in his shoulders, RACE_FACE_DROP, so his crown adds a touch under nothing)
      expect(wocRaceDrawnHeight('orc', fit)).toBeGreaterThan(1.04);
    }
    // the gnome shares the human's tones, the goblin the orc's
    expect(WOC_RACE_DEFS.gnome.skin).toBe(WOC_RACE_DEFS.human.skin);
    expect(WOC_RACE_DEFS.goblin.skin).toBe(WOC_RACE_DEFS.orc.skin);
    expect(WOC_RACE_DEFS.orc.skin).not.toBe(WOC_RACE_DEFS.human.skin);
  });

  it("gives every race but the human a sculpted face of its own for each body fit, wearing that fit's human hair", () => {
    const seen = new Set<string>();
    for (const race of WOC_RACES) {
      for (const fit of FITS) {
        const type = wocRaceHeadType(race, fit);
        const def = WOC_HEAD_TYPES[type];
        expect(def.fit, `${race} ${fit}`).toBe(fit);
        expect(seen.has(type), type).toBe(false);
        seen.add(type);
        const human = wocHeadTypeForGender(fit);
        expect(def.source, type).toBe(race === 'human' ? undefined : human);
        expect(def.face, type).toBe(race === 'human' ? undefined : true);
        expect(wocHeadWarpOf(type) !== null, type).toBe(race !== 'human');
        if (race === 'human') continue;
        // its own face file and base piece; the human head's hairstyles and facial hair; and
        // the human head's face part variants, every one a shape of the face's own sculpt (no
        // mesh of its own: the morph wocRaceFeatureMorph names)
        expect(wocHeadCoreUrl(type), type).toBe(
          `models/chars/players/woc/head_type_${type}_core.glb`,
        );
        expect(wocHeadCoreUrl(type)).not.toBe(wocHeadCoreUrl(human));
        expect(wocHeadBaseNode(type), type).toBe(`WocHead_${type.toUpperCase()}_base`);
        expect(def.slots.hair, type).toBe(WOC_HEAD_TYPES[human].slots.hair);
        expect(def.slots.beard, type).toBe(WOC_HEAD_TYPES[human].slots.beard);
        for (const slot of WOC_RACE_FACE_SLOTS) {
          expect(def.slots[slot], `${type} ${slot}`).toBe(WOC_HEAD_TYPES[human].slots[slot]);
          expect(def.slots[slot][0].id, `${type} ${slot}`).toBe('default');
          for (const v of def.slots[slot]) {
            expect(wocHeadVariantNodes(type, slot, v.id), `${type} ${slot} ${v.id}`).toEqual([]);
          }
        }
        // its piercings are its human head's, from that head's core
        expect(wocHeadPiercingUrl(type), type).toBe(wocHeadCoreUrl(human));
      }
    }
    // any fit but female is the male head, as every other fit lookup reads it
    expect(wocRaceHeadType('orc', undefined)).toBe(wocRaceHeadType('orc', 'male'));
    expect(wocRaceHeadType('orc', 'junk')).toBe(wocRaceHeadType('orc', 'male'));
  });

  it('reads the drawn height off the head a race wears, times its size', () => {
    for (const race of WOC_RACES) {
      for (const fit of FITS) {
        // the crown the race's reshaped head rises to (none for the human's own)
        const warp = wocHeadWarpOf(wocRaceHeadType(race, fit));
        const top = WOC_ANATOMY_TOP[fit] + (warp ? wocHeadWarpCrownRise(warp) : 0);
        const factor = top / WOC_ANATOMY_TOP[fit];
        expect(wocRaceHeightFactor(race, fit), `${race} ${fit}`).toBeCloseTo(factor, 12);
        expect(wocRaceDrawnHeight(race, fit), `${race} ${fit}`).toBeCloseTo(
          WOC_RACE_DEFS[race].bodyScale * factor,
          12,
        );
      }
    }
    // pinned against the table: a race's head moves its crown a little, never a body's worth
    // (a few percent: the gnome's big head raises it the most, about 7.5%, the orc woman's
    // least, under half a percent, her head drawn 6% under her sculpt's own size; the orc
    // man's head sits 3 cm down into his shoulders, RACE_FACE_DROP, and leaves his crown
    // under the human head's by under 1%, his race's size still standing him taller)
    for (const race of ['orc', 'gnome', 'goblin'] as const) {
      for (const fit of FITS) {
        expect(wocRaceHeightFactor(race, fit), `${race} ${fit}`).toBeGreaterThan(0.99);
        expect(wocRaceHeightFactor(race, fit), `${race} ${fit}`).toBeLessThan(1.1);
      }
    }
    expect(wocRaceHeightFactor('human', 'male')).toBe(1);
    // an orc stands taller than a human of his fit whatever his head's seat
    for (const fit of FITS) {
      expect(wocRaceDrawnHeight('orc', fit), fit).toBeGreaterThan(wocRaceDrawnHeight('human', fit));
    }
  });

  it('reads a race off any look, and a human off none, junk or an inherited name', () => {
    for (const race of WOC_RACES) expect(wocRaceOf({ race })).toBe(race);
    for (const junk of [undefined, null, 7, '', 'elf', 'ORC', 'constructor', 'toString', {}]) {
      expect(wocRaceOf({ race: junk }), String(junk)).toBe('human');
    }
    expect(wocRaceOf(null)).toBe('human');
    expect(wocRaceOf(undefined)).toBe('human');
    expect(wocRaceOf({})).toBe('human');
    // the head a stored look draws is its race's head for the fit
    expect(wocHeadTypeOfLook('female', { race: 'goblin' })).toBe('gb');
    expect(wocHeadTypeOfLook('male', null)).toBe('a');
    expect(wocHeadTypeOfLook('female', { race: 'dragon' })).toBe('b');
  });
});

describe('a race body file', () => {
  it('is named for its race and fit, beside the shared base, and reads back', () => {
    expect(wocRaceBodyUrl('orc', 'male')).toBe('models/chars/players/woc/base_orc_male.glb');
    expect(wocRaceBodyUrl('human', 'female')).toBe(
      'models/chars/players/woc/base_human_female.glb',
    );
    const urls = wocRaceBodyUrls();
    expect(urls).toHaveLength(WOC_RACES.length * FITS.length);
    expect(new Set(urls).size).toBe(urls.length);
    for (const race of WOC_RACES) {
      for (const fit of FITS) {
        const url = wocRaceBodyUrl(race, fit);
        expect(urls).toContain(url);
        expect(parseWocRaceBodyUrl(url)).toEqual({ race, fit });
        expect(parseWocRaceBodyUrl(`/${url}`)).toEqual({ race, fit });
      }
    }
    // the shared base is no race body, and neither is a file of an unknown race
    for (const fit of FITS) expect(parseWocRaceBodyUrl(wocBaseUrl(fit))).toBeNull();
    expect(parseWocRaceBodyUrl('models/chars/players/woc/base_elf_male.glb')).toBeNull();
    expect(parseWocRaceBodyUrl('models/chars/players/woc/armor/male_orc_low.glb')).toBeNull();
  });

  it('carries a measured skin for every race and fit: a real colour, never black or white', () => {
    for (const race of WOC_RACES) {
      for (const fit of FITS) {
        const ref = wocRaceBodySkinRef(race, fit);
        expect(ref).toBe(WOC_RACE_DEFS[race].bodySkin[fit]);
        expect(ref).toHaveLength(3);
        for (const c of ref) {
          expect(c, `${race} ${fit}`).toBeGreaterThan(0.005);
          expect(c, `${race} ${fit}`).toBeLessThan(0.9);
        }
        // skin is warmer than it is blue, on a greenskin too
        expect(ref[0], `${race} ${fit}`).toBeGreaterThan(ref[2]);
      }
    }
  });

  /** A clone of a race body as the loader hands it over: the body node a group of one
   *  skinned mesh per material, named for the node. */
  function bodyClone(): { root: THREE.Group; skin: THREE.SkinnedMesh; cloth: THREE.SkinnedMesh } {
    const root = new THREE.Group();
    const body = new THREE.Group();
    body.name = 'Character_Body';
    const mesh = (name: string, material: string): THREE.SkinnedMesh => {
      const m = new THREE.SkinnedMesh(
        new THREE.BufferGeometry(),
        new THREE.MeshStandardMaterial({ name: material }),
      );
      m.name = name;
      body.add(m);
      return m;
    };
    const skin = mesh('Character_Body_1', WOC_RACE_BODY_SKIN_MATERIAL);
    const cloth = mesh('Character_Body_2', 'plain_body');
    root.add(body);
    return { root, skin, cloth };
  }

  it('is stamped with its race, and its skin mesh alone with the tint role and reference', () => {
    const { root, skin, cloth } = bodyClone();
    expect(wocRaceBodyOf(root)).toBeNull();
    stampWocRaceBody(root, 'goblin', 'female');
    expect(wocRaceBodyOf(root)).toBe('goblin');
    expect(skin.userData[WOC_HEAD_TINT_ROLE_KEY]).toBe('skin');
    expect(skin.userData[WOC_HEAD_TINT_REF_KEY]).toEqual([
      ...wocRaceBodySkinRef('goblin', 'female'),
    ]);
    // a copy: a body never shares the table's own array
    expect(skin.userData[WOC_HEAD_TINT_REF_KEY]).not.toBe(wocRaceBodySkinRef('goblin', 'female'));
    // a body drawn as its file ships it (no skin mask on its map): a plain skin piece
    expect(skin.userData[WOC_HEAD_TINT_SURFACE_KEY]).toBeUndefined();
    expect(cloth.userData[WOC_HEAD_TINT_ROLE_KEY]).toBeUndefined();
    expect(cloth.userData[WOC_HEAD_TINT_REF_KEY]).toBeUndefined();
  });

  /** A parsed race body over one map: a skin quad in the map's left half and a cloth quad in
   *  its right, a skinned mesh each, as the loader splits a two-material mesh. */
  function parsedBody(): {
    root: THREE.Group;
    skin: THREE.SkinnedMesh;
    cloth: THREE.SkinnedMesh;
    map: THREE.Texture;
  } {
    const map = new THREE.Texture();
    const root = new THREE.Group();
    const body = new THREE.Group();
    body.name = 'Character_Body';
    const quad = (name: string, material: string, u0: number, u1: number): THREE.SkinnedMesh => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        'position',
        new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3),
      );
      geometry.setAttribute(
        'uv',
        new THREE.Float32BufferAttribute([u0, 0.25, u1, 0.25, u1, 0.75, u0, 0.75], 2),
      );
      geometry.setIndex([0, 1, 2, 0, 2, 3]);
      const m = new THREE.SkinnedMesh(
        geometry,
        new THREE.MeshStandardMaterial({ name: material, map }),
      );
      m.name = name;
      body.add(m);
      return m;
    };
    const skin = quad('Character_Body_1', WOC_RACE_BODY_SKIN_MATERIAL, 0.125, 0.375);
    const cloth = quad('Character_Body_2', WOC_RACE_BODY_PLAIN_MATERIAL, 0.625, 0.875);
    root.add(body);
    return { root, skin, cloth, map };
  }

  it('is prepared onto ONE material, with what the two said kept as a mask over the map', () => {
    // guards: skin and clothes on a material each were two draws a body (and two more in
    // the shadow pass), where the shared body every character drew before is one
    const { root, skin, cloth, map } = parsedBody();
    expect(wocSkinMaskOf(map)).toBeNull();
    expect(prepareWocRaceBodySurfaces(root)).toBe(true);
    // the clothes draw with the skin's own material from here: the file's merge folds them
    expect(cloth.material).toBe(skin.material);
    expect((skin.material as THREE.Material).name).toBe('skin_body');
    const mask = wocSkinMaskOf(map) as THREE.DataTexture;
    expect(mask).not.toBeNull();
    expect(mask.image.width).toBe(WOC_SKIN_MASK_SIZE);
    expect(mask.image.height).toBe(WOC_SKIN_MASK_SIZE);
    expect(mask.format).toBe(THREE.RedFormat);
    expect(mask.magFilter).toBe(THREE.LinearFilter);
    const data = mask.image.data as Uint8Array;
    const at = (u: number, v: number): number =>
      data[
        Math.floor(v * WOC_SKIN_MASK_SIZE) * WOC_SKIN_MASK_SIZE + Math.floor(u * WOC_SKIN_MASK_SIZE)
      ];
    // skin where the skin quad draws, none where the cloth quad or nothing does
    expect(at(0.25, 0.5)).toBe(255);
    expect(at(0.13, 0.26)).toBe(255);
    expect(at(0.75, 0.5)).toBe(0);
    expect(at(0.5, 0.5)).toBe(0);
    expect(at(0.25, 0.9)).toBe(0);
    // an eighth of the map is skin (a quarter wide, a half tall), a margin's worth over
    expect(wocSkinMaskCoverage(data)).toBeGreaterThan(0.125);
    expect(wocSkinMaskCoverage(data)).toBeLessThan(0.14);
    // once per map: preparing the file again (a graphics change) keeps the mask it has
    expect(prepareWocRaceBodySurfaces(parsedBodyOver(map))).toBe(true);
    expect(wocSkinMaskOf(map)).toBe(mask);
  });

  /** Another parse of the same file: new meshes over the SAME map. */
  function parsedBodyOver(map: THREE.Texture): THREE.Group {
    const again = parsedBody();
    for (const mesh of [again.skin, again.cloth]) {
      (mesh.material as THREE.MeshStandardMaterial).map = map;
    }
    return again.root;
  }

  it('is stamped on the body surface once prepared, every mesh that draws its material', () => {
    const { root, skin, cloth } = parsedBody();
    prepareWocRaceBodySurfaces(root);
    stampWocRaceBody(root, 'orc', 'male');
    for (const mesh of [skin, cloth]) {
      expect(mesh.userData[WOC_HEAD_TINT_ROLE_KEY]).toBe('skin');
      expect(mesh.userData[WOC_HEAD_TINT_SURFACE_KEY]).toBe('body');
      expect(mesh.userData[WOC_HEAD_TINT_REF_KEY]).toEqual([...wocRaceBodySkinRef('orc', 'male')]);
    }
    const tint = wocMeshTint(
      {
        name: skin.name,
        role: skin.userData[WOC_HEAD_TINT_ROLE_KEY],
        ref: skin.userData[WOC_HEAD_TINT_REF_KEY],
        surface: skin.userData[WOC_HEAD_TINT_SURFACE_KEY],
      },
      'oa',
    );
    expect(tint).toEqual({
      role: 'skin',
      ref: [...wocRaceBodySkinRef('orc', 'male')],
      surface: 'body',
    });
    if (!tint) throw new Error('a prepared race body tints');
    // always on: only the shared body's suit is switched off under an under-armor atlas
    expect(wocTintStrength(tint, 'underArmor')).toBe(1);
    expect(wocTintStrength(tint, 'suit')).toBe(1);
  });

  it('leaves a body it cannot mask exactly as parsed', () => {
    // no skin surface at all (a fixture's one-material body)
    const plain = parsedBody();
    (plain.skin.material as THREE.Material).name = 'body';
    const before = plain.cloth.material;
    expect(prepareWocRaceBodySurfaces(plain.root)).toBe(false);
    expect(plain.cloth.material).toBe(before);
    expect(wocSkinMaskOf(plain.map)).toBeNull();
    // a skin surface with no map
    const bare = parsedBody();
    (bare.skin.material as THREE.MeshStandardMaterial).map = null;
    expect(prepareWocRaceBodySurfaces(bare.root)).toBe(false);
    expect(bare.cloth.material).not.toBe(bare.skin.material);
    // clothes painted on another map keep their own material (and stay outside the mask)
    const split = parsedBody();
    (split.cloth.material as THREE.MeshStandardMaterial).map = new THREE.Texture();
    expect(prepareWocRaceBodySurfaces(split.root)).toBe(true);
    expect(split.cloth.material).not.toBe(split.skin.material);
  });

  it('tints its skin by that stamp at full strength under any armor, and never its clothes', () => {
    const { root, skin, cloth } = bodyClone();
    stampWocRaceBody(root, 'orc', 'male');
    const facts = (mesh: THREE.Mesh) => ({
      name: mesh.name,
      role: mesh.userData[WOC_HEAD_TINT_ROLE_KEY],
      ref: mesh.userData[WOC_HEAD_TINT_REF_KEY],
      armorPart: false,
    });
    const tint = wocMeshTint(facts(skin), 'oa');
    expect(tint).toEqual({ role: 'skin', ref: [...wocRaceBodySkinRef('orc', 'male')] });
    if (!tint) throw new Error('a race body skin tints');
    // no `suit` surface: a class under-armor atlas never switches it off
    expect(wocTintStrength(tint, 'underArmor')).toBe(1);
    expect(wocTintStrength(tint, 'suit')).toBe(1);
    // the clothes are named for the body node's split, which is no skin-bearing node
    expect(wocMeshTint(facts(cloth), 'oa')).toBeNull();
    // the SHARED body, by contrast, keys its own atlas and is off under an under-armor one
    const shared = wocMeshTint({ name: 'Character_Body' }, 'oa');
    expect(shared).toEqual(wocBodySkinRef('oa'));
    if (!shared) throw new Error('the shared body tints');
    expect(wocTintStrength(shared, 'underArmor')).toBe(0);
  });
});

describe('a race head', () => {
  it("draws its own face with the stored hairstyle and facial hair on its fit's human pieces", () => {
    for (const race of WOC_RACES) {
      for (const fit of FITS) {
        const type = wocRaceHeadType(race, fit);
        const human = wocHeadTypeForGender(fit);
        // the hairstyles and beards keep the human head's paint and rows
        expect(wocHeadTintRef(type, 'hair_braid'), type).toEqual(
          wocHeadTintRef(human, 'hair_braid'),
        );
        const look = wocHeadLookFromAppearance(
          { gender: fit, race, headHair: 'long', headBeard: 'boxed', headPiercing: 'full' },
          type,
        );
        const drawn = [...wocHeadVisibleNodes(type, look.look, { helm: false })];
        if (race === 'human') {
          expect(wocHeadTintRef(type, 'skin_head'), type).toEqual(
            wocHeadTintRef(human, 'skin_head'),
          );
          continue;
        }
        // its face's skin maps the tone from its own measured paint and its eyeballs take the
        // eye colour against their own measured reference; its plain paint (teeth, tusks,
        // inner ears) never tints
        const face = WOC_RACE_FACE_FITS[type];
        // (a face whose paint shades its skin in a warmer hue takes the tone in a wider band:
        // the orc and goblin women)
        const band = WOC_HEAD_TYPES[type].opens?.skinBand;
        expect(band === undefined ? 'human band' : band, type).toEqual(
          type === 'ob' || type === 'gb' ? [45, 65] : 'human band',
        );
        // a stated band is a real one, and never the human band restated (that would only cost
        // the face a material and a far group of its own)
        if (band) {
          expect(band.every(Number.isFinite), type).toBe(true);
          expect(0 <= band[0] && band[0] < band[1] && band[1] <= 180, type).toBe(true);
          expect(band, type).not.toEqual([...WOC_SKIN_TONE_BAND]);
        }
        expect(wocHeadTintRef(type, 'skin_head'), type).toEqual({
          role: 'skin',
          ref: [...face.skin],
          ...(band ? { band } : null),
        });
        expect(wocHeadTintRef(type, 'eye_head'), type).toEqual({ role: 'eye', ref: [...face.eye] });
        expect(wocHeadTintRef(type, 'plain_head'), type).toBeNull();
        // its own face, the human hairstyle, beard and piercings picked (the piercings hang
        // from its human head's core, moved onto the face like the hair)
        const T = wocHeadTypeForGender(fit).toUpperCase();
        // (a Type B head has no `long` style: it falls back to the race's own opening one)
        const hair = fit === 'male' ? 'long' : WOC_HEAD_TYPES[type].defaults.hair;
        expect(look.look.hair, type).toBe(hair);
        expect(drawn, type).toEqual([
          `WocHead_${type.toUpperCase()}_base`,
          `WocHead_${T}_hair_${hair}`,
          `WocHead_${T}_beard_boxed`,
          ...WOC_PIERCING_PRESETS.full.map((site) => `WocHead_${T}_piercing_${site}`),
        ]);
        expect(wocHeadLookUrls(type, look.look), type).toContain(wocHeadCoreUrl(human));
      }
    }
  });

  it('opens a fresh character of each race on its own leanings, every pick one the head offers', () => {
    for (const type of ['oa', 'ob', 'ga', 'gb', 'na', 'nb'] as const) {
      const def = WOC_HEAD_TYPES[type];
      for (const slot of WOC_HEAD_SLOTS) {
        expect(
          def.slots[slot].some((v) => v.id === def.defaults[slot]),
          `${type} ${slot}`,
        ).toBe(true);
      }
    }
    // an orc opens on a topknot and a short beard, a goblin on a crest, a gnome on a quiff
    // and a big moustache; every race face opens on its own sculpt as it is (every part its
    // `default`) and no piercing
    expect([WOC_HEAD_TYPES.oa.defaults.hair, WOC_HEAD_TYPES.oa.defaults.beard]).toEqual([
      'topknot',
      'chin',
    ]);
    expect(WOC_HEAD_TYPES.ga.defaults.hair).toBe('mohawk');
    expect(WOC_HEAD_TYPES.na.defaults.beard).toBe('handlebar');
    for (const type of ['oa', 'ob', 'ga', 'gb', 'na', 'nb'] as const) {
      for (const slot of WOC_RACE_FACE_SLOTS) {
        expect(WOC_HEAD_TYPES[type].defaults[slot], `${type} ${slot}`).toBe('default');
      }
      expect(WOC_HEAD_TYPES[type].defaults.piercing, type).toBe('none');
    }
  });

  it("moves a race face's parts by its own shapes: the pick's whole, every other off", () => {
    for (const type of ['oa', 'ob', 'ga', 'gb', 'na', 'nb'] as const) {
      const fit = WOC_HEAD_TYPES[type].fit;
      const race = WOC_RACES.find((r) => wocRaceHeadType(r, fit) === type);
      const variant = (slot: (typeof WOC_RACE_FACE_SLOTS)[number]) =>
        WOC_HEAD_TYPES[type].slots[slot][1].id;
      const picked = {
        headNose: variant('nose'),
        headMouth: variant('mouth'),
        headBrows: variant('brows'),
        headEars: variant('ears'),
        headEyes: variant('eyes'),
      };
      const morphs = wocHeadLookFromAppearance({ gender: fit, race, ...picked }, type).morphs;
      for (const slot of WOC_RACE_FACE_SLOTS) {
        for (const v of WOC_HEAD_TYPES[type].slots[slot]) {
          const name = wocRaceFeatureMorph(slot, v.id);
          if (v.id === 'default') {
            expect(name in morphs, `${type} ${name}`).toBe(false);
            continue;
          }
          expect(morphs[name], `${type} ${name}`).toBe(v.id === variant(slot) ? 1 : 0);
        }
      }
      // the race's own opening (every part `default`: the sculpt as it is): every shape off
      const d = WOC_HEAD_TYPES[type].defaults;
      const plain = wocHeadLookFromAppearance(
        {
          gender: fit,
          race,
          headNose: d.nose,
          headMouth: d.mouth,
          headBrows: d.brows,
          headEars: d.ears,
          headEyes: d.eyes,
        },
        type,
      ).morphs;
      for (const [name, weight] of Object.entries(plain)) {
        if (name.startsWith('WR_')) expect(weight, `${type} ${name}`).toBe(0);
      }
    }
    // a human head carries no race part shape
    const human = wocHeadLookFromAppearance(
      { gender: 'male', race: 'human', headNose: 'broad' },
      'a',
    );
    expect(Object.keys(human.morphs).some((name) => name.startsWith('WR_'))).toBe(false);
    expect(wocRaceFeatureMorph('nose', 'broad')).toBe('WR_Nose_broad');
    expect(wocRaceFeatureMorph('brows', 'soft_arch')).toBe('WR_Brows_soft_arch');
  });

  it("folds a race face's ears under a helm and tucks its neck under a collar, apart", () => {
    expect(WOC_RACE_EARS_FOLDED_MORPH).toBe('WR_Ears_folded');
    expect(WOC_RACE_NECK_TUCKED_MORPH).toBe('WR_Neck_tucked');
    const folded = WOC_RACE_EARS_FOLDED_MORPH;
    const tucked = WOC_RACE_NECK_TUCKED_MORPH;
    for (const type of ['oa', 'ob', 'ga', 'gb', 'na', 'nb'] as const) {
      const fit = WOC_HEAD_TYPES[type].fit;
      const race = WOC_RACES.find((r) => wocRaceHeadType(r, fit) === type);
      const ears = WOC_HEAD_TYPES[type].slots.ears[1].id;
      const state = wocHeadLookFromAppearance({ gender: fit, race, headEars: ears }, type);
      const picked = wocRaceFeatureMorph('ears', ears);
      // bare, the ears stand as picked and the neck as sculpted; both shapes are carried, off,
      // so every name the face drives is in the set the far bake reads back
      expect([state.morphs[folded], state.morphs[tucked]], type).toEqual([0, 0]);
      expect(state.morphs[picked], type).toBe(1);
      expect(wocHeadDrawnMorphs(state, state.look, false, false), type).toEqual(state.morphs);
      const restingEars = (m: Record<string, number>) =>
        WOC_HEAD_TYPES[type].slots.ears
          .filter((v) => v.id !== 'default')
          .every((v) => m[wocRaceFeatureMorph('ears', v.id)] === 0);
      // a helm folds the ears (every ear shape at rest) and leaves the neck to the collar
      const helmed = wocHeadDrawnMorphs(state, state.look, true, false);
      expect([helmed[folded], helmed[tucked]], type).toEqual([1, 0]);
      expect(restingEars(helmed), type).toBe(true);
      // a collar with the head bare (a robe's back collar) tucks the neck, the ears untouched,
      // but for a face whose neck clears that collar as sculpted (it then waits for a hood)
      const bareTuck = WOC_HEAD_TYPES[type].opens?.untuckedUnderBareCollar ? 0 : 1;
      const collared = wocHeadDrawnMorphs(state, state.look, false, true);
      expect([collared[folded], collared[tucked], collared[picked]], type).toEqual([
        0,
        bareTuck,
        1,
      ]);
      // a hood (a helm and a collar at once) does both
      const hooded = wocHeadDrawnMorphs(state, state.look, true, true);
      expect([hooded[folded], hooded[tucked]], type).toEqual([1, 1]);
      // ...and nothing else of the face moves for either (the crown is the hairstyle's own),
      // but for a slider the face states a floor for under headgear (the goblin man's jaw:
      // WocHeadOpening.underHelm), held to it at the least
      const floors = Object.fromEntries(
        Object.entries(WOC_HEAD_TYPES[type].opens?.underHelm ?? {}).map(([k, v]) => [
          WOC_HEAD_MORPHS[k as keyof typeof WOC_HEAD_MORPHS],
          v,
        ]),
      );
      for (const [name, weight] of Object.entries(state.morphs)) {
        if (name === WOC_HEAD_BALD_CROWN_MORPH || name === folded || name === tucked) continue;
        if (name.startsWith('WR_Ears_')) continue;
        const floor = floors[name];
        expect(hooded[name], `${type} ${name}`).toBe(
          floor === undefined ? weight : Math.max(weight, floor),
        );
        // a collar alone holds nothing
        expect(collared[name], `${type} ${name}`).toBe(weight);
      }
      // the rule a portrait taking the helm off writes is the same one
      expect(wocHeadHelmMorphs(type, state.look, false)[picked], type).toBe(1);
      // (under a hood every race face tucks; with the hair out, as its face states)
      expect(wocHeadCollarMorphs(type, true, false), type).toEqual({ [tucked]: bareTuck });
      expect(wocHeadCollarMorphs(type, true, true), type).toEqual({ [tucked]: 1 });
    }
    // a human head's ears are pieces fitted inside its armour: nothing folds; its neck tucks
    // by the same rule under its own name (woc_head_neck_tuck.ts makes it), only under a hood
    // or a helm with a collar (a robe's collar with the hair out leaves it as it is)
    const human = wocHeadLookFromAppearance({ gender: 'male', race: 'human' }, 'a');
    const humanHooded = wocHeadDrawnMorphs(human, human.look, true, true);
    expect(folded in humanHooded || tucked in humanHooded).toBe(false);
    expect(humanHooded[WOC_HEAD_NECK_TUCKED_MORPH]).toBe(1);
    expect(wocHeadDrawnMorphs(human, human.look, false, true)[WOC_HEAD_NECK_TUCKED_MORPH]).toBe(0);
    expect(wocHeadCollarMorphs('a', true, true)).toEqual({ [WOC_HEAD_NECK_TUCKED_MORPH]: 1 });
    expect(wocHeadCollarMorphs('a', true, false)).toEqual({ [WOC_HEAD_NECK_TUCKED_MORPH]: 0 });
  });

  it('reads a race look with nothing stored as the race face opens, the same everywhere', () => {
    // a race look missing its picks and its face sliders (a partial record): the race's own
    // opening hair and beard, and its sculpt's own jaw, not a human's swept hair and 0.65 chin
    const orc = normalizeAppearance({ gender: 'male', race: 'orc' });
    expect([orc.headHair, orc.headBeard]).toEqual(['topknot', 'chin']);
    expect(orc.headShape.chinWidth).toBe(0);
    expect(normalizeAppearance({ gender: 'male' }).headShape.chinWidth).toBe(0.65);
    // a stored value is kept, whatever the race
    const narrowed = normalizeAppearance({
      gender: 'male',
      race: 'orc',
      headShape: { ...orc.headShape, chinWidth: 0.4 },
    });
    expect(narrowed.headShape.chinWidth).toBe(0.4);
    // the face builder reads the same rest...
    expect(readFace({ gender: 'female', race: 'goblin' }).headShape.chinWidth).toBe(0);
    expect(readFace({ gender: 'female', race: 'goblin' }).headHair).toBe(
      WOC_HEAD_TYPES.gb.defaults.hair,
    );
    // ...and a design code leaves a race chin at rest unwritten and brings it back at rest,
    // while a moved one round-trips as moved
    for (const chin of [0, 0.65]) {
      const look = normalizeAppearance({
        ...orc,
        headShape: { ...orc.headShape, chinWidth: chin },
      });
      const code = encodeDesignCode(look);
      expect(code.includes('chinWidth'), `chin ${chin}`).toBe(chin !== 0);
      const back = decodeDesignCode(code);
      if (!back.ok) throw new Error('the code decodes');
      expect(back.coerced, `chin ${chin}`).toEqual([]);
      expect(back.appearance.headShape.chinWidth, `chin ${chin}`).toBe(chin);
    }
  });

  it("resets and rolls a race face's chin about its own sculpt, a human's about 0.65", () => {
    const chinOf = (look: ReturnType<typeof readFace>) => {
      const slider = categorySections('face', look).find(
        (s) => s.kind === 'slider' && s.target === 'chinWidth',
      );
      if (!slider || slider.kind !== 'slider') throw new Error('the face page has a chin');
      return slider;
    };
    const human = readFace({ gender: 'male' });
    const orc = setRace(human, 'orc');
    // the slider shows the width (1 less the stored softness): a reset goes where the head opens
    expect(chinOf(human).def).toBeCloseTo(1 - WOC_HEAD_MORPH_RANGE.chinWidth.def, 6);
    expect(chinOf(orc).def).toBeCloseTo(1, 6);
    // Random rolls up to 60% of the way to either end from there: an orc's chin between its own
    // jaw and 60% narrower (often its own), a human's about its authored chin
    let seed = 7;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const orcChins = Array.from({ length: 40 }, () => randomizeFace(orc, rand).headShape.chinWidth);
    expect(Math.min(...orcChins)).toBe(0);
    expect(Math.max(...orcChins)).toBeLessThanOrEqual(0.6);
    const humanChins = Array.from(
      { length: 40 },
      () => randomizeFace(human, rand).headShape.chinWidth,
    );
    expect(Math.min(...humanChins)).toBeGreaterThan(0.2);
  });

  it("takes a race face's ear piercings off under a helm, its face's kept", () => {
    expect(WOC_RACE_PIERCINGS_HIDDEN_UNDER_HELM).toEqual(['lobe_l', 'lobe_r', 'rim_l', 'rim_r']);
    for (const type of ['oa', 'ob', 'ga', 'gb', 'na', 'nb', 'a', 'b'] as const) {
      const look = { ...WOC_HEAD_TYPES[type].defaults, piercing: 'full' };
      const bare = wocHeadVisibleNodes(type, look, { helm: false });
      const helmed = wocHeadVisibleNodes(type, look, { helm: true });
      for (const site of WOC_PIERCING_PRESETS.full) {
        const node = wocHeadPiercingNode(type, site);
        expect(bare, `${type} ${site}`).toContain(node);
        // an ear's ride an ear the helm folds; a human head's ears fold under nothing, and a
        // race face's nose, lip and brow piercings stay in the hood's opening
        const off = WOC_HEAD_TYPES[type].face === true && /^(lobe|rim)_/.test(site);
        expect(helmed.includes(node), `${type} ${site}`).toBe(!off);
      }
    }
  });

  it('lets every head wear a helm (a race head and its helm are reshaped alike)', () => {
    for (const type of ['a', 'b', 'oa', 'ob', 'ga', 'gb', 'na', 'nb'] as const) {
      expect(wocHeadWearsHelm(type), type).toBe(true);
    }
  });
});

const HEIGHT = 2;

/** A WOC body built without its constructor (the way woc_body_scale.test.ts builds one). */
function harness(woc = true) {
  const root = new THREE.Group();
  const poseWrap = new THREE.Group();
  const model = new THREE.Group();
  poseWrap.add(model);
  root.add(poseWrap);
  const clickProxy = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1));
  clickProxy.scale.set(1, HEIGHT, 1);
  root.add(clickProxy);
  const visual = Object.create(CharacterVisual.prototype) as CharacterVisual;
  Object.assign(visual, {
    def: woc ? { height: HEIGHT, wocCharacter: { fit: 'male' } } : { height: HEIGHT },
    disposed: false,
    baseHeight: HEIGHT,
    bodyScale: 1,
    presentationScale: 1,
    race: 'human',
    raceScale: 1,
    raceHeight: 1,
    raceBodyAwaitedUrl: null,
    raceConform: null,
    // what a pooled rig's reset reads
    turnState: { seeded: true },
    glowPulse: null,
    root,
    model,
    poseWrap,
    clickProxy,
    casters: [],
  });
  return { visual, root, poseWrap, clickProxy };
}

describe('CharacterVisual.setRace', () => {
  it('sizes the pose wrap and reports the drawn height', () => {
    for (const race of ['orc', 'gnome', 'goblin'] as const) {
      const h = harness();
      expect(h.visual.setRace(race)).toBe(true);
      expect(h.poseWrap.scale.toArray()).toEqual([
        WOC_RACE_DEFS[race].bodyScale,
        WOC_RACE_DEFS[race].bodyScale,
        WOC_RACE_DEFS[race].bodyScale,
      ]);
      expect(h.visual.height).toBeCloseTo(HEIGHT * wocRaceDrawnHeight(race, 'male'), 12);
      expect(h.visual.raceDrawnHeight).toBe(wocRaceDrawnHeight(race, 'male'));
      // a repeat is a no-op, so the renderer can call it every frame
      expect(h.visual.setRace(race)).toBe(false);
    }
  });

  it('never touches the pick capsule: every race is targeted at the authored size', () => {
    const h = harness();
    h.visual.setRace('gnome');
    expect(h.clickProxy.scale.toArray()).toEqual([1, HEIGHT, 1]);
    expect(h.root.scale.toArray()).toEqual([1, 1, 1]);
  });

  it('composes with the body size and the presentation scale on the same wrap', () => {
    const h = harness();
    h.visual.setBodyScale(1.05);
    h.visual.setRace('goblin');
    h.visual.setPresentationScale(1.2);
    expect(h.poseWrap.scale.x).toBeCloseTo(1.2 * 1.05 * WOC_RACE_DEFS.goblin.bodyScale, 12);
    // either setter keeps the other two factors
    h.visual.setBodyScale(0.95);
    expect(h.poseWrap.scale.x).toBeCloseTo(1.2 * 0.95 * WOC_RACE_DEFS.goblin.bodyScale, 12);
    expect(h.visual.height).toBeCloseTo(HEIGHT * 0.95 * wocRaceDrawnHeight('goblin', 'male'), 12);
  });

  it('goes back to the authored size when the race does', () => {
    const h = harness();
    h.visual.setRace('orc');
    expect(h.visual.setRace('human')).toBe(true);
    expect(h.poseWrap.scale.toArray()).toEqual([1, 1, 1]);
    expect(h.visual.height).toBe(HEIGHT);
  });

  it('keeps a pooled rig at the race it was built as', () => {
    // a pooled visual is an NPC's or a mob's, handed to the same template again: the body
    // it was built from is still its race's, so its size must be too
    const h = harness();
    h.visual.setRace('gnome');
    h.visual.resetForReuse();
    expect(h.poseWrap.scale.x).toBe(WOC_RACE_DEFS.gnome.bodyScale);
    expect(h.visual.height).toBeCloseTo(HEIGHT * wocRaceDrawnHeight('gnome', 'male'), 12);
  });

  it('never resizes a rig that is not a WOC body', () => {
    const h = harness(false);
    expect(h.visual.setRace('orc')).toBe(false);
    expect(h.poseWrap.scale.toArray()).toEqual([1, 1, 1]);
    expect(h.visual.height).toBe(HEIGHT);
  });

  it('reports no landed body while it draws its own race body', () => {
    const h = harness();
    expect(h.visual.wocRaceBodyLanded()).toBe(false);
    // ...and none while the file it stands in for is still on the wire
    Object.assign(h.visual, { raceBodyAwaitedUrl: wocRaceBodyUrl('orc', 'male') });
    expect(h.visual.wocRaceBodyLanded()).toBe(false);
  });
});

describe('a body standing in for its race body', () => {
  const view = (landed: boolean | null) => ({
    visualKey: 'player_warrior' as string | null,
    helmHidden: false,
    modularAppearance: undefined,
    visual: landed === null ? null : { wocRaceBodyLanded: () => landed },
  });
  const player = { kind: 'player', equippedItems: {}, auras: [] } as unknown as Entity;
  const npc = { kind: 'npc', auras: [] } as unknown as Entity;

  beforeEach(() => resetRaceRebuildPacingForTest());

  it('is rebuilt once its race body is ready, whatever kind of entity wears it', () => {
    for (const e of [player, npc]) {
      resetRaceRebuildPacingForTest();
      const v = view(true);
      diffComposedLook(e, v, 1000);
      expect(v.visualKey, e.kind).toBeNull();
    }
  });

  it('rebuilds a crowd of one race a body at a time, never all in the frame the file lands', () => {
    // guards: a race body file is ready for every body of its race at once (a town of
    // human NPCs, a raid of orcs), and all of them were rebuilt inside that one frame
    const crowd = Array.from({ length: 5 }, () => view(true));
    const rebuilt = () => crowd.filter((v) => v.visualKey === null).length;
    const frame = (now: number) => {
      // a rebuilt body draws its own race body: it reports nothing landed from then on
      for (const v of crowd) {
        if (v.visualKey === null) continue;
        diffComposedLook(player, v, now);
      }
    };
    frame(1000);
    expect(rebuilt()).toBe(1);
    // the frames inside the gap let nobody else through
    frame(1016);
    frame(1000 + RACE_BODY_REBUILD_GAP_MS - 1);
    expect(rebuilt()).toBe(1);
    // ...and each gap after it lets exactly one more
    for (let n = 2; n <= crowd.length; n++) {
      frame(1000 + (n - 1) * RACE_BODY_REBUILD_GAP_MS);
      expect(rebuilt()).toBe(n);
    }
    // a body with nothing landed never takes a turn from one that has
    resetRaceRebuildPacingForTest();
    const waiting = view(false);
    const ready = view(true);
    diffComposedLook(player, waiting, 5000);
    diffComposedLook(player, ready, 5000);
    expect(waiting.visualKey).toBe('player_warrior');
    expect(ready.visualKey).toBeNull();
  });

  it('is left alone until then, and when nothing is built yet', () => {
    const waiting = view(false);
    diffComposedLook(player, waiting);
    expect(waiting.visualKey).toBe('player_warrior');
    const unbuilt = view(null);
    diffComposedLook(player, unbuilt);
    expect(unbuilt.visualKey).toBe('player_warrior');
    // a rig with no such notion (every other visual) never rebuilds
    const other = { ...view(null), visual: {} };
    diffComposedLook(player, other);
    expect(other.visualKey).toBe('player_warrior');
  });
});

describe('the creator: race', () => {
  it('opens the Body Type page on the four races, the stored one checked', () => {
    const [race] = categorySections('bodyType', readFace({ race: 'gnome' }));
    if (race.kind !== 'options') throw new Error('the race picker is an options section');
    expect(race.target).toBe('race');
    expect(race.labelKey).toBe('auth.wocBuilder.section.race');
    expect(hasTranslation('auth.wocBuilder.section.race')).toBe(true);
    expect(race.options.map((o) => o.id)).toEqual(['human', 'orc', 'gnome', 'goblin']);
    expect(race.options.map((o) => o.selected)).toEqual([false, false, true, false]);
  });

  it('opens an untouched look on the skin of the race it is switched to', () => {
    const orc = pickOption(readFace(null), 'race', 'orc');
    expect(orc.race).toBe('orc');
    const [h, s, l] = WOC_RACE_DEFS.orc.defaultSkin;
    expect([orc.skinHue, orc.skinSat, orc.skinLight]).toEqual([h, s, l]);
    // an untouched look follows the race to its own opening hairstyle and beard (an orc's
    // topknot and short beard: woc_head_catalog.ts), and its face draws its own features
    const opens = WOC_HEAD_TYPES.oa.defaults;
    expect([orc.headHair, orc.headBeard]).toEqual([opens.hair, opens.beard]);
    const drawn = resolveWocHeadLook('oa', {
      nose: orc.headNose,
      ears: orc.headEars,
      eyes: orc.headEyes,
    });
    expect([drawn.nose, drawn.ears, drawn.eyes]).toEqual(['default', 'default', 'default']);
    expect(orc.gender).toBe(readFace(null).gender);
    expect(orc.bodyScale).toBe(readFace(null).bodyScale);
    // and straight back: the same untouched look a human always opened on
    expect(setRace(orc, 'human')).toEqual(readFace(null));
    // a gnome shares the human palette but opens on its own tone
    const gnome = setRace(readFace(null), 'gnome');
    expect([gnome.skinHue, gnome.skinSat, gnome.skinLight]).toEqual([
      ...WOC_RACE_DEFS.gnome.defaultSkin,
    ]);
  });

  it('shows a human the whole menu and a race face all of it but the brow colour', () => {
    for (const fit of FITS) {
      expect(builderCategoriesFor({ race: 'human', gender: fit }), fit).toBe(
        WOC_BUILDER_CATEGORIES,
      );
      for (const race of ['orc', 'gnome', 'goblin'] as const) {
        expect(builderCategoriesFor({ race, gender: fit }), `${race} ${fit}`).toBe(
          WOC_FACE_RACE_CATEGORIES,
        );
      }
    }
    // a race face's brows are painted on its sculpt: they keep the paint's colour
    expect(WOC_FACE_RACE_CATEGORIES).toEqual(
      WOC_BUILDER_CATEGORIES.filter((category) => category !== 'browColor'),
    );
    // the menu's arrow keys walk the list the look shows
    const shown = builderCategoriesFor({ race: 'orc', gender: 'male' });
    expect(stepCategory('hairColor', 'ArrowDown', shown)).toBe('piercings');
    expect(stepCategory('hairColor', 'ArrowDown')).toBe('browColor');
  });

  it('keeps every pick the player made across a race switch', () => {
    let a = readFace(null);
    a = setColor(a, 'skin', 200, 0.5, 0.5); // a custom tone, on no palette
    a = setColor(a, 'hair', 6, 0.7, 0.38);
    a = setColor(a, 'eye', 210, 0.6, 0.45);
    a = pickOption(a, 'hair', 'long');
    a = pickOption(a, 'ears', 'large');
    const orc = setRace(a, 'orc');
    expect(orc.race).toBe('orc');
    for (const k of [
      'skinHue',
      'skinSat',
      'skinLight',
      'hairHue',
      'hairSat',
      'hairLight',
      'eyeHue',
      'eyeSat',
      'eyeLight',
      'headHair',
      'headEars',
      'bodyScale',
      'gender',
    ] as const) {
      expect(orc[k], k).toEqual(a[k]);
    }
    // a pick still on the human's opening look was never made: it follows the race
    expect(orc.headBeard).toBe(WOC_HEAD_TYPES.oa.defaults.beard);
  });

  it('moves a palette skin tone to the new race only when the palettes differ', () => {
    const tan = WOC_SKIN_TONES.find((s) => s.id === 'tan');
    if (!tan) throw new Error('the human palette has a tan');
    const human = setColor(readFace(null), 'skin', tan.hue, tan.sat, tan.light);
    // human -> gnome share a palette: a tone the player picked stays
    const gnome = setRace(human, 'gnome');
    expect([gnome.skinHue, gnome.skinSat, gnome.skinLight]).toEqual([tan.hue, tan.sat, tan.light]);
    // human -> orc do not: a human tone becomes the orc's own default
    const orc = setRace(human, 'orc');
    expect([orc.skinHue, orc.skinSat, orc.skinLight]).toEqual([...WOC_RACE_DEFS.orc.defaultSkin]);
    // orc -> goblin share the greenskin palette, but each race has its own default tone
    const goblin = setRace(orc, 'goblin');
    expect([goblin.skinHue, goblin.skinSat, goblin.skinLight]).toEqual([
      ...WOC_RACE_DEFS.goblin.defaultSkin,
    ]);
  });

  it('opens each race head on its own colours and face sliders, every one a palette pick', () => {
    for (const race of WOC_RACES) {
      for (const fit of FITS) {
        const o = faceOpeningOf(race, fit);
        expect(matchSwatch(WOC_HAIR_COLORS, ...o.hair), `${race} ${fit} hair`).not.toBeNull();
        expect(matchSwatch(WOC_EYE_COLORS, ...o.eye), `${race} ${fit} eyes`).not.toBeNull();
        for (const k of WOC_HEAD_MORPH_KEYS) {
          const r = WOC_HEAD_MORPH_RANGE[k];
          expect(o.shape[k], `${race} ${fit} ${k}`).toBeGreaterThanOrEqual(r.min);
          expect(o.shape[k], `${race} ${fit} ${k}`).toBeLessThanOrEqual(r.max);
        }
      }
    }
    // a human opens on the default appearance's own
    const human = readFace(null);
    for (const fit of FITS) {
      const o = faceOpeningOf('human', fit);
      expect([...o.hair]).toEqual([human.hairHue, human.hairSat, human.hairLight]);
      expect([...o.eye]).toEqual([human.eyeHue, human.eyeSat, human.eyeLight]);
      expect(o.shape).toEqual(human.headShape);
    }
    // the races do not all open on the human's hair (a gnome's copper); a race face opens on
    // the human's sliders but the chin, at 0: its sculpt's own jaw (its chin shape only ever
    // narrows it)
    const gnomeOpens = faceOpeningOf('gnome', 'male');
    expect(gnomeOpens.hair).not.toEqual(faceOpeningOf('human', 'male').hair);
    expect(gnomeOpens.shape).toEqual({ ...faceOpeningOf('human', 'male').shape, chinWidth: 0 });
    expect(faceOpeningOf('goblin', 'female').hair).not.toEqual(
      faceOpeningOf('goblin', 'male').hair,
    );
  });

  it('moves the colours and sliders still on the opening look with a switch, and keeps chosen ones', () => {
    const human = readFace(null);
    // an untouched human made a gnome takes the gnome's hair (brows too), eyes and sliders
    const gnome = setRace(human, 'gnome');
    const g = faceOpeningOf('gnome', 'male');
    expect([gnome.hairHue, gnome.hairSat, gnome.hairLight]).toEqual([...g.hair]);
    expect([gnome.browHue, gnome.browSat, gnome.browLight]).toEqual([...g.hair]);
    expect([gnome.eyeHue, gnome.eyeSat, gnome.eyeLight]).toEqual([...g.eye]);
    expect(gnome.headShape).toEqual(g.shape);
    // and straight back to the human's own
    expect(setRace(gnome, 'human')).toEqual(human);
    // a gnome switched to a goblin moves on from the gnome's opening to the goblin's
    const goblin = setRace(gnome, 'goblin');
    const gob = faceOpeningOf('goblin', 'male');
    expect([goblin.hairHue, goblin.hairSat, goblin.hairLight]).toEqual([...gob.hair]);
    expect(goblin.headShape).toEqual(gob.shape);
    // a goblin man made a goblin woman takes her own opening hair
    const woman = setBodyType(goblin, 'female');
    const gw = faceOpeningOf('goblin', 'female');
    expect([woman.hairHue, woman.hairSat, woman.hairLight]).toEqual([...gw.hair]);
    expect(woman.headShape).toEqual(gw.shape);
    // a chosen colour, brow colour or slider stays across a race switch (silver hair, small eyes)
    let picked = setColor(human, 'hair', 210, 0.06, 0.72);
    picked = setColor(picked, 'brow', 220, 0.1, 0.07);
    picked = setShape(picked, 'eyeSize', -0.4);
    const pickedGnome = setRace(picked, 'gnome');
    expect([pickedGnome.hairHue, pickedGnome.hairSat, pickedGnome.hairLight]).toEqual([
      210, 0.06, 0.72,
    ]);
    expect([pickedGnome.browHue, pickedGnome.browSat, pickedGnome.browLight]).toEqual([
      220, 0.1, 0.07,
    ]);
    expect(pickedGnome.headShape.eyeSize).toBe(-0.4);
    // while a slider the player never touched still follows the race
    expect(pickedGnome.headShape.browHeight).toBe(g.shape.browHeight);
    // Reset lands on the race's own opening, whatever was chosen
    const reset = resetFace(pickedGnome);
    expect([reset.hairHue, reset.hairSat, reset.hairLight]).toEqual([...g.hair]);
    expect([reset.browHue, reset.browSat, reset.browLight]).toEqual([...g.hair]);
    expect([reset.eyeHue, reset.eyeSat, reset.eyeLight]).toEqual([...g.eye]);
    expect(reset.headShape).toEqual(g.shape);
    expect(resetFace(human)).toEqual(human);
  });

  it('offers each race its own skin tones, every one named and every default among them', () => {
    expect(skinTonesFor('human')).toBe(WOC_SKIN_TONES);
    expect(skinTonesFor('gnome')).toBe(WOC_SKIN_TONES);
    expect(skinTonesFor('orc')).toBe(WOC_GREENSKIN_TONES);
    expect(skinTonesFor('goblin')).toBe(WOC_GREENSKIN_TONES);
    expect(WOC_GREENSKIN_TONES).toHaveLength(WOC_SKIN_TONES.length);
    const ids = new Set(WOC_SKIN_TONES.map((s) => s.id));
    for (const s of WOC_GREENSKIN_TONES) {
      expect(hasTranslation(s.labelKey), s.labelKey).toBe(true);
      // no id shared with a human tone (they share one label namespace), and no colour either
      expect(ids.has(s.id), s.id).toBe(false);
      expect(matchSwatch(WOC_SKIN_TONES, s.hue, s.sat, s.light), s.id).toBeNull();
    }
    for (const race of WOC_RACES) {
      const [h, s, l] = WOC_RACE_DEFS[race].defaultSkin;
      expect(matchSwatch(skinTonesFor(race), h, s, l), race).not.toBeNull();
    }
    // the greenskins open on a fresher green than they were painted in (2026-11-15): the orc
    // on pine, not his paint's moss, and the goblin on fern, not her paint's swamp. Pinned by
    // name and value, so a palette edit cannot move either unnoticed
    const opensOn = (race: WocRace) => {
      const [h, s, l] = WOC_RACE_DEFS[race].defaultSkin;
      return matchSwatch(skinTonesFor(race), h, s, l)?.id;
    };
    expect(WOC_RACE_DEFS.orc.defaultSkin).toEqual([126, 0.32, 0.32]);
    expect(WOC_RACE_DEFS.goblin.defaultSkin).toEqual([104, 0.36, 0.48]);
    expect(opensOn('orc')).toBe('pine');
    expect(opensOn('goblin')).toBe('fern');
    const [skin] = categorySections('skinTone', readFace({ race: 'goblin' }));
    if (skin.kind !== 'swatches') throw new Error('skin tone is a swatch section');
    expect(skin.swatches.map((s) => s.id)).toEqual(WOC_GREENSKIN_TONES.map((s) => s.id));
  });

  it('resets to the race the character already is, and rolls inside its palette', () => {
    const goblin = setColor(setRace(readFace(null), 'goblin'), 'hair', 6, 0.7, 0.38);
    const reset = resetFace(setColor(pickOption(goblin, 'hair', 'long'), 'skin', 200, 0.5, 0.5));
    expect(reset).toEqual(setRace(readFace(null), 'goblin'));
    // the body it is reset on stays: its fit and its size
    const sized = resetFace({ ...goblin, gender: 'female', bodyScale: 1.04 });
    expect([sized.race, sized.gender, sized.bodyScale]).toEqual(['goblin', 'female', 1.04]);
    let seed = 7;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 20; i++) {
      const rolled = randomizeFace(goblin, rand);
      expect(rolled.race).toBe('goblin');
      expect(
        matchSwatch(WOC_GREENSKIN_TONES, rolled.skinHue, rolled.skinSat, rolled.skinLight),
      ).not.toBeNull();
    }
  });
});

describe('the creator camera', () => {
  it('pulls the body framing back for a taller race and leaves a shorter one standing small', () => {
    const sheet = PREVIEW_FRAMING.sheet;
    const plain = creationFocusPose('body', 1.6);
    expect(plain).toEqual({ x: 0, y: sheet.y, z: sheet.z, lookY: sheet.lookY });
    const tall = wocRaceDrawnHeight('orc', 'male');
    const orc = creationFocusPose('body', 1.6, undefined, undefined, undefined, tall);
    expect(orc.z).toBeCloseTo(sheet.z * tall, 12);
    expect(orc.y).toBeCloseTo(sheet.y * tall, 12);
    expect(orc.lookY).toBeCloseTo(sheet.lookY * tall, 12);
    const gnome = creationFocusPose(
      'body',
      1.6,
      undefined,
      undefined,
      undefined,
      wocRaceDrawnHeight('gnome', 'male'),
    );
    expect(gnome).toEqual(plain);
    expect(creationFocusPose('body', 1.6, undefined, undefined, undefined, Number.NaN)).toEqual(
      plain,
    );
  });
});

describe('the stored look and the wire', () => {
  it('defaults to human, keeps a real race and drops junk', () => {
    expect(DEFAULT_APPEARANCE.race).toBe('human');
    expect(normalizeAppearance(null).race).toBe('human');
    expect(normalizeAppearance({ race: 'goblin' }).race).toBe('goblin');
    expect(normalizeAppearance({ race: 'dragon' as WocRace }).race).toBe('human');
  });

  it('rides the appearance document as the last key, a bare id or nothing', () => {
    expect(APPEARANCE_WIRE_KEYS[APPEARANCE_WIRE_KEYS.length - 1]).toBe('race');
    expect(sanitizeAppearance({ gender: 'male', race: 'orc' })).toEqual({
      gender: 'male',
      race: 'orc',
    });
    // not a bare style id: dropped, and the rest of the look survives
    expect(sanitizeAppearance({ gender: 'male', race: 'Orc Warlord!' })).toEqual({
      gender: 'male',
    });
    expect(sanitizeAppearance({ gender: 'male', race: { nested: 'orc' } })).toEqual({
      gender: 'male',
    });
    // a well-formed id no race answers to is carried, then drawn as a human
    expect(wocRaceOf(sanitizeAppearance({ race: 'dragon' }))).toBe('human');
  });

  it('round-trips through a design code, and a code minted before races imports as a human', () => {
    const code = encodeDesignCode({ ...DEFAULT_APPEARANCE, race: 'orc' });
    expect(code.endsWith('race=orc')).toBe(true);
    const back = decodeDesignCode(code);
    if (!back.ok) throw new Error(back.reason);
    expect(back.appearance.race).toBe('orc');
    const old = decodeDesignCode(code.replace('; race=orc', ''));
    if (!old.ok) throw new Error(old.reason);
    expect(old.appearance.race).toBe('human');
  });
});

describe('the far LOD key', () => {
  it('keeps a human on the shared body on the key a body always had', () => {
    const parts = new Set(['Character_Body', 'WocHead_A_base']);
    const plain = wocFarPartsKey(parts, [], null);
    expect(wocFarPartsKey(parts, [], null, WOC_FAR_SHARED_BODY)).toBe(plain);
    expect(wocFarPartsKey(parts, [], null, { race: 'human', own: false })).toBe(plain);
  });

  it('gives every race, and every body file a race can stand on, a bake of its own', () => {
    const parts = new Set(['Character_Body', 'WocHead_A_base']);
    const keys = new Set<string>();
    for (const race of WOC_RACES) {
      for (const own of [false, true]) keys.add(wocFarPartsKey(parts, [], null, { race, own }));
    }
    // two meshes per race: the shared base it stands on while its own body is on the
    // wire, and its own. A bake of the stand-in is never handed to a body on its own.
    expect(keys.size).toBe(WOC_RACES.length * 2);
  });
});

describe('a race is a look only', () => {
  const ROOT = path.resolve(import.meta.dirname, '..');
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) return walk(full);
      return /\.(ts|mjs)$/.test(name) ? [full] : [];
    });

  it('is never read by the sim, the server or the headless env', () => {
    const offenders: string[] = [];
    for (const dir of ['src/sim', 'server', 'headless']) {
      for (const file of walk(path.join(ROOT, dir))) {
        const text = readFileSync(file, 'utf8');
        if (/woc_race_core|woc_race_body|woc_race_conform|wocRaceOf|WOC_RACE_DEFS/.test(text)) {
          offenders.push(path.relative(ROOT, file));
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
