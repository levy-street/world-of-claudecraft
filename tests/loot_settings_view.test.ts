import { describe, expect, it } from 'vitest';
import { lootSettingsSignature, lootSettingsView } from '../src/ui/hud/loot/loot_settings_view';
import type { PartyInfo, PartyMemberInfo } from '../src/world_api';

const member = (pid: number, name: string): PartyMemberInfo => ({
  pid,
  name,
  cls: 'warrior',
  level: 40,
  hp: 100,
  mhp: 100,
  res: 100,
  mres: 100,
  rtype: 'rage',
  x: 0,
  z: 0,
  dead: 0,
  inCombat: 0,
  group: 1,
});

const info = (over: Partial<PartyInfo>): PartyInfo => ({
  leader: 1,
  raid: false,
  master: { enabled: true, looter: 0, threshold: 'rare' },
  members: [member(1, 'Ashkandi'), member(2, 'Thrall')],
  ...over,
});

describe('lootSettingsView', () => {
  it('marks the leader editable and resolves looter 0 to the leader name', () => {
    const m = lootSettingsView(info({}), 1);
    expect(m.isLeader).toBe(true);
    expect(m.enabled).toBe(true);
    expect(m.looterPid).toBe(0);
    expect(m.looterName).toBe('Ashkandi');
    expect(m.memberOptions).toEqual([
      { pid: 1, name: 'Ashkandi' },
      { pid: 2, name: 'Thrall' },
    ]);
  });

  it('marks a non-leader read-only and resolves a named looter', () => {
    const m = lootSettingsView(
      info({ master: { enabled: true, looter: 2, threshold: 'epic' } }),
      2,
    );
    expect(m.isLeader).toBe(false);
    expect(m.looterName).toBe('Thrall');
    expect(m.threshold).toBe('epic');
  });

  it('reports master loot off', () => {
    const m = lootSettingsView(
      info({ master: { enabled: false, looter: 0, threshold: 'uncommon' } }),
      2,
    );
    expect(m.enabled).toBe(false);
  });

  it('is a pure projection (identical input, identical output)', () => {
    const a = info({});
    expect(lootSettingsView(a, 1)).toEqual(lootSettingsView(a, 1));
  });

  it('projects auto-greed, reading a snapshot without the field as off', () => {
    expect(lootSettingsView(info({}), 1).autoGreed).toBeNull();
    expect(lootSettingsView(info({ autoGreed: 'epic' }), 2).autoGreed).toBe('epic');
  });

  it('reports what auto-greed really reaches beside Master Loot', () => {
    const reach = (
      autoGreed: PartyInfo['autoGreed'],
      threshold: PartyInfo['master']['threshold'] = 'rare',
      enabled = true,
    ) =>
      lootSettingsView(info({ master: { enabled, looter: 0, threshold }, autoGreed }), 1)
        .autoGreedReach;
    expect(reach(null)).toBe('off');
    expect(reach(undefined)).toBe('off');
    expect(reach('uncommon')).toBe('full'); // wholly below the threshold
    expect(reach('rare')).toBe('belowMaster');
    expect(reach('legendary')).toBe('belowMaster');
    expect(reach('uncommon', 'uncommon')).toBe('none');
    expect(reach('legendary', 'uncommon')).toBe('none');
    expect(reach('legendary', 'uncommon', false)).toBe('full'); // Master Loot off
  });
});

describe('lootSettingsSignature', () => {
  it('moves with every setting, the leader and the roster, and not with health', () => {
    const base = lootSettingsSignature(info({}));
    const master = info({}).master;
    for (const over of [
      { autoGreed: 'rare' as const },
      { leader: 2 },
      { master: { ...master, enabled: false } },
      { master: { ...master, looter: 2 } },
      { master: { ...master, threshold: 'epic' as const } },
      { members: [member(1, 'Ashkandi')] },
    ])
      expect(lootSettingsSignature(info(over)), JSON.stringify(over)).not.toBe(base);
    const hurt = [{ ...member(1, 'Ashkandi'), hp: 1 }, member(2, 'Thrall')];
    expect(lootSettingsSignature(info({ members: hurt }))).toBe(base);
  });
});
