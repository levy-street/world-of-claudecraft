// @vitest-environment jsdom
// The Materials view of the guild bank pane, driven through the REAL BankWindow
// (guild_vault_window.ts composed by guild_bank_window.ts): what each rank sees,
// which commands a click sends, and that a purchase or withdrawal re-checks the
// live vault first.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bagPools, stackSizeOf } from '../src/sim/bags';
import { ITEMS } from '../src/sim/data';
import type { GuildBankRight } from '../src/sim/guild_bank_rights';
import { GUILD_VAULT_RUNG_PRICES, guildVaultCapacity } from '../src/sim/guild_vault_store';
import type { InvSlot } from '../src/sim/types';
import { bagItemAction, bagTooltipHintKey } from '../src/ui/bags_view';
import { BankWindow, type BankWindowDeps } from '../src/ui/bank_window';
import { t } from '../src/ui/i18n';
import type { GuildBankInfo, GuildVaultInfo, IWorld } from '../src/world_api';

const HERB = 'goldleaf_herb';
const HIDE = 'rough_hide';
const ALL: GuildBankRight[] = [
  'bankDepositGold',
  'bankWithdrawGold',
  'bankDepositItems',
  'bankWithdrawItems',
  'bankDepositMaterials',
  'bankWithdrawMaterials',
];
const without = (...drop: GuildBankRight[]) => ALL.filter((right) => !drop.includes(right));

const bank = (over: Partial<GuildBankInfo> = {}): GuildBankInfo => ({
  treasury: 5_000_000,
  slots: [],
  capacity: 24,
  purchasedSlots: 24,
  level: 2,
  nextLevelSlots: 85,
  generalCapacity: 24,
  materialsCapacity: 0,
  generalUsed: 0,
  materialsUsed: 0,
  socketsUnlocked: 0,
  socketBags: [null, null, null, null],
  nextSocketLevel: 3,
  canEdit: true,
  rights: ALL,
  ...over,
});

const vault = (rungs: number, rows: InvSlot[] = []): GuildVaultInfo => ({
  rungs,
  capacityPerMaterial: guildVaultCapacity(rungs),
  nextRungPrice: GUILD_VAULT_RUNG_PRICES[rungs] ?? null,
  rows,
});

function open(guild: GuildBankInfo, info: GuildVaultInfo | null | undefined, view = 'vault') {
  document.body.innerHTML = '<div id="prompt-stack"></div>';
  const root = document.createElement('div');
  root.id = 'bank-window';
  document.body.appendChild(root);
  const world = {
    bankInfo: {
      slots: [],
      capacity: 24,
      purchasedSlots: 0,
      bonusSlots: 0,
      nextExpansionCost: 500,
      bonusSources: [],
      socketsUnlocked: 0,
      socketBags: [null, null, null, null],
      nextSocketCost: 1_000_000,
      generalCapacity: 24,
      materialsCapacity: 0,
      generalUsed: 0,
      materialsUsed: 0,
    },
    vaultInfo: null,
    guildBankInfo: guild as GuildBankInfo | null,
    guildVaultInfo: info,
    inventory: [] as InvSlot[],
    bags: [null, null, null, null] as (string | null)[],
    copper: 0,
    player: { dead: false },
    guildVaultWithdraw: vi.fn(),
    guildVaultBuyRung: vi.fn(),
    guildBankWithdraw: vi.fn(),
    guildBankLog: () => ({
      state: 'loading',
      kind: 'all',
      entries: [],
      more: false,
      olderPending: false,
    }),
  };
  const tooltips = new Map<HTMLElement, () => string>();
  const deps: BankWindowDeps = {
    itemIcon: () => '<span class="item-icon"></span>',
    moneyHtml: (copper: number) => `<span class="money-inline">${copper}</span>`,
    itemTooltip: () => '',
    attachTooltip: (el: HTMLElement, html: () => string) => void tooltips.set(el, html),
    root: () => root,
    world: () => world as unknown as IWorld,
    closeOthers: () => {},
    hideTooltip: () => {},
    consumePeek: () => false,
    captureFocus: () => null,
    restoreFocus: () => {},
    onClosed: () => {},
    onInventoryChanged: () => {},
  };
  const window_ = new BankWindow(deps);
  window_.open();
  root.querySelector<HTMLElement>('.bank-tab[data-tab="guild"]')?.click();
  root.querySelector<HTMLElement>(`.gbank-view-tab[data-tab="${view}"]`)?.click();
  const one = (selector: string) => root.querySelector<HTMLElement>(selector);
  const rows = () => [...root.querySelectorAll<HTMLElement>('.vault-row')];
  return { window: window_, root, world, tooltips, one, rows };
}

