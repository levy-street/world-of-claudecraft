// Character asset preparation: preloads manifest glbs, assembles per-key
// model clones (accessory show/hide + weapon attachments), caches tinted
// material variants, and bakes a single static idle-pose geometry per key for
// the far-LOD / shadow-proxy path.
//
// Loading contract: fetches kick off at module import and register with the
// preload registry; main.ts awaits assetsReady() before the Renderer exists,
// so everything here can assume resolved GLTFs synchronously afterwards. The
// landing character-creation preview is the one exception: it awaits the
// narrower charactersReady() below instead (this file's boot GLBs + skin
// atlases only, with its own retries), since gating it on the site-wide
// assetsReady() left an unrelated preload failure anywhere on the site
// permanently blanking it on a cold, first-visit cache.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import {
  mainhandShowsWeaponSkin,
  offhandMirrorsWeaponSkin,
} from '../../sim/content/weapon_skin_rules';
import { WEAPON_SKINS } from '../../sim/content/weapon_skins';
import { applyGeometryLod, type GeometryLodLevel } from '../assets/geometry_lod';
import type { LoadPriority } from '../assets/load_queue_core';
import { retryDelayMs as gltfRetryDelayMs } from '../assets/load_retry';
import { type LoadedGltf, loadGltf, loadKtx2Texture, loadTexture } from '../assets/loader';
import { registerDeferredPreload, registerPreload } from '../assets/preload';
import { GPU_WORK_PRIORITY } from '../background_gpu_queue';
import { recordBuildSpan, timeBuildSpan } from '../build_spans';
import { addRimGlow, EMISSIVE_GLOW, GFX, type GfxSettings } from '../gfx';
import { renderLayerDisabled } from '../render_dev_flags';
import { applyRiggedWornDetail, applySurfaceDetail } from '../worn_stone';
import { type ArmorDyeSpec, attachArmorDye } from './armor_dye';
import { logAssetMissOnce } from './asset_miss_log';
import { backGripFor, slotToChestScale } from './back_grips';
import { applyClipPositionDrops, applyClipTrackDrops } from './clip_track_drops';
import { composedVariantBounds, composedVariantEvictions } from './composed_variant_residency_core';
import { applyEnvSheen } from './env_sheen';
import { attachGloamClimb } from './gloam_climb';
import {
  type HandGrip,
  KAYKIT_ONE_HAND_SWORD_GRIP,
  KAYKIT_SHIELD_ACCESSORIES,
  KAYKIT_SHIELD_GRIPS,
} from './held_item_grips';
import { heldWeaponSize } from './held_item_size_core';
import { pruneHeldPropIdles, registerHeldPropIdle } from './held_prop_idle';
import { composedLookReady } from './look_pieces';
import { buildMakeupDecal } from './makeup';
import {
  type AttachDef,
  characterPreloadUrls,
  isAuthoredHeldModelUrl,
  isRimlessHeldModelUrl,
  itemOffhandModelUrl,
  itemWeaponModelUrl,
  manifestUrlsForGraphics,
  modularVisualKey,
  offhandModelUrl,
  SKIN_EMISSIVE,
  SKINS,
  SKINS_DIR,
  VISUALS,
  type VisualDef,
  visibleAttachmentsForGraphics,
  visualAssetUrlForGraphics,
  type WeaponLayoutOverride,
  weaponSkinModelUrl,
  weaponSkinModelUrls,
} from './manifest';
import { meshProgramShapeKey } from './material_program_shape_core';
import {
  armorMaterialSet,
  bandMaterialSpec,
  DEFAULT_LOOK,
  earringMaterialSpec,
  eyeColor,
  hairColor,
  isArmorMaterial,
  lashColor,
  lipColor,
  MAT_EYE,
  MAT_HAIR,
  MAT_LASH,
  MAT_SKIN,
  MAT_SKIN_DETAIL,
  MAT_STUBBLE,
  MORPH_SLIDER_TARGETS,
  type ModularAppearance,
  type ModularLook,
  makeupSelection,
  modularPartNames,
  morphInfluences,
  outfitDye,
  outfitDyeFallbackHex,
  skinColor,
  stubbleDecals,
  wearsFaceDecal,
} from './modular';
import { modularMergePartition, modularNameFacts } from './modular_name_facts_core';
import {
  createPaladinBastionSweepClip,
  PALADIN_BASTION_SWEEP_CLIP,
} from './paladin_bastion_sweep_clip';
import {
  createPaladinTemplarsVerdictClip,
  PALADIN_TEMPLARS_VERDICT_CLIP,
} from './paladin_templars_verdict_clip';
import {
  characterStreamPlan,
  dungeonCharacterBodyUrls,
  RiftBodyLanes,
  RiftBodyStreamTrigger,
  type RiftBodyStreamWorld,
} from './rift_body_stream_core';
import { animatedNodeNames, mergeSkinnedParts } from './rig_merge';
import { shareRigSkeleton } from './rig_shared_skeleton';
import { attachSharedDepthMaterials, clearSharedDepthMaterials } from './shadow_depth_materials';
import { characterMeshCastsShadow } from './shadow_policy';
import { prepareShardpikeThrowClip } from './shardpike_throw_clip';
import { weaponSkinAttachBone, weaponSkinHandling } from './skin_attack';
import { optimizeSkinGpuLayout } from './skin_gpu_layout';
import { notePosedCullCentre } from './skinned_cull_bounds';
import { primeSkinnedSortSpheres } from './skinned_sort_spheres';
import { applySmoothNormals } from './smooth_normals';
import { bakeStaticPose, farBakeGroupKey } from './static_pose_bake';
import { buildStubbleDecal, headNodeName } from './stubble';
import { TINTED_MATERIAL_IDLE_CACHE_MAX, TintedMaterialCache } from './tinted_material_cache_core';
import { prepareWarriorAbilityClips } from './warrior_ability_clips';
import { prepareWarriorActionFallbacks } from './warrior_action_fallbacks';
import { variantGripTransform, WEAPON_GRIP_OVERRIDES } from './weapon_grip';
import { fixedHandPropsShown } from './weapon_loadout_core';
import { markOwnedWeaponSkinMaterials } from './weapon_skin_materials';
import { wocRigBindOf } from './woc_armor_bind';
import {
  WOC_ANATOMY_TOP,
  type WocArmorDetail,
  type WocFit,
  wocArmorTierFor,
  wocBaseUrl,
} from './woc_armor_core';
import { attachWocArmorAtBuild, type WocArmorFile } from './woc_armor_dressing';
import { clearIdleWocArmorMerges } from './woc_armor_merge';
import {
  prepareWocArmorTier,
  wocArmorResidentScenes,
  wocCharacterWorkQueue,
} from './woc_armor_packs';
import {
  startWocCrowdPrefetch,
  startWocEntryRaceBodies,
  wocCrowdPrefetchStarted,
} from './woc_crowd_prefetch';
import { loadWocEntryFiles } from './woc_entry_preload';
import { clearIdleWocHeadMerges } from './woc_head_merge';
import { ensureWocHeadCoreForFit, hangWocHeadAtBuild, type WocHeadBorn } from './woc_head_packs';
import { WOC_FAR_BAKE_LOD, wocLodLevelFor } from './woc_lod_core';
import { applyWocPartVisibility, resolveWocPartNodes } from './woc_parts';
import {
  wocAnatomyParts,
  wocDefaultAppearance,
  wocDefaultWorn,
  wocMergePartition,
  wocVisibleParts,
} from './woc_parts_core';
import { prepareWocRaceArmorFit } from './woc_race_armor_fit';
import {
  bindWocRaceBodyToRig,
  prepareWocRaceBodySurfaces,
  stampWocRaceBody,
} from './woc_race_body';
import { prepareWocRaceConform, releaseWocRaceConform } from './woc_race_conform';
import { parseWocRaceBodyUrl, type WocRace, wocRaceBodyUrl, wocRaceOf } from './woc_race_core';
import { bakeWocShadowStandIn } from './woc_shadow_stand_in';
import { prepareWocSitClips } from './woc_sit_pose';

const DEFAULT_TINT_STRENGTH = 0.4;

// KayKit adventurer standalone weapon glbs ship a left-hand mesh offset on a
// lone child node. handslot.r/l children in the character glbs carry the
// authored grip — copy those (or this fallback table) after flattening.
// Exported for the grip pins in tests/held_weapon_models.test.ts: a model
// basename missing here silently falls to the raw bone transform, which no
// behavior suite can see (the model still renders, just ungripped).
export const KAYKIT_WEAPON_ACCESSORY: Record<string, string> = {
  axe_1handed: '1H_Axe',
  axe_2handed: '2H_Axe',
  // The muster drillmaster's stake mallet (scripts/assets/muster_effigy/): authored on the
  // two-handed axe's grip box, so it rides the axe's grip.
  muster_mallet: '2H_Axe',
  crossbow_1handed: '1H_Crossbow',
  crossbow_2handed: '2H_Crossbow',
  sword_1handed: '1H_Sword',
  sword_2handed: '2H_Sword',
  staff: '2H_Staff',
  dagger: 'Knife',
  wand: '1H_Wand',
  // Per-item weapon variants (ITEM_WEAPON_VARIANTS / public/models/weapons/<key>.glb)
  // come from a different pack than the KayKit generics. Crucially, each variant's
  // mesh ORIGIN is authored AT the grip (the handle/guard): minY is consistent
  // within a family (~-0.4 for swords) while the blade length (maxY) varies. So we
  // do NOT recenter (that would move the grip to mid-blade and make long blades
  // drag); we attach at the origin and only clamp oversized models. VAR_* keys
  // route to applyVariantGrip (no rig node matches them).
  // That pack left the game when items and NPC props moved onto the starter, field, rare
  // and epic sets: no item draws a model of it any more. sword_a, axe_b and staff_c stay
  // as the asset pipeline's style references (scripts/asset_pipeline/lib/style_ref.mjs).
  sword_a: 'VAR_SWORD',
  staff_c: 'VAR_STAFF',
  axe_b: 'VAR_AXE',
  halberd: 'VAR_POLEARM',
  // What is left of the KayKit Adventurers set, drawn by no item: the dagger is a pipeline
  // style reference too, and the greatsword is the blade scripts/anim/
  // warrior_weapon_clearance.mjs measures.
  adv_sword_2handed_color: 'VAR_SWORD',
  adv_dagger: 'VAR_DAGGER',
  spear_b: 'VAR_POLEARM',
  emberfang_sword: 'VAR_SWORD',
  redskull_sword: 'VAR_SWORD',
  redskull_dagger: 'VAR_DAGGER',
  redskull_staff: 'VAR_STAFF',
  redskull_wand: 'VAR_WAND',
  redskull_hammer: 'VAR_AXE',
  purple_sword: 'VAR_SWORD',
  purple_dagger: 'VAR_DAGGER',
  purple_axe: 'VAR_AXE',
  purple_staff: 'VAR_STAFF',
  purple_wand: 'VAR_WAND',
  wrought_iron_longsword: 'VAR_SWORD',
  notched_woodaxe: 'VAR_AXE',
  iron_field_hammer: 'VAR_AXE',
  peeled_birch_wand: 'VAR_WAND',
  simple_farmhand_crossbow: 'VAR_CROSSBOW',
  guildmark_arming_sword: 'VAR_SWORD',
  skyrender_the_firmament_s_wound: 'VAR_AXE',
  cosmarch_spire_of_the_endless_void: 'VAR_STAFF',
  emberwish_mote_of_the_dying_sun: 'VAR_WAND',
  meteorlatch_the_sky_s_last_judgment: 'VAR_CROSSBOW',
  starfall_judgment_of_the_heavens: 'VAR_MACE',
  ice_fang: 'VAR_DAGGER', // Rimefang (rogue dagger): dagger grip, not sword
  glaciersplit: 'VAR_AXE',
  rimecrusher: 'VAR_MACE',
  frostbite: 'VAR_DAGGER',
  hoarfrost_vigil: 'VAR_STAFF',
  shard_of_everwinter: 'VAR_WAND',
  solheim_last_light_of_the_dawn: 'VAR_SWORD',
  astravyr_fang_of_the_fallen_star: 'VAR_DAGGER',
  brasscap_hatchet: 'VAR_AXE',
  knotted_oak_stave: 'VAR_STAFF',
  whittler_s_knife: 'VAR_DAGGER',
  winterbite: 'VAR_BOW',
  cinderbrand: 'VAR_SWORD',
  lantern_hall_sword: 'VAR_SWORD',
  hearthbrand: 'VAR_SWORD',
  squallcrest: 'VAR_SWORD',
  rimelight_staff: 'VAR_STAFF',
  duskwick_staff: 'VAR_STAFF',
  emberbite: 'VAR_AXE',
  smoulderfall: 'VAR_HAMMER',
  ashspark_shiv: 'VAR_DAGGER',
  forgeheart_stave: 'VAR_STAFF',
  emberwrought_wand: 'VAR_WAND',
  cinderlatch: 'VAR_CROSSBOW',
  tempered_flanged_mace: 'VAR_MACE',
  guildmark_dirk: 'VAR_DAGGER',
  brasscrown_walking_staff: 'VAR_STAFF',
  lacquered_rod: 'VAR_WAND',
  fletcher_s_guild_bow: 'VAR_BOW',
  rude_awakening_sword: 'VAR_SWORD',
  // Bow-SLOT skin with crossbow HANDLING (a gun aims, it is not drawn): the
  // grip family follows the handling, like the attach bone below.
  encore_the_second_falling_star: 'VAR_CROSSBOW',
  // The inscription tome offhands (grip-origin closed books from
  // scripts/assets/inscription_tomes): the VAR_BOOK family the pipeline
  // reserved gets its first members, plus the phase 09 apex tome.
  tome_silverleaf: 'VAR_BOOK',
  tome_goldleaf: 'VAR_BOOK',
  tome_sunpetal: 'VAR_BOOK',
  tome_voidbound: 'VAR_BOOK',
  hammer_varkhul: 'VAR_HAMMER', // Ignivar raid legendary (Varkhul drop)
  // The starter weapons every class begins with (tests/starter_weapon_models.test.ts):
  // authored grip-origin models, so each rides its family grip like the base variants.
  sword_starter: 'VAR_SWORD',
  dagger_starter: 'VAR_DAGGER',
  hammer_starter: 'VAR_MACE',
  axe_starter: 'VAR_AXE',
  staff_starter: 'VAR_STAFF',
  // The hunter's fixed crossbow is laid out like the KayKit crossbow it replaced (bolt
  // along +Z, centred), so it takes that crossbow's seat, aim and carry unchanged.
  crossbow_starter: '1H_Crossbow',
  // The common and uncommon "field" weapons (tests/field_weapon_models.test.ts): ten plain
  // shapes in up to three painted looks (iron, steel, bronze), origin at the grip like
  // the starter set. The two-handers ride a one-hand sized family (VAR_SWORD, VAR_HAMMER)
  // and take their extra length from a per-model scale (weapon_grip.ts); the shield
  // seats in held_item_grips.ts.
  sword_field_iron: 'VAR_SWORD',
  sword_field_steel: 'VAR_SWORD',
  sword_field_bronze: 'VAR_SWORD',
  sword_field_2h_iron: 'VAR_SWORD',
  sword_field_2h_steel: 'VAR_SWORD',
  dagger_field_iron: 'VAR_DAGGER',
  dagger_field_steel: 'VAR_DAGGER',
  dagger_field_bronze: 'VAR_DAGGER',
  hammer_field_iron: 'VAR_MACE',
  hammer_field_steel: 'VAR_MACE',
  hammer_field_bronze: 'VAR_MACE',
  hammer_field_2h_iron: 'VAR_HAMMER',
  hammer_field_2h_steel: 'VAR_HAMMER',
  axe_field_iron: 'VAR_AXE',
  axe_field_steel: 'VAR_AXE',
  axe_field_bronze: 'VAR_AXE',
  staff_field_iron: 'VAR_STAFF',
  staff_field_steel: 'VAR_STAFF',
  staff_field_bronze: 'VAR_STAFF',
  spear_field_iron: 'VAR_POLEARM',
  wand_field_iron: 'VAR_WAND',
  wand_field_steel: 'VAR_WAND',
  // The rare set (tests/rare_weapon_models.test.ts): two designs per type (`_a`, `_b`),
  // each in up to three painted finishes (teal, ember, violet), origin at the grip. Epic
  // items draw it. A finish is either one-hand length or two-hand length, never both
  // (a model has one size): the two-hand finishes take their length in weapon_grip.ts.
  // Where several epic items shared one finish, the owner asked for a look apiece: those
  // extra finishes (jade, spectral, molten and the rest) are the same designs repainted.
  sword_rare_a_teal: 'VAR_SWORD',
  sword_rare_a_ember: 'VAR_SWORD',
  sword_rare_a_violet: 'VAR_SWORD',
  sword_rare_a_jade: 'VAR_SWORD',
  sword_rare_a_spectral: 'VAR_SWORD',
  sword_rare_a_molten: 'VAR_SWORD',
  sword_rare_a_royal: 'VAR_SWORD',
  sword_rare_a_ivory: 'VAR_SWORD',
  sword_rare_a_anvil: 'VAR_SWORD',
  sword_rare_b_teal: 'VAR_SWORD',
  sword_rare_b_ember: 'VAR_SWORD',
  sword_rare_b_violet: 'VAR_SWORD',
  dagger_rare_a_teal: 'VAR_DAGGER',
  dagger_rare_a_ember: 'VAR_DAGGER',
  dagger_rare_a_violet: 'VAR_DAGGER',
  dagger_rare_a_frost: 'VAR_DAGGER',
  dagger_rare_a_bone: 'VAR_DAGGER',
  dagger_rare_b_teal: 'VAR_DAGGER',
  dagger_rare_b_ember: 'VAR_DAGGER',
  dagger_rare_b_violet: 'VAR_DAGGER',
  hammer_rare_a_teal: 'VAR_MACE',
  hammer_rare_a_ember: 'VAR_MACE',
  hammer_rare_b_teal: 'VAR_HAMMER',
  hammer_rare_b_ember: 'VAR_HAMMER',
  hammer_rare_b_violet: 'VAR_HAMMER',
  axe_rare_a_teal: 'VAR_AXE',
  axe_rare_a_ember: 'VAR_AXE',
  axe_rare_a_violet: 'VAR_AXE',
  axe_rare_b_ember: 'VAR_AXE',
  staff_rare_a_teal: 'VAR_STAFF',
  staff_rare_a_ember: 'VAR_STAFF',
  staff_rare_a_violet: 'VAR_STAFF',
  staff_rare_a_obsidian: 'VAR_STAFF',
  staff_rare_b_teal: 'VAR_STAFF',
  staff_rare_b_ember: 'VAR_STAFF',
  staff_rare_b_violet: 'VAR_STAFF',
  spear_rare_a_teal: 'VAR_POLEARM',
  spear_rare_b_ember: 'VAR_POLEARM',
  wand_rare_a_teal: 'VAR_WAND',
  wand_rare_b_ember: 'VAR_WAND',
  wand_rare_b_violet: 'VAR_WAND',
  // The epic set (tests/epic_weapon_models.test.ts): one design per named weapon line
  // (`<family>_epic_<design>_<finish>`), origin at the grip. Legendary items draw it. The
  // three greatswords and the `wildwood` maul are two-hand length on one-hand sized
  // families and take their length back in weapon_grip.ts; the shields seat in
  // held_item_grips.ts.
  sword_epic_deathless_crucible_heart: 'VAR_SWORD',
  sword_epic_deathless_spectral_teal: 'VAR_SWORD',
  sword_epic_ossuary_ivory_amethyst: 'VAR_SWORD',
  sword_epic_ossuary_wyrm_teal: 'VAR_SWORD',
  sword_epic_tusk_ivory_jade: 'VAR_SWORD',
  sword_epic_tusk_predator_steel: 'VAR_SWORD',
  dagger_epic_cinder_coal_ember: 'VAR_DAGGER',
  dagger_epic_dragonfang_basin_jade: 'VAR_DAGGER',
  dagger_epic_dragonfang_ivory_violet: 'VAR_DAGGER',
  dagger_epic_dragonfang_moonlit_pearl: 'VAR_DAGGER',
  dagger_epic_marrow_ivory_amber: 'VAR_DAGGER',
  hammer_epic_spring_verdant_ivory: 'VAR_MACE',
  hammer_epic_wildwood_living_forest: 'VAR_HAMMER',
  hammer_epic_wildwood_scorched_resin: 'VAR_HAMMER',
  axe_epic_gravecleaver_fossil_gravegreen: 'VAR_AXE',
  axe_epic_gravecleaver_slag_ember: 'VAR_AXE',
  staff_epic_gravewyrm_bone_emerald: 'VAR_STAFF',
  staff_epic_hexwood_basin_turquoise: 'VAR_STAFF',
  staff_epic_hexwood_last_spring: 'VAR_STAFF',
  staff_epic_moonfang_bone_moon: 'VAR_STAFF',
  staff_epic_moonfang_lunar_tide: 'VAR_STAFF',
  wand_epic_deathless_quenched_ember: 'VAR_WAND',
  wand_epic_deathless_royal_amethyst: 'VAR_WAND',
  wand_epic_deathless_storm_crystal: 'VAR_WAND',
  ...KAYKIT_SHIELD_ACCESSORIES,
  balgath_barrowmaul_hammer: 'VAR_HAMMER',
  shardpike_spear: 'VAR_POLEARM',
  craterglass_stave: 'VAR_STAFF', // Craterglass Stave (Balgath world-boss drop)
};

// Per-family grip for the variant pack. The model origin IS the grip, so we attach
// at it: `lift` nudges the grip along the hand bone (tuned against the generic
// look), `maxHeight` clamps an oversized model so a long blade doesn't drag (scale
// is only ever reduced, so normal-size weapons keep their native scale and variety).
interface VariantGrip {
  lift: number;
  maxHeight: number;
}
// Exported for the same grip pins: an accessory family named in
// KAYKIT_WEAPON_ACCESSORY without a row here (or a rig node) has no grip.
export const VARIANT_GRIPS: Record<string, VariantGrip> = {
  VAR_SWORD: { lift: 0.04, maxHeight: 2.0 },
  VAR_DAGGER: { lift: 0.04, maxHeight: 1.4 },
  VAR_STAFF: { lift: 0.18, maxHeight: 2.4 },
  VAR_AXE: { lift: 0.04, maxHeight: 1.5 },
  VAR_HAMMER: { lift: 0.04, maxHeight: 1.5 },
  VAR_MACE: { lift: 0.04, maxHeight: 1.5 },
  VAR_POLEARM: { lift: 0.18, maxHeight: 2.5 },
  VAR_WAND: { lift: 0.04, maxHeight: 1.2 },
  VAR_BOOK: { lift: 0.04, maxHeight: 1.2 },
  VAR_CROSSBOW: { lift: 0.04, maxHeight: 1.6 },
  VAR_BOW: { lift: 0.04, maxHeight: 2.0 },
};

