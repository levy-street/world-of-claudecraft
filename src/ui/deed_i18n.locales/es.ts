// Deed name / desc / title locale table for es (data-as-code, size-exempt).
// One per-base-locale chunk behind DEED_LOCALE_LOADERS in deed_i18n.ts, so a
// visitor downloads only their own locale's deed strings. Split verbatim from
// the former deed_i18n.newlocales.ts single chunk; values carry no em or en
// dashes (repo copy rule). English (en / en_CA) resolves to the authored
// source before this table is consulted.
import type { DeedLocaleTable } from '../deed_i18n';

export const table: DeedLocaleTable = {
  prog_ready_for_an_adventure: {
    name: 'Listo para la Aventura',
    desc: 'Gradúate en la Costa de la Prueba: termina cada lección de la isla y luego toca la campana del transbordador para volver a Eastbrook.',
  },
  exp_dawnhold_castle: {
    name: 'Una puerta abierta en el jardín',
    desc: 'Visita el Castillo Dawnhold y pasea por sus soleados salones del jardín.',
  },
  exp_the_last_keep: {
    name: 'Los salones silenciosos',
    desc: 'Cruza las puertas de La Última Fortaleza y recorre sus salones silenciosos.',
  },
  pvp_bg_first_capture: {
    name: 'Bandera en Mano',
    desc: 'Captura una bandera en Campos Espinosos.',
  },
  pvp_bg_first_win: {
    name: 'La Hondonada Resiste',
    desc: 'Gana una batalla en Campos Espinosos.',
  },
  pvp_bg_wins_25: {
    name: 'Guardián de la Hondonada',
    desc: 'Gana 25 batallas en Campos Espinosos.',
    title: 'Abanderado',
  },
  pvp_bg_captures_100: {
    name: 'Cien Banderas',
    desc: 'Captura 100 banderas en Campos Espinosos a lo largo de tu carrera.',
  },
  dgn_rift: {
    name: 'Caminante de la Brecha',
    desc: 'Supera una Brecha derrotando a su jefe de piso.',
  },
  dgn_rift_s_rank: {
    name: 'Soberano de la Brecha',
    desc: 'Supera una Brecha de rango S, el nivel más difícil que puede abrir un portal de Brecha.',
  },
  pvp_honor_sergeant: {
    name: 'Rompefilas',
    desc: 'Gana 10.000 de honor a lo largo de tu vida. Gastarlo nunca te cuesta el rango.',
    title: 'Rompefilas',
  },
  pvp_honor_knight_lieutenant: {
    name: 'Asolacampos',
    desc: 'Gana 40.000 de honor a lo largo de tu vida, toda una temporada de guerra real a tus espaldas.',
    title: 'Asolacampos',
  },
  pvp_honor_field_marshal: {
    name: 'Coronado por la guerra',
    desc: 'Gana 150.000 de honor a lo largo de tu vida. Poco común en cualquier reino, y así debe ser.',
    title: 'Coronado por la guerra',
  },
  chr_drakemaw_broodlord: {
    name: 'Rompenidos',
    desc: 'Abate a un Señor de la Nidada de Drakemaw entre sus huevos, sorteando el grito, el tajo y el fuego.',
  },
  chr_maw_matriarch: {
    name: 'El Cielo Enmudece',
    desc: 'Abate a Cindraleth, la Matriarca de las Fauces, en su nido de cráter sobre el Drakemaw.',
  },
  chr_frostveil_gatherer: {
    name: 'Cosecha en terrazas',
    desc: 'Recolecta una veta de mineral, un rodal de madera y un bancal de hierbas en Frostveil.',
  },
  chr_frostveil_first_cast: {
    name: 'Primer hielo en el tarn',
    desc: 'Pesca un pez en las aguas de Frostveil.',
  },
  chr_amberfall_gatherer: {
    name: 'La cosecha de Amberfall',
    desc: 'Recolecta una veta de mineral, un rodal de madera y un bancal de hierbas en Amberfall.',
  },
  chr_amberfall_first_cast: {
    name: 'Una captura del gran cenagal',
    desc: 'Pesca un pez en las aguas de Amberfall.',
  },
  chr_nightbloom_gatherer: {
    name: 'La cosecha sonadora',
    desc: 'Recolecta una veta de mineral, un rodal de madera y un bancal de hierbas en Nightbloom.',
  },
  chr_nightbloom_first_cast: {
    name: 'Una onda en la Fuente Lunar',
    desc: 'Pesca un pez en las aguas de Nightbloom.',
  },
  chr_wraithwood_gatherer: {
    name: 'Cosecha bajo el dosel',
    desc: 'Recolecta una veta de mineral, un rodal de madera y un bancal de hierbas en Wraithwood.',
  },
  chr_wraithwood_first_cast: {
    name: 'Un lance en la bahia del espejo',
    desc: 'Pesca un pez en las aguas de Wraithwood.',
  },
  chr_palmreach_gatherer: {
    name: 'Cosecha en la playa de palmas',
    desc: 'Recolecta una veta de mineral, un rodal de madera y un bancal de hierbas en Palmreach.',
  },
  chr_palmreach_first_cast: {
    name: 'Lance en la laguna zafiro',
    desc: 'Pesca un pez en las aguas de Palmreach.',
  },
  chr_evergarden_gatherer: {
    name: 'La abundancia del parterre',
    desc: 'Recolecta una veta de mineral, un rodal de madera y un bancal de hierbas en Evergarden.',
  },
  chr_evergarden_first_cast: {
    name: 'Un lance en el estanque de petalos',
    desc: 'Pesca un pez en las aguas de Evergarden.',
  },
  pvp_card_duel_first_win: {
    name: 'La baza es mía',
    desc: 'Gana un Duelo de Cartas en el Maestro de Cartas.',
  },
  prog_first_steps: {
    name: 'Primeros pasos',
    desc: 'Alcanza el nivel 2 y da tu primer paso en un largo camino.',
  },
  prog_finding_your_feet: {
    name: 'Pie firme',
    desc: 'Alcanza el nivel 5; las tierras salvajes ya se ven un poco más pequeñas.',
  },
  prog_double_digits: {
    name: 'Dos dígitos',
    desc: 'Alcanza el nivel 10 y desbloquea tus talentos.',
  },
  prog_the_long_middle: { name: 'El largo trecho', desc: 'Alcanza el nivel 15.' },
  prog_level_cap: { name: 'La vista desde la cima', desc: 'Alcanza el nivel 20, el nivel máximo.' },
  prog_well_rested: {
    name: 'Bien descansado',
    desc: 'Instálate en una posada hasta obtener experiencia de descanso.',
  },
  prog_talented: { name: 'Un punto bien gastado', desc: 'Gasta tu primer punto de talento.' },
  prog_specialized: {
    name: 'Declaración de intenciones',
    desc: 'Elige una especialización y aprende su habilidad distintiva.',
  },
  prog_deep_roots: {
    name: 'Raíces profundas',
    desc: 'Gasta un punto de talento en un talento de la última fila.',
  },
  prog_full_build: {
    name: 'Los seis al completo',
    desc: 'Selecciona una opción en las seis filas de talentos de una sola configuración.',
  },
  prog_veteran: {
    name: 'Veterano',
    desc: 'Acumula 250,000 de experiencia a lo largo de tu vida.',
    title: 'Veterano',
  },
  prog_champion: {
    name: 'Campeón',
    desc: 'Acumula 500,000 de experiencia a lo largo de tu vida.',
    title: 'Campeón',
  },
  prog_paragon: {
    name: 'Parangón',
    desc: 'Acumula 1,000,000 de experiencia a lo largo de tu vida.',
    title: 'Parangón',
  },
  prog_mythic: {
    name: 'Mítico',
    desc: 'Acumula 2,500,000 de experiencia a lo largo de tu vida.',
    title: 'Mítico',
  },
  prog_eternal: {
    name: 'Eterno',
    desc: 'Acumula 5,000,000 de experiencia a lo largo de tu vida.',
    title: 'Eterno',
  },
  prog_prestige: {
    name: 'Volver a empezar',
    desc: 'Alcanza el nivel máximo, llena la barra una vez más y reclama el rango de prestigio 1.',
  },
  prog_prestige_5: { name: 'Viejas costumbres', desc: 'Alcanza el rango de prestigio 5.' },
  prog_prestige_10: { name: 'Movimiento perpetuo', desc: 'Alcanza el rango de prestigio 10.' },
  prog_first_harvest: { name: 'Frutos del campo', desc: 'Cosecha tu primer nodo de recolección.' },
  prog_mining_100: { name: 'Mineral en la sangre', desc: 'Alcanza 100 de competencia en Minería.' },
  prog_logging_100: { name: 'Talador de duramen', desc: 'Alcanza 100 de competencia en Tala.' },
  prog_herbalism_100: {
    name: 'Maestro del prado',
    desc: 'Alcanza 100 de competencia en Herboristería.',
  },
  prog_master_gatherer: {
    name: 'Maestro recolector',
    desc: 'Alcanza 100 de competencia en tres oficios de recolección cualesquiera.',
  },
  prog_jewelcrafting_rare: {
    name: 'Pulido brillante',
    desc: 'Fabrica tu primer objeto de nivel raro en Joyería.',
  },
  prog_jewelcrafting_50: {
    name: 'Faceta y filigrana',
    desc: 'Alcanza 50 de habilidad en Joyería.',
  },
  prog_grandmaster_jewelcrafting: {
    name: 'Gran maestro de Joyería',
    desc: 'Alcanza 125 de habilidad en Joyería, la cima absoluta del oficio.',
    title: 'Gran maestro de Joyería',
  },
  prog_inscription_rare: {
    name: 'Escrito con tinta fina',
    desc: 'Fabrica tu primer objeto de nivel raro en Inscripción.',
  },
  prog_inscription_50: {
    name: 'Pluma y pigmento',
    desc: 'Alcanza 50 de habilidad en Inscripción.',
  },
  prog_grandmaster_inscription: {
    name: 'Gran maestro de Inscripción',
    desc: 'Alcanza 125 de habilidad en Inscripción, la cima absoluta del oficio.',
    title: 'Gran maestro de Inscripción',
  },
  col_deepest_cast: {
    name: 'La captura más profunda',
    desc: 'Obtén una caña de pescar Clockreel, la única que alcanza las capturas más profundas.',
  },
  prog_first_planting: {
    name: 'Sembrar es empezar',
    desc: 'Planta tu primer cultivo en una parcela.',
  },
  chr_vale_first_harvest: {
    name: 'Primeros frutos del Valle',
    desc: 'Cosecha tu primer cultivo próspero de una parcela del Valle de Eastbrook.',
  },
  chr_marsh_first_harvest: {
    name: 'Brotes en la turba',
    desc: 'Cosecha tu primer cultivo próspero de una parcela del Pantano de Mirefen.',
  },
  chr_peaks_first_harvest: {
    name: 'Un cultivo entre las cumbres',
    desc: 'Cosecha tu primer cultivo próspero de una parcela de las Alturas de Thornpeak.',
  },
  chr_evergarden_first_harvest: {
    name: 'Una parcela en el paraíso',
    desc: 'Cosecha tu primer cultivo próspero de una parcela del Evergarden.',
  },
  prog_farming_100: {
    name: 'Maestro de cosechas',
    desc: 'Alcanza 100 de competencia en Agricultura.',
    title: 'Maestro de cosechas',
  },
  col_farm_roster: {
    name: 'Surco completo',
    desc: 'Cosecha todos los cultivos que producen los cuatro jardines.',
  },
  prog_field_to_feast: {
    name: 'Del campo al festín',
    desc: 'Cocina un festín de cumbre, el plato del que come toda una banda.',
  },
  prog_first_craft: { name: 'Hecho a mano', desc: 'Completa con éxito tu primera fabricación.' },
  prog_craft_specialist: {
    name: 'Secretos del oficio',
    desc: 'Alcanza 75 de habilidad en un mismo oficio y desbloquea sus ventajas de especialización.',
  },
  prog_around_the_ring: {
    name: 'La vuelta al anillo',
    desc: 'Alcanza 25 de habilidad en cinco oficios distintos.',
  },
  cmb_first_blood: { name: 'Primera sangre', desc: 'Derrota a tu primer enemigo.' },
  cmb_slayer: { name: 'Matador', desc: 'Derrota a 1,000 enemigos.' },
  cmb_legion_of_one: { name: 'Legión de uno', desc: 'Derrota a 10,000 enemigos.' },
  cmb_heavy_hitter: { name: 'Mano pesada', desc: 'Inflige 500,000 de daño en total.' },
  cmb_critical_eye: { name: 'Ojo crítico', desc: 'Asesta 500 golpes críticos.' },
  cmb_giantslayer: {
    name: 'Matagigantes',
    desc: 'Asesta el golpe mortal a un enemigo al menos cinco niveles por encima del tuyo.',
  },
  cmb_first_fall: {
    name: 'Sacúdete el polvo',
    desc: 'Muere por primera vez; le pasa hasta a los mejores.',
  },
  dgn_hollow_crypt: {
    name: 'Quiebracriptas',
    desc: 'Derrota a Morthen el Gravecaller en la Cripta Hueca.',
  },
  dgn_sunken_bastion: {
    name: 'El Fogbinder desatado',
    desc: 'Derrota a Vael el Fogbinder en el Bastión Sumergido.',
  },
  dgn_drowned_temple: {
    name: 'Ahogar la Luna',
    desc: 'Derrota a Ysolei, Avatar de la Luna Ahogada, en el Templo Ahogado.',
  },
  dgn_gravewyrm_sanctum: {
    name: 'El wyrm de las profundidades',
    desc: 'Derrota a Korzul el Gravewyrm en el Santuario del Gravewyrm.',
  },
  dgn_hollow_crypt_heroic: {
    name: 'Heroico: La Cripta Hueca',
    desc: 'Derrota a Morthen el Gravecaller en la Cripta Hueca en dificultad heroica.',
  },
  dgn_sunken_bastion_heroic: {
    name: 'Heroico: El Bastión Sumergido',
    desc: 'Derrota a Vael el Fogbinder en el Bastión Sumergido en dificultad heroica.',
  },
  dgn_drowned_temple_heroic: {
    name: 'Heroico: El Templo Ahogado',
    desc: 'Derrota a Ysolei, Avatar de la Luna Ahogada, en el Templo Ahogado en dificultad heroica.',
  },
  dgn_gravewyrm_sanctum_heroic: {
    name: 'Heroico: Santuario del Gravewyrm',
    desc: 'Derrota a Korzul el Gravewyrm en el Santuario del Gravewyrm en dificultad heroica.',
  },
  dgn_nythraxis: {
    name: 'Azote nunca más',
    desc: 'Derrota a Nythraxis, Azote de Thornpeak, más allá de la puerta real sellada.',
  },
  dgn_nythraxis_heroic: {
    name: 'Heroico: Azote nunca más',
    desc: 'Derrota a Nythraxis, Azote de Thornpeak, en dificultad heroica.',
  },
  dgn_thornpeak_rounds: {
    name: 'Hacer la ronda',
    desc: 'Supera la Cripta Hueca, el Bastión Sumergido, el Templo Ahogado y el Santuario del Gravewyrm.',
  },
  dgn_deepward: {
    name: 'Guarda de las Profundidades',
    desc: 'Conquista cada mazmorra, la banda y las dos expediciones en dificultad heroica.',
  },
  dgn_mark_circuit: {
    name: 'El circuito completo',
    desc: 'Obtén Marcas Heroicas de las cuatro mazmorras heroicas en un solo día.',
  },
  dgn_boss_clears_50: {
    name: 'Cincuenta puertas más abajo',
    desc: 'Derrota a 50 jefes finales de mazmorra.',
  },
  dgn_morthen_flawless: {
    name: 'Sin dejarse los huesos',
    desc: 'Derrota a Morthen el Gravecaller en dificultad heroica sin que muera ningún miembro del grupo.',
  },
  dgn_morthen_trio: {
    name: 'Tres contra la tumba',
    desc: 'Derrota a Morthen el Gravecaller con tres jugadores o menos.',
  },
  dgn_olen_arc: {
    name: 'Esquiva al segador',
    desc: 'Derrota al Caballero comandante Olen sin que su Arco Segador golpee a nadie más que a su objetivo actual.',
  },
  dgn_vael_thralls: {
    name: 'Ningún siervo mío',
    desc: 'Derrota a Vael el Fogbinder con cada Siervo ahogado que convoque ya abatido.',
  },
  dgn_ysolei_moonspawn: {
    name: 'Hasta el último engendro lunar',
    desc: 'Derrota a Ysolei con cada Engendro lunar que convoque ya abatido.',
  },
  dgn_ysolei_flawless: {
    name: 'Ni una lágrima',
    desc: 'Derrota a Ysolei, Avatar de la Luna Ahogada, en dificultad heroica sin que muera ningún miembro del grupo.',
  },
  dgn_velkhar_bonewalkers: {
    name: 'Quédense enterrados',
    desc: 'Derrota al Gran nigromante Velkhar con cada Caminahuesos alzado destruido antes de que él caiga.',
  },
  dgn_korzul_flawless: {
    name: 'Matawyrms',
    desc: 'Derrota a Korzul el Gravewyrm en dificultad heroica sin que muera ningún miembro del grupo.',
    title: 'Matawyrms',
  },
  dgn_sanctum_speed: {
    name: 'Carrera del Santuario',
    desc: 'Derrota a Korzul el Gravewyrm en los 15 minutos siguientes a que tu grupo reclame el Santuario del Gravewyrm.',
  },
  dgn_nythraxis_gravebreaker: {
    name: 'Ante ningún rey me arrodillo',
    desc: 'Derrota a Nythraxis sin que Quiebratumbas golpee jamás a nadie más que a su objetivo actual.',
  },
  dgn_nythraxis_wardens: {
    name: 'Guardianes de las piedras de guarda',
    desc: 'Derrota a Nythraxis con cada Furia Imperecedera quebrada antes de que llegue a golpear.',
  },
  dgn_nythraxis_deathless: {
    name: 'Nadie más imperecedero',
    desc: 'Derrota a Nythraxis, Azote de Thornpeak, en dificultad heroica sin que muera un solo miembro de la banda.',
    title: 'el Imperecedero',
  },
  cmb_thunzharr: {
    name: 'La montaña cayó',
    desc: 'Derriba a Thunzharr, el Pico Despierto, en Stormcrag.',
  },
  cmb_thunzharr_unbroken: {
    name: 'Quiebrapicos',
    desc: 'Derriba a Thunzharr, el Pico Despierto, sin morir desde tu primer golpe hasta su último aliento.',
    title: 'Quiebrapicos',
  },
  cmb_thunzharr_ten: {
    name: 'Costumbre de montañas',
    desc: 'Derriba a Thunzharr, el Pico Despierto, diez veces.',
  },
  dlv_reliquary: { name: 'Corredor del Relicario', desc: 'Limpia el Relicario Hundido.' },
  dlv_reliquary_heroic: {
    name: 'Heroico: El Relicario Hundido',
    desc: 'Limpia el Relicario Hundido en el nivel Heroico.',
  },
  dlv_litany: { name: 'Acalla la Letanía', desc: 'Limpia la Letanía Ahogada.' },
  dlv_litany_heroic: {
    name: 'Heroico: La Letanía Ahogada',
    desc: 'Limpia la Letanía Ahogada en el nivel Heroico.',
  },
  dlv_lore_journal: {
    name: 'Notas al margen',
    desc: 'Desbloquea las cinco entradas del diario de expedición.',
  },
  dlv_companion_max: {
    name: 'Una amiga en las profundidades',
    desc: 'Lleva a una compañera de expedición a su rango más alto.',
  },
  dlv_companions_both: {
    name: 'Ambas linternas encendidas',
    desc: 'Lleva a las dos compañeras de expedición, la Acólita Tessa y Edda Reedhand, a su rango más alto.',
  },
  dlv_clears_50: { name: 'Cincuenta brazas', desc: 'Completa 50 expediciones.' },
  dlv_solo_heroic: {
    name: 'Dos son multitud',
    desc: 'Limpia una expedición de nivel Heroico sin ningún otro jugador: solo tú y tu compañera.',
  },
  dlv_tumbler_premium: {
    name: 'El camino del cerrojo, dominado',
    desc: 'Abre un cofre protegido del relicario a la apuesta más alta, impecable en tu único intento.',
  },
  dlv_rite_flawless: {
    name: 'Al pie de la letra',
    desc: 'Completa el Rito del Relicario Ahogado sin un solo error.',
  },
  dlv_varric_ringers: {
    name: 'Las campanas enmudecen',
    desc: 'Derrota al Diácono Vandric con todos los Campaneros funerarios que alza ya abatidos.',
  },
  dlv_nhalia_bells: {
    name: 'Acallacampanas',
    desc: 'Derrota a la Hermana Nhalia, el Cántico Ahogado, sin que ninguna Campana doliente golpee a ningún miembro del grupo.',
    title: 'Acallacampanas',
  },
  chr_vale_chapter_i: {
    name: 'Crónica del Valle, capítulo I',
    desc: 'Termina el primer capítulo de la crónica de Saul: los primeros encargos de Eastbrook, el trazado del Valle y una primera muestra de sus oficios.',
  },
  chr_vale_chapter_ii: {
    name: 'Crónica del Valle, capítulo II',
  },
  chr_vale_chapter_iii: {
    name: 'Crónica del Valle',
    desc: 'Vive la historia del Valle hasta el final: el Gravecaller desenmascarado, la Cripta Hueca purificada y cada terror con nombre del Valle abatido.',
    title: 'del Valle',
  },
  chr_vale_gatherer: {
    name: 'Vivir de la tierra',
    desc: 'Recolecta una veta de mineral, un árbol talable y un macizo de hierbas en el Valle de Eastbrook.',
  },
  chr_vale_first_cast: {
    name: 'Algo en el Lago Espejo',
    desc: 'Pesca un pez en las aguas del Valle de Eastbrook.',
  },
  chr_vale_packbreaker: {
    name: 'Rompemanadas',
    desc: 'Mata 3 Lobos del bosque en un lapso de 10 segundos.',
  },
  chr_vale_cup_debut: {
    desc: 'Entra al campo y toca el balón en un partido de la Copa del Valle en el El Sembradal. Los partidos de la Copa del Valle ya no se pueden jugar, así que ya no se puede obtener de nuevo.',
    name: 'Aspirante al Balde de Cobre',
  },
  chr_vale_rares: {
    name: 'Terrores del Valle',
    desc: 'Mata a los cinco terrores con nombre del Valle de Eastbrook: el Viejo Greyjaw, Mogger, Grix el Rey Túnel, el Capitán Verlan y Maldrec el Ataespectros.',
  },
  chr_marsh_chapter_i: {
    name: 'Crónica de la Ciénaga, capítulo I',
    desc: 'Termina el primer capítulo de la crónica de Osric Fenn: responde al alistamiento de Fenbridge, asegura la calzada y aprende la forma del pantano.',
  },
  chr_marsh_chapter_ii: {
    name: 'Crónica de la Ciénaga, capítulo II',
    desc: 'Termina el segundo capítulo de la crónica de Osric Fenn: las viudas expulsadas con fuego, los ahogados devueltos al descanso, el Bacaladrino pescado y la Letanía desafiada.',
  },
  chr_marsh_chapter_iii: {
    name: 'Crónica de Mirefen',
    desc: 'Vive la historia del pantano hasta el final: el campamento del culto destruido, el Fogbinder silenciado en el Bastión Sumergido y cada terror con nombre de la niebla abatido.',
    title: 'de Mirefen',
  },
  chr_marsh_gatherer: {
    name: 'Forrajeo en Fenbridge',
    desc: 'Recolecta una veta de mineral, un árbol talable y un macizo de hierbas en la Ciénaga de Mirefen.',
  },
  chr_marsh_unburst: {
    name: 'No pises las esporas',
    desc: 'Mata 8 Hinchados del pantano sin que te alcance su estallido de Esporas Cáusticas.',
  },
  chr_marsh_hush_the_mending: {
    name: 'Silencia la sanación',
    desc: 'En el campamento Gravecaller, mata a un Sanador Gravecaller antes que a cualquiera de los cultistas que atiende.',
  },
  chr_marsh_rares: {
    name: 'Nombres en la niebla',
    desc: 'Mata a los tres terrores con nombre de la Ciénaga de Mirefen: Mirejaw el Voraz, Sloomtooth el Ahogado y la Hermana Nhalia.',
  },
  chr_peaks_chapter_i: {
    name: 'Crónica de las Alturas, capítulo I',
    desc: 'Termina el primer capítulo de la crónica de Zenzie: despeja el camino de la cresta, vacía las madrigueras y conoce cada senda que guarda Highwatch.',
  },
  chr_peaks_chapter_ii: {
    name: 'Crónica de las Alturas, capítulo II',
    desc: 'Termina el segundo capítulo de la crónica de Zenzie: destruye el campamento de guerra de Drogmar, descifra la tormenta que despierta y planta los pies donde resplandece el Glimmermere.',
  },
  chr_peaks_chapter_iii: {
    name: 'Crónica de Thornpeak',
    desc: 'Contempla la historia completa de la montaña: los Juramentados de la Nidada derrotados, el Santuario silenciado, el Pico Despierto abatido y todos los terrores con nombre de las cumbres vencidos.',
    title: 'de Thornpeak',
  },
  chr_peaks_sparring: {
    name: 'Ejercicios de muralla',
    desc: 'Inflige 1000 de daño total a un muñeco de entrenamiento.',
  },
  chr_peaks_glimmer_cast: {
    name: 'Agua fría, luz más fría',
    desc: 'Pesca un pez en el Glimmermere.',
  },
  chr_peaks_moongate: {
    name: 'A través de la puerta fría',
    desc: 'Cruza la puerta lunar en la orilla del Glimmermere.',
  },
  chr_peaks_waking_witness: {
    name: 'La montaña que camina',
    desc: 'Contempla a Thunzharr, el Pico Despierto, mientras recorre la montaña.',
  },
  chr_peaks_rares: {
    name: 'Nombres tallados en el risco',
    desc: 'Mata a los cuatro terrores con nombre de las Alturas de Thornpeak: el Capataz Vena de Hierro, Brutok Rompecráneos, Voskar Aladebrasa y el Señor de Médula Varkas.',
  },
  col_discovery_25: {
    name: 'Acaparador',
    desc: 'Descubre 25 objetos distintos (un objeto cuenta la primera vez que llega a tu poder).',
  },
  col_discovery_75: { name: 'Urraca', desc: 'Descubre 75 objetos distintos.' },
  col_discovery_150: {
    name: 'Gabinete de curiosidades',
    desc: 'Descubre 150 objetos distintos.',
    title: 'el Curador',
  },
  col_discovery_250: { name: 'El gran catálogo', desc: 'Descubre 250 objetos distintos.' },
  col_first_rare: { name: 'Algo azul', desc: 'Consigue tu primer objeto de calidad rara.' },
  col_first_epic: {
    name: 'Nacido en la púrpura',
    desc: 'Consigue tu primer objeto de calidad épica.',
  },
  col_first_legendary: {
    name: 'Qué naranja suerte',
    desc: 'Consigue tu primer objeto de calidad legendaria.',
  },
  col_set_vale_arcanist: {
    name: 'Vestiduras del Arcanista del Valle',
    desc: 'Descubre cada pieza de las Vestiduras del Arcanista del Valle.',
  },
  col_set_boundstone_vanguard: {
    name: 'Vanguardia Piedravínculo',
    desc: 'Descubre cada pieza de la Vanguardia Piedravínculo.',
  },
  col_set_greyjaw_stalker: {
    name: 'Equipo del acechador de Greyjaw',
    desc: 'Descubre cada pieza del Equipo del acechador de Greyjaw.',
  },
  col_set_deathlord: {
    name: 'Armamento de guerra de Barrowlord',
    desc: 'Descubre cada pieza del Armamento de guerra de Barrowlord.',
  },
  col_set_wyrmshadow: {
    name: 'Vestimentas Nightfang',
    desc: 'Descubre cada pieza de las Vestimentas Nightfang.',
  },
  col_set_necromancers: {
    name: 'Atavío de Mournweave',
    desc: 'Descubre cada pieza del Atavío de Mournweave.',
  },
  col_set_crownforged: {
    name: 'Vestiduras Bonewrought',
    desc: 'Descubre cada pieza de las Vestiduras Bonewrought.',
  },
  col_set_nighttalon: { name: 'Pelaje Direfang', desc: 'Descubre cada pieza del Pelaje Direfang.' },
  col_set_soulflame: {
    name: 'Vestiduras Wraithfire',
    desc: 'Descubre cada pieza de las Vestiduras Wraithfire.',
  },
  col_set_stormcallers: {
    name: 'Vestimentas de Galecall',
    desc: 'Descubre cada pieza de las Vestimentas de Galecall.',
  },
  col_seven_regalia: {
    name: 'El guardarropa séptuple',
    desc: 'Descubre cada pieza de las siete familias de armaduras épicas.',
    title: 'el Resplandeciente',
  },
  col_true_colors: {
    name: 'Tus verdaderos colores',
    desc: 'Salta al campo con cualquier apariencia que no sea la predeterminada de tu clase.',
  },
  col_all_slots: {
    name: 'De punta en blanco, once veces',
    desc: 'Ten un objeto equipado en las once ranuras de equipo al mismo tiempo.',
  },
  col_quartermaster_buyout: {
    name: 'Cliente preferente',
    desc: 'Descubre las diez piezas de equipo del inventario del Intendente Vex.',
  },
  col_glimmerfin: {
    name: 'Un destello de esperanza',
    desc: 'Pesca un Koi Destello Solar.',
  },
  col_full_creel: {
    name: 'Nasa llena',
    desc: 'Descubre las seis capturas comunes de las aguas del Valle, la Ciénaga y las Alturas.',
  },
  col_junk_drawer: {
    name: 'El cajón de los trastos',
    desc: 'Descubre 10 objetos distintos de calidad pobre.',
  },
  pvp_arena_first_match: {
    name: 'Arena en las botas',
    desc: 'Disputa un combate clasificatorio en el Coliseo Ceniciento, en cualquiera de las dos categorías.',
  },
  pvp_arena_first_win: {
    name: 'La multitud ruge',
    desc: 'Gana un combate clasificatorio de arena en cualquiera de las dos categorías.',
  },
  pvp_arena_1v1_1600: {
    name: 'Aspirante del Coliseo',
    desc: 'Alcanza un índice de 1600 en la categoría 1c1 de la arena.',
  },
  pvp_arena_1v1_1750: {
    name: 'Rival del Coliseo',
    desc: 'Alcanza un índice de 1750 en la categoría 1c1 de la arena.',
  },
  pvp_arena_1v1_1900: {
    name: 'Gladiador',
    desc: 'Alcanza un índice de 1900 en la categoría 1c1 de la arena.',
    title: 'Gladiador',
  },
  pvp_arena_2v2_1600: {
    name: 'Dúo firme',
    desc: 'Alcanza un índice de 1600 en la categoría 2c2 de la arena.',
  },
  pvp_arena_2v2_1750: {
    name: 'Pareja temible',
    desc: 'Alcanza un índice de 1750 en la categoría 2c2 de la arena.',
  },
  pvp_arena_2v2_1900: {
    name: 'Compenetración perfecta',
    desc: 'Alcanza un índice de 1900 en la categoría 2c2 de la arena.',
  },
  pvp_duel_first_win: { name: 'Esto se arregla afuera', desc: 'Gana un duelo.' },
  pvp_duel_grace: {
    name: 'Una lección de humildad',
    desc: 'Pierde un duelo con la dignidad casi intacta.',
  },
  pvp_vcup_first_match: {
    desc: 'Completa un partido entero de la Copa del Valle en el El Sembradal, ganes o pierdas. Los partidos de la Copa del Valle ya no se pueden jugar, así que ya no se puede obtener de nuevo.',
    name: 'Botas en la cancha',
  },
  pvp_vcup_first_win: {
    desc: 'Gana un partido puntuado de la Copa del Valle. Los partidos de la Copa del Valle ya no se pueden jugar, así que ya no se puede obtener de nuevo.',
    name: 'El primer trofeo',
  },
  pvp_vcup_wins_10: {
    desc: 'Gana 10 partidos puntuados de la Copa del Valle. Los partidos de la Copa del Valle ya no se pueden jugar, así que ya no se puede obtener de nuevo.',
    name: 'Balonjabalista curtido',
  },
  pvp_vcup_wins_25: {
    desc: 'Gana 25 partidos puntuados de la Copa del Valle. Los partidos de la Copa del Valle ya no se pueden jugar, así que ya no se puede obtener de nuevo.',
    name: 'Leyenda del balonjabalí',
    title: 'Leyenda del balonjabalí',
  },
  pvp_vcup_first_goal: {
    desc: 'Marca un gol en un partido puntuado de la Copa del Valle. Los partidos de la Copa del Valle ya no se pueden jugar, así que ya no se puede obtener de nuevo.',
    name: 'Estreno goleador',
  },
  pvp_vcup_hat_trick: {
    desc: 'Marca tres goles en un mismo partido puntuado de la Copa del Valle, en la categoría de 3 contra 3 o superior. Los partidos de la Copa del Valle ya no se pueden jugar, así que ya no se puede obtener de nuevo.',
    name: 'Héroe del triplete',
  },
  pvp_vcup_golden_goal: {
    desc: 'Marca el gol de oro que decide un partido puntuado de la Copa del Valle. Los partidos de la Copa del Valle ya no se pueden jugar, así que ya no se puede obtener de nuevo.',
    name: 'Momento de oro',
  },
  pvp_vcup_first_save: {
    desc: 'Haz una parada como portero en un partido puntuado de la Copa del Valle, en la categoría de 3 contra 3 o superior. Solo cuenta un disparo lo bastante rápido como para poner a prueba tu agarre; una captura suave no cuenta. Los partidos de la Copa del Valle ya no se pueden jugar, así que ya no se puede obtener de nuevo.',
    name: 'Manos seguras',
  },
  pvp_vcup_clean_sheet: {
    desc: 'Gana como portero un partido puntuado de la Copa del Valle sin encajar goles, en la categoría de 3 contra 3 o superior. Los partidos de la Copa del Valle ya no se pueden jugar, así que ya no se puede obtener de nuevo.',
    name: 'Por aquí no pasa nada',
  },
  pvp_vcup_guild_win: {
    desc: 'Gana un partido puntuado de la Copa del Valle bajo el estandarte de tu hermandad. Los partidos de la Copa del Valle ya no se pueden jugar, así que ya no se puede obtener de nuevo.',
    name: 'Por el estandarte',
  },
  pvp_fiesta_first_bout: {
    desc: 'Disputa un combate Fiesta completo de 2 contra 2, ganes o pierdas. Los combates Fiesta ya no se ofrecen en la cola de la Arena, así que esto ya no se puede obtener de nuevo.',
    name: 'Colado en la Fiesta',
  },
  pvp_fiesta_first_win: {
    name: 'El alma de la Fiesta',
    desc: 'Gana un combate Fiesta de 2 contra 2. Los combates Fiesta ya no se ofrecen en la cola de la Arena, así que esto ya no se puede obtener de nuevo.',
  },
  pvp_fiesta_double: {
    desc: 'Consigue dos derribos en Fiesta en un intervalo de cuatro segundos. Los combates Fiesta ya no se ofrecen en la cola de la Arena, así que esto ya no se puede obtener de nuevo.',
    name: 'Doble problema',
  },
  pvp_fiesta_shutdown: {
    desc: 'Derriba en Fiesta a un enemigo que lleve una racha de tres o más. Los combates Fiesta ya no se ofrecen en la cola de la Arena, así que esto ya no se puede obtener de nuevo.',
    name: 'Aguafiestas',
  },
  pvp_fiesta_full_build: {
    desc: 'Gana un combate Fiesta con una mejora fijada en cada una de las tres oleadas. Los combates Fiesta ya no se ofrecen en la cola de la Arena, así que esto ya no se puede obtener de nuevo.',
    name: 'Vestido para la ocasión',
  },
  pvp_fiesta_powerups: {
    desc: 'Recoge al menos una vez cada una de las cuatro mejoras del anillo: Demonio de la Velocidad, Coloso, Botas Lunares y Berserker. Los combates Fiesta ya no se ofrecen en la cola de la Arena, así que esto ya no se puede obtener de nuevo.',
    name: 'Uno de cada',
  },
  pvp_fiesta_five_kills: {
    desc: 'Consigue cinco derribos en un mismo combate Fiesta. Los combates Fiesta ya no se ofrecen en la cola de la Arena, así que esto ya no se puede obtener de nuevo.',
    name: 'Cargando con la Fiesta',
  },
  soc_first_party: { name: 'Mejor acompañados', desc: 'Únete a un grupo con otro jugador.' },
  soc_full_house: {
    name: 'Casa llena',
    desc: 'Supera una mazmorra con un grupo completo de cinco.',
  },
  soc_guild_joined: {
    name: 'Bajo un mismo estandarte',
    desc: 'Conviértete en miembro de una hermandad.',
  },
  soc_guild_founded: { name: 'La pluma fundadora', desc: 'Funda tu propia hermandad.' },
  soc_first_trade: { name: 'Un trato justo', desc: 'Completa un intercambio con otro jugador.' },
  soc_first_sale: {
    name: 'Abierto al público',
    desc: 'Cobra las monedas de tu primera venta en el Mercado Mundial.',
  },
  soc_steady_custom: {
    name: 'Clientela fija',
    desc: 'Cobra un total acumulado de 10 de oro por tus ventas en el Mercado Mundial.',
  },
  soc_market_magnate: {
    name: 'Magnate del mercado',
    desc: 'Cobra un total acumulado de 100 de oro por tus ventas en el Mercado Mundial.',
    title: 'Magnate del mercado',
  },
  soc_by_ravens_wing: {
    name: 'En alas del cuervo',
    desc: 'Envía una carta del Correo del Cuervo que lleve monedas o un paquete.',
  },
  soc_room_for_more: { name: 'Sitio para más', desc: 'Compra tu primera ampliación de banco.' },
  soc_gilded_strongbox: {
    name: 'El Arca Dorada',
    desc: 'Compra cada ampliación de banco que los tesoreros estén dispuestos a venderte.',
  },
  soc_meet_bursar: {
    name: 'En Fernando confiamos',
    desc: 'Presenta tus respetos al Tesorero Fernando, custodio del Arca Dorada en Eastbrook.',
  },
  soc_pocket_money: {
    name: 'Dinero de bolsillo',
    desc: 'Saquea un total acumulado de 1 de oro en monedas.',
  },
  soc_heavy_purse: {
    name: 'Bolsa pesada',
    desc: 'Saquea un total acumulado de 10 de oro en monedas.',
  },
  soc_wyrms_hoard: {
    name: 'Un tesoro de wyrm',
    desc: 'Saquea un total acumulado de 100 de oro en monedas.',
  },
  soc_civic_duty: { name: 'Deber cívico', desc: 'Asigna tu primer punto de enfoque del pueblo.' },
  exp_long_road_north: {
    name: 'El largo camino al norte',
    desc: 'Visita los tres asentamientos principales: Eastbrook, Fenbridge y Highwatch.',
  },
  exp_vale_wayfarer: {
    name: 'Caminante del Valle',
    desc: 'Visita los once lugares con nombre del Valle de Eastbrook.',
  },
  exp_marsh_wayfarer: {
    name: 'Caminante de la Ciénaga',
    desc: 'Visita los ocho lugares con nombre de la Ciénaga de Mirefen.',
  },
  exp_peaks_wayfarer: {
    name: 'Caminante de las Alturas',
    desc: 'Visita los diez lugares con nombre de las Alturas de Thornpeak.',
  },
  exp_world_traveler: {
    name: 'Trotamundos',
    desc: 'Consigue la gesta de caminante de las tres zonas.',
    title: 'Caminante',
  },
  exp_something_shiny: { name: 'Algo brillante', desc: 'Recoge un objeto reluciente del suelo.' },
  exp_first_ore: {
    name: 'El pico y la piedra',
    desc: 'Recolecta tu primer nodo de mineral.',
  },
  exp_first_timber: { name: '¡Árbol va!', desc: 'Recolecta tu primer nodo de madera.' },
  exp_first_herb: { name: 'Mano verde', desc: 'Recolecta tu primer nodo de hierbas.' },
  feat_era_cap: {
    name: 'Hijo de la Primera Era',
    desc: 'Alcanzaste el nivel 20 mientras la Primera Era estaba en curso.',
  },
  feat_book_complete: {
    name: 'El libro completo',
    desc: 'Consigue cada gesta del Libro de Gestas.',
  },
  feat_brightwood_relic: {
    name: 'Brightwood en la memoria',
    desc: 'Conserva una reliquia del viejo Brightwood: el Jubón de piel de zarza o la Corona del Monarca.',
  },
  hid_saul_footnote: {
    name: 'Una nota al pie de la historia',
    desc: 'Importunaste a Saul el Cronista nueve veces sin pausa.',
    title: 'Nota al pie',
  },
  hid_gilded_tour: {
    name: 'La gira dorada',
    desc: 'Hiciste negocios con las tres sucursales del Arca Dorada.',
  },
  hid_fall_death: {
    name: 'La gravedad siempre gana',
    desc: 'Moriste tras una larga conversación con el suelo.',
  },
  hid_keepers_toll_twice: {
    name: 'El Guardián cobra dos veces',
    desc: 'Moriste mientras el Tributo del Guardián aún pesaba sobre ti.',
  },
  hid_roll_hundred: { name: 'Cien natural', desc: 'Sacaste un 100 perfecto en un /roll sin más.' },
  hid_yumi_cheer: {
    name: 'Fan número uno de Yumi',
    desc: 'Vitoreaste a Yumi donde podía oírte, en pleno combate.',
  },
  hid_bountiful_coffer: {
    name: 'El cofre púrpura',
    desc: 'Forzaste un Cofre Pródigo antes de que pudiera trabarse.',
  },
  hid_companion_save: {
    name: 'No mientras ella vigile',
    desc: 'Tu compañera de expedición puso de nuevo en pie a un aliado caído.',
  },
  hid_codfather: {
    name: 'Ya eres de la familia',
    desc: 'Sacaste a El Bacaladrino de los Bajíos de Deepfen.',
  },
  prog_crown_below: {
    name: 'La corona de las profundidades',
    desc: 'Sigue la corona desde los campos de huesos inquietos hasta la tumba del rey Nythraxis y lleva El fin del Azote a su término.',
  },
  prog_mere_at_rest: {
    name: 'El lago en reposo',
    desc: 'Acompaña hasta el final la guardia de Ondrel Vane, el Vigía de la Marea: el coro silenciado, la Espiral Pálida abatida y la Luna Ahogada puesta a descansar.',
  },
  prog_callused_hands: {
    name: 'Manos encallecidas',
    desc: 'Completa Un oficio para cada mano y gánate tu primer callo en los oficios de Eastbrook.',
  },
  prog_tools_of_the_trade: {
    name: 'Las herramientas del oficio',
    desc: 'Completa una fabricación en una estación de artesanía.',
  },
  dgn_nythraxis_crypt: {
    name: 'Lo que guardaba la cripta',
    desc: 'Adéntrate en la Cripta abandonada y recupera de sus guardianes las dos mitades de la piedra clave y el diario antiguo.',
  },
  chr_marsh_first_cast: {
    name: 'Anguilas entre los juncos',
    desc: 'Pesca un pez en las aguas de la Ciénaga de Mirefen.',
  },
  prog_guildsworn: {
    name: 'Juramentado del Oficio',
    desc: 'Sintonízate con un par de arquetipos y toma sus oficios en serio.',
    title: 'Juramentado del Oficio',
  },
  prog_masterwright: {
    name: 'Gran Artesano',
    desc: 'Fabrica tu primera obra maestra, una pieza tan fina que toda la zona se entera.',
    title: 'Gran Artesano',
  },
  prog_fishing_100: {
    name: 'Viejo Sal',
    desc: 'Alcanza 100 de pericia en Pesca.',
  },
  prog_master_angler: {
    name: 'Pescador Maestro',
    desc: 'Alcanza 200 de pericia en Pesca, la verdadera cumbre del arte del pescador.',
    title: 'Pescador Maestro',
  },
  prog_engineering_50: {
    name: 'Tuercas y engranajes',
    desc: 'Alcanza 50 de habilidad en Ingeniería.',
  },
  prog_alchemy_50: {
    name: 'Brebajes extraños',
    desc: 'Alcanza 50 de habilidad en Alquimia.',
  },
  prog_cooking_50: {
    name: 'Chef curtido',
    desc: 'Alcanza 50 de habilidad en Cocina.',
  },
  prog_leatherworking_50: {
    name: 'Oficio del curtidor',
    desc: 'Alcanza 50 de habilidad en Peletería.',
  },
  prog_tailoring_50: {
    name: 'Costura de primera',
    desc: 'Alcanza 50 de habilidad en Sastrería.',
  },
  prog_enchanting_50: {
    name: 'Un destello de arcana',
    desc: 'Alcanza 50 de habilidad en Encantación.',
  },
  prog_weaponcrafting_50: {
    name: 'Filo y temple',
    desc: 'Alcanza 50 de habilidad en Fabricación de armas.',
  },
  prog_armorcrafting_50: {
    name: 'Martillo y plancha',
    desc: 'Alcanza 50 de habilidad en Fabricación de armaduras.',
  },
  prog_grandmaster_engineering: {
    name: 'Gran Maestro de Ingeniería',
    desc: 'Alcanza 125 de habilidad en Ingeniería, la verdadera cumbre del oficio.',
    title: 'Gran Maestro de Ingeniería',
  },
  prog_grandmaster_alchemy: {
    name: 'Gran Maestro de Alquimia',
    desc: 'Alcanza 125 de habilidad en Alquimia, la verdadera cumbre del oficio.',
    title: 'Gran Maestro de Alquimia',
  },
  prog_grandmaster_cooking: {
    name: 'Gran Maestro de Cocina',
    desc: 'Alcanza 125 de habilidad en Cocina, la verdadera cumbre del oficio.',
    title: 'Gran Maestro de Cocina',
  },
  prog_grandmaster_leatherworking: {
    name: 'Gran Maestro de Peletería',
    desc: 'Alcanza 125 de habilidad en Peletería, la verdadera cumbre del oficio.',
    title: 'Gran Maestro de Peletería',
  },
  prog_grandmaster_tailoring: {
    name: 'Gran Maestro de Sastrería',
    desc: 'Alcanza 125 de habilidad en Sastrería, la verdadera cumbre del oficio.',
    title: 'Gran Maestro de Sastrería',
  },
  prog_grandmaster_enchanting: {
    name: 'Gran Maestro de Encantación',
    desc: 'Alcanza 125 de habilidad en Encantación, la verdadera cumbre del oficio.',
    title: 'Gran Maestro de Encantación',
  },
  prog_grandmaster_weaponcrafting: {
    name: 'Gran Maestro de Fabricación de armas',
    desc: 'Alcanza 125 de habilidad en Fabricación de armas, la verdadera cumbre del oficio.',
    title: 'Gran Maestro de Fabricación de armas',
  },
  prog_grandmaster_armorcrafting: {
    name: 'Gran Maestro de Fabricación de armaduras',
    desc: 'Alcanza 125 de habilidad en Fabricación de armaduras, la verdadera cumbre del oficio.',
    title: 'Gran Maestro de Fabricación de armaduras',
  },
  col_pristine_vein: {
    name: 'Vena prístina',
    desc: 'Abre una vena prístina y deja que toda la zona se entere.',
  },
  col_ancient_heartwood: {
    name: 'Duramen antiguo',
    desc: 'Extrae un trozo de duramen antiguo de un árbol derribado.',
  },
  col_moonlit_bloom: {
    name: 'Flor iluminada por la luna',
    desc: 'Cosecha una flor iluminada por la luna en el mismo instante en que se abre.',
  },
  col_perfect_specimen: {
    name: 'Espécimen perfecto',
    desc: 'Obtén un espécimen perfecto de una bestia cosechada, sin un rasguño ni una mella.',
  },
  soc_first_salvage: {
    name: 'Nada se desperdicia',
    desc: 'Desguaza una pieza de equipo para recuperar sus materiales en bruto.',
  },
  soc_salvage_50: {
    name: 'El taller del desmontador',
    desc: 'Desguaza 50 piezas de equipo para recuperar sus materiales en bruto.',
  },
  dgn_wildheart_basin: {
    name: 'La cuenca contraataca',
    desc: 'Derrota a Zulgar, Voz de la Cuenca, en la Cuenca del Corazón Salvaje.',
  },
  dgn_wildheart_basin_heroic: {
    name: 'Heroico: La Cuenca del Corazón Salvaje',
    desc: 'Derrota a Zulgar, Voz de la Cuenca, en la Cuenca del Corazón Salvaje en dificultad heroica.',
  },
  chr_peaks_gatherer: {
    name: 'Cosecha de las Alturas',
    desc: 'Recolecta una veta de mineral, un árbol talable y un macizo de hierbas en las Alturas de Thornpeak.',
  },
  chr_marsh_rares_ii: {
    name: 'El Glotón, Contado',
    desc: 'Mata a Grubjaw el Glotón, un cuarto terror con nombre de la Ciénaga de Mirefen que quedó fuera del primer recuento.',
  },
  chr_peaks_rares_ii: {
    name: 'Más nombres tallados en el risco',
    desc: 'Mata al Viejo Cragmaw y al Señor de Esquirlas Kazzix, dos terrores con nombre más de las Alturas de Thornpeak que quedaron fuera del primer recuento.',
  },
  chr_gleamstag: {
    name: 'La leyenda que no atacaba primero',
    desc: 'Mata al Ciervo Fulgurante, un élite raro y esquivo que no ataca a menos que lo acorralen.',
  },
  chr_hollow_rares: {
    name: 'La manada recuerda',
    desc: 'Mata al Viejo Marrowshell y a Aurelhorn, Primero de la Manada, los dos jefes raros errantes de la Hondonada.',
  },
  chr_willowfen_gatherer: {
    name: 'La abundancia del pantano',
    desc: 'Recolecta una veta de mineral, un árbol talable y un macizo de hierbas en el Pantano de los Sauces.',
  },
  chr_willowfen_first_cast: {
    name: 'Ondas en los Páramos de Lirios',
    desc: 'Pesca un pez en las aguas del Pantano de los Sauces.',
  },
  chr_galecrest_gatherer: {
    name: 'Cosecha en el promontorio',
    desc: 'Recolecta una veta de mineral, un árbol talable y un macizo de hierbas en la Cresta del Vendaval.',
  },
  chr_galecrest_first_cast: {
    name: 'Un sedal en el Lago Espejo',
    desc: 'Pesca un pez en las aguas de la Cresta del Vendaval.',
  },
  chr_farshore_gatherer: {
    name: 'Provisiones isleñas',
    desc: 'Recolecta una veta de mineral, un árbol talable y un macizo de hierbas en la Costa Lejana.',
  },
  chr_farshore_first_cast: {
    name: 'Lo que saben las gaviotas',
    desc: 'Pesca un pez en las aguas de la Costa Lejana.',
  },
  prog_engineering_rare: {
    name: 'Ingeniería de precisión',
    desc: 'Fabrica tu primer objeto de calidad rara en Ingeniería.',
  },
  prog_alchemy_rare: {
    name: 'Una cosecha excepcional',
    desc: 'Fabrica tu primer objeto de calidad rara en Alquimia.',
  },
  prog_cooking_rare: {
    name: 'Un plato para el recuerdo',
    desc: 'Fabrica tu primer objeto de calidad rara en Cocina.',
  },
  prog_leatherworking_rare: {
    name: 'Curtido fino',
    desc: 'Fabrica tu primer objeto de calidad rara en Peletería.',
  },
  prog_tailoring_rare: {
    name: 'Una puntada magistral',
    desc: 'Fabrica tu primer objeto de calidad rara en Sastrería.',
  },
  prog_weaponcrafting_rare: {
    name: 'Templado hasta brillar',
    desc: 'Fabrica tu primer objeto de calidad rara en Fabricación de armas.',
  },
  prog_armorcrafting_rare: {
    name: 'Blindado a la perfección',
    desc: 'Fabrica tu primer objeto de calidad rara en Fabricación de armaduras.',
  },
  col_reliquary_rank_2: {
    name: 'Guardabotines',
    desc: 'Alcanza el rango de Curador 2 en El Relicario (10 reliquias únicas catalogadas).',
    title: 'Guardabotines',
  },
  col_reliquary_rank_3: {
    name: 'El Catalogador',
    desc: 'Alcanza el rango de Curador 3 en El Relicario (25 reliquias únicas catalogadas).',
    title: 'el Catalogador',
  },
  col_reliquary_rank_4: {
    name: 'Archicurador',
    desc: 'Alcanza el rango de Curador 4 en El Relicario (50 reliquias únicas catalogadas).',
    title: 'Archicurador',
  },
  col_reliquary_rank_5: {
    name: 'Botines Eternos',
    desc: 'Alcanza el rango de Curador 5 en El Relicario (100 reliquias únicas catalogadas).',
  },
  col_reliquary_complete: {
    name: 'El Gran Relicario',
    desc: 'Cataloga todas las reliquias de El Relicario que un personaje pueda conservar. Que el catálogo crezca después nunca te lo quita.',
    title: 'Curador de la Cámara',
  },
  col_reliquary_conquerors: {
    name: 'Estante de Conquistadores',
    desc: 'Cataloga todas las reliquias del estante Conquistadores de El Relicario. Que el catálogo crezca después nunca te lo quita.',
    title: 'Rompecámaras',
  },
  col_reliquary_illum_nythraxis_heroic: {
    name: 'Nythraxis iluminada',
    desc: 'Ilumina la página Heroico: Incursión de Nythraxis de El Relicario.',
    title: 'Luz de Nythraxis',
  },
  col_reliquary_illum_thunzharr: {
    name: 'Thunzharr iluminada',
    desc: 'Ilumina la página Thunzharr, el Pico Despierto de El Relicario.',
    title: 'Luz de Thunzharr',
  },
  col_reliquary_illum_gravewyrm_heroic: {
    name: 'Santuario iluminado',
    desc: 'Ilumina la página Heroico: Santuario del Gravewyrm de El Relicario.',
    title: 'Luz del Santuario',
  },
  soc_strongbox_outfitter: {
    name: 'El Equipador del Arca',
    desc: 'Desbloquea tu primer espacio de bolsa del banco.',
  },
  soc_four_bags_deep: {
    name: 'Las cuatro bolsas',
    desc: 'Desbloquea los cuatro espacios de bolsa del banco.',
  },
  dgn_ignivar: {
    name: 'El Heraldo cae',
    desc: 'Derrota a Ignivar, Heraldo de la Última Llama, en el Crisol de la Última Fuente.',
  },
  dgn_ignivar_heroic: {
    name: 'Heroico: El Heraldo cae',
    desc: 'Derrota a Ignivar, Heraldo de la Última Llama, en dificultad heroica.',
  },
  dgn_varkhul: {
    name: 'La Forja se enfría',
    desc: 'Derrota a Varkhul, Padre de la Forja de la Última Llama, en el Crisol Interior.',
  },
  dgn_varkhul_heroic: {
    name: 'Heroico: La Forja se enfría',
    desc: 'Derrota a Varkhul, Padre de la Forja de la Última Llama, en dificultad heroica.',
  },
  dgn_varkhul_flawless: {
    name: 'Ni una brasa perdida',
    desc: 'Derrota a Varkhul, Padre de la Forja de la Última Llama, en dificultad heroica sin que muera un solo miembro de la banda.',
    title: 'el Incólume',
  },
  col_set_bramblehide: {
    name: 'Piel de Zarza de Roots',
    desc: 'Descubre cada pieza de la Piel de Zarza de Roots.',
  },
  col_golden_harvest: {
    name: 'Cosecha dorada',
    desc: 'Recoge una cosecha dorada y haz que toda la zona se entere.',
  },
  prog_legendmaker: {
    name: 'El creador de leyendas',
    desc: 'Eleva una obra Perfeccionada a legendaria con un Deed de Creación y dale un nombre propio.',
  },
  hid_forgebreaker: {
    name: 'Una fuente sin cadenas',
    desc: 'Forja tú mismo Rompeforjas y vuelve junto a Maelin con el martillo terminado.',
  },
  exp_arcane_calligraphy: {
    name: 'Una Mano Firme',
    desc: 'Completa la Caligrafía Arcana en el Valle de Eastbrook.',
  },
  exp_arcane_calligraphy_gold: {
    name: 'Escrito en Luz de Estrellas',
    desc: 'Consigue una calificación de Oro en Caligrafía Arcana.',
    title: 'Invocador de Runas',
  },
  exp_forge_helper: {
    name: 'Un Martillo Servicial',
    desc: 'Ayuda a la Herrera Mara a terminar un escudo en Wyrmwatch.',
  },
  exp_last_barricade: {
    name: 'La Última Barricada',
    desc: 'Resiste en el paso del bosque contra la horda de no muertos.',
  },
  exp_borrowed_face: {
    name: 'Un Rostro Prestado',
    desc: 'Desenmascara y derrota al infiltrado entre la guardia de Fenbridge.',
  },
  exp_windrider_slalom: {
    name: 'Eslalon del Jinete del Viento',
    desc: 'Completa el descenso en planeador mecánico por el cañón de la Cresta del Vendaval.',
  },
  exp_duskweave_dispatches: {
    name: 'Despachos de Tejido Crepuscular',
    desc: 'Recupera los despachos de los bandidos mientras llevas puesta la capa encantada de Valerie.',
  },
  exp_wisp_maze: {
    name: 'Una Luz en el Laberinto',
    desc: 'Recupera las bolsas de monedas robadas y escapa del laberinto del Jardín Eterno.',
  },
  prog_rift_watch_trusted: {
    name: 'De Confianza para la Guardia de la Brecha',
    desc: 'Alcanza reputación Confiable con la Guardia de la Brecha.',
  },
  prog_church_order_trusted: {
    name: 'De Confianza para la Orden de la Iglesia',
    desc: 'Alcanza reputación Confiable con la Orden de la Iglesia.',
  },
  prog_automatons_trusted: {
    name: 'De Confianza para los Autómatas',
    desc: 'Alcanza reputación Confiable con los Autómatas.',
  },
  prog_rift_watch_champion: {
    name: 'Campeón de la Guardia de la Brecha',
    desc: 'Alcanza reputación de Campeón con la Guardia de la Brecha.',
    title: 'Guardián de la Brecha',
  },
  prog_church_order_champion: {
    name: 'Campeón de la Orden de la Iglesia',
    desc: 'Alcanza reputación de Campeón con la Orden de la Iglesia.',
    title: 'Guardián del Alba',
  },
  prog_automatons_champion: {
    name: 'Campeón de los Autómatas',
    desc: 'Alcanza reputación de Campeón con los Autómatas.',
    title: 'Maestro Forjador',
  },
  prog_faction_champion_all: {
    name: 'Campeón de Todos los Estandartes',
    desc: 'Alcanza reputación de Campeón con la Guardia de la Brecha, la Orden de la Iglesia y los Autómatas.',
  },
  exp_clue_first_casket: {
    name: 'Tesoro Encontrado',
    desc: 'Abre un Cofre del Tesoro desenterrado al final de una búsqueda de pergamino de pistas.',
  },
  exp_clue_ten_caskets: {
    name: 'Cazador de Tesoros',
    desc: 'Abre 10 Cofres del Tesoro desenterrados al final de búsquedas de pergamino de pistas.',
    title: 'Cazatesoros',
  },
  exp_harbor_to_harbor: {
    name: 'De Puerto a Puerto',
    desc: 'Navega en ambos transbordadores de ida y vuelta: de Eastbrook a Moonrest, y de Wickharbor a Wyrmwatch.',
  },
  cmb_coinsack_caught: {
    name: 'Atrapada con las manos en la masa',
    desc: 'Atrapa una Rata de Bolsa de Monedas en un Tesoro Enterrado antes de que escape con el oro.',
  },
  exp_wisp_maze_hard: {
    name: 'Mas brillante que las sombras',
    desc: 'Recupera las bolsas de monedas robadas y escapa del laberinto de Evergarden en dificultad Hard.',
  },
  prog_titan: {
    name: 'Titán',
    desc: 'Gana 10.000.000 de experiencia a lo largo de tu vida.',
    title: 'Titán',
  },
  pvp_flag_1h: {
    name: 'Audaz',
    desc: 'Mantén JcJ del mundo activado durante 1 hora de juego mientras estés vivo en el mundo abierto o en una partida JcJ. Los santuarios, las instancias JcE, la muerte y la desconexión pausan el progreso; desactivarlo lo reinicia. Los títulos obtenidos son permanentes.',
    title: 'Audaz',
  },
  pvp_flag_3h: {
    name: 'Desafiante',
    desc: 'Mantén JcJ del mundo activado durante 3 horas de juego mientras estés vivo en el mundo abierto o en una partida JcJ. Los santuarios, las instancias JcE, la muerte y la desconexión pausan el progreso; desactivarlo lo reinicia. Los títulos obtenidos son permanentes.',
    title: 'Desafiante',
  },
  pvp_flag_6h: {
    name: 'Intrépido',
    desc: 'Mantén JcJ del mundo activado durante 6 horas de juego mientras estés vivo en el mundo abierto o en una partida JcJ. Los santuarios, las instancias JcE, la muerte y la desconexión pausan el progreso; desactivarlo lo reinicia. Los títulos obtenidos son permanentes.',
    title: 'Intrépido',
  },
  pvp_flag_24h: {
    name: 'Inquebrantable',
    desc: 'Mantén JcJ del mundo activado durante 24 horas de juego mientras estés vivo en el mundo abierto o en una partida JcJ. Los santuarios, las instancias JcE, la muerte y la desconexión pausan el progreso; desactivarlo lo reinicia. Los títulos obtenidos son permanentes.',
    title: 'Inquebrantable',
  },
  pvp_flag_168h: {
    name: 'Indomable',
    desc: 'Mantén JcJ del mundo activado durante 7 días de juego mientras estés vivo en el mundo abierto o en una partida JcJ. Los santuarios, las instancias JcE, la muerte y la desconexión pausan el progreso; desactivarlo lo reinicia. Los títulos obtenidos son permanentes.',
    title: 'Indomable',
  },
  cmb_balgath: {
    name: 'Capataz nunca más',
    desc: 'Devuelve al Capataz Enterrado a su túmulo.',
  },

  cmb_balgath_ten: {
    name: 'El túmulo no retiene nada',
    desc: 'Derriba al Capataz Enterrado diez veces.',
  },

  cmb_point_taken: {
    name: 'Punta certera',
    desc: 'Apaga el farol del Capataz de Paja en el patio de instrucción de la leva y aprovecha que caen sus tablones.',
  },

  dgn_olen_buttress: {
    name: 'Defender la muralla',
    desc: 'Derrota al Caballero Comandante Olen sin que su Baluarte de rebote golpee nunca a un segundo jugador.',
  },

  dgn_ossick_moored: {
    name: 'Puerto seguro',
    desc: 'Derrota al Carcelero Ossick sin que nadie sea arrastrado a la Fosa de ahogamiento.',
  },

  dgn_vael_beacon: {
    name: 'A la luz de la baliza',
    desc: 'Derrota a Vael el Fogbinder sin hacer estallar una sola Sombra de Niebla.',
  },

  dgn_turretback: {
    name: 'Aviso de desalojo',
    desc: 'Derrota al Capitán del Naufragio sin que nadie reciba Andanada espectral.',
  },

  dgn_selthe_pitch: {
    name: 'Todas las voces afinadas',
    desc: 'Derrota a la Madre del Coro Selthe con cada Coro compartido por dos o más jugadores y sin que ningún Solo toque a otro jugador.',
  },

  dgn_colossus_mirror: {
    name: 'Romper el cristal',
    desc: 'Derrota al Coloso de Cristal de Marea rompiendo cada reflejo en los 15 segundos siguientes a su aparición.',
  },

  dgn_ysolei_high_and_dry: {
    name: 'A salvo en tierra seca',
    desc: 'Derrota a Ysolei, Avatar de la Luna Ahogada, sin que nadie reciba su Impacto de marea.',
  },

  dgn_mere_hydra: {
    name: 'Todas las cabezas abatidas',
    desc: 'Mata a las tres cabezas de la Hidra de la Laguna con una diferencia máxima de 10 segundos entre ellas.',
  },

  dgn_crypt_knellwyrm: {
    name: 'Ni un pelo chamuscado',
    desc: 'Derrota al Vermis del Doblar sin que nadie se queme con su Pasada de fuego de pira.',
  },

  dgn_turnkey_cage: {
    name: 'Ninguna jaula nos retiene',
    desc: 'Derrota al Alcaide de la Prisión sin que nadie sea aplastado en una Jaula de hierro.',
  },

  dgn_beastmaster_apart: {
    name: 'A raya',
    desc: 'Derrota al Maestro de Bestias Señor de los Colmillos y a su Gran Jaguar con Vínculo de la manada activo menos de 10 segundos en total.',
  },

  dgn_gorgebloom_clean: {
    name: 'Control de maleza',
    desc: 'Derrota a la Flor Devoradora sin que crezca un solo Brote Espinoso.',
  },

  dgn_zulgar_uncaught: {
    name: 'Nunca atrapados',
    desc: 'Derrota a Zulgar, Voz de la Cuenca, sin que nadie quede Magullado.',
  },

  dgn_great_saurian: {
    name: 'Titán derribado',
    desc: 'Derrota al Gran Saurio y a su Invocador de Maleficios de la Plataforma con una diferencia máxima de 20 segundos entre ellos.',
  },

  dgn_korgath_all_chains: {
    name: 'Un final más piadoso',
    desc: 'Derrota a Korgath el Encadenado con sus cuatro cadenas rotas.',
  },

  dgn_korgath_still_bound: {
    name: 'El sello resiste',
    desc: 'Derrota a Korgath el Encadenado en dificultad heroica sin haber roto nunca al menos dos de sus cadenas.',
  },

  dgn_velkhar_cold: {
    name: 'Consuelo helado',
    desc: 'Derrota al Gran Nigromante Velkhar sin que ningún Caminahuesos Resucitado se alce por segunda vez.',
  },

  dgn_korzul_thin_ice: {
    name: 'Hielo fino',
    desc: 'Derrota a Korzul el Gravewyrm con al menos doce de las diecinueve placas del lago intactas.',
  },

  dgn_sledge_tusker: {
    name: 'Carga fría',
    desc: 'Derrota al Colmilludo del Trineo sin que nadie reciba su Pisotear.',
  },

  dgn_drowned_temple_cantor: {
    name: 'El último verso',
    desc: 'Derrota a Ysolei, Avatar de la Luna Ahogada, con el Último Cantor del Coro Pálido a tu lado.',
    title: 'Testigo del Coro',
  },

  dgn_marrow_tidy: {
    name: 'Un camposanto ordenado',
    desc: 'Derrota al Sacristán Marrow colocando cada Tumba abierta en el borde del Patio de la Campana.',
  },

  dgn_lady_nobody_hanging: {
    name: 'Nadie queda colgando',
    desc: 'Derrota a la Dama del Frío de Huesos sin que deje caer a nadie desde su Abrazo helado.',
  },

  dgn_ilvane_hush: {
    name: 'Silencio ya',
    desc: 'Derrota al Cantor Ilvane sin que su Canto fúnebre de la oquedad golpee a nadie.',
  },

  dgn_morthen_candlelight: {
    name: 'Todas las velas encendidas',
    desc: 'Derrota a Morthen el Gravecaller tras reencender las cuatro Velas del Recuerdo en los 20 segundos siguientes a la aparición de su Resguardo inquieto.',
  },

  dgn_guild_first_contract: {
    name: 'Documento firmado',
    desc: 'Completa uno de los contratos semanales de mazmorra del Salón del Farol.',
  },

  dgn_guild_ten_contracts: {
    name: 'Asiduo del tablón',
    desc: 'Completa 10 contratos semanales de mazmorra del Salón del Farol.',
  },

  dgn_guild_fifty_contracts: {
    name: 'Veterano de los contratos',
    desc: 'Completa 50 contratos semanales de mazmorra del Salón del Farol.',
  },

  feat_guild_writ_runner: {
    name: 'Corredor de Contratos',
    desc: 'Comprado a Garrick Holt, intendente del Salón del Farol, por 6 sellos del farol.',
    title: 'Corredor de Contratos',
  },

  feat_guild_hallsworn: {
    name: 'Juramentado del Salón',
    desc: 'Comprado a Garrick Holt, intendente del Salón del Farol, por 14 sellos del farol.',
    title: 'Juramentado del Salón',
  },

  feat_guild_of_lantern_hall: {
    name: 'Del Salón del Farol',
    desc: 'Comprado a Garrick Holt, intendente del Salón del Farol, por 24 sellos del farol.',
    title: 'del Salón del Farol',
  },
  feat_gourdlight_guise: {
    name: 'Disfraz de la Noche de las Calabazas',
    desc: 'Posee una Cabeza de calabaza tallada, obtenida del Viejo Thatchgrin en su campo más allá del Prado de jabalíes durante la Noche de las Calabazas.',
  },
  feat_old_thatchgrin: {
    name: 'Rastrojo y ceniza',
    desc: 'Ayuda a derrotar al Viejo Thatchgrin en su huerto de calabazas más allá del Prado de jabalíes durante la Noche de las Calabazas.',
  },
  feat_title_gourdlit: {
    name: 'El Iluminado por las Calabazas',
    desc: 'Lee un Escrito del Iluminado por las Calabazas, obtenido de Hester Gourdwick a cambio de Dulces de la Noche de las Calabazas durante el evento.',
    title: 'el Iluminado por las Calabazas',
  },
  feat_title_trickster: {
    name: 'Bromista',
    desc: 'Lee un Escrito del Bromista, obtenido de Hester Gourdwick a cambio de Dulces de la Noche de las Calabazas durante el evento.',
    title: 'Bromista',
  },
  feat_title_hollow_grinned: {
    name: 'El de la Sonrisa Hueca',
    desc: 'Lee un Escrito de la Sonrisa Hueca, obtenido de Hester Gourdwick a cambio de Dulces de la Noche de las Calabazas durante el evento.',
    title: 'el de la Sonrisa Hueca',
  },
  feat_pumpkin_hunter: {
    name: 'Cazador de calabazas',
    desc: 'Encuentra todas las Calabazas embrujadas escondidas por el mundo durante la Noche de las Calabazas.',
    title: 'el Hueco',
  },
  feat_gourdlight_doorsteps: {
    name: 'Cada umbral',
    desc: 'Pide truco o trato a todos los vecinos que respondan a una llamada en Eastbrook, Fenbridge y Highwatch durante la Noche de las Calabazas.',
  },
  feat_gourdlight_errands: {
    name: 'A las órdenes de Hester',
    desc: 'Completa al menos una vez cada uno de los recados rotatorios de Hester Gourdwick durante la Noche de las Calabazas.',
  },
  feat_gourdlight_frights: {
    name: 'Tres pueblos asustados',
    desc: 'Durante el recado ¡Bu! de Hester, asusta a un vecino en cada uno de estos pueblos: Eastbrook, Fenbridge y Highwatch.',
  },
  feat_gourdlight_eve_complete: {
    name: 'La Noche de las Calabazas de principio a fin',
    desc: 'Completa toda la Noche de las Calabazas: derrota al Viejo Thatchgrin, encuentra todas las Calabazas embrujadas, completa cada recado de Hester, llama a todas las puertas y asusta a un vecino en cada uno de los tres pueblos.',
    title: 'el Juramentado de las Calabazas',
  },
  dgn_helper_helper: {
    name: 'Ayudante',
    desc: 'Ayuda a un grupo a derrotar al jefe final de una mazmorra heroica o de una banda 10 veces teniendo ya el bloqueo de botín de esa incursión.',
    title: 'el Ayudante',
  },
  dgn_helper_assistant: {
    name: 'Asistente',
    desc: 'Ayuda a un grupo a derrotar al jefe final de una mazmorra heroica o de una banda 25 veces teniendo ya el bloqueo de botín de esa incursión.',
    title: 'el Asistente',
  },
  dgn_helper_oathkeeper: {
    name: 'Guardajuramentos',
    desc: 'Ayuda a un grupo a derrotar al jefe final de una mazmorra heroica o de una banda 50 veces teniendo ya el bloqueo de botín de esa incursión.',
    title: 'el Guardajuramentos',
  },
  dgn_helper_lightbearer: {
    name: 'Portador de la Luz',
    desc: 'Ayuda a un grupo a derrotar al jefe final de una mazmorra heroica o de una banda 100 veces teniendo ya el bloqueo de botín de esa incursión.',
    title: 'el Portador de la Luz',
  },
  dgn_helper_selfless: {
    name: 'Abnegado',
    desc: 'Ayuda a un grupo a derrotar al jefe final de una mazmorra heroica o de una banda 250 veces teniendo ya el bloqueo de botín de esa incursión.',
    title: 'el Abnegado',
  },
  dgn_riftforged: {
    name: 'Forjado en la Brecha',
    desc: 'Forja tu primer Anillo Forjado en la Brecha.',
  },
  dgn_bound_to_the_beyond: {
    name: 'Ligado al Más Allá',
    desc: 'Mejora tu Anillo Forjado en la Brecha hasta el legendario Anillo de Trascendencia.',
  },
  dgn_flawless_resonance: {
    name: 'Resonancia Impecable',
    desc: 'Llena las cuatro ranuras del Anillo de Trascendencia con gemas de rango SS o superior.',
  },
  dgn_transcendence: {
    name: 'Trascendencia',
    desc: 'Llena las cuatro ranuras del Anillo de Trascendencia con gemas de rango SSS.',
  },
  dgn_master_of_the_rift: {
    name: 'Maestro de la Brecha',
    desc: 'Consigue Forjado en la Brecha, Ligado al Más Allá, Resonancia Impecable y Trascendencia.',
    title: 'Maestro de la Brecha',
  },
};

