// The Rift Forge domain (docs/design/rift-mode.md, "Progression"): the
// Riftwright's window over the sim's forge pair and the Riftforged Band
// Forge operations. Two pure cores + one thin painter (the window), which
// composes the Riftforged Band section (riftforged_band_section.ts).

export {
  buildRiftForgeView,
  type RiftForgeInput,
  type RiftForgeRingRow,
  type RiftForgeRingSource,
  type RiftForgeView,
  riftForgeInReach,
} from './rift_forge_view';
export { RiftForgeWindow, type RiftForgeWindowDeps } from './rift_forge_window';
export {
  buildRiftforgedForgeView,
  type RiftBandCard,
  type RiftBandForgeOffer,
  type RiftBandGemCandidate,
  type RiftBandPatternOffer,
  type RiftBandSocketRow,
  type RiftBandTransmuteOption,
  type RiftforgedForgeInput,
  type RiftforgedForgeView,
} from './riftforged_forge_view';