const KAYKIT_HAND_GRIPS: Record<string, { r: HandGrip; l?: HandGrip }> = {
  '1H_Axe': {
    r: { position: [0.231697, 0.382471, 0], quaternion: [0, 1, 0, 0], scale: 0.622211 },
    l: { position: [-0.231697, 0.382471, 0], quaternion: [0, 0, 0, 1], scale: 0.622211 },
  },
  '2H_Axe': {
    r: { position: [0, 0.4626, 0], quaternion: [0, 1, 0, 0], scale: 0.8623 },
  },
  '1H_Crossbow': {
    r: {
      position: [0.2286, 0.0213, -0.0012],
      quaternion: [0, Math.SQRT1_2, 0, Math.SQRT1_2],
      scale: 0.6109,
    },
  },
  '2H_Crossbow': {
    r: {
      position: [0.3381, 0.058, 0],
      quaternion: [0, Math.SQRT1_2, 0, Math.SQRT1_2],
      scale: 0.7204,
    },
  },
  '1H_Sword': KAYKIT_ONE_HAND_SWORD_GRIP,
  '2H_Sword': {
    r: { position: [0, 0.8148, 0], quaternion: [0, 1, 0, 0], scale: 1.1829 },
  },
  '2H_Staff': {
    r: { position: [-0.0427, 0.1769, 0], quaternion: [0, 1, 0, 0], scale: 1.0773 },
  },
  Knife: {
    r: { position: [-0.0095, 0.378, 0], quaternion: [0, 1, 0, 0], scale: 0.6029 },
    l: { position: [0.0095, 0.378, 0], quaternion: [0, 0, 0, 1], scale: 0.6029 },
  },
  '1H_Wand': {
    r: { position: [0, 0.2174, 0], quaternion: [0, 1, 0, 0], scale: 0.4831 },
  },
  ...KAYKIT_SHIELD_GRIPS,
};

function isHandslotBone(name: string): boolean {
  const n = name.replace(/[[\].:/]/g, '');
  return n === 'handslotr' || n === 'handslotl';
}

function handSide(bone: string): 'r' | 'l' {
  return bone.replace(/[[\].:/]/g, '').endsWith('l') ? 'l' : 'r';
}

function kaykitAccessoryFor(url: string): string | null {
  const base =
    url
      .split('/')
      .pop()
      ?.replace(/\.glb$/, '') ?? '';
  return KAYKIT_WEAPON_ACCESSORY[base] ?? null;
}

function findAccessoryNode(root: THREE.Object3D, name: string): THREE.Object3D | null {
  return root.getObjectByName(name) ?? root.getObjectByName(name.replace(/[[\].:/]/g, '')) ?? null;
}

function accessoryNodeName(accessory: string, side: 'r' | 'l'): string {
  if (side === 'l' && accessory === 'Knife') return 'Knife_Offhand';
  if (side === 'l' && accessory === '1H_Sword') return '1H_Sword_Offhand';
  return accessory;
}

function copyAccessoryTransform(payload: THREE.Object3D, ref: THREE.Object3D): void {
  payload.position.copy(ref.position);
  payload.quaternion.copy(ref.quaternion);
  payload.scale.copy(ref.scale);
}

function applyHandGrip(
  payload: THREE.Object3D,
  root: THREE.Object3D,
  bone: string,
  url: string,
): void {
  const accessory = kaykitAccessoryFor(url);
  if (!accessory) return;
  const side = handSide(bone);
  const ref = findAccessoryNode(root, accessoryNodeName(accessory, side));
  if (ref) {
    copyAccessoryTransform(payload, ref);
    return;
  }
  const grips = KAYKIT_HAND_GRIPS[accessory];
  if (!grips) return;
  const grip = side === 'l' ? (grips.l ?? grips.r) : grips.r;
  payload.position.set(...grip.position);
  payload.quaternion.set(...grip.quaternion);
  payload.scale.setScalar(grip.scale);
}

function flattenWeaponScene(src: THREE.Object3D): THREE.Object3D {
  if (src.children.length !== 1) return src;
  const holder = new THREE.Group();
  const child = src.children[0];
  holder.scale.copy(child.scale);
  child.scale.set(1, 1, 1);
  child.position.set(0, 0, 0);
  child.rotation.set(0, 0, 0);
  src.remove(child);
  holder.add(child);
  return holder;
}

// Mainhand and actual offhand holders have separate replacement cycles, so a
// mainhand cosmetic swap cannot remove or reskin a shield or second weapon.
const SWAP_WEAPON_TAG = 'swapWeaponHolder';
const SWAP_OFFHAND_TAG = 'swapOffhandHolder';

// Marks EVERY attached prop holder (swap slots AND fixed offhands), so the
// sheathe toggle can strip and re-attach the full held set at once.
const HELD_PROP_TAG = 'heldPropHolder';

/** Every held-prop holder currently mounted on a rig (both hands, sheathed or
 *  drawn): the roots setWeaponsStowed/attachProp mint, found by their tag so a
 *  caller never depends on which attach call minted which. */
export function heldPropHolders(root: THREE.Object3D): THREE.Object3D[] {
  const holders: THREE.Object3D[] = [];
  root.traverse((o) => {
    if (o.userData[HELD_PROP_TAG]) holders.push(o);
  });
  return holders;
}

// Sheathed props re-parent onto the chest bone (shared KayKit Rig_Medium).
const STOW_BONE = 'chest';

// Grip for a variant-pack weapon. Its origin is authored AT the grip, so we attach
// at the origin (no recenter) and only clamp an oversized model so its blade does
// not drag. `lift` nudges along the hand bone; the side picks the 180-degree flip.
// A WEAPON_GRIP_OVERRIDES row (hand-tuned in the asset-pipeline inspector's grip
// bar) layers a per-weapon pos/rot/scale fine-tune on top, composed by the SAME
// pure variantGripTransform the inspector previews, so the editor fit IS the
// in-game fit. With no row the transform is exactly the bare lift/flip/clamp.
const variantBox = new THREE.Box3();
function variantGripFor(url: string): VariantGrip | null {
  const accessory = kaykitAccessoryFor(url);
  return accessory ? (VARIANT_GRIPS[accessory] ?? null) : null;
}
function modelBasename(url: string): string {
  return url.slice(url.lastIndexOf('/') + 1).replace(/\.glb$/, '');
}
function applyVariantGrip(
  payload: THREE.Object3D,
  bone: string,
  grip: VariantGrip,
  url: string,
): void {
  variantBox.setFromObject(payload);
  const height = variantBox.max.y - variantBox.min.y;
  const t = variantGripTransform(
    height,
    handSide(bone) === 'l',
    grip.lift,
    grip.maxHeight,
    WEAPON_GRIP_OVERRIDES[modelBasename(url)],
  );
  payload.position.set(t.position[0], t.position[1], t.position[2]);
  payload.quaternion.set(t.quaternion[0], t.quaternion[1], t.quaternion[2], t.quaternion[3]);
  payload.scale.setScalar(t.scale);
}

function attachProp(
  root: THREE.Object3D,
  bone: THREE.Object3D,
  att: AttachDef,
  swapKind: 'mainhand' | 'offhand' | null = null,
  stowed = false,
  rightShoulderSheathe = false,
): THREE.Object3D {
  const gltf = resolvedGltf(att.url);
  const payload = flattenWeaponScene(cloneSkinned(gltf.scene));
  if (gltf.animations.length) registerHeldPropIdle(root, payload, gltf.animations);
  primeSkinnedSortSpheres(payload);
  // An authored held model (manifest AUTHORED_HELD_MODELS) keeps its shipped
  // surface response through applyMaterials instead of the kit polish.
  const authoredSurface = isAuthoredHeldModelUrl(att.url);
  // ...and a flat plate (manifest RIMLESS_HELD_MODELS) draws without the rim.
  const rimless = isRimlessHeldModelUrl(att.url);
  payload.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.userData.weaponMesh = true;
      if (authoredSurface) o.userData.authoredSurface = true;
      if (rimless) o.userData.rimless = true;
    }
  });
  if (swapKind === 'mainhand') {
    payload.userData[SWAP_WEAPON_TAG] = true;
    payload.userData.heldSlot = 0;
  } else if (swapKind === 'offhand') {
    payload.userData[SWAP_OFFHAND_TAG] = true;
    payload.userData.heldSlot = 1;
  }
  payload.userData[HELD_PROP_TAG] = true;
  const variantGrip = isHandslotBone(att.bone) ? variantGripFor(att.url) : null;
  if (variantGrip) {
    applyVariantGrip(payload, att.bone, variantGrip, att.url);
  } else if (att.position || att.rotationY !== undefined) {
    if (att.position) payload.position.set(...att.position);
    if (att.rotationY !== undefined) payload.rotation.y = att.rotationY;
  } else if (att.gripRef) {
    const ref = findAccessoryNode(root, att.gripRef);
    if (ref) copyAccessoryTransform(payload, ref);
  } else if (isHandslotBone(att.bone)) {
    applyHandGrip(payload, root, att.bone, att.url);
  }
  // The equipped item's own size (held_item_size_core.ts), about the hand: the whole fit
  // shrinks with the model, so a handle seated through the fist stays through it.
  const size = att.size ?? 1;
  if (size !== 1 && isHandslotBone(att.bone)) {
    payload.position.multiplyScalar(size);
    payload.scale.multiplyScalar(size);
  }
  // Sheathed: override where the prop SITS (on-back position/lean, chest-bone
  // space; the caller resolved the chest bone) but keep the SCALE the normal
  // grip pass just computed, so variant-pack size clamps carry over.
  if (stowed && isHandslotBone(att.bone)) {
    const grip = backGripFor(kaykitAccessoryFor(att.url), handSide(att.bone), rightShoulderSheathe);
    // The table is chest space on an unscaled-slot skeleton; a rig whose slot
    // bones carry the weapon-size compensation (the WOC warrior) folds that
    // ratio into both the offset and the prop, so the sheathed prop keeps the
    // world size it had in the hand and sits against the back.
    const slot = resolveBone(root, att.bone);
    const k = slot ? slotToChestScale(slot, bone) : 1;
    payload.position.set(grip.position[0] * k, grip.position[1] * k, grip.position[2] * k);
    payload.quaternion.set(...grip.quaternion);
    if (k !== 1) payload.scale.multiplyScalar(k);
  }
  bone.add(payload);
  return payload;
}

// The AttachDef for the swappable mainhand slot, with the equipped item's model
// substituted when one is mapped (else the class default). An applied Season 1
// Armory weapon skin wins over the item model (that is the point of the skin).
// The grip resolves from the substituted model's own family
// (KAYKIT_WEAPON_ACCESSORY + WEAPON_GRIP_OVERRIDES), so any base position/
// rotationY/gripRef override is dropped for the substituted model.
// Null = the hand is empty: a body that follows real equipment
// (AssembleOptions.bareWhenUnarmed) with no weapon equipped. The class default is
// the slot's stand-in for an equipped weapon whose id names no model, and the
// weapon a body that equips nothing is drawn with; it was never a weapon a player
// owns, so it does not outlive an unequip (owner report: the stock sword stayed in
// the hand).
function swapAttachDef(
  base: AttachDef,
  weaponItemId: string | null | undefined,
  weaponSkinId: string | null | undefined = null,
  bareWhenUnarmed = false,
): AttachDef | null {
  // A DISPLAYED ranged skin takes the ranged hand rule here too, not only on
  // the fixed-attach path (rangedSkinAttachDef): the Combat Mech is a swap-slot
  // body that a hunter can wear, so a drawn bow must move to the left handslot
  // (the front arm) on it exactly as it does on the hunter rig. Keyed off the
  // RESIDENT skin url, so a skin still streaming leaves the equipped item's
  // model in its authored hand rather than relocating a sword. A melee skin
  // dresses this hand only while it holds the skin's weapon type (the pure
  // rule): a dagger mainhand beside a skinned offhand mace keeps its dagger.
  const skinUrl = mainhandShowsWeaponSkin(weaponSkinId, weaponItemId)
    ? residentOrEnsure(weaponSkinModelUrl(weaponSkinId))
    : null;
  if (skinUrl) {
    const skin = weaponSkinId ? WEAPON_SKINS[weaponSkinId] : null;
    const bone = skin ? weaponSkinAttachBone(weaponSkinHandling(skin), base.bone) : base.bone;
    return { url: skinUrl, bone };
  }
  if (bareWhenUnarmed && !weaponItemId) return null;
  const url = itemWeaponModelUrl(weaponItemId);
  // the item's own model draws at the item's size; a skin above is the player's pick of
  // model and keeps its own, as the class stand-in does
  return url ? { url, bone: base.bone, size: heldWeaponSize(weaponItemId) } : base;
}

// The AttachDef for the actual equipped offhand. Its model is the offhand item's
// own, EXCEPT when the active mainhand skin mirrors onto it (a matching-type
// offhand weapon), in which case the offhand renders the skin too.
// Shields, held offhands (orbs/tomes), and different-type weapons never mirror
// (offhandModelUrl gates it on the pure rule) and keep their item model.
function offhandAttachDef(
  base: AttachDef,
  offhandItemId: string | null | undefined,
  weaponSkinId: string | null | undefined = null,
): AttachDef | null {
  const url = offhandModelUrl(offhandItemId, weaponSkinId);
  // The mirrored-skin arm of offhandModelUrl can name a streamed skin GLB; the
  // item's own offhand model is always resident, so degrade to it.
  const resident = residentOrEnsure(url) ?? itemOffhandModelUrl(offhandItemId);
  if (!resident) return null;
  // the item's own model at the item's size (a second weapon: a shield or a held off-hand
  // is no weapon and keeps its own); a mirrored skin keeps the skin's
  return resident === itemOffhandModelUrl(offhandItemId)
    ? { url: resident, bone: base.bone, size: heldWeaponSize(offhandItemId) }
    : { url: resident, bone: base.bone };
}

// Classes without weaponSlots keep a FIXED weapon visual (the hunter's ranged
// crossbow). A bow/crossbow skin replaces that fixed attach instead of a
// swappable slot, so those attaches join the swap/stale cycle too.
const RANGED_SWAP_BASENAMES = new Set(['crossbow_1handed', 'crossbow_2handed', 'crossbow_starter']);

function attachBasename(att: AttachDef): string {
  return modelBasename(att.url);
}

function isRangedSwapAttach(att: AttachDef): boolean {
  return RANGED_SWAP_BASENAMES.has(attachBasename(att));
}

// The fixed ranged attach with a bow/crossbow skin substituted, or null to keep
// the base def (no skin, or a skin of a non-ranged type). The bone follows the
// skin's HANDLING: drawn bows move to the left handslot (the draw animation's
// front arm); crossbow handling (real crossbows, and bow-slot guns that aim
// like them) keeps the base bone.
function rangedSkinAttachDef(base: AttachDef, weaponSkinId: string | null): AttachDef | null {
  if (!weaponSkinId) return null;
  const def = WEAPON_SKINS[weaponSkinId];
  if (!def || (def.weaponType !== 'bow' && def.weaponType !== 'crossbow')) return null;
  const url = residentOrEnsure(weaponSkinModelUrl(weaponSkinId));
  // Not resident yet: no override, the fixed class weapon renders until the
  // skin GLB streams in and the next rebuild applies it.
  return url ? { url, bone: weaponSkinAttachBone(weaponSkinHandling(def), base.bone) } : null;
}

function resolveBone(root: THREE.Object3D, name: string): THREE.Object3D | null {
  return root.getObjectByName(name) ?? root.getObjectByName(name.replace(/[[\].:/]/g, '')) ?? null;
}

// ---------------------------------------------------------------------------
// Preload
// ---------------------------------------------------------------------------

const gltfByUrl = new Map<string, LoadedGltf>();

function assetUrl(url: string): string {
  return visualAssetUrlForGraphics(url, GFX.standardMaterials);
}

// Preload the character/weapon GLBs. characterPreloadUrls() is tier-INDEPENDENT (see
// manifest.ts): buildProps-style placement resolves asset URLs against the LIVE GFX
// tier via assetUrl(), and resolvedGltf() throws "character asset not preloaded"
// synchronously, so the preload set must be a superset of any tier's placement set or
// world entry crashes (the character-side twin of the v0.16.0 props P0).
const allPreloadUrls = characterPreloadUrls(false);

// Every iOS WebKit host carves the mob bodies (rift_body_stream_core.ts
// STREAMED_BODY_URL_PREFIXES) out of the boot gate and STREAMS them after first
// frame instead. They are the
// heaviest character content (creature + skeleton-family GLBs with embedded
// 1024-class atlases; 47 files, and by far the largest share of the decoded
// character residency) and nothing on the launcher, the character-select
// preview, or the player's own spawn needs them: mob views are created
// fail-soft (createCharacterVisual returns null and view_create_retry retries,
// the #2079 seam; mounts already stream exactly this way), so a mob whose GLB
// is still arriving pops in a beat later instead of crashing anything.
// Measured on an iPhone 17 Pro, decoding the full set inside the entry gate put
// WebContent at 1.54 GB before the renderer ever existed. Desktop keeps these
// actionable bodies critical: until a creature GLB arrives, its view, nameplate,
// and click target do not exist. Weapons and NPC bodies also stay in the gate:
// the char-select preview builds CharacterVisual DIRECTLY (not through the
// fail-soft factory), so a missing held-weapon GLB there would throw.
// The Rift-only share of those bodies does not ride the post-entry stream at
// all: it waits for a reachable Rift or Buried Hoard (rift_body_stream_core.ts,
// the lanes, their pacing, the trigger and why).
// Armory weapon-SKIN models stay out of the gate too (64 of the 78 weapon
// files), but remain on demand instead of joining the bulk post-entry stream.
// They are cosmetic replacements for base weapons that always stay in the
// gate, so a wearer whose skin GLB has not arrived yet degrades to their base
// weapon (the swapAttachDef guard below) instead of throwing. Base item weapons
// stay resident so the player's own hands are never empty at spawn.
const streamedSkinUrls = new Set(weaponSkinModelUrls());

/** True for a weapon-skin cosmetic model url. Exported so asset-ready
 *  consumers (renderer.onCharacterAssetReady) can drop every other character
 *  GLB arrival, creature bodies included, before scanning live views. */
export function isWeaponSkinModelUrl(url: string): boolean {
  return streamedSkinUrls.has(url);
}
function streamPlanFor(profile: Readonly<GfxSettings>) {
  return characterStreamPlan(allPreloadUrls, streamedSkinUrls, profile.iosMemoryProfile);
}
const initialStreamPlan = streamPlanFor(GFX);
let streamedUrls = initialStreamPlan.streamed;
let streamedUrlSet = new Set(streamedUrls);
const lazyOnDemandUrls = new Set(
  Object.values(VISUALS).flatMap((def) =>
    def.lazyPreload
      ? [def.url, ...(def.animUrls ?? []), ...(def.attach ?? []).map((a) => a.url)]
      : [],
  ),
);
let postEntryStreamUrls = initialStreamPlan.postEntry;
const preloadUrls = allPreloadUrls.filter((url) => !streamedUrlSet.has(url));
const characterLoadTasks = new Map<string, Promise<void>>();
/** The urls in flight as background loads (the boot set and the post-entry stream): a
 *  demand for one is asked of the loader once more, which promotes it. */
const streamQueuedUrls = new Set<string>();
/** Body files a host is waiting on (visualAssetsResident), until each lands. */
const hostAwaitedUrls = new Set<string>();
/** The awaited files whose fetch failed and whose next ask is already scheduled. */
const characterRetryArmed = new Set<string>();
/** A file a host waits on is asked for again this long after a failed fetch: the cooldown
 *  the head files and the armor packs keep (woc_head_packs.ts, woc_armor_packs.ts). */
const CHARACTER_RETRY_MS = 8000;
type CharacterAssetReadyListener = (url: string) => void;
const characterAssetReadyListeners = new Set<CharacterAssetReadyListener>();

/** Observe a character GLB becoming resident. Consumers use this to replace a
 *  fail-soft fallback that was built while an on-demand cosmetic was cold. */
export function onCharacterAssetReady(listener: CharacterAssetReadyListener): () => void {
  characterAssetReadyListeners.add(listener);
  return () => characterAssetReadyListeners.delete(listener);
}

function notifyCharacterAssetReady(url: string): void {
  for (const listener of characterAssetReadyListeners) {
    try {
      listener(url);
    } catch (error) {
      console.warn('Character asset-ready listener failed', error);
    }
  }
}

// Keyed on the RAW url for every caller (the eager boot loop and the streamed
// lanes); readers resolve through assetUrl(url). Consistent today because no
// url this function loads is aliased (LOW_URL_ALIAS only rewrites the rogue
// body, which preloads under its own raw entry); an alias added inside
// models/creatures/ or the weapon-skin set would make that asset look
// permanently non-resident, so key any such future entry resolved.
function prepareCharacterUrl(url: string, priority?: LoadPriority): Promise<void> {
  if (gltfByUrl.has(url)) return Promise.resolve();
  const existing = characterLoadTasks.get(url);
  if (existing) {
    // Asked for again by a caller that needs it now: a body the bulk stream queued must not
    // wait out the rest of the stream, so the loader is asked once more as a demand, which
    // moves its waiting start up (assets/load_queue_core.ts). Same fetch, same task.
    if (priority !== 'background' && streamQueuedUrls.delete(url)) {
      void loadGltf(url).catch(() => undefined);
    }
    return existing;
  }
  if (priority === 'background') streamQueuedUrls.add(url);
  const load = priority === 'background' ? loadGltf(url, { priority }) : loadGltf(url);
  const task = load
    .then((gltf) => {
      gltfByUrl.set(url, gltf);
      hostAwaitedUrls.delete(url);
      failedRaceBodies.delete(url);
      // a race body's once-per-file prepare rides the work queue from here (before the
      // ready signal: a host that builds on hearing it finds the unit already asked for)
      queueRaceBodyPrepare(url);
      notifyCharacterAssetReady(url);
    })
    .catch((err) => {
      characterLoadTasks.delete(url);
      if (parseWocRaceBodyUrl(url)) {
        // A race's own body has a stand-in (the fit's shared base): a host waiting to build
        // stops waiting for it and is told to look again, where any other body file is
        // asked for again until it comes.
        hostAwaitedUrls.delete(url);
        failedRaceBodies.add(url);
        notifyCharacterAssetReady(url);
      } else if (hostAwaitedUrls.has(url)) armCharacterRetry(url);
      throw err;
    })
    .finally(() => streamQueuedUrls.delete(url));
  characterLoadTasks.set(url, task);
  return task;
}

/** Ask once more, after the cooldown, for a file a host is waiting on whose fetch failed.
 *  A host hears of a body through the ready signal alone, and a failure fires none: without
 *  this a dropped request left a launcher preview empty (and a roster portrait on its
 *  crest) until the player picked something else. Asks made while it is armed start no
 *  fetch, so a host that asks every frame cannot keep a dead file on the wire. */
