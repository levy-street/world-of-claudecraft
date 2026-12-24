// The Ignivar mechanic clips. Arena-local coordinates: an octagon of dry stone
// out to 29 yards with a lava moat round it, water conduits near (+/-17, +/-17).
// The camera stands in the south; he faces it unless a mechanic turns him.

import {
  IGNIVAR_BRAND_AURA_ID,
  IGNIVAR_SKYFIRE_HALF_ANGLE,
  IGNIVAR_SKYFIRE_RANGE,
} from '../../../src/sim/encounters/ignivar';
import {
  IGNIVAR_CONDUITS,
  IGNIVAR_ROTATING_RAYS_COUNT,
  ignivarPointInFrontal,
} from '../../../src/sim/ignivar_arena';
import {
  IGNIVAR_FORGE_CHAINS_AURA_ID,
  IGNIVAR_FORGE_CHAINS_NAME,
} from '../../../src/sim/ignivar_forge_chains';
import { ignivarForgeShelterPoints } from '../../../src/sim/ignivar_forge_judgment';
import { IGNIVAR_METEOR_CAST_ID, IGNIVAR_METEOR_RADIUS } from '../../../src/sim/ignivar_meteors';
import type { Entity } from '../../../src/sim/types';
import type { BossStaging, ClipStage } from '../stage';
import type { ClipScenario, Spot } from '../types';
import { raid } from './raid';

const PARKED = 999;

type State = NonNullable<Entity['ignivar']>;
type Point = { x: number; z: number };

const TIMERS = {
  strike: 'forgeStrikeTimer',
  brand: 'brandTimer',
  torrent: 'frontalTimer',
  rain: 'skyfireTimer',
  meteors: 'meteorTimer',
  rays: 'rotatingRaysTimer',
  wave: 'forgeWaveTimer',
  chains: 'forgeChainsTimer',
} as const satisfies Record<string, keyof State>;
type Verb = keyof typeof TIMERS;

export const IGNIVAR_STAGING: BossStaging = {
  bossTemplateId: 'ignivar_herald_of_the_last_flame',
  arenaId: 'ignivar_raid_arena',
  botNames: Array.from(
    { length: 9 },
    (_, i) => `IgnivarG${Math.floor(i / 3) + 1}Bot${(i % 3) + 1}`,
  ),
  raidCommands: (difficulty) => [
    `/dev dungeon ignivar_raid_arena ${difficulty}`,
    '/dev ignivarraid',
  ],
  quiet: (boss, allowed) => {
    const st = boss.ignivar;
    if (!st) return;
    for (const [verb, timer] of Object.entries(TIMERS)) {
      if (!allowed.has(verb)) st[timer] = PARKED;
    }
    st.finalFrontalTimer = PARKED;
  },
};

function state(stage: ClipStage): State {
  const st = stage.boss.ignivar;
  if (!st) throw new Error('the encounter is not running');
  return st;
}

function fire(stage: ClipStage, verb: Verb): void {
  stage.allowed.add(verb);
  stage.say(`/dev ignivar trigger ${verb}`);
}

const phase = (stage: ClipStage, name: string) => stage.say(`/dev ignivar trigger ${name}`);

/** Win the Apocalypse intermission before the clip. */
function pastApocalypse(stage: ClipStage): void {
  phase(stage, 'apocalypse');
  stage.advance(2);
  phase(stage, 'finish');
  stage.advanceUntil('the end of Apocalypse', () => state(stage).apocalypseResolved, 2);
}

function pastJudgment(stage: ClipStage): void {
  pastApocalypse(stage);
  phase(stage, 'judgment');
  stage.advanceUntil('Judgment', () => state(stage).forgeJudgmentPhase === 'warning', 10);
  phase(stage, 'finish');
  stage.advanceUntil('the end of Judgment', () => state(stage).forgeJudgmentPhase === 'done', 2);
}

/** Dry stone, a step in from the lava. */
function onFloor(stage: ClipStage, p: Point): boolean {
  const x = Math.abs(p.x - stage.origin.x);
  const z = Math.abs(p.z - stage.origin.z);
  return x < 26 && z < 26 && x + z < 37;
}

