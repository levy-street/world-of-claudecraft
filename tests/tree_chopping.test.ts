// The chopper's axe and the swing (render/tree_chopping.ts), and that neither can
// stick. Ore and herbs are static nodes in this stage: no tool swap for them.
import { describe, expect, it, vi } from 'vitest';
import * as treeChopping from '../src/render/tree_chopping';
import { CHOP_AXE_ITEM, TreeChopping } from '../src/render/tree_chopping';
import { type Entity, GATHER_CAST_ID } from '../src/sim/types';

function setup(over: Partial<Entity> = {}) {
  const bite = vi.fn();
  const chop = new TreeChopping(bite);
  const e = {
    id: 7,
    mainhandItemId: 'worn_sword',
    castingAbility: GATHER_CAST_ID,
    dead: false,
    weaponStowed: false,
    ...over,
  } as Entity;
  const body = { playChop: vi.fn(() => 1) };
  const frame = (n = 1) => {
    let held: string | null = null;
    for (let i = 0; i < n; i++) held = chop.sync(e, body, 0.05);
    return held;
  };
  return { bite, chop, e, body, frame };
}

describe('a logger at work', () => {
  it('holds an axe and keeps swinging only while the tree cast runs', () => {
    const w = setup();
    expect(w.frame()).toBe('worn_sword');
    w.chop.begin(7, 'wood');
    expect(w.frame()).toBe(CHOP_AXE_ITEM);
    w.frame(40);
    expect(w.body.playChop.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(w.bite).toHaveBeenCalled();
    w.e.castingAbility = null;
    expect(w.frame()).toBe('worn_sword');
    const swings = w.body.playChop.mock.calls.length;
    w.frame(40);
    expect(w.body.playChop.mock.calls.length).toBe(swings);
  });

  it('holds the axe while a tree cast runs, a hunter too', () => {
    const w = setup({ mainhandItemId: 'worn_crossbow' });
    w.chop.begin(7, 'wood');
    expect(w.frame()).toBe(CHOP_AXE_ITEM);
    w.frame(40);
    expect(w.body.playChop.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(w.bite).toHaveBeenCalled();
    w.e.castingAbility = null;
    expect(w.frame()).toBe('worn_crossbow');
  });

  it('never shows a work tool for any other cast', () => {
    const w = setup();
    w.chop.begin(7, undefined);
    expect(w.frame()).toBe('worn_sword');
  });

  it('a later cast clears or replaces a chop that ended out of sight', () => {
    const w = setup();
    w.chop.begin(7, 'wood');
    w.chop.begin(7, 'wood');
    expect(w.frame()).toBe(CHOP_AXE_ITEM);
    w.chop.begin(7, undefined);
    expect(w.frame()).toBe('worn_sword');
  });

  it('gives the weapon back on death, and when the body leaves view', () => {
    const w = setup();
    w.chop.begin(7, 'wood');
    w.frame();
    w.e.dead = true;
    expect(w.frame()).toBe('worn_sword');
    w.e.dead = false;
    w.chop.begin(7, 'wood');
    w.chop.forget(7);
    expect(w.frame()).toBe('worn_sword');
  });

  it('waits for a sheathed weapon to be drawn before the first swing', () => {
    const w = setup({ weaponStowed: true });
    w.chop.begin(7, 'wood');
    w.frame(4);
    expect(w.body.playChop).not.toHaveBeenCalled();
    w.frame(10);
    expect(w.body.playChop).toHaveBeenCalled();
  });

  it('waits out the moment the cast event beats its snapshot', () => {
    const w = setup({ castingAbility: null });
    w.chop.begin(7, 'wood');
    expect(w.frame(5)).toBe(CHOP_AXE_ITEM);
    expect(w.frame(20)).toBe('worn_sword');
  });
});

describe('a miner or herbalist at work (static nodes in this stage)', () => {
  it('has no mining pick hold in this stage', () => {
    expect('MINE_PICK_ITEM' in treeChopping).toBe(false);
  });

  for (const type of ['ore', 'herb'] as const) {
    it(`gets no tool swap and no swing for a ${type} gather cast`, () => {
      const w = setup({ mainhandItemId: 'worn_crossbow' });
      w.chop.begin(7, type);
      expect(w.frame()).toBe('worn_crossbow');
      w.frame(60);
      expect(w.body.playChop).not.toHaveBeenCalled();
      expect(w.bite).not.toHaveBeenCalled();
    });

    it(`a ${type} cast clears a chop that ended out of sight`, () => {
      const w = setup();
      w.chop.begin(7, 'wood');
      w.chop.begin(7, type);
      expect(w.frame()).toBe('worn_sword');
    });
  }
});
