// Crafting recipe search: the pure ranking core behind the crafting window's
// search box (crafting_window.ts paints it, Hud holds the query).
//
// The crafting window splits known recipes into one tab per craft, so a
// player looking for one pattern used to page through tabs and scroll.
// This core answers "which known recipes match what I typed" across EVERY
// craft at once; the painter shows the hits as a combobox list and a pick
// jumps to the recipe's tab and row.
//
// DOM-free and locale-neutral: the caller passes each recipe's already
// LOCALIZED display name, so the search matches what the player reads.
// Matching is forgiving on purpose (the request that minted it typed
// "spellcasters jerking" for "Crucible Spellcaster's Jerkin"): case,
// accents, apostrophes and punctuation are ignored, words may come in any
// order, and a longer word tolerates one typo.

export interface RecipeSearchEntry {
  recipeId: string;
  professionId: string;
  /** The localized result name the row shows. */
  name: string;
}

export interface RecipeSearchResult {
  /** The best matches, best first, at most `limit` long. */
  hits: RecipeSearchEntry[];
  /** How many entries matched in total (hits may be a capped prefix). */
  total: number;
}

/** The most hits the results list shows at once. */
export const RECIPE_SEARCH_LIMIT = 8;

/** A query word this long or longer may match a name word one edit away. */
const FUZZY_MIN_LENGTH = 4;

/** Lowercase, strip accents and apostrophes, fold every other run of
 *  non-letter, non-digit characters to one space. */
export function normalizeRecipeSearchText(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['’ʼ`]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** True when `a` and `b` differ by at most one insert, delete or swap-in. */
function withinOneEdit(a: string, b: string): boolean {
  if (a === b) return true;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < la && j < lb) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    edits++;
    if (edits > 1) return false;
    if (la > lb) i++;
    else if (lb > la) j++;
    else {
      i++;
      j++;
    }
  }
  return edits + (la - i) + (lb - j) <= 1;
}

/** How well one query token matches a name: 4 whole word, 3 word prefix,
 *  2 inside the name, 1 one typo away from a word, 0 no match. */
function tokenScore(token: string, name: string, words: readonly string[]): number {
  let best = 0;
  for (const word of words) {
    if (word === token) return 4;
    if (word.startsWith(token)) best = Math.max(best, 3);
  }
  if (best > 0) return best;
  if (name.includes(token)) return 2;
  if (token.length >= FUZZY_MIN_LENGTH) {
    for (const word of words) {
      if (withinOneEdit(token, word)) return 1;
      // A typo inside a word still being typed ("spelc" for "spellcaster").
      if (word.length > token.length && withinOneEdit(token, word.slice(0, token.length))) {
        return 1;
      }
    }
  }
  return 0;
}

/** Search `entries` for `query`. Every query word must match the name;
 *  results rank by match strength, then a name that starts with the query,
 *  then the shorter name, then name order, then recipe id (a total order,
 *  so the same input always lists the same way). An empty query matches
 *  nothing: the list only opens once the player types. */
export function searchCraftingRecipes(
  entries: readonly RecipeSearchEntry[],
  query: string,
  limit = RECIPE_SEARCH_LIMIT,
): RecipeSearchResult {
  const needle = normalizeRecipeSearchText(query);
  if (!needle) return { hits: [], total: 0 };
  const tokens = needle.split(' ');
  const scored: { entry: RecipeSearchEntry; score: number; prefix: boolean; norm: string }[] = [];
  const seen = new Set<string>();
  for (const entry of entries) {
    if (seen.has(entry.recipeId)) continue;
    const norm = normalizeRecipeSearchText(entry.name);
    const words = norm.split(' ');
    let score = 0;
    let matched = true;
    for (const token of tokens) {
      const s = tokenScore(token, norm, words);
      if (s === 0) {
        matched = false;
        break;
      }
      score += s;
    }
    if (!matched) continue;
    seen.add(entry.recipeId);
    scored.push({ entry, score, prefix: norm.startsWith(needle), norm });
  }
  scored.sort((a, b) => {
    if (a.score !== b.score) return b.score - a.score;
    if (a.prefix !== b.prefix) return a.prefix ? -1 : 1;
    if (a.norm.length !== b.norm.length) return a.norm.length - b.norm.length;
    if (a.norm !== b.norm) return a.norm < b.norm ? -1 : 1;
    return a.entry.recipeId < b.entry.recipeId ? -1 : a.entry.recipeId > b.entry.recipeId ? 1 : 0;
  });
  return {
    hits: scored.slice(0, Math.max(0, limit)).map((s) => s.entry),
    total: scored.length,
  };
}

/** The next active option for an Up/Down arrow key in the results list,
 *  or null for any other key. -1 means "no option active" (focus stays in
 *  the text box); ArrowDown from there lands on the first hit. */
export function nextRecipeSearchActive(key: string, active: number, count: number): number | null {
  if (count <= 0) return null;
  switch (key) {
    case 'ArrowDown':
      return active < 0 ? 0 : (active + 1) % count;
    case 'ArrowUp':
      return active <= 0 ? count - 1 : active - 1;
    default:
      return null;
  }
}
