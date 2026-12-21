// The ten second Riftwalk ceremony uses a normalized clock. The much shorter
// destination effect plays the opening in reverse, at the destination rather
// than at the caster's interpolated pose (which can still be at the origin).
import { type RiftGemColour, riftGemDef, riftGemRankIndex } from '../sim/rift/riftforged_band';

export const RIFTWALK_ARRIVAL_SECONDS = 1.6;
export const RIFTWALK_SHADES: Record<RiftGemColour, number> = {
  amber: 0xff821c,
  ivory: 0xfff6eb,
  violet: 0xb156ff,
  golden: 0xffda32,
  onyx: 0x161529,
  crimson: 0xf31a46,
  azure: 0x179eff,
  verdant: 0x10e271,
  sapphire: 0x4c7dff,
  pearl: 0xffb8dc,
};

export interface Crystal {
  color: number;
  edge: number;
  tier: number;
}

/** One crystal per occupied socket. Two copies of the same gem get separate
 *  positions. A silver bevel keeps the black Onyx visible in a dark scene. */
export function riftwalkCrystals(ids: readonly string[]): Crystal[] {
  const crystals: Crystal[] = [];
  for (const id of ids.slice(0, 4)) {
    const gem = riftGemDef(id);
    if (!gem) continue;
    const color = RIFTWALK_SHADES[gem.colour];
    crystals.push({
      color,
      edge: gem.colour === 'onyx' ? 0xc7d5e9 : color,
      tier: riftGemRankIndex(gem.rank),
    });
  }
  return crystals;
}

function ease(t: number): number {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}

export class RiftwalkPose {
  ring = 0;
  portal = 0;
  scale = 0;
  radius = 0;
  height = 0;
  angle = 0;
  opacity = 0;

  set(t: number, arrival: boolean, still: boolean): void {
    const rise = arrival ? 1 : ease((t - 0.2) / 0.3);
    const converge = arrival ? 1 - ease(t / 0.65) : ease((t - 0.8) / 0.2);
    this.opacity = arrival ? 1 - ease((t - 0.45) / 0.55) : ease(t / 0.07);
    this.ring = arrival ? 1 : ease(t / 0.2);
    this.portal = arrival ? 0.72 * (1 - ease(t)) : ease((t - 0.8) / 0.2);
    this.scale = rise * (1 - converge * 0.85) * this.opacity;
    this.radius = (arrival ? 0.85 : 1.18) * (1 - 0.97 * converge);
    this.height = 0.15 + 0.94 * rise + 0.4 * converge;
    const orbit = Math.max(0, t - 0.5);
    this.angle = still ? 0 : arrival ? 1.5 * t : orbit * orbit * 40;
  }
}

/** D/C cut crystals have no ribbon. Each step from B to SSS leaves a longer,
 * brighter trail. Reduced motion keeps the stones still and removes trails. */
export function riftwalkTrailSegments(tier: number, lite: boolean, still: boolean): number {
  return tier < 2 || still ? 0 : (tier - 1) * (lite ? 1 : 2);
}
