// The Smith's Heart (docs/design/raid/smith_heart.md): the raid's content.
// Mob templates with SKETCH kits (one or two readable mechanics each on the
// shared trash-kit engine, enough to walk the route and pull every fight), the
// spawn roster in route order, the gates and seals (instances/dungeon_gates.ts
// derives their states), the seal markers that carry the heart seal's colours
// and the portal's state (encounters/smith_heart/seal.ts, portal.ts), and the
// DungeonDef itself. The final boss fights in the Heart, a separate area of
// the same slot reached only through the seal's portal.
//
// EVERY mob here is a placeholder: its name is descriptive and provisional,
// its numbers are sketch numbers, and the body it draws is a borrowed model
// listed in render/characters/smith_heart_placeholder_looks.ts (the one list
// phase 2 replaces). Loot is deliberately not wired (design doc, "Loot hook").

import { THESSALY_POST } from '../encounters/smith_heart/breath_geometry';
import {
  BREATH_BODY_RADIUS,
  BREATH_DIFFICULTY,
  BREATH_THESSALY_NPC,
  BREATH_TUNING,
  breathWindTemplate,
} from '../encounters/smith_heart/breath_ids';
import { ISLE_CASTS, ISLE_MOBS } from '../encounters/smith_heart/breath_isle_ids';
import { COUNCIL_TUNING } from '../encounters/smith_heart/council_ids';
import { FINAL_BODY_RADIUS } from '../encounters/smith_heart/final_ids';
import {
  FINAL_ADD_MOBS,
  FINAL_PHASE_NAMES,
  FINAL_PHASES,
} from '../encounters/smith_heart/final_phase_ids';
import {
  HEAT_BODY_R,
  HEAT_GUARDIAN_SCALE,
  HEAT_HOME_FACING,
  HEAT_MOBS,
  HEAT_NAMES,
  HEAT_TUNING,
  wellTemplate,
} from '../encounters/smith_heart/heat_ids';
import {
  bladeTemplate,
  QUENCH_BODY_RADIUS,
  QUENCH_NAMES,
  QUENCH_TUNING,
} from '../encounters/smith_heart/quench_ids';
import type {
  DungeonDef,
  DungeonGateDef,
  DungeonObjectSpawn,
  DungeonSpawn,
  MobTemplate,
  NpcDef,
  TrashKitDef,
} from '../types';
import { NYTHRAXIS_HEROIC_COPPER } from './dungeon_difficulty';
import {
  BREATH,
  CLEFT,
  GALLERY_LANDINGS,
  HAMMER_PIT,
  HEART_BRIDGE_GATE,
  HEART_ROOM,
  HEART_TERRACE,
  HEARTH_WELL,
  QUARRY_PILLAR_SPOTS,
  QUENCH,
  QUENCH_BLADE_SPOTS,
  RING_PACK_DEGREES,
  RING_PACKS,
  ringPoint,
  SEAL_CRYSTAL,
  SLAB,
  SMITH_HEART_ANCHORS,
  SMITH_HEART_BOSS_SPOTS,
  type SmithHeartVein,
} from './smith_heart_layout';
import {
  SMITH_HEART_ESSENCE_ITEM,
  SMITH_HEART_ESSENCE_NPC,
  SMITH_HEART_ESSENCE_NPC_SPOT,
  SMITH_HEART_ESSENCE_QUEST,
} from './smith_heart_rewards';

export const SMITH_HEART_DUNGEON = 'smith_heart';

/** False while the raid is a phase 1 blockout: no overworld door is built
 *  (no door entity, jambs, terrain pad or cleared ring in a live world, so
 *  the shipped world and its parity goldens stay untouched) and only dev
 *  builds may enter, through /dev heart (encounters/smith_heart/entry.ts).
 *  Flip it when the raid ships (design doc, "Shipping checklist"). */
export const SMITH_HEART_PLAYABLE = false;

/** The four guardians and the final boss (template ids). */
export const SMITH_HEART_GUARDIANS: Readonly<Record<SmithHeartVein, string>> = {
  hammer: 'heart_hammer_guardian',
  breath: 'heart_breath_guardian',
  quench: 'heart_quench_guardian',
  heat: 'heart_heat_guardian',
};
export const SMITH_HEART_FINAL_BOSS = 'heart_masterless_strength';

/** The sketch-kit cast ids (uninterruptible: none is in a kick table). */
export const SMITH_HEART_CASTS = {
  hammerWrath: 'heart_mountains_wrath',
  breathGust: 'heart_bellows_gust',
  breathLance: 'heart_storm_lance',
  quenchBreath: 'heart_quenching_breath',
  galeBolt: 'heart_gale_bolt',
  rimeBolt: 'heart_rime_bolt',
  emberBolt: 'heart_ember_bolt',
} as const;

// ---- templates ---------------------------------------------------------------------

/** A raid trash melee body: elite, level 20, one swing cleave. */
function warder(
  id: string,
  name: string,
  cleave: string,
  color: number,
  scale: number,
): MobTemplate {
  return {
    id,
    name,
    minLevel: 20,
    maxLevel: 20,
    family: 'elemental',
    elite: true,
    hpBase: 250,
    hpPerLevel: 50,
    dmgBase: 20,
    dmgPerLevel: 4,
    attackSpeed: 2.4,
    armorPerLevel: 30,
    moveSpeed: 7.2,
    aggroRadius: 13,
    arcCleave: { every: 3, arcDeg: 100, range: 7, mult: 0.6, name: cleave },
    loot: [],
    scale,
    color,
  };
}

/** A raid trash caster: elite, level 20, one bolt on a cast bar. */
function caster(
  id: string,
  name: string,
  castId: string,
  boltName: string,
  school: 'nature' | 'frost' | 'fire',
  color: number,
): MobTemplate {
  return {
    id,
    name,
    minLevel: 20,
    maxLevel: 20,
    family: 'elemental',
    elite: true,
    hpBase: 180,
    hpPerLevel: 40,
    dmgBase: 14,
    dmgPerLevel: 3,
    attackSpeed: 2.2,
    armorPerLevel: 18,
    moveSpeed: 7,
    aggroRadius: 13,
    trashKit: {
      bolt: {
        castId,
        name: boltName,
        castTime: 2,
        every: 7,
        first: 3,
        school,
        range: 30,
        min: 110,
        max: 140,
      },
    },
    loot: [],
    scale: 1.3,
    color,
  };
}