// es_ES rides this base table plus the delve-vocabulary override layer
// assembled in deed_i18n.ts.
export const dialects: Record<string, DeedLocaleTable> = {
  es_ES: {
    dgn_deepward: {
      name: 'Guarda de las Profundidades',
      desc: 'Conquista cada mazmorra, la banda y las dos Profundidades en dificultad heroica.',
    },
    dlv_lore_journal: {
      name: 'Notas al margen',
      desc: 'Desbloquea las cinco entradas del diario de Profundidad.',
    },
    dlv_companion_max: {
      name: 'Una amiga en las profundidades',
      desc: 'Lleva a una compañera de Profundidad a su rango más alto.',
    },
    dlv_companions_both: {
      name: 'Ambas linternas encendidas',
      desc: 'Lleva a las dos compañeras de Profundidad, la Acólita Tessa y Edda Reedhand, a su rango más alto.',
    },
    dlv_clears_50: { name: 'Cincuenta brazas', desc: 'Completa 50 Profundidades.' },
    dlv_solo_heroic: {
      name: 'Dos son multitud',
      desc: 'Limpia una Profundidad de nivel Heroico sin ningún otro jugador: solo tú y tu compañera.',
    },
    hid_companion_save: {
      name: 'No mientras ella vigile',
      desc: 'Tu compañera de Profundidad puso de nuevo en pie a un aliado caído.',
    },
  },
};
