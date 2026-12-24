// `/dev ignivar trigger <name>` and `/dev varkhul trigger <name>`: every
// trigger makes the live encounter cast the mechanic it names, refuses with a
// pointer when the fight is not there yet, and does nothing with dev commands
// switched off.

import { describe, expect, it } from 'vitest';
import { IGNIVAR_DEV_TRIGGERS } from '../src/sim/dev/ignivar_dev_mechanics';
import { VARKHUL_DEV_TRIGGERS } from '../src/sim/dev/varkhul_dev_mechanics';
import { VARKHUL_BOSS_ID } from '../src/sim/encounters/varkhul';
import { IGNIVAR_RAID_ARENA_ID, IGNIVAR_SECOND_WING_ID } from '../src/sim/ignivar_raid_ids';
import { Sim } from '../src/sim/sim';
import { type Entity, IGNIVAR_BOSS_ID, type SimEvent } from '../src/sim/types';
import { EMPTY_TEST_WORLD } from './sim_shared';

type BossName = 'ignivar' | 'varkhul';

const ROOM = { ignivar: IGNIVAR_RAID_ARENA_ID, varkhul: IGNIVAR_SECOND_WING_ID };
const TEMPLATE = { ignivar: IGNIVAR_BOSS_ID, varkhul: VARKHUL_BOSS_ID };

class Fight {
  readonly sim: Sim;
  readonly boss: Entity;
  private readonly log: SimEvent[] = [];

  constructor(
    readonly name: BossName,
    difficulty: 'normal' | 'heroic' = 'normal',
  ) {
    this.sim = new Sim({
      seed: 4711,
      playerClass: 'warrior',
      autoEquip: true,
      devCommands: true,
      world: EMPTY_TEST_WORLD,
    });
    this.sim.setPlayerLevel(20);
    if (name === 'ignivar') {
      this.sim.chat(`/dev dungeon ${ROOM.ignivar} ${difficulty}`);
      this.sim.chat('/dev ignivarraid');
    } else {
      this.sim.chat(`/dev varkhulraid ${difficulty}`);
    }
    this.sim.player.profilerInvulnerable = true;
    const instance = this.sim.instances.find(
      (c) =>
        c.dungeonId === ROOM[name] && c.partyKey === this.sim.ctx.instanceKeyFor(this.sim.playerId),
    );
    expect(instance?.difficulty).toBe(difficulty);
    const boss = instance?.mobIds
      .map((id) => this.sim.entities.get(id))
      .find((e) => e?.templateId === TEMPLATE[name]);
    if (!boss) throw new Error(`${name} is missing`);
    this.boss = boss;
  }

  pull(): this {
    const { sim, boss } = this;
    sim.player.pos = { ...boss.pos, z: boss.pos.z - 4 };
    sim.player.prevPos = { ...sim.player.pos };
    sim.rebucket(sim.player);
    boss.inCombat = true;
    boss.aiState = 'attack';
    boss.aggroTargetId = sim.playerId;
    boss.threat.set(sim.playerId, 1e9);
    this.run(1);
    this.quiet();
    return this;
  }

  /** Nothing on its own timer comes due, so whatever fires was triggered. */
  quiet(): void {
    const st = (this.boss.ignivar ?? this.boss.varkhul) as unknown as Record<string, number>;
    for (const key of Object.keys(st)) {
      if (
        /^(brand|forgeStrike|frontal|skyfire|meteor|forgeChains|rotatingRays|forgeWave|soak|makersBrand|cinderOrbs|forgestorm|sharedPyre|anvil|interceptBeam)Timer$/.test(
          key,
        )
      ) {
        st[key] = 900;
      }
    }
  }

  run(ticks: number): void {
    for (let i = 0; i < ticks; i++) this.log.push(...this.sim.tick());
  }

  until(done: () => boolean, seconds: number): void {
    for (let i = 0; i < seconds * 20 && !done(); i++) this.run(1);
    expect(done()).toBe(true);
  }

