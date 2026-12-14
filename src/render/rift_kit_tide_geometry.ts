// Geometry builders for Krellun's tide kit (rift_kit_tide_fx.ts). Every shape
// is built once at construction; the soft edges are baked into vertex colour
// so they draw with the kit's additive vertex-colour material (one program,
// no textures) and fade into the water and the floor instead of ending in a
// hard cartoon band.

import * as THREE from 'three';
import { HOARD_TIDE_CREST_PROFILE } from './hoard_tide_wave_fx';

const WAVE_SEGMENTS = 72;

function finish(positions: number[], colors: number[], indices: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  return g;
}

/** The breaking wave as a ring: the tide crest profile swept round a unit
 *  circle (+z of the profile faces outward, the curl leads the travel). */
export function ringWaveGeometry(foam: boolean): THREE.BufferGeometry {
  const rows = foam ? 4 : HOARD_TIDE_CREST_PROFILE.length;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  for (let s = 0; s <= WAVE_SEGMENTS; s++) {
    const a = (s / WAVE_SEGMENTS) * Math.PI * 2;
    const c = Math.cos(a);
    const n = Math.sin(a);
    for (let j = 0; j < rows; j++) {
      const [z, y] = HOARD_TIDE_CREST_PROFILE[foam ? j + 5 : j];
      const r = 1 + z * 0.11;
      positions.push(c * r, y, n * r);
      const high = y / 4.3;
      colors.push(
        foam ? 0.7 + high * 0.3 : 0.035 + high * 0.08,
        foam ? 0.95 : 0.22 + high * 0.52,
        foam ? 1 : 0.4 + high * 0.53,
      );
    }
  }
  for (let s = 0; s < WAVE_SEGMENTS; s++) {
    for (let j = 0; j < rows - 1; j++) {
      const i = s * rows + j;
      indices.push(i, i + rows, i + 1, i + 1, i + rows, i + rows + 1);
    }
  }
  return finish(positions, colors, indices);
}

/** Thin spiral current lines in the XZ plane (radius 1). Each arm is a slim
 *  ribbon broken into dashes by its vertex colour, faded out at the rim and
 *  the eye, so the additive arms read as streaming water, not painted bands. */
export function spiralGeometry(arms = 5): THREE.BufferGeometry {
  const steps = 64;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  for (let arm = 0; arm < arms; arm++) {
    const base = positions.length / 3;
    const phase = arm * 1.7;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const r = 0.08 + 0.92 * t;
      const a = (arm / arms) * Math.PI * 2 + t * Math.PI * 2.6;
      const w = 0.012 + 0.045 * t;
      const envelope = Math.sin(t * Math.PI) ** 0.9;
      const dash = 0.35 + 0.65 * Math.max(0, Math.sin(t * Math.PI * 7 + phase)) ** 0.7;
      const k = envelope * dash;
      for (const side of [-1, 1]) {
        const rr = r + side * w * 0.5;
        positions.push(Math.cos(a) * rr, 0, Math.sin(a) * rr);
        colors.push(k, k, k);
      }
      if (i < steps) {
        const o = base + i * 2;
        indices.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
      }
    }
  }
  return finish(positions, colors, indices);
}

/** A flat ring (outer radius 1) whose vertex colour peaks mid-band and falls
 *  to zero at both edges: a soft, water-like ripple under additive blending. */
export function softRingGeometry(inner: number, segments = 96): THREE.BufferGeometry {
  const radii = [inner, (inner + 1) * 0.5, 1];
  const shade = [0, 1, 0];
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  for (let s = 0; s <= segments; s++) {
    const a = (s / segments) * Math.PI * 2;
    for (let j = 0; j < 3; j++) {
      positions.push(Math.cos(a) * radii[j], 0, Math.sin(a) * radii[j]);
      colors.push(shade[j], shade[j], shade[j]);
    }
  }
  for (let s = 0; s < segments; s++) {
    for (let j = 0; j < 2; j++) {
      const i = s * 3 + j;
      indices.push(i, i + 1, i + 3, i + 1, i + 4, i + 3);
    }
  }
  return finish(positions, colors, indices);
}

