// Character-name length facts shared by every host that needs them.
//
// The authoritative name rule is server/auth.ts `validCharNameShape`
// (`/^[A-Za-z][A-Za-z' -]{1,15}$/`): a letter plus 1 to 15 more characters, so
// no real character name is shorter than MIN_CHARACTER_NAME_LENGTH. The
// character typeahead (server/character_search_db.ts and ClientWorld
// searchCharacters) uses it as its minimum query length: a shorter query can
// never be an exact match, and a one-letter prefix is the widest, costliest
// scan the search can run. tests/character_name.test.ts pins this constant
// against the server regex so the two cannot drift apart.
//
// src/sim-pure: no DOM/Three/render-ui-game-net imports, no rng, no clock
// (enforced by tests/architecture.test.ts).

export const MIN_CHARACTER_NAME_LENGTH = 2;
