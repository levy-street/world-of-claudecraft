// The roguelike descent's DelveRunInfo fields at a fresh run's values, for test
// fixtures that build a DelveRunInfo literal by hand (spread it, then override).
import type { DelveRunInfo } from '../../src/world_api';

export const DESCENT_RUN_DEFAULTS = {
  mode: 'descent' as const,
  floorIndex: 0,
  floorCount: 6,
  floorKinds: ['combat', 'combat', 'elite', 'shrine', 'combat', 'finale'],
  levelBonus: 0,
  scalePct: 0,
  eliteMobId: null,
  affixesPending: 0,
  candles: 1,
  party: [],
  votives: [],
  omen: null,
  resonance: [],
  offer: null,
  offersPending: 0,
  rerolls: 0,
  shrine: null,
  shrineUsed: false,
  eliteMarks: 0,
} satisfies Omit<
  DelveRunInfo,
  | 'delveId'
  | 'tierId'
  | 'slot'
  | 'origin'
  | 'moduleIndex'
  | 'moduleCount'
  | 'modules'
  | 'objective'
  | 'affixes'
  | 'completed'
  | 'exitPortalOpen'
  | 'bountiful'
  | 'rite'
>;
