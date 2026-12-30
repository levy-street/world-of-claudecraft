// Which treasure map is being followed, and when the player may follow another
// (src/sim/treasure_vault.ts owns reading, digging and the vault itself):
//
//   - using a map of another rarity sets the followed one aside and follows the
//     new one, at most once every TREASURE_MAP_SWITCH_COOLDOWN_MS;
//   - every rarity keeps its own mark (dig site and vault seed) until it is dug
//     up, so switching away and back is never a reroll;
//   - an opened hoard holds the owner until it closes, and a cleared one until
//     the rest after it is over; each refusal says which, and how long.
//
// State is one optional object on PlayerMeta, absent until the first switch, so
// a character that never switches saves exactly as before. Time is always the
// host's ctx.lockoutNowMs(). Nothing here draws rng.

import {
  isTreasureMapRarity,
  TREASURE_MAP_RARITIES,
  TREASURE_SITES_BY_ID,
  type TreasureMapProgress,
  type TreasureMapRarity,
} from './content/treasure_maps';
import type { PlayerMeta } from './sim';
import type { SimContext } from './sim_context';
import { VAULT_LIFETIME_MS, VAULT_LOOT_LIFETIME_MS, vaultDeadline } from './vault_lifecycle';

export const TREASURE_MAP_SWITCH_COOLDOWN_MS = 10 * 60 * 1000;

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

/** A set-aside map: where its X lies and the vault under it. */
export type TreasureMapMark = Omit<TreasureMapProgress, 'rarity'>;

export interface TreasureMapFocus {
  /** When the next switch is allowed (ctx.lockoutNowMs() clock). */
  switchReadyAtMs?: number;
  /** The marks of maps read and set aside, at most one per rarity. */
  setAside?: Partial<Record<TreasureMapRarity, TreasureMapMark>>;
}

/** The owner's view of the same state: absolute deadlines and dig sites, never a
 *  seed. It moves only when the state does, so it is cheap to diff on the wire. */
export interface TreasureMapFocusWire {
  /** The next switch. */
  sw?: number;
  /** The end of the rest after a cleared hoard. */
  rest?: number;
  /** When an opened, uncleared hoard closes by itself. */
  open?: number;
  /** Dig site ids of the maps set aside. */
  aside?: Partial<Record<TreasureMapRarity, string>>;
}

/** What the HUD reads (IWorld.treasureMapStatus): waits left, in ms, 0 when none. */
export interface TreasureMapStatus {
  readonly switchMs: number;
  readonly restMs: number;
  readonly openHoardMs: number;
  readonly setAside: Readonly<Partial<Record<TreasureMapRarity, string>>>;
}

type FocusMeta = Pick<PlayerMeta, 'treasureMap' | 'treasureMapFocus' | 'vaultAttempt'>;

// ---------------------------------------------------------------------------
// Save boundary

function isTimestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

function isSiteId(value: unknown): value is string {
  return typeof value === 'string' && Object.hasOwn(TREASURE_SITES_BY_ID, value);
}

/** Undefined for anything that carries nothing usable, so the field stays absent. */
export function sanitizeTreasureMapFocus(raw: unknown): TreasureMapFocus | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const { switchReadyAtMs, setAside } = raw as Record<string, unknown>;
  const marks: Partial<Record<TreasureMapRarity, TreasureMapMark>> = {};
  if (setAside && typeof setAside === 'object') {
    for (const [rarity, value] of Object.entries(setAside)) {
      const mark = value as Partial<TreasureMapMark> | null;
      if (!isTreasureMapRarity(rarity) || !mark || !isSiteId(mark.siteId)) continue;
      if (typeof mark.seed !== 'number' || !Number.isFinite(mark.seed)) continue;
      marks[rarity] = { siteId: mark.siteId, seed: mark.seed >>> 0 };
    }
  }
  return compactFocus({
    ...(isTimestamp(switchReadyAtMs) ? { switchReadyAtMs } : {}),
    setAside: marks,
  });
}

function compactFocus(focus: TreasureMapFocus): TreasureMapFocus | undefined {
  const { switchReadyAtMs, setAside } = focus;
  const hasAside = !!setAside && Object.keys(setAside).length > 0;
  if (switchReadyAtMs === undefined && !hasAside) return undefined;
  return {
    ...(switchReadyAtMs === undefined ? {} : { switchReadyAtMs }),
    ...(hasAside ? { setAside } : {}),
  };
}

/** A deep copy for the save blob, undefined when there is nothing to save. */
export function savedTreasureMapFocus(meta: FocusMeta): TreasureMapFocus | undefined {
  return sanitizeTreasureMapFocus(meta.treasureMapFocus);
}

// ---------------------------------------------------------------------------
// Switching

/** Never past `maxMs`, whatever a save or a skewed clock says. */
function msLeft(deadlineMs: number | undefined, nowMs: number, maxMs: number): number {
  return Math.min(maxMs, Math.max(0, (deadlineMs ?? 0) - nowMs));
}

function switchMsLeft(readyAtMs: number | undefined, nowMs: number): number {
  return msLeft(readyAtMs, nowMs, TREASURE_MAP_SWITCH_COOLDOWN_MS);
}

