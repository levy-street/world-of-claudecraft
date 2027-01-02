// These four paintings belong to the band UI. A ranked band keeps the
// same item id in every store, on the wire and in the static catalog.
import { RIFTFORGED_BAND_ITEM_ID } from '../sim/rift/riftforged_band';
import {
  type ItemDef,
  type ItemInstancePayload,
  RIFTWALK_CAST_ID,
  type RiftTier,
} from '../sim/types';

export const RIFTWALK_ICON_ID = RIFTWALK_CAST_ID;

const RANK_ICONS: Record<RiftTier, string> = {
  C: RIFTFORGED_BAND_ITEM_ID,
  B: 'riftforged_band_b',
  A: 'riftforged_band_a',
  S: 'riftforged_band_s',
};
const ART_IDS = new Set([RANK_ICONS.B, RANK_ICONS.A, RANK_ICONS.S, RIFTWALK_ICON_ID]);

export function riftBandImageUrl(id: string): string | null {
  return ART_IDS.has(id) ? `/ui/rift/${id}.webp` : null;
}

export type ItemWithIcon = ItemDef & { iconId?: string };

/** Leave the shared catalog definition untouched. Missing ranks keep the base painting. */
export function itemWithBandIcon<T extends ItemDef | null | undefined>(
  item: T,
  instance?: ItemInstancePayload | null,
): T | ItemWithIcon {
  const rank = instance?.riftBand?.rank;
  if (item?.id !== RIFTFORGED_BAND_ITEM_ID || !rank || rank === 'C') return item;
  return { ...item, iconId: RANK_ICONS[rank] };
}
