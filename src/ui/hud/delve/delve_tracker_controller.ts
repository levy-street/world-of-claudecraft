import { DELVE_AFFIXES, DELVES } from '../../../sim/data';
import type { DelveVotiveTier } from '../../../sim/types';
import type { IWorld } from '../../../world_api';
import { currencyIconHtml } from '../../currency_art';
import { esc } from '../../esc';
import { captureFocusKey, findFocusKey, restoreFirstEnabled } from '../../focus_restore';
import { formatNumber, type TranslationKey, t, tOptional } from '../../i18n';
import { setNemesisMark } from '../../nemesis_mark';
import { delveAffixImageUrl } from './delve_affix_art';
import {
  abyssalPressureTip,
  type DescentTrackerView,
  descentTrackerView,
  VOW_CATEGORY,
  votiveTierBadge,
} from './descent_view';
import { paintVotiveTally, votiveDamageTipLine, votiveTally } from './votive_tally';

const DELVE_AFFIX_COLORS: Record<string, string> = {
  restless_graves: 'var(--color-delve-affix-restless-graves)',
  bad_air: 'var(--color-delve-affix-bad-air)',
  candleblind: 'var(--color-delve-affix-candleblind)',
  old_mechanisms: 'var(--color-delve-affix-old-mechanisms)',
  flooded_paths: 'var(--color-delve-affix-flooded-paths)',
  grave_tax: 'var(--color-delve-affix-grave-tax)',
  unstable_roof: 'var(--color-delve-affix-unstable-roof)',
  cult_remnants: 'var(--color-delve-affix-cult-remnants)',
  chapel_candle: 'var(--color-delve-affix-chapel-candle)',
  high_water: 'var(--color-delve-affix-high-water)',
  lively_choir: 'var(--color-delve-affix-lively-choir)',
  belligerent_dead: 'var(--color-delve-affix-belligerent-dead)',
  bolstered: 'var(--color-delve-affix-bolstered)',
  savage: 'var(--color-delve-affix-savage)',
  swift: 'var(--color-delve-affix-swift)',
  horde: 'var(--color-delve-affix-horde)',
  tyrant: 'var(--color-delve-affix-tyrant)',
  relentless: 'var(--color-delve-affix-relentless)',
};

/** The IWorld slice the tracker reads (and Abandon writes). */
export type DelveTrackerWorld = Pick<
  IWorld,
  'delveRun' | 'delveMarks' | 'leaveDelve' | 'entities'
> &
  Partial<Pick<IWorld, 'saveDescent'>>;

export interface DelveTrackerControllerDeps {
  element: HTMLElement;
  world(): DelveTrackerWorld;
  delveName(delveId: string): string;
  mobName(mobId: string): string;
  attachTooltip(element: HTMLElement, html: () => string): void;
  closeRitePanel(restoreFocus: boolean): void;
  confirmDialog(
    title: string,
    body: string,
    okText: string,
    cancelText: string,
    onOk: () => void,
  ): void;
}

/** Paints the authoritative delve run tracker only when its visible state changes. */
export class DelveTrackerController {
  private lastSignature = '';

  constructor(private readonly deps: DelveTrackerControllerDeps) {}

  /**
   * Re-localize after an in-game language switch (the Hud's woc:languagechange
   * fan-out). Every member of the signature below is an id, a number or a
   * boolean, so setLanguage alone never moves it and a plain update() from the
   * fan-out early-returns with the old locale still on screen. Clearing forces
   * exactly one rebuild, which re-latches the signature in the same call.
   *
   * Needs no open check: update() paints only while a delve run exists and
   * clears the strip when it does not.
   */
  relocalize(): void {
    this.lastSignature = '';
    this.update();
  }

