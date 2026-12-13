import { describe, expect, it } from 'vitest';
import {
  FishingTournamentShop,
  nearTournamentMaster,
  type TournamentShopHost,
} from '../../server/fishing_tournament_shop';
import {
  persistTournamentPurchase,
  type ShopClient,
  type ShopPool,
} from '../../server/fishing_tournament_shop_db';
import type { CustodyParcelRow } from '../../server/mail_custody_overlay';
import {
  ROD_SKIN_IDS,
  rodSkinRewardId,
  rodSkinsFromRewards,
  TOURNAMENT_MASTER_POSTS,
  TOURNAMENT_SHOP,
  tournamentShopRow,
} from '../../src/sim/content/fishing_tournament';

const EASTBROOK = TOURNAMENT_MASTER_POSTS[0].pos;

/** A pg pool fake with the purchase SQL's semantics: one account purse, the
 *  receipt book, one character, and the custody parcel rows. */
class FakeDb implements ShopPool {
  tokens = new Map<number, number>([[7, 20]]);
  receipts: { accountId: number; rewardId: string }[] = [];
  parcels: string[] = [];
  committed = 0;
  async connect(): Promise<ShopClient> {
    const staged: (() => void)[] = [];
    return {
      query: async (text: string, values: unknown[] = []) => {
        const v = values as never[];
        if (text.startsWith('SELECT tokens')) {
          const t = this.tokens.get(v[0]);
          return {
            rows: t === undefined ? [] : [{ tokens: t }],
            rowCount: t === undefined ? 0 : 1,
          };
        }
        if (text.includes('FROM fishing_tournament_purchases WHERE account_id')) {
          const hit = this.receipts.some((r) => r.accountId === v[0] && r.rewardId === v[1]);
          return { rows: hit ? [{ '?column?': 1 }] : [], rowCount: hit ? 1 : 0 };
        }
        if (text.includes('SELECT DISTINCT reward_id')) {
          const ids = new Set(v[1] as unknown as string[]);
          const rows = this.receipts
            .filter((r) => r.accountId === v[0] && ids.has(r.rewardId))
            .map((r) => ({ reward_id: r.rewardId }));
          return { rows, rowCount: rows.length };
        }
        if (text.startsWith('SELECT id FROM characters')) {
          return { rows: v[0] === 42 && v[1] === 7 ? [{ id: 42 }] : [], rowCount: 1 };
        }
        if (text.startsWith('UPDATE fishing_tournament_accounts')) {
          staged.push(() => this.tokens.set(v[0], (this.tokens.get(v[0]) ?? 0) - (v[1] as number)));
          return { rows: [], rowCount: 1 };
        }
        if (text.includes('INSERT INTO fishing_tournament_purchases')) {
          staged.push(() => this.receipts.push({ accountId: v[1], rewardId: v[4] }));
          return { rows: [], rowCount: 1 };
        }
        if (text.includes('INSERT INTO mail_custody_parcels')) {
          staged.push(() => this.parcels.push(v[0]));
          return { rows: [], rowCount: 1 };
        }
        if (text === 'COMMIT') {
          for (const s of staged) s();
          staged.length = 0;
          this.committed++;
        }
        if (text === 'ROLLBACK') staged.length = 0;
        return { rows: [], rowCount: 0 };
      },
      release() {},
    };
  }
}

function shop(db: FakeDb, opts: { pos?: { x: number; z: number } | null; inWorld?: boolean } = {}) {
  const booked: CustodyParcelRow[] = [];
  let ids = 0;
  const host: TournamentShopHost = {
    parcels: () => ({
      mailWrite: (job) => job(),
      database: (job) => job(),
      book: (parcel) => {
        booked.push(parcel);
        return true;
      },
      session: (accountId) =>
        accountId === 7 && opts.inWorld !== false
          ? { characterId: 42, name: 'Angler', pid: 1 }
          : null,
    }),
    entityPos: () => (opts.pos === undefined ? EASTBROOK : opts.pos),
    pool: db,
    query: async (text, values) => (await (await db.connect()).query(text, values)) as never,
    newId: () => `p${++ids}`,
  };
  return { shop: new FishingTournamentShop(host), booked };
}

describe('the token shop stock', () => {
  it('sells rods of tiers 3 to 6 at two tokens a tier, the lure for 2, the title writ for 75 and five rod skins for 25', () => {
    expect(
      TOURNAMENT_SHOP.map((r) => [r.shelf, r.kind === 'item' ? r.itemId : r.rodSkin, r.tokens]),
    ).toEqual([
      ['rods', 'silverstream_fishing_rod', 6],
      ['rods', 'stormreel_fishing_rod', 8],
      ['rods', 'tidewrought_fishing_rod', 10],
      ['rods', 'clockreel_fishing_rod', 12],
      ['goods', 'sunglint_lure', 2],
      ['goods', 'grand_angler_writ', 75],
      ['skins', 'gilded_reel', 25],
      ['skins', 'osmium_glowreel', 25],
      ['skins', 'emberdrake_rod', 25],
      ['skins', 'cogwound_rod', 25],
      ['skins', 'sweetheart_rod', 25],
    ]);
    expect(tournamentShopRow('grand_angler')?.oncePerAccount).toBe(true);
    // Tiers 1 and 2 are vendor stock, never a tournament prize.
    expect(tournamentShopRow('rod_t1')).toBeNull();
    expect(tournamentShopRow('rod_t2')).toBeNull();
    const items = TOURNAMENT_SHOP.flatMap((r) => (r.kind === 'item' ? [r.itemId] : []));
    expect(items).not.toContain('simple_fishing_pole');
    expect(items).not.toContain('ironreel_fishing_rod');
    for (const id of ROD_SKIN_IDS) {
      expect(tournamentShopRow(rodSkinRewardId(id))).toMatchObject({
        kind: 'rodSkin',
        rodSkin: id,
        oncePerAccount: true,
      });
    }
    expect(new Set(TOURNAMENT_SHOP.map((r) => r.id)).size).toBe(TOURNAMENT_SHOP.length);
  });

  it('counts a buyer by the master only within range of a post', () => {
    expect(nearTournamentMaster(EASTBROOK)).toBe(true);
    expect(nearTournamentMaster({ x: EASTBROOK.x + 7.9, z: EASTBROOK.z })).toBe(true);
    expect(nearTournamentMaster({ x: EASTBROOK.x + 8.1, z: EASTBROOK.z })).toBe(false);
  });
});

