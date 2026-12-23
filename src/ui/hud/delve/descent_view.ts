// Pure view core for the roguelike descent HUD (docs/prd/delves-roguelike.md):
// the Votive and shrine picker, the tracker's descent block, the board's descent
// summary and unlock ladder, and the chat lines for the descent's sim events.
// DOM-free and Three-free (registered in UI_PURE_CORES), so every string and
// decision here is unit-testable; the painters in votive_picker_controller.ts,
// delve_tracker_controller.ts and delve_board_controller.ts only write it out.
//
// Every visible string comes from a delveUi.descent.* t() key; the sim sends ids.

import {
  DELVE_RESONANCE_THRESHOLD,
  DELVE_RESONANCES,
  DELVE_SHRINE_REST,
  DELVE_VOTIVES,
  DESCENT_UNLOCKS,
  type DescentUnlockId,
} from '../../../sim/content/delves/votives';
import { activeCombos, parseBargain } from '../../../sim/delves/descent_extras';
import { PACT_BET } from '../../../sim/delves/pact_bet';
import { copiesToEvolve } from '../../../sim/delves/pact_evolutions';
import { isPathOffer, perilOfChoice } from '../../../sim/delves/perilous_path';
import {
  VOTIVE_RARITY,
  VOTIVE_TIER_ORDER,
  votiveTierWeights,
} from '../../../sim/delves/votive_core';
import { ENDLESS_TUNING } from '../../../sim/endless_descent';
import { HOARD_GOBLIN_TEMPLATE_ID } from '../../../sim/rift/hoard_goblin';
import type {
  DelveDef,
  DelveFloorKind,
  DelveVotiveTier,
  DelveVow,
  SimEvent,
} from '../../../sim/types';
import type { DelveRunInfo } from '../../../world_api';
import { tEntity } from '../../entity_i18n';
import { esc } from '../../esc';
import {
  formatList,
  formatMoney,
  formatNumber,
  type TranslationKey,
  t,
  tOptional,
} from '../../i18n';
import {
  comboDescription,
  comboName,
  comboSynergyLine,
  curseDescription,
  curseName,
  descentExtraEventLine,
  isAltarOffer,
  twistView,
} from './descent_extras_view';
import {
  descentPeakEventLine,
  evolutionTipLine,
  evolvedName,
  evolveSynergyLine,
  nemesisTrackerLine,
  perilDescription,
  perilName,
  perilTrackerLine,
} from './descent_peaks_view';
import {
  betStreakLine,
  type PactBetView,
  pactBetView,
  prismaticName,
  prismaticWorth,
} from './pact_bet_view';
import {
  type VotiveLiveState,
  votiveIdStatLines,
  votiveLiveHeader,
  votiveStatLines,
} from './votive_stat_lines';

const num = (n: number): string => formatNumber(n, { maximumFractionDigits: 0 });

/** The card class per Votive tier: the Fiesta card frame in the item quality
 * colours, D (poor grey) through S (legendary orange). */
export const VOTIVE_CARD_CLASS: Record<DelveVotiveTier, string> = {
  d: 'vt-d',
  c: 'vt-c',
  b: 'vt-b',
  a: 'vt-a',
  s: 'vt-s',
};

/** The Fiesta category colour each Vow borrows. */
export const VOW_CATEGORY: Record<DelveVow, 'offense' | 'defense' | 'sustain' | 'utility'> = {
  ember: 'offense',
  ward: 'defense',
  grace: 'sustain',
  fortune: 'utility',
};

/** "D 40%, C 30%, ..." : the odds of each tier for one card at this Luck and depth. */
export function votiveOddsLine(luck: number, floorsCleared: number): string {
  const weights = votiveTierWeights(luck, floorsCleared);
  return formatList(
    VOTIVE_TIER_ORDER.map((tier, i) =>
      t('delveUi.descent.oddsEntry', {
        tier: votiveTierLabel(tier),
        pct: formatNumber(weights[i], { style: 'percent', maximumFractionDigits: 1 }),
      }),
    ),
  );
}

