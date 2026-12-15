import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  DUNGEON_X_THRESHOLD,
  getActiveWorldContent,
  WORLD_MAX_X,
  WORLD_MAX_Z,
  WORLD_MIN_Z,
} from '../sim/data';
import { terrainHeight, waterLevel, waterLevelAt } from '../sim/world';
import { loadGltf } from './assets/loader';
import { registerDeferredPreload } from './assets/preload';
import { GFX } from './gfx';

// Ambient leaping fish — a RENDER-ONLY decoration, no sim/IWorld/server state.
//
// Mirrors the player-centred-pool contract that foliage's grass ring,
// motes use: a fixed pool of fish that recycle (we never grow
// the pool), each idling beneath the surface until it arcs out of the water,
// splashes, and re-enters. Fish only ever break water that is genuinely deep
// enough: we sample the SAME deterministic `terrainHeight`/`waterLevel()` the
// sim uses (the hard "terrain height = sim height" invariant), so a leap can
// never appear over dry land or a shoreline puddle.
//
// Placement RNG is a local mulberry32 seeded from the world seed — the render
// convention forbids Math.random so the ambient field is reproducible.
//
// The fish body is a small Tripo-generated GLB (see public/models/creatures/
// CLAUDE.md); a merged-primitive body is kept as a fallback for the brief
// window before the GLB preload resolves.
//
// The GLB body is a CLIENT of the renderer's live compile gate. Its material
// arrives on the deferred preload lane, so no prewarm manifest entry ever sees
// it, and the pooled bodies stay hidden between leaps: its program therefore
// linked synchronously on the first leap after the world reveal (a measured
// 23-146 ms frame). `setCompileGate` routes ONE hidden prewarm instance
// through the gate first and the pool keeps the merged-primitive body until
// the programs are linked, exactly as it does before the preload resolves.

const FISH_ASSET_URL = '/models/creatures/leaping_fish.glb';
let loadedFishGltf: THREE.Group | null = null;

if (typeof window !== 'undefined') {
  registerDeferredPreload(() =>
    loadGltf(FISH_ASSET_URL).then((gltf) => {
      loadedFishGltf = gltf.scene;
    }),
  );
}

/** The leaping fish body, null until its deferred preload lands. Shared by the
 *  schools of fish (fish_schools.ts), which instance it. */
export function loadedLeapingFish(): THREE.Group | null {
  return loadedFishGltf;
}

/** Test-only window into the preload asset (mirrors props.ts). The setter lets
 *  a test drive the post-preload body swap without a loader or a GPU. */
export const fishPreloadInternalsForTest = {
  fishAssetUrl: FISH_ASSET_URL,
  setLoadedGltfForTest(scene: THREE.Group | null): void {
    loadedFishGltf = scene;
  },
};

const SPAWN_RADIUS = 72; // fish surface within this distance of the player
const MIN_RADIUS = 9; // ...but never right on top of the camera
const WATER_MARGIN = 1.6; // require this much depth so leaps avoid the foam line
const LEAP_DURATION = 1.15; // seconds spent out of the water
const LEAP_HEIGHT = 1.8; // arc apex above the surface (yards)
const LEAP_TRAVEL = 3.2; // horizontal distance covered across a leap
const REST_MIN = 1.4; // idle seconds between a fish's leaps
const REST_MAX = 7.0;
const RETRY_REST = 0.6; // shorter wait when no water was found nearby
const PLACE_TRIES = 6; // attempts to find deep water per leap

/** The renderer's live compile gate: compile the colour + shadow programs of a
 *  HIDDEN root off-thread and resolve once they are linked. Same shape as the
 *  gate `DungeonInteriors` takes and as `renderer.compileGate`. */
export type FishCompileGate = (root: THREE.Object3D) => Promise<unknown>;

