import * as THREE from 'three';
import { NATIVE_APP } from '../client_origin';
import { tightMemoryDeviceHint } from '../device_memory_hint';
import {
  type GraphicsSettingsSnapshot,
  normalizeGraphicsSettingsSnapshot,
} from '../game/graphics_rebuild_core';
import { safeStartupGraphicsPreset } from '../game/startup_graphics_safety';
import { EFFECTS_QUALITY_LOW_CUTOFF } from '../game/ui_effects_profile';
import { movedViewDistance } from '../game/view_defaults_core';
import { attachBiomeHaze } from './biome_haze_field';
import { FAR_ANIM_RANGE_SCALE_MAX } from './crowd_lod';
import type { SceneryDetailBands } from './scenery_detail_core';
// Side-effect import only: installs the final-color NaN guard (see the
// point-light pruning comment in initGfxTier below for why this is a bare
// import here, not a direct invocation). This import is also what
// gives characters/preview.ts, characters/portrait.ts and armory_preview.ts
// the guard, transitively: they reach it via gfx.ts, never call it directly.
import './final_color_nan_guard';
// The height haze (height_haze_core.ts): the same kind of module-scope chunk
// patch, here on the fog VERTEX chunks, inert until the renderer raises its
// strength on the layered arm outdoors.
import './height_haze';
// The palette lab's rim-light arm: a module-scope chunk patch like the two
// above, inert unless the dev-only `?palette=on` flag is set.
import './palette_lab/lab_lighting';
import { CANOPY_TAPS_AO_ONLY, CANOPY_TAPS_FULL, CANOPY_TAPS_OFF } from './canopy_detail_tier_core';
// The opt-in cel-shading look (`?cel=on`): importing installs its light ramp
// at module scope, for the same reason as the NaN guard above; the material
// ink follows the active profile (activateGfxProfile below).
import { celShadingSettings, syncCelMaterialInk } from './cel_shading';
import { celNeedsGradePass } from './cel_shading_core';
import { gfxAaPolicy } from './gfx_aa_policy_core';
import { applyGfxOverridesFromSearch } from './gfx_override_core';
import { GRASS_CARDS_FULL, GRASS_CARDS_LEAN, GRASS_CARDS_MID } from './grass_tuft_cards_core';
import type { MeadowDetail } from './meadow_tuning';
import {
  installPbrPointLightShaderPruning,
  patchPbrRimGlowFragmentShader,
  RIM_GLOW_DEFAULT_COLOR,
} from './pbr_fragment_shader';
import {
  patchRoofDarknessFragmentShader,
  patchRoofDarknessVertexShader,
  ROOF_DARK_END_Y,
  ROOF_DARK_START_Y,
} from './roof_darkness_core';
import { markSharedMaterial } from './shared_resource';
import { isSoftwareRendererName } from './software_renderer';

// Quality tiers: every tier-dependent knob keys off this module instead of
// scattered LOW_GFX ternaries.
//
// Resolution order:
//   1. '?lowgfx' (legacy flag) or '?gfx=low'  -> low
//   2. '?gfx=medium' / '?gfx=high' / '?gfx=ultra' -> that tier, EVEN on software GL
//      (headless screenshot verification: stills render slowly but correctly)
//   3. an explicit persisted graphics preset -> that tier
//   4. no persisted preset (first boot / inconclusive detection) -> DEVICE-AWARE default via
//      resolveDefaultGraphicsPreset (any touch device -> low, recognized weak/software -> low,
//      strong desktop -> high/ultra, anything unrecognized -> medium), so the 3D tier matches the
//      medium data-fx-level fallback on the desktop path that still lands there

export type GfxTier = 'low' | 'medium' | 'high' | 'ultra' | 'insane';

// Scenery geometry at 0..60, 60..120, 120..240, 240..480 and beyond.
// 0 full, 1 light reduction, 2 fuller, 3 strong, 4 very simple, 5 minimum.
// Visibility, textures and lighting remain owned by their existing policies.
export const SCENERY_DETAIL_BANDS: Record<GfxTier, SceneryDetailBands> = {
  low: [0, 3, 4, 5, 5],
  medium: [0, 2, 3, 4, 5],
  high: [0, 0, 2, 3, 4],
  ultra: [0, 0, 1, 2, 3],
  insane: [0, 0, 0, 1, 2],
};

// Monotone tier ladder: every tier-gated knob compares RANKS through
// gfxTierAtLeast instead of scattering string comparisons, so inserting a tier
// (insane, above ultra) cannot silently drop a gate that spelled out
// `=== 'ultra'`. Keep the ladder monotone: every knob at rank N+1 must be >=
// its rank-N value.
export const GFX_TIER_RANK: Record<GfxTier, number> = {
  low: 0,
  medium: 1,
  high: 2,
  ultra: 3,
  insane: 4,
};

/** XZ cell size (yd) the zone-feature dressing is split into for the
 *  per-group cull (zone_feature_cells_core.ts), on both arms: the classic
 *  arm's fog sheds the cells, the far-vista arm's apparent-size reach does
 *  (which arm a session runs is farFieldPolicy's decision, far_terrain_core
 *  .ts, read by the consumer, never restated here). 180 yd on the
 *  Willowfen: 6 cells and 26 meshes, one cell inside
 *  the 340 yd low fog from Eastbrook (34 of 324 placements). 130 yd isolated
 *  fewer placements (13) but cost 46 meshes, measured at up to 27 fen draws
 *  at the Bridgemere hub against 5 whole; 180 halves that growth for a town
 *  gain still above 90 percent. */
export const ZONE_FEATURE_CELL_SIZE = 180;

/** True when `tier` sits at or above `floor` on the quality ladder. */
export function gfxTierAtLeast(tier: GfxTier, floor: GfxTier): boolean {
  return GFX_TIER_RANK[tier] >= GFX_TIER_RANK[floor];
}
// v20: High uses the reduced fixed-layer profile and the composer governor
// consumes truthful logical-frame draw stats. Fleet dashboards segment these
// semantics from the v19 relaxed scenery contract.
// v21: round-12 per-effect Advanced dials (AA / bloom / AO / view distance /
// water / character detail) join the derived profile: vistaTier and waterTier
// become explicit settings fields and the post-chain per-effect flags follow
// the dials rather than the effectsQuality bundle alone.
// v22: Low uses distant scenery index LOD and the clearer outdoor light pair.
export const GFX_CONFIG_VERSION = 22;

export const GFX_BUCKET_IDS = [
  'resolution',
  'grass',
  'foliage',
  'props',
  'lighting',
  'materials',
  'waterSky',
  'vfx',
  'characters',
  'weapons',
  'worldStreaming',
  'ui',
  'detail',
  'post',
] as const;

export type GfxBucketId = (typeof GFX_BUCKET_IDS)[number];
export type GfxBucketCost = 'gpu' | 'cpu' | 'mixed';

export interface GfxBucketBand {
  readonly min: number;
  readonly baseline: number;
  readonly max: number;
  readonly roi: number;
  readonly cost: GfxBucketCost;
  readonly governable: boolean;
}

export type GfxBucketBands = Record<GfxBucketId, GfxBucketBand>;
export type GfxBucketLevels = Record<GfxBucketId, number>;

export interface GfxRuntimeHints {
  search: string;
  deviceMemory?: number;
  hardwareConcurrency?: number;
  maxTouchPoints: number;
  coarsePointer: boolean;
  narrowViewport: boolean;
  gpuRenderer?: string;
  nativeApp?: boolean;
  /** 4 GB-class device or a fresh entry-crash marker (src/device_memory_hint.ts). */
  tightMemory?: boolean;
  platform?: 'ios' | 'android' | 'other';
  graphicsPreset?: number;
  terrainDetail?: number;
  foliageDensity?: number;
  effectsQuality?: number;
  shadowQuality?: number;
  surfaceDetail?: number;
  antiAliasing?: number;
  bloomQuality?: number;
  ambientOcclusion?: number;
  viewDistance?: number;
  waterQuality?: number;
  characterDetail?: number;
  dynamicLights?: number;
  particleEffects?: number;
  ghostFade?: number;
}

export interface GfxCapabilities {
  readonly deviceMemory?: number;
  readonly hardwareConcurrency?: number;
  readonly maxTouchPoints: number;
  readonly coarsePointer: boolean;
  readonly narrowViewport: boolean;
  readonly gpuRenderer?: string;
  readonly nativeApp: boolean;
  readonly tightMemory: boolean;
  readonly platform: 'ios' | 'android' | 'other';
  readonly softwareRendering: boolean;
}