describe('buying', () => {
  it('debits the tokens, records the receipt and mails the reward to the character', async () => {
    const db = new FakeDb();
    const { shop: s, booked } = shop(db);
    expect(await s.buy(7, 'rod_t6')).toEqual({ ok: true, tokens: 8 });
    expect(db.tokens.get(7)).toBe(8);
    expect(db.receipts).toEqual([{ accountId: 7, rewardId: 'rod_t6' }]);
    expect(db.parcels).toEqual(['tournament-shop:p1']);
    expect(booked).toEqual([
      {
        custodyRef: 'tournament-shop:p1',
        recipient: { key: '42', name: 'Angler' },
        letter: 'tournament_reward',
        items: [{ itemId: 'clockreel_fishing_rod', count: 1 }],
      },
    ]);
  });

  it('refuses without enough tokens and charges nothing', async () => {
    const db = new FakeDb();
    db.tokens.set(7, 11);
    const { shop: s, booked } = shop(db);
    expect(await s.buy(7, 'rod_t6')).toEqual({ ok: false, reason: 'insufficient_tokens' });
    expect(db.tokens.get(7)).toBe(11);
    expect(db.parcels).toEqual([]);
    expect(booked).toEqual([]);
  });

  it('sells the title writ once per account', async () => {
    const db = new FakeDb();
    db.tokens.set(7, 200);
    const { shop: s } = shop(db);
    expect(await s.buy(7, 'grand_angler')).toEqual({ ok: true, tokens: 125 });
    expect(await s.buy(7, 'grand_angler')).toEqual({ ok: false, reason: 'already_owned' });
    expect(db.tokens.get(7)).toBe(125);
    // Rods are not once-only.
    expect(await s.buy(7, 'rod_t3')).toEqual({ ok: true, tokens: 119 });
    expect(await s.buy(7, 'rod_t3')).toEqual({ ok: true, tokens: 113 });
  });

  it('refuses away from the master, out of world, and an unknown reward, touching nothing', async () => {
    const db = new FakeDb();
    expect(await shop(db, { pos: { x: 0, z: 0 } }).shop.buy(7, 'rod_t3')).toEqual({
      ok: false,
      reason: 'not_at_master',
    });
    expect(await shop(db, { inWorld: false }).shop.buy(7, 'rod_t3')).toEqual({
      ok: false,
      reason: 'not_in_world',
    });
    expect(await shop(db).shop.buy(7, 'rod_t99')).toEqual({ ok: false, reason: 'unknown_reward' });
    expect(db.committed).toBe(0);
    expect(db.tokens.get(7)).toBe(20);
  });

  it('unlocks a rod skin on the receipt alone: once per account, nothing mailed', async () => {
    const db = new FakeDb();
    db.tokens.set(7, 60);
    const { shop: s, booked } = shop(db);
    expect(await s.buy(7, 'rod_skin_cogwound_rod')).toEqual({ ok: true, tokens: 35 });
    expect(db.receipts).toEqual([{ accountId: 7, rewardId: 'rod_skin_cogwound_rod' }]);
    expect(db.parcels).toEqual([]);
    expect(booked).toEqual([]);
    expect(await s.buy(7, 'rod_skin_cogwound_rod')).toEqual({
      ok: false,
      reason: 'already_owned',
    });
    expect(db.tokens.get(7)).toBe(35);
    const owned = (await s.viewerShop(7)).owned;
    expect(owned).toContain('rod_skin_cogwound_rod');
    expect(rodSkinsFromRewards(owned)).toEqual(['cogwound_rod']);
  });

  it('runs one purchase per account at a time', async () => {
    const db = new FakeDb();
    const { shop: s } = shop(db);
    const first = s.buy(7, 'rod_t3');
    expect(await s.buy(7, 'rod_t3')).toEqual({ ok: false, reason: 'busy' });
    expect(await first).toEqual({ ok: true, tokens: 14 });
  });

  it('tells the viewer whether they may shop and which once-only rewards they own', async () => {
    const db = new FakeDb();
    db.receipts.push({ accountId: 7, rewardId: 'grand_angler' });
    expect(await shop(db).shop.viewerShop(7)).toEqual({ canShop: true, owned: ['grand_angler'] });
    expect(await shop(db, { pos: { x: 0, z: 0 } }).shop.viewerShop(7)).toMatchObject({
      canShop: false,
    });
  });
});

describe('persistTournamentPurchase', () => {
  it("refuses a character that is not the account's own on this realm, rolling everything back", async () => {
    const db = new FakeDb();
    const row = tournamentShopRow('rod_t3');
    if (!row) throw new Error('row');
    await expect(
      persistTournamentPurchase(db, {
        purchaseId: 'x',
        accountId: 7,
        characterId: 99,
        characterName: 'Other',
        row,
      }),
    ).rejects.toThrow(/character missing/);
    expect(db.tokens.get(7)).toBe(20);
    expect(db.receipts).toEqual([]);
  });
});
