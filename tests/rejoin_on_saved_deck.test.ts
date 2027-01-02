// A character who logs out standing on an authored deck rejoins ON it.
// Before the save carried a feet height, a raider who logged out on the
// Forgefather's Isle fortress courts (the floor plates by the Crucible
// Quartermaster) rejoined on the terrain beneath the plate; findSafePos read
// the plate as a wall and spiralled the body out past the fortress walls onto
// a walled-in pocket of terrain (about 510, 2230 from the tier-three court),
// from where only /unstuck got them out.

import { describe, expect, it } from 'vitest';
import type { CharacterState } from '../src/sim/character_state';
import { rejoinStandingY, savedDeckHeight } from '../src/sim/saved_deck_floor';
import { Sim } from '../src/sim/sim';
import type { Entity } from '../src/sim/types';
import { groundHeight } from '../src/sim/world';
import { WORLD_SEED } from '../src/sim/world_seed';

// The court at the foot of the upper stair (floor plate top 11.64), the same
// reference point tests/crucible_vendor_reach.test.ts walks.
const TIER_THREE_COURT = { x: 504, z: 2228.5, deck: 11.64 };
// The upper stair's level run beside the Quartermaster: terrain here (the
// stair ramp is folded into groundHeight), but inside the staircase prop's
// footprint, which the height-blind migration read as a wall.
const LANDING_STAIR = { x: 503.3, z: 2237.5 };

function worldSim(): Sim {
  return new Sim({ seed: WORLD_SEED, playerClass: 'warrior', autoEquip: true });
}

function entity(sim: Sim, id: number): Entity {
  const e = sim.entities.get(id);
  if (!e) throw new Error(`no entity ${id}`);
  return e;
}

function save(sim: Sim, pid: number): CharacterState {
  const state = sim.serializeCharacter(pid);
  if (!state) throw new Error('no save');
  return state;
}

function standOnDeck(sim: Sim, pid: number, at: { x: number; z: number; deck: number }) {
  const p = entity(sim, pid);
  p.pos = { x: at.x, y: at.deck, z: at.z };
  p.prevPos = { ...p.pos };
  p.onGround = true;
  p.vy = 0;
  sim.rebucket(p);
}

describe('rejoin on a saved deck', () => {
  {
    const at = TIER_THREE_COURT;
    it('a save on the fortress court rejoins on the same plate', () => {
      const sim = worldSim();
      const pid = sim.addPlayer('druid', 'Decker');
      standOnDeck(sim, pid, at);
      const state = save(sim, pid);
      expect(state.pos.y).toBeCloseTo(at.deck, 2);
      // The plate really is above the terrain here: the old x/z-only path
      // seated the body inside it.
      expect(at.deck).toBeGreaterThan(groundHeight(at.x, at.z, WORLD_SEED) + 0.3);

      const again = worldSim();
      const back = again.addPlayer('druid', 'Decker', { state });
      const e = entity(again, back);
      expect(e.pos.x).toBeCloseTo(at.x, 4);
      expect(e.pos.z).toBeCloseTo(at.z, 4);
      expect(e.pos.y).toBeCloseTo(at.deck, 2);
    });
  }

  it('a save on the fortress stairs rejoins on the stairs', () => {
    const { x, z } = LANDING_STAIR;
    const sim = worldSim();
    const pid = sim.addPlayer('druid', 'Stairs');
    const y = sim.groundPos(x, z).y;
    standOnDeck(sim, pid, { x, z, deck: y });
    const state = save(sim, pid);
    expect('y' in state.pos).toBe(false); // on the ramp: nothing new is saved
    const again = worldSim();
    const e = entity(again, again.addPlayer('druid', 'Stairs', { state }));
    expect(e.pos.x).toBeCloseTo(x, 4);
    expect(e.pos.z).toBeCloseTo(z, 4);
    expect(e.pos.y).toBeGreaterThanOrEqual(y - 1e-6);
    expect(e.pos.y).toBeLessThanOrEqual(y + 0.9);
  });

  it('a legacy x/z-only save on the court also rejoins on the plate (one step up)', () => {
    const sim = worldSim();
    const pid = sim.addPlayer('druid', 'Legacy');
    standOnDeck(sim, pid, TIER_THREE_COURT);
    const state = save(sim, pid);
    const legacy = { ...state, pos: { x: state.pos.x, z: state.pos.z } };
    const again = worldSim();
    const e = entity(again, again.addPlayer('druid', 'Legacy', { state: legacy }));
    expect(e.pos.x).toBeCloseTo(TIER_THREE_COURT.x, 4);
    expect(e.pos.z).toBeCloseTo(TIER_THREE_COURT.z, 4);
    expect(e.pos.y).toBeCloseTo(TIER_THREE_COURT.deck, 2);
  });

  it('an ordinary terrain save records no height (byte-identical saves)', () => {
    const sim = worldSim();
    const pid = sim.addPlayer('druid', 'Walker');
    const state = save(sim, pid);
    expect('y' in state.pos).toBe(false);
  });

  it('ignores a saved height with no deck under it, and junk from the database', () => {
    const { x, z } = TIER_THREE_COURT;
    const g = groundHeight(x, z, WORLD_SEED);
    // No deck matches: the floor falls back to the walkable floor there.
    for (const junk of [40, Number.NaN, '11.64', undefined])
      expect(rejoinStandingY(WORLD_SEED, x, z, junk, g, 0.5)).toBeCloseTo(11.64, 2);
    expect(savedDeckHeight(WORLD_SEED, { x, y: g, z }, 0.5)).toBeUndefined();
  });
});
