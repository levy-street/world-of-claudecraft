// @vitest-environment happy-dom

// The crafting window's recipe search: the pure ranking core
// (crafting_recipe_search_core.ts) and the DOM half the window mounts under
// its title bar (crafting_recipe_search_controller.ts). The search exists
// because the window shows one craft tab at a time, so finding a pattern
// meant guessing its tab and scrolling: the box searches EVERY known recipe,
// and a pick jumps to the recipe's tab, scrolls to its card and focuses its
// Create button.

import { describe, expect, it, vi } from 'vitest';
import { ALL_RECIPES } from '../src/sim/content/recipes';
import { ITEMS } from '../src/sim/data';
import { itemDisplayName } from '../src/ui/entity_i18n';
import {
  nextRecipeSearchActive,
  normalizeRecipeSearchText,
  RECIPE_SEARCH_LIMIT,
  type RecipeSearchEntry,
  searchCraftingRecipes,
} from '../src/ui/hud/professions/crafting_recipe_search_core';
import { buildCraftingView, type CraftingView } from '../src/ui/hud/professions/crafting_view';
import { renderCraftingWindow } from '../src/ui/hud/professions/crafting_window';
import { hasTranslation } from '../src/ui/i18n';

function entry(recipeId: string, name: string, professionId = 'leatherworking'): RecipeSearchEntry {
  return { recipeId, professionId, name };
}

const BOOK: RecipeSearchEntry[] = [
  entry('r_jerkin_lw', 'Tanned Leather Jerkin'),
  entry('r_crucible_jerkin', "Crucible Spellcaster's Jerkin", 'tailoring'),
  entry('r_crucible_robe', "Crucible Spellcaster's Robe", 'tailoring'),
  entry('r_druid', "Eastbrook Druid's Hide"),
  entry('r_stew', 'Hearty Stew', 'cooking'),
];

const ids = (hits: RecipeSearchEntry[]) => hits.map((h) => h.recipeId);

describe('normalizeRecipeSearchText', () => {
  it('folds case, accents, apostrophes and punctuation', () => {
    expect(normalizeRecipeSearchText("  Crucible   Spellcaster's  JERKIN! ")).toBe(
      'crucible spellcasters jerkin',
    );
    expect(normalizeRecipeSearchText('Élan-Forged')).toBe('elan forged');
    expect(normalizeRecipeSearchText('Spellcaster’s')).toBe('spellcasters');
  });
});

