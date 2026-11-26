// Saved sets on the HUD: the public surface Hud and the character sheet compose.
// See ./CLAUDE.md for the split between this directory and the sim's
// src/sim/progression/class_sets.ts.

export { type SetActionBar, SetController, type SetControllerDeps } from './set_controller';
export { SET_PREFS_PREFIX, SetDevicePrefs, type SetPrefSource } from './set_device_prefs';
export { SetsPanel, type SetsPanelDeps } from './sets_panel';

import type { SetPrefSource } from './set_device_prefs';

/** The three device-pref families a set snapshots, from their live owners. A
 *  missing owner (a controller not built on this surface) is skipped. */
export function setPrefSources(
  ...owners: (
    | { storageKey: string; reload?(): void; reloadFromStorage?(): void }
    | null
    | undefined
  )[]
): SetPrefSource[] {
  const out: SetPrefSource[] = [];
  for (const owner of owners) {
    if (!owner) continue;
    out.push({
      storageKey: () => owner.storageKey,
      reload: () => (owner.reloadFromStorage ? owner.reloadFromStorage() : owner.reload?.()),
    });
  }
  return out;
}
