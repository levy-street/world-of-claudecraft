// The Rift Forge currency the Materials Vault stocks: Rift Essence and every
// rift gem (the three legacy A-rank secondaries and every ranked gem the
// Riftforged Band ladder declares). They are kind 'tool' items, so the
// junk-kind material derivation would drop them; the material registry
// (material_ids.ts) admits this list past that filter instead, which lets
// them stack in the vault, the materials bag pools and every custody path a
// material already rides.
//
// A dependency-light leaf: the registry is evaluated before most of the sim
// loads, so this module reads only riftforged_band.ts (type-only imports) and
// names the essence id as a literal. tests/rift_vault_materials.test.ts pins
// the literal to RIFT_ESSENCE_ITEM_ID and every id to a live catalog def.

import { RIFT_GEM_DEFS } from './riftforged_band';

/** Same id as content/rift/items.ts RIFT_ESSENCE_ITEM_ID (pinned by test). */
const RIFT_ESSENCE_ID = 'rift_essence';

/** Rift Essence plus every rift gem id, in RIFT_GEM_DEFS order. */
export const RIFT_VAULT_MATERIAL_ITEM_IDS: readonly string[] = [
  RIFT_ESSENCE_ID,
  ...RIFT_GEM_DEFS.map((gem) => gem.id),
];
