// Stages one boss mechanic in a live offline Sim and drives the practice raid
// through it tick by tick. Host-agnostic on purpose: the capture page runs it
// against the game's own Sim, the replay runs it against a bare one, so a clip
// and its behaviour fingerprint come from the same code.
//
// Raiders are moved through their normal movement input and act through the
// normal commands; only the staging before the clip places bodies directly.

import { equipBestInSlotForDev } from '../../src/sim/dev/bis_gear';
import { freeInstance, leaveDungeon } from '../../src/sim/instances/dungeons';
import { Rng } from '../../src/sim/rng';
import type { Sim } from '../../src/sim/sim';
import { DT, type Entity, type SimEvent } from '../../src/sim/types';
import type { ClipScenario, RaiderSpec, Spot } from './types';

export interface BossStaging {
  bossTemplateId: string;
  arenaId: string;
  /** Names the practice raid command reuses, in roster order. */
  botNames: readonly string[];
  raidCommands: (difficulty: string) => readonly string[];
  /** Park every mechanic the scene did not ask for. Runs every tick. */
  quiet: (boss: Entity, allowed: ReadonlySet<string>) => void;
}

interface Raider {
  spec: RaiderSpec;
  entity: Entity;
  goal: { x: number; z: number } | null;
  busy: boolean;
  targetId: number | null;
  /** The enemy a melee raider is running after. */
  chasing: Entity | null;
  nextCastTick: number;
}

const MELEE_REACH = 3.5;
const CAST_REACH = 27;
const ARRIVE = 0.45;
const CLIP_SEED = 0x5c11;
/** First tick number and entity id of every scene, clear of a booted world's own. */
const CLIP_START = 10_000_000;

export class ClipStage {
  readonly raiders = new Map<string, Raider>();
  readonly events: SimEvent[] = [];
  readonly allowed = new Set<string>();
  boss!: Entity;
  tank!: Entity;
  origin = { x: 0, z: 0 };
  /** Ticks since the clip clock started; negative before it. */
  tick = -1;
  private cueIndex = 0;
  private holdHp = 0;
  private tankGoal: { x: number; z: number } | null = null;
  /** Who the boss is on: the main tank until a raider's taunt takes him. */
  private holder: Entity | null = null;
  private readonly trace: string[] = [];

  constructor(
    readonly sim: Sim,
    readonly scenario: ClipScenario,
    readonly staging: BossStaging,
  ) {}

  get seconds(): number {
    return this.tick * DT;
  }

  /** Build the raid, pull the boss and run the setup. No frame is drawn here. */
  prepare(): void {
    const { sim, scenario, staging } = this;
    sim.rng = new Rng(CLIP_SEED);
    // Some mechanics place themselves by tick and entity id, not by the random
    // stream, so a scene starts from the same ones whatever ran before it.
    this.emptyWorldAround(new Set());
    sim.tickCount = CLIP_START;
    sim.nextId = CLIP_START;
    sim.setPlayerLevel(20);
    for (const [i, spec] of scenario.raiders.entries()) {
      const name = staging.botNames[i];
      const pid = sim.addPlayer(spec.cls, name, { bot: true });
      const meta = sim.players.get(pid);
      if (!meta) throw new Error(`no meta for ${name}`);
      meta.isDevBot = true;
    }
    for (const command of staging.raidCommands(scenario.difficulty)) this.say(command);
    const instance = sim.instances.find(
      (c) => c.dungeonId === staging.arenaId && c.partyKey === sim.ctx.instanceKeyFor(sim.playerId),
    );
    if (!instance) throw new Error(`${staging.arenaId} was not claimed`);
    this.origin = sim.ctx.instanceOriginOf(instance);
    this.emptyWorldAround(new Set([...instance.mobIds, ...instance.npcIds, ...instance.objectIds]));
    const boss = instance.mobIds
      .map((id) => sim.entities.get(id))
      .find((e) => e?.templateId === staging.bossTemplateId && !e.dead);
    if (!boss) throw new Error(`${staging.bossTemplateId} is missing`);
    this.boss = boss;
    this.tank = sim.player;
    this.tank.profilerInvulnerable = true;
    equipBestInSlotForDev(sim.ctx, this.tank.id);
    this.place(boss, scenario.bossAt);
    this.place(this.tank, scenario.tankAt);
    for (const [i, spec] of scenario.raiders.entries()) {
      const meta = [...sim.players.values()].find((m) => m.name === staging.botNames[i]);
      const entity = meta && sim.entities.get(meta.entityId);
      if (!meta || !entity) throw new Error(`${staging.botNames[i]} is missing`);
      equipBestInSlotForDev(sim.ctx, entity.id);
      this.place(entity, spec.at);
      this.faceTo(entity, boss.pos);
      this.raiders.set(spec.name, {
        spec,
        entity,
        goal: null,
        busy: true,
        targetId: null,
        chasing: null,
        nextCastTick: 0,
      });
    }
    this.faceTo(this.tank, boss.pos);
    this.faceTo(boss, this.tank.pos);
    boss.inCombat = true;
    boss.aiState = 'attack';
    boss.aggroTargetId = this.tank.id;
    this.advance(1);
    scenario.setup?.(this);
    // The setup may have jumped a phase; hold health where it landed so the
    // raid's own damage can never start the next one.
    this.holdHp = boss.hp;
    for (const r of this.raiders.values()) {
      this.place(r.entity, r.spec.at);
      this.faceTo(r.entity, boss.pos);
      r.busy = false;
    }
    this.place(boss, scenario.bossAt);
    this.place(this.tank, scenario.tankAt);
    this.advance(40);
    sim.rng = new Rng(CLIP_SEED);
    this.events.length = 0;
    let offset = 0;
    for (const r of this.raiders.values()) r.nextCastTick = 4 + 7 * offset++;
    this.tick = 0;
  }

