// The EXTRA ACTION press, shared by its three triggers: the bound keys (one per
// slot), the pad button carrying that bind, and a click or tap on a button
// (src/ui/hud/extra_action/). The press is the ordinary cast command with the
// EXTRA_ACTION_ABILITY_ID sentinel (src/sim/extra_action.ts), so the server
// validates everything; this only keeps a key pressed with no button on screen
// from sending a cast the sim would refuse with an error toast.

import { EXTRA_ACTION_SLOT_ABILITY_IDS, extraActionForSlot } from '../sim/extra_action';
import type { IWorld } from '../world_api';

export type ExtraActionWorld = Pick<IWorld, 'player' | 'castAbility'>;

/** Press one extra action slot (0 = the big button) if the local player holds an
 *  action there. True when it sent. */
export function pressExtraAction(world: ExtraActionWorld, slot = 0): boolean {
  const p = world.player;
  const id = EXTRA_ACTION_SLOT_ABILITY_IDS[slot];
  if (!id || p.dead || !extraActionForSlot(p, slot)) return false;
  world.castAbility(id);
  return true;
}