export function votiveName(id: string): string {
  return tOptional(`delveUi.descent.votive.${id}.name`) ?? id;
}
export function votiveDescription(id: string): string {
  return tOptional(`delveUi.descent.votive.${id}.desc`) ?? '';
}
export function omenName(id: string): string {
  return tOptional(`delveUi.descent.omen.${id}.name`) ?? id;
}
export function omenDescription(id: string): string {
  return tOptional(`delveUi.descent.omen.${id}.desc`) ?? '';
}
export function resonanceName(vow: DelveVow): string {
  return tOptional(`delveUi.descent.resonance.${vow}.name`) ?? vow;
}
export function resonanceDescription(vow: DelveVow): string {
  return tOptional(`delveUi.descent.resonance.${vow}.desc`) ?? '';
}
export function unlockName(id: string): string {
  return tOptional(`delveUi.descent.unlock.${id}.name`) ?? id;
}
export function unlockDescription(id: string): string {
  return tOptional(`delveUi.descent.unlock.${id}.desc`) ?? '';
}
export function vowLabel(vow: DelveVow): string {
  return t(`delveUi.descent.vow.${vow}` as TranslationKey);
}
export function votiveTierLabel(tier: DelveVotiveTier): string {
  return t(`delveUi.descent.tier.${tier}` as TranslationKey);
}
/** A held Votive's tier as a small letter badge in its quality colour (hud.css .vt-badge). */
export function votiveTierBadge(tier: DelveVotiveTier, label: string): string {
  return `<span class="vt-badge vt-badge-${tier}" aria-hidden="true">${esc(label)}</span>`;
}
export function floorKindLabel(kind: DelveFloorKind): string {
  return t(`delveUi.descent.kind.${kind}` as TranslationKey);
}
export function shrineChoiceName(id: string): string {
  return id === DELVE_SHRINE_REST ? t('delveUi.descent.rest.name') : omenName(id);
}
export function shrineChoiceDescription(id: string): string {
  return id === DELVE_SHRINE_REST ? t('delveUi.descent.rest.desc') : omenDescription(id);
}

// ----- the picker ----------------------------------------------------------------

export interface DescentCardView {
  id: string;
  name: string;
  description: string;
  /** The Fiesta card family tier class (silver / gold / prismatic). */
  cardClass: string;
  /** A Votive's tier (its reveal plays by it); null for a shrine choice. */
  tier: DelveVotiveTier | null;
  /** The small caption under the description (the Vow, or "Omen"). */
  chip: string;
  /** The Fiesta category class the chip borrows its colour from. */
  chipClass: string;
  aria: string;
  /** The name the claim banner shows ("3× Wildfire Wax" for a third copy). */
  litName: string;
  /** How this card fits what the player holds: what the next copy adds, or the
   *  Resonance it wakes. Empty when it fits nothing. */
  synergy: string[];
  /** Came up Prismatic: it counts as two copies, and glows once it is face up. */
  prismatic?: boolean;
  /** Double or Nothing on this card; absent when it cannot be bet. */
  bet?: PactBetView | null;
}

export interface DescentPickerView {
  kind: 'votive' | 'shrine';
  title: string;
  subtitle: string;
  cards: DescentCardView[];
  /** "N more offers waiting", or null. */
  pending: string | null;
  /** Rekindle button text and label, or null when none are left. */
  reroll: { label: string; aria: string } | null;
  /** Votive bans left this run (0 for the shrine): each card gets a Ban button. */
  bans: number;
  /** Names this offer for the reveal (a card already shown under it never turns
   *  again); null for the shrine, which shows at once. */
  revealKey: string | null;
  /** A card won on a bet turns by itself. */
  autoReveal?: boolean;
  /** Changes whenever anything visible changes (the painter repaints on it). */
  signature: string;
}

/** A stacked boon's label: the plain name once, "3× Name" from two up. */
function stackedName(name: string, count: number): string {
  return count > 1 ? t('delveUi.descent.stacked', { count: num(count), name }) : name;
}

/** Held ids grouped into stacks, in the order they were first picked. */
function stacks<T extends string>(ids: readonly T[]): { id: T; count: number }[] {
  const out: { id: T; count: number }[] = [];
  for (const id of ids) {
    const at = out.find((s) => s.id === id);
    if (at) at.count += 1;
    else out.push({ id, count: 1 });
  }
  return out;
}

