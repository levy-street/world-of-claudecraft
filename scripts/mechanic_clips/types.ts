// The scenario contract of the mechanic clips: one record per boss mechanic,
// read by the browser capture and by the headless behaviour replay alike.

import type { DungeonDifficulty, PlayerClass } from '../../src/sim/types';
import type { ClipStage } from './stage';

/** Arena-local [x, z] in yards. */
export type Spot = readonly [x: number, z: number];

export interface CameraKey {
  /** Clip seconds. */
  at: number;
  /** Arena-local [x, height, z]. */
  pos: readonly [number, number, number];
  look: readonly [number, number, number];
}

export interface RaiderSpec {
  name: string;
  cls: PlayerClass;
  at: Spot;
  /** The harmless attack this raider repeats; omitted for melee. */
  spell?: string;
}

export interface Cue {
  /** Clip seconds. */
  at: number;
  run: (stage: ClipStage) => void;
}

export interface ClipScenario {
  /** `<source>/<boss>/<mechanic>`, the mechanic id being the boss guide's own. */
  id: string;
  difficulty: DungeonDifficulty;
  /** Clip length in seconds (3 to 10). */
  seconds: number;
  /** When the poster frame is taken, clip seconds. */
  posterAt: number;
  raiders: readonly RaiderSpec[];
  tankAt: Spot;
  bossAt: Spot;
  /** Runs once after the pull, before the clip clock starts. */
  setup?: (stage: ClipStage) => void;
  cues: readonly Cue[];
  /** Runs every tick of the clip, for steps that follow a moving danger. */
  track?: (stage: ClipStage) => void;
  camera: readonly CameraKey[];
  /** What must have happened by the end, or the staging is broken. */
  verify: (stage: ClipStage) => string | null;
}
