// Every filmed scene, and the raid mechanics that have none and why.

import type { BossStaging } from '../stage';
import type { ClipScenario } from '../types';
import { IGNIVAR_SCENARIOS, IGNIVAR_STAGING } from './ignivar';
import { NYTHRAXIS_SCENARIOS, NYTHRAXIS_STAGING } from './nythraxis';
import { VARKHUL_SCENARIOS, VARKHUL_STAGING } from './varkhul';

export interface BossScenes {
  staging: BossStaging;
  scenarios: readonly ClipScenario[];
}

export const BOSS_SCENES: readonly BossScenes[] = [
  { staging: NYTHRAXIS_STAGING, scenarios: NYTHRAXIS_SCENARIOS },
  { staging: IGNIVAR_STAGING, scenarios: IGNIVAR_SCENARIOS },
  { staging: VARKHUL_STAGING, scenarios: VARKHUL_SCENARIOS },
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
