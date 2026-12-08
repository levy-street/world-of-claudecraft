// Professions 2.0: ONE real Sim scripted through the deed
// beats end to end, with NO direct grantDeed shortcuts anywhere: every unlock
// below lands through its live site (the craft command, the quest-validated
// attunement, a real masterwork proc, the queued-grant proficiency drain, the
// bite-and-reel fishing loop, the gather-cast rare events, and the corpse
// specimen jackpot). The it-blocks run in file order over the shared sim (the
// keep-ledger idiom), so each beat starts from the world the previous beat
// left behind, exactly like a play session.
//
// Hunted literals: every stochastic beat runs a bounded hunt over the shared
// deterministic rng stream and PINS the observed hit as a literal beside the
// hunt (suite idiom: only the pinned literal is committed). Re-hunt them
// together if PLAYTHROUGH_SEED, an earlier beat, or any draw site upstream
// changes.
import { describe, expect, it } from 'vitest';
import { DEEDS } from '../src/sim/content/deeds';
import { GATHER_NODES } from '../src/sim/content/gather_nodes';
import { LAKE, MOBS } from '../src/sim/data';
import { createMob } from '../src/sim/entity';
import { startFishing } from '../src/sim/professions/fishing';
import { queueGatheringGrant } from '../src/sim/professions/gathering';
import { type PlayerMeta, Sim } from '../src/sim/sim';
import { FISHING_CAST_ID, type SimEvent } from '../src/sim/types';
import { terrainHeight } from '../src/sim/world';
import { completeCorpseHarvest } from './helpers/complete_corpse_harvest';
import { runCraft } from './helpers/enchant_family_cast';

// Re-hunted sequentially at the v0.45 release merge: authored world and wander
// changes compose with permanent craft-quality RNG draws. All grants remain live.
const PLAYTHROUGH_SEED = 4242;
const PAIR = 'weaponcrafting+armorcrafting';
const SMITH_MASTER = 'forgemistress_darva';
const VESTMENTS_RECIPE = 'recipe_eastbrook_ritual_vestments';
const KOI = 'glimmerfin_koi';

const sim = new Sim({ seed: PLAYTHROUGH_SEED, playerClass: 'warrior', autoEquip: true });
const pid = sim.playerId;
const meta = sim.players.get(pid) as PlayerMeta;
function requirePlayer() {
  const entity = sim.entities.get(pid);
  if (!entity) throw new Error('playthrough player entity missing');
  return entity;
}
const player = requirePlayer();

function deedEvents(evs: SimEvent[]): Extract<SimEvent, { type: 'deedUnlocked' }>[] {
  return evs.filter((ev): ev is Extract<SimEvent, { type: 'deedUnlocked' }> => {
    return ev.type === 'deedUnlocked';
  });
}

function moveToNpc(templateId: string): void {
  const npc = [...sim.entities.values()].find((e) => e.templateId === templateId);
  if (!npc) throw new Error(`${templateId} missing`);
  player.pos.x = npc.pos.x + 1;
  player.pos.z = npc.pos.z;
  player.prevPos = { ...player.pos };
}

function teleportTo(x: number, z: number): void {
  player.pos.x = x;
  player.pos.z = z;
  player.pos.y = terrainHeight(x, z, sim.cfg.seed);
  player.prevPos = { ...player.pos };
}

/** Delete every inventory slot holding `itemId` (plain or instance). State
 *  cleanup between hunt iterations only: never draws, never grants. */
function purgeItem(itemId: string): void {
  for (let i = meta.inventory.length - 1; i >= 0; i--) {
    if (meta.inventory[i].itemId === itemId) meta.inventory.splice(i, 1);
  }
}

// The marquee bar, mirrored from server/deeds_records.ts isMarqueeDeed (kept
// inline so this suite stays sim-pure: importing the server module drags the
// db pool into the graph; the REAL predicate agreeing with these inputs is
// pinned in tests/deed_records_table.test.ts, profession exemplar included).
function marqueeBar(deedId: string): boolean {
  const def = DEEDS[deedId];
  return def.renown >= 25 || def.reward !== undefined;
}

