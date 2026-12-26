import { afterEach, describe, expect, it } from 'vitest';
import {
  ARENA_ZONE_NAME,
  BATTLEGROUND_ZONE_NAME,
  HOARD_ZONE_NAME,
  RIFT_ZONE_NAME,
  YUMI_ZONE_NAME,
} from '../src/sim/instance_zone_names';
import { ensureLocaleLoaded, setLanguage } from '../src/ui/i18n';
import { localizeServerText, localizeZone } from '../src/ui/server_i18n';

// The server names these places in English (server/instance_zone_name.ts); the
// social window, the /who tab and the /who chat rows render them through
// localizeZone. [constant, wire literal, French]
const NAMES: [string, string, string][] = [
  [RIFT_ZONE_NAME, 'Rift', 'Faille'],
  [HOARD_ZONE_NAME, 'Buried Hoard', 'Butin enfoui'],
  [ARENA_ZONE_NAME, 'The Ashen Coliseum', 'Colisée cendré'],
  [BATTLEGROUND_ZONE_NAME, 'Thornhollow Fields', 'Champs de Thornhollow'],
  [YUMI_ZONE_NAME, 'Protect Yumi', 'PROTÉGEZ YUMI'],
];

describe('localized instance location names', () => {
  afterEach(() => {
    setLanguage('en');
  });

  it.each(NAMES)('localizes %s', async (constant, wire, french) => {
    expect(constant).toBe(wire);
    // The Yumi title is the match banner's, which is set in capitals.
    expect(localizeZone(wire).toLowerCase()).toBe(wire.toLowerCase());
    await ensureLocaleLoaded('fr_FR');
    setLanguage('fr_FR');
    expect(localizeZone(wire)).toBe(french);
  });

  it('localizes the name inside a /who chat row', async () => {
    await ensureLocaleLoaded('fr_FR');
    setLanguage('fr_FR');
    const rift = localizeServerText('Mira - level 20 mage - Rift (dungeon)');
    expect(rift).toContain('Faille');
    expect(rift).not.toContain('Rift');
    expect(localizeServerText('Mira - level 20 mage - The Ashen Coliseum')).toContain(
      'Colisée cendré',
    );
  });
});
