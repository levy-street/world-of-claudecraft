// A character's descent journal: the Pact Codex (every Pact and combo found, and
// how far each went) and the one saved descent. Persisted with the character as
// one optional field, sent to its owner as one self-wire key.
//
// src/sim-pure: no DOM/Three, no Math.random/Date.now (tests/architecture.test.ts).

import type { DescentJournalInfo, SavedDescentInfo } from '../../world_api/delves';
import { PACT_COMBOS_BY_ID, PACT_CURSES } from '../content/delves/descent_extras';
import { DESCENT_RANKS } from '../content/delves/escalation';
import { DELVE_OMENS, DELVE_VOTIVES, DELVE_VOWS } from '../content/delves/votives';
import { DELVES, MOBS } from '../data';
import type { DelveVotiveOffer, DelveVow, DescentRank, NemesisRecord } from '../types';
import { twistOfWeek } from './descent_extras';

/** One Codex row: times taken, descents cleared holding it, deepest floor with it. */
export type CodexRow = [taken: number, clears: number, deepest: number];

/** A descent folded away on a rest floor. Its floors and affixes are functions of
 *  the seed, so only the position and what the player earned are stored. */
export interface SavedDescent {
  delveId: string;
  rank: DescentRank;
  seed: number;
  levelLift: number;
  floorIndex: number;
  floorCount: number;
  endlessStart: number | null;
  affixes: number;
  candles: number;
  candlesSpent: number;
  eliteMarks: number;
  /** Seconds played before the save. */
  seconds: number;
  /** Held Pacts as [id, copies], first-picked order. */
  pacts: [string, number][];
  /** Held Pacts taken Prismatic. */
  prismatic?: string[];
  curses: string[];
  omen: string | null;
  resonance: Partial<Record<DelveVow, number>>;
  banned: string[];
  /** Offers still waiting to be answered. */
  offers: DelveVotiveOffer[];
  rerolls: number;
  extraBans: number;
  draws: number;
  luckEarned: number;
  smallOffers: number;
  floorsCleared: number;
  eliteKills: number;
  kills: number;
  martyrUsed: number;
  depth: number;
  bestBefore: number;
  /** Pacts and combos this descent added to the Codex. */
  found: number;
  /** Begun below the level cap (it stays off the Endless board). */
  leveling?: boolean;
  shrineUsed: boolean;
  finished: boolean;
  /** The Pact Forge of the rest floor saved on was used. */
  forged?: boolean;
  /** The fight clock and its reading at each depth (descent_pace.ts). */
  fightSeconds?: number;
  splits?: number[];
}

export interface DescentJournal {
  /** Bumped on every change, so the wire rebuilds its JSON only then. Never saved. */
  rev?: number;
  codex: Record<string, CodexRow>;
  combos: string[];
  saved: SavedDescent | null;
  /** The enemy that ended this character's last descent (nemesis.ts). */
  nemesis?: NemesisRecord;
  /** The run to beat per "delve:rank": seconds fought at each depth (descent_pace.ts). */
  paces?: Record<string, number[]>;
}

type JournalOwner = { descentJournal?: DescentJournal };

function touched(j: DescentJournal): void {
  j.rev = (j.rev ?? 0) + 1;
}

export function newDescentJournal(): DescentJournal {
  return { codex: {}, combos: [], saved: null };
}

/** The owner's journal, created on first use. */
export function descentJournal(meta: JournalOwner): DescentJournal {
  meta.descentJournal ??= newDescentJournal();
  return meta.descentJournal;
}

// ----- the Codex -------------------------------------------------------------------

/** A Pact was taken. True the first time ever. */
export function codexTaken(meta: JournalOwner, votiveId: string): boolean {
  const j = descentJournal(meta);
  const row = j.codex[votiveId];
  if (row) row[0] += 1;
  else j.codex[votiveId] = [1, 0, 0];
  touched(j);
  return !row;
}