export function votiveCardView(
  id: string,
  held = 0,
  live: VotiveLiveState | null = null,
  prismatic = false,
): DescentCardView {
  const copies = prismatic ? PACT_BET.prismaticCopies : 1;
  const def = DELVE_VOTIVES[id];
  const tier: DelveVotiveTier = def?.tier ?? 'd';
  const vow: DelveVow = def?.vow ?? 'ember';
  // Votives stack: a card the player already holds says how many they have.
  const name =
    held > 0
      ? t('delveUi.descent.cardHeld', { name: votiveName(id), count: num(held) })
      : votiveName(id);
  const description = votiveDescription(id);
  const litName =
    held > 0
      ? t('delveUi.descent.stacked', { count: num(held + copies), name: votiveName(id) })
      : votiveName(id);
  return {
    id,
    name,
    description,
    cardClass: VOTIVE_CARD_CLASS[tier],
    tier,
    chip: t('delveUi.descent.cardChip', { tier: votiveTierLabel(tier), vow: vowLabel(vow) }),
    chipClass: `cat-${VOW_CATEGORY[vow]}`,
    aria: t('delveUi.descent.cardAria', {
      name: prismatic ? prismaticName(name) : name,
      tier: votiveTierLabel(tier),
      vow: vowLabel(vow),
      description,
    }),
    litName: prismatic ? prismaticName(votiveName(id)) : litName,
    synergy: live ? votiveSynergyLines(id, vow, held, live, copies) : [],
    ...(prismatic ? { prismatic } : {}),
  };
}

/** The Pact a delveVotiveChosen event names, with its shine. */
function chosenName(ev: Extract<SimEvent, { type: 'delveVotiveChosen' }>): string {
  const name = votiveName(ev.votiveId);
  return ev.prismatic ? prismaticName(name) : name;
}

/** What taking this card adds to the build: the stats every copy grants once
 *  this one joins the ones held, and the Resonance a Vow wakes or stacks. */
export function votiveSynergyLines(
  id: string,
  vow: DelveVow,
  held: number,
  live: VotiveLiveState,
  /** Copies this card brings (a Prismatic one brings two). */
  copies = 1,
): string[] {
  const out: string[] = [];
  if (copies > 1) out.push(prismaticWorth());
  if (held === 0 && copies > 1) out.push(...votiveIdStatLines(id, copies, live).slice(0, 3));
  if (held > 0) {
    const lines = votiveIdStatLines(id, held + copies, live).slice(0, 3);
    out.push(
      t(lines.length > 0 ? 'delveUi.descent.synergyStack' : 'delveUi.descent.synergyStackPlain', {
        held: num(held),
        count: num(held + copies),
      }),
      ...lines,
    );
  }
  const vowAfter = (live.vowCards[vow] ?? 0) + copies;
  const stacksAfter = Math.floor(vowAfter / DELVE_RESONANCE_THRESHOLD);
  if (stacksAfter > Math.floor((vowAfter - copies) / DELVE_RESONANCE_THRESHOLD)) {
    out.push(
      t(
        stacksAfter === 1
          ? 'delveUi.descent.synergyResonance'
          : 'delveUi.descent.synergyResonanceStack',
        { name: resonanceName(vow) },
      ),
    );
  }
  return out;
}

/** A Cursed Altar's card: walk away, or an S tier Pact with its price in the text. */
function altarCardView(id: string): DescentCardView {
  const bargain = parseBargain(id);
  if (!bargain) {
    const name = t('hudChrome.descentExtras.altarLeave');
    const description = t('hudChrome.descentExtras.altarLeaveDesc');
    return {
      id,
      name,
      description,
      cardClass: 'silver',
      tier: null,
      chip: t('hudChrome.descentExtras.altarName'),
      chipClass: 'cat-sustain',
      aria: t('delveUi.descent.shrineCardAria', { name, description }),
      litName: name,
      synergy: [],
    };
  }
  const pact = votiveCardView(bargain.votiveId);
  const price = t('hudChrome.descentExtras.bargain', {
    curse: curseName(bargain.curseId),
    effect: curseDescription(bargain.curseId),
  });
  const description = `${pact.description} ${price}`;
  return {
    ...pact,
    id,
    cardClass: `${pact.cardClass} dv-cursed`,
    synergy: [price],
    tier: null,
    chip: t('hudChrome.descentExtras.curseChip'),
    chipClass: 'cat-offense',
    aria: t('delveUi.descent.shrineCardAria', { name: pact.name, description }),
  };
}

/** A perilous passage's card: the safe way, or the harder floor and what it pays. */
function pathCardView(id: string): DescentCardView {
  const peril = perilOfChoice(id);
  const name = peril ? perilName(peril.id) : t('hudChrome.descentPeaks.pathSafe');
  const description = peril ? perilDescription(peril.id) : t('hudChrome.descentPeaks.pathSafeDesc');
  const reward = peril ? t('hudChrome.descentPeaks.pathReward') : '';
  return {
    id,
    name,
    description,
    cardClass: peril ? 'prismatic dv-peril' : 'silver',
    tier: null,
    chip: t(peril ? 'hudChrome.descentPeaks.pathChip' : 'hudChrome.descentPeaks.pathSafeChip'),
    chipClass: peril ? 'cat-offense' : 'cat-sustain',
    aria: t('delveUi.descent.shrineCardAria', {
      name,
      description: reward ? `${description} ${reward}` : description,
    }),
    litName: name,
    synergy: reward ? [reward] : [],
  };
}

