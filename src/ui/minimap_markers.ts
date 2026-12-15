// Pure, host-agnostic marker model for the OVERWORLD minimap (the ~10Hz circular
// minimap at #minimap).
//
// The pure-core half of the pure-core + canvas-painter split (reference delve_map.ts /
// map_window_view.ts). It projects IWorld state to a DISCRIMINATED Marker union in
// canvas-pixel space (one variant per draw kind), so the painter only resolves the
// --color-minimap-* tokens + the per-class color and strokes. The IN-DELVE branch of
// the minimap is owned by delve_map.ts + delve_map_painter.ts; this core models
// only the OVERWORLD branch, plus the mode discriminator the painter switches on. The
// delve schematic is the already-extracted sibling discriminated set (SchematicPrimitive
// + SchematicArrow), so re-modeling it here would duplicate it; minimapMode names the
// boundary.
//
// CORRECTION vs the recon (verified against live source): the friend/guild/party
// membership Sets are built ONCE per call here (as the inline site did), NOT "off the
// hot path", and the entity loop (world.entities) and party loop (partyInfo.members)
// iterate DIFFERENT collections, so there is no "double-scan to collapse". Those old
// recon claims are dropped.
//
// ALLOCATION (the reused-reference proxy): build() returns the SAME { markers,
// zoneId } container every call and refills the reused markers array in place, so the
// proxy's floor (container + array reference stability) holds. The per-call marker
// variant objects ARE rebuilt: a true discriminated union (distinct shapes per kind)
// precludes a single fat reused pool slot, and at the minimap's 10Hz cadence that
// churn is negligible (the perf_tour frameP95 + longtasks is the documented backstop).
// The dynamic-entity and NPC staging arrays are allocated once with the core, then
// cleared and drained by indexed loops: category ordering adds no per-build arrays,
// sort callbacks, or iterator objects beyond the established marker records. The
// three membership Sets are per-call temporaries (faithful to the inline site).
//
// DOM-free / i18n-free / Three-free / deterministic so tests/minimap_markers.test.ts
// can drive it with both a Sim-shaped and a ClientWorld-mirror-shaped IWorld stub.
// Markers carry the identity (the party class id) the painter resolves
// to a color, never the resolved color.

import type { GatheringProfessionId } from '../sim/content/professions';
import { GLIDER_NPC_DEF } from '../sim/content/world_quest_glider';
import { corpseIndicatorFor } from '../sim/corpse_loot_state';
import {
  activeGatherNodes,
  activeZoneAt,
  GATHER_NODES,
  getActiveWorldContent,
  isBgPos,
  isDelvePos,
  isYumiMazePos,
  QUESTS,
  STATIONS,
  zoneAt,
} from '../sim/data';
import { isAuthoredMapPresentation } from '../sim/map_presentation';
import { NODE_HARVEST_TABLE } from '../sim/professions/gathering';
import { canGatherTier } from '../sim/professions/tools';
import { isQuestGatedGroundObjectHidden } from '../sim/quest_gated_entity';
import { ambientNpcQuestMarkerKind } from '../sim/quests/ambient_quest_marker';
import { type QuestMarkerKind, strongerQuestMarker } from '../sim/quests/quest_marker_kind';
import {
  EASTBROOK_NOTICEBOARD_TEMPLATE_ID,
  type GatherNodeType,
  type StationType,
} from '../sim/types';
import { vaultPortalVisible } from '../sim/vault_portal_visibility';
import { WORLD_BOSSES, worldBossLockoutId } from '../sim/world_boss';
import { playerActiveWorldQuests } from '../sim/world_quest_reroll';
import type { IWorld } from '../world_api';
import { dungeonMapActive } from './dungeon_map_view';
import { fishingSchoolStateFor } from './hud/professions/fishing_school_view';
import { viewerUsableToolTier } from './hud/professions/gathering_view';
import {
  MAP_MARKER_SIZES,
  mapMarkerSizeForSemantic,
  semanticMapMarkerArt,
} from './map_marker_icon_art';
import type { MapMarkerProfile } from './map_marker_profile_core';
import {
  classifyMapObjectMarker,
  type MapMarkerSemantic,
  mapMarkerSemanticLayer,
} from './map_marker_semantics_core';
import { STABLE_MAP_NAVIGATION_LANDMARKS } from './map_navigation_landmarks_core';
import { worldQuestReadsActive, worldQuestReadsCompleted } from './world_quest_progress_state';

// The painter clips the 162px minimap two pixels inside the canvas. Visibility
// is footprint-aware: a painted square must fit its full half-diagonal inside
// this circle, while procedural discs/arrows use their own conservative extent.
// This prevents large compact quest/resource/navigation art from being admitted
// by centre and then visibly sliced at the rim.
export const MINIMAP_CLIP_INSET = 2;
const SQRT_HALF = Math.SQRT1_2;
const STANDARD_PROFILE = (): MapMarkerProfile => 'standard';

type DynamicClearanceKind =
  | 'ally'
  | 'object-loot'
  | 'mob'
  | 'mob-loot'
  | 'mob-harvest'
  | 'neutral-npc'
  | 'semantic-fallback'
  | 'corpse'
  | 'party-disc'
  | 'party-arrow';

/** A mitered diamond's radial vertex grows by half the stroke divided by
 * sin(45deg). Canvas keeps the default miter join for these tiny silhouettes. */
function diamondMiterClearance(radius: number, outlineWidth: number): number {
  return radius + outlineWidth * SQRT_HALF;
}

