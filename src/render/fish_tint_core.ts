// The color of each fish a school can hold, shared by the fish in the water and
// the mark on the map. Pure: no Three, no DOM.

const FISH_TINTS: Readonly<Record<string, number>> = Object.freeze({
  raw_river_perch: 0x9aa56a,
  raw_mirror_trout: 0xc9dde6,
  raw_marsh_pike: 0x7f9a4c,
  raw_bog_eel: 0xa9b84a,
  raw_frostgill_trout: 0x9cc4de,
  raw_stonescale_carp: 0xd08a4a,
  raw_deepbarb_catfish: 0x5fd0a0,
  raw_hollowgill_sturgeon: 0xb48cff,
  raw_stillmere_salmon: 0xff7f8f,
  // The Master Baiter Invitational (content/fishing_tournament.ts): its pools'
  // prized swimmers and map mark wear the Kingjaw's crown gold.
  grand_angling_pool: 0xffcf3a,
  spritefin_darter: 0x8fd8ff,
  ribbonback_bream: 0xe0703a,
  crowned_kingjaw: 0xffcf3a,
});

export function fishTint(itemId: string): number {
  return Object.hasOwn(FISH_TINTS, itemId) ? FISH_TINTS[itemId] : 0x95a9b6;
}

export function fishTintHex(itemId: string): string {
  return `#${fishTint(itemId).toString(16).padStart(6, '0')}`;
}