/** Every held Pact went at least this deep. */
export function codexDepth(meta: JournalOwner, votives: readonly string[], depth: number): void {
  const j = meta.descentJournal;
  if (!j) return;
  for (const id of new Set(votives)) {
    const row = j.codex[id];
    if (!row || row[2] >= depth) continue;
    row[2] = depth;
    touched(j);
  }
}

/** The descent was cleared holding these. */
export function codexCleared(meta: JournalOwner, votives: readonly string[]): void {
  const j = meta.descentJournal;
  if (!j) return;
  for (const id of new Set(votives)) if (j.codex[id]) j.codex[id][1] += 1;
  touched(j);
}

/** A combo woke. True the first time ever. */
export function codexCombo(meta: JournalOwner, comboId: string): boolean {
  const j = descentJournal(meta);
  if (j.combos.includes(comboId)) return false;
  j.combos.push(comboId);
  touched(j);
  return true;
}

/** This enemy ended a descent: a new Nemesis, or one more kill for the same one. */
export function recordNemesis(meta: JournalOwner, mobId: string): NemesisRecord {
  const j = descentJournal(meta);
  const kills = j.nemesis?.mobId === mobId ? j.nemesis.kills + 1 : 1;
  j.nemesis = { mobId, kills };
  touched(j);
  return { mobId, kills };
}

export function clearNemesis(meta: JournalOwner): void {
  const j = meta.descentJournal;
  if (!j?.nemesis) return;
  delete j.nemesis;
  touched(j);
}

export function bestPace(meta: JournalOwner, key: string): readonly number[] | null {
  return meta.descentJournal?.paces?.[key] ?? null;
}

export function setBestPace(meta: JournalOwner, key: string, splits: number[]): void {
  const j = descentJournal(meta);
  j.paces = { ...j.paces, [key]: splits.slice(0, MAX_PACE_FLOORS) };
}

/** Store the folded descent, or clear it as it resumes. */
export function setSavedDescent(meta: JournalOwner, saved: SavedDescent | null): void {
  const j = descentJournal(meta);
  j.saved = saved;
  touched(j);
}

// ----- the owner's view ---------------------------------------------------------------

function savedInfo(s: SavedDescent | null): SavedDescentInfo | null {
  if (!s) return null;
  return {
    delveId: s.delveId,
    rank: s.rank,
    depth: s.depth,
    pacts: s.pacts.reduce((n, [, count]) => n + count, 0),
    candles: s.candles,
  };
}

export function descentJournalWire(
  meta: JournalOwner | undefined,
  resetDay: string,
): DescentJournalInfo {
  const j = meta?.descentJournal;
  return {
    codex: j?.codex ?? {},
    combos: j?.combos ?? [],
    saved: savedInfo(j?.saved ?? null),
    ...(j?.nemesis ? { nemesis: { ...j.nemesis } } : {}),
    twist: twistOfWeek(resetDay).id,
  };
}

const wireCache = new WeakMap<DescentJournal, { rev: number; day: string; json: string }>();

/** The view as JSON, rebuilt only when the journal or the reset day moved: a full Codex
 *  is a few kilobytes and the self record is assembled every snapshot. */
export function descentJournalJson(meta: JournalOwner | undefined, resetDay: string): string {
  const j = meta?.descentJournal;
  if (!j) return JSON.stringify(descentJournalWire(undefined, resetDay));
  const rev = j.rev ?? 0;
  const hit = wireCache.get(j);
  if (hit && hit.rev === rev && hit.day === resetDay) return hit.json;
  const json = JSON.stringify(descentJournalWire(meta, resetDay));
  wireCache.set(j, { rev, day: resetDay, json });
  return json;
}

// ----- the save ------------------------------------------------------------------------

/** The descent fields of a character save. Each is left out while it is empty, so a
 *  character that never descended serializes exactly as before. */
