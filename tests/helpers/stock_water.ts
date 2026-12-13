// Keep a pool in whatever declared water an angler faces, so a test of the cast, the
// bite, the reel or a session teardown need not care where schools surfaced. The pool
// is the plain one of the water's own kit unless told otherwise, and deep enough that
// no drive empties it.
import { KIT_FISH } from '../../src/sim/content/fishing_schools';
import { zoneAt } from '../../src/sim/data';
import { firstFishableSampleAhead } from '../../src/sim/professions/fishing';
import { type FishingSchool, placeFishingSchool } from '../../src/sim/professions/fishing_schools';
import type { Sim } from '../../src/sim/sim';

export function stockWaterAhead(
  sim: Sim,
  prizedItemId?: string,
  p: { pos: { x: number; z: number }; facing: number } = sim.player,
): FishingSchool {
  const spot = firstFishableSampleAhead(p.pos.x, p.pos.z, p.facing, sim.cfg.seed);
  if (!spot) throw new Error('no fishable water ahead of the angler');
  return placeFishingSchool(sim.ctx, spot.x, spot.z, zoneAt(spot.x, spot.z).id, prizedItemId);
}

/** The live school list, topped up on every read with a pool ahead of each player. */
class FloodedSchools extends Map<number, FishingSchool> {
  private filling = false;
  constructor(
    private readonly sim: Sim,
    private readonly prizedFor: (zoneId: string) => string | undefined,
  ) {
    super();
  }

  override values(): ReturnType<Map<number, FishingSchool>['values']> {
    if (!this.filling) this.fill();
    return super.values();
  }

  private fill(): void {
    this.filling = true;
    const { ctx, cfg } = this.sim;
    for (const pid of ctx.players.keys()) {
      const p = ctx.entities.get(pid);
      if (!p) continue;
      const spot = firstFishableSampleAhead(p.pos.x, p.pos.z, p.facing, cfg.seed);
      if (!spot) continue;
      const here = [...super.values()].some((s) => s.x === spot.x && s.z === spot.z);
      if (here) continue;
      this.clear();
      const zoneId = zoneAt(spot.x, spot.z).id;
      const prized = this.prizedFor(zoneId) ?? KIT_FISH.eastbrook_vale[1];
      ctx.fishingSchools.add({ zoneId, x: spot.x, z: spot.z }, prized, Number.MAX_SAFE_INTEGER, {
        rich: false,
        regular: 2_000_000,
        prized: 500_000,
      });
    }
    this.filling = false;
  }
}

/** The whole world's declared water holds pools from here on, every one of them open
 *  to any rod and skill unless `prizedFor` names a harder fish for a zone. The
 *  trophy roll is off: a drive that counts catches must not lose one to luck. */
export function floodWater(
  sim: Sim,
  prizedFor: (zoneId: string) => string | undefined = () => undefined,
): void {
  const state = sim.fishingSchoolState as unknown as {
    schools: Map<number, FishingSchool>;
    rollTrophy: () => string | null;
    sweep: () => void;
  };
  state.schools = new FloodedSchools(sim, prizedFor);
  state.rollTrophy = () => null;
  state.sweep = () => {};
}

/** The fish whose rod tier is the zone's own, for tests of the rod gate. */
export function zoneTierFish(zoneId: string): string | undefined {
  if (zoneId === 'mirefen_marsh') return 'raw_bog_eel';
  if (zoneId === 'thornpeak_heights') return 'raw_stonescale_carp';
  return undefined;
}
