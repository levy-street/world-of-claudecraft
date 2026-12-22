// Deed name / desc / title locale table for cs_CZ (data-as-code, size-exempt).
// One per-base-locale chunk behind DEED_LOCALE_LOADERS in deed_i18n.ts, so a
// visitor downloads only their own locale's deed strings. Split verbatim from
// the former deed_i18n.newlocales.ts single chunk; values carry no em or en
// dashes (repo copy rule). English (en / en_CA) resolves to the authored
// source before this table is consulted.
import type { DeedLocaleTable } from '../deed_i18n';

export const table: DeedLocaleTable = {
  prog_ready_for_an_adventure: {
    name: 'Na prahu dobrodružství',
    desc: 'Absolvuj Zkušební pobřeží: dokonči každou lekci na ostrově, pak zazvoň na přívozní zvon a vrať se domů do Eastbrooku.',
  },
  exp_dawnhold_castle: {
    name: 'Otevřené dveře v zahradě',
    desc: 'Navštiv zámek Dawnhold a projdi se jeho prosluněnými zahradními síněmi.',
  },
  exp_the_last_keep: {
    name: 'Tiché síně',
    desc: 'Vstup do Poslední tvrze a projdi se jejími tichými síněmi.',
  },
  pvp_bg_first_capture: {
    name: 'Vlajka v ruce',
    desc: 'Zajmi vlajku v Thornhollowských polích.',
  },
  pvp_bg_first_win: {
    name: 'Kotlina drží',
    desc: 'Vyhraj bitvu o Thornhollowská pole.',
  },
  pvp_bg_wins_25: {
    name: 'Strážce kotliny',
    desc: 'Vyhraj 25 bitev o Thornhollowská pole.',
    title: 'Praporečník',
  },
  pvp_bg_captures_100: {
    name: 'Sto vlajek',
    desc: 'Zajmi za celou svou kariéru 100 vlajek v Thornhollowských polích.',
  },
  dgn_rift: {
    name: 'Poutník trhlinou',
    desc: 'Vyčisti Trhlinu porážkou bosse jejího patra.',
  },
  dgn_rift_s_rank: {
    name: 'Vládce trhlin',
    desc: 'Vyčisti Trhlinu stupně S, nejtěžší úroveň, na jakou se může objevit trhlinový portál.',
  },
  pvp_honor_sergeant: {
    name: 'Prolamovač šiků',
    desc: 'Získej za celý svůj život 10 000 cti. Její utrácení tě o hodnost nikdy nepřipraví.',
    title: 'Prolamovač šiků',
  },
  pvp_honor_knight_lieutenant: {
    name: 'Plenitel polí',
    desc: 'Získej za celý svůj život 40 000 cti, celou sezónu skutečné války za sebou.',
    title: 'Plenitel polí',
  },
  pvp_honor_field_marshal: {
    name: 'Korunovaný válkou',
    desc: 'Získej za celý svůj život 150 000 cti. Na kterémkoli realmu vzácnost, a taková i má být.',
    title: 'Korunovaný válkou',
  },
  chr_drakemaw_broodlord: {
    name: 'Lamač líhně',
    desc: 'Zab Pána líhně Dračí tlamy uprostřed jeho vajec, skrz řev, sek i oheň.',
  },
  chr_maw_matriarch: {
    name: 'Obloha zmlkla',
    desc: 'Zab Cindraleth, matriarchu Tlamy, v jejím kráterovém hnízdišti nad Dračí tlamou.',
  },
  chr_frostveil_gatherer: {
    name: 'Sklizen na terasach',
    desc: 'Vytez rudnou zilu, drevni porost a bylinny zahon ve Frostveilu.',
  },
  chr_frostveil_first_cast: {
    name: 'Prvni led na plese',
    desc: 'Chyt rybu ve vodach Frostveilu.',
  },
  chr_amberfall_gatherer: {
    name: 'Sklizen Amberfallu',
    desc: 'Vytez rudnou zilu, drevni porost a bylinny zahon v Amberfallu.',
  },
  chr_amberfall_first_cast: {
    name: 'Ulovek z Velkeho morasu',
    desc: 'Chyt rybu ve vodach Amberfallu.',
  },
  chr_nightbloom_gatherer: {
    name: 'Snici sklizen',
    desc: 'Vytez rudnou zilu, drevni porost a bylinny zahon v Nightbloomu.',
  },
  chr_nightbloom_first_cast: {
    desc: 'Chyt rybu ve vodach Nightbloomu.',

    name: 'První hod v noci',
  },
  chr_wraithwood_gatherer: {
    name: 'Sklizen pod korunami',
    desc: 'Vytez rudnou zilu, drevni porost a bylinny zahon ve Wraithwoodu.',
  },
  chr_wraithwood_first_cast: {
    name: 'Nahozeni v Zrcadlove zatoce',
    desc: 'Chyt rybu ve vodach Wraithwoodu.',
  },
  chr_palmreach_gatherer: {
    name: 'Sklizen na palmovem pobrezi',
    desc: 'Vytez rudnou zilu, drevni porost a bylinny zahon v Palmreachi.',
  },
  chr_palmreach_first_cast: {
    name: 'Nahozeni v safirove lagune',
    desc: 'Chyt rybu ve vodach Palmreache.',
  },
  chr_evergarden_gatherer: {
    name: 'Bohatstvi parteru',
    desc: 'Vytez rudnou zilu, drevni porost a bylinny zahon v Evergardenu.',
  },
  chr_evergarden_first_cast: {
    name: 'Nahozeni na okvetnim rybnice',
    desc: 'Chyt rybu ve vodach Evergardenu.',
  },
  pvp_card_duel_first_win: {
    name: 'Vlastní pravidla',
    desc: 'Vyhraj Karetní souboj u Karetního mistra.',
  },
  prog_first_steps: {
    name: 'První kroky',
    desc: 'Dosáhni úrovně 2 a udělej první krok na dlouhé cestě.',
  },
  prog_finding_your_feet: {
    name: 'Pevná půda pod nohama',
    desc: 'Dosáhni úrovně 5; divočina už vypadá o kousek menší.',
  },
  prog_double_digits: { name: 'Dvě cifry', desc: 'Dosáhni úrovně 10 a odemkni své talenty.' },
  prog_the_long_middle: { name: 'Dlouhý střed cesty', desc: 'Dosáhni úrovně 15.' },
  prog_level_cap: { name: 'Výhled z vrcholu', desc: 'Dosáhni úrovně 20, nejvyšší možné úrovně.' },
  prog_well_rested: {
    name: 'Dobře odpočatý',
    desc: 'Usaď se v hostinci, dokud nezískáš odpočaté zkušenosti.',
  },
  prog_talented: { name: 'Dobře vynaložený bod', desc: 'Utrať svůj první talentový bod.' },
  prog_specialized: {
    name: 'Vyhlášení záměru',
    desc: 'Zvol si specializaci a nauč se její stěžejní schopnost.',
  },
  prog_deep_roots: {
    name: 'Hluboké kořeny',
    desc: 'Utrať talentový bod za talent z poslední řady.',
  },
  prog_full_build: {
    name: 'Plná šestka',
    desc: 'Vyber jednu možnost ve všech šesti řadách talentů v jedné sestavě.',
  },
  prog_veteran: {
    name: 'Veterán',
    desc: 'Získej za celý život 250 000 zkušeností.',
    title: 'Veterán',
  },
  prog_champion: {
    name: 'Šampion',
    desc: 'Získej za celý život 500 000 zkušeností.',
    title: 'Šampion',
  },
  prog_paragon: { name: 'Vzor', desc: 'Získej za celý život 1 000 000 zkušeností.', title: 'Vzor' },
  prog_mythic: {
    name: 'Mýtický',
    desc: 'Získej za celý život 2 500 000 zkušeností.',
    title: 'Mýtický',
  },
  prog_eternal: {
    name: 'Věčný',
    desc: 'Získej za celý život 5 000 000 zkušeností.',
    title: 'Věčný',
  },
  prog_prestige: {
    name: 'Začít znovu',
    desc: 'Dosáhni nejvyšší úrovně, naplň ukazatel ještě jednou a získej prestižní hodnost 1.',
  },
  prog_prestige_5: { name: 'Staré zvyky', desc: 'Dosáhni prestižní hodnosti 5.' },
  prog_prestige_10: { name: 'Perpetuum mobile', desc: 'Dosáhni prestižní hodnosti 10.' },
  prog_first_harvest: { name: 'Plody polí', desc: 'Skliď své první sběrné naleziště.' },
  prog_mining_100: { name: 'Ruda v krvi', desc: 'Dosáhni zdatnosti 100 v hornictví.' },
  prog_logging_100: {
    name: 'Sekáč jádrového dřeva',
    desc: 'Dosáhni zdatnosti 100 v dřevorubectví.',
  },
  prog_herbalism_100: { name: 'Mistr lučin', desc: 'Dosáhni zdatnosti 100 v bylinkářství.' },
  prog_master_gatherer: {
    name: 'Mistr sběrač',

    desc: 'Dosáhni dovednosti 100 v libovolných třech sběratelských řemeslech.',
  },
  prog_first_craft: { name: 'Vlastníma rukama', desc: 'Dokonči svou první úspěšnou výrobu.' },
  prog_craft_specialist: {
    name: 'Tajemství řemesla',
    desc: 'Dosáhni dovednosti 75 v kterémkoli řemesle a odemkni výhody jeho specializace.',
  },
  prog_around_the_ring: {
    name: 'Kolem dokola',
    desc: 'Dosáhni dovednosti 25 v pěti různých řemeslech.',
  },
  cmb_first_blood: { name: 'První krev', desc: 'Poraz svého prvního nepřítele.' },
  cmb_slayer: { name: 'Zabiják', desc: 'Poraz 1 000 nepřátel.' },
  cmb_legion_of_one: { name: 'Armáda jednoho', desc: 'Poraz 10 000 nepřátel.' },
  cmb_heavy_hitter: { name: 'Těžká váha', desc: 'Uštědři celkem 500 000 poškození.' },
  cmb_critical_eye: { name: 'Kritické oko', desc: 'Zasaď 500 kritických úderů.' },
  cmb_giantslayer: {
    name: 'Obrobijce',
    desc: 'Zasaď smrtící úder nepříteli alespoň o pět úrovní nad tebou.',
  },
  cmb_first_fall: { name: 'Oklepat a jít dál', desc: 'Zemři poprvé; stává se to i těm nejlepším.' },
  dgn_hollow_crypt: { name: 'Lamač krypty', desc: 'Poraz Morthena Hrobovolajícího v Duté kryptě.' },
  dgn_sunken_bastion: {
    name: 'Mlhovazač bez pout',
    desc: 'Poraz Vaela Mlhovazače v Potopené baště.',
  },
  dgn_drowned_temple: {
    name: 'Utopit měsíc',
    desc: 'Poraz Ysolei, avatara utopeného měsíce, v Utopeném chrámu.',
  },
  dgn_gravewyrm_sanctum: {
    name: 'Drak v hlubinách',
    desc: 'Poraz Korzula Hrobodraka ve Svatyni Hrobodraka.',
  },
  dgn_hollow_crypt_heroic: {
    name: 'Hrdinská: Dutá krypta',
    desc: 'Poraz Morthena Hrobovolajícího v Duté kryptě na hrdinské obtížnosti.',
  },
  dgn_sunken_bastion_heroic: {
    name: 'Hrdinská: Potopená bašta',
    desc: 'Poraz Vaela Mlhovazače v Potopené baště na hrdinské obtížnosti.',
  },
  dgn_drowned_temple_heroic: {
    name: 'Hrdinská: Utopený chrám',
    desc: 'Poraz Ysolei, avatara utopeného měsíce, v Utopeném chrámu na hrdinské obtížnosti.',
  },
  dgn_gravewyrm_sanctum_heroic: {
    name: 'Hrdinská: Svatyně Hrobodraka',
    desc: 'Poraz Korzula Hrobodraka ve Svatyni Hrobodraka na hrdinské obtížnosti.',
  },
  dgn_nythraxis: {
    name: 'Už žádná metla',
    desc: 'Poraz Nythraxise, metlu Thornpeaku, za zapečetěnými královskými dveřmi.',
  },
  dgn_nythraxis_heroic: {
    name: 'Hrdinská: Už žádná metla',
    desc: 'Poraz Nythraxise, metlu Thornpeaku, na hrdinské obtížnosti.',
  },
  dgn_thornpeak_rounds: {
    name: 'Obchůzka',
    desc: 'Vyčisti Dutou kryptu, Potopenou baštu, Utopený chrám a Svatyni Hrobodraka.',
  },
  dgn_deepward: {
    name: 'Stráž hlubin',
    desc: 'Pokoř každý dungeon, raid i obě výpravy na hrdinské obtížnosti.',
  },
  dgn_mark_circuit: {
    name: 'Celý okruh',
    desc: 'Získej Hrdinské značky ze všech čtyř hrdinských dungeonů během jediného dne.',
  },
  dgn_boss_clears_50: {
    name: 'Padesát dveří za sebou',
    desc: 'Poraz 50 závěrečných bossů dungeonů.',
  },
  dgn_morthen_flawless: {
    name: 'Ani kůstka nazmar',
    desc: 'Poraz Morthena Hrobovolajícího na hrdinské obtížnosti, aniž by kdokoli ze skupiny zemřel.',
  },
  dgn_morthen_trio: {
    name: 'Tři proti hrobu',
    desc: 'Poraz Morthena Hrobovolajícího s nejvýše třemi hráči.',
  },
  dgn_olen_arc: {
    name: 'Úkrok před žencem',
    desc: 'Poraz rytířského velitele Olena, aniž by jeho Žnoucí oblouk zasáhl kohokoli kromě jeho aktuálního cíle.',
  },
  dgn_vael_thralls: {
    name: 'Bez jediného otroka',
    desc: 'Poraz Vaela Mlhovazače, když je každý Utopený otrok, kterého povolal, již zabit.',
  },
  dgn_ysolei_moonspawn: {
    name: 'Do posledního plemene',
    desc: 'Poraz Ysolei, když je každé Měsíční plémě, které povolala, již zabito.',
  },
  dgn_ysolei_flawless: {
    name: 'Suché oči',
    desc: 'Poraz Ysolei, avatara utopeného měsíce, na hrdinské obtížnosti, aniž by kdokoli ze skupiny zemřel.',
  },
  dgn_velkhar_bonewalkers: {
    name: 'Zůstaňte pohřbení',
    desc: 'Poraz velkého nekromanta Velkhara tak, aby byl každý Povstalý kostěný chodec zničen dřív, než Velkhar padne.',
  },
  dgn_korzul_flawless: {
    name: 'Drakobijce',
    desc: 'Poraz Korzula Hrobodraka na hrdinské obtížnosti, aniž by kdokoli ze skupiny zemřel.',
    title: 'Drakobijce',
  },
  dgn_sanctum_speed: {
    desc: 'Poraz Korzula Hrobodraka do 15 minut od chvíle, kdy si tvá skupina zabrala Svatyni Hrobodraka.',

    name: 'Rychlý průchod svatyní',
  },
  dgn_nythraxis_gravebreaker: {
    name: 'Před králem nepokleknu',
    desc: 'Poraz Nythraxise tak, aby Hrobolam nikdy nezasáhl nikoho kromě jeho aktuálního cíle.',
  },
  dgn_nythraxis_wardens: {
    name: 'Strážci ochranných kamenů',
    desc: 'Poraz Nythraxise tak, aby byl každý Nesmrtelný hněv zlomen dřív, než udeří.',
  },
  dgn_nythraxis_deathless: {
    name: 'Nikdo nesmrtelnější',
    desc: 'Poraz Nythraxise, metlu Thornpeaku, na hrdinské obtížnosti, aniž by jediný člen raidu zemřel.',
    title: 'Nesmrtelný',
  },
  cmb_thunzharr: {
    name: 'Hora padla',
    desc: 'Sraz Thunzharra, probouzející se štít, u Bouřného skalního štítu.',
  },
  cmb_thunzharr_unbroken: {
    name: 'Štítolam',
    desc: 'Sraz Thunzharra, probouzející se štít, aniž bys zemřel, od svého prvního úderu po jeho poslední dech.',
    title: 'Štítolam',
  },
  cmb_thunzharr_ten: {
    name: 'Hory ze zvyku',
    desc: 'Sraz Thunzharra, probouzející se štít, desetkrát.',
  },
  dlv_reliquary: { name: 'Relikviářový běžec', desc: 'Vyčisti Zhroucený relikviář.' },
  dlv_reliquary_heroic: {
    name: 'Hrdinsky: Zhroucený relikviář',
    desc: 'Vyčisti Zhroucený relikviář na hrdinském stupni.',
  },
  dlv_litany: { name: 'Utiš Litanii', desc: 'Vyčisti Utopenou litanii.' },
  dlv_litany_heroic: {
    name: 'Hrdinsky: Utopená litanie',
    desc: 'Vyčisti Utopenou litanii na hrdinském stupni.',
  },
  dlv_lore_journal: {
    name: 'Poznámky na okraji',
    desc: 'Odemkni všech pět záznamů deníku výprav.',
  },
  dlv_companion_max: {
    name: 'V hlubině poznáš přítele',
    desc: 'Doveď společnici z výprav na její nejvyšší hodnost.',
  },
  dlv_companions_both: {
    name: 'Obě lucerny rozžaté',
    desc: 'Doveď obě společnice z výprav, Akolytku Tessu a Eddu Reedhand, na nejvyšší hodnost.',
  },
  dlv_clears_50: { name: 'Padesát sáhů', desc: 'Dokonči 50 výprav.' },
  dlv_solo_heroic: {
    name: 'Ve dvou se to lépe táhne',
    desc: 'Vyčisti výpravu na hrdinském stupni bez jediného dalšího hráče, jen ty a tvá společnice.',
  },
  dlv_tumbler_premium: {
    name: 'Cesta stavítek, zvládnutá',
    desc: 'Otevři chráněnou truhlu relikviáře při nejvyšší sázce, bezchybně na jediný pokus.',
  },
  dlv_rite_flawless: {
    name: 'Slovo od slova',
    desc: 'Dokonči Obřad utopeného relikviáře bez jediné chyby.',
  },
  dlv_varric_ringers: {
    name: 'Zvony umlkly',
    desc: 'Poraz Diákona Vandrica poté, co pobiješ každého Pohřebního zvoníka, kterého pozvedne.',
  },
  dlv_nhalia_bells: {
    name: 'Tišitel zvonů',
    desc: 'Poraz Sestru Nhalii, Utopený chvalozpěv, aniž by kohokoli ze skupiny zasáhl Zvonící zvon.',
    title: 'Tišitel zvonů',
  },
  chr_vale_chapter_i: {
    name: 'Kronika Údolí, kapitola I',
    desc: 'Dokonči první kapitolu Saulovy kroniky: první pochůzky v Eastbrooku, obhlídka Údolí a první ochutnávka zdejších řemesel.',
  },
  chr_vale_chapter_ii: {
    name: 'Kronika Údolí, kapitola II',
  },
  chr_vale_chapter_iii: {
    name: 'Kronika Údolí',
    desc: 'Doveď příběh Údolí až do konce: Hrobovolající odhalen, Dutá krypta očištěna a všechny pojmenované hrůzy Údolí pobity.',
    title: 'z Údolí',
  },
  chr_vale_gatherer: {
    name: 'Z darů kraje',
    desc: 'Vytěž v Eastbrookském údolí rudnou žílu, porost dřeva i záhon bylin.',
  },
  chr_vale_first_cast: {
    name: 'Něco v Zrcadlovém jezeře',
    desc: 'Chyť rybu ve vodách Eastbrookského údolí.',
  },
  chr_vale_packbreaker: { name: 'Postrach smeček', desc: 'Zab 3 Lesní vlky během 10 sekund.' },
  chr_vale_cup_debut: {
    name: 'Uchazeč o Měděné vědro',
  },
  chr_vale_rares: {
    name: 'Hrůzy Údolí',
    desc: 'Zab pět pojmenovaných hrůz Eastbrookského údolí: Starého Šedočelista, Moggera, Grixe Tunelového krále, Kapitána Verlana a Maldreca, poutače přízraků.',
  },
  chr_marsh_chapter_i: {
    name: 'Kronika Močálu, kapitola I',
    desc: 'Dokonči první kapitolu kroniky Osrica Fenna: odpověz na fenbridgeské svolání, zajisti hráz a poznej tvář slatě.',
  },
  chr_marsh_chapter_ii: {
    name: 'Kronika Močálu, kapitola II',
    desc: 'Dokonči druhou kapitolu kroniky Osrica Fenna: vdovy vypáleny, utopení uloženi k odpočinku, Tresčí kmotr uloven a Litanie zdolána.',
  },
  chr_marsh_chapter_iii: {
    name: 'Kronika Mirefenu',
    desc: 'Doveď příběh slatě až do konce: tábor kultu rozprášen, Mlhovazač umlčen v Potopené baště a všechny pojmenované hrůzy mlhy pobity.',
    title: 'z Mirefenu',
  },
  chr_marsh_gatherer: {
    name: 'Fenbridgeská sklizeň',
    desc: 'Vytěž v Mirefenském močálu rudnou žílu, porost dřeva i záhon bylin.',
  },
  chr_marsh_unburst: {
    name: 'Nestůj ve výtrusech',
    desc: 'Zab 8 Bahenních nadmutců, aniž by tě zasáhl výbuch jejich Žíravých výtrusů.',
  },
  chr_marsh_hush_the_mending: {
    name: 'Umlč hojení',
    desc: 'V táboře Hrobovolajících zab Ranhojiče Hrobovolajících dřív než kteréhokoli z kultistů, o které pečuje.',
  },
  chr_marsh_rares: {
    name: 'Jména v mlze',
    desc: 'Zab tři pojmenované hrůzy Mirefenského močálu: Lačnou Bahnočelist, Sloomtootha Utopeného a Sestru Nhalii.',
  },
  chr_peaks_chapter_i: {
    name: 'Kronika Výšin, kapitola I',
    desc: 'Dokonči první kapitolu Zenziiny kroniky: vyčisti hřebenovou cestu, vyprázdni nory a poznej každou stezku, kterou Highwatch střeží.',
  },
  chr_peaks_chapter_ii: {
    name: 'Kronika Výšin, kapitola II',
    desc: 'Dokonči druhou kapitolu Zenziiny kroniky: rozbij Drogmarův válečný tábor, přečti probouzející se bouři a postav se tam, kde září Třpytivé pleso.',
  },
  chr_peaks_chapter_iii: {
    name: 'Kronika Thornpeaku',
    title: 'z Thornpeaku',

    desc: 'Dokonči celý příběh Výšin: odhal Nekromanta Plemene draků, očisti Svatyni Gravewyrma a poraz každý pojmenovaný děs Výšin.',
  },
  chr_peaks_sparring: {
    name: 'Dril na hradbách',
    desc: 'Uštědři celkem 1 000 poškození cvičnému panákovi.',
  },
  chr_peaks_glimmer_cast: {
    name: 'Studená voda, chladnější světlo',
    desc: 'Chyť rybu z Třpytivého plesa.',
  },
  chr_peaks_moongate: {
    name: 'Skrz chladnou bránu',
    desc: 'Projdi měsíční bránou na břehu Třpytivého plesa.',
  },
  chr_peaks_waking_witness: {
    name: 'Hora, která kráčí',
    desc: 'Spatři Thunzharra, probouzející se štít, když kráčí horou.',
  },
  chr_peaks_rares: {
    name: 'Jména vytesaná do skály',
    desc: 'Zab čtyři pojmenované hrůzy Thornpeakských výšin: Předáka Železné žíly, Brutoka Drtiče lebek, Voskara Žhavé křídlo a Pána morku Varkase.',
  },
  col_discovery_25: {
    name: 'Křeček',
    desc: 'Objev 25 různých předmětů (předmět se počítá, když se poprvé ocitne ve tvém vlastnictví).',
  },
  col_discovery_75: { name: 'Straka', desc: 'Objev 75 různých předmětů.' },
  col_discovery_150: {
    name: 'Kabinet kuriozit',
    desc: 'Objev 150 různých předmětů.',
    title: 'Kurátor',
  },
  col_discovery_250: { name: 'Velký katalog', desc: 'Objev 250 různých předmětů.' },
  col_first_rare: { name: 'Něco modrého', desc: 'Získej svůj první předmět vzácné kvality.' },
  col_first_epic: { name: 'Zrozen v purpuru', desc: 'Získej svůj první předmět epické kvality.' },
  col_first_legendary: {
    name: 'Oranžové terno',
    desc: 'Získej svůj první předmět legendární kvality.',
  },
  col_set_vale_arcanist: {
    name: 'Regálie údolního arkanisty',
    desc: 'Objev každý kus Regálií údolního arkanisty.',
  },
  col_set_boundstone_vanguard: {
    name: 'Předvoj spoutaného kamene',
    desc: 'Objev každý kus Předvoje spoutaného kamene.',
  },
  col_set_greyjaw_stalker: {
    name: 'Výbava stopaře Šedočelista',
    desc: 'Objev každý kus Výbavy stopaře Šedočelista.',
  },
  col_set_deathlord: {
    name: 'Válečná výstroj mohylového pána',
    desc: 'Objev každý kus Válečné výstroje mohylového pána.',
  },
  col_set_wyrmshadow: {
    name: 'Roucha nočního tesáku',
    desc: 'Objev každý kus Rouch nočního tesáku.',
  },
  col_set_necromancers: { name: 'Oděv smutkotkaní', desc: 'Objev každý kus Oděvu smutkotkaní.' },
  col_set_crownforged: { name: 'Regálie z kosti', desc: 'Objev každý kus Regálií z kosti.' },
  col_set_nighttalon: {
    name: 'Kožešina děsivého tesáku',
    desc: 'Objev každý kus Kožešiny děsivého tesáku.',
  },
  col_set_soulflame: {
    name: 'Regálie přízračného ohně',
    desc: 'Objev každý kus Regálií přízračného ohně.',
  },
  col_set_stormcallers: {
    name: 'Roucha volání vichru',
    desc: 'Objev každý kus Rouch volání vichru.',
  },
  col_seven_regalia: {
    name: 'Sedmerý šatník',
    desc: 'Objev každý kus všech sedmi epických zbrojních rodin.',
    title: 'Skvostný',
  },
  col_true_colors: {
    name: 'V pravých barvách',
    desc: 'Nastup na hřiště v jiném vzhledu, než je výchozí vzhled tvé třídy.',
  },
  col_all_slots: {
    name: 'Jedenáct kusů parády',
    desc: 'Měj současně nasazený předmět ve všech jedenácti slotech výstroje.',
  },
  col_quartermaster_buyout: {
    name: 'Věrný zákazník',
    desc: 'Objev všech deset kusů výstroje z nabídky Zásobovače Vexe.',
  },
  col_glimmerfin: {
    name: 'Třpyt naděje',
    desc: 'Chyť Slunolesklého koi.',
  },
  col_full_creel: {
    name: 'Plný košík',
    desc: 'Objev všech šest běžných úlovků z vod Údolí, Močálu a Výšin.',
  },
  col_junk_drawer: {
    name: 'Šuplík s harampádím',
    desc: 'Objev 10 různých předmětů mizerné kvality.',
  },
  pvp_arena_first_match: {
    name: 'Písek v botách',
    desc: 'Odehraj hodnocený zápas v Popelavém koloseu, v libovolné z obou kategorií.',
  },
  pvp_arena_first_win: {
    name: 'Dav burácí',
    desc: 'Vyhraj hodnocený zápas v aréně, v libovolné z obou kategorií.',
  },
  pvp_arena_1v1_1600: {
    name: 'Vyzyvatel kolosea',
    desc: 'Dosáhni hodnocení 1600 v arénové kategorii 1 na 1.',
  },
  pvp_arena_1v1_1750: {
    name: 'Sok kolosea',
    desc: 'Dosáhni hodnocení 1750 v arénové kategorii 1 na 1.',
  },
  pvp_arena_1v1_1900: {
    name: 'Gladiátor',
    desc: 'Dosáhni hodnocení 1900 v arénové kategorii 1 na 1.',
    title: 'Gladiátor',
  },
  pvp_arena_2v2_1600: {
    name: 'Dva ve zbrani',
    desc: 'Dosáhni hodnocení 1600 v arénové kategorii 2 na 2.',
  },
  pvp_arena_2v2_1750: {
    name: 'Obávaná dvojka',
    desc: 'Dosáhni hodnocení 1750 v arénové kategorii 2 na 2.',
  },
  pvp_arena_2v2_1900: {
    name: 'Dokonalá souhra',
    desc: 'Dosáhni hodnocení 1900 v arénové kategorii 2 na 2.',
  },
  pvp_duel_first_win: { name: 'Vyřídíme si to venku', desc: 'Vyhraj duel.' },
  pvp_duel_grace: { name: 'Lekce pokory', desc: 'Prohraj duel s důstojností víceméně nedotčenou.' },
  pvp_vcup_first_match: {
    name: 'Kopačky na hřišti',
  },
  pvp_vcup_first_win: { name: 'První trofej' },
  pvp_vcup_wins_10: {
    name: 'Ostřílený kančbalista',
  },
  pvp_vcup_wins_25: {
    name: 'Legenda kančbalu',
    title: 'Legenda kančbalu',
  },
  pvp_vcup_first_goal: {
    name: 'Střelecký účet otevřen',
  },
  pvp_vcup_hat_trick: {
    name: 'Hrdina hattricku',
  },
  pvp_vcup_golden_goal: {
    name: 'Zlatý okamžik',
  },
  pvp_vcup_first_save: {
    name: 'Jisté ruce',
  },
  pvp_vcup_clean_sheet: {
    name: 'Přese mě nic neprojde',
  },
  pvp_vcup_guild_win: {
    name: 'Za zástavu',
  },
  pvp_fiesta_first_bout: {
    name: 'Nezvaný host',
  },
  pvp_fiesta_first_win: { name: 'Duše Fiesty' },
  pvp_fiesta_double: {
    name: 'Dvojitý malér',
  },
  pvp_fiesta_shutdown: {
    name: 'Kazič zábavy',
  },
  pvp_fiesta_full_build: {
    name: 'Ve velké parádě',
  },
  pvp_fiesta_powerups: {
    name: 'Od každého jednou',
  },
  pvp_fiesta_five_kills: {
    name: 'Tahoun párty',
  },
  soc_first_party: {
    name: 'Ve dvou se to lépe táhne',
    desc: 'Připoj se do skupiny s dalším hráčem.',
  },
  soc_full_house: { name: 'Plná sestava', desc: 'Vyčisti dungeon v plné pětičlenné skupině.' },
  soc_guild_joined: { name: 'Pod jednou zástavou', desc: 'Staň se členem cechu.' },
  soc_guild_founded: { name: 'Zakladatelův brk', desc: 'Založ vlastní cech.' },
  soc_first_trade: { name: 'Poctivý obchod', desc: 'Dokonči obchod s jiným hráčem.' },
  soc_first_sale: {
    name: 'Máme otevřeno',
    desc: 'Vyzvedni mince ze svého prvního prodeje na Světovém trhu.',
  },
  soc_steady_custom: {
    name: 'Stálá klientela',
    desc: 'Vyzvedni z prodejů na Světovém trhu celkem 10 zlatých za celý život.',
  },
  soc_market_magnate: {
    name: 'Magnát trhu',
    desc: 'Vyzvedni z prodejů na Světovém trhu celkem 100 zlatých za celý život.',
    title: 'Magnát',
  },
  soc_by_ravens_wing: {
    name: 'Na havraních křídlech',
    desc: 'Pošli Havraní poštou dopis nesoucí mince nebo balíček.',
  },
  soc_room_for_more: { name: 'Kam s tím', desc: 'Kup si své první rozšíření banky.' },
  soc_gilded_strongbox: {
    name: 'Pozlacená truhlice',
    desc: 'Kup všechna rozšíření banky, která ti pokladníci prodají.',
  },
  soc_meet_bursar: {
    name: 'Věříme ve Fernanda',
    desc: 'Slož poklonu pokladníku Fernandovi, správci Pozlacené truhlice v Eastbrooku.',
  },
  soc_pocket_money: { name: 'Kapesné', desc: 'Ukořisti za celý život celkem 1 zlatý v mincích.' },
  soc_heavy_purse: {
    name: 'Těžký měšec',
    desc: 'Ukořisti za celý život celkem 10 zlatých v mincích.',
  },
  soc_wyrms_hoard: {
    name: 'Dračí poklad',
    desc: 'Ukořisti za celý život celkem 100 zlatých v mincích.',
  },
  soc_civic_duty: { name: 'Občanská povinnost', desc: 'Přiděl svůj první bod zaměření města.' },
  exp_long_road_north: {
    name: 'Dlouhá cesta na sever',
    desc: 'Navštiv všechna tři hlavní sídla: Eastbrook, Fenbridge a Highwatch.',
  },
  exp_vale_wayfarer: {
    name: 'Pocestný z údolí',
    desc: 'Navštiv všech jedenáct pojmenovaných míst Eastbrookského údolí.',
  },
  exp_marsh_wayfarer: {
    name: 'Pocestný z močálu',
    desc: 'Navštiv všech osm pojmenovaných míst Mirefenského močálu.',
  },
  exp_peaks_wayfarer: {
    name: 'Pocestný z výšin',
    desc: 'Navštiv všech deset pojmenovaných míst Thornpeakských výšin.',
  },
  exp_world_traveler: {
    name: 'Světoběžník',
    desc: 'Vykonej skutek pocestného všech tří zón.',
    title: 'Pocestný',
  },
  exp_something_shiny: { name: 'Něco se třpytí', desc: 'Seber ze země třpytící se předmět.' },
  exp_first_ore: {
    name: 'Krumpáč potkal rudu',
    desc: 'Skliď své první naleziště rudy.',
  },
  exp_first_timber: { name: 'Pozor, padá!', desc: 'Skliď své první naleziště dřeva.' },
  exp_first_herb: { name: 'Zelené prsty', desc: 'Skliď své první naleziště bylin.' },
  feat_era_cap: {
    name: 'Dítě První éry',
    desc: 'Dosáhl(a) jsi úrovně 20 v době, kdy trvala První éra.',
  },
  feat_book_complete: { name: 'Celá kniha', desc: 'Vykonej každý skutek v Knize skutků.' },
  feat_brightwood_relic: {
    name: 'Vzpomínka na Brightwood',
    desc: 'Uchovej relikvii starého Brightwoodu: Kazajku z trnité kůže nebo Korunu monarchy.',
  },
  hid_saul_footnote: {
    name: 'Poznámka pod čarou dějin',
    desc: 'Devětkrát bez přestávky jsi otravoval(a) kronikáře Saula.',
    title: 'Poznámka pod čarou',
  },
  hid_gilded_tour: {
    name: 'Pozlacené turné',
    desc: 'Obchodoval(a) jsi se všemi třemi pobočkami Pozlacené truhlice.',
  },
  hid_fall_death: {
    name: 'Gravitace vždycky vyhraje',
    desc: 'Zemřel(a) jsi na dlouhý rozhovor se zemí.',
  },
  hid_keepers_toll_twice: {
    name: 'Strážce vybírá dvakrát',
    desc: 'Zemřel(a) jsi, když na tobě ještě leželo Strážcovo mýto.',
  },
  hid_roll_hundred: { name: 'Čistá stovka', desc: 'Hodil(a) jsi rovných 100 při obyčejném /roll.' },
  hid_yumi_cheer: {
    name: 'Největší fanoušek Yumi',
    desc: 'Povzbuzoval(a) jsi Yumi uprostřed souboje tam, kde tě mohla slyšet.',
  },
  hid_bountiful_coffer: {
    name: 'Purpurová truhla',
    desc: 'Rozlouskl(a) jsi Bohatou truhlu dřív, než se stačila zaseknout.',
  },
  hid_companion_save: {
    name: 'Ne pod jejím dohledem',
    desc: 'Tvá společnice z výpravy zvedla padlého člena skupiny zpátky na nohy.',
  },
  hid_codfather: {
    name: 'Vítej v rodině',
    desc: 'Vytáhl(a) jsi Tresčího kmotra z Mělčin Deepfenu.',
  },
  prog_crown_below: {
    name: 'Koruna v hlubinách',
    desc: 'Následuj korunu od neklidných kostěných polí až do hrobky krále Nythraxise a dokonči úkol Konec metly.',
  },
  prog_mere_at_rest: {
    name: 'Klid nad plesem',
    desc: 'Doveď hlídku Ondrela Vanea až do konce: sbor umlčen, Bledá spirála skolena a utopený měsíc uložen k odpočinku.',
  },
  prog_callused_hands: {
    name: 'Mozolnaté ruce',
    desc: 'Dokonči úkol Řemeslo pro každou ruku a vyslouž si první mozol v eastbrookských řemeslech.',
  },
  prog_tools_of_the_trade: {
    name: 'Nástroje řemesla',
    desc: 'Dokonči výrobu na řemeslné stanici.',
  },
  dgn_nythraxis_crypt: {
    name: 'Co krypta skrývala',
    desc: 'Odvaž se do Opuštěné krypty a získej od jejích strážců obě poloviny klíče od krypty i starobylý deník.',
  },
  chr_marsh_first_cast: {
    name: 'Úhoři v rákosí',
    desc: 'Chyť rybu ve vodách Mirefenského močálu.',
  },
  prog_guildsworn: {
    name: 'Přísežný řemeslu',
    desc: 'Nalaď se na archetyp pár a ujmi se jeho řemesel doopravdy.',
    title: 'Přísežný řemeslu',
  },
  prog_masterwright: {
    name: 'Mistr díla',
    desc: 'Vytvoř své první mistrovské dílo, kus tak dokonalý, že o tom uslyší celá zóna.',
    title: 'Mistr řemeslník',
  },
  prog_fishing_100: {
    name: 'Starý Solanář',
    desc: 'Dosáhni zdatnosti 100 v rybaření.',
  },
  prog_master_angler: {
    name: 'Mistrný rybář',
    desc: 'Dosáhni zdatnosti 200 v rybaření, samotný vrchol rybářského umění.',
    title: 'Mistrný rybář',
  },
  prog_engineering_50: {
    name: 'Ozubená kola a pérka',
    desc: 'Dosáhni dovednosti 50 ve strojírenství.',
  },
  prog_alchemy_50: {
    name: 'Podivné lektvary',
    desc: 'Dosáhni dovednosti 50 v alchymii.',
  },
  prog_cooking_50: {
    name: 'Zkušený kuchař',
    desc: 'Dosáhni dovednosti 50 ve vaření.',
  },
  prog_leatherworking_50: {
    name: 'Řemeslo koželuha',
    desc: 'Dosáhni dovednosti 50 v kožedělnictví.',
  },
  prog_tailoring_50: {
    name: 'Jemný šev',
    desc: 'Dosáhni dovednosti 50 v krejčovství.',
  },
  prog_enchanting_50: {
    name: 'Záblesk arkanismu',
    desc: 'Dosáhni dovednosti 50 v okouzlování.',
  },
  prog_weaponcrafting_50: {
    name: 'Ostří a temperování',
    desc: 'Dosáhni dovednosti 50 v kovářství zbraní.',
  },
  prog_armorcrafting_50: {
    name: 'Kladivo a plát',
    desc: 'Dosáhni dovednosti 50 ve zbrojnictví.',
  },
  prog_grandmaster_engineering: {
    name: 'Velmistr strojírenství',
    desc: 'Dosáhni dovednosti 125 ve strojírenství, samotného vrcholu řemesla.',
    title: 'Velmistr strojírenství',
  },
  prog_grandmaster_alchemy: {
    name: 'Velmistr alchymie',
    desc: 'Dosáhni dovednosti 125 v alchymii, samotného vrcholu řemesla.',
    title: 'Velmistr alchymie',
  },
  prog_grandmaster_cooking: {
    name: 'Velmistr vaření',
    desc: 'Dosáhni dovednosti 125 ve vaření, samotného vrcholu řemesla.',
    title: 'Velmistr vaření',
  },
  prog_grandmaster_leatherworking: {
    name: 'Velmistr kožedělnictví',
    desc: 'Dosáhni dovednosti 125 v kožedělnictví, samotného vrcholu řemesla.',
    title: 'Velmistr kožedělnictví',
  },
  prog_grandmaster_tailoring: {
    name: 'Velmistr krejčovství',
    desc: 'Dosáhni dovednosti 125 v krejčovství, samotného vrcholu řemesla.',
    title: 'Velmistr krejčovství',
  },
  prog_grandmaster_enchanting: {
    name: 'Velmistr okouzlování',
    desc: 'Dosáhni dovednosti 125 v okouzlování, samotného vrcholu řemesla.',
    title: 'Velmistr okouzlování',
  },
  prog_grandmaster_weaponcrafting: {
    name: 'Velmistr kovářství zbraní',
    desc: 'Dosáhni dovednosti 125 v kovářství zbraní, samotného vrcholu řemesla.',
    title: 'Velmistr kovářství zbraní',
  },
  prog_grandmaster_armorcrafting: {
    name: 'Velmistr zbrojnictví',
    desc: 'Dosáhni dovednosti 125 ve zbrojnictví, samotného vrcholu řemesla.',
    title: 'Velmistr zbrojnictví',
  },
  col_pristine_vein: {
    name: 'Nedotčená rudná žíla',
    desc: 'Rozlom nedotčenou rudnou žílu a nech celou zónu, aby se o tom doslechla.',
  },
  col_ancient_heartwood: {
    name: 'Prastaré jádrové dřevo',
    desc: 'Vytěž délku prastarého jádrového dřeva z pokáceného porostu.',
  },
  col_moonlit_bloom: {
    name: 'Měsíční květ',
    desc: 'Sklid měsíční květ v okamžiku, kdy se právě rozevírá.',
  },
  col_perfect_specimen: {
    name: 'Dokonalý exemplář',
    desc: 'Získej dokonalý exemplář ze sklizeného těla zvěře, bez jediné rány ani poskvrny.',
  },
  soc_first_salvage: {
    name: 'Nic nepřijde nazmar',
    desc: 'Rozeber kus výstroje zpět na základní materiály.',
  },
  soc_salvage_50: {
    name: 'Burza vrakovišť',
    desc: 'Rozeber 50 kusů výstroje zpět na základní materiály.',
  },
  dgn_wildheart_basin: {
    name: 'Kotlina udeří zpět',
    desc: 'Poraz Zulgara, hlas Kotliny, v Kotlině Divokého srdce.',
  },
  dgn_wildheart_basin_heroic: {
    name: 'Hrdinská: Kotlina Divokého srdce',
    desc: 'Poraz Zulgara, hlas Kotliny, v Kotlině Divokého srdce na hrdinské obtížnosti.',
  },
  chr_peaks_gatherer: {
    name: 'Sklizeň z výšin',
    desc: 'Vytěž v Thornpeakských výšinách rudnou žílu, porost dřeva i záhon bylin.',
  },
  chr_marsh_rares_ii: {
    name: 'Žrout, dopočítán',
    desc: 'Zab Hltavou Červočelist, čtvrtou pojmenovanou hrůzu Mirefenského močálu, která zůstala mimo první sčítání.',
  },
  chr_peaks_rares_ii: {
    name: 'Další jména vytesaná do skály',
    desc: 'Zab Starou Skalotlamu a Pána střepů Kazzixe, další dvě pojmenované hrůzy Thornpeakských výšin, které zůstaly mimo první sčítání.',
  },
  chr_gleamstag: {
    name: 'Legenda, jež nikdy neútočí první',
    desc: 'Zab Třpytného jelena, vzácného a plachého elitního tvora, který útočí, jen když ho zaženeš do kouta.',
  },
  chr_hollow_rares: {
    name: 'Stádo nezapomíná',
    desc: 'Zab Starou Morkoskořápku a Aurelhorna, Prvního ze stáda, dva putující vzácné bosse Zahalené kotliny.',
  },
  chr_willowfen_gatherer: {
    name: 'Štědrost bažin',
    desc: 'Vytěž ve Vrbové bažině rudnou žílu, porost dřeva i záhon bylin.',
  },
  chr_willowfen_first_cast: {
    name: 'Vlnky na Liliovém vřesovišti',
    desc: 'Chyť rybu ve vodách Vrbové bažiny.',
  },
  chr_galecrest_gatherer: {
    name: 'Sklizeň na hřebeni',
    desc: 'Vytěž na Vichrném hřebeni rudnou žílu, porost dřeva i záhon bylin.',
  },
  chr_galecrest_first_cast: {
    name: 'Vlasec v Zrcadlovém jezírku',
    desc: 'Chyť rybu ve vodách Vichrného hřebene.',
  },
  chr_farshore_gatherer: {
    name: 'Ostrovní zásoby',
    desc: 'Vytěž na Vzdáleném pobřeží rudnou žílu, porost dřeva i záhon bylin.',
  },
  chr_farshore_first_cast: {
    name: 'Co vědí rackové',
    desc: 'Chyť rybu ve vodách Vzdáleného pobřeží.',
  },
  prog_engineering_rare: {
    name: 'Přesné strojírenství',
    desc: 'Vytvoř svůj první vzácný předmět ve strojírenství.',
  },
  prog_alchemy_rare: {
    name: 'Vzácný ročník',
    desc: 'Vytvoř svůj první vzácný předmět v alchymii.',
  },
  prog_cooking_rare: {
    name: 'Nezapomenutelný pokrm',
    desc: 'Vytvoř svůj první vzácný předmět ve vaření.',
  },
  prog_leatherworking_rare: {
    name: 'Jemné vydělávání',
    desc: 'Vytvoř svůj první vzácný předmět v kožedělnictví.',
  },
  prog_tailoring_rare: {
    name: 'Mistrovský steh',
    desc: 'Vytvoř svůj první vzácný předmět v krejčovství.',
  },
  prog_weaponcrafting_rare: {
    name: 'Kalený k lesku',
    desc: 'Vytvoř svůj první vzácný předmět v kovářství zbraní.',
  },
  prog_armorcrafting_rare: {
    name: 'Zbroj k dokonalosti',
    desc: 'Vytvoř svůj první vzácný předmět ve zbrojnictví.',
  },
  col_reliquary_rank_2: {
    name: 'Strážce kořisti',
    desc: 'Dosáhni hodnosti Kurátora 2 v Relikviáři (10 jedinečných zkatalogizovaných relikvií).',
    title: 'Strážce kořisti',
  },
  col_reliquary_rank_3: {
    name: 'Katalogizátor',
    desc: 'Dosáhni hodnosti Kurátora 3 v Relikviáři (25 jedinečných zkatalogizovaných relikvií).',
    title: 'Katalogizátor',
  },
  col_reliquary_rank_4: {
    name: 'Arcikurátor',
    desc: 'Dosáhni hodnosti Kurátora 4 v Relikviáři (50 jedinečných zkatalogizovaných relikvií).',
    title: 'Arcikurátor',
  },
  col_reliquary_rank_5: {
    name: 'Věčná kořist',
    desc: 'Dosáhni hodnosti Kurátora 5 v Relikviáři (100 jedinečných zkatalogizovaných relikvií).',
  },
  col_reliquary_complete: {
    name: 'Velký relikviář',
    desc: 'Zkatalogizuj v Relikviáři každou relikvii, kterou si postava může ponechat. Pozdější růst katalogu ti to nikdy nevezme.',
    title: 'Kurátor klenotnice',
  },
  col_reliquary_conquerors: {
    name: 'Police Dobyvatelů',
    desc: 'Zkatalogizuj každou relikvii z police Dobyvatelé v Relikviáři. Pozdější růst katalogu ti to nikdy nevezme.',
    title: 'Lamač klenotnice',
  },
  col_reliquary_illum_nythraxis_heroic: {
    name: 'Nythraxis iluminován',
    desc: 'Iluminuj v Relikviáři stránku Hrdinský: Raid Nythraxis.',
    title: 'Světlo Nythraxe',
  },
  col_reliquary_illum_thunzharr: {
    name: 'Thunzharr iluminován',
    desc: 'Iluminuj v Relikviáři stránku Thunzharr, Probouzející se vrchol.',
    title: 'Světlo Thunzharru',
  },
  col_reliquary_illum_gravewyrm_heroic: {
    name: 'Svatyně iluminována',
    desc: 'Iluminuj v Relikviáři stránku Hrdinská: Svatyně Hrobodraka.',
    title: 'Světlo svatyně',
  },
  soc_strongbox_outfitter: {
    name: 'Správce truhlice',
    desc: 'Odemkni svůj první slot na bankovní tašku.',
  },
  soc_four_bags_deep: {
    name: 'Všechny čtyři tašky',
    desc: 'Odemkni všechny čtyři sloty na bankovní tašky.',
  },
  dgn_ignivar: {
    name: 'Posel padá',
    desc: 'Poraz Ignivara, posla posledního plamene, v Tavicím kelímku Posledního pramene.',
  },
  dgn_ignivar_heroic: {
    name: 'Hrdinská: Posel padá',
    desc: 'Poraz Ignivara, posla posledního plamene, na hrdinské obtížnosti.',
  },
  dgn_varkhul: {
    name: 'Výheň chladne',
    desc: 'Poraz Varkhula, kovotce posledního plamene, ve Vnitřním tavicím kelímku.',
  },
  dgn_varkhul_heroic: {
    name: 'Hrdinská: Výheň chladne',
    desc: 'Poraz Varkhula, kovotce posledního plamene, na hrdinské obtížnosti.',
  },
  dgn_varkhul_flawless: {
    name: 'Ani jiskřička nazmar',
    desc: 'Poraz Varkhula, kovotce posledního plamene, na hrdinské obtížnosti, aniž by jediný člen raidu zemřel.',
    title: 'Nespálený',
  },
  col_set_bramblehide: {
    name: 'Rootsova ostružinová kůže',
    desc: 'Objev každý kus Rootsovy ostružinové kůže.',
  },
  prog_jewelcrafting_rare: {
    desc: 'Vytvoř svůj první vzácný předmět v klenotnictví.',

    name: 'Vybroušeno do vzácnosti',
  },
  prog_jewelcrafting_50: {
    desc: 'Dosáhni dovednosti 50 v klenotnictví.',
    name: 'Fazety a filigrán',
  },
  prog_grandmaster_jewelcrafting: {
    desc: 'Dosáhni dovednosti 125 v klenotnictví, samotného vrcholu řemesla.',

    name: 'Velmistr klenotnictví',
    title: 'Velmistr klenotnictví',
  },
  prog_inscription_rare: {
    desc: 'Vytvoř svůj první vzácný předmět v písařství.',

    name: 'Psáno jemným inkoustem',
  },
  prog_inscription_50: { desc: 'Dosáhni dovednosti 50 v písařství.', name: 'Pero a pigment' },
  prog_grandmaster_inscription: {
    desc: 'Dosáhni dovednosti 125 v písařství, samotného vrcholu řemesla.',

    name: 'Velmistr písařství',
    title: 'Velmistr písařství',
  },
  col_deepest_cast: {
    desc: 'Získej rybářský prut Clockreel, jediný prut, který dosáhne k nejhlubším úlovkům.',

    name: 'Nejhlubší hod',
  },
  prog_first_planting: {
    desc: 'Zasaď svou první plodinu na zahradním záhonu.',
    name: 'Tady začíná setí',
  },
  chr_vale_first_harvest: {
    desc: 'Sklid svou první prospívající plodinu ze zahradního záhonu v Eastbrookském údolí.',

    name: 'Údolní prvotiny',
  },
  chr_marsh_first_harvest: {
    desc: 'Sklid svou první prospívající plodinu ze zahradního záhonu v Mirefenském močálu.',

    name: 'Výhonky v rašelině',
  },
  chr_peaks_first_harvest: {
    desc: 'Sklid svou první prospívající plodinu ze zahradního záhonu v Thornpeakských výšinách.',

    name: 'Sklizeň mezi útesy',
  },
  chr_evergarden_first_harvest: {
    desc: 'Sklid svou první prospívající plodinu ze zahradního záhonu v Evergardenu.',

    name: 'Políčko v ráji',
  },
  col_golden_harvest: {
    desc: 'Sklid zlatou úrodu a nech o ní vědět celou zónu.',

    name: 'Zlatá úroda',
  },
  prog_farming_100: {
    desc: 'Dosáhni zdatnosti 100 v zemědělství.',
    name: 'Mistr sklizně',
    title: 'Mistr sklizně',
  },
  col_farm_roster: {
    desc: 'Sklid každou plodinu, kterou vypěstují čtyři zahrady.',

    name: 'Každá brázda plná',
  },
  prog_field_to_feast: {
    desc: 'Uvař vrcholnou hostinu, ze které se nají celý raid.',

    name: 'Z pole na hostinu',
  },
  prog_legendmaker: {
    desc: 'Pozvedni dokonalé dílo na legendární úroveň pomocí Listiny tvorby a dej mu vlastní jméno.',

    name: 'Tvůrce legend',
  },
  hid_forgebreaker: {
    desc: 'Ukovej si sám Drtič kovárny a vrať se k Maelinovi s hotovým kladivem.',

    name: 'Osvobozený pramen',
  },
  exp_arcane_calligraphy: {
    name: 'Pevná ruka',
    desc: 'Dokonči Éterickou kaligrafii v Eastbrookském údolí.',
  },
  exp_arcane_calligraphy_gold: {
    name: 'Psáno hvězdným svitem',
    desc: 'Získej zlaté hodnocení v Éterické kaligrafii.',
    title: 'Sesilatel run',
  },
  exp_forge_helper: {
    name: 'Pomocné kladivo',
    desc: 'Pomoz Kovářce Maře dokončit štít ve Wyrmwatchi.',
  },
  exp_last_barricade: {
    name: 'Poslední barikáda',
    desc: 'Udrž lesní průsmyk proti hordě nemrtvých.',
  },
  exp_borrowed_face: {
    name: 'Vypůjčená tvář',
    desc: 'Odhal a poraz vetřelce v řadách hlídky Fenbridge.',
  },
  exp_windrider_slalom: {
    name: 'Vichrojezdecký slalom',
    desc: 'Dokonči sestup na mechanickém kluzáku kaňonem Vichrného hřebene.',
  },
  exp_duskweave_dispatches: {
    name: 'Soumračné depeše',
    desc: 'Získej zpět loupežnické depeše v očarovaném plášti Valerie.',
  },
  exp_wisp_maze: {
    name: 'Světlo v bludišti',
    desc: 'Zachraň ukradené měšce s mincemi a unikni z bludiště Věčné zahrady.',
  },
  prog_rift_watch_trusted: {
    name: 'Důvěra Hlídky trhlin',
    desc: 'Dosáhni postavení Důvěryhodného u Hlídky trhlin.',
  },
  prog_church_order_trusted: {
    name: 'Důvěra Církevního řádu',
    desc: 'Dosáhni postavení Důvěryhodného u Církevního řádu.',
  },
  prog_automatons_trusted: {
    name: 'Důvěra Automatů',
    desc: 'Dosáhni postavení Důvěryhodného u Automatů.',
  },
  prog_rift_watch_champion: {
    name: 'Šampion Hlídky trhlin',
    desc: 'Dosáhni postavení Šampiona u Hlídky trhlin.',
    title: 'Trhlinostrážce',
  },
  prog_church_order_champion: {
    name: 'Šampion Církevního řádu',
    desc: 'Dosáhni postavení Šampiona u Církevního řádu.',
    title: 'Úsvitostrážce',
  },
  prog_automatons_champion: {
    name: 'Šampion Automatů',
    desc: 'Dosáhni postavení Šampiona u Automatů.',
    title: 'Kovmistr',
  },
  prog_faction_champion_all: {
    name: 'Šampion každého praporu',
    desc: 'Dosáhni postavení Šampiona u Hlídky trhlin, Církevního řádu a Automatů.',
  },
  exp_clue_first_casket: {
    name: 'Poklad nalezen',
    desc: 'Otevři Truhlu s pokladem vykopanou na konci pátrání s Hádankovým svitkem.',
  },
  exp_clue_ten_caskets: {
    name: 'Lovec pokladů',
    desc: 'Otevři 10 Truhel s pokladem vykopaných na konci pátrání s Hádankovými svitky.',
    title: 'Lovec pokladů',
  },
  exp_harbor_to_harbor: {
    name: 'Z přístavu do přístavu',
    desc: 'Popluj oběma přívozy tam a zpět: z Eastbrooku do Moonrestu a z Wickharboru do Wyrmwatche.',
  },
  cmb_coinsack_caught: {
    name: 'Přistižen při činu',
    desc: 'Chyť Hbitce s měšcem v Pohřbeném pokladu dřív, než uteče se zlatem.',
  },
  exp_wisp_maze_hard: {
    name: 'Jasnejsi nez stiny',
    desc: 'Ziskej zpet ukradene mesce s mincemi a unikni z bludiste Evergarden na obtiznost Hard.',
  },
  prog_titan: {
    name: 'Titán',
    desc: 'Získej za život celkem 10 000 000 zkušeností.',
    title: 'Titán',
  },
  pvp_flag_1h: {
    name: 'Smělý',
    desc: 'Nech světové PvP zapnuté po 1 hodinu herního času, když jsi naživu v otevřeném světě nebo v PvP zápase. Útočiště, PvE instance, smrt a odhlášení pozastaví postup; vypnutí ho vynuluje. Získané tituly jsou trvalé.',
    title: 'Smělý',
  },
  pvp_flag_3h: {
    name: 'Vzdorovitý',
    desc: 'Nech světové PvP zapnuté po 3 hodiny herního času, když jsi naživu v otevřeném světě nebo v PvP zápase. Útočiště, PvE instance, smrt a odhlášení pozastaví postup; vypnutí ho vynuluje. Získané tituly jsou trvalé.',
    title: 'Vzdorovitý',
  },
  pvp_flag_6h: {
    name: 'Neohrožený',
    desc: 'Nech světové PvP zapnuté po 6 hodin herního času, když jsi naživu v otevřeném světě nebo v PvP zápase. Útočiště, PvE instance, smrt a odhlášení pozastaví postup; vypnutí ho vynuluje. Získané tituly jsou trvalé.',
    title: 'Neohrožený',
  },
  pvp_flag_24h: {
    name: 'Neústupný',
    desc: 'Nech světové PvP zapnuté po 24 hodin herního času, když jsi naživu v otevřeném světě nebo v PvP zápase. Útočiště, PvE instance, smrt a odhlášení pozastaví postup; vypnutí ho vynuluje. Získané tituly jsou trvalé.',
    title: 'Neústupný',
  },
  pvp_flag_168h: {
    name: 'Nezdolný',
    desc: 'Nech světové PvP zapnuté po 7 dní herního času, když jsi naživu v otevřeném světě nebo v PvP zápase. Útočiště, PvE instance, smrt a odhlášení pozastaví postup; vypnutí ho vynuluje. Získané tituly jsou trvalé.',
    title: 'Nezdolný',
  },
  cmb_balgath: {
    name: 'Už žádný předák',
    desc: 'Vrať Pohřbeného předáka zpět do jeho mohyly.',
  },
  cmb_balgath_ten: {
    name: 'Mohyla nic neudrží',
    desc: 'Poraz Pohřbeného předáka desetkrát.',
  },
  cmb_point_taken: {
    name: 'Zásah do černého',
    desc: 'Zhasni lucernu Slaměného předáka na odvodním cvičišti a dej jeho prknům co proto.',
  },
  dgn_olen_buttress: {
    name: 'Udržte zeď',
    desc: 'Poraz Rytířského velitele Olena, aniž by jeho Odrazný štít někdy zasáhl druhého hráče.',
  },
  dgn_ossick_moored: {
    name: 'Bezpečný přístav',
    desc: 'Poraz Žalářníka Ossicka, aniž by někdo byl vtažen do Jámy tonutí.',
  },
  dgn_vael_beacon: {
    name: 'Ve světle majáku',
    desc: 'Poraz Vaela Mlhovazače, aniž bys nechal prasknout jediný Mlžný stín.',
  },
  dgn_turretback: {
    name: 'Výpověď z nájmu',
    desc: 'Poraz Kapitána vraku, aniž by někoho zasáhla Přízračná boční salva.',
  },
  dgn_selthe_pitch: {
    name: 'Každý hlas ladí',
    desc: 'Poraz Matku sboru Selthe tak, aby každý Sbor sdíleli alespoň dva hráči a žádný Sólový zpěv nezasáhl nikoho dalšího.',
  },
  dgn_colossus_mirror: {
    name: 'Rozbij sklo',
    desc: 'Poraz Kolosa přílivového skla a rozbij každý Odraz do 15 sekund od jeho vzniku.',
  },
  dgn_ysolei_high_and_dry: {
    name: 'V suchu',
    desc: 'Poraz Ysolei, avatar utopeného měsíce, aniž by někoho zasáhl její Přílivový náraz.',
  },
  dgn_mere_hydra: {
    name: 'Všechny hlavy dolů',
    desc: 'Zabij všechny tři hlavy Jezerní hydry v rozmezí 10 sekund od sebe.',
  },
  dgn_crypt_knellwyrm: {
    name: 'Ani vlásek se nespálil',
    desc: 'Poraz Draka umíráčku, aniž by někoho spálil jeho Přelet s pohřebním ohněm.',
  },
  dgn_turnkey_cage: {
    name: 'Žádná klec nás neudrží',
    desc: 'Poraz Žalářního klíčníka, aniž by někdo byl rozdrcen v Železné kleci.',
  },
  dgn_beastmaster_apart: {
    name: 'Drženi od sebe',
    desc: 'Poraz Tesákopána, krotitele zvěře, a jeho Velkého jaguára tak, aby Pouto smečky bylo aktivní celkem méně než 10 sekund.',
  },
  dgn_gorgebloom_clean: {
    name: 'Hubení plevele',
    desc: 'Poraz Hltokvět, aniž by vyrostl jediný Trnitý výhonek.',
  },
  dgn_zulgar_uncaught: {
    name: 'Nikdy nechyceni',
    desc: 'Poraz Zulgara, hlas Kotliny, aniž by někdo byl Rozdrásaný.',
  },
  dgn_great_saurian: {
    name: 'Svržený titán',
    desc: 'Poraz Velkého ještěra a jeho Zaklínače z plošiny v rozmezí 20 sekund od sebe.',
  },
  dgn_korgath_all_chains: {
    name: 'Laskavější konec',
    desc: 'Poraz Korgatha Spoutaného se všemi čtyřmi řetězy přetrženými.',
  },
  dgn_korgath_still_bound: {
    name: 'Zámek drží',
    desc: 'Poraz Korgatha Spoutaného na hrdinskou obtížnost tak, aby alespoň dva jeho řetězy nebyly nikdy přetrženy.',
  },
  dgn_velkhar_cold: {
    name: 'Chladná útěcha',
    desc: 'Poraz Velkého nekromanta Velkhara, aniž by jediný Oživený kostlivec povstal podruhé.',
  },
  dgn_korzul_thin_ice: {
    name: 'Tenký led',
    desc: 'Poraz Korzula Hrobového draka s alespoň dvanácti z devatenácti jezerních desek nerozbitými.',
  },
  dgn_sledge_tusker: {
    name: 'Chladný náklad',
    desc: 'Poraz Sáňového kelnatce, aniž by někoho zasáhlo jeho Pošlapání.',
  },
  dgn_drowned_temple_cantor: {
    name: 'Poslední sloka',
    desc: 'Poraz Ysolei, avatar utopeného měsíce, s Posledním kantorem Bledého sboru po boku.',
    title: 'Svědek sboru',
  },
  dgn_marrow_tidy: {
    name: 'Upravený hřbitov',
    desc: 'Poraz Kostelníka Marrowa tak, aby každý Otevřený hrob ležel na okraji Zvonového nádvoří.',
  },
  dgn_lady_nobody_hanging: {
    name: 'Nikdo nezůstane viset',
    desc: 'Poraz Paní kostního chladu, aniž by kdy někoho upustila ze svého Ledového objetí.',
  },
  dgn_ilvane_hush: {
    name: 'Teď už ticho',
    desc: 'Poraz Kantorku Ilvane, aniž by její Žalozpěv prázdnoty někoho zasáhl.',
  },
  dgn_morthen_candlelight: {
    name: 'Každá svíčka hoří',
    desc: 'Poraz Morthena Hrobovolajícího po opětovném zapálení všech čtyř Vzpomínkových svíček do 20 sekund od vzniku jeho Ochrany neklidných.',
  },
  dgn_guild_first_contract: {
    name: 'Podepsaná listina',
    desc: 'Dokonči jednu z týdenních zakázek na kobky Síně luceren.',
  },
  dgn_guild_ten_contracts: {
    name: 'Pravidelný návštěvník nástěnky',
    desc: 'Dokonči 10 týdenních zakázek na kobky Síně luceren.',
  },
  dgn_guild_fifty_contracts: {
    name: 'Veterán zakázek',
    desc: 'Dokonči 50 týdenních zakázek na kobky Síně luceren.',
  },
  feat_guild_writ_runner: {
    name: 'Posel listin',
    desc: 'Zakoupeno od Garricka Holta, zásobovače Síně luceren, za 6 Lucernových pečetí.',
    title: 'Posel listin',
  },
  feat_guild_hallsworn: {
    name: 'Přísežný síně',
    desc: 'Zakoupeno od Garricka Holta, zásobovače Síně luceren, za 14 Lucernových pečetí.',
    title: 'Přísežný síně',
  },
  feat_guild_of_lantern_hall: {
    name: 'Ze Síně luceren',
    desc: 'Zakoupeno od Garricka Holta, zásobovače Síně luceren, za 24 Lucernových pečetí.',
    title: 'ze Síně luceren',
  },
  feat_gourdlight_guise: {
    name: 'Dýňové přestrojení',
    desc: 'Vlastni Vyřezanou dýňovou hlavu získanou ze Starého Slamoškleba na jeho poli za Kančí loukou během Svátku dýňových světel.',
  },
  feat_old_thatchgrin: {
    name: 'Strniště a popel',
    desc: 'Pomoz porazit Starého Slamoškleba na jeho dýňovém políčku za Kančí loukou během Svátku dýňových světel.',
  },
  feat_title_gourdlit: {
    name: 'Dýňovým světlem ozářený',
    desc: 'Přečti Listinu dýňového světla, vyměněnou u Hester Dýňoknotové za dýňové sladkosti během Svátku dýňových světel.',
    title: 'Dýňovým světlem ozářený',
  },
  feat_title_trickster: {
    name: 'Šprýmař',
    desc: 'Přečti Listinu šprýmaře, vyměněnou u Hester Dýňoknotové za dýňové sladkosti během Svátku dýňových světel.',
    title: 'Šprýmař',
  },
  feat_title_hollow_grinned: {
    name: 'Dutý úšklebek',
    desc: 'Přečti Listinu dutého úšklebku, vyměněnou u Hester Dýňoknotové za dýňové sladkosti během Svátku dýňových světel.',
    title: 'S dutým úšklebkem',
  },
  feat_pumpkin_hunter: {
    name: 'Lovec dýní',
    desc: 'Najdi všechny strašidelné dýně ukryté po světě během Svátku dýňových světel.',
    title: 'Dutý',
  },
  feat_gourdlight_doorsteps: {
    name: 'Každý práh',
    desc: 'Koleduj u všech obyvatel, kteří během Svátku dýňových světel otevřou na zaklepání v Eastbrooku, Fenbridge a Highwatchi.',
  },
  feat_gourdlight_errands: {
    name: 'Hester k službám',
    desc: 'Splň alespoň jednou každou z obměňovaných pochůzek Hester Dýňoknotové během Svátku dýňových světel.',
  },
  feat_gourdlight_frights: {
    name: 'Tři vyděšená města',
    desc: 'Při Hesteřině pochůzce Baf! vystraš jednoho obyvatele v Eastbrooku, jednoho ve Fenbridge a jednoho v Highwatchi.',
  },
  feat_gourdlight_eve_complete: {
    name: 'Dýňová světla od začátku do konce',
    desc: 'Zvládni celý Svátek dýňových světel: poraz Starého Slamoškleba, najdi všechny strašidelné dýně, splň každou Hesteřinu pochůzku, zaklepej na všechny dveře a vystraš jednoho obyvatele v každém ze tří měst.',
    title: 'Dýním přísežný',
  },
  dgn_helper_helper: {
    name: 'Pomocník',
    desc: 'Pomoz skupině 10krát porazit posledního bosse raidu nebo hrdinského dungeonu, zatímco už máš na ten běh uzamčení kořisti.',
    title: 'Pomocník',
  },
  dgn_helper_assistant: {
    name: 'Asistent',
    desc: 'Pomoz skupině 25krát porazit posledního bosse raidu nebo hrdinského dungeonu, zatímco už máš na ten běh uzamčení kořisti.',
    title: 'Asistent',
  },
  dgn_helper_oathkeeper: {
    name: 'Strážce přísahy',
    desc: 'Pomoz skupině 50krát porazit posledního bosse raidu nebo hrdinského dungeonu, zatímco už máš na ten běh uzamčení kořisti.',
    title: 'Strážce přísahy',
  },
  dgn_helper_lightbearer: {
    name: 'Světlonoš',
    desc: 'Pomoz skupině 100krát porazit posledního bosse raidu nebo hrdinského dungeonu, zatímco už máš na ten běh uzamčení kořisti.',
    title: 'Světlonoš',
  },
  dgn_helper_selfless: {
    name: 'Nezištný',
    desc: 'Pomoz skupině 250krát porazit posledního bosse raidu nebo hrdinského dungeonu, zatímco už máš na ten běh uzamčení kořisti.',
    title: 'Nezištný',
  },
  dgn_riftforged: {
    name: 'Trhlinou kovaný',
    desc: 'Vykovej svůj první Trhlinou kovaný prsten.',
  },
  dgn_bound_to_the_beyond: {
    name: 'Spjatý s onou stranou',
    desc: 'Vylepši svůj Trhlinou kovaný prsten na legendární Prsten transcendence.',
  },
  dgn_flawless_resonance: {
    name: 'Bezchybná rezonance',
    desc: 'Zaplň všechny čtyři objímky Prstenu transcendence drahokamy stupně SS nebo vyššího.',
  },
  dgn_transcendence: {
    name: 'Úplná transcendence',
    desc: 'Zaplň všechny čtyři objímky Prstenu transcendence drahokamy stupně SSS.',
  },
  dgn_master_of_the_rift: {
    name: 'Mistr trhliny',
    desc: 'Získej skutky Trhlinou kovaný, Spjatý s onou stranou, Bezchybná rezonance a Úplná transcendence.',
    title: 'Mistr trhliny',
  },
};