/** A guardian or the final boss: a raid boss body at sketch numbers. */
function boss(id: string, name: string, hp: number, color: number, scale: number): MobTemplate {
  return {
    id,
    name,
    minLevel: 20,
    maxLevel: 20,
    family: 'elemental',
    elite: true,
    boss: true,
    hpBase: hp,
    hpPerLevel: 0,
    dmgBase: 40,
    dmgPerLevel: 8,
    attackSpeed: 2.6,
    armorPerLevel: 40,
    moveSpeed: 7,
    aggroRadius: 16,
    loot: [],
    scale,
    color,
    // The body stays in the raid after it is looted, until the instance is
    // torn down (mob/boss_corpse_hold.ts corpseStandsUntilTeardown): the
    // Masterless Strength's kneeling husk and the guardians' death poses are
    // part of the room, not a corpse that pops out four seconds after looting.
    corpseStandsInInstance: true,
  };
}

const C = SMITH_HEART_CASTS;

/** A Splinter of the Masterless Strength (encounters/smith_heart/
 *  final_adds.ts): an intermission's add, tanked, never controlled or slowed
 *  (its own signature moves it), clearly bigger than a player. Its health is
 *  the encounter's per tier (FINAL_PHASE_DIFFICULTY), set as it rises; its
 *  kit is the encounter's (none of it raises another body). */
function splinter(id: string, name: string, color: number, scale: number): MobTemplate {
  return {
    id,
    name,
    minLevel: 20,
    maxLevel: 20,
    family: 'elemental',
    elite: true,
    hpBase: 2000,
    hpPerLevel: 0,
    dmgBase: 34,
    dmgPerLevel: 6,
    attackSpeed: 2.2,
    armorPerLevel: 35,
    moveSpeed: 7,
    aggroRadius: 0,
    ccImmune: true,
    slowImmune: true,
    xpMult: 0,
    loot: [],
    scale,
    color,
  };
}

/** The Hammer Council's Mountain's Wrath declaration (encounter-driven: the
 *  council starts and lands it; the trash engine only reads its look). */
function councilWrath(
  castTime: number,
  min: number,
  max: number,
): NonNullable<TrashKitDef['nova']> {
  return {
    castId: C.hammerWrath,
    name: "Mountain's Wrath",
    castTime,
    every: 999,
    first: 999,
    school: 'physical',
    radius: COUNCIL_TUNING.wrathRadius,
    min,
    max,
    encounterDriven: true,
    // Arena-wide: the council draws its own floor (council_wrath_field.ts).
    ownFloor: true,
  };
}

