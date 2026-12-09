// Realm-scoped character-name typeahead (GET /api/search): the SQL and its
// parameter builder, kept out of server/db.ts so the ranking rule is one
// readable, tested unit.
//
// The match is a case-insensitive PREFIX match served by the
// `characters_realm_lower_name_prefix` index (realm, lower(name)
// text_pattern_ops). The result is capped, so ORDER decides who survives the
// cap. A character whose name EXACTLY equals the query is always ranked first:
// the Social window's add-friend / ignore / block / guild-invite flow resolves
// the typed name by finding the exact match in these results, so a short name
// ("Bo", "Ann") must never be pushed out by longer names sharing its prefix.
// Plain `ORDER BY name` only kept the exact match first under some collations
// (under a byte-order collation such as "C", "BOAR" sorts before "Bo"), so the
// exact-match key is explicit and collation-independent. The rest keep the
// historical `name` order.

import { MIN_CHARACTER_NAME_LENGTH } from '../src/sim/character_name';

/** Hard ceiling on rows one search may return, whatever the caller asks. */
export const CHARACTER_SEARCH_MAX_LIMIT = 20;

export const CHARACTER_SEARCH_SQL = `SELECT name, class AS cls, level FROM characters
     WHERE realm = $1 AND lower(name) LIKE lower($2) ESCAPE '\\'
     ORDER BY (lower(name) = lower($4)) DESC, name LIMIT $3`;

/**
 * Parameters for {@link CHARACTER_SEARCH_SQL}, or null when the trimmed query
 * is shorter than the shortest legal character name (no exact match is
 * possible, and a one-letter prefix is the widest scan, so it never runs).
 * `$2` is the LIKE prefix pattern with the input's own wildcards escaped so
 * they cannot widen the match; `$4` is the raw trimmed term for the exact-match
 * rank (compared with `=`, so it needs no escaping).
 */
export function characterSearchParams(
  realm: string,
  query: string,
  limit: number,
): [string, string, number, string] | null {
  const term = query.trim();
  if (term.length < MIN_CHARACTER_NAME_LENGTH) return null;
  const escaped = term.replace(/[\\%_]/g, (m) => `\\${m}`);
  const capped = Math.min(CHARACTER_SEARCH_MAX_LIMIT, Math.max(1, limit));
  return [realm, `${escaped}%`, capped, term];
}
