// The Riftforged Band section of the Rift Forge window (docs/design/
// riftforged-band.md): the forge offer, the band card with its socket /
// remove / rank-up controls, the transmute panel and the Riftwright's pattern
// shop, painted from riftforged_forge_view.ts. RiftForgeWindow composes it:
// the window owns the busy flag, the status line and the IWorld call, and
// hands this section a narrow deps bag; the section owns only its markup,
// its wiring and the picks it keeps across the window's whole re-render.
//
// Picks survive a re-render. The Hud repaints the open window on every
// inventory update (Hud.repaintOpenServiceWindows), so a loot pickup mid-pick
// would otherwise reset every picker to its default: the frame picker, each
// empty socket's insert-gem picker and the transmute pair all remember the
// player's last choice here and repaint it while it is still on offer.
//
// The one in-place write exception (src/ui/CLAUDE.md cold painter): a change
// on the transmute GEM picker repaints the colour list, the fee and the
// transmute button's disabled flag in place rather than through a whole
// re-render, so keyboard focus stays on the picker the player is driving.
// It is a direct response to that change event only, never per frame.

import { ITEMS } from '../../../sim/data';
import { compareBandFrames } from '../../../sim/rift/band_frame';
import { RIFT_CORE_IDS } from '../../../sim/rift/band_quest_data';
import {
  BAND_REFRAME_FEE,
  RIFTFORGED_BAND_FRAME_ITEM_ID,
  type RiftGemColour,
  type RiftGemDef,
} from '../../../sim/rift/riftforged_band';
import type { RiftBandForgeRequest } from '../../../sim/rift/riftforged_forge_types';
import type { ItemDef, ItemInstancePayload } from '../../../sim/types';
import { itemDisplayName } from '../../entity_i18n';
import { esc } from '../../esc';
import { formatNumber, type TranslationKey, t } from '../../i18n';
import { compareStatLabelKey } from '../../item_affix_tooltip';
import { itemNameColor } from '../../item_name_color';
import {
  lootQualityAriaName,
  lootQualityBadgeHtml,
  lootQualityName,
} from '../../loot_quality_view';
import { itemWithBandIcon } from '../../rift_band_art';
import { RIFT_GEM_COLOUR_KEY, riftGemStatText } from '../../riftforged_band_tooltip';
import type {
  RiftBandCard,
  RiftBandForgeOffer,
  RiftBandGemCandidate,
  RiftBandPatternOffer,
  RiftBandSocketRow,
  RiftBandTransmuteOption,
  RiftforgedForgeView,
} from './riftforged_forge_view';

export interface RiftforgedBandSectionDeps {
  /** The window's busy flag (held from a click until its result lands). */
  busy(): boolean;
  itemName(itemId: string): string;
  iconHtml(item: ItemDef | undefined): string;
  /** Send one Forge request through the window's awaited act(). */
  sendBand(req: RiftBandForgeRequest): void;
  itemTooltip(item: ItemDef, instance?: ItemInstancePayload): string;
  attachTooltip(el: HTMLElement, html: () => string): void;
}

const n = (value: number) => formatNumber(value, { maximumFractionDigits: 0 });

export class RiftforgedBandSection {
  /** The transmute picks, kept across the whole-window re-render. */
  private transmutePick: { gemId: string; colour: string } | null = null;
  /** The Band Frame copy picked for the forge, by bag slot. */
  private framePick: number | null = null;
  /** The gem picked per empty socket, by socket index. */
  private readonly insertPicks = new Map<number, string>();

  constructor(private readonly deps: RiftforgedBandSectionDeps) {}

  /** A gem's stat line, e.g. "+6 Strength": the band tooltip's own text, so
   *  the window and the tooltip never disagree. */
  private gemBonus(gem: RiftGemDef): string {
    return riftGemStatText(gem);
  }

