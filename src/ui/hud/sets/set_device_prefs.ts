// A saved set's DEVICE preferences: the key bindings, cooldown manager layout and
// aura overlay layout that were live when the set was saved, restored when it is
// applied.
//
// WHY ON THE DEVICE. Those three already live in this browser's storage (they are
// per character but never on the server: a keyboard's binds mean nothing on a
// phone), so a set snapshots them where they already are. A set applied on another
// device restores its gear, talents, bar and pet stance and leaves that device's
// binds and layouts as they are.
//
// THE SNAPSHOT is one storage entry per set, `woc_set_prefs:<scope>:<set name>`,
// holding the raw stored value of each source key (null for "nothing stored").
// Only the keys the live sources name are ever written back, so a hand-edited
// snapshot cannot write any other storage key. The `woc_set_prefs:` family is in
// the FULL settings export (settings_transfer_core.ts).

import { setNameKey } from '../../../sim/class_set_record';

export const SET_PREFS_PREFIX = 'woc_set_prefs:';

/** One preference family a set snapshots: its storage key and how to make the
 *  live owner re-read it. */
export interface SetPrefSource {
  storageKey(): string;
  reload(): void;
}

type PrefStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export class SetDevicePrefs {
  constructor(
    private readonly storage: PrefStorage | null,
    /** The character scope, `<class>:<name>`, matching the sources' own scopes. */
    private readonly scope: () => string,
    private readonly sources: () => readonly SetPrefSource[],
  ) {}

  private key(name: string): string {
    return `${SET_PREFS_PREFIX}${this.scope()}:${setNameKey(name)}`;
  }

  /** The live sources' stored values as one snapshot, not yet kept under any
   *  set: a save stages this and commits it (store) once the server accepts. */
  snapshot(): string | null {
    if (!this.storage) return null;
    const blob: Record<string, string | null> = {};
    for (const source of this.sources()) {
      const key = source.storageKey();
      try {
        blob[key] = this.storage.getItem(key);
      } catch {
        blob[key] = null;
      }
    }
    return JSON.stringify(blob);
  }

  /** Keep a staged snapshot under set `name`. */
  store(name: string, snapshot: string | null): void {
    if (snapshot === null) return;
    try {
      this.storage?.setItem(this.key(name), snapshot);
    } catch {
      // Storage can be unavailable in private browsing modes.
    }
  }

  /** Snapshot every source's stored value under set `name` right away. */
  capture(name: string): void {
    this.store(name, this.snapshot());
  }

  /** Write set `name`'s snapshot back and reload each source. Returns false when
   *  this device holds no snapshot for the set (saved elsewhere, or before sets
   *  carried device prefs), in which case nothing changes. */
  apply(name: string): boolean {
    const blob = this.read(name);
    if (!blob) return false;
    for (const source of this.sources()) {
      const key = source.storageKey();
      if (!Object.hasOwn(blob, key)) continue;
      const value = blob[key];
      try {
        if (typeof value === 'string') this.storage?.setItem(key, value);
        else this.storage?.removeItem(key);
      } catch {
        continue;
      }
      source.reload();
    }
    return true;
  }

  /** Does this device hold a snapshot for set `name`? */
  has(name: string): boolean {
    return this.read(name) !== null;
  }

  rename(from: string, to: string): void {
    if (setNameKey(from) === setNameKey(to)) return;
    const raw = this.raw(from);
    if (raw === null) return;
    try {
      this.storage?.setItem(this.key(to), raw);
      this.storage?.removeItem(this.key(from));
    } catch {
      // Storage can be unavailable in private browsing modes.
    }
  }

  remove(name: string): void {
    try {
      this.storage?.removeItem(this.key(name));
    } catch {
      // Storage can be unavailable in private browsing modes.
    }
  }

  private raw(name: string): string | null {
    try {
      return this.storage?.getItem(this.key(name)) ?? null;
    } catch {
      return null;
    }
  }

  private read(name: string): Record<string, unknown> | null {
    const raw = this.raw(name);
    if (raw === null) return null;
    try {
      const parsed: unknown = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
}
