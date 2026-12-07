// The EXTRA ACTION button: an encounter-granted one-button action (the classic
// "big button" a boss fight hands a player for one job). Reusable by design:
// a fight grants the button by putting an aura on the player, and the button
// is whatever EXTRA_ACTIONS row names that aura. Phase 1 consumer: Krellun's
// Abyssal Corruption and its Purify (rift/rift_boss_kit/tide.ts).
//
// Wire: the press is the ordinary `cast` command with EXTRA_ACTION_ABILITY_ID
// (casting_lifecycle.ts castAbility routes it here before any spellbook
// lookup), so the online client sends nothing new and the server validates
// everything. The channel rides the player's own cast bar under
// EXTRA_ACTION_CAST_ID: moving or a stun breaks it like any cast, damage does
// not push it back, and while it runs the player cannot cast or swing.
//
// This file is the PURE half (the def table + lookups the HUD also reads);
// the sim half that starts and completes the channel is extra_action_run.ts.

import { RIFT_KIT_AURA, RIFT_KIT_TUNING } from './content/rift/rift_boss_kit_tuning';

/** The ability id the client casts to press the button. Never a spellbook id. */
export const EXTRA_ACTION_ABILITY_ID = 'extra_action';
/** The player's cast-bar sentinel while an extra action channels. */
export const EXTRA_ACTION_CAST_ID = 'extra_action_channel';

export interface ExtraActionDef {
  /** Stable action id (the handler key, the i18n key, the icon key). */
  id: string;
  /** The aura that grants the button while the player wears it. */
  auraId: string;
  /** English name (localized on the client by id). */
  name: string;
  /** Channel length in seconds (0 = instant). */
  channelSec: number;
}

export const EXTRA_ACTIONS: readonly ExtraActionDef[] = [
  {
    id: 'rift_purify',
    auraId: RIFT_KIT_AURA.corruption,
    name: 'Purify',
    channelSec: RIFT_KIT_TUNING.corruption.purifySec,
  },
];

/** The button an entity currently has (the first granting aura wins), or null. */
export function extraActionFor(e: { auras: readonly { id: string }[] }): ExtraActionDef | null {
  for (const def of EXTRA_ACTIONS) {
    if (e.auras.some((a) => a.id === def.auraId)) return def;
  }
  return null;
}

export function isExtraActionCast(castId: string | null | undefined): boolean {
  return castId === EXTRA_ACTION_CAST_ID;
}
