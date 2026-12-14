// The chopper's axe, the miner's pick, the herbalist's sickle, the swing and the
// kneel (render/tree_chopping.ts), and that none of them can stick.
import { describe, expect, it, vi } from 'vitest';
import {
  CHOP_AXE_ITEM,
  HERB_SICKLE_ITEM,
  KNEEL_LOW_AT,
  KNEEL_RISE_SEC,
  MINE_PICK_ITEM,
  TreeChopping,
} from '../src/render/tree_chopping';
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
  // A stand-in body whose kneel holds until something else takes it over.
  let kneeled = false;
  const body = {
    playChop: vi.fn(() => 1),
    playKneel: vi.fn(() => {
      kneeled = true;
      return 2;
    }),
    holdKneel: vi.fn((at: number | null) => {
      if (at === null) kneeled = false;
      return kneeled;
    }),
    interrupt: () => {
      kneeled = false;
    },
  };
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

  it('holds a pickaxe and swings it while a vein cast runs, a hunter too', () => {
    const w = setup({ mainhandItemId: 'worn_crossbow' });
    w.chop.begin(7, 'ore');
    expect(w.frame()).toBe(MINE_PICK_ITEM);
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
    w.chop.begin(7, 'ore');
    expect(w.frame()).toBe(MINE_PICK_ITEM);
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

describe('a herbalist at work', () => {
  it('kneels once with a sickle, holds low, cuts, and stands when the herb is picked', () => {
    const w = setup({ mainhandItemId: 'worn_crossbow' });
    w.chop.begin(7, 'herb');
    expect(w.frame()).toBe(HERB_SICKLE_ITEM);
    w.frame(60);
    expect(w.body.playKneel).toHaveBeenCalledTimes(1);
    expect(w.body.playChop).not.toHaveBeenCalled();
    expect(w.bite).toHaveBeenCalled();
    // Held near the bottom of the kneel the whole time.
    const held = w.body.holdKneel.mock.calls.map(([at]) => at).filter((at) => at !== null);
    expect(held.length).toBeGreaterThan(50);
    for (const at of held) expect(Math.abs((at as number) - KNEEL_LOW_AT)).toBeLessThan(0.03);
    w.e.castingAbility = null;
    // The sickle stays in hand while the body stands up, then the crossbow returns.
    expect(w.frame()).toBe(HERB_SICKLE_ITEM);
    expect(w.body.holdKneel).toHaveBeenLastCalledWith(null);
    expect(w.frame(Math.ceil(KNEEL_RISE_SEC / 0.05) + 1)).toBe('worn_crossbow');
    w.frame(40);
    expect(w.body.playKneel).toHaveBeenCalledTimes(1);
  });

  it('kneels again when a hit reaction knocks it out of the kneel', () => {
    const w = setup();
    w.chop.begin(7, 'herb');
    w.frame(40);
    w.body.interrupt();
    w.frame(40);
    expect(w.body.playKneel).toHaveBeenCalledTimes(2);
  });

  it('a new cast during the stand takes over at once', () => {
    const w = setup();
    w.chop.begin(7, 'herb');
    w.frame(40);
    w.e.castingAbility = null;
    w.frame();
    w.chop.begin(7, 'ore');
    w.e.castingAbility = GATHER_CAST_ID;
    expect(w.frame()).toBe(MINE_PICK_ITEM);
  });

  it('does not stand a body that never knelt', () => {
    const w = setup({ castingAbility: null });
    w.chop.begin(7, 'herb');
    w.e.dead = true;
    w.frame();
    expect(w.body.holdKneel).not.toHaveBeenCalledWith(null);
  });
});
