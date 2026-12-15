// SQL boundary for the Master Baiter Invitational (the *_db.ts convention): the
// running heat scores, the paid weekends and the per-account token purse.
//
// Growth story (no retention-sweep registration needed):
// - fishing_tournament_entries holds ONLY the open weekend: one row per
//   (heat, realm, account) that landed a fish, written in batches while a heat
//   runs, and deleted in the same transaction that pays the weekend out.
// - fishing_tournament_weekends gains one row per paid weekend (24 a year), each
//   with its top ten as JSON: kept forever, it is the history board.
// - fishing_tournament_accounts is one row per account that ever placed a fish,
//   bounded by the account table.
//
// Takes a pool getter (read at query time): db.ts applies the schema at boot, so
// this module stays './db'-free.

import type { Pool, PoolClient } from 'pg';
import type { WeekendPayoutRow, WeekendScore } from '../src/sim/fishing_tournament/board';

export const FISHING_TOURNAMENT_SCHEMA = `
CREATE TABLE IF NOT EXISTS fishing_tournament_entries (
  heat_id TEXT NOT NULL,
  weekend_id TEXT NOT NULL,
  realm TEXT NOT NULL,
  account_id INT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  character_name TEXT NOT NULL,
  total_cg INT NOT NULL,
  catches INT NOT NULL,
  best_cg INT NOT NULL,
  reached_sec INT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (heat_id, realm, account_id)
);
CREATE INDEX IF NOT EXISTS fishing_tournament_entries_weekend
  ON fishing_tournament_entries (weekend_id, account_id);
CREATE TABLE IF NOT EXISTS fishing_tournament_weekends (
  weekend_id TEXT PRIMARY KEY,
  paid_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  entrants INT NOT NULL DEFAULT 0,
  winners JSONB NOT NULL DEFAULT '[]'::jsonb
);
CREATE TABLE IF NOT EXISTS fishing_tournament_accounts (
  account_id INT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  character_name TEXT NOT NULL,
  tokens INT NOT NULL DEFAULT 0,
  tokens_earned INT NOT NULL DEFAULT 0,
  weekends INT NOT NULL DEFAULT 0,
  wins INT NOT NULL DEFAULT 0,
  podiums INT NOT NULL DEFAULT 0,
  best_cg INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- The rod skin the account wears (fishing_rod_skins.ts); NULL = the plain rod.
ALTER TABLE fishing_tournament_accounts ADD COLUMN IF NOT EXISTS rod_skin TEXT;
CREATE INDEX IF NOT EXISTS fishing_tournament_accounts_earned
  ON fishing_tournament_accounts (tokens_earned DESC, wins DESC, account_id);
`;

/** One batch of running scores (columns as parallel arrays). */
export const UPSERT_ENTRIES_SQL = `
INSERT INTO fishing_tournament_entries
  (heat_id, weekend_id, realm, account_id, character_name, total_cg, catches, best_cg, reached_sec)
SELECT $1, $2, $3, u.account_id, u.character_name, u.total_cg, u.catches, u.best_cg, u.reached_sec
  FROM unnest($4::int[], $5::text[], $6::int[], $7::int[], $8::int[], $9::int[])
    AS u(account_id, character_name, total_cg, catches, best_cg, reached_sec)
ON CONFLICT (heat_id, realm, account_id) DO UPDATE SET
  character_name = EXCLUDED.character_name,
  total_cg = EXCLUDED.total_cg,
  catches = EXCLUDED.catches,
  best_cg = EXCLUDED.best_cg,
  reached_sec = EXCLUDED.reached_sec,
  updated_at = now()`;

export const LOAD_HEAT_SQL = `
SELECT account_id, character_name, total_cg, catches, best_cg, reached_sec
  FROM fishing_tournament_entries WHERE heat_id = $1 AND realm = $2`;

/** Each account's best heat of the weekend, across every realm. */
export const WEEKEND_BEST_SQL = `
SELECT DISTINCT ON (account_id) account_id, character_name, total_cg, heat_id, reached_sec
  FROM fishing_tournament_entries
 WHERE weekend_id = $1 AND total_cg > 0
 ORDER BY account_id, total_cg DESC, heat_id ASC, reached_sec ASC`;

