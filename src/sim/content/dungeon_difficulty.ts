import { IGNIVAR_FORGE_APPROACH_ID, IGNIVAR_MOLTEN_ASSEMBLY_ID } from '../ignivar_raid_ids';
import type { DungeonDifficulty } from '../types';

// The Heroic Marks CURRENCY id, awarded to every eligible player when a heroic
// final boss dies (see awardHeroicMarks in ../instances/dungeons.ts). Not an
// item: a reward list naming it credits PlayerMeta.heroicMarks through the
// inventory hub (../heroic_marks.ts). The string is the legacy item id, so old
// saves, mail parcels and durable vault claims still resolve to the currency.
export const HEROIC_MARK_CURRENCY_ID = 'heroic_mark';

// Heroic finale gold: a heroic-claim kill of a dungeon's final boss pays a
// raised money base through LootEntry.heroicCopper (the roller substitutes
// it for the normal copper base on the same single rng draw). Heroic runs
// sit behind the per-dungeon daily lockout, so this rewards the legitimate
// clear while the modest normal-mode bases stay the anti-farm line.
// Five-man finales pay 10g nominal (rolls 6g to 14g); a raid finale
// (Nythraxis, and the Ignivar herald with it) pays 20g nominal (rolls 12g
// to 28g). Full ladder + the daily circuit ceiling:
// docs/design/dungeon-gold.md; pinned by tests/heroic_finale_gold.test.ts.
export const HEROIC_FINALE_COPPER = 100000;
export const NYTHRAXIS_HEROIC_COPPER = 200000;

export interface HeroicDungeonTuning {
  id: string;
  difficulty: Extract<DungeonDifficulty, 'heroic'>;
  level: number;
  healthMultiplier: number;
  damageMultiplier: number;
  // Boss-SUMMONED add waves (MobTemplate.summonAdds, spawned through
  // spawnBossAdds, and the kit adds spawned with the summoned-add role) use
  // this damage multiplier instead of the dungeon-wide one. Summoned adds are
  // NON-ELITE (no 1.5x elite swing multiplier), so the five-mans' 150 add
  // floor is solved on the bare swing. Trash spawned from the dungeon spawn
  // list (including the guards flanking a boss) stays on damageMultiplier.
  addDamageMultiplier: number;
  // Per-mob overrides, taking precedence over both multipliers above (and
  // over mechanicDamageMult stamping). On the five-mans: every boss and solo
  // miniboss (held at its own melee while damageMultiplier prices the trash
  // pack budget; the Sanctum bosses must also out-hit the retuned NORMAL
  // Sanctum bosses) and the trash templates whose base swing sits far off
  // their roster's. On the raid: the Nythraxis encounter-script adds (spawned
  // with NO summonedAdd role, and spanning a 2x spread in base weapon damage).
  damageMultiplierByMob?: Record<string, number>;
  // Optional per-mob overrides for encounter mechanics that must be decoupled
  // from melee after the level-22 transform.
  mechanicDamageMultiplierByMob?: Record<string, number>;
  burnDamageMultiplierByMob?: Record<string, number>;
  // Per-mob HEALTH override (same shape as the damage map): a mob listed here
  // takes this factor instead of the dungeon-wide healthMultiplier. Added for
  // the 2026-07-24 heroic Nythraxis nerf (skeleton waves at 1.2x their
  // NORMAL-mode pool instead of the raid-wide 3.2x).
  healthMultiplierByMob?: Record<string, number>;
  armorMultiplier: number;
  // The dungeon's last boss: killing it in a heroic instance awards Heroic
  // Marks for every eligible participant.
  finalBossId: string;
  // Marks awarded directly to each eligible participant at kill time.
  marksPerParticipant: number;
}

export type HeroicMobTuning = Omit<HeroicDungeonTuning, 'finalBossId' | 'marksPerParticipant'>;

// Heroic-claimable instances that carry NO generic heroic record: every
// fight there owns its own Heroic numbers (the Smith's Heart: each
// encounter's difficulty row, encounters/smith_heart/tier_health.ts and
// tier_swing.ts), so the level-22 template transform and the multipliers
// above would scale it twice. A Heroic selection claims Heroic here and only
// its trash changes at spawn (SELF_TUNED_HEROIC_TRASH_TUNING below). Its Heroic pay settles per boss
// (instances/raid_boss_lockout.ts over PER_BOSS_RAID_HEROIC_FINALES below),
// never through HEROIC_DUNGEON_TUNING. The literal is
// SMITH_HEART_DUNGEON (pinned by tests/smith_heart_heroic.test.ts): content
// files stay leaves, and the raid opts in here by name.
export const SELF_TUNED_HEROIC_DUNGEON_IDS: readonly string[] = ['smith_heart'];

/** A self-tuned raid's Heroic TRASH step: the spawn-list mobs no fight owns. */
export interface SelfTunedHeroicTrashTuning {
  /** Health pool (hpBase and hpPerLevel) against the template's. */
  healthMultiplier: number;
  /** Melee (dmgBase and dmgPerLevel, so the swing cleave, a share of the
   *  swing, follows) and every trash-kit mechanic (mechanicDamageMult). */
  damageMultiplier: number;
  /** The trash templates it reaches, by id. Every other template the raid
   *  spawns (a boss body, an encounter's add) owns its tier numbers and
   *  spawns as authored. */
  mobs: readonly string[];
  /** Named trash that keeps its authored move speed on Heroic (exempt from
   *  the heroic move-speed floor): a template whose run clip cannot stretch
   *  to the floor's pace without sliding its feet. */
  keepAuthoredSpeed?: readonly string[];
}

// The Smith's Heart's Heroic trash (the owner's call of 2026-11-29: Heroic
// trash is harder than Normal's; it spawned as authored on both tiers).
// No generic transform (it would double-scale the bosses and the fights'
// adds): only the eight trash templates of the spawn list, never a boss body
// (the Hammer Council's two, the three guardians, the final boss) and never a
// fight's add (the isles' adds, the Hearth's Wellspawn, Wellkeepers,
// Seedflames and Rolling Cinder, the Splinters: none of them is in the spawn
// list). Health is the raid's own boss step, Heroic row over Normal row
// (encounters/smith_heart/*_ids.ts), never a number of its own; damage is the
// owner's decision:
// - health 1.29: the mean of the five `healthMult` ratios, Breath 1.09,
//   Council 1.18, Heat 1.47, Quench 1.18, final 1.525 (6.445 / 5 = 1.289);
// - damage 1.29: the owner's decision of 2026-11-29, Heroic trash must HIT
//   harder, not only last longer, so the damage step equals the health step.
//   It reaches the melee swing (dmgBase and dmgPerLevel, the swing cleave
//   follows) and the callers' bolts (mechanicDamageMult), so a caller's bolt
//   keeps pace with the swing it lands between. (The bosses' own swing step
//   reads lower, the mean `swingMult` ratio of Breath, Heat and Quench about
//   1.03, but the trash no longer follows it);
// - the heroic move-speed floor (instances/difficulty.ts heroicMoveSpeed,
//   HEROIC_MIN_MOVE_SPEED) every heroic instance's mobs walk at: no kiting.
//   One exemption, the owner's decision of 2026-11-29 (keepAuthoredSpeed):
//   the Hammer Vein Warder keeps its authored 4.2 on Heroic. It is meant to
//   be the slow stone, and its run clip only stretches to about 5 yd/s, so
//   the floor's 8 would slide its feet. Every other Heart trash template
//   keeps the floor.
// Level and armor stay the template's (no boss row moves either). Pinned by
// tests/smith_heart_heroic_trash.test.ts.
export const SELF_TUNED_HEROIC_TRASH_TUNING: Readonly<Record<string, SelfTunedHeroicTrashTuning>> =
  {
    smith_heart: {
      healthMultiplier: 1.29,
      damageMultiplier: 1.29,
      mobs: [
        'heart_hammer_warder',
        'heart_ring_warder',
        'heart_breath_warder',
        'heart_breath_caller',
        'heart_quench_warder',
        'heart_quench_caller',
        'heart_heat_warder',
        'heart_heat_caller',
      ],
      keepAuthoredSpeed: ['heart_hammer_warder'],
    },
  };

/** The Heroic finale of a raid that locks per boss: its last boss and the
 *  Heroic Marks it pays each unsaved participant. */
export interface PerBossRaidHeroicFinale {
  finalBossId: string;
  marksPerParticipant: number;
}

