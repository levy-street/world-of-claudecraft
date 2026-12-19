// Thin, cold consumer of rift_floor_tracker_view.ts (issue #2655): paints the
// #rift-tracker strip only when its signature changes, mirroring the sibling
// DelveTrackerController recipe (src/ui/hud/delve/delve_tracker_controller.ts).
// No forced-reflow layout read, no repeating driver of its own: Hud.update()
// polls it on the mediumHud (~4Hz) band, plenty to catch every whole-second
// countdown tick without missing one.

import type { IWorld } from '../../../world_api';
import { esc } from '../../esc';
import { formatNumber, type TranslationKey, t } from '../../i18n';
import {
  abyssalPressureTip,
  type DescentTrackerView,
  descentLiveState,
  descentLuckLine,
  heldVotivesView,
  VOW_CATEGORY,
  votiveOddsLine,
} from '../delve/descent_view';
import { paintVotiveTally, votiveDamageTipLine, votiveTally } from '../delve/votive_tally';
import {
  type RiftFloorTrackerModel,
  riftFloorTrackerModel,
  riftTimerParts,
} from './rift_floor_tracker_view';

export interface RiftFloorTrackerControllerDeps {
  element: HTMLElement;
  world(): Pick<IWorld, 'riftFloor' | 'riftEventMsRemaining'> &
    Partial<Pick<IWorld, 'entities' | 'entityRosterVersion'>>;
  /** Hover text for a Rift Descent's Votive and Resonance chips (absent: none). */
  attachTooltip?(element: HTMLElement, html: () => string): void;
}

type HeldVotives = Pick<DescentTrackerView, 'votives' | 'resonance'>;

const HOARD_GOAL_KEYS = {
  keeper: 'hudChrome.riftTracker.hoardGoal',
  chest: 'hudChrome.riftTracker.hoardChestGoal',
  claimed: 'hudChrome.riftTracker.hoardClaimedGoal',
} as const;

const num = (n: number): string =>
  formatNumber(n, { maximumFractionDigits: 0, useGrouping: false });
const pad2 = (n: number): string => String(n).padStart(2, '0');

/** Paints the rift floor + closing-timer tracker only when its visible state changes. */
export class RiftFloorTrackerController {
  private lastSignature = '';
  private chestRoster = -1;
  private chestId: number | null = null;

  constructor(private readonly deps: RiftFloorTrackerControllerDeps) {}

  /**
   * Re-localize after an in-game language switch (the Hud's woc:languagechange
   * fan-out). Every member of the signature below is a number, so setLanguage
   * alone never moves it and a plain update() from the fan-out early-returns
   * with the old locale still on screen. Clearing forces exactly one rebuild.
   *
   * Needs no open check: update() paints only while a rift floor exists and
   * clears the strip when it does not.
   */
  relocalize(): void {
    this.lastSignature = '';
    this.update();
  }

  update(): void {
    const { element } = this.deps;
    const model = riftFloorTrackerModel(this.deps.world(), this.hoardChest());
    if (!model) {
      this.lastSignature = '';
      if (element.innerHTML !== '') element.innerHTML = '';
      element.style.display = 'none';
      return;
    }
    // A Rift Descent lists its Votives as the delve tracker does (descent_view.ts).
    const d = this.deps.world().riftFloor?.descent;
    const held: HeldVotives | null =
      model.descent && d
        ? heldVotivesView(
            d.votives,
            d.resonance,
            descentLiveState({
              votives: d.votives,
              resonance: d.resonance,
              candles: d.candles,
              luck: d.luck,
              luckFloors: d.luckFloors,
              pressure: d.pressure,
            }),
          )
        : null;
    const signature = JSON.stringify([
      model.floor,
      model.floorCount,
      model.timerSeconds,
      model.hoard,
      model.hoardStage,
      model.descent,
      held,
    ]);
    if (d) votiveTally.sync(d.votives.length);
    if (signature === this.lastSignature) {
      paintVotiveTally(element);
      return;
    }
    this.lastSignature = signature;
    element.style.display = 'block';

    // Endless replays the rift's floors in laps, so "Floor 1 of 3" would restart
    // every lap: an Endless run shows its true depth ("Floor 7") instead.
    const floorLine = model.descent?.resting
      ? t('hudChrome.endless.trackerRest', { floor: num(model.descent.depth) })
      : model.descent?.endless
        ? t('hudChrome.endless.trackerFloor', { floor: num(model.descent.depth) })
        : t('hudChrome.riftTracker.floor', {
            current: num(model.floor),
            total: num(model.floorCount),
          });
    // A dev-spawned rift has no backing event (see rift_floor_tracker_view.ts):
    // degrade to floor progress only, never show a zero/bogus countdown.
    const timerLine =
      model.timerSeconds === null
        ? ''
        : `<div class="rt-obj ui-meta ui-num">${esc(
            t('hudChrome.riftTracker.closesIn', { time: this.clockText(model.timerSeconds) }),
          )}</div>`;
    element.innerHTML = model.hoard
      ? `<div class="rt-header ui-cin">${esc(t('hudChrome.riftTracker.hoardTitle'))}</div>` +
        `<div class="rt-obj ui-meta">${esc(t(HOARD_GOAL_KEYS[model.hoardStage]))}</div>`
      : `<div class="rt-header ui-cin">${esc(t(model.descent ? 'hudChrome.riftTracker.descentTitle' : 'hudChrome.riftTracker.title'))}</div>` +
        `<div class="rt-obj ui-meta ui-num">${esc(floorLine)}</div>` +
        timerLine +
        this.descentLines(model.descent) +
        (held ? this.heldHtml(held) : '');
    if (held) this.bindHeld(element, held);
    if (model.descent) this.bindTips(element, model.descent);
    paintVotiveTally(element);
  }

