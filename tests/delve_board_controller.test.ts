// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DELVES, ITEMS } from '../src/sim/data';
import type { FocusTrapHandle } from '../src/ui/focus_manager';
import { DelveBoardController } from '../src/ui/hud/delve/delve_board_controller';
import type { IWorld } from '../src/world_api';

const shopItemId = Object.keys(ITEMS)[0];
if (!shopItemId) throw new Error('delve shop item fixture not found');

function makeHarness(validNpc = true) {
  document.body.innerHTML = '';
  const panel = document.createElement('div');
  panel.id = 'delve-board';
  panel.style.display = 'none';
  document.body.appendChild(panel);
  const delve = DELVES.collapsed_reliquary;
  const entities = new Map([
    [
      7,
      validNpc
        ? { id: 7, kind: 'npc', templateId: delve.boardNpcId }
        : { id: 7, kind: 'mob', templateId: 'wolf' },
    ],
  ]);
  const enterDelve = vi.fn();
  const enterDelveWithMode = vi.fn();
  const companionUpgrade = vi.fn();
  const delveBuyShopItem = vi.fn();
  const delveShopOffers = vi.fn(() => [
    {
      itemId: shopItemId,
      marks: 2,
      unlocked: true,
      requiresHeroicClear: false,
      requiresClears: 0,
    },
  ]);
  const world = {
    entities,
    player: { level: delve.minLevel, name: 'BoardTester' },
    partyInfo: null,
    delveMarks: 10,
    companionUpgrades: {},
    descentJournal: { codex: {}, combos: [], saved: null, twist: 'boss_rush' },
    delveShopOffers,
    delveBuyShopItem,
    companionUpgrade,
    enterDelve,
    enterDelveWithMode,
  } as unknown as IWorld;
  const focusFirst = vi.fn();
  const release = vi.fn();
  const trap: FocusTrapHandle = { focusFirst, release, opener: vi.fn(() => null) };
  const openFocusTrap = vi.fn(() => trap);
  const closeOtherWindows = vi.fn();
  const hideTooltip = vi.fn();
  const preloadInterior = vi.fn();
  const confirmations: {
    title: string;
    body: string;
    ok: string;
    cancel: string;
    onOk: () => void;
  }[] = [];
  const confirmDialog = vi.fn(
    (title: string, body: string, ok: string, cancel: string, onOk: () => void) => {
      confirmations.push({ title, body, ok, cancel, onOk });
    },
  );
  const controller = new DelveBoardController({
    element: panel,
    world: () => world,
    openFocusTrap,
    closeOtherWindows,
    hideTooltip,
    attachTooltip: () => {},
    itemIcon: () => '<span class="item-icon"></span>',
    itemTooltip: () => '',
    delveName: () => 'The Test Reliquary',
    preloadInterior,
    confirmDialog,
  });
  return {
    controller,
    panel,
    entities,
    enterDelve,
    enterDelveWithMode,
    companionUpgrade,
    delveBuyShopItem,
    delveShopOffers,
    preloadInterior,
    confirmDialog,
    confirmations,
    focusFirst,
    release,
    openFocusTrap,
    closeOtherWindows,
    hideTooltip,
  };
}

