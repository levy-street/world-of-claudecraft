import { describe, expect, it } from 'vitest';
import { FISHING_SCHOOL_WATER } from '../src/sim/content/fishing_school_water';
import {
  FISHING_SCHOOL_ZONES,
  FISHING_WATER_CELL,
  KIT_FISH,
  PRIZED_CATCH_ROD_TIER,
} from '../src/sim/content/fishing_schools';
import { FISHING_RARE_ID, FISHING_TABLES_BY_BAND } from '../src/sim/content/items';
import { ITEMS, zoneAt } from '../src/sim/data';
import { PLAYER_SWIM_DEPTH } from '../src/sim/pathfind';
import { feastOwnerKey } from '../src/sim/professions/feast';
import { firstSchoolSampleAhead, startFishing } from '../src/sim/professions/fishing';
import { pickSchoolSpot, schoolWaterCells } from '../src/sim/professions/fishing_school_placement';
import {
  decodeFishingSchoolRows,
  FishingSchoolState,
  NO_FISHED_OUT_SCHOOLS,
  placeFishingSchool,
  SCHOOL_LIFETIME_SEC,
  SCHOOL_REST_MAX_SEC,
  SCHOOL_REST_MIN_SEC,
  schoolCatchFor,
  schoolShareFor,
  schoolSkillRequired,
} from '../src/sim/professions/fishing_schools';
import { fishingLureChance } from '../src/sim/professions/lures';
import { slotEffect, slotToolEffectRefused } from '../src/sim/professions/tools';
import { Rng } from '../src/sim/rng';
import { Sim } from '../src/sim/sim';
import type { SimContext } from '../src/sim/sim_context';
import { DT, type SimEvent } from '../src/sim/types';
import { groundHeight, inHollowOpenSea, waterLevel, waterLevelAt } from '../src/sim/world';
import { WORLD_SEED } from '../src/sim/world_seed';

const SITES = [
  {
    id: 'eastbrook_vale_lake_1',
    zoneId: 'eastbrook_vale',
    kind: 'lake',
    x: -98,
    z: 70,
    stand: {
      x: -93.2,
      z: 68.7,
    },
  },
  {
    id: 'eastbrook_vale_coast_1',
    zoneId: 'eastbrook_vale',
    kind: 'coast',
    x: 22,
    z: -158,
    stand: {
      x: 28.5,
      z: -146.7,
    },
  },
];
const site = (id: string) => {
  const found = SITES.find((s) => s.id === id);
  if (!found) throw new Error(id);
  return found;
};

function anglerAt(siteId: string, prized?: string, opts: { skill?: number; rod?: string } = {}) {
  const sim = new Sim({ seed: WORLD_SEED, playerClass: 'warrior', autoEquip: true });
  const s = site(siteId);
  const school = placeFishingSchool(sim.ctx, s.x, s.z, s.zoneId, prized);
  const p = sim.player;
  p.pos = { x: s.stand.x, y: groundHeight(s.stand.x, s.stand.z, WORLD_SEED), z: s.stand.z };
  p.prevPos = { ...p.pos };
  p.facing = Math.atan2(s.x - s.stand.x, s.z - s.stand.z);
  const meta = sim.players.get(sim.playerId)!;
  meta.gatheringProficiency.fishing = opts.skill ?? 0;
  sim.addItem(opts.rod ?? 'simple_fishing_pole', 1);
  return { sim, school, p, meta };
}

type Angler = ReturnType<typeof anglerAt>;

/** Cast and reel once, with the session's rng pinned to `u` for the catch. */
function catchOnce({ sim, p, meta }: Angler, u: number): SimEvent[] {
  startFishing(sim.ctx, p, meta);
  expect(p.fishBiteAtTick).toBeGreaterThan(0);
  p.fishReelDeadlineTick = sim.tickCount + 1;
  const next = sim.ctx.rng.next;
  sim.ctx.rng.next = () => u;
  const from = sim.events.length;
  startFishing(sim.ctx, p, meta);
  sim.ctx.rng.next = next;
  return sim.events.slice(from);
}