export interface GfxSettings {
  readonly graphicsConfigVersion: number;
  readonly tier: GfxTier;
  /** Static presentation tier for optional effects controlled by the preset/sub-knob. */
  readonly effectsTier: GfxTier;
  readonly tightMemory: boolean;
  readonly bucketBands: GfxBucketBands;
  readonly bucketBaselines: GfxBucketLevels;
  readonly budget: GfxRuntimeBudget;
  readonly autoGovernor: boolean;
  /** post-processing chain (N8AO + bloom + grade) */
  readonly composer: boolean;
  /**
   * Grade-only mini composer (RenderPass -> OutputPass -> grade) for tiers
   * without the full chain. Costs one fullscreen pass; brings the cinematic
   * lift/gain/vignette to medium, which otherwise renders raw ACES and reads
   * washed-bright next to the graded tiers. Implied by `composer`; only
   * meaningful when `composer` is false. NOTE: emissive intensities across
   * the codebase key off `composer` (it means "bloom exists"), while this flag
   * deliberately does not change them.
   */
  readonly gradePass: boolean;
  /** N8AO screen-space ambient occlusion pass */
  readonly ao: boolean;
  /** MSAA samples on the composer's HalfFloat target (WebGL2) */
  readonly msaaSamples: number;
  /** devicePixelRatio is capped here because unbounded supersampling is a fill-rate cost */
  readonly pixelRatioCap: number;
  /** Directional sun shadow pass. Disabled where its duplicate scene draw is unsafe. */
  readonly dynamicShadows: boolean;
  readonly shadowMap: number;
  /** PBR MeshStandardMaterial; low keeps Lambert */
  readonly standardMaterials: boolean;
  /** Static scenery uses authored coarse indices past this footprint distance; 0 disables. */
  readonly sceneryGeometryLodDistance: number;
  /** Shared scenery bands; gfxo can disable them for an unchanged baseline. */
  readonly sceneryDetail: boolean;
  /** Coconut batch grid in yards; 0 retains the single strand-wide draw. Build-time only. */
  readonly coconutCellSize: number;
  /** More ambient fill and a softer key for readable Low surfaces, without extra lights. */
  readonly lowReadabilityLighting: boolean;
  // -------------------------------------------------------------------------
  // Round-10 granular detail knobs. The graphics-overhaul layers cost real
  // frame budget, so each one keys off its OWN derived knob here (never a
  // scattered tier comparison in a render module): the tier ladder sets the
  // monotone defaults below (High uses the reduced Advanced-Medium profile;
  // the full layers start at Ultra), and the Advanced preset's sub-settings
  // remap the same knobs level by level (see the PRESET_ADVANCED branch).
  // -------------------------------------------------------------------------
  /**
   * Camera-ghost style. True: a structure between the camera and the player
   * stays OPAQUE and drops pixels on an ordered pattern (occluder_dither_fade.ts),
   * so it owns one shader program. False: it blends translucent, which three
   * keys as a second program per material, each one a cold link on Windows.
   * Either way the player sees through the same share of the wall.
   */
  readonly ditheredGhostFade: boolean;
  /** worn_stone.ts triplanar surface-detail family layer (fetches + application) */
  readonly surfaceDetail: boolean;
  /** worn-layer parallax refinement taps per fragment (0 = no parallax walk) */
  readonly surfaceDetailTaps: number;
  /**
   * Anisotropic-filtering taps for COLOUR maps (the terrain splat albedo array,
   * every GLB albedo, water, the worn-stone family, face detail). Each tap is
   * another texel fetch on every ground-adjacent fragment at a grazing angle,
   * so the whole ground at 8x is memory bandwidth the integrated GPUs that
   * carry the low tiers do not have, while a discrete desktop GPU absorbs it.
   * A sampler parameter only: never actionable information (fairness rule).
   */
  readonly anisotropy: number;
  /**
   * Anisotropic taps for NORMAL and data maps: half the colour budget, floored
   * at 1. Normals feed lighting rather than the read of a surface, so they buy
   * less per tap than the colour map beside them.
   */
  readonly normalAnisotropy: number;
  /** worn-layer share of the full 2.2sd parallax offset clamp (0..1) */
  readonly surfaceDetailClampK: number;
  /** blade-grass carpet radius in world units; 0 disables the carpet */
  readonly bladeCarpetRadius: number;
  /**
   * How rich a meadow tuft is and how far the mid band of blades runs: 2 is
   * the full meadow (every fine blade, the 120 yard band), 1 the lighter one
   * the High level runs (half the fine blades, a 96 yard band). The tuft
   * shapes are blade_grass.ts CARPET_TUFTS and BAND_TUFTS, the radius
   * meadow_tuning.ts meadowBandRadius. It only matters where
   * `bladeCarpetRadius` is above 0: without the carpet there is no band either.
   */
  readonly meadowDetail: MeadowDetail;
  /** cliff-scree rubble scatter (visual dressing; the sim dome is tier-free) */
  readonly cliffScree: boolean;
  /** painted ground clutter (Studio Paint Clutter stamps): High and up */
  readonly cityClutter: boolean;
  /** how far from the camera painted clutter is drawn, world yards */
  readonly cityClutterRadius: number;
  /** canopy clump-detail layer (canopy_detail.ts) */
  readonly canopyDetail: boolean;
  /**
   * Triplanar taps a surviving leaf fragment pays inside the canopy layer's
   * fade band: 0 off, 3 the AO half alone (ultra), 6 AO plus the NormalGL
   * shading-normal bend (insane). Leaves are alpha-tested AND double-sided,
   * so nothing writes early-Z under them and every overlapping canopy
   * fragment pays this in full. canopy_detail_tier_core.ts owns the split and
   * the fade end that comes with each arm. Always 0 exactly when
   * `canopyDetail` is false.
   */
  readonly canopyDetailTaps: number;
  /** terrain relief ladder: 0 none, 1 cavity shade, 2 +parallax walk, 3 +micro sun-shadow */
  readonly terrainRelief: number;
  /** N8AO at full resolution + Medium quality (vs half-res Low) */
  readonly aoFullRes: boolean;
  /** SMAA tail pass on the grade/composer output */
  readonly smaa: boolean;
  /**
   * FXAA fused into the output grade pass, the edge AA the region-safe
   * grade-only chain can carry: a tail pass is full-frame and would cost that
   * chain its dynamic resolution. Mutually exclusive with `smaa`, and
   * meaningless without `gradePass`.
   */
  readonly fxaa: boolean;
  /** UnrealBloom pass on the composer */
  readonly bloom: boolean;
  /** terrain meshes cast into the sun shadow map */
  readonly terrainCastShadows: boolean;
  /** Art-directed low-cost profile: richer cheap-path visuals without PBR/splat shaders. */
  readonly lowPlus: boolean;
  /** Use the cheaper low-foliage density/LOD policy while keeping the rest of the tier. */
  readonly leanFoliage: boolean;
  /**
   * Ground-dressing density compensation (foliage.ts: the denser dress step,
   * the 1.24 density scale, the 1.08 spot boost). The lowPlus weak-GPU art
   * cohort plus the leanFoliage MEDIUM session (weak integrated GPU keeping
   * the lean model set at medium): the boost compensates the lean set's
   * thinner ground read, so the medium-weak cohort keeps it even though plain
   * low deliberately does not (low must stay monotonically lighter).
   */
  readonly denseDressing: boolean;
  readonly grassRadius: number;
  readonly grassStep: number;
  /**
   * Alpha-tested double-sided quads per grass tuft (grass_tuft_cards_core.ts,
   * which owns the shed order and the placement of each card). The near-field
   * grass carpet is the densest discard-heavy fill layer in the world and this
   * count multiplies every tuft it draws, so it is a tier knob rather than the
   * lean/lush binary it used to be: lean tiers 2, medium and high 3 (the two
   * uprights plus the 45-degree breaker), ultra and insane 4 (plus the
   * sky-facing cap card).
   */
  readonly grassCardsPerTuft: number;
  /** Stable-prefix floor for grass cards already inside their far alpha-fade band. */
  readonly farGrassDensityFloor: number;
  readonly terrainSplat: boolean;
  readonly windSway: boolean;
  readonly maxPointLights: number;
  /**
   * Memory-ceiling profile for phone-class browsers (see isConstrainedBrowser). iOS WebKit
   * (Safari AND the native WKWebView shell: every iOS browser shares the engine) kills the
   * whole WebContent process when a tab crosses its per-process memory limit, and the world
   * entry's synchronous scene build is the allocation spike that crosses it. When set, the
   * tier sheds the biggest one-shot GPU allocations (shadow-map resolution, composer MSAA,
   * pixel-ratio cap, backdrop mips, deferred IBL prefilter) WITHOUT changing what the player
   * can see or react to: every knob here is cosmetic sharpness only (fairness rule).
   */
  readonly constrainedMemory: boolean;
  /**
   * Every iOS WebKit host (Mobile Safari, any other iOS browser, and the packaged native
   * WKWebView shell) shares the same WebContent process and its memory ceiling, so this
   * bounds retained GPU resources independently of FPS on ALL of them, not just the native
   * app. Set purely from `platform === 'ios'`; it does not require `nativeApp`.
   */
  readonly iosMemoryProfile: boolean;
  /**
   * Which texture set a placed town building loads (`placed_texture_tier_core.ts`): the
   * full maps, the half-size set (a quarter of the memory) or the quarter-size one (a
   * sixteenth). Phone-class memory profiles take the quarter set and the low tier the half
   * set. Cosmetic sharpness only: the geometry, and so the collision, is the same in every
   * set (fairness rule).
   */
  readonly placedTextureTier: 'full' | 'half' | 'quarter';
  /** Global cap for inactive skinned character rigs retained for reuse. */
  readonly maxPooledCharacterVisuals: number;
  /** Global cap for inactive ground-object views (harvest nodes, loot, quest pickups) retained for reuse. */
  readonly maxPooledObjects: number;
  /**
   * Linear range multiplier for the animated far character band (`crowd_lod.ts`):
   * how much further than the articulated band a rig keeps animating at a low
   * cadence before it collapses to the frozen single-draw far mesh. 1 keeps the
   * pre-existing straight-to-frozen behaviour, which is what phone-class and
   * software profiles want; the crowd knee and the frame-budget pressure ease it
   * back to 1 on their own, so this is only the per-tier ceiling.
   */
  readonly farCharacterAnimScale: number;
  /**
   * The tier the far-field decision (`farFieldPolicy`) runs at: the profile
   * tier everywhere except the Advanced preset, whose View Distance dial
   * remaps it level by level. The capability laws (sprites need standard
   * materials, the full foliage kit and an unconstrained memory ceiling; the
   * vista needs sprites) still apply on top, so a constrained profile keeps
   * its classic fog wall whatever this says.
   */
  readonly vistaTier: GfxTier;
  /**
   * The tier the camera-anchored water height field plans against
   * (`waterFieldPlan`): the profile tier everywhere except the Advanced
   * preset, whose Water Quality dial remaps it level by level.
   */
  readonly waterTier: GfxTier;
}

export interface GfxProfile {
  readonly settings: Readonly<GfxSettings>;
  readonly fingerprint: string;
  readonly forcedTier: GfxTier | null;
  readonly softwareRendering: boolean;
  readonly epoch: number;
}

export interface GfxRuntimeBudget {
  readonly targetFps: number;
  readonly minRenderScaleDesktop: number;
  readonly minRenderScaleMobile: number;
  readonly maxRenderScale: number;
  readonly dropFrameMs: number;
  readonly urgentFrameMs: number;
  readonly recoverFrameMs: number;
  readonly dropStep: number;
  readonly urgentDropStep: number;
  readonly recoverStep: number;
  readonly recoverStableSeconds: number;
  readonly cooldownSeconds: number;
}

const PRESET_LOW = 1;
const PRESET_MEDIUM = 2;
const PRESET_HIGH = 3;
const PRESET_ULTRA = 4;
const PRESET_ADVANCED = 5;
// Insane is the everything-on showcase preset ABOVE ultra (ultra owns the
// "premium but affordable" slot since the round-10 rescale). Numbered 6, not
// renumbered into the ladder: preset values persist in woc_settings, so 5
// must stay Advanced forever. MANUAL OPT-IN ONLY: resolveDefaultGraphicsPreset
// never returns it, whatever the hardware.
const PRESET_INSANE = 6;
const DEFAULT_PRESET = PRESET_ULTRA;

// Corroborating-signal thresholds for resolveDefaultGraphicsPreset. Chromium clamps
// navigator.deviceMemory to a max of 8 (GiB) and WebKit caps hardwareConcurrency at 8 on
// macOS, so 8 is the practical "ample" ceiling on both axes; these only ever RAISE a tier or
// break a tie, never demote (see resolveDefaultGraphicsPreset).
const AMPLE_DEVICE_MEMORY_GIB = 8;
const AMPLE_LOGICAL_CORES = 8;

export const GFX_BUDGETS: Record<GfxTier, GfxRuntimeBudget> = {
  low: {
    targetFps: 60,
    minRenderScaleDesktop: 0.65,
    minRenderScaleMobile: 0.55,
    maxRenderScale: 1,
    dropFrameMs: 22,
    urgentFrameMs: 34,
    recoverFrameMs: 17.5,
    dropStep: 0.08,
    urgentDropStep: 0.12,
    recoverStep: 0.06,
    recoverStableSeconds: 6,
    cooldownSeconds: 1.1,
  },
  medium: {
    targetFps: 60,
    minRenderScaleDesktop: 0.72,
    minRenderScaleMobile: 0.55,
    maxRenderScale: 1,
    dropFrameMs: 24,
    urgentFrameMs: 34,
    recoverFrameMs: 17,
    dropStep: 0.1,
    urgentDropStep: 0.15,
    recoverStep: 0.05,
    recoverStableSeconds: 7,
    cooldownSeconds: 1.35,
  },
  high: {
    targetFps: 60,
    minRenderScaleDesktop: 0.7,
    minRenderScaleMobile: 0.6,
    maxRenderScale: 1,
    dropFrameMs: 22,
    urgentFrameMs: 32,
    recoverFrameMs: 15,
    dropStep: 0.1,
    urgentDropStep: 0.15,
    recoverStep: 0.05,
    recoverStableSeconds: 3,
    cooldownSeconds: 0.85,
  },
  // Ultra is both a player-selected premium preset and the strong-desktop default.
  // Keep its governor armed, but wait for sustained 30ms pressure before shedding.
  ultra: {
    targetFps: 60,
    minRenderScaleDesktop: 0.78,
    minRenderScaleMobile: 0.68,
    maxRenderScale: 1,
    dropFrameMs: 30,
    urgentFrameMs: 44,
    recoverFrameMs: 15,
    dropStep: 0.08,
    urgentDropStep: 0.12,
    recoverStep: 0.04,
    recoverStableSeconds: 3,
    cooldownSeconds: 0.85,
  },
  // Insane shares ultra's loose frame thresholds and takes smaller quality steps.
  // Its draw caps stay slightly higher because the preset deliberately draws more.
  insane: {
    targetFps: 60,
    minRenderScaleDesktop: 0.78,
    minRenderScaleMobile: 0.68,
    maxRenderScale: 1,
    dropFrameMs: 30,
    urgentFrameMs: 44,
    recoverFrameMs: 18,
    dropStep: 0.06,
    urgentDropStep: 0.1,
    recoverStep: 0.05,
    recoverStableSeconds: 3,
    cooldownSeconds: 0.85,
  },
};

