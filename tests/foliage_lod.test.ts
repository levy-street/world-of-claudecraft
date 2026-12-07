import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  type BucketWindowInput,
  bucketVisible,
  fogBlendAt,
  foliageDistanceScale,
  foliageFogLimit,
  IMPOSTOR_MIN_FOG_BLEND,
  LOD_HIGH,
  LOD_LOW,
  lodDistsFor,
  TREE_DETAIL_FAR_BY_TIER,
  treeDetailDistance,
} from '../src/render/foliage_lod';
import type { GfxTier } from '../src/render/gfx';
import { WORLD_MIN_Z } from '../src/sim/data';
import { generateDecorations } from '../src/sim/world';
import { WORLD_SEED } from '../src/sim/world_seed';

const TIERS: readonly GfxTier[] = ['low', 'medium', 'high', 'ultra', 'insane'];
// The tiers that actually reach LOD_BY_TIER: `low` is always leanFoliage, so it
// keeps LOD_LOW whole and none of the shared-row claims below apply to it.
const NON_LEAN_TIERS: readonly GfxTier[] = ['medium', 'high', 'ultra', 'insane'];

// The adaptive budget's foliage lever spans [0, 1]; the distance scale and the
// fog cull both derive from it, so tests must move them as the one dial they
// are. 0 is the starved floor (high-tier scale 0.72), 1 the rested ceiling.
const QUALITY_LEVELS = [0, 0.35, 0.5, 0.72, 1];
const WORST_SCALE = foliageDistanceScale(0, false);
const BEST_SCALE = foliageDistanceScale(1, false);

/** The live update() pairing of (distanceScale, fogLimit, detailFar) at one governor level. */
function detailAt(
  fog: { near: number; far: number },
  modelQuality: number,
  leanFoliage = false,
  tier: GfxTier = 'ultra',
): { detailFar: number; fogLimit: number } {
  const fogLimit = foliageFogLimit(fog.far, modelQuality);
  const base = lodDistsFor(leanFoliage, tier).treeDetailFar;
  const scale = foliageDistanceScale(modelQuality, leanFoliage);
  return { detailFar: treeDetailDistance(base, fog.near, fog.far, scale, fogLimit), fogLimit };
}

// The shipped per-biome fog, parsed from the renderer rather than restated here,
// so a new zone (or a widened view distance) is covered by these tests the day it
// lands instead of the day someone remembers to update a fixture. `far` may be a
// numeric literal OR the MAX_OUTDOOR_FOG_FAR constant (the open-sky realms), and
// the row-count pin below makes a silently unparseable row a failure, not a
// silently shrunken sweep.
// The fog presets moved out of renderer.ts into their own data module.
const presetsSrc = readFileSync(
  new URL('../src/render/outdoor_biome_presets.ts', import.meta.url),
  'utf8',
);

function maxOutdoorFogFar(): number {
  const src = readFileSync(new URL('../src/render/zone_streaming.ts', import.meta.url), 'utf8');
  const value = Number(/MAX_OUTDOOR_FOG_FAR = ([\d.]+)/.exec(src)?.[1]);
  expect(value, 'MAX_OUTDOOR_FOG_FAR not found in zone_streaming.ts').toBeGreaterThan(0);
  return value;
}

