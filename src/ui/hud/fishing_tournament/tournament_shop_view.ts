// The Tournament Master's shop window, pure view core: which rewards each shelf
// shows and in what state, from the board (sim/fishing_tournament/board.ts) and
// the account's worn rod skin. DOM-free and i18n-free (UI_PURE_CORES); the
// painter (tournament_shop_window.ts) resolves every label.
//
// Whether a buy may go through is the SERVER's call (tokens, the Tournament
// Master in range, once-per-account); this only mirrors it so a button the
// server would refuse is never offered live.

import {
  TOURNAMENT_SHOP,
  type TournamentShopRow,
  type TournamentShopShelf,
} from '../../../sim/content/fishing_tournament';
import type { FishingTournamentBoard } from '../../../sim/fishing_tournament/board';

export const TOURNAMENT_SHOP_SHELVES: readonly TournamentShopShelf[] = ['rods', 'goods', 'skins'];

export interface TournamentShopOffer {
  row: TournamentShopRow;
  /** A once-per-account reward the account already bought. */
  owned: boolean;
  affordable: boolean;
  /** The Buy button is live: in reach of the master, not owned, affordable. */
  buyable: boolean;
  /** A rod skin the account wears now. */
  worn: boolean;
  /** This offer's Buy is armed: the next press spends the tokens. */
  armed: boolean;
}

export interface TournamentShopShelfView {
  shelf: TournamentShopShelf;
  offers: TournamentShopOffer[];
}

export type TournamentShopReach = 'here' | 'away' | 'offline';

export interface TournamentShopView {
  /** The viewer's tokens; null off the realm. */
  tokens: number | null;
  /** 'here': by a Tournament Master; 'away': on the realm, elsewhere; 'offline':
   *  no realm (tokens live only there). */
  reach: TournamentShopReach;
  shelves: TournamentShopShelfView[];
}

export function buildTournamentShopView(
  board: FishingTournamentBoard,
  wornRodSkin: string | null,
  armedId: string | null,
): TournamentShopView {
  const tokens = board.self ? board.self.tokens : null;
  const reach: TournamentShopReach = !board.shop ? 'offline' : board.shop.canShop ? 'here' : 'away';
  const owned = new Set(board.shop?.owned ?? []);
  const shelves = TOURNAMENT_SHOP_SHELVES.map((shelf) => ({
    shelf,
    offers: TOURNAMENT_SHOP.filter((row) => row.shelf === shelf).map((row) => {
      const have = row.oncePerAccount === true && owned.has(row.id);
      const affordable = tokens !== null && tokens >= row.tokens;
      const buyable = reach === 'here' && !have && affordable;
      return {
        row,
        owned: have,
        affordable,
        buyable,
        worn: row.kind === 'rodSkin' && have && wornRodSkin === row.rodSkin,
        armed: buyable && armedId === row.id,
      };
    }),
  }));
  return { tokens, reach, shelves };
}