const results = (events: SimEvent[]) =>
  events.filter((e) => e.type === 'fishingResult') as Extract<
    SimEvent,
    { type: 'fishingResult' }
  >[];
const errors = (sim: Sim, from: number) =>
  sim.events.slice(from).flatMap((e) => (e.type === 'error' ? [e.text] : []));

/** A dry bank the school can be fished from, well clear of the fatigue sea. */
function hasBank(x: number, z: number): boolean {
  for (let d = 4; d <= 16; d += 1) {
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      const sx = x + Math.sin(a) * d;
      const sz = z + Math.cos(a) * d;
      const h = groundHeight(sx, sz, WORLD_SEED);
      if (h < waterLevel() - 0.3 || h > waterLevel() + 5) continue;
      if (h <= waterLevel() + 0.4 && inHollowOpenSea(sx, sz)) continue;
      const facing = Math.atan2(x - sx, z - sz);
      if (firstSchoolSampleAhead([{ x, z }], sx, sz, facing, WORLD_SEED)) return true;
    }
  }
  return false;
}

describe('school water', () => {
  it('covers every school zone, and Thornpeak holds none', () => {
    const wet = Object.keys(FISHING_SCHOOL_WATER).filter((id) => schoolWaterCells(id).length > 0);
    expect(new Set(wet)).toEqual(new Set(Object.keys(FISHING_SCHOOL_ZONES)));
    expect(schoolWaterCells('thornpeak_heights')).toEqual([]);
  });

  it('is deep water of its own zone wherever in a cell a school lands', () => {
    const half = FISHING_WATER_CELL / 2;
    for (const zoneId of Object.keys(FISHING_SCHOOL_ZONES)) {
      for (const c of schoolWaterCells(zoneId)) {
        for (const [dx, dz] of [
          [-half, -half],
          [-half, half],
          [half, -half],
          [half, half],
        ]) {
          const x = c.x + dx;
          const z = c.z + dz;
          const ok =
            zoneAt(x, z).id === zoneId &&
            waterLevelAt(x, z, WORLD_SEED) === waterLevel() &&
            groundHeight(x, z, WORLD_SEED) < waterLevel() - PLAYER_SWIM_DEPTH;
          if (!ok) expect.fail(`${zoneId} ${x} ${z}`);
        }
      }
    }
  }, 60_000);

  it('holds no water that takes a swim to fish', () => {
    // The survey drops every cell no walking or wading angler can cast into
    // (scripts/fishing/survey_school_sites.ts, castOnFoot).
    const cells = Object.keys(FISHING_SCHOOL_ZONES).map((id) => schoolWaterCells(id).length);
    expect(cells.reduce((sum, n) => sum + n, 0)).toBe(5907);
    const has = (zoneId: string, x: number, z: number) =>
      schoolWaterCells(zoneId).some((c) => c.x === x && c.z === z);
    expect(has('drakelands', 525, 2250)).toBe(false);
    expect(has('nightbloom', -489, 1767)).toBe(false);
  });

  it('rolls spots a dry bank can cast into, and hardly ever the same one twice', () => {
    for (const zoneId of Object.keys(FISHING_SCHOOL_ZONES)) {
      const rng = new Rng(5);
      const seen = new Set<string>();
      let last = null;
      for (let i = 0; i < 100; i++) {
        const spot: { x: number; z: number } | null = pickSchoolSpot(rng, zoneId, [], last);
        if (!spot) throw new Error(zoneId);
        expect(zoneAt(spot.x, spot.z).id).toBe(zoneId);
        if (!hasBank(spot.x, spot.z)) expect.fail(`${zoneId} ${spot.x} ${spot.z}`);
        seen.add(`${spot.x}:${spot.z}`);
        last = spot;
      }
      expect(seen.size, zoneId).toBeGreaterThan(90);
    }
  }, 60_000);

  it('reaches lake and coast alike, and nothing but lakes where there is no coast', () => {
    const kinds = (zoneId: string) => {
      const rng = new Rng(8);
      const coast = new Set(
        FISHING_SCHOOL_WATER[zoneId].coast
          .split(',')
          .filter(Boolean)
          .flatMap((run) => {
            const [i, j, n] = run.split(' ').map(Number);
            return Array.from({ length: n }, (_, k) => `${i}:${j + k}`);
          }),
      );
      let onCoast = 0;
      for (let n = 0; n < 200; n++) {
        const s = pickSchoolSpot(rng, zoneId, [], null)!;
        const i = Math.round(s.x / FISHING_WATER_CELL);
        const j = Math.round(s.z / FISHING_WATER_CELL);
        if (coast.has(`${i}:${j}`)) onCoast++;
      }
      return onCoast;
    };
    expect(kinds('mirefen_marsh')).toBe(0);
    expect(kinds('eastbrook_vale')).toBeGreaterThan(80);
    expect(kinds('eastbrook_vale')).toBeLessThan(190);
  });

  it('keeps clear of the live schools and of the last spot', () => {
    const rng = new Rng(2);
    const live = [pickSchoolSpot(rng, 'eastbrook_vale', [], null)!];
    for (let n = 0; n < 200; n++) {
      const spot = pickSchoolSpot(rng, 'eastbrook_vale', live, null)!;
      expect(Math.hypot(spot.x - live[0].x, spot.z - live[0].z)).toBeGreaterThanOrEqual(48);
      const moved = pickSchoolSpot(rng, 'eastbrook_vale', [], live[0])!;
      expect(Math.hypot(moved.x - live[0].x, moved.z - live[0].z)).toBeGreaterThanOrEqual(70);
    }
  });

  it('still answers when the water is too crowded to keep the distance', () => {
    const everywhere = schoolWaterCells('proving_shore');
    expect(pickSchoolSpot(new Rng(1), 'proving_shore', everywhere, null)).not.toBeNull();
    expect(pickSchoolSpot(new Rng(1), 'thornpeak_heights', [], null)).toBeNull();
  });

  it('keeps the plain catch of every kit on its prized list, and every prized catch gated', () => {
    for (const [zoneId, zone] of Object.entries(FISHING_SCHOOL_ZONES)) {
      const ids = zone.prized.map((row) => row.itemId);
      expect(ids, zoneId).toContain(KIT_FISH[zone.kit][1]);
      for (const id of ids) expect(Object.hasOwn(PRIZED_CATCH_ROD_TIER, id), id).toBe(true);
    }
  });
});

