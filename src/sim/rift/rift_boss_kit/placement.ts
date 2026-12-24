// PURE placement rules for the ranked-rift kits: where a telegraph, a pillar, a
// strand or a fissure may go in a real boss room. Nothing here draws rng or
// reads a SimContext: the sim hands in a draw function and a FloorProbe (the
// room's collision + floor lift, built in shared.ts kitFloorProbe), so tests
// can pin every rule with a fake room. Pinned by tests/rift_boss_kit_feedback.test.ts.

/** A floor point. */
export interface Pt {
  x: number;
  z: number;
}

/** What a placement rule may ask of the room. */
export interface FloorProbe {
  /** Open floor here: inside the floor region and not inside a wall or prop
   *  (a body of radius `r` fits). */
  open(x: number, z: number, r: number): boolean;
  /** The floor's height lift here (0 in the nave, the raised tier's height on
   *  the sanctum, in between on the stairs). */
  lift(x: number, z: number): number;
}

/** A floor segment. */
export interface KitSegment {
  ax: number;
  az: number;
  bx: number;
  bz: number;
}

/** Is `p` at least `minSpacing` from every point already placed? */
export function farFromAll(p: Pt, placed: readonly Pt[], minSpacing: number): boolean {
  const m2 = minSpacing * minSpacing;
  for (const q of placed) {
    const dx = p.x - q.x;
    const dz = p.z - q.z;
    if (dx * dx + dz * dz < m2) return false;
  }
  return true;
}

/** Can a body of radius `r` walk the straight line from `a` to `b` on one flat
 *  tier (the tier `refLift` names)? Sampled every `step` yards. */
export function flatWalk(
  probe: FloorProbe,
  a: Pt,
  b: Pt,
  r: number,
  refLift: number,
  maxRise: number,
  step = 1,
): boolean {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.sqrt(dx * dx + dz * dz);
  const n = Math.max(1, Math.ceil(len / step));
  for (let i = 0; i <= n; i++) {
    const x = a.x + (dx * i) / n;
    const z = a.z + (dz * i) / n;
    if (!probe.open(x, z, r)) return false;
    if (Math.abs(probe.lift(x, z) - refLift) > maxRise) return false;
  }
  return true;
}

/** Zhyra's silk: a strand lies only across open, FLAT floor on the boss's
 *  tier. Every one of `samples` points along it must be open (no wall, no
 *  prop) and within `maxRise` of `refLift` (never across stairs or a step). */
export function strandOnFlatFloor(
  t: KitSegment,
  probe: FloorProbe,
  samples: number,
  refLift: number,
  maxRise: number,
): boolean {
  const n = Math.max(2, samples);
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1);
    const x = t.ax + (t.bx - t.ax) * k;
    const z = t.az + (t.bz - t.az) * k;
    if (!probe.open(x, z, 0.3)) return false;
    if (Math.abs(probe.lift(x, z) - refLift) > maxRise) return false;
  }
  return true;
}

/**
 * Spread `count` telegraph centres over a room: the first `anchors.length`
 * land near their anchor (a player, within `scatter`), the rest anywhere in
 * `fieldRadius` of `center`. Every centre is open, on the `refLift` tier,
 * reachable in a straight line from `center`, and at least `minSpacing` from
 * every other, so real safe gaps always exist between circles. A centre with
 * no legal spot after `attempts` tries is dropped (a tight room gets fewer).
 * `draw(lo, hi)` is the caller's rng range: draw order is fixed (three draws
 * per try, slots in order).
 */
export function spacedSpots(
  draw: (lo: number, hi: number) => number,
  probe: FloorProbe,
  opts: {
    center: Pt;
    anchors: readonly Pt[];
    count: number;
    scatter: number;
    fieldRadius: number;
    minSpacing: number;
    radius: number;
    refLift: number;
    attempts: number;
  },
): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < opts.count; i++) {
    const anchor = i < opts.anchors.length ? opts.anchors[i] : null;
    for (let attempt = 0; attempt < opts.attempts; attempt++) {
      const a = draw(0, Math.PI * 2);
      // A later try widens the scatter, so a crowded anchor still finds a gap.
      const spread = anchor ? opts.scatter * (1 + attempt * 0.5) : opts.fieldRadius;
      const d = draw(anchor ? 0 : 2, Math.max(anchor ? 0.01 : 2.01, spread));
      draw(0, 1); // reserved third draw: keeps the per-try draw count fixed
      const base = anchor ?? opts.center;
      const p = { x: base.x + Math.sin(a) * d, z: base.z + Math.cos(a) * d };
      if (!farFromAll(p, out, opts.minSpacing)) continue;
      if (!probe.open(p.x, p.z, Math.min(1, opts.radius))) continue;
      if (Math.abs(probe.lift(p.x, p.z) - opts.refLift) > 0.08) continue;
      if (!flatWalk(probe, opts.center, p, 0.3, opts.refLift, 0.08, 1.5)) continue;
      out.push(p);
      break;
    }
  }
  return out;
}

