import {
  type PreparedPartyFrameAura,
  partyFrameAurasForViewer,
  partyFramePosition,
  positionHiddenFrom,
  preparePartyFrameAuras,
} from '../src/sim/party_frame_info';
import type { Aura, Entity } from '../src/sim/types';
import type { PartyInfo, PartyMemberInfo } from '../src/world_api';
import { round2 } from './tick_perf_log';

export interface PartyFrameProjectionParty {
  id: number;
  leader: number;
  raid: boolean;
  master: PartyInfo['master'];
  members: readonly number[];
}

export interface PartyFrameMemberProjection {
  member: Omit<PartyMemberInfo, 'auras'>;
  auras: readonly Aura[];
  /** Footprints in Ash: where every viewer but the member sees them while they
   *  are unseen (src/sim/party_frame_info.ts partyFramePosition). The shared
   *  row keeps the live position for the member's own frame. */
  hiddenPos?: { x: number; z: number };
}

/** Footprints in Ash: the `hiddenPos` a member projection carries while the
 *  member is unseen (where every other viewer sees them, rounded like the
 *  live x/z), or nothing. Spread into the projection the host returns. */
export function partyFrameHiddenPos(
  e: Pick<Entity, 'id' | 'eventUnseen' | 'pos'>,
  eventCentre: { x: number; z: number } | null,
): { hiddenPos?: { x: number; z: number } } {
  if (!positionHiddenFrom(e, -1)) return {};
  const at = partyFramePosition(e, -1, eventCentre);
  return { hiddenPos: { x: round2(at.x), z: round2(at.z) } };
}

export type ProjectPartyFrameMember = (pid: number) => PartyFrameMemberProjection | null;

interface CachedPartyFrameMember {
  member: Omit<PartyMemberInfo, 'auras'>;
  auras: PreparedPartyFrameAura[];
  hiddenPos?: { x: number; z: number };
}

interface CachedPartyFrameProjection {
  leader: number;
  raid: boolean;
  master: PartyInfo['master'];
  members: CachedPartyFrameMember[];
}

/**
 * Shares viewer-independent party member projection work across every recipient
 * in one broadcast. Temporal Echo visibility remains viewer-specific.
 */
export class PartyFrameProjectionCache {
  private readonly parties = new Map<number, CachedPartyFrameProjection>();

  beginBroadcast(): void {
    this.parties.clear();
  }

  forViewer(
    party: PartyFrameProjectionParty,
    viewerId: number,
    projectMember: ProjectPartyFrameMember,
  ): PartyInfo {
    let projection = this.parties.get(party.id);
    if (!projection) {
      projection = this.projectParty(party, projectMember);
      this.parties.set(party.id, projection);
    }

    return {
      leader: projection.leader,
      raid: projection.raid,
      master: { ...projection.master },
      members: projection.members.map(({ member, auras, hiddenPos }) => ({
        ...member,
        // An unseen fighter's live position goes to their own frame only.
        ...(hiddenPos && member.pid !== viewerId ? hiddenPos : null),
        // Prepared summaries are immutable for the lifetime of this broadcast.
        // Only the per-viewer array is new; rows are safe to share through stringify.
        auras: partyFrameAurasForViewer(auras, viewerId),
      })),
    };
  }

  private projectParty(
    party: PartyFrameProjectionParty,
    projectMember: ProjectPartyFrameMember,
  ): CachedPartyFrameProjection {
    const members: CachedPartyFrameMember[] = [];
    for (const pid of party.members) {
      const projection = projectMember(pid);
      if (!projection) continue;
      members.push({
        member: projection.member,
        auras: preparePartyFrameAuras(projection.auras, projection.member.mhp),
        ...(projection.hiddenPos ? { hiddenPos: projection.hiddenPos } : null),
      });
    }
    return {
      leader: party.leader,
      raid: party.raid,
      master: { ...party.master },
      members,
    };
  }
}
