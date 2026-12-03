// Saved builds as action-bar slots: a build dragged out of the talents window's
// loadout menu onto any configurable slot loads that build when pressed, the same
// switch the menu row performs. This is the pure half: which ids are valid, what a
// slot paints for the build it names, and the rename that keeps slots pointing at a
// build whose name changed. Nothing here touches the DOM or the world.
//
// A build slot names its build by NAME, not by index. Saves already key an
// overwrite on the name (sim/progression/talents.ts), so a name is the build's
// identity, and an index would point at a different build after any delete. A
// build slot is presentation state like a pet slot: the server stores it inside
// the action-bar layout and never acts on it, and a press runs the ordinary
// IWorld loadout switch.

import type { SavedLoadout } from '../../../sim/content/talents';
import type { PlayerClass } from '../../../sim/types';
import type { HotbarAction } from './hotbar';

/** The longest name a saved build can carry (saveTalentLoadout's slice). */
export const BUILD_SLOT_NAME_MAX = 24;

export function isBuildSlotName(id: string): boolean {
  return id.length > 0 && id.length <= BUILD_SLOT_NAME_MAX && id.trim() === id;
}

/** The icon key prefix a build slot emits: `build:<class>:<specId>` (the spec may be
 *  empty). The class rides along because two classes can share a spec id. */
export const BUILD_ICON_PREFIX = 'build:';

export interface BuildSlotState {
  /** The loadout index the slot resolves to, or -1 once no build has the name. */
  index: number;
  active: boolean;
  hasGear: boolean;
  iconKey: string;
}

/** Resolve a build slot against the live saved builds. */
export function buildSlotState(
  name: string,
  loadouts: readonly SavedLoadout[],
  activeIndex: number,
  cls: PlayerClass | null,
): BuildSlotState {
  const index = loadouts.findIndex((loadout) => loadout.name === name);
  const loadout = index >= 0 ? loadouts[index] : undefined;
  return {
    index,
    active: index >= 0 && index === activeIndex,
    hasGear: loadout?.gear !== undefined,
    iconKey: `${BUILD_ICON_PREFIX}${cls ?? ''}:${loadout?.alloc.spec ?? ''}`,
  };
}

/** True when another build (not `index`) already uses `name`. */
export function buildNameTaken(
  loadouts: readonly SavedLoadout[],
  index: number,
  name: string,
): boolean {
  return loadouts.some((loadout, savedIndex) => savedIndex !== index && loadout.name === name);
}

/** Repoint every slot naming `from` at `to`. Returns null when no slot changed, so
 *  the caller skips a layout save it does not need. */
export function renameBuildSlots(
  actions: readonly HotbarAction[],
  from: string,
  to: string,
): HotbarAction[] | null {
  if (from === to) return null;
  let changed = false;
  const next = actions.map((action) => {
    if (action?.type !== 'build' || action.id !== from) return action;
    changed = true;
    return { type: 'build' as const, id: to };
  });
  return changed ? next : null;
}