export const GFX_BUCKET_BANDS: Record<GfxTier, GfxBucketBands> = {
  low: {
    resolution: {
      min: 0.55,
      baseline: 1.0,
      max: 1.0,
      roi: 0.88,
      cost: 'gpu',
      governable: true,
    },
    // Low's four governor-ladder buckets (grass, foliage, lighting, vfx; the other
    // governable-flagged rows predate the rule and keep their own values) are derived
    // FROM medium so the tier is monotonically lighter: baseline and max are
    // medium's x 0.95 (2 decimals), and the minima equal
    // medium's so low can always shed at least as far. These used to sit ABOVE medium
    // (grass/foliage baseline 0.9 vs 0.78/0.74, floors 0.62/0.68 vs 0.5), which made
    // plain low render more than medium. The caps floors in render_budget.ts mirror
    // these minima.
    grass: {
      min: 0.5,
      baseline: 0.74,
      max: 0.86,
      roi: 0.9,
      cost: 'gpu',
      governable: true,
    },
    foliage: {
      min: 0.5,
      baseline: 0.7,
      max: 0.82,
      roi: 0.84,
      cost: 'gpu',
      governable: true,
    },
    props: {
      min: 0.35,
      baseline: 0.5,
      max: 0.62,
      roi: 0.58,
      cost: 'mixed',
      governable: false,
    },
    lighting: {
      min: 0.45,
      baseline: 0.68,
      max: 0.78,
      roi: 0.72,
      cost: 'gpu',
      governable: true,
    },
    materials: {
      min: 0.3,
      baseline: 0.45,
      max: 0.58,
      roi: 0.78,
      cost: 'gpu',
      governable: false,
    },
    waterSky: {
      min: 0.35,
      baseline: 0.7,
      max: 0.8,
      roi: 0.82,
      cost: 'gpu',
      governable: false,
    },
    vfx: {
      min: 0.58,
      baseline: 0.76,
      max: 0.86,
      roi: 0.9,
      cost: 'mixed',
      governable: true,
    },
    characters: {
      // Dormant while governable is false, but the shed floor still states how
      // far the tier COULD go: low matches medium's so the monotonicity sweep
      // holds on every row.
      min: 0.86,
      baseline: 1.0,
      max: 1.0,
      roi: 1.0,
      cost: 'mixed',
      governable: false,
    },
    weapons: {
      min: 1.0,
      baseline: 1.0,
      max: 1.0,
      roi: 1.0,
      cost: 'mixed',
      governable: false,
    },
    worldStreaming: {
      min: 0.25,
      baseline: 0.5,
      max: 0.68,
      roi: 0.62,
      cost: 'cpu',
      governable: true,
    },
    ui: {
      min: 0.75,
      baseline: 0.9,
      max: 1.0,
      roi: 0.86,
      cost: 'cpu',
      governable: false,
    },
    detail: {
      min: 1.0,
      baseline: 1.0,
      max: 1.0,
      roi: 0,
      cost: 'gpu',
      governable: false,
    },
    // Post shed (post_shed_core.ts): this tier builds no sheddable post pass
    // (no SMAA, bloom or AO), so the level has no rung to walk.
    post: {
      min: 1.0,
      baseline: 1.0,
      max: 1.0,
      roi: 0,
      cost: 'gpu',
      governable: false,
    },
  },
  medium: {
    resolution: {
      min: 0.55,
      baseline: 1.0,
      max: 1.0,
      roi: 0.88,
      cost: 'gpu',
      governable: true,
    },
    grass: {
      min: 0.5,
      baseline: 0.78,
      max: 0.9,
      roi: 0.86,
      cost: 'gpu',
      governable: true,
    },
    foliage: {
      min: 0.5,
      baseline: 0.74,
      max: 0.86,
      roi: 0.64,
      cost: 'gpu',
      governable: true,
    },
    props: {
      min: 0.55,
      baseline: 0.7,
      max: 0.82,
      roi: 0.58,
      cost: 'mixed',
      governable: false,
    },
    lighting: {
      min: 0.45,
      baseline: 0.72,
      max: 0.82,
      roi: 0.7,
      cost: 'gpu',
      governable: true,
    },
    materials: {
      min: 0.62,
      baseline: 0.78,
      max: 0.9,
      roi: 0.78,
      cost: 'gpu',
      governable: false,
    },
    waterSky: {
      min: 0.55,
      baseline: 0.78,
      max: 0.9,
      roi: 0.82,
      cost: 'gpu',
      governable: false,
    },
    vfx: {
      min: 0.58,
      baseline: 0.8,
      max: 0.9,
      roi: 0.7,
      cost: 'mixed',
      governable: true,
    },
    characters: {
      min: 0.86,
      baseline: 1.0,
      max: 1.0,
      roi: 1.0,
      cost: 'mixed',
      governable: false,
    },
    weapons: {
      min: 1.0,
      baseline: 1.0,
      max: 1.0,
      roi: 1.0,
      cost: 'mixed',
      governable: false,
    },
    worldStreaming: {
      min: 0.42,
      baseline: 0.7,
      max: 0.82,
      roi: 0.62,
      cost: 'cpu',
      governable: true,
    },
    ui: {
      min: 0.82,
      baseline: 1.0,
      max: 1.0,
      roi: 0.86,
      cost: 'cpu',
      governable: false,
    },
    detail: {
      min: 1.0,
      baseline: 1.0,
      max: 1.0,
      roi: 0,
      cost: 'gpu',
      governable: false,
    },
    // Post shed (post_shed_core.ts): this tier builds no sheddable post pass
    // (no SMAA, bloom or AO), so the level has no rung to walk.
    post: {
      min: 1.0,
      baseline: 1.0,
      max: 1.0,
      roi: 0,
      cost: 'gpu',
      governable: false,
    },
  },
  high: {
    resolution: {
      min: 0.6,
      baseline: 1.0,
      max: 1.0,
      roi: 0.88,
      cost: 'gpu',
      governable: true,
    },
    grass: {
      min: 0.6,
      baseline: 0.88,
      max: 1.0,
      roi: 0.86,
      cost: 'gpu',
      governable: true,
    },
    foliage: {
      min: 0.6,
      baseline: 0.9,
      max: 1.0,
      roi: 0.72,
      cost: 'gpu',
      governable: true,
    },
    props: {
      min: 0.7,
      baseline: 0.88,
      max: 1.0,
      roi: 0.58,
      cost: 'mixed',
      governable: false,
    },
    lighting: {
      min: 0.62,
      baseline: 0.9,
      max: 1.0,
      roi: 0.7,
      cost: 'gpu',
      governable: true,
    },
    materials: {
      min: 0.75,
      baseline: 0.92,
      max: 1.0,
      roi: 0.78,
      cost: 'gpu',
      governable: false,
    },
    waterSky: {
      min: 0.72,
      baseline: 0.92,
      max: 1.0,
      roi: 0.82,
      cost: 'gpu',
      governable: false,
    },
    vfx: {
      min: 0.68,
      baseline: 0.92,
      max: 1.0,
      roi: 0.7,
      cost: 'mixed',
      governable: true,
    },
    characters: {
      min: 0.9,
      baseline: 1.0,
      max: 1.0,
      roi: 1.0,
      cost: 'mixed',
      governable: false,
    },
    weapons: {
      min: 1.0,
      baseline: 1.0,
      max: 1.0,
      roi: 1.0,
      cost: 'mixed',
      governable: false,
    },
    worldStreaming: {
      min: 0.55,
      baseline: 0.88,
      max: 1.0,
      roi: 0.62,
      cost: 'cpu',
      governable: true,
    },
    ui: {
      min: 0.86,
      baseline: 1.0,
      max: 1.0,
      roi: 0.86,
      cost: 'cpu',
      governable: false,
    },
    // Terrain-detail shed (terrain_detail_shed_core.ts): the high TABLE
    // profile sits at the floor (relief 1, 0 taps), so its band is not
    // governable. An Advanced session resolves to this tier too, and its
    // raised dials are admitted by the governor from its own request
    // (RenderBudgetGovernorOptions.terrainDetail), never by this band.
    detail: {
      min: 1.0,
      baseline: 1.0,
      max: 1.0,
      roi: 0,
      cost: 'gpu',
      governable: false,
    },
    // Post shed (post_shed_core.ts): the composer chain's four rungs (SMAA to
    // the fused FXAA grade, bloom tail mips, bloom off, AO passthrough). The
    // band floor is the tier's; the governor ladders only over the rungs the
    // session's OWN built chain carries (RenderBudgetGovernor.setPostShedChain,
    // fed from PostPipeline.shedChain), so an Advanced mix with bloom or AO
    // dialed off never walks a rung that can change nothing.
    post: {
      min: 0,
      baseline: 1.0,
      max: 1.0,
      roi: 0.9,
      cost: 'gpu',
      governable: true,
    },
  },
  ultra: {
    resolution: {
      min: 0.68,
      baseline: 1.0,
      max: 1.0,
      roi: 0.88,
      cost: 'gpu',
      governable: true,
    },
    grass: {
      min: 0.78,
      baseline: 1.0,
      max: 1.0,
      roi: 0.86,
      cost: 'gpu',
      governable: true,
    },
    foliage: {
      min: 0.78,
      baseline: 1.0,
      max: 1.0,
      roi: 0.72,
      cost: 'gpu',
      governable: true,
    },
    props: {
      min: 0.86,
      baseline: 1.0,
      max: 1.0,
      roi: 0.58,
      cost: 'mixed',
      governable: false,
    },
    lighting: {
      min: 0.78,
      baseline: 1.0,
      max: 1.0,
      roi: 0.7,
      cost: 'gpu',
      governable: true,
    },
    materials: {
      min: 0.86,
      baseline: 1.0,
      max: 1.0,
      roi: 0.78,
      cost: 'gpu',
      governable: false,
    },
    waterSky: {
      min: 0.86,
      baseline: 1.0,
      max: 1.0,
      roi: 0.82,
      cost: 'gpu',
      governable: false,
    },
    vfx: {
      min: 0.86,
      baseline: 1.0,
      max: 1.0,
      roi: 0.7,
      cost: 'mixed',
      governable: true,
    },
    characters: {
      min: 0.94,
      baseline: 1.0,
      max: 1.0,
      roi: 1.0,
      cost: 'mixed',
      governable: false,
    },
    weapons: {
      min: 1.0,
      baseline: 1.0,
      max: 1.0,
      roi: 1.0,
      cost: 'mixed',
      governable: false,
    },
    worldStreaming: {
      min: 0.7,
      baseline: 1.0,
      max: 1.0,
      roi: 0.62,
      cost: 'cpu',
      governable: true,
    },
    ui: {
      min: 0.9,
      baseline: 1.0,
      max: 1.0,
      roi: 0.86,
      cost: 'cpu',
      governable: false,
    },
    detail: {
      min: 0,
      baseline: 1.0,
      max: 1.0,
      roi: 0.92,
      cost: 'gpu',
      governable: true,
    },
    // Post shed (post_shed_core.ts): the composer chain's four rungs (SMAA to
    // the fused FXAA grade, bloom tail mips, bloom off, AO passthrough). The
    // band floor is the tier's; the governor ladders only over the rungs the
    // session's OWN built chain carries (RenderBudgetGovernor.setPostShedChain,
    // fed from PostPipeline.shedChain), so an Advanced mix with bloom or AO
    // dialed off never walks a rung that can change nothing.
    post: {
      min: 0,
      baseline: 1.0,
      max: 1.0,
      roi: 0.9,
      cost: 'gpu',
      governable: true,
    },
  },
  // Insane: everything-on. Same bands as ultra (all baselines already sit at
  // 1.0 there); the difference between the two tiers lives in the render
  // layers themselves (worn-stone parallax taps, terrain micro-shadow), not
  // in the governable bucket levels.
  insane: {
    resolution: {
      min: 0.68,
      baseline: 1.0,
      max: 1.0,
      roi: 0.88,
      cost: 'gpu',
      governable: true,
    },
    grass: {
      min: 0.78,
      baseline: 1.0,
      max: 1.0,
      roi: 0.86,
      cost: 'gpu',
      governable: true,
    },
    foliage: {
      min: 0.78,
      baseline: 1.0,
      max: 1.0,
      roi: 0.72,
      cost: 'gpu',
      governable: true,
    },
    props: {
      min: 0.86,
      baseline: 1.0,
      max: 1.0,
      roi: 0.58,
      cost: 'mixed',
      governable: false,
    },
    lighting: {
      min: 0.78,
      baseline: 1.0,
      max: 1.0,
      roi: 0.7,
      cost: 'gpu',
      governable: true,
    },
    materials: {
      min: 0.86,
      baseline: 1.0,
      max: 1.0,
      roi: 0.78,
      cost: 'gpu',
      governable: false,
    },
    waterSky: {
      min: 0.86,
      baseline: 1.0,
      max: 1.0,
      roi: 0.82,
      cost: 'gpu',
      governable: false,
    },
    vfx: {
      min: 0.86,
      baseline: 1.0,
      max: 1.0,
      roi: 0.7,
      cost: 'mixed',
      governable: true,
    },
    characters: {
      min: 0.94,
      baseline: 1.0,
      max: 1.0,
      roi: 1.0,
      cost: 'mixed',
      governable: false,
    },
    weapons: {
      min: 1.0,
      baseline: 1.0,
      max: 1.0,
      roi: 1.0,
      cost: 'mixed',
      governable: false,
    },
    worldStreaming: {
      min: 0.7,
      baseline: 1.0,
      max: 1.0,
      roi: 0.62,
      cost: 'cpu',
      governable: true,
    },
    ui: {
      min: 0.9,
      baseline: 1.0,
      max: 1.0,
      roi: 0.86,
      cost: 'cpu',
      governable: false,
    },
    detail: {
      min: 0,
      baseline: 1.0,
      max: 1.0,
      roi: 0.92,
      cost: 'gpu',
      governable: true,
    },
    // Post shed (post_shed_core.ts): the composer chain's four rungs (SMAA to
    // the fused FXAA grade, bloom tail mips, bloom off, AO passthrough). The
    // band floor is the tier's; the governor ladders only over the rungs the
    // session's OWN built chain carries (RenderBudgetGovernor.setPostShedChain,
    // fed from PostPipeline.shedChain), so an Advanced mix with bloom or AO
    // dialed off never walks a rung that can change nothing.
    post: {
      min: 0,
      baseline: 1.0,
      max: 1.0,
      roi: 0.9,
      cost: 'gpu',
      governable: true,
    },
  },
};

function bucketBaselines(bands: GfxBucketBands): GfxBucketLevels {
  return {
    resolution: bands.resolution.baseline,
    grass: bands.grass.baseline,
    foliage: bands.foliage.baseline,
    props: bands.props.baseline,
    lighting: bands.lighting.baseline,
    materials: bands.materials.baseline,
    waterSky: bands.waterSky.baseline,
    vfx: bands.vfx.baseline,
    characters: bands.characters.baseline,
    weapons: bands.weapons.baseline,
    worldStreaming: bands.worldStreaming.baseline,
    ui: bands.ui.baseline,
    detail: bands.detail.baseline,
    post: bands.post.baseline,
  };
}

export function graphicsPresetLabel(
  value: number | undefined,
): 'low' | 'medium' | 'high' | 'ultra' | 'insane' | 'advanced' {
  switch (Math.round(value ?? DEFAULT_PRESET)) {
    case PRESET_LOW:
      return 'low';
    case PRESET_MEDIUM:
      return 'medium';
    case PRESET_HIGH:
      return 'high';
    case PRESET_ULTRA:
      return 'ultra';
    case PRESET_ADVANCED:
      return 'advanced';
    case PRESET_INSANE:
      return 'insane';
    default:
      return 'low';
  }
}

export function shouldUseAutoGovernor(_tier: GfxTier, search: string): boolean {
  const params = new URLSearchParams(search);
  const override = params.get('governor') ?? params.get('autoGovernor');
  if (override === '1' || override === 'true' || override === 'on') return true;
  if (override === '0' || override === 'false' || override === 'off') return false;
  // Every resolved tier keeps the runtime governor armed. Ultra and insane use deliberately loose
  // GFX_BUDGETS thresholds, so they react only to sustained 30ms pressure or an urgent 44ms frame
  // instead of fighting a premium preset on a transient dip.
  return true;
}

export function configureMaskedDoubleSidedVegetationMaterial<T extends THREE.Material>(mat: T): T {
  mat.side = THREE.DoubleSide;
  mat.transparent = false;
  mat.alphaHash = false;
  mat.forceSinglePass = true;
  mat.depthTest = true;
  mat.depthWrite = true;
  return mat;
}

