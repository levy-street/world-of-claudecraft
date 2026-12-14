// The Riftforged Band Forge operations' shared request and result shapes
// (docs/design/riftforged-band.md "Forge operations"). One wire command
// (`rift_band_forge`) carries every operation, so the sim, the server
// dispatch, the online client and the Forge window all import these types
// from here. Type-only leaf: no runtime code.
import type { RiftGemColour } from './riftforged_band';

export type RiftBandForgeRequest =
  /** Spend a Rift Core and one Band Frame (`frameSlot`: the bag index of the
   *  Frame copy to use; the newest Frame when omitted) for a new or recovered band. */
  | { op: 'forge'; frameSlot?: number }
  /** Compare the selected Frame and current craftsmanship again at commit. */
  | { op: 'reframe'; frameSlot: number; preview: string }
  /** Socket a gem into an empty socket (0-1 main, 2-3 secondary). */
  | { op: 'insert'; socket: number; gemId: string }
  /** Empty a socket; the gem returns to the bags. */
  | { op: 'remove'; socket: number }
  /** Spend the next rank's Core and Setting to raise the band one rank. */
  | { op: 'rankUp' }
  /** Turn one gem into the same rank in another colour (pattern learned). */
  | { op: 'transmute'; gemId: string; colour: RiftGemColour }
  /** Buy one transmute pattern from the Riftwright for essence. */
  | { op: 'buyPattern'; colour: RiftGemColour };

export type RiftBandForgeOp = RiftBandForgeRequest['op'];

export type RiftBandForgeReason =
  // Single-surface refusals, like the legacy forge: returned, never emitted as
  // a result event (the shared error line is their only player surface).
  | 'dead'
  | 'too_far'
  | 'not_found'
  // Emitted refusals.
  | 'invalid'
  | 'no_band'
  | 'has_band'
  | 'no_core'
  | 'no_frame'
  | 'socket_full'
  | 'socket_empty'
  | 'wrong_socket'
  | 'gem_rank_cap'
  | 'no_gem'
  | 'no_clasp'
  | 'no_sigil'
  | 'no_setting'
  | 'max_rank'
  | 'insufficient_essence'
  | 'bad_transmute'
  | 'pattern_unknown'
  | 'bags_full';

export interface RiftBandForgeResult {
  ok: boolean;
  op: RiftBandForgeOp;
  reason?: RiftBandForgeReason;
  /** Essence the operation spent. */
  essenceSpent?: number;
  /** The gem inserted, removed, or transmuted (input). */
  gemId?: string;
  /** The gem a transmute produced, or the pattern item bought. */
  resultItemId?: string;
  /** The band's rank after the operation. */
  rank?: string;
}
