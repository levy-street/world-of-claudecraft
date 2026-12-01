// The mountain over the Heart breaking open for its crystal (the Masterless
// Strength's death cinematic, beat 5), the pure half (painted by
// final_death_rent_fx.ts): while the torn crystal hangs over the husk, the
// dark rock high over it cracks (gold light racing out through the seams
// first), then thick chunks of the vault break away from the middle out and
// tumble down trailing dust and grit, the hole's rim left jagged and dark,
// its broken faces lit gold from the sky beyond, and a shaft of that light
// pours down through the hole onto the crystal; the crystal then shoots up
// THROUGH the hole to the north (the vault sits on its flight line), and once
// it is gone the hole closes and the vault fades back into the dark.
// Presentation only: nothing here touches the room's geometry or colliders.
//
// The vault is a population of rock chunks (`DEATH_RENT_CHUNKS`, a fixed
// irregular packing of varied sizes and depths, never a tiling) over a dark
// rock shell. A chunk breaks when the hole's jagged edge (`deathRentEdge`, the
// same shape the shell's shader cuts, `RENT_EDGE_GLSL`) passes its middle, so
// the hole is always the chunks' own broken edges; the ones the hole never
// reaches are its rim.
//
// Node-only (RENDER_PURE_CORES): no three.js, no DOM, deterministic.

import {
  DEATH_EMBER_SHOT,
  DEATH_FADE,
  DEATH_FLIGHT,
  DEATH_GONE,
  DEATH_LAUNCH,
  DEATH_RISE,
  DEATH_TEAR,
} from './final_death_core';

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => {
  const c = clamp01(v);
  return c * c * (3 - 2 * c);
};

/** The beats (seconds after the death): the vault gathers in the dark, the
 *  first crack, the break, wide open for the launch; left open over the
 *  last ray (its sky light falling on the husk) until the fade, then gone. */
export const DEATH_RENT = {
  gather: DEATH_TEAR,
  crack: 17.3,
  split: 18.3,
  wide: 19.3,
  close: DEATH_FADE.out + 0.2,
  gone: DEATH_FADE.in,
} as const;

/** How far the shaft has swung from the crystal's hover to the husk's
 *  hollow chest (0 to 1): once the crystal is gone, the sky's light falls
 *  on what is left. */
export function deathShaftOnHusk(t: number): number {
  return smooth((t - DEATH_GONE) / 1.2);
}

/** The shaft's strength over the last ray (a share of its launch level):
 *  a clean ray on the husk, dimmed off its front while the camera is close
 *  on the chest (the ember is the brightest thing there). */
/** How far the last ray has opened back into a broad column over the final
 *  wide (0 a narrow ray on the husk, 1 the wide's soft column of sky). */
export function deathShaftWide(t: number): number {
  return smooth((t - (DEATH_RISE + 0.6)) / 1.6);
}

export function deathShaftGlow(t: number): number {
  const close =
    smooth((t - (DEATH_EMBER_SHOT - 0.05)) / 0.1) * (1 - smooth((t - DEATH_RISE) / 0.8));
  return 1 - 0.85 * close;
}

/** How high over the crystal's hover point the vault hangs (yards); it sits
 *  on the flight line, so the crystal passes through the middle of the hole. */
export const DEATH_RENT_UP = 120;

/** The vault's radius (yards) and how wide its hole opens (a share of it). */
export const DEATH_RENT_R = 52;
export const DEATH_RENT_OPEN = 0.5;
/** The dark rock shell reaches past the chunks and fades out (yards). */
export const DEATH_RENT_SHELL_R = 68;

/** The vault's middle (offset from the crystal's hover point). */
export function deathRentPoint(
  hover: { x: number; y: number; z: number },
  out: { x: number; y: number; z: number },
): { x: number; y: number; z: number } {
  out.x = hover.x;
  out.y = hover.y + DEATH_RENT_UP;
  out.z = hover.z + (DEATH_RENT_UP * DEATH_FLIGHT.north) / DEATH_FLIGHT.up;
  return out;
}

