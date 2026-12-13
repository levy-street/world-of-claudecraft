// The forge pair's wire dispatch (server/rift_forge_dispatch.ts).
//
// Pins: each well-formed frame reaches its sim method with the exact argument
// order the Sim wrappers expect (item, [stat | gem], pid, slot), a slot reads
// as undefined for anything but an integer (never 0), and every malformed
// shape (no item, no stat, no gem, a non-forge token) returns null so the
// caller sends no ack, the same silence every other malformed command gets.

import { describe, expect, it } from 'vitest';
import { dispatchRiftCommand } from '../server/rift_forge_dispatch';
import type { RiftForgeResult } from '../src/sim/rift/progression';

function recorder() {
  const calls: unknown[][] = [];
  const ok = (action: RiftForgeResult['action']): RiftForgeResult => ({
    ok: true,
    action,
    itemId: 'band',
  });
  return {
    calls,
    sim: {
      upgradeRiftItem: (...args: unknown[]) => {
        calls.push(['upgrade', ...args]);
        return ok('upgrade');
      },
      socketRiftGem: (...args: unknown[]) => {
        calls.push(['socket', ...args]);
        return ok('socket');
      },
    },
  };
}

describe('dispatchRiftCommand', () => {
  it('routes both tokens with the Sim wrapper argument order', () => {
    const { calls, sim } = recorder();
    expect(
      dispatchRiftCommand(sim as never, { cmd: 'rift_upgrade_item', item: 'band', slot: 3 }, 7)?.ok,
    ).toBe(true);
    expect(
      dispatchRiftCommand(
        sim as never,
        { cmd: 'rift_socket_gem', item: 'band', gem: 'rift_gem_azure', slot: '2' },
        7,
      ),
    ).toMatchObject({ action: 'socket' });
    expect(calls).toEqual([
      ['upgrade', 'band', 7, 3],
      // A string slot is not an integer: undefined, never 0 or 2.
      ['socket', 'band', 'rift_gem_azure', 7, undefined],
    ]);
  });

  it('answers null (no ack) for every malformed shape without touching the sim', () => {
    const { calls, sim } = recorder();
    expect(dispatchRiftCommand(sim as never, { cmd: 'rift_upgrade_item' }, 7)).toBeNull();
    expect(dispatchRiftCommand(sim as never, { cmd: 'rift_upgrade_item', item: 4 }, 7)).toBeNull();
    // The retired forge enchant is a no-op tombstone in game.ts, never a
    // forge frame: the dispatcher does not know the token.
    expect(
      dispatchRiftCommand(
        sim as never,
        { cmd: 'rift_enchant_item', item: 'band', stat: 'critRating' },
        7,
      ),
    ).toBeNull();
    expect(
      dispatchRiftCommand(sim as never, { cmd: 'rift_socket_gem', item: 'band', gem: 1 }, 7),
    ).toBeNull();
    expect(dispatchRiftCommand(sim as never, { cmd: 'salvage_item', item: 'band' }, 7)).toBeNull();
    expect(calls).toEqual([]);
  });
  it('parses every rift_band_forge op strictly and forwards the request with the pid', () => {
    const calls: unknown[][] = [];
    const sim = {
      riftBandForge: (...args: unknown[]) => {
        calls.push(args);
        return { ok: true, op: (args[0] as { op: string }).op };
      },
    };
    const send = (msg: Record<string, unknown>) =>
      dispatchRiftCommand(sim as never, { cmd: 'rift_band_forge', ...msg }, 9);
    expect(send({ op: 'forge' })?.ok).toBe(true);
    send({ op: 'reframe', frameSlot: 4, preview: '0:0:2:1' });
    send({ op: 'forge', frameSlot: 4 });
    send({ op: 'forge', frameSlot: 255 });
    send({ op: 'insert', socket: 2, gem: 'rift_gem_azure' });
    send({ op: 'remove', socket: 0 });
    send({ op: 'rankUp' });
    send({ op: 'transmute', gem: 'rift_gem_amber_d', colour: 'onyx' });
    send({ op: 'buyPattern', colour: 'verdant' });
    expect(calls).toEqual([
      [{ op: 'forge' }, 9],
      [{ op: 'reframe', frameSlot: 4, preview: '0:0:2:1' }, 9],
      [{ op: 'forge', frameSlot: 4 }, 9],
      [{ op: 'forge', frameSlot: 255 }, 9],
      [{ op: 'insert', socket: 2, gemId: 'rift_gem_azure' }, 9],
      [{ op: 'remove', socket: 0 }, 9],
      [{ op: 'rankUp' }, 9],
      [{ op: 'transmute', gemId: 'rift_gem_amber_d', colour: 'onyx' }, 9],
      [{ op: 'buyPattern', colour: 'verdant' }, 9],
    ]);
  });

  it('answers null for every malformed rift_band_forge frame without touching the sim', () => {
    const calls: unknown[][] = [];
    const sim = {
      riftBandForge: (...args: unknown[]) => {
        calls.push(args);
        return { ok: true, op: 'forge' };
      },
    };
    const bad: Record<string, unknown>[] = [
      {},
      { op: 'enchant' },
      { op: 7 },
      { op: 'reframe', frameSlot: 1 },
      { op: 'reframe', frameSlot: -1, preview: 'x' },
      { op: 'forge', frameSlot: '2' },
      { op: 'forge', frameSlot: 1.5 },
      { op: 'forge', frameSlot: -1 },
      { op: 'forge', frameSlot: 256 },
      { op: 'forge', frameSlot: Number.MAX_SAFE_INTEGER },
      { op: 'insert', socket: 4, gem: 'rift_gem_azure' },
      { op: 'insert', socket: -1, gem: 'rift_gem_azure' },
      { op: 'insert', socket: 1.5, gem: 'rift_gem_azure' },
      { op: 'insert', socket: '1', gem: 'rift_gem_azure' },
      { op: 'insert', socket: 1 },
      { op: 'insert', socket: 1, gem: 3 },
      { op: 'insert', socket: 1, gem: 'x'.repeat(65) },
      { op: 'remove' },
      { op: 'remove', socket: 9 },
      { op: 'transmute', gem: 'rift_gem_amber_d' },
      { op: 'transmute', gem: 'rift_gem_amber_d', colour: 'teal' },
      { op: 'transmute', colour: 'onyx' },
      { op: 'buyPattern' },
      { op: 'buyPattern', colour: 'toString' },
    ];
    for (const msg of bad) {
      expect(
        dispatchRiftCommand(sim as never, { cmd: 'rift_band_forge', ...msg }, 9),
        JSON.stringify(msg),
      ).toBeNull();
    }
    expect(calls).toEqual([]);
  });
});
