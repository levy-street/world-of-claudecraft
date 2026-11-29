// A resurrection that moves a player onto (or off) a rift floor must update the
// online client's rift floor.
//
// ClientWorld mirrors `riftFloor` from riftState events alone (no snapshot field).
// A spirit released on a rift floor emits the exit (rift_release_exit_state.test.ts),
// so the client drops its floor at the graveyard. Accepting a player-cast
// resurrection then teleports the body back to the caster beside the corpse, ON the
// floor, but no riftState followed: the client stood in the rift band with
// riftFloor null, and selfMotionPredictionEnabled refuses to predict there (it has
// no floor colliders), so every step waited a full server round trip. Players felt
// it as movement-only input lag after a rez in a rift, cleared only by dying again
// and walking back in through the portal (enterRift re-emits the floor).
import { describe, expect, it } from 'vitest';
import { selfMotionPredictionEnabled } from '../src/game/self_motion_gate';
import { offerResurrection, respondToResurrection } from '../src/sim/combat/resurrection_offer';
import { isRiftPos } from '../src/sim/data';
import { descendRift, riftInstanceAtPos, updateRiftInstances } from '../src/sim/rift/runs';
import { riftRegionAt } from '../src/sim/rift_regions';
import type { Sim } from '../src/sim/sim';
import {
  enterNaturalRift,
  makeRiftSim,
  onlineMapModes,
  type RiftStateEvent,
  riftStates,
} from './rift_online_shared';

function kill(sim: Sim, pid: number): void {
  const e = sim.entities.get(pid)!;
  e.hp = 0;
  e.dead = true;
}

/** The client-side question the render loop asks every frame, for a player at `posX`
 *  holding `riftFloor` (everything else neutral). */
function predicts(posX: number, riftFloor: unknown): boolean {
  return selfMotionPredictionEnabled({
    disabled: false,
    spectating: null,
    movementFrozen: false,
    playerImmobilized: false,
    posX,
    climbing: false,
    leaping: false,
    riftFloor: riftFloor as never,
  });
}

/** A runner dies on rift floor 0 and releases to the overworld graveyard; a healer
 *  stands at the corpse. Returns the runner's riftState stream so far. */
function releasedInRift(): { sim: Sim; pid: number; healer: number; stream: RiftStateEvent[] } {
  const sim = makeRiftSim();
  const pid = sim.addPlayer('warrior', 'Runner');
  sim.setPlayerLevel(20, pid);
  const healer = sim.addPlayer('priest', 'Healer');
  sim.setPlayerLevel(20, healer);
  const entry = enterNaturalRift(sim, pid);
  const runner = sim.entities.get(pid)!;
  const h = sim.entities.get(healer)!;
  h.pos = { ...runner.pos, x: runner.pos.x + 1 };
  h.prevPos = { ...h.pos };
  sim.ctx.rebucket(h);
  // The healer is the runner's party member on the same run.
  riftInstanceAtPos(sim.ctx, runner.pos)!.memberIds.add(healer);
  kill(sim, pid);
  sim.releaseSpirit(pid);
  expect(runner.ghost, 'sanity: the spirit released').toBe(true);
  expect(isRiftPos(runner.pos.x), 'sanity: the ghost is at an overworld graveyard').toBe(false);
  const exits = riftStates(sim.drainEvents(), pid);
  expect(
    exits.map((e) => e.active),
    'sanity: the release emitted the exit',
  ).toEqual([false]);
  return { sim, pid, healer, stream: [entry, ...exits] };
}

/** Clear the runner's floor 0 and descend the run with the healer (a member, so the
 *  descent carries them down). Drains the descent's events. */
function descendWithHealer(sim: Sim, healer: number): void {
  const h = sim.entities.get(healer)!;
  const run = riftInstanceAtPos(sim.ctx, h.pos)!;
  expect(run.floorCount, 'sanity: the run has a floor below').toBeGreaterThan(1);
  for (const id of run.mobIds) {
    const mob = sim.entities.get(id);
    if (mob) {
      mob.hp = 0;
      mob.dead = true;
    }
  }
  run.litPylons = new Set(run.pylonIds);
  run.puzzleSolved = true;
  sim.tickCount += (20 - (sim.tickCount % 20)) % 20;
  updateRiftInstances(sim.ctx);
  expect(run.descentOpen, 'sanity: the descent opened').toBe(true);
  descendRift(sim.ctx, healer);
  expect(run.floorIndex, 'sanity: the run is on floor 1').toBe(1);
  sim.drainEvents();
}

