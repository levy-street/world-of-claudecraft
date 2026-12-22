// Deed name / desc / title locale table for pt_BR (data-as-code, size-exempt).
// One per-base-locale chunk behind DEED_LOCALE_LOADERS in deed_i18n.ts, so a
// visitor downloads only their own locale's deed strings. Split verbatim from
// the former deed_i18n.newlocales.ts single chunk; values carry no em or en
// dashes (repo copy rule). English (en / en_CA) resolves to the authored
// source before this table is consulted.
import type { DeedLocaleTable } from '../deed_i18n';

export const table: DeedLocaleTable = {
  prog_ready_for_an_adventure: {
    name: 'Pronto para uma Aventura',
    desc: 'Forme-se na Costa da Provação: termine cada lição na ilha e depois toque o sino da balsa para voltar a Eastbrook.',
  },
  exp_dawnhold_castle: {
    name: 'Uma Porta Aberta no Jardim',
    desc: 'Visite o Castelo Dawnhold e passeie por seus salões ensolarados do jardim.',
  },
  exp_the_last_keep: {
    name: 'Os Salões Silenciosos',
    desc: 'Atravesse as portas do Último Reduto e percorra seus salões silenciosos.',
  },
  pvp_bg_first_capture: {
    name: 'Bandeira em Mãos',
    desc: 'Capture uma bandeira em Campos de Thornhollow.',
  },
  pvp_bg_first_win: {
    name: 'O Vale Resiste',
    desc: 'Vença uma partida em Campos de Thornhollow.',
  },
  pvp_bg_wins_25: {
    name: 'Guardião do Vale',
    desc: 'Vença 25 partidas em Campos de Thornhollow.',
    title: 'Portador da Bandeira',
  },
  pvp_bg_captures_100: {
    name: 'Cem Bandeiras',
    desc: 'Capture 100 bandeiras em Campos de Thornhollow ao longo da sua carreira.',
  },
  dgn_rift: {
    name: 'Andarilho da Fenda',
    desc: 'Limpe uma Fenda derrotando o chefe do andar.',
  },
  dgn_rift_s_rank: {
    name: 'Soberano da Fenda',
    desc: 'Limpe uma Fenda de nível S, o grau mais difícil que um portal de Fenda pode gerar.',
  },
  pvp_honor_sergeant: {
    name: 'Quebra-linhas',
    desc: 'Ganhe 10.000 de Honra ao longo da vida. Gastá-la nunca custa o posto.',
    title: 'Quebra-linhas',
  },
  pvp_honor_knight_lieutenant: {
    name: 'Devastador de campos',
    desc: 'Ganhe 40.000 de Honra ao longo da vida, uma temporada de guerra de verdade nas costas.',
    title: 'Devastador de campos',
  },
  pvp_honor_field_marshal: {
    name: 'Coroado pela guerra',
    desc: 'Ganhe 150.000 de Honra ao longo da vida. Raro em qualquer reino, e deveria ser.',
    title: 'Coroado pela guerra',
  },
  chr_drakemaw_broodlord: {
    name: 'Quebra-Ninhada',
    desc: 'Derrote um Senhor da Ninhada de Drakemaw em meio aos seus ovos, enfrentando o brado, o golpe em arco e o fogo.',
  },
  chr_maw_matriarch: {
    name: 'O Céu Se Cala',
    desc: 'Derrote Cindraleth, a Matriarca das Fauces, em seu poleiro na cratera acima do Drakemaw.',
  },
  chr_frostveil_gatherer: {
    name: 'Colheita nos terracos',
    desc: 'Colha um veio de minerio, um bosque de madeira e um canteiro de ervas em Frostveil.',
  },
  chr_frostveil_first_cast: {
    name: 'Primeiro gelo no lago',
    desc: 'Pesque um peixe nas aguas de Frostveil.',
  },
  chr_amberfall_gatherer: {
    name: 'A colheita de Amberfall',
    desc: 'Colha um veio de minerio, um bosque de madeira e um canteiro de ervas em Amberfall.',
  },
  chr_amberfall_first_cast: {
    name: 'Uma pesca do grande charco',
    desc: 'Pesque um peixe nas aguas de Amberfall.',
  },
  chr_nightbloom_gatherer: {
    name: 'A colheita sonhadora',
    desc: 'Colha um veio de minerio, um bosque de madeira e um canteiro de ervas em Nightbloom.',
  },
  chr_nightbloom_first_cast: {
    name: 'Uma Onda na Fonte Lunar',
    desc: 'Pesque um peixe nas aguas de Nightbloom.',
  },
  chr_wraithwood_gatherer: {
    name: 'Colheita sob a copa',
    desc: 'Colha um veio de minerio, um bosque de madeira e um canteiro de ervas em Wraithwood.',
  },
  chr_wraithwood_first_cast: {
    name: 'Um arremesso na baia espelhada',
    desc: 'Pesque um peixe nas aguas de Wraithwood.',
  },
  chr_palmreach_gatherer: {
    name: 'Colheita na praia das palmeiras',
    desc: 'Colha um veio de minerio, um bosque de madeira e um canteiro de ervas em Palmreach.',
  },
  chr_palmreach_first_cast: {
    name: 'Arremesso na lagoa safira',
    desc: 'Pesque um peixe nas aguas de Palmreach.',
  },
  chr_evergarden_gatherer: {
    name: 'A fartura do parterre',
    desc: 'Colha um veio de minerio, um bosque de madeira e um canteiro de ervas em Evergarden.',
  },
  chr_evergarden_first_cast: {
    name: 'Um arremesso no lago de petalas',
    desc: 'Pesque um peixe nas aguas de Evergarden.',
  },
  pvp_card_duel_first_win: {
    name: 'Regras da Casa',
    desc: 'Vença um Duelo de Cartas no Mestre das Cartas.',
  },
  prog_first_steps: {
    name: 'Primeiros Passos',
    desc: 'Alcance o nível 2 e dê o primeiro passo em uma longa estrada.',
  },
  prog_finding_your_feet: {
    name: 'Pegando o Jeito',
    desc: 'Alcance o nível 5; as terras selvagens já parecem um pouco menores.',
  },
  prog_double_digits: {
    name: 'Dois Dígitos',
    desc: 'Alcance o nível 10 e desbloqueie seus talentos.',
  },
  prog_the_long_middle: {
    name: 'O Longo Meio do Caminho',
    desc: 'Alcance o nível 15.',
  },
  prog_level_cap: {
    name: 'A Vista do Topo',
    desc: 'Alcance o nível 20, o nível máximo.',
  },
  prog_well_rested: {
    name: 'Bem Descansado',
    desc: 'Acomode-se em uma estalagem até acumular experiência de descanso.',
  },
  prog_talented: {
    name: 'Um Ponto Bem Gasto',
    desc: 'Gaste seu primeiro ponto de talento.',
  },
  prog_specialized: {
    name: 'Declaração de Intenções',
    desc: 'Escolha uma especialização e aprenda sua habilidade emblemática.',
  },
  prog_deep_roots: {
    name: 'Raízes Profundas',
    desc: 'Gaste um ponto de talento em um talento da fileira final.',
  },
  prog_full_build: {
    name: 'O Seis Completo',
    desc: 'Selecione uma opção em cada uma das seis fileiras de talentos numa única configuração.',
  },
  prog_veteran: {
    name: 'Veterano',
    desc: 'Acumule 250.000 de experiência ao longo da vida.',
    title: 'Veterano',
  },
  prog_champion: {
    name: 'Campeão',
    desc: 'Acumule 500.000 de experiência ao longo da vida.',
    title: 'Campeão',
  },
  prog_paragon: {
    name: 'Paragão',
    desc: 'Acumule 1.000.000 de experiência ao longo da vida.',
    title: 'Paragão',
  },
  prog_mythic: {
    name: 'Mítico',
    desc: 'Acumule 2.500.000 de experiência ao longo da vida.',
    title: 'Mítico',
  },
  prog_eternal: {
    name: 'Eterno',
    desc: 'Acumule 5.000.000 de experiência ao longo da vida.',
    title: 'Eterno',
  },
  prog_prestige: {
    name: 'Começar de Novo',
    desc: 'Alcance o nível máximo, encha a barra mais uma vez e reivindique o posto de prestígio 1.',
  },
  prog_prestige_5: {
    name: 'Velhos Hábitos',
    desc: 'Alcance o posto de prestígio 5.',
  },
  prog_prestige_10: {
    name: 'Movimento Perpétuo',
    desc: 'Alcance o posto de prestígio 10.',
  },
  prog_first_harvest: {
    name: 'Frutos do Campo',
    desc: 'Colha seu primeiro ponto de coleta.',
  },
  prog_mining_100: {
    name: 'Minério no Sangue',
    desc: 'Alcance 100 de proficiência em Mineração.',
  },
  prog_logging_100: {
    name: 'Talhador de Cerne',
    desc: 'Alcance 100 de proficiência em Lenharia.',
  },
  prog_herbalism_100: {
    name: 'Mestre da Campina',
    desc: 'Alcance 100 de proficiência em Herborismo.',
  },
  prog_master_gatherer: {
    name: 'Mestre Coletor',
    desc: 'Alcance 100 de proficiência em três ofícios de coleta quaisquer.',
  },
  prog_jewelcrafting_rare: {
    name: 'Polido até Brilhar',
    desc: 'Crie seu primeiro item de nível raro em Joalheria.',
  },
  prog_jewelcrafting_50: {
    name: 'Faceta e Filigrana',
    desc: 'Alcance 50 de perícia em Joalheria.',
  },
  prog_grandmaster_jewelcrafting: {
    name: 'Grão-mestre de Joalheria',
    title: 'Grão-mestre de Joalheria',
    desc: 'Alcance 125 de perícia em Joalheria, o topo absoluto do ofício.',
  },
  prog_inscription_rare: {
    name: 'Escrito com Tinta Fina',
    desc: 'Crie seu primeiro item de nível raro em Inscrição.',
  },
  prog_inscription_50: {
    name: 'Pena e Pigmento',
    desc: 'Alcance 50 de perícia em Inscrição.',
  },
  prog_grandmaster_inscription: {
    name: 'Grão-mestre de Inscrição',
    title: 'Grão-mestre de Inscrição',
    desc: 'Alcance 125 de perícia em Inscrição, o topo absoluto do ofício.',
  },
  col_deepest_cast: {
    name: 'A Pesca Mais Profunda',
    desc: 'Obtenha uma Vara de Pesca Clockreel, a única que alcança as capturas mais profundas.',
  },
  prog_first_planting: {
    name: 'Semeando o Começo',
    desc: 'Plante seu primeiro cultivo num canteiro.',
  },
  chr_vale_first_harvest: {
    name: 'Primeiros Frutos do Vale',
    desc: 'Colha seu primeiro cultivo viçoso de um canteiro no Vale de Eastbrook.',
  },
  chr_marsh_first_harvest: {
    name: 'Brotos na Turfa',
    desc: 'Colha seu primeiro cultivo viçoso de um canteiro no Pântano de Mirefen.',
  },
  chr_peaks_first_harvest: {
    name: 'Uma Colheita entre as Escarpas',
    desc: 'Colha seu primeiro cultivo viçoso de um canteiro nas Alturas de Thornpeak.',
  },
  chr_evergarden_first_harvest: {
    name: 'Um Canteiro no Paraíso',
    desc: 'Colha seu primeiro cultivo viçoso de um canteiro no Evergarden.',
  },
  prog_farming_100: {
    name: 'Mestre da Colheita',
    title: 'Mestre da Colheita',
    desc: 'Alcance 100 de proficiência em Agricultura.',
  },
  col_farm_roster: {
    name: 'Todos os Sulcos Preenchidos',
    desc: 'Colha todo cultivo produzido pelos quatro jardins.',
  },
  prog_field_to_feast: {
    name: 'Do Campo ao Banquete',
    desc: 'Cozinhe um banquete Apex, a mesa da qual uma raide inteira come.',
  },
  prog_first_craft: {
    name: 'Feito à Mão',
    desc: 'Conclua sua primeira criação bem-sucedida.',
  },
  prog_craft_specialist: {
    name: 'Segredos do Ofício',
    desc: 'Alcance 75 de perícia em um único ofício e desbloqueie suas vantagens de especialização.',
  },
  prog_around_the_ring: {
    name: 'A Volta do Anel',
    desc: 'Alcance 25 de perícia em cinco ofícios diferentes.',
  },
  cmb_first_blood: {
    name: 'Primeiro Sangue',
    desc: 'Derrote seu primeiro inimigo.',
  },
  cmb_slayer: { name: 'Matador', desc: 'Derrote 1.000 inimigos.' },
  cmb_legion_of_one: {
    name: 'Legião de Um Só',
    desc: 'Derrote 10.000 inimigos.',
  },
  cmb_heavy_hitter: {
    name: 'Mão Pesada',
    desc: 'Cause 500.000 de dano no total.',
  },
  cmb_critical_eye: {
    name: 'Olho Crítico',
    desc: 'Acerte 500 golpes críticos.',
  },
  cmb_giantslayer: {
    name: 'Mata-Gigantes',
    desc: 'Dê o golpe fatal em um inimigo pelo menos cinco níveis acima do seu.',
  },
  cmb_first_fall: {
    name: 'Levanta, Sacode a Poeira',
    desc: 'Morra pela primeira vez; acontece até com os melhores.',
  },
  dgn_hollow_crypt: {
    name: 'Quebra-Criptas',
    desc: 'Derrote Morthen o Gravecaller na Cripta Vazia.',
  },
  dgn_sunken_bastion: {
    name: 'Fogbinder Desatado',
    desc: 'Derrote Vael, o Fogbinder, no Bastião Submerso.',
  },
  dgn_drowned_temple: {
    name: 'Afogando a Lua',
    desc: 'Derrote Ysolei, Avatar da Lua Afogada, no Templo Afogado.',
  },
  dgn_gravewyrm_sanctum: {
    name: 'O Wyrm Lá Embaixo',
    desc: 'Derrote Korzul o Gravewyrm no Santuário do Gravewyrm.',
  },
  dgn_hollow_crypt_heroic: {
    name: 'Heroico: A Cripta Vazia',
    desc: 'Derrote Morthen o Gravecaller na Cripta Vazia na dificuldade Heroica.',
  },
  dgn_sunken_bastion_heroic: {
    name: 'Heroico: O Bastião Submerso',
    desc: 'Derrote Vael, o Fogbinder, no Bastião Submerso na dificuldade Heroica.',
  },
  dgn_drowned_temple_heroic: {
    name: 'Heroico: O Templo Afogado',
    desc: 'Derrote Ysolei, Avatar da Lua Afogada, no Templo Afogado na dificuldade Heroica.',
  },
  dgn_gravewyrm_sanctum_heroic: {
    name: 'Heroico: Santuário do Gravewyrm',
    desc: 'Derrote Korzul o Gravewyrm no Santuário do Gravewyrm na dificuldade Heroica.',
  },
  dgn_nythraxis: {
    name: 'Flagelo Nunca Mais',
    desc: 'Derrote Nythraxis, Flagelo de Thornpeak, além da porta real selada.',
  },
  dgn_nythraxis_heroic: {
    name: 'Heroico: Flagelo Nunca Mais',
    desc: 'Derrote Nythraxis, Flagelo de Thornpeak, na dificuldade Heroica.',
  },
  dgn_thornpeak_rounds: {
    name: 'Fazendo a Ronda',
    desc: 'Limpe a Cripta Vazia, o Bastião Submerso, o Templo Afogado e o Santuário do Gravewyrm.',
  },
  dgn_deepward: {
    name: 'Guarda das Profundezas',
    desc: 'Conquiste todas as masmorras, a raide e as duas incursões na dificuldade Heroica.',
  },
  dgn_mark_circuit: {
    name: 'O Circuito Completo',
    desc: 'Ganhe Marcas Heroicas das quatro masmorras Heroicas em um único dia.',
  },
  dgn_boss_clears_50: {
    name: 'Cinquenta Portas Depois',
    desc: 'Derrote 50 chefes finais de masmorra.',
  },
  dgn_morthen_flawless: {
    name: 'Nenhum Osso Fora do Lugar',
    desc: 'Derrote Morthen o Gravecaller na dificuldade Heroica sem que nenhum membro do grupo morra.',
  },
  dgn_morthen_trio: {
    name: 'Três Contra a Cova',
    desc: 'Derrote Morthen o Gravecaller com três jogadores ou menos.',
  },
  dgn_olen_arc: {
    name: 'Desvie do Ceifador',
    desc: 'Derrote o Cavaleiro-comandante Olen sem que o Arco Ceifante dele atinja ninguém além do alvo atual.',
  },
  dgn_vael_thralls: {
    name: 'Nenhum Servo Meu',
    desc: 'Derrote Vael, o Fogbinder, com todos os Servos afogados que ele convoca já mortos.',
  },
  dgn_ysolei_moonspawn: {
    name: 'Até a Última Cria da Lua',
    desc: 'Derrote Ysolei com todas as Crias da Lua que ela convoca já mortas.',
  },
  dgn_ysolei_flawless: {
    name: 'Olhos Secos',
    desc: 'Derrote Ysolei, Avatar da Lua Afogada, na dificuldade Heroica sem que nenhum membro do grupo morra.',
  },
  dgn_velkhar_bonewalkers: {
    name: 'Fiquem Enterrados',
    desc: 'Derrote o Grande necromante Velkhar com todos os Andarilhos de ossos erguidos destruídos antes de ele cair.',
  },
  dgn_korzul_flawless: {
    name: 'Mata-Wyrm',
    desc: 'Derrote Korzul o Gravewyrm na dificuldade Heroica sem que nenhum membro do grupo morra.',
    title: 'Mata-Wyrm',
  },
  dgn_sanctum_speed: {
    name: 'Corrida no Santuário',
    desc: 'Derrote Korzul o Gravewyrm em até 15 minutos após seu grupo reivindicar o Santuário do Gravewyrm.',
  },
  dgn_nythraxis_gravebreaker: {
    name: 'Perante Rei Nenhum',
    desc: 'Derrote Nythraxis sem que o Quebra-Túmulos atinja ninguém além do alvo atual dele.',
  },
  dgn_nythraxis_wardens: {
    name: 'Guardiões das Pedras de Guarda',
    desc: 'Derrote Nythraxis com toda Fúria Imortal interrompida antes de acertar.',
  },
  dgn_nythraxis_deathless: {
    name: 'Mais Imortal, Impossível',
    desc: 'Derrote Nythraxis, Flagelo de Thornpeak, na dificuldade Heroica sem que um único membro da raide morra.',
    title: 'o Imortal',
  },
  cmb_thunzharr: {
    name: 'A Montanha Caiu',
    desc: 'Derrube Thunzharr, o Pico Desperto, em Stormcrag.',
  },
  cmb_thunzharr_unbroken: {
    name: 'Quebra-Picos',
    desc: 'Derrube Thunzharr, o Pico Desperto, sem morrer do seu primeiro golpe ao último suspiro dele.',
    title: 'Quebra-Picos',
  },
  cmb_thunzharr_ten: {
    name: 'Hábito de Montanhas',
    desc: 'Derrube Thunzharr, o Pico Desperto, dez vezes.',
  },
  dlv_reliquary: {
    name: 'Incursor do Relicário',
    desc: 'Limpe o Relicário Desmoronado.',
  },
  dlv_reliquary_heroic: {
    name: 'Heroico: O Relicário Desmoronado',
    desc: 'Limpe o Relicário Desmoronado no nível Heroico.',
  },
  dlv_litany: { name: 'Cale a Ladainha', desc: 'Limpe a Ladainha Afogada.' },
  dlv_litany_heroic: {
    name: 'Heroico: A Ladainha Afogada',
    desc: 'Limpe a Ladainha Afogada no nível Heroico.',
  },
  dlv_lore_journal: {
    name: 'Marginália',
    desc: 'Desbloqueie todas as cinco entradas do diário de incursão.',
  },
  dlv_companion_max: {
    name: 'Uma Amiga nas Profundezas',
    desc: 'Eleve uma companheira de incursão ao posto mais alto dela.',
  },
  dlv_companions_both: {
    name: 'Duas Lanternas Acesas',
    desc: 'Eleve as duas companheiras de incursão, a Acólita Tessa e Edda Reedhand, ao posto mais alto delas.',
  },
  dlv_clears_50: { name: 'Cinquenta Braças', desc: 'Complete 50 incursões.' },
  dlv_solo_heroic: {
    name: 'Dois Já É Demais',
    desc: 'Limpe uma incursão de nível Heroico sem nenhum outro jogador, apenas você e sua companheira.',
  },
  dlv_tumbler_premium: {
    name: 'O Caminho dos Pinos, Dominado',
    desc: 'Abra um baú protegido do relicário na aposta mais alta, sem falhas em sua única tentativa.',
  },
  dlv_rite_flawless: {
    name: 'Sem Tirar Nem Pôr',
    desc: 'Complete o Rito do Relicário Afogado sem um único erro.',
  },
  dlv_varric_ringers: {
    name: 'Os Sinos Emudecem',
    desc: 'Derrote o Diácono Vandric com todos os Sineiros Fúnebres que ele ergue já abatidos.',
  },
  dlv_nhalia_bells: {
    name: 'Aquieta-Sinos',
    desc: 'Derrote a Irmã Nhalia, o Cântico Afogado, sem que nenhum membro do grupo seja atingido por um Sino Badalante.',
    title: 'Aquieta-Sinos',
  },
  chr_vale_chapter_i: {
    name: 'Crônica do Vale, Capítulo I',
    desc: 'Termine o primeiro capítulo da crônica de Saul: as primeiras tarefas de Eastbrook, o traçado do Vale e um primeiro gosto de seus ofícios.',
  },
  chr_vale_chapter_ii: {
    name: 'Crônica do Vale, Capítulo II',
    desc: 'Conclua o segundo capítulo da crônica de Saul: derrote bandidos, múrlocs e vermes da mina, e enfrente o Relicário.',
  },
  chr_vale_chapter_iii: {
    name: 'Crônica do Vale',
    desc: 'Acompanhe a história do Vale até o fim: o Gravecaller desmascarado, a Cripta Vazia purificada e cada terror nomeado do Vale abatido.',
    title: 'do Vale',
  },
  chr_vale_gatherer: {
    name: 'Vivendo da Terra',
    desc: 'Colha um veio de minério, um bosque de madeira e um canteiro de ervas no Vale de Eastbrook.',
  },
  chr_vale_first_cast: {
    name: 'Algo no Lago Espelho',
    desc: 'Pesque um peixe nas águas do Vale de Eastbrook.',
  },
  chr_vale_packbreaker: {
    name: 'Quebra-Alcateia',
    desc: 'Mate 3 Lobos da floresta em 10 segundos.',
  },
  chr_vale_cup_debut: {
    desc: 'Entre em campo e toque na bola em uma partida da Copa do Vale no Sowfield. As partidas da Copa do Vale não podem mais ser jogadas, então isso não pode mais ser obtido.',
    name: 'Candidato ao Balde de Cobre',
  },
  chr_vale_rares: {
    name: 'Terrores do Vale',
    desc: 'Mate os cinco terrores nomeados do Vale de Eastbrook: Velho Greyjaw, Mogger, Grix o Rei dos Túneis, Capitão Verlan e Maldrec o Atador-de-espectros.',
  },
  chr_marsh_chapter_i: {
    name: 'Crônica do Pântano, Capítulo I',
    desc: 'Termine o primeiro capítulo da crônica de Osric Fenn: atenda à convocação de Fenbridge, proteja a passagem elevada e aprenda o feitio do brejo.',
  },
  chr_marsh_chapter_ii: {
    name: 'Crônica do Pântano, Capítulo II',
    desc: 'Termine o segundo capítulo da crônica de Osric Fenn: as viúvas expulsas a fogo, os afogados postos para descansar, o Bacalhau-Padrinho fisgado e a Ladainha enfrentada.',
  },
  chr_marsh_chapter_iii: {
    name: 'Crônica de Mirefen',
    desc: 'Acompanhe a história do brejo até o fim: o acampamento do culto desfeito, o Fogbinder silenciado no Bastião Submerso e cada terror nomeado da névoa abatido.',
    title: 'de Mirefen',
  },
  chr_marsh_gatherer: {
    name: 'Coleta em Fenbridge',
    desc: 'Colha um veio de minério, um bosque de madeira e um canteiro de ervas no Pântano de Mirefen.',
  },
  chr_marsh_unburst: {
    name: 'Não Fique nos Esporos',
    desc: 'Mate 8 Inchaços do brejo sem ser apanhado pela explosão de seus Esporos Cáusticos.',
  },
  chr_marsh_hush_the_mending: {
    name: 'Cale a Cura',
    desc: 'No Acampamento Gravecaller, mate um Restaurador Gravecaller antes de qualquer um dos cultistas aos cuidados dele.',
  },
  chr_marsh_rares: {
    name: 'Nomes na Névoa',
    desc: 'Mate os três terrores nomeados do Pântano de Mirefen: Mirejaw, o Voraz; Sloomtooth o Afogado; e a Irmã Nhalia.',
  },
  chr_peaks_chapter_i: {
    name: 'Crônica dos Picos, Capítulo I',
    desc: 'Termine o primeiro capítulo da crônica de Zenzie: limpe a estrada da crista, esvazie as tocas e conheça cada caminho que Highwatch guarda.',
  },
  chr_peaks_chapter_ii: {
    name: 'Crônica dos Picos, Capítulo II',
    desc: 'Termine o segundo capítulo da crônica de Zenzie: desfaça o acampamento de guerra de Drogmar, decifre a tempestade que desperta e pise onde o Glimmermere reluz.',
  },
  chr_peaks_chapter_iii: {
    name: 'Crônica de Thornpeak',
    desc: 'Veja toda a história da montanha até o fim: os Broodsworn derrotados, o Santuário silenciado, o Pico Desperto abatido e cada terror nomeado das escarpas vencido.',
    title: 'de Thornpeak',
  },
  chr_peaks_sparring: {
    name: 'Treino de Muralha',
    desc: 'Cause 1.000 de dano total a um boneco de treino.',
  },
  chr_peaks_glimmer_cast: {
    name: 'Água Fria, Luz Mais Fria',
    desc: 'Pesque um peixe no Glimmermere.',
  },
  chr_peaks_moongate: {
    name: 'Pelo Portão Frio',
    desc: 'Atravesse o portão lunar na margem do Glimmermere.',
  },
  chr_peaks_waking_witness: {
    name: 'A Montanha Que Anda',
    desc: 'Ponha os olhos em Thunzharr, o Pico Desperto, enquanto ele caminha pela montanha.',
  },
  chr_peaks_rares: {
    name: 'Nomes Talhados na Rocha',
    desc: 'Mate os quatro terrores nomeados das Alturas de Thornpeak: o Capataz Veio de Ferro, Brutok Quebra-crânios, Voskar Asa-de-brasa e o Senhor da Medula Varkas.',
  },
  col_discovery_25: {
    name: 'Acumulador',
    desc: 'Descubra 25 itens diferentes (um item conta na primeira vez que entra em sua posse).',
  },
  col_discovery_75: {
    name: 'Pega Ladra',
    desc: 'Descubra 75 itens diferentes.',
  },
  col_discovery_150: {
    name: 'Gabinete de Curiosidades',
    desc: 'Descubra 150 itens diferentes.',
    title: 'o Curador',
  },
  col_discovery_250: {
    name: 'O Grande Catálogo',
    desc: 'Descubra 250 itens diferentes.',
  },
  col_first_rare: {
    name: 'Algo Azul',
    desc: 'Adquira seu primeiro item de qualidade rara.',
  },
  col_first_epic: {
    name: 'Nascido na Púrpura',
    desc: 'Adquira seu primeiro item de qualidade épica.',
  },
  col_first_legendary: {
    name: 'Que Laranja a Sua!',
    desc: 'Adquira seu primeiro item de qualidade lendária.',
  },
  col_set_vale_arcanist: {
    name: 'Regália do Arcanista do Vale',
    desc: 'Descubra cada peça da Regália do Arcanista do Vale.',
  },
  col_set_boundstone_vanguard: {
    name: 'Vanguarda Pedra-vínculo',
    desc: 'Descubra cada peça da Vanguarda Pedra-vínculo.',
  },
  col_set_greyjaw_stalker: {
    name: 'Equipamento do Espreitador de Greyjaw',
    desc: 'Descubra cada peça do Equipamento do Espreitador de Greyjaw.',
  },
  col_set_deathlord: {
    name: 'Equipamento de Batalha Barrowlord',
    desc: 'Descubra cada peça do Equipamento de Batalha Barrowlord.',
  },
  col_set_wyrmshadow: {
    name: 'Vestimentas Nightfang',
    desc: 'Descubra cada peça das Vestimentas Nightfang.',
  },
  col_set_necromancers: {
    name: 'Traje Mournweave',
    desc: 'Descubra cada peça do Traje Mournweave.',
  },
  col_set_crownforged: {
    name: 'Regália Bonewrought',
    desc: 'Descubra cada peça da Regália Bonewrought.',
  },
  col_set_nighttalon: {
    name: 'Pele Direfang',
    desc: 'Descubra cada peça da Pele Direfang.',
  },
  col_set_soulflame: {
    name: 'Regália Wraithfire',
    desc: 'Descubra cada peça da Regália Wraithfire.',
  },
  col_set_stormcallers: {
    name: 'Vestimentas Galecall',
    desc: 'Descubra cada peça das Vestimentas Galecall.',
  },
  col_seven_regalia: {
    name: 'O Guarda-Roupa Sétuplo',
    desc: 'Descubra cada peça de todas as sete famílias de armaduras épicas.',
    title: 'o Resplandecente',
  },
  col_true_colors: {
    name: 'Cores Verdadeiras',
    desc: 'Entre em campo vestindo qualquer aparência que não seja a padrão da sua classe.',
  },
  col_all_slots: {
    name: 'Dos Pés aos Onze',
    desc: 'Tenha um item equipado em cada um dos onze espaços de equipamento ao mesmo tempo.',
  },
  col_quartermaster_buyout: {
    name: 'Cliente Preferencial',
    desc: 'Descubra todas as dez peças de equipamento do estoque heroico do Intendente Vex.',
  },
  col_glimmerfin: {
    name: 'Lampejo de Esperança',
    desc: 'Pesque um Koi do Brilho Solar.',
  },
  col_full_creel: {
    name: 'Cesto Cheio',
    desc: 'Descubra todos os seis pescados comuns das águas do Vale, do Pântano e das Alturas.',
  },
  col_junk_drawer: {
    name: 'A Gaveta de Tralhas',
    desc: 'Descubra 10 itens diferentes de qualidade ruim.',
  },
  pvp_arena_first_match: {
    name: 'Areia nas Botas',
    desc: 'Dispute uma partida ranqueada no Coliseu das Cinzas, em qualquer uma das chaves.',
  },
  pvp_arena_first_win: {
    name: 'A Multidão Ruge',
    desc: 'Vença uma partida ranqueada de arena em qualquer uma das chaves.',
  },
  pvp_arena_1v1_1600: {
    name: 'Contendor do Coliseu',
    desc: 'Alcance 1600 de classificação na chave 1v1 da arena.',
  },
  pvp_arena_1v1_1750: {
    name: 'Rival do Coliseu',
    desc: 'Alcance 1750 de classificação na chave 1v1 da arena.',
  },
  pvp_arena_1v1_1900: {
    name: 'Gladiador',
    desc: 'Alcance 1900 de classificação na chave 1v1 da arena.',
    title: 'Gladiador',
  },
  pvp_arena_2v2_1600: {
    name: 'Força em Dobro',
    desc: 'Alcance 1600 de classificação na chave 2v2 da arena.',
  },
  pvp_arena_2v2_1750: {
    name: 'Dupla Temível',
    desc: 'Alcance 1750 de classificação na chave 2v2 da arena.',
  },
  pvp_arena_2v2_1900: {
    name: 'Parceria Perfeita',
    desc: 'Alcance 1900 de classificação na chave 2v2 da arena.',
  },
  pvp_duel_first_win: { name: 'Resolva Lá Fora', desc: 'Vença um duelo.' },
  pvp_duel_grace: {
    name: 'Uma Lição de Humildade',
    desc: 'Perca um duelo com a dignidade quase intacta.',
  },
  pvp_vcup_first_match: {
    desc: 'Conclua uma partida inteira da Copa do Vale no Sowfield, vencendo ou perdendo. As partidas da Copa do Vale não podem mais ser jogadas, então isso não pode mais ser obtido.',
    name: 'Chuteiras no Gramado',
  },
  pvp_vcup_first_win: {
    desc: 'Vença uma partida ranqueada da Copa do Vale. As partidas da Copa do Vale não podem mais ser jogadas, então isso não pode mais ser obtido.',
    name: 'A Primeira Taça',
  },
  pvp_vcup_wins_10: {
    desc: 'Vença 10 partidas ranqueadas da Copa do Vale. As partidas da Copa do Vale não podem mais ser jogadas, então isso não pode mais ser obtido.',
    name: 'Javalibolista Tarimbado',
  },
  pvp_vcup_wins_25: {
    desc: 'Vença 25 partidas ranqueadas da Copa do Vale. As partidas da Copa do Vale não podem mais ser jogadas, então isso não pode mais ser obtido.',
    name: 'Lenda do Javalibol',
    title: 'Lenda do Javalibol',
  },
  pvp_vcup_first_goal: {
    desc: 'Marque um gol em uma partida ranqueada da Copa do Vale. As partidas da Copa do Vale não podem mais ser jogadas, então isso não pode mais ser obtido.',
    name: 'Estreia no Placar',
  },
  pvp_vcup_hat_trick: {
    desc: 'Marque três gols na mesma partida ranqueada da Copa do Vale, na categoria 3v3 ou superior. As partidas da Copa do Vale não podem mais ser jogadas, então isso não pode mais ser obtido.',
    name: 'Herói do Hat-Trick',
  },
  pvp_vcup_golden_goal: {
    desc: 'Marque o gol de ouro que decide uma partida ranqueada da Copa do Vale. As partidas da Copa do Vale não podem mais ser jogadas, então isso não pode mais ser obtido.',
    name: 'Momento de Ouro',
  },
  pvp_vcup_first_save: {
    desc: 'Faça uma defesa como goleiro em uma partida ranqueada da Copa do Vale, na categoria 3v3 ou superior. Só conta um chute rápido o bastante para testar sua pegada; uma defesa fácil não conta. As partidas da Copa do Vale não podem mais ser jogadas, então isso não pode mais ser obtido.',
    name: 'Mãos Seguras',
  },
  pvp_vcup_clean_sheet: {
    desc: 'Vença uma partida ranqueada da Copa do Vale como goleiro sem sofrer gol, na categoria 3v3 ou superior. As partidas da Copa do Vale não podem mais ser jogadas, então isso não pode mais ser obtido.',
    name: 'Aqui Não Passa Nada',
  },
  pvp_vcup_guild_win: {
    desc: 'Vença uma partida ranqueada da Copa do Vale sob o estandarte da sua guilda. As partidas da Copa do Vale não podem mais ser jogadas, então isso não pode mais ser obtido.',
    name: 'Pelo Estandarte',
  },
  pvp_fiesta_first_bout: {
    desc: 'Lute uma partida Fiesta completa de 2v2, vencendo ou perdendo. As lutas Fiesta não são mais oferecidas na fila da Arena, então isso não pode mais ser obtido.',
    name: 'Penetra na Festa',
  },
  pvp_fiesta_first_win: {
    name: 'A Alma da Fiesta',
    desc: 'Vença uma luta Fiesta de 2v2. As lutas Fiesta não são mais oferecidas na fila da Arena, então isso não pode mais ser obtido.',
  },
  pvp_fiesta_double: {
    desc: 'Consiga duas quedas na Fiesta em até quatro segundos. As lutas Fiesta não são mais oferecidas na fila da Arena, então isso não pode mais ser obtido.',
    name: 'Dose Dupla de Encrenca',
  },
  pvp_fiesta_shutdown: {
    desc: 'Derrube um oponente da Fiesta que esteja em uma sequência de três ou mais. As lutas Fiesta não são mais oferecidas na fila da Arena, então isso não pode mais ser obtido.',
    name: 'Estraga-Prazeres',
  },
  pvp_fiesta_full_build: {
    desc: 'Vença uma luta Fiesta com um aprimoramento fixado nas três ondas. As lutas Fiesta não são mais oferecidas na fila da Arena, então isso não pode mais ser obtido.',
    name: 'Vestido para a Ocasião',
  },
  pvp_fiesta_powerups: {
    desc: 'Pegue cada um dos quatro aprimoramentos do anel pelo menos uma vez: Demônio da Velocidade, Colosso, Botas Lunares e Berserker. As lutas Fiesta não são mais oferecidas na fila da Arena, então isso não pode mais ser obtido.',
    name: 'Um de Cada',
  },
  pvp_fiesta_five_kills: {
    desc: 'Consiga cinco quedas em uma única luta Fiesta. As lutas Fiesta não são mais oferecidas na fila da Arena, então isso não pode mais ser obtido.',
    name: 'Carregando a Festa nas Costas',
  },
  soc_first_party: {
    name: 'Juntos É Melhor',
    desc: 'Entre em um grupo com outro jogador.',
  },
  soc_full_house: {
    name: 'Casa Cheia',
    desc: 'Conclua uma masmorra com um grupo completo de cinco.',
  },
  soc_guild_joined: {
    name: 'Sob o Mesmo Estandarte',
    desc: 'Torne-se membro de uma guilda.',
  },
  soc_guild_founded: {
    name: 'A Pena do Fundador',
    desc: 'Funde a sua própria guilda.',
  },
  soc_first_trade: {
    name: 'Troca Justa',
    desc: 'Conclua uma troca com outro jogador.',
  },
  soc_first_sale: {
    name: 'Aberto para Negócios',
    desc: 'Recolha as moedas da sua primeira venda no Mercado Mundial.',
  },
  soc_steady_custom: {
    name: 'Freguesia Fiel',
    desc: 'Recolha um total vitalício de 10 de ouro em vendas no Mercado Mundial.',
  },
  soc_market_magnate: {
    name: 'Magnata do Mercado',
    desc: 'Recolha um total vitalício de 100 de ouro em vendas no Mercado Mundial.',
    title: 'Magnata',
  },
  soc_by_ravens_wing: {
    name: 'Nas Asas do Corvo',
    desc: 'Envie uma carta pelo Correio do Corvo levando moedas ou uma encomenda.',
  },
  soc_room_for_more: {
    name: 'Espaço para Mais',
    desc: 'Compre sua primeira expansão de banco.',
  },
  soc_gilded_strongbox: {
    name: 'A Arca Dourada',
    desc: 'Compre cada expansão de banco que os tesoureiros tiverem à venda.',
  },
  soc_meet_bursar: {
    name: 'Em Fernando Confiamos',
    desc: 'Apresente seus respeitos ao Tesoureiro Fernando, guardião da Arca Dourada em Eastbrook.',
  },
  soc_pocket_money: {
    name: 'Dinheiro no Bolso',
    desc: 'Saqueie um total vitalício de 1 de ouro em moedas.',
  },
  soc_heavy_purse: {
    name: 'Bolsa Pesada',
    desc: 'Saqueie um total vitalício de 10 de ouro em moedas.',
  },
  soc_wyrms_hoard: {
    name: 'O Tesouro de um Wyrm',
    desc: 'Saqueie um total vitalício de 100 de ouro em moedas.',
  },
  soc_civic_duty: {
    name: 'Dever Cívico',
    desc: 'Aloque seu primeiro ponto de Foco da Cidade.',
  },
  exp_long_road_north: {
    name: 'A Longa Estrada para o Norte',
    desc: 'Visite os três povoados principais: Eastbrook, Fenbridge e Highwatch.',
  },
  exp_vale_wayfarer: {
    name: 'Andarilho do Vale',
    desc: 'Visite todos os onze locais nomeados do Vale de Eastbrook.',
  },
  exp_marsh_wayfarer: {
    name: 'Andarilho do Pântano',
    desc: 'Visite todos os oito locais nomeados do Pântano de Mirefen.',
  },
  exp_peaks_wayfarer: {
    name: 'Andarilho das Alturas',
    desc: 'Visite todos os dez locais nomeados das Alturas de Thornpeak.',
  },
  exp_world_traveler: {
    name: 'Viajante do Mundo',
    desc: 'Conquiste o feito de andarilho das três zonas.',
    title: 'o Andarilho',
  },
  exp_something_shiny: {
    name: 'Algo Brilhante',
    desc: 'Pegue um objeto cintilante do chão.',
  },
  exp_first_ore: {
    name: 'Picareta Encontra Pedra',
    desc: 'Colete seu primeiro veio de minério.',
  },
  exp_first_timber: {
    name: 'Madeira!',
    desc: 'Colete seu primeiro ponto de madeira.',
  },
  exp_first_herb: {
    name: 'Dedo Verde',
    desc: 'Colha seu primeiro ponto de ervas.',
  },
  feat_era_cap: {
    name: 'Cria da Primeira Era',
    desc: 'Alcançou o nível 20 enquanto a Primeira Era estava em vigor.',
  },
  feat_book_complete: {
    name: 'O Livro Inteiro',
    desc: 'Conquiste cada feito do Livro dos Feitos.',
  },
  feat_brightwood_relic: {
    name: 'Brightwood na Lembrança',
    desc: 'Guarde uma relíquia da velha Brightwood: o Gibão de couro de sarça ou a Coroa do Monarca.',
  },
  hid_saul_footnote: {
    name: 'Uma Nota de Rodapé na História',
    desc: 'Importunou Saul, o Cronista, nove vezes, sem parar.',
    title: 'a Nota de Rodapé',
  },
  hid_gilded_tour: {
    name: 'A Turnê Dourada',
    desc: 'Fez negócios com as três agências da Arca Dourada.',
  },
  hid_fall_death: {
    name: 'A Gravidade Sempre Vence',
    desc: 'Morreu de uma longa conversa com o chão.',
  },
  hid_keepers_toll_twice: {
    name: 'O Guardião Cobra Duas Vezes',
    desc: 'Morreu enquanto o Tributo do Guardião ainda pesava sobre você.',
  },
  hid_roll_hundred: {
    name: 'Cem Natural',
    desc: 'Rolou um 100 perfeito em um /roll comum.',
  },
  hid_yumi_cheer: {
    name: 'Maior Fã da Yumi',
    desc: 'Torceu por Yumi onde ela podia ouvir você, em plena luta.',
  },
  hid_bountiful_coffer: {
    name: 'O Baú Púrpura',
    desc: 'Abriu um Baú Farto antes que ele pudesse emperrar.',
  },
  hid_companion_save: {
    name: 'Não no Turno Dela',
    desc: 'Sua companheira de incursão reergueu um companheiro de grupo caído.',
  },
  hid_codfather: {
    name: 'Entrou para a Família',
    desc: 'Tirou O Bacalhau-Padrinho dos Baixios de Deepfen.',
  },
  prog_crown_below: {
    name: 'A Coroa Sob a Terra',
    desc: 'Siga a coroa desde os campos de ossos inquietos até a tumba do Rei Nythraxis e conclua O Fim do Flagelo.',
  },
  prog_mere_at_rest: {
    name: 'O Lago em Repouso',
    desc: 'Acompanhe até o fim a vigília de Ondrel Vane: o coro silenciado, o Anel Pálido abatido e a Lua Afogada posta em repouso.',
  },
  prog_callused_hands: {
    name: 'Mãos Calejadas',
    desc: 'Complete Um Ofício para Cada Mão e ganhe seu primeiro calo nos ofícios de Eastbrook.',
  },
  prog_tools_of_the_trade: {
    name: 'Ferramentas do Ofício',
    desc: 'Conclua uma criação em uma estação de artesanato.',
  },
  dgn_nythraxis_crypt: {
    name: 'O Que a Cripta Guardava',
    desc: 'Enfrente a Cripta abandonada e recupere de seus guardiões as duas metades da pedra-chave e o diário antigo.',
  },
  chr_marsh_first_cast: {
    name: 'Enguias nos Juncos',
    desc: 'Pesque um peixe nas águas do Pântano de Mirefen.',
  },
  prog_guildsworn: {
    name: 'Jurado do Ofício',
    desc: 'Sintonize-se a um par de arquétipos e assuma seus ofícios de vez.',
    title: 'Jurado do Ofício',
  },
  prog_masterwright: {
    name: 'Mestre Artesao',
    desc: 'Crie sua primeira obra-prima, uma peca tao refinada que a zona inteira fica sabendo.',
    title: 'Mestre Artesao',
  },
  prog_fishing_100: {
    name: 'Sal Velho',
    desc: 'Alcance 100 de proficiência em Pesca.',
  },
  prog_master_angler: {
    name: 'Pescador Mestre',
    desc: 'Alcance 200 de proficiência em Pesca, o ponto mais alto da arte do pescador.',
    title: 'Pescador Mestre',
  },
  prog_engineering_50: {
    name: 'Engrenagens e Molas',
    desc: 'Alcance 50 de perícia em Engenharia.',
  },
  prog_alchemy_50: {
    name: 'Pocoes Estranhas',
    desc: 'Alcance 50 de perícia em Alquimia.',
  },
  prog_cooking_50: {
    name: 'Cozinheiro Experiente',
    desc: 'Alcance 50 de perícia em Culinária.',
  },
  prog_leatherworking_50: {
    name: 'Ofício de Curtidor',
    desc: 'Alcance 50 de perícia em Couraria.',
  },
  prog_tailoring_50: {
    name: 'Uma Costura Fina',
    desc: 'Alcance 50 de perícia em Alfaiataria.',
  },
  prog_enchanting_50: {
    name: 'Um Brilho de Arcana',
    desc: 'Alcance 50 de perícia em Encantamento.',
  },
  prog_weaponcrafting_50: {
    name: 'Gume e Têmpera',
    desc: 'Alcance 50 de perícia em Fabricacao de Armas.',
  },
  prog_armorcrafting_50: {
    name: 'Martelo e Placa',
    desc: 'Alcance 50 de perícia em Fabricacao de Armaduras.',
  },
  prog_grandmaster_engineering: {
    name: 'Grão-Mestre em Engenharia',
    desc: 'Alcance 125 de perícia em Engenharia, o ponto mais alto do ofício.',
    title: 'Grão-Mestre em Engenharia',
  },
  prog_grandmaster_alchemy: {
    name: 'Grão-Mestre em Alquimia',
    desc: 'Alcance 125 de perícia em Alquimia, o ponto mais alto do ofício.',
    title: 'Grão-Mestre em Alquimia',
  },
  prog_grandmaster_cooking: {
    name: 'Grão-Mestre em Culinária',
    desc: 'Alcance 125 de perícia em Culinária, o ponto mais alto do ofício.',
    title: 'Grão-Mestre em Culinária',
  },
  prog_grandmaster_leatherworking: {
    name: 'Grão-Mestre em Couraria',
    desc: 'Alcance 125 de perícia em Couraria, o ponto mais alto do ofício.',
    title: 'Grão-Mestre em Couraria',
  },
  prog_grandmaster_tailoring: {
    name: 'Grão-Mestre em Alfaiataria',
    desc: 'Alcance 125 de perícia em Alfaiataria, o ponto mais alto do ofício.',
    title: 'Grão-Mestre em Alfaiataria',
  },
  prog_grandmaster_enchanting: {
    name: 'Grão-Mestre em Encantamento',
    desc: 'Alcance 125 de perícia em Encantamento, o ponto mais alto do ofício.',
    title: 'Grão-Mestre em Encantamento',
  },
  prog_grandmaster_weaponcrafting: {
    name: 'Grão-Mestre em Fabricacao de Armas',
    desc: 'Alcance 125 de perícia em Fabricacao de Armas, o ponto mais alto do ofício.',
    title: 'Grão-Mestre em Fabricacao de Armas',
  },
  prog_grandmaster_armorcrafting: {
    name: 'Grão-Mestre em Fabricacao de Armaduras',
    desc: 'Alcance 125 de perícia em Fabricacao de Armaduras, o ponto mais alto do ofício.',
    title: 'Grão-Mestre em Fabricacao de Armaduras',
  },
  col_pristine_vein: {
    name: 'Veia Imaculada',
    desc: 'Quebre uma veia imaculada e deixe a zona inteira saber disso.',
  },
  col_ancient_heartwood: {
    name: 'Cerne Anciao',
    desc: 'Extraia um pedaco de cerne anciao de um tronco derrubado.',
  },
  col_moonlit_bloom: {
    name: 'Flor ao Luar',
    desc: 'Colha uma flor ao luar no exato momento em que ela desabrocha.',
  },
  col_perfect_specimen: {
    name: 'Um Espécime Perfeito',
    desc: 'Retire um espécime perfeito de uma besta abatida, sem um arranhao ou imperfeicao.',
  },
  soc_first_salvage: {
    name: 'Nada se Perde',
    desc: 'Recupere uma peca de equipamento transformando-a em materiais brutos.',
  },
  soc_salvage_50: {
    name: 'O Ferro-Velho',
    desc: 'Recupere 50 pecas de equipamento transformando-as em materiais brutos.',
  },
  dgn_wildheart_basin: {
    name: 'A Bacia Revida',
    desc: 'Derrote Zulgar, Voz da Bacia, na Bacia de Wildheart.',
  },
  dgn_wildheart_basin_heroic: {
    name: 'Heroico: A Bacia de Wildheart',
    desc: 'Derrote Zulgar, Voz da Bacia, na Bacia de Wildheart na dificuldade Heroica.',
  },
  chr_peaks_gatherer: {
    name: 'Colheita das Alturas',
    desc: 'Colha um veio de minério, um bosque de madeira e um canteiro de ervas nas Alturas de Thornpeak.',
  },
  chr_marsh_rares_ii: {
    name: 'O Glutão, Ajustado nas Contas',
    desc: 'Mate Grubjaw, o Glutão, um quarto terror nomeado do Pântano de Mirefen que ficou fora da primeira contagem.',
  },
  chr_peaks_rares_ii: {
    name: 'Mais Nomes Talhados na Rocha',
    desc: 'Mate o Velho Cragmaw e o Senhor dos Estilhaços Kazzix, mais dois terrores nomeados das Alturas de Thornpeak que ficaram fora da primeira contagem.',
  },
  chr_gleamstag: {
    name: 'A Lenda Que Não Atacava Primeiro',
    desc: 'Mate o Cervo Reluzente, um elite raro e arisco que só ataca quando encurralado.',
  },
  chr_hollow_rares: {
    name: 'A Manada Lembra',
    desc: 'Mate o Velho Marrowshell e Aurelhorn, Primeiro da Manada, os dois chefes raros errantes do Vale.',
  },
  chr_willowfen_gatherer: {
    name: 'Fartura do Brejo',
    desc: 'Colha um veio de minério, um bosque de madeira e um canteiro de ervas em Willowfen.',
  },
  chr_willowfen_first_cast: {
    name: 'Marolas nas Lilymoors',
    desc: 'Pesque um peixe nas águas de Willowfen.',
  },
  chr_galecrest_gatherer: {
    name: 'Colheita no Promontório',
    desc: 'Colha um veio de minério, um bosque de madeira e um canteiro de ervas em Galecrest.',
  },
  chr_galecrest_first_cast: {
    name: 'Uma Linha no Lago Espelho',
    desc: 'Pesque um peixe nas águas de Galecrest.',
  },
  chr_farshore_gatherer: {
    name: 'Provisões da Ilha',
    desc: 'Colha um veio de minério, um bosque de madeira e um canteiro de ervas na Farshore.',
  },
  chr_farshore_first_cast: {
    name: 'O Que as Gaivotas Sabem',
    desc: 'Pesque um peixe nas águas da Farshore.',
  },
  prog_engineering_rare: {
    name: 'Engenharia de Precisão',
    desc: 'Crie seu primeiro item de qualidade rara em Engenharia.',
  },
  prog_alchemy_rare: {
    name: 'Uma Safra Rara',
    desc: 'Crie seu primeiro item de qualidade rara em Alquimia.',
  },
  prog_cooking_rare: {
    name: 'Um Prato Memorável',
    desc: 'Crie seu primeiro item de qualidade rara em Culinária.',
  },
  prog_leatherworking_rare: {
    name: 'Curtimento Fino',
    desc: 'Crie seu primeiro item de qualidade rara em Couraria.',
  },
  prog_tailoring_rare: {
    name: 'Um Ponto de Mestre',
    desc: 'Crie seu primeiro item de qualidade rara em Alfaiataria.',
  },
  prog_weaponcrafting_rare: {
    name: 'Temperado até Brilhar',
    desc: 'Crie seu primeiro item de qualidade rara em Fabricação de Armas.',
  },
  prog_armorcrafting_rare: {
    name: 'Blindado à Perfeição',
    desc: 'Crie seu primeiro item de qualidade rara em Fabricação de Armaduras.',
  },
  col_reliquary_rank_2: {
    name: 'Guardião de Espólios',
    desc: "Alcance o grau de Curador 2 n'O Relicário (10 relíquias únicas catalogadas).",
    title: 'Guardião de Espólios',
  },
  col_reliquary_rank_3: {
    name: 'O Catalogador',
    desc: "Alcance o grau de Curador 3 n'O Relicário (25 relíquias únicas catalogadas).",
    title: 'o Catalogador',
  },
  col_reliquary_rank_4: {
    name: 'Arquicurador',
    desc: "Alcance o grau de Curador 4 n'O Relicário (50 relíquias únicas catalogadas).",
    title: 'Arquicurador',
  },
  col_reliquary_rank_5: {
    name: 'Espólios Eternos',
    desc: "Alcance o grau de Curador 5 n'O Relicário (100 relíquias únicas catalogadas).",
  },
  col_reliquary_complete: {
    name: 'O Grande Relicário',
    desc: "Catalogue todas as relíquias d'O Relicário que um personagem possa guardar. O catálogo crescer depois nunca tira isso de você.",
    title: 'Curador da Câmara',
  },
  col_reliquary_conquerors: {
    name: 'Estante dos Conquistadores',
    desc: "Catalogue todas as relíquias da estante Conquistadores d'O Relicário. O catálogo crescer depois nunca tira isso de você.",
    title: 'Quebra-câmaras',
  },
  col_reliquary_illum_nythraxis_heroic: {
    name: 'Nythraxis iluminada',
    desc: "Ilumine a página Heroico: Raide de Nythraxis d'O Relicário.",
    title: 'Luz de Nythraxis',
  },
  col_reliquary_illum_thunzharr: {
    name: 'Thunzharr iluminada',
    desc: "Ilumine a página Thunzharr, o Pico Desperto d'O Relicário.",
    title: 'Luz de Thunzharr',
  },
  col_reliquary_illum_gravewyrm_heroic: {
    name: 'Santuário iluminado',
    desc: "Ilumine a página Heroico: Santuário do Gravewyrm d'O Relicário.",
    title: 'Luz do Santuário',
  },
  soc_strongbox_outfitter: {
    name: 'Primeiro Espaço',
    desc: 'Desbloqueie seu primeiro espaço de bolsa do banco.',
  },
  soc_four_bags_deep: {
    name: 'Todos os Espaços',
    desc: 'Desbloqueie todos os quatro espaços de bolsa do banco.',
  },
  dgn_ignivar: {
    name: 'O Arauto Cai',
    desc: 'Derrote Ignivar, Arauto da Última Chama, no Crisol da Última Chama.',
  },
  dgn_ignivar_heroic: {
    name: 'Heroico: O Arauto Cai',
    desc: 'Derrote Ignivar, Arauto da Última Chama, na dificuldade Heroica.',
  },
  dgn_varkhul: {
    name: 'A Forja Esfria',
    desc: 'Derrote Varkhul, Pai da Forja da Última Chama, no Crisol Interior.',
  },
  dgn_varkhul_heroic: {
    name: 'Heroico: A Forja Esfria',
    desc: 'Derrote Varkhul, Pai da Forja da Última Chama, na dificuldade Heroica.',
  },
  dgn_varkhul_flawless: {
    name: 'Nenhuma Brasa Perdida',
    desc: 'Derrote Varkhul, Pai da Forja da Última Chama, na dificuldade Heroica sem que um único membro da raide morra.',
    title: 'o Incólume',
  },
  col_set_bramblehide: {
    name: 'Couro de Sarça de Roots',
    desc: 'Descubra cada peça do Couro de Sarça de Roots.',
  },
  col_golden_harvest: {
    name: 'Colheita Dourada',
    desc: 'Colha uma safra dourada e deixe toda a zona saber disso.',
  },
  prog_legendmaker: {
    name: 'Criador de Lendas',
    desc: 'Eleve uma obra Aperfeiçoada a lendária com uma Escritura de Criação e dê a ela um nome próprio.',
  },
  hid_forgebreaker: {
    name: 'Uma Fonte Liberta',
    desc: 'Molde Quebra-forja você mesmo e volte até Maelin com o martelo pronto.',
  },
  exp_arcane_calligraphy: {
    name: 'Uma Mão Firme',
    desc: 'Complete a Caligrafia Arcana no Vale de Eastbrook.',
  },
  exp_arcane_calligraphy_gold: {
    name: 'Escrito à Luz das Estrelas',
    desc: 'Conquiste a avaliação Ouro na Caligrafia Arcana.',
    title: 'o Conjurador de Runas',
  },
  exp_forge_helper: {
    name: 'Um Martelo que Ajuda',
    desc: 'Ajude a Ferreira Mara a completar um escudo em Wyrmwatch.',
  },
  exp_last_barricade: {
    name: 'A Última Barricada',
    desc: 'Segure a passagem da floresta contra a horda de mortos-vivos.',
  },
  exp_borrowed_face: {
    name: 'Um Rosto Emprestado',
    desc: 'Exponha e derrote o infiltrado entre a guarda de Fenbridge.',
  },
  exp_windrider_slalom: {
    name: 'Slalom do Cavaleiro do Vento',
    desc: 'Complete a descida de planador mecânico pelo desfiladeiro de Galecrest.',
  },
  exp_duskweave_dispatches: {
    name: 'Mensagens de Tecido Crepuscular',
    desc: 'Recupere as mensagens dos bandidos enquanto veste o manto encantado de Valerie.',
  },
  exp_wisp_maze: {
    name: 'Uma Luz no Labirinto',
    desc: 'Recupere as bolsas de moedas roubadas e escape do labirinto de Evergarden.',
  },
  prog_rift_watch_trusted: {
    name: 'Confiável para a Vigília das Fendas',
    desc: 'Alcance o status Confiável com a Vigília das Fendas.',
  },
  prog_church_order_trusted: {
    name: 'Confiável para a Ordem da Igreja',
    desc: 'Alcance o status Confiável com a Ordem da Igreja.',
  },
  prog_automatons_trusted: {
    name: 'Confiável para os Autômatos',
    desc: 'Alcance o status Confiável com os Autômatos.',
  },
  prog_rift_watch_champion: {
    name: 'Campeão da Vigília das Fendas',
    desc: 'Alcance o status Campeão com a Vigília das Fendas.',
    title: 'Guardião das Fendas',
  },
  prog_church_order_champion: {
    name: 'Campeão da Ordem da Igreja',
    desc: 'Alcance o status Campeão com a Ordem da Igreja.',
    title: 'Guardião da Alvorada',
  },
  prog_automatons_champion: {
    name: 'Campeão dos Autômatos',
    desc: 'Alcance o status Campeão com os Autômatos.',
    title: 'Mestre da Forja',
  },
  prog_faction_champion_all: {
    name: 'Campeão de Todos os Estandartes',
    desc: 'Alcance o status Campeão com a Vigília das Fendas, a Ordem da Igreja e os Autômatos.',
  },
  exp_clue_first_casket: {
    name: 'Tesouro Encontrado',
    desc: 'Abra um Baú de Tesouro desenterrado ao final de uma caçada de pergaminho de pista.',
  },
  exp_clue_ten_caskets: {
    name: 'Caçador de Tesouros',
    desc: 'Abra 10 Baús de Tesouro desenterrados ao final de caçadas de pergaminho de pista.',
    title: 'Caçador de Tesouros',
  },
  exp_harbor_to_harbor: {
    name: 'De Porto a Porto',
    desc: 'Navegue nas duas balsas de ida e volta: de Eastbrook a Moonrest, e de Wickharbor a Wyrmwatch.',
  },
  cmb_coinsack_caught: {
    name: 'Apanhado em Flagrante',
    desc: 'Capture um Corredor Bolsa-de-moedas em um Tesouro Enterrado antes que escape com o ouro.',
  },
  exp_wisp_maze_hard: {
    name: 'Mais brilhante que as sombras',
    desc: 'Recupere as bolsas de moedas roubadas e escape do labirinto de Evergarden no modo Hard.',
  },
  prog_titan: {
    name: 'Titã',
    desc: 'Obtenha 10.000.000 de experiência ao longo da vida.',
    title: 'Titã',
  },
  pvp_flag_1h: {
    name: 'Ousado',
    desc: 'Mantenha o JxJ mundial ativo por 1 hora de jogo enquanto estiver vivo no mundo aberto ou em uma partida JxJ. Santuários, instâncias JxA, morte e desconexão pausam o progresso; desativar reinicia o contador. Os títulos conquistados são permanentes.',
    title: 'Ousado',
  },
  pvp_flag_3h: {
    name: 'Desafiador',
    desc: 'Mantenha o JxJ mundial ativo por 3 horas de jogo enquanto estiver vivo no mundo aberto ou em uma partida JxJ. Santuários, instâncias JxA, morte e desconexão pausam o progresso; desativar reinicia o contador. Os títulos conquistados são permanentes.',
    title: 'Desafiador',
  },
  pvp_flag_6h: {
    name: 'Destemido',
    desc: 'Mantenha o JxJ mundial ativo por 6 horas de jogo enquanto estiver vivo no mundo aberto ou em uma partida JxJ. Santuários, instâncias JxA, morte e desconexão pausam o progresso; desativar reinicia o contador. Os títulos conquistados são permanentes.',
    title: 'Destemido',
  },
  pvp_flag_24h: {
    name: 'Inabalável',
    desc: 'Mantenha o JxJ mundial ativo por 24 horas de jogo enquanto estiver vivo no mundo aberto ou em uma partida JxJ. Santuários, instâncias JxA, morte e desconexão pausam o progresso; desativar reinicia o contador. Os títulos conquistados são permanentes.',
    title: 'Inabalável',
  },
  pvp_flag_168h: {
    name: 'Indomável',
    desc: 'Mantenha o JxJ mundial ativo por 7 dias de jogo enquanto estiver vivo no mundo aberto ou em uma partida JxJ. Santuários, instâncias JxA, morte e desconexão pausam o progresso; desativar reinicia o contador. Os títulos conquistados são permanentes.',
    title: 'Indomável',
  },
  cmb_balgath: {
    name: 'Capataz nunca mais',
    desc: 'Devolva o Capataz Enterrado ao túmulo.',
  },

  cmb_balgath_ten: {
    name: 'O túmulo não retém nada',
    desc: 'Derrube o Capataz Enterrado dez vezes.',
  },

  cmb_point_taken: {
    name: 'Ponta certeira',
    desc: 'Apague a lanterna do Capataz de Palha no pátio de treino da convocação e aproveite suas tábuas caídas.',
  },

  dgn_olen_buttress: {
    name: 'Segurem a muralha',
    desc: 'Derrote o Cavaleiro Comandante Olen sem que Baluarte ricocheteante atinja um segundo jogador.',
  },

  dgn_ossick_moored: {
    name: 'Porto seguro',
    desc: 'Derrote o Carcereiro Ossick sem ninguém ser arrastado ao Fosso de afogamento.',
  },

  dgn_vael_beacon: {
    name: 'À luz do farol',
    desc: 'Derrote Vael o Fogbinder sem explodir nenhuma Sombra de Névoa.',
  },

  dgn_turretback: {
    name: 'Aviso de despejo',
    desc: 'Derrote o Capitão do Naufrágio sem ninguém ser atingido por Salva espectral.',
  },

  dgn_selthe_pitch: {
    name: 'Todas as vozes afinadas',
    desc: 'Derrote a Mãe do Coro Selthe compartilhando todo Coro entre pelo menos dois jogadores e sem que nenhum Solo toque outra pessoa.',
  },

  dgn_colossus_mirror: {
    name: 'Quebre o vidro',
    desc: 'Derrote o Colosso de Vidro de Maré rompendo cada Reflexo em até 15 segundos após surgir.',
  },

  dgn_ysolei_high_and_dry: {
    name: 'A salvo e a seco',
    desc: 'Derrote Ysolei, Avatar da Lua Afogada, sem ninguém receber seu Impacto de maré.',
  },

  dgn_mere_hydra: {
    name: 'Todas as cabeças caídas',
    desc: 'Mate as três cabeças da Hidra da Lagoa com no máximo 10 segundos de diferença entre elas.',
  },

  dgn_crypt_knellwyrm: {
    name: 'Nem um fio chamuscado',
    desc: 'Derrote a Serpe do Dobre sem ninguém ser queimado pela Passagem de fogo da pira.',
  },

  dgn_turnkey_cage: {
    name: 'Nenhuma jaula nos segura',
    desc: 'Derrote o Carcereiro da Prisão sem ninguém ser esmagado numa Jaula de ferro.',
  },

  dgn_beastmaster_apart: {
    name: 'Mantidos à distância',
    desc: 'Derrote o Mestre das Feras Senhor das Presas e seu Grande Jaguar com Vínculo da matilha ativo por menos de 10 segundos no total.',
  },

  dgn_gorgebloom_clean: {
    name: 'Controle de ervas daninhas',
    desc: 'Derrote a Flor Devoradora sem nenhum Broto Espinhoso crescer.',
  },

  dgn_zulgar_uncaught: {
    name: 'Nunca alcançados',
    desc: 'Derrote Zulgar, Voz da Bacia, sem ninguém ficar Dilacerado.',
  },

  dgn_great_saurian: {
    name: 'Titã derrubado',
    desc: 'Derrote o Grande Sauriano e seu Invocador de Feitiços da Plataforma com no máximo 20 segundos de diferença.',
  },

  dgn_korgath_all_chains: {
    name: 'Um fim mais gentil',
    desc: 'Derrote Korgath, o Acorrentado, com as quatro correntes rompidas.',
  },

  dgn_korgath_still_bound: {
    name: 'O selo resiste',
    desc: 'Derrote Korgath, o Acorrentado, na dificuldade heroica sem nunca romper pelo menos duas de suas correntes.',
  },

  dgn_velkhar_cold: {
    name: 'Consolo gelado',
    desc: 'Derrote o Grande Necromante Velkhar sem nenhum Andarilho de Ossos Reerguido se levantar pela segunda vez.',
  },

  dgn_korzul_thin_ice: {
    name: 'Gelo fino',
    desc: 'Derrote Korzul o Gravewyrm com pelo menos doze das dezenove placas do lago intactas.',
  },

  dgn_sledge_tusker: {
    name: 'Carga fria',
    desc: 'Derrote o Presudo do Trenó sem ninguém ser atingido por Atropelar.',
  },

  dgn_drowned_temple_cantor: {
    name: 'O último verso',
    desc: 'Derrote Ysolei, Avatar da Lua Afogada, com o Último Cantor do Coro Pálido ao seu lado.',
    title: 'Testemunha do Coro',
  },

  dgn_marrow_tidy: {
    name: 'Um cemitério arrumado',
    desc: 'Derrote o Sacristão Marrow com toda Cova aberta colocada na borda do Pátio do Sino.',
  },

  dgn_lady_nobody_hanging: {
    name: 'Ninguém fica pendurado',
    desc: 'Derrote a Dama do Frio nos Ossos sem deixar ninguém cair do Abraço congelado.',
  },

  dgn_ilvane_hush: {
    name: 'Silêncio agora',
    desc: 'Derrote Cantor Ilvane sem que Canto fúnebre do vazio atinja ninguém.',
  },

  dgn_morthen_candlelight: {
    name: 'Todas as velas acesas',
    desc: 'Derrote Morthen o Gravecaller após reacender as quatro Velas da Lembrança em até 20 segundos após surgir a Proteção inquieta.',
  },

  dgn_guild_first_contract: {
    name: 'Documento assinado',
    desc: 'Conclua um contrato semanal de masmorra do Salão da Lanterna.',
  },

  dgn_guild_ten_contracts: {
    name: 'Habitual do quadro',
    desc: 'Conclua 10 contratos semanais de masmorra do Salão da Lanterna.',
  },

  dgn_guild_fifty_contracts: {
    name: 'Veterano dos contratos',
    desc: 'Conclua 50 contratos semanais de masmorra do Salão da Lanterna.',
  },

  feat_guild_writ_runner: {
    name: 'Corredor de Contratos',
    desc: 'Comprado de Garrick Holt, intendente do Salão da Lanterna, por 6 selos da lanterna.',
    title: 'Corredor de Contratos',
  },

  feat_guild_hallsworn: {
    name: 'Juramentado do Salão',
    desc: 'Comprado de Garrick Holt, intendente do Salão da Lanterna, por 14 selos da lanterna.',
    title: 'Juramentado do Salão',
  },

  feat_guild_of_lantern_hall: {
    name: 'Do Salão da Lanterna',
    desc: 'Comprado de Garrick Holt, intendente do Salão da Lanterna, por 24 selos da lanterna.',
    title: 'do Salão da Lanterna',
  },
  feat_gourdlight_guise: {
    name: 'Disfarce da Noite das Abóboras',
    desc: 'Possua uma Cabeça de abóbora esculpida, obtida do Velho Thatchgrin em seu campo além do Campo dos javalis durante a Noite das Abóboras.',
  },
  feat_old_thatchgrin: {
    name: 'Palha e cinzas',
    desc: 'Ajude a derrotar o Velho Thatchgrin em sua plantação de abóboras além do Campo dos javalis durante a Noite das Abóboras.',
  },
  feat_title_gourdlit: {
    name: 'O Iluminado pelas Abóboras',
    desc: 'Leia um Escrito do Iluminado pelas Abóboras, trocado com Hester Gourdwick por Doces da Noite das Abóboras durante o evento.',
    title: 'o Iluminado pelas Abóboras',
  },
  feat_title_trickster: {
    name: 'Travesso',
    desc: 'Leia um Escrito do Travesso, trocado com Hester Gourdwick por Doces da Noite das Abóboras durante o evento.',
    title: 'Travesso',
  },
  feat_title_hollow_grinned: {
    name: 'O Sorriso Oco',
    desc: 'Leia um Escrito do Sorriso Oco, trocado com Hester Gourdwick por Doces da Noite das Abóboras durante o evento.',
    title: 'do Sorriso Oco',
  },
  feat_pumpkin_hunter: {
    name: 'Caçador de abóboras',
    desc: 'Encontre todas as Abóboras assombradas escondidas pelo mundo durante a Noite das Abóboras.',
    title: 'o Oco',
  },
  feat_gourdlight_doorsteps: {
    name: 'Todas as soleiras',
    desc: 'Peça doces ou travessuras a todos os moradores que atendem à porta em Eastbrook, Fenbridge e Highwatch durante a Noite das Abóboras.',
  },
  feat_gourdlight_errands: {
    name: 'Às ordens de Hester',
    desc: 'Conclua pelo menos uma vez cada uma das tarefas rotativas de Hester Gourdwick para a Noite das Abóboras.',
  },
  feat_gourdlight_frights: {
    name: 'Três cidades assustadas',
    desc: 'Na tarefa Bu! de Hester, assuste um morador em cada cidade: Eastbrook, Fenbridge e Highwatch.',
  },
  feat_gourdlight_eve_complete: {
    name: 'Noite das Abóboras do início ao fim',
    desc: 'Complete toda a Noite das Abóboras: derrote o Velho Thatchgrin, encontre todas as Abóboras assombradas, conclua todas as tarefas de Hester, bata a todas as portas e assuste um morador em cada uma das três cidades.',
    title: 'o Juramentado das Abóboras',
  },
  dgn_helper_helper: {
    name: 'Ajudante',
    desc: 'Ajude um grupo a derrotar o chefe final de uma masmorra heroica ou de uma raide 10 vezes enquanto já possui o bloqueio de saque daquela incursão.',
    title: 'Ajudante',
  },
  dgn_helper_assistant: {
    name: 'Assistente',
    desc: 'Ajude um grupo a derrotar o chefe final de uma masmorra heroica ou de uma raide 25 vezes enquanto já possui o bloqueio de saque daquela incursão.',
    title: 'Assistente',
  },
  dgn_helper_oathkeeper: {
    name: 'Guardião do Juramento',
    desc: 'Ajude um grupo a derrotar o chefe final de uma masmorra heroica ou de uma raide 50 vezes enquanto já possui o bloqueio de saque daquela incursão.',
    title: 'Guardião do Juramento',
  },
  dgn_helper_lightbearer: {
    name: 'Portador da Luz',
    desc: 'Ajude um grupo a derrotar o chefe final de uma masmorra heroica ou de uma raide 100 vezes enquanto já possui o bloqueio de saque daquela incursão.',
    title: 'Portador da Luz',
  },
  dgn_helper_selfless: {
    name: 'Altruísta',
    desc: 'Ajude um grupo a derrotar o chefe final de uma masmorra heroica ou de uma raide 250 vezes enquanto já possui o bloqueio de saque daquela incursão.',
    title: 'Altruísta',
  },
  dgn_riftforged: {
    name: 'Forjado na Fenda',
    desc: 'Forje seu primeiro Anel Forjado na Fenda.',
  },
  dgn_bound_to_the_beyond: {
    name: 'Ligado ao Além',
    desc: 'Aprimore seu Anel Forjado na Fenda até o lendário Anel da Transcendência.',
  },
  dgn_flawless_resonance: {
    name: 'Ressonância Impecável',
    desc: 'Preencha os quatro encaixes do Anel da Transcendência com gemas de nível SS ou superior.',
  },
  dgn_transcendence: {
    name: 'Transcendência',
    desc: 'Preencha os quatro encaixes do Anel da Transcendência com gemas de nível SSS.',
  },
  dgn_master_of_the_rift: {
    name: 'Mestre da Fenda',
    desc: 'Conquiste Forjado na Fenda, Ligado ao Além, Ressonância Impecável e Transcendência.',
    title: 'Mestre da Fenda',
  },
};
