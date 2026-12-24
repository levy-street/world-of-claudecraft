// The EXTRA ACTION buttons' composition seam: one factory, held and painted by the rift
// kit chrome (src/ui/hud/rift/rift_kit_chrome.ts) and reusable by any future encounter.
// The buttons sit above the chat box (bottom left); each time they appear the box is
// measured once and its edges handed to the stylesheet (extraActionChatSeat).
//
// Mirrors createShardpikeBar: the coordinator knows that a button exists and when to paint
// it, nothing else. Element lookup, the press, and turning the local player into the
// button's state all live here. The press is the SAME helper the key bind and the pad use
// (src/game/extra_action_press.ts), so the three triggers can never disagree about when
// the button may fire.

import { pressExtraAction } from '../../../game/extra_action_press';
import { keyLabel } from '../../../game/keybinds';
import { EXTRA_ACTION_SLOTS } from '../../../sim/extra_action';
import type { IWorld } from '../../../world_api';
import { INTERFACE_UNLOCKED_BODY_CLASS } from '../../interface_unlock';
import type { PainterHostWriters } from '../../painter_host';
import { ExtraActionPainter, type ExtraActionPainterDeps } from './extra_action_painter';
import {
  createExtraActionState,
  type ExtraActionInput,
  type ExtraActionState,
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

/** The bind id of slot 0 (src/game/keybinds.ts BIND_ACTIONS). */
export const EXTRA_ACTION_BIND_ID = 'extraAction';
/** Every slot's bind id, in slot order. */
export const EXTRA_ACTION_BIND_IDS = [EXTRA_ACTION_BIND_ID, 'extraAction2', 'extraAction3'];

/**
 * Build the buttons over an existing `#extra-action` element: one slot element per
 * EXTRA_ACTION_SLOTS, minted once here, each with its own painter, view state and input
 * bag. The root shows while any slot does.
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
  const slots: {
    painter: ExtraActionPainter;
    state: ExtraActionState;
    input: ExtraActionInput;
  }[] = [];
  for (let slot = 0; slot < EXTRA_ACTION_SLOTS; slot++) {
    const el = doc.createElement('div');
    el.className = slot === 0 ? 'xa-slot xa-main' : 'xa-slot xa-side';
    el.dataset.slot = String(slot);
    root.append(el);
    slots.push({
      painter: new ExtraActionPainter(writers, el, () => pressExtraAction(world(), slot), deps),
      state: createExtraActionState(),
      // One input bag per slot re-filled per frame, so a steady frame allocates nothing.
      input: {
        slot,
        dead: false,
        auras: [],
        cooldowns: EMPTY_COOLDOWNS,
        castingAbility: null,
        castRemaining: 0,
        castTotal: 0,
        keyLabel: '',
      },
    });
  }
  let shown = false;
  return {
    paint(): void {
      const p = world().player;
      const binds = deps.keybinds?.();
      let any = false;
      for (let i = 0; i < slots.length; i++) {
        const { painter, state, input } = slots[i];
        const code = binds?.codesForAction(EXTRA_ACTION_BIND_IDS[i])[0];
        input.dead = p.dead;
        input.auras = p.auras;
        input.cooldowns = p.cooldowns;
        input.castingAbility = p.castingAbility;
        input.castRemaining = p.castRemaining;
        input.castTotal = p.castTotal;
        input.keyLabel = code ? keyLabel(code) : '';
        painter.paint(extraActionState(input, state));
        if (state.visible) any = true;
      }
      // Seat it above the chat box each time it appears (one layout read per
      // appearance, never per frame): the player may have moved or resized the chat.
      // The interface editor's placeholder is an appearance too: it must show the seat
      // the button will really take, or an unmoved frame would lie about where it is.
      const showing = any || doc.body.classList.contains(INTERFACE_UNLOCKED_BODY_CLASS);
      if (showing && !shown) seatAboveChat(doc, root, writers);
      shown = showing;
      writers.toggleClass(root, 'xa-live', any);
      writers.setDisplay(root, any ? 'flex' : 'none');
    },
    hide(): void {
      for (const s of slots) s.painter.hide();
      writers.toggleClass(root, 'xa-live', false);
      writers.setDisplay(root, 'none');
      shown = false;
    },
  };
}

const EMPTY_COOLDOWNS: ReadonlyMap<string, number> = new Map();

/** The chat box the buttons sit above (index.html). */
export const EXTRA_ACTION_CHAT_ID = 'chatlog-wrap';

/**
 * Where the buttons sit: the chat box's left edge and its top, as px from the left and
 * the bottom of the viewport, or null when there is no visible chat to sit above (the
 * stylesheet's fallbacks then place it over the default chat). Pure so the placement is
 * pinned without a layout engine.
 */
export function extraActionChatSeat(
  chat: { left: number; top: number; width: number; height: number } | null,
  viewportHeight: number,
): { left: number; top: number } | null {
  if (!chat || chat.width <= 0 || chat.height <= 0 || viewportHeight <= 0) return null;
  return {
    left: Math.max(0, Math.round(chat.left)),
    top: Math.max(0, Math.round(viewportHeight - chat.top)),
  };
}

function seatAboveChat(doc: Document, root: HTMLElement, writers: PainterHostWriters): void {
  const chat = doc.getElementById(EXTRA_ACTION_CHAT_ID);
  const seat = extraActionChatSeat(
    chat ? chat.getBoundingClientRect() : null,
    doc.defaultView?.innerHeight ?? 0,
  );
  writers.setStyleProp(root, '--xa-chat-left', seat ? `${seat.left}px` : '');
  writers.setStyleProp(root, '--xa-chat-top', seat ? `${seat.top}px` : '');
}
