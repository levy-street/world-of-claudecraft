// The HUD side of saved sets: save, apply, rename, delete, `/set <name>`, and the
// apply's gear summary. Every authoritative change crosses IWorld (saveSet,
// switchLoadout, renameLoadout, deleteLoadout); this owns only the CLIENT halves
// the server cannot do: capturing and installing the action-bar arrangement and
// the device prefs (set_device_prefs.ts).
//
// APPLY IS CONFIRMED, NEVER OPTIMISTIC. The bar and the device prefs install only
// when the sim's `setApplied` event arrives for the index this controller asked
// for. A refused apply (in combat, an arena match) sends no event, so the bar can
// never change under talents that did not. Offline the event lands in the same
// frame; online it rides the next event batch.
//
// SO ARE THE DEVICE PREFS OF A SAVE OR RENAME. A save stages this device's
// snapshot under a fresh request id and a rename only asks; both land on the
// sim's `setSaved` event, which echoes the save's id. A refused save (in combat)
// or a frame the server's set-write throttle dropped sends none, so the set keeps
// the snapshot it had, and an earlier save's late confirmation can only commit
// its own snapshot, never a later refused save's.

import { cleanSetName, setNameKey } from '../../../sim/class_set_record';
import type { SavedLoadout, TalentAllocation } from '../../../sim/content/talents';
import { MAX_LOADOUTS } from '../../../sim/content/talents';
import { findSetIndex } from '../../../sim/progression/class_sets';
import type { ItemInstancePayload, SimEvent } from '../../../sim/types';
import type { IWorld } from '../../../world_api';
import type { ActionBarLayout } from '../../../world_api/action_bar';
import { type BagGearSetIndex, buildBagGearSetIndex, setNamesFor } from '../../bag_gear_sets_core';
import { esc } from '../../esc';
import { grantItemToken } from '../../grant_line_view';
import { formatList, formatNumber, t } from '../../i18n';
import { gearResultLines, resolveSetCommand } from './set_command_core';
import type { SetDevicePrefs } from './set_device_prefs';

/** What the action-bar controller exposes to a set. */
export interface SetActionBar {
  captureSetLayout(): ActionBarLayout;
  applySetLayout(layout: ActionBarLayout, alloc: TalentAllocation): void;
  /** The pre-layout path, for a set saved before layouts existed. */
  applyLoadout(bar: readonly (string | null)[], alloc: TalentAllocation): void;
}

export interface SetControllerDeps {
  world(): IWorld;
  actionBar(): SetActionBar;
  /** The normal bar's ability ids, the legacy `bar` field a set still carries. */
  currentBar(): (string | null)[];
  /** Persist and repaint after the bar changed (Hud.saveSlotMap). */
  barChanged(): void;
  prefs: SetDevicePrefs;
  log(text: string, tone: 'notice' | 'shortfall'): void;
  showError(text: string): void;
  /** Repaint whatever lists sets (the character sheet, the talents window). */
  changed(): void;
  /** True while this session watches ANOTHER character (a moderator's spectate):
   *  that character's set events arrive here too and must install nothing. */
  spectating(): boolean;
  now(): number;
}

/** How long an apply waits for its confirmation before it is dropped. */
const APPLY_TIMEOUT_MS = 5000;

interface PendingApply {
  index: number;
  set: SavedLoadout;
  requestedAt: number;
}

interface PendingSave {
  name: string;
  snapshot: string | null;
  requestedAt: number;
}

export class SetController {
  private pending: PendingApply | null = null;
  // Device snapshots staged by a save, by its request id, until its setSaved.
  private readonly pendingSaves = new Map<number, PendingSave>();
  private nextRequestId = 1;
  // The set-membership index behind every tooltip's set tag, rebuilt only when
  // the set list itself changes (a new array from the sim or the mirror).
  private tagIndex: BagGearSetIndex | null = null;
  private tagIndexFor: readonly SavedLoadout[] | null = null;

  constructor(private readonly deps: SetControllerDeps) {}

  get sets(): readonly SavedLoadout[] {
    return this.deps.world().loadouts ?? [];
  }

  /** Index of an existing set with this name (case-insensitive), or -1. */
  indexOf(name: string): number {
    return findSetIndex(this.sets, name);
  }

  /** Save the current setup as `name`: gear, talents (the staged `alloc` when
   *  given, committed first), the whole bar, the pet stance (server-side), and
   *  this device's binds and layouts. A taken name overwrites; the caller asks. */
  save(name: string, alloc?: TalentAllocation): boolean {
    const clean = cleanSetName(name);
    if (!clean) return false;
    if (this.indexOf(clean) < 0 && this.sets.length >= MAX_LOADOUTS) {
      this.deps.showError(t('hudChrome.sets.limit', { n: formatNumber(MAX_LOADOUTS) }));
      return false;
    }
    const requestId = this.nextRequestId++;
    this.pendingSaves.set(requestId, {
      name: clean,
      snapshot: this.deps.prefs.snapshot(),
      requestedAt: this.deps.now(),
    });
    this.deps.world().saveSet({
      name: clean,
      bar: this.deps.currentBar(),
      alloc,
      captureGear: true,
      layout: this.deps.actionBar().captureSetLayout(),
      requestId,
    });
    this.deps.changed();
    return true;
  }

