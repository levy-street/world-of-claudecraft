// The legacy rank-gating fixture for the suites that pin the SHARED boss
// mechanic engine (mob/boss_mechanics.ts: death zones, big casts, pulses,
// summons and their rank budget, src/sim/rift/ranks.ts). Every procedural rift
// boss now runs the ranked kit (src/sim/rift/rift_boss_kit/) with
// rankMechanics = RIFT_KIT_RANK_KEYS, which switches those drivers off in a
// ranked rift; the engine itself still runs for the Infernal Citadel bosses
// and stays worth pinning. This puts the named templates back on the rank
// lists they carried before the kit and detaches the kit from them for the
// duration of a suite, then restores both.
import { afterAll, beforeAll } from 'vitest';
import { RIFT_KIT_BOSSES } from '../../src/sim/content/rift/rift_boss_kit_tuning';
import { MOBS } from '../../src/sim/data';

/** The template rank lists from before the ranked kit took the four bosses. */
export const LEGACY_RANK_MECHANICS: Readonly<Record<string, readonly string[]>> = {
  rift_boss_frost: ['aoePulse', 'aoeSlow', 'deathZoneCast', 'deathZoneStrike'],
  rift_boss_ember: ['bigCast', 'aoePulse', 'deathZoneCast', 'deathZoneStrike'],
  rift_boss_venom: ['summonAdds', 'aoeSlow', 'deathZoneCast', 'deathZoneStrike'],
  rift_boss_necro: ['summonAdds', 'bigCast', 'deathZoneCast', 'deathZoneStrike'],
};

/** Install the legacy lists (and detach the kit) for the enclosing suite. */
export function useLegacyRiftRankMechanics(): void {
  const saved = new Map<string, { rank: unknown; kit: unknown }>();
  const kit = RIFT_KIT_BOSSES as unknown as Record<string, unknown>;
  beforeAll(() => {
    for (const [id, list] of Object.entries(LEGACY_RANK_MECHANICS)) {
      const t = MOBS[id] as unknown as { rankMechanics?: unknown };
      saved.set(id, { rank: t.rankMechanics, kit: kit[id] });
      t.rankMechanics = [...list];
      delete kit[id];
    }
  });
  afterAll(() => {
    for (const [id, s] of saved) {
      (MOBS[id] as unknown as { rankMechanics?: unknown }).rankMechanics = s.rank;
      kit[id] = s.kit;
    }
    saved.clear();
  });
}
