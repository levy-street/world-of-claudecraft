export interface OreVeinNodeContract {
  readonly name: string;
  readonly role: 'vein' | 'rubble';
  readonly maxTriangles: number;
  readonly minHeight: number;
  readonly maxHeight: number;
  readonly minSpan: number;
  readonly maxSpan: number;
}
export const ORE_VEIN_FILE: string;
export const ORE_VEIN_ROOT: string;
export const ORE_VEIN_MATERIALS: readonly string[];
export const ORE_VEIN_BLENDER_VERSION: string;
export const ORE_VEIN_MAX_BYTES: number;
export const ORE_VEIN_ORES: readonly string[];
export const ORE_VEIN_GLINTS: number;
export const ORE_VEIN_NODES: readonly OreVeinNodeContract[];
export const ORE_VEIN_BURY: number;