  /** Ask the server to apply set `index`; the bar follows on confirmation. */
  apply(index: number): void {
    const set = this.sets[index];
    if (!set) return;
    this.pending = { index, set, requestedAt: this.deps.now() };
    this.deps.world().switchLoadout(index);
  }

  rename(index: number, name: string): boolean {
    const set = this.sets[index];
    const clean = cleanSetName(name);
    if (!set || !clean) return false;
    const clash = this.indexOf(clean);
    if (clash >= 0 && clash !== index) {
      this.deps.showError(t('hudChrome.sets.nameTaken', { name: clean }));
      return false;
    }
    // The device snapshot moves on the server's setSaved, never before it.
    this.deps.world().renameLoadout(index, clean);
    this.deps.changed();
    return true;
  }

  delete(index: number): void {
    const set = this.sets[index];
    if (!set) return;
    this.deps.world().deleteLoadout(index);
    this.deps.prefs.remove(set.name);
    this.deps.changed();
  }

  /** The `/set` chat command. Returns false when `line` is not `/set` at all. */
  handleChatCommand(line: string): boolean {
    const command = resolveSetCommand(line, this.sets);
    switch (command.kind) {
      case 'notSet':
        return false;
      case 'noSets':
        this.deps.showError(t('hudChrome.sets.commandNoSets'));
        return true;
      case 'usage':
        this.deps.showError(
          t('hudChrome.sets.commandUsage', { names: formatList(this.sets.map((s) => s.name)) }),
        );
        return true;
      case 'notFound':
        this.deps.showError(t('hudChrome.sets.commandNotFound', { name: command.name }));
        return true;
      case 'apply':
        this.apply(command.index);
        return true;
    }
  }

  /** The event loop's set events. */
  onEvent(ev: SimEvent): void {
    if (ev.type === 'loadoutGearResult') {
      for (const line of gearResultLines(ev)) {
        this.deps.log(t(line.key, { n: formatNumber(line.n) }), line.tone);
      }
      // A count alone does not say what to look for, so name the pieces too.
      if (ev.missed?.length) {
        const items = formatList(ev.missed.map(grantItemToken));
        this.deps.log(t('hudChrome.talents.gearMissed', { items }), 'shortfall');
      }
      return;
    }
    if (ev.type === 'setSaved') {
      if (this.deps.spectating()) return;
      if (ev.from !== undefined) {
        // A rename moves the snapshot whichever tab asked: it follows the set.
        this.deps.prefs.rename(ev.from, ev.name);
      } else if (ev.requestId !== undefined) {
        // Only the snapshot staged for THIS save, and only under its own name.
        const staged = this.pendingSaves.get(ev.requestId);
        this.pendingSaves.delete(ev.requestId);
        if (staged && setNameKey(staged.name) === setNameKey(ev.name)) {
          this.deps.prefs.store(ev.name, staged.snapshot);
        }
      }
      this.deps.changed();
      return;
    }
    if (ev.type !== 'setApplied') return;
    if (this.deps.spectating()) return;
    const pending = this.pending;
    this.pending = null;
    // Install the record this controller asked for; an apply it did not ask for
    // (another tab of the same character) installs the live record instead.
    const set = pending && pending.index === ev.index ? pending.set : this.sets[ev.index];
    if (!set) return;
    if (set.layout) this.deps.actionBar().applySetLayout(set.layout, set.alloc);
    else this.deps.actionBar().applyLoadout(set.bar, set.alloc);
    this.deps.barChanged();
    this.deps.prefs.apply(set.name);
    this.deps.changed();
  }

  /** The set tag for a gear tooltip ("Sets: Tank, PvP"), or '' when the copy is
   *  in no set. It names the sets this very copy was saved in, never one a swap
   *  might borrow it for (bag_gear_sets_core.ts). */
  tagLineHtml(itemId: string, instance: ItemInstancePayload | undefined): string {
    const sets = this.sets;
    if (sets.length === 0) return '';
    if (this.tagIndexFor !== sets || !this.tagIndex) {
      this.tagIndex = buildBagGearSetIndex(sets);
      this.tagIndexFor = sets;
    }
    const names = setNamesFor(this.tagIndex, this.tagIndex.setsForWorn(itemId, instance));
    if (names.length === 0) return '';
    return `<div class="tt-sub tt-set-tag">${esc(t('hudChrome.sets.tagLine', { names: formatList(names) }))}</div>`;
  }

  /** Per-frame: drop an apply or a staged save the server never confirmed. */
  tick(): void {
    const now = this.deps.now();
    if (this.pending && now - this.pending.requestedAt > APPLY_TIMEOUT_MS) {
      this.pending = null;
    }
    if (this.pendingSaves.size > 0) {
      for (const [key, staged] of this.pendingSaves) {
        if (now - staged.requestedAt > APPLY_TIMEOUT_MS) this.pendingSaves.delete(key);
      }
    }
  }
}