function armCharacterRetry(url: string): void {
  if (characterRetryArmed.has(url)) return;
  characterRetryArmed.add(url);
  const timer: unknown = setTimeout(() => {
    characterRetryArmed.delete(url);
    if (hostAwaitedUrls.has(url)) ensureCharacterUrl(url);
  }, CHARACTER_RETRY_MS);
  // A pending ask must never hold a Node host open (a Vitest worker importing this module).
  (timer as { unref?: () => void }).unref?.();
}

/** True when a character GLB is resident and attach/build paths may resolve it. */
function characterAssetResident(url: string): boolean {
  return gltfByUrl.has(assetUrl(url));
}

/** Kick a streamed character GLB (memoized by loadGltf) and index it on arrival. */
export function ensureCharacterUrl(url: string | null | undefined): void {
  if (!url || characterAssetResident(url)) return;
  void prepareCharacterUrl(url).catch(() => undefined);
}

/** Every host defers dungeon-only bodies until arrival; every file must settle before reveal. */
export function dungeonCharacterBodiesResident(interior: string): boolean {
  return dungeonCharacterBodyUrls(interior).every(characterAssetResident);
}

export async function prepareDungeonCharacterBodies(interior: string): Promise<void> {
  await Promise.all(
    dungeonCharacterBodyUrls(interior).map((url) => prepareCharacterUrl(assetUrl(url))),
  );
}

/** Whether every file a visual key builds from (its body GLB and animation
 *  libraries) is resident, kicking the fetch of any on-demand one that is not
 *  (`fetch: false` only asks). The asker is a host that builds a CharacterVisual
 *  directly: it asks here first and builds on onCharacterAssetReady instead of
 *  throwing. For a WOC body that wait only exists BEFORE the world does (the
 *  launcher's creation and character-select previews, a roster portrait), where
 *  a fit's base and animation library are fetched on demand; in the world both
 *  fits are resident from entry (woc_entry_preload.ts). A fetch that fails does
 *  not end the wait: the file is asked for again after its cooldown, by itself
 *  (armCharacterRetry), and its landing fires the ready signal like any other,
 *  so a host may ask once or every frame. */
export function visualAssetsResident(key: string, fetch = true, race?: WocRace): boolean {
  const def = VISUALS[key];
  if (!def) return false;
  // a WOC body's head core streams beside its base (never gating the build)
  if (fetch && def.wocCharacter) ensureWocHeadCoreForFit(def.wocCharacter.fit);
  let resident = true;
  // ...and a host that names the race waits for that race's own body too, so the body it
  // builds is never the shared one standing in (a preview shows a character whole)
  if (race && def.wocCharacter) {
    const url = wocRaceBodyUrl(race, def.wocCharacter.fit);
    // (one whose fetch failed holds nothing back: the shared base stands in for it)
    if (!characterAssetResident(url) && !failedRaceBodies.has(url)) {
      resident = false;
      if (fetch) {
        hostAwaitedUrls.add(url);
        if (!characterRetryArmed.has(url)) ensureCharacterUrl(url);
      }
    } else if (raceBodyPrepares.has(url)) {
      // landed, its prepare still in the work queue: the ready signal fires again after it
      resident = false;
    }
  }
  for (const url of [def.url, ...(def.animUrls ?? [])]) {
    if (characterAssetResident(url)) continue;
    resident = false;
    if (!fetch || !(streamedUrlSet.has(url) || lazyOnDemandUrls.has(url))) continue;
    hostAwaitedUrls.add(url);
    if (!characterRetryArmed.has(url)) ensureCharacterUrl(url);
  }
  return resident;
}

/**
 * Whether a body a host builds DIRECTLY (a launcher preview: the creator's class body, the
 * roster's pick) can be built now: its body files (visualAssetsResident) AND every held prop
 * its build attaches for these hands (the class starters, a character's own weapons), the
 * selection the build itself makes (heldPropChoices). Every missing file is asked for as a
 * DEMAND, so one still waiting in the background boot set below (every item weapon is in
 * it) moves ahead of the rest of that set; the host builds on onCharacterAssetReady, and a
 * failed fetch is asked for again after its cooldown (armCharacterRetry), as for a body file.
 * A prop that streams on demand (an Armory skin model) never holds the build: the build
 * leaves it off while it is cold (residentOrEnsure). `weaponOverride` is the layout the
 * build adopts (CharacterVisual's def clone); `bareWhenUnarmed` the build's own option;
 * `race` the race a WOC body is built as, whose own body file the build then waits for.
 */
export function directBuildAssetsResident(
  key: string,
  weaponItemId: string | null,
  offhandItemId: string | null,
  weaponOverride: WeaponLayoutOverride | null = null,
  bareWhenUnarmed = false,
  race?: WocRace,
): boolean {
  const base = VISUALS[key];
  if (!base) return false;
  let resident = visualAssetsResident(key, true, race);
  const def = weaponOverride
    ? {
        ...base,
        attach: weaponOverride.attach,
        weaponSlots: weaponOverride.weaponSlots,
        offhandSlot: weaponOverride.offhandSlot,
      }
    : base;
  for (const { att } of heldPropChoices(def, weaponItemId, null, offhandItemId, bareWhenUnarmed)) {
    if (streamedUrlSet.has(att.url) || characterAssetResident(att.url)) continue;
    resident = false;
    hostAwaitedUrls.add(att.url);
    if (!characterRetryArmed.has(att.url)) ensureCharacterUrl(att.url);
  }
  return resident;
}

/** A streamed url that has not arrived yet must degrade, never throw: return
 *  null so the caller falls back (base weapon / no ranged override) and kick
 *  the fetch so the cosmetic appears on the next swap or view rebuild. */
function residentOrEnsure(url: string | null): string | null {
  if (!url) return null;
  if (!streamedUrlSet.has(url) || characterAssetResident(url)) return url;
  ensureCharacterUrl(url);
  return null;
}

// The boot set rides the loader's BACKGROUND class (assets/load_queue_core.ts). None of it is
// what the launcher draws: its previews build one body each, from files they ask for
// themselves as demands (visualAssetsResident, directBuildAssetsResident), and on a desktop
// this set is every creature body and every item weapon in the game, a few hundred files.
// Queued as demands, a first visit's creator turntable waited behind all of them.
// assetsReady() still awaits the whole set before the Renderer exists, and a file somebody
// needs now is promoted on the same fetch (prepareCharacterUrl).
for (const url of preloadUrls) {
  registerPreload(prepareCharacterUrl(url, 'background'));
}
// At Play the rest of the set becomes a demand again (the deferred lane opens before the
// assetsReady() that gates the Renderer): world entry waits for all of it, so none of it may
// keep the background class's narrower share of the loader's slots once the launcher is left
// (a background load never takes a queue's last free slot, assets/load_queue_core.ts).
registerDeferredPreload(() => Promise.all(preloadUrls.map((url) => prepareCharacterUrl(url))));

// World entry (the deferred lane, awaited before the Renderer exists): the minimum to draw
// ANY player, which is the WOC base and animation library of both body fits and both head
// cores, so no player's body waits on a file once the world is up (woc_entry_preload.ts;
// the loading model is in src/render/CLAUDE.md "Asset loading"). Nothing of it starts on the
// launcher, whose previews fetch only what they show (visualAssetsResident).
registerDeferredPreload(() => loadWocEntryFiles((url) => prepareCharacterUrl(url)));
// ...and the same moment asks for the default race's own two bodies, as BACKGROUND work this
// lane never waits for (woc_crowd_prefetch.ts startWocEntryRaceBodies): every NPC and most
// players stand on one. The lane holds the entry for the whole boot set above, so on any
// ordinary link they are in hand before the renderer exists, and world entry prepares them
// under the curtain (woc_entry_prepare.ts). Asked for only once the renderer existed, they
// set out after that whole wait and a first visit drew its first bodies on the shared one.
registerDeferredPreload(() => {
  prefetchWocEntryRaceBodies();
  return Promise.resolve();
});

let streamedStarted = false;
/**
 * Start the post-entry mob-body stream (idempotent; returns how many fetches
 * this call started). main.ts calls it after the first painted world frame,
 * once the entry allocation spike has cleared. The stream is BACKGROUND work
 * (assets/load_queue_core.ts): a file somebody needs now (a player's armor set,
 * a hairstyle, a mount, a creature already in view) starts ahead of whatever
 * the stream still has waiting. A failed fetch re-arms
 * when a visual build next needs the body: resolvedGltf kicks
 * ensureCharacterUrl for a non-resident streamed url before its fail-soft
 * throw, and the view-create retry gate re-attempts the build.
 */
export function startStreamedCharacterPreloads(): number {
  // The same first painted frame starts the crowd prefetch (woc_crowd_prefetch.ts): the rest
  // of the crowd set (hair, beards, the armor sets at the crowd's tier, the under-armor
  // atlases), background work on a profile with the memory for it and nothing at all on a
  // constrained one. It keeps its own once-per-plan guard, and is not part of the count
  // below, which reports the deferred creature stream.
  try {
    startWocCrowdPrefetch(GFX, prefetchUnderArmorAtlas, prefetchRaceBody);
  } catch (err) {
    // fetched ahead of need only: whatever goes wrong here must never cost the creature
    // stream below (every file it would have fetched still streams on first sight)
    console.warn('WOC crowd prefetch failed to start', err);
  }
  if (streamedStarted) return 0;
  streamedStarted = true;
  for (const url of postEntryStreamUrls) {
    void prepareCharacterUrl(url, 'background').catch(() => undefined);
  }
  return postEntryStreamUrls.length;
}

// The Rift-only bodies ride their own paced lanes (rift_body_stream_core.ts has
// the class, the pacing and the trigger); every other profile's lanes are empty.
const riftLanes = new RiftBodyLanes({
  fetch: prepareCharacterUrl,
  postEntryStarted: () => streamedStarted,
  onLaneStart: (lane, count) => {
    console.info(`[entry-guard] streaming ${count} ${lane} character assets`);
  },
});
riftLanes.setUrls(initialStreamPlan.rift, initialStreamPlan.hoard);
const riftTrigger = new RiftBodyStreamTrigger(riftLanes);

/**
 * Poll the Rift lanes once per frame (the client loop, src/main.ts). A body
 * fetched here still reaches the screen through the live compile gate at its
 * first view, and a view that asks early re-arms its own fetch through the
 * build-miss path (resolvedGltf), like every streamed body.
 */
export function pollRiftCharacterStream(world: RiftBodyStreamWorld): void {
  riftTrigger.update(world);
}

// Skin textures: player alternate body atlases, loaded sRGB + flipY=false so
// they line up with the glTF-embedded UVs. These load on every tier so skin
// selection previews and cosmetics keep distinct colours even on low graphics.
const skinTexByUrl = new Map<string, THREE.Texture>();
const skinEmisTexByUrl = new Map<string, THREE.Texture>();

// scripts/assets/compress_standalone_textures.mjs ships a `.ktx2` sibling next
// to every atlas under this prefix, so those ~34 1024x1024 atlases stay
// GPU-compressed in memory instead of decoding to full RGBA bitmaps (the
// eagerSkinAtlases comment below has the numbers). The player_mech chromas
// (MECH_DIR) are not under this prefix, stay on the plain PNG path, and are
// out of scope here: they are lazyPreload-only, never part of the eager boot
// sweep this pass targets.
const KTX2_ATLAS_PREFIX = `${SKINS_DIR}/`;

/** Load a skin/emissive atlas with the glTF body-UV conventions (sRGB, no flip).
 *  `priority`: `background` for an atlas fetched ahead of need (a KTX2 atlas only; the few
 *  PNG ones are never prefetched). */
function loadSkinTexInto(
  url: string,
  into: Map<string, THREE.Texture>,
  priority?: LoadPriority,
): Promise<void> {
  const load = url.startsWith(KTX2_ATLAS_PREFIX)
    ? loadKtx2Texture(`${url.slice(0, -'.png'.length)}.ktx2`, { priority })
    : loadTexture(url, { srgb: true });
  return load.then((t) => {
    t.flipY = false;
    t.needsUpdate = true;
    into.set(url, t);
  });
}

// Boot sweep skips lazyPreload keys (e.g. the cosmetic mech) - those load on
// demand via preloadMechAssets().
const bootSkinUrls = new Set<string>();
for (const [key, list] of Object.entries(SKINS)) {
  if (VISUALS[key]?.lazyPreload) continue;
  for (const u of list) if (u) bootSkinUrls.add(u);
}
// Every host defers the whole alternate-atlas sweep out of the boot gate: about
// 34 1024x1024 atlases
// decode to well over 100 MB of RGBA inside the same WebContent process whose
// jetsam ceiling the entry spike already presses against (the iPhone 13 report),
// and almost all of them are OTHER players' cosmetics. skinTexture() fails soft
// to the embedded default and every apply site heals through ensureSkinTexture()
// (visual.ts constructor + setSkin, portrait.ts before its one-shot snapshot),
// so a deferred atlas costs a brief fallback, never a crash or a stall.
// The on-demand recovery seam is platform-neutral, so retaining those atlases
// before first paint on desktop only lengthens the gate and raises its peak.
// A deliberate kill-switch, not dead code: flipping it true restores the eager
// boot sweep and the charactersReady atlas gate below wholesale if the
// deferral ever has to be reverted; tests/ios_entry_memory.test.ts pins it off.
const eagerSkinAtlases = false;
if (eagerSkinAtlases) {
  for (const url of bootSkinUrls) registerPreload(loadSkinTexInto(url, skinTexByUrl));
}

/** Prepare character sources and cosmetic atlases selected by an explicit target profile. */
export async function prepareCharacterProfileAssets(target: Readonly<GfxSettings>): Promise<void> {
  const nextPlan = streamPlanFor(target);
  const nextStreamedUrls = nextPlan.streamed;
  const nextStreamedSet = new Set(nextStreamedUrls);
  const requiredGltf = manifestUrlsForGraphics(target.standardMaterials).filter(
    (url) => !nextStreamedSet.has(url),
  );
  await Promise.all(requiredGltf.map((url) => prepareCharacterUrl(url)));
  // the armor sets drawn now or lately, at the tier every character of the new profile draws
  // first (woc_armor_core.ts: low, or the medium file the local player's high pack is laid over)
  await prepareWocArmorTier(wocArmorTierFor(target, 'crowd'));
  const nextSignature = nextStreamedUrls.join('|');
  if (nextSignature !== streamedUrls.join('|')) streamedStarted = false;
  streamedUrls = nextStreamedUrls;
  streamedUrlSet = nextStreamedSet;
  postEntryStreamUrls = nextPlan.postEntry;
  riftLanes.setUrls(nextPlan.rift, nextPlan.hoard);
  // A preset change can move the tier the crowd draws: once the world is up the prefetch
  // plans again for the new profile (never on the launcher, where it has not started).
  if (wocCrowdPrefetchStarted()) {
    startWocCrowdPrefetch(target, prefetchUnderArmorAtlas, prefetchRaceBody);
  }
}

/** Resolve once every boot-time character GLB + skin atlas is cached, retrying
 *  whatever is still missing instead of depending on the site-wide assetsReady()
 *  barrier. That barrier is one shared promise over EVERY registered preload
 *  (terrain, dungeon, foliage, ...): an unrelated failure there must not sink a
 *  caller that only needs character files. The launcher's previews do NOT wait
 *  here (on a desktop this is every creature and item weapon in the game): each
 *  waits for its own body's files (directBuildAssetsResident). loadGltf/loadTexture already evict a failed
 *  URL from their own cache on rejection, so a fresh call here genuinely
 *  re-fetches rather than re-awaiting a permanently rejected promise. A transient
 *  failure is far more likely on a cold, first-visit cache (no warm HTTP cache to
 *  fall back on), which is exactly when this matters most.
 *
 *  Each outer attempt here already follows loadGltf's own three inner attempts
 *  (400/800ms backoff, see load_retry.ts), so a URL that reaches this loop's
 *  retry has already spent that whole window failing. Waiting again before the
 *  next outer attempt (same schedule, reused) widens the retry window instead
 *  of hammering a still-flaky connection three more times back to back in one
 *  tick. */
export async function charactersReady(maxAttempts = 3): Promise<void> {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const missingGltf = preloadUrls.filter((u) => !gltfByUrl.has(assetUrl(u)));
    // Deferred atlases (every host, see eagerSkinAtlases above) are not boot
    // assets: gating the preview on them would re-create the exact
    // entry-footprint spike the deferral removes.
    const missingSkins = eagerSkinAtlases
      ? [...bootSkinUrls].filter((url) => !skinTexByUrl.has(url))
      : [];
    if (missingGltf.length === 0 && missingSkins.length === 0) return;
    if (attempt > 1) {
      await new Promise((resolve) => setTimeout(resolve, gltfRetryDelayMs(attempt)));
    }
    const results = await Promise.allSettled([
      ...missingGltf.map((u) => loadGltf(u).then((g) => void gltfByUrl.set(u, g))),
      ...missingSkins.map((u) => loadSkinTexInto(u, skinTexByUrl)),
    ]);
    if (attempt === maxAttempts) {
      const failed = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
      if (failed.length > 0) {
        throw new Error(
          `character preview assets failed to load (${failed.length}): ${failed.map((f) => String(f.reason)).join('; ')}`,
        );
      }
    }
  }
}

/** Resolved skin texture for a visual key + skin index, or null for the model's
 *  embedded default (index 0, unknown key, or an atlas that is not loaded yet). */
export function skinTexture(key: string, skinIndex: number): THREE.Texture | null {
  const url = SKINS[key]?.[skinIndex] ?? null;
  return url ? (skinTexByUrl.get(url) ?? null) : null;
}

/** Ensure the alternate atlas for (key, skinIndex) is loaded. Returns a promise
 *  that resolves once it is cached (so the caller can re-read `skinTexture` and
 *  re-apply), or null when there is nothing to wait for — the skin has no atlas
 *  (embedded default) or it is already loaded. Hardens live skin swaps against a
 *  not-yet-loaded atlas (otherwise the body shows the default until a relog). */
export function ensureSkinTexture(key: string, skinIndex: number): Promise<void> | null {
  // applySkinMaterials consumes BOTH the base atlas and (when the skin has one)
  // the emissive atlas — warm whichever of the two is missing so a glow skin
  // doesn't re-apply with a not-yet-loaded emissive map.
  const baseUrl = SKINS[key]?.[skinIndex] ?? null;
  const emisUrl = SKIN_EMISSIVE[key]?.[skinIndex] ?? null;
  const pending: Promise<void>[] = [];
  if (baseUrl && !skinTexByUrl.has(baseUrl)) pending.push(loadSkinTexInto(baseUrl, skinTexByUrl));
  if (emisUrl && !skinEmisTexByUrl.has(emisUrl))
    pending.push(loadSkinTexInto(emisUrl, skinEmisTexByUrl));
  if (pending.length === 0) return null;
  return Promise.all(pending).then(() => undefined);
}

/** A body atlas by URL (a WOC manifest's under-armor swap), or null until the
 *  KTX2 is resident; the same cache the skin atlases live in. */
export function atlasTextureByUrl(url: string): THREE.Texture | null {
  return skinTexByUrl.get(url) ?? null;
}

/** Ensure a body atlas named by URL is loaded (null = already resident). `priority`:
 *  `background` for a fetch ahead of need (the crowd prefetch), which a body's own ask for
 *  the same atlas then promotes. */
export function ensureAtlasByUrl(url: string, priority?: LoadPriority): Promise<void> | null {
  return skinTexByUrl.has(url) ? null : loadSkinTexInto(url, skinTexByUrl, priority);
}

/** The crowd prefetch's atlas loader: background work whose failure nobody hears (the
 *  wearer's own ask fetches the atlas again). */
function prefetchUnderArmorAtlas(url: string): void {
  void ensureAtlasByUrl(url, 'background')?.catch(() => undefined);
}

/** The crowd prefetch's race body loader: background work whose failure nobody hears (a
 *  body of that race asks for the file again, as a demand). */
function prefetchRaceBody(url: string): void {
  void prepareCharacterUrl(url, 'background').catch(() => undefined);
}

/** World entry's head start on the default race's bodies (woc_crowd_prefetch.ts
 *  startWocEntryRaceBodies): asked for as background work, never waited for. Called twice:
 *  when Play opens the deferred lane (the fetch sets out), and again under the curtain once
 *  the renderer and its work queue exist (woc_entry_prepare.ts), where a body that landed
 *  in between has its prepare queued. No queue was behind the store when it landed, so
 *  without this the first body built on it would pay the prepare inside its own build. */
export function prefetchWocEntryRaceBodies(): number {
  return startWocEntryRaceBodies((url) => {
    if (characterAssetResident(url)) queueRaceBodyPrepare(url);
    else prefetchRaceBody(url);
  });
}

/** Whether any race body's prepare is waiting in the work queue: world entry gives the ones
 *  it queued a bounded moment to run (woc_entry_prepare.ts settleWocEntryRaceBodies). */
export function wocRaceBodyPreparesPending(): boolean {
  return raceBodyPrepares.size > 0;
}

/** Resolved emissive (glow) map for a visual key + skin index, or null when the
 *  skin has no glow (most do) / it isn't loaded / low tier. */
export function skinEmissiveTexture(key: string, skinIndex: number): THREE.Texture | null {
  const url = SKIN_EMISSIVE[key]?.[skinIndex] ?? null;
  return url ? (skinEmisTexByUrl.get(url) ?? null) : null;
}

// Lazy fetch for cosmetic-only bodies (the Combat Mech) — the GLB plus every
// chroma + emissive map. Memoized: opening the preview repeatedly is free. Kept
// out of the boot sweep so the ~4 MB asset set never delays every client's load.
let mechAssetsPromise: Promise<void> | null = null;
export function preloadMechAssets(): Promise<void> {
  if (mechAssetsPromise) return mechAssetsPromise;
  const def = VISUALS.player_mech;
  if (!def) return Promise.resolve();
  const jobs: Promise<unknown>[] = [
    loadGltf(def.url).then((g) => {
      gltfByUrl.set(def.url, g);
    }),
  ];
  // Clip donors too (the bow draw): prepareVisual resolves every animUrls entry
  // and THROWS on one that is not resident. The mech's donor happens to be the
  // hunter's as well, so the eager sweep covers it today, but a lazyPreload def
  // must not depend on another def staying eager to load its own clips.
  for (const url of def.animUrls ?? []) {
    jobs.push(
      loadGltf(url).then((g) => {
        gltfByUrl.set(assetUrl(url), g);
      }),
    );
  }
  for (const url of SKINS.player_mech ?? []) if (url) jobs.push(loadSkinTexInto(url, skinTexByUrl));
  if (GFX.standardMaterials) {
    for (const url of SKIN_EMISSIVE.player_mech ?? [])
      if (url) jobs.push(loadSkinTexInto(url, skinEmisTexByUrl));
  }
  mechAssetsPromise = Promise.all(jobs).then(() => undefined);
  return mechAssetsPromise;
}