/** Radial tip envelope for the four-ray loot sparkle. The cardinal tip's
 * half-angle is defined by its shoulder and the tip-to-shoulder run. */
function lootSparkMiterClearance(radius: number, shoulder: number, outlineWidth: number): number {
  return radius + (outlineWidth * Math.hypot(shoulder, radius - shoulder)) / (shoulder * 2);
}

/** The pelt's bottom miter corners reach farther from its center than its
 * top apex. Match the painter's vertices (0,-r), (+/-r,0.7r), including stroke. */
function peltMiterClearance(radius: number, outlineWidth: number): number {
  const halfStroke = outlineWidth / 2;
  const cornerX = radius + halfStroke * ((Math.hypot(1, 1.7) + 1) / 1.7);
  return Math.hypot(cornerX, radius * 0.7 + halfStroke);
}

/** Radial tip envelope for the rotated party triangle. Its tip always points
 * directly away from the minimap center, so this miter is the exact rim apex. */
function partyArrowMiterClearance(
  tipX: number,
  backX: number,
  halfY: number,
  outlineWidth: number,
): number {
  return tipX + (outlineWidth * Math.hypot(tipX - backX, halfY)) / (halfY * 2);
}

/** Maximum radial ink extent, including the painter's outline. Values mirror
 * the frozen standard/compact procedural geometry in minimap_painter.ts. */
const DYNAMIC_CLEARANCE = Object.freeze({
  standard: Object.freeze({
    ally: diamondMiterClearance(3.5, 1.5),
    'object-loot': lootSparkMiterClearance(4, 1, 1.25),
    mob: diamondMiterClearance(3.5, 1.25),
    'mob-loot': Math.SQRT2 * 3.125,
    'mob-harvest': peltMiterClearance(3.5, 1.25),
    'neutral-npc': 4.5,
    'semantic-fallback': 5,
    corpse: 6,
    'party-disc': 6.75,
    'party-arrow': partyArrowMiterClearance(6, -4, 4.5, 1.5),
  }),
  compact: Object.freeze({
    ally: diamondMiterClearance(5.25, 2),
    'object-loot': lootSparkMiterClearance(6, 1.5, 1.75),
    mob: diamondMiterClearance(5.25, 1.75),
    'mob-loot': Math.SQRT2 * 4.625,
    'mob-harvest': peltMiterClearance(5.25, 1.75),
    'neutral-npc': 6.5,
    'semantic-fallback': 7,
    corpse: 9,
    'party-disc': 9.7,
    'party-arrow': partyArrowMiterClearance(9, -6, 6.75, 2),
  }),
} as const satisfies Readonly<
  Record<MapMarkerProfile, Readonly<Record<DynamicClearanceKind, number>>>
>);

export function minimapPaintedMarkerClearance(size: number): number {
  return Math.max(0, size) * SQRT_HALF;
}

/** Painted footprint of a farm-patch pin, in canvas px, standard and compact.
 * These are local constants rather than MAP_MARKER_SIZES rows because the pin
 * is PROCEDURAL this phase: it has no MapMarkerArtId, and every size row in
 * that table belongs to a marker-art family that caches a sprite at exactly
 * that pixel size. The values match the station family so the two static
 * landmark pins keep the same clearance from the minimap rim. */
export const FARM_PATCH_MARKER_SIZE = 16;
export const FARM_PATCH_MARKER_SIZE_COMPACT = 22;

export function minimapSafeCenterRadius(canvasSize: number, clearance: number): number {
  return Math.max(0, canvasSize / 2 - MINIMAP_CLIP_INSET - Math.max(0, clearance));
}

function centerFits(dist2: number, canvasSize: number, clearance: number): boolean {
  const radius = minimapSafeCenterRadius(canvasSize, clearance);
  return dist2 <= radius * radius;
}
// Proximity scaling for on-map party discs: ~PARTY_DISC_MAX_RADIUS px adjacent to the
// player, shrinking to (MAX - RANGE) px near the rim. Byte-faithful to `6 - (dist/R)*3`.
const PARTY_DISC_MAX_RADIUS = 6;
const PARTY_DISC_RADIUS_RANGE = 3;

/** Which minimap surface a world renders: the delve schematic (owned by
 *  delve_map_painter), the Protect Yumi maze (the overworld marker set over a
 *  cached maze-wall background, minimap_painter.paintYumiMaze), the Thornhollow Fields
 *  battleground (the same marker set over a cached wall raster; Hud routes it
 *  through paintOverworld, which branches to paintBattleground), or the
 *  overworld minimap (this core). */
export type MinimapMode = 'rift' | 'delve' | 'yumiMaze' | 'battleground' | 'dungeon' | 'overworld';

/** The NPC quest glyph: turn-in ready ('?') wins over available ('!'), else neutral. */
export type NpcGlyph = '?' | '!' | '•';

/** The '!' glyph's kinds, in glyph terms: gold first-offer, blue repeat, or
 *  the dimmed cooldown (a work order inside its cadence window). 'none' is
 *  the neutral dot; 'ready' is the gold '?'. The gray in-progress state is
 *  nameplate-only, so the minimap folds it to the neutral dot. */
export type NpcMarkerVariant = Exclude<QuestMarkerKind, 'active'>;
export type MinimapObjectSemantic = Exclude<MapMarkerSemantic, { kind: 'dungeon' }>;

/** One overworld minimap marker, in canvas-pixel space. A DISCRIMINATED union (not a
 *  flat struct): each variant carries exactly the fields its draw branch needs. */