function shrineCardView(id: string): DescentCardView {
  const rest = id === DELVE_SHRINE_REST;
  const name = shrineChoiceName(id);
  const description = shrineChoiceDescription(id);
  return {
    id,
    name,
    description,
    cardClass: rest ? 'silver' : 'prismatic',
    tier: null,
    chip: rest ? floorKindLabel('shrine') : t('delveUi.descent.omenLabel'),
    chipClass: rest ? 'cat-sustain' : 'cat-offense',
    aria: t('delveUi.descent.shrineCardAria', { name, description }),
    litName: name,
    synergy: [],
  };
}

/** What the picker should show, or null when nothing is on offer. A pending
 * shrine choice wins over a queued Votive (the shrine is the floor's moment). */
/** What the picker reads: a delve descent's run. */
export type DescentPickerSource = Pick<
  DelveRunInfo,
  | 'shrine'
  | 'shrineUsed'
  | 'floorIndex'
  | 'offer'
  | 'offersPending'
  | 'rerolls'
  | 'bans'
  | 'votives'
  | 'luck'
  | 'luckFloors'
> &
  Partial<
    Pick<
      DelveRunInfo,
      'resonance' | 'candles' | 'candlesSpent' | 'eliteKills' | 'stride' | 'pressure'
    >
  >;

export function descentPickerView(
  run: DescentPickerSource | null | undefined,
  /** Combos in the viewer's Codex: a card completing one of these names it. */
  foundCombos: readonly string[] = [],
): DescentPickerView | null {
  if (!run) return null;
  if (run.shrine && run.shrine.length > 0 && !run.shrineUsed) {
    const altar = isAltarOffer(run.shrine);
    if (isPathOffer(run.shrine)) {
      return {
        kind: 'shrine',
        title: t('hudChrome.descentPeaks.pathTitle'),
        subtitle: t('hudChrome.descentPeaks.pathSub'),
        cards: run.shrine.map(pathCardView),
        pending: null,
        reroll: null,
        bans: 0,
        revealKey: null,
        signature: `path:${run.floorIndex}:${run.shrine.join(',')}`,
      };
    }
    return {
      kind: 'shrine',
      title: altar ? t('hudChrome.descentExtras.altarName') : t('delveUi.descent.shrineTitle'),
      subtitle: altar ? t('hudChrome.descentExtras.altarSub') : t('delveUi.descent.shrineSub'),
      cards: run.shrine.map(altar ? altarCardView : shrineCardView),
      pending: null,
      reroll: null,
      bans: 0,
      revealKey: null,
      signature: `shrine:${run.floorIndex}:${run.shrine.join(',')}`,
    };
  }
  const offer = run.offer;
  if (!offer || offer.choices.length === 0) return null;
  const held = run.votives ?? [];
  const live = descentLiveState({
    ...run,
    votives: held,
    resonance: run.resonance ?? [],
    candles: run.candles ?? 0,
  });
  return {
    kind: 'votive',
    title: offer.gift
      ? votiveName('vot_votive_hoard')
      : t(offer.bet ? 'hudChrome.descentPeaks.bet' : 'delveUi.descent.pickTitle'),
    // Luck only: naming the offer's best tier here would spoil the face-down reveal.
    subtitle: offer.gift
      ? t('hudChrome.descentPeaks.giftSub')
      : offer.bet
        ? betStreakLine(offer.bet)
        : descentLuckLine(run.luck ?? 1),
    cards: offer.choices.map((id) => {
      const prismatic = !!offer.prismatic?.includes(id);
      const copies = prismatic ? PACT_BET.prismaticCopies : 1;
      const card = {
        ...votiveCardView(id, held.filter((h) => h === id).length, live, prismatic),
        bet: pactBetView(offer, id, votiveName(id)),
      };
      const combo = comboSynergyLine(id, held, foundCombos);
      const evolve = evolveSynergyLine(id, held, copies);
      const first = [evolve, combo].filter((line): line is string => !!line);
      if (first.length === 0) return card;
      const left = copiesToEvolve(id, held);
      const evolves = left > 0 && left <= copies;
      return {
        ...card,
        cardClass: evolves ? `${card.cardClass} dv-evolves` : card.cardClass,
        synergy: [...first, ...card.synergy],
      };
    }),
    pending:
      run.offersPending > 0
        ? t('delveUi.descent.pickPending', { count: num(run.offersPending) })
        : null,
    reroll:
      run.rerolls > 0 && !offer.gift && !offer.bet
        ? {
            label: t('delveUi.descent.rekindle'),
            aria: t('delveUi.descent.rekindleAria', { count: num(run.rerolls) }),
          }
        : null,
    bans: offer.gift || offer.bet ? 0 : (run.bans ?? 0),
    revealKey: `votive:${offer.serial ?? offer.floorIndex}`,
    ...(offer.bet ? { autoReveal: true } : {}),
    signature: `votive:${offer.serial ?? ''}:${offer.floorIndex}:${offer.choices.join(',')}:${offer.prismatic?.join(',') ?? ''}:${run.offersPending}:${run.rerolls}:${run.bans ?? 0}:${run.luck ?? 1}`,
  };
}

