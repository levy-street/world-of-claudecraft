// The live rift run a player belongs to at a position: the instance whose CURRENT
// floor region contains `pos`, when `pid` is one of its members. Null off the rift
// band, on a floor no live run stands on (torn down by a descent or teardown), and
// on a live floor of somebody else's run (a freed slot another party reused).
//
// A leaf (data + types only) so the resurrection accept (combat/resurrection_offer.ts)
// can ask it without the rift/runs <-> spirit import cycle; rift/runs.ts reads the
// same answer through it for the riftState transitions it emits.
import { isRiftPos, RIFT_REGION_HALF_X, RIFT_REGION_HALF_Z, riftInstanceOrigin } from '../data';
import type { SimContext } from '../sim_context';
import type { Vec3 } from '../types';
import type { RiftInstance } from './types';

export function riftMemberFloorAt(
  ctx: Pick<SimContext, 'riftInstances'>,
  pid: number,
  pos: Vec3,
): RiftInstance | null {
  if (!isRiftPos(pos.x)) return null;
  for (const inst of ctx.riftInstances) {
    if (inst.partyKey === null) continue;
    const o = riftInstanceOrigin(inst.slot, inst.floorIndex);
    if (Math.abs(pos.x - o.x) > RIFT_REGION_HALF_X || Math.abs(pos.z - o.z) > RIFT_REGION_HALF_Z)
      continue;
    // Floor regions never overlap, so the first containing floor is the only one.
    return inst.memberIds.has(pid) ? inst : null;
  }
  return null;
}
