// What world entry does with the WOC player bodies under the curtain
// (src/render/characters/woc_entry_prepare.ts): the local player's own hairstyle and facial
// hair are given a bounded chance to settle before their body is built, and both body fits
// of every class are prepared, a slice at a time, so the first sighting of the other body
// type never measures and bakes it inside a live frame (PR 4360 review, S8). The clock and
// the yield are injected; the head store and prepareVisual are doubles.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { prepareVisual, visualAssetsResident } from '../src/render/characters/assets';
import { DEFAULT_APPEARANCE } from '../src/render/characters/modular';
import { wocVisualKeys } from '../src/render/characters/woc_entry_core';
import {
  prepareWocEntry,
  prepareWocEntryVisuals,
  settleWocEntryLook,
  settleWocEntryRaceBodies,
  WOC_ENTRY_BODY_PREPARE_WAIT_MS,
  WOC_ENTRY_LOOK_WAIT_MS,
} from '../src/render/characters/woc_entry_prepare';
import { ensureWocHeadForAppearance } from '../src/render/characters/woc_head_packs';
import type { Entity } from '../src/sim/types';
import { ALL_CLASSES } from '../src/sim/types';
import { codeWithoutLineComments } from './helpers/code_without_line_comments';

/** The head store double: each file's state, set by the test. And the race bodies: one is
 *  ready to build on unless the test says otherwise (`bodies`, by `race:fit`), and its file
 *  is then on the wire unless the test names another state for it (`bodyStates`: `failed`,
 *  `unusable`, or `resident` for a file that has landed and is not prepared yet). */
const store = vi.hoisted(() => ({
  state: new Map<string, string>(),
  asks: [] as unknown[][],
  bodies: new Map<string, boolean>(),
  bodyStates: new Map<string, string>(),
  bodyAsks: [] as string[],
  /** What ran, in order, for the cases that pin an order. */
  order: [] as string[],
  /** How many race body prepares are waiting in the work queue. */
  preparing: 0,
}));

vi.mock('../src/render/characters/assets', () => ({
  prepareVisual: vi.fn(),
  visualAssetsResident: vi.fn(() => true),
  ensureWocRaceBody: vi.fn((race: string, fit: string) => {
    store.bodyAsks.push(`${race}:${fit}`);
    return store.bodies.get(`${race}:${fit}`) ?? true;
  }),
  wocRaceBodyResident: vi.fn(
    (race: string, fit: string) => store.bodies.get(`${race}:${fit}`) ?? true,
  ),
  wocRaceBodyState: vi.fn((race: string, fit: string) => {
    const key = `${race}:${fit}`;
    return store.bodyStates.get(key) ?? ((store.bodies.get(key) ?? true) ? 'resident' : 'pending');
  }),
  prefetchWocEntryRaceBodies: vi.fn(() => {
    store.order.push('head start');
    return 2;
  }),
  wocRaceBodyPreparesPending: vi.fn(() => store.preparing > 0),
}));
vi.mock('../src/render/characters/woc_head_packs', () => ({
  // true once every file the look draws is resident (the store's own contract)
  ensureWocHeadForAppearance: vi.fn((...args: unknown[]) => {
    store.asks.push(args);
    return store.state.size > 0 && [...store.state.values()].every((s) => s === 'resident');
  }),
  wocHeadFileState: (url: string) => store.state.get(url) ?? 'idle',
}));

const DIR = 'models/chars/players/woc';
const CORE_A = `${DIR}/head_type_a_core.glb`;
/** An orc's and a goblin's own face files (a race head's core: woc_head_catalog.ts). */
const CORE_OA = `${DIR}/head_type_oa_core.glb`;
const CORE_GA = `${DIR}/head_type_ga_core.glb`;
const MOHAWK = `${DIR}/head_type_a_hair_mohawk.glb`;
const BEARDS = `${DIR}/head_type_a_beards.glb`;
const CORE_B = `${DIR}/head_type_b_core.glb`;
const BOB = `${DIR}/head_type_b_hair_bob.glb`;

