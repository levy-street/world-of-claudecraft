// The Rift Forge window: the Riftwright's service (upgrade / socket a
// Riftbound band) as a thin cold painter over rift_forge_view.ts. Opened by
// the sim's riftForge interaction event, never a menu button: the forge lives
// in the world (the guild board / bank shape), and the sim refuses every forge
// command away from the NPC (src/sim/rift/forge_gate.ts), so the window only
// ever shows what the player can actually do from where they stand.
//
// Every action crosses the IWorld seam and AWAITS its outcome: the offline Sim
// answers with the RiftForgeResult itself, the online mirror with the
// commandOutcome ack (false when the realm closed the forge or the sim
// refused). The window re-renders on every outcome and on every
// riftForgeResult event the Hud forwards (onResult), turning the structured
// reason into its localized status line; a refusal is never silent.
//
// The Riftforged Band section (docs/design/riftforged-band.md) sits above the
// legacy rows: forge the band, insert / remove gems, rank up, transmute gems,
// and the Riftwright's pattern shop. Its markup, wiring and remembered picks
// live in riftforged_band_section.ts, which this window composes; requests go
// through IWorld.riftBandForge and the verdicts arrive as the
// riftBandForgeResult event (onBandResult), with the same busy contract.
//
// Cold painter contract (src/ui/CLAUDE.md): no layout reads, no driver of its
// own; the row list rebuilds whole on render and rewires its buttons. The Hud
// repaints this window on every inventory update, so render() carries the
// keyboard focus across the rebuild (the picker or button that had it is
// focused again) and the band section repaints the player's picks.

import type { RiftGemId } from '../../../sim/content/rift/items';
import { ITEMS } from '../../../sim/data';
import { RIFT_GEM_RATING, RIFT_GEM_RATING_STAT } from '../../../sim/rift/band_ladder';
import { BEZEL_CLASP_ITEM_ID, RELEASING_SIGIL_ITEM_ID } from '../../../sim/rift/riftforged_band';
import type {
  RiftBandForgeOp,
  RiftBandForgeReason,
  RiftBandForgeRequest,
  RiftBandForgeResult,
} from '../../../sim/rift/riftforged_forge_types';
import type { ItemDef, ItemInstancePayload, SimEvent } from '../../../sim/types';
import type { IWorld } from '../../../world_api';
import { markDialogRoot } from '../../dialog_root';
import { npcGreeting } from '../../entity_display_core';
import { itemDisplayName } from '../../entity_i18n';
import { esc } from '../../esc';
import { focusedWithin, restoreFirstEnabled } from '../../focus_restore';
import { formatNumber, type TranslationKey, t } from '../../i18n';
import { iconDataUrl } from '../../icons';
import { compareStatLabelKey } from '../../item_affix_tooltip';
import { itemNameColor } from '../../item_name_color';
import { lootQualityAriaName, lootQualityBadgeHtml } from '../../loot_quality_view';
import type { ItemWithIcon } from '../../rift_band_art';
import { svgIcon } from '../../ui_icons';
import { buildRiftForgeView, type RiftForgeRingRow } from './rift_forge_view';
import { RiftforgedBandSection } from './riftforged_band_section';
import { buildRiftforgedForgeView } from './riftforged_forge_view';

export interface RiftForgeWindowDeps {
  root(): HTMLElement;
  world(): IWorld;
  closeOthers(): void;
  captureFocus(): HTMLElement | null;
  restoreFocus(target: HTMLElement | null): void;
  onVisibilityChange?(): void;
  /** The shared item tooltip (the PainterHostPresentation pair), so a band's
   *  hover shows the same rift lines the bags show. */
  itemTooltip(item: ItemDef, instance?: ItemInstancePayload): string;
  attachTooltip(el: HTMLElement, html: () => string): void;
}

type ForgeResultEvent = Extract<SimEvent, { type: 'riftForgeResult' }>;
type ForgeReason = NonNullable<ForgeResultEvent['reason']>;

const REASON_KEYS: Record<ForgeReason, TranslationKey> = {
  not_found: 'hudChrome.riftForge.reason.notFound',
  not_rift_gear: 'hudChrome.riftForge.reason.notRiftGear',
  max_upgrade: 'hudChrome.riftForge.reason.maxUpgrade',
  insufficient_essence: 'hudChrome.riftForge.reason.insufficientEssence',
  invalid_gem: 'hudChrome.riftForge.reason.invalidGem',
  dead: 'hudChrome.riftForge.reason.dead',
  too_far: 'hudChrome.riftForge.reason.tooFar',
};