// ----- the tracker -----------------------------------------------------------------

export interface DescentPathStep {
  kind: DelveFloorKind;
  state: 'done' | 'here' | 'ahead';
  label: string;
}

export interface DescentTrackerView {
  floorLine: string;
  /** "Abyssal Pressure: N" on an Endless floor that has any, else null. */
  pressureLine: string | null;
  /** The floor's perilous rule, or the passage waiting on it, else null. */
  peril: { line: string; name: string; desc: string } | null;
  /** The Nemesis in the room, and the forge while it can still be used. */
  nemesis: { line: string; name: string; desc: string } | null;
  forgeLine: string | null;
  /** Abyssal Pressure stacks behind pressureLine (0 outside Endless). */
  pressureStacks: number;
  path: DescentPathStep[];
  pathAria: string;
  nextLine: string | null;
  depthLine: string | null;
  candlesLine: string;
  /** "Luck N", and the card odds it gives (the line's tooltip). */
  luckLine: string;
  luckOdds: string;
  allyCandles: string[];
  eliteMarksLine: string | null;
  affixesPendingLine: string | null;
  votives: {
    id: string;
    name: string;
    description: string;
    vow: DelveVow;
    /** The card's tier, drawn as a letter badge in its quality colour. */
    tier: DelveVotiveTier;
    /** That letter as shown ("S"), from votiveTierLabel. */
    tierLabel: string;
    /** "Right now" header and the stats every held copy grants at this moment. */
    liveHeader: string;
    live: string[];
    /** Held often enough to have evolved: the chip carries the evolved name. */
    evolved: boolean;
    /** Taken Prismatic at least once: the chip shines. */
    prismatic: boolean;
    /** What its evolution does, reached or not; null for a Pact without one. */
    evolution: string | null;
  }[];
  omen: { name: string; description: string } | null;
  /** Curses carried and combos woken, each a chip. */
  curses: { name: string; description: string }[];
  combos: { name: string; description: string }[];
  /** The Weekly's twist, or null. */
  twist: { line: string; name: string; desc: string } | null;
  resonance: { name: string; description: string; liveHeader: string; live: string[] }[];
}