const player = (app: Record<string, unknown> | null, over: Partial<Entity> = {}): Entity =>
  ({ kind: 'player', id: 1, templateId: 'mage', modularAppearance: app, ...over }) as Entity;

const male = player({ ...DEFAULT_APPEARANCE, headHair: 'mohawk', headBeard: 'goatee' });

/** A clock the waits advance, with what each wait asked for and a hook run before it. */
function fakeClock(onWait?: (waits: number) => void) {
  let t = 1_000;
  const waits: number[] = [];
  return {
    waits,
    advance: (ms: number) => {
      t += ms;
    },
    clock: {
      now: () => t,
      wait: async (ms: number) => {
        waits.push(ms);
        onWait?.(waits.length);
        t += ms;
      },
    },
  };
}

beforeEach(() => {
  store.state.clear();
  store.asks.length = 0;
  store.bodies.clear();
  store.bodyStates.clear();
  store.bodyAsks.length = 0;
  store.order.length = 0;
  store.preparing = 0;
  vi.mocked(prepareVisual).mockReset();
  vi.mocked(visualAssetsResident).mockReset().mockReturnValue(true);
  vi.mocked(ensureWocHeadForAppearance).mockClear();
});

describe('settleWocEntryLook', () => {
  it('answers at once when the look is already resident, asking for the player own fit', async () => {
    for (const url of [CORE_A, MOHAWK, BEARDS]) store.state.set(url, 'resident');
    const { clock, waits } = fakeClock();
    await expect(settleWocEntryLook(male, clock)).resolves.toBe(true);
    expect(waits).toEqual([]);
    expect(store.asks).toEqual([['male', male.modularAppearance]]);
  });

  it('waits for the files of the look it wears, and no other, to land', async () => {
    store.state.set(CORE_A, 'resident');
    store.state.set(MOHAWK, 'loading');
    store.state.set(BEARDS, 'loading');
    // a hairstyle nobody on this body wears is still on the wire the whole time
    store.state.set(`${DIR}/head_type_a_hair_quiff.glb`, 'loading');
    const { clock, waits } = fakeClock((n) => {
      if (n === 2) store.state.set(MOHAWK, 'resident');
      if (n === 3) store.state.set(BEARDS, 'resident');
    });
    await expect(settleWocEntryLook(male, clock)).resolves.toBe(true);
    expect(waits).toEqual([50, 50, 50]);
  });

  it('reads a female body on its own head type', async () => {
    const female = player({
      ...DEFAULT_APPEARANCE,
      gender: 'female',
      headHair: 'bob',
      headBeard: 'none',
    });
    store.state.set(CORE_B, 'resident');
    store.state.set(BOB, 'loading');
    // the other type's files are no part of her look
    store.state.set(MOHAWK, 'failed');
    const { clock, waits } = fakeClock((n) => {
      if (n === 1) store.state.set(BOB, 'resident');
    });
    await expect(settleWocEntryLook(female, clock)).resolves.toBe(true);
    expect(waits).toEqual([50]);
    expect(store.asks).toEqual([['female', female.modularAppearance]]);
  });

  it('stops waiting the moment a file of the look has failed', async () => {
    store.state.set(CORE_A, 'resident');
    store.state.set(MOHAWK, 'loading');
    store.state.set(BEARDS, 'loading');
    const { clock, waits } = fakeClock((n) => {
      if (n === 1) store.state.set(MOHAWK, 'failed');
    });
    // the beard is still on the wire: a dead request must not hold the entry for it
    await expect(settleWocEntryLook(male, clock)).resolves.toBe(false);
    expect(waits).toEqual([50]);
  });

  it('gives up at its bound when the files never settle', async () => {
    store.state.set(CORE_A, 'resident');
    store.state.set(MOHAWK, 'loading');
    store.state.set(BEARDS, 'loading');
    const { clock, waits } = fakeClock();
    const before = clock.now();
    await expect(settleWocEntryLook(male, clock)).resolves.toBe(false);
    // four seconds, as a literal: the bound is a decision, not whatever the constant says
    expect(WOC_ENTRY_LOOK_WAIT_MS).toBe(4000);
    expect(clock.now() - before).toBe(4000);
    expect(waits).toHaveLength(80);
  });

  it('asks for the local player own race body, and waits for it to land', async () => {
    // (bald and clean shaven: the head is the core alone, the orc's own face, and it is in)
    const orc = player({ ...DEFAULT_APPEARANCE, race: 'orc', headHair: 'bald', headBeard: 'none' });
    store.state.set(CORE_OA, 'resident');
    store.bodies.set('orc:male', false);
    const { clock, waits } = fakeClock((n) => {
      if (n === 2) store.bodies.set('orc:male', true);
    });
    await expect(settleWocEntryLook(orc, clock)).resolves.toBe(true);
    expect(waits).toEqual([50, 50]);
    // asked once, as a demand, for the race and the fit this player is
    expect(store.bodyAsks).toEqual(['orc:male']);
    // a human on a female body asks for hers
    store.bodyAsks.length = 0;
    store.state.clear();
    store.state.set(CORE_B, 'resident');
    const her = player({ ...DEFAULT_APPEARANCE, gender: 'female', headHair: 'bald' });
    await expect(settleWocEntryLook(her, clock)).resolves.toBe(true);
    expect(store.bodyAsks).toEqual(['human:female']);
  });

  it('gives up at its bound when the race body never lands, and says the look is not in', async () => {
    const goblin = player({
      ...DEFAULT_APPEARANCE,
      race: 'goblin',
      headHair: 'bald',
      headBeard: 'none',
    });
    store.state.set(CORE_GA, 'resident');
    store.bodies.set('goblin:male', false);
    const { clock, waits } = fakeClock();
    const before = clock.now();
    await expect(settleWocEntryLook(goblin, clock)).resolves.toBe(false);
    expect(clock.now() - before).toBe(4000);
    expect(waits).toHaveLength(80);
  });

  it("stops waiting the moment its race body's fetch fails, and says the look is not in", async () => {
    // guards: a failed race file is never made resident, so entry sat out the whole bound
    // behind a file that was not coming (the shared body draws for it either way)
    const goblin = player({
      ...DEFAULT_APPEARANCE,
      race: 'goblin',
      headHair: 'bald',
      headBeard: 'none',
    });
    store.state.set(CORE_GA, 'resident');
    store.bodies.set('goblin:male', false);
    const { clock, waits } = fakeClock((n) => {
      if (n === 2) store.bodyStates.set('goblin:male', 'failed');
    });
    await expect(settleWocEntryLook(goblin, clock)).resolves.toBe(false);
    expect(waits).toEqual([50, 50]);
    // ...and a file found unfit for its rig is as settled: nothing to wait for at all
    store.bodyStates.set('goblin:male', 'unusable');
    const again = fakeClock();
    await expect(settleWocEntryLook(goblin, again.clock)).resolves.toBe(false);
    expect(again.waits).toEqual([]);
  });

  it('keeps waiting on a race body that has landed until it is ready to build on', async () => {
    const orc = player({ ...DEFAULT_APPEARANCE, race: 'orc', headHair: 'bald', headBeard: 'none' });
    store.state.set(CORE_OA, 'resident');
    // landed, its once-per-file prepare still to run
    store.bodies.set('orc:male', false);
    store.bodyStates.set('orc:male', 'resident');
    const { clock, waits } = fakeClock((n) => {
      if (n === 3) store.bodies.set('orc:male', true);
    });
    await expect(settleWocEntryLook(orc, clock)).resolves.toBe(true);
    expect(waits).toEqual([50, 50, 50]);
  });

  it('has nothing to wait for on a body with no WOC head', async () => {
    const { clock, waits } = fakeClock();
    await expect(settleWocEntryLook(player(null, { skinCatalog: 'mech' }), clock)).resolves.toBe(
      true,
    );
    await expect(settleWocEntryLook(null, clock)).resolves.toBe(true);
    await expect(
      settleWocEntryLook({ kind: 'mob', templateId: 'forest_wolf' } as Entity, clock),
    ).resolves.toBe(true);
    expect(waits).toEqual([]);
    expect(store.asks).toEqual([]);
    expect(store.bodyAsks).toEqual([]);
  });
});