const ACTION_DONE_KEYS: Record<ForgeResultEvent['action'], TranslationKey> = {
  upgrade: 'hudChrome.riftForge.done.upgrade',
  socket: 'hudChrome.riftForge.done.socket',
};

type BandResultEvent = Extract<SimEvent, { type: 'riftBandForgeResult' }>;

/** Every Riftforged Band refusal reason (riftforged_forge_types.ts). dead,
 *  too far and short of essence share the legacy rows' wording. */
const BAND_REASON_KEYS: Record<RiftBandForgeReason, TranslationKey> = {
  dead: 'hudChrome.riftForge.reason.dead',
  too_far: 'hudChrome.riftForge.reason.tooFar',
  not_found: 'hudChrome.riftForge.band.reason.notFound',
  invalid: 'hudChrome.riftForge.band.reason.invalid',
  no_band: 'hudChrome.riftForge.band.reason.noBand',
  has_band: 'hudChrome.riftForge.band.reason.hasBand',
  no_core: 'hudChrome.riftForge.band.reason.noCore',
  no_frame: 'hudChrome.riftForge.band.reason.noFrame',
  socket_full: 'hudChrome.riftForge.band.reason.socketFull',
  socket_empty: 'hudChrome.riftForge.band.reason.socketEmpty',
  wrong_socket: 'hudChrome.riftForge.band.reason.wrongSocket',
  gem_rank_cap: 'hudChrome.riftForge.band.reason.gemRankCap',
  no_gem: 'hudChrome.riftForge.band.reason.noGem',
  no_clasp: 'hudChrome.riftForge.band.reason.noClasp',
  no_sigil: 'hudChrome.riftForge.band.reason.noSigil',
  no_setting: 'hudChrome.riftForge.band.reason.noSetting',
  max_rank: 'hudChrome.riftForge.band.reason.maxRank',
  insufficient_essence: 'hudChrome.riftForge.reason.insufficientEssence',
  bad_transmute: 'hudChrome.riftForge.band.reason.badTransmute',
  pattern_unknown: 'hudChrome.riftForge.band.reason.patternUnknown',
  bags_full: 'hudChrome.riftForge.band.reason.bagsFull',
};

/** The result fields each done line names; a missing one skips the line
 *  rather than speaking a sentence with a blank in it. */
const BAND_DONE_FIELDS: Record<RiftBandForgeOp, readonly ('gemId' | 'resultItemId' | 'rank')[]> = {
  forge: [],
  reframe: [],
  insert: ['gemId'],
  remove: ['gemId'],
  rankUp: ['rank'],
  transmute: ['gemId', 'resultItemId'],
  buyPattern: ['resultItemId'],
};

const BAND_DONE_KEYS: Record<RiftBandForgeOp, TranslationKey> = {
  forge: 'hudChrome.riftForge.band.done.forge',
  reframe: 'hudChrome.riftForge.band.done.reframe',
  insert: 'hudChrome.riftForge.band.done.insert',
  remove: 'hudChrome.riftForge.band.done.remove',
  rankUp: 'hudChrome.riftForge.band.done.rankUp',
  transmute: 'hudChrome.riftForge.band.done.transmute',
  buyPattern: 'hudChrome.riftForge.band.done.buyPattern',
};

/** The legacy pair's reason (a closed Record, unknown reasons fall back). */
function legacyReasonKey(reason: string | undefined): TranslationKey {
  return reason && Object.hasOwn(REASON_KEYS, reason)
    ? REASON_KEYS[reason as ForgeReason]
    : 'hudChrome.riftForge.refused';
}

/** A band reason off the event or the offline answer (typed `string` on the
 *  import-free SimEvent union), unknown reasons falling back to "refused". */
function bandReasonKey(reason: string | undefined): TranslationKey {
  return reason && Object.hasOwn(BAND_REASON_KEYS, reason)
    ? BAND_REASON_KEYS[reason as RiftBandForgeReason]
    : 'hudChrome.riftForge.refused';
}

/** The forge outcome any of the three IWorld members answers with. */
type AnyForgeOutcome =
  | ReturnType<IWorld['upgradeRiftItem']>
  | RiftBandForgeResult
  | Promise<boolean>;