/**
 * Trim a line through (cx, cz) along unit (dx, dz) to the open floor of the
 * `refLift` tier: it grows out from the centre in both directions up to
 * `halfLen` and stops at the first wall, prop or change of floor height.
 * Null when the centre itself is not open floor or the line ends up shorter
 * than `minLen`.
 */
export function trimLineToFloor(
  probe: FloorProbe,
  cx: number,
  cz: number,
  dx: number,
  dz: number,
  halfLen: number,
  refLift: number,
  minLen: number,
  step = 0.75,
): KitSegment | null {
  const ok = (x: number, z: number) =>
    probe.open(x, z, 0.3) && Math.abs(probe.lift(x, z) - refLift) <= 0.08;
  if (!ok(cx, cz)) return null;
  let back = 0;
  while (back + step <= halfLen && ok(cx - dx * (back + step), cz - dz * (back + step)))
    back += step;
  let fwd = 0;
  while (fwd + step <= halfLen && ok(cx + dx * (fwd + step), cz + dz * (fwd + step))) fwd += step;
  if (back + fwd < minLen) return null;
  return { ax: cx - dx * back, az: cz - dz * back, bx: cx + dx * fwd, bz: cz + dz * fwd };
}

/** Mavrok's fissures: the centres of `count` parallel lines along `angle`
 *  (atan2(dx, dz) like Entity.facing), `spacing` apart across it, the whole
 *  set slid sideways by `offset` (so where he stands is not always safe). */
export function fissureCentres(
  center: Pt,
  angle: number,
  count: number,
  spacing: number,
  offset: number,
): Pt[] {
  // Perpendicular to the lines.
  const px = Math.cos(angle);
  const pz = -Math.sin(angle);
  const out: Pt[] = [];
  for (let i = 0; i < count; i++) {
    const s = (i - (count - 1) / 2) * spacing + offset;
    out.push({ x: center.x + px * s, z: center.z + pz * s });
  }
  return out;
}

/** Is `p` within `halfWidth` of any of the lines? */
export function onAnyLine(p: Pt, lines: readonly KitSegment[], halfWidth: number): boolean {
  for (const l of lines) {
    const vx = l.bx - l.ax;
    const vz = l.bz - l.az;
    const len2 = vx * vx + vz * vz;
    let t = len2 > 1e-9 ? ((p.x - l.ax) * vx + (p.z - l.az) * vz) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    const cx = l.ax + vx * t - p.x;
    const cz = l.az + vz * t - p.z;
    if (cx * cx + cz * cz <= halfWidth * halfWidth) return true;
  }
  return false;
}

/**
 * Durgan's charge lane: from `from` toward `toward`, running `overshoot` past
 * it (at most `maxLen`). The FIRST standing pillar the lane crosses (its body
 * plus `bodyRadius`) stops him just short of it; otherwise the first wall or
 * floor-height change does (`probe`). Returns the stop point and the pillar.
 */
export function chargeLane(
  from: Pt,
  toward: Pt,
  overshoot: number,
  maxLen: number,
  pillars: readonly { id: number; x: number; z: number; radius: number; broken: boolean }[],
  bodyRadius: number,
  probe: FloorProbe,
  refLift: number,
): { x: number; z: number; pillarId: number | null } {
  let dx = toward.x - from.x;
  let dz = toward.z - from.z;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d < 1e-6) {
    dx = 0;
    dz = 1;
  } else {
    dx /= d;
    dz /= d;
  }
  let len = Math.min(maxLen, d + overshoot);
  let pillarId: number | null = null;
  let best = Number.POSITIVE_INFINITY;
  for (const p of pillars) {
    if (p.broken) continue;
    const t = (p.x - from.x) * dx + (p.z - from.z) * dz;
    if (t <= 0) continue;
    const ox = from.x + dx * t - p.x;
    const oz = from.z + dz * t - p.z;
    const reach = p.radius + bodyRadius;
    const off2 = ox * ox + oz * oz;
    if (off2 > reach * reach) continue;
    // Where his body first touches the pillar along the lane.
    const stop = Math.max(0, t - Math.sqrt(reach * reach - off2));
    if (stop <= len && stop < best) {
      best = stop;
      pillarId = p.id;
    }
  }
  if (pillarId !== null) len = best;
  // Walls and stairs stop him too (sampled each half yard).
  let walked = 0;
  while (walked + 0.5 <= len) {
    const x = from.x + dx * (walked + 0.5);
    const z = from.z + dz * (walked + 0.5);
    if (!probe.open(x, z, bodyRadius * 0.5) || Math.abs(probe.lift(x, z) - refLift) > 0.08) {
      return { x: from.x + dx * walked, z: from.z + dz * walked, pillarId: null };
    }
    walked += 0.5;
  }
  return { x: from.x + dx * len, z: from.z + dz * len, pillarId };
}

