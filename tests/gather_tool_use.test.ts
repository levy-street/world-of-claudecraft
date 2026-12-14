// Gathering-tool item use (#2343): clicking a pick/axe/sickle works the
// nearest matching node like an interact press. Drives the sim command body
// (useGatherToolItem via Sim.useItem) end to end on a real Sim, plus the
// pure client helpers in src/game/gather_tool_use.ts that main.ts's bag-click
// hook composes (gatherToolProfessionFor / nearestGatherNodeForProfession).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  gatherToolProfessionFor,
  nearestGatherNodeForProfession,
} from '../src/game/gather_tool_use';
import { ITEMS } from '../src/sim/data';
import { Sim } from '../src/sim/sim';
import { GATHER_CAST_ID, type GatherNodeDef, INTERACT_RANGE } from '../src/sim/types';
import { placeAtHarvestSpot, siteNodeId, standSiteNode } from './helpers/harvest_spot';

function makeWorld() {
  return new Sim({ seed: 42, playerClass: 'warrior', noPlayer: true });
}

function mustEntity(sim: Sim, pid: number) {
  const entity = sim.entities.get(pid);
  if (!entity) throw new Error(`missing entity ${pid}`);
  return entity;
}

// Two Eastbrook vein sites. A site node stands on one surveyed spot as one grade
// (professions/wood_trees.ts), so a fixture stands it first (grade 1: copper, tool
// tier 1) and then teleports onto where it lives now.
const VEIN_1 = siteNodeId('ore', 'eastbrook_vale', 1);
const VEIN_2 = siteNodeId('ore', 'eastbrook_vale', 2);

function teleportOntoNode(sim: Sim, pid: number, nodeId: string) {
  standSiteNode(sim, nodeId, 1);
  placeAtHarvestSpot(sim, pid, nodeId);
}

// Surveyed vein sites never share a spot inside INTERACT_RANGE, so the
// ready-versus-nearer tiebreak cannot be staged on real spots. This stages it on
// the live list itself: vein 2 is reported standing exactly INTERACT_RANGE from
// vein 1 (inclusive reach) through the one read every harvest path uses
// (WoodTreeState.liveNodes), so the scan, the cast start and the completion all
// see the same world.
function standVein2BesideVein1(sim: Sim) {
  const v1 = standSiteNode(sim, VEIN_1, 1);
  const v2 = standSiteNode(sim, VEIN_2, 1);
  const beside: GatherNodeDef = { ...v2, pos: { x: v1.pos.x, z: v1.pos.z + INTERACT_RANGE } };
  const real = sim.woodTrees.liveNodes.bind(sim.woodTrees);
  vi.spyOn(sim.woodTrees, 'liveNodes').mockImplementation((moves) =>
    real(moves).map((n) => (n.id === VEIN_2 ? beside : n)),
  );
}

function despawnMobs(sim: Sim) {
  for (const e of sim.entities.values()) {
    if (e.kind !== 'mob') continue;
    e.dead = true;
    e.hp = 0;
    e.aiState = 'dead';
    e.respawnTimer = 9999;
    e.corpseTimer = 9999;
    e.inCombat = false;
  }
}

// The completeCastNow idiom from tests/gather_node_harvest.test.ts: resolve a
// running gather cast synchronously with zero world ticks in between.
function completeCastNow(sim: Sim, pid: number) {
  const p = mustEntity(sim, pid);
  const meta = sim.players.get(pid);
  if (!meta) throw new Error(`missing player meta ${pid}`);
  p.castingAbility = null;
  p.castRemaining = 0;
  sim.ctx.completeGatherCast(p, meta);
}

