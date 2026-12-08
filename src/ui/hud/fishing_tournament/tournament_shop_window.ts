// The Tournament Master's shop window: Hollis Reedwater's "Tournament rewards"
// gossip row opens it. A thin cold painter over tournament_shop_view.ts on the
// vendor window family's tiles (.vendor-goods-grid, .vendor-item, .vi-*), with
// the rod skins as picture cards (their Blender card art) so a player sees the
// look before spending 25 tokens on it.
//
// Every read and write crosses IWorld: the board (REST online, empty offline)
// and buyFishingTournamentReward / changeRodSkin. Buying is two presses: the
// first arms the offer ("Confirm: 25 tokens"), the second spends, because a
// token purchase is never refunded. Every answer becomes the status line; a
// refusal is never silent. The shared purse (fishing_tournament_purse.ts) is
// told every balance this window learns, so the Currencies tab agrees.

import {
  type RodSkinId,
  type TournamentShopShelf,
  tournamentShopRow,
} from '../../../sim/content/fishing_tournament';
import { ITEMS } from '../../../sim/data';
import {
  EMPTY_TOURNAMENT_BOARD,
  type FishingTournamentBoard,
} from '../../../sim/fishing_tournament/board';
import type { ItemDef } from '../../../sim/types';
import type { IWorld } from '../../../world_api';
import { userFacingApiError } from '../../api_error_i18n';
import { tournamentTokenIconHtml } from '../../currency_art';
import { markDialogRoot } from '../../dialog_root';
import { itemDisplayName } from '../../entity_i18n';
import { esc } from '../../esc';
import { tournamentPurse } from '../../fishing_tournament_purse';
import { rodSkinArt, rodSkinDescription, rodSkinName } from '../../fishing_tournament_rod_skins';
import { focusedWithin, restoreFirstEnabled } from '../../focus_restore';
import { formatNumber, type TranslationKey, t } from '../../i18n';
import { itemNameColor } from '../../item_name_color';
import { svgIcon } from '../../ui_icons';
import { buildTournamentShopView, type TournamentShopOffer } from './tournament_shop_view';

export interface TournamentShopWindowDeps {
  root(): HTMLElement;
  world(): IWorld;
  closeOthers(): void;
  captureFocus(): HTMLElement | null;
  restoreFocus(target: HTMLElement | null): void;
  onVisibilityChange?(): void;
  hideTooltip(): void;
  itemIcon(item: ItemDef): string;
  itemTooltip(item: ItemDef): string;
  attachTooltip(el: HTMLElement, html: () => string): void;
}

const SHELF_KEYS: Record<TournamentShopShelf, TranslationKey> = {
  rods: 'hudChrome.fishingTournament.shelfRods',
  goods: 'hudChrome.fishingTournament.shelfGoods',
  skins: 'hudChrome.fishingTournament.shelfSkins',
};

const int = (n: number): string => formatNumber(n, { maximumFractionDigits: 0 });

export class TournamentShopWindow {
  private openerFocus: HTMLElement | null = null;
  private board: FishingTournamentBoard = EMPTY_TOURNAMENT_BOARD;
  private armed: string | null = null;
  private busy = false;
  private status: { text: string; error: boolean } | null = null;
  /** Bumped per open, so a board read from a closed session never paints. */
  private seq = 0;

  constructor(private readonly deps: TournamentShopWindowDeps) {}

  get isOpen(): boolean {
    return this.deps.root().style.display === 'flex';
  }

  open(): void {
    if (!this.isOpen) {
      this.openerFocus = this.deps.captureFocus();
      this.deps.closeOthers();
      this.deps.root().style.display = 'flex';
      this.deps.onVisibilityChange?.();
    }
    this.armed = null;
    this.status = null;
    this.render();
    (this.deps.root().querySelector('[data-close]') as HTMLElement | null)?.focus();
    void this.reload();
  }

  close(): void {
    const el = this.deps.root();
    this.seq++;
    this.armed = null;
    if (el.style.display !== 'flex') {
      this.openerFocus = null;
      return;
    }
    el.style.display = 'none';
    this.deps.hideTooltip();
    this.deps.restoreFocus(this.openerFocus);
    this.openerFocus = null;
    this.deps.onVisibilityChange?.();
  }

