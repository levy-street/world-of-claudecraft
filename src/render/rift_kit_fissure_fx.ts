// Mavrok, the Forgeheart: Forge Eruption. He slams the floor (a shock ring,
// dust and sparks at his feet), parallel magma fissures race out across the
// room and glow through a 3 s telegraph (a scorched bed, crisp rims at the
// exact hit width, a molten zigzag crack with side forks brightening from
// forge red to white hot, a soft halo, heat haze and rising embers), then
// every line erupts: a fanned curtain of magma bursts up along it and
// collapses with lava globs and embers, and the cracks cool off to a dull red
// before they fade.
//
// The bed, rims and crack (fissure-crack) and the magma curtain
// (fissure-erupt) are REQUIRED and draw on every preset; the halo, the haze
// and the embers are garnish. Every mesh is built once here (under the kit's
// compile gate); a fissure's floor pieces are written into preallocated
// buffers ONCE per line when it cracks (the floor sampled once), and the
// crack race is a drawRange, so a live frame only moves numbers.

import * as THREE from 'three';
import type { RiftKitFissureView } from '../sim/rift/rift_boss_kit/types';
import { floorVfxRenderOrder } from './floor_vfx_layer';
import { type RiftKitPalette, riftKitEffectKey, riftKitPalette } from './rift_boss_kit_fx_core';
import { type KitFx, type KitResources, kitCount, PhaseEdges } from './rift_kit_fx_kit';
import {
  RIFT_KIT_FISSURE_COOL_SEC,
  RIFT_KIT_FISSURE_STATIONS,
  type RiftKitFissureLook,
  riftKitCrackBite,
  riftKitCrackBranch,
  riftKitCrackOffset,
  riftKitFissureCoolInto,
  riftKitFissureLookInto,
  riftKitHash01,
} from './rift_kit_mechanics_fx_core';

const P: RiftKitPalette = riftKitPalette('ember');
const SLOTS = 6;
const S = RIFT_KIT_FISSURE_STATIONS;
/** Quads per station in each floor piece. */
const BED_Q = 1;
const RIM_Q = 6;
const CORE_Q = 3;
const HALO_Q = 2;
const BED_COLOR = 0x1d0802;
const CRACK_DEEP = 0xff3a0a;
const RIM_W = 0.14;
const CORE_W = 0.08;
const HALO_W = 0.62;
/** Every Nth station samples the floor; the rest interpolate. */
const GROUND_STEP = 4;

type Glow = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

/** A floor piece: one geometry of S x `quads` quads with world positions
 *  written per fissure and a static vertex colour pattern. */
class QuadStrip {
  readonly mesh: Glow;
  readonly pos: Float32Array;
  private readonly attr: THREE.BufferAttribute;
  private q = 0;

  constructor(
    root: THREE.Object3D,
    res: KitResources,
    readonly quads: number,
    material: THREE.MeshBasicMaterial,
    colors: Float32Array | null,
    name: string,
    step: number,
  ) {
    const n = S * quads;
    this.pos = new Float32Array(n * 12);
    const g = res.geo(new THREE.BufferGeometry());
    this.attr = new THREE.BufferAttribute(this.pos, 3);
    g.setAttribute('position', this.attr);
    if (colors) g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const idx = new Uint16Array(n * 6);
    for (let i = 0; i < n; i++) {
      const v = i * 4;
      idx.set([v, v + 1, v + 2, v, v + 2, v + 3], i * 6);
    }
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.name = name;
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = floorVfxRenderOrder('encounter', step);
    root.add(this.mesh);
  }

  begin(): void {
    this.q = 0;
  }

  /** One quad, corners in order (a0, a1 at the near station; b1, b0 far). */
  quad(
    ax0: number,
    ay0: number,
    az0: number,
    ax1: number,
    ay1: number,
    az1: number,
    bx1: number,
    by1: number,
    bz1: number,
    bx0: number,
    by0: number,
    bz0: number,
  ): void {
    const o = this.q * 12;
    const p = this.pos;
    p[o] = ax0;
    p[o + 1] = ay0;
    p[o + 2] = az0;
    p[o + 3] = ax1;
    p[o + 4] = ay1;
    p[o + 5] = az1;
    p[o + 6] = bx1;
    p[o + 7] = by1;
    p[o + 8] = bz1;
    p[o + 9] = bx0;
    p[o + 10] = by0;
    p[o + 11] = bz0;
    this.q++;
  }