describe('spawn cycle', () => {
  const ctxAt = (tickCount: number) =>
    ({ tickCount, entities: new Map() }) as unknown as SimContext;
  const total = Object.values(FISHING_SCHOOL_ZONES).reduce((sum, z) => sum + z.live, 0);

  it('fills every slot on the first sweep, each on its own water, one plain per zone', () => {
    const state = new FishingSchoolState(1, 0);
    state.sweep(ctxAt(0));
    expect(state.schools.size).toBe(total);
    const schools = [...state.schools.values()];
    expect(new Set(schools.map((s) => `${s.x}:${s.z}`)).size).toBe(total);
    for (const [zoneId, zone] of Object.entries(FISHING_SCHOOL_ZONES)) {
      const here = schools.filter((s) => s.zoneId === zoneId);
      expect(here.length).toBe(zone.live);
      expect(here.some((s) => s.prizedItemId === KIT_FISH[zone.kit][1])).toBe(true);
    }
  });

  it('retires a school after thirty minutes and rests before the next one', () => {
    const state = new FishingSchoolState(1, 0);
    state.sweep(ctxAt(0));
    const slot = state.slots[0];
    const first = slot.school!;
    expect(first.expiresAtTick).toBeLessThanOrEqual(SCHOOL_LIFETIME_SEC / DT);
    const gone = Math.ceil(first.expiresAtTick * DT) / DT;
    state.sweep(ctxAt(gone - 20));
    expect(state.schools.has(first.id)).toBe(true);
    state.sweep(ctxAt(gone));
    expect(state.schools.has(first.id)).toBe(false);
    expect(slot.nextAtTick - gone).toBeGreaterThanOrEqual(SCHOOL_REST_MIN_SEC / DT);
    expect(slot.nextAtTick - gone).toBeLessThanOrEqual(SCHOOL_REST_MAX_SEC / DT + 1);
    const back = Math.ceil(slot.nextAtTick * DT) / DT;
    state.sweep(ctxAt(back));
    expect(slot.school!.expiresAtTick - back).toBe(SCHOOL_LIFETIME_SEC / DT);
  });

  it('is reproducible per seed and salt, and the salt moves it', () => {
    const layout = (seed: number, salt: number) => {
      const state = new FishingSchoolState(seed, salt);
      state.sweep(ctxAt(0));
      return state.wireJson();
    };
    expect(layout(7, 0)).toBe(layout(7, 0));
    expect(layout(7, 0)).not.toBe(layout(7, 123456));
  });

  it('draws nothing from the shared rng', () => {
    const sim = new Sim({ seed: 3, playerClass: 'warrior' });
    let draws = 0;
    sim.ctx.rng.setObserver(() => draws++);
    sim.fishingSchoolState.sweep({ ...ctxAt(0), rng: sim.ctx.rng } as unknown as SimContext);
    expect(draws).toBe(0);
    expect(sim.fishingSchools.length).toBe(total);
  });

  it('rolls a hidden stock: 1 to 8 prized in a shoal, double in a school, all values seen', () => {
    const seen = { shoal: new Set<number>(), school: new Set<number>() };
    let rich = 0;
    let all = 0;
    for (let salt = 0; salt < 60; salt++) {
      const state = new FishingSchoolState(1, salt);
      state.sweep(ctxAt(0));
      for (const s of state.schools.values()) {
        all++;
        if (s.rich) rich++;
        seen[s.rich ? 'school' : 'shoal'].add(s.stock.prized);
        const k = s.rich ? 2 : 1;
        expect(s.stock.regular).toBeGreaterThanOrEqual(6 * k);
        expect(s.stock.regular).toBeLessThanOrEqual(12 * k);
      }
      // [id, zone, x, z, prized fish, rich]: no count travels.
      for (const row of JSON.parse(state.wireJson())) expect(row.length).toBe(6);
    }
    expect([...seen.shoal].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect([...seen.school].sort((a, b) => a - b)).toEqual([2, 4, 6, 8, 10, 12, 14, 16]);
    expect(rich / all).toBeGreaterThan(0.17);
    expect(rich / all).toBeLessThan(0.23);
    const view = new FishingSchoolState(1, 0);
    view.sweep(ctxAt(0));
    expect(Object.keys(view.viewList()[0])).not.toContain('stock');
  });

  it('round-trips the wire and drops rows this build cannot name', () => {
    const state = new FishingSchoolState(1, 0);
    state.sweep(ctxAt(0));
    expect(decodeFishingSchoolRows(JSON.parse(state.wireJson()))).toEqual(state.viewList());
    expect(decodeFishingSchoolRows([[1, 'eastbrook_vale', 0, 0, 'constructor'], 'x'])).toEqual([]);
    expect(decodeFishingSchoolRows(null)).toEqual([]);
  });
});

describe('casting', () => {
  it('refuses open water and takes a school, on a lake and on the coast', () => {
    for (const id of ['eastbrook_vale_lake_1', 'eastbrook_vale_coast_1']) {
      const a = anglerAt(id);
      a.sim.fishingSchoolState.schools.clear();
      const from = a.sim.events.length;
      startFishing(a.sim.ctx, a.p, a.meta);
      expect(errors(a.sim, from)).toEqual(['You need to face a shoal or school of fish.']);
      a.sim.fishingSchoolState.schools.set(a.school.id, a.school);
      startFishing(a.sim.ctx, a.p, a.meta);
      expect(a.p.castingAbility).not.toBeNull();
    }
  });

  it.each([
    ['rod short', 'raw_stillmere_salmon', { skill: 200 }, { requiredTier: 6 }],
    [
      'skill short',
      'raw_bog_eel',
      { skill: 99, rod: 'ironreel_fishing_rod' },
      { requiredTier: 2, wieldProficiency: 100 },
    ],
  ] as const)('denies a prized school: %s', (_name, prized, opts, denial) => {
    const a = anglerAt('eastbrook_vale_lake_1', prized, opts);
    const from = a.sim.events.length;
    startFishing(a.sim.ctx, a.p, a.meta);
    expect(a.p.castingAbility).toBeNull();
    expect(a.sim.events.slice(from)).toContainEqual(
      expect.objectContaining({ type: 'gatherDenied', surface: 'fishing', ...denial }),
    );
  });

  it('asks for exactly the rod ladder', () => {
    expect(Object.keys(PRIZED_CATCH_ROD_TIER).map(schoolSkillRequired)).toEqual([
      0, 100, 150, 200, 200, 200,
    ]);
  });
});

describe('the share', () => {
  it('holds exactly its stock for every angler, then closes', () => {
    const a = anglerAt('eastbrook_vale_lake_1');
    const seen: Record<string, number> = {};
    const rng = new Rng(9);
    let guard = 0;
    while (schoolShareFor(a.school, a.meta).regular + schoolShareFor(a.school, a.meta).prized > 0) {
      for (const r of results(catchOnce(a, rng.next()))) seen[r.itemId] = (seen[r.itemId] ?? 0) + 1;
      a.meta.inventory = a.meta.inventory.filter((s) => s.itemId === 'simple_fishing_pole');
      if (guard++ > 400) throw new Error('share never emptied');
    }
    expect(seen.raw_river_perch).toBe(20);
    expect(seen.raw_mirror_trout).toBe(5);
    const from = a.sim.events.length;
    startFishing(a.sim.ctx, a.p, a.meta);
    expect(errors(a.sim, from)).toEqual(['You have caught all the fish here.']);
    // Another angler's share is untouched.
    const other = { characterId: 999, entityId: 4242 } as unknown as typeof a.meta;
    expect(schoolShareFor(a.school, other)).toEqual({ regular: 20, prized: 5 });
  });

  it('keeps the empty hook, junk and koi odds of the table, none of them spending the share', () => {
    const table = FISHING_TABLES_BY_BAND[0].eastbrook_vale;
    const total = table.reduce((sum, e) => sum + e.weight, 0);
    let at = 0;
    for (const entry of table) {
      const a = anglerAt('eastbrook_vale_lake_1');
      const events = results(catchOnce(a, (at + entry.weight / 2) / total));
      at += entry.weight;
      const spent =
        25 -
        (() => {
          const s = schoolShareFor(a.school, a.meta);
          return s.regular + s.prized;
        })();
      if (entry.itemId === null) expect(events).toEqual([]);
      else if (entry.itemId === 'tangled_weed' || entry.itemId === FISHING_RARE_ID)
        expect(events[0].itemId).toBe(entry.itemId);
      else {
        expect(spent).toBe(1);
        continue;
      }
      expect(spent).toBe(0);
    }
  });

  it('weights the next fish by what is left', () => {
    const school = { kit: 'eastbrook_vale' as const, prizedItemId: 'raw_stillmere_salmon' };
    expect(schoolCatchFor(school, { regular: 20, prized: 5 }, 0.199)?.prized).toBe(true);
    expect(schoolCatchFor(school, { regular: 20, prized: 5 }, 0.2)?.prized).toBe(false);
    expect(schoolCatchFor(school, { regular: 0, prized: 1 }, 0.999)?.prized).toBe(true);
    expect(schoolCatchFor(school, { regular: 1, prized: 0 }, 0)?.prized).toBe(false);
    expect(schoolCatchFor(school, { regular: 0, prized: 0 }, 0.5)).toBeNull();
    // An exotic school's regulars are both fish of the water.
    const kinds = new Set(
      Array.from({ length: 25 }, (_, n) =>
        schoolCatchFor(school, { regular: 20, prized: 5 }, n / 25),
      ).map((c) => c?.itemId),
    );
    expect(kinds).toEqual(new Set(['raw_stillmere_salmon', 'raw_river_perch', 'raw_mirror_trout']));
  });

  it('spends one shared draw per catch', () => {
    const a = anglerAt('eastbrook_vale_lake_1');
    startFishing(a.sim.ctx, a.p, a.meta);
    a.p.fishReelDeadlineTick = a.sim.tickCount + 1;
    let draws = 0;
    a.sim.ctx.rng.setObserver(() => draws++);
    startFishing(a.sim.ctx, a.p, a.meta);
    expect(draws).toBe(1);
  });

  it('pays a line already in the water when the school leaves, and indexes nothing dead', () => {
    const a = anglerAt('eastbrook_vale_lake_1');
    startFishing(a.sim.ctx, a.p, a.meta);
    a.sim.fishingSchoolState.schools.delete(a.school.id);
    a.p.fishReelDeadlineTick = a.sim.tickCount + 1;
    const next = a.sim.ctx.rng.next;
    a.sim.ctx.rng.next = () => 0.1;
    startFishing(a.sim.ctx, a.p, a.meta);
    a.sim.ctx.rng.next = next;
    expect(a.sim.countItem('raw_mirror_trout') + a.sim.countItem('raw_river_perch')).toBe(1);
    expect(a.sim.fishingSchoolState.fishedBy.size).toBe(0);
  });

  it('reports only that a school is emptied, and drops that with the school', () => {
    const a = anglerAt('eastbrook_vale_lake_1');
    expect(a.sim.fishedOutSchools).toBe(NO_FISHED_OUT_SCHOOLS);
    catchOnce(a, 0);
    expect(a.sim.fishedOutSchools).toBe(NO_FISHED_OUT_SCHOOLS);
    a.school.shares.set([...a.school.shares.keys()][0], { regular: 0, prized: 0 });
    expect(a.sim.fishedOutSchools).toEqual([a.school.id]);
    a.sim.fishingSchoolState.sweep({
      tickCount: Math.ceil(a.school.expiresAtTick / 20) * 20,
      entities: new Map(),
    } as unknown as SimContext);
    expect(a.sim.fishedOutSchools).toBe(NO_FISHED_OUT_SCHOOLS);
    expect(a.sim.fishingSchoolState.fishedBy.size).toBe(0);
  });
});

describe('the lure', () => {
  it('slots on a rod and nothing else, and a rod takes nothing else', () => {
    expect(slotToolEffectRefused('fishing', 'sunglint_lure')).toBe(false);
    for (const id of ['mining', 'logging', 'herbalism', 'farming'])
      expect(slotToolEffectRefused(id, 'sunglint_lure'), id).toBe(true);
    for (const id of ['gatherers_cache', 'artisans_eye', 'makers_charm'])
      expect(slotToolEffectRefused('fishing', id), id).toBe(true);
  });

  const open = { kit: 'eastbrook_vale' as const, prizedItemId: 'raw_stillmere_salmon' };

  // The live tuning, so a balance change does not have to touch these tests.
  const lure = fishingLureChance({ toolEffectSlots: { fishing: slotEffect('sunglint_lure') } });

  it('turns its chance of the regular fish into the prized one, and nothing else', () => {
    expect(lure).toBeGreaterThan(0);
    expect(lure).toBeLessThan(1);
    const tally = (chance: number) => {
      const N = 20_000;
      const out = { prized: 0, lured: 0, plain: 0 };
      for (let i = 0; i < N; i++) {
        const c = schoolCatchFor(open, { regular: 20, prized: 5 }, (i + 0.5) / N, chance)!;
        if (c.prized) out.prized++;
        else if (c.lured) {
          out.lured++;
          expect(c.itemId).toBe('raw_stillmere_salmon');
        } else out.plain++;
      }
      return out;
    };
    expect(tally(0)).toEqual({ prized: 4000, lured: 0, plain: 16000 });
    const lured = Math.round(16000 * lure);
    expect(tally(lure)).toEqual({ prized: 4000, lured, plain: 16000 - lured });
  });

  it('lands prized fish beyond the stock, still one fish a hook, paid by the regular share', () => {
    const a = anglerAt('eastbrook_vale_lake_1');
    a.meta.toolEffectSlots = { fishing: slotEffect('sunglint_lure') };
    a.school.shares.set(feastOwnerKey(a.meta), { regular: 4, prized: 0 });
    const [r] = results(catchOnce(a, 0)); // the low end of a fish: inside the lure's chance
    expect(r).toMatchObject({ itemId: 'raw_mirror_trout' });
    expect(a.sim.countItem('raw_mirror_trout')).toBe(1);
    expect(schoolShareFor(a.school, a.meta)).toEqual({ regular: 3, prized: 0 });
    expect(a.meta.toolEffectSlots.fishing?.durability).toBe(19);
  });

  it('cannot pass the stock without a lure', () => {
    const a = anglerAt('eastbrook_vale_lake_1');
    a.school.shares.set(feastOwnerKey(a.meta), { regular: 4, prized: 0 });
    expect(results(catchOnce(a, 0))[0].itemId).toBe('raw_river_perch');
  });

  it('spends a charge on an unlucky regular fish, and none on a prized one', () => {
    const a = anglerAt('eastbrook_vale_lake_1');
    a.meta.toolEffectSlots = { fishing: slotEffect('sunglint_lure') };
    expect(results(catchOnce(a, 0))[0].itemId).toBe('raw_mirror_trout');
    expect(schoolShareFor(a.school, a.meta)).toEqual({ regular: 20, prized: 4 });
    expect(a.meta.toolEffectSlots.fishing?.durability).toBe(20);
    const b = anglerAt('eastbrook_vale_lake_1');
    b.meta.toolEffectSlots = { fishing: slotEffect('sunglint_lure') };
    b.school.shares.set(feastOwnerKey(b.meta), { regular: 1, prized: 0 });
    // One fish left: the top of the fish slice is the far end of it.
    const table = FISHING_TABLES_BY_BAND[0].eastbrook_vale;
    const total = table.reduce((sum, e) => sum + e.weight, 0);
    let u = -1;
    let at = 0;
    for (const e of table) {
      if (e.itemId === 'raw_mirror_trout') u = (at + e.weight * 0.999) / total;
      at += e.weight;
    }
    expect(results(catchOnce(b, u))[0].itemId).toBe('raw_river_perch');
    expect(b.meta.toolEffectSlots.fishing?.durability).toBe(19);
  });

  it('spends no charge on a koi', () => {
    const a = anglerAt('eastbrook_vale_lake_1');
    a.meta.toolEffectSlots = { fishing: slotEffect('sunglint_lure') };
    expect(results(catchOnce(a, 0.895))[0].itemId).toBe(FISHING_RARE_ID);
    expect(a.meta.toolEffectSlots.fishing?.durability).toBe(20);
  });

  it('announces the last charge', () => {
    const a = anglerAt('eastbrook_vale_lake_1');
    a.meta.toolEffectSlots = { fishing: { ...slotEffect('sunglint_lure'), durability: 1 } };
    a.school.shares.set(feastOwnerKey(a.meta), { regular: 4, prized: 0 });
    expect(results(catchOnce(a, 0))[0].effectDepleted).toBe(true);
    const after = results(catchOnce(a, 0))[0];
    expect(after.itemId).toBe('raw_river_perch');
    expect(after.effectDepleted).toBeUndefined();
  });
});