const n = (value: number) => formatNumber(value, { maximumFractionDigits: 0 });

/** The Riftwright (content/farshore.ts): the greeting the window quotes. */
const RIFT_FORGE_NPC_ID = 'riftwright_maelis';
/** How long a click may hold the row controls waiting for its result event. */
const BUSY_BACKSTOP_MS = 6000;

/** The data-* attribute that names the focused control inside `el` (a picker
 *  or button the rebuild is about to replace), or null when focus is elsewhere
 *  (focus_restore.ts focusedWithin owns the activeElement narrowing). */
function focusedControlKey(el: HTMLElement): { name: string; value: string } | null {
  const active = focusedWithin(el);
  if (!active || (active.tagName !== 'SELECT' && active.tagName !== 'BUTTON')) return null;
  const attr = [...active.attributes].find((a) => a.name.startsWith('data-'));
  return attr ? { name: attr.name, value: attr.value } : null;
}

/** Focus the rebuilt control carrying the same data-* attribute and value, if
 *  any and not disabled. The value is matched by getAttribute, never
 *  interpolated into a selector (gem ids ride it). */
function restoreControlFocus(el: HTMLElement, key: { name: string; value: string } | null): void {
  if (!key) return;
  const match = [...el.querySelectorAll<HTMLElement>(`[${key.name}]`)].find(
    (node) => node.getAttribute(key.name) === key.value,
  );
  restoreFirstEnabled([match as HTMLSelectElement | HTMLButtonElement | undefined]);
}

export class RiftForgeWindow {
  private openerFocus: HTMLElement | null = null;
  /** The last outcome's localized status line (null = nothing to say). */
  private status: { text: string; error: boolean } | null = null;
  /** Held from a click until its riftForgeResult event lands (online the
   *  ack arrives a broadcast BEFORE the mutated bags do, so releasing on the
   *  ack alone would re-enable a button over stale rows), with a timer
   *  backstop for an event that never comes. The double-spend guard itself is
   *  the disabled attribute this flag paints onto the row controls on every
   *  render: a click on a live button has already dispatched by the time
   *  act() reads the flag. */
  private busy = false;
  private busyTimer: ReturnType<typeof setTimeout> | null = null;
  /** The Riftforged Band section: its markup, wiring and remembered picks. */
  private readonly band: RiftforgedBandSection;

  constructor(private readonly deps: RiftForgeWindowDeps) {
    this.band = new RiftforgedBandSection({
      busy: () => this.busy,
      itemName: (itemId) => this.itemName(itemId),
      iconHtml: (item) => this.iconHtml(item),
      sendBand: (req) => this.sendBand(req),
      itemTooltip: (item, instance) => this.deps.itemTooltip(item, instance),
      attachTooltip: (el, html) => this.deps.attachTooltip(el, html),
    });
  }

  get isOpen(): boolean {
    return this.deps.root().style.display === 'flex';
  }

  open(): void {
    if (this.isOpen) {
      this.render();
      return;
    }
    this.openerFocus = this.deps.captureFocus();
    this.deps.closeOthers();
    this.status = null;
    this.deps.root().style.display = 'flex';
    this.deps.onVisibilityChange?.();
    this.render();
    (this.deps.root().querySelector('[data-close]') as HTMLElement | null)?.focus();
  }

  close(): void {
    const el = this.deps.root();
    this.releaseBusy();
    if (el.style.display !== 'flex') {
      this.openerFocus = null;
      return;
    }
    el.style.display = 'none';
    this.deps.restoreFocus(this.openerFocus);
    this.openerFocus = null;
    this.deps.onVisibilityChange?.();
  }

  /** Re-localize after an in-game language switch (the Hud fan-out). */
  relocalize(): void {
    this.status = null;
    if (this.isOpen) this.render();
  }

  /** A riftForgeResult event for this player: the sim's structured verdict
   *  becomes the status line, and the rows re-read the mutated payload. A
   *  riftBandForgeResult routed through the same Hud case goes to
   *  onBandResult. */
  onResult(ev: ForgeResultEvent | BandResultEvent): void {
    if (ev.type === 'riftBandForgeResult') {
      this.onBandResult(ev);
      return;
    }
    this.releaseBusy();
    if (!this.isOpen) return;
    const item = ITEMS[ev.itemId];
    const name = item ? itemDisplayName(item) : ev.itemId;
    // A socket on a full band destroyed the oldest gem: the status says which.
    const replaced = ev.replacedGem ? ITEMS[ev.replacedGem] : undefined;
    this.status = !ev.ok
      ? { text: t(legacyReasonKey(ev.reason ?? undefined)), error: true }
      : replaced
        ? {
            text: t('hudChrome.riftForge.done.socketReplaced', {
              name,
              gem: itemDisplayName(replaced),
            }),
            error: false,
          }
        : { text: t(ACTION_DONE_KEYS[ev.action], { name }), error: false };
    this.render();
  }