describe('scripted playthrough (one sim, live sites only)', () => {
  it('beat 1: the first successful craft lands Made By Hand through the craft command', () => {
    sim.tick(); // settle spawn
    expect(meta.deedsEarned.has('prog_first_craft')).toBe(false);
    sim.addItem('linen_scrap', 3, pid);
    sim.addItem('spider_leg', 1, pid);
    // The vestments recipe gained cloth and thread volume.
    sim.addItem('homespun_cloth', 3, pid);
    sim.addItem('spool_of_thread', 5, pid);
    runCraft(sim, VESTMENTS_RECIPE, false, pid);
    expect(sim.lastCraftResult?.ok).toBe(true);
    // Hunted precondition of the whole run: seed 4242's FIRST craft does not
    // masterwork-proc (base 3 percent), so the Masterwright beat below stays
    // a distinct moment.
    expect(sim.lastCraftResult?.masterwork).toBeUndefined();
    const evs = sim.tick();
    expect(meta.deedsEarned.has('prog_first_craft')).toBe(true);
    expect(deedEvents(evs).some((ev) => ev.deedId === 'prog_first_craft')).toBe(true);
  });

  it('beat 2: the quest-validated attunement is the Craftsworn moment (marquee, titled)', () => {
    const renownBefore = meta.renown;
    moveToNpc(SMITH_MASTER);
    sim.acceptQuest('q_prof_attune_smith', PAIR);
    const qp = sim.questLog.get('q_prof_attune_smith');
    if (!qp) throw new Error('attune quest not accepted');
    qp.counts = [...(qp.resolvedCounts ?? [])];
    qp.state = 'ready';
    moveToNpc(SMITH_MASTER);
    sim.turnInQuest('q_prof_attune_smith');
    expect(meta.archetype.attunedPairs).toContain(PAIR);
    expect(meta.deedStats.counters.attunementsCompleted).toBe(1);
    const evs = sim.tick();
    expect(evs.some((e) => e.type === 'attuned' && e.pairId === PAIR)).toBe(true);
    const ev = deedEvents(evs).find((e) => e.deedId === 'prog_guildsworn');
    expect(ev).toBeDefined();
    expect(ev?.pid).toBe(pid);
    expect(ev?.retro).toBeUndefined(); // a live grant, not the veteran heal
    expect(meta.renown).toBe(renownBefore + 25);
    expect(DEEDS.prog_guildsworn.reward).toEqual({ kind: 'title', text: 'Craftsworn' });
    expect(marqueeBar('prog_guildsworn')).toBe(true);
    // The title reward is immediately selectable (the nameplate surface).
    sim.setActiveTitle('prog_guildsworn', pid);
    expect(meta.activeTitle).toBe('prog_guildsworn');
  });

  it('beats 3 to 5: the armorcrafting ladder lands 50, the Specialist at 75, Grandmaster at 125', () => {
    expect(meta.deedsEarned.has('prog_armorcrafting_50')).toBe(false);
    sim.gainCraftSkill(pid, 'armorcrafting', 50 - meta.craftSkills.armorcrafting);
    sim.ctx.markDeedsDirty(pid);
    sim.tick();
    expect(meta.deedsEarned.has('prog_armorcrafting_50')).toBe(true);
    expect(meta.deedsEarned.has('prog_craft_specialist')).toBe(false);

    sim.gainCraftSkill(pid, 'armorcrafting', 25);
    sim.ctx.markDeedsDirty(pid);
    sim.tick();
    expect(meta.deedsEarned.has('prog_craft_specialist')).toBe(true);
    expect(meta.deedsEarned.has('prog_grandmaster_armorcrafting')).toBe(false);

    sim.gainCraftSkill(pid, 'armorcrafting', 50);
    expect(meta.craftSkills.armorcrafting).toBe(125); // the resolved cap
    sim.ctx.markDeedsDirty(pid);
    const evs = sim.tick();
    expect(meta.deedsEarned.has('prog_grandmaster_armorcrafting')).toBe(true);
    expect(deedEvents(evs).some((ev) => ev.deedId === 'prog_grandmaster_armorcrafting')).toBe(true);
    expect(DEEDS.prog_grandmaster_armorcrafting.reward?.kind).toBe('title');
  });

  it('beat 6: a REAL masterwork proc (skill and specialization pushing chance, hunted) is the Masterwright moment', () => {
    expect(meta.deedsEarned.has('prog_masterwright')).toBe(false);
    // Push the proc chance honestly through its real inputs: tailoring at the
    // 125 cap (tier capability above the recipe's tier plus specialization)
    // and a self-signed reagent each attempt, never by stubbing the proc:
    // 0.03 base + 0.05 tiers-above + 0.02 signed + 0.03 specialized = 0.13.
    sim.gainCraftSkill(pid, 'tailoring', 125 - meta.craftSkills.tailoring);
    let procAt = -1;
    for (let i = 0; i < 120 && procAt < 0; i++) {
      sim.addItemInstance('linen_scrap', { signer: meta.name }, pid);
      sim.addItem('linen_scrap', 1, pid);
      sim.addItem('spider_leg', 1, pid);
      sim.addItem('homespun_cloth', 3, pid);
      sim.addItem('spool_of_thread', 5, pid);
      runCraft(sim, VESTMENTS_RECIPE, false, pid);
      if (!sim.lastCraftResult?.ok)
        throw new Error(`craft ${i} denied: ${sim.lastCraftResult?.reason}`);
      if (sim.lastCraftResult.masterwork === true) procAt = i;
      else purgeItem('eastbrook_ritual_vestments'); // keep the bags clear between attempts
    }
    // Hunted literal (seed 4242, this exact beat order, re-recorded after the
    // craft-cast system landed: craft start/complete split shifts shared-stream
    // draws vs the instant-craft era). Re-hunted for the permanent loot
    // quality roll on crafted outputs (src/sim/loot/fresh_quality_grant.ts):
    // each vestments copy now takes one quality draw (plus five weight draws
    // when it enhances), from beat 1's craft on, so the proc lands on
    // attempt index 5.
    expect(procAt).toBe(4);
    expect(meta.deedStats.counters.masterworksCrafted).toBe(1);
    const evs = sim.tick();
    const ev = deedEvents(evs).find((e) => e.deedId === 'prog_masterwright');
    expect(ev).toBeDefined();
    expect(ev?.retro).toBeUndefined();
    expect(meta.deedsEarned.has('prog_masterwright')).toBe(true);
    expect(DEEDS.prog_masterwright.reward).toEqual({ kind: 'title', text: 'Masterwright' });
    expect(marqueeBar('prog_masterwright')).toBe(true);
    // The proc copy itself is real: a signed masterwork instance in the bags.
    const mw = meta.inventory.find(
      (s) => s.itemId === 'eastbrook_ritual_vestments' && s.instance?.rolled?.masterwork === true,
    );
    expect(mw).toBeDefined();
  });

  it('beats 7 and 8: fishing proficiency 100 and the 200 cap land Old Salt and Master Angler', () => {
    expect(meta.deedsEarned.has('prog_fishing_100')).toBe(false);
    queueGatheringGrant(meta, 'fishing', 100 - meta.gatheringProficiency.fishing);
    sim.tick(); // the live drain applies the grant and sweeps the deeds
    expect(meta.gatheringProficiency.fishing).toBe(100);
    expect(meta.deedsEarned.has('prog_fishing_100')).toBe(true);
    expect(meta.deedsEarned.has('prog_master_angler')).toBe(false);

    queueGatheringGrant(meta, 'fishing', 100);
    const evs = sim.tick();
    expect(meta.gatheringProficiency.fishing).toBe(200); // fishing's cap
    expect(deedEvents(evs).some((ev) => ev.deedId === 'prog_master_angler')).toBe(true);
    expect(DEEDS.prog_master_angler.reward).toEqual({ kind: 'title', text: 'Master Angler' });
    expect(marqueeBar('prog_master_angler')).toBe(true);
  });

  it('beat 9: Master Gatherer completes WITH fishing as one of its three', () => {
    expect(meta.deedsEarned.has('prog_master_gatherer')).toBe(false);
    queueGatheringGrant(meta, 'mining', 100 - meta.gatheringProficiency.mining);
    queueGatheringGrant(meta, 'logging', 100 - meta.gatheringProficiency.logging);
    sim.tick();
    // Herbalism is still untouched at the moment of the grant, so fishing is
    // provably the third profession of the any-three trigger.
    expect(meta.gatheringProficiency.herbalism).toBe(0);
    expect(meta.deedsEarned.has('prog_master_gatherer')).toBe(true);
  });

  it('beat 10: a bite left to expire gets away: no catch, no collection credit', () => {
    // The negative half of the bite-and-reel contract, and the standing proof
    // that col_glimmerfin below cannot land without the reel: a session whose
    // reel window expires loses the catch outright (one bite-delay draw spent,
    // no table draw, nothing granted).
    teleportTo(LAKE.x, LAKE.z - LAKE.radius - 2);
    player.facing = 0; // due north, into the lake
    // #2343: casting a line needs tackle in bags. The simple pole satisfies
    // the implement gate and is mechanically identical to bare hands after it
    // (effective tier 1), so the hunted session literals below are untouched
    // (addItem draws no rng).
    sim.addItem('simple_fishing_pole', 1, pid);
    // Stagecraft, not the contract under test: this seed's shoreline murloc
    // pack mauls a level-1 angler mid-session (fishing refuses in combat and
    // a dead player cannot cast), so the LOCAL pack is laid to rest first,
    // dead with a far respawn, the same corpse shaping the specimen beat
    // uses. The bite-and-reel contract below still runs over the real
    // ticking world.
    for (const e of sim.entities.values()) {
      if (e.kind !== 'mob' || e.dead) continue;
      const dx = e.pos.x - player.pos.x;
      const dz = e.pos.z - player.pos.z;
      if (dx * dx + dz * dz < 60 * 60) {
        e.dead = true;
        e.aiState = 'dead';
        e.hp = 0;
        e.respawnTimer = 9999;
        e.corpseTimer = 9999;
      }
    }
    const koiBefore = sim.countItem(KOI, pid);
    startFishing(sim.ctx, player, meta);
    expect(player.castingAbility).toBe(FISHING_CAST_ID);
    const drained: SimEvent[] = [];
    let guard = 0;
    while (player.fishReelDeadlineTick === 0 && guard++ < 400) drained.push(...sim.tick());
    expect(player.fishReelDeadlineTick).toBeGreaterThan(0); // the bite fired
    expect(drained.some((e) => e.type === 'fishingBite')).toBe(true);
    // Never reel: run the window out to the got-away arm.
    guard = 0;
    while (player.castingAbility === FISHING_CAST_ID && guard++ < 400) drained.push(...sim.tick());
    expect(drained.some((e) => e.type === 'fishingGotAway')).toBe(true);
    expect(drained.some((e) => (e as { type: string }).type === 'fishingResult')).toBe(false);
    expect(sim.countItem(KOI, pid)).toBe(koiBefore);
    expect(meta.deedsEarned.has('col_glimmerfin')).toBe(false);
  });

  // 90s budget: the merged re-hunted koi session sits at index 9 in the shared
  // stream, and every session ticks the REAL world to its bite.
  // Raised timeout (the climb_slope idiom): this beat drives thousands of
  // REAL world ticks (10 bite-and-reel sessions plus bounded combat waits),
  // which overruns the 5s default under CI/core contention; every loop is
  // guard-bounded, so a genuine hang still terminates into a failed pin.
  it('beat 11: the koi lands through the REAL bite-and-reel loop and the deed fires on the catch', {
    timeout: 90_000,
  }, () => {
    // The rare catch is a skill-scaled row now (content/items.ts): its weight
    // is 1 in a hundred at band 0 and 6 at band 2. This angler is already at
    // fishing's cap (beat 9) but has been fishing on the starter pole, which
    // holds the effective band at 0 through the silent rod cap. The top rod is
    // what lets the band they earned actually pay, which is the whole point of
    // the row, so the hunt runs with it in the bags.
    sim.addItem('silverstream_fishing_rod', 1, pid);
    let koiSession = -1;
    let sawBiteOnKoiSession = false;
    for (let s = 0; s < 120 && koiSession < 0; s++) {
      // A wandering mob can tag the shore: fishing refuses in combat, so wait
      // it out (bounded); the pinned session literal locks whatever the
      // deterministic world does here.
      let guard = 0;
      while (player.inCombat && guard++ < 2000) sim.tick();
      const before = sim.countItem(KOI, pid);
      startFishing(sim.ctx, player, meta);
      if (player.castingAbility !== FISHING_CAST_ID) throw new Error(`session ${s} did not cast`);
      // Tick the REAL world to the drawn bite (the lifecycle fires it and
      // arms the server-authoritative reel window).
      guard = 0;
      let bit = false;
      while (player.fishReelDeadlineTick === 0 && guard++ < 400) {
        if (sim.tick().some((e) => e.type === 'fishingBite')) bit = true;
      }
      if (player.fishReelDeadlineTick === 0) throw new Error(`session ${s} never bit`);
      // Reel inside the window: the table draw resolves the catch NOW.
      startFishing(sim.ctx, player, meta);
      expect(player.castingAbility).toBeNull(); // the reel ended the session
      if (sim.countItem(KOI, pid) > before) {
        koiSession = s;
        sawBiteOnKoiSession = bit;
      }
    }
    // Hunted literal (seed 4242, after every beat above), re-recorded with the
    // craft-cast system: shared-stream draws shift vs the instant-craft era.
    // Re-hunted 2026-08 for the Eastbrook harbor move (layout v3, d19aa33f76,
    // docs/design/eastbrook-revamp/site-plan.md): the relocated town, camps,
    // harbor decks, and retuned terrain shift the world-gen draws and every
    // shared-stream index downstream. Re-hunted again 2026-08 for the round 3
    // town refinement (re-threaded roads, three decor props promoted to layout
    // buildings, retuned terrain stamps): roads, props, and terrain are
    // world-gen inputs, so the same shared-stream shift applies; the koi now
    // lands on session index 9. Re-hunted once more for owner refinement
    // rounds 6 and 6b (the boar and bandit camps traded ground, the harbour
    // quarter and churchyard landed, the quay was regraded and re-berthed, the
    // Collapsed Reliquary delve and its POI moved to the Mirror Lake shore, and
    // three town NPCs were redistributed): all of those are world-gen inputs,
    // so the shared stream forks again. Re-hunted once more for owner round 6b
    // (Gorrak's camp and its dressing rejoined the main bandit band, the
    // duplicate Vale Chapel graveyard retired with its spirit healer, and the
    // market stalls and four town NPCs moved), all world-gen inputs again.
    // Re-hunted once more for the Drakelands site swap
    // (docs/design/drakelands-improvements/plan.md: the Last Keep's castle
    // removed to flat land on the old Trollmoot rise, the trolls and their
    // henge onto the old keep grounds, Wyrmwatch's dressing stripped, roads
    // re-aimed): terrain pads, props, camps, and roads are all world-gen
    // inputs, so the shared stream forks again; the koi now lands on
    // session index 37. Re-hunted for the release/v0.43.0 merge into
    // feature/world-quests: the playtest move of one Evergarden hedge_knight camp
    // out of the wisp maze (c43178a68c) forks the shared stream, and moving that
    // camp back restores every release literal in this file (verified); the koi
    // now lands on session index 17. Re-hunted for the four built dungeon
    // entrances (src/sim/*_entrance.ts): their colliders push the spawn point of
    // three neighbouring world mobs, the Wildheart Basin door moved and the Idol
    // Guardian's camp with it, and every world mob's idle wander draws from the
    // shared stream, so it forks again; the koi now lands on session index 3.
    // Re-hunted for the Fenbridge rebuild (painted buildings, the open ring,
    // walk-in floors, re-threaded streets and lamps): colliders, roads and
    // walkable ground near the town are world-gen inputs, so the shared stream
    // forks again; the koi now lands on session index 14. Re-hunted for the
    // Mirefen mudfin huts becoming solid walls (src/sim/mudfin_huts.ts): the
    // camp murlocs' idle wander now settles on other ticks, so the shared
    // stream forks again; the koi now lands on session index 18. Re-hunted for
    // the wander fix around those huts (an idle pick inside a hut wall is
    // skipped for one more pause, mob/locomotion.ts): the murlocs' wander draws
    // move, so the shared stream forks again; the koi now lands on session index 3.
    // Re-hunted for the hand-built town lots and props (every town building on
    // the main map rebuilt on the same walls with a room of its own, and the
    // props, lamps and castle pieces remade: scripts/assets/eastbrook_houses/):
    // building annexes, prop colliders and the trees and rocks the live-world
    // document clears round the placed houses are world-gen inputs, so the
    // shared stream forks again; the koi now lands on session index 3.
    // Re-hunted for trunks that collide at their species' width
    // (src/sim/tree_species.ts: a great oak or a colossus is three times the
    // one slim circle every tree had) and the six trees cleared where that
    // width closed something authored (src/sim/decoration_exclusions.ts): tree
    // colliders are world-gen inputs every wandering mob walks round, so the
    // shared stream forks again; the koi now lands on session index 16.
    expect(koiSession).toBe(16);
    expect(sawBiteOnKoiSession).toBe(true); // the celebration follows the bite moment
    expect(meta.deedsEarned.has('col_glimmerfin')).toBe(false); // grant sweeps at the tick tail
    const evs = sim.tick();
    const ev = deedEvents(evs).find((e) => e.deedId === 'col_glimmerfin');
    expect(ev).toBeDefined();
    expect(meta.deedsEarned.has('col_glimmerfin')).toBe(true);
  });

  it('beats 12 to 14: every node rare-find deed lands through its real gather-cast event', () => {
    // Bank the run's loot: the hunts need free bags for the x5 windfalls, and
    // no later beat reads the inventory. Pure state cleanup, zero draws.
    meta.inventory.length = 0;
    // Hunted literals (seed 4242, after every beat above, re-recorded after
    // the zones 1-3 quest-dedupe content pass: its added camps, mobs, and
    // items move every shared-stream draw downstream, the same cause as that
    // pass's parity scenario re-hunt): the harvest index where each flavor's
    // 1-in-90 event fires under the shared stream.
    // #2343: each hunt's harvest needs its profession's tool in bags. The
    // tier-1 tools ride the whole beat (purgeItem never touches them) and
    // addItem draws no rng, so the hunted hitAt literals hold.
    sim.addItem('copper_mining_pick', 1, pid);
    sim.addItem('handaxe', 1, pid);
    sim.addItem('gathering_sickle', 1, pid);
    // Hunted literals (seed 4242, after every beat above): the harvest index
    // where each flavor's 1-in-90 event fires under the shared stream.
    // Re-hunted 2026-08 for the Copper Dig headland relocation
    // (docs/design/eastbrook-revamp/master-plan.md), then again on the
    // castle-wave merged base: the moved camps, veins, road, and terrain
    // shift the world-gen draws and so every shared-stream index downstream,
    // the same cause as the quest-dedupe re-record above.
    // Re-hunted again 2026-08 for the Eastbrook harbor move (layout v3,
    // d19aa33f76, docs/design/eastbrook-revamp/site-plan.md): the relocated
    // town, camps, harbor decks, and retuned terrain shift the world-gen
    // draws, the same cause as the dig-headland re-record. Re-hunted once more
    // 2026-08 for the round 3 town refinement (re-threaded roads, three decor
    // props promoted to layout buildings, retuned terrain stamps), the same
    // cause again. Re-hunted for owner refinement rounds 6 and 6b (camps
    // traded ground, the harbour quarter and churchyard landed, the quay was
    // regraded and re-berthed, the delve and its POI moved to the Mirror Lake
    // shore, three town NPCs were redistributed), the same cause once more:
    // every index below is re-recorded in order, because each hunt's own loop
    // length feeds the next one's stream position.
    // Re-hunted a final time for owner round 6b's own wave: Gorrak's camp and
    // its tents, crates and fire rejoined the main bandit band northeast, the
    // duplicate Vale Chapel graveyard retired (one fewer spirit healer in the
    // world), and the market stalls plus four town NPCs moved. All world-gen
    // inputs, so the shared stream forks again and all three indices below
    // were re-recorded ONE AT A TIME, in order, each after the one above it
    // was already green. Re-recorded the same way for the Drakelands site
    // swap (the keep castle out, the sites traded, Wyrmwatch stripped): the
    // reshaped world moves every shared-stream index downstream. Re-recorded in
    // order once more for the release/v0.43.0 merge into feature/world-quests,
    // for the moved Evergarden hedge_knight camp (c43178a68c) named above.
    // Re-recorded in order, one at a time, for the four built dungeon entrances
    // named at the koi hunt above (195, 61, 132 to 45, 0, 14). The heartwood's
    // 0 was a real first-harvest hit of the 1-in-90 event, not a skipped hunt.
    // Re-recorded in order, one at a time, for the Fenbridge rebuild named at
    // the koi hunt above (45, 0, 14 to 26, 44, 67). Re-recorded in order for
    // the solid Mirefen mudfin huts named at the koi hunt above (26, 44, 67 to
    // 17, 38, 48). Re-recorded in order for the wander fix around those huts
    // named at the koi hunt above (17, 38, 48 to 25, 59, 7).
    // Re-recorded in order after composing the permanent loot-quality craft
    // draws with the current release world/combat stream. The real gather
    // events land at 114, 169 and 20, after the merged koi session at 9.
    // Re-recorded in order, one at a time, for the hand-built town lots and
    // props named at the koi hunt above (69, 157, 21 to 19, 125, 105).
    // Re-recorded in order, one at a time, for the species-wide trunk colliders
    // named at the koi hunt above (19, 125, 105 to 282, 5, 47).
    const hunts: { nodeId: string; deedId: string; itemId: string; hitAt: number }[] = [
      { nodeId: 'ore_eastbrook_1', deedId: 'col_pristine_vein', itemId: 'copper_ore', hitAt: 282 },
      {
        nodeId: 'wood_eastbrook_1',
        deedId: 'col_ancient_heartwood',
        itemId: 'ironbark_log',
        hitAt: 5,
      },
      {
        nodeId: 'herb_eastbrook_1',
        deedId: 'col_moonlit_bloom',
        itemId: 'silverleaf_herb',
        hitAt: 47,
      },
    ];
    for (const hunt of hunts) {
      const node = GATHER_NODES.find((n) => n.id === hunt.nodeId);
      if (!node) throw new Error(`missing node ${hunt.nodeId}`);
      teleportTo(node.pos.x, node.pos.z);
      expect(meta.deedsEarned.has(hunt.deedId)).toBe(false);
      // The visit mark is absent going in (a read, zero draws), so this hunt
      // observes its own gather-cast event, never a mark from an earlier beat.
      expect(meta.deedStats.visited.has(`gather_event:${hunt.deedId.slice(4)}`)).toBe(false);
      let hitAt = -1;
      for (let i = 0; i < 2000 && hitAt < 0; i++) {
        // Session-only cooldown and bag state reset per iteration, so every
        // pass is a clean granted harvest advancing ONLY the shared stream
        // (the gather_rare_events.test.ts hunt idiom).
        purgeItem(hunt.itemId);
        delete meta.nodeHarvestReadyAt[hunt.nodeId];
        if (!sim.harvestNode(hunt.nodeId, undefined, pid))
          throw new Error(`${hunt.nodeId} cast denied`);
        player.castingAbility = null;
        player.castRemaining = 0;
        sim.ctx.completeGatherCast(player, meta);
        if (meta.deedStats.visited.has(`gather_event:${hunt.deedId.slice(4)}`)) hitAt = i;
      }
      expect(hitAt, hunt.deedId).toBe(hunt.hitAt);
      const renownBefore = meta.renown;
      const evs = sim.tick(); // the visit mark sweeps at the tail
      expect(meta.deedsEarned.has(hunt.deedId)).toBe(true);
      // Luck-based finds are renown 0 by doctrine: THIS deed's grant paid
      // nothing (incidental discovery deeds from the windfall loot, e.g. a
      // first epic-quality roll, can land beside it and pay their own).
      expect(DEEDS[hunt.deedId].renown).toBe(0);
      const paid = deedEvents(evs).reduce((sum, ev) => sum + DEEDS[ev.deedId].renown, 0);
      expect(meta.renown).toBe(renownBefore + paid);
    }
  });

  it('beat 15: the perfect specimen jackpot lands through the real corpse harvest', () => {
    expect(meta.deedsEarned.has('col_perfect_specimen')).toBe(false);
    // A dead harvestable wolf at the player's feet (the corpse_harvest_sim
    // idiom); the claim is reset per attempt so each pass re-runs the REAL
    // harvest command with its one tier roll and one rarity roll.
    const template = MOBS.forest_wolf;
    const mob = createMob(987654, template, template.maxLevel, {
      x: player.pos.x,
      y: player.pos.y,
      z: player.pos.z,
    });
    mob.dead = true;
    mob.aiState = 'dead';
    mob.corpseTimer = 9999;
    mob.respawnTimer = 9999;
    sim.entities.set(mob.id, mob);
    sim.addItem('field_kit', 1, pid);
    // The stored preference concentrates the real cast on hide alone (the old
    // per-call `['hide']` override no longer exists post-PR3).
    sim.setHarvestPreference('rough_hide', pid);
    let hitAt = -1;
    for (let i = 0; i < 400 && hitAt < 0; i++) {
      mob.harvestClaimedBy = null;
      // Reset the corpse's window each attempt: only the specimen-roll retry
      // is under test here, never decay across hundreds of real casts.
      mob.corpseTimer = 9999;
      purgeItem('rough_hide');
      const result = completeCorpseHarvest(sim, mob.id, pid);
      if (!result.started) throw new Error('corpse harvest cast refused');
      if (sim.countItem('pristine_hide', pid) > 0) hitAt = i;
    }
    // Hunted literal (seed 4242, after every beat above), measured directly
    // against the merged tree: combining the real HARVEST_CAST_SECONDS cast
    // (Intentional Gathering PR3) with the release's Eastbrook/Drakelands
    // world-layout re-hunt yields 2; the release/v0.43.0 merge into
    // feature/world-quests yields 9 (the moved hedge_knight camp, c43178a68c);
    // the four built dungeon entrances (named at the koi hunt above) yield 1;
    // the Fenbridge rebuild (named at the koi hunt above) yields 3; the grand
    // painted towns and the Mirefen tavern (#4525) yield 5; the solid Mirefen
    // mudfin huts (named at the koi hunt above) yield 7; the wander fix around
    // those huts (named at the koi hunt above) yields 0, a real first-harvest
    // hit (hitAt starts at -1), not a skipped hunt; the hand-built town lots
    // and props (named at the koi hunt above) yield 1; the species-wide trunk
    // colliders (named at the koi hunt above) yield 4.
    expect(hitAt).toBe(4);
    const specimen = meta.inventory.find((s) => s.itemId === 'pristine_hide');
    // The signature rides materialSources, not instance.signer (the two are
    // mutually exclusive; corpse_harvest_grant.test.ts / corpse_harvest_sim.test.ts
    // pin the same shape for a signed specimen grant).
    expect(specimen?.materialSources).toEqual([{ source: { signer: meta.name }, count: 1 }]);
    expect(meta.deedStats.visited.has('gather_event:perfect_specimen')).toBe(true);
    // Reliquary field-note trophy reuses the same gather_event:* id.
    expect(meta.reliquary.marks.has('gather_event:perfect_specimen')).toBe(true);
    sim.tick();
    expect(meta.deedsEarned.has('col_perfect_specimen')).toBe(true);
    sim.entities.delete(mob.id);
  });

  // Basic universal profession deeds (issue #2055): one rare-or-better craft
  // per craft on the ring lands that craft's milestone. Output quality is a
  // static fact of the recipe's result def (the Professions 2.0 output roll
  // is retired), so every craft below succeeds on the first attempt: no
  // hunt needed, unlike the masterwork proc beat. Four recipes are
  // grandfathered (TOOL_RECIPES/CASTER_HUB_RECIPES, no acquisition list):
  // materials and station presence alone unlock them. The other three ship
  // only trainer-taught rare recipes, so this beat trains each for real
  // through sim.trainRecipe before crafting it; the copper grant and the
  // direct craft-skill bumps are preconditions only (exactly the beats-3-to-5
  // idiom above), never the deed's own trigger.
  it('beat 16: every craft with a rare-tier recipe lands its per-craft rare-tier milestone', () => {
    const rareDeedIds = [
      'prog_engineering_rare',
      'prog_alchemy_rare',
      'prog_cooking_rare',
      'prog_leatherworking_rare',
      'prog_tailoring_rare',
      'prog_weaponcrafting_rare',
      'prog_armorcrafting_rare',
    ];
    for (const id of rareDeedIds) expect(meta.deedsEarned.has(id), id).toBe(false);
    // Free the bags: the earlier gather/fishing/harvest beats leave a full
    // hold, and this beat needs room for seven crafted outputs plus reagents.
    meta.inventory.length = 0;

    moveToNpc('tinker_gizzel'); // engineering: station_eastbrook_toolworks
    sim.addItem('fine_iron_ore', 4, pid);
    sim.addItem('mithril_mining_pick', 1, pid);
    runCraft(sim, 'recipe_thorium_mining_pick', false, pid);
    expect(sim.lastCraftResult?.ok, 'engineering craft').toBe(true);
    expect(sim.lastCraftResult?.quality, 'engineering craft').toBe('rare');

    moveToNpc('weaver_ottilie'); // tailoring: station_eastbrook_loom
    sim.addItem('sunpetal_herb', 2, pid);
    sim.addItem('goldleaf_herb', 2, pid);
    sim.addItem('pristine_silk', 2, pid);
    sim.addItem('spider_silk', 4, pid);
    sim.addItem('spool_of_thread', 2, pid);
    runCraft(sim, 'recipe_wardweave_cowl', false, pid);
    expect(sim.lastCraftResult?.ok, 'tailoring craft').toBe(true);
    expect(sim.lastCraftResult?.quality, 'tailoring craft').toBe('rare');

    moveToNpc('tanner_hesk'); // leatherworking: station_fenbridge_tannery
    sim.addItem('thorium_ore', 6, pid);
    sim.addItem('pristine_hide', 3, pid);
    sim.addItem('rough_hide', 2, pid);
    sim.addItem('tanning_agent', 1, pid);
    runCraft(sim, 'recipe_duskhide_wraps', false, pid);
    expect(sim.lastCraftResult?.ok, 'leatherworking craft').toBe(true);
    expect(sim.lastCraftResult?.quality, 'leatherworking craft').toBe('rare');

    moveToNpc(SMITH_MASTER); // armorcrafting: station_eastbrook_forge
    sim.addItem('thorium_ore', 7, pid);
    sim.addItem('smithing_flux', 5, pid);
    runCraft(sim, 'recipe_sootscale_mantle', false, pid);
    expect(sim.lastCraftResult?.ok, 'armorcrafting craft').toBe(true);
    expect(sim.lastCraftResult?.quality, 'armorcrafting craft').toBe('rare');

    // The remaining three crafts ship only trainer-taught rare recipes
    // (skillReq 50, so teachTierMet needs tier 2). A flat copper grant funds
    // every training fee (a pure gold-sink precondition; trainRecipe itself
    // still charges it for real).
    meta.copper += 100000;

    sim.gainCraftSkill(pid, 'weaponcrafting', 50);
    moveToNpc(SMITH_MASTER); // weaponcrafting is also taught at the forge
    sim.trainRecipe('recipe_thorium_warblade', pid);
    expect(meta.lastTrainResult?.ok, 'weaponcrafting train').toBe(true);
    sim.addItem('thorium_ore', 4, pid);
    sim.addItem('iron_ore', 2, pid);
    sim.addItem('smithing_flux', 2, pid);
    runCraft(sim, 'recipe_thorium_warblade', false, pid);
    expect(sim.lastCraftResult?.ok, 'weaponcrafting craft').toBe(true);
    expect(sim.lastCraftResult?.quality, 'weaponcrafting craft').toBe('rare');

    sim.gainCraftSkill(pid, 'cooking', 50);
    moveToNpc('cook_marlow'); // cooking: station_eastbrook_kitchens
    sim.trainRecipe('recipe_silvered_carp_supper', pid);
    expect(meta.lastTrainResult?.ok, 'cooking train').toBe(true);
    sim.addItem('raw_stonescale_carp', 3, pid);
    sim.addItem('raw_mirror_trout', 1, pid);
    // The rice bed the provisioning supply line (Phase 11g) added to this bill.
    // These grants are literal, not derived from recipe.reagents, so they do
    // not self-heal when a bill grows.
    sim.addItem('marsh_rice', 2, pid);
    sim.addItem('goldleaf_herb', 1, pid);
    sim.addItem('cooking_salt', 1, pid);
    runCraft(sim, 'recipe_silvered_carp_supper', false, pid);
    expect(sim.lastCraftResult?.ok, 'cooking craft').toBe(true);
    expect(sim.lastCraftResult?.quality, 'cooking craft').toBe('rare');

    sim.gainCraftSkill(pid, 'alchemy', 50);
    moveToNpc('alchemist_verane'); // alchemy: station_highwatch_apothecary
    sim.trainRecipe('recipe_sunpetal_mana_draught', pid);
    expect(meta.lastTrainResult?.ok, 'alchemy train').toBe(true);
    sim.addItem('sunpetal_herb', 2, pid);
    sim.addItem('goldleaf_herb', 1, pid);
    sim.addItem('glass_vial', 1, pid);
    runCraft(sim, 'recipe_sunpetal_mana_draught', false, pid);
    expect(sim.lastCraftResult?.ok, 'alchemy craft').toBe(true);
    expect(sim.lastCraftResult?.quality, 'alchemy craft').toBe('rare');

    // Every mark sweeps at the tick tail, all seven in one grant pass.
    for (const id of rareDeedIds) expect(meta.deedsEarned.has(id), id).toBe(false);
    const evs = sim.tick();
    const firedIds = deedEvents(evs).map((ev) => ev.deedId);
    for (const id of rareDeedIds) {
      expect(firedIds, id).toContain(id);
      expect(meta.deedsEarned.has(id), id).toBe(true);
      expect(DEEDS[id].renown, id).toBe(10);
      expect(DEEDS[id].reward, id).toBeUndefined();
    }
  });

  it('epilogue: the whole playthrough earned every beat deed exactly once', () => {
    const earned = [
      'prog_first_craft',
      'prog_guildsworn',
      'prog_armorcrafting_50',
      'prog_craft_specialist',
      'prog_grandmaster_armorcrafting',
      'prog_masterwright',
      'prog_fishing_100',
      'prog_master_angler',
      'prog_master_gatherer',
      'col_glimmerfin',
      'col_pristine_vein',
      'col_ancient_heartwood',
      'col_moonlit_bloom',
      'col_perfect_specimen',
      'prog_engineering_rare',
      'prog_alchemy_rare',
      'prog_cooking_rare',
      'prog_leatherworking_rare',
      'prog_tailoring_rare',
      'prog_weaponcrafting_rare',
      'prog_armorcrafting_rare',
    ];
    for (const id of earned) expect(meta.deedsEarned.has(id), id).toBe(true);
    // deedsEarned is a Map, so "exactly once" is structural; the renown total
    // equals the catalog sum of the earned set (grantDeed's incremental
    // bookkeeping never drifted across the run).
    const expected = [...meta.deedsEarned.keys()].reduce((sum, id) => sum + DEEDS[id].renown, 0);
    expect(meta.renown).toBe(expected);
  });
});
