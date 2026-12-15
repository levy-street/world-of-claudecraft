// Schools of fish: the only water a line can be cast into.
//
// Each listed zone keeps a fixed number of SLOTS (content/fishing_schools.ts).
// A slot holds one school for SCHOOL_LIFETIME_SEC, then rests a random few
// minutes and comes back somewhere else in the zone's water
// (fishing_school_placement.ts) with a freshly rolled prized catch. One school is ONE world object everybody sees; what each angler
// may take out of it is a small per-angler ledger on the school, so players never compete for fish and the world never spawns a
// school per player.
//
// STOCK. How many regular and prized fish a pool holds is rolled when it spawns and
// never leaves the sim: no wire row, read or tooltip carries a count, before or
// during fishing. The plain pool is a SHOAL; a rich one is a SCHOOL and holds twice
// the rolled numbers.
//
// COST. The sweep is one integer compare per slot at 1 Hz. Ledgers exist only
// for anglers who landed a fish, and die with the school. Nothing is persisted.
//
// RNG. Spawns draw from a PRIVATE Rng, never ctx.rng, so schools can never move
// the shared draw stream. The stream is salted with the host clock at
// construction: a live realm's spawn order cannot be computed from the public
// seed, while the offline and headless hosts (clock 0 at construction) stay
// reproducible.

import {
  FISHING_SCHOOL_ZONES,
  type FishingWaterKit,
  fishingKitForZone,
  KIT_FISH,
  PRIZED_CATCH_ROD_TIER,
} from '../content/fishing_schools';
import {
  TOURNAMENT_POOL_CATCH,
  TOURNAMENT_POOL_FISH,
  TOURNAMENT_POOL_LIFETIME_SEC,
  TOURNAMENT_POOL_REST_MAX_SEC,
  TOURNAMENT_POOL_REST_MIN_SEC,
  TOURNAMENT_SPECIES_IDS,
} from '../content/fishing_tournament';
import { getActiveWorldContent } from '../data';
import { FishingTournamentState, updateFishingTournament } from '../fishing_tournament/state';
import { usesOverworldSiteDressing } from '../map_presentation';
import { Rng } from '../rng';
import type { PlayerMeta } from '../sim';
import type { SimContext } from '../sim_context';
import { DT } from '../types';
import { feastOwnerKey } from './feast';
import { FISHING_CATCH_BAND_THRESHOLDS } from './fishing_bands';
import { pickSchoolSpot, type SchoolPoint } from './fishing_school_placement';

export const SCHOOL_LIFETIME_SEC = 30 * 60;
/** The rest between two schools of one slot, drawn in this range. */
export const SCHOOL_REST_MIN_SEC = 2 * 60;
export const SCHOOL_REST_MAX_SEC = 8 * 60;
/** What a shoal holds, each end inclusive. A rich pool doubles its roll. */
export const SHOAL_REGULAR_FISH: readonly [number, number] = [6, 12];
export const SHOAL_PRIZED_FISH: readonly [number, number] = [1, 8];
export const RICH_STOCK_FACTOR = 2;
export const RICH_CHANCE = 0.2;
/** How far from the school's center a cast still lands in it. */
export const SCHOOL_CAST_RADIUS = 6;
const SWEEP_TICKS = Math.round(1 / DT);

export interface SchoolShare {
  regular: number;
  prized: number;
}

/** What a pool was spawned with. */
export interface SchoolStock extends SchoolShare {
  rich: boolean;
}
/** The fixed stock of a pool placed by a test or a capture script. */
const PLACED_STOCK: SchoolStock = { rich: false, regular: 20, prized: 5 };

type LedgerOwner = Pick<PlayerMeta, 'characterId' | 'entityId'>;

export interface FishingSchool {
  readonly id: number;
  readonly zoneId: string;
  readonly kit: FishingWaterKit;
  readonly x: number;
  readonly z: number;
  readonly prizedItemId: string;
  /** A School rather than a Shoal. */
  readonly rich: boolean;
  /** What every angler may take. Hidden from every client. */
  readonly stock: SchoolShare;
  readonly expiresAtTick: number;
  /** The Master Baiter Invitational heat this pool belongs to, or null for an
   *  ordinary school. A tournament pool's prizedItemId is TOURNAMENT_POOL_CATCH. */
  readonly heatId: string | null;
  /** What is LEFT for each angler who landed a fish here, by rename-proof key. */
  readonly shares: Map<string, SchoolShare>;
}

interface SchoolSlot {
  readonly zoneId: string;
  /** The zone's first slot never rolls an exotic: there is always water a local
   *  angler can work. */
  readonly plain: boolean;
  school: FishingSchool | null;
  /** Where this slot last held a school, so the next one is really elsewhere. */
  last: SchoolPoint | null;
  /** -1 before the first fill. */
  nextAtTick: number;
}