export const SMITH_HEART_MOBS: Record<string, MobTemplate> = {
  // ---- trash -------------------------------------------------------------------
  heart_hammer_warder: {
    ...warder('heart_hammer_warder', 'Hammer Vein Warder', 'Stone Sweep', 0x8a6430, 2.04),
    // Slow stone: the pace its drawn run keeps its feet on the floor at
    // (tests/smith_heart_hammer_warder_body.test.ts).
    moveSpeed: 4.2,
    // Dormant until the raid reaches it (mob/dormant.ts): a heap of stone on its landing
    // that stands up over its Awaken clip (3.42 s, settled at 3.25) when a player comes
    // within its aggro radius, strikes it or pulls its pack, taking 95 percent less damage
    // until it is up.
    dormant: { riseSeconds: 3.4, ward: 0.95, auraName: 'Dormant' },
  },
  heart_ring_warder: warder('heart_ring_warder', 'Ring Forge Warder', 'Forge Sweep', 0x6a6460, 1.8),
  heart_breath_warder: warder(
    'heart_breath_warder',
    'Breath Vein Warder',
    'Gale Sweep',
    0x3f7f9f,
    1.6,
  ),
  heart_breath_caller: caster(
    'heart_breath_caller',
    'Breath Vein Caller',
    C.galeBolt,
    'Gale Bolt',
    'nature',
    0x5ab8e8,
  ),
  // The Islands of the Wind's adds (encounters/smith_heart/breath_isles.ts,
  // breath_isle_adds.ts; the 50 percent phase): their health is set as they
  // rise (ISLE_TIERS), every bar of theirs is encounter-driven. The first
  // isle: a warden and a mender (Mending Gale, kickable).
  [ISLE_MOBS.sentinel]: {
    ...warder(ISLE_MOBS.sentinel, 'Gale Sentinel', 'Gale Sweep', 0x4f9fc8, 1.9),
    aggroRadius: 10,
    xpMult: 0,
  },
  [ISLE_MOBS.mender]: {
    ...caster(ISLE_MOBS.mender, 'Gale Mender', C.galeBolt, 'Gale Bolt', 'nature', 0x8fe0ff),
    aggroRadius: 10,
    xpMult: 0,
    scale: 1.6,
  },
  // The second isle: the Gust Herald (Shoving Gale, a line of wind that
  // throws toward the rim) and the Riven Squall (it splits in two as it falls).
  [ISLE_MOBS.herald]: {
    ...caster(ISLE_MOBS.herald, 'Gust Herald', C.galeBolt, 'Gale Bolt', 'nature', 0x7fc8f0),
    aggroRadius: 10,
    xpMult: 0,
    scale: 1.75,
  },
  [ISLE_MOBS.squall]: {
    ...warder(ISLE_MOBS.squall, 'Riven Squall', 'Squall Rake', 0x6ab0d8, 1.75),
    aggroRadius: 10,
    xpMult: 0,
  },
  [ISLE_MOBS.fragment]: {
    ...warder(ISLE_MOBS.fragment, 'Squall Fragment', 'Squall Rake', 0x8cc8e8, 1.15),
    aggroRadius: 14,
    xpMult: 0,
    moveSpeed: 8,
    arcCleave: undefined,
  },
  // The third isle: the Squall Shieldbearer, its Squall Ward turning aside
  // every blow from the front (the encounter lays it: combat/front_ward.ts).
  [ISLE_MOBS.shieldbearer]: {
    ...warder(ISLE_MOBS.shieldbearer, 'Squall Shieldbearer', 'Shield Sweep', 0x3f86b8, 2.2),
    aggroRadius: 10,
    xpMult: 0,
    moveSpeed: 6,
  },
  // The Stillstone (the last isle of each side): the stone Captain Thessaly's
  // calm is bound into. Never hostile, never fights (the encounter holds it
  // and nothing can strike it); every player on its isle may click it (or
  // target it and press interact) to still the gale through it together, the
  // G3 use (mob/trash_kit/encounter_use.ts): ONE shared channel filling
  // faster the more channel it, a landed hit breaking only that player's
  // channel, locked while its isle's adds stand (KIT_USE_LOCKED_AURA), stilled
  // ONCE (KIT_USE_SPENT_AURA). Its literals are breath_isle_ids.ts
  // ISLE_MOBS.stillstone and ISLE_CASTS.still. The crystal is drawn by the
  // fight's own painter (render/smith_heart_fx/breath_isles_fx.ts).
  [ISLE_MOBS.stillstone]: {
    id: ISLE_MOBS.stillstone,
    name: 'Stillstone',
    minLevel: 20,
    maxLevel: 20,
    family: 'elemental',
    untameable: true,
    ccImmune: true,
    slowImmune: true,
    hpBase: 50,
    hpPerLevel: 0,
    dmgBase: 1,
    dmgPerLevel: 0,
    attackSpeed: 30,
    armorPerLevel: 0,
    moveSpeed: 0,
    aggroRadius: 0,
    idleStationary: true,
    xpMult: 0,
    trashKit: {
      usable: {
        castId: ISLE_CASTS.still,
        name: 'Still the Gale',
        // Its bar is the stone's ONE shared channel (breath_isles.ts
        // stepStones keeps every channeler's bar on it: Normal 15 s alone,
        // faster with more); this is only the bar's first length.
        channel: 15,
        range: 5,
        effect: { kind: 'relight', school: 'nature' },
        // No prompt: a click on the crystal starts the channel; its cast bar
        // and the beam it fires say the rest (Jose's call of 2026-11-18).
        promptless: true,
      },
    },
    loot: [],
    scale: 1,
    color: 0xbfefff,
  },
  heart_quench_warder: warder(
    'heart_quench_warder',
    'Quench Vein Warder',
    'Rime Sweep',
    0x6aa8c8,
    1.7,
  ),
  heart_quench_caller: caster(
    'heart_quench_caller',
    'Quench Vein Caller',
    C.rimeBolt,
    'Rime Bolt',
    'frost',
    0x9ad8ff,
  ),
  heart_heat_warder: warder('heart_heat_warder', 'Heat Vein Warder', 'Ember Sweep', 0xc8a050, 1.7),
  heart_heat_caller: caster(
    'heart_heat_caller',
    'Heat Vein Caller',
    C.emberBolt,
    'Ember Bolt',
    'fire',
    0xffe6a0,
  ),
  // ---- the four guardians ------------------------------------------------------------
  // The Hammer Council (design doc 7.1, encounters/smith_heart/council.ts):
  // two stone beings sharing the Hammer's strength, one pull, one wipe, one
  // kill. Every number is a SKETCH (bot-measured): the Guardian 64,800 and
  // the Seam Singer 55,200 base, about 276,000 together after the elite
  // factor (x2.3) on Normal and x2.0 on Heroic (tier_health.ts), for a 4 to
  // 5 minute human Normal kill (design doc 7, "Pools per tier"; 54,000 and
  // 46,000 with Heroic's x1.85 until the parse-calibrated pass of 2026-11-16). Each carries the Wrath's declaration (`nova`,
  // encounter-driven: the council casts it, never the trash engine); its
  // floor is the council's own (arena-wide, `ownFloor`), never the sight field.
  // The Guardian of the Hammer: a stone titan half-fused with the floor, the
  // melee tank boss (energy, Mountain's Wrath, Hammer's Weight, Mountain's
  // Rush). Hammerfall, its
  // frontal arc, stays: it reads well and keeps the raid off the tank's side.
  heart_hammer_guardian: {
    ...boss('heart_hammer_guardian', 'Hrothmar, the Unyielding Hammer', 83800, 0x8a6430, 3.2),
    ccImmune: true,
    slowImmune: true,
    arcCleave: { every: 3, arcDeg: 110, range: 9, mult: 0.7, name: 'Hammerfall' },
    trashKit: {
      nova: councilWrath(
        COUNCIL_TUNING.wrathCast,
        COUNCIL_TUNING.wrathMin,
        COUNCIL_TUNING.wrathMax,
      ),
    },
  },
  // The Seam Singer: tall and slender, ochre seam crystals; the caster (Seam
  // Bolt, Song of the Seam, Wake the Stone, Falling Rock). A light melee: her
  // pressure is her bars. She carries the Wrath's declaration too (the
  // Guardian fallen, Grieving Fury hands her his very Wrath).
  heart_seam_singer: {
    ...boss('heart_seam_singer', 'Velmira, the Seam Singer', 71400, 0xd8a24a, 2.0),
    ccImmune: true,
    slowImmune: true,
    dmgBase: 24,
    dmgPerLevel: 5,
    attackSpeed: 2.2,
    trashKit: {
      nova: councilWrath(
        COUNCIL_TUNING.wrathCast,
        COUNCIL_TUNING.wrathMin,
        COUNCIL_TUNING.wrathMax,
      ),
    },
  },
  // The Guardian of the Breath (design doc 7.2, encounters/smith_heart/
  // breath.ts): a living bellows of granite, crystal and storm. Phase 1 the
  // Wind (its blows across the Cornice, the gaps in the rim, Thessaly's
  // circles, the indrawn breath and the exhale), at half health the storm
  // breaks, phase 2 the Storm. Every number a SKETCH (bot-measured, never
  // with players): 96,000 base (about 221,000 after the elite factor; 80,000
  // until the parse-calibrated pass of 2026-11-16) for a 4 to 5 minute Normal
  // fight; Heroic's own multiplier is its difficulty row's (tier_health.ts). Bellows Gust is the exhale
  // now (encounter-driven: the fight casts it after the indrawn breath; its
  // record stays the look's numbers: the whole Cornice, the throw). Storm
  // Lance stays the trash kit's own line, on its own clock.
  heart_breath_guardian: {
    ...boss('heart_breath_guardian', 'Aerwyn, the Unbound Gale', 140000, 0x5ab8e8, 3.4),
    ccImmune: true,
    slowImmune: true,
    // Its own model stands some eighteen yards tall: melee strikes the body of
    // wind round its chest and tail, not its pivot, and its claws settle the
    // tank at the body's edge (mob_combat.ts, player_attack_reach.ts).
    bodyRadius: BREATH_BODY_RADIUS,
    trashKit: {
      wingGust: {
        castId: C.breathGust,
        name: 'Summit Roar',
        castTime: BREATH_TUNING.gustCast,
        every: 999,
        first: 999,
        school: 'nature',
        radius: 60,
        knockback: BREATH_DIFFICULTY.normal.gustThrow,
        min: BREATH_TUNING.gustMin,
        max: BREATH_TUNING.gustMax,
        encounterDriven: true,
      },
      line: {
        castId: C.breathLance,
        name: 'Storm Lance',
        // The team's review of 2026-11-17: faster, longer, stronger (was a
        // 2 s bar every 11 s, 34 yd by 2.5, 240 to 280).
        castTime: 1.5,
        every: 9,
        first: 5,
        school: 'nature',
        length: 60,
        halfWidth: 3,
        min: 380,
        max: 440,
      },
    },
  },
  // The Guardian of the Quench (design doc 7.3, encounters/smith_heart/
  // quench.ts): an ice guardian of living stone and the lake's cold, no
  // metal. "Together, but not for too long": the cold bar, the huddle's
  // warmth and the ice it breaks, at half health the Smith's four blades
  // awake and echo its attacks. Every number a SKETCH (bot-measured, never
  // with players): 134,400 base (about 309,000 after the elite factor) for a
  // 4 to 5 minute Normal fight (62,000 until 2026-11-12, 112,000 until the
  // parse-calibrated pass of 2026-11-16); Heroic's own multiplier is its
  // difficulty row's (tier_health.ts). Tempering Strike stays its
  // swing cleave (the fight watches for it to raise the echoes); Quenching
  // Breath is encounter-driven (the fight starts and lands it on its own
  // clock; the record keeps the look's numbers).
  heart_quench_guardian: {
    ...boss('heart_quench_guardian', 'Aurora, the Silent Winter', 155200, 0x9ad8ff, 3),
    ccImmune: true,
    slowImmune: true,
    // Her own model stands some eleven yards tall: her fists settle the tank
    // at the column of her gown, short-reach abilities reach her from its edge
    // (mob_combat.ts, player_attack_reach.ts).
    bodyRadius: QUENCH_BODY_RADIUS,
    arcCleave: {
      every: QUENCH_TUNING.strikeEvery,
      arcDeg: QUENCH_TUNING.strikeArcDeg,
      range: QUENCH_TUNING.strikeRange,
      mult: 0.6,
      name: QUENCH_NAMES.strike,
    },
    trashKit: {
      cone: {
        castId: C.quenchBreath,
        name: QUENCH_NAMES.breath,
        castTime: QUENCH_TUNING.breathCast,
        every: QUENCH_TUNING.breathEvery,
        first: QUENCH_TUNING.breathFirst,
        school: 'frost',
        range: QUENCH_TUNING.breathRange,
        arcDeg: QUENCH_TUNING.breathArcDeg,
        min: QUENCH_TUNING.breathMin,
        max: QUENCH_TUNING.breathMax,
        encounterDriven: true,
      },
    },
  },
  // The Guardian of the Heat (design doc 7.4, encounters/smith_heart/heat.ts):
  // a being of the first flame in crystal and basalt (the vein is the Hearth,
  // never a forge), half sunk in the first wellspring at the back of the
  // Hearth. "The well of the first flame": Basalt Fist and its Molten Swells,
  // Hearth Flare, two overflows, Hearthseeds, Wakefire and the Rolling
  // Cinders (heroic adds the overflows' adds and the Seedflames). Every number a
  // SKETCH (bot-measured, never with players): 92,400 base (about 212,500
  // after the elite factor; 64,000 until 2026-11-12, 77,000 until the
  // parse-calibrated pass of 2026-11-16) for a 4 to 5 minute Normal fight,
  // like the other guardians; Heroic's own multiplier is its difficulty row's. Its body reaches a yard past the
  // lip wall (bodyRadius HEAT_BODY_R: melee strikes it from the shore); Cinder Grip is its own
  // stacking burn on every landed swing (the stackPoison seam), so the tanks
  // swap; every other mechanic is the encounter's.
  heart_heat_guardian: {
    ...boss(
      'heart_heat_guardian',
      'Ignazhar, the Unquenchable',
      124350,
      0xffe6a0,
      HEAT_GUARDIAN_SCALE,
    ),
    ccImmune: true,
    slowImmune: true,
    bodyRadius: HEAT_BODY_R,
    stackPoison: {
      chance: 1,
      perTick: HEAT_TUNING.gripPerTick,
      interval: 1,
      duration: HEAT_TUNING.gripSeconds,
      // No limit to the stacks (heat_ids.ts HEAT_TUNING gripSeconds' note).
      maxStacks: Number.POSITIVE_INFINITY,
      name: HEAT_NAMES.grip,
      school: 'fire',
    },
  },
  // The Guardian of the Heat's own adds (encounters/smith_heart/heat*.ts).
  // The Wellspawn: the overflows' children of the flame (Heroic four in each,
  // Normal two in the first, slower: HEAT_DIFFICULTY), walked to the wellspring
  // by the encounter (they never swing; every slow and control works on
  // them).
  [HEAT_MOBS.spawn]: {
    id: HEAT_MOBS.spawn,
    name: 'Wellspawn',
    minLevel: 20,
    maxLevel: 20,
    family: 'elemental',
    elite: true,
    hpBase: 200,
    hpPerLevel: 45,
    dmgBase: 1,
    dmgPerLevel: 0,
    attackSpeed: 3,
    armorPerLevel: 10,
    moveSpeed: HEAT_TUNING.spawnSpeed,
    aggroRadius: 0,
    xpMult: 0,
    loot: [],
    scale: 1.4,
    color: 0xffd27a,
  },
  // The Wellkeepers: heroic's second overflow, tanked (they cannot be
  // controlled); their Kindling Mark is the encounter's.
  [HEAT_MOBS.keeper]: {
    id: HEAT_MOBS.keeper,
    name: 'Wellkeeper',
    minLevel: 20,
    maxLevel: 20,
    family: 'elemental',
    elite: true,
    hpBase: 400,
    hpPerLevel: 100,
    dmgBase: 30,
    dmgPerLevel: 6,
    attackSpeed: 2.4,
    armorPerLevel: 35,
    moveSpeed: 6,
    aggroRadius: 0,
    ccImmune: true,
    slowImmune: true,
    xpMult: 0,
    loot: [],
    scale: 2.2,
    color: 0xffb04a,
  },
  // The Seedflames: heroic, hatched from a Hearthseed's burst, each hunting
  // one player; small and frail, burned down together.
  [HEAT_MOBS.seedflame]: {
    id: HEAT_MOBS.seedflame,
    name: 'Seedflame',
    minLevel: 20,
    maxLevel: 20,
    family: 'elemental',
    hpBase: 100,
    hpPerLevel: 20,
    dmgBase: 12,
    dmgPerLevel: 2,
    attackSpeed: 1.8,
    armorPerLevel: 8,
    moveSpeed: 5,
    aggroRadius: 0,
    xpMult: 0,
    loot: [],
    scale: 0.9,
    color: 0xfff0b0,
  },
  // The Rolling Cinder: phase 3's great living fireball, walked by the
  // encounter after its quarry. A ward (a strike lands one point and knocks
  // it back, heat_cinder_ward.ts): it cannot be killed.
  [HEAT_MOBS.cinder]: {
    id: HEAT_MOBS.cinder,
    name: 'Rolling Cinder',
    minLevel: 20,
    maxLevel: 20,
    family: 'elemental',
    elite: true,
    hpBase: 2000,
    hpPerLevel: 0,
    dmgBase: 1,
    dmgPerLevel: 0,
    attackSpeed: 3,
    armorPerLevel: 0,
    moveSpeed: 0,
    aggroRadius: 0,
    ccImmune: true,
    slowImmune: true,
    xpMult: 0,
    loot: [],
    scale: 2.4,
    color: 0xfff2c0,
  },
  // ---- the final boss ------------------------------------------------------------
  // The strength without its master (design doc 7.5). Its fight is the
  // encounter's (encounters/smith_heart/final*.ts): the four quarters' rules
  // and kits. Its own swing cleave, Forge Fist, is its frontal (Mythic's Heat
  // quarter leaves fire where it strikes, the Quench's slows); the sketch's
  // Forge Wrath and Forge Pour are gone. Health a SKETCH: 86,400 base (about
  // 199,000 after the elite factor; 72,000 until the parse-calibrated pass of
  // 2026-11-16), the guardians' anchor scaled for the raid's last fight. It cannot be controlled or slowed: only its own Taking
  // Root holds it.
  // Its Splinters (part 2, encounters/smith_heart/final_adds.ts): one rises
  // out of each awakened quarter as an intermission's call begins.
  [FINAL_ADD_MOBS.heat]: splinter(FINAL_ADD_MOBS.heat, FINAL_PHASE_NAMES.heat, 0xffd27a, 2.6),
  [FINAL_ADD_MOBS.quench]: splinter(FINAL_ADD_MOBS.quench, FINAL_PHASE_NAMES.quench, 0x9ad8ff, 2.5),
  [FINAL_ADD_MOBS.breath]: splinter(FINAL_ADD_MOBS.breath, FINAL_PHASE_NAMES.breath, 0x6ac8f0, 2.4),
  // The Hammer's: Mounting Weight rides the swing kernel's stacking poison
  // (its aura id MOUNTING_WEIGHT_AURA); the encounter makes its swing land
  // harder for every stack its target carries.
  [FINAL_ADD_MOBS.hammer]: {
    ...splinter(FINAL_ADD_MOBS.hammer, FINAL_PHASE_NAMES.hammer, 0xc8903c, 2.7),
    stackPoison: {
      chance: 1,
      perTick: FINAL_PHASES.weightPerTick,
      interval: 1,
      duration: FINAL_PHASES.weightSeconds,
      maxStacks: FINAL_PHASES.weightMaxStacks,
      name: FINAL_PHASE_NAMES.weight,
      school: 'physical',
    },
  },
  heart_masterless_strength: {
    ...boss(
      'heart_masterless_strength',
      'Ashgrand, Remnant of the Masterless Strength',
      138250,
      0xd8c8a0,
      3.6,
    ),
    // Its essence flees at its fall; the remnant it leaves is a personal quest drop for
    // everyone on the entrance's essence quest (content/smith_heart_rewards.ts). Then the
    // raid finale's money (the shipped raids' bases: 15g Normal, the 20g raid Heroic base,
    // docs/design/dungeon-gold.md). Its gear is the loot design's (not wired yet); entries
    // APPEND, never reorder (the roll's draw order).
    loot: [
      { itemId: SMITH_HEART_ESSENCE_ITEM, chance: 1, questId: SMITH_HEART_ESSENCE_QUEST },
      { copper: 150000, heroicCopper: NYTHRAXIS_HEROIC_COPPER, chance: 1 },
    ],
    ccImmune: true,
    slowImmune: true,
    // Its body's edge (the team's playtest of 2026-11-25: the hitbox felt too
    // small): melee reaches it from bodyRadius + 3.
    bodyRadius: FINAL_BODY_RADIUS,
    arcCleave: { every: 3, arcDeg: 110, range: 9, mult: 0.7, name: 'Forge Fist' },
  },
};

