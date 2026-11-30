// The hourly skill event self readout (IWorld skillEventInfo, SkillEventInfo in
// src/world_api/world_pvp.ts), split in two for the 2 Hz self wire:
//
//   sevg  the part every viewer reads the same (where the event stands, its
//         phase and clocks, the closing field, Bankshot's stones, The Common
//         Hand's dealt hand). Built and stringified ONCE per broadcast pass by
//         the realm-readout memo and shipped with maybeRaw (the dfb pattern),
//         so a field that moves every pass costs one stringify, not one per
//         online session.
//   sevt  only what differs per viewer: joined, canJoin, yourKills, score,
//         hearts and kit, via the ordinary per-session maybe().
//
// The moving numbers (the closing field's radius and the stones riding it)
// are rounded to a tenth of a yard: the field closes a few hundredths of a
// yard per pass, so full precision would change the shared bytes every pass
// while nobody can see the difference. The client merges the two keys back
// into one SkillEventInfo (src/net/skill_event_wire.ts).
import type { SkillEventInfo } from '../src/world_api';

/** The SkillEventInfo members that differ per viewer: the `sevt` key. */
export const SKILL_EVENT_VIEWER_KEYS = [
  'joined',
  'canJoin',
  'yourKills',
  'score',
  'hearts',
  'kit',
] as const;

type SkillEventViewerKey = (typeof SKILL_EVENT_VIEWER_KEYS)[number];
export type SkillEventSharedWire = Omit<SkillEventInfo, SkillEventViewerKey>;
export type SkillEventViewerWire = Pick<SkillEventInfo, SkillEventViewerKey>;

const round1 = (n: number): number => Math.round(n * 10) / 10;

/** The viewer-identical part (`sevg`), or null while no event stands. */
export function skillEventSharedWire(info: SkillEventInfo | null): SkillEventSharedWire | null {
  if (!info) return null;
  return {
    kind: info.kind,
    phase: info.phase,
    zoneId: info.zoneId,
    x: info.x,
    z: info.z,
    radius: info.radius,
    fieldRadius: round1(info.fieldRadius),
    minutesLeft: info.minutesLeft,
    participants: info.participants,
    maxHearts: info.maxHearts,
    stones: info.stones
      ? info.stones.map((s) => ({ x: round1(s.x), z: round1(s.z), r: round1(s.r) }))
      : null,
    hand: info.hand,
  };
}

/** The per-viewer part (`sevt`), or null while no event stands. */
export function skillEventViewerWire(info: SkillEventInfo | null): SkillEventViewerWire | null {
  if (!info) return null;
  return {
    joined: info.joined,
    canJoin: info.canJoin,
    yourKills: info.yourKills,
    score: info.score,
    hearts: info.hearts,
    kit: info.kit,
  };
}