/** Press the accepting button of the open purchase prompt. */
function accept(): void {
  const buttons = [...document.querySelectorAll<HTMLElement>('.gbank-buy-prompt button')];
  const yes = buttons.find((b) => b.textContent === t('hudChrome.bank.buyConfirmAccept'));
  if (!yes) throw new Error('no accept button');
  yes.click();
}

beforeEach(() => localStorage.clear());

describe('the Materials tab', () => {
  it('appears only when the server sends a vault', () => {
    expect(open(bank(), undefined).one('.gbank-view-tab[data-tab="vault"]')).toBeNull();
    expect(open(bank(), vault(0)).one('.gbank-view-tab[data-tab="vault"]')?.textContent).toBe(
      'Materials',
    );
  });

  it('shows the treasury balance that pays for upgrades, without the gold buttons', () => {
    const h = open(bank(), vault(1));
    expect(h.one('.gbank-treasury-amount .money-inline')?.textContent).toBe(
      String(bank().treasury),
    );
    expect(h.one('.gbank-gold-btn')).toBeNull();
    h.one('.gbank-view-tab[data-tab="contents"]')?.click();
    expect(h.root.querySelectorAll('.gbank-gold-btn')).toHaveLength(2);
  });

  it('returns to Contents when the vault stops being sent', () => {
    const h = open(bank(), vault(1));
    h.world.guildVaultInfo = null;
    h.window.refreshIfChanged();
    expect(h.one('.bank-grid')).not.toBeNull();
    expect(h.window.guildVaultViewActive).toBe(false);
  });

  it('says the bank is closed instead of offering a vault nobody can buy yet', () => {
    // Below guild level 2 the bank takes no deposits, so the vault cannot be
    // bought; the pane says why in words.
    const h = open(bank({ level: 1, capacity: 0 }), vault(0));
    expect(h.one('.gbank-pane')?.textContent).toContain(t('hudChrome.bank.guildClosedNote'));
    expect(h.one('.vault-upgrade-btn')).toBeNull();
  });

  it('a closed bank that still holds a vault shows it, withdraw-only, with no upgrade offer', () => {
    // A level-1 guild never loses its stored materials: the rows stay
    // reachable, only the purchase is withheld.
    const h = open(bank({ level: 1, capacity: 0 }), vault(1, [{ itemId: HIDE, count: 5 }]));
    expect(h.one('.gbank-pane')?.textContent).not.toContain(t('hudChrome.bank.guildClosedNote'));
    expect(h.one('.vault-upgrade-btn')).toBeNull();
  });
});

