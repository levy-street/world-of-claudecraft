// The client half of a saved-build switch: ask the authoritative world to switch,
// and restore the build's action bar only once that world confirms. Extracted from
// Hud (requestLoadoutSwitch / resolvePendingLoadoutBar) when a second caller
// arrived: a saved-build slot on the action bar, which switches by NAME
// (build_slot_core.ts) rather than by the index the talents window's menu row holds.
//
// Offline the Sim confirms synchronously, so the bar lands in the same call. Online
// ClientWorld confirms on its next snapshot, so the request parks and the per-frame
// poll applies it the moment activeLoadout reads the requested index. A refused
// switch (combat, a stale build) never confirms, and the parked bar is dropped after
// a few seconds rather than applied late or waited on forever.

import type { SavedLoadout, TalentAllocation } from '../sim/content/talents';

/** How long a parked bar waits for the world to confirm its switch. */
export const LOADOUT_SWITCH_CONFIRM_MS = 5000;

export interface LoadoutSwitchWorld {
  readonly loadouts: readonly SavedLoadout[];
  readonly activeLoadout: number;
  switchLoadout(index: number): void;
}

export interface LoadoutSwitchDeps {
  world(): LoadoutSwitchWorld;
  /** Restore a confirmed build's bar into the live slot map (and persist it). */
  applyBar(bar: (string | null)[], alloc: TalentAllocation): void;
  now(): number;
}

interface PendingBar {
  index: number;
  bar: (string | null)[];
  alloc: TalentAllocation;
  requestedAt: number;
}

export class LoadoutSwitch {
  private pending: PendingBar | null = null;

  constructor(private readonly deps: LoadoutSwitchDeps) {}

  /** Switch to the build at `index`, restoring `bar` once the world confirms. */
  request(index: number, bar: (string | null)[], alloc: TalentAllocation): void {
    const world = this.deps.world();
    world.switchLoadout(index);
    if (world.activeLoadout === index) {
      this.pending = null;
      this.deps.applyBar(bar, alloc);
      return;
    }
    this.pending = {
      index,
      bar: [...bar],
      alloc: { spec: alloc.spec, rows: { ...alloc.rows } },
      requestedAt: this.deps.now(),
    };
  }

  /** Switch to the build named `name` (an action-bar build slot's press). Returns
   *  false when no saved build carries the name any more. */
  requestNamed(name: string): boolean {
    const loadouts = this.deps.world().loadouts;
    const index = loadouts.findIndex((loadout) => loadout.name === name);
    const loadout = loadouts[index];
    if (!loadout) return false;
    this.request(index, loadout.bar, loadout.alloc);
    return true;
  }

  /** Per-frame: apply a parked bar once its switch confirms, or drop it once the
   *  confirmation window has passed. Bookkeeping only on an ordinary frame. */
  resolvePending(): void {
    const pending = this.pending;
    if (!pending) return;
    if (this.deps.world().activeLoadout === pending.index) {
      this.pending = null;
      this.deps.applyBar(pending.bar, pending.alloc);
      return;
    }
    // A rejected command must never mutate the bar or wait forever.
    if (this.deps.now() - pending.requestedAt > LOADOUT_SWITCH_CONFIRM_MS) this.pending = null;
  }
}
