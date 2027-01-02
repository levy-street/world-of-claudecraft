// Ossenth's role rules (rift_boss_necro): who the Skeletal Curse may take and
// how Grave Divide keeps the tank and the healer out of the same bones half.
// PURE: roles in, ids out; the one random source is the `int` the caller hands in.

import type { Role } from '../../content/talents';

export type NecroRoles = ReadonlyMap<number, Role>;
type DrawInt = (lo: number, hi: number) => number;

/** The room's roles. With no tank-spec player on the floor, the damage dealer
 *  holding Ossenth (`activeTankId`) is the tank. A lone player is never one. */
export function necroRoles(
  specs: readonly { id: number; role: Role }[],
  activeTankId: number | null,
): NecroRoles {
  const roles = new Map(specs.map((s) => [s.id, s.role]));
  if (
    specs.length > 1 &&
    activeTankId !== null &&
    roles.get(activeTankId) === 'dps' &&
    !specs.some((s) => s.role === 'tank')
  ) {
    roles.set(activeTankId, 'tank');
  }
  return roles;
}

/** Who the Skeletal Curse may take: damage dealers only. A `solo` run always gets
 *  the mechanic, whatever the player's role. */
export function curseTargets(ids: readonly number[], roles: NecroRoles, solo: boolean): number[] {
  if (solo) return [...ids];
  return ids.filter((id) => roles.get(id) === 'dps');
}

/** Draw up to `count` of `ids` without replacement (no rng when they all fit). */
function draw(ids: readonly number[], count: number, int: DrawInt): number[] {
  if (ids.length <= count) return [...ids];
  const pool = [...ids];
  const out: number[] = [];
  while (out.length < count) out.push(pool.splice(int(0, pool.length - 1), 1)[0]);
  return out;
}

/** One Grave Divide window's bones: up to `count` of `ids`, never a tank and a
 *  healer together. When both are in the running, one of the two roles goes now
 *  (all of it, so the other window holds only the other role) and damage dealers
 *  fill the rest; a role too big for this window waits for the larger second one. */
export function pickDivideBones(
  ids: readonly number[],
  count: number,
  roles: NecroRoles,
  int: DrawInt,
): number[] {
  const of = (role: Role) => ids.filter((id) => (roles.get(id) ?? 'dps') === role);
  const tanks = of('tank');
  const healers = of('healer');
  let bones: number[];
  if (tanks.length === 0 || healers.length === 0) {
    bones = draw(ids, count, int);
  } else {
    const tanksFit = tanks.length <= count;
    const healersFit = healers.length <= count;
    const tanksGo = tanksFit === healersFit ? int(0, 1) === 0 : tanksFit;
    bones = draw(tanksGo ? tanks : healers, count, int);
    bones.push(...draw(of('dps'), count - bones.length, int));
  }
  return bones.sort((a, b) => a - b);
}
