// Pure render-model core for the Loot Settings window. Maps the IWorld PartyInfo
// (leader flag + master-loot settings + member list) into a flat model both the
// editable (leader) and read-only (member) painters consume. DOM/i18n-free, so a
// Vitest drives it directly and it is identical for Sim and ClientWorld inputs.
import { meetsMasterThreshold } from '../../../sim/loot_master';
import type { AutoGreedQuality, MasterLootThreshold } from '../../../sim/types';
import type { PartyInfo } from '../../../world_api';

export interface LootSettingsMemberOption {
  pid: number;
  name: string;
}

export interface LootSettingsModel {
  isLeader: boolean;
  enabled: boolean;
  threshold: MasterLootThreshold;
  looterPid: number; // raw setting; 0 = "the current leader"
  looterName: string; // resolved effective looter display name
  memberOptions: LootSettingsMemberOption[];
  autoGreed: AutoGreedQuality | null; // null = off
  autoGreedReach: AutoGreedReach;
}

/** What the setting really does beside Master Loot, which takes its threshold and
 *  up first: every quality it names, only those below the threshold, or none. */
export type AutoGreedReach = 'off' | 'full' | 'belowMaster' | 'none';

function autoGreedReach(info: PartyInfo): AutoGreedReach {
  if (!info.autoGreed) return 'off';
  const { enabled, threshold } = info.master;
  if (!enabled || !meetsMasterThreshold(info.autoGreed, threshold)) return 'full';
  // Rolls start at uncommon, so an uncommon threshold leaves nothing to greed.
  return threshold === 'uncommon' ? 'none' : 'belowMaster';
}

/** Changes exactly when the window must repaint: loot settings, leadership and
 *  membership, never health or resources. */
export function lootSettingsSignature(info: PartyInfo): string {
  const members = info.members.map((m) => `${m.pid}:${m.name}`).join(',');
  const { enabled, looter, threshold } = info.master;
  return `${enabled ? 1 : 0}/${looter}/${threshold}/${info.autoGreed ?? ''}/${info.leader}:${members}`;
}

export function lootSettingsView(info: PartyInfo, selfPid: number): LootSettingsModel {
  const leaderName = info.members.find((m) => m.pid === info.leader)?.name ?? '';
  const resolvedPid = info.master.looter === 0 ? info.leader : info.master.looter;
  const looterName = info.members.find((m) => m.pid === resolvedPid)?.name ?? leaderName;
  return {
    isLeader: info.leader === selfPid,
    enabled: info.master.enabled,
    threshold: info.master.threshold,
    looterPid: info.master.looter,
    looterName,
    memberOptions: info.members.map((m) => ({ pid: m.pid, name: m.name })),
    autoGreed: info.autoGreed ?? null,
    autoGreedReach: autoGreedReach(info),
  };
}
