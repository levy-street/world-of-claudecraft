// [dev] The `/dev ignivar trigger <name>` and `/dev varkhul trigger <name>`
// commands: which raid boss is meant, whether he is there and pulled, and the
// usage text. What each trigger does lives in the boss's own module.

import { VARKHUL_BOSS_ID } from '../encounters/varkhul';
import { IGNIVAR_RAID_ARENA_ID, IGNIVAR_SECOND_WING_ID } from '../ignivar_raid_ids';
import type { SimContext } from '../sim_context';
import { type Entity, IGNIVAR_BOSS_ID } from '../types';
import { IGNIVAR_DEV_TRIGGERS, triggerIgnivarMechanic } from './ignivar_dev_mechanics';
import { triggerVarkhulMechanic, VARKHUL_DEV_TRIGGERS } from './varkhul_dev_mechanics';

export interface RaidDevTriggerResult {
  ok: boolean;
  message: string;
}

interface RaidDevBoss {
  name: string;
  roomId: string;
  templateId: string;
  raidCommand: string;
  triggers: readonly string[];
  run: (ctx: SimContext, pid: number, boss: Entity, trigger: string) => RaidDevTriggerResult;
}

const RAID_DEV_BOSSES: Record<string, RaidDevBoss> = {
  ignivar: {
    name: 'Ignivar',
    roomId: IGNIVAR_RAID_ARENA_ID,
    templateId: IGNIVAR_BOSS_ID,
    raidCommand: '/dev ignivarraid boss',
    triggers: IGNIVAR_DEV_TRIGGERS,
    run: triggerIgnivarMechanic,
  },
  varkhul: {
    name: 'Varkhul',
    roomId: IGNIVAR_SECOND_WING_ID,
    templateId: VARKHUL_BOSS_ID,
    raidCommand: '/dev varkhulraid',
    triggers: VARKHUL_DEV_TRIGGERS,
    run: triggerVarkhulMechanic,
  },
};

/** The outcome of a raid trigger command, or null when `raw` is not one. */
export function runRaidDevTrigger(
  ctx: SimContext,
  pid: number,
  raw: string,
): RaidDevTriggerResult | null {
  const match = /^\/dev\s+(ignivar|varkhul)(?:\s+(.*))?$/i.exec(raw.trim());
  if (!match) return null;
  const key = match[1].toLowerCase();
  const def = RAID_DEV_BOSSES[key];
  const trigger = /^trigger\s+([a-z]+)$/i.exec((match[2] ?? '').trim())?.[1].toLowerCase();
  if (!trigger || !def.triggers.includes(trigger)) {
    return { ok: false, message: `Usage: /dev ${key} trigger <${def.triggers.join('|')}>.` };
  }
  const player = ctx.entities.get(pid);
  const claimId = player ? ctx.instanceClaimIdAt(player.pos) : null;
  const instance = ctx.instances.find(
    (c) =>
      c.dungeonId === def.roomId &&
      c.partyKey !== null &&
      c.partyKey === ctx.instanceKeyFor(pid) &&
      c.exitId === claimId,
  );
  const boss = instance?.mobIds
    .map((id) => ctx.entities.get(id))
    .find((e) => e?.templateId === def.templateId && !e.dead);
  if (!boss) return { ok: false, message: `Go to ${def.name} first (${def.raidCommand}).` };
  if (!boss.inCombat) {
    return { ok: false, message: `Pull ${def.name} first; triggers act on the live fight.` };
  }
  return def.run(ctx, pid, boss, trigger);
}