  /** Says the trigger past the chat limiter; returns the reply it got. */
  trigger(name: string, wait = 20): { refused: boolean; text: string } {
    this.run(wait);
    this.sim.drainEvents();
    this.sim.chat(`/dev ${this.name} trigger ${name}`);
    const events = this.sim.drainEvents();
    this.log.push(...events);
    const reply = events.find(
      (e) => (e.type === 'error' || e.type === 'log') && e.text.startsWith('[dev]'),
    );
    if (!reply || !('text' in reply)) throw new Error(`no reply to ${name}`);
    return { refused: reply.type === 'error', text: String(reply.text) };
  }

  fires(name: string): void {
    expect(this.trigger(name), name).toMatchObject({ refused: false });
    this.run(1);
  }

  refuses(name: string, why: RegExp, wait = 20): void {
    const reply = this.trigger(name, wait);
    expect(reply.refused, name).toBe(true);
    expect(reply.text).toMatch(why);
  }

  auras(id: string): number {
    return [...this.sim.players.keys()].filter((pid) =>
      this.sim.entities.get(pid)?.auras.some((a) => a.id === id),
    ).length;
  }
}

describe('/dev ignivar trigger', () => {
  it('casts each timed mechanic through the encounter', () => {
    const cases: Array<[string, (f: Fight) => boolean]> = [
      ['strike', (f) => f.auras('ignivar_molten_armor') > 0],
      ['brand', (f) => f.auras('ignivar_brand_of_the_pyre') > 0],
      ['torrent', (f) => f.boss.castingAbility === 'Searing Torrent'],
      ['rain', (f) => f.boss.castingAbility === 'Rain of Cinders'],
      ['meteors', (f) => (f.boss.ignivar?.meteorPoints.length ?? 0) > 0],
      ['rays', (f) => f.boss.castingAbility === 'Revolving Inferno'],
      ['wave', (f) => f.boss.castingAbility === 'Forge Wave'],
    ];
    const fight = new Fight('ignivar').pull();
    for (const [name, happened] of cases) {
      expect(happened(fight), `${name} before its trigger`).toBe(false);
      fight.fires(name);
      expect(happened(fight), name).toBe(true);
      fight.until(() => fight.boss.castingAbility === null, 15);
      fight.quiet();
    }
  });

  it('links the raid with Chains on Heroic only', () => {
    new Fight('ignivar').pull().refuses('chains', /Heroic only/);
    const heroic = new Fight('ignivar', 'heroic').pull();
    heroic.fires('chains');
    expect(heroic.auras('ignivar_forge_chains')).toBe(10);
  });

  it('walks the phases in order and says what is missing when asked too early', () => {
    const fight = new Fight('ignivar').pull();
    const st = fight.boss.ignivar!;
    fight.refuses('judgment', /needs Apocalypse finished/);
    fight.refuses('inferno', /needs Judgment finished/);
    fight.refuses('finish', /Nothing to finish/);
    fight.fires('apocalypse');
    expect(st.apocalypseCastRemaining).toBeGreaterThan(0);
    fight.refuses('apocalypse', /already started/);
    fight.fires('finish');
    expect(st.apocalypseResolved).toBe(true);
    expect(fight.sim.player.dead).toBe(false);
    fight.fires('judgment');
    fight.until(() => st.forgeJudgmentPhase === 'warning', 10);
    fight.refuses('strike', /Judgment is running/);
    fight.fires('finish');
    fight.run(2);
    expect(st.forgeJudgmentPhase).toBe('done');
    fight.fires('inferno');
    expect(st.lastInfernoTriggered).toBe(true);
    fight.refuses('wave', /stops once Last Inferno/);
    fight.quiet();
    st.finalFrontalTimer = 900;
    fight.fires('rain');
    expect(fight.boss.castingAbility).toBe('Rain of Cinders');
  });
});

