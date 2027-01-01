// @vitest-environment jsdom
// The guild bank bag-socket row painter (src/ui/guild_bank_socket_row.ts):
// a FILLED socket's click unsockets through the IWorldGuildBank facet (an
// inactive one too: a bag kept past the level's open sockets can come out),
// a LOCKED socket names the guild level that opens it and never acts (nothing
// buys a socket), empty sockets are inert, and a READ-ONLY viewer's row never
// acts.
import { describe, expect, it, vi } from 'vitest';
import { buildGuildBankSocketRow } from '../src/ui/guild_bank_socket_row';
import {
  type GuildBankItemLookup,
  type GuildBankSocketRowModel,
  guildBankSocketCells,
} from '../src/ui/guild_bank_view';
import type { IWorld } from '../src/world_api';

const lookup: GuildBankItemLookup = (id) =>
  id === 'linen_pouch' ? { quality: 'common', kind: 'bag', bagSlots: 6 } : undefined;

function model(
  socketBags: (string | null)[],
  open: number,
  over: Partial<GuildBankSocketRowModel> = {},
): GuildBankSocketRowModel {
  return {
    cells: guildBankSocketCells(socketBags, open, lookup),
    canSocket: true,
    canUnsocket: true,
    ...over,
  };
}

function harness(m: GuildBankSocketRowModel) {
  const world = { guildBankUnsocketBag: vi.fn() };
  const tooltips = new Map<HTMLElement, () => string>();
  const onInventoryChanged = vi.fn();
  const row = buildGuildBankSocketRow(m, {
    itemIcon: () => '<span class="icon"></span>',
    itemTooltip: () => '<div class="tt-title">Bag</div>',
    attachTooltip: (el, html) => {
      tooltips.set(el, html);
    },
    world: () => world as unknown as IWorld,
    hideTooltip: () => undefined,
    consumePeek: () => false,
    onInventoryChanged,
  });
  const cells = [...row.querySelectorAll<HTMLButtonElement>('.bank-socket')];
  const tip = (i: number) => tooltips.get(cells[i])?.() ?? '';
  return { row, cells, world, tooltips, tip, onInventoryChanged };
}

describe('buildGuildBankSocketRow', () => {
  it('renders one cell per socket in order, inside a labelled group', () => {
    const h = harness(model(['linen_pouch', null, null, null], 2));
    expect(h.row.getAttribute('role')).toBe('group');
    expect(h.row.classList.contains('gbank-sockets')).toBe(true);
    expect(h.row.getAttribute('aria-label')).toBeTruthy();
    expect(h.cells).toHaveLength(4);
    expect(h.cells[0].classList.contains('empty')).toBe(false);
    expect(h.cells[0].classList.contains('locked')).toBe(false);
    expect(h.cells[1].classList.contains('empty')).toBe(true);
    expect(h.cells[2].classList.contains('locked')).toBe(true);
    expect(h.cells[3].classList.contains('locked')).toBe(true);
  });

  it('a filled socket click unsockets that socket index and repaints the bags', () => {
    const h = harness(model([null, 'linen_pouch', null, null], 2));
    h.cells[1].click();
    expect(h.world.guildBankUnsocketBag).toHaveBeenCalledExactlyOnceWith(1);
    expect(h.onInventoryChanged).toHaveBeenCalledTimes(1);
  });

  it('a locked socket names the guild level that opens it and never acts', () => {
    const h = harness(model([null, null, null, null], 1));
    for (const [i, level] of [
      [1, 6],
      [2, 9],
      [3, 12],
    ] as const) {
      expect(h.cells[i].getAttribute('aria-disabled')).toBe('true');
      expect(h.cells[i].getAttribute('aria-label')).toBe(`Opens at guild level ${level}`);
      expect(h.tip(i)).toContain(`Opens at guild level ${level}`);
    }
    h.cells[1].click();
    expect(h.world.guildBankUnsocketBag).not.toHaveBeenCalled();
    expect(h.onInventoryChanged).not.toHaveBeenCalled();
  });

  it('a bag in a socket the level has not opened renders inactive, says so, and comes out', () => {
    const h = harness(model(['linen_pouch', 'linen_pouch', null, null], 1));
    expect(h.cells[0].classList.contains('gbank-socket-inactive')).toBe(false);
    expect(h.cells[1].classList.contains('gbank-socket-inactive')).toBe(true);
    expect(h.cells[1].classList.contains('locked')).toBe(false);
    expect(h.tip(1)).toContain('the bag adds no slots');
    expect(h.tip(0)).not.toContain('the bag adds no slots');
    h.cells[1].click();
    expect(h.world.guildBankUnsocketBag).toHaveBeenCalledExactlyOnceWith(1);
  });

  it('an empty socket is inert', () => {
    const h = harness(model([null, null, null, null], 1));
    expect(h.cells[0].getAttribute('aria-disabled')).toBe('true');
    h.cells[0].click();
    expect(h.world.guildBankUnsocketBag).not.toHaveBeenCalled();
  });

  it('a read-only viewer can look but never unsocket', () => {
    const h = harness(
      model(['linen_pouch', null, null, null], 1, { canSocket: false, canUnsocket: false }),
    );
    expect(h.cells[0].getAttribute('aria-disabled')).toBe('true');
    h.cells[0].click();
    expect(h.world.guildBankUnsocketBag).not.toHaveBeenCalled();
    // Every refused cell says why; the filled one still explains the bag.
    expect(h.tip(0)).toContain('Bag');
    expect(h.tip(0)).toContain('Your guild rank cannot withdraw this.');
    const empty = harness(model([null, null, null, null], 1, { canSocket: false }));
    expect(empty.tip(0)).toContain('Your guild rank cannot deposit items.');
  });
});
