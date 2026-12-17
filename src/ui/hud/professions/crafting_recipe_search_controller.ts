// The crafting window's recipe search box: the thin DOM half over the pure
// crafting_recipe_search_core.ts ranking.
//
// The window shows one craft tab at a time, so finding one pattern meant
// guessing its tab and scrolling. The box sits under the title bar and
// searches EVERY known recipe at once; matches drop down as an APG
// combobox list (Up/Down move the active option, Enter or a click picks,
// Escape clears), and a pick switches to the recipe's tab, scrolls its
// card into view, flashes it, and puts focus on its Create button so the
// player can craft straight away.
//
// It owns no state: the query lives in the HUD-held `recipeSearch` record
// so the window's frequent full repaints (bag changes, cast edges) keep
// what the player typed, and the caret rides captureRecipeSearchCaret /
// restoreRecipeSearchCaret around the rebuild. Every DOM touch goes through
// the root's own ownerDocument, so the module reaches no browser global.
import { itemDisplayName } from '../../entity_i18n';
import { esc } from '../../esc';
import { FOCUS_KEY_ATTR } from '../../focus_restore';
import { formatNumber, t } from '../../i18n';
import type { PainterHostPresentation } from '../../painter_host';
import { craftNameText } from './craft_name_view';
import {
  nextRecipeSearchActive,
  type RecipeSearchEntry,
  searchCraftingRecipes,
} from './crafting_recipe_search_core';
import type { CraftingRecipeRow } from './crafting_view';

/** The HUD-held search record (a stable object, so one dep line wires it). */
export interface CraftingRecipeSearchState {
  query: string;
}

export interface CraftingRecipeSearchDeps extends Pick<PainterHostPresentation, 'itemIcon'> {
  recipeSearch?: CraftingRecipeSearchState;
  onSelectCraft(professionId: string): void;
  announce(text: string): void;
}

const SEARCH_FOCUS_KEY = 'recipe-search';
const LIST_ID = 'crafting-search-list';
const FOUND_CLASS = 'crafting-recipe-item--found';

/** The caret offset of the focused search box, or null when it is not
 *  focused. Read BEFORE the window wipes its subtree. */
export function captureRecipeSearchCaret(el: HTMLElement): number | null {
  const input = el.querySelector<HTMLInputElement>('.crafting-search-input');
  if (!input || el.ownerDocument.activeElement !== input) return null;
  return input.selectionStart ?? input.value.length;
}

/** Put the caret back where it was once the rebuilt box has focus again
 *  (a fresh input focused by script lands its caret at the start). */
export function restoreRecipeSearchCaret(el: HTMLElement, caret: number | null): void {
  if (caret === null) return;
  const input = el.querySelector<HTMLInputElement>('.crafting-search-input');
  if (!input || el.ownerDocument.activeElement !== input) return;
  const at = Math.min(caret, input.value.length);
  input.setSelectionRange(at, at);
}

/** Scroll a recipe's card into view, flash it, and focus its first enabled
 *  control (Create, else the stepper or Pin when Create is disabled). */
export function revealCraftingRecipe(el: HTMLElement, recipeId: string): void {
  let card: HTMLElement | null = null;
  for (const node of el.querySelectorAll<HTMLElement>('.crafting-recipe-item')) {
    if (node.dataset.recipeId === recipeId) {
      card = node;
      break;
    }
  }
  if (!card) return;
  card.classList.remove(FOUND_CLASS);
  card.classList.add(FOUND_CLASS);
  card.addEventListener('animationend', () => card?.classList.remove(FOUND_CLASS), {
    once: true,
  });
  // Focus WITHOUT scrolling first: the first enabled control can sit low in
  // a tall card (Perfecting, when Create is disabled), and a plain focus()
  // scrolls the pane past the recipe name on a short phone screen.
  const target = [...card.querySelectorAll<HTMLButtonElement>('button')].find((b) => !b.disabled);
  target?.focus({ preventScroll: true });
  // Then align the card's top: 'start', not 'center', because a card can be
  // taller than the pane and centering it would hide the name searched for.
  card.scrollIntoView({ block: 'start' });
  // scrollIntoView (and focus) scroll EVERY scrollable ancestor, and the
  // window shell is overflow:hidden, which script can still scroll. On a
  // short touch viewport that shoved the whole window up under its own tab
  // strip. Only the recipe pane scrolls by design, so put the shell back.
  el.scrollTo(0, 0);
}

