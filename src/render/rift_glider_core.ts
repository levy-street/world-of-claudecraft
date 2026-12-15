// Pure layout for the Rift Feather Glider drawn over a gliding character
// (rift_glider.ts builds the meshes from it). No Three.js, no DOM: the numbers
// a Vitest pins directly.
//
// Frame: the character's own frame (the view group turned to its facing), so
// +z is forward, +y up, and the character's RIGHT is -x (the chase camera sits
// behind, looking along +z). Units are yards for a body of GLIDER_REF_HEIGHT;
// gliderScaleFor fits the whole glider to the actual body.
//
// Canopy space is the painter's (glider_heraldry_canvas.ts): u 0 = the left
// wingtip, u 1 = the right; v 0 = the nose, v 1 = the tail. The canvas is
// painted as seen from ABOVE, so u 1 (the right wingtip) maps to -x, the
// character's right, and the canopy reads unmirrored from the chase camera.

/** The body height the glider is authored for. */
export const GLIDER_REF_HEIGHT = 2;
/** How far above the head the canopy's keel rides. */
export const GLIDER_CANOPY_LIFT = 0.45;
/** Where along the chord (v) the crossbar and the A-frame apex sit. */
export const GLIDER_CROSSBAR_V = 0.42;
/** The control bar: its half-width, and how far below the keel and how far
 *  forward of the apex it hangs (at the hands of a body hanging under it). */
export const GLIDER_BAR_HALF_W = 0.34;
export const GLIDER_BAR_DROP = 1.05;
export const GLIDER_BAR_FORWARD = 0.28;
export const GLIDER_SPAR_R = 0.028;
/** Where the hands close along the control bar, as a share of the way from its middle
 *  out to each strut: about shoulder width on a reference body. */
export const GLIDER_GRIP_SPREAD = 0.62;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Fit factor for a body of `height` yards, clamped so a gnome-sized body
 *  still gets a readable glider and a giant one is not dwarfed. */
export function gliderScaleFor(height: number): number {
  if (!Number.isFinite(height) || height <= 0) return 1;
  return Math.min(1.6, Math.max(0.6, height / GLIDER_REF_HEIGHT));
}

/**
 * The canopy's out-of-plane lift at canopy point (u, v), in yards: a dihedral
 * that raises the wingtips, plus a camber that bulges the sail up mid-chord
 * the way a loaded wing billows. Symmetric in u, and zero at the nose on the
 * center line, where the keel holds it.
 */
export function canopyLift(u: number, v: number): number {
  const s = Math.min(1, Math.abs(u - 0.5) * 2);
  return 0.16 * s ** 1.6 + 0.07 * Math.sin(Math.PI * v) * (1 - s * 0.5);
}

/** A canopy point in the glider's own frame (origin at the keel's height on
 *  the center line, mid-chord), for a canopy `span` wide and `chord` long. */
export function canopyPoint(u: number, v: number, span: number, chord: number): Vec3 {
  return { x: (0.5 - u) * span, y: canopyLift(u, v), z: (0.5 - v) * chord };
}

export interface GliderFrameLayout {
  /** Keel, nose to tail. */
  keel: readonly [Vec3, Vec3];
  /** Crossbar, wingtip to wingtip, at GLIDER_CROSSBAR_V. */
  crossbar: readonly [Vec3, Vec3];
  /** A-frame apex (on the keel) and the control bar's two ends. */
  apex: Vec3;
  barLeft: Vec3;
  barRight: Vec3;
}

/** Where every spar runs, for a canopy `span` by `chord` (glider frame). The
 *  spars ride a hair under the sail so they never z-fight it. */
export function gliderFrameLayout(span: number, chord: number): GliderFrameLayout {
  const under = (p: Vec3): Vec3 => ({ x: p.x, y: p.y - GLIDER_SPAR_R * 1.5, z: p.z });
  const apex = under(canopyPoint(0.5, GLIDER_CROSSBAR_V, span, chord));
  const barY = apex.y - GLIDER_BAR_DROP;
  const barZ = apex.z + GLIDER_BAR_FORWARD;
  return {
    keel: [under(canopyPoint(0.5, 0.02, span, chord)), under(canopyPoint(0.5, 0.9, span, chord))],
    crossbar: [
      under(canopyPoint(0.08, GLIDER_CROSSBAR_V, span, chord)),
      under(canopyPoint(0.92, GLIDER_CROSSBAR_V, span, chord)),
    ],
    apex,
    barLeft: { x: GLIDER_BAR_HALF_W, y: barY, z: barZ },
    barRight: { x: -GLIDER_BAR_HALF_W, y: barY, z: barZ },
  };
}

/** Height of the glider root above the character's feet (yards, unscaled
 *  body of `height`): the keel rides GLIDER_CANOPY_LIFT over the head. */
export function gliderRootY(height: number): number {
  return height + GLIDER_CANOPY_LIFT * gliderScaleFor(height);
}
