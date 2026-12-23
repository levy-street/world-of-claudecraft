// The Riftbound Boulder's five forms. Each summon of the Boulder rolls one at
// random, with equal odds (src/sim/mounts.ts rollMountForm), and the renderer
// draws its colours and effects (src/render/riftbound_boulder_fx.ts). The index
// rides the entity as `mountForm` (terse `mfm` on the identity wire), so every
// client in view sees the same form. Render-only: no form changes speed or stats.
//
// Append-only: a saved or in-flight index must keep naming the same form.

export const RIFTBOUND_BOULDER_KEY = 'riftbound_boulder';

export const RIFTBOUND_BOULDER_FORMS = [
  'riftbound',
  'riftfire',
  'frostbound',
  'voidheart',
  'starfall',
] as const;

export type RiftboundBoulderForm = (typeof RIFTBOUND_BOULDER_FORMS)[number];

/** The form an entity's `mountForm` names; anything out of range reads as the first. */
export function riftboundBoulderForm(index: number | undefined): RiftboundBoulderForm {
  return RIFTBOUND_BOULDER_FORMS[index ?? 0] ?? RIFTBOUND_BOULDER_FORMS[0];
}
