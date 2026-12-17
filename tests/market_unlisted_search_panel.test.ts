// @vitest-environment happy-dom
//
// The Wanted tab painter's "not on the market" search (src/ui/market_orders_panel.ts
// over market_unlisted_filter_core.ts): the typed query and the picked type survive
// the snapshot repaint (mount), focus stays in the search box across it, the type
// chips narrow the strip, and the empty states read right. Driven with a fake
// world whose marketInfo carries real material ids.
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/game/audio', () => ({ audio: { click: vi.fn(), coin: vi.fn() } }));

import type { ItemDef } from '../src/sim/types';
import { MarketOrdersPanel } from '../src/ui/market_orders_panel';
import type { IWorld, MarketInfo } from '../src/world_api';

const UNLISTED = [
  'copper_ore',
  'goldleaf_herb',
  'arcanite_bar',
  'sunpetal_herb',
  'iron_ore',
  'wyrmfall_core',
];

function makePanel(unlisted: string[] = UNLISTED) {
  const info = {
    orders: [],
    myOrderCount: 0,
    maxOrders: 6,
    cutPct: 5,
    unlistedMaterials: unlisted,
  };
  const world = { marketInfo: info as unknown as MarketInfo } as unknown as IWorld;
  const panel = new MarketOrdersPanel({
    world: () => world,
    showError: () => {},
    confirmDialog: () => {},
    fungibleBagCount: () => 0,
    itemIcon: (item: ItemDef) => `<img alt="" data-icon="${item.id}">`,
    moneyHtml: (c: number) => String(c),
    itemTooltip: () => '',
    attachTooltip: () => {},
  });
  const body = document.createElement('div');
  document.body.appendChild(body);
  panel.mount(body);
  return { panel, body, info };
}

const stripNames = (body: HTMLElement) =>
  [...body.querySelectorAll('.mkt-unlisted-chip')].map((el) => el.textContent ?? '');

const search = (body: HTMLElement) =>
  body.querySelector<HTMLInputElement>('#mkt-unlisted-search') as HTMLInputElement;

function type(body: HTMLElement, text: string): void {
  const input = search(body);
  input.value = text;
  input.dispatchEvent(new Event('input'));
}

const famChip = (body: HTMLElement, family: string) =>
  body.querySelector<HTMLButtonElement>(`#mkt-unlisted-fam-${family}`) as HTMLButtonElement;

afterEach(() => {
  document.body.innerHTML = '';
});

describe('Wanted tab unlisted search', () => {
  it('shows every unlisted material and the total before any search', () => {
    const { body } = makePanel();
    expect(stripNames(body)).toHaveLength(6);
    expect(body.querySelector('.mkt-unlisted-count')?.textContent).toBe('6 materials');
    expect(famChip(body, 'all').getAttribute('aria-pressed')).toBe('true');
  });

  it('typing "herb" leaves only herbs, and the count reads shown of total', () => {
    const { body } = makePanel();
    type(body, 'herb');
    expect(stripNames(body)).toEqual(['Goldleaf Herb', 'Sunpetal Herb']);
    expect(body.querySelector('.mkt-unlisted-count')?.textContent).toBe('2 of 6');
  });

  it('typing "ore" finds the ores but not Glyphsteel Bar or a Core', () => {
    const { body } = makePanel();
    type(body, 'ore');
    expect(stripNames(body)).toEqual(['Copper Ore', 'Iron Ore']);
  });

  it('keeps the query, the strip, and the focus across a snapshot repaint', () => {
    const { panel, body } = makePanel();
    search(body).focus();
    type(body, 'herb');
    panel.mount(body);
    expect(search(body).value).toBe('herb');
    expect(document.activeElement).toBe(search(body));
    expect(stripNames(body)).toEqual(['Goldleaf Herb', 'Sunpetal Herb']);
  });

  it('a type chip narrows the strip, and a second press returns to All', () => {
    const { panel, body } = makePanel();
    famChip(body, 'metal').click();
    expect(stripNames(body)).toEqual(['Glyphsteel Bar']);
    expect(famChip(body, 'metal').getAttribute('aria-pressed')).toBe('true');
    panel.mount(body);
    expect(stripNames(body)).toEqual(['Glyphsteel Bar']);
    famChip(body, 'metal').click();
    expect(stripNames(body)).toHaveLength(6);
    expect(famChip(body, 'all').getAttribute('aria-pressed')).toBe('true');
  });

  it('shows the type chips with their counts, and no chip for an absent type', () => {
    const { body } = makePanel();
    expect(famChip(body, 'ore').textContent).toBe('Ore2');
    expect(famChip(body, 'herb').textContent).toBe('Herbs2');
    expect(famChip(body, 'fish')).toBeNull();
  });

  it('has no Farming chip, and a farm crop shows under All', () => {
    const { body } = makePanel(['copper_ore', 'brook_carrot']);
    expect(famChip(body, 'farm')).toBeNull();
    expect(stripNames(body)).toEqual(['Copper Ore', 'Brook Carrot']);
    expect(famChip(body, 'other')).toBeNull();
  });

  it('says so when nothing matches', () => {
    const { body } = makePanel();
    type(body, 'zzzz');
    expect(stripNames(body)).toEqual([]);
    expect(body.querySelector('.mkt-unlisted-none')?.textContent).toBe(
      'No material without a listing matches your search.',
    );
  });

  it('hides the controls when every material has a listing', () => {
    const { body } = makePanel([]);
    expect(body.querySelector<HTMLElement>('.mkt-unlisted-controls')?.hidden).toBe(true);
    expect(body.querySelector('.mkt-unlisted-none')?.textContent).toBe(
      'Every material has at least one listing right now.',
    );
  });

  it('reset drops the typed state for the next open', () => {
    const { panel, body } = makePanel();
    type(body, 'herb');
    panel.reset();
    panel.mount(body);
    expect(search(body).value).toBe('');
    expect(stripNames(body)).toHaveLength(6);
  });
});