/** Append the search box (and its results list) to the window root. */
export function mountCraftingRecipeSearch(
  el: HTMLElement,
  recipes: readonly CraftingRecipeRow[],
  selectedCraft: string | null,
  deps: CraftingRecipeSearchDeps,
): void {
  const state = deps.recipeSearch;
  if (!state || recipes.length === 0) return;
  const doc = el.ownerDocument;
  const byId = new Map<string, CraftingRecipeRow>();
  const entries: RecipeSearchEntry[] = [];
  for (const row of recipes) {
    byId.set(row.recipeId, row);
    entries.push({
      recipeId: row.recipeId,
      professionId: row.professionId,
      name: row.result ? itemDisplayName(row.result) : row.resultItemId,
    });
  }

  const wrap = doc.createElement('div');
  wrap.className = 'crafting-search';
  const input = doc.createElement('input');
  input.type = 'search';
  input.className = 'crafting-search-input ui-input';
  input.setAttribute(FOCUS_KEY_ATTR, SEARCH_FOCUS_KEY);
  input.value = state.query;
  input.placeholder = t('hudChrome.crafting.searchPlaceholder');
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-label', t('hudChrome.crafting.searchAria'));
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', LIST_ID);
  const list = doc.createElement('ul');
  list.id = LIST_ID;
  list.className = 'crafting-search-list';
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', t('hudChrome.crafting.searchResultsAria'));
  const note = doc.createElement('div');
  note.className = 'crafting-search-note ui-muted';
  // One absolutely placed dropdown holds the list AND its note, so neither
  // ever pushes the window's content down while the player types.
  const pop = doc.createElement('div');
  pop.className = 'crafting-search-pop ui-card';
  pop.append(list, note);
  wrap.append(input, pop);
  el.appendChild(wrap);

  let hits: RecipeSearchEntry[] = [];
  let total = 0;
  let active = -1;

  const paintActive = (): void => {
    const options = list.querySelectorAll<HTMLElement>('[role="option"]');
    options.forEach((opt, i) => {
      opt.setAttribute('aria-selected', i === active ? 'true' : 'false');
      opt.classList.toggle('is-active', i === active);
    });
    if (active >= 0 && options[active]) {
      input.setAttribute('aria-activedescendant', options[active].id);
      options[active].scrollIntoView({ block: 'nearest' });
    } else {
      input.removeAttribute('aria-activedescendant');
    }
  };

  const paintList = (): void => {
    const result = searchCraftingRecipes(entries, state.query);
    hits = result.hits;
    total = result.total;
    active = -1;
    const open = state.query.trim() !== '';
    list.innerHTML = hits
      .map((hit, i) => {
        const row = byId.get(hit.recipeId);
        const icon = row?.result ? deps.itemIcon(row.result) : '';
        return `<li role="option" id="${LIST_ID}-${i}" class="crafting-search-option" aria-selected="false" data-recipe-id="${esc(hit.recipeId)}"><span class="crafting-search-icon">${icon}</span><span class="crafting-search-name">${esc(hit.name)}</span><span class="crafting-search-craft ui-chip">${esc(craftNameText(hit.professionId))}</span></li>`;
      })
      .join('');
    list.hidden = !open || hits.length === 0;
    input.setAttribute('aria-expanded', list.hidden ? 'false' : 'true');
    if (!open) {
      note.hidden = true;
      note.textContent = '';
    } else if (result.total === 0) {
      note.hidden = false;
      note.textContent = t('hudChrome.crafting.searchNoMatch');
    } else if (result.total > hits.length) {
      note.hidden = false;
      note.textContent = t('hudChrome.crafting.searchMore', {
        shown: formatNumber(hits.length, { maximumFractionDigits: 0 }),
        total: formatNumber(result.total, { maximumFractionDigits: 0 }),
      });
    } else {
      note.hidden = true;
      note.textContent = '';
    }
    pop.hidden = list.hidden && note.hidden;
    list.querySelectorAll<HTMLElement>('[role="option"]').forEach((opt, i) => {
      // mousedown keeps focus in the box until the pick moves it on purpose.
      opt.addEventListener('mousedown', (e) => e.preventDefault());
      opt.addEventListener('click', () => pick(i));
    });
  };

  const pick = (index: number): void => {
    const hit = hits[index];
    if (!hit) return;
    state.query = '';
    if (hit.professionId !== selectedCraft) {
      // The HUD repaints the whole window synchronously (a fresh, empty box
      // included), so the reveal below finds the new tab's rows.
      deps.onSelectCraft(hit.professionId);
    } else {
      input.value = '';
      paintList();
    }
    revealCraftingRecipe(el, hit.recipeId);
  };

  input.addEventListener('input', () => {
    state.query = input.value;
    paintList();
    if (state.query.trim() !== '') {
      deps.announce(
        t('hudChrome.crafting.searchResultCount', {
          count: formatNumber(total, { maximumFractionDigits: 0 }),
        }),
      );
    }
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      if (hits.length > 0) {
        // Stop here: the pick moves focus out of the text box, so the game's
        // window-level key handler (which skips keys typed into an input by
        // reading activeElement) would otherwise see Enter and open chat.
        e.preventDefault();
        e.stopPropagation();
        pick(active >= 0 ? active : 0);
      }
      return;
    }
    if (e.key === 'Escape') {
      // Escape with text clears the search; on an empty box it falls through
      // to the HUD's one closeAll dispatcher like any other window.
      if (state.query !== '') {
        e.preventDefault();
        e.stopPropagation();
        state.query = '';
        input.value = '';
        paintList();
      }
      return;
    }
    const next = nextRecipeSearchActive(e.key, active, hits.length);
    if (next === null || list.hidden) return;
    e.preventDefault();
    active = next;
    paintActive();
  });

  paintList();
}
