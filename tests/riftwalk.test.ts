import { describe, expect, it } from 'vitest';
import { eventAnchor } from '../server/event_delivery';
import { isBlocked } from '../src/sim/colliders';
import { updateCasting } from '../src/sim/combat/casting_lifecycle';
import { ARENA_X_MIN, DELVE_BAND_X_MIN, NPCS } from '../src/sim/data';
import { nearRiftForge } from '../src/sim/rift/forge_gate';
import {
  createRiftforgedBandInstance,
  rebuildRiftforgedBandStats,
} from '../src/sim/rift/riftforged_instance';
import { Sim } from '../src/sim/sim';
import { cooldownsReadout } from '../src/sim/social/chat_readouts';
import { isNonSpellCast } from '../src/sim/types';
import { castDisplayName } from '../src/ui/cast_display_name';
import { riftwalkTip } from '../src/ui/hud/action_bar/item_bags_line_core';
import { enterNaturalRift, onlineMapModes, riftStates } from './rift_online_shared';

const ID = 'riftforged_band';
const GEMS = ['rift_gem_amber_c', 'rift_gem_amber_c', 'rift_gem_azure_sss', null];

function setup(slot: 'ring1' | 'ring2' = 'ring1', rank: 'S' | 'A' = 'S', gems = GEMS) {
  const sim = new Sim({ seed: 101, playerClass: 'paladin', autoEquip: false, riftPortals: true });
  const pid = sim.playerId;
  sim.setPlayerLevel(20, pid);
  const instance = createRiftforgedBandInstance(pid);
  instance.riftBand = { rank, gems: [...gems] };
  rebuildRiftforgedBandStats(instance);
  sim.addItemInstance(ID, instance, pid);
  sim.equipItemToSlot(ID, slot, pid);
  expect(sim.equipment[slot]).toBe(ID);
  sim.drainEvents();
  return { sim, pid, p: sim.player, meta: sim.meta(pid)! };
}

