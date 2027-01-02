import { describe, expect, it } from 'vitest';
import { nextRaidResetMs } from '../server/raid_reset';
import { visualKeyFor } from '../src/render/characters/manifest';
import { dungeonDaisHasRaisedPlatform } from '../src/render/dungeon';
import { isBlocked } from '../src/sim/colliders';
import { FARM_CROPS } from '../src/sim/content/farm_crops';
import { NYTHRAXIS_RELOCATED_ITEM_IDS } from '../src/sim/content/nythraxis_loot';
import { FARM_RECIPES } from '../src/sim/content/recipes';
import { BUILTIN_WORLD, DUNGEONS, ITEMS, instanceOrigin, MOBS } from '../src/sim/data';
import { NYTHRAXIS_LAYOUT } from '../src/sim/dungeon_layout';
import {
  initNythraxisEncounter,
  nythraxisGravebreakerOnMobSwing,
  resetNythraxisEncounter,
  spawnNythraxisAdds,
} from '../src/sim/encounters/nythraxis';
import { isShieldItem } from '../src/sim/equipment_rules';
import { freeInstance } from '../src/sim/instances/dungeons';
import { expectedStatBudget, itemLevel, primaryStatSum } from '../src/sim/item_level';
import { holdsClaimLockout } from '../src/sim/loot/locked_helper_loot';
import { Sim } from '../src/sim/sim';
import {
  type Aura,
  armorReduction,
  dist2d,
  type Entity,
  NYTHRAXIS_ADDS_ENABLED,
  type WorldContent,
} from '../src/sim/types';
import { groundHeight } from '../src/sim/world';

// The two rollGroups APPENDED to the raid base table since it shipped, in
// append order. Named once so the sweeps below read as "the base walk, then
// each appended block" instead of repeating string literals, and so the next
// appended channel extends one list rather than four assertions.
const APPENDED_GROUPS = { apex: 'nythraxis_patterns', farm: 'nythraxis_farm' } as const;

// The raid assertions run inside the Nythraxis instance band (x > 3000): the
// boss, adds, Aldric, and wardstones are all spawned by the encounter/dungeon
// code from the global registries, never from the overworld placements. So
// spawning every ambient realm mob only makes each tick scan unrelated
// overworld AI (the fiesta/arena subsystem-world precedent).
const NYTHRAXIS_TEST_WORLD: WorldContent = {
  ...BUILTIN_WORLD,
  camps: [],
  npcs: {},
  groundObjects: [],
};

type TickEvent = ReturnType<Sim['tick']>[number];
type TimedEvent = { at: number; event: TickEvent };
type TimedChatEvent = { at: number; event: Extract<TickEvent, { type: 'chat' }> };
type TimedDamageEvent = { at: number; event: Extract<TickEvent, { type: 'damage' }> };
type TimedSpellFxEvent = { at: number; event: Extract<TickEvent, { type: 'spellfx' }> };
type DamageEvent = Extract<TickEvent, { type: 'damage' }>;

function isTimedChatEvent(row: TimedEvent): row is TimedChatEvent {
  return row.event.type === 'chat';
}

function isTimedDamageEvent(row: TimedEvent): row is TimedDamageEvent {
  return row.event.type === 'damage';
}

function isTimedSpellFxEvent(row: TimedEvent): row is TimedSpellFxEvent {
  return row.event.type === 'spellfx';
}

function isDamageEvent(event: TickEvent): event is DamageEvent {
  return event.type === 'damage';
}

function makeWorld(lockoutNowMs?: () => number, raidResetMs?: (nowMs: number) => number) {
  return new Sim({
    seed: 42,
    playerClass: 'warrior',
    noPlayer: true,
    lockoutNowMs,
    raidResetMs,
    world: NYTHRAXIS_TEST_WORLD,
  });
}

function teleport(sim: Sim, pid: number, x: number, z: number) {
  const e = sim.entities.get(pid)!;
  e.pos.x = x;
  e.pos.z = z;
  e.pos.y = groundHeight(x, z, sim.cfg.seed);
  e.prevPos = { ...e.pos };
}

function rebucket(sim: Sim, e: Entity) {
  (sim as unknown as { rebucket(e: Entity): void }).rebucket(e);
}

function attune(sim: Sim, pid: number) {
  sim.players.get(pid)!.questsDone.add('q_nythraxis_bound_guardian');
}

function formRaid(sim: Sim, leaderPid: number) {
  while ((sim.partyOf(leaderPid)?.members.length ?? 1) < 5) {
    const pid = sim.addPlayer('priest', `RaidFill${sim.players.size}`);
    sim.partyInvite(pid, leaderPid);
    sim.partyAccept(pid);
  }
  sim.convertPartyToRaid(leaderPid);
}

function enterRaid(sim: Sim, pid: number) {
  attune(sim, pid);
  formRaid(sim, pid);
  sim.enterDungeon('nythraxis_boss_arena', pid);
  const p = sim.entities.get(pid)!;
  return instanceOrigin(DUNGEONS.nythraxis_boss_arena.index, sim.instanceSlotAt(p.pos)!);
}

function mob(sim: Sim, templateId: string): Entity {
  const found = [...sim.entities.values()].find(
    (e) => e.kind === 'mob' && e.templateId === templateId && !e.dead,
  );
  expect(found).toBeTruthy();
  return found!;
}

function objects(sim: Sim, itemId: string, near?: { x: number; z: number }): Entity[] {
  return [...sim.entities.values()].filter(
    (e) =>
      e.kind === 'object' &&
      e.objectItemId === itemId &&
      (!near || dist2d(e.pos, { x: near.x, y: 0, z: near.z }) < 140),
  );
}

function deathlessChannelObjects(sim: Sim, near: { x: number; z: number }): Entity[] {
  return objects(sim, 'bastion_ward_stone', near).sort((a, b) => a.id - b.id);
}

function engage(boss: Entity, tank: Entity) {
  boss.inCombat = true;
  boss.aiState = 'attack';
  boss.aggroTargetId = tank.id;
  boss.threat.set(tank.id, 1000);
}

// The mechanics redo added Dread Curse on both difficulties, Bone Spike, and
// Grave Eruption (src/sim/encounters/nythraxis.ts). These legacy scenarios run
// a lone tank whom the percentage mechanics would impale or burn down mid
// measurement, so every test that is not about them parks their cadences.
// Their own coverage lives in tests/nythraxis_bone_spike.test.ts,
// tests/nythraxis_grave_eruption.test.ts, and tests/nythraxis_encounter.test.ts.
const QUIET_REDO_MECHANICS = {
  dreadCurseTimer: 999,
  boneSpikeTimer: 999,
  eruptionTimer: 999,
} as const;

function quietRedoMechanics(boss: Entity): void {
  Object.assign(initNythraxisEncounter(boss), QUIET_REDO_MECHANICS);
}

function tickSeconds(sim: Sim, seconds: number) {
  for (let i = 0; i < seconds * 20; i++) sim.tick();
}

function summonImp(sim: Sim, pid: number): Entity {
  sim.setPlayerLevel(20, pid);
  const owner = sim.entities.get(pid)!;
  const pet = (
    sim as unknown as {
      createDemonPet(owner: Entity, mobId: string, emit?: boolean): Entity | null;
    }
  ).createDemonPet(owner, 'emberkin', false);
  if (!pet) throw new Error('expected warlock imp');
  return pet;
}

function collectEventsForSeconds(sim: Sim, seconds: number): TimedEvent[] {
  const rows: TimedEvent[] = [];
  for (let i = 0; i < seconds * 20; i++) {
    const events = sim.tick();
    const at = (sim as unknown as { time: number }).time;
    for (const event of events) rows.push({ at, event });
  }
  return rows;
}

function killMob(sim: Sim, mob: Entity, killer: Entity) {
  (
    sim as unknown as {
      dealDamage(
        source: Entity,
        target: Entity,
        amount: number,
        crit: boolean,
        school: string,
        ability: string | null,
        kind: 'hit',
        noRage?: boolean,
      ): void;
    }
  ).dealDamage(killer, mob, mob.hp, false, 'physical', null, 'hit', true);
}

function applyExternalAura(
  sim: Sim,
  target: Entity,
  sourceId: number,
  aura: Omit<Aura, 'sourceId'>,
) {
  (sim as unknown as { applyAura(target: Entity, aura: Aura): void }).applyAura(target, {
    ...aura,
    sourceId,
  });
}

