// @vitest-environment jsdom
// The guild bank bag-socket row painter (src/ui/guild_bank_socket_row.ts):
// a FILLED socket's click unsockets through the IWorldGuildBank facet, the
// FIRST locked socket opens the treasury-paid unlock consent, later locked and
// empty sockets are inert, and a READ-ONLY viewer's row never acts.
import { describe, expect, it, vi } from 'vitest';
import { GUILD_BANK_SOCKET_PRICES } from '../src/sim/guild_bank';
import type { BankSocketPurchaseController } from '../src/ui/bank_socket_purchase_controller';
import { bankSocketCells } from '../src/ui/bank_view';
import { buildGuildBankSocketRow } from '../src/ui/guild_bank_socket_row';
import type { GuildBankItemLookup, GuildBankSocketRowModel } from '../src/ui/guild_bank_view';
import type { IWorld } from '../src/world_api';

const lookup: GuildBankItemLookup = (id) =>
  id === 'linen_pouch' ? { quality: 'common', kind: 'bag', bagSlots: 6 } : undefined;

function model(
  socketBags: (string | null)[],
  socketsUnlocked: number,
  over: Partial<GuildBankSocketRowModel> = {},
): GuildBankSocketRowModel {
  return {
    cells: bankSocketCells(
      socketBags,
      socketsUnlocked,
      GUILD_BANK_SOCKET_PRICES[socketsUnlocked] ?? null,
      lookup,
    ),
    canUnlock: true,
    canSocket: true,
    canUnsocket: true,
    unlockAffordable: true,
    ...over,
  };
}

function harness(m: GuildBankSocketRowModel) {
  const world = { guildBankUnsocketBag: vi.fn() };
  const purchase = { markBusy: vi.fn(), show: vi.fn() };
  const tooltips = new Map<HTMLElement, () => string>();
  const onInventoryChanged = vi.fn();
  const row = buildGuildBankSocketRow(m, {
    itemIcon: () => '<span class="icon"></span>',
    itemTooltip: () => '<div class="tt-title">Bag</div>',
    attachTooltip: (el, html) => {
      tooltips.set(el, html);
    },
    moneyHtml: (c) => `<span class="money">${c}</span>`,
    world: () => world as unknown as IWorld,
    hideTooltip: () => undefined,
    consumePeek: () => false,
    onInventoryChanged,
    purchase: purchase as unknown as BankSocketPurchaseController,
  });
  const cells = [...row.querySelectorAll<HTMLButtonElement>('.bank-socket')];
  return { row, cells, world, purchase, tooltips, onInventoryChanged };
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

  it('the first locked socket opens the unlock consent at the wire price', () => {
    const h = harness(model([null, null, null, null], 1));
    const first = h.cells[1];
    expect(h.purchase.markBusy).toHaveBeenCalledExactlyOnceWith(first);
    expect(first.getAttribute('aria-disabled')).toBeNull();
    first.click();
    expect(h.purchase.show).toHaveBeenCalledExactlyOnceWith({
      socketsUnlocked: 1,
      cost: GUILD_BANK_SOCKET_PRICES[1],
    });
    // A later locked socket is informational only.
    h.cells[2].click();
    expect(h.purchase.show).toHaveBeenCalledTimes(1);
    expect(h.cells[2].getAttribute('aria-disabled')).toBe('true');
  });

  it('flags a short treasury in words on the unlock tooltip', () => {
    const rich = harness(model([null, null, null, null], 0));
    const poor = harness(model([null, null, null, null], 0, { unlockAffordable: false }));
    const richHtml = rich.tooltips.get(rich.cells[0])?.() ?? '';
    const poorHtml = poor.tooltips.get(poor.cells[0])?.() ?? '';
    expect(richHtml).toContain(`${GUILD_BANK_SOCKET_PRICES[0]}`);
    expect(poorHtml.length).toBeGreaterThan(richHtml.length);
  });

  it('an empty socket is inert', () => {
    const h = harness(model([null, null, null, null], 1));
    expect(h.cells[0].getAttribute('aria-disabled')).toBe('true');
    h.cells[0].click();
    expect(h.world.guildBankUnsocketBag).not.toHaveBeenCalled();
    expect(h.purchase.show).not.toHaveBeenCalled();
  });

  it('a read-only viewer can look but never unsocket or unlock', () => {
    const h = harness(
      model(['linen_pouch', null, null, null], 1, {
        canUnlock: false,
        canSocket: false,
        canUnsocket: false,
      }),
    );
    expect(h.cells[0].getAttribute('aria-disabled')).toBe('true');
    h.cells[0].click();
    expect(h.world.guildBankUnsocketBag).not.toHaveBeenCalled();
    h.cells[1].click();
    expect(h.purchase.markBusy).not.toHaveBeenCalled();
    expect(h.purchase.show).not.toHaveBeenCalled();
    expect(h.cells[1].getAttribute('aria-disabled')).toBe('true');
    // Every refused cell says why; the filled one still explains the bag.
    const tip = (i: number) => h.tooltips.get(h.cells[i])?.() ?? '';
    expect(tip(0)).toContain('Bag');
    expect(tip(0)).toContain('Your guild rank cannot withdraw this.');
    expect(tip(1)).toContain('Your guild rank cannot withdraw gold.');
    const empty = harness(model([null, null, null, null], 1, { canSocket: false }));
    expect(empty.tooltips.get(empty.cells[0])?.()).toContain(
      'Your guild rank cannot deposit items.',
    );
  });

  it('each socket action follows its own right', () => {
    const buyOnly = harness(model(['linen_pouch', null, null, null], 1, { canUnsocket: false }));
    buyOnly.cells[0].click();
    expect(buyOnly.world.guildBankUnsocketBag).not.toHaveBeenCalled();
    buyOnly.cells[1].click();
    expect(buyOnly.purchase.show).toHaveBeenCalledTimes(1);
    const takeOnly = harness(model(['linen_pouch', null, null, null], 1, { canUnlock: false }));
    takeOnly.cells[0].click();
    expect(takeOnly.world.guildBankUnsocketBag).toHaveBeenCalledExactlyOnceWith(0);
    takeOnly.cells[1].click();
    expect(takeOnly.purchase.show).not.toHaveBeenCalled();
  });
});
