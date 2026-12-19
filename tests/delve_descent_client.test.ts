// The roguelike descent's client half: the pure HUD view core
// (src/ui/hud/delve/descent_view.ts), the server's delve command module
// (server/delve_commands.ts) input validation and routing, and the ClientWorld
// mirror (the ddeep self key, the derived unlock ladder, the three commands).

import { describe, expect, it, vi } from 'vitest';
import { DELVE_COMMAND_NAMES, handleDelveCommand } from '../server/delve_commands';
import { wireEntity } from '../server/game';
import { DELVES } from '../src/sim/data';
import { createPlayer } from '../src/sim/entity';
import type { SimEvent } from '../src/sim/types';
import {
  descentDeepestLine,
  descentEventLine,
  descentPickerView,
  descentScheduleLine,
  descentTrackerView,
  descentUnlockViews,
  votiveCardView,
} from '../src/ui/hud/delve/descent_view';
import { setLanguage, t } from '../src/ui/i18n';
import type { DelveRunInfo } from '../src/world_api';
import { bareClient } from './helpers/bare_client';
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

describe('descent view core', () => {
  setLanguage('en');

  it('shows no picker without an offer or a shrine', () => {
    expect(descentPickerView(null)).toBeNull();
    expect(descentPickerView(run())).toBeNull();
  });

  it('builds a Votive picker from the front offer, with Rekindle only when one is left', () => {
    const view = descentPickerView(
      run({
        offer: {
          floorIndex: 1,
          tier: 'c',
          choices: ['vot_bright_brand', 'vot_warded_vigil', 'vot_relit_wick'],
        },
        offersPending: 2,
        rerolls: 1,
      }),
    )!;
    expect(view.kind).toBe('votive');
    expect(view.cards.map((c) => c.id)).toEqual([
      'vot_bright_brand',
      'vot_warded_vigil',
      'vot_relit_wick',
    ]);
    expect(view.cards.every((c) => c.cardClass === 'gold')).toBe(true);
    expect(view.cards[0].name).toBe('Bright Brand');
    expect(view.cards[1].chip).toBe('Ward');
    expect(view.pending).toContain('2');
    expect(view.reroll?.label).toBe(t('delveUi.descent.rekindle'));
    const noReroll = descentPickerView(
      run({ offer: { floorIndex: 0, tier: 'd', choices: ['vot_keen_flame'] }, rerolls: 0 }),
    )!;
    expect(noReroll.reroll).toBeNull();
    expect(noReroll.signature).not.toBe(view.signature);
  });

  it('a pending shrine choice wins over a queued Votive', () => {
    const view = descentPickerView(
      run({
        offer: { floorIndex: 2, tier: 'c', choices: ['vot_bright_brand'] },
        shrine: ['rest', 'omen_thin_blood'],
        shrineUsed: false,
      }),
    )!;
    expect(view.kind).toBe('shrine');
    expect(view.cards.map((c) => c.name)).toEqual(['Rest', 'Thin Blood']);
    expect(descentPickerView(run({ shrine: ['rest'], shrineUsed: true }))).toBeNull();
  });

  it('a Votive that fits the build says what it adds', () => {
    const view = descentPickerView(
      run({
        votives: ['vot_bright_brand', 'vot_searing_wick'],
        offer: {
          floorIndex: 3,
          tier: 'b',
          choices: ['vot_bright_brand', 'vot_warded_vigil'],
        },
      }),
    )!;
    const [brand, vigil] = view.cards;
    // A second Bright Brand: the stack line, then what both copies give together,
    // then the third Ember Votive waking Ember Resonance.
    expect(brand.synergy[0]).toBe(t('delveUi.descent.synergyStack', { held: '1', count: '2' }));
    expect(brand.synergy.length).toBeGreaterThan(2);
    expect(brand.synergy.at(-1)).toContain('Ember Resonance');
    expect(brand.litName).toBe(t('delveUi.descent.stacked', { count: '2', name: 'Bright Brand' }));
    // A Ward card with no Ward held fits nothing yet.
    expect(vigil.synergy).toEqual([]);
    expect(vigil.litName).toBe('Warded Vigil');
  });

  it('maps Votive tiers onto the Fiesta card family classes', () => {
    expect(votiveCardView('vot_keen_flame').cardClass).toBe('silver');
    expect(votiveCardView('vot_pyre_heart').cardClass).toBe('prismatic');
    expect(votiveCardView('vot_pyre_heart').chipClass).toBe('cat-offense');
  });

  it('draws the tracker: floor line, path, depth, Candles, allies, banked Marks, boons', () => {
    const view = descentTrackerView(
      run({
        floorIndex: 2,
        levelBonus: 1,
        scalePct: 0.06,
        candles: 2,
        party: [{ playerId: 9, candles: 0 }],
        eliteMarks: 1,
        affixesPending: 1,
        votives: ['vot_tallow_skin'],
        omen: 'omen_rusted_mail',
        resonance: ['ward'],
      }),
      (id) => (id === 9 ? 'Ally' : '?'),
    );
    expect(view.floorLine).toBe('Floor 3 of 6: Elite');
    expect(view.path.map((s) => s.state)).toEqual([
      'done',
      'done',
      'here',
      'ahead',
      'ahead',
      'ahead',
    ]);
    expect(view.nextLine).toBe('Next: Shrine');
    expect(view.depthLine).toContain('+1');
    expect(view.depthLine).toContain('6%');
    expect(view.candlesLine).toBe('Candles: 2');
    expect(view.allyCandles).toEqual(['Ally: 0 Candles']);
    expect(view.eliteMarksLine).toContain('1');
    expect(view.votives[0].name).toBe('Tallow Skin');
    expect(view.omen?.name).toBe('Rusted Mail');
    expect(view.resonance[0].name).toBe('Ward Resonance');
    const floorOne = descentTrackerView(run(), () => '?');
    expect(floorOne.depthLine).toBeNull();
    expect(floorOne.eliteMarksLine).toBeNull();
  });

  it('summarizes the board: schedule per tier, deepest descent, the unlock ladder', () => {
    expect(descentScheduleLine(DELVES.collapsed_reliquary, 'heroic')).toBe(
      '7 floors: Fight, Fight, Elite, Fight, Shrine, Fight, and Finale',
    );
    expect(descentDeepestLine(0)).toBe(t('delveUi.descent.board.deepestNone'));
    expect(descentDeepestLine(4)).toContain('4');
    const ladder = descentUnlockViews(['kindling']);
    expect(ladder.map((r) => r.earned)).toEqual([true, false, false, false]);
    expect(ladder[3].name).toBe('Hallowed Ground');
  });

  it('writes a line for every descent event, self and ally worded apart', () => {
    const names = {
      me: 1,
      playerName: (id: number) => (id === 2 ? 'Bryn' : '?'),
      affixName: () => 'Bad Air',
    };
    const line = (ev: SimEvent) => descentEventLine(ev, names);
    expect(
      line({
        type: 'delveFloorCleared',
        delveId: 'x',
        floorIndex: 2,
        floorKind: 'elite',
        xp: 50,
        copper: 3,
        eliteMarks: 1,
      })?.text,
    ).toContain('Floor 3 cleared');
    expect(
      line({
        type: 'delveFloorCleared',
        delveId: 'x',
        floorIndex: 3,
        floorKind: 'shrine',
        xp: 0,
        copper: 0,
        eliteMarks: 0,
      }),
    ).toBeNull();
    expect(line({ type: 'delveVotiveChosen', votiveId: 'vot_keen_flame', playerId: 1 })?.text).toBe(
      'You light Keen Flame.',
    );
    expect(line({ type: 'delveVotiveChosen', votiveId: 'vot_keen_flame', playerId: 2 })?.text).toBe(
      'Bryn lights Keen Flame.',
    );
    expect(line({ type: 'delveResonance', vow: 'ember', playerId: 1 })?.banner).toBe(
      'Ember Resonance',
    );
    expect(line({ type: 'delveAffixAdded', affixId: 'bad_air' })?.text).toContain('Bad Air');
    expect(line({ type: 'delveCandleSpent', candlesLeft: 0, playerId: 1 })?.tone).toBe('loss');
    expect(line({ type: 'delveCandleSpent', candlesLeft: 1, playerId: 2 })?.text).toContain('Bryn');
    expect(line({ type: 'delveShrineChosen', choiceId: 'rest', playerId: 1 })?.text).toBe(
      'You rest at the shrine.',
    );
    expect(
      line({ type: 'delveShrineChosen', choiceId: 'omen_thin_blood', playerId: 2 })?.text,
    ).toContain('Thin Blood');
    expect(line({ type: 'delveUnlock', unlockId: 'kindling' })?.banner).toContain('Kindling');
    expect(line({ type: 'delveSettled', marks: 2 })?.text).toContain('2');
    expect(
      line({ type: 'delveFailed', delveId: 'x', tierId: 'normal', floorIndex: 3, floorCount: 6 })
        ?.text,
    ).toBe('The descent ends on floor 4 of 6.');
    expect(line({ type: 'delveFailed', delveId: 'x', tierId: 'normal' })).toBeNull();
  });
});