// ---- spawns --------------------------------------------------------------------------

/** A pack of `ids` round (cx, cz), held in formation until pulled, facing
 *  `facing` (sim convention: 0 = +z). */
function pack(
  packId: string,
  cx: number,
  cz: number,
  ids: readonly string[],
  facing: number,
): DungeonSpawn[] {
  return ids.map((mobId, i) => {
    const a = (i / ids.length) * Math.PI * 2;
    return {
      mobId,
      x: cx + Math.sin(a) * 3,
      z: cz + Math.cos(a) * 3,
      facing,
      packId,
      idleStationary: true,
    };
  });
}

/** Facing from (x, z) toward (tx, tz) (sim convention: 0 = +z). */
function toward(x: number, z: number, tx: number, tz: number): number {
  return Math.atan2(tx - x, tz - z);
}

/** The Ring's eight pack angles: two between each pair of vein mouths (the
 *  layout's, where their cairns stand too). */
export { RING_PACK_DEGREES };

/** The Ring's four packs (r1 to r4), clockwise from the north-east. */
const RING_PACK_IDS = RING_PACKS.degrees.map((_, i) => `r${i + 1}`);

const HAMMER_TRIO = ['heart_hammer_warder', 'heart_hammer_warder', 'heart_hammer_warder'];
const RING_TRIO = ['heart_ring_warder', 'heart_ring_warder', 'heart_ring_warder'];
const BREATH_TRIO = ['heart_breath_warder', 'heart_breath_caller', 'heart_breath_warder'];
const QUENCH_TRIO = ['heart_quench_warder', 'heart_quench_caller', 'heart_quench_warder'];
const HEAT_TRIO = ['heart_heat_warder', 'heart_heat_caller', 'heart_heat_warder'];

