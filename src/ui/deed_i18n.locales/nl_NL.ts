// Deed name / desc / title locale table for nl_NL (data-as-code, size-exempt).
// One per-base-locale chunk behind DEED_LOCALE_LOADERS in deed_i18n.ts, so a
// visitor downloads only their own locale's deed strings. Split verbatim from
// the former deed_i18n.newlocales.ts single chunk; values carry no em or en
// dashes (repo copy rule). English (en / en_CA) resolves to the authored
// source before this table is consulted.
import type { DeedLocaleTable } from '../deed_i18n';

export const table: DeedLocaleTable = {
  prog_ready_for_an_adventure: {
    name: 'Klaar voor een Avontuur',
    desc: 'Studeer af van de Beproevingskust: voltooi elke les op het eiland, en luid dan de veerklok naar huis, naar Oostbeek.',
  },
  exp_dawnhold_castle: {
    name: 'Een Open Deur in de Tuin',
    desc: 'Breng een bezoek aan Kasteel Dawnhold en dwaal door zijn zonnige tuinzalen.',
  },
  exp_the_last_keep: {
    name: 'De Stille Zalen',
    desc: 'Stap door de deuren van De Laatste Burcht en loop door haar stille zalen.',
  },
  pvp_bg_first_capture: {
    name: 'Vaandel in de Hand',
    desc: 'Verover een vlag in Doornholte-Velden.',
  },
  pvp_bg_first_win: {
    name: 'De Holte Houdt Stand',
    desc: 'Win een Doornholte-Velden-slagveldwedstrijd.',
  },
  pvp_bg_wins_25: {
    name: 'Wachter van de Holte',
    desc: 'Win 25 Doornholte-Velden-slagveldwedstrijden.',
    title: 'Vlaggendrager',
  },
  pvp_bg_captures_100: {
    name: 'Honderd Vaandels',
    desc: 'Verover in je carrière 100 vlaggen in Doornholte-Velden.',
  },
  dgn_rift: {
    name: 'Riftloper',
    desc: 'Ontruim een Rift door de baas van de verdieping te verslaan.',
  },
  dgn_rift_s_rank: {
    name: 'Rift-Soeverein',
    desc: 'Ontruim een S-rangs Rift, de zwaarste rang die een Riftportaal kan voortbrengen.',
  },
  pvp_honor_sergeant: {
    name: 'Liniebreker',
    desc: 'Verdien 10.000 eer in je levensloop. Ze uitgeven kost je nooit de rang.',
    title: 'Liniebreker',
  },
  pvp_honor_knight_lieutenant: {
    name: 'Veldplunderaar',
    desc: 'Verdien 40.000 eer in je levensloop, een heus seizoen oorlog achter de rug.',
    title: 'Veldplunderaar',
  },
  pvp_honor_field_marshal: {
    name: 'Oorlogsgekroond',
    desc: 'Verdien 150.000 eer in je levensloop. Zeldzaam op elk rijk, en dat hoort ook zo.',
    title: 'Oorlogsgekroond',
  },
  chr_drakemaw_broodlord: {
    name: 'Broedselbreker',
    desc: 'Versla een Drakenmuil-Broedheer te midden van zijn eieren, door het gebrul, de maaislag en het vuur heen.',
  },
  chr_maw_matriarch: {
    name: 'De Hemel Valt Stil',
    desc: 'Versla Cindraleth de Muilmatriarch in haar kraternest boven de Drakenmuil.',
  },
  chr_frostveil_gatherer: {
    name: 'Oogst op de terrassen',
    desc: 'Oogst een ertsader, een houtopstand en een kruidenbed in Frostveil.',
  },
  chr_frostveil_first_cast: {
    name: 'Eerste ijs op het tarn',
    desc: 'Vang een vis in de wateren van Frostveil.',
  },
  chr_amberfall_gatherer: {
    name: 'De oogst van Amberfall',
    desc: 'Oogst een ertsader, een houtopstand en een kruidenbed in Amberfall.',
  },
  chr_amberfall_first_cast: {
    name: 'Een vangst uit het grote moeras',
    desc: 'Vang een vis in de wateren van Amberfall.',
  },
  chr_nightbloom_gatherer: {
    name: 'De dromende oogst',
    desc: 'Oogst een ertsader, een houtopstand en een kruidenbed in Nightbloom.',
  },
  chr_nightbloom_first_cast: {
    desc: 'Vang een vis in de wateren van Nightbloom.',

    name: 'Een rimpeling in de Maanbron',
  },
  chr_wraithwood_gatherer: {
    name: 'Oogst onder het bladerdak',
    desc: 'Oogst een ertsader, een houtopstand en een kruidenbed in Wraithwood.',
  },
  chr_wraithwood_first_cast: {
    name: 'Een worp in de spiegelbaai',
    desc: 'Vang een vis in de wateren van Wraithwood.',
  },
  chr_palmreach_gatherer: {
    name: 'Oogst op het palmenstrand',
    desc: 'Oogst een ertsader, een houtopstand en een kruidenbed in Palmreach.',
  },
  chr_palmreach_first_cast: {
    name: 'Werpen in de saffierlagune',
    desc: 'Vang een vis in de wateren van Palmreach.',
  },
  chr_evergarden_gatherer: {
    name: 'De overvloed van het parterre',
    desc: 'Oogst een ertsader, een houtopstand en een kruidenbed in Evergarden.',
  },
  chr_evergarden_first_cast: {
    name: 'Een worp op de bloemblaadjesvijver',
    desc: 'Vang een vis in de wateren van Evergarden.',
  },
  pvp_card_duel_first_win: {
    name: 'Eigen Spelregels',
    desc: 'Win een Kaartduel bij de Kaartmeester.',
  },
  prog_first_steps: {
    name: 'Eerste Stappen',
    desc: 'Bereik level 2 en zet je eerste stap op een lange weg.',
  },
  prog_finding_your_feet: {
    name: 'Je Draai Vinden',
    desc: 'Bereik level 5; de wildernis oogt al een stukje kleiner.',
  },
  prog_double_digits: {
    name: 'Dubbele Cijfers',
    desc: 'Bereik level 10 en ontgrendel je talenten.',
  },
  prog_the_long_middle: { name: 'Het Lange Midden', desc: 'Bereik level 15.' },
  prog_level_cap: {
    name: 'Het Uitzicht vanaf de Top',
    desc: 'Bereik level 20, het hoogste level.',
  },
  prog_well_rested: {
    name: 'Goed Uitgerust',
    desc: 'Nestel je in een herberg tot je uitgeruste ervaring hebt verdiend.',
  },
  prog_talented: { name: 'Een Punt Goed Besteed', desc: 'Besteed je eerste talentpunt.' },
  prog_specialized: {
    name: 'Kleur Bekennen',
    desc: 'Kies een specialisatie en leer haar kenmerkende vaardigheid.',
  },
  prog_deep_roots: {
    name: 'Diepe Wortels',
    desc: 'Besteed een talentpunt aan een talent uit de onderste rij.',
  },
  prog_full_build: {
    name: 'Het Volle Zestal',
    desc: 'Kies binnen één build één optie in alle zes talentrijen.',
  },
  prog_veteran: {
    name: 'Veteraan',
    desc: 'Verdien over je hele levensloop 250.000 ervaring.',
    title: 'Veteraan',
  },
  prog_champion: {
    name: 'Kampioen',
    desc: 'Verdien over je hele levensloop 500.000 ervaring.',
    title: 'Kampioen',
  },
  prog_paragon: {
    name: 'Toonbeeld',
    desc: 'Verdien over je hele levensloop 1.000.000 ervaring.',
    title: 'Toonbeeld',
  },
  prog_mythic: {
    name: 'Mythisch',
    desc: 'Verdien over je hele levensloop 2.500.000 ervaring.',
    title: 'Mythisch',
  },
  prog_eternal: {
    name: 'Eeuwig',
    desc: 'Verdien over je hele levensloop 5.000.000 ervaring.',
    title: 'Eeuwig',
  },
  prog_prestige: {
    name: 'Opnieuw Beginnen',
    desc: 'Bereik het hoogste level, vul de balk nog eens en eis prestigerang 1 op.',
  },
  prog_prestige_5: { name: 'Oude Gewoonten', desc: 'Bereik prestigerang 5.' },
  prog_prestige_10: { name: 'Perpetuum Mobile', desc: 'Bereik prestigerang 10.' },
  prog_first_harvest: { name: 'Vruchten van het Veld', desc: 'Oogst je eerste verzamelplek.' },
  prog_mining_100: { name: 'Erts in het Bloed', desc: 'Bereik 100 vaardigheid in Mijnbouw.' },
  prog_logging_100: { name: 'Kernhouthakker', desc: 'Bereik 100 vaardigheid in Houthakken.' },
  prog_herbalism_100: {
    name: 'Meester van de Weide',
    desc: 'Bereik 100 vaardigheid in Kruidenkunde.',
  },
  prog_master_gatherer: {
    name: 'Meesterverzamelaar',
    desc: 'Bereik vaardigheid 100 in drie verschillende verzamelberoepen.',
  },
  prog_first_craft: { name: 'Handwerk', desc: 'Voltooi je eerste geslaagde ambachtswerk.' },
  prog_craft_specialist: {
    name: 'Vakgeheimen',
    desc: 'Bereik 75 vaardigheid in één ambacht en ontgrendel de bijbehorende specialisatievoordelen.',
  },
  prog_around_the_ring: {
    name: 'De Ring Rond',
    desc: 'Bereik 25 vaardigheid in vijf verschillende ambachten.',
  },
  cmb_first_blood: { name: 'Eerste Bloed', desc: 'Versla je eerste vijand.' },
  cmb_slayer: { name: 'Slachter', desc: 'Versla 1.000 vijanden.' },
  cmb_legion_of_one: { name: 'Eenmanslegioen', desc: 'Versla 10.000 vijanden.' },
  cmb_heavy_hitter: { name: 'Zware Jongen', desc: 'Deel in totaal 500.000 schade uit.' },
  cmb_critical_eye: { name: 'Kritisch Oog', desc: 'Plaats 500 kritieke treffers.' },
  cmb_giantslayer: {
    name: 'Reuzendoder',
    desc: 'Deel de genadeslag uit aan een vijand die minstens vijf levels boven je staat.',
  },
  cmb_first_fall: {
    name: 'Klop Het Stof Eraf',
    desc: 'Sterf voor het eerst; het overkomt de besten onder ons.',
  },
  dgn_hollow_crypt: {
    name: 'Cryptebreker',
    desc: 'Versla Morthen de Grafroeper in de Holle Crypte.',
  },
  dgn_sunken_bastion: {
    name: 'De Fogbinder Ontbonden',
    desc: 'Versla Vael de Fogbinder in het Verzonken Bastion.',
  },
  dgn_drowned_temple: {
    name: 'De Maan Verdrinken',
    desc: 'Versla Ysolei, Avatar van de Verdronken Maan, in de Verdronken Tempel.',
  },
  dgn_gravewyrm_sanctum: {
    name: 'De Wurm Beneden',
    desc: 'Versla Korzul de Grafwurm in het Grafwurm-Heiligdom.',
  },
  dgn_hollow_crypt_heroic: {
    name: 'Heroïsch: De Holle Crypte',
    desc: 'Versla Morthen de Grafroeper in de Holle Crypte op Heroïsche moeilijkheidsgraad.',
  },
  dgn_sunken_bastion_heroic: {
    name: 'Heroïsch: Het Verzonken Bastion',
    desc: 'Versla Vael de Fogbinder in het Verzonken Bastion op Heroïsche moeilijkheidsgraad.',
  },
  dgn_drowned_temple_heroic: {
    name: 'Heroïsch: De Verdronken Tempel',
    desc: 'Versla Ysolei, Avatar van de Verdronken Maan, in de Verdronken Tempel op Heroïsche moeilijkheidsgraad.',
  },
  dgn_gravewyrm_sanctum_heroic: {
    name: 'Heroïsch: Grafwurm-Heiligdom',
    desc: 'Versla Korzul de Grafwurm in het Grafwurm-Heiligdom op Heroïsche moeilijkheidsgraad.',
  },
  dgn_nythraxis: {
    name: 'Geen Gesel Meer',
    desc: 'Versla Nythraxis, Gesel van Doorntop, achter de verzegelde koninklijke deur.',
  },
  dgn_nythraxis_heroic: {
    name: 'Heroïsch: Geen Gesel Meer',
    desc: 'Versla Nythraxis, Gesel van Doorntop, op Heroïsche moeilijkheidsgraad.',
  },
  dgn_thornpeak_rounds: {
    name: 'De Ronde Doen',
    desc: 'Zuiver de Holle Crypte, het Verzonken Bastion, de Verdronken Tempel en het Grafwurm-Heiligdom.',
  },
  dgn_deepward: {
    name: 'Diepwacht',
    desc: 'Bedwing elke kerker, de raid en beide delves op Heroïsche moeilijkheidsgraad.',
  },
  dgn_mark_circuit: {
    name: 'Het Volledige Circuit',
    desc: 'Verdien op één dag Heroïsche Merken uit alle vier de Heroïsche kerkers.',
  },
  dgn_boss_clears_50: { name: 'Vijftig Deuren Verder', desc: 'Versla 50 eindbazen van kerkers.' },
  dgn_morthen_flawless: {
    name: 'Geen Botje Gebroken',
    desc: 'Versla Morthen de Grafroeper op Heroïsche moeilijkheidsgraad zonder dat een groepslid sterft.',
  },
  dgn_morthen_trio: {
    name: 'Drie Tegen het Graf',
    desc: 'Versla Morthen de Grafroeper met drie of minder spelers.',
  },
  dgn_olen_arc: {
    name: 'De Maaier Ontweken',
    desc: 'Versla Ridder-Commandant Olen zonder dat zijn Maaiboog iemand anders raakt dan zijn huidige doelwit.',
  },
  dgn_vael_thralls: {
    name: 'Niemands Lijfeigene',
    desc: 'Versla Vael de Fogbinder terwijl elke Verdronken Lijfeigene die hij oproept al geveld is.',
  },
  dgn_ysolei_moonspawn: {
    name: 'Tot de Laatste Maanspruit',
    desc: 'Versla Ysolei terwijl elke Maanspruit die zij oproept al geveld is.',
  },
  dgn_ysolei_flawless: {
    name: 'Droge Ogen',
    desc: 'Versla Ysolei, Avatar van de Verdronken Maan, op Heroïsche moeilijkheidsgraad zonder dat een groepslid sterft.',
  },
  dgn_velkhar_bonewalkers: {
    name: 'Blijf Begraven',
    desc: 'Versla Groot-Necromantiër Velkhar terwijl elke Verrezen Botloper vernietigd is voordat Velkhar zelf valt.',
  },
  dgn_korzul_flawless: {
    name: 'Wurmveller',
    desc: 'Versla Korzul de Grafwurm op Heroïsche moeilijkheidsgraad zonder dat een groepslid sterft.',
    title: 'Wurmveller',
  },
  dgn_sanctum_speed: {
    desc: 'Versla Korzul de Grafwurm binnen 15 minuten nadat je groep het Grafwurm-Heiligdom heeft opgeëist.',

    name: 'Heiligdomsloop',
  },
  dgn_nythraxis_gravebreaker: {
    name: 'Kniel voor Geen Koning',
    desc: 'Versla Nythraxis zonder dat Grafbreker ooit iemand anders raakt dan zijn huidige doelwit.',
  },
  dgn_nythraxis_wardens: {
    name: 'Hoeders van de Wachtstenen',
    desc: 'Versla Nythraxis waarbij elke Doodloze Woede wordt gebroken voordat die losbarst.',
  },
  dgn_nythraxis_deathless: {
    name: 'Niemand Doodlozer',
    desc: 'Versla Nythraxis, Gesel van Doorntop, op Heroïsche moeilijkheidsgraad zonder dat één raider sterft.',
    title: 'de Doodloze',
  },
  cmb_thunzharr: {
    name: 'De Berg Viel',
    desc: 'Vel Thunzharr, de Ontwakende Piek, bij Stormrots.',
  },
  cmb_thunzharr_unbroken: {
    name: 'Piekbreker',
    desc: 'Vel Thunzharr, de Ontwakende Piek, zonder te sterven, van jouw eerste slag tot zijn laatste adem.',
    title: 'Piekbreker',
  },
  cmb_thunzharr_ten: {
    name: 'Bergen als Gewoonte',
    desc: 'Vel Thunzharr, de Ontwakende Piek, tien keer.',
  },
  dlv_reliquary: { name: 'Schrijnloper', desc: 'Zuiver het Ingestorte Reliekschrijn.' },
  dlv_reliquary_heroic: {
    name: 'Heroïsch: Het Ingestorte Reliekschrijn',
    desc: 'Zuiver het Ingestorte Reliekschrijn op het Heroïsche niveau.',
  },
  dlv_litany: { name: 'Stil de Litanie', desc: 'Zuiver de Verdronken Litanie.' },
  dlv_litany_heroic: {
    name: 'Heroïsch: De Verdronken Litanie',
    desc: 'Zuiver de Verdronken Litanie op het Heroïsche niveau.',
  },
  dlv_lore_journal: {
    name: 'Kanttekeningen',
    desc: 'Ontgrendel alle vijf de aantekeningen in het delve-dagboek.',
  },
  dlv_companion_max: {
    name: 'Een Vriendin in de Diepte',
    desc: 'Breng een delve-metgezel naar haar hoogste rang.',
  },
  dlv_companions_both: {
    name: 'Beide Lantaarns Ontstoken',
    desc: 'Breng beide delve-metgezellen, Acoliet Tessa en Edda Reedhand, naar hun hoogste rang.',
  },
  dlv_clears_50: { name: 'Vijftig Vadem', desc: 'Voltooi 50 delve-tochten.' },
  dlv_solo_heroic: {
    name: 'Twee is al een Menigte',
    desc: 'Zuiver een delve op het Heroïsche niveau zonder enige andere speler, alleen jij en je metgezel.',
  },
  dlv_tumbler_premium: {
    name: 'Het Pad van de Tuimelaar, Volleerd',
    desc: 'Open een beschermde reliekschrijnkist op de hoogste inzet, foutloos bij je enige poging.',
  },
  dlv_rite_flawless: {
    name: 'Zonder Haperen',
    desc: 'Voltooi de Rite van het Verdronken Reliekschrijn zonder een enkele fout.',
  },
  dlv_varric_ringers: {
    name: 'De Klokken Verstommen',
    desc: 'Versla Diaken Vandric terwijl elke Doodsklokluider die hij doet verrijzen al gedood is.',
  },
  dlv_nhalia_bells: {
    name: 'Klokkenstiller',
    desc: 'Versla Zuster Nhalia, de Verdronken Lofzang, zonder dat een groepslid door een Luidende Klok wordt geraakt.',
    title: 'Klokkenstiller',
  },
  chr_vale_chapter_i: {
    name: 'Dalkroniek, Hoofdstuk I',
    desc: 'Voltooi het eerste hoofdstuk van Sauls kroniek: de eerste boodschappen van Oostbeek, de ligging van het Dal en een eerste proeve van zijn ambachten.',
  },
  chr_vale_chapter_ii: {
    name: 'Dalkroniek, Hoofdstuk II',
  },
  chr_vale_chapter_iii: {
    name: 'Kroniek van het Dal',
    desc: 'Breng het hele verhaal van het Dal tot een einde: de Grafroeper ontmaskerd, de Holle Crypte gezuiverd en elke naamdragende verschrikking van het Dal geveld.',
    title: 'van het Dal',
  },
  chr_vale_gatherer: {
    name: 'Leven van het Land',
    desc: 'Oogst een ertsader, een houtopstand en een kruidenveldje in Oostbeekdal.',
  },
  chr_vale_first_cast: {
    name: 'Er Zit Iets in het Spiegelmeer',
    desc: 'Vang een vis in de wateren van Oostbeekdal.',
  },
  chr_vale_packbreaker: { name: 'Roedelbreker', desc: 'Dood 3 Boswolven binnen 10 seconden.' },
  chr_vale_cup_debut: {
    name: 'Kanshebber op de Koperen Emmer',
  },
  chr_vale_rares: {
    name: 'Verschrikkingen van het Dal',
    desc: 'Dood de vijf naamdragende verschrikkingen van Oostbeekdal: Oude Grijskaak, Mogger, Grix de Tunnelkoning, Kapitein Verlan en Schimbinder Maldrec.',
  },
  chr_marsh_chapter_i: {
    name: 'Moeraskroniek, Hoofdstuk I',
    desc: 'Voltooi het eerste hoofdstuk van Osric Fenns kroniek: geef gehoor aan de mobilisatie van Veenbrug, stel de dijkweg veilig en leer de vorm van het veen kennen.',
  },
  chr_marsh_chapter_ii: {
    name: 'Moeraskroniek, Hoofdstuk II',
    desc: 'Voltooi het tweede hoofdstuk van Osric Fenns kroniek: de weduwen uitgerookt, de verdronkenen te ruste gelegd, de Kabeljauwvader aan land gehaald en de Litanie getrotseerd.',
  },
  chr_marsh_chapter_iii: {
    name: 'Kroniek van het Slijkveen',
    desc: 'Breng het hele verhaal van het veen tot een einde: het sektekamp gebroken, de Fogbinder tot zwijgen gebracht in het Verzonken Bastion en elke naamdragende verschrikking van de nevel geveld.',
    title: 'van het Slijkveen',
  },
  chr_marsh_gatherer: {
    name: 'Foerageren bij Veenbrug',
    desc: 'Oogst een ertsader, een houtopstand en een kruidenveldje in Slijkveenmoeras.',
  },
  chr_marsh_unburst: {
    name: 'Blijf Niet in de Sporen Staan',
    desc: 'Dood 8 Moerasbulten zonder in hun uitbarsting van Bijtende Sporen terecht te komen.',
  },
  chr_marsh_hush_the_mending: {
    name: 'Smoor de Heling',
    desc: 'Dood in het Grafroeper-Kampement een Grafroeper-Heler voordat ook maar een van de sektelingen die hij verzorgt sterft.',
  },
  chr_marsh_rares: {
    name: 'Namen in de Nevel',
    desc: 'Dood de drie naamdragende verschrikkingen van Slijkveenmoeras: Slijkkaak de Vraatzuchtige, Sloomtooth de Verdronkene en Zuster Nhalia.',
  },
  chr_peaks_chapter_i: {
    name: 'Hoogtenkroniek, Hoofdstuk I',
    desc: 'Voltooi het eerste hoofdstuk van Zenzies kroniek: veeg de bergkamweg schoon, ruim de holen leeg en leer elk pad kennen dat Hoogwacht bewaakt.',
  },
  chr_peaks_chapter_ii: {
    name: 'Hoogtenkroniek, Hoofdstuk II',
    desc: 'Voltooi het tweede hoofdstuk van Zenzies kroniek: breek Drogmars oorlogskamp, doorgrond de ontwakende storm en sta waar de Glinstermeer gloeit.',
  },
  chr_peaks_chapter_iii: {
    name: 'Kroniek van Doorntop',
    desc: 'Zie het hele verhaal van de berg tot het einde: de Broedswornus gebroken, het Heiligdom tot zwijgen gebracht, de Ontwakende Piek geveld en elke genoemde verschrikking van de bergkammen neergehaald.',
    title: 'van Doorntop',
  },
  chr_peaks_sparring: {
    name: 'Muuroefeningen',
    desc: 'Breng in totaal 1.000 schade toe aan een oefenpop.',
  },
  chr_peaks_glimmer_cast: {
    name: 'Koud Water, Kouder Licht',
    desc: 'Vang een vis in de Glinstermeer.',
  },
  chr_peaks_moongate: {
    name: 'Door de Koude Poort',
    desc: 'Stap door de maanpoort aan de oever van de Glinstermeer.',
  },
  chr_peaks_waking_witness: {
    name: 'De Berg Die Loopt',
    desc: 'Aanschouw Thunzharr, de Ontwakende Piek terwijl hij over de berg schrijdt.',
  },
  chr_peaks_rares: {
    name: 'Namen in de Rots Gekerfd',
    desc: 'Dood de vier naamdragende verschrikkingen van Doorntop-Hoogten: de IJzerader-Voorman, Brutok Schedelverbrijzelaar, Voskar de Sintelvleugel en Mergheer Varkas.',
  },
  col_discovery_25: {
    name: 'Hamsteraar',
    desc: 'Ontdek 25 verschillende voorwerpen (een voorwerp telt de eerste keer dat het ooit in je bezit komt).',
  },
  col_discovery_75: { name: 'Ekster', desc: 'Ontdek 75 verschillende voorwerpen.' },
  col_discovery_150: {
    name: 'Rariteitenkabinet',
    desc: 'Ontdek 150 verschillende voorwerpen.',
    title: 'de Curator',
  },
  col_discovery_250: { name: 'De Grote Catalogus', desc: 'Ontdek 250 verschillende voorwerpen.' },
  col_first_rare: {
    name: 'Iets Blauws',
    desc: 'Bemachtig je eerste voorwerp van zeldzame kwaliteit.',
  },
  col_first_epic: {
    name: 'In het Purper Geboren',
    desc: 'Bemachtig je eerste voorwerp van epische kwaliteit.',
  },
  col_first_legendary: {
    name: 'Oranje Boven',
    desc: 'Bemachtig je eerste voorwerp van legendarische kwaliteit.',
  },
  col_set_vale_arcanist: {
    name: 'Regalia van de Dal-Arcanist',
    desc: 'Ontdek elk onderdeel van de Regalia van de Dal-Arcanist.',
  },
  col_set_boundstone_vanguard: {
    name: 'Bandsteen-Voorhoede',
    desc: 'Ontdek elk onderdeel van de Bandsteen-Voorhoede.',
  },
  col_set_greyjaw_stalker: {
    name: 'Uitrusting van de Grijskaak-Sluiper',
    desc: 'Ontdek elk onderdeel van de Uitrusting van de Grijskaak-Sluiper.',
  },
  col_set_deathlord: {
    name: 'Barrowlord-Strijduitrusting',
    desc: 'Ontdek elk onderdeel van de Barrowlord-Strijduitrusting.',
  },
  col_set_wyrmshadow: {
    name: 'Nightfang-Gewaden',
    desc: 'Ontdek elk onderdeel van de Nightfang-Gewaden.',
  },
  col_set_necromancers: {
    name: 'Mournweave-Dracht',
    desc: 'Ontdek elk onderdeel van de Mournweave-Dracht.',
  },
  col_set_crownforged: {
    name: 'Beengetemperde Regalia',
    desc: 'Ontdek elk onderdeel van de Bonewrought-Regalia.',
  },
  col_set_nighttalon: {
    name: 'Direfang-Vacht',
    desc: 'Ontdek elk onderdeel van de Direfang-Vacht.',
  },
  col_set_soulflame: {
    name: 'Schimvuur-Regalia',
    desc: 'Ontdek elk onderdeel van de Wraithfire-Regalia.',
  },
  col_set_stormcallers: {
    name: 'Galecall-Gewaden',
    desc: 'Ontdek elk onderdeel van de Galecall-Gewaden.',
  },
  col_seven_regalia: {
    name: 'De Zevenvoudige Garderobe',
    desc: 'Ontdek elk onderdeel van alle zeven epische uitrustingsfamilies.',
    title: 'de Luisterrijke',
  },
  col_true_colors: {
    name: 'Ware Kleuren',
    desc: 'Betreed het veld in een ander uiterlijk dan de standaard van je klasse.',
  },
  col_all_slots: {
    name: 'Tot in de Elf Puntjes',
    desc: 'Draag tegelijkertijd een voorwerp in alle elf uitrustingsvakken.',
  },
  col_quartermaster_buyout: {
    name: 'Vaste Klant',
    desc: 'Ontdek alle tien de uitrustingsstukken uit de voorraad van de Heroïsche Kwartiermeester.',
  },
  col_glimmerfin: {
    name: 'Een Glansje Hoop',
    desc: 'Vang een Zonglinstering-Koi.',
  },
  col_full_creel: {
    name: 'Volle Viskorf',
    desc: 'Ontdek alle zes de gewone vangsten uit de wateren van het Dal, het Moeras en de Hoogten.',
  },
  col_junk_drawer: {
    name: 'De Rommellade',
    desc: 'Ontdek 10 verschillende voorwerpen van armzalige kwaliteit.',
  },
  pvp_arena_first_match: {
    name: 'Zand in je Laarzen',
    desc: 'Vecht een geklasseerde wedstrijd uit in het Asgrauwe Colosseum, in een van beide divisies.',
  },
  pvp_arena_first_win: {
    name: 'De Menigte Brult',
    desc: 'Win een geklasseerde arenawedstrijd in een van beide divisies.',
  },
  pvp_arena_1v1_1600: {
    name: 'Kanshebber van het Colosseum',
    desc: 'Bereik een rating van 1600 in de 1v1-arenadivisie.',
  },
  pvp_arena_1v1_1750: {
    name: 'Rivaal van het Colosseum',
    desc: 'Bereik een rating van 1750 in de 1v1-arenadivisie.',
  },
  pvp_arena_1v1_1900: {
    name: 'Gladiator',
    desc: 'Bereik een rating van 1900 in de 1v1-arenadivisie.',
    title: 'Gladiator',
  },
  pvp_arena_2v2_1600: {
    name: 'Twee Man Sterk',
    desc: 'Bereik een rating van 1600 in de 2v2-arenadivisie.',
  },
  pvp_arena_2v2_1750: {
    name: 'Geducht Duo',
    desc: 'Bereik een rating van 1750 in de 2v2-arenadivisie.',
  },
  pvp_arena_2v2_1900: {
    name: 'Perfect Samenspel',
    desc: 'Bereik een rating van 1900 in de 2v2-arenadivisie.',
  },
  pvp_duel_first_win: { name: 'Dat Lossen We Buiten Op', desc: 'Win een duel.' },
  pvp_duel_grace: {
    name: 'Een Les in Nederigheid',
    desc: 'Verlies een duel met je waardigheid grotendeels intact.',
  },
  pvp_vcup_first_match: {
    name: 'Het Veld Op',
  },
  pvp_vcup_first_win: {
    name: 'Het Eerste Zilverwerk',
  },
  pvp_vcup_wins_10: {
    name: 'Doorgewinterde Zwijnenballer',
  },
  pvp_vcup_wins_25: {
    name: 'Zwijnenbal-Legende',
    title: 'Zwijnenbal-Legende',
  },
  pvp_vcup_first_goal: {
    name: 'De Ban Gebroken',
  },
  pvp_vcup_hat_trick: {
    name: 'Hattrickheld',
  },
  pvp_vcup_golden_goal: {
    name: 'Gouden Moment',
  },
  pvp_vcup_first_save: {
    name: 'Veilige Handen',
  },
  pvp_vcup_clean_sheet: {
    name: 'De Nul Gehouden',
  },
  pvp_vcup_guild_win: {
    name: 'Voor het Vaandel',
  },
  pvp_fiesta_first_bout: {
    name: 'Ongenode Gast',
  },
  pvp_fiesta_first_win: { name: 'De Gangmaker van de Fiesta' },
  pvp_fiesta_double: {
    name: 'Dubbelslag',
  },
  pvp_fiesta_shutdown: {
    name: 'Spelbreker',
  },
  pvp_fiesta_full_build: {
    name: 'Gekleed voor de Gelegenheid',
  },
  pvp_fiesta_powerups: {
    name: 'Van Alles Eén',
  },
  pvp_fiesta_five_kills: {
    name: 'De Kar Trekken',
  },
  soc_first_party: { name: 'Samen Sterker', desc: 'Vorm een groep met een andere speler.' },
  soc_full_house: {
    name: 'Full House',
    desc: 'Zuiver een kerker met een voltallige groep van vijf.',
  },
  soc_guild_joined: { name: 'Onder Eén Vaandel', desc: 'Word lid van een gilde.' },
  soc_guild_founded: { name: 'De Veerpen van de Stichter', desc: 'Sticht je eigen gilde.' },
  soc_first_trade: { name: 'Een Eerlijke Ruil', desc: 'Voltooi een ruil met een andere speler.' },
  soc_first_sale: {
    name: 'Open voor Zaken',
    desc: 'Strijk de munten van je eerste verkoop op de Wereldmarkt op.',
  },
  soc_steady_custom: {
    name: 'Vaste Klandizie',
    desc: 'Strijk een levenstotaal van 10 goud op uit je verkopen op de Wereldmarkt.',
  },
  soc_market_magnate: {
    name: 'Marktmagnaat',
    desc: 'Strijk een levenstotaal van 100 goud op uit je verkopen op de Wereldmarkt.',
    title: 'Magnaat',
  },
  soc_by_ravens_wing: {
    name: 'Op Ravenwieken',
    desc: 'Verstuur een Ravenpost-brief met munten of een pakket.',
  },
  soc_room_for_more: { name: 'Ruimte voor Meer', desc: 'Koop je eerste bankuitbreiding.' },
  soc_gilded_strongbox: {
    name: 'De Vergulde Geldkist',
    desc: 'Koop elke bankuitbreiding die de thesauriers je willen verkopen.',
  },
  soc_meet_bursar: {
    name: 'Op Fernando Vertrouwen Wij',
    desc: 'Betuig je respect aan Thesaurier Fernando, hoeder van De Vergulde Geldkist in Oostbeek.',
  },
  soc_pocket_money: { name: 'Zakgeld', desc: 'Maak een levenstotaal van 1 goud aan munten buit.' },
  soc_heavy_purse: {
    name: 'Een Zware Buidel',
    desc: 'Maak een levenstotaal van 10 goud aan munten buit.',
  },
  soc_wyrms_hoard: {
    name: 'Een Wurmschat',
    desc: 'Maak een levenstotaal van 100 goud aan munten buit.',
  },
  soc_civic_duty: { name: 'Burgerplicht', desc: 'Wijs je eerste stadsfocuspunt toe.' },
  exp_long_road_north: {
    name: 'De Lange Weg naar het Noorden',
    desc: 'Bezoek alle drie de hoofdnederzettingen: Oostbeek, Veenbrug en Hoogwacht.',
  },
  exp_vale_wayfarer: {
    name: 'Doler van het Dal',
    desc: 'Bezoek alle elf benoemde plekken van het Oostbeekdal.',
  },
  exp_marsh_wayfarer: {
    name: 'Doler van het Moeras',
    desc: 'Bezoek alle acht benoemde plekken van het Slijkveenmoeras.',
  },
  exp_peaks_wayfarer: {
    name: 'Doler van de Hoogten',
    desc: 'Bezoek alle tien benoemde plekken van de Doorntop-Hoogten.',
  },
  exp_world_traveler: {
    name: 'Wereldreiziger',
    desc: 'Behaal de Doler-daad van alle drie de zones.',
    title: 'de Doler',
  },
  exp_something_shiny: {
    name: 'Iets Glinsterends',
    desc: 'Raap een fonkelend voorwerp op van de grond.',
  },
  exp_first_ore: {
    name: 'Hak Ontmoet Steen',
    desc: 'Oogst je eerste ertsader.',
  },
  exp_first_timber: { name: 'Van Onderen!', desc: 'Oogst je eerste houtvindplaats.' },
  exp_first_herb: { name: 'Groene Vingers', desc: 'Oogst je eerste kruidenvindplaats.' },
  feat_era_cap: {
    name: 'Kind van het Eerste Tijdperk',
    desc: 'Bereikte level 20 toen het Eerste Tijdperk nog het huidige was.',
  },
  feat_book_complete: { name: 'Het Hele Boek', desc: 'Behaal elke daad in het Boek der Daden.' },
  feat_brightwood_relic: {
    name: 'Helderwoud Herdacht',
    desc: 'Bewaar een relikwie van het oude Helderwoud: het Doornhuid-Wambuis of de Monarchenkroon.',
  },
  hid_saul_footnote: {
    name: 'Een Voetnoot in de Geschiedenis',
    desc: 'Viel Saul de Kroniekschrijver negen keer zonder ophouden lastig.',
    title: 'de Voetnoot',
  },
  hid_gilded_tour: {
    name: 'De Vergulde Rondgang',
    desc: 'Deed zaken met alle drie de filialen van De Vergulde Geldkist.',
  },
  hid_fall_death: {
    name: 'Zwaartekracht Wint Altijd',
    desc: 'Gestorven aan een lang gesprek met de grond.',
  },
  hid_keepers_toll_twice: {
    name: 'De Hoeder Int Tweemaal',
    desc: 'Gestorven terwijl de Tol van de Hoeder nog op je drukte.',
  },
  hid_roll_hundred: {
    name: 'Zuivere Honderd',
    desc: 'Rolde een perfecte 100 met een gewone /roll.',
  },
  hid_yumi_cheer: {
    name: "Yumi's Grootste Fan",
    desc: 'Juichte midden in een partij voor Yumi, waar ze je kon horen.',
  },
  hid_bountiful_coffer: {
    name: 'De Paarse Koffer',
    desc: 'Kraakte een Weelderige Koffer voordat hij kon vastlopen.',
  },
  hid_companion_save: {
    name: 'Niet Zolang Zij Waakt',
    desc: 'Je delve-metgezel sleepte een gevallen groepsgenoot weer overeind.',
  },
  hid_codfather: {
    name: 'Opgenomen in de Familie',
    desc: 'Sleepte De Kabeljauwvader uit de Diepveen-Ondiepten.',
  },
  prog_crown_below: {
    name: 'De Kroon Beneden',
    desc: 'Volg de kroon van de rusteloze knekelvelden tot aan de tombe van Koning Nythraxis en volbreng Het Einde van de Gesel.',
  },
  prog_mere_at_rest: {
    name: 'Het Meer in Ruste',
    desc: 'Zie de wacht van Getijdenwaker Ondrel Vane door tot het einde: het koor tot zwijgen gebracht, de Bleekkronkel geveld en de Verdronken Maan ter ruste gelegd.',
  },
  prog_callused_hands: {
    name: 'Eeltige Handen',
    desc: 'Voltooi Een Ambacht voor Elke Hand en verdien je eerste eelt in de ambachten van Oostbeek.',
  },
  prog_tools_of_the_trade: {
    name: 'Gereedschap van het Vak',
    desc: 'Voltooi een ambachtswerk bij een ambachtsstation.',
  },
  dgn_nythraxis_crypt: {
    name: 'Wat de Crypte Bewaarde',
    desc: 'Trotseer de Verlaten Crypte en herwin beide sluitsteenhelften en het oude dagboek uit de greep van haar wachters.',
  },
  chr_marsh_first_cast: {
    name: 'Alen in het Riet',
    desc: 'Vang een vis in de wateren van Slijkveenmoeras.',
  },
  prog_guildsworn: {
    name: 'Ambachtsgetrouwe',
    desc: 'Stem je af op een archetypepaar en neem zijn ambachten ernstig ter hand.',
    title: 'Ambachtsgetrouwe',
  },
  prog_masterwright: {
    name: 'Meestersmaker',
    desc: 'Vervaardigt je eerste meesterwerk, een stuk zo fijn dat de hele zone er van hoort.',
    title: 'Meestersmaker',
  },
  prog_fishing_100: {
    name: 'Oude Zout',
    desc: 'Bereik 100 vaardigheid in Vissen.',
  },
  prog_master_angler: {
    name: 'Meesterhengelaar',
    desc: 'Bereik 200 vaardigheid in Vissen, het absolute toppunt van de visserskunst.',
    title: 'Meesterhengelaar',
  },
  prog_engineering_50: {
    name: 'Tandraderen en Veren',
    desc: 'Bereik 50 vaardigheid in Knutselwerk.',
  },
  prog_alchemy_50: {
    name: 'Vreemde Brouwsels',
    desc: 'Bereik 50 vaardigheid in Alchemie.',
  },
  prog_cooking_50: {
    name: 'Ervaren Kok',
    desc: 'Bereik 50 vaardigheid in Koken.',
  },
  prog_leatherworking_50: {
    name: 'Looiers-Handel',
    desc: 'Bereik 50 vaardigheid in Leerbewerken.',
  },
  prog_tailoring_50: {
    name: 'Een Verfijnde Naad',
    desc: 'Bereik 50 vaardigheid in Kleermaken.',
  },
  prog_enchanting_50: {
    name: 'Een Glinstering van het Arcane',
    desc: 'Bereik 50 vaardigheid in Betovering.',
  },
  prog_weaponcrafting_50: {
    name: 'Snijvlak en Warmte',
    desc: 'Bereik 50 vaardigheid in Wapensmeden.',
  },
  prog_armorcrafting_50: {
    name: 'Hamer en Plaat',
    desc: 'Bereik 50 vaardigheid in Harnasmaken.',
  },
  prog_grandmaster_engineering: {
    name: 'Grootmeester-Knutselwerk',
    desc: 'Bereik 125 vaardigheid in Knutselwerk, het absolute toppunt van het ambacht.',
    title: 'Grootmeester-Knutselwerk',
  },
  prog_grandmaster_alchemy: {
    name: 'Grootmeester-Alchemie',
    desc: 'Bereik 125 vaardigheid in Alchemie, het absolute toppunt van het ambacht.',
    title: 'Grootmeester-Alchemie',
  },
  prog_grandmaster_cooking: {
    name: 'Grootmeester-Koken',
    desc: 'Bereik 125 vaardigheid in Koken, het absolute toppunt van het ambacht.',
    title: 'Grootmeester-Koken',
  },
  prog_grandmaster_leatherworking: {
    name: 'Grootmeester-Leerbewerken',
    desc: 'Bereik 125 vaardigheid in Leerbewerken, het absolute toppunt van het ambacht.',
    title: 'Grootmeester-Leerbewerken',
  },
  prog_grandmaster_tailoring: {
    name: 'Grootmeester-Kleermaken',
    desc: 'Bereik 125 vaardigheid in Kleermaken, het absolute toppunt van het ambacht.',
    title: 'Grootmeester-Kleermaken',
  },
  prog_grandmaster_enchanting: {
    name: 'Grootmeester-Betovering',
    desc: 'Bereik 125 vaardigheid in Betovering, het absolute toppunt van het ambacht.',
    title: 'Grootmeester-Betovering',
  },
  prog_grandmaster_weaponcrafting: {
    name: 'Grootmeester-Wapensmeden',
    desc: 'Bereik 125 vaardigheid in Wapensmeden, het absolute toppunt van het ambacht.',
    title: 'Grootmeester-Wapensmeden',
  },
  prog_grandmaster_armorcrafting: {
    name: 'Grootmeester-Harnasmaken',
    desc: 'Bereik 125 vaardigheid in Harnasmaken, het absolute toppunt van het ambacht.',
    title: 'Grootmeester-Harnasmaken',
  },
  col_pristine_vein: {
    name: 'Ongerept Ader',
    desc: 'Breek een ongerepte ader open en laat de hele zone er van horen.',
  },
  col_ancient_heartwood: {
    name: 'Oud Hardhout',
    desc: 'Ontlok een stuk oud hardhout aan een gevelde boom.',
  },
  col_moonlit_bloom: {
    name: 'Maanbloesem',
    desc: 'Oogst een maanbloesem op het exacte moment dat hij openbarst.',
  },
  col_perfect_specimen: {
    name: 'Een Perfect Exemplaar',
    desc: 'Haal een perfect exemplaar van een geslacht beest, zonder een snee of een vlek.',
  },
  soc_first_salvage: {
    name: 'Niets Weggooien',
    desc: 'Salvage een stuk uitrusting terug tot ruwe grondstoffen.',
  },
  soc_salvage_50: {
    name: 'Het Slopersveld',
    desc: 'Salvage 50 stuks uitrusting terug tot ruwe grondstoffen.',
  },
  dgn_wildheart_basin: {
    name: 'Het Bekken Bijt Terug',
    desc: 'Versla Zulgar, Stem van het Bekken, in het Wildhartbekken.',
  },
  dgn_wildheart_basin_heroic: {
    name: 'Heroïsch: Het Wildhartbekken',
    desc: 'Versla Zulgar, Stem van het Bekken, in het Wildhartbekken op Heroïsche moeilijkheidsgraad.',
  },
  chr_peaks_gatherer: {
    name: 'Oogst van de Hoogten',
    desc: 'Oogst een ertsader, een houtopstand en een kruidenveldje in Doorntop-Hoogten.',
  },
  chr_marsh_rares_ii: {
    name: 'De Veelvraat, Verrekend',
    desc: 'Dood Wroetkaak de Veelvraat, een vierde naamdragende verschrikking van Slijkveenmoeras die buiten de eerste telling viel.',
  },
  chr_peaks_rares_ii: {
    name: 'Meer Namen in de Rots Gekerfd',
    desc: 'Dood de Oude Rotsmuil en Scherfheer Kazzix, nog twee naamdragende verschrikkingen van Doorntop-Hoogten die buiten de eerste telling vielen.',
  },
  chr_gleamstag: {
    name: 'De Legende Die Nooit Als Eerste Toesloeg',
    desc: 'Dood het Glanshert, een zeldzame, schuwe elite die alleen aanvalt wanneer hij in het nauw wordt gedreven.',
  },
  chr_hollow_rares: {
    name: 'De Kudde Vergeet Niet',
    desc: 'Dood de Oude Mergschelp en Aurelhorn, Eerste van de Kudde, de twee rondzwervende zeldzame bazen van de Sluierholte.',
  },
  chr_willowfen_gatherer: {
    name: 'Overvloed van het Veenland',
    desc: 'Oogst een ertsader, een houtopstand en een kruidenveldje in het Wilgenveen.',
  },
  chr_willowfen_first_cast: {
    name: 'Rimpelingen in de Liliemoerassen',
    desc: 'Vang een vis in de wateren van het Wilgenveen.',
  },
  chr_galecrest_gatherer: {
    name: 'Oogst op de Landtong',
    desc: 'Oogst een ertsader, een houtopstand en een kruidenveldje op de Windkam.',
  },
  chr_galecrest_first_cast: {
    name: 'Een Lijn in de Spiegelplas',
    desc: 'Vang een vis in de wateren van de Windkam.',
  },
  chr_farshore_gatherer: {
    name: 'Eilandproviand',
    desc: 'Oogst een ertsader, een houtopstand en een kruidenveldje op de Verrekust.',
  },
  chr_farshore_first_cast: {
    name: 'Wat de Meeuwen Weten',
    desc: 'Vang een vis in de wateren van de Verrekust.',
  },
  prog_engineering_rare: {
    name: 'Precisie-ingenieurswerk',
    desc: 'Vervaardig je eerste zeldzame stuk in Knutselwerk.',
  },
  prog_alchemy_rare: {
    name: 'Een zeldzame jaargang',
    desc: 'Vervaardig je eerste zeldzame stuk in Alchemie.',
  },
  prog_cooking_rare: {
    name: 'Een onvergetelijk gerecht',
    desc: 'Vervaardig je eerste zeldzame stuk in Koken.',
  },
  prog_leatherworking_rare: {
    name: 'Fijn looien',
    desc: 'Vervaardig je eerste zeldzame stuk in Leerbewerken.',
  },
  prog_tailoring_rare: {
    name: 'Een meesterlijke steek',
    desc: 'Vervaardig je eerste zeldzame stuk in Kleermaken.',
  },
  prog_weaponcrafting_rare: {
    name: 'Gehard tot glans',
    desc: 'Vervaardig je eerste zeldzame stuk in Wapensmeden.',
  },
  prog_armorcrafting_rare: {
    name: 'Geplaat tot perfectie',
    desc: 'Vervaardig je eerste zeldzame stuk in Harnasmaken.',
  },
  col_reliquary_rank_2: {
    name: 'Buitbewaarder',
    desc: 'Bereik Curator-rang 2 in Het Reliquarium (10 unieke gecatalogiseerde relieken).',
    title: 'Buitbewaarder',
  },
  col_reliquary_rank_3: {
    name: 'De Catalogiseerder',
    desc: 'Bereik Curator-rang 3 in Het Reliquarium (25 unieke gecatalogiseerde relieken).',
    title: 'de Catalogiseerder',
  },
  col_reliquary_rank_4: {
    name: 'Aartscurator',
    desc: 'Bereik Curator-rang 4 in Het Reliquarium (50 unieke gecatalogiseerde relieken).',
    title: 'Aartscurator',
  },
  col_reliquary_rank_5: {
    name: 'Eeuwige Buit',
    desc: 'Bereik Curator-rang 5 in Het Reliquarium (100 unieke gecatalogiseerde relieken).',
  },
  col_reliquary_complete: {
    name: 'Het Grote Reliquarium',
    desc: 'Catalogiseer elk reliek in Het Reliquarium dat een personage kan behouden. Latere groei van de catalogus neemt het je nooit meer af.',
    title: 'Curator van de Schatkamer',
  },
  col_reliquary_conquerors: {
    name: 'Plank der Veroveraars',
    desc: 'Catalogiseer elk reliek op de plank Veroveraars van Het Reliquarium. Latere groei van de catalogus neemt het je nooit meer af.',
    title: 'Schatkamerbreker',
  },
  col_reliquary_illum_nythraxis_heroic: {
    name: 'Nythraxis verlucht',
    desc: 'Verlucht de bladzijde Heroïsch: Nythraxis-raid van Het Reliquarium.',
    title: 'Licht van Nythraxis',
  },
  col_reliquary_illum_thunzharr: {
    name: 'Thunzharr verlucht',
    desc: 'Verlucht de bladzijde Thunzharr, de Ontwakende Piek van Het Reliquarium.',
    title: 'Licht van Thunzharr',
  },
  col_reliquary_illum_gravewyrm_heroic: {
    name: 'Heiligdom verlucht',
    desc: 'Verlucht de bladzijde Heroïsch: Grafwurm-Heiligdom van Het Reliquarium.',
    title: 'Licht van het Heiligdom',
  },
  soc_strongbox_outfitter: {
    name: 'Het Eerste Vak',
    desc: 'Ontgrendel je eerste banktasvak.',
  },
  soc_four_bags_deep: {
    name: 'Alle Vier de Vakken',
    desc: 'Ontgrendel alle vier de banktasvakken.',
  },
  dgn_ignivar: {
    name: 'De Heraut Valt',
    desc: 'Versla Ignivar, Heraut van de Laatste Vlam, in de Smeltkroes van de Laatste Bron.',
  },
  dgn_ignivar_heroic: {
    name: 'Heroïsch: De Heraut Valt',
    desc: 'Versla Ignivar, Heraut van de Laatste Vlam, op Heroïsche moeilijkheidsgraad.',
  },
  dgn_varkhul: {
    name: 'De Smidse Koelt Af',
    desc: 'Versla Varkhul, Smidvader van de Laatste Vlam, in de Binnenste Smeltkroes.',
  },
  dgn_varkhul_heroic: {
    name: 'Heroïsch: De Smidse Koelt Af',
    desc: 'Versla Varkhul, Smidvader van de Laatste Vlam, op Heroïsche moeilijkheidsgraad.',
  },
  dgn_varkhul_flawless: {
    name: 'Geen Sintel Verloren',
    desc: 'Versla Varkhul, Smidvader van de Laatste Vlam, op Heroïsche moeilijkheidsgraad zonder dat één raider sterft.',
    title: 'de Ongeschondene',
  },
  col_set_bramblehide: {
    name: "Roots' Doornhuid",
    desc: "Ontdek elk onderdeel van Roots' Doornhuid.",
  },
  prog_jewelcrafting_rare: {
    desc: 'Maak je eerste voorwerp van zeldzame rang met Juwelenmaken.',

    name: 'Gepolijst tot Schittering',
  },
  prog_jewelcrafting_50: {
    desc: 'Bereik vaardigheid 50 in Juwelenmaken.',
    name: 'Facet en Filigraan',
  },
  prog_grandmaster_jewelcrafting: {
    desc: 'Bereik vaardigheid 125 in Juwelenmaken, het absolute hoogtepunt van het ambacht.',

    name: 'Grootmeester Juwelenmaken',
    title: 'Grootmeester Juwelenmaken',
  },
  prog_inscription_rare: {
    desc: 'Maak je eerste voorwerp van zeldzame rang met Inscriptie.',

    name: 'Geschreven met Fijne Inkt',
  },
  prog_inscription_50: { desc: 'Bereik vaardigheid 50 in Inscriptie.', name: 'Pen en Pigment' },
  prog_grandmaster_inscription: {
    desc: 'Bereik vaardigheid 125 in Inscriptie, het absolute hoogtepunt van het ambacht.',

    name: 'Grootmeester Inscriptie',
    title: 'Grootmeester Inscriptie',
  },
  col_deepest_cast: {
    desc: 'Verwerf een Clockreel-hengel, de enige hengel die de diepste vangsten bereikt.',

    name: 'De Diepste Worp',
  },
  prog_first_planting: {
    desc: 'Plant je eerste gewas in een kweekbed.',
    name: 'Zo Begint het Zaaien',
  },
  chr_vale_first_harvest: {
    desc: 'Oogst je eerste bloeiende gewas uit een kweekbed in het Oostbeekdal.',

    name: 'Eerste Vruchten van het Dal',
  },
  chr_marsh_first_harvest: {
    desc: 'Oogst je eerste bloeiende gewas uit een kweekbed in het Mirefenmoeras.',

    name: 'Spruiten in het Veen',
  },
  chr_peaks_first_harvest: {
    desc: 'Oogst je eerste bloeiende gewas uit een kweekbed in de Doorntop-Hoogten.',

    name: 'Een Gewas tussen de Rotspieken',
  },
  chr_evergarden_first_harvest: {
    desc: 'Oogst je eerste bloeiende gewas uit een kweekbed in Evergarden.',

    name: 'Een Perceel in het Paradijs',
  },
  col_golden_harvest: {
    desc: 'Oogst een gouden oogst en laat de hele zone ervan weten.',

    name: 'Gouden Oogst',
  },
  prog_farming_100: {
    desc: 'Bereik vaardigheid 100 in Landbouw.',
    name: 'Oogstmeester',
    title: 'Oogstmeester',
  },
  col_farm_roster: { desc: 'Oogst elk gewas dat de vier tuinen telen.', name: 'Elke Vore Gevuld' },
  prog_field_to_feast: {
    desc: 'Bereid een Apex-feestmaal waar een hele raid van kan eten.',

    name: 'Van Veld tot Feestmaal',
  },
  prog_legendmaker: {
    desc: 'Verhef een geperfectioneerd werk met een Inscriptie-oorkonde tot een legende en geef het een unieke naam.',

    name: 'De Legendenmaker',
  },
  hid_forgebreaker: {
    desc: 'Vorm zelf de Smederijbreker en keer terug naar Maelin met de voltooide hamer.',

    name: 'Een Ongeketende Bron',
  },
  exp_arcane_calligraphy: {
    name: 'Een Vaste Hand',
    desc: 'Voltooi Arcanische Kalligrafie in Oostbeek Dal.',
  },
  exp_arcane_calligraphy_gold: {
    name: 'Geschreven in Sterrenlicht',
    desc: 'Behaal een Goudwaardigheid in Arcanische Kalligrafie.',
    title: 'de Runenschrijver',
  },
  exp_forge_helper: {
    name: 'Een Helpend Hamer',
    desc: 'Help Smid Mara een schild af te werken bij Wyrmwatch.',
  },
  exp_last_barricade: {
    name: 'De Laatste Barricade',
    desc: 'Houd het boshoos tegen de ondodenhorde.',
  },
  exp_borrowed_face: {
    name: 'Een Geleend Gezicht',
    desc: 'Onthul en verslaa de infiltrant onder de Fenbrugs wacht.',
  },
  exp_windrider_slalom: {
    name: 'Windrijder Slalom',
    desc: 'Voltooi de mechanische zweeftochtval door de Stormkuil canyon.',
  },
  exp_duskweave_dispatches: {
    name: 'Schemerweven Depecches',
    desc: 'Haal de bandietebrievendepecches terug terwijl je de betoverde mantel van Valerie draagt.',
  },
  exp_wisp_maze: {
    name: 'Een Licht in het Doolhof',
    desc: 'Haal de gestolen geldbeurzen terug en ontvluch het Evertuindoolhof.',
  },
  prog_rift_watch_trusted: {
    name: 'Vertrouwd door de Riftswacht',
    desc: 'Bereik Vertrouwde Standing met de Riftswacht.',
  },
  prog_church_order_trusted: {
    name: 'Vertrouwd door de Kerkorde',
    desc: 'Bereik Vertrouwde Standing met de Kerkorde.',
  },
  prog_automatons_trusted: {
    name: 'Vertrouwd door de Automaten',
    desc: 'Bereik Vertrouwde Standing met de Automaten.',
  },
  prog_rift_watch_champion: {
    name: 'Kampioen van de Riftswacht',
    desc: 'Bereik Kampioen Standing met de Riftswacht.',
    title: 'Riftswachter',
  },
  prog_church_order_champion: {
    name: 'Kampioen van de Kerkorde',
    desc: 'Bereik Kampioen Standing met de Kerkorde.',
    title: 'Dageraadwachter',
  },
  prog_automatons_champion: {
    name: 'Kampioen van de Automaten',
    desc: 'Bereik Kampioen Standing met de Automaten.',
    title: 'Smidmeester',
  },
  prog_faction_champion_all: {
    name: 'Kampioen van elke Vaan',
    desc: 'Bereik Kampioen Standing met de Riftswacht, de Kerkorde en de Automaten.',
  },
  exp_clue_first_casket: {
    name: 'Schat Gevonden',
    desc: 'Open een Schatskist opgegraven aan het eind van een aanwijzingsrol jacht.',
  },
  exp_clue_ten_caskets: {
    name: 'Schatzoeker',
    desc: 'Open 10 Schatstkisten opgegraven aan het eind van aanwijzingsrol jachten.',
    title: 'Schatzoeker',
  },
  exp_harbor_to_harbor: {
    name: 'Haven naar Haven',
    desc: 'Vaar beide veren heen en terug: Oostbeek naar Maanrust, en Wickhaven naar Wyrmwatch.',
  },
  cmb_coinsack_caught: {
    name: 'Betrapt op Heterdaad',
    desc: 'Vang een Muntzak Haastige in een Begraven Hoard voordat het met het goud vandoor gaat.',
  },
  exp_wisp_maze_hard: {
    name: 'Helderder dan de schaduwen',
    desc: 'Haal de gestolen muntenbuidels terug en ontsnap uit het Evergarden-doolhof op Hard.',
  },
  prog_titan: {
    name: 'Titaan',
    desc: 'Verdien in totaal 10.000.000 ervaringspunten.',
    title: 'Titaan',
  },
  pvp_flag_1h: {
    name: 'Stoutmoedig',
    desc: 'Houd Wereld-PvP gedurende 1 uur speeltijd aan terwijl je leeft in de open wereld of een PvP-wedstrijd. Heiligdommen, PvE-instanties, dood en uitloggen pauzeren de voortgang; uitschakelen zet hem terug op nul. Verdiende titels blijven permanent.',
    title: 'Stoutmoedig',
  },
  pvp_flag_3h: {
    name: 'Opstandig',
    desc: 'Houd Wereld-PvP gedurende 3 uur speeltijd aan terwijl je leeft in de open wereld of een PvP-wedstrijd. Heiligdommen, PvE-instanties, dood en uitloggen pauzeren de voortgang; uitschakelen zet hem terug op nul. Verdiende titels blijven permanent.',
    title: 'Opstandig',
  },
  pvp_flag_6h: {
    name: 'Onverschrokken',
    desc: 'Houd Wereld-PvP gedurende 6 uur speeltijd aan terwijl je leeft in de open wereld of een PvP-wedstrijd. Heiligdommen, PvE-instanties, dood en uitloggen pauzeren de voortgang; uitschakelen zet hem terug op nul. Verdiende titels blijven permanent.',
    title: 'Onverschrokken',
  },
  pvp_flag_24h: {
    name: 'Onverzettelijk',
    desc: 'Houd Wereld-PvP gedurende 24 uur speeltijd aan terwijl je leeft in de open wereld of een PvP-wedstrijd. Heiligdommen, PvE-instanties, dood en uitloggen pauzeren de voortgang; uitschakelen zet hem terug op nul. Verdiende titels blijven permanent.',
    title: 'Onverzettelijk',
  },
  pvp_flag_168h: {
    name: 'Ontembaar',
    desc: 'Houd Wereld-PvP gedurende 7 dagen speeltijd aan terwijl je leeft in de open wereld of een PvP-wedstrijd. Heiligdommen, PvE-instanties, dood en uitloggen pauzeren de voortgang; uitschakelen zet hem terug op nul. Verdiende titels blijven permanent.',
    title: 'Ontembaar',
  },
  feat_guild_of_lantern_hall: {
    name: 'Van Lantaarnhal',
    desc: 'Gekocht van Garrick Holt, kwartiermeester van Lantaarnhal, voor 24 Lantaarnzegels.',
    title: 'van Lantaarnhal',
  },
  feat_guild_hallsworn: {
    name: 'Halgezworene',
    desc: 'Gekocht van Garrick Holt, kwartiermeester van Lantaarnhal, voor 14 Lantaarnzegels.',
    title: 'Halgezworene',
  },
  feat_guild_writ_runner: {
    name: 'Opdrachtenloper',
    desc: 'Gekocht van Garrick Holt, kwartiermeester van Lantaarnhal, voor 6 Lantaarnzegels.',
    title: 'Opdrachtenloper',
  },
  dgn_guild_fifty_contracts: {
    name: 'Contractveteraan',
    desc: 'Voltooi 50 van de wekelijkse kerkercontracten van Lantaarnhal.',
  },
  dgn_guild_ten_contracts: {
    name: 'Vaste klant bij het bord',
    desc: 'Voltooi 10 van de wekelijkse kerkercontracten van Lantaarnhal.',
  },
  dgn_guild_first_contract: {
    name: 'Opdracht ondertekend',
    desc: 'Voltooi één van de wekelijkse kerkercontracten van Lantaarnhal.',
  },
  dgn_morthen_candlelight: {
    name: 'Elke kaars brandt',
    desc: 'Versla Morthen de Grafroeper nadat je alle vier Herdenkingskaarsen opnieuw hebt aangestoken binnen 20 seconden na het verschijnen van zijn Rusteloze bescherming.',
  },
  dgn_ilvane_hush: {
    name: 'Nu stil',
    desc: 'Versla Voorzanger Ilvane zonder dat haar Klaagzang van de holte ooit iemand raakt.',
  },
  dgn_lady_nobody_hanging: {
    name: 'Niemand laten hangen',
    desc: 'Versla de Vrouwe van de Bottenkou zonder dat ze ooit iemand uit haar Bevroren omhelzing laat vallen.',
  },
  dgn_marrow_tidy: {
    name: 'Een keurig kerkhof',
    desc: 'Versla Koster Marrow met elk Open graf aan de rand van het Klokkerf.',
  },
  dgn_drowned_temple_cantor: {
    name: 'Het laatste vers',
    desc: 'Versla Ysolei, Avatar van de Verdronken Maan, met de Laatste Voorzanger van het Bleke Koor naast je.',
    title: 'Getuige van het Koor',
  },
  dgn_sledge_tusker: {
    name: 'Koude lading',
    desc: 'Versla het Sleeslagtandbeest zonder dat iemand door zijn Vertrappelen wordt geraakt.',
  },
  dgn_korzul_thin_ice: {
    name: 'Dun ijs',
    desc: 'Versla Korzul de Grafwurm met minstens twaalf van de negentien meerplaten ongebroken.',
  },
  dgn_velkhar_cold: {
    name: 'Schrale troost',
    desc: 'Versla Grootdodenbezweerder Velkhar zonder dat één herrezen bottenloper een tweede keer herrijst.',
  },
  dgn_korgath_still_bound: {
    name: 'Het slot houdt',
    desc: 'Versla Korgath de Geketende op heroïsche moeilijkheid waarbij minstens twee van zijn kettingen nooit zijn gebroken.',
  },
  dgn_korgath_all_chains: {
    name: 'Een vriendelijker einde',
    desc: 'Versla Korgath de Geketende met alle vier zijn kettingen gebroken.',
  },
  dgn_great_saurian: {
    name: 'Gevallen titaan',
    desc: 'Versla de Grote Sauriër en zijn draagkoetsvloekroeper binnen 20 seconden van elkaar.',
  },
  dgn_zulgar_uncaught: {
    name: 'Nooit gevangen',
    desc: 'Versla Zulgar, Stem van het Bekken, zonder dat iemand wordt Toegetakeld.',
  },
  dgn_gorgebloom_clean: {
    name: 'Onkruidbestrijding',
    desc: 'Versla de Vreetbloem zonder dat er één doornspruit groeit.',
  },
  dgn_beastmaster_apart: {
    name: 'Op afstand gehouden',
    desc: 'Versla de Hoektandheer Beestenmeester en zijn Grote Jaguar terwijl Roedelband in totaal minder dan 10 seconden actief is.',
  },
  dgn_turnkey_cage: {
    name: 'Geen kooi houdt ons vast',
    desc: 'Versla de Gevangenisbewaarder zonder dat iemand in een IJzeren kooi wordt verpletterd.',
  },
  dgn_crypt_knellwyrm: {
    name: 'Geen haar verschroeid',
    desc: 'Versla de Doodsklokdraak zonder dat iemand door zijn Brandstapelbeschieting wordt verbrand.',
  },
  dgn_mere_hydra: {
    name: 'Alle koppen neer',
    desc: 'Dood alle drie de koppen van de Meerhydra binnen 10 seconden van elkaar.',
  },
  dgn_ysolei_high_and_dry: {
    name: 'Hoog en droog',
    desc: 'Versla Ysolei, Avatar van de Verdronken Maan, zonder dat iemand door haar Getijdeninslag wordt geraakt.',
  },
  dgn_colossus_mirror: {
    name: 'Breek het glas',
    desc: 'Versla de Getijdenglaskolos waarbij elke weerspiegeling binnen 15 seconden na verschijning wordt gebroken.',
  },
  dgn_selthe_pitch: {
    name: 'Elke stem zuiver',
    desc: 'Versla Koormoeder Selthe waarbij elke Koorzang door twee of meer spelers wordt gedeeld en geen Eenstemmige zang iemand anders raakt.',
  },
  dgn_turretback: {
    name: 'Ontruimingsbevel',
    desc: 'Versla de Schipbreukkapitein zonder dat iemand door Geestensalvo wordt geraakt.',
  },
  dgn_vael_beacon: {
    name: 'Bij het licht van het baken',
    desc: 'Versla Vael de Mistbinder zonder één mistschim te laten ontploffen.',
  },
  dgn_ossick_moored: {
    name: 'Veilige haven',
    desc: 'Versla Cipier Ossick zonder dat iemand de Verdrinkingsput in wordt getrokken.',
  },
  dgn_olen_buttress: {
    name: 'Houd de muur',
    desc: 'Versla Riddercommandant Olen zonder dat zijn Terugkaatsend bolwerk ooit een tweede speler raakt.',
  },
  cmb_point_taken: {
    name: 'Punt gemaakt',
    desc: 'Doof de lantaarn van de Strovoorman op het oefenerf van de monstering en benut zijn losse planken.',
  },
  cmb_balgath_ten: {
    name: 'De heuvel bewaart niets',
    desc: 'Haal de Begraven Voorman tien keer neer.',
  },
  cmb_balgath: {
    name: 'Geen voorman meer',
    desc: 'Stop de Begraven Voorman terug in zijn grafheuvel.',
  },
  feat_gourdlight_guise: {
    name: 'Pompoenlichtvermomming',
    desc: 'Bezit een Uitgesneden pompoenhoofd, buitgemaakt op Oude Thatchgrin in zijn veld voorbij de Everweide tijdens Pompoenlichtavond.',
  },
  feat_old_thatchgrin: {
    name: 'Stoppels en as',
    desc: 'Help Oude Thatchgrin op zijn pompoenakker voorbij de Everweide te verslaan tijdens Pompoenlichtavond.',
  },
  feat_title_gourdlit: {
    name: 'De Pompoenverlichte',
    desc: 'Lees een Oorkonde van de Pompoenverlichte, tijdens Pompoenlichtavond bij Hester Gourdwick geruild voor Pompoenlichtsnoepjes.',
    title: 'de Pompoenverlichte',
  },
  feat_title_trickster: {
    name: 'Grappenmaker',
    desc: 'Lees een Oorkonde van de Grappenmaker, tijdens Pompoenlichtavond bij Hester Gourdwick geruild voor Pompoenlichtsnoepjes.',
    title: 'Grappenmaker',
  },
  feat_title_hollow_grinned: {
    name: 'De Holle Grijns',
    desc: 'Lees een Oorkonde van de Holle Grijns, tijdens Pompoenlichtavond bij Hester Gourdwick geruild voor Pompoenlichtsnoepjes.',
    title: 'met de Holle Grijns',
  },
  feat_pumpkin_hunter: {
    name: 'Pompoenjager',
    desc: 'Vind alle Spookpompoenen die tijdens Pompoenlichtavond over de wereld verborgen zijn.',
    title: 'de Holle',
  },
  feat_gourdlight_doorsteps: {
    name: 'Elke drempel',
    desc: 'Vraag tijdens Pompoenlichtavond om snoep of een streek bij elke inwoner in Eastbrook, Fenbridge en Highwatch die op geklop reageert.',
  },
  feat_gourdlight_errands: {
    name: 'Op Hesters wenken',
    desc: 'Voltooi elk van Hester Gourdwicks wisselende klusjes voor Pompoenlichtavond minstens eenmaal.',
  },
  feat_gourdlight_frights: {
    name: 'Drie steden geschrokken',
    desc: 'Laat tijdens Hesters klusje Boe! een inwoner schrikken in elk van de steden Eastbrook, Fenbridge en Highwatch.',
  },
  feat_gourdlight_eve_complete: {
    name: 'Pompoenlicht van begin tot eind',
    desc: 'Voltooi heel Pompoenlichtavond: versla Oude Thatchgrin, vind alle Spookpompoenen, voltooi elk klusje van Hester, klop bij elke deur aan en laat in elk van de drie steden een inwoner schrikken.',
    title: 'de Pompoengezworene',
  },
  dgn_helper_helper: {
    name: 'Helpende Hand',
    desc: 'Help een groep 10 keer de eindbaas van een heroïsche dungeon of een raid te verslaan terwijl je de buit-lockout van die run al hebt.',
    title: 'Helpende Hand',
  },
  dgn_helper_assistant: {
    name: 'Assistent',
    desc: 'Help een groep 25 keer de eindbaas van een heroïsche dungeon of een raid te verslaan terwijl je de buit-lockout van die run al hebt.',
    title: 'Assistent',
  },
  dgn_helper_oathkeeper: {
    name: 'Eedhouder',
    desc: 'Help een groep 50 keer de eindbaas van een heroïsche dungeon of een raid te verslaan terwijl je de buit-lockout van die run al hebt.',
    title: 'Eedhouder',
  },
  dgn_helper_lightbearer: {
    name: 'Lichtdrager',
    desc: 'Help een groep 100 keer de eindbaas van een heroïsche dungeon of een raid te verslaan terwijl je de buit-lockout van die run al hebt.',
    title: 'Lichtdrager',
  },
  dgn_helper_selfless: {
    name: 'Onbaatzuchtig',
    desc: 'Help een groep 250 keer de eindbaas van een heroïsche dungeon of een raid te verslaan terwijl je de buit-lockout van die run al hebt.',
    title: 'Onbaatzuchtige',
  },
  dgn_riftforged: {
    name: 'Riftgesmeed',
    desc: 'Smeed je eerste Riftgesmede Band.',
  },
  dgn_bound_to_the_beyond: {
    name: 'Verbonden met het Voorbij',
    desc: 'Verbeter je Riftgesmede Band tot de legendarische Ring der Transcendentie.',
  },
  dgn_flawless_resonance: {
    name: 'Feilloze Resonantie',
    desc: 'Vul alle vier de sockets van de Ring der Transcendentie met juwelen van rang SS of hoger.',
  },
  dgn_transcendence: {
    name: 'Transcendentie',
    desc: 'Vul alle vier de sockets van de Ring der Transcendentie met juwelen van rang SSS.',
  },
  dgn_master_of_the_rift: {
    name: 'Meester van de Rift',
    desc: 'Verdien Riftgesmeed, Verbonden met het Voorbij, Feilloze Resonantie en Transcendentie.',
    title: 'Meester van de Rift',
  },
};
