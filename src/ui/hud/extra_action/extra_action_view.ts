// The EXTRA ACTION buttons' pure core: world state in, one button's render model out.
//
// A slot's button exists only while the local player wears an aura some EXTRA_ACTIONS row
// grants for that slot (src/sim/extra_action.ts extraActionForSlot, the same lookup the
// sim's press uses), so the HUD can never offer a button the server would refuse.
// Everything it shows is derived here: which action, how long the granting aura has left
// (the fight's clock on this job: Abyssal Corruption kills when it runs out) or, for a
// METER aura (def.meterMax: Mavrok's heat), how full it is, whether that reading is in its
// danger band, the action's own cooldown, and how far its channel has run on the cast bar.
//
// DOM-free and allocation-light: one state object is mutated in place per call
// (tests/util/alloc_probe.ts), and the same input from a Sim-shaped or a ClientWorld-shaped
// player yields the same output (tests/extra_action_view.test.ts).

import {
  type ExtraActionDef,
  extraActionCastId,
  extraActionCooldownKey,
  extraActionForSlot,
} from '../../../sim/extra_action';

/** Below this many seconds on the granting aura the button turns urgent. */
export const EXTRA_ACTION_URGENT_SEC = 3;
/** A meter at or above this share of its max turns the button urgent (heat about to burn). */
export const EXTRA_ACTION_METER_URGENT = 0.85;

/** The slice of the local player the button reads (both worlds carry it). */
export interface ExtraActionInput {
  /** Which button (0 = the big one). */
  slot: number;
  dead: boolean;
  auras: readonly { id: string; remaining: number; duration: number; stacks?: number }[];
  /** The player's cooldown map (seconds left by key); extra actions ride it too. */
  cooldowns: ReadonlyMap<string, number>;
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
  /** The granting aura is a meter: `countdown` is its value, not seconds. */
  meter: boolean;
  /** The action's own cooldown is running (`countdown` then shows it). */
  cooling: boolean;
  /** A meter below the press's minimum (def.meterMin): shown, but not ready yet. */
  short: boolean;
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
    meter: false,
    cooling: false,
    short: false,
    keyLabel: '',
  };
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Fill `out` for this frame and return it (the same object every call). */
export function extraActionState(
  input: ExtraActionInput,
  out: ExtraActionState = createExtraActionState(),
): ExtraActionState {
  const def = input.dead ? null : extraActionForSlot(input, input.slot);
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
    out.meter = false;
    out.cooling = false;
    out.short = false;
    out.keyLabel = input.keyLabel;
    return out;
  }
  let remaining = 0;
  let duration = 0;
  let stacks = 0;
  for (const a of input.auras) {
    if (def.auraIds.includes(a.id)) {
      remaining = Math.max(0, a.remaining);
      duration = a.duration;
      stacks = a.stacks ?? 0;
      break;
    }
  }
  out.visible = true;
  out.def = def;
  out.iconId = def.id;
  const cooldown = Math.max(0, input.cooldowns.get(extraActionCooldownKey(def)) ?? 0);
  out.cooling = cooldown > 0;
  const meterMax = def.meterMax ?? 0;
  out.meter = meterMax > 0;
  if (out.meter) {
    // A meter (heat): the reading and the fill are the stacks; urgent near the top.
    const frac = clamp01(stacks / meterMax);
    out.urgent = frac >= EXTRA_ACTION_METER_URGENT;
    out.countdownDigits = 0;
    out.countdown = Math.floor(stacks);
    out.remainingFrac = frac;
    out.short = def.meterMin !== undefined && stacks < def.meterMin;
  } else {
    out.short = false;
    const urgent = remaining < EXTRA_ACTION_URGENT_SEC;
    out.urgent = urgent;
    out.countdownDigits = urgent ? 1 : 0;
    // Calm: whole seconds rounded up, so the digit never reads 0 while time remains.
    // Urgent: tenths rounded up for the same reason, the last seconds being the ones a
    // player is weighing a press against.
    out.countdown = urgent ? Math.ceil(remaining * 10) / 10 : Math.ceil(remaining);
    out.remainingFrac = duration > 0 ? clamp01(remaining / duration) : 0;
  }
  if (out.cooling) {
    // The action's own cooldown reads in place of the clock until it is ready again.
    out.countdownDigits = cooldown < 1 ? 1 : 0;
    out.countdown = cooldown < 1 ? Math.ceil(cooldown * 10) / 10 : Math.ceil(cooldown);
  }
  const channeling = input.castingAbility === extraActionCastId(def) && input.castTotal > 0;
  out.channeling = channeling;
  out.channelFrac = channeling ? clamp01(1 - input.castRemaining / input.castTotal) : 0;
  out.keyLabel = input.keyLabel;
  return out;
}