// Lazy fetch for the Training Dummy (models/creatures/training_dummy.glb):
// it appears in exactly one hub (zone3.ts, count: 1), so like the mech it is
// kept out of the eager boot sweep. Unlike the mech, nothing previously
// triggered this load: Renderer.createView called resolvedGltf() directly
// and threw "character asset not preloaded" every frame once a dummy became
// a view candidate, permanently stalling Renderer.sync() (the screen froze
// while the sim tick and audio, on a separate per-frame path, kept running).
// Mirrors preloadMechAssets/mechAssetsReady: memoized, no skin/emissive maps
// needed since the dummy has no cosmetic variants.
let trainingDummyAssetsPromise: Promise<void> | null = null;
export function preloadTrainingDummyAssets(): Promise<void> {
  if (trainingDummyAssetsPromise) return trainingDummyAssetsPromise;
  const def = VISUALS.mob_training_dummy;
  if (!def) return Promise.resolve();
  trainingDummyAssetsPromise = loadGltf(def.url)
    .then((g) => {
      gltfByUrl.set(def.url, g);
    })
    .then(() => undefined);
  return trainingDummyAssetsPromise;
}

export function trainingDummyAssetsReady(): boolean {
  const def = VISUALS.mob_training_dummy;
  return !!def && gltfByUrl.has(assetUrl(def.url));
}

export function mechAssetsReady(): boolean {
  const def = VISUALS.player_mech;
  if (!def || !gltfByUrl.has(assetUrl(def.url))) return false;
  // Clip donors gate readiness too: prepareVisual resolves them, so reporting
  // ready without them turns the first mech build into a throw.
  if (!(def.animUrls ?? []).every((url) => gltfByUrl.has(assetUrl(url)))) return false;
  const skinsReady = (SKINS.player_mech ?? []).every((url) => !url || skinTexByUrl.has(url));
  if (!GFX.standardMaterials) return skinsReady;
  return (
    skinsReady &&
    (SKIN_EMISSIVE.player_mech ?? []).every((url) => !url || skinEmisTexByUrl.has(url))
  );
}

// Lazy fetch for rideable mount GLBs (the mech pattern, per visual key): a
// mount loads on the first sight of a rider, so eight mount models never
// weigh on every client's boot. Memoized per key; mounts have no skin or
// emissive atlases, so the GLB is the whole job. A rejection is evicted from
// the map (not memoized): a stalled or dropped connection must not pin every
// later sighting of that mount, including a real player's, to the same
// failure for the rest of the session.
const mountAssetPromises = new Map<string, Promise<void>>();
export function preloadMountAssets(visualKey: string): Promise<void> {
  const existing = mountAssetPromises.get(visualKey);
  if (existing) return existing;
  const def = VISUALS[visualKey];
  if (!def) return Promise.resolve();
  const job = loadGltf(def.url)
    .then((g) => {
      gltfByUrl.set(def.url, g);
    })
    .catch((err) => {
      mountAssetPromises.delete(visualKey);
      throw err;
    });
  mountAssetPromises.set(visualKey, job);
  return job;
}

export function mountAssetsReady(visualKey: string): boolean {
  const def = VISUALS[visualKey];
  return !!def && gltfByUrl.has(assetUrl(def.url));
}

/** Dev-channel residency accounting sources (see assets/residency_budget.ts). */
export function characterResidencySources(): { parsedScenes: THREE.Object3D[] } {
  return {
    parsedScenes: [...[...gltfByUrl.values()].map((g) => g.scene), ...wocArmorResidentScenes()],
  };
}

/** Whether a body can be built from a race's own body file now (woc_race_core.ts
 *  wocRaceBodyUrl): the file is resident, and was not found unfit for its rig (a body
 *  standing in for such a file is never rebuilt for it). */
export function wocRaceBodyResident(race: WocRace, fit: WocFit): boolean {
  return wocRaceBodyReady(wocRaceBodyUrl(race, fit));
}

/** Where a race's own body file stands: `resident` (and fit for its rig), `unusable` (it
 *  landed and is no body of its rig: the shared base draws for good), `failed` (its last
 *  fetch failed: the shared base stands in, and the next body that wants it asks again) or
 *  `pending`. Anything but `pending` is settled: nobody waits on it any longer. */
export type WocRaceBodyState = 'resident' | 'unusable' | 'failed' | 'pending';

export function wocRaceBodyState(race: WocRace, fit: WocFit): WocRaceBodyState {
  const url = wocRaceBodyUrl(race, fit);
  if (characterAssetResident(url)) return unusableRaceBodies.has(url) ? 'unusable' : 'resident';
  return failedRaceBodies.has(url) ? 'failed' : 'pending';
}

/** Whether a body can be built on a race body file (`url`, woc_race_core.ts wocRaceBodyUrl)
 *  now: the file is resident and fit, and its once-per-file prepare is not still waiting in
 *  the work queue (queueRaceBodyPrepare: until that unit has run the file is nobody's to
 *  build on, so no build pays the prepare on a live frame). By url, so a body that asks
 *  every frame builds no string to ask with. */
export function wocRaceBodyReady(url: string): boolean {
  return characterAssetResident(url) && !unusableRaceBodies.has(url) && !raceBodyPrepares.has(url);
}

/** Ask for a race's own body file as a demand. Returns whether a body can be built on it
 *  already (wocRaceBodyReady). */
export function ensureWocRaceBody(race: WocRace, fit: WocFit): boolean {
  const url = wocRaceBodyUrl(race, fit);
  if (characterAssetResident(url)) return wocRaceBodyReady(url);
  ensureCharacterUrl(url);
  return false;
}

/** Prepare a resident race body file (once per file: optimizedScene rebakes it into the
 *  fit's bind space, lays its skin out and takes its tucked shape off the morph path), so a
 *  file that does not fit its rig is found out before anything is cloned from it. False
 *  for such a file, which is then never used: the shared body draws. */
function prepareRaceBody(url: string): boolean {
  if (unusableRaceBodies.has(url)) return false;
  try {
    optimizedScene(url);
    return true;
  } catch (err) {
    unusableRaceBodies.add(url);
    logAssetMissOnce(
      `woc-race-body:${url}`,
      `race body unusable, drawing the shared body (${url}):`,
      err,
    );
    return false;
  }
}

/** Race body files whose prepare is waiting in the renderer's work queue. */
const raceBodyPrepares = new Set<string>();

/** The work-queue label kind of a race body's prepare (gpu_prep_budget_core.ts
 *  gpuPrepKindOfLabel learns a cost per kind); the race and fit follow it. */
export const WOC_RACE_BODY_PREPARE_LABEL = 'woc-race-body-prepare';

/**
 * A race body file just landed: prepare it as ONE unit of the renderer's work queue, the way
 * an armor pack is (woc_armor_packs.ts), so the bodies waiting on it are rebuilt on a file
 * already prepared and none of them pays the prepare inside its own build on a live frame
 * (wocRaceBodyReady holds them until the unit has run). With no queue (a launcher preview,
 * before any world view) or no rig of its fit resident yet, nothing is queued: the first
 * body built on the file prepares it, as a direct build always has.
 */
function queueRaceBodyPrepare(url: string): void {
  const body = parseWocRaceBodyUrl(url);
  const queue = wocCharacterWorkQueue();
  if (!body || !queue || !characterAssetResident(wocBaseUrl(body.fit))) return;
  if (raceBodyPrepares.has(url) || optimizedSceneCache.has(url)) return;
  if (unusableRaceBodies.has(url)) return;
  raceBodyPrepares.add(url);
  const settled = (): void => {
    raceBodyPrepares.delete(url);
    // the hosts that heard the file land looked and found it not ready: tell them again
    notifyCharacterAssetReady(url);
  };
  queue
    .run(
      () => {
        // freed, or prepared by a direct build, while the unit waited
        if (!characterAssetResident(url) || optimizedSceneCache.has(url)) return;
        const started = performance.now();
        prepareRaceBody(url);
        recordBuildSpan('view:woc-race-body-prepare', performance.now() - started, started);
      },
      GPU_WORK_PRIORITY.VISIBLE_PREWARM,
      `${WOC_RACE_BODY_PREPARE_LABEL}:${body.race}:${body.fit}`,
    )
    // (refused: the queue was shut down under it; the next body built prepares the file)
    .then(settled, settled);
}

/**
 * The file a WOC body is built from: its race's own body once that file is resident (the
 * race is the option's, else the born look's, else a human's), else the def's shared base
 * with no race, which stands in while the race's own is fetched (and for good when the
 * race's file turns out not to fit the rig). `fetchStreamed: false` (a measuring build)
 * only asks.
 */
function wocBodyFile(
  def: VisualDef,
  fit: WocFit,
  opts: AssembleOptions | undefined,
): { url: string; race: WocRace | null } {
  if (opts?.wocSharedBody) return { url: def.url, race: null };
  const race = opts?.wocRace ?? wocRaceOf(opts?.wocHead);
  const url = wocRaceBodyUrl(race, fit);
  if (characterAssetResident(url)) {
    // its prepare is waiting in the work queue: the shared body stands in a little longer
    if (raceBodyPrepares.has(url)) return { url: def.url, race: null };
    // (prepared here when nothing queued it: a build with no world renderer behind it)
    return prepareRaceBody(url) ? { url, race } : { url: def.url, race: null };
  }
  if (opts?.fetchStreamed !== false) ensureCharacterUrl(url);
  return { url: def.url, race: null };
}

/** Race body files that turned out to be no body of their rig: never asked of again. */
const unusableRaceBodies = new Set<string>();

/** Race body files whose last fetch failed. A body is then built on the shared base without
 *  waiting (visualAssetsResident), and its build asks for the file once more; it leaves the
 *  set the moment it lands. */
const failedRaceBodies = new Set<string>();

function resolvedGltf(url: string): LoadedGltf {
  const resolvedUrl = assetUrl(url);
  const g = gltfByUrl.get(resolvedUrl);
  if (!g) {
    // A streamed body whose stream fetch failed re-arms here: the fail-soft
    // visual build catches the throw, the retry gate re-attempts, and each
    // attempt re-kicks the fetch (the mount lazy-load pattern; loadGltf
    // evicts rejected promises so the re-call really re-fetches). A
    // non-streamed miss stays a loud preload-set bug: no masking fetch.
    if (streamedUrlSet.has(url) || lazyOnDemandUrls.has(url)) ensureCharacterUrl(url);
    throw new Error(`character asset not preloaded: ${resolvedUrl}`);
  }
  return g;
}

// ---------------------------------------------------------------------------
// Per-url source optimization: KayKit characters ship several skinned body parts
// sharing one skeleton and one material — merge them into a single SkinnedMesh
// once per asset so every instance costs ~1 body draw instead of ~9 (and one
// Skeleton / bone texture instead of ~9). See rig_merge.ts for why the parts'
// per-primitive bind data has to be rebaked first.
// ---------------------------------------------------------------------------

const optimizedSceneCache = new Map<string, THREE.Object3D>();

function optimizedScene(url: string): THREE.Object3D {
  const hit = optimizedSceneCache.get(url);
  if (hit) return hit;
  const source = resolvedGltf(url);
  // A race's own body is no def's url: it rides the rig, the clips and the manifest of its
  // fit's shared base, and is optimized exactly as that base is (the merge reads which
  // nodes the clips move; with none it would treat the whole rig as still).
  const raceBody = parseWocRaceBodyUrl(url);
  const ownerUrl = raceBody ? wocBaseUrl(raceBody.fit) : url;
  const clips = [...source.animations];
  for (const def of Object.values(VISUALS)) {
    if (def.url !== ownerUrl) continue;
    for (const animationUrl of def.animUrls ?? []) {
      const animationSource = gltfByUrl.get(assetUrl(animationUrl));
      if (animationSource) clips.push(...animationSource.animations);
    }
  }
  const root = cloneSkinned(source.scene);
  // a race body is rebaked into its fit's rig bind space first, so everything below (and
  // every armor set bound beside it later) meets the fit's own skeleton data
  if (raceBody) {
    const rig = wocRigBindOf(optimizedScene(ownerUrl));
    if (!rig || !bindWocRaceBodyToRig(root, rig)) {
      throw new Error(`race body does not fit its rig: ${url}`);
    }
    // ...and its skin and its clothes go on one material, so the merge below makes one
    // draw of the body (woc_race_body.ts)
    prepareWocRaceBodySurfaces(root);
  }
  // A WOC body merges by material WITHIN a manifest part only: the female
  // pack's boots and gauntlets share one leather material, and a merge across
  // them would weld two independently toggleable slots into one draw.
  const woc = Object.values(VISUALS).find(
    (d) => d.url === ownerUrl && d.wocCharacter,
  )?.wocCharacter;
  mergeSkinnedParts(
    root,
    animatedNodeNames(clips),
    woc ? { partitionKey: (mesh) => wocMergePartition(woc, mesh.name) } : undefined,
  );
  // After the merge, so only what the merge could not fold is rebaked, and
  // before the palette pass, which reads the (now single) skeleton. A WOC base
  // keeps its whole palette: streamed armor binds to bones the body never
  // fetches (woc_armor_bind.ts).
  shareRigSkeleton(root);
  optimizeSkinGpuLayout(root, { keepPalette: woc !== undefined });
  primeSkinnedSortSpheres(root);
  // a race body's place on the base body (what its armor is fitted by, woc_race_armor_fit.ts)
  // is read first; then its shapes come off the morph path, once, on the root every
  // character of that body is cloned from (woc_race_conform.ts)
  if (raceBody) {
    prepareWocRaceArmorFit(root, raceBody.race, raceBody.fit);
    prepareWocRaceConform(root);
  }
  optimizedSceneCache.set(url, root);
  return root;
}

// ---------------------------------------------------------------------------
// Clone assembly: accessory visibility + weapon attachments
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Modular composition
//
// The modular GLB carries EVERY part (both genders, every hair/brow, every
// armour slot piece) on one shared Rig_Medium. A composed body is the parsed
// scene pruned to the picked nodes and then run through the same
// mergeSkinnedParts pass as a class rig, so a fully-kitted character still
// costs one draw per MATERIAL (skin / hair / eye / plate), not one per part.
// The pruned+merged result is cached per part set, because most players share a
// handful of loadouts; only the recolour below is per character, and that is a
// material swap over shared geometry.
// ---------------------------------------------------------------------------

/** One cached composed part set: the merged root every character with this set
 *  is cloned from, a live-clone count, and the far-LOD bake taken off it. */
interface ModularVariant {
  root: THREE.Object3D;
  /** The GLB this was pruned from: needed at eviction to tell the geometry
   *  this variant MINTED from the geometry it merely points at. */
  url: string;
  /** Live composed clones still drawn from this root's geometry. */
  refs: number;
  /** Baked idle-pose far LOD for this part set, minted on first far-band
   *  entry. Shares the entry's lifetime (see evictModularVariants). */
  far: ModularFarBake | null;
  /** When a character was last composed from this part set or stopped being
   *  drawn from it (`variantSeenSeq`): the recency the iOS idle bound evicts
   *  by, least recently seen first (composed_variant_residency_core.ts). */
  seenAt: number;
}

// BOUNDED AND REFCOUNTED, and it used to be neither.
//
// The cache is keyed by PART SET, and the original reasoning ("creation only
// walks a few dozen") held while a single character composed: the local player.
// Now every peer composes, so what mints entries is no longer one player at a
// turntable but the population of a zone (a distinct set per distinct look),
// and it grows for as long as the session lasts as players come and go. At
// ~6.7k merged vertices a set, an evening in a capital would run to hundreds of
// megabytes of geometry nothing on screen is using.
//
// Eviction has to be refcounted rather than plain-LRU because SkeletonUtils
// clones SHARE geometry with the root they came from, so disposing a root that
// a live character is still drawn from would blank that character. Every clone
// is therefore retained in assembleModular and released in
// CharacterVisual.dispose, and only entries with NO live clone are eligible.
// When every entry is live the cache is allowed past the cap rather than
// breaking a body on screen: the bound is on garbage, not on the crowd.
//
// WHICH idle entries go, and how many may stay, is composed_variant_residency_
// core.ts: the total cap on every profile, plus an idle bound on the iOS memory
// profile, where the looks a session walked past are what the WebContent
// process runs out of.
const modularVariantCache = new Map<string, ModularVariant>();
/** Dev-only tripwire on live (unevictable) variants: the one growth the cap
 *  cannot bound, and the signal that a release site was missed. */
const MODULAR_VARIANT_WARN_AT = 128;
/** The recency clock of the cache: a sequence, not a time, stamped whenever a
 *  part set is composed from or goes idle. */
let variantSeenSeq = 0;

/** The cache key for a composed part set: the GLB plus the picked node names. */
function modularVariantKey(url: string, names: readonly string[]): string {
  return `${url}|${names.join(',')}`;
}

/** Every BufferGeometry the parsed GLB owns, memoized against the PARSED SCENE.
 *
 *  This is the set a variant must NOT dispose. A variant root is a
 *  SkeletonUtils clone, which SHARES geometry with its source, and
 *  the merge and the shared-skeleton rebind only mint new geometry for what
 *  they can prove safe: a bucket of one never merges, and the canonical part of
 *  the rebind (the head) is never rebaked. Every such mesh is still pointing at
 *  the parsed scene's buffers, which every other variant and every future
 *  compose also point at, and nothing re-creates them. Disposing one would be
 *  the recolorCache bug in a worse place.
 *
 *  Keyed by scene OBJECT, not by url, and that is the whole point of the
 *  WeakMap: a url-keyed memo is a promise that a url always parses to the same
 *  buffers, which nothing enforces. Re-parse a character GLB (a hot reload, an
 *  asset-cache eviction, any future re-fetch) and a variant built from the new
 *  scene would be diffed against the OLD scene's set, so every one of its
 *  unmerged parts reads as "minted here" and eviction frees the live parse's
 *  buffers: exactly the bug this predicate exists to close, re-opened by a stale
 *  key. Against the scene object the question cannot be asked of the wrong
 *  parse, and a dropped parse takes its entry with it. */
const sourceGeometryCache = new WeakMap<THREE.Object3D, Set<THREE.BufferGeometry>>();

/**
 * The geometries an evicted variant is allowed to free: the ones it MINTED,
 * never the ones it merely points at.
 *
 * Exported for the test rather than for a caller: this predicate is the whole
 * safety of eviction, and getting it wrong is silent (a body keeps rendering
 * until the renderer next needs the buffer). `shared` is the parsed GLB's own
 * geometry set: see sourceGeometries for why so much of a variant is still in
 * it.
 */
export function variantOwnedGeometries(
  root: THREE.Object3D,
  shared: ReadonlySet<THREE.BufferGeometry>,
): THREE.BufferGeometry[] {
  const owned: THREE.BufferGeometry[] = [];
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry && !shared.has(mesh.geometry)) owned.push(mesh.geometry);
  });
  return owned;
}

// Exported for the test rather than for a caller (test seam, no behavior change):
// evictModularVariants diffs against this set to know what a variant may free.
export function sourceGeometries(url: string): Set<THREE.BufferGeometry> {
  const scene = resolvedGltf(url).scene;
  const hit = sourceGeometryCache.get(scene);
  if (hit) return hit;
  const owned = new Set<THREE.BufferGeometry>();
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry) owned.add(mesh.geometry);
  });
  sourceGeometryCache.set(scene, owned);
  return owned;
}

/** Drop the idle variants the profile's bounds say to drop
 *  (composedVariantEvictions): past the total cap in cache order (Map
 *  iteration is insertion order and every hit re-inserts, so the head is the
 *  least recently composed), and on the iOS profile past the idle bound, least
 *  recently seen first. The bounds are read off the live GFX profile. */
function evictModularVariants(): void {
  const bounds = composedVariantBounds(GFX);
  for (const key of composedVariantEvictions(modularVariantCache, bounds)) {
    const entry = modularVariantCache.get(key);
    // The core never names an entry with a live clone; this is the line before
    // a dispose that would blank a body on screen, so it checks, not trusts.
    if (!entry || entry.refs > 0) continue;
    modularVariantCache.delete(key);
    // Now provably unreferenced, so the buffers this variant MINTED can go
    // back: dropping the map entry alone would leak them (three.js frees a
    // geometry on dispose(), not on GC). Only the minted ones: see
    // sourceGeometries for what the unmerged parts are still pointing at.
    for (const geo of variantOwnedGeometries(entry.root, sourceGeometries(entry.url))) {
      geo.dispose();
    }
    // The far bake is always minted here (bakeStaticPose builds it), so it is
    // unconditionally ours to free.
    entry.far?.geo.dispose();
  }
  if (import.meta.env?.DEV && modularVariantCache.size >= MODULAR_VARIANT_WARN_AT) {
    console.warn(
      `[modular] ${modularVariantCache.size} composed variants live at once (cap ${bounds.maxTotal}); every one is still on screen`,
    );
  }
}

/** Note that a composed clone is no longer drawn, freeing its part set to be
 *  evicted. Called from CharacterVisual.dispose; safe on any root (a
 *  non-composed one carries no key). */
export function releaseModularVariant(root: THREE.Object3D): void {
  const key = root.userData.modularVariantKey as string | undefined;
  if (!key) return;
  root.userData.modularVariantKey = undefined;
  const entry = modularVariantCache.get(key);
  if (!entry || entry.refs === 0) return;
  entry.refs--;
  // Sweeping only on a miss leaves a cache that went over the cap while every
  // entry was live sitting there forever if it then only ever hits. Going idle
  // is the other moment eviction can make progress, so take it. Going idle is
  // also the last time anyone SAW this look, the recency the idle bound keeps:
  // stamped first, so this sweep treats it as the newest idle entry.
  if (entry.refs === 0) {
    entry.seenAt = ++variantSeenSeq;
    evictModularVariants();
  }
}

/** Composed-body cache occupancy, for the crowd-perf probe on `window.__game`:
 *  how many part sets are cached, how many of those a live character is still
 *  drawn from (and so cannot be evicted), and how many recoloured materials are
 *  warm. Read beside `renderer.webgl.info` when checking a throng. */
export function modularCacheStats(): { variants: number; live: number; recolors: number } {
  let live = 0;
  for (const entry of modularVariantCache.values()) if (entry.refs > 0) live++;
  return { variants: modularVariantCache.size, live, recolors: recolorCache.size };
}