describe('useGatherToolItem via Sim.useItem (the sim command body)', () => {
  it('using a pick beside a ready vein starts the standard gather cast, draw-free', () => {
    const sim = makeWorld();
    const pid = sim.addPlayer('warrior', 'Prospector');
    teleportOntoNode(sim, pid, VEIN_1);
    sim.addItem('copper_mining_pick', 1, pid);
    despawnMobs(sim);
    let draws = 0;
    sim.rng.setObserver(() => draws++);
    try {
      sim.useItem('copper_mining_pick', pid);
    } finally {
      sim.rng.setObserver(null);
    }
    const p = mustEntity(sim, pid);
    expect(p.castingAbility).toBe(GATHER_CAST_ID);
    expect(p.castTotal).toBe(2.5); // a tier-1 pick at a tier-1 vein: base cast
    expect(p.gatherCastNodeId).toBe(VEIN_1);
    expect(draws).toBe(0); // draws happen at completion, never at the click
  });

  it('prefers a ready node over a nearer one still respawning for this player', () => {
    // Vein 2 stands exactly INTERACT_RANGE from vein 1 (inclusive), so standing
    // ON vein 1 keeps both in reach. Harvest vein 1, then click the pick again
    // from the same spot: the spent vein 1 is nearer, the ready vein 2 must win.
    const sim = makeWorld();
    const pid = sim.addPlayer('warrior', 'Prospector');
    standVein2BesideVein1(sim);
    placeAtHarvestSpot(sim, pid, VEIN_1);
    sim.addItem('copper_mining_pick', 1, pid);
    despawnMobs(sim);
    sim.useItem('copper_mining_pick', pid);
    expect(mustEntity(sim, pid).gatherCastNodeId).toBe(VEIN_1);
    completeCastNow(sim, pid);
    expect(sim.nodeHarvestableByMeFor(VEIN_1, pid)).toBe(false);
    sim.useItem('copper_mining_pick', pid);
    const p = mustEntity(sim, pid);
    expect(p.castingAbility).toBe(GATHER_CAST_ID);
    expect(p.gatherCastNodeId).toBe(VEIN_2);
  });

  it('with only a spent vein in reach, the pick still targets it and is refused', () => {
    // The fallback arm on real surveyed ground: one vein in reach, already
    // worked this life. The scan still picks it (never gatherToolNoNode) and the
    // harvest gate answers "not respawned", with no new cast.
    const sim = makeWorld();
    const pid = sim.addPlayer('warrior', 'Prospector');
    teleportOntoNode(sim, pid, VEIN_1);
    sim.addItem('copper_mining_pick', 1, pid);
    despawnMobs(sim);
    sim.useItem('copper_mining_pick', pid);
    completeCastNow(sim, pid);
    sim.drainEvents();
    sim.useItem('copper_mining_pick', pid);
    const events = sim.drainEvents();
    expect(events.some((ev) => ev.type === 'gatherToolNoNode')).toBe(false);
    expect(
      events.some(
        (ev) =>
          ev.type === 'error' && ev.text === 'This resource node has not respawned for you yet.',
      ),
    ).toBe(true);
    expect(mustEntity(sim, pid).castingAbility).toBeNull();
  });

  it('no matching node in reach: one text-free gatherToolNoNode, no cast, zero draws, item kept', () => {
    const sim = makeWorld();
    const pid = sim.addPlayer('warrior', 'Prospector');
    sim.addItem('copper_mining_pick', 1, pid);
    sim.drainEvents();
    let draws = 0;
    sim.rng.setObserver(() => draws++);
    try {
      sim.useItem('copper_mining_pick', pid);
    } finally {
      sim.rng.setObserver(null);
    }
    const events = sim.drainEvents().filter((ev) => ev.type === 'gatherToolNoNode');
    expect(events).toEqual([{ type: 'gatherToolNoNode', pid, professionId: 'mining' }]);
    expect(mustEntity(sim, pid).castingAbility).toBeNull();
    expect(sim.countItem('copper_mining_pick', pid)).toBe(1);
    expect(draws).toBe(0);
  });

  it('a wrong-profession tool beside a vein reports no timber in reach, never a harvest', () => {
    const sim = makeWorld();
    const pid = sim.addPlayer('warrior', 'Prospector');
    teleportOntoNode(sim, pid, VEIN_1);
    sim.addItem('handaxe', 1, pid);
    despawnMobs(sim);
    sim.drainEvents();
    sim.useItem('handaxe', pid);
    const events = sim.drainEvents().filter((ev) => ev.type === 'gatherToolNoNode');
    expect(events).toEqual([{ type: 'gatherToolNoNode', pid, professionId: 'logging' }]);
    expect(mustEntity(sim, pid).castingAbility).toBeNull();
  });

  it('a dead player gets the harvest gate answer, not a scan result', () => {
    const sim = makeWorld();
    const pid = sim.addPlayer('warrior', 'Prospector');
    teleportOntoNode(sim, pid, VEIN_1);
    sim.addItem('copper_mining_pick', 1, pid);
    despawnMobs(sim);
    mustEntity(sim, pid).dead = true;
    sim.drainEvents();
    sim.useItem('copper_mining_pick', pid);
    const events = sim.drainEvents();
    expect(
      events.some((ev) => ev.type === 'error' && ev.text === "You can't do that while dead."),
    ).toBe(true);
    expect(events.some((ev) => ev.type === 'gatherToolNoNode')).toBe(false);
  });

  it('re-clicking the pick mid-cast answers busy and keeps the running cast', () => {
    const sim = makeWorld();
    const pid = sim.addPlayer('warrior', 'Prospector');
    teleportOntoNode(sim, pid, VEIN_1);
    sim.addItem('copper_mining_pick', 1, pid);
    despawnMobs(sim);
    sim.useItem('copper_mining_pick', pid);
    const p = mustEntity(sim, pid);
    expect(p.castingAbility).toBe(GATHER_CAST_ID);
    const before = p.castRemaining;
    sim.drainEvents();
    sim.useItem('copper_mining_pick', pid);
    expect(sim.drainEvents().some((ev) => ev.type === 'error' && ev.text === 'You are busy.')).toBe(
      true,
    );
    expect(p.castingAbility).toBe(GATHER_CAST_ID);
    expect(p.castRemaining).toBe(before);
  });
});

