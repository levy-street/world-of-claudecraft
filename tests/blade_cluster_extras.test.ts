import { describe, expect, it } from 'vitest';
import {
  BAND_TUFT,
  BAND_TUFTS,
  CARPET_TUFT,
  CARPET_TUFTS,
  clusterGeometry,
  mulberry32,
  tuftTriangles,
} from '../src/render/blade_grass';

describe('blade cluster extras (finer blades and a flower)', () => {
  it('leaves the shipped nine blades byte-identical when extras are on', () => {
    // The carpet's nine blades are built in two segments (CARPET_TUFT), so the
    // tuft they must match is the shipped two-segment one: same rolls, same
    // roots, same lean, vertex for vertex. The extras only ever come after.
    const stock = clusterGeometry(mulberry32(7), 2);
    const extras = clusterGeometry(mulberry32(7), 3, true);
    const a = stock.getAttribute('position').array as Float32Array;
    const b = extras.getAttribute('position').array as Float32Array;
    expect(b.length).toBeGreaterThan(a.length);
    expect(Array.from(b.slice(0, a.length))).toEqual(Array.from(a));
    expect(stock.getAttribute('aBladeKind')).toBeUndefined();
  });

  it('tags every vertex: shipped blades 0, extra blades 1, the flower 2', () => {
    const geo = clusterGeometry(mulberry32(7), 3, true);
    const kinds = Array.from(geo.getAttribute('aBladeKind').array as Float32Array);
    const shipped = clusterGeometry(mulberry32(7), 2).getAttribute('position').count;
    expect(kinds.slice(0, shipped).every((k) => k === 0)).toBe(true);
    expect(kinds.slice(shipped).some((k) => k === 1)).toBe(true);
    expect(kinds.filter((k) => k === 2).length).toBeGreaterThan(3);
    expect(kinds.length).toBe(geo.getAttribute('position').count);
  });

  it('holds a tuft to its triangle budget: 45 in the carpet, 21 in the band', () => {
    // Grass is the largest share of a frame's triangles, and it scales with
    // this number times every tuft in view. The shipped tuft is 45 (carpet)
    // and 27 (band); with extras the fine blades are built lighter than the
    // blades they stand among, and the band, never nearer than the carpet's
    // edge, carries lighter main blades too (CARPET_TUFT, BAND_TUFT).
    const tris = (geo: ReturnType<typeof clusterGeometry>) => (geo.index?.count ?? 0) / 3;
    expect(tris(clusterGeometry(mulberry32(7)))).toBe(45);
    expect(tris(clusterGeometry(mulberry32(7), 2))).toBe(27);
    expect(tris(clusterGeometry(mulberry32(7), 3, true))).toBe(45);
    expect(tris(clusterGeometry(mulberry32(7), 2, true))).toBe(21);
    expect(tuftTriangles(CARPET_TUFT)).toBe(45);
    expect(tuftTriangles(BAND_TUFT)).toBe(21);
  });

  it('holds each meadow detail to its budget: 45 and 21 full, 39 and 17 lighter', () => {
    // GFX.meadowDetail: 2 is the full meadow (the budgets above, and what a
    // call that names no detail builds), 1 the lighter one the High level
    // runs, with half the fine blades.
    const tris = (geo: ReturnType<typeof clusterGeometry>) => (geo.index?.count ?? 0) / 3;
    expect(tris(clusterGeometry(mulberry32(7), 3, true, 2))).toBe(45);
    expect(tris(clusterGeometry(mulberry32(7), 2, true, 2))).toBe(21);
    expect(tris(clusterGeometry(mulberry32(7), 3, true, 1))).toBe(39);
    expect(tris(clusterGeometry(mulberry32(7), 2, true, 1))).toBe(17);
    expect(tuftTriangles(CARPET_TUFTS[2])).toBe(45);
    expect(tuftTriangles(BAND_TUFTS[2])).toBe(21);
    expect(tuftTriangles(CARPET_TUFTS[1])).toBe(39);
    expect(tuftTriangles(BAND_TUFTS[1])).toBe(17);
    // the full shapes keep their names, and the lighter ones differ from them
    // in the fine blade count alone
    expect(CARPET_TUFTS[2]).toBe(CARPET_TUFT);
    expect(BAND_TUFTS[2]).toBe(BAND_TUFT);
    expect(CARPET_TUFTS[1]).toEqual({ ...CARPET_TUFT, extras: 6 });
    expect(BAND_TUFTS[1]).toEqual({ ...BAND_TUFT, extras: 4 });
    // without extras the detail is not read: the shipped tuft either way (the
    // ground bake and the cards build it)
    for (const segments of [3, 2] as const) {
      const shipped = clusterGeometry(mulberry32(7), segments);
      const named = clusterGeometry(mulberry32(7), segments, false, 1);
      expect(tris(named)).toBe(segments === 3 ? 45 : 27);
      expect(Array.from(named.getAttribute('position').array)).toEqual(
        Array.from(shipped.getAttribute('position').array),
      );
      expect(Array.from(named.index?.array ?? [])).toEqual(Array.from(shipped.index?.array ?? []));
    }
  });

  it('builds the lighter tuft from the full one: every other fine blade left out', () => {
    // The two meadow details must grow the SAME meadow: a detail 1 tuft is the
    // detail 2 tuft from the same seed with fine blades missing. Its nine main
    // blades and its flower are the full tuft's, and every fine blade it has
    // is one of the full tuft's, vertex for vertex. A lighter tuft that
    // re-rolled would move every blade when the graphics level changes.
    const attrs = ['position', 'color', 'aBladeSide', 'aBladeKind', 'aBladeAcross'] as const;
    type Geo = ReturnType<typeof clusterGeometry>;
    // one row a vertex, every attribute side by side
    const rows = (geo: Geo): number[][] => {
      const out: number[][] = [];
      for (let i = 0; i < geo.getAttribute('position').count; i++) {
        const row: number[] = [];
        for (const name of attrs) {
          const a = geo.getAttribute(name);
          for (let c = 0; c < a.itemSize; c++) row.push(a.getComponent(i, c));
        }
        out.push(row);
      }
      return out;
    };
    // a tuft's vertices by what they belong to: laid out main blades first,
    // then the fine blades (three vertices each, one triangle), the flower last
    const parts = (geo: Geo) => {
      const all = rows(geo);
      const kinds = Array.from(geo.getAttribute('aBladeKind').array as Float32Array);
      const main = kinds.filter((k) => k === 0).length;
      const fineVerts = kinds.filter((k) => k === 1).length;
      expect(kinds.slice(0, main).every((k) => k === 0)).toBe(true);
      expect(kinds.slice(main, main + fineVerts).every((k) => k === 1)).toBe(true);
      expect(fineVerts % 3).toBe(0);
      const fine: string[] = [];
      for (let v = main; v < main + fineVerts; v += 3) {
        fine.push(JSON.stringify(all.slice(v, v + 3)));
      }
      return { main: all.slice(0, main), fine, flower: all.slice(main + fineVerts) };
    };
    // every triangle as the three positions it joins, whatever its indices
    const triangles = (geo: Geo): string[] => {
      const pos = geo.getAttribute('position');
      const index = Array.from(geo.index?.array ?? []);
      const out: string[] = [];
      for (let t = 0; t < index.length; t += 3) {
        const corners = index.slice(t, t + 3);
        out.push(JSON.stringify(corners.map((i) => [pos.getX(i), pos.getY(i), pos.getZ(i)])));
      }
      return out;
    };
    for (const segments of [3, 2] as const) {
      const tufts = segments === 3 ? CARPET_TUFTS : BAND_TUFTS;
      for (const seed of [1, 7, 0x6b1a, 20261123]) {
        const rngFull = mulberry32(seed);
        const rngLight = mulberry32(seed);
        const fullGeo = clusterGeometry(rngFull, segments, true, 2);
        const lightGeo = clusterGeometry(rngLight, segments, true, 1);
        const label = `segments ${segments} seed ${seed}`;
        const full = parts(fullGeo);
        const light = parts(lightGeo);
        expect(light.main, `${label} main blades`).toEqual(full.main);
        expect(light.flower, `${label} flower`).toEqual(full.flower);
        expect(light.flower.length, label).toBe(tufts[1].petals + 1);
        expect(full.fine.length, label).toBe(tufts[2].extras);
        expect(light.fine.length, label).toBe(tufts[1].extras);
        // each fine blade it keeps is one of the full tuft's, and the ones it
        // keeps are every other one, the first included: a blade's place in
        // the fan is its number, so alternate blades still fan round the whole
        // tuft, where the first half alone would lean to one side of it
        const kept = light.fine.map((blade) => full.fine.indexOf(blade));
        expect(kept, `${label} kept fine blades`).toEqual(
          Array.from({ length: tufts[1].extras }, (_, i) => i * 2),
        );
        // triangles: nothing in the lighter tuft that the full one lacks
        const fullTriangles = new Set(triangles(fullGeo));
        const lightTriangles = triangles(lightGeo);
        expect(lightTriangles.length, label).toBe(tuftTriangles(tufts[1]));
        expect(new Set(lightTriangles).size, label).toBe(lightTriangles.length);
        expect(
          lightTriangles.every((triangle) => fullTriangles.has(triangle)),
          label,
        ).toBe(true);
        // and the rng is left where the full tuft leaves it
        expect(rngLight(), label).toBe(rngFull());
      }
    }
  });

  it('builds extras for the two-segment band tuft too', () => {
    const geo = clusterGeometry(mulberry32(3), 2, true);
    const kinds = Array.from(geo.getAttribute('aBladeKind').array as Float32Array);
    expect(kinds).toContain(1);
    expect(kinds).toContain(2);
  });

  it('marks each vertex across the blade: -1 and +1 edges, 0 at the tip spine', () => {
    const geo = clusterGeometry(mulberry32(7), 3, true);
    const across = Array.from(geo.getAttribute('aBladeAcross').array as Float32Array);
    expect(across.length).toBe(geo.getAttribute('position').count);
    expect(new Set(across)).toEqual(new Set([-1, 0, 1]));
  });

  it('keeps every cluster on the grey base-to-tip ramp the shader reads back', () => {
    // the painted meadow's warm tips live in the shader behind paintTip
    // (BLADE_COMB_GLSL), so the geometry stays grey for every look, the ground
    // bake and the card tufts alike; roots at 0.86, tips at 1.1
    for (const geo of [clusterGeometry(mulberry32(7)), clusterGeometry(mulberry32(7), 3, true)]) {
      const col = geo.getAttribute('color');
      const kind = geo.getAttribute('aBladeKind');
      const pos = geo.getAttribute('position');
      for (let i = 0; i < col.count; i++) {
        if (kind && kind.getX(i) > 1.5) continue; // the flower has its own colours
        expect(col.getX(i)).toBe(col.getY(i));
        expect(col.getY(i)).toBe(col.getZ(i));
        expect(col.getY(i)).toBeGreaterThanOrEqual(0.86 - 1e-6);
        expect(col.getY(i)).toBeLessThanOrEqual(1.1 + 1e-6);
        if (pos.getY(i) === 0) expect(col.getY(i)).toBeCloseTo(0.86, 6);
      }
    }
  });
});
