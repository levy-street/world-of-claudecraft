// Rift occupancy cap: how many players may stand inside one rift run at once.
//
// Every rank is tuned as a FIVE-player encounter: rift/ranks.ts solves C
// against a normal five-man dungeon line and B/A/S against the heroic five-man
// line and a modeled five-man group dps, and the loot pays from the five-man
// tables (rift/loot_pools.ts). Before this cap a whole raid could walk in and
// halve the intended difficulty (combat parses showed rift floors cleared by
// groups of up to 22). The cap counts players PRESENT on the run's live floor
// plus DEAD members (runs.ts riftOccupants), not the whole membership roster: a
// living member who stepped out frees a slot, while a released ghost keeps
// theirs, so the corpse run is never locked out and a raid cannot swap a fresh
// player in per death. The Buried Hoard keeps its own reward-roster cap
// (hoard_party.ts hoardRosterFull); a vault run is never capped here.
//
// Pure leaf: no SimContext; a Vitest imports it directly.

/** The most players a rift run admits at one time, at every rank. */
export const RIFT_MAX_PLAYERS = 5;

/** The occupancy cap for a run, or null when it is uncapped here (a Buried
 * Hoard vault run, whose own reward-roster cap applies instead). */
export function riftPlayerCap(isVault: boolean): number | null {
  return isVault ? null : RIFT_MAX_PLAYERS;
}

/** Whether `entrantPid` must be turned away because the run is already full.
 * `presentPids` are the run's occupants (on its live floor, or dead members);
 * the entrant never counts against their own admission. */
export function riftOccupancyFull(
  cap: number | null,
  presentPids: readonly number[],
  entrantPid: number,
): boolean {
  if (cap === null) return false;
  let others = 0;
  for (const pid of presentPids) if (pid !== entrantPid) others++;
  return others >= cap;
}