describe('server delve commands', () => {
  function port() {
    const sim = {
      entities: new Map(),
      delveVotivePick: vi.fn(),
      delveVotiveReroll: vi.fn(),
      delveShrineChoose: vi.fn(),
    };
    return { sim: sim as any, pid: 7, resync: vi.fn(), outcome: vi.fn() };
  }

  it('owns the descent commands alongside the shipped delve ones', () => {
    for (const cmd of [
      'delve_votive_pick',
      'delve_votive_reroll',
      'delve_shrine_choose',
      'enter_delve',
    ]) {
      expect(DELVE_COMMAND_NAMES).toContain(cmd);
    }
  });

  it('forwards a well-formed Votive pick, reroll and shrine choice for the sender', () => {
    const p = port();
    handleDelveCommand(p, 'delve_votive_pick', { votiveId: 'vot_keen_flame' });
    handleDelveCommand(p, 'delve_votive_reroll', {});
    handleDelveCommand(p, 'delve_shrine_choose', { choiceId: 'rest' });
    expect(p.sim.delveVotivePick).toHaveBeenCalledWith('vot_keen_flame', 7);
    expect(p.sim.delveVotiveReroll).toHaveBeenCalledWith(7);
    expect(p.sim.delveShrineChoose).toHaveBeenCalledWith('rest', 7);
  });

  it('drops malformed ids before they reach the Sim', () => {
    const p = port();
    handleDelveCommand(p, 'delve_votive_pick', { votiveId: 42 });
    handleDelveCommand(p, 'delve_votive_pick', { votiveId: '' });
    handleDelveCommand(p, 'delve_votive_pick', { votiveId: 'x'.repeat(200) });
    handleDelveCommand(p, 'delve_shrine_choose', { choiceId: null });
    expect(p.sim.delveVotivePick).not.toHaveBeenCalled();
    expect(p.sim.delveShrineChoose).not.toHaveBeenCalled();
  });
});

