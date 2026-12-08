import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  eastbrookGrassExclusions,
  insideDressingExclusion,
  insideEastbrookGrassExclusion,
  insideGrassHubExclusion,
  insidePavedGrassExclusion,
} from '../src/render/foliage_core';
import { BUILTIN_WORLD, PROPS } from '../src/sim/data';
import { DAWNHOLD, DAWNHOLD_APRON, DAWNHOLD_COURT } from '../src/sim/dawnhold_layout';
import { EASTBROOK_LAYOUT, localToWorld } from '../src/sim/eastbrook_layout';
import { HIGHWATCH_LAYOUT } from '../src/sim/highwatch_layout';
import { tavernGroundsRects } from '../src/sim/mirefen_tavern_grounds';
import { PAINTED_TOWNS } from '../src/sim/painted_towns';
import {
  EASTBROOK_NOTICEBOARD_ASSET_ID,
  EASTBROOK_NOTICEBOARD_INTERACTION_RADIUS,
  EASTBROOK_NOTICEBOARD_NATIVE_DIMENSIONS,
  EASTBROOK_NOTICEBOARD_TEMPLATE_ID,
  type NoticeboardDef,
} from '../src/sim/types';

const PADDING = 0.35;
const BOUNDARY_EPSILON = 0.01;
const BUILTIN_NOTICEBOARDS = BUILTIN_WORLD.services?.noticeboards ?? [];

