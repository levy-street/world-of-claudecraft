// The guild Materials view on a short landscape phone: the window is its one
// vertical scroller, so the guild level line and every row can be reached. A
// nested list there was about one row tall.

import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { BankWindow, type BankWindowDeps } from '../../src/ui/bank_window';
import { cleanup, host, stubDeps } from './_harness';

function openMaterials(): HTMLElement {
  const root = host('bank-window');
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
    guildBankInfo: {
      treasury: 3_450_000,
      slots: [],
      capacity: 70,
      purchasedSlots: 0,
      level: 2,
      nextLevelSlots: 85,
      canEdit: true,
      socketsUnlocked: 0,
      socketBags: [null, null, null, null],
      nextSocketLevel: 3,
      generalCapacity: 70,
      materialsCapacity: 0,
      generalUsed: 0,
      materialsUsed: 0,
    },
    // Guild level 2: 100 of each material, 200 at the next level.
    guildVaultInfo: {
      capacityPerMaterial: 100,
      nextLevelCapacity: 200,
      rows: ['copper_ore', 'goldleaf_herb', 'rough_hide', 'spider_leg'].map((itemId) => ({
        itemId,
        count: 40,
      })),
    },
    inventory: [],
    bags: [null, null, null, null],
    copper: 0,
    player: { dead: false },
  };
  const win = new BankWindow(
    stubDeps({
      root: () => root,
      world: () => world as never,
      itemIcon: () => '<span class="item-icon"></span>',
      moneyHtml: (c: number) => `<span class="money-inline">${c}</span>`,
      itemTooltip: () => '',
      captureFocus: () => null,
      consumePeek: () => false,
    }) as BankWindowDeps,
  );
  win.open();
  root.querySelector<HTMLElement>('.bank-tab[data-tab="guild"]')?.click();
  root.querySelector<HTMLElement>('.gbank-view-tab[data-tab="vault"]')?.click();
  return root;
}

afterEach(() => {
  cleanup();
  document.body.className = '';
  for (const v of ['--app-vw', '--app-vh', '--ui-scale']) {
    document.documentElement.style.removeProperty(v);
  }
});

for (const [width, height] of [
  [844, 390],
  [740, 360],
]) {
  describe(`the guild Materials view at ${width}x${height}`, () => {
    it('scrolls as one region and reaches the level line and every row', async () => {
      document.body.className = 'mobile-touch game-active bank-open';
      await page.viewport(width, height);
      document.documentElement.style.setProperty('--app-vw', `${width}px`);
      document.documentElement.style.setProperty('--app-vh', `${height}px`);
      document.documentElement.style.setProperty('--ui-scale', '1');
      const root = openMaterials();
      expect(root.querySelectorAll('.vault-row')).toHaveLength(4);
      expect(root.scrollHeight).toBeGreaterThan(root.clientHeight);
      const nested = [...root.querySelectorAll('*')].filter(
        (el) =>
          ['auto', 'scroll'].includes(getComputedStyle(el).overflowY) &&
          el.scrollHeight > el.clientHeight,
      );
      expect(nested.map((el) => el.className)).toEqual([]);

      const box = root.getBoundingClientRect();
      const line = root.querySelector('.gvault-level') as HTMLElement;
      const rows = [...root.querySelectorAll('.vault-row')] as HTMLElement[];
      expect(line.textContent).toBe(
        'Guild level 2: up to 100 of each material. Next level: 200 of each.',
      );
      expect(line.getBoundingClientRect().bottom).toBeLessThanOrEqual(
        (rows[0] as HTMLElement).getBoundingClientRect().top,
      );
      root.scrollTop = root.scrollHeight;
      const last = rows.at(-1) as HTMLElement;
      expect(last.getBoundingClientRect().bottom).toBeLessThanOrEqual(box.bottom);
    });
  });
}