export function savedDescentProgress(meta: JournalOwner & { delveDeepest: number }): {
  delveDeepest?: number;
  descentJournal?: DescentJournal;
} {
  const j = meta.descentJournal;
  const empty =
    !j ||
    (Object.keys(j.codex).length === 0 &&
      j.combos.length === 0 &&
      !j.saved &&
      !j.nemesis &&
      !j.paces);
  return {
    ...(meta.delveDeepest > 0 ? { delveDeepest: meta.delveDeepest } : {}),
    ...(empty
      ? {}
      : {
          descentJournal: structuredClone({
            codex: j.codex,
            combos: j.combos,
            saved: j.saved,
            ...(j.nemesis ? { nemesis: j.nemesis } : {}),
            ...(j.paces ? { paces: j.paces } : {}),
          }),
        }),
  };
}

const MAX_COUNT = 1_000_000;
/** Depths a run to beat is remembered for. */
const MAX_PACE_FLOORS = 500;
const count = (v: unknown, max = MAX_COUNT): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0;
const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const ids = (v: unknown, known: (id: string) => boolean): string[] =>
  Array.isArray(v)
    ? [...new Set(v.filter((id): id is string => typeof id === 'string' && known(id)))]
    : [];

/** The deepest plan a save may ask to be rebuilt, and the most Pact copies it may
 *  hold: far past any real run, small enough that a tampered row costs nothing. */
const MAX_SAVED_FLOORS = 5_000;
const MAX_SAVED_PACTS = 5_000;

/** The seconds at each depth, 0 where nothing was timed. */
const loadSplits = (v: unknown): number[] =>
  Array.isArray(v) ? v.slice(0, MAX_PACE_FLOORS).map((s) => count(s)) : [];

function loadNemesis(v: unknown): NemesisRecord | undefined {
  if (!isRecord(v) || typeof v.mobId !== 'string' || !MOBS[v.mobId]) return undefined;
  return { mobId: v.mobId, kills: Math.max(1, count(v.kills, 10_000)) };
}

