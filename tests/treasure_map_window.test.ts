// @vitest-environment jsdom
// The parchment (treasure_map_window.ts) and the status lines it shares with
// the map tooltip (treasure_map_status_view.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TREASURE_SITES } from '../src/sim/content/treasure_maps';
import { ITEMS } from '../src/sim/data';
import type { TreasureMapStatus } from '../src/sim/treasure_map_focus';
import { TreasureMapWindow, treasureMapWaitLine, treasureWaitText } from '../src/ui/hud/treasure';
import { treasureMapTooltipLine } from '../src/ui/treasure_map_tooltip_view';
import type { IWorld } from '../src/world_api';

const MIN = 60_000;
const IDLE: TreasureMapStatus = { switchMs: 0, restMs: 0, openHoardMs: 0, setAside: {} };

function fakeWorld(status: Partial<TreasureMapStatus> = {}, map: IWorld['treasureMap'] = null) {
  const state = { map, status: { ...IDLE, ...status } };
  return {
    state,
    world: {
      get treasureMap() {
        return state.map;
      },
      treasureMapStatus: () => state.status,
      inventory: [],
    } as unknown as IWorld,
  };
}

describe('treasure map status lines', () => {
  const followed = { rarity: 'common', siteId: TREASURE_SITES[0].id } as const;

  it('rounds minutes up, never to zero, and shows hours from an hour on', () => {
    expect(treasureWaitText(1)).toBe('1 minute');
    expect(treasureWaitText(6 * MIN + 1)).toBe('7 minutes');
    expect(treasureWaitText(59 * MIN + 1)).toBe('1 hour');
    expect(treasureWaitText(61 * MIN)).toBe('2 hours');
  });

  it('names the wait that applies, and no switch wait while nothing is followed', () => {
    const line = (status: Partial<TreasureMapStatus>, map: IWorld['treasureMap'] = followed) =>
      treasureMapWaitLine(fakeWorld(status, map).world);
    expect(line({})).toBe('');
    expect(line({ switchMs: 7 * MIN })).toContain('another treasure map in 7 minutes');
    expect(line({ switchMs: 7 * MIN }, null)).toBe('');
    expect(line({ switchMs: 7 * MIN, restMs: 12 * MIN })).toContain('rest for 12 minutes');
    expect(line({ openHoardMs: 90 * MIN })).toContain('closes within 2 hours');
  });

  it('tells the followed map from the one set aside in the tooltip', () => {
    const { world } = fakeWorld(
      { switchMs: 3 * MIN, setAside: { rare: TREASURE_SITES[1].id } },
      followed,
    );
    const tip = (rarity: string) => treasureMapTooltipLine(ITEMS[`treasure_map_${rarity}`], world);
    expect(tip('common')).toContain('You are following this map.');
    expect(tip('rare')).toContain('You set this map aside.');
    expect(tip('epic')).not.toContain('this map');
    expect(tip('epic')).toContain('in 3 minutes');
  });
});

describe('the parchment window', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });
  const el = () => document.getElementById('treasure-map-window')!;

  it('opens on the map the event names before the snapshot brings it', () => {
    const { state, world } = fakeWorld({}, { rarity: 'common', siteId: TREASURE_SITES[0].id });
    const win = new TreasureMapWindow({ world: () => world });
    const read = { rarity: 'rare', siteId: TREASURE_SITES[1].id } as const;
    win.open(read);
    expect(el().dataset.rarity).toBe('rare');
    win.refresh();
    expect(el().dataset.rarity).toBe('rare');
    state.map = read;
    vi.advanceTimersByTime(1000);
    expect(el().dataset.rarity).toBe('rare');
    // Once the world has caught up it leads again: the dug map closes it.
    state.map = null;
    vi.advanceTimersByTime(1000);
    expect(win.isOpen).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('counts the wait down while open and leaves the panel alone in between', () => {
    const { state, world } = fakeWorld(
      { switchMs: 2 * MIN },
      { rarity: 'common', siteId: TREASURE_SITES[0].id },
    );
    const win = new TreasureMapWindow({ world: () => world });
    win.open();
    const wait = () => el().querySelector('.tmap-wait');
    const first = wait();
    expect(first?.textContent).toContain('2 minutes');
    const close = el().querySelector<HTMLButtonElement>('[data-close]')!;
    close.focus();
    vi.advanceTimersByTime(3000);
    expect(wait()).toBe(first);
    state.status = { ...state.status, switchMs: MIN };
    vi.advanceTimersByTime(1000);
    expect(wait()?.textContent).toContain('1 minute.');
    // The same nodes: a focused Close button is not torn out mid-countdown.
    expect(wait()).toBe(first);
    expect(document.activeElement).toBe(close);
    state.status = { ...state.status, switchMs: 0 };
    vi.advanceTimersByTime(1000);
    expect(wait()?.textContent).toBe('');
  });

  it('stops polling once something else hides it', () => {
    const { world } = fakeWorld({}, { rarity: 'common', siteId: TREASURE_SITES[0].id });
    new TreasureMapWindow({ world: () => world }).open();
    el().style.display = 'none';
    vi.advanceTimersByTime(1000);
    expect(vi.getTimerCount()).toBe(0);
    expect(el().style.display).toBe('none');
  });
});
