// Run with pnpm exec tsx scripts/voidsong_balance.ts. Fixed level-20 rotations,
// changing only the weapon within a spec. These are simulated loadout comparisons,
// not predictions of raid output. The healer fixture is limited by incoming damage.
import { defaultBuild } from '../src/sim/content/talents';
import { BUILTIN_WORLD, MOBS } from '../src/sim/data';
import { equipBestInSlotForDev } from '../src/sim/dev/bis_gear';
import { createMob } from '../src/sim/entity';
import { Sim } from '../src/sim/sim';
import { ECHO_NAME, VOIDSONG_ID } from '../src/sim/voidsong';
import {
  OWNED_CLASS_RAID_SCENARIOS,
  runOwnedClassDpsProbe,
  runOwnedHealerProbe,
} from './owned_class_balance_probe';
import {
  runWarlockBalanceProbe,
  WARLOCK_FULL_BIS_GEAR,
  WARLOCK_HEROIC_NYTHRAXIS_SCENARIO,
} from './warlock_balance_probe';

const seeds = [29910, 29911, 29912, 29913, 29914];
const legendaries = ['heroic_deathless_heartwood', VOIDSONG_ID];
const healerWeapons = [...legendaries, 'springtouched_crozier'];
const casterWeapons = [...legendaries, 'wand_of_quenched_sparks'];
const mean = (values: number[]) =>
  Number((values.reduce((a, b) => a + b, 0) / values.length).toFixed(1));

function loadout(mainhand: string, healer: boolean, highDemand = false) {
  return (sim: Sim) => {
    // Isolate the actors as in the Warlock probe. The fixture adds its targets later.
    for (const entity of [...sim.entities.values()]) {
      if (entity.id !== sim.playerId) sim.ctx.dropEntity(entity.id);
    }
    const offhand = healer ? 'orb_of_the_last_spring' : 'heroic_wraithfire_orb';
    const equipment = sim.players.get(sim.playerId)?.equipment;
    for (const slot of ['mainhand', 'offhand'] as const) {
      const id = slot === 'mainhand' ? mainhand : offhand;
      if (equipment?.[slot] === id) continue;
      sim.addItem(id, 1);
      sim.equipItemToSlot(id, slot);
      if (sim.players.get(sim.playerId)?.equipment[slot] !== id)
        throw new Error(`Cannot equip ${id}`);
    }
    sim.player.resource = sim.player.maxResource;
    if (healer) {
      // The normal healing probe uses an inert dummy and would leave the healer
      // out of combat. Keep them on a stunned mob's hate table without adding damage.
      const mob = createMob(sim.ctx.nextId++, MOBS.forest_wolf, 20, sim.groundPos(720, -10));
      sim.ctx.addEntity(mob);
      sim.ctx.enterCombat(sim.player, mob);
      if (highDemand) {
        // A second pass with three deep wounds isolates throughput when the
        // normal fixture tops everyone off. Leave actual mana and casts alone.
        const tick = sim.tick.bind(sim);
        sim.tick = () => {
          const events = tick();
          // Hold three wounds open under sustained pressure. Keep actual HP
          // limits and rotate the most injured target every five seconds.
          for (const ally of sim.entities.values()) {
            if (ally.kind !== 'player' || ally.id === sim.playerId) continue;
            const fraction = 0.35 + ((ally.id + Math.floor(sim.tickCount / 100)) % 3) * 0.1;
            ally.hp = Math.min(ally.hp, Math.round(ally.maxHp * fraction));
          }
          return events;
        };
      }
      mob.auras.push({
        id: 'bench_stun',
        kind: 'stun',
        school: 'physical',
        name: 'Stun',
        duration: 65,
        remaining: 65,
        sourceId: sim.playerId,
        value: 0,
      });
    }
  };
}

console.log('Three injured allies, 60 seconds. Echo and Lifebloom are included in effective HPS.');
for (const spec of ['benison', 'spiritmend', 'groveheart', 'doctrine'] as const) {
  for (const mainhand of healerWeapons) {
    const measure = (highDemand: boolean) =>
      seeds.map((seed) =>
        runOwnedHealerProbe(
          spec,
          3,
          seed,
          'voidsong',
          undefined,
          60,
          loadout(mainhand, true, highDemand),
        ),
      );
    const runs = measure(false);
    const deep = measure(true);
    const sourceHps = (name: string, results = runs) =>
      mean(results.map((r) => (r.healingBySource[name] ?? 0) / r.seconds));
    console.log(spec, mainhand, {
      effectiveHps: mean(runs.map((r) => r.hps)),
      highDemandHps: mean(deep.map((r) => r.hps)),
      echoHps: sourceHps(ECHO_NAME),
      highDemandEchoHps: sourceHps(ECHO_NAME, deep),
      lifebloomHps: sourceHps('Lifebloom'),
      highDemandLifebloomHps: sourceHps('Lifebloom', deep),
    });
  }
}