describe('settleWocEntryRaceBodies', () => {
  // The default race's bodies set out when Play was pressed and are usually in hand by now,
  // with no work queue behind the store when they landed. The head start queues their
  // prepares; this is the bounded moment those units get, so the world's first bodies are
  // built on their race's own body, not on the shared one standing in.
  it('answers at once when no prepare is waiting', async () => {
    const { clock, waits } = fakeClock();
    await expect(settleWocEntryRaceBodies(clock)).resolves.toBe(true);
    expect(waits).toEqual([]);
  });

  it('waits for the queued prepares to run, in short looks', async () => {
    store.preparing = 2;
    const { clock, waits } = fakeClock((n) => {
      if (n === 2) store.preparing = 1;
      if (n === 4) store.preparing = 0;
    });
    await expect(settleWocEntryRaceBodies(clock)).resolves.toBe(true);
    expect(waits).toEqual([16, 16, 16, 16]);
  });

  it('gives up at its bound when the queue is not draining, and says so', async () => {
    store.preparing = 1;
    const { clock, waits } = fakeClock();
    const started = clock.now();
    await expect(settleWocEntryRaceBodies(clock)).resolves.toBe(false);
    expect(WOC_ENTRY_BODY_PREPARE_WAIT_MS).toBe(1500);
    // never past the bound by more than one look, and far short of the look's own wait
    expect(clock.now() - started).toBeGreaterThanOrEqual(WOC_ENTRY_BODY_PREPARE_WAIT_MS);
    expect(clock.now() - started).toBeLessThan(WOC_ENTRY_BODY_PREPARE_WAIT_MS + 16);
    expect(waits.every((ms) => ms === 16)).toBe(true);
    expect(WOC_ENTRY_BODY_PREPARE_WAIT_MS).toBeLessThan(WOC_ENTRY_LOOK_WAIT_MS);
  });
});

