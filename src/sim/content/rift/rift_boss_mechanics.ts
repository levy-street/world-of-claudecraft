// Which mechanics a ranked-rift boss kit announces, by name. The rift chat lines
// (src/sim/rift/boss_announcement.ts) read this table, so a player is told what
// the boss at the bottom can do. Names only, never instructions.
//
// Data-as-code. `key` and `slot` mirror the live kit table RIFT_KIT_MECHANICS
// (src/sim/rift/rift_boss_kit/kit.ts), pinned by tests/rift_boss_announcement.test.ts.
// `name` is null for a step that only sets up another mechanic on the list.

import type { RIFT_KIT_NAMES, RiftKitBoss } from './rift_boss_kit_tuning';

export interface RiftBossMechanicRow {
  key: string;
  /** a opens at C rank, b at B rank (rift_boss_kit/rules.ts riftKitSlots). */
  slot: 'a' | 'b';
  name: keyof typeof RIFT_KIT_NAMES | null;
}

export const RIFT_BOSS_MECHANICS: Record<RiftKitBoss, readonly RiftBossMechanicRow[]> = {
  arcane: [
    { key: 'reflections', slot: 'a', name: 'selfMirror' },
    { key: 'voidShards', slot: 'b', name: 'voidShards' },
  ],
  storm: [
    { key: 'chain', slot: 'a', name: 'chain' },
    { key: 'tether', slot: 'b', name: 'tether' },
    { key: 'skyStrike', slot: 'b', name: 'skyStrike' },
  ],
  tide: [
    { key: 'undertow', slot: 'a', name: 'undertow' },
    { key: 'corruption', slot: 'b', name: 'corruption' },
    { key: 'tentacles', slot: 'b', name: 'tentacle' },
  ],
  brute: [
    { key: 'duel', slot: 'a', name: 'duel' },
    // The pillars only rise so the charge has something to break on.
    { key: 'pillars', slot: 'b', name: null },
    { key: 'charge', slot: 'b', name: 'charge' },
  ],
  frost: [
    { key: 'heart', slot: 'a', name: 'heart' },
    // His breath and nova are what the echoes repeat.
    { key: 'frostStrike', slot: 'b', name: null },
    { key: 'echo', slot: 'b', name: 'echo' },
  ],
  venom: [
    { key: 'ambush', slot: 'a', name: 'ambush' },
    { key: 'threads', slot: 'b', name: 'threads' },
  ],
  necro: [
    { key: 'skeleton', slot: 'a', name: 'skeleton' },
    { key: 'divide', slot: 'b', name: 'divide' },
  ],
  ember: [
    { key: 'heat', slot: 'a', name: 'heat' },
    { key: 'eruption', slot: 'b', name: 'eruption' },
    { key: 'emberRain', slot: 'b', name: 'emberRain' },
  ],
};
