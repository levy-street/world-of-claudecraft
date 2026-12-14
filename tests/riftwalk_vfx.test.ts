import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { floorVfxLayerOf } from '../src/render/floor_vfx_layer';
import { gfxInternalsForTest } from '../src/render/gfx';
import { Renderer } from '../src/render/renderer';
import { RiftwalkVfx } from '../src/render/riftwalk_vfx';
import { setSpellEffectsEnabled } from '../src/render/spell_effects_switch';
import type { SimEvent } from '../src/sim/types';

const full = [
  'rift_gem_violet_sss',
  'rift_gem_onyx_sss',
  'rift_gem_crimson_sss',
  'rift_gem_crimson_sss',
];
function cast(entityId: number, riftGems: string[] = full): SimEvent {
  return { type: 'castStart', ability: 'riftwalk', entityId, riftGems, time: 10 };
}

const restore: (() => void)[] = [];
afterEach(() => {
  for (const f of restore.splice(0)) f();
  setSpellEffectsEnabled(true);
});

function setup(low = false) {
  restore.push(gfxInternalsForTest.overrideSettings({ effectsTier: low ? 'low' : 'high' }));
  const scene = new THREE.Scene();
  const anchor = vi.fn((id: number, _height: number, out?: THREE.Vector3) =>
    id === 0 ? null : (out ?? new THREE.Vector3()).set(id, 3, 7),
  );
  const ground = vi.fn(() => 5);
  const effect = new RiftwalkVfx(scene, anchor, ground);
  const renderer = Object.assign(Object.create(Renderer.prototype), {
    vfx: { riftwalk: effect },
    needleOfFateVfx: { endCast: vi.fn() },
    abilityVfx: { castInterrupted: vi.fn() },
  }) as Renderer;
  const mesh = scene.getObjectByName('riftwalk')?.children[0] as THREE.Mesh;
  const pos = mesh.geometry.getAttribute('position') as THREE.InterleavedBufferAttribute;
  restore.push(() => effect.dispose());
  return {
    effect,
    renderer,
    mesh,
    pos,
    anchor,
    ground,
    count: () => mesh.geometry.drawRange.count,
  };
}

describe('Riftwalk batch', () => {
  it('routes cast events, stops on interruption, sleeps when idle and forgets missing players', () => {
    const { effect, renderer, mesh, pos, anchor, ground, count } = setup();
    expect(floorVfxLayerOf(mesh.renderOrder)).toBe('player');
    renderer.handleEvent(cast(1, []));
    effect.update(3, false);
    const ring = count();
    expect(ring).toBeGreaterThan(0);
    renderer.handleEvent(cast(2));
    renderer.handleEvent(cast(0));
    effect.update(5, false);
    expect(count()).toBeGreaterThan(2 * ring);
    expect(anchor.mock.calls.every((call) => call[2] !== undefined)).toBe(true);
    expect(ground).toHaveBeenCalledTimes(8);
    expect(pos.data.updateRanges).toEqual([{ start: 0, count: count() * 7 }]);
    renderer.handleEvent({ type: 'castStop', entityId: 2, success: false });
    effect.update(0, false);
    expect(count()).toBe(ring);
    // Completion can stop being visible to a spectator once the caster moves.
    effect.update(2, false);
    expect(mesh.visible).toBe(false);
    const version = pos.data.version;
    effect.update(0.1, false);
    expect(pos.data.version).toBe(version);
  });

  it('shows the arrival where it landed even without a caster view and after castStop', () => {
    const { effect, renderer, mesh, pos, anchor } = setup();
    renderer.handleEvent({ type: 'riftwalkArrival', entityId: 0, x: 366, z: 8, riftGems: full });
    renderer.handleEvent({ type: 'castStop', entityId: 0, success: true });
    effect.update(0.1, false);
    expect(anchor).not.toHaveBeenCalled();
    expect(mesh.visible).toBe(true);
    expect(pos.getX(0)).toBeCloseTo(366.82);
    expect(pos.getY(0)).toBeCloseTo(5.075);
    expect(pos.getZ(0)).toBeCloseTo(8);
    effect.update(1.5, false);
    expect(mesh.visible).toBe(false);
  });

  it('fills only the bounded batch in a crowd at maximum geometry, with finite coordinates', () => {
    const { effect, count, pos } = setup();
    for (let id = 1; id <= 30; id++) effect.handleEvent(cast(id));
    effect.update(9, false);
    expect(count()).toBe(pos.count);
    expect(pos.data.array.every(Number.isFinite)).toBe(true);
    effect.clear();
    expect(count()).toBe(0);
  });

  it('thins visuals on low, respects reduced motion and clears when spells are hidden', () => {
    const high = setup();
    high.effect.handleEvent(cast(1));
    high.effect.update(7, false);
    const low = setup(true);
    low.effect.handleEvent(cast(1));
    low.effect.update(7, false);
    expect(low.count()).toBeLessThan(high.count());
    const regular = low.count();
    low.effect.update(0, true);
    expect(low.count()).toBeLessThan(regular);
    expect(low.count()).toBeGreaterThan(0);
    setSpellEffectsEnabled(false);
    low.effect.update(0.1, false);
    expect(low.count()).toBe(0);
  });
});
