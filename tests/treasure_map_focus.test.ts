// Following one treasure map and switching to another
// (src/sim/treasure_map_focus.ts) against a real Sim.
import { describe, expect, it, vi } from 'vitest';
import {
  CARTOGRAPHERS_INK_ITEM_ID,
  TREASURE_MAP_ITEM_IDS,
  TREASURE_SITES,
  TREASURE_SITES_BY_ID,
  type TreasureMapRarity,
} from '../src/sim/content/treasure_maps';
import { ITEMS } from '../src/sim/data';
import { Sim } from '../src/sim/sim';
import {
  sanitizeTreasureMapFocus,
  sanitizeTreasureMapFocusWire,
  treasureMapFocusWire,
  treasureMapStatusAt,
} from '../src/sim/treasure_map_focus';
import type { SimEvent } from '../src/sim/types';
import { terrainHeight } from '../src/sim/world';
import { ensureLocaleLoaded, setLanguage } from '../src/ui/i18n';
import { localizeSimText } from '../src/ui/sim_i18n';

const MIN = 60_000;
const START = 1_000_000_000;

function world(seed = 4242) {
  const sim = new Sim({ seed, playerClass: 'warrior', autoEquip: false, devCommands: true });
  sim.chat('/dev level 20', sim.player.id);
  const clock = { now: START };
  sim.ctx.lockoutNowMs = () => clock.now;
  const meta = sim.players.get(sim.playerId)!;
  const use = (rarity: TreasureMapRarity): SimEvent[] => {
    sim.drainEvents();
    sim.useItem(TREASURE_MAP_ITEM_IDS[rarity]);
    return sim.drainEvents();
  };
  for (const id of Object.values(TREASURE_MAP_ITEM_IDS)) sim.addItem(id, 2);
  return { sim, clock, meta, use };
}

const errors = (evs: SimEvent[]) => evs.flatMap((ev) => (ev.type === 'error' ? [ev.text] : []));
const reads = (evs: SimEvent[]) => evs.filter((ev) => ev.type === 'treasureMapRead');
const standOnX = (sim: Sim) => {
  const site = TREASURE_SITES_BY_ID[sim.treasureMap!.siteId];
  sim.player.pos = { x: site.x, y: terrainHeight(site.x, site.z, sim.cfg.seed), z: site.z };
};

describe('switching treasure maps', () => {
  it('stacks every map rarity to 20', () => {
    for (const id of Object.values(TREASURE_MAP_ITEM_IDS)) expect(ITEMS[id].stackSize, id).toBe(20);
  });

  it('reads the first map without starting the timer, then switches at once', () => {
    const { sim, meta, use } = world();
    expect(reads(use('common'))[0]).not.toHaveProperty('switched');
    expect(meta.treasureMapFocus).toBeUndefined();
    expect(sim.treasureMapStatus().switchMs).toBe(0);
    expect(reads(use('rare'))[0]).toMatchObject({ rarity: 'rare', fresh: true, switched: true });
    expect(sim.treasureMapStatus().switchMs).toBe(10 * MIN);
  });

  it('refuses a second switch until ten minutes have passed, saying how long is left', () => {
    const { sim, clock, use } = world();
    use('common');
    use('rare');
    clock.now += 3 * MIN;
    expect(errors(use('epic'))).toEqual(['You can switch to another treasure map in 7 minutes.']);
    clock.now = START + 10 * MIN - 1;
    expect(errors(use('epic'))).toEqual(['You can switch to another treasure map in 1 minute.']);
    expect(sim.treasureMap?.rarity).toBe('rare');
    // The followed map itself is never held by the timer.
    expect(errors(use('rare'))).toEqual([]);
    clock.now = START + 10 * MIN;
    expect(errors(use('epic'))).toEqual([]);
    expect(sim.treasureMap?.rarity).toBe('epic');
  });

  it('returns to the same X and vault without drawing rng', () => {
    const { sim, clock, meta, use } = world();
    use('common');
    const first = { ...meta.treasureMap! };
    use('rare');
    clock.now += 10 * MIN;
    const draw = vi.spyOn(sim.ctx.rng, 'next');
    use('common');
    expect(draw).not.toHaveBeenCalled();
    expect(meta.treasureMap).toEqual(first);
    expect(Object.keys(sim.treasureMapStatus().setAside)).toEqual(['rare']);
  });

  it('keeps the mark of a map that was discarded, and frees a player whose map is gone', () => {
    const { sim, clock, meta, use } = world();
    use('common');
    const first = { ...meta.treasureMap! };
    sim.removeItem(TREASURE_MAP_ITEM_IDS.common, 2);
    expect(errors(use('rare'))).toEqual([]);
    sim.addItem(TREASURE_MAP_ITEM_IDS.common, 1);
    clock.now += 10 * MIN;
    use('common');
    expect(meta.treasureMap).toEqual(first);
  });

  it('switches on an X instead of digging, and a dig spends only the followed mark', () => {
    const { sim, clock, meta, use } = world();
    use('common');
    const first = { ...meta.treasureMap! };
    standOnX(sim);
    use('rare');
    expect(sim.treasureMap?.rarity).toBe('rare');
    expect(sim.countItem(TREASURE_MAP_ITEM_IDS.rare)).toBe(2);
    standOnX(sim);
    use('rare');
    expect(meta.treasureMap).toBeNull();
    expect(meta.vaultAttempt).not.toBeNull();
    // The open hoard is named before the switch timer that is also running.
    expect(errors(use('common'))[0]).toMatch(/^Your last buried hoard is still open\./);
    meta.vaultAttempt = null;
    // Nothing is followed, so the running timer does not matter.
    clock.now += MIN;
    expect(errors(use('common'))).toEqual([]);
    expect(meta.treasureMap).toEqual(first);
  });

  it('lets redrawn ink replace the mark set aside at the new rarity', () => {
    const { sim, clock, meta, use } = world();
    use('rare');
    use('common');
    const { siteId } = meta.treasureMap!;
    const ready = meta.treasureMapFocus?.switchReadyAtMs;
    sim.addItem(CARTOGRAPHERS_INK_ITEM_ID, 10);
    sim.useItem(CARTOGRAPHERS_INK_ITEM_ID, { inkMap: { rarity: 'common', read: true } });
    expect(meta.treasureMap).toMatchObject({ rarity: 'rare', siteId });
    const redrawn = { ...meta.treasureMap! };
    expect(meta.treasureMapFocus).toEqual({ switchReadyAtMs: ready });
    clock.now += 10 * MIN;
    use('epic');
    clock.now += 10 * MIN;
    use('rare');
    expect(meta.treasureMap).toEqual(redrawn);
  });
});