export type MinimapMarker =
  | {
      kind: 'hill';
      mx: number;
      my: number;
      radius: number;
      phase: 'warning' | 'active';
      skull?: { mx: number; my: number };
    }
  // An online friend/guild ally who is NOT in the party (party members are the
  // party-disc/arrow variants). Strangers get no marker, and neither does a
  // friend/guildmate sitting on the ENEMY roster of a live battleground match.
  | { kind: 'ally'; mx: number; my: number; ally: 'friend' | 'guild' }
  // A quest-giver NPC glyph. `marker` is the folded quest-marker state behind
  // the glyph: the painter resolves gold for 'ready'/'available' (and the
  // neutral 'none' dot), the repeat token for 'repeat', and the repeat token
  // dimmed for 'cooldown'. Actionable info on every graphics tier (fairness
  // invariant: never preset-gated), like every other marker here.
  | { kind: 'npc'; mx: number; my: number; glyph: NpcGlyph; marker: NpcMarkerVariant }
  // The established dungeon entrance/exit contract consumed by the art painter.
  | { kind: 'portal'; mx: number; my: number; portal: 'dungeon-entrance' | 'dungeon-exit' }
  // Authored entity-free routes. These retain a distinct model kind because
  // pretending they are live objects would make their authority and lifecycle
  // ambiguous to future map work.
  | {
      kind: 'stable-navigation';
      mx: number;
      my: number;
      navigation: 'delve-entrance' | 'world-passage';
    }
  // A navigation or reward object whose template-specific semantics were
  // resolved before the generic-loot branch. Painting is intentionally a
  // separate concern: this model cannot mislabel a beacon as loose loot while
  // the generated art is still decoding or unavailable.
  | { kind: 'semantic-object'; mx: number; my: number; semantic: MinimapObjectSemantic }
  // A stable civic service. These are distinct from loose ground loot: both
  // open dedicated interaction surfaces and use authored active-world entities.
  | { kind: 'service'; mx: number; my: number; service: 'mailbox' | 'noticeboard' }
  // A lootable world object.
  | { kind: 'object-loot'; mx: number; my: number }
  // A live hostile mob (aggro = it is targeting the player).
  | { kind: 'mob'; mx: number; my: number; aggro: boolean }
  // A corpse holding ORDINARY loot this viewer may take (the loot square).
  // Keyed on what the viewer can collect (corpseIndicatorFor), never on the
  // bare lootable flag, which a harvest-only body keeps true through its
  // grace window and a stranger's owner-locked kill keeps true for someone
  // else. Actionable info on every graphics tier: never preset-gated.
  | { kind: 'mob-loot'; mx: number; my: number }
  // A corpse with no ordinary loot for this viewer but an open harvest claim
  // (the pelt triangle): a distinct silhouette so the two states never share
  // a glyph. Same fairness rule as mob-loot.
  | { kind: 'mob-harvest'; mx: number; my: number }
  // The local player's own body while a ghost (the corpse run target), a skull marker.
  | { kind: 'corpse'; mx: number; my: number }
  // An on-map party member: a proximity-scaled disc, class-colored, with an inner pip
  // when alive.
  | {
      kind: 'party-disc';
      mx: number;
      my: number;
      radius: number;
      cls: string;
      dead: boolean;
      pip: boolean;
    }
  // An off-map party member: an edge-pinned arrow pointing toward them.
  | { kind: 'party-arrow'; mx: number; my: number; angle: number; cls: string; dead: boolean }
  // The local player: a facing arrow at the centre.
  | { kind: 'player'; mx: number; my: number; angle: number }
  // A nearby rotating world objective. The minimap never paints its area;
  // selecting this small emblem opens the zone map where disclosure lives.
  | {
      kind: 'world-quest';
      mx: number;
      my: number;
      questId: string;
      zoneId: string;
      state: 'available' | 'active';
    }
  // An incomplete fixed-position world boss. Like a world quest, this is an
  // objective emblem rather than a live-entity blip; unlike one, it has no area.
  | {
      kind: 'world-boss';
      mx: number;
      my: number;
      bossId: string;
      zoneId: string;
    }
  // A gatherable world node (ore/wood/herb, #1121): `ready` distinguishes
  // harvestable-for-THIS-viewer from on-cooldown-for-this-viewer (per-player,
  // see IWorldProfessions#nodeHarvestableByMe; two viewers can see opposite
  // states for the same node id). `locked` is the SEPARATE tool-tier access
  // dimension (Professions 2.0, the per-viewer WIELD-FILTERED usable-tool
  // scan, viewerUsableToolTier):
  // the painter retains both facts but gives cooldown visual precedence: an
  // exhausted node is smaller and grayscale; a ready locked node carries the
  // independent tool-lock cue. Actionable info on every graphics tier
  // (fairness invariant: never preset-gated).
  | {
      kind: 'gather-node';
      mx: number;
      my: number;
      /** 'fish' is a live school (professions/fishing_schools.ts). */
      type: GatherNodeType | 'fish';
      prizedItemId?: string;
      rich?: boolean;
      ready: boolean;
      locked: boolean;
    }
  // A crafting station (Professions 2.0): STATIC content positions (never
  // entities, no per-viewer state), so both IWorld hosts produce the same
  // marker. Tier-identical by the fairness invariant: never preset-gated.
  | { kind: 'station'; mx: number; my: number; stationId: string; type: StationType }
  // A farming garden-bed site (the fifth gathering profession): STATIC content
  // positions on the crafting-station doctrine above, never entities and never
  // per-viewer state, so both IWorld hosts produce the same marker. The plot
  // state a player owns on those beds is a separate per-player read and does
  // not reach this pin. Tier-identical by the fairness invariant.
  | { kind: 'farm-patch'; mx: number; my: number; patchId: string };

