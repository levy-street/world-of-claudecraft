// King of the Hill: the circle on the ground (src/sim/pvp/hill.ts, read
// through IWorld.hillInfo). Two terrain-draped meshes, an interior wash and a
// rim glow, keyed by the hill's geometry so a new hill is a new mesh set and a
// holder change only retints the standing one; the colour and the pulse come
// from the pure core (hill_ring_core.ts).
//
// The circle reads as light on the ground, not a sheet over it: both meshes are
// dense grids draped vertex by vertex on the terrain (a vertex every couple of
// yards along each radius, and around the circumference), so they follow a
// slope instead of cutting through it, and their per-vertex alpha follows the
// core's radial curves: the wash is clear at the centre and thickens toward
// the edge, and the rim is a soft additive glow that feathers in and out of the
// true radius instead of a hard band.
//
// The ring is actionable (the capture zone and its holder), so it is never
// gated or hidden. Instead, the first hill a session sees also builds a small
// twin with the same builder, never added to the scene and never disposed, and
// hands it to the renderer's compile gate: the ring's two programs (both
// meshes are transparent and DoubleSide, so three draws each in a back pass
// and a front pass, keys differing by the flipSided bit) link off the draw
// path, and the twin keeps them in use, so every later ring of the session
// (the next hill comes hours later, likely past the retained-program FIFO)
// finds them linked. A player who draws the ring before the twin's gate
// settles (looking at the spot at the first announcement) still sees the live
// ring link them: that residual is accepted. A rejected twin is disposed and
// the next hill tries again; the same hill never does, since sync runs every
// frame.
//
// An hourly skill event's arena draws through the same builder. It fires every
// hour, so its owner warms the twin at construction (`warmAtConstruction`) and
// the first warning ring of the session already finds both programs linked.
// The arena's field closes, so a radius change keeps the standing group and
// both materials and swaps only the two draped geometries; only a new spot
// builds a new mesh set.

import * as THREE from 'three';
import type { HillInfo } from '../world_api/world_pvp';
import { isGpuQueueShutdown } from './background_gpu_queue';
import { floorVfxRenderOrder } from './floor_vfx_layer';
import {
  HILL_RADIAL_STEP_YARDS,
  HILL_RIM_INNER_T,
  HILL_RIM_OUTER_T,
  HILL_RIM_STEP_YARDS,
  hillFillAlpha,
  hillPulseSpeed,
  hillRadialStops,
  hillRimAlpha,
  hillRingPlan,
  hillRingSpotKey,
} from './hill_ring_core';

/** Around the circumference: about two yards apart on a 50 yd circle. */
const SEGMENTS = 160;
/** Lift over the sampled ground; the materials' polygon offset does the rest. */
const GROUND_LIFT = 0.12;
/** The twin's radius: no program key input reads the size, so a few yards do. */
const TWIN_RADIUS = 3;

/** What the ring draws from: a hill, or an hourly skill event's arena
 *  (skill_event_ground_core.ts skillEventRingInput maps one onto this). */
export type HillRingInput = Pick<
  HillInfo,
  'x' | 'z' | 'radius' | 'phase' | 'holder' | 'challenger'
>;

/** The renderer's live compile gate (`worldCompileGate`), absent where the
 *  parallel compile is not supported. */
export type HillRingCompileGate = (target: THREE.Object3D) => Promise<unknown>;

export interface HillRingOptions {
  /** Hand the twin to the gate now instead of at the first ring: the hourly
   *  skill event arena, whose first warning must never link live. */
  warmAtConstruction?: boolean;
}

/** What a twin warmed before any ring is seen is built from: no program key
 *  input reads the spot, the size or the colour. */
const CONSTRUCTION_TWIN_INPUT: HillRingInput = {
  x: 0,
  z: 0,
  radius: TWIN_RADIUS,
  phase: 'warning',
  holder: 'none',
  challenger: 'none',
};

interface RingVisual {
  group: THREE.Group;
  fill: THREE.Mesh;
  rim: THREE.Mesh;
  rimMat: THREE.MeshBasicMaterial;
  fillMat: THREE.MeshBasicMaterial;
  phase: number;
  hillPhase: HillInfo['phase'];
  holder: HillInfo['holder'];
  challenger: HillInfo['challenger'];
}

