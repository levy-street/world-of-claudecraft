// Build Hollis Reedwater's rod in Blender (angler_props.py) into
// public/models/props/angler_rod.glb (his hat is code-built: build_angler_props_glb.mjs).
//   node scripts/fishing_tournament/blender/export_angler_props.mjs [--blender=<path>]
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const OUT = path.join(ROOT, 'public/models/props');
const blenderArg = process.argv.find((arg) => arg.startsWith('--blender='));
const BLENDER = blenderArg
  ? blenderArg.slice('--blender='.length)
  : (process.env.BLENDER ?? 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe');

mkdirSync(OUT, { recursive: true });
const result = spawnSync(
  BLENDER,
  [
    '--background',
    '--factory-startup',
    '--python',
    path.join(HERE, 'angler_props.py'),
    '--',
    '--out',
    OUT,
  ],
  { cwd: ROOT, stdio: 'inherit' },
);
if (result.status !== 0) throw new Error(`blender failed (${result.status})`);
