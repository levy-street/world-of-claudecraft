// The guild material vault's self-snapshot key (`gvault`). It is its own key, not
// a field of `guildBank`, because a full vault can hold hundreds of rows and
// `guildBank` is rebuilt for every member at a banker on every tick.
//
// The value is identical for every member of the guild, so it is built and
// stringified ONCE per change and shared: `GuildBankState.vault` is
// copy-on-write (src/sim/guild_vault_store.ts), so the array's identity plus the
// book's guild level (which sizes the vault) says whether anything changed. An unchanged vault costs one map read
// and, for a member who already has it, a comparison of the same string object.

import { guildVaultBookFor, guildVaultInfo } from '../src/sim/guild_vault';
import type { SimContext } from '../src/sim/sim_context';
import type { InvSlot } from '../src/sim/types';

const built = new WeakMap<
  readonly InvSlot[],
  { readonly level: number | undefined; readonly json: string }
>();

/** The vault this player may look at, serialized; 'null' behind the same gate
 *  that closes `guildBank`. */
export function guildVaultWireJson(ctx: SimContext, pid: number): string {
  const book = guildVaultBookFor(ctx, pid);
  if (book === null) return 'null';
  const held = built.get(book.vault);
  if (held !== undefined && held.level === book.level) return held.json;
  const json = JSON.stringify(guildVaultInfo(book));
  built.set(book.vault, { level: book.level, json });
  return json;
}
