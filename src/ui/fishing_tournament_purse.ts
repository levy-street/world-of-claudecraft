// The viewer's Master Baiter Invitational token purse (and the once-per-account
// rewards it bought, the rod skins among them), as the client last read it.
// The purse is ACCOUNT state on the server (fishing_tournament_accounts), not a
// per-tick world field, so it rides no snapshot: it is read through the board
// (IWorld.fishingTournamentBoard, a REST read online, `self: null` offline) and
// remembered here. Every board read and every shop answer notes the balance, so
// the Currencies tab, the K tab and the Tournament Master's shop window agree.
//
// A refresh is throttled and single-flight, and calls back only when the shown
// balance changed, so a painter that asks for a refresh on every paint can never
// loop into its own repaint.

import type { FishingTournamentBoard } from '../sim/fishing_tournament/board';

/** How often a painter's refresh may actually hit the board read. */
export const PURSE_REFRESH_MS = 30_000;

export interface PurseBoardSource {
  fishingTournamentBoard(): Promise<FishingTournamentBoard>;
}

export class TournamentPurse {
  private tokens: number | null = null;
  private ownedRewards: readonly string[] = [];
  private lastReadAt = Number.NEGATIVE_INFINITY;
  private inFlight = false;

  /** The last known balance; null when unknown (offline, logged out, not read yet). */
  get balance(): number | null {
    return this.tokens;
  }

  /** The once-per-account reward ids the account owns (empty offline or unread). */
  get owned(): readonly string[] {
    return this.ownedRewards;
  }

  /** Remember a balance; true when it changed what a painter shows. */
  note(tokens: number | null): boolean {
    const next =
      tokens === null || !Number.isFinite(tokens) ? null : Math.max(0, Math.floor(tokens));
    if (next === this.tokens) return false;
    this.tokens = next;
    return true;
  }

  /** Remember what a board read said about the viewer's purse and rewards. */
  noteBoard(board: FishingTournamentBoard): boolean {
    const owned = board.shop?.owned ?? [];
    // A set compare: the server's DISTINCT read has no order to rely on.
    const ownedChanged =
      owned.length !== this.ownedRewards.length ||
      owned.some((id) => !this.ownedRewards.includes(id));
    if (ownedChanged) this.ownedRewards = [...owned];
    return this.note(board.self ? board.self.tokens : null) || ownedChanged;
  }

  /** A purchase landed: the new balance, and a once-per-account reward is now owned. */
  noteBought(tokens: number, rewardId: string, oncePerAccount: boolean): boolean {
    const ownedChanged = oncePerAccount && !this.ownedRewards.includes(rewardId);
    if (ownedChanged) this.ownedRewards = [...this.ownedRewards, rewardId];
    return this.note(tokens) || ownedChanged;
  }

  /** Read the board again unless one is in flight or the last read is fresh;
   *  `onChange` fires only when the balance moved. Never rejects. */
  refresh(source: PurseBoardSource, nowMs: number, onChange: () => void): void {
    if (this.inFlight || nowMs - this.lastReadAt < PURSE_REFRESH_MS) return;
    this.inFlight = true;
    this.lastReadAt = nowMs;
    // Deferred, so a host that throws synchronously still never breaks a paint.
    Promise.resolve()
      .then(() => source.fishingTournamentBoard())
      .then((board) => {
        if (this.noteBoard(board)) onChange();
      })
      .catch(() => {})
      .finally(() => {
        this.inFlight = false;
      });
  }
}

/** The one client purse (the HUD's windows share it). */
export const tournamentPurse = new TournamentPurse();
