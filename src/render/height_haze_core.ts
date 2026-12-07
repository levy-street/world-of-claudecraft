// THE HEIGHT HAZE. The zone's haze (zone_air_core.ts, the layered haze) is
// thickest on the ground and thins as the land climbs, so a ridge or a peak
// that rises above the player stands out of the mist as a graded silhouette
// while the valley floor, the town and the treeline around the player sit in
// exactly the air they sat in before. It is the second half of the classic
// two-distance draw distance (the owner, 2026-11-23, asking for the far land
// as "silhouettes in the background with the nice gradient overlay"): fog goes
// solid at one distance for the ground, and high land carries on past it,
// fading on its own longer scale, to a second distance where it is clipped.
//
// THE LAW. Haze density falls off exponentially with height above the
// player's ground (scale height HAZE_SCALE_HEIGHT), so the mean density along
// a sight line that climbs `rise` yards is (1 - e^-x) / x with
// x = rise / scale height. The fog chunk multiplies a vertex's fog depth by
// that mean: land 30 yards above the player reads as if it were two thirds
// as far away, and by about 60 yards the thinning has reached its floor.
// Nothing below HAZE_FREE_RISE is touched (the ground, house roofs, the far
// shore of a lake), and the thinning stops at HAZE_THIN_FLOOR so the tallest
// peak still dissolves, at fog far divided by the floor (heightHazeReach),
// which is where the far terrain is clipped. The scale is sized to THIS world:
// its hills stand 20 to 30 yards over the lowland and its one mountain 80
// (measured off the far terrain tiles), so a real atmosphere's scale height
// would thin nothing anyone can see.
//
// The same law runs DOWNWARD: land well below the player (past HAZE_FREE_DROP)
// lies deeper in the haze, up to HAZE_THICK_CEILING, so from a hilltop the
// valley floor and the sea sink into mist. Fog only ever hides more there, so
// no cull line depends on it.
//
// It is measured from the PLAYER, not from the sea: a haze layer pinned to
// world height would leave a player on a plateau standing above it with no
// draw distance at all. And it is live only on the layered arm outdoors
// (renderer.ts advances the strength); under a fog wall (the Low preset, a
// dungeon, a battleground) fog far is the cull line and must stay solid at
// every height, so the strength is 0 there and the chunk is the stock one.
//
// Pure core contract: no three import, no DOM, no clocks, no randomness.
// Registered in RENDER_PURE_CORES (tests/architecture.test.ts); tested by
// tests/height_haze_core.test.ts.

/** Yards of climb over which the haze thins to 1/e of its ground density. */
export const HAZE_SCALE_HEIGHT = 22;
/** Yards above the player's ground that stay in the full haze. */
export const HAZE_FREE_RISE = 10;
/** Yards below the player's ground that stay in the full haze: the beach
 *  under a meadow and the lake beside a road are the same air. Land farther
 *  down than this is DEEPER in the haze, so from a height the valley floor
 *  and the sea lie under a mist the hilltops stand out of. */
export const HAZE_FREE_DROP = 14;
/** The least share of itself the haze thins to, however high the land. */
export const HAZE_THIN_FLOOR = 0.4;
/** The most the haze thickens to, however deep the valley. */
export const HAZE_THICK_CEILING = 1.5;

/** The shared uniform every fogged material reads (height_haze.ts owns the
 *  value): x strength over scale height (0 is off), y the height the climb is
 *  measured from (the player's ground plus the free rise), z the thinning
 *  floor, w the thickening ceiling. */
export const HEIGHT_HAZE_UNIFORM = 'wocHazeLift';

/** The share of the ground haze a sight line passes through on its way to
 *  land `rise` yards above the player's ground (negative is below), at
 *  `strength` (0 off, 1 full): the mean of e^-h over the climb. */
export function hazeThinning(rise: number, strength = 1): number {
  const climb =
    rise > HAZE_FREE_RISE
      ? rise - HAZE_FREE_RISE
      : rise < -HAZE_FREE_DROP
        ? rise + HAZE_FREE_DROP
        : 0;
  const x = Math.max(-4, (climb / HAZE_SCALE_HEIGHT) * Math.max(0, strength));
  const mean = Math.abs(x) < 0.02 ? 1 - 0.5 * x : (1 - Math.exp(-x)) / x;
  return Math.min(HAZE_THICK_CEILING, Math.max(HAZE_THIN_FLOOR, mean));
}

/** How far the highest land can show before the haze is solid on it: the
 *  second distance, where the far terrain is clipped. Fog far itself while
 *  the height haze is off. */
