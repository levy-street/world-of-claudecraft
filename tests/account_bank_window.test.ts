// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { ITEMS } from '../src/sim/data';
import type { InvSlot } from '../src/sim/types';
import { accountBankTransferAllowed } from '../src/ui/account_bank_view';
import { renderAccountBank, resetAccountBankSearch } from '../src/ui/account_bank_window';
import { BankWindow, type BankWindowDeps } from '../src/ui/bank_window';
import type { IWorld } from '../src/world_api';
import type { BankInfo } from '../src/world_api/bank';

function bank(slots: InvSlot[]): BankInfo {
  return {
    slots,
    capacity: 24,
    purchasedSlots: 0,
    bonusSlots: 0,
    nextExpansionCost: 100,
    bonusSources: [],
    socketsUnlocked: 0,
    socketBags: [null, null, null, null],
    nextSocketCost: 100,
    generalCapacity: 24,
    materialsCapacity: 0,
    generalUsed: slots.length,
    materialsUsed: 0,
  };
}

function setup(selected = false) {
  const world = {
    player: { membershipActive: true },
    inventory: [{ itemId: 'copper_ore', count: 3 }],
    accountBankInfo: {
      characters: [{ characterId: 2, name: '<Alice>' }],
      selectedCharacterId: selected ? 2 : null,
      bank: selected ? bank([{ itemId: 'copper_ore', count: 4 }]) : null,
    },
    accountBankTransfer: vi.fn(),
    requestAccountBanks: vi.fn(),
    selectAccountBank: vi.fn(),
    claimMembershipArmour: vi.fn(),
  };
  const root = document.createElement('div');
  const repaint = vi.fn();
  const deps = {
    world: () => world as unknown as IWorld,
    itemIcon: () => '<i></i>',
    itemTooltip: () => '',
    attachTooltip: vi.fn(),
    consumePeek: () => false,
    hideTooltip: vi.fn(),
    onInventoryChanged: vi.fn(),
  };
  return { world, root, repaint, deps };
}

