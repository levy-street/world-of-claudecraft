// The moving gather nodes as the renderer sees them: the choppable trees, the
// mineable veins and the herb patches (wood_trees.ts), the swing that shakes them (tree_chopping.ts),
// and the grass kept clear around the standing veins (node_grass_clear_core.ts).
// One object the renderer builds, updates and feeds events to, so the coordinator
// carries a line per hook instead of a block.
import type * as THREE from 'three';
import type { GatherNodeDef } from '../sim/types';
import { type GrassClearDisc, veinGrassClears } from './node_grass_clear_core';
import { setRenderCategory } from './renderer_diagnostics';
import {
  buildHerbPatches,
  buildOreVeins,
  buildWoodTrees,
  type WoodTreesView,
  type WoodTreesWorld,
} from './wood_trees';

export class SiteNodesLayer {
  readonly trees: WoodTreesView;
  readonly veins: WoodTreesView;
  readonly herbs: WoodTreesView;
  private grassNodes: unknown = null;

  constructor(seed: number, scene: THREE.Scene) {
    this.trees = buildWoodTrees(seed);
    this.veins = buildOreVeins(seed);
    this.herbs = buildHerbPatches(seed);
    for (const view of [this.trees, this.veins, this.herbs]) {
      setRenderCategory(view.group, 'props');
      scene.add(view.group);
    }
  }

  /** Every pickable mesh: the gather-node picker reads instance ids off these. */
  meshes(): THREE.Object3D[] {
    return [
      ...this.trees.group.children,
      ...this.veins.group.children,
      ...this.herbs.group.children,
    ];
  }

  update(
    world: WoodTreesWorld,
    camera: THREE.Camera,
    reach: number,
    dt: number,
    reducedMotion: boolean,
  ): void {
    this.trees.update(world, camera, reach, dt);
    this.veins.update(world, camera, reach, dt, reducedMotion);
    this.herbs.update(world, camera, reach, dt, reducedMotion);
  }

  /** The viewer finished a node: a tree falls away from them, a vein crumbles, a herb
   *  is drawn down into its mound. */
  finished(nodeType: string, nodeId: string, x: number, z: number, reducedMotion: boolean): void {
    if (nodeType === 'wood') this.trees.fell(nodeId, x, z, reducedMotion);
    else if (nodeType === 'ore') this.veins.fell(nodeId, x, z, reducedMotion);
    else if (nodeType === 'herb') this.herbs.fell(nodeId, x, z, reducedMotion);
  }

  /** A tool bit whatever tree, vein or herb stands nearest this point. */
  bite(x: number, z: number): void {
    this.trees.shudder(x, z);
    this.veins.shudder(x, z);
    this.herbs.shudder(x, z);
  }

  /** Hand the grass the discs around the standing veins whenever the live node list
   *  changes (at most every 15 seconds, wood_trees.ts). */
  syncGrass(
    nodes: readonly GatherNodeDef[] | undefined,
    grass: { setNodeClears(discs: readonly GrassClearDisc[]): void },
  ): void {
    if (nodes === this.grassNodes) return;
    this.grassNodes = nodes;
    grass.setNodeClears(veinGrassClears(nodes ?? []));
  }
}