  relocalize(): void {
    if (this.isOpen) this.render();
  }

  /** Read the board again (the balance, the reach, what the account owns). */
  private async reload(): Promise<void> {
    const seq = ++this.seq;
    const board = await this.deps.world().fishingTournamentBoard();
    if (seq !== this.seq || !this.isOpen) return;
    this.board = board;
    tournamentPurse.noteBoard(board);
    this.render();
  }

  render(): void {
    const el = this.deps.root();
    const world = this.deps.world();
    const view = buildTournamentShopView(this.board, world.player?.rodSkinId ?? null, this.armed);
    const focused = focusedWithin(el);
    const focusKey = focused?.dataset.focusKey ?? null;
    this.deps.hideTooltip();
    markDialogRoot(el, { labelledBy: 'ft-shop-title' });
    const purse =
      view.tokens === null
        ? ''
        : `<div class="vendor-section-title ft-shop-purse">${tournamentTokenIconHtml()}${esc(
            t('hudChrome.fishingTournament.yourTokens', { count: int(view.tokens) }),
          )}</div>`;
    const hintKey: TranslationKey =
      view.reach === 'here'
        ? 'hudChrome.fishingTournament.shopMail'
        : view.reach === 'away'
          ? 'hudChrome.fishingTournament.shopVisit'
          : 'hudChrome.fishingTournament.shopRealmOnly';
    const status = this.status
      ? `<div class="ft-shop-status${this.status.error ? ' is-error' : ''}" role="${this.status.error ? 'alert' : 'status'}">${esc(this.status.text)}</div>`
      : '<div class="ft-shop-status" role="status"></div>';
    el.innerHTML =
      `<div class="panel-title ui-win-head"><span class="ui-win-title" id="ft-shop-title">${esc(t('hudChrome.fishingTournament.shopTitle'))}</span>` +
      `<button type="button" class="x-btn ui-x-btn" data-close data-focus-key="close" aria-label="${esc(t('itemUi.vendor.close'))}">${svgIcon('close')}</button></div>` +
      purse +
      `<p class="ft-shop-hint">${esc(t(hintKey))}</p>` +
      status +
      `<div class="ft-shop-body window-fill">${view.shelves
        .map(
          (shelf) =>
            `<section class="ft-shop-shelf"><h3 class="vendor-section-title">${esc(t(SHELF_KEYS[shelf.shelf]))}</h3>` +
            (shelf.shelf === 'skins'
              ? `<p class="ft-shop-hint">${esc(t('hudChrome.fishingTournament.skinsNote'))}</p><div class="ft-skin-grid">${shelf.offers.map((o) => this.skinHtml(o)).join('')}</div>`
              : `<div class="vendor-goods-grid">${shelf.offers.map((o) => this.itemHtml(o)).join('')}</div>`) +
            '</section>',
        )
        .join('')}</div>`;
    el.querySelector('[data-close]')?.addEventListener('click', () => this.close());
    for (const button of el.querySelectorAll<HTMLButtonElement>('[data-ft-buy]')) {
      button.addEventListener('click', () => void this.press(button.dataset.ftBuy ?? ''));
    }
    for (const button of el.querySelectorAll<HTMLButtonElement>('[data-ft-wear]')) {
      button.addEventListener('click', () => void this.wear(button.dataset.ftWear ?? ''));
    }
    for (const tile of el.querySelectorAll<HTMLElement>('[data-ft-item]')) {
      const item = ITEMS[tile.dataset.ftItem ?? ''];
      if (item) this.deps.attachTooltip(tile, () => this.deps.itemTooltip(item));
    }
    if (focusKey) {
      const keyed = [...el.querySelectorAll<HTMLElement>('[data-focus-key]')];
      restoreFirstEnabled([
        keyed.find((b) => b.dataset.focusKey === focusKey),
        keyed.find((b) => b.dataset.focusKey === 'close'),
      ]);
    }
  }

  private priceHtml(o: TournamentShopOffer): string {
    const text = o.owned
      ? t('hudChrome.fishingTournament.shopOwned')
      : t('hudChrome.fishingTournament.shopPrice', { count: int(o.row.tokens) });
    return `<span class="vi-price ui-money${o.owned || o.affordable ? '' : ' unaffordable'}">${o.owned ? '' : tournamentTokenIconHtml()}${esc(text)}</span>`;
  }