  html(v: RiftforgedForgeView): string {
    const title = esc(t('hudChrome.riftForge.band.heading'));
    const top = v.band
      ? this.bandCardHtml(v.band)
      : v.forge
        ? this.forgeOfferHtml(v.forge)
        : `<div class="rf-hint">${esc(t('hudChrome.riftForge.band.reason.noBand'))}</div>`;
    return (
      `<section class="rf-band" aria-label="${title}">` +
      (v.band ? '' : `<div class="rf-band-heading">${title}</div>`) +
      top +
      (v.band && !v.band.worn ? this.reframeHtml(v.band, v) : '') +
      this.transmuteHtml(v.transmutes) +
      this.patternShopHtml(v.patterns) +
      '</section>'
    );
  }

  private off(ok: boolean): string {
    return ok && !this.deps.busy() ? '' : ' disabled';
  }

  private forgeOfferHtml(f: RiftBandForgeOffer): string {
    const core = `<div class="rf-hint">${esc(
      t(f.hasCore ? 'hudChrome.riftForge.band.coreReady' : 'hudChrome.riftForge.band.coreMissing'),
    )}</div>`;
    const frames = this.framePicker(f.frames);
    const intro = f.fee
      ? t('hudChrome.riftForge.band.recover', {
          rank: f.rank,
          fee: n(f.fee),
          core: this.deps.itemName(RIFT_CORE_IDS[f.rank]),
        })
      : t('hudChrome.riftForge.band.forgeIntro');
    return (
      `<div class="rf-ring rf-band-forge"><div class="rf-hint">${esc(intro)}</div>${core}` +
      `<div class="rf-line"><span class="rf-line-label">${frames}</span>` +
      `<button type="button" class="btn rf-btn" data-band-forge${this.off(f.canForge)}>${esc(t('hudChrome.riftForge.band.forgeBtn'))}</button></div></div>`
    );
  }

  private framePicker(choices: RiftBandForgeOffer['frames']): string {
    const frameName = this.deps.itemName(RIFTFORGED_BAND_FRAME_ITEM_ID);
    const picked = choices.some((fr) => fr.slotIndex === this.framePick) ? this.framePick : null;
    return choices.length === 0
      ? `<span class="rf-hint">${esc(t('hudChrome.riftForge.band.frameMissing'))}</span>`
      : `<select class="ui-input rf-select" data-frame aria-label="${esc(t('hudChrome.riftForge.band.framePickAria'))}">${choices
          .map(
            (fr) =>
              `<option value="${fr.slotIndex}"${fr.slotIndex === picked ? ' selected' : ''}>${esc(
                t(
                  fr.masterwork
                    ? 'hudChrome.riftForge.band.frameOptionMasterwork'
                    : 'hudChrome.riftForge.band.frameOption',
                  {
                    name: lootQualityAriaName(frameName, fr.instance),
                    slot: n(fr.slotIndex + 1),
                  },
                ),
              )}</option>`,
          )
          .join('')}</select>`;
  }

  private reframeHtml(b: RiftBandCard, v: RiftforgedForgeView): string {
    const current = v.frames.find((f) => f.slotIndex === this.framePick) ?? v.frames[0];
    return `<div class="rf-ring"><div class="rf-band-subheading">${esc(t('hudChrome.riftForge.band.reframeHeading'))}</div>
      <div class="rf-line">${this.framePicker(v.frames)}</div>
      <div data-reframe-preview aria-live="polite">${current ? this.framePreview(b, current.instance) : ''}</div>
      <div class="rf-line"><span class="rf-hint">${esc(t('hudChrome.riftForge.band.frameKeeps'))}</span>
      <button type="button" class="btn rf-btn" data-reframe${this.off(!!current && v.essence >= BAND_REFRAME_FEE)}>${esc(t('hudChrome.riftForge.band.replace', { fee: n(BAND_REFRAME_FEE) }))}</button></div></div>`;
  }

