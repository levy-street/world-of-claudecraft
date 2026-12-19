/*
 * Maps a Book of Deeds deed id to its Epic (EOS / EGS) achievement API id for
 * the server-side mirror that pushes unlocks to Epic Online Services.
 *
 * Stability contract (D14): once an achievement id has shipped to the Epic
 * Developer Portal it is PERMANENT. Renaming one orphans every player's
 * existing Epic unlock for that achievement, so entries here may be ADDED but
 * never renamed or reused. Treat a shipped achievement id the way you treat a
 * persisted id.
 *
 * At most 100 entries: matches the Steam App Admin soft cap used by the twin
 * map, and is a practical portal authoring bound for v1. Hidden deeds may
 * legitimately appear in this map; they are registered as hidden achievements
 * in the Epic portal.
 *
 * Launch set: the same deed set the Steam map ships, with the same ACH_* id
 * strings so portal authoring can keep one id vocabulary across storefronts.
 * Partner-site / portal registration of these ids is a maintainer release task
 * (Phase 8), not a code gate.
 */

export const ACHIEVEMENT_MAP: Record<string, string> = {
  prog_first_steps: 'ACH_FIRST_STEPS',
  prog_double_digits: 'ACH_DOUBLE_DIGITS',
  prog_level_cap: 'ACH_LEVEL_CAP',
  prog_talented: 'ACH_TALENTED',
  prog_full_build: 'ACH_FULL_BUILD',
  prog_veteran: 'ACH_VETERAN',
  prog_eternal: 'ACH_ETERNAL',
  prog_prestige: 'ACH_PRESTIGE',
  prog_master_gatherer: 'ACH_MASTER_GATHERER',
  prog_crown_below: 'ACH_CROWN_BELOW',
  prog_mere_at_rest: 'ACH_MERE_AT_REST',
  prog_tools_of_the_trade: 'ACH_TOOLS_OF_THE_TRADE',
  // Professions 2.0 marquee deeds: the three titled milestones join the mirror.
  prog_guildsworn: 'ACH_GUILDSWORN',
  prog_masterwright: 'ACH_MASTERWRIGHT',
  prog_master_angler: 'ACH_MASTER_ANGLER',
  cmb_first_blood: 'ACH_FIRST_BLOOD',
  cmb_slayer: 'ACH_SLAYER',
  cmb_first_fall: 'ACH_FIRST_FALL',
  dgn_hollow_crypt: 'ACH_HOLLOW_CRYPT',
  dgn_sunken_bastion: 'ACH_SUNKEN_BASTION',
  dgn_drowned_temple: 'ACH_DROWNED_TEMPLE',
  dgn_gravewyrm_sanctum: 'ACH_GRAVEWYRM_SANCTUM',
  dgn_nythraxis: 'ACH_NYTHRAXIS',
  dgn_nythraxis_heroic: 'ACH_NYTHRAXIS_HEROIC',
  dgn_nythraxis_crypt: 'ACH_NYTHRAXIS_CRYPT',
  dgn_thornpeak_rounds: 'ACH_THORNPEAK_ROUNDS',
  dgn_deepward: 'ACH_DEEPWARD',
  dgn_mark_circuit: 'ACH_MARK_CIRCUIT',
  dgn_korzul_flawless: 'ACH_KORZUL_FLAWLESS',
  dgn_sanctum_speed: 'ACH_SANCTUM_SPEED',
  dgn_nythraxis_wardens: 'ACH_NYTHRAXIS_WARDENS',
  dgn_nythraxis_deathless: 'ACH_NYTHRAXIS_DEATHLESS',
  cmb_thunzharr: 'ACH_THUNZHARR',
  cmb_thunzharr_unbroken: 'ACH_THUNZHARR_UNBROKEN',
  dlv_reliquary: 'ACH_RELIQUARY',
  dlv_litany: 'ACH_LITANY',
  dlv_lore_journal: 'ACH_DELVE_JOURNAL',
  dlv_solo_heroic: 'ACH_SOLO_HEROIC',
  dlv_tumbler_premium: 'ACH_TUMBLER_PREMIUM',
  dlv_nhalia_bells: 'ACH_NHALIA_BELLS',
  chr_vale_chapter_iii: 'ACH_VALE_CHAPTER_III',
  chr_marsh_chapter_iii: 'ACH_MARSH_CHAPTER_III',
  chr_peaks_chapter_iii: 'ACH_PEAKS_CHAPTER_III',
  col_discovery_25: 'ACH_DISCOVERY_25',
  col_discovery_250: 'ACH_DISCOVERY_250',
  col_first_epic: 'ACH_FIRST_EPIC',
  col_first_legendary: 'ACH_FIRST_LEGENDARY',
  col_seven_regalia: 'ACH_SEVEN_REGALIA',
  col_all_slots: 'ACH_ALL_SLOTS',
  col_glimmerfin: 'ACH_GLIMMERFIN',
  // Phase 18 Reliquary rewards ladder: the Curator rank milestones plus the
  // completion / Illumination deeds join the mirror, the same id vocabulary
  // as the Steam twin. Registration of these ids in the Epic Developer
  // Portal is a maintainer release task.
  col_reliquary_rank_2: 'ACH_RELIQUARY_RANK_2',
  col_reliquary_rank_3: 'ACH_RELIQUARY_RANK_3',
  col_reliquary_rank_4: 'ACH_RELIQUARY_RANK_4',
  col_reliquary_rank_5: 'ACH_RELIQUARY_RANK_5',
  col_reliquary_complete: 'ACH_RELIQUARY_COMPLETE',
  col_reliquary_conquerors: 'ACH_RELIQUARY_CONQUERORS',
  col_reliquary_illum_nythraxis_heroic: 'ACH_RELIQUARY_ILLUM_NYTHRAXIS_HEROIC',
  col_reliquary_illum_thunzharr: 'ACH_RELIQUARY_ILLUM_THUNZHARR',
  col_reliquary_illum_gravewyrm_heroic: 'ACH_RELIQUARY_ILLUM_GRAVEWYRM_HEROIC',
  pvp_arena_1v1_1750: 'ACH_ARENA_1V1_1750',
  pvp_arena_1v1_1900: 'ACH_ARENA_1V1_1900',
  pvp_arena_2v2_1900: 'ACH_ARENA_2V2_1900',
  pvp_duel_first_win: 'ACH_DUEL_FIRST_WIN',
  // Retired 2026-12-18 with their deeds (docs/design/deeds.md rule 5): the
  // Vale Cup and Fiesta modes left the game, so these eight ids leave the map.
  // Their ACH names stay registered in the store portal and must never be
  // reused: ACH_VCUP_FIRST_WIN, ACH_VCUP_WINS_25, ACH_VCUP_HAT_TRICK,
  // ACH_VCUP_GOLDEN_GOAL, ACH_VCUP_CLEAN_SHEET, ACH_FIESTA_FIRST_WIN,
  // ACH_FIESTA_DOUBLE, ACH_FIESTA_FULL_BUILD.
  soc_first_party: 'ACH_FIRST_PARTY',
  soc_full_house: 'ACH_FULL_HOUSE',
  soc_guild_joined: 'ACH_GUILD_JOINED',
  soc_first_trade: 'ACH_FIRST_TRADE',
  soc_first_sale: 'ACH_FIRST_SALE',
  soc_meet_bursar: 'ACH_MEET_BURSAR',
  soc_wyrms_hoard: 'ACH_WYRMS_HOARD',
  exp_world_traveler: 'ACH_WORLD_TRAVELER',
  feat_book_complete: 'ACH_BOOK_COMPLETE',
  hid_fall_death: 'ACH_FALL_DEATH',
  hid_roll_hundred: 'ACH_ROLL_HUNDRED',
  hid_bountiful_coffer: 'ACH_BOUNTIFUL_COFFER',
  hid_codfather: 'ACH_CODFATHER',
};

export const MAX_EPIC_ACHIEVEMENTS = 100;
