// Plays the scenes without graphics and compares them with what was filmed.

import { BUILTIN_WORLD } from '../../src/sim/data';
import { Sim } from '../../src/sim/sim';
import {
  MECHANIC_CLIPS,
  type MechanicClipRow,
} from '../../src/ui/boss_journal/mechanic_clip_manifest';
import { looksFingerprint } from './looks';
import { BOSS_SCENES, sceneFor } from './scenarios/index';
import { ClipStage } from './stage';
import type { ClipScenario } from './types';

/** The real map with nobody on it, so nothing wanders into a scene. */
export function replayWorld(): Sim {
  return new Sim({
    seed: 6113,
    playerClass: 'warrior',
    autoEquip: true,
    devCommands: true,
    world: { ...BUILTIN_WORLD, camps: [], npcs: {}, groundObjects: [] },
  });
}

/** The scene from its first frame to its last. */
export function replay(scenario: ClipScenario): ClipStage {
  const staging = sceneFor(scenario.id)?.staging;
  if (!staging) throw new Error(`no staging for ${scenario.id}`);
  const stage = new ClipStage(replayWorld(), scenario, staging);
  stage.prepare();
  stage.advance(scenario.seconds * 20);
  return stage;
}

/** Why a filmed clip no longer shows the game; empty while it does. */
export function outdatedReasons(
  row: MechanicClipRow,
  now: { behaviour: string; looks: string },
): string[] {
  const reasons = [];
  if (row.behaviour !== now.behaviour) reasons.push('the mechanic plays differently');
  if (row.looks !== now.looks) reasons.push('its models, effects or camera changed');
  return reasons;
}

export interface ClipReport {
  id: string;
  row: MechanicClipRow | null;
  /** Why it needs filming; empty when it is current. */
  reasons: string[];
}

export function reportClips(): ClipReport[] {
  return BOSS_SCENES.flatMap((boss) =>
    boss.scenarios.map((scenario) => {
      const { id } = scenario;
      const row = MECHANIC_CLIPS[id] ?? null;
      if (!row) return { id, row, reasons: ['never filmed'] };
      const now = { behaviour: replay(scenario).fingerprint(), looks: looksFingerprint(scenario) };
      return { id, row, reasons: outdatedReasons(row, now) };
    }),
  );
}