  private framePreview(b: RiftBandCard, frame?: ItemInstancePayload) {
    const { current, replacement, losesMark, losesQuality } = compareBandFrames(b.instance, frame);
    const describe = (copy: ItemInstancePayload | undefined, props: typeof current) =>
      t(
        props.masterwork
          ? 'hudChrome.riftForge.band.markedFrame'
          : 'hudChrome.riftForge.band.plainFrame',
        { quality: lootQualityName(copy), amount: n(props.stamina) },
      );
    const line = t('hudChrome.riftForge.band.frameCompare', {
      old: describe(b.instance, current),
      next: describe(frame, replacement),
    });
    return (
      `<div class="rf-hint">${esc(line)}</div>` +
      (losesMark ? `<div role="alert">${esc(t('hudChrome.riftForge.band.loseMark'))}</div>` : '') +
      (losesQuality
        ? `<div role="alert">${esc(t('hudChrome.riftForge.band.loseQuality'))}</div>`
        : '')
    );
  }

  private bandCardHtml(b: RiftBandCard): string {
    const item = ITEMS[b.itemId];
    const name = lootQualityAriaName(
      b.rank === 'S'
        ? t('hudChrome.itemTooltip.bandOfTranscendence')
        : item
          ? itemDisplayName(item)
          : b.itemId,
      b.instance,
    );
    const color = item
      ? ` style="color:${itemNameColor(b.rank === 'S' ? { quality: 'legendary' } : item)}"`
      : '';
    const head =
      `<div class="rf-ring-head"><span class="rf-ring-name" data-band-tip${color}>${this.deps.iconHtml(itemWithBandIcon(item, b.instance))}${lootQualityBadgeHtml(b.instance)}${esc(name)}</span>` +
      `<span class="rf-ring-tier">${esc(t('hudChrome.riftForge.band.rank', { rank: b.rank }))}</span></div>`;
    const stats = Object.entries(b.stats)
      .filter(([, value]) => value > 0)
      .map(
        ([stat, value]) =>
          `<span class="rf-band-stat">${esc(
            t('itemUi.tooltip.stat', {
              value: n(value),
              stat: t(compareStatLabelKey(stat) as TranslationKey),
            }),
          )}</span>`,
      )
      .join('');
    const summary =
      `<div class="rf-line rf-band-summary"><span>${esc(t('hudChrome.options.itemLevelLine', { level: n(b.itemLevel) }))}</span>` +
      `${stats}<span class="rf-hint">${esc(t('hudChrome.riftForge.band.gemCap', { cap: b.gemCap }))}</span></div>`;
    const sockets = b.sockets.map((s) => this.socketHtml(s, b.worn)).join('');
    if (b.worn) {
      return `<div class="rf-ring rf-ring-worn rf-band-card">${head}${summary}${sockets}<div class="rf-hint">${esc(t('hudChrome.riftForge.wornHint'))}</div></div>`;
    }
    const rankUp =
      b.nextRank && b.nextSettingId && b.nextGemCap
        ? `<div class="rf-line"><span class="rf-line-label">${esc(
            t('hudChrome.riftForge.band.rankUpLine', {
              rank: b.nextRank,
              setting: this.deps.itemName(b.nextSettingId),
              core: this.deps.itemName(RIFT_CORE_IDS[b.nextRank]),
              cap: b.nextGemCap,
            }),
          )}</span><button type="button" class="btn rf-btn" data-band-rankup${this.off(b.canRankUp)}>${esc(t('hudChrome.riftForge.band.rankUpBtn'))}</button></div>`
        : `<div class="rf-line"><span class="rf-max">${esc(t('hudChrome.riftForge.band.rankMax'))}</span></div>`;
    const hint = `<div class="rf-hint">${esc(t('hudChrome.riftForge.band.consumablesHint'))}</div>`;
    return `<div class="rf-ring rf-band-card">${head}${summary}${sockets}${hint}${rankUp}</div>`;
  }

  /** The gem an empty socket's picker shows: the remembered pick while it is
   *  still offered and insertable, else the first insertable candidate. */
  private resolveInsertPick(s: RiftBandSocketRow): RiftBandGemCandidate | undefined {
    const keep = this.insertPicks.get(s.index);
    return (
      s.candidates.find((c) => c.gem.id === keep && c.canInsert) ??
      s.candidates.find((c) => c.canInsert)
    );
  }

