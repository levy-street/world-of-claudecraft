// The run part of a player's /who and social location inside a delve or a
// rift: "Endless, Floor 23", "Daily, Floor 4", "Descent, Floor 2" or
// "Standard, Floor 1". The server appends it to the instance name
// ("The Collapsed Reliquary: Endless, Floor 23"); the client's localizeZone
// (ui/server_i18n.ts) splits that back apart to translate each piece, so the
// English words here are a wire format: keep them in step with
// WHO_RUN_ZONE there.
//
// Floors count every floor of the run, its own and the Endless ones.
//
// src/sim-pure: no DOM/Three, no rng or clock.

import type { RiftInstance } from '../rift/types';
import type { DelveRun } from '../types';

export type WhoRunMode = 'Standard' | 'Descent' | 'Daily' | 'Endless';

function modeOf(mode: 'standard' | 'descent', daily: boolean, endless: boolean): WhoRunMode {
  if (endless) return 'Endless';
  if (daily) return 'Daily';
  return mode === 'descent' ? 'Descent' : 'Standard';
}

/** "Endless, Floor 23" for a delve run. */
export function delveRunWhoSuffix(run: DelveRun): string {
  const mode = modeOf(run.mode, !!run.daily, !!run.endless);
  return `${mode}, Floor ${run.floorIndex + 1}`;
}

/** "Descent, Floor 5" for a rift run (Endless laps keep counting). */
export function riftRunWhoSuffix(inst: RiftInstance): string {
  const endless = inst.endless !== null && inst.endless > 0;
  const floor = endless ? inst.endlessStartDepth + (inst.endless ?? 0) : inst.floorIndex + 1;
  return `${modeOf(inst.mode, inst.daily !== null, endless)}, Floor ${floor}`;
}
