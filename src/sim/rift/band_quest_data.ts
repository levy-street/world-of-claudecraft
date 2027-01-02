// The Maelis chain and its repeatable recovery variants. A separate quest ID per
// recovery rank keeps the objective, cost and item preview exact on every host.
import type { RiftTier } from '../types';
import { RIFT_CORE_ITEM_ID } from './riftforged_band';

export const RIFT_CORE_IDS: Readonly<Record<RiftTier, string>> = {
  C: RIFT_CORE_ITEM_ID,
  B: 'condensed_rift_core',
  A: 'resonating_rift_core',
  S: 'prismatic_rift_core',
};

export const BAND_RECOVERY_COST: Readonly<Record<RiftTier, number>> = { C: 5, B: 10, A: 15, S: 20 };

export const BAND_QUEST_IDS: Readonly<Record<RiftTier, string>> = {
  C: 'q_band_fracture',
  B: 'q_band_tempered',
  A: 'q_band_beyond',
  S: 'q_band_heart',
};

export const BAND_RECOVERY_QUEST_IDS: Readonly<Record<RiftTier, string>> = {
  C: 'q_band_recover_c',
  B: 'q_band_recover_b',
  A: 'q_band_recover_a',
  S: 'q_band_recover_s',
};

/** The crafting step that follows each race: obtain the part, then forge it. */
export const BAND_FORGE_QUEST_IDS: Readonly<Record<RiftTier, string>> = {
  C: 'q_band_forge_c',
  B: 'q_band_forge_b',
  A: 'q_band_forge_a',
  S: 'q_band_forge_s',
};

export const bandPartEvent = (tier: RiftTier): string => `rift_band_part_${tier}`;
export const bandForgedEvent = (tier: RiftTier): string => `rift_band_forged_${tier}`;

export const bandRaceEvent = (tier: RiftTier, recovery: boolean): string =>
  recovery ? `rift_recovery_win_${tier}` : `rift_race_win_${tier}`;

export interface BandProgress {
  highestBandRank?: RiftTier;
  // Runtime only, rebuilt from storage on login. Forge/disposal are the only
  // ways to gain/lose this bound ring. Used to avoid any per-snapshot scan.
  bandLost?: true;
  bandRecoveryReady?: true;
}

/** One small, bounded projection for cprof and its network decoder. */
export function bandProgressView(progress: BandProgress): BandProgress {
  const rank = progress.highestBandRank;
  if (rank !== 'C' && rank !== 'B' && rank !== 'A' && rank !== 'S') return {};
  return {
    highestBandRank: rank,
    ...(progress.bandLost === true && { bandLost: true }),
    ...(progress.bandRecoveryReady === true && { bandRecoveryReady: true }),
  };
}
