// The pure model behind the guild bank's Materials view (guild_vault_view.ts).
import { describe, expect, it } from 'vitest';
import { ITEMS } from '../src/sim/data';
import { GUILD_VAULT_RUNG_PRICES, guildVaultCapacity } from '../src/sim/guild_vault_store';
import { fineMaterialFor } from '../src/sim/professions/material_grades';
import type { InvSlot } from '../src/sim/types';
import { buildGuildVaultView, guildVaultRowIdentity } from '../src/ui/guild_vault_view';
import type { GuildBankInfo, GuildVaultInfo } from '../src/world_api';

const HERB = 'goldleaf_herb';
const guild = (over: Partial<GuildBankInfo> = {}) =>
  ({ treasury: 1e7, purchasedSlots: 24, canEdit: true, ...over }) as GuildBankInfo;
const vault = (rungs: number, rows: InvSlot[] = []): GuildVaultInfo => ({
  rungs,
  capacityPerMaterial: guildVaultCapacity(rungs),
  nextRungPrice: GUILD_VAULT_RUNG_PRICES[rungs] ?? null,
  rows,
});
const build = (g: GuildBankInfo | null, v: GuildVaultInfo | null | undefined) =>
  buildGuildVaultView(g, v, (id) => ITEMS[id]);
const stocked = (g: GuildBankInfo, v: GuildVaultInfo) => {
  const model = build(g, v);
  if (model.kind !== 'vault') throw new Error(model.kind);
  return model;
};

describe('buildGuildVaultView', () => {
  it('is hidden without a bank, without a vault, and before the bank is opened', () => {
    expect(build(null, vault(0)).kind).toBe('hidden');
    expect(build(guild(), undefined).kind).toBe('hidden');
    expect(build(guild({ purchasedSlots: 0 }), vault(0)).kind).toBe('hidden');
  });

  it('offers every rung at the wire price with the limit it leads to', () => {
    for (let rungs = 0; rungs < GUILD_VAULT_RUNG_PRICES.length; rungs++) {
      const model = build(guild(), vault(rungs));
      if (model.kind === 'hidden') throw new Error('hidden');
      expect(model.offer).toEqual({
        rungs,
        price: GUILD_VAULT_RUNG_PRICES[rungs],
        cap: (rungs + 1) * 100,
        affordable: true,
      });
    }
    expect(stocked(guild(), vault(GUILD_VAULT_RUNG_PRICES.length))).toMatchObject({
      maxed: true,
      offer: null,
    });
  });

  it('compares the price with the treasury, inclusive', () => {
    const price = GUILD_VAULT_RUNG_PRICES[0];
    const at = (treasury: number) => build(guild({ treasury }), vault(0));
    expect(at(price)).toMatchObject({ offer: { affordable: true } });
    expect(at(price - 1)).toMatchObject({ offer: { affordable: false } });
  });

  it('keeps stock reachable even if the vault reads locked', () => {
    const model = stocked(guild(), vault(0, [{ itemId: HERB, count: 5 }]));
    expect(model.rows[0]).toMatchObject({ canWithdraw: true, count: 5 });
  });

  it('counts a material over all its rows and shows a row count only when it differs', () => {
    const signed: InvSlot = { itemId: HERB, count: 40, instance: { signer: 'Ana' } };
    const { rows } = stocked(guild(), vault(1, [{ itemId: HERB, count: 60 }, signed]));
    expect(rows.map((r) => [r.count, r.storedTotal, r.atCap, r.showCount])).toEqual([
      [60, 100, true, true],
      [40, 100, true, true],
    ]);
    expect(stocked(guild(), vault(1, [signed])).rows[0].showCount).toBe(false);
  });

  it('puts a fine grade right under its base grade and keeps the wire index', () => {
    const fine = fineMaterialFor(HERB);
    if (!fine) throw new Error('no fine grade');
    const { rows } = stocked(
      guild(),
      vault(1, [
        { itemId: fine, count: 1 },
        { itemId: 'rough_hide', count: 1 },
        { itemId: HERB, count: 1 },
      ]),
    );
    expect(rows.map((r) => [r.itemId, r.rowIndex])).toEqual([
      [HERB, 2],
      [fine, 0],
      ['rough_hide', 1],
    ]);
  });

  it('offers a chosen quantity only where one can be taken', () => {
    const max = (row: InvSlot, g = guild()) => stocked(g, vault(1, [row])).rows[0].partialMax;
    expect(max({ itemId: HERB, count: 5 })).toBe(5);
    expect(max({ itemId: HERB, count: 1 })).toBeNull();
    expect(max({ itemId: HERB, count: 5, instance: { boundTo: 3 } })).toBeNull();
    expect(max({ itemId: HERB, count: 5 }, guild({ rights: ['bankDepositMaterials'] }))).toBeNull();
  });

  it('gives a row one identity whatever its count or gatherers', () => {
    const a = guildVaultRowIdentity({ itemId: HERB, instance: { signer: 'Ana' } });
    expect(guildVaultRowIdentity({ itemId: HERB, instance: { signer: 'Ana' } })).toBe(a);
    expect(guildVaultRowIdentity({ itemId: HERB, instance: { signer: 'Bru' } })).not.toBe(a);
    expect(guildVaultRowIdentity({ itemId: HERB })).not.toBe(a);
  });
});
