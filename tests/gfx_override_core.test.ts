import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { gfxInternalsForTest } from '../src/render/gfx';
import {
  applyGfxOverridesFromSearch,
  GFX_OVERRIDE_VALUE_KINDS,
  type GfxOverrideSettings,
  parseGfxOverride,
} from '../src/render/gfx_override_core';

const settings = {
  composer: true,
  gradePass: true,
  ao: true,
  aoFullRes: true,
  msaaSamples: 4,
  bloom: true,
  smaa: false,
  fxaa: true,
  dynamicShadows: true,
  terrainCastShadows: true,
  shadowMap: 4096,
  surfaceDetail: true,
  surfaceDetailTaps: 4,
  surfaceDetailClampK: 1,
  anisotropy: 8,
  normalAnisotropy: 4,
  terrainRelief: 3,
  bladeCarpetRadius: 34,
  meadowDetail: 2,
  cliffScree: true,
  cityClutter: true,
  cityClutterRadius: 45,
  canopyDetail: true,
  canopyDetailTaps: 6,
  pixelRatioCap: 2.5,
  grassRadius: 82,
  grassStep: 1.8,
  grassCardsPerTuft: 4,
  leanFoliage: false,
  standardMaterials: true,
  sceneryGeometryLodDistance: 0,
  sceneryDetail: false,
  coconutCellSize: 0,
  lowReadabilityLighting: false,
  terrainSplat: true,
  maxPointLights: 6,
  farCharacterAnimScale: 1.55,
} satisfies GfxOverrideSettings;

describe('gfx override parsing', () => {
  it('parses every supported boolean and numeric setting', () => {
    expect(
      parseGfxOverride(
        [
          'composer:0',
          'gradePass:0',
          'ao:0',
          'aoFullRes:0',
          'msaaSamples:0',
          'bloom:0',
          'smaa:1',
          'fxaa:0',
          'dynamicShadows:0',
          'terrainCastShadows:0',
          'shadowMap:2048',
          'surfaceDetail:0',
          'surfaceDetailTaps:0',
          'surfaceDetailClampK:0.65',
          'anisotropy:2',
          'normalAnisotropy:1',
          'terrainRelief:2',
          'bladeCarpetRadius:24',
          'meadowDetail:1',
          'cliffScree:0',
          'cityClutter:0',
          'cityClutterRadius:30',
          'canopyDetail:0',
          'canopyDetailTaps:3',
          'pixelRatioCap:1.48',
          'grassRadius:80',
          'grassStep:2.05',
          'grassCardsPerTuft:3',
          'leanFoliage:1',
          'standardMaterials:0',
          'sceneryGeometryLodDistance:180',
          'coconutCellSize:128',
          'lowReadabilityLighting:1',
          'terrainSplat:0',
          'maxPointLights:3',
          'farCharacterAnimScale:1',
        ].join(','),
      ),
    ).toEqual({
      composer: false,
      gradePass: false,
      ao: false,
      aoFullRes: false,
      msaaSamples: 0,
      bloom: false,
      smaa: true,
      fxaa: false,
      dynamicShadows: false,
      terrainCastShadows: false,
      shadowMap: 2048,
      surfaceDetail: false,
      surfaceDetailTaps: 0,
      surfaceDetailClampK: 0.65,
      anisotropy: 2,
      normalAnisotropy: 1,
      terrainRelief: 2,
      bladeCarpetRadius: 24,
      meadowDetail: 1,
      cliffScree: false,
      cityClutter: false,
      cityClutterRadius: 30,
      canopyDetail: false,
      canopyDetailTaps: 3,
      pixelRatioCap: 1.48,
      grassRadius: 80,
      grassStep: 2.05,
      grassCardsPerTuft: 3,
      leanFoliage: true,
      standardMaterials: false,
      sceneryGeometryLodDistance: 180,
      coconutCellSize: 128,
      lowReadabilityLighting: true,
      terrainSplat: false,
      maxPointLights: 3,
      farCharacterAnimScale: 1,
    });
  });

  it('accepts only 0 or 1 for booleans and ignores unknown or non-finite values', () => {
    expect(
      parseGfxOverride('composer:true,ao:2,shadowMap:Infinity,grassStep:NaN,unknown:1,__proto__:1'),
    ).toEqual({});
  });

  it('accepts both boolean values for every boolean key', () => {
    const booleanKeys = Object.entries(GFX_OVERRIDE_VALUE_KINDS)
      .filter(([, kind]) => kind === 'boolean')
      .map(([key]) => key);

    for (const key of booleanKeys) {
      expect(parseGfxOverride(`${key}:0`), key).toEqual({ [key]: false });
      expect(parseGfxOverride(`${key}:1`), key).toEqual({ [key]: true });
    }
  });

  it('takes the meadow detail as a level, 1 or 2, and ignores any other number', () => {
    // blade_grass.ts picks a tuft shape by this value, so one off the list
    // must never reach the settings: it is dropped like a boolean's stray 2.
    expect(parseGfxOverride('meadowDetail:1')).toEqual({ meadowDetail: 1 });
    expect(parseGfxOverride('meadowDetail:2')).toEqual({ meadowDetail: 2 });
    for (const stray of ['0', '3', '1.5', '-1', '12', 'two', 'NaN', 'Infinity', '']) {
      expect(parseGfxOverride(`meadowDetail:${stray}`), stray).toEqual({});
    }
    // a stray value leaves an earlier valid one standing, and the rest of the
    // list still applies
    expect(parseGfxOverride('meadowDetail:2,meadowDetail:7,bladeCarpetRadius:24')).toEqual({
      meadowDetail: 2,
      bladeCarpetRadius: 24,
    });
  });

  it('ignores malformed tokens and empty numeric values', () => {
    expect(parseGfxOverride('missing-colon,:1,ao:,shadowMap:,grassStep:')).toEqual({});
  });

  it('uses the last valid value when a key is repeated', () => {
    expect(parseGfxOverride('ao:0,ao:no,ao:1,shadowMap:1024,shadowMap:2048')).toEqual({
      ao: true,
      shadowMap: 2048,
    });
  });
});