describe('ink on a map that was set aside', () => {
  it('swaps the copy only: its rarity keeps the mark and the timer keeps running', () => {
    const { sim, clock, meta, use } = world();
    use('common');
    const first = { ...meta.treasureMap! };
    use('epic');
    const followed = { ...meta.treasureMap! };
    const focus = structuredClone(meta.treasureMapFocus);
    sim.addItem(CARTOGRAPHERS_INK_ITEM_ID, 10);
    sim.useItem(CARTOGRAPHERS_INK_ITEM_ID, { inkMap: { rarity: 'common', read: false } });
    expect(sim.countItem(TREASURE_MAP_ITEM_IDS.common)).toBe(1);
    expect(sim.countItem(TREASURE_MAP_ITEM_IDS.rare)).toBe(3);
    expect(meta.treasureMap).toEqual(followed);
    expect(meta.treasureMapFocus).toEqual(focus);
    clock.now += 10 * MIN;
    use('common');
    expect(meta.treasureMap).toEqual(first);
  });
});

describe('saving the switch timer and the set-aside maps', () => {
  it('runs through a relog and keeps every mark', () => {
    const { sim, clock, meta, use } = world();
    use('common');
    const first = { ...meta.treasureMap! };
    use('rare');
    const state = JSON.parse(JSON.stringify(sim.serializeCharacter(sim.playerId)));
    const host = new Sim({ seed: 9, playerClass: 'warrior', noPlayer: true, autoEquip: false });
    clock.now += 4 * MIN;
    host.ctx.lockoutNowMs = () => clock.now;
    const pid = host.addPlayer('warrior', 'Back', { state });
    const back = host.players.get(pid)!;
    expect(back.treasureMapFocus).toEqual(meta.treasureMapFocus);
    host.drainEvents();
    host.useItem(TREASURE_MAP_ITEM_IDS.common, pid);
    expect(errors(host.drainEvents())).toEqual([
      'You can switch to another treasure map in 6 minutes.',
    ]);
    clock.now += 6 * MIN;
    host.useItem(TREASURE_MAP_ITEM_IDS.common, pid);
    expect(back.treasureMap).toEqual(first);
  });

  it('drops a set-aside mark at the followed rarity when a damaged save holds both', () => {
    const { sim, meta, use } = world();
    use('rare');
    const followed = { ...meta.treasureMap! };
    const other = TREASURE_SITES.find((site) => site.id !== followed.siteId)!.id;
    const state = JSON.parse(JSON.stringify(sim.serializeCharacter(sim.playerId)));
    state.worldQuests.treasureMapFocus = {
      setAside: {
        rare: { siteId: followed.siteId, seed: followed.seed },
        epic: { siteId: other, seed: 7 },
      },
    };
    const host = new Sim({ seed: 9, playerClass: 'warrior', noPlayer: true, autoEquip: false });
    const back = host.players.get(host.addPlayer('warrior', 'Back', { state }))!;
    expect(back.treasureMap).toEqual(followed);
    expect(back.treasureMapFocus).toEqual({ setAside: { epic: { siteId: other, seed: 7 } } });
  });

  it('saves nothing new for a character that never switched', () => {
    const { sim, use } = world();
    use('common');
    expect(JSON.stringify(sim.serializeCharacter(sim.playerId))).not.toContain('treasureMapFocus');
  });

  it('keeps the set-aside marks when they are the only thing worth saving', () => {
    const { sim, meta } = world();
    const siteId = TREASURE_SITES[0].id;
    meta.treasureMapFocus = { setAside: { rare: { siteId, seed: 5 } } };
    expect(JSON.stringify(sim.serializeCharacter(sim.playerId))).toContain('"treasureMapFocus"');
  });

  it('drops junk and unknown sites from a damaged save', () => {
    const siteId = TREASURE_SITES[0].id;
    for (const raw of [undefined, null, 3, 'x', [], {}, { switchReadyAtMs: 'soon', setAside: 4 }])
      expect(sanitizeTreasureMapFocus(raw)).toBeUndefined();
    expect(
      sanitizeTreasureMapFocus({
        switchReadyAtMs: Number.NaN,
        setAside: {
          common: { siteId: 'constructor', seed: 1 },
          rare: { siteId, seed: 7 },
          epic: { siteId, seed: '7' },
          mythic: { siteId, seed: 7 },
          legendary: null,
        },
      }),
    ).toEqual({ setAside: { rare: { siteId, seed: 7 } } });
  });

  it('never waits longer than the timer itself, whatever the clock did', () => {
    const { sim, clock, use } = world();
    use('common');
    use('rare');
    clock.now = 5;
    expect(sim.treasureMapStatus().switchMs).toBe(10 * MIN);
    expect(errors(use('epic'))).toEqual(['You can switch to another treasure map in 10 minutes.']);
    clock.now += 10 * MIN - 1;
    expect(errors(use('epic'))).toEqual(['You can switch to another treasure map in 1 minute.']);
    clock.now += 1;
    expect(errors(use('epic'))).toEqual([]);
    expect(sim.treasureMap?.rarity).toBe('epic');
  });
});

