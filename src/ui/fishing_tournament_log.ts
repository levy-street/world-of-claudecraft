// The chat lines of the Master Baiter Invitational (the sim's text-free
// `fishingTournament` events, src/sim/fishing_tournament/): a landed fish reads
// like a loot line in its species' quality colour; a heat start or end reads as
// a system notice. Pure apart from t(): the HUD only logs what this returns.

import { TOURNAMENT_SPECIES, type TournamentSpeciesId } from '../sim/content/fishing_tournament';
import type { SimEvent } from '../sim/types';
import { HUD_LOG } from './hud_tones';
import { formatNumber, t } from './i18n';
import type { TranslationKey } from './i18n.catalog';
import { QUALITY_COLOR } from './icons';

const SPECIES_KEYS: Readonly<Record<TournamentSpeciesId, TranslationKey>> = {
  spritefin_darter: 'hudChrome.fishingTournament.species.spritefin_darter',
  ribbonback_bream: 'hudChrome.fishingTournament.species.ribbonback_bream',
  crowned_kingjaw: 'hudChrome.fishingTournament.species.crowned_kingjaw',
};

type TournamentEvent = Extract<SimEvent, { type: 'fishingTournament' }>;

/** Hundredths of a pound as a localized "1.25". */
export function formatTournamentPounds(cg: number): string {
  return formatNumber(cg / 100, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** A tournament species' localized name; the English record name for an id
 *  this build does not know. */
export function tournamentSpeciesName(id: string): string {
  const species = TOURNAMENT_SPECIES.find((s) => s.id === id);
  if (!species) return id;
  return t(SPECIES_KEYS[species.id]);
}

export interface TournamentLogLine {
  text: string;
  color: string;
  /** Plays the reel cue (a landed fish). */
  reel: boolean;
}

export function fishingTournamentLogLine(ev: TournamentEvent): TournamentLogLine {
  switch (ev.kind) {
    case 'catch': {
      const species = TOURNAMENT_SPECIES.find((s) => s.id === ev.speciesId);
      return {
        text: t('hudChrome.fishingTournament.catchLine', {
          name: tournamentSpeciesName(ev.speciesId),
          weight: formatTournamentPounds(ev.weightCg),
          total: formatTournamentPounds(ev.totalCg),
        }),
        color: QUALITY_COLOR[species?.quality ?? 'common'] ?? HUD_LOG.GOOD,
        reel: true,
      };
    }
    case 'heatStart':
      return {
        text: t('hudChrome.fishingTournament.heatStart', { heat: ev.heatIndex + 1 }),
        color: HUD_LOG.NOTICE,
        reel: false,
      };
    case 'heatEnd':
      return {
        text:
          ev.totalCg !== undefined && ev.place !== undefined
            ? t('hudChrome.fishingTournament.heatEndScored', {
                heat: ev.heatIndex + 1,
                total: formatTournamentPounds(ev.totalCg),
                place: formatNumber(ev.place),
              })
            : t('hudChrome.fishingTournament.heatEnd', { heat: ev.heatIndex + 1 }),
        color: HUD_LOG.NOTICE,
        reel: false,
      };
    case 'heatOver':
      return {
        text: t('hudChrome.fishingTournament.heatOver'),
        color: HUD_LOG.PLAIN,
        reel: false,
      };
  }
}
