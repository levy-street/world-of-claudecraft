// The Armory try-on's character framing (src/render/armory_preview.ts): Three-free
// so a Vitest pins it without a GL context (RENDER_PURE_CORES).

export interface ArmoryCharacterFraming {
  /** Camera height and distance, and the height of the point it looks at. */
  y: number;
  z: number;
  lookY: number;
}

/** The plain body's framing: the whole character, feet to crown, at the rig's 35 degree
 *  fov. */
export const ARMORY_CHARACTER_FRAMING: ArmoryCharacterFraming = { y: 1.5, z: 5.4, lookY: 1.25 };

/**
 * Frame the try-on body by its drawn height against the plain one
 * (CharacterVisual.raceDrawnHeight: a race's size times what its head adds). A taller body
 * (an orc) pulls the framing back about the ground so its head stays in frame, the rule the
 * turntable's sheet framing follows (characters/preview_framing.ts); a shorter one (a gnome)
 * keeps the plain framing and simply stands smaller in it, true to its size. A height that
 * is no number reads as the plain body's.
 */
export function armoryCharacterFraming(bodyTall = 1): ArmoryCharacterFraming {
  const k = Number.isFinite(bodyTall) ? Math.max(1, bodyTall) : 1;
  const plain = ARMORY_CHARACTER_FRAMING;
  return { y: plain.y * k, z: plain.z * k, lookY: plain.lookY * k };
}