export function heightHazeReach(fogFar: number, strength: number): number {
  return strength > 0 ? fogFar / HAZE_THIN_FLOOR : fogFar;
}

/** Write the uniform's four floats for this frame. */
export function packHeightHaze(out: Float32Array, strength: number, groundY: number): void {
  out[0] = Math.max(0, strength) / HAZE_SCALE_HEIGHT;
  out[1] = groundY + HAZE_FREE_RISE;
  out[2] = HAZE_THIN_FLOOR;
  out[3] = HAZE_THICK_CEILING;
}

const PARS_ANCHOR = 'varying float vFogDepth;';
const VERTEX_ANCHOR = 'vFogDepth = - mvPosition.z;';

/** three's fog_pars_vertex with the shared uniform declared. Idempotent. */
export function patchFogParsVertexHeightHaze(chunk: string): string {
  if (chunk.includes(HEIGHT_HAZE_UNIFORM)) return chunk;
  if (!chunk.includes(PARS_ANCHOR)) {
    throw new Error('fog_pars_vertex is missing the pinned vFogDepth declaration');
  }
  return chunk.replace(PARS_ANCHOR, `${PARS_ANCHOR}\n\tuniform vec4 ${HEIGHT_HAZE_UNIFORM};`);
}

/** three's fog_vertex with the fog depth thinned by height. The climb is the
 *  vertex's world height over the measured ground: the view matrix's second
 *  column is world up seen from the camera, so its dot with the view-space
 *  position is the height above the camera. Idempotent. */
export function patchFogVertexHeightHaze(chunk: string): string {
  if (chunk.includes(HEIGHT_HAZE_UNIFORM)) return chunk;
  if (!chunk.includes(VERTEX_ANCHOR)) {
    throw new Error('fog_vertex is missing the pinned vFogDepth assignment');
  }
  const u = HEIGHT_HAZE_UNIFORM;
  // The dead band between the free rise and the free drop, measured from the
  // uniform's y (which already sits at the free rise).
  const band = (HAZE_FREE_RISE + HAZE_FREE_DROP).toFixed(1);
  return chunk.replace(
    VERTEX_ANCHOR,
    `${VERTEX_ANCHOR}
	if ( ${u}.x > 0.0 ) {
		float wocHazeRise = dot( viewMatrix[ 1 ].xyz, mvPosition.xyz ) + cameraPosition.y - ${u}.y;
		float wocHazeClimb = max( wocHazeRise, 0.0 ) + min( wocHazeRise + ${band}, 0.0 );
		wocHazeClimb = max( wocHazeClimb * ${u}.x, - 4.0 );
		float wocHazeMean = abs( wocHazeClimb ) < 0.02
			? 1.0 - 0.5 * wocHazeClimb
			: ( 1.0 - exp( - wocHazeClimb ) ) / wocHazeClimb;
		vFogDepth *= clamp( wocHazeMean, ${u}.z, ${u}.w );
	}`,
  );
}

// THE HAZE KNEE. One straight fog over the detail and the far land left a
// choice between two faults. Solid at the detail line (the fog wall) and there
// is no far land at all, only a wall. Solid at twice that (the first layered
// haze) and everything that ENDS at the detail line, a tree with no sprite
// behind it, a house, a fence, ended in air that was not half hazed, in plain
// sight. The owner played both (2026-11-24: "the trees pop out of nowhere",
// then "fade out in the background type shit, show silhouettes and that").
//
// So the fog has a knee at the detail line. From its near plane to the detail
// line it climbs most of the way (HAZE_KNEE_BLEND), which is the fog wall's
// job: whatever ends there is nearly air when it goes. Past the line it climbs
// the rest slowly, out to fog far, and that last stretch is where the far land
// stands as silhouettes that fade into the sky's haze band.
//
// It is a remap of the fog DEPTH in the fragment stage, so three's own
// smoothstep still does the blending and a material without the uniform reads
// zero and runs the stock fog. The uniform is (detail line in yards, the share
// of the smoothstep's span the detail line sits at); a detail line of zero, or
// one outside the fog's own planes, is off.

/** How much of the way to solid the haze is at the detail line. */
export const HAZE_KNEE_BLEND = 0.84;

/** The shared uniform (height_haze.ts owns the value). */
export const HAZE_KNEE_UNIFORM = 'wocHazeKnee';

