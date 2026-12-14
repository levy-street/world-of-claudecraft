// Grass kept clear around the standing ore veins and herb patches (render/wood_trees.ts
// draws them): on the dense grass presets a knee-high carpet swallows a boulder or a
// herb, and both are something a player acts on, so on EVERY preset the blade carpet
// (blade_grass.ts) leaves a small disc around each one. They move, so the discs are
// live: blade_grass.ts re-places only the slots near a disc that came or went.
// Pure, no three.js and no DOM; registered in RENDER_PURE_CORES
// (tests/architecture.test.ts).

/** Clear ground around a vein's centre (yards): the base blocks reach about 1.4 out
 *  from the centre, and the blades lean in from the edge. */
export const VEIN_GRASS_CLEAR_RADIUS = 2.6;
/** Clear ground around a herb's centre (yards): its mound is about 0.9 across at
 *  its drawn size, and the herb itself stands above the blades. */
export const HERB_GRASS_CLEAR_RADIUS = 1.5;

export interface GrassClearDisc {
  readonly x: number;
  readonly z: number;
  readonly r: number;
}

const BUCKET = 8;

export interface NodeGrassClearIndex {
  readonly discs: readonly GrassClearDisc[];
  readonly buckets: ReadonlyMap<string, readonly GrassClearDisc[]>;
}

export function nodeGrassClearIndex(discs: readonly GrassClearDisc[]): NodeGrassClearIndex {
  const buckets = new Map<string, GrassClearDisc[]>();
  for (const d of discs) {
    for (let i = Math.floor((d.x - d.r) / BUCKET); i <= Math.floor((d.x + d.r) / BUCKET); i++)
      for (let j = Math.floor((d.z - d.r) / BUCKET); j <= Math.floor((d.z + d.r) / BUCKET); j++) {
        const key = `${i},${j}`;
        const list = buckets.get(key);
        if (list) list.push(d);
        else buckets.set(key, [d]);
      }
  }
  return { discs, buckets };
}

/** Whether (x, z) lies within `pad` yards of a disc's edge or inside it. */
export function nearNodeGrassClear(
  index: NodeGrassClearIndex,
  x: number,
  z: number,
  pad = 0,
): boolean {
  if (index.discs.length === 0) return false;
  const reach = Math.ceil(pad / BUCKET);
  const bi = Math.floor(x / BUCKET);
  const bj = Math.floor(z / BUCKET);
  for (let i = bi - reach; i <= bi + reach; i++)
    for (let j = bj - reach; j <= bj + reach; j++)
      for (const d of index.buckets.get(`${i},${j}`) ?? []) {
        const r = d.r + pad;
        if ((d.x - x) ** 2 + (d.z - z) ** 2 <= r * r) return true;
      }
  return false;
}

/** The discs for the standing veins and herbs: one per ore or herb node in the live
 *  list. A spent herb keeps its disc, so its picked patch stays in sight. */
export function veinGrassClears(
  nodes: readonly { readonly type: string; readonly pos: { x: number; z: number } }[],
): GrassClearDisc[] {
  const out: GrassClearDisc[] = [];
  for (const n of nodes) {
    const r =
      n.type === 'ore' ? VEIN_GRASS_CLEAR_RADIUS : n.type === 'herb' ? HERB_GRASS_CLEAR_RADIUS : 0;
    if (r > 0) out.push({ x: n.pos.x, z: n.pos.z, r });
  }
  return out;
}
