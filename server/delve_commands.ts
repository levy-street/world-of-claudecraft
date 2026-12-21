// The delve command family, MOVED out of server/game.ts's dispatchMessage under
// the monolith ratchet (case bodies verbatim; `questSnap.resyncDelves(session)` and
// `this.sendCommandOutcome(session, msg, ok)` became the port's resync/outcome
// callbacks), plus the roguelike descent's three commands
// (docs/prd/delves-roguelike.md). Every input is validated here before it
// reaches the Sim, and the Sim re-validates against its own state: the client
// never decides an outcome (server authority).

import { DELVES } from '../src/sim/data';
import type { Sim } from '../src/sim/sim';
import { DELVE_ENTRY_MODES, type DelveEntryMode } from '../src/sim/types';
import type { CommandName } from '../src/world_api';
import { isPickAction } from './lockpick_action';

/** Every wire command this module owns (dispatchMessage routes them here). */
export const DELVE_COMMAND_NAMES = [
  'enter_delve',
  'leave_delve',
  'delve_interact',
  'companion_upgrade',
  'delve_rite_choose',
  'delve_buy',
  'lockpick_engage',
  'lockpick_action',
  'lockpick_abort',
  'collect_delve_chest_loot',
  'delve_votive_pick',
  'delve_votive_reroll',
  'delve_votive_ban',
  'delve_shrine_choose',
] as const satisfies readonly CommandName[];

export type DelveCommandName = (typeof DELVE_COMMAND_NAMES)[number];

/** Board-side commands (enter, buy, rank a companion) only work at the door. */
const DELVE_DOOR_RANGE = 12;
/** The run types a client may ask for ('resume' continues its own saved descent). */
const ENTRY_MODES: readonly DelveEntryMode[] = [...DELVE_ENTRY_MODES, 'resume'];
/** Votive, Omen and shrine ids are short catalog keys; anything longer is junk. */
const MAX_DESCENT_ID_LENGTH = 48;

export interface DelveCommandPort {
  sim: Sim;
  pid: number;
  /** Force the delve snapshot fields onto the next broadcast. */
  resync(): void;
  /** Answer a request-id'd command (delve_interact). */
  outcome(succeeded: boolean): void;
}

function descentId(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 && value.length <= MAX_DESCENT_ID_LENGTH
    ? value
    : null;
}

export function handleDelveCommand(
  port: DelveCommandPort,
  command: DelveCommandName,
  msg: Record<string, unknown>,
): void {
  const { sim, pid } = port;
  switch (command) {
    case 'enter_delve': {
      if (typeof msg.delveId !== 'string' || typeof msg.tierId !== 'string') break;
      const e = sim.entities.get(pid);
      const delve = DELVES[msg.delveId];
      if (!e || !delve || e.dead) break;
      if (Math.hypot(e.pos.x - delve.doorPos.x, e.pos.z - delve.doorPos.z) > DELVE_DOOR_RANGE)
        break;
      // An optional run type (the board's pick); anything else is a Descent, the
      // mode an older client that sends none always got.
      const mode: DelveEntryMode = ENTRY_MODES.find((known) => known === msg.mode) ?? 'descent';
      sim.enterDelveWithMode(msg.delveId, msg.tierId, mode, pid);
      port.resync();
      break;
    }
    case 'leave_delve': {
      const e = sim.entities.get(pid);
      if (!e || !sim.delveRunForPlayer(pid)) break;
      // Save and leave rides the same command; the sim checks a save is allowed.
      if (msg.save === true) sim.saveDescent(pid);
      else sim.leaveDelve(pid);
      port.resync();
      break;
    }
    case 'delve_interact': {
      port.outcome(typeof msg.objectId === 'number' && sim.delveInteract(msg.objectId, pid));
      break;
    }
    case 'companion_upgrade': {
      if (typeof msg.companionId !== 'string') break;
      const e = sim.entities.get(pid);
      if (!e || e.dead) break;
      // Geo-gate to the board NPC (at the delve door), like enter_delve / delve_buy:
      // the companion is ranked up at Brother Halven, not from anywhere in the world.
      const delve = Object.values(DELVES).find((d) => d.autoCompanionId === msg.companionId);
      if (
        !delve ||
        Math.hypot(e.pos.x - delve.doorPos.x, e.pos.z - delve.doorPos.z) > DELVE_DOOR_RANGE
      )
        break;
      sim.companionUpgrade(msg.companionId, pid);
      break;
    }
    case 'delve_rite_choose': {
      if (msg.intensity !== 'easy' && msg.intensity !== 'medium' && msg.intensity !== 'hard') break;
      sim.delveRiteChoose(msg.intensity, pid);
      break;
    }
    case 'delve_buy': {
      if (typeof msg.delveId !== 'string' || typeof msg.itemId !== 'string') break;
      const e = sim.entities.get(pid);
      const delve = DELVES[msg.delveId];
      if (!e || !delve || e.dead) break;
      // Geo-gate to the board NPC (at the delve door), like enter_delve.
      if (Math.hypot(e.pos.x - delve.doorPos.x, e.pos.z - delve.doorPos.z) > DELVE_DOOR_RANGE)
        break;
      sim.delveBuyShopItem(msg.delveId, msg.itemId, pid);
      port.resync();
      break;
    }
    case 'lockpick_engage': {
      if (typeof msg.objectId !== 'number') break;
      if (msg.ante !== 1 && msg.ante !== 2 && msg.ante !== 3) break;
      sim.lockpickEngage(msg.objectId, msg.ante, pid);
      break;
    }
    case 'lockpick_action': {
      if (!isPickAction(msg.action)) break;
      const sid = typeof msg.sid === 'string' ? msg.sid : undefined;
      sim.lockpickAction(msg.action, pid, sid);
      break;
    }
    case 'lockpick_abort': {
      const sid = typeof msg.sid === 'string' ? msg.sid : undefined;
      sim.lockpickAbort(pid, sid);
      break;
    }
    case 'collect_delve_chest_loot': {
      if (typeof msg.objectId !== 'number') break;
      sim.collectDelveChestLoot(msg.objectId, pid);
      break;
    }
    case 'delve_votive_pick': {
      const votiveId = descentId(msg.votiveId);
      if (votiveId) sim.delveVotivePick(votiveId, pid);
      break;
    }
    case 'delve_votive_reroll': {
      sim.delveVotiveReroll(pid);
      break;
    }
    case 'delve_votive_ban': {
      const votiveId = descentId(msg.votiveId);
      if (votiveId) sim.delveVotiveBan(votiveId, pid);
      break;
    }
    case 'delve_shrine_choose': {
      const choiceId = descentId(msg.choiceId);
      if (choiceId) sim.delveShrineChoose(choiceId, pid);
      break;
    }
  }
}