/** Open funnel (wide top), vertex colour bright at the throat, dark at the lip. */
export function funnelGeometry(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(1, 0.1, 1, 28, 6, true).translate(0, 0.5, 0);
  const pos = g.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const k = (1 - pos.getY(i)) ** 1.5;
    colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

/** One curling tendril (unit height), base at the origin, thick at the root
 *  and tapering to a point. */
export function tendrilGeometry(): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.18, 0.35, 0.05),
    new THREE.Vector3(0.05, 0.7, 0.2),
    new THREE.Vector3(-0.2, 0.95, 0.1),
    new THREE.Vector3(-0.12, 1.12, -0.12),
  ]);
  const g = new THREE.TubeGeometry(curve, 24, 0.1, 6, false);
  // Taper: shrink each ring toward the curve as it climbs.
  const pos = g.getAttribute('position');
  const rings = 25;
  const perRing = pos.count / rings;
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const u = Math.floor(i / perRing) / (rings - 1);
    curve.getPointAt(u, p);
    const k = 1 - 0.85 * u;
    pos.setXYZ(
      i,
      p.x + (pos.getX(i) - p.x) * k,
      p.y + (pos.getY(i) - p.y) * k,
      p.z + (pos.getZ(i) - p.z) * k,
    );
  }
  g.computeVertexNormals();
  return g;
}

/** A soft vertical light shaft (unit radius, unit height, base at y 0): three
 *  crossed planes whose vertex colour falls off radially from the axis and
 *  fades out toward the top, with a brighter foot. Additive, so it lights
 *  what is behind it instead of covering it, and it reads round from any
 *  camera angle. */
export function softBeamGeometry(foot = 0.6): THREE.BufferGeometry {
  const across = 8;
  const up = 10;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  for (let plane = 0; plane < 3; plane++) {
    const a = (plane / 3) * Math.PI;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const base = positions.length / 3;
    for (let j = 0; j <= up; j++) {
      const y = (j / up) ** 1.6;
      const vertical = (1 - y) ** 1.3 * (1 - foot + foot * Math.exp(-y * 14));
      for (let i = 0; i <= across; i++) {
        const u = (i / across) * 2 - 1;
        const radial = (1 - Math.abs(u)) ** 1.8;
        const k = radial * vertical;
        positions.push(c * u, y, s * u);
        colors.push(k, k, k);
      }
    }
    const row = across + 1;
    for (let j = 0; j < up; j++) {
      for (let i = 0; i < across; i++) {
        const o = base + j * row + i;
        indices.push(o, o + 1, o + row, o + 1, o + row + 1, o + row);
      }
    }
  }
  return finish(positions, colors, indices);
}

/** Jagged glowing veins cracking outward through an ink pool (XZ plane,
 *  radius 1), bright at the root and fading at the tips. */
export function inkVeinGeometry(rays = 9): THREE.BufferGeometry {
  const steps = 7;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  for (let ray = 0; ray < rays; ray++) {
    const base = positions.length / 3;
    const a0 = (ray / rays) * Math.PI * 2 + ((ray * 0.618) % 1) * 0.4;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const r = 0.18 + 0.8 * t * (0.75 + 0.25 * ((ray * 0.37) % 1));
      const a = a0 + Math.sin(i * 2.3 + ray) * 0.16 * t;
      const w = 0.07 * (1 - t) + 0.01;
      const k = (1 - t) ** 0.8;
      const nx = -Math.sin(a);
      const nz = Math.cos(a);
      for (const side of [-1, 1]) {
        positions.push(Math.cos(a) * r + nx * w * side, 0, Math.sin(a) * r + nz * w * side);
        colors.push(k, k, k);
      }
      if (i < steps) {
        const o = base + i * 2;
        indices.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
      }
    }
  }
  return finish(positions, colors, indices);
}
