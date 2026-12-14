// The ore vein kit contract: ONE GLB, nine named mesh nodes plus glint sockets.
//
// The node NAMES are the runtime contract: src/render/ore_vein_models.ts loads
// `/models/resources/ore_veins.glb` and reads each piece by name: vein_<ore>_hi (High
// and Ultra), vein_<ore>_lo (Low and Medium) and rubble_<ore>, for copper, iron and
// osmium. Each hi vein carries empties named Socket_glint_<ore>_<k>, where the shimmer
// glints sit (src/render/ore_glints.ts). The factory is scripts/assets/ore_veins/model.py
// (Blender, run by export_ore_veins.mjs); the shipped file is pinned byte for byte by
// tests/ore_vein_asset.test.ts.
//
// Frame: yards, +Y up, origin at the middle of the footprint at ground level, foot
// buried BURY below it. The shipped file is meshopt-quantized, which bakes a
// dequantizing transform onto each mesh node: take the NODE's world transform with
// its geometry, never the bare geometry.

/** The one shipped file, relative to public/. */
export const ORE_VEIN_FILE = 'models/resources/ore_veins.glb';

/** The scene root that carries the sculptRuntime extras; every piece is its child. */
export const ORE_VEIN_ROOT = 'OreVeinKit';

/** Material buckets the factory may emit. */
export const ORE_VEIN_MATERIALS = Object.freeze(['crystal', 'stone']);

/** The Blender release the raw export was authored and verified with. */
export const ORE_VEIN_BLENDER_VERSION = '5.3.0';

/** Byte ceiling for the whole optimized GLB. */
export const ORE_VEIN_MAX_BYTES = 512 * 1024;

export const ORE_VEIN_ORES = Object.freeze(['copper', 'iron', 'osmium']);

/** Glint sockets on each hi vein. */
export const ORE_VEIN_GLINTS = 14;

/**
 * One row per named node. Heights are the top of the node above its ground line;
 * spans its widest horizontal extent.
 */
export const ORE_VEIN_NODES = Object.freeze(
  ORE_VEIN_ORES.flatMap((ore) => [
    {
      name: `vein_${ore}_hi`,
      role: 'vein',
      maxTriangles: 6400,
      minHeight: 2.3,
      maxHeight: 3.0,
      minSpan: 2.0,
      maxSpan: 3.0,
    },
    {
      name: `vein_${ore}_lo`,
      role: 'vein',
      maxTriangles: 2400,
      minHeight: 2.3,
      maxHeight: 3.0,
      minSpan: 2.0,
      maxSpan: 3.0,
    },
    {
      name: `rubble_${ore}`,
      role: 'rubble',
      maxTriangles: 900,
      minHeight: 0.2,
      maxHeight: 0.8,
      minSpan: 1.4,
      maxSpan: 3.0,
    },
  ]),
);

/** How far below the ground line a node's foot is buried (yards). */
export const ORE_VEIN_BURY = 0.3;