export function descentTrackerView(
  run: DelveRunInfo,
  allyName: (playerId: number) => string,
): DescentTrackerView {
  const total = Math.max(1, run.floorCount);
  const current = Math.min(total, run.floorIndex + 1);
  const kind = run.floorKinds[run.floorIndex] ?? 'combat';
  const nextKind = run.floorKinds[run.floorIndex + 1];
  const pct = formatNumber(run.scalePct, { style: 'percent', maximumFractionDigits: 0 });
  // Endless runs past the descent's own floors: no fixed map to draw, so the
  // tracker names the endless floor and the Abyssal Pressure instead.
  const endless = run.endlessFloor ?? null;
  const live = descentLiveState(run);
  const twist = twistView(run.twist);
  return {
    floorLine:
      endless !== null
        ? t('delveUi.descent.endlessFloorLine', {
            floor: num(
              run.floorKinds.slice(0, run.floorIndex + 1).filter((k) => k !== 'rest').length,
            ),
            kind: floorKindLabel(kind),
          })
        : t('delveUi.descent.floorLine', {
            current: num(current),
            total: num(total),
            kind: floorKindLabel(kind),
          }),
    pressureStacks: endless !== null ? (run.pressure ?? 0) : 0,
    pressureLine:
      endless !== null && (run.pressure ?? 0) > 0
        ? t('hudChrome.endless.trackerPressure', { stacks: num(run.pressure ?? 0) })
        : null,
    peril: perilTrackerLine(run.peril, run.perilAhead),
    nemesis: nemesisTrackerLine(run.nemesis),
    forgeLine: run.forge ? t('hudChrome.descentPeaks.forgeLine') : null,
    path: (endless !== null ? [] : run.floorKinds).map((k, i) => ({
      kind: k,
      state: i < run.floorIndex ? 'done' : i === run.floorIndex ? 'here' : 'ahead',
      label: floorKindLabel(k),
    })),
    pathAria: t('delveUi.descent.pathAria', { current: num(current), total: num(total) }),
    nextLine: nextKind ? t('delveUi.descent.next', { kind: floorKindLabel(nextKind) }) : null,
    depthLine:
      run.enemyLevel != null
        ? t('delveUi.descent.depthStats', { level: num(run.enemyLevel), pct })
        : run.levelBonus > 0 || run.scalePct > 0
          ? t('delveUi.descent.depth', { levels: num(run.levelBonus), pct })
          : null,
    candlesLine: t('delveUi.descent.candles', { count: num(run.candles) }),
    luckLine: t(
      (run.luck ?? 1) >= VOTIVE_RARITY.luckCap
        ? 'delveUi.descent.luckLineMax'
        : 'delveUi.descent.luckLine',
      { luck: num(run.luck ?? 1) },
    ),
    luckOdds: votiveOddsLine(run.luck ?? 1, run.luckFloors ?? 0),
    allyCandles: run.party.map((ally) =>
      t('delveUi.descent.candlesAlly', { name: allyName(ally.playerId), count: num(ally.candles) }),
    ),
    // In Endless the finish has already paid them.
    eliteMarksLine:
      run.eliteMarks > 0 && endless === null
        ? t('delveUi.descent.eliteMarks', { count: num(run.eliteMarks) })
        : null,
    affixesPendingLine:
      run.affixesPending > 0
        ? t('delveUi.descent.affixesPending', { count: num(run.affixesPending) })
        : null,
    ...heldVotivesView(run.votives, run.resonance, live, run.prismatic),
    curses: (run.curses ?? []).map((id) => ({
      name: curseName(id),
      description: curseDescription(id),
    })),
    combos: activeCombos(run.votives).map((c) => ({
      name: comboName(c.id),
      description: comboDescription(c.id),
    })),
    twist: twist && {
      ...twist,
      line: t('hudChrome.descentExtras.twistLine', { name: twist.name }),
    },
    omen: run.omen ? { name: omenName(run.omen), description: omenDescription(run.omen) } : null,
  };
}

/** The held Votive and Resonance chips (name, text, live "right now" lines) the
 *  delve tracker lists. Votives run best
 *  tier first (S to D), most copies first within a tier, then pick order. */
export function heldVotivesView(
  votives: readonly string[],
  resonance: readonly DelveVow[],
  live: VotiveLiveState,
  prismatic: readonly string[] = [],
): Pick<DescentTrackerView, 'votives' | 'resonance'> {
  return {
    votives: stacks(votives)
      .map(({ id, count }) => {
        const tier = DELVE_VOTIVES[id]?.tier ?? 'd';
        return {
          id,
          count,
          name: stackedName(evolvedName(id, votives) ?? votiveName(id), count),
          evolved: evolvedName(id, votives) !== null,
          prismatic: prismatic.includes(id),
          evolution: evolutionTipLine(id, votiveName(id), votives),
          description: votiveDescription(id),
          vow: DELVE_VOTIVES[id]?.vow ?? 'ember',
          tier,
          tierLabel: votiveTierLabel(tier),
          liveHeader: votiveLiveHeader(count),
          live: votiveIdStatLines(id, count, live),
        };
      })
      .sort(
        (a, b) =>
          VOTIVE_TIER_ORDER.indexOf(b.tier) - VOTIVE_TIER_ORDER.indexOf(a.tier) ||
          b.count - a.count,
      )
      .map(({ count: _count, ...chip }) => chip),
    resonance: stacks(resonance).map(({ id, count }) => ({
      name: stackedName(resonanceName(id), count),
      description: resonanceDescription(id),
      liveHeader: votiveLiveHeader(count),
      live: DELVE_RESONANCES[id] ? votiveStatLines(DELVE_RESONANCES[id], count, live) : [],
    })),
  };
}