/** Takes this rarity's remembered mark out of the set-aside maps, if it has one. */
export function takeSetAsideMark(
  meta: FocusMeta,
  rarity: TreasureMapRarity,
): TreasureMapMark | null {
  const mark = meta.treasureMapFocus?.setAside?.[rarity];
  if (!mark) return null;
  const { [rarity]: _taken, ...rest } = meta.treasureMapFocus?.setAside ?? {};
  meta.treasureMapFocus = compactFocus({ ...meta.treasureMapFocus, setAside: rest });
  return mark;
}

/** Puts the followed map aside, keeping its mark, and starts the switch timer. */
export function setFollowedMapAside(meta: FocusMeta, nowMs: number): void {
  const followed = meta.treasureMap;
  if (!followed) return;
  meta.treasureMapFocus = {
    switchReadyAtMs: nowMs + TREASURE_MAP_SWITCH_COOLDOWN_MS,
    setAside: {
      ...meta.treasureMapFocus?.setAside,
      [followed.rarity]: { siteId: followed.siteId, seed: followed.seed },
    },
  };
  meta.treasureMap = null;
}

// ---------------------------------------------------------------------------
// Refusals (English here; src/ui/sim_i18n.ts re-renders them)

/** Whole minutes rounded up, whole hours from an hour on. Never "0 minutes". */
function waitPhrase(ms: number): string {
  if (ms > HOUR_MS - MINUTE_MS) {
    const hours = Math.ceil(ms / HOUR_MS);
    return hours === 1 ? '1 hour' : `${hours} hours`;
  }
  const minutes = Math.max(1, Math.ceil(ms / MINUTE_MS));
  return minutes === 1 ? '1 minute' : `${minutes} minutes`;
}

/** True, with the reason told to the player, while they may not follow a map of
 *  `rarity`. The caller has already retired an expired attempt. */
export function refuseTreasureMap(
  ctx: SimContext,
  meta: PlayerMeta,
  rarity: TreasureMapRarity,
): boolean {
  const now = ctx.lockoutNowMs();
  const attempt = meta.vaultAttempt;
  if (attempt) {
    const wait = waitPhrase(vaultDeadline(attempt) - now);
    ctx.error(
      meta.entityId,
      attempt.bossKilledAtMs === undefined
        ? `Your last buried hoard is still open. Clear it, or wait ${wait} for it to close, before following another map.`
        : `You need to rest for ${wait} before going on another treasure hunt.`,
    );
    return true;
  }
  const followed = meta.treasureMap;
  const focus = meta.treasureMapFocus;
  const switchMs = switchMsLeft(focus?.switchReadyAtMs, now);
  if (!focus || !followed || followed.rarity === rarity || switchMs <= 0) return false;
  // A deadline past the cooldown (the clock was set back, a damaged save) is
  // pulled in here, so the wait just told really is the longest one.
  if (focus.switchReadyAtMs !== now + switchMs) {
    focus.switchReadyAtMs = now + switchMs;
    meta.wireRev++;
  }
  ctx.error(meta.entityId, `You can switch to another treasure map in ${waitPhrase(switchMs)}.`);
  return true;
}

// ---------------------------------------------------------------------------
// The owner's view

/** Null when there is nothing to tell. */
export function treasureMapFocusWire(meta: FocusMeta): TreasureMapFocusWire | null {
  const attempt = meta.vaultAttempt;
  const sw = meta.treasureMapFocus?.switchReadyAtMs;
  const aside: Partial<Record<TreasureMapRarity, string>> = {};
  for (const rarity of TREASURE_MAP_RARITIES) {
    const mark = meta.treasureMapFocus?.setAside?.[rarity];
    if (mark) aside[rarity] = mark.siteId;
  }
  const wire: TreasureMapFocusWire = {
    ...(sw === undefined ? {} : { sw }),
    ...(attempt
      ? { [attempt.bossKilledAtMs === undefined ? 'open' : 'rest']: vaultDeadline(attempt) }
      : {}),
    ...(Object.keys(aside).length > 0 ? { aside } : {}),
  };
  return Object.keys(wire).length > 0 ? wire : null;
}

/** Re-validates the owner view off the wire; null for none or junk. */
export function sanitizeTreasureMapFocusWire(raw: unknown): TreasureMapFocusWire | null {
  if (!raw || typeof raw !== 'object') return null;
  const { sw, rest, open, aside } = raw as Record<string, unknown>;
  const sites: Partial<Record<TreasureMapRarity, string>> = {};
  if (aside && typeof aside === 'object') {
    for (const [rarity, siteId] of Object.entries(aside))
      if (isTreasureMapRarity(rarity) && isSiteId(siteId)) sites[rarity] = siteId;
  }
  return {
    ...(isTimestamp(sw) ? { sw } : {}),
    ...(isTimestamp(rest) ? { rest } : {}),
    ...(isTimestamp(open) ? { open } : {}),
    aside: sites,
  };
}

/** The HUD's view at `nowMs`, shared by both worlds so they cannot disagree. */
export function treasureMapStatusAt(
  wire: TreasureMapFocusWire | null,
  nowMs: number,
): TreasureMapStatus {
  return {
    switchMs: switchMsLeft(wire?.sw, nowMs),
    restMs: msLeft(wire?.rest, nowMs, VAULT_LOOT_LIFETIME_MS),
    openHoardMs: msLeft(wire?.open, nowMs, VAULT_LIFETIME_MS),
    setAside: wire?.aside ?? {},
  };
}

export function treasureMapStatusOf(ctx: SimContext, meta: FocusMeta): TreasureMapStatus {
  return treasureMapStatusAt(treasureMapFocusWire(meta), ctx.lockoutNowMs());
}