describe('Riftwalk', () => {
  it('starts a 10s cast from ring2, sends the exact gems and arrives at a clear point near Maelis', () => {
    const { sim, p, pid } = setup('ring2');
    p.cooldowns.set('allied_hearthstone', 700);
    sim.useItem(ID);
    expect(isNonSpellCast(p.castingAbility)).toBe(true);
    expect(sim.drainEvents()).toContainEqual({
      type: 'castStart',
      entityId: pid,
      ability: 'riftwalk',
      time: 10,
      riftGems: GEMS.slice(0, 3),
    });
    for (let i = 0; i < 199; i++) sim.tick();
    expect(p.castingAbility).toBe('riftwalk');
    expect(p.cooldowns.has(ID)).toBe(false);
    const finish = sim.tick();
    expect(p.castingAbility).toBeNull();
    expect(p.cooldowns.get(ID)).toBeCloseTo(900, 0);
    expect(cooldownsReadout(p)).toContain('Riftwalk (900s)');
    expect(p.cooldowns.get('allied_hearthstone')).toBeCloseTo(690, 0);
    expect(nearRiftForge(sim.ctx, p)).toBe(true);
    expect(p.pos.x).toBe(NPCS.riftwright_maelis.pos.x);
    expect(p.pos.z).toBe(NPCS.riftwright_maelis.pos.z - 2);
    expect(isBlocked(sim.cfg.seed, p.pos.x, p.pos.z)).toBe(false);
    const arrival = finish.find((e) => e.type === 'riftwalkArrival');
    expect(arrival).toEqual({
      type: 'riftwalkArrival',
      entityId: pid,
      x: p.pos.x,
      z: p.pos.z,
      riftGems: GEMS.slice(0, 3),
    });
    expect(eventAnchor(arrival!, new Map())).toMatchObject({ x: p.pos.x, z: p.pos.z });
    sim.useItem(ID);
    expect(p.castingAbility).toBeNull();
    sim.unequipItem('ring2', pid);
    sim.equipItemToSlot(ID, 'ring1', pid);
    sim.useItem(ID);
    expect(p.castingAbility).toBeNull();
    const state = sim.serializeCharacter(pid)!;
    const fresh = new Sim({ seed: 101, playerClass: 'paladin' });
    const nextId = fresh.addPlayer('paladin', 'Returning', { state });
    expect(fresh.entities.get(nextId)?.cooldowns.get(ID)).toBeCloseTo(900, 0);
    fresh.useItem(ID, nextId);
    expect(fresh.entities.get(nextId)?.castingAbility).toBeNull();
  });
  it('needs no gems and cancels on movement without charging', () => {
    const { sim, p, meta } = setup('ring1', 'S', [null, null, null, null]);
    sim.useItem(ID);
    expect(sim.drainEvents()).toContainEqual(
      expect.objectContaining({ type: 'castStart', riftGems: [] }),
    );
    meta.moveInput.forward = true;
    sim.tick();
    expect(p.castingAbility).toBeNull();
    expect(p.cooldowns.has(ID)).toBe(false);
  });
  it('clears the online floor when leaving a rift', () => {
    const { sim, p, pid, meta } = setup();
    const entry = enterNaturalRift(sim, pid);
    sim.useItem(ID);
    expect(p.castingAbility).toBe('riftwalk');
    p.castRemaining = 0.05;
    updateCasting(sim.ctx, p, meta);
    const exits = riftStates(sim.drainEvents(), pid);
    expect(exits.map((e) => e.active)).toEqual([false]);
    expect(onlineMapModes([entry, ...exits], p.pos)).toEqual({
      riftFloor: null,
      map: 'overworld',
      minimap: 'overworld',
    });
  });
  it('refuses a lower rank or a band in the bags', () => {
    const lower = setup('ring1', 'A', [null, null, null, null]);
    lower.sim.useItem(ID);
    expect(lower.p.castingAbility).toBeNull();
    const { sim, p, pid } = setup();
    sim.unequipItem('ring1', pid);
    sim.useItem(ID);
    expect(p.castingAbility).toBeNull();
    expect(sim.ctx.countItem(ID, pid)).toBe(1);
  });
  it('checks the worn slot, restrictions and cooldown through the final tick', () => {
    const { sim, p, meta, pid } = setup();
    for (const denied of [{ dead: true }, { inCombat: true }, { ghost: true }, { jailed: true }]) {
      Object.assign(p, denied);
      sim.useItem(ID);
      expect(p.castingAbility).toBeNull();
      Object.assign(p, { dead: false, inCombat: false, ghost: false, jailed: false });
    }
    const x = p.pos.x;
    for (const blocked of [ARENA_X_MIN, DELVE_BAND_X_MIN]) {
      p.pos.x = blocked;
      sim.useItem(ID);
      expect(p.castingAbility).toBeNull();
    }
    p.pos.x = x;
    for (const interrupt of [
      () => {
        p.jailed = true;
      },
      () => {
        p.inCombat = true;
      },
      () => {
        sim.unequipItem('ring1', pid);
      },
    ]) {
      sim.useItem(ID);
      expect(p.castingAbility).toBe('riftwalk');
      p.castRemaining = 0.05;
      interrupt();
      updateCasting(sim.ctx, p, meta);
      expect(p.castingAbility).toBeNull();
      expect(p.cooldowns.has(ID)).toBe(false);
      expect(p.pos.x).toBe(x);
      p.jailed = false;
      p.inCombat = false;
    }
    expect(sim.drainEvents().some((e) => e.type === 'riftwalkArrival')).toBe(false);
  });
  it('labels the cast and item shortcut with travel timing and destination', () => {
    expect(castDisplayName('riftwalk')).toBe('Riftwalk');
    expect(riftwalkTip(ID)).toContain('Watch Meadow');
    expect(riftwalkTip(ID)).toContain('10 sec cast. 15 min cooldown.');
    expect(riftwalkTip('allied_hearthstone')).toBeNull();
  });
});
