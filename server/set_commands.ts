// The class set commands' server arms (save, the legacy positional save, rename,
// apply, delete). The case labels stay in server/game.ts's command switch,
// which the command-schema suite scans; the bodies live here so the dispatch
// monolith does not grow (the market_commands precedent).
//
// Save, rename and apply share the per-session set-write throttle
// (server/set_write_throttle.ts) and mark the heavy self only once a frame is
// accepted (HEAVY_SELF_ARM_MARKED_CMDS in server/heavy_self.ts): a malformed or
// throttled frame buys neither a sim call nor a heavy re-serialize. Delete is
// not metered: it never resends more than the list it shrinks.

import type { Sim } from '../src/sim/sim';
import { parseSaveSetRequest, parseTalentLoadoutIndex } from '../src/sim/talent_allocation_input';

export interface SetCommandHost {
  sim: Pick<Sim, 'saveSet' | 'renameLoadout' | 'switchLoadout' | 'deleteLoadout'>;
  pid: number;
  /** Spend one token from the session's set-write budget; false drops the frame. */
  allow(): boolean;
  /** The frame passed validation and the throttle and is about to reach the sim. */
  accepted(): void;
}

/** Dispatch one class set command; a command this module does not own is ignored. */
export function dispatchSetCommand(
  command: string,
  msg: Record<string, unknown>,
  host: SetCommandHost,
): void {
  const { sim, pid } = host;
  const pass = (): boolean => {
    if (!host.allow()) return false;
    host.accepted();
    return true;
  };
  switch (command) {
    case 'saveLoadout':
    case 'saveSet': {
      const request = parseSaveSetRequest(msg);
      if (request && pass()) sim.saveSet(request, pid);
      return;
    }
    case 'renameLoadout': {
      const index = parseTalentLoadoutIndex(msg.index);
      if (index !== null && typeof msg.name === 'string' && pass()) {
        sim.renameLoadout(index, msg.name, pid);
      }
      return;
    }
    case 'switchLoadout': {
      const index = parseTalentLoadoutIndex(msg.index);
      if (index !== null && pass()) sim.switchLoadout(index, pid);
      return;
    }
    case 'deleteLoadout': {
      const index = parseTalentLoadoutIndex(msg.index);
      if (index !== null) sim.deleteLoadout(index, pid);
      return;
    }
  }
}