function guardian(mobId: string, at: { x: number; z: number }, facing: number): DungeonSpawn {
  return { mobId, x: at.x, z: at.z, facing, idleStationary: true };
}

/** The Hammer Council's facing at its spots: toward the Pit Mouth (the
 *  entrance's rock and vein are shaped off it, render smith_heart_fx/
 *  council_entrance_core.ts). */
export const SMITH_HEART_COUNCIL_FACING = toward(HAMMER_PIT.x, HAMMER_PIT.z, -35, -179);

/** The Hammer Council's two, facing the Pit Mouth, held as one pack. */
function councilSpawns(): DungeonSpawn[] {
  const facing = SMITH_HEART_COUNCIL_FACING;
  return [
    { ...guardian(SMITH_HEART_GUARDIANS.hammer, SMITH_HEART_BOSS_SPOTS.hammer, facing) },
    { ...guardian('heart_seam_singer', SMITH_HEART_BOSS_SPOTS.seamSinger, facing) },
  ].map((sp) => ({ ...sp, packId: SMITH_HEART_COUNCIL_PACK }));
}

/** The council's authored pack id (no gate waits on it as a pack: the Slab
 *  waits on its two bosses). */
export const SMITH_HEART_COUNCIL_PACK = 'council';

/** The council's two, in role order (the Slab, the seal and every credit
 *  wait on both). */