/**
 * Tholaris's Mirror of the Self: where a reflection steps out beside its
 * player. Always a walkable spot inside the room on the player's own tier
 * with a clear straight line to the player (so the reflection, and the void
 * rift it steps out of, is never behind a wall, a column or inside a prop).
 * The player's SIDE first (square to the line to the boss: in view of a
 * camera behind the player, never inside him), then angled away from him,
 * then straight back; when none of those fit, the nearest valid spot on rings
 * closer in and then farther out. The player's own spot when nothing fits (a
 * body in a tight corner). Also where a stuck reflection rejoins its player.
 */
export function reflectionSpot(
  probe: FloorProbe,
  player: Pt,
  boss: Pt,
  dist: number,
  bodyRadius: number,
): Pt {
  const base = Math.atan2(player.x - boss.x, player.z - boss.z);
  const lift = probe.lift(player.x, player.z);
  const fits = (p: Pt): boolean =>
    probe.open(p.x, p.z, bodyRadius) &&
    Math.abs(probe.lift(p.x, p.z) - lift) <= REFLECTION_MAX_RISE &&
    clearLineFrom(probe, player, p, bodyRadius, lift);
  for (const turn of [1, -1, 0.5, -0.5, 0, 1.5, -1.5]) {
    const a = base + (turn * Math.PI) / 2;
    const p = { x: player.x + Math.sin(a) * dist, z: player.z + Math.cos(a) * dist };
    if (fits(p)) return p;
  }
  // Nearest first: rings closer in, then farther out, each swept from the
  // preferred side alternately both ways.
  for (const ring of REFLECTION_RINGS) {
    const r = dist * ring;
    for (let k = 0; k <= REFLECTION_RING_STEPS / 2; k++) {
      for (const sign of k === 0 ? [1] : [1, -1]) {
        const a = base + Math.PI / 2 + (sign * k * 2 * Math.PI) / REFLECTION_RING_STEPS;
        const p = { x: player.x + Math.sin(a) * r, z: player.z + Math.cos(a) * r };
        if (fits(p)) return p;
      }
    }
  }
  return { x: player.x, z: player.z };
}

/** Most a reflection's spot may rise or drop from its player's floor. */
const REFLECTION_MAX_RISE = 0.08;
/** The fallback rings, as a share of the preferred distance (nearest first). */
const REFLECTION_RINGS: readonly number[] = [0.66, 0.4, 1.4, 2];
/** Bearings tried round each fallback ring. */
const REFLECTION_RING_STEPS = 16;

/** Is the straight line from `from` (exclusive: a body standing there
 *  already fits) to `to` open floor on one tier, every half yard? */
function clearLineFrom(probe: FloorProbe, from: Pt, to: Pt, r: number, lift: number): boolean {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.5));
  for (let i = 1; i <= n; i++) {
    const x = from.x + (dx * i) / n;
    const z = from.z + (dz * i) / n;
    if (!probe.open(x, z, r)) return false;
    if (Math.abs(probe.lift(x, z) - lift) > REFLECTION_MAX_RISE) return false;
  }
  return true;
}

/**
 * Mavrok's Cinder Hail shelter: one safe circle of `radius` on the open floor of
 * the `refLift` tier, at least `minBossDist` from the boss, and within
 * `maxReach` of every player along a straight walkable line (so all of them can
 * reach it before the blast). Tries spots round the players' centroid
 * (two draws per try, always), then sweeps bearings round the boss (no draws).
 * Null when nothing fits.
 */