  /** Put the world back so another scene can be staged in the same game. */
  strike(): void {
    const { sim } = this;
    const { player } = sim;
    // Every claim, not just the boss's room: a raid passes through others on
    // its way in. A scene that failed half way is struck the same way.
    for (const instance of sim.instances) {
      if (instance.partyKey !== null) freeInstance(sim.ctx, instance);
    }
    sim.stopAutoAttack(player.id);
    leaveDungeon(sim.ctx, player.id);
    for (const meta of [...sim.players.values()]) {
      if (meta.isDevBot) sim.removePlayer(meta.entityId);
    }
    player.auras = [];
    player.inCombat = false;
    player.targetId = null;
    player.cooldowns.clear();
    this.emptyWorldAround(new Set());
    // The next scene reuses entity ids: a bolt still in the air would find them.
    sim.ctx.pendingProjectiles = [];
    sim.ctx.delayedEvents = [];
    sim.ctx.groundAoEs.length = 0;
    sim.drainEvents();
  }

  /** Everybody a clip needs on screen from its first frame. */
  get cast(): Entity[] {
    return [this.boss, this.tank, ...[...this.raiders.values()].map((r) => r.entity)];
  }

  /** Advance the sim one tick; returns its events for the HUD to play. */
  step(): SimEvent[] {
    if (this.tick >= 0) {
      const { cues } = this.scenario;
      while (this.cueIndex < cues.length && cues[this.cueIndex].at <= this.seconds + 1e-6) {
        cues[this.cueIndex++].run(this);
      }
      this.scenario.track?.(this);
    }
    this.drive();
    const events = this.sim.tick();
    if (this.tick >= 0) {
      this.events.push(...events);
      this.record(events);
      this.tick++;
    }
    return events;
  }

  /**
   * Hash of what the scene shows: everything the boss does and where everyone
   * stands. Damage numbers stay out, a retuned hit looks the same on film.
   */
  fingerprint(): string {
    let hash = 0x811c9dc5;
    for (const line of this.trace) {
      for (let i = 0; i < line.length; i++) {
        hash = Math.imul(hash ^ line.charCodeAt(i), 0x01000193);
      }
      hash = Math.imul(hash ^ 10, 0x01000193);
    }
    return (hash >>> 0).toString(16).padStart(8, '0');
  }

  private record(events: readonly SimEvent[]): void {
    const who = (id: number | undefined | null): string => {
      if (id === this.boss.id) return 'boss';
      if (id === this.tank.id) return 'tank';
      return (typeof id === 'number' && this.nameOf(id)) || 'other';
    };
    for (const e of events) {
      if (!('sourceId' in e) || e.sourceId !== this.boss.id) continue;
      const target = 'targetId' in e ? who(e.targetId) : '';
      const what = [
        'ability' in e ? e.ability : '',
        'name' in e ? e.name : '',
        'fx' in e ? e.fx : '',
      ].join(',');
      this.trace.push(`${this.tick}|${e.type}|${target}|${what}`);
    }
    if (this.tick % 5) return;
    const spots = this.cast.map(
      (e) => `${(e.pos.x - this.origin.x).toFixed(1)},${(e.pos.z - this.origin.z).toFixed(1)}`,
    );
    this.trace.push(`${this.tick}|${spots.join(' ')}`);
  }

