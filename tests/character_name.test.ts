import { afterEach, describe, expect, it, vi } from 'vitest';
import { validCharNameShape } from '../server/auth';
import { MIN_CHARACTER_NAME_LENGTH } from '../src/sim/character_name';
import { bareClient } from './helpers/bare_client';

describe('MIN_CHARACTER_NAME_LENGTH', () => {
  it('matches the shortest name the server name rule accepts', () => {
    const shortest = 'B'.repeat(MIN_CHARACTER_NAME_LENGTH);
    const tooShort = 'B'.repeat(MIN_CHARACTER_NAME_LENGTH - 1);
    expect(validCharNameShape(shortest)).toBe(true);
    expect(validCharNameShape(tooShort)).toBe(false);
  });
});

// The server half of the minimum (no database query) is pinned in
// tests/db_search.test.ts; this suite holds the constant and the client half.
describe('character search minimum query length', () => {
  describe('ClientWorld.searchCharacters', () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    const stubFetch = () => {
      const fetchSpy = vi.fn(async () => ({
        ok: true,
        json: async () => ({ results: [{ name: 'Bo', cls: 'mage', level: 3 }] }),
      }));
      vi.stubGlobal('fetch', fetchSpy);
      return fetchSpy;
    };

    it('sends no request below the minimum', async () => {
      const fetchSpy = stubFetch();
      const world = bareClient(1, { base: 'http://test', token: 't' });
      await expect(world.searchCharacters('B')).resolves.toEqual([]);
      await expect(world.searchCharacters('  b  ')).resolves.toEqual([]);
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('queries the search endpoint at the minimum length', async () => {
      const fetchSpy = stubFetch();
      const world = bareClient(1, { base: 'http://test', token: 't' });
      await expect(world.searchCharacters(' Bo ')).resolves.toEqual([
        { name: 'Bo', cls: 'mage', level: 3 },
      ]);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(String((fetchSpy.mock.calls[0] as unknown[])[0])).toContain('/api/search?q=Bo');
    });
  });
});
