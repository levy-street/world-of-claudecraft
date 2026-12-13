import { describe, expect, it, vi } from 'vitest';
import {
  ROD_SKIN_IDS,
  rodSkinRewardId,
  rodSkinsFromRewards,
  TOURNAMENT_SHOP,
} from '../src/sim/content/fishing_tournament';
import {
  EMPTY_TOURNAMENT_BOARD,
  type FishingTournamentBoard,
} from '../src/sim/fishing_tournament/board';
import { type FishingEvent, presentFishingEvent } from '../src/ui/fishing_event_feedback';
import { PURSE_REFRESH_MS, TournamentPurse } from '../src/ui/fishing_tournament_purse';
import { cosmeticsActionFrom } from '../src/ui/hud/cosmetics/cosmetics_cards_view';
import { buildCurrenciesView } from '../src/ui/hud/currencies/currencies_view';
import { buildTournamentShopView } from '../src/ui/hud/fishing_tournament/tournament_shop_view';

const board = (over: Partial<FishingTournamentBoard> = {}): FishingTournamentBoard => ({
  ...EMPTY_TOURNAMENT_BOARD,
  ...over,
});
const self = (tokens: number) => ({ tokens, tokensEarned: tokens, wins: 0 });

describe('the tournament purse', () => {
  it('remembers the balance and the owned rewards a board read carries', () => {
    const purse = new TournamentPurse();
    expect(purse.balance).toBeNull();
    expect(
      purse.noteBoard(
        board({ self: self(31), shop: { canShop: false, owned: ['rod_skin_gilded_reel'] } }),
      ),
    ).toBe(true);
    expect(purse.balance).toBe(31);
    expect(purse.owned).toEqual(['rod_skin_gilded_reel']);
    // The same read again changes nothing a painter shows.
    expect(
      purse.noteBoard(
        board({ self: self(31), shop: { canShop: true, owned: ['rod_skin_gilded_reel'] } }),
      ),
    ).toBe(false);
    // Offline (self null) hides the balance again.
    expect(purse.noteBoard(board())).toBe(true);
    expect(purse.balance).toBeNull();
    expect(purse.owned).toEqual([]);
  });

  it('reads the owned rewards as a set: a reordered read is no change', () => {
    const purse = new TournamentPurse();
    const owned = ['rod_skin_gilded_reel', 'grand_angler'];
    purse.noteBoard(board({ self: self(5), shop: { canShop: false, owned } }));
    expect(
      purse.noteBoard(
        board({ self: self(5), shop: { canShop: false, owned: [...owned].reverse() } }),
      ),
    ).toBe(false);
  });

  it('records a purchase: the new balance, and a once-only reward as owned', () => {
    const purse = new TournamentPurse();
    purse.note(40);
    expect(purse.noteBought(15, 'rod_skin_cogwound_rod', true)).toBe(true);
    expect(purse.balance).toBe(15);
    expect(purse.owned).toEqual(['rod_skin_cogwound_rod']);
    expect(purse.noteBought(13, 'rod_t3', false)).toBe(true);
    expect(purse.owned).toEqual(['rod_skin_cogwound_rod']);
  });

  it('refreshes at most once per window, single flight, and calls back only on a change', async () => {
    const purse = new TournamentPurse();
    const read = vi.fn(() => Promise.resolve(board({ self: self(5) })));
    const onChange = vi.fn();
    purse.refresh({ fishingTournamentBoard: read }, 0, onChange);
    purse.refresh({ fishingTournamentBoard: read }, 10, onChange); // in flight
    await vi.waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    purse.refresh({ fishingTournamentBoard: read }, PURSE_REFRESH_MS - 1, onChange); // fresh
    expect(read).toHaveBeenCalledTimes(1);
    purse.refresh({ fishingTournamentBoard: read }, PURSE_REFRESH_MS, onChange);
    await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(2));
    await Promise.resolve();
    expect(onChange).toHaveBeenCalledTimes(1); // same balance: no repaint
  });

  it('survives a board source that throws or rejects', async () => {
    const purse = new TournamentPurse();
    const onChange = vi.fn();
    purse.refresh(
      {
        fishingTournamentBoard: () => {
          throw new Error('no board');
        },
      },
      0,
      onChange,
    );
    purse.refresh({ fishingTournamentBoard: () => Promise.reject(new Error('x')) }, 1e9, onChange);
    await new Promise((r) => setTimeout(r, 0));
    expect(onChange).not.toHaveBeenCalled();
    expect(purse.balance).toBeNull();
  });
});

describe('the Currencies tab', () => {
  const input = {
    heroicMarks: 0,
    honor: 0,
    lifetimeHonor: 0,
    delveMarks: 0,
    woc: { enabled: false, balance: null, verified: false },
  };
  it('shows tournament tokens after Delve Marks when the purse is known', () => {
    const view = buildCurrenciesView({ ...input, tournamentTokens: 27 });
    expect(view.activities.map((r) => r.id)).toEqual([
      'heroic_mark',
      'honor',
      'delve_mark',
      'tournament_token',
    ]);
    expect(view.activities[3]).toMatchObject({ amount: 27, lifetime: null, verified: true });
  });
  it('hides the row offline or before the first read', () => {
    for (const tournamentTokens of [null, undefined]) {
      const view = buildCurrenciesView({ ...input, tournamentTokens });
      expect(view.activities.some((r) => r.id === 'tournament_token')).toBe(false);
    }
  });
});

