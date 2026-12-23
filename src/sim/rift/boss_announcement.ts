// The boss half of a rift's chat lines: who waits at the bottom and what he can
// do at this rank. Pure text over the static tables (no SimContext, no rng), so
// the draft, the heuristic manifest and a restored save all say the same thing.
// The client re-localizes these exact sentences in src/ui/rift_announce_i18n.ts.

import { RIFT_ABILITY_LABELS, RIFT_MONSTER_BY_ID } from '../content/rift/monster_index';
import { RIFT_KIT_NAMES, riftKitBossFor } from '../content/rift/rift_boss_kit_tuning';
import { RIFT_BOSS_MECHANICS } from '../content/rift/rift_boss_mechanics';
import { RIFT_RANK_MECHANIC_BUDGET, riftGatedDriver, riftRankForBaseLevel } from './ranks';
import { riftKitSlots } from './rift_boss_kit/rules';

/** Does a kit switch this template ability off? The old gated drivers go through
 *  rankMechanics (ranks.ts); the melee shove goes through riftKitShoveSuppressed. */
function offForKitBoss(key: string): boolean {
  return key === 'knockback' || riftGatedDriver(key);
}

/** What this boss can do at this rank, as player-facing phrases: the kit
 *  mechanics his rank opens, then the template abilities still live beside them
 *  (offForKitBoss). S rank's Rift Fury is not listed apart from "enrage". */
export function riftBossMechanicLabels(templateId: string, baseLevel: number): string[] {
  const abilities = RIFT_MONSTER_BY_ID[templateId]?.abilities ?? [];
  const label = (key: string) =>
    RIFT_ABILITY_LABELS[key as keyof typeof RIFT_ABILITY_LABELS] ?? key;
  const kit = riftKitBossFor(templateId);
  if (!kit) return abilities.map(label);
  const slots = riftKitSlots(RIFT_RANK_MECHANIC_BUDGET[riftRankForBaseLevel(baseLevel)]);
  const named = RIFT_BOSS_MECHANICS[kit].flatMap((row) =>
    row.name && slots[row.slot] ? [RIFT_KIT_NAMES[row.name] as string] : [],
  );
  return [...named, ...abilities.filter((key) => !offForKitBoss(key)).map(label)];
}

/** "a", "a and b", "a, b, and c". */
function joinList(items: readonly string[]): string {
  if (items.length <= 2) return items.join(' and ');
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}

export function riftBossSynopsis(floorCount: number, bossName: string): string {
  return `A ${floorCount}-stage descent whose environments converge on ${bossName}.`;
}

export function riftBossConcept(templateId: string, baseLevel: number): string {
  const lore = RIFT_MONSTER_BY_ID[templateId]?.lore ?? '';
  const mechanics = joinList(riftBossMechanicLabels(templateId, baseLevel)) || 'melee';
  return `${lore} The climax brings ${mechanics}.`;
}