describe('gfx override application', () => {
  it('pins existing settings bytes and the new Low knobs for every preset profile', () => {
    const cases = {
      low: gfxInternalsForTest.settingsFor('low'),
      medium: gfxInternalsForTest.settingsFor('medium'),
      high: gfxInternalsForTest.settingsFor('high'),
      ultra: gfxInternalsForTest.settingsFor('ultra'),
      insane: gfxInternalsForTest.settingsFor('insane'),
      advanced: gfxInternalsForTest.settingsFor('high', { graphicsPreset: 5 }),
    };
    const hashes = Object.fromEntries(
      Object.entries(cases).map(([preset, derived]) => {
        const {
          sceneryGeometryLodDistance,
          sceneryDetail,
          coconutCellSize,
          lowReadabilityLighting,
          ...existing
        } = derived;
        // cells on every tier: they all run the zone air
        expect(coconutCellSize).toBe(128);
        expect(sceneryGeometryLodDistance).toBe(preset === 'low' ? 180 : 0);
        expect(sceneryDetail).toBe(true);
        expect(lowReadabilityLighting).toBe(preset === 'low');
        // The cel branch bumped the config version for its Low settings.
        // Normalize only that marker to the integration parent's v21 pins:
        // every existing dial must still match, including Advanced's High base.
        expect(existing.graphicsConfigVersion).toBe(22);
        return [
          preset,
          createHash('sha256')
            .update(JSON.stringify({ ...existing, graphicsConfigVersion: 21 }))
            .digest('hex'),
        ];
      }),
    );

    // Regenerated for the GfxSettings.nativeIosMemoryProfile -> iosMemoryProfile rename (the
    // field now covers every iOS WebKit host, not just the packaged native app; see gfx.ts).
    // Only the serialized KEY NAME moves for these desktop-default cases (none of them pass an
    // iOS platform hint, so the field's VALUE stays false throughout), but JSON.stringify bakes
    // the key name into the byte pin same as any other field.
    // Regenerated again for the C1 memory-ratchet fix: the desktop
    // maxPooledCharacterVisuals arm moved from POSITIVE_INFINITY (which
    // JSON.stringify serializes as null) to the bounded 128 (see gfx.ts and
    // tests/character_visual_pool.test.ts), so every desktop-default profile's
    // serialized bytes moved by exactly that one value.
    // The low row alone was regenerated once more when the desktop-client
    // branch merged: its phase 5 low retune (bands/caps/grassRadius 72,
    // characters floor 0.86, pinned per-axis by
    // tests/gfx_low_monotonicity.test.ts) stacks on top of the C1 value, so
    // low hashes differently from the release row while the other five match
    // it byte for byte.
    // Regenerated across the board for the denseDressing field (the dressing
    // compensation cohort: lowPlus plus the leanFoliage medium session; see
    // gfx.ts and tests/gfx.test.ts). Its VALUE is false for every
    // desktop-default case here, only the serialized key name moves the bytes.
    // Regenerated across the board for the `fxaa` field (edge AA fused into the
    // output grade pass; see gfx_aa_policy_core.ts). Unlike the renames above
    // this one moves a VALUE too: medium and the Advanced grade-only mix are
    // the profiles the new AA policy grants it to, and low/high/ultra/insane
    // move only by the serialized key name.
    // The HIGH row alone moved once more when the high tier's shadowMap
    // dropped from 4096 to the 2560 working map (see gfx.ts and
    // tests/gfx.test.ts). advanced did NOT move, which is the check that the
    // dial's top rung still writes 4096 explicitly instead of inheriting the
    // new high base.
    // Regenerated across the board for `grassCardsPerTuft`, the grass tuft's
    // card count (grass_tuft_cards_core.ts). This one moves a VALUE on every
    // row: 2 on low, 3 on medium and high, 4 on ultra, insane and the
    // Advanced default mix. The ladder itself is pinned by name in
    // tests/gfx.test.ts and tests/grass_tuft_cards_core.test.ts; this row is
    // the byte guard that says nothing ELSE moved with it.
    // Regenerated across the board again for `canopyDetailTaps`, the canopy
    // clump layer's per-tier tap count (canopy_detail_tier_core.ts): 0 below
    // ultra, 3 on ultra and the Advanced default mix, 6 on insane. Named pins
    // for it live in tests/gfx.test.ts and
    // tests/canopy_detail_tier_core.test.ts.
    // Regenerated across the board again for the anisotropy/normalAnisotropy
    // ladder (texture_anisotropy.ts reads it; the per-tier values are pinned
    // by tests/gfx.test.ts). Every profile moves by a VALUE here, since the
    // ladder differs on every rung of the tier ladder.
    // Regenerated across the board for the `detail` bucket band and baseline
    // (the terrain-detail shed, terrain_detail_shed_core.ts): every profile
    // gains the band record in bucketBands and its baseline of 1 in
    // bucketBaselines; no pre-existing value moves.
    // Regenerated across the board for the `post` bucket band and baseline
    // (the post-processing shed, post_shed_core.ts): every profile gains the
    // band record in bucketBands and its baseline of 1 in bucketBaselines;
    // no pre-existing value moves.
    // Regenerated across the board for `ditheredGhostFade`, the camera-ghost
    // style (occluder_dither_fade.ts). It moves a VALUE: true on low and medium,
    // false on high, ultra, insane and the Advanced default mix (no dial hint,
    // so it inherits the high base). Named pins: tests/graphics_rebuild_core.test.ts.
    // The LOW and MEDIUM rows alone moved for the painted-clutter gate
    // (gfx.ts cityClutter/cityClutterRadius, 2026-09-22). Medium moves by two
    // VALUES: it now draws the layer (false -> true) in a tight 30yd ring
    // (45 -> 30) because medium is the auto-default for Apple Silicon Macs and
    // a High gate hid authored ground dressing from them. Low moves only by
    // the inert radius falling through the same new branch (45 -> 30); its
    // cityClutter stays false, so it still builds nothing. high/ultra/insane
    // and the Advanced mix do NOT move, which is the check that the tighter
    // ring is confined to the rungs below high.
    // Regenerated across the board at the Studio merge (studio/main into
    // release/v0.45.0): the two cityClutter keys are new to every release
    // profile, so every row moves; measured on the merged gfx.ts.
    // Regenerated across the board for `placedTextureTier`, the texture set a
    // placed town building loads (placed_texture_tier_core.ts). The key is new
    // to every profile; its VALUE is 'half' on low and 'full' on the other five
    // (none of these desktop cases is a constrained-memory profile, which is
    // the one that takes 'quarter'). Named pins:
    // tests/placed_texture_tier_core.test.ts.
    // MEDIUM, HIGH, ULTRA and the Advanced default mix moved for the zone-fog
    // view distance (gfx.ts vistaTier, 2026-11-22). One VALUE moves on each:
    // vistaTier is 'low' (the classic fogged arm, where each zone's own air is
    // the view distance) instead of the tier's own vista row. Low already ran
    // that arm, so its row does NOT move, which is the check that the change
    // is confined to vistaTier. All five moved again on 2026-11-23 for the
    // same one value, the far-layer rung of the layered haze (gfx.ts
    // vistaTier): medium and high run the first rung, ultra the second,
    // insane the top one (its own original row, so its hash is back to the
    // one it shipped with), and the Advanced default mix the first. Named
    // pins: tests/graphics_rebuild_core.test.ts, tests/zone_air_core.test.ts.
    // Regenerated across the board for `meadowDetail`, how rich a blade tuft
    // is and how far the mid band runs (gfx.ts, meadow_tuning.ts
    // meadowBandRadius). The key is new to every profile: its VALUE is 1 on
    // low, medium and high and 2 on ultra, insane and the Advanced default mix
    // (no dial hint reads Foliage Density level 2). Checked when it landed:
    // with that one key dropped, all six rows hash to the pins they replace.
    // Named pins: tests/meadow_detail.test.ts.
    // MEDIUM, HIGH, ULTRA, INSANE and the Advanced default mix moved once more on
    // 2026-11-24 for the same one value: vistaTier is 'low' on every profile now
    // (the maintainer's word: the low draw distance is the only one), so those
    // five rows changed and LOW, which already ran the fog wall, did not.
    // ALL SIX moved later the same day, again for that one value: vistaTier is
    // 'medium' on every profile (his words on the wall: "fade out in the
    // background type shit, show silhouettes and that"), the one far-land rung
    // behind the haze knee (height_haze_core.ts). Low moved with them this
    // time: it draws the far land too, on its own coarse grid
    // (far_terrain_core.ts LEAN_FAR_LAND).
    expect(hashes).toEqual({
      low: '0ebeb8f2a4e171f5cd0665c1e3285ba5e08364bf63e2b1acd48a79158fa0bd29',
      medium: '1a27dd9fe9fe684b4b76e7c82e0d164f529d8ccef84aa48678577c59c3b8639e',
      high: '07ccf46cb62351bac81e54a0c89ffc95d893b16284a0716983b29a098cf0668d',
      ultra: 'bff15b292aa87bfea05f0b37c41b55d2bf10257a58d39647d32103cbc8ec5b70',
      insane: 'cf3b5f228331184148ffee8257cce1ec7d4852cdea8751ef6c6959be45e89471',
      advanced: '7a6aa7fbbe111eae4a6d6523c669ef9fc05e84172c632e1277a496b25400c50a',
    });
  });

  it('keeps settings byte-identical and returns the same object when gfxo is absent', () => {
    const derived = gfxInternalsForTest.settingsFor('insane', {
      search: '?perf&gfx=insane',
    });
    const before = JSON.stringify(derived);
    const applied = applyGfxOverridesFromSearch(derived, '?perf&gfx=insane');

    expect(applied).toBe(derived);
    expect(JSON.stringify(applied)).toBe(before);
  });

  it('returns the same object when gfxo contains no valid override', () => {
    expect(applyGfxOverridesFromSearch(settings, '?gfxo=unknown%3A1')).toBe(settings);
  });

  it('applies decoded comma-separated overrides without changing unrelated fields', () => {
    const applied = applyGfxOverridesFromSearch(
      settings,
      '?gfxo=dynamicShadows%3A0%2CshadowMap%3A2048%2CpixelRatioCap%3A1.48',
    );

    expect(applied).not.toBe(settings);
    expect(applied).toEqual({
      ...settings,
      dynamicShadows: false,
      shadowMap: 2048,
      pixelRatioCap: 1.48,
    });
  });

  it('runs after Advanced and tier settings are fully derived', () => {
    const derived = gfxInternalsForTest.settingsFor('high', {
      graphicsPreset: 5,
      foliageDensity: 2,
      surfaceDetail: 2,
      search: '?gfx=high&gfxo=bladeCarpetRadius:7,surfaceDetailTaps:1',
    });

    expect(derived.bladeCarpetRadius).toBe(7);
    expect(derived.surfaceDetailTaps).toBe(1);
    expect(derived.surfaceDetail).toBe(true);
    expect(derived.tier).toBe('high');
  });

  it('switches the meadow detail alone, at the carpet radius the level already has', () => {
    // The same-build before and after: one graphics level, one carpet radius,
    // the lighter meadow against the full one.
    const { settingsFor } = gfxInternalsForTest;
    const high = settingsFor('high', { search: '?gfx=high' });
    const highFull = settingsFor('high', { search: '?gfx=high&gfxo=meadowDetail:2' });
    expect(high.meadowDetail).toBe(1);
    expect(highFull).toEqual({ ...high, meadowDetail: 2 });
    const ultra = settingsFor('ultra', { search: '?gfx=ultra' });
    const ultraLight = settingsFor('ultra', { search: '?gfx=ultra&gfxo=meadowDetail:1' });
    expect(ultra.meadowDetail).toBe(2);
    expect(ultraLight).toEqual({ ...ultra, meadowDetail: 1 });
    // a level off the list changes nothing at all
    expect(settingsFor('high', { search: '?gfx=high&gfxo=meadowDetail:3' })).toEqual(high);
  });
});
