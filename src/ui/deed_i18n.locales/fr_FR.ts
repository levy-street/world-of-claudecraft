// Deed name / desc / title locale table for fr_FR (data-as-code, size-exempt).
// One per-base-locale chunk behind DEED_LOCALE_LOADERS in deed_i18n.ts, so a
// visitor downloads only their own locale's deed strings. Split verbatim from
// the former deed_i18n.newlocales.ts single chunk; values carry no em or en
// dashes (repo copy rule). English (en / en_CA) resolves to the authored
// source before this table is consulted.
import type { DeedLocaleTable } from '../deed_i18n';

export const table: DeedLocaleTable = {
  prog_ready_for_an_adventure: {
    name: "Prêt pour l'aventure",
    desc: "Diplômez-vous du Rivage de l'Épreuve : terminez chaque leçon de l'île, puis sonnez la cloche du bac pour rentrer à Eastbrook.",
  },
  exp_dawnhold_castle: {
    name: 'Une porte ouverte sur le jardin',
    desc: 'Rendez visite au Château Dawnhold et flânez dans ses salles baignées de soleil.',
  },
  exp_the_last_keep: {
    name: 'Les salles silencieuses',
    desc: 'Franchissez les portes du Dernier Donjon et parcourez ses salles silencieuses.',
  },
  pvp_bg_first_capture: {
    name: 'Bannière en main',
    desc: 'Capturez un drapeau dans les Champs de Thornhollow.',
  },
  pvp_bg_first_win: {
    name: 'Thornhollow tient bon',
    desc: 'Remportez une bataille aux Champs de Thornhollow.',
  },
  pvp_bg_wins_25: {
    name: 'Gardien de Thornhollow',
    desc: 'Remportez 25 batailles aux Champs de Thornhollow.',
    title: 'Porte-étendard',
  },
  pvp_bg_captures_100: {
    name: 'Cent bannières',
    desc: 'Capturez 100 drapeaux dans les Champs de Thornhollow au cours de votre carrière.',
  },
  dgn_rift: {
    name: 'Marcheur des failles',
    desc: "Nettoyez une faille en vainquant son boss d'étage.",
  },
  dgn_rift_s_rank: {
    name: 'Souverain des failles',
    desc: "Nettoyez une faille de rang S, le palier le plus difficile qu'un portail de faille puisse faire apparaître.",
  },
  pvp_honor_sergeant: {
    name: 'Brise-lignes',
    desc: "Gagnez 10 000 points d'honneur au cours de votre vie de personnage. Les dépenser ne vous fait jamais perdre ce rang.",
    title: 'Brise-lignes',
  },
  pvp_honor_knight_lieutenant: {
    name: 'Ravageur des champs',
    desc: "Gagnez 40 000 points d'honneur au cours de votre vie de personnage, une vraie saison de guerre derrière vous.",
    title: 'Ravageur des champs',
  },
  pvp_honor_field_marshal: {
    name: 'Couronné par la guerre',
    desc: "Gagnez 150 000 points d'honneur au cours de votre vie de personnage. Rare sur n'importe quel royaume, et c'est voulu ainsi.",
    title: 'Couronné par la guerre',
  },
  chr_drakemaw_broodlord: {
    name: 'Brise-Couvée',
    desc: 'Terrassez un Seigneur de couvée du Drakemaw au milieu de ses œufs, à travers le cri, le fauchage et le feu.',
  },
  chr_maw_matriarch: {
    name: 'Le ciel se tait',
    desc: 'Terrassez Cindraleth, Matriarche de la Gueule, dans son perchoir de cratère au-dessus du Drakemaw.',
  },
  chr_frostveil_gatherer: {
    name: 'Recolte en terrasses',
    desc: 'Recoltez un filon de minerai, un bosquet de bois et un carre d herbes a Frostveil.',
  },
  chr_frostveil_first_cast: {
    name: 'Premiere glace sur le lac',
    desc: 'Pechez un poisson dans les eaux de Frostveil.',
  },
  chr_amberfall_gatherer: {
    name: 'La recolte d Amberfall',
    desc: 'Recoltez un filon de minerai, un bosquet de bois et un carre d herbes a Amberfall.',
  },
  chr_amberfall_first_cast: {
    name: 'Une prise du grand marais',
    desc: 'Pechez un poisson dans les eaux d Amberfall.',
  },
  chr_nightbloom_gatherer: {
    name: 'La recolte reveuse',
    desc: 'Recoltez un filon de minerai, un bosquet de bois et un carre d herbes a Nightbloom.',
  },
  chr_nightbloom_first_cast: {
    name: 'Une ondulation sur la Source lunaire',
    desc: 'Pechez un poisson dans les eaux de Nightbloom.',
  },
  chr_wraithwood_gatherer: {
    name: 'Recolte sous la canopee',
    desc: 'Recoltez un filon de minerai, un bosquet de bois et un carre d herbes a Wraithwood.',
  },
  chr_wraithwood_first_cast: {
    name: 'Un lancer dans la baie miroir',
    desc: 'Pechez un poisson dans les eaux de Wraithwood.',
  },
  chr_palmreach_gatherer: {
    name: 'Recolte sur la greve aux palmes',
    desc: 'Recoltez un filon de minerai, un bosquet de bois et un carre d herbes a Palmreach.',
  },
  chr_palmreach_first_cast: {
    name: 'Lancer dans le lagon saphir',
    desc: 'Pechez un poisson dans les eaux de Palmreach.',
  },
  chr_evergarden_gatherer: {
    name: 'La generosite du parterre',
    desc: 'Recoltez un filon de minerai, un bosquet de bois et un carre d herbes a Evergarden.',
  },
  chr_evergarden_first_cast: {
    name: 'Un lancer sur l etang aux petales',
    desc: 'Pechez un poisson dans les eaux d Evergarden.',
  },
  pvp_card_duel_first_win: {
    name: 'Faire la loi',
    desc: 'Remportez un Duel de cartes auprès du Maître des cartes.',
  },
  prog_first_steps: {
    name: 'Premiers pas',
    desc: 'Atteignez le niveau 2 et faites votre premier pas sur une longue route.',
  },
  prog_finding_your_feet: {
    name: 'Prendre ses marques',
    desc: 'Atteignez le niveau 5 ; les terres sauvages semblent déjà un peu moins vastes.',
  },
  prog_double_digits: {
    name: 'Deux chiffres',
    desc: 'Atteignez le niveau 10 et débloquez vos talents.',
  },
  prog_the_long_middle: { name: 'Au milieu du gué', desc: 'Atteignez le niveau 15.' },
  prog_level_cap: {
    name: 'La vue depuis le sommet',
    desc: 'Atteignez le niveau 20, le niveau maximum.',
  },
  prog_well_rested: {
    name: 'Bien reposé',
    desc: "Installez-vous dans une auberge jusqu'à avoir gagné de l'expérience de repos.",
  },
  prog_talented: { name: 'Un point bien placé', desc: 'Dépensez votre premier point de talent.' },
  prog_specialized: {
    name: "Déclaration d'intention",
    desc: 'Choisissez une spécialisation et apprenez sa technique emblématique.',
  },
  prog_deep_roots: {
    name: 'Racines profondes',
    desc: 'Dépensez un point de talent dans un talent de la dernière rangée.',
  },
  prog_full_build: {
    name: 'Les six au complet',
    desc: 'Choisissez une option dans chacune des six rangées de talents d’un même build.',
  },
  prog_veteran: {
    name: 'Vétéran',
    desc: "Gagnez 250 000 points d'expérience cumulés.",
    title: 'Vétéran',
  },
  prog_champion: {
    name: 'Champion',
    desc: "Gagnez 500 000 points d'expérience cumulés.",
    title: 'Champion',
  },
  prog_paragon: {
    name: 'Parangon',
    desc: "Gagnez 1 000 000 points d'expérience cumulés.",
    title: 'Parangon',
  },
  prog_mythic: {
    name: 'Mythique',
    desc: "Gagnez 2 500 000 points d'expérience cumulés.",
    title: 'Mythique',
  },
  prog_eternal: {
    name: 'Éternel',
    desc: "Gagnez 5 000 000 points d'expérience cumulés.",
    title: 'Éternel',
  },
  prog_prestige: {
    name: 'Tout recommencer',
    desc: 'Atteignez le niveau maximum, remplissez la barre une fois de plus et réclamez le rang de prestige 1.',
  },
  prog_prestige_5: { name: 'Les vieilles habitudes', desc: 'Atteignez le rang de prestige 5.' },
  prog_prestige_10: { name: 'Mouvement perpétuel', desc: 'Atteignez le rang de prestige 10.' },
  prog_first_harvest: {
    name: 'Les fruits de la terre',
    desc: 'Exploitez votre premier point de récolte.',
  },
  prog_mining_100: {
    name: 'Le minerai dans le sang',
    desc: 'Atteignez 100 points de maîtrise en Minage.',
  },
  prog_logging_100: {
    name: 'Fendeur de bois de cœur',
    desc: 'Atteignez 100 points de maîtrise en Bûcheronnage.',
  },
  prog_herbalism_100: {
    name: 'Maître des prés',
    desc: 'Atteignez 100 points de maîtrise en Herboristerie.',
  },
  prog_master_gatherer: {
    name: 'Maître récolteur',
    desc: 'Atteignez 100 points de maîtrise dans trois métiers de récolte différents.',
  },
  prog_first_craft: { name: 'Fait main', desc: 'Réussissez votre première fabrication.' },
  prog_craft_specialist: {
    name: 'Secrets de métier',
    desc: "Atteignez 75 points de compétence dans un métier d'artisanat et débloquez ses avantages de spécialisation.",
  },
  prog_around_the_ring: {
    name: 'Le tour du cercle',
    desc: "Atteignez 25 points de compétence dans cinq métiers d'artisanat différents.",
  },
  cmb_first_blood: { name: 'Premier sang', desc: 'Vainquez votre premier ennemi.' },
  cmb_slayer: { name: 'Pourfendeur', desc: 'Vainquez 1 000 ennemis.' },
  cmb_legion_of_one: { name: 'Une légion à soi seul', desc: 'Vainquez 10 000 ennemis.' },
  cmb_heavy_hitter: { name: 'Cogneur', desc: 'Infligez 500 000 points de dégâts au total.' },
  cmb_critical_eye: { name: 'Œil critique', desc: 'Portez 500 coups critiques.' },
  cmb_giantslayer: {
    name: 'Tueur de géants',
    desc: "Portez le coup fatal à un ennemi d'au moins cinq niveaux au-dessus du vôtre.",
  },
  cmb_first_fall: {
    name: 'On se relève',
    desc: 'Mourez pour la première fois ; cela arrive même aux meilleurs.',
  },
  dgn_hollow_crypt: {
    name: 'Brise-crypte',
    desc: 'Vainquez Morthen le Gravecaller dans la Crypte creuse.',
  },
  dgn_sunken_bastion: {
    name: 'Le Fogbinder délié',
    desc: 'Vainquez Vael le Fogbinder dans le Bastion englouti.',
  },
  dgn_drowned_temple: {
    name: 'Noyer la Lune',
    desc: 'Vainquez Ysolei, avatar de la Lune noyée, dans le Temple noyé.',
  },
  dgn_gravewyrm_sanctum: {
    name: 'Le wyrm des profondeurs',
    desc: 'Vainquez Korzul le Gravewyrm dans le Sanctuaire du Gravewyrm.',
  },
  dgn_hollow_crypt_heroic: {
    name: 'Héroïque : la Crypte creuse',
    desc: 'Vainquez Morthen le Gravecaller dans la Crypte creuse en difficulté héroïque.',
  },
  dgn_sunken_bastion_heroic: {
    name: 'Héroïque : le Bastion englouti',
    desc: 'Vainquez Vael le Fogbinder dans le Bastion englouti en difficulté héroïque.',
  },
  dgn_drowned_temple_heroic: {
    name: 'Héroïque : le Temple noyé',
    desc: 'Vainquez Ysolei, avatar de la Lune noyée, dans le Temple noyé en difficulté héroïque.',
  },
  dgn_gravewyrm_sanctum_heroic: {
    name: 'Héroïque : le Sanctuaire du Gravewyrm',
    desc: 'Vainquez Korzul le Gravewyrm dans le Sanctuaire du Gravewyrm en difficulté héroïque.',
  },
  dgn_nythraxis: {
    name: "Le Fléau n'est plus",
    desc: 'Vainquez Nythraxis, Fléau de Thornpeak, au-delà de la porte royale scellée.',
  },
  dgn_nythraxis_heroic: {
    name: "Héroïque : le Fléau n'est plus",
    desc: 'Vainquez Nythraxis, Fléau de Thornpeak, en difficulté héroïque.',
  },
  dgn_thornpeak_rounds: {
    name: 'La grande tournée',
    desc: 'Terminez la Crypte creuse, le Bastion englouti, le Temple noyé et le Sanctuaire du Gravewyrm.',
  },
  dgn_deepward: {
    name: 'Gardien des profondeurs',
    desc: 'Triomphez de chaque donjon, du raid et des deux plongées en difficulté héroïque.',
  },
  dgn_mark_circuit: {
    name: 'Le grand circuit',
    desc: 'Gagnez des Marques héroïques dans les quatre donjons héroïques en une seule journée.',
  },
  dgn_boss_clears_50: {
    name: 'Cinquante portes plus bas',
    desc: 'Vainquez 50 boss de fin de donjon.',
  },
  dgn_morthen_flawless: {
    name: 'Sans tomber sur un os',
    desc: "Vainquez Morthen le Gravecaller en difficulté héroïque sans qu'aucun membre du groupe ne meure.",
  },
  dgn_morthen_trio: {
    name: 'Trois contre la tombe',
    desc: 'Vainquez Morthen le Gravecaller à trois joueurs ou moins.',
  },
  dgn_olen_arc: {
    name: 'Esquiver la faucheuse',
    desc: "Vainquez le chevalier-commandant Olen sans que son Arc faucheur ne touche personne d'autre que sa cible du moment.",
  },
  dgn_vael_thralls: {
    name: 'Serviteur de personne',
    desc: "Vainquez Vael le Fogbinder alors que chaque Serviteur noyé qu'il appelle a déjà été abattu.",
  },
  dgn_ysolei_moonspawn: {
    name: "Jusqu'à la dernière engeance",
    desc: "Vainquez Ysolei alors que chaque Engeance de lune qu'elle appelle a déjà été abattue.",
  },
  dgn_ysolei_flawless: {
    name: 'Les yeux secs',
    desc: "Vainquez Ysolei, avatar de la Lune noyée, en difficulté héroïque sans qu'aucun membre du groupe ne meure.",
  },
  dgn_velkhar_bonewalkers: {
    name: 'Restez enterrés',
    desc: 'Vainquez le grand nécromancien Velkhar en ayant détruit chaque Marche-os relevé avant que Velkhar ne tombe.',
  },
  dgn_korzul_flawless: {
    name: 'Terrasse-wyrm',
    desc: "Vainquez Korzul le Gravewyrm en difficulté héroïque sans qu'aucun membre du groupe ne meure.",
    title: 'Terrasse-wyrm',
  },
  dgn_sanctum_speed: {
    name: 'Course du Sanctum',
    desc: 'Vainquez Korzul le Gravewyrm dans les 15 minutes suivant la prise du Sanctuaire du Gravewyrm par votre groupe.',
  },
  dgn_nythraxis_gravebreaker: {
    name: 'Ne plier devant aucun roi',
    desc: "Vainquez Nythraxis sans que Brise-tombe ne frappe personne d'autre que sa cible du moment.",
  },
  dgn_nythraxis_wardens: {
    name: 'Gardiens des pierres de garde',
    desc: "Vainquez Nythraxis en brisant chaque Rage immortelle avant qu'elle ne frappe.",
  },
  dgn_nythraxis_deathless: {
    name: "Nul n'est plus immortel",
    desc: "Vainquez Nythraxis, Fléau de Thornpeak, en difficulté héroïque sans qu'un seul membre du raid ne meure.",
    title: "l'Immortel",
  },
  cmb_thunzharr: {
    name: 'La montagne est tombée',
    desc: 'Terrassez Thunzharr, le Pic Éveillé, à Stormcrag.',
  },
  cmb_thunzharr_unbroken: {
    name: 'Brise-cime',
    desc: "Terrassez Thunzharr, le Pic Éveillé, sans mourir, de votre premier coup jusqu'à son dernier souffle.",
    title: 'Brise-cime',
  },
  cmb_thunzharr_ten: {
    name: "L'habitude des montagnes",
    desc: 'Terrassez Thunzharr, le Pic Éveillé, dix fois.',
  },
  dlv_reliquary: { name: 'Coureur de reliquaire', desc: 'Nettoyer le Reliquaire effondré.' },
  dlv_reliquary_heroic: {
    name: 'Héroïque : Le Reliquaire effondré',
    desc: 'Nettoyer le Reliquaire effondré au palier héroïque.',
  },
  dlv_litany: { name: 'Faire taire la Litanie', desc: 'Nettoyer la Litanie noyée.' },
  dlv_litany_heroic: {
    name: 'Héroïque : La Litanie noyée',
    desc: 'Nettoyer la Litanie noyée au palier héroïque.',
  },
  dlv_lore_journal: {
    name: 'Notes marginales',
    desc: 'Débloquer les cinq entrées du journal de plongée.',
  },
  dlv_companion_max: {
    name: 'Une amie des profondeurs',
    desc: 'Hisser une compagne de plongée à son rang le plus élevé.',
  },
  dlv_companions_both: {
    name: 'Deux lanternes allumées',
    desc: "Hisser les deux compagnes de plongée, l'Acolyte Tessa et Edda Reedhand, à leur rang le plus élevé.",
  },
  dlv_clears_50: { name: 'Cinquante brasses', desc: 'Terminer 50 plongées.' },
  dlv_solo_heroic: {
    name: "Deux, c'est déjà trop",
    desc: 'Nettoyer une plongée au palier héroïque sans aucun autre joueur : seulement vous et votre compagne.',
  },
  dlv_tumbler_premium: {
    name: 'La Voie des goupilles, maîtrisée',
    desc: 'Ouvrir un coffre gardé du reliquaire à la mise la plus haute, sans faute, en un seul et unique essai.',
  },
  dlv_rite_flawless: {
    name: 'Au mot près',
    desc: 'Accomplir le Rite du Reliquaire noyé sans la moindre erreur.',
  },
  dlv_varric_ringers: {
    name: 'Les cloches se taisent',
    desc: "Vaincre le Diacre Vandric alors que chaque Sonneur funéraire qu'il relève a déjà été abattu.",
  },
  dlv_nhalia_bells: {
    name: 'Étouffe-cloches',
    desc: "Vaincre Sœur Nhalia, le Cantique noyé, sans qu'aucun membre du groupe ne soit frappé par une Cloche du glas.",
    title: 'Étouffe-cloches',
  },
  chr_vale_chapter_i: {
    name: 'Chronique du Val, chapitre I',
    desc: "Terminer le premier chapitre de la chronique de Saul : les premières commissions d'Eastbrook, les contours du Val et un premier goût de ses métiers.",
  },
  chr_vale_chapter_ii: {
    name: 'Chronique du Val, chapitre II',
    desc: 'Terminez le deuxième chapitre de la chronique de Saul : éliminez bandits, murlocs et vermine des mines, et affrontez le Reliquaire.',
  },
  chr_vale_chapter_iii: {
    name: 'Chronique du Val',
    desc: "Mener l'histoire du Val à son terme : le Gravecaller démasqué, la Crypte creuse purifiée et toutes les terreurs nommées du Val terrassées.",
    title: 'du Val',
  },
  chr_vale_gatherer: {
    name: 'Vivre de la terre',
    desc: "Récolter un filon de minerai, un bosquet de bois et un carré d'herbes dans le Val d'Eastbrook.",
  },
  chr_vale_first_cast: {
    name: 'Quelque chose dans le Lac Miroir',
    desc: "Pêcher un poisson dans les eaux du Val d'Eastbrook.",
  },
  chr_vale_packbreaker: {
    name: 'Brise-meute',
    desc: 'Tuer 3 Loups des bois en moins de 10 secondes.',
  },
  chr_vale_cup_debut: {
    name: 'Prétendant au Seau de cuivre',
    desc: 'Entrez sur le terrain et touchez le ballon dans un match de la Coupe du Val au Pré de la Truie. Les matchs de la Coupe du Val ne sont plus jouables ; ce haut fait ne peut donc plus être obtenu.',
  },
  chr_vale_rares: {
    name: 'Les terreurs du Val',
    desc: "Tuer les cinq terreurs nommées du Val d'Eastbrook : Vieux Greyjaw, Mogger, Grix le Roi des tunnels, Capitaine Verlan et Maldrec le Lie-spectres.",
  },
  chr_marsh_chapter_i: {
    name: 'Chronique du Marais, chapitre I',
    desc: "Terminer le premier chapitre de la chronique d'Osric Fenn : répondre au rassemblement de Fenbridge, sécuriser la chaussée et apprendre les contours du marais.",
  },
  chr_marsh_chapter_ii: {
    name: 'Chronique du Marais, chapitre II',
    desc: "Terminer le deuxième chapitre de la chronique d'Osric Fenn : les veuves délogées par les flammes, les noyés rendus au repos, le Capitaine brochet remonté et la Litanie bravée.",
  },
  chr_marsh_chapter_iii: {
    name: 'Chronique de Mirefen',
    desc: "Mener l'histoire du marais à son terme : le camp du culte démantelé, le Fogbinder réduit au silence dans le Bastion englouti et toutes les terreurs nommées de la brume terrassées.",
    title: 'de Mirefen',
  },
  chr_marsh_gatherer: {
    name: 'Cueillette à Fenbridge',
    desc: "Récolter un filon de minerai, un bosquet de bois et un carré d'herbes dans le Marais de Mirefen.",
  },
  chr_marsh_unburst: {
    name: 'Ne restez pas dans les spores',
    desc: "Tuer 8 Boursouflés du bourbier sans être pris dans l'explosion de leurs Spores caustiques.",
  },
  chr_marsh_hush_the_mending: {
    name: 'Faire taire les soins',
    desc: "Dans le campement Gravecaller, tuer un Soigneur Gravecaller avant le moindre des cultistes qu'il soigne.",
  },
  chr_marsh_rares: {
    name: 'Des noms dans la brume',
    desc: "Tuer les trois terreurs nommées du Marais de Mirefen : Mirejaw l'Affamé, Sloomtooth le Noyé et Sœur Nhalia.",
  },
  chr_peaks_chapter_i: {
    name: 'Chronique des Hauteurs, chapitre I',
    desc: 'Terminer le premier chapitre de la chronique de Zenzie : dégager la route de la crête, vider les terriers et connaître chaque sentier que garde Highwatch.',
  },
  chr_peaks_chapter_ii: {
    name: 'Chronique des Hauteurs, chapitre II',
    desc: "Terminer le deuxième chapitre de la chronique de Zenzie : briser le camp de guerre de Drogmar, lire la tempête qui s'éveille et se tenir là où luit le Glimmermere.",
  },
  chr_peaks_chapter_iii: {
    name: 'Chronique de Thornpeak',
    desc: 'Découvrez toute l’histoire de la montagne : les Broodsworn brisés, le Sanctum réduit au silence, le Pic éveillé abattu et chaque terreur nommée des crêtes vaincue.',
    title: 'de Thornpeak',
  },
  chr_peaks_sparring: {
    name: 'Exercices de rempart',
    desc: "Infliger 1 000 points de dégâts au total à un mannequin d'entraînement.",
  },
  chr_peaks_glimmer_cast: {
    name: 'Eau froide, lumière plus froide encore',
    desc: 'Pêcher un poisson dans le Glimmermere.',
  },
  chr_peaks_moongate: {
    name: 'Par la porte froide',
    desc: 'Franchir la porte de lune sur la rive du Glimmermere.',
  },
  chr_peaks_waking_witness: {
    name: 'La montagne qui marche',
    desc: "Poser les yeux sur Thunzharr, le Pic Éveillé, tandis qu'il arpente la montagne.",
  },
  chr_peaks_rares: {
    name: 'Des noms gravés dans le roc',
    desc: 'Tuer les quatre terreurs nommées des Hauteurs de Thornpeak : le Contremaître Veinefer, Brutok Brise-crânes, Voskar Aile-de-braise et le Seigneur de moelle Varkas.',
  },
  col_discovery_25: {
    name: 'Ramasse-tout',
    desc: "Découvrir 25 objets différents (un objet compte la première fois qu'il entre en votre possession).",
  },
  col_discovery_75: { name: 'Pie voleuse', desc: 'Découvrir 75 objets différents.' },
  col_discovery_150: {
    name: 'Cabinet de curiosités',
    desc: 'Découvrir 150 objets différents.',
    title: 'le Conservateur',
  },
  col_discovery_250: { name: 'Le Grand Catalogue', desc: 'Découvrir 250 objets différents.' },
  col_first_rare: {
    name: 'Quelque chose de bleu',
    desc: 'Obtenir votre premier objet de qualité rare.',
  },
  col_first_epic: {
    name: 'Né dans la pourpre',
    desc: 'Obtenir votre premier objet de qualité épique.',
  },
  col_first_legendary: {
    name: "L'orange vous va si bien",
    desc: 'Obtenir votre premier objet de qualité légendaire.',
  },
  col_set_vale_arcanist: {
    name: "Regalia d'arcaniste du Val",
    desc: "Découvrir chaque pièce du Regalia d'arcaniste du Val.",
  },
  col_set_boundstone_vanguard: {
    name: 'Avant-garde de pierre-liée',
    desc: "Découvrir chaque pièce de l'Avant-garde de pierre-liée.",
  },
  col_set_greyjaw_stalker: {
    name: 'Attirail du traqueur de Greyjaw',
    desc: "Découvrir chaque pièce de l'Attirail du traqueur de Greyjaw.",
  },
  col_set_deathlord: {
    name: 'Tenue de combat de Barrowlord',
    desc: 'Découvrir chaque pièce de la Tenue de combat de Barrowlord.',
  },
  col_set_wyrmshadow: {
    name: 'Habits Nightfang',
    desc: 'Découvrir chaque pièce des Habits Nightfang.',
  },
  col_set_necromancers: {
    name: 'Atours de Mournweave',
    desc: 'Découvrir chaque pièce des Atours de Mournweave.',
  },
  col_set_crownforged: {
    name: 'Regalia Bonewrought',
    desc: 'Découvrir chaque pièce du Regalia Bonewrought.',
  },
  col_set_nighttalon: {
    name: 'Pelage de Direfang',
    desc: 'Découvrir chaque pièce du Pelage de Direfang.',
  },
  col_set_soulflame: {
    name: 'Regalia Wraithfire',
    desc: 'Découvrir chaque pièce du Regalia Wraithfire.',
  },
  col_set_stormcallers: {
    name: 'Habits de Galecall',
    desc: 'Découvrir chaque pièce des Habits de Galecall.',
  },
  col_seven_regalia: {
    name: 'La Garde-robe aux sept parures',
    desc: "Découvrir chaque pièce des sept familles d'armures épiques.",
    title: 'le Resplendissant',
  },
  col_true_colors: {
    name: 'Sous ses vraies couleurs',
    desc: 'Entrer en lice avec une apparence autre que celle par défaut de votre classe.',
  },
  col_all_slots: {
    name: 'Sur son trente-et-onze',
    desc: "Porter un objet dans les onze emplacements d'équipement en même temps.",
  },
  col_quartermaster_buyout: {
    name: 'Client privilégié',
    desc: "Découvrir les dix pièces d'équipement du stock de l'Intendant Vex.",
  },
  col_glimmerfin: {
    name: "Une lueur d'espoir",
    desc: 'Pêcher un Koi solaire.',
  },
  col_full_creel: {
    name: 'Bourriche pleine',
    desc: 'Découvrir les six prises communes des eaux du Val, du Marais et des Hauteurs.',
  },
  col_junk_drawer: {
    name: 'Le Tiroir à camelote',
    desc: 'Découvrir 10 objets différents de qualité médiocre.',
  },
  pvp_arena_first_match: {
    name: 'Du sable dans les bottes',
    desc: "Disputez un match classé au Colisée des Cendres, dans l'une ou l'autre catégorie.",
  },
  pvp_arena_first_win: {
    name: 'La foule rugit',
    desc: "Remportez un match d'arène classé, dans l'une ou l'autre catégorie.",
  },
  pvp_arena_1v1_1600: {
    name: 'Prétendant du Colisée',
    desc: "Atteignez une cote de 1600 dans la catégorie d'arène 1v1.",
  },
  pvp_arena_1v1_1750: {
    name: 'Rival du Colisée',
    desc: "Atteignez une cote de 1750 dans la catégorie d'arène 1v1.",
  },
  pvp_arena_1v1_1900: {
    name: 'Gladiateur',
    desc: "Atteignez une cote de 1900 dans la catégorie d'arène 1v1.",
    title: 'Gladiateur',
  },
  pvp_arena_2v2_1600: {
    name: 'Forts à deux',
    desc: "Atteignez une cote de 1600 dans la catégorie d'arène 2v2.",
  },
  pvp_arena_2v2_1750: {
    name: 'Duo redoutable',
    desc: "Atteignez une cote de 1750 dans la catégorie d'arène 2v2.",
  },
  pvp_arena_2v2_1900: {
    name: 'Entente parfaite',
    desc: "Atteignez une cote de 1900 dans la catégorie d'arène 2v2.",
  },
  pvp_duel_first_win: { name: 'On règle ça dehors', desc: 'Remportez un duel.' },
  pvp_duel_grace: {
    name: "Une leçon d'humilité",
    desc: 'Perdez un duel avec votre dignité à peu près intacte.',
  },
  pvp_vcup_first_match: {
    name: 'Crampons sur le pré',
    desc: 'Terminez un match complet de la Coupe du Val au Pré de la Truie, victoire ou défaite. Les matchs de la Coupe du Val ne sont plus jouables ; ce haut fait ne peut donc plus être obtenu.',
  },
  pvp_vcup_first_win: {
    name: 'Premier trophée',
    desc: 'Remportez un match coté de la Coupe du Val. Les matchs de la Coupe du Val ne sont plus jouables ; ce haut fait ne peut donc plus être obtenu.',
  },
  pvp_vcup_wins_10: {
    name: 'Briscard de la balle au sanglier',
    desc: 'Remportez 10 matchs cotés de la Coupe du Val. Les matchs de la Coupe du Val ne sont plus jouables ; ce haut fait ne peut donc plus être obtenu.',
  },
  pvp_vcup_wins_25: {
    name: 'Légende de la balle au sanglier',
    title: 'Légende de la balle au sanglier',
    desc: 'Remportez 25 matchs cotés de la Coupe du Val. Les matchs de la Coupe du Val ne sont plus jouables ; ce haut fait ne peut donc plus être obtenu.',
  },
  pvp_vcup_first_goal: {
    name: 'Compteur débloqué',
    desc: 'Marquez un but dans un match coté de la Coupe du Val. Les matchs de la Coupe du Val ne sont plus jouables ; ce haut fait ne peut donc plus être obtenu.',
  },
  pvp_vcup_hat_trick: {
    name: 'Coup du chapeau',
    desc: 'Marquez trois buts dans un seul match coté de la Coupe du Val, dans la catégorie 3c3 ou supérieure. Les matchs de la Coupe du Val ne sont plus jouables ; ce haut fait ne peut donc plus être obtenu.',
  },
  pvp_vcup_golden_goal: {
    name: 'Instant en or',
    desc: "Marquez le but en or qui décide d'un match coté de la Coupe du Val. Les matchs de la Coupe du Val ne sont plus jouables ; ce haut fait ne peut donc plus être obtenu.",
  },
  pvp_vcup_first_save: {
    name: 'Des mains sûres',
    desc: 'Effectuez un arrêt comme gardien dans un match coté de la Coupe du Val, dans la catégorie 3c3 ou supérieure. Seul un tir assez rapide pour éprouver votre prise compte : une réception facile ne compte pas. Les matchs de la Coupe du Val ne sont plus jouables ; ce haut fait ne peut donc plus être obtenu.',
  },
  pvp_vcup_clean_sheet: {
    name: 'Rien ne passe',
    desc: 'Remportez un match coté de la Coupe du Val comme gardien sans encaisser de but, dans la catégorie 3c3 ou supérieure. Les matchs de la Coupe du Val ne sont plus jouables ; ce haut fait ne peut donc plus être obtenu.',
  },
  pvp_vcup_guild_win: {
    name: 'Pour la bannière',
    desc: 'Remportez un match coté de la Coupe du Val sous la bannière de votre guilde. Les matchs de la Coupe du Val ne sont plus jouables ; ce haut fait ne peut donc plus être obtenu.',
  },
  pvp_fiesta_first_bout: {
    name: "Taper l'incruste",
    desc: "Disputez un combat Fiesta complet en 2c2, victoire ou défaite. Les combats Fiesta ne sont plus proposés dans la file d'arène ; ce haut fait ne peut plus être obtenu.",
  },
  pvp_fiesta_first_win: {
    name: "L'âme de la Fiesta",
    desc: "Remportez un combat Fiesta en 2c2. Les combats Fiesta ne sont plus proposés dans la file d'arène ; ce haut fait ne peut plus être obtenu.",
  },
  pvp_fiesta_double: {
    name: 'Coup double',
    desc: "Réussissez deux éliminations Fiesta en quatre secondes. Les combats Fiesta ne sont plus proposés dans la file d'arène ; ce haut fait ne peut plus être obtenu.",
  },
  pvp_fiesta_shutdown: {
    name: 'Trouble-fête',
    desc: "Éliminez un adversaire Fiesta ayant une série d'au moins trois éliminations. Les combats Fiesta ne sont plus proposés dans la file d'arène ; ce haut fait ne peut plus être obtenu.",
  },
  pvp_fiesta_full_build: {
    name: 'Sur son trente-et-un',
    desc: "Remportez un combat Fiesta avec une augmentation verrouillée pour chacune des trois vagues. Les combats Fiesta ne sont plus proposés dans la file d'arène ; ce haut fait ne peut plus être obtenu.",
  },
  pvp_fiesta_powerups: {
    name: 'Un de chaque',
    desc: "Ramassez au moins une fois chacun des quatre bonus de l'arène : Démon de vitesse, Colosse, Bottes lunaires et Berserker. Les combats Fiesta ne sont plus proposés dans la file d'arène ; ce haut fait ne peut plus être obtenu.",
  },
  pvp_fiesta_five_kills: {
    name: 'Toute la fête sur le dos',
    desc: "Réussissez cinq éliminations dans un seul combat Fiesta. Les combats Fiesta ne sont plus proposés dans la file d'arène ; ce haut fait ne peut plus être obtenu.",
  },
  soc_first_party: {
    name: "L'union fait la force",
    desc: 'Formez un groupe avec un autre joueur.',
  },
  soc_full_house: {
    name: 'Cinq sur cinq',
    desc: 'Terminez un donjon avec un groupe complet de cinq joueurs.',
  },
  soc_guild_joined: { name: 'Sous une même bannière', desc: "Devenez membre d'une guilde." },
  soc_guild_founded: { name: 'La plume du fondateur', desc: 'Fondez votre propre guilde.' },
  soc_first_trade: {
    name: 'Échange de bons procédés',
    desc: 'Menez à bien un échange avec un autre joueur.',
  },
  soc_first_sale: {
    name: 'Boutique ouverte',
    desc: "Encaissez l'argent de votre première vente au Marché mondial.",
  },
  soc_steady_custom: {
    name: 'Clientèle fidèle',
    desc: "Encaissez un total cumulé de 10 pièces d'or sur vos ventes au Marché mondial.",
  },
  soc_market_magnate: {
    name: 'Magnat du marché',
    desc: "Encaissez un total cumulé de 100 pièces d'or sur vos ventes au Marché mondial.",
    title: 'Magnat',
  },
  soc_by_ravens_wing: {
    name: "À tire-d'aile de corbeau",
    desc: "Envoyez une lettre de la Poste aux corbeaux contenant de l'argent ou un colis.",
  },
  soc_room_for_more: {
    name: 'Encore de la place',
    desc: 'Achetez votre première extension de banque.',
  },
  soc_gilded_strongbox: {
    name: 'Le Coffre doré',
    desc: 'Achetez toutes les extensions de banque que les trésoriers voudront bien vous vendre.',
  },
  soc_meet_bursar: {
    name: 'En Fernando nous croyons',
    desc: 'Présentez vos respects au trésorier Fernando, gardien du Coffre doré à Eastbrook.',
  },
  soc_pocket_money: {
    name: 'Argent de poche',
    desc: "Ramassez un total cumulé de 1 pièce d'or en espèces.",
  },
  soc_heavy_purse: {
    name: 'Bourse bien garnie',
    desc: "Ramassez un total cumulé de 10 pièces d'or en espèces.",
  },
  soc_wyrms_hoard: {
    name: 'Un trésor de wyrm',
    desc: "Ramassez un total cumulé de 100 pièces d'or en espèces.",
  },
  soc_civic_duty: {
    name: 'Devoir civique',
    desc: 'Attribuez votre premier point de priorité de la ville.',
  },
  exp_long_road_north: {
    name: 'La longue route du nord',
    desc: 'Visitez les trois bourgs principaux : Eastbrook, Fenbridge et Highwatch.',
  },
  exp_vale_wayfarer: {
    name: 'Voyageur du Val',
    desc: "Visitez les onze lieux-dits du Val d'Eastbrook.",
  },
  exp_marsh_wayfarer: {
    name: 'Voyageur du Marais',
    desc: 'Visitez les huit lieux-dits du Marais de Mirefen.',
  },
  exp_peaks_wayfarer: {
    name: 'Voyageur des Hauteurs',
    desc: 'Visitez les dix lieux-dits des Hauteurs de Thornpeak.',
  },
  exp_world_traveler: {
    name: 'Grand voyageur',
    desc: 'Obtenez le haut fait de voyageur des trois zones.',
    title: 'le Voyageur',
  },
  exp_something_shiny: {
    name: 'Quelque chose qui brille',
    desc: 'Ramassez un objet scintillant sur le sol.',
  },
  exp_first_ore: {
    name: 'La pioche et la roche',
    desc: 'Récoltez votre premier filon de minerai.',
  },
  exp_first_timber: { name: 'Ça va tomber !', desc: 'Récoltez votre première coupe de bois.' },
  exp_first_herb: { name: 'La main verte', desc: "Récoltez votre premier plant d'herbes." },
  feat_era_cap: {
    name: 'Enfant de la Première Ère',
    desc: 'A atteint le niveau 20 du temps de la Première Ère.',
  },
  feat_book_complete: {
    name: 'Le Livre entier',
    desc: 'Obtenez chaque haut fait du Livre des hauts faits.',
  },
  feat_brightwood_relic: {
    name: 'En souvenir de Brightwood',
    desc: "Conservez une relique de l'ancienne Brightwood : le Justaucorps en peau de ronces ou la Couronne du Monarque.",
  },
  hid_saul_footnote: {
    name: "Une note de bas de page dans l'Histoire",
    desc: 'A importuné Saul le Chroniqueur neuf fois sans reprendre haleine.',
    title: 'la Note de bas de page',
  },
  hid_gilded_tour: {
    name: 'La tournée dorée',
    desc: 'A fait affaire avec les trois succursales du Coffre doré.',
  },
  hid_fall_death: {
    name: 'La gravité gagne toujours',
    desc: 'A succombé à une longue conversation avec le sol.',
  },
  hid_keepers_toll_twice: {
    name: 'Le Veilleur encaisse deux fois',
    desc: 'A succombé alors que le Tribut du Veilleur pesait encore sur ses épaules.',
  },
  hid_roll_hundred: { name: 'Cent naturel', desc: 'A obtenu un 100 parfait sur un simple /roll.' },
  hid_yumi_cheer: {
    name: 'Fan numéro un de Yumi',
    desc: "A acclamé Yumi assez près pour qu'elle l'entende, en plein combat.",
  },
  hid_bountiful_coffer: {
    name: 'Le Coffre pourpre',
    desc: "A crocheté un Coffre d'abondance avant qu'il ne s'enraye.",
  },
  hid_companion_save: {
    name: "Pas tant qu'elle veille",
    desc: 'Votre compagne de plongée a remis sur pied un coéquipier tombé à terre.',
  },
  hid_codfather: {
    name: 'Bienvenue dans la Famille',
    desc: 'A sorti le Capitaine brochet des Hauts-fonds de Deepfen.',
  },
  prog_crown_below: {
    name: 'La couronne des profondeurs',
    desc: "Suivez la couronne depuis les champs d'ossements agités jusqu'au tombeau du roi Nythraxis et menez « La Fin du Fléau » à son terme.",
  },
  prog_mere_at_rest: {
    name: 'Les eaux apaisées',
    desc: "Accompagnez la garde d'Ondrel Vane, le Veille-marées, jusqu'au bout : le chœur réduit au silence, le Pâlanneau abattu et la Lune noyée rendue au repos.",
  },
  prog_callused_hands: {
    name: 'Mains calleuses',
    desc: "Terminez « Un métier pour chaque main » et gagnez votre première callosité dans les métiers d'Eastbrook.",
  },
  prog_tools_of_the_trade: {
    name: 'Les outils du métier',
    desc: "Réalisez une fabrication à un poste d'artisanat.",
  },
  dgn_nythraxis_crypt: {
    name: 'Ce que gardait la crypte',
    desc: 'Bravez la Crypte abandonnée et récupérez les deux moitiés de la clef ainsi que le journal ancien auprès de ses gardiens.',
  },
  chr_marsh_first_cast: {
    name: 'Des anguilles dans les roseaux',
    desc: 'Pêcher un poisson dans les eaux du Marais de Mirefen.',
  },
  prog_guildsworn: {
    name: 'Juré-métier',
    desc: "Harmonisez-vous à une paire d'archétype et embrassez sérieusement ses métiers.",
    title: 'Juré-métier',
  },
  prog_masterwright: {
    name: 'Maître-artisan',
    desc: "Fabriquez votre premier chef-d'oeuvre, une pièce si belle que toute la zone en entend parler.",
    title: 'Maître-artisan',
  },
  prog_fishing_100: {
    name: 'Vieux Sel',
    desc: 'Atteignez 100 points de maîtrise en Pêche.',
  },
  prog_master_angler: {
    name: 'Grand Pêcheur',
    desc: "Atteignez 200 points de maîtrise en Pêche, le sommet absolu de l'art du pêcheur.",
    title: 'Grand Pêcheur',
  },
  prog_engineering_50: {
    name: 'Rouages et Ressorts',
    desc: 'Atteignez 50 points de compétence en Ingénierie.',
  },
  prog_alchemy_50: {
    name: 'Étranges Préparations',
    desc: 'Atteignez 50 points de compétence en Alchimie.',
  },
  prog_cooking_50: {
    name: 'Chef aguerri',
    desc: 'Atteignez 50 points de compétence en Cuisine.',
  },
  prog_leatherworking_50: {
    name: "L'Art du tanneur",
    desc: 'Atteignez 50 points de compétence en Travail du cuir.',
  },
  prog_tailoring_50: {
    name: 'Une belle couture',
    desc: 'Atteignez 50 points de compétence en Couture.',
  },
  prog_enchanting_50: {
    name: "Une lueur d'arcane",
    desc: 'Atteignez 50 points de compétence en Enchantement.',
  },
  prog_weaponcrafting_50: {
    name: 'Tranchant et Trempe',
    desc: "Atteignez 50 points de compétence en Fabrication d'armes.",
  },
  prog_armorcrafting_50: {
    name: 'Marteau et Plaque',
    desc: "Atteignez 50 points de compétence en Fabrication d'armures.",
  },
  prog_grandmaster_engineering: {
    name: 'Grand Maître Ingénierie',
    desc: 'Atteignez 125 points de compétence en Ingénierie, le sommet absolu du métier.',
    title: 'Grand Maître Ingénierie',
  },
  prog_grandmaster_alchemy: {
    name: 'Grand Maître Alchimie',
    desc: 'Atteignez 125 points de compétence en Alchimie, le sommet absolu du métier.',
    title: 'Grand Maître Alchimie',
  },
  prog_grandmaster_cooking: {
    name: 'Grand Maître Cuisine',
    desc: 'Atteignez 125 points de compétence en Cuisine, le sommet absolu du métier.',
    title: 'Grand Maître Cuisine',
  },
  prog_grandmaster_leatherworking: {
    name: 'Grand Maître Travail du cuir',
    desc: 'Atteignez 125 points de compétence en Travail du cuir, le sommet absolu du métier.',
    title: 'Grand Maître Travail du cuir',
  },
  prog_grandmaster_tailoring: {
    name: 'Grand Maître Couture',
    desc: 'Atteignez 125 points de compétence en Couture, le sommet absolu du métier.',
    title: 'Grand Maître Couture',
  },
  prog_grandmaster_enchanting: {
    name: 'Grand Maître Enchantement',
    desc: 'Atteignez 125 points de compétence en Enchantement, le sommet absolu du métier.',
    title: 'Grand Maître Enchantement',
  },
  prog_grandmaster_weaponcrafting: {
    name: "Grand Maître Fabrication d'armes",
    desc: "Atteignez 125 points de compétence en Fabrication d'armes, le sommet absolu du métier.",
    title: "Grand Maître Fabrication d'armes",
  },
  prog_grandmaster_armorcrafting: {
    name: "Grand Maître Fabrication d'armures",
    desc: "Atteignez 125 points de compétence en Fabrication d'armures, le sommet absolu du métier.",
    title: "Grand Maître Fabrication d'armures",
  },
  col_pristine_vein: {
    name: 'Veine vierge',
    desc: "Brisez une veine vierge et laissez toute la zone l'apprendre.",
  },
  col_ancient_heartwood: {
    name: 'Bois de coeur ancien',
    desc: "Tirez une longueur de bois de coeur ancien d'un bouquet abattu.",
  },
  col_moonlit_bloom: {
    name: 'Floraison au clair de lune',
    desc: "Cueillez une floraison au clair de lune au moment precis ou elle s'ouvre.",
  },
  col_perfect_specimen: {
    name: 'Un spécimen parfait',
    desc: 'Prélevez un spécimen parfait sur une bête récoltée, sans la moindre entaille ni imperfection.',
  },
  soc_first_salvage: {
    name: 'Rien ne se perd',
    desc: "Récupérez une pièce d'équipement pour en extraire les matériaux bruts.",
  },
  soc_salvage_50: {
    name: 'La Casse du démolisseur',
    desc: "Récupérez 50 pièces d'équipement pour en extraire les matériaux bruts.",
  },
  dgn_wildheart_basin: {
    name: 'Le bassin riposte',
    desc: 'Vainquez Zulgar, Voix du Bassin, dans le Bassin du Cœur Sauvage.',
  },
  dgn_wildheart_basin_heroic: {
    name: 'Héroïque : le Bassin du Cœur Sauvage',
    desc: 'Vainquez Zulgar, Voix du Bassin, dans le Bassin du Cœur Sauvage en difficulté héroïque.',
  },
  chr_peaks_gatherer: {
    name: 'Moisson des Hauteurs',
    desc: "Récolter un filon de minerai, un bosquet de bois et un carré d'herbes dans les Hauteurs de Thornpeak.",
  },
  chr_marsh_rares_ii: {
    name: 'Le Glouton, porté au compte',
    desc: 'Tuer Grubjaw le Glouton, une quatrième terreur nommée du Marais de Mirefen oubliée du premier décompte.',
  },
  chr_peaks_rares_ii: {
    name: 'D’autres noms gravés dans le roc',
    desc: 'Tuer le Vieux Cragmaw et le Seigneur des éclats Kazzix, deux terreurs nommées de plus des Hauteurs de Thornpeak oubliées du premier décompte.',
  },
  chr_gleamstag: {
    name: 'La légende qui ne frappait jamais la première',
    desc: 'Tuer le Cerf-Miroitant, un élite rare et farouche qui n’attaque que si on l’accule.',
  },
  chr_hollow_rares: {
    name: 'Le troupeau se souvient',
    desc: 'Tuer le Vieux Marrowshell et Aurelhorn, Premier du Troupeau, les deux boss rares errants du Vallon.',
  },
  chr_willowfen_gatherer: {
    name: 'Les largesses des Saules',
    desc: "Récolter un filon de minerai, un bosquet de bois et un carré d'herbes dans le Marais des Saules.",
  },
  chr_willowfen_first_cast: {
    name: 'Des rides sur les Lilymoors',
    desc: 'Pêcher un poisson dans les eaux du Marais des Saules.',
  },
  chr_galecrest_gatherer: {
    name: 'Moisson du promontoire',
    desc: "Récolter un filon de minerai, un bosquet de bois et un carré d'herbes sur la Crête du Vent.",
  },
  chr_galecrest_first_cast: {
    name: 'Une ligne dans le Lac Miroir',
    desc: 'Pêcher un poisson dans les eaux de la Crête du Vent.',
  },
  chr_farshore_gatherer: {
    name: "Les vivres de l'île",
    desc: "Récolter un filon de minerai, un bosquet de bois et un carré d'herbes sur le Rivage Lointain.",
  },
  chr_farshore_first_cast: {
    name: 'Ce que savent les mouettes',
    desc: 'Pêcher un poisson dans les eaux du Rivage Lointain.',
  },
  prog_engineering_rare: {
    name: 'Ingénierie de précision',
    desc: 'Fabriquez votre premier objet de qualité rare en Ingénierie.',
  },
  prog_alchemy_rare: {
    name: 'Un millésime rare',
    desc: 'Fabriquez votre premier objet de qualité rare en Alchimie.',
  },
  prog_cooking_rare: {
    name: 'Un plat inoubliable',
    desc: 'Fabriquez votre premier objet de qualité rare en Cuisine.',
  },
  prog_leatherworking_rare: {
    name: 'Tannage fin',
    desc: 'Fabriquez votre premier objet de qualité rare en Travail du cuir.',
  },
  prog_tailoring_rare: {
    name: 'Un point de maître',
    desc: 'Fabriquez votre premier objet de qualité rare en Couture.',
  },
  prog_weaponcrafting_rare: {
    name: "Trempé jusqu'à l'éclat",
    desc: "Fabriquez votre premier objet de qualité rare en Fabrication d'armes.",
  },
  prog_armorcrafting_rare: {
    name: 'Blindé à la perfection',
    desc: "Fabriquez votre premier objet de qualité rare en Fabrication d'armures.",
  },
  col_reliquary_rank_2: {
    name: 'Gardien des butins',
    desc: 'Atteindre le rang de Conservateur 2 dans Le Reliquaire (10 reliques uniques cataloguées).',
    title: 'Gardien des butins',
  },
  col_reliquary_rank_3: {
    name: 'Le Catalogueur',
    desc: 'Atteindre le rang de Conservateur 3 dans Le Reliquaire (25 reliques uniques cataloguées).',
    title: 'le Catalogueur',
  },
  col_reliquary_rank_4: {
    name: 'Archiconservateur',
    desc: 'Atteindre le rang de Conservateur 4 dans Le Reliquaire (50 reliques uniques cataloguées).',
    title: 'Archiconservateur',
  },
  col_reliquary_rank_5: {
    name: 'Butins éternels',
    desc: 'Atteindre le rang de Conservateur 5 dans Le Reliquaire (100 reliques uniques cataloguées).',
  },
  col_reliquary_complete: {
    name: 'Le Grand Reliquaire',
    desc: "Cataloguer chaque relique du Reliquaire qu'un personnage peut conserver. L'agrandissement ultérieur du catalogue ne vous la reprend jamais.",
    title: 'Conservateur de la Chambre forte',
  },
  col_reliquary_conquerors: {
    name: 'Étagère des Conquérants',
    desc: "Cataloguer chaque relique de l'étagère Conquérants du Reliquaire. L'agrandissement ultérieur du catalogue ne vous la reprend jamais.",
    title: 'Brise-chambre',
  },
  col_reliquary_illum_nythraxis_heroic: {
    name: 'Nythraxis enluminée',
    desc: 'Enluminer la page Héroïque : Raid de Nythraxis du Reliquaire.',
    title: 'Lumière de Nythraxis',
  },
  col_reliquary_illum_thunzharr: {
    name: 'Thunzharr enluminée',
    desc: 'Enluminer la page Thunzharr, le Pic Éveillé du Reliquaire.',
    title: 'Lumière de Thunzharr',
  },
  col_reliquary_illum_gravewyrm_heroic: {
    name: 'Sanctuaire enluminé',
    desc: 'Enluminer la page Héroïque : Sanctuaire du Gravewyrm du Reliquaire.',
    title: 'Lumière du Sanctuaire',
  },
  soc_strongbox_outfitter: {
    name: 'Le Pourvoyeur du coffre',
    desc: 'Déverrouiller votre premier emplacement de sac de banque.',
  },
  soc_four_bags_deep: {
    name: 'Les quatre sacs',
    desc: 'Déverrouiller les quatre emplacements de sac de banque.',
  },
  dgn_ignivar: {
    name: 'Le Héraut tombe',
    desc: 'Vainquez Ignivar, Héraut de la Dernière Flamme, dans le Creuset de la Dernière Source.',
  },
  dgn_ignivar_heroic: {
    name: 'Héroïque : Le Héraut tombe',
    desc: 'Vainquez Ignivar, Héraut de la Dernière Flamme, en difficulté héroïque.',
  },
  dgn_varkhul: {
    name: 'La Forge se refroidit',
    desc: 'Vainquez Varkhul, Père de la Forge de la Dernière Flamme, dans le Creuset intérieur.',
  },
  dgn_varkhul_heroic: {
    name: 'Héroïque : La Forge se refroidit',
    desc: 'Vainquez Varkhul, Père de la Forge de la Dernière Flamme, en difficulté héroïque.',
  },
  dgn_varkhul_flawless: {
    name: 'Pas une braise perdue',
    desc: "Vainquez Varkhul, Père de la Forge de la Dernière Flamme, en difficulté héroïque sans qu'un seul membre du raid ne meure.",
    title: "l'Indemne",
  },
  col_set_bramblehide: {
    name: 'Peau de Ronces de Roots',
    desc: 'Découvrir chaque pièce de la Peau de Ronces de Roots.',
  },
  prog_jewelcrafting_rare: {
    name: 'Poli jusqu’à l’éclat',
    desc: 'Fabriquez votre premier objet de palier rare en Joaillerie.',
  },
  prog_jewelcrafting_50: {
    name: 'Facette et filigrane',
    desc: 'Atteignez 50 points de compétence en Joaillerie.',
  },
  prog_grandmaster_jewelcrafting: {
    name: 'Grand maître de la joaillerie',
    desc: 'Atteignez 125 points de compétence en Joaillerie, le sommet de ce métier.',
    title: 'Grand maître de la joaillerie',
  },
  prog_inscription_rare: {
    name: 'Écrit à l’encre fine',
    desc: 'Fabriquez votre premier objet de palier rare en Calligraphie.',
  },
  prog_inscription_50: {
    name: 'Plume et pigment',
    desc: 'Atteignez 50 points de compétence en Calligraphie.',
  },
  prog_grandmaster_inscription: {
    name: 'Grand maître de l’inscription',
    desc: 'Atteignez 125 points de compétence en Calligraphie, le sommet de ce métier.',
    title: 'Grand maître de l’inscription',
  },
  col_deepest_cast: {
    name: 'Le lancer le plus profond',
    desc: 'Obtenez une canne à pêche Rouage-horloge, la seule canne qui atteigne les prises les plus profondes.',
  },
  prog_first_planting: {
    name: 'Tout commence par semer',
    desc: 'Plantez votre première culture dans un carré de culture.',
  },
  chr_vale_first_harvest: {
    name: 'Premiers fruits du val',
    desc: 'Récoltez votre première culture florissante dans un carré de culture de la vallée d’Eastbrook.',
  },
  chr_marsh_first_harvest: {
    name: 'Pousses dans la tourbe',
    desc: 'Récoltez votre première culture florissante dans un carré de culture du marais de Mirefen.',
  },
  chr_peaks_first_harvest: {
    name: 'Une récolte entre les crêtes',
    desc: 'Récoltez votre première culture florissante dans un carré de culture des hauteurs de Thornpeak.',
  },
  chr_evergarden_first_harvest: {
    name: 'Une parcelle au paradis',
    desc: 'Récoltez votre première culture florissante dans un carré de culture de l’Evergarden.',
  },
  col_golden_harvest: {
    name: 'Récolte dorée',
    desc: 'Récoltez une récolte dorée et faites-en profiter toute la zone.',
  },
  prog_farming_100: {
    name: 'Maître des récoltes',
    desc: 'Atteignez 100 points de maîtrise en Culture.',
    title: 'Maître des récoltes',
  },
  col_farm_roster: {
    name: 'Chaque sillon rempli',
    desc: 'Récoltez toutes les cultures produites par les quatre jardins.',
  },
  prog_field_to_feast: {
    name: 'Du champ au festin',
    desc: 'Cuisinez un festin d’apogée, le repas dont tout un raid peut manger.',
  },
  prog_legendmaker: {
    name: 'Faiseur de légendes',
    desc: 'Élevez une œuvre perfectionnée au rang de légende avec un acte de création, puis donnez-lui un nom unique.',
  },
  hid_forgebreaker: {
    name: 'Une source déchaînée',
    desc: 'Façonnez vous-même Brise-forge et rapportez le marteau terminé à Maelin.',
  },
  exp_arcane_calligraphy: {
    name: 'Une main sûre',
    desc: "Terminez la Calligraphie arcanique dans le Val d'Eastbrook.",
  },
  exp_arcane_calligraphy_gold: {
    name: 'Écrit dans la lumière des étoiles',
    desc: 'Obtenez une note Or en Calligraphie arcanique.',
    title: 'Appelle-rune',
  },
  exp_forge_helper: {
    name: 'Un coup de main à la forge',
    desc: 'Aidez la forgeronne Mara à terminer un bouclier à Wyrmwatch.',
  },
  exp_last_barricade: {
    name: 'La dernière barricade',
    desc: 'Tenez le col forestier contre la horde de morts-vivants.',
  },
  exp_borrowed_face: {
    name: 'Un visage emprunté',
    desc: "Démasquez et vainquez l'infiltré parmi la garde de Fenbridge.",
  },
  exp_windrider_slalom: {
    name: 'Le slalom du vent',
    desc: 'Terminez la descente en planeur mécanique à travers le canyon de la Crête du Vent.',
  },
  exp_duskweave_dispatches: {
    name: 'Les dépêches de tissenuit',
    desc: 'Récupérez les dépêches des bandits en portant la cape enchantée de Valerie.',
  },
  exp_wisp_maze: {
    name: 'Une lumière dans le labyrinthe',
    desc: 'Récupérez les bourses volées et échappez-vous du labyrinthe du Jardin Éternel.',
  },
  prog_rift_watch_trusted: {
    name: 'Digne de confiance auprès de la Vigie des Failles',
    desc: 'Atteignez le rang Digne de confiance auprès de la Vigie des Failles.',
  },
  prog_church_order_trusted: {
    name: "Digne de confiance auprès de l'Ordre de l'Église",
    desc: "Atteignez le rang Digne de confiance auprès de l'Ordre de l'Église.",
  },
  prog_automatons_trusted: {
    name: 'Digne de confiance auprès des Automates',
    desc: 'Atteignez le rang Digne de confiance auprès des Automates.',
  },
  prog_rift_watch_champion: {
    name: 'Champion de la Vigie des Failles',
    desc: 'Atteignez le rang Champion auprès de la Vigie des Failles.',
    title: 'Gardien des Failles',
  },
  prog_church_order_champion: {
    name: "Champion de l'Ordre de l'Église",
    desc: "Atteignez le rang Champion auprès de l'Ordre de l'Église.",
    title: "Gardien de l'Aube",
  },
  prog_automatons_champion: {
    name: 'Champion des Automates',
    desc: 'Atteignez le rang Champion auprès des Automates.',
    title: 'Maître de forge',
  },
  prog_faction_champion_all: {
    name: 'Champion de chaque bannière',
    desc: "Atteignez le rang Champion auprès de la Vigie des Failles, de l'Ordre de l'Église et des Automates.",
  },
  exp_clue_first_casket: {
    name: 'Trésor trouvé',
    desc: "Ouvrez un Coffret au trésor déterré à la fin d'une chasse au parchemin d'indice.",
  },
  exp_clue_ten_caskets: {
    name: 'Chasseur de trésor',
    desc: "Ouvrez 10 Coffrets au trésor déterrés à la fin de chasses au parchemin d'indice.",
    title: 'Chasseur de trésor',
  },
  exp_harbor_to_harbor: {
    name: 'De port en port',
    desc: "Naviguez sur les deux bacs aller-retour : d'Eastbrook à Moonrest, et de Wickharbor à Wyrmwatch.",
  },
  cmb_coinsack_caught: {
    name: 'Pris en flagrant délit',
    desc: "Capturez un Escroc Sacpiéces dans un Trésor enterré avant qu'il ne s'échappe avec l'or.",
  },
  exp_wisp_maze_hard: {
    name: 'Plus brillante que les ombres',
    desc: "Recupere les bourses de pieces volees et echappe-toi du labyrinthe d'Evergarden en difficulte Hard.",
  },
  prog_titan: {
    name: 'Colosse',
    desc: "Gagner 10 000 000 de points d'expérience au cours de votre vie.",
    title: 'Colosse',
  },
  pvp_flag_1h: {
    name: 'Audacieux',
    desc: 'Gardez le JcJ mondial activé pendant 1 heure de jeu en étant vivant dans le monde ouvert ou en match JcJ. Les sanctuaires, les instances JcE, la mort et la déconnexion suspendent la progression ; le désactiver la réinitialise. Les titres gagnés sont permanents.',
    title: 'Audacieux',
  },
  pvp_flag_3h: {
    name: 'Insoumis',
    desc: 'Gardez le JcJ mondial activé pendant 3 heures de jeu en étant vivant dans le monde ouvert ou en match JcJ. Les sanctuaires, les instances JcE, la mort et la déconnexion suspendent la progression ; le désactiver la réinitialise. Les titres gagnés sont permanents.',
    title: 'Insoumis',
  },
  pvp_flag_6h: {
    name: 'Intrépide',
    desc: 'Gardez le JcJ mondial activé pendant 6 heures de jeu en étant vivant dans le monde ouvert ou en match JcJ. Les sanctuaires, les instances JcE, la mort et la déconnexion suspendent la progression ; le désactiver la réinitialise. Les titres gagnés sont permanents.',
    title: 'Intrépide',
  },
  pvp_flag_24h: {
    name: 'Inébranlable',
    desc: 'Gardez le JcJ mondial activé pendant 24 heures de jeu en étant vivant dans le monde ouvert ou en match JcJ. Les sanctuaires, les instances JcE, la mort et la déconnexion suspendent la progression ; le désactiver la réinitialise. Les titres gagnés sont permanents.',
    title: 'Inébranlable',
  },
  pvp_flag_168h: {
    name: 'Indomptable',
    desc: 'Gardez le JcJ mondial activé pendant 7 jours de jeu en étant vivant dans le monde ouvert ou en match JcJ. Les sanctuaires, les instances JcE, la mort et la déconnexion suspendent la progression ; le désactiver la réinitialise. Les titres gagnés sont permanents.',
    title: 'Indomptable',
  },
  cmb_balgath: {
    name: 'Fin du contremaître',
    desc: 'Renvoyez le Contremaître enseveli dans son tertre.',
  },
  cmb_balgath_ten: {
    name: 'Le tertre ne garde rien',
    desc: 'Terrassez le Contremaître enseveli dix fois.',
  },
  cmb_point_taken: {
    name: 'Message bien pointé',
    desc: "Éteignez la lanterne du Contremaître de paille sur le terrain d'exercice du rassemblement et faites compter ses planches.",
  },
  dgn_olen_buttress: {
    name: 'Tenir le rempart',
    desc: 'Vainquez le Chevalier-commandant Olen sans que son Rempart rebondissant touche un deuxième joueur.',
  },
  dgn_ossick_moored: {
    name: 'Port sûr',
    desc: 'Vainquez le Geôlier Ossick sans que personne soit entraîné dans la Fosse de noyade.',
  },
  dgn_vael_beacon: {
    name: 'À la lumière de la balise',
    desc: 'Vainquez Vael le Lie-brume sans faire exploser une seule Ombre de brume.',
  },
  dgn_turretback: {
    name: "Avis d'expulsion",
    desc: 'Vainquez le Capitaine naufragé sans que personne soit touché par Bordée spectrale.',
  },
  dgn_selthe_pitch: {
    name: "Toutes les voix à l'unisson",
    desc: "Vainquez la Mère du chœur Selthe en partageant chaque Chœur entre au moins deux personnes et sans qu'aucun Solo touche une autre personne.",
  },
  dgn_colossus_mirror: {
    name: 'Briser le verre',
    desc: 'Vainquez le Colosse du verre de marée en brisant chaque Reflet dans les 15 secondes suivant son apparition.',
  },
  dgn_ysolei_high_and_dry: {
    name: 'Bien au sec',
    desc: 'Vainquez Ysolei, Avatar de la Lune noyée, sans que personne soit touché par son Fracas de marée.',
  },
  dgn_mere_hydra: {
    name: 'Toutes les têtes à terre',
    desc: "Tuez les trois têtes de l'Hydre du lac à moins de 10 secondes d'intervalle.",
  },
  dgn_crypt_knellwyrm: {
    name: 'Pas un cheveu roussi',
    desc: 'Vainquez le Knellwyrm sans que personne soit brûlé par son Mitraillage du bûcher.',
  },
  dgn_turnkey_cage: {
    name: 'Aucune cage ne nous retient',
    desc: 'Vainquez le Porte-clefs de la prison sans que personne soit écrasé dans une Cage de fer.',
  },
  dgn_beastmaster_apart: {
    name: 'Tenus à distance',
    desc: 'Vainquez le Maître des bêtes seigneur des crocs et son Grand jaguar avec Lien de meute actif pendant moins de 10 secondes au total.',
  },
  dgn_gorgebloom_clean: {
    name: 'Désherbage',
    desc: "Vainquez la Florengloutissante sans qu'une seule Pousse épineuse grandisse.",
  },
  dgn_zulgar_uncaught: {
    name: 'Jamais rattrapé',
    desc: 'Vainquez Zulgar, Voix du Bassin, sans que personne soit Lacéré.',
  },
  dgn_great_saurian: {
    name: 'Titan renversé',
    desc: "Vainquez le Grand Saurien et son Lanceur de maléfices du howdah à moins de 20 secondes d'intervalle.",
  },
  dgn_korgath_all_chains: {
    name: 'Une fin plus douce',
    desc: "Vainquez Korgath l'Enchaîné avec ses quatre chaînes brisées.",
  },
  dgn_korgath_still_bound: {
    name: 'Le verrou tient',
    desc: "Vainquez Korgath l'Enchaîné en difficulté héroïque sans qu'au moins deux de ses chaînes soient jamais brisées.",
  },
  dgn_velkhar_cold: {
    name: 'Maigre réconfort',
    desc: "Vainquez le Grand Nécromancien Velkhar sans qu'un seul Marche-os ressuscité se relève une deuxième fois.",
  },
  dgn_korzul_thin_ice: {
    name: 'Sur une glace fragile',
    desc: 'Vainquez Korzul le Gravewyrm en gardant au moins douze des dix-neuf plaques du lac intactes.',
  },
  dgn_sledge_tusker: {
    name: 'Cargaison froide',
    desc: 'Vainquez le Mastodonte au traîneau sans que personne soit touché par son Piétinement.',
  },
  dgn_drowned_temple_cantor: {
    name: 'Le dernier couplet',
    desc: 'Vainquez Ysolei, Avatar de la Lune noyée, avec le Dernier chantre du Chœur pâle à vos côtés.',
    title: 'Témoin du Chœur',
  },
  dgn_marrow_tidy: {
    name: 'Un cimetière bien rangé',
    desc: 'Vainquez le Sacristain Marrow en plaçant chaque Tombe ouverte au bord de la Cour de la cloche.',
  },
  dgn_lady_nobody_hanging: {
    name: 'Personne ne reste suspendu',
    desc: "Vainquez la Dame du Froid d'Os sans qu'elle lâche personne de son Étreinte glacée.",
  },
  dgn_ilvane_hush: {
    name: 'Silence, maintenant',
    desc: 'Vainquez le Chantre Ilvane sans que sa Complainte du creux touche qui que ce soit.',
  },
  dgn_morthen_candlelight: {
    name: 'Toutes les bougies allumées',
    desc: "Vainquez Morthen le Gravecaller après avoir rallumé les quatre Bougies du souvenir dans les 20 secondes suivant l'apparition de sa Protection des tourmentés.",
  },
  dgn_guild_first_contract: {
    name: 'Contrat signé',
    desc: "Terminez l'un des contrats de donjon hebdomadaires du Hall de la Lanterne.",
  },
  dgn_guild_ten_contracts: {
    name: 'Habitué du tableau',
    desc: 'Terminez 10 contrats de donjon hebdomadaires du Hall de la Lanterne.',
  },
  dgn_guild_fifty_contracts: {
    name: 'Vétéran des contrats',
    desc: 'Terminez 50 contrats de donjon hebdomadaires du Hall de la Lanterne.',
  },
  feat_guild_writ_runner: {
    name: 'Porte-contrat',
    desc: "Acheté auprès de Garrick Holt, l'intendant du Hall de la Lanterne, pour 6 Sceaux de lanterne.",
    title: 'Porte-contrat',
  },
  feat_guild_hallsworn: {
    name: 'Assermenté du Hall',
    desc: "Acheté auprès de Garrick Holt, l'intendant du Hall de la Lanterne, pour 14 Sceaux de lanterne.",
    title: 'Assermenté du Hall',
  },
  feat_guild_of_lantern_hall: {
    name: 'Du Hall de la Lanterne',
    desc: "Acheté auprès de Garrick Holt, l'intendant du Hall de la Lanterne, pour 24 Sceaux de lanterne.",
    title: 'du Hall de la Lanterne',
  },
  feat_gourdlight_guise: {
    name: 'Déguisement de la Veillée des courges',
    desc: 'Possédez une Tête de citrouille sculptée, prise au Vieux Thatchgrin dans son champ au-delà du Pré aux sangliers pendant la Veillée des courges.',
  },
  feat_old_thatchgrin: {
    name: 'Chaume et cendres',
    desc: 'Aidez à vaincre le Vieux Thatchgrin dans son potager de citrouilles au-delà du Pré aux sangliers pendant la Veillée des courges.',
  },
  feat_title_gourdlit: {
    name: 'L’Illuminé des courges',
    desc: 'Lisez un Brevet de l’Illuminé des courges, échangé auprès de Hester Gourdwick contre des Friandises de la Veillée des courges pendant l’événement.',
    title: 'l’Illuminé des courges',
  },
  feat_title_trickster: {
    name: 'Farceur',
    desc: 'Lisez un Brevet du Farceur, échangé auprès de Hester Gourdwick contre des Friandises de la Veillée des courges pendant l’événement.',
    title: 'Farceur',
  },
  feat_title_hollow_grinned: {
    name: 'Le Sourire creux',
    desc: 'Lisez un Brevet du Sourire creux, échangé auprès de Hester Gourdwick contre des Friandises de la Veillée des courges pendant l’événement.',
    title: 'au Sourire creux',
  },
  feat_pumpkin_hunter: {
    name: 'Chasseur de citrouilles',
    desc: 'Trouvez toutes les Citrouilles hantées cachées dans le monde pendant la Veillée des courges.',
    title: 'le Creux',
  },
  feat_gourdlight_doorsteps: {
    name: 'Tous les seuils',
    desc: 'Demandez des bonbons ou un sort à chaque habitant qui répond à la porte à Eastbrook, Fenbridge et Highwatch pendant la Veillée des courges.',
  },
  feat_gourdlight_errands: {
    name: 'Aux petits soins de Hester',
    desc: 'Terminez au moins une fois chacune des courses tournantes de Hester Gourdwick pour la Veillée des courges.',
  },
  feat_gourdlight_frights: {
    name: 'Trois villes effrayées',
    desc: 'Pendant la course Bouh ! de Hester, effrayez un habitant dans chacune des villes d’Eastbrook, de Fenbridge et de Highwatch.',
  },
  feat_gourdlight_eve_complete: {
    name: 'La Veillée des courges de bout en bout',
    desc: 'Accomplissez toute la Veillée des courges : vainquez le Vieux Thatchgrin, trouvez toutes les Citrouilles hantées, terminez chaque course de Hester, frappez à toutes les portes et effrayez un habitant dans chacune des trois villes.',
    title: 'le Fidèle des courges',
  },
  dgn_helper_helper: {
    name: 'Secourable',
    desc: "Aidez un groupe à vaincre le boss final d'un donjon héroïque ou d'un raid 10 fois alors que vous êtes déjà soumis au verrou de butin de cette expédition.",
    title: 'le Secourable',
  },
  dgn_helper_assistant: {
    name: 'Assistant',
    desc: "Aidez un groupe à vaincre le boss final d'un donjon héroïque ou d'un raid 25 fois alors que vous êtes déjà soumis au verrou de butin de cette expédition.",
    title: "l'Assistant",
  },
  dgn_helper_oathkeeper: {
    name: 'Gardien du serment',
    desc: "Aidez un groupe à vaincre le boss final d'un donjon héroïque ou d'un raid 50 fois alors que vous êtes déjà soumis au verrou de butin de cette expédition.",
    title: 'le Gardien du serment',
  },
  dgn_helper_lightbearer: {
    name: 'Porteur de lumière',
    desc: "Aidez un groupe à vaincre le boss final d'un donjon héroïque ou d'un raid 100 fois alors que vous êtes déjà soumis au verrou de butin de cette expédition.",
    title: 'le Porteur de lumière',
  },
  dgn_helper_selfless: {
    name: 'Altruiste',
    desc: "Aidez un groupe à vaincre le boss final d'un donjon héroïque ou d'un raid 250 fois alors que vous êtes déjà soumis au verrou de butin de cette expédition.",
    title: "l'Altruiste",
  },
  dgn_riftforged: {
    name: 'Forgé dans la faille',
    desc: 'Forgez votre premier Anneau forgé dans la faille.',
  },
  dgn_bound_to_the_beyond: {
    name: "Lié à l'au-delà",
    desc: 'Améliorez votre Anneau forgé dans la faille en Anneau de Transcendance légendaire.',
  },
  dgn_flawless_resonance: {
    name: 'Résonance parfaite',
    desc: "Remplissez les quatre châsses de l'Anneau de Transcendance avec des gemmes de rang SS ou supérieur.",
  },
  dgn_transcendence: {
    name: 'Transcendance',
    desc: "Remplissez les quatre châsses de l'Anneau de Transcendance avec des gemmes de rang SSS.",
  },
  dgn_master_of_the_rift: {
    name: 'Maître de la faille',
    desc: "Obtenez Forgé dans la faille, Lié à l'au-delà, Résonance parfaite et Transcendance.",
    title: 'Maître de la faille',
  },
};

// fr_CA rides this base table plus the delve-vocabulary override layer
// assembled in deed_i18n.ts.
export const dialects: Record<string, DeedLocaleTable> = {
  fr_CA: {
    dgn_deepward: {
      name: 'Gardien des profondeurs',
      desc: 'Triomphez de chaque donjon, du raid et des deux excavations en difficulté héroïque.',
    },
    dlv_lore_journal: {
      name: 'Marginalia',
      desc: "Débloquer les cinq entrées du journal d'excavation.",
    },
    dlv_companion_max: {
      name: 'Une amie des profondeurs',
      desc: "Hisser une compagne d'excavation à son rang le plus élevé.",
    },
    dlv_clears_50: { name: 'Cinquante brasses', desc: 'Terminer 50 excavations.' },
  },
};