  update(): void {
    const { element } = this.deps;
    const world = this.deps.world();
    const run = world.delveRun;
    setNemesisMark(run?.nemesis?.entityId ?? null);
    if (!run) {
      this.lastSignature = '';
      if (element.innerHTML !== '') element.innerHTML = '';
      element.style.display = 'none';
      this.deps.closeRitePanel(false);
      return;
    }
    if (run.rite && run.rite.phase !== 'choose') this.deps.closeRitePanel(false);
    votiveTally.sync(run.votives.length);
    const signature = JSON.stringify([
      run.delveId,
      run.tierId,
      run.moduleIndex,
      run.moduleCount,
      run.modules,
      run.objective,
      run.affixes,
      run.completed,
      run.exitPortalOpen,
      run.rite,
      world.delveMarks,
      run.floorIndex,
      run.floorKinds,
      run.peril,
      run.perilAhead,
      run.nemesis,
      run.forge,
      run.candles,
      run.party,
      run.votives,
      run.omen,
      run.curses,
      run.twist,
      run.canSave,
      run.resonance,
      run.eliteMarks,
      run.affixesPending,
      run.levelBonus,
      run.scalePct,
      run.enemyLevel,
      run.floorCount,
      run.endlessFloor,
      run.pressure,
      // Resolved ally names: online, an ally's entity can mirror in after the
      // first paint, and the Candles line must then repaint off "?".
      run.party.map((ally) => world.entities.get(ally.playerId)?.name ?? ''),
    ]);
    if (signature === this.lastSignature) {
      paintVotiveTally(element);
      return;
    }
    this.lastSignature = signature;
    // The descent block holds focusable chips and Abandon: keep keyboard focus
    // across a mid-fight rebuild (a Candle or Marks change).
    const focusKey = element.ownerDocument ? captureFocusKey(element) : null;
    element.style.display = 'block';

    const delveName = this.deps.delveName(run.delveId);
    const tierLabel = run.rank
      ? t('delveUi.board.rank', { rank: run.rank })
      : run.tierId === 'heroic'
        ? t('delveUi.board.tier.heroic')
        : t('delveUi.board.tier.normal');
    const moduleId = run.modules[run.moduleIndex];
    const moduleName = moduleId ? t(`delveUi.moduleName.${moduleId}` as TranslationKey) : '';
    const descent = descentTrackerView(run, (id) => world.entities.get(id)?.name ?? '?');
    const moduleLine = descent.floorLine;
    const objectiveLine = this.objectiveLine(run);
    const complete =
      run.objective.complete || run.completed
        ? ` <span class="quest-complete">(${esc(t('delveUi.tracker.complete'))})</span>`
        : '';
    const affixHtml = this.affixHtml(run.affixes);
    const marks = formatNumber(world.delveMarks, { maximumFractionDigits: 0 });
    let riteHint = '';
    if (run.rite) {
      const riteText =
        run.rite.phase === 'choose'
          ? t('delveUi.tracker.riteChoose')
          : run.rite.phase === 'playback'
            ? t('delveUi.tracker.ritePlayback')
            : run.rite.phase === 'input'
              ? t('delveUi.tracker.riteInput', {
                  current: formatNumber(run.rite.current, { maximumFractionDigits: 0 }),
                  total: formatNumber(run.rite.total, { maximumFractionDigits: 0 }),
                })
              : t('delveUi.tracker.riteOpen');
      riteHint = `<div class="dt-obj dt-hint ui-meta">-> ${esc(riteText)}</div>`;
    }
    let exitHint = '';
    if (run.floorIndex < run.floorCount - 1) {
      exitHint = run.exitPortalOpen
        ? `<div class="dt-obj dt-hint ui-meta">-> ${esc(t('delveUi.tracker.exitHintOpen'))}</div>`
        : `<div class="dt-obj dt-hint ui-meta">${esc(
            t(
              run.floorKinds[run.floorIndex] === 'boss'
                ? 'delveUi.tracker.exitHintBoss'
                : 'delveUi.tracker.exitHintLocked',
            ),
          )}</div>`;
    }
    element.innerHTML =
      `<div class="dt-header ui-cin">${esc(t('delveUi.tracker.title'))}</div>` +
      `<div class="dt-title ui-cin">${esc(delveName)} <span class="dt-tier ui-chip">${esc(tierLabel)}</span>${complete}</div>` +
      `<div class="dt-obj ui-meta">- ${esc(moduleLine)}${moduleName ? `: ${esc(moduleName)}` : ''}</div>` +
      `<div class="dt-obj ui-meta${run.objective.complete ? ' done' : ''}">- ${esc(t('delveUi.tracker.objective'))}: ${esc(objectiveLine)}</div>` +
      riteHint +
      exitHint +
      `<div class="dt-obj ui-meta ui-num">- ${currencyIconHtml('delve_mark')}${esc(t('delveUi.tracker.marks', { count: marks }))}</div>` +
      affixHtml +
      this.descentHtml(descent, !!run.canSave);
    element.querySelectorAll<HTMLElement>('.dt-affix-icon').forEach((icon) => {
      this.attachAffixIcon(icon);
    });
    this.bindDescent(element, descent);
    paintVotiveTally(element);
    if (focusKey)
      restoreFirstEnabled([findFocusKey(element, focusKey) as HTMLButtonElement | null]);
  }