export interface DeathRentLook {
  /** The vault's own presence (0 to 1). */
  deck: number;
  /** The hole (a share of the vault's radius, before its jagged edge). */
  open: number;
  /** Its broken faces lit gold from the sky beyond (0 to 1). */
  rim: number;
  /** How far the cracks of light have raced out (a share of
   *  `DEATH_RENT_CRACK_YARDS`). */
  crack: number;
  /** The shaft of sky light down through it (0 to 1). */
  shaft: number;
  /** Dust shed off its edges (a share of the painter's rate). */
  dust: number;
}

const crackShare = (t: number) => {
  const R = DEATH_RENT;
  return (
    0.75 * smooth((t - R.crack) / (R.split - R.crack)) +
    0.25 * smooth((t - R.split) / (R.wide - R.split))
  );
};
const shutShare = (t: number) =>
  smooth((t - DEATH_RENT.close) / (DEATH_RENT.gone - DEATH_RENT.close - 0.4));

/** The hole's share of the radius at `t` (before the edge's jag). */
function openAt(t: number): number {
  const R = DEATH_RENT;
  const crack = smooth((t - R.crack) / (R.split - R.crack));
  const split = smooth((t - R.split) / (R.wide - R.split));
  return (0.05 * crack + (DEATH_RENT_OPEN - 0.05) * split) * (1 - shutShare(t));
}

/** The vault at `t`. */
export function deathRent(t: number, out: DeathRentLook): DeathRentLook {
  const R = DEATH_RENT;
  if (t < R.gather || t >= R.gone) {
    out.deck = 0;
    out.open = 0;
    out.rim = 0;
    out.crack = 0;
    out.shaft = 0;
    out.dust = 0;
    return out;
  }
  out.deck =
    smooth((t - R.gather) / 1.1) * (1 - smooth((t - R.close - 0.6) / (R.gone - R.close - 0.6)));
  // The cracks race out ahead of the break (most of the way before a single
  // chunk falls), then the hole tears wide.
  const crack = smooth((t - R.crack) / (R.split - R.crack));
  const split = smooth((t - R.split) / (R.wide - R.split));
  const shut = shutShare(t);
  out.open = openAt(t);
  out.rim = Math.max(crack * 0.55, split) * (1 - shut);
  out.crack = crackShare(t) * (1 - shut);
  out.shaft = smooth((t - R.split) / 0.9) * (1 - smooth((t - R.close) / 1.4));
  out.dust =
    t < R.crack ? 0 : (0.4 * crack + 0.6 * split) * (1 - smooth((t - (DEATH_GONE + 0.4)) / 1.2));
  return out;
}

/** Has the crystal gone through the hole by `t` (the flare at the rim)? */
export const DEATH_RENT_PIERCE = DEATH_LAUNCH + 0.55;

/** The cracks' full reach (yards from the middle): past the packed chunks,
 *  out over the bare shell. */
export const DEATH_RENT_CRACK_YARDS = DEATH_RENT_R * 1.1;

/** How far out the cracks of light have raced at `t` (yards). */
export function deathRentCrackReach(t: number): number {
  return crackShare(t) * DEATH_RENT_CRACK_YARDS;
}

// ---- the hole's jagged edge ----------------------------------------------------------------

/** The edge's jag: a few waves round the hole (count, depth, phase), so its
 *  edge is broken rock, never a circle. Shared with the shell's shader. */
export const DEATH_RENT_JAG: readonly { n: number; k: number; ph: number }[] = [
  { n: 3, k: 0.09, ph: 0.7 },
  { n: 5, k: 0.07, ph: 2.1 },
  { n: 9, k: 0.05, ph: 4.0 },
  { n: 14, k: 0.03, ph: 1.3 },
];

/** The hole's radius at heading `a` (radians, atan2(z, x) round the vault's
 *  middle) over its round radius. */
export function deathRentEdge(a: number): number {
  let e = 1;
  for (const j of DEATH_RENT_JAG) e += j.k * Math.sin(j.n * a + j.ph);
  return e;
}

/** The same edge in GLSL (a function `rentEdge(float a)`), built from the
 *  table so the shader's cut and the chunks' breaks never drift apart. */
