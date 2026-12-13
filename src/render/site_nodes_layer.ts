// The moving gather nodes as the renderer sees them: the choppable trees
// (wood_trees.ts) and the swing that shakes them (tree_chopping.ts). One object the
// renderer builds, updates and feeds events to, so the coordinator carries a line per
// hook instead of a block.
import type * as THREE from 'three';
import { setRenderCategory } from './renderer_diagnostics';
import { buildWoodTrees, type WoodTreesView, type WoodTreesWorld } from './wood_trees';

export class SiteNodesLayer {
  readonly trees: WoodTreesView;

  constructor(seed: number, scene: THREE.Scene) {
    this.trees = buildWoodTrees(seed);
    setRenderCategory(this.trees.group, 'props');
    scene.add(this.trees.group);
  }

  /** Every pickable mesh: the gather-node picker reads instance ids off these. */
  meshes(): THREE.Object3D[] {
    return [...this.trees.group.children];
  }

  update(world: WoodTreesWorld, camera: THREE.Camera, reach: number, dt: number): void {
    this.trees.update(world, camera, reach, dt);
  }

  /** The viewer finished a node: a tree falls away from them. */
  finished(nodeType: string, nodeId: string, x: number, z: number, reducedMotion: boolean): void {
    if (nodeType === 'wood') this.trees.fell(nodeId, x, z, reducedMotion);
  }

  /** A tool bit whatever tree stands nearest this point. */
  bite(x: number, z: number): void {
    this.trees.shudder(x, z);
  }
}