/** What the client draws and lists. Derived, identical on both hosts. */
export interface FishingSchoolView {
  readonly id: number;
  readonly zoneId: string;
  readonly x: number;
  readonly z: number;
  readonly regularItemIds: readonly string[];
  readonly prizedItemId: string;
  readonly rich: boolean;
  readonly rodTier: number;
  readonly skill: number;
  /** A Master Baiter Invitational pool: open to anyone with a Catch Basket. */
  readonly tournament: boolean;
}

/** [id, zoneId, x, z, prizedItemId, rich as 0 or 1] */
export type FishingSchoolWireRow = readonly [number, string, number, number, string, number];

export const NO_FISHING_SCHOOLS: readonly FishingSchoolView[] = Object.freeze([]);

export class FishingSchoolState {
  readonly slots: SchoolSlot[] = [];
  readonly schools = new Map<number, FishingSchool>();
  /** The school each live cast went into, by entity id. */
  readonly casts = new Map<number, FishingSchool>();
  /** The live schools each angler holds a ledger on: the self read's index. */
  readonly fishedBy = new Map<string, Set<FishingSchool>>();
  /** The Master Baiter Invitational (src/sim/fishing_tournament/): while a heat
   *  runs, every slot holds a tournament pool instead of its fish. */
  readonly tournament = new FishingTournamentState();
  /** The heat the slots were last filled for, so a heat edge refills them. */
  private poolsHeatId: string | null = null;
  rev = 0;
  private nextId = 1;
  private readonly rng: Rng;
  private wireRev = -1;
  private wire = '[]';
  private views: readonly FishingSchoolView[] = NO_FISHING_SCHOOLS;
  private viewsRev = -1;

  constructor(seed: number, salt: number) {
    this.rng = new Rng((Math.imul(seed ^ 0x5f15c001, 0x9e3779b1) ^ (salt | 0)) >>> 0);
    for (const [zoneId, zone] of Object.entries(FISHING_SCHOOL_ZONES)) {
      for (let i = 0; i < zone.live; i++) {
        this.slots.push({ zoneId, plain: i === 0, school: null, last: null, nextAtTick: -1 });
      }
    }
  }

  /** The 1 Hz sweep. Retires what expired and fills what is due. */
  sweep(ctx: SimContext): void {
    const tick = ctx.tickCount;
    if (tick % SWEEP_TICKS !== 0) return;
    updateFishingTournament(ctx, this.tournament);
    if (!usesOverworldSiteDressing(getActiveWorldContent().presentationMode)) return;
    const heat = this.tournament.heat;
    const heatId = heat?.heatId ?? null;
    if (heatId !== this.poolsHeatId) {
      // A heat opened or closed: every slot drops what it holds and refills at
      // once with the other kind, first lives staggered like a fresh realm's.
      this.poolsHeatId = heatId;
      for (const id of [...this.schools.keys()]) this.remove(id);
      for (const slot of this.slots) {
        slot.school = null;
        slot.nextAtTick = -1;
      }
    }
    // A cast that ended without landing (moved, hit, missed) leaves its pin
    // behind; this keeps the map no larger than the live anglers.
    for (const pid of this.casts.keys()) {
      if (!ctx.entities.get(pid)?.fishCastZoneId) this.casts.delete(pid);
    }
    for (const school of this.schools.values()) {
      if (tick >= school.expiresAtTick) this.remove(school.id);
    }
    for (const slot of this.slots) {
      if (slot.school) {
        if (this.schools.has(slot.school.id)) continue;
        slot.school = null;
        const rest = heat
          ? this.rng.range(TOURNAMENT_POOL_REST_MIN_SEC, TOURNAMENT_POOL_REST_MAX_SEC)
          : this.rng.range(SCHOOL_REST_MIN_SEC, SCHOOL_REST_MAX_SEC);
        slot.nextAtTick = tick + Math.ceil(rest / DT);
        continue;
      }
      if (tick < slot.nextAtTick) continue;
      const spot = pickSchoolSpot(this.rng, slot.zoneId, [...this.schools.values()], slot.last);
      if (!spot) continue;
      // The first fill ages every school by a random amount, so a fresh realm
      // does not lose all of them in the same second half an hour later.
      const life = slot.nextAtTick < 0 ? this.rng.range(0.25, 1) : 1;
      if (heat) {
        const lifeTicks = Math.ceil((TOURNAMENT_POOL_LIFETIME_SEC * life) / DT);
        slot.school = this.add(
          { zoneId: slot.zoneId, ...spot },
          TOURNAMENT_POOL_CATCH,
          Math.min(heat.endsAtTick, tick + lifeTicks),
          { rich: false, regular: this.rollRange(TOURNAMENT_POOL_FISH), prized: 0 },
          heat.heatId,
        );
        slot.nextAtTick = 0;
        slot.last = spot;
        continue;
      }
      const prized = slot.plain
        ? KIT_FISH[FISHING_SCHOOL_ZONES[slot.zoneId].kit][1]
        : this.pickPrized(slot.zoneId);
      slot.school = this.add(
        { zoneId: slot.zoneId, ...spot },
        prized,
        tick + Math.ceil((SCHOOL_LIFETIME_SEC * life) / DT),
        this.rollStock(),
      );
      slot.nextAtTick = 0;
      slot.last = spot;
    }
  }