// The Heroic finale pay of a per-boss raid (raid_boss_lockout_id.ts
// PER_BOSS_LOCKOUT_RAIDS), which has no HEROIC_DUNGEON_TUNING row to carry it.
// Paid by instances/raid_boss_finale.ts on the final boss's Heroic kill to the
// raiders its per-boss Heroic lock found unsaved (the weekly lock is the income
// gate, as the room lock is for the other raids), with the shipped raids' own
// numbers: the 3 Heroic Marks every raid boss room pays (nythraxis_boss_arena,
// ignivar_raid_arena, ignivar_inner_crucible above) and the Wyrmfall Cores of
// a heroic final (professions/masterwrought_materials.ts). The finale gold is
// the final boss's own LootEntry.heroicCopper (NYTHRAXIS_HEROIC_COPPER).
// Keyed by the raid id literal (SMITH_HEART_DUNGEON / SMITH_HEART_FINAL_BOSS,
// pinned by tests/smith_heart_heroic.test.ts).
export const PER_BOSS_RAID_HEROIC_FINALES: Readonly<Record<string, PerBossRaidHeroicFinale>> = {
  smith_heart: { finalBossId: 'heart_masterless_strength', marksPerParticipant: 3 },
};

// Tuning model (heroic pack budget, 2026-10-08): every heroic mob is pinned
// to LEVEL 22 (two above the level-20 player cap) on the economy retune's
// DOUBLED health. Damage is priced per PULL. The five-mans' trash comes in
// authored packs of three to six (DungeonSpawn.packId: aggroDungeonPackmates
// pulls the whole pack), so the economy retune's per-mob floor (the minimum
// non-crit swing of EVERY spawn-list mob at least 500 on the reference warrior
// below) stacked into pulls of three to seven times one healer's sustained
// output. The budget, a maintainer decision, is a
// REAL-SIM number on the level-20 best-in-slot prot warrior (4,081 armor,
// 3,312 health buffed, Defensive Stance; the pull threat-pinned around it in
// melee, trash kits inert: the intake bench of scripts/healing_montecarlo.ts):
// a dungeon's AVERAGE trash pull lands about 250 DTPS and its HEAVIEST about
// 450 or less, the pull that wants a crowd control or a cooldown. One healer
// sustains about 150 to 205 HPS on the same bench (burst 209 to 316).
// Measured after this retune on the PR 4352 spawn lists (every trash pull, 4
// runs of 90 s each, the p50 per pull), mean pull then heaviest pull: Hollow
// Crypt 262 and 421 (five Carrion Crows), Sunken Bastion 252 and 356, Drowned
// Temple 257 and 344, Wildheart Basin 245 and 417 (a stalker and four
// raptors), Gravewyrm Sanctum 248 and 451 (two Scaleguards and four Rime
// Whelps). The same bench read 561 to 775 mean and 904 to 1,411 heaviest on
// the per-mob floor. A melee pull converts at about 0.6 to 0.75 of its
// formula DTPS on the 2861 reference below (one mob alone about 0.55: a
// surrounding pull is parried and blocked less), which is why the floor's
// per-mob view undercounted packs.
// The dungeon-wide damageMultiplier now carries the TRASH only. The trash
// per-mob overrides (the softer casters, the non-elite crows, raptors and
// whelps, once lifted onto the old floor on their own) kept their lift in
// proportion, and the three templates that dominated a heavy pull (the
// Carrion Crows, the basin raptors, the Rime Whelps) took a little more off.
// Every boss and solo miniboss carries a damageMultiplierByMob entry at its
// pre-budget factor, so its melee did not move, and boss-summoned adds keep
// addDamageMultiplier. Mechanic damage lands RAW (no armor step; see
// aoePulse/stomp in ../mob/locomotion.ts) and scales by mechanicDamageMult,
// which a mob with no mechanic entry takes from its MELEE factor, so every
// kit-carrying trash mob whose melee moved carries a
// mechanicDamageMultiplierByMob entry at its old factor: its kit lands what it
// did before. Support heals scale with mechanicHealMult (= healthMultiplier);
// both wired in ../instances/difficulty.ts. The Nythraxis raid arena keeps its
// own calibration (the per-mob comment on nythraxis_boss_arena below), and
// Gravebreaker (its frontal) derives from boss.weapon, so it scales through
// the template transform on its own. The formula image of the budget (pull
// DTPS on the 2861 reference warrior, per dungeon) and the bosses' 500 line
// are pinned by tests/heroic_difficulty_floors.test.ts.
// Reference warrior: a level-20 prot in the max-armor kit (full heroic plate
// and shield, prot mastery: 2861 armor) in Defensive Stance (takes 10% less),
// who receives ~39.8% of a raw level-22 swing.
// Provenance (qr-19-ref-armor-calibration-constant, 2026-09-01): 2861 is a
// PINNED constant, not a live measurement of the catalog. The committed
// max-armour kit pins at 4085 (tests/heroic_difficulty_floors.test.ts), and
// whether 2861 was ever the raw kit armour or a prot-mastery-folded reading is
// UNSETTLED, so it is not re-based here and rides the packet's R5 re-measure.
// The ~39.8% above reads about 32.1% on the 4085 kit.
//
// NORMAL-difficulty retunes. Normal spawns default to the raw base templates;
// a dungeon appears here only when its normal mode needs its own calibration.
// Unlike the heroic table this one is PER MOB, because the floor-style targets
// below need different factors for trash, non-elite adds (no 1.5x elite swing
// multiplier), and bosses. The per-mob factor also drives mechanicDamageMult,
// so a boss's aoePulse/stomp scale with its own melee (../instances/difficulty.ts),
// UNLESS the mob has a mechanicDamageMultiplierByMob override: that decouples an
// AVOIDABLE telegraphed mechanic from the unavoidable tank-swing calibration, so
// a skill check can stay lethal while melee intake is priced for the fresh tank.
export interface NormalDungeonTuning {
  id: string;
  difficulty: Extract<DungeonDifficulty, 'normal'>;
  healthMultiplier: number;
  // Optional per-mob health override (the heroic table has the same field): a
  // boss whose health pool is set on its own while the adds keep the shared
  // multiplier (Nythraxis, 2026-09-04).
  healthMultiplierByMob?: Record<string, number>;
  damageMultiplierByMob: Record<string, number>;
  // Optional per-mob override for mechanicDamageMult only (aoePulse, stomp,
  // infernoChannel); a mob absent here falls back to its damageMultiplierByMob
  // factor. Keys must be a subset of damageMultiplierByMob (pinned by
  // tests/gravewyrm_normal_tuning.test.ts).
  mechanicDamageMultiplierByMob?: Record<string, number>;
  // Optional per-mob multiplier for a mob's RANGED petSpell nuke. Needed
  // because damageMultiplierByMob moves dmgBase/dmgPerLevel, which is MELEE
  // only, while a petSpell caster stands at spell range and casts instead of
  // swinging (mob/combat_profile.ts updateCasterCombat: "the chase-arm melee
  // probes are dead in practice"). For such a mob the melee factor is inert and
  // this is the factor that actually prices it. Rolled damage is unmitigated by
  // armor, so its floor is measured on the raw hit, not the tank's intake.
  // Keys must be a subset of damageMultiplierByMob, and every key must name a
  // template that actually HAS a petSpell (pinned by
  // tests/wildheart_normal_tuning.test.ts).
  rangedDamageMultiplierByMob?: Record<string, number>;
}