  /** Hover tips on the Candles, Votives lit and Awake lines (descentLines). */
  private bindTips(
    element: HTMLElement,
    descent: NonNullable<RiftFloorTrackerModel['descent']>,
  ): void {
    const attach = this.deps.attachTooltip;
    if (!attach) return;
    const tip = (title: string, body: string): string =>
      `<div class="tt-title">${esc(title)}</div><div>${esc(body)}</div>`;
    element.querySelectorAll<HTMLElement>('[data-tip]').forEach((el) => {
      const [kind, id] = (el.dataset.tip ?? '').split(':');
      const html =
        kind === 'pressure'
          ? tip(t('hudChrome.endless.pressureTipTitle'), abyssalPressureTip(descent.pressure))
          : kind === 'luck'
            ? tip(
                descentLuckLine(descent.luck),
                t('delveUi.descent.luckTip', {
                  odds: votiveOddsLine(descent.luck, descent.luckFloors),
                }),
              )
            : kind === 'candles'
              ? tip(
                  t('hudChrome.riftTracker.candlesTipTitle'),
                  t('hudChrome.riftTracker.candlesTip'),
                )
              : kind === 'votives'
                ? tip(
                    t('hudChrome.riftTracker.votivesTipTitle'),
                    t('hudChrome.riftTracker.votivesTip'),
                  )
                : kind === 'awake'
                  ? tip(
                      t('hudChrome.riftTracker.awakeTipTitle'),
                      t('hudChrome.riftTracker.awakeTip'),
                    )
                  : kind === 'affix' && id
                    ? tip(
                        t(`hudChrome.riftTracker.affix.${id}` as TranslationKey),
                        t(`hudChrome.riftTracker.affixTip.${id}` as TranslationKey),
                      )
                    : '';
      if (html) attach(el, () => html);
    });
  }

  /** The held Votive and Resonance chips, styled as the delve tracker's. */
  private heldHtml(held: HeldVotives): string {
    const chip = (
      cls: string,
      label: string,
      desc: string,
      index: number,
      kind: string,
      votiveId = '',
    ): string =>
      `<span class="dt-boon ${cls}" data-boon="${kind}:${index}"${votiveId ? ` data-votive-id="${esc(votiveId)}"` : ''} role="img" tabindex="0" aria-label="${esc(`${label}: ${desc}`)}">${esc(label)}</span>`;
    const chips =
      held.votives
        .map((v, i) => chip(`cat-${VOW_CATEGORY[v.vow]}`, v.name, v.description, i, 'votive', v.id))
        .join('') +
      held.resonance
        .map((r, i) => chip('dt-resonance', r.name, r.description, i, 'resonance'))
        .join('');
    return chips
      ? `<div class="dt-boons"><span class="dt-affix-label ui-meta">${esc(t('delveUi.descent.votivesLabel'))}</span>${chips}</div>` +
          // Patched in place by paintVotiveTally (votive_tally.ts), never rebuilt per hit.
          '<div class="rt-obj ui-meta dt-votive-dmg" tabindex="0" hidden></div>'
      : '';
  }