describe('/dev varkhul trigger', () => {
  it('casts each timed mechanic through the encounter', () => {
    const cases: Array<[string, (f: Fight) => boolean]> = [
      ['brand', (f) => f.auras('varkhul_makers_brand') > 0],
      ['frontal', (f) => f.boss.varkhul?.majorAbility === 'frontal'],
      ['orbs', (f) => f.boss.varkhul?.majorAbility === 'cinderOrbs'],
      ['pyre', (f) => f.boss.varkhul?.majorAbility === 'sharedPyre'],
      ['forgestorm', (f) => f.boss.varkhul?.majorAbility === 'forgestorm'],
      ['ray', (f) => f.boss.varkhul?.majorAbility === 'interceptBeam'],
      ['anvil', (f) => f.boss.varkhul?.majorAbility === 'anvil'],
    ];
    const fight = new Fight('varkhul').pull();
    fight.until(() => fight.boss.varkhul?.engage.phase === 'done', 15);
    for (const [name, happened] of cases) {
      // Maker's Brand needs its target in reach, wherever the last one left him.
      fight.sim.player.pos = { ...fight.boss.pos, z: fight.boss.pos.z - 3 };
      fight.sim.rebucket(fight.sim.player);
      expect(happened(fight), `${name} before its trigger`).toBe(false);
      fight.fires(name);
      expect(happened(fight), name).toBe(true);
      fight.until(() => fight.boss.varkhul?.majorAbility === 'none', 30);
      fight.quiet();
    }
  });

  it.each(['normal', 'heroic'] as const)('walks the phases in order on %s', (difficulty) => {
    const fight = new Fight('varkhul', difficulty).pull();
    const st = fight.boss.varkhul!;
    fight.until(() => st.engage.phase === 'done', 15);
    fight.refuses('finale', /needs the Assembly finished/);
    fight.refuses('finish', /Nothing to finish/);
    fight.fires('beam');
    expect(st.forgeBeamWindow).toBe('teaching_left');
    fight.refuses('beam', /already up/);
    fight.fires('assembly');
    fight.until(() => st.assemblyPhase === 'adds', 15);
    fight.refuses('orbs', /Assembly is running/);
    fight.until(() => st.assemblyAddIds.length > 0, 10);
    fight.fires('finish');
    expect(st.assemblyPhase).toBe('stunned');
    fight.fires('finish');
    expect(st.assemblyPhase).toBe('done');
    fight.quiet();
    fight.fires('beam');
    expect(st.forgeBeamWindow).toMatch(/^pressure_/);
    fight.fires('finale');
    expect(st.masterpieceTriggered).toBe(true);
    st.forgeBeamWindow = 'idle';
    fight.refuses('beam', difficulty === 'heroic' ? /Worldfire leaves only/ : /finale has started/);
    if (difficulty === 'heroic') fight.refuses('orbs', /Worldfire leaves only/);
  });
});

describe('both raid trigger commands', () => {
  it.each(['ignivar', 'varkhul'] as const)('%s: explains itself and waits for the pull', (name) => {
    const fight = new Fight(name);
    // No tick in between: the practice raid stands close enough to pull Varkhul.
    fight.refuses('dance', new RegExp(`Usage: /dev ${name} trigger <`), 0);
    fight.refuses('brand', /^\[dev\] Pull /, 0);
    fight.refuses('finish', /^\[dev\] Pull /, 0);
    const outside = new Sim({
      seed: 1,
      playerClass: 'warrior',
      devCommands: true,
      world: EMPTY_TEST_WORLD,
    });
    outside.chat(`/dev ${name} trigger brand`);
    expect(outside.drainEvents()).toContainEqual(
      expect.objectContaining({ type: 'error', text: expect.stringMatching(/^\[dev\] Go to /) }),
    );
  });

  it.each(['ignivar', 'varkhul'] as const)('%s: does nothing with dev commands off', (name) => {
    const fight = new Fight(name).pull();
    const before = JSON.stringify(fight.boss.ignivar ?? fight.boss.varkhul);
    const hp = fight.boss.hp;
    Object.defineProperty(fight.sim.ctx, 'devCommands', { get: () => false, configurable: true });
    for (const trigger of name === 'ignivar' ? IGNIVAR_DEV_TRIGGERS : VARKHUL_DEV_TRIGGERS) {
      // Without a fresh allowance the chat limiter drops most of these unseen.
      fight.sim.ctx.chatTokens.delete(fight.sim.playerId);
      fight.sim.chat(`/dev ${name} trigger ${trigger}`);
    }
    const said = fight.sim.drainEvents().flatMap((e) => ('text' in e ? [String(e.text)] : []));
    expect(said.filter((text) => /^\[dev\]|too quickly/.test(text))).toEqual([]);
    expect(JSON.stringify(fight.boss.ignivar ?? fight.boss.varkhul)).toBe(before);
    expect(fight.boss.hp).toBe(hp);
  });
});