describe('a resurrection that lands on a rift floor rebuilds the online rift floor', () => {
  it('a ghost rezzed back onto the floor gets the active floor, so prediction stays on', () => {
    const { sim, pid, healer, stream } = releasedInRift();
    expect(
      offerResurrection(sim.ctx, sim.entities.get(healer)!, sim.entities.get(pid)!, 0.5, 30),
    ).toBe(true);
    respondToResurrection(sim.ctx, true, pid);
    const p = sim.entities.get(pid)!;
    expect(p.dead, 'the rez landed').toBe(false);
    expect(isRiftPos(p.pos.x), 'the body is back on the rift floor').toBe(true);

    const arrival = riftStates(sim.drainEvents(), pid);
    expect(arrival.map((e) => e.active)).toEqual([true]);
    expect(arrival[0].instanceId).toBe(stream[0].instanceId);

    const modes = onlineMapModes([...stream, ...arrival], p.pos);
    expect(modes.riftFloor).not.toBeNull();
    expect(modes.map).toBe('rift');
    expect(predicts(p.pos.x, modes.riftFloor), 'movement prediction runs on the floor').toBe(true);
  });

  // Control: the stream WITHOUT an arrival reproduces the reported lag, which is the
  // mechanism the fix relies on (prediction stands down in a rift with no floor).
  it('control: a rift-band client with no floor turns movement prediction off', () => {
    const { sim, pid, stream } = releasedInRift();
    const floorPos = { ...stream[0].origin, y: 0 };
    const modes = onlineMapModes(stream, floorPos);
    expect(modes.riftFloor).toBeNull();
    expect(isRiftPos(floorPos.x)).toBe(true);
    expect(predicts(floorPos.x, modes.riftFloor)).toBe(false);
    expect(sim.entities.get(pid)!.ghost).toBe(true);
  });

  // The run descended while the runner waited at the graveyard: descendRift carries
  // the corpse forward to the new floor's entry, and the healer descended with it.
  // The rez must describe the floor the body lands on NOW, not the one it died on.
  it('a ghost rezzed after the run descended gets the CURRENT floor', () => {
    const { sim, pid, healer, stream } = releasedInRift();
    descendWithHealer(sim, healer);
    const h = sim.entities.get(healer)!;
    const runner = sim.entities.get(pid)!;
    expect(offerResurrection(sim.ctx, h, runner, 0.5, 30)).toBe(true);
    respondToResurrection(sim.ctx, true, pid);
    expect(runner.dead, 'the rez landed').toBe(false);

    const arrival = riftStates(sim.drainEvents(), pid);
    expect(arrival.map((e) => e.active)).toEqual([true]);
    expect(arrival[0].floorIndex).toBe(1);
    expect(arrival[0].origin).not.toEqual(stream[0].origin);
    const modes = onlineMapModes([...stream, ...arrival], runner.pos);
    expect(predicts(runner.pos.x, modes.riftFloor)).toBe(true);
  });

  // The rez was cast on floor 0, then the run descended and the caster died before
  // the accept. With no live caster the accept falls back to where the rez was
  // CAST, a floor descendRift has torn down: the body landed on a dead floor in the
  // rift band (no collision, no riftState, no prediction). It lands at the body
  // instead, which the descent already carried to the new floor's entry.
  it('a stale cast spot on a torn-down floor lands the rez at the body', () => {
    const { sim, pid, healer, stream } = releasedInRift();
    const h = sim.entities.get(healer)!;
    const runner = sim.entities.get(pid)!;
    const castSpot = { ...h.pos };
    expect(offerResurrection(sim.ctx, h, runner, 0.5, 30)).toBe(true);
    descendWithHealer(sim, healer);
    kill(sim, healer);
    const bodyAfterDescent = { ...runner.corpsePos! };
    respondToResurrection(sim.ctx, true, pid);

    expect(runner.dead, 'the rez landed').toBe(false);
    expect(isRiftPos(runner.pos.x)).toBe(true);
    expect(Math.abs(runner.pos.z - castSpot.z), 'not on the torn-down floor').toBeGreaterThan(100);
    expect(runner.pos.x).toBeCloseTo(bodyAfterDescent.x, 5);
    expect(runner.pos.z, 'landed at the body').toBeCloseTo(bodyAfterDescent.z, 5);
    expect(riftRegionAt(sim.ctx.riftCollisionToken, runner.pos.x, runner.pos.z)).not.toBeNull();
    const arrival = riftStates(sim.drainEvents(), pid);
    expect(arrival.map((e) => e.active)).toEqual([true]);
    expect(arrival[0].floorIndex).toBe(1);
    const modes = onlineMapModes([...stream, ...arrival], runner.pos);
    expect(predicts(runner.pos.x, modes.riftFloor)).toBe(true);
  });

  // Body and cast spot both on a dead floor. Every reachable teardown moves member
  // corpses off the floor first (descent, vault expiry, logout), so this is the
  // fail-closed safety net, driven by hand: with no ground of the player's own to
  // raise onto, the accept is refused (offer consumed, like an expired one) and the
  // player keeps the release (a ghost at the graveyard).
  it('a rez with no live floor at the cast spot or the body is refused', () => {
    const { sim, pid, healer } = releasedInRift();
    const h = sim.entities.get(healer)!;
    const runner = sim.entities.get(pid)!;
    expect(offerResurrection(sim.ctx, h, runner, 0.5, 30)).toBe(true);
    const deadFloor = { ...runner.corpsePos! };
    descendWithHealer(sim, healer);
    kill(sim, healer);
    runner.corpsePos = deadFloor;
    const graveyard = { ...runner.pos };
    respondToResurrection(sim.ctx, true, pid);
    expect(runner.dead, 'refused: still dead').toBe(true);
    expect(runner.ghost).toBe(true);
    expect(runner.pos).toEqual(graveyard);
    expect(sim.ctx.pendingResurrections.has(pid), 'the offer is consumed').toBe(false);
    expect(riftStates(sim.drainEvents(), pid)).toEqual([]);
  });

  // The run's slot was freed (everyone left, the empty timer ran out) while the rez
  // waited, and another party took the slot: its floor 0 now stands exactly where
  // the cast spot and the body are. That ground is live but not the runner's run,
  // and landing there would drop them inside a stranger's private floor with no
  // riftState (the same no-floor lag), so the accept is refused instead.
  it("a cast spot on another party's reused slot never lands the rez there", () => {
    const { sim, pid, healer } = releasedInRift();
    const h = sim.entities.get(healer)!;
    const runner = sim.entities.get(pid)!;
    const run = riftInstanceAtPos(sim.ctx, h.pos)!;
    const slot = run.slot;
    expect(offerResurrection(sim.ctx, h, runner, 0.5, 30)).toBe(true);
    sim.leaveRift(healer);
    run.memberIds.clear();
    run.emptyFor = 180;
    sim.tickCount += (20 - (sim.tickCount % 20)) % 20;
    updateRiftInstances(sim.ctx);
    expect(run.partyKey, 'sanity: the slot was freed').toBeNull();

    const stranger = sim.addPlayer('warrior', 'Stranger');
    sim.setPlayerLevel(20, stranger);
    const portal = sim.entities.get(sim.naturalRiftPortals[0].id)!;
    sim.enterRift(portal.riftSeed!, portal.riftBaseLevel!, stranger, undefined, portal);
    const theirs = riftInstanceAtPos(sim.ctx, sim.entities.get(stranger)!.pos)!;
    expect(theirs.slot, 'sanity: the stranger reused the slot').toBe(slot);
    expect(riftInstanceAtPos(sim.ctx, runner.corpsePos!), 'sanity: body on their floor').toBe(
      theirs,
    );
    sim.drainEvents();

    kill(sim, healer);
    respondToResurrection(sim.ctx, true, pid);
    expect(runner.dead, 'refused: never raised into a stranger run').toBe(true);
    expect(isRiftPos(runner.pos.x)).toBe(false);
    expect(riftStates(sim.drainEvents(), pid)).toEqual([]);
  });

  // A move from one member floor straight onto another: the client must see the
  // exit BEFORE the arrival, or it applies the arrival and then drops it.
  it('a move between two member floors emits the exit, then the arrival', () => {
    const sim = makeRiftSim();
    const a = sim.addPlayer('warrior', 'A');
    sim.setPlayerLevel(20, a);
    const b = sim.addPlayer('warrior', 'B');
    sim.setPlayerLevel(20, b);
    const entryA = enterNaturalRift(sim, a);
    const portal = sim.entities.get(sim.naturalRiftPortals[0].id)!;
    sim.enterRift(portal.riftSeed!, portal.riftBaseLevel!, b, undefined, portal);
    const posA = { ...sim.entities.get(a)!.pos };
    const posB = { ...sim.entities.get(b)!.pos };
    const runB = riftInstanceAtPos(sim.ctx, posB)!;
    expect(runB.instanceId, 'sanity: two separate runs').not.toBe(entryA.instanceId);
    runB.memberIds.add(a);
    sim.drainEvents();

    sim.ctx.emitRiftDeparture(a, posA, posB);
    const events = riftStates(sim.drainEvents(), a);
    expect(events.map((e) => [e.instanceId, e.active])).toEqual([
      [entryA.instanceId, false],
      [runB.instanceId, true],
    ]);
  });

  it('a corpse rezzed in place (never released) emits no second floor', () => {
    const sim = makeRiftSim();
    const pid = sim.addPlayer('warrior', 'Runner');
    sim.setPlayerLevel(20, pid);
    const healer = sim.addPlayer('priest', 'Healer');
    sim.setPlayerLevel(20, healer);
    enterNaturalRift(sim, pid);
    const runner = sim.entities.get(pid)!;
    const h = sim.entities.get(healer)!;
    h.pos = { ...runner.pos, x: runner.pos.x + 1 };
    h.prevPos = { ...h.pos };
    sim.ctx.rebucket(h);
    kill(sim, pid);
    sim.drainEvents();
    expect(offerResurrection(sim.ctx, h, runner, 0.5, 30)).toBe(true);
    respondToResurrection(sim.ctx, true, pid);
    expect(runner.dead).toBe(false);
    expect(isRiftPos(runner.pos.x)).toBe(true);
    expect(riftStates(sim.drainEvents(), pid)).toEqual([]);
  });

  it('a ghost on the floor rezzed off it emits the exit', () => {
    const sim = makeRiftSim();
    const pid = sim.addPlayer('warrior', 'Runner');
    sim.setPlayerLevel(20, pid);
    const healer = sim.addPlayer('priest', 'Healer');
    sim.setPlayerLevel(20, healer);
    const entry = enterNaturalRift(sim, pid);
    const runner = sim.entities.get(pid)!;
    // The body lies on open ground; the ghost has walked back into the rift.
    const outside = sim.entities.get(healer)!.pos;
    kill(sim, pid);
    runner.ghost = true;
    runner.corpsePos = { ...outside };
    sim.drainEvents();
    expect(offerResurrection(sim.ctx, sim.entities.get(healer)!, runner, 0.5, 30)).toBe(true);
    respondToResurrection(sim.ctx, true, pid);
    expect(runner.dead).toBe(false);
    expect(isRiftPos(runner.pos.x)).toBe(false);
    const exits = riftStates(sim.drainEvents(), pid);
    expect(exits.map((e) => e.active)).toEqual([false]);
    expect(onlineMapModes([entry, ...exits], runner.pos).map).toBe('overworld');
  });

  it('a rez outside any rift emits no riftState at all', () => {
    const sim = makeRiftSim();
    const pid = sim.addPlayer('warrior', 'Outsider');
    const healer = sim.addPlayer('priest', 'Healer');
    const p = sim.entities.get(pid)!;
    const h = sim.entities.get(healer)!;
    h.pos = { ...p.pos, x: p.pos.x + 1 };
    sim.ctx.rebucket(h);
    kill(sim, pid);
    sim.releaseSpirit(pid);
    sim.drainEvents();
    expect(offerResurrection(sim.ctx, h, p, 0.5, 30)).toBe(true);
    respondToResurrection(sim.ctx, true, pid);
    expect(p.dead).toBe(false);
    expect(riftStates(sim.drainEvents(), pid)).toEqual([]);
  });
});
