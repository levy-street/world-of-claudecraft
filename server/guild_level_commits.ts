// The guild level a roster page commit raised, remembered for a book that is
// not loaded yet. The roster transport stamps the live book on commit, but a
// lazy load can read `guilds.roster_pages` BEFORE that commit and apply AFTER
// it, which would stamp the pre-purchase level over a book the transport never
// saw. So the transport notes every committed level here, and the loader takes
// the higher of the row's level and the noted one.
//
// Keyed by the sim's guildBanks map (one per Sim, so parallel test servers and
// worlds never share entries). The note outlives the load on purpose: a second
// lazy load (after an evict) can race the same way. It only ever raises a
// level; an operator lowering `roster_pages` takes effect at the next restart.

const committed = new WeakMap<object, Map<number, number>>();

export function rememberCommittedGuildLevel(books: object, guildId: number, level: number): void {
  let levels = committed.get(books);
  if (!levels) {
    levels = new Map();
    committed.set(books, levels);
  }
  levels.set(guildId, Math.max(level, levels.get(guildId) ?? 0));
}

/** The level to stamp on a freshly loaded book: the row's, raised to any level
 *  a roster commit in this process has already reached. */
export function loadedGuildLevel(books: object, guildId: number, rowLevel: number): number {
  return Math.max(rowLevel, committed.get(books)?.get(guildId) ?? 0);
}
