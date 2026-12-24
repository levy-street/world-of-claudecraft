// The "looks" fingerprint of a clip: its camera and cast, the boss's models and
// the render files named after the boss. Code every boss shares is left out on
// purpose: it changes every release and would outdate every clip each time.
// When a shared change does move the look, refilm everything.

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { ClipScenario } from './types';

const RENDER = 'src/render';
const MODELS = 'public/models';

interface BossLooks {
  /** Start of the boss's own file names in src/render. */
  prefix: string;
  /** Under public/models. */
  models: readonly string[];
}

const LOOKS: Readonly<Record<string, BossLooks>> = {
  nythraxis: {
    prefix: 'nythraxis_',
    models: [
      'chars/enemies/skeleton_golem.glb',
      'props/nythraxis_bone_spike.glb',
      'props/nythraxis_binding_cage.glb',
    ],
  },
  ignivar: {
    prefix: 'ignivar_',
    models: ['creatures/ignivar_herald.glb', 'creatures/ignivar_ashcaller.glb'],
  },
  varkhul: {
    prefix: 'varkhul_',
    models: [
      'creatures/varkhul_forgefather.glb',
      'creatures/crucible_warden.glb',
      'creatures/cinder_artificer.glb',
    ],
  },
};

export function looksFiles(clipId: string): string[] {
  const boss = clipId.split('/')[1];
  const looks = Object.hasOwn(LOOKS, boss) ? LOOKS[boss] : undefined;
  if (!looks) throw new Error(`${clipId}: scripts/mechanic_clips/looks.ts does not know this boss`);
  const own = readdirSync(RENDER)
    .filter((name) => name.startsWith(looks.prefix) && name.endsWith('.ts'))
    .sort();
  if (!own.length) throw new Error(`${clipId}: no render file starts with ${looks.prefix}`);
  return [
    ...own.map((name) => path.posix.join(RENDER, name)),
    ...looks.models.map((name) => path.posix.join(MODELS, name)),
  ];
}

export function looksFingerprint(
  scenario: ClipScenario,
  read: (file: string) => string | Buffer = (file) => readFileSync(file),
): string {
  const { id, difficulty, seconds, posterAt, raiders, camera } = scenario;
  const hash = createHash('sha256');
  hash.update(JSON.stringify({ difficulty, seconds, posterAt, raiders, camera }));
  for (const file of looksFiles(id)) hash.update(`\0${file}\0`).update(read(file));
  return hash.digest('hex').slice(0, 8);
}