  private bindHeld(element: HTMLElement, held: HeldVotives): void {
    const attach = this.deps.attachTooltip;
    if (!attach) return;
    element.querySelectorAll<HTMLElement>('[data-boon]').forEach((boon) => {
      const [kind, index] = (boon.dataset.boon ?? '').split(':');
      const entry = kind === 'votive' ? held.votives[Number(index)] : held.resonance[Number(index)];
      if (!entry) return;
      attach(
        boon,
        () =>
          `<div class="tt-title">${esc(entry.name)}</div><div>${esc(entry.description)}</div>` +
          (entry.live.length > 0
            ? `<div class="tt-green">${esc(entry.liveHeader)}</div>` +
              entry.live.map((text) => `<div class="tt-green">- ${esc(text)}</div>`).join('')
            : '') +
          votiveDamageTipLine(kind === 'votive' ? held.votives[Number(index)]?.id : undefined),
      );
    });
    element.querySelectorAll<HTMLElement>('.dt-votive-dmg').forEach((line) => {
      attach(
        line,
        () =>
          `<div class="tt-title">${esc(votiveTally.line() ?? '')}</div><div>${esc(t('delveUi.descent.votiveDamageTip'))}</div>`,
      );
    });
  }

  /** A Rift Descent's Candles, Votives and awake affixes (empty on a race run).
   *  Each carries a hover tip (bindTips): the affixes one per name. */
  private descentLines(descent: RiftFloorTrackerModel['descent']): string {
    if (!descent) return '';
    const names = descent.affixes
      .map(
        (id) =>
          `<span class="rt-tip" data-tip="affix:${esc(id)}" tabindex="0">${esc(t(`hudChrome.riftTracker.affix.${id}` as TranslationKey))}</span>`,
      )
      .join(', ');
    // "Awake: {list}" in any language: split the template around the list so the
    // label and each name can carry their own tip.
    const [before = '', after = ''] = t('hudChrome.riftTracker.affixes', { list: '\u0001' }).split(
      '\u0001',
    );
    return (
      // Candles only burn in Endless; before it the run is a normal rift.
      (descent.candlesLit
        ? `<div class="rt-obj ui-meta ui-num"><span class="rt-tip" data-tip="candles" tabindex="0">${esc(t('delveUi.descent.candles', { count: num(descent.candles) }))}</span></div>`
        : '') +
      `<div class="rt-obj ui-meta ui-num"><span class="rt-tip" data-tip="votives" tabindex="0">${esc(t('hudChrome.riftTracker.votives', { count: num(descent.votives) }))}</span></div>` +
      (names
        ? `<div class="rt-obj ui-meta"><span class="rt-tip" data-tip="awake" tabindex="0">${esc(before.trimEnd())}</span> ${names}${esc(after)}</div>`
        : '') +
      (descent.endless && descent.pressure > 0
        ? `<div class="rt-obj ui-meta ui-num"><span class="rt-tip" data-tip="pressure" tabindex="0">${esc(t('hudChrome.endless.trackerPressure', { stacks: num(descent.pressure) }))}</span></div>`
        : '') +
      `<div class="rt-obj ui-meta ui-num"><span class="rt-tip" data-tip="luck" tabindex="0">${esc(descentLuckLine(descent.luck))}</span></div>`
    );
  }

  /** The run's reward chest as this client sees it. The roster is walked only
   *  when it CHANGES (the chest arriving is a roster change); between changes
   *  it is one map lookup, and its open state is read off the entity itself. */
  private hoardChest(): { templateId: string } | null {
    const world = this.deps.world();
    if (!world.riftFloor || !world.entities) return null;
    const version = world.entityRosterVersion ?? 0;
    if (version !== this.chestRoster) {
      this.chestRoster = version;
      this.chestId = null;
      for (const entity of world.entities.values()) {
        if (entity.kind !== 'object' || !entity.templateId.startsWith('hoard_reward_chest'))
          continue;
        this.chestId = entity.id;
        break;
      }
    }
    return this.chestId === null ? null : (world.entities.get(this.chestId) ?? null);
  }

  /** "H:MM:SS" past an hour (community rifts run up to six), else "M:SS". */
  private clockText(totalSeconds: number): string {
    const { hours, minutes, seconds } = riftTimerParts(totalSeconds);
    return hours > 0
      ? t('hudChrome.riftTracker.clockHms', {
          hours: num(hours),
          minutes: pad2(minutes),
          seconds: pad2(seconds),
        })
      : t('hudChrome.riftTracker.clockMs', { minutes: num(minutes), seconds: pad2(seconds) });
  }
}