describe('searchCraftingRecipes', () => {
  it('finds the request that minted it: words in any order, apostrophe dropped, one typo', () => {
    // The player typed this for "Crucible Spellcaster's Jerkin".
    const result = searchCraftingRecipes(BOOK, 'Crucible spellcasters jerking');
    expect(ids(result.hits)).toEqual(['r_crucible_jerkin']);
    expect(result.total).toBe(1);
    expect(ids(searchCraftingRecipes(BOOK, 'jerkin crucible').hits)).toEqual(['r_crucible_jerkin']);
  });

  it('searches across every craft, not just one tab', () => {
    const hits = searchCraftingRecipes(BOOK, 'jerkin').hits;
    expect(new Set(hits.map((h) => h.professionId))).toEqual(
      new Set(['leatherworking', 'tailoring']),
    );
  });

  it('every query word must match (no partial-word floods)', () => {
    expect(searchCraftingRecipes(BOOK, 'crucible stew').total).toBe(0);
    expect(searchCraftingRecipes(BOOK, 'zzzz').total).toBe(0);
  });

  it('short words are never fuzzy, so a two-letter query does not match everything', () => {
    // "hx" is one edit from nothing useful; only literal substrings count.
    expect(searchCraftingRecipes(BOOK, 'hx').total).toBe(0);
    // "Stew" is a word prefix (ranked first); the rest hold "st" inside a
    // word and tie, so the shorter name leads.
    expect(ids(searchCraftingRecipes(BOOK, 'st').hits)).toEqual([
      'r_stew',
      'r_druid',
      'r_crucible_robe',
      'r_crucible_jerkin',
    ]);
  });

  it('ranks a whole-word match above a word prefix above a substring', () => {
    const book = [
      entry('sub', 'Brawhide Cap'), // "hide" inside a word
      entry('prefix', 'Hidebound Boots'), // word starts with "hide"
      entry('whole', 'Tough Hide'), // the whole word
    ];
    expect(ids(searchCraftingRecipes(book, 'hide').hits)).toEqual(['whole', 'prefix', 'sub']);
  });

  it('breaks score ties by a name starting with the query, then the shorter name', () => {
    const book = [
      entry('long', 'Rough Leather Gloves of the Ox'),
      entry('starts', 'Leather Gloves'),
      entry('short', 'Rough Leather Gloves'),
    ];
    expect(ids(searchCraftingRecipes(book, 'leather gloves').hits)).toEqual([
      'starts',
      'short',
      'long',
    ]);
  });

  it('caps the list but reports the full total', () => {
    const book = Array.from({ length: 20 }, (_, i) => entry(`r${i}`, `Linen Bandage ${i}`));
    const result = searchCraftingRecipes(book, 'bandage');
    expect(result.hits).toHaveLength(RECIPE_SEARCH_LIMIT);
    expect(result.total).toBe(20);
  });

  it('an empty or punctuation-only query matches nothing', () => {
    expect(searchCraftingRecipes(BOOK, '').total).toBe(0);
    expect(searchCraftingRecipes(BOOK, "  ' - ").total).toBe(0);
  });

  it('lists a duplicated recipe id once', () => {
    const book = [entry('dup', 'Hearty Stew'), entry('dup', 'Hearty Stew')];
    expect(searchCraftingRecipes(book, 'stew').total).toBe(1);
  });

  it('matches non-Latin names by substring (no spaces to split on)', () => {
    const book = [entry('zh', '坩埚施法者短上衣'), entry('other', '炖肉')];
    expect(ids(searchCraftingRecipes(book, '施法者').hits)).toEqual(['zh']);
  });

  it('is deterministic for the same input', () => {
    const a = searchCraftingRecipes(BOOK, 'crucible');
    const b = searchCraftingRecipes([...BOOK].reverse(), 'crucible');
    expect(ids(a.hits)).toEqual(ids(b.hits));
  });
});

describe('nextRecipeSearchActive', () => {
  it('Down enters the list at the top and wraps; Up wraps from the top', () => {
    expect(nextRecipeSearchActive('ArrowDown', -1, 3)).toBe(0);
    expect(nextRecipeSearchActive('ArrowDown', 2, 3)).toBe(0);
    expect(nextRecipeSearchActive('ArrowUp', 0, 3)).toBe(2);
    expect(nextRecipeSearchActive('ArrowUp', -1, 3)).toBe(2);
    expect(nextRecipeSearchActive('ArrowUp', 2, 3)).toBe(1);
  });
  it('ignores other keys and an empty list (the text box keeps them)', () => {
    expect(nextRecipeSearchActive('Home', 1, 3)).toBeNull();
    expect(nextRecipeSearchActive('ArrowDown', -1, 0)).toBeNull();
  });
});

