import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { IMPOSTOR_ROW_BUDGET } from '../src/render/foliage_impostor_core';
import {
  groundTooSteepForTree,
  TREE_MAX_GROUND_SLOPE,
  TREE_SPECIES,
  TREE_SPECIES_KEYS,
  treeSpeciesFor,
  treeSpeciesUrls,
  WOC_BLOOM_TINTS,
  WOC_BROAD_LEAF,
  WOC_BUSH_LEAF,
  WOC_BUSH_URLS,
  WOC_GIANT_TREE_SINK,
  WOC_GREAT_TREE_URLS,
  WOC_NEEDLE_LEAF,
  WOC_SNOW_LEAF,
  WOC_SNOW_TREE_URLS,
  WOC_SPIRE_LEAF,
  WOC_TREE_MAT_POLICY,
  WOC_TREE_SINK,
  WOC_TREE_URLS,
  wocBushColor,
  wocLeafColor,
  wocLeafHex,
} from '../src/render/woc_trees_core';
import type { BiomeId } from '../src/sim/types';

describe("the world's own trees", () => {
  it('ships every variant it names', () => {
    const all = Object.values(WOC_TREE_URLS).flat();
    expect(all).toHaveLength(23);
    expect(new Set(all).size).toBe(23);
    for (const url of all) expect(existsSync(`public/${url}`), url).toBe(true);
    for (const url of Object.values(WOC_GREAT_TREE_URLS)) {
      expect(existsSync(`public${url}`), url).toBe(true);
    }
  });

  it('stands every tree a little into the ground, the wide-rooted giants deeper', () => {
    // grass laps over the outer edge of the roots; the flare itself stays in view
    expect(WOC_TREE_SINK).toBeGreaterThan(0.3);
    expect(WOC_TREE_SINK).toBeLessThan(0.6);
    expect(WOC_GIANT_TREE_SINK).toBeGreaterThan(WOC_TREE_SINK);
    expect(WOC_GIANT_TREE_SINK).toBeLessThan(0.9);
    for (const key of ['oakheart', 'kapok', 'colossus'] as const) {
      expect(TREE_SPECIES[key].sink).toBe(WOC_GIANT_TREE_SINK);
    }
  });

  it('draws no tree on the side of a cliff', () => {
    // level ground and an ordinary hillside keep their trees; a mountain face does not
    expect(groundTooSteepForTree(0, 0, 1.5)).toBe(false);
    expect(groundTooSteepForTree(1.2, 0.6, 1.5)).toBe(false); // about 24 degrees
    expect(groundTooSteepForTree(3, 0, 1.5)).toBe(true); // 45 degrees
    expect(groundTooSteepForTree(2, 2, 1.5)).toBe(true);
    expect(TREE_MAX_GROUND_SLOPE).toBeGreaterThan(0.5);
    expect(TREE_MAX_GROUND_SLOPE).toBeLessThan(0.75);
  });

  it('names a landmark giant for every zone that stands one', () => {
    // the Palmreach's banyans, the night elders and the Wraithwood's giants, the
    // Evergarden's specimen oaks, and the Eldershine's town oak
    expect(Object.keys(WOC_GREAT_TREE_URLS).sort()).toEqual(['colossus', 'kapok', 'oak', 'town']);
  });

  it("ships the snow-capped variants, each borrowing a plain model's far sprite row", () => {
    // the atlas is full at 23 tree rows, so a snow-capped tree takes none of its own
    const plain = new Set(Object.values(WOC_TREE_URLS).flat());
    for (const key of ['pineSnow', 'oakSnow'] as const) {
      const traits = TREE_SPECIES[key];
      expect(traits.leaf).toBe(WOC_SNOW_LEAF);
      expect(traits.rowUrls).toHaveLength(traits.urls.length);
      for (const url of traits.urls) {
        expect(existsSync(`public/${url}`), url).toBe(true);
        expect(plain.has(url), url).toBe(false);
      }
      for (const url of traits.rowUrls ?? []) expect(plain.has(url), url).toBe(true);
    }
    expect(Object.values(WOC_SNOW_TREE_URLS).flat()).toHaveLength(5);
  });

  it('has a far sprite row for every variant, and no row to spare', () => {
    // Each scattered model takes one row of the sprite atlas. The budget is
    // exact, and 23 tree rows is also the most the 2048 atlas packs beside the
    // buildings (foliage_impostor_core.test.ts holds the packing itself).
    expect(Object.values(WOC_TREE_URLS).flat()).toHaveLength(IMPOSTOR_ROW_BUDGET.tree);
  });

  it('keeps its file names clear of the kit names the sculptor rebuilds', () => {
    // foliage_tree_sculpt.ts replaces the leaf mesh of anything named oak_N and
    // rewrites pine_N, by unanchored regex: a name that matched would lose its
    // own canopy at load.
    for (const url of Object.values(WOC_TREE_URLS).flat()) {
      expect(url).not.toMatch(/oak_\d/);
      expect(url).not.toMatch(/pine_\d/);
    }
  });

  it('treats its leaves as cutouts that sway and its bark as rigid', () => {
    expect(WOC_TREE_MAT_POLICY.Leaves_WocBroad.leaf).toBe(true);
    expect(WOC_TREE_MAT_POLICY.Leaves_WocNeedle.leaf).toBe(true);
    expect(WOC_TREE_MAT_POLICY.Bark_Woc.leaf).toBe(false);
    expect(WOC_TREE_MAT_POLICY.Bark_Woc.windMul).toBe(0);
  });

  it('gives the violet woods violet leaves', () => {
    // The whole point of the neutral leaf paint: the zone colour is the colour
    // shown. Red and blue over green in the Nightbloom and the dusk wood.
    for (const hex of [WOC_BROAD_LEAF.night, WOC_NEEDLE_LEAF.night, WOC_SPIRE_LEAF.dusk]) {
      const r = (hex >> 16) & 255;
      const g = (hex >> 8) & 255;
      const b = hex & 255;
      expect(b).toBeGreaterThan(g);
      expect(r).toBeGreaterThan(g);
    }
    const vale = WOC_BROAD_LEAF.vale;
    expect((vale >> 8) & 255).toBeGreaterThan(vale & 255);
  });

  it('picks a tree colour from its place, the same every time', () => {
    const seen = new Set<number>();
    for (let i = 0; i < 400; i++) {
      const x = i * 7.31;
      const z = i * 3.17 + 11;
      const hex = wocLeafHex(x, z, WOC_BROAD_LEAF.vale);
      expect(wocLeafHex(x, z, WOC_BROAD_LEAF.vale)).toBe(hex);
      seen.add(hex);
    }
    // the meadow's main green and its three others all turn up, and most trees are the main one
    expect(seen.size).toBe(4);
    expect(seen.has(WOC_BROAD_LEAF.vale)).toBe(true);
    // a zone with no others is always its one colour
    expect(wocLeafHex(12, 34, WOC_BROAD_LEAF.frost)).toBe(WOC_BROAD_LEAF.frost);
  });

  it('writes the colour with a little drift and returns the same object', () => {
    const calls: unknown[] = [];
    const out = {
      setHex: (hex: number) => calls.push(['hex', hex]),
      offsetHSL: (h: number, s: number, l: number) => calls.push(['hsl', h, s, l]),
    };
    expect(wocLeafColor(5, 9, WOC_BROAD_LEAF.frost, out)).toBe(out);
    expect(calls[0]).toEqual(['hex', WOC_BROAD_LEAF.frost]);
    const [, h, s, l] = calls[1] as [string, number, number, number];
    expect(Math.abs(h)).toBeLessThanOrEqual(0.02);
    expect(Math.abs(s)).toBeLessThanOrEqual(0.05);
    expect(Math.abs(l)).toBeLessThanOrEqual(0.04);
  });

  describe('which tree grows where', () => {
    const rolls = Array.from({ length: 200 }, (_, i) => (i + 0.5) / 200);
    const grown = (kind: 'tree' | 'tree2', biome: BiomeId): Set<string> =>
      new Set(rolls.map((r) => treeSpeciesFor(kind, biome, r)));

    it('gives every species its models, and a lean world one of them', () => {
      const all = treeSpeciesUrls(false);
      const lean = treeSpeciesUrls(true);
      for (const key of TREE_SPECIES_KEYS) {
        expect(all[key]).toEqual([...TREE_SPECIES[key].urls]);
        expect(lean[key]).toHaveLength(1);
        expect(all[key]).toContain(lean[key][0]);
      }
      // the four the sim's far records name come first, in the kit's old order
      expect(TREE_SPECIES_KEYS.slice(0, 4)).toEqual(['pine', 'oak', 'twisted', 'dead']);
    });

    it('grows great oaks in the vales and willows in the fens, whatever the sim slot', () => {
      for (const kind of ['tree', 'tree2'] as const) {
        expect(grown(kind, 'vale')).toEqual(new Set(['oakheart', 'oak']));
        expect(grown(kind, 'fen')).toEqual(new Set(['willow', 'oak']));
        expect(grown(kind, 'amber')).toEqual(new Set(['oak']));
      }
    });

    it('grows no conifer in the jungle', () => {
      expect(grown('tree', 'jungle')).toEqual(new Set(['kapok']));
      expect(grown('tree2', 'jungle')).toEqual(new Set(['kapok', 'oak']));
    });

    it('stands colossi in the violet woods, among firs', () => {
      for (const biome of ['night', 'dusk'] as const) {
        expect(grown('tree', biome)).toEqual(new Set(['pine']));
        expect(grown('tree2', biome).has('colossus')).toBe(true);
      }
      // the grey Wraithwood keeps its giants to the landmarks: none in the scatter
      expect(grown('tree', 'haunt')).toEqual(new Set(['pine']));
      expect(grown('tree2', 'haunt')).toEqual(new Set(['twisted', 'oak']));
      // the Hollow is ancient, not rotting
      expect(grown('tree2', 'dusk').has('dead')).toBe(false);
    });

    it('keeps snags to the marsh and the burnt gatewood', () => {
      const withSnags = (
        ['vale', 'marsh', 'peaks', 'dusk', 'ember', 'frost', 'amber', 'fen', 'night'] as BiomeId[]
      ).concat(['haunt', 'jungle', 'garden', 'gale'] as BiomeId[]);
      for (const biome of withSnags) {
        expect(grown('tree2', biome).has('dead'), biome).toBe(
          biome === 'marsh' || biome === 'ember',
        );
      }
    });

    it('leaves every other zone its firs and elders', () => {
      for (const biome of ['peaks', 'gale', 'beach', 'desert'] as BiomeId[]) {
        expect(grown('tree', biome)).toEqual(new Set(['pine']));
        expect(grown('tree2', biome)).toEqual(new Set(['oak']));
      }
    });

    it('grows snow-capped firs and elders on the snowfields, and nowhere else', () => {
      expect(grown('tree', 'frost')).toEqual(new Set(['pineSnow']));
      expect(grown('tree2', 'frost')).toEqual(new Set(['oakSnow']));
      for (const biome of ['vale', 'peaks', 'night', 'jungle', 'amber'] as BiomeId[]) {
        for (const kind of ['tree', 'tree2'] as const) {
          expect(grown(kind, biome).has('pineSnow'), biome).toBe(false);
          expect(grown(kind, biome).has('oakSnow'), biome).toBe(false);
        }
      }
    });
  });

  it("grows a bush in its zone's own leaf, a shade under the crowns", () => {
    // The bushes are the family's (neutral leaf paint), so the violet woods and
    // the snowfields grow them like every other zone; the kit's green bush was
    // left out of those.
    expect(WOC_BUSH_URLS.bush).toBe('models/foliage/bush_woc.glb');
    expect(WOC_BUSH_URLS.bushFlowers).toBe('models/foliage/bush_flowers_woc.glb');
    expect(WOC_TREE_MAT_POLICY.Flowers_Woc.leaf).toBe(true);
    const colour = { r: 0, g: 0, b: 0 } as { r: number; g: number; b: number } & Record<
      string,
      unknown
    >;
    const out = {
      hex: 0,
      scale: 1,
      setHex(hex: number) {
        this.hex = hex;
      },
      offsetHSL() {},
      multiplyScalar(s: number) {
        this.scale *= s;
      },
    };
    for (const biome of ['vale', 'night', 'dusk', 'ember', 'garden'] as const) {
      out.scale = 1;
      wocBushColor(12.5, -40.25, biome, out);
      expect(out.scale, biome).toBeLessThan(1);
      expect(out.scale, biome).toBeGreaterThan(0.8);
      expect(WOC_BUSH_LEAF[biome], biome).toBe(WOC_BROAD_LEAF[biome]);
    }
    // a snowfield's shrub stands frosted, paler than the zone's broad leaf
    const lum = (hex: number) => ((hex >> 16) & 255) + ((hex >> 8) & 255) + (hex & 255);
    expect(lum(WOC_BUSH_LEAF.frost)).toBeGreaterThan(lum(WOC_BROAD_LEAF.frost));
    // the default blossoms are pale: the flower's paint is near white and takes them raw
    for (const hex of WOC_BLOOM_TINTS) expect(lum(hex)).toBeGreaterThan(600);
  });
});
