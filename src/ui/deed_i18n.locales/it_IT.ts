// Deed name / desc / title locale table for it_IT (data-as-code, size-exempt).
// One per-base-locale chunk behind DEED_LOCALE_LOADERS in deed_i18n.ts, so a
// visitor downloads only their own locale's deed strings. Split verbatim from
// the former deed_i18n.newlocales.ts single chunk; values carry no em or en
// dashes (repo copy rule). English (en / en_CA) resolves to the authored
// source before this table is consulted.
import type { DeedLocaleTable } from '../deed_i18n';

export const table: DeedLocaleTable = {
  prog_ready_for_an_adventure: {
    name: "Pronto per l'Avventura",
    desc: "Diplomati alla Riva della Prova: completa ogni lezione sull'isola, poi suona la campana del traghetto per tornare a Eastbrook.",
  },
  exp_dawnhold_castle: {
    name: 'Una Porta Aperta nel Giardino',
    desc: 'Fai visita al Castello Dawnhold e passeggia per le sue sale soleggiate del giardino.',
  },
  exp_the_last_keep: {
    name: 'Le Sale Silenziose',
    desc: "Varca le porte dell'Ultima Rocca e percorri le sue sale silenziose.",
  },
  pvp_bg_first_capture: {
    name: 'Vessillo in Mano',
    desc: 'Cattura una bandiera ai Campi di Thornhollow.',
  },
  pvp_bg_first_win: {
    name: 'La Valletta Resiste',
    desc: 'Vinci una battaglia ai Campi di Thornhollow.',
  },
  pvp_bg_wins_25: {
    name: 'Guardiano della Valletta',
    desc: 'Vinci 25 battaglie ai Campi di Thornhollow.',
    title: 'Portabandiera',
  },
  pvp_bg_captures_100: {
    name: 'Cento Vessilli',
    desc: 'Cattura 100 bandiere ai Campi di Thornhollow nel corso della tua carriera.',
  },
  dgn_rift: {
    name: 'Camminasquarci',
    desc: 'Completa uno Squarcio sconfiggendo il suo boss di piano.',
  },
  dgn_rift_s_rank: {
    name: 'Sovrano degli Squarci',
    desc: 'Completa uno Squarcio di rango S, il livello più difficile che un portale di Squarcio può generare.',
  },
  pvp_honor_sergeant: {
    name: 'Spezzalinee',
    desc: 'Guadagna 10.000 Onore nel corso della tua vita. Spenderlo non ti farà mai perdere il grado.',
    title: 'Spezzalinee',
  },
  pvp_honor_knight_lieutenant: {
    name: 'Devastacampi',
    desc: 'Guadagna 40.000 Onore nel corso della tua vita, una stagione di guerra vera alle spalle.',
    title: 'Devastacampi',
  },
  pvp_honor_field_marshal: {
    name: 'Coronato dalla guerra',
    desc: 'Guadagna 150.000 Onore nel corso della tua vita. Raro in qualsiasi reame, ed è giusto che sia così.',
    title: 'Coronato dalla guerra',
  },
  chr_drakemaw_broodlord: {
    name: 'Spezzacovata',
    desc: 'Uccidi un Signore della covata di Drakemaw tra le sue uova, superando il grido, il fendente e il fuoco.',
  },
  chr_maw_matriarch: {
    name: 'Il Cielo Tace',
    desc: 'Uccidi Cindraleth, la Matriarca delle Fauci, nel suo nido nel cratere sopra il Drakemaw.',
  },
  chr_frostveil_gatherer: {
    name: 'Raccolto sui terrazzamenti',
    desc: 'Raccogli una vena di minerale, un gruppo di legna e un appezzamento d erbe nel Frostveil.',
  },
  chr_frostveil_first_cast: {
    name: 'Primo ghiaccio sul lago',
    desc: 'Pesca un pesce nelle acque del Frostveil.',
  },
  chr_amberfall_gatherer: {
    name: 'Il raccolto di Amberfall',
    desc: 'Raccogli una vena di minerale, un gruppo di legna e un appezzamento d erbe ad Amberfall.',
  },
  chr_amberfall_first_cast: {
    name: 'Una preda dalla grande palude',
    desc: 'Pesca un pesce nelle acque di Amberfall.',
  },
  chr_nightbloom_gatherer: {
    name: 'Il raccolto sognante',
    desc: 'Raccogli una vena di minerale, un gruppo di legna e un appezzamento d erbe a Nightbloom.',
  },
  chr_nightbloom_first_cast: {
    name: 'Un’Onda alla Fonte Lunare',
    desc: 'Pesca un pesce nelle acque di Nightbloom.',
  },
  chr_wraithwood_gatherer: {
    name: 'Raccolto sotto la volta',
    desc: 'Raccogli una vena di minerale, un gruppo di legna e un appezzamento d erbe nel Wraithwood.',
  },
  chr_wraithwood_first_cast: {
    name: 'Un lancio nella baia dello specchio',
    desc: 'Pesca un pesce nelle acque del Wraithwood.',
  },
  chr_palmreach_gatherer: {
    name: 'Raccolto sulla spiaggia di palme',
    desc: 'Raccogli una vena di minerale, un gruppo di legna e un appezzamento d erbe a Palmreach.',
  },
  chr_palmreach_first_cast: {
    name: 'Lancio nella laguna di zaffiro',
    desc: 'Pesca un pesce nelle acque di Palmreach.',
  },
  chr_evergarden_gatherer: {
    name: 'Il dono del parterre',
    desc: 'Raccogli una vena di minerale, un gruppo di legna e un appezzamento d erbe a Evergarden.',
  },
  chr_evergarden_first_cast: {
    name: 'Un lancio sullo stagno dei petali',
    desc: 'Pesca un pesce nelle acque di Evergarden.',
  },
  pvp_card_duel_first_win: {
    name: 'Regole di Casa',
    desc: 'Vinci un Duello di Carte dal Maestro delle Carte.',
  },
  prog_first_steps: {
    name: 'Primi Passi',
    desc: 'Raggiungi il livello 2 e muovi il primo passo su una lunga strada.',
  },
  prog_finding_your_feet: {
    name: 'Passo Sicuro',
    desc: "Raggiungi il livello 5; le terre selvagge sembrano già un po' più piccole.",
  },
  prog_double_digits: {
    name: 'Doppia Cifra',
    desc: 'Raggiungi il livello 10 e sblocca i tuoi talenti.',
  },
  prog_the_long_middle: { name: 'Nel Mezzo del Cammino', desc: 'Raggiungi il livello 15.' },
  prog_level_cap: {
    name: 'La Vista dalla Cima',
    desc: 'Raggiungi il livello 20, il livello massimo.',
  },
  prog_well_rested: {
    name: 'Ben Riposato',
    desc: 'Sistemati in una locanda finché non avrai maturato esperienza riposata.',
  },
  prog_talented: { name: 'Un Punto Ben Speso', desc: 'Spendi il tuo primo punto talento.' },
  prog_specialized: {
    name: "Dichiarazione d'Intenti",
    desc: 'Scegli una specializzazione e apprendi la sua abilità distintiva.',
  },
  prog_deep_roots: {
    name: 'Radici Profonde',
    desc: "Spendi un punto talento in un talento dell'ultima fila.",
  },
  prog_full_build: {
    name: 'Sei su Sei',
    desc: 'Seleziona un’opzione in tutte e sei le righe dei talenti di una singola configurazione.',
  },
  prog_veteran: {
    name: 'Veterano',
    desc: 'Guadagna 250.000 punti esperienza complessivi.',
    title: 'Veterano',
  },
  prog_champion: {
    name: 'Campione',
    desc: 'Guadagna 500.000 punti esperienza complessivi.',
    title: 'Campione',
  },
  prog_paragon: {
    name: 'Esemplare',
    desc: 'Guadagna 1.000.000 di punti esperienza complessivi.',
    title: 'Esemplare',
  },
  prog_mythic: {
    name: 'Mitico',
    desc: 'Guadagna 2.500.000 punti esperienza complessivi.',
    title: 'Mitico',
  },
  prog_eternal: {
    name: 'Eterno',
    desc: 'Guadagna 5.000.000 di punti esperienza complessivi.',
    title: 'Eterno',
  },
  prog_prestige: {
    name: 'Ricominciare da Capo',
    desc: 'Raggiungi il livello massimo, riempi la barra ancora una volta e rivendica il grado di prestigio 1.',
  },
  prog_prestige_5: { name: 'Vecchie Abitudini', desc: 'Raggiungi il grado di prestigio 5.' },
  prog_prestige_10: { name: 'Moto Perpetuo', desc: 'Raggiungi il grado di prestigio 10.' },
  prog_first_harvest: {
    name: 'I Frutti del Campo',
    desc: 'Raccogli il tuo primo nodo di raccolta.',
  },
  prog_mining_100: {
    name: 'Minerale nel Sangue',
    desc: 'Raggiungi 100 di competenza in Estrazione.',
  },
  prog_logging_100: { name: 'Spaccadurame', desc: 'Raggiungi 100 di competenza in Disboscamento.' },
  prog_herbalism_100: {
    name: 'Maestro del Prato',
    desc: 'Raggiungi 100 di competenza in Erboristeria.',
  },
  prog_master_gatherer: {
    name: 'Maestro Raccoglitore',
    desc: 'Raggiungi 100 di competenza in tre mestieri di raccolta qualsiasi.',
  },
  prog_jewelcrafting_rare: {
    name: 'Lucidato fino allo Splendore',
    desc: 'Crea il tuo primo oggetto di livello raro in Oreficeria.',
  },
  prog_jewelcrafting_50: {
    name: 'Sfaccetta e Filigrana',
    desc: 'Raggiungi 50 di abilità in Oreficeria.',
  },
  prog_grandmaster_jewelcrafting: {
    name: 'Gran Maestro di Oreficeria',
    desc: 'Raggiungi 125 di abilità in Oreficeria, il vertice assoluto del mestiere.',
    title: 'Gran Maestro di Oreficeria',
  },
  prog_inscription_rare: {
    name: 'Scritto con Inchiostro Pregiato',
    desc: 'Crea il tuo primo oggetto di livello raro in Inscrizione.',
  },
  prog_inscription_50: {
    name: 'Penna e Pigmento',
    desc: 'Raggiungi 50 di abilità in Inscrizione.',
  },
  prog_grandmaster_inscription: {
    name: 'Gran Maestro di Inscrizione',
    desc: 'Raggiungi 125 di abilità in Iscrizione, il vertice assoluto del mestiere.',
    title: 'Gran Maestro di Inscrizione',
  },
  col_deepest_cast: {
    name: 'La Cattura Più Profonda',
    desc: 'Ottieni una canna da pesca Clockreel, l’unica che raggiunge le catture più profonde.',
  },
  prog_first_planting: {
    name: 'E Così si Semina',
    desc: 'Pianta la tua prima coltura in un’aiuola.',
  },
  chr_vale_first_harvest: {
    name: 'I Primi Frutti della Valle',
    desc: 'Raccogli la tua prima coltura rigogliosa da un’aiuola nella Valle di Eastbrook.',
  },
  chr_marsh_first_harvest: {
    name: 'Germogli nella Torba',
    desc: 'Raccogli la tua prima coltura rigogliosa da un’aiuola nella Palude di Mirefen.',
  },
  chr_peaks_first_harvest: {
    name: 'Un Raccolto tra le Cime',
    desc: 'Raccogli la tua prima coltura rigogliosa da un’aiuola nelle Alture di Thornpeak.',
  },
  chr_evergarden_first_harvest: {
    name: 'Un Appezzamento in Paradiso',
    desc: 'Raccogli la tua prima coltura rigogliosa da un’aiuola nell’Evergarden.',
  },
  prog_farming_100: {
    name: 'Maestro del Raccolto',
    desc: 'Raggiungi 100 di competenza in Agricoltura.',
    title: 'Maestro del Raccolto',
  },
  col_farm_roster: {
    name: 'Ogni Solco Riempito',
    desc: 'Raccogli ogni coltura prodotta dai quattro giardini.',
  },
  prog_field_to_feast: {
    name: 'Dal Campo al Banchetto',
    desc: 'Cucina un banchetto d’apice, il tavolo a cui mangia un’intera incursione.',
  },
  prog_first_craft: {
    name: 'Fatto a Mano',
    desc: 'Porta a termine la tua prima creazione riuscita.',
  },
  prog_craft_specialist: {
    name: 'I Segreti del Mestiere',
    desc: 'Raggiungi 75 di abilità in un mestiere qualsiasi e sbloccane i vantaggi di specializzazione.',
  },
  prog_around_the_ring: {
    name: "Il Giro dell'Anello",
    desc: 'Raggiungi 25 di abilità in cinque mestieri diversi.',
  },
  cmb_first_blood: { name: 'Primo Sangue', desc: 'Sconfiggi il tuo primo nemico.' },
  cmb_slayer: { name: 'Uccisore', desc: 'Sconfiggi 1.000 nemici.' },
  cmb_legion_of_one: { name: 'Legione di Uno', desc: 'Sconfiggi 10.000 nemici.' },
  cmb_heavy_hitter: { name: 'Mano Pesante', desc: 'Infliggi 500.000 danni totali.' },
  cmb_critical_eye: { name: 'Occhio Critico', desc: 'Metti a segno 500 colpi critici.' },
  cmb_giantslayer: {
    name: 'Ammazzagiganti',
    desc: 'Assesta il colpo di grazia a un nemico superiore a te di almeno cinque livelli.',
  },
  cmb_first_fall: {
    name: 'Scrollati la Polvere di Dosso',
    desc: 'Muori per la prima volta; capita anche ai migliori.',
  },
  dgn_hollow_crypt: {
    name: 'Spaccacripte',
    desc: 'Sconfiggi Morthen il Gravecaller nella Cripta Vuota.',
  },
  dgn_sunken_bastion: {
    name: 'Il Fogbinder Slegato',
    desc: 'Sconfiggi Vael il Fogbinder nel Bastione Sommerso.',
  },
  dgn_drowned_temple: {
    name: 'Annegare la Luna',
    desc: 'Sconfiggi Ysolei, Avatar della Luna Annegata, nel Tempio Annegato.',
  },
  dgn_gravewyrm_sanctum: {
    name: 'Il Wyrm nel Profondo',
    desc: 'Sconfiggi Korzul il Gravewyrm nel Santuario del Gravewyrm.',
  },
  dgn_hollow_crypt_heroic: {
    name: 'Eroico: La Cripta Vuota',
    desc: 'Sconfiggi Morthen il Gravecaller nella Cripta Vuota in difficoltà Eroica.',
  },
  dgn_sunken_bastion_heroic: {
    name: 'Eroico: Il Bastione Sommerso',
    desc: 'Sconfiggi Vael il Fogbinder nel Bastione Sommerso in difficoltà Eroica.',
  },
  dgn_drowned_temple_heroic: {
    name: 'Eroico: Il Tempio Annegato',
    desc: 'Sconfiggi Ysolei, Avatar della Luna Annegata, nel Tempio Annegato in difficoltà Eroica.',
  },
  dgn_gravewyrm_sanctum_heroic: {
    name: 'Eroico: Santuario del Gravewyrm',
    desc: 'Sconfiggi Korzul il Gravewyrm nel Santuario del Gravewyrm in difficoltà Eroica.',
  },
  dgn_nythraxis: {
    name: 'Flagello Mai Più',
    desc: 'Sconfiggi Nythraxis, Flagello di Thornpeak, oltre la porta reale sigillata.',
  },
  dgn_nythraxis_heroic: {
    name: 'Eroico: Flagello Mai Più',
    desc: 'Sconfiggi Nythraxis, Flagello di Thornpeak, in difficoltà Eroica.',
  },
  dgn_thornpeak_rounds: {
    name: 'Il Gran Giro',
    desc: 'Ripulisci la Cripta Vuota, il Bastione Sommerso, il Tempio Annegato e il Santuario del Gravewyrm.',
  },
  dgn_deepward: {
    name: 'Custode del Profondo',
    desc: 'Conquista ogni dungeon, il raid ed entrambe le incursioni in difficoltà Eroica.',
  },
  dgn_mark_circuit: {
    name: 'Il Circuito Completo',
    desc: 'Ottieni Marchi Eroici da tutti e quattro i dungeon Eroici in un solo giorno.',
  },
  dgn_boss_clears_50: {
    name: 'Cinquanta Porte Dopo',
    desc: 'Sconfiggi 50 boss finali dei dungeon.',
  },
  dgn_morthen_flawless: {
    name: 'Nemmeno un Osso Rotto',
    desc: 'Sconfiggi Morthen il Gravecaller in difficoltà Eroica senza che alcun membro del gruppo muoia.',
  },
  dgn_morthen_trio: {
    name: 'Tre Contro la Tomba',
    desc: 'Sconfiggi Morthen il Gravecaller con tre giocatori o meno.',
  },
  dgn_olen_arc: {
    name: 'Schivare il Mietitore',
    desc: 'Sconfiggi il Cavaliere comandante Olen senza che il suo Arco Mietitore colpisca nessuno oltre al suo bersaglio attuale.',
  },
  dgn_vael_thralls: {
    name: 'Servo di Nessuno',
    desc: 'Sconfiggi Vael il Fogbinder con ogni Servo annegato da lui richiamato già ucciso.',
  },
  dgn_ysolei_moonspawn: {
    name: "Fino all'Ultima Progenie Lunare",
    desc: 'Sconfiggi Ysolei con ogni Progenie Lunare da lei richiamata già uccisa.',
  },
  dgn_ysolei_flawless: {
    name: 'Occhi Asciutti',
    desc: 'Sconfiggi Ysolei, Avatar della Luna Annegata, in difficoltà Eroica senza che alcun membro del gruppo muoia.',
  },
  dgn_velkhar_bonewalkers: {
    name: 'Restate Sepolti',
    desc: 'Sconfiggi il Grande negromante Velkhar con ogni Camminatore di ossa risorto distrutto prima che lui cada.',
  },
  dgn_korzul_flawless: {
    name: 'Abbattiwyrm',
    desc: 'Sconfiggi Korzul il Gravewyrm in difficoltà Eroica senza che alcun membro del gruppo muoia.',
    title: 'Abbattiwyrm',
  },
  dgn_sanctum_speed: {
    name: 'Corsa al Santuario',
    desc: 'Sconfiggi Korzul il Gravewyrm entro 15 minuti da quando il tuo gruppo rivendica il Santuario del Gravewyrm.',
  },
  dgn_nythraxis_gravebreaker: {
    name: 'Mai Piegarsi a un Re',
    desc: 'Sconfiggi Nythraxis senza che Spaccatombe colpisca mai nessuno oltre al suo bersaglio attuale.',
  },
  dgn_nythraxis_wardens: {
    name: 'Custodi delle Pietre di Guardia',
    desc: 'Sconfiggi Nythraxis con ogni Furia Senza Morte spezzata prima che colpisca.',
  },
  dgn_nythraxis_deathless: {
    name: 'I Veri Senzamorte',
    desc: 'Sconfiggi Nythraxis, Flagello di Thornpeak, in difficoltà Eroica senza che un solo membro del raid muoia.',
    title: 'il Senzamorte',
  },
  cmb_thunzharr: {
    name: 'La Montagna è Caduta',
    desc: 'Abbatti Thunzharr, il Picco Risvegliato, a Stormcrag.',
  },
  cmb_thunzharr_unbroken: {
    name: 'Spaccavette',
    desc: 'Abbatti Thunzharr, il Picco Risvegliato, senza morire dal tuo primo colpo al suo ultimo respiro.',
    title: 'Spaccavette',
  },
  cmb_thunzharr_ten: {
    name: 'Il Vizio delle Montagne',
    desc: 'Abbatti Thunzharr, il Picco Risvegliato, dieci volte.',
  },
  dlv_reliquary: { name: 'Corridore del Reliquiario', desc: 'Ripulisci il Reliquiario Crollato.' },
  dlv_reliquary_heroic: {
    name: 'Eroico: Il Reliquiario Crollato',
    desc: 'Ripulisci il Reliquiario Crollato al livello Eroico.',
  },
  dlv_litany: { name: 'Silenzio sulla Litania', desc: 'Ripulisci la Litania Annegata.' },
  dlv_litany_heroic: {
    name: 'Eroico: La Litania Annegata',
    desc: 'Ripulisci la Litania Annegata al livello Eroico.',
  },
  dlv_lore_journal: {
    name: 'Note a Margine',
    desc: 'Sblocca tutte e cinque le voci del diario delle incursioni.',
  },
  dlv_companion_max: {
    name: "Un'Amica nel Profondo",
    desc: "Porta una compagna d'incursione al suo grado più alto.",
  },
  dlv_companions_both: {
    name: 'Due Lanterne Accese',
    desc: "Porta entrambe le compagne d'incursione, l'Accolita Tessa ed Edda Reedhand, al loro grado più alto.",
  },
  dlv_clears_50: { name: 'Cinquanta Braccia di Profondità', desc: 'Completa 50 incursioni.' },
  dlv_solo_heroic: {
    name: 'In Due è già Folla',
    desc: "Ripulisci un'incursione di livello Eroico senza nessun altro giocatore, solo tu e la tua compagna.",
  },
  dlv_tumbler_premium: {
    name: 'La Via del Nottolino, alla Perfezione',
    desc: 'Apri uno scrigno sigillato del reliquiario alla posta più alta, senza errori al tuo unico tentativo.',
  },
  dlv_rite_flawless: {
    name: 'Parola per Parola',
    desc: 'Completa il Rito del Reliquiario Annegato senza un solo errore.',
  },
  dlv_varric_ringers: {
    name: 'Le Campane Tacciono',
    desc: 'Sconfiggi il Diacono Vandric quando ogni Campanaro Funebre che risveglia è già stato ucciso.',
  },
  dlv_nhalia_bells: {
    name: 'Fermacampane',
    desc: 'Sconfiggi Sorella Nhalia, il Cantico Annegato, senza che nessun membro del gruppo venga colpito da una Campana Rintoccante.',
    title: 'Fermacampane',
  },
  chr_vale_chapter_i: {
    name: 'Cronaca della Valle, Capitolo I',
    desc: 'Concludi il primo capitolo della cronaca di Saul: le prime commissioni di Eastbrook, la conformazione della Valle e un primo assaggio dei suoi mestieri.',
  },
  chr_vale_chapter_ii: {
    name: 'Cronaca della Valle, Capitolo II',
  },
  chr_vale_chapter_iii: {
    name: 'Cronaca della Valle',
    desc: "Porta a compimento l'intera storia della Valle: il Gravecaller smascherato, la Cripta Vuota purificata e ogni terrore famigerato della Valle abbattuto.",
    title: 'della Valle',
  },
  chr_vale_gatherer: {
    name: 'Vivere della Terra',
    desc: "Raccogli una vena di minerale, un ceppo di legname e una macchia d'erbe nella Valle di Eastbrook.",
  },
  chr_vale_first_cast: {
    name: 'Qualcosa nel Lago Specchio',
    desc: 'Pesca un pesce nelle acque della Valle di Eastbrook.',
  },
  chr_vale_packbreaker: {
    name: 'Spezzabranco',
    desc: 'Uccidi 3 Lupi della foresta entro 10 secondi.',
  },
  chr_vale_cup_debut: {
    desc: 'Scendi in campo e tocca la palla in una partita della Coppa della Valle al Il Campo della Scrofa. Le partite della Coppa della Valle non sono più giocabili, quindi questo non può più essere ottenuto.',
    name: 'Contendente del Secchio di Rame',
  },
  chr_vale_rares: {
    name: 'I Terrori della Valle',
    desc: 'Uccidi i cinque terrori famigerati della Valle di Eastbrook: il Vecchio Greyjaw, Mogger, Grix il Re dei Cunicoli, il Capitano Verlan e Maldrec il Legaspettri.',
  },
  chr_marsh_chapter_i: {
    name: 'Cronaca della Palude, Capitolo I',
    desc: 'Concludi il primo capitolo della cronaca di Osric Fenn: rispondi al raduno di Fenbridge, metti al sicuro la strada rialzata e impara la forma della palude.',
  },
  chr_marsh_chapter_ii: {
    name: 'Cronaca della Palude, Capitolo II',
    desc: 'Concludi il secondo capitolo della cronaca di Osric Fenn: le vedove scacciate col fuoco, gli annegati messi a riposo, il Pescadrino tirato a riva e la Litania affrontata.',
  },
  chr_marsh_chapter_iii: {
    name: 'Cronaca di Mirefen',
    desc: "Porta a compimento l'intera storia della palude: il campo del culto distrutto, il Fogbinder ridotto al silenzio nel Bastione Sommerso e ogni terrore famigerato della nebbia abbattuto.",
    title: 'di Mirefen',
  },
  chr_marsh_gatherer: {
    name: 'Raccolto di Fenbridge',
    desc: "Raccogli una vena di minerale, un ceppo di legname e una macchia d'erbe nella Palude di Mirefen.",
  },
  chr_marsh_unburst: {
    name: 'Non Restare nelle Spore',
    desc: "Uccidi 8 Gonfioni del pantano senza farti cogliere dall'esplosione delle loro Spore Caustiche.",
  },
  chr_marsh_hush_the_mending: {
    name: 'Silenzio alle Cure',
    desc: 'Nel campo Gravecaller, uccidi un Risanatore Gravecaller prima di qualsiasi cultista che ha in cura.',
  },
  chr_marsh_rares: {
    name: 'Nomi nella Nebbia',
    desc: "Uccidi i tre terrori famigerati della Palude di Mirefen: Mirejaw il Famelico, Sloomtooth l'Annegato e Sorella Nhalia.",
  },
  chr_peaks_chapter_i: {
    name: 'Cronaca delle Vette, Capitolo I',
    desc: 'Concludi il primo capitolo della cronaca di Zenzie: sgombra la strada della cresta, svuota le tane e impara ogni sentiero che Highwatch protegge.',
  },
  chr_peaks_chapter_ii: {
    name: 'Cronaca delle Vette, Capitolo II',
    desc: 'Concludi il secondo capitolo della cronaca di Zenzie: distruggi il campo di guerra di Drogmar, decifra la tempesta che si risveglia e fermati là dove il Glimmermere risplende.',
  },
  chr_peaks_chapter_iii: {
    name: 'Cronaca di Thornpeak',
    desc: 'Ripercorri tutta la storia della montagna: i Broodsworn spezzati, il Santuario ridotto al silenzio, il Picco Risvegliato abbattuto e ogni terrore nominato delle cime sconfitto.',
    title: 'di Thornpeak',
  },
  chr_peaks_sparring: {
    name: 'Esercitazioni sul Muro',
    desc: "Infliggi 1.000 danni totali a un manichino d'allenamento.",
  },
  chr_peaks_glimmer_cast: {
    name: 'Acqua Fredda, Luce più Fredda',
    desc: 'Pesca un pesce nel Glimmermere.',
  },
  chr_peaks_moongate: {
    name: 'Oltre il Cancello Freddo',
    desc: 'Attraversa il cancello lunare sulla riva del Glimmermere.',
  },
  chr_peaks_waking_witness: {
    name: 'La Montagna che Cammina',
    desc: 'Posa lo sguardo su Thunzharr, il Picco Risvegliato, mentre incede sulla montagna.',
  },
  chr_peaks_rares: {
    name: 'Nomi Incisi nella Rupe',
    desc: 'Uccidi i quattro terrori famigerati delle Alture di Thornpeak: il Caposquadra Venaferrata, Brutok Spaccacranio, Voskar Aladibrace e il Signore del Midollo Varkas.',
  },
  col_discovery_25: {
    name: 'Accaparratore',
    desc: 'Scopri 25 oggetti diversi (un oggetto conta la prima volta che entra in tuo possesso).',
  },
  col_discovery_75: { name: 'Gazza Ladra', desc: 'Scopri 75 oggetti diversi.' },
  col_discovery_150: {
    name: 'Camera delle Meraviglie',
    desc: 'Scopri 150 oggetti diversi.',
    title: 'il Curatore',
  },
  col_discovery_250: { name: 'Il Gran Catalogo', desc: 'Scopri 250 oggetti diversi.' },
  col_first_rare: {
    name: 'Qualcosa di Blu',
    desc: 'Ottieni il tuo primo oggetto di qualità rara.',
  },
  col_first_epic: {
    name: 'Nato nella Porpora',
    desc: 'Ottieni il tuo primo oggetto di qualità epica.',
  },
  col_first_legendary: {
    name: "Un Colpo d'Arancio",
    desc: 'Ottieni il tuo primo oggetto di qualità leggendaria.',
  },
  col_set_vale_arcanist: {
    name: "Regalia dell'Arcanista della Valle",
    desc: "Scopri ogni pezzo delle Regalia dell'Arcanista della Valle.",
  },
  col_set_boundstone_vanguard: {
    name: 'Avanguardia Pietrvincolo',
    desc: "Scopri ogni pezzo dell'Avanguardia Pietrvincolo.",
  },
  col_set_greyjaw_stalker: {
    name: 'Corredo del Braccatore di Greyjaw',
    desc: 'Scopri ogni pezzo del Corredo del Braccatore di Greyjaw.',
  },
  col_set_deathlord: {
    name: 'Corredo da Guerra di Barrowlord',
    desc: 'Scopri ogni pezzo del Corredo da Guerra di Barrowlord.',
  },
  col_set_wyrmshadow: { name: 'Vesti Nightfang', desc: 'Scopri ogni pezzo delle Vesti Nightfang.' },
  col_set_necromancers: {
    name: 'Paramenti Mournweave',
    desc: 'Scopri ogni pezzo dei Paramenti Mournweave.',
  },
  col_set_crownforged: {
    name: 'Regalia Bonewrought',
    desc: 'Scopri ogni pezzo delle Regalia Bonewrought.',
  },
  col_set_nighttalon: {
    name: 'Pelliccia Direfang',
    desc: 'Scopri ogni pezzo della Pelliccia Direfang.',
  },
  col_set_soulflame: {
    name: 'Regalia Wraithfire',
    desc: 'Scopri ogni pezzo delle Regalia Wraithfire.',
  },
  col_set_stormcallers: { name: 'Vesti Galecall', desc: 'Scopri ogni pezzo delle Vesti Galecall.' },
  col_seven_regalia: {
    name: 'Il Guardaroba delle Sette Vesti',
    desc: 'Scopri ogni pezzo di tutte e sette le famiglie di armature epiche.',
    title: 'lo Sfolgorante',
  },
  col_true_colors: {
    name: 'I Tuoi Veri Colori',
    desc: 'Scendi in campo con un aspetto diverso da quello predefinito della tua classe.',
  },
  col_all_slots: {
    name: 'Di Tutto Punto, in Undici Punti',
    desc: "Indossa un oggetto in tutti e undici gli slot dell'equipaggiamento contemporaneamente.",
  },
  col_quartermaster_buyout: {
    name: 'Cliente di Riguardo',
    desc: 'Scopri tutti e dieci i pezzi di equipaggiamento della mercanzia del Quartiermastro Vex.',
  },
  col_glimmerfin: {
    name: 'Un Barlume di Speranza',
    desc: 'Cattura un Koi del Bagliore Solare.',
  },
  col_full_creel: {
    name: 'Cesta Piena',
    desc: 'Scopri tutte e sei le prede comuni delle acque della Valle, della Palude e delle Alture.',
  },
  col_junk_drawer: {
    name: 'Il Cassetto delle Cianfrusaglie',
    desc: 'Scopri 10 oggetti diversi di qualità scadente.',
  },
  pvp_arena_first_match: {
    name: 'Sabbia negli Stivali',
    desc: 'Disputa un incontro classificato nel Colosseo Cinereo, in una delle due categorie.',
  },
  pvp_arena_first_win: {
    name: 'Il Boato della Folla',
    desc: 'Vinci un incontro classificato in arena, in una delle due categorie.',
  },
  pvp_arena_1v1_1600: {
    name: 'Contendente del Colosseo',
    desc: "Raggiungi 1600 di valutazione nella categoria 1v1 dell'arena.",
  },
  pvp_arena_1v1_1750: {
    name: 'Rivale del Colosseo',
    desc: "Raggiungi 1750 di valutazione nella categoria 1v1 dell'arena.",
  },
  pvp_arena_1v1_1900: {
    name: 'Gladiatore',
    desc: "Raggiungi 1900 di valutazione nella categoria 1v1 dell'arena.",
    title: 'Gladiatore',
  },
  pvp_arena_2v2_1600: {
    name: 'Forti in Due',
    desc: "Raggiungi 1600 di valutazione nella categoria 2v2 dell'arena.",
  },
  pvp_arena_2v2_1750: {
    name: 'Coppia Temibile',
    desc: "Raggiungi 1750 di valutazione nella categoria 2v2 dell'arena.",
  },
  pvp_arena_2v2_1900: {
    name: 'Intesa Perfetta',
    desc: "Raggiungi 1900 di valutazione nella categoria 2v2 dell'arena.",
  },
  pvp_duel_first_win: { name: 'Risolviamola Fuori', desc: 'Vinci un duello.' },
  pvp_duel_grace: {
    name: 'Una Lezione di Umiltà',
    desc: 'Perdi un duello con la dignità quasi intatta.',
  },
  pvp_vcup_first_match: {
    desc: 'Porta a termine una partita completa della Coppa della Valle al Il Campo della Scrofa, vincendo o perdendo. Le partite della Coppa della Valle non sono più giocabili, quindi questo non può più essere ottenuto.',
    name: 'Scarpini in Campo',
  },
  pvp_vcup_first_win: {
    desc: 'Vinci una partita classificata della Coppa della Valle. Le partite della Coppa della Valle non sono più giocabili, quindi questo non può più essere ottenuto.',
    name: 'Primo Trofeo in Bacheca',
  },
  pvp_vcup_wins_10: {
    desc: 'Vinci 10 partite classificate della Coppa della Valle. Le partite della Coppa della Valle non sono più giocabili, quindi questo non può più essere ottenuto.',
    name: 'Vecchia Volpe del Boarball',
  },
  pvp_vcup_wins_25: {
    desc: 'Vinci 25 partite classificate della Coppa della Valle. Le partite della Coppa della Valle non sono più giocabili, quindi questo non può più essere ottenuto.',
    name: 'Leggenda del Boarball',
    title: 'Leggenda del Boarball',
  },
  pvp_vcup_first_goal: {
    desc: 'Segna un gol in una partita classificata della Coppa della Valle. Le partite della Coppa della Valle non sono più giocabili, quindi questo non può più essere ottenuto.',
    name: 'A Segno',
  },
  pvp_vcup_hat_trick: {
    desc: 'Segna tre gol nella stessa partita classificata della Coppa della Valle, nella categoria 3 contro 3 o superiore. Le partite della Coppa della Valle non sono più giocabili, quindi questo non può più essere ottenuto.',
    name: 'Eroe della Tripletta',
  },
  pvp_vcup_golden_goal: {
    desc: 'Segna il golden goal che decide una partita classificata della Coppa della Valle. Le partite della Coppa della Valle non sono più giocabili, quindi questo non può più essere ottenuto.',
    name: "Momento d'Oro",
  },
  pvp_vcup_first_save: {
    desc: 'Effettua una parata come portiere in una partita classificata della Coppa della Valle, nella categoria 3 contro 3 o superiore. Conta solo un tiro abbastanza veloce da mettere alla prova la presa; una presa morbida non conta. Le partite della Coppa della Valle non sono più giocabili, quindi questo non può più essere ottenuto.',
    name: 'Mani Sicure',
  },
  pvp_vcup_clean_sheet: {
    desc: 'Vinci una partita classificata della Coppa della Valle come portiere senza subire gol, nella categoria 3 contro 3 o superiore. Le partite della Coppa della Valle non sono più giocabili, quindi questo non può più essere ottenuto.',
    name: 'Di Qui Non Si Passa',
  },
  pvp_vcup_guild_win: {
    desc: 'Vinci una partita classificata della Coppa della Valle sotto lo stendardo della tua gilda. Le partite della Coppa della Valle non sono più giocabili, quindi questo non può più essere ottenuto.',
    name: 'Per il Vessillo',
  },
  pvp_fiesta_first_bout: {
    desc: 'Combatti in un incontro Fiesta completo 2 contro 2, vincendo o perdendo. Gli incontri Fiesta non sono più offerti nella coda dell’Arena, quindi questo non può più essere ottenuto.',
    name: 'Imbucato alla Fiesta',
  },
  pvp_fiesta_first_win: {
    name: "L'Anima della Fiesta",
    desc: 'Vinci un incontro Fiesta 2 contro 2. Gli incontri Fiesta non sono più offerti nella coda dell’Arena, quindi questo non può più essere ottenuto.',
  },
  pvp_fiesta_double: {
    desc: 'Metti a segno due atterramenti in Fiesta entro quattro secondi. Gli incontri Fiesta non sono più offerti nella coda dell’Arena, quindi questo non può più essere ottenuto.',
    name: 'Doppio Guaio',
  },
  pvp_fiesta_shutdown: {
    desc: 'Abbatti un avversario di Fiesta con una serie di almeno tre. Gli incontri Fiesta non sono più offerti nella coda dell’Arena, quindi questo non può più essere ottenuto.',
    name: 'Guastafeste',
  },
  pvp_fiesta_full_build: {
    desc: 'Vinci un incontro Fiesta con un potenziamento bloccato in tutte e tre le ondate. Gli incontri Fiesta non sono più offerti nella coda dell’Arena, quindi questo non può più essere ottenuto.',
    name: "In Tiro per l'Occasione",
  },
  pvp_fiesta_powerups: {
    desc: 'Raccogli almeno una volta ciascuno dei quattro potenziamenti dell’anello: Demone della Velocità, Colosso, Stivali Lunari e Berserker. Gli incontri Fiesta non sono più offerti nella coda dell’Arena, quindi questo non può più essere ottenuto.',
    name: 'Uno per Tipo',
  },
  pvp_fiesta_five_kills: {
    desc: 'Metti a segno cinque atterramenti in un singolo incontro Fiesta. Gli incontri Fiesta non sono più offerti nella coda dell’Arena, quindi questo non può più essere ottenuto.',
    name: 'Squadra in Spalla',
  },
  soc_first_party: {
    name: 'Meglio in Compagnia',
    desc: 'Unisciti a un gruppo con un altro giocatore.',
  },
  soc_full_house: {
    name: 'Al Gran Completo',
    desc: 'Completa un dungeon con un gruppo al completo di cinque membri.',
  },
  soc_guild_joined: { name: "Sotto un'Unica Bandiera", desc: 'Diventa membro di una gilda.' },
  soc_guild_founded: { name: 'La Penna del Fondatore', desc: 'Fonda una gilda tutta tua.' },
  soc_first_trade: {
    name: 'Un Equo Scambio',
    desc: 'Concludi uno scambio con un altro giocatore.',
  },
  soc_first_sale: {
    name: 'Bottega Aperta',
    desc: "Riscuoti l'incasso della tua prima vendita al Mercato Mondiale.",
  },
  soc_steady_custom: {
    name: 'Clientela Fissa',
    desc: "Riscuoti un totale complessivo di 10 monete d'oro dalle tue vendite al Mercato Mondiale.",
  },
  soc_market_magnate: {
    name: 'Magnate del Mercato',
    desc: "Riscuoti un totale complessivo di 100 monete d'oro dalle tue vendite al Mercato Mondiale.",
    title: 'Grande Mercante',
  },
  soc_by_ravens_wing: {
    name: "Sull'Ala del Corvo",
    desc: 'Invia una lettera della Corvoposta con dentro monete o un pacco.',
  },
  soc_room_for_more: {
    name: "C'è Posto per Altro",
    desc: 'Acquista il tuo primo ampliamento della banca.',
  },
  soc_gilded_strongbox: {
    name: 'Il Forziere Dorato',
    desc: 'Acquista ogni ampliamento della banca che gli economi sono disposti a venderti.',
  },
  soc_meet_bursar: {
    name: 'In Fernando Confidiamo',
    desc: "Rendi omaggio all'Economo Fernando, custode del Forziere Dorato a Eastbrook.",
  },
  soc_pocket_money: {
    name: 'Paghetta',
    desc: "Raccogli come bottino un totale complessivo di 1 moneta d'oro in denaro sonante.",
  },
  soc_heavy_purse: {
    name: 'Borsa Pesante',
    desc: "Raccogli come bottino un totale complessivo di 10 monete d'oro in denaro sonante.",
  },
  soc_wyrms_hoard: {
    name: 'Un Tesoro da Wyrm',
    desc: "Raccogli come bottino un totale complessivo di 100 monete d'oro in denaro sonante.",
  },
  soc_civic_duty: {
    name: 'Dovere Civico',
    desc: 'Assegna il tuo primo punto di sviluppo cittadino.',
  },
  exp_long_road_north: {
    name: 'La Lunga Strada verso Nord',
    desc: 'Visita tutti e tre gli insediamenti principali: Eastbrook, Fenbridge e Highwatch.',
  },
  exp_vale_wayfarer: {
    name: 'Viandante della Valle',
    desc: 'Visita tutti gli undici luoghi noti della Valle di Eastbrook.',
  },
  exp_marsh_wayfarer: {
    name: 'Viandante della Palude',
    desc: 'Visita tutti gli otto luoghi noti della Palude di Mirefen.',
  },
  exp_peaks_wayfarer: {
    name: 'Viandante delle Alture',
    desc: 'Visita tutti i dieci luoghi noti delle Alture di Thornpeak.',
  },
  exp_world_traveler: {
    name: 'Giramondo',
    desc: "Ottieni l'impresa da viandante di tutte e tre le zone.",
    title: 'il Viandante',
  },
  exp_something_shiny: {
    name: 'Qualcosa che Luccica',
    desc: 'Raccogli da terra un oggetto scintillante.',
  },
  exp_first_ore: {
    name: 'Il Piccone Incontra la Roccia',
    desc: 'Raccogli il tuo primo nodo di minerale.',
  },
  exp_first_timber: { name: "Cade l'Albero!", desc: 'Raccogli il tuo primo nodo di legname.' },
  exp_first_herb: { name: 'Pollice Verde', desc: 'Raccogli il tuo primo nodo di erbe.' },
  feat_era_cap: {
    name: 'Figlio della Prima Era',
    desc: 'Hai raggiunto il livello 20 mentre la Prima Era era in corso.',
  },
  feat_book_complete: {
    name: 'Il Libro Intero',
    desc: 'Ottieni ogni impresa del Libro delle Imprese.',
  },
  feat_brightwood_relic: {
    name: 'In Ricordo di Brightwood',
    desc: 'Conserva una reliquia della vecchia Brightwood: il Giubbotto di pelle di rovo o la Corona del Monarca.',
  },
  hid_saul_footnote: {
    name: 'Una Postilla nella Storia',
    desc: 'Hai importunato Saul il Cronista nove volte senza sosta.',
    title: 'la Postilla',
  },
  hid_gilded_tour: {
    name: 'Il Tour Dorato',
    desc: 'Hai fatto affari con tutte e tre le filiali del Forziere Dorato.',
  },
  hid_fall_death: {
    name: 'La Gravità Vince Sempre',
    desc: 'Ti è stata fatale una lunga conversazione con il suolo.',
  },
  hid_keepers_toll_twice: {
    name: 'Il Custode Riscuote Due Volte',
    desc: 'Hai incontrato la morte mentre il Tributo del Custode gravava ancora su di te.',
  },
  hid_roll_hundred: {
    name: 'Cento Naturale',
    desc: 'Hai tirato un 100 perfetto con un semplice /roll.',
  },
  hid_yumi_cheer: {
    name: 'Fan Numero Uno di Yumi',
    desc: 'Hai fatto il tifo per Yumi dove poteva sentirti, nel bel mezzo di uno scontro.',
  },
  hid_bountiful_coffer: {
    name: 'Lo Scrigno Viola',
    desc: 'Hai scassinato uno Scrigno Munifico prima che potesse incepparsi.',
  },
  hid_companion_save: {
    name: "Non Finché C'è Lei",
    desc: "La tua compagna d'incursione ha rimesso in piedi un membro del gruppo caduto.",
  },
  hid_codfather: {
    name: 'Uno di Famiglia',
    desc: 'Hai trascinato Il Pescadrino fuori dai Bassifondi di Deepfen.',
  },
  prog_crown_below: {
    name: 'La Corona Sepolta',
    desc: "Segui la corona dai campi d'ossa irrequieti fino alla tomba di re Nythraxis e porta a compimento La Fine del Flagello.",
  },
  prog_mere_at_rest: {
    name: 'La Quiete del Lago',
    desc: 'Porta a termine la veglia di Ondrel Vane: il coro messo a tacere, lo Spiropallido ucciso e la Luna Annegata deposta nel suo riposo.',
  },
  prog_callused_hands: {
    name: 'Mani Callose',
    desc: 'Completa Un Mestiere per Ogni Mano e guadagnati il primo callo nei mestieri di Eastbrook.',
  },
  prog_tools_of_the_trade: {
    name: 'Gli Attrezzi del Mestiere',
    desc: 'Completa una creazione presso una postazione di artigianato.',
  },
  dgn_nythraxis_crypt: {
    name: 'Ciò che la Cripta Custodiva',
    desc: 'Affronta la Cripta abbandonata e recupera dai suoi guardiani entrambe le metà della chiave di volta e il diario antico.',
  },
  chr_marsh_first_cast: {
    name: 'Anguille tra le Canne',
    desc: 'Pesca un pesce nelle acque della Palude di Mirefen.',
  },
  prog_guildsworn: {
    name: 'Giurato del Mestiere',
    desc: 'Sintonizzati su una coppia di archetipi e abbraccia i suoi mestieri con dedizione.',
    title: 'Giurato del Mestiere',
  },
  prog_masterwright: {
    name: 'Mastro Artefice',
    desc: 'Forgia il tuo primo capolavoro, un pezzo tanto pregiato che tutta la zona ne viene a sapere.',
    title: 'Mastro Artefice',
  },
  prog_fishing_100: {
    name: 'Vecchio Sale',
    desc: 'Raggiungi 100 di competenza in Pesca.',
  },
  prog_master_angler: {
    name: 'Maestro Pescatore',
    desc: "Raggiungi 200 di competenza in Pesca, il vertice assoluto dell'arte del pescatore.",
    title: 'Maestro Pescatore',
  },
  prog_engineering_50: {
    name: 'Ingranaggi e Molle',
    desc: 'Raggiungi 50 di abilita in Ingegneria.',
  },
  prog_alchemy_50: {
    name: 'Strane Misture',
    desc: 'Raggiungi 50 di abilita in Alchimia.',
  },
  prog_cooking_50: {
    name: 'Chef Esperto',
    desc: 'Raggiungi 50 di abilita in Cucina.',
  },
  prog_leatherworking_50: {
    name: 'Mestiere del Conciatore',
    desc: 'Raggiungi 50 di abilita in Lavorazione del Cuoio.',
  },
  prog_tailoring_50: {
    name: 'Una Cucitura Pregiata',
    desc: 'Raggiungi 50 di abilita in Sartoria.',
  },
  prog_enchanting_50: {
    name: 'Un Bagliore di Arcana',
    desc: 'Raggiungi 50 di abilita in Incantamento.',
  },
  prog_weaponcrafting_50: {
    name: 'Affilato e Temprato',
    desc: 'Raggiungi 50 di abilita in Forgiatura di Armi.',
  },
  prog_armorcrafting_50: {
    name: 'Martello e Piastra',
    desc: 'Raggiungi 50 di abilita in Forgiatura di Armature.',
  },
  prog_grandmaster_engineering: {
    name: 'Grande Maestro Ingegneria',
    desc: 'Raggiungi 125 di abilita in Ingegneria, il vertice assoluto del mestiere.',
    title: 'Grande Maestro Ingegnere',
  },
  prog_grandmaster_alchemy: {
    name: 'Grande Maestro Alchimia',
    desc: 'Raggiungi 125 di abilita in Alchimia, il vertice assoluto del mestiere.',
    title: 'Grande Maestro Alchimista',
  },
  prog_grandmaster_cooking: {
    name: 'Grande Maestro Cucina',
    desc: 'Raggiungi 125 di abilita in Cucina, il vertice assoluto del mestiere.',
    title: 'Grande Maestro Cuoco',
  },
  prog_grandmaster_leatherworking: {
    name: 'Grande Maestro Lavorazione del Cuoio',
    desc: 'Raggiungi 125 di abilita in Lavorazione del Cuoio, il vertice assoluto del mestiere.',
    title: 'Grande Maestro Conciatore',
  },
  prog_grandmaster_tailoring: {
    name: 'Grande Maestro Sartoria',
    desc: 'Raggiungi 125 di abilita in Sartoria, il vertice assoluto del mestiere.',
    title: 'Grande Maestro Sarto',
  },
  prog_grandmaster_enchanting: {
    name: 'Grande Maestro Incantamento',
    desc: 'Raggiungi 125 di abilita in Incantamento, il vertice assoluto del mestiere.',
    title: 'Grande Maestro Incantatore',
  },
  prog_grandmaster_weaponcrafting: {
    name: 'Grande Maestro Forgiatura di Armi',
    desc: 'Raggiungi 125 di abilita in Forgiatura di Armi, il vertice assoluto del mestiere.',
    title: "Gran Maestro Forgiatore d'Armi",
  },
  prog_grandmaster_armorcrafting: {
    name: 'Grande Maestro Forgiatura di Armature',
    desc: 'Raggiungi 125 di abilita in Forgiatura di Armature, il vertice assoluto del mestiere.',
    title: "Grande Maestro Forgiatore d'Armature",
  },
  col_pristine_vein: {
    name: 'Filone Intatto',
    desc: "Spacca una vena incontaminata e fa' sapere a tutta la zona della scoperta.",
  },
  col_ancient_heartwood: {
    name: 'Cuore di Legno Antico',
    desc: 'Ricava un tratto di antico durame da un albero abbattuto.',
  },
  col_moonlit_bloom: {
    name: 'Fiore di Luna',
    desc: 'Cogli una fioritura illuminata dalla luna nel preciso istante in cui si schiude.',
  },
  col_perfect_specimen: {
    name: 'Un Esemplare Perfetto',
    desc: 'Preleva un esemplare perfetto da una bestia abbattuta, senza un graffio ne un difetto.',
  },
  soc_first_salvage: {
    name: 'Nulla Va Sprecato',
    desc: "Smantella un pezzo d'equipaggiamento ricavandone materie prime.",
  },
  soc_salvage_50: {
    name: 'Il Cantiere dei Demolitore',
    desc: "Smantella 50 pezzi d'equipaggiamento ricavandone materie prime.",
  },
  dgn_wildheart_basin: {
    name: 'Il Bacino Morde Ancora',
    desc: 'Sconfiggi Zulgar, Voce del Bacino, nel Bacino di Wildheart.',
  },
  dgn_wildheart_basin_heroic: {
    name: 'Eroico: Il Bacino di Wildheart',
    desc: 'Sconfiggi Zulgar, Voce del Bacino, nel Bacino di Wildheart in difficoltà Eroica.',
  },
  chr_peaks_gatherer: {
    name: 'Raccolto delle Alture',
    desc: "Raccogli una vena di minerale, un ceppo di legname e una macchia d'erbe sulle Alture di Thornpeak.",
  },
  chr_marsh_rares_ii: {
    name: 'Il Ghiottone, Messo in Conto',
    desc: 'Uccidi Grubjaw il Ghiottone, un quarto terrore famigerato della Palude di Mirefen rimasto fuori dal primo conteggio.',
  },
  chr_peaks_rares_ii: {
    name: 'Altri Nomi Incisi nella Rupe',
    desc: 'Uccidi il Vecchio Cragmaw e il Signore delle Schegge Kazzix, altri due terrori famigerati delle Alture di Thornpeak rimasti fuori dal primo conteggio.',
  },
  chr_gleamstag: {
    name: 'La Leggenda che Non Colpiva per Prima',
    desc: 'Uccidi il Cervo Lucente, un élite raro e schivo che non attacca se non viene messo alle strette.',
  },
  chr_hollow_rares: {
    name: 'Il Branco Ricorda',
    desc: 'Uccidi il Vecchio Marrowshell e Aurelhorn, Primo del Branco, i due boss rari erranti della Valletta.',
  },
  chr_willowfen_gatherer: {
    name: "L'Abbondanza del Willowfen",
    desc: "Raccogli una vena di minerale, un ceppo di legname e una macchia d'erbe nel Willowfen.",
  },
  chr_willowfen_first_cast: {
    name: 'Increspature nelle Lilymoors',
    desc: 'Pesca un pesce nelle acque del Willowfen.',
  },
  chr_galecrest_gatherer: {
    name: 'Raccolto sul Promontorio',
    desc: "Raccogli una vena di minerale, un ceppo di legname e una macchia d'erbe nel Galecrest.",
  },
  chr_galecrest_first_cast: {
    name: 'Una Lenza nel Laghetto Specchio',
    desc: 'Pesca un pesce nelle acque del Galecrest.',
  },
  chr_farshore_gatherer: {
    name: "Provviste dell'Isola",
    desc: "Raccogli una vena di minerale, un ceppo di legname e una macchia d'erbe sul Farshore.",
  },
  chr_farshore_first_cast: {
    name: 'Ciò che Sanno i Gabbiani',
    desc: 'Pesca un pesce nelle acque del Farshore.',
  },
  prog_engineering_rare: {
    name: 'Ingegneria di precisione',
    desc: 'Forgia il tuo primo oggetto di qualità rara in Ingegneria.',
  },
  prog_alchemy_rare: {
    name: "Un'annata rara",
    desc: 'Forgia il tuo primo oggetto di qualità rara in Alchimia.',
  },
  prog_cooking_rare: {
    name: 'Un piatto da ricordare',
    desc: 'Forgia il tuo primo oggetto di qualità rara in Cucina.',
  },
  prog_leatherworking_rare: {
    name: 'Concia raffinata',
    desc: 'Forgia il tuo primo oggetto di qualità rara in Lavorazione del Cuoio.',
  },
  prog_tailoring_rare: {
    name: 'Un punto da maestro',
    desc: 'Forgia il tuo primo oggetto di qualità rara in Sartoria.',
  },
  prog_weaponcrafting_rare: {
    name: 'Temprato fino a brillare',
    desc: 'Forgia il tuo primo oggetto di qualità rara in Forgiatura di Armi.',
  },
  prog_armorcrafting_rare: {
    name: 'Placcato alla perfezione',
    desc: 'Forgia il tuo primo oggetto di qualità rara in Forgiatura di Armature.',
  },
  col_reliquary_rank_2: {
    name: 'Custode dei bottini',
    desc: 'Raggiungi il grado di Curatore 2 nel Reliquiario (10 reliquie uniche catalogate).',
    title: 'Custode dei bottini',
  },
  col_reliquary_rank_3: {
    name: 'Il Catalogatore',
    desc: 'Raggiungi il grado di Curatore 3 nel Reliquiario (25 reliquie uniche catalogate).',
    title: 'il Catalogatore',
  },
  col_reliquary_rank_4: {
    name: 'Arcicuratore',
    desc: 'Raggiungi il grado di Curatore 4 nel Reliquiario (50 reliquie uniche catalogate).',
    title: 'Arcicuratore',
  },
  col_reliquary_rank_5: {
    name: 'Bottini Eterni',
    desc: 'Raggiungi il grado di Curatore 5 nel Reliquiario (100 reliquie uniche catalogate).',
  },
  col_reliquary_complete: {
    name: 'Il Grande Reliquiario',
    desc: 'Cataloga ogni reliquia del Reliquiario che un personaggio possa conservare. Se il catalogo cresce in seguito, non te lo toglie mai.',
    title: 'Curatore della Camera del Tesoro',
  },
  col_reliquary_conquerors: {
    name: 'Scaffale dei Conquistatori',
    desc: 'Cataloga ogni reliquia dello scaffale Conquistatori del Reliquiario. Se il catalogo cresce in seguito, non te lo toglie mai.',
    title: 'Sfondacamere',
  },
  col_reliquary_illum_nythraxis_heroic: {
    name: 'Nythraxis miniata',
    desc: 'Minia la pagina Eroico: Raid di Nythraxis del Reliquiario.',
    title: 'Luce di Nythraxis',
  },
  col_reliquary_illum_thunzharr: {
    name: 'Thunzharr miniata',
    desc: 'Minia la pagina Thunzharr, il Picco Risvegliato del Reliquiario.',
    title: 'Luce di Thunzharr',
  },
  col_reliquary_illum_gravewyrm_heroic: {
    name: 'Santuario miniato',
    desc: 'Minia la pagina Eroico: Santuario del Gravewyrm del Reliquiario.',
    title: 'Luce del Santuario',
  },
  soc_strongbox_outfitter: {
    name: 'Il Primo Alloggiamento',
    desc: 'Sblocca il tuo primo alloggiamento per sacca della banca.',
  },
  soc_four_bags_deep: {
    name: 'Tutti gli Alloggiamenti',
    desc: 'Sblocca tutti e quattro gli alloggiamenti per sacca della banca.',
  },
  dgn_ignivar: {
    name: "L'Araldo Cade",
    desc: 'Sconfiggi Ignivar, Araldo dell’Ultima Fiamma, nel Crogiolo dell’Ultima Fonte.',
  },
  dgn_ignivar_heroic: {
    name: "Eroico: L'Araldo Cade",
    desc: 'Sconfiggi Ignivar, Araldo dell’Ultima Fiamma, in difficoltà Eroica.',
  },
  dgn_varkhul: {
    name: 'La Forgia si Spegne',
    desc: 'Sconfiggi Varkhul, Padre della Forgia dell’Ultima Fiamma, nel Crogiolo Interiore.',
  },
  dgn_varkhul_heroic: {
    name: 'Eroico: La Forgia si Spegne',
    desc: 'Sconfiggi Varkhul, Padre della Forgia dell’Ultima Fiamma, in difficoltà Eroica.',
  },
  dgn_varkhul_flawless: {
    name: 'Nemmeno una Brace Perduta',
    desc: 'Sconfiggi Varkhul, Padre della Forgia dell’Ultima Fiamma, in difficoltà Eroica senza che un solo membro del raid muoia.',
    title: "l'Incombusto",
  },
  col_set_bramblehide: {
    name: 'Pelle di Rovo di Roots',
    desc: 'Scopri ogni pezzo della Pelle di Rovo di Roots.',
  },
  col_golden_harvest: {
    name: 'Raccolto Dorato',
    desc: 'Ottieni un raccolto dorato e fallo sapere a tutta la zona.',
  },
  prog_legendmaker: {
    name: 'Creatore di Leggende',
    desc: 'Eleva un lavoro Perfezionato a leggendario con una Impresa della Creazione e dagli un nome tutto suo.',
  },
  hid_forgebreaker: {
    name: 'Una Fonte Liberata',
    desc: 'Forgia personalmente Spezzaforgia e torna da Maelin con il martello finito.',
  },
  exp_arcane_calligraphy: {
    name: 'Una Mano Ferma',
    desc: 'Completa la Calligrafia Arcana nella Valle di Eastbrook.',
  },
  exp_arcane_calligraphy_gold: {
    name: 'Scritto nella Luce delle Stelle',
    desc: 'Ottieni una valutazione Oro nella Calligrafia Arcana.',
    title: 'Evocarune',
  },
  exp_forge_helper: {
    name: "Un Martello d'Aiuto",
    desc: 'Aiuta Fabbro Mara a completare uno scudo a Wyrmwatch.',
  },
  exp_last_barricade: {
    name: "L'Ultima Barricata",
    desc: "Difendi il passo nella foresta dall'orda di non morti.",
  },
  exp_borrowed_face: {
    name: 'Un Volto in Prestito',
    desc: "Smaschera e sconfiggi l'infiltrato tra la Guardia di Fenbridge.",
  },
  exp_windrider_slalom: {
    name: 'Slalom del Cavalcavento',
    desc: "Completa la discesa con l'aliante meccanico attraverso il canyon del Galecrest.",
  },
  exp_duskweave_dispatches: {
    name: 'Dispacci Crepuscolotessuti',
    desc: 'Recupera i dispacci dei banditi indossando il mantello incantato di Valerie.',
  },
  exp_wisp_maze: {
    name: 'Una Luce nel Labirinto',
    desc: "Recupera le borse di monete rubate e fuggi dal labirinto dell'Evergarden.",
  },
  prog_rift_watch_trusted: {
    name: 'Fidato dalla Guardia degli Squarci',
    desc: 'Raggiungi la reputazione Fidata con la Guardia degli Squarci.',
  },
  prog_church_order_trusted: {
    name: "Fidato dall'Ordine della Chiesa",
    desc: "Raggiungi la reputazione Fidata con l'Ordine della Chiesa.",
  },
  prog_automatons_trusted: {
    name: 'Fidato dagli Automi',
    desc: 'Raggiungi la reputazione Fidata con gli Automi.',
  },
  prog_rift_watch_champion: {
    name: 'Campione della Guardia degli Squarci',
    desc: 'Raggiungi la reputazione Campione con la Guardia degli Squarci.',
    title: 'Guardiano degli Squarci',
  },
  prog_church_order_champion: {
    name: "Campione dell'Ordine della Chiesa",
    desc: "Raggiungi la reputazione Campione con l'Ordine della Chiesa.",
    title: "Custode dell'Alba",
  },
  prog_automatons_champion: {
    name: 'Campione degli Automi',
    desc: 'Raggiungi la reputazione Campione con gli Automi.',
    title: 'Mastro Forgiatore',
  },
  prog_faction_champion_all: {
    name: 'Campione di Ogni Vessillo',
    desc: "Raggiungi la reputazione Campione con la Guardia degli Squarci, l'Ordine della Chiesa e gli Automi.",
  },
  exp_clue_first_casket: {
    name: 'Tesoro Trovato',
    desc: 'Apri un Cofanetto del Tesoro dissotterrato alla fine di una caccia con pergamena indizio.',
  },
  exp_clue_ten_caskets: {
    name: 'Cacciatore di Tesori',
    desc: 'Apri 10 Cofanetti del Tesoro dissotterrati alla fine di cacce con pergamena indizio.',
    title: 'Cacciatore di Tesori',
  },
  exp_harbor_to_harbor: {
    name: 'Da Porto a Porto',
    desc: 'Naviga su entrambi i traghetti andata e ritorno: da Eastbrook a Moonrest, e da Wickharbor a Wyrmwatch.',
  },
  cmb_coinsack_caught: {
    name: 'Colto con le mani nel sacco',
    desc: "Cattura uno Scansafatiche Coinsack in un Tesoro Sepolto prima che scappi con l'oro.",
  },
  exp_wisp_maze_hard: {
    name: 'Piu luminosa delle ombre',
    desc: 'Recupera i borselli rubati e fuggi dal labirinto di Evergarden in modalita Hard.',
  },
  prog_titan: {
    name: 'Titano',
    desc: 'Ottieni 10.000.000 di esperienza complessiva nella tua vita.',
    title: 'Titano',
  },
  pvp_flag_1h: {
    name: 'Audace',
    desc: 'Mantieni il PvP mondiale attivo per 1 ora di gioco mentre sei vivo nel mondo aperto o in una partita PvP. Santuari, istanze PvE, morte e disconnessione sospendono i progressi; disattivarlo li azzera. I titoli ottenuti sono permanenti.',
    title: 'Audace',
  },
  pvp_flag_3h: {
    name: 'Ribelle',
    desc: 'Mantieni il PvP mondiale attivo per 3 ore di gioco mentre sei vivo nel mondo aperto o in una partita PvP. Santuari, istanze PvE, morte e disconnessione sospendono i progressi; disattivarlo li azzera. I titoli ottenuti sono permanenti.',
    title: 'Ribelle',
  },
  pvp_flag_6h: {
    name: 'Impavido',
    desc: 'Mantieni il PvP mondiale attivo per 6 ore di gioco mentre sei vivo nel mondo aperto o in una partita PvP. Santuari, istanze PvE, morte e disconnessione sospendono i progressi; disattivarlo li azzera. I titoli ottenuti sono permanenti.',
    title: 'Impavido',
  },
  pvp_flag_24h: {
    name: 'Inflessibile',
    desc: 'Mantieni il PvP mondiale attivo per 24 ore di gioco mentre sei vivo nel mondo aperto o in una partita PvP. Santuari, istanze PvE, morte e disconnessione sospendono i progressi; disattivarlo li azzera. I titoli ottenuti sono permanenti.',
    title: 'Inflessibile',
  },
  pvp_flag_168h: {
    name: 'Indomabile',
    desc: 'Mantieni il PvP mondiale attivo per 7 giorni di gioco mentre sei vivo nel mondo aperto o in una partita PvP. Santuari, istanze PvE, morte e disconnessione sospendono i progressi; disattivarlo li azzera. I titoli ottenuti sono permanenti.',
    title: 'Indomabile',
  },
  cmb_balgath: {
    name: 'Mai più caposquadra',
    desc: 'Rimanda il Caposquadra Sepolto nel suo tumulo.',
  },
  cmb_balgath_ten: {
    name: 'Il tumulo non trattiene nulla',
    desc: 'Abbatti il Caposquadra Sepolto dieci volte.',
  },
  cmb_point_taken: {
    name: 'Messaggio appuntito',
    desc: "Spegni la lanterna del Caposquadra di paglia nel campo di addestramento dell'adunata e sfrutta le sue assi.",
  },
  dgn_olen_buttress: {
    name: 'Tenete il muro',
    desc: 'Sconfiggi il Cavaliere Comandante Olen senza che il suo Baluardo Rimbalzante colpisca mai un secondo giocatore.',
  },
  dgn_ossick_moored: {
    name: 'Porto sicuro',
    desc: "Sconfiggi il Carceriere Ossick senza che nessuno venga trascinato nella Fossa dell'Annegamento.",
  },
  dgn_vael_beacon: {
    name: 'Alla luce del faro',
    desc: "Sconfiggi Vael il Vincolanebbia senza far esplodere nemmeno un'Ombra di Nebbia.",
  },
  dgn_turretback: {
    name: 'Avviso di sfratto',
    desc: 'Sconfiggi il Capitano del Relitto senza che nessuno venga colpito da Bordata Spettrale.',
  },
  dgn_selthe_pitch: {
    name: 'Ogni voce intonata',
    desc: 'Sconfiggi la Madre del Coro Selthe condividendo ogni Coro tra almeno due giocatori e senza che alcun Assolo tocchi qualcun altro.',
  },
  dgn_colossus_mirror: {
    name: 'Rompi il vetro',
    desc: 'Sconfiggi il Colosso di Vetro delle Maree distruggendo ogni Riflesso entro 15 secondi dalla comparsa.',
  },
  dgn_ysolei_high_and_dry: {
    name: "All'asciutto",
    desc: 'Sconfiggi Ysolei, Avatar della Luna Annegata, senza che nessuno venga colpito dal suo Schianto della Marea.',
  },
  dgn_mere_hydra: {
    name: 'Tutte le teste a terra',
    desc: "Uccidi tutte e tre le teste dell'Idra dello Stagno entro 10 secondi l'una dall'altra.",
  },
  dgn_crypt_knellwyrm: {
    name: 'Neanche un capello bruciato',
    desc: 'Sconfiggi il Drago del Rintocco Funebre senza che nessuno venga bruciato dal suo Passaggio della Pira.',
  },
  dgn_turnkey_cage: {
    name: 'Nessuna gabbia può trattenerci',
    desc: 'Sconfiggi il Secondino della Prigione senza che nessuno venga schiacciato in una Gabbia di Ferro.',
  },
  dgn_beastmaster_apart: {
    name: 'Tenuti a distanza',
    desc: 'Sconfiggi il Signore delle Bestie Signore delle Zanne e il suo Grande Giaguaro con Legame del Branco attivo per meno di 10 secondi complessivi.',
  },
  dgn_gorgebloom_clean: {
    name: 'Controllo delle erbacce',
    desc: 'Sconfiggi il Fiore Vorace senza che cresca nemmeno un Germoglio spinoso.',
  },
  dgn_zulgar_uncaught: {
    name: 'Mai catturati',
    desc: 'Sconfiggi Zulgar, Voce del Bacino, senza che nessuno venga Sbranato.',
  },
  dgn_great_saurian: {
    name: 'Titano abbattuto',
    desc: "Sconfiggi il Grande Sauro e il suo Invocatore di Maledizioni della Portantina entro 20 secondi l'uno dall'altro.",
  },
  dgn_korgath_all_chains: {
    name: 'Una fine più gentile',
    desc: 'Sconfiggi Korgath il Vincolato con tutte e quattro le sue catene spezzate.',
  },
  dgn_korgath_still_bound: {
    name: 'La serratura regge',
    desc: 'Sconfiggi Korgath il Vincolato a difficoltà Eroica senza aver mai spezzato almeno due delle sue catene.',
  },
  dgn_velkhar_cold: {
    name: 'Freddo conforto',
    desc: "Sconfiggi il Gran Negromante Velkhar senza che alcun Camminatore d'Ossa Rianimato risorga una seconda volta.",
  },
  dgn_korzul_thin_ice: {
    name: 'Ghiaccio sottile',
    desc: 'Sconfiggi Korzul il Dragone Sepolcrale con almeno dodici delle diciannove lastre del lago intatte.',
  },
  dgn_sledge_tusker: {
    name: 'Carico freddo',
    desc: 'Sconfiggi lo Zannuto da Slitta senza che nessuno venga colpito dal suo Calpestamento.',
  },
  dgn_drowned_temple_cantor: {
    name: "L'ultima strofa",
    desc: "Sconfiggi Ysolei, Avatar della Luna Annegata, con l'Ultimo Cantore del Coro Pallido al tuo fianco.",
    title: 'Testimone del Coro',
  },
  dgn_marrow_tidy: {
    name: 'Un cimitero ordinato',
    desc: 'Sconfiggi il Sagrestano Marrow collocando ogni Tomba Aperta al bordo del Cortile della Campana.',
  },
  dgn_lady_nobody_hanging: {
    name: 'Nessuno lasciato sospeso',
    desc: "Sconfiggi la Dama del Gelo d'Ossa senza che lasci mai cadere qualcuno dal suo Abbraccio Gelido.",
  },
  dgn_ilvane_hush: {
    name: 'Silenzio, ora',
    desc: 'Sconfiggi la Cantora Ilvane senza che il suo Lamento del Vuoto colpisca mai qualcuno.',
  },
  dgn_morthen_candlelight: {
    name: 'Ogni candela accesa',
    desc: "Sconfiggi Morthen l'Evocatombe dopo aver riacceso tutte e quattro le Candele della Rimembranza entro 20 secondi dalla comparsa della sua Protezione Inquieta.",
  },
  dgn_guild_first_contract: {
    name: 'Mandato firmato',
    desc: 'Completa uno dei contratti settimanali dei sotterranei della Sala della Lanterna.',
  },
  dgn_guild_ten_contracts: {
    name: 'Assiduo alla bacheca',
    desc: 'Completa 10 contratti settimanali dei sotterranei della Sala della Lanterna.',
  },
  dgn_guild_fifty_contracts: {
    name: 'Veterano dei contratti',
    desc: 'Completa 50 contratti settimanali dei sotterranei della Sala della Lanterna.',
  },
  feat_guild_writ_runner: {
    name: 'Corriere dei Mandati',
    desc: 'Acquistato da Garrick Holt, quartiermastro della Sala della Lanterna, per 6 Sigilli della Lanterna.',
    title: 'Corriere dei Mandati',
  },
  feat_guild_hallsworn: {
    name: 'Giurato della Sala',
    desc: 'Acquistato da Garrick Holt, quartiermastro della Sala della Lanterna, per 14 Sigilli della Lanterna.',
    title: 'Giurato della Sala',
  },
  feat_guild_of_lantern_hall: {
    name: 'Della Sala della Lanterna',
    desc: 'Acquistato da Garrick Holt, quartiermastro della Sala della Lanterna, per 24 Sigilli della Lanterna.',
    title: 'della Sala della Lanterna',
  },
  feat_gourdlight_guise: {
    name: 'Travestimento della Notte delle zucche',
    desc: 'Possiedi una Testa di zucca intagliata, presa al Vecchio Thatchgrin nel suo campo oltre il Prato dei cinghiali durante la Notte delle zucche.',
  },
  feat_old_thatchgrin: {
    name: 'Stoppie e cenere',
    desc: 'Aiuta a sconfiggere il Vecchio Thatchgrin nel suo orto di zucche oltre il Prato dei cinghiali durante la Notte delle zucche.',
  },
  feat_title_gourdlit: {
    name: 'L’Illuminato dalle zucche',
    desc: 'Leggi una Pergamena dell’Illuminato dalle zucche, ottenuta da Hester Gourdwick in cambio di Dolcetti della Notte delle zucche durante l’evento.',
    title: 'l’Illuminato dalle zucche',
  },
  feat_title_trickster: {
    name: 'Burlone',
    desc: 'Leggi una Pergamena del Burlone, ottenuta da Hester Gourdwick in cambio di Dolcetti della Notte delle zucche durante l’evento.',
    title: 'Burlone',
  },
  feat_title_hollow_grinned: {
    name: 'Il Sorriso cavo',
    desc: 'Leggi una Pergamena del Sorriso cavo, ottenuta da Hester Gourdwick in cambio di Dolcetti della Notte delle zucche durante l’evento.',
    title: 'dal Sorriso cavo',
  },
  feat_pumpkin_hunter: {
    name: 'Cacciatore di zucche',
    desc: 'Trova tutte le Zucche infestate nascoste nel mondo durante la Notte delle zucche.',
    title: 'il Cavo',
  },
  feat_gourdlight_doorsteps: {
    name: 'Ogni soglia',
    desc: 'Chiedi dolcetto o scherzetto a tutti gli abitanti che rispondono alla porta a Eastbrook, Fenbridge e Highwatch durante la Notte delle zucche.',
  },
  feat_gourdlight_errands: {
    name: 'Agli ordini di Hester',
    desc: 'Completa almeno una volta ciascuna delle commissioni a rotazione di Hester Gourdwick per la Notte delle zucche.',
  },
  feat_gourdlight_frights: {
    name: 'Tre città spaventate',
    desc: 'Durante la commissione Bu! di Hester, spaventa un abitante in ciascuna città: Eastbrook, Fenbridge e Highwatch.',
  },
  feat_gourdlight_eve_complete: {
    name: 'La Notte delle zucche dall’inizio alla fine',
    desc: 'Completa tutta la Notte delle zucche: sconfiggi il Vecchio Thatchgrin, trova tutte le Zucche infestate, completa ogni commissione di Hester, bussa a ogni porta e spaventa un abitante in ciascuna delle tre città.',
    title: 'il Giurato delle zucche',
  },
  dgn_helper_helper: {
    name: 'Soccorritore',
    desc: "Aiuta un gruppo a sconfiggere il boss finale di un dungeon eroico o di un'incursione 10 volte mentre possiedi già il blocco del bottino di quella run.",
    title: 'il Soccorritore',
  },
  dgn_helper_assistant: {
    name: 'Assistente',
    desc: "Aiuta un gruppo a sconfiggere il boss finale di un dungeon eroico o di un'incursione 25 volte mentre possiedi già il blocco del bottino di quella run.",
    title: "l'Assistente",
  },
  dgn_helper_oathkeeper: {
    name: 'Mantenitore del Giuramento',
    desc: "Aiuta un gruppo a sconfiggere il boss finale di un dungeon eroico o di un'incursione 50 volte mentre possiedi già il blocco del bottino di quella run.",
    title: 'il Mantenitore del Giuramento',
  },
  dgn_helper_lightbearer: {
    name: 'Portatore di Luce',
    desc: "Aiuta un gruppo a sconfiggere il boss finale di un dungeon eroico o di un'incursione 100 volte mentre possiedi già il blocco del bottino di quella run.",
    title: 'il Portatore di Luce',
  },
  dgn_helper_selfless: {
    name: 'Altruista',
    desc: "Aiuta un gruppo a sconfiggere il boss finale di un dungeon eroico o di un'incursione 250 volte mentre possiedi già il blocco del bottino di quella run.",
    title: "l'Altruista",
  },
  dgn_riftforged: {
    name: 'Forgiato nello Squarcio',
    desc: 'Forgia il tuo primo Anello Forgiato nello Squarcio.',
  },
  dgn_bound_to_the_beyond: {
    name: "Legato all'Aldilà",
    desc: 'Porta il tuo Anello Forgiato nello Squarcio al leggendario Anello della Trascendenza.',
  },
  dgn_flawless_resonance: {
    name: 'Risonanza Impeccabile',
    desc: "Riempi tutte e quattro le prese dell'Anello della Trascendenza con gemme di rango SS o superiore.",
  },
  dgn_transcendence: {
    name: 'Trascendenza',
    desc: "Riempi tutte e quattro le prese dell'Anello della Trascendenza con gemme di rango SSS.",
  },
  dgn_master_of_the_rift: {
    name: 'Maestro dello Squarcio',
    desc: "Ottieni Forgiato nello Squarcio, Legato all'Aldilà, Risonanza Impeccabile e Trascendenza.",
    title: 'Maestro dello Squarcio',
  },
};