/** The run state the Votive "right now" lines read, from the descent wire. */
export function descentLiveState(
  run: Pick<
    DelveRunInfo,
    | 'luck'
    | 'luckFloors'
    | 'eliteKills'
    | 'candles'
    | 'candlesSpent'
    | 'stride'
    | 'pressure'
    | 'votives'
    | 'resonance'
  >,
): VotiveLiveState {
  const vowCards: Partial<Record<DelveVow, number>> = {};
  for (const id of run.votives) {
    const vow = DELVE_VOTIVES[id]?.vow;
    if (vow) vowCards[vow] = (vowCards[vow] ?? 0) + 1;
  }
  const resonance: Partial<Record<DelveVow, number>> = {};
  for (const vow of run.resonance) resonance[vow] = (resonance[vow] ?? 0) + 1;
  return {
    luck: run.luck ?? 1,
    floors: run.luckFloors ?? 0,
    eliteKills: run.eliteKills ?? 0,
    candles: run.candles,
    candlesSpent: run.candlesSpent ?? 0,
    stride: run.stride ?? 0,
    pressure: run.pressure ?? 0,
    vowCards,
    resonance,
  };
}

// ----- the board -----------------------------------------------------------------

export interface DescentUnlockView {
  id: DescentUnlockId;
  name: string;
  description: string;
  earned: boolean;
}

export function descentScheduleLine(delve: DelveDef, tierId: string): string {
  const kinds = delve.floorSchedule[tierId] ?? delve.floorSchedule.normal ?? [];
  return t('delveUi.descent.board.schedule', {
    count: num(kinds.length),
    kinds: formatList(kinds.map(floorKindLabel)),
  });
}

/** The board's line for a Standard delve: how many rooms before the finale, and
 * what the classic run leaves out (the tier's own room count, delve.moduleCount). */
export function standardDelveSummaryLine(delve: DelveDef, tierId: string): string {
  const tierIdx = delve.tiers.findIndex((tier) => tier.id === tierId);
  const rooms = delve.moduleCount[tierIdx >= 0 ? tierIdx : 0] ?? delve.moduleCount[0];
  return t('delveUi.board.mode.standardSummary', { count: num(rooms) });
}

export function descentDeepestLine(deepest: number): string {
  return deepest > 0
    ? t('delveUi.descent.board.deepest', { count: num(deepest) })
    : t('delveUi.descent.board.deepestNone');
}

export function descentUnlockViews(earned: readonly DescentUnlockId[]): DescentUnlockView[] {
  return DESCENT_UNLOCKS.map((rung) => ({
    id: rung.id,
    name: unlockName(rung.id),
    description: unlockDescription(rung.id),
    earned: earned.includes(rung.id),
  }));
}

// ----- event lines ---------------------------------------------------------------

export interface DescentEventLine {
  text: string;
  tone: 'gain' | 'info' | 'warn' | 'loss';
  /** A centre-screen banner to show alongside, when the moment deserves one. */
  banner?: string;
}

export interface DescentEventNames {
  /** The local player's entity id (self vs ally wording). */
  me: number;
  playerName(playerId: number): string;
  affixName(affixId: string): string;
}

/** The Runaway's name (sim/delves/runaway.ts): the Buried Hoards' goblin. */
function runawayName(): string {
  return tEntity({ kind: 'mob', id: HOARD_GOBLIN_TEMPLATE_ID, field: 'name' });
}