function settingsFor(tier: GfxTier, hints?: Partial<GfxRuntimeHints>): GfxSettings {
  const bucketBands = GFX_BUCKET_BANDS[tier];
  const weakIntegratedGpu = isWeakIntegratedGpu(hints?.gpuRenderer);
  // The one shared adapter classifier ('weak' already delegates to isWeakIntegratedGpu).
  const gpuClass = classifyGpuRenderer(hints?.gpuRenderer);
  // WKWebView's WebContent/GPU process has a hard resident-memory ceiling which is independent
  // of frame rate. The runtime governor can reduce draw cost after a slow submit, but it cannot
  // reclaim already-created textures, programs, materials, or rigs. Keep the player's selected
  // tier (and its density/VFX progression) while routing every iOS WebKit host through the
  // bounded-residency material/world path from scene construction onward.
  //
  // This used to require hints.nativeApp === true, restricting the whole profile (render
  // settings AND the streamed/deferred asset-loading paths it also gates: see
  // characters/assets.ts streamedUrls/eagerSkinAtlases, foliage.ts/props.ts extractParts) to
  // the packaged app. Mobile Safari and every other iOS browser run under the SAME WebKit
  // engine and the SAME per-process WebContent memory ceiling (see safeStartupGraphicsPreset's
  // isIosWebkit and the sibling tightMemoryProfile below, both of which already treated Safari
  // and the native shell identically): only two narrow signals (nativeApp, or a stamped
  // tightMemory marker) ever routed a plain-browser iOS session through the bounded path, so an
  // un-flagged iPhone (e.g. any iPhone with more than the 4 GB-class RAM the tightMemory marker
  // requires, which is most modern iPhones) playing in Safari got the full eager/unbounded
  // residency profile and crashed under ordinary play exactly the way the packaged app used to
  // before this profile existed for it.
  const iosMemoryProfile = hints?.platform === 'ios';
  // The stricter 4 GB-class rung. The native shell can measure physicalMemory,
  // while either native WKWebView or iOS Safari can stamp the same marker after
  // a foreground entry kill. Both WebKit hosts share the WebContent ceiling.
  const tightMemoryProfile = hints?.platform === 'ios' && hints?.tightMemory === true;
  // Phone-class browsers live under a hard per-process memory ceiling (iOS WebKit evicts the
  // WebContent process outright); shed the largest one-shot GPU allocations there. Shadow-map
  // texels, MSAA, and DPR are cosmetic sharpness only, so this never crosses the
  // graphics-settings fairness line.
  const constrainedMemory =
    iosMemoryProfile ||
    isConstrainedBrowser({
      deviceMemory: hints?.deviceMemory,
      maxTouchPoints: hints?.maxTouchPoints ?? 0,
      coarsePointer: hints?.coarsePointer ?? false,
      narrowViewport: hints?.narrowViewport ?? false,
    });
  const aaPolicy = gfxAaPolicy(tier, {
    constrainedMemory,
    iosMemoryProfile,
    tightMemory: tightMemoryProfile,
  });
  // lowPlus is art direction for fragment-bound weak GPUs (fatter grass cards, the
  // terrain lowShade emissive), not a load reduction: applying it to EVERY low-tier
  // session made plain low draw richer than medium. Gate it to the cohort it was
  // authored for, reusing the file's one adapter classifier rather than a second
  // regex set. classifyGpuRenderer returns 'unknown' for a masked or absent adapter
  // string, so an unclassifiable session lands on plain low, the lighter default.
  // Hoisted out of the literal so denseDressing below can extend the cohort.
  const lowPlus =
    iosMemoryProfile || (tier === 'low' && (gpuClass === 'weak' || gpuClass === 'software'));
  // Hoisted out of the literal so the grass-card ladder below can key off the
  // same cohort the lean model set and the lean LOD table use.
  const leanFoliage = tier === 'low' || (tier === 'medium' && weakIntegratedGpu);
  // Anisotropy ladder for colour maps; normals take half of it. Derived from
  // the TIER (plus the memory profiles, which constrainedMemory already folds
  // iosMemoryProfile into) and nothing else on purpose: the GLB loader stamps
  // a parsed texture's anisotropy before the world renderer ever uploads it,
  // and a value that also read the live adapter string would differ between
  // the import-time profile and the post-initGfxTier one for the same tier.
  const colourAnisotropy =
    constrainedMemory || tier === 'low' ? 1 : tier === 'medium' ? 2 : tier === 'high' ? 4 : 8;
  let settings: GfxSettings = {
    graphicsConfigVersion: GFX_CONFIG_VERSION,
    tier,
    effectsTier: tier,
    bucketBands,
    bucketBaselines: bucketBaselines(bucketBands),
    budget: GFX_BUDGETS[tier],
    autoGovernor: shouldUseAutoGovernor(tier, hints?.search ?? ''),
    composer: !iosMemoryProfile && gfxTierAtLeast(tier, 'high'),
    gradePass: !iosMemoryProfile && gfxTierAtLeast(tier, 'medium'),
    // N8AO runs on the composer tiers: half-res + Low quality on high keeps
    // it ~1ms-class on real GPUs; ultra and insane get full-res Medium
    ao: !iosMemoryProfile && gfxTierAtLeast(tier, 'high'),
    msaaSamples: aaPolicy.msaaSamples,
    pixelRatioCap: aaPolicy.pixelRatioCap,
    // Shadows are cosmetic and duplicate the visible scene draw. Both constrained browsers and
    // the stricter iOS WebKit residency profile remove that duplicate pass.
    dynamicShadows: tier !== 'low' && !constrainedMemory,
    // 2560 is the working map size for every tier that is not paying for a
    // showcase: at the 210 yd ortho box it is 0.082 yd per texel against
    // 4096's 0.051, and the sun's own PCF radius (2.25 texels) filters over
    // more than that difference, so High reads the same for 2.56x fewer texels
    // (2560^2 / 4096^2) on a pass that is already about a third of the frame's
    // draw calls. 4096 is gated on `gfxTierAtLeast(tier, 'ultra')` rather than
    // spelled as the fall-through arm, so a NEW top tier added below ultra
    // defaults to the cheap side instead of silently inheriting the showcase
    // allocation.
    shadowMap: iosMemoryProfile
      ? 1024
      : tier === 'low'
        ? 2048
        : constrainedMemory
          ? tier === 'medium'
            ? 1536
            : 2048
          : gfxTierAtLeast(tier, 'ultra')
            ? 4096
            : 2560,
    standardMaterials: !iosMemoryProfile && gfxTierAtLeast(tier, 'medium'),
    sceneryDetail: true,
    sceneryGeometryLodDistance: gfxTierAtLeast(tier, 'medium') ? 0 : 180,
    // Cells on every tier: with fog as the view distance a whole-zone batch
    // is mostly out of sight, and a cell is what lets the frustum and the
    // shadow box drop the rest.
    coconutCellSize: 128,
    lowReadabilityLighting: !gfxTierAtLeast(tier, 'medium'),
    // Round-10 detail-knob defaults (see the interface comment): High takes the
    // existing Advanced-Medium profile to bound its steady cost (basic worn
    // surface, reduced carpet, cavity-only relief). Ultra and Insane request
    // the parallax walk (worn_stone.ts compiles the same two-read walk for
    // both; the request sets the clamp share and feeds the live shed).
    ditheredGhostFade: !gfxTierAtLeast(tier, 'high'),
    surfaceDetail: !iosMemoryProfile && gfxTierAtLeast(tier, 'high'),
    surfaceDetailTaps: tier === 'insane' ? 4 : gfxTierAtLeast(tier, 'ultra') ? 3 : 0,
    surfaceDetailClampK: tier === 'insane' ? 1 : tier === 'ultra' ? 0.85 : 0,
    anisotropy: colourAnisotropy,
    normalAnisotropy: Math.max(1, colourAnisotropy / 2),
    bladeCarpetRadius: iosMemoryProfile
      ? 0
      : gfxTierAtLeast(tier, 'ultra')
        ? 34
        : tier === 'high'
          ? 24
          : 0,
    // The full meadow is what Ultra and Insane buy. High, the first level
    // with blades at all, takes the lighter one: grass is the largest share
    // of its triangles.
    meadowDetail: gfxTierAtLeast(tier, 'ultra') ? 2 : 1,
    cliffScree: !iosMemoryProfile && gfxTierAtLeast(tier, 'ultra'),
    // Painted clutter (Studio Paint Clutter stamps). Originally High-and-up
    // (SPACEY: "only renders when the graphics are set high enough, even if
    // painted in the Studio"), but MEDIUM is the auto-default for every Apple
    // Silicon Mac, resolveDefaultGraphicsPreset returns PRESET_MEDIUM there
    // for THERMAL reasons, not because the GPU is weak, so a High gate hid
    // authored ground dressing from a large class of perfectly capable
    // machines, and from the map's own author in playtest while the editor
    // (which forces the layer on) still showed it. Medium now draws it in a
    // TIGHT ring instead: cost scales with the radius squared, so 30yd buys
    // the dressing the player is actually looking at for well under the full
    // 45yd bill. Low and the iOS memory profile still build nothing.
    cityClutter: !iosMemoryProfile && gfxTierAtLeast(tier, 'medium'),
    cityClutterRadius: gfxTierAtLeast(tier, 'insane')
      ? 75
      : gfxTierAtLeast(tier, 'ultra')
        ? 60
        : gfxTierAtLeast(tier, 'high')
          ? 45
          : 30,
    canopyDetail: !iosMemoryProfile && gfxTierAtLeast(tier, 'ultra'),
    // Insane is the declared showcase tier and only ever a manual opt-in, so
    // it keeps the full six; ultra takes the AO half over a tightened band.
    canopyDetailTaps: iosMemoryProfile
      ? CANOPY_TAPS_OFF
      : gfxTierAtLeast(tier, 'insane')
        ? CANOPY_TAPS_FULL
        : gfxTierAtLeast(tier, 'ultra')
          ? CANOPY_TAPS_AO_ONLY
          : CANOPY_TAPS_OFF,
    terrainRelief: iosMemoryProfile
      ? 0
      : gfxTierAtLeast(tier, 'ultra')
        ? 3
        : tier === 'high'
          ? 1
          : 0,
    aoFullRes: gfxTierAtLeast(tier, 'ultra'),
    smaa: aaPolicy.postAa === 'smaa',
    fxaa: aaPolicy.postAa === 'fxaa-grade',
    bloom: !iosMemoryProfile && gfxTierAtLeast(tier, 'high'),
    terrainCastShadows: tier !== 'low' && !constrainedMemory,
    lowPlus,
    // Tree and rock placement must match across clients because those decorations
    // occlude world sightlines. Keep the constrained profile on the full placement
    // set and reduce only non-occluding grass below.
    leanFoliage,
    // The dressing compensation cohort (interface comment carries the why):
    // lowPlus plus the leanFoliage medium session, which the lowPlus re-key
    // had silently stripped of its denser-dressing compensation.
    denseDressing: lowPlus || (tier === 'medium' && weakIntegratedGpu),
    grassRadius: tightMemoryProfile
      ? 34
      : iosMemoryProfile
        ? 52
        : tier === 'low'
          ? 72
          : tier === 'medium'
            ? constrainedMemory
              ? 62
              : 76
            : 82,
    grassStep: tightMemoryProfile
      ? 3.8
      : iosMemoryProfile
        ? 2.75
        : tier === 'low'
          ? 2.05
          : tier === 'medium'
            ? constrainedMemory
              ? 2.35
              : 2.0
            : 1.8,
    // The card ladder (see the interface comment). Lean keeps the legacy pair;
    // the cap card, which the carpet tiers already collapse near the player,
    // is what ultra and insane buy over medium and high.
    grassCardsPerTuft: leanFoliage
      ? GRASS_CARDS_LEAN
      : gfxTierAtLeast(tier, 'ultra')
        ? GRASS_CARDS_FULL
        : GRASS_CARDS_MID,
    farGrassDensityFloor: iosMemoryProfile
      ? 0.5
      : constrainedMemory
        ? 0.55
        : tier === 'low'
          ? 0.55
          : tier === 'medium'
            ? 0.62
            : tier === 'high'
              ? 0.7
              : tier === 'ultra'
                ? 0.75
                : 0.8,
    terrainSplat: !iosMemoryProfile && gfxTierAtLeast(tier, 'medium'),
    windSway: true,
    maxPointLights: iosMemoryProfile ? 2 : constrainedMemory ? 3 : 6,
    constrainedMemory,
    iosMemoryProfile,
    tightMemory: tightMemoryProfile,
    placedTextureTier: constrainedMemory ? 'quarter' : tier === 'low' ? 'half' : 'full',
    // Bounded on EVERY profile, desktop included. A pooled visual retains its
    // per-instance Skeleton and GPU bone-matrix DataTexture so a re-entering
    // mob/NPC skips the skeleton re-upload hitch pooling exists for, and the
    // pool evicts least-recently-released first (characters/visual_pool.ts),
    // so a finite cap trims the cold tail, never the hot working set: an
    // evicted key transparently rebuilds on its next request. Desktop 128: the
    // hitch referee's crowd/churn/soak calibration peaked at 57 to 72
    // simultaneously pooled visuals (docs/perf/hitch), production crowds run
    // larger, and pool keys are per template (per-instance rift color/scale
    // jitter is applied at acquire time, no longer minting dead
    // never-matching keys), so roughly 2x the observed peak keeps ordinary
    // reuse intact while capping worst-case retention. The historical desktop
    // POSITIVE_INFINITY retained every despawned character visual until
    // profile reset, the C1 memory ratchet in crowded sessions. The
    // constrained ladder sheds reuse for memory headroom: 24 on
    // constrained-memory browsers, then 6/4 on the two iOS WebKit residency
    // profiles, mirroring maxPooledObjects below.
    maxPooledCharacterVisuals: tightMemoryProfile
      ? 4
      : iosMemoryProfile
        ? 6
        : constrainedMemory
          ? 24
          : 128,
    // The ground-object reuse pool (harvest nodes, loot piles, quest pickups) had NO cap at
    // all on any platform, not even the two narrow iOS memory profiles: every distinct item
    // template a player interacted with stayed retained (Group/Object3D graph, never GPU
    // geometry/material, those are shared per-item template references) for the rest of the
    // session. Professions gathering in particular streams through many distinct nodes in a
    // few minutes, so this was unbounded, progressive growth on exactly the cadence the
    // mobile-disconnect reports described. Bounded on the same constrained-device tiers as
    // maxPooledCharacterVisuals above; desktop keeps the historical unbounded pool.
    maxPooledObjects: tightMemoryProfile
      ? 4
      : iosMemoryProfile
        ? 6
        : constrainedMemory
          ? 24
          : Number.POSITIVE_INFINITY,
    // Extra articulated rigs are skinning + draw-call cost, so the phone-class
    // memory profiles and the low tier (which includes software GL) opt out and
    // keep the straight-to-frozen far LOD.
    farCharacterAnimScale:
      tier === 'low' || constrainedMemory || iosMemoryProfile ? 1 : FAR_ANIM_RANGE_SCALE_MAX,
    // The far-layer rung (zone_air_core.ts, the layered haze). ONE rung for every
    // preset: detail runs to the zone's own range and the far land stands past
    // it as hazed silhouettes (height_haze_core.ts, "THE HAZE KNEE").
    // How it got here, in the maintainer's words. 2026-11-24, after playing the
    // rungs of the first layered haze: "the low setting of the draw distance is
    // what we want ... low draw distance should just be the option" (far trees
    // and buildings showed through a haze that was not half solid where they
    // ended). Then, the same day, on that fog wall: "the trees pop out of
    // nowhere", "need to not see floating trees in the distance", "go back to
    // our references ... match that draw distance", "fade out in the background
    // type shit, show silhouettes and that". So the wall's own job is kept (the
    // haze is most of the way to solid where detail ends) and the far land is
    // back behind it. The View Distance dial stays gone (ui/options_view.ts);
    // which profiles can afford the far land at all is farFieldPolicy's call
    // (far_terrain_core.ts), not this field's.
    vistaTier: 'medium',
    waterTier: tier,
  };
  if (hints?.graphicsPreset === PRESET_ADVANCED) {
    // The Advanced custom mix maps each persisted sub-setting onto the SAME
    // derived knobs the tier ladder sets above, level by level. Stored values
    // are backward-compatible: the historical binary rows persisted 0 (Low)
    // and 1 (High), which land on levels 0 and 2 of the new four-step ladder
    // (0 / 0.5 / 1 / 2 -> level 0..3), so nobody's saved mix changes meaning.
    const levelOf = (value: number): number =>
      value < 0.25 ? 0 : value < 0.75 ? 1 : value < 1.5 ? 2 : 3;
    // Terrain Detail: Low keeps the historical splat-off path; Medium takes
    // cavity shading only; High adds the parallax walk; Insane the micro
    // sun-shadow (the tier ladder's high=2 / ultra+=3 executions).
    const terrainLevel = levelOf(hints.terrainDetail ?? 1);
    if (terrainLevel === 0) settings = { ...settings, terrainSplat: false, terrainRelief: 0 };
    else settings = { ...settings, terrainRelief: terrainLevel };
    // Foliage Density: Low keeps the historical sparse card tufts (and no
    // overhaul layers); Medium buys a reduced blade carpet; High the full
    // carpet plus cliff scree and canopy clump detail;
    // Insane extends the carpet ring past the tier ladder's 34u.
    // The meadow detail follows the carpet it rides: the lighter meadow with
    // the reduced carpet (the High preset's own pairing), the full one from
    // the full carpet up. Every level writes it, so no mix inherits the base.
    const foliageLevel = levelOf(hints.foliageDensity ?? 1);
    if (foliageLevel === 0)
      settings = {
        ...settings,
        grassRadius: 34,
        grassStep: 3.8,
        farGrassDensityFloor: 0.5,
        bladeCarpetRadius: 0,
        meadowDetail: 1,
        cliffScree: false,
        canopyDetail: false,
        canopyDetailTaps: CANOPY_TAPS_OFF,
        grassCardsPerTuft: GRASS_CARDS_LEAN,
      };
    else if (foliageLevel === 1)
      settings = {
        ...settings,
        farGrassDensityFloor: 0.62,
        bladeCarpetRadius: 24,
        meadowDetail: 1,
        cliffScree: false,
        canopyDetail: false,
        canopyDetailTaps: CANOPY_TAPS_OFF,
        grassCardsPerTuft: leanFoliage ? GRASS_CARDS_LEAN : GRASS_CARDS_MID,
      };
    else if (foliageLevel === 2)
      settings = {
        ...settings,
        bladeCarpetRadius: 34,
        meadowDetail: 2,
        cliffScree: true,
        canopyDetail: true,
        canopyDetailTaps: CANOPY_TAPS_AO_ONLY,
        grassCardsPerTuft: leanFoliage ? GRASS_CARDS_LEAN : GRASS_CARDS_FULL,
      };
    else
      settings = {
        ...settings,
        farGrassDensityFloor: 0.85,
        bladeCarpetRadius: 40,
        meadowDetail: 2,
        cliffScree: true,
        canopyDetail: true,
        canopyDetailTaps: CANOPY_TAPS_FULL,
        grassCardsPerTuft: leanFoliage ? GRASS_CARDS_LEAN : GRASS_CARDS_FULL,
      };
    // Surface Detail (the town-cost dial): Off sheds the whole worn layer;
    // Basic keeps the detail normals + AO grime without the parallax walk;
    // Full runs the ultra execution (the two-read walk at the 0.85 clamp);
    // Insane the same walk at the full clamp.
    const surfaceLevel = levelOf(hints.surfaceDetail ?? 1);
    if (surfaceLevel === 0)
      settings = {
        ...settings,
        surfaceDetail: false,
        surfaceDetailTaps: 0,
        surfaceDetailClampK: 0,
      };
    else if (surfaceLevel === 1)
      settings = { ...settings, surfaceDetailTaps: 0, surfaceDetailClampK: 0 };
    else if (surfaceLevel === 2)
      settings = { ...settings, surfaceDetailTaps: 3, surfaceDetailClampK: 0.85 };
    else settings = { ...settings, surfaceDetailTaps: 4, surfaceDetailClampK: 1 };
    // Effects & Lighting: Low is the region-safe grade-only mini composer (the
    // medium tier's post profile, with the grade-fused FXAA in place of
    // full-frame SMAA); Medium adds N8AO; High the full
    // high-tier stack (AO + bloom + SMAA). The level-0 test keeps the shared
    // EFFECTS_QUALITY_LOW_CUTOFF constant so the HUD effect tier and the 3D
    // renderer still downgrade at the same threshold.
    const effectsValue = hints.effectsQuality ?? 1;
    if (effectsValue < EFFECTS_QUALITY_LOW_CUTOFF)
      settings = {
        ...settings,
        effectsTier: 'low',
        composer: false,
        gradePass: true,
        ao: false,
        aoFullRes: false,
        bloom: false,
        smaa: false,
        // Dropping to the grade-only chain drops the SMAA tail with it, so the
        // fused arm is what keeps this mix anti-aliased at all. Granted on any
        // device whose policy grants post AA, not just the medium tier's own
        // 'fxaa-grade': a memory-tight profile whose policy is 'none' still
        // gets nothing. The AA dial below then applies.
        fxaa: aaPolicy.postAa !== 'none',
        maxPointLights: Math.min(settings.maxPointLights, 3),
      };
    else if (effectsValue < 0.75)
      settings = { ...settings, ao: true, aoFullRes: false, bloom: false, smaa: false };
    // Shadow Quality: pure map-size steps (1024 / 2560 / 4096); terrain-cast
    // shadows join at High, matching the tier ladder where every
    // dynamic-shadow tier casts terrain. The ladder caps at 4096: the retired
    // Insane rung's single 8192x8192 target was a ~256 MB-class GPU
    // allocation redrawn every frame for marginal visible gain, so a
    // historical stored Insane value lands on the top rung here (and the
    // settings store clamps it to High on its next write).
    //
    // The top rung WRITES 4096 rather than falling through to the tier base:
    // the High base is 2560 now, and a stored dial value has to keep the map
    // size the player chose. It stays inside the device policy, so a
    // constrained or iOS-memory profile keeps its own smaller base (that arm
    // is what the retired explicit 8192 write used to override).
    const shadowLevel = levelOf(hints.shadowQuality ?? 1);
    if (shadowLevel === 0) settings = { ...settings, shadowMap: 1024, terrainCastShadows: false };
    else if (shadowLevel === 1)
      settings = { ...settings, shadowMap: 2560, terrainCastShadows: false };
    else if (!constrainedMemory && !iosMemoryProfile) settings = { ...settings, shadowMap: 4096 };
    // Per-effect switches (round 12), layered AFTER Effects & Lighting and
    // authoritative over its per-effect writes: Effects & Lighting stays the
    // post-CHAIN master (its Low arm sheds the composer, and with no composer
    // there is no pass for AO or bloom to run on, so this block is skipped
    // there and the else arm below takes over for the one dial that still has
    // something to control), while these dials own the individual passes. A pre-round-12 mix stores
    // no values for them, so each dial's absent default DERIVES from the
    // stored effectsQuality and reproduces the old bundle byte for byte. The
    // AA dial can only DISABLE what the device policy grants (a memory-tight
    // profile whose policy is 'none' never gains a tail pass from it), and
    // Ambient Occlusion Full is how an Advanced mix reaches the full-res AO
    // the ultra/insane tiers run.
    if (settings.composer) {
      const aoDial =
        hints.ambientOcclusion ?? (effectsValue >= EFFECTS_QUALITY_LOW_CUTOFF ? 0.5 : 0);
      const bloomDial = hints.bloomQuality ?? (effectsValue >= 0.75 ? 1 : 0);
      const aaDial = hints.antiAliasing ?? (effectsValue >= 0.75 ? 1 : 0);
      settings = {
        ...settings,
        ao: aoDial >= 0.25,
        aoFullRes: aoDial >= 0.75,
        bloom: bloomDial >= 0.5,
        smaa: aaPolicy.postAa === 'smaa' && aaDial >= 0.5,
      };
    } else {
      // The grade-fused FXAA is the only edge AA a grade-only mix can carry, so
      // it answers to the same AA dial, which the block above cannot reach: that
      // one is gated on a composer this mix has none of. Disable-only there,
      // disable-only here. Its default is ON rather than deriving from
      // effectsQuality, because this arm is new: there is no stored pre-round-12
      // mix of it to reproduce byte for byte, and a grade-only mix that silently
      // opted out of AA would be the surprising reading.
      settings = { ...settings, fxaa: settings.fxaa && (hints.antiAliasing ?? 1) >= 0.5 };
    }
    // View Distance / Water Quality: whole-tier remaps for the two subsystems
    // that plan against a tier (the far-field policy still applies its own
    // capability laws on top). Level 0/1/2/3 climbs low / medium / high, then
    // the top rung each ladder actually distinguishes: the vista's insane 8yd
    // grid (high and ultra share one plan), the water field's ultra 128 cells.
    // View Distance is no longer a dial: every mix runs the one layered rung
    // (see the preset's vistaTier above). A stored viewDistance is read by nothing.
    settings = { ...settings, vistaTier: 'medium' };
    const waterLevel = levelOf(hints.waterQuality ?? 1);
    settings = {
      ...settings,
      waterTier:
        waterLevel === 0
          ? 'low'
          : waterLevel === 1
            ? 'medium'
            : waterLevel === 2
              ? 'high'
              : 'ultra',
    };
    // Character Detail: Off collapses distant rigs straight to the frozen far
    // mesh; On keeps the base profile's animated far band (never raised above
    // the profile ceiling, so constrained devices stay collapsed either way).
    if ((hints.characterDetail ?? 1) < 0.5) settings = { ...settings, farCharacterAnimScale: 1 };
    // Camera Ghost: the dial picks the style outright, in both directions.
    if (hints.ghostFade !== undefined)
      settings = { ...settings, ditheredGhostFade: hints.ghostFade < 0.5 };
    // Dynamic Lights: Low keeps the constrained-device point-light pool
    // (fewer live torches and night lights), never raised above the base.
    if ((hints.dynamicLights ?? 1) < 0.5)
      settings = { ...settings, maxPointLights: Math.min(settings.maxPointLights, 3) };
    // Particle Effects: narrow the governable vfx budget band. The governor's
    // machinery is untouched; Medium stops it raising past the tier baseline,
    // Low pins the band at its floor. Purely a band clamp, so a tier retune
    // flows through unchanged.
    const vfxLevel = hints.particleEffects ?? 1;
    if (vfxLevel < 0.75) {
      const band = settings.bucketBands.vfx;
      const vfx =
        vfxLevel < 0.25
          ? { ...band, baseline: band.min, max: band.min }
          : { ...band, max: band.baseline };
      settings = {
        ...settings,
        bucketBands: { ...settings.bucketBands, vfx },
        bucketBaselines: { ...settings.bucketBaselines, vfx: vfx.baseline },
      };
    }
  }
  // Cel-shading R&D look (`?cel=on`): its ink rides the output grade, so Low
  // takes the grade-only chain instead of the direct path (celNeedsGradePass).
  // Explicit `?gfxo=` overrides still win: they apply after this.
  if (celNeedsGradePass(celShadingSettings(), settings.gradePass, hints?.platform)) {
    settings = { ...settings, gradePass: true };
  }
  return applyGfxOverridesFromSearch(settings, hints?.search ?? '');
}