describe('unlocking and upgrading', () => {
  it('names the treasury and the price, and sends exactly one command', () => {
    const h = open(bank(), vault(0));
    expect(h.one('.vault-locked-intro')?.textContent).toContain('100');
    expect(h.one('.vault-upgrade-btn .money-inline')?.textContent).toBe('200000');
    h.one('.vault-upgrade-btn')?.click();
    expect(document.querySelector('.gbank-buy-prompt')?.textContent).toContain('guild treasury');
    expect(h.world.guildVaultBuyRung).not.toHaveBeenCalled();
    accept();
    expect(h.world.guildVaultBuyRung).toHaveBeenCalledTimes(1);
    // Held until the mirror shows the new rung, so a second click cannot buy the next.
    expect(h.one('.vault-upgrade-btn')?.hasAttribute('disabled')).toBe(true);
    h.world.guildVaultInfo = vault(1);
    h.window.refreshIfChanged();
    expect(h.one('.vault-upgrade-btn')?.hasAttribute('disabled')).toBe(false);
    expect(h.one('.vault-upgrade-btn')?.textContent).toContain('200');
  });

  it('releases the button when the sim refuses', () => {
    const h = open(bank(), vault(0));
    h.one('.vault-upgrade-btn')?.click();
    accept();
    h.window.observeStorageText('Your guild cannot afford that vault upgrade.');
    expect(h.one('.vault-upgrade-btn')?.hasAttribute('disabled')).toBe(false);
  });

  it('buys nothing when another member bought that rung while the prompt was open', () => {
    const h = open(bank(), vault(0));
    h.one('.vault-upgrade-btn')?.click();
    h.world.guildVaultInfo = vault(1);
    accept();
    expect(h.world.guildVaultBuyRung).not.toHaveBeenCalled();
    expect(h.one('.vault-status')?.textContent).toBe(t('hudChrome.bank.priceChanged'));
  });

  it('marks a short treasury in words, hides the offer from a rank without withdraw-gold', () => {
    expect(open(bank({ treasury: 1 }), vault(0)).one('.vault-upgrade-btn')?.textContent).toContain(
      t('hudChrome.bank.guildTreasuryShort'),
    );
    const h = open(bank({ rights: without('bankWithdrawGold') }), vault(0));
    expect(h.one('.vault-upgrade-btn')).toBeNull();
    expect(h.one('.vault-locked-intro')).not.toBeNull();
  });

  it('says fully expanded at the last rung', () => {
    const h = open(bank(), vault(GUILD_VAULT_RUNG_PRICES.length));
    expect(h.one('.vault-upgrade-btn')).toBeNull();
    expect(h.one('.bank-buy-maxed')?.textContent).toBe(t('hudChrome.bank.buySlotsMaxed'));
  });
});

describe('the rows', () => {
  it('always says crafting does not use this stock', () => {
    for (const rungs of [0, 1]) {
      expect(open(bank(), vault(rungs)).one('.gbank-vault-note')?.textContent).toBe(
        t('hudChrome.bank.guildVaultCraftNote'),
      );
    }
  });

  it('withdraws the clicked row by its live index, after somebody else emptied an earlier one', () => {
    const h = open(
      bank(),
      vault(1, [
        { itemId: HIDE, count: 4 },
        { itemId: HERB, count: 7 },
      ]),
    );
    const herb = h.rows().find((row) => row.dataset.itemId === HERB);
    h.world.guildVaultInfo = vault(1, [{ itemId: HERB, count: 7 }]);
    herb?.click();
    expect(h.world.guildVaultWithdraw.mock.calls).toEqual([[0, 7]]);
  });

  it('sends nothing once the clicked material is gone', () => {
    const h = open(bank(), vault(1, [{ itemId: HIDE, count: 4 }]));
    const [hide] = h.rows();
    h.world.guildVaultInfo = vault(1, [{ itemId: HERB, count: 7 }]);
    hide.click();
    expect(h.world.guildVaultWithdraw).not.toHaveBeenCalled();
  });

  it('takes what fits when the bags cannot hold the whole row, and says so', () => {
    const h = open(bank(), vault(10, [{ itemId: HERB, count: 1000 }]));
    const room = bagPools(h.world.bags).general * stackSizeOf(ITEMS[HERB]);
    expect(room).toBeLessThan(1000);
    h.rows()[0].click();
    expect(h.world.guildVaultWithdraw.mock.calls).toEqual([[0, room]]);
    expect(h.one('.vault-status')?.textContent).toContain('1,000');
  });

  it('lets a rank without the right look but not take', () => {
    const h = open(
      bank({ rights: without('bankWithdrawMaterials') }),
      vault(1, [{ itemId: HERB, count: 7 }]),
    );
    const [row] = h.rows();
    expect(row.getAttribute('aria-disabled')).toBe('true');
    expect(h.one('.vault-row-partial')).toBeNull();
    expect(h.tooltips.get(row)?.()).toContain(t('hudChrome.bank.guildNoWithdrawHint'));
    row.click();
    expect(h.world.guildVaultWithdraw).not.toHaveBeenCalled();
  });

  it('shows a stuck row locked, never hidden', () => {
    const stuck: InvSlot = { itemId: HERB, count: 1, instance: { boundTo: 7 } };
    const h = open(bank(), vault(1, [stuck]));
    expect(h.rows()[0].classList.contains('gbank-dormant')).toBe(true);
    expect(h.one('.gbank-dormant-note')).not.toBeNull();
  });

  it('keeps an unknown material visible and withdrawable', () => {
    const h = open(bank(), vault(1, [{ itemId: 'not_a_real_item', count: 3 }]));
    h.rows()[0].click();
    expect(h.world.guildVaultWithdraw).toHaveBeenCalled();
  });

  it('filters by name and keeps the cursor in the search box', () => {
    const h = open(
      bank(),
      vault(1, [
        { itemId: HIDE, count: 4 },
        { itemId: HERB, count: 7 },
      ]),
    );
    const box = h.one('.vault-search') as HTMLInputElement;
    box.focus();
    box.value = ITEMS[HERB].name.toLowerCase();
    box.dispatchEvent(new Event('input'));
    expect(h.rows().map((row) => row.dataset.itemId)).toEqual([HERB]);
    expect(document.activeElement).toBe(h.one('.vault-search'));
  });

  it('keeps focus on a row across a repaint somebody else caused', () => {
    const h = open(
      bank(),
      vault(1, [
        { itemId: HIDE, count: 4 },
        { itemId: HERB, count: 7 },
      ]),
    );
    h.rows()
      .find((row) => row.dataset.itemId === HERB)
      ?.focus();
    h.world.guildVaultInfo = vault(1, [{ itemId: HERB, count: 9 }]);
    h.window.refreshIfChanged();
    expect((document.activeElement as HTMLElement).dataset.itemId).toBe(HERB);
    expect(h.rows()[0].textContent).toContain('9');
  });
});

