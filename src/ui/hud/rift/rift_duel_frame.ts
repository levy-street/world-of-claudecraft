// Durgan Riftsunder's duel frame, the composition seam: one factory the rift kit chrome
// (rift_kit_chrome.ts) holds and paints. Element lookup, the name lookup over the live roster and the per-frame state
// live here, so the coordinator only knows that a frame exists and when to paint it.

import type { IWorld } from '../../../world_api';
import { entityDisplayName } from '../../entity_display_core';
import type { PainterHostWriters } from '../../painter_host';
import { RiftDuelPainter } from './rift_duel_painter';
import { createRiftDuelState, riftDuelState } from './rift_duel_view';

export interface RiftDuelFrame {
  paint(): void;
  hide(): void;
}

/**
 * Build the frame over an existing `#rift-duel-frame` element; a no-op frame when the
 * document has none (the narrower test and editor hosts).
 */
export function createRiftDuelFrame(
  doc: Document,
  writers: PainterHostWriters,
  /** Resolved per call: the HUD's field initializers run before its world is assigned. */
  world: () => IWorld,
): RiftDuelFrame {
  const root = doc.getElementById('rift-duel-frame');
  if (!root) return { paint: () => {}, hide: () => {} };
  const painter = new RiftDuelPainter(writers, root);
  const state = createRiftDuelState();
  let w: IWorld | null = null;
  // One closure for the life of the frame (not one per paint).
  const nameOf = (id: number): string => {
    const e = w?.entities.get(id);
    return e ? entityDisplayName(e) : '';
  };
  return {
    paint(): void {
      w = world();
      painter.paint(riftDuelState(w.riftBossKit(), w.playerId, nameOf, state));
    },
    hide(): void {
      painter.hide();
    },
  };
}