  /** The descent block: the floor map, depth, Candles, banked Marks, and the
   * player's Votives, Omen and Resonances (strings from descent_view.ts). */
  private descentHtml(d: DescentTrackerView, canSave: boolean): string {
    const pips = d.path
      .map(
        (step, i) =>
          `<span class="dt-pip ${step.state} kind-${step.kind}" data-pip="${i}" aria-hidden="true"></span>`,
      )
      .join('');
    const line = (text: string | null): string =>
      text ? `<div class="dt-obj ui-meta">- ${esc(text)}</div>` : '';
    // Each chip names itself AND its effect for assistive tech (the tooltip is
    // pointer-only), and carries a focus key so a rebuild keeps focus on it.
    const chip = (
      cls: string,
      label: string,
      desc: string,
      index: number,
      kind: string,
      votiveId = '',
      tier: DelveVotiveTier | null = null,
      tierLabel = '',
    ): string =>
      `<span class="dt-boon ${cls}${tier ? ` vt-chip-${tier}` : ''}" data-boon="${kind}:${index}" data-focus-key="boon:${kind}:${index}"${votiveId ? ` data-votive-id="${esc(votiveId)}"` : ''} role="img" tabindex="0" aria-label="${esc(`${tierLabel ? `${tierLabel} ` : ''}${label}: ${desc}`)}">` +
      (tier ? votiveTierBadge(tier, tierLabel) : '') +
      `${esc(label)}</span>`;
    const boons =
      d.votives
        .map((v, i) =>
          chip(
            `cat-${VOW_CATEGORY[v.vow]}${v.evolved ? ' dt-evolved' : ''}${v.prismatic ? ' dt-prismatic' : ''}`,
            v.name,
            v.description,
            i,
            'votive',
            v.id,
            v.tier,
            v.tierLabel,
          ),
        )
        .join('') +
      d.resonance
        .map((r, i) => chip('dt-resonance', r.name, r.description, i, 'resonance'))
        .join('') +
      d.combos.map((c, i) => chip('dt-combo', c.name, c.description, i, 'combo')).join('') +
      (d.omen ? chip('dt-omen', d.omen.name, d.omen.description, 0, 'omen') : '') +
      d.curses.map((c, i) => chip('dt-omen', c.name, c.description, i, 'curse')).join('');
    const allies = d.allyCandles
      .map((a) => ` <span class="quest-muted">(${esc(a)})</span>`)
      .join('');
    return (
      (d.path.length > 0
        ? `<div class="dt-path" role="img" aria-label="${esc(d.pathAria)}">${pips}</div>`
        : '') +
      (d.twist
        ? `<div class="dt-obj ui-meta dt-twist" tabindex="0">- ${esc(d.twist.line)}</div>`
        : '') +
      (d.pressureLine
        ? `<div class="dt-obj ui-meta dt-pressure" tabindex="0">- ${esc(d.pressureLine)}</div>`
        : '') +
      (d.peril
        ? `<div class="dt-obj ui-meta dt-peril" tabindex="0">- ${esc(d.peril.line)}</div>`
        : '') +
      (d.nemesis
        ? `<div class="dt-obj ui-meta dt-peril dt-nemesis" tabindex="0">- ${esc(d.nemesis.line)}</div>`
        : '') +
      line(d.forgeLine) +
      line(d.nextLine) +
      line(d.depthLine) +
      line(d.affixesPendingLine) +
      `<div class="dt-obj ui-meta dt-candles" tabindex="0">- ${esc(d.candlesLine)}${allies}</div>` +
      `<div class="dt-obj ui-meta dt-luck" tabindex="0">- ${esc(d.luckLine)}</div>` +
      (d.eliteMarksLine
        ? `<div class="dt-obj ui-meta dt-elite-marks" tabindex="0">- ${currencyIconHtml('delve_mark')}${esc(d.eliteMarksLine)}</div>`
        : '') +
      (boons
        ? `<div class="dt-boons"><span class="dt-affix-label ui-meta">${esc(t('delveUi.descent.votivesLabel'))}</span>${boons}</div>`
        : '') +
      // Patched in place by paintVotiveTally (votive_tally.ts), never rebuilt per hit.
      '<div class="dt-obj ui-meta dt-votive-dmg" tabindex="0" hidden></div>' +
      '<div class="dt-actions">' +
      (canSave
        ? `<button type="button" class="btn dt-save" data-focus-key="save">${esc(t('hudChrome.descentExtras.save'))}</button>`
        : '') +
      `<button type="button" class="btn dt-abandon" data-focus-key="abandon">${esc(t('delveUi.descent.abandon'))}</button></div>`
    );
  }

