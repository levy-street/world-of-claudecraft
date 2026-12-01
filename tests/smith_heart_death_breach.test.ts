// The Masterless Strength's death cinematic, third pass (presentation only):
// the mountain over the Heart breaking open as real rock (thick chunks of
// varied size packed irregularly, cracks racing out before anything falls,
// chunks breaking from the middle out on the hole's own jagged edge and
// tumbling down, the rest left as the hole's rim), the torn crystal reading as
// a crisp gem rather than a white blob, and the last shot keeping the Heart's
// tall roots from standing behind the husk's silhouette.
import { describe, expect, it } from 'vitest';
import { heartRootFrame } from '../src/render/smith_heart/heart_room_kit_plan_core';
import {
  HEART_ROOT_RUN,
  heartBackdrop,
} from '../src/render/smith_heart_fx/final_death_backdrop_core';
import { DEATH_LAUNCH, deathCrystal } from '../src/render/smith_heart_fx/final_death_core';
import {
  DEATH_RENT,
  DEATH_RENT_CHUNKS,
  DEATH_RENT_JAG,
  DEATH_RENT_OPEN,
  DEATH_RENT_PIECE_LIFE,
  DEATH_RENT_R,
  type DeathRentChunkPlace,
  type DeathRentLook,
  deathRent,
  deathRentBreakAt,
  deathRentChunkAt,
  deathRentCrackReach,
  deathRentEdge,
  RENT_EDGE_GLSL,
} from '../src/render/smith_heart_fx/final_death_rent_core';
import {
  RENT_CHUNK_FRAG,
  RENT_SHELL_FRAG,
} from '../src/render/smith_heart_fx/final_death_rent_glsl';
import { HEART_ROOM, SMITH_HEART_VEINS } from '../src/sim/content/smith_heart_layout';

const place = (): DeathRentChunkPlace => ({ x: 0, y: 0, z: 0, scale: 0, turn: 0, falling: false });
const look = (): DeathRentLook => ({ deck: 0, open: 0, rim: 0, crack: 0, shaft: 0, dust: 0 });
const chunks = DEATH_RENT_CHUNKS.filter((c) => c.of < 0);
const grit = DEATH_RENT_CHUNKS.filter((c) => c.of >= 0);

