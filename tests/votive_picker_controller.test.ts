// @vitest-environment happy-dom
// The descent's pick-one-of-three overlay (src/ui/hud/delve/votive_picker_controller.ts)
// and the delve event router (src/ui/hud/delve/delve_event_router.ts): repeated
// identical frames do no DOM work, Decide later folds and reopens, a card click
// sends exactly one authoritative pick, the shrine choice wins over a queued
// offer, and the router keeps the moved lockpick cue mapping and bark gating.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SimEvent } from '../src/sim/types';
import { type DelveEventPort, DelveEventRouter } from '../src/ui/hud/delve/delve_event_router';
import { VotivePickerController } from '../src/ui/hud/delve/votive_picker_controller';
import { setLanguage } from '../src/ui/i18n';
import type { DelveRunInfo } from '../src/world_api';
import { DESCENT_RUN_DEFAULTS } from './helpers/delve_run_info';

function run(overrides: Partial<DelveRunInfo> = {}): DelveRunInfo {
  return {
    delveId: 'collapsed_reliquary',
    tierId: 'normal',
    slot: 0,
    origin: { x: 0, z: 0 },
    moduleIndex: 0,
    moduleCount: 2,
    modules: ['reliquary_sunken_ossuary', 'reliquary_bell_niche'],
    objective: { kind: 'kill_boss', counts: [0], complete: false },
    affixes: [],
    completed: false,
    exitPortalOpen: false,
    bountiful: false,
    rite: null,
    ...DESCENT_RUN_DEFAULTS,
    ...overrides,
  };
}

const OFFER = {
  floorIndex: 0,
  tier: 'd' as const,
  choices: ['vot_keen_flame', 'vot_tallow_skin', 'vot_mending_wax'],
};

function setup(initial: DelveRunInfo | null) {
  const world = {
    delveRun: initial,
    delveVotivePick: vi.fn(),
    delveVotiveReroll: vi.fn(),
    delveShrineChoose: vi.fn(),
  };
  const click = vi.fn();
  const picker = new VotivePickerController({ document, world: () => world, click });
  return { world, click, picker };
}

describe('VotivePickerController', () => {
  beforeEach(() => {
    setLanguage('en');
    document.body.innerHTML = '<div id="ui"></div>';
  });

  it('paints nothing without an offer, and three cards with one', () => {
    const { world, picker } = setup(run());
    picker.update();
    expect(document.getElementById('delve-votives')).toBeNull();
    world.delveRun = run({ offer: OFFER });
    picker.update();
    const cards = document.querySelectorAll('#delve-votives .fa-card');
    expect(cards.length).toBe(3);
    expect(cards[0].textContent).toContain('Keen Flame');
  });

  it('does no DOM work on a repeated identical frame', () => {
    const { picker } = setup(run({ offer: OFFER }));
    picker.update();
    const root = document.getElementById('delve-votives')!;
    const before = root.innerHTML;
    const spy = vi.spyOn(root, 'innerHTML', 'set');
    picker.update();
    picker.update();
    expect(spy).not.toHaveBeenCalled();
    expect(root.innerHTML).toBe(before);
  });

  it('sends one pick per click and locks the row until the snapshot lands', () => {
    const { world, click, picker } = setup(run({ offer: OFFER }));
    picker.update();
    const cards = [...document.querySelectorAll<HTMLButtonElement>('#delve-votives .fa-card')];
    cards[1].click();
    cards[1].click();
    cards[2].click();
    expect(world.delveVotivePick).toHaveBeenCalledTimes(1);
    expect(world.delveVotivePick).toHaveBeenCalledWith('vot_tallow_skin');
    expect(click).toHaveBeenCalledTimes(1);
    expect(cards.every((c) => c.disabled)).toBe(true);
  });

  it('Decide later folds into a pill that reopens the same offer', () => {
    const { picker } = setup(run({ offer: OFFER }));
    picker.update();
    document.querySelector<HTMLButtonElement>('#delve-votives .dv-later')!.click();
    expect(document.getElementById('delve-votives')!.style.display).toBe('none');
    const pill = document.querySelector<HTMLButtonElement>('#delve-votives-pill .dvp-open')!;
    expect(pill).not.toBeNull();
    expect(document.activeElement).toBe(pill);
    pill.click();
    expect(document.getElementById('delve-votives')!.style.display).toBe('flex');
    expect(document.activeElement?.classList.contains('fa-card')).toBe(true);
  });

  it('offers Rekindle only while one is left, and forwards it', () => {
    const { world, picker } = setup(run({ offer: OFFER, rerolls: 1 }));
    picker.update();
    document.querySelector<HTMLButtonElement>('#delve-votives .dv-reroll')!.click();
    expect(world.delveVotiveReroll).toHaveBeenCalledTimes(1);
    world.delveRun = run({ offer: OFFER, rerolls: 0 });
    picker.update();
    expect(document.querySelector('#delve-votives .dv-reroll')).toBeNull();
  });

  it('shows the shrine choice over a queued Votive and forwards the choice', () => {
    const { world, picker } = setup(run({ offer: OFFER, shrine: ['rest', 'omen_thin_blood'] }));
    picker.update();
    const cards = [...document.querySelectorAll<HTMLButtonElement>('#delve-votives .fa-card')];
    expect(cards.map((c) => c.querySelector('.fa-name')?.textContent)).toEqual([
      'Rest',
      'Thin Blood',
    ]);
    cards[0].click();
    expect(world.delveShrineChoose).toHaveBeenCalledWith('rest');
    expect(world.delveVotivePick).not.toHaveBeenCalled();
  });

  it('clears both surfaces when the run ends', () => {
    const { world, picker } = setup(run({ offer: OFFER }));
    picker.update();
    world.delveRun = null;
    picker.update();
    // The body empties; the root keeps only its Edit Frames chrome.
    expect(document.querySelectorAll('#delve-votives .fa-card')).toHaveLength(0);
    expect(document.querySelector('#delve-votives .dv-body')?.innerHTML ?? '').toBe('');
  });
});