  private bindDescent(element: HTMLElement, d: DescentTrackerView): void {
    const tip = (title: string, body: string): string =>
      `<div class="tt-title">${esc(title)}</div><div>${esc(body)}</div>`;
    element.querySelectorAll<HTMLElement>('[data-pip]').forEach((pip) => {
      const step = d.path[Number(pip.dataset.pip)];
      if (step)
        this.deps.attachTooltip(pip, () => `<div class="tt-title">${esc(step.label)}</div>`);
    });
    element.querySelectorAll<HTMLElement>('[data-boon]').forEach((boon) => {
      const [kind, index] = (boon.dataset.boon ?? '').split(':');
      const at = Number(index);
      const entry =
        kind === 'votive'
          ? d.votives[at]
          : kind === 'resonance'
            ? d.resonance[at]
            : kind === 'combo'
              ? d.combos[at]
              : kind === 'curse'
                ? d.curses[at]
                : d.omen;
      if (!entry) return;
      const held =
        kind === 'votive' ? d.votives[at] : kind === 'resonance' ? d.resonance[at] : null;
      this.deps.attachTooltip(
        boon,
        () =>
          tip(entry.name, entry.description) +
          (kind === 'votive' && d.votives[at]?.evolution
            ? `<div class="tt-evolution">${esc(d.votives[at].evolution ?? '')}</div>`
            : '') +
          (held && held.live.length > 0
            ? `<div class="tt-green">${esc(held.liveHeader)}</div>` +
              held.live.map((text) => `<div class="tt-green">- ${esc(text)}</div>`).join('')
            : '') +
          votiveDamageTipLine(kind === 'votive' ? d.votives[at]?.id : undefined),
      );
    });
    element.querySelectorAll<HTMLElement>('.dt-votive-dmg').forEach((line) => {
      this.deps.attachTooltip(line, () =>
        tip(votiveTally.line() ?? '', t('delveUi.descent.votiveDamageTip')),
      );
    });
    element.querySelectorAll<HTMLElement>('.dt-candles').forEach((candles) => {
      this.deps.attachTooltip(candles, () => tip(d.candlesLine, t('delveUi.descent.candlesTip')));
    });
    const { twist, peril, nemesis } = d;
    element.querySelectorAll<HTMLElement>('.dt-nemesis').forEach((line) => {
      if (nemesis) this.deps.attachTooltip(line, () => tip(nemesis.name, nemesis.desc));
    });
    element.querySelectorAll<HTMLElement>('.dt-peril:not(.dt-nemesis)').forEach((line) => {
      if (peril) this.deps.attachTooltip(line, () => tip(peril.name, peril.desc));
    });
    element.querySelectorAll<HTMLElement>('.dt-twist').forEach((line) => {
      if (twist) this.deps.attachTooltip(line, () => tip(twist.name, twist.desc));
    });
    element.querySelectorAll<HTMLElement>('.dt-save').forEach((button) => {
      button.addEventListener('click', () => {
        this.deps.confirmDialog(
          t('hudChrome.descentExtras.saveTitle'),
          t('hudChrome.descentExtras.saveBody'),
          t('hudChrome.descentExtras.save'),
          t('hudChrome.descentExtras.saveCancel'),
          () => this.deps.world().saveDescent?.(),
        );
      });
    });
    element.querySelectorAll<HTMLElement>('.dt-pressure').forEach((pressure) => {
      this.deps.attachTooltip(pressure, () =>
        tip(t('hudChrome.endless.pressureTipTitle'), abyssalPressureTip(d.pressureStacks)),
      );
    });
    element.querySelectorAll<HTMLElement>('.dt-luck').forEach((luck) => {
      this.deps.attachTooltip(luck, () =>
        tip(d.luckLine, t('delveUi.descent.luckTip', { odds: d.luckOdds })),
      );
    });
    const eliteLabel = d.eliteMarksLine;
    element.querySelectorAll<HTMLElement>('.dt-elite-marks').forEach((elite) => {
      if (eliteLabel) {
        this.deps.attachTooltip(elite, () => tip(eliteLabel, t('delveUi.descent.eliteMarksTip')));
      }
    });
    element.querySelectorAll<HTMLElement>('.dt-abandon').forEach((button) => {
      button.addEventListener('click', () => {
        this.deps.confirmDialog(
          t('delveUi.descent.abandonTitle'),
          t('delveUi.descent.abandonBody'),
          t('delveUi.descent.abandonConfirm'),
          t('delveUi.descent.abandonCancel'),
          () => this.deps.world().leaveDelve(),
        );
      });
    });
  }

