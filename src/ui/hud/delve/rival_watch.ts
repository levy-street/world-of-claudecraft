// Rival callouts: as an Endless descent goes deeper, say whose record on this
// delve and rank's all-time board the player just passed, once per name per run.
// The board is read once as Endless begins, and nothing here waits on it. A Weekly
// run is not on that board, nor is one begun while leveling, so both stay quiet.

import { endlessDelveBoardId } from '../../../sim/endless_descent';
import type { DescentEndlessBoardPage, IWorld } from '../../../world_api';
import { formatNumber, t } from '../../i18n';

export type RivalWorld = Pick<IWorld, 'delveRun' | 'descentEndlessLeaderboard' | 'player'>;

/** The callout for reaching `depth` from `from` floors, or null when nobody was passed. */
export function rivalCallout(
  page: DescentEndlessBoardPage,
  from: number,
  depth: number,
  viewer: string,
): string | null {
  const me = viewer.toLowerCase();
  const others = page.leaders.filter((entry) => entry.name.toLowerCase() !== me);
  // Leaders come deepest first, so the first one passed is the best scalp.
  const passed = others.filter((entry) => entry.depth >= from && entry.depth < depth);
  if (passed.length > 0) {
    if (!others.some((entry) => entry.depth >= depth)) return t('hudChrome.descentRivals.lead');
    const name = passed[0].name;
    return passed.length > 1
      ? t('hudChrome.descentRivals.passedMore', { name, count: formatNumber(passed.length - 1) })
      : t('hudChrome.descentRivals.passed', { name });
  }
  const own = page.self?.depth ?? 0;
  return own > 0 && own >= from && own < depth
    ? t('hudChrome.descentRivals.newBest', { depth: formatNumber(depth) })
    : null;
}

export class RivalWatch {
  private board = '';
  private page: DescentEndlessBoardPage | null = null;
  /** The deepest floor already called out this run. */
  private reached = 0;

  constructor(
    private readonly world: () => RivalWorld,
    private readonly say: (text: string) => void,
  ) {}

  /** A run began or ended: forget the last one. */
  reset(): void {
    this.board = '';
    this.page = null;
    this.reached = 0;
  }

  /** A floor fell at this depth (fights only, as the board counts them). */
  cleared(depth: number): void {
    const run = this.world().delveRun;
    if (!run?.endlessFloor || run.twist || run.leveling) return;
    const board = endlessDelveBoardId(run.delveId, run.rank ?? run.tierId);
    if (board !== this.board) {
      this.board = board;
      this.page = null;
      this.reached = depth - 1;
      const viewer = this.world().player.name;
      void this.world()
        .descentEndlessLeaderboard(board, viewer)
        .then((page) => {
          if (this.board !== board) return;
          // Snapshot it: the offline page is live, and this run is about to move it.
          this.page = { ...page, leaders: [...page.leaders], self: page.self && { ...page.self } };
        })
        .catch(() => {});
      return;
    }
    if (!this.page || depth <= this.reached) return;
    const text = rivalCallout(this.page, this.reached, depth, this.world().player.name);
    this.reached = depth;
    if (text) this.say(text);
  }
}