export const UNPAID_WEEKENDS_SQL = `
SELECT DISTINCT e.weekend_id FROM fishing_tournament_entries e
 WHERE NOT EXISTS (SELECT 1 FROM fishing_tournament_weekends w WHERE w.weekend_id = e.weekend_id)`;

export const CLAIM_WEEKEND_SQL = `
INSERT INTO fishing_tournament_weekends (weekend_id) VALUES ($1)
ON CONFLICT (weekend_id) DO NOTHING RETURNING weekend_id`;

export const CREDIT_ACCOUNTS_SQL = `
INSERT INTO fishing_tournament_accounts
  (account_id, character_name, tokens, tokens_earned, weekends, wins, podiums, best_cg)
SELECT u.account_id, u.character_name, u.tokens, u.tokens, 1, u.win, u.podium, u.best_cg
  FROM unnest($1::int[], $2::text[], $3::int[], $4::int[], $5::int[], $6::int[])
    AS u(account_id, character_name, tokens, win, podium, best_cg)
ON CONFLICT (account_id) DO UPDATE SET
  character_name = EXCLUDED.character_name,
  tokens = fishing_tournament_accounts.tokens + EXCLUDED.tokens,
  tokens_earned = fishing_tournament_accounts.tokens_earned + EXCLUDED.tokens_earned,
  weekends = fishing_tournament_accounts.weekends + 1,
  wins = fishing_tournament_accounts.wins + EXCLUDED.wins,
  podiums = fishing_tournament_accounts.podiums + EXCLUDED.podiums,
  best_cg = GREATEST(fishing_tournament_accounts.best_cg, EXCLUDED.best_cg),
  updated_at = now()`;

export const RECORD_WEEKEND_SQL = `
UPDATE fishing_tournament_weekends SET entrants = $2, winners = $3::jsonb WHERE weekend_id = $1`;

export const DELETE_WEEKEND_ENTRIES_SQL =
  'DELETE FROM fishing_tournament_entries WHERE weekend_id = $1';

export const LATEST_WEEKEND_SQL = `
SELECT weekend_id, entrants, winners FROM fishing_tournament_weekends
 ORDER BY weekend_id DESC LIMIT 1`;

export const OVERALL_SQL = `
SELECT character_name, tokens_earned, wins, best_cg FROM fishing_tournament_accounts
 ORDER BY tokens_earned DESC, wins DESC, account_id LIMIT $1`;

export const SELF_PURSE_SQL =
  'SELECT tokens, tokens_earned, wins FROM fishing_tournament_accounts WHERE account_id = $1';

export interface SavedEntryRow {
  accountId: number;
  name: string;
  totalCg: number;
  catches: number;
  bestCg: number;
  reachedSec: number;
}

export interface WinnerJson {
  rank: number;
  name: string;
  totalCg: number;
  tokens: number;
}

export interface FishingTournamentStore {
  upsertEntries(
    heatId: string,
    weekendId: string,
    realm: string,
    rows: readonly SavedEntryRow[],
  ): Promise<void>;
  loadHeat(heatId: string, realm: string): Promise<SavedEntryRow[]>;
  weekendBest(weekendId: string): Promise<WeekendScore[]>;
  unpaidWeekends(): Promise<string[]>;
  /** Pay a weekend once, whole or not at all. Resolves false when another
   *  process already paid it. */
  payWeekend(
    weekendId: string,
    compute: (scores: WeekendScore[]) => WeekendPayoutRow[],
    winnersCount: number,
  ): Promise<WeekendPayoutRow[] | null>;
  latestWeekend(): Promise<{ weekendId: string; entrants: number; winners: WinnerJson[] } | null>;
  overall(
    limit: number,
  ): Promise<{ name: string; tokensEarned: number; wins: number; bestCg: number }[]>;
  selfPurse(
    accountId: number,
  ): Promise<{ tokens: number; tokensEarned: number; wins: number } | null>;
}