  private rollRange([lo, hi]: readonly [number, number]): number {
    return lo + Math.floor(this.rng.next() * (hi - lo + 1));
  }

  private rollStock(): SchoolStock {
    const rich = this.rng.next() < RICH_CHANCE;
    const factor = rich ? RICH_STOCK_FACTOR : 1;
    const roll = ([lo, hi]: readonly [number, number]): number =>
      factor * (lo + Math.floor(this.rng.next() * (hi - lo + 1)));
    return { rich, regular: roll(SHOAL_REGULAR_FISH), prized: roll(SHOAL_PRIZED_FISH) };
  }

  private pickPrized(zoneId: string): string {
    const rows = FISHING_SCHOOL_ZONES[zoneId].prized;
    let roll = this.rng.next() * rows.reduce((sum, row) => sum + row.weight, 0);
    for (const row of rows) {
      roll -= row.weight;
      if (roll < 0) return row.itemId;
    }
    return rows[rows.length - 1].itemId;
  }

  add(
    site: Pick<FishingSchool, 'zoneId' | 'x' | 'z'>,
    prizedItemId: string,
    expiresAtTick: number,
    stock: SchoolStock = PLACED_STOCK,
    heatId: string | null = null,
  ): FishingSchool {
    const school: FishingSchool = {
      id: this.nextId++,
      zoneId: site.zoneId,
      kit: fishingKitForZone(site.zoneId),
      x: site.x,
      z: site.z,
      prizedItemId,
      rich: stock.rich,
      stock: { regular: stock.regular, prized: stock.prized },
      expiresAtTick,
      heatId,
      shares: new Map(),
    };
    this.schools.set(school.id, school);
    this.rev++;
    return school;
  }

  private remove(id: number): void {
    const school = this.schools.get(id);
    if (!school) return;
    for (const key of school.shares.keys()) {
      const fished = this.fishedBy.get(key);
      fished?.delete(school);
      if (fished?.size === 0) this.fishedBy.delete(key);
    }
    this.schools.delete(id);
    this.rev++;
  }

  /** The realm-wide rows, serialized once per change and shared by every session. */
  wireJson(): string {
    if (this.wireRev !== this.rev) {
      this.wireRev = this.rev;
      const rows: FishingSchoolWireRow[] = [];
      for (const s of this.schools.values())
        rows.push([s.id, s.zoneId, s.x, s.z, s.prizedItemId, s.rich ? 1 : 0]);
      this.wire = JSON.stringify(rows);
    }
    return this.wire;
  }

  viewList(): readonly FishingSchoolView[] {
    if (this.viewsRev !== this.rev) {
      this.viewsRev = this.rev;
      this.views = decodeFishingSchoolRows(JSON.parse(this.wireJson()));
    }
    return this.views;
  }
}

/** Both hosts build their views here, so they cannot drift. A row naming content
 *  this build does not have is dropped. */
export function decodeFishingSchoolRows(raw: unknown): readonly FishingSchoolView[] {
  if (!Array.isArray(raw)) return NO_FISHING_SCHOOLS;
  const out: FishingSchoolView[] = [];
  for (const row of raw) {
    if (!Array.isArray(row)) continue;
    const [id, zoneId, x, z, prizedItemId, rich] = row as unknown as FishingSchoolWireRow;
    if (!Number.isFinite(id) || !Number.isFinite(x) || !Number.isFinite(z)) continue;
    if (prizedItemId === TOURNAMENT_POOL_CATCH) {
      out.push({
        id,
        zoneId,
        x,
        z,
        regularItemIds: TOURNAMENT_SPECIES_IDS,
        prizedItemId,
        rich: false,
        rodTier: 1,
        skill: 0,
        tournament: true,
      });
      continue;
    }
    if (!Object.hasOwn(PRIZED_CATCH_ROD_TIER, prizedItemId)) continue;
    out.push({
      id,
      zoneId,
      x,
      z,
      regularItemIds: schoolRegularFish(fishingKitForZone(zoneId), prizedItemId),
      prizedItemId,
      rich: rich === 1,
      rodTier: schoolRodTier(prizedItemId),
      skill: schoolSkillRequired(prizedItemId),
      tournament: false,
    });
  }
  return out;
}

