// The world PvP ground painter (src/render/skill_event_ground.ts and
// skill_event_bankshot_visuals.ts): the arena ring's twin is handed to the
// gate at construction, an instanced mesh draws only while it has instances
// (none is ever frustum culled, so a zero-count one would draw every frame),
// and dispose, which the renderer's teardown calls, releases everything.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HillRingVisuals } from '../src/render/hill_ring';
import { PvpGroundVisuals } from '../src/render/skill_event_ground';
import type {
  SkillEventInfo,
  SkillEventMark,
  SkillEventMarkBook,
} from '../src/world_api/world_pvp';
import { stripComments } from './helpers/strip_comments';

const event = (over: Partial<SkillEventInfo> = {}): SkillEventInfo => ({
  kind: 'footprints',
  phase: 'running',
  zoneId: 'z',
  x: 10,
  z: 20,
  radius: 25,
  fieldRadius: 18.4,
  minutesLeft: 5,
  joined: true,
  canJoin: false,
  participants: 2,
  yourKills: 0,
  score: null,
  hearts: 4,
  maxHearts: 4,
  kit: null,
  stones: null,
  hand: null,
  ...over,
});

const mark = (seq: number, kind: SkillEventMark['kind']): SkillEventMark => ({
  seq,
  x: 10 + seq,
  z: 20,
  heading: 0,
  kind,
  at: 0,
});

const emptyBook: SkillEventMarkBook = { now: 0, marks: [], bolts: [], boltSpeed: 30 };

function rig() {
  const scene = new THREE.Scene();
  const submitted: THREE.Object3D[] = [];
  const gate = (target: THREE.Object3D) => {
    submitted.push(target);
    return Promise.resolve();
  };
  const ground = () => 0;
  const visuals = new PvpGroundVisuals(
    scene,
    gate,
    ground,
    new HillRingVisuals(scene, gate, ground),
  );
  const camera = new THREE.PerspectiveCamera();
  const drive = (info: SkillEventInfo | null, book: SkillEventMarkBook = emptyBook) =>
    visuals.drive(
      { hillInfo: null, skillEventInfo: info, skillEventMarks: () => book },
      0.05,
      camera,
    );
  return { scene, submitted, visuals, drive };
}

function instanced(scene: THREE.Scene): Map<string, THREE.InstancedMesh> {
  const out = new Map<string, THREE.InstancedMesh>();
  scene.traverse((obj) => {
    if ((obj as THREE.InstancedMesh).isInstancedMesh) out.set(obj.name, obj as THREE.InstancedMesh);
  });
  return out;
}

const drawing = (scene: THREE.Scene): string[] =>
  [...instanced(scene).values()]
    .filter((mesh) => mesh.visible)
    .map((mesh) => mesh.name)
    .sort();

beforeEach(() => {
  // The breath puff paints a canvas; node has none, and no pixel is read here.
  vi.stubGlobal('document', {
    createElement: () => ({ width: 0, height: 0, getContext: () => null }),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('PvP ground visuals', () => {
  it('hands the arena twin to the gate at construction, before any event', () => {
    const { submitted } = rig();
    expect(submitted.map((target) => target.name)).toContain('hill-ring-twin');
    expect(submitted.filter((target) => target.name === 'hill-ring-twin')).toHaveLength(1);
  });

  it('draws no instanced mesh while it has no instance', () => {
    const { scene, drive } = rig();
    expect(instanced(scene).size).toBe(7);
    expect(drawing(scene)).toEqual([]);
    drive(event());
    expect(drawing(scene)).toEqual([]);
    drive(event(), {
      ...emptyBook,
      marks: [mark(1, 'step'), mark(2, 'breath')],
      bolts: [{ id: 1, x: 10, z: 20, dx: 1, dz: 0, harmful: false, at: 0 }],
    });
    expect(drawing(scene)).toEqual([
      'skill-event-bankshot-bolts',
      'skill-event-marks-breath',
      'skill-event-marks-step-0',
    ]);
    drive(event({ kind: 'bankshot', stones: [{ x: 12, z: 22, r: 1.5 }] }));
    expect(drawing(scene)).toEqual(['skill-event-bankshot-stones']);
    drive(null);
    expect(drawing(scene)).toEqual([]);
  });

  it('dispose detaches and releases every ring, mark and stone', () => {
    const { scene, submitted, visuals, drive } = rig();
    drive(event({ kind: 'bankshot', stones: [{ x: 12, z: 22, r: 1.5 }] }));
    const materials = new Set<THREE.Material>();
    const collect = (root: THREE.Object3D) =>
      root.traverse((obj) => {
        const material = (obj as THREE.Mesh).material;
        if (material) materials.add(material as THREE.Material);
      });
    collect(scene);
    for (const target of submitted) collect(target);
    // Arena ring and twin (2 + 2), four print steps, the breath, stone, bolt.
    expect(materials.size).toBe(11);
    const disposed = new Set<THREE.Material>();
    for (const material of materials) {
      material.addEventListener('dispose', () => disposed.add(material));
    }
    visuals.dispose();
    visuals.dispose();
    expect(disposed.size).toBe(materials.size);
    expect(scene.children).toEqual([]);
  });

  it('the renderer teardown and dispose both release it', () => {
    const source = stripComments(
      readFileSync(new URL('../src/render/renderer.ts', import.meta.url), 'utf8'),
    );
    expect(source.match(/this\.pvpGroundVisuals\?\.dispose\(\)/g)).toHaveLength(2);
  });
});