function loadPaces(v: unknown): Record<string, number[]> | undefined {
  const out: Record<string, number[]> = {};
  for (const [key, row] of Object.entries(isRecord(v) ? v : {})) {
    const [delveId, rank, extra] = key.split(':');
    const splits = loadSplits(row);
    if (extra !== undefined || !DELVES[delveId] || splits.length === 0) continue;
    if (DESCENT_RANKS.some((r) => r === rank)) out[key] = splits;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/** Waiting offers a saved row may carry, each a handful of known Pacts. */
const MAX_SAVED_OFFERS = 12;

function loadOffers(v: unknown): DelveVotiveOffer[] {
  const out: DelveVotiveOffer[] = [];
  for (const row of Array.isArray(v) ? v.slice(0, MAX_SAVED_OFFERS) : []) {
    if (!isRecord(row)) continue;
    const choices = ids(row.choices, (id) => !!DELVE_VOTIVES[id]).slice(0, 8);
    if (choices.length === 0) continue;
    const prismatic = ids(row.prismatic, (id) => choices.includes(id));
    const guaranteedS = count(row.guaranteedS, 8);
    const guaranteedA = count(row.guaranteedA, 8);
    out.push({
      floorIndex: count(row.floorIndex, MAX_SAVED_FLOORS),
      // Recomputed from the cards as the offer is handed back.
      tier: 'd',
      choices,
      ...(guaranteedS > 0 ? { guaranteedS } : {}),
      ...(guaranteedA > 0 ? { guaranteedA } : {}),
      ...(row.spread === true ? { spread: true } : {}),
      ...(count(row.pieces, 8) > 0 ? { pieces: count(row.pieces, 8) } : {}),
      ...(row.gift === true ? { gift: true } : {}),
      ...(prismatic.length > 0 ? { prismatic } : {}),
      ...(count(row.bet, 100) > 0 ? { bet: count(row.bet, 100) } : {}),
      ...(count(row.serial) > 0 ? { serial: count(row.serial) } : {}),
    });
  }
  return out;
}

/** Enemy levels against the delve's own: below it (negative) for a low-level descent. */
function levelLift(v: unknown): number {
  return typeof v === 'number' && v < 0 ? -count(-v, 100) : count(v, 100);
}

function loadSaved(v: unknown): SavedDescent | null {
  if (!isRecord(v)) return null;
  const rank = DESCENT_RANKS.find((r) => r === v.rank);
  if (typeof v.delveId !== 'string' || !DELVES[v.delveId] || !rank) return null;
  const seed = count(v.seed, 0x7fffffff);
  const floorCount = count(v.floorCount, MAX_SAVED_FLOORS);
  const floorIndex = count(v.floorIndex, MAX_SAVED_FLOORS);
  if (seed === 0 || floorIndex >= floorCount) return null;
  const pacts: [string, number][] = [];
  let held = 0;
  for (const row of Array.isArray(v.pacts) ? v.pacts : []) {
    if (!Array.isArray(row) || typeof row[0] !== 'string' || !DELVE_VOTIVES[row[0]]) continue;
    const n = count(row[1], MAX_SAVED_PACTS - held);
    if (n > 0) pacts.push([row[0], n]);
    held += n;
  }
  const resonance: Partial<Record<DelveVow, number>> = {};
  for (const vow of DELVE_VOWS) {
    const n = count(isRecord(v.resonance) ? v.resonance[vow] : 0, MAX_SAVED_PACTS);
    if (n > 0) resonance[vow] = n;
  }
  const prismatic = ids(v.prismatic, (id) => pacts.some(([held]) => held === id));
  return {
    delveId: v.delveId,
    rank,
    seed,
    levelLift: levelLift(v.levelLift),
    floorIndex,
    floorCount,
    endlessStart: typeof v.endlessStart === 'number' ? count(v.endlessStart, 1000) : null,
    affixes: count(v.affixes, 100),
    candles: count(v.candles, 100),
    candlesSpent: count(v.candlesSpent),
    eliteMarks: count(v.eliteMarks, 10_000),
    seconds: count(v.seconds, 100_000_000),
    pacts,
    ...(prismatic.length > 0 ? { prismatic } : {}),
    curses: ids(v.curses, (id) => !!PACT_CURSES[id]),
    omen: typeof v.omen === 'string' && DELVE_OMENS[v.omen] ? v.omen : null,
    resonance,
    banned: ids(v.banned, (id) => !!DELVE_VOTIVES[id]),
    offers: loadOffers(v.offers),
    rerolls: count(v.rerolls, 1000),
    extraBans: count(v.extraBans, 100),
    draws: count(v.draws),
    luckEarned: count(v.luckEarned, 10_000),
    smallOffers: count(v.smallOffers, 1000),
    floorsCleared: count(v.floorsCleared),
    eliteKills: count(v.eliteKills),
    kills: count(v.kills),
    martyrUsed: count(v.martyrUsed, 1000),
    depth: count(v.depth),
    bestBefore: count(v.bestBefore),
    found: count(v.found, 10_000),
    ...(v.leveling === true ? { leveling: true } : {}),
    shrineUsed: v.shrineUsed === true,
    finished: v.finished === true,
    ...(v.forged === true ? { forged: true } : {}),
    ...(count(v.fightSeconds) > 0 ? { fightSeconds: count(v.fightSeconds) } : {}),
    ...(Array.isArray(v.splits) ? { splits: loadSplits(v.splits) } : {}),
  };
}

/** Load hardening: unknown ids, junk numbers and a save for a delve or rank that no
 *  longer exists are dropped, never thrown on. */
export function loadDescentJournal(value: unknown): DescentJournal | undefined {
  if (!isRecord(value)) return undefined;
  const codex: Record<string, CodexRow> = {};
  for (const [id, row] of Object.entries(isRecord(value.codex) ? value.codex : {})) {
    if (!DELVE_VOTIVES[id] || !Array.isArray(row)) continue;
    codex[id] = [Math.max(1, count(row[0])), count(row[1]), count(row[2])];
  }
  const nemesis = loadNemesis(value.nemesis);
  const paces = loadPaces(value.paces);
  return {
    codex,
    combos: ids(value.combos, (id) => !!PACT_COMBOS_BY_ID[id]),
    saved: loadSaved(value.saved),
    ...(nemesis ? { nemesis } : {}),
    ...(paces ? { paces } : {}),
  };
}