describe('the search box in the crafting window', () => {
  // Weaponcrafting and alchemy recipes, so a pick can cross tabs.
  const SWORD = 'recipe_eastbrook_arming_sword';
  const POTION = 'recipe_minor_healing_potion';
  const GAUNTLETS = 'recipe_forgeguard_bulwark_gauntlets';

  function view(): CraftingView {
    return buildCraftingView(
      ALL_RECIPES.filter((r) => [SWORD, POTION, GAUNTLETS].includes(r.id)),
      [],
      ITEMS,
    );
  }

  function nameOf(recipeId: string): string {
    const recipe = ALL_RECIPES.find((r) => r.id === recipeId);
    const def = recipe ? ITEMS[recipe.resultItemId] : undefined;
    if (!def) throw new Error(`no result item for ${recipeId}`);
    return itemDisplayName(def);
  }

  function craftOf(recipeId: string): string {
    const row = view().recipes.find((r) => r.recipeId === recipeId);
    if (!row) throw new Error(recipeId);
    return row.professionId;
  }

  function rig(initialCraft: string | null = null) {
    const el = document.createElement('div');
    document.body.appendChild(el);
    let selected = initialCraft;
    const search = { query: '' };
    const deps = {
      hideTooltip: vi.fn(),
      onCraft: vi.fn(),
      onClose: vi.fn(),
      onOpenOrders: vi.fn(),
      itemIcon: vi.fn(() => ''),
      moneyHtml: vi.fn(() => ''),
      itemTooltip: vi.fn(() => ''),
      attachTooltip: vi.fn(),
      commissionChecked: () => false,
      onToggleCommission: vi.fn(),
      craftQty: () => 1,
      onCraftQty: vi.fn(),
      announce: vi.fn(),
      recipeSearch: search,
      selectedCraft: () => selected,
      recipePinned: () => false,
      onToggleRecipePin: (recipeId: string) => ({
        pinned: new Set([recipeId]),
        full: false,
        changed: true,
      }),
      // The HUD's onSelectCraft repaints the window synchronously.
      onSelectCraft: vi.fn((professionId: string) => {
        selected = professionId;
        renderCraftingWindow(el, view(), deps);
      }),
    };
    renderCraftingWindow(el, view(), deps);
    const input = () => el.querySelector<HTMLInputElement>('.crafting-search-input');
    const type = (text: string) => {
      const box = input();
      if (!box) throw new Error('no search box');
      box.focus();
      box.value = text;
      box.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const key = (k: string) => {
      const ev = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true });
      input()?.dispatchEvent(ev);
      return ev;
    };
    const options = () => [...el.querySelectorAll<HTMLElement>('.crafting-search-option')];
    return { el, deps, search, input, type, key, options, selected: () => selected };
  }

  it('sits ABOVE the identity card and tab strip, as an empty combobox', () => {
    const { el, input } = rig();
    const box = input();
    expect(box).not.toBeNull();
    expect(box?.getAttribute('role')).toBe('combobox');
    expect(box?.getAttribute('aria-expanded')).toBe('false');
    const wrap = el.querySelector('.crafting-search');
    const tabs = el.querySelector('.crafting-tabs');
    expect(
      wrap && tabs && wrap.compareDocumentPosition(tabs) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(el.querySelector<HTMLElement>('.crafting-search-list')?.hidden).toBe(true);
  });

  it('lists matches from a craft whose tab is NOT open', () => {
    const potionCraft = craftOf(POTION);
    const swordCraft = craftOf(SWORD);
    expect(potionCraft).not.toBe(swordCraft);
    const { type, options, input, search } = rig(swordCraft);
    const word = nameOf(POTION).split(' ').pop() ?? '';
    type(word);
    expect(search.query).toBe(word);
    const hit = options().find((o) => o.dataset.recipeId === POTION);
    expect(hit).toBeDefined();
    expect(input()?.getAttribute('aria-expanded')).toBe('true');
  });

  it('a pick in another craft switches the tab, reveals the card, and focuses its first enabled control', () => {
    const { el, deps, type, options, selected, search } = rig(craftOf(SWORD));
    type(nameOf(POTION));
    const hit = options().find((o) => o.dataset.recipeId === POTION);
    // Stand in for the shell scroll a real scrollIntoView leaves behind.
    el.scrollTop = 40;
    expect(el.scrollTop).toBe(40);
    hit?.click();
    expect(deps.onSelectCraft).toHaveBeenCalledWith(craftOf(POTION));
    expect(selected()).toBe(craftOf(POTION));
    expect(search.query).toBe('');
    const card = [...el.querySelectorAll<HTMLElement>('.crafting-recipe-item')].find(
      (c) => c.dataset.recipeId === POTION,
    );
    expect(card?.classList.contains('crafting-recipe-item--found')).toBe(true);
    expect(card?.contains(document.activeElement)).toBe(true);
    // Only the recipe pane scrolls: the reveal always leaves the window shell
    // scrolled (scrollIntoView moves every ancestor, the overflow:hidden
    // shell included, which hid the search box on a phone).
    expect(el.scrollTop).toBe(0);
    // The rebuilt box is empty and closed.
    expect(el.querySelector<HTMLInputElement>('.crafting-search-input')?.value).toBe('');
  });

  it('a pick in the open craft reveals without a tab switch', () => {
    const { el, deps, type, key } = rig(craftOf(SWORD));
    type(nameOf(SWORD));
    // The game's Enter-to-chat listener sits on window; a pick moves focus
    // out of the text box, so the Enter must never reach it.
    const leaked = vi.fn();
    window.addEventListener('keydown', leaked);
    const ev = key('Enter');
    window.removeEventListener('keydown', leaked);
    expect(ev.defaultPrevented).toBe(true);
    expect(leaked).not.toHaveBeenCalled();
    expect(deps.onSelectCraft).not.toHaveBeenCalled();
    const card = [...el.querySelectorAll<HTMLElement>('.crafting-recipe-item')].find(
      (c) => c.dataset.recipeId === SWORD,
    );
    expect(card?.classList.contains('crafting-recipe-item--found')).toBe(true);
    expect(el.querySelector<HTMLElement>('.crafting-search-list')?.hidden).toBe(true);
  });

  it('arrow keys move the active option and Enter picks it', () => {
    const { el, type, key, options, input } = rig(craftOf(POTION));
    // A single letter is a plain substring query: it matches several names.
    type('r');
    expect(options().length).toBeGreaterThanOrEqual(2);
    key('ArrowDown');
    key('ArrowDown');
    const active = options()[1];
    const pickedId = active.dataset.recipeId;
    expect(active.getAttribute('aria-selected')).toBe('true');
    expect(options()[0].getAttribute('aria-selected')).toBe('false');
    expect(input()?.getAttribute('aria-activedescendant')).toBe(active.id);
    key('Enter');
    const found = el.querySelector<HTMLElement>('.crafting-recipe-item--found');
    expect(found?.dataset.recipeId).toBe(pickedId);
  });

  it('Escape with text clears the search and stops there; on an empty box it falls through', () => {
    const { type, key, input, search } = rig();
    type('sword');
    const ev = key('Escape');
    expect(ev.defaultPrevented).toBe(true);
    expect(search.query).toBe('');
    expect(input()?.value).toBe('');
    expect(key('Escape').defaultPrevented).toBe(false);
  });

  it('a full repaint keeps the typed query and the open list', () => {
    const { el, deps, type, input, options } = rig();
    type(nameOf(GAUNTLETS));
    const before = options().length;
    renderCraftingWindow(el, view(), deps);
    expect(input()?.value).toBe(nameOf(GAUNTLETS));
    expect(options().length).toBe(before);
    expect(document.activeElement).toBe(input());
  });

  it('says so when nothing matches', () => {
    const { el, type, options } = rig();
    type('qqqqqq');
    expect(options()).toHaveLength(0);
    const note = el.querySelector<HTMLElement>('.crafting-search-note');
    expect(note?.hidden).toBe(false);
    expect(note?.textContent).not.toBe('');
  });

  it('renders no box when the HUD wires no search record', () => {
    const el = document.createElement('div');
    renderCraftingWindow(el, view(), {
      hideTooltip: vi.fn(),
      onCraft: vi.fn(),
      onClose: vi.fn(),
      onOpenOrders: vi.fn(),
      itemIcon: vi.fn(() => ''),
      moneyHtml: vi.fn(() => ''),
      itemTooltip: vi.fn(() => ''),
      attachTooltip: vi.fn(),
      commissionChecked: () => false,
      onToggleCommission: vi.fn(),
      craftQty: () => 1,
      onCraftQty: vi.fn(),
      announce: vi.fn(),
      selectedCraft: () => null,
      recipePinned: () => false,
      onToggleRecipePin: (recipeId: string) => ({
        pinned: new Set([recipeId]),
        full: false,
        changed: true,
      }),
      onSelectCraft: vi.fn(),
    });
    expect(el.querySelector('.crafting-search')).toBeNull();
  });

  it('every search string is a tracked key', () => {
    for (const k of [
      'hudChrome.crafting.searchPlaceholder',
      'hudChrome.crafting.searchAria',
      'hudChrome.crafting.searchResultsAria',
      'hudChrome.crafting.searchNoMatch',
      'hudChrome.crafting.searchMore',
      'hudChrome.crafting.searchResultCount',
    ]) {
      expect(hasTranslation(k)).toBe(true);
    }
  });
});