  /** The rest of the world shares the random stream, so the scene runs without it. */
  private emptyWorldAround(scene: ReadonlySet<number>): void {
    const { sim } = this;
    for (const e of [...sim.entities.values()]) {
      if (e.kind === 'player' || scene.has(e.id)) continue;
      sim.ctx.dropEntity(e.id);
    }
  }

  advance(ticks: number): void {
    for (let i = 0; i < ticks; i++) this.step();
  }

  /** Advance until `done`, or fail loudly: a setup that never lands is a bug. */
  advanceUntil(what: string, done: () => boolean, maxSeconds: number): void {
    for (let i = 0; i < maxSeconds / DT; i++) {
      if (done()) return;
      this.step();
    }
    throw new Error(`${this.scenario.id}: ${what} did not happen within ${maxSeconds} s`);
  }

  /** A dev command, spaced past the chat limiter. */
  say(command: string): void {
    const { hp } = this.boss ?? {};
    // The chat limiter would drop a command without a word.
    this.sim.ctx.chatTokens.delete(this.sim.playerId);
    this.sim.chat(command);
    // A phase trigger sets his health: hold him there from now on.
    if (this.holdHp > 0 && this.boss.hp !== hp) this.holdHp = this.boss.hp;
    this.sim.drainEvents().forEach((e) => {
      // The game reports some successes as error toasts; only a dev refusal counts.
      if (e.type === 'error' && e.text.startsWith('[dev]'))
        throw new Error(`${command}: ${e.text}`);
    });
  }

  raider(name: string): Entity {
    const r = this.raiders.get(name);
    if (!r) throw new Error(`${this.scenario.id}: no raider ${name}`);
    return r.entity;
  }

  nameOf(id: number): string | null {
    for (const [name, r] of this.raiders) if (r.entity.id === id) return name;
    return null;
  }

  local(spot: Spot): { x: number; z: number } {
    return { x: this.origin.x + spot[0], z: this.origin.z + spot[1] };
  }

  move(name: string, spot: Spot): void {
    this.moveToWorld(name, this.local(spot));
  }

  moveToWorld(name: string, goal: { x: number; z: number }): void {
    const r = this.raiders.get(name);
    if (!r) throw new Error(`${this.scenario.id}: no raider ${name}`);
    r.goal = goal;
    r.chasing = null;
  }

  moveTank(spot: Spot): void {
    this.tankGoal = this.local(spot);
  }

  /** Hold the boss's health at a fraction from now on (phase thresholds). */
  setBossHealth(fraction: number): void {
    this.boss.hp = Math.max(1, Math.floor(this.boss.maxHp * fraction));
    if (this.holdHp > 0) this.holdHp = this.boss.hp;
  }

  /** A raider takes the boss with a real taunt, then keeps him. */
  taunt(name: string): void {
    const r = this.raiders.get(name);
    if (!r) throw new Error(`${this.scenario.id}: no raider ${name}`);
    this.sim.targetEntity(this.boss.id, r.entity.id);
    this.sim.castAbility('taunt', r.entity.id);
    if (this.boss.aggroTargetId !== r.entity.id) {
      throw new Error(`${this.scenario.id}: ${name}'s taunt did not land`);
    }
    this.boss.threat.clear();
    this.holder = r.entity;
  }

  attack(name: string, targetId: number | null): void {
    const r = this.raiders.get(name);
    if (r) r.targetId = targetId;
  }

  /** Stop a raider's filler attacks (they are about to interact). */
  hold(name: string, busy = true): void {
    const r = this.raiders.get(name);
    if (r) r.busy = busy;
  }

  arrived(name: string): boolean {
    return this.raiders.get(name)?.goal === null;
  }

  /** Send every raider standing in (or near) a circle to the nearest clear ground. */
  leaveCircles(circles: readonly { x: number; z: number }[], radius: number): void {
    this.leaveArea((p) => circles.every((c) => Math.hypot(p.x - c.x, p.z - c.z) > radius + 1.5));
  }

  /** Send every raider who is not on `clear` ground to the nearest that is. */
  leaveArea(clear: (p: { x: number; z: number }) => boolean, withTank = false): void {
    const bodies = [...this.raiders].map(([name, r]) => ({ name, entity: r.entity }));
    for (const { name, entity } of withTank
      ? [...bodies, { name: '', entity: this.tank }]
      : bodies) {
      const { x, z } = entity.pos;
      if (clear({ x, z })) continue;
      const goal = nearestClear({ x, z }, clear);
      if (!goal) continue;
      if (name) this.moveToWorld(name, goal);
      else this.tankGoal = goal;
    }
  }