describe('DelveEventRouter', () => {
  function port(): DelveEventPort & { calls: string[] } {
    const calls: string[] = [];
    const rec =
      (name: string) =>
      (...args: unknown[]) => {
        calls.push(`${name}:${args.map(String).join(',')}`);
      };
    return {
      calls,
      playerId: () => 1,
      playerName: () => 'Me',
      entityName: (id) => (id === 2 ? 'Bryn' : '?'),
      affixName: () => 'Bad Air',
      companionEntityId: () => 50,
      tones: {
        lockYield: 'y',
        companion: 'c',
        lore: 'l',
        gain: 'g',
        info: 'i',
        warn: 'w',
        loss: 'x',
      },
      log: rec('log'),
      combatLog: rec('combatLog'),
      banner: rec('banner'),
      chatBubble: rec('bubble'),
      playUi: rec('ui'),
      chime: rec('chime'),
      toll: rec('toll'),
      random: () => 0,
      openLockpickAnte: rec('ante'),
      openLockpickBoard: rec('board'),
      lockpickStep: rec('step'),
      endLockpick: rec('end'),
      openRitePanel: rec('rite'),
      closeRitePanel: rec('riteClose'),
      openDelveLoot: rec('loot'),
    };
  }

  it('keeps the moved lockpick cue for every step result', () => {
    const cues: Record<string, string> = {
      slip: 'lockpick_slip',
      bind: 'lockpick_bind',
      trap: 'lockpick_trap',
      pageCleared: 'lockpick_page_cleared',
      retry: 'lockpick_retry',
      success: 'lockpick_success',
      fail: 'lockpick_fail',
    };
    for (const [result, cue] of Object.entries(cues)) {
      const p = port();
      const router = new DelveEventRouter(p);
      router.handle({ type: 'lockpickStep', result } as unknown as SimEvent);
      expect(p.calls).toEqual([`step:${result}`, `ui:${cue}`]);
    }
  });

  it('never repeats the same advanced cue twice in a row', () => {
    const p = port();
    const router = new DelveEventRouter(p);
    router.handle({ type: 'lockpickStep', result: 'advanced' } as unknown as SimEvent);
    router.handle({ type: 'lockpickStep', result: 'advanced' } as unknown as SimEvent);
    const cues = p.calls.filter((c) => c.startsWith('ui:'));
    expect(cues).toEqual(['ui:lockpick_advanced_1', 'ui:lockpick_advanced_2']);
  });

  it('gates companion barks to the known set and speaks over the companion', () => {
    const p = port();
    const router = new DelveEventRouter(p);
    router.handle({ type: 'companionBark', barkId: 'not_a_bark', companionId: 'companion_tessa' });
    expect(p.calls).toEqual([]);
    router.handle({ type: 'companionBark', barkId: 'boss_pull', companionId: 'companion_edda' });
    expect(p.calls.some((c) => c.startsWith('bubble:50,'))).toBe(true);
    expect(p.calls.some((c) => c.startsWith('combatLog:') && c.endsWith(',c'))).toBe(true);
  });

  it('chimes and tolls only for the local player', () => {
    const p = port();
    const router = new DelveEventRouter(p);
    router.handle({ type: 'delveVotiveChosen', votiveId: 'vot_keen_flame', playerId: 2 });
    router.handle({ type: 'delveCandleSpent', candlesLeft: 0, playerId: 2 });
    expect(p.calls.filter((c) => c === 'chime:' || c === 'toll:')).toEqual([]);
    router.handle({ type: 'delveVotiveChosen', votiveId: 'vot_keen_flame', playerId: 1 });
    router.handle({ type: 'delveCandleSpent', candlesLeft: 0, playerId: 1 });
    expect(p.calls.filter((c) => c === 'chime:' || c === 'toll:')).toEqual(['chime:', 'toll:']);
  });

  it('leaves every non-delve event to the Hud', () => {
    const router = new DelveEventRouter(port());
    expect(router.handle({ type: 'log', text: 'x' })).toBe(false);
  });
});