const wrap = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));

/** Clear of the three fire sectors and every meteor circle now marked. */
function clearOfRain(stage: ClipStage, p: Point): boolean {
  const st = state(stage);
  const { pos } = stage.boss;
  if (!onFloor(stage, p)) return false;
  if (st.meteorPoints.some((m) => Math.hypot(p.x - m.x, p.z - m.z) < IGNIVAR_METEOR_RADIUS + 1.2)) {
    return false;
  }
  if (st.skyfireCastRemaining <= 0) return true;
  const gap = Math.hypot(p.x - pos.x, p.z - pos.z);
  if (gap > IGNIVAR_SKYFIRE_RANGE) return true;
  const angle = Math.atan2(p.x - pos.x, p.z - pos.z) - st.skyfireFacing;
  const third = (Math.PI * 2) / 3;
  const off = Math.abs(wrap(angle - Math.round(angle / third) * third));
  return off > IGNIVAR_SKYFIRE_HALF_ANGLE + 1.2 / Math.max(gap, 2);
}

/** Everyone walks round with the rays, keeping to the middle of a gap. */
function followRays(stage: ClipStage): void {
  const st = state(stage);
  if (st.rotatingRaysActiveRemaining <= 0) return;
  const { pos } = stage.boss;
  const third = (Math.PI * 2) / IGNIVAR_ROTATING_RAYS_COUNT;
  const lead = st.rotatingRaysWindupRemaining > 0 ? 0 : st.rotatingRaysDirection * 0.12;
  const goalFor = (e: Entity, spread: number): Point => {
    const angle = Math.atan2(e.pos.x - pos.x, e.pos.z - pos.z);
    const sector = Math.floor((((angle - st.rotatingRaysFacing) / third) % 3) + 3) % 3;
    const at = st.rotatingRaysFacing + (sector + 0.5 + spread) * third + lead;
    const r = Math.min(15, Math.max(5, Math.hypot(e.pos.x - pos.x, e.pos.z - pos.z)));
    return { x: pos.x + Math.sin(at) * r, z: pos.z + Math.cos(at) * r };
  };
  let i = 0;
  for (const [name, r] of stage.raiders) {
    stage.moveToWorld(name, goalFor(r.entity, ((i++ % 3) - 1) * 0.14));
  }
  const goal = goalFor(stage.tank, 0);
  stage.moveTank([goal.x - stage.origin.x, goal.z - stage.origin.z]);
}

const missed = (stage: ClipStage, ability: string): string | null => {
  const hit = stage.hitBy(ability);
  return hit.length ? `${ability} hit ${hit.join(', ')}` : null;
};

const CENTER: Spot = [0, 3];
const TANK: Spot = [0, -2.5];

function arenaCamera(seconds: number): ClipScenario['camera'] {
  return [
    { at: 0, pos: [7, 14, -24], look: [0, 1, 0] },
    { at: seconds, pos: [4, 14, -24.5], look: [0, 1, 0] },
  ];
}

const forgeStrike: ClipScenario = {
  id: 'raid/ignivar/forge-strike',
  difficulty: 'normal',
  seconds: 7.5,
  posterAt: 1.6,
  raiders: raid(CENTER, { axe: [5, -1.5], storm: [-9, -6], shadow: [14, 1] }),
  tankAt: [-1.5, -2.5],
  bossAt: CENTER,
  // The first stack lands before the clip, the second one calls the swap.
  setup: (s) => fire(s, 'strike'),
  cues: [
    { at: 1.2, run: (s) => fire(s, 'strike') },
    { at: 2.8, run: (s) => s.taunt('axe') },
    { at: 3.4, run: (s) => s.moveTank([-9, -6]) },
  ],
  camera: [
    { at: 0, pos: [7, 7, -14], look: [0, 2.2, 1] },
    { at: 7.5, pos: [8, 7, -14], look: [0, 2.2, 1] },
  ],
  verify: (s) => {
    const armor = s.tank.auras.find((a) => a.id === 'ignivar_molten_armor');
    if ((armor?.stacks ?? 0) < 2) return 'the first tank never reached two stacks';
    return s.boss.aggroTargetId === s.raider('axe').id ? null : 'the swap did not hold';
  },
};

