// Reliquary page name and description locale table for pt_BR
// (data-as-code, size-exempt). One per-base-locale chunk behind
// RELIQUARY_LOCALE_LOADERS in reliquary_i18n.ts, so a visitor downloads only
// their own locale's page strings. Every page name reuses an already-shipped
// string wherever one exists (dungeon, delve, world-boss and item-set entity
// names verbatim; the deed table's heroic-prefix form for the heroic pages), so
// a page never disagrees with the content it collects. Values carry no em or en
// dashes (repo copy rule). English (en / en_CA) resolves to the authored source
// before this table is consulted.
import type { ReliquaryLocaleTable } from '../reliquary_i18n';

export const table: ReliquaryLocaleTable = {
  conquerors_hollow_crypt: {
    name: 'A Cripta Vazia',
    desc: 'Espólios marcantes arrancados de Morthen e da Cripta Vazia.',
  },
  conquerors_hollow_crypt_heroic: {
    name: 'Heroico: A Cripta Vazia',
    desc: 'Épicos exclusivos do modo heroico de Morthen o Gravecaller.',
  },
  conquerors_sunken_bastion: {
    name: 'O Bastião Submerso',
    desc: 'Espólios raros e épicos de Olen e de Vael, o Fogbinder.',
  },
  conquerors_sunken_bastion_heroic: {
    name: 'Heroico: O Bastião Submerso',
    desc: 'Épicos exclusivos do modo heroico de Vael, o Fogbinder.',
  },
  conquerors_drowned_temple: {
    name: 'O Templo Afogado',
    desc: 'Espólios raros de Mãe-do-Coro Selthe e de Ysolei, Avatar da Lua Afogada.',
  },
  conquerors_drowned_temple_heroic: {
    name: 'Heroico: O Templo Afogado',
    desc: 'Épicos exclusivos do modo heroico de Ysolei.',
  },
  conquerors_gravewyrm_sanctum: {
    name: 'Santuário do Gravewyrm',
    desc: 'Espólios raros e épicos dos chefes do Santuário e de Korzul o Gravewyrm.',
  },
  conquerors_gravewyrm_sanctum_heroic: {
    name: 'Heroico: Santuário do Gravewyrm',
    desc: 'Épicos exclusivos do modo heroico de Korzul o Gravewyrm.',
  },
  conquerors_wildheart_basin: {
    name: 'A Bacia de Wildheart',
    desc: 'Armas características do Mestre das Feras Senhor das Presas, da Flor Devoradora e de Zulgar.',
  },
  conquerors_wildheart_basin_heroic: {
    name: 'Heroico: A Bacia de Wildheart',
    desc: 'Épicos e berloques exclusivos do heroico do Mestre das Feras Senhor das Presas, da Flor Devoradora e de Zulgar, Voz da Bacia.',
  },
  conquerors_nythraxis: {
    name: 'Raide de Nythraxis',
    desc: 'Espólios épicos e lendários de Nythraxis, Flagelo de Thornpeak.',
  },
  conquerors_nythraxis_heroic: {
    name: 'Heroico: Raide de Nythraxis',
    desc: 'Armas de raide exclusivas do modo heroico de Nythraxis.',
  },
  conquerors_thunzharr: {
    name: 'Thunzharr, o Pico Desperto',
    desc: 'Espólios épicos pessoais do chefe mundial do Pico Desperto.',
  },
  conquerors_balgath: {
    name: 'Balgath, o Capataz Enterrado',
    desc: 'Espólios arrastados de volta dos túmulos de Mirefen.',
  },
  conquerors_collapsed_reliquary: {
    name: 'O Relicário Desmoronado',
    desc: 'Raros marcantes do baú com fechadura do Relicário Desmoronado.',
  },
  conquerors_drowned_litany: {
    name: 'A Ladainha Afogada',
    desc: 'Espólios raros e épicos da Ladainha Afogada.',
  },
  conquerors_set_deathlord: {
    name: 'Traje de Batalha Barrowlord',
    desc: 'A família completa de placas Deathlord.',
  },
  conquerors_set_wyrmshadow: {
    name: 'Traje Nightfang',
    desc: 'A família completa de couro Wyrmshadow.',
  },
  conquerors_set_necromancers: {
    name: 'Vestes Mournweave',
    desc: 'A família completa de tecido Necromancers.',
  },
  conquerors_set_crownforged: {
    name: 'Traje de Batalha Bonewrought',
    desc: 'A família completa de placas Crownforged.',
  },
  conquerors_set_nighttalon: {
    name: 'Traje de Couro Direfang',
    desc: 'A família completa de couro Nighttalon.',
  },
  conquerors_set_soulflame: {
    name: 'Vestes Wraithfire',
    desc: 'A família completa de tecido Soulflame.',
  },
  conquerors_set_stormcallers: {
    name: 'Vestes Galecall',
    desc: 'A família completa de tecido Stormcallers.',
  },
  professions_masterwork: {
    name: 'Galeria de Obras-primas',
    desc: 'Troféus vitalícios das primeiras obras-primas. Fica vazia até a próxima se o veterano for anterior à galeria (nenhum histórico de criação inventado).',
  },
  professions_field_notes: {
    name: 'Notas de Campo Raras',
    desc: 'Achados raros e marcantes da natureza: veios, cerne, flores ao luar e espécimes perfeitos.',
  },
  professions_specimens: {
    name: 'Espécimes Essenciais',
    desc: 'Espécimes imaculados de carcaças, materiais de campo finos do mais alto grau e a presa cobiçada do pescador: um museu de artesão em miniatura.',
  },
  horizons_mounts: {
    name: 'Montarias',
    desc: 'Montarias do estábulo, rédeas heroicas, épicos das Fendas e selas mais raras. A posse segue as rédeas reais (bolsas e banco).',
  },
  horizons_weapon_skins: {
    name: 'Visuais de Arma',
    desc: 'Visuais de arma do Arsenal, válidos em toda a conta. Vazio offline ou sem cosméticos de conta; nunca é espólio de personagem.',
  },
  horizons_titles: {
    name: 'Títulos',
    desc: 'Títulos obtidos no Livro dos Feitos. Apenas cosméticos: nunca poder, chance de espólio ou compensação por azar.',
  },
  conquerors_the_rift: {
    name: 'A Fenda',
    desc: 'Espólios marcantes da Fenda mutável, dos seus horrores errantes aos dois tesouros da caça de grau S.',
  },
  conquerors_buried_hoards: {
    name: 'Os tesouros enterrados',
    desc: 'Espólios dos tesouros aos quais os mapas do tesouro levam, quatro de cada guardião que protege um.',
  },
  conquerors_rares_of_the_realm: {
    name: 'Raros do Reino',
    desc: 'Prova de cada raro nomeado abatido por todo o reino.',
  },
  conquerors_spoils_of_the_realm: {
    name: 'Espólios do Reino',
    desc: 'Tesouros marcantes carregados pelos raros nomeados do reino.',
  },
  conquerors_warfare_gallery: {
    name: 'Galeria de Guerra',
    desc: 'Os cinco kits de batalha de Guerra da primeira temporada, agora vendidos peça por peça por ouro.',
  },
  conquerors_warfare_armory: {
    name: 'Arsenal de Guerra',
    desc: 'Joias, armas e mercadorias de Guerra compradas com honra suada.',
  },
  conquerors_vanguard_gallery: {
    name: 'Galeria da Vanguarda',
    desc: 'Os conjuntos de especialização e as armas da temporada 2 de Guerra, comprados com honra.',
  },
  professions_trophy_fish: {
    name: 'As joias do pescador',
    desc: 'Nove peixes preciosos dos cardumes, de uma captura em 500 até uma em 15.000.',
  },
  horizons_vault_of_ages: {
    name: 'Câmara das Eras',
    desc: 'Tesouros retirados de uma era passada. Estas relíquias não podem mais ser conquistadas; a câmara honra os veteranos que as guardam.',
  },
  horizons_riftbound: {
    name: 'Anéis de Fenda',
    desc: 'Os anéis de Fenda pessoais, cunhados para cada campeão do grupo que vence a primeira conquista de uma Fenda classificada. Cada personagem só pode ter o seu.',
  },
  conquerors_ignivar: {
    name: 'Crisol da Última Chama',
    desc: 'Espólios épicos de Ignivar, Arauto da Última Chama.',
  },
  conquerors_ignivar_heroic: {
    name: 'Heroico: Crisol da Última Chama',
    desc: 'Armas exclusivas do modo heroico e berloques da raide de Ignivar, Arauto da Última Chama.',
  },
  conquerors_varkhul: {
    name: 'O Crisol Interior',
    desc: 'Espólios épicos de Varkhul, Pai da Forja da Última Chama.',
  },
  conquerors_varkhul_heroic: {
    name: 'Heroico: Crisol Interior',
    desc: 'Escudos e armas exclusivos do modo heroico e berloques da raide de Varkhul, Pai da Forja da Última Chama.',
  },
  conquerors_set_bramblehide: {
    name: 'Couro de Sarça de Roots',
    desc: 'A família completa de couro Couro de Sarça de Roots.',
  },
  professions_crucible: {
    name: 'Artesanato do Crisol',
    desc: 'Onze coleções criadas em raides, cada uma com uma peça de peito, cintura e pés. Manuais e fórmulas são conhecimento, não relíquias.',
  },
  professions_forgebreaker: {
    name: 'Quebra-forja',
    desc: 'A voz da Última Fonte, libertada da forja e carregada em um martelo feito por você.',
  },
};