export const SMITH_HEART_COUNCIL: readonly string[] = [
  'heart_hammer_guardian',
  'heart_seam_singer',
];

const G = GALLERY_LANDINGS;
const S = SMITH_HEART_BOSS_SPOTS;

export const SMITH_HEART_SPAWNS: DungeonSpawn[] = [
  // ---- The Hammer Gallery and the Quarry (always first) -----------------------------
  ...pack('h1', G.h1.x, G.h1.z, HAMMER_TRIO, toward(G.h1.x, G.h1.z, CLEFT.x, CLEFT.z)),
  ...pack('h2', G.h2.x, G.h2.z, HAMMER_TRIO, toward(G.h2.x, G.h2.z, G.h1.x, G.h1.z)),
  ...pack('h3', G.h3.x, G.h3.z, HAMMER_TRIO, toward(G.h3.x, G.h3.z, G.h2.x, G.h2.z)),
  // The Hammer Council: one authored pack, so pulling one pulls both.
  ...councilSpawns(),
  // ---- The Ring: four packs, half the old eight (the team's doc of 2026-11-17:
  // "maybe half them instead"), one in each stretch between the Ring's ways,
  // out toward the rim (the layout's RING_PACKS); the cairns still stand.
  ...RING_PACKS.degrees.flatMap((deg, i) => {
    const p = ringPoint(deg, RING_PACKS.r);
    return pack(RING_PACK_IDS[i], p.x, p.z, RING_TRIO, toward(p.x, p.z, 0, 0));
  }),
  // ---- The Breath (north) ------------------------------------------------------------
  ...pack('b1', BREATH.b1.x, BREATH.b1.z, BREATH_TRIO, Math.PI),
  ...pack('b2', BREATH.b2.x, BREATH.b2.z, BREATH_TRIO, toward(-64, 112, 0, 104)),
  ...pack('b3', BREATH.b3.x, BREATH.b3.z, BREATH_TRIO, toward(-112, 170, -84, 140)),
  guardian(SMITH_HEART_GUARDIANS.breath, S.breath, toward(S.breath.x, S.breath.z, -42, 195)),
  // ---- The Quench (east) -------------------------------------------------------------
  ...pack('q1', QUENCH.q1.x, QUENCH.q1.z, QUENCH_TRIO, -Math.PI / 2),
  ...pack('q2', QUENCH.q2.x, QUENCH.q2.z, QUENCH_TRIO, toward(122, -48, 110, 0)),
  ...pack('q3', 160, -86, QUENCH_TRIO, toward(160, -86, 130, -60)),
  guardian(SMITH_HEART_GUARDIANS.quench, S.quench, toward(S.quench.x, S.quench.z, 190, -44)),
  // ---- The Heat (west) ---------------------------------------------------------------
  ...pack('f1', -104, 0, HEAT_TRIO, Math.PI / 2),
  ...pack('f2', -136, 20, HEAT_TRIO, Math.PI / 2),
  ...pack('f3', -136, -20, HEAT_TRIO, Math.PI / 2),
  guardian(SMITH_HEART_GUARDIANS.heat, S.heat, HEAT_HOME_FACING),
  // ---- The Heart (the separate final room) ---------------------------------------------
  guardian(
    SMITH_HEART_FINAL_BOSS,
    S.final,
    toward(HEART_ROOM.x, HEART_ROOM.z, HEART_TERRACE.x, HEART_TERRACE.z),
  ),
];

/** Every pack, in route order (the Ring's four after the Hammer). */
export const SMITH_HEART_PACKS = {
  hammer: ['h1', 'h2', 'h3'],
  ring: RING_PACK_IDS as readonly string[],
  breath: ['b1', 'b2', 'b3'],
  quench: ['q1', 'q2', 'q3'],
  heat: ['f1', 'f2', 'f3'],
} as const;

// ---- gates and seals ----------------------------------------------------------------

/** Yaw of a gate box spanning a passage that runs along (dx, dz). */
function across(dx: number, dz: number): number {
  return Math.atan2(-dx, -dz);
}