  private socketHtml(s: RiftBandSocketRow, worn: boolean): string {
    const label = `<span class="rf-band-socket-kind">${esc(
      t(
        s.kind === 'main'
          ? 'hudChrome.riftForge.band.socketMain'
          : 'hudChrome.riftForge.band.socketSecondary',
      ),
    )}</span>`;
    if (s.gem) {
      const gemText = `${this.deps.iconHtml(ITEMS[s.gem.id])}${esc(
        t('hudChrome.riftForge.band.gemLine', {
          name: this.deps.itemName(s.gem.id),
          bonus: this.gemBonus(s.gem),
        }),
      )}`;
      const remove =
        worn || s.removeFee === null
          ? ''
          : `<button type="button" class="btn rf-btn" data-band-remove="${s.index}"${this.off(s.canRemove)}>${esc(
              t('hudChrome.riftForge.band.removeBtn', { fee: n(s.removeFee) }),
            )}</button>`;
      return `<div class="rf-line rf-band-socket"><span class="rf-line-label">${label} ${gemText}</span>${remove}</div>`;
    }
    const empty = `<span class="rf-max">${esc(t('hudChrome.riftForge.band.socketEmpty'))}</span>`;
    if (worn) {
      return `<div class="rf-line rf-band-socket"><span class="rf-line-label">${label} ${empty}</span></div>`;
    }
    if (s.candidates.length === 0) {
      return `<div class="rf-line rf-band-socket"><span class="rf-line-label">${label} ${empty}</span><span class="rf-max">${esc(t('hudChrome.riftForge.band.noFittingGems'))}</span></div>`;
    }
    const selected = this.resolveInsertPick(s);
    const options = s.candidates
      .map(
        (c) =>
          `<option value="${esc(c.gem.id)}"${c === selected ? ' selected' : ''}${c.canInsert ? '' : ' disabled'}>${esc(
            t('hudChrome.riftForge.band.insertOption', {
              name: this.deps.itemName(c.gem.id),
              bonus: this.gemBonus(c.gem),
              fee: n(c.fee),
            }),
          )}</option>`,
      )
      .join('');
    return (
      `<div class="rf-line rf-band-socket"><span class="rf-line-label">${label} ${empty}</span>` +
      `<select class="ui-input rf-select" data-band-insert-gem="${s.index}" aria-label="${esc(t('hudChrome.riftForge.band.insertPickAria'))}">${options}</select>` +
      `<button type="button" class="btn rf-btn" data-band-insert="${s.index}"${this.off(!!selected)}>${esc(t('hudChrome.riftForge.band.insertBtn'))}</button></div>`
    );
  }

  /** The transmute pick to paint: the remembered one when still offered,
   *  else the first gem and its first learned target. */
  private resolveTransmutePick(
    options: readonly RiftBandTransmuteOption[],
  ): { option: RiftBandTransmuteOption; colour: RiftGemColour | null } | null {
    if (options.length === 0) return null;
    const keep = this.transmutePick;
    const option = options.find((o) => o.gem.id === keep?.gemId) ?? options[0];
    const target =
      option.targets.find((tg) => option.gem.id === keep?.gemId && tg.colour === keep?.colour) ??
      option.targets.find((tg) => tg.known) ??
      option.targets[0];
    return { option, colour: target?.colour ?? null };
  }

  private colourOptionsHtml(option: RiftBandTransmuteOption, picked: string | null): string {
    return option.targets
      .map((tg) => {
        const colour = t(RIFT_GEM_COLOUR_KEY[tg.colour]);
        const label = tg.known
          ? colour
          : t('hudChrome.riftForge.band.transmuteColourUnknown', { colour });
        return `<option value="${tg.colour}"${tg.colour === picked ? ' selected' : ''}${tg.known ? '' : ' disabled'}>${esc(label)}</option>`;
      })
      .join('');
  }

