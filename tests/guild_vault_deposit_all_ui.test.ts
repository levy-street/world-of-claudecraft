// The Materials view's deposit-all button state (guild_vault_view.ts) and the
// repaint term that keeps it fresh (guild_bank_signature_core.ts).
import { describe, expect, it } from 'vitest';
import type { GuildBankRight } from '../src/sim/guild_bank_rights';
import type { InvSlot } from '../src/sim/types';
import { type GuildSignatureWorld, guildBankSignature } from '../src/ui/guild_bank_signature_core';
import { guildDepositAllState } from '../src/ui/guild_vault_view';
import type { GuildBankInfo, GuildVaultInfo } from '../src/world_api';

const guild = (rights: GuildBankRight[]) =>
  ({
    treasury: 0,
    level: 2,
    slots: [],
    canEdit: true,
    rights,
  }) as unknown as GuildBankInfo;
const vault = (rungs: number): GuildVaultInfo => ({
  rungs,
  capacityPerMaterial: rungs * 100,
  nextRungPrice: 1,
  rows: [],
});
const herb: InvSlot = { itemId: 'goldleaf_herb', count: 3 };
const pole: InvSlot = { itemId: 'simple_fishing_pole', count: 1 };
const may = guild(['bankDepositMaterials']);

describe('guildDepositAllState', () => {
  it('needs an unlocked vault and the deposit-materials right', () => {
    expect(guildDepositAllState(null, vault(1), [herb])).toBe('hidden');
    expect(guildDepositAllState(may, null, [herb])).toBe('hidden');
    expect(guildDepositAllState(may, vault(0), [herb])).toBe('hidden');
    expect(guildDepositAllState(guild(['bankDepositItems']), vault(1), [herb])).toBe('hidden');
    // A level-1 guild's bank takes no deposits, so the sweep is hidden.
    expect(guildDepositAllState({ ...may, level: 1 }, vault(1), [herb])).toBe('hidden');
  });
  it('is ready only while the bags hold something the sweep would take', () => {
    expect(guildDepositAllState(may, vault(1), [pole])).toBe('disabled');
    expect(guildDepositAllState(may, vault(1), [{ ...herb, instance: { locked: true } }])).toBe(
      'disabled',
    );
    expect(guildDepositAllState(may, vault(1), [pole, herb])).toBe('ready');
  });
});

describe('guildBankSignature', () => {
  const sig = (inventory: InvSlot[], showing = true) =>
    JSON.stringify(
      guildBankSignature(
        {
          guildBankInfo: may,
          guildVaultInfo: vault(1),
          copper: 0,
          inventory,
        } as GuildSignatureWorld,
        showing,
      ),
    );
  it('changes when the button does, and not for any other bag change', () => {
    expect(sig([pole])).not.toBe(sig([pole, herb]));
    expect(sig([herb])).toBe(sig([herb, pole, { ...herb, count: 9 }]));
    expect(sig([pole], false)).toBe(sig([herb], false));
  });
});