export const SMITH_HEART_GATES: DungeonGateDef[] = [
  {
    id: 'hammer_pit_mouth',
    name: 'Pit Mouth',
    kind: 'stone_slab',
    x: -50,
    z: -193.3,
    hw: 7.6,
    rot: across(19, 18),
    packs: [...SMITH_HEART_PACKS.hammer],
    sealWhileEngaged: SMITH_HEART_GUARDIANS.hammer,
    // The Hammer Council: sealed while either of the two fights.
    sealWithBodies: ['heart_seam_singer'],
  },
  {
    id: 'the_slab',
    name: 'The Slab',
    kind: 'stone_slab',
    x: SLAB.x,
    z: SLAB.z,
    hw: 7.6,
    rot: across(0, 1),
    bosses: [...SMITH_HEART_COUNCIL],
    openText:
      'The living stone splits from end to end. Beyond the Slab, the heart of the mountain lies open.',
  },
  // No gate on the Cornice's climb since Jose's playtest of 2026-11-25: its
  // standing stones read as two walls in the middle of the ramp. The chasm
  // and the Wind Bridge (encounters/smith_heart/breath_bridge.ts) are
  // the way onto the Cornice; the Breath's packs no longer hold a door.
  {
    id: 'lake_mouth',
    name: 'Lake Mouth',
    kind: 'forge_seal',
    x: 181,
    z: -62,
    hw: 7.6,
    rot: across(13, 22),
    packs: [...SMITH_HEART_PACKS.quench],
    sealWhileEngaged: SMITH_HEART_GUARDIANS.quench,
  },
  {
    id: 'anvil_mouth',
    name: 'Hearth Mouth',
    kind: 'forge_seal',
    x: -169,
    z: 0,
    hw: 7.6,
    rot: across(-1, 0),
    packs: [...SMITH_HEART_PACKS.heat],
    sealWhileEngaged: SMITH_HEART_GUARDIANS.heat,
  },
  // The Heart's own seal: always open (nothing to wait on: the portal is the
  // way in), sealed behind the raid on the bridge while the final boss fights.
  {
    id: 'heart_bridge',
    name: 'Heart Bridge',
    kind: 'forge_seal',
    x: HEART_BRIDGE_GATE.x,
    z: HEART_BRIDGE_GATE.z,
    hw: 7.6,
    rot: across(HEART_BRIDGE_GATE.dx, HEART_BRIDGE_GATE.dz),
    sealWhileEngaged: SMITH_HEART_FINAL_BOSS,
  },
];

/** One inert ground object per gate: its template id carries the state. */
export const SMITH_HEART_GATE_OBJECTS: DungeonObjectSpawn[] = SMITH_HEART_GATES.map((g) => ({
  itemId: '',
  name: g.name,
  x: g.x,
  z: g.z,
  templateId: 'dungeon_gate_closed',
  dungeonId: SMITH_HEART_DUNGEON,
  lootable: false,
}));

/** The heart seal's markers (encounters/smith_heart/seal.ts): inert anchors
 *  spread so every walkable point stands within the client's interest radius
 *  of at least one, carrying the seal's lit veins in their template id. */
export const SMITH_HEART_SEAL_MARKERS: readonly { x: number; z: number }[] = [
  // The Cleft and the Gallery.
  { x: -190, z: -214 },
  { x: -110, z: -228 },
  // The Quarry, the Slab and the Balcony.
  { x: 8, z: -170 },
  { x: 0, z: -96 },
  // The Ring and the Seal Dais.
  { x: 0, z: 0 },
  // The Breath, its bridge, the Cornice.
  { x: -40, z: 110 },
  { x: -100, z: 165 },
  { x: 0, z: 196 },
  // The southern void under the Cornice (the Islands of the Wind's south-west
  // chain and the old east chain's air; the east chain over the crown since
  // 2026-11-18 stands within the Cornice's own marker's reach).
  { x: 32, z: 112 },
  // The Quench, the Singing Ice, the Basin.
  { x: 116, z: -26 },
  { x: 166, z: -76 },
  { x: 204, z: -2 },
  // The Heat, the casting floor, the Smith's Forge.
  { x: -110, z: 0 },
  { x: -214, z: 0 },
  // The Heart.
  { x: 176, z: 160 },
];

export const SMITH_HEART_SEAL_PREFIX = 'smith_heart_seal_';

export const SMITH_HEART_SEAL_OBJECTS: DungeonObjectSpawn[] = SMITH_HEART_SEAL_MARKERS.map((m) => ({
  itemId: '',
  name: 'The Heart Seal',
  x: m.x,
  z: m.z,
  templateId: `${SMITH_HEART_SEAL_PREFIX}0` as 'smith_heart_seal_0',
  dungeonId: SMITH_HEART_DUNGEON,
  lootable: false,
}));

/** The heart seal crystal's template id (encounters/smith_heart/seal_crystal.ts).
 *  Its tail never parses as a marker value, so no marker reader mistakes it. */
export const SMITH_HEART_SEAL_CRYSTAL_TEMPLATE = 'smith_heart_seal_crystal' as const;

/** The heart seal crystal at the Ring's dais centre: one object per claim,
 *  APPENDED LAST to the dungeon's objects (object order feeds entity ids).
 *  Never lootable (seal_crystal.ts holds it so): there is no press, a living
 *  player stepping onto the dais once the seal is READY bursts it (seal.ts);
 *  a solid wall until then. */
export const SMITH_HEART_SEAL_CRYSTAL_OBJECT: DungeonObjectSpawn = {
  itemId: '',
  name: 'The Heart Seal Crystal',
  x: SEAL_CRYSTAL.x,
  z: SEAL_CRYSTAL.z,
  templateId: SMITH_HEART_SEAL_CRYSTAL_TEMPLATE,
  dungeonId: SMITH_HEART_DUNGEON,
  lootable: false,
};

/** The Storm Cornice's wind (encounters/smith_heart/breath_gale.ts): one
 *  inert object at the plateau's middle whose template id carries the wind's
 *  phase, bearing and length; still until the guardian is pulled. */
export const SMITH_HEART_WIND_OBJECT: DungeonObjectSpawn = {
  itemId: '',
  name: 'Bellows Wind',
  x: BREATH.cornice.x,
  z: BREATH.cornice.z,
  templateId: breathWindTemplate('still', 0, 0) as 'sh_breath_wind_still_0_0',
  dungeonId: SMITH_HEART_DUNGEON,
  lootable: false,
};

