import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { type AbilityVfx, AbilityVfxFx } from '../src/render/ability_vfx';
import { Renderer } from '../src/render/renderer';
import type { HealBloom } from '../src/render/voidsong_vfx_core';
import type { Entity, SimEvent } from '../src/sim/types';

type HealEvent = Extract<SimEvent, { type: 'heal2' }>;

interface LifecycleView {
  group: THREE.Group;
  viewLights: THREE.Light[];
  clickTarget: THREE.Object3D;
  visual: null;
  objectPoolKey: null;
  objectMesh: null;
  portal: null;
  iceBlockVisual: null;
  temporalHourglassVisual: null;
  frostNovaRootVisual: null;
  mageBarrierVisual: null;
  paladinAscensionVisual: null;
  paladinAvengingWrathVisual: null;
  paladinOathChainVisual: null;
  paladinAegisVisual: null;
  paladinSunVerdictVisual: null;
}

interface LifecycleHarness {
  abilityVfxFx: AbilityVfxFx;
  castVfxReadiness: { ready(): boolean };
  sim: { entities: Map<number, Entity> };
  abilityVfx: Pick<AbilityVfx, 'warriorRecovery'>;
  views: Map<number, LifecycleView>;
  healGlowAt: Map<number, HealBloom>;
  scene: { remove(object: THREE.Object3D): void };
  lightOwnerGroups: Set<THREE.Group>;
  viewLights: THREE.Light[];
  clickTargets: THREE.Object3D[];
  lightRankDirty: boolean;
  weaponSkinApplies: { cancel(id: number): void };
  nameplatePainter: { remove(id: number): void };
  vfx: { spellHealGlow(id: number): void };
  handleEvent(ev: HealEvent): void;
  removeView(id: number, terminal?: boolean): void;
}

function objectView(clickTarget: THREE.Object3D): LifecycleView {
  return {
    group: new THREE.Group(),
    viewLights: [],
    clickTarget,
    visual: null,
    objectPoolKey: null,
    objectMesh: null,
    portal: null,
    iceBlockVisual: null,
    temporalHourglassVisual: null,
    frostNovaRootVisual: null,
    mageBarrierVisual: null,
    paladinAscensionVisual: null,
    paladinAvengingWrathVisual: null,
    paladinOathChainVisual: null,
    paladinAegisVisual: null,
    paladinSunVerdictVisual: null,
  };
}

function harness(views: Map<number, LifecycleView>, healGlowAt: Map<number, HealBloom>) {
  const renderer = Object.create(Renderer.prototype) as unknown as LifecycleHarness;
  // This narrow lifecycle fixture bypasses the renderer constructor. Keep the
  // real recovery discriminator so ordinary heals still exercise the actual
  // fallthrough path; its unrelated GPU pools are never needed by this event.
  renderer.sim = { entities: new Map() };
  const fx: AbilityVfxFx = Object.assign(Object.create(AbilityVfxFx.prototype), {
    disposed: false,
  });
  renderer.abilityVfxFx = fx;
  renderer.castVfxReadiness = { ready: () => true };
  renderer.abilityVfx = { warriorRecovery: (ev, maxHp) => fx.warriorRecovery(ev, maxHp) };
  renderer.views = views;
  renderer.healGlowAt = healGlowAt;
  renderer.scene = { remove: vi.fn() };
  renderer.lightOwnerGroups = new Set(Array.from(views.values(), (v) => v.group));
  renderer.viewLights = [];
  renderer.clickTargets = Array.from(views.values(), (v) => v.clickTarget);
  renderer.lightRankDirty = false;
  renderer.weaponSkinApplies = { cancel: vi.fn() };
  renderer.nameplatePainter = { remove: vi.fn() };
  renderer.vfx = { spellHealGlow: vi.fn() };
  return renderer;
}

function healEvent(targetId: number): HealEvent {
  return {
    type: 'heal2',
    sourceId: 1,
    targetId,
    amount: 10,
    crit: false,
    ability: 'healing_touch',
  };
}

