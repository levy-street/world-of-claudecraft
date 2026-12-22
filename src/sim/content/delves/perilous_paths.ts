// ---------------------------------------------------------------------------
// Perilous passages (data-as-code): on the rest floor after a boss, a second way
// down stands beside the passage. It leads to the same floors, but every fight until the
// next boss is under one harsher rule. The Pact offer of the last of them is better for it
// (delves/perilous_path.ts).
//
// English names and descriptions are the source; the HUD renders them through the
// hudChrome.descentPeaks.peril.* t() keys, never these fields.
// ---------------------------------------------------------------------------

export interface PerilDef {
  id: string;
  name: string;
  description: string;
  /** Extra enemy health and damage (0.5 = 50% more). */
  healthPct?: number;
  damagePct?: number;
  /** More of the floor's enemies that are elites. */
  extraElites?: number;
  /** Every ordinary enemy brings a second one along. */
  doubled?: boolean;
}

export const PERILS: Readonly<Record<string, PerilDef>> = {
  bloodlust: {
    id: 'bloodlust',
    name: 'Bloodlust',
    description: 'Enemies deal 60% more damage.',
    damagePct: 0.6,
  },
  colossus: {
    id: 'colossus',
    name: 'Colossus',
    description: 'Enemies have 80% more health and deal 25% more damage.',
    healthPct: 0.8,
    damagePct: 0.25,
  },
  vanguard: {
    id: 'vanguard',
    name: 'Vanguard',
    description: 'Two more of the enemies are elites.',
    extraElites: 2,
  },
  swarm: {
    id: 'swarm',
    name: 'Swarm',
    description: 'Twice as many ordinary enemies.',
    doubled: true,
  },
};

/** What the Pact offer of the last perilous fight always holds. */
export const PERIL_REWARD = {
  /** S tier cards. */
  sCards: 1,
  /** Cards that are a held Pact close to evolving, when there is one. */
  pieces: 1,
} as const;
