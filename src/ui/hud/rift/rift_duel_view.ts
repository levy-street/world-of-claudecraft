// Durgan Riftsunder's forced duel, as the frame shows it: the pure core.
//
// The sim publishes the bout on the ranked-rift kit view (IWorld.riftBossKit, a 'duel'
// effect: the two duelists, their equal stamina pools, the phase and its clock), the same
// shape from the offline Sim and from the ClientWorld's mirror. This decides everything
// the frame says: whether it shows at all, whether the viewer is IN the bout (the full
// frame, themselves on the left) or watching it (the compact frame), both names, both
// stamina fractions, and the one phase line (the countdown, the call to fight, the fight
// clock, the verdict). The frame is the ONLY clock a kit bout shows: the sim keeps the
// generic duel banners silent for it (social/duel.ts markQuietDuel), so the two can never
// disagree on screen.
//
// DOM-free and allocation-light: one state object is mutated in place per call. Names are
// resolved by an injected lookup (the painter's host passes entityDisplayName over the
// live roster), so the core never touches a world.

import { RIFT_KIT_TUNING } from '../../../sim/content/rift/rift_boss_kit_tuning';
import type { RiftBossKitView, RiftKitDuelView } from '../../../sim/rift/rift_boss_kit/types';
import { formatNumber, type TranslationKey, t } from '../../i18n';

export interface RiftDuelState {
  visible: boolean;
  /** The viewer is one of the two duelists (false: a spectator's compact frame). */
  duelist: boolean;
  phase: RiftKitDuelView['phase'] | null;
  leftId: number;
  rightId: number;
  leftName: string;
  rightName: string;
  leftStamina: number;
  rightStamina: number;
  maxStamina: number;
  /** Stamina over its pool, 0..1. */
  leftFrac: number;
  rightFrac: number;
  /** The one line under the bars: countdown, fight clock or verdict. */
  phaseText: string;
  /** The verdict names the viewer (gold), a rival (neutral), no one (a draw), or
   *  calls the bout thrown (both duelists Humbled, Durgan's Scorn grows). */
  verdict: 'none' | 'you' | 'other' | 'draw' | 'thrown';
  /** The duelist's how-to-win line ('' for spectators and once the bout is decided). */
  hint: string;
}

export function createRiftDuelState(): RiftDuelState {
  return {
    visible: false,
    duelist: false,
    phase: null,
    leftId: 0,
    rightId: 0,
    leftName: '',
    rightName: '',
    leftStamina: 0,
    rightStamina: 0,
    maxStamina: 0,
    leftFrac: 0,
    rightFrac: 0,
    phaseText: '',
    verdict: 'none',
    hint: '',
  };
}

/** The title every duel frame carries: the challenge's own name. */
export const RIFT_DUEL_TITLE_KEY: TranslationKey = 'sim.rift.kit.name.duel';

const WHOLE = { maximumFractionDigits: 0, useGrouping: false } as const;
/** How long the frame shouts the start once the fight phase opens. */
export const RIFT_DUEL_FIGHT_CALL_SEC = 1.2;
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

const D = RIFT_KIT_TUNING.duel;

/** The duelist's how-to-win line, every number from the kit tuning the sim reads. */
export function riftDuelHint(): string {
  return t('hudChrome.riftDuel.hint', {
    seconds: formatNumber(D.fightSec, WHOLE),
    heal: formatNumber(Math.round(D.endHealShare * 100), WHOLE),
  });
}

function findDuel(kit: RiftBossKitView | null): RiftKitDuelView | null {
  if (!kit) return null;
  for (const e of kit.effects) if (e.kind === 'duel') return e;
  return null;
}

/** Fill `out` for this frame and return it (the same object every call). */
export function riftDuelState(
  kit: RiftBossKitView | null,
  viewerId: number,
  nameOf: (entityId: number) => string,
  out: RiftDuelState = createRiftDuelState(),
): RiftDuelState {
  const duel = findDuel(kit);
  if (!duel) {
    out.visible = false;
    out.duelist = false;
    out.phase = null;
    out.phaseText = '';
    out.verdict = 'none';
    out.hint = '';
    return out;
  }
  // The viewer always stands on the left of their own bout.
  const viewerIsB = duel.bId === viewerId;
  const duelist = viewerIsB || duel.aId === viewerId;
  out.visible = true;
  out.duelist = duelist;
  out.phase = duel.phase;
  out.leftId = viewerIsB ? duel.bId : duel.aId;
  out.rightId = viewerIsB ? duel.aId : duel.bId;
  out.leftStamina = Math.max(0, viewerIsB ? duel.bStamina : duel.aStamina);
  out.rightStamina = Math.max(0, viewerIsB ? duel.aStamina : duel.bStamina);
  out.maxStamina = duel.maxStamina;
  out.leftFrac = duel.maxStamina > 0 ? clamp01(out.leftStamina / duel.maxStamina) : 0;
  out.rightFrac = duel.maxStamina > 0 ? clamp01(out.rightStamina / duel.maxStamina) : 0;
  out.leftName = nameOf(out.leftId);
  out.rightName = nameOf(out.rightId);

  const seconds = formatNumber(Math.max(0, Math.ceil(duel.remaining)), WHOLE);
  if (duel.phase === 'countdown') {
    out.verdict = 'none';
    out.phaseText = t('hudChrome.riftDuel.countdown', { seconds });
  } else if (duel.phase === 'fight') {
    out.verdict = 'none';
    // The opening beat calls the start (the countdown's payoff), then the fight clock.
    out.phaseText =
      duel.total - duel.remaining < RIFT_DUEL_FIGHT_CALL_SEC
        ? t('hudChrome.riftDuel.fight')
        : t('hudChrome.riftDuel.timer', { seconds });
  } else if (duel.verdict === 'collusion') {
    out.verdict = 'thrown';
    out.phaseText = t('hudChrome.riftDuel.thrown');
  } else if (duel.winnerId === null) {
    out.verdict = 'draw';
    out.phaseText = t('hudChrome.riftDuel.draw');
  } else if (duel.winnerId === viewerId) {
    out.verdict = 'you';
    out.phaseText = t('hudChrome.riftDuel.winnerYou');
  } else {
    out.verdict = 'other';
    out.phaseText = t('hudChrome.riftDuel.winner', { name: nameOf(duel.winnerId) });
  }
  out.hint = duelist && duel.phase !== 'result' ? riftDuelHint() : '';
  return out;
}