// Fresh-group retune (v0.30), pressure pass (2026-07-26): the first v0.30
// calibration (trash 90 / bosses 200 / adds 50 floors) fixed the unclearable
// v0.29 economy floors, but overshot soft: a fresh THREE-player group cleared
// the dungeon without pressure, because its Monte Carlo bench modeled the
// worst-case healer (autopilot, no cooldowns) and priced the floors so that
// worst case barely survived. This pass raises the minimum non-crit swing on
// the reference warrior (level-20 prot in the max-armor kit, 2861 armor,
// Defensive Stance) to at least 100 (trash, lands 103+) and 200 (bosses:
// Korgath 301 / Korzul 280, ~29-31% of a fresh tank pool per average swing;
// Velkhar is UNCHANGED at the 200 line, ~21%, because he was already the
// peak fight: he swings at 2.0s and layers his summon waves on top for a
// ~305 dtps wave-window peak), with the summoned bonewalkers still at 50
// (wave pressure, not extra bosses). Korgath and Korzul rise to MEET
// Velkhar: boss dtps on a fresh tank now runs ~179-193, pressed above a
// fresh healer's sustain so the tank loses ground without cooldowns; tanks
// are crit-immune since v0.29.1, so no swing can spike past the 1.25x roll
// cap (~38% of pool). Korzul's melee sits below Korgath's per-multiplier
// because he also carries the guaranteed inferno channel (the 50% hp gate)
// on top of his 30% enrage.
// Korzul additionally carries a mechanicDamageMultiplierByMob override: his
// Grave Inferno channel is fully avoidable (rooted boss, no melee during it,
// true-radius telegraph), so it prices at 15x, lethal to a ~1000hp fresh
// melee pool that stands all four pulses (1050-1350 raw) while pulse one
// stays a scratch; his melee stays on the tank calibration above. The
// DOUBLED health stays: the economy lever is clear time, not lethality.
// Pinned by tests/gravewyrm_normal_tuning.test.ts, which also pins the
// heroic transform literals so a base-template edit cannot slip through
// unnoticed.
//
// Normal Nythraxis gets the same treatment (2x health, boss floor 600,
// skeleton waves floor 300, both landing at their level-20 spawns): the boss
// spawns from the arena spawn list and the waves through spawnNythraxisAdds,
// both of which pass this seam. Pinned by
// tests/heroic_difficulty_floors.test.ts.
// Provenance (qr-19-ref-armor-calibration-constant, 2026-09-01): 2861 is a
// PINNED constant, not a live measurement of the catalog. The committed
// max-armour kit pins at 4085 (tests/heroic_difficulty_floors.test.ts), and
// whether 2861 was ever the raw kit armour or a prot-mastery-folded reading is
// UNSETTLED, so it is not re-based here and rides the packet's R5 re-measure.
// The 100 and 200 lines above are measured on 2861, not on the 4085 kit.
export const NORMAL_DUNGEON_TUNING: Record<string, NormalDungeonTuning> = {
  [IGNIVAR_FORGE_APPROACH_ID]: {
    id: IGNIVAR_FORGE_APPROACH_ID,
    difficulty: 'normal',
    healthMultiplier: 1,
    damageMultiplierByMob: {
      derelict_mech: 1.5,
      ignivar_ember_sentinel: 1.5,
      ignivar_crucible_warden: 1.5,
    },
    mechanicDamageMultiplierByMob: {
      derelict_mech: 1.25,
      ignivar_ember_sentinel: 1.5,
      ignivar_crucible_warden: 2,
    },
  },
  [IGNIVAR_MOLTEN_ASSEMBLY_ID]: {
    id: IGNIVAR_MOLTEN_ASSEMBLY_ID,
    difficulty: 'normal',
    healthMultiplier: 1,
    damageMultiplierByMob: {
      derelict_mech: 1.5,
      ignivar_ember_sentinel: 1.5,
      ignivar_crucible_warden: 1.5,
    },
    mechanicDamageMultiplierByMob: {
      derelict_mech: 1.25,
      ignivar_ember_sentinel: 1.5,
      ignivar_crucible_warden: 2,
    },
  },
  // The Ice Tomb rework (docs/design/dungeon-rework/gravewyrm_sanctum.md): the
  // pools come from target fight length x planning party DPS at level 20
  // (about 150): the Sledge Tusker 60 s (about 9,000), Korgath 80 s on his
  // body (about 12,000; phase B adds his four Seal Shackles), Velkhar 100 s
  // (about 15,000), Korzul 160 s on the ground (about 24,000). The new trash
  // swings on the trash floor (100), the non-elite Rime Whelps in the 50 band,
  // the Tusker in the 150 band; every new kit mechanic (the Scaleguard's
  // Cinder Breath among them) is stated LANDED (factor 1).
  gravewyrm_sanctum: {
    id: 'gravewyrm_sanctum',
    difficulty: 'normal',
    healthMultiplier: 2.0,
    healthMultiplierByMob: {
      // The Sledge Tusker is the Sanctum's miniboss (a solo elite outside the
      // Finder's encounter list): its designed 60 s, 8,992. The owner's rule
      // for normal (2026-10-12): a miniboss carries clearly less than every
      // boss of its dungeon, at most three quarters of the weakest (Korgath,
      // 12,007). The heroic band factor it briefly took here (6.3, 10,433)
      // put it at 87 percent, so normal is back on the design; the heroic
      // record below keeps its band.
      sledge_tusker: 5.43,
      // Korgath's body about 12,000 (80 s), plus his four Seal Shackles at
      // about 1,500 each (encounters/gravewyrm_sanctum/korgath.ts): about 105 s
      // with all four broken, longer the more chains the group leaves on.
      korgath_the_bound: 5.53,
      sanctum_shackle_hammer: 2,
      sanctum_shackle_tongs: 2,
      sanctum_shackle_anvil: 2,
      sanctum_shackle_bellows: 2,
      grand_necromancer_velkhar: 7.61,
      korzul_the_gravewyrm: 7.83,
    },
    damageMultiplierByMob: {
      sanctum_boneguard: 3.8,
      sanctum_drakonid: 3.7,
      raised_bonewalker: 3.75,
      broodsworn_thawcaller: 3.8,
      broodsworn_goadsmith: 3.8,
      broodsworn_pyre_tender: 3.8,
      rime_whelp: 4,
      ogre_sledge_hauler: 3.4,
      glacier_splinter: 3.7,
      sledge_tusker: 4.8,
      korgath_the_bound: 9.5,
      grand_necromancer_velkhar: 6.6,
      korzul_the_gravewyrm: 8.5,
    },
    mechanicDamageMultiplierByMob: {
      sanctum_drakonid: 1,
      broodsworn_thawcaller: 1,
      broodsworn_goadsmith: 1,
      broodsworn_pyre_tender: 1,
      rime_whelp: 1,
      ogre_sledge_hauler: 1,
      glacier_splinter: 1,
      sledge_tusker: 1,
      // Korgath's chain kit is stated LANDED (KORGATH_TUNING).
      korgath_the_bound: 1,
      // Velkhar's Soulfire Trench and Shadow Volley are stated LANDED.
      grand_necromancer_velkhar: 1,
      // His whole kit (encounters/gravewyrm_sanctum/korzul.ts) is stated
      // LANDED: Grave Breath, the Inferno's pulses, the flights, the water.
      korzul_the_gravewyrm: 1,
    },
  },
  nythraxis_boss_arena: {
    id: 'nythraxis_boss_arena',
    difficulty: 'normal',
    healthMultiplier: 2.0,
    // The boss alone: 160,000 on the 60,000 template (owner call for the
    // mechanics redo, 2026-09-04; was the shared 2.0 for 120,000). Adds and
    // the Bone Spikes keep the shared multiplier; the heroic row's
    // nythraxis_bone_spike override deliberately MIRRORS this 2.0 (same
    // template pool), but since v0.42.2 a spike is a ward whose pool is its
    // HIT COUNT, set at spawn (nythraxis_bone_spike.ts nythraxisBoneSpikeHits);
    // this multiplier no longer decides anything a player sees.
    healthMultiplierByMob: {
      // 120,000 after the first playtest (2026-09-04; the redo tried 160,000).
      nythraxis_scourge_of_thornpeak: 120_000 / 60_000,
    },
    // Boss-only melee retune (2026-09-07): raw swing 257..402, ~90% of
    // normal Ignivar's own boss (286..446, unmultiplied). Skeletons untouched.
    damageMultiplierByMob: {
      nythraxis_scourge_of_thornpeak: 1.132,
      nythraxis_skeleton_warrior: 5,
    },
  },
  // Wildheart Basin shipped with a heroic record but NO normal one, so its
  // normal mode ran the raw base templates: trash swung 26-32 post-mitigation
  // on the reference warrior and Zulgar 35, against the Sanctum's 103-112 and
  // 200-301. That is 3.5x under on trash and 6-8x under on the boss, for a
  // dungeon whose loot and level sit in the same endgame band. This record puts
  // normal Wildheart on the SANCTUM NORMAL calibration: the same DOUBLED health
  // and the same reference warrior (level-20 prot, 2861 armor, Defensive
  // Stance), floored per band at trash 100 / boss 200.
  // Provenance (qr-19-ref-armor-calibration-constant, 2026-09-01): 2861 is a
  // PINNED constant, not a live measurement of the catalog. The committed
  // max-armour kit pins at 4085 (tests/heroic_difficulty_floors.test.ts), and
  // whether 2861 was ever the raw kit armour or a prot-mastery-folded reading is
  // UNSETTLED, so it is not re-based here and rides the packet's R5 re-measure.
  // The trash 100 / boss 200 bands above are measured on 2861.
  //
  // Two Wildheart-specific departures from the Sanctum table, both forced by
  // the roster rather than chosen:
  // 1. A third band at 150 for wildheart_beastmaster. It is a rare, ccImmune
  //    pack-leader that spawns TWICE and carries warcry + wardAllies + stomp,
  //    so it out-presses trash, but it is not the final boss and must not read
  //    as a third Zulgar. Nythraxis set the same precedent (its own 600/300
  //    bands rather than the five-man 500/250).
  // 2. rangedDamageMultiplierByMob for the two petSpell casters. HALF the
  //    20-spawn roster (stalker x6, hexcaller x4) is a ranged caster that never
  //    melees, so its damageMultiplierByMob factor is inert and its real output
  //    is a petSpell nuke no other knob reaches. Priced to the same 100 minimum
  //    hit as trash melee: unmitigated by armor and landable on any group
  //    member, which is what makes them the priority kill the content brief
  //    calls for. Their melee factors are still solved to the 100 floor so a
  //    caster cornered in melee range (the chase arm) is on-model too.
  //
  // Mechanics ride each mob's own melee factor with NO override, which is the
  // Sanctum default: Zulgar's Wildheart Pulse lands 170-243 raw every 9s
  // against Korgath's Shuddering Stomp at 190-285 every 12s, and the
  // beastmaster's Beast Pit Quake 88-130. Support scales on mechanicHealMult
  // (= healthMultiplier), so the hexcaller's Ancestral Sap heals 72-100 and
  // Thickhide Ward absorbs 140, both keeping pace with the doubled pools.
  // Pinned by tests/wildheart_normal_tuning.test.ts.
  // The Sunken Bastion rework (docs/design/dungeon-rework/sunken_bastion.md):
  // a health-only record. The bosses' pools come from target fight length x
  // planning party DPS at levels 12 to 13 (about 75): Olen 80 s (about 6,000),
  // Ossick 85 s (about 6,800), Vael 150 s (about 12,000), and the Turretback
  // Hermit 60 s (about 4,500). Everything else keeps its raw template, so the
  // mechanics land at their authored normal numbers.
  sunken_bastion: {
    id: 'sunken_bastion',
    difficulty: 'normal',
    healthMultiplier: 1,
    healthMultiplierByMob: {
      knight_commander_olen: 6.42,
      gaoler_ossick: 6.84,
      vael_the_mistcaller: 8.05,
      // The two minibosses (the Shipwreck Captain, id turretback_hermit, a
      // solo elite outside the Finder's encounter list, and the Gaol Turnkey,
      // in the list but the gaol's miniboss by its own content) are priced at
      // 60 s (3.66, 4,495) and 50 s (2.93, 3,599). The owner's rule for
      // normal (2026-10-12): a miniboss carries clearly less than every boss
      // of its dungeon, at most three quarters of the weakest (Olen, 5,995).
      // The heroic band factors they briefly took here (5,539 and 5,214) put
      // them at 92 and 87 percent, so normal is back on the design; the
      // heroic record below keeps its bands.
      turretback_hermit: 3.66,
      gaol_turnkey: 2.93,
    },
    // The crawler and the prisoner carry a heroic-priced base swing (see
    // their templates); normal damps it back to the fodder line.
    damageMultiplierByMob: {
      barnacle_crawler: 0.345,
      shackled_prisoner: 0.345,
    },
    // ...but the damp is melee only: Brine Burst keeps its authored number.
    mechanicDamageMultiplierByMob: {
      barnacle_crawler: 1,
      shackled_prisoner: 1,
    },
  }, // The Drowned Temple rework (docs/design/dungeon-rework/drowned_temple.md):
  // a health-only record. The bosses' pools come from target fight length x
  // planning party DPS at levels 16 to 18 (about 110 to 120): Selthe 90 s
  // (about 9,900), the Tideglass Colossus 100 s (about 11,500), Ysolei 150 s
  // (about 18,000), and the Mere Hydra's three heads about 2,000 each (55 s
  // for the three). Everything else keeps its raw template, so the mechanics
  // land at their authored normal numbers.
  // The Hollow Crypt's wing bosses (docs/design/dungeon-rework/hollow_crypt.md
  // 5.1 to 5.3): a health-only record. The pools come from target fight length
  // x planning party DPS (45 at level 8, 50 at 9): Sexton Marrow 70 s (about
  // 3,150 on his 639 template pool), the Lady of the Bonechill 80 s (about
  // 4,000 on her 754), Cantor Ilvane 80 s for the whole fight, of which about
  // 16 s go to her two Choristers (391 each, kept) first, so about 64 s on her
  // own (about 3,200 on her 695). Every mechanic lands at its authored normal
  // number (the encounter modules' tuning blocks), the trash keeps its template.
  hollow_crypt: {
    id: 'hollow_crypt',
    difficulty: 'normal',
    healthMultiplier: 1,
    healthMultiplierByMob: {
      sexton_marrow: 4.93,
      rimeweb: 5.3,
      cantor_ilvane: 4.6,
      // Morthen the Gravecaller (encounters/hollow_crypt/morthen.ts): 150 s with
      // his immune Rite, about 125 s of damage at 55 (level 10): about 6,800 on
      // his 1,191 template pool.
      morthen: 5.7,
      // The Knellwyrm his dying rite summons (encounters/hollow_crypt/
      // knellwyrm.ts) spawned on its bare template (1,081: dead in about
      // 20 s, before its first Dread Bellow at 24 s; the manager's playtest
      // of 2026-10-12). It is a miniboss, and the owner's rule for normal
      // (2026-10-12) is that a miniboss carries clearly less than every boss
      // of its dungeon: at most three quarters of the weakest (Marrow,
      // 3,152). So 2.18, 2,357 on that pool (it was first priced at 4.07,
      // 4,400, above Marrow and the Lady). About 43 s at the planning 55
      // (level 10): Pyre Strafe at 14 s and the Dread Bellow at 24 s both
      // come round. A party well over the planning pace kills it before the
      // Bellow lands; the rule outranks that.
      crypt_knellwyrm: 2.18,
      // The Crypt's one spawn-list miniboss, the Ossuary Drake (a solo elite
      // that holds the Processional's 'drake' pull alone and is no gate's
      // boss). The manager's playtest of 2026-10-12 asked for double health
      // on the minibosses; the owner's rule is the heroic band (15,000 to
      // 20,000, the heroic record below) and, on normal, at most three
      // quarters of the weakest boss (Marrow, 3,152): twice its template
      // pool, 2,079 where it had 1,040, two thirds of Marrow. Health only:
      // its bite and its breath, lash and gust land what they did.
      crypt_ossuary_drake: 2,
    },
    damageMultiplierByMob: {},
  },
  drowned_temple: {
    id: 'drowned_temple',
    difficulty: 'normal',
    healthMultiplier: 1,
    healthMultiplierByMob: {
      choirmother_selthe: 7.97,
      tideglass_colossus: 7.35,
      ysolei: 8.27,
      // The Mere Hydra is a boss by the owner's ruling of 2026-10-12. The
      // Finder's encounter list on this branch has no row for it; the row
      // lands with the tracker branch fix/dungeon-tracker-hydra-boss. A boss's
      // normal pool keeps its designed length: 2,000 a head.
      mere_hydra_head_left: 1.38,
      mere_hydra_head_center: 1.38,
      mere_hydra_head_right: 1.38,
    },
    damageMultiplierByMob: {},
  },

  // The rework (docs/design/dungeon-rework/wildheart_basin.md): the bosses'
  // pools come from target fight length x planning party DPS at level 20
  // (about 150): the Great Saurian 65 s (about 10,000), the Beastmaster and
  // his jaguar 100 s on ONE shared pool (about 15,000, both bodies sized to
  // it: encounters/wildheart_basin/beastmaster.ts), the Gorgebloom 100 s
  // (about 15,000), Zulgar 160 s (about 24,800).
  // The Beastmaster leaves the old 150 rare band for the boss band (200);
  // the jaguar and the Saurian swing in the 150 band, the non-elite raptors
  // (they come in fours) in the 50 band, the rest of the new trash (the
  // Gorgebloom's Thorn Sprouts too) on the trash floor. The kit mechanics,
  // the three bosses' included, are stated LANDED (factor 1).
  wildheart_basin: {
    id: 'wildheart_basin',
    difficulty: 'normal',
    healthMultiplier: 2.0,
    healthMultiplierByMob: {
      great_saurian: 6.04,
      wildheart_beastmaster: 7.82,
      fanglord_jaguar: 9.46,
      the_gorgebloom: 8.47,
      wildheart_high_priest: 7.21,
    },
    damageMultiplierByMob: {
      wildheart_stalker: 3.7,
      wildheart_ravager: 3.15,
      wildheart_hexcaller: 3.9,
      sunbone_totem_binder: 3.75,
      sunbone_totem: 1,
      sunbone_dread_totem: 1,
      basin_raptor: 3.45,
      spore_toad: 4,
      vine_lasher: 3.45,
      great_saurian: 4.8,
      howdah_hexcaller: 3.9,
      thorn_sprout: 3.9,
      wildheart_beastmaster: 5.55,
      fanglord_jaguar: 4.6,
      the_gorgebloom: 6.4,
      wildheart_high_priest: 5.65,
    },
    mechanicDamageMultiplierByMob: {
      sunbone_totem_binder: 1,
      sunbone_totem: 1,
      sunbone_dread_totem: 1,
      basin_raptor: 1,
      spore_toad: 1,
      vine_lasher: 1,
      great_saurian: 1,
      howdah_hexcaller: 1,
      thorn_sprout: 1,
      wildheart_beastmaster: 1,
      fanglord_jaguar: 1,
      the_gorgebloom: 1,
      wildheart_high_priest: 1,
    },
    rangedDamageMultiplierByMob: {
      wildheart_stalker: 2.7,
      wildheart_hexcaller: 2.5,
      howdah_hexcaller: 2.5,
    },
  },
};

