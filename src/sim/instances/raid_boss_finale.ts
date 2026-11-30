// The Heroic finale pay of a raid that locks per boss (the Smith's Heart):
// Heroic Marks and Wyrmfall Cores on its final boss's Heroic kill, the pay the
// other raids hand out through HEROIC_DUNGEON_TUNING (dungeons.ts
// awardHeroicMarks, professions/masterwrought_materials.ts awardWyrmfallCores),
// which a per-boss raid has no row in (its fights own their Heroic numbers:
// content/dungeon_difficulty.ts SELF_TUNED_HEROIC_DUNGEON_IDS).
//
// WHO: the characters the kill's per-boss lock strikes (the claim's lockout
// roster plus the death-time participation snapshot) that it found UNSAVED to
// this boss on Heroic, so the weekly lock is the income gate, as the room
// lock is for the per-room raids. Delivery is the shipped raids' own: one
// present at the kill (in the snapshot) is paid straight away, one who walked
// through the door this run but stands elsewhere has it mailed, anyone else
// (a member who never entered) takes the lock with no pay. An uncredited death
// (an empty snapshot) pays nobody and draws nothing. The cores keep their own
// per-source reset-day gate on top.
//
// WHEN: from instances/raid_boss_lockout.ts settleBossLockoutDeath, which
// knows the fresh set, BEFORE it stamps the locks. Draws ONE rng int (the
// cores' count) on a credited Heroic finale kill only; that kill already sits
// below every loot roll of the death (combat/damage.ts), so no roll moves.

import {
  HEROIC_MARK_CURRENCY_ID,
  PER_BOSS_RAID_HEROIC_FINALES,
} from '../content/dungeon_difficulty';
import { grantEarnedHeroicMarks } from '../earned_heroic_marks';
import {
  deliverWyrmfallCores,
  WYRMFALL_BOSS_MAX,
  WYRMFALL_BOSS_MIN,
} from '../professions/masterwrought_materials';
import type { InstanceSlot, PlayerMeta } from '../sim';
import type { SimContext } from '../sim_context';

/** Is `encounterId` the Heroic finale of the per-boss raid `inst` holds? */
export function isPerBossRaidHeroicFinale(inst: InstanceSlot, encounterId: string): boolean {
  return (
    inst.difficulty === 'heroic' &&
    PER_BOSS_RAID_HEROIC_FINALES[inst.dungeonId]?.finalBossId === encounterId
  );
}

/**
 * Pay a per-boss raid's Heroic finale (see the header). `struck` is every
 * character the kill's lock strikes, `freshIds` those it found unsaved, and
 * `recipients` the death-time participation snapshot. A no-op for every
 * other encounter and difficulty.
 */
export function payPerBossRaidHeroicFinale(
  ctx: SimContext,
  inst: InstanceSlot,
  encounterId: string,
  struck: Iterable<PlayerMeta>,
  freshIds: ReadonlySet<number>,
  recipients: readonly PlayerMeta[],
): void {
  if (!isPerBossRaidHeroicFinale(inst, encounterId)) return;
  if (recipients.length === 0) return;
  const finale = PER_BOSS_RAID_HEROIC_FINALES[inst.dungeonId];
  const presentIds = new Set(recipients.map((meta) => meta.entityId));
  const unsaved = [...struck].filter((meta) => freshIds.has(meta.entityId) && !meta.leaving);
  if (unsaved.length === 0) return;
  for (const meta of unsaved) {
    if (presentIds.has(meta.entityId)) {
      grantEarnedHeroicMarks(ctx, meta.entityId, finale.marksPerParticipant);
    } else if (inst.enteredBy.has(meta.entityId)) {
      ctx.mailHeroicMarks(meta.entityId, HEROIC_MARK_CURRENCY_ID, finale.marksPerParticipant);
    } else continue;
    // A paid raider's Book of Deeds re-evaluates, as awardHeroicMarks does. The
    // heroic daily circuit (PlayerMeta.heroicDaily) is left alone: it reads the
    // five-player heroics only (deeds.ts MARK_CIRCUIT_DUNGEONS).
    ctx.markDeedsDirty(meta.entityId);
  }
  const count = ctx.rng.int(WYRMFALL_BOSS_MIN, WYRMFALL_BOSS_MAX);
  deliverWyrmfallCores(ctx, inst, unsaved, presentIds, count);
}