/** Captain Thessaly at the head of the Cornice climb (design doc 7.2): the
 *  Highwatch captain fights beside the raid against the Guardian of the
 *  Breath, out of its wind. A dynamic NPC (spawned with each claim, never on
 *  the overworld) with no quests, so the raid never offers Highwatch's. */
export const SMITH_HEART_NPCS: Record<string, NpcDef> = {
  [BREATH_THESSALY_NPC]: {
    id: BREATH_THESSALY_NPC,
    name: 'Captain Thessaly',
    title: 'Highwatch Captain',
    pos: { x: 0, z: 0 },
    facing: 0,
    color: 0x85929e,
    questIds: [],
    greeting:
      'Keep your feet, $C. When the bellows breathes, step into my calm and let the wind break on us.',
    dynamic: true,
  },
};

/** The quarry's five carved columns, the Hammer Council's starting pillars:
 *  spawned with the claim, their integrity in the template id, each a combat
 *  wall (encounters/smith_heart/council_pillars.ts). */
export const SMITH_HEART_PILLAR_OBJECTS: DungeonObjectSpawn[] = QUARRY_PILLAR_SPOTS.map((p) => ({
  itemId: '',
  name: 'Carved Column',
  x: p.x,
  z: p.z,
  templateId: 'sh_council_pillar_2',
  dungeonId: SMITH_HEART_DUNGEON,
  lootable: false,
}));

/** The Smith's four great blades sunk in the Frozen Lake (design doc 7.3):
 *  spawned with the claim, their state in the template id, each a combat
 *  wall until it flies (encounters/smith_heart/quench_blades.ts). */
export const SMITH_HEART_BLADE_OBJECTS: DungeonObjectSpawn[] = QUENCH_BLADE_SPOTS.map((p) => ({
  itemId: '',
  name: QUENCH_NAMES.blade,
  x: p.x,
  z: p.z,
  templateId: bladeTemplate('sunk') as 'sh_quench_blade_sunk',
  dungeonId: SMITH_HEART_DUNGEON,
  lootable: false,
}));

/** The first wellspring in the Hearth's arena (design doc
 *  7.4): spawned with the claim, its state in the template id (calm, the
 *  Hearth overflowing); the Guardian of the
 *  Heat stands half sunk in it (encounters/smith_heart/heat.ts). */
export const SMITH_HEART_WELL_OBJECT: DungeonObjectSpawn = {
  itemId: '',
  name: HEAT_NAMES.well,
  x: HEARTH_WELL.x,
  z: HEARTH_WELL.z,
  templateId: wellTemplate('calm') as 'sh_heat_well_calm',
  dungeonId: SMITH_HEART_DUNGEON,
  lootable: false,
};

// ---- the dungeon -------------------------------------------------------------------

/** The world entrance: a cleft at the foot of the Stormcrag cliffs, past the
 *  Stormcrag road's end north-east of Highwatch (placeholder door visual). */
export const SMITH_HEART_DOOR_POS = { x: 138, z: 756 } as const;

export const SMITH_HEART_DUNGEON_DEFS: Record<string, DungeonDef> = {
  [SMITH_HEART_DUNGEON]: {
    id: SMITH_HEART_DUNGEON,
    name: "The Smith's Heart",
    // Overflow band, the first free index after the Last Keep's family.
    index: 15,
    doorPos: SMITH_HEART_DOOR_POS,
    overworldDoor: SMITH_HEART_PLAYABLE,
    // The cliff rises east of the door: leaving sets the raid down on the
    // slope to the west, facing Highwatch.
    leaveOffset: { x: -4.5, z: 0 },
    // Phase 1 blockout: dev builds only (encounters/smith_heart/entry.ts) and
    // out of the public Guide until the raid ships.
    guideVisible: false,
    entry: { x: SMITH_HEART_ANCHORS.entry.x, z: SMITH_HEART_ANCHORS.entry.z },
    exitOffset: { x: SMITH_HEART_ANCHORS.exit.x, z: SMITH_HEART_ANCHORS.exit.z },
    // The Heart is a separate area reached only through the seal's portal: a
    // second exit opens on the Anvil of the World once the final boss falls.
    bossExitPortal: { x: HEART_ROOM.x + 20, z: HEART_ROOM.z + 20 },
    spawns: SMITH_HEART_SPAWNS,
    objects: [
      ...SMITH_HEART_GATE_OBJECTS,
      ...SMITH_HEART_SEAL_OBJECTS,
      ...SMITH_HEART_PILLAR_OBJECTS,
      SMITH_HEART_WIND_OBJECT,
      ...SMITH_HEART_BLADE_OBJECTS,
      SMITH_HEART_WELL_OBJECT,
      // Appended last: object order feeds entity ids.
      SMITH_HEART_SEAL_CRYSTAL_OBJECT,
    ],
    // Captain Thessaly at her post on the Cornice's climb (breath_thessaly.ts),
    // facing the guardian.
    npcs: [
      {
        npcId: BREATH_THESSALY_NPC,
        x: THESSALY_POST.x,
        z: THESSALY_POST.z,
        facing: Math.atan2(BREATH.cornice.x - THESSALY_POST.x, BREATH.cornice.z - THESSALY_POST.z),
      },
      // Warden Collier at the Cleft (appended: Thessaly's spawn order unchanged), the essence quest's giver and turn-in.
      {
        npcId: SMITH_HEART_ESSENCE_NPC,
        x: SMITH_HEART_ESSENCE_NPC_SPOT.x,
        z: SMITH_HEART_ESSENCE_NPC_SPOT.z,
        facing: SMITH_HEART_ESSENCE_NPC_SPOT.facing,
      },
    ],
    gates: SMITH_HEART_GATES,
    // No bossChainPull: a raid holds five bosses, and a guardian pull that woke
    // every mob of the claim would drag the whole mountain onto the Quarry.
    areaCastsPlant: true,
    interior: 'smith_heart',
    suggestedPlayers: 10,
    enterText: 'The mountain hums around you, like a forge banked for the night...',
    leaveText: 'You climb back out into the Stormcrag wind.',
  },
};
