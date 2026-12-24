// The guild bank bag-socket lines the sim emits in English
// (src/sim/guild_bank_sockets.ts) must each reach a sim_i18n key: the five
// placeholder-free refusals through the exact table, and the three notices
// through RULES (the price spliced verbatim, the bag name re-localized).
import { afterEach, describe, expect, it } from 'vitest';
import { ITEMS } from '../src/sim/data';
import { itemDisplayName } from '../src/ui/entity_i18n';
import { ensureLocaleLoaded, setLanguage } from '../src/ui/i18n';
import { DICT, localizeSimText, tSim } from '../src/ui/sim_i18n';

const BAG = ITEMS.linen_pouch;

describe('guild bank socket sim lines re-localize', () => {
  afterEach(() => setLanguage('en'));

  it('every refusal is an exact-table row whose English matches the sim text', () => {
    const rows: Array<[keyof (typeof DICT)['en'], string]> = [
      ['error.guildBankSocketUnopened', 'Open the guild bank before unlocking a bag socket.'],
      ['error.guildBankSocketMax', 'The guild bank has no more bag sockets to unlock.'],
      ['error.guildBankSocketCannotAfford', 'Your guild cannot afford that bag socket.'],
      ['error.guildBankSocketNoneOpen', 'The guild bank has no open bag socket.'],
      ['error.guildBankSocketInUse', 'That guild bank bag socket is already in use.'],
      ['error.guildVaultUnopened', 'Open the guild bank before unlocking its material vault.'],
      ['error.guildVaultMax', 'The guild material vault cannot be upgraded further.'],
      ['error.guildVaultCannotAfford', 'Your guild cannot afford that vault upgrade.'],
      [
        'error.guildBankStorageLimit',
        'The guild bank has reached its storage limit. Withdraw something first.',
      ],
    ];
    for (const [key, english] of rows) {
      expect(DICT.en[key], key).toBe(english);
      expect(localizeSimText(english), key).toBe(english);
    }
  });

  it('the English notices round-trip unchanged', () => {
    setLanguage('en');
    for (const line of [
      'You unlock a guild bank bag socket for 93g 75s from the guild treasury.',
      `You socket ${BAG.name} into the guild bank.`,
      `You take ${BAG.name} out of the guild bank.`,
    ]) {
      expect(localizeSimText(line)).toBe(line);
    }
  });

  it('the notice rules fire: the bag name re-localizes and the price splices verbatim', async () => {
    await ensureLocaleLoaded('ja_JP');
    setLanguage('ja_JP');
    const name = itemDisplayName(BAG);
    expect(localizeSimText(`You socket ${BAG.name} into the guild bank.`)).toBe(
      tSim('log.guildBankBagSocketed', { item: name }),
    );
    expect(localizeSimText(`You take ${BAG.name} out of the guild bank.`)).toBe(
      tSim('log.guildBankBagUnsocketed', { item: name }),
    );
    expect(
      localizeSimText('You unlock a guild bank bag socket for 93g 75s from the guild treasury.'),
    ).toBe(tSim('log.guildBankSocketUnlocked', { money: '93g 75s' }));
    expect(
      localizeSimText('You unlock the guild material vault for 20g from the guild treasury.'),
    ).toBe(tSim('log.guildVaultUnlocked', { money: '20g' }));
    expect(
      localizeSimText('You upgrade the guild material vault for 25g from the guild treasury.'),
    ).toBe(tSim('log.guildVaultUpgraded', { money: '25g' }));
    // The bag name really was localized, so the rules (not a passthrough) ran.
    expect(name).not.toBe(BAG.name);
  });
});
