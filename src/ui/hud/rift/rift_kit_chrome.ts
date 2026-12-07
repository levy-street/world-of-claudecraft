// The ranked-rift boss kits' HUD chrome, composed: the EXTRA ACTION button
// (src/ui/hud/extra_action/, generic over every EXTRA_ACTIONS row) and Durgan Riftsunder's
// duel frame (rift_duel_frame.ts). One factory and one paint, so the HUD coordinator holds
// a single field for the kit's player-facing surfaces instead of growing one per surface.
// Each half still owns its element, its pure core and its painter; this only sequences
// them.

import type { IWorld } from '../../../world_api';
import type { PainterHostWriters } from '../../painter_host';
import { createExtraActionButton, type ExtraActionButtonDeps } from '../extra_action';
import { createRiftDuelFrame } from './rift_duel_frame';

export interface RiftKitChrome {
  /** Paint one frame of both surfaces from the live world. */
  paint(): void;
}

export function createRiftKitChrome(
  doc: Document,
  writers: PainterHostWriters,
  /** Resolved per call: the HUD's field initializers run before its world is assigned. */
  world: () => IWorld,
  /** The extra action button's HUD capabilities (hover card, touch peek, key bindings). */
  deps: ExtraActionButtonDeps = {},
): RiftKitChrome {
  const extraAction = createExtraActionButton(doc, writers, world, deps);
  const duel = createRiftDuelFrame(doc, writers, world);
  return {
    paint(): void {
      extraAction.paint();
      duel.paint();
    },
  };
}
