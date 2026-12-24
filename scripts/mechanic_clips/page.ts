// The in-page half of the clip capture: stages one scene in the running
// offline client, then draws it one video frame at a time. Loaded by
// scripts/mechanic_clips/capture.mjs through the dev server, so it shares the
// game's own modules.

import type { Sim } from '../../src/sim/sim';
import { DT, type SimEvent } from '../../src/sim/types';
import { BOSS_SCENES, sceneFor } from './scenarios/index';
import { ClipStage } from './stage';
import type { CameraKey, ClipScenario } from './types';

const FPS = 30;

/** World-space readouts the encounter draws: a clip carries no text or numbers. */
const LABELS = new Set([
  'varkhul-forge-heat-percent',
  'varkhul-forge-wave-status',
  'varkhul-worldfire-countdown',
]);

/** Installed by capture.mjs before any page script runs. */
interface ClipClock {
  held: boolean;
  now: number;
  /** Seeds Math.random while held. */
  random: number;
}

interface SceneNode {
  name: string;
  layers: { mask: number; disableAll(): void };
  traverse(visit: (node: SceneNode) => void): void;
}

interface GameHook {
  sim: Sim;
  hud: { handleEvents(events: SimEvent[]): void };
  renderer: {
    scene: SceneNode;
    camera: { position: { clone(): Vec } };
    editorCam: { pos: Vec; target: Vec } | null;
    showNameplates: boolean;
    webgl: { domElement: HTMLCanvasElement };
    views: Map<number, { group: { visible: boolean } }>;
    sync(
      alpha: number,
      dt: number,
      facing: null,
      lead: number,
      motion: null,
      discontinuity: boolean,
      present: boolean,
    ): void;
  };
}
interface Vec {
  set(x: number, y: number, z: number): Vec;
}

const host = window as unknown as { __game: GameHook; __clipClock: ClipClock };

let stage: ClipStage | null = null;
let scenario: ClipScenario | null = null;
let accumulator = 0;

export function scenarios(): { id: string; seconds: number; posterAt: number }[] {
  return BOSS_SCENES.flatMap((boss) =>
    boss.scenarios.map(({ id, seconds, posterAt }) => ({ id, seconds, posterAt })),
  );
}

/**
 * Stop the game's own loop and stage the scene, striking the one before it.
 * Every scene is opened twice: a rehearsal that lets its effects finish
 * loading, then the take.
 */
export function open(id: string): void {
  const found = sceneFor(id);
  if (!found) throw new Error(`no scenario ${id}`);
  if (!host.__clipClock.held) host.__clipClock.now = performance.now();
  host.__clipClock.held = true;
  stage?.strike();
  // Scenes reuse entity ids: the renderer has to see the old bodies gone first.
  draw(0, true);
  scenario = found.scenario;
  stage = new ClipStage(host.__game.sim, found.scenario, found.staging);
  stage.prepare();
  accumulator = 0;
  host.__game.renderer.showNameplates = false;
  draw(0, true);
  // Let the previous scene's effects burn out.
  for (let i = 0; i < 80; i++) idle();
}

/**
 * Redraw the opening frame while models and shaders arrive, which takes real
 * time. Returns whether everyone in the scene is drawn.
 */
export function idle(): boolean {
  host.__clipClock.now += 1000 / FPS;
  draw(1 / FPS, false);
  host.__clipClock.random = 1;
  const { views } = host.__game.renderer;
  return !!stage?.cast.every((e) => views.get(e.id)?.group.visible);
}

/** Advance one video frame; a take returns the picture as a data URL. */
export function frame(take: boolean): string {
  if (!stage) throw new Error('no scene is open');
  accumulator += 1 / FPS;
  host.__clipClock.now += 1000 / FPS;
  while (accumulator >= DT - 1e-9) {
    host.__game.hud.handleEvents(stage.step());
    accumulator -= DT;
  }
  draw(1 / FPS, false);
  if (!take) return '';
  return host.__game.renderer.webgl.domElement.toDataURL('image/jpeg', 0.97);
}

export function verdict(): { problem: string | null; behaviour: string } {
  if (!stage || !scenario) throw new Error('no scene is open');
  return { problem: scenario.verify(stage), behaviour: stage.fingerprint() };
}

function draw(dt: number, jump: boolean): void {
  // A scene that failed to build has nobody to draw.
  if (!stage?.boss || !scenario) return;
  const { renderer } = host.__game;
  const seconds = stage.seconds + accumulator;
  const { pos, look } = cameraAt(scenario.camera, seconds);
  const ground = stage.boss.spawnPos.y;
  const { x, z } = stage.origin;
  renderer.editorCam = {
    pos: renderer.camera.position.clone().set(x + pos[0], ground + pos[1], z + pos[2]),
    target: renderer.camera.position.clone().set(x + look[0], ground + look[1], z + look[2]),
  };
  // Drawn without a target: its red ring would read as a danger zone.
  const { player } = host.__game.sim;
  const { targetId } = player;
  player.targetId = null;
  const alpha = Math.min(1, accumulator / DT);
  renderer.sync(alpha, dt, null, 0, null, jump, true);
  // A label first appears inside a sync, so that picture is drawn again.
  if (hideLabels(renderer.scene)) renderer.sync(alpha, 0, null, 0, null, jump, true);
  player.targetId = targetId;
}

/** The encounter keeps setting `visible`, so labels leave every layer instead. */
function hideLabels(scene: SceneNode): boolean {
  let found = false;
  scene.traverse((node) => {
    if (!LABELS.has(node.name) || node.layers.mask === 0) return;
    node.layers.disableAll();
    found = true;
  });
  return found;
}

function cameraAt(keys: readonly CameraKey[], at: number): Pick<CameraKey, 'pos' | 'look'> {
  const next = keys.findIndex((k) => k.at > at);
  if (next === 0) return keys[0];
  if (next < 0) return keys[keys.length - 1];
  const a = keys[next - 1];
  const b = keys[next];
  const t = (at - a.at) / (b.at - a.at);
  const eased = t * t * (3 - 2 * t);
  const mix = (p: CameraKey['pos'], q: CameraKey['pos']): CameraKey['pos'] => [
    p[0] + (q[0] - p[0]) * eased,
    p[1] + (q[1] - p[1]) * eased,
    p[2] + (q[2] - p[2]) * eased,
  ];
  return { pos: mix(a.pos, b.pos), look: mix(a.look, b.look) };
}