  /** A riftBandForgeResult event for this player (rift/riftforged_forge.ts):
   *  the reason or the done line becomes the status, and the band section
   *  re-reads the mutated bags. */
  onBandResult(ev: BandResultEvent): void {
    this.releaseBusy();
    if (!this.isOpen) return;
    if (!ev.ok) {
      this.status = { text: t(bandReasonKey(ev.reason)), error: true };
    } else if (BAND_DONE_FIELDS[ev.op].some((field) => !ev[field])) {
      // A done event missing a field its sentence names: say nothing rather
      // than a line with a blank in it (the re-read rows still show the change).
      this.status = null;
    } else {
      this.status = {
        text: t(BAND_DONE_KEYS[ev.op], {
          gem: ev.gemId ? this.itemName(ev.gemId) : '',
          result: ev.resultItemId ? this.itemName(ev.resultItemId) : '',
          name: ev.resultItemId ? this.itemName(ev.resultItemId) : '',
          rank: ev.rank ?? '',
        }),
        error: false,
      };
    }
    this.render();
  }

  private releaseBusy(): void {
    this.busy = false;
    if (this.busyTimer !== null) clearTimeout(this.busyTimer);
    this.busyTimer = null;
  }

  render(): void {
    const el = this.deps.root();
    const world = this.deps.world();
    markDialogRoot(el, { labelledBy: 'rift-forge-title' });
    const view = buildRiftForgeView({
      inventory: world.inventory,
      equipment: world.equipment,
      equipmentInstances: world.equipmentInstances,
    });
    const gems = view.gems
      .filter((g) => g.count > 0)
      .map(
        (g) =>
          `<span class="rf-currency">${this.iconHtml(ITEMS[g.id])}${esc(
            t('hudChrome.riftForge.currency', { name: this.itemName(g.id), count: n(g.count) }),
          )}</span>`,
      )
      .join('');
    const essence = `<span class="rf-currency">${this.iconHtml(ITEMS.rift_essence)}${esc(
      t('hudChrome.riftForge.currency', {
        name: this.itemName('rift_essence'),
        count: n(view.essence),
      }),
    )}</span>`;
    const crafting = world.craftingIdentity;
    const bandView = buildRiftforgedForgeView({
      inventory: world.inventory,
      equipment: world.equipment,
      equipmentInstances: world.equipmentInstances,
      highestBandRank: crafting?.highestBandRank,
      questsDone: world.questsDone,
      bandLost: crafting?.bandLost,
      bandRecoveryReady: crafting?.bandRecoveryReady,
      knownRecipes: crafting?.synced ? crafting.knownRecipes : null,
    });
    // The legacy rows keep their own card list below the band section; their
    // old empty line (which promised a first-clear band mint) is retired, the
    // band section now being what a band-less player reads.
    const legacy = view.rings.length
      ? `<div class="rf-band-subheading">${esc(t('hudChrome.riftForge.subtitle'))}</div>${view.rings.map((r, i) => this.rowHtml(r, i)).join('')}`
      : '';
    const rows = this.band.html(bandView) + legacy;
    const consumables = [BEZEL_CLASP_ITEM_ID, RELEASING_SIGIL_ITEM_ID]
      .map(
        (id) =>
          `<span class="rf-currency">${this.iconHtml(ITEMS[id])}${esc(
            t('hudChrome.riftForge.currency', {
              name: this.itemName(id),
              count: n(id === BEZEL_CLASP_ITEM_ID ? bandView.clasps : bandView.sigils),
            }),
          )}</span>`,
      )
      .join('');
    const status = this.status
      ? `<div class="rf-status${this.status.error ? ' rf-status-error' : ''}" role="${this.status.error ? 'alert' : 'status'}">${esc(this.status.text)}</div>`
      : '<div class="rf-status" role="status"></div>';
    // The Riftwright's own greeting: the interact path opens this window
    // instead of the gossip dialog, so the line is spoken here.
    const greeting = `<div class="rf-greeting">${esc(
      npcGreeting(RIFT_FORGE_NPC_ID, world.cfg.playerClass, world.player.name),
    )}</div>`;
    const focusKey = focusedControlKey(el);
    // Keep the scrolling region mounted across inventory and command updates.
    // Replacing its contents leaves scrolling to the browser without layout reads.
    if (!el.querySelector('.rf-body')) {
      el.innerHTML =
        '<div class="panel-title"></div><div class="rf-wallet"></div>' +
        '<div class="rf-body window-fill" role="region" aria-labelledby="rift-forge-title"></div>' +
        '<div class="rf-status"></div>';
    }
    el.querySelector('.panel-title')!.innerHTML =
      `<span id="rift-forge-title">${esc(t('hudChrome.riftForge.title'))} </span>` +
      `<button type="button" class="x-btn" data-close aria-label="${esc(t('hudChrome.leaderboard.close'))}">${svgIcon('close')}</button>`;
    el.querySelector('.rf-wallet')!.innerHTML = essence + consumables + gems;
    el.querySelector('.rf-body')!.innerHTML = greeting + rows;
    el.querySelector('.rf-status')!.outerHTML = status;
    el.querySelector('[data-close]')?.addEventListener('click', () => this.close());
    this.wire(el, view.rings);
    this.band.wire(el, bandView);
    restoreControlFocus(el, focusKey);
  }