export const RENT_EDGE_GLSL = `float rentEdge(float a) {
  return 1.0${DEATH_RENT_JAG.map(
    (j) => ` + ${j.k.toFixed(4)} * sin(${j.n.toFixed(1)} * a + ${j.ph.toFixed(4)})`,
  ).join('')};
}`;

// ---- the chunks ----------------------------------------------------------------------------

export interface DeathRentChunk {
  /** Its middle in the vault's plane (yards from the vault's middle; +z north). */
  x: number;
  z: number;
  /** Its half-width, half-length and half-depth (the depth hangs down). */
  w: number;
  l: number;
  d: number;
  /** Its turn about the vertical and its tilt (radians). */
  yaw: number;
  tilt: number;
  /** Its stone's tone (0 darkest to 1). */
  tone: number;
  /** When it breaks away (seconds after the death; Infinity: it is the rim). */
  breakAt: number;
  /** Its fall: thrown out from the hole (yards a second), its tumble (radians
   *  a second) about its own axis (a unit vector). */
  out: number;
  spin: number;
  ax: number;
  ay: number;
  az: number;
  /** A grit shard: the chunk it broke off with (-1: a chunk of the vault). */
  of: number;
}

const lcg = (seed: number) => {
  let s = seed;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) | 0;
    return (s >>> 0) / 4294967296;
  };
};

/** When the hole's edge first passes a middle at radius `r` and heading `a`
 *  (Infinity if it never does: that chunk is the rim). */
export function deathRentBreakAt(r: number, a: number): number {
  const e = deathRentEdge(a) * DEATH_RENT_R;
  for (let t = DEATH_RENT.crack; t <= DEATH_RENT.wide + 0.001; t += 0.01)
    if (openAt(t) * e >= r) return t;
  return Number.POSITIVE_INFINITY;
}

/** How far out the packing reaches (a share of the radius): past it the
 *  shell alone is the vault, fading into the dark. */
export const DEATH_RENT_PACK = 0.8;

function axis(rnd: () => number): { ax: number; ay: number; az: number } {
  const x = rnd() - 0.5;
  const y = (rnd() - 0.5) * 0.6;
  const z = rnd() - 0.5;
  const l = Math.hypot(x, y, z) || 1;
  return { ax: x / l, ay: y / l, az: z / l };
}

/** The vault's chunks, then their grit (every grit after every chunk; a
 *  grit's `of` names its chunk). Packed by rejection from big to small, so
 *  the sizes vary and the gaps fill with smaller stone; the same for
 *  everyone. */
export const DEATH_RENT_CHUNKS: readonly DeathRentChunk[] = (() => {
  const rnd = lcg(0x5eed41);
  const chunks: DeathRentChunk[] = [];
  const reach = DEATH_RENT_R * DEATH_RENT_PACK;
  const holeR = DEATH_RENT_R * DEATH_RENT_OPEN;
  // Passes: big blocks, then mid, then a small fill (half-width ranges, tries).
  const passes: readonly [number, number, number][] = [
    [4.6, 7.2, 700],
    [2.8, 4.6, 900],
    [1.5, 2.8, 1400],
  ];
  const free = (x: number, z: number, s: number) => {
    for (const c of chunks)
      if (Math.hypot(c.x - x, c.z - z) < (Math.max(c.w, c.l) + s) * 0.78) return false;
    return true;
  };
  for (const [lo, hi, tries] of passes) {
    for (let i = 0; i < tries && chunks.length < 120; i++) {
      // Area-uniform over the disc.
      const r = reach * Math.sqrt(rnd());
      const a = rnd() * Math.PI * 2;
      // Tapering out toward the edge, where the vault fades into the dark.
      const s = (lo + (hi - lo) * rnd()) * (1 - 0.45 * clamp01((r - 0.6 * reach) / (0.4 * reach)));
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (!free(x, z, s)) continue;
      const edge = deathRentEdge(a) * holeR;
      // Hanging deepest at the hole's final edge (its jagged rim), shallow far out.
      const nearRim = 1 - clamp01(Math.abs(r - edge) / 10);
      const far = clamp01((r - edge) / Math.max(1, reach - edge));
      chunks.push({
        x,
        z,
        w: s * (0.8 + 0.4 * rnd()),
        l: s * (0.8 + 0.4 * rnd()),
        d: Math.max(0.8, s * (0.35 + 0.25 * rnd()) + nearRim * (1.5 + 3 * rnd()) - far * 0.6),
        yaw: rnd() * Math.PI * 2,
        tilt: (rnd() - 0.5) * 0.5,
        tone: rnd(),
        breakAt: deathRentBreakAt(r, a),
        out: 1 + rnd() * 4,
        spin: 0.6 + rnd() * 2.2,
        ...axis(rnd),
        of: -1,
      });
    }
  }
  // Grit: two shards off each chunk that breaks, flung harder, tumbling faster.
  const n = chunks.length;
  for (let i = 0; i < n; i++) {
    const c = chunks[i];
    if (!Number.isFinite(c.breakAt)) continue;
    for (let k = 0; k < 2; k++) {
      const s = 0.35 + rnd() * 0.75;
      const a = rnd() * Math.PI * 2;
      chunks.push({
        x: c.x + Math.cos(a) * c.w * 0.6,
        z: c.z + Math.sin(a) * c.l * 0.6,
        w: s,
        l: s * (0.7 + 0.6 * rnd()),
        d: s * (0.6 + 0.5 * rnd()),
        yaw: rnd() * Math.PI * 2,
        tilt: rnd(),
        tone: rnd(),
        breakAt: c.breakAt + 0.05 + rnd() * 0.25,
        out: 4 + rnd() * 7,
        spin: 3 + rnd() * 5,
        ...axis(rnd),
        of: i,
      });
    }
  }
  return chunks;
})();