  private objectiveLine(run: NonNullable<IWorld['delveRun']>): string {
    const isFinale = run.floorIndex >= run.floorCount - 1;
    const kind = run.floorKinds[run.floorIndex];
    if (kind === 'shrine') return t('delveUi.objective.shrine');
    if (kind === 'rest') return t('delveUi.objective.rest');
    if (kind === 'boss') {
      const bossId = run.bossMobId ?? DELVES[run.delveId]?.bosses[0] ?? 'deacon_varric';
      return t('delveUi.objective.kill_boss', { boss: this.deps.mobName(bossId) });
    }
    if (!isFinale) return t('delveUi.objective.clear_room');
    if (run.objective.kind === 'kill_boss') {
      const bossId = DELVES[run.delveId]?.bosses[0] ?? 'deacon_varric';
      return t('delveUi.objective.kill_boss', { boss: this.deps.mobName(bossId) });
    }
    return t(`delveUi.objective.${run.objective.kind}` as TranslationKey);
  }

  private affixLabel(affixId: string): string {
    const affix = DELVE_AFFIXES[affixId];
    if (!affix) return affixId;
    if (affix.blessing) return t(`delveUi.blessing.${affixId}` as TranslationKey);
    return t(`delveUi.affix.${affixId}` as TranslationKey);
  }

  private attachAffixIcon(icon: HTMLElement): void {
    const affixId = icon.dataset.affix ?? '';
    this.deps.attachTooltip(icon, () => {
      const desc = tOptional(`delveUi.affixDesc.${affixId}`);
      return `<div class="tt-title">${esc(this.affixLabel(affixId))}</div>${desc ? `<div>${esc(desc)}</div>` : ''}`;
    });
    if (icon.tagName !== 'IMG') return;
    icon.addEventListener(
      'error',
      () => {
        const fallback = icon.ownerDocument.createElement('span');
        fallback.className = icon.className;
        fallback.dataset.affix = affixId;
        fallback.style.background =
          DELVE_AFFIX_COLORS[affixId] ?? 'var(--color-delve-affix-unknown)';
        fallback.setAttribute('role', 'img');
        fallback.tabIndex = 0;
        fallback.setAttribute('aria-label', this.affixLabel(affixId));
        icon.replaceWith(fallback);
        this.attachAffixIcon(fallback);
      },
      { once: true },
    );
  }

  private affixHtml(affixes: readonly string[]): string {
    if (affixes.length === 0) return '';
    let html = `<div class="dt-affix-row"><span class="dt-affix-label ui-meta">${esc(t('delveUi.tracker.affix'))}</span>`;
    for (const affixId of affixes) {
      const imageUrl = delveAffixImageUrl(affixId);
      if (imageUrl) {
        html += `<img class="dt-affix-icon" data-affix="${esc(affixId)}" src="${imageUrl}" alt="" draggable="false" role="img" tabindex="0" aria-label="${esc(this.affixLabel(affixId))}">`;
      } else {
        const color = DELVE_AFFIX_COLORS[affixId] ?? 'var(--color-delve-affix-unknown)';
        html += `<span class="dt-affix-icon" data-affix="${esc(affixId)}" style="background:${color}" role="img" tabindex="0" aria-label="${esc(this.affixLabel(affixId))}"></span>`;
      }
    }
    return `${html}</div>`;
  }
}
