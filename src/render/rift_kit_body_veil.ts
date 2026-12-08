// Which bodies a ranked-rift kit painter wants drawn under the translucent
// void veil THIS frame (Tholaris's Mirror of the Void: the copies glitch
// see-through at intervals, riftKitMirrorCopyVeil). The kit's void painter
// rewrites the set every frame (begin, then mark); the renderer's ghost-look
// pick (ghost_style_core.ts characterGhostLook) reads it per body and wears
// the 'void-echo' spirit-veil palette, which is uniform values on the veil's
// boot-linked program family: the swap goes through the rig's own gated,
// cached effect-material path, never a material minted here.
//
// Render-only frame state: nothing here reaches the sim. Three-free.

const veiled = new Set<number>();

/** Start a frame: nothing veiled until a painter marks it. */
export function riftKitBodyVeilBegin(): void {
  if (veiled.size > 0) veiled.clear();
}

/** Veil `id` for this frame. */
export function riftKitBodyVeilMark(id: number): void {
  veiled.add(id);
}

/** Is `id` veiled this frame? */
export function riftKitBodyVeiled(id: number): boolean {
  return veiled.size > 0 && veiled.has(id);
}
