// Replacing a Frame transfers both properties together. Compare the old and
// new properties at confirmation so a bag reshuffle cannot change the deal.
import { lootQualityTier } from '../loot_quality/core';
import { cloneLootQuality } from '../loot_quality/types';
import type { ItemInstancePayload } from '../types';
import {
  RIFTFORGED_BAND_MASTERWORK_STAMINA,
  RIFTFORGED_BAND_QUALITY_STAMINA_PER_TIER,
} from './riftforged_band';

function craftsmanship(copy?: ItemInstancePayload) {
  const masterwork =
    (copy?.riftBand ? copy.riftBand.masterwork : copy?.rolled?.masterwork) === true;
  const tier = lootQualityTier(copy);
  return {
    masterwork,
    tier,
    stamina:
      tier * RIFTFORGED_BAND_QUALITY_STAMINA_PER_TIER +
      (masterwork ? RIFTFORGED_BAND_MASTERWORK_STAMINA : 0),
  };
}

export function compareBandFrames(band: ItemInstancePayload, frame?: ItemInstancePayload) {
  const current = craftsmanship(band);
  const replacement = craftsmanship(frame);
  const losesMark = current.masterwork && !replacement.masterwork;
  const losesQuality = current.tier > replacement.tier;
  const preview = [
    current.tier,
    Number(current.masterwork),
    replacement.tier,
    Number(replacement.masterwork),
  ].join(':');
  return { current, replacement, losesMark, losesQuality, preview };
}

export function replaceBandFrame(copy: ItemInstancePayload, frame?: ItemInstancePayload) {
  if (!copy.riftBand) return;
  if (frame?.rolled?.masterwork === true) copy.riftBand.masterwork = true;
  else delete copy.riftBand.masterwork;
  const quality = cloneLootQuality(frame?.lootQuality);
  if (quality) copy.lootQuality = quality;
  else delete copy.lootQuality;
}
