// The breath plumes over idle stealthed players on the King of the Hill
// (IWorld.hillInfo `plumes`, src/sim/pvp/hill_idle.ts). A plume is actionable
// (it is the only sign of a hidden idler), so no graphics tier gates or thins it.
//
// One instanced mesh draws every plume. The hill ring (hill_ring.ts) builds this
// with the first plume a session sees; it attaches through the renderer's
// compile gate and stays for the session, so no plume links a program in a live
// frame. A plume named while the gate is pending waits and then plays in full.

import * as THREE from 'three';
import type { HillPlumeInfo } from '../world_api/world_pvp';
import { attachSceneGroupGated } from './gated_scene_attach';
import { hillPlumePose, type PlayingPlume, stepHillPlumes } from './hill_plume_core';

/** Drawn at once at most; one player gives off one every 30 seconds. */
const MAX_PLUMES = 64;
const PLUME_SIZE = 0.9;
const PLUME_COLOR = 0xe9edf2;
const NO_PLUMES: readonly HillPlumeInfo[] = [];

// The quad turns to the camera in view space, so no frame needs the camera.
const VERTEX = /* glsl */ `
attribute float aAlpha;
varying vec2 vUv;
varying float vAlpha;
void main() {
  vUv = uv;
  vAlpha = aAlpha;
  vec4 centre = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  centre.xy += position.xy * length(instanceMatrix[0].xyz);
  gl_Position = projectionMatrix * centre;
}`;
const FRAGMENT = /* glsl */ `
uniform vec3 uColor;
varying vec2 vUv;
varying float vAlpha;
void main() {
  float r = clamp(length(vUv - 0.5) * 2.0, 0.0, 1.0);
  float a = (1.0 - smoothstep(0.0, 1.0, r)) * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(uColor, a);
}`;

export class HillPlumeVisuals {
  private readonly playing = new Map<number, PlayingPlume>();
  private readonly matrix = new THREE.Matrix4();
  private readonly group = new THREE.Group();
  private readonly mesh: THREE.InstancedMesh;
  private readonly alpha: THREE.InstancedBufferAttribute;
  private listed = NO_PLUMES;

  constructor(
    scene: THREE.Scene,
    compileGate: ((target: THREE.Object3D) => Promise<unknown>) | undefined,
    private readonly groundY: (x: number, z: number) => number,
  ) {
    const geometry = new THREE.PlaneGeometry(PLUME_SIZE, PLUME_SIZE);
    const alpha = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PLUMES), 1);
    alpha.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aAlpha', alpha);
    const material = new THREE.ShaderMaterial({
      name: 'hill-plume',
      uniforms: { uColor: { value: new THREE.Color(PLUME_COLOR) } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
    });
    const mesh = new THREE.InstancedMesh(geometry, material, MAX_PLUMES);
    mesh.name = 'hill-plumes';
    mesh.count = 0;
    mesh.visible = false;
    mesh.frustumCulled = false; // instances span the circle
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh = mesh;
    this.alpha = alpha;
    this.group.name = 'hill-plume-group';
    this.group.add(mesh);
    void attachSceneGroupGated(scene, this.group, compileGate);
  }

  /** Called each frame with the readout's plumes (undefined while none show). */
  sync(listed: readonly HillPlumeInfo[] | undefined): void {
    this.listed = listed ?? NO_PLUMES;
  }

  /** Called each frame with the elapsed frame time in seconds. */
  update(dt: number): void {
    if (this.playing.size === 0 && this.listed.length === 0) return;
    const { mesh, alpha } = this;
    stepHillPlumes(this.playing, this.listed, this.group.visible ? dt : 0);
    let n = 0;
    for (const plume of this.playing.values()) {
      const pose = hillPlumePose(plume.age);
      if (pose.alpha <= 0 || n >= MAX_PLUMES) continue;
      this.matrix.makeScale(pose.scale, pose.scale, pose.scale);
      this.matrix.setPosition(plume.x, this.groundY(plume.x, plume.z) + pose.lift, plume.z);
      mesh.setMatrixAt(n, this.matrix);
      alpha.setX(n, pose.alpha);
      n++;
    }
    mesh.count = n;
    mesh.visible = n > 0;
    mesh.instanceMatrix.needsUpdate = true;
    alpha.needsUpdate = true;
  }
}
