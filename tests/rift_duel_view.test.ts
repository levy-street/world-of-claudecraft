// Durgan Riftsunder's duel frame, the pure core (src/ui/hud/rift/rift_duel_view.ts):
// shown only while the kit runs a bout, the viewer always on the left of their own bout,
// a spectator's compact frame otherwise, and one phase line (countdown, clock, verdict).

import { describe, expect, it } from 'vitest';
import type { RiftBossKitView, RiftKitDuelView } from '../src/sim/rift/rift_boss_kit/types';
import {
  createRiftDuelState,
  riftDuelHint,
  riftDuelState,
} from '../src/ui/hud/rift/rift_duel_view';
import { t } from '../src/ui/i18n';

const NAMES: Record<number, string> = { 1: 'Ayla', 2: 'Borin', 9: 'Cedric' };
const nameOf = (id: number) => NAMES[id] ?? '';

function duel(over: Partial<RiftKitDuelView> = {}): RiftKitDuelView {
  return {
    kind: 'duel',
    id: 5,
    remaining: 7.4,
    total: 10,
    phase: 'fight',
    x: 0,
    z: 0,
    radius: 3.6,
    aId: 1,
    bId: 2,
    aStamina: 600,
    bStamina: 300,
    maxStamina: 1200,
    winnerId: null,
    verdict: null,
    ...over,
  };
}

function kit(effect: RiftKitDuelView | null): RiftBossKitView {
  return {
    instanceId: 1,
    bossId: 100,
    boss: 'brute',
    rank: 'S',
    furyStacks: 0,
    effects: effect ? [effect] : [],
  } as unknown as RiftBossKitView;
}

describe('rift duel view', () => {
  it('is hidden with no kit and with no bout running', () => {
    expect(riftDuelState(null, 1, nameOf).visible).toBe(false);
    expect(riftDuelState(kit(null), 1, nameOf).visible).toBe(false);
  });

  it('duelist A sees themselves on the left', () => {
    const s = riftDuelState(kit(duel()), 1, nameOf);
    expect(s.visible).toBe(true);
    expect(s.duelist).toBe(true);
    expect([s.leftName, s.rightName]).toEqual(['Ayla', 'Borin']);
    expect(s.leftFrac).toBeCloseTo(0.5, 5);
    expect(s.rightFrac).toBeCloseTo(0.25, 5);
    expect(s.hint).toBe(riftDuelHint());
    // The hint names the 15 sec clock and the 20% heal, read from the kit tuning.
    expect(s.hint).toBe(t('hudChrome.riftDuel.hint', { seconds: '15', heal: '20' }));
    expect(s.hint).toContain('15 sec');
    expect(s.hint).toContain('20%');
  });

  it('duelist B is flipped onto the left, stamina with them', () => {
    const s = riftDuelState(kit(duel()), 2, nameOf);
    expect([s.leftName, s.rightName]).toEqual(['Borin', 'Ayla']);
    expect([s.leftStamina, s.rightStamina]).toEqual([300, 600]);
    expect(s.leftFrac).toBeCloseTo(0.25, 5);
  });

  it('a spectator gets the compact frame without the hint, in A/B order', () => {
    const s = riftDuelState(kit(duel()), 9, nameOf);
    expect(s.duelist).toBe(false);
    expect(s.hint).toBe('');
    expect([s.leftName, s.rightName]).toEqual(['Ayla', 'Borin']);
  });

  it('phase lines: countdown and fight clock round the seconds up', () => {
    expect(
      riftDuelState(kit(duel({ phase: 'countdown', remaining: 2.2 })), 1, nameOf).phaseText,
    ).toBe(t('hudChrome.riftDuel.countdown', { seconds: '3' }));
    expect(riftDuelState(kit(duel({ remaining: 7.4 })), 1, nameOf).phaseText).toBe(
      t('hudChrome.riftDuel.timer', { seconds: '8' }),
    );
  });

  it('verdicts: you, a rival, or a draw; and the hint leaves once decided', () => {
    const you = riftDuelState(kit(duel({ phase: 'result', winnerId: 1 })), 1, nameOf);
    expect(you.verdict).toBe('you');
    expect(you.phaseText).toBe(t('hudChrome.riftDuel.winnerYou'));
    expect(you.hint).toBe('');
    const rival = riftDuelState(kit(duel({ phase: 'result', winnerId: 2 })), 1, nameOf);
    expect(rival.verdict).toBe('other');
    expect(rival.phaseText).toBe(t('hudChrome.riftDuel.winner', { name: 'Borin' }));
    const watch = riftDuelState(kit(duel({ phase: 'result', winnerId: 1 })), 9, nameOf);
    expect(watch.verdict).toBe('other');
    const draw = riftDuelState(kit(duel({ phase: 'result', winnerId: null })), 1, nameOf);
    expect(draw.verdict).toBe('draw');
    expect(draw.phaseText).toBe(t('hudChrome.riftDuel.draw'));
  });

  it('a thrown duel is called out as such, for duelists and spectators alike', () => {
    for (const viewer of [1, 9]) {
      const s = riftDuelState(
        kit(duel({ phase: 'result', winnerId: null, verdict: 'collusion' })),
        viewer,
        nameOf,
      );
      expect(s.verdict).toBe('thrown');
      expect(s.phaseText).toBe(t('hudChrome.riftDuel.thrown'));
      expect(s.hint).toBe('');
    }
    // A timeout draw (no collusion) still reads as a draw.
    const draw = riftDuelState(
      kit(duel({ phase: 'result', winnerId: null, verdict: 'timeout' })),
      1,
      nameOf,
    );
    expect(draw.verdict).toBe('draw');
  });

  it('clamps stamina and survives an empty pool', () => {
    const s = riftDuelState(kit(duel({ aStamina: -40, bStamina: 5000 })), 1, nameOf);
    expect(s.leftStamina).toBe(0);
    expect(s.leftFrac).toBe(0);
    expect(s.rightFrac).toBe(1);
    const z = riftDuelState(kit(duel({ maxStamina: 0 })), 1, nameOf);
    expect(z.leftFrac).toBe(0);
  });

  it('reuses one state object', () => {
    const out = createRiftDuelState();
    expect(riftDuelState(kit(duel()), 1, nameOf, out)).toBe(out);
    expect(riftDuelState(null, 1, nameOf, out)).toBe(out);
    expect(out.visible).toBe(false);
    expect(out.hint).toBe('');
  });
});
