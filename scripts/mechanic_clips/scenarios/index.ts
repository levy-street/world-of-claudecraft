// Every filmed scene, and the raid mechanics that have none and why.

import type { BossStaging } from '../stage';
import type { ClipScenario } from '../types';
import { NYTHRAXIS_SCENARIOS, NYTHRAXIS_STAGING } from './nythraxis';

export interface BossScenes {
  staging: BossStaging;
  scenarios: readonly ClipScenario[];
}

export const BOSS_SCENES: readonly BossScenes[] = [
  { staging: NYTHRAXIS_STAGING, scenarios: NYTHRAXIS_SCENARIOS },
];

export function sceneFor(id: string): { staging: BossStaging; scenario: ClipScenario } | null {
  for (const { staging, scenarios } of BOSS_SCENES) {
    const scenario = scenarios.find((s) => s.id === id);
    if (scenario) return { staging, scenario };
  }
  return null;
}

/** Clip id to the reason a live mechanic deliberately has no clip. */
export const NO_CLIP: Readonly<Record<string, string>> = {};

/** Raid bosses whose scenes are still to be written. */
export const BOSS_BACKLOG: readonly string[] = ['ignivar', 'varkhul'];