describe('other character banks', () => {
  it('hides stale member bank data and referral claiming after expiry', () => {
    const { world, root, repaint, deps } = setup(true);
    Object.assign(world.player, { membershipActive: false, referralInviterName: 'Aldric' });
    renderAccountBank(root, deps, repaint);
    expect(root.querySelector('[data-focus-key="account-armour"]')).toBeNull();
    expect(root.querySelector('.account-bank-tab')).toBeNull();
    expect(root.querySelector('.bank-grid')).toBeNull();
  });
  it('names each refusal instead of hiding the pane behind the membership line', () => {
    const { world, root, repaint, deps } = setup(true);
    Object.assign(world.accountBankInfo, { bank: null, error: 'online' });
    renderAccountBank(root, deps, repaint);
    expect(root.querySelector('[role="alert"]')?.textContent).toBe(
      '<Alice> is logged in. Log that character out to open their bank here.',
    );
    root.querySelector<HTMLButtonElement>('[data-focus-key="account-retry"]')!.click();
    expect(world.selectAccountBank).toHaveBeenCalledWith(2);
    root.innerHTML = '';
    world.accountBankInfo = null as unknown as typeof world.accountBankInfo;
    renderAccountBank(root, deps, repaint);
    expect(root.textContent).toContain('Loading your characters');
    expect(root.textContent).not.toContain('An active membership');
  });

  it('walks every stage with the line and recovery it needs', () => {
    const { world, root, repaint, deps } = setup();
    const render = () => {
      root.innerHTML = '';
      renderAccountBank(root, deps, repaint);
    };
    const info = world.accountBankInfo as Record<string, unknown>;
    // A null mirror is loading, with its own way out.
    world.accountBankInfo = null as unknown as typeof world.accountBankInfo;
    render();
    root.querySelector<HTMLButtonElement>('[data-focus-key="account-retry"]')!.click();
    expect(world.requestAccountBanks).toHaveBeenCalledWith(true);
    world.accountBankInfo = info as typeof world.accountBankInfo;
    Object.assign(info, { selectedCharacterId: 2, bank: null, error: undefined });
    render();
    expect(root.textContent).toContain("Opening <Alice>'s bank");
    Object.assign(info, { selectedCharacterId: null, error: 'busy' });
    render();
    expect(root.querySelector('[role="alert"]')?.textContent).toBe(
      'The bank is busy. Try again in a moment.',
    );
    world.requestAccountBanks.mockClear();
    root.querySelector<HTMLButtonElement>('[data-focus-key="account-retry"]')!.click();
    expect(world.requestAccountBanks).toHaveBeenCalledWith(true);
    Object.assign(info, { error: 'membership_required' });
    render();
    expect(root.querySelector('[data-focus-key="account-retry"]')).toBeNull();
    Object.assign(info, { error: 'lease_lost' });
    render();
    expect(root.textContent).toContain('This bank is unavailable');
    Object.assign(info, { characters: [], error: undefined });
    render();
    expect(root.textContent).toContain('Create another character');
  });

  it('keeps the grids under a refused move and marks both empty sides', () => {
    const { world, root, repaint, deps } = setup(true);
    Object.assign(world.accountBankInfo, { bank: bank([]), error: 'no_fit' });
    world.inventory.length = 0;
    renderAccountBank(root, deps, repaint);
    expect(root.querySelector('[role="alert"]')?.textContent).toBe(
      'There is no room for that stack.',
    );
    expect(root.querySelector('.account-bank-withdraw')?.textContent).toContain(
      'This bank is empty.',
    );
    expect(root.querySelector('.account-bank-withdraw .bank-item.empty')).toBeNull();
    expect(root.querySelector('.account-bank-deposit')?.textContent).toContain(
      'Your bags are empty.',
    );
  });

  it('titles the selected bank and shows its free room', () => {
    const { root, repaint, deps } = setup(true);
    renderAccountBank(root, deps, repaint);
    const bankSection = root.querySelector('.account-bank-withdraw')!;
    expect(bankSection.querySelector('h3')?.textContent).toBe("<Alice>'s bank");
    expect(bankSection.querySelector('.account-bank-count')?.textContent).toBe('1 / 24 slots');
    expect(bankSection.querySelectorAll('.bank-item.empty').length).toBe(23);
    expect(root.querySelector('.account-bank-deposit h3')?.textContent).toBe('Your bags');
  });

  it('searches the selected bank by name, keeps the query across characters and moves the right stack', () => {
    const { world, root, repaint, deps } = setup(true);
    resetAccountBankSearch();
    world.accountBankInfo.bank = bank([
      { itemId: 'copper_ore', count: 4 },
      { itemId: 'iron_ore', count: 2 },
      { itemId: 'linen_scrap', count: 7 },
    ]);
    renderAccountBank(root, deps, repaint);
    const input = root.querySelector<HTMLInputElement>('.account-bank-withdraw .bag-search');
    expect(input).not.toBeNull();
    // The player's own bags keep their grid unfiltered and grow no second box.
    expect(root.querySelector('.account-bank-deposit .bag-search')).toBeNull();
    input!.value = 'iron';
    input!.dispatchEvent(new Event('input'));
    expect(repaint).toHaveBeenCalledOnce();
    // A whitespace-only edit changes nothing visible: no rebuild.
    input!.value = 'iron ';
    input!.dispatchEvent(new Event('input'));
    expect(repaint).toHaveBeenCalledOnce();

    const paint = () => {
      root.replaceChildren();
      renderAccountBank(root, deps, repaint);
      return root.querySelector('.account-bank-withdraw')!;
    };
    let withdraw = paint();
    expect(withdraw.querySelector<HTMLInputElement>('.bag-search')?.value).toBe('iron ');
    const cells = withdraw.querySelectorAll<HTMLElement>('[data-focus-key^="account-withdraw:"]');
    expect([...cells].map((c) => c.dataset.focusKey)).toEqual(['account-withdraw:1']);
    // A narrowed view shows matches only: no free squares.
    expect(withdraw.querySelectorAll('.bank-item.empty').length).toBe(0);
    expect(root.querySelectorAll('[data-focus-key^="account-deposit:"]').length).toBe(1);
    cells[0].click();
    expect(world.accountBankTransfer).toHaveBeenCalledWith(2, 'withdraw', 1, 2, {
      itemId: 'iron_ore',
      count: 2,
    });

    // Another character's bank opens under the same query.
    Object.assign(world.accountBankInfo, {
      characters: [
        { characterId: 2, name: '<Alice>' },
        { characterId: 3, name: 'Bob' },
      ],
      selectedCharacterId: 3,
      bank: bank([{ itemId: 'copper_ore', count: 1 }]),
    });
    withdraw = paint();
    expect(withdraw.querySelector<HTMLInputElement>('.bag-search')?.value).toBe('iron ');
    expect(withdraw.querySelectorAll('[data-focus-key^="account-withdraw:"]').length).toBe(0);
    expect(withdraw.textContent).toContain('No items match your filters.');

    // The per-visit reset (BankWindow.close) brings the whole bank back.
    resetAccountBankSearch();
    withdraw = paint();
    expect(withdraw.querySelector<HTMLInputElement>('.bag-search')?.value).toBe('');
    expect(withdraw.querySelectorAll('[data-focus-key^="account-withdraw:"]').length).toBe(1);
    expect(withdraw.querySelectorAll('.bank-item.empty').length).toBe(23);
  });

  it('loads contents only after selecting a character and escapes account names', () => {
    const { world, root, repaint, deps } = setup();
    renderAccountBank(root, deps, repaint);
    expect(world.selectAccountBank).not.toHaveBeenCalled();
    expect(root.querySelector('alice')).toBeNull();
    expect(root.querySelector('.account-bank-tab')?.textContent).toBe('<Alice>');
    root.querySelector<HTMLButtonElement>('.account-bank-tab')!.click();
    expect(world.selectAccountBank).toHaveBeenCalledWith(2);
    expect(repaint).toHaveBeenCalledOnce();
  });

  it('sends the displayed full-stack fingerprint with either transfer direction', () => {
    const { world, root, repaint, deps } = setup(true);
    renderAccountBank(root, deps, repaint);
    root.querySelector<HTMLButtonElement>('[data-focus-key="account-withdraw:0"]')!.click();
    root.querySelector<HTMLButtonElement>('[data-focus-key="account-deposit:0"]')!.click();
    expect(world.accountBankTransfer.mock.calls).toEqual([
      [2, 'withdraw', 0, 4, { itemId: 'copper_ore', count: 4 }],
      [2, 'deposit', 0, 3, { itemId: 'copper_ore', count: 3 }],
    ]);
  });

  it('blocks bound copies and offers armour claiming for members without another character', () => {
    const { world, root, repaint, deps } = setup(true);
    world.inventory[0] = { itemId: 'copper_ore', count: 1, instance: { boundTo: 1 } } as InvSlot;
    renderAccountBank(root, deps, repaint);
    expect(
      root.querySelector<HTMLButtonElement>('[data-focus-key="account-deposit:0"]')!.disabled,
    ).toBe(true);
    expect(
      accountBankTransferAllowed(
        { itemId: 'copper_ore', count: 1 },
        { ...ITEMS.copper_ore, soulbound: true },
      ),
    ).toBe(false);
    world.accountBankInfo.characters = [];
    root.innerHTML = '';
    renderAccountBank(root, deps, repaint);
    root.querySelector<HTMLButtonElement>('[data-focus-key="account-armour"]')!.click();
    expect(world.claimMembershipArmour).toHaveBeenCalledOnce();
  });
  it('does not expose the shared bank to an entitled nonmember', () => {
    const { world, root, deps } = setup();
    Object.assign(world, {
      accountBankInfo: null,
      bankInfo: bank([]),
      vaultInfo: null,
      guildBankInfo: null,
      bags: [null, null, null, null],
      copper: 0,
    });
    Object.assign(world.player, { membershipActive: false, referralInviterName: 'Aldric' });
    const win = new BankWindow({
      ...deps,
      root: () => root,
      closeOthers: vi.fn(),
      captureFocus: () => null,
      restoreFocus: vi.fn(),
      onClosed: vi.fn(),
      moneyHtml: () => '',
    } as BankWindowDeps);
    win.open();
    expect(root.querySelector('[data-tab="account"]')).toBeNull();
    expect(root.textContent).not.toContain('Claim friendship armour');
    expect(world.claimMembershipArmour).not.toHaveBeenCalled();
    expect(world.requestAccountBanks).not.toHaveBeenCalled();
    win.close();
  });

  it('requests member banks once per opening and returns to Personal immediately on expiry', () => {
    const { world, root, deps } = setup(true);
    Object.assign(world, {
      bankInfo: bank([]),
      vaultInfo: null,
      guildBankInfo: null,
      bags: [null, null, null, null],
      copper: 0,
    });
    const win = new BankWindow({
      ...deps,
      root: () => root,
      closeOthers: vi.fn(),
      captureFocus: () => null,
      restoreFocus: vi.fn(),
      onClosed: vi.fn(),
      moneyHtml: () => '',
    } as BankWindowDeps);
    win.open();
    expect(world.requestAccountBanks).toHaveBeenCalledOnce();
    root.querySelector<HTMLButtonElement>('[data-tab="account"]')!.click();
    expect(root.querySelector('#account-bank-panel')).not.toBeNull();
    win.refreshIfChanged();
    win.refreshIfChanged();
    expect(world.requestAccountBanks).toHaveBeenCalledOnce();
    // Showing the tab over a roster with nothing selected asks it to open a bank.
    root.querySelector<HTMLButtonElement>('[data-tab="personal"]')!.click();
    Object.assign(world.accountBankInfo, { selectedCharacterId: null, bank: null });
    root.querySelector<HTMLButtonElement>('[data-tab="account"]')!.click();
    expect(world.requestAccountBanks).toHaveBeenLastCalledWith(true);
    world.player.membershipActive = false;
    win.refreshIfChanged();
    expect(root.querySelector('[data-tab="account"]')).toBeNull();
    expect(root.querySelector('#account-bank-panel')).toBeNull();
    expect(win.personalTabActive).toBe(true);
    win.close();
  });

  it('keeps the search caret across the rebuild each keystroke asks for, and forgets the query on close', () => {
    const { world, root, deps } = setup(true);
    resetAccountBankSearch();
    document.body.appendChild(root);
    Object.assign(world, {
      bankInfo: bank([]),
      vaultInfo: null,
      guildBankInfo: null,
      bags: [null, null, null, null],
      copper: 0,
    });
    const win = new BankWindow({
      ...deps,
      root: () => root,
      closeOthers: vi.fn(),
      captureFocus: () => null,
      restoreFocus: vi.fn(),
      onClosed: vi.fn(),
      moneyHtml: () => '',
    } as BankWindowDeps);
    win.open();
    root.querySelector<HTMLButtonElement>('[data-tab="account"]')!.click();
    const input = root.querySelector<HTMLInputElement>('#account-bank-panel .bag-search')!;
    input.focus();
    input.value = 'cop';
    input.setSelectionRange(3, 3);
    input.dispatchEvent(new Event('input'));
    const fresh = root.querySelector<HTMLInputElement>('#account-bank-panel .bag-search')!;
    expect(fresh).not.toBe(input);
    expect(fresh.value).toBe('cop');
    expect(document.activeElement).toBe(fresh);
    expect(fresh.selectionStart).toBe(3);
    win.close();
    win.open();
    root.querySelector<HTMLButtonElement>('[data-tab="account"]')!.click();
    expect(root.querySelector<HTMLInputElement>('#account-bank-panel .bag-search')?.value).toBe('');
    win.close();
    root.remove();
  });
});