function weekendScoresFrom(rows: Record<string, unknown>[]): WeekendScore[] {
  return rows.map((r) => ({
    accountId: Number(r.account_id),
    name: String(r.character_name),
    totalCg: Number(r.total_cg),
    heatId: String(r.heat_id),
    reachedSec: Number(r.reached_sec),
  }));
}

export function pgFishingTournamentStore(getPool: () => Pool): FishingTournamentStore {
  return {
    async upsertEntries(heatId, weekendId, realm, rows) {
      if (rows.length === 0) return;
      await getPool().query(UPSERT_ENTRIES_SQL, [
        heatId,
        weekendId,
        realm,
        rows.map((r) => r.accountId),
        rows.map((r) => r.name),
        rows.map((r) => r.totalCg),
        rows.map((r) => r.catches),
        rows.map((r) => r.bestCg),
        rows.map((r) => r.reachedSec),
      ]);
    },
    async loadHeat(heatId, realm) {
      const { rows } = await getPool().query(LOAD_HEAT_SQL, [heatId, realm]);
      return rows.map((r) => ({
        accountId: Number(r.account_id),
        name: String(r.character_name),
        totalCg: Number(r.total_cg),
        catches: Number(r.catches),
        bestCg: Number(r.best_cg),
        reachedSec: Number(r.reached_sec),
      }));
    },
    async weekendBest(weekendId) {
      const { rows } = await getPool().query(WEEKEND_BEST_SQL, [weekendId]);
      return weekendScoresFrom(rows);
    },
    async unpaidWeekends() {
      const { rows } = await getPool().query(UNPAID_WEEKENDS_SQL);
      return rows.map((r) => String(r.weekend_id));
    },
    async payWeekend(weekendId, compute, winnersCount) {
      const client: PoolClient = await getPool().connect();
      try {
        await client.query('BEGIN');
        const claim = await client.query(CLAIM_WEEKEND_SQL, [weekendId]);
        if (claim.rowCount === 0) {
          await client.query('ROLLBACK');
          return null;
        }
        const best = await client.query(WEEKEND_BEST_SQL, [weekendId]);
        const paid = compute(weekendScoresFrom(best.rows));
        if (paid.length > 0) {
          await client.query(CREDIT_ACCOUNTS_SQL, [
            paid.map((p) => p.accountId),
            paid.map((p) => p.name),
            paid.map((p) => p.tokens),
            paid.map((p) => (p.rank === 1 ? 1 : 0)),
            paid.map((p) => (p.rank <= 3 ? 1 : 0)),
            paid.map((p) => p.totalCg),
          ]);
        }
        const winners: WinnerJson[] = paid
          .slice(0, winnersCount)
          .map((p) => ({ rank: p.rank, name: p.name, totalCg: p.totalCg, tokens: p.tokens }));
        await client.query(RECORD_WEEKEND_SQL, [weekendId, paid.length, JSON.stringify(winners)]);
        await client.query(DELETE_WEEKEND_ENTRIES_SQL, [weekendId]);
        await client.query('COMMIT');
        return paid;
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    },
    async latestWeekend() {
      const { rows } = await getPool().query(LATEST_WEEKEND_SQL);
      const r = rows[0];
      if (!r) return null;
      const winners = Array.isArray(r.winners) ? (r.winners as WinnerJson[]) : [];
      return { weekendId: String(r.weekend_id), entrants: Number(r.entrants), winners };
    },
    async overall(limit) {
      const { rows } = await getPool().query(OVERALL_SQL, [limit]);
      return rows.map((r) => ({
        name: String(r.character_name),
        tokensEarned: Number(r.tokens_earned),
        wins: Number(r.wins),
        bestCg: Number(r.best_cg),
      }));
    },
    async selfPurse(accountId) {
      const { rows } = await getPool().query(SELF_PURSE_SQL, [accountId]);
      const r = rows[0];
      if (!r) return null;
      return {
        tokens: Number(r.tokens),
        tokensEarned: Number(r.tokens_earned),
        wins: Number(r.wins),
      };
    },
  };
}