  private transmuteHtml(options: readonly RiftBandTransmuteOption[]): string {
    const heading = `<div class="rf-band-subheading">${esc(t('hudChrome.riftForge.band.transmuteHeading'))}</div>`;
    const pick = this.resolveTransmutePick(options);
    if (!pick) {
      return `<div class="rf-ring rf-band-transmute">${heading}<div class="rf-hint">${esc(t('hudChrome.riftForge.band.transmuteNone'))}</div></div>`;
    }
    const gemOptions = options
      .map(
        (o) =>
          `<option value="${esc(o.gem.id)}"${o === pick.option ? ' selected' : ''}>${esc(
            t('hudChrome.riftForge.band.transmuteGemOption', {
              name: this.deps.itemName(o.gem.id),
              count: n(o.count),
            }),
          )}</option>`,
      )
      .join('');
    const target = pick.option.targets.find((tg) => tg.colour === pick.colour);
    const ready = pick.option.affordable && !!target?.known;
    return (
      `<div class="rf-ring rf-band-transmute">${heading}<div class="rf-line rf-band-transmute-line">` +
      `<select class="ui-input rf-select" data-band-tm-gem aria-label="${esc(t('hudChrome.riftForge.band.transmuteGemAria'))}">${gemOptions}</select>` +
      `<select class="ui-input rf-select" data-band-tm-colour aria-label="${esc(t('hudChrome.riftForge.band.transmuteColourAria'))}">${this.colourOptionsHtml(pick.option, pick.colour)}</select>` +
      `<span class="rf-max" data-band-tm-fee>${esc(t('hudChrome.riftForge.band.transmuteFee', { fee: n(pick.option.fee) }))}</span>` +
      `<button type="button" class="btn rf-btn" data-band-transmute${this.off(ready)}>${esc(t('hudChrome.riftForge.band.transmuteBtn'))}</button>` +
      '</div></div>'
    );
  }

  private patternShopHtml(patterns: readonly RiftBandPatternOffer[]): string {
    const rows = patterns
      .map(
        (p) =>
          `<div class="rf-line rf-band-pattern"><span class="rf-line-label">${this.deps.iconHtml(ITEMS[p.itemId])}${esc(this.deps.itemName(p.itemId))}` +
          (p.known
            ? ` <span class="rf-hint">${esc(t('hudChrome.riftForge.band.patternKnown'))}</span>`
            : '') +
          `</span><span class="rf-max">${esc(t('hudChrome.riftForge.band.patternPrice', { price: n(p.price) }))}</span>` +
          `<button type="button" class="btn rf-btn" data-band-buy="${p.colour}"${this.off(p.affordable)}>${esc(t('hudChrome.riftForge.band.buyBtn'))}</button></div>`,
      )
      .join('');
    return `<div class="rf-ring rf-band-shop"><div class="rf-band-subheading">${esc(t('hudChrome.riftForge.band.shopHeading'))}</div>${rows}</div>`;
  }