function modularVariant(url: string, names: readonly string[]): ModularVariant {
  const key = modularVariantKey(url, names);
  const hit = modularVariantCache.get(key);
  if (hit) {
    // re-insert so the eviction sweep above reads insertion order as recency
    modularVariantCache.delete(key);
    modularVariantCache.set(key, hit);
    hit.seenAt = ++variantSeenSeq;
    return hit;
  }
  // The miss is the whole compose (clone of the part library, prune, merge,
  // rebind): its own ledger kind, so what a look costs when it is seen for the
  // first time, or again after an eviction, reads apart from the map hits the
  // `view-part:assemble:variant` span also counts. For a live candidate it
  // usually runs BEFORE the view build (the look-pieces head lookup), so
  // `view:composed` alone never showed it.
  const composeStarted = performance.now();
  const root = cloneSkinned(resolvedGltf(url).scene);
  const keep = new Set(names);
  const drop: THREE.Object3D[] = [];
  root.traverse((o) => {
    if (!(o as THREE.SkinnedMesh).isSkinnedMesh) return;
    if (keep.has(o.name)) return;
    // A part with more than one MATERIAL exports as a multi-primitive glTF mesh,
    // and GLTFLoader expands that into a GROUP named after the node holding one
    // SkinnedMesh per primitive, each named after the mesh datablock, not the
    // node. The mouth is the only such part (skin for the lips, dark for the
    // mouth line and cavity, white for the teeth), and matching on the mesh's
    // own name alone dropped every one of them: the parts list asks for
    // `M_Mouth_neutral` and the meshes are called `M_Mouth_neutral011`.
    if (o.parent && keep.has(o.parent.name)) return;
    drop.push(o);
  });
  for (const o of drop) o.removeFromParent();
  // the Group an unpicked multi-primitive part arrived in is now empty
  const empty: THREE.Object3D[] = [];
  root.traverse((o) => {
    if (o !== root && o.type === 'Group' && o.children.length === 0) empty.push(o);
  });
  for (const o of empty) o.removeFromParent();
  // Merged by material, and never across a node-name fact a later pass reads
  // (the lipstick, jewel and band rules): a merged mesh has one name of its
  // own, and the head is its own partition so it never merges at all.
  mergeSkinnedParts(root, undefined, {
    partitionKey: (mesh) => modularMergePartition(mesh.name),
  });
  // One Skeleton and one bone texture for the whole composed body. The HEAD is
  // the canonical part on purpose: its geometry is the identity the decal cuts
  // are cached against (see modularHeadFor), so it is the one buffer a rebake
  // must leave alone.
  shareRigSkeleton(root, { preferCanonical: isComposedHead });
  primeSkinnedSortSpheres(root);
  // The clock stops here, before the sweep: the kind prices composing a look,
  // not freeing the ones the sweep evicts to make room.
  recordBuildSpan('view-part:variant-compose', performance.now() - composeStarted, composeStarted);
  // Sweep BEFORE inserting, never after. The new entry is born at refs 0 and
  // the caller only retains it once this returns, so a sweep run after the
  // insert reaches the newest entry last, finds it unreferenced, and disposes
  // the very root it is about to hand back: the caller then clones a disposed
  // root, the far bake writes to an orphaned entry forever, and the release
  // finds nothing. Trimming first cannot see it at all.
  evictModularVariants();
  const entry: ModularVariant = { root, url, refs: 0, far: null, seenAt: ++variantSeenSeq };
  modularVariantCache.set(key, entry);
  return entry;
}

// Bounded, because a colour WHEEL is a continuous input: dragging it emits a
// new hex every pointermove, and each distinct hex would otherwise strand a
// material here forever. (Its downstream twin in tintedMaterial's cache, keyed
// off this material's uuid, becomes a dead-source entry when the LRU evicts
// here; the tinted cache reclaims those through its own idle bound, see
// tinted_material_cache_core.ts.) An LRU keeps a drag's worth of shades warm,
// and re-picking a recent colour is still free.
//
// SIZED FOR A CROWD, NOT FOR ONE COLOUR PICKER. 48 was a drag's worth of shades
// for the single character being authored. Now every peer composes, and the
// keys are (source material x colour) across everyone in view: skin, skin
// detail, hair, stubble, eye, lash, lipstick and an outfit dye per person. A
// populated zone blows past 48 immediately, and each eviction means the next
// character with that colour rebuilds a material that was already made.
const RECOLOR_CACHE_MAX = 512;
const recolorCache = new Map<string, THREE.Material>();

function armorDyed(src: THREE.Material, dye: ArmorDyeSpec): THREE.Material {
  const mat = src.clone() as THREE.MeshStandardMaterial;
  attachArmorDye(mat, dye);
  return mat;
}

/** Per-character skin/hair colour. Applied BEFORE applyMaterials so the clone
 *  it snapshots as "source" already carries the tint (and so the low-graphics
 *  Lambert path inherits it too). Any other material passes straight through. */
function recolored(
  src: THREE.Material,
  look: ModularLook,
  onMouth = false,
  onJewel = false,
  onBand = false,
): THREE.Material {
  // JEWELLERY MATERIAL. The piercing sets ride the knight atlas by default,
  // which is what gives a set its authored per-piece metals; when the player
  // names a material instead, the whole set becomes that one substance (what
  // the Fit Studio bakes when a designer names a preset). Caught here rather
  // than by material name because the material IS the shared atlas, the E2
  // node name is the only thing that distinguishes an earring from a pauldron.
  //
  // A hair band is on the same path but answers to bandMaterialSpec, which
  // does not check the earring SLOT: the band is worn with the hair, so it
  // takes the picked metal even on a character wearing no piercings.
  const jewel = onJewel
    ? onBand
      ? bandMaterialSpec(look.app)
      : earringMaterialSpec(look.app)
    : null;
  if (jewel) {
    const jkey = `jewel|${jewel.color}|${jewel.metalness}|${jewel.roughness}`;
    const hit = recolorCache.get(jkey);
    if (hit) {
      recolorCache.delete(jkey);
      recolorCache.set(jkey, hit);
      return hit;
    }
    const jm = src.clone() as THREE.MeshStandardMaterial;
    jm.name = `mod_jewel_${jewel.color.toString(16)}`;
    if ('color' in jm) jm.color.setHex(jewel.color);
    // the atlas swatch would otherwise multiply the picked colour
    if ('map' in jm) jm.map = null;
    if ('metalness' in jm) jm.metalness = jewel.metalness;
    if ('roughness' in jm) jm.roughness = jewel.roughness;
    // metalness/roughness are standard-tier only: the low tier rebuilds
    // materials as Lambert (see tintedMaterial), which has neither. The
    // COLOUR survives there, so the pick still reads.
    recolorCache.set(jkey, jm);
    return jm;
  }
  // LIPSTICK. The mouth part carries the lip body on `mod_skin` (so a bare mouth
  // matches the face) and the mouth line on `mod_mouth`. Painting the first of
  // those is the whole feature, the shape is already a pair of lips, so there
  // is nothing to mask and nothing to add. It has to be caught HERE rather than
  // by a decal because the part stands proud of the head: paint on the head at
  // the lip band renders behind the lips.
  const lip =
    onMouth && src.name === MAT_SKIN
      ? lipColor(makeupSelection(look.app, look.worn).lipstick)
      : null;
  const hex =
    lip !== null
      ? lip
      : src.name === MAT_SKIN || src.name === MAT_SKIN_DETAIL
        ? skinColor(look.app)
        : src.name === MAT_HAIR || src.name === MAT_STUBBLE
          ? hairColor(look.app)
          : src.name === MAT_EYE
            ? eyeColor(look.app)
            : src.name === MAT_LASH
              ? lashColor(look.app)
              : null;
  // Armour rides the same clone-cache but dyes in the SHADER rather than via
  // material.color: a multiply tint over a coloured atlas can only darken,
  // while the dye rotates the set's cloth band to the picked colorway.
  const dye = hex === null ? outfitDye(src.name, look.app.outfit) : null;
  if (hex === null && dye === null) return src;
  const key = hex !== null ? `${src.uuid}|${hex}` : `${src.uuid}|outfit:${look.app.outfit}`;
  const cached = recolorCache.get(key);
  if (cached) {
    // refresh recency
    recolorCache.delete(key);
    recolorCache.set(key, cached);
    return cached;
  }
  const mat =
    dye !== null
      ? (armorDyed(src, dye) as THREE.MeshStandardMaterial)
      : (src.clone() as THREE.MeshStandardMaterial);
  if (hex !== null) mat.color.setHex(hex);
  // Low tier rebuilds every rig material as flat Lambert from scratch
  // (buildTintedClone's non-standard branch), which drops onBeforeCompile and
  // so the shader dye entirely: picking any outfit colorway would otherwise be
  // a silent no-op on low graphics. Stash a flat, multiply-safe approximation
  // as inert metadata so that branch can stand in for the dye instead of
  // showing nothing; this material's own .color stays untouched so the
  // standard-tier shader path (and this cache entry across a live tier
  // switch) are unaffected.
  if (dye !== null) {
    const dyeSet = armorMaterialSet(src.name);
    if (dyeSet) mat.userData.armorDyeFallbackHex = outfitDyeFallbackHex(dyeSet, look.app.outfit);
  }
  // HAIR IS DOUBLE-SIDED. The sculpts ship as the designer anchored them
  // (hairimp.FAITHFUL_SCULPT), and a sculpt is a one-sided open shell: seen
  // from inside, through the gaps between strands, up under a fringe, along
  // the hollow of a ponytail, a single-sided face is simply not drawn and
  // reads as a hole in the hair. The Fit Studio previews these sculpts
  // DoubleSide for the same reason, so this is also what makes the game match
  // the tool. It replaces the build-time inner wall (close_shell), which cost
  // geometry and arrived shredded on hanging styles.
  // `side` survives the low tier: tintedMaterial's Lambert rebuild copies it.
  if (src.name === MAT_HAIR) mat.side = THREE.DoubleSide;
  recolorCache.set(key, mat);
  while (recolorCache.size > RECOLOR_CACHE_MAX) {
    const oldestKey = recolorCache.keys().next().value as string | undefined;
    if (oldestKey === undefined) break;
    recolorCache.delete(oldestKey);
    // NOT disposed, and the old dispose() here was a live-object bug the moment
    // peers started composing. assembleModular assigns these instances straight
    // onto the clone's meshes, so a cached material is SHARED by every character
    // wearing that colour: evicting one while ten peers are drawn with it
    // dropped the renderer's state for a material still in the scene, and it had
    // to be re-initialized on the next frame.
    //
    // Dropping the reference alone is the whole job here, and it leaks nothing
    // worth naming: these are colour-only clones that own no GPU buffer of their
    // own (their textures belong to the source material, and to stubble.ts for
    // the decal map), and the dye variant pins customProgramCacheKey to one
    // string, so every dyed material in the game shares a single compiled
    // program however many colourways are live. What is reclaimed on eviction is
    // the JS object, once nothing on screen points at it.
  }
  return mat;
}

/** The composed head, by node name and without knowing the look's gender.
 *
 *  It is the canonical bind space of a composed rig (`shareRigSkeleton`) for
 *  one reason: the canonical part is the one whose geometry is NOT rebaked,
 *  and the head's buffer is identity elsewhere (the stubble and makeup decal
 *  cuts are cached per head-geometry uuid, and `modularHeadFor` promises that
 *  buffer is the parsed asset's own, shared by every variant of the GLB). */
function isComposedHead(mesh: THREE.Object3D): boolean {
  return modularNameFacts(mesh.name).head;
}

/** The head a look's decals ride, inside a composed clone (or null when the
 *  part set has no such node). */
function headOf(root: THREE.Object3D, look: ModularLook): THREE.SkinnedMesh | null {
  const name = headNodeName(look.app.gender);
  let head: THREE.SkinnedMesh | null = null;
  root.traverse((o) => {
    if (!head && (o as THREE.SkinnedMesh).isSkinnedMesh && o.name === name) {
      head = o as THREE.SkinnedMesh;
    }
  });
  return head;
}

/**
 * Add the stubble/buzz decal, if the look wears one.
 *
 * It is added to the CLONE rather than to the cached variant because it adds no
 * part name: buzz and bald pick the same nodes and so share one cached variant,
 * and the decal is the only thing that tells them apart. It has to go on before
 * the recolour sweep below, which is what paints it the hair colour, and before
 * `applyMorphs`, which drives it off the head's own morph dictionary.
 */
function attachStubbleDecal(head: THREE.SkinnedMesh, look: ModularLook): THREE.SkinnedMesh | null {
  const sel = stubbleDecals(look.app, look.worn);
  if (!sel.scalp && !sel.beard) return null;
  const decal = buildStubbleDecal(head, sel);
  // Sibling, not child: the head is skinned, so a child would inherit its
  // (bind-pose) transform on top of the skinning it already does.
  if (decal) {
    markFaceDecal(decal);
    head.parent?.add(decal);
  }
  return decal;
}

/**
 * Blush and eyeshadow, on the same terms as the stubble decal above, cut from
 * the head's own surface at compose time, added as a SIBLING of the head, and
 * driven by the head's morph dictionary so a face slider moves the paint with
 * the skin.
 *
 * Lipstick is not here: it is a tint on the mouth part, applied by the recolour
 * sweep (see `recolored`), because the mouth is a part standing proud of the
 * skin and a decal on the head at the lip band renders behind it.
 */
function attachMakeupDecal(head: THREE.SkinnedMesh, look: ModularLook): THREE.SkinnedMesh | null {
  const sel = makeupSelection(look.app, look.worn);
  if (!wearsFaceDecal(sel)) return null;
  const decal = buildMakeupDecal(head, sel);
  if (decal) {
    markFaceDecal(decal);
    head.parent?.add(decal);
  }
  return decal;
}

/** Options of a composed build. */
export interface AssembleOptions {
  /** Leave the face decals off when the look's pieces (its decal maps and
   *  cuts, look_pieces.ts) are not resident, flagging the root
   *  (`userData.deferredDecals`) for a late attachDeferredFaceDecals; the
   *  body still builds whole and at once. Off, or with the pieces resident,
   *  the decals attach here as always. */
  deferDecals?: boolean;
  /** Build with no face decals at all and no deferral flag: for a compose
   *  whose product never carries them. The composed far bake is the one such
   *  caller (composedFarMeshes drops every face decal from the flatten), and
   *  the maps it would otherwise mint are the two procedural textures a
   *  peer's first sight of an unseen style already pays in pieces. */
  skipDecals?: boolean;
  /** The WOC armor files to attach (woc_armor_dressing.ts). Omitted: the manifest's own sets
   *  at the live tier, the default kit (whatever is resident; the rest streams). Empty: the
   *  bare body, for a throwaway whose bake must never pin a set's materials. */
  wocArmor?: readonly WocArmorFile[];
  /** How much armor texture detail a WOC body draws (woc_armor_core.ts wocArmorTierFor).
   *  Omitted: full, the local player's own character and every body built directly (a
   *  portrait, a try-on). The world view passes crowd for every other character
   *  (createCharacterVisual): the medium file where full detail draws high. A preview
   *  passes what its stage shows (preview_armor_detail_core.ts). */
  wocArmorDetail?: WocArmorDetail;
  /** The geometry level a WOC body draws (woc_lod_core.ts). Omitted: the level its detail
   *  draws under the live graphics profile (wocBuildLod). The far LOD bakes pass `far`. */
  wocLod?: GeometryLodLevel;
  /** False: a SPECULATIVE build (the zone prewarm's rig of every class) uses only the
   *  streamed files already resident and fetches none, so warming shaders never pulls a
   *  body or an armor set nobody wears. */
  fetchStreamed?: boolean;
  /** The stored appearance whose modular head a WOC body is born with (woc_head_packs.ts
   *  hangWocHeadAtBuild): the pieces its look draws, out of the head files resident now,
   *  hung hidden for the visual's dressing to show, and nothing else of the library. Null:
   *  the body type's default look. Omitted: no head piece at all, for a throwaway nobody
   *  dresses (the key's measure; a far bake hangs its own part set). CharacterVisual always
   *  names one: the look its host handed it (the world view's entity), else null. */
  wocHead?: WocHeadBorn;
  /** The race a WOC body is built as (woc_race_core.ts), for a body built with no look to
   *  read it off: a preview stage hands its head look in afterwards, and the far bake's
   *  throwaway is dressed by part name. It picks the body file the model is built from
   *  (the race's own once resident, wocBodyFile) and the head type it hangs pieces of.
   *  Omitted: the race of `wocHead`, a human's when there is none. */
  wocRace?: WocRace;
  /** Build a WOC body on its fit's SHARED base whatever is resident: the far bake of a body
   *  that itself stands on the shared base (woc_far_bake.ts WocFarBody), which must be a
   *  bake of the very mesh that body draws. */
  wocSharedBody?: boolean;
  /** The body's weapon slot (VisualDef.weaponSlots) follows REAL equipment: with no
   *  weapon equipped the hand is empty. The world view names it for a player
   *  (createCharacterVisual), and a character preview for the hands it is handed.
   *  Omitted: a slot with no item draws the def's base weapon, which is what a body
   *  that equips nothing holds as its look (a mob on a class body: the Nythraxis
   *  court's visions), and what a key's measuring build and a portrait build draw.
   *  Unarmed is BOTH hands empty: the body's own hand props (the hunter's crossbow,
   *  the warlock's book) are left off too while the slot is empty
   *  (weapon_loadout_core.ts fixedHandPropsShown). */
  bareWhenUnarmed?: boolean;
}

/** The geometry level a WOC body of these options draws (woc_lod_core.ts): an explicit
 *  `wocLod`, else its detail's under the live graphics profile. One answer for the model
 *  assembleModel builds and the dressings the visual keeps attaching to it. `?woclod=off`
 *  draws level 0 everywhere, the far bakes included: the before arm of a crowd capture. */
export function wocBuildLod(opts?: AssembleOptions): GeometryLodLevel {
  if (renderLayerDisabled('woclod')) return 'lod0';
  return opts?.wocLod ?? wocLodLevelFor(GFX, opts?.wocArmorDetail);
}

/** The compose's decal step: both decals attached, or deferred (see
 *  AssembleOptions.deferDecals) when allowed and the look is not ready. */
export function attachFaceDecals(
  root: THREE.Object3D,
  def: VisualDef,
  look: ModularLook,
  opts?: AssembleOptions,
): void {
  if (opts?.skipDecals) return;
  const head = headOf(root, look);
  if (!head) return;
  if (opts?.deferDecals && !composedLookReady(def, look, head)) {
    root.userData.deferredDecals = true;
    return;
  }
  attachStubbleDecal(head, look);
  attachMakeupDecal(head, look);
}

/**
 * The late half of a deferred compose: the same two decals attachFaceDecals
 * would have added, given exactly what the synchronous compose gives every
 * mesh after attach (the recolour sweep's hair tint on the stubble material,
 * the look's morph influences), the flag cleared. Returns the decal meshes so
 * the visual can finish what ITS constructor does per mesh (tint, snapshot,
 * caster flags) and reveal them through the compile gate. Empty when the root
 * carries no deferral or the head is gone.
 */
export function attachDeferredFaceDecals(
  root: THREE.Object3D,
  look: ModularLook,
): THREE.SkinnedMesh[] {
  if (!root.userData.deferredDecals) return [];
  delete root.userData.deferredDecals;
  const head = headOf(root, look);
  if (!head) return [];
  const decals: THREE.SkinnedMesh[] = [];
  for (const decal of [attachStubbleDecal(head, look), attachMakeupDecal(head, look)]) {
    if (!decal) continue;
    recolorMesh(decal, look);
    // applyMorphs writes each mesh's influences by name from the look alone,
    // so running it over the decal is the same write the compose sweep does
    applyMorphs(decal, look);
    decals.push(decal);
  }
  return decals;
}

/**
 * The head mesh a look's decals ride, from the CACHED part-set variant, or null
 * when the part library has not landed (the fail-soft build path reports that
 * miss itself). Reading the variant is what any compose of this look does
 * first, so a miss here (about 3 ms once per part set) is the compose's own
 * cost paid early, not extra work; every later read is a map hit plus a walk.
 * The head is never merged (it is its own partition, see
 * modular_name_facts_core.ts) and never rebaked (it is the canonical bind space
 * of the shared skeleton, see rig_shared_skeleton.ts), so its geometry is the
 * parsed scene's own buffer, shared by every variant of the same GLB and stable
 * to key a decal cut on (stubble.ts / makeup.ts cache per head geometry uuid).
 * Both of those are deliberate and both are pinned; neither is an accident of
 * what the merge happens to refuse.
 */
export function modularHeadFor(def: VisualDef, look: ModularLook): THREE.SkinnedMesh | null {
  let root: THREE.Object3D;
  try {
    root = modularVariant(def.url, modularPartNames(look.app, look.worn)).root;
  } catch {
    return null;
  }
  return headOf(root, look);
}

/** The recolour sweep's per-mesh step: the look's skin, hair, eye, lash,
 *  lipstick, jewellery and outfit tints onto every material of one mesh (see
 *  `recolored`), plus the body-mesh flag the legacy skin-atlas swap gates on. */
export function recolorMesh(mesh: THREE.Mesh, look: ModularLook): void {
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  // Only PLATE is a "body mesh" here: that flag gates the legacy per-class
  // skin-atlas swap (SKINS/skinTexture), which must never repaint the
  // colour-picked skin and hair.
  if (mats.some((m) => m && isArmorMaterial(m.name))) mesh.userData.bodyMesh = true;
  // The mouth part is the one place `mod_skin` must not be the skin tone (that
  // primitive is the lips), jewellery is only jewellery by its node name, and a
  // hair band is the E2_ subset that ignores the earring slot. All three are
  // NODE-NAME facts, so they live in modular_name_facts_core.ts, which is also
  // where the merge reads them: a merged mesh has one name, and folding two
  // parts these rules read differently would change what this sweep does to
  // them.
  const { mouth: onMouth, jewel: onJewel, band: onBand } = modularNameFacts(mesh.name);
  mesh.material = Array.isArray(mesh.material)
    ? mesh.material.map((m) => recolored(m, look, onMouth, onJewel, onBand))
    : recolored(mesh.material, look, onMouth, onJewel, onBand);
}