describe('prepareWocEntryVisuals', () => {
  it('prepares both body fits of every class, each once', async () => {
    const { clock } = fakeClock();
    await expect(prepareWocEntryVisuals(clock)).resolves.toBe(ALL_CLASSES.length * 2);
    const prepared = vi.mocked(prepareVisual).mock.calls.map(([key]) => key);
    expect(prepared).toEqual(wocVisualKeys());
    for (const cls of ALL_CLASSES) {
      expect(prepared).toContain(`player_${cls}`);
      expect(prepared).toContain(`player_${cls}_female`);
    }
    // it only asks whether a body is resident: it never fetches one
    for (const call of vi.mocked(visualAssetsResident).mock.calls) expect(call[1]).toBe(false);
  });

  it('leaves a key whose files are not resident to its own first build', async () => {
    vi.mocked(visualAssetsResident).mockImplementation((key: string) => !key.endsWith('_female'));
    const { clock } = fakeClock();
    await expect(prepareWocEntryVisuals(clock)).resolves.toBe(ALL_CLASSES.length);
    const prepared = vi.mocked(prepareVisual).mock.calls.map(([key]) => key);
    expect(prepared.some((key) => key.endsWith('_female'))).toBe(false);
    expect(prepared).toHaveLength(ALL_CLASSES.length);
  });

  it('yields between slices: no slice starts a key once its time is spent', async () => {
    // a slow machine: every key is longer than a slice on its own
    const slow = fakeClock();
    vi.mocked(prepareVisual).mockImplementation(() => {
      slow.advance(30);
      return undefined as never;
    });
    await prepareWocEntryVisuals(slow.clock);
    // a yield before every key but the first
    expect(slow.waits).toEqual(Array(ALL_CLASSES.length * 2 - 1).fill(0));

    // a fast one: several keys share a slice, and it still yields
    const fast = fakeClock();
    vi.mocked(prepareVisual).mockReset();
    vi.mocked(prepareVisual).mockImplementation(() => {
      fast.advance(3);
      return undefined as never;
    });
    await prepareWocEntryVisuals(fast.clock);
    expect(fast.waits.length).toBeGreaterThan(0);
    expect(fast.waits.length).toBeLessThan(ALL_CLASSES.length * 2 - 1);
  });

  it('logs a key that cannot be prepared once, and still prepares the rest', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.mocked(prepareVisual).mockImplementation((key: string) => {
      if (key === 'player_rogue') throw new Error('character asset not preloaded');
      return undefined as never;
    });
    const { clock } = fakeClock();
    await expect(prepareWocEntryVisuals(clock)).resolves.toBe(ALL_CLASSES.length * 2 - 1);
    expect(vi.mocked(prepareVisual).mock.calls).toHaveLength(ALL_CLASSES.length * 2);
    // a graphics rebuild runs the step again: the same miss is not logged a second time
    await expect(prepareWocEntryVisuals(clock)).resolves.toBe(ALL_CLASSES.length * 2 - 1);
    expect(
      errors.mock.calls.filter((args) => String(args[0]).includes('player_rogue')),
    ).toHaveLength(1);
    errors.mockRestore();
  });
});