const SOUTH_WEST = IGNIVAR_CONDUITS.find((c) => c.id === 'south_west') as Point;
/** In front of him on the line to the south-west conduit. */
const TORRENT_TANK: Spot = [-3.6, -1.2];

function conduitOpen(stage: ClipStage): boolean {
  return state(stage).conduitTimers.south_west !== undefined;
}

function leaveTorrent(stage: ClipStage): void {
  const { pos } = stage.boss;
  const facing = Math.atan2(
    stage.origin.x + SOUTH_WEST.x - pos.x,
    stage.origin.z + SOUTH_WEST.z - pos.z,
  );
  stage.leaveArea((p) => {
    const d = Math.hypot(p.x - pos.x, p.z - pos.z);
    const side = 1.6 / Math.max(d, 2);
    return (
      onFloor(stage, p) &&
      [-side, 0, side].every((off) => !ignivarPointInFrontal(pos, facing + off, p))
    );
  });
}

const searingTorrent: ClipScenario = {
  id: 'raid/ignivar/searing-torrent',
  difficulty: 'normal',
  seconds: 7,
  posterAt: 3,
  raiders: raid(CENTER, { light: [-9, -8], storm: [-7, -4], frost: [-14, 1] }),
  tankAt: TANK,
  bossAt: CENTER,
  cues: [
    { at: 0.6, run: (s) => fire(s, 'torrent') },
    { at: 1.1, run: (s) => s.moveTank(TORRENT_TANK) },
    { at: 1.5, run: leaveTorrent },
  ],
  camera: [
    { at: 0, pos: [9, 13, -25], look: [-5, 0.5, -4] },
    { at: 7, pos: [6, 13, -26], look: [-7, 0.5, -5] },
  ],
  verify: (s) => {
    if (!conduitOpen(s)) return 'the blast opened no conduit';
    const hit = s.hitBy('Searing Torrent').filter((name) => name !== 'tank');
    return hit.length ? `Searing Torrent hit ${hit.join(', ')}` : null;
  },
};

const branded = (stage: ClipStage): string[] =>
  [...stage.raiders]
    .filter(([, r]) => r.entity.auras.some((a) => a.id === IGNIVAR_BRAND_AURA_ID))
    .map(([name]) => name);

const marked: string[] = [];

const brandOfThePyre: ClipScenario = {
  id: 'raid/ignivar/brand-of-the-pyre',
  difficulty: 'normal',
  seconds: 10,
  posterAt: 5.6,
  raiders: raid(CENTER),
  tankAt: TORRENT_TANK,
  bossAt: CENTER,
  cues: [
    { at: 0.3, run: (s) => fire(s, 'brand') },
    { at: 0.5, run: (s) => fire(s, 'torrent') },
    {
      // The marked raiders wait apart, clear of the blast, near the water.
      at: 1.4,
      run: (s) => {
        const toWater = (name: string) => {
          const { pos } = s.raider(name);
          return Math.hypot(pos.x - s.origin.x - SOUTH_WEST.x, pos.z - s.origin.z - SOUTH_WEST.z);
        };
        marked.splice(0, marked.length, ...branded(s));
        marked.sort((a, b) => toWater(a) - toWater(b));
        const waits: Spot[] = [
          [-22, -9],
          [-20, -2],
          [-7, -19],
        ];
        marked.forEach((name, i) => {
          s.hold(name);
          s.move(name, waits[i]);
        });
        leaveTorrentUnmarked(s);
      },
    },
    ...[4, 5, 6.7].map((at, i) => ({
      at,
      run: (s: ClipStage) => s.move(marked[i], [SOUTH_WEST.x, SOUTH_WEST.z + 1.5]),
    })),
    ...[5.4, 7, 8.6].map((at, i) => ({
      at,
      run: (s: ClipStage) =>
        s.move(
          marked[i],
          [
            [-24, -9],
            [-13, -5],
            [-10, -21],
          ][i] as unknown as Spot,
        ),
    })),
  ],
  camera: [
    { at: 0, pos: [2, 14, -24], look: [-3, 0.5, 0] },
    { at: 3, pos: [-3, 12, -28], look: [-12, 0.5, -8] },
    { at: 10, pos: [-4, 12, -28], look: [-13, 0.5, -9] },
  ],
  verify: (s) => {
    if (marked.length !== 3) return `${marked.length} raiders were marked`;
    const left = branded(s);
    if (left.length) return `${left.join(', ')} never cleansed`;
    const hit = s.hitBy('Searing Torrent').filter((name) => name !== 'tank');
    return hit.length ? `Searing Torrent hit ${hit.join(', ')}` : null;
  },
};