export function schoolRodTier(prizedItemId: string): number {
  return PRIZED_CATCH_ROD_TIER[prizedItemId] ?? 1;
}

/** The fishing skill a school asks for: the shipped threshold of its own rung. */
export function schoolSkillRequired(prizedItemId: string): number {
  return FISHING_CATCH_BAND_THRESHOLDS[schoolRodTier(prizedItemId) - 1];
}

/** The regular fish of a school: the kit's pair minus whatever is prized here. */
export function schoolRegularFish(kit: FishingWaterKit, prizedItemId: string): readonly string[] {
  return KIT_FISH[kit].filter((id) => id !== prizedItemId);
}

/** The nearest school this point lands a line in, or null. */
export function schoolAt<T extends { x: number; z: number }>(
  schools: Iterable<T>,
  x: number,
  z: number,
): T | null {
  let best: T | null = null;
  let bestD = SCHOOL_CAST_RADIUS * SCHOOL_CAST_RADIUS;
  for (const school of schools) {
    const d = (school.x - x) ** 2 + (school.z - z) ** 2;
    if (d <= bestD) {
      best = school;
      bestD = d;
    }
  }
  return best;
}

/** What is left in this school for this angler. */
export function schoolShareFor(school: FishingSchool, owner: LedgerOwner): SchoolShare {
  return school.shares.get(feastOwnerKey(owner)) ?? school.stock;
}

export interface SchoolCatch {
  itemId: string;
  /** Spends the angler's prized share; a lured catch spends a regular one. */
  prized: boolean;
  /** A regular catch the lure turned into the prized fish. */
  lured: boolean;
}

/** Which fish a landed line brings up. `frac` is where in the catch table's fish
 *  slice the session's ONE draw fell, in [0, 1): drawing without replacement out
 *  of what is left needs no second draw. Null when the angler's share is gone. */
export function schoolCatchFor(
  school: Pick<FishingSchool, 'kit' | 'prizedItemId'>,
  share: SchoolShare,
  frac: number,
  lureChance = 0,
): SchoolCatch | null {
  const left = share.regular + share.prized;
  if (left <= 0) return null;
  const n = Math.min(left - 1, Math.max(0, Math.floor(frac * left)));
  if (n < share.prized) return { itemId: school.prizedItemId, prized: true, lured: false };
  // Where the draw fell INSIDE the chosen fish is a fresh uniform, so the lure
  // rolls on it without a second draw.
  if (frac * left - n < lureChance)
    return { itemId: school.prizedItemId, prized: false, lured: true };
  const regular = schoolRegularFish(school.kit, school.prizedItemId);
  return { itemId: regular[(n - share.prized) % regular.length], prized: false, lured: false };
}

/** Take one fish out of the angler's share. */
export function spendSchoolShare(
  state: FishingSchoolState,
  school: FishingSchool,
  owner: LedgerOwner,
  prized: boolean,
): void {
  const key = feastOwnerKey(owner);
  const share = { ...schoolShareFor(school, owner) };
  if (prized) share.prized--;
  else share.regular--;
  school.shares.set(key, share);
  // A school that despawned under a live line pays the line but is gone from
  // every list, so it must not enter an index nothing would ever clear.
  if (!state.schools.has(school.id)) return;
  const fished = state.fishedBy.get(key);
  if (fished) fished.add(school);
  else state.fishedBy.set(key, new Set([school]));
}

/** The live pools this viewer has emptied, by id. Deliberately no counts. */
export type FishedOutSchools = readonly number[];
export const NO_FISHED_OUT_SCHOOLS: FishedOutSchools = Object.freeze([]);

export function fishedOutSchoolsFor(ctx: SimContext, pid: number): FishedOutSchools {
  const meta = ctx.players.get(pid);
  if (!meta) return NO_FISHED_OUT_SCHOOLS;
  const key = feastOwnerKey(meta);
  const fished = ctx.fishingSchools.fishedBy.get(key);
  if (!fished) return NO_FISHED_OUT_SCHOOLS;
  const out: number[] = [];
  for (const school of fished) {
    const share = school.shares.get(key);
    if (share && share.regular + share.prized <= 0) out.push(school.id);
  }
  return out.length > 0 ? out : NO_FISHED_OUT_SCHOOLS;
}

/** Test and capture seam: put a school anywhere. No command reaches it. */
export function placeFishingSchool(
  ctx: SimContext,
  x: number,
  z: number,
  zoneId: string,
  prizedItemId: string = KIT_FISH[fishingKitForZone(zoneId)][1],
): FishingSchool {
  return ctx.fishingSchools.add(
    { zoneId, x, z },
    prizedItemId,
    ctx.tickCount + Math.ceil(SCHOOL_LIFETIME_SEC / DT),
  );
}
