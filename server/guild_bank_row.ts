// The guild_banks row as both loaders return it (server/db.ts loadGuildBankRow
// and loadGuildBankRows), and the one mapper from a raw pg row. Split out of
// db.ts so a new column is one line here, never a copy in each loader.
//
// Upper bound on a guild_banks row this process will LOAD, enforced in SQL
// (octet_length(data::text): UTF-8 BYTES of the serialized blob, which is what
// the write-side gate in server/guild_bank_state.ts must measure too) so an
// oversized blob never even crosses the wire. A legitimate book is tens of KB
// at most; a row past this bound is tampered or corrupt, and the boot load
// SKIPS it entirely, leaving that guild's ops silently inert and the row
// untouched on disk (items are never destroyed by a load path), rather than
// loading an empty book that the next save would persist over the real row.
export interface GuildBankRow {
  guildId: number;
  // Parsed JSONB (pg hands objects, never strings), or null when the guild has
  // no guild_banks row yet (a pre-feature guild: it gets an empty book) or the
  // row is oversized (skipped; see the flag).
  data: unknown;
  oversized: boolean;
  // Uncompressed serialized size of the stored blob (0 with no row): the boot
  // load warns well below the hard bound, because a legitimate book is small
  // and a corrupt-but-well-shaped row far above that would otherwise load
  // silently and be re-persisted by every save. Optional so test fixtures can
  // omit it; both loaders always set it.
  dataBytes?: number;
  // The guild's bought roster pages (guilds.roster_pages), which set its level
  // and so the bank's size (src/sim/guild_level.ts). The loader stamps the
  // level onto the book (server/guild_bank_state.ts loadGuildBanksIntoSim).
  // Optional so test fixtures can omit it (read as no pages, level 1, the
  // closed bank); both loaders always set it.
  rosterPages?: number;
}

/** Map one raw loader row. `maxBytes` is the load bound the SQL measured
 *  against (GUILD_BANK_ROW_MAX_BYTES). */
export function guildBankRowOf(row: Record<string, unknown>, maxBytes: number): GuildBankRow {
  return {
    guildId: Number(row.guild_id),
    data: row.data ?? null,
    oversized: row.has_row === true && Number(row.data_bytes) > maxBytes,
    dataBytes: Number(row.data_bytes) || 0,
    rosterPages: Number(row.roster_pages) || 0,
  };
}
