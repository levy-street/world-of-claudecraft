import type { DelveAffixDef, DelveTheme } from '../../types';

const ALL_THEMES: DelveTheme[] = ['crypt', 'cave', 'mine', 'ruin', 'sewer', 'vault', 'lair'];

export const DELVE_AFFIXES: Record<string, DelveAffixDef> = {
  restless_graves: { id: 'restless_graves', name: 'Restless Graves', themes: ['crypt'] },
  bad_air: { id: 'bad_air', name: 'Bad Air', themes: ['crypt', 'mine', 'sewer'] },
  candleblind: { id: 'candleblind', name: 'Candleblind', themes: ['crypt', 'mine'] },
  old_mechanisms: { id: 'old_mechanisms', name: 'Old Mechanisms', themes: ['vault', 'sewer'] },
  flooded_paths: { id: 'flooded_paths', name: 'Flooded Paths', themes: ['sewer', 'mine'] },
  grave_tax: { id: 'grave_tax', name: 'Grave Tax', themes: ['crypt', 'vault'] },
  unstable_roof: { id: 'unstable_roof', name: 'Unstable Roof', themes: ['mine', 'crypt', 'vault'] },
  cult_remnants: {
    id: 'cult_remnants',
    name: 'Cult Remnants',
    themes: ['crypt', 'vault', 'sewer'],
  },
  chapel_candle: { id: 'chapel_candle', name: 'Chapel Candle', themes: ['crypt'], blessing: true },
  high_water: { id: 'high_water', name: 'High Water', themes: ['ruin', 'sewer'] },
  lively_choir: { id: 'lively_choir', name: 'Lively Choir', themes: ['ruin'] },
  // ruin-only: its hooks gate on grave_silt_bulwark (a litany mob), so a crypt
  // roll would displace a real collapsed_reliquary affix with an inert one.
  belligerent_dead: { id: 'belligerent_dead', name: 'Belligerent Dead', themes: ['ruin'] },
  // Descent-only stat affixes (every theme): stamped on each mob as its floor spawns.
  bolstered: {
    id: 'bolstered',
    name: 'Bolstered',
    themes: ALL_THEMES,
    stats: { targets: 'all', healthMult: 1.2 },
  },
  savage: {
    id: 'savage',
    name: 'Savage',
    themes: ALL_THEMES,
    stats: { targets: 'all', damageMult: 1.15 },
  },
  swift: {
    id: 'swift',
    name: 'Swift',
    themes: ALL_THEMES,
    stats: { targets: 'all', moveSpeedMult: 1.15 },
  },
  horde: {
    id: 'horde',
    name: 'Horde',
    themes: ALL_THEMES,
    stats: { targets: 'trash', healthMult: 1.15, damageMult: 1.1 },
  },
  tyrant: {
    id: 'tyrant',
    name: 'Tyrant',
    themes: ALL_THEMES,
    stats: { targets: 'boss', healthMult: 1.25, mechanicDamageMult: 1.15 },
  },
  relentless: {
    id: 'relentless',
    name: 'Relentless',
    themes: ALL_THEMES,
    stats: { targets: 'boss', damageMult: 1.15, moveSpeedMult: 1.1 },
  },
};