describe('Eastbrook town grass exclusion', () => {
  it('snapshots every built-in town footprint, service apron, civic prop, and wall chord', () => {
    const exclusions = eastbrookGrassExclusions(PROPS.buildings, true, BUILTIN_NOTICEBOARDS);
    // Eastbrook's board plus the Proving Shore tutorial island's camp
    // signpost (content/noticeboards.ts): the island board rides the same
    // canonical def, so it enters the built-in service list and earns its
    // own grass exclusion like any other civic prop.
    // Includes the glider rankings sign at the mountain wharf.
    expect(BUILTIN_NOTICEBOARDS).toHaveLength(16);
    // Includes Eastbrook footprints plus Fenbridge rebuild aprons (see fenbridge_layout).
    // Re-pinned 2026-08: the harbor-move layout v3 retired the ring wall
    // (d19aa33f76, docs/design/eastbrook-revamp/site-plan.md), dropping the
    // 26 wall-chord OBB exclusions. Re-pinned again for round 3: the grown
    // lots and the inn lane left the count alone, but the three promoted
    // homes (eastbrook_home_market, eastbrook_home_east, eastbrook_home_rise)
    // each add a footprint OBB and an apron circle (64 obb + 29 circle).
    // Re-pinned for round 4: the preserved Grand Armoury retired from
    // placement (preservedBuildings is empty), so its footprint OBB and
    // service-apron circle left the snapshot (63 obb + 28 circle). The
    // barracks garrison that took the lot is a zone1 decor prop, outside
    // this layout-derived snapshot by design.
    // Re-pinned for round 6: eastbrook_home_rise was removed from the layout
    // after live review, taking its footprint OBB and service-apron circle
    // with it (62 obb + 27 circle). The wrought-iron churchyard enclosure
    // that now holds its lot is a zone1 decor prop, so it does not come back
    // into this snapshot. Re-pinned again for the same round's harbour
    // quarter: the town gained three coastal buildings along the dock road,
    // and each one contributes exactly two rows, a footprint OBB and a
    // service-apron circle (65 obb + 30 circle). The island signpost's board
    // and reading-spot exclusions add two more on top.
    // The 13 town guild boards (content/noticeboards.ts, one per hub
    // settlement) each add a footprint and a reading-spot exclusion: 26 more.
    // The glider sign adds its footprint and reading-spot exclusions too.
    // Re-pinned 2026-10 for the Tidehold rebuild: six placed buildings replaced
    // the eleven kit shells (src/render/eastbrook_placed_building.ts). Each
    // building still contributes exactly two rows, a rectangle and a
    // service-apron circle, so five fewer buildings is ten fewer rows
    // (125 to 115). The rectangle is no longer the wall box: a placed building
    // clears its whole REACH (porch, stair, awning and eaves), pinned below.
    // Re-pinned 2026-10 for the painted Fenbridge: its seven kit lots became
    // five placed buildings (two rows each, four fewer) and its boardwalks
    // run down the main street only (twelve modules to ten, two fewer):
    // 115 to 109.
    // Re-pinned 2026-10 for the open Fenbridge: the palisade and its gate
    // arches came down, taking the sixteen wing OBBs and the eight gate-jamb
    // OBBs with them: 109 to 85.
    // Re-pinned 2026-10 for the painted Highwatch: its five placed buildings
    // clear their reach and door apron the Fenbridge way (two rows each; its
    // old kit houses had none): 85 to 95.
    // The Mirefen tavern keeps grass off its floor: the hall, the wing, the tower and the
    // porch with its steps (mirefenTavernGrassExclusions): 4 more, and one per rectangle of
    // its grounds (sim/mirefen_tavern_grounds.ts tavernGroundsRects: the forecourt, the stable
    // and each piece outside). On its own branch that was 129 plus the grounds (the release's
    // 125 plus 4); merged with the rebuilt towns above: 95 plus 4, plus the grounds.
    // The painted towns (sim/painted_towns/) clear their buildings the Highwatch way: two
    // rows each, the reach and the door apron (their old kit houses had none), so the
    // count follows the town list rather than a re-pin per town.
    // Re-pinned 2026-10 for the Highwatch adventurers' guild at the old stable yard: one
    // more placed building, its reach and its door apron: 2 more, 101 plus the grounds.
    // Re-pinned for the painted inn: the two stone flower tubs on the terrace's corners came
    // out of its grounds, taking their rectangles with them: 27 to 25.
    const painted = PAINTED_TOWNS.flatMap((town) => town.buildings);
    // The 3 added north Fenbridge cottages (fenbridge_touchup.ts) also clear
    // their reach and service apron (two rows each, six more: 99 to 105; Lantern Hall adds two more).
    expect(exclusions).toHaveLength(107 + tavernGroundsRects().length + 2 * painted.length);
    expect(tavernGroundsRects().length).toBe(25);
    for (const building of [...HIGHWATCH_LAYOUT.buildings, ...painted]) {
      expect(exclusions.some((item) => item.id === building.id)).toBe(true);
      expect(exclusions.some((item) => item.id === `${building.id}:serviceApron`)).toBe(true);
    }
    for (const id of [
      'mirefen_tavern:hall',
      'mirefen_tavern:wing',
      'mirefen_tavern:tower',
      'mirefen_tavern:porch',
    ]) {
      expect(exclusions.some((item) => item.id === id)).toBe(true);
    }
    // the hearth in the middle of the hall has no grass
    expect(insideEastbrookGrassExclusion(exclusions, -14.6, 408, PADDING)).toBe(true);
    expect(exclusions.some((item) => item.id.startsWith('eastbrook_grand_armoury'))).toBe(false);
    expect(EASTBROOK_LAYOUT.buildings).toHaveLength(6);
    for (const building of [
      ...EASTBROOK_LAYOUT.preservedBuildings,
      ...EASTBROOK_LAYOUT.buildings,
    ]) {
      expect(exclusions.some((item) => item.id === building.id)).toBe(true);
      expect(exclusions.some((item) => item.id === `${building.id}:serviceApron`)).toBe(true);
      expect(
        insideEastbrookGrassExclusion(
          exclusions,
          building.position.x,
          building.position.z,
          PADDING,
        ),
      ).toBe(true);
      expect(
        insideEastbrookGrassExclusion(
          exclusions,
          building.frontStandingPoint.x,
          building.frontStandingPoint.z,
          PADDING,
        ),
      ).toBe(true);
    }
    for (const building of EASTBROOK_LAYOUT.buildings) {
      // The building's own rectangle IS its reach, row for row, and there is
      // exactly one of it.
      const own = exclusions.filter((item) => item.id === building.id);
      expect(own, building.id).toEqual([
        {
          kind: 'obb',
          id: building.id,
          x: building.reach.center.x,
          z: building.reach.center.z,
          halfWidth: building.reach.halfWidth,
          halfDepth: building.reach.halfDepth,
          rotation: building.reach.rotation,
        },
      ]);
      // That one rectangle, on its own and with no padding, covers everything
      // the model stands on: its anchor, the four corners of its reach, the
      // four corners of its wall box and every corner of every annex (the bell
      // tower, the strongroom, the forge shelter). A hair inside each corner,
      // because the test is a strict inequality.
      const covered = (point: { x: number; z: number }): boolean =>
        insideEastbrookGrassExclusion(own, point.x, point.z, 0);
      const cornersOf = (
        rect: {
          center: { x: number; z: number };
          halfWidth: number;
          halfDepth: number;
          rotation: number;
        },
        inset: number,
      ) =>
        [
          [1, 1],
          [1, -1],
          [-1, 1],
          [-1, -1],
        ].map(([signX, signZ]) =>
          localToWorld(
            rect.center,
            rect.rotation,
            signX * (rect.halfWidth - inset),
            signZ * (rect.halfDepth - inset),
          ),
        );
      expect(covered({ x: building.placement.x, z: building.placement.z }), building.id).toBe(true);
      const reachCorners = cornersOf(building.reach, 1e-6);
      for (const corner of reachCorners) expect(covered(corner), `${building.id} reach`).toBe(true);
      for (const corner of cornersOf(building.footprint, 0)) {
        expect(covered(corner), `${building.id} walls`).toBe(true);
      }
      expect(building.annexes.length, `${building.id} annexes`).toBeGreaterThan(0);
      for (const annex of building.annexes) {
        for (const corner of cornersOf(annex, 0)) expect(covered(corner), annex.id).toBe(true);
      }
      // And it stops at the reach: a step past each corner is open ground.
      for (const corner of cornersOf(building.reach, -0.01)) {
        expect(covered(corner), `${building.id} past the reach`).toBe(false);
      }
      // The wall box alone would not have covered it: every reach corner
      // stands outside the padded wall box, where grass grew through the
      // porch and the forge deck.
      const wallsOnly = [
        {
          kind: 'obb' as const,
          id: building.id,
          x: building.footprint.center.x,
          z: building.footprint.center.z,
          halfWidth: building.footprint.halfWidth,
          halfDepth: building.footprint.halfDepth,
          rotation: building.footprint.rotation,
        },
      ];
      for (const corner of reachCorners) {
        expect(
          insideEastbrookGrassExclusion(wallsOnly, corner.x, corner.z, PADDING),
          `${building.id} reach corner outside the walls`,
        ).toBe(false);
      }
    }
  });

  it('pins the literal exclusion dimensions for the complete replacement layout', () => {
    const exclusions = eastbrookGrassExclusions(PROPS.buildings, true, BUILTIN_NOTICEBOARDS);
    const byId = new Map(exclusions.map((exclusion) => [exclusion.id, exclusion]));
    // Re-pinned 2026-08 round 3: every kit building grew so its door reads
    // at player height (the chapel is a bespoke asset and stays as shipped),
    // and the three promoted homes carry first-class lots of their own now.
    // Round 4 retired the Grand Armoury row with its placement, and round 6
    // retired the eastbrook_home_rise row the same way when the house came
    // out of the layout after live review. Round 6 also grew the table by
    // three rows when the town gained the coastal harbour-quarter buildings,
    // including the first hexb_market lot Eastbrook has ever seated.
    // Re-pinned 2026-10 for the Tidehold rebuild: six placed buildings replaced
    // the eleven kit shells (src/render/eastbrook_placed_building.ts), so the
    // table is six rows, and each is the half extents of the building's REACH
    // (the whole model at the placed size, measured off the shipped file by
    // tests/eastbrook_placed_buildings.test.ts), no longer its wall box: the
    // bank's 23.4 by 16.24 walls sit under a 29.39 by 25.79 clearing.
    // Re-pinned for the World of ClaudeCraft Studio map's arrangement: each
    // reach is the model's own authored bounds carried to the size the
    // building stands at, so the half extents are exact rather than rounded
    // at the placed size, and the apothecary's shop stands grand at 1.5.
    const expectedObbDimensions = {
      eastbrook_bank: [14.694355, 12.895155],
      eastbrook_smithy: [12.86805, 7.598565],
      eastbrook_inn: [14.721395, 10.919805000000002],
      eastbrook_chapel: [12.253475000000002, 15.7378],
      eastbrook_apothecary: [9.753, 9.150075000000001],
      eastbrook_quay_cottage: [9.757995, 7.604805],
    } as const;
    expect(Object.keys(expectedObbDimensions)).toEqual(
      EASTBROOK_LAYOUT.buildings.map((building) => building.id),
    );
    for (const [id, [halfWidth, halfDepth]] of Object.entries(expectedObbDimensions)) {
      expect(byId.get(id)).toMatchObject({ kind: 'obb', halfWidth, halfDepth });
      expect(byId.get(`${id}:serviceApron`)).toMatchObject({ kind: 'circle', radius: 1.5 });
    }
    // None of the retired lots left a row behind.
    for (const id of [
      'eastbrook_weaving_workshop',
      'eastbrook_toolworks',
      'eastbrook_home_market',
      'eastbrook_home_east',
      'eastbrook_quayside_home',
      'eastbrook_harbour_market',
      'eastbrook_dock_home',
    ]) {
      expect(byId.has(id), id).toBe(false);
      expect(byId.has(`${id}:serviceApron`), id).toBe(false);
    }
    // Round 7 replaced the well beacon with the Realm Builder monument on the
    // same point, and round 8 doubled it: the exclusion is the sculpt's own
    // tight cylinder at that size, not the beacon's looser 1.5.
    expect(byId.get('eastbrook_realm_builder_monument')).toMatchObject({
      kind: 'circle',
      radius: 3.19,
    });
    expect(byId.get('eastbrook_noticeboard')).toMatchObject({
      kind: 'obb',
      halfWidth: 1.2,
      halfDepth: 0.3,
      // Re-pinned 2026-08: the noticeboard was re-laid with the harbor move
      // (d19aa33f76, docs/design/eastbrook-revamp/site-plan.md).
      rotation: -2.17084654019665,
    });
    expect(byId.get('eastbrook_noticeboard:serviceApron')).toMatchObject({
      kind: 'circle',
      radius: 1.2,
    });
    expect(byId.has('eastbrook_market_stall_artisans')).toBe(false);

    const dimensionsFor = (ids: readonly string[]) =>
      ids.map((id) => {
        const exclusion = byId.get(id);
        if (exclusion?.kind !== 'obb') throw new Error(`missing OBB ${id}`);
        return [exclusion.halfWidth, exclusion.halfDepth];
      });
    expect(dimensionsFor(EASTBROOK_LAYOUT.civic.benches.map((bench) => bench.id))).toEqual([
      [0.9, 0.3],
      [0.9, 0.3],
      [0.9, 0.3],
    ]);
    expect(dimensionsFor(EASTBROOK_LAYOUT.market.stalls.map((stall) => stall.id))).toEqual([
      [1.4, 1.1],
      [1.4, 1.1],
    ]);
    const fenceDimensions = dimensionsFor(EASTBROOK_LAYOUT.fences.map((fence) => fence.id));
    // Re-pinned 2026-08: the smithy fences moved with the smithy in the
    // harbor move (d19aa33f76, docs/design/eastbrook-revamp/site-plan.md),
    // then re-derived again in round 3 when the yard widened around the
    // grown smithy lot, so the half widths carry fresh float noise.
    expect(fenceDimensions.map(([halfWidth]) => halfWidth)).toEqual([
      0.9000000000000008, 4.7000000000000055, 0.9000000000000008,
    ]);
    expect(fenceDimensions.map(([, halfDepth]) => halfDepth)).toEqual([0.14, 0.14, 0.14]);

    const wallDimensions = dimensionsFor(
      EASTBROOK_LAYOUT.wall.segments.map((segment) => segment.id),
    );
    // Re-pinned 2026-08: the harbor-move layout v3 retired the ring wall
    // (d19aa33f76, docs/design/eastbrook-revamp/site-plan.md); WALL_SEGMENTS
    // is empty, so there are no wall-chord OBBs left to pin.
    expect(wallDimensions).toHaveLength(0);
    expect(wallDimensions.every(([, halfDepth]) => halfDepth === 0.325)).toBe(true);
  });

  it('keeps every exclusion just inside its padded boundary and rejects just outside', () => {
    const exclusions = eastbrookGrassExclusions(PROPS.buildings, true, BUILTIN_NOTICEBOARDS);
    for (const exclusion of exclusions) {
      if (exclusion.kind === 'circle') {
        const boundary = exclusion.radius + PADDING;
        expect(
          insideEastbrookGrassExclusion(
            [exclusion],
            exclusion.x + boundary - BOUNDARY_EPSILON,
            exclusion.z,
            PADDING,
          ),
          `${exclusion.id} circle inside`,
        ).toBe(true);
        expect(
          insideEastbrookGrassExclusion(
            [exclusion],
            exclusion.x + boundary + BOUNDARY_EPSILON,
            exclusion.z,
            PADDING,
          ),
          `${exclusion.id} circle outside`,
        ).toBe(false);
        continue;
      }

      const localXInside = exclusion.halfWidth + PADDING - BOUNDARY_EPSILON;
      const localXOutside = exclusion.halfWidth + PADDING + BOUNDARY_EPSILON;
      const cosine = Math.cos(exclusion.rotation);
      const sine = Math.sin(exclusion.rotation);
      const worldPoint = (localX: number) => ({
        x: exclusion.x + localX * cosine,
        z: exclusion.z - localX * sine,
      });
      const inside = worldPoint(localXInside);
      const outside = worldPoint(localXOutside);
      expect(
        insideEastbrookGrassExclusion([exclusion], inside.x, inside.z, PADDING),
        `${exclusion.id} OBB inside`,
      ).toBe(true);
      expect(
        insideEastbrookGrassExclusion([exclusion], outside.x, outside.z, PADDING),
        `${exclusion.id} OBB outside`,
      ).toBe(false);
    }
  });

  it('keeps grass out of the well and wall while preserving every exact gate opening', () => {
    const exclusions = eastbrookGrassExclusions(PROPS.buildings, true, BUILTIN_NOTICEBOARDS);
    const well = EASTBROOK_LAYOUT.civic.monument;
    expect(
      insideEastbrookGrassExclusion(exclusions, well.position.x, well.position.z, PADDING),
    ).toBe(true);
    for (const segment of EASTBROOK_LAYOUT.wall.segments) {
      expect(
        insideEastbrookGrassExclusion(
          exclusions,
          segment.footprint.center.x,
          segment.footprint.center.z,
          PADDING,
        ),
        segment.id,
      ).toBe(true);
    }
    for (const gate of EASTBROOK_LAYOUT.wall.gates) {
      expect(
        insideEastbrookGrassExclusion(exclusions, gate.crossing.x, gate.crossing.z, PADDING),
        gate.id,
      ).toBe(false);
    }
  });

  it('never injects the canonical layout into a custom world snapshot', () => {
    expect(eastbrookGrassExclusions([], false, [])).toEqual([]);
    // Round 4: the built-in world no longer places the armoury landmark, so
    // the shipped building table contributes nothing to a custom snapshot.
    // A custom world that places the landmark itself still earns exactly its
    // own exclusion, never the fixed canonical coordinates.
    expect(eastbrookGrassExclusions(PROPS.buildings, false)).toHaveLength(0);
    const customArmoury = {
      id: 'eastbrook_grand_armoury',
      kind: 'house',
      landmark: 'eastbrook_grand_armoury',
      x: 140,
      z: 60,
      w: 13,
      d: 9,
      rot: -Math.PI / 2,
    } as const;
    const explicitLandmarkOnly = eastbrookGrassExclusions([customArmoury], false);
    expect(explicitLandmarkOnly).toEqual([
      {
        kind: 'obb',
        id: 'eastbrook_grand_armoury',
        x: 140,
        z: 60,
        halfWidth: 6.5,
        halfDepth: 4.5,
        rotation: -Math.PI / 2,
      },
    ]);
    const bank = EASTBROOK_LAYOUT.buildings[0];
    expect(
      insideEastbrookGrassExclusion(
        explicitLandmarkOnly,
        bank.position.x,
        bank.position.z,
        PADDING,
      ),
    ).toBe(false);

    const customBoard = {
      id: 'custom_noticeboard',
      entityId: 2_000_000_002,
      templateId: EASTBROOK_NOTICEBOARD_TEMPLATE_ID,
      assetId: EASTBROOK_NOTICEBOARD_ASSET_ID,
      name: 'Custom Board',
      x: 120,
      z: -80,
      rotation: 0.25,
      ...EASTBROOK_NOTICEBOARD_NATIVE_DIMENSIONS,
      interactionRadius: EASTBROOK_NOTICEBOARD_INTERACTION_RADIUS,
      frontStandingPoint: { x: 120, z: -78 },
    } satisfies NoticeboardDef;
    expect(eastbrookGrassExclusions([], false, [customBoard])).toEqual([
      {
        kind: 'obb',
        id: 'custom_noticeboard',
        x: 120,
        z: -80,
        halfWidth: 1.2,
        halfDepth: 0.3,
        rotation: 0.25,
      },
      {
        kind: 'circle',
        id: 'custom_noticeboard:serviceApron',
        x: 120,
        z: -78,
        radius: 1.2,
      },
    ]);
  });

  it('uses only the active world hub for grass clearance', () => {
    const customZones = [{ hub: { x: 120, z: -80 } }];
    expect(insideGrassHubExclusion(customZones, 0, 0)).toBe(false);
    expect(insideGrassHubExclusion(customZones, 120, -80)).toBe(true);
    expect(insideGrassHubExclusion(customZones, 134.99, -80)).toBe(true);
    expect(insideGrassHubExclusion(customZones, 135.01, -80)).toBe(false);
  });

  it('uses only active-world hubs and camps for dressing clearance', () => {
    const zones = [{ hub: { x: 120, z: -80, radius: 9 } }];
    const camps = [{ center: { x: -70, z: 95 }, radius: 6 }];
    expect(insideDressingExclusion(zones, camps, 0, 0)).toBe(false);
    expect(insideDressingExclusion(zones, camps, 132.9, -80)).toBe(true);
    expect(insideDressingExclusion(zones, camps, 133.1, -80)).toBe(false);
    expect(insideDressingExclusion(zones, camps, -62.1, 95)).toBe(true);
    expect(insideDressingExclusion(zones, camps, -61.9, 95)).toBe(false);
  });

  it('wires the one-time active-world snapshot into streamed grass', () => {
    const source = readFileSync(new URL('../src/render/foliage.ts', import.meta.url), 'utf8');
    expect(source).toContain('const GRASS_BUILDING_PADDING = 0.35;');
    expect(source).toContain('isBuiltinWorldContent(activeContent)');
    expect(source).toContain('activeContent.services?.noticeboards ?? []');
    expect(source).toContain('insideGrassHubExclusion(activeContent.zones, x, z)');
    // The dressing-spot scatter moved verbatim out of foliage.ts into its own
    // module (the monolith ratchet); the hub/camp exclusion rides with it.
    const dressing = readFileSync(
      new URL('../src/render/foliage_dressing_spots.ts', import.meta.url),
      'utf8',
    );
    expect(source).toContain("from './foliage_dressing_spots'");
    expect(dressing).toContain(
      'insideDressingExclusion(activeContent.zones, activeContent.camps, x, z)',
    );
    expect(source).toMatch(
      /if \(insideEastbrookGrassExclusion\(townExclusions, x, z, GRASS_BUILDING_PADDING\)\)\s*continue;/,
    );
  });
});