describe('healGlowAt eviction', () => {
  it('does not retain or bloom a heal event for a target without a view', () => {
    const healGlowAt = new Map<number, HealBloom>();
    const renderer = harness(new Map(), healGlowAt);

    renderer.handleEvent(healEvent(7));

    expect(healGlowAt.has(7)).toBe(false);
    expect(renderer.vfx.spellHealGlow).not.toHaveBeenCalled();
  });

  it('routes effective Echo of Grace by id to the visible recipient under the heal throttle', () => {
    const renderer = harness(new Map([[7, objectView(new THREE.Object3D())]]), new Map());
    const echo = { ...healEvent(7), abilityId: 'voidsong_echo' };
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    try {
      renderer.handleEvent({ ...echo, amount: 0, absorbed: 10 });
      renderer.handleEvent({ ...echo, targetId: 8 });
      expect(renderer.vfx.spellHealGlow).not.toHaveBeenCalled();
      renderer.handleEvent(echo);
      renderer.handleEvent(echo);
      expect(renderer.vfx.spellHealGlow).toHaveBeenCalledExactlyOnceWith(
        7,
        'voidsong_echo',
        renderer.abilityVfxFx,
        renderer.castVfxReadiness,
      );
    } finally {
      now.mockRestore();
    }
  });

  it('lets Echo supersede a direct heal and throttles both for 110 ms from the proc', () => {
    const renderer = harness(new Map([[7, objectView(new THREE.Object3D())]]), new Map());
    const ordinary = { ...healEvent(7), abilityId: 'flash_heal' };
    const echo = { ...ordinary, abilityId: 'voidsong_echo' };
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    try {
      renderer.handleEvent(ordinary);
      now.mockReturnValue(1020);
      renderer.handleEvent(echo);
      now.mockReturnValue(1129);
      renderer.handleEvent(ordinary);
      renderer.handleEvent(echo);
      now.mockReturnValue(1130);
      renderer.handleEvent(echo);
      expect(vi.mocked(renderer.vfx.spellHealGlow).mock.calls).toEqual([
        [7, 'flash_heal', renderer.abilityVfxFx, renderer.castVfxReadiness],
        [7, 'voidsong_echo', renderer.abilityVfxFx, renderer.castVfxReadiness],
        [7, 'voidsong_echo', renderer.abilityVfxFx, renderer.castVfxReadiness],
      ]);
    } finally {
      now.mockRestore();
    }
  });

  it('clears a stale throttle entry when removal finds no view', () => {
    const healGlowAt = new Map([[7, { at: 12345, echo: true }]]);
    const renderer = harness(new Map(), healGlowAt);

    renderer.removeView(7);

    expect(healGlowAt.has(7)).toBe(false);
  });

  it('retains the 110ms throttle for targets with a view', () => {
    const views = new Map([[7, objectView(new THREE.Object3D())]]);
    const healGlowAt = new Map<number, HealBloom>();
    const renderer = harness(views, healGlowAt);
    const now = vi.spyOn(performance, 'now');
    now.mockReturnValueOnce(1000).mockReturnValueOnce(1050).mockReturnValueOnce(1111);

    renderer.handleEvent(healEvent(7));
    renderer.handleEvent(healEvent(7));
    renderer.handleEvent(healEvent(7));

    expect(renderer.vfx.spellHealGlow).toHaveBeenCalledTimes(2);
    expect(healGlowAt.get(7)?.at).toBe(1111);
    now.mockRestore();
  });

  it('drops the throttle entry when the healed entity loses its view', () => {
    const views = new Map([
      [7, objectView(new THREE.Object3D())],
      [9, objectView(new THREE.Object3D())],
    ]);
    const healGlowAt = new Map([
      [7, { at: 12345, echo: true }],
      [9, { at: 67890, echo: false }],
    ]);
    const renderer = harness(views, healGlowAt);

    renderer.removeView(7);

    expect(healGlowAt.has(7)).toBe(false);
    expect(healGlowAt.has(9)).toBe(true);
  });

  it('is a no-op when the entity never bloomed a heal glow', () => {
    const views = new Map([[7, objectView(new THREE.Object3D())]]);
    const healGlowAt = new Map<number, HealBloom>();
    const renderer = harness(views, healGlowAt);

    expect(() => renderer.removeView(7)).not.toThrow();
    expect(healGlowAt.size).toBe(0);
  });

  it('evicts on a terminal despawn too, not only interest-range churn', () => {
    const views = new Map([[7, objectView(new THREE.Object3D())]]);
    const healGlowAt = new Map([[7, { at: 12345, echo: true }]]);
    const renderer = harness(views, healGlowAt);

    renderer.removeView(7, true);

    expect(healGlowAt.has(7)).toBe(false);
  });
});