/** The chat line (and optional banner) for one descent event, or null. */
export function descentEventLine(ev: SimEvent, names: DescentEventNames): DescentEventLine | null {
  const peak = descentPeakEventLine(ev, names, votiveName, runawayName());
  if (peak) return peak;
  switch (ev.type) {
    case 'delveFloorCleared': {
      if (ev.floorKind === 'shrine' || ev.floorKind === 'rest') return null;
      const vars = {
        current: num(ev.floorIndex + 1),
        xp: num(ev.xp),
        money: formatMoney(ev.copper),
      };
      // One sentence per case (never two localized fragments glued together).
      const text =
        ev.eliteMarks > 0
          ? t('delveUi.descent.log.floorClearedElite', { ...vars, count: num(ev.eliteMarks) })
          : t('delveUi.descent.log.floorCleared', vars);
      return { text, tone: 'gain' };
    }
    case 'delveFloorEntered':
      return {
        text: '',
        tone: 'info',
        banner: t('delveUi.descent.banner.floor', {
          current: num(ev.floorIndex + 1),
          // An altar is worth walking over to: the banner names it.
          kind: ev.cursed
            ? t('hudChrome.descentExtras.altarName')
            : ev.peril
              ? perilName(ev.peril)
              : floorKindLabel(ev.floorKind),
        }),
      };
    case 'delveVotiveOffer':
      return { text: '', tone: 'info', banner: t('delveUi.descent.banner.offer') };
    case 'delveVotiveChosen':
      return ev.playerId === names.me
        ? {
            text: t('delveUi.descent.log.votiveSelf', { name: chosenName(ev) }),
            tone: 'gain',
          }
        : {
            text: t('delveUi.descent.log.votiveAlly', {
              player: names.playerName(ev.playerId),
              name: chosenName(ev),
            }),
            tone: 'info',
          };
    case 'delveResonance':
      return ev.playerId === names.me
        ? {
            text: t('delveUi.descent.log.resonanceSelf', {
              vow: vowLabel(ev.vow),
              description: resonanceDescription(ev.vow),
            }),
            tone: 'gain',
            banner: t('delveUi.descent.banner.resonance', { vow: vowLabel(ev.vow) }),
          }
        : {
            text: t('delveUi.descent.log.resonanceAlly', {
              player: names.playerName(ev.playerId),
              vow: vowLabel(ev.vow),
            }),
            tone: 'info',
          };
    case 'delveAffixAdded':
      return {
        text: t('delveUi.descent.log.affixAdded', { affix: names.affixName(ev.affixId) }),
        tone: 'warn',
      };
    case 'delveCandleSpent':
      return ev.playerId === names.me
        ? {
            text: t('delveUi.descent.log.candleSelf', { count: num(ev.candlesLeft) }),
            tone: 'loss',
          }
        : {
            text: t('delveUi.descent.log.candleAlly', {
              name: names.playerName(ev.playerId),
              count: num(ev.candlesLeft),
            }),
            tone: 'warn',
          };
    case 'descentCombo':
      return descentExtraEventLine(ev, names);
    case 'delveShrineChosen': {
      const extra = descentExtraEventLine(ev, names);
      if (extra) return extra;
      const self = ev.playerId === names.me;
      if (ev.choiceId === DELVE_SHRINE_REST) {
        return self
          ? { text: t('delveUi.descent.log.restSelf'), tone: 'gain' }
          : {
              text: t('delveUi.descent.log.restAlly', { player: names.playerName(ev.playerId) }),
              tone: 'info',
            };
      }
      return self
        ? { text: t('delveUi.descent.log.omenSelf', { name: omenName(ev.choiceId) }), tone: 'warn' }
        : {
            text: t('delveUi.descent.log.omenAlly', {
              player: names.playerName(ev.playerId),
              name: omenName(ev.choiceId),
            }),
            tone: 'info',
          };
    }
    case 'delveUnlock':
      return {
        text: t('delveUi.descent.log.unlock', {
          name: unlockName(ev.unlockId),
          description: unlockDescription(ev.unlockId),
        }),
        tone: 'gain',
        banner: t('delveUi.descent.banner.unlock', { name: unlockName(ev.unlockId) }),
      };
    case 'delveSettled':
      return { text: t('delveUi.descent.log.settled', { count: num(ev.marks) }), tone: 'gain' };
    case 'delveFailed':
      if (ev.floorIndex === undefined || !ev.floorCount) return null;
      return {
        text: t('delveUi.descent.log.failedOn', {
          current: num(ev.floorIndex + 1),
          total: num(ev.floorCount),
        }),
        tone: 'loss',
      };
    default:
      return null;
  }
}

/** The Abyssal Pressure tooltip body for this many stacks (numbers from
 *  sim/endless_descent.ts ENDLESS_TUNING). Shared by the delve and rift trackers. */
export function abyssalPressureTip(stacks: number): string {
  const pct = (v: number): string =>
    formatNumber(Math.round(v * 100), { maximumFractionDigits: 0 });
  const T = ENDLESS_TUNING;
  return t('hudChrome.endless.pressureTip', {
    every: formatNumber(T.pressureEvery, { maximumFractionDigits: 0 }),
    dmg: pct(T.pressureDamagePerStack),
    cut: pct(T.pressureHealCutPerStack),
    max: pct(T.pressureHealCutMax),
    nowDmg: pct(stacks * T.pressureDamagePerStack),
    nowCut: pct(Math.min(T.pressureHealCutMax, stacks * T.pressureHealCutPerStack)),
  });
}

/** The Luck line ("Luck 3", or "(max)" at the cap) for the trackers. */
export function descentLuckLine(luck: number): string {
  return t(
    luck >= VOTIVE_RARITY.luckCap ? 'delveUi.descent.luckLineMax' : 'delveUi.descent.luckLine',
    {
      luck: formatNumber(luck, { maximumFractionDigits: 0 }),
    },
  );
}
