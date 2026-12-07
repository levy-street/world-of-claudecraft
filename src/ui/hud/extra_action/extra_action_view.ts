// The EXTRA ACTION button's pure core: world state in, the button's render model out.
//
// The button exists only while the local player wears an aura some EXTRA_ACTIONS row
// grants (src/sim/extra_action.ts extraActionFor, the same lookup the sim's press uses),
// so the HUD can never offer a button the server would refuse. Everything it shows is
// derived here: which action, how long the granting aura has left (the fight's clock on
// this job: Abyssal Corruption kills when it runs out), whether that clock is in its last
// seconds, and how far the action's own channel has run on the player's cast bar.
//
// DOM-free and allocation-light: one state object is mutated in place per call
// (tests/util/alloc_probe.ts), and the same input from a Sim-shaped or a ClientWorld-shaped
// player yields the same output (tests/extra_action_view.test.ts).

import {
  EXTRA_ACTION_CAST_ID,
  type ExtraActionDef,
  extraActionFor,
} from '../../../sim/extra_action';

/** Below this many seconds on the granting aura the button turns urgent. */
export const EXTRA_ACTION_URGENT_SEC = 3;

/** The slice of the local player the button reads (both worlds carry it). */
export interface ExtraActionInput {
  dead: boolean;
  auras: readonly { id: string; remaining: number; duration: number }[];
  castingAbility: string | null;
  castRemaining: number;
  castTotal: number;
  /** The bound key's label ('' when unbound): drawn as the keycap. */
  keyLabel: string;
}

export interface ExtraActionState {
  visible: boolean;
  /** The action the button presses; null while hidden. */
  def: ExtraActionDef | null;
  /** Icon id (an ABILITY_RECIPES row in src/ui/icons.ts); '' while hidden. */
  iconId: string;
  /** Seconds left on the granting aura, rounded UP while calm, to tenths when urgent. */
  countdown: number;
  /** Fraction digits the countdown is printed with (1 only while urgent). */
  countdownDigits: 0 | 1;
  /** Granting aura remaining over its duration, 0..1 (the draining rim). */
  remainingFrac: number;
  urgent: boolean;
  /** The action's own channel is running on the player's cast bar. */
  channeling: boolean;
  /** Channel progress 0..1 (0 while not channelling). */
  channelFrac: number;
  keyLabel: string;
}

export function createExtraActionState(): ExtraActionState {
  return {
    visible: false,
    def: null,
    iconId: '',
    countdown: 0,
    countdownDigits: 0,
    remainingFrac: 0,
    urgent: false,
    channeling: false,
    channelFrac: 0,
    keyLabel: '',
  };
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Fill `out` for this frame and return it (the same object every call). */
export function extraActionState(
  input: ExtraActionInput,
  out: ExtraActionState = createExtraActionState(),
): ExtraActionState {
  const def = input.dead ? null : extraActionFor(input);
  if (!def) {
    out.visible = false;
    out.def = null;
    out.iconId = '';
    out.countdown = 0;
    out.countdownDigits = 0;
    out.remainingFrac = 0;
    out.urgent = false;
    out.channeling = false;
    out.channelFrac = 0;
    out.keyLabel = input.keyLabel;
    return out;
  }
  let remaining = 0;
  let duration = 0;
  for (const a of input.auras) {
    if (a.id === def.auraId) {
      remaining = Math.max(0, a.remaining);
      duration = a.duration;
      break;
    }
  }
  const urgent = remaining < EXTRA_ACTION_URGENT_SEC;
  out.visible = true;
  out.def = def;
  out.iconId = def.id;
  out.urgent = urgent;
  out.countdownDigits = urgent ? 1 : 0;
  // Calm: whole seconds rounded up, so the digit never reads 0 while time remains.
  // Urgent: tenths rounded up for the same reason, the last seconds being the ones a
  // player is weighing a press against.
  out.countdown = urgent ? Math.ceil(remaining * 10) / 10 : Math.ceil(remaining);
  out.remainingFrac = duration > 0 ? clamp01(remaining / duration) : 0;
  const channeling = input.castingAbility === EXTRA_ACTION_CAST_ID && input.castTotal > 0;
  out.channeling = channeling;
  out.channelFrac = channeling ? clamp01(1 - input.castRemaining / input.castTotal) : 0;
  out.keyLabel = input.keyLabel;
  return out;
}
