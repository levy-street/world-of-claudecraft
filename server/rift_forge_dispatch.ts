// The Rift forge wire dispatch (rift_upgrade_item / rift_socket_gem, and the
// Riftforged Band Forge's rift_band_forge), lifted out of the GameServer
// command switch so the arms share one parse and one ack contract.
// (rift_enchant_item retired with the band item-level ladder; its token is a
// no-op tombstone arm in game.ts, never routed here.)
//
// The legacy pair parses the same shape (`item` required, `slot` an optional
// bag index that reads as undefined for anything but an integer, never as 0)
// and returns the sim's RiftForgeResult; rift_band_forge parses its request
// strictly (parseRiftBandForgeRequest below) and returns the sim's
// RiftBandForgeResult. Either way the caller answers the commandOutcome ack
// with `ok`. The client forge window awaits that ack (src/net/online.ts
// cmdWithOutcome), which is why a malformed frame returns null (no ack, the
// same silence every other malformed command gets) while a well-formed one
// always acks, refused or not. The sim re-validates everything (place gate,
// ownership, cost, gem identity), so nothing here trusts client data.

import type { RiftForgeResult } from '../src/sim/rift/progression';
import { RIFT_GEM_COLOURS, type RiftGemColour } from '../src/sim/rift/riftforged_band';
import type {
  RiftBandForgeRequest,
  RiftBandForgeResult,
} from '../src/sim/rift/riftforged_forge_types';
import type { Sim } from '../src/sim/sim';

type ForgeMessage = Readonly<Record<string, unknown>> & { cmd?: string };

/** The band socket count (two main, two secondary). */
const BAND_SOCKETS = 4;
/** Generous bound on an item id string on this token (real ids are short). */
const MAX_FORGE_ID_LENGTH = 64;
/** Generous exclusive bound on a bag index on this token (the backpack plus
 *  every equipped bag is far below it); the sim re-checks the real cell. */
const MAX_FRAME_SLOT = 256;

function parseSocket(v: unknown): number | null {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < BAND_SOCKETS ? v : null;
}

function parseFrameSlot(v: unknown): number | null {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < MAX_FRAME_SLOT ? v : null;
}

function parseId(v: unknown): string | null {
  return typeof v === 'string' && v.length > 0 && v.length <= MAX_FORGE_ID_LENGTH ? v : null;
}

function parseColour(v: unknown): RiftGemColour | null {
  return typeof v === 'string' && (RIFT_GEM_COLOURS as readonly string[]).includes(v)
    ? (v as RiftGemColour)
    : null;
}

/** Parse a rift_band_forge frame into a request, or null when it is
 *  malformed: an op outside the closed set, a socket that is not an integer
 *  0 to 3, a missing or non-string gem / colour, an unknown colour, or a
 *  frameSlot that is present but not an integer 0 to MAX_FRAME_SLOT - 1. */
export function parseRiftBandForgeRequest(msg: ForgeMessage): RiftBandForgeRequest | null {
  switch (msg.op) {
    case 'forge': {
      if (msg.frameSlot === undefined) return { op: 'forge' };
      const frameSlot = parseFrameSlot(msg.frameSlot);
      return frameSlot === null ? null : { op: 'forge', frameSlot };
    }
    case 'reframe': {
      const frameSlot = parseFrameSlot(msg.frameSlot);
      const preview = parseId(msg.preview);
      return frameSlot === null || !preview ? null : { op: 'reframe', frameSlot, preview };
    }
    case 'insert': {
      const socket = parseSocket(msg.socket);
      const gemId = parseId(msg.gem);
      return socket === null || gemId === null ? null : { op: 'insert', socket, gemId };
    }
    case 'remove': {
      const socket = parseSocket(msg.socket);
      return socket === null ? null : { op: 'remove', socket };
    }
    case 'rankUp':
      return { op: 'rankUp' };
    case 'transmute': {
      const gemId = parseId(msg.gem);
      const colour = parseColour(msg.colour);
      return gemId === null || colour === null ? null : { op: 'transmute', gemId, colour };
    }
    case 'buyPattern': {
      const colour = parseColour(msg.colour);
      return colour === null ? null : { op: 'buyPattern', colour };
    }
    default:
      return null;
  }
}

/** Run one forge command against the sim; null when the frame is malformed
 *  or names a non-forge token. Named for the copy-addressing guard, which
 *  derives `dispatchRiftCommand` from this module's name. */
export function dispatchRiftCommand(
  sim: Pick<Sim, 'upgradeRiftItem' | 'socketRiftGem' | 'riftBandForge'>,
  msg: ForgeMessage,
  pid: number,
): RiftForgeResult | RiftBandForgeResult | null {
  if (msg.cmd === 'rift_band_forge') {
    // The Frame copy rides `frameSlot` (a bounded integer bag index or
    // absent), range-checked with Number.isInteger inside the parse.
    const req = parseRiftBandForgeRequest(msg);
    return req ? sim.riftBandForge(req, pid) : null;
  }
  if (typeof msg.item !== 'string') return null;
  switch (msg.cmd) {
    case 'rift_upgrade_item': {
      // The optional bag index: an integer reads as itself, anything else as
      // undefined (never 0). Parsed in each arm so the copy-addressing guard
      // can see it beside the sim call.
      const slot = Number.isInteger(msg.slot) ? Number(msg.slot) : undefined;
      return sim.upgradeRiftItem(msg.item, pid, slot);
    }
    case 'rift_socket_gem': {
      if (typeof msg.gem !== 'string') return null;
      const slot = Number.isInteger(msg.slot) ? Number(msg.slot) : undefined;
      return sim.socketRiftGem(msg.item, msg.gem, pid, slot);
    }
    default:
      return null;
  }
}