  // ---------------------------------------------------------------------

  private itemName(itemId: string): string {
    const item = ITEMS[itemId];
    return item ? itemDisplayName(item) : itemId;
  }

  private iconHtml(item: ItemWithIcon | undefined): string {
    if (!item) return '';
    return `<img class="rf-icon" src="${iconDataUrl('item', item.iconId ?? item.id)}" alt="" />`;
  }

  /** A gem's picker label: its name and the rating line its colour grants. */
  private gemOptionLabel(gemId: RiftGemId): string {
    const stat = RIFT_GEM_RATING_STAT[gemId];
    return t('hudChrome.riftForge.gemOption', {
      name: this.itemName(gemId),
      bonus: t('itemUi.tooltip.stat', {
        value: n(RIFT_GEM_RATING),
        stat: t(compareStatLabelKey(stat) as TranslationKey),
      }),
    });
  }

  private rowHtml(r: RiftForgeRingRow, index: number): string {
    const item = ITEMS[r.itemId];
    const name = lootQualityAriaName(item ? itemDisplayName(item) : r.itemId, r.instance);
    const color = item ? ` style="color:${itemNameColor(item)}"` : '';
    const tier = esc(t('hudChrome.itemTooltip.riftTier', { tier: r.tier }));
    const gemsNow = r.gems.length
      ? r.gems.map((g) => this.iconHtml(ITEMS[g])).join('')
      : esc(t('hudChrome.riftForge.socketsNone'));
    const head =
      `<div class="rf-ring-head"><span class="rf-ring-name" data-ring-tip="${index}"${color}>${this.iconHtml(item)}${lootQualityBadgeHtml(r.instance)}${esc(name)}</span>` +
      `<span class="rf-ring-tier">${tier}</span></div>`;
    if (r.worn) {
      return `<div class="rf-ring rf-ring-worn">${head}<div class="rf-hint">${esc(t('hudChrome.riftForge.wornHint'))}</div></div>`;
    }
    // The ladder line: the band's item level now, and what the next essence
    // step buys (band_ladder.ts prices the copy; the sim quotes the cost).
    const levelLabel =
      esc(t('hudChrome.options.itemLevelLine', { level: n(r.itemLevel) })) +
      ` <span class="rf-ladder">${esc(
        t('hudChrome.itemTooltip.riftUpgrade', {
          level: n(r.upgradeLevel),
          max: n(r.maxUpgradeLevel),
        }),
      )}</span>`;
    const off = (ok: boolean) => (ok && !this.busy ? '' : ' disabled');
    const upgradeBtn =
      r.nextUpgradeCost === null || r.nextItemLevel === null
        ? `<span class="rf-max">${esc(t('hudChrome.riftForge.upgradeMax'))}</span>`
        : `<button type="button" class="btn rf-btn" data-upgrade="${index}"${off(r.canUpgrade)}>${esc(
            t('hudChrome.riftForge.upgradeBtn', {
              level: n(r.nextItemLevel),
              cost: n(r.nextUpgradeCost),
            }),
          )}</button>`;
    const socketsLabel = esc(
      t('hudChrome.itemTooltip.riftSockets', { used: n(r.gems.length), total: n(r.gemSlots) }),
    );
    const gemOptions = r.socketable
      .map((g) => `<option value="${esc(g)}">${esc(this.gemOptionLabel(g))}</option>`)
      .join('');
    // Sockets are replaceable: a full band still takes a gem, in place of its
    // oldest, and the hint says which one goes before the click.
    const socketControls =
      r.socketable.length === 0
        ? `<span class="rf-max">${esc(t('hudChrome.riftForge.noGems'))}</span>`
        : `<select class="rf-select" data-gem="${index}" aria-label="${esc(t('hudChrome.riftForge.gemPickAria'))}">${gemOptions}</select>` +
          `<button type="button" class="btn rf-btn" data-socket="${index}"${off(true)}>${esc(t('hudChrome.riftForge.socketBtn'))}</button>`;
    const replaceHint = r.replaces
      ? `<div class="rf-hint">${esc(
          t('hudChrome.riftForge.socketReplaceHint', { gem: this.itemName(r.replaces) }),
        )}</div>`
      : '';
    const socketLine = `<div class="rf-line"><span class="rf-line-label">${socketsLabel} <span class="rf-gems">${gemsNow}</span></span>${socketControls}</div>${replaceHint}`;
    const upgradeLine = `<div class="rf-line"><span class="rf-line-label">${levelLabel}</span>${upgradeBtn}</div>`;
    return `<div class="rf-ring">${head}${upgradeLine}${socketLine}</div>`;
  }