/** As `leaveTorrent`, but the marked raiders already have somewhere to be. */
function leaveTorrentUnmarked(stage: ClipStage): void {
  const goals = marked.map((name) => [name, stage.raiders.get(name)?.goal] as const);
  leaveTorrent(stage);
  for (const [name, goal] of goals) if (goal) stage.moveToWorld(name, goal);
}

const rainOfCinders: ClipScenario = {
  id: 'raid/ignivar/rain-of-cinders',
  difficulty: 'normal',
  seconds: 6.5,
  posterAt: 2.8,
  raiders: raid(CENTER),
  tankAt: TANK,
  bossAt: CENTER,
  cues: [
    {
      at: 0.6,
      run: (s) => {
        fire(s, 'rain');
        fire(s, 'meteors');
      },
    },
    { at: 1.7, run: (s) => s.leaveArea((p) => clearOfRain(s, p), true) },
  ],
  camera: arenaCamera(6.5),
  verify: (s) => missed(s, 'Rain of Cinders') ?? missed(s, IGNIVAR_METEOR_CAST_ID),
};

const revolvingInferno: ClipScenario = {
  id: 'raid/ignivar/revolving-inferno',
  difficulty: 'normal',
  seconds: 10,
  posterAt: 4,
  raiders: raid(CENTER),
  tankAt: TANK,
  bossAt: CENTER,
  cues: [{ at: 0.3, run: (s) => fire(s, 'rays') }],
  track: followRays,
  camera: arenaCamera(10),
  verify: (s) =>
    state(s).rotatingRaysTimer > 60 ? 'the rays never started' : missed(s, 'Revolving Inferno'),
};

const forgeWave: ClipScenario = {
  id: 'raid/ignivar/forge-wave',
  difficulty: 'normal',
  seconds: 6,
  posterAt: 3.6,
  raiders: raid(CENTER),
  tankAt: TANK,
  bossAt: CENTER,
  cues: [
    { at: 0.5, run: (s) => fire(s, 'wave') },
    {
      // Half the raid lines up in each gap.
      at: 1.2,
      run: (s) => {
        const { pos } = s.boss;
        const facing = state(s).forgeWaveFacing;
        const spot = (side: number, r: number, off: number): Point => {
          const angle = facing + (side > 0 ? 0 : Math.PI) + off / r;
          return { x: pos.x + Math.sin(angle) * r, z: pos.z + Math.cos(angle) * r };
        };
        const count = { front: 0, back: 0 };
        for (const [name, r] of s.raiders) {
          const p = r.entity.pos;
          const along = (p.x - pos.x) * Math.sin(facing) + (p.z - pos.z) * Math.cos(facing);
          const key = (along >= 0 && count.front < 5) || count.back >= 5 ? 'front' : 'back';
          const i = count[key]++;
          s.moveToWorld(name, spot(key === 'front' ? 1 : -1, 9 + i * 2, i % 2 ? 1 : -1));
        }
        const near = spot(-1, 5.5, 0);
        s.moveTank([near.x - s.origin.x, near.z - s.origin.z]);
      },
    },
  ],
  camera: [
    { at: 0, pos: [8, 17, -25], look: [0, 0, 1] },
    { at: 6, pos: [6, 17, -25.5], look: [0, 0, 1] },
  ],
  verify: (s) =>
    s.events.some((e) => 'ability' in e && e.ability === 'Forge Wave')
      ? missed(s, 'Forge Wave')
      : 'the wave never came',
};