export function forcedTierFromSearch(search: string): GfxTier | null {
  const params = new URLSearchParams(search);
  if (params.has('lowgfx')) return 'low';
  const g = params.get('gfx');
  return g === 'low' || g === 'medium' || g === 'high' || g === 'ultra' || g === 'insane'
    ? g
    : null;
}

function storedNumericSetting(key: string): number | undefined {
  if (typeof localStorage === 'undefined') return undefined;
  try {
    const raw = JSON.parse(localStorage.getItem('woc_settings') ?? 'null') as Record<
      string,
      unknown
    > | null;
    const value = raw && typeof raw === 'object' ? raw[key] : undefined;
    return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

/** The stored View Distance dial, read through the one-time move
 *  (view_defaults_core.ts): until the store is marked moved it reads as the
 *  current default, so a returning Advanced player gets the zone air on the
 *  first frame instead of the old far vista. */
function storedViewDistance(): number | undefined {
  let applied = false;
  try {
    const raw = JSON.parse(localStorage.getItem('woc_settings') ?? 'null') as Record<
      string,
      unknown
    > | null;
    applied = raw?.layeredHazeDefaultApplied === true;
  } catch {
    // no store, or an unreadable one: nothing has been moved yet
  }
  return movedViewDistance(storedNumericSetting('viewDistance'), applied);
}

// The session's GPU renderer string never changes, so probe it at most once and
// release the throwaway context immediately. runtimeHints() is called several
// times during boot (the module-load GFX best-guess, firstRunGraphicsPreset, and
// initGfxTier), and a fresh canvas context per call would ORPHAN one WebGL context
// each: browsers cap live contexts near 16, and exhausting them is exactly what
// starved the world models before the PR901 release-on-teardown fix. One probe,
// one context, lost the moment its renderer string is read, cached thereafter.
let gpuRendererProbed = false;
let probedGpuRenderer: string | undefined;

let probedGpuParallelCompile: boolean | undefined;

function probeGpuRenderer(): string | undefined {
  if (gpuRendererProbed) return probedGpuRenderer;
  gpuRendererProbed = true;
  const probe = readGpuRendererString();
  probedGpuRenderer = probe?.renderer;
  probedGpuParallelCompile = probe?.parallelCompile;
  return probedGpuRenderer;
}

function readGpuRendererString():
  | { renderer: string; parallelCompile: boolean | undefined }
  | undefined {
  if (typeof document === 'undefined') return undefined;
  let gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
  try {
    const canvas = document.createElement('canvas');
    gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    if (!gl) return undefined;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(
      dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    );
    return { renderer, parallelCompile: listsParallelShaderCompile(gl) };
  } catch {
    return undefined;
  } finally {
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  }
}

/** The extension-list read on its own: a context that cannot list its
 *  extensions leaves the answer UNKNOWN (the shell keeps its trial rung on
 *  undefined) and never costs the renderer string read beside it. */
function listsParallelShaderCompile(
  gl: WebGLRenderingContext | WebGL2RenderingContext,
): boolean | undefined {
  if (typeof gl.getSupportedExtensions !== 'function') return undefined;
  try {
    const listed = gl.getSupportedExtensions();
    return listed ? listed.includes('KHR_parallel_shader_compile') : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The session's UNMASKED_RENDERER_WEBGL adapter-name string (probed at most
 * once, cached; see probeGpuRenderer above). Undefined in Node or when the
 * browser refuses debug renderer info. Consumed by
 * src/game/hybrid_gpu_detect.ts for the boot-time hybrid-GPU notice, which
 * needs the same adapter string classifyGpuRenderer/isWeakIntegratedGpu
 * already classify, without re-probing a second throwaway context.
 */
export function activeGpuRendererName(): string | undefined {
  return probeGpuRenderer();
}

/** Whether the same boot probe's context listed KHR_parallel_shader_compile:
 *  the desktop shell's Vulkan trial reads it beside the renderer string (ANGLE's
 *  Vulkan backend exposes the extension only under an opt-in feature the shell
 *  switches on, and judges from this whether the switch took). Undefined when
 *  no context could be probed. */
export function activeGpuParallelCompile(): boolean | undefined {
  probeGpuRenderer();
  return probedGpuParallelCompile;
}

/** Tier explicitly requested via URL, or null when it should be auto-detected. */
export function urlForcedTier(): GfxTier | null {
  if (typeof location === 'undefined') return null;
  return forcedTierFromSearch(location.search);
}

type RuntimeDeviceHints = Omit<GfxCapabilities, 'gpuRenderer' | 'softwareRendering'>;

function runtimeDeviceHints(): RuntimeDeviceHints {
  const nav =
    typeof navigator !== 'undefined' ? (navigator as Navigator & { deviceMemory?: number }) : null;
  return {
    deviceMemory: nav?.deviceMemory,
    hardwareConcurrency: nav?.hardwareConcurrency,
    maxTouchPoints: nav?.maxTouchPoints ?? 0,
    coarsePointer:
      typeof matchMedia !== 'undefined' ? matchMedia('(pointer: coarse)').matches : false,
    narrowViewport:
      typeof matchMedia !== 'undefined'
        ? matchMedia('(max-width: 940px)').matches || matchMedia('(max-height: 760px)').matches
        : false,
    nativeApp: NATIVE_APP,
    tightMemory: tightMemoryDeviceHint(),
    platform: mobilePlatformFromNavigator(nav),
  };
}

function runtimeHints(): GfxRuntimeHints {
  return {
    ...runtimeDeviceHints(),
    search: typeof location !== 'undefined' ? location.search : '',
    gpuRenderer: probeGpuRenderer(),
    graphicsPreset: storedNumericSetting('graphicsPreset'),
    terrainDetail: storedNumericSetting('terrainDetail'),
    foliageDensity: storedNumericSetting('foliageDensity'),
    effectsQuality: storedNumericSetting('effectsQuality'),
    shadowQuality: storedNumericSetting('shadowQuality'),
    surfaceDetail: storedNumericSetting('surfaceDetail'),
    antiAliasing: storedNumericSetting('antiAliasing'),
    bloomQuality: storedNumericSetting('bloomQuality'),
    ambientOcclusion: storedNumericSetting('ambientOcclusion'),
    viewDistance: storedViewDistance(),
    waterQuality: storedNumericSetting('waterQuality'),
    characterDetail: storedNumericSetting('characterDetail'),
    dynamicLights: storedNumericSetting('dynamicLights'),
    particleEffects: storedNumericSetting('particleEffects'),
    ghostFade: storedNumericSetting('ghostFade'),
  };
}

export function mobilePlatformFromNavigator(
  nav: Pick<Navigator, 'userAgent' | 'platform' | 'maxTouchPoints'> | null,
): 'ios' | 'android' | 'other' {
  if (!nav) return 'other';
  if (
    /iPad|iPhone|iPod/.test(nav.userAgent) ||
    (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1)
  )
    return 'ios';
  if (/Android/.test(nav.userAgent)) return 'android';
  return 'other';
}

export function isConstrainedBrowser(
  hints: Pick<
    GfxRuntimeHints,
    'deviceMemory' | 'maxTouchPoints' | 'coarsePointer' | 'narrowViewport'
  >,
): boolean {
  if (hints.deviceMemory !== undefined && hints.deviceMemory <= 4) return true;
  return hints.maxTouchPoints > 0 && (hints.coarsePointer || hints.narrowViewport);
}

/**
 * Coarse GPU class from the UNMASKED_RENDERER_WEBGL string, the single most reliable static
 * capability signal (RAM/cores are only weak tie-breakers, see resolveDefaultGraphicsPreset).
 * Conservative on purpose: a masked/unplaced name returns 'unknown' so the resolver falls back
 * to MEDIUM rather than guessing. Mirrors the detect-gpu name->class model (pmndrs/detect-gpu,
 * which reads UNMASKED_RENDERER_WEBGL and looks it up in an fps-per-GPU blob; we drop the blob
 * and bucket by family) plus the mobile-GPU generation ladders (Adreno 3xx-4xx/Mali-T weak ->
 * 5xx-6xx mid -> 7xx/8xx flagship; Apple A rises A14+). Test order matters: software first, then
 * the codebase's named weak-integrated parts, then strong/flagship, then mid, then old/low.
 */
export type GpuClass =
  | 'software'
  | 'strongDesktop'
  | 'appleSilicon'
  | 'flagshipMobile'
  | 'midIntegrated'
  | 'midMobile'
  | 'weak'
  | 'unknown';

export function classifyGpuRenderer(name: string | undefined): GpuClass {
  const n = (name ?? '').toLowerCase();
  if (!n) return 'unknown';
  // Software rasterizers (no real GPU): always the lowest tier. The token set lives in
  // src/render/software_renderer.ts (SOFTWARE_RENDERER_PATTERN), shared by every adapter-name
  // software detector (this, isSoftwareGL below, perf_doctor, perf_reporter) so they never disagree:
  // a string like "Apple Software Renderer" or the WARP "Microsoft Basic Render Driver" must classify
  // as software here (-> low) so the device-aware 3D tier and the data-fx-level HUD tier both land on
  // low, never one low and one medium. (n is already lowercased; the /i pattern makes that fine.)
  if (isSoftwareRendererName(n)) return 'software';
  // The older Intel integrated parts the codebase already names as weak (kept AHEAD of the
  // mid-integrated bucket so an Iris Plus 6xx / UHD 6xx / HD 5xx-6xx stays weak, consistent with
  // the existing leanFoliage treatment in settingsFor).
  if (isWeakIntegratedGpu(name)) return 'weak';
  // Apple Silicon (M1..M9). Split out of strongDesktop: these are thermally constrained laptop
  // SoCs (the MacBook form factor has no active-cooling headroom), so the resolver defaults them
  // to the safe middle tier rather than ultra (issue 1676). Kept AHEAD of strongDesktop, whose
  // regex no longer claims `apple m`. A player can still pick ultra manually.
  if (/apple\s?m[1-9]/.test(n)) return 'appleSilicon';
  // Strong desktop discrete. The `(\(tm\))?` tolerates the "(TM)" some Windows drivers print
  // after "Radeon" ("Radeon(TM) RX 580").
  if (/\b(rtx|gtx)\b|geforce|radeon(\(tm\))?\s?(rx|pro|vii)|\barc\b|\bnvidia\b/.test(n))
    return 'strongDesktop';
  // Recent flagship mobile.
  if (
    /apple a(1[4-9]|[2-9]\d)|adreno \(tm\) (6[6-9]\d|7\d\d|8\d\d)|immortalis|mali-g7\d\d|xclipse/.test(
      n,
    )
  )
    return 'flagshipMobile';
  // Mid integrated (newer Intel Xe / AMD Vega-and-RDNA iGPUs / modern desktop UHD 7xx). The
  // `radeon(\(tm\))? ?` form matches Chrome's ANGLE strings ("AMD Radeon(TM) Graphics", "AMD
  // Radeon(TM) Vega 8 Graphics") and the Mesa form ("AMD Radeon Vega 8 Graphics"); strongDesktop
  // already claimed the discrete RX/Pro/VII families, so this only catches integrated Radeons.
  // UHD 6xx and older stay weak via isWeakIntegratedGpu (checked first).
  if (/iris xe|iris plus|radeon(\(tm\))? ?(vega|graphics)|uhd graphics 7\d\d|intel.*xe/.test(n))
    return 'midIntegrated';
  // Mid mobile. The Mali clause excludes G50-G52 (the entry-level Valhall parts the weak ladder
  // below claims) so they fall through to LOW; G53+ stay mid.
  if (
    /apple a1[1-3]|adreno \(tm\) (5\d\d|6[0-5]\d)|mali-g(5[3-9]|6\d|7[0-8])|powervr (gt|gm|b)/.test(
      n,
    )
  )
    return 'midMobile';
  // Old / low mobile + old integrated.
  if (
    /adreno \(tm\) [34]\d\d|mali-t|mali-4\d\d|mali-g(31|51|52)\b|powervr (sgx|g6)|apple a([5-9]|10)\b|(hd|uhd) graphics (\d{3}\b|[45]\d{2})|intel.*gma/.test(
      n,
    )
  )
    return 'weak';
  return 'unknown';
}

/**
 * The device-appropriate graphics preset (1 low .. 4 ultra) for a player who has NOT chosen one,
 * so a phone is not stuck on a tier it cannot enter the world at and a strong desktop is not
 * capped below what it can drive. EVERY touch device resolves to LOW (see the isMobile branch:
 * the entry-time memory ceiling, not the frame rate, is what mobile is protected from). MEDIUM
 * (2) is the deliberate DESKTOP fallback whenever the signals are inconclusive (the product
 * call: a safe middle the runtime auto-governor can climb from). Pure function of
 * static device hints only (GPU name, deviceMemory, hardwareConcurrency, touch/coarse/narrow);
 * reads NO FPS governor and runs ONCE on first boot, so it never fights the runtime governor (the
 * two-controller rule). main.ts persists the result over the medium default so the 3D
 * tier, the data-fx-level applier, and the options UI all read one consistent value; an explicit
 * player preset is never passed here. Never returns ADVANCED (5) or INSANE (6): the expert custom
 * profile and the everything-on showcase preset are both opt-in, never an auto-default (ultra is
 * the hardware-detect ceiling).
 *
 * Grounded in the standard adaptive-quality practice (detect-gpu name tiering + web.dev adaptive
 * loading), first-match-wins. CRITICAL: deviceMemory + hardwareConcurrency may only RAISE a tier
 * or break a tie, NEVER pull one down FOR THIS CAPABILITY LADDER. Safari caps hardwareConcurrency
 * (2 on iOS, 8 on macOS) and Safari + Firefox omit deviceMemory entirely (Chromium-only, clamped,
 * max ~8), so a thin count is routinely a REPORTING artifact rather than a weak machine: a Safari
 * DESKTOP must not be down-ranked for it. The recognized GPU class sets the floor; a masked/unknown
 * desktop name lands on MEDIUM. Ultra is gated behind a recognized strong-desktop GPU (a masked
 * name cannot reach it) and is desktop-only, since every touch device takes the LOW branch first.
 *
 * That blanket mobile floor SUBSUMES the reported-deviceMemory floor #2955 added here (mobile with
 * a reported mem <= TIGHT_MEMORY_MAX_GB), which is why no separate memory check remains: its cases
 * are a strict subset and resolve to the same PRESET_LOW. Its evidence is the corroborating
 * argument for going blanket rather than a reason to keep two ladders. GPU capability and total RAM
 * really are separate axes (a common mid-range Android pairs a decent GPU with 3-4 GB of system
 * RAM), the world's baseline texture/geometry residency alone can cross the OS per-tab ceiling
 * during ordinary play at HIGH, and players reported exactly that as "randomly disconnects / dumped
 * back to login no matter the network." The narrow floor could only ever fire where deviceMemory is
 * REPORTED, so it never covered iOS at all (Safari omits deviceMemory, leaving mem undefined) even
 * though phone-class WebKit is where the process kill is most brutal. Touch alone is the signal
 * that covers both.
 */
export function resolveDefaultGraphicsPreset(hints: GfxRuntimeHints): number {
  const gpu = classifyGpuRenderer(hints.gpuRenderer);
  const mem = hints.deviceMemory; // GiB, Chromium-only (clamped, max ~8); undefined elsewhere
  const cores = hints.hardwareConcurrency; // logical cores, or undefined
  const isMobile = hints.maxTouchPoints > 0 && (hints.coarsePointer || hints.narrowViewport);
  // Corroborating RAM/core signal (or deviceMemory simply unreported, as on Firefox): only ever
  // used to RAISE the strong-desktop tier to ultra, never to demote.
  const ampleOrUnknownMem =
    mem === undefined ||
    mem >= AMPLE_DEVICE_MEMORY_GIB ||
    (cores !== undefined && cores >= AMPLE_LOGICAL_CORES);

  if (gpu === 'software' || gpu === 'weak') return PRESET_LOW;
  // EVERY touch device starts at LOW, whatever its GPU class reports. The tier the synchronous
  // world-entry scene build runs at is what decides its peak memory footprint, and on phone-class
  // WebKit crossing the per-process ceiling gets the tab's WebContent process killed with no
  // error event (src/game/entry_crash_guard.ts). The previous mobile ladder (flagship or
  // Apple-silicon touch to HIGH, masked/unknown phone to MEDIUM) entered above that ceiling often
  // enough that the crash-recovery banner became a routine part of joining on a phone. Mobile now
  // starts at the floor and CLIMBS only by an explicit player choice in Options; the runtime
  // governor still moves render scale within the tier, and safeStartupGraphicsPreset still caps a
  // stored ultra/insane choice on iOS. Detection can no longer pick a mobile tier that has to be
  // walked back down one crash at a time.
  if (isMobile) return PRESET_LOW;
  if (gpu === 'strongDesktop') return ampleOrUnknownMem ? PRESET_ULTRA : PRESET_HIGH;
  // A flagship MOBILE GPU on a device reporting no touch at all (an Android TV box, desktop
  // device emulation): not a phone by the check above, so it keeps its historical HIGH.
  if (gpu === 'flagshipMobile') return PRESET_HIGH;
  // Apple Silicon Macs (touch devices took the LOW branch above): these SoCs can render high, but
  // the thermally constrained MacBook form factor overheats and drains battery on a sustained
  // ultra load, so medium is the right auto-default (the runtime governor can still climb; ultra
  // stays a manual opt-in). Issue 1676.
  if (gpu === 'appleSilicon') return PRESET_MEDIUM;
  if (gpu === 'midIntegrated' || gpu === 'midMobile') return PRESET_MEDIUM;
  if (
    gpu === 'unknown' &&
    mem !== undefined &&
    mem >= AMPLE_DEVICE_MEMORY_GIB &&
    cores !== undefined &&
    cores >= AMPLE_LOGICAL_CORES
  )
    return PRESET_HIGH;
  return PRESET_MEDIUM; // unknown / masked / inconclusive -> the safe middle
}

/**
 * The device-aware preset to persist on a player's FIRST run, or null when no default should be
 * written. The caller passes a dedicated `defaultAlreadyApplied` marker rather than the presence
 * of graphicsPreset in storage, because Settings.save() persists the WHOLE values object (with
 * graphicsPreset at its medium def) the first time ANY unrelated setting is written, so the key
 * is present long before the player ever chooses, and a key-presence check would silently defeat
 * detection. The caller persists the returned preset AND sets the marker, so a recognized device
 * is classified at most once and an explicit later choice is never re-detected over. A masked or
 * inconclusive device resolves to MEDIUM and returns null: it stays on the medium default and is
 * re-detected on later boots, so once its GPU becomes identifiable it can still settle on its true
 * tier instead of being pinned to medium forever (the marker is set only for a CONCLUSIVE result).
 * Pure aside from one memoized GPU probe; never reads the FPS governor.
 */
export function firstRunGraphicsPreset(defaultAlreadyApplied: boolean): number | null {
  if (defaultAlreadyApplied) return null;
  const detected = resolveDefaultGraphicsPreset(runtimeHints());
  return detected === PRESET_MEDIUM ? null : detected;
}

/**
 * The preset Auto resolves to on this device right now: the same static probe
 * firstRunGraphicsPreset classifies with (memoized GPU name, memory, cores, touch), never the
 * FPS governor. UI copy only (the first-login graphics prompt names it on its Auto option); an
 * inconclusive device reads MEDIUM, which is also what Auto leaves it on.
 */
export function detectedDefaultGraphicsPreset(): number {
  return resolveDefaultGraphicsPreset(runtimeHints());
}

export function tierFromHints(hints: GfxRuntimeHints, softwareGl: boolean): GfxTier {
  const forced = forcedTierFromSearch(hints.search);
  if (forced) return forced;
  // An explicit stored preset wins. An UNSET preset (a player's first boot before main.ts persists,
  // OR a device whose detection stays inconclusive so nothing is ever persisted) resolves
  // DEVICE-AWARE through resolveDefaultGraphicsPreset (medium fallback), so the 3D render tier lands
  // on the SAME tier the data-fx-level applier derives from the medium settings default, instead of
  // silently diverging to ultra (an unrecognized first-run device rendered 3D at
  // ultra while the HUD/nameplate tier stayed medium). Software GL with no explicit preset drops to
  // the low floor (resolveDefaultGraphicsPreset already lows recognized software/weak GPUs; this
  // backstops a generic "software" renderer string the name classifier does not name). An explicit
  // preset is honored EVEN on software GL (headless screenshot verification forces a tier).
  const preset =
    hints.graphicsPreset ?? (softwareGl ? PRESET_LOW : resolveDefaultGraphicsPreset(hints));
  switch (Math.round(preset)) {
    case PRESET_LOW:
      return 'low';
    case PRESET_MEDIUM:
      return 'medium';
    case PRESET_HIGH:
      return 'high';
    case PRESET_ULTRA:
      return 'ultra';
    case PRESET_ADVANCED:
      return 'high';
    case PRESET_INSANE:
      return 'insane';
  }
  return 'low';
}

// Software GL (SwiftShader/llvmpipe — headless test runners, VMs) can't take
// the full pipeline at speed; drop to the lowgfx path automatically unless the
// URL forces a tier.
function rendererName(webgl: THREE.WebGLRenderer): string {
  try {
    const gl = webgl.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    return String(
      dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    );
  } catch {
    return '';
  }
}

export function isSoftwareGL(webgl: THREE.WebGLRenderer): boolean {
  return isSoftwareRendererName(rendererName(webgl));
}

export function isWeakIntegratedGpu(name: string | undefined): boolean {
  const n = name ?? '';
  return (
    /intel/i.test(n) &&
    /(iris\(tm\) plus graphics 6|iris plus graphics 6|uhd graphics 6|hd graphics 5|hd graphics 6)/i.test(
      n,
    )
  );
}

// The resolved software-GL verdict from the live GL context, cached at initGfxTier
// so a player-facing "no real GPU" notice can consume it without re-probing. False
// until initGfxTier runs (module-load best-guess never had a context).
let softwareGlDetected = false;

/** True when the live WebGL context resolved to a software rasterizer (set in initGfxTier). */
export function gfxSoftwareRendering(): boolean {
  return softwareGlDetected;
}

function deepFreeze<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value;
  Object.freeze(value);
  for (const nested of Object.values(value as Record<string, unknown>)) deepFreeze(nested);
  return value;
}

function cloneProfileValue<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(cloneProfileValue) as T;
  return Object.fromEntries(
    Object.entries(value).map(([key, nested]) => [key, cloneProfileValue(nested)]),
  ) as T;
}

function stableFingerprintValue(value: unknown): string {
  if (value === null) return 'null';
  if (typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (Number.isNaN(value)) return 'NaN';
    if (value === Number.POSITIVE_INFINITY) return 'Infinity';
    if (value === Number.NEGATIVE_INFINITY) return '-Infinity';
    if (Object.is(value, -0)) return '-0';
    return String(value);
  }
  if (typeof value === 'undefined') return 'undefined';
  if (Array.isArray(value)) return `[${value.map(stableFingerprintValue).join(',')}]`;
  if (typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .map(
        (key) =>
          `${JSON.stringify(key)}:${stableFingerprintValue((value as Record<string, unknown>)[key])}`,
      )
      .join(',')}}`;
  }
  throw new TypeError(`Unsupported graphics fingerprint value: ${typeof value}`);
}

function profileFromHints(
  hints: GfxRuntimeHints,
  softwareRendering: boolean,
  epoch: number,
): GfxProfile {
  const tier = tierFromHints(hints, softwareRendering);
  const settings = deepFreeze(cloneProfileValue(settingsFor(tier, hints)));
  return Object.freeze({
    settings,
    fingerprint: stableFingerprintValue(settings),
    forcedTier: forcedTierFromSearch(hints.search),
    softwareRendering,
    epoch,
  });
}

// The adapter string each three renderer's boot capture read, by renderer:
// the one place a later consumer (the shader corpus record) takes it from
// instead of issuing the same synchronous UNMASKED_RENDERER_WEBGL query a
// second time.
const GPU_RENDERER_NAMES = new WeakMap<object, string>();

/** Records the adapter string read off `renderer`'s context. */
export function rememberGpuRendererName(renderer: object, name: string): void {
  GPU_RENDERER_NAMES.set(renderer, name);
}

/** The adapter string the boot capture read off `renderer`, if it ran. */
export function rememberedGpuRendererName(renderer: object): string | undefined {
  return GPU_RENDERER_NAMES.get(renderer);
}

/** Capture device and live-adapter facts without reading graphics preferences. */
export function captureGfxCapabilities(webgl: THREE.WebGLRenderer): GfxCapabilities {
  const gpuRenderer = rendererName(webgl);
  rememberGpuRendererName(webgl, gpuRenderer);
  return Object.freeze({
    ...runtimeDeviceHints(),
    gpuRenderer,
    softwareRendering: isSoftwareRendererName(gpuRenderer),
  });
}

/** Resolve a candidate profile without activating it or touching persisted settings. */
export function resolveGfxProfile(
  capabilities: GfxCapabilities,
  preferences: GraphicsSettingsSnapshot,
  search: string,
): GfxProfile {
  const { softwareRendering, ...deviceHints } = capabilities;
  const normalizedPreferences = normalizeGraphicsSettingsSnapshot(preferences);
  const forcedTier = forcedTierFromSearch(search);
  const graphicsPreset = forcedTier
    ? normalizedPreferences.graphicsPreset
    : safeStartupGraphicsPreset(
        capabilities.nativeApp,
        capabilities.platform === 'ios' ? 'webkit' : 'unknown',
        capabilities.platform === 'ios',
        normalizedPreferences.graphicsPreset,
        PRESET_ULTRA,
        PRESET_HIGH,
      );
  return profileFromHints(
    {
      ...deviceHints,
      ...normalizedPreferences,
      graphicsPreset,
      search,
    },
    softwareRendering,
    0,
  );
}

// Best-guess settings from the URL alone (so module-load consumers see sane
// values); initGfxTier() re-resolves once the GL context exists. The renderer
// MUST call initGfxTier() right after creating its WebGLRenderer and before
// building any scene content.
const initialHints = runtimeHints();
export let activeGfxProfile = profileFromHints(initialHints, false, 0);
export let gfxProfileEpoch = activeGfxProfile.epoch;
export let GFX: GfxSettings = activeGfxProfile.settings;

export function getActiveGfxProfile(): GfxProfile {
  return activeGfxProfile;
}

export function getGfxProfileEpoch(): number {
  return gfxProfileEpoch;
}

/** Publish a resolved profile. Epoch changes exactly when derived settings change. */
export function activateGfxProfile(profile: GfxProfile): GfxProfile {
  const settings = deepFreeze(cloneProfileValue(profile.settings));
  const fingerprint = stableFingerprintValue(settings);
  const epoch =
    fingerprint === activeGfxProfile.fingerprint ? gfxProfileEpoch : gfxProfileEpoch + 1;
  const activated = Object.freeze({
    settings,
    fingerprint,
    forcedTier: profile.forcedTier,
    softwareRendering: profile.softwareRendering,
    epoch,
  });

  GFX = settings;
  softwareGlDetected = activated.softwareRendering;
  activeGfxProfile = activated;
  gfxProfileEpoch = epoch;
  // Cel look only: a chain with no output grade has nowhere to draw the post
  // ink, so its materials carry the outline instead (no-op without ?cel=on).
  syncCelMaterialInk(!settings.gradePass);
  return activated;
}

export function initGfxTier(webgl: THREE.WebGLRenderer): GfxTier {
  // Install before any scene material compiles. The fixed point-light budget
  // keeps program counts stable with zero-intensity slots; the shader guard
  // makes those stable slots cheap without changing their permutation.
  //
  // The final-color NaN guard (final_color_nan_guard.ts) is NOT installed
  // here: unlike this pruning, it needs to run before renderers this repo
  // builds outside initGfxTier too (characters/preview.ts,
  // characters/portrait.ts, armory_preview.ts), so it installs itself at
  // module scope instead, as an import side effect. It is not moved here
  // because a per-site call was tried first and provably missed two of
  // those three; see final_color_nan_guard.ts for the reasoning. The two
  // guards use different seams on purpose, not by oversight.
  installPbrPointLightShaderPruning();
  const gpuRenderer = rendererName(webgl);
  const softwareRendering = isSoftwareRendererName(gpuRenderer);
  const hints = { ...runtimeHints(), gpuRenderer };
  const activated = activateGfxProfile(profileFromHints(hints, softwareRendering, 0));
  return activated.settings.tier;
}

export const gfxInternalsForTest = {
  settingsFor,
  sharedUniforms: () => sharedUniforms,
  runtimeHints,
  stableFingerprintValue,
  mobilePlatformFromNavigator,
  probeGpuRenderer,
  overrideSettings: (overrides: Partial<GfxSettings>): (() => void) => {
    const previous = GFX;
    GFX = deepFreeze({ ...GFX, ...overrides });
    let restored = false;
    return () => {
      if (restored) return;
      restored = true;
      GFX = previous;
    };
  },
  resetGpuRendererProbe: () => {
    gpuRendererProbed = false;
    probedGpuRenderer = undefined;
    softwareGlDetected = false;
  },
};

// One clock uniform shared by every onBeforeCompile shader (wind, water,
// grade grain). The renderer ticks it once per frame in sync(). uRimBoost
// scales the character rim glow (raised inside dungeons so silhouettes
// separate from the murk); uRimColor is its tint, cool by default and
// re-graded by the interior light rig (warm ember in the Ignivar forge).
export const sharedUniforms = {
  uTime: { value: 0 },
  uDayNight: { value: new THREE.Vector3(1, 1, 1) },
  uRimBoost: { value: 1 },
  uRimColor: { value: new THREE.Color(RIM_GLOW_DEFAULT_COLOR) },
  /** Hemisphere-irradiance multiplier for the Lambert terrain under the
   *  standard-materials rig (outdoor_light_rig_core.ts terrainFillBoostTarget):
   *  the renderer eases it each frame, 1 whenever an interior rig owns the
   *  lights or on the Lambert tier. */
  uTerrainFillBoost: { value: 1 },
  /** The raid rooms' world-height black ramp (roof_darkness_core.ts):
   *  strength 0 everywhere except the ignivar states, which the interior
   *  light rig raises to 1 on settle. */
  uRoofDarkStrength: { value: 0 },
  uRoofDarkStart: { value: ROOF_DARK_START_Y },
  uRoofDarkEnd: { value: ROOF_DARK_END_Y },
  /** (player x, player z, dense blade-carpet radius): the paint-free ring the
   *  terrain splat reads so painted blades never show under the real carpet.
   *  Radius 0 (a tier with no carpet) leaves the paint everywhere. Written by
   *  the renderer each frame beside uTime. */
  uCarpetRing: { value: new THREE.Vector3(0, 0, 0) },
  /** Live terrain-detail shed (terrain_detail_shed_core.ts): the governed
   *  0..1 level mapped onto the tier's own terrainRelief / surfaceDetailTaps
   *  / surfaceDetailClampK request, written by the renderer through
   *  applyTerrainDetailShed on every budget-state application. Defaults are
   *  the ladder maxima (relief 3, 4 taps, the tier's full clamp share) so an
   *  un-updated reference (a secondary GL context, a test) never shows less
   *  detail than the material compiled for. */
  uReliefSteps: { value: 3 },
  uWornDetailTaps: { value: 4 },
  uWornDetailClampK: { value: 1 },
};

// The one sun. Everything that needs the sun's position/direction (key light,
// shadow frustum offset, sky glow lobe, water glints, god rays) reads these —
// editing one consumer used to silently desync the others.
// 31° elevation (was 53.7°): a permanent late-afternoon key. Long raking
// shadows and a standing golden warm on the light are what make the sun FELT;
// the old near-noon angle shortened every shadow and left the world reading
// evenly lit. Azimuth unchanged, so the per-biome HDRI sun alignment in
// sky.ts and the water glint direction stay correct without retuning.
export const SUN_ANCHOR = new THREE.Vector3(90, 62, 50);
export const SUN_DIR = SUN_ANCHOR.clone().normalize();

// Emissive tiers. Bloom is a luma high-pass at post.ts BLOOM_THRESHOLD (1.32)
// in linear HDR, so whether a surface glows is emissive-color luma x intensity
// against that number, NOT the intensity alone. Pick the tier by intent and
// the maths follows: a mid-luma warm (0xff6600, luma 0.55) reaches 2.2 at
// EMISSIVE_LIGHT and a bright one (amber vColor, luma 0.47; cyan eyes, 0.84)
// clears it at EMISSIVE_GLOW. Anything meant to read as painted-on colour
// rather than a light source stays at EMISSIVE_TINT and never blooms.
/** self-lit sources: flames, lanterns, projectile cores */
export const EMISSIVE_LIGHT = 4.0;
/** lit-from-within surfaces: windows, creature eyes, active runes */
export const EMISSIVE_GLOW = 3.3;
/** surface tint only, deliberately below the bloom threshold */
export const EMISSIVE_TINT = 0.5;

export interface SurfaceMatOpts {
  color?: number;
  map?: THREE.Texture;
  vertexColors?: boolean;
  normalMap?: THREE.Texture;
  /** PBR roughness map (high/ultra only; ignored on the Lambert tier) */
  roughnessMap?: THREE.Texture;
  /** PBR metalness map (high/ultra only; ignored on the Lambert tier). An
   *  OPTION rather than a post-hoc write on the returned material: slot
   *  presence is a program-cache-key input, so writing it onto a shared cache
   *  entry relinks every material already drawing with it. */
  metalnessMap?: THREE.Texture;
  /** baked AO map — needs uv2 on the geometry (high/ultra only) */
  aoMap?: THREE.Texture;
  roughness?: number;
  metalness?: number;
  flatShading?: boolean;
  emissive?: number;
  emissiveIntensity?: number;
  side?: THREE.Side;
  /** subtle cool fresnel rim glow — sells silhouettes against dark ground */
  rim?: boolean;
}

// Shared fresnel rim emissive for character rigs (high/ultra only; Lambert on
// low has no per-fragment view vector worth paying for). uRimBoost lets the
// renderer crank the rim inside dungeons.
const rimGlowMaterials = new WeakSet<THREE.Material>();

export function addRimGlow(mat: THREE.Material): void {
  if (!(mat as THREE.MeshStandardMaterial).isMeshStandardMaterial || rimGlowMaterials.has(mat)) {
    return;
  }
  rimGlowMaterials.add(mat);
  const previousCompile = mat.onBeforeCompile;
  const previousCompileSource = previousCompile.toString();
  const previousProgramKey = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (sh, renderer) => {
    previousCompile.call(mat, sh, renderer);
    const patched = patchPbrRimGlowFragmentShader(sh.fragmentShader);
    if (patched === sh.fragmentShader) return;
    sh.uniforms.uRimBoost = sharedUniforms.uRimBoost;
    sh.uniforms.uRimColor = sharedUniforms.uRimColor;
    sh.fragmentShader = patched;
  };
  mat.customProgramCacheKey = () =>
    `pbr-rim-reuse|${previousCompileSource}|${previousProgramKey()}`;
}

/** True when addRimGlow already patched this exact material instance. A
 *  Material.clone() is NOT the same instance and never carries the hook (clone
 *  copies userData but drops onBeforeCompile), which is what
 *  material_clone_hooks.ts re-attaches. */
export function hasRimGlow(mat: THREE.Material): boolean {
  return rimGlowMaterials.has(mat);
}

// The raid rooms' roof darkness (roof_darkness_core.ts): a post-fog world
// height black ramp. Hooked onto the ignivar tile packs and the env prop
// templates; inert (strength 0) in every other scene state.
const roofDarknessMaterials = new WeakSet<THREE.Material>();

export function addRoofDarkness(mat: THREE.Material): void {
  if (roofDarknessMaterials.has(mat)) return;
  roofDarknessMaterials.add(mat);
  const previousCompile = mat.onBeforeCompile;
  const previousCompileSource = previousCompile.toString();
  const previousProgramKey = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (sh, renderer) => {
    previousCompile.call(mat, sh, renderer);
    const fragment = patchRoofDarknessFragmentShader(sh.fragmentShader);
    if (fragment === sh.fragmentShader) return;
    sh.vertexShader = patchRoofDarknessVertexShader(sh.vertexShader);
    sh.uniforms.uRoofDarkStrength = sharedUniforms.uRoofDarkStrength;
    sh.uniforms.uRoofDarkStart = sharedUniforms.uRoofDarkStart;
    sh.uniforms.uRoofDarkEnd = sharedUniforms.uRoofDarkEnd;
    sh.fragmentShader = fragment;
  };
  mat.customProgramCacheKey = () => `roof-dark|${previousCompileSource}|${previousProgramKey()}`;
}

// Material factory: dedupes by (color|maps|flags) so hundreds of small box
// meshes share a few dozen programs/uniform sets. Standard on high/ultra,
// Lambert on low.
const matCache = new Map<string, THREE.Material>();

/** Drop profile-derived shared materials before rebuilding for a new settings object. */
export function resetSurfaceMaterialProfileCache(): void {
  matCache.clear();
}

export function surfaceMat(opts: SurfaceMatOpts): THREE.Material {
  const key = JSON.stringify({
    ...opts,
    map: opts.map?.uuid,
    normalMap: opts.normalMap?.uuid,
    roughnessMap: opts.roughnessMap?.uuid,
    metalnessMap: opts.metalnessMap?.uuid,
    aoMap: opts.aoMap?.uuid,
    std: GFX.standardMaterials,
  });
  const cached = matCache.get(key);
  if (cached) return cached;
  const mat = GFX.standardMaterials
    ? new THREE.MeshStandardMaterial({
        color: opts.color ?? 0xffffff,
        map: opts.map ?? null,
        vertexColors: opts.vertexColors ?? false,
        normalMap: opts.normalMap ?? null,
        roughnessMap: opts.roughnessMap ?? null,
        metalnessMap: opts.metalnessMap ?? null,
        aoMap: opts.aoMap ?? null,
        roughness: opts.roughness ?? 0.85,
        metalness: opts.metalness ?? 0,
        flatShading: opts.flatShading ?? false,
        emissive: opts.emissive ?? 0x000000,
        emissiveIntensity: opts.emissiveIntensity ?? 1,
        side: opts.side ?? THREE.FrontSide,
      })
    : new THREE.MeshLambertMaterial({
        color: opts.color ?? 0xffffff,
        map: opts.map ?? null,
        vertexColors: opts.vertexColors ?? false,
        flatShading: opts.flatShading ?? false,
        emissive: opts.emissive ?? 0x000000,
        emissiveIntensity: opts.emissiveIntensity ?? 1,
        side: opts.side ?? THREE.FrontSide,
      });
  if (opts.rim && GFX.standardMaterials) addRimGlow(mat);
  // Every surfaceMat surface takes the distant-zone air (compile-time no-op
  // on tiers without a field): props and buildings at range must haze with
  // the ground under them or the effect reads as nothing.
  attachBiomeHaze(mat);
  // Every material handed back from this cache is SHARED by construction: one
  // instance is reused by every caller with the same key, process-wide. Marking
  // it here is what keeps a per-root terminal owner (the interior resource
  // registry, a view teardown) from claiming and disposing a material the rest
  // of the world is still drawing with, and it is marked at the source rather
  // than per consumer so a new caller cannot forget.
  markSharedMaterial(mat);
  matCache.set(key, mat);
  return mat;
}