/** Everything the painter draws for one overworld minimap frame: the marker list (in
 *  draw order) plus the committed zone id (the painter localizes the #zone-label). */
export interface MinimapModel {
  markers: MinimapMarker[];
  zoneId: string;
  /** When the player is inside a rift, its floor name + C/B/A/S rank (rank null for
   *  dev-portal runs). The painter shows this instead of the overworld zone name. */
  rift: { name: string; rank: string | null } | null;
}

export interface MinimapMarkers {
  /** Derive this frame's markers, refilling the reused container in place.
   *  `pxPerYard` is the minimap world scale (base scale * zoom); `S` is the canvas
   *  side in px. */
  build(world: IWorld, S: number, pxPerYard: number, profile?: MapMarkerProfile): MinimapModel;
}

export function minimapWorldQuestMarkerAt(
  markers: readonly MinimapMarker[],
  mx: number,
  my: number,
  hitRadius: number,
): Extract<MinimapMarker, { kind: 'world-quest' }> | null {
  const radius2 = Math.max(0, hitRadius) ** 2;
  let best: Extract<MinimapMarker, { kind: 'world-quest' }> | null = null;
  let bestDistance2 = Number.POSITIVE_INFINITY;
  for (const marker of markers) {
    if (marker.kind !== 'world-quest') continue;
    const dx = mx - marker.mx;
    const dy = my - marker.my;
    const distance2 = dx * dx + dy * dy;
    if (distance2 > radius2 || distance2 >= bestDistance2) continue;
    best = marker;
    bestDistance2 = distance2;
  }
  return best;
}

export type MinimapWorldObjectiveMarker = Extract<
  MinimapMarker,
  { kind: 'world-quest' | 'world-boss' }
>;

export function minimapWorldObjectiveMarkerAt(
  markers: readonly MinimapMarker[],
  mx: number,
  my: number,
  hitRadius: number,
): MinimapWorldObjectiveMarker | null {
  const radius2 = Math.max(0, hitRadius) ** 2;
  let best: MinimapWorldObjectiveMarker | null = null;
  let bestDistance2 = Number.POSITIVE_INFINITY;
  for (const marker of markers) {
    if (marker.kind !== 'world-quest' && marker.kind !== 'world-boss') continue;
    const dx = mx - marker.mx;
    const dy = my - marker.my;
    const distance2 = dx * dx + dy * dy;
    if (distance2 > radius2 || distance2 >= bestDistance2) continue;
    best = marker;
    bestDistance2 = distance2;
  }
  return best;
}

/** Which minimap surface this world renders. Delve when the player stands in a delve
 *  band and a run is active (matches the inline guard); overworld otherwise. The delve
 *  branch is delve_map_painter's; the overworld branch is this core's. */
export function minimapMode(world: IWorld): MinimapMode {
  if (world.riftFloor) return 'rift';
  if (isYumiMazePos(world.player.pos.x)) return 'yumiMaze';
  if (isBgPos(world.player.pos.x)) return 'battleground';
  if (dungeonMapActive(world)) return 'dungeon';
  return isDelvePos(world.player.pos.x) && world.delveRun ? 'delve' : 'overworld';
}

/**
 * Build an overworld minimap marker model with a reused container. Reads only IWorld
 * members (player / entities / partyInfo / socialInfo / questState / questsDone /
 * craftingIdentity), so the offline Sim
 * and the online ClientWorld mirror produce identical output. Every
 * position is projected to canvas pixels here; the painter only resolves colors +
 * strokes.
 */