describe('repaint gate', () => {
  it('does not rebuild for an equal clone, and does for a changed count', () => {
    const h = open(bank(), vault(1, [{ itemId: HERB, count: 7 }]));
    h.window.refreshIfChanged();
    const [before] = h.rows();
    h.world.guildVaultInfo = vault(1, [{ itemId: HERB, count: 7 }]);
    h.window.refreshIfChanged();
    expect(h.rows()[0]).toBe(before);
    h.world.guildVaultInfo = vault(1, [{ itemId: HERB, count: 8 }]);
    h.window.refreshIfChanged();
    expect(h.rows()[0]).not.toBe(before);
  });
});

describe('what a bag click does beside the Materials view', () => {
  it('arms deposits only once the vault is unlocked', () => {
    const locked = open(bank(), vault(0));
    expect(locked.window.guildTabActive).toBe(false);
    const unlocked = open(bank(), vault(1));
    expect(unlocked.window.guildTabActive).toBe(true);
    expect(unlocked.window.guildVaultViewActive).toBe(true);
    const contents = open(bank(), vault(1), 'contents');
    expect(contents.window.guildTabActive).toBe(true);
    expect(contents.window.guildVaultViewActive).toBe(false);
  });

  it('refuses a non-material there, and still takes it on Contents', () => {
    const mode = {
      tradeOpen: false,
      mailAttach: false,
      marketSell: false,
      vendorOpen: false,
      bankOpen: true,
      bankDeposit: false,
      bankSocketable: false,
      guildBankDeposit: true,
      vaultDeposit: false,
      petFeed: false,
    };
    const materials = { ...mode, guildMaterialsOnly: true };
    const sword = { kind: 'weapon' as const, vaultMaterial: false };
    const herb = { kind: 'junk' as const, vaultMaterial: true };
    expect(bagItemAction(sword, materials)).toBe('vaultDepositBlockedNotMaterial');
    expect(bagTooltipHintKey(sword, materials)).toBe('hudChrome.bank.vaultCannotDeposit');
    expect(bagItemAction(herb, materials)).toBe('guildBankDeposit');
    expect(bagItemAction(sword, mode)).toBe('guildBankDeposit');
  });
});