/** The kill takes longer than a clip, so the Ashcaller loses most health at once. */
const ASHCALLER_WEAK = 4.4;

const apocalypse: ClipScenario = {
  id: 'raid/ignivar/apocalypse',
  difficulty: 'normal',
  seconds: 9,
  posterAt: 3,
  raiders: raid([10, -3], {
    bow: [17, 4],
    frost: [-9, -3],
    shadow: [2, -9],
    light: [-6, -8],
    wild: [-11, 3],
    storm: [-2, -6],
  }),
  tankAt: [10, -8.5],
  bossAt: [10, -3],
  cues: [
    { at: 0.6, run: (s) => phase(s, 'apocalypse') },
    {
      at: 1.6,
      run: (s) => {
        for (const name of s.raiders.keys()) s.attack(name, state(s).apocalypseAddId);
      },
    },
    {
      at: ASHCALLER_WEAK,
      run: (s) => {
        const add = s.sim.entities.get(state(s).apocalypseAddId ?? -1);
        if (add) add.hp = Math.min(add.hp, Math.floor(add.maxHp * 0.2));
      },
    },
  ],
  camera: [
    { at: 0, pos: [-3, 12, -19], look: [3, 1.5, 2] },
    { at: 3, pos: [-4, 9, -9], look: [1, 1.5, 7] },
    { at: 9, pos: [-4, 8.5, -8], look: [1, 1.5, 7] },
  ],
  verify: (s) => (state(s).apocalypseResolved ? null : 'the Ashcaller is still alive'),
};

const judgment: ClipScenario = {
  id: 'raid/ignivar/judgment-of-the-forge',
  difficulty: 'normal',
  seconds: 9,
  posterAt: 5.4,
  raiders: raid([0, 0], { bow: [10, 2], shadow: [9, -6] }),
  tankAt: [0, -5.5],
  bossAt: [0, 0],
  setup: pastApocalypse,
  cues: [
    { at: 0.4, run: (s) => phase(s, 'judgment') },
    {
      at: 1.6,
      run: (s) => {
        const st = state(s);
        const safe = ignivarForgeShelterPoints(s.origin, st.forgeJudgmentRotation)[
          st.forgeJudgmentSafeIndex
        ];
        let i = 0;
        for (const name of s.raiders.keys()) {
          const angle = (i / 9) * Math.PI * 2;
          const r = 1.4 + (i++ % 2) * 1.8;
          s.moveToWorld(name, { x: safe.x + Math.sin(angle) * r, z: safe.z + Math.cos(angle) * r });
        }
        s.moveTank([safe.x - s.origin.x, safe.z - s.origin.z]);
      },
    },
  ],
  camera: [
    { at: 0, pos: [5, 20, -27], look: [0, 0, -1] },
    { at: 2.4, pos: [3, 20, -27], look: [0, 0, -1] },
    { at: 4.4, pos: [-12, 13, -12], look: [-7, 0, 4] },
    { at: 9, pos: [-13, 13, -12], look: [-7, 0, 4] },
  ],
  verify: (s) =>
    state(s).forgeJudgmentPhase === 'active'
      ? missed(s, 'Judgment of the Forge')
      : 'the floor never burned',
};

/** Five pairs round him, each with room to walk without crossing a chain. */
const PAIRS: readonly [string, string][] = [
  ['axe', 'blade'],
  ['bow', 'shadow'],
  ['frost', 'light'],
  ['wild', 'hammer'],
];