export function createMinimapMarkers(): MinimapMarkers {
  const markers: MinimapMarker[] = [];
  const dynamicMarkers: Extract<
    MinimapMarker,
    { kind: 'ally' | 'object-loot' | 'mob' | 'mob-loot' | 'mob-harvest' }
  >[] = [];
  const mechanicMarkers: Extract<MinimapMarker, { kind: 'semantic-object' }>[] = [];
  const rewardMarkers: Extract<MinimapMarker, { kind: 'semantic-object' }>[] = [];
  const navigationMarkers: Extract<MinimapMarker, { kind: 'semantic-object' }>[] = [];
  const stableNavigationMarkers: Extract<MinimapMarker, { kind: 'stable-navigation' }>[] = [];
  const npcMarkers: Extract<MinimapMarker, { kind: 'npc' }>[] = [];
  const model: MinimapModel = { markers, zoneId: '', rift: null };

  return {
    build(
      world: IWorld,
      S: number,
      pxPerYard: number,
      profile: MapMarkerProfile = STANDARD_PROFILE(),
    ): MinimapModel {
      const p = world.player;
      const half = S / 2;
      const compact = profile === 'compact';
      const clipRadius = half - MINIMAP_CLIP_INSET;
      const clipRadius2 = clipRadius * clipRadius;
      const clearance = DYNAMIC_CLEARANCE[profile];
      markers.length = 0;
      dynamicMarkers.length = 0;
      mechanicMarkers.length = 0;
      rewardMarkers.length = 0;
      navigationMarkers.length = 0;
      stableNavigationMarkers.length = 0;
      npcMarkers.length = 0;
      // activeZoneAt: an authored map's own zone names the '#zone-label' (its
      // maker-typed name, '' until named), the shipped zone otherwise.
      model.zoneId = activeZoneAt(p.pos.x, p.pos.z).id;
      // Inside a rift the overworld zone (zoneAt reads x/z; rifts displace on x well
      // past any land) is the wrong label; surface the generated rift floor name + rank.
      const rf = world.riftFloor;
      model.rift = rf ? { name: rf.name, rank: rf.tier } : null;

      // friend/guild lookup for colouring nearby allies; party members are drawn by the
      // party loop below, so the entity loop skips them (avoiding double dots). Built
      // ONCE per call (as the inline site did), NOT off the hot path.
      const social = world.socialInfo;
      const friendNames = social
        ? new Set(social.friends.filter((f) => f.online).map((f) => f.name))
        : null;
      // Both sets are ONLINE-only, the rule the world map already applies: a
      // friend or guildmate whose presence setting hides them from this viewer
      // (server/presence_privacy.ts) arrives offline and gets no dot.
      const guildNames = social?.guild
        ? new Set(social.guild.members.filter((m) => m.online).map((m) => m.name))
        : null;
      const partyPids = world.partyInfo ? new Set(world.partyInfo.members.map((m) => m.pid)) : null;
      // The same roster as a list, the shape the corpse indicator's rights
      // check consumes (the VIEWER's party, handed over as the tapper's only
      // when the tapper is on it). A per-call temporary like the Sets above.
      const viewerPartyIds = world.partyInfo ? world.partyInfo.members.map((m) => m.pid) : null;
      // Thornhollow Fields fairness: inside a live match the friend/guild dot is a
      // through-wall tracker, so a guildmate seated on the ENEMY roster would hand one
      // side a live position feed the other side cannot have. Suppress every marker
      // this core would otherwise emit for an enemy-team pid (the ally dot, and the
      // party disc/arrow for the party path, which a cross-team queue could reach).
      // Matched BY PID (match.players[].pid is the player entity id, the same identity
      // partyPids compares against), never by name, so a rename or an impostor name
      // cannot re-open it. Same-team friends and guildmates keep their dots.
      const bgMatch = world.bgInfo?.match ?? null;
      const bgEnemyPids = bgMatch
        ? new Set(bgMatch.players.filter((bp) => bp.team !== bgMatch.myTeam).map((bp) => bp.pid))
        : null;

      // Quest-marker inputs (the shared quest_marker_kind rule), resolved
      // lazily ONCE per build on the first in-rim NPC: craftingIdentity is a
      // per-access allocation on the offline Sim, so the common no-nearby-NPC
      // frame skips it entirely (the bestToolTiers memo shape below).
      let questMarkerCtx: {
        questsDone: ReadonlySet<string>;
        cadenceBlocked: ReadonlySet<string> | undefined;
      } | null = null;

      for (const e of world.entities.values()) {
        if (e.id === p.id) continue;
        const dx = -(e.pos.x - p.pos.x) * pxPerYard; // +X is map-left
        const dz = -(e.pos.z - p.pos.z) * pxPerYard;
        const dist2 = dx * dx + dz * dz;
        if (dist2 > clipRadius2) continue;
        const mx = half + dx;
        const my = half + dz;
        if (e.kind === 'player' && !partyPids?.has(e.id) && !bgEnemyPids?.has(e.id)) {
          const isFriend = friendNames?.has(e.name) ?? false;
          const isGuild = !isFriend && (guildNames?.has(e.name) ?? false);
          if ((isFriend || isGuild) && centerFits(dist2, S, clearance.ally)) {
            dynamicMarkers.push({ kind: 'ally', mx, my, ally: isFriend ? 'friend' : 'guild' });
          }
        } else if (e.kind === 'npc') {
          if (!questMarkerCtx) {
            const blocked = world.craftingIdentity?.cadenceBlockedQuests;
            questMarkerCtx = {
              questsDone: world.questsDone,
              cadenceBlocked: blocked && blocked.length > 0 ? new Set(blocked) : undefined,
            };
          }
          let folded: NpcMarkerVariant = 'none';
          for (const q of e.questIds) {
            const quest = QUESTS[q];
            if (!quest) continue;
            const kind = ambientNpcQuestMarkerKind(
              quest,
              e.templateId,
              world.questState(q),
              questMarkerCtx.questsDone,
              questMarkerCtx.cadenceBlocked,
            );
            // The gray in-progress state is nameplate-only. Filtered PER
            // QUEST before the fold (the map's questGiverNpcMarkers does the
            // same), never folded then collapsed: 'active' outranks
            // 'cooldown', so folding it in would swallow a cooldown mark
            // this surface DOES draw whenever the same NPC also holds an
            // in-progress turn-in (all four profession masters do).
            if (kind === 'active') continue;
            // No cast: the generic fold keeps the narrowed union, so removing
            // the guard above is a compile error, not a comment violation.
            folded = strongerQuestMarker<NpcMarkerVariant>(folded, kind);
            if (folded === 'ready') break; // nothing outranks the '?'
          }
          const glyph: NpcGlyph = folded === 'ready' ? '?' : folded === 'none' ? '•' : '!';
          const npcClearance =
            folded === 'none'
              ? clearance['neutral-npc']
              : minimapPaintedMarkerClearance(
                  MAP_MARKER_SIZES[
                    folded === 'cooldown'
                      ? compact
                        ? 'minimapQuestCooldownCompact'
                        : 'minimapQuestCooldown'
                      : compact
                        ? 'minimapQuestCompact'
                        : 'minimapQuest'
                  ],
                );
          if (!centerFits(dist2, S, npcClearance)) continue;
          // Quest punctuation is deferred until after static resources and
          // services. Profession masters stand only a few yards from their
          // stations, so this draw-order contract keeps an actionable !/? on
          // top of the larger painted station marker.
          npcMarkers.push({ kind: 'npc', mx, my, glyph, marker: folded });
        } else if (e.kind === 'object') {
          if (
            !vaultPortalVisible(
              e,
              world.playerId,
              world.partyInfo,
              (world as { characterId?: number }).characterId,
            )
          )
            continue;
          // A quest collectable this viewer is not on the quest for draws nothing at
          // all, in any layer: it is not in the 3D scene either (the renderer withholds
          // its view), so any blip would point at empty ground.
          if (isQuestGatedGroundObjectHidden(e, world.questLog)) continue;
          const semantic = classifyMapObjectMarker(e, { delveRun: world.delveRun });
          if (semantic) {
            if (semantic.kind === 'dungeon') {
              const size = MAP_MARKER_SIZES[compact ? 'minimapDungeonCompact' : 'minimapDungeon'];
              if (!centerFits(dist2, S, minimapPaintedMarkerClearance(size))) continue;
              markers.push({
                kind: 'portal',
                mx,
                my,
                portal: semantic.role === 'exit' ? 'dungeon-exit' : 'dungeon-entrance',
              });
              continue;
            }
            const marker: Extract<MinimapMarker, { kind: 'semantic-object' }> = {
              kind: 'semantic-object',
              mx,
              my,
              semantic,
            };
            const semanticArt = semanticMapMarkerArt(semantic);
            const semanticClearance = semanticArt
              ? minimapPaintedMarkerClearance(
                  MAP_MARKER_SIZES[mapMarkerSizeForSemantic('minimap', compact, semanticArt)],
                )
              : clearance['semantic-fallback'];
            if (!centerFits(dist2, S, semanticClearance)) continue;
            const layer = mapMarkerSemanticLayer(semantic);
            if (layer === 'mechanic') mechanicMarkers.push(marker);
            else if (layer === 'reward') rewardMarkers.push(marker);
            else navigationMarkers.push(marker);
          } else if (
            e.templateId === 'mailbox' ||
            e.templateId === EASTBROOK_NOTICEBOARD_TEMPLATE_ID
          ) {
            const size = MAP_MARKER_SIZES[compact ? 'minimapServiceCompact' : 'minimapService'];
            if (!centerFits(dist2, S, minimapPaintedMarkerClearance(size))) continue;
            markers.push({
              kind: 'service',
              mx,
              my,
              service:
                e.templateId === EASTBROOK_NOTICEBOARD_TEMPLATE_ID ? 'noticeboard' : 'mailbox',
            });
          } else if (e.lootable && centerFits(dist2, S, clearance['object-loot'])) {
            dynamicMarkers.push({ kind: 'object-loot', mx, my });
          }
        } else if (
          e.kind === 'mob' &&
          e.hostile &&
          !e.dead &&
          centerFits(dist2, S, clearance.mob)
        ) {
          dynamicMarkers.push({ kind: 'mob', mx, my, aggro: e.aggroTargetId === p.id });
        } else if (e.kind === 'mob' && e.hostile && e.lootable) {
          // Ordinary loot for THIS viewer wins the square; a body that only
          // has an open harvest left draws the pelt; a body offering neither
          // (a claimed harvest in its grace window, a stranger's owner-locked
          // pool, an expired corpse) draws nothing, lootable or not.
          const indicator = corpseIndicatorFor(e, p.id, viewerPartyIds);
          if (indicator === 'loot' && centerFits(dist2, S, clearance['mob-loot'])) {
            dynamicMarkers.push({ kind: 'mob-loot', mx, my });
          } else if (indicator === 'harvest' && centerFits(dist2, S, clearance['mob-harvest'])) {
            dynamicMarkers.push({ kind: 'mob-harvest', mx, my });
          }
        }
      }

      // Gatherable world nodes (issue 1124): static content positions (never entities), each
      // classified ready/cooldown for THIS viewer only via nodeHarvestableByMe.
      // Built-in geography: an authored map has none, so its minimap draws no
      // phantom node dots where the shipped world's veins happen to sit.
      const gatherNodes = activeGatherNodes();
      // `locked` memoizes the wield-filtered usable-tool scan per profession,
      // lazily on the first in-rim node: the common no-nearby-node frame
      // skips the scan entirely at the minimap's 10Hz cadence. The memo is a
      // per-build temporary (like the membership Sets above), so a tool
      // picked up between frames re-resolves next build.
      let bestToolTiers: Map<GatheringProfessionId, number> | null = null;
      // Resolved ONCE beside the memo: the offline gatheringProficiency
      // getter copies the live map per access, so reading it per profession
      // would allocate per build. Same lazy shape as the memo itself.
      let proficiency: Readonly<Record<string, number>> | undefined;
      for (const node of gatherNodes) {
        const dx = -(node.pos.x - p.pos.x) * pxPerYard;
        const dz = -(node.pos.z - p.pos.z) * pxPerYard;
        const dist2 = dx * dx + dz * dz;
        if (dist2 > clipRadius2) continue;
        bestToolTiers ??= new Map();
        const professionId = NODE_HARVEST_TABLE[node.type].professionId;
        let best = bestToolTiers.get(professionId);
        if (best === undefined) {
          proficiency ??= world.gatheringProficiency;
          best = viewerUsableToolTier(world, professionId, proficiency);
          bestToolTiers.set(professionId, best);
        }
        const ready = world.nodeHarvestableByMe(node.id);
        const locked = !canGatherTier(best, node.tier);
        const gatherSize =
          MAP_MARKER_SIZES[
            ready
              ? locked
                ? compact
                  ? 'minimapGatherReadyLockedCompact'
                  : 'minimapGatherReadyLocked'
                : compact
                  ? 'minimapGatherReadyCompact'
                  : 'minimapGatherReady'
              : locked
                ? compact
                  ? 'minimapGatherCooldownLockedCompact'
                  : 'minimapGatherCooldownLocked'
                : compact
                  ? 'minimapGatherCooldownCompact'
                  : 'minimapGatherCooldown'
          ];
        if (!centerFits(dist2, S, minimapPaintedMarkerClearance(gatherSize))) continue;
        markers.push({
          kind: 'gather-node',
          mx: half + dx,
          my: half + dz,
          type: node.type,
          ready,
          locked,
        });
      }

      for (const school of world.fishingSchools ?? []) {
        const dx = -(school.x - p.pos.x) * pxPerYard;
        const dz = -(school.z - p.pos.z) * pxPerYard;
        const dist2 = dx * dx + dz * dz;
        if (dist2 > clipRadius2) continue;
        const size = MAP_MARKER_SIZES[compact ? 'minimapGatherReadyCompact' : 'minimapGatherReady'];
        if (!centerFits(dist2, S, minimapPaintedMarkerClearance(size))) continue;
        const { ready, locked } = fishingSchoolStateFor(world, school);
        markers.push({
          kind: 'gather-node',
          mx: half + dx,
          my: half + dz,
          type: 'fish',
          prizedItemId: school.prizedItemId,
          rich: school.rich,
          ready,
          locked,
        });
      }

      // Crafting stations (Professions 2.0): positions come through IWorld so
      // custom maps cannot inherit fixed built-in Eastbrook markers.
      for (const station of world.stationPlacements) {
        const dx = -(station.pos.x - p.pos.x) * pxPerYard;
        const dz = -(station.pos.z - p.pos.z) * pxPerYard;
        const size = MAP_MARKER_SIZES[compact ? 'minimapStationCompact' : 'minimapStation'];
        if (!centerFits(dx * dx + dz * dz, S, minimapPaintedMarkerClearance(size))) continue;
        markers.push({
          kind: 'station',
          mx: half + dx,
          my: half + dz,
          stationId: station.id,
          type: station.type,
        });
      }

      // Farming garden beds: the same static-content read as the stations
      // above, through IWorld so a custom map inherits no built-in patch. The
      // pin marks the SITE (the patch anchor, its bed grid's centroid), never
      // an individual bed and never this viewer's plot state, so it is one
      // marker per patch in range on every host.
      for (const patch of world.farmPatches) {
        const dx = -(patch.x - p.pos.x) * pxPerYard;
        const dz = -(patch.z - p.pos.z) * pxPerYard;
        const size = compact ? FARM_PATCH_MARKER_SIZE_COMPACT : FARM_PATCH_MARKER_SIZE;
        if (!centerFits(dx * dx + dz * dz, S, minimapPaintedMarkerClearance(size))) continue;
        markers.push({
          kind: 'farm-patch',
          mx: half + dx,
          my: half + dz,
          patchId: patch.id,
        });
      }

      // Entity-free shipped routes use the same radial cull as every nearby
      // world marker. The table and staging array are module/core-owned, so the
      // 10Hz scan creates only the marker records that will actually draw.
      for (const site of STABLE_MAP_NAVIGATION_LANDMARKS) {
        const dx = -(site.x - p.pos.x) * pxPerYard;
        const dz = -(site.z - p.pos.z) * pxPerYard;
        const size = MAP_MARKER_SIZES[compact ? 'minimapNavigationCompact' : 'minimapNavigation'];
        if (!centerFits(dx * dx + dz * dz, S, minimapPaintedMarkerClearance(size))) continue;
        stableNavigationMarkers.push({
          kind: 'stable-navigation',
          mx: half + dx,
          my: half + dz,
          navigation: site.kind,
        });
      }

      // Painted civic/resource/portal art can be wider than the old procedural
      // dots. Emit the live entity layer only after every static painting, so a
      // collocated hostile, ally, loose object, or lootable mob corpse remains
      // visible. The staging array is core-owned and the indexed drain allocates
      // nothing; its order is the stable world.entities iteration order.
      for (let i = 0; i < dynamicMarkers.length; i++) markers.push(dynamicMarkers[i]);

      // Puzzle mechanics sit over ordinary dynamics; rewards remain above
      // mechanics, and navigation above rewards so an open route cannot
      // disappear under a nearby chest. These arrays are core-owned and drained
      // by index: no per-build sorting or category-array allocation is introduced.
      for (let i = 0; i < mechanicMarkers.length; i++) markers.push(mechanicMarkers[i]);
      for (let i = 0; i < rewardMarkers.length; i++) markers.push(rewardMarkers[i]);
      for (let i = 0; i < stableNavigationMarkers.length; i++) {
        markers.push(stableNavigationMarkers[i]);
      }
      for (let i = 0; i < navigationMarkers.length; i++) markers.push(navigationMarkers[i]);

      // World quests are a compact emblem only on the circular minimap. Their
      // objective radius is intentionally withheld until this emblem is selected
      // and the zone map opens.
      const worldQuestClearance = compact ? 10 : 7;
      // The player's board: a rerolled-in quest replaces the one it displaced.
      const worldQuests = playerActiveWorldQuests({
        worldQuestCycle: world.worldQuestCycle,
        worldQuestReplacements: world.worldQuestReplacements ?? {},
      });
      for (const quest of worldQuests) {
        if (p.level < quest.minLevel) continue;
        const progress = world.worldQuestLog.get(quest.id);
        if (worldQuestReadsCompleted(progress)) continue;
        const isGlider = quest.objective.type === 'glider';
        const position = isGlider ? GLIDER_NPC_DEF.pos : quest.area;
        const dx = -(position.x - p.pos.x) * pxPerYard;
        const dz = -(position.z - p.pos.z) * pxPerYard;
        const distance = Math.hypot(dx, dz);
        const rim = minimapSafeCenterRadius(S, worldQuestClearance);
        if (distance > rim + (isGlider ? 0 : quest.area.radius) * pxPerYard) continue;
        const scale = distance > rim ? rim / distance : 1;
        markers.push({
          kind: 'world-quest',
          mx: half + dx * scale,
          my: half + dz * scale,
          questId: quest.id,
          zoneId: quest.zoneId,
          state: worldQuestReadsActive(progress) ? 'active' : 'available',
        });
      }

      // A world-boss lockout is the completion record: once personal loot is
      // taken, the boss marker disappears until the shared raid reset. The boss
      // has one authored point, so only that point entering the minimap is shown.
      let raidLockouts: ReturnType<IWorld['raidLockouts']> | null = null;
      for (const boss of WORLD_BOSSES) {
        if (!world.worldBossActive?.(boss.templateId)) continue;
        raidLockouts ??= world.raidLockouts();
        if (raidLockouts.some((lockout) => lockout.id === worldBossLockoutId(boss.templateId))) {
          continue;
        }
        const dx = -(boss.pos.x - p.pos.x) * pxPerYard;
        const dz = -(boss.pos.z - p.pos.z) * pxPerYard;
        const distance = Math.hypot(dx, dz);
        const rim = minimapSafeCenterRadius(S, worldQuestClearance);
        if (distance > rim) continue;
        markers.push({
          kind: 'world-boss',
          mx: half + dx,
          my: half + dz,
          bossId: boss.templateId,
          zoneId: zoneAt(boss.pos.x, boss.pos.z).id,
        });
      }

      // Preserve the true circle; clamp only its skull so an approaching
      // player can identify the boundary before crossing it.
      const hill = world.hillInfo;
      if (hill && minimapMode(world) === 'overworld') {
        const dx = -(hill.x - p.pos.x) * pxPerYard;
        const dz = -(hill.z - p.pos.z) * pxPerYard;
        const radius = hill.radius * pxPerYard;
        const distance = Math.hypot(dx, dz);
        if (distance <= clipRadius + radius) {
          // Include the warning ring and stroke in the clearance.
          const rim = minimapSafeCenterRadius(S, compact ? 10 : 12);
          const skull =
            distance > rim
              ? {
                  mx: half + (dx * rim) / distance,
                  my: half + (dz * rim) / distance,
                }
              : undefined;
          markers.push({
            kind: 'hill',
            mx: half + dx,
            my: half + dz,
            radius,
            phase: hill.phase,
            ...(skull ? { skull } : {}),
          });
        }
      }

      // Navigation-critical dynamic markers paint over the larger static
      // paintings and the ordinary live-entity layer. Preserve the established
      // top stack: corpse, party, NPC punctuation, then the local player.
      // The local player's own corpse is clamped to the rim when off-map.
      if (p.ghost && p.corpsePos) {
        const dx = -(p.corpsePos.x - p.pos.x) * pxPerYard;
        const dz = -(p.corpsePos.z - p.pos.z) * pxPerYard;
        const dist = Math.hypot(dx, dz);
        const corpseRim = minimapSafeCenterRadius(S, clearance.corpse);
        if (dist > corpseRim) {
          const ang = Math.atan2(dz, dx);
          markers.push({
            kind: 'corpse',
            mx: half + Math.cos(ang) * corpseRim,
            my: half + Math.sin(ang) * corpseRim,
          });
        } else {
          markers.push({ kind: 'corpse', mx: half + dx, my: half + dz });
        }
      }

      // Party members: class-colored. On-map allies are proximity-scaled discs;
      // allies past the rim pin to the edge as arrows pointing the way to regroup.
      // This iterates partyInfo.members, a different collection from entities.
      const party = world.partyInfo;
      if (party) {
        for (const m of party.members) {
          if (m.pid === p.id) continue;
          if (bgEnemyPids?.has(m.pid)) continue; // enemy-team pid: never tracked (see above)
          const dx = -(m.x - p.pos.x) * pxPerYard;
          const dz = -(m.z - p.pos.z) * pxPerYard;
          const dist = Math.hypot(dx, dz);
          const ang = Math.atan2(dz, dx);
          const dead = m.dead !== 0;
          const discRim = minimapSafeCenterRadius(S, clearance['party-disc']);
          const arrowRim = minimapSafeCenterRadius(S, clearance['party-arrow']);
          if (dist > discRim) {
            markers.push({
              kind: 'party-arrow',
              mx: half + Math.cos(ang) * arrowRim,
              my: half + Math.sin(ang) * arrowRim,
              angle: ang,
              cls: m.cls,
              dead,
            });
          } else {
            markers.push({
              kind: 'party-disc',
              mx: half + dx,
              my: half + dz,
              radius: PARTY_DISC_MAX_RADIUS - (dist / discRim) * PARTY_DISC_RADIUS_RANGE,
              cls: m.cls,
              dead,
              pip: !dead,
            });
          }
        }
      }

      for (let i = 0; i < npcMarkers.length; i++) markers.push(npcMarkers[i]);

      // The local player's facing arrow, drawn last at the centre.
      markers.push({ kind: 'player', mx: half, my: half, angle: -p.facing });
      return model;
    },
  };
}