/** Gravity on a falling chunk (yards a second squared), and how long one
 *  shows before it is lost in the dark under the vault. */
export const DEATH_RENT_GRAVITY = 30;
export const DEATH_RENT_PIECE_LIFE = 3.6;

/** A chunk's place: offset from the vault's middle (yards; the shell's plane
 *  is y 0, down negative), its scale (0 hidden), how far it has tumbled
 *  (radians about its axis), and whether it is falling. */
export interface DeathRentChunkPlace {
  x: number;
  y: number;
  z: number;
  scale: number;
  turn: number;
  falling: boolean;
}

/** A chunk at `t`: seated it hangs from the shell; once the cracks reach it,
 *  it trembles and sags just before it goes; then it falls out from the hole,
 *  tumbling, and shrinks away at the end of its life. Grit shows only once
 *  it has broken off. */
export function deathRentChunkAt(
  c: DeathRentChunk,
  t: number,
  out: DeathRentChunkPlace,
): DeathRentChunkPlace {
  out.falling = false;
  out.turn = 0;
  out.x = c.x;
  out.z = c.z;
  out.y = 0;
  if (t < DEATH_RENT.gather || t >= DEATH_RENT.gone) {
    out.scale = 0;
    return out;
  }
  const seated = -c.d * 0.35;
  const a = t - c.breakAt;
  if (a < 0) {
    if (c.of >= 0) {
      out.scale = 0;
      return out;
    }
    out.y = seated;
    out.scale = 1;
    const r = Math.hypot(c.x, c.z);
    const front = deathRentCrackReach(t);
    if (front > r && Number.isFinite(c.breakAt)) {
      const k = Math.min(1, (front - r) / 6);
      const ph = c.yaw * 13 + c.tone * 29;
      out.x += Math.sin(t * 41 + ph) * 0.12 * k;
      out.z += Math.sin(t * 37 + ph * 1.7) * 0.12 * k;
      out.y -= smooth((a + 0.3) / 0.3) * 0.7;
    }
    return out;
  }
  if (a >= DEATH_RENT_PIECE_LIFE) {
    out.scale = 0;
    return out;
  }
  const r = Math.hypot(c.x, c.z) || 1;
  const drift = c.out * a;
  out.x = c.x + (c.x / r) * drift;
  out.z = c.z + (c.z / r) * drift;
  out.y = seated - 0.7 - 0.5 * DEATH_RENT_GRAVITY * a * a;
  out.turn = c.spin * a;
  out.scale = 1 - smooth((a - (DEATH_RENT_PIECE_LIFE - 0.7)) / 0.7);
  out.falling = true;
  return out;
}
