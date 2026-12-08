import { describe, expect, it } from 'vitest';
import { identityFields } from '../../server/entity_identity_wire';
import { FishingRodSkins, type RodSkinHost } from '../../server/fishing_rod_skins';
import { FISHING_TOURNAMENT_SCHEMA } from '../../server/fishing_tournament_db';
import type { Entity } from '../../src/sim/types';

/** The two tables the rod skins read: the account rows (with the worn column)
 *  and the shop's receipt book. */
class FakeDb {
  worn = new Map<number, string | null>([[7, null]]);
  receipts: { accountId: number; rewardId: string }[] = [];
  updates = 0;
  query: RodSkinHost['query'] = async (text, values) => {
    const v = values as never[];
    if (text.startsWith('SELECT rod_skin')) {
      return {
        rows: this.worn.has(v[0]) ? [{ rod_skin: this.worn.get(v[0]) }] : [],
        rowCount: this.worn.has(v[0]) ? 1 : 0,
      };
    }
    if (text.includes('SELECT DISTINCT reward_id')) {
      const ids = new Set(v[1] as unknown as string[]);
      const rows = this.receipts
        .filter((r) => r.accountId === v[0] && ids.has(r.rewardId))
        .map((r) => ({ reward_id: r.rewardId }));
      return { rows, rowCount: rows.length };
    }
    if (text.startsWith('UPDATE fishing_tournament_accounts SET rod_skin')) {
      this.updates++;
      if (!this.worn.has(v[0])) return { rows: [], rowCount: 0 };
      this.worn.set(v[0], v[1]);
      return { rows: [], rowCount: 1 };
    }
    throw new Error(`unexpected SQL: ${text}`);
  };
}

function player(): Entity {
  return {
    id: 1,
    kind: 'player',
    templateId: 'warrior',
    name: 'Angler',
    level: 10,
    equippedItems: {},
    equippedInstances: {},
  } as unknown as Entity;
}

function service(db: FakeDb, entity: Entity | null = player(), pid = 1) {
  const host: RodSkinHost = {
    query: db.query,
    session: (accountId) => (accountId === 7 && entity ? { pid } : null),
    entity: (id) => (entity && id === entity.id ? entity : null),
  };
  return { skins: new FishingRodSkins(host), entity };
}

describe('the worn rod skin column', () => {
  it('is added to the tournament account row by an idempotent ALTER', () => {
    expect(FISHING_TOURNAMENT_SCHEMA).toContain(
      'ALTER TABLE fishing_tournament_accounts ADD COLUMN IF NOT EXISTS rod_skin TEXT;',
    );
  });
});

describe('wearing a rod skin', () => {
  it('wears an owned skin: stores it and stamps the character in world', async () => {
    const db = new FakeDb();
    db.receipts.push({ accountId: 7, rewardId: 'rod_skin_gilded_reel' });
    const { skins, entity } = service(db);
    expect(await skins.change(7, 'gilded_reel')).toEqual({ ok: true });
    expect(db.worn.get(7)).toBe('gilded_reel');
    expect(entity?.rodSkinId).toBe('gilded_reel');
  });

  it('refuses a skin the account never bought, changing nothing', async () => {
    const db = new FakeDb();
    const { skins, entity } = service(db);
    expect(await skins.change(7, 'emberdrake_rod')).toEqual({ ok: false, reason: 'not_owned' });
    expect(db.updates).toBe(0);
    expect(entity?.rodSkinId).toBeUndefined();
  });

  it('refuses an id outside the catalog before any query', async () => {
    const db = new FakeDb();
    const { skins } = service(db);
    expect(await skins.change(7, 'golden_trident')).toEqual({ ok: false, reason: 'unknown_skin' });
    expect(await skins.change(7, 42)).toEqual({ ok: false, reason: 'unknown_skin' });
    expect(db.updates).toBe(0);
  });

  it('takes the skin off with null', async () => {
    const db = new FakeDb();
    db.receipts.push({ accountId: 7, rewardId: 'rod_skin_cogwound_rod' });
    const { skins, entity } = service(db);
    await skins.change(7, 'cogwound_rod');
    expect(await skins.change(7, null)).toEqual({ ok: true });
    expect(db.worn.get(7)).toBeNull();
    expect(entity && 'rodSkinId' in entity).toBe(false);
  });

  it('treats an account with no tournament row as owning nothing', async () => {
    const db = new FakeDb();
    db.worn.delete(7);
    db.receipts.push({ accountId: 7, rewardId: 'rod_skin_gilded_reel' });
    const { skins } = service(db);
    expect(await skins.change(7, 'gilded_reel')).toEqual({ ok: false, reason: 'not_owned' });
    expect(await skins.change(7, null)).toEqual({ ok: true });
  });

  it('runs one change per account at a time, and answers failed when the database throws', async () => {
    const db = new FakeDb();
    db.receipts.push({ accountId: 7, rewardId: 'rod_skin_gilded_reel' });
    const { skins } = service(db);
    const first = skins.change(7, 'gilded_reel');
    expect(await skins.change(7, null)).toEqual({ ok: false, reason: 'busy' });
    expect(await first).toEqual({ ok: true });
    const broken = new FishingRodSkins({
      query: async () => {
        throw new Error('db down');
      },
      session: () => null,
      entity: () => null,
    });
    const err = console.error;
    console.error = () => {};
    try {
      expect(await broken.change(7, 'gilded_reel')).toEqual({ ok: false, reason: 'failed' });
    } finally {
      console.error = err;
    }
  });

  it('saves the choice even with no character in world', async () => {
    const db = new FakeDb();
    db.receipts.push({ accountId: 7, rewardId: 'rod_skin_sweetheart_rod' });
    const { skins } = service(db, null);
    expect(await skins.change(7, 'sweetheart_rod')).toEqual({ ok: true });
    expect(db.worn.get(7)).toBe('sweetheart_rod');
  });
});

describe('joining the world', () => {
  it("stamps the account's worn skin onto the joining character", async () => {
    const db = new FakeDb();
    db.worn.set(7, 'osmium_glowreel');
    db.receipts.push({ accountId: 7, rewardId: 'rod_skin_osmium_glowreel' });
    const { skins, entity } = service(db);
    await skins.onJoin(7, 1);
    expect(entity?.rodSkinId).toBe('osmium_glowreel');
  });

  it('never stamps a worn skin the account no longer owns, or a stale id', async () => {
    const db = new FakeDb();
    db.worn.set(7, 'osmium_glowreel'); // no receipt
    const { skins, entity } = service(db);
    await skins.onJoin(7, 1);
    expect(entity?.rodSkinId).toBeUndefined();
    db.worn.set(7, 'retired_skin');
    await skins.onJoin(7, 1);
    expect(entity?.rodSkinId).toBeUndefined();
  });

  it('never stamps over a change made while the join read was in flight', async () => {
    const db = new FakeDb();
    db.worn.set(7, 'gilded_reel');
    db.receipts.push(
      { accountId: 7, rewardId: 'rod_skin_gilded_reel' },
      { accountId: 7, rewardId: 'rod_skin_cogwound_rod' },
    );
    const { skins, entity } = service(db);
    const join = skins.onJoin(7, 1);
    await skins.change(7, 'cogwound_rod');
    await join;
    expect(entity?.rodSkinId).toBe('cogwound_rod');
  });
});

describe('the identity wire', () => {
  it('carries a worn rod skin as rsk and omits it when absent', () => {
    const e = player();
    expect(identityFields(e).rsk).toBeUndefined();
    e.rodSkinId = 'emberdrake_rod';
    expect(identityFields(e).rsk).toBe('emberdrake_rod');
  });
});