describe("Dawnhold's bailey is a castle green", () => {
  // The bailey was one flagstone plane from wall to wall, and for a while every grass
  // system kept off it. It is lawn again (dawnhold_features.ts lays no floor), so the blade
  // carpets run through it like any other lawn of the garden.
  it('is no paving anywhere in the inner court', () => {
    const cx = (DAWNHOLD.wx0 + DAWNHOLD.wx1) / 2;
    const cz = (DAWNHOLD.wz0 + DAWNHOLD.wz1) / 2;
    expect(insidePavedGrassExclusion(cx, cz)).toBe(false);
    // a point in the castle's west yard
    expect(insidePavedGrassExclusion(249.89, 879.83)).toBe(false);
    const reach = DAWNHOLD.wallTh / 2 + 0.5;
    expect(insidePavedGrassExclusion(DAWNHOLD.wx0 - reach + 0.01, cz)).toBe(false);
    expect(insidePavedGrassExclusion(DAWNHOLD.wx1 + reach - 0.01, cz)).toBe(false);
    // nor the walled flower court off the south wall
    const courtX = (DAWNHOLD_COURT.x0 + DAWNHOLD_COURT.x1) / 2;
    const courtZ = (DAWNHOLD.wz1 + DAWNHOLD_COURT.z1) / 2;
    expect(insidePavedGrassExclusion(courtX, courtZ)).toBe(false);
    // only the flagstone apron inside the main gate is
    const apronX = (DAWNHOLD_APRON.x0 + DAWNHOLD_APRON.x1) / 2;
    const apronZ = (DAWNHOLD_APRON.z0 + DAWNHOLD_APRON.z1) / 2;
    expect(insidePavedGrassExclusion(apronX, apronZ)).toBe(true);
    expect(insidePavedGrassExclusion(DAWNHOLD_APRON.x0 - 0.2, apronZ)).toBe(false);
    expect(insidePavedGrassExclusion(apronX, DAWNHOLD_APRON.z1 + 0.2)).toBe(false);
  });

  it('lays no flagstone floor over the lawn, and both blade carpets still ask the rule', () => {
    const features = readFileSync(
      new URL('../src/render/dawnhold_features.ts', import.meta.url),
      'utf8',
    );
    expect(features).not.toContain('PlaneGeometry');
    // the threshold apron inside the gate stays: paving where boots land, and nowhere else
    expect(features.split('castlePavingMat({').length - 1).toBe(1);
    for (const file of ['blade_grass.ts', 'blade_grass_band.ts']) {
      const source = readFileSync(new URL(`../src/render/${file}`, import.meta.url), 'utf8');
      expect(source, file).toContain('insidePavedGrassExclusion(x, z)');
    }
  });
});
