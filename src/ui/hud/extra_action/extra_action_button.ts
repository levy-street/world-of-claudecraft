// The EXTRA ACTION button's composition seam: one factory, held and painted by the rift
// kit chrome (src/ui/hud/rift/rift_kit_chrome.ts) and reusable by any future encounter.
//
// Mirrors createShardpikeBar: the coordinator knows that a button exists and when to paint
// it, nothing else. Element lookup, the press, and turning the local player into the
// button's state all live here. The press is the SAME helper the key bind and the pad use
// (src/game/extra_action_press.ts), so the three triggers can never disagree about when
// the button may fire.

import { pressExtraAction } from '../../../game/extra_action_press';
import { keyLabel } from '../../../game/keybinds';
import type { IWorld } from '../../../world_api';
import type { PainterHostWriters } from '../../painter_host';
import { ExtraActionPainter, type ExtraActionPainterDeps } from './extra_action_painter';
import {
  createExtraActionState,
  type ExtraActionInput,
  extraActionState,
} from './extra_action_view';

export interface ExtraActionButton {
  /** Paint one frame from the live world. */
  paint(): void;
  hide(): void;
}

/** The HUD capabilities the button needs. */
export interface ExtraActionButtonDeps extends ExtraActionPainterDeps {
  /** The live key bindings, for the keycap. Absent: the keycap stays empty. */
  keybinds?: () => { codesForAction(id: string): string[] };
}

/** The bind id (src/game/keybinds.ts BIND_ACTIONS). */
export const EXTRA_ACTION_BIND_ID = 'extraAction';

/**
 * Build the button over an existing `#extra-action` element.
 *
 * Returns a no-op button when the element is absent rather than throwing: the HUD is also
 * constructed in test and editor hosts that mount a narrower document.
 */
export function createExtraActionButton(
  doc: Document,
  writers: PainterHostWriters,
  /** Resolved per call: the HUD's field initializers run before its world is assigned. */
  world: () => IWorld,
  deps: ExtraActionButtonDeps = {},
): ExtraActionButton {
  const root = doc.getElementById('extra-action');
  if (!root) return { paint: () => {}, hide: () => {} };
  const painter = new ExtraActionPainter(writers, root, () => pressExtraAction(world()), deps);
  const state = createExtraActionState();
  // One input bag re-filled per frame, so a steady frame allocates nothing of its own.
  const input: ExtraActionInput = {
    dead: false,
    auras: [],
    castingAbility: null,
    castRemaining: 0,
    castTotal: 0,
    keyLabel: '',
  };
  return {
    paint(): void {
      const p = world().player;
      const code = deps.keybinds?.().codesForAction(EXTRA_ACTION_BIND_ID)[0];
      input.dead = p.dead;
      input.auras = p.auras;
      input.castingAbility = p.castingAbility;
      input.castRemaining = p.castRemaining;
      input.castTotal = p.castTotal;
      input.keyLabel = code ? keyLabel(code) : '';
      painter.paint(extraActionState(input, state));
    },
    hide(): void {
      painter.hide();
    },
  };
}