// These rooms support Heroic mob transforms but are not finale instances:
// they must not carry final-boss rewards or lockouts. Keeping them outside
// HEROIC_DUNGEON_TUNING scopes the pressure pass to the two preboss spawn
// lists and prevents Varkhul's encounter summons from inheriting it.
export const HEROIC_MOB_TUNING: Record<string, HeroicMobTuning> = {
  [IGNIVAR_FORGE_APPROACH_ID]: {
    id: IGNIVAR_FORGE_APPROACH_ID,
    difficulty: 'heroic',
    level: 22,
    healthMultiplier: 5 / 3,
    healthMultiplierByMob: {
      ignivar_ember_sentinel: 2,
      ignivar_crucible_warden: 2,
    },
    damageMultiplier: 1,
    addDamageMultiplier: 1,
    damageMultiplierByMob: {
      derelict_mech: 2,
      ignivar_ember_sentinel: 2,
      ignivar_crucible_warden: 2,
    },
    mechanicDamageMultiplierByMob: {
      derelict_mech: 1.75,
      ignivar_ember_sentinel: 2,
      ignivar_crucible_warden: 4,
    },
    burnDamageMultiplierByMob: {
      ignivar_ember_sentinel: 2,
    },
    armorMultiplier: 1.2,
  },
  [IGNIVAR_MOLTEN_ASSEMBLY_ID]: {
    id: IGNIVAR_MOLTEN_ASSEMBLY_ID,
    difficulty: 'heroic',
    level: 22,
    healthMultiplier: 5 / 3,
    healthMultiplierByMob: {
      ignivar_ember_sentinel: 2,
      ignivar_crucible_warden: 2,
    },
    damageMultiplier: 1,
    addDamageMultiplier: 1,
    damageMultiplierByMob: {
      derelict_mech: 2,
      ignivar_ember_sentinel: 2,
      ignivar_crucible_warden: 2,
    },
    mechanicDamageMultiplierByMob: {
      derelict_mech: 1.75,
      ignivar_ember_sentinel: 2,
      ignivar_crucible_warden: 4,
    },
    burnDamageMultiplierByMob: {
      ignivar_ember_sentinel: 2,
    },
    armorMultiplier: 1.2,
  },
};

