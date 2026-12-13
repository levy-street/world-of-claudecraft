// A school of fish as the map, minimap and hover tooltip read it. Pure: every
// fact comes through IWorld, and the gates are the sim's own.

import { ITEMS } from '../../../sim/data';
import {
  type FishingSchoolView,
  SCHOOL_CAST_RADIUS,
  schoolAt,
} from '../../../sim/professions/fishing_schools';
import { bestOwnedGatherToolTier, canGatherTier } from '../../../sim/professions/tools';
import { waterLevel } from '../../../sim/world';
import type { IWorld } from '../../../world_api';

/** Schools share the gather-node id channel of the map and hover tooltips. */
const SCHOOL_ID_PREFIX = 'school:';

export function schoolMarkerId(schoolId: number): string {
  return `${SCHOOL_ID_PREFIX}${schoolId}`;
}

type SchoolReads = Pick<
  IWorld,
  'fishingSchools' | 'fishedOutSchools' | 'inventory' | 'gatheringProficiency'
>;

/** The school a marker id names, or null for a node id or a gone school. */
export function schoolByMarkerId(world: SchoolReads, id: string): FishingSchoolView | null {
  if (!id.startsWith(SCHOOL_ID_PREFIX)) return null;
  const schoolId = Number(id.slice(SCHOOL_ID_PREFIX.length));
  return world.fishingSchools.find((s) => s.id === schoolId) ?? null;
}

export interface FishingSchoolState {
  /** The viewer still has fish to take here. */
  ready: boolean;
  rodShort: boolean;
  skillShort: boolean;
  locked: boolean;
}

export function fishingSchoolStateFor(
  world: SchoolReads,
  school: FishingSchoolView,
): FishingSchoolState {
  const rodShort = !canGatherTier(
    bestOwnedGatherToolTier(world.inventory, 'fishing', ITEMS),
    school.rodTier,
  );
  const skillShort = (world.gatheringProficiency.fishing ?? 0) < school.skill;
  return {
    ready: !world.fishedOutSchools.includes(school.id),
    rodShort,
    skillShort,
    locked: rodShort || skillShort,
  };
}

/** The school under the cursor: where the click ray meets the water surface. */
export function schoolMarkerIdAtScreen(
  world: SchoolReads,
  picking: { groundPoint(x: number, y: number, planeY: number): { x: number; z: number } | null },
  clientX: number,
  clientY: number,
  viewer: { x: number; z: number },
): string | null {
  if (world.fishingSchools.length === 0) return null;
  const hit = picking.groundPoint(clientX, clientY, waterLevel());
  // Past hover range the flat plane runs under hills and walls.
  if (!hit || Math.hypot(hit.x - viewer.x, hit.z - viewer.z) > 45 + SCHOOL_CAST_RADIUS) return null;
  const school = schoolAt(world.fishingSchools, hit.x, hit.z);
  return school ? schoolMarkerId(school.id) : null;
}
