// Parity scenarios: deterministic, seed-pinned drives that exercise the sim's
// behavior so that any future extraction is checked against a committed golden.
//
// Coverage matrix (every item is mandatory per the S0a brief):
//  - multiple classes:        warrior / mage / rogue / hunter / warlock / paladin
//  - meleeSwing weaponStrike:  heroic_strike (warrior), sinister_strike (rogue)
//  - auto-attack + mobSwing:   solo_warrior (mob swings back)
//  - frost proc draw order:    frost_proc_orb (Frostglobe pulses + one proc-producing frostbolt)
//  - frenzy + on-hit affix:    affix_mob (old_greyjaw frenzyOnHit + ridge_stalker bleed)
//  - mob-swing affix cascade:  mob_swing_affixes (stun/venom/silence/rampage + friendly-pet short-circuit, M3)
//  - pets:                     hunter_pet (updateRangedPetAttack), warlock_pet (mobSwing pet arm + applyTaunt)
//  - ground-AoE:               paladin_consecration (updateGroundAoEs first + pulseGroundAoE both callers)
//  - arena + fiesta:           arena_1v1, fiesta
//  - delve + lockpick:         delve_lockpick
//  - loot roll:                solo_warrior (death->rollLoot), party_loot (need/greed)
//  - loot distribution (L1):   l1_loot_distribution (fair-split remainder draw, need/greed/pass, personal/looter-takes-all)
//  - master loot:              master_loot (assign direct/duplicate-pid/convert, tie-break draw)
//
// All drives are MOVE-safe: they only call public Sim methods + the documented
// internal plumbing the existing tests use (createMob/addEntity, dealDamage,
// mobSwing, spawnDelveModule), never reaching into not-yet-extracted internals
// in a way the sim itself does not already expose.

import { supportHeightAt } from '../../src/sim/colliders';
import { CORPSE_DURATION } from '../../src/sim/combat/damage';
import { RIFT_ESSENCE_ITEM_ID } from '../../src/sim/content/rift/items';
import {
  arenaOrigin,
  DELVES,
  DUNGEON_X_THRESHOLD,
  DUNGEONS,
  GATHER_NODES,
  instanceOrigin,
  LAKE,
  MOBS,
  PROPS,
  QUESTS,
  STATIONS,
  WORLD_QUESTS_BY_ID,
} from '../../src/sim/data';
import { EASTBROOK_LAYOUT } from '../../src/sim/eastbrook_layout';
import {
  IGNIVAR_BRAND_AURA_ID,
  IGNIVAR_ROTATING_RAYS_ANGULAR_SPEED,
} from '../../src/sim/encounters/ignivar';
import { VARKHUL_FORGESTORM_CAST_ID } from '../../src/sim/encounters/varkhul';
import { createMob } from '../../src/sim/entity';
import type { DelayedEvent } from '../../src/sim/entity_roster';
import {
  IGNIVAR_RAID_ARENA_ID,
  IGNIVAR_SECOND_WING_ID,
  VARKHUL_BOSS_ID,
} from '../../src/sim/ignivar_raid_ids';
import { enterDungeon } from '../../src/sim/instances/dungeons';
import { solveLockActions } from '../../src/sim/lockpick';
import {
  grantAwardedLootItem,
  killSnapshotEligibility,
  type PendingLootRoll,
  rollLoot,
} from '../../src/sim/loot/loot_roll';
import { RIFT_MECHANIC_SPACING_SEC } from '../../src/sim/mob/mechanic_spacing';
import {
  NYTHRAXIS_BONE_SPIKE_HITS_NORMAL,
  NYTHRAXIS_BONE_SPIKE_ID,
} from '../../src/sim/nythraxis_bone_spike';
import { NYTHRAXIS_GRAVE_ERUPTION_TELEGRAPH_SECONDS } from '../../src/sim/nythraxis_grave_eruption';
import { PLAYER_BODY_RADIUS } from '../../src/sim/pathfind';
import type { PlotState } from '../../src/sim/professions/farm_projection';
import { convertHusks, harvestCrop, plantCrop } from '../../src/sim/professions/farming';

// The 41-tick window the farming session used to spend riding out the plant
// flavor cast (2 sec at DT plus one). The cast was retired by the farming-tools
// report (planting is instant), but every "ride out the cast" beat below keeps
// its window so the scenario's tick timeline, and every snapshot's tick, stays
// exactly where the golden was minted.
const FARM_PLANT_WINDOW_TICKS = 41;

import { startFishing } from '../../src/sim/professions/fishing';
import { gatherCastDurationSec, gatherNodeById } from '../../src/sim/professions/gathering';
import {
  PERFECTING_ATTEMPT_COST,
  PERFECTING_SKILL_REQ,
} from '../../src/sim/professions/perfecting';
import { stationsOfType } from '../../src/sim/professions/stations';
import { spawnNaturalRiftPortal } from '../../src/sim/rift/portals';
import { riftRankForBaseLevel } from '../../src/sim/rift/ranks';
import { riftRankedEssenceChances } from '../../src/sim/rift/rift_essence_drop';
import { type ArenaMatch, type PlayerMeta, Sim } from '../../src/sim/sim';
import { ARENA_MIN_LEVEL } from '../../src/sim/social/arena';
import { addThreat } from '../../src/sim/threat';
import {
  type Aura,
  CAST_QUEUE_WINDOW_SEC,
  type DelveRun,
  DT,
  dist2d,
  type Entity,
  FISHING_CAST_ID,
  IGNIVAR_BOSS_ID,
  MAX_LEVEL,
  NYTHRAXIS_ADD_ID,
  NYTHRAXIS_BOSS_ID,
  type NythraxisEncounterState,
  PLAYER_INTEREST_DROP_RADIUS,
  PRESTIGE_XP_PER_RANK,
  SISTER_NHALIA_BOSS_ID,
  type SimEvent,
  xpForLevel,
} from '../../src/sim/types';
import { groundHeight, terrainHeight } from '../../src/sim/world';
import { resolveWorldQuestMatch3Level } from '../../src/sim/world_quest_daily_levels';
import { WORLD_QUEST_DELIVERY_AURA_ID } from '../../src/sim/world_quest_delivery';
import { applyWorldQuestMatch3Move } from '../../src/sim/world_quest_match3';
import {
  onMobKilledForWorldQuests,
  onNodeGatheredForWorldQuests,
  updateWorldQuests,
} from '../../src/sim/world_quests';
import { WORLD_SEED } from '../../src/sim/world_seed';
import { runCraft } from '../helpers/enchant_family_cast';
import { OPEN_FIELD } from '../helpers/open_field';
import type { Recorder, Scenario } from './record';

// ----- shared helpers ---------------------------------------------------------

type AnyEntity = Entity & { nythraxis?: NythraxisEncounterState };
const FRESH_CORPSE_TIMER = 60;

interface SimPrivateHarness {
  completeTame(player: Entity, target: Entity): void;
  stowPetForDelve(pid: number): void;
  restorePetFromDelveStash(pid: number): void;
  summonPet(owner: Entity, templateId: string): void;
  fiestaOpenWave(match: ArenaMatch): void;
  spawnDelveModule(run: DelveRun): void;
  pendingLootRolls: Map<number, PendingLootRoll>;
  delayedEvents: DelayedEvent[];
  dealDamage(
    source: Entity,
    target: Entity,
    amount: number,
    crit: boolean,
    school: string,
    ability: string | null,
    kind?: 'hit' | 'miss' | 'dodge' | 'parry' | 'block' | 'resist',
    noRage?: boolean,
  ): void;
  applyHeal(source: Entity, target: Entity, amount: number, ability: string): void;
  updateMob(mob: Entity): void;
  updateMobTarget(mob: Entity): void;
  retargetMob(mob: Entity): void;
}

type AnySim = Sim;

function asHarness(sim: Sim): SimPrivateHarness {
  return sim as unknown as SimPrivateHarness;
}

// Combat-only fixtures need a deterministic patch that does not overlap a town
// landmark. This south-field anchor keeps their authored relative spacing while
// decoupling the scenarios from Eastbrook's southeast civic lot.
const EASTBROOK_PARITY_OPEN_FIELD = { x: 2, z: -21 } as const;

// Move an entity to (x,z) on the terrain and keep the spatial grid consistent —
// the same idiom every existing scenario test uses.
function teleport(sim: AnySim, e: AnyEntity, x: number, z: number): void {
  e.pos.x = x;
  e.pos.z = z;
  e.pos.y = terrainHeight(x, z, sim.cfg.seed);
  e.prevPos = { ...e.pos };
  e.vx = 0;
  e.vy = 0;
  e.vz = 0;
  e.onGround = true;
  e.fallStartY = e.pos.y;
  sim.rebucket(e);
}

function requireValue<T>(value: T | null | undefined, context: string): T {
  if (value == null) throw new Error(`${context} was not available`);
  return value;
}

function requireEntity(sim: AnySim, id: number, context: string): AnyEntity {
  return requireValue(sim.entities.get(id), context) as AnyEntity;
}

// Stand an entity exactly on a gather node, addressed by ID, with the position
// read from content instead of copied into a literal here.
//
// The literal is what rotted: professions_gather_fine shipped its stand point
// as `teleport(sim, p, 48, 352)` and went quiet when the v0.32.0 merge moved
// ore_mirefen_t2 to (36, 350). harvestNode gates on INTERACT_RANGE (5 yd), so a
// 12.2 yd stale stand point turned that scenario's entire fine-grade arm into a
// "Too far away." denial, which the golden faithfully recorded (0 draws where 2
// belonged) and no assertion watched. Deriving the position still moves the
// golden when content moves, since position is sampled, and that is the gate
// doing its job; what it buys is that the HARVEST stays a harvest.
function standOnNode(sim: AnySim, e: AnyEntity, nodeId: string): void {
  const node = gatherNodeById(nodeId);
  if (!node) throw new Error(`parity scenario: no gather node ${nodeId}`);
  teleport(sim, e, node.pos.x, node.pos.z);
}

// Spawn a mob from a template key and register it (entities + spatial grid),
// allocating a fresh id from nextId so it never collides with ctor spawns.
function spawnMob(
  sim: AnySim,
  key: string,
  level: number,
  x: number,
  y: number,
  z: number,
): AnyEntity {
  const mob = createMob(sim.nextId++, MOBS[key], level, { x, y, z }) as AnyEntity;
  sim.addEntity(mob);
  return mob;
}

// Face `e` toward `target` (sim uses atan2(dx, dz), 0 = +Z).
function face(e: AnyEntity, target: AnyEntity): void {
  e.facing = Math.atan2(target.pos.x - e.pos.x, target.pos.z - e.pos.z);
}

// Make an entity a damage sponge so a scenario can run long enough to fire its
// target path repeatedly without anyone dying early.
function beef(e: AnyEntity, hp = 50000): void {
  e.maxHp = hp;
  e.hp = hp;
}

// Aggro `mob` onto `target` so the mob's tick AI drives real mobSwing calls.
function aggroOnto(mob: AnyEntity, target: AnyEntity): void {
  mob.hostile = true;
  mob.aiState = 'attack';
  mob.aggroTargetId = target.id;
  mob.targetId = target.id;
}

const lethal = (sim: AnySim, src: AnyEntity | null, target: AnyEntity): void => {
  sim.dealDamage(src, target, target.maxHp + 1000, false, 'physical', null, 'hit', true);
};

// ----- scenarios --------------------------------------------------------------

// Warrior: auto-attack + heroic_strike (the castAbility -> meleeSwing weaponStrike
// entry) against a mob that swings back (base mobSwing), then a lethal blow that
// runs the death -> rollLoot path.
function soloWarrior(): Scenario {
  return {
    name: 'solo_warrior',
    coverage: [
      'class:warrior',
      'meleeSwing weaponStrike (heroic_strike via castAbility ~3736)',
      'player auto-attack (C5)',
      'base mobSwing (mob swings the player)',
      'rollLoot via mob death (L1, ~5876/6036)',
    ],
    build: () => new Sim({ seed: 1001, playerClass: 'warrior', autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      sim.setPlayerLevel(10);
      const p = sim.player as AnyEntity;
      beef(p);
      const mob = spawnMob(sim, 'forest_wolf', 2, p.pos.x + 2, p.pos.y, p.pos.z);
      beef(mob, 6000);
      rec.track(mob.id);
      teleport(sim, p, mob.pos.x - 1.5, mob.pos.z);
      face(p, mob);
      sim.targetEntity(mob.id);
      aggroOnto(mob, p);
      sim.startAutoAttack();
      for (let round = 0; round < 6; round++) {
        p.resource = p.maxResource; // keep rage for heroic_strike
        if (p.gcdRemaining <= 0 && !p.castingAbility) sim.castAbility('heroic_strike');
        rec.tick(12);
        face(p, mob);
      }
      // Death -> credit -> rollLoot.
      mob.hp = mob.maxHp;
      lethal(sim, p, mob);
      rec.snapshot('kill');
      rec.tick(4);
    },
  };
}

// Mage: the casting lifecycle (cast time -> effect dispatch -> spell damage)
// driven by repeated fireball/frostbolt at a ranged target.
function soloMage(): Scenario {
  return {
    name: 'solo_mage',
    coverage: [
      'class:mage (caster)',
      'casting lifecycle (C4a)',
      'effect dispatch + spell damage (C4b/C1)',
    ],
    build: () => new Sim({ seed: 1002, playerClass: 'mage', autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      sim.setPlayerLevel(10);
      const p = sim.player as AnyEntity;
      beef(p);
      teleport(sim, p, OPEN_FIELD.x, OPEN_FIELD.z);
      const mob = spawnMob(sim, 'forest_wolf', 5, p.pos.x, p.pos.y, p.pos.z + 18);
      beef(mob, 9000);
      rec.track(mob.id);
      face(p, mob);
      sim.targetEntity(mob.id);
      const spells = ['fireball', 'frostbolt'];
      for (let round = 0; round < 8; round++) {
        p.resource = p.maxResource; // mana
        if (p.gcdRemaining <= 0 && !p.castingAbility)
          sim.castAbility(spells[round % spells.length]);
        rec.tick(16);
        face(p, mob);
      }
    },
  };
}

// Committed-Frost draw coverage: Frostglobe reaches its pulse damage and Icicle
// path, then the seed-pinned Rimelance impact grants both random procs. The
// shared-rng digest therefore catches either proc draw moving or disappearing.
function frostProcOrb(): Scenario {
  return {
    name: 'frost_proc_orb',
    coverage: [
      'class:mage (committed frost)',
      'Frostglobe pulse damage + Icicle generation',
      'Fingers of Frost proc draw from frostbolt',
      'Brain Freeze proc draw from frostbolt',
    ],
    build: () => new Sim({ seed: 43, playerClass: 'mage', autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      sim.setPlayerLevel(20);
      sim.setSpec('frost');
      const p = sim.player as AnyEntity;
      const mob = spawnMob(sim, 'training_dummy', 20, p.pos.x, p.pos.y, p.pos.z + 4);
      beef(mob, 500000);
      mob.aiState = 'idle';
      rec.track(mob.id);
      face(p, mob);
      sim.targetEntity(mob.id);

      p.resource = p.maxResource;
      sim.castAbility('frozen_orb');
      rec.tick(30);

      p.gcdRemaining = 0;
      p.resource = p.maxResource;
      sim.castAbility('frostbolt');
      for (let tick = 0; tick < 100; tick++) {
        const events = rec.tick(1);
        if (p.auras.some((aura) => aura.kind === 'fingers_of_frost')) {
          rec.notes.sawFingersOfFrost = true;
        }
        if (p.auras.some((aura) => aura.kind === 'brain_freeze')) {
          rec.notes.sawBrainFreeze = true;
        }
        if (events.some((event) => event.type === 'damage' && event.ability === 'Rimelance')) {
          break;
        }
      }
      rec.snapshot('frost-procs');
    },
  };
}

// Rogue: sinister_strike (another castAbility -> meleeSwing weaponStrike entry)
// building combo points.
function soloRogue(): Scenario {
  return {
    name: 'solo_rogue',
    coverage: [
      'class:rogue',
      'meleeSwing weaponStrike (sinister_strike via castAbility ~3736)',
      'combo points',
    ],
    build: () => new Sim({ seed: 1003, playerClass: 'rogue', autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      sim.setPlayerLevel(10);
      const p = sim.player as AnyEntity;
      beef(p);
      const mob = spawnMob(sim, 'forest_wolf', 5, p.pos.x + 2, p.pos.y, p.pos.z);
      beef(mob, 9000);
      rec.track(mob.id);
      teleport(sim, p, mob.pos.x - 1.5, mob.pos.z);
      face(p, mob);
      sim.targetEntity(mob.id);
      aggroOnto(mob, p);
      sim.startAutoAttack();
      for (let round = 0; round < 6; round++) {
        p.resource = p.maxResource; // energy
        if (p.gcdRemaining <= 0 && !p.castingAbility) sim.castAbility('sinister_strike');
        rec.tick(12);
        face(p, mob);
      }
    },
  };
}

// Frenzy + on-hit affix cascade: the player hits old_greyjaw (frenzyOnHit ->
// blood_frenzy buff) while ridge_stalker swings the player (bleed on-hit affix).
// Both procs are forced deterministically by pinning the affix chance to 1 (which
// still draws rng through the real path, so the draw log stays meaningful) and
// restored afterward so the shared MOBS table is left untouched.
function affixMob(): Scenario {
  return {
    name: 'affix_mob',
    coverage: [
      'frenzyOnHit (old_greyjaw -> blood_frenzy)',
      'on-hit affix cascade via mobSwing (ridge_stalker bleed, ~7070/7100)',
      'applyTaunt player-cast arm (taunt ability, ~4279)',
      'class:warrior',
    ],
    build: () => new Sim({ seed: 1004, playerClass: 'warrior', autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      sim.setPlayerLevel(13);
      const p = sim.player as AnyEntity;
      beef(p, 90000);
      const greyjaw = spawnMob(sim, 'old_greyjaw', 4, p.pos.x + 2, p.pos.y, p.pos.z);
      const stalker = spawnMob(sim, 'ridge_stalker', 13, p.pos.x - 2, p.pos.y, p.pos.z);
      beef(greyjaw, 60000);
      beef(stalker, 60000);
      aggroOnto(greyjaw, p);
      aggroOnto(stalker, p);
      rec.track(greyjaw.id, stalker.id);
      teleport(sim, p, greyjaw.pos.x - 1.5, greyjaw.pos.z);

      const greyTrait = MOBS.old_greyjaw.frenzyOnHit;
      const stalkBleed = MOBS.ridge_stalker.bleed;
      const greyOrig = greyTrait ? greyTrait.chance : undefined;
      const bleedOrig = stalkBleed ? stalkBleed.chance : undefined;
      try {
        // Inside the try so the finally restore covers every path (MOBS is a
        // process-wide singleton shared across all scenarios in one test run).
        if (greyTrait) greyTrait.chance = 1;
        if (stalkBleed) stalkBleed.chance = 1;
        for (let round = 0; round < 5; round++) {
          // player wounds greyjaw -> frenzyOnHit proc (source !== target)
          sim.dealDamage(p, greyjaw, 40, false, 'physical', null, 'hit', true);
          // stalker swings player -> bleed on-hit affix (direct, the exerciser path)
          sim.mobSwing(stalker, p);
          rec.tick(10);
        }
      } finally {
        if (greyTrait && greyOrig !== undefined) greyTrait.chance = greyOrig;
        if (stalkBleed && bleedOrig !== undefined) stalkBleed.chance = bleedOrig;
      }
      // Player-cast taunt on the (still-alive, beefed) greyjaw -> applyTaunt ~4279.
      sim.targetEntity(greyjaw.id);
      sim.castAbility('taunt');
      rec.snapshot('taunt');
      rec.tick(4);
    },
  };
}

// M3 mob on-hit affix cascade: four hostile mobs, each carrying a distinct
// heavy-hitter affix, swing a player so the cascade's per-template proc rng.chance
// rolls fire at fixed stream positions and land their auras (stun / venom DoT /
// silence, chances pinned to 1 in a try/finally so the shared MOBS table is restored;
// rampage self-buff is unconditional). A FRIENDLY (hostile=false) pet also swings a
// separate mob through mobSwing so the load-bearing `mob.hostile` short-circuit branch
// -- which draws NO cascade rng and applies no debuff to the mob it hits -- is pinned
// in the trace too. The affix mobs sit one level above the player so the base hit
// table lands reliably (a missed/dodged base swing short-circuits the whole cascade).
function mobSwingAffixes(): Scenario {
  return {
    name: 'mob_swing_affixes',
    coverage: [
      'mobSwing affix cascade: stunOnHit (mogger_lackey -> stun aura on player)',
      'mobSwing affix cascade: venom DoT (webwood_spider -> dot aura on player)',
      'mobSwing affix cascade: silence (gravecaller_summoner -> silence aura on player)',
      'mobSwing affix cascade: rampage stacking buff_ap (warlord_drogmar self-buff)',
      'friendly-pet mobSwing: mob.hostile=false short-circuits every proc (no debuff on its target)',
    ],
    build: () => new Sim({ seed: 1007, playerClass: 'warrior', autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      sim.setPlayerLevel(16);
      const p = sim.player as AnyEntity;
      teleport(sim, p, EASTBROOK_PARITY_OPEN_FIELD.x, EASTBROOK_PARITY_OPEN_FIELD.z);
      // beef() does not stick on a player (applyAura -> recalcPlayerStats resets maxHp,
      // and several affixes ride negative buff_* drains); top the player up right before
      // each swing so it survives every draw, mirroring mob_locomotion's reviveTarget.
      const topUp = () => {
        p.hp = 1_000_000;
      };
      const lackey = spawnMob(sim, 'mogger_lackey', 18, p.pos.x + 2, p.pos.y, p.pos.z);
      const spider = spawnMob(sim, 'webwood_spider', 18, p.pos.x - 2, p.pos.y, p.pos.z);
      const summoner = spawnMob(sim, 'gravecaller_summoner', 18, p.pos.x + 3, p.pos.y, p.pos.z);
      const drogmar = spawnMob(sim, 'warlord_drogmar', 18, p.pos.x - 3, p.pos.y, p.pos.z);
      for (const m of [lackey, spider, summoner, drogmar]) {
        beef(m, 200000);
        aggroOnto(m, p);
      }
      // Friendly pet: a hostile=false forest_wolf (affix-free) swinging a separate mob.
      // Every cascade guard short-circuits on its hostile flag, so it deals base damage
      // but applies no on-hit debuff to the mob it hits.
      const pet = spawnMob(sim, 'forest_wolf', 8, p.pos.x + 1, p.pos.y, p.pos.z);
      pet.ownerId = p.id;
      pet.hostile = false;
      const dummy = spawnMob(sim, 'forest_wolf', 8, p.pos.x + 9, p.pos.y, p.pos.z);
      beef(dummy, 200000);
      rec.track(lackey.id, spider.id, summoner.id, drogmar.id, pet.id, dummy.id);
      rec.notes.petId = pet.id;
      rec.notes.dummyId = dummy.id;
      teleport(sim, p, lackey.pos.x - 1.5, lackey.pos.z);

      // OR-accumulate "ever landed" across rounds so a single base miss never makes the
      // coverage assertion flaky; deterministic for this seed (the golden pins it).
      let stunLanded = false;
      let venomLanded = false;
      let silenceLanded = false;
      let rampageStacks = 0;
      let dummyDebuffs = 0;

      const stun = MOBS.mogger_lackey.stunOnHit;
      const venom = MOBS.webwood_spider.venom;
      const silence = MOBS.gravecaller_summoner.silence;
      const stunOrig = stun ? stun.chance : undefined;
      const venomOrig = venom ? venom.chance : undefined;
      const silenceOrig = silence ? silence.chance : undefined;
      try {
        if (stun) stun.chance = 1;
        if (venom) venom.chance = 1;
        if (silence) silence.chance = 1;
        for (let round = 0; round < 6; round++) {
          topUp();
          sim.mobSwing(lackey, p);
          topUp();
          sim.mobSwing(spider, p);
          topUp();
          sim.mobSwing(summoner, p);
          topUp();
          sim.mobSwing(drogmar, p);
          stunLanded = stunLanded || p.auras.some((a) => a.id === 'stun_mogger_lackey');
          venomLanded = venomLanded || p.auras.some((a) => a.id === 'venom_webwood_spider');
          silenceLanded =
            silenceLanded || p.auras.some((a) => a.id === 'silence_gravecaller_summoner');
          rampageStacks = Math.max(
            rampageStacks,
            drogmar.auras.find((a) => a.id === 'rampage_warlord_drogmar')?.stacks ?? 0,
          );
          // Friendly pet swings the dummy: base hit only, no cascade procs.
          sim.mobSwing(pet, dummy);
          dummyDebuffs = Math.max(dummyDebuffs, dummy.auras.length);
          rec.tick(10);
        }
      } finally {
        if (stun && stunOrig !== undefined) stun.chance = stunOrig;
        if (venom && venomOrig !== undefined) venom.chance = venomOrig;
        if (silence && silenceOrig !== undefined) silence.chance = silenceOrig;
      }
      rec.notes.stunLanded = stunLanded;
      rec.notes.venomLanded = venomLanded;
      rec.notes.silenceLanded = silenceLanded;
      rec.notes.rampageStacks = rampageStacks;
      rec.notes.dummyDebuffs = dummyDebuffs;
      topUp();
      rec.snapshot('affixes');
      rec.tick(4);
    },
  };
}

// Ranged pet spell path, BOTH callers of updateRangedPetAttack:
//  - friendly arm (~8093): a ranged_dps pet (warlock_imp: petSpell Ashbolt)
//    adopted onto the hunter.
//  - hostile mob arm (~6776): a WILD warlock_imp (ownerId null) whose attack-state
//    AI fires its petSpell at the player.
function hunterPet(): Scenario {
  return {
    name: 'hunter_pet',
    coverage: [
      'class:hunter',
      'updateRangedPetAttack friendly pet arm (~8093/8217)',
      'updateRangedPetAttack hostile-mob arm (~6776)',
    ],
    build: () => new Sim({ seed: 1005, playerClass: 'hunter', autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      sim.setPlayerLevel(12);
      const p = sim.player as AnyEntity;
      beef(p);
      const pet = spawnMob(sim, 'warlock_imp', 8, p.pos.x + 1, p.pos.y, p.pos.z);
      pet.ownerId = p.id;
      pet.hostile = false;
      pet.hp = pet.maxHp;
      pet.petMode = 'aggressive';
      rec.track(pet.id);
      const target = spawnMob(sim, 'forest_wolf', 8, p.pos.x + 7, p.pos.y, p.pos.z);
      beef(target);
      aggroOnto(target, p);
      pet.aggroTargetId = target.id;
      rec.track(target.id);
      // A wild (hostile, un-owned) petSpell mob whose AI shoots the player -> 6776.
      const hostileImp = spawnMob(sim, 'warlock_imp', 8, p.pos.x - 8, p.pos.y, p.pos.z);
      hostileImp.ownerId = null;
      beef(hostileImp);
      aggroOnto(hostileImp, p);
      rec.track(hostileImp.id);
      rec.notes.hostileImpId = hostileImp.id;
      sim.targetEntity(target.id);
      sim.startAutoAttack();
      rec.tick(120); // 6s: friendly Ashbolt every 2s + hostile fire demon shoots the player
    },
  };
}

// Warlock melee pet: summon_voidwalker (melee_tank) swings through the pet arm of
// mobSwing and taunts via the applyTaunt pet arm.
function warlockPet(): Scenario {
  return {
    name: 'warlock_pet',
    coverage: [
      'class:warlock (caster)',
      'mobSwing pet arm (voidwalker melee ~8117)',
      'applyTaunt pet auto-taunt arm (~8110)',
      'applyTaunt pet manual-taunt arm (petTaunt, ~4885)',
    ],
    build: () => new Sim({ seed: 1006, playerClass: 'warlock', autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      sim.setPlayerLevel(12);
      const p = sim.player as AnyEntity;
      beef(p);
      p.resource = p.maxResource;
      sim.castAbility('summon_voidwalker');
      for (let i = 0; i < 20 * 12 && p.castingAbility; i++) rec.tick(1);
      const pet = sim.petOf(sim.playerId) as AnyEntity | null;
      if (pet) {
        rec.track(pet.id);
        pet.petMode = 'aggressive';
        pet.petAutoTaunt = true;
        pet.petTauntTimer = 0;
      }
      const target = spawnMob(sim, 'forest_wolf', 8, p.pos.x + 5, p.pos.y, p.pos.z);
      beef(target);
      aggroOnto(target, p);
      if (pet) pet.aggroTargetId = target.id;
      rec.track(target.id);
      sim.targetEntity(target.id);
      sim.startAutoAttack();
      rec.tick(120);
      // Manual pet taunt: place the pet in PET_TAUNT_RANGE (5) and command it ->
      // applyTaunt via petTaunt (~4885), distinct from the auto-taunt arm (~8110).
      if (pet) {
        pet.pos = { x: target.pos.x - 1, y: target.pos.y, z: target.pos.z };
        pet.prevPos = { ...pet.pos };
        sim.rebucket(pet);
        pet.petTauntTimer = 0;
        sim.petTaunt();
        rec.snapshot('pet-taunt');
        rec.tick(4);
      }
    },
  };
}

// P1a pet-AI tick: the slice paths the existing hunter_pet / warlock_pet goldens
// leave UNPINNED. A warlock imp (a petRanged demon) runs the petRangedAttack
// imp-bolt arm (the resist roll + crit roll + AP-scaled fire damage, distinct from the
// shared updateRangedPetAttack a ranged_dps petSpell mob uses, which hunter_pet covers); a
// voidwalker melee pet with NO pre-set target acquires one via petPickTarget
// (aggressive auto-pull) then closes, auto-taunts, and mobSwings while keeping the
// OWNER inCombat (the PET_COMBAT_LINGER coupling); and finally both pets drop their
// targets and heel-follow a moved owner (petFollow). updatePet draws rng only in the
// imp-bolt arm, so the draw-order log pins petRangedAttack and the full-state sample
// pins petPickTarget / petFollow / the owner inCombat flag tick-by-tick.
function petAi(): Scenario {
  return {
    name: 'pet_ai',
    coverage: [
      'class:hunter (pet owner)',
      'petRangedAttack imp-bolt arm (petRanged resist roll + crit roll + AP-scaled fire damage)',
      'petPickTarget aggressive auto-pull',
      'updatePet melee arm: close + auto-taunt + mobSwing (PET_COMBAT_LINGER owner inCombat)',
      'petFollow heel transition (pets return to a moved owner)',
    ],
    build: () => new Sim({ seed: 1016, playerClass: 'hunter', autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      sim.setPlayerLevel(12);
      const p = sim.player as AnyEntity;
      teleport(sim, p, OPEN_FIELD.x, OPEN_FIELD.z);
      beef(p);

      // Emberkin (petRanged demon): pre-targeted on a beefed wolf inside bolt range so
      // updatePet runs the petRangedAttack arm (resist roll + crit roll + AP-scaled
      // fire damage; the resist BRANCH itself is pinned by pet_ranged_resist.test.ts).
      const imp = spawnMob(sim, 'emberkin', 12, p.pos.x + 2, p.pos.y, p.pos.z);
      imp.ownerId = p.id;
      imp.hostile = false;
      imp.hp = imp.maxHp;
      imp.petMode = 'aggressive';
      rec.track(imp.id);
      const impTarget = spawnMob(sim, 'forest_wolf', 8, p.pos.x + 12, p.pos.y, p.pos.z);
      beef(impTarget);
      imp.aggroTargetId = impTarget.id;
      rec.track(impTarget.id);

      // Duskmurk (melee tank): NO pre-set target, so petPickTarget runs the
      // aggressive auto-pull to acquire a beefed wolf in range, then the melee arm
      // closes, auto-taunts the mob, and swings via mobSwing.
      const tank = spawnMob(sim, 'gloomshade', 12, p.pos.x - 2, p.pos.y, p.pos.z);
      tank.ownerId = p.id;
      tank.hostile = false;
      tank.hp = tank.maxHp;
      tank.petMode = 'aggressive';
      tank.petAutoTaunt = true;
      tank.petTauntTimer = 0;
      rec.track(tank.id);
      const tankTarget = spawnMob(sim, 'forest_wolf', 8, p.pos.x - 10, p.pos.y, p.pos.z);
      beef(tankTarget);
      aggroOnto(tankTarget, p);
      rec.track(tankTarget.id);
      rec.notes.impId = imp.id;
      rec.notes.tankId = tank.id;

      // Target + auto-attack the tank's mark: stamps owner activity (so the
      // aggressive auto-pull gate stays open) and drives the owner's own combat.
      sim.targetEntity(tankTarget.id);
      sim.startAutoAttack();
      rec.tick(120); // 6s combat: imp bolts; tank pulls + closes + auto-taunts + swings

      // Heel: drop both pets to passive with no target and move the owner away, so
      // updatePet takes the heel arm (petFollow) each tick and the PET_COMBAT_LINGER
      // coupling releases the owner's inCombat once the pets stop trading blows.
      teleport(sim, impTarget, p.pos.x + 200, p.pos.z);
      teleport(sim, tankTarget, p.pos.x + 200, p.pos.z + 20);
      imp.petMode = 'passive';
      imp.aggroTargetId = null;
      tank.petMode = 'passive';
      tank.aggroTargetId = null;
      teleport(sim, p, p.pos.x + 25, p.pos.z);
      rec.snapshot('heel');
      rec.tick(60); // pets route home; owner regen resumes after the linger window
    },
  };
}

// P1b pet commands/lifecycle: the command surface + create/destroy/persist plumbing
// the hunter_pet/warlock_pet/pet_ai goldens leave UNPINNED. A hunter tames a beast
// (completeTame -> syncPetLevel), cycles pet mode (passive clears aggro/inCombat/
// autoAttack), feeds it (feed_pet HoT replace-then-apply), petTaunts a hostile target
// (applyTaunt manual arm + PET_GROWL_INTERVAL), then ABANDONS it with a mob aggroed
// on the pet so despawnPersistentPet's threat-scrub + retargetMob draws; then re-tames,
// revives a dead pet, and a stow/restore round-trip (serializePet -> despawnPersistentPet
// -> restorePet). A warlock summons a demon, channels Demon Heal (applyDemonHealTick:
// heal2 + healingThreat), swaps demons (despawnPersistentPet + "answers your summons"),
// then re-summons the SAME demon while it is alive (despawnPersistentPet + a fresh
// full-health demon answers, rather than toggling off), then stows a demon so despawnPet
// runs its player-target + threat scrub (retargetMob draw). The despawn scrubs are the
// slice's only rng draws, so the draw-order log pins them; the snapshots pin every state
// change.
function petCommands(): Scenario {
  return {
    name: 'pet_commands',
    coverage: [
      'class:hunter (tame/feed/revive/abandon/stow)',
      'class:warlock (summon/demon-swap/healPet channel)',
      'completeTame + syncPetLevel (tamePet target -> owned pet scaled to owner)',
      'despawnPersistentPet threat-scrub + retargetMob (abandon, demon swap, stow beast)',
      'despawnPet player-target + threat scrub + retargetMob (stow demon)',
      'feedPet feed_pet HoT (replace-then-apply)',
      'revivePet (dead pet -> alive at 35%)',
      'setPetMode passive clears aggroTargetId/inCombat/autoAttack',
      'applyDemonHealTick (heal2 + healingThreat) via the Demon Heal channel',
      'petTaunt -> applyTaunt manual arm + PET_GROWL_INTERVAL cooldown',
      'stowPetForDelve/restorePetFromDelveStash (serializePet/restorePet round-trip)',
    ],
    build: () => new Sim({ seed: 1017, playerClass: 'hunter', autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      sim.setPlayerLevel(12);
      const hunter = sim.player as AnyEntity;
      const hid = sim.playerId as number;
      beef(hunter);

      // --- HUNTER: tame -> setMode -> feed ---
      const wolf = spawnMob(sim, 'forest_wolf', 2, hunter.pos.x + 4, hunter.pos.y, hunter.pos.z);
      rec.track(wolf.id);
      asHarness(sim).completeTame(hunter, wolf); // tamePet effect target -> owned pet, syncPetLevel to owner
      const pet = sim.petOf(hid) as AnyEntity;
      rec.notes.petId = pet.id;
      rec.track(pet.id);

      sim.setPetMode('aggressive');
      pet.aggroTargetId = wolf.id; // give passive something to clear
      pet.inCombat = true;
      pet.autoAttack = true;
      sim.setPetMode('passive'); // clears aggroTargetId/inCombat/autoAttack
      rec.snapshot('pet-passive');
      sim.setPetMode('defensive');

      pet.hp = Math.max(1, Math.floor(pet.maxHp * 0.5)); // wound so feed lands
      sim.addItem('baked_bread', 1, hid);
      sim.feedPet('baked_bread'); // feed_pet HoT applied (replace-then-apply)
      rec.snapshot('pet-fed');
      rec.tick(40); // feed HoT ticks

      // --- HUNTER: petTaunt then ABANDON (despawnPersistentPet retarget scrub draw) ---
      const biter = spawnMob(sim, 'forest_wolf', 8, pet.pos.x + 1, pet.pos.y, pet.pos.z);
      beef(biter);
      biter.hostile = true;
      addThreat(biter, pet.id, 50);
      addThreat(biter, hid, 30);
      biter.aggroTargetId = pet.id;
      biter.targetId = pet.id;
      rec.track(biter.id);
      pet.petTauntTimer = 0;
      pet.aggroTargetId = biter.id;
      sim.petTaunt(); // applyTaunt manual arm + PET_GROWL_INTERVAL
      rec.snapshot('pet-taunt');
      biter.aggroTargetId = pet.id; // force the scrub branch in despawnPersistentPet
      sim.abandonPet(); // despawnPersistentPet(pet): threat-scrub + retargetMob(biter) draw
      rec.snapshot('pet-abandoned');

      // --- HUNTER: re-tame -> revive a dead pet -> stow/restore round-trip ---
      const wolf2 = spawnMob(sim, 'forest_wolf', 2, hunter.pos.x + 4, hunter.pos.y, hunter.pos.z);
      rec.track(wolf2.id);
      asHarness(sim).completeTame(hunter, wolf2);
      const pet2 = sim.petOf(hid) as AnyEntity;
      rec.notes.pet2Id = pet2.id;
      rec.track(pet2.id);
      pet2.dead = true; // a dead pet to revive
      pet2.hp = 0;
      rec.snapshot('pet-dead');
      sim.revivePet(); // back to life at 35% hp
      rec.snapshot('pet-revived');
      asHarness(sim).stowPetForDelve(hid); // serializePet + despawnPersistentPet (beast, not demon)
      rec.snapshot('pet-stowed');
      asHarness(sim).restorePetFromDelveStash(hid); // restorePet from the stash snapshot
      rec.snapshot('pet-restored');

      // --- WARLOCK: summon -> Demon Heal channel -> demon swap -> despawnPet ---
      const wpid = sim.addPlayer('warlock', 'Demonist') as number;
      sim.setPlayerLevel(12, wpid);
      const warlock = sim.entities.get(wpid) as AnyEntity;
      teleport(sim, warlock, hunter.pos.x + 30, hunter.pos.z);
      beef(warlock);
      warlock.resource = warlock.maxResource;
      rec.track(wpid);

      asHarness(sim).summonPet(warlock, 'emberkin'); // createDemonPet -> "answers your summons"
      const imp = sim.petOf(wpid) as AnyEntity;
      rec.notes.impId = imp.id;
      rec.track(imp.id);
      imp.hp = Math.max(1, Math.floor(imp.maxHp * 0.4)); // wound so Demon Heal lands
      sim.healPet(wpid); // Demon Heal channel start (castStart)
      rec.snapshot('demon-heal-start');
      rec.tick(40); // applyDemonHealTick fires: heal2 + healingThreat
      rec.snapshot('demon-heal-tick');

      asHarness(sim).summonPet(warlock, 'gloomshade'); // different template: despawnPersistentPet(emberkin) + "answers"
      const vw = sim.petOf(wpid) as AnyEntity;
      rec.notes.voidId = vw.id;
      rec.track(vw.id);
      asHarness(sim).summonPet(warlock, 'gloomshade'); // same template, alive: dismissed + a fresh full-health demon answers
      const vw2 = sim.petOf(wpid) as AnyEntity;
      rec.notes.void2Id = vw2.id;
      rec.track(vw2.id);
      rec.snapshot('demon-resummoned');

      // despawnPet (demon hard despawn): re-summon, point a player target + mob threat at it, stow the demon.
      asHarness(sim).summonPet(warlock, 'emberkin');
      const imp2 = sim.petOf(wpid) as AnyEntity;
      rec.notes.imp2Id = imp2.id;
      rec.track(imp2.id);
      hunter.targetId = imp2.id; // player-target scrub target
      const hater = spawnMob(sim, 'forest_wolf', 8, imp2.pos.x + 1, imp2.pos.y, imp2.pos.z);
      beef(hater);
      hater.hostile = true;
      addThreat(hater, imp2.id, 40);
      addThreat(hater, wpid, 20);
      hater.aggroTargetId = imp2.id;
      hater.targetId = imp2.id;
      rec.track(hater.id);
      asHarness(sim).stowPetForDelve(wpid); // demon -> despawnPet: scrub hunter.targetId + retargetMob(hater) draw
      rec.snapshot('demon-despawned');
    },
  };
}

// Paladin Consecration: a ground AoE so updateGroundAoEs (which runs FIRST in the
// tick) and pulseGroundAoE fire from BOTH callers (the immediate on-cast pulse and
// the deferred interval pulses).
function paladinConsecration(): Scenario {
  return {
    name: 'paladin_consecration',
    coverage: [
      'class:paladin',
      'updateGroundAoEs first-in-tick (~2256)',
      'pulseGroundAoE both callers (immediate ~4097 + deferred ~3052)',
    ],
    build: () => new Sim({ seed: 1007, playerClass: 'paladin', autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      sim.setPlayerLevel(20); // consecration learnLevel 10
      sim.setSpec('protection');
      const p = sim.player as AnyEntity;
      beef(p);
      const mob = spawnMob(sim, 'forest_wolf', 5, p.pos.x, p.pos.y, p.pos.z + 3);
      beef(mob, 40000);
      mob.hostile = true;
      rec.track(mob.id);
      teleport(sim, p, mob.pos.x, mob.pos.z - 2); // mob within the 8yd radius
      sim.targetEntity(mob.id);
      p.resource = p.maxResource;
      rec.tick(1);
      p.gcdRemaining = 0;
      sim.castAbility('consecration'); // pushes the ground AoE; immediate pulse fires
      rec.tick(20 * 10); // 10s: interval-2 deferred pulses
    },
  };
}

// Arena 1v1: queue two solos, run the countdown to active, then force a kill so
// the Elo result lands on both players' PlayerMeta (arenaRating/Wins/Losses).
function arena1v1(): Scenario {
  return {
    name: 'arena_1v1',
    coverage: [
      'arena 1v1 match + Elo result',
      'multi-player PlayerMeta sampling',
      'classes:warrior,mage',
    ],
    sampleEvery: 25,
    build: () => new Sim({ seed: 1008, playerClass: 'warrior', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const a = sim.addPlayer('warrior', 'Aleph');
      const b = sim.addPlayer('mage', 'Bet');
      sim.setPlayerLevel(ARENA_MIN_LEVEL, a);
      sim.setPlayerLevel(ARENA_MIN_LEVEL, b);
      const playerA = sim.entities.get(a);
      const playerB = sim.entities.get(b);
      if (!playerA || !playerB) throw new Error('arena_1v1 setup failed to spawn players');
      teleport(sim, playerA, 0, -40);
      teleport(sim, playerB, 6, -40);
      sim.arenaQueueJoin(a);
      sim.arenaQueueJoin(b);
      rec.tick(1); // matchmake
      for (let i = 0; i < 20 * 8; i++) {
        rec.tick(1);
        const m = sim.arenaMatchFor(a);
        if (m && m.state === 'active') break;
      }
      const ea = sim.entities.get(a) as AnyEntity;
      const eb = sim.entities.get(b) as AnyEntity;
      sim.dealDamage(ea, eb, 99999, false, 'physical', null, 'hit');
      rec.tick(1); // arenaEnd + rating update
      rec.tick(20 * 2);
    },
  };
}

// Fiesta: queue four solos into the score-based 2v2 party mode, run to active,
// then force a cross-team kill (scores a point + benches the victim on a respawn
// timer). Exercises fiesta match logic; the fiesta sub-stream's effects surface
// through PlayerMeta + match state.
function fiesta(): Scenario {
  return {
    name: 'fiesta',
    coverage: [
      'fiesta match (2v2 score mode)',
      'cross-team takedown + respawn bench',
      'augment wave: fiestaPickOffers + arenaAugmentPick (fiestaAugments on meta + augmentOffer/Chosen events)',
      'multi-player meta',
    ],
    sampleEvery: 25,
    build: () => new Sim({ seed: 1009, playerClass: 'warrior', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const classes: Array<'warrior' | 'mage' | 'rogue' | 'hunter'> = [
        'warrior',
        'mage',
        'rogue',
        'hunter',
      ];
      const pids = classes.map((c, i) => sim.addPlayer(c, `P${i}`));
      pids.forEach((pid, i) => {
        teleport(sim, requireEntity(sim, pid, 'parity scenario entity'), i * 4, -40);
      });
      pids.forEach((pid) => {
        sim.arenaQueueJoin(pid, 'fiesta');
      });
      rec.tick(1);
      for (let i = 0; i < 20 * 10; i++) {
        rec.tick(1);
        const m = sim.arenaMatchFor(pids[0]);
        if (m && m.state === 'active') break;
      }
      const match = sim.arenaMatchFor(pids[0]);
      if (match?.fiesta && match.teamA.length && match.teamB.length) {
        const victimPid = match.teamB[0];
        const killer = sim.entities.get(match.teamA[0]) as AnyEntity;
        const victim = sim.entities.get(victimPid) as AnyEntity;
        // 6-arg form (kind defaulted) matches how the fiesta test drives a takedown.
        asHarness(sim).dealDamage(killer, victim, victim.maxHp + 50, false, 'physical', null);
        rec.tick(1); // fiestaDown + score; victim is now benched (down)
        // Open an augment wave: the downed victim is offered augments (drawing the
        // fiesta sub-stream via fiestaPickOffers), then picks one -> fiestaAugments.
        asHarness(sim).fiestaOpenWave(match);
        const offer = match.fiesta.offers.get(victimPid);
        if (offer?.choices.length) sim.arenaAugmentPick(offer.choices[0], victimPid);
        rec.notes.fiestaVictimPid = victimPid;
        rec.tick(1);
      }
      rec.tick(20 * 3);
    },
  };
}

// Fiesta power-ups, hazard ring, and respawn revive (A3). Seats a 2v2 Fiesta, runs
// until the first power-up spawns (fiestaSpawnPowerup draws the PER-MATCH f.rng: one
// pick + two next() for placement), telegraphs it to ready, walks a live fighter
// onto it (fiestaGrabPowerup applies a buff aura), then closes the ring and pushes a
// fighter outside (fiestaRingDamage burn), and finally downs a fighter and runs
// their respawn timer out (fiestaRevive). The per-match f.rng power-up placement
// surfaces in the full-state trace (powerup defId/x/z); the SHARED this.rng
// draw-order digest is untouched (fiesta match logic draws only the per-match
// stream). Complements `fiesta` (takedown + augment wave) with the power-up / ring /
// revive arms it does not reach.
function fiestaPowerups(): Scenario {
  return {
    name: 'fiesta_powerups',
    coverage: [
      'fiesta power-up spawn (f.rng pick/next) + telegraph + grab (buff aura)',
      'hazard ring burn (fiestaRingDamage) outside the closing ring',
      'down + respawn-timer revive (fiestaRevive)',
    ],
    sampleEvery: 10,
    build: () => new Sim({ seed: 2027, playerClass: 'warrior', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const classes: Array<'warrior' | 'mage' | 'rogue' | 'priest'> = [
        'warrior',
        'mage',
        'rogue',
        'priest',
      ];
      const pids = classes.map((c, i) => sim.addPlayer(c, `P${i}`));
      pids.forEach((pid, i) => {
        teleport(sim, requireEntity(sim, pid, 'parity scenario entity'), i * 4, -40);
      });
      pids.forEach((pid) => {
        sim.arenaQueueJoin(pid, 'fiesta');
      });
      rec.tick(1);
      for (let i = 0; i < 20 * 10; i++) {
        rec.tick(1);
        const m = sim.arenaMatchFor(pids[0]);
        if (m && m.state === 'active') break;
      }
      const match = sim.arenaMatchFor(pids[0]);
      if (match?.fiesta) {
        const f = match.fiesta;
        // First power-up attempt is ~12s into the bout; run until one spawns.
        for (let i = 0; i < 20 * 20 && f.powerups.length === 0; i++) rec.tick(1);
        // Telegraph -> ready.
        for (let i = 0; i < 20 * 6 && f.powerups[0]?.state === 'spawning'; i++) rec.tick(1);
        // Walk a live fighter onto the ready power-up so it is grabbed (buff aura).
        const p = f.powerups[0];
        if (p && p.state === 'ready') {
          const grabPid = match.teamA[0];
          teleport(sim, requireEntity(sim, grabPid, 'parity scenario entity'), p.x, p.z);
          rec.tick(1);
        }
        // Hazard ring: close it tight and push a fighter well outside -> burn.
        f.ringRadius = 6;
        const origin = arenaOrigin(match.slot);
        const ringPid = match.teamA[0];
        teleport(
          sim,
          requireEntity(sim, ringPid, 'parity scenario entity'),
          origin.x + 30,
          origin.z,
        );
        rec.tick(20); // ~1s; the ring burns twice a second
        // Down a cross-team fighter, then run their respawn timer out -> revive.
        const victimPid = match.teamB[0];
        const killer = sim.entities.get(match.teamA[0]) as AnyEntity;
        const victim = sim.entities.get(victimPid) as AnyEntity;
        asHarness(sim).dealDamage(killer, victim, victim.maxHp + 50, false, 'physical', null);
        rec.notes.fiestaPowerupVictimPid = victimPid;
        const downedFor = f.respawn.get(victimPid) ?? 5;
        rec.tick(Math.ceil(downedFor * 20) + 10);
      }
      rec.tick(20 * 2);
    },
  };
}

// Duel to a winner (A2): two adjacent players, duelRequest -> duelAccept, run the
// DUEL_COUNTDOWN out so the bout is live, then one lands a finishing blow. The
// dealDamage 1-HP duel guard ends the bout via endDuel (a winner/loser duelEnd,
// the loser clamped to 1 hp, this.duels cleared). This slice draws no rng of its
// own, so the draw-order digest must stay byte-identical across the move.
function duelToWinner(): Scenario {
  return {
    name: 'duel_to_winner',
    coverage: [
      'duelRequest/duelAccept duel formation (~11982/12022)',
      'updateDuels countdown -> active + duelStart',
      'endDuel on a PvP finishing blow (winner/loser + this.duels cleared)',
    ],
    build: () => new Sim({ seed: 1015, playerClass: 'warrior', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const a = sim.addPlayer('warrior', 'Aleph', { autoEquip: true });
      const b = sim.addPlayer('mage', 'Bet', { autoEquip: true });
      teleport(sim, requireEntity(sim, a, 'parity scenario entity'), 0, -40);
      teleport(sim, requireEntity(sim, b, 'parity scenario entity'), 4, -40);
      rec.track(a, b);
      sim.duelRequest(b, a); // Aleph challenges Bet
      sim.duelAccept(b); // Bet accepts -> countdown
      // run the 3s countdown (TICK_RATE 20) out so the duel flips to 'active'.
      for (let i = 0; i < 20 * 4; i++) {
        rec.tick(1);
        const d = sim.duels.get(a);
        if (d && d.state === 'active') break;
      }
      rec.snapshot('duel-active');
      // Aleph lands a finishing blow; the 1-HP duel guard ends the bout with
      // Aleph as the winner (Bet survives at 1 hp, the duel is cleared).
      const ea = sim.entities.get(a) as AnyEntity;
      const eb = sim.entities.get(b) as AnyEntity;
      sim.dealDamage(ea, eb, eb.hp + 1000, false, 'physical', 'Finisher', 'hit');
      rec.snapshot('duel-ended');
      rec.tick(20 * 2);
    },
  };
}

// Arena 2v2 to a team wipe (A2): queue four solos into one 2v2 match, run the
// countdown to active, then drop BOTH of teamB. The first death does NOT end the
// match; the second wipes the team (isArenaTeamWiped) so endArenaMatch scores a
// ranked, symmetric Elo delta on all four metas (arena2v2 standings, floored at
// ARENA_MIN_RATING), then returnFromArena sends survivors home after the aftermath.
function arena2v2Wipe(): Scenario {
  return {
    name: 'arena_2v2_wipe',
    coverage: [
      'arena 2v2 matchmaking (matchmakeTeamFormat: four solos -> two teams)',
      'first kill does not end the match; team wipe (isArenaTeamWiped) does',
      'endArenaMatch ranked Elo on both teams (arena2v2 standings) + returnFromArena',
    ],
    sampleEvery: 25,
    build: () => new Sim({ seed: 1016, playerClass: 'warrior', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const classes: Array<'warrior' | 'mage' | 'rogue' | 'priest'> = [
        'warrior',
        'mage',
        'rogue',
        'priest',
      ];
      const names = ['Aleph', 'Bet', 'Gimel', 'Dalet'];
      const pids = classes.map((c, i) => sim.addPlayer(c, names[i]));
      pids.forEach((pid, i) => {
        sim.setPlayerLevel(ARENA_MIN_LEVEL, pid);
        teleport(sim, requireEntity(sim, pid, 'parity scenario entity'), i * 3, -40);
      });
      rec.track(...pids);
      pids.forEach((pid) => {
        sim.arenaQueueJoin(pid, '2v2');
      });
      rec.tick(1); // matchmake seats the four solos into one 2v2 match
      for (let i = 0; i < 20 * 8; i++) {
        rec.tick(1);
        const m = sim.arenaMatchFor(pids[0]);
        if (m && m.state === 'active') break;
      }
      const match = sim.arenaMatchFor(pids[0]);
      if (match && match.teamA.length === 2 && match.teamB.length === 2) {
        rec.snapshot('bout-active');
        const killer = sim.entities.get(match.teamA[0]) as AnyEntity;
        // First takedown: teamB[0] dies but the team is not wiped -> match active.
        sim.dealDamage(
          killer,
          sim.entities.get(match.teamB[0]) as AnyEntity,
          99999,
          false,
          'physical',
          null,
          'hit',
        );
        rec.tick(1);
        rec.snapshot('first-down');
        // Second takedown: teamB is wiped -> endArenaMatch (ranked Elo on all four).
        sim.dealDamage(
          killer,
          sim.entities.get(match.teamB[1]) as AnyEntity,
          99999,
          false,
          'physical',
          null,
          'hit',
        );
        rec.tick(1);
        rec.snapshot('team-wiped');
      }
      // run the aftermath out so returnFromArena frees the slot + sends them home.
      for (let i = 0; i < 20 * 7; i++) rec.tick(1);
      rec.snapshot('returned');
    },
  };
}

// Delve + lockpick: enter the Collapsed Reliquary finale, pin the module so it is
// deterministic, kill the boss, then pick the reward chest flawlessly. Exercises
// the delve run progression, the lockpick minigame, and the reward-chest loot.
function delveLockpick(): Scenario {
  return {
    name: 'delve_lockpick',
    coverage: [
      'delve run (collapsed_reliquary finale)',
      'mobSwing delve-companion caller (~16762)',
      'lockpick minigame (flawless solve)',
      'reward chest + delve marks',
    ],
    sampleEvery: 10,
    build: () => new Sim({ seed: 1010, playerClass: 'rogue', autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const def = DELVES.collapsed_reliquary;
      sim.setPlayerLevel(def.minLevel);
      const p = sim.player as AnyEntity;
      beef(p);
      teleport(sim, p, def.doorPos.x, def.doorPos.z);
      sim.enterDelve('collapsed_reliquary', 'normal');
      const run = sim.delveRunForPlayer(sim.playerId);
      if (!run) {
        rec.tick(2);
        return;
      }
      run.bountiful = false; // pin against the rare coffer roll
      run.modules = ['reliquary_finale'];
      run.moduleIndex = 0;
      asHarness(sim).spawnDelveModule(run);
      const boss = [...sim.entities.values()].find(
        (e: AnyEntity) => e.templateId === 'deacon_varric',
      ) as AnyEntity | undefined;
      // Let the auto-spawned delve companion swing the boss -> mobSwing companion
      // caller (~16762) before we kill it. The companion prefers the owner's target.
      const comp = run.companion
        ? (sim.entities.get(run.companion.entityId) as AnyEntity | undefined)
        : undefined;
      if (boss && comp) {
        boss.hostile = true;
        comp.pos = { x: boss.pos.x + 1, y: boss.pos.y, z: boss.pos.z };
        comp.prevPos = { ...comp.pos };
        comp.swingTimer = 0;
        sim.rebucket(comp);
        sim.targetEntity(boss.id);
        rec.track(comp.id, boss.id);
        rec.notes.companionId = comp.id;
        rec.tick(30); // companion swings the boss
      }
      if (boss) {
        rec.track(boss.id);
        lethal(sim, p, boss);
      }
      rec.tick(4); // reward chest spawns
      const chestId = run.rewardChestId;
      if (chestId != null) {
        rec.track(chestId);
        const chest = sim.entities.get(chestId) as AnyEntity;
        p.pos = { ...chest.pos };
        p.prevPos = { ...chest.pos };
        sim.rebucket(p);
        sim.lockpickEngage(chestId, 1);
        rec.tick(1);
        let guard = 0;
        while (run.lockpick && run.lockpick.state === 'IN_PROGRESS' && guard++ < 50) {
          const actions = solveLockActions(run.lockpick.pages[run.lockpick.pageIndex]);
          if (!actions || actions.length === 0) break;
          for (const action of actions) sim.lockpickAction(action);
          rec.tick(1);
        }
      }
      rec.snapshot('delve-end');
      rec.tick(2);
    },
  };
}

// Delve + lockpick tries-exhausted: enter the same Collapsed Reliquary finale, engage
// the reward chest, then idle past the server-authoritative per-step clock so the
// single premium try burns -> tries run out but the chest STILL opens
// (attemptAvailable=false because the reward was granted, not because it jammed;
// issue #2585 removed the "lose the chest" failure outcome) and the surface exit
// opens. This was NOT a solve, so the grant is capped at the base LOW loot tier
// (never the Premium ante's tier, never the flawless-solve deeds, never the
// Bountiful Coffer guarantee): idling out a high ante must never beat picking the
// lock. Pins the timeout/burn-try/unsolved-grant path the success-only
// delve_lockpick golden does not exercise.
function delveLockpickTriesExhausted(): Scenario {
  return {
    name: 'delve_lockpick_tries_exhausted',
    coverage: [
      'delve run (collapsed_reliquary finale)',
      'lockpick minigame (server-authoritative timeout -> unsolved consolation grant)',
      'tickLockpickTimeout -> lockpickStepTimeout -> lockpickBurnTry -> lockpickSucceed(solved=false)',
      'chest opens at LOW tier (attemptAvailable=false, looted=true), no deed, no coffer + surface exit opens',
    ],
    sampleEvery: 10,
    build: () => new Sim({ seed: 2024, playerClass: 'rogue', autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const def = DELVES.collapsed_reliquary;
      sim.setPlayerLevel(def.minLevel);
      const p = sim.player as AnyEntity;
      beef(p);
      teleport(sim, p, def.doorPos.x, def.doorPos.z);
      sim.enterDelve('collapsed_reliquary', 'normal');
      const run = sim.delveRunForPlayer(sim.playerId);
      if (!run) {
        rec.tick(2);
        return;
      }
      run.bountiful = false; // pin against the rare coffer roll
      run.modules = ['reliquary_finale'];
      run.moduleIndex = 0;
      asHarness(sim).spawnDelveModule(run);
      const boss = [...sim.entities.values()].find(
        (e: AnyEntity) => e.templateId === 'deacon_varric',
      ) as AnyEntity | undefined;
      if (boss)
        asHarness(sim).dealDamage(p, boss, boss.maxHp + 1, false, 'physical', null, 'hit', true);
      rec.tick(4); // reward chest spawns
      // Drop the finale swarm so the ONLY thing that can end the attempt during the
      // pause is the per-step clock under test (incidental combat is covered elsewhere).
      for (const [id, e] of [...sim.entities]) {
        if ((e as AnyEntity).kind === 'mob') sim.entities.delete(id);
      }
      const chestId = run.rewardChestId;
      if (chestId != null) {
        rec.track(chestId);
        rec.notes.chestId = chestId;
        const chest = sim.entities.get(chestId) as AnyEntity;
        p.pos = { ...chest.pos };
        p.prevPos = { ...chest.pos };
        sim.rebucket(p);
        sim.lockpickEngage(chestId, 1); // premium ante: a single try
        rec.tick(1);
        // Idle past the single-try step deadline (3000ms / 50ms = 60 ticks) so the sim
        // clock burns the try -> tries exhausted, so lockpickSucceed grants the LOW
        // consolation tier (not the Premium ante's tier) and opens the surface exit,
        // without the flawless-solve deeds or the Bountiful Coffer guarantee.
        rec.tick(64);
      }
      rec.snapshot('lockpick-tries-exhausted');
      rec.tick(2);
    },
  };
}

// The Drowned Litany (second delve): heroic entry rolls a ruin affix, the choir
// loft exercises the bell-rope F-pull (Bell Shock on live cantors mid-combat)
// and the every-puzzle exit gate, then the apse runs the Sister Nhalia driver
// through its shared-stream rng draws (Blackwater Mark target pick, Tolling
// Bells volley offset + interval) plus both cantor phases and the Final Bell,
// ending on the Drowned Reliquary Rite choose -> first playback pulses.
function drownedLitany(): Scenario {
  return {
    name: 'drowned_litany',
    coverage: [
      'drowned_litany heroic run (ruin affix roll + module advance)',
      'bell-rope pull -> Bell Shock on live cantors (delveInteract)',
      'Sister Nhalia driver: Blackwater Mark + Tolling Bells volley rng draws',
      'cantor phases + Final Bell + rite choose -> playback pulses',
    ],
    sampleEvery: 10,
    build: () => new Sim({ seed: 3131, playerClass: 'warrior', autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const def = DELVES.drowned_litany;
      const heroic = def.tiers.find((t) => t.id === 'heroic');
      sim.setPlayerLevel(heroic?.minPlayerLevel ?? def.minLevel);
      const p = sim.player as AnyEntity;
      beef(p);
      teleport(sim, p, def.doorPos.x, def.doorPos.z);
      sim.enterDelve('drowned_litany', 'heroic');
      const run = sim.delveRunForPlayer(sim.playerId);
      if (!run) {
        rec.tick(2);
        return;
      }
      run.bountiful = false; // pin against the rare coffer roll
      rec.notes.affixes = [...run.affixes];
      run.modules = ['litany_choir_loft', 'litany_apse'];
      run.moduleIndex = 0;
      asHarness(sim).spawnDelveModule(run);
      // Open combat on a cantor so onBellRopePulled has a live, in-combat target.
      const cantor = run.mobIds
        .map((id: number) => sim.entities.get(id) as AnyEntity | undefined)
        .find((m: AnyEntity | undefined) => m && !m.dead && m.templateId === 'drowned_cantor');
      if (cantor) {
        rec.track(cantor.id);
        aggroOnto(cantor, p);
        sim.dealDamage(p, cantor, 1, false, 'physical', null, 'hit', true);
        rec.tick(2);
      }
      // Pull both ropes mid-combat: the deliberate F-pull path (delveInteract),
      // Bell Shock lands on the cantor, and the rope template swaps to _pulled.
      for (const oid of [...run.objectIds]) {
        if (run.objectState[oid]?.kind !== 'bell_rope') continue;
        const rope = sim.entities.get(oid) as AnyEntity | undefined;
        if (!rope) continue;
        // In-delve placement copies the object's pos: the teleport helper's
        // terrainHeight y is the open-world surface, a lethal fall in here.
        p.pos = { ...rope.pos };
        p.prevPos = { ...p.pos };
        sim.rebucket(p);
        sim.delveInteract(oid);
        rec.tick(1);
      }
      // Clear the room; with every rope pulled the exit opens and walking into
      // the tombstone advances onto the apse finale.
      for (const id of [...run.mobIds]) {
        const m = sim.entities.get(id) as AnyEntity | undefined;
        if (m) m.dead = true;
      }
      rec.tick(2);
      const portal = [...sim.entities.values()].find(
        (e: AnyEntity) => run.objectState[e.id]?.kind === 'module_exit',
      ) as AnyEntity | undefined;
      if (portal) {
        p.pos = { ...portal.pos };
        p.prevPos = { ...p.pos };
        sim.rebucket(p);
        rec.tick(3);
      }
      rec.snapshot('advanced-to-apse');
      const boss = run.mobIds
        .map((id: number) => sim.entities.get(id) as AnyEntity | undefined)
        .find((m: AnyEntity | undefined) => m && m.templateId === SISTER_NHALIA_BOSS_ID);
      if (boss) {
        rec.track(boss.id);
        p.pos = { x: boss.pos.x + 1.5, y: boss.pos.y, z: boss.pos.z };
        p.prevPos = { ...p.pos };
        sim.rebucket(p);
        face(p, boss);
        // Real engagement: the boss runs PROFILED mob combat, whose state machine
        // manages its own aggro, so a synthetic aggroOnto does not stick. Auto-
        // attacking keeps the pull live the whole window (threat + inCombat).
        sim.targetEntity(boss.id);
        addThreat(boss, p.id, 5000);
        aggroOnto(boss, p);
        sim.startAutoAttack();
        // `beef` is a synthetic parity-only health override. Live stat-aura
        // recalculation can legitimately restore the authored max HP during the
        // pull, so refresh the override one tick at a time; otherwise a single
        // Tolling Bell can kill the driver before Blackwater Mark is exercised.
        const bossTicks = (ticks: number) => {
          for (let i = 0; i < ticks; i++) {
            rec.tick(1);
            beef(p);
          }
        };
        // Past the 70% gate -> cantor phase 1 (shield adds), then ride out the
        // 14s mark timer + ~12s first volley window on the driver's rng draws.
        sim.dealDamage(
          p,
          boss,
          Math.ceil(boss.hp - boss.maxHp * 0.65),
          false,
          'physical',
          null,
          'hit',
          true,
        );
        for (let round = 0; round < 15; round++) {
          bossTicks(20);
          if (!boss.dead) face(p, boss);
        }
        rec.notes.marksSeen = (run.nhaliaBoss?.marks?.length ?? 0) as number;
        rec.notes.bellsLive = run.mobIds.filter((id: number) => {
          const m = sim.entities.get(id) as AnyEntity | undefined;
          return m && !m.dead && m.templateId === 'tolling_bell';
        }).length;
        // Drop the shield adds, cross the 35% gate (phase 2), then the Final
        // Bell at 10%, and finish the boss.
        for (const id of [...run.mobIds]) {
          const m = sim.entities.get(id) as AnyEntity | undefined;
          if (m && !m.dead && m.templateId === 'drowned_cantor') lethal(sim, p, m);
        }
        bossTicks(20);
        sim.dealDamage(
          p,
          boss,
          Math.ceil(boss.hp - boss.maxHp * 0.3),
          false,
          'physical',
          null,
          'hit',
          true,
        );
        bossTicks(40);
        sim.dealDamage(
          p,
          boss,
          Math.ceil(boss.hp - boss.maxHp * 0.08),
          false,
          'physical',
          null,
          'hit',
          true,
        );
        bossTicks(40);
        lethal(sim, p, boss);
        // Nhalia's own summoned cantors/choir thralls (phase-2 adds, Final Bell's
        // thralls) can still be alive when she dies. The rite gate now waits for
        // them (delveHasLiveMobs), so clear the room the same way the choir loft
        // did above before advancing to the rite choose step.
        for (const id of [...run.mobIds]) {
          const m = sim.entities.get(id) as AnyEntity | undefined;
          if (m) m.dead = true;
        }
      }
      rec.tick(6); // reliquary + shrines rise, rite awaits the intensity choice
      const reliquary = [...run.objectIds]
        .map((id: number) => sim.entities.get(id) as AnyEntity | undefined)
        .find(
          (o: AnyEntity | undefined) => o && run.objectState[o.id]?.kind === 'drowned_reliquary',
        );
      if (reliquary) {
        p.pos = { x: reliquary.pos.x + 1, y: reliquary.pos.y, z: reliquary.pos.z };
        p.prevPos = { ...p.pos };
        sim.rebucket(p);
        sim.delveInteract(reliquary.id); // -> delveRiteChoosePrompt (the popup cue)
      }
      sim.delveRiteChoose('easy');
      rec.tick(90); // first playback pulses stream out
      rec.snapshot('rite-started');
      rec.tick(2);
    },
  };
}

// Party loot: a need/greed roll over a party-tagged corpse carrying a premium
// item. Exercises lootCorpse -> lootRoll -> submitLootRoll resolution.
function partyLoot(): Scenario {
  return {
    name: 'party_loot',
    coverage: ['party need/greed loot roll (lootCorpse/submitLootRoll)', 'multi-player party'],
    build: () => new Sim({ seed: 1011, playerClass: 'warrior', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const a = sim.addPlayer('warrior', 'Aaa');
      const b = sim.addPlayer('mage', 'Bbb');
      sim.partyInvite(b, a);
      sim.partyAccept(b);
      teleport(sim, requireEntity(sim, a, 'parity scenario entity'), 20, 20);
      teleport(sim, requireEntity(sim, b, 'parity scenario entity'), 21, 20);
      const mob = createMob(sim.nextId++, MOBS.forest_wolf, 2, {
        x: 20,
        y: terrainHeight(20, 22, sim.cfg.seed),
        z: 22,
      }) as AnyEntity;
      mob.dead = true;
      mob.corpseTimer = FRESH_CORPSE_TIMER;
      mob.lootable = true;
      mob.tappedById = a;
      mob.loot = { copper: 0, items: [{ itemId: 'greyjaw_hide_boots', count: 1 }] };
      sim.addEntity(mob);
      rec.track(mob.id);
      sim.lootCorpse(mob.id, a);
      rec.tick(1);
      const rollEv = rec.allEvents.find(
        (e): e is Extract<SimEvent, { type: 'lootRoll' }> => e.type === 'lootRoll',
      );
      if (rollEv) {
        sim.submitLootRoll(rollEv.rollId, 'need', a);
        sim.submitLootRoll(rollEv.rollId, 'need', b);
      }
      rec.tick(2);
    },
  };
}

// L1 loot distribution: a 3-member party loots a tagged corpse carrying copper
// plus item slots, exercising every distribution path the loot slice owns:
//  - fair-split currency with a NON-ZERO remainder (100 over 3) so the
//    tryAwardCopperByFairSplit Fisher-Yates draw (rng.int(i, len-1)) FIRES -- the
//    one shared-stream draw no other scenario hits;
//  - two need-greed rolls on the premium item: one resolved need(a)/greed(b)/pass(c)
//    in party-member order (need beats greed -> a wins, two rng.int(1,100) draws),
//    one where everyone passes (returnLootRollItemToCorpse, no draw);
//  - a common item via looter-takes-all (awardSharedLootItem direct add, no roll);
//  - a personal slot only b may see (lootSlotVisibleTo skips a, then b claims it).
// Candidates come from the death-time lootRecipientIds snapshot so the candidate
// set + order are deterministic without depending on range.
function l1LootDistribution(): Scenario {
  return {
    name: 'l1_loot_distribution',
    coverage: [
      'fair-split copper with remainder (Fisher-Yates rng.int draw)',
      'need/greed/pass roll in party-member order (need beats greed)',
      'everyone-passes returnLootRollItemToCorpse',
      'looter-takes-all common item + personal-loot visibility',
    ],
    build: () => new Sim({ seed: 1021, playerClass: 'warrior', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const a = sim.addPlayer('warrior', 'Aaa');
      const b = sim.addPlayer('mage', 'Bbb');
      const c = sim.addPlayer('rogue', 'Ccc');
      sim.partyInvite(b, a);
      sim.partyAccept(b);
      sim.partyInvite(c, a);
      sim.partyAccept(c);
      teleport(sim, requireEntity(sim, a, 'parity scenario entity'), 20, 20);
      teleport(sim, requireEntity(sim, b, 'parity scenario entity'), 21, 20);
      teleport(sim, requireEntity(sim, c, 'parity scenario entity'), 22, 20);
      const mob = createMob(sim.nextId++, MOBS.forest_wolf, 2, {
        x: 20,
        y: terrainHeight(20, 22, sim.cfg.seed),
        z: 22,
      }) as AnyEntity;
      mob.dead = true;
      mob.corpseTimer = FRESH_CORPSE_TIMER;
      mob.lootable = true;
      mob.tappedById = a;
      mob.lootRecipientIds = [a, b, c];
      mob.loot = {
        copper: 100,
        items: [
          { itemId: 'greyjaw_hide_boots', count: 2 }, // uncommon -> two need-greed rolls
          { itemId: 'worn_sword', count: 1 }, // common -> looter-takes-all direct add
          { itemId: 'gnarled_staff', count: 1, personalFor: [b] }, // personal -> only b sees it
        ],
      };
      sim.addEntity(mob);
      rec.track(mob.id);
      // a loots: fair-split copper (remainder 1 -> Fisher-Yates draw), starts two
      // need-greed rolls for the premium item, takes the common item directly, and
      // is denied the personal slot.
      sim.lootCorpse(mob.id, a);
      rec.snapshot('after-loot-a');
      rec.tick(1);
      const rollIds = [
        ...new Set(
          (rec.allEvents as { type: string; rollId?: number }[])
            .filter((e) => e.type === 'lootRoll')
            .map((e) => e.rollId as number),
        ),
      ];
      rec.notes.rollIds = rollIds;
      // Roll 1: need(a) beats greed(b); c passes -> a wins (two int(1,100) draws).
      if (rollIds[0] !== undefined) {
        sim.submitLootRoll(rollIds[0], 'need', a);
        sim.submitLootRoll(rollIds[0], 'greed', b);
        sim.submitLootRoll(rollIds[0], 'pass', c);
      }
      // Roll 2: everyone passes -> item returns to the corpse as openToAll (no draw).
      if (rollIds[1] !== undefined) {
        sim.submitLootRoll(rollIds[1], 'pass', a);
        sim.submitLootRoll(rollIds[1], 'pass', b);
        sim.submitLootRoll(rollIds[1], 'pass', c);
      }
      rec.snapshot('after-rolls');
      // b claims the personal slot and the returned-to-corpse openToAll item.
      sim.lootCorpse(mob.id, b);
      rec.snapshot('after-loot-b');
      rec.tick(2);
    },
  };
}

// Master loot: a 4-member party on master loot over a corpse carrying three
// copies of a threshold-meeting drop, driving the three assignment arms below
// AND both places master loot reaches the shared rng stream (#2523: nothing
// in this file used to touch assignMasterLoot / setPartyLootMaster at all, so a
// reordered master-loot draw was invisible to the draw-order digest):
//  - DIRECT GRANT: a single assigned target takes the item, drawing NOTHING;
//  - DUPLICATE PID: a pid named twice collapses to that same single-target grant
//    instead of converting into a one-player roll, the exact input class whose
//    draw sequence #2505 (PR #2521) changed;
//  - CONVERSION: a multi-target assignment reopens the roll as a need/greed
//    contest over a strict SUBSET of the candidates (b/c/d, never the looter a),
//    whose three submitLootRoll ctx.rng.int(1,100) draws TIE at the top, so
//    resolveLootRoll's tie-break ctx.rng.int(0, tiedWinners.length - 1) -- the
//    draw a master-loot resolution can reach and a plain need/greed roll usually
//    does not -- lands in the log too.
// The seed is load-bearing: 1091 makes those three rolls tie (b and c both roll
// 97, d rolls 43), and a sweep of 1031 to 1230 found only two others that tie at
// all (1165, 1170). Nothing is ticked before the resolution, so the tie hangs
// only off the ctor + join draws, not off ambient world simulation; if a future
// change to those moves the stream, the coverage test's draw-delta assertion
// fails loudly and the seed must be re-swept (record the scenario for each
// candidate seed and keep one whose resolution spends FOUR draws, three need
// rolls plus the tie-break) rather than the tie assertion dropped. The payoff is
// that the WHOLE scenario
// draws exactly four times, all four of them master-loot draws, so its draw
// digest is a near-pure instrument for this slice.
// NOT driven here, and all zero-draw, so they would need a state-side pin rather
// than a draw delta (tests/loot_master_sim.test.ts covers each directly): the
// empty-target refusal that leaves the prompt open (#2526), the rejection of a
// caller who is not the master looter, the departed-single-target convert, the
// MASTER_LOOT_TIMEOUT convert in resolveLootRoll, removePlayerFromLootRolls's
// master-looter convert, and setPartyLootMaster's non-leader error arm.
function masterLoot(): Scenario {
  return {
    name: 'master_loot',
    coverage: [
      'setPartyLootMaster enable + threshold change',
      'startMasterLootRoll (threshold met, masterLoot prompt to the looter only)',
      'assignMasterLoot direct grant (single target, no rng draw)',
      'assignMasterLoot duplicate pid dedupes to the direct grant (#2505)',
      'convertMasterRollToNeedGreed over a candidate subset',
      'resolveLootRoll tie-break rng.int over tied need rolls',
    ],
    // Seed re-hunted 1091 -> 1326 by the release/v0.32.0 base merge, then
    // 1326 -> 1383 by the zones 1 to 3 quest-dedupe content, 1383 -> 247 by
    // the Galecrest unspawnable-quest camp fix, and 247 -> 38 when those late
    // quest camps moved onto their private scatter stream. This branch never
    // touches master-loot logic (src/sim/loot/loot_roll.ts has no commits
    // here); its extra content just moves the shared rng before the rolls, and
    // at the old seed the need rolls stopped TYING. The tie is the whole point
    // of the scenario's last coverage line (resolveLootRoll's tie-break
    // rng.int), so the seed is re-hunted to keep two rollers level rather than
    // re-recorded to whatever the new draw happens to be.
    build: () =>
      new Sim({
        seed: 38,
        playerClass: 'warrior',
        noPlayer: true,
      }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const a = sim.addPlayer('warrior', 'Aaa');
      const b = sim.addPlayer('mage', 'Bbb');
      const c = sim.addPlayer('rogue', 'Ccc');
      const d = sim.addPlayer('priest', 'Ddd');
      sim.partyInvite(b, a);
      sim.partyAccept(b);
      sim.partyInvite(c, a);
      sim.partyAccept(c);
      sim.partyInvite(d, a);
      sim.partyAccept(d);
      teleport(sim, requireEntity(sim, a, 'parity scenario entity'), 20, 20);
      teleport(sim, requireEntity(sim, b, 'parity scenario entity'), 21, 20);
      teleport(sim, requireEntity(sim, c, 'parity scenario entity'), 22, 20);
      teleport(sim, requireEntity(sim, d, 'parity scenario entity'), 23, 20);
      // Leader-only switch, both message arms: enable (looter 0 = pinned to the
      // leader, a) above the drop's quality, then lower the threshold onto it.
      sim.setPartyLootMaster(true, 0, 'epic', a);
      sim.setPartyLootMaster(true, 0, 'uncommon', a);
      const mob = createMob(sim.nextId++, MOBS.forest_wolf, 2, {
        x: 20,
        y: terrainHeight(20, 22, sim.cfg.seed),
        z: 22,
      }) as AnyEntity;
      mob.dead = true;
      mob.corpseTimer = FRESH_CORPSE_TIMER;
      mob.lootable = true;
      mob.tappedById = a;
      mob.lootRecipientIds = [a, b, c, d];
      // Three uncommon copies: one per assignment arm below. Master loot outranks
      // need-greed in awardSharedLootItem, so each copy opens a curate-phase roll.
      mob.loot = { copper: 0, items: [{ itemId: 'greyjaw_hide_boots', count: 3 }] };
      sim.addEntity(mob);
      rec.track(mob.id);
      sim.lootCorpse(mob.id, a);
      rec.snapshot('master-rolls-open');
      const rollIds = [
        ...new Set(
          (rec.allEvents as { type: string; rollId?: number }[])
            .filter((e) => e.type === 'masterLoot')
            .map((e) => e.rollId as number),
        ),
      ];
      rec.notes.rollIds = rollIds;
      rec.notes.pids = { a, b, c, d };
      // A candidate trying to vote on a roll still in its curate phase is refused
      // by submitLootRoll's master-loot guard, and refused BEFORE the int(1,100)
      // draw. This frame pins that the attempt costs zero draws, so hoisting that
      // draw above the guard (the classic early-bail reorder) reddens the gate.
      // BOTH choice kinds are tried: a 'need' would draw if the guard let it
      // through (so the rng stream detects that), but a 'pass' never draws at any
      // callsite, so nothing in the trace would notice a guard that admitted one.
      // The recorded choice count below is what covers that second arm; it is read
      // from pendingLootRolls, which the trace deliberately never samples.
      if (rollIds[2] !== undefined) {
        sim.submitLootRoll(rollIds[2], 'need', d);
        sim.submitLootRoll(rollIds[2], 'pass', b);
        rec.notes.refusedChoiceCount =
          asHarness(sim).pendingLootRolls.get(rollIds[2])?.choices.size ?? -1;
      }
      rec.snapshot('curate-phase-vote-refused');
      // Arm 1: one target -> direct grant to b. No rng draw.
      if (rollIds[0] !== undefined) sim.assignMasterLoot(rollIds[0], [b], a);
      rec.snapshot('assigned-direct');
      // Arm 2: c named twice -> deduped to the same direct grant. No rng draw.
      if (rollIds[1] !== undefined) sim.assignMasterLoot(rollIds[1], [c, c], a);
      rec.snapshot('assigned-duplicate-pid');
      // Arm 3: three targets -> the roll converts to need/greed for that subset.
      if (rollIds[2] !== undefined) sim.assignMasterLoot(rollIds[2], [b, c, d], a);
      rec.snapshot('assigned-converted');
      // The third submit fills the choice map and resolves: three int(1,100)
      // draws, then the tie-break int(0,1) between b and c.
      if (rollIds[2] !== undefined) {
        sim.submitLootRoll(rollIds[2], 'need', b);
        sim.submitLootRoll(rollIds[2], 'need', c);
        sim.submitLootRoll(rollIds[2], 'need', d);
      }
      rec.snapshot('roll-resolved');
      rec.tick(2);
    },
  };
}

// Entity roster (E1): the spawn/despawn/decay plumbing, the delayed-event drain,
// and the outdoor player release-spirit path. Spawns mobs via addEntity, expires
// them through BOTH despawn branches (despawnTimer + the idle-despawn timer on a
// DAMAGE_IDLE_DESPAWN mob) so the prologue collect-then-drop loop fires; schedules
// three delayed events (due+fires, due+guard-fails-and-drops, future+stays-pending)
// so emitDueDelayedEvents exercises every branch; then kills the player, releases the
// spirit (rises as a ghost at the nearest graveyard), and resurrects at the Spirit
// Healer (in place, with Resurrection Sickness at level 10).
function entityRoster(): Scenario {
  return {
    name: 'entity_roster',
    coverage: [
      'addEntity roster + spatial grids',
      'despawn prologue: despawnTimer + DAMAGE_IDLE_DESPAWN idle-despawn (collect-then-drop)',
      'emitDueDelayedEvents drain (fires / guard-drops / stays-pending)',
      'releaseSpirit ghost release + Spirit Healer resurrect (Resurrection Sickness)',
    ],
    sampleEvery: 2,
    build: () => new Sim({ seed: 1012, playerClass: 'warrior', autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      sim.setPlayerLevel(10);
      const p = sim.player as AnyEntity;
      beef(p);
      // (1a) despawnTimer churn: a far, quiescent mob set to expire in ~2 ticks.
      const ghost = spawnMob(sim, 'forest_wolf', 2, p.pos.x + 200, p.pos.y, p.pos.z + 200);
      ghost.hostile = false;
      ghost.despawnTimer = 0.1;
      rec.track(ghost.id);
      // (1b) idle-despawn churn: a DAMAGE_IDLE_DESPAWN mob, idle + out of combat,
      // with its idle timer pre-seeded so the second despawn branch fires.
      const guard = spawnMob(sim, 'varkas_boneguard', 30, p.pos.x - 200, p.pos.y, p.pos.z - 200);
      guard.hostile = false;
      guard.inCombat = false;
      guard.damageIdleDespawnTimer = 0.1;
      rec.track(guard.id);
      rec.notes.ghostId = ghost.id;
      rec.notes.guardId = guard.id;
      // (2) delayed-event drain: one due+fires, one due+guard-false (dropped), one
      // future (stays pending). delayedEvents is the field this slice owns.
      const delayed = asHarness(sim).delayedEvents;
      delayed.push({ at: sim.time + 0.05, event: { type: 'respawn', pid: p.id } });
      delayed.push({
        at: sim.time + 0.05,
        event: { type: 'respawn', pid: p.id },
        guard: () => false,
      });
      delayed.push({ at: sim.time + 100, event: { type: 'respawn', pid: p.id } });
      rec.tick(5); // both mobs despawn (0.1s) and the due delayed events resolve
      rec.snapshot('post-churn');
      // (4) outdoor release-spirit -> rise as a ghost at the nearest graveyard, then
      // resurrect at the Spirit Healer (in place, with Resurrection Sickness at lvl 10).
      p.hp = 1;
      p.dead = true;
      sim.releaseSpirit();
      rec.snapshot('ghost-release');
      // Turn the ghost first so the golden can see the in-place revive keep its heading
      // (revive_facing.ts); with facing 0 throughout, old and new code trace the same.
      p.facing = Math.PI / 2;
      p.prevFacing = Math.PI / 2;
      sim.resurrectAtSpiritHealer();
      rec.snapshot('healer-resurrect');
      rec.tick(2);
    },
  };
}

// Delve player death (E1, merged E2): the in-delve release-spirit path. First death
// respawns at the module entry at 50% hp; a second death in the same run fails the
// run (no respawn) and ejects to the board door.
function delveDeath(): Scenario {
  return {
    name: 'delve_death',
    coverage: [
      'releaseSpiritInDelve first death (50% hp respawn at module entry, ~16345)',
      'releaseSpiritInDelve second death fails the run (deathsThisRun >= 2)',
      'rebucket after delve respawn teleport',
    ],
    sampleEvery: 5,
    build: () => new Sim({ seed: 1013, playerClass: 'rogue', autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const def = DELVES.collapsed_reliquary;
      sim.setPlayerLevel(def.minLevel);
      const p = sim.player as AnyEntity;
      beef(p);
      teleport(sim, p, def.doorPos.x, def.doorPos.z);
      sim.enterDelve('collapsed_reliquary', 'normal');
      const run = sim.delveRunForPlayer(sim.playerId);
      if (!run) {
        rec.tick(2);
        return;
      }
      run.bountiful = false; // pin against the rare coffer roll
      run.modules = ['reliquary_finale'];
      run.moduleIndex = 0;
      asHarness(sim).spawnDelveModule(run);
      // First death: 50% hp respawn at the module entry.
      p.dead = true;
      sim.releaseSpirit();
      rec.snapshot('delve-first-release');
      // Second death in the same run: fails the run (delveFailed, ejected).
      const e2 = sim.entities.get(sim.playerId) as AnyEntity;
      e2.dead = true;
      sim.releaseSpirit();
      rec.tick(2); // failDelveRun's delveFailed is queued, drained on the next tick
      rec.snapshot('delve-fail');
    },
  };
}

// C1 damage core: kill a player who is mid-cast inside a fiesta. Pins the
// dealDamage cross-team lethal arm's emit-THEN-fiestaTakedown order, plus the
// mid-cast interaction both ways: a non-lethal hit on a normal cast pushes the cast
// back (pushbackCast ~5664) and a non-lethal hit on the fishing cast cancels it
// (cancelCast ~5663). Mirrors the fiesta matchmaking flow so the match reaches
// active before the takedown.
function fiestaMidcastKill(): Scenario {
  return {
    name: 'fiesta_midcast_kill',
    coverage: [
      'dealDamage fiesta mid-cast pushback (pushbackCast ~5664)',
      'dealDamage fiesta mid-cast fishing-cancel (cancelCast ~5663)',
      'dealDamage fiesta cross-team takedown emit-then-fiestaTakedown order (~5512-5525)',
      'fiesta lifesteal augment arm (~5499)',
      'multi-player fiesta meta',
    ],
    sampleEvery: 25,
    build: () => new Sim({ seed: 1014, playerClass: 'warrior', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const classes: Array<'warrior' | 'mage' | 'rogue' | 'hunter'> = [
        'warrior',
        'mage',
        'rogue',
        'hunter',
      ];
      const pids = classes.map((c, i) => sim.addPlayer(c, `F${i}`));
      pids.forEach((pid, i) => {
        teleport(sim, requireEntity(sim, pid, 'parity scenario entity'), i * 4, -40);
      });
      pids.forEach((pid) => {
        sim.arenaQueueJoin(pid, 'fiesta');
      });
      rec.tick(1);
      for (let i = 0; i < 20 * 10; i++) {
        rec.tick(1);
        const m = sim.arenaMatchFor(pids[0]);
        if (m && m.state === 'active') break;
      }
      const match = sim.arenaMatchFor(pids[0]);
      if (match?.fiesta && match.teamA.length && match.teamB.length) {
        const killer = sim.entities.get(match.teamA[0]) as AnyEntity;
        const victim = sim.entities.get(match.teamB[0]) as AnyEntity;
        beef(victim, 5000); // survive the two non-lethal cast-interrupt hits
        // (a) mid-cast pushback: a normal (non-fishing) cast, hit non-lethally.
        victim.castingAbility = 'fireball';
        victim.castRemaining = 2;
        victim.castTotal = 2;
        victim.channeling = false;
        sim.dealDamage(killer, victim, 50, false, 'physical', null, 'hit');
        rec.snapshot('midcast-pushback');
        // (b) mid-cast fishing cancel: the fishing cast is cancelled, not pushed.
        victim.castingAbility = FISHING_CAST_ID;
        victim.castRemaining = 5;
        victim.channeling = false;
        sim.dealDamage(killer, victim, 50, false, 'physical', null, 'hit');
        rec.snapshot('midcast-fishcancel');
        // (c) lethal cross-team hit: hp=0 -> emit damage -> fiestaTakedown -> return.
        victim.castingAbility = 'fireball';
        victim.castRemaining = 2;
        victim.castTotal = 2;
        victim.channeling = false;
        sim.dealDamage(killer, victim, victim.maxHp + 50, false, 'physical', null, 'hit');
        rec.notes.fiestaVictimPid = victim.id;
        rec.notes.fiestaKillerPid = killer.id;
        rec.snapshot('takedown');
        rec.tick(1);
      }
      rec.tick(20 * 2);
    },
  };
}

// Quest kill-credit (Q1): accept a kill quest at its giver NPC (driving
// finalizeQuestAccept's onInventoryChangedForQuests), then slay the target mob one
// at a time so handleDeath's party-credit loop fires onMobKilledForQuests (counts++
// + questProgress) until checkQuestReady promotes active -> ready; finally turn the
// quest in at the NPC for its xp + copper. Pins the quest-credit trio's kill path and
// the promotion arm of checkQuestReady.
function questKillCredit(): Scenario {
  return {
    name: 'quest_kill_credit',
    coverage: [
      'onMobKilledForQuests kill credit via handleDeath party loop (~5925)',
      'checkQuestReady promotion (active -> ready)',
      'acceptQuest -> finalizeQuestAccept -> onInventoryChangedForQuests',
      'turnInQuest (xp + copper reward)',
    ],
    build: () => new Sim({ seed: 1014, playerClass: 'warrior', autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      sim.setPlayerLevel(10);
      const p = sim.player as AnyEntity;
      beef(p);
      const quest = QUESTS.q_wolves;
      // Accept at the giver NPC (marshal_redbrook): exercises finalizeQuestAccept's
      // onInventoryChangedForQuests foreign call.
      const giver = [...sim.entities.values()].find(
        (e: AnyEntity) => e.kind === 'npc' && e.templateId === quest.giverNpcId,
      ) as AnyEntity | undefined;
      if (giver) teleport(sim, p, giver.pos.x, giver.pos.z);
      sim.acceptQuest('q_wolves', sim.playerId);
      rec.snapshot('quest-accepted');
      // Slay each Forest Wolf one at a time (only one alive, so frenzyPackmates finds
      // no living packmate), crediting the player on every death.
      const need = quest.objectives[0].count; // 8
      for (let i = 0; i < need; i++) {
        const wolf = spawnMob(sim, 'forest_wolf', 2, p.pos.x + 2, p.pos.y, p.pos.z);
        wolf.tappedById = p.id;
        lethal(sim, p, wolf);
        rec.tick(1); // flush the kill's credit events; sample progress
      }
      rec.snapshot('quest-ready');
      // Turn in at the NPC (giver is also the turn-in for q_wolves).
      if (giver) teleport(sim, p, giver.pos.x, giver.pos.z);
      sim.turnInQuest('q_wolves', sim.playerId);
      rec.snapshot('quest-turned-in');
      rec.tick(2);
    },
  };
}

// C1 damage core: multiple classes wound a frenzyOnHit mob so maybeFrenzyOnHit (the
// ONLY rng draw in this slice) fires once per qualifying hit, pinning that draw at
// its global stream position. The frenzy chance is forced to 1 (the draw still
// happens; it just makes the blood_frenzy buff land deterministically so the push +
// refresh branches both run) and restored afterward (MOBS is a process-wide
// singleton). dealDamage is called directly per class source.
function multiClassFrenzy(): Scenario {
  return {
    name: 'multi_class_frenzy',
    coverage: [
      'dealDamage -> maybeFrenzyOnHit rng draw (the only in-slice draw, ~5651/5702)',
      'blood_frenzy push then refresh branches',
      'amp stack + threat handoff + tap rights across multiple attackers',
      'multi-class sources: warrior/mage/rogue',
    ],
    sampleEvery: 5,
    build: () => new Sim({ seed: 1015, playerClass: 'warrior', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const classes: Array<'warrior' | 'mage' | 'rogue'> = ['warrior', 'mage', 'rogue'];
      const pids = classes.map((c, i) => sim.addPlayer(c, `M${i}`));
      pids.forEach((pid, i) => {
        const e = sim.entities.get(pid) as AnyEntity;
        teleport(sim, e, i * 2, -30);
        beef(e); // keep every attacker alive while the mob swings back
      });
      const lead = sim.entities.get(pids[0]) as AnyEntity;
      const greyjaw = spawnMob(sim, 'old_greyjaw', 6, lead.pos.x + 1, lead.pos.y, lead.pos.z + 2);
      beef(greyjaw, 200000);
      greyjaw.hostile = true;
      rec.track(greyjaw.id);
      rec.notes.greyjawId = greyjaw.id;

      const greyTrait = MOBS.old_greyjaw.frenzyOnHit;
      const greyOrig = greyTrait ? greyTrait.chance : undefined;
      try {
        if (greyTrait) greyTrait.chance = 1;
        for (let round = 0; round < 4; round++) {
          for (const pid of pids) {
            const e = sim.entities.get(pid) as AnyEntity;
            sim.dealDamage(e, greyjaw, 30, false, 'physical', null, 'hit');
          }
          rec.snapshot(`frenzy-round-${round}`);
        }
      } finally {
        if (greyTrait && greyOrig !== undefined) greyTrait.chance = greyOrig;
      }
      rec.tick(10);
    },
  };
}

// Mob target selection + threat switching (M1): the per-tick target picker and the
// threat-switch rules that decide which player a mob hits and when a taunt or
// pull-over forces a swap. Drives updateMobTarget through the 110% melee and 130%
// ranged pull-over branches (plus the strict-boundary no-switch), the forced-target/
// taunt branch and its forcedTargetTimer expiry, then retargetMob through both the
// highest-threat pick and the prune-to-evade path (which also exercises the two new
// Nythraxis-add seam callbacks via a non-add mob, where they no-op). One hostile mob
// and three players each hold different threat; the mob + players are tracked so
// aggroTargetId, the threat table, forcedTargetTimer/Id, and aiState are pinned every
// snapshot. The four methods draw no rng, so this scenario pins their STATE decisions
// (the surrounding mob-AI draw order is already pinned by affix_mob / the solo runs).
function mobTargeting(): Scenario {
  return {
    name: 'mob_targeting',
    coverage: [
      'updateMobTarget 110% melee pull-over (MELEE_SWITCH_MULT, inMelee MELEE_RANGE*1.2)',
      'updateMobTarget 130% ranged pull-over (RANGED_SWITCH_MULT) + strict-boundary no-switch',
      'forced-target/taunt branch + forcedTargetTimer -= DT expiry + forcedTargetId clear',
      'retargetMob highest-threat pick + prune-to-evade (highestThreatTarget delete-during-iterate)',
      'nythraxisAddFallbackTarget / scheduleNythraxisAddDespawnIfBossReset seam callbacks (non-add -> no-op)',
    ],
    sampleEvery: 2,
    build: () => new Sim({ seed: 1014, playerClass: 'warrior', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const tankId = sim.addPlayer('warrior', 'Tank');
      const bruiserId = sim.addPlayer('rogue', 'Bruiser');
      const casterId = sim.addPlayer('mage', 'Caster');
      const tank = sim.entities.get(tankId) as AnyEntity;
      const bruiser = sim.entities.get(bruiserId) as AnyEntity;
      const caster = sim.entities.get(casterId) as AnyEntity;
      beef(tank);
      beef(bruiser);
      beef(caster);
      const mob = spawnMob(sim, 'forest_wolf', 5, 0, terrainHeight(0, 0, sim.cfg.seed), 0);
      beef(mob, 50000);
      mob.hostile = true;
      rec.track(mob.id, tankId, bruiserId, casterId);
      rec.notes.mobId = mob.id;
      rec.notes.tankId = tankId;
      rec.notes.bruiserId = bruiserId;
      rec.notes.casterId = casterId;
      // tank + bruiser inside MELEE_RANGE*1.2 (=6) of the mob; caster well outside.
      teleport(sim, tank, 2, 0);
      teleport(sim, bruiser, -2, 0);
      teleport(sim, caster, 0, 20);

      // Baseline: mob on the tank (highest threat); no one is over a switch threshold.
      mob.threat.set(tankId, 100);
      mob.threat.set(bruiserId, 50);
      mob.threat.set(casterId, 50);
      mob.aggroTargetId = tankId;
      mob.aiState = 'attack';
      mob.inCombat = true;
      asHarness(sim).updateMobTarget(mob);
      rec.snapshot('baseline-tank');

      // 110% melee pull-over: bruiser (in melee) crosses 110% of the tank's 100.
      mob.threat.set(bruiserId, 120);
      asHarness(sim).updateMobTarget(mob);
      rec.notes.afterMelee = mob.aggroTargetId;
      rec.snapshot('melee-pullover');

      // Ranged strict boundary: caster at EXACTLY 130% does NOT pull (strict `>`).
      mob.aggroTargetId = tankId;
      mob.threat.set(bruiserId, 50);
      mob.threat.set(casterId, 130);
      asHarness(sim).updateMobTarget(mob);
      rec.notes.afterRangedBoundary = mob.aggroTargetId;
      rec.snapshot('ranged-boundary-no-switch');

      // 130% ranged pull-over: caster (out of melee) crosses 130% of the tank's 100.
      mob.aggroTargetId = tankId;
      mob.threat.set(casterId, 140);
      asHarness(sim).updateMobTarget(mob);
      rec.notes.afterRanged = mob.aggroTargetId;
      rec.snapshot('ranged-pullover');

      // Forced-target/taunt branch: lock the mob onto the tank despite the caster's
      // higher threat. The branch decrements the timer and early-returns first.
      mob.aggroTargetId = casterId;
      mob.forcedTargetId = tankId;
      mob.forcedTargetTimer = 3;
      asHarness(sim).updateMobTarget(mob);
      rec.notes.afterTauntForced = mob.aggroTargetId;
      rec.snapshot('taunt-forced');

      // Timer about to expire: this call still honors the forced target (returns
      // before the clear), but the `-= DT` drives forcedTargetTimer negative.
      mob.forcedTargetTimer = DT / 2;
      asHarness(sim).updateMobTarget(mob);
      rec.snapshot('taunt-decrement');

      // Timer expired: forcedTargetId clears and the threat scan reclaims the caster.
      asHarness(sim).updateMobTarget(mob);
      rec.notes.afterTauntExpired = mob.aggroTargetId;
      rec.snapshot('taunt-expired');

      // retargetMob: with living threat it grabs the highest (caster) and chases.
      asHarness(sim).retargetMob(mob);
      rec.notes.afterRetarget = mob.aggroTargetId;
      rec.snapshot('retarget-highest');

      // retargetMob with only stale (missing-entity) threat: highestThreatTarget
      // prunes every entry mid-iterate -> no living target -> (non-add, so both
      // Nythraxis seam callbacks no-op) -> evade home with an empty threat table.
      mob.threat.clear();
      mob.threat.set(900001, 30);
      mob.threat.set(900002, 10);
      mob.aggroTargetId = casterId;
      mob.aiState = 'chase';
      asHarness(sim).retargetMob(mob);
      rec.notes.finalAiState = mob.aiState;
      rec.snapshot('retarget-evade');
    },
  };
}

// Quest collect-credit + turn-in (Q1): accept a collect quest at its NPC, gather the
// objective item one at a time so each addItem drives onInventoryChangedForQuests
// (counts++ + questProgress) until checkQuestReady promotes active -> ready; then drop
// one item so removeItem demotes ready -> active (the demotion arm), re-collect it, and
// finally turn the quest in (turnInQuest's removeItem re-fires onInventoryChangedForQuests
// before granting xp + copper). Pins the collect path and BOTH arms of checkQuestReady.
function questCollectTurnIn(): Scenario {
  return {
    name: 'quest_collect_turnin',
    coverage: [
      'onInventoryChangedForQuests via addItem/removeItem inventory hub (~9782/9800)',
      'checkQuestReady promotion AND demotion (ready <-> active)',
      'acceptQuest -> finalizeQuestAccept -> onInventoryChangedForQuests',
      'turnInQuest -> removeItem -> onInventoryChangedForQuests (xp + copper)',
    ],
    build: () => new Sim({ seed: 1015, playerClass: 'warrior', autoEquip: false }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const p = sim.player as AnyEntity;
      const quest = QUESTS.q_boars;
      const objective = quest.objectives[0];
      if (objective.type !== 'collect') throw new Error('q_boars must collect boar_hide');
      const item = objective.itemId;
      const need = objective.count; // 5
      const npc = [...sim.entities.values()].find(
        (e: AnyEntity) => e.kind === 'npc' && e.templateId === quest.giverNpcId,
      ) as AnyEntity | undefined;
      if (npc) teleport(sim, p, npc.pos.x, npc.pos.z);
      sim.acceptQuest('q_boars', sim.playerId);
      rec.snapshot('quest-accepted');
      // Collect to completion, one hide at a time: each addItem drives the inventory
      // hub -> onInventoryChangedForQuests; the last one promotes the quest to ready.
      for (let i = 0; i < need; i++) {
        sim.addItem(item, 1, sim.playerId);
      }
      rec.snapshot('collect-ready');
      // Demotion arm: drop one hide -> onInventoryChangedForQuests recomputes have < count
      // -> checkQuestReady demotes ready -> active.
      sim.removeItem(item, 1, sim.playerId);
      rec.snapshot('collect-demoted');
      // Re-collect the dropped hide -> ready again.
      sim.addItem(item, 1, sim.playerId);
      rec.snapshot('collect-re-ready');
      // Turn in at the NPC: turnInQuest removes the collected items (re-firing
      // onInventoryChangedForQuests) then grants xp + copper.
      if (npc) teleport(sim, p, npc.pos.x, npc.pos.z);
      sim.turnInQuest('q_boars', sim.playerId);
      rec.snapshot('quest-turned-in');
      rec.tick(2);
    },
  };
}

// Quest link-share + abandon (W4): the two quest verbs no other parity scenario
// drives. Two players, NO proximity needed for the linked path. First the share is
// rejected by the party gate (acceptLinkedQuest's myParty/sharerParty check) and an
// abandon of an unheld quest hits the early-return guard (no emit); then A invites B
// into a party and the share goes through (finalizeQuestAccept's questLog.set + the
// fallback re-grant loop + the accept log, plus the sharer notice back to A); finally
// B abandons the held quest (questLog.delete + the 'Quest abandoned' log). q_wolves is
// shareable (no `shareable:false`), level-gateless, and prereq-free, so it is
// 'available' to a fresh player. Draws NO rng, so the draw-order digest must stay
// byte-identical across the move.
function questLinkAbandon(): Scenario {
  return {
    name: 'quest_link_abandon',
    coverage: [
      'acceptLinkedQuest party-gate: not-in-party error then in-party share',
      'finalizeQuestAccept via the linked-share path (questLog.set + fallback re-grant + sharer notice)',
      'abandonQuest questLog.delete + log emit, plus the not-in-log early-return guard',
    ],
    build: () => new Sim({ seed: 1017, playerClass: 'warrior', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const a = sim.addPlayer('warrior', 'Aleph'); // sharer
      const b = sim.addPlayer('mage', 'Bet'); // acceptor
      teleport(sim, requireEntity(sim, a, 'parity scenario entity'), 20, 20);
      teleport(sim, requireEntity(sim, b, 'parity scenario entity'), 21, 20);
      rec.notes.a = a;
      rec.notes.b = b;
      const questId = 'q_wolves';
      // 1. Not partied yet: the party gate rejects the linked accept (error, no quest).
      sim.acceptLinkedQuest(questId, a, b);
      rec.snapshot('link-no-party');
      // 2. Abandon a quest B does not hold: the `!questLog.has` early-return (no emit).
      sim.abandonQuest(questId, b);
      rec.snapshot('abandon-noop');
      // 3. Form a party (A invites, B accepts).
      sim.partyInvite(b, a);
      sim.partyAccept(b);
      rec.snapshot('partied');
      // 4. In party + quest available: the share goes through (finalizeQuestAccept
      //    re-grant + accept log, plus the sharer notice to A).
      sim.acceptLinkedQuest(questId, a, b);
      rec.snapshot('link-accepted');
      // 5. B abandons the quest it now holds (questLog.delete + 'Quest abandoned' log).
      sim.abandonQuest(questId, b);
      rec.snapshot('abandoned');
      rec.tick(2);
    },
  };
}

// Party/raid state machine (A1): the full social flow, which draws NO rng of its
// own. Forms a party of five, converts it to a raid, fills to a second subgroup,
// moves a member across groups, then hands off leadership and drains the roster to
// a disband. Pins the party emit stream (invite + join/convert/move/leave/handoff/
// disband logs) in order; partyOf must keep resolving after the move. The draw-order
// digest must stay byte-identical (this slice never touches rng), so any drift means
// a surrounding draw shifted.
function partyRaid(): Scenario {
  return {
    name: 'party_raid',
    coverage: [
      'partyInvite/partyAccept party formation (~11864/11901)',
      'convertPartyToRaid full-party gate (RAID_MIN) + normalizeRaidGroups',
      'raid fill to two subgroups (nextRaidGroupFor) + moveRaidMember (RAID_GROUP_MAX)',
      'removeFromParty leadership handoff + disband + partyOf via SimContext',
    ],
    build: () => new Sim({ seed: 1014, playerClass: 'warrior', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const a = sim.addPlayer('warrior', 'Aaa');
      const b = sim.addPlayer('mage', 'Bbb');
      const c = sim.addPlayer('rogue', 'Ccc');
      const d = sim.addPlayer('hunter', 'Ddd');
      const e = sim.addPlayer('warlock', 'Eee');
      const f = sim.addPlayer('paladin', 'Fff');
      const g = sim.addPlayer('warrior', 'Ggg');
      rec.track(a, b, c, d, e, f, g);
      // 1) a invites four; each accepts -> a full party of five.
      for (const m of [b, c, d, e]) {
        sim.partyInvite(m, a);
        sim.partyAccept(m);
      }
      rec.snapshot('party-of-5');
      // 2) convert the full party to a raid (requires RAID_MIN members).
      sim.convertPartyToRaid(a);
      rec.snapshot('raid');
      // 3) invite two more; subgroup 1 is full (5) so they land in subgroup 2.
      for (const m of [f, g]) {
        sim.partyInvite(m, a);
        sim.partyAccept(m);
      }
      rec.snapshot('raid-of-7');
      // 4) move a subgroup-1 member into subgroup 2.
      sim.moveRaidMember(b, 2, a);
      rec.snapshot('moved');
      // 5) the leader leaves -> leadership hands off to the first remaining member.
      sim.partyLeave(a);
      rec.snapshot('leader-left');
      // 6) drain the rest; the last departure triggers the disband branch.
      for (const m of [c, d, e, f, g]) sim.partyLeave(m);
      rec.snapshot('disband');
    },
  };
}

// Talent application (G1a): exercise every sim-side talent method (applyTalents /
// respec / saveLoadout + switchLoadout / setSpec) on a max-level warrior so the flat
// canonical row modifiers re-bake and the known-ability list flips on each change. Drives
// NO rng (talent application is deterministic validation + struct baking), so the draw
// digest stays empty/byte-identical across the extraction. Pure snapshots, no ticks, so
// the player never enters combat and the talent-lock guard never trips.
function talentsProgression(): Scenario {
  return {
    name: 'talents_progression',
    coverage: [
      'applyTalents valid spec+rows build (G1a) + recomputeTalents flat-struct bake',
      'respec wipes row choices, keeps spec',
      'saveLoadout (object-alloc overload) + switchLoadout (2 of 4 slots)',
      'setSpec preserves class-wide row choices',
      'refreshKnownAbilities(announce=false): known-ability list flips per change',
    ],
    sampleEvery: 2,
    build: () => new Sim({ seed: 1014, playerClass: 'warrior', autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      sim.setPlayerLevel(MAX_LEVEL); // enough talent points for a spec'd build
      // (1) Apply a valid Arms build: the flat talentMods bakes + known list changes.
      sim.applyTalents({
        spec: 'arms',
        rows: {
          5: 'war_row_double_charge',
          8: 'war_row_die_by_the_sword',
        },
      });
      rec.snapshot('apply-arms');
      // (2) Respec: row choices wiped, spec retained.
      sim.respec();
      rec.snapshot('respec');
      // (3) Save the respec'd build as a loadout (the HUD positional-alloc overload),
      // apply a different build, then switch back to slot 0.
      sim.saveLoadout('Arms', ['mortal_strike', 'overpower', null], {
        spec: 'arms',
        rows: { 8: 'war_row_die_by_the_sword' },
      });
      sim.applyTalents({ spec: 'arms', rows: { 8: 'war_row_victory_rush' } });
      rec.snapshot('second-build');
      sim.switchLoadout(0);
      rec.snapshot('switch-loadout');
      // (4) Set spec to Fury: the class-wide level-8 choice stays selected.
      sim.setSpec('fury');
      rec.snapshot('set-spec');
    },
  };
}

// The four newest warrior choice-row talents end to end, pinning their rng draw
// sites in global stream order: Double Charge's spend + sequential recharge
// bookkeeping (abilityCharges via casting_lifecycle / updateTimers),
// Intimidating Shout's aoeFear flee-heading draws with Lingering Dread's break
// threshold armed, Victor's Surge's on-kill window aura + selfHealPctMax heal,
// and Bladestorm's self-centered channel (per-tick position pulse + damage
// draws). Restored from the pre-revert payload (f274835b1^): pickRowTalent(row
// index) became selectTalentRow(row LEVEL), and the payload's
// entity.charges.get(id).spent bookkeeping moved to Entity.abilityCharges.
function warriorRowCapstones(): Scenario {
  return {
    name: 'warrior_row_capstones',
    coverage: [
      'intervene: friendly-target charge, ally absorb, no rage and no combat entry',
      'aoeFear headings + Lingering Dread breakThreshold',
      'victory rush on-kill window + selfHealPctMax',
      'bladestorm self-centered channel ticks',
    ],
    sampleEvery: 4,
    build: () => new Sim({ seed: 1015, playerClass: 'warrior', autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      sim.setPlayerLevel(MAX_LEVEL);
      // Frozen option id; the level-5 row now grants Intervene, not Double Charge.
      sim.selectTalentRow(5, 'war_row_double_charge');
      sim.selectTalentRow(8, 'war_row_victory_rush');
      sim.selectTalentRow(11, 'war_row_lingering_dread');
      sim.selectTalentRow(20, 'war_row_bladestorm');
      const p = sim.player as AnyEntity;
      beef(p);
      // Anchor everything on the nearest ambient camp mob's clearing: known
      // walkable, line-of-sight-clear ground (charging from the raw spawn
      // point hits props at this seed).
      const anchor = [...sim.entities.values()].find(
        (e) => (e as AnyEntity).kind === 'mob' && !(e as AnyEntity).dead,
      ) as AnyEntity;
      const ax = anchor.pos.x;
      const az = anchor.pos.z;
      const mobA = spawnMob(sim, 'forest_wolf', 8, ax, anchor.pos.y, az);
      const mobB = spawnMob(sim, 'forest_wolf', 8, ax + 3, anchor.pos.y, az);
      beef(mobA, 8000);
      beef(mobB, 8000);
      rec.track(mobA.id);
      rec.track(mobB.id);
      // Onrush: the hostile charge, unchanged by the level-5 row swap. Recorded here
      // so the trace still pins the rage grant and the combat entry the friendly
      // branch below must NOT take.
      teleport(sim, p, ax - 12, az);
      sim.targetEntity(mobA.id);
      face(p, mobA);
      p.resource = 0;
      sim.castAbility('charge');
      rec.tick(8);
      rec.notes.onrushRage = p.resource > 0;
      rec.notes.onrushInCombat = p.inCombat === true;
      rec.snapshot('onrush-landed');
      // Intervene: the same charge effect against a FRIENDLY player. It repositions
      // the warrior and shields the ally, but mints no rage and never flags combat.
      const allyPid = sim.addPlayer('priest', 'Warden');
      const ally = sim.entities.get(allyPid) as AnyEntity;
      teleport(sim, p, ax - 12, az);
      teleport(sim, ally, ax - 12, az + 15);
      p.resource = 0;
      p.inCombat = false;
      p.combatTimer = 999;
      p.autoAttack = false;
      p.gcdRemaining = 0;
      sim.targetEntity(ally.id);
      face(p, ally);
      const gapBefore = Math.hypot(p.pos.x - ally.pos.x, p.pos.z - ally.pos.z);
      sim.castAbility('intervene');
      // CAST-TIME anchors. A friendly cast resolves its effects inline, so the absorb,
      // the (absent) rage grant, and the (absent) combat entry all land on this line.
      // They must be read BEFORE ticking: the wolves engaged by the Onrush above are
      // still live, so within a tick or two they will soak the ally's shield and drag
      // the warrior back into combat for reasons that have nothing to do with Intervene.
      // Fresh lookups because assigning the flags above narrows their literal types.
      const atCast = sim.entities.get(p.id) as AnyEntity;
      rec.notes.interveneShield = ally.auras.find((a) => a.kind === 'absorb')?.value;
      rec.notes.interveneRage = atCast.resource;
      rec.notes.interveneInCombat = atCast.inCombat;
      rec.tick(16);
      // ARRIVAL anchors: the rush is forced movement over several ticks, and the
      // auto-attack engage (suppressed for a friendly target) fires when it lands.
      const onArrival = sim.entities.get(p.id) as AnyEntity;
      rec.notes.interveneClosed =
        Math.hypot(onArrival.pos.x - ally.pos.x, onArrival.pos.z - ally.pos.z) < gapBefore;
      rec.notes.interveneAutoAttack = onArrival.autoAttack;
      rec.snapshot('intervene-landed');
      rec.tick(8);
      // Intimidating Shout with the Lingering Dread threshold armed: both wolves
      // are inside the 8yd shout (two flee-heading rng draws).
      teleport(sim, p, mobA.pos.x - 3, mobA.pos.z);
      p.resource = 50;
      p.gcdRemaining = 0;
      sim.castAbility('intimidating_shout');
      // Record the fear AT APPLY. Reading it from end-of-run state only worked
      // while the fear was 8 sec: the Victory Rush and Bladestorm legs below run
      // over five seconds, so a 4 sec fear is long expired by then and the
      // coverage anchor silently found nothing to assert on.
      {
        const feared = [...sim.entities.values()].find((e) =>
          (e as AnyEntity).auras.some((a) => a.id === 'fear_incap'),
        ) as AnyEntity | undefined;
        const fear = feared?.auras.find((a) => a.id === 'fear_incap');
        rec.notes.fearApplied = fear !== undefined;
        rec.notes.fearDuration = fear?.duration;
        rec.notes.fearBreaksOnDamage = fear?.breaksOnDamage === true;
        rec.notes.fearBreakThreshold = fear?.breakThreshold;
      }
      rec.snapshot('feared');
      rec.tick(8);
      // Victor's Surge: a lethal blow opens the window; the strike on a fresh
      // dummy heals 20% of max health and consumes it.
      const prey = spawnMob(sim, 'forest_wolf', 2, p.pos.x + 2, p.pos.y, p.pos.z);
      rec.track(prey.id);
      sim.targetEntity(prey.id);
      face(p, prey);
      lethal(sim, p, prey);
      const dummy = spawnMob(sim, 'forest_wolf', 8, p.pos.x + 2.5, p.pos.y, p.pos.z);
      beef(dummy, 9000);
      rec.track(dummy.id);
      sim.targetEntity(dummy.id);
      face(p, dummy);
      p.hp = Math.floor(p.maxHp * 0.6);
      p.gcdRemaining = 0;
      sim.castAbility('victory_rush');
      rec.snapshot('victory-rush');
      // Bladestorm: the self-centered channel pulses around the caster; the
      // dummy stands inside the storm for its full duration.
      p.resource = p.maxResource;
      p.gcdRemaining = 0;
      sim.castAbility('bladestorm');
      rec.tick(20 * 5);
      rec.snapshot('bladestorm-done');
      rec.tick(4);
    },
  };
}

// C2 heal core: a healer of every class that owns a heal (priest/paladin/druid/
// shaman) heals a damaged tank while three hostile mobs hold threat on it, so BOTH
// the heal math (crit branch via the rng.chance(spellCrit) draw, overheal clamp,
// Weakening-Hex outgoing cut, Mortal-Wound incoming cut, heal-absorb soak with the
// depleted/survived split) AND the healingThreat fan-out (split evenly across the
// aware mobs, including the pet-owner threat-entry branch) land in the sampled
// trace. The four direct applyHeal calls are the verbatim heal core; the closing
// druid HoT exercises the aura-tick foreign callers (healingTakenMult + healingThreat
// off the `hot` branch), and a forced crit on a critvuln+hexed target exercises the
// dealDamage consumers of critVulnBonus/hexOutputMult. Forced crits boost the source's
// int so rng.chance(spellCrit) is certain to pass (the draw STILL fires, so the
// draw-order log stays meaningful); int is restored immediately. The existing four
// solo/mob scenarios never build a heal or a healing-threat table (parity CLAUDE.md
// "Known coverage gaps"), so this is the only scenario that pins heal drift.
function aura(spec: {
  id: string;
  name: string;
  kind: Aura['kind'];
  value: number;
  sourceId: number;
  duration?: number;
  tickInterval?: number;
}): Aura {
  const duration = spec.duration ?? 60;
  return {
    id: spec.id,
    name: spec.name,
    kind: spec.kind,
    remaining: duration,
    duration,
    value: spec.value,
    sourceId: spec.sourceId,
    school: 'physical',
    ...(spec.tickInterval !== undefined ? { tickInterval: spec.tickInterval } : {}),
  } as Aura;
}

function multiClassHeal(): Scenario {
  return {
    name: 'multi_class_heal',
    coverage: [
      'applyHeal core: crit branch (rng.chance(spellCrit) draw), overheal clamp, heal2 emit',
      'hexOutputMult outgoing cut (hex on source) + healingTakenMult Mortal-Wound cut (target)',
      'consumeHealAbsorb soak: small shield depletes+filters, big shield survives',
      'consumeHealAbsorb from HoT ticks: the periodic arm drains the shield too',
      'healingThreat even split across multiple aware mobs (entities.values insertion order)',
      'threatEntryMatchesEntity direct-target + pet-owner branches',
      'hot aura-tick heal path (healingTakenMult + consumeHealAbsorb + healingThreat)',
      'dealDamage consumers: critVulnBonus (crit-only) + hexOutputMult on a damage hit',
      'multi-class healers: priest/paladin/druid/shaman',
    ],
    sampleEvery: 5,
    build: () => new Sim({ seed: 1016, playerClass: 'priest', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      // Four healers, each a class that owns a heal.
      const priest = sim.addPlayer('priest', 'Pr') as number;
      const paladin = sim.addPlayer('paladin', 'Pa') as number;
      const druid = sim.addPlayer('druid', 'Dr') as number;
      const shaman = sim.addPlayer('shaman', 'Sh') as number;
      const healerIds = [priest, paladin, druid, shaman];
      healerIds.forEach((pid, i) => {
        teleport(sim, sim.entities.get(pid) as AnyEntity, i * 3, -30);
      });
      const ePriest = sim.entities.get(priest) as AnyEntity;
      const ePaladin = sim.entities.get(paladin) as AnyEntity;
      const eDruid = sim.entities.get(druid) as AnyEntity;
      const eShaman = sim.entities.get(shaman) as AnyEntity;

      // The damaged friendly the healers heal (a player, so it is sampled by default).
      const tankPid = sim.addPlayer('warrior', 'Tk') as number;
      const tank = sim.entities.get(tankPid) as AnyEntity;
      teleport(sim, tank, 30, -30);
      beef(tank, 10000);

      // A pet owned by the tank, so a mob holding threat on the PET (not the tank
      // directly) still counts the tank as aware via threatEntryMatchesEntity's
      // owner branch. Friendly + no threat of its own, so it is never an aware mob.
      const pet = spawnMob(sim, 'forest_wolf', 5, 60, tank.pos.y, 0);
      pet.ownerId = tankPid;
      pet.hostile = false;
      pet.inCombat = false;

      // Three hostile mobs in combat on the tank, far enough that they do not engage
      // within the short HoT tick window, yet inside THREAT_DROP_RANGE of the tank,
      // the pet, and every healer (the engaged pass drops an out-of-reach attacker
      // off a hate table, so a mob staged further away would forget them). m1/m2
      // hold the tank directly; m3 holds the tank's pet (the owner branch). Threat is
      // seeded directly so the split is deterministic and re-derivable for QA.
      const m1 = spawnMob(sim, 'forest_wolf', 5, 90, tank.pos.y, -30);
      const m2 = spawnMob(sim, 'forest_wolf', 5, -40, tank.pos.y, -30);
      const m3 = spawnMob(sim, 'forest_wolf', 5, 60, tank.pos.y, 40);
      for (const m of [m1, m2, m3]) {
        beef(m, 50000);
        m.hostile = true;
        m.inCombat = true;
        m.aiState = 'idle';
      }
      m1.threat.set(tankPid, 10);
      m2.threat.set(tankPid, 10);
      m3.threat.set(pet.id, 10); // owner branch: pet in m3's hate table
      rec.track(m1.id, m2.id, m3.id, pet.id);
      rec.notes.healerIds = healerIds;
      rec.notes.tankPid = tankPid;
      rec.notes.m1Id = m1.id;
      rec.notes.m2Id = m2.id;
      rec.notes.m3Id = m3.id;
      rec.notes.petId = pet.id;
      rec.notes.hotAbility = 'Rejuvenation';

      // Force a crit by boosting int so spellCrit(source) >= 1: rng.chance STILL
      // draws (next() < p), it just always passes, so the *1.5 crit path lands in
      // the golden deterministically. Restored immediately after the heal.
      const forcedHeal = (e: AnyEntity, source: number, amount: number, ability: string): void => {
        const int0 = e.stats.int;
        e.stats.int = 5000;
        asHarness(sim).applyHeal(sim.entities.get(source) as AnyEntity, tank, amount, ability);
        e.stats.int = int0;
      };

      // Heal 1: priest, plain (no mults), tank damaged -> split across all 3 mobs.
      tank.hp = 2000;
      asHarness(sim).applyHeal(ePriest, tank, 600, 'Heal');

      // Heal 2: paladin, forced crit (no mults) -> *1.5 path.
      tank.hp = 2000;
      forcedHeal(ePaladin, paladin, 800, 'Holy Light');

      // Heal 3: druid, hex on source (outgoing cut) + Mortal-Wound on target
      // (incoming cut), forced crit -> crit*hex*mortal combined.
      eDruid.auras.push(
        aura({ id: 'hex_dr', name: 'Weakening Hex', kind: 'hex', value: 0.3, sourceId: m1.id }),
      );
      tank.auras.push(
        aura({
          id: 'mw_tk',
          name: 'Mortal Wound',
          kind: 'mortal_wound',
          value: 0.5,
          sourceId: m1.id,
        }),
      );
      tank.hp = 2000;
      forcedHeal(eDruid, druid, 1000, 'Healing Touch');
      tank.auras = tank.auras.filter((a: Aura) => a.kind !== 'mortal_wound');

      // Heal 4: shaman, two heal-absorb shields -> the small one depletes and is
      // filtered out, the big one survives with reduced budget.
      tank.auras.push(
        aura({
          id: 'absorb_small',
          name: 'Necrotic',
          kind: 'heal_absorb',
          value: 200,
          sourceId: m1.id,
        }),
      );
      tank.auras.push(
        aura({
          id: 'absorb_big',
          name: 'Necrotic',
          kind: 'heal_absorb',
          value: 5000,
          sourceId: m1.id,
        }),
      );
      tank.hp = 2000;
      asHarness(sim).applyHeal(eShaman, tank, 1000, 'Healing Wave');

      // Heal 5: overheal -> healed clamps to 0 -> healingThreat healed<=0 early bail.
      tank.hp = tank.maxHp;
      asHarness(sim).applyHeal(ePriest, tank, 500, 'Heal');

      // Heal 6: aware.length===0 early bail (target with no mob holding threat on it).
      ePaladin.hp = Math.max(1, ePaladin.maxHp - 200);
      asHarness(sim).applyHeal(ePriest, ePaladin, 300, 'Heal');
      // One checkpoint pins the cumulative result of all six heals (per-heal amount +
      // crit are folded into this window's event digest; the draw-order log + tank/mob
      // threat tables are pinned in the frame body).
      rec.snapshot('heals');

      // dealDamage consumers: druid (still hexed) crit-hits a critvuln mob ->
      // hexOutputMult (outgoing-damage cut) + critVulnBonus (crit-only) both read.
      m1.auras.push(
        aura({ id: 'cv_m1', name: 'Find Weakness', kind: 'critvuln', value: 0.5, sourceId: druid }),
      );
      sim.dealDamage(eDruid, m1, 100, true, 'physical', 'Smite', 'hit');
      rec.snapshot('crit-vuln-damage');

      // HoT path: a druid Rejuvenation on the tank ticks through the `hot` aura
      // branch -> healingTakenMult + consumeHealAbsorb + healingThreat. The shield
      // that survived heal 4 is shrunk to a HoT-sized pool first, so the ticks pin
      // the whole periodic-absorb arc: eaten, drained to nothing, then landing.
      (tank.auras.find((a: Aura) => a.id === 'absorb_big') as Aura).value = 400;
      tank.hp = 2000;
      tank.auras.push(
        aura({
          id: 'hot_tk',
          name: 'Rejuvenation',
          kind: 'hot',
          value: 300,
          sourceId: druid,
          duration: 3,
          tickInterval: 0.1,
        }),
      );
      rec.tick(8); // ~4 HoT ticks; finish() pins the end state + folded HoT events
    },
  };
}

// Mob locomotion (M2): the updateMob dispatcher's boss-mechanic attack arms plus the
// idle-wander, evade-arrival, and cowardly-flee states. Each is driven DIRECTLY through
// updateMob (exactly as the mob_* unit tests do; the extraction keeps a thin Sim
// delegate) so the rng draws INSIDE the moved arms are pinned at fixed stream positions:
// aoePulse rng.range(min,max), War Stomp rng.range(min,max), Banshee terrify
// rng.range(-PI,PI), the idle wander heading/radius draws, and resetEvadingMob's
// rng.range(2,8). The flee path (maybeFlee at FLEE_HP_THRESHOLD -> flee arm) draws no
// rng but pins its full-state transition. The four mechanic mobs sit on the player in
// melee (spawnPos == player pos, so no leash); the wanderer/evader sit far out of aggro
// range. None of these mobs is profiled, so the attack arm reaches every mechanic.
function mobLocomotion(): Scenario {
  return {
    name: 'mob_locomotion',
    coverage: [
      'attack arm aoePulse rng.range(pulse.min,pulse.max) + spellfx (mogger Ground Pound)',
      'attack arm War Stomp rng.range(stomp.min,stomp.max) + stomp_stun aura (ossuary_sentinel: the Korgath Stomp moved into his encounter)',
      'attack arm Banshee terrify rng.range(-PI,PI) fear facing + fear_incap aura on the non-tank bystander; the aggro target is exempt (sister_nhalia)',
      'idle arm wander draws (range(0,2PI) heading + range(2,9) radius -> groundPos wanderTarget)',
      'evade arm arrival -> resetEvadingMob (rng.range(2,8), full-heal, clearThreat, telegraph re-arm)',
      'cowardly flee: maybeFlee at FLEE_HP_THRESHOLD -> flee arm (fleeMoveSpeed run-away)',
    ],
    sampleEvery: 1,
    build: () => new Sim({ seed: 7777, playerClass: 'warrior', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const pid = sim.addPlayer('warrior', 'Anvil');
      const player = sim.entities.get(pid) as AnyEntity;
      rec.track(pid);
      rec.notes.pid = pid;
      // Terrify spares the boss's current aggro target (the tank exemption), so
      // a second, non-tank player stands on the tank: the fear heading draw and
      // the fear_incap aura land on the bystander, and every radius mechanic
      // (pulse/stomp) now pins its per-player draw loop over two players.
      const bystanderId = sim.addPlayer('mage', 'Skitter');
      const bystander = sim.entities.get(bystanderId) as AnyEntity;
      bystander.pos = { ...player.pos };
      rec.track(bystanderId);
      rec.notes.bystanderId = bystanderId;
      // Keep the target alive through every mechanic. beef() on a player does not
      // stick: applyAura -> recalcPlayerStats resets maxHp to the real (level-1)
      // value, so each boss aura would otherwise shrink maxHp and the next mechanic
      // would kill the player. recalc clamps only at the aura-apply point (at/after
      // the draw), so a fresh top-up right before each call keeps every draw firing.
      const reviveTarget = () => {
        player.hp = 1_000_000;
        bystander.hp = 1_000_000;
      };

      // Spawn a boss locked in melee on the player (spawnPos == player pos -> no leash),
      // arm its mechanic timer to fire now, then tick its AI once so the mechanic lands.
      const fireMechanic = (key: string, level: number, arm: (m: AnyEntity) => void): AnyEntity => {
        const m = spawnMob(sim, key, level, player.pos.x, player.pos.y, player.pos.z);
        m.spawnPos = { ...player.pos };
        m.aiState = 'attack';
        m.aggroTargetId = pid;
        m.inCombat = true;
        m.hostile = true;
        arm(m);
        reviveTarget();
        rec.track(m.id);
        asHarness(sim).updateMob(m);
        return m;
      };

      // aoePulse: Ground Pound draws rng.range(14,20) per player in radius.
      const pulser = fireMechanic('mogger', 6, (m) => {
        m.pulseTimer = 0.001;
      });
      rec.notes.pulserId = pulser.id;
      rec.snapshot('aoe-pulse');

      // War Stomp: draws rng.range(8,12) + lands a stomp_stun aura on the player.
      const stomper = fireMechanic('ossuary_sentinel', 8, (m) => {
        m.stompTimer = 0.001;
      });
      rec.notes.stomperId = stomper.id;
      rec.notes.stompStunLanded = player.auras.some((a) => a.id === 'stomp_stun');
      rec.snapshot('war-stomp');

      // Banshee terrify: draws rng.range(-PI,PI) for the fear facing + fear_incap aura.
      const terrifier = fireMechanic('sister_nhalia', 12, (m) => {
        m.terrifyTimer = 0.001;
      });
      rec.notes.terrifierId = terrifier.id;
      rec.notes.fearLanded = bystander.auras.some((a) => a.id === 'fear_incap');
      // The tank exemption: the boss's current target draws a heading too (the
      // stream is identical either way) but is never feared.
      rec.notes.tankFearLanded = player.auras.some((a) => a.id === 'fear_incap');
      rec.snapshot('terrify');

      // Idle wander: a mob far out of aggro range whose wanderTimer is due picks a new
      // wander target (rng.range(0,2PI) heading + rng.range(2,9) radius -> groundPos).
      const wanderer = spawnMob(
        sim,
        'forest_wolf',
        5,
        300,
        terrainHeight(300, 300, sim.cfg.seed),
        300,
      );
      wanderer.aiState = 'idle';
      wanderer.wanderTarget = null;
      wanderer.wanderTimer = 0.001;
      rec.track(wanderer.id);
      asHarness(sim).updateMob(wanderer);
      rec.notes.wandererId = wanderer.id;
      rec.snapshot('idle-wander');

      // Evade arrival: a mob already at its spawn in the evade state arrives immediately
      // (moveToward returns true at dist 0) -> resetEvadingMob (rng.range(2,8) wanderTimer,
      // hp -> maxHp, threat cleared, telegraph timers re-armed).
      const evader = spawnMob(
        sim,
        'forest_wolf',
        5,
        320,
        terrainHeight(320, 320, sim.cfg.seed),
        320,
      );
      evader.aiState = 'evade';
      evader.hp = 1;
      evader.inCombat = true;
      evader.threat.set(pid, 50);
      rec.track(evader.id);
      asHarness(sim).updateMob(evader);
      rec.notes.evaderHp = evader.hp;
      rec.notes.evaderState = evader.aiState;
      rec.snapshot('evade-reset');

      // Cowardly flee: a low-HP humanoid in melee panics once (maybeFlee at/under
      // FLEE_HP_THRESHOLD -> aiState 'flee'), then the flee arm runs it away. The
      // 'attempts to flee!' emit stays on Sim; a fleeing mob no longer rallies
      // allies (no social aggro), and the flee arm draws no rng.
      const coward = spawnMob(
        sim,
        'mogger_lackey',
        6,
        player.pos.x + 1,
        player.pos.y,
        player.pos.z + 1,
      );
      coward.spawnPos = { ...coward.pos };
      coward.aiState = 'attack';
      coward.aggroTargetId = pid;
      coward.inCombat = true;
      coward.hostile = true;
      coward.hp = Math.max(1, Math.floor(coward.maxHp * 0.15)); // <= FLEE_HP_THRESHOLD (0.2)
      rec.track(coward.id);
      reviveTarget(); // the lackey needs a living target to panic away from
      asHarness(sim).updateMob(coward); // attack arm -> maybeFlee triggers the flee
      rec.notes.cowardStateAfterPanic = coward.aiState;
      rec.snapshot('flee-panic');
      reviveTarget();
      asHarness(sim).updateMob(coward); // flee arm: fleeMoveSpeed + run away from the player
      rec.notes.cowardStateFleeing = coward.aiState;
      rec.snapshot('flee-run');
    },
  };
}

// Delve run progression (I2a): the multi-module run lifecycle the existing
// delve_lockpick golden skips (it pins straight to the finale). Pins a two-module
// run (one non-finale chamber + the finale), clears the chamber (mobs down +
// pressure plates stepped), walks the opened tombstone exit so advanceDelveModule
// rolls onto the finale, then buys at the Marks shop (delveBuyShopItem gate +
// addItem), upgrades the companion (Marks/copper spend), and rolls the UTC day so
// refreshDelveDaily resets firstClearXp/markClears. Covers spawnDelveModule(x2),
// tickDelvePressurePlates, tryOpen/openDelveExitPortal, findDelveExitPortal,
// tickDelveModuleExit, advanceDelveModule, the shop, and the daily reset, none of
// which the finale-only delve_lockpick scenario exercises.
function delveProgression(): Scenario {
  return {
    name: 'delve_progression',
    coverage: [
      'multi-module delve: spawnDelveModule(non-finale) -> clear -> advanceDelveModule',
      'tickDelvePressurePlates + exit portal open + tombstone advance',
      'Marks shop buy (delveBuyShopItem gate + addItem + vendor)',
      'companionUpgrade rank bump + refreshDelveDaily day rollover',
    ],
    sampleEvery: 5,
    build: () => new Sim({ seed: 2010, playerClass: 'warrior', autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const def = DELVES.collapsed_reliquary;
      sim.setPlayerLevel(def.minLevel);
      const p = sim.player as AnyEntity;
      beef(p);
      teleport(sim, p, def.doorPos.x, def.doorPos.z);
      sim.enterDelve('collapsed_reliquary', 'normal');
      const run = sim.delveRunForPlayer(sim.playerId);
      if (!run) {
        rec.tick(2);
        return;
      }
      run.bountiful = false; // pin against the rare coffer roll
      // Pin a two-module run: one non-finale chamber, then the finale.
      const nonFinale = def.modules.find((m: string) => m !== def.finaleModuleId) as string;
      run.modules = [nonFinale, def.finaleModuleId];
      run.moduleIndex = 0;
      asHarness(sim).spawnDelveModule(run);
      // Clear the chamber: down every spawned mob, then step every pressure plate
      // through the real tickDelvePressurePlates path (teleport onto the plate).
      for (const id of [...run.mobIds]) {
        const m = sim.entities.get(id) as AnyEntity | undefined;
        if (m) m.dead = true;
      }
      for (const oid of [...run.objectIds]) {
        if (run.objectState[oid]?.kind !== 'pressure_plate') continue;
        const plate = sim.entities.get(oid) as AnyEntity | undefined;
        if (!plate) continue;
        p.pos = { x: plate.pos.x, y: plate.pos.y, z: plate.pos.z };
        p.prevPos = { ...p.pos };
        sim.rebucket(p);
        rec.tick(1); // tickDelvePressurePlates triggers this plate
      }
      rec.tick(2); // all mobs dead + plates triggered -> exit portal opens
      const portal = [...sim.entities.values()].find(
        (e: AnyEntity) => run.objectState[e.id]?.kind === 'module_exit',
      ) as AnyEntity | undefined;
      if (portal) {
        p.pos = { x: portal.pos.x, y: portal.pos.y, z: portal.pos.z };
        p.prevPos = { ...p.pos };
        sim.rebucket(p);
        rec.tick(3); // walk into the tombstone -> advanceDelveModule to the finale
      }
      rec.snapshot('advanced-to-finale');
      // Marks shop: an 'available'-gated piece + a companion rank bump. Both
      // are gated to Brother Halven's board at the delve door (12 yards),
      // like enter_delve, so step back to the door before spending.
      p.pos = { x: def.doorPos.x, y: p.pos.y, z: def.doorPos.z };
      p.prevPos = { ...p.pos };
      sim.rebucket(p);
      const meta = sim.players.get(sim.playerId) as PlayerMeta;
      meta.delveMarks = 100;
      meta.copper = 100000;
      sim.delveBuyShopItem('collapsed_reliquary', 'reliquary_legs');
      sim.companionUpgrade('companion_tessa');
      // Daily rollover: a fresh reset window resets firstClearXp/markClears.
      // `resetDay` is the realm's own daily boundary, which is what every daily
      // window now reads; `utcDay` stays the calendar stamp beside it, moved in
      // step so the scenario keeps describing one instant rather than two.
      meta.delveDaily = { date: '2099-01-01', firstClearXp: new Set(['seed']), markClears: 2 };
      sim.resetDay = '2099-06-25';
      sim.utcDay = '2099-06-25';
      sim.delveDailyWire(sim.playerId);
      rec.snapshot('shop-daily');
      rec.tick(2);
    },
  };
}

// Delve companion AI (I2c): the full updateDelveCompanion brain for Acolyte Tessa,
// upgraded to rank 2, across all three arms in one run. (a) COMBAT: she acquires the
// owner's hostile target (the finale boss), closes to MELEE_RANGE*0.9, and swings via
// the shared mobSwing on her weapon cadence (the rng crit/hit draws this slice must
// keep in stream order). To pin the close-to-reach branch too, she is shoved out of
// reach mid-fight so she re-approaches and swings again. (b) HEAL: while in combat the
// owner drops to 50% within DELVE_COMPANION_HEAL_RANGE and the wanderTimer fires a
// RANK-2 DELVE_COMPANION_HEAL_PCT percent heal (direct hp mutation + heal/spellfx emit,
// no aura). (c) HEEL: with the swarm dropped and combatTarget null she moveToward's the
// owner past DELVE_COMPANION_FOLLOW, then warps + rebuckets past PET_TELEPORT_DISTANCE.
// Pins the heal/heel arms + rank scaling the combat-only delve_lockpick golden skips.
function delveCompanion(): Scenario {
  return {
    name: 'delve_companion',
    coverage: [
      'updateDelveCompanion combat arm: acquire owner target -> close-to-reach -> mobSwing on cadence (~16762 rng draws)',
      'updateDelveCompanion rank-2 heal arm: DELVE_COMPANION_HEAL_PCT[2] percent heal of the lowest-HP party member (heal + spellfx tick)',
      'updateDelveCompanion heel arm: moveToward owner past DELVE_COMPANION_FOLLOW, then warp + rebucket past PET_TELEPORT_DISTANCE',
      'combat_start/low_hp barks via maybeCompanionBark (stays on Sim)',
    ],
    sampleEvery: 5,
    build: () => new Sim({ seed: 3010, playerClass: 'warrior', autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const def = DELVES.collapsed_reliquary;
      sim.setPlayerLevel(def.minLevel);
      const p = sim.player as AnyEntity;
      beef(p);
      teleport(sim, p, def.doorPos.x, def.doorPos.z);
      // Rank 2 BEFORE enter: spawnDelveCompanion scales her level AND the heal arm
      // scales by DELVE_COMPANION_HEAL_PCT[2].
      const meta = requireValue(sim.players.get(sim.playerId), 'parity scenario player meta');
      meta.companionUpgrades.companion_tessa = 2;
      sim.enterDelve('collapsed_reliquary', 'normal');
      const run = sim.delveRunForPlayer(sim.playerId);
      if (!run) {
        rec.tick(2);
        return;
      }
      run.bountiful = false; // pin against the rare coffer roll
      run.modules = ['reliquary_finale'];
      run.moduleIndex = 0;
      asHarness(sim).spawnDelveModule(run);
      const comp = run.companion
        ? (sim.entities.get(run.companion.entityId) as AnyEntity | undefined)
        : undefined;
      const boss = [...sim.entities.values()].find(
        (e: AnyEntity) => e.templateId === 'deacon_varric',
      ) as AnyEntity | undefined;
      if (!comp || !boss) {
        rec.tick(2);
        return;
      }
      rec.notes.companionId = comp.id;
      rec.track(comp.id, boss.id);

      // (a) COMBAT: owner targets the beefed boss; the companion acquires it and swings
      // on cadence. Start adjacent for a guaranteed first swing...
      beef(boss, 40000); // survive the swings -> repeated cadence draws
      boss.hostile = true;
      comp.pos = { x: boss.pos.x + 1, y: boss.pos.y, z: boss.pos.z };
      comp.prevPos = { ...comp.pos };
      comp.swingTimer = 0;
      sim.rebucket(comp);
      sim.targetEntity(boss.id);
      rec.tick(20); // in-reach: mobSwing on cadence
      // ...then shove her out of reach so the close-to-reach branch (moveToward) runs
      // and she re-approaches to swing again.
      comp.pos = { x: boss.pos.x + 10, y: boss.pos.y, z: boss.pos.z };
      comp.prevPos = { ...comp.pos };
      sim.rebucket(comp);
      rec.tick(20); // close-to-reach -> re-approach -> swing
      rec.snapshot('combat');

      // (b) HEAL: still in combat, the owner drops to 50% within heal range -> the
      // wanderTimer fires a rank-2 percent heal (direct hp + heal/spellfx emit).
      teleport(sim, p, comp.pos.x + 3, comp.pos.z); // within DELVE_COMPANION_HEAL_RANGE
      p.hp = Math.max(1, Math.round(p.maxHp * 0.5));
      comp.wanderTimer = 0;
      rec.tick(1);
      rec.snapshot('heal');

      // (c) HEEL: drop the swarm + clear the target so combatTarget is null; the owner
      // a short walk away pulls a moveToward, and far away a warp + rebucket.
      for (const [id, ent] of [...sim.entities]) {
        if ((ent as AnyEntity).kind === 'mob' && (ent as AnyEntity).hostile)
          sim.entities.delete(id);
      }
      p.targetId = null;
      p.autoAttack = false;
      p.inCombat = false;
      teleport(sim, p, comp.pos.x + 12, comp.pos.z); // > DELVE_COMPANION_FOLLOW (4)
      rec.tick(8); // heel: moveToward owner
      rec.snapshot('heel-walk');
      teleport(sim, p, comp.pos.x + 80, comp.pos.z); // > PET_TELEPORT_DISTANCE (60)
      rec.tick(2); // heel: warp + rebucket
      rec.snapshot('heel-teleport');
    },
  };
}

// Dungeon instancing (I1): a party walks through the Hollow Crypt door (the
// updateDoorTriggers door-trigger teleport -> enterDungeon -> claimInstance, which
// draws rng.int once per spawn). The second party member walks the same door and
// joins the SAME instance via instanceKeyFor (no re-claim, no rng). Both then walk
// the exit portal back out (updateDoorTriggers exit branch -> leaveDungeon), and
// finally the empty instance resets (updateInstances -> freeInstance despawns the
// mobs/objects/exit and nulls partyKey).
function dungeonInstances(): Scenario {
  return {
    name: 'dungeon_instances',
    coverage: [
      'updateDoorTriggers door-trigger enter (~14612)',
      'enterDungeon -> claimInstance rng.int per spawn (~14774) + addEntity mobs/objects/exit',
      'party shares ONE instance via instanceKeyFor (second member joins, no re-claim)',
      'updateDoorTriggers exit portal -> leaveDungeon (~14620)',
      'updateInstances empty-reset -> freeInstance despawn + partyKey null (~14841/14816)',
    ],
    sampleEvery: 5,
    build: () => new Sim({ seed: 1016, playerClass: 'warrior', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const a = sim.addPlayer('warrior', 'Aaa');
      const b = sim.addPlayer('mage', 'Bbb');
      sim.partyInvite(b, a);
      sim.partyAccept(b);
      const ea = sim.entities.get(a) as AnyEntity;
      const eb = sim.entities.get(b) as AnyEntity;
      beef(ea);
      beef(eb);
      // Walk player A onto the Hollow Crypt door -> the movement-pass door trigger
      // enters the dungeon and claims a fresh instance (rng.int per spawned mob).
      const door = [...sim.entities.values()].find(
        (e: AnyEntity) => e.templateId === 'dungeon_door' && e.dungeonId === 'hollow_crypt',
      ) as AnyEntity;
      teleport(sim, ea, door.pos.x, door.pos.z);
      rec.tick(1);
      // Player B walks the same door -> same instanceKeyFor -> joins A's instance.
      teleport(sim, eb, door.pos.x, door.pos.z);
      rec.tick(1);
      const inst = requireValue(
        sim.instances.find((i) => i.dungeonId === 'hollow_crypt' && i.partyKey !== null),
        'parity scenario dungeon instance',
      );
      rec.track(...inst.mobIds, ...inst.objectIds);
      if (inst.exitId != null) rec.track(inst.exitId);
      rec.notes.slotA = sim.instanceSlotAt(ea.pos);
      rec.notes.slotB = sim.instanceSlotAt(eb.pos);
      rec.notes.instMobIds = [...inst.mobIds];
      rec.snapshot('entered');
      // Walk both out via the exit portal (the inside branch of updateDoorTriggers).
      const exit = requireValue(
        inst.exitId === null ? null : sim.entities.get(inst.exitId),
        'parity scenario dungeon exit',
      ) as AnyEntity;
      teleport(sim, ea, exit.pos.x, exit.pos.z);
      rec.tick(1);
      teleport(sim, eb, exit.pos.x, exit.pos.z);
      rec.tick(1);
      rec.snapshot('left');
      // Reset-when-empty: nobody inside, jump the empty timer past INSTANCE_EMPTY_TIMEOUT
      // (300s) so a single updateInstances cycle (% 20) runs freeInstance.
      inst.emptyFor = 100000;
      rec.tick(20);
      rec.snapshot('reset');
    },
  };
}

// Dungeon raid lockout (I1): a five-strong attuned raid whose leader holds an
// active Nythraxis lockout still enters the arena, as a loot-less helper
// (loot/locked_helper_loot.ts): no lockout bars the door any more. Exercises
// enterDungeon's raid gating (convertPartyToRaid + canEnterNythraxisRaid
// attunement) and the locked leader minting the arena claim (claimInstance
// spawns draw rng) with no "You are locked to ..." emit.
function dungeonRaidLockout(): Scenario {
  return {
    name: 'dungeon_raid_lockout',
    coverage: [
      'enterDungeon raid gating: convertPartyToRaid + canEnterNythraxisRaid attunement',
      'a locked raider enters the arena as a helper: active lockout, no lockout emit, live claim minted',
    ],
    sampleEvery: 10,
    build: () => new Sim({ seed: 1017, playerClass: 'warrior', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const leader = sim.addPlayer('warrior', 'Lead');
      // convertPartyToRaid requires a full party of five.
      while ((sim.partyOf(leader)?.members.length ?? 1) < 5) {
        const pid = sim.addPlayer('priest', `Fill${sim.players.size}`);
        sim.partyInvite(pid, leader);
        sim.partyAccept(pid);
      }
      sim.convertPartyToRaid(leader);
      const meta = sim.players.get(leader) as PlayerMeta;
      meta.questsDone.add('q_nythraxis_bound_guardian'); // attune past the royal-door seal
      meta.raidLockouts.set('nythraxis_boss_arena', 999999999); // active lockout (far future ms)
      rec.snapshot('locked');
      sim.enterDungeon('nythraxis_boss_arena', leader); // admitted as a helper despite the lock
      rec.notes.leaderId = leader;
      rec.snapshot('entered-as-helper');
      rec.tick(1);
    },
  };
}

// Nythraxis full raid pull (N1): the most coupled scripted content in the sim,
// driven end to end through every phase so the encounter extraction is pinned.
// A five-strong attuned raid enters the arena; the tank engages and four max-level
// mages stack in the room as Soul Rend candidates + wardstone channelers. Every
// room player is topped to full each tick (`step`) so a stray wipe never resets the
// encounter mid-pull -- the transition stun re-applies player stats (applyAura ->
// recalcPlayerStats), so we cannot simply inflate maxHp once. The drive exercises:
//  - phase 1 Gravebreaker (rng.range weapon draw + cone) and a forced Raise Fallen add wave
//  - the 70% transition: room War Stomp stun + Brother Aldric spawn/walk-in + wardstones lit
//  - phase 2 Soul Rend (rng.int marks pick) -> mark expiry damage
//  - Deathless Rage cast -> three players channel the wardstones (tryStartNythraxisWardChannel
//    via the object click) -> the interrupt + boss self-stun
//  - The King's Wrath at 30%, a Bone Storm, and The Crown Endures enrage
//  - the kill: grantNythraxisLockout (raidLockouts set) + the onBossDeath death dialogue
// The two encounter rng draws (Gravebreaker rng.range, Soul Rend rng.int) ride the
// shared stream, so the draw-order digest pins them at their global positions.
function nythraxisFullPull(): Scenario {
  return {
    name: 'nythraxis_full_pull',
    coverage: [
      'updateNythraxisEncounter full pull (phase 1 -> transition -> phase 2 -> phase 3 -> enrage -> death)',
      'Gravebreaker rng.range weapon draw + front-cone Gravebreaker damage',
      'Raise Fallen add wave switched off in phase one (NYTHRAXIS_ADDS_ENABLED false: no guards rise)',
      'transition: nythraxis_transition_stun room stun + Aldric spawn/walk-in + wardstones lit',
      'Soul Rend rng.int marks pick + mark-expiry damage',
      'Deathless Rage interrupt via tryStartNythraxisWardChannel (object-click channel) + boss self-stun',
      'The Crown Endures enrage + grantNythraxisLockout (raidLockouts) + onBossDeath death dialogue',
      'Dread Curse tank-swap stack (castNythraxisDreadCurse: max-hp hit + vuln_source stack)',
      'Bone Spike rng.int victim picks + spike spawns + impale drain + free on spike death',
      'Grave Eruption hash-placed warning + impact damage + Grave Flame residue tick',
      'class:warrior',
    ],
    sampleEvery: 10,
    build: () => new Sim({ seed: 1031, playerClass: 'warrior', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      // A live realm calendar (the delve_progression precedent): with resetDay
      // set, the boss kill stamps the wyrmfall daily gate AND grants the
      // weekly Maker's Ember, so the golden pins the ember week anchor and
      // the material grants cross-host, not just the draw position.
      sim.resetDay = '2099-06-25';
      sim.utcDay = '2099-06-25';
      const tankPid = sim.addPlayer('warrior', 'NyxTank') as number;
      sim.setPlayerLevel(MAX_LEVEL, tankPid);
      // Exercise the winning tank identity explicitly. A level-cap raid tank
      // with no committed specialization is not a representative v0.26 player
      // state and bypasses Protection's equipment/mastery revalidation.
      sim.setSpec('prot', tankPid);
      (sim.players.get(tankPid) as PlayerMeta).questsDone.add('q_nythraxis_bound_guardian'); // attune
      const dpsPids: number[] = [];
      for (let i = 0; i < 4; i++) {
        const pid = sim.addPlayer('mage', `NyxDps${i}`) as number;
        sim.setPlayerLevel(MAX_LEVEL, pid);
        sim.partyInvite(pid, tankPid);
        sim.partyAccept(pid);
        dpsPids.push(pid);
      }
      sim.convertPartyToRaid(tankPid); // raid requires five
      sim.enterDungeon('nythraxis_boss_arena', tankPid);
      const tank = sim.entities.get(tankPid) as AnyEntity;
      const boss = [...sim.entities.values()].find(
        (e: AnyEntity) => e.kind === 'mob' && e.templateId === NYTHRAXIS_BOSS_ID && !e.dead,
      ) as AnyEntity;
      rec.track(boss.id);
      rec.notes.bossId = boss.id;

      // Place an entity at (x,z) on the instance FLOOR (y). The parity `teleport`
      // helper snaps y to the overworld terrainHeight, which floats players above the
      // arena floor (y=0) so they take lethal Falling damage; pin y to the local floor.
      const floorTeleport = (e: AnyEntity, x: number, z: number, y: number) => {
        teleport(sim, e, x, z);
        e.pos.y = y;
        e.prevPos = { ...e.pos };
        e.fallStartY = y;
        e.vy = 0;
        e.onGround = true;
        sim.rebucket(e);
      };

      // Tank in melee in front of the throne; four mages stacked tightly behind him
      // (within Soul Rend's 5yd stack range so a triple mark splits the damage three
      // ways and nobody is one-shot; Soul Rend scales with maxHp, so the ROOM_HP
      // pool below does not cover an unsplit mark, only the stack split does).
      floorTeleport(tank, boss.pos.x, boss.pos.z - 6, boss.pos.y);
      const dps = dpsPids.map((pid) => sim.entities.get(pid) as AnyEntity);
      dps.forEach((e, i) => {
        floorTeleport(e, boss.spawnPos.x + (i - 1.5), boss.spawnPos.z - 20, boss.pos.y);
      });
      const room = [tank, ...dps];
      // The parity fixture pins draw order: deaths skip an entity's rng draws and
      // derail the recorded stream, and the retuned normal boss one-shots the
      // ungeared starter-kit fixture tank. Give the whole room a non-lethal hp
      // pool so no single tick's damage can kill anyone. The pool is re-applied
      // in topUp (not set once) because recalcPlayerStats reverts maxHp on any
      // player aura expiry. Soul Rend and Deathless Rage scale with maxHp, so
      // their relative behavior is unchanged.
      const ROOM_HP = 50_000;
      const topUp = () => {
        for (const e of room) {
          e.maxHp = ROOM_HP;
          e.hp = ROOM_HP;
          e.dead = false;
        }
      };
      topUp(); // arm the hp pool before the first tick
      // Tick n times, restoring every room player to full after each tick so the
      // room is never empty at the next updateNythraxisEncounter wipe check.
      const step = (n: number) => {
        for (let i = 0; i < n; i++) {
          rec.tick(1);
          topUp();
        }
      };

      // engage: lock the boss onto the tank (mirrors the raid-test engage helper).
      boss.inCombat = true;
      boss.aiState = 'attack';
      boss.aggroTargetId = tank.id;
      boss.threat.set(tank.id, 1000);
      step(1); // init the encounter (intro yells)
      rec.snapshot('engage');
      // The mechanics redo (Dread Curse on both difficulties, Bone Spike, Grave
      // Eruption) runs on its own cadences from the pull. Park them here and fire
      // each ONCE under explicit control below, so the legacy steps keep their
      // exact ordering: an impaled mage could never channel a wardstone, and a
      // stray eruption mid-resolve would fork the recorded stream.
      const nyx = () => boss.nythraxis as NythraxisEncounterState;
      const parkRedoCadences = () => {
        nyx().dreadCurseTimer = 999;
        nyx().boneSpikeTimer = 999;
        nyx().eruptionTimer = 999;
        nyx().sigilTimer = 999;
        nyx().gravefireTimer = 999;
      };
      parkRedoCadences();

      // ----- Phase 1: Gravebreaker (charged auto-attack) + a forced Raise Fallen add wave -----
      nyx().gravebreakerTimer = DT; // arm the charge next tick...
      step(20 * 2); // ...and release it on the next LANDED swing (front-cone splash)
      nyx().raiseFallenTimer = DT; // fire the add wave next tick
      step(1);
      const adds = [...sim.entities.values()].filter(
        (e: AnyEntity) => e.kind === 'mob' && e.templateId === NYTHRAXIS_ADD_ID && !e.dead,
      ) as AnyEntity[];
      rec.track(...adds.map((a) => a.id));
      rec.notes.addIds = adds.map((a) => a.id);
      rec.snapshot('phase1-adds');

      // ----- Redo mechanics, each fired once: Dread Curse, Bone Spike, Grave Eruption -----
      nyx().dreadCurseTimer = DT;
      step(1); // castNythraxisDreadCurse -> 25% hit + the first vuln_source stack on the tank
      nyx().boneSpikeTimer = DT;
      step(1); // castNythraxisBoneSpike -> two rng.int picks, two spikes, two impales
      const spikes = [...sim.entities.values()].filter(
        (e: AnyEntity) => e.kind === 'mob' && e.templateId === NYTHRAXIS_BONE_SPIKE_ID && !e.dead,
      ) as AnyEntity[];
      rec.track(...spikes.map((s) => s.id));
      rec.notes.spikeIds = spikes.map((s) => s.id);
      step(20 * 1); // one impale drain tick on each victim
      rec.snapshot('bone-spike');
      // A spike is a ward (v0.42.2): every player hit lands one point of its
      // hit-count pool, so it takes the full count to shatter.
      for (const spike of spikes) {
        for (let hit = 0; hit < NYTHRAXIS_BONE_SPIKE_HITS_NORMAL; hit++) {
          sim.dealDamage(tank, spike, spike.hp + 1, false, 'physical', null, 'hit', true);
        }
      }
      step(1); // updateNythraxisBoneSpikes -> victims freed, spikeBroken callouts
      // Spikes and eruptions never overlap in the live fight (the spike wave
      // holds the next eruption for a settle window); this scenario sequences
      // them by hand, so skip the window and fire the eruption at once.
      nyx().spikeSettleTimer = 0;
      nyx().eruptionTimer = DT;
      step(1); // startNythraxisGraveEruption -> hash-placed warning rings (no shared rng)
      step(Math.round(NYTHRAXIS_GRAVE_ERUPTION_TELEGRAPH_SECONDS / DT) + 1); // impact -> Grave Flame
      step(20 * 1); // one Grave Flame tick under whoever stayed put (everyone did)
      rec.snapshot('grave-eruption');
      // Re-park the redo cadences for the rest of the pull.
      parkRedoCadences();

      // ----- Transition at 70%: room War Stomp stun + Aldric + wardstones lit -----
      boss.hp = Math.floor(boss.maxHp * 0.69);
      step(1);
      const aldric = [...sim.entities.values()].find(
        (e: AnyEntity) => e.templateId === 'brother_aldric_raid' && !e.dead,
      ) as AnyEntity | undefined;
      if (aldric) rec.track(aldric.id);
      const wards = (
        [...sim.entities.values()].filter(
          (e: AnyEntity) =>
            e.kind === 'object' &&
            e.objectItemId === 'bastion_ward_stone' &&
            dist2d(e.pos, boss.spawnPos) < 100,
        ) as AnyEntity[]
      ).sort((a, b) => a.id - b.id);
      rec.track(...wards.map((w) => w.id));
      rec.notes.wardIds = wards.map((w) => w.id);
      rec.snapshot('transition');

      // Shorten the transition timer so phase two opens without 21s of ticks, then
      // run updateNythraxisTransition (Aldric walk-in + timer) to completion.
      (boss.nythraxis as NythraxisEncounterState).transitionTimer = 1;
      step(20 * 8); // transition (1s) + settle (5s) + margin -> phase 2, soul-rend timer live
      // Freeze the auto cadence so the explicit Soul Rend / Deathless Rage triggers
      // below fire in a controlled order (no stray auto-cast mid-resolve).
      (boss.nythraxis as NythraxisEncounterState).soulRendTimer = 999;
      (boss.nythraxis as NythraxisEncounterState).deathlessTimer = 999;
      rec.snapshot('phase2');

      // ----- Soul Rend: the rng.int marks pick -----
      (boss.nythraxis as NythraxisEncounterState).soulRendTimer = DT;
      step(1); // castNythraxisSoulRend -> rng.int pick + Soul Rend marks
      rec.snapshot('soulrend');
      step(20 * 9); // marks expire (8s duration) -> dealDamage split across the stack

      // The phase-1 adds are spent by now (a real raid kills them before the
      // wardstone phase); clear them so their on-hit stun cannot break a channel.
      for (const add of adds)
        sim.dealDamage(tank, add, add.hp + 1, false, 'physical', null, 'hit', true);
      step(1);

      // ----- Deathless Rage + the three-wardstone interrupt -----
      (boss.nythraxis as NythraxisEncounterState).soulRendLockout = 0;
      (boss.nythraxis as NythraxisEncounterState).soulRendMarks = [];
      (boss.nythraxis as NythraxisEncounterState).deathlessTimer = DT;
      step(1); // startNythraxisDeathlessRage -> ward channels armed (10s cast)
      rec.snapshot('deathless-start');
      // Three distinct players each channel a distinct wardstone via the object click.
      wards.forEach((ward, i) => {
        const channeler = dps[i];
        floorTeleport(channeler, ward.pos.x, ward.pos.z, ward.pos.y);
        sim.pickUpObject(ward.id, channeler.id);
      });
      step(20 * 6); // channels complete (5s) -> interrupt + nythraxis_deathless_stun
      rec.snapshot('deathless-interrupt');
      step(20 * 6); // the 5s self-stun expires

      // ----- Slice 2, each fired once: Gravefire, then the Binding Sigil (bound) -----
      // The Soul Rend detonation above left nothing behind (Soulfire retired
      // in v0.42.2, so the trace carries no Soulfire ticks). Gravefire is
      // retired too (v0.42.2): a due timer lights nothing and draws nothing,
      // which the snapshot below pins as the absence of any Gravefire tick.
      nyx().majorGapTimer = 0;
      nyx().gravefireTimer = DT;
      step(1);
      step(20 * 4);
      rec.snapshot('gravefire-retired');
      // Binding Sigil: hash-placed (no shared rng), Ascension climbs two stacks,
      // then the tank "drags" him onto it (the parity fixture teleports the boss)
      // and he is Bound: purge, stun, the burn window.
      nyx().sigilTimer = DT;
      step(1); // startNythraxisSigil -> sigilAppears callouts
      step(20 * 4); // two Deathless Ascension stacks
      const sigil = nyx().sigil;
      if (sigil) floorTeleport(boss, sigil.x, sigil.z, boss.pos.y);
      step(1); // resolveNythraxisSigilBound -> Bound + stun, sigilBound callouts
      rec.snapshot('sigil-bound');
      step(20 * 5); // the Bound stun expires, the gap after the major runs out
      parkRedoCadences();

      // ----- Phase 3: The King's Wrath at 30% (no major in flight) -----
      boss.hp = Math.floor(boss.maxHp * 0.29);
      step(1); // startNythraxisKingsWrath -> Wrath aura, kingsWrath callouts
      rec.snapshot('kings-wrath');
      parkRedoCadences();

      // Bone Storm is retired from play (NYTHRAXIS_BONE_STORM_ENABLED): the due
      // timer starts nothing, and this window records phase 3 running on
      // without a storm (the coverage test asserts none of it fires).
      nyx().boneStormTimer = DT;
      step(1);
      step(20 * 8);
      rec.snapshot('phase-three-no-storm');
      step(20 * 5);
      parkRedoCadences();
      nyx().boneStormTimer = 999;

      // The Crown Endures: the clock runs out (no rng), warn callouts already
      // crossed, the enrage auras land.
      nyx().enrageElapsed = 360 - DT; // the 6:00 normal clock
      step(1); // crownEndures callouts + The Crown Endures auras
      rec.snapshot('crown-endures');

      // ----- Kill: grantNythraxisLockout + onBossDeath death dialogue -----
      // Clear the dialogue lock so the (non-critical) death line is not suppressed by
      // the still-active enrage yell.
      (boss.nythraxis as NythraxisEncounterState).dialogueBusyUntil = 0;
      sim.dealDamage(tank, boss, boss.hp, false, 'physical', null, 'hit', true);
      step(1); // updateMob dead-branch -> onBossDeath schedules the death dialogue
      rec.snapshot('death');
      step(20 * 3); // drain the delayed death-dialogue yells
    },
  };
}

// The HEROIC claim on the same raid boss, and it exists to close the sibling
// residual the 'nythraxis_patterns' block in content/dungeons.ts records in
// prose: loot/loot_roll.ts walks the base table first and THEN rolls the
// HEROIC_BOSS_LOOT entries in the SAME call, so every heroic-only draw sits one
// position later for each rollGroup appended at the base tail. The scenario
// above enters with NO difficulty (a normal kill), so no golden covered a
// heroic claim at all, and masterwrought Phase 11f appends exactly such a tail
// group. The heroic stream is therefore recorded FIRST, as the phase's own
// commit, the same discipline the rift rank ladder took below.
//
// DELIBERATELY LEAN, and not a second full pull: the residual is about the LOOT
// stream, the encounter script is already pinned frame by frame above, and the
// full pull is the suite's heaviest recording. The boss dies to one lethal hit
// at the pull, which is what the heroic arm of tests/dungeons.test.ts does.
//
// SEED 4504 WAS MEASURED, NOT PICKED, against two conditions at once, and it is
// the FIRST seed from 4500 satisfying both (the hunt drove this very scenario
// body and swapped only the Sim seed):
//   1. COPPER ABOVE THE NORMAL CEILING. A normal kill rolls
//      rng.int(90000, 210000) off the 150 000 base and a heroic one
//      rng.int(120000, 280000) off NYTHRAXIS_HEROIC_COPPER, and the two bands
//      OVERLAP, so only a roll above 210 000 proves the heroicCopper
//      substitution actually fired rather than merely being consistent with it.
//      This seed rolls 248 208.
//   2. THE EXISTING BASE TAIL GROUP WINNING. 'nythraxis_patterns' is the LAST
//      group in the base walk, so a seed where it sheds a pattern pins the
//      outcome of the draw immediately BEFORE the position Phase 11f appends
//      into. This seed sheds pattern_wyrmfall_pendant.
// Measured over seeds 4500 to 4513: 8 of 14 cleared the copper condition (the
// band above 210 000 is 70 000 of the 160 001 wide heroic range, so 8 is where
// it should land), 5 of 14 shed a pattern (the group's total is 0.40), and 4
// cleared both.
function nythraxisHeroicClaim(): Scenario {
  return {
    name: 'nythraxis_heroic_claim',
    coverage: [
      'rollLoot HEROIC arm on the raid boss: the base-table walk, then the appended HEROIC_BOSS_LOOT draws in the SAME call (the nythraxis_heroic_weapon rollGroup, then the four ungrouped mount chances in array order), which is the stream position a base-table tail append shifts',
      'heroicItem(): the base set-piece and legendary drops swapped IN PLACE for their raid-tier heroic variants (content/heroic_variants.ts), a swap only a heroic claim reaches',
      'LootEntry.heroicCopper: the raised finale money base substituted on the SAME single int draw (NYTHRAXIS_HEROIC_COPPER), a value swap and never an extra draw',
      'awardHeroicMarks on a heroic raid kill (instances/dungeons) plus the raid lockout, neither of which a normal claim grants',
      'class:warrior',
    ],
    sampleEvery: 10,
    build: () => new Sim({ seed: 4504, playerClass: 'warrior', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const tankPid = sim.addPlayer('warrior', 'HeroicTank') as number;
      sim.setPlayerLevel(MAX_LEVEL, tankPid);
      sim.setSpec('prot', tankPid);
      (sim.players.get(tankPid) as PlayerMeta).questsDone.add('q_nythraxis_bound_guardian');
      for (let i = 0; i < 4; i++) {
        const pid = sim.addPlayer('mage', `HeroicDps${i}`) as number;
        sim.setPlayerLevel(MAX_LEVEL, pid);
        sim.partyInvite(pid, tankPid);
        sim.partyAccept(pid);
      }
      sim.convertPartyToRaid(tankPid); // the raid gate wants five
      // The ONE line that separates this scenario from its sibling above: the
      // claim is heroic, so rollLoot's instances.find(difficulty === 'heroic')
      // resolves and both heroic arms run.
      sim.setDungeonDifficulty('heroic', tankPid);
      sim.enterDungeon('nythraxis_boss_arena', tankPid);
      const tank = sim.entities.get(tankPid) as AnyEntity;
      const boss = [...sim.entities.values()].find(
        (e: AnyEntity) => e.kind === 'mob' && e.templateId === NYTHRAXIS_BOSS_ID && !e.dead,
      ) as AnyEntity;
      rec.track(boss.id);
      rec.notes.bossId = boss.id;
      rec.notes.tankPid = tankPid;

      // Stage the whole raid inside PARTY_XP_RANGE of the boss. NOT cosmetic:
      // handleDeath builds its participation snapshot from the party members
      // within that range, and awardHeroicMarks pays exactly that snapshot, so
      // a raid left at the door would record a one-player mark payout and stop
      // being a representative heroic clear. Y is pinned to the arena floor the
      // way the full pull's floorTeleport does (the shared teleport helper
      // snaps to OVERWORLD terrain, which floats an instanced player into
      // lethal falling damage).
      const stage = (e: AnyEntity, x: number, z: number) => {
        e.pos.x = x;
        e.pos.z = z;
        e.pos.y = boss.pos.y;
        e.prevPos = { ...e.pos };
        e.fallStartY = boss.pos.y;
        e.vy = 0;
        e.onGround = true;
        sim.rebucket(e);
      };
      stage(tank, boss.pos.x, boss.pos.z - 6);
      const dps = [...sim.players.values()]
        .filter((m) => m.entityId !== tankPid)
        .map((m) => sim.entities.get(m.entityId) as AnyEntity);
      for (let i = 0; i < dps.length; i++) {
        stage(dps[i], boss.pos.x - 3 + i * 2, boss.pos.z - 12);
      }
      rec.snapshot('claimed');

      sim.dealDamage(tank, boss, boss.hp + 1000, false, 'physical', null, 'hit', true);
      rec.tick(1); // updateMob dead-branch -> handleDeath -> rollLoot + the marks award
      rec.snapshot('death');
    },
  };
}

// C3 aura/regen runner: the per-tick aura/regen/timer slice that moves to
// src/sim/combat/auras.ts. Three phases pin the pieces other scenarios miss:
//  A. DoT-kills-mid-tick guard: a victim mob carries a buff at index 0 and a lethal
//     dot at index 1. updateAuras walks auras BACKWARD, so the dot ticks first; its
//     dealDamage drops the victim to dead and the `if (e.dead) return;` guard (~3095)
//     short-circuits BEFORE the index-0 aura is reached (handleDeath has already cleared
//     the corpse's auras, so without the guard the loop would walk a mutated list).
//     Reordering or dropping the guard forks the draw order / trace.
//  B. updateRegen eat/drink (the ctx.healingTakenMult seam call + the 'heal' emit) and
//     mana/hp regen, plus a short buff_ap that expires inside updateAuras -> statsDirty
//     -> recalcPlayerStats (player branch) + applyNonPlayerStatAura on expiry.
//  C. A ground AoE pulsing over 2+ hostiles so pulseGroundAoE iterates hostilesInRadius
//     and draws rng.range once per in-radius target in stable order (paladin_consecration
//     only ever has one mob in radius).
function c3AuraRunner(): Scenario {
  return {
    name: 'c3_aura_runner',
    coverage: [
      'updateAuras dot-tick kills target mid-walk -> e.dead guard short-circuits (~3095)',
      'updateAuras aura-expiry statsDirty -> recalcPlayerStats + applyNonPlayerStatAura',
      "updateRegen eat/drink path (ctx.healingTakenMult + 'heal' emit) + out-of-combat regen",
      'pulseGroundAoE over 2+ in-radius hostiles: rng.range per target, stable order',
      'class:paladin',
    ],
    sampleEvery: 5,
    build: () => new Sim({ seed: 1017, playerClass: 'paladin', autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      sim.setPlayerLevel(20); // consecration learnLevel 10
      sim.setSpec('protection');
      const p = sim.player as AnyEntity;
      beef(p);

      // ----- Phase A: a DoT kills the victim mid-updateAuras (the e.dead guard) -----
      // The buff at index 0 + the lethal dot at index 1: the backward walk ticks the dot
      // first, its dealDamage kills the victim, and the guard returns before index 0 is
      // touched (the rider buff survives intact on the corpse). The dot is sourceless
      // (caster id absent) so the death cascade stays minimal and attributable.
      const ABSENT_SOURCE = 999999;
      const victim = spawnMob(sim, 'forest_wolf', 5, 40, p.pos.y, 40);
      victim.hostile = true;
      victim.auras.push(
        aura({
          id: 'rider_buff',
          name: 'Rider',
          kind: 'buff_armor',
          value: 10,
          sourceId: ABSENT_SOURCE,
        }),
      );
      victim.auras.push(
        aura({
          id: 'lethal_dot',
          name: 'Rupture',
          kind: 'dot',
          value: 9999,
          sourceId: ABSENT_SOURCE,
          tickInterval: 0.05,
        }),
      );
      rec.track(victim.id);
      rec.notes.victimId = victim.id;
      rec.tick(2); // tick 1: dot ticks -> lethal -> guard fires; the index-0 buff survives
      rec.snapshot('dot-guard');

      // ----- Phase B: updateRegen eat/drink + an aura-expiry statsDirty recalc -----
      // Out of combat with hp/mana to recover, sitting to eat + drink. updateRegen fires
      // every 40 ticks (the 2s classic tick): the food heal runs ctx.healingTakenMult +
      // the 'heal' emit, the drink restores mana, and the short buff_ap expires inside
      // updateAuras -> statsDirty -> recalcPlayerStats (+ applyNonPlayerStatAura).
      // The hp deficit is a FRACTION of the beefed maxHp (50000, see `beef` above), not
      // an absolute amount: recalcPlayerStats preserves the hp/maxHp FRACTION across a
      // maxHp change (entity.ts `hpFrac`), so once the buff_ap expiry below shrinks
      // maxHp back down to the real (unbeefed) paladin value, an absolute deficit like
      // "600 short of 50000" collapses to a tiny few points of the real pool, small
      // enough that a single stacked natural-regen tick (#1608: eating no longer blocks
      // it) closes the whole gap before the food tick's own check runs, and the food
      // heal this phase exists to cover never fires. A fractional deficit survives the
      // rescale untouched, so the food heal still has real work left to do afterward.
      p.inCombat = false;
      p.combatTimer = 99;
      p.fiveSecondRule = 99;
      p.hp = Math.max(1, Math.round(p.maxHp * 0.4));
      p.resource = Math.max(0, p.maxResource - 300);
      p.eating = {
        itemId: 'parity_food',
        kind: 'food',
        hpPer2s: 90,
        manaPer2s: 0,
        remaining: 6,
        ticksElapsed: 0,
      };
      p.drinking = {
        itemId: 'parity_drink',
        kind: 'drink',
        hpPer2s: 0,
        manaPer2s: 50,
        remaining: 6,
        ticksElapsed: 0,
      };
      p.auras.push(
        aura({
          id: 'short_buff',
          name: 'Blessing',
          kind: 'buff_ap',
          value: 20,
          sourceId: p.id,
          duration: 1.5,
        }),
      );
      rec.tick(60); // >40: updateRegen fires (tick 40); buff_ap expires -> statsDirty recalc
      rec.snapshot('regen-expiry');

      // ----- Phase C: a ground AoE pulsing over 2+ hostiles -----
      // Two beefed mobs clustered inside Consecration's 6 m radius so pulseGroundAoE
      // iterates hostilesInRadius (>=2 targets), drawing rng.range once per target in
      // entities-insertion order, from BOTH callers (the on-cast pulse + deferred ticks).
      const a1 = spawnMob(sim, 'forest_wolf', 5, p.pos.x + 2, p.pos.y, p.pos.z + 2);
      const a2 = spawnMob(sim, 'forest_wolf', 5, p.pos.x - 2, p.pos.y, p.pos.z - 2);
      for (const m of [a1, a2]) {
        beef(m, 40000);
        m.hostile = true;
      }
      rec.track(a1.id, a2.id);
      rec.notes.aoeMobIds = [a1.id, a2.id];
      p.resource = p.maxResource;
      p.gcdRemaining = 0;
      sim.castAbility('consecration'); // immediate on-cast pulse + deferred interval pulses
      rec.tick(20 * 6); // 6s of interval-2 deferred pulses over both mobs
    },
  };
}

// C4a casting lifecycle: drives the player cast lifecycle end to end across three
// caster classes plus a fishing cast, so the cast-start / updateCasting-progress /
// pushback / cancel / channel-tick / finish branches and their rng draws are all
// pinned in one trace. Forks no behavior off castAbility -> updateCasting; every
// interrupt rides the real dealDamage spell-pushback block (cancel vs pushback).
//  - mage fireball: timed-cast START (gcd arm) -> a mid-cast melee hit takes the
//    pushbackCast timed branch (+CAST_PUSHBACK_SEC) -> the cast FINISHES ->
//    applyAbility spell-hit roll (rng.chance(spellHitChance)) -> runEffects.
//  - priest lesser_heal (self): timed-cast START -> a silence aura lands ->
//    updateCasting's silence branch CANCELS it (cancelCast, castStop success:false).
//  - warlock drain_life: channel START (spend+arm at START) -> applyChannelTick
//    fires (drainTick rng.range draw + dealDamage + self-heal + healingThreat) ->
//    a mid-channel hit takes the pushbackCast channel-fraction branch.
//  - warlock fishing cast: a non-lethal hit CANCELS it (the FISHING_CAST_ID arm of
//    dealDamage's spell-pushback block -> cancelCast, not pushback).
function c4aCastingLifecycle(): Scenario {
  return {
    name: 'c4a_casting_lifecycle',
    coverage: [
      'castAbility timed-cast START (mage fireball) + Math.max gcd arm',
      'updateCasting progress + finish -> applyAbility spell-hit roll (rng) -> runEffects',
      'single-slot spell queue (#1360): tail-window press queues, fires on completion',
      'pushbackCast timed branch (+CAST_PUSHBACK_SEC) via dealDamage mid-cast',
      'updateCasting silence branch -> cancelCast (priest lesser_heal, holy)',
      'castAbility channel START (warlock drain_life): spend+arm at START',
      'applyChannelTick drainTick (rng.range draw + dealDamage + self-heal + healingThreat)',
      'pushbackCast channel-fraction branch via dealDamage mid-channel',
      'cancelCast fishing arm via dealDamage (FISHING_CAST_ID, not pushback)',
      'multi-class casters: mage/priest/warlock',
    ],
    sampleEvery: 5,
    build: () => new Sim({ seed: 1017, playerClass: 'mage', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const mage = sim.addPlayer('mage', 'Mg') as number;
      const priest = sim.addPlayer('priest', 'Pr') as number;
      const warlock = sim.addPlayer('warlock', 'Wl') as number;
      const eMage = sim.entities.get(mage) as AnyEntity;
      const ePriest = sim.entities.get(priest) as AnyEntity;
      const eWarlock = sim.entities.get(warlock) as AnyEntity;
      // Level 12: fireball rank 3 (3.0s), lesser_heal rank 3 (2.0s, holy),
      // drain_life rank 1 (3s channel / 3 ticks = 1s per tick). drain_life needs >=9.
      for (const pid of [mage, priest, warlock]) sim.setPlayerLevel(12, pid);
      teleport(sim, eMage, -3, -45);
      teleport(sim, ePriest, 0, -45);
      teleport(sim, eWarlock, 3, -45);
      for (const e of [eMage, ePriest, eWarlock]) beef(e, 20000);

      // An idle (un-aggroed) hostile dummy the casters target; hostile=true so
      // isHostileTo passes, aiState idle so it does not retaliate mid-cast.
      const mob = spawnMob(sim, 'forest_wolf', 8, 0, eMage.pos.y, -40);
      beef(mob, 200000);
      mob.hostile = true;
      mob.aiState = 'idle';
      rec.track(mob.id);
      rec.notes.mageId = mage;
      rec.notes.priestId = priest;
      rec.notes.warlockId = warlock;
      rec.notes.mobId = mob.id;

      // --- mage: timed-cast start -> mid-cast pushback -> finish -> applyAbility ---
      eMage.resource = eMage.maxResource;
      face(eMage, mob);
      sim.targetEntity(mob.id, mage);
      sim.castAbility('fireball', mage); // timed-cast START (castStart)
      rec.tick(1); // updateCasting progress one tick
      sim.dealDamage(mob, eMage, 40, false, 'physical', null, 'hit'); // pushbackCast timed branch
      rec.snapshot('mage-pushback');
      rec.tick(120); // let the 2.5s cast (+ pushback) finish -> applyAbility -> runEffects

      // --- mage: spell queue (#1360): a press in the cast tail queues, fires on completion ---
      eMage.resource = eMage.maxResource;
      face(eMage, mob);
      sim.castAbility('fireball', mage); // second timed-cast START (fresh cast, no pushback)
      // drain to inside the queue window: tick one at a time (cast time varies by rank/level,
      // so a hardcoded tick count would silently drift outside the window) until castRemaining
      // is within CAST_QUEUE_WINDOW_SEC but the cast has not yet completed.
      while (eMage.castRemaining > CAST_QUEUE_WINDOW_SEC) rec.tick(1);
      if (!(eMage.castingAbility && eMage.castRemaining > 0)) {
        throw new Error(
          'c4a_casting_lifecycle: fireball cast completed before entering the queue window',
        );
      }
      sim.castAbility('fireball', mage); // queues instead of erroring "You are busy."
      if (eMage.queuedCastAbility !== 'fireball') {
        throw new Error('c4a_casting_lifecycle: press inside the queue window did not queue');
      }
      rec.snapshot('mage-queued');
      rec.tick(20); // finishes the in-flight cast (fires the queued one) and lets it progress

      // --- priest: timed self-heal start -> silence lands -> updateCasting cancel ---
      ePriest.hp = Math.max(1, ePriest.maxHp - 1000);
      ePriest.resource = ePriest.maxResource;
      sim.castAbility('lesser_heal', priest); // self (friendly fallback), timed START
      rec.tick(1); // progress one tick (no interrupt yet)
      ePriest.auras.push(
        aura({
          id: 'c4a_silence',
          name: 'Silenced',
          kind: 'silence',
          value: 0,
          sourceId: mob.id,
          duration: 4,
        }),
      );
      rec.tick(1); // updateCasting silence branch -> cancelCast (castStop success:false)
      rec.snapshot('priest-silence-cancel');

      // --- warlock: channel start -> channel tick -> channel-fraction pushback ---
      eWarlock.hp = Math.max(1, eWarlock.maxHp - 500); // so the drain self-heal lands
      eWarlock.resource = eWarlock.maxResource;
      face(eWarlock, mob);
      sim.targetEntity(mob.id, warlock);
      sim.castAbility('drain_life', warlock); // channel START (spend+arm at START)
      rec.tick(22); // first channel tick fires at ~1s (20 ticks): applyChannelTick draws rng
      sim.dealDamage(mob, eWarlock, 40, false, 'physical', null, 'hit'); // pushbackCast channel branch
      rec.snapshot('warlock-channel-pushback');
      rec.tick(8);

      // --- warlock: a fishing cast cancelled by a hit (cancelCast fishing arm) ---
      eWarlock.castingAbility = FISHING_CAST_ID;
      eWarlock.castRemaining = 5;
      eWarlock.castTotal = 5;
      eWarlock.channeling = false;
      sim.dealDamage(mob, eWarlock, 20, false, 'physical', null, 'hit'); // cancelCast, not pushback
      rec.snapshot('warlock-fishing-cancel');
      rec.tick(5);
    },
  };
}

// M4 mob death-lifecycle: the five execution bodies (frenzyPackmates,
// armDeathThroes, detonateCorpse, respawnMob, despawnSummonedAdds) driven through
// their stable entry points so the move is checked against a committed golden:
// frenzy + arm fire from handleDeath (via dealDamage); detonate + respawn fire
// from the updateMob corpse-tick. Pins the two rng draws this slice carries:
// detonateCorpse's rng.range(min,max) per in-radius player and respawnMob's
// rng.range(2,8) wanderTimer. Drives like mobLocomotion (direct updateMob +
// snapshot, no full tick) so each path fires in isolation.
function mobLifecycle(): Scenario {
  return {
    name: 'mob_lifecycle',
    coverage: [
      'death -> frenzyPackmates: a packFrenzy mob death gives same-template hostile neighbors the Pack Frenzy buff_haste aura (different-template boar unaffected; no rng)',
      'death -> armDeathThroes: a deathThroes mob arms its detonateTimer fuse + swell telegraph (no rng)',
      'corpse-tick -> detonateCorpse: fuse reaches 0, rng.range(dt.min,dt.max) per in-radius living player + dealDamage burst, fires once',
      'corpse-tick -> respawnMob: a slain wild mob respawns at spawnPos (rng.range(2,8) wanderTimer) and despawnSummonedAdds drops its summoned add',
      'corpse-tick gate: a dungeon mob (spawnPos.x > DUNGEON_X_THRESHOLD) stays dead, no respawn',
    ],
    sampleEvery: 1,
    build: () => new Sim({ seed: 1015, playerClass: 'warrior', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const pid = sim.addPlayer('warrior', 'Anvil');
      const player = sim.entities.get(pid) as AnyEntity;
      rec.track(pid);
      rec.notes.pid = pid;
      const revive = () => {
        player.hp = 1_000_000;
      };

      // 1) Pack frenzy: kill one forest_wolf amid a same-template pack. Survivors
      // within packFrenzy.radius (12) gain the Pack Frenzy haste aura; a
      // different-template boar in range stays unaffected (frenzyPackmates draws no rng).
      const wolfA = spawnMob(
        sim,
        'forest_wolf',
        5,
        player.pos.x + 3,
        player.pos.y,
        player.pos.z + 3,
      );
      const wolfB = spawnMob(
        sim,
        'forest_wolf',
        5,
        player.pos.x + 5,
        player.pos.y,
        player.pos.z + 3,
      );
      const wolfC = spawnMob(
        sim,
        'forest_wolf',
        5,
        player.pos.x + 7,
        player.pos.y,
        player.pos.z + 3,
      );
      const boar = spawnMob(sim, 'wild_boar', 5, player.pos.x + 4, player.pos.y, player.pos.z + 4);
      rec.track(wolfA.id, wolfB.id, wolfC.id, boar.id);
      lethal(sim, player, wolfA); // handleDeath -> frenzyPackmates(wolfA)
      rec.notes.wolfBFrenzied = wolfB.auras.some((a) => a.id === 'pack_frenzy');
      rec.notes.wolfCFrenzied = wolfC.auras.some((a) => a.id === 'pack_frenzy');
      rec.notes.boarFrenzied = boar.auras.some((a) => a.id === 'pack_frenzy');
      rec.snapshot('pack-frenzy');

      // 2) Death Throes arm: kill a bog_bloat with the player in blast radius (8).
      // The corpse arms a detonateTimer fuse (delay 1.5s) + the swell telegraph.
      const bog = spawnMob(sim, 'bog_bloat', 10, player.pos.x + 2, player.pos.y, player.pos.z + 2);
      rec.track(bog.id);
      lethal(sim, player, bog); // handleDeath -> armDeathThroes(bog): detonateTimer = 1.5
      rec.notes.bogArmed = bog.detonateTimer;
      rec.snapshot('throes-arm');

      // 3) Death Throes detonate: count the fuse down via the corpse tick. On the
      // tick the fuse reaches 0 the corpse bursts for rng.range(min,max) to the
      // in-radius player (one draw), then sets detonateTimer = Infinity (fires once).
      revive();
      for (let i = 0; i < 31; i++) asHarness(sim).updateMob(bog);
      rec.notes.bogDetonated = bog.detonateTimer === Infinity;
      rec.notes.playerHpAfterBurst = player.hp;
      rec.snapshot('throes-detonate');

      // 4) Respawn: a slain WILD mob whose corpse/respawn timers have elapsed
      // respawns at spawnPos (rng.range(2,8) wanderTimer) and despawnSummonedAdds
      // drops the add it summoned this pull.
      const wild = spawnMob(sim, 'forest_wolf', 5, 300, terrainHeight(300, 300, sim.cfg.seed), 300);
      wild.spawnPos = { x: 300, y: wild.pos.y, z: 300 };
      const add = spawnMob(sim, 'wild_boar', 5, 302, terrainHeight(302, 300, sim.cfg.seed), 300);
      rec.track(wild.id, add.id);
      lethal(sim, player, wild);
      wild.summonedIds = [add.id];
      wild.corpseTimer = 0;
      wild.respawnTimer = 0;
      wild.lootable = false;
      asHarness(sim).updateMob(wild); // corpse-tick gate -> respawnMob + despawnSummonedAdds(add)
      rec.notes.wildRespawned = !wild.dead;
      rec.notes.wildState = wild.aiState;
      rec.notes.wildAtSpawn = wild.pos.x === 300 && wild.pos.z === 300;
      rec.notes.addDespawned = !sim.entities.has(add.id);
      rec.snapshot('respawn');

      // 5) Dungeon mob stays dead: spawnPos past DUNGEON_X_THRESHOLD -> the
      // corpse-tick respawn gate is skipped, the mob never respawns into the
      // wild. (The threshold moved east with the instance plane in the world
      // grid stage 2; place relative to it, not at a literal x.)
      const dungeonX = DUNGEON_X_THRESHOLD + 100;
      const dungeonMob = spawnMob(
        sim,
        'forest_wolf',
        5,
        dungeonX,
        terrainHeight(dungeonX, 300, sim.cfg.seed),
        300,
      );
      dungeonMob.spawnPos = { x: dungeonX, y: dungeonMob.pos.y, z: 300 };
      rec.track(dungeonMob.id);
      lethal(sim, player, dungeonMob);
      dungeonMob.corpseTimer = 0;
      dungeonMob.respawnTimer = 0;
      dungeonMob.lootable = false;
      asHarness(sim).updateMob(dungeonMob);
      rec.notes.dungeonStaysDead = dungeonMob.dead;
      rec.snapshot('dungeon-stays-dead');
    },
  };
}

// Player target selection (tab / nearest / friendly cycle) + the party-scoped raid
// marker store (set/toggle/symbol-uniqueness + death-strip). T1 extracts both into
// src/sim/targeting.ts; the slice draws no rng of its own, so this pins (a) the
// targetId/autoAttack the selectors write onto the player entity, and (b) that the
// surrounding draws (the lethal blow's rollLoot) stay byte-identical across the move.
function targetingMarkers(): Scenario {
  // Raid-marker symbols are integer ids 0..7 (skull / star here).
  const SKULL = 0;
  const STAR = 1;
  return {
    name: 'targeting_markers',
    coverage: [
      'tabTarget cycle over visible enemies via orderTabTargets + grid order (~9690)',
      'targetNearestEnemy / enemyCandidates grid scan, engaged vs idle (~9724/9740)',
      'targetNearestFriendly + friendlyTabTarget wrap, autoAttack never armed (~9782/9797)',
      'setMarker set/toggle-off/symbol-uniqueness + clearEntityMarker death-strip (~11956/12002)',
    ],
    build: () => new Sim({ seed: 7177, playerClass: 'warrior', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const a = sim.addPlayer('warrior', 'Aaa');
      const b = sim.addPlayer('priest', 'Bbb');
      const c = sim.addPlayer('mage', 'Ccc');
      rec.notes.aPid = a;
      rec.notes.m2Id = -1; // filled once the mobs spawn (the SKULL-marked, killed mob)
      rec.notes.m3Id = -1; // a live STAR-marked mob whose mark must survive the kill
      const ae = sim.entities.get(a) as AnyEntity;
      const be = sim.entities.get(b) as AnyEntity;
      const ce = sim.entities.get(c) as AnyEntity;
      // cluster the trio so the friendly grid scan (radius 40) finds the allies.
      teleport(sim, ae, 0, 0);
      teleport(sim, be, 2, 0);
      teleport(sim, ce, -2, 0);
      ae.facing = 0; // face +Z so the tab cone has a stable orientation
      // hostile wild mobs at varied distance/angle: one engaged (aggro'd onto the
      // player), two idle, all inside TAB_QUERY_RADIUS.
      const m1 = spawnMob(sim, 'forest_wolf', 3, 4, 0, 4);
      const m2 = spawnMob(sim, 'forest_wolf', 3, -3, 0, 6);
      const m3 = spawnMob(sim, 'forest_wolf', 3, 0, 0, 10);
      beef(m1);
      beef(m3);
      rec.notes.m2Id = m2.id;
      rec.notes.m3Id = m3.id;
      rec.track(a, b, c, m1.id, m2.id, m3.id);
      aggroOnto(m1, ae); // m1 is "engaged" -> exercises the near-cluster branch

      // 1) cycle the visible enemies, then snap to the nearest.
      sim.tabTarget(a);
      rec.snapshot('tab-1');
      sim.tabTarget(a);
      rec.snapshot('tab-2');
      sim.tabTarget(a);
      rec.snapshot('tab-3');
      sim.targetNearestEnemy(a);
      rec.snapshot('nearest-enemy');

      // 2) form a party, then cycle friendlies (auto-attack must never arm).
      sim.partyInvite(b, a);
      sim.partyAccept(b);
      sim.partyInvite(c, a);
      sim.partyAccept(c);
      sim.targetNearestFriendly(a);
      rec.snapshot('nearest-friendly');
      sim.friendlyTabTarget(a);
      rec.snapshot('friendly-tab-1');
      sim.friendlyTabTarget(a);
      rec.snapshot('friendly-tab-2');

      // 3) markers: set, toggle off, set again, then move the symbol to another mob.
      sim.setMarker(m1.id, SKULL, a);
      rec.snapshot('mark-set');
      sim.setMarker(m1.id, SKULL, a); // same symbol same mob -> toggle off
      rec.snapshot('mark-toggle-off');
      sim.setMarker(m1.id, SKULL, a);
      sim.setMarker(m3.id, STAR, a); // a second, distinct symbol
      sim.setMarker(m2.id, SKULL, a); // uniqueness: SKULL leaves m1, lands on m2
      rec.notes.markedBeforeKill = { ...sim.markersFor(a) };
      rec.snapshot('mark-moved');

      // 4) kill the SKULL-marked mob -> clearEntityMarker strips it everywhere.
      lethal(sim, ae, m2);
      rec.snapshot('m2-dead');
    },
  };
}

// C4b effect dispatch: a multi-class drive that fans runEffects across its most
// draw-order-sensitive cases in ONE golden so the move (runEffects -> combat/
// effect_dispatch.ts) is pinned. The highest-risk reorder points the brief calls
// out are each fired at least once, in effect-array order:
//  - warrior sunder_armor: the sunder MISS roll (rng.chance(meleeMissChance)).
//  - mage arcane_explosion: aoeDamage per-target rng.range over 2 in-radius mobs.
//  - rogue sinister_strike -> eviscerate -> kidney_shot: weaponStrike awardCombo
//    latch, finisherDamage range-THEN-chance, and the combo-spend reset after the loop.
//  - paladin bastion_rite -> consecration: the live Protection self-heal/block
//    buff and the groundAoE on-cast pulse (pulseGroundAoE + groundAoEs.push).
//  - druid moonfire -> bear_form -> cat_form -> rejuvenation: directDamage range-then-
//    chance + a dot in ONE cast, exclusive selfBuff form switch (recalc), and a hot.
//  - warlock fear -> summon_imp: incapacitate fear-angle draw rng.range(-PI,PI) and the
//    summonDemon -> ctx.summonPet path. Run FIRST (clean cast environment) so the timed
//    casts are not pushed back by another caster's ground-AoE.
function c4bEffectDispatch(): Scenario {
  return {
    name: 'c4b_effect_dispatch',
    coverage: [
      'runEffects multi-class multi-effect dispatch',
      'directDamage/finisherDamage range-then-chance (druid moonfire, rogue eviscerate)',
      'incapacitate fear-angle draw rng.range(-PI,PI) (warlock fear)',
      'aoeDamage per-target rng.range (mage arcane_explosion, 2 mobs)',
      'sunder miss rng.chance (warrior sunder_armor)',
      'groundAoE on-cast pulse (paladin consecration)',
      'summonDemon -> summonPet (warlock summon_imp) + selfBuff form switch (druid)',
      'weaponStrike awardCombo latch + finisher combo-spend reset',
    ],
    sampleEvery: 5,
    build: () => new Sim({ seed: 1018, playerClass: 'warrior', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const warrior = sim.addPlayer('warrior', 'Wr') as number;
      const mage = sim.addPlayer('mage', 'Mg') as number;
      const rogue = sim.addPlayer('rogue', 'Rg') as number;
      const paladin = sim.addPlayer('paladin', 'Pl') as number;
      const druid = sim.addPlayer('druid', 'Dr') as number;
      const warlock = sim.addPlayer('warlock', 'Wl') as number;
      const eWarrior = sim.entities.get(warrior) as AnyEntity;
      const eMage = sim.entities.get(mage) as AnyEntity;
      const eRogue = sim.entities.get(rogue) as AnyEntity;
      const ePaladin = sim.entities.get(paladin) as AnyEntity;
      const eDruid = sim.entities.get(druid) as AnyEntity;
      const eWarlock = sim.entities.get(warlock) as AnyEntity;
      const cells: Array<[number, AnyEntity]> = [
        [-42, eWarrior],
        [-28, eMage],
        [-14, eRogue],
        [0, ePaladin],
        [14, eDruid],
        [42, eWarlock],
      ];
      for (const pid of [warrior, mage, rogue, paladin, druid, warlock])
        sim.setPlayerLevel(20, pid);
      // Armor Shear is an authored Protection ability in the winning Warrior
      // kit; make the scenario's intended dispatch arm reachable explicitly.
      sim.setSpec('prot', warrior);
      sim.setSpec('protection', paladin);
      for (const [x, e] of cells) {
        teleport(sim, e, x, -45);
        beef(e, 50000);
      }
      rec.notes.warriorId = warrior;
      rec.notes.mageId = mage;
      rec.notes.rogueId = rogue;
      rec.notes.paladinId = paladin;
      rec.notes.druidId = druid;
      rec.notes.warlockId = warlock;

      // Spawn an idle hostile dummy adjacent to a caster (north, within melee).
      const dummy = (owner: AnyEntity, level = 8): AnyEntity => {
        const m = spawnMob(sim, 'forest_wolf', level, owner.pos.x, owner.pos.y, owner.pos.z + 3);
        beef(m, 500000);
        m.hostile = true;
        m.aiState = 'idle';
        rec.track(m.id);
        return m;
      };
      const ready = (e: AnyEntity): void => {
        e.gcdRemaining = 0;
        e.resource = e.maxResource;
      };

      // --- warlock FIRST (timed casts in a clean environment) ---
      const mobL = dummy(eWarlock);
      rec.notes.warlockMobId = mobL.id;
      face(eWarlock, mobL);
      sim.targetEntity(mobL.id, warlock);
      ready(eWarlock);
      sim.castAbility('fear', warlock); // 1.5s cast -> incapacitate fear-angle rng.range(-PI,PI)
      rec.tick(32); // finish fear
      for (let i = 0; i < 48 && !mobL.auras.some((a) => a.id === 'fear_incap'); i++) {
        rec.tick(1);
      }
      rec.notes.warlockFearApplied = mobL.auras.some(
        (a) => a.id === 'fear_incap' && a.kind === 'incapacitate',
      );
      rec.snapshot('warlock-fear');
      ready(eWarlock);
      sim.castAbility('summon_imp', warlock); // 5s cast -> summonDemon -> ctx.summonPet
      rec.tick(101); // finish summon
      rec.snapshot('warlock-summon');

      // --- warrior: sunder_armor (sunder miss rng.chance + threat) ---
      const mobW = dummy(eWarrior);
      face(eWarrior, mobW);
      sim.targetEntity(mobW.id, warrior);
      ready(eWarrior);
      sim.castAbility('sunder_armor', warrior);
      rec.snapshot('warrior-sunder');

      // --- mage: arcane_explosion (aoeDamage per-target rng.range over 2 mobs) ---
      // Aetherburst is Chronomancer-gated (owner spec split 2026-07-14); commit the
      // arcane spec so it stays known, the same idiom as the warrior's prot above.
      sim.setSpec('arcane', mage);
      const mobM1 = spawnMob(sim, 'forest_wolf', 8, eMage.pos.x + 2, eMage.pos.y, eMage.pos.z + 1);
      const mobM2 = spawnMob(sim, 'forest_wolf', 8, eMage.pos.x - 2, eMage.pos.y, eMage.pos.z + 2);
      for (const m of [mobM1, mobM2]) {
        beef(m, 500000);
        m.hostile = true;
        m.aiState = 'idle';
        rec.track(m.id);
      }
      rec.notes.aoeMobIds = [mobM1.id, mobM2.id];
      ready(eMage);
      sim.castAbility('arcane_explosion', mage);
      rec.snapshot('mage-arcane-explosion');

      // --- rogue: sinister_strike (weaponStrike awardCombo) then finishers ---
      const mobR = dummy(eRogue);
      face(eRogue, mobR);
      sim.targetEntity(mobR.id, rogue);
      ready(eRogue);
      sim.castAbility('sinister_strike', rogue); // weaponStrike -> meleeSwing + awardCombo latch
      ready(eRogue);
      eRogue.comboPoints = 3;
      eRogue.comboUntil = sim.time + 30; // character-bound pool, kept alive through ready()
      sim.castAbility('eviscerate', rogue); // finisherDamage range-then-chance + combo reset
      ready(eRogue);
      eRogue.comboPoints = 2;
      eRogue.comboUntil = sim.time + 30;
      sim.castAbility('kidney_shot', rogue); // finisherStun + combo-spend reset
      rec.snapshot('rogue-combo-finishers');

      // --- paladin: Bastion Rite -> consecration (groundAoE) ---
      const mobP = dummy(ePaladin);
      face(ePaladin, mobP);
      sim.targetEntity(mobP.id, paladin);
      ready(ePaladin);
      sim.castAbility('bastion_rite', paladin); // live Protection block/heal choice
      ready(ePaladin);
      sim.castAbility('consecration', paladin); // groundAoE: on-cast pulse + groundAoEs.push
      rec.snapshot('paladin-bastion-consecrate');

      // --- druid: moonfire (directDamage range-then-chance + dot) -> forms -> hot ---
      const mobD = dummy(eDruid);
      face(eDruid, mobD);
      sim.targetEntity(mobD.id, druid);
      ready(eDruid);
      sim.castAbility('moonfire', druid); // directDamage (range then chance) + dot
      ready(eDruid);
      sim.castAbility('bear_form', druid); // selfBuff form + recalc
      ready(eDruid);
      sim.castAbility('cat_form', druid); // form switch (exclusive: strips bear)
      // Read the exclusive switch HERE rather than off the closing state: the
      // hot below is a healing spell, so it auto-unshifts (combat/
      // form_auto_unshift.ts) and the druid ends the scenario formless.
      rec.notes.druidCatFormActive = eDruid.auras.some((a) => a.kind === 'form_cat');
      rec.notes.druidBearFormStripped = !eDruid.auras.some((a) => a.kind === 'form_bear');
      rec.snapshot('druid-form-switch');
      ready(eDruid);
      eDruid.hp = Math.max(1, eDruid.maxHp - 1000);
      sim.targetEntity(druid, druid); // self-target the friendly hot
      sim.castAbility('rejuvenation', druid); // hot, from cat form: auto-unshifts
      rec.snapshot('druid-moonfire-forms');
    },
  };
}

// Hit-rating parity pair: the same seeded mage casts once at a +3 target, with and
// without four authored Hit pieces. The coverage test compares the two traces'
// shared-RNG count + digest. Gear changes the existing spell-hit threshold and the
// sampled entity state, but must not insert, remove, or reorder a draw.
function hitRatingHeroic(withHitGear: boolean): Scenario {
  return {
    name: withHitGear ? 'hit_rating_heroic_geared' : 'hit_rating_heroic_ungeared',
    coverage: [
      'Hit rating from authored gear vs a +3 target',
      'same shared-RNG draw count/order as the ungeared spell-resist path',
    ],
    sampleEvery: 10,
    // Seed re-hunted 1021 -> 1022 by the zones 1 to 3 quest-dedupe content: the
    // shifted world stream made the geared arm's fight unfold onto a
    // gear-conditional draw at 1021 (765 vs 761 draws), breaking the pair
    // invariant the scenario exists to pin. Re-hunted so both arms draw
    // identically again rather than relaxing the assert.
    build: () => new Sim({ seed: 1022, playerClass: 'mage' }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      sim.setPlayerLevel(20);
      if (withHitGear) {
        for (const itemId of [
          'shadowpulse_handwraps',
          'sash_of_the_sunken_court',
          'lunar_choir_leggings',
          'lunar_tide_greatstaff',
        ]) {
          sim.addItem(itemId, 1);
          sim.equipItem(itemId);
        }
      }
      const p = sim.player as AnyEntity;
      beef(p, 50000);
      const mob = spawnMob(sim, 'forest_wolf', 23, p.pos.x, p.pos.y, p.pos.z + 2);
      beef(mob, 50000);
      mob.aiState = 'idle';
      rec.track(mob.id);
      face(p, mob);
      sim.targetEntity(mob.id);
      p.resource = p.maxResource;
      sim.castAbility('fireball');
      rec.tick(120);
      rec.snapshot('fireball-landed');
      rec.notes.mobId = mob.id;
    },
  };
}

// Player auto-attack + the melee/ranged white-hit table (C5). Drives the
// updatePlayerAutoAttack tick driver across several swing intervals for five
// builds at once: a warrior meleeing a spiked-hide boar (thorns reflect tail) with
// Heroic Strike queued (queuedOnSwing spend + bonus, cooldown 0), a rogue plain
// melee, a hunter mixing instant Gutting Strike into melee, a hunter at range firing
// Auto Shot (physical, armor-mitigated, 8yd dead zone), and a mage wanding (arcane,
// no armor, no dead zone). Targets are
// re-pinned to their lane each round so the ranged dead-zone vs wand branches stay
// exercised, and the rogue's auto-attack is stopped at the end (stopAutoAttack entry).
function c5AutoAttack(): Scenario {
  return {
    name: 'c5_auto_attack',
    coverage: [
      'player auto-attack driver updatePlayerAutoAttack (swingTimer cadence, facing/range gates)',
      'meleeSwing white-hit table: single rng.next() miss/dodge + crit + armor mitigation',
      'queuedOnSwing heroic_strike spend + bonus (warrior, cooldown 0)',
      'instant raptor_strike weaponStrike mixed into the point-blank hunter lane',
      'overpowerUntil window set on a melee dodge',
      'spiked-hide reflect tail of meleeSwing (wild_boar Bristled Hide)',
      'rangedSwing Auto Shot (hunter, physical, armor-mitigated, no dead zone since v0.45)',
      'rangedSwing Wand (mage, arcane, no armor, no dead zone)',
      'stopAutoAttack public entry',
    ],
    sampleEvery: 5,
    build: () => new Sim({ seed: 1019, playerClass: 'warrior', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const warrior = sim.addPlayer('warrior', 'Wr') as number;
      const rogue = sim.addPlayer('rogue', 'Rg') as number;
      const hunterM = sim.addPlayer('hunter', 'Hm') as number;
      const hunterR = sim.addPlayer('hunter', 'Hr') as number;
      const mage = sim.addPlayer('mage', 'Mg') as number;
      const ids = [warrior, rogue, hunterM, hunterR, mage];
      for (const pid of ids) sim.setPlayerLevel(15, pid);
      const eWarrior = sim.entities.get(warrior) as AnyEntity;
      const eRogue = sim.entities.get(rogue) as AnyEntity;
      const eHunterM = sim.entities.get(hunterM) as AnyEntity;
      const eHunterR = sim.entities.get(hunterR) as AnyEntity;
      const eMage = sim.entities.get(mage) as AnyEntity;
      const lanes: Array<[AnyEntity, number]> = [
        [eWarrior, -60],
        [eRogue, -30],
        [eHunterM, 0],
        [eHunterR, 30],
        [eMage, 60],
      ];
      for (const [e, x] of lanes) {
        teleport(sim, e, x, -45);
        beef(e, 80000);
      }

      const spawnTarget = (owner: AnyEntity, key: string, dz: number, level: number): AnyEntity => {
        const m = spawnMob(sim, key, level, owner.pos.x, owner.pos.y, owner.pos.z + dz);
        beef(m, 500000);
        m.hostile = true;
        m.aiState = 'idle';
        rec.track(m.id);
        return m;
      };
      // dz 1.5 = melee (Auto Shot for the hunter, which has no dead zone since v0.45);
      // dz 20 = hunter Auto Shot band (<= 35);
      // dz 15 = wand band (no dead zone). wild_boar carries the spiked-hide thorns.
      const mobWarrior = spawnTarget(eWarrior, 'wild_boar', 1.5, 3);
      const mobRogue = spawnTarget(eRogue, 'forest_wolf', 1.5, 6);
      const mobHunterM = spawnTarget(eHunterM, 'forest_wolf', 1.5, 6);
      const mobHunterR = spawnTarget(eHunterR, 'forest_wolf', 20, 8);
      const mobMage = spawnTarget(eMage, 'forest_wolf', 15, 8);
      const pairs: Array<[number, AnyEntity, AnyEntity, number]> = [
        [warrior, eWarrior, mobWarrior, 1.5],
        [rogue, eRogue, mobRogue, 1.5],
        [hunterM, eHunterM, mobHunterM, 1.5],
        [hunterR, eHunterR, mobHunterR, 20],
        [mage, eMage, mobMage, 15],
      ];
      for (const [pid, e, m] of pairs) {
        face(e, m);
        sim.targetEntity(m.id, pid);
      }
      for (const pid of ids) sim.startAutoAttack(pid);

      for (let round = 0; round < 12; round++) {
        // Re-pin each target to its lane distance + re-face so the melee and ranged
        // (Auto Shot, Wand) branches stay deterministically exercised.
        for (const [, e, m, dz] of pairs) {
          teleport(sim, m, e.pos.x, e.pos.z + dz);
          face(e, m);
        }
        eWarrior.resource = eWarrior.maxResource;
        eHunterM.resource = eHunterM.maxResource;
        // Queue the warrior's on-next-swing ability (the guard avoids toggling it
        // off), while the Hunter uses its immediate melee Focus generator.
        if (eWarrior.gcdRemaining <= 0 && !eWarrior.castingAbility && !eWarrior.queuedOnSwing) {
          sim.castAbility('heroic_strike', warrior);
        }
        if (eHunterM.gcdRemaining <= 0 && !eHunterM.castingAbility) {
          sim.castAbility('raptor_strike', hunterM);
        }
        rec.tick(10);
      }
      rec.snapshot('swings');
      sim.stopAutoAttack(rogue); // public stop entry
      rec.tick(6);
      rec.snapshot('after-stop');
    },
  };
}

// World Market (L2): the Merchant's auction house. Two players stand at the
// Merchant; the seller lists a stack (escrow pulls it from their bags), the
// browse filter narrows then clears, the buyer buys it (coin leaves the buyer,
// goods enter their bags, the seller's proceeds = floor(price*(1-MARKET_CUT))
// wait in their collection), the seller lists then reclaims a second stack
// (escrow returns to bags), a third stack is forced past its expiry so the
// once-a-second updateMarket sweep returns it to the collection, and finally the
// seller collects (gold + the expired item move to bags). The market draws NO
// rng — its behavior is pinned entirely through PlayerMeta (copper/inventory) and
// the emitted event stream.
function marketRoundTrip(): Scenario {
  return {
    name: 'market_round_trip',
    coverage: [
      'World Market: marketList escrow (ctx.removeItem pulls the stack from bags)',
      'marketSearch browse filter (narrow to a substring, then clear)',
      'marketBuy cross-player sale: buyer copper - price + addItem; seller proceeds = floor(price*(1-MARKET_CUT))',
      'marketCancel reclaim escrow to bags',
      'updateMarket once-a-second expiry sweep (% 20): expired listing -> seller collection',
      'marketCollect: gold + expired items move to bags, collection cleared',
    ],
    build: () => new Sim({ seed: 1019, playerClass: 'warrior', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const seller = sim.addPlayer('warrior', 'Seller');
      const buyer = sim.addPlayer('mage', 'Buyer');
      const merchant = [...sim.entities.values()].find(
        (e: AnyEntity) => e.templateId === 'the_merchant',
      ) as AnyEntity;
      // Stand both at the Merchant so the proximity gate passes (nearMerchant is
      // a dist2d check, so matching x/z is enough).
      teleport(sim, sim.entities.get(seller) as AnyEntity, merchant.pos.x, merchant.pos.z);
      teleport(sim, sim.entities.get(buyer) as AnyEntity, merchant.pos.x, merchant.pos.z);
      sim.addItem('wolf_fang', 4, seller);
      requireValue(sim.players.get(buyer), 'parity scenario player').copper = 5000;
      rec.notes.seller = seller;
      rec.notes.buyer = buyer;
      rec.snapshot('market-setup');

      // 1) list a stack of 2 -> escrow pulls them from the seller's bags.
      sim.marketList('wolf_fang', 2, 300, seller);
      rec.snapshot('listed');

      // 2) browse filter narrows to the wolf_fang listing, then clears.
      sim.marketSearch(
        {
          search: 'wolf',
          itemType: 'all',
          subtype: 'all',
          armorClass: 'all',
          primaryStat: 'all',
          rarity: 'all',
          sort: 'name',
          page: 0,
          collapseLowest: false,
        },
        seller,
      );
      rec.snapshot('searched');
      sim.marketSearch(
        {
          search: '',
          itemType: 'all',
          subtype: 'all',
          armorClass: 'all',
          primaryStat: 'all',
          rarity: 'all',
          sort: 'name',
          page: 0,
          collapseLowest: false,
        },
        seller,
      );
      rec.snapshot('search-cleared');

      // 3) the buyer buys it: coin leaves the buyer, goods enter their bags, the
      // seller's proceeds (less the 5% cut) wait in their collection.
      const sale = requireValue(
        sim.marketListings.find((l) => !l.house && l.sellerName === 'Seller'),
        'parity scenario market listing',
      );
      sim.marketBuy(sale.id, undefined, buyer);
      rec.snapshot('bought');

      // 4) list a second stack then reclaim it -> the escrow returns to the bags.
      sim.marketList('wolf_fang', 1, 150, seller);
      const reclaim = requireValue(
        sim.marketListings.find((l) => !l.house && l.sellerName === 'Seller'),
        'parity scenario market listing',
      );
      sim.marketCancel(reclaim.id, seller);
      rec.snapshot('cancelled');

      // 5) list a third stack, force it past due, then run the once-a-second
      // sweep (updateMarket fires at tickCount % 20 === 0) -> returns to collection.
      sim.marketList('wolf_fang', 1, 200, seller);
      const expiring = requireValue(
        sim.marketListings.find((l) => !l.house && l.sellerName === 'Seller'),
        'parity scenario market listing',
      );
      expiring.expiresAt = sim.time - 1;
      rec.tick(20);
      rec.snapshot('expired');

      // 6) collect everything waiting: the sale gold + the expired item -> bags.
      sim.marketCollect(seller);
      rec.snapshot('collected');
    },
  };
}

// Inventory + vendor (W2): the player-facing items/vendor command surface that is
// still inline on Sim today and the W2 slice extracts into src/sim/items.ts behind
// SimContext. Drives buyItem, equipItem (an empty-slot equip then a same-slot SWAP
// that returns the old piece to the bags via addItemSilent + recalcPlayerStats),
// unequipItem (piece back to bags + recalc), useItem (food/drink sit, potion heal +
// cooldown, elixir aura), discardItem, sellItem (vendorInRange gate + recordVendorBuyback
// + meta.copper payout), sellAllJunk (bulk gray sweep; plain grays record no buyback), and
// buyBackItem (meta.copper spend + addItemSilent + onInventoryChangedForQuests). Pins
// copper / inventory / equipment / vendorBuyback in samplePlayerMeta so the W2 move stays
// byte-identical. None of these commands draw rng, so the draw-order log must be UNCHANGED
// across the move.
function inventoryVendor(): Scenario {
  return {
    name: 'inventory_vendor',
    coverage: [
      'buyItem: meta.copper - buyValue*stackSize + addItem stack at trader_wilkes (vendor proximity gate)',
      'equipItem empty-slot equip + recalcPlayerStats',
      'equipItem same-slot SWAP: old piece returned to bags via addItemSilent + recalc',
      'unequipItem: piece back to bags, slot emptied, recalc',
      'useItem food/drink (sit + eating/drinking slot), potion (heal + cooldown), elixir (applyAura)',
      'discardItem: removeItem the discarded count',
      'sellItem: vendorInRange gate + recordVendorBuyback + meta.copper payout',
      'sellAllJunk: bulk gray sweep, plain grays skip buyback, one summary line',
      'buyBackItem: meta.copper spend + addItemSilent + onInventoryChangedForQuests',
    ],
    build: () => new Sim({ seed: 5150, playerClass: 'warrior', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const buyer = sim.addPlayer('warrior', 'Buyer');
      const meta = sim.players.get(buyer) as PlayerMeta;
      const p = sim.entities.get(buyer) as AnyEntity;
      const wilkes = [...sim.entities.values()].find(
        (e: AnyEntity) => e.templateId === 'trader_wilkes',
      ) as AnyEntity;
      // Stand at the vendor so the buyItem proximity + vendorInRange gates pass.
      teleport(sim, p, wilkes.pos.x + 2, wilkes.pos.z);
      meta.copper = 1000;
      rec.notes.buyer = buyer;
      rec.snapshot('iv-setup');

      // 1) buy a food, a drink, and a potion from the merchant (copper - buyValue each).
      sim.buyItem(wilkes.id, 'baked_bread', undefined, buyer);
      sim.buyItem(wilkes.id, 'spring_water', undefined, buyer);
      sim.buyItem(wilkes.id, 'minor_healing_potion', undefined, buyer);
      rec.snapshot('bought');

      // 2) equip a helmet into the empty slot, then a second helmet to force a SWAP
      //    (the old piece returns to the bags via addItemSilent) + recalcPlayerStats.
      sim.addItem('cryptbone_helm', 1, buyer);
      sim.addItem('roadwardens_helm', 1, buyer);
      sim.equipItem('cryptbone_helm', buyer);
      rec.snapshot('equipped');
      sim.equipItem('roadwardens_helm', buyer);
      rec.snapshot('equip-swapped');

      // 3) unequip the helmet back to the bags (recalc).
      sim.unequipItem('helmet', buyer);
      rec.snapshot('unequipped');

      // 4) consume: food + drink (sit + slot), a potion (heal + cooldown), an elixir (aura).
      sim.useItem('baked_bread', buyer);
      sim.useItem('spring_water', buyer);
      rec.snapshot('consumed');
      p.hp = p.maxHp - 50;
      sim.useItem('minor_healing_potion', buyer);
      rec.snapshot('quaffed-potion');
      sim.addItem('elixir_of_the_bear', 1, buyer);
      sim.useItem('elixir_of_the_bear', buyer);
      rec.snapshot('quaffed-elixir');
      // A second same-stat elixir pins the per-kind exclusivity path (the
      // shared elixir_buff_sta id replaces the Bear aura, last drunk wins,
      // plus the fade event for the displaced different-name aura).
      sim.addItem('elixir_of_the_serpent', 1, buyer);
      sim.useItem('elixir_of_the_serpent', buyer);
      rec.snapshot('quaffed-second-elixir');

      // 5) discard one of a gray stack.
      sim.addItem('wolf_fang', 3, buyer);
      sim.discardItem('wolf_fang', 1, buyer);
      rec.snapshot('discarded');

      // 6) sell one gray item to the vendor (copper payout + buyback record).
      sim.sellItem('wolf_fang', 1, buyer);
      rec.snapshot('sold');

      // 7) bulk-sell the remaining gray (sellAllJunk: one summary line; plain grays skip buyback).
      // bandit_bandana was the fodder here until phase 11l promoted it to a
      // common trophy reagent; soggy_moccasin keeps the junk-sold beat live.
      sim.addItem('soggy_moccasin', 1, buyer);
      sim.sellAllJunk(buyer);
      rec.snapshot('sold-junk');

      // 8) buy one back (copper spend + addItemSilent + onInventoryChangedForQuests).
      sim.buyBackItem('wolf_fang', undefined, undefined, buyer);
      rec.snapshot('bought-back');
    },
  };
}

// Personal bank: the per-character deposit box. A player stands at a
// bursar and moves a stack in and out through the pooled deposit/withdraw commands,
// then buys a slot expansion. Exercises every state transition the bank owns:
//  - bankDeposit partial (a fraction of a fungible stack leaves the bags);
//  - bankDeposit whole (the rest of the stack, merging into the bank slot);
//  - bankWithdraw partial then whole (the mirror, gated by bag capacity);
//  - bankBuySlots (copper - table price, purchasedSlots + 6).
// It then walks the MATERIALS VAULT, the second store at the same banker counter,
// through its own transitions (count-only storage, so a per-material count and a
// rung ladder rather than slots):
//  - vaultBuyUpgrade rung 0 (the unlock: copper - 20000, upgrades 0 -> 1);
//  - vaultDeposit partial (a fraction of a material stack leaves the bags);
//  - vaultDeposit whole, of a SECOND material id, so the stock is multi-key:
//    two independent counts have to reconcile, which a single-key stock cannot
//    show. Key ORDER is NOT what this proves and is not claimed anywhere below:
//    tests/parity/trace.ts canonicalizes every object by sorting its keys, so
//    the golden renders the same two lines whatever order the sim stored them
//    in, and an insertion-ordered regression could never redden it;
//  - vaultWithdraw partial (the mirror, gated by bag capacity);
//  - vaultBuyUpgrade rung 1 (copper - 50000, upgrades 1 -> 2).
// The per-material CEILING the rungs widen is deliberately not claimed here:
// PlayerMeta carries stock and upgrades only, so the golden can show the rung
// climbing but never the cap it derives.
// Neither store draws any rng (both are pure pooled/count math), so the draw-order
// digest must stay byte-identical; their behavior is pinned entirely through
// PlayerMeta (copper + inventory + bank + vault) and the emitted event stream.
// Modeled on market_round_trip.
function bankRoundTrip(): Scenario {
  return {
    name: 'bank_round_trip',
    coverage: [
      'bankDeposit partial: a fraction of a fungible stack moves bags -> bank',
      'bankDeposit whole: the remaining stack merges into the bank slot',
      'bankWithdraw partial then whole: bank -> bags, gated by bag capacity',
      'bankBuySlots: meta.copper - BANK_EXPANSION_PRICES[0] + purchasedSlots + 6',
      'banker-proximity gate (nearBanker) satisfied by standing at a bursar',
      'vaultBuyUpgrade rung 0: the unlock, meta.copper - VAULT_UPGRADE_PRICES[0]',
      'vaultDeposit partial: a fraction of a material stack moves bags -> vault stock',
      'vaultDeposit whole: a SECOND material id, so vault.stock is multi-key',
      'multi-key stock in CANONICAL form: two ids, each count reconciled on its own',
      'vaultWithdraw partial: vault stock -> bags, keyed by itemId (no slots)',
      'vaultBuyUpgrade rung 1: meta.copper - VAULT_UPGRADE_PRICES[1], upgrades 1 -> 2',
      'vaultDepositAll: the batched sweep stocks every eligible material, skips gear',
    ],
    build: () => new Sim({ seed: 1024, playerClass: 'warrior', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const pid = sim.addPlayer('warrior', 'Vaultkeeper');
      const meta = sim.players.get(pid) as PlayerMeta;
      // Stand at a bursar so the nearBanker gate passes (dist2d check, matching x/z
      // is enough). bankerIds is the Sim anchor list seeded by the ctor.
      const banker = sim.entities.get(sim.bankerIds[0]) as AnyEntity;
      teleport(sim, sim.entities.get(pid) as AnyEntity, banker.pos.x, banker.pos.z);
      sim.addItem('wolf_fang', 5, pid);
      meta.copper = 1000;
      rec.notes.pid = pid;
      rec.snapshot('bank-setup');

      // 1) deposit a partial count: 2 of the 5-stack leaves the bags for the bank.
      const depIdx = meta.inventory.findIndex((s) => s.itemId === 'wolf_fang');
      sim.bankDeposit(depIdx, 2, pid);
      rec.snapshot('deposited-partial');

      // 2) deposit the whole remaining stack (3): merges into the bank's wolf_fang slot.
      const depIdx2 = meta.inventory.findIndex((s) => s.itemId === 'wolf_fang');
      sim.bankDeposit(depIdx2, undefined, pid);
      rec.snapshot('deposited-whole');

      // 3) withdraw a partial count (1) back into the bags.
      sim.bankWithdraw(0, 1, pid);
      rec.snapshot('withdrew-partial');

      // 4) withdraw the whole remaining bank stack (4) back into the bags.
      sim.bankWithdraw(0, undefined, pid);
      rec.snapshot('withdrew-whole');

      // 5) buy the first slot expansion: copper - 500, purchasedSlots 0 -> 6.
      sim.bankBuySlots(pid);
      rec.snapshot('bought-slots');

      // The Materials Vault arm, at the same bursar (nearBanker is already
      // satisfied). Count-only storage: PlayerMeta.vault holds one number per
      // material id plus the rung ladder, both already sampled by samplePlayerMeta.
      // 6) stock the purse and the bags for the vault ladder: 20000 + 40000 for
      //    the two rungs, plus a 1000 REMAINDER on purpose. An exact 0 balance
      //    is inert to the canonicalizer (trace.ts drops inert keys), so the
      //    copper key would VANISH from the last snapshots and the second
      //    purchase would be evidenced only by an absence. A nonzero remainder
      //    makes the final price a value the golden actually shows.
      //    TWO material ids, not one: a single-key stock cannot show two counts
      //    reconciling independently (the deposit of one leaving the other
      //    untouched, and the later withdraw moving only its own).
      meta.copper = 61000;
      sim.addItem('copper_ore', 10, pid);
      sim.addItem('ashwood_log', 4, pid);
      rec.snapshot('vault-setup');

      // 7) unlock the vault (rung 0): copper - 20000, upgrades 0 -> 1. (The
      //    per-material ceiling this rung widens is derived, not stored, so the
      //    golden cannot show it; see the header.)
      sim.vaultBuyUpgrade(pid);
      rec.snapshot('vault-unlocked');

      // 8) deposit a partial count: 6 of the 10-stack leaves the bags as stock.
      const oreIdx = meta.inventory.findIndex((s) => s.itemId === 'copper_ore');
      sim.vaultDeposit(oreIdx, 6, pid);
      rec.snapshot('vault-deposited-partial');

      // 9) deposit a SECOND material, whole stack, so the stock holds two keys.
      //    ashwood_log arrives AFTER copper_ore and the golden renders it
      //    first, but that is the canonicalizer sorting keys, NOT evidence
      //    about storage order: the two lines would read identically either
      //    way. What this step does pin is that the second deposit adds its own
      //    key and leaves copper_ore's count alone.
      const logIdx = meta.inventory.findIndex((s) => s.itemId === 'ashwood_log');
      sim.vaultDeposit(logIdx, undefined, pid);
      rec.snapshot('vault-deposited-second-material');

      // 10) withdraw 2 back into the bags, keyed by itemId (the vault has no slots).
      sim.vaultWithdraw('copper_ore', 2, pid);
      rec.snapshot('vault-withdrew-partial');

      // 11) the second rung: copper - 40000, upgrades 1 -> 2.
      sim.vaultBuyUpgrade(pid);
      rec.snapshot('vault-bought-rung');

      // 12) the batched deposit-all sweep (Phase 03): ONE command sweeps every
      //     eligible carried material into stock (the 6 copper_ore withdrawn in
      //     step 10 AND the 5 wolf_fang the bank arm returned to the bags:
      //     wolf_fang is a recipe reagent, so the honest material set admits
      //     it), while the dagger added HERE (not in vault-setup, so the
      //     earlier frames do not churn) pins the skips-non-materials arm by
      //     surviving in the bags.
      sim.addItem('rusty_dagger', 1, pid);
      sim.vaultDepositAll(pid);
      rec.snapshot('vault-deposit-all');
      rec.tick(2);
    },
  };
}

// XP / prestige (G1b): the residual XP-shaping surface C1 left on Sim. Parks a
// warrior inside an inn footprint to accrue rested XP (updateRested + isResting),
// spends it on a kill-flagged award (the grantXp rested double-up), dings the
// level, jumps to the cap and overflows one prestige bar into lifetimeXp
// (accrueLifetimeXp, C1), then prestiges once (accept) and once below threshold
// (reject). Pins the moved rested/prestige mutations in samplePlayerMeta
// (restedXp / xp / lifetimeXp / prestigeRank) so the G1b move stays byte-identical.
function g1bXpPrestige(): Scenario {
  return {
    name: 'g1b_xp_prestige',
    coverage: [
      'rested-XP accrual inside an inn footprint (updateRested + isResting, G1b)',
      'rested double-up on a kill award (grantXp restedBonus consumption, C1)',
      'a level-up ding (grantXp level loop, C1)',
      'max-level overflow -> lifetimeXp / virtualLevelUp (accrueLifetimeXp, C1)',
      'cosmetic prestige accept + below-threshold reject (prestige, G1b)',
    ],
    build: () => new Sim({ seed: 42, playerClass: 'warrior', autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const meta = requireValue(sim.meta(sim.playerId), 'parity scenario player meta');
      const p = sim.player as AnyEntity;

      // 1. Rested accrual: park inside an inn footprint, out of combat, and tick.
      //    updateRested fires each regen-phase tick while isResting(p) is true,
      //    accruing a positive (sub-unit) pool off DT.
      const innB = requireValue(
        PROPS.buildings.find((b) => b.kind === 'inn'),
        'parity scenario building',
      );
      teleport(sim, p, innB.x, innB.z);
      rec.tick(60);
      rec.notes.restedAfterAccrual = meta.restedXp;
      rec.snapshot('rested-accrued');

      // 2. Seed a full pool (as rested_xp.test.ts does) so a kill-flagged award
      //    fires the grantXp rested double-up: 80 base + 80 bonus, pool 1000 -> 920.
      meta.restedXp = 1000;
      sim.grantXp(80, meta, { fromKill: true });
      rec.notes.restedAfterConsume = meta.restedXp;
      rec.snapshot('rested-consumed');

      // 3. A non-kill (quest-style) award that dings the level (rested untouched).
      sim.grantXp(xpForLevel(p.level) + 50, meta);
      rec.snapshot('ding');

      // 4. Jump to the cap and earn one prestige bar of post-cap XP -> the award
      //    overflows into lifetimeXp (the bar stays 0) and fires virtualLevelUp.
      sim.setPlayerLevel(MAX_LEVEL);
      sim.grantXp(PRESTIGE_XP_PER_RANK, meta);
      rec.snapshot('overflow');

      // 5. Prestige: the first call succeeds (one bar earned), the second is
      //    refused (no post-cap XP left for a second rank) and mutates nothing.
      rec.notes.prestigeAccepted = sim.prestige();
      rec.snapshot('prestige-accept');
      rec.notes.prestigeRejected = sim.prestige();
      rec.snapshot('prestige-reject');
    },
  };
}

// Player-to-player trade (G2): tradeRequest/tradeAccept open a shared session,
// tradeSetOffer validates the offer against the bags, tradeConfirm performs the
// atomic items+copper swap. A cancel path and an out-of-range drift auto-cancel
// (updateTradesAndInvites) round out the trade surface. No rng in the trade path;
// the single tick() advances the world for the drift sweep.
function playerTrade(): Scenario {
  return {
    name: 'player_trade',
    coverage: [
      'tradeRequest + tradeAccept open a shared session (both pids point at it)',
      'tradeSetOffer validates items against bags; tradeConfirm swaps items + copper atomically',
      'tradeCancel closes an open session with both sides notified',
      'updateTradesAndInvites drift cancel when the traders walk out of range',
    ],
    build: () => new Sim({ seed: 1021, playerClass: 'warrior', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const a = sim.addPlayer('warrior', 'Ayla');
      const b = sim.addPlayer('mage', 'Borin');
      teleport(sim, sim.entities.get(a) as AnyEntity, 0, -40);
      teleport(sim, sim.entities.get(b) as AnyEntity, 3, -40);
      sim.addItem('wolf_fang', 3, a);
      sim.addItem('baked_bread', 2, b);
      requireValue(sim.players.get(a), 'parity scenario player').copper = 100;
      requireValue(sim.players.get(b), 'parity scenario player').copper = 50;
      rec.notes.a = a;
      rec.notes.b = b;
      rec.snapshot('trade-setup');

      // 1) atomic swap: A gives 2 wolf_fang + 30 copper, B gives 1 baked_bread + 10 copper.
      sim.tradeRequest(b, a);
      sim.tradeAccept(b);
      sim.tradeSetOffer([{ itemId: 'wolf_fang', count: 2 }], 30, a);
      sim.tradeSetOffer([{ itemId: 'baked_bread', count: 1 }], 10, b);
      sim.tradeConfirm(a);
      sim.tradeConfirm(b);
      rec.snapshot('swapped');

      // 2) cancel path: open another session, A confirms, B cancels it (no swap).
      sim.tradeRequest(b, a);
      sim.tradeAccept(b);
      sim.tradeSetOffer([{ itemId: 'wolf_fang', count: 1 }], 0, a);
      sim.tradeConfirm(a);
      sim.tradeCancel(b);
      rec.snapshot('cancelled');

      // 3) drift auto-cancel: open a session, walk B out of range, then let the
      // end-of-tick updateTradesAndInvites sweep cancel it.
      sim.tradeRequest(b, a);
      sim.tradeAccept(b);
      rec.snapshot('drift-open');
      teleport(sim, sim.entities.get(b) as AnyEntity, 40, -40);
      rec.tick(1);
      rec.snapshot('drift-cancelled');
    },
  };
}

// Player social chat (G2): the chat() router on Sim dispatches to the extracted
// chat helpers in src/sim/social/chat.ts (whisper resolution, channel membership,
// broadcastEmote, the chatAllowed token bucket). Exercises say/yell range
// delivery, party + general + opt-in (world/lfg) channels, a /w + /r whisper
// round-trip, /me and predefined emotes, /inspect + /help readouts, an overhead
// playEmote, and the anti-spam throttle. Chat draws no shared rng.
function chatSocial(): Scenario {
  return {
    name: 'chat_social',
    coverage: [
      'say/yell range delivery + party/general/world/lfg channel routing',
      'whisper /w + /r round-trip via resolveWhisperTarget (exact-then-unambiguous-CI)',
      '/me + predefined /wave emotes via broadcastEmote + findPlayerByName; playEmote bubble',
      'handleChannelMembership /join opt-in channels; chatAllowed token-bucket throttle',
    ],
    build: () => new Sim({ seed: 1023, playerClass: 'warrior', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const a = sim.addPlayer('warrior', 'Aleph');
      const b = sim.addPlayer('mage', 'Bet');
      const c = sim.addPlayer('rogue', 'Gimel');
      teleport(sim, sim.entities.get(a) as AnyEntity, 0, -40);
      teleport(sim, sim.entities.get(b) as AnyEntity, 3, -40);
      teleport(sim, sim.entities.get(c) as AnyEntity, 6, -40);
      sim.partyInvite(b, a);
      sim.partyAccept(b);
      rec.notes.a = a;
      rec.notes.b = b;
      rec.notes.c = c;
      rec.snapshot('chat-setup');

      // a (<= 8-message burst): opt-in join, channel + say/yell + party sends, a
      // whisper to Bet (sets Bet.lastWhisperFrom), and a freeform /me emote.
      sim.chat('/join world', a);
      sim.chat('/world hello world', a);
      sim.chat('/s hi there', a);
      sim.chat('/y HELLO CAMP', a);
      sim.chat('/p ready check', a);
      sim.chat('/w Bet psst', a);
      sim.chat('/me waves to the crowd', a);
      rec.snapshot('a-chats');

      // b (<= 8-message burst): join world+lfg, an lfg send, general, the /r reply
      // (resolves to Aleph), a predefined /wave at Aleph, and an /inspect readout.
      sim.chat('/join world', b);
      sim.chat('/join lfg', b);
      sim.chat('/lfg need a healer', b);
      sim.chat('/general anyone there', b);
      sim.chat('/r got your whisper', b);
      sim.chat('/wave Aleph', b);
      sim.chat('/inspect Aleph', b);
      rec.snapshot('b-chats');

      sim.chat('/help', a);
      sim.playEmote('salute', a);
      rec.snapshot('readout-emote');

      // c: token-bucket throttle — the first 8 messages pass, later ones are throttled.
      for (let i = 0; i < 10; i++) sim.chat(`/s spam ${i}`, c);
      rec.snapshot('throttled');
    },
  };
}

// Card Duel minigame: queue two players at the Card Master, let the tick
// matchmake them, then play out one full round of cards. Exercises the rng
// draws createCardHand (two, on match start) and drawOne (two, per round)
// so they land in the golden trace instead of never being captured (no prior
// scenario ever queued two players for this system).
function cardDuel(): Scenario {
  return {
    name: 'card_duel',
    coverage: [
      'Card Duel minigame: queue + matchmake at the Card Master',
      'createCardHand rng draw (match start, both sides)',
      'drawOne rng draw (round resolution, both sides)',
    ],
    sampleEvery: 5,
    build: () => new Sim({ seed: 1010, playerClass: 'warrior', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const a = sim.addPlayer('warrior', 'Aleph');
      const b = sim.addPlayer('mage', 'Bet');
      teleport(sim, requireEntity(sim, a, 'parity scenario entity'), 13, 2);
      teleport(sim, requireEntity(sim, b, 'parity scenario entity'), 13, 2);
      sim.joinCardDuelQueue(a);
      sim.joinCardDuelQueue(b);
      rec.tick(1); // updateCardDuelQueue() matchmakes the pair (createCardHand x2)
      const match = sim.cardDuelMatchFor(a);
      if (match) {
        sim.playCardInDuel(match.handA.hand[0], a);
        sim.playCardInDuel(match.handB.hand[0], b); // resolves the round (drawOne x2)
      }
      rec.tick(20 * 2);
    },
  };
}

// Professions 2.0 craft path (the masterwork model). The parity net had ZERO
// craft coverage (grep craft: no hits before this), so the whole craft
// rng/draw-order/event contract was invisible to the goldens. This scenario pins
// it permanently in one deterministic sequence with a snapshot after each craft:
//  1. a DENIAL (no materials) draws no rng and stamps an ok:false lastCraftResult;
//  2. a plain deterministic craft (recipe_minor_healing_potion) draws EXACTLY ONE
//     rng at the retired-quality-roll position -- the masterwork proc roll -- and,
//     because a consumable (potion) def can never masterwork, grants the def
//     quality (common) with no masterwork effect;
//  3. a masterwork PROC craft (recipe_eastbrook_ritual_vestments) fires the proc:
//     it mints a signed instance carrying rolled.masterwork + the baked tier-delta
//     stats, emits the personal `masterwork` SimEvent, and stashes
//     PlayerMeta.lastMasterwork -- the whole point of the scenario;
//  4. one more plain craft so the golden shows the draw stream continuing normally
//     (one draw per successful craft) after the proc.
// All setup runs in drive() so the rng observer catches every draw. The craft path
// draws ctx.rng, which is the shared this.rng the recorder observes, so the single
// proc draw per successful craft lands in the draw-order digest and the denial adds
// none. Total observed draws: 3 (one per successful craft; the denial draws zero).
//
// Seed HUNTED (bounded scan from seed 1 upward over this exact drive sequence, not
// committed) so the vestments proc draw lands under the capped 15 percent
// masterwork chance and the proc fires inside the recorded run; only the found
// literal is pinned here. Re-hunted after the new-realm quest pass shifted the
// construction-time draw stream (quest camps + escort NPC spawns across the new
// realms), again after the Eastbrook camp respacing thinned the zone-1 camp
// counts, again (10 -> 5) after the zones 1 to 3 quest-dedupe content (egg
// clutch camps, the new elites) moved the shared stream once more, again
// (5 -> 2) after the Galecrest unspawnable-quest camp fix, and back to 5
// when those late quest camps moved onto their private scatter stream.
//
// The GOLDEN was separately re-recorded (with the seed literal unchanged at
// the time) when Reliquary Phase 10 made masterwork procs write masterwork:*
// visited entries beside the marks (applyCraftSuccessHooks in
// src/sim/professions/crafting.ts): only the state hashes of the proc frame
// and the frames after it moved (their inlined samples gain the two visited
// ids), while every event hash and the whole rng draw digest stayed
// byte-identical, exactly what a markVisited-only change predicts. The visit
// write landed one commit before the re-record, so a bisect straddling that
// pair sees a false parity red on the intermediate commit.
function professionsCraft(seed = 5): Scenario {
  return {
    name: 'professions_craft',
    coverage: [
      'class:warrior (crafter)',
      'craft denial (insufficient_materials): draws zero rng, lastCraftResult ok:false',
      'plain craft (recipe_minor_healing_potion): one masterwork-proc draw, no masterwork effect (consumable def), lastCraftResult quality common',
      'masterwork proc craft (recipe_eastbrook_ritual_vestments, tailoring major @ skill 200): the single proc draw fires',
      'masterwork effect: signed instance rolled.masterwork + baked tier-delta stats, masterwork SimEvent, PlayerMeta.lastMasterwork',
      'lastCraftResult mirror fields (quality + masterwork?) on a proc',
      'post-proc plain craft: the draw stream continues (one draw per successful craft)',
      'daily gate (recipe_quickening_catalyst, oncePerDay): the success stamps craftDaily and draws once',
      'daily_limit denial: returns before any draw (zero draws), stamp unchanged',
    ],
    build: () => new Sim({ seed, playerClass: 'warrior', autoEquip: false }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const pid = sim.playerId as number;
      const meta = sim.players.get(pid) as PlayerMeta;
      rec.notes.pid = pid;

      // Step 1: DENIAL. No materials held -> insufficient_materials; the denial
      // path returns before the proc draw, so it draws zero rng.
      runCraft(sim, 'recipe_minor_healing_potion', false, pid);
      rec.snapshot('craft-denied');

      // Step 2: plain deterministic craft. The single proc draw happens on the
      // success path, but a consumable (potion) def can never masterwork, so the
      // effect is gated off; the output is the def quality (common).
      // Economy rework: the potion now also consumes
      // silverleaf_herb x2 (addItem draws no rng, so the draw stream and its
      // digest are unchanged; the golden state moves only via the new grants).
      sim.addItem('linen_scrap', 1, pid);
      sim.addItem('spider_leg', 1, pid);
      sim.addItem('silverleaf_herb', 2, pid);
      runCraft(sim, 'recipe_minor_healing_potion', false, pid);
      rec.snapshot('craft-plain');

      // Step 3: masterwork PROC. Tailoring as the active archetype (a MAJOR craft,
      // unlimited empowerment ceiling) at skill 200 (tier 8, far above the recipe's
      // tier 0) plus the self-signed consumed reagent push the proc chance to the
      // capped 0.15; the equippable uncommon int/spi vestments pass the effect gate
      // (uncommon bumps to rare, under the major ceiling), so the hunted seed's
      // single proc draw fires the effect.
      sim.acceptArchetypeQuest('tailoring');
      meta.craftSkills.tailoring = 200;
      // The one self-signed linen scrap satisfies the whole linen requirement (the
      // #1145 minus-one reduction composes with the #1134 specialization discount:
      // 3 -> 2 -> floor(2 * 0.8) = 1) and feeds the signed-reagent proc-chance
      // input (any-signed since the 2026-07-17 ruling; a self-signed copy still
      // qualifies), mirroring the crafting suite's proc test.
      sim.addItemInstance('linen_scrap', { signer: meta.name }, pid);
      sim.addItem('spider_leg', 1, pid);
      // Economy rework: the vestments recipe gained cloth and
      // thread volume (grants draw no rng; only golden state rows move).
      sim.addItem('homespun_cloth', 3, pid);
      sim.addItem('spool_of_thread', 5, pid);
      runCraft(sim, 'recipe_eastbrook_ritual_vestments', false, pid);
      rec.snapshot('craft-masterwork');

      // Step 4: one more plain craft so the golden shows the draw stream continuing
      // normally (one draw) after the proc.
      sim.addItem('linen_scrap', 1, pid);
      sim.addItem('spider_leg', 1, pid);
      sim.addItem('silverleaf_herb', 2, pid);
      runCraft(sim, 'recipe_minor_healing_potion', false, pid);
      rec.snapshot('craft-plain-2');

      // Step 4b: the phase 07 daily gate rides the draw digest (the QA
      // audit's coverage gap: every golden sampled craftDaily at its inert
      // default, so the gate's refusal path never touched the draw-order
      // detector). With the realm calendar live and the crafter standing at
      // an apothecary, the oncePerDay catalyst succeeds once (one
      // masterwork-proc draw, like every success; the junk-kind def gates
      // the effect off) and stamps craftDaily with real content; the
      // re-attempt refuses daily_limit BEFORE any draw, so the stream gains
      // exactly one draw across both calls and a draw slipped into the
      // refusal path reds the digest here.
      sim.resetDay = '2099-06-25';
      meta.craftSkills.alchemy = 75;
      meta.knownRecipes.add('recipe_quickening_catalyst');
      {
        const apothecary = requireValue(
          stationsOfType(STATIONS, 'apothecary')[0],
          'apothecary station',
        );
        teleport(sim, requireEntity(sim, pid, 'crafter'), apothecary.pos.x, apothecary.pos.z);
      }
      sim.addItem('sunpetal_herb', 1, pid);
      sim.addItem('goldleaf_herb', 2, pid);
      sim.addItem('venom_gland', 2, pid);
      sim.addItem('glass_vial', 1, pid);
      runCraft(sim, 'recipe_quickening_catalyst', false, pid);
      rec.snapshot('craft-daily-stamped');
      runCraft(sim, 'recipe_quickening_catalyst', false, pid);
      rec.snapshot('craft-daily-denied');

      // Step 5: the ARMED craft-cast frame (Craft Cast System). Start a real
      // batch through Sim.craftItem (the three-arg count form the offline HUD
      // uses) and snapshot WITHOUT ticking: the sampler pins the live session
      // shape itself (castingAbility, castTotal/castRemaining, the 1-based
      // craftCastRecipeId capture, and the batch counters at 2 of 2) instead
      // of only the at-rest zeros. Deliberately no ticks: this scenario's
      // coverage pin is draw-PRECISE (each craft draws exactly once, the
      // denials zero), and a cast start draws nothing, so the stream stays at
      // four draws (step 4b's catalyst included) and the armed cast simply
      // never completes in-scenario.
      sim.addItem('linen_scrap', 2, pid);
      sim.addItem('spider_leg', 2, pid);
      sim.addItem('silverleaf_herb', 4, pid);
      sim.craftItem('recipe_minor_healing_potion', false, 2);
      rec.snapshot('craft-cast-armed');
    },
  };
}

// Gathering (Professions 2.0, re-shaped for the gather
// cast): the zone-material harvest path. harvestNode now STARTS a cast
// (draw-free) and the draws, grant, and events land at completion on the
// tick path, so every harvest ticks the cast out with the exact duration
// from the shipped constants. Pins the completion-time two-draw contract
// (draw #1 rollMaterialRarity, draw #2 rollGatherRareEvent) in the
// draw-order digest, the zero-draw cooldown denial, the proficiency-0
// fungible grant, the max-proficiency signed yield, and a hunted rare-event
// hit (gatherRareEvent zone broadcast + x5 signed yield + gatherResult
// qty/rareEvent payload) inside a fixed 100-harvest window. The cast loop
// ticks ~5000 times, so frames ride the labelled snapshots plus a coarse
// cadence (the heavy-scenario budget precedent).
//
// Seed HUNTED (bounded scan from seed 1 upward over this exact drive
// sequence, not committed) so the herb window's rare-event draw hits inside
// the recorded run with all 102 casts resolving: no bags-full denial and no
// cast-cancelling interference; only the found literal is pinned here.
// The fishing SESSION path end to end through the real entry points: cast
// start (bite-delay rng draw), the tick-path bite arming the reel window,
// and the reel re-press whose completeFishing spends the one table draw.
// Exists because the reel arm was hoisted above the in-combat and swim
// denials in phase 10 (a guard reorder that changes WHICH state reaches the
// table draw), and no other scenario calls startFishing at all: the two
// casting-lifecycle scenarios assign castingAbility directly and pin only
// the cancel arm.
function professionsFishingSession(seed = 1): Scenario {
  return {
    name: 'professions_fishing_session',
    coverage: [
      'class:warrior (angler)',
      'startFishing cast start: water probe + bite-delay rng draw',
      'tick-path bite: updateCasting arms the reel window (fishingBite)',
      'reel re-press: the hoisted reel arm accepts inside the window',
      'completeFishing: one table draw, outcome event (catch or empty hook)',
      'post-completion re-press: a fresh cast begins (no stale session state)',
    ],
    sampleEvery: 100,
    build: () => new Sim({ seed, playerClass: 'warrior', autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const pid = sim.playerId as number;
      const meta = sim.players.get(pid) as PlayerMeta;
      const p = sim.player as AnyEntity;

      // No mob interference: a landed hit cancels the session mid-drive
      // (the professionsGather despawn idiom).
      for (const e of (sim.entities as Map<number, AnyEntity>).values()) {
        if (e.kind !== 'mob') continue;
        e.dead = true;
        e.hp = 0;
        e.aiState = 'dead';
        e.respawnTimer = 9999;
        e.corpseTimer = 9999;
        e.inCombat = false;
      }

      sim.addItem('simple_fishing_pole', 1, pid);
      const pz = LAKE.z - LAKE.radius - 2;
      teleport(sim, p, LAKE.x, pz);
      p.facing = Math.atan2(0, LAKE.z - pz); // due north, into the vale lake

      // Cast: the bite delay is the session's first rng draw.
      startFishing(sim.ctx, p, meta);
      rec.snapshot('cast-start');
      // Ride the tick path to the bite (bounded by the max bite delay).
      for (let i = 0; i < 400 && !p.fishReelDeadlineTick; i++) rec.tick(1);
      rec.snapshot('bite-armed');
      // The reel re-press inside the live window: completeFishing spends
      // the one catch-table draw and ends the session.
      startFishing(sim.ctx, p, meta);
      rec.snapshot('reel-landed');
      // A fresh cast right after: no stale hidden field blocks a new session.
      startFishing(sim.ctx, p, meta);
      rec.tick(8);
    },
  };
}

function professionsGather(seed = 1): Scenario {
  // Worst-case gather cast: tier-1 node, tier-1 tool, band 0 (#2343: every
  // harvest needs the matching tool; a tier-1 tool at a tier-1 node keeps
  // the full base duration). Shorter casts (band reductions as proficiency
  // accrues) still complete inside this fixed window; surplus ticks are
  // plain world ticks.
  const castTicks = Math.ceil(gatherCastDurationSec(1, 1, 0) / DT) + 1;
  return {
    name: 'professions_gather',
    coverage: [
      'class:warrior (gatherer)',
      'tier-1 tools in bags satisfy the #2343 always-require-tool gate',
      'gather cast start: harvestNode begins the cast draw-free',
      'granted harvest at cast completion: exactly two rng draws (rarity roll then rare-event roll)',
      'cooldown denial: zero rng draws, no cast',
      'proficiency-0 grant: common rarity, fungible zone material (copper_ore)',
      'max-proficiency wood harvest: rarity ladder off the proficiency ceiling',
      'rare gather event: hunted hit in the herb window, gatherRareEvent fanout + x5 signed yield',
      'gatherResult qty/rareEvent payload fields',
    ],
    sampleEvery: 500,
    build: () => new Sim({ seed, playerClass: 'warrior', autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const pid = sim.playerId as number;
      const meta = sim.players.get(pid) as PlayerMeta;
      const p = sim.player as AnyEntity;

      // No mob interference: mob damage cancels a gather cast mid-drive, so
      // the drive silences the world's mobs up front (deterministic,
      // recorded state, the test-suite despawnMobs idiom).
      for (const e of (sim.entities as Map<number, AnyEntity>).values()) {
        if (e.kind !== 'mob') continue;
        e.dead = true;
        e.hp = 0;
        e.aiState = 'dead';
        e.respawnTimer = 9999;
        e.corpseTimer = 9999;
        e.inCombat = false;
      }

      // The three tier-1 tools (#2343: every node harvest needs its
      // profession's tool in bags). addItem draws no rng, so the grant is
      // digest-invisible beyond the sampled inventory contents.
      sim.addItem('copper_mining_pick', 1, pid);
      sim.addItem('handaxe', 1, pid);
      sim.addItem('gathering_sickle', 1, pid);

      // Step 1: proficiency-0 ore harvest (common, fungible grant, resolved
      // at cast completion on the tick path) plus a post-completion second
      // attempt denied by the player's own cooldown, which must add ZERO
      // draws to the digest.
      standOnNode(sim, p, 'ore_eastbrook_1'); // position derived, not a literal (see standOnNode)
      sim.harvestNode('ore_eastbrook_1', undefined, pid);
      rec.tick(castTicks); // the cast completes inside this window
      sim.harvestNode('ore_eastbrook_1', undefined, pid); // denied: own timer, no draw
      rec.snapshot('harvest-ore-common-and-denial');
      rec.tick(2);

      // Step 2: max-proficiency wood harvest: the rarity roll runs at the
      // proficiency ceiling (zero common weight), so the rolled tier plus the
      // signed-or-fungible grant shape land in the state sample.
      meta.gatheringProficiency.logging = 100;
      teleport(sim, p, -62, 8); // wood_eastbrook_1
      sim.harvestNode('wood_eastbrook_1', undefined, pid);
      rec.tick(castTicks);
      rec.snapshot('harvest-wood-max-proficiency');
      rec.tick(2);

      // Step 3: the rare-event window. Repeated herb casts with the
      // per-player cooldown cleared advance the shared stream exactly two
      // draws per completed harvest. Two per-iteration resets keep the
      // 100-cast window from ever hitting the bags-full deny at a cast
      // start (which would skip a harvest and shift the stream): the
      // proficiency reset pins the window at band 0 (the pre-gather-cast window ran
      // at an undrained proficiency 0 anyway), and the retention filter
      // sheds the accumulating common stacks while keeping the newest eight
      // slots carrying a materialSources bucket signed by this player, so a
      // hunted hit's forced-signed x5 yield (all moonlit-bloom sheenleaf)
      // survives into the final inventory sample even when the window hits
      // more than once. The hunted seed's FIRST
      // rare event lands inside this window (gatherRareEvent + x5 yield).
      // Stands ON herb_eastbrook_1, since harvestNode gates on INTERACT_RANGE.
      // This literal tracked the patch when it sat on the Mirror Lake floor;
      // the patch moved onto the dry bank and the golden was re-minted for the
      // new stand point. The re-mint is confined to position: the draw digest,
      // the 204-draw count, the tick count and every event digest are
      // byte-identical, and what moved is this position, the state digests that
      // hash it, and the mirror_lake POI visit the old spot only earned by
      // being underwater. The two-draw-per-harvest contract is untouched.
      teleport(sim, p, -59, 91); // herb_eastbrook_1
      for (let i = 0; i < 100; i++) {
        meta.gatheringProficiency.herbalism = 0;
        // The retention filter keeps the three tools (ahead of the gate,
        // #2343) plus the newest eight slots carrying a materialSources
        // bucket signed by this player, shedding the accumulating common
        // stacks exactly as before. Signed premium units now ride the
        // granted stack's materialSources bucket (material_gatherer.ts
        // gatheredMaterialSources) rather than a distinct instance.signer
        // payload, so the slot is kept by its bucket's signer matching this
        // gatherer's own name, never by the bucket's gatherer field (every
        // unit, signed or not, carries a gatherer once identity is known).
        const TOOL_IDS = ['copper_mining_pick', 'handaxe', 'gathering_sickle'];
        meta.inventory = [
          ...meta.inventory.filter((s) => TOOL_IDS.includes(s.itemId)),
          ...meta.inventory
            .filter((s) => s.materialSources?.some((bucket) => bucket.source.signer === meta.name))
            .slice(-8),
        ];
        delete meta.nodeHarvestReadyAt.herb_eastbrook_1;
        sim.harvestNode('herb_eastbrook_1', undefined, pid);
        rec.tick(castTicks);
      }
      rec.snapshot('rare-event-window');
      rec.tick(2);
    },
  };
}

// Shaman v0.29: one seed-pinned run carries all three spec engines through the
// shared recorder so their aura state, events, stored healing values, and RNG
// draw order are covered by the same deterministic golden as every other sim.
function shamanEngines(): Scenario {
  return {
    name: 'shaman_engines',
    coverage: [
      'class:shaman (Thundercall, Warspirit, Spiritmend)',
      'Thundercall Arc Bolt build and Earthen Jolt vent',
      'Warspirit dual-wield cadence and Stormcast state',
      'Stonebound posture riders (armor, Vigor stamina, guard) and the Earthen Jolt compel',
      'Spiritmend Tidecall deposit and Cascading Mend consumption',
      'Shaman spec state in deterministic headless snapshots',
    ],
    build: () => new Sim({ seed: 2929, playerClass: 'shaman', noPlayer: true, autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim as AnySim;
      const elementalId = sim.addPlayer('shaman', 'Stormbank');
      const warspiritId = sim.addPlayer('shaman', 'Cadence');
      const spiritmendId = sim.addPlayer('shaman', 'Current');
      const allyId = sim.addPlayer('warrior', 'Anchor');
      for (const pid of [elementalId, warspiritId, spiritmendId, allyId]) {
        sim.setPlayerLevel(20, pid);
      }
      sim.setSpec('elemental', elementalId);
      sim.setSpec('enhancement', warspiritId);
      sim.setSpec('restoration', spiritmendId);
      const elemental = sim.entities.get(elementalId) as AnyEntity;
      const warspirit = sim.entities.get(warspiritId) as AnyEntity;
      const spiritmend = sim.entities.get(spiritmendId) as AnyEntity;
      const ally = sim.entities.get(allyId) as AnyEntity;
      const dummy = spawnMob(
        sim,
        'training_dummy',
        20,
        elemental.pos.x,
        elemental.pos.y,
        elemental.pos.z + 8,
      );
      beef(dummy, 1_000_000);
      rec.track(dummy.id);

      for (const shaman of [elemental, warspirit]) {
        teleport(sim, shaman, dummy.pos.x, dummy.pos.z - 3);
        face(shaman, dummy);
        sim.targetEntity(dummy.id, shaman.id);
      }
      elemental.resource = elemental.maxResource;
      sim.castAbility('lightning_bolt', elemental.id);
      rec.tick(80);
      elemental.resource = elemental.maxResource;
      elemental.gcdRemaining = 0;
      sim.castAbility('earth_shock', elemental.id);
      rec.tick(20);
      rec.snapshot('thundercall-vent');

      sim.addItem('training_mace', 1, warspirit.id);
      sim.equipItem('training_mace', warspirit.id);
      warspirit.resource = warspirit.maxResource;
      sim.castAbility('galeheart_weapon', warspirit.id);
      rec.tick(2);
      warspirit.autoAttack = true;
      warspirit.swingTimer = 0;
      warspirit.offhandSwingTimer = 0;
      rec.tick(80);
      rec.snapshot('warspirit-cadence');

      // Stonebound posture: the tank arm of Warspirit. Applies the armor,
      // Vigor stamina, and guard riders, then vents an Earthen Jolt whose
      // Stonebound arm compels the target, so the posture sits under the
      // draw-order detector (v0.38 tank retune).
      warspirit.resource = warspirit.maxResource;
      warspirit.gcdRemaining = 0;
      sim.castAbility('rockbiter_weapon', warspirit.id);
      rec.tick(2);
      warspirit.resource = warspirit.maxResource;
      warspirit.gcdRemaining = 0;
      sim.castAbility('earth_shock', warspirit.id);
      rec.tick(40);
      rec.snapshot('stonebound-posture');

      teleport(sim, spiritmend, ally.pos.x, ally.pos.z - 2);
      ally.hp = Math.round(ally.maxHp * 0.35);
      spiritmend.resource = spiritmend.maxResource;
      sim.targetEntity(ally.id, spiritmend.id);
      sim.castAbility('tidecall', spiritmend.id);
      rec.tick(2);
      spiritmend.resource = spiritmend.maxResource;
      spiritmend.gcdRemaining = 0;
      sim.castAbility('chain_heal', spiritmend.id);
      rec.tick(80);
      rec.snapshot('spiritmend-consume');
    },
  };
}

// Druid v0.29: action replacement and visible bank state for all three spec
// engines, driven through normal casts and melee hit resolution.
function druidEngines(): Scenario {
  return {
    name: 'druid_engines',
    coverage: [
      'class:druid (Moongrove, Wildfang, Groveheart)',
      'Moontide and Sunwake action replacements with Moonlash and Sunlance phase flips',
      'Old Blood landed-strike bank across Wolf and Bruin with both payoffs',
      'Verdance completed-HoT bank and Overbloom harvest',
    ],
    build: () => new Sim({ seed: 2930, playerClass: 'druid', noPlayer: true, autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim as AnySim;
      const moonId = sim.addPlayer('druid', 'Moonbank');
      const fangId = sim.addPlayer('druid', 'Bloodbank');
      const groveId = sim.addPlayer('druid', 'Gardenbank');
      for (const pid of [moonId, fangId, groveId]) sim.setPlayerLevel(20, pid);
      sim.setSpec('balance', moonId);
      sim.setSpec('feral', fangId);
      sim.setSpec('restoration', groveId);
      const moon = sim.entities.get(moonId) as AnyEntity;
      const fang = sim.entities.get(fangId) as AnyEntity;
      const grove = sim.entities.get(groveId) as AnyEntity;
      const dummy = spawnMob(sim, 'training_dummy', 1, moon.pos.x, moon.pos.y, moon.pos.z + 3);
      beef(dummy, 1_000_000);
      rec.track(dummy.id);

      sim.targetEntity(dummy.id, moonId);
      face(moon, dummy);
      moon.resource = moon.maxResource;
      sim.castAbility('moonkin_form', moonId);
      rec.tick(35);
      for (let cast = 0; cast < 3; cast++) {
        moon.resource = moon.maxResource;
        moon.gcdRemaining = 0;
        sim.castAbility('wrath', moonId);
        rec.tick(50);
      }
      rec.notes.moonlashArmed = sim.resolvedAbility('moonseed', moonId)?.def.id === 'moonlash';
      rec.notes.sunlanceArmedToo = sim.resolvedAbility('starfire', moonId)?.def.id === 'sunlance';
      // Choose the moon: the Moonseed button fires Moonsurge and spends the bank.
      moon.resource = moon.maxResource;
      moon.gcdRemaining = 0;
      sim.castAbility('moonseed', moonId);
      rec.tick(20);
      for (let cast = 0; cast < 3; cast++) {
        moon.resource = moon.maxResource;
        moon.gcdRemaining = 0;
        sim.castAbility('wrath', moonId);
        rec.tick(50);
      }
      // Choose the sun: the Skyfall button fires Sunwake this time.
      rec.notes.sunlanceArmed = sim.resolvedAbility('starfire', moonId)?.def.id === 'sunlance';
      moon.resource = moon.maxResource;
      moon.gcdRemaining = 0;
      sim.castAbility('starfire', moonId);
      rec.tick(20);
      rec.snapshot('moongrove-choice');

      teleport(sim, fang, dummy.pos.x, dummy.pos.z - 2);
      sim.targetEntity(dummy.id, fangId);
      face(fang, dummy);
      fang.resource = fang.maxResource;
      sim.castAbility('cat_form', fangId);
      rec.tick(35);
      for (let cast = 0; cast < 8; cast++) {
        fang.resource = fang.maxResource;
        fang.gcdRemaining = 0;
        sim.castAbility('claw', fangId);
        rec.tick(35);
      }
      rec.notes.redharvestArmed =
        sim.resolvedAbility('ferocious_bite', fangId)?.def.id === 'redharvest';
      fang.resource = fang.maxResource;
      fang.gcdRemaining = 0;
      sim.castAbility('ferocious_bite', fangId);
      rec.tick(5);
      for (let cast = 0; cast < 8; cast++) {
        fang.resource = fang.maxResource;
        fang.gcdRemaining = 0;
        sim.castAbility('claw', fangId);
        rec.tick(35);
      }
      fang.gcdRemaining = 0;
      sim.castAbility('bear_form', fangId);
      rec.tick(35);
      rec.notes.marrowbreakArmed = sim.resolvedAbility('maul', fangId)?.def.id === 'marrowbreak';
      fang.hp = Math.round(fang.maxHp * 0.75);
      fang.resource = fang.maxResource;
      fang.gcdRemaining = 0;
      sim.castAbility('maul', fangId);
      rec.tick(5);
      rec.snapshot('wildfang-spend');

      grove.hp = Math.round(grove.maxHp * 0.25);
      moon.hp = Math.round(moon.maxHp * 0.5);
      fang.hp = Math.round(fang.maxHp * 0.5);
      const plantTargets = [groveId, groveId, moonId, moonId, fangId];
      const plantAbilities = [
        'rejuvenation',
        'regrowth',
        'rejuvenation',
        'regrowth',
        'rejuvenation',
      ];
      for (let cast = 0; cast < plantTargets.length; cast++) {
        sim.targetEntity(plantTargets[cast], groveId);
        grove.resource = grove.maxResource;
        grove.gcdRemaining = 0;
        sim.castAbility(plantAbilities[cast], groveId);
        rec.tick(plantAbilities[cast] === 'rejuvenation' ? 35 : 50);
      }
      rec.notes.overbloomArmed = sim.resolvedAbility('swiftmend', groveId)?.def.id === 'overbloom';
      sim.targetEntity(groveId, groveId);
      grove.resource = grove.maxResource;
      grove.gcdRemaining = 0;
      sim.castAbility('swiftmend', groveId);
      rec.tick(5);
      rec.snapshot('groveheart-harvest');
    },
  };
}

// Priest Codex baseline loops: all three specializations execute through the
// shared Sim host, including source-owned links, attached Vigil, Effigy echoes,
// the Gloomtithe bank, autonomous Tithefiend strikes, and respec cleanup.
function priestCodex(seed = 2929): Scenario {
  return {
    name: 'priest_codex',
    coverage: [
      'class:priest Doctrine linked damage conversion',
      'class:priest Benison committed and immediate group healing plus Seraphic Vigil',
      'class:priest Vespers Effigy, deterministic echo, Gloomtithe, and Tithefiend',
      'Priest respec cleanup removes links, bank, and guardian',
    ],
    build: () => new Sim({ seed, playerClass: 'priest', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim as AnySim;
      const doctrineId = sim.addPlayer('priest', 'Doctrine');
      const doctrineAllyId = sim.addPlayer('warrior', 'Doctrine Ally');
      const benisonId = sim.addPlayer('priest', 'Benison');
      const benisonAllyId = sim.addPlayer('warrior', 'Benison Ally');
      const vespersId = sim.addPlayer('priest', 'Vespers');
      for (const pid of [doctrineId, doctrineAllyId, benisonId, benisonAllyId, vespersId]) {
        sim.setPlayerLevel(20, pid);
      }
      sim.setSpec('discipline', doctrineId);
      sim.setSpec('holy', benisonId);
      sim.setSpec('shadow', vespersId);

      const doctrine = sim.entities.get(doctrineId) as AnyEntity;
      const doctrineAlly = sim.entities.get(doctrineAllyId) as AnyEntity;
      const benison = sim.entities.get(benisonId) as AnyEntity;
      const benisonAlly = sim.entities.get(benisonAllyId) as AnyEntity;
      const vespers = sim.entities.get(vespersId) as AnyEntity;
      const origin = doctrine.pos;
      for (const [index, entity] of [
        doctrine,
        doctrineAlly,
        benison,
        benisonAlly,
        vespers,
      ].entries()) {
        teleport(sim, entity, origin.x + index, origin.z);
        beef(entity);
        // The coverage contract needs every scripted cast to LAND (a resisted
        // Mindfracture binds no Effigy and silences the whole Vespers loop).
        // Full hit keeps the resist roll drawn (draw order unchanged) while
        // pinning its outcome, so upstream content adds cannot flake this
        // scenario off its contract again.
        entity.hitBonus = 1;
      }
      sim.partyInvite(doctrineAllyId, doctrineId);
      sim.partyAccept(doctrineAllyId);
      sim.partyInvite(benisonAllyId, benisonId);
      sim.partyAccept(benisonAllyId);

      const primary = spawnMob(sim, 'training_dummy', 20, origin.x, origin.y, origin.z + 8);
      const secondary = spawnMob(sim, 'training_dummy', 20, origin.x + 3, origin.y, origin.z + 9);
      const tertiary = spawnMob(sim, 'training_dummy', 20, origin.x - 4, origin.y, origin.z + 9);
      const foreignOnly = spawnMob(
        sim,
        'training_dummy',
        20,
        origin.x + 1,
        origin.y,
        origin.z + 10,
      );
      for (const mob of [primary, secondary, tertiary, foreignOnly]) {
        mob.hostile = true;
        mob.aiState = 'idle';
        beef(mob);
        rec.track(mob.id);
      }

      const cast = (pid: number, targetId: number, abilityId: string, ticks: number): void => {
        const caster = sim.entities.get(pid) as AnyEntity;
        caster.gcdRemaining = 0;
        caster.resource = caster.maxResource;
        caster.cooldowns.delete(abilityId);
        sim.targetEntity(targetId, pid);
        sim.castAbility(abilityId, pid);
        rec.tick(ticks);
      };

      doctrineAlly.hp = Math.floor(doctrineAlly.maxHp * 0.5);
      cast(doctrineId, doctrineAllyId, 'power_word_shield', 2);
      cast(doctrineId, primary.id, 'smite', 50);

      benisonAlly.hp = Math.floor(benisonAlly.maxHp * 0.5);
      cast(benisonId, benisonAllyId, 'seraphic_vigil', 2);
      sim.dealDamage(
        primary,
        benisonAlly,
        Math.ceil(benisonAlly.maxHp * 0.2),
        false,
        'shadow',
        'Parity Hit',
        'hit',
      );
      rec.snapshot('vigil-triggered');
      benisonAlly.hp = Math.floor(benisonAlly.maxHp * 0.5);
      cast(benisonId, benisonAllyId, 'prayer_of_healing', 65);
      benisonAlly.hp = Math.floor(benisonAlly.maxHp * 0.5);
      cast(benisonId, benisonAllyId, 'holy_nova', 2);

      cast(vespersId, primary.id, 'shadow_word_pain', 30);
      cast(vespersId, secondary.id, 'shadow_word_pain', 30);
      cast(vespersId, tertiary.id, 'shadow_word_pain', 30);
      cast(doctrineId, foreignOnly.id, 'shadow_word_pain', 30);
      rec.notes.bankBeforeMindfracture =
        vespers.auras.find((aura: Aura) => aura.kind === 'gloomtithe')?.stacks ?? 0;
      const mindfractureEventStart = rec.allEvents.length;
      cast(vespersId, primary.id, 'mind_blast', 60);
      rec.notes.bankAfterMindfracture =
        vespers.auras.find((aura: Aura) => aura.kind === 'gloomtithe')?.stacks ?? 0;
      const mindfractureEchoTargets: number[] = [];
      for (const event of rec.allEvents.slice(mindfractureEventStart)) {
        if (event.type === 'damage' && event.ability === 'Effigy Echo') {
          mindfractureEchoTargets.push(event.targetId);
        }
      }
      rec.notes.mindfractureEchoTargets = mindfractureEchoTargets;
      rec.notes.expectedEchoTargets = [secondary.id, tertiary.id];
      rec.notes.foreignOwnerIsolated = !mindfractureEchoTargets.includes(foreignOnly.id);
      rec.snapshot('effigy-banked');
      cast(vespersId, primary.id, 'summon_tithefiend', 2);
      rec.notes.manaAfterSummon = vespers.resource;
      const guardian = [...sim.entities.values()].find(
        (entity) => entity.ownerId === vespersId && entity.guardianState?.key === 'tithefiend',
      );
      if (guardian) rec.track(guardian.id);
      rec.tick(90);
      rec.notes.manaAfterGuardian = vespers.resource;

      rec.notes.doctrineId = doctrineId;
      rec.notes.doctrineAllyId = doctrineAllyId;
      rec.notes.benisonId = benisonId;
      rec.notes.benisonAllyId = benisonAllyId;
      rec.notes.vespersId = vespersId;
      rec.notes.guardianId = guardian?.id ?? null;
      vespers.inCombat = false;
      vespers.combatTimer = 10;
      rec.notes.respecSucceeded = sim.setSpec('discipline', vespersId);
      rec.snapshot('respec-cleanup');
      rec.notes.cleanupComplete = ![...sim.entities.values()].some(
        (entity) => entity.ownerId === vespersId && entity.guardianState?.key === 'tithefiend',
      );
    },
  };
}

// The fine-material branch (D8). professionsGather above deliberately runs
// tier-1 tools on tier-1 veins, so `yieldsFineGrade` is false on all 102 of its
// harvests and no golden walks the upgrade path at all: its unchanged digest
// proves the OLD behavior is unmoved, which is the important half, but says
// nothing about the new one. This scenario records the other side, so a future
// draw-position slip on the fine branch is caught by the gate rather than by a
// single hand-written observer count in a unit test.
//
// Mirefen is the useful ground because it ships BOTH tiers of vein for one
// material, so a single tool sits above the material at one vein and not at the
// other with no content edit.
function professionsGatherFine(seed = 1): Scenario {
  // Tier-3 pick on a tier-2 vein: two tiers above the node, so the cast is
  // shorter than the base. Use the worst case anyway; surplus ticks are plain
  // world ticks.
  const castTicks = Math.ceil(gatherCastDurationSec(1, 1, 0) / DT) + 1;
  return {
    name: 'professions_gather_fine',
    coverage: [
      'class:warrior (out-tooled gatherer)',
      'tool STRICTLY above the material tier at a full-grade vein: fine grade granted',
      'same tool at the zone lower-tier vein: plain grade, so the base stays gatherable',
      'wrong-profession tool never upgrades: tier-3 pick beside a tier-2 sickle at a herb patch',
      'fine grant costs no extra rng draw (two per granted harvest, unchanged)',
      'gatherResult itemId carries the resolved grade',
    ],
    sampleEvery: 500,
    build: () => new Sim({ seed, playerClass: 'warrior', autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const pid = sim.playerId as number;
      const p = sim.player as AnyEntity;

      for (const e of (sim.entities as Map<number, AnyEntity>).values()) {
        if (e.kind !== 'mob') continue;
        e.dead = true;
        e.hp = 0;
        e.aiState = 'dead';
        e.respawnTimer = 9999;
        e.corpseTimer = 9999;
        e.inCombat = false;
      }

      // A tier-3 pick (above mirefen ore) and a tier-2 sickle (only AT the
      // mirefen herb tier). The pair is the cross-profession control: the pick
      // outclasses the herb too, but it is not the herb's tool.
      sim.addItem('mithril_mining_pick', 1, pid);
      sim.addItem('bronze_sickle', 1, pid);
      // Both tools must WIELD (R22): the tier-3 pick asks mining 70, the
      // tier-2 sickle herbalism 40. Direct meta writes, the suite's setup
      // idiom; the values ride every frame's state digest from here on.
      const meta = (sim as AnySim).meta(pid) as {
        gatheringProficiency: Record<string, number>;
      };
      meta.gatheringProficiency.mining = 70;
      meta.gatheringProficiency.herbalism = 40;

      // Step 1: the full-grade vein upgrades. The stand point is DERIVED from
      // the node (standOnNode): this step's inlined literal is the one that
      // went stale and cost the scenario its headline arm.
      standOnNode(sim, p, 'ore_mirefen_t2'); // tier 2
      sim.harvestNode('ore_mirefen_t2', undefined, pid);
      rec.tick(castTicks);
      rec.snapshot('fine-grade-at-full-tier-vein');
      rec.tick(2);

      // Step 2: the SAME tool at the zone's tier-1 vein still yields plain.
      standOnNode(sim, p, 'ore_mirefen_1'); // tier 1
      sim.harvestNode('ore_mirefen_1', undefined, pid);
      rec.tick(castTicks);
      rec.snapshot('plain-grade-at-lower-tier-vein');
      rec.tick(2);

      // Step 3: the herb patch, worked by a sickle that is only AT its tier.
      // The tier-3 pick in the same bags must not leak across professions.
      standOnNode(sim, p, 'herb_mirefen_t2'); // tier 2
      sim.harvestNode('herb_mirefen_t2', undefined, pid);
      rec.tick(castTicks);
      rec.snapshot('wrong-profession-tool-does-not-upgrade');
      rec.tick(2);
    },
  };
}

// The slotted tool effect on the harvest path (D10 + R42). No scenario in this
// suite has ever carried a `toolEffectSlots` row at all: the field is created
// lazily by the mint, so every golden here records a world where the harvest
// never consults the effect system. The slot command is draw-free and the
// settle is draw-free, which is exactly why a green gate says nothing about
// either: a slip that moved the applied bonus, the ratchet capture, or the
// charge settle across the two draws would leave every OTHER golden
// byte-identical. This scenario records the world with a live slot, so the
// two-draw contract is pinned inside it too.
//
// A QUANTITY effect (Gatherer's Cache) is the one to record: the use-time
// suppression rule (`usableToolEffectSlot`) withholds only QUALITY effects, so
// this bonus fires at any vein and the R42 settle always sees a granted count
// above the same-draw base. No seed hunting, and the charge spend is
// unconditional rather than content-dependent.
function professionsToolEffectSlot(seed = 1): Scenario {
  // The sibling gather scenarios' worst-case window: a tier-3 pick two tiers
  // over a tier-2 vein casts shorter than this, and surplus ticks are plain
  // world ticks.
  const castTicks = Math.ceil(gatherCastDurationSec(1, 1, 0) / DT) + 1;
  // The same vein professions_gather_fine works. Named once, and stood on
  // through standOnNode, so the position comes from content (see that helper
  // for why an inlined coordinate is the thing that rotted).
  const VEIN_ID = 'ore_mirefen_t2';
  return {
    name: 'professions_tool_effect_slot',
    coverage: [
      'class:warrior (gatherer carrying a slotted tool effect)',
      'slotToolEffect mint: consumes the self-signed charm copy, records craftedBy',
      'toolEffectSlots row minted lazily (absent in every other scenario)',
      'the slot command is draw-free: zero draws across the whole mint',
      'quantity effect fires at the vein: granted qty is the same-draw base plus one',
      'R42 charge settle at the command boundary: one charge for one bonus-bearing harvest',
      'the harvest keeps its exact two-draw contract with a live slot applied',
      'own-timer denial on the same vein: zero draws, no cast, no charge',
      "R40 prompt re-slot: the mode gain mints, the spent slot's charge resets",
      'R40 unconfirmed prompt use: two draws, base quantity, charge kept (the fail-safe)',
      'R40 confirmed prompt use: two draws, bonus applied, charge spent (the consented digest)',
    ],
    sampleEvery: 500,
    build: () => new Sim({ seed, playerClass: 'warrior', autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const pid = sim.playerId as number;
      const p = sim.player as AnyEntity;

      // No mob interference: mob damage cancels a gather cast mid-drive (the
      // professionsGather despawn idiom).
      for (const e of (sim.entities as Map<number, AnyEntity>).values()) {
        if (e.kind !== 'mob') continue;
        e.dead = true;
        e.hp = 0;
        e.aiState = 'dead';
        e.respawnTimer = 9999;
        e.corpseTimer = 9999;
        e.inCombat = false;
      }

      // The tier-3 pick: the slot's owned-tool gate reads these same bags, and
      // the pick's own rarity is what sizes the minted slot's charges. It must
      // also WIELD (R22, mining 70), the fine scenario's setup idiom, or the
      // tier-2 vein refuses the harvest below.
      sim.addItem('mithril_mining_pick', 1, pid);
      const meta = sim.meta(pid) as {
        name: string;
        gatheringProficiency: Record<string, number>;
      };
      meta.gatheringProficiency.mining = 70;

      // ONE self-signed charm: the resolver's consume preference takes a copy
      // the slotter signed themselves ahead of an unsigned or foreign one, so
      // the minted slot records craftedBy (the original-crafter recharge
      // identity) rather than leaving it unset. addItemInstance draws no rng.
      sim.addItemInstance('gatherers_cache', { signer: meta.name }, pid);
      // The mint: draw-free in every arm, so this checkpoint must still stand
      // at zero draws with the slot row already present.
      sim.slotToolEffect('mining', 'gatherers_cache', 'always', pid);
      rec.snapshot('effect-slotted');

      // The harvest the bonus rides: two draws at completion, the +1 quantity
      // applied after both of them, and the charge settled against the GRANTED
      // count at the command boundary.
      standOnNode(sim, p, VEIN_ID);
      sim.harvestNode(VEIN_ID, undefined, pid);
      rec.tick(castTicks); // the cast completes inside this window
      rec.snapshot('harvest-with-effect-applied');
      rec.tick(2);

      // The same vein again: the player's own node timer denies it ahead of
      // every arm that draws or spends, so this adds zero draws and leaves the
      // slot's remaining charges untouched.
      sim.harvestNode(VEIN_ID, undefined, pid);
      rec.snapshot('same-vein-denied-by-own-timer');
      rec.tick(2);

      // The R40 prompt chapter (the phase 14 QA: no scenario pinned the
      // CONSENTED digest, so a draw added inside the consent-gated branch
      // would have passed every shard). Re-slot the same effect in 'prompt'
      // mode: the spent charge above makes it a real gain, and the second
      // self-signed charm feeds the mint.
      sim.addItemInstance('gatherers_cache', { signer: meta.name }, pid);
      sim.slotToolEffect('mining', 'gatherers_cache', 'prompt', pid);
      rec.snapshot('prompt-mode-reslotted');

      // Unconfirmed prompt use on the tier-1 vein: the harvest proceeds on
      // its exact two-draw contract while the effect skips whole (base
      // quantity, charge kept), the stale-client fail-safe digest.
      standOnNode(sim, p, 'ore_mirefen_1');
      sim.harvestNode('ore_mirefen_1', undefined, pid);
      rec.tick(castTicks);
      rec.snapshot('prompt-unconfirmed-skips-whole');

      // Confirmed on the second tier-2 vein: the consent-gated branch runs
      // (bonus applied, charge spent) inside the same two-draw contract, so
      // a draw added or reordered anywhere in that branch moves THIS digest.
      standOnNode(sim, p, 'ore_mirefen_t2b');
      sim.harvestNode('ore_mirefen_t2b', true, pid);
      rec.tick(castTicks);
      rec.snapshot('prompt-confirmed-fires-and-spends');
      rec.tick(2);
    },
  };
}

// The farming SESSION end to end through the real command bodies: two plants
// (two rng draws each, pre-rolled contiguously), a growth window that draws
// NOTHING, and both harvest payouts (a survived plot's produce plus its queued
// proficiency grant, and a withered plot's husks). Farming's whole determinism
// contract is that randomness happens only at the two player-action moments,
// so a scenario that plants and harvests for real is the only thing that can
// pin it: a draw added at the growth deadline, in the tick sweep, or on a deny
// path moves this golden's draw digest and nothing else in the suite would.
//
// TIME IS WRITTEN, NOT TICKED, and that is the sanctioned route rather than a
// shortcut: vale_wheat takes 45 minutes, which is 54,000 ticks, and no golden
// can carry that. Setting readyAtMs down to the sim's current lockout clock is
// exactly what the /dev farmgrow cheat does, and the reason it is safe
// here is the reason it is safe there: it writes state and draws nothing, so
// the draw digest stays honest about the window it is standing in for.
//
// BOTH survival rolls are overwritten too, one each way. The pre-rolled values
// are already pinned (they are the plant's own two draws, in the digest), and
// forcing the stored outcomes is what makes each harvest beat unambiguous:
// without it, one 15% roll at proficiency 0 decides whether the produce path
// or the husk path runs, and a future re-tune of the survival ramp could flip
// a beat while the scenario still looked green.
// The Phase 4 QA M8 lesson: never assume a seed wins. Probed against the real
// modules: mulberry32((4 ^ 0x9e3779b9) >>> 0)() = 0.217326 < 0.5
// (FARM_TONIC_BONUS_CHANCE), so yieldSeed 4 WINS the tonic roll, and its
// skill-1 expansion is fine-free (resolveFarmHarvest(4, 1) = { count: 3,
// fine: 0 }, toniced count 5), so the toniced beat below adds exactly one
// produce grant and no fine line. Exported for the coverage suite's in-arm
// non-vacuity guard (tests/parity/coverage_c.test.ts).
export const FARM_TONIC_WINNER_YIELD_SEED = 4;

// The Phase 11 (bw) golden-WIN beat's yield seed, probed the same way at the
// beat's live skill of exactly 75 (the extension writes it back just before
// the plant, the beat-10 idiom): resolveFarmHarvest(7, 75) = { count: 3,
// fine: 1 }, so BOTH grades are nonzero and the five-fold golden multiplier
// reaches base and fine on one seed (at a single-grade seed the fine half of
// the win would prove nothing, the M8 lesson again). Exported for the
// coverage suite's in-arm non-vacuity guard (tests/parity/coverage_c.test.ts).
export const FARM_GOLDEN_WIN_YIELD_SEED = 7;

/** How many real plant-plus-withered-harvest cycles walk the shared stream to
 *  the probed golden winner. RE-PROBED at masterwrought Phase 11f, 28 -> 36,
 *  because the golden BONUS draw made a harvest cost one more and so a padding
 *  cycle four draws instead of three: the old count landed the golden beat on a
 *  LOSING roll, which would have quietly retired this scenario's whole golden
 *  arm and left the new bonus draw covered by no golden at all.
 *
 *  Named rather than inlined so the next appended draw re-probes ONE constant,
 *  and so the coverage ledger can compose against the same number instead of
 *  restating it. The probe method is the same one the comment inside the drive
 *  describes: re-align a fresh Rng on the observed drive stream, then solve for
 *  the padding count whose golden beat lands under GATHER_RARE_EVENT_CHANCE.
 *  36 is the ONLY count in 0 to 40 that does. */
export const FARM_GOLDEN_PADDING_CYCLES = 36;

function professionsFarmingSession(seed = 1): Scenario {
  // The two northern beds of the Eastbrook allotments (content/farm_patches.ts
  // bed_eastbrook_1 at 16,30 and bed_eastbrook_2 at 21,30). Beds sit on a 5
  // yard pitch, which is INTERACT_RANGE, so the midpoint below is 2.5yd from
  // each and one stand point reaches both: no teleport between the plants, and
  // none between the harvests. The Phase 5 extension (deviation (z)) then
  // moves to the Thornpeak patch (content/farm_patches.ts bed_thornpeak_1 at
  // -23,685) for the tier-3 seed-back beat.
  const BED_READY = 'bed_eastbrook_1';
  const BED_WITHERED = 'bed_eastbrook_2';
  const BED_T3 = 'bed_thornpeak_1';
  const CROP = 'vale_wheat';
  return {
    name: 'farming_session',
    coverage: [
      'class:warrior (farmer)',
      'plantCrop gate order passed: alive, range, bed free, crop known, skill, seed in bags',
      'plant pre-roll: exactly two contiguous rng draws per plant (survival, yield seed)',
      'plant consumes the seed and starts NO cast (planting is instant; the flavor cast was retired)',
      'growth window: readyAtMs reached with ZERO rng draws and zero events',
      'harvestCrop survived path: TWO draws at tier 1 (the golden roll, a recorded loss, then the golden BONUS roll, spent and unread), produce granted from the stored yield seed',
      'harvestCrop withered path: TWO draws at tier 1 (the golden roll and the golden bonus roll, both spent and ignored), withered husks paid instead of produce',
      'both harvests free their bed (farmPlots empty at the end)',
      'gathering grant drain: the queued farming proficiency lands on the next tick',
      'knobbed plant (compost + watch + tonic): payments consumed, still exactly two draws',
      'toniced harvest on a probed WINNING yieldSeed: two draws (the golden roll and its bonus; the tonic itself stays draw-free seed expansion), bonus picks at base grade',
      'convertHusks: the withered payout batch trades into compost, zero draws',
      'tier-3 harvest (highland_barley at Thornpeak): EXACTLY three contiguous draws, the seed-back roll, then the golden roll, then the golden bonus roll',
      'ready-notice sweep (Phase 8): a plot left ready across the 1 Hz boundary emits ONE farmReady, zero draws',
      'notified flag: the noticed plot samples notified true in fplot before its closing harvest',
      'padding cycles (Phase 11, re-probed at 11f): real plant-plus-withered-harvest cycles walk the shared stream to the probed positions, exactly four draws each, no produce, no gains, no notices',
      'golden-WIN harvest (Phase 11, (bw), re-probed at 11f): the tier-1 golden roll WINS at the searched position; the five-fold signed grants at both grades, the crop-source announce fanout, and the gather_event:golden_harvest mark reach the golden digest',
      'golden BONUS payout (Phase 11f): the win READS its bonus roll and grants exactly one extra item, an upward-drift tier-2 seed off a tier-1 crop, named on farmHarvested as goldenBonusItemId; this is the only beat in the suite that reaches the bonus arm',
      'tier-3 seed-back PAYING band (Phase 11, (bw), re-seated again at 11f): the Thornpeak harvest lands in a paying band and really grants highland_barley_seed, upgrading the Phase 10 zero-band grant proof',
      'wellfed tick-phase mint (Phase 12, beat P; unified in 11c): a REAL consume completion through ticks (addItem + useItem + the full 18s sit-restore) mints the one well_fed aura at the updateRegen completion arm, zero draws',
      'shared feast loop (Phase 12): placeFeast spends the bag item and spawns the farm_feast entity on the normal roster; the placer bites the own feast (a charge spent at START) and rides the same completion to a last-eaten-wins refresh of the buff, zero draws',
      'feast expiry despawn (Phase 12): the draw-free expiresAtTick write plus the 1 Hz updateFarming sweep drop the entity and the FeastState together (the one despawn site)',
    ],
    build: () => new Sim({ seed, playerClass: 'warrior', autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const pid = sim.playerId as number;
      const meta = sim.players.get(pid) as PlayerMeta;
      const p = sim.player as AnyEntity;

      // No mob interference: a landed hit cancels the plant cast mid-drive,
      // which would move the second plant's gate result (the
      // professionsFishingSession / professionsGather despawn idiom).
      for (const e of (sim.entities as Map<number, AnyEntity>).values()) {
        if (e.kind !== 'mob') continue;
        e.dead = true;
        e.hp = 0;
        e.aiState = 'dead';
        e.respawnTimer = 9999;
        e.corpseTimer = 9999;
        e.inCombat = false;
      }

      // One seed per bed. addItem draws no rng, so the grant is
      // digest-invisible beyond the sampled inventory contents.
      sim.addItem('vale_wheat_seed', 2, pid);
      // The step-12 hoe gate: plantCrop now refuses without a wieldable hoe.
      sim.addItem('garden_hoe', 1, pid);
      // Midway between bed_eastbrook_1 (-24, -84) and bed_eastbrook_2 (-19, -84),
      // both in reach. The patch moved from the north lane (beds at z 30) to the
      // rebuilt town's north-east edge at the release/v0.41.0 merge, when the
      // second wolf run landed on the old site.
      teleport(sim, p, -21.5, -84);

      // Plant one: the first two draws of the session.
      plantCrop(sim.ctx, p, meta, BED_READY, CROP);
      rec.snapshot('planted-first');
      // Planting is instant (the farming-tools report retired the flavor
      // cast); the window the old cast rode out is kept so the scenario's
      // timeline, and every later snapshot's tick, stays put.
      rec.tick(FARM_PLANT_WINDOW_TICKS);
      // Plant two: two more draws, and the plot map stays in sorted bed order.
      plantCrop(sim.ctx, p, meta, BED_WITHERED, CROP);
      rec.snapshot('planted');
      rec.tick(20);

      // The /dev farmgrow equivalence: state written, nothing drawn.
      const now = sim.ctx.lockoutNowMs();
      const readyPlot = meta.farmPlots.get(BED_READY) as PlotState;
      const witheredPlot = meta.farmPlots.get(BED_WITHERED) as PlotState;
      readyPlot.readyAtMs = now;
      witheredPlot.readyAtMs = now;
      // The survival test is `survivalRoll < chance`, and chance at
      // proficiency 0 on a tier-1 crop is the at-gate 0.85, so these two
      // literals sit either side of it and pin one plot to each outcome.
      readyPlot.survivalRoll = 0.01;
      witheredPlot.survivalRoll = 0.99;
      rec.snapshot('grown');

      // Both harvests, back to back from the one stand point: the survived
      // plot pays produce and queues proficiency, the withered plot pays
      // husks and queues nothing. Each draws exactly once (the golden roll,
      // both outcomes; both land losses on this stream).
      harvestCrop(sim.ctx, p, meta, BED_READY);
      harvestCrop(sim.ctx, p, meta, BED_WITHERED);
      rec.snapshot('harvested');
      // drainGatheringGrants runs EARLIER in the tick than any command, so the
      // grant queued above lands on the next tick; this tail is what puts the
      // raised proficiency into the final sample.
      rec.tick(8);

      // ---- The Phase 5 extension (deviation (z)): every beat below is
      // appended AFTER the original drive, so the earlier labels and their
      // ledger values stay byte-identical. ----

      // KNOBBED PLANT: all three knobs on the freed northern bed. The
      // supplies are scaffolding grants (draw-free, ordinary hub lines): a
      // fresh seed (both starters are in the ground above), one compost, one
      // tonic, and 2 vale_wheat produce for the tier-1 watch fee, paid
      // beside the 3 produce the first harvest banked.
      sim.addItem('vale_wheat_seed', 1, pid);
      sim.addItem('compost', 1, pid);
      sim.addItem('growth_tonic', 1, pid);
      sim.addItem('vale_wheat', 2, pid);
      // Ride out the SECOND plant's flavor cast remainder (0.6 sec of its 2
      // sec still runs here), or the knobbed plant would deny busy.
      rec.tick(FARM_PLANT_WINDOW_TICKS);
      plantCrop(sim.ctx, p, meta, BED_READY, CROP, { compost: true, watch: true, tonic: true });
      const knobbed = meta.farmPlots.get(BED_READY) as PlotState;
      // The stored knob flags, stashed for the coverage suite: farmPlanted is
      // knob-free on the wire (the fplot projection carries the flags), so
      // the notes are where a test can see what the payments bought.
      rec.notes.knobbedFlags = {
        compost: knobbed.compost,
        watch: knobbed.watch,
        tonic: knobbed.tonic,
      };
      rec.snapshot('planted-knobbed');

      // TONICED HARVEST ON A WINNING SEED: force ready + survived exactly as
      // the beats above, then OVERWRITE the minted yieldSeed with the probed
      // tonic WINNER (see FARM_TONIC_WINNER_YIELD_SEED above): at a losing
      // seed the toniced and plain expansions coincide and the beat proves
      // nothing (the M8 lesson). One draw, the golden roll (a loss on this
      // stream): the tonic is seed expansion, and vale_wheat is tier 1, so
      // no seed-back roll.
      knobbed.readyAtMs = sim.ctx.lockoutNowMs();
      knobbed.survivalRoll = 0.01;
      knobbed.yieldSeed = FARM_TONIC_WINNER_YIELD_SEED;
      harvestCrop(sim.ctx, p, meta, BED_READY);
      rec.snapshot('harvested-toniced');

      // HUSK CONVERSION: the withered beat above paid exactly 2 husks, one
      // batch, so this trades them into exactly one compost. Zero draws.
      convertHusks(sim.ctx, p, meta);
      rec.snapshot('husks-converted');

      // TIER-3 SEED-BACK at the Thornpeak patch. Ride out the knobbed
      // plant's own flavor cast first (its 2 sec are untouched here), which
      // also drains the toniced harvest's queued gain BEFORE the proficiency
      // write below, so the write is the last word.
      rec.tick(FARM_PLANT_WINDOW_TICKS);
      teleport(sim, p, -23, 685); // bed_thornpeak_1 (content/farm_patches.ts)
      meta.gatheringProficiency.farming = 75;
      sim.addItem('skysilver_hoe', 1, pid);
      sim.addItem('highland_barley_seed', 1, pid);
      // Two draws (the plant pre-roll)...
      plantCrop(sim.ctx, p, meta, BED_T3, 'highland_barley');
      rec.snapshot('planted-t3');
      const barley = meta.farmPlots.get(BED_T3) as PlotState;
      barley.readyAtMs = sim.ctx.lockoutNowMs();
      barley.survivalRoll = 0.01;
      // ...and EXACTLY two more, the seed-back roll then the golden roll:
      // whatever bands the shared stream yields here are the recorded truth
      // (the coverage suite asserts the ledger arithmetic and that the
      // event's seedBackCount matches the highland_barley_seed bag delta,
      // never a band literal).
      harvestCrop(sim.ctx, p, meta, BED_T3);
      rec.snapshot('harvested-t3');
      // Drain the barley harvest's queued 0.02 gain into the final sample.
      rec.tick(8);

      // ---- The Phase 8 extension: the READY-NOTICE SWEEP, appended after
      // every earlier beat so their labels and draw ledger stay
      // byte-identical. Every beat above harvests a ripened plot in the same
      // drive step, so the 1 Hz sweep never observes one; this beat is the
      // scenario's only farmReady, and the emission itself is the pinned
      // fact: a draw or a repeat here moves the event digest and nothing
      // else in the suite would see it. ----
      sim.addItem('vale_wheat_seed', 1, pid);
      teleport(sim, p, -21.5, -84); // back to the freed Eastbrook bed (the pair's midpoint)
      // Ride out the t3 plant's flavor cast remainder (its harvest landed
      // mid-cast and tick(8) covers only 0.4 sec), or this plant denies busy.
      rec.tick(FARM_PLANT_WINDOW_TICKS);
      // Two draws (the plant pre-roll), the extension's only randomness.
      plantCrop(sim.ctx, p, meta, BED_READY, CROP);
      rec.tick(FARM_PLANT_WINDOW_TICKS);
      // The /dev farmgrow equivalence again: ripen in place, survived arm.
      const noticed = meta.farmPlots.get(BED_READY) as PlotState;
      noticed.readyAtMs = sim.ctx.lockoutNowMs();
      noticed.survivalRoll = 0.01;
      // DO NOT harvest yet: 21 ticks cross at least one % 20 boundary, so
      // the sweep sees a ready, unnotified plot and emits exactly one
      // farmReady { ready: 1 } with ZERO draws; the following 20 ticks cross
      // another boundary and prove the flip silenced it.
      rec.tick(21);
      rec.tick(20);
      rec.snapshot('ready-noticed'); // fplot samples notified: true here
      // Close the bed out so the scenario still ends with every bed free.
      harvestCrop(sim.ctx, p, meta, BED_READY);
      rec.snapshot('harvested-noticed');
      rec.tick(8);

      // ---- The Phase 11 extension (deviation (bw) discharged): the
      // golden-WIN beat and the paying-band tier-3 seed-back beat, appended
      // AFTER every earlier beat so their labels and draw ledger stay
      // byte-identical. Both beats are POSITION-SEARCHED against this stream
      // (the GOLDEN_WIN_SEED probe idiom from tests/professions_farming
      // .test.ts, transplanted to the scenario): the shared rng is
      // mulberry32, so every appended roll is a pure function of how many
      // draws precede it. Probed by sampling sim.rng right after the beat
      // above. RE-PROBED at masterwrought Phase 11f (see
      // FARM_GOLDEN_PADDING_CYCLES): the golden bonus draw made each cycle
      // cost FOUR draws instead of three, so the old 28 landed the golden
      // beat on a loser. At 36 cycles the golden beat's own roll is the
      // winner at stream index 167 (0.004931 < 1/90). The
      // padding below is REAL play only (this scenario's charter: the real
      // command bodies, never bare rng draws): each cycle is a real plant
      // (two draws) plus a real WITHERED harvest (two draws, both spent and
      // ignored per the contract above), advancing the stream by exactly
      // four while minting no CROP produce, no skill gains, no golden win,
      // and no farmReady (the plot is planted, ripened, and harvested inside
      // one drive step, so the 1 Hz sweep never observes it). The wither
      // payout's two husks per cycle ARE minted and expected: coverage_c
      // pins every padding farmWithered event and the husk pouch total,
      // composed against FARM_GOLDEN_PADDING_CYCLES rather than a literal.
      // Withering NEEDS
      // low skill: crops die only at low proficiency (the keep chance
      // saturates at 1 by 75, where a stored 0.99 roll SURVIVES), so the
      // padding rides the beat-10 proficiency-write idiom, dropping to the
      // at-gate 0.85 window for the cycles and restoring 75 for the real
      // beats. The writes are draw-free state, exactly like readyAtMs. ----
      meta.gatheringProficiency.farming = 0;
      for (let cycle = 0; cycle < FARM_GOLDEN_PADDING_CYCLES; cycle++) {
        sim.addItem('vale_wheat_seed', 1, pid);
        // Clear the previous plant's flavor-cast busy gate (draw-free).
        rec.tick(FARM_PLANT_WINDOW_TICKS);
        plantCrop(sim.ctx, p, meta, BED_WITHERED, CROP);
        const pad = meta.farmPlots.get(BED_WITHERED) as PlotState;
        pad.readyAtMs = sim.ctx.lockoutNowMs();
        pad.survivalRoll = 0.99;
        harvestCrop(sim.ctx, p, meta, BED_WITHERED);
      }

      // THE GOLDEN-WIN BEAT: the plant spends stream indexes 165 and 166, so
      // the harvest's golden roll is the probed winner at index 167 and its
      // BONUS roll rides at 168 (Phase 11f). The
      // stored yieldSeed is OVERWRITTEN with the probed BOTH-GRADES winner
      // at the live skill (FARM_GOLDEN_WIN_YIELD_SEED above, the
      // FARM_TONIC_WINNER_YIELD_SEED idiom), so the five-fold applies to a
      // nonzero base AND fine grade: the signed grants, the crop-source
      // announce fanout, and the gather_event:golden_harvest mark all reach
      // a golden digest for the first time.
      meta.gatheringProficiency.farming = 75; // the probed expansion's skill
      sim.addItem('vale_wheat_seed', 1, pid);
      rec.tick(FARM_PLANT_WINDOW_TICKS);
      plantCrop(sim.ctx, p, meta, BED_READY, CROP);
      rec.snapshot('planted-golden');
      const goldenPlot = meta.farmPlots.get(BED_READY) as PlotState;
      goldenPlot.readyAtMs = sim.ctx.lockoutNowMs();
      goldenPlot.survivalRoll = 0.01;
      goldenPlot.yieldSeed = FARM_GOLDEN_WIN_YIELD_SEED;
      harvestCrop(sim.ctx, p, meta, BED_READY);
      rec.snapshot('harvested-golden-win');
      rec.tick(8);

      // THE PAYING-BAND TIER-3 SEED-BACK BEAT: one more padding cycle walks
      // the stream so the Thornpeak barley harvest's seed-back roll lands in a
      // PAYING band and really grants a highland_barley_seed, which is what
      // upgrades the scenario-level grant proof from 0 === 0 to a real grant.
      // The exact band is the recorded truth of the golden and moves with any
      // appended draw; coverage_c states which one it landed in. Its golden
      // roll is a recorded loss, so no bonus rides this beat.
      meta.gatheringProficiency.farming = 0; // the padding wither window again
      sim.addItem('vale_wheat_seed', 1, pid);
      rec.tick(FARM_PLANT_WINDOW_TICKS);
      plantCrop(sim.ctx, p, meta, BED_WITHERED, CROP);
      const padFinal = meta.farmPlots.get(BED_WITHERED) as PlotState;
      padFinal.readyAtMs = sim.ctx.lockoutNowMs();
      padFinal.survivalRoll = 0.99;
      harvestCrop(sim.ctx, p, meta, BED_WITHERED);
      meta.gatheringProficiency.farming = 75; // restore for the tier-3 beat
      teleport(sim, p, -23, 685); // bed_thornpeak_1 (content/farm_patches.ts)
      sim.addItem('highland_barley_seed', 1, pid);
      rec.tick(FARM_PLANT_WINDOW_TICKS);
      plantCrop(sim.ctx, p, meta, BED_T3, 'highland_barley');
      rec.snapshot('planted-t3-paying');
      const barleyPaying = meta.farmPlots.get(BED_T3) as PlotState;
      barleyPaying.readyAtMs = sim.ctx.lockoutNowMs();
      barleyPaying.survivalRoll = 0.01;
      harvestCrop(sim.ctx, p, meta, BED_T3);
      rec.snapshot('harvested-t3-paying');
      // Drain the paying harvest's queued 0.02 gain into the final sample.
      rec.tick(8);

      // ---- The Phase 12 extension (beat P, the (bw) residual discharged):
      // the wellfed TICK-PHASE mint, ridden for real. The mint is the one
      // genuinely new tick-phase path of the well-fed phase (updateRegen
      // completion, not a command), so the beat rides a REAL consume
      // completion through ticks: addItem, useItem, the full 18s
      // sit-restore, then the sampled buff. Zero draws on every step (the
      // eat is a pure slot write and the ride is mob-dead quiet), so every
      // prior frame and the whole 110-draw ledger stay byte-identical: a
      // pure append. ----
      // Wait out the tier-3 beat's still-running plant flavor cast first
      // (the drive's own busy-gate idiom): useItem refuses during a
      // non-spell cast, and rec.tick(8) above is shorter than the cast.
      rec.tick(FARM_PLANT_WINDOW_TICKS);
      sim.addItem('evergarden_braised_greens', 1, pid);
      sim.useItem('evergarden_braised_greens', pid);
      rec.snapshot('wellfed-eating');
      rec.tick(400); // past the 18s sit-restore (360 ticks) with regen-tick slack
      rec.snapshot('wellfed-dish-minted');

      // ---- The shared feast loop (Phase 12): place, bite, mint, expire.
      // placeFeast spends the bag item and spawns the farm_feast entity on
      // the normal roster; the placer bites the own feast (a charge spent
      // at bite START, the ledger marked) and rides the SAME completion to
      // a last-eaten-wins REFRESH of the buff minted above (the (by)
      // namespace rule, sampled in the digest). Expiry rides the readyAtMs
      // idiom: a draw-free expiresAtTick write plus the 1 Hz updateFarming
      // sweep drops the entity and the FeastState together (the one
      // despawn site). Zero draws end to end. ----
      sim.addItem('harvest_feast', 1, pid);
      sim.placeFeast(pid);
      rec.snapshot('feast-placed');
      const feastId = [...sim.feasts.keys()][0] as number;
      sim.consumeFeast(feastId, pid);
      rec.snapshot('feast-bitten');
      rec.tick(400); // the bite's own 18s sit-restore, same slack as above
      rec.snapshot('feast-wellfed-minted');
      const feast = sim.feasts.get(feastId);
      if (feast) feast.expiresAtTick = sim.ctx.tickCount;
      rec.tick(21); // across the next 1 Hz boundary: the sweep despawns
      rec.snapshot('feast-expired');
    },
  };
}

// The two-pool bag capacity mechanic (phase 05) across the bank counter. Every
// OTHER scenario in this suite runs with empty bag sockets, and with no
// materials-only bag socketed the two-pool arithmetic collapses to exactly the
// flat scalar it replaced (general = the 16 base slots, materials = 0, one
// number). So no golden here can tell the pool math from the old model, and a
// regression in pool allocation, in the materials-first packing rule, or in the
// headroom a spill leaves behind would keep the whole gate byte-identical.
//
// This scenario sockets a materials satchel (Forager's Haversack: 12
// materialsOnly slots, so general 16 / materials 12) through the real equipBag
// path, then drives a bank round trip whose withdrawals land on OPPOSITE sides
// of the pool boundary. The pools themselves are NOT stored state: bag_pools.ts
// recomputes the packing from the whole slot list at every check, so no sampled
// field can ever show them and claiming otherwise would be false. They are
// observable only through which transfers the capacity gate allows, so both
// discriminating checkpoints below are withdrawal OUTCOMES, recorded in the
// golden as which side of the counter an item finished on:
//
//  - With the general pool FULL (16 non-material slots) and the materials pool
//    untouched, a MATERIAL withdrawal succeeds into satchel-only headroom and
//    the very next NON-MATERIAL withdrawal is refused, with 11 slots of flat
//    total still free (17 carried against a summed 28). Under a flat scalar
//    both move, so the dagger sitting in `bank` at that checkpoint instead of
//    in `inventory` is the pin that separates the two models.
//  - The SAME refused withdrawal, retried after the carried materials overflow
//    the materials pool: 13 material slots against a 12-slot materials pool
//    spill exactly one material into the general pool, which under the
//    materials-first rule leaves the general pool at 4 of 16 and the gear fits.
//    Under a general-first packing regression those same 16 carried slots fill
//    the general pool outright and the retry refuses again, so this checkpoint
//    pins the allocation ORDER, which the flat-scalar arm above cannot see.
//    Nothing changes between the two attempts except which pool the carried
//    materials pack into: the command, the item, and the bank slot are the same.
//
// Neither the bank nor the pool math draws any rng (both are pure slot
// arithmetic), so the draw-order digest must stay identical to a bare two-tick
// tail; everything here is pinned through PlayerMeta (inventory + bags + bank)
// and the event stream. Modeled on bank_round_trip, which owns the two stores'
// own state transitions and deliberately keeps its sockets empty.
function bankMaterialsSatchel(): Scenario {
  return {
    name: 'bank_materials_satchel',
    coverage: [
      'equipBag sockets a materialsOnly satchel: the split shows only as gate outcomes',
      'bankDeposit of a material and of gear: both CARRIED pools get a return trip',
      'the bank side of that trip stays a general-only pool',
      'a MATERIAL withdrawal reaches satchel-only headroom past a FULL general pool',
      'a NON-MATERIAL withdrawal is refused while flat total headroom remains',
      'materials-first packing frees the general headroom the retry needs',
      'the refused withdrawal succeeds on retry once the spill frees general headroom',
      'the whole scenario is draw-free: the pool math and the bank both take no rng',
    ],
    build: () => new Sim({ seed: 2048, playerClass: 'warrior', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const pid = sim.addPlayer('warrior', 'Satchelbearer');
      const meta = sim.players.get(pid) as PlayerMeta;
      // Stand at a bursar so the nearBanker gate passes: the bank_round_trip
      // idiom, bankerIds being the Sim anchor list the ctor seeds.
      const banker = sim.entities.get(sim.bankerIds[0]) as AnyEntity;
      teleport(sim, sim.entities.get(pid) as AnyEntity, banker.pos.x, banker.pos.z);
      rec.notes.pid = pid;

      // 1) socket the satchel through the real equipBag command (the grant is a
      //    plain addItem; the SOCKET is what mints the second pool). Carried
      //    afterwards: the 5 starting loaves alone, one general slot, against a
      //    general 16 / materials 12 split.
      sim.addItem('foragers_haversack', 1, pid);
      sim.equipBag('foragers_haversack', 0, pid);
      rec.snapshot('satchel-socketed');

      // 2) the round trip's deposit half: one material stack and one piece of
      //    gear cross into the bank, so each withdrawal arm below has its own
      //    item waiting on the far side of the same counter.
      sim.addItem('copper_ore', 20, pid);
      sim.addItem('rusty_dagger', 1, pid);
      const oreIdx = meta.inventory.findIndex((s) => s.itemId === 'copper_ore');
      sim.bankDeposit(oreIdx, undefined, pid);
      const gearIdx = meta.inventory.findIndex((s) => s.itemId === 'rusty_dagger');
      sim.bankDeposit(gearIdx, undefined, pid);
      rec.snapshot('deposited-material-and-gear');

      // 3) pack the GENERAL pool to exactly its 16-slot budget with
      //    non-materials: the loaves hold one slot and 15 daggers hold the rest
      //    (gear never stacks, so each copy is its own slot). The materials pool
      //    stays empty at 0 of 12, so a flat scalar still reads 12 free.
      sim.addItem('rusty_dagger', 15, pid);
      rec.snapshot('general-pool-full');

      // 4) the material crosses back into satchel-only headroom. The general
      //    pool has zero free slots, so this transfer is possible ONLY because
      //    the materials pool is a second budget that materials alone may take;
      //    the 20 ore land in a fresh slot and carry the bags to 17 slots
      //    against a 16-slot general budget.
      const bankOreIdx = meta.bank.inventory.findIndex((s) => s.itemId === 'copper_ore');
      sim.bankWithdraw(bankOreIdx, undefined, pid);
      rec.snapshot('material-withdrawn-into-satchel-headroom');

      // 5) the discriminating refusal: the same counter, one slot of gear, and
      //    11 slots of FLAT total still free (17 carried of a summed 28), but a
      //    non-material may only take general headroom and there is none. The
      //    dagger stays banked, which is the state a flat-scalar regression
      //    cannot reproduce.
      const bankGearIdx = meta.bank.inventory.findIndex((s) => s.itemId === 'rusty_dagger');
      sim.bankWithdraw(bankGearIdx, undefined, pid);
      rec.snapshot('non-material-refused-with-flat-headroom');

      // 6) rearrange the carried slots so the materials pool OVERFLOWS: drop 13
      //    of the 15 daggers (back to 3 non-material slots, the loaves plus 2)
      //    and add 240 more ore, which is 12 more full stacks for 13 material
      //    slots in all. Carried total is 16 slots, exactly the general budget,
      //    so a general-first packing would leave zero general headroom while
      //    materials-first parks 12 of the 13 material slots in the materials
      //    pool and spills exactly one.
      sim.discardItem('rusty_dagger', 13, pid);
      sim.addItem('copper_ore', 240, pid);
      rec.snapshot('materials-pool-overfilled');

      // 7) retry the withdrawal step 5 refused. The general pool now holds 4 of
      //    its 16 slots (the 3 non-materials plus the one spilled material), so
      //    the gear fits and the bank empties. The same command answering
      //    differently, with nothing between the two attempts but which pool the
      //    carried materials pack into, is the allocation-order pin.
      const retryIdx = meta.bank.inventory.findIndex((s) => s.itemId === 'rusty_dagger');
      sim.bankWithdraw(retryIdx, undefined, pid);
      rec.snapshot('gear-withdrawn-after-materials-first-packing');
      rec.tick(2);
    },
  };
}

// Bank bag sockets (Bank Storage phase 07): the three socket verbs driven
// through the real command bodies, so the unlock ladder, the first-empty scan,
// the indexed swap (carried copy out, displaced bag back, no spare room
// needed), the unsocket return, and the exact-copper refusal all pin into a
// golden. Phase 06 shipped the sim bodies with unit tests but no scenario
// drove a socket op, so the goldens only ever sampled the fields at rest.
// Draw-free: socket commands take no rng.
function bankSocketRoundTrip(): Scenario {
  return {
    name: 'bank_socket_round_trip',
    coverage: [
      'bankUnlockSocket: two in-order unlocks at exact table copper',
      'bankSocketBag: first-empty scan, then the indexed swap returning the displaced bag',
      'bankUnsocketBag: the socketed satchel returns to the bags',
      'the unaffordable third unlock refuses without mutating anything',
      'the whole scenario is draw-free: socket commands take no rng',
    ],
    build: () => new Sim({ seed: 4096, playerClass: 'warrior', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const pid = sim.addPlayer('warrior', 'Socketwright');
      const meta = sim.players.get(pid) as PlayerMeta;
      // Stand at a bursar so the nearBanker gate passes (the bank_round_trip
      // idiom); fund exactly two unlocks (750000 + 1000000) plus 500000 over.
      const banker = sim.entities.get(sim.bankerIds[0]) as AnyEntity;
      teleport(sim, sim.entities.get(pid) as AnyEntity, banker.pos.x, banker.pos.z);
      rec.notes.pid = pid;
      meta.copper = 2250000;
      sim.addItem('linen_pouch', 1, pid);
      sim.addItem('burlap_reagent_pouch', 1, pid);

      // 1) two unlocks, cheapest first: the ladder charges 750000 then
      //    1000000, leaving 500000, with all sockets still empty.
      sim.bankUnlockSocket(pid);
      sim.bankUnlockSocket(pid);
      rec.snapshot('two-sockets-unlocked');

      // 2) the first-empty scan: no socket named, the pouch lands in socket 0
      //    and leaves the carried inventory (6 general slots join the budget).
      sim.bankSocketBag('linen_pouch', undefined, pid);
      rec.snapshot('pouch-socketed-first-empty');

      // 3) the indexed swap into OCCUPIED socket 0: the satchel goes in, the
      //    displaced pouch returns to the slot the satchel freed (no spare
      //    carried room needed), and the pools flip to the materials split.
      sim.bankSocketBag('burlap_reagent_pouch', 0, pid);
      rec.snapshot('swap-returns-the-pouch');

      // 4) unsocket: the satchel comes back to the bags and the budget
      //    shrinks to the base 24 (nothing banked, so no over-capacity arm).
      sim.bankUnsocketBag(0, pid);
      rec.snapshot('satchel-unsocketed');

      // 5) the refusal arm: the third socket costs 1250000 and the purse
      //    holds 500000, so nothing moves and nothing is charged.
      sim.bankUnlockSocket(pid);
      rec.snapshot('third-unlock-refused');
      rec.tick(2);
    },
  };
}

// Rift boss floor: a real S-rank rift instance with a hand-placed, stamped
// death-zone boss and a control-proc dais guard (the enterRiftWithBoss fixture
// from tests/rift_boss_reactable_mechanics.test.ts). Before this scenario the
// gate had NO rift coverage at all: the death-zone driver's rng anchor draw,
// the S tempo, the impairment-stretched fuse, the escape window, and the
// instance-wide proc suppression were all invisible to a green parity run
// (the v0.36.0 retune shipped against that blindness). Pins: the anchor draw
// + spacing lock at cast start, the stretched fuse (S tempo x the hand-applied
// 50% slow, riftDeathZoneSpawn durationSecs), the fuse tick to detonation, the
// guard's suppressed-but-drawn control rolls inside the window, and the
// boss-death zone clear (riftDeathZoneClear) plus the floor claim it triggers.
function riftBossFloor(): Scenario {
  return {
    name: 'rift_boss_floor',
    coverage: [
      'runDeathZoneDriver: anchor draw, S tempo, impairment-stretched fuse (~locomotion 1044/1062)',
      'tickRiftBossDeathZones: fuse tick to detonation',
      'riftControlSuppressed: guard rolls drawn, effects skipped inside the window',
      'clearRiftBossDeathZones on boss death (riftDeathZoneClear emit + floor claim)',
    ],
    sampleEvery: 5,
    build: () => new Sim({ seed: 1021, playerClass: 'warrior', autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      sim.setPlayerLevel(20);
      const p = sim.player as AnyEntity;
      beef(p);
      p.gm = true; // survive swings + the lethal detonation; auras still apply
      sim.enterRift(3, 28, sim.playerId); // baseLevel 28 = S rank (zone tempo live)
      const inst = sim.riftInstances.find((i) => i.partyKey !== null);
      if (!inst) {
        rec.tick(2);
        return;
      }
      // Clear the generated floor so only the hand-placed pair drives combat.
      for (const id of inst.mobIds) {
        const e = sim.entities.get(id);
        if (e) {
          e.hp = 0;
          e.dead = true;
        }
      }
      const boss = spawnMob(sim, 'rift_boss_venom', 22, p.pos.x, p.pos.y, p.pos.z);
      boss.spawnPos = { ...p.pos };
      boss.riftMechanicSpacing = RIFT_MECHANIC_SPACING_SEC;
      aggroOnto(boss, p);
      boss.inCombat = true;
      addThreat(boss, sim.playerId, 1000);
      // Park every governed sibling so the death zone under test owns the lock.
      boss.pulseTimer = 999;
      boss.bigCastTimer = 999;
      boss.stompTimer = 999;
      boss.terrifyTimer = 999;
      boss.aoeSlowTimer = 999; // the slow under test is hand-applied below
      boss.deathZoneStrikeTimer = 999;
      boss.deathZoneCastTimer = 1;
      inst.mobIds.push(boss.id);
      inst.bossId = boss.id; // the boss-death sweep + zone clear key on this
      const guard = spawnMob(sim, 'rift_venom_weaver', 22, p.pos.x, p.pos.y, p.pos.z);
      guard.spawnPos = { ...p.pos };
      aggroOnto(guard, p);
      guard.inCombat = true;
      addThreat(guard, sim.playerId, 1000);
      inst.mobIds.push(guard.id);
      rec.track(boss.id, guard.id);
      // A 50% slow on the anchor BEFORE the cast: the per-anchor fuse stretch
      // arm (impairedZoneFuseMult, capped) must run on top of the S tempo.
      p.auras.push({
        id: 'test_slow',
        name: 'Test Slow',
        kind: 'slow',
        remaining: 30,
        duration: 30,
        value: 0.5,
        sourceId: boss.id,
        school: 'nature',
      } as Aura);
      rec.tick(25); // engage warm-up; the cast starts (anchor draw + spacing lock)
      rec.snapshot('cast-armed');
      // Probe mid-fuse: the window is open over the whole instance and the
      // guard's web rolls are drawn but never land (riftControlSuppressed).
      rec.tick(40);
      rec.notes.windowOpenDuringGuardFight = (boss.escapeWindowUntil ?? 0) > (sim as AnySim).time;
      rec.notes.playerRootedInWindow = p.auras.some((a) => a.id === 'ensnare_rift_venom_weaver');
      rec.tick(85); // fuse (4.5 * 0.7 tempo * 2 stretch = 6.3s) runs out: detonation
      rec.snapshot('detonated');
      // A second zone goes up, then the boss dies mid-fuse: the sweep clears
      // the pending zone and tells online mirrors (riftDeathZoneClear), and
      // the floor claim + reward flow runs. The first cast's spacing lock
      // (RIFT_MECHANIC_SPACING_SEC + the 6.3s fuse) would otherwise hold the
      // due zone past the probe, so clear it the way a real fight's clock
      // would have.
      boss.mechanicLockTimer = 0;
      boss.deathZoneCastTimer = 0.05;
      rec.tick(8);
      boss.hp = 0;
      boss.dead = true;
      rec.tick(8);
      rec.snapshot('boss-dead-clear');
    },
  };
}

// Production distance-culling contract: the 100-yard host throttle changes
// passive idle rolls from the historical shared stream to deterministic per-mob
// lanes. Track one mob on each side of the boundary so the golden records both
// the intended state divergence and the resulting shared RNG digest.
// ID-FRAGILE BY CONSTRUCTION, and it costs a review round every time nobody
// remembers: this scenario's facing / pos.x / pos.z / wanderTimer leaves are a
// pure function of the mob's ABSOLUTE entity id, because the culling path routes
// passive rolls through the private id-seeded lane (src/sim/mob/idle_rng.ts seeds
// on mob.id). So ANY change that adds a world-init entity ahead of these mobs (a
// merged packet, a release sync adding an NPC) shifts the id and moves four
// physics-looking leaves at once, which reads exactly like a determinism drift.
// The scenario also draws ZERO shared rng, so the draw digest cannot arbitrate.
// The recipe that settles it in two minutes, used at the Phase 11d farming
// absorb: build this scenario on the new tree, reassign the near mob's id back to
// its old value before driving, re-drive the same tick count, and compare the four
// leaves against the OLD golden. If they reproduce to 1e-6, the movement is the
// id shift and nothing else. (At 11d, forcing 972 back to 968 reproduced base's
// leaves exactly.) A real drift will not reproduce under that substitution.
function idleMobDistanceCulling(): Scenario {
  const seed = 20061;
  return {
    name: 'idle_mob_distance_culling',
    coverage: [
      'idleMobTickRadius equals the production PLAYER_INTEREST_DROP_RADIUS',
      'near idle ownerless mob advances inside the 100-yard boundary',
      'far idle ownerless mob remains frozen outside the 100-yard boundary',
      'culling-enabled passive idle rolls use deterministic per-mob RNG lanes',
    ],
    sampleEvery: 20,
    build: () =>
      new Sim({
        seed,
        playerClass: 'warrior',
        idleMobTickRadius: PLAYER_INTEREST_DROP_RADIUS,
      }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const player = sim.player as AnyEntity;
      teleport(sim, player, 0, -40);

      // Silence the authored world mobs so this scenario instruments only the
      // two explicit boundary probes. Their long dead timers are deterministic
      // and cannot re-enter the idle arm during the drive.
      for (const entity of sim.entities.values()) {
        if (entity.kind !== 'mob') continue;
        entity.dead = true;
        entity.hp = 0;
        entity.aiState = 'dead';
        entity.inCombat = false;
        entity.respawnTimer = 9999;
        entity.corpseTimer = 9999;
      }

      const near = spawnMob(sim, 'forest_wolf', 5, 0, terrainHeight(0, 10, seed), 10);
      const far = spawnMob(sim, 'forest_wolf', 5, 0, terrainHeight(0, 110, seed), 110);
      for (const mob of [near, far]) {
        mob.aiState = 'idle';
        mob.inCombat = false;
        mob.aggroTargetId = null;
        mob.wanderTarget = null;
        mob.wanderTimer = 0;
      }
      rec.notes.nearMobId = near.id;
      rec.notes.farMobId = far.id;
      rec.track(near.id, far.id);
      rec.snapshot('boundary-probes-ready');
      rec.tick(80);
      rec.snapshot('near-advanced-far-frozen');
    },
  };
}

// The respawnWindow random window (Grix the Tunnelking, the one shipped
// carrier): handleDeath's respawn resolution draws ONE shared-stream roll for a
// windowed template where every fixed-schedule death draws none
// (src/sim/respawn_policy.ts). Two kills pin two independent rolls in the draw
// digest, so a refactor that moves, drops, or duplicates the death-site roll
// turns this golden red rather than shipping silently.
function grixRespawnWindow(): Scenario {
  return {
    name: 'grix_respawn_window',
    coverage: [
      'respawnWindow: death -> resolveRespawnSeconds rolls rng.range(36, 72) x 25s base',
      'second kill after an in-place respawnMob rolls an independent window value',
    ],
    sampleEvery: 1,
    build: () => new Sim({ seed: 1016, playerClass: 'warrior', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const pid = sim.addPlayer('warrior', 'Spelunker');
      const player = sim.entities.get(pid) as AnyEntity;
      rec.track(pid);
      beef(player, 1_000_000);
      const grix = spawnMob(
        sim,
        'grix_the_tunnelking',
        7,
        player.pos.x + 2,
        player.pos.y,
        player.pos.z + 2,
      );
      rec.track(grix.id);
      lethal(sim, player, grix);
      rec.notes.firstRoll = grix.respawnTimer;
      rec.snapshot('first-kill');

      // The rolled wall clock is not the subject, the ROLL is: zero the timers
      // out-of-band (the mob_lifecycle idiom) and drive the corpse tick to the
      // in-place respawn, then kill the revived Grix for a second draw.
      grix.lootable = false;
      grix.corpseTimer = 0;
      grix.respawnTimer = 0;
      asHarness(sim).updateMob(grix); // respawnMob reuses the entity id
      rec.notes.respawned = !grix.dead;
      lethal(sim, player, grix);
      rec.notes.secondRoll = grix.respawnTimer;
      rec.snapshot('second-kill');
    },
  };
}

// Cat Form AUTO attacks, the arm druid_engines deliberately does not drive
// (it scripts specials only): the fixed 1.0s cat cadence swings against a
// bear-form control on the same staff swinging at HALF the weapon speed (the
// Groveheart rework pass 2 Bruin cadence, half damage per swing). The two
// lanes swing at different fixed cadences, so a regression in either swing
// timer or in the normalized mainhand roll moves this golden's draw digest,
// not just its state hashes.
function catFormAutoSwing(): Scenario {
  return {
    name: 'cat_form_auto_swing',
    coverage: [
      'class:druid (Wildfang cat + Bruin control)',
      'Cat Form fixed-cadence auto-attack: 1.0s swing timer, normalized mainhand weapon roll',
      'bear-form control swinging at half the equipped weapon speed on the same loadout',
    ],
    sampleEvery: 5,
    build: () => new Sim({ seed: 2931, playerClass: 'druid', noPlayer: true, autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim as AnySim;
      const catId = sim.addPlayer('druid', 'Pawtrace');
      const bearId = sim.addPlayer('druid', 'Bruintrace');
      for (const pid of [catId, bearId]) sim.setPlayerLevel(20, pid);
      sim.setSpec('feral', catId);
      sim.setSpec('feral', bearId);
      const cat = sim.entities.get(catId) as AnyEntity;
      const bear = sim.entities.get(bearId) as AnyEntity;
      teleport(sim, cat, -30, -45);
      teleport(sim, bear, 30, -45);
      beef(cat, 80000);
      beef(bear, 80000);
      const stage = (owner: AnyEntity): AnyEntity => {
        const m = spawnMob(sim, 'training_dummy', 1, owner.pos.x, owner.pos.y, owner.pos.z + 1.5);
        beef(m, 1_000_000);
        m.hostile = true;
        m.aiState = 'idle';
        rec.track(m.id);
        return m;
      };
      const catTarget = stage(cat);
      const bearTarget = stage(bear);
      sim.targetEntity(catTarget.id, catId);
      face(cat, catTarget);
      cat.resource = cat.maxResource;
      sim.castAbility('cat_form', catId);
      sim.targetEntity(bearTarget.id, bearId);
      face(bear, bearTarget);
      bear.resource = bear.maxResource;
      sim.castAbility('bear_form', bearId);
      rec.tick(10);
      sim.startAutoAttack(catId);
      sim.startAutoAttack(bearId);
      // 8 seconds of swings: ~8 cat swings vs ~2-3 staff-speed bear swings.
      for (let round = 0; round < 8; round++) {
        for (const [e, m] of [
          [cat, catTarget],
          [bear, bearTarget],
        ] as const) {
          face(e, m);
        }
        rec.tick(20);
      }
      rec.snapshot('after-swings');
      sim.stopAutoAttack(catId);
      sim.stopAutoAttack(bearId);
      rec.tick(10);
    },
  };
}

// Rift winning-clear payout: a dev-style rift run at an A-rank baseLevel driven
// through the REAL completion flow until the 1 Hz updateRiftInstances sweep
// claims the clear and addRiftClearGearLoot rolls the whole corpse ladder.
// rift_boss_floor cannot reach this: its hand-placed boss dies on floor 0, and
// the completion sweep only claims an instance whose CURRENT generated floor
// isBoss, so completeRiftClear (and every payout draw behind it) stayed outside
// the gate until this scenario (the phase 11 pattern draw landed with no golden
// moving, which is the blindness this closes). Each non-boss floor is cleared
// the fixture way (hand-killed trash, hand-solved puzzle), then the descent is
// walked through the real trigger; the boss floor kill lets the tick pre-pass
// stamp the death and the sweep pay the clear. Dev entry (no portal) wins the
// claim by design, so the payout runs without race scaffolding. Seed 4332 is
// chosen so the 8% pattern roll (draw 6) SUCCEEDS in-window: the golden pins
// not only every chance() position but the rng.int pick over the sorted
// RIFT_PATTERN_ITEM_IDS (pattern_forgefold_legguards on this seed). The boss is
// tracked, so the corpse loot (guaranteed heroic epic + the pattern + the
// A-rank coin bonus) is in the state digest, not just the draw digest.
//
// PARAMETERISED BY RANK at masterwrought Phase 11f, which CLOSES the residual
// the A-rank coverage line above used to record. The draw ladder is rank-gated
// (progression.ts numbers it 0 to 6), so one rank exercises only its own arms
// and three quarters of the ladder sat outside every golden. Phase 11f appends
// a NEW draw after draw 6 on the same winning B/A/S path, and appending into a
// stream no golden covers is exactly how a draw-order change ships unseen, so
// all four ranks are recorded FIRST, as this phase's first commit.
//
// baseLevel picks the rank through the shipped inverse map
// (RIFT_RANK_BASE_LEVEL: C 20, B 22, A 25, S 28), so the ranks here are derived
// from content rather than restated. The A row keeps the original scenario NAME
// and its original SEED, so its committed golden does not move for the rename.
// Each rank carries its OWN seed because the pattern draw is a 0.08 chance and
// a golden that pins the rng.int pick position is worth far more than one that
// records a miss: the B and S seeds were hunted for an in-window pattern hit
// (about 1 in 12 seeds). C needs no hunt because its arm RETURNS after draw 0
// and never reaches the pattern roll at all.
function riftClearRewards(baseLevel = 25, seed = 4332): Scenario {
  const rank = riftRankForBaseLevel(baseLevel);
  // Per-rank coverage: what each rank's arm actually reaches in the numbered
  // ladder, so a reader can see the four rows tile it between them.
  const ladder: Record<string, string> = {
    C: 'addRiftClearGearLoot on the C-RANK path: draw 0 only (the normal-pool rng.int pick plus RIFT_COIN_BONUS_C), then the arm RETURNS, so no epic, no mount and no pattern draw is reached; this is the pin that the C early-out really exits',
    B: 'addRiftClearGearLoot on the B-RANK path: draws 1, 5 and 6 in order (the RIFT_EPIC_CHANCE_B chance() call kept so the draw survives, the green mount tier, and the pattern roll, which SUCCEEDS on this seed so the rng.int pick position is pinned)',
    A: 'addRiftClearGearLoot on the A-RANK path: draws 2, 5, and 6 in order (the phase 11 pattern draw succeeds on this seed, pinning the pick position); the C/B/S-only arms are covered by the sibling rift_clear_rewards_c/_b/_s scenarios',
    S: 'addRiftClearGearLoot on the S-RANK path: draws 2, 3, 4 (one INDEPENDENT roll per id in RIFT_LEGENDARY_ITEM_IDS, in array order), 5 (the epic mount tier) and 6 in order, the widest arm of the ladder and the only one reaching the legendary rolls',
  };
  return {
    name: rank === 'A' ? 'rift_clear_rewards' : `rift_clear_rewards_${rank.toLowerCase()}`,
    coverage: [
      'completeRiftClear winning payout reached through the real 1 Hz updateRiftInstances sweep',
      ladder[rank],
      'openDescent + the walk-in descent trigger + spawnRiftFloor across all three floors',
      'openExit + rank coin bonus on the winning corpse (dev-entry claim, no race)',
    ],
    build: () => new Sim({ seed, playerClass: 'warrior', autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      sim.setPlayerLevel(20);
      const p = sim.player as AnyEntity;
      beef(p);
      p.gm = true; // survive floor hazards while the run is walked, auras still apply
      // Dev entry. First arg is the RIFT SEED (floor count derives 3..6 from
      // it via riftFloorCount; seed 3 yields 3 floors), second the baseLevel
      // (25 = A rank): changing the 3 changes the generated rift, not a
      // floor-count knob.
      sim.enterRift(3, baseLevel, sim.playerId);
      const inst = requireValue(
        sim.riftInstances.find((i) => i.partyKey !== null),
        'rift_clear_rewards instance',
      );
      rec.snapshot('entered');
      while (inst.floorIndex < inst.floorCount - 1) {
        // Clear the floor the fixture way (the rift_boss_floor idiom): trash
        // hand-killed, puzzle hand-solved, so the 1 Hz sweep opens the descent.
        for (const id of inst.mobIds) {
          if (id === inst.bossId) continue;
          const e = sim.entities.get(id);
          if (e) {
            e.hp = 0;
            e.dead = true;
          }
        }
        inst.litPylons = new Set(inst.pylonIds);
        inst.puzzleSolved = true;
        rec.tick(20); // guarantees exactly one 1 Hz sweep: openDescent runs
        const desc = requireEntity(
          sim,
          requireValue(inst.descentId, 'rift descent id'),
          'rift descent object',
        );
        teleport(sim, p, desc.pos.x, desc.pos.z);
        rec.tick(1); // updateRiftTriggers walks the descent: next floor spawns
        rec.snapshot(`descended-to-${inst.floorIndex}`);
      }
      // Boss floor: track the boss so the payout lands in the state digest,
      // then kill everything at once. The tick pre-pass stamps bossDiedAtTick,
      // and the next 1 Hz sweep runs completeRiftClear -> addRiftClearGearLoot
      // (the full draw ladder) -> openExit.
      const boss = requireEntity(sim, requireValue(inst.bossId, 'rift boss id'), 'rift floor boss');
      rec.track(boss.id);
      rec.notes.bossId = boss.id;
      for (const id of inst.mobIds) {
        const e = sim.entities.get(id);
        if (e) {
          e.hp = 0;
          e.dead = true;
          // The corpse window a REAL death stamps (combat/damage.ts). The
          // fixture kill has to stamp it too since the 2026-08-24 release:
          // updateMob now expires a DECAYED corpse's interactions
          // (expireDecayedCorpseInteractions over respawn_policy's
          // corpseHasDecayed), and a hand-killed body left at corpseTimer 0
          // reads as already decayed, so the payout's own corpse would go
          // unlootable inside the sweep window below.
          e.corpseTimer = CORPSE_DURATION;
        }
      }
      rec.tick(25); // covers the stamp tick plus one full sweep window
      rec.snapshot('clear-paid');
    },
  };
}

// The entity-aware open-world LOS policy must use real supported feet while
// continuing to reject an airborne source whose lifted ray clears ordinary
// cover. Both arms run in the shipping world seed so the positive arm uses the
// exact Eastbrook stall and the negative arm stays on the same deterministic
// collider set.
function supportedElevationLineOfSight(): Scenario {
  return {
    name: 'supported_elevation_line_of_sight',
    coverage: [
      'Eastbrook standable canopy supplies grounded player eye elevation for a completed heal',
      'Eastbrook standable canopy keeps a jumping target visible without granting jump height',
      'airborne player elevation is rejected behind ordinary open-world cover',
      'shared Sim cast entry point and completion LOS recheck',
    ],
    sampleEvery: 10,
    build: () => new Sim({ seed: WORLD_SEED, playerClass: 'priest', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const healerId = sim.addPlayer('priest', 'ElevatedHealer') as number;
      const allyId = sim.addPlayer('warrior', 'SightAlly') as number;
      const healer = requireEntity(sim, healerId, 'elevated healer');
      const ally = requireEntity(sim, allyId, 'line-of-sight ally');
      const stall = EASTBROOK_LAYOUT.market.stalls[0];
      const terrainY = groundHeight(stall.position.x, stall.position.z, WORLD_SEED);
      const canopyY = supportHeightAt(
        WORLD_SEED,
        stall.position.x,
        stall.position.z,
        PLAYER_BODY_RADIUS,
        terrainY + stall.height,
      );
      const place = (
        entity: AnyEntity,
        pos: { x: number; y: number; z: number },
        grounded: boolean,
      ): void => {
        entity.pos = { ...pos };
        entity.prevPos = { ...pos };
        entity.vx = 0;
        entity.vy = 0;
        entity.vz = 0;
        entity.onGround = grounded;
        entity.jumping = !grounded;
        entity.fallStartY = pos.y;
        sim.rebucket(entity);
      };

      place(healer, { x: stall.position.x, y: canopyY, z: stall.position.z }, true);
      place(
        ally,
        {
          x: stall.position.x,
          y: groundHeight(stall.position.x, stall.position.z + 8, WORLD_SEED),
          z: stall.position.z + 8,
        },
        true,
      );
      ally.hp = 1;
      healer.resource = healer.maxResource;
      healer.gcdRemaining = 0;
      sim.castAbilityOn('lesser_heal', allyId, healerId);
      rec.snapshot('supported-heal-start');
      rec.tick(40);
      rec.snapshot('supported-heal-complete');

      place(
        healer,
        {
          x: stall.position.x,
          y: groundHeight(stall.position.x, stall.position.z + 8, WORLD_SEED),
          z: stall.position.z + 8,
        },
        true,
      );
      place(ally, { x: stall.position.x, y: canopyY, z: stall.position.z }, true);
      ally.hp = 1;
      healer.resource = healer.maxResource;
      healer.gcdRemaining = 0;
      const allyMeta = sim.players.get(allyId);
      if (!allyMeta) throw new Error('missing line-of-sight ally metadata');
      allyMeta.moveInput.jump = true;
      rec.tick();
      allyMeta.moveInput.jump = false;
      sim.castAbilityOn('lesser_heal', allyId, healerId);
      rec.snapshot('canopy-jump-heal-start');
      rec.tick(40);
      rec.snapshot('canopy-jump-heal-complete');

      const from = { x: -224, z: 200 };
      const to = { x: -224, z: 224 };
      place(
        healer,
        {
          x: from.x,
          y: groundHeight(from.x, from.z, WORLD_SEED) + 3,
          z: from.z,
        },
        false,
      );
      place(ally, { x: to.x, y: groundHeight(to.x, to.z, WORLD_SEED), z: to.z }, true);
      ally.hp = 1;
      healer.resource = healer.maxResource;
      healer.gcdRemaining = 0;
      sim.castAbilityOn('lesser_heal', allyId, healerId);
      rec.snapshot('airborne-cover-denied');

      rec.notes.healerId = healerId;
      rec.notes.allyId = allyId;
    },
  };
}

// The Perfecting stage (Masterwrought phase 12): the apex rank walk through
// the REAL Sim.perfectItemAs delegate (src/sim/professions/perfecting.ts
// resolvePerfectingAttempt) in BOTH target shapes the ref discriminates: a
// BAGGED apex neck walked all the way to the Perfected stamp, and a WORN apex
// ring attempted twice in place. Exists because perfecting.ts is a NEW draw
// site on the shared stream (its header's contract: EXACTLY one ctx.rng draw
// per resolved attempt, ZERO on every deny arm) and nothing else in the suite
// reaches it (no parity scenario crafts an apex recipe either, so the
// craft-time head start is pinned only in tests/perfecting.test.ts).
//
// Written rng-INDEPENDENT: the bagged loop keeps attempting until the piece
// stamps Perfected, bounded well past the expected five attempts (four
// successes at 0.8), so whatever success/failure sequence the seed yields the
// walk completes and every resolved attempt costs exactly one draw. The
// coverage arm reads the ledger as arithmetic over the notices (draws equal
// advances plus fails) rather than a band literal; the pinned seed's actual
// sequence is what the golden records. Each staged denial is bracketed by a
// frame on either side, so the arm can pin it as a NO-OP on every sampled
// field (identical state digests), not merely as draw-free. Deliberately NO
// ticks (the professions_craft idiom): a resolved attempt is instant, so
// every draw in this trace is a perfecting draw and the ledger reads straight
// off the labelled frames.
const PERFECTING_BAGGED_APEX = 'wyrmfall_pendant'; // apex neck, jewelcrafting, no class gate
const PERFECTING_WORN_APEX = 'warhewn_signet'; // apex ring, jewelcrafting, no class gate
// The bagged walk's attempt bound. At four successes needed with a 0.8
// chance, twelve attempts fail to complete the walk about six times in a
// hundred thousand seeds; the recorded seed completes inside it (the coverage
// arm pins the stamp), and the bound is what keeps the drive rng-independent.
export const PERFECTING_WALK_ATTEMPT_CAP = 12;
// Materials for the cap plus the two worn attempts, so no resolved attempt
// can ever deny for want of a stack mid-walk; the materials denial at the end
// is staged by removing the ember stack outright.
const PERFECTING_WALK_STACK = PERFECTING_WALK_ATTEMPT_CAP + 2;
function perfectingWalk(seed = 1): Scenario {
  return {
    name: 'perfecting_walk',
    coverage: [
      'class:warrior (perfecter, level 20 for the derived apex equip gate; setPlayerLevel draws nothing)',
      'skill denial (jewelcrafting one under PERFECTING_SKILL_REQ): the dedicated skill line, ZERO draws, nothing consumed',
      'bagged walk (wyrmfall_pendant via { bag }): the first resolved attempt binds the copy (the R2 boundTo stamp + the bind notice); EVERY resolved attempt draws exactly once and spends one of each material',
      'fail-forward: a failed attempt emits the fail notice and leaves the rank untouched; the track advances only on an advance notice',
      'the Perfected stamp: perfecting deleted, perfected true, the R5 delta merged into rolled.stats (int 1 on the neck; a zero share is never written), the done notice',
      'post-stamp denial: a NAMELESS perfect_item on the Perfected copy routes to the phase 13 promotion ladder and refuses with the missing-name line, ZERO draws, nothing consumed',
      'worn attempts (warhewn_signet equipped through equipItem, via { slot }): two resolved attempts mutate the equipmentInstance copy in place, the bind notice, exactly two draws',
      'materials denial (the ember stack removed): the missing-materials line, ZERO draws',
      'noItem denial (a bag ref past the end of the bags): the unresolvable-ref line, ZERO draws',
      'not-apex denial (a held prismglass_setting): the not-masterwrought line above the material gate, ZERO draws',
      'lock-only shortfall (every material cell locked, raw counts intact): the DEDICATED locked line, not the missing-materials one, ZERO draws',
    ],
    build: () => new Sim({ seed, playerClass: 'warrior', autoEquip: false }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const pid = sim.playerId as number;
      const meta = sim.players.get(pid) as PlayerMeta;
      rec.notes.pid = pid;

      // Level 20 first: the apex equip gate is the DERIVED level-20
      // requirement (item_level_req.ts), and setPlayerLevel draws nothing, so
      // the ledger below starts from zero foreign draws. The grants are
      // ordinary draw-free hub lines.
      sim.setPlayerLevel(20, pid);
      sim.addItem(PERFECTING_BAGGED_APEX, 1, pid);
      sim.addItem(PERFECTING_WORN_APEX, 1, pid);
      for (const c of PERFECTING_ATTEMPT_COST) {
        sim.addItem(c.itemId, c.count * PERFECTING_WALK_STACK, pid);
      }
      // The bag ref names a CELL plus the item id seen there (item_copy_ref
      // discipline). Cells DO shift when a stack empties (removeUnlockedFromSlots
      // splices it out), but this drive's material stacks sit ABOVE the apex
      // cell and never empty inside the walk, so the index stays good; had it
      // shifted, the id pin would deny noItem rather than target another piece.
      const bagRef = {
        bag: meta.inventory.findIndex((s) => s.itemId === PERFECTING_BAGGED_APEX),
        itemId: PERFECTING_BAGGED_APEX,
      };
      if (bagRef.bag < 0) throw new Error('the bagged apex piece did not land in the bags');

      // Step 1: DENIAL, one skill point short. The ladder answers before the
      // material gates and before any draw; the staged frame right before it
      // is the denial's no-op baseline.
      meta.craftSkills.jewelcrafting = PERFECTING_SKILL_REQ - 1;
      rec.snapshot('perfect-staged');
      sim.perfectItemAs(pid, bagRef);
      rec.snapshot('perfect-denied-skill');

      // Step 2: the BAGGED walk to Perfected. Each resolved attempt is one
      // draw; the loop reads the stamp off the live copy so the drive never
      // assumes an outcome sequence.
      meta.craftSkills.jewelcrafting = PERFECTING_SKILL_REQ;
      let baggedAttempts = 0;
      while (
        baggedAttempts < PERFECTING_WALK_ATTEMPT_CAP &&
        meta.inventory[bagRef.bag]?.instance?.perfected !== true
      ) {
        sim.perfectItemAs(pid, bagRef);
        baggedAttempts++;
      }
      rec.notes.baggedAttempts = baggedAttempts;
      rec.snapshot('perfect-bagged-walked');

      // Step 3: the post-stamp DENIAL, zero draws, nothing consumed.
      sim.perfectItemAs(pid, bagRef);
      rec.snapshot('perfect-denied-perfected');

      // Step 4: the WORN shape. The ring equips through the ordinary resolver
      // (first free ring socket, ring1) and two attempts mutate the
      // equipmentInstance copy in place: two draws, whatever they roll (four
      // successes are needed, so the ring can never stamp here).
      sim.equipItem(PERFECTING_WORN_APEX, pid);
      sim.perfectItemAs(pid, { slot: 'ring1' });
      sim.perfectItemAs(pid, { slot: 'ring1' });
      rec.snapshot('perfect-worn-attempted');

      // Step 5: the materials DENIAL. Removing the whole ember stack (a
      // draw-free hub line) makes the next worn attempt a genuine shortfall;
      // the pre-strip count is stashed so the coverage arm can bill the ember
      // like the other two materials, and the stripped frame is the denial's
      // no-op baseline.
      rec.notes.emberBeforeStrip = sim.countItem('makers_ember', pid);
      sim.removeItem('makers_ember', sim.countItem('makers_ember', pid), pid);
      rec.snapshot('perfect-embers-stripped');
      sim.perfectItemAs(pid, { slot: 'ring1' });
      rec.snapshot('perfect-denied-materials');

      // Steps 6 to 8 (masterwrought Phase 18): the three deny arms the walk
      // used to leave to tests/perfecting.test.ts, staged the same bracketed
      // way as the three above so the gate pins each as draw-free AND
      // state-identical rather than merely draw-free. They are APPENDED, so
      // every frame recorded before this point is untouched by the addition.
      //
      // Step 6: the noItem denial. Presence-only ownership makes an
      // UNRESOLVABLE ref the only noItem arm, so the ref names a bag cell
      // past the end of the bags: baggedSlotAt answers nothing, the line
      // emits, and the ladder never reaches a draw.
      rec.snapshot('perfect-staged-noitem');
      sim.perfectItemAs(pid, {
        bag: meta.inventory.length + 5,
        itemId: PERFECTING_BAGGED_APEX,
      });
      rec.snapshot('perfect-denied-noitem');

      // Step 7: the NOT-APEX denial, one rung below noItem. The ref resolves
      // to a real held item that is simply not masterwrought (a Prismglass
      // Setting, still in the bags from the walk's own bill), so the arm
      // proves the def gate rather than the ref gate: same zero draws, and
      // the material stacks are untouched because this rung answers well
      // above the material gate.
      const settingCell = meta.inventory.findIndex((s) => s.itemId === 'prismglass_setting');
      if (settingCell < 0) throw new Error('the walk left no prismglass setting to deny on');
      rec.notes.notApexCell = settingCell;
      sim.perfectItemAs(pid, { bag: settingCell, itemId: 'prismglass_setting' });
      rec.snapshot('perfect-denied-notapex');

      // Step 8: the LOCK-ONLY shortfall, which has its own line precisely
      // because it is NOT a genuine shortfall. Put one ember back so the RAW
      // counts meet the whole bill again (a draw-free hub line), then lock
      // EVERY cell holding a material id through the real command entry: raw
      // counts pass, unlocked counts do not, so the ladder takes the
      // dedicated locked line instead of the missing-materials one it took
      // at step 5. Locking is staged BEFORE the bracket so the denial itself
      // is the only thing between the two frames.
      sim.addItem('makers_ember', 1, pid);
      const materialIds = new Set(PERFECTING_ATTEMPT_COST.map((c) => c.itemId));
      let lockedCells = 0;
      for (let i = 0; i < meta.inventory.length; i++) {
        const slot = meta.inventory[i];
        if (!slot.itemId || !materialIds.has(slot.itemId)) continue;
        sim.setItemLocked(slot.itemId, true, pid, i);
        lockedCells++;
      }
      rec.notes.lockedCells = lockedCells;
      rec.snapshot('perfect-materials-locked');
      sim.perfectItemAs(pid, { slot: 'ring1' });
      rec.snapshot('perfect-denied-locked');
    },
  };
}
// gravewyrm_sanctum is the five-man that reaches EVERY heroic arm at once, and
// it was picked by measuring the live tables rather than by name:
// HEROIC_DUNGEON_TUNING names korzul_the_gravewyrm its finalBossId at
// marksPerParticipant 1, HEROIC_BOSS_LOOT carries a korzul table (the two
// heroic-only gear groups plus the farm patterns), and korzul's BASE table is
// the only five-man one with heroic variants to swap (16 of them; hollow_crypt,
// the obvious first pick, has ZERO, so a scenario there would have claimed the
// heroicItem arm while never reaching it). Named here rather than inline so a
// re-pick is one edit.
export const HEROIC_FIVE_MAN_DUNGEON_ID = 'gravewyrm_sanctum';
export const HEROIC_FIVE_MAN_BOSS_ID = 'korzul_the_gravewyrm';
// A shared heroic five-man claim pins the combined equipment partition,
// per-participant marks and daily lockout. The v0.42.0 budget replaces the
// former base-gear swap plus two bonus epics with one equipment slot.
// Seed 4520 is retained from the original recording; only loot behavior changes.
function heroicFiveManClear(): Scenario {
  return {
    name: 'heroic_five_man_clear',
    coverage: [
      'a heroic FIVE-MAN claim: setDungeonDifficulty heroic + enterDungeon per member sharing one instance (instanceKeyFor), the five-man counterpart of the raid claim above',
      'rollLoot HEROIC arm on a five-man final boss: the base-table walk, then the appended HEROIC_BOSS_LOOT draws in the SAME call',
      'Normal-only base equipment skipped; one combined heroic partition preserves the existing base-variant and bespoke item tiers',
      'awardHeroicMarks on a five-man heroic kill: marksPerParticipant to every participant, plus the gravewyrm_sanctum:heroic daily lockout',
      'class:warrior',
    ],
    sampleEvery: 10,
    build: () => new Sim({ seed: 4520, playerClass: 'warrior', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const tankPid = sim.addPlayer('warrior', 'HeroicFiveTank') as number;
      sim.setPlayerLevel(MAX_LEVEL, tankPid);
      sim.setSpec('prot', tankPid);
      const partyPids: number[] = [tankPid];
      for (let i = 0; i < 4; i++) {
        const pid = sim.addPlayer('mage', `HeroicFiveDps${i}`) as number;
        sim.setPlayerLevel(MAX_LEVEL, pid);
        sim.partyInvite(pid, tankPid);
        sim.partyAccept(pid);
        partyPids.push(pid);
      }
      // The one line that makes this a heroic run. Set on the LEADER, whose
      // selection the claim reads; every member then walks the same door and
      // joins the one claim rather than each minting their own.
      sim.setDungeonDifficulty('heroic', tankPid);
      for (const pid of partyPids) sim.enterDungeon(HEROIC_FIVE_MAN_DUNGEON_ID, pid);
      const inst = requireValue(
        sim.instances.find(
          (i) => i.dungeonId === HEROIC_FIVE_MAN_DUNGEON_ID && i.difficulty === 'heroic',
        ),
        'parity scenario heroic five-man instance',
      );
      rec.notes.instanceMembers = [...inst.enteredBy].sort((a, b) => a - b);
      const boss = requireValue(
        [...sim.entities.values()].find(
          (e: AnyEntity) => e.kind === 'mob' && e.templateId === HEROIC_FIVE_MAN_BOSS_ID && !e.dead,
        ),
        'parity scenario heroic five-man boss',
      ) as AnyEntity;
      rec.track(boss.id);
      rec.notes.bossId = boss.id;
      rec.notes.tankPid = tankPid;
      rec.notes.partyPids = partyPids;

      // Stage the whole party inside PARTY_XP_RANGE of the boss, the raid
      // claim's reasoning exactly: handleDeath builds its participation
      // snapshot from the party members within that range, and the marks arm
      // pays that snapshot. Y is pinned to the boss's own floor because the
      // shared teleport helper snaps to OVERWORLD terrain, which drops an
      // instanced player into lethal falling damage.
      const stage = (e: AnyEntity, x: number, z: number) => {
        e.pos.x = x;
        e.pos.z = z;
        e.pos.y = boss.pos.y;
        e.prevPos = { ...e.pos };
        e.fallStartY = boss.pos.y;
        e.vy = 0;
        e.onGround = true;
        sim.rebucket(e);
      };
      const tank = sim.entities.get(tankPid) as AnyEntity;
      stage(tank, boss.pos.x, boss.pos.z - 6);
      const dps = partyPids
        .filter((pid) => pid !== tankPid)
        .map((pid) => sim.entities.get(pid) as AnyEntity);
      for (let i = 0; i < dps.length; i++) {
        stage(dps[i], boss.pos.x - 3 + i * 2, boss.pos.z - 12);
      }
      rec.snapshot('claimed');

      sim.dealDamage(tank, boss, boss.hp + 1000, false, 'physical', null, 'hit', true);
      rec.tick(1); // updateMob dead-branch -> handleDeath -> rollLoot + the marks award
      rec.snapshot('death');
    },
  };
}

// The FLASK aura path, golden-covered across hosts. Phase 04 considered a flask
// parity golden and DECLINED it on the maintenance cost every future release
// sync pays for a moved golden; Phase 18 reopened that, because the ordering
// rules the flask family carries are exactly what a golden is for. Each of the
// three keys on the Aura.flask MARKER rather than the item kind or the aura id
// (src/sim/items.ts), so an extraction can reorder the strip loop, the
// same-family replace and the downward refusal against each other while every
// scalar in tests/flask_consumables.test.ts still matches.
//
// The four beats drive the real useItem entry point and take NO ticks (the
// perfecting_walk idiom): a flask applies on the spot, so every frame here is
// a quaff's own result and the trace reads straight off the labelled frames.
// The scenario draws no rng at all, which is itself the point of recording it:
// a use path that STARTS drawing shows up in the draw digest immediately.
const FLASK_SAME_FAMILY_WEAKER_ID = 'elixir_of_the_serpent'; // buff_sta 12/900
const FLASK_ID = 'ironhusk_flask'; // buff_sta 13/1200, the same family, stronger
const FLASK_OTHER_FAMILY_ID = 'warboar_flask'; // buff_ap, a different family
const FLASK_SCENARIO_IDS = [FLASK_SAME_FAMILY_WEAKER_ID, FLASK_ID, FLASK_OTHER_FAMILY_ID] as const;
function flaskConsumables(): Scenario {
  return {
    name: 'flask_consumables',
    coverage: [
      'useItem on the elixir rung: the same-family aura applies (the quaff beat, and the thing the flask then replaces)',
      'UPWARD replace: the flask replaces the weaker same-family source in place, never stacking a second aura',
      'DOWNWARD refusal: the weaker source is refused while the flask is up, consuming nothing (a state no-op between bracketing frames)',
      'the ONE-FLASK strip: a flask of a DIFFERENT family sheds the standing flask, so exactly one flask-marked aura ever rides',
      'class:warrior',
    ],
    build: () => new Sim({ seed: 4522, playerClass: 'warrior', autoEquip: false }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const pid = sim.playerId as number;
      rec.notes.pid = pid;
      // Max level so nothing is refused for level, and the grants are ordinary
      // draw-free hub lines. TWO of each so the refusal beat is provable: a
      // refused quaff leaves its stack at two, where a silent consume would
      // leave one.
      sim.setPlayerLevel(MAX_LEVEL, pid);
      for (const itemId of FLASK_SCENARIO_IDS) sim.addItem(itemId, 2, pid);
      rec.notes.flaskIds = [...FLASK_SCENARIO_IDS];
      rec.snapshot('flasks-staged');

      // Beat 1: the QUAFF. The weaker same-family source goes up first, so the
      // replace beat below has something to replace.
      sim.useItem(FLASK_SAME_FAMILY_WEAKER_ID, pid);
      rec.snapshot('flask-elixir-up');

      // Beat 2: the UPWARD replace, in place: one aura of the family before,
      // one after, and it is the flask.
      sim.useItem(FLASK_ID, pid);
      rec.snapshot('flask-upgraded');

      // Beat 3: the DOWNWARD refusal. The weaker source is quaffed while the
      // flask is up: neither the aura nor the stack may move, which the
      // bracketing frames pin as a state no-op the way the perfecting walk
      // pins its denials.
      sim.useItem(FLASK_SAME_FAMILY_WEAKER_ID, pid);
      rec.snapshot('flask-downgrade-refused');

      // Beat 4: the ONE-FLASK strip. A flask of a DIFFERENT family sheds the
      // standing one outright, so the flask-marked count stays at one
      // whichever family is up: the rule that is NOT ordinary elixir
      // behavior, and the one a reordered strip loop would break.
      sim.useItem(FLASK_OTHER_FAMILY_ID, pid);
      rec.snapshot('flask-family-swapped');
    },
  };
}

function ignivarRaidTuning(): Scenario {
  return {
    name: 'ignivar_raid_tuning',
    coverage: [
      'Heroic Ignivar rotating-ray live damage and per-player pulse cooldown',
      'Last Inferno Brand target RNG and final-phase cadence',
      'automatic wipe reset for cooldowns of two minutes or longer',
      'class:warrior',
    ],
    sampleEvery: 1,
    build: () => new Sim({ seed: 1171, playerClass: 'warrior', devCommands: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      sim.setPlayerLevel(MAX_LEVEL, sim.player.id);
      sim.setDungeonDifficulty('heroic', sim.player.id);
      if (!enterDungeon(sim.ctx, IGNIVAR_RAID_ARENA_ID, sim.player.id, true)) {
        throw new Error('Ignivar parity raid entry failed');
      }
      const boss = [...sim.entities.values()].find(
        (entity) => entity.templateId === IGNIVAR_BOSS_ID && !entity.dead,
      );
      if (!boss) throw new Error('Ignivar parity boss did not spawn');
      const placeInRoom = (entity: Entity, x: number, z: number) => {
        entity.pos = { x, y: boss.pos.y, z };
        entity.prevPos = { ...entity.pos };
        entity.fallStartY = boss.pos.y;
        entity.vy = 0;
        entity.onGround = true;
        sim.rebucket(entity);
      };
      const roomPlayers = [sim.player];
      for (let index = 0; index < 3; index++) {
        const playerId = sim.addPlayer('mage', `IgnivarParity${index}`);
        sim.setPlayerLevel(MAX_LEVEL, playerId);
        const player = requireEntity(sim, playerId, `Ignivar parity player ${index}`);
        roomPlayers.push(player);
      }
      roomPlayers.forEach((player, index) => {
        player.maxHp = 1_000;
        player.hp = 1_000;
        placeInRoom(player, boss.pos.x + index * 2, boss.pos.z + 10);
      });
      boss.inCombat = true;
      boss.aiState = 'attack';
      boss.aggroTargetId = sim.player.id;
      boss.swingTimer = Number.POSITIVE_INFINITY;
      rec.track(boss.id);
      rec.tick(1);
      if (!boss.ignivar) throw new Error('Ignivar parity state did not initialize');
      const state = boss.ignivar;
      state.brandTimer = 999;
      state.forgeStrikeTimer = 999;
      state.frontalTimer = 999;
      state.skyfireTimer = 999;
      state.meteorTimer = 999;
      state.forgeWaveTimer = 999;
      state.soakTimer = 999;
      state.overlapTimer = 999;
      state.rotatingRaysTimer = 0;
      rec.tick(1);
      state.rotatingRaysWindupRemaining = 0;
      const firstFacing =
        state.rotatingRaysFacing +
        state.rotatingRaysDirection * IGNIVAR_ROTATING_RAYS_ANGULAR_SPEED * DT;
      placeInRoom(
        sim.player,
        boss.pos.x + Math.sin(firstFacing) * 15,
        boss.pos.z + Math.cos(firstFacing) * 15,
      );
      rec.tick(1);
      rec.notes.rayHpAfterHit = sim.player.hp;
      const adjacentFacing =
        state.rotatingRaysFacing +
        state.rotatingRaysDirection * IGNIVAR_ROTATING_RAYS_ANGULAR_SPEED * DT;
      placeInRoom(
        sim.player,
        boss.pos.x + Math.sin(adjacentFacing) * 15,
        boss.pos.z + Math.cos(adjacentFacing) * 15,
      );
      rec.tick(1);
      rec.notes.rayHpAfterAdjacentTick = sim.player.hp;
      rec.snapshot('rotating-rays');

      state.rotatingRaysWindupRemaining = 0;
      state.rotatingRaysActiveRemaining = 0;
      state.rotatingRaysTimer = 999;
      state.lastInfernoTriggered = true;
      state.lastInfernoRemaining = 999;
      state.brandTimer = DT;
      boss.castingAbility = null;
      boss.castRemaining = 0;
      boss.castTotal = 0;
      roomPlayers.forEach((player) => {
        player.auras = player.auras.filter((aura) => aura.id !== IGNIVAR_BRAND_AURA_ID);
      });
      rec.tick(1);
      rec.notes.brandedPlayerIds = roomPlayers
        .filter((player) => player.auras.some((aura) => aura.id === IGNIVAR_BRAND_AURA_ID))
        .map((player) => player.id);
      rec.notes.attemptParticipantIds = [...(state.attemptParticipantIds ?? [])];
      rec.snapshot('final-brands');

      const meta = requireValue(sim.meta(sim.player.id), 'Ignivar parity player metadata');
      const longAbility = requireValue(
        meta.known.find((ability) => ability.cooldown >= 120),
        'Ignivar parity long cooldown',
      );
      sim.player.cooldowns.set(longAbility.def.id, longAbility.cooldown);
      roomPlayers.forEach((player) => {
        player.dead = true;
        player.hp = 0;
      });
      rec.tick(1);
      rec.notes.longCooldownReset = !sim.player.cooldowns.has(longAbility.def.id);
      rec.notes.encounterReset = boss.ignivar === undefined;
      rec.snapshot('wipe-reset');
    },
  };
}

function varkhulRaidTuning(): Scenario {
  return {
    name: 'varkhul_raid_tuning',
    coverage: [
      'Varkhul pre-pull roster exclusion and real pull participant tracking',
      'Heroic Forgestorm live encounter damage',
      'automatic wipe cooldown reset limited to pull participants',
      'class:warrior',
    ],
    sampleEvery: 1,
    build: () => new Sim({ seed: 1172, playerClass: 'warrior', devCommands: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      sim.setPlayerLevel(MAX_LEVEL, sim.player.id);
      sim.setDungeonDifficulty('heroic', sim.player.id);
      const visitorMeta = requireValue(sim.meta(sim.player.id), 'Varkhul visitor metadata');
      const visitorLongAbility = requireValue(
        visitorMeta.known.find((ability) => ability.cooldown >= 120),
        'Varkhul visitor long cooldown',
      );
      sim.player.cooldowns.set(visitorLongAbility.def.id, visitorLongAbility.cooldown);
      if (!enterDungeon(sim.ctx, IGNIVAR_SECOND_WING_ID, sim.player.id, true)) {
        throw new Error('Varkhul parity raid entry failed');
      }
      const boss = [...sim.entities.values()].find(
        (entity) => entity.templateId === VARKHUL_BOSS_ID && !entity.dead,
      );
      if (!boss) throw new Error('Varkhul parity boss did not spawn');
      rec.track(boss.id);
      rec.tick(1);
      if (!boss.varkhul) throw new Error('Varkhul parity state did not initialize');
      rec.notes.prePullParticipantIds = [...(boss.varkhul.attemptParticipantIds ?? [])];
      rec.snapshot('pre-pull');

      const raiderId = sim.addPlayer('warrior', 'VarkhulParityRaider');
      sim.setPlayerLevel(MAX_LEVEL, raiderId);
      const raider = requireEntity(sim, raiderId, 'Varkhul parity raider');
      const raiderMeta = requireValue(sim.meta(raiderId), 'Varkhul raider metadata');
      const raiderLongAbility = requireValue(
        raiderMeta.known.find((ability) => ability.cooldown >= 120),
        'Varkhul raider long cooldown',
      );
      raider.cooldowns.set(raiderLongAbility.def.id, raiderLongAbility.cooldown);
      sim.player.pos = sim.ctx.groundPos(0, 0);
      sim.player.prevPos = { ...sim.player.pos };
      sim.rebucket(sim.player);
      raider.pos = { x: boss.pos.x, y: boss.pos.y, z: boss.pos.z + 2 };
      raider.prevPos = { ...raider.pos };
      raider.fallStartY = boss.pos.y;
      raider.onGround = true;
      sim.rebucket(raider);
      rec.tick(1);
      const state = requireValue(boss.varkhul, 'Varkhul parity pulled state');
      rec.notes.pullParticipantIds = [...(state.attemptParticipantIds ?? [])];

      state.engage.phase = 'done';
      state.makersBrandTimer = 999;
      state.frontalTimer = 999;
      state.cinderOrbsTimer = 999;
      state.sharedPyreTimer = 999;
      state.anvilTimer = 999;
      state.interceptBeamTimer = 999;
      state.forgestormTimer = DT;
      boss.swingTimer = Number.POSITIVE_INFINITY;
      raider.maxHp = 1_000;
      raider.hp = 1_000;
      rec.tick(1);
      raider.pos = { ...state.forgestormPoints[0] };
      raider.prevPos = { ...raider.pos };
      raider.fallStartY = raider.pos.y;
      raider.onGround = true;
      sim.rebucket(raider);
      state.forgestormWarningRemaining = DT;
      rec.tick(1);
      rec.notes.forgestormHpAfterImpact = raider.hp;
      rec.notes.forgestormDamageSeen = rec.allEvents.some(
        (event) => event.type === 'damage' && event.ability === VARKHUL_FORGESTORM_CAST_ID,
      );
      rec.snapshot('heroic-forgestorm');

      raider.dead = true;
      raider.hp = 0;
      rec.tick(1);
      rec.notes.visitorCooldownRetained = sim.player.cooldowns.has(visitorLongAbility.def.id);
      rec.notes.raiderCooldownReset = !raider.cooldowns.has(raiderLongAbility.def.id);
      rec.notes.encounterReset = boss.varkhul === undefined;
      rec.snapshot('wipe-reset');
    },
  };
}

function worldQuestLifecycle(): Scenario {
  return {
    name: 'world_quest_lifecycle',
    coverage: [
      'level-10 area auto-start state without an NPC accept/turn-in',
      'active -> progress -> completed world-quest event sequence',
      'delivery pickup -> public carried cargo -> wagon credit loop',
      'max-level XP, level-scaled copper, and item rewards',
      'three-day realm-reset rotation with a different deterministic selection',
    ],
    sampleEvery: 1,
    build: () => new Sim({ seed: 1180, playerClass: 'warrior', autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const meta = requireValue(sim.meta(sim.playerId), 'world-quest player metadata');
      sim.setPlayerLevel(MAX_LEVEL);
      sim.utcDay = '2026-08-31';
      sim.resetDay = '2026-08-31';

      const complete = (questId: keyof typeof WORLD_QUESTS_BY_ID, checkpoints = false): void => {
        const quest = WORLD_QUESTS_BY_ID[questId];
        teleport(sim, sim.player as AnyEntity, quest.area.x, quest.area.z);
        updateWorldQuests(sim.ctx, meta, sim.player);
        if (checkpoints) rec.snapshot(`${quest.id}-started`);
        if (quest.objective.type === 'gather') {
          const nodeType = quest.objective.nodeType;
          const nodes = GATHER_NODES.filter(
            (node) =>
              node.type === nodeType &&
              (node.pos.x - quest.area.x) ** 2 + (node.pos.z - quest.area.z) ** 2 <=
                quest.area.radius ** 2,
          );
          for (let count = 0; count < quest.count; count++) {
            onNodeGatheredForWorldQuests(
              sim.ctx,
              requireValue(nodes[count], `${quest.id} node`),
              meta,
            );
            if (checkpoints && count === 0) rec.snapshot(`${quest.id}-progress`);
          }
          if (checkpoints) rec.snapshot(`${quest.id}-completed`);
          return;
        }
        if (quest.objective.type === 'delivery') {
          const objective = quest.objective;
          const pickups = [...sim.entities.values()].filter(
            (entity) => entity.objectItemId === objective.pickupObjectItemId,
          );
          const destination = requireValue(
            [...sim.entities.values()].find(
              (entity) => entity.objectItemId === objective.deliveryObjectItemId,
            ),
            `${quest.id} destination`,
          );
          for (let count = 0; count < quest.count; count++) {
            const pickup = requireValue(pickups[count], `${quest.id} pickup ${count}`);
            teleport(sim, sim.player as AnyEntity, pickup.pos.x, pickup.pos.z);
            sim.pickUpObject(pickup.id);
            if (checkpoints && count === 0) rec.snapshot(`${quest.id}-carrying`);
            teleport(sim, sim.player as AnyEntity, destination.pos.x, destination.pos.z);
            sim.pickUpObject(destination.id);
            if (checkpoints && count === 0) rec.snapshot(`${quest.id}-progress`);
          }
          if (checkpoints) rec.snapshot(`${quest.id}-completed`);
          return;
        }
        if (quest.objective.type === 'match3') {
          const activationObjectItemId = quest.objective.activationObjectItemId;
          const activator = requireValue(
            [...sim.entities.values()].find(
              (entity) => entity.objectItemId === activationObjectItemId,
            ),
            `${quest.id} activator`,
          );
          teleport(sim, sim.player as AnyEntity, activator.pos.x, activator.pos.z);
          sim.pickUpObject(activator.id);
          const progress = requireValue(meta.worldQuestLog.get(quest.id), `${quest.id} progress`);
          const level = requireValue(
            resolveWorldQuestMatch3Level(quest, progress),
            `${quest.id} level`,
          );
          let board = [...(progress.match3Board ?? level.board)];
          let refillIndex = progress.match3RefillIndex ?? 0;
          for (let move = 0; move < level.maxMoves && progress.state === 'active'; move++) {
            let best:
              | {
                  from: number;
                  to: number;
                  result: ReturnType<typeof applyWorldQuestMatch3Move>;
                }
              | undefined;
            for (let from = 0; from < board.length; from++) {
              for (const to of [from + 1, from + level.columns]) {
                const result = applyWorldQuestMatch3Move(level, board, from, to, refillIndex);
                if (!result.accepted) continue;
                if (!best || result.cleared > best.result.cleared) best = { from, to, result };
              }
            }
            if (!best) break;
            sim.swapWorldQuestMatch3Tiles(quest.id, best.from, best.to);
            board = best.result.board;
            refillIndex = best.result.refillIndex;
          }
          if (progress.state !== 'completed') throw new Error(`${quest.id} did not complete`);
          if (checkpoints) rec.snapshot(`${quest.id}-completed`);
          return;
        }
        if (quest.objective.type !== 'kill') throw new Error(`${quest.id} is not auto-completable`);
        const targetMobId = quest.objective.targetMobId;
        const target = requireValue(
          [...sim.entities.values()].find(
            (entity) => entity.kind === 'mob' && entity.templateId === targetMobId,
          ),
          `${quest.id} target`,
        );
        teleport(sim, target as AnyEntity, quest.area.x, quest.area.z);
        onMobKilledForWorldQuests(sim.ctx, target, meta);
        if (checkpoints) rec.snapshot(`${quest.id}-progress`);
        for (let count = 1; count < quest.count; count++) {
          onMobKilledForWorldQuests(sim.ctx, target, meta);
        }
        if (checkpoints) rec.snapshot(`${quest.id}-completed`);
      };

      const xpBefore = meta.lifetimeXp;
      complete('wq_eastbrook_bandits', true);
      rec.notes.xpReward = meta.lifetimeXp - xpBefore;
      const copperBefore = meta.copper;
      complete('wq_mirefen_gravecallers');
      rec.notes.copperReward = meta.copper - copperBefore;
      const itemBefore = sim.countItem('rift_essence');
      complete('wq_palmreach_confections');
      rec.notes.itemReward = sim.countItem('rift_essence') - itemBefore;
      rec.notes.questProgress = meta.counters.questProgress;
      rec.notes.questsCompleted = meta.counters.questsCompleted;
      rec.notes.freightAuraId = WORLD_QUEST_DELIVERY_AURA_ID;
      rec.snapshot('all-reward-families');

      const firstCycle = meta.worldQuestCycle;
      sim.resetDay = '2026-09-01';
      updateWorldQuests(sim.ctx, meta, sim.player);
      rec.notes.sameCycleAfterOneDay = meta.worldQuestCycle === firstCycle;
      sim.resetDay = '2026-09-03';
      // Day 3 of the rotation: Thornpeak's pool is four deep since the round-2
      // zone hunts (stormcrag, kobolds, ogres, zealots), so the third day's
      // Thornpeak slot is the Wyrmcult zealots, not the Stormcrag elementals.
      const nextQuest = WORLD_QUESTS_BY_ID.wq_thornpeak_zealots;
      teleport(sim, sim.player as AnyEntity, nextQuest.area.x, nextQuest.area.z);
      updateWorldQuests(sim.ctx, meta, sim.player);
      rec.notes.rotationChanged = meta.worldQuestCycle !== firstCycle;
      rec.notes.rotatedQuestIds = [...meta.worldQuestLog.keys()];
      rec.snapshot('rotation-changed');
    },
  };
}

// The bind-on-pickup party-trade eligibility snapshot (PR #3791): a soulbound
// Crucible drop pins its kill-time trade group at roll time, so a member who
// leaves before distribution stays on the awarded copy.
function bopPartyTradeEligibility(): Scenario {
  return {
    name: 'bop_party_trade_eligibility',
    coverage: [
      'soulbound raid loot captures stable party-trade identity at roll time',
      'a leaving member remains eligible during delayed distribution',
      'class:warrior',
      'class:mage',
    ],
    sampleEvery: 1,
    build: () => new Sim({ seed: 1173, playerClass: 'warrior', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const aliceId = sim.addPlayer('warrior', 'AliceParity', { characterId: 101 });
      const bobId = sim.addPlayer('mage', 'BobParity', { characterId: 102 });
      const alice = requireValue(sim.meta(aliceId), 'BoP parity Alice metadata');
      const bob = requireValue(sim.meta(bobId), 'BoP parity Bob metadata');
      const mob = createMob(sim.nextId++, MOBS.ignivar_herald_of_the_last_flame, 20, {
        x: 20,
        y: terrainHeight(20, 22, sim.cfg.seed),
        z: 22,
      }) as AnyEntity;
      mob.lootRecipientIds = [aliceId, bobId];
      sim.addEntity(mob);
      rec.track(mob.id);

      rollLoot(sim.ctx, mob, alice, [alice, bob]);
      if (!mob.lootPartyTradeEligibility) {
        throw new Error('BoP parity seed did not roll a soulbound Ignivar drop');
      }
      rec.snapshot('loot-identity-captured');

      bob.leaving = true;
      const eligibility = killSnapshotEligibility(sim.ctx, mob);
      grantAwardedLootItem(sim.ctx, 'sigil_anvil_helmet', aliceId, eligibility);
      rec.notes.eligibleCharacterIds = eligibility.characterIds;
      rec.snapshot('leaver-remains-eligible');
    },
  };
}

// Mob casts and line of sight, with the walk round a wall (mob/cast_sight.ts,
// mob/chase_route.ts, mob/route_search.ts). A Gravecaller Adept in a claimed
// Hollow Crypt whose target stands dead behind the Ossuary Monument: its Grave
// Spark may not begin, so on its plan slot it searches a way round (the
// bounded search), walks the route and casts from where it sees. The target
// then steps to the far side of the monument and the caster goes round again.
// Everything the route keeps is on the sampled Adept (Entity.chaseRoute: the
// waypoints, the plan clock, the tries), so a reordered search, a moved plan
// slot or a changed budget turns this golden red.
//
// Two more legs pin the cast that FAILS. The target hides while a Grave Spark
// windup is committed: the windup runs out, nothing lands and nothing is drawn
// from the rng across its release tick. Then the Adept is lent its own Grave
// Bolt (a kit cast bar; heroic-only on its template, and this claim is
// normal) and its victim hides while the bar runs: the bar ends, nothing
// lands, and the cast is handed back.
const SIGHT_ROUTE_SPELL = 'Grave Spark';
const SIGHT_ROUTE_BAR = 'Grave Bolt';
function mobCastSightRoute(): Scenario {
  return {
    name: 'mob_cast_sight_route',
    coverage: [
      'a petSpell caster in spell range with no line of sight begins no cast (mob/cast_sight.ts casterSightBlocked on its staggered recheck)',
      'followChaseRoute for a caster with no sight line: the plan slot, searchRoute round a collider and the waypoint walk (mob/chase_route.ts, mob/route_search.ts)',
      'the cast resumes from the spot that sees the target, and a target that hides again is walked round again',
      'petSpellSightVerdict at the release tick: a committed windup whose target hid fails with no damage and no rng draw (mob/cast_sight.ts)',
      'the trash kit driver at the end of a bar: a Grave Bolt whose victim hid is dropped for sight and handed back (mob/trash_kit/driver.ts, kit_cast_sight.ts)',
    ],
    sampleEvery: 5,
    build: () => new Sim({ seed: 4471, playerClass: 'warrior', noPlayer: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      const pid = sim.addPlayer('warrior', 'Bonewall') as number;
      sim.setPlayerLevel(20, pid);
      const p = requireEntity(sim, pid, 'parity scenario sight-route player');
      sim.enterDungeon('hollow_crypt', pid);
      const inst = requireValue(
        sim.instances.find((i) => i.dungeonId === 'hollow_crypt' && i.partyKey !== null),
        'parity scenario sight-route instance',
      );
      // The placed crypt is cleared so the one engaged mob is the Adept and
      // every gate stands open. Morthen stays entombed: with him dead the
      // claim would raise his Knellwyrm into the scene.
      for (const id of inst.mobIds) {
        const e = sim.entities.get(id);
        if (e && !e.dead && e.templateId !== 'morthen') sim.ctx.handleDeath(e, p);
      }
      const o = instanceOrigin(DUNGEONS.hollow_crypt.index, inst.slot);
      // The Ossuary Monument (instance-local): a 5 yd pillar of bone.
      const monument = { x: o.x, z: o.z - 30 };
      const stand = (x: number, z: number) => {
        p.pos = sim.ctx.groundPos(x, z);
        p.prevPos = { ...p.pos };
        sim.rebucket(p);
      };
      const topUp = () => {
        p.maxHp = 1_000_000;
        p.hp = 1_000_000;
      };
      // North of the monument, dead behind it from the caster's spot.
      stand(monument.x, monument.z + 12);
      topUp();
      // One tick so the cleared claim's gates stand open to collision before
      // anything plans a way past them.
      rec.tick(1);
      const adept = createMob(
        sim.nextId++,
        MOBS.crypt_gravecaller_adept,
        MOBS.crypt_gravecaller_adept.minLevel,
        sim.ctx.groundPos(monument.x, monument.z - 14),
      ) as AnyEntity;
      adept.maxHp = 1_000_000;
      adept.hp = 1_000_000;
      sim.addEntity(adept);
      inst.mobIds.push(adept.id);
      adept.aggroTargetId = pid;
      adept.inCombat = true;
      adept.aiState = 'chase';
      adept.leashAnchor = { ...adept.pos };
      addThreat(adept, pid, 100);
      rec.track(adept.id);
      rec.notes.adeptId = adept.id;
      rec.notes.pid = pid;

      // Run one leg: count the route searches, the Sparks that landed, and any
      // Spark that landed on a tick that began with the target out of sight.
      const leg = (ticks: number) => {
        let plans = 0;
        let sparks = 0;
        let blind = 0;
        for (let i = 0; i < ticks; i++) {
          topUp();
          const hidden = !sim.ctx.hasLineOfSight(adept, p);
          const landed = rec
            .tick(1)
            .filter(
              (ev) =>
                ev.type === 'damage' && ev.targetId === pid && ev.ability === SIGHT_ROUTE_SPELL,
            ).length;
          plans += sim.mobScanCounters.routePlans;
          sparks += landed;
          if (hidden) blind += landed;
        }
        return { plans, sparks, blind, sees: sim.ctx.hasLineOfSight(adept, p) };
      };

      rec.notes.hiddenAtStart = !sim.ctx.hasLineOfSight(adept, p);
      rec.snapshot('target-hidden');
      rec.notes.first = leg(240);
      rec.snapshot('walked-into-sight');

      // The target steps to the far side of the monument from where the
      // caster now stands: out of sight again, the other way round.
      const hide = (): boolean => {
        const dx = monument.x - adept.pos.x;
        const dz = monument.z - adept.pos.z;
        const d = Math.hypot(dx, dz);
        stand(monument.x + (dx / d) * 12, monument.z + (dz / d) * 12);
        return !sim.ctx.hasLineOfSight(adept, p);
      };
      rec.notes.hiddenAgain = hide();
      rec.snapshot('target-hides-again');
      rec.notes.second = leg(240);
      rec.snapshot('walked-into-sight-again');

      // Ticks until `done`, at most `cap`; the damage events of `ability`
      // that landed on the player meanwhile. `each` runs before every tick
      // (the fizzle legs keep the player behind the monument with it, wherever
      // the caster walks).
      const until = (done: () => boolean, cap: number, ability: string, each?: () => void) => {
        let landed = 0;
        let thrown = 0;
        let ticks = 0;
        while (!done() && ticks < cap) {
          topUp();
          each?.();
          for (const ev of rec.tick(1)) {
            if (ev.type === 'damage' && ev.targetId === pid && ev.ability === ability) landed++;
            // The projectile cue is the first thing a cast that RESOLVES does,
            // before its resist roll: none thrown, nothing rolled.
            if (ev.type === 'spellfx' && ev.sourceId === adept.id && ev.fx === 'projectile')
              thrown++;
          }
          ticks++;
        }
        return { landed, thrown, ticks, done: done() };
      };

      // THE WINDUP THAT FAILS. No kit bars for this leg (an empty lent kit), so
      // the only cast in the room is the Spark and the only rng it could draw
      // is the Spark's own.
      adept.devTrashKit = {};
      const windup = until(() => adept.rangedWindupReleaseTick != null, 200, SIGHT_ROUTE_SPELL);
      const release = adept.rangedWindupReleaseTick ?? -1;
      const windupHidden = hide();
      rec.snapshot('windup-target-hides');
      const fizzle = until(() => sim.tickCount > release, 60, SIGHT_ROUTE_SPELL, hide);
      rec.notes.windup = {
        committed: windup.done,
        hidden: windupHidden,
        ranOut: fizzle.done,
        landed: fizzle.landed,
        thrown: fizzle.thrown,
        cleared: adept.rangedWindupReleaseTick == null,
      };
      rec.snapshot('windup-fizzled');

      // THE BAR THAT FAILS. The Adept's own Grave Bolt, lent without its
      // heroic-only mark; the caster walks round to see its target, begins the
      // bar, and the victim hides while it runs.
      const bolt = requireValue(
        MOBS.crypt_gravecaller_adept.trashKit?.bolt,
        'parity scenario sight-route Grave Bolt',
      );
      adept.devTrashKit = { bolt: { ...bolt, heroicOnly: false } };
      const casting = () => adept.castingAbility === bolt.castId;
      const bar = until(casting, 600, SIGHT_ROUTE_BAR);
      const barVictim = adept.castTargetId;
      const barHidden = hide();
      rec.snapshot('bar-target-hides');
      const ended = until(
        () => !casting(),
        Math.round(bolt.castTime / DT) + 20,
        SIGHT_ROUTE_BAR,
        hide,
      );
      rec.notes.bar = {
        begun: bar.done,
        victim: barVictim,
        hidden: barHidden,
        ended: ended.done,
        ranItsLength: ended.ticks,
        landed: ended.landed,
        timer: adept.trashKit?.timers.bolt ?? null,
      };
      rec.snapshot('bar-fizzled');
    },
  };
}

// Riftforged Band first-clear race: a NATURAL ranked portal run driven
// through the real race claim, so awardRiftFirstClearRewards
// (rift/riftforged_rewards.ts) runs from completeRiftClear's claimed-race arm.
// The rift_clear_rewards ladder above cannot reach it: dev entry never backs a
// RiftEvent, so its claim carries no event and the first-clear arm is skipped.
// Every floor mob here dies through dealDamage (lethal), not a dead-flag stamp,
// so handleDeath runs the REAL rollLoot, and inside a ranked run that is where
// rift_essence_drop.ts re-prices the essence entries: each trash kill rolls its
// one essence entry at RIFT_TRASH_ESSENCE_CHANCE[rank], and the theme boss's two
// entries roll at the rank's flat RIFT_BOSS_ESSENCE (chance 1 or 0, one draw
// each). The boss kill then lets the 1 Hz sweep claim the race and pay the
// corpse ladder followed by the first-clear reward: per-winner gem rolls, the
// one-draw transmute pattern partition, the vault-gear chance (plus its two
// rollHoardBossDrop draws on a hit) and the quality roll on the new slots.
// The portal comes from spawnNaturalRiftPortal, whose rank and rift seed roll
// on the portal's OWN sub-stream (portalRng), so the shared stream sees only
// the kills and the payout. The portal is pinned to The Galecrest at S rank
// (every gem row reachable, and immune to rank-weight retunes), and seed 247
// was HUNTED (seeds 1 to 247, after the rank-floor retune) for the first run
// that lands every other arm at once: a gem hit on an S-only row (an _sss
// gem), the pattern partition AND the vault-gear chance both hitting (so the
// golden pins the pattern pick and the two rollHoardBossDrop draws, not only
// misses), and at least one trash corpse dropping essence at the S chance.
// The winner, the boss and every killed floor mob are sampled, so the
// essence outcomes and the delivered rewards sit in the state digest beside
// the draw digest.
const RIFT_FIRST_CLEAR_RACE_SEED = 247;
function riftFirstClearRace(seed = RIFT_FIRST_CLEAR_RACE_SEED): Scenario {
  return {
    name: 'rift_first_clear_race',
    coverage: [
      'natural ranked portal entry (spawnNaturalRiftPortal + enterRift with the portal)',
      'real rollLoot on every floor kill with rift_essence_drop rank-priced essence chances (trash and theme boss)',
      'completeRiftClear race-claim arm: awardRiftFirstClearRewards after addRiftClearGearLoot',
      'first-clear draws: per-winner gem ladder, transmute pattern next(), vault-gear chance + rollHoardBossDrop, enemy quality roll',
      'first-clear delivery: rank essence straight into the winner bags',
    ],
    build: () => new Sim({ seed, playerClass: 'warrior', autoEquip: true }),
    drive(rec: Recorder) {
      const sim = rec.sim;
      sim.setPlayerLevel(20);
      const p = sim.player as AnyEntity;
      beef(p);
      p.gm = true; // survive floor hazards while the run is walked, auras still apply
      // Zone and rank pinned, so retuning the natural rank weights or the
      // eligible-zone list can never move this scenario off its S portal.
      if (!spawnNaturalRiftPortal(sim.ctx, 0, { zoneId: 'galecrest', tier: 'S' })) {
        throw new Error('rift_first_clear_race: no portal');
      }
      const portalInfo = requireValue(sim.naturalRiftPortals[0], 'natural rift portal');
      const portal = requireEntity(sim, portalInfo.id, 'natural rift portal entity');
      sim.enterRift(
        requireValue(portal.riftSeed, 'portal rift seed'),
        requireValue(portal.riftBaseLevel, 'portal base level'),
        sim.playerId,
        undefined,
        portal,
      );
      const inst = requireValue(
        sim.riftInstances.find((i) => i.partyKey !== null),
        'rift_first_clear_race instance',
      );
      const event = requireValue(
        sim.riftEvents.find((candidate) => candidate.eventId === inst.eventId),
        'rift_first_clear_race event',
      );
      rec.notes.tier = event.tier;
      rec.notes.eventId = event.eventId;
      const killed: { id: number; templateId: string; chances: readonly number[] | null }[] = [];
      // Kill every listed floor mob through the real death path. The ranked
      // chances are read BEFORE the kill (the lookup keys on inst.mobIds), so
      // the coverage test can prove rollLoot saw a re-priced entry.
      const killFloor = (skipBoss: boolean): void => {
        for (const id of [...inst.mobIds]) {
          if (skipBoss && id === inst.bossId) continue;
          const mob = sim.entities.get(id) as AnyEntity | undefined;
          if (!mob || mob.dead) continue;
          killed.push({
            id,
            templateId: mob.templateId,
            chances: riftRankedEssenceChances(sim.ctx, mob),
          });
          rec.track(id);
          lethal(sim, p, mob);
        }
      };
      rec.snapshot('entered');
      while (inst.floorIndex < inst.floorCount - 1) {
        killFloor(true);
        rec.snapshot(`floor-${inst.floorIndex}-killed`);
        inst.litPylons = new Set(inst.pylonIds);
        inst.puzzleSolved = true;
        rec.tick(20); // guarantees exactly one 1 Hz sweep: openDescent runs
        const desc = requireEntity(
          sim,
          requireValue(inst.descentId, 'rift descent id'),
          'rift descent object',
        );
        teleport(sim, p, desc.pos.x, desc.pos.z);
        rec.tick(1); // updateRiftTriggers walks the descent: next floor spawns
        rec.snapshot(`descended-to-${inst.floorIndex}`);
      }
      const bossId = requireValue(inst.bossId, 'rift boss id');
      rec.notes.bossId = bossId;
      killFloor(false);
      rec.snapshot('boss-killed');
      const boss = requireEntity(sim, bossId, 'rift floor boss');
      rec.notes.bossCorpseEssence = (boss.loot?.items ?? [])
        .filter((item) => item.itemId === RIFT_ESSENCE_ITEM_ID)
        .reduce((sum, item) => sum + item.count, 0);
      rec.notes.bossCorpseItemsBeforeClear = (boss.loot?.items ?? []).length;
      rec.notes.killed = killed;
      rec.tick(25); // covers the stamp tick plus one full sweep window: the race claim pays
      rec.snapshot('first-clear-paid');
    },
  };
}

export const SCENARIOS: Scenario[] = [
  soloWarrior(),
  soloMage(),
  frostProcOrb(),
  soloRogue(),
  affixMob(),
  mobSwingAffixes(),
  hunterPet(),
  warlockPet(),
  petAi(),
  petCommands(),
  paladinConsecration(),
  arena1v1(),
  cardDuel(),
  fiesta(),
  fiestaPowerups(),
  duelToWinner(),
  arena2v2Wipe(),
  delveLockpick(),
  delveLockpickTriesExhausted(),
  drownedLitany(),
  partyLoot(),
  partyRaid(),
  l1LootDistribution(),
  masterLoot(),
  entityRoster(),
  delveDeath(),
  fiestaMidcastKill(),
  multiClassFrenzy(),
  mobTargeting(),
  delveCompanion(),
  questKillCredit(),
  questCollectTurnIn(),
  questLinkAbandon(),
  talentsProgression(),
  warriorRowCapstones(),
  multiClassHeal(),
  mobLocomotion(),
  delveProgression(),
  dungeonInstances(),
  dungeonRaidLockout(),
  nythraxisFullPull(),
  c3AuraRunner(),
  c4aCastingLifecycle(),
  mobLifecycle(),
  targetingMarkers(),
  c4bEffectDispatch(),
  hitRatingHeroic(false),
  hitRatingHeroic(true),
  c5AutoAttack(),
  marketRoundTrip(),
  inventoryVendor(),
  bankRoundTrip(),
  g1bXpPrestige(),
  playerTrade(),
  chatSocial(),
  professionsCraft(),
  professionsGather(),
  shamanEngines(),
  druidEngines(),
  priestCodex(),
  professionsGatherFine(),
  professionsFishingSession(),
  professionsToolEffectSlot(),
  idleMobDistanceCulling(),
  professionsFarmingSession(),
  riftBossFloor(),
  grixRespawnWindow(),
  catFormAutoSwing(),
  riftClearRewards(),
  // The three sibling ranks (masterwrought Phase 11f, closing the residual the
  // A row used to record). Seeds: C keeps 4332 because its arm returns after
  // draw 0 and has no chance() to land in-window; B 4353 and S 4333 were HUNTED
  // for an in-window pattern hit on draw 6, so all three of the ranks that
  // reach that draw pin the rng.int pick position rather than recording a miss.
  // The hunt measured 3 B hits and 4 S hits in 40 consecutive seeds, which is
  // the 0.08 rate showing up where it should.
  riftClearRewards(20, 4332),
  riftClearRewards(22, 4353),
  riftClearRewards(28, 4333),
  // The heroic claim on the raid boss (masterwrought Phase 11f, closing the
  // sibling residual the base table's own append comment records). Appended
  // last, so it lands in the final shard automatically like every other
  // addition; SHARD_BOUNDS ends at SCENARIOS.length and needs no edit.
  nythraxisHeroicClaim(),
  // Appended, not filed beside bankRoundTrip: run_scenarios.ts tiles the gate
  // into contiguous slices whose last bound is SCENARIOS.length, so a scenario
  // added at the END lands in the final shard without moving any other
  // scenario between shards.
  bankMaterialsSatchel(),
  // Appended on the same rule (Bank Storage phase 07).
  bankSocketRoundTrip(),
  // The release's own append, kept at the END for the same tiling rule; both
  // arms of the v0.40.0 sync appended, so both land in the final shard.
  supportedElevationLineOfSight(),
  // The Perfecting stage (masterwrought Phase 12). Appended last, so it lands
  // in the final shard automatically; SHARD_BOUNDS needs no edit.
  perfectingWalk(),
  ignivarRaidTuning(),
  varkhulRaidTuning(),
  // masterwrought Phase 18, both appended for the same tiling rule the
  // comments above state: SHARD_BOUNDS ends at SCENARIOS.length, so an
  // addition at the END lands in the final shard and moves no other scenario
  // between shards.
  heroicFiveManClear(),
  flaskConsumables(),
  worldQuestLifecycle(),
  bopPartyTradeEligibility(),
  // Appended on the same tiling rule: it lands in the final shard.
  mobCastSightRoute(),
  // The Riftforged Band first-clear race (natural portal, real kills, race
  // claim). Appended on the same tiling rule: it lands in the final shard.
  riftFirstClearRace(),
];