/** Compose a modular character: pick parts, recolour skin/hair, attach weapons. */
export function assembleModular(
  def: VisualDef,
  look: ModularLook,
  weaponItemId?: string | null,
  offhandItemId?: string | null,
  opts?: AssembleOptions,
): THREE.Object3D {
  const names = modularPartNames(look.app, look.worn);
  // Nested inside the visual's `view-part:assemble` span; the variant step is
  // the cache miss (whole-GLB clone + part merge) or a map hit.
  const variant = timeBuildSpan('view-part:assemble:variant', () => modularVariant(def.url, names));
  const root = timeBuildSpan('view-part:assemble:parts', () => {
    const clone = cloneSkinned(variant.root);
    // SkeletonUtils gives every mesh a Skeleton of its own, re-splitting what
    // the cached variant unified. The clone's inverses are the variant's own
    // array by reference, so this is a rebind with no geometry work.
    shareRigSkeleton(clone, { preferCanonical: isComposedHead });
    return clone;
  });
  // A skipDecals compose records no decal sample: the kind's EMA prices a real
  // decal step, and the far bake's throwaway would only add zeros to it.
  if (!opts?.skipDecals) {
    timeBuildSpan('view-part:assemble:decals', () => attachFaceDecals(root, def, look, opts));
  }
  const recolorStarted = performance.now();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) recolorMesh(mesh, look);
  });
  recordBuildSpan('view-part:assemble:recolor', performance.now() - recolorStarted, recolorStarted);
  timeBuildSpan('view-part:assemble:morphs', () => applyMorphs(root, look));
  timeBuildSpan('view-part:assemble:props', () =>
    attachAllProps(
      root,
      def,
      weaponItemId ?? null,
      null,
      false,
      offhandItemId ?? null,
      opts?.bareWhenUnarmed,
    ),
  );
  // The far LOD's material slots, captured HERE and nowhere else, off the SAME
  // filter (composedFarMeshes) the composed bake walks, so slot N here is group
  // N there. Resolving by material NAME could not promise that: `mod_skin` is on
  // both the head and the mouth's lip body, and a first-wins lookup could paint
  // an entire distant body in lipstick.
  //
  // Captured AFTER attachAllProps on purpose, so the two walks see the same tree
  // shape whichever order the caller assembles in. What makes the orders agree
  // is composedFarMeshes dropping held props entirely: modularFarBake composes
  // its throwaway with NO weapon ids, so its temp carries the class default
  // while this root carries whatever this character actually equipped, and a
  // held prop lands mid-traversal (under the bone root, which the GLB stores
  // LAST, while mergeSkinnedParts appends the merged body after it). Counting
  // props would therefore shift every merged group by the prop's mesh count and
  // paint the armour and cloth in the material of the slot before it.
  root.userData.farMaterials = composedFarMeshes(root).map((mesh) =>
    Array.isArray(mesh.material) ? mesh.material[0] : mesh.material,
  );
  // Retain LAST, after every throw point above. attachAllProps throws for a
  // streamed weapon GLB that has not landed yet, and that throw is a designed
  // path: the fail-soft visual build catches it and the retry gate re-attempts
  // on a cooldown. A retain taken before it leaked one ref per attempt with no
  // dispose ever running, which made the entry permanently unevictable: the
  // precise failure the cap exists to prevent. Down here, a throw anywhere in
  // assembly means no ref was ever taken, so there is nothing to leak.
  root.userData.modularVariantKey = modularVariantKey(def.url, names);
  variant.refs++;
  return root;
}

/**
 * Push the face sliders onto the morph targets by NAME.
 *
 * Safe to do on the shared-geometry clone: three copies `morphTargetInfluences`
 * per instance in Mesh.copy(), so two characters can wear different faces off
 * one buffer. That is the whole reason the face is morphs rather than a CPU
 * deform: a deform would mint a variant per slider position, turning a cache
 * keyed by a discrete part set into one keyed by a continuous input.
 */
function applyMorphs(root: THREE.Object3D, look: ModularLook): void {
  const want = morphInfluences(look.app);
  if (!want.size) return;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    const dict = mesh.morphTargetDictionary;
    const infl = mesh.morphTargetInfluences;
    if (!dict || !infl) return;
    for (const [name, value] of want) {
      const i = dict[name];
      if (i !== undefined) infl[i] = value;
    }
  });
}

/**
 * Re-push the face/body SLIDER morphs onto a body that is already built.
 *
 * The reason the sliders are out of `modularBuildSignature`: they are
 * per-instance influences over shared geometry, so moving one is a few float
 * writes rather than a dispose plus a fresh clone, materials and decals. The
 * creation turntable emits on every `input` event (a face slider steps in 5%,
 * so one drag is about 40 of them), which rebuilt the whole character each
 * time.
 *
 * Writes EVERY slider target rather than only the non-zero half the build path
 * uses: this runs over a body that already carries influences, so a slider
 * returning to neutral has to clear the one it set.
 */
export function applyModularSliderMorphs(root: THREE.Object3D, app: ModularAppearance): void {
  const want = morphInfluences(app);
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    const dict = mesh.morphTargetDictionary;
    const infl = mesh.morphTargetInfluences;
    if (!dict || !infl) return;
    for (const name of MORPH_SLIDER_TARGETS) {
      const i = dict[name];
      if (i !== undefined) infl[i] = want.get(name) ?? 0;
    }
  });
}

/** Fresh SkeletonUtils clone of a manifest entry with its kit applied.
 *  Pure model space — normalization (scale/yaw/feet offset) happens upstream. */
export function assembleModel(
  def: VisualDef,
  weaponItemId?: string | null,
  offhandItemId?: string | null,
  look?: ModularLook | null,
  opts?: AssembleOptions,
): THREE.Object3D {
  if (def.modular) {
    return assembleModular(def, look ?? DEFAULT_LOOK, weaponItemId, offhandItemId, opts);
  }
  // a WOC body is built from its race's own body file (the shared base stands in while
  // that file is still on the wire)
  const wocBody = def.wocCharacter ? wocBodyFile(def, def.wocCharacter.fit, opts) : null;
  const root = cloneSkinned(optimizedScene(wocBody?.url ?? def.url));
  shareRigSkeleton(root);
  if (wocBody?.race && def.wocCharacter) stampWocRaceBody(root, wocBody.race, def.wocCharacter.fit);
  // A WOC body's armor is its own streamed file per set, bound to this clone's
  // skeleton by bone name (woc_armor_bind.ts); attached before the passes below
  // so its pieces are tagged and dressed with the rest of the body.
  if (def.wocCharacter) {
    // every piece at the geometry level this body draws, the body first (woc_lod_core.ts)
    const lod = wocBuildLod(opts);
    if (lod !== 'lod0') applyGeometryLod(root, lod);
    attachWocArmorAtBuild(
      root,
      def.wocCharacter,
      opts?.wocArmor,
      opts?.fetchStreamed !== false,
      opts?.wocArmorDetail,
      lod,
    );
    // the pieces of the modular head it is born with (woc_head_packs.ts: its look's, never
    // the library's), hidden until the visual dresses it
    hangWocHeadAtBuild(root, def.wocCharacter.fit, lod, opts?.wocHead, opts?.wocRace);
  }
  // tag the character's own meshes (body + accessories share one texture atlas)
  // so a skin override hits them but not the separate weapons attached below.
  // A WOC body carries one atlas per part (face, hair, each armor piece), so
  // an atlas override there targets ONLY the skinned body nodes (and the
  // merged mesh rig_merge minted from them), never the face or the plate.
  const wocAtlasTargets = def.wocCharacter
    ? new Set(def.wocCharacter.baseNodes.flatMap((n) => [n, `${n}_bodymerged`]))
    : null;
  root.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh) return;
    o.userData.bodyMesh = true;
    if (wocAtlasTargets) o.userData.skinAtlasTarget = wocAtlasTargets.has(o.name);
  });
  // KayKit characters ship every accessory mesh visible; keep only the kit
  if (def.show) {
    const keep = new Set(def.show);
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && !(mesh as THREE.SkinnedMesh).isSkinnedMesh && !keep.has(o.name)) {
        o.visible = false;
      }
    });
  }
  // A WOC modular body ships every part on the one rig: dress it in the
  // manifest's default kit here (portraits, previews and the shared far bake
  // wear it), and CharacterVisual re-dresses a live entity from its worn
  // equipment on its first diff (setWocEquipment), a visibility flip per part.
  if (def.wocCharacter) {
    const manifest = def.wocCharacter;
    applyWocPartVisibility(
      resolveWocPartNodes(root, manifest),
      manifest,
      wocVisibleParts(manifest, wocDefaultAppearance(manifest), wocDefaultWorn(manifest)),
    );
  }
  // A faceted rig shaded smooth (VisualDef.smoothNormals), before anything
  // measures or bakes it.
  if (def.smoothNormals !== undefined) applySmoothNormals(root, def.smoothNormals);
  // Two-state prop mobs (the dragonkin egg) ship BOTH state meshes at the
  // origin: seed the ALIVE state (hide the corpse shell); CharacterVisual's
  // enterDeath/revive flip it (created-already-dead corpses flip on their
  // first diff, which always runs enterDeath).
  if (def.corpseMeshSwap) {
    const swap = def.corpseMeshSwap;
    root.traverse((o) => {
      if (o.name === swap.show) o.visible = false;
    });
  }
  // Weapons and held props are gameplay-readable silhouettes, not decoration.
  // Low tier still downgrades body/material cost, but keeps attachments visible.
  // Built SKINLESS and drawn: CharacterVisual applies the weapon skin (and any
  // active sheathe) on its first diff, right after assembly.
  attachAllProps(
    root,
    def,
    weaponItemId ?? null,
    null,
    false,
    offhandItemId ?? null,
    opts?.bareWhenUnarmed,
  );
  // Re-orient mis-baked built-in weapon nodes (e.g. the golem axe) in place.
  for (const fix of def.weaponFix ?? []) {
    const node =
      root.getObjectByName(fix.node) ?? root.getObjectByName(fix.node.replace(/[[\].:/]/g, ''));
    if (!node) continue;
    if (fix.rotX) node.rotateX(fix.rotX);
    if (fix.rotY) node.rotateY(fix.rotY);
    if (fix.rotZ) node.rotateZ(fix.rotZ);
  }
  return root;
}

// The target bone for one attachment: its authored bone normally, the chest bone
// while a handslot prop is sheathed. GLTFLoader sanitizes node names
// (PropertyBinding strips [].:/ chars), so "handslot.r" arrives as "handslotr";
// resolveBone tries both.
function attachTargetBone(
  root: THREE.Object3D,
  att: AttachDef,
  stowed: boolean,
): THREE.Object3D | null {
  return resolveBone(root, stowed && isHandslotBone(att.bone) ? STOW_BONE : att.bone);
}

/** One held prop a build attaches: its attachment as resolved for these hands, and the
 *  kind of slot it fills. */
interface HeldPropChoice {
  att: AttachDef;
  isWeapon: boolean;
  isOffhandSwap: boolean;
}

/** The held props a build of `def` attaches for these hands, in attach order (the
 *  selection attachAllProps below makes), shared with directBuildAssetsResident so a host
 *  that waits for a body's files waits for exactly the props its build will hang. */
function heldPropChoices(
  def: VisualDef,
  weaponItemId: string | null,
  weaponSkinId: string | null,
  offhandItemId: string | null,
  bareWhenUnarmed: boolean,
): HeldPropChoice[] {
  const attachments = visibleAttachmentsForGraphics(def);
  const choices: HeldPropChoice[] = [];
  for (let i = 0; i < attachments.length; i++) {
    const base = attachments[i];
    const isSwap = def.weaponSlots?.includes(i) ?? false;
    const isOffhandSwap = def.offhandSlot === i;
    if (
      !isSwap &&
      !isOffhandSwap &&
      isHandslotBone(base.bone) &&
      !fixedHandPropsShown(bareWhenUnarmed, weaponItemId)
    ) {
      continue;
    }
    const att = isSwap
      ? swapAttachDef(base, weaponItemId, weaponSkinId, bareWhenUnarmed)
      : isOffhandSwap
        ? offhandAttachDef(base, offhandItemId, weaponSkinId)
        : (rangedSkinAttachDef(base, weaponSkinId) ?? base);
    if (att) choices.push({ att, isWeapon: isSwap || isRangedSwapAttach(base), isOffhandSwap });
  }
  return choices;
}

// Attach every authored prop: swappable slots take the equipped item's model (or an
// applied weapon skin, which wins); the actual offhand slot takes the equipped
// offhand's model (or the same skin mirrored onto a matching-type weapon,
// or nothing while none is equipped); every other attachment is fixed (the warlock's
// spellbook offhand), except the hunter's fixed RANGED attach, which a bow/crossbow
// skin replaces in place. The rogue lists both hand slots so a dagger shows in both.
// `bareWhenUnarmed` (AssembleOptions): a swappable slot with no weapon equipped
// attaches nothing instead of the slot's base model, and the body's own hand props
// (the hunter's crossbow, the warlock's book) are left off with it
// (weapon_loadout_core.ts fixedHandPropsShown).
// A manifest/bone mismatch ships without that prop. Returns the WEAPON payload roots
// (the swap + ranged-swap ones), plus a skin-mirrored offhand payload, the set
// rarity VFX and orientation pins ride; a NON-mirrored offhand has its own cycle
// (setHeldOffhand) and stays out of the returned set.
function attachAllProps(
  root: THREE.Object3D,
  def: VisualDef,
  weaponItemId: string | null,
  weaponSkinId: string | null,
  stowed: boolean,
  offhandItemId: string | null = null,
  bareWhenUnarmed = false,
): THREE.Object3D[] {
  // A skin mirrored onto the offhand rides the same rarity-VFX + material path as
  // the mainhand skin, so its payload joins the returned set (the caller runs the
  // VFX/isolation pass over these). A plain offhand (shield/held-offhand/different
  // -type weapon) stays out, untouched. The mainhand joins that set only while it
  // shows the skin itself (a melee skin held in the offhand alone leaves the
  // mainhand's own item model out of the VFX pass); a bare rig with no skin
  // keeps returning every weapon payload, as before.
  const offhandSkinned = offhandMirrorsWeaponSkin(weaponSkinId, offhandItemId);
  const mainhandSkinned = !weaponSkinId || mainhandShowsWeaponSkin(weaponSkinId, weaponItemId);
  const payloads: THREE.Object3D[] = [];
  for (const { att, isWeapon, isOffhandSwap } of heldPropChoices(
    def,
    weaponItemId,
    weaponSkinId,
    offhandItemId,
    bareWhenUnarmed,
  )) {
    // A held prop whose model streams on demand (an Armory skin model an NPC
    // carries) degrades while it is cold: left off, its fetch kicked, never a
    // throw out of the build.
    if (!residentOrEnsure(att.url)) continue;
    const bone = attachTargetBone(root, att, stowed);
    if (!bone) continue;
    const swapKind = isOffhandSwap ? 'offhand' : isWeapon ? 'mainhand' : null;
    const payload = attachProp(root, bone, att, swapKind, stowed, def.rightShoulderSheathe);
    if ((isWeapon && mainhandSkinned) || (isOffhandSwap && offhandSkinned)) payloads.push(payload);
  }
  return payloads;
}

/** Replace the equipped-weapon attachment(s) on an already-assembled model in place,
 *  for a runtime gear swap or a weapon-skin change. Re-attaches every swap slot (the
 *  rogue has two, so both hands update) plus, for classes with a fixed ranged visual
 *  (hunter), the fixed ranged attach that a bow/crossbow skin replaces, honoring an
 *  active sheathe. The actual equipped offhand has a separate replacement cycle
 *  (setHeldOffhand). Returns the attached weapon payload roots so the caller can
 *  hang rarity VFX off them. The caller must re-apply materials and re-snapshot the
 *  original-material map afterwards (see CharacterVisual.setWeapon), since the new
 *  weapon meshes start on the source GLB's raw materials. `bareWhenUnarmed`
 *  (AssembleOptions): an unequip leaves the slot empty, so the returned set can be
 *  empty on a body that has a slot. */
export function setHeldWeapon(
  root: THREE.Object3D,
  def: VisualDef,
  weaponItemId: string | null,
  weaponSkinId: string | null = null,
  stowed = false,
  bareWhenUnarmed = false,
): THREE.Object3D[] {
  const attachments = def.attach ?? [];
  const targets: number[] = [];
  for (let i = 0; i < attachments.length; i++) {
    if (def.weaponSlots?.includes(i) || isRangedSwapAttach(attachments[i])) targets.push(i);
  }
  if (targets.length === 0) return [];
  const stale: THREE.Object3D[] = [];
  root.traverse((o) => {
    if (o.userData[SWAP_WEAPON_TAG]) stale.push(o);
  });
  for (const o of stale) o.removeFromParent();
  pruneHeldPropIdles(root);
  const payloads: THREE.Object3D[] = [];
  for (const i of targets) {
    const base = attachments[i];
    const att = def.weaponSlots?.includes(i)
      ? swapAttachDef(base, weaponItemId, weaponSkinId, bareWhenUnarmed)
      : fixedHandPropsShown(bareWhenUnarmed, weaponItemId)
        ? (rangedSkinAttachDef(base, weaponSkinId) ?? base)
        : null;
    if (!att) continue;
    const bone = attachTargetBone(root, att, stowed);
    if (!bone) continue;
    payloads.push(attachProp(root, bone, att, 'mainhand', stowed, def.rightShoulderSheathe));
  }
  return payloads;
}

/** Replace only the actual offhand attachment, honoring an active sheathe. The
 *  offhand renders its own item model UNLESS the active mainhand skin mirrors onto
 *  it (a matching-type weapon), in which case it shows the skin (and the
 *  caller must run the rarity-VFX/material pass over the returned payload). Mainhand
 *  item/cosmetic models and their rarity VFX remain untouched. */
export function setHeldOffhand(
  root: THREE.Object3D,
  def: VisualDef,
  offhandItemId: string | null,
  weaponSkinId: string | null = null,
  stowed = false,
): THREE.Object3D[] {
  if (def.offhandSlot === undefined) return [];
  const stale: THREE.Object3D[] = [];
  root.traverse((o) => {
    if (o.userData[SWAP_OFFHAND_TAG]) stale.push(o);
  });
  for (const o of stale) o.removeFromParent();
  pruneHeldPropIdles(root);

  const base = def.attach?.[def.offhandSlot];
  if (!base) return [];
  const att = offhandAttachDef(base, offhandItemId, weaponSkinId);
  if (!att) return [];
  const bone = attachTargetBone(root, att, stowed);
  return bone ? [attachProp(root, bone, att, 'offhand', stowed, def.rightShoulderSheathe)] : [];
}

/** A standalone display clone of a weapon-skin model for the armory inspect
 *  turntable (weapon-only mode). Origin is the grip, like every held model.
 *  Materials are cloned per call: the VFX emissive derive mutates them in
 *  place, and SkeletonUtils.clone shares the cached GLTF source materials. */
export function weaponSkinDisplayModel(skinId: string): THREE.Object3D | null {
  const url = weaponSkinModelUrl(skinId);
  if (!url) return null;
  // Streamed skin not arrived yet: degrade to null, which the preview rig
  // treats as unavailable, and kick the fetch. This used to guard a 29-skin
  // warmup that ran microseconds after the stream pass; that warming is gone
  // (docs/design/armory-preview-warming.md) and the guard now protects the
  // CLICK path, where throwing would escape an ArmoryInspect handler.
  if (residentOrEnsure(url) === null) return null;
  const payload = flattenWeaponScene(cloneSkinned(resolvedGltf(url).scene));
  payload.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.userData.weaponMesh = true;
    mesh.material = Array.isArray(mesh.material)
      ? mesh.material.map((m) => m.clone())
      : mesh.material.clone();
  });
  markOwnedWeaponSkinMaterials(payload);
  return payload;
}

/** Move every held prop (swap slots, the actual equipped offhand, AND fixed
 *  offhands: the rogue's second dagger, the hunter crossbow, the warlock
 *  spellbook) between the hands and the on-back sheathed pose, in place, keeping
 *  any applied weapon skin. Returns the weapon payload roots (same contract as
 *  setHeldWeapon: the caller re-applies materials, re-snapshots originals, and
 *  rebuilds the skin VFX afterwards). */
export function setWeaponsStowed(
  root: THREE.Object3D,
  def: VisualDef,
  weaponItemId: string | null,
  weaponSkinId: string | null,
  stowed: boolean,
  offhandItemId: string | null = null,
  bareWhenUnarmed = false,
): THREE.Object3D[] {
  if (!def.attach?.length) return [];
  const stale: THREE.Object3D[] = [];
  root.traverse((o) => {
    if (o.userData[HELD_PROP_TAG]) stale.push(o);
  });
  for (const o of stale) o.removeFromParent();
  pruneHeldPropIdles(root);
  return attachAllProps(
    root,
    def,
    weaponItemId,
    weaponSkinId,
    stowed,
    offhandItemId,
    bareWhenUnarmed,
  );
}

// ---------------------------------------------------------------------------
// Tinted material cache (shared across all instances; claim-counted and
// bounded, see tinted_material_cache_core.ts). Two visuals asking for the
// same (source, tint, tier, atlases, role) still share one clone; a clone is
// disposed only once nothing claims it (idle LRU overflow, or a profile
// reset's retire-on-last-release), so eviction can never touch a material a
// live mesh still mounts.
// ---------------------------------------------------------------------------

const matCache = new TintedMaterialCache<THREE.Material>(TINTED_MATERIAL_IDLE_CACHE_MAX, (mat) =>
  mat.dispose(),
);
const sourceMaterials = new WeakMap<THREE.Mesh, THREE.Material | THREE.Material[]>();
const tintScratch = new THREE.Color();
const lowReadabilityWhite = new THREE.Color(0xffffff);
const weaponHighlight = new THREE.Color(0xfff0c2);
/** KayKit weapon materials whose NAME marks them as a wooden part. */
const WOOD_WEAPON_NAME = /handle|wood|shaft|bow|staff/i;
type MaterialRole = 'body' | 'weapon';

function applyLowReadabilityLift(
  mat: THREE.MeshStandardMaterial | THREE.MeshLambertMaterial | THREE.MeshBasicMaterial,
  role: MaterialRole,
  authored: boolean,
  selfIllumination = 0,
): void {
  const lift = role === 'weapon' ? 0.14 : 0.075;
  const emissive = Math.max(
    role === 'weapon' ? 0.075 : 0.045,
    role === 'body' ? selfIllumination : 0,
  );
  mat.color.lerp(role === 'weapon' ? weaponHighlight : lowReadabilityWhite, lift);
  if ((mat as THREE.MeshLambertMaterial).isMeshLambertMaterial) {
    const lambert = mat as THREE.MeshLambertMaterial;
    lambert.emissive = mat.color.clone().multiplyScalar(emissive);
    // An authored atlas (VisualDef.authoredAtlas, AUTHORED_HELD_MODELS) takes
    // the floor THROUGH its map. The uniform floor was sized for the KayKit
    // palettes, whose swatches sit mid-to-bright and barely notice it; an
    // authored baked atlas is largely dark texels, and the same constant
    // lifted every one of them to the same grey, a flat film over the whole
    // texture. Scaled by the atlas, bright texels keep the lift and black
    // stays black. Every other rig (player bodies included) keeps the uniform
    // floor it always had. The rebuild owns this fresh Lambert (never
    // compiled), so adding the map slot here costs no recompile.
    // Only the ADDITIVE floor is map-scaled: the colour lift above stays on
    // authored surfaces too. It is a multiply on the atlas (black stays
    // black), so it cannot film a dark texture the way the floor did, and it
    // is what keeps a low-tier character readable at all. That leaves the
    // authored drops a touch warmer on this tier than on standard, where the
    // polish (and its cream lift) is skipped outright: deliberate, the tiers
    // trade colour accuracy for readability in different places.
    if ((authored || selfIllumination > 0) && lambert.map) lambert.emissiveMap = lambert.map;
    // An authored VERTEX-coloured held prop has no map to scale the floor through, and
    // three never multiplies emissive by vertex colour: the uniform floor would film a
    // dark authored surface grey. Its albedo lives in the vertices, so it takes no floor.
    // Held props only: an authoredAtlas body keeps the floor it always had. (Written for
    // the harbormaster's worn gear, since retired: no shipped prop takes this arm today.)
    else if (authored && role === 'weapon' && lambert.vertexColors) lambert.emissive.setScalar(0);
  }
}