// Heroic Varkhul, Master's Assembly (the 50% add intermission): the factor on
// the three summoned add pools, on top of the per-role progression below.
// 1 restores the 2026-08-24 tuning that no live raid has cleared; 0.7 is the
// 2026-09 "very difficult, not impossible" line (rationale on the record).
export const VARKHUL_HEROIC_ADD_HEALTH_RETUNE = 0.7;

export const HEROIC_DUNGEON_TUNING: Record<string, HeroicDungeonTuning> = {
  hollow_crypt: {
    id: 'hollow_crypt',
    difficulty: 'heroic',
    level: 22,
    healthMultiplier: 3.8,
    // The trash pack budget (the tuning model above): was 20, the 500 floor.
    damageMultiplier: 9,
    // Marrow's Restless Bones from his Open Graves, on the shared 150
    // summoned-add floor with the other heroics
    // (tests/heroic_difficulty_floors.test.ts).
    addDamageMultiplier: 9.5,
    damageMultiplierByMob: {
      // The bosses keep their melee: the pre-budget dungeon-wide 20. The
      // Knellwyrm Morthen's rite raises spawns with no add role, so it needs
      // the entry too. Ilvane's two Choristers (and the ones her heroic
      // Encore raises again, spawned as copies with no add role) are her
      // trash-like adds: they ride the trash value above, which takes her
      // opening pull from about 570 to about 360 on the budget's bench.
      sexton_marrow: 20,
      rimeweb: 20,
      cantor_ilvane: 20,
      morthen: 20,
      crypt_knellwyrm: 20,
      // The lighter casters and the cutthroat were lifted onto the old floor
      // on their own (24, 24, 24, 23); they keep that lift in proportion. The
      // NON-elite Carrion Crows (no 1.5x elite swing; 66 on the old floor)
      // take a further tenth off: a flock of five is the dungeon's heaviest
      // pull, and a Crow Caller's flock call adds more of the same mid-fight.
      crypt_gravecaller_adept: 10.8,
      crypt_gravecaller_necromancer: 10.8,
      crypt_crow_caller: 10.8,
      crypt_ossuary_cutthroat: 10.35,
      crypt_carrion_crow: 26.7,
    },
    // The wing bosses were priced from target fight length x heroic party DPS
    // (about 230) on their level-22 templates: Sexton Marrow 70 s (11.4,
    // about 16,100 on 1,412), the Lady of the Bonechill 80 s (12, about
    // 18,400 on 1,532), Cantor Ilvane about 64 s on her own (10.4, about
    // 14,700 on 1,412) after her two Choristers, held to about 8 s each
    // (about 1,840 on 971). The owner's heroic playtest of 2026-10-12 ("she
    // lasted almost nothing", and the bosses should sit around 25,000 to
    // 30,000) replaced the three lengths with one pool: each wing boss
    // carries about 25,000 (the Lady 24,999, Marrow and Ilvane 24,996),
    // about 109 s at the planning 230, under Morthen's 28,800. The Choristers
    // keep their pool. The Lady's Frozen Embrace breaks on a share of her
    // pool, and heroic carries its own (LADY_TUNING.embraceBreakShareHeroic)
    // so the damage that frees the held stays the 1,103 it was: more health
    // was asked for, not a harder Embrace. Marrow and Ilvane have no such
    // share: his Tolls (66 and 33 percent) and her Crescendo (30 percent) are
    // phases of the fight and stretch with it (hollow_crypt.md 5 has what the
    // longer fights change). Pinned by tests/hollow_crypt_boss_pools.test.ts.
    healthMultiplierByMob: {
      sexton_marrow: 17.7,
      rimeweb: 16.32,
      cantor_ilvane: 17.7,
      hollow_chorister: 1.9,
      // Morthen: about 125 s of damage at about 230 beside his immune Rite
      // (about 28,800 on his 2,074 level-22 template pool).
      morthen: 13.9,
      // The Knellwyrm: the same 80 s at about 230 is 18,400 on its 1,909
      // level-22 template pool (it rode the dungeon-wide 3.8: 7,254, about
      // 32 s, its first Burning Knell due at 30 s). The Knell flies out of
      // reach for about 23 s on top, so the heroic finale runs about 100 s.
      crypt_knellwyrm: 9.64,
      // The Ossuary Drake, the Crypt's spawn-list miniboss. Heroic minibosses
      // sit in 15,000 to 20,000, clearly under the bosses' 25,000 (the owner,
      // 2026-10-12): twice the dungeon-wide 3.8 lands inside the band (15,872
      // where it had 7,936), so the plain doubling stands. The Knellwyrm
      // above (18,403) is the Crypt's other miniboss, already in the band.
      crypt_ossuary_drake: 3.8 * 2,
    },
    // Avoidable trash mechanics priced apart from the tank-swing floor (the
    // dungeon trash pass's balance audit): the necromancer's Grave Rupture
    // rode its x24 melee lift to 528 to 720 plus a 432 to 720 pool, a
    // one-shot of a full heroic cloth wearer (~1,250). At x12 the burst is 264 to 360 and the pool 72 to 120
    // a second (hollow_crypt_trash.ts). The adept keeps its x24 (its Grave
    // Bolt was priced on it before this pass; its volley's base is set for
    // it).
    // The wing bosses' mechanics are priced apart from the melee floor (the Bastion's
    // bands, cloth about 1,250 at 20 heroic): Marrow's Toll about 18 percent
    // (198 to 251: this factor times the Toll's own heroic tenth,
    // MARROW_TUNING.tollHeroicMult, set by the owner's playtest of 2026-10-12;
    // it was 180 to 228, about 16) and a cave-in about 22; an unsheltered
    // Lament about 27 (Lingering Lament stacks half again), her drop about
    // 66; Ilvane's completed Dirge or a note lane about 70 (a fumbled core
    // all but kills).
    // The pack budget lowered the trash melee factors under every trash kit
    // (a mob with no mechanic entry stamps its melee factor as
    // mechanicDamageMult), so each kit-carrying trash mob keeps its
    // pre-budget factor here and lands exactly what it did before.
    mechanicDamageMultiplierByMob: {
      crypt_ossuary_warrior: 20,
      crypt_gravecaller_adept: 24,
      crypt_chapel_gargoyle: 20,
      crypt_ossuary_cutthroat: 23,
      crypt_ossuary_drake: 20,
      bonechill_widow: 20,
      crypt_crow_caller: 24,
      crypt_carrion_crow: 66,
      crypt_gravecaller_necromancer: 12,
      sexton_marrow: 6,
      rimeweb: 5,
      cantor_ilvane: 8,
      // Morthen at 9 (hollow_crypt.md 5.4): Shadow Pulse 216 to 270 (about 19
      // percent, avoidable), a soul taken about 10, Grave Chill 27 a second
      // rising by 9 every 5 s, the Reap 495 to 585 (about 43, the tank's), a
      // wrong candle about 22, Grasp of the Grave 13 to 16 and a root.
      morthen: 9,
    },
    armorMultiplier: 1.3,
    finalBossId: 'morthen',
    marksPerParticipant: 1,
  },
  sunken_bastion: {
    id: 'sunken_bastion',
    difficulty: 'heroic',
    level: 22,
    healthMultiplier: 4.0,
    // The trash pack budget (the tuning model above): was 18, the 500 floor.
    damageMultiplier: 6.9,
    // Vael's drowned_thrall summons are non-elite. v0.30: boss-summoned adds
    // hit 40% softer across every heroic five-man (the 250 floor drops to
    // 150); a tanked triple wave stacked on the boss was still overwhelming
    // healers after the 2026-07 retune.
    addDamageMultiplier: 9.75,
    // The rework (docs/design/dungeon-rework/sunken_bastion.md): the bosses'
    // pools set per boss from target fight length x heroic party DPS (about
    // 230): Olen 80 s, Ossick 85 s, Vael 150 s; the Turretback Hermit 60 s.
    // The owner's heroic health bands (2026-10-12) then replaced the lengths
    // of everything but the final boss: a non-final boss carries about
    // 25,000 and a miniboss sits in 15,000 to 20,000, clearly under them
    // (the Finder's encounter list says which is which). Olen (12, 18,382)
    // and Ossick (12.75, 19,530) carry 24,999, about 109 s at the planning
    // 230; the Shipwreck Captain (7.3, 13,801), a miniboss, about 17,000
    // (74 s); the Gaol Turnkey (5.84, 11,041), the gaol's miniboss, about
    // 16,000 (70 s). Vael is untouched. Health only. None of the four has a
    // check sized by a share of its pool (the Iron Cage and the Drowned
    // Anchor break on hit counts, Olen's Oath and the cells are phases), and
    // none has an enrage, so nothing was compensated: the longer fights
    // bring more casts on the same clocks. Pinned by
    // tests/sunken_bastion_health_bands.test.ts.
    healthMultiplierByMob: {
      knight_commander_olen: 16.32,
      gaoler_ossick: 16.32,
      vael_the_mistcaller: 15.7,
      turretback_hermit: 8.99,
      gaol_turnkey: 8.46,
    },
    damageMultiplierByMob: {
      // The bosses and the two solo minibosses keep their melee: the
      // pre-budget dungeon-wide 18.
      knight_commander_olen: 18,
      gaoler_ossick: 18,
      vael_the_mistcaller: 18,
      turretback_hermit: 18,
      gaol_turnkey: 18,
      // The light trash (the warhound, the ranged arbalest and the
      // ward-casting mistweaver) carry softer templates and were lifted onto
      // the old floor on their own (19.6, 21.6, 21.6); they keep that lift
      // in proportion.
      bastion_warhound: 7.5,
      fogbound_arbalest: 8.3,
      mistweaver: 8.3,
    },
    // Avoidable mechanics priced apart from the tank-swing floor: a missed
    // trash dodge costs a cloth wearer about 40 percent (1,250 at level 20
    // heroic), a fumbled boss core is lethal, an unavoidable pulse 15 percent.
    // The pack budget's melee cut leaves every trash kit where it was: the
    // revenant's intercept and the mistweaver's kit keep their pre-budget
    // factors. The Drowned Sergeant needs no entry: its one damage kit (Loose
    // on My Mark) lands the ARBALESTS' bolts at their own x8, and an entry
    // would also move Olen's summoned soldiers (the same template).
    mechanicDamageMultiplierByMob: {
      bastion_revenant: 18,
      mistweaver: 21.6,
      drowned_watchman: 8,
      fogbound_arbalest: 8,
      barnacle_crawler: 8,
      bastion_warhound: 8,
      // The acolyte's Brine Column roots its victim for 4 s: at the x18 melee
      // lift it was 648 to 936 on a player who cannot step out (the trash
      // pass's balance audit). x8 makes it 288 to 416 (sunken_bastion.ts).
      tidebound_acolyte: 8,
      turretback_hermit: 8,
      knight_commander_olen: 6,
      gaoler_ossick: 6,
      vael_the_mistcaller: 6,
      gaol_turnkey: 6,
    },
    armorMultiplier: 1.3,
    finalBossId: 'vael_the_mistcaller',
    marksPerParticipant: 1,
  },
  drowned_temple: {
    id: 'drowned_temple',
    difficulty: 'heroic',
    level: 22,
    healthMultiplier: 5.2,
    // The trash pack budget (the tuning model above): was 16.5, the 500 floor.
    damageMultiplier: 6.4,
    // Ysolei's moonspawn summons are non-elite; 40% add nerf (v0.30), the
    // summoned floor drops from 250 to 150.
    addDamageMultiplier: 9.15,
    // The rework (docs/design/dungeon-rework/drowned_temple.md): the bosses'
    // pools set per boss from target fight length x heroic party DPS (about
    // 230): Selthe 90 s, the Colossus 100 s, Ysolei 150 s, the Hydra's heads
    // 55 s for the three.
    // The owner's heroic health bands (2026-10-12) then replaced the lengths
    // of everything but the final boss: a non-final boss carries about
    // 25,000 and a miniboss sits in 15,000 to 20,000 (the Finder's encounter
    // list says which is which, except for the Hydra: a boss by the owner's
    // ruling, its row pending). Choirmother Selthe (12.9, 20,650) carries
    // 25,004, about 109 s at the planning 230; the Colossus (23,003) already
    // sits beside the band and Ysolei is untouched. The Mere Hydra, a boss
    // by the owner's ruling, goes from 4,306 a head (2.4) to 8,333, about
    // 25,000 across the three: about 109 s at the planning 230 where it was
    // 56 s. Health only. Selthe has no check sized by her pool and no
    // enrage. The Hydra has one: a fallen head regrows 20 s later with a
    // SHARE of its pool, so heroic carries its own
    // (HYDRA_TUNING.regrowShareHeroic, read through hydraRegrowShare) and a
    // regrown head still stands up with the 2,153 it had. Its Enraged stacks
    // count the heads lying dead (two at most), not time, so the larger pool
    // cannot raise them past the design; what it does bring is a second
    // Tsunami and more Combined Breaths on the same clocks (measured once by
    // hand in real fights at 230 DPS and recorded in docs/design/
    // dungeon-rework/README.md section 6; no suite replays those fights). The
    // pools and the regrown head's 2,153 are pinned by
    // tests/drowned_temple_health_bands.test.ts.
    healthMultiplierByMob: {
      choirmother_selthe: 15.62,
      tideglass_colossus: 12.05,
      ysolei: 13.66,
      mere_hydra_head_left: 4.645,
      mere_hydra_head_center: 4.645,
      mere_hydra_head_right: 4.645,
    },
    damageMultiplierByMob: {
      // The bosses keep their melee: the pre-budget dungeon-wide 16.5, the
      // Mere Hydra's three heads included (all three can reach a tank who
      // holds the pool's front: each Snap reaches 8 yd).
      choirmother_selthe: 16.5,
      mere_hydra_head_left: 16.5,
      mere_hydra_head_center: 16.5,
      mere_hydra_head_right: 16.5,
      tideglass_colossus: 16.5,
      ysolei: 16.5,
      // The fodder pilgrims and the ranged siren carry softer templates and
      // were lifted onto the old floor on their own (27, 17.5); they keep
      // that lift in proportion.
      drowned_pilgrim: 10.5,
      moonlit_siren: 6.8,
    },
    // Avoidable mechanics priced apart from the tank-swing floor: a missed
    // trash dodge costs a cloth wearer about 40 percent (1,250 at level 20
    // heroic), a fumbled boss core is lethal, an unavoidable pulse 15 percent.
    // The pack budget's melee cut leaves the trash kits where they were: the
    // acolyte and the siren keep their pre-budget factors. The Moonmantle
    // Ray (pearlguard_sentinel) is the one deliberate move: it had NO entry,
    // so its Pearl Slam (Tidal Wingbeat, 7 yd around it) rode its x16.5 melee
    // lift (825 to 990, 66 to 79 percent of heroic cloth) while every sibling
    // trash kit sits on x5.5; it joins them (275 to 330).
    mechanicDamageMultiplierByMob: {
      pale_choir_acolyte: 16.5,
      moonlit_siren: 17.5,
      pearlguard_sentinel: 5.5,
      drowned_templeguard: 5.5,
      lagoon_snapper: 5.5,
      ice_wraith: 5.5,
      glimmerscale_lurker: 5.5,
      tidewisp: 5.5,
      mere_hydra_head_left: 6,
      mere_hydra_head_center: 6,
      mere_hydra_head_right: 6,
      choirmother_selthe: 4.5,
      tideglass_colossus: 5,
      ysolei: 5,
    },
    armorMultiplier: 1.25,
    finalBossId: 'ysolei',
    marksPerParticipant: 1,
  },
  gravewyrm_sanctum: {
    id: 'gravewyrm_sanctum',
    difficulty: 'heroic',
    level: 22,
    healthMultiplier: 4.0,
    // The trash pack budget (the tuning model above): was 15.5, the 500 floor.
    damageMultiplier: 5.1,
    // Velkhar's raised_bonewalker summons are non-elite; 40% add nerf
    // (v0.30), the summoned floor drops from 250 to 150.
    addDamageMultiplier: 8.55,
    // The Sanctum bosses must out-hit their retuned NORMAL selves (normal
    // floors them at 200-301 post-mitigation since the v0.30 fresh-group
    // pressure pass): 19x lands 652-708, comfortably above.
    // The Ice Tomb rework's pools from target fight length x heroic party DPS
    // (about 230): the Sledge Tusker 60 s, Korgath 105 s, Velkhar 100 s,
    // Korzul 160 s on the ground (phase B retunes them with their cores).
    // The owner's heroic health bands (2026-10-12) then replaced the lengths
    // of everything but the final boss: a non-final boss carries about
    // 25,000 and a miniboss sits in 15,000 to 20,000 (the Finder's encounter
    // list says which is which). Korgath's body (7.87, 18,391) carries
    // 25,004, about 109 s at the planning 230 with every chain broken; his
    // four shackles keep their pools. The Sledge Tusker, the miniboss (7.69,
    // 13,796), carries 16,002 (70 s). Velkhar (22,991) already sits beside
    // the band and Korzul is untouched. Health only. Neither has a check
    // sized by a share of its pool, and their enrages are phases (the Tusker
    // under 20 percent, Korgath under 30), not clocks, so nothing was
    // compensated. Korgath's Lockbound still takes 20 percent off per chain
    // left on, so a group that leaves chains on feels the larger body more.
    // Pinned by tests/gravewyrm_sanctum_health_bands.test.ts.
    healthMultiplierByMob: {
      sledge_tusker: 8.92,
      // Korgath's body about 25,000 plus four shackles of about 2,300.
      korgath_the_bound: 10.7,
      sanctum_shackle_hammer: 3.07,
      sanctum_shackle_tongs: 3.07,
      sanctum_shackle_anvil: 3.07,
      sanctum_shackle_bellows: 3.07,
      grand_necromancer_velkhar: 10.83,
      korzul_the_gravewyrm: 11.2,
    },
    damageMultiplierByMob: {
      korgath_the_bound: 19,
      grand_necromancer_velkhar: 19,
      korzul_the_gravewyrm: 19,
      // The solo miniboss keeps its melee: the pre-budget dungeon-wide 15.5.
      sledge_tusker: 15.5,
      // The lighter-swinging cultists and the NON-elite Rime Whelps were
      // lifted onto the old floor on their own (16.6, 16.6, 30.5); they keep
      // that lift in proportion, and the whelps take a further eighth off:
      // they come in fours, and every one of the dungeon's four heaviest
      // pulls is a whelp clutch.
      broodsworn_thawcaller: 5.5,
      broodsworn_pyre_tender: 5.5,
      rime_whelp: 8.8,
    },
    // Avoidable mechanics priced apart from the tank-swing floor: a missed
    // trash dodge costs a heroic cloth wearer about 40 percent, the Tusker's
    // avoidables about 45 percent (the five-man heroic convention). The pack
    // budget's melee cut moves no Sanctum kit: every kit-carrying trash mob
    // already has its entry here (the boneguard carries no kit).
    mechanicDamageMultiplierByMob: {
      sanctum_drakonid: 3,
      broodsworn_thawcaller: 3,
      broodsworn_goadsmith: 3,
      broodsworn_pyre_tender: 3,
      rime_whelp: 3,
      ogre_sledge_hauler: 3,
      glacier_splinter: 3,
      sledge_tusker: 2.5,
      // Korgath's chain kit: a missed avoidable costs a heroic cloth wearer
      // about 45 percent, a fumbled Strain or Stomp about 55 (the five-man
      // heroic boss convention).
      korgath_the_bound: 2.5,
      // The bosses' telegraphed mechanics on the five-man heroic factor.
      grand_necromancer_velkhar: 2.5,
      // Korzul's landed kit at the five-man heroic boss factor (the
      // quench-water lands 60 x 2.5 = 150 a second, design 6.3).
      korzul_the_gravewyrm: 2.5,
    },
    armorMultiplier: 1.2,
    finalBossId: 'korzul_the_gravewyrm',
    marksPerParticipant: 1,
  },
  // Palmreach's open-field five-man. The broad route and two rare elites use
  // the same level-22 Heroic pin as the other endgame leveling dungeons.
  wildheart_basin: {
    id: 'wildheart_basin',
    difficulty: 'heroic',
    level: 22,
    healthMultiplier: 4.0,
    // The trash pack budget (the tuning model above): was 17.25, the old
    // 500 floor solved at the basin's weakest spawn-list mob.
    damageMultiplier: 7.5,
    // The kit adds (the Sunbone Totems, the Howdah Hexcaller, the Gorgebloom's
    // Thorn Sprouts) ride the trash kit's spawner, never summonAdds; kept at
    // the half convention (half the pre-budget 17.25).
    addDamageMultiplier: 8.625,
    // The rework's pools from target fight length x heroic party DPS (about
    // 230): the Saurian 65 s, the Beastmaster and his jaguar 100 s on one
    // shared pool (about 23,000), the Gorgebloom 100 s, Zulgar 160 s.
    healthMultiplierByMob: {
      great_saurian: 8.36,
      wildheart_beastmaster: 11.04,
      fanglord_jaguar: 13.34,
      the_gorgebloom: 12.05,
      wildheart_high_priest: 9.98,
    },
    damageMultiplierByMob: {
      // The bosses, the Beastmaster's jaguar and the solo Great Saurian keep
      // their melee: the pre-budget dungeon-wide 17.25. The Beastmaster and
      // his jaguar measured about 445 together on the budget's bench, inside
      // the heaviest-pull line, so the jaguar is not cut.
      wildheart_beastmaster: 17.25,
      fanglord_jaguar: 17.25,
      the_gorgebloom: 17.25,
      wildheart_high_priest: 17.25,
      great_saurian: 17.25,
      // The NON-elite raptors were lifted onto the old floor on their own
      // (30.5); they keep that lift in proportion less a further seventh: a
      // stalker and four raptors is the heaviest pull, twice over.
      basin_raptor: 11.4,
    },
    // Avoidable mechanics priced apart from the tank-swing floor: a missed
    // trash dodge costs a heroic cloth wearer about 40 percent, the Saurian's
    // and the three bosses' avoidables about 45 percent (the five-man heroic
    // convention): their mechanics are stated landed on normal, so 2.5x here.
    // The pack budget's melee cut leaves the trash kits where they were: the
    // stalker, ravager and hexcaller kits keep their pre-budget factor.
    mechanicDamageMultiplierByMob: {
      wildheart_stalker: 17.25,
      wildheart_ravager: 17.25,
      wildheart_hexcaller: 17.25,
      sunbone_totem_binder: 3,
      sunbone_totem: 3,
      sunbone_dread_totem: 3,
      basin_raptor: 3,
      spore_toad: 3,
      vine_lasher: 3,
      howdah_hexcaller: 3,
      thorn_sprout: 3,
      great_saurian: 2.5,
      wildheart_beastmaster: 2.5,
      fanglord_jaguar: 2.5,
      the_gorgebloom: 2.5,
      wildheart_high_priest: 2.5,
    },
    armorMultiplier: 1.2,
    finalBossId: 'wildheart_high_priest',
    marksPerParticipant: 1,
  },
  // The 10-player raid arena. The encounter-script add waves are held to the
  // five-man 500 line through the per-mob map, because their base weapon
  // damage spans a 2x spread (the priest add swings less than half as hard as
  // a Royal Guard). The percentage mechanics scale on heroic in the
  // encounter script (Soul Rend 1.5x, Deathless Rage lethal on a failed
  // wardstone channel; see encounters/nythraxis.ts), and Gravebreaker derives
  // from boss.weapon, so both track this table without extra wiring. The
  // attunement dungeon nythraxis_crypt is story content and deliberately has
  // NO heroic record. The daily raid lockout is difficulty-scoped (the
  // :heroic key beside the plain dungeon id): one normal AND one heroic
  // Nythraxis kill per day.
  //
  // Boss-only melee retune (2026-09-07): raw swing 367..573 via its own
  // damageMultiplierByMob entry below, ~90% of heroic Varkhul's own boss
  // (407..637). damageMultiplier (7.25) is no longer read by the boss;
  // percentage mechanics (Dread Curse, Soul Rend, fire patches) stay
  // unchanged. Gravebreaker's splash follows the reduced swing.
  nythraxis_boss_arena: {
    id: 'nythraxis_boss_arena',
    difficulty: 'heroic',
    level: 22,
    healthMultiplier: 3.2,
    damageMultiplier: 7.25,
    // The raid's add waves spawn through the encounter script
    // (encounters/nythraxis.ts), never spawnBossAdds, so this field is inert
    // there; it mirrors damageMultiplier to state that nothing is softened.
    addDamageMultiplier: 7.25,
    // 2026-07 retune: the raid's add waves drop from the five-man 500 line to
    // the summoned 250 floor; their mechanics (Malric's ramping boss heal,
    // Aldren's cleave, Voss's taunt immunity) stay the real threat.
    damageMultiplierByMob: {
      nythraxis_scourge_of_thornpeak: 1.488,
      nythraxis_skeleton_warrior: 3.75,
      nythraxis_heroic_warrior_add: 3.75,
      nythraxis_heroic_priest_add: 8,
      nythraxis_heroic_rogue_add: 6,
    },
    // Skeleton waves at 1.2x their NORMAL-mode pool (3,768 vs 3,137): phase 1
    // must stop out-massing the boss (a six-wave phase 1 at the raid-wide 3.2x
    // carried more add HP than the 30% boss push it gated). The heroic court
    // trio deliberately keeps the full 3.2x: measured off the critical path,
    // and its respawn gate (only after the previous court dies) self-limits.
    healthMultiplierByMob: {
      nythraxis_skeleton_warrior: 2.22,
      // Bone Spikes are a DPS target-switch check, not a health sponge: the
      // SAME 1,000 pool as normal (owner call, 2026-09-10; the redo shipped
      // 1.5x at 1,500). Heroic already stacks one more victim per cast, a
      // shorter cadence, a faster drain, and level-22 spikes the level-20 raid
      // misses more often, so a bigger pool on top compounded into an
      // overtuned check. The 2.0 mirrors the normal table's shared multiplier
      // instead of falling through to the raid-wide 3.2x.
      nythraxis_bone_spike: 2.0,
      // The boss alone: 192,000 on the 60,000 template (owner call after the
      // first playtest, 2026-09-04; the redo tried 230,000).
      nythraxis_scourge_of_thornpeak: 192_000 / 60_000,
    },
    armorMultiplier: 1.2,
    finalBossId: 'nythraxis_scourge_of_thornpeak',
    marksPerParticipant: 3,
  },
  // Ignivar's development raid tier. This record makes an explicit Heroic
  // claim possible while Normal continues to use the untouched base template.
  // The multipliers remain provisional while full-raid telemetry is gathered.
  // A parse-calibrated full-BiS raid simulation reduced the initial health and
  // damage values, which prevented every tested composition from killing.
  // Damage tuning applies to spawn-time weapon values. Encounter-owned max-HP
  // mechanics keep their authored percentages. The Heart has no attacks, so its
  // add multiplier is currently an inert mirror of the dungeon-wide value.
  ignivar_raid_arena: {
    id: 'ignivar_raid_arena',
    difficulty: 'heroic',
    level: 22,
    healthMultiplier: 1.75,
    damageMultiplier: 2,
    addDamageMultiplier: 2,
    armorMultiplier: 1.2,
    finalBossId: 'ignivar_herald_of_the_last_flame',
    marksPerParticipant: 3,
  },
  ignivar_inner_crucible: {
    id: 'ignivar_inner_crucible',
    difficulty: 'heroic',
    level: 22,
    healthMultiplier: 5 / 3,
    // Boss: 120k -> 200k. Add overrides pin the per-role Heroic progression
    // after the shared level transform (Sentinel +20%, Warden +25%, Artificer
    // +30% over their level-22 pools), then apply the 2026-09 adds-phase retune.
    // The 1200 / 1395 / 2170 figures are pre-elite: createMob multiplies every
    // elite pool by 2.3, so the spawned Heroic adds were 3,312 / 4,011 / 6,488
    // (88,500 HP across the 20 wave adds and 3 Artificers of the Master's
    // Assembly, 1,264 raid DPS with zero downtime inside the 70 s cap).
    // Live raids realize a median 696 DPS on those adds (best pull 865), and
    // no Heroic Varkhul pull has finished the intermission; a Monte Carlo of
    // the shipped encounter (tmp study, 2026-09-06) needed about 1,240 realized
    // add DPS for a coin flip even with perfect beam soaks and interrupts.
    // VARKHUL_HEROIC_ADD_HEALTH_RETUNE scales the three intermission adds to
    // 0.7x (2,318 / 2,807 / 4,542, 61,950 HP, 885 zero-downtime DPS, still
    // above Normal's 824 and still a hard check where Normal's meltdown is
    // survivable). Measured with perfect execution: the raid wiping today
    // clears about one pull in eight, a raid at its Heroic Ignivar output
    // about four in five. Timers, wave count, heat and the meltdown are
    // deliberately untouched: a longer cap alone spawns more Artificers and
    // more heat, and did not help. Pinned by tests/ignivar_varkhul_health.test.ts.
    healthMultiplierByMob: {
      ignivar_ember_sentinel: ((1200 * 1.2) / 1300) * VARKHUL_HEROIC_ADD_HEALTH_RETUNE,
      ignivar_crucible_warden: ((1395 * 1.25) / 1505) * VARKHUL_HEROIC_ADD_HEALTH_RETUNE,
      ignivar_cinder_artificer: ((2170 * 1.3) / 2330) * VARKHUL_HEROIC_ADD_HEALTH_RETUNE,
    },
    damageMultiplier: (251.5 * 1.35) / 272.5,
    addDamageMultiplier: 1,
    damageMultiplierByMob: {
      ignivar_ember_sentinel: (101.8 * 1.25) / 110.2,
      ignivar_crucible_warden: (92.2 * 1.25) / 99.8,
      ignivar_cinder_artificer: 1,
    },
    mechanicDamageMultiplierByMob: {
      ignivar_ember_sentinel: 1.25,
    },
    burnDamageMultiplierByMob: {
      ignivar_ember_sentinel: 1.25,
    },
    armorMultiplier: 1.2,
    finalBossId: 'varkhul_forgefather_of_the_last_flame',
    marksPerParticipant: 3,
  },
};