export interface FishView {
  group: THREE.Group;
  /** per-frame: advance leaps and recycle idle fish near the player */
  /** With `schools` given, fish only ever leap inside one of them: a leap is how
   *  an angler spots fishable water, so it must never happen anywhere else. */
  update(
    px: number,
    pz: number,
    dt: number,
    schools?: readonly { readonly x: number; readonly z: number }[],
  ): void;
  /** Install (or clear) the renderer's live compile gate. Install it before the
   *  first `update()`; without one the GLB body swaps in as soon as the preload
   *  has resolved (previous behaviour, and what headless hosts and tests get). */
  setCompileGate(gate: FishCompileGate | null): void;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// PURE (unit-tested): vertical offset above the surface and body pitch for a
// fish `t` seconds into a leap of length `duration` and apex `height`. The
// path is a parabola (0 at both ends, `height` at the midpoint); pitch tracks
// the trajectory's slope so the fish noses up out of the water and dives back.
export function fishLeapPose(
  t: number,
  duration: number,
  height: number,
): { y: number; pitch: number } {
  const u = Math.max(0, Math.min(1, t / duration));
  const y = height * 4 * u * (1 - u);
  // vertical velocity ∝ d(y)/du = height*4*(1-2u); compare to forward travel
  const vy = height * 4 * (1 - 2 * u);
  const pitch = Math.atan2(vy, LEAP_TRAVEL * 1.6);
  return { y, pitch };
}

// PURE (unit-tested): is (x, z) deep, in-bounds open water fit for a leap?
// `depthAt` returns waterLevelAt() - terrainHeight at that spot (negative on
// land, and always negative outside every declared lake since waterLevelAt()
// is -Infinity there, so a dry sunken feature never gets fish).
export function isLeapableWater(
  x: number,
  z: number,
  depthAt: (x: number, z: number) => number,
): boolean {
  if (Math.abs(x) > WORLD_MAX_X - 8) return false;
  if (z < WORLD_MIN_Z + 8 || z > WORLD_MAX_Z - 8) return false;
  return depthAt(x, z) >= WATER_MARGIN;
}

type Phase = 'rest' | 'leap';

interface Fish {
  body: THREE.Object3D;
  /** false while this fish still wears the merged-primitive fallback body */
  glbBody: boolean;
  phase: Phase;
  timer: number; // rest countdown / leap elapsed depending on phase
  ox: number; // leap origin (where it breaks the surface)
  oz: number;
  heading: number; // travel + facing yaw
}

// A small fish silhouette: a stretched ellipsoid body + a flat tail fin, merged
// into one geometry so every fish in the pool is one draw call's worth of mesh.
function fishGeometry(): THREE.BufferGeometry {
  const body = new THREE.SphereGeometry(0.2, 10, 7);
  body.scale(0.46, 0.62, 2.5); // long and slim, swimming down +z
  const tail = new THREE.ConeGeometry(0.3, 0.46, 5);
  tail.rotateX(-Math.PI / 2); // point the cone down -z (behind the body)
  tail.scale(1, 0.42, 1); // flatten into a fin
  tail.translate(0, 0.04, -0.58);
  return mergeGeometries([body, tail]);
}

export function buildFish(
  seed: number,
  onSplash?: (x: number, z: number, radius: number, strength: number) => void,
): FishView {
  const group = new THREE.Group();
  group.name = 'fish';
  const rng = mulberry32(seed ^ 0x515f1577);
  const count = GFX.standardMaterials ? 12 : 5;

  const bodyGeo = fishGeometry();
  const bodyMat = GFX.standardMaterials
    ? new THREE.MeshStandardMaterial({
        color: 0x7f97a6,
        roughness: 0.4,
        metalness: 0.55,
        emissive: 0x12303d,
        emissiveIntensity: 0.18,
      })
    : new THREE.MeshLambertMaterial({ color: 0x95a9b6 });

  const depthAt = (x: number, z: number): number =>
    waterLevelAt(x, z, seed) - terrainHeight(x, z, seed);

  // The ONE builder for a GLB body: the hidden prewarm instance and every live
  // fish must come out of it, so the flags three keys a program on (castShadow
  // decides whether the depth variant is needed) cannot drift between the
  // instance the gate compiles and the one that draws.
  const buildGlbBody = (source: THREE.Group): THREE.Object3D => {
    // Not Box3-normalized: assumes the fish GLB is authored at world scale
    // with its body centered at the origin.
    // A re-export at a different scale or origin will silently sink or
    // oversize the fish.
    const inst = source.clone(true);
    inst.traverse((child) => {
      if (child instanceof THREE.Mesh) child.castShadow = GFX.standardMaterials;
    });
    inst.visible = false;
    return inst;
  };

  const fish: Fish[] = [];
  for (let i = 0; i < count; i++) {
    // The pool always starts on the fallback body: whether a compile gate is
    // installed is not known until after buildFish returns, and no fish is
    // drawn before the first update(), which is where the GLB body lands.
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.visible = false;
    group.add(body);
    fish.push({
      body,
      glbBody: false,
      phase: 'rest',
      timer: REST_MIN + (rng() * (REST_MAX - REST_MIN) * (i + 1)) / count, // stagger the first wave
      ox: 0,
      oz: 0,
      heading: 0,
    });
  }

  // place a fish's next leap at deep water near the player; false = none found
  let stocked: readonly { readonly x: number; readonly z: number }[] | undefined;
  const seekWater = (f: Fish, px: number, pz: number): boolean => {
    if (stocked) {
      const near = stocked.filter((s) => Math.hypot(s.x - px, s.z - pz) < SPAWN_RADIUS);
      if (near.length === 0) return false;
      const s = near[Math.floor(rng() * near.length)];
      f.heading = rng() * Math.PI * 2;
      f.ox = s.x + (rng() - 0.5) * 2.4 - Math.sin(f.heading) * 1.2;
      f.oz = s.z + (rng() - 0.5) * 2.4 - Math.cos(f.heading) * 1.2;
      return isLeapableWater(f.ox, f.oz, depthAt);
    }
    for (let t = 0; t < PLACE_TRIES; t++) {
      const ang = rng() * Math.PI * 2;
      const r = MIN_RADIUS + rng() * (SPAWN_RADIUS - MIN_RADIUS);
      const x = px + Math.cos(ang) * r;
      const z = pz + Math.sin(ang) * r;
      if (!isLeapableWater(x, z, depthAt)) continue;
      f.ox = x;
      f.oz = z;
      f.heading = rng() * Math.PI * 2;
      return true;
    }
    return false;
  };

  // 'waiting' until the preload resolves, then 'linking' while the gate holds
  // the hidden prewarm instance, then 'ready' (swap the pool over) or 'failed'
  // (a rejected gate leaves the whole pool on the fallback body).
  let glbState: 'waiting' | 'linking' | 'ready' | 'failed' = 'waiting';
  let compileGate: FishCompileGate | null = null;
  let prewarm: THREE.Object3D | null = null;

  const beginGlbSwap = (source: THREE.Group): void => {
    if (!compileGate) {
      glbState = 'ready';
      return;
    }
    glbState = 'linking';
    const instance = buildGlbBody(source);
    prewarm = instance;
    group.add(instance);
    try {
      void compileGate(instance).then(
        () => {
          // Flag only. Swapping a body here would flip nodes between frames,
          // and numPointLights is part of three's program cache key: a
          // hide/show off a promise can move the counted light set and link a
          // second program.
          glbState = 'ready';
        },
        () => {
          glbState = 'failed';
        },
      );
    } catch {
      glbState = 'failed';
    }
  };

  const swapInGlbBody = (f: Fish, source: THREE.Group): void => {
    const body = buildGlbBody(source);
    group.remove(f.body);
    group.add(body);
    f.body = body;
    f.glbBody = true;
  };

  return {
    group,
    setCompileGate(gate: FishCompileGate | null): void {
      compileGate = gate;
    },
    update(px, pz, dt, schools): void {
      stocked = schools;
      const gltf = loadedFishGltf;
      if (gltf && glbState === 'waiting') beginGlbSwap(gltf);
      if (prewarm && glbState !== 'linking') {
        prewarm.removeFromParent();
        prewarm = null;
      }

      // no fish indoors — dungeon instances live far past the strip
      if (px > DUNGEON_X_THRESHOLD) {
        if (group.visible) group.visible = false;
        return;
      }
      group.visible = true;

      for (const f of fish) {
        if (f.phase === 'rest') {
          // Under water and invisible: the only safe moment to change a body.
          // Mid-leap the fish is on screen, and swapping there would pop.
          if (gltf && glbState === 'ready' && !f.glbBody) swapInGlbBody(f, gltf);
          f.timer -= dt;
          if (f.timer <= 0) {
            if (seekWater(f, px, pz)) {
              f.phase = 'leap';
              f.timer = 0;
              onSplash?.(f.ox, f.oz, 0.42, 0.55);
            } else {
              f.timer = RETRY_REST; // no water nearby — try again shortly
            }
          }
        } else {
          f.timer += dt;
          const { y, pitch } = fishLeapPose(f.timer, LEAP_DURATION, LEAP_HEIGHT);
          const travel = (f.timer / LEAP_DURATION) * LEAP_TRAVEL;
          const x = f.ox + Math.sin(f.heading) * travel;
          const z = f.oz + Math.cos(f.heading) * travel;
          f.body.position.set(x, waterLevel() + y, z);
          f.body.rotation.set(0, 0, 0);
          f.body.rotateY(f.heading);
          f.body.rotateX(-pitch);
          // a slight roll + the arc make the silver flank catch the light
          f.body.rotateZ(Math.sin(f.timer * 9) * 0.25);
          f.body.visible = true;
          if (f.timer >= LEAP_DURATION) {
            f.phase = 'rest';
            f.timer = REST_MIN + rng() * (REST_MAX - REST_MIN);
            f.body.visible = false;
            onSplash?.(x, z, 0.58, 0.9);
          }
        }
      }
    },
  };
}