export function shelterSpot(
  draw: (lo: number, hi: number) => number,
  probe: FloorProbe,
  opts: {
    players: readonly Pt[];
    boss: Pt;
    radius: number;
    minBossDist: number;
    maxReach: number;
    refLift: number;
    attempts: number;
  },
): Pt | null {
  if (opts.players.length === 0) return null;
  let cx = 0;
  let cz = 0;
  for (const p of opts.players) {
    cx += p.x;
    cz += p.z;
  }
  cx /= opts.players.length;
  cz /= opts.players.length;
  const fits = (p: Pt): boolean => {
    if (!probe.open(p.x, p.z, opts.radius)) return false;
    if (Math.abs(probe.lift(p.x, p.z) - opts.refLift) > 0.08) return false;
    if (Math.hypot(p.x - opts.boss.x, p.z - opts.boss.z) < opts.minBossDist) return false;
    for (const q of opts.players) {
      if (Math.hypot(p.x - q.x, p.z - q.z) > opts.maxReach) return false;
      if (!flatWalk(probe, q, p, 0.3, opts.refLift, 0.08, 1.5)) return false;
    }
    return true;
  };
  for (let attempt = 0; attempt < opts.attempts; attempt++) {
    const a = draw(0, Math.PI * 2);
    const d = draw(opts.radius, Math.max(opts.radius + 0.01, opts.maxReach * 0.6));
    const p = { x: cx + Math.sin(a) * d, z: cz + Math.cos(a) * d };
    if (fits(p)) return p;
  }
  // Fallback (no draws): sweep sixteen bearings round the boss at growing
  // distances, the bearing through the group first.
  const base = Math.atan2(cx - opts.boss.x, cz - opts.boss.z);
  for (let reach = opts.minBossDist; reach <= opts.minBossDist + opts.maxReach; reach += 1.5) {
    for (let k = 0; k < 16; k++) {
      const turn = ((k + 1) >> 1) * (k % 2 === 1 ? 1 : -1);
      const a = base + (turn * Math.PI) / 8;
      const p = { x: opts.boss.x + Math.sin(a) * reach, z: opts.boss.z + Math.cos(a) * reach };
      if (fits(p)) return p;
    }
  }
  return null;
}

/**
 * Durgan's Riftsunder's Challenge: where the duel ring goes. Out of reach of
 * the boss's own splash (his Seismic Stomp is centred on him, his Sweeping Arc
 * on whoever he is hitting, who stands with the group), so a bout is never
 * decided by damage from outside it. Each candidate centre is tried with the
 * two duelist spots it implies (square to the line to the boss, `half` out
 * either side): every spot must be open floor on the boss's tier, at least
 * `minBossDist` from the boss and `minGroupDist` from the group's centroid.
 * The whole ring must also be joined to the boss by clear floor (ringInRoom):
 * ground beyond the room's walls reads as open, so an open spot alone could be
 * outside the room, where a duelist could never walk back in.
 * Bearings start straight AWAY from the group and sweep round both ways;
 * each bearing tries the distances in `dists` (farthest first). Null when
 * nothing in the room fits (the caller falls back to duelRingFallback).
 */
export function duelRingSpot(
  probe: FloorProbe,
  opts: {
    boss: Pt;
    group: Pt | null;
    facing: number;
    dists: readonly number[];
    half: number;
    ringRadius: number;
    bodyRadius: number;
    minBossDist: number;
    minGroupDist: number;
  },
): Pt | null {
  const { boss, group } = opts;
  let away = opts.facing + Math.PI;
  if (group && Math.hypot(group.x - boss.x, group.z - boss.z) >= 0.5)
    away = Math.atan2(boss.x - group.x, boss.z - group.z);
  const lift = probe.lift(boss.x, boss.z);
  const onTier = (p: Pt): boolean => Math.abs(probe.lift(p.x, p.z) - lift) <= DUEL_RING_MAX_RISE;
  const clearOf = (p: Pt): boolean =>
    Math.hypot(p.x - boss.x, p.z - boss.z) >= opts.minBossDist &&
    (!group || Math.hypot(p.x - group.x, p.z - group.z) >= opts.minGroupDist);
  for (let k = 0; k <= DUEL_RING_STEPS / 2; k++) {
    for (const sign of k === 0 ? [1] : [1, -1]) {
      const a = away + (sign * k * 2 * Math.PI) / DUEL_RING_STEPS;
      for (const d of opts.dists) {
        const c = { x: boss.x + Math.sin(a) * d, z: boss.z + Math.cos(a) * d };
        if (!probe.open(c.x, c.z, opts.ringRadius * 0.5) || !onTier(c)) continue;
        if (!ringInRoom(probe, boss, c, opts.ringRadius, opts.bodyRadius)) continue;
        const side = a + Math.PI / 2;
        const spots = [-1, 1].map((s) => ({
          x: c.x + Math.sin(side) * opts.half * s,
          z: c.z + Math.cos(side) * opts.half * s,
        }));
        if (spots.every((p) => probe.open(p.x, p.z, opts.bodyRadius) && onTier(p) && clearOf(p)))
          return c;
      }
    }
  }
  return null;
}

