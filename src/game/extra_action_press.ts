// The EXTRA ACTION press, shared by its three triggers: the bound key, the pad
// button carrying that bind, and a click or tap on the button itself
// (src/ui/hud/extra_action/). The press is the ordinary cast command with the
// EXTRA_ACTION_ABILITY_ID sentinel (src/sim/extra_action.ts), so the server
// validates everything; this only keeps a key pressed with no button on screen
// from sending a cast the sim would refuse with an error toast.

import { EXTRA_ACTION_ABILITY_ID, extraActionFor } from '../sim/extra_action';
import type { IWorld } from '../world_api';

export type ExtraActionWorld = Pick<IWorld, 'player' | 'castAbility'>;

/** Press the extra action if the local player holds one. True when it sent. */
export function pressExtraAction(world: ExtraActionWorld): boolean {
  const p = world.player;
  if (p.dead || !extraActionFor(p)) return false;
  world.castAbility(EXTRA_ACTION_ABILITY_ID);
  return true;
}