  finish(): void {
    this.attr.needsUpdate = true;
  }

  /** Draw the first `stations` stations (the crack race). */
  reveal(stations: number): void {
    this.mesh.geometry.setDrawRange(0, Math.max(0, stations) * this.quads * 6);
  }
}

/** Fill a strip's static colours: `pattern` gives each quad of a station its
 *  four corner values (repeated for every station). */
function stripColors(quads: number, pattern: readonly number[]): Float32Array {
  const out = new Float32Array(S * quads * 12);
  for (let k = 0; k < S; k++) {
    for (let q = 0; q < quads; q++) {
      for (let c = 0; c < 4; c++) {
        const v = pattern[q * 4 + c];
        const o = ((k * quads + q) * 4 + c) * 3;
        out[o] = out[o + 1] = out[o + 2] = v;
      }
    }
  }
  return out;
}

/** The magma curtain over one line (local: x 0..1 along, y 0..1 up, z in
 *  shares of the half width): two sheets fanning out from the crack so it
 *  reads from any side, a ragged tongued top, bright at the base. */
function curtainGeometry(res: KitResources): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  for (const side of [-1, 1]) {
    const base = positions.length / 3;
    for (let k = 0; k <= S; k++) {
      const x = k / S;
      const end = Math.min(1, Math.min(k, S - k) / 3);
      const top = (0.55 + 0.45 * riftKitHash01(k * 3.3 + side * 7.1)) * (0.4 + 0.6 * end);
      positions.push(x, -0.05, side * 0.18, x, top * 0.4, side * 0.4, x, top, side * 0.72);
      colors.push(1, 1, 1, 0.7, 0.7, 0.7, 0, 0, 0);
    }
    for (let k = 0; k < S; k++) {
      for (let r = 0; r < 2; r++) {
        const a = base + k * 3 + r;
        indices.push(a, a + 3, a + 1, a + 1, a + 3, a + 4);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  return res.geo(g);
}

interface Line {
  key: number;
  seen: number;
  phase: 'crack' | 'erupt';
  cool: number;
  bed: QuadStrip;
  rim: QuadStrip;
  core: QuadStrip;
  halo: QuadStrip;
  curtain: Glow;
  curtainCore: Glow;
  shimmer: Glow;
  /** Line start, direction, length, floor height and half width. */
  ax: number;
  az: number;
  dx: number;
  dz: number;
  len: number;
  y: number;
  hw: number;
  embers: number;
}

export class RiftKitFissureFx {
  private readonly edges = new PhaseEdges();
  private readonly lines: Line[] = [];
  private readonly look: RiftKitFissureLook = {
    reveal: 0,
    bed: 0,
    rim: 0,
    core: 0,
    heat: 0,
    halo: 0,
    shimmer: 0,
    embersPerSec: 0,
    curtain: 0,
    curtainAlpha: 0,
  };
  private readonly heights = new Float32Array(S + 1);
  private readonly deep = new THREE.Color(CRACK_DEEP);
  private readonly hot = new THREE.Color(P.core);
  private frame = 0;
  private dt = 0;

  constructor(
    root: THREE.Group,
    private readonly fx: KitFx,
  ) {
    const { res } = fx;
    // Rim strip: per side an outer falloff, the crisp rim, then only a faint
    // warmth fading to nothing toward the crack (the scorched bed, not a flat
    // glowing fill, carries the band between the rims).
    const rimPattern = [
      // left falloff (outer edge 0, rim 1), left rim, left fill
      0, 1, 1, 0, 1, 0.2, 0.2, 1, 0.08, 0, 0, 0.08,
      // right fill, right rim, right falloff
      0, 0.08, 0.08, 0, 0.2, 1, 1, 0.2, 1, 0, 0, 1,
    ];
    const corePattern = [0, 1, 1, 0, 1, 0, 0, 1, 1, 1, 0.25, 0.25];
    const haloPattern = [0, 1, 1, 0, 1, 0, 0, 1];
    const rimColors = stripColors(RIM_Q, rimPattern);
    const coreColors = stripColors(CORE_Q, corePattern);
    const haloColors = stripColors(HALO_Q, haloPattern);
    const curtainGeo = curtainGeometry(res);
    const tinted = (color: number): THREE.MeshBasicMaterial => {
      const m = res.gradient(0);
      m.color.setHex(color);
      return m;
    };
    const glow = (g: THREE.BufferGeometry, color: number, name: string, step: number): Glow => {
      const m = new THREE.Mesh(g, tinted(color));
      m.name = name;
      m.visible = false;
      m.frustumCulled = false;
      m.renderOrder = floorVfxRenderOrder('encounter', step);
      root.add(m);
      return m;
    };
    for (let i = 0; i < SLOTS; i++) {
      this.lines.push({
        key: -1,
        seen: -1,
        phase: 'crack',
        cool: 0,
        bed: new QuadStrip(
          root,
          res,
          BED_Q,
          res.wash(BED_COLOR, 0),
          null,
          `rift-kit-fissure-bed-${i}`,
          9,
        ),
        rim: new QuadStrip(
          root,
          res,
          RIM_Q,
          tinted(P.primary),
          rimColors,
          `rift-kit-fissure-rim-${i}`,
          11,
        ),
        core: new QuadStrip(
          root,
          res,
          CORE_Q,
          tinted(P.core),
          coreColors,
          `rift-kit-fissure-core-${i}`,
          13,
        ),
        halo: new QuadStrip(
          root,
          res,
          HALO_Q,
          tinted(P.primary),
          haloColors,
          `rift-kit-fissure-halo-${i}`,
          12,
        ),
        curtain: glow(curtainGeo, P.primary, `rift-kit-fissure-curtain-${i}`, 20),
        curtainCore: glow(curtainGeo, P.core, `rift-kit-fissure-curtain-core-${i}`, 21),
        shimmer: glow(curtainGeo, P.accent, `rift-kit-fissure-shimmer-${i}`, 18),
        ax: 0,
        az: 0,
        dx: 1,
        dz: 0,
        len: 0,
        y: 0,
        hw: 1,
        embers: 0,
      });
    }
  }

  begin(): void {
    this.edges.begin();
    this.frame++;
  }

  reset(): void {
    for (const l of this.lines) {
      l.bed.mesh.visible = l.rim.mesh.visible = l.core.mesh.visible = false;
      l.halo.mesh.visible = l.curtain.visible = l.curtainCore.visible = false;
      l.shimmer.visible = false;
    }
  }

  clear(): void {
    this.edges.clear();
    for (const l of this.lines) {
      l.key = -1;
      l.cool = 0;
    }
  }

  fissure(e: RiftKitFissureView, instanceId: number): void {
    const fx = this.fx;
    const key = riftKitEffectKey(instanceId, e.id);
    const entered = this.edges.enter(key, e.phase);
    const look = riftKitFissureLookInto(this.look, e.phase, e.remaining, e.total, fx.time, fx.calm);
    if (entered && e.phase === 'crack') this.slam(e);
    for (let i = 0; i < e.lines.length; i++) {
      const lineKey = key * 8 + i;
      const line = this.slotFor(lineKey);
      if (!line) continue;
      if (line.key !== lineKey) {
        const seg = e.lines[i];
        this.build(line, lineKey, seg.ax, seg.az, seg.bx, seg.bz, e.halfWidth);
      }
      line.seen = this.frame;
      line.phase = e.phase;
      line.cool = RIFT_KIT_FISSURE_COOL_SEC;
      this.draw(line, look);
      if (entered && e.phase === 'erupt') this.erupt(line);
    }
    if (entered && e.phase === 'erupt') fx.shake(0.45);
  }

  /** Lines whose fissure ended this frame cool off, then fade. */
  end(dt: number): void {
    this.edges.end();
    this.dt = dt;
    for (const l of this.lines) {
      if (l.key < 0 || l.seen === this.frame) continue;
      l.cool -= dt;
      if (l.cool <= 0 || l.phase !== 'erupt') {
        l.key = -1;
        continue;
      }
      this.draw(l, riftKitFissureCoolInto(this.look, l.cool));
    }
  }

  private slotFor(key: number): Line | null {
    let free: Line | null = null;
    for (const l of this.lines) {
      if (l.key === key) return l;
      if (!free && (l.key < 0 || (l.seen !== this.frame && l.seen !== this.frame - 1))) free = l;
    }
    return free;
  }

  /** Writes a line's floor pieces once (floor sampled every few stations). */
  private build(
    l: Line,
    key: number,
    ax: number,
    az: number,
    bx: number,
    bz: number,
    hw: number,
  ): void {
    const gy = this.fx.groundY;
    l.key = key;
    l.embers = 0;
    const len = Math.max(0.01, Math.hypot(bx - ax, bz - az));
    const dx = (bx - ax) / len;
    const dz = (bz - az) / len;
    l.ax = ax;
    l.az = az;
    l.dx = dx;
    l.dz = dz;
    l.len = len;
    l.hw = hw;
    const h = this.heights;
    for (let k = 0; k <= S; k += GROUND_STEP) {
      const t = (k / S) * len;
      h[k] = gy(ax + dx * t, az + dz * t);
    }
    if (S % GROUND_STEP !== 0) h[S] = gy(bx, bz);
    for (let k = 0; k <= S; k++) {
      if (k % GROUND_STEP === 0 || k === S) continue;
      const k0 = k - (k % GROUND_STEP);
      const k1 = Math.min(S, k0 + GROUND_STEP);
      h[k] = h[k0] + (h[k1] - h[k0]) * ((k - k0) / (k1 - k0));
    }
    l.y = h[S >> 1];
    const seed = (key % 997) * 0.731;
    // Across-the-line unit (left of travel).
    const nx = -dz;
    const nz = dx;
    const at = (k: number, lat: number, lift: number, out: number): number => {
      const t = (k / S) * len;
      if (out === 0) return ax + dx * t + nx * lat;
      if (out === 1) return h[k] + lift;
      return az + dz * t + nz * lat;
    };
    const strips = [l.bed, l.rim, l.core, l.halo];
    for (const s of strips) s.begin();
    for (let k = 0; k < S; k++) {
      const k1 = k + 1;
      const o0 = riftKitCrackOffset(seed, k) * hw;
      const o1 = riftKitCrackOffset(seed, k1) * hw;
      // Bed: the scorched band, its burnt edge biting in a little.
      const bl0 = -hw * (1 - riftKitCrackBite(seed, k, -1));
      const br0 = hw * (1 - riftKitCrackBite(seed, k, 1));
      const bl1 = -hw * (1 - riftKitCrackBite(seed, k1, -1));
      const br1 = hw * (1 - riftKitCrackBite(seed, k1, 1));
      this.quadAt(l.bed, k, bl0, br0, bl1, br1, 0.05, at);
      // Rim: left falloff, rim, fill; right fill, rim, falloff (exact width).
      const y = 0.08;
      this.quadAt(l.rim, k, -hw - RIM_W, -hw, -hw - RIM_W, -hw, y, at);
      this.quadAt(l.rim, k, -hw, -hw + RIM_W, -hw, -hw + RIM_W, y, at);
      this.quadAt(l.rim, k, -hw + RIM_W, o0, -hw + RIM_W, o1, y, at);
      this.quadAt(l.rim, k, o0, hw - RIM_W, o1, hw - RIM_W, y, at);
      this.quadAt(l.rim, k, hw - RIM_W, hw, hw - RIM_W, hw, y, at);
      this.quadAt(l.rim, k, hw, hw + RIM_W, hw, hw + RIM_W, y, at);
      // Core: the molten zigzag (two soft halves) and a fork off it.
      const w = CORE_W * (0.8 + 0.4 * riftKitHash01(k * 1.3 + seed));
      this.quadAt(l.core, k, o0 - w, o0, o1 - w, o1, 0.11, at);
      this.quadAt(l.core, k, o0, o0 + w, o1, o1 + w, 0.11, at);
      const br = riftKitCrackBranch(seed, k);
      if (br !== 0) {
        const tipK = Math.min(S, k + 2);
        const tip = br * hw;
        l.core.quad(
          at(k, o0 - 0.05, 0.11, 0),
          at(k, o0 - 0.05, 0.11, 1),
          at(k, o0 - 0.05, 0.11, 2),
          at(k, o0 + 0.05, 0.11, 0),
          at(k, o0 + 0.05, 0.11, 1),
          at(k, o0 + 0.05, 0.11, 2),
          at(tipK, tip + 0.01, 0.11, 0),
          at(tipK, tip + 0.01, 0.11, 1),
          at(tipK, tip + 0.01, 0.11, 2),
          at(tipK, tip - 0.01, 0.11, 0),
          at(tipK, tip - 0.01, 0.11, 1),
          at(tipK, tip - 0.01, 0.11, 2),
        );
      } else {
        const x = at(k, o0, 0.11, 0);
        const yy = at(k, o0, 0.11, 1);
        const z = at(k, o0, 0.11, 2);
        l.core.quad(x, yy, z, x, yy, z, x, yy, z, x, yy, z);
      }
      // Halo: a wide soft glow riding the crack.
      this.quadAt(l.halo, k, o0 - HALO_W, o0, o1 - HALO_W, o1, 0.09, at);
      this.quadAt(l.halo, k, o0, o0 + HALO_W, o1, o1 + HALO_W, 0.09, at);
    }
    for (const s of strips) s.finish();
    // The curtain and haze stand on the line in local space.
    const angle = Math.atan2(-dz, dx);
    for (const m of [l.curtain, l.curtainCore, l.shimmer]) {
      m.position.set(ax, l.y, az);
      m.rotation.set(0, angle, 0);
    }
  }

  /** A quad from lateral (z0, z1) at station k to (w0, w1) at k + 1. */
  private quadAt(
    s: QuadStrip,
    k: number,
    z0: number,
    z1: number,
    w0: number,
    w1: number,
    lift: number,
    at: (k: number, lat: number, lift: number, out: number) => number,
  ): void {
    const k1 = k + 1;
    s.quad(
      at(k, z0, lift, 0),
      at(k, z0, lift, 1),
      at(k, z0, lift, 2),
      at(k, z1, lift, 0),
      at(k, z1, lift, 1),
      at(k, z1, lift, 2),
      at(k1, w1, lift, 0),
      at(k1, w1, lift, 1),
      at(k1, w1, lift, 2),
      at(k1, w0, lift, 0),
      at(k1, w0, lift, 1),
      at(k1, w0, lift, 2),
    );
  }

  private draw(l: Line, look: RiftKitFissureLook): void {
    const fx = this.fx;
    const stations = Math.ceil(look.reveal * S);
    for (const s of [l.bed, l.rim, l.core, l.halo]) s.reveal(stations);
    l.bed.mesh.visible = look.bed > 0.005;
    l.bed.mesh.material.opacity = look.bed;
    l.rim.mesh.visible = look.rim > 0.005;
    l.rim.mesh.material.opacity = look.rim;
    l.rim.mesh.material.color.setHex(P.primary).lerp(this.hot, look.heat * 0.35);
    l.core.mesh.visible = look.core > 0.005;
    l.core.mesh.material.opacity = look.core;
    l.core.mesh.material.color.copy(this.deep).lerp(this.hot, look.heat);
    l.halo.mesh.visible = !fx.low && look.halo > 0.005;
    l.halo.mesh.material.opacity = look.halo;
    const sx = l.len;
    if (look.curtain > 0.02) {
      l.curtain.visible = l.curtainCore.visible = true;
      l.curtain.scale.set(sx, look.curtain, l.hw);
      l.curtain.material.opacity = 0.95 * look.curtainAlpha;
      l.curtainCore.scale.set(sx, look.curtain * 0.6, l.hw * 0.55);
      l.curtainCore.material.opacity = 0.85 * look.curtainAlpha;
    }
    if (!fx.low && look.shimmer > 0.005) {
      l.shimmer.visible = true;
      const waver = fx.calm ? 1 : 0.85 + 0.15 * Math.sin(fx.time * 3.1 + l.ax);
      l.shimmer.scale.set(sx, 1.5 * waver, l.hw * 0.8);
      l.shimmer.material.opacity = look.shimmer;
    }
    // Embers: rising from the crack (cracking) or thrown off the curtain.
    if (fx.low || look.embersPerSec <= 0 || look.reveal < 1) return;
    l.embers += look.embersPerSec * this.dt * fx.particleScale * (l.len / 14);
    const n = Math.min(6, Math.floor(l.embers));
    if (n <= 0) return;
    l.embers -= n;
    const erupting = look.curtain > 0;
    for (let i = 0; i < n; i++) {
      const t = riftKitHash01(fx.time * 13.7 + i * 3.1 + l.ax) * l.len;
      fx.sparks.emit(
        l.ax + l.dx * t,
        l.y + 0.2,
        l.az + l.dz * t,
        1,
        erupting ? 3 : 0.4,
        erupting ? 9 : 2.6,
        riftKitHash01(t * 5.1) > 0.5 ? P.accent : P.primary,
        erupting ? 1 : 1.4,
        erupting ? 0.12 : 0.07,
        erupting ? 9 : -1.5,
        0.5,
      );
    }
  }

  /** The slam that opens the fissures: shock ring, dust and sparks at him. */
  private slam(e: RiftKitFissureView): void {
    const fx = this.fx;
    const boss = fx.anchors.get(e.bossId);
    if (boss) {
      fx.rings.spawn(boss.x, boss.y + 0.12, boss.z, 0.6, 7, 0.6, P.primary, 1);
      fx.rings.spawn(boss.x, boss.y + 0.1, boss.z, 0.4, 4, 0.45, P.core, 0.8);
      fx.flashes.spawn(boss.x, boss.y + 0.4, boss.z, 0.4, 2.6, 0.35, P.core, 0.8);
      fx.dust.emit(
        boss.x,
        boss.y + 0.2,
        boss.z,
        kitCount(fx, 18),
        5,
        2,
        0x4a3a2c,
        1.1,
        0.5,
        2,
        1.2,
      );
      fx.sparks.emit(boss.x, boss.y + 0.4, boss.z, kitCount(fx, 22), 7, 6, P.accent, 0.8, 0.12, 10);
    }
    for (const seg of e.lines) {
      const y = this.fx.groundY(seg.ax, seg.az);
      fx.flashes.spawn(seg.ax, y + 0.3, seg.az, 0.2, 1.2, 0.3, P.primary, 0.7);
    }
    fx.shake(0.3);
  }

  /** The eruption's burst along one line: lava globs, flashes, smoke. */
  private erupt(l: Line): void {
    const fx = this.fx;
    const n = Math.max(3, Math.round(l.len / 5));
    for (let i = 0; i < n; i++) {
      const t = ((i + 0.5) / n) * l.len;
      const x = l.ax + l.dx * t;
      const z = l.az + l.dz * t;
      if (i % 2 === 0) fx.flashes.spawn(x, l.y + 1, z, 0.4, 2.2, 0.35, P.core, 0.75);
      fx.shards.emit(x, l.y + 0.3, z, kitCount(fx, 5), 3, 10, P.primary, 1, 0.2, 18, 0.6);
      fx.sparks.emit(x, l.y + 0.4, z, kitCount(fx, 6), 4, 11, P.accent, 0.9, 0.1, 12, 0.5);
      if (!fx.low) fx.dust.emit(x, l.y + 0.5, z, 2, 1.2, 3, 0x2a1a12, 1.4, 0.6, -0.6, 0.6);
    }
  }
}
