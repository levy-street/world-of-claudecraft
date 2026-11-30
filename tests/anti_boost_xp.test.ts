// The anti-boost kill XP rule (src/sim/progression/anti_boost_xp.ts): inside an
// instance, when the highest-level member sharing a kill is 5 or more levels
// above the mob (more than ANTI_BOOST_LEVEL_GAP), nobody in the group earns
// kill XP from it. A gap of 4 still pays, a solo player is exempt, quest
// credit still runs, and the group hears it once per run, localized client
// side through the sim_i18n matcher.
import { describe, expect, it, vi } from 'vitest';
import { BUILTIN_WORLD, DUNGEONS, MOBS } from '../src/sim/data';
import { enterDungeon } from '../src/sim/instances/dungeons';
import {
  ANTI_BOOST_LEVEL_GAP,
  antiBoostSuppressesKillXp,
  resolveAntiBoostKill,
} from '../src/sim/progression/anti_boost_xp';
import { type InstanceSlot, Sim } from '../src/sim/sim';
import { type Entity, mobXpValue, type SimEvent, type WorldContent } from '../src/sim/types';
import { ensureLocaleLoaded, setLanguage, t } from '../src/ui/i18n';
import { localizeSimText } from '../src/ui/sim_i18n';
import { localizeSystemText } from '../src/ui/system_text_i18n';

const WORLD: WorldContent = { ...BUILTIN_WORLD, camps: [], npcs: {}, groundObjects: [] };
const DUNGEON = 'hollow_crypt';
const NOTICE =
  'A group member is 5 or more levels above these enemies, so kills here give no experience.';

interface Run {
  sim: Sim;
  inst: InstanceSlot;
  pids: number[];
  events: SimEvent[];
}

function run(levels: readonly number[], seed = 77): Run {
  const sim = new Sim({
    seed,
    playerClass: 'warrior',
    noPlayer: true,
    world: WORLD,
    devCommands: true,
  });
  const pids = levels.map((_, i) => sim.addPlayer('warrior', `Booster${i}`));
  for (const pid of pids.slice(1)) {
    sim.partyInvite(pid, pids[0]);
    sim.partyAccept(pid);
  }
  for (const [i, level] of levels.entries()) sim.setPlayerLevel(level, pids[i]);
  for (const pid of pids) if (!enterDungeon(sim.ctx, DUNGEON, pid, true)) throw new Error('enter');
  const inst = sim.ctx.instances.find(
    (i) => i.dungeonId === DUNGEON && i.partyKey !== null,
  ) as InstanceSlot;
  sim.drainEvents();
  return { sim, inst, pids, events: sim.events };
}

// The nth plain (non-boss, non-elite) trash body the claim placed, pinned to a
// known level so the gap is exact whatever the content authors.
function trash(r: Run, nth: number, level: number): Entity {
  const spawns = DUNGEONS[DUNGEON].spawns;
  let seen = 0;
  for (let i = 0; i < spawns.length; i++) {
    const tmpl = MOBS[spawns[i].mobId];
    if (!tmpl || tmpl.boss || tmpl.elite || (tmpl.xpMult ?? 1) !== 1) continue;
    const mob = r.sim.ctx.entities.get(r.inst.mobIds[i]);
    if (!mob || mob.dead) continue;
    if (seen++ < nth) continue;
    mob.level = level;
    return mob;
  }
  throw new Error('no trash body');
}

function xpOf(r: Run, i: number): number {
  return r.sim.ctx.players.get(r.pids[i])?.counters.xpGained ?? 0;
}

function kill(r: Run, mob: Entity): void {
  r.sim.ctx.handleDeath(mob, r.sim.ctx.entities.get(r.pids[0]) as Entity);
}

function notices(r: Run, pid: number): SimEvent[] {
  return r.events.filter((ev) => ev.type === 'log' && ev.text === NOTICE && ev.pid === pid);
}

describe('anti-boost: the pure rule', () => {
  it('pins the gap to 4, so 5 or more levels above the mob suppresses', () => {
    expect(ANTI_BOOST_LEVEL_GAP).toBe(4);
    expect(antiBoostSuppressesKillXp(10, [10, 14])).toBe(false);
    expect(antiBoostSuppressesKillXp(10, [10, 15])).toBe(true);
    expect(antiBoostSuppressesKillXp(10, [20, 8, 9])).toBe(true);
    // The highest member decides, whatever the order.
    expect(antiBoostSuppressesKillXp(10, [15, 9])).toBe(true);
    expect(antiBoostSuppressesKillXp(10, [9, 15])).toBe(true);
  });

  it('never applies to a roster of one: a solo player boosts nobody', () => {
    expect(antiBoostSuppressesKillXp(10, [20])).toBe(false);
    expect(antiBoostSuppressesKillXp(10, [])).toBe(false);
  });

  it('never applies outside an instance (no claim, no delve run)', () => {
    const r = run([10, 20]);
    const mob = trash(r, 0, 10);
    const eligible = r.pids.map((pid) => r.sim.ctx.players.get(pid)!);
    expect(resolveAntiBoostKill(r.sim.ctx, mob, eligible, null, null)).toBe(false);
    expect(resolveAntiBoostKill(r.sim.ctx, mob, eligible, r.inst, null)).toBe(true);
  });
});

