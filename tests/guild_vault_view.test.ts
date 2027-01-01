// The pure model behind the guild bank's Materials view (guild_vault_view.ts).
import { describe, expect, it } from 'vitest';
import { ITEMS } from '../src/sim/data';
import { guildVaultCapacityForLevel, guildVaultNextLevelCapacity } from '../src/sim/guild_level';
import { fineMaterialFor } from '../src/sim/professions/material_grades';
import type { InvSlot } from '../src/sim/types';
import { buildGuildVaultView, guildVaultRowIdentity } from '../src/ui/guild_vault_view';
import type { GuildBankInfo, GuildVaultInfo } from '../src/world_api';

const HERB = 'goldleaf_herb';
const guild = (over: Partial<GuildBankInfo> = {}) =>
  ({ treasury: 1e7, level: 2, canEdit: true, ...over }) as GuildBankInfo;
// The vault snapshot a server at this guild level sends (guild_vault.ts).
const vault = (level: number, rows: InvSlot[] = []): GuildVaultInfo => ({
  capacityPerMaterial: guildVaultCapacityForLevel(level),
  nextLevelCapacity: guildVaultNextLevelCapacity(level),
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
  it('is hidden without a bank, without a vault, and while a guild below level 2 holds nothing', () => {
    expect(build(null, vault(2)).kind).toBe('hidden');
    expect(build(guild(), undefined).kind).toBe('hidden');
    expect(build(guild({ level: 1 }), vault(1)).kind).toBe('hidden');
  });

  it('reads its size and the next level from the guild level, with nothing to buy', () => {
    expect(stocked(guild(), vault(2))).toMatchObject({
      cap: 100,
      level: { level: 2, open: true, openLevel: 2, nextCap: 200 },
      rows: [],
    });
    expect(stocked(guild({ level: 10 }), vault(10)).level.nextCap).toBe(1000);
    const top = stocked(guild({ level: 11 }), vault(11));
    expect(top).toMatchObject({ cap: 1000, level: { level: 11, nextCap: null } });
    expect(stocked(guild({ level: 12 }), vault(12)).level.nextCap).toBeNull();
    expect(Object.keys(top)).not.toContain('offer');
  });

  it('keeps level-1 stock on screen, withdraw-only, with the closed line', () => {
    const model = stocked(guild({ level: 1 }), vault(1, [{ itemId: HERB, count: 5 }]));
    expect(model.level).toMatchObject({ level: 1, open: false, openLevel: 2 });
    expect(model.cap).toBe(0);
    expect(model.rows[0]).toMatchObject({ canWithdraw: true, count: 5 });
  });

  it('reads an older snapshot without a next-level field as nothing quoted', () => {
    const old = { capacityPerMaterial: 100, rows: [] } as unknown as GuildVaultInfo;
    expect(stocked(guild(), old).level.nextCap).toBeNull();
  });

  it('counts a material over all its rows and shows a row count only when it differs', () => {
    const signed: InvSlot = { itemId: HERB, count: 40, instance: { signer: 'Ana' } };
    const { rows } = stocked(guild(), vault(2, [{ itemId: HERB, count: 60 }, signed]));
    expect(rows.map((r) => [r.count, r.storedTotal, r.atCap, r.showCount])).toEqual([
      [60, 100, true, true],
      [40, 100, true, true],
    ]);
    expect(stocked(guild(), vault(2, [signed])).rows[0].showCount).toBe(false);
  });

  it('puts a fine grade right under its base grade and keeps the wire index', () => {
    const fine = fineMaterialFor(HERB);
    if (!fine) throw new Error('no fine grade');
    const { rows } = stocked(
      guild(),
      vault(2, [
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
    const max = (row: InvSlot, g = guild()) => stocked(g, vault(2, [row])).rows[0].partialMax;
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