describe('prepareWocEntry', () => {
  it('prepares no body until the look has settled', async () => {
    store.state.set(CORE_A, 'resident');
    store.state.set(MOHAWK, 'loading');
    store.state.set(BEARDS, 'resident');
    const preparedWhileWaiting: number[] = [];
    const { clock, waits } = fakeClock((n) => {
      // still on the wire: nothing may have been prepared behind the wait
      preparedWhileWaiting.push(vi.mocked(prepareVisual).mock.calls.length);
      if (n === 3) store.state.set(MOHAWK, 'resident');
    });
    await prepareWocEntry(male, undefined, clock);
    expect(waits.slice(0, 3)).toEqual([50, 50, 50]);
    expect(preparedWhileWaiting.slice(0, 3)).toEqual([0, 0, 0]);
    expect(vi.mocked(prepareVisual).mock.calls.map(([key]) => key)).toEqual(wocVisualKeys());
  });

  it("asks for the default race's bodies before the look is waited on, and never waits on them", async () => {
    store.state.set(CORE_A, 'resident');
    store.state.set(MOHAWK, 'loading');
    store.state.set(BEARDS, 'resident');
    vi.mocked(ensureWocHeadForAppearance).mockImplementationOnce(() => {
      store.order.push('look');
      return false;
    });
    const { clock, waits } = fakeClock((n) => {
      if (n === 1) store.order.push('wait');
      if (n === 2) store.state.set(MOHAWK, 'resident');
    });
    await prepareWocEntry(male, undefined, clock);
    // under the curtain, ahead of the wait, so the files travel while the look settles
    expect(store.order.slice(0, 3)).toEqual(['head start', 'look', 'wait']);
    expect(store.order.filter((step) => step === 'head start')).toHaveLength(1);
    // the wait ended with the player's own look: nothing of the head start was waited for
    expect(waits.slice(0, 2)).toEqual([50, 50]);
    expect(waits.filter((ms) => ms === 50)).toHaveLength(2);
  });

  it('gives the prepares the head start queued their moment, before any key is prepared', async () => {
    // guards: a default body in hand before the renderer existed had no prepare queued; the
    // first NPC built on it paid the prepare in its own build, or stood on the shared body
    store.state.set(CORE_A, 'resident');
    store.state.set(MOHAWK, 'resident');
    store.state.set(BEARDS, 'resident');
    store.preparing = 2;
    const preparedWhileWaiting: number[] = [];
    const { clock, waits } = fakeClock((n) => {
      preparedWhileWaiting.push(vi.mocked(prepareVisual).mock.calls.length);
      if (n === 3) store.preparing = 0;
    });
    await prepareWocEntry(male, undefined, clock);
    expect(store.order[0]).toBe('head start');
    expect(waits.slice(0, 3)).toEqual([16, 16, 16]);
    expect(preparedWhileWaiting.slice(0, 3)).toEqual([0, 0, 0]);
    expect(vi.mocked(prepareVisual).mock.calls.map(([key]) => key)).toEqual(wocVisualKeys());
  });

  it('announces itself before it does anything, and a throwing announcement costs nothing', async () => {
    for (const url of [CORE_A, MOHAWK, BEARDS]) store.state.set(url, 'resident');
    const order: string[] = [];
    vi.mocked(ensureWocHeadForAppearance).mockImplementationOnce(() => {
      order.push('look');
      return true;
    });
    vi.mocked(prepareVisual).mockImplementation(() => {
      order.push('prepare');
      return undefined as never;
    });
    const { clock } = fakeClock();
    await prepareWocEntry(male, () => order.push('announce'), clock);
    expect(order.slice(0, 3)).toEqual(['announce', 'look', 'prepare']);

    // diagnostics must never change whether the step runs
    vi.mocked(prepareVisual).mockClear();
    await expect(
      prepareWocEntry(
        male,
        () => {
          throw new Error('probe storage is full');
        },
        clock,
      ),
    ).resolves.toBeUndefined();
    expect(vi.mocked(prepareVisual).mock.calls).toHaveLength(ALL_CLASSES.length * 2);
  });

  it('never rejects: a failure here is a head start lost, not an entry lost', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { clock } = fakeClock();
    // the look step throws
    vi.mocked(ensureWocHeadForAppearance).mockImplementationOnce(() => {
      throw new Error('head store blew up');
    });
    await expect(prepareWocEntry(male, undefined, clock)).resolves.toBeUndefined();
    // the prepare step throws outside its per-key guard
    for (const url of [CORE_A, MOHAWK, BEARDS]) store.state.set(url, 'resident');
    vi.mocked(visualAssetsResident).mockImplementation(() => {
      throw new Error('manifest blew up');
    });
    await expect(prepareWocEntry(male, undefined, clock)).resolves.toBeUndefined();
    errors.mockRestore();
  });
});