  wire(el: HTMLElement, v: RiftforgedForgeView): void {
    const band = v.band;
    const tip = el.querySelector<HTMLElement>('[data-band-tip]');
    const bandItem = band ? ITEMS[band.itemId] : undefined;
    if (tip && band && bandItem)
      this.deps.attachTooltip(tip, () => this.deps.itemTooltip(bandItem, band.instance));
    const framePick = el.querySelector<HTMLSelectElement>('[data-frame]');
    const previewEl = el.querySelector<HTMLElement>('[data-reframe-preview]');
    const selected = () => v.frames.find((f) => f.slotIndex === Number(framePick?.value));
    const pin = () => {
      const frame = selected();
      if (!frame || !band || !previewEl) return;
      previewEl.innerHTML = this.framePreview(band, frame.instance);
      return {
        frameSlot: frame.slotIndex,
        preview: compareBandFrames(band.instance, frame.instance).preview,
      };
    };
    let confirmation = pin();
    el.querySelector<HTMLButtonElement>('[data-reframe]')?.addEventListener('click', () => {
      if (confirmation) this.deps.sendBand({ op: 'reframe', ...confirmation });
    });
    framePick?.addEventListener('change', () => {
      confirmation = pin();
      const slot = Number(framePick.value);
      this.framePick = Number.isInteger(slot) ? slot : null;
    });
    el.querySelector<HTMLButtonElement>('[data-band-forge]')?.addEventListener('click', () => {
      const pick = el.querySelector<HTMLSelectElement>('[data-frame]');
      const frameSlot = pick ? Number(pick.value) : Number.NaN;
      this.deps.sendBand(
        Number.isInteger(frameSlot) ? { op: 'forge', frameSlot } : { op: 'forge' },
      );
    });
    el.querySelector<HTMLButtonElement>('[data-band-rankup]')?.addEventListener('click', () =>
      this.deps.sendBand({ op: 'rankUp' }),
    );
    el.querySelectorAll<HTMLSelectElement>('[data-band-insert-gem]').forEach((pick) => {
      pick.addEventListener('change', () => {
        this.insertPicks.set(Number(pick.dataset.bandInsertGem), pick.value);
      });
    });
    el.querySelectorAll<HTMLButtonElement>('[data-band-insert]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const socket = Number(btn.dataset.bandInsert);
        const pick = el.querySelector<HTMLSelectElement>(`[data-band-insert-gem="${socket}"]`);
        if (pick?.value) this.deps.sendBand({ op: 'insert', socket, gemId: pick.value });
      });
    });
    el.querySelectorAll<HTMLButtonElement>('[data-band-remove]').forEach((btn) => {
      btn.addEventListener('click', () =>
        this.deps.sendBand({ op: 'remove', socket: Number(btn.dataset.bandRemove) }),
      );
    });
    el.querySelectorAll<HTMLButtonElement>('[data-band-buy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const colour = v.patterns.find((p) => p.colour === btn.dataset.bandBuy)?.colour;
        if (colour) this.deps.sendBand({ op: 'buyPattern', colour });
      });
    });
    this.wireTransmute(el, v.transmutes);
  }

  /** The transmute pickers: a gem change repaints the colour list and fee in
   *  place (no whole re-render, so focus stays on the picker; the header's
   *  one in-place write exception). */
  private wireTransmute(el: HTMLElement, options: readonly RiftBandTransmuteOption[]): void {
    const gemPick = el.querySelector<HTMLSelectElement>('[data-band-tm-gem]');
    const colourPick = el.querySelector<HTMLSelectElement>('[data-band-tm-colour]');
    const fee = el.querySelector<HTMLElement>('[data-band-tm-fee]');
    const btn = el.querySelector<HTMLButtonElement>('[data-band-transmute]');
    if (!gemPick || !colourPick || !btn) return;
    const current = () => options.find((o) => o.gem.id === gemPick.value);
    const sync = () => {
      const option = current();
      const target = option?.targets.find((tg) => tg.colour === colourPick.value);
      btn.disabled = this.deps.busy() || !option?.affordable || !target?.known;
      this.transmutePick = option ? { gemId: option.gem.id, colour: colourPick.value } : null;
    };
    gemPick.addEventListener('change', () => {
      const option = current();
      if (!option) return;
      this.transmutePick = { gemId: option.gem.id, colour: '' };
      const pick = this.resolveTransmutePick(options);
      colourPick.innerHTML = this.colourOptionsHtml(option, pick?.colour ?? null);
      if (fee) fee.textContent = t('hudChrome.riftForge.band.transmuteFee', { fee: n(option.fee) });
      sync();
    });
    colourPick.addEventListener('change', sync);
    btn.addEventListener('click', () => {
      const option = current();
      const target = option?.targets.find((tg) => tg.colour === colourPick.value);
      if (option && target)
        this.deps.sendBand({ op: 'transmute', gemId: option.gem.id, colour: target.colour });
    });
  }
}