const chains: ClipScenario = {
  id: 'raid/ignivar/chains-of-the-forge',
  difficulty: 'heroic',
  seconds: 9,
  posterAt: 2.6,
  raiders: raid(CENTER, {
    storm: [4, -4.5],
    axe: [-2.5, 9],
    blade: [4, 9],
    bow: [14, 6],
    shadow: [14, -1],
    frost: [-14, -1],
    light: [-12, -8],
    wild: [-14, 7],
    hammer: [-10, 12],
  }),
  tankAt: TANK,
  bossAt: CENTER,
  cues: [
    { at: 0.6, run: (s) => fire(s, 'chains') },
    {
      // Partners close up, then each pair walks one step round him together.
      at: 1.8,
      run: (s) => pairsAt(s, 0),
    },
    { at: 4, run: (s) => pairsAt(s, 0.45) },
  ],
  camera: [
    { at: 0, pos: [3, 17, -15], look: [0, 0, 2] },
    { at: 9, pos: [1, 17, -15], look: [0, 0, 2] },
  ],
  verify: (s) => {
    const linked = s.events.filter(
      (e) => e.type === 'aura' && e.gained && e.name === IGNIVAR_FORGE_CHAINS_NAME,
    ).length;
    if (linked !== 10) return `${linked} of 10 raiders were linked`;
    if (s.cast.some((e) => e.auras.some((a) => a.id === IGNIVAR_FORGE_CHAINS_AURA_ID))) {
      return 'the chains are still up';
    }
    return missed(s, IGNIVAR_FORGE_CHAINS_NAME);
  },
};

function pairsAt(stage: ClipStage, turn: number): void {
  const { pos } = stage.boss;
  for (const [a, b] of PAIRS) {
    const pa = stage.raider(a).pos;
    const pb = stage.raider(b).pos;
    const mid = { x: (pa.x + pb.x) / 2 - pos.x, z: (pa.z + pb.z) / 2 - pos.z };
    const r = Math.hypot(mid.x, mid.z);
    const angle = Math.atan2(mid.x, mid.z) + turn;
    const at = (off: number): Point => ({
      x: pos.x + Math.sin(angle + off / r) * r,
      z: pos.z + Math.cos(angle + off / r) * r,
    });
    // Each stays on their own side of the pair, so partners never swap places.
    const side = wrap(Math.atan2(pa.x - pos.x, pa.z - pos.z) - Math.atan2(mid.x, mid.z)) >= 0;
    stage.moveToWorld(a, at(side ? 1.6 : -1.6));
    stage.moveToWorld(b, at(side ? -1.6 : 1.6));
  }
}

const lastInferno: ClipScenario = {
  id: 'raid/ignivar/last-inferno',
  difficulty: 'normal',
  seconds: 10,
  posterAt: 1.4,
  raiders: raid(CENTER),
  tankAt: TANK,
  bossAt: CENTER,
  setup: pastJudgment,
  cues: [
    { at: 0.6, run: (s) => phase(s, 'inferno') },
    { at: 2.4, run: (s) => fire(s, 'meteors') },
    { at: 3.4, run: (s) => s.leaveArea((p) => clearOfRain(s, p), true) },
    { at: 5, run: (s) => fire(s, 'rays') },
  ],
  track: followRays,
  camera: [
    { at: 0, pos: [6, 7, -13], look: [0, 3.5, 3] },
    { at: 1.8, pos: [6, 7, -13], look: [0, 3.5, 3] },
    { at: 3.4, pos: [7, 14, -24], look: [0, 1, 0] },
    { at: 10, pos: [5, 14, -24.5], look: [0, 1, 0] },
  ],
  verify: (s) =>
    state(s).lastInfernoTriggered
      ? (missed(s, IGNIVAR_METEOR_CAST_ID) ?? missed(s, 'Revolving Inferno'))
      : 'Last Inferno never began',
};

export const IGNIVAR_SCENARIOS: readonly ClipScenario[] = [
  forgeStrike,
  brandOfThePyre,
  searingTorrent,
  rainOfCinders,
  revolvingInferno,
  forgeWave,
  apocalypse,
  judgment,
  chains,
  lastInferno,
];