describe('the mountain breaking open over the crystal', () => {
  it('is packed with thick chunks of varied size, never a regular tiling', () => {
    expect(chunks.length).toBeGreaterThanOrEqual(60);
    // Every chunk has real depth (side faces), the rim's hang deepest.
    for (const c of chunks) expect(c.d).toBeGreaterThanOrEqual(0.8);
    const widths = chunks.map((c) => c.w);
    expect(Math.max(...widths) / Math.min(...widths)).toBeGreaterThan(3);
    const deep = chunks.filter((c) => c.d > 3).length;
    expect(deep).toBeGreaterThan(5);
    // Irregular: the gaps to each chunk's nearest neighbour vary widely (a
    // tiling would hold them all alike).
    const near = chunks.map((c) =>
      Math.min(...chunks.filter((k) => k !== c).map((k) => Math.hypot(k.x - c.x, k.z - c.z))),
    );
    const mean = near.reduce((s, v) => s + v, 0) / near.length;
    const sd = Math.sqrt(near.reduce((s, v) => s + (v - mean) ** 2, 0) / near.length);
    expect(sd / mean).toBeGreaterThan(0.2);
  });

  it('cracks race out before a single chunk falls, then the middle breaks first', () => {
    const breaking = chunks.filter((c) => Number.isFinite(c.breakAt));
    expect(breaking.length).toBeGreaterThan(20);
    const first = Math.min(...breaking.map((c) => c.breakAt));
    expect(first).toBeGreaterThan(DEATH_RENT.crack);
    // The cracks have run most of the way out by the first break.
    expect(deathRentCrackReach(first)).toBeGreaterThan(DEATH_RENT_R * 0.6);
    // From the middle out: a nearer chunk never breaks after a farther one on
    // the same heading's edge share.
    const byShare = breaking
      .map((c) => ({
        share: Math.hypot(c.x, c.z) / deathRentEdge(Math.atan2(c.z, c.x)),
        t: c.breakAt,
      }))
      .sort((a, b) => a.share - b.share);
    for (let i = 1; i < byShare.length; i++)
      expect(byShare[i].t).toBeGreaterThanOrEqual(byShare[i - 1].t);
    // ...and all of them are gone by the launch, so the crystal flies through.
    for (const c of breaking) expect(c.breakAt).toBeLessThan(DEATH_LAUNCH);
  });

  it('breaks each chunk exactly when the jagged edge reaches it; the rest are the rim', () => {
    for (const c of chunks) {
      const r = Math.hypot(c.x, c.z);
      const a = Math.atan2(c.z, c.x);
      const finalEdge = deathRentEdge(a) * DEATH_RENT_R * DEATH_RENT_OPEN;
      if (Number.isFinite(c.breakAt)) expect(r).toBeLessThanOrEqual(finalEdge + 0.01);
      else expect(r).toBeGreaterThan(finalEdge - 0.5);
      expect(deathRentBreakAt(r, a)).toBe(c.breakAt);
    }
    const rim = chunks.filter((c) => !Number.isFinite(c.breakAt));
    expect(rim.length).toBeGreaterThan(20);
  });

  it('the hole is jagged, and the shell cuts it on the very same edge', () => {
    const e = Array.from({ length: 72 }, (_, i) => deathRentEdge((i / 72) * Math.PI * 2));
    expect(Math.max(...e) - Math.min(...e)).toBeGreaterThan(0.25);
    for (const j of DEATH_RENT_JAG) expect(RENT_EDGE_GLSL).toContain(`sin(${j.n.toFixed(1)} * a`);
    expect(RENT_SHELL_FRAG).toContain(RENT_EDGE_GLSL);
    expect(RENT_CHUNK_FRAG).toContain(RENT_EDGE_GLSL);
    // The shell is cracks over dark stone, never the old cell mosaic.
    expect(RENT_SHELL_FRAG).not.toMatch(/f2 - f1|voronoi/i);
  });

  it('a chunk hangs, trembles once the cracks reach it, then falls tumbling and is lost', () => {
    const c = chunks.find((k) => Number.isFinite(k.breakAt) && Math.hypot(k.x, k.z) > 8);
    expect(c).toBeDefined();
    if (!c) return;
    const seated = { ...deathRentChunkAt(c, DEATH_RENT.gather + 0.5, place()) };
    expect(seated.scale).toBe(1);
    expect(seated.falling).toBe(false);
    expect(seated.y).toBeLessThan(0);
    const a = { ...deathRentChunkAt(c, c.breakAt + 0.4, place()) };
    const b = { ...deathRentChunkAt(c, c.breakAt + 1.4, place()) };
    expect(a.falling).toBe(true);
    expect(b.y).toBeLessThan(a.y - 10);
    expect(b.turn).toBeGreaterThan(a.turn);
    expect(Math.hypot(b.x, b.z)).toBeGreaterThan(Math.hypot(a.x, a.z));
    expect(deathRentChunkAt(c, c.breakAt + DEATH_RENT_PIECE_LIFE, place()).scale).toBe(0);
    // Grit shows only once its chunk has broken.
    const g = grit.find((k) => k.of === DEATH_RENT_CHUNKS.indexOf(c));
    expect(g).toBeDefined();
    if (!g) return;
    expect(deathRentChunkAt(g, c.breakAt - 0.1, place()).scale).toBe(0);
    expect(deathRentChunkAt(g, g.breakAt + 0.3, place()).scale).toBeGreaterThan(0);
  });

  it('closes and fades after the scene, nothing left behind', () => {
    for (const c of DEATH_RENT_CHUNKS)
      expect(deathRentChunkAt(c, DEATH_RENT.gone, place()).scale).toBe(0);
    expect(deathRent(DEATH_RENT.gone, look()).deck).toBe(0);
    expect(deathRent(DEATH_RENT.close + 1.5, look()).open).toBeLessThan(DEATH_RENT_OPEN);
  });

  it('keeps every falloff off pow (no negative-base pow on any card)', () => {
    expect(RENT_SHELL_FRAG).not.toContain('pow(');
    expect(RENT_CHUNK_FRAG).not.toContain('pow(');
  });
});

describe('the torn crystal reads as a gem', () => {
  it('keeps its flare and halo low in flight, so its facets read', () => {
    for (let t = DEATH_LAUNCH; t < DEATH_LAUNCH + 1.5; t += 0.1) {
      const c = deathCrystal(t);
      expect(c.flare).toBeLessThan(0.3);
      expect(c.halo).toBeLessThan(14);
    }
  });
});

describe('the Heart roots the breach shots keep clear of the husk', () => {
  it('places the four roots in the world, sampled along their leaning run', () => {
    const b = heartBackdrop(1000, -500, 3, []);
    const n = HEART_ROOT_RUN.length;
    expect(b).toHaveLength(SMITH_HEART_VEINS.length * n);
    SMITH_HEART_VEINS.forEach((v, i) => {
      const r = heartRootFrame(v);
      // Its foot first, then out along the piece's outward (local -Z) run,
      // the way the drawn root leans as it climbs (its crest ~50 yd out).
      expect(b[i * n]).toEqual({ x: 1000 + r.x, y: 3, z: -500 + r.z });
      const crest = b[i * n + n - 1];
      const out = HEART_ROOT_RUN[n - 1];
      expect(crest.x).toBeCloseTo(1000 + r.x - Math.sin(r.rot) * out, 6);
      expect(crest.z).toBeCloseTo(-500 + r.z - Math.cos(r.rot) * out, 6);
      expect(out).toBeGreaterThanOrEqual(45);
    });
  });
});
