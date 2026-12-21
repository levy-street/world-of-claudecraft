// Thin, cold consumer of rift_floor_tracker_view.ts (issue #2655): paints the
// #rift-tracker strip only when its signature changes, mirroring the sibling
// DelveTrackerController recipe (src/ui/hud/delve/delve_tracker_controller.ts).
// No forced-reflow layout read, no repeating driver of its own: Hud.update()
// polls it on the mediumHud (~4Hz) band, plenty to catch every whole-second
// countdown tick without missing one.

import type { IWorld } from '../../../world_api';
import { esc } from '../../esc';
import { formatNumber, t } from '../../i18n';
import { descentLiveState, descentLuckLine, heldVotivesView } from '../delve/descent_view';
import { votiveTally } from '../delve/votive_tally';
import {
  RiftDescentDetail,
  type RiftDescentDetailState,
  type RiftDescentHeld,
  type RiftDescentModel,
} from './rift_descent_detail';
import { riftFloorTrackerModel, riftTimerParts } from './rift_floor_tracker_view';

export interface RiftFloorTrackerControllerDeps {
  element: HTMLElement;
  world(): Pick<IWorld, 'riftFloor' | 'riftEventMsRemaining'> &
    Partial<Pick<IWorld, 'entities' | 'entityRosterVersion'>>;
  /** The Rift Descent detail window; looked up by id beside the tracker when absent. */
  detailElement?: HTMLElement | null;
  /** Exit Descent: asks to leave the rift, as its exit portal does (hud.ts). */
  exitDescent?(): void;
}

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
  private detail: RiftDescentDetail | null = null;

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
      this.detail?.close();
      this.lastSignature = '';
      if (element.innerHTML !== '') element.innerHTML = '';
      element.style.display = 'none';
      return;
    }
    // A Rift Descent lists its Votives as the delve tracker does (descent_view.ts).
    const d = this.deps.world().riftFloor?.descent;
    const held: RiftDescentHeld | null =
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
              eliteKills: d.eliteKills,
              candlesSpent: d.candlesSpent,
              stride: d.stride,
            }),
          )
        : null;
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
    const detailState: RiftDescentDetailState | null =
      model.descent && !model.hoard ? { descent: model.descent, held, floorLine } : null;
    if (!detailState) this.detail?.close();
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
      if (this.detail?.isOpen) this.detail.tally();
      return;
    }
    this.lastSignature = signature;
    element.style.display = 'block';

    // A dev-spawned rift has no backing event (see rift_floor_tracker_view.ts):
    // degrade to floor progress only, never show a zero/bogus countdown.
    const timerLine =
      model.timerSeconds === null
        ? ''
        : `<div class="rt-obj ui-meta ui-num">${esc(
            t('hudChrome.riftTracker.closesIn', { time: this.clockText(model.timerSeconds) }),
          )}</div>`;
    if (detailState) {
      // A Rift Descent is one compact button; everything else lives in its window.
      element.innerHTML = this.descentButtonHtml(detailState.descent, floorLine, timerLine);
      element
        .querySelector('[data-rdd-open]')
        ?.addEventListener('click', () => this.detailWindow()?.show(detailState));
      element
        .querySelector('[data-rift-exit]')
        ?.addEventListener('click', () => this.deps.exitDescent?.());
      this.detail?.paint(detailState);
      return;
    }
    element.innerHTML = model.hoard
      ? `<div class="rt-header ui-cin">${esc(t('hudChrome.riftTracker.hoardTitle'))}</div>` +
        `<div class="rt-obj ui-meta">${esc(t(HOARD_GOAL_KEYS[model.hoardStage]))}</div>`
      : `<div class="rt-header ui-cin">${esc(t('hudChrome.riftTracker.title'))}</div>` +
        `<div class="rt-obj ui-meta ui-num">${esc(floorLine)}</div>` +
        timerLine;
  }

  /** The Rift Descent tracker: title, floor, a one-line summary and a Details cue. */
  private descentButtonHtml(
    descent: RiftDescentModel,
    floorLine: string,
    timerLine: string,
  ): string {
    const stats = [
      t('hudChrome.riftTracker.votives', { count: num(descent.votives) }),
      descentLuckLine(descent.luck),
      ...(descent.candlesLit
        ? [t('delveUi.descent.candles', { count: num(descent.candles) })]
        : []),
    ].join(' \u00b7 ');
    return (
      `<button type="button" class="rt-descent-btn" data-rdd-open aria-haspopup="dialog" aria-label="${esc(t('hudChrome.riftTracker.detailsOpen'))}">` +
      `<div class="rt-header ui-cin">${esc(t('hudChrome.riftTracker.descentTitle'))}<span class="rt-descent-more ui-meta">${esc(t('hudChrome.riftTracker.details'))}</span></div>` +
      `<div class="rt-obj ui-meta ui-num">${esc(floorLine)}</div>` +
      timerLine +
      `<div class="rt-obj rt-descent-stats ui-meta ui-num">${esc(stats)}</div>` +
      '</button>' +
      (this.deps.exitDescent
        ? `<button type="button" class="btn rt-exit" data-rift-exit>${esc(t('hudChrome.riftTracker.exitDescent'))}</button>`
        : '')
    );
  }

  /** The detail window, built on first use from the element beside the tracker. */
  private detailWindow(): RiftDescentDetail | null {
    if (this.detail) return this.detail;
    const host =
      this.deps.detailElement ??
      this.deps.element.ownerDocument?.getElementById('rift-descent-detail');
    if (!host) return null;
    this.detail = new RiftDescentDetail(
      host,
      () => this.deps.element.querySelector<HTMLElement>('[data-rdd-open]'),
      this.deps.exitDescent ? () => this.deps.exitDescent?.() : undefined,
    );
    return this.detail;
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