describe('client wiring source pins (the tests/client_shell.test.ts idiom)', () => {
  // Whole-line // comments only (the repo's raw-source pin idiom): a block
  // strip would misfire on /* sequences inside string and regex literals.
  const stripComments = (src: string) => src.replace(/^\s*\/\/.*$/gm, '');

  it('main.ts wires the hook through the interact machinery and the autorun stop', () => {
    const src = stripComments(readFileSync(path.join(__dirname, '../src/main.ts'), 'utf8'));
    const start = src.indexOf('hud.setGatherToolUseHook(');
    expect(start).toBeGreaterThan(-1);
    const block = src.slice(start, start + 1200);
    // The no-node arm surfaces the localized toast and still consumes the click.
    expect(block).toContain('gatherToolNoNodeKey(professionId)');
    // The node arm rides the SAME interact plumbing as the F key and the node
    // click: handleGatherNodeInteract wrapped in the #1982 autorun stop.
    expect(block).toContain('stopAutorunForInteraction(');
    expect(block).toContain('handleGatherNodeInteract(');
    expect(block).toContain('gatherNodeToolGateFor(world, node)');
    // The R40 gate rides the bag-tool hook too (the phase 14 QA found only
    // the interact-key site pinned): a rod or pick used from bags reaches
    // the same confirm flow as the F key and the click.
    expect(block).toContain('gatherEffectConfirm');
  });

  it('the hud hotbar press tries the hook first and falls back to plain useItem', () => {
    const src = stripComments(readFileSync(path.join(__dirname, '../src/ui/hud.ts'), 'utf8'));
    expect(src).toContain('if (!this.tryGatherToolUse(itemId)) this.sim.useItem(itemId);');
  });
});

describe('gatherToolProfessionFor (the client hook item filter)', () => {
  it('resolves the three node professions and declines everything else', () => {
    expect(gatherToolProfessionFor(ITEMS.copper_mining_pick)).toBe('mining');
    expect(gatherToolProfessionFor(ITEMS.felling_axe)).toBe('logging');
    expect(gatherToolProfessionFor(ITEMS.gathering_sickle)).toBe('herbalism');
    // Fishing implements fall back to the plain useItem path (startFishing).
    expect(gatherToolProfessionFor(ITEMS.ironreel_fishing_rod)).toBeNull();
    expect(gatherToolProfessionFor(ITEMS.simple_fishing_pole)).toBeNull();
    // A non-tool item never routes here.
    expect(gatherToolProfessionFor(ITEMS.copper_ore)).toBeNull();
  });
});

describe('nearestGatherNodeForProfession (the client hook node pick)', () => {
  // The live list the client mirrors (IWorld.gatherNodes): vein 1 standing where
  // the player is, vein 2 standing exactly INTERACT_RANGE away (inclusive reach).
  const sim = makeWorld();
  const V1 = standSiteNode(sim, VEIN_1, 1);
  const AT_NODE_1 = { x: V1.pos.x, z: V1.pos.z };
  const V2: GatherNodeDef = {
    ...standSiteNode(sim, VEIN_2, 1),
    pos: { x: V1.pos.x, z: V1.pos.z + INTERACT_RANGE },
  };
  const LIVE: readonly GatherNodeDef[] = [V1, V2];

  function fakeWorld(
    pos: { x: number; z: number },
    readyIds: (id: string) => boolean,
    gatherNodes: readonly GatherNodeDef[] = LIVE,
  ) {
    return {
      player: { pos: { x: pos.x, y: 0, z: pos.z } },
      nodeHarvestableByMe: readyIds,
      gatherNodes,
    } as Parameters<typeof nearestGatherNodeForProfession>[0];
  }

  it('picks the nearest matching node when everything is ready', () => {
    const world = fakeWorld(AT_NODE_1, () => true);
    expect(nearestGatherNodeForProfession(world, 'mining')?.id).toBe(VEIN_1);
  });

  it('prefers a ready node over a nearer respawning one', () => {
    const world = fakeWorld(AT_NODE_1, (id) => id !== VEIN_1);
    expect(nearestGatherNodeForProfession(world, 'mining')?.id).toBe(VEIN_2);
  });

  it('falls back to the nearest respawning node when nothing is ready', () => {
    const world = fakeWorld(AT_NODE_1, () => false);
    expect(nearestGatherNodeForProfession(world, 'mining')?.id).toBe(VEIN_1);
  });

  it('reads the live list: a resting vein is never picked, even on its own spot', () => {
    const world = fakeWorld(AT_NODE_1, () => true, [V2]);
    expect(nearestGatherNodeForProfession(world, 'mining')?.id).toBe(VEIN_2);
    expect(
      nearestGatherNodeForProfession(
        fakeWorld(AT_NODE_1, () => true, []),
        'mining',
      ),
    ).toBe(null);
  });

  it('returns null out of range and for professions with no matching node type', () => {
    expect(
      nearestGatherNodeForProfession(
        fakeWorld({ x: 2, z: -2 }, () => true),
        'mining',
      ),
    ).toBe(null);
    expect(
      nearestGatherNodeForProfession(
        fakeWorld(AT_NODE_1, () => true),
        'herbalism',
      ),
    ).toBe(null);
    expect(
      nearestGatherNodeForProfession(
        fakeWorld(AT_NODE_1, () => true),
        'fishing',
      ),
    ).toBe(null);
  });
});