console.log('Single level-22 target, 120 seconds. Average DPS.');
for (const spec of ['vespers', 'thundercall', 'moongrove', 'destruction'] as const) {
  for (const mainhand of casterWeapons) {
    const runs = seeds.map((seed) =>
      spec === 'destruction'
        ? runWarlockBalanceProbe(spec, seed, 120, {
            ...WARLOCK_HEROIC_NYTHRAXIS_SCENARIO,
            isolated: true,
            equipment: { ...WARLOCK_FULL_BIS_GEAR, mainhand },
          })
        : runOwnedClassDpsProbe(
            spec,
            OWNED_CLASS_RAID_SCENARIOS[0],
            seed,
            'voidsong',
            undefined,
            'pbe',
            loadout(mainhand, false),
          ),
    );
    console.log(spec, mainhand, mean(runs.map((r) => r.dps)));
  }
}

// The owned-class probe lacks mage and paladin rotations. Use the frozen
// parse kits and simple priorities for these comparisons, under high demand.
function supplement(spec: 'arcane' | 'holy' | 'fire', weapon: string, seed: number) {
  const healer = spec !== 'fire';
  const playerClass = spec === 'holy' ? 'paladin' : 'mage';
  const sim = new Sim({
    playerClass,
    seed,
    autoEquip: false,
    world: { ...BUILTIN_WORLD, camps: [], npcs: {}, groundObjects: [] },
  });
  sim.setPlayerLevel(20);
  if (!sim.applyTalents({ ...defaultBuild(playerClass), spec })) throw new Error(spec);
  const p = sim.player;
  if (!equipBestInSlotForDev(sim.ctx, p.id, spec)) throw new Error(spec);
  const place = (id: number, x: number) => {
    const actor = sim.entities.get(id);
    if (!actor) throw new Error(`Missing actor ${id}`);
    actor.pos = sim.groundPos(x, 0);
    actor.prevPos = { ...actor.pos };
    sim.rebucket(actor);
    return actor;
  };
  place(p.id, 720);
  loadout(weapon, healer, healer)(sim);
  const allies = healer
    ? [722, 724, 726].map((x, i) => {
        const id = sim.addPlayer('warrior', `Patient${i}`);
        sim.setPlayerLevel(20, id);
        sim.partyInvite(id, p.id);
        sim.partyAccept(id);
        return place(id, x);
      })
    : [];
  const enemy = createMob(sim.ctx.nextId++, MOBS.training_dummy, 22, sim.groundPos(720, 18));
  enemy.maxHp = enemy.hp = 1000000;
  sim.ctx.addEntity(enemy);
  const seconds = healer ? 60 : 120;
  let total = 0;
  let echo = 0;
  for (let i = 0; i < seconds * 20; i++) {
    if (!p.castingAbility && p.gcdRemaining <= 0) {
      const target = healer ? allies[1 + (Math.floor(i / 100) % 2)] : enemy;
      p.targetId = i === 0 && spec === 'holy' ? allies[0].id : target.id;
      p.facing = Math.atan2(target.pos.x - p.pos.x, target.pos.z - p.pos.z);
      const priority =
        spec === 'holy'
          ? [i === 0 ? 'beacon_of_light' : 'radiant_chorus', 'dawns_embrace', 'holy_light']
          : spec === 'arcane'
            ? ['temporal_cascade', 'temporal_mend']
            : [p.auras.some((a) => a.id === 'hot_streak') ? 'pyroblast' : 'fire_blast', 'fireball'];
      for (const spell of priority) {
        sim.castAbility(spell);
        if (p.castingAbility || p.gcdRemaining > 0) break;
      }
    }
    for (const ev of sim.tick()) {
      if (ev.type !== (healer ? 'heal2' : 'damage') || ev.sourceId !== p.id) continue;
      total += ev.amount;
      if (ev.ability === ECHO_NAME) echo += ev.amount;
    }
  }
  if (!total) throw new Error(`No output for ${spec}`);
  return { rate: total / seconds, echo: echo / seconds };
}
for (const spec of ['holy', 'arcane', 'fire'] as const) {
  for (const weapon of spec === 'fire' ? casterWeapons : healerWeapons) {
    const runs = seeds.map((seed) => supplement(spec, weapon, seed));
    console.log(
      spec,
      weapon,
      spec === 'fire' ? 'DPS' : 'high demand HPS',
      mean(runs.map((r) => r.rate)),
      'Echo HPS',
      mean(runs.map((r) => r.echo)),
    );
  }
}