/** Is the ring at `c` wholly inside the boss's room: clear floor (stairs
 *  included, never a drop) from him to its centre, and from there out to every
 *  bearing of its wall plus the body that may be thrown out against it? */
function ringInRoom(
  probe: FloorProbe,
  boss: Pt,
  c: Pt,
  ringRadius: number,
  bodyRadius: number,
): boolean {
  const reaches = (from: Pt, to: Pt): boolean => {
    const end = clearToward(probe, from, to, bodyRadius);
    return end.x === to.x && end.z === to.z;
  };
  if (!reaches(boss, c)) return false;
  const rim = ringRadius + bodyRadius;
  for (let k = 0; k < DUEL_RING_STEPS; k++) {
    const a = (k * 2 * Math.PI) / DUEL_RING_STEPS;
    const p = { x: c.x + Math.sin(a) * rim, z: c.z + Math.cos(a) * rim };
    if (!reaches(c, p)) return false;
  }
  return true;
}

/**
 * The duel ring when no spot clears the boss's splash (duelRingSpot is null):
 * the nearest thing to `offset` yards from him that is wholly inside the room.
 * Bearings start TOWARD the group (floor somebody is standing on) and sweep
 * round both ways, at `offset` first and then closer in. The boss's own spot
 * when even that finds nothing: always in the room, never past a wall.
 */
export function duelRingFallback(
  probe: FloorProbe,
  opts: {
    boss: Pt;
    group: Pt | null;
    facing: number;
    offset: number;
    ringRadius: number;
    bodyRadius: number;
  },
): Pt {
  const { boss, group } = opts;
  let base = opts.facing;
  if (group && Math.hypot(group.x - boss.x, group.z - boss.z) >= 0.5)
    base = Math.atan2(group.x - boss.x, group.z - boss.z);
  for (const share of DUEL_RING_FALLBACK_SHARES) {
    const d = opts.offset * share;
    for (let k = 0; k <= DUEL_RING_STEPS / 2; k++) {
      for (const sign of k === 0 ? [1] : [1, -1]) {
        const a = base + (sign * k * 2 * Math.PI) / DUEL_RING_STEPS;
        const c = { x: boss.x + Math.sin(a) * d, z: boss.z + Math.cos(a) * d };
        if (ringInRoom(probe, boss, c, opts.ringRadius, opts.bodyRadius)) return c;
      }
    }
  }
  return { x: boss.x, z: boss.z };
}

/** How far a body may be moved from `from` toward `to`: the farthest point of
 *  the straight line reached over clear floor, so a forced move never carries
 *  anyone into or past a wall. Stairs are walked (the rise is judged step by
 *  step); a sheer drop between tiers stops it like a wall does. `from` itself
 *  when it is boxed in. */
export function clearToward(probe: FloorProbe, from: Pt, to: Pt, r: number): Pt {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.5));
  let last: Pt = { x: from.x, z: from.z };
  let lift = probe.lift(from.x, from.z);
  for (let i = 1; i <= n; i++) {
    const p =
      i === n ? { x: to.x, z: to.z } : { x: from.x + (dx * i) / n, z: from.z + (dz * i) / n };
    const at = probe.lift(p.x, p.z);
    if (!probe.open(p.x, p.z, r) || Math.abs(at - lift) > STAIR_MAX_STEP_RISE) break;
    lift = at;
    last = p;
  }
  return last;
}

/** Most the floor may rise or drop over one half-yard step of a forced move:
 *  above any rift staircase's slope, below a sheer tier edge. */
const STAIR_MAX_STEP_RISE = 0.3;
/** The fallback ring's distances, as a share of its offset (farthest first). */
const DUEL_RING_FALLBACK_SHARES: readonly number[] = [1, 0.8, 0.6, 0.4, 0.2];
/** Most the duel ring's floor may rise or drop from the boss's. */
const DUEL_RING_MAX_RISE = 0.08;
/** Bearings tried round the boss for the duel ring. */
const DUEL_RING_STEPS = 16;
