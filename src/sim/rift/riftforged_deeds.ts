// A momentary four-gem configuration counts even if the next command removes
// a gem before the tick tail. The Book's ordinary meta evaluator grants the
// permanent title from these four earned deeds.
import { grantDeed } from '../deeds';
import type { PlayerMeta } from '../sim';
import type { SimContext } from '../sim_context';
import { heldRiftBand } from './band_quests';
import { RIFTFORGED_BAND_SOCKETS, type RiftforgedBandState, riftGemDef } from './riftforged_band';

export function recordBandDeeds(
  ctx: SimContext,
  meta: PlayerMeta,
  band: RiftforgedBandState | undefined,
  retro = false,
): void {
  // Only successful forging (including the restored highest rank) proves a
  // rank milestone. Owning a Core or winning a race is insufficient.
  const rank = band?.rank ?? (retro ? meta.highestBandRank : undefined);
  if (!rank) return;
  const opts = { retro };
  grantDeed(ctx, meta, 'dgn_riftforged', opts);
  if (rank !== 'S') return;
  grantDeed(ctx, meta, 'dgn_bound_to_the_beyond', opts);
  if (!band || band.gems.length !== RIFTFORGED_BAND_SOCKETS.length) return;
  let transcendent = true;
  for (const id of band.gems) {
    const gem = id && riftGemDef(id);
    if (!gem || (gem.rank !== 'SS' && gem.rank !== 'SSS')) return;
    if (gem.rank === 'SS') transcendent = false;
  }
  grantDeed(ctx, meta, 'dgn_flawless_resonance', opts);
  if (transcendent) grantDeed(ctx, meta, 'dgn_transcendence', opts);
}

/** The load migration infers the highest forged rank from old band copies.
 *  Check actual sockets only for S owners, after their copy was sanitized. */
export function restoreBandDeeds(ctx: SimContext, meta: PlayerMeta): void {
  if (!meta.highestBandRank) return;
  recordBandDeeds(ctx, meta, meta.highestBandRank === 'S' ? heldRiftBand(meta) : undefined, true);
}