export class HillRingVisuals {
  private visual: { spot: string; radius: number; ring: RingVisual } | null = null;
  private twin: RingVisual | null = null;
  private failedTwinKey: string | null = null;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly compileGate: HillRingCompileGate | undefined,
    private readonly groundY: (x: number, z: number) => number,
    options: HillRingOptions = {},
  ) {
    if (options.warmAtConstruction && compileGate) {
      this.warmTwin(CONSTRUCTION_TWIN_INPUT, null, compileGate);
    }
  }

  /** Called each frame with IWorld.hillInfo (null while no hill stands), or an
   *  event arena's ring input. */
  sync(info: HillRingInput | null): void {
    if (!info) {
      this.clear();
      return;
    }
    const spot = hillRingSpotKey(info);
    if (!this.twin && this.compileGate && spot !== this.failedTwinKey) {
      this.warmTwin(info, spot, this.compileGate);
    }
    if (this.visual && this.visual.spot !== spot) this.clear();
    if (!this.visual) {
      const ring = this.create(info);
      this.scene.add(ring.group);
      this.visual = { spot, radius: info.radius, ring };
    } else if (this.visual.radius !== info.radius) {
      this.reshape(this.visual.ring, info);
      this.visual.radius = info.radius;
    }
    this.visual.ring.hillPhase = info.phase;
    this.visual.ring.holder = info.holder;
    this.visual.ring.challenger = info.challenger;
  }

  /** Called each frame with the elapsed frame time in seconds. */
  update(dt: number): void {
    const ring = this.visual?.ring;
    if (!ring) return;
    const contested = ring.challenger !== 'none';
    ring.phase = (ring.phase + dt * hillPulseSpeed(contested)) % (Math.PI * 2);
    const plan = hillRingPlan(ring.phase, {
      phase: ring.hillPhase,
      holder: ring.holder,
      challenger: ring.challenger,
    });
    ring.rimMat.color.setHex(plan.color);
    ring.fillMat.color.setHex(plan.color);
    ring.rimMat.opacity = plan.ringOpacity;
    ring.fillMat.opacity = plan.fillOpacity;
  }

  private clear(): void {
    if (!this.visual) return;
    const ring = this.visual.ring;
    this.scene.remove(ring.group);
    disposeRing(ring);
    this.visual = null;
  }

  /** Release the live ring and the twin (the renderer's teardown). */
  dispose(): void {
    this.clear();
    const twin = this.twin;
    this.twin = null;
    if (twin) disposeRing(twin);
  }

  /** A radius change on the standing spot: new draped geometries under the
   *  same group and the same two materials, so no program is touched. */
  private reshape(ring: RingVisual, info: HillRingInput): void {
    const { fill, rim } = this.bands(info);
    ring.fill.geometry.dispose();
    ring.rim.geometry.dispose();
    ring.fill.geometry = fill;
    ring.rim.geometry = rim;
  }

  /** `key` is the spot the twin was warmed at, null for one warmed at
   *  construction: a rejected twin retries at the next spot. */
  private warmTwin(info: HillRingInput, key: string | null, gate: HillRingCompileGate): void {
    const ring = this.create({ ...info, radius: TWIN_RADIUS });
    const twin = ring.group;
    twin.name = 'hill-ring-twin';
    twin.visible = false;
    this.twin = ring;
    gate(twin).catch((error) => {
      if (this.twin !== ring) return;
      this.twin = null;
      this.failedTwinKey = key ?? this.visual?.spot ?? null;
      disposeRing(ring);
      // A renderer shutdown rejects its queued work on purpose.
      if (isGpuQueueShutdown(error)) return;
      console.warn('Hill ring warm twin compile failed, retrying at the next hill', error);
    });
  }

  private material(color: number, opacity: number, additive: boolean): THREE.MeshBasicMaterial {
    return new THREE.MeshBasicMaterial({
      name: additive ? 'hill-ring:rim' : 'hill-ring:fill',
      color,
      transparent: true,
      opacity,
      vertexColors: true,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    });
  }

  private create(info: HillRingInput): RingVisual {
    const group = new THREE.Group();
    group.name = 'hill-ring';
    const plan = hillRingPlan(0, info);
    const fillMat = this.material(plan.color, plan.fillOpacity, false);
    const rimMat = this.material(plan.color, plan.ringOpacity, true);
    const bands = this.bands(info);
    const fill = new THREE.Mesh(bands.fill, fillMat);
    // Ground band, above the world's own marks and under every player and boss
    // floor effect (docs/design/vfx-floor-layering.md).
    fill.renderOrder = floorVfxRenderOrder('ground', 5);
    const rim = new THREE.Mesh(bands.rim, rimMat);
    rim.renderOrder = floorVfxRenderOrder('ground', 6);
    group.add(fill, rim);
    return {
      group,
      fill,
      rim,
      rimMat,
      fillMat,
      phase: 0,
      hillPhase: info.phase,
      holder: info.holder,
      challenger: info.challenger,
    };
  }

  /** The wash and the rim draped at the ring's spot and size. */
  private bands(info: HillRingInput): { fill: THREE.BufferGeometry; rim: THREE.BufferGeometry } {
    const fillStops = hillRadialStops(info.radius, 0, 1, HILL_RADIAL_STEP_YARDS);
    const rimStops = hillRadialStops(
      info.radius,
      HILL_RIM_INNER_T,
      HILL_RIM_OUTER_T,
      HILL_RIM_STEP_YARDS,
    );
    return {
      fill: this.drapedBand(info, fillStops, hillFillAlpha),
      rim: this.drapedBand(info, rimStops, hillRimAlpha),
    };
  }

  /** A terrain-draped polar grid over the radial `stops` (fractions of the
   *  radius), every vertex sampled on the ground, with a white RGBA vertex
   *  colour whose alpha is `alpha(t)` so the material colour tints it. */
  private drapedBand(
    info: Pick<HillInfo, 'x' | 'z' | 'radius'>,
    stops: readonly number[],
    alpha: (t: number) => number,
  ): THREE.BufferGeometry {
    const positions: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const ringSize = SEGMENTS + 1;
    for (const t of stops) {
      const r = t * info.radius;
      const a0 = alpha(t);
      for (let i = 0; i <= SEGMENTS; i++) {
        const a = (i / SEGMENTS) * Math.PI * 2;
        const px = info.x + Math.cos(a) * r;
        const pz = info.z + Math.sin(a) * r;
        positions.push(px, this.groundY(px, pz) + GROUND_LIFT, pz);
        colors.push(1, 1, 1, a0);
      }
    }
    for (let s = 0; s < stops.length - 1; s++) {
      const inner = s * ringSize;
      const outer = (s + 1) * ringSize;
      for (let i = 0; i < SEGMENTS; i++) {
        indices.push(inner + i, outer + i, inner + i + 1, inner + i + 1, outer + i, outer + i + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
    geo.setIndex(indices);
    return geo;
  }
}

function disposeRing(ring: RingVisual): void {
  ring.rimMat.dispose();
  ring.fillMat.dispose();
  ring.fill.geometry.dispose();
  ring.rim.geometry.dispose();
}