describe('DelveBoardController', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('rejects entities that are not a matching board NPC', () => {
    const test = makeHarness(false);

    test.controller.open(7);

    expect(test.controller.isOpen).toBe(false);
    expect(test.panel.style.display).toBe('none');
    expect(test.openFocusTrap).not.toHaveBeenCalled();
  });

  it('opens one focused board lifetime and renders authoritative requirements', () => {
    const test = makeHarness();

    test.controller.open(7);
    test.controller.open(7);

    expect(test.controller.isOpen).toBe(true);
    expect(test.panel.style.display).toBe('block');
    expect(test.panel.innerHTML).toContain('The Test Reliquary');
    expect(test.closeOtherWindows).toHaveBeenCalledWith('#delve-board');
    expect(test.openFocusTrap).toHaveBeenCalledTimes(1);
    expect(test.focusFirst).toHaveBeenCalledWith('.delve-enter-btn');
  });

  it('renders distinct Delve Mark placements for balance, companion upgrade, and shop price', () => {
    const test = makeHarness();
    test.controller.open(7);

    const imageIdentity = (selector: string) => {
      const matches = test.panel.querySelectorAll<HTMLImageElement>(selector);
      expect(matches, selector).toHaveLength(1);
      const image = matches[0];
      return {
        className: image.className,
        src: image.getAttribute('src'),
        alt: image.getAttribute('alt'),
        draggable: image.getAttribute('draggable'),
      };
    };
    const delveMarkIdentity = {
      className: 'currency-inline currency-delve_mark',
      src: '/ui/currency/delve_mark.webp',
      alt: '',
      draggable: 'false',
    };

    expect(imageIdentity('.delve-board-meta > img')).toEqual(delveMarkIdentity);
    expect(imageIdentity('[data-companion-upgrade] > img')).toEqual(delveMarkIdentity);
    expect(test.panel.querySelector('.delve-shop-price')).toBeNull();

    test.panel.querySelector<HTMLButtonElement>('[data-board-tab="shop"]')?.click();
    expect(imageIdentity('.delve-board-meta > img')).toEqual(delveMarkIdentity);
    expect(imageIdentity('.delve-shop-price > img')).toEqual(delveMarkIdentity);
    expect(test.panel.querySelector('[data-companion-upgrade]')).toBeNull();
  });

  it('sends the selected heroic tier through IWorld and preloads the same interior event', () => {
    const test = makeHarness();
    test.controller.open(7);

    test.panel.querySelector<HTMLButtonElement>('[data-tier-pick="heroic"]')?.click();
    test.panel.querySelector<HTMLButtonElement>('[data-delve-enter]')?.click();

    // The board enters as a Descent unless the player picks Standard.
    expect(test.enterDelveWithMode).toHaveBeenCalledWith(
      'collapsed_reliquary',
      'heroic',
      'descent',
    );
    expect(test.enterDelve).not.toHaveBeenCalled();
    expect(test.preloadInterior).toHaveBeenCalledWith({
      type: 'delveEntered',
      delveId: 'collapsed_reliquary',
      tierId: 'heroic',
    });
    expect(test.controller.isOpen).toBe(false);
    expect(test.release).toHaveBeenCalledWith(true);
  });

  it('offers a Standard delve beside the Descent and enters as the one picked', () => {
    const test = makeHarness();
    test.controller.open(7);

    const descent = test.panel.querySelector<HTMLButtonElement>('[data-mode-pick="descent"]');
    expect(descent?.getAttribute('aria-pressed')).toBe('true');
    expect(test.panel.querySelector('.delve-mode-row')?.getAttribute('role')).toBe('group');

    test.panel.querySelector<HTMLButtonElement>('[data-mode-pick="standard"]')?.click();
    const standard = test.panel.querySelector<HTMLButtonElement>('[data-mode-pick="standard"]');
    expect(standard?.getAttribute('aria-pressed')).toBe('true');
    // The Standard summary names the delve's room count, not the descent's floors.
    const rooms = DELVES.collapsed_reliquary.moduleCount[0];
    expect(test.panel.querySelector('.delve-descent-summary')?.textContent).toContain(
      `${rooms} rooms`,
    );

    test.panel.querySelector<HTMLButtonElement>('[data-delve-enter]')?.click();
    expect(test.enterDelveWithMode).toHaveBeenCalledWith(
      'collapsed_reliquary',
      'normal',
      'standard',
    );

    // The pick is kept for the next visit to the board.
    test.controller.open(7);
    expect(
      test.panel
        .querySelector<HTMLButtonElement>('[data-mode-pick="standard"]')
        ?.getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('routes companion upgrades and shop purchases through IWorld', () => {
    const test = makeHarness();
    test.controller.open(7);

    test.panel.querySelector<HTMLButtonElement>('[data-companion-upgrade]')?.click();
    expect(test.companionUpgrade).toHaveBeenCalledWith('companion_tessa');

    test.panel.querySelector<HTMLButtonElement>('[data-board-tab="shop"]')?.click();
    expect(test.delveShopOffers).toHaveBeenCalledWith('collapsed_reliquary');
    test.panel.querySelector<HTMLButtonElement>(`[data-buy="${shopItemId}"]`)?.click();

    // The buy tap only opens the confirm dialog; the authoritative command
    // fires exactly once, from the dialog's OK.
    expect(test.delveBuyShopItem).not.toHaveBeenCalled();
    expect(test.confirmations).toHaveLength(1);
    test.confirmations[0].onOk();
    expect(test.delveBuyShopItem).toHaveBeenCalledExactlyOnceWith(
      'collapsed_reliquary',
      shopItemId,
    );
  });

  it('confirms a marks purchase with the item name and cost, and cancel sends nothing', () => {
    const test = makeHarness();
    test.controller.open(7);
    test.panel.querySelector<HTMLButtonElement>('[data-board-tab="shop"]')?.click();

    test.panel.querySelector<HTMLButtonElement>(`[data-buy="${shopItemId}"]`)?.click();

    expect(test.confirmations).toHaveLength(1);
    const confirm = test.confirmations[0];
    expect(confirm.title).toBe('Confirm Purchase');
    expect(confirm.body).toContain(ITEMS[shopItemId].name);
    expect(confirm.body).toContain('2');
    expect(confirm.body).toContain('Delve Marks');
    expect(confirm.ok).toBe('Buy');
    expect(confirm.cancel).toBe('Cancel');
    // Dismissing the dialog (cancel/Escape never runs onOk) sends no command.
    expect(test.delveBuyShopItem).not.toHaveBeenCalled();
  });

  it('marks the panel a labeled dialog (accessible name, #2808)', () => {
    const test = makeHarness();

    test.controller.open(7);

    expect(test.panel.getAttribute('role')).toBe('dialog');
    expect(test.panel.getAttribute('aria-modal')).toBe('false');
    expect(test.panel.getAttribute('tabindex')).toBe('-1');
    expect(test.panel.getAttribute('aria-label')).toBe('Delve Board');
    expect(test.panel.hasAttribute('aria-labelledby')).toBe(false);
  });

  it('keeps the same dialog name across a tab-switch rebuild', () => {
    const test = makeHarness();
    test.controller.open(7);

    test.panel.querySelector<HTMLButtonElement>('[data-board-tab="shop"]')?.click();

    expect(test.panel.getAttribute('role')).toBe('dialog');
    expect(test.panel.getAttribute('aria-label')).toBe('Delve Board');
  });

  it('closes and restores focus if the authoritative NPC disappears', () => {
    const test = makeHarness();
    test.controller.open(7);
    test.entities.delete(7);

    test.controller.render();

    expect(test.controller.isOpen).toBe(false);
    expect(test.panel.style.display).toBe('none');
    expect(test.hideTooltip).toHaveBeenCalled();
    expect(test.release).toHaveBeenCalledWith(true);
  });
});