function applyWeaponMaterialPolish(
  mat: THREE.MeshStandardMaterial | THREE.MeshLambertMaterial | THREE.MeshBasicMaterial,
): void {
  // Colorless sources never reach here: tintedMaterial returns them unchanged
  // before cloning, so every mat this helper sees carries a color.
  mat.color.lerp(weaponHighlight, 0.08);
  const std = mat as THREE.MeshStandardMaterial;
  if (std.isMeshStandardMaterial) {
    std.roughness = Math.min(std.roughness, 0.55);
    std.metalness = Math.max(std.metalness, 0.12);
    std.emissive.copy(mat.color).multiplyScalar(0.025);
    // Metal blades/heads get a per-material env boost so they pick up the sky
    // and dungeon IBL: scene.environment ships dim by design (~0.4 outdoors,
    // 0.05 in dungeons) and metals read as dull plastic under it. Per-material
    // envMapIntensity multiplies the scene value, so only metal brightens; the
    // 0.3 gate keeps leather grips and wood hafts out of the boost. VFX skins
    // stash and neutralize this while a rig owns the material (weapon_vfx.ts
    // deriveEmissive), so the boost never fights an active skin.
    if (std.metalness > 0.3) std.envMapIntensity = 1.6;
    // Wood-named weapon parts (hafts, bow limbs, staves) on materials that
    // ship NO roughness map get the shared wood surface-detail layer, in
    // OBJECT space so the grain rides the held weapon instead of swimming
    // through the world projection (AO + roughness only; see worn_stone.ts).
    // Metal blades without maps keep just the polish above, and faces/bodies
    // never take the layer: this helper only runs for role === 'weapon'.
    if (!std.roughnessMap && WOOD_WEAPON_NAME.test(std.name)) {
      applySurfaceDetail(std, 'wood', { strength: 0.3, tileScale: 1.6, objectSpace: true });
    }
  }
}

/**
 * A lease of shared tinted-material cache keys. A material sweep passes its
 * visual's lease so every cache entry it mounts stays claimed (pinned against
 * eviction) until the visual releases the lease via releaseTintedMaterials
 * (on the next full re-apply sweep, and at dispose). The set also makes
 * claims idempotent per lease: a sweep meeting the same source material on
 * several meshes claims its key once.
 *
 * A caller that passes NO lease (tests, tools) still shares the memoized
 * clone, but its entry stays evictable: never mount a leaseless result on a
 * long-lived mesh.
 */
export type TintedMaterialClaims = Set<string>;

/** Release one lease's claims (see TintedMaterialClaims). Keys the cache no
 *  longer tracks are a refused no-op, so a double release cannot underflow
 *  another visual's pin. */
export function releaseTintedMaterials(claims: Iterable<string>): void {
  for (const key of claims) matCache.release(key);
}

/** The click-capsule cap ordinary defs get: a footprint-derived radius never
 *  grows past this, so a huge model cannot swallow its neighbours' clicks. */
export const CLICK_RADIUS_CAP = 2.2;
/** ...and the floor, so a sliver of a model still takes a click. */
export const CLICK_RADIUS_FLOOR = 0.5;

/**
 * The click-capsule radius for a def: its explicit `clickRadius` override
 * when set (uncapped, presentation-only targeting help), otherwise 0.9 of
 * the normalized footprint clamped to [CLICK_RADIUS_FLOOR, CLICK_RADIUS_CAP].
 * Pure, so the override arm is unit-tested without a loaded GLB.
 */
export function resolveClickRadius(
  def: Pick<VisualDef, 'clickRadius'>,
  footprintRadius: number,
  normScale: number,
): number {
  return (
    def.clickRadius ??
    Math.min(CLICK_RADIUS_CAP, Math.max(CLICK_RADIUS_FLOOR, footprintRadius * normScale * 0.9))
  );
}

/** Which mesh family mounts a tinted clone. The far LOD gets its OWN clone
 *  objects (same inputs, separate cache entry): three's compileAsync waits on
 *  a material's `currentProgram`, the variant its LAST draw or compile picked,
 *  and a clone shared between the skinned rig and the rigid far mesh flips
 *  that slot to the rig's long-linked variant the frame after the far bake
 *  compiles, so its gate settled before the far variant had linked (measured
 *  as 70-160 ms NVIDIA / 360-390 ms iGPU raced first draws). Programs are
 *  still shared by cache key across the clones; only the material objects,
 *  and so the polled slot, differ. */
export type TintedMount = 'rig' | 'far';

export function tintedMaterial(
  src: THREE.Material,
  tint: number | null,
  strength: number,
  skinTex: THREE.Texture | null = null,
  emisTex: THREE.Texture | null = null,
  role: MaterialRole = 'body',
  claims: TintedMaterialClaims | null = null,
  mount: TintedMount = 'rig',
  // No default: a mounted clone is shared only among meshes of ONE program
  // shape, and an omitted key silently restores the over-sharing this
  // parameter exists to prevent. A single-shape caller passes '' on purpose.
  shapeKey: string,
  selfIllumination = 0,
  envMapIntensity?: number,
  matte = false,
  // An authored surface (VisualDef.authoredAtlas for a body, an
  // AUTHORED_HELD_MODELS prop for a weapon): keeps its shipped response
  // instead of the kit polish, and takes the low-tier floor through its map.
  authored = false,
  // VisualDef.envSheen (body only): the non-metal share of the sky reflection.
  envSheen?: number,
  // False for a flat held plate (manifest RIMLESS_HELD_MODELS): no silhouette rim,
  // which floods a face that turns edge-on to the camera.
  rim = true,
): THREE.Material {
  // A source with no color property (the weapon-skin fresnel shell's
  // ShaderMaterial) has nothing this factory can tint, lift, or polish.
  // Return it unchanged: cloning would detach the rig's live uniform handles
  // (its per-frame uTime/uStr writes would land on a material nothing
  // renders), and caching that clone would strand it forever.
  if (!(src as THREE.MeshStandardMaterial).color) return src;
  // shapeKey: a mounted clone is shared only among meshes of one program
  // shape (material_program_shape_core.ts); single-shape callers (the far
  // bake) pass nothing.
  // matte partitions the key even on the low tier, where the Lambert
  // derivation ignores it: a matte and a non-matte def sharing one source
  // material would mint two identical Lambert clones there. Accepted, since
  // no GLB is shared across matte and non-matte defs today, and keying on
  // the derivation INPUTS keeps the key honest if the derivation changes.
  // authored partitions it too, and that one IS load-bearing on a shared GLB:
  // mob_wolf (authoredAtlas) and form_ghost_wolf (never flagged) both load
  // wolf_basic.glb and reach here with the same source uuid. Without the
  // suffix, whichever derived first would hand its Lambert clone to the
  // other, and the low-tier emissiveMap would land on a player form
  // (tests/tinted_material.test.ts pins the partition).
  const key = `${src.uuid}|${tint ?? 'n'}|${tint === null ? 0 : strength}|${GFX.standardMaterials ? 's' : 'l'}|${skinTex ? skinTex.uuid : 'n'}|${emisTex ? emisTex.uuid : 'n'}|${role}|${mount}|${shapeKey}|${selfIllumination}|${envMapIntensity ?? 'n'}|${matte ? 'm' : 'n'}|${authored ? 'a' : 'n'}|${envSheen ?? 'n'}|${rim ? 'r' : 'n'}`;
  const build = () =>
    buildTintedClone(
      src as THREE.MeshStandardMaterial,
      tint,
      strength,
      skinTex,
      emisTex,
      role,
      selfIllumination,
      envMapIntensity,
      matte,
      authored,
      envSheen,
      rim,
    );
  if (claims) {
    if (claims.has(key)) {
      // This lease already claimed the key (the same source material on an
      // earlier mesh of the sweep): serve the held clone without a second
      // claim, keeping claims and releases exactly paired per lease.
      const held = matCache.peek(key);
      if (held) return held;
    }
    claims.add(key);
    return matCache.claim(key, build);
  }
  // Leaseless: share the memo and stay warm, but hold no claim (claim then
  // release parks the entry at the idle tail). Every production mount path
  // leases; see TintedMaterialClaims.
  const mat = matCache.claim(key, build);
  matCache.release(key);
  return mat;
}

/** The tinted-clone derivation: a pure function of its arguments plus the
 *  static graphics tier, which is why an evicted cache entry rebuilds
 *  identically on the next request (see tinted_material_cache_core.ts). */
function buildTintedClone(
  s: THREE.MeshStandardMaterial,
  tint: number | null,
  strength: number,
  skinTex: THREE.Texture | null,
  emisTex: THREE.Texture | null,
  role: MaterialRole,
  selfIllumination: number,
  envMapIntensity?: number,
  matte = false,
  authored = false,
  envSheen?: number,
  rim = true,
): THREE.Material {
  const src: THREE.Material = s;
  let mat: THREE.MeshStandardMaterial | THREE.MeshLambertMaterial | THREE.MeshBasicMaterial;
  if (GFX.standardMaterials) {
    mat = s.clone();
    // The clone dropped any dye hook recolored() attached (clone keeps
    // userData, not onBeforeCompile), put the outfit colorway back before the
    // rim/detail layers compose over it.
    const dyeSpec = (mat.userData as { armorDye?: ArmorDyeSpec }).armorDye;
    if (dyeSpec) attachArmorDye(mat, dyeSpec);
    if (rim) addRimGlow(mat); // dungeon silhouette rim (uRimBoost contract)
    attachGloamClimb(mat); // dormant on every body but one in Gloamveil (gloam_climb.ts)
    // The skeletons and the necromancer share a `Glow` eye material authored
    // at strength 1, whose two tints straddled the old bloom threshold on luma
    // weights alone: the yellow pair (0.907) lit up, the cyan pair (0.842)
    // never did. Pin both to the glow band so a skull reads the same way
    // whatever color its eyes are. Case is load-bearing here: the weapons'
    // `weapons_glow` ships at strength 1.5, already over the line, and
    // weapon_vfx.ts animates its intensity per frame.
    if (mat.name.includes('Glow')) mat.emissiveIntensity = EMISSIVE_GLOW;
    // Cloth-named and armor-metal-named rig materials (paladin_metallic) take
    // the shared surface-detail layer at LOW strength in OBJECT space (rigs
    // animate; a world projection swims). Class-body/skin atlases and 'Glow'
    // materials never match (riggedWornFamilyFor's allowlist has no fallback).
    applyRiggedWornDetail(mat);
  } else {
    if ((src as THREE.MeshBasicMaterial).isMeshBasicMaterial) {
      // Armour materials are always MeshStandardMaterial (the KayKit atlases),
      // so armorDyeFallbackHex never applies here; a Basic armour material
      // would silently lose its outfit colorway on low tier exactly like the
      // bug this file's dye fallback exists to fix.
      mat = (src as THREE.MeshBasicMaterial).clone();
    } else {
      // low tier: Lambert with the same texture map (no PBR, no rim). An
      // active outfit colorway has no shader here to dye it (see recolored's
      // armorDyeFallbackHex comment), so a flat, value-normalized multiply
      // stands in for the zone-selective dye: a rougher result, but visible,
      // where the alternative was invisible.
      const armorDyeFallbackHex = (s.userData as { armorDyeFallbackHex?: number })
        .armorDyeFallbackHex;
      mat = new THREE.MeshLambertMaterial({
        // The name survives the tier swap: the eye glow finds a rig's self-lit iris by it.
        name: s.name,
        map: s.map ?? null,
        color:
          armorDyeFallbackHex !== undefined
            ? new THREE.Color(armorDyeFallbackHex)
            : s.color
              ? s.color.clone()
              : new THREE.Color(0xffffff),
        vertexColors: s.vertexColors,
        transparent: s.transparent,
        opacity: s.opacity,
        side: s.side,
        // Blend state, not shading: a decal that needs a depth bias and no
        // depth write needs them on EVERY tier. Rebuilding the material from
        // scratch used to drop both, so the stubble decal would have z-fought
        // the face it sits on for anyone on low graphics.
        depthWrite: s.depthWrite,
        alphaTest: s.alphaTest,
        polygonOffset: s.polygonOffset,
        polygonOffsetFactor: s.polygonOffsetFactor,
        polygonOffsetUnits: s.polygonOffsetUnits,
      });
      attachGloamClimb(mat); // the Lambert tier's only layer: same climb, no rim
    }
  }
  if (tint !== null) {
    // subtle pull toward the template color: hard multiplies turn the
    // hand-painted textures muddy
    mat.color.lerp(tintScratch.set(tint), strength);
  }
  if (skinTex) mat.map = skinTex; // alternate body atlas, same UVs as the default
  // Emissive glow map (mech epics): standard tier only - Lambert/Basic don't
  // glow, and adding a map where none existed needs a shader recompile.
  if (emisTex && GFX.standardMaterials) {
    const sm = mat as THREE.MeshStandardMaterial;
    sm.emissiveMap = emisTex;
    sm.emissive = new THREE.Color(0xffffff);
    sm.emissiveIntensity = 1.0;
    sm.needsUpdate = true;
  }
  if (role === 'weapon') {
    // The polish is authored for the KayKit kit palettes. An authored surface
    // (manifest AUTHORED_HELD_MODELS: a Tripo or Blender atlas that already
    // carries its own shading) keeps its response as shipped: on it the same
    // cream lift, gloss clamp, and emissive floor read as a flat grey film
    // over the texture.
    if (!authored) applyWeaponMaterialPolish(mat);
  } else if ((mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
    // Body/armor: clamp the authored roughness into a matte cloth/leather band.
    // Some kit materials ship near-zero roughness (reads wet/plastic under the
    // key light) and others at 1.0 (dead flat); the band keeps every character
    // in one coherent painted-surface response without touching metalness.
    const std = mat as THREE.MeshStandardMaterial;
    if (matte) {
      // VisualDef.matte: fully diffuse. Zero the metalness AND drop both PBR
      // response maps: the scalars only multiply the sampled texels, so a
      // metallic or low-roughness texel would re-gloss the body under the
      // scalar-only form.
      std.metalness = 0;
      std.roughness = 1;
      std.metalnessMap = null;
      std.roughnessMap = null;
    } else {
      std.roughness = Math.min(Math.max(std.roughness, 0.55), 0.9);
    }
    if (selfIllumination > 0 && std.map && !std.emissiveMap) {
      std.emissiveMap = std.map;
      // The lift follows the albedo the def asked for: a tinted body (the
      // Bone Spike's ember recolour) glows in its tinted colour, since a
      // white lift would add the atlas's own hue back and wash the recolour
      // out; an untinted body keeps the white, atlas-scaled lift it always had.
      if (tint !== null) std.emissive.copy(mat.color);
      else std.emissive.set(0xffffff);
      std.emissiveIntensity = selfIllumination;
      std.needsUpdate = true;
    }
    if (envMapIntensity !== undefined) std.envMapIntensity = envMapIntensity;
    if (envSheen !== undefined) applyEnvSheen(std, envSheen);
  }
  if (!GFX.standardMaterials) applyLowReadabilityLift(mat, role, authored, selfIllumination);
  return mat;
}

function tintFor(def: VisualDef, entityColor: number): number | null {
  if (def.tint === undefined) return null;
  return def.tint === 'entity' ? entityColor : def.tint;
}

/** Original materials for a same-kind compile twin; never a prior atlas tint. */
export function characterSourceMaterials(mesh: THREE.Mesh): THREE.Material | THREE.Material[] {
  return sourceMaterials.get(mesh) ?? mesh.material;
}

/** Swap every mesh material in an assembled clone for the shared tinted
 *  (and tier-appropriate) variant. Returns nothing, mutates the clone. Pass
 *  the owning visual's `claims` lease so every mounted cache entry stays
 *  pinned against eviction until the visual releases it (see
 *  TintedMaterialClaims). */
export function applyMaterials(
  root: THREE.Object3D,
  def: VisualDef,
  entityColor: number,
  skinTex: THREE.Texture | null = null,
  emisTex: THREE.Texture | null = null,
  claims: TintedMaterialClaims | null = null,
): void {
  const tint = tintFor(def, entityColor);
  const strength = def.tintStrength ?? DEFAULT_TINT_STRENGTH;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    // Weapon-skin VFX rigs own their ShaderMaterials, and a skinned weapon's
    // payload materials are per-instance clones the VFX emissive derive mutates
    // and restores. Tinting either (or re-deriving them from the shared cache
    // on a body-skin change) corrupts live handles, so both stay untouched.
    if (mesh.userData.weaponVfxMesh || mesh.userData.weaponSkinIsolated) return;
    // The class halo's shared additive material must never be re-mapped or
    // tinted (visual.ts adds it after the constructor's applyMaterials for the
    // same reason); a skin or weapon swap re-running this sweep used to wash
    // the golden ring toward the body tint until relog.
    if (mesh.name === 'class_halo') return;
    // Always derive a skin/material variant from the assembled model's source
    // material. Reusing the last applied variant would retain its alternate map
    // when skin 0 asks to restore the embedded default texture.
    const source = sourceMaterials.get(mesh) ?? mesh.material;
    sourceMaterials.set(mesh, source);
    const role: MaterialRole = mesh.userData.weaponMesh ? 'weapon' : 'body';
    const materialTint = role === 'weapon' ? null : tint;
    // An authored surface: the def says so for the body atlas, attachProp
    // tagged it for an AUTHORED_HELD_MODELS prop.
    const authored =
      role === 'weapon' ? mesh.userData.authoredSurface === true : (def.authoredAtlas ?? false);
    // a flat held plate (attachProp tagged it) carries no silhouette rim
    const rim = !(role === 'weapon' && mesh.userData.rimless === true);
    // skin/emissive override only touches the character's own atlas meshes, not
    // weapons (and on a WOC body only its skinned body nodes: skinAtlasTarget)
    const atlasTarget = mesh.userData.skinAtlasTarget ?? mesh.userData.bodyMesh;
    const sk = skinTex && atlasTarget ? skinTex : null;
    const em = emisTex && atlasTarget ? emisTex : null;
    const shapeKey = meshProgramShapeKey(mesh);
    if (Array.isArray(source)) {
      mesh.material = source.map((m) =>
        tintedMaterial(
          m,
          materialTint,
          strength,
          sk,
          em,
          role,
          claims,
          'rig',
          shapeKey,
          role === 'body' ? (def.selfIllumination ?? 0) : 0,
          role === 'body' ? def.envMapIntensity : undefined,
          role === 'body' && (def.matte ?? false),
          authored,
          role === 'body' ? def.envSheen : undefined,
          rim,
        ),
      );
    } else {
      mesh.material = tintedMaterial(
        source,
        materialTint,
        strength,
        sk,
        em,
        role,
        claims,
        'rig',
        shapeKey,
        role === 'body' ? (def.selfIllumination ?? 0) : 0,
        role === 'body' ? def.envMapIntensity : undefined,
        role === 'body' && (def.matte ?? false),
        authored,
        role === 'body' ? def.envSheen : undefined,
        rim,
      );
    }
    attachSharedDepthMaterials(mesh, mesh.material);
  });
}

/** Tint (and, since the materials are keyed 1:1 with `isBody`, skin) the far
 *  LOD's baked source materials. `isBody` mirrors applyMaterials' own gate: a
 *  skin/emissive atlas only ever replaces the character's own body texture,
 *  never a baked-in weapon's (the far mesh includes the class default weapon
 *  geometry too, see PreparedVisual.idleSrcMats), so the override is applied
 *  per material rather than uniformly across the whole baked set. */
export function tintedFarMaterials(
  def: VisualDef,
  entityColor: number,
  srcMats: THREE.Material[],
  isBody: boolean[],
  skinTex: THREE.Texture | null = null,
  emisTex: THREE.Texture | null = null,
  claims: TintedMaterialClaims | null = null,
): THREE.Material[] {
  const tint = tintFor(def, entityColor);
  const strength = def.tintStrength ?? DEFAULT_TINT_STRENGTH;
  return srcMats.map((m, i) =>
    tintedMaterial(
      m,
      tint,
      strength,
      isBody[i] ? skinTex : null,
      isBody[i] ? emisTex : null,
      'body',
      claims,
      'far',
      // One baked mesh per far LOD, so there is exactly one shape here and
      // nothing to partition. Deliberate, not an omission.
      '',
      isBody[i] ? (def.selfIllumination ?? 0) : 0,
      isBody[i] ? def.envMapIntensity : undefined,
      isBody[i] && (def.matte ?? false),
      isBody[i] && (def.authoredAtlas ?? false),
      isBody[i] ? def.envSheen : undefined,
    ),
  );
}

// ---------------------------------------------------------------------------
// Per-key prepared data: normalization transform + baked idle-pose geometry
// ---------------------------------------------------------------------------

export interface PreparedVisual {
  key: string;
  def: VisualDef;
  /** uniform scale that brings the asset to def.height world units */
  normScale: number;
  /** lifts feet (or hover gap) onto the pivot plane, post-scale */
  yOffset: number;
  /** clip name -> clip, resolved from the source gltf */
  clips: Map<string, THREE.AnimationClip>;
  /** static idle-pose geometry in normalized space (far LOD + shadow proxy); null
   *  for a WOC key, whose far LOD is baked per body (woc_far_bake.ts) */
  idleGeo: THREE.BufferGeometry | null;
  /** caster-only idle-pose geometry for the mid-distance shadow proxy; for a WOC
   *  key its shadow stand-in (woc_shadow_stand_in.ts), null on a tier that casts none */
  shadowGeo: THREE.BufferGeometry | null;
  /** source materials aligned with idleGeo groups */
  idleSrcMats: THREE.Material[];
  /** parallel to idleSrcMats: whether that material belongs to the
   *  character's own body (vs. a baked-in weapon), the same distinction
   *  applyMaterials uses to gate the skin/emissive override */
  idleSrcIsBody: boolean[];
  /** click-capsule radius in world units (from measured XZ body extents —
   *  long/wide creatures like wolves need far more than a humanoid sliver) */
  clickRadius: number;
}

const prepared = new Map<string, PreparedVisual>();

