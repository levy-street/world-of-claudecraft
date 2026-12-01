// Duels are refused inside the Smith's Heart, as inside the Nythraxis arena
// (src/sim/social/duel.ts NO_DUEL_RAIDS; the Crucible allows them): a challenge
// from or to a raider in the raid's claim, and an acceptance from inside it. The
// refusal names the raid, and the client re-localizes it
// (src/ui/error_text_i18n_core.ts); Nythraxis keeps its shipped line.
import { afterEach, describe, expect, it } from 'vitest';
import { SMITH_HEART_DUNGEON } from '../src/sim/content/smith_heart';
import { BUILTIN_WORLD } from '../src/sim/data';
import { enterDungeon } from '../src/sim/instances/dungeons';
import { Sim } from '../src/sim/sim';
import type { Entity, SimEvent, WorldContent } from '../src/sim/types';
import { localizeErrorText } from '../src/ui/error_text_i18n_core';
import { ensureLocaleLoaded, setLanguage } from '../src/ui/i18n';

const WORLD: WorldContent = { ...BUILTIN_WORLD, camps: [], npcs: {}, groundObjects: [] };
const REFUSAL = "You cannot duel in The Smith's Heart.";
const DEPS = { raidLockouts: () => [], formatLockoutDuration: () => '' };

function errorsOf(events: readonly SimEvent[], pid: number): string[] {
  return events.flatMap((e) =>
    e.type === 'error' && (e as { pid?: number }).pid === pid ? [(e as { text: string }).text] : [],
  );
}

function twoInHeart(): { sim: Sim; a: number; b: number } {
  const sim = new Sim({
    seed: 9,
    playerClass: 'warrior',
    noPlayer: true,
    world: WORLD,
    devCommands: true,
  });
  const a = sim.addPlayer('warrior', 'Ana');
  const b = sim.addPlayer('warrior', 'Bo');
  sim.partyInvite(b, a);
  sim.partyAccept(b);
  for (const pid of [a, b]) expect(enterDungeon(sim.ctx, SMITH_HEART_DUNGEON, pid)).toBe(true);
  const ea = sim.ctx.entities.get(a) as Entity;
  const eb = sim.ctx.entities.get(b) as Entity;
  eb.pos = { ...ea.pos, x: ea.pos.x + 2 };
  sim.ctx.rebucket(eb);
  sim.tick();
  return { sim, a, b };
}

describe("duels inside the Smith's Heart", () => {
  afterEach(() => setLanguage('en'));

  it('refuses a challenge between two raiders in the raid', () => {
    const { sim, a, b } = twoInHeart();
    sim.duelRequest(b, a);
    const events = sim.tick();
    expect(errorsOf(events, a)).toContain(REFUSAL);
    expect(sim.ctx.duelInvites.has(b)).toBe(false);
  });

  it('refuses an acceptance made from inside the raid', () => {
    const { sim, a, b } = twoInHeart();
    // A challenge issued before either stepped in, then accepted inside.
    sim.ctx.duelInvites.set(b, { fromPid: a, expires: sim.ctx.time + 30 });
    sim.duelAccept(b);
    const events = sim.tick();
    expect(errorsOf(events, b)).toContain(REFUSAL);
    expect(sim.ctx.duels.size).toBe(0);
  });

  it('the client re-localizes the refusal with the raid name', async () => {
    expect(localizeErrorText(REFUSAL, DEPS)).toBe(REFUSAL);
    await ensureLocaleLoaded('zh_CN');
    setLanguage('zh_CN');
    const zh = localizeErrorText(REFUSAL, DEPS);
    expect(zh).not.toBe(REFUSAL);
    expect(zh).not.toContain('duel');
    // Nythraxis keeps its own shipped line (its sim_i18n arm), never this one.
    expect(localizeErrorText('You cannot duel in Nythraxis Raid Arena.', DEPS)).not.toContain(
      'Nythraxis Raid Arena',
    );
  });
});