describe('ClientWorld descent mirror', () => {
  it('mirrors ddeep and derives the unlock ladder from its mirrors', () => {
    const client = bareClient(1);
    const self = wireEntity(createPlayer(1, 'warrior', { x: 0, y: 0, z: 0 }, 'Delver'));
    expect(client.delveDeepest).toBe(0);
    expect(client.delveUnlocks).toEqual([]);
    (client as any).applySnapshot({ t: 'snap', ents: [], self: { ...self, ddeep: 3 } });
    expect(client.delveDeepest).toBe(3);
    expect(client.delveUnlocks).toEqual(['kindling']);
    (client as any).applySnapshot({
      t: 'snap',
      ents: [],
      self: { ...self, dclears: { 'drowned_litany:heroic': 1 } },
    });
    expect(client.delveUnlocks).toEqual(['kindling', 'first_light', 'hallowed_ground']);
  });

  it('sends the three descent commands', () => {
    const client = bareClient(1);
    const sent: unknown[] = [];
    (client as any).cmd = (c: unknown) => sent.push(c);
    client.delveVotivePick('vot_keen_flame');
    client.delveVotiveReroll();
    client.delveShrineChoose('omen_thin_blood');
    expect(sent).toEqual([
      { cmd: 'delve_votive_pick', votiveId: 'vot_keen_flame' },
      { cmd: 'delve_votive_reroll' },
      { cmd: 'delve_shrine_choose', choiceId: 'omen_thin_blood' },
    ]);
  });
});