describe('the Tournament Master shop view', () => {
  const offers = (v: ReturnType<typeof buildTournamentShopView>) =>
    Object.fromEntries(v.shelves.flatMap((s) => s.offers).map((o) => [o.row.id, o]));

  it('lays out the three shelves with every reward once, in shop order', () => {
    const v = buildTournamentShopView(board(), null, null);
    expect(v.shelves.map((s) => s.shelf)).toEqual(['rods', 'goods', 'skins']);
    expect(v.shelves.flatMap((s) => s.offers.map((o) => o.row.id))).toEqual(
      TOURNAMENT_SHOP.map((r) => r.id),
    );
    expect(v.shelves[2].offers.map((o) => o.row.id)).toEqual(ROD_SKIN_IDS.map(rodSkinRewardId));
  });

  it('offers nothing to buy off the realm', () => {
    const v = buildTournamentShopView(board(), null, null);
    expect(v.reach).toBe('offline');
    expect(v.tokens).toBeNull();
    expect(Object.values(offers(v)).every((o) => !o.buyable)).toBe(true);
  });

  it('offers only what is affordable and unowned, and only by the master', () => {
    const here = board({
      self: self(25),
      shop: { canShop: true, owned: ['rod_skin_gilded_reel'] },
    });
    const v = offers(buildTournamentShopView(here, 'gilded_reel', null));
    expect(v.rod_t6).toMatchObject({ affordable: true, buyable: true, owned: false });
    expect(v.grand_angler).toMatchObject({ affordable: false, buyable: false });
    expect(v.rod_skin_gilded_reel).toMatchObject({ owned: true, buyable: false, worn: true });
    expect(v.rod_skin_cogwound_rod).toMatchObject({ owned: false, buyable: true, worn: false });
    const away = offers(
      buildTournamentShopView({ ...here, shop: { canShop: false, owned: [] } }, null, null),
    );
    expect(away.rod_t3).toMatchObject({ affordable: true, buyable: false });
  });

  it('arms only the offer pressed, and only while it is buyable', () => {
    const here = board({ self: self(30), shop: { canShop: true, owned: [] } });
    const v = offers(buildTournamentShopView(here, null, 'rod_skin_cogwound_rod'));
    expect(v.rod_skin_cogwound_rod.armed).toBe(true);
    expect(v.rod_skin_gilded_reel.armed).toBe(false);
    const broke = offers(
      buildTournamentShopView({ ...here, self: self(3) }, null, 'rod_skin_cogwound_rod'),
    );
    expect(broke.rod_skin_cogwound_rod.armed).toBe(false);
  });
});

describe('rod skin ownership and cosmetics actions', () => {
  it('maps owned reward ids to rod skins and ignores everything else', () => {
    expect(
      rodSkinsFromRewards(['grand_angler', 'rod_skin_sweetheart_rod', 'rod_skin_nope', 'rod_t3']),
    ).toEqual(['sweetheart_rod']);
  });
  it('parses the Wear and Take off buttons of the Rod Skins tab', () => {
    expect(cosmeticsActionFrom({ act: 'wear-rod', id: 'emberdrake_rod' })).toEqual({
      kind: 'wear-rod',
      id: 'emberdrake_rod',
    });
    expect(cosmeticsActionFrom({ act: 'wear-rod', id: 'forged_id' })).toBeNull();
    expect(cosmeticsActionFrom({ act: 'takeoff-rod' })).toEqual({ kind: 'takeoff-rod' });
  });
});

describe('fishing event feedback', () => {
  function sink() {
    return { log: vi.fn(), selfNote: vi.fn(), reelCue: vi.fn(), biteCue: vi.fn() };
  }
  it('a landed catch prints one line and plays only the reel cue', () => {
    const s = sink();
    presentFishingEvent(
      {
        type: 'fishingResult',
        pid: 1,
        itemId: 'raw_mirror_trout',
        quality: 'common',
      } as FishingEvent,
      s,
    );
    expect(s.log).toHaveBeenCalledTimes(1);
    expect(s.reelCue).toHaveBeenCalledTimes(1);
    expect(s.biteCue).not.toHaveBeenCalled();
    expect(s.selfNote).not.toHaveBeenCalled();
  });
  it('a bite logs and cues; a got-away and an early reel log with no cue', () => {
    const bite = sink();
    presentFishingEvent({ type: 'fishingBite', pid: 1 }, bite);
    expect(bite.log).toHaveBeenCalledTimes(1);
    expect(bite.biteCue).toHaveBeenCalledTimes(1);
    for (const type of ['fishingGotAway', 'fishingEarlyReel'] as const) {
      const s = sink();
      presentFishingEvent({ type, pid: 1 } as FishingEvent, s);
      expect(s.log).toHaveBeenCalledTimes(1);
      expect(s.reelCue).not.toHaveBeenCalled();
      expect(s.biteCue).not.toHaveBeenCalled();
    }
  });
  it('an empty hook earns a self-note and the reel cue, never a line', () => {
    const s = sink();
    presentFishingEvent({ type: 'fishingEmptyHook', pid: 1 } as FishingEvent, s);
    expect(s.log).not.toHaveBeenCalled();
    expect(s.selfNote).toHaveBeenCalledTimes(1);
    expect(s.reelCue).toHaveBeenCalledTimes(1);
  });
  it('a tournament catch reels; a heat notice does not', () => {
    const fish = sink();
    presentFishingEvent(
      {
        type: 'fishingTournament',
        kind: 'catch',
        pid: 1,
        speciesId: 'crowned_kingjaw',
        weightCg: 1200,
        totalCg: 1200,
      } as FishingEvent,
      fish,
    );
    expect(fish.reelCue).toHaveBeenCalledTimes(1);
    const notice = sink();
    presentFishingEvent(
      { type: 'fishingTournament', kind: 'heatStart', pid: 1, heatIndex: 0 } as FishingEvent,
      notice,
    );
    expect(notice.log).toHaveBeenCalledTimes(1);
    expect(notice.reelCue).not.toHaveBeenCalled();
  });
});