/** Where on a smoothstep's span it reaches `blend`: its inverse on [0, 1]. */
export function smoothstepInverse(blend: number): number {
  const k = Math.min(1, Math.max(0, blend));
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (mid * mid * (3 - 2 * mid) < k) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** The knee's place on the smoothstep's span at `strength` (0 is a wall AT the
 *  detail line, which is what the fog wall arm was; 1 is the full knee). The
 *  renderer eases the strength, so the far land opens up behind the wall
 *  instead of switching on. */
export function hazeKneeShare(strength: number): number {
  const s = Math.min(1, Math.max(0, strength));
  return 1 - (1 - smoothstepInverse(HAZE_KNEE_BLEND)) * s;
}

/** The fog depth the shader blends at, for a fragment `depth` yards out: the
 *  CPU mirror of the chunk below, for the tests and the cull laws. */
export function hazeKneeDepth(
  depth: number,
  fogNear: number,
  fogFar: number,
  detailFar: number,
  share: number,
): number {
  if (!(detailFar > fogNear && fogFar > detailFar)) return depth;
  const kneeAt = fogNear + share * (fogFar - fogNear);
  return depth < detailFar
    ? fogNear + ((depth - fogNear) * (kneeAt - fogNear)) / (detailFar - fogNear)
    : kneeAt + ((depth - detailFar) * (fogFar - kneeAt)) / (fogFar - detailFar);
}

/** How fogged a fragment is, 0 to 1, under the knee (three's smoothstep). */
export function hazeKneeBlend(
  depth: number,
  fogNear: number,
  fogFar: number,
  detailFar: number,
  share: number,
): number {
  if (!(fogFar > fogNear)) return depth >= fogFar ? 1 : 0;
  const d = hazeKneeDepth(depth, fogNear, fogFar, detailFar, share);
  const t = Math.min(1, Math.max(0, (d - fogNear) / (fogFar - fogNear)));
  return t * t * (3 - 2 * t);
}

const KNEE_PARS_ANCHOR = 'uniform float fogFar;';
const KNEE_FRAGMENT_ANCHOR = 'float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );';

/** three's fog_pars_fragment with the knee uniform declared. Idempotent. */
export function patchFogParsFragmentHazeKnee(chunk: string): string {
  if (chunk.includes(HAZE_KNEE_UNIFORM)) return chunk;
  if (!chunk.includes(KNEE_PARS_ANCHOR)) {
    throw new Error('fog_pars_fragment is missing the pinned fogFar declaration');
  }
  return chunk.replace(
    KNEE_PARS_ANCHOR,
    `${KNEE_PARS_ANCHOR}\n\t\tuniform vec2 ${HAZE_KNEE_UNIFORM};`,
  );
}

/** three's fog_fragment with the fog depth bent at the detail line. Idempotent. */
export function patchFogFragmentHazeKnee(chunk: string): string {
  if (chunk.includes(HAZE_KNEE_UNIFORM)) return chunk;
  if (!chunk.includes(KNEE_FRAGMENT_ANCHOR)) {
    throw new Error('fog_fragment is missing the pinned linear fog factor');
  }
  const u = HAZE_KNEE_UNIFORM;
  return chunk.replace(
    KNEE_FRAGMENT_ANCHOR,
    `float wocFogDepth = vFogDepth;
		if ( ${u}.x > fogNear && fogFar > ${u}.x ) {
			float wocKneeAt = fogNear + ${u}.y * ( fogFar - fogNear );
			wocFogDepth = vFogDepth < ${u}.x
				? fogNear + ( vFogDepth - fogNear ) * ( wocKneeAt - fogNear ) / ( ${u}.x - fogNear )
				: wocKneeAt + ( vFogDepth - ${u}.x ) * ( fogFar - wocKneeAt ) / ( fogFar - ${u}.x );
		}
		float fogFactor = smoothstep( fogNear, fogFar, wocFogDepth );`,
  );
}

/** The share of the detail line the far land is hazed as if it stood at, at
 *  the least: just inside the knee, so the handoff from real ground to far
 *  ground at the detail line itself is not a step. */
export const FAR_LAND_MIN_DEPTH_SHARE = 0.9;

/** three's (already knee-patched) fog_fragment for the FAR LAND: the same fog,
 *  with the depth floored near the detail line while the knee is live. */
export function farLandFogFragment(chunk: string): string {
  const u = HAZE_KNEE_UNIFORM;
  // No knee in the chunk (a renderer built without height_haze.ts): the stock fog.
  if (!chunk.includes(u)) return chunk;
  return chunk.replace(
    'float wocFogDepth = vFogDepth;',
    `float wocFogDepth = max( vFogDepth, ${u}.x * ${FAR_LAND_MIN_DEPTH_SHARE.toFixed(2)} );`,
  );
}