describe('anti-boost: kills inside a dungeon claim', () => {
  it('a gap of exactly 4 still pays both members their classic kill XP', () => {
    const r = run([10, 14]);
    kill(r, trash(r, 0, 10));
    expect(xpOf(r, 0)).toBeGreaterThan(0);
    expect(xpOf(r, 1)).toBeGreaterThan(0);
    expect(r.events.some((ev) => ev.type === 'log' && ev.text === NOTICE)).toBe(false);
  });

  it('a gap of 5 pays nobody, the low member included', () => {
    const r = run([10, 15]);
    // Sanity: the classic formula alone would have paid both of them.
    expect(mobXpValue(10, 10)).toBeGreaterThan(0);
    expect(mobXpValue(10, 15)).toBeGreaterThan(0);
    kill(r, trash(r, 0, 10));
    expect(xpOf(r, 0)).toBe(0);
    expect(xpOf(r, 1)).toBe(0);
  });

  it('the highest member decides even when the killer is the low one', () => {
    const r = run([8, 9, 20]);
    kill(r, trash(r, 0, 9));
    expect([xpOf(r, 0), xpOf(r, 1), xpOf(r, 2)]).toEqual([0, 0, 0]);
  });

  it('a solo player above the mob keeps classic level-difference XP', () => {
    const r = run([15]);
    kill(r, trash(r, 0, 10));
    expect(xpOf(r, 0)).toBe(mobXpValue(10, 15));
    expect(notices(r, r.pids[0])).toHaveLength(0);
  });

  it('quest kill credit still runs for every member while the XP is zero', () => {
    const r = run([10, 15]);
    const credited: number[] = [];
    const original = r.sim.ctx.onMobKilledForQuests.bind(r.sim.ctx);
    vi.spyOn(r.sim.ctx, 'onMobKilledForQuests').mockImplementation((mob, meta) => {
      credited.push(meta.entityId);
      original(mob, meta);
    });
    kill(r, trash(r, 0, 10));
    expect(credited.sort()).toEqual([...r.pids].sort());
    expect(xpOf(r, 0)).toBe(0);
    // Quest-reward and other non-kill XP is untouched by the rule.
    r.sim.ctx.grantXp(100, r.sim.ctx.players.get(r.pids[0])!);
    expect(xpOf(r, 0)).toBeGreaterThan(0);
  });

  it('tells each member once per run, not once per kill', () => {
    const r = run([10, 15]);
    kill(r, trash(r, 0, 10));
    kill(r, trash(r, 0, 10));
    kill(r, trash(r, 0, 10));
    for (const pid of r.pids) expect(notices(r, pid)).toHaveLength(1);
    expect(notices(r, r.pids[0])[0]).toMatchObject({ color: '#ffd100' });
  });

  it('a fresh claim of the slot is a new run and tells the group again', () => {
    const r = run([10, 15]);
    kill(r, trash(r, 0, 10));
    // Every claim spawns a fresh exit portal, even a same-tick Reset All
    // reclaim whose claimedAt is unchanged (instances/dungeons.ts), so the
    // latch keys on exitId. Same sim time, new exit: a new run.
    const claimedAt = r.inst.claimedAt;
    r.inst.exitId = (r.inst.exitId ?? 0) + 100_000;
    expect(r.inst.claimedAt).toBe(claimedAt);
    kill(r, trash(r, 0, 10));
    for (const pid of r.pids) expect(notices(r, pid)).toHaveLength(2);
  });

  it('is deterministic: the same seed and kills give the same XP and events', () => {
    const trace = () => {
      const r = run([10, 14, 16], 5);
      kill(r, trash(r, 0, 12));
      kill(r, trash(r, 0, 10));
      return {
        xp: r.pids.map((_, i) => xpOf(r, i)),
        notes: r.events.filter((ev) => ev.type === 'log').map((ev) => JSON.stringify(ev)),
      };
    };
    const a = trace();
    expect(trace()).toEqual(a);
    // Mob 12 vs top member 16: gap 4, paid. Mob 10 vs 16: gap 6, nobody.
    expect(a.xp.every((xp) => xp > 0)).toBe(true);
  });
});

describe('anti-boost: the notice localizes client side', () => {
  it('the sim English resolves to the catalog key with a formatted level count', async () => {
    await ensureLocaleLoaded('ru_RU');
    setLanguage('en');
    const text = NOTICE;
    expect(localizeSimText(text)).toBe(t('hudChrome.antiBoost.noKillXp', { levels: '5' }));
    // English round-trips byte-identical.
    expect(localizeSystemText(text)).toBe(text);
    setLanguage('ru_RU');
    expect(localizeSystemText(text)).toContain('5');
    expect(localizeSystemText(text)).not.toBe(text);
    setLanguage('en');
  });
});
