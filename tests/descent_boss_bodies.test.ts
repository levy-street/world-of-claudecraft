import { describe, expect, it } from 'vitest';
import {
  DescentBossBodies,
  descentBossBodyUrls,
  isDescentBossBody,
} from '../src/render/characters/descent_boss_bodies_core';
import { mobVisualKeyFor, VISUALS } from '../src/render/characters/manifest';
import { RIFT_BOSS_IDS } from '../src/sim/content/rift/mobs';
import { DELVES } from '../src/sim/data';
import { Sim } from '../src/sim/sim';

const settle = async () => {
  for (let i = 0; i < 200; i++) await Promise.resolve();
};

describe('descent boss bodies', () => {
  it('covers the body of every boss a boss floor can stage', () => {
    const urls = descentBossBodyUrls();
    for (const id of RIFT_BOSS_IDS) expect(urls).toContain(VISUALS[mobVisualKeyFor(id)].url);
    expect(new Set(urls).size).toBe(urls.length);
  });

  it('loads nothing outside a descent, then every body once, one at a time', async () => {
    const asked: string[] = [];
    let inFlight = 0;
    let most = 0;
    const bodies = new DescentBossBodies(async (url) => {
      asked.push(url);
      most = Math.max(most, ++inFlight);
      await Promise.resolve();
      inFlight--;
      // One failed fetch must not stop the walk.
      if (asked.length === 1) throw new Error('offline');
    });
    bodies.update(null);
    bodies.update({ mode: 'standard' });
    await settle();
    expect(asked).toEqual([]);
    bodies.update({ mode: 'descent' });
    bodies.update({ mode: 'descent' });
    await settle();
    expect(asked).toEqual(descentBossBodyUrls());
    expect(most).toBe(1);
  });

  it('draws a Rift boss while it compiles only when it stands in a delve', () => {
    const sim = new Sim({ seed: 11, playerClass: 'mage', autoEquip: true });
    sim.setPlayerLevel(20);
    const { x, z } = DELVES.collapsed_reliquary.doorPos;
    sim.player.pos = { ...sim.player.pos, x, z };
    sim.enterDelveWithMode('collapsed_reliquary', 'rank_S', 'descent');
    const inside = { x: sim.player.pos.x };
    expect(isDescentBossBody({ templateId: RIFT_BOSS_IDS[0], pos: inside })).toBe(true);
    expect(isDescentBossBody({ templateId: RIFT_BOSS_IDS[0], pos: { x: 0 } })).toBe(false);
    expect(isDescentBossBody({ templateId: 'deacon_varric', pos: inside })).toBe(false);
  });
});
