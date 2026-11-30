// Decode of the hourly skill event self readout, split on the wire by
// server/skill_event_wire.ts into the viewer-identical `sevg` (built and
// stringified once per broadcast pass for the whole realm) and the per-viewer
// `sevt` (joined, canJoin, yourKills, score, hearts, kit). Both keys are
// delta-omitted (an ABSENT key means UNCHANGED), so each mirror keeps the
// last of each half and IWorld's skillEventInfo is their merge, in the
// SkillEventInfo member order: one object, the same shape the offline Sim
// returns. Either half null means no event stands.
import type { SkillEventInfo } from '../world_api';

type SkillEventViewerKey = 'joined' | 'canJoin' | 'yourKills' | 'score' | 'hearts' | 'kit';
type SkillEventShared = Omit<SkillEventInfo, SkillEventViewerKey>;
type SkillEventViewer = Pick<SkillEventInfo, SkillEventViewerKey>;

interface SkillEventHalves {
  shared: SkillEventShared | null;
  viewer: SkillEventViewer | null;
}

/** The last `sevg` and `sevt` per mirror. */
const halvesByMirror = new WeakMap<object, SkillEventHalves>();

/** One SkillEventInfo from the two halves, or null while either is. */
export function mergeSkillEventWire(
  shared: SkillEventShared | null,
  viewer: SkillEventViewer | null,
): SkillEventInfo | null {
  if (!shared || !viewer) return null;
  return {
    kind: shared.kind,
    phase: shared.phase,
    zoneId: shared.zoneId,
    x: shared.x,
    z: shared.z,
    radius: shared.radius,
    fieldRadius: shared.fieldRadius,
    minutesLeft: shared.minutesLeft,
    joined: viewer.joined,
    canJoin: viewer.canJoin,
    participants: shared.participants,
    yourKills: viewer.yourKills,
    score: viewer.score,
    hearts: viewer.hearts,
    maxHearts: shared.maxHearts,
    kit: viewer.kit,
    stones: shared.stones,
    hand: shared.hand,
  };
}

/** Apply a self record's `sevg` / `sevt` to the mirror's skillEventInfo. A
 *  record carrying neither leaves the mirror untouched (by reference). */
export function applySkillEventWire(
  target: { skillEventInfo: SkillEventInfo | null },
  sevg: unknown,
  sevt: unknown,
): void {
  if (sevg === undefined && sevt === undefined) return;
  let halves = halvesByMirror.get(target);
  if (!halves) {
    halves = { shared: null, viewer: null };
    halvesByMirror.set(target, halves);
  }
  if (sevg !== undefined) halves.shared = (sevg as SkillEventShared | null) ?? null;
  if (sevt !== undefined) halves.viewer = (sevt as SkillEventViewer | null) ?? null;
  target.skillEventInfo = mergeSkillEventWire(halves.shared, halves.viewer);
}
