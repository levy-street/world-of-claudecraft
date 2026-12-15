// The chat lines, self-notes and cues of the fishing events (Professions 2.0
// plus the Master Baiter Invitational), out of the HUD's event switch. The sim's
// fishing events are personal and text-free; this module decides what each one
// prints and plays, and the HUD hands it a sink. Identical on every graphics
// tier: catch, bite and miss feedback is player-actionable, never profile-gated.
//
// The one-line, one-cue rule (#2430) holds per event: a landed catch prints only
// its catch line and plays only the reel cue (the grant hub's own loot event is
// silent for it, see sim/professions/fishing.ts completeFishing), and a correctly
// timed empty hook earns the reel cue with a self-note, never a second line.

import type { SimEvent } from '../sim/types';
import { fishingTournamentLogLine } from './fishing_tournament_log';
import { grantItemToken } from './grant_line_view';
import { PROF_LOG_MISS } from './hud/professions/profession_log_tones';
import { HUD_LOG } from './hud_tones';
import { t } from './i18n';
import { QUALITY_COLOR } from './icons';

export type FishingEvent = Extract<
  SimEvent,
  {
    type:
      | 'fishingResult'
      | 'fishingTournament'
      | 'fishingBite'
      | 'fishingGotAway'
      | 'fishingEarlyReel'
      | 'fishingEmptyHook';
  }
>;

export interface FishingFeedbackSink {
  log(text: string, color: string): void;
  selfNote(text: string): void;
  /** The splash-and-crank of a landed reel. */
  reelCue(): void;
  /** The bite cue: ALWAYS audible (the reel window is running). */
  biteCue(): void;
}

export function presentFishingEvent(ev: FishingEvent, sink: FishingFeedbackSink): void {
  switch (ev.type) {
    case 'fishingResult':
      // The ONLY line for the catch grant, in the caught item's quality colour.
      sink.log(
        t('hudChrome.gathering.catchLine', { name: grantItemToken(ev.itemId) }),
        QUALITY_COLOR[ev.quality],
      );
      if (ev.effectDepleted) sink.selfNote(t('hudChrome.professions.toolEffectDepleted'));
      sink.reelCue();
      return;
    case 'fishingTournament': {
      const line = fishingTournamentLogLine(ev);
      sink.log(line.text, line.color);
      if (line.reel) sink.reelCue();
      return;
    }
    case 'fishingBite':
      // The hidden seeded bite fired: the cue plus a line, so the moment is
      // never sound-only (accessibility). The bobber's bite state is the
      // renderer's own handleEvent arm.
      sink.log(t('hudChrome.gathering.biteLine'), HUD_LOG.CUE);
      sink.biteCue();
      return;
    case 'fishingGotAway':
      // The reel window closed unanswered: a line only, NO cue (a cue on every
      // missed bite would spam an AFK-adjacent moment).
      sink.log(t('hudChrome.gathering.gotAwayLine'), PROF_LOG_MISS);
      return;
    case 'fishingEarlyReel':
      // Reeled before the bite: the line teaches the mechanic; grey, NO cue.
      sink.log(t('hudChrome.gathering.earlyReelLine'), PROF_LOG_MISS);
      return;
    case 'fishingEmptyHook':
      // A correctly timed reel with nothing on it: the reel cue confirms the
      // timing, the self-note beside the sim's own grey line says "empty".
      sink.selfNote(t('hudChrome.gathering.emptyHookNote'));
      sink.reelCue();
      return;
  }
}
