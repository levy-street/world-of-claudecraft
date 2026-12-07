// WHERE REAL GROUND CAN EXIST. Past the detail range the world is drawn by the
// far layer (far_terrain.ts, foliage_impostor.ts), and inside it by real
// terrain chunks with real trees and rocks standing on them. Everything that
// decides between the two used to ask one question only, "how far is it?",
// which is right while every cell inside the range either has its chunk or is
// pending (the residency clamp pulls the range in to the nearest pending
// cell, chunk_residency_core.ts). It is wrong under a scope that will NEVER
// build some ground: on the Proving Shore the mainland is the panorama and
// stays unbuilt (island_isolation_core.ts), so its cells are deliberately not
// pending and nothing pulled the range in. The far ground was then cut away
// by distance over land that had no chunk, and the hills across the strait
// stood with no ground at all under trees and rocks drawn at full height
// (the owner's capture, 2026-11-23: "we should never see shit like this").
//
// So the three layers share one rectangle, the ground a real chunk can stand
// on in the current scope:
//   far_terrain.ts       cuts its near field only INSIDE the rectangle;
//   foliage_collapse.ts  a real tree, rock or bush outside it collapses;
//   foliage_impostor.ts  its sprite draws it instead, at any distance, and
//                        settled onto the far ground it now stands on.
//   terrain.ts           hides a chunk outside it (a mainland zone left in
//                        memory by an earlier visit), so the far ground is
//                        never drawn through a real one.
// Unbounded everywhere else, which is every shader's old behaviour exactly.
//
// The value is a typed array for the reason height_haze.ts gives: materials
// bind this one object, and one write reaches every program.
//
// Pure core contract: no three import, no DOM, no clocks, no randomness.
// Registered in RENDER_PURE_CORES (tests/architecture.test.ts); tested by
// tests/real_ground_core.test.ts.

/** Finite on purpose: GLSL ES leaves comparisons against infinity to the
 *  driver, and the world is a few thousand yards across. */
export const REAL_GROUND_UNBOUNDED = 1e8;

export interface GroundRect {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

const box = new Float32Array([
  -REAL_GROUND_UNBOUNDED,
  -REAL_GROUND_UNBOUNDED,
  REAL_GROUND_UNBOUNDED,
  REAL_GROUND_UNBOUNDED,
]);

/** The shared uniform: (minX, minZ, maxX, maxZ) in world yards. */
export const realGroundUniform: { value: Float32Array } = { value: box };

/** Set the rectangle real ground can exist in; null is the whole world. */
export function setRealGroundRect(rect: GroundRect | null): void {
  box[0] = rect ? rect.minX : -REAL_GROUND_UNBOUNDED;
  box[1] = rect ? rect.minZ : -REAL_GROUND_UNBOUNDED;
  box[2] = rect ? rect.maxX : REAL_GROUND_UNBOUNDED;
  box[3] = rect ? rect.maxZ : REAL_GROUND_UNBOUNDED;
}

/** Whether a world point lies outside the current rectangle (the shaders'
 *  test, for the CPU side and the tests). */
export function offRealGround(x: number, z: number): boolean {
  return x < box[0] || z < box[1] || x > box[2] || z > box[3];
}

/** GLSL bool expression: true where the vec2 `xz` lies outside the rectangle
 *  held in the vec4 uniform `uniform`. */
export function offRealGroundGlsl(xz: string, uniform: string): string {
  return `(any(lessThan(${xz}, ${uniform}.xy)) || any(greaterThan(${xz}, ${uniform}.zw)))`;
}