  /** Who the named boss ability has damaged so far in the clip. */
  hitBy(ability: string): string[] {
    const hit = this.events.flatMap((e) =>
      e.type === 'damage' && e.ability === ability
        ? [e.targetId === this.tank.id ? 'tank' : (this.nameOf(e.targetId) ?? '')]
        : [],
    );
    return [...new Set(hit)].filter(Boolean);
  }

  private place(e: Entity, spot: Spot): void {
    const at = this.local(spot);
    e.pos = this.sim.groundPos(at.x, at.z);
    e.prevPos = { ...e.pos };
    e.vx = e.vy = e.vz = 0;
    e.fallStartY = e.pos.y;
    this.sim.rebucket(e);
  }

  private faceTo(e: Entity, to: { x: number; z: number }): void {
    e.facing = Math.atan2(to.x - e.pos.x, to.z - e.pos.z);
    e.prevFacing = e.facing;
  }

  private drive(): void {
    const { sim, boss } = this;
    this.staging.quiet(boss, this.allowed);
    if (this.holdHp > 0) boss.hp = this.holdHp;
    boss.threat.set((this.holder ?? this.tank).id, 1e9);
    if (this.walk(this.tank, this.tankGoal)) this.tankGoal = null;
    if (!this.tankGoal && !this.tank.autoAttack && this.tick >= 0 && !this.holder) {
      sim.targetEntity(boss.id, this.tank.id);
      sim.startAutoAttack(this.tank.id);
    }
    for (const r of this.raiders.values()) {
      if (r.goal && r.chasing && !r.chasing.dead) {
        r.goal = { x: r.chasing.pos.x, z: r.chasing.pos.z };
      }
      if (this.walk(r.entity, r.goal)) r.goal = null;
      if (r.goal || r.busy || this.tick < r.nextCastTick || this.tick < 0) continue;
      this.fill(r);
    }
  }

  /** Steer by movement input. True once there. */
  private walk(e: Entity, goal: { x: number; z: number } | null): boolean {
    const meta = this.sim.players.get(e.id);
    if (!meta) return true;
    const far = goal !== null && Math.hypot(goal.x - e.pos.x, goal.z - e.pos.z) > ARRIVE;
    meta.moveInput.forward = far;
    if (goal && far) e.facing = Math.atan2(goal.x - e.pos.x, goal.z - e.pos.z);
    return goal !== null && !far;
  }

  private fill(r: Raider): void {
    const { sim } = this;
    const e = r.entity;
    if (e.auras.some((a) => a.kind === 'stun')) return;
    const chosen = r.targetId !== null ? sim.entities.get(r.targetId) : undefined;
    const target = chosen && !chosen.dead ? chosen : this.boss;
    e.facing = Math.atan2(target.pos.x - e.pos.x, target.pos.z - e.pos.z);
    e.resource = e.maxResource;
    if (e.targetId !== target.id) sim.targetEntity(target.id, e.id);
    const gap = Math.hypot(target.pos.x - e.pos.x, target.pos.z - e.pos.z);
    if (!r.spec.spell) {
      if (!e.autoAttack) sim.startAutoAttack(e.id);
      if (gap > MELEE_REACH && target !== this.boss) {
        r.goal = { x: target.pos.x, z: target.pos.z };
        r.chasing = target;
      }
      return;
    }
    if (gap > CAST_REACH) {
      const keep = (CAST_REACH - 3) / gap;
      r.goal = {
        x: target.pos.x + (e.pos.x - target.pos.x) * keep,
        z: target.pos.z + (e.pos.z - target.pos.z) * keep,
      };
      return;
    }
    const ready = (e.cooldowns.get(r.spec.spell) ?? 0) <= 0;
    if (e.castingAbility === null && e.gcdRemaining <= 0 && ready) {
      sim.castAbility(r.spec.spell, e.id);
      r.nextCastTick = this.tick + 10;
    }
  }
}

/** Nearest point that `clear` accepts, searched outward in rings. */
export function nearestClear(
  from: { x: number; z: number },
  clear: (p: { x: number; z: number }) => boolean,
): { x: number; z: number } | null {
  for (let r = 1; r <= 16; r += 0.5) {
    for (let a = 0; a < 24; a++) {
      const angle = (a / 24) * Math.PI * 2;
      const p = { x: from.x + Math.sin(angle) * r, z: from.z + Math.cos(angle) * r };
      if (clear(p)) return p;
    }
  }
  return null;
}