describe('the renderer runs it ahead of the prewarm budget', () => {
  it('awaits it after the first-paint boundary is installed and before the budget clock', () => {
    // comments stripped: a commented-out call must not satisfy the pin
    const renderer = codeWithoutLineComments(
      readFileSync(new URL('../src/render/renderer.ts', import.meta.url), 'utf8'),
    );
    const start = renderer.indexOf('async prewarmInitialScene(');
    const boundaryAt = renderer.indexOf('this.initialGpuWorkStart =', start);
    const gatesAt = renderer.indexOf('this.installSceneryRevealGates();', start);
    const prepareAt = renderer.indexOf('await prepareWocEntry(this.sim.player, announceBodies);');
    // the manifest's clock: a wait or a slice before it costs the prewarm none of its budget
    const clockAt = renderer.indexOf('const started = performance.now();', start);
    const requiredAt = renderer.indexOf("id: 'views.required'", start);
    expect(start).toBeGreaterThan(-1);
    expect(boundaryAt).toBeGreaterThan(start);
    expect(gatesAt).toBeGreaterThan(boundaryAt);
    expect(prepareAt).toBeGreaterThan(gatesAt);
    expect(clockAt).toBeGreaterThan(prepareAt);
    // and before the player's own view is built
    expect(requiredAt).toBeGreaterThan(clockAt);
    // it is the only call, and it announces itself to the entry crash probe like an entry
    expect(renderer.match(/prepareWocEntry\(/g)).toHaveLength(1);
    expect(renderer).toContain(
      "const announceBodies = () => options.onEntryStart?.('entities.player-bodies', 'entities');",
    );
  });
});