function shippedBiomeFog(): { biome: string; near: number; far: number }[] {
  const maxFar = maxOutdoorFogFar();
  // Anchored on the DECLARATION, not the first mention: `BIOME_FOG` is used
  // thousands of lines above the table it names, and an unanchored match started
  // there and ran to whichever `\n  };` came first. That terminator was the real
  // table's only by luck, and a class property closing earlier (a bound arrow
  // field) silently moved it in front of the table, leaving this sweep parsing a
  // 230 KB body with no fog row in it. `[^=]*` crosses the Record<...> type, whose
  // own brace is what kept the anchor off the declaration in the first place.
  const block = /export const BIOME_FOG[^=]*=\s*\{([\s\S]*?)\n\};/.exec(presetsSrc);
  expect(block, 'BIOME_FOG table not found in outdoor_biome_presets.ts').not.toBe(null);
  const body = (block as RegExpExecArray)[1];
  const rows = [...body.matchAll(/(\w+):\s*\{[^}]*near:\s*([\d.]+),\s*far:\s*([\w.]+)/g)].map(
    (m) => ({
      biome: m[1],
      near: Number(m[2]),
      far: m[3] === 'MAX_OUTDOOR_FOG_FAR' ? maxFar : Number(m[3]),
    }),
  );
  const declaredRows = body.match(/\w+:\s*\{\s*color:/g) ?? [];
  expect(rows.length, 'a BIOME_FOG row failed to parse').toBe(declaredRows.length);
  expect(rows.length, 'parsed no fog rows out of BIOME_FOG').toBeGreaterThan(3);
  for (const r of rows) {
    expect(Number.isFinite(r.near) && Number.isFinite(r.far), `row ${r.biome}`).toBe(true);
  }
  return rows;
}

// The one preset the lean tier ever sees: outdoorFogPreset() returns LOW_FOG on
// the low tier, so the lean sweep runs against it rather than the biome table.
function shippedLowFog(): { biome: string; near: number; far: number } {
  const m = /LOW_FOG = \{ color: \w+, near: ([\d.]+), far: ([\d.]+) \}/.exec(presetsSrc);
  expect(m, 'LOW_FOG preset not found in outdoor_biome_presets.ts').not.toBe(null);
  const [, near, far] = m as RegExpExecArray;
  return { biome: 'low-tier', near: Number(near), far: Number(far) };
}

const FOG_ROWS = shippedBiomeFog();
const fogOf = (biome: string): { near: number; far: number } => {
  const row = FOG_ROWS.find((r) => r.biome === biome);
  expect(row, `no shipped fog row for ${biome}`).toBeDefined();
  return row as { near: number; far: number };
};

function windowFor(over: Partial<BucketWindowInput> & { centerDist: number }): BucketWindowInput {
  return {
    radius: 0,
    distanceScale: BEST_SCALE,
    detailFar: 300,
    revealScale: 1,
    fogLimit: Number.POSITIVE_INFINITY,
    ...over,
  };
}
// The two buckets a species places over the SAME trees: the real GLB model
// inside the detail radius, the baked sprite impostor outside it.
const realTrees = (centerDist: number, over: Partial<BucketWindowInput> = {}) =>
  windowFor({ centerDist, maxAtDetail: true, ...over });
const impostors = (centerDist: number, over: Partial<BucketWindowInput> = {}) =>
  windowFor({ centerDist, minAtDetail: true, ...over });

// treeDetailDistance is the LEAN arm's law now (the sprite arm follows the
// budget: spriteSwapDistance, pinned in tests/foliage_impostor_core.test.ts).
// On lean there is nothing past the boundary at all, so the blend law is what
// keeps the forest from visibly ENDING in clear air; the sweep runs the whole
// shipped preset table through it because the function must hold for any fog
// pair it could ever be fed.
describe('foliage LOD: the lean-arm treeline never ends in clear air', () => {
  const qualityCases = [
    ...FOG_ROWS.flatMap((fog) => QUALITY_LEVELS.map((q) => ({ ...fog, q, lean: false }))),
    ...QUALITY_LEVELS.map((q) => ({ ...shippedLowFog(), q, lean: true })),
  ];

  it.each(qualityCases)(
    'biome $biome at quality $q (lean $lean): swap under heavy fog, never past the cull',
    ({ near, far, q, lean }) => {
      const { detailFar, fogLimit } = detailAt({ near, far }, q, lean);
      // Real trees must never be drawn past the line the fog cull drops them at.
      expect(detailFar).toBeLessThanOrEqual(fogLimit);
      // A starved budget can never drag the swap into clear air: the floor (or,
      // when even the floor is culled, the cull line itself) always holds.
      const fogFloor = near + IMPOSTOR_MIN_FOG_BLEND * (far - near);
      expect(detailFar).toBeGreaterThanOrEqual(Math.min(fogFloor, fogLimit));
      // Where an impostor band exists at all, it starts inside the murk.
      if (detailFar < fogLimit) {
        expect(fogBlendAt(detailFar, near, far)).toBeGreaterThanOrEqual(
          IMPOSTOR_MIN_FOG_BLEND - 1e-9,
        );
      }
    },
  );

  it('holds for every per-tier base, since a session with no sprites still takes one', () => {
    // The sprite verdict is standardMaterials && !leanFoliage &&
    // !constrainedMemory (far_terrain_core.ts farFieldPolicy), so an ordinary
    // constrained-memory phone or tablet resolving to medium or high is NOT
    // leanFoliage and still has no impostors: it takes a row of
    // TREE_DETAIL_FAR_BY_TIER and then runs THIS law. The per-tier table is
    // safe there only because the safety lives in the law: whatever base it
    // is handed, the blend floor still owns the boundary.
    for (const tier of NON_LEAN_TIERS) {
      for (const { biome, near, far } of FOG_ROWS) {
        for (const q of QUALITY_LEVELS) {
          const { detailFar, fogLimit } = detailAt({ near, far }, q, false, tier);
          const label = `${tier} ${biome} q${q}`;
          expect(detailFar, label).toBeLessThanOrEqual(fogLimit);
          const fogFloor = near + IMPOSTOR_MIN_FOG_BLEND * (far - near);
          expect(detailFar, label).toBeGreaterThanOrEqual(Math.min(fogFloor, fogLimit));
          if (detailFar < fogLimit) {
            expect(fogBlendAt(detailFar, near, far), label).toBeGreaterThanOrEqual(
              IMPOSTOR_MIN_FOG_BLEND - 1e-9,
            );
          }
        }
      }
    }
  });

  it('regression: a build-time 300u boundary ended the treeline half-clear in long-fog zones', () => {
    // This is the reported bug, not the fix's own arithmetic. The open-sky Vale
    // runs to MAX_OUTDOOR_FOG_FAR; a flat 300u boundary sits far short of its
    // fog floor, i.e. the forest visibly stops. Revert treeDetailDistance to a
    // constant and this fails.
    const vale = fogOf('vale');
    expect(fogBlendAt(300, vale.near, vale.far)).toBeLessThan(IMPOSTOR_MIN_FOG_BLEND);

    const { detailFar: fixed } = detailAt(vale, 1);
    expect(fixed).toBeGreaterThan(LOD_HIGH.treeDetailFar);
    expect(fogBlendAt(fixed, vale.near, vale.far)).toBeGreaterThanOrEqual(IMPOSTOR_MIN_FOG_BLEND);
  });

  it('a starved frame budget cannot drag the treeline toward the camera', () => {
    // The budget dips while assets decode and shaders compile; the detail
    // radius must not march in with it (300 * 0.72 = 216u) on the arm where
    // nothing stands past the boundary. In the shipped Vale the floor sits
    // inside the cull at every quality, so starved and rested must land on
    // the same fog-floor boundary.
    const vale = fogOf('vale');
    const starved = detailAt(vale, 0);
    const rested = detailAt(vale, 1);

    // (Since the blend law went to nine tenths, 2026-11-24, the floor sits past
    // the STARVED cull, 0.78 of the wall: a rested frame ends its trees on the
    // floor, and a starved one retreats only as far as the cull itself, which
    // is still deeper in the fog than the old seven-tenths floor ever was.)
    expect(starved.detailFar).toBeGreaterThan(LOD_HIGH.treeDetailFar * WORST_SCALE);
    expect(rested.detailFar).toBe(vale.near + IMPOSTOR_MIN_FOG_BLEND * (vale.far - vale.near));
    expect(starved.detailFar).toBe(starved.fogLimit);
    expect(starved.detailFar).toBeGreaterThan(vale.near + 0.7 * (vale.far - vale.near));
  });

  it('short-fog realms retreat the boundary to the fog floor', () => {
    // The marsh closes at 165u while the budgeted radius is 216-300u, so the
    // boundary used to land past the fog cull at EVERY governor level and real
    // trees were drawn right up to the line that culled them (measured live:
    // core 1.36M triangles past any use).
    const marsh = fogOf('marsh');
    const floor = marsh.near + IMPOSTOR_MIN_FOG_BLEND * (marsh.far - marsh.near);

    // At full quality the trees end on the floor, inside the cull; as the
    // budget trims the cull under the floor they end on the cull, never past it.
    const rested = detailAt(marsh, 1);
    expect(rested.detailFar).toBe(floor);
    expect(rested.detailFar).toBeLessThan(rested.fogLimit);
    for (const q of [0.5, 0.72, 1]) {
      const { detailFar, fogLimit } = detailAt(marsh, q);
      expect(detailFar, `quality ${q}`).toBe(Math.min(floor, fogLimit));
    }
    // At the starved floor the cull line sits under the fog floor: no band, and
    // real trees run to the cull rather than past it.
    const starved = detailAt(marsh, 0);
    expect(starved.detailFar).toBe(starved.fogLimit);
  });

  it('the cave keeps its boundary cheap AND inside the cull', () => {
    // Pre-fix pin: best-scale cave detail was the flat 300u constant, far past
    // its own fog wall. The retreat rule pulls it to the fog floor, which is
    // BOTH cheaper than the old constant and inside the cull.
    const cave = fogOf('cave');
    const floor = cave.near + IMPOSTOR_MIN_FOG_BLEND * (cave.far - cave.near);
    for (const q of QUALITY_LEVELS) {
      const { detailFar, fogLimit } = detailAt(cave, q);
      expect(detailFar).toBe(Math.min(floor, fogLimit));
      expect(detailFar).toBeLessThanOrEqual(300);
    }
  });

  it('a residency fog wall never pulls the boundary toward the camera', () => {
    // The streaming clamp can pin the LIVE fog at a 45u wall while the zone
    // builds. The boundary reads the ATMOSPHERIC fog (the update() contract),
    // so during the wall it parks ON the live cull: real trees to the wall,
    // nothing missing a few strides from the camera. Feeding it the clamped
    // pair instead would retreat it to ~39u; this pins the split.
    const garden = fogOf('garden');
    for (const q of QUALITY_LEVELS) {
      const liveCull = foliageFogLimit(45, q);
      const detailFar = treeDetailDistance(
        LOD_HIGH.treeDetailFar,
        garden.near,
        garden.far,
        foliageDistanceScale(q, false),
        liveCull,
      );
      expect(detailFar).toBe(liveCull);
      expect(liveCull).toBeLessThanOrEqual(45);
    }
  });

  it('a malformed near-past-far pair still cannot push trees past the cull', () => {
    // Defense in depth for the degenerate arm: with fogFar <= fogNear the fog
    // arithmetic is meaningless, and the budgeted radius must still respect
    // the cull. Pre-fix this returned the raw 300u budget.
    expect(treeDetailDistance(300, 175, 45, 1, foliageFogLimit(45, 1))).toBe(45);
  });
});

describe('foliage LOD: the governor formulas are pinned', () => {
  it('distance scale endpoints', () => {
    expect([
      foliageDistanceScale(0, false),
      foliageDistanceScale(1, false),
      foliageDistanceScale(0, true),
      foliageDistanceScale(1, true),
    ]).toEqual([0.72, 1, 0.56, 1]);
  });

  it('fog limit endpoints', () => {
    expect(foliageFogLimit(100, 0)).toBe(78);
    expect(foliageFogLimit(100, 1)).toBe(100);
  });

  it('the blend law constant', () => {
    // Every impostor guarantee above is relative to this; a silent relaxation
    // (0.7 -> 0.75 passed every relative test) must not slip through. Raised
    // to 0.9 on 2026-11-24 on the maintainer's word: with no sprites behind
    // them, trees ending at seven tenths fog popped in and out in plain view.
    expect(IMPOSTOR_MIN_FOG_BLEND).toBe(0.9);
  });
});

describe('foliage LOD: the real-model and impostor windows cover the world', () => {
  const detailFar = 368; // the Vale's fog-derived swap

  it('every distance is covered; the two overlap exactly while a bucket straddles the swap', () => {
    for (const radius of [0, 60, 120]) {
      for (let d = radius; d <= 900; d += 7) {
        const drawn = [
          realTrees(d, { detailFar, radius }),
          impostors(d, { detailFar, radius }),
        ].filter(bucketVisible).length;
        // A bucket overlapping the swap draws both meshes and the
        // per-instance shader windows (foliage_collapse.ts) split its trees
        // exactly; everywhere else exactly one mesh draws. 0 is a hole in
        // the forest; 2 outside the straddle is a double-drawn tree.
        const straddles = d - radius < detailFar && d + radius >= detailFar;
        expect(drawn, `radius ${radius}, distance ${d}`).toBe(straddles ? 2 : 1);
      }
    }
  });

  it('a zero-depth bucket keeps the exact one-LOD partition', () => {
    for (let d = 0; d <= 900; d += 7) {
      const drawn = [realTrees(d, { detailFar }), impostors(d, { detailFar })].filter(
        bucketVisible,
      ).length;
      expect(drawn, `distance ${d}`).toBe(1);
    }
  });

  it('a bucket you are standing at the edge of still draws real trees', () => {
    // Buckets are 240u deep. Keyed on the bucket CENTER, a bucket whose near edge
    // is right under the player could already have flipped to cones. Keyed on the
    // near edge, it cannot.
    const radius = 120;
    const straddling = detailFar + 60; // center past the swap, near edge well inside
    expect(bucketVisible(realTrees(straddling, { detailFar, radius }))).toBe(true);
    // its far half already belongs to the impostor mesh (instances inside the
    // swap collapse in the shader), so the same bucket draws impostors too
    expect(bucketVisible(impostors(straddling, { detailFar, radius }))).toBe(true);

    const wellPast = detailFar + radius + 1; // the whole bucket is past the swap
    expect(bucketVisible(realTrees(wellPast, { detailFar, radius }))).toBe(false);
    expect(bucketVisible(impostors(wellPast, { detailFar, radius }))).toBe(true);

    const wellInside = detailFar - radius - 1; // the whole bucket is inside it
    expect(bucketVisible(realTrees(wellInside, { detailFar, radius }))).toBe(true);
    expect(bucketVisible(impostors(wellInside, { detailFar, radius }))).toBe(false);
  });

  it('a bucket whose far edge sits exactly on the swap still draws impostors', () => {
    // The impostor arm is a strict <: an instance AT detailFar belongs to the
    // impostor window ([treeMax, fogCull) includes its lower bound), so the
    // bucket that could hold it must not be culled. <= here would drop that
    // tree from both meshes.
    const radius = 120;
    const detailFar = 368;
    const onBoundary = detailFar - radius; // far edge == detailFar exactly
    expect(bucketVisible(impostors(onBoundary, { detailFar, radius }))).toBe(true);
    expect(bucketVisible(impostors(onBoundary - 1, { detailFar, radius }))).toBe(false);
  });

  it('the near-fill half still culls its real geometry at its own cap', () => {
    // Half of each species keeps a tighter real-geometry cap to keep the far
    // field cheap. (On the sprite arm those trees carry on as sprites in the
    // bucket's shared impostor mesh, whose row has no such cap.)
    const fill = LOD_HIGH.treeFillFar; // 310, inside this detailFar of 368
    const nearFillTrees = (d: number) => realTrees(d, { detailFar, maxDist: fill });
    expect(bucketVisible(nearFillTrees(fill - 1))).toBe(true);
    expect(bucketVisible(nearFillTrees(fill + 1))).toBe(false);
  });

  it('buckets behind the fog wall are dropped whichever LOD they are', () => {
    const fogLimit = 400;
    expect(bucketVisible(impostors(500, { detailFar, fogLimit }))).toBe(false);
    expect(bucketVisible(realTrees(500, { detailFar, fogLimit }))).toBe(false);
    expect(bucketVisible(impostors(380, { detailFar, fogLimit }))).toBe(true);
  });

  it('a cost cap cuts on the bucket CENTER, not its near edge', () => {
    // Buckets are ~240u deep. The density/rock/dressing caps exist to cut
    // triangles, so measuring them from the near edge would keep every bucket
    // alive for another half-bucket past its cap: measured live in the Vale, that
    // one slip took foliage from ~1.0M to ~4.6M triangles a frame. Only the
    // detail swap gets the near-edge treatment.
    const radius = 120;
    const cap = LOD_HIGH.treeFillFar; // 310
    const pastCap = windowFor({
      centerDist: cap + 20, // center is past the cap...
      radius, // ...but the near edge (410 - 120 = 190) is well inside it
      maxDist: cap,
      detailFar: 368,
    });
    expect(bucketVisible(pastCap)).toBe(false);
    expect(bucketVisible({ ...pastCap, centerDist: cap - 20 })).toBe(true);
  });

  it('the budget still scales build-time bounds, just not the fog-derived one', () => {
    // A plain numeric bound (rocks, dressing, the near-fill cull) keeps shrinking
    // under load, which is the budget's whole point. rockFar 360 at half budget
    // is 180, so a rock bucket at 200u is culled.
    const rock = windowFor({ centerDist: 200, maxDist: LOD_HIGH.rockFar, distanceScale: 0.5 });
    expect(bucketVisible(rock)).toBe(false);
    expect(bucketVisible({ ...rock, distanceScale: 1 })).toBe(true);
  });
});

describe('foliage LOD: the lean rock/dressing caps measure from the near edge', () => {
  // Issue #3525 and the "invisible rocks on Low at certain angles" report.
  // Buckets are half the world wide, so a rock a stride from the player can
  // sit in a bucket whose CENTER is past the lean rock cap; keyed on the
  // camera-to-center distance the whole slab (that rock included) dropped
  // out as the camera orbited, while its collider still blocked movement.
  const cap = LOD_LOW.rockFar; // 190
  const leanScale = foliageDistanceScale(1, true); // 1 at a rested budget
  // A halves-era lean rock slab (the out-radius case: its near edge can sit under
  // the player). The lean tier now buckets on a BUCKET_DEPTH grid, whose widest
  // shipped rock slab is about 187 yd (see the world-data sweep below).
  const radius = 290;
  const leanRocks = (centerDist: number, over: Partial<BucketWindowInput> = {}) =>
    windowFor({ centerDist, radius, maxDist: cap, distanceScale: leanScale, ...over });

  it('regression: the center rule hid a slab whose near edge is under the player', () => {
    // Center 200u off, near edge 90u INSIDE the cap (200 - 290 < 0: the
    // player is standing in the slab). The old rule culls it outright.
    expect(bucketVisible(leanRocks(200))).toBe(false);
    expect(bucketVisible(leanRocks(200, { maxNearEdge: true }))).toBe(true);
  });

  it('a camera orbit no longer flips a slab the player stands in', () => {
    // A third-person orbit moves the camera ~10u around the player. With the
    // center 185u off that crossed the 190u cap on one side of the orbit.
    for (const orbit of [-10, 0, 10]) {
      expect(bucketVisible(leanRocks(185 + orbit, { maxNearEdge: true }))).toBe(true);
    }
    expect(bucketVisible(leanRocks(185 - 10))).toBe(true);
    expect(bucketVisible(leanRocks(185 + 10))).toBe(false); // the old flicker
  });

  it('still culls the slab once its NEAREST instance is past the cap', () => {
    expect(bucketVisible(leanRocks(cap + radius - 1, { maxNearEdge: true }))).toBe(true);
    expect(bucketVisible(leanRocks(cap + radius, { maxNearEdge: true }))).toBe(false);
  });

  it('the budget still shrinks the near-edge cap', () => {
    const starved = foliageDistanceScale(0, true); // 0.56: cap 106.4
    const d = cap * starved + radius; // near edge on the starved cap
    expect(bucketVisible(leanRocks(d + 1, { maxNearEdge: true, distanceScale: starved }))).toBe(
      false,
    );
    expect(bucketVisible(leanRocks(d - 1, { maxNearEdge: true, distanceScale: starved }))).toBe(
      true,
    );
  });

  it('the min cap and the detail arms are untouched by maxNearEdge', () => {
    // maxNearEdge only re-keys the numeric MAX probe.
    const w = realTrees(400, { radius, detailFar: 300, maxNearEdge: true, minDist: 50 });
    expect(bucketVisible(w)).toBe(true); // near edge 110 < detailFar
    expect(bucketVisible({ ...w, centerDist: 40 })).toBe(false); // center under minDist
    expect(bucketVisible({ ...w, centerDist: 300 + radius })).toBe(false); // whole slab past swap
  });

  it('the shipped world really has lean rock slabs deep enough for the centre rule to hide', () => {
    // Re-bucket the live decorations the way buildTrees() does on the LEAN tier
    // (the tier this cap belongs to) and show the gap is real: a boulder on a
    // slab's near edge sits inside the cap while the slab's centre is past it,
    // for every camera-to-centre distance in the (cap, cap + radius) band.
    // Parsed from the renderer so a re-bucketing that closes the gap by itself
    // retires this pin honestly. Since 28539d3de5c the lean tier buckets on a
    // BUCKET_DEPTH grid (no longer two half-world columns), so no lean rock slab
    // out-radiuses the cap any more (widest about 187 yd against 190), but most
    // still hide a band more than half the cap deep; the bucket bounds moved
    // into foliageSpotsBounds (foliage_tree_sculpt.ts) with the genshin merge
    // (e10ecc2aef8).
    const foliageSrc = readFileSync(new URL('../src/render/foliage.ts', import.meta.url), 'utf8');
    const sculptSrc = readFileSync(
      new URL('../src/render/foliage_tree_sculpt.ts', import.meta.url),
      'utf8',
    );
    const depth = Number(/const BUCKET_DEPTH = (\d+)/.exec(foliageSrc)?.[1]);
    const margin = Number(
      /foliageSpotsBounds\(items, (\d+)\); \/\/ canopy margin/.exec(foliageSrc)?.[1],
    );
    expect(depth).toBeGreaterThan(0);
    expect(margin).toBeGreaterThan(0);
    // The two rules this sweep re-derives, pinned where they live.
    expect(foliageSrc).toContain(
      'const col = GFX.leanFoliage ? Math.floor(d.x / BUCKET_DEPTH) : d.x < 0 ? 0 : 1;',
    );
    expect(sculptSrc).toContain('radius: Math.hypot(maxX - minX, maxZ - minZ) / 2 + margin,');
    const bounds = new Map<
      string,
      { minX: number; maxX: number; minZ: number; maxZ: number; rocks: number }
    >();
    for (const d of generateDecorations(WORLD_SEED)) {
      const key = `${Math.floor((d.z - WORLD_MIN_Z) / depth)}:${Math.floor(d.x / depth)}`;
      let b = bounds.get(key);
      if (!b) {
        b = { minX: d.x, maxX: d.x, minZ: d.z, maxZ: d.z, rocks: 0 };
        bounds.set(key, b);
      }
      b.minX = Math.min(b.minX, d.x);
      b.maxX = Math.max(b.maxX, d.x);
      b.minZ = Math.min(b.minZ, d.z);
      b.maxZ = Math.max(b.maxZ, d.z);
      if (d.kind === 'rock') b.rocks++;
    }
    const radii = [...bounds.values()]
      .filter((b) => b.rocks > 0)
      .map((b) => Math.hypot(b.maxX - b.minX, b.maxZ - b.minZ) / 2 + margin);
    expect(radii.length).toBeGreaterThan(0);
    const widest = Math.max(...radii);
    // Most lean rock slabs hide a band more than half the rested cap deep: the
    // centre rule drops a near-edge boulder from a camera anywhere in it.
    const deep = radii.filter((r) => r > (cap * leanScale) / 2).length;
    expect(deep / radii.length).toBeGreaterThan(0.5);
    const camToCenter = cap * leanScale + 1;
    expect(bucketVisible(leanRocks(camToCenter, { radius: widest }))).toBe(false);
    expect(bucketVisible(leanRocks(camToCenter, { radius: widest, maxNearEdge: true }))).toBe(true);
  });
});

describe('foliage LOD: the shadow clones no longer take this window', () => {
  // They key on the key light's own orthographic shadow volume instead
  // (src/render/foliage_shadow_core.ts, tests/foliage_shadow_core.test.ts).
  // Nothing here may grow a shadow-specific arm again: the near-edge probe this
  // module briefly carried for them inflated their kept radius by a bucket
  // bounding radius, ~290u on the shipped ~500x240u slabs.
  const lodSrc = readFileSync(new URL('../src/render/foliage_lod.ts', import.meta.url), 'utf8');

  it('keeps bucketVisible camera-keyed on the bucket centre by default', () => {
    // The near-edge probe is an explicit per-row opt-in (maxNearEdge, for the
    // rows whose vertex shader collapses instances past the same cap); no row
    // gets it by default and no shadow-specific arm exists.
    expect(lodSrc).not.toContain('maxFromNearEdge');
    expect(lodSrc).toContain('const maxProbe = w.maxNearEdge ? nearEdge : w.centerDist;');
    expect(lodSrc).toContain('if (w.centerDist < minCap || maxProbe >= maxCap) return false;');
  });

  it('routes the shadow rows to the light-volume core', () => {
    const foliageSrc = readFileSync(new URL('../src/render/foliage.ts', import.meta.url), 'utf8');
    expect(foliageSrc).toContain("from './foliage_shadow_core'");
    expect(foliageSrc).toContain('shadowRowVisible(');
  });
});

describe('foliage LOD: sprite rows (the merged per-bucket impostor meshes)', () => {
  const spriteRow = (centerDist: number, over: Partial<BucketWindowInput> = {}) =>
    windowFor({
      centerDist,
      minAtDetail: true,
      spriteRow: true,
      detailFar: 300,
      swapFade: 24,
      fogLimit: 546,
      spriteFar: 700,
      ...over,
    });

  it('comes alive at the earliest jittered handoff, radius aware', () => {
    const radius = 120;
    // nearest instance a bucket could hold sits at centerDist + radius; the
    // earliest handoff any instance can take is detailFar - swapFade
    expect(bucketVisible(spriteRow(300 - 24 - radius, { radius }))).toBe(true);
    expect(bucketVisible(spriteRow(300 - 24 - radius - 1, { radius }))).toBe(false);
  });

  it('dies at the LIVE fog wall, not the model-quality-trimmed foliage cull', () => {
    // fogLimit here is 546 (the mq trim of a 700 wall); a sprite is 2
    // triangles, so trimming it before the fog swallows it saves nothing and
    // pops the picture. The row must survive to the wall itself.
    expect(bucketVisible(spriteRow(600))).toBe(true);
    expect(bucketVisible(spriteRow(701))).toBe(false);
  });

  it('rock and dress rows key on their own swap via detailFar', () => {
    // The caller passes the row's category swap in detailFar; a rock bucket
    // whose center is inside the rock swap but whose far half is beyond it
    // must stay alive for its sprites.
    const radius = 120;
    expect(bucketVisible(spriteRow(345.6 - 24 - radius, { detailFar: 345.6, radius }))).toBe(true);
    expect(bucketVisible(spriteRow(345.6 - 24 - radius - 1, { detailFar: 345.6, radius }))).toBe(
      false,
    );
  });

  it('legacy rows are unaffected by the sprite fields', () => {
    // A lean-arm row (spriteRow unset) keeps the plain minAtDetail and the
    // trimmed fog cull, even when the shared input object carries sprite
    // values from a previous iteration.
    const legacy = windowFor({
      centerDist: 600,
      minAtDetail: true,
      detailFar: 300,
      fogLimit: 546,
      swapFade: 24,
      spriteFar: 700,
    });
    expect(bucketVisible(legacy)).toBe(false); // near edge 600 >= fogLimit 546
    expect(bucketVisible({ ...legacy, centerDist: 500 })).toBe(true);
  });
});

describe('foliage LOD: tiers and purity', () => {
  it('hands every lean session its own, tighter table whatever the tier says', () => {
    for (const tier of TIERS) expect(lodDistsFor(true, tier)).toBe(LOD_LOW);
    expect(lodDistsFor(false, 'ultra')).toBe(LOD_HIGH);
    expect(lodDistsFor(false, 'insane')).toBe(LOD_HIGH);
    expect(LOD_LOW.treeDetailFar).toBeLessThan(LOD_HIGH.treeDetailFar);
  });

  it('spreads the authored real-model radius across the non-lean tiers', () => {
    expect(TIERS.map((tier) => lodDistsFor(false, tier).treeDetailFar)).toEqual([
      LOD_LOW.treeDetailFar,
      190,
      230,
      300,
      300,
    ]);
    // Only the handoff radius moves: every other row of the table is shared,
    // so nothing about bark, dressing, rocks or the near-fill cap re-tiers.
    for (const tier of NON_LEAN_TIERS) {
      const { barkFar, dressFar, rockFar, treeFillFar } = lodDistsFor(false, tier);
      expect({ barkFar, dressFar, rockFar, treeFillFar }, tier).toEqual({
        barkFar: LOD_HIGH.barkFar,
        dressFar: LOD_HIGH.dressFar,
        rockFar: LOD_HIGH.rockFar,
        treeFillFar: LOD_HIGH.treeFillFar,
      });
    }
    // Monotone: a tier never draws real geometry further than the one above it.
    const bases = NON_LEAN_TIERS.map((tier) => TREE_DETAIL_FAR_BY_TIER[tier]);
    for (let i = 1; i < bases.length; i++) expect(bases[i]).toBeGreaterThanOrEqual(bases[i - 1]);
    // The near-fill cap must still sit above the handoff on every tier, or a
    // near-fill tree would die at its bucket cap before its sprite took over
    // (the invariant spriteSwapDistance's closing note depends on).
    for (const tier of NON_LEAN_TIERS) {
      const d = lodDistsFor(false, tier);
      expect(d.treeDetailFar, tier).toBeLessThan(d.treeFillFar);
    }
  });

  it('stays a pure decision module: no Three, no sim, no runtime import at all', () => {
    const src = readFileSync(new URL('../src/render/foliage_lod.ts', import.meta.url), 'utf8');
    // The GfxTier import is `import type`, erased at build, so this module
    // still pulls nothing in at runtime. Any VALUE import would.
    const imports = [...src.matchAll(/^import\b[^\n]*/gm)].map((m) => m[0]);
    expect(imports).toEqual(["import type { GfxTier } from './gfx';"]);
  });
});