describe('Nythraxis raid encounter', () => {
  it('registers the Abandoned Crypt as a 10-player dark raid instance', () => {
    const crypt = DUNGEONS.nythraxis_crypt;
    const dungeon = DUNGEONS.nythraxis_boss_arena;
    expect(crypt.interior).toBe('crypt');
    expect(
      crypt.objects?.some(
        (o) =>
          o.templateId === 'dungeon_door' && o.dungeonId === 'nythraxis_boss_arena' && o.z >= 109,
      ),
    ).toBe(true);
    // The crypt's interactables are the three attunement relics that summon the
    // guardian undead. The Royal Graves belong to the overworld q_nythraxis_graves
    // quest (ZONE3_OBJECTS) — they must not be duplicated inside the crypt.
    expect(crypt.objects?.map((o) => o.itemId)).toEqual(
      expect.arrayContaining(['captains_crest', 'priests_sigil', 'royal_seal']),
    );
    expect(crypt.objects?.some((o) => o.itemId.startsWith('grave_'))).toBe(false);
    expect(dungeon.interior).toBe('nythraxis');
    expect(dungeon.suggestedPlayers).toBe(10);
    expect(dungeon.spawns).toEqual([{ mobId: 'nythraxis_scourge_of_thornpeak', x: 0, z: 96 }]);
    // One hall, about 100 yd wide by 100 deep, the boss dais at z 96 with 20 yd behind it.
    expect(NYTHRAXIS_LAYOUT).toMatchObject({ zMin: 16, zMax: 116, wallX: 51, floorHalfX: 50 });
    expect(MOBS.nythraxis_scourge_of_thornpeak.boss).toBe(true);
    expect(MOBS.nythraxis_scourge_of_thornpeak.ccImmune).toBe(true);
    expect(MOBS.nythraxis_scourge_of_thornpeak.moveSpeed).toBe(10.5);
    // 70% of the pre-redo 54 / 11.4 swing (first playtest, 2026-09-04).
    expect(MOBS.nythraxis_scourge_of_thornpeak.dmgBase).toBeCloseTo(37.8);
    expect(MOBS.nythraxis_scourge_of_thornpeak.dmgPerLevel).toBeCloseTo(7.98);
    expect(MOBS.nythraxis_skeleton_warrior.dmgBase).toBeCloseTo(26);
    expect(MOBS.nythraxis_skeleton_warrior.dmgPerLevel).toBeCloseTo(5.6);
    expect(MOBS.nythraxis_heroic_warrior_add).toMatchObject({
      family: 'undead',
      elite: true,
      ccImmune: true,
      minLevel: 20,
      maxLevel: 20,
      dmgBase: 26,
      dmgPerLevel: 5.6,
    });
    // Malric: CC-able (must be stunned/silenced to break his heal channel), squishy,
    // and channels an escalating heal on the boss instead of a shield.
    expect(MOBS.nythraxis_heroic_priest_add).toMatchObject({
      family: 'undead',
      elite: true,
      ccImmune: false,
      minLevel: 20,
      maxLevel: 20,
      channelHeal: expect.objectContaining({
        every: 4,
        baseHeal: 320,
        rampAdd: 240,
        maxHeal: 1440,
      }),
    });
    expect(MOBS.nythraxis_heroic_priest_add.wardAllies).toBeUndefined();
    // Voss: untauntable but CC-able, medium damage, low health.
    expect(MOBS.nythraxis_heroic_rogue_add).toMatchObject({
      family: 'undead',
      elite: true,
      ccImmune: false,
      minLevel: 20,
      maxLevel: 20,
      ignoreTaunt: true,
      dmgBase: 16,
    });

    const sim = makeWorld();
    const pid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, pid);
    expect(sim.entities.get(pid)!.pos.x).toBeGreaterThan(3000);
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    // Normal-raid retune (NORMAL_DUNGEON_TUNING): doubled health (was 60000).
    // Boss-only melee retune (2026-09-07): raw swing ~90% of normal Ignivar's
    // own boss (286..446, unmultiplied).
    expect(boss.maxHp).toBe(120000);
    expect(boss.weapon.min).toBe(257);
    expect(boss.weapon.max).toBe(402);
    expect(visualKeyFor(boss)).toBe('skel_golem');
    expect(
      visualKeyFor({ kind: 'mob', templateId: 'nythraxis_heroic_warrior_add' } as Entity),
    ).toBe('skel_warrior');
    expect(visualKeyFor({ kind: 'mob', templateId: 'nythraxis_heroic_priest_add' } as Entity)).toBe(
      'skel_necromancer',
    );
    expect(visualKeyFor({ kind: 'mob', templateId: 'nythraxis_heroic_rogue_add' } as Entity)).toBe(
      'skel_rogue',
    );
    expect(boss.scale).toBeGreaterThanOrEqual(3);
    expect(boss.facing).toBe(Math.PI);
    const wards = objects(sim, 'bastion_ward_stone', origin);
    const pillars = objects(sim, 'soulshard_pillar', origin);
    expect(wards).toHaveLength(3);
    expect(
      wards
        .map((w) => ({ x: Math.round(w.pos.x - origin.x), z: Math.round(w.pos.z - origin.z) }))
        .sort((a, b) => a.x - b.x),
    ).toEqual([
      { x: -30, z: 74 },
      { x: 0, z: 62 },
      { x: 30, z: 74 },
    ]);
    expect(pillars).toHaveLength(0);
    expect(isBlocked(sim.cfg.seed, origin.x + 0, origin.z + 96)).toBe(false);
    expect(isBlocked(sim.cfg.seed, origin.x + 10, origin.z + 82)).toBe(false);
    expect(isBlocked(sim.cfg.seed, origin.x + 51, origin.z + 82)).toBe(true);
    expect(dungeonDaisHasRaisedPlatform('nythraxis')).toBe(false);
    expect(dungeonDaisHasRaisedPlatform('crypt')).toBe(true);
  });

  it('blocks attuned solo players from the Nythraxis arena until they are in a raid group', () => {
    const sim = makeWorld();
    const pid = sim.addPlayer('warrior', 'Solo');
    attune(sim, pid);
    const before = { ...sim.entities.get(pid)!.pos };

    sim.enterDungeon('nythraxis_boss_arena', pid);

    expect(dist2d(sim.entities.get(pid)!.pos, before)).toBeLessThan(0.1);
  });

  it('automatically pulls Nythraxis when a player enters his aggro radius', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    teleport(sim, tankPid, boss.pos.x, boss.pos.z - 10);
    rebucket(sim, tank);

    sim.tick();

    expect(boss.inCombat).toBe(true);
    expect(['chase', 'attack']).toContain(boss.aiState);
    expect(boss.aggroTargetId).toBe(tank.id);
  });

  it('defines two Nythraxis equipment partitions with 3 percent legendary rolls', () => {
    const loot = MOBS.nythraxis_scourge_of_thornpeak.loot.filter(
      (entry) =>
        entry.itemId && ['armor', 'weapon', 'held_offhand'].includes(ITEMS[entry.itemId].kind),
    );
    const groups = new Map<string, typeof loot>();
    for (const entry of loot) {
      expect(entry.rollGroup).toMatch(/^nythraxis_drop_[12]$/);
      const group = entry.rollGroup!;
      groups.set(group, [...(groups.get(group) ?? []), entry]);
      expect(ITEMS[entry.itemId!], entry.itemId).toBeTruthy();
    }
    expect(groups.size).toBe(2);
    for (const [name, entries] of groups) {
      expect(entries.reduce((sum, entry) => sum + entry.chance, 0)).toBe(1);
      for (const entry of entries) {
        expect(entry.normalOnly).toBe(name === 'nythraxis_drop_2' ? true : undefined);
      }
    }
    const sharedIds = groups.get('nythraxis_drop_1')!.map((entry) => entry.itemId);
    expect(sharedIds).toContain('maul_of_the_scourged_wilds');
    // The low-weight pieces moved to the dungeons on 2026-10-08
    // (content/nythraxis_loot.ts, tests/nythraxis_relocation.test.ts): the shared
    // slot keeps the two legendaries and nine pieces, the Normal slot the nine.
    for (const id of NYTHRAXIS_RELOCATED_ITEM_IDS) expect(sharedIds).not.toContain(id);
    expect(sharedIds).toHaveLength(11);
    expect(groups.get('nythraxis_drop_2')).toHaveLength(9);
    for (const id of NYTHRAXIS_RELOCATED_ITEM_IDS.filter((id) => id.startsWith('bramblehide_'))) {
      expect(ITEMS[id].requiredClass).toEqual(['druid']);
      expect(ITEMS[id].set).toBe('bramblehide');
    }
    expect(ITEMS.maul_of_the_scourged_wilds.requiredClass).toEqual(['druid']);

    for (const itemId of ['deathless_heartwood', 'kingsbane_last_oath']) {
      const item = ITEMS[itemId];
      expect(item.quality).toBe('legendary');
      expect(loot.find((entry) => entry.itemId === itemId)?.chance).toBe(0.03);
    }

    for (const itemId of [
      'crownforged_dreadhelm',
      'crownforged_warspaulders',
      'nighttalon_crown',
      'nighttalon_shoulderguards',
      'soulflame_cowl',
      'soulflame_mantle',
      'stormcallers_crown',
      'stormcallers_spaulders',
    ]) {
      const item = ITEMS[itemId];
      expect(item.quality).toBe('epic');
      expect(['helmet', 'shoulder']).toContain(item.slot);
      expect(loot.some((entry) => entry.itemId === itemId)).toBe(true);
    }

    expect(ITEMS.crownforged_dreadhelm.requiredClass).toEqual(['warrior', 'paladin', 'shaman']);
    expect(ITEMS.crownforged_warspaulders.requiredClass).toEqual(['warrior', 'paladin', 'shaman']);
    expect(ITEMS.soulflame_cowl.requiredClass).toEqual(['mage', 'priest', 'warlock', 'druid']);
    expect(ITEMS.soulflame_mantle.requiredClass).toEqual(['mage', 'priest', 'warlock', 'druid']);
    expect(ITEMS.stormcallers_crown.requiredClass).toEqual(['shaman']);
    expect(ITEMS.stormcallers_spaulders.requiredClass).toEqual(['shaman']);
  });

  it('appends the ten apex gear patterns as one tail rollGroup at 0.04 each (phase 11)', () => {
    // The R8 raid channel: the ten APEX_GEAR patterns ride ONE new partitioned
    // draw (0.40 total, at most one pattern per kill). The append position is a
    // CONTRACT, not a style choice: loot_roll.ts consumes rng draws in array
    // order, so the pattern group must sit at the TAIL where its one new draw
    // lands after every pre-existing draw.
    const loot = MOBS.nythraxis_scourge_of_thornpeak.loot;
    const patterns = loot
      .map((entry, index) => ({ entry, index }))
      .filter(({ entry }) => entry.rollGroup === APPENDED_GROUPS.apex);
    expect(patterns).toHaveLength(10);
    for (const { entry } of patterns) {
      expect(entry.chance, entry.itemId).toBe(0.04);
      expect(ITEMS[entry.itemId!]?.kind, entry.itemId).toBe('recipe');
    }
    expect(patterns.reduce((sum, { entry }) => sum + entry.chance, 0)).toBeCloseTo(0.4, 10);
    // Every kind 'recipe' entry on the table belongs to ONE of the two appended
    // pattern groups, so neither can leak a pattern into a gear group. Re-cut
    // by Phase 11f, which added pattern_harvest_feast to the farm group: the
    // old form asserted the recipe entries were exactly the apex ten, which
    // stops being true the moment a second pattern channel lands on this table.
    const recipeEntries = loot.filter(
      (entry) => entry.itemId && ITEMS[entry.itemId]?.kind === 'recipe',
    );
    expect(recipeEntries).toHaveLength(11);
    for (const entry of recipeEntries) {
      expect(
        [APPENDED_GROUPS.apex, APPENDED_GROUPS.farm],
        `${entry.itemId} is a pattern outside both appended groups`,
      ).toContain(entry.rollGroup);
    }
    expect([...new Set(patterns.map(({ entry }) => entry.itemId))].sort()).toEqual(
      [
        'pattern_duskforged_bulwark',
        'pattern_duskforged_warblade',
        'pattern_gyrelens_array',
        'pattern_makers_charm',
        'pattern_masters_field_forge',
        'pattern_prismglass_loop',
        'pattern_ridgebreaker',
        'pattern_voidbound_grimoire',
        'pattern_warhewn_signet',
        'pattern_wyrmfall_pendant',
      ].sort(),
    );
    // TAIL pin, now stated as an ORDERED append history rather than one
    // boundary: the base gear entries come first, then the phase 11 apex
    // group, then the phase 11f farm group, each block strictly below the last.
    // That is what proves each new draw landed at the END of the walk at the
    // time it was added. Written as a general sweep so the NEXT appended group
    // extends the list instead of rewriting the assertion.
    const APPEND_ORDER: string[] = [APPENDED_GROUPS.apex, APPENDED_GROUPS.farm];
    const indexed = loot.map((entry, index) => ({ entry, index }));
    const blockBounds = APPEND_ORDER.map((group) => {
      const rows = indexed.filter(({ entry }) => entry.rollGroup === group);
      expect(rows.length, `${group} must be a non-empty appended block`).toBeGreaterThan(0);
      return {
        group,
        lowest: Math.min(...rows.map(({ index }) => index)),
        highest: Math.max(...rows.map(({ index }) => index)),
      };
    });
    const baseHighest = Math.max(
      ...indexed
        .filter(({ entry }) => !APPEND_ORDER.includes(entry.rollGroup ?? ''))
        .map(({ index }) => index),
    );
    let floor = baseHighest;
    for (const block of blockBounds) {
      expect(block.lowest, `${block.group} must sit entirely below index ${floor}`).toBeGreaterThan(
        floor,
      );
      floor = block.highest;
    }
  });

  it('appends the farming group last, carrying the feast pattern and every tier-4 seed', () => {
    // Farming's raid channel (Phase 11f): the farm ladder's pinnacle recipe on
    // the pinnacle encounter, riding one partitioned draw with the tier-4 seeds.
    // The membership is DERIVED from FARM_CROPS and the recipe table rather than
    // listed, so a new tier-4 crop or a re-tiered feast reds here instead of
    // leaving the group quietly short.
    const entries = MOBS.nythraxis_scourge_of_thornpeak.loot.filter(
      (entry) => entry.rollGroup === APPENDED_GROUPS.farm,
    );
    const tierFourSeeds = Object.values(FARM_CROPS)
      .filter((crop) => crop.tier === 4)
      .map((crop) => crop.seedItemId);
    const feastRecipe = FARM_RECIPES.find((r) => r.id === 'recipe_harvest_feast');
    expect(feastRecipe?.acquisition, 'the feast must be a drop to have a pattern').toContain(
      'drop',
    );
    expect([...entries.map((entry) => entry.itemId)].sort()).toEqual(
      [`pattern_${feastRecipe?.resultItemId}`, ...tierFourSeeds].sort(),
    );
    expect(entries, 'one feast pattern plus the four tier-4 seeds').toHaveLength(5);
    // The SHIPPED per-entry point reused, never a new one: same 0.04 the apex
    // group uses, so the group totals 0.20 and sheds at most one item per kill.
    for (const entry of entries) expect(entry.chance, entry.itemId).toBe(0.04);
    expect(entries.reduce((sum, entry) => sum + entry.chance, 0)).toBeCloseTo(0.2, 10);
    // Partitioned, not compounded: a group total at or below 1 is what makes
    // "at most one per kill" true of the resolver's single draw.
    expect(entries.reduce((sum, entry) => sum + entry.chance, 0)).toBeLessThanOrEqual(1);
  });

  it('keeps the offhand-slot and two-hander epics at item level 29 (raid source)', () => {
    // They moved off the raid table onto Gravewyrm Sanctum and Wildheart Basin
    // bosses on 2026-10-08 (content/nythraxis_loot.ts) and keep the raid tier.
    const dropsSomewhere = (id: string) =>
      Object.values(MOBS).some((mob) => (mob.loot ?? []).some((entry) => entry.itemId === id));
    for (const id of [
      'bonewrought_greatsword',
      'direfang_greatblade',
      'bonewrought_bulwark',
      'wraithfire_orb',
      'direfang_quiver',
    ]) {
      const item = ITEMS[id];
      expect(item.quality, id).toBe('epic');
      // Raid source: 20 (boss level) + 6 (epic) + 3 (raid bonus) = item level 29,
      // with the realized primary stats exactly on that tier's budget (the 2H
      // weapons carry the doubled TWOHAND_STAT_MULT mainhand budget).
      expect(itemLevel(item), id).toBe(29);
      expect(primaryStatSum(item), id).toBe(expectedStatBudget(item));
      expect(dropsSomewhere(id), id).toBe(true);
    }
    // The two-handers occupy both hands; the offhand pieces fill the slot the
    // set never covered. The bulwark uses the v0.26 shield idiom (kind 'armor'
    // + shield marker), the orb the held_offhand kind.
    expect(ITEMS.bonewrought_greatsword).toMatchObject({ hand: 'twohand', slot: 'mainhand' });
    expect(ITEMS.direfang_greatblade).toMatchObject({ hand: 'twohand', slot: 'mainhand' });
    // A bespoke hunter lock: the agi 2H must never reach the rogue group.
    expect(ITEMS.direfang_greatblade.requiredClass).toEqual(['hunter']);
    expect(isShieldItem(ITEMS.bonewrought_bulwark)).toBe(true);
    expect(ITEMS.bonewrought_bulwark).toMatchObject({
      kind: 'armor',
      armorType: 'mail',
      slot: 'offhand',
      shield: true,
      blockValue: 30,
    });
    expect(ITEMS.wraithfire_orb).toMatchObject({ kind: 'held_offhand', slot: 'offhand' });
    // The quiver is the hunter's arm of the same idiom, and carries the same
    // bespoke hunter lock as the agi 2H above for the same reason: rogues
    // already reach the offhand by dual wielding, hunters reach it no other way.
    expect(ITEMS.direfang_quiver).toMatchObject({ kind: 'held_offhand', slot: 'offhand' });
    expect(ITEMS.direfang_quiver.requiredClass).toEqual(['hunter']);
    // The ilvl-29 raid seed rating (one rating at 20): Hit for the physical
    // pieces, crit (never Hit) for the healer-inclusive caster orb.
    expect(ITEMS.bonewrought_greatsword.hitRating).toBe(20);
    expect(ITEMS.direfang_greatblade.hitRating).toBe(20);
    expect(ITEMS.bonewrought_bulwark.hitRating).toBe(20);
    expect(ITEMS.direfang_quiver.hitRating).toBe(20);
    expect(ITEMS.direfang_quiver.critRating ?? 0).toBe(0);
    expect(ITEMS.wraithfire_orb.critRating).toBe(20);
    expect(ITEMS.wraithfire_orb.hitRating ?? 0).toBe(0);
  });

  it('keeps Nythraxis fixed at his throne facing the entrance before pull', () => {
    const sim = makeWorld();
    const pid = sim.addPlayer('warrior', 'Tank');
    enterRaid(sim, pid);
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    const spawn = { ...boss.spawnPos };

    tickSeconds(sim, 8);

    expect(dist2d(boss.pos, spawn)).toBeLessThan(0.01);
    expect(boss.facing).toBe(Math.PI);
    expect(boss.aiState).toBe('idle');
    expect(boss.inCombat).toBe(false);
  });

  it('keeps the three Abandoned Crypt attunement relics and summons their undead', () => {
    const sim = makeWorld();
    const pid = sim.addPlayer('warrior', 'Attuning');
    sim.players.get(pid)!.questLog.set('q_nythraxis_sealed_crypt', {
      questId: 'q_nythraxis_sealed_crypt',
      counts: [0, 0, 0],
      state: 'active',
    });
    sim.enterDungeon('nythraxis_crypt', pid);
    const p = sim.entities.get(pid)!;
    const origin = instanceOrigin(DUNGEONS.nythraxis_crypt.index, sim.instanceSlotAt(p.pos)!);
    const relics = [
      ['captains_crest', 'fallen_captain_aldren'],
      ['priests_sigil', 'corrupted_priest_malric'],
      ['royal_seal', 'deathstalker_voss'],
    ] as const;
    for (const [itemId, summonId] of relics) {
      const relic = objects(sim, itemId, origin)[0];
      expect(relic, itemId).toBeTruthy();
      teleport(sim, pid, relic.pos.x, relic.pos.z);
      expect(sim.pickUpObject(relic.id, pid)).toBe(true);
      expect(mob(sim, summonId), summonId).toBeTruthy();
    }
  });

  it('Nythraxis keeps autoattacking while normal mechanics are active', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    teleport(sim, tankPid, boss.pos.x, boss.pos.z - 4);
    engage(boss, tank);
    boss.aiState = 'attack';
    boss.swingTimer = 0;
    const hp = tank.hp;
    sim.tick();
    expect(tank.hp).toBeLessThan(hp);
  });

  it('stages Nythraxis opening yells far enough apart for the voice lines to finish', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    boss.moveSpeed = 0;
    boss.swingTimer = 999;
    teleport(sim, tankPid, origin.x, origin.z + 36);
    engage(boss, tank);

    const events = collectEventsForSeconds(sim, 6);
    const openingYells = events
      .filter(isTimedChatEvent)
      .filter(
        (row) =>
          row.event.from === boss.name &&
          row.event.channel === 'yell' &&
          (row.event.text === 'Another kingdom comes to challenge me' ||
            row.event.text === 'You will join the rest'),
      );

    expect(openingYells.map((row) => row.event.text)).toEqual([
      'Another kingdom comes to challenge me',
      'You will join the rest',
    ]);
    expect(openingYells[1].at - openingYells[0].at).toBeGreaterThanOrEqual(3.75);
  });

  it('does not interrupt the opening yells with the Gravebreaker voice line', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    tank.maxHp = 1e7;
    tank.hp = tank.maxHp;
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    boss.moveSpeed = 0;
    boss.swingTimer = 0;
    // In melee so the charged Gravebreaker (armed at 12s) releases on a landed
    // swing while the opening dialogue is still in scope.
    teleport(sim, tankPid, boss.pos.x, boss.pos.z + 2);
    engage(boss, tank);
    quietRedoMechanics(boss);

    const events = collectEventsForSeconds(sim, 18);
    const bossYells = events
      .filter(isTimedChatEvent)
      .filter((row) => row.event.from === boss.name && row.event.channel === 'yell');
    const openingYells = bossYells.filter(
      (row) =>
        row.event.text === 'Another kingdom comes to challenge me' ||
        row.event.text === 'You will join the rest',
    );
    const kneelYells = bossYells.filter((row) => row.event.text === 'Kneel before your king');
    const gravebreakerFx = events
      .filter(isTimedSpellFxEvent)
      .filter(
        (row) =>
          row.event.sourceId === boss.id &&
          row.event.fx === 'nova' &&
          row.event.school === 'physical',
      );

    expect(openingYells.map((row) => row.event.text)).toEqual([
      'Another kingdom comes to challenge me',
      'You will join the rest',
    ]);
    expect(gravebreakerFx.length).toBeGreaterThan(0);
    expect(kneelYells).toHaveLength(0);
    expect(bossYells.map((row) => row.event.text)).toEqual([
      'Another kingdom comes to challenge me',
      'You will join the rest',
    ]);
  });

  it('only speaks the Gravebreaker line on every third cleave cadence', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    tank.maxHp = 1e7;
    tank.hp = tank.maxHp;
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    boss.moveSpeed = 0;
    boss.swingTimer = 0;
    teleport(sim, tankPid, boss.pos.x, boss.pos.z + 2);
    engage(boss, tank);
    boss.nythraxis = {
      phase: 2,
      introSpoken: true,
      transitionStarted: true,
      transitionTimer: 0,
      transitionCues: [],
      transitionReleased: true,
      dialogueBusyUntil: 0,
      dialogueToken: 0,
      gravebreakerTimer: 1.5,
      gravebreakerCasts: 0,
      gravebreakerCharged: false,
      raiseFallenTimer: 999,
      soulRendTimer: 999,
      soulRendMarks: [],
      soulRendLockout: 0,
      deathlessTimer: 999,
      deathlessCastRemaining: 0,
      deathlessStunRemaining: 0,
      wardChannels: [],
      deathSpoken: false,
      ...QUIET_REDO_MECHANICS,
    };

    const events = collectEventsForSeconds(sim, 66);
    const gravebreakerFx = events
      .filter(isTimedSpellFxEvent)
      .filter(
        (row) =>
          row.event.sourceId === boss.id &&
          row.event.fx === 'nova' &&
          row.event.school === 'physical',
      );
    const kneelYells = events
      .filter(isTimedChatEvent)
      .filter((row) => row.event.text === 'Kneel before your king' && row.event.from === boss.name);

    // Releases ride landed swings now: cadence-driven (12s) but
    // swing-quantized (2.6s swings that can miss). A release the previous
    // wait DELAYED compresses the next gap by that wait, so the per-gap
    // floor is the cadence minus two swings of quantization slack (one
    // phase, one miss), and the telescoped first-to-last span pins the true
    // cadence RATE without any per-gap stream luck. At least 5 releases fit
    // in 66s, and the kneel line lands on every third RELEASE.
    expect(gravebreakerFx.length).toBeGreaterThanOrEqual(5);
    for (let i = 1; i < gravebreakerFx.length; i++) {
      expect(gravebreakerFx[i].at - gravebreakerFx[i - 1].at).toBeGreaterThanOrEqual(12 - 2 * 2.6);
    }
    const first = gravebreakerFx[0];
    const last = gravebreakerFx[gravebreakerFx.length - 1];
    expect(last.at - first.at).toBeGreaterThanOrEqual((gravebreakerFx.length - 1) * 12 - 2 * 2.6);
    expect(kneelYells).toHaveLength(Math.floor(gravebreakerFx.length / 3));
    kneelYells.forEach((yell, i) => {
      expect(yell.at).toBeCloseTo(gravebreakerFx[i * 3 + 2].at, 5);
    });
  });

  it('splashes cone bystanders at 150 percent of the swing roll, never the swing target', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    const secondaryPid = sim.addPlayer('warrior', 'Secondary');
    const secondary = sim.entities.get(secondaryPid)!;
    tank.maxHp = 1e7;
    tank.hp = tank.maxHp;
    secondary.maxHp = 1e7;
    secondary.hp = secondary.maxHp;
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    boss.moveSpeed = 0;
    boss.swingTimer = 999;
    boss.facing = Math.PI;
    boss.prevFacing = Math.PI;
    teleport(sim, tankPid, origin.x, origin.z + 90);
    teleport(sim, secondaryPid, origin.x + 1, origin.z + 89);
    engage(boss, tank);
    boss.nythraxis = {
      phase: 1,
      introSpoken: true,
      transitionStarted: false,
      transitionTimer: 0,
      transitionCues: [],
      transitionReleased: false,
      dialogueBusyUntil: 0,
      dialogueToken: 0,
      gravebreakerTimer: 999,
      gravebreakerCasts: 0,
      gravebreakerCharged: true,
      raiseFallenTimer: 999,
      soulRendTimer: 999,
      soulRendMarks: [],
      soulRendLockout: 0,
      deathlessTimer: 999,
      deathlessCastRemaining: 0,
      deathlessStunRemaining: 0,
      wardChannels: [],
      deathSpoken: false,
      ...QUIET_REDO_MECHANICS,
    };

    sim.drainEvents();
    nythraxisGravebreakerOnMobSwing(sim.ctx, boss, tank, 1000, false);
    const events = sim.drainEvents();
    const gravebreakerHits = events
      .filter(isDamageEvent)
      .filter(
        (ev) => ev.sourceId === boss.id && ev.ability === 'Gravebreaker' && ev.kind === 'hit',
      );
    const tankHit = gravebreakerHits.find((ev) => ev.targetId === tank.id);
    const secondaryHit = gravebreakerHits.find((ev) => ev.targetId === secondary.id);

    // The swing target takes only the swing itself; the cone bystander takes
    // 1.5x of the (un-crit) swing roll after their own armor step.
    const expected = Math.max(
      1,
      Math.round(1000 * 1.5 * (1 - armorReduction(sim.ctx.effectiveArmor(secondary), boss.level))),
    );
    expect(tankHit).toBeUndefined();
    expect(secondaryHit?.amount).toBe(expected);
  });

  it('only splashes players in front of Nythraxis, never the swing target', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    const besideTankPid = sim.addPlayer('warrior', 'BesideTank');
    const besideTank = sim.entities.get(besideTankPid)!;
    const behindPid = sim.addPlayer('warrior', 'Behind');
    const behind = sim.entities.get(behindPid)!;
    for (const p of [tank, besideTank, behind]) {
      p.maxHp = 1e7;
      p.hp = p.maxHp;
    }
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    boss.moveSpeed = 0;
    boss.swingTimer = 999;
    boss.facing = Math.PI;
    boss.prevFacing = Math.PI;
    teleport(sim, tankPid, origin.x, origin.z + 90);
    teleport(sim, besideTankPid, origin.x + 2, origin.z + 90);
    teleport(sim, behindPid, origin.x, origin.z + 102);
    engage(boss, tank);
    boss.nythraxis = {
      phase: 1,
      introSpoken: true,
      transitionStarted: false,
      transitionTimer: 0,
      transitionCues: [],
      transitionReleased: false,
      dialogueBusyUntil: 0,
      dialogueToken: 0,
      gravebreakerTimer: 999,
      gravebreakerCasts: 0,
      gravebreakerCharged: true,
      raiseFallenTimer: 999,
      soulRendTimer: 999,
      soulRendMarks: [],
      soulRendLockout: 0,
      deathlessTimer: 999,
      deathlessCastRemaining: 0,
      deathlessStunRemaining: 0,
      wardChannels: [],
      deathSpoken: false,
      ...QUIET_REDO_MECHANICS,
    };

    sim.drainEvents();
    nythraxisGravebreakerOnMobSwing(sim.ctx, boss, tank, 1000, false);
    const events = sim.drainEvents();
    const gravebreakerHits = events
      .filter(isDamageEvent)
      .filter(
        (ev) => ev.sourceId === boss.id && ev.ability === 'Gravebreaker' && ev.kind === 'hit',
      );
    const tankHit = gravebreakerHits.find((ev) => ev.targetId === tank.id);
    const besideTankHit = gravebreakerHits.find((ev) => ev.targetId === besideTank.id);
    const behindHit = gravebreakerHits.find((ev) => ev.targetId === behind.id);

    expect(tankHit).toBeUndefined();
    expect(besideTankHit?.amount).toBeGreaterThan(0);
    expect(behindHit).toBeUndefined();
  });

  it('respects the Gravebreaker cone width at the front-arc boundary', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    const insidePid = sim.addPlayer('warrior', 'InsideCone');
    const outsidePid = sim.addPlayer('warrior', 'OutsideCone');
    const inside = sim.entities.get(insidePid)!;
    const outside = sim.entities.get(outsidePid)!;
    for (const p of [tank, inside, outside]) {
      p.maxHp = 1e7;
      p.hp = p.maxHp;
    }
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    boss.moveSpeed = 0;
    boss.swingTimer = 999;
    boss.facing = Math.PI;
    boss.prevFacing = Math.PI;
    teleport(sim, tankPid, origin.x, origin.z + 90);

    const placeAtArc = (pid: number, angleOffset: number, range: number) => {
      teleport(
        sim,
        pid,
        boss.pos.x + Math.sin(boss.facing + angleOffset) * range,
        boss.pos.z + Math.cos(boss.facing + angleOffset) * range,
      );
    };
    placeAtArc(insidePid, Math.PI / 3 - 0.01, 10);
    placeAtArc(outsidePid, Math.PI / 3 + 0.01, 10);
    engage(boss, tank);
    boss.nythraxis = {
      phase: 1,
      introSpoken: true,
      transitionStarted: false,
      transitionTimer: 0,
      transitionCues: [],
      transitionReleased: false,
      dialogueBusyUntil: 0,
      dialogueToken: 0,
      gravebreakerTimer: 999,
      gravebreakerCasts: 0,
      gravebreakerCharged: true,
      raiseFallenTimer: 999,
      soulRendTimer: 999,
      soulRendMarks: [],
      soulRendLockout: 0,
      deathlessTimer: 999,
      deathlessCastRemaining: 0,
      deathlessStunRemaining: 0,
      wardChannels: [],
      deathSpoken: false,
      ...QUIET_REDO_MECHANICS,
    };

    sim.drainEvents();
    nythraxisGravebreakerOnMobSwing(sim.ctx, boss, tank, 1000, false);
    const events = sim.drainEvents();
    const gravebreakerHits = events
      .filter(isDamageEvent)
      .filter(
        (ev) => ev.sourceId === boss.id && ev.ability === 'Gravebreaker' && ev.kind === 'hit',
      );

    expect(gravebreakerHits.some((ev) => ev.targetId === tank.id)).toBe(false);
    expect(gravebreakerHits.some((ev) => ev.targetId === inside.id)).toBe(true);
    expect(gravebreakerHits.some((ev) => ev.targetId === outside.id)).toBe(false);
  });

  it('suppresses non-critical Nythraxis dialogue while another dialogue set is active', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    tank.maxHp = 1e7;
    tank.hp = tank.maxHp;
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    boss.moveSpeed = 0;
    boss.swingTimer = 999;
    teleport(sim, tankPid, origin.x, origin.z + 36);
    engage(boss, tank);
    boss.nythraxis = {
      phase: 1,
      introSpoken: true,
      transitionStarted: false,
      transitionTimer: 0,
      transitionCues: [],
      transitionReleased: false,
      dialogueBusyUntil: (sim as unknown as { time: number }).time + 30,
      dialogueToken: 1,
      gravebreakerTimer: 999,
      gravebreakerCasts: 2,
      gravebreakerCharged: true,
      raiseFallenTimer: 999,
      soulRendTimer: 999,
      soulRendMarks: [],
      soulRendLockout: 0,
      deathlessTimer: 999,
      deathlessCastRemaining: 0,
      deathlessStunRemaining: 0,
      wardChannels: [],
      deathSpoken: false,
      ...QUIET_REDO_MECHANICS,
    };

    sim.drainEvents();
    nythraxisGravebreakerOnMobSwing(sim.ctx, boss, tank, 1000, false);
    const events = sim.drainEvents();

    expect(
      events.some(
        (ev) =>
          ev.type === 'spellfx' &&
          ev.sourceId === boss.id &&
          ev.fx === 'nova' &&
          ev.school === 'physical',
      ),
    ).toBe(true);
    expect(events.some((ev) => ev.type === 'chat' && ev.text === 'Kneel before your king')).toBe(
      false,
    );
  });

  it('lets Soul Rend callout interrupt an active non-critical dialogue set', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    teleport(sim, tankPid, origin.x, origin.z + 82);
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    engage(boss, tank);
    for (const name of ['A', 'B', 'C']) {
      const pid = sim.addPlayer('mage', name);
      teleport(sim, pid, origin.x, origin.z + 82);
    }
    boss.nythraxis = {
      phase: 2,
      introSpoken: true,
      transitionStarted: true,
      transitionTimer: 0,
      transitionCues: [],
      transitionReleased: true,
      dialogueBusyUntil: (sim as unknown as { time: number }).time + 30,
      dialogueToken: 1,
      gravebreakerTimer: 999,
      gravebreakerCasts: 0,
      raiseFallenTimer: 999,
      soulRendTimer: 0,
      soulRendMarks: [],
      soulRendLockout: 0,
      deathlessTimer: 99,
      deathlessCastRemaining: 0,
      deathlessStunRemaining: 0,
      wardChannels: [],
      deathSpoken: false,
      ...QUIET_REDO_MECHANICS,
    };

    const events = sim.tick();

    expect(events.some((ev) => ev.type === 'chat' && ev.text === 'Your spirit belongs to me')).toBe(
      true,
    );
    expect(boss.nythraxis.soulRendMarks.length).toBeGreaterThan(0);
  });

  it('lets Deathless Rage callout interrupt an active non-critical dialogue set', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    teleport(sim, tankPid, origin.x, origin.z + 82);
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    engage(boss, tank);
    boss.nythraxis = {
      phase: 2,
      introSpoken: true,
      transitionStarted: true,
      transitionTimer: 0,
      transitionCues: [],
      transitionReleased: true,
      dialogueBusyUntil: (sim as unknown as { time: number }).time + 30,
      dialogueToken: 1,
      gravebreakerTimer: 999,
      gravebreakerCasts: 0,
      raiseFallenTimer: 999,
      soulRendTimer: 99,
      soulRendMarks: [],
      soulRendLockout: 0,
      deathlessTimer: 0,
      deathlessCastRemaining: 0,
      deathlessStunRemaining: 0,
      wardChannels: [],
      deathSpoken: false,
      ...QUIET_REDO_MECHANICS,
    };

    const events = sim.tick();

    expect(events.some((ev) => ev.type === 'chat' && ev.text === 'Witness true eternity!')).toBe(
      true,
    );
    expect(boss.castingAbility).toBe('nythraxis_deathless_rage');
  });

  it('lets Nythraxis immediately swing when his target is inside 8 yards', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    tank.maxHp = 1e7;
    tank.hp = tank.maxHp;
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    boss.moveSpeed = 0;
    boss.swingTimer = 0;
    teleport(sim, tankPid, origin.x, origin.z + 88.5);
    engage(boss, tank);
    boss.aiState = 'chase';

    const events = sim.tick();

    expect(dist2d(boss.pos, tank.pos)).toBeLessThanOrEqual(8);
    expect(
      events.some(
        (ev) => ev.type === 'damage' && ev.sourceId === boss.id && ev.targetId === tank.id,
      ),
    ).toBe(true);
  });

  it('keeps Nythraxis closing to his desired melee band while he can already swing', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    tank.maxHp = 1e7;
    tank.hp = tank.maxHp;
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    teleport(sim, tankPid, boss.pos.x, boss.pos.z - 10.5);
    tank.prevPos = { ...tank.pos, z: tank.pos.z - 0.2 }; // moving target gets the old range grace
    engage(boss, tank);
    boss.aiState = 'attack';
    boss.swingTimer = 999;

    const before = dist2d(boss.pos, tank.pos);
    tickSeconds(sim, 1);

    expect(before).toBeLessThanOrEqual(11);
    expect(dist2d(boss.pos, tank.pos)).toBeLessThan(8);
  });

  it('keeps Nythraxis autoattacking while the tank moves around the arena', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    tank.maxHp = 1e7;
    tank.hp = tank.maxHp;
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    boss.swingTimer = 0;
    teleport(sim, tankPid, boss.pos.x, boss.pos.z - 6);
    engage(boss, tank);
    quietRedoMechanics(boss);
    boss.aiState = 'attack';

    const hitTimes: number[] = [];
    for (let i = 0; i < 20 * 24; i++) {
      const t = i / 20;
      if (t > 2) {
        const oldPos = { ...tank.pos };
        const angle = (t - 2) * 0.65;
        tank.pos.x = origin.x + Math.sin(angle) * 18;
        tank.pos.z = origin.z + 82 + Math.cos(angle) * 18;
        tank.pos.y = groundHeight(tank.pos.x, tank.pos.z, sim.cfg.seed);
        tank.prevPos = oldPos;
      }
      const events = sim.tick();
      if (
        events.some(
          (ev) =>
            ev.type === 'damage' &&
            ev.sourceId === boss.id &&
            ev.targetId === tank.id &&
            ev.ability === null,
        )
      ) {
        hitTimes.push(t);
      }
    }

    expect(hitTimes.length).toBeGreaterThanOrEqual(8);
    for (let i = 1; i < hitTimes.length; i++) {
      expect(hitTimes[i] - hitTimes[i - 1]).toBeLessThanOrEqual(4);
    }
  });

  it('prevents sustained circle-kiting from delaying Nythraxis boss swings', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    tank.maxHp = 1e7;
    tank.hp = tank.maxHp;
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    boss.hp = boss.maxHp;
    boss.swingTimer = 0;
    engage(boss, tank);
    boss.aiState = 'chase';
    boss.nythraxis = {
      phase: 1,
      introSpoken: true,
      transitionStarted: false,
      transitionTimer: 0,
      transitionCues: [],
      transitionReleased: false,
      dialogueBusyUntil: 0,
      dialogueToken: 0,
      gravebreakerTimer: 999,
      gravebreakerCasts: 0,
      raiseFallenTimer: 999,
      soulRendTimer: 999,
      soulRendMarks: [],
      soulRendLockout: 0,
      deathlessTimer: 999,
      deathlessCastRemaining: 0,
      deathlessStunRemaining: 0,
      wardChannels: [],
      deathSpoken: false,
      ...QUIET_REDO_MECHANICS,
    };

    const hitTimes: number[] = [];
    for (let i = 0; i < 20 * 24; i++) {
      const t = i / 20;
      const oldPos = { ...tank.pos };
      const angle = t * 0.3;
      tank.pos.x = origin.x + Math.sin(angle) * 24;
      tank.pos.z = origin.z + 82 + Math.cos(angle) * 24;
      tank.pos.y = groundHeight(tank.pos.x, tank.pos.z, sim.cfg.seed);
      tank.prevPos = oldPos;
      const events = sim.tick();
      if (
        events.some(
          (ev) =>
            ev.type === 'damage' &&
            ev.sourceId === boss.id &&
            ev.targetId === tank.id &&
            ev.ability === null,
        )
      ) {
        hitTimes.push(t);
      }
    }

    expect(hitTimes.length).toBeGreaterThanOrEqual(8);
    for (let i = 1; i < hitTimes.length; i++) {
      expect(hitTimes[i] - hitTimes[i - 1]).toBeLessThanOrEqual(3.25);
    }
  });

  it('lets Nythraxis adds immediately swing after stepping into melee range', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    tank.maxHp = 1e7;
    tank.hp = tank.maxHp;
    teleport(sim, tankPid, origin.x, origin.z + 82);
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    engage(boss, tank);
    boss.nythraxis = {
      phase: 1,
      introSpoken: true,
      transitionStarted: false,
      transitionTimer: 0,
      transitionCues: [],
      transitionReleased: false,
      gravebreakerTimer: 999,
      raiseFallenTimer: 0,
      soulRendTimer: 999,
      soulRendMarks: [],
      soulRendLockout: 0,
      deathlessTimer: 999,
      deathlessCastRemaining: 0,
      deathlessStunRemaining: 0,
      wardChannels: [],
      deathSpoken: false,
      ...QUIET_REDO_MECHANICS,
    };

    // The redo fields no waves (NYTHRAXIS_ADDS_ENABLED); raise the guards
    // directly, this test is about the add's own AI.
    spawnNythraxisAdds(sim.ctx, boss);
    sim.tick();
    const add = mob(sim, 'nythraxis_skeleton_warrior');
    add.pos = { x: tank.pos.x, y: tank.pos.y, z: tank.pos.z - 6.0 };
    add.prevPos = { ...add.pos };
    add.swingTimer = 0;
    add.aiState = 'chase';
    add.aggroTargetId = tank.id;
    add.threat.set(tank.id, 1000);

    const events = sim.tick();

    expect(dist2d(add.pos, tank.pos)).toBeLessThanOrEqual(5.75);
    expect(
      events.some(
        (ev) => ev.type === 'damage' && ev.sourceId === add.id && ev.targetId === tank.id,
      ),
    ).toBe(true);
  });

  it('keeps Nythraxis adds closing to their desired melee band while they can already swing', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    tank.maxHp = 1e7;
    tank.hp = tank.maxHp;
    teleport(sim, tankPid, origin.x, origin.z + 82);
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    engage(boss, tank);
    boss.nythraxis = {
      phase: 1,
      introSpoken: true,
      transitionStarted: false,
      transitionTimer: 0,
      transitionCues: [],
      transitionReleased: false,
      dialogueBusyUntil: 0,
      dialogueToken: 0,
      gravebreakerTimer: 999,
      gravebreakerCasts: 0,
      raiseFallenTimer: 0,
      soulRendTimer: 999,
      soulRendMarks: [],
      soulRendLockout: 0,
      deathlessTimer: 999,
      deathlessCastRemaining: 0,
      deathlessStunRemaining: 0,
      wardChannels: [],
      deathSpoken: false,
      ...QUIET_REDO_MECHANICS,
    };
    // The redo fields no waves (NYTHRAXIS_ADDS_ENABLED); raise the guards
    // directly, this test is about the add's own AI.
    spawnNythraxisAdds(sim.ctx, boss);
    sim.tick();
    const add = mob(sim, 'nythraxis_skeleton_warrior');
    add.pos = { x: tank.pos.x, y: tank.pos.y, z: tank.pos.z - 8 };
    add.prevPos = { ...add.pos };
    tank.prevPos = { ...tank.pos, z: tank.pos.z + 0.2 };
    add.swingTimer = 999;
    add.aiState = 'attack';
    add.aggroTargetId = tank.id;
    add.threat.set(tank.id, 1000);

    const before = dist2d(add.pos, tank.pos);
    tickSeconds(sim, 1);

    expect(before).toBeLessThanOrEqual(8.75);
    expect(dist2d(add.pos, tank.pos)).toBeLessThan(6);
  });

  it('keeps Nythraxis adds autoattacking while their target moves', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    tank.maxHp = 1e7;
    tank.hp = tank.maxHp;
    teleport(sim, tankPid, origin.x, origin.z + 82);
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    engage(boss, tank);
    boss.nythraxis = {
      phase: 1,
      introSpoken: true,
      transitionStarted: false,
      transitionTimer: 0,
      transitionCues: [],
      transitionReleased: false,
      dialogueBusyUntil: 0,
      dialogueToken: 0,
      gravebreakerTimer: 999,
      gravebreakerCasts: 0,
      raiseFallenTimer: 0,
      soulRendTimer: 999,
      soulRendMarks: [],
      soulRendLockout: 0,
      deathlessTimer: 999,
      deathlessCastRemaining: 0,
      deathlessStunRemaining: 0,
      wardChannels: [],
      deathSpoken: false,
      ...QUIET_REDO_MECHANICS,
    };
    // The redo fields no waves (NYTHRAXIS_ADDS_ENABLED); raise the guards
    // directly, this test is about the add's own AI.
    spawnNythraxisAdds(sim.ctx, boss);
    sim.tick();
    const add = mob(sim, 'nythraxis_skeleton_warrior');
    add.swingTimer = 0;
    add.aiState = 'chase';
    add.aggroTargetId = tank.id;
    add.threat.set(tank.id, 1000);

    const hitTimes: number[] = [];
    for (let i = 0; i < 20 * 20; i++) {
      const t = i / 20;
      const oldPos = { ...tank.pos };
      const angle = t * 0.9;
      tank.pos.x = origin.x + Math.sin(angle) * 14;
      tank.pos.z = origin.z + 82 + Math.cos(angle) * 14;
      tank.pos.y = groundHeight(tank.pos.x, tank.pos.z, sim.cfg.seed);
      tank.prevPos = oldPos;
      const events = sim.tick();
      if (
        events.some(
          (ev) => ev.type === 'damage' && ev.sourceId === add.id && ev.targetId === tank.id,
        )
      ) {
        hitTimes.push(t);
      }
    }

    expect(add.moveSpeed).toBeGreaterThan(7);
    expect(hitTimes.length).toBeGreaterThanOrEqual(6);
    expect(hitTimes.at(-1)).toBeGreaterThan(15);
    for (let i = 1; i < hitTimes.length; i++) {
      expect(hitTimes[i] - hitTimes[i - 1]).toBeLessThanOrEqual(4.5);
    }
  });

  it('prevents sustained circle-kiting from delaying Nythraxis add swings', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    tank.maxHp = 1e7;
    tank.hp = tank.maxHp;
    teleport(sim, tankPid, origin.x, origin.z + 82);
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    engage(boss, tank);
    boss.nythraxis = {
      phase: 1,
      introSpoken: true,
      transitionStarted: false,
      transitionTimer: 0,
      transitionCues: [],
      transitionReleased: false,
      dialogueBusyUntil: 0,
      dialogueToken: 0,
      gravebreakerTimer: 999,
      gravebreakerCasts: 0,
      raiseFallenTimer: 0,
      soulRendTimer: 999,
      soulRendMarks: [],
      soulRendLockout: 0,
      deathlessTimer: 999,
      deathlessCastRemaining: 0,
      deathlessStunRemaining: 0,
      wardChannels: [],
      deathSpoken: false,
      ...QUIET_REDO_MECHANICS,
    };
    // The redo fields no waves (NYTHRAXIS_ADDS_ENABLED); raise the guards
    // directly, this test is about the add's own AI.
    spawnNythraxisAdds(sim.ctx, boss);
    sim.tick();
    const add = mob(sim, 'nythraxis_skeleton_warrior');
    add.swingTimer = 0;
    add.aiState = 'chase';
    add.aggroTargetId = tank.id;
    add.threat.set(tank.id, 1000);

    const hitTimes: number[] = [];
    for (let i = 0; i < 20 * 20; i++) {
      const t = i / 20;
      const oldPos = { ...tank.pos };
      const angle = t * 0.3;
      tank.pos.x = origin.x + Math.sin(angle) * 18;
      tank.pos.z = origin.z + 82 + Math.cos(angle) * 18;
      tank.pos.y = groundHeight(tank.pos.x, tank.pos.z, sim.cfg.seed);
      tank.prevPos = oldPos;
      const events = sim.tick();
      if (
        events.some(
          (ev) => ev.type === 'damage' && ev.sourceId === add.id && ev.targetId === tank.id,
        )
      ) {
        hitTimes.push(t);
      }
    }

    expect(hitTimes.length).toBeGreaterThanOrEqual(7);
    for (let i = 1; i < hitTimes.length; i++) {
      expect(hitTimes[i] - hitTimes[i - 1]).toBeLessThanOrEqual(3.25);
    }
  });

  it('retargets Nythraxis adds to living threat before falling back to the boss target', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    const offTankPid = sim.addPlayer('paladin', 'OffTank');
    const offTank = sim.entities.get(offTankPid)!;
    const bossTargetPid = sim.addPlayer('mage', 'BossTarget');
    const bossTarget = sim.entities.get(bossTargetPid)!;
    teleport(sim, tankPid, origin.x, origin.z + 82);
    teleport(sim, offTankPid, origin.x + 2, origin.z + 82);
    teleport(sim, bossTargetPid, origin.x + 4, origin.z + 82);
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    engage(boss, bossTarget);
    boss.nythraxis = {
      phase: 1,
      introSpoken: true,
      transitionStarted: false,
      transitionTimer: 0,
      transitionCues: [],
      transitionReleased: false,
      dialogueBusyUntil: 0,
      dialogueToken: 0,
      gravebreakerTimer: 999,
      gravebreakerCasts: 0,
      raiseFallenTimer: 0,
      soulRendTimer: 999,
      soulRendMarks: [],
      soulRendLockout: 0,
      deathlessTimer: 999,
      deathlessCastRemaining: 0,
      deathlessStunRemaining: 0,
      wardChannels: [],
      deathSpoken: false,
      ...QUIET_REDO_MECHANICS,
    };
    // The redo fields no waves (NYTHRAXIS_ADDS_ENABLED); raise the guards
    // directly, this test is about the add's own AI.
    spawnNythraxisAdds(sim.ctx, boss);
    sim.tick();
    const add = mob(sim, 'nythraxis_skeleton_warrior');
    add.aggroTargetId = tank.id;
    add.aiState = 'attack';
    add.inCombat = true;
    add.threat.clear();
    add.threat.set(tank.id, 1000);
    add.threat.set(offTank.id, 500);
    tank.dead = true;
    tank.hp = 0;

    sim.tick();

    expect(add.aggroTargetId).toBe(offTank.id);
    expect(add.aiState).toBe('chase');
    expect(add.despawnTimer).toBeUndefined();
  });

  it('falls Nythraxis adds back to the boss target only when their threat table has no living targets', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    const bossTargetPid = sim.addPlayer('mage', 'BossTarget');
    const bossTarget = sim.entities.get(bossTargetPid)!;
    teleport(sim, tankPid, origin.x, origin.z + 82);
    teleport(sim, bossTargetPid, origin.x + 4, origin.z + 82);
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    engage(boss, bossTarget);
    boss.nythraxis = {
      phase: 1,
      introSpoken: true,
      transitionStarted: false,
      transitionTimer: 0,
      transitionCues: [],
      transitionReleased: false,
      dialogueBusyUntil: 0,
      dialogueToken: 0,
      gravebreakerTimer: 999,
      gravebreakerCasts: 0,
      raiseFallenTimer: 0,
      soulRendTimer: 999,
      soulRendMarks: [],
      soulRendLockout: 0,
      deathlessTimer: 999,
      deathlessCastRemaining: 0,
      deathlessStunRemaining: 0,
      wardChannels: [],
      deathSpoken: false,
      ...QUIET_REDO_MECHANICS,
    };
    // The redo fields no waves (NYTHRAXIS_ADDS_ENABLED); raise the guards
    // directly, this test is about the add's own AI.
    spawnNythraxisAdds(sim.ctx, boss);
    sim.tick();
    const add = mob(sim, 'nythraxis_skeleton_warrior');
    add.aggroTargetId = tank.id;
    add.aiState = 'attack';
    add.inCombat = true;
    add.threat.clear();
    add.threat.set(tank.id, 1000);
    tank.dead = true;
    tank.hp = 0;

    sim.tick();

    expect(add.aggroTargetId).toBe(bossTarget.id);
    expect(add.aiState).toBe('chase');
    expect(add.threat.get(bossTarget.id)).toBeGreaterThan(0);
    expect(add.despawnTimer).toBeUndefined();
  });

  it('despawns Nythraxis adds after 10 seconds only when Nythraxis is out of combat', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    teleport(sim, tankPid, origin.x, origin.z + 82);
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    engage(boss, tank);
    boss.nythraxis = {
      phase: 1,
      introSpoken: true,
      transitionStarted: false,
      transitionTimer: 0,
      transitionCues: [],
      transitionReleased: false,
      dialogueBusyUntil: 0,
      dialogueToken: 0,
      gravebreakerTimer: 999,
      gravebreakerCasts: 0,
      raiseFallenTimer: 0,
      soulRendTimer: 999,
      soulRendMarks: [],
      soulRendLockout: 0,
      deathlessTimer: 999,
      deathlessCastRemaining: 0,
      deathlessStunRemaining: 0,
      wardChannels: [],
      deathSpoken: false,
      ...QUIET_REDO_MECHANICS,
    };
    // The redo fields no waves (NYTHRAXIS_ADDS_ENABLED); raise the guards
    // directly, this test is about the add's own AI.
    spawnNythraxisAdds(sim.ctx, boss);
    sim.tick();
    const add = mob(sim, 'nythraxis_skeleton_warrior');
    add.aggroTargetId = tank.id;
    add.aiState = 'attack';
    add.inCombat = true;
    add.threat.clear();
    add.threat.set(tank.id, 1000);
    boss.inCombat = false;
    boss.aiState = 'idle';
    boss.aggroTargetId = null;
    boss.nythraxis = undefined;
    tank.dead = true;
    tank.hp = 0;

    sim.tick();

    expect(add.despawnTimer).toBeGreaterThan(9);
    expect(add.aiState).toBe('idle');
    expect(add.hostile).toBe(false);

    tickSeconds(sim, 9);
    expect(sim.entities.has(add.id)).toBe(true);
    tickSeconds(sim, 2);
    expect(sim.entities.has(add.id)).toBe(false);
  });

  it('prevents external slows and hard CC from affecting Nythraxis', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    enterRaid(sim, tankPid);
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    const controls: Omit<Aura, 'sourceId'>[] = [
      {
        id: 'test_slow',
        name: 'Test Slow',
        kind: 'slow',
        remaining: 10,
        duration: 10,
        value: 0.5,
        school: 'frost',
      },
      {
        id: 'test_root',
        name: 'Test Root',
        kind: 'root',
        remaining: 10,
        duration: 10,
        value: 0,
        school: 'nature',
      },
      {
        id: 'test_stun',
        name: 'Test Stun',
        kind: 'stun',
        remaining: 4,
        duration: 4,
        value: 0,
        school: 'physical',
      },
      {
        id: 'test_fear',
        name: 'Test Fear',
        kind: 'incapacitate',
        remaining: 8,
        duration: 8,
        value: 0,
        school: 'shadow',
      },
      {
        id: 'test_poly',
        name: 'Test Polymorph',
        kind: 'polymorph',
        remaining: 12,
        duration: 12,
        value: 0,
        school: 'arcane',
      },
    ];

    for (const aura of controls) applyExternalAura(sim, boss, tankPid, aura);

    expect(boss.auras.some((a) => controls.some((control) => control.id === a.id))).toBe(false);
  });

  it('prevents external slows and hard CC from affecting Nythraxis adds', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    teleport(sim, tankPid, origin.x, origin.z + 82);
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    engage(boss, tank);
    boss.nythraxis = {
      phase: 1,
      introSpoken: true,
      transitionStarted: false,
      transitionTimer: 0,
      transitionCues: [],
      transitionReleased: false,
      gravebreakerTimer: 999,
      raiseFallenTimer: 0,
      soulRendTimer: 999,
      soulRendMarks: [],
      soulRendLockout: 0,
      deathlessTimer: 999,
      deathlessCastRemaining: 0,
      deathlessStunRemaining: 0,
      wardChannels: [],
      deathSpoken: false,
      ...QUIET_REDO_MECHANICS,
    };
    // The redo fields no waves (NYTHRAXIS_ADDS_ENABLED); raise the guards
    // directly, this test is about the add's own AI.
    spawnNythraxisAdds(sim.ctx, boss);
    sim.tick();
    const add = mob(sim, 'nythraxis_skeleton_warrior');
    const controls: Omit<Aura, 'sourceId'>[] = [
      {
        id: 'test_slow',
        name: 'Test Slow',
        kind: 'slow',
        remaining: 10,
        duration: 10,
        value: 0.5,
        school: 'frost',
      },
      {
        id: 'test_root',
        name: 'Test Root',
        kind: 'root',
        remaining: 10,
        duration: 10,
        value: 0,
        school: 'nature',
      },
      {
        id: 'test_stun',
        name: 'Test Stun',
        kind: 'stun',
        remaining: 4,
        duration: 4,
        value: 0,
        school: 'physical',
      },
      {
        id: 'test_fear',
        name: 'Test Fear',
        kind: 'incapacitate',
        remaining: 8,
        duration: 8,
        value: 0,
        school: 'shadow',
      },
      {
        id: 'test_poly',
        name: 'Test Polymorph',
        kind: 'polymorph',
        remaining: 12,
        duration: 12,
        value: 0,
        school: 'arcane',
      },
    ];

    for (const aura of controls) applyExternalAura(sim, add, tankPid, aura);

    expect(add.auras.some((a) => controls.some((control) => control.id === a.id))).toBe(false);
  });

  it('Nythraxis chases back into swing range when his target runs away', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    tank.maxHp = 1e7;
    tank.hp = tank.maxHp;
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    engage(boss, tank);
    teleport(sim, tankPid, origin.x, origin.z + 70);
    boss.aiState = 'chase';
    boss.swingTimer = 0;

    const hp = tank.hp;
    for (let i = 0; i < 20 * 12 && tank.hp === hp; i++) sim.tick();

    expect(dist2d(boss.pos, tank.pos)).toBeLessThanOrEqual(12);
    expect(tank.hp).toBeLessThan(hp);
    expect(boss.aiState).toBe('attack');
  });

  it('forces an engaged but idle Nythraxis into chase and melee swings', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    tank.maxHp = 1e7;
    tank.hp = tank.maxHp;
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    teleport(sim, tankPid, origin.x, origin.z + 70);
    boss.inCombat = true;
    boss.aiState = 'idle';
    boss.aggroTargetId = tank.id;
    boss.threat.set(tank.id, 1000);
    boss.swingTimer = 0;

    sim.tick();
    expect(boss.aiState).toBe('chase');

    const hp = tank.hp;
    for (let i = 0; i < 20 * 12 && tank.hp === hp; i++) sim.tick();

    expect(dist2d(boss.pos, tank.pos)).toBeLessThanOrEqual(12);
    expect(tank.hp).toBeLessThan(hp);
    expect(boss.aiState).toBe('attack');
  });

  it('raised skeleton adds chase back into swing range', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    tank.maxHp = 1e7;
    tank.hp = tank.maxHp;
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    engage(boss, tank);
    boss.nythraxis = {
      phase: 1,
      introSpoken: true,
      transitionStarted: false,
      transitionTimer: 0,
      transitionCues: [],
      transitionReleased: false,
      gravebreakerTimer: 99,
      raiseFallenTimer: 0,
      soulRendTimer: 99,
      soulRendMarks: [],
      soulRendLockout: 0,
      deathlessTimer: 99,
      deathlessCastRemaining: 0,
      deathlessStunRemaining: 0,
      wardChannels: [],
      deathSpoken: false,
      ...QUIET_REDO_MECHANICS,
    };
    // The redo fields no waves (NYTHRAXIS_ADDS_ENABLED); raise the guards
    // directly, this test is about the add's own AI.
    spawnNythraxisAdds(sim.ctx, boss);
    sim.tick();
    const add = mob(sim, 'nythraxis_skeleton_warrior');
    teleport(sim, tankPid, origin.x + 20, origin.z + 82);
    add.aiState = 'chase';
    add.swingTimer = 0;

    for (let i = 0; i < 20 * 12; i++) sim.tick();

    expect(dist2d(add.pos, tank.pos)).toBeLessThanOrEqual(6);
    expect(add.aiState).toBe('attack');
  });

  it('allows the outer crypt but blocks un-attuned players at the inner royal door', () => {
    const sim = makeWorld();
    const pid = sim.addPlayer('warrior', 'Unready');
    sim.enterDungeon('nythraxis_crypt', pid);
    expect(sim.entities.get(pid)!.pos.x).toBeGreaterThan(3000);
    const before = { ...sim.entities.get(pid)!.pos };
    sim.enterDungeon('nythraxis_boss_arena', pid);
    expect(dist2d(sim.entities.get(pid)!.pos, before)).toBeLessThan(0.1);
  });

  it('transitions at 70 percent, stuns the room, spawns Aldric, and lights wardstones', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    teleport(sim, tankPid, boss.pos.x, boss.pos.z - 6);
    engage(boss, tank);
    for (const name of ['A', 'B', 'C']) {
      const pid = sim.addPlayer('mage', name);
      teleport(sim, pid, origin.x, origin.z + 82);
    }
    boss.hp = Math.floor(boss.maxHp * 0.69);

    sim.tick();
    expect(boss.nythraxis?.phase).toBe('transition');
    expect(tank.auras.some((a) => a.id === 'nythraxis_transition_stun')).toBe(true);
    // Brother Aldric is a dynamically-spawned NPC (not a friendly mob) so the
    // online client can open his turn-in dialog.
    const aldric = [...sim.entities.values()].find(
      (e) => e.templateId === 'brother_aldric_raid' && !e.dead,
    );
    expect(aldric).toBeTruthy();
    expect(aldric!.kind).toBe('npc');

    tickSeconds(sim, 8);
    expect(
      deathlessChannelObjects(sim, boss.spawnPos).every((w) =>
        w.auras.some((a) => a.id === 'nythraxis_wardstone_lit'),
      ),
    ).toBe(true);
    tickSeconds(sim, 20);
    expect(boss.nythraxis?.phase).toBe(2);
    expect(boss.nythraxis?.soulRendTimer).toBeGreaterThan(4);
    expect(boss.nythraxis?.soulRendTimer).toBeLessThanOrEqual(5);
    expect(boss.nythraxis?.deathlessTimer).toBeGreaterThan(19);
    expect(boss.nythraxis?.deathlessTimer).toBeLessThanOrEqual(20);
    expect(tank.auras.some((a) => a.id === 'nythraxis_transition_stun')).toBe(false);
    // he wears his authored look on the priest's WOC body (characters/npc_looks.ts)
    expect(visualKeyFor(aldric!)).toBe('player_priest');
  });

  it('stuns active Nythraxis adds for the full Aldric transition', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    teleport(sim, tankPid, origin.x, origin.z + 82);
    engage(boss, tank);
    boss.nythraxis = {
      phase: 1,
      introSpoken: true,
      transitionStarted: false,
      transitionTimer: 0,
      transitionCues: [],
      transitionReleased: false,
      dialogueBusyUntil: 0,
      dialogueToken: 0,
      gravebreakerTimer: 999,
      gravebreakerCasts: 0,
      raiseFallenTimer: 0,
      soulRendTimer: 999,
      soulRendMarks: [],
      soulRendLockout: 0,
      deathlessTimer: 999,
      deathlessCastRemaining: 0,
      deathlessStunRemaining: 0,
      wardChannels: [],
      deathSpoken: false,
      ...QUIET_REDO_MECHANICS,
    };
    spawnNythraxisAdds(sim.ctx, boss);
    sim.tick();
    const adds = [...sim.entities.values()].filter(
      (e) => e.kind === 'mob' && e.templateId === 'nythraxis_skeleton_warrior',
    );
    expect(adds).toHaveLength(2);
    for (const add of adds) {
      add.pos = { ...tank.pos };
      add.prevPos = { ...add.pos };
      add.aiState = 'attack';
      add.inCombat = true;
      add.aggroTargetId = tank.id;
      add.swingTimer = 0;
      add.threat.set(tank.id, 1000);
    }
    adds[0].auras.push({
      id: 'fear_incap',
      name: 'Fear',
      kind: 'incapacitate',
      remaining: 30,
      duration: 30,
      value: 0,
      sourceId: tank.id,
      school: 'shadow',
    });
    adds[1].auras.push({
      id: 'polymorph',
      name: 'Polymorph',
      kind: 'polymorph',
      remaining: 30,
      duration: 30,
      value: 0,
      sourceId: tank.id,
      school: 'arcane',
    });
    const transitionAddPositions = adds.map((add) => ({ ...add.pos }));

    boss.hp = Math.floor(boss.maxHp * 0.69);
    sim.tick();
    const transitionHp = tank.hp;
    const transitionEvents = collectEventsForSeconds(sim, 20);

    expect(adds.every((add) => add.auras.some((a) => a.id === 'nythraxis_transition_stun'))).toBe(
      true,
    );
    expect(
      transitionEvents
        .filter(isTimedDamageEvent)
        .some(
          (row) =>
            adds.some((add) => add.id === row.event.sourceId) && row.event.targetId === tank.id,
        ),
    ).toBe(false);
    expect(tank.hp).toBe(transitionHp);
    expect(boss.nythraxis?.phase).toBe('transition');
    expect(adds.map((add, index) => dist2d(add.pos, transitionAddPositions[index]))).toEqual([
      0, 0,
    ]);
  });

  it('stuns active pets during the Aldric transition so they cannot keep attacking', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    const warlockPid = sim.addPlayer('warlock', 'Warlock');
    teleport(sim, warlockPid, origin.x, origin.z + 82);
    const pet = summonImp(sim, warlockPid);
    teleport(sim, pet.id, origin.x + 2, origin.z + 82);
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    teleport(sim, tankPid, origin.x, origin.z + 82);
    engage(boss, tank);
    pet.aiState = 'attack';
    pet.inCombat = true;
    pet.aggroTargetId = boss.id;
    pet.targetId = boss.id;
    pet.swingTimer = 0;

    boss.hp = Math.floor(boss.maxHp * 0.69);
    sim.tick();
    const transitionBossHp = boss.hp;
    const transitionEvents = collectEventsForSeconds(sim, 20);

    expect(pet.auras.some((a) => a.id === 'nythraxis_transition_stun')).toBe(true);
    expect(
      transitionEvents
        .filter(isTimedDamageEvent)
        .some((row) => row.event.sourceId === pet.id && row.event.targetId === boss.id),
    ).toBe(false);
    expect(boss.hp).toBe(transitionBossHp);
  });

  it('raises no guard waves in phase one while the redo fields no adds', () => {
    // Owner playtest call 2026-09-04 (NYTHRAXIS_ADDS_ENABLED in types.ts): the
    // 30 s Raise Fallen cadence is switched off. Flip the switch back and this
    // pin is the one to restore to the two-guard wave at 30 s (weapon 794 to
    // 1241 after the 5x normal-raid retune; tests/dungeons.test.ts still pins
    // the add stats through the direct spawn).
    expect(NYTHRAXIS_ADDS_ENABLED).toBe(false);
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    boss.moveSpeed = 0;
    boss.swingTimer = 999;
    teleport(sim, tankPid, origin.x, origin.z + 36);
    engage(boss, tank);
    quietRedoMechanics(boss);

    tickSeconds(sim, 64);
    expect(
      [...sim.entities.values()].filter(
        (e) => e.kind === 'mob' && e.templateId === 'nythraxis_skeleton_warrior' && !e.dead,
      ),
    ).toHaveLength(0);
    // The wave timer never even counts down: the raise tick is not reached.
    expect(boss.nythraxis?.raiseFallenTimer).toBe(30);
  });

  it('stages Aldric transition dialogue without interrupting itself before Soul Rend opens phase two after a settle delay', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    boss.moveSpeed = 0;
    boss.swingTimer = 999;
    teleport(sim, tankPid, origin.x, origin.z + 36);
    engage(boss, tank);
    for (const name of ['A', 'B', 'C']) {
      const pid = sim.addPlayer('mage', name);
      teleport(sim, pid, origin.x, origin.z + 82);
    }
    boss.hp = Math.floor(boss.maxHp * 0.69);

    sim.tick();
    const transitionEvents = collectEventsForSeconds(sim, 27);
    const aldricYells = transitionEvents
      .filter(isTimedChatEvent)
      .filter((row) => row.event.from === 'Brother Aldric' && row.event.channel === 'yell');
    const uniqueAldricYells = aldricYells.filter(
      (row, i) => i === 0 || row.event.text !== aldricYells[i - 1].event.text,
    );
    expect(uniqueAldricYells.map((row) => row.event.text)).toEqual([
      'Your kingdom is gone, Nythraxis',
      'Yet you still cling to it',
      'Champions, listen carefully!',
      'The wardstones still bind his soul.',
      'When the time comes, do not ignore them.',
      'Fail and we all perish',
    ]);
    for (let i = 1; i < uniqueAldricYells.length; i++) {
      expect(uniqueAldricYells[i].at - uniqueAldricYells[i - 1].at).toBeGreaterThanOrEqual(2.35);
    }
    expect(boss.nythraxis?.phase).toBe('transition');
    expect(boss.nythraxis?.soulRendMarks).toHaveLength(0);

    const settleEvents = collectEventsForSeconds(sim, 4);
    expect(
      settleEvents
        .filter(isTimedChatEvent)
        .some((row) => row.event.text === 'Your spirit belongs to me'),
    ).toBe(false);
    expect(boss.nythraxis?.phase).toBe(2);
    expect(boss.nythraxis?.soulRendMarks).toHaveLength(0);

    const openerEvents = collectEventsForSeconds(sim, 2);
    const soulRendYell = openerEvents
      .filter(isTimedChatEvent)
      .find((row) => row.event.text === 'Your spirit belongs to me');
    expect(soulRendYell).toBeDefined();
    expect(soulRendYell!.at).toBeGreaterThan(uniqueAldricYells.at(-1)!.at);
    expect(boss.nythraxis?.soulRendMarks.length).toBeGreaterThan(0);
  });

  it('opens phase two with a 5s settle delay, then Soul Rend and Deathless Rage', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    tank.maxHp = 1e7;
    tank.hp = tank.maxHp;
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    boss.moveSpeed = 0;
    boss.swingTimer = 999;
    teleport(sim, tankPid, origin.x, origin.z + 36);
    engage(boss, tank);
    const markedPids = ['A', 'B', 'C'].map((name, i) => {
      const pid = sim.addPlayer('mage', name);
      const p = sim.entities.get(pid)!;
      p.maxHp = 1e7;
      p.hp = p.maxHp;
      teleport(sim, pid, origin.x + i, origin.z + 82);
      return pid;
    });
    boss.hp = Math.floor(boss.maxHp * 0.69);

    sim.tick();
    tickSeconds(sim, 28);
    expect(boss.nythraxis?.phase).toBe(2);
    expect(boss.nythraxis?.soulRendMarks).toHaveLength(0);
    expect(boss.nythraxis?.soulRendTimer).toBeGreaterThan(4);
    expect(boss.nythraxis?.soulRendTimer).toBeLessThanOrEqual(5);

    tickSeconds(sim, 5);
    sim.tick();

    const firstSoulRendMarks = boss.nythraxis!.soulRendMarks.map((m) => m.playerId);
    expect(firstSoulRendMarks).toHaveLength(3);
    expect(firstSoulRendMarks).not.toContain(tankPid);
    expect(firstSoulRendMarks.every((pid) => markedPids.includes(pid))).toBe(true);
    expect(boss.nythraxis?.deathlessTimer).toBeGreaterThan(14);
    expect(boss.nythraxis?.deathlessTimer).toBeLessThanOrEqual(15);
    expect(boss.nythraxis?.soulRendTimer).toBeGreaterThan(29);
    expect(boss.nythraxis?.soulRendTimer).toBeLessThanOrEqual(30);

    tickSeconds(sim, 15);
    expect(boss.castingAbility).toBe('nythraxis_deathless_rage');
  });

  it('does not overlap Deathless Rage with active Soul Rend marks', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    const tank = sim.entities.get(tankPid)!;
    tank.maxHp = 1e7;
    tank.hp = tank.maxHp;
    engage(boss, tank);
    const markedPids = ['A', 'B', 'C'].map((name, i) => {
      const pid = sim.addPlayer('mage', name);
      const p = sim.entities.get(pid)!;
      p.maxHp = 1e7;
      p.hp = p.maxHp;
      teleport(sim, pid, origin.x + i, origin.z + 82);
      return pid;
    });
    boss.nythraxis = {
      phase: 2,
      introSpoken: true,
      transitionStarted: true,
      transitionTimer: 0,
      transitionCues: [],
      transitionReleased: true,
      gravebreakerTimer: 99,
      raiseFallenTimer: 99,
      soulRendTimer: 99,
      soulRendMarks: markedPids.map((pid) => ({ playerId: pid, remaining: 3 })),
      soulRendLockout: 0,
      deathlessTimer: 0,
      deathlessCastRemaining: 0,
      deathlessStunRemaining: 0,
      wardChannels: [],
      deathSpoken: false,
      ...QUIET_REDO_MECHANICS,
    };

    sim.tick();
    expect(boss.castingAbility).not.toBe('nythraxis_deathless_rage');
    expect(boss.nythraxis.deathlessTimer).toBeGreaterThan(0);
    expect(boss.nythraxis.soulRendMarks).toHaveLength(3);

    tickSeconds(sim, 4);
    expect(boss.nythraxis.soulRendMarks).toHaveLength(0);
    tickSeconds(sim, 1);
    expect(boss.castingAbility).toBe('nythraxis_deathless_rage');
  });

  it('splits Soul Rend among players stacked within 5 yards and kills isolated marks', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    const tank = sim.entities.get(tankPid)!;
    engage(boss, tank);
    const pids = ['A', 'B', 'C'].map((name) => {
      const pid = sim.addPlayer('mage', name);
      teleport(sim, pid, origin.x, origin.z + 82);
      return pid;
    });
    boss.nythraxis = {
      phase: 2,
      introSpoken: true,
      transitionStarted: true,
      transitionTimer: 0,
      transitionCues: [],
      transitionReleased: true,
      gravebreakerTimer: 99,
      raiseFallenTimer: 99,
      soulRendTimer: 99,
      soulRendMarks: pids.map((pid) => ({ playerId: pid, remaining: 0 })),
      soulRendLockout: 0,
      deathlessTimer: 99,
      deathlessCastRemaining: 0,
      deathlessStunRemaining: 0,
      wardChannels: [],
      deathSpoken: false,
      ...QUIET_REDO_MECHANICS,
    };
    sim.tick();
    for (const pid of pids) {
      const p = sim.entities.get(pid)!;
      expect(p.dead).toBe(false);
      expect(p.hp).toBeLessThanOrEqual(Math.ceil(p.maxHp * 0.7));
    }

    for (let i = 0; i < pids.length; i++) {
      teleport(sim, pids[i], origin.x + i * 4, origin.z + 82);
    }
    boss.nythraxis.soulRendMarks = pids.map((pid) => ({ playerId: pid, remaining: 0 }));
    sim.tick();
    expect(pids.every((pid) => !sim.entities.get(pid)!.dead)).toBe(true);

    for (let i = 0; i < pids.length; i++) {
      teleport(sim, pids[i], origin.x + i * 12, origin.z + 82);
      const p = sim.entities.get(pids[i])!;
      p.dead = false;
      p.hp = p.maxHp;
    }
    boss.nythraxis.soulRendMarks = pids.map((pid) => ({ playerId: pid, remaining: 0 }));
    sim.tick();
    expect(pids.every((pid) => sim.entities.get(pid)!.dead)).toBe(true);
  });

  it('marks non-tank raid members with Soul Rend and skips the aggro target', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    const tank = sim.entities.get(tankPid)!;
    engage(boss, tank);
    const pids = ['A', 'B', 'C', 'D'].map((name, i) => {
      const pid = sim.addPlayer('mage', name);
      teleport(sim, pid, origin.x + i, origin.z + 82);
      return pid;
    });
    boss.nythraxis = {
      phase: 2,
      introSpoken: true,
      transitionStarted: true,
      transitionTimer: 0,
      transitionCues: [],
      transitionReleased: true,
      gravebreakerTimer: 99,
      raiseFallenTimer: 99,
      soulRendTimer: 0,
      soulRendMarks: [],
      soulRendLockout: 0,
      deathlessTimer: 99,
      deathlessCastRemaining: 0,
      deathlessStunRemaining: 0,
      wardChannels: [],
      deathSpoken: false,
      ...QUIET_REDO_MECHANICS,
    };

    sim.tick();

    const marked = boss.nythraxis.soulRendMarks.map((m) => m.playerId);
    expect(marked).toHaveLength(3);
    expect(marked).not.toContain(tankPid);
    expect(marked.every((pid) => pids.includes(pid))).toBe(true);
    for (const pid of marked) {
      expect(sim.entities.get(pid)?.auras.some((a) => a.id === 'nythraxis_soul_rend')).toBe(true);
    }
  });

  it('does not mark pets or dead players with Soul Rend', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    const tank = sim.entities.get(tankPid)!;
    engage(boss, tank);
    const alivePids = ['A', 'B', 'C'].map((name, i) => {
      const pid = sim.addPlayer('mage', name);
      teleport(sim, pid, origin.x + i, origin.z + 82);
      return pid;
    });
    const deadPid = sim.addPlayer('mage', 'DeadMark');
    const deadPlayer = sim.entities.get(deadPid)!;
    teleport(sim, deadPid, origin.x + 8, origin.z + 82);
    deadPlayer.dead = true;
    deadPlayer.hp = 0;
    const warlockPid = sim.addPlayer('warlock', 'PetOwner');
    teleport(sim, warlockPid, origin.x + 12, origin.z + 82);
    const pet = summonImp(sim, warlockPid);
    teleport(sim, pet.id, origin.x + 14, origin.z + 82);
    boss.nythraxis = {
      phase: 2,
      introSpoken: true,
      transitionStarted: true,
      transitionTimer: 0,
      transitionCues: [],
      transitionReleased: true,
      gravebreakerTimer: 99,
      raiseFallenTimer: 99,
      soulRendTimer: 0,
      soulRendMarks: [],
      soulRendLockout: 0,
      deathlessTimer: 99,
      deathlessCastRemaining: 0,
      deathlessStunRemaining: 0,
      wardChannels: [],
      deathSpoken: false,
      ...QUIET_REDO_MECHANICS,
    };

    sim.tick();

    const marked = boss.nythraxis.soulRendMarks.map((m) => m.playerId);
    expect(marked).toHaveLength(3);
    expect(marked.every((pid) => alivePids.includes(pid) || pid === warlockPid)).toBe(true);
    expect(marked).not.toContain(deadPid);
    expect(marked).not.toContain(pet.id);
    expect(deadPlayer.auras.some((a) => a.id === 'nythraxis_soul_rend')).toBe(false);
    expect(pet.auras.some((a) => a.id === 'nythraxis_soul_rend')).toBe(false);
  });

  it('does not detonate Soul Rend on pets or dead players even if a stale mark exists', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    const tank = sim.entities.get(tankPid)!;
    engage(boss, tank);
    const alivePid = sim.addPlayer('mage', 'AliveMark');
    teleport(sim, alivePid, origin.x, origin.z + 82);
    const alive = sim.entities.get(alivePid)!;
    const deadPid = sim.addPlayer('mage', 'DeadMark');
    const deadPlayer = sim.entities.get(deadPid)!;
    teleport(sim, deadPid, origin.x + 2, origin.z + 82);
    deadPlayer.dead = true;
    deadPlayer.hp = 0;
    const warlockPid = sim.addPlayer('warlock', 'PetOwner');
    const pet = summonImp(sim, warlockPid);
    teleport(sim, pet.id, origin.x + 4, origin.z + 82);
    pet.hp = pet.maxHp;
    boss.nythraxis = {
      phase: 2,
      introSpoken: true,
      transitionStarted: true,
      transitionTimer: 0,
      transitionCues: [],
      transitionReleased: true,
      gravebreakerTimer: 99,
      raiseFallenTimer: 99,
      soulRendTimer: 99,
      soulRendMarks: [
        { playerId: alivePid, remaining: 0 },
        { playerId: deadPid, remaining: 0 },
        { playerId: pet.id, remaining: 0 },
      ],
      soulRendLockout: 0,
      deathlessTimer: 99,
      deathlessCastRemaining: 0,
      deathlessStunRemaining: 0,
      wardChannels: [],
      deathSpoken: false,
      ...QUIET_REDO_MECHANICS,
    };

    const events = sim.tick();

    expect(alive.hp).toBeLessThan(alive.maxHp);
    expect(deadPlayer.hp).toBe(0);
    expect(pet.hp).toBe(pet.maxHp);
    expect(
      events.some(
        (ev) => ev.type === 'damage' && ev.targetId === deadPid && ev.ability === 'Soul Rend',
      ),
    ).toBe(false);
    expect(
      events.some(
        (ev) => ev.type === 'damage' && ev.targetId === pet.id && ev.ability === 'Soul Rend',
      ),
    ).toBe(false);
  });

  it('interrupts Deathless Rage when three players channel the wardstones', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    engage(boss, sim.entities.get(tankPid)!);
    boss.nythraxis = {
      phase: 2,
      introSpoken: true,
      transitionStarted: true,
      transitionTimer: 0,
      transitionCues: [],
      transitionReleased: true,
      gravebreakerTimer: 99,
      raiseFallenTimer: 99,
      soulRendTimer: 99,
      soulRendMarks: [],
      soulRendLockout: 0,
      deathlessTimer: 0,
      deathlessCastRemaining: 0,
      deathlessStunRemaining: 0,
      wardChannels: [],
      deathSpoken: false,
      ...QUIET_REDO_MECHANICS,
    };
    sim.tick();
    expect(boss.castingAbility).toBe('nythraxis_deathless_rage');

    const channels = deathlessChannelObjects(sim, origin);
    expect(channels).toHaveLength(3);
    const channelers = channels.map((ward, i) => {
      const pid = sim.addPlayer('priest', `Ward${i}`);
      teleport(sim, pid, ward.pos.x, ward.pos.z);
      sim.targetEntity(ward.id, pid);
      sim.interact(pid);
      return pid;
    });
    tickSeconds(sim, 6);

    expect(boss.castingAbility).toBeNull();
    expect(boss.nythraxis?.deathlessStunRemaining).toBeGreaterThan(0);
    expect(boss.auras.some((a) => a.id === 'nythraxis_deathless_stun' && a.kind === 'stun')).toBe(
      true,
    );
    expect(channelers.every((pid) => sim.entities.get(pid)!.castingAbility === null)).toBe(true);
    expect(objects(sim, 'bastion_ward_stone', origin)).toHaveLength(3);
    expect(objects(sim, 'soulshard_pillar', origin)).toHaveLength(0);
    expect(origin.x).toBeGreaterThan(3000);
  });

  it('does not reset a wardstone channel when the same player interacts again', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    engage(boss, sim.entities.get(tankPid)!);
    boss.nythraxis = {
      phase: 2,
      introSpoken: true,
      transitionStarted: true,
      transitionTimer: 0,
      transitionCues: [],
      transitionReleased: true,
      gravebreakerTimer: 99,
      raiseFallenTimer: 99,
      soulRendTimer: 99,
      soulRendMarks: [],
      soulRendLockout: 0,
      deathlessTimer: 0,
      deathlessCastRemaining: 0,
      deathlessStunRemaining: 0,
      wardChannels: [],
      deathSpoken: false,
      ...QUIET_REDO_MECHANICS,
    };
    sim.tick();

    const ward = objects(sim, 'bastion_ward_stone', origin)[0];
    const pid = sim.addPlayer('priest', 'WardSpam');
    teleport(sim, pid, ward.pos.x, ward.pos.z);
    sim.targetEntity(ward.id, pid);
    sim.interact(pid);
    tickSeconds(sim, 2);
    const remaining = boss.nythraxis!.wardChannels.find((c) => c.objectId === ward.id)!.remaining;
    expect(remaining).toBeLessThan(4);

    sim.interact(pid);
    expect(boss.nythraxis!.wardChannels.find((c) => c.objectId === ward.id)!.remaining).toBeCloseTo(
      remaining,
    );
  });

  it('does not interrupt Deathless Rage unless all three wardstone channels complete', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    tank.maxHp = 1e7;
    tank.hp = tank.maxHp;
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    engage(boss, tank);
    boss.nythraxis = {
      phase: 2,
      introSpoken: true,
      transitionStarted: true,
      transitionTimer: 0,
      transitionCues: [],
      transitionReleased: true,
      gravebreakerTimer: 99,
      raiseFallenTimer: 99,
      soulRendTimer: 99,
      soulRendMarks: [],
      soulRendLockout: 0,
      deathlessTimer: 0,
      deathlessCastRemaining: 0,
      deathlessStunRemaining: 0,
      wardChannels: [],
      deathSpoken: false,
      ...QUIET_REDO_MECHANICS,
    };
    sim.tick();

    const ward = objects(sim, 'bastion_ward_stone', origin)[0];
    teleport(sim, tankPid, ward.pos.x, ward.pos.z);
    sim.targetEntity(ward.id, tankPid);
    sim.interact(tankPid);
    sim.tick();

    expect(tank.castingAbility).toBe('nythraxis_ward_channel');
    expect(tank.channeling).toBe(true);
    expect(boss.castingAbility).toBe('nythraxis_deathless_rage');
    expect(boss.nythraxis?.wardChannels.every((c) => c.complete)).toBe(false);

    tickSeconds(sim, 6);

    expect(boss.nythraxis?.wardChannels.filter((c) => c.complete)).toHaveLength(1);
    expect(boss.nythraxis?.deathlessStunRemaining).toBe(0);
    tickSeconds(sim, 5);
    expect(boss.castingAbility).toBeNull();
    expect(boss.nythraxis?.deathlessStunRemaining).toBe(0);
    expect(tank.hp).toBeLessThan(tank.maxHp);
  });

  it('does not interrupt Deathless Rage when one player completes all wardstones', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    tank.maxHp = 1e7;
    tank.hp = tank.maxHp;
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    engage(boss, tank);
    boss.nythraxis = {
      phase: 2,
      introSpoken: true,
      transitionStarted: true,
      transitionTimer: 0,
      transitionCues: [],
      transitionReleased: true,
      gravebreakerTimer: 99,
      raiseFallenTimer: 99,
      soulRendTimer: 99,
      soulRendMarks: [],
      soulRendLockout: 0,
      deathlessTimer: 0,
      deathlessCastRemaining: 0,
      deathlessStunRemaining: 0,
      wardChannels: [],
      deathSpoken: false,
      ...QUIET_REDO_MECHANICS,
    };
    sim.tick();

    expect(deathlessChannelObjects(sim, origin)).toHaveLength(3);
    for (const channel of boss.nythraxis!.wardChannels) {
      channel.playerId = tankPid;
      channel.complete = true;
      channel.remaining = 0;
    }
    sim.tick();

    expect(boss.castingAbility).toBe('nythraxis_deathless_rage');
    expect(boss.nythraxis?.deathlessStunRemaining).toBe(0);
    tickSeconds(sim, 10);
    expect(boss.nythraxis?.deathlessStunRemaining).toBe(0);
    expect(tank.hp).toBeLessThan(tank.maxHp);
  });

  it('starts wardstone channels through the object click pickup path', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    engage(boss, sim.entities.get(tankPid)!);
    boss.nythraxis = {
      phase: 2,
      introSpoken: true,
      transitionStarted: true,
      transitionTimer: 0,
      transitionCues: [],
      transitionReleased: true,
      gravebreakerTimer: 99,
      raiseFallenTimer: 99,
      soulRendTimer: 99,
      soulRendMarks: [],
      soulRendLockout: 0,
      deathlessTimer: 0,
      deathlessCastRemaining: 0,
      deathlessStunRemaining: 0,
      wardChannels: [],
      deathSpoken: false,
      ...QUIET_REDO_MECHANICS,
    };
    sim.tick();

    const ward = objects(sim, 'bastion_ward_stone', origin)[0];
    const pid = sim.addPlayer('priest', 'Clicker');
    teleport(sim, pid, ward.pos.x, ward.pos.z);
    expect(sim.pickUpObject(ward.id, pid)).toBe(true);

    const channel = boss.nythraxis!.wardChannels.find((c) => c.objectId === ward.id)!;
    expect(channel.playerId).toBe(pid);
    expect(sim.entities.get(pid)!.castingAbility).toBe('nythraxis_ward_channel');
    expect(ward.lootable).toBe(true);
    expect(
      sim.players.get(pid)!.inventory.some((slot) => slot?.itemId === 'bastion_ward_stone'),
    ).toBe(false);
    expect(sim.pickUpObject(ward.id, pid)).toBe(false);
  });

  it('never leashes/resets when kited — keeps chasing instead of evading home', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    tank.maxHp = 1e7;
    tank.hp = tank.maxHp; // survive so a wipe can't muddy the test
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    engage(boss, tank);
    sim.tick(); // init the encounter
    // drag the boss far from its home (further than any leash) but keep the tank
    // alive in the room; a normal mob would evade — Nythraxis must not.
    teleport(sim, tankPid, origin.x + 150, origin.z + 96);
    boss.pos.x = origin.x + 140;
    boss.pos.z = origin.z + 96;
    boss.prevPos = { ...boss.pos };
    tickSeconds(sim, 3);
    expect(boss.nythraxis).toBeTruthy(); // encounter still live
    expect(boss.dead).toBe(false);
    expect(boss.aiState).not.toBe('evade');
    expect(boss.aiState).not.toBe('idle');
  });

  it('resets only on a full wipe (every player in the arena dead)', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warlock', 'Tank');
    sim.setPlayerLevel(20, tankPid);
    sim.setSpec('demonology', tankPid);
    const remotePid = sim.addPlayer('warlock', 'Remote');
    sim.setPlayerLevel(20, remotePid);
    sim.setSpec('demonology', remotePid);
    sim.partyInvite(remotePid, tankPid);
    sim.partyAccept(remotePid);
    enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    const remote = sim.entities.get(remotePid)!;
    tank.cooldowns.set('army_of_the_dead', 91);
    tank.cooldowns.set('metamorphosis', 151);
    tank.cooldowns.set('reaping_command', 7);
    remote.cooldowns.set('army_of_the_dead', 91);
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    engage(boss, tank);
    sim.tick();
    expect(boss.nythraxis).toBeTruthy();
    boss.hp = Math.floor(boss.maxHp * 0.4); // mid-fight
    tank.dead = true;
    tank.hp = 0; // raid wipes
    tickSeconds(sim, 1);
    expect(boss.nythraxis).toBeUndefined(); // encounter reset
    expect(boss.hp).toBe(boss.maxHp); // back to full
    expect(dist2d(boss.pos, boss.spawnPos)).toBeLessThan(1); // sent home
    expect(boss.inCombat).toBe(false);
    expect(tank.cooldowns.has('army_of_the_dead')).toBe(false);
    expect(tank.cooldowns.has('metamorphosis')).toBe(false);
    expect(tank.cooldowns.get('reaping_command')).toBeGreaterThan(0);
    expect(remote.cooldowns.get('army_of_the_dead')).toBeGreaterThan(0);
  });

  it('does not recover raid cooldowns during a non-wipe encounter reset', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warlock', 'Tank');
    sim.setPlayerLevel(20, tankPid);
    sim.setSpec('demonology', tankPid);
    enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    tank.cooldowns.set('metamorphosis', 151);
    engage(boss, tank);
    sim.tick();
    expect(boss.nythraxis?.attemptParticipantIds).toContain(tankPid);
    const cooldownBeforeReset = tank.cooldowns.get('metamorphosis');

    resetNythraxisEncounter(sim.ctx, boss);

    expect(tank.cooldowns.get('metamorphosis')).toBe(cooldownBeforeReset);
  });

  it('seals the royal door while engaged and reopens it when Nythraxis dies', () => {
    const sim = makeWorld();
    const tankPid = sim.addPlayer('warrior', 'Tank');
    enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    engage(boss, tank);
    sim.tick(); // engage -> encounter live -> door sealed
    const inside = { ...tank.pos };
    sim.leaveDungeon(tankPid);
    expect(dist2d(tank.pos, inside)).toBeLessThan(0.1); // could not flee
    expect(tank.pos.x).toBeGreaterThan(3000);
    // boss dies -> seal lifts
    boss.dead = true;
    boss.hp = 0;
    sim.tick();
    sim.leaveDungeon(tankPid);
    expect(tank.pos.x).toBeLessThan(3000); // back out to Thornpeak
  });

  it('locks raid members to the Nythraxis arena until the next realm-local 3 AM reset', () => {
    // 2025-06-29 12:00 EDT (16:00 UTC). With the server's realm-local reset injected
    // through the lockout seam, the lockout expires at the next US Eastern 3 AM reset
    // (2025-06-30 03:00 EDT == 07:00 UTC), not 24h from the kill.
    let now = Date.UTC(2025, 5, 29, 16, 0, 0);
    const reset = nextRaidResetMs(now);
    const sim = makeWorld(
      () => now,
      (nowMs) => nextRaidResetMs(nowMs),
    );
    const tankPid = sim.addPlayer('warrior', 'Tank');
    enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    engage(boss, tank);
    killMob(sim, boss, tank);
    expect(sim.players.get(tankPid)?.raidLockouts.get('nythraxis_boss_arena')).toBe(reset);

    sim.leaveDungeon(tankPid);
    expect(tank.pos.x).toBeLessThan(3000);
    // The run the tank just cleared stays open to them for loot and corpse
    // runs while its claim is live (instances/raid_return.ts)...
    const cleared = sim.instances.find(
      (i) => i.dungeonId === 'nythraxis_boss_arena' && i.partyKey !== null,
    )!;
    expect(cleared.raidReturnKeys.has(`entity:${tankPid}`)).toBe(true);
    sim.enterDungeon('nythraxis_boss_arena', tankPid);
    expect(tank.pos.x).toBeGreaterThan(3000);
    sim.leaveDungeon(tankPid);
    // ...and once it is freed (the empty-instance reaper's job), the still-locked
    // tank walks into a fresh claim too: no lockout bars the door, it only makes
    // them a loot-less helper (loot/locked_helper_loot.ts) until the reset.
    freeInstance(sim.ctx, cleared);
    sim.enterDungeon('nythraxis_boss_arena', tankPid);
    expect(tank.pos.x).toBeGreaterThan(3000);
    const lockouts = sim.players.get(tankPid)!.raidLockouts;
    const arenaClaim = { dungeonId: 'nythraxis_boss_arena', difficulty: 'normal' } as const;
    expect(holdsClaimLockout(lockouts, arenaClaim, sim.ctx.lockoutNowMs())).toBe(true); // still locked before the reset

    now = reset + 1; // just past the daily reset boundary
    expect(holdsClaimLockout(lockouts, arenaClaim, sim.ctx.lockoutNowMs())).toBe(false); // lockout lifted
  });

  it('the kill locks EVERY raid member, even one who never entered the arena', () => {
    const now = Date.UTC(2025, 5, 29, 16, 0, 0);
    const reset = nextRaidResetMs(now);
    const sim = makeWorld(
      () => now,
      (nowMs) => nextRaidResetMs(nowMs),
    );
    const tankPid = sim.addPlayer('warrior', 'Tank');
    // enterRaid moves only the tank through the door: the raid fills stay at the
    // world spawn, outside the arena and the boss room. A member who released
    // (or camped the door) must still be locked by the kill, or one unlocked
    // raider re-claims the arena for the whole locked raid.
    enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    engage(boss, tank);
    killMob(sim, boss, tank);

    const members = sim.partyOf(tankPid)!.members;
    expect(members.length).toBeGreaterThanOrEqual(5);
    for (const pid of members) {
      // The fills really are outside the arena footprint (never zoned in), so
      // this exercises the party-membership arm, not the position arm.
      if (pid !== tankPid) {
        expect(sim.entities.get(pid)!.pos.x, `fill ${pid} outside`).toBeLessThan(3000);
      }
      expect(sim.players.get(pid)!.raidLockouts.get('nythraxis_boss_arena'), `pid ${pid}`).toBe(
        reset,
      );
    }
  });

  it('a raider who left the raid while parked in a side wing is still locked by the kill', () => {
    const now = Date.UTC(2025, 5, 29, 16, 0, 0);
    const reset = nextRaidResetMs(now);
    const sim = makeWorld(
      () => now,
      (nowMs) => nextRaidResetMs(nowMs),
    );
    const tankPid = sim.addPlayer('warrior', 'Tank');
    const origin = enterRaid(sim, tankPid);
    // Bring one raider inside and park them in the east wing: inside the arena
    // walls (the 260yd boss room) but OUTSIDE the generic 120-wide instance
    // footprint, then have them leave the raid. Neither the group arm nor the
    // footprint arm of the sweep sees them, so only the room-radius union does.
    const wingPid = sim.partyOf(tankPid)!.members.find((pid) => pid !== tankPid)!;
    sim.enterDungeon('nythraxis_boss_arena', wingPid);
    teleport(sim, wingPid, origin.x + 200, origin.z + 82);
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    const wing = sim.entities.get(wingPid)!;
    expect(Math.abs(wing.pos.x - origin.x)).toBeGreaterThan(120); // outside the footprint
    expect(dist2d(wing.pos, boss.spawnPos)).toBeLessThanOrEqual(260); // inside the room
    sim.partyLeave(wingPid);
    expect(sim.partyOf(wingPid)).toBeNull();

    const tank = sim.entities.get(tankPid)!;
    engage(boss, tank);
    killMob(sim, boss, tank);
    expect(sim.players.get(wingPid)!.raidLockouts.get('nythraxis_boss_arena')).toBe(reset);
  });

  it('a heroic kill locks the :heroic key only; a normal run that day is loot-eligible', () => {
    const now = Date.UTC(2025, 5, 29, 16, 0, 0);
    const reset = nextRaidResetMs(now);
    const sim = makeWorld(
      () => now,
      (nowMs) => nextRaidResetMs(nowMs),
    );
    const tankPid = sim.addPlayer('warrior', 'Tank');
    attune(sim, tankPid);
    formRaid(sim, tankPid);
    sim.setDungeonDifficulty('heroic', tankPid);
    sim.enterDungeon('nythraxis_boss_arena', tankPid);
    const tank = sim.entities.get(tankPid)!;
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    engage(boss, tank);
    killMob(sim, boss, tank);

    const meta = sim.players.get(tankPid)!;
    // The kill locked the difficulty-scoped key, never the plain raid key: the
    // two difficulties never consume each other's daily lockout.
    expect(meta.raidLockouts.get('nythraxis_boss_arena:heroic')).toBe(reset);
    expect(meta.raidLockouts.has('nythraxis_boss_arena')).toBe(false);

    // Leave and free the heroic claim so the normal re-entry can claim fresh
    // (the live-claim-wins rule otherwise rejoins the locked heroic instance).
    // Fast-forward the empty-instance reset by marking the claim long-empty and
    // running one reset cycle, rather than ticking out 300 real sim-seconds
    // (6000 ticks), which times the test out under CI load.
    sim.leaveDungeon(tankPid);
    const heroicInst = (sim as any).instances.find(
      (i: any) => i.dungeonId === 'nythraxis_boss_arena' && i.partyKey !== null,
    );
    heroicInst.emptyFor = 100000;
    for (let i = 0; i < 40; i++) sim.tick();
    expect(heroicInst.partyKey).toBeNull(); // the heroic claim actually freed

    // A heroic rerun would make the tank a loot-less helper (the daily
    // lockout is held)...
    const nowMs = sim.ctx.lockoutNowMs();
    const heroicClaim = { dungeonId: 'nythraxis_boss_arena', difficulty: 'heroic' } as const;
    const normalClaim = { dungeonId: 'nythraxis_boss_arena', difficulty: 'normal' } as const;
    expect(holdsClaimLockout(meta.raidLockouts, heroicClaim, nowMs)).toBe(true);
    // ...but a NORMAL run the same day is loot-eligible (independent lockout key).
    expect(holdsClaimLockout(meta.raidLockouts, normalClaim, nowMs)).toBe(false);
    sim.setDungeonDifficulty('normal', tankPid);
    sim.enterDungeon('nythraxis_boss_arena', tankPid);
    expect(tank.pos.x).toBeGreaterThan(3000);
  });

  it('falls back to a flat 24h lockout when the host injects no reset boundary (offline/headless)', () => {
    // The offline browser and the headless RL env omit raidResetMs, so a kill locks for
    // a plain 24h day rather than a realm-local 3 AM reset (the server's behavior).
    const now = 1_000_000;
    const sim = makeWorld(() => now);
    const tankPid = sim.addPlayer('warrior', 'Tank');
    enterRaid(sim, tankPid);
    const tank = sim.entities.get(tankPid)!;
    const boss = mob(sim, 'nythraxis_scourge_of_thornpeak');
    engage(boss, tank);
    killMob(sim, boss, tank);
    expect(sim.players.get(tankPid)?.raidLockouts.get('nythraxis_boss_arena')).toBe(
      now + 24 * 60 * 60 * 1000,
    );
  });

  it('does not allow dueling inside the Nythraxis boss arena', () => {
    const sim = makeWorld();
    const a = sim.addPlayer('warrior', 'Tank');
    const b = sim.addPlayer('mage', 'Mage');
    attune(sim, a);
    attune(sim, b);
    sim.partyInvite(b, a);
    sim.partyAccept(b);
    formRaid(sim, a);
    sim.enterDungeon('nythraxis_boss_arena', a);
    sim.enterDungeon('nythraxis_boss_arena', b);
    const ae = sim.entities.get(a)!;
    const be = sim.entities.get(b)!;
    be.pos = { ...ae.pos, x: ae.pos.x + 3 };
    be.prevPos = { ...be.pos };

    sim.duelRequest(b, a);
    sim.duelAccept(b);

    expect(sim.duelFor(a)).toBeNull();
    expect(sim.duelFor(b)).toBeNull();
  });
});