  private buyButton(o: TournamentShopOffer, name: string): string {
    if (o.owned) return '';
    const label = o.armed
      ? t('hudChrome.fishingTournament.shopConfirm', { count: int(o.row.tokens) })
      : t('hudChrome.fishingTournament.shopBuy');
    return (
      `<button type="button" class="ui-btn ui-btn--plate ft-shop-buy${o.armed ? ' is-armed' : ''}" data-ft-buy="${esc(o.row.id)}" data-focus-key="buy:${esc(o.row.id)}"` +
      `${o.buyable && !this.busy ? '' : ' disabled'} aria-label="${esc(t('hudChrome.fishingTournament.shopBuyAria', { item: name, count: int(o.row.tokens) }))}">${esc(label)}</button>`
    );
  }

  private itemHtml(o: TournamentShopOffer): string {
    if (o.row.kind !== 'item') return '';
    const item = ITEMS[o.row.itemId];
    if (!item) return '';
    const name = itemDisplayName(item);
    return (
      `<div class="vendor-item ui-card ft-shop-item" data-ft-item="${esc(item.id)}">` +
      `<span class="ui-socket ui-socket--bag">${this.deps.itemIcon(item)}</span>` +
      `<span class="vi-name" style="color:${itemNameColor(item)}">${esc(name)}</span>` +
      this.priceHtml(o) +
      this.buyButton(o, name) +
      '</div>'
    );
  }

  private skinHtml(o: TournamentShopOffer): string {
    if (o.row.kind !== 'rodSkin') return '';
    const id: RodSkinId = o.row.rodSkin;
    const name = rodSkinName(id);
    const wear = o.owned
      ? `<button type="button" class="ui-btn ui-btn--gold ft-shop-wear" data-ft-wear="${o.worn ? '' : esc(id)}" data-focus-key="wear:${esc(id)}"${this.busy ? ' disabled' : ''}>${esc(t(o.worn ? 'hudChrome.cosmetics.takeOff' : 'hudChrome.cosmetics.wear'))}</button>`
      : '';
    return (
      `<article class="ft-skin ui-card${o.owned ? ' owned' : ''}${o.worn ? ' worn' : ''}" aria-label="${esc(name)}">` +
      `<div class="ft-skin-art" aria-hidden="true"><img src="${esc(rodSkinArt(id))}" alt="" loading="lazy" decoding="async"></div>` +
      `<h4 class="ft-skin-name">${esc(name)}</h4>` +
      `<p class="ft-skin-desc">${esc(rodSkinDescription(id))}</p>` +
      `<div class="ft-skin-foot">${this.priceHtml(o)}${this.buyButton(o, name)}${wear}</div>` +
      '</article>'
    );
  }

  /** First press arms the offer; the second spends the tokens. */
  private async press(rewardId: string): Promise<void> {
    if (this.busy || !rewardId) return;
    if (this.armed !== rewardId) {
      this.armed = rewardId;
      this.status = null;
      this.render();
      return;
    }
    this.armed = null;
    this.busy = true;
    this.render();
    const result = await this.deps.world().buyFishingTournamentReward(rewardId);
    this.busy = false;
    if (!this.isOpen) return;
    const row = tournamentShopRow(rewardId);
    if (result.ok) {
      tournamentPurse.noteBought(result.tokens, rewardId, row?.oncePerAccount === true);
      this.status = {
        text: t(
          row?.kind === 'rodSkin'
            ? 'hudChrome.fishingTournament.shopBoughtSkin'
            : 'hudChrome.fishingTournament.shopBought',
        ),
        error: false,
      };
    } else {
      this.status = { text: userFacingApiError({ code: result.code }), error: true };
    }
    this.render();
    await this.reload();
  }

  /** Wear a bought rod skin ('' takes the worn one off). */
  private async wear(skinId: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.render();
    const result = await this.deps.world().changeRodSkin(skinId === '' ? null : skinId);
    this.busy = false;
    if (!this.isOpen) return;
    this.status = result.ok
      ? null
      : { text: userFacingApiError({ code: result.code }), error: true };
    this.render();
  }
}