/** Drop profile-derived character templates/materials while retaining loaded
 *  source assets. The tinted-material cache resets rather than clears: idle
 *  clones dispose now, and any clone a not-yet-torn-down visual still mounts
 *  is retired to dispose on that visual's release instead of leaking (see
 *  tinted_material_cache_core.ts). In the graphics-rebuild flow every visual
 *  is already disposed before this runs, so normally everything disposes
 *  here. */
export function resetCharacterProfileCaches(): void {
  // a race body's tucked kits belong to the prepared scene being dropped
  for (const [url, root] of optimizedSceneCache) {
    if (parseWocRaceBodyUrl(url)) releaseWocRaceConform(root);
  }
  optimizedSceneCache.clear();
  matCache.reset();
  clearSharedDepthMaterials();
  clearIdleWocHeadMerges();
  clearIdleWocArmorMerges();
  prepared.clear();
}

// The two paladin attack clips synthesized at prepare time rather than baked
// into a GLB, keyed to the source clip each derives from. Both the classic and
// the modular paladin play them (the modular def mirrors the class clip map),
// so prepareVisual synthesizes for both keys, and the modular clip-resolution
// test resolves these names through their sources.
export const PALADIN_SYNTHESIZED_CLIP_SOURCES: Readonly<Record<string, string>> = {
  [PALADIN_TEMPLARS_VERDICT_CLIP]: '2H_Melee_Attack_Chop',
  [PALADIN_BASTION_SWEEP_CLIP]: '1H_Melee_Attack_Slice_Diagonal',
};

/** Every visual key whose clip map names the synthesized paladin clips: the
 *  classic and modular paladin, plus the Drowned Temple's paladin Reflection
 *  (manifest.ts copies the class def, attackByAbility included). */
export function synthesizesPaladinClips(key: string): boolean {
  return (
    key === 'player_paladin' ||
    key === modularVisualKey('paladin') ||
    key === 'temple_reflection_paladin'
  );
}

/** Test-only observation window into the shared tinted-material cache. */
export const tintedMaterialInternalsForTest = {
  cacheSize: (): number => matCache.size,
  cacheIdleSize: (): number => matCache.idleSize,
};

export function prepareVisual(key: string): PreparedVisual {
  const hit = prepared.get(key);
  if (hit) return hit;
  const def = VISUALS[key];
  if (!def) throw new Error(`unknown visual key: ${key}`);
  const gltf = resolvedGltf(def.url);

  const clips = new Map<string, THREE.AnimationClip>();
  for (const clip of gltf.animations) clips.set(clip.name, clip);
  for (const url of def.animUrls ?? []) {
    for (const clip of resolvedGltf(url).animations) clips.set(clip.name, clip);
  }
  // The modular paladin and the paladin Reflection mirror the classic clip map
  // (attackByAbility includes the synthesized Verdict and Sweep names), so they
  // need the same synthesis: the modular animUrls lead with the class GLB, and
  // the Reflection draws the class GLB itself, which supplies both sources.
  // The WOC paladin body ships its own vocabulary and no KayKit source clips:
  // the synthesis is the KayKit paladin's (and its derivatives').
  if (synthesizesPaladinClips(key) && !def.wocCharacter) {
    const verdictBase = clips.get(PALADIN_SYNTHESIZED_CLIP_SOURCES[PALADIN_TEMPLARS_VERDICT_CLIP]);
    if (!verdictBase) throw new Error('Paladin Templar Verdict requires 2H_Melee_Attack_Chop');
    clips.set(PALADIN_TEMPLARS_VERDICT_CLIP, createPaladinTemplarsVerdictClip(verdictBase));
    const sweepBase = clips.get(PALADIN_SYNTHESIZED_CLIP_SOURCES[PALADIN_BASTION_SWEEP_CLIP]);
    if (!sweepBase) {
      throw new Error('Paladin Bastion Sweep requires 1H_Melee_Attack_Slice_Diagonal');
    }
    clips.set(PALADIN_BASTION_SWEEP_CLIP, createPaladinBastionSweepClip(sweepBase));
  }

  applyClipTrackDrops(clips, def.clipTrackDrops);
  applyClipPositionDrops(clips, def.clipPositionDrops);
  // These prepared gestures use KayKit axes and cannot bind to the WOC rig.
  if (def.wocCharacter) {
    prepareWocSitClips(def.wocCharacter.fit, clips, gltf.scene);
  } else {
    prepareWarriorAbilityClips(key, clips, def.clips.attackByAbility);
    prepareWarriorActionFallbacks(key, clips, gltf.scene);
  }
  // Self-guarded on the KayKit arm bone: a no-op on a rig without it.
  prepareShardpikeThrowClip(key, clips, gltf.scene, def.clips.idle);
  // Pose a throwaway clone mid-idle, measure it, and bake the static mesh. No
  // face decals on a modular throwaway: the flatten drops them (farBakeMeshes),
  // and the default look's scalp decal would otherwise be minted and thrown
  // away per modular key, on the far crossing that first prepares the key.
  // A WOC body is measured bare (wocArmor: []), and bare is all the key bakes of it:
  // its far LOD is baked per body from what it wears (woc_far_bake.ts, which holds the
  // worn files), so the key owns only the shadow stand-in below. Its far level is
  // what that freezes (the measure reads every vertex either way).
  const temp = assembleModel(def, null, null, null, {
    skipDecals: true,
    wocArmor: [],
    wocLod: WOC_FAR_BAKE_LOD,
  });
  const idle = clips.get(def.clips.idle);
  if (idle) {
    const mixer = new THREE.AnimationMixer(temp);
    mixer.clipAction(idle).play();
    mixer.update(Math.min(0.5, idle.duration * 0.5));
    temp.updateMatrixWorld(true);
    temp.traverse((o) => {
      const sm = o as THREE.SkinnedMesh;
      if (sm.isSkinnedMesh) sm.skeleton.update();
    });
    mixer.stopAllAction();
    mixer.uncacheRoot(temp);
  } else {
    temp.updateMatrixWorld(true);
  }

  // A WOC modular body is measured as its canonical anatomy: the skinned body
  // with every armor piece hidden, up to the pinned crown of its fit
  // (WOC_ANATOMY_TOP, applied to the bounds below), and at REST: the mixer's
  // stop above put the rig's own transforms back, and the world update just
  // below reads them. The base file ends at the
  // neck (its head is a streamed pack, hung hidden until its look draws), so
  // the body alone would size the character to its neck and stretch it a fifth
  // too tall; measuring a hung head or the worn kit would let a hairstyle or a
  // tall helm shrink the whole body. The anatomy stays dressed for the
  // shadow stand-in below, which is that same anatomy.
  const wocParts = def.wocCharacter ? resolveWocPartNodes(temp, def.wocCharacter) : null;
  if (def.wocCharacter && wocParts) {
    applyWocPartVisibility(wocParts, def.wocCharacter, wocAnatomyParts(def.wocCharacter));
    temp.updateMatrixWorld(true);
  }
  // body bounds from the skinned meshes only (weapons would skew the height);
  // a WOC body also counts its rigid anatomy parts, never a held prop
  const bounds = new THREE.Box3();
  const local = new THREE.Box3();
  const v = new THREE.Vector3();
  temp.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !meshChainVisible(mesh, temp)) return;
    const sm = mesh as unknown as THREE.SkinnedMesh;
    if (!sm.isSkinnedMesh && !(def.wocCharacter && !mesh.userData.weaponMesh)) return;
    const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!pos) return;
    // The posed centre in the mesh's own space too: the cull sphere's centre
    // (skinned_cull_bounds.ts; a quantized rig's geometry centre is not it).
    local.makeEmpty();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      if (sm.isSkinnedMesh) sm.applyBoneTransform(i, v);
      local.expandByPoint(v);
      v.applyMatrix4(mesh.matrixWorld);
      bounds.expandByPoint(v);
    }
    if (!local.isEmpty()) notePosedCullCentre(sm.geometry, local.getCenter(v));
  });
  // where the bare body ends: the stand-in's head starts there (woc_shadow_stand_in.ts)
  const wocNeckTop = bounds.max.y;
  if (def.wocCharacter && !bounds.isEmpty()) {
    bounds.max.y = Math.max(bounds.max.y, WOC_ANATOMY_TOP[def.wocCharacter.fit]);
  }
  // Non-skinned models (procedural form GLBs animated by node transforms, with no
  // skeleton — e.g. the chicken-cow Travel Form) contribute no skinned meshes, so
  // the pass above leaves bounds empty; rawHeight then collapses to 1e-3 and
  // normScale explodes (~1500x), rendering the form off-screen/invisible. Fall back
  // to the plain posed mesh geometry. Only triggers when there are zero skinned
  // meshes, so skinned creatures/players are unaffected.
  if (bounds.isEmpty()) {
    temp.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (
        !mesh.isMesh ||
        (mesh as unknown as THREE.SkinnedMesh).isSkinnedMesh ||
        !meshChainVisible(mesh, temp)
      )
        return;
      const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
      if (!pos) return;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        v.applyMatrix4(mesh.matrixWorld);
        bounds.expandByPoint(v);
      }
    });
  }
  const rawHeight = Math.max(1e-3, bounds.max.y - bounds.min.y);
  const normScale = def.height / rawHeight;
  const yOffset = (def.hover ?? 0) - bounds.min.y * normScale;
  const clickRadius = resolveClickRadius(
    def,
    Math.max(bounds.max.x, -bounds.min.x, bounds.max.z, -bounds.min.z),
    normScale,
  );

  const norm = new THREE.Matrix4()
    .makeTranslation(0, yOffset, 0)
    .multiply(new THREE.Matrix4().makeRotationY(def.yaw ?? 0))
    .multiply(new THREE.Matrix4().makeScale(normScale, normScale, normScale));

  let geo: THREE.BufferGeometry | null = null;
  let shadowGeo: THREE.BufferGeometry | null = null;
  let mats: THREE.Material[] = [];
  let isBody: boolean[] = [];
  if (def.wocCharacter) {
    // A WOC key bakes NO far mesh: a body's far LOD is its own look's (woc_far_bake.ts),
    // and the key's bare one was a mesh no body ever drew. The key owns the shadow
    // stand-in instead: what its bodies cast in the proxy band until their own far bake
    // exists (far_lod_reveal_core.ts shadowStandInShown), on the tiers that cast at all.
    // The measure above left the rig at rest; the stand-in poses it mid-idle again.
    if (GFX.dynamicShadows) {
      shadowGeo = bakeWocShadowStandIn(
        temp,
        composedFarMeshes(temp).filter(characterMeshCastsShadow),
        idle,
        norm,
        wocNeckTop,
        WOC_ANATOMY_TOP[def.wocCharacter.fit],
      );
    }
  } else {
    const farMeshes = farBakeMeshes(temp);
    const baked = bakeStaticPose(norm, farMeshes);
    ({ geo, mats, isBody } = baked);
    const shadowMeshes = farMeshes.filter(characterMeshCastsShadow);
    shadowGeo =
      shadowMeshes.length === farMeshes.length ? geo : bakeStaticPose(norm, shadowMeshes).geo;
  }
  // The throwaway retained a variant when the def is modular (assembleModular
  // retains every clone it makes). It exists only to be measured and flattened,
  // so give it back rather than pinning one part set per modular key forever
  // and reading the live count one high.
  releaseModularVariant(temp);

  const prep: PreparedVisual = {
    key,
    def,
    normScale,
    yOffset,
    clips,
    idleGeo: geo,
    shadowGeo,
    idleSrcMats: mats,
    idleSrcIsBody: isBody,
    clickRadius,
  };
  prepared.set(key, prep);
  return prep;
}

/** A composed body's baked far LOD: the same single-draw idle-pose mesh
 *  prepareVisual bakes for a fixed rig, but taken off THIS part set.
 *
 *  It carries no materials. The geometry is shared by every character with this
 *  part set while the COLOURS are per character, so group N is resolved against
 *  the character's own `userData.farMaterials[N]`: captured in assembleModular
 *  off a clone of the same variant walked by the same filter, which is what
 *  makes the two orders one list. Resolving by material NAME could not promise
 *  that: `mod_skin` is on both the head and the mouth's lip body, so a
 *  first-wins lookup could paint a whole distant body in lipstick. */
export interface ModularFarBake {
  geo: THREE.BufferGeometry;
  /** One entry per geometry group: whether that group is the character's own
   *  body, the distinction applyMaterials uses to gate the skin override. */
  isBody: boolean[];
  /** One entry per geometry group: the index, in the `composedFarMeshes` walk,
   *  of the source mesh it draws. That walk is the one assembleModular captured
   *  `userData.farMaterials` from, so this is how a character resolves a group
   *  against its OWN materials once several meshes share a group. */
  slots: number[];
}

/** An already-minted far bake for this key + look, or null (WITHOUT baking).
 *  The cheap arm of the budgeted far path: a character whose part set was
 *  already baked (by anyone sharing the look) assembles its far mesh for the
 *  cost of the material tint alone, so only genuinely new part sets compete
 *  for the per-frame bake budget below. Never mints a variant: a peek that
 *  composed would be the cost it exists to avoid. */
export function peekModularFarBake(key: string, look: ModularLook): ModularFarBake | null {
  const def = VISUALS[key];
  if (!def?.modular) return null;
  const entry = modularVariantCache.get(
    modularVariantKey(def.url, modularPartNames(look.app, look.worn)),
  );
  return entry?.far ?? null;
}

// The composed far bake is real synchronous work (a full compose, a mixer
// step, a static rebake), and setFar drives it on the crossing EDGE, so a
// camera riding away from a capital used to flip every composed peer to far in
// one frame and pay for every distinct unbaked part set in that frame. The
// budget spreads the mint: at most one bake per window, everyone else stays
// articulated (correct, just not yet cheap) and retries from their per-frame
// update until a slot frees. Cached bakes bypass it entirely via the peek
// above, so a crowd sharing looks drains in a frame or two.
let lastFarBakeAtMs = Number.NEGATIVE_INFINITY;
/** One bake per ~2 frames at 60 Hz: long enough that a burst cannot own a
 *  frame, short enough that a 20-look crowd finishes inside a second. */
const FAR_BAKE_MIN_INTERVAL_MS = 30;

/** Claim the current bake slot, or false to retry next frame. */
export function takeFarBakeBudget(): boolean {
  const now = performance.now();
  if (now - lastFarBakeAtMs < FAR_BAKE_MIN_INTERVAL_MS) return false;
  lastFarBakeAtMs = now;
  return true;
}

/**
 * The far-LOD bake for a COMPOSED body, minted once per part set.
 *
 * WHY THIS EXISTS. prepareVisual bakes one idle-pose mesh per visual KEY, from
 * `assembleModel(def)` with no look, which falls through to DEFAULT_LOOK. That
 * was harmless while only the local player composed, because the local player
 * never crosses into the far band. Peers do, constantly: the band starts around
 * 58yd and pulls IN toward ~35yd exactly when a crowd makes it matter. Without
 * this, every composed peer changed gender, hair and outfit as they crossed it.
 *
 * WHAT IT SHARES AND WHAT IT DOES NOT. The geometry is keyed by part set, so a
 * hundred players in a hundred colourways with the same haircut share one baked
 * mesh; the materials are resolved per character from their own composed body.
 * Face and body SLIDERS are therefore not in the silhouette: two characters
 * with the same parts and different cheekbones bake to one mesh. That is a
 * millimetre of jaw at 35+ yards, against a per-slider mesh being a cache keyed
 * on a continuous input (the reason the face is morphs at all; see applyMorphs).
 *
 * Returns null for a non-modular def, or a look that bakes to nothing.
 */
export function modularFarBake(key: string, look: ModularLook): ModularFarBake | null {
  const prep = prepareVisual(key);
  const def = prep.def;
  if (!def.modular) return null;
  const variant = modularVariant(def.url, modularPartNames(look.app, look.worn));
  if (variant.far) return variant.far;

  // Pose a throwaway composed clone mid-idle and bake it, exactly as
  // prepareVisual does for a fixed rig. The clone is released immediately: it
  // exists only to be flattened, and holding a ref would pin the part set.
  // No face decals: the flatten drops them (composedFarMeshes), and building
  // them here cost a whole synchronous decal-map mint per unseen style on the
  // per-frame far crossing (production 2026-08-19: 186 ms in one frame).
  const temp = assembleModular(def, look, null, null, { skipDecals: true });
  const idle = prep.clips.get(def.clips.idle);
  if (idle) {
    const mixer = new THREE.AnimationMixer(temp);
    mixer.clipAction(idle).play();
    mixer.update(Math.min(0.5, idle.duration * 0.5));
    temp.updateMatrixWorld(true);
    temp.traverse((o) => {
      const sm = o as THREE.SkinnedMesh;
      if (sm.isSkinnedMesh) sm.skeleton.update();
    });
    mixer.stopAllAction();
    mixer.uncacheRoot(temp);
  } else {
    temp.updateMatrixWorld(true);
  }
  // The SAME normalization the key's near model is placed with (modelWrap reads
  // prep.normScale/yOffset/yaw), so the far mesh lands in the identical spot and
  // the swap is a change of detail rather than of pose.
  const norm = new THREE.Matrix4()
    .makeTranslation(0, prep.yOffset, 0)
    .multiply(new THREE.Matrix4().makeRotationY(def.yaw ?? 0))
    .multiply(new THREE.Matrix4().makeScale(prep.normScale, prep.normScale, prep.normScale));
  const { geo, isBody, slots } = bakeStaticPose(
    norm,
    composedFarMeshes(temp),
    composedFarBakeGroupKey,
  );
  // Pin the entry across the handover. Giving the throwaway's ref back can drop
  // this variant to zero live clones, and a release at zero sweeps: without the
  // pin the sweep could evict the very entry the bake is about to be written to,
  // leaving the bake attached to an orphan (never cached, never freed). Pinning
  // first keeps refs above zero through the release, so no sweep runs, and the
  // unpin below leaves the entry idle for the next sweep to judge normally.
  variant.refs++;
  releaseModularVariant(temp);
  variant.far = geo ? { geo, isBody, slots } : null;
  variant.refs--;
  return variant.far;
}

/** Tag an attached face decal so the far-LOD passes skip it. Decals vary WITHIN
 *  a part set (buzz and bald pick the same nodes; the decal is the only thing
 *  that tells them apart), so counting them would break the one guarantee the
 *  far bake rests on: that the bake's group order and the character's captured
 *  material order are the same list. They are also face detail nobody can see
 *  from 35 yards. */
function markFaceDecal(decal: THREE.Object3D): void {
  decal.userData.faceDecal = true;
  decal.traverse((o) => {
    o.userData.faceDecal = true;
  });
}

/** The meshes a far-LOD bake flattens, in traversal order. Face decals are out
 *  (they vary WITHIN a part set: buzz and bald pick the same nodes and only the
 *  decal tells them apart, so counting them would break the order guarantee),
 *  as is anything hidden or without positions.
 *
 *  This arm keeps held props, and prepareVisual's fixed-rig bake is its only
 *  caller: that bake reads its materials back out of the SAME walk, so it is
 *  self-consistent whatever it collects, and weapons are gameplay-readable
 *  silhouettes worth carrying into the distance. */
function farBakeMeshes(root: THREE.Object3D): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData.faceDecal) return;
    // An authored opt-out (glTF node extras `farBake: false`): a translucent,
    // vertex-alpha part (Morthen's soul smoke) has no faithful frozen form, since the
    // bake keeps no vertex colour; far away it is dropped, not drawn as a dark shell.
    if (mesh.userData.farBake === false) return;
    if (!meshChainVisible(mesh, root)) return;
    if (!mesh.geometry?.getAttribute('position')) return;
    out.push(mesh);
  });
  return out;
}

/** The meshes a COMPOSED far-LOD bake flattens: farBakeMeshes minus held props.
 *
 *  ONE function, called from two places on purpose: modularFarBake walks it to
 *  build the geometry groups, and assembleModular walks it to capture the
 *  matching material slots. Two hand-written traversals that had to agree would
 *  be a silent mis-colouring the day one of them changed.
 *
 *  Props are dropped rather than merely ordered around because the composed bake
 *  is shared by PART SET and a part set says nothing about what anyone is
 *  holding: modularFarBake composes its throwaway with no weapon ids, so its
 *  temp wears the class default while the characters resolving materials
 *  against it wear whatever they equipped. Keeping props would mean baking one
 *  player's sword into every peer who shares their haircut, on top of shifting
 *  every group after it. Exported for the test that pins the two walks to one
 *  list. */
export function composedFarMeshes(root: THREE.Object3D): THREE.Mesh[] {
  return farBakeMeshes(root).filter((mesh) => !mesh.userData.weaponMesh);
}

/** This composed body's far-LOD materials, one per bake GROUP.
 *
 *  `groupSlots` is the bake's slot map: group g draws the source mesh at index
 *  `groupSlots[g]` of the composed walk, which is the index this body captured
 *  its material under (assembleModular, off the SAME `composedFarMeshes` walk).
 *  The indirection is what lets `bakeStaticPose` coalesce several source meshes
 *  into one group without breaking that alignment.
 *
 *  Padded with a fallback so a mismatch can never leave a group without a
 *  material rather than mis-colouring one, and loud about it in dev: the pad is
 *  a fail-soft, and an out-of-range slot means the two walks have drifted and
 *  everything past the drift is drawing the wrong colour. */
export function farSourceMaterials(
  root: THREE.Object3D,
  groupSlots: readonly number[],
): THREE.Material[] {
  const captured = (root.userData.farMaterials as THREE.Material[] | undefined) ?? [];
  if (
    import.meta.env?.DEV &&
    captured.length > 0 &&
    groupSlots.some((slot) => slot < 0 || slot >= captured.length)
  ) {
    console.warn(
      `[modular] far bake reads slots up to ${Math.max(...groupSlots)}, the composed body captured ${captured.length}; the two far walks have drifted`,
    );
  }
  return groupSlots.map((slot) => captured[slot] ?? FAR_MATERIAL_FALLBACK);
}

const FAR_MATERIAL_FALLBACK = new THREE.MeshStandardMaterial();

function meshChainVisible(o: THREE.Object3D, stopAt: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = o;
  while (cur) {
    if (!cur.visible) return false;
    if (cur === stopAt) return true;
    cur = cur.parent;
  }
  return true;
}

// The posed static bake itself (and the group key every far bake starts from) lives in
// static_pose_bake.ts; the walks that feed it stay here, beside the materials they read.
export { bakeStaticPose, farBakeGroupKey, type StaticPoseBake } from './static_pose_bake';

/** The composed arm of farBakeGroupKey: the node-name partition on top of it. */
function composedFarBakeGroupKey(mesh: THREE.Mesh): string {
  return `${farBakeGroupKey(mesh)}|${modularMergePartition(mesh.name)}`;
}

/** Exported for the test rather than for a caller: both keys decide what shares
 *  a far-LOD draw, and getting either wrong paints a distant body in another
 *  slot's colours, silently. */
export const farBakeGroupKeysForTest = { farBakeGroupKey, composedFarBakeGroupKey };