  private wire(el: HTMLElement, rings: RiftForgeRingRow[]): void {
    const ringAt = (raw: string | undefined) => rings[Number(raw)];
    el.querySelectorAll<HTMLElement>('[data-ring-tip]').forEach((span) => {
      const r = ringAt(span.dataset.ringTip);
      const item = r ? ITEMS[r.itemId] : undefined;
      if (r && item) this.deps.attachTooltip(span, () => this.deps.itemTooltip(item, r.instance));
    });
    el.querySelectorAll<HTMLButtonElement>('[data-upgrade]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const r = ringAt(btn.dataset.upgrade);
        if (r?.source.kind === 'bag')
          void this.act(
            this.deps.world().upgradeRiftItem(r.itemId, { slotIndex: r.source.slotIndex }),
            legacyReasonKey,
          );
      });
    });
    el.querySelectorAll<HTMLButtonElement>('[data-socket]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const r = ringAt(btn.dataset.socket);
        const pick = el.querySelector<HTMLSelectElement>(`[data-gem="${btn.dataset.socket}"]`);
        if (r?.source.kind === 'bag' && pick)
          void this.act(
            this.deps.world().socketRiftGem(r.itemId, pick.value as RiftGemId, {
              slotIndex: r.source.slotIndex,
            }),
            legacyReasonKey,
          );
      });
    });
  }

  private sendBand(req: RiftBandForgeRequest): void {
    void this.act(this.deps.world().riftBandForge(req), bandReasonKey);
  }

  /** Await one forge outcome. A `false` ack with no event behind it (the
   *  realm closed the forge, or the ack timed out) still gets a visible line:
   *  the doc's "never pure silence" rule for this pair. A truthy outcome keeps
   *  the controls held until onResult re-reads the mutated payload. */
  private async act(
    outcome: AnyForgeOutcome,
    reasonKey: (reason: string | undefined) => TranslationKey,
  ): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.busyTimer = setTimeout(() => {
      this.releaseBusy();
      if (this.isOpen) this.render();
    }, BUSY_BACKSTOP_MS);
    if (this.isOpen) this.render();
    let result: Awaited<typeof outcome> | false = false;
    try {
      result = await outcome;
    } catch {
      result = false;
    }
    if (result === false) {
      this.releaseBusy();
      this.status = { text: t('hudChrome.riftForge.refused'), error: true };
    } else if (typeof result === 'object' && result.ok === false) {
      // The offline Sim answers a refusal synchronously, and the returned-only
      // reasons (too_far, dead) never arrive as an event: release here and
      // speak the reason, or the row would sit disabled until the backstop.
      this.releaseBusy();
      this.status = { text: t(reasonKey(result.reason)), error: true };
    }
    if (this.isOpen) this.render();
  }
}
