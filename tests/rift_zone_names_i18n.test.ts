import { afterEach, describe, expect, it } from 'vitest';
import { HOARD_ZONE_NAME, RIFT_ZONE_NAME } from '../src/sim/rift/zone_names';
import { ensureLocaleLoaded, setLanguage } from '../src/ui/i18n';
import { localizeServerText, localizeZone } from '../src/ui/server_i18n';

// The server names a rift in English (server/instance_zone_name.ts); the social
// window, the /who tab and the /who chat rows all render it through localizeZone.
describe('localized rift location names', () => {
  afterEach(() => {
    setLanguage('en');
  });

  it('pins the English the server sends', () => {
    expect(RIFT_ZONE_NAME).toBe('Rift');
    expect(HOARD_ZONE_NAME).toBe('Buried Hoard');
    expect(localizeZone('Rift')).toBe('Rift');
    expect(localizeZone('Buried Hoard')).toBe('Buried Hoard');
  });

  it('re-renders both names in the active locale', async () => {
    await ensureLocaleLoaded('fr_FR');
    setLanguage('fr_FR');
    expect(localizeZone('Rift')).toBe('Faille');
    expect(localizeZone('Buried Hoard')).toBe('Butin enfoui');
  });

  it('localizes the name inside a /who chat row', async () => {
    await ensureLocaleLoaded('fr_FR');
    setLanguage('fr_FR');
    const row = localizeServerText('Mira - level 20 mage - Rift (dungeon)');
    expect(row).toContain('Faille');
    expect(row).not.toContain('Rift');
  });
});