describe("the owner's view", () => {
  it('carries deadlines and sites but never a seed', () => {
    const { sim, meta, use } = world();
    use('common');
    expect(treasureMapFocusWire(meta)).toBeNull();
    use('rare');
    const wire = treasureMapFocusWire(meta)!;
    expect(Object.keys(wire).sort()).toEqual(['aside', 'sw']);
    expect(JSON.stringify(wire)).not.toContain('seed');
    const decoded = sanitizeTreasureMapFocusWire(JSON.parse(JSON.stringify(wire)));
    expect(treasureMapStatusAt(decoded, START)).toEqual(sim.treasureMapStatus());
  });

  it('tells an open hoard from a cleared one', () => {
    const { sim, clock, meta, use } = world();
    use('common');
    standOnX(sim);
    use('common');
    expect(sim.treasureMapStatus()).toMatchObject({ openHoardMs: 360 * MIN, restMs: 0 });
    meta.vaultAttempt!.bossKilledAtMs = clock.now;
    meta.vaultAttempt!.expiresAtMs = clock.now + 12 * MIN;
    expect(sim.treasureMapStatus()).toMatchObject({ openHoardMs: 0, restMs: 12 * MIN });
    expect(errors(use('rare'))).toEqual([
      'You need to rest for 12 minutes before going on another treasure hunt.',
    ]);
  });

  it('decodes junk to nothing', () => {
    expect(sanitizeTreasureMapFocusWire('x')).toBeNull();
    expect(
      treasureMapStatusAt(
        sanitizeTreasureMapFocusWire({ sw: 'x', rest: -1, aside: { rare: 'no' } }),
        START,
      ),
    ).toEqual({ switchMs: 0, restMs: 0, openHoardMs: 0, setAside: {} });
  });
});

describe('the refusals on the client', () => {
  it.each([
    ['You can switch to another treasure map in 7 minutes.'],
    ['You can switch to another treasure map in 1 minute.'],
    ['You need to rest for 12 minutes before going on another treasure hunt.'],
    [
      'Your last buried hoard is still open. Clear it, or wait 6 hours for it to close, before following another map.',
    ],
    [
      'Your last buried hoard is still open. Clear it, or wait 1 hour for it to close, before following another map.',
    ],
  ])('recognises and re-renders "%s"', (text) => {
    expect(localizeSimText(text)).toBe(text);
  });

  it('renders them in the player language', async () => {
    await ensureLocaleLoaded('zh_CN');
    setLanguage('zh_CN');
    try {
      expect(localizeSimText('You can switch to another treasure map in 7 minutes.')).toMatch(
        /^7.*藏宝图。$/,
      );
      expect(
        localizeSimText('You need to rest for 12 minutes before going on another treasure hunt.'),
      ).toMatch(/12.*寻宝/);
    } finally {
      setLanguage('en');
    }
  });
});
