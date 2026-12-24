// The Varkhul mechanic clips. Room-local coordinates: he fights round (0, 0),
// his anvil stands at (0, 22) and he works it from (0, 16). The beam pillars
// flank the anvil at x -28 and +28. The camera stands in the south.

import {
  IGNIVAR_CINDER_ARTIFICER_ID,
  IGNIVAR_CRUCIBLE_WARDEN_ID,
  IGNIVAR_SECOND_WING_ID,
  VARKHUL_BOSS_ID,
} from '../../../src/sim/ignivar_raid_ids';
import type { Entity, VarkhulEncounterState } from '../../../src/sim/types';
import { pointInVarkhulFrontal } from '../../../src/sim/varkhul_frontal';
import { VARKHUL_SHARED_PYRE_RADIUS } from '../../../src/sim/varkhul_shared_pyre';
import {
  VARKHUL_WORLDFIRE_TOTAL_SECONDS,
  varkhulWorldfireSafeRadius,
} from '../../../src/sim/varkhul_worldfire';
import type { BossStaging, ClipStage } from '../stage';
import type { ClipScenario, Spot } from '../types';
import { raid } from './raid';

const PARKED = 999;

type Point = { x: number; z: number };

const TIMERS = {
  brand: 'makersBrandTimer',
  frontal: 'frontalTimer',
  orbs: 'cinderOrbsTimer',
  pyre: 'sharedPyreTimer',
  forgestorm: 'forgestormTimer',
  ray: 'interceptBeamTimer',
  anvil: 'anvilTimer',
} as const satisfies Record<string, keyof VarkhulEncounterState>;
type Verb = keyof typeof TIMERS;

export const VARKHUL_STAGING: BossStaging = {
  bossTemplateId: VARKHUL_BOSS_ID,
  arenaId: IGNIVAR_SECOND_WING_ID,
  botNames: Array.from(
    { length: 9 },
    (_, i) => `IgnivarG${Math.floor(i / 3) + 1}Bot${(i % 3) + 1}`,
  ),
  raidCommands: (difficulty) => [`/dev varkhulraid ${difficulty}`],
  quiet: (boss, allowed) => {
    const st = boss.varkhul;
    if (!st) return;
    for (const [verb, timer] of Object.entries(TIMERS)) {
      if (!allowed.has(verb)) st[timer] = PARKED;
    }
  },
};

function state(stage: ClipStage): VarkhulEncounterState {
  const st = stage.boss.varkhul;
  if (!st) throw new Error('the encounter is not running');
  return st;
}

function fire(stage: ClipStage, verb: Verb): void {
  stage.allowed.add(verb);
  stage.say(`/dev varkhul trigger ${verb}`);
}

const phase = (stage: ClipStage, name: string) => stage.say(`/dev varkhul trigger ${name}`);

/** He runs from the anvil to the middle and roars before the fight starts. */
function engaged(stage: ClipStage): void {
  stage.advanceUntil('his entrance', () => state(stage).engage.phase === 'done', 20);
}

function intoAssembly(stage: ClipStage): void {
  engaged(stage);
  phase(stage, 'assembly');
  stage.advanceUntil('the Assembly', () => state(stage).assemblyPhase === 'adds', 10);
}

function pastAssembly(stage: ClipStage): void {
  intoAssembly(stage);
  phase(stage, 'finish');
  stage.advanceUntil('the stun', () => state(stage).assemblyPhase === 'stunned', 2);
  phase(stage, 'finish');
  stage.advanceUntil('the end of the stun', () => state(stage).assemblyPhase === 'done', 2);
}

const adds = (stage: ClipStage): Entity[] =>
  state(stage)
    .assemblyAddIds.map((id) => stage.sim.entities.get(id))
    .filter((e): e is Entity => e !== undefined && !e.dead);

const missed = (stage: ClipStage, ability: string): string | null => {
  const hit = stage.hitBy(ability);
  return hit.length ? `${ability} hit ${hit.join(', ')}` : null;
};

const onFloor = (stage: ClipStage, p: Point): boolean =>
  Math.hypot(p.x - stage.origin.x, p.z - stage.origin.z) < 25 && p.z - stage.origin.z < 15;

const CENTER: Spot = [0, 3];
const TANK: Spot = [0, -2.5];

function roomCamera(seconds: number): ClipScenario['camera'] {
  return [
    { at: 0, pos: [7, 14, -24], look: [0, 1, 0] },
    { at: seconds, pos: [4, 14, -24.5], look: [0, 1, 0] },
  ];
}

const makersBrand: ClipScenario = {
  id: 'raid/varkhul/makers-brand',
  difficulty: 'normal',
  seconds: 7.5,
  posterAt: 1.6,
  raiders: raid(CENTER, { axe: [5, -1.5], storm: [-9, -6], shadow: [14, 1] }),
  tankAt: [-1.5, -2.5],
  bossAt: CENTER,
  // The first stack lands before the clip, the second one calls the swap.
  setup: (s) => {
    engaged(s);
    fire(s, 'brand');
  },
  cues: [
    { at: 1.2, run: (s) => fire(s, 'brand') },
    { at: 2.8, run: (s) => s.taunt('axe') },
    { at: 3.4, run: (s) => s.moveTank([-9, -6]) },
  ],
  camera: [
    { at: 0, pos: [7, 7, -14], look: [0, 2.2, 1] },
    { at: 7.5, pos: [8, 7, -14], look: [0, 2.2, 1] },
  ],
  verify: (s) => {
    const brand = s.tank.auras.find((a) => a.id === 'varkhul_makers_brand');
    if ((brand?.stacks ?? 0) < 2) return 'the first tank never reached two stacks';
    return s.boss.aggroTargetId === s.raider('axe').id ? null : 'the swap did not hold';
  },
};

const frontal: ClipScenario = {
  id: 'raid/varkhul/forgefather-frontal',
  difficulty: 'normal',
  seconds: 6,
  posterAt: 2.4,
  raiders: raid(CENTER, {
    bow: [10, 1],
    frost: [-10, 0],
    shadow: [9, -4],
    light: [-8, -5],
    wild: [-11, 5],
    storm: [5, -7],
  }),
  tankAt: TANK,
  bossAt: CENTER,
  setup: engaged,
  cues: [
    { at: 0.6, run: (s) => fire(s, 'frontal') },
    {
      at: 1.1,
      run: (s) => {
        const { pos } = s.boss;
        const { frontalFacing } = state(s);
        s.leaveArea((p) => {
          const side = 1.5 / Math.max(2, Math.hypot(p.x - pos.x, p.z - pos.z));
          return (
            onFloor(s, p) &&
            [-side, 0, side].every((off) => !pointInVarkhulFrontal(pos, frontalFacing + off, p))
          );
        }, true);
      },
    },
  ],
  camera: roomCamera(6),
  verify: (s) =>
    s.events.some((e) => e.type === 'spellfxAt' && e.ability === "Forgefather's Sweep")
      ? missed(s, "Forgefather's Sweep")
      : 'the sweep never came',
};

/** Clear of every pool, and of every orb over the next second. */
function clearOfOrbs(stage: ClipStage, p: Point): boolean {
  const st = state(stage);
  return (
    onFloor(stage, p) &&
    st.cinderFires.every((f) => Math.hypot(p.x - f.pos.x, p.z - f.pos.z) > 5) &&
    st.cinderOrbProjectiles.every((orb) => {
      const dx = p.x - orb.pos.x;
      const dz = p.z - orb.pos.z;
      const along = Math.min(11, Math.max(0, dx * orb.dir.x + dz * orb.dir.z));
      return Math.hypot(dx - orb.dir.x * along, dz - orb.dir.z * along) > 2.4;
    })
  );
}

const DROP_SPOTS: readonly Spot[] = [
  [21, 5],
  [-21, 5],
  [15, -14],
];

const cinderOrbs: ClipScenario = {
  id: 'raid/varkhul/cinder-orbs',
  difficulty: 'normal',
  seconds: 9,
  posterAt: 5.4,
  raiders: raid(CENTER),
  tankAt: TANK,
  bossAt: CENTER,
  setup: engaged,
  cues: [
    { at: 0.5, run: (s) => fire(s, 'orbs') },
    {
      at: 1.1,
      run: (s) => {
        const free = [...DROP_SPOTS];
        for (const id of state(s).cinderOrbsTargetIds) {
          const name = s.nameOf(id);
          if (!name) continue;
          const { pos } = s.raider(name);
          const gap = (spot: Spot) => {
            const to = s.local(spot);
            return Math.hypot(to.x - pos.x, to.z - pos.z);
          };
          free.sort((a, b) => gap(a) - gap(b));
          s.move(name, free.shift() as Spot);
        }
      },
    },
  ],
  track: (s) => {
    if (state(s).cinderFires.length && s.tick % 4 === 0) {
      s.leaveArea((p) => clearOfOrbs(s, p), true);
    }
  },
  camera: [
    { at: 0, pos: [5, 17, -26], look: [0, 0, 0] },
    { at: 9, pos: [3, 17, -26], look: [0, 0, 0] },
  ],
  verify: (s) =>
    state(s).cinderFires.length === 3
      ? missed(s, 'Cinder Orbs')
      : `${state(s).cinderFires.length} pools were dropped`,
};

const sharedPyre: ClipScenario = {
  id: 'raid/varkhul/shared-pyre',
  difficulty: 'normal',
  seconds: 8.5,
  posterAt: 5,
  raiders: raid(CENTER),
  tankAt: TANK,
  bossAt: CENTER,
  setup: engaged,
  cues: [
    { at: 0.5, run: (s) => fire(s, 'pyre') },
    {
      // Everyone but the tank closes in on the marked player.
      at: 1.4,
      run: (s) => {
        const target = s.sim.entities.get(state(s).sharedPyreTargetId ?? -1);
        if (!target) return;
        let i = 0;
        for (const [name, r] of s.raiders) {
          if (r.entity === target) continue;
          const angle = (i / 8) * Math.PI * 2;
          const gap = VARKHUL_SHARED_PYRE_RADIUS * (i++ % 2 ? 0.35 : 0.6);
          s.moveToWorld(name, {
            x: target.pos.x + Math.sin(angle) * gap,
            z: target.pos.z + Math.cos(angle) * gap,
          });
        }
      },
    },
  ],
  camera: roomCamera(8.5),
  verify: (s) => {
    const soaked = s.hitBy('Shared Pyre');
    return soaked.length >= 7 && !soaked.includes('tank')
      ? null
      : `the pyre hit ${soaked.join(', ') || 'nobody'}`;
  },
};

const forgestorm: ClipScenario = {
  id: 'raid/varkhul/forgestorm',
  difficulty: 'normal',
  seconds: 9,
  posterAt: 2.6,
  raiders: raid(CENTER),
  tankAt: TANK,
  bossAt: CENTER,
  setup: engaged,
  cues: [
    { at: 0.5, run: (s) => fire(s, 'forgestorm') },
    ...[1.2, 3.7, 6.2].map((at) => ({
      at,
      run: (s: ClipStage) => {
        const { forgestormPoints } = state(s);
        s.leaveArea(
          (p) =>
            onFloor(s, p) && forgestormPoints.every((c) => Math.hypot(p.x - c.x, p.z - c.z) > 5.5),
          true,
        );
      },
    })),
  ],
  camera: [
    { at: 0, pos: [6, 16, -25], look: [0, 0, 0] },
    { at: 9, pos: [4, 16, -25.5], look: [0, 0, 0] },
  ],
  verify: (s) =>
    state(s).forgestormWaveIndex === 2 && state(s).majorAbility === 'none'
      ? missed(s, 'Forgestorm')
      : 'the three waves did not finish',
};

const RAY_AT_LIGHT = 5;

const temperingRay: ClipScenario = {
  id: 'raid/varkhul/tempering-ray',
  difficulty: 'normal',
  seconds: 7.5,
  posterAt: 4,
  raiders: raid(CENTER, { axe: [-3, -6] }),
  tankAt: TANK,
  bossAt: CENTER,
  setup: engaged,
  cues: [
    {
      at: 0.5,
      run: (s) => {
        // The cast count picks who is marked; anyone behind him would hide the ray.
        state(s).interceptBeamCastKey = RAY_AT_LIGHT;
        fire(s, 'ray');
      },
    },
    {
      // The off-tank steps in, everyone else keeps off the line.
      at: 1.7,
      run: (s) => {
        const target = s.sim.entities.get(state(s).interceptBeamTargetId ?? -1);
        if (!target) return;
        const from = s.boss.pos;
        const dx = target.pos.x - from.x;
        const dz = target.pos.z - from.z;
        const length = Math.hypot(dx, dz);
        const marked = s.nameOf(target.id);
        if (marked !== 'light') throw new Error(`the ray marked ${marked}`);
        s.leaveArea((p) => {
          const along = ((p.x - from.x) * dx + (p.z - from.z) * dz) / length;
          const off = Math.abs((p.x - from.x) * dz - (p.z - from.z) * dx) / length;
          return along < 0 || along > length - 0.1 || off > 2.6;
        }, true);
        if (marked) s.moveToWorld(marked, { x: target.pos.x, z: target.pos.z });
        const at = Math.min(0.55, 7 / length);
        s.moveToWorld('axe', { x: from.x + dx * at, z: from.z + dz * at });
      },
    },
  ],
  camera: roomCamera(7.5),
  verify: (s) => {
    const hit = s.hitBy('Tempering Ray').join(', ');
    return hit === 'axe' ? null : `the ray hit ${hit || 'nobody'}`;
  },
};

const anvilsDecree: ClipScenario = {
  id: 'raid/varkhul/anvils-decree',
  difficulty: 'normal',
  seconds: 9.5,
  posterAt: 4,
  raiders: raid([0, 7], { axe: [-4, 10], hammer: [4, 10], blade: [2, 11] }),
  tankAt: [0, 2],
  bossAt: [0, 7],
  setup: engaged,
  cues: [
    { at: 0.5, run: (s) => fire(s, 'anvil') },
    {
      at: 1.4,
      run: (s) => {
        let i = 0;
        for (const name of s.raiders.keys()) {
          const angle = (i / 9) * Math.PI * 2;
          const r = i++ % 2 ? 3.6 : 2;
          s.move(name, [Math.sin(angle) * r, 5 + Math.cos(angle) * r]);
        }
        s.moveTank([0, 5]);
      },
    },
  ],
  camera: [
    { at: 0, pos: [8, 10, -12], look: [0, 2, 8] },
    { at: 9.5, pos: [7, 9, -9], look: [0, 2, 11] },
  ],
  verify: (s) =>
    state(s).anvilStrikeIndex === 3 && s.hitBy("Anvil's Decree").length === 10
      ? null
      : `${state(s).anvilStrikeIndex} strikes landed`,
};

/** The Assembly runs most of a minute: cut from its start to the last adds falling. */
const LEGION_CUT = 6;
/** Health share the adds keep when a scene skips to their end. */
const WEAK = 0.01;

const mastersAssembly: ClipScenario = {
  id: 'raid/varkhul/masters-assembly',
  difficulty: 'normal',
  seconds: 10,
  posterAt: 3,
  raiders: raid([0, 4]),
  tankAt: [0, -2],
  bossAt: [0, 8],
  setup: engaged,
  cues: [
    { at: 0.4, run: (s) => phase(s, 'assembly') },
    {
      at: LEGION_CUT,
      run: (s) => {
        const st = state(s);
        st.assemblyNextWaveIndex = st.assemblyIntermissionWaves;
        st.assemblyArtificerNextSpawnRemaining = PARKED;
        for (const add of adds(s)) add.hp = Math.min(add.hp, Math.ceil(add.maxHp * WEAK));
      },
    },
  ],
  track: (s) => {
    breakCasts(s);
    if (s.seconds < LEGION_CUT) return;
    // Everyone takes an add, and the next one when it falls.
    const left = adds(s);
    let i = 0;
    for (const name of s.raiders.keys()) s.attack(name, left[i++ % left.length]?.id ?? null);
  },
  camera: [
    { at: 0, pos: [8, 15, -24], look: [0, 0, 4] },
    { at: LEGION_CUT - 0.05, pos: [5, 16, -26], look: [0, 0, 2] },
    { at: LEGION_CUT, pos: [9, 11, -17], look: [0, 1, 3] },
    { at: 10, pos: [7, 10, -12], look: [0, 1.5, 8] },
  ],
  verify: (s) =>
    state(s).assemblyPhase === 'stunned' ? null : `${adds(s).length} adds are still alive`,
};

const crucibleBeam: ClipScenario = {
  id: 'raid/varkhul/crucible-beam',
  difficulty: 'normal',
  seconds: 10,
  posterAt: 5,
  raiders: raid(CENTER, { hammer: [-9, 13], wild: [-15, 13] }),
  tankAt: TANK,
  bossAt: CENTER,
  setup: engaged,
  cues: [
    { at: 0.4, run: (s) => phase(s, 'beam') },
    {
      at: 1.6,
      run: (s) => {
        s.hold('hammer');
        s.move('hammer', [-11, 22]);
      },
    },
    {
      // The second blocker steps in nearer the pillar before the first leaves.
      at: 6,
      run: (s) => {
        s.hold('wild');
        s.move('wild', [-15, 22]);
      },
    },
    { at: 7.8, run: (s) => s.move('hammer', [-8, 13]) },
  ],
  camera: [
    { at: 0, pos: [2, 13, -8], look: [-7, 1, 14] },
    { at: 2.6, pos: [-6, 10, 3], look: [-13, 1, 20] },
    { at: 10, pos: [-7, 10, 3.5], look: [-13, 1, 20] },
  ],
  verify: (s) => {
    const blocked = s.hitBy('Crucible Beam');
    if (!blocked.includes('hammer') || !blocked.includes('wild')) {
      return `only ${blocked.join(', ') || 'nobody'} blocked`;
    }
    return state(s).assemblyForgeOverheat > 0 ? 'the forge heated up' : null;
  },
};

const INTERRUPTS = [
  { templateId: IGNIVAR_CRUCIBLE_WARDEN_ID, name: 'frost', ability: 'counterspell' },
  { templateId: IGNIVAR_CINDER_ARTIFICER_ID, name: 'blade', ability: 'kick' },
] as const;

/** Each caster gets most of a second before its raider breaks it. */
function breakCasts(stage: ClipStage): void {
  for (const { templateId, name, ability } of INTERRUPTS) {
    const add = adds(stage).find((e) => e.templateId === templateId);
    if (!add) continue;
    const who = stage.raider(name);
    if (add.castingAbility === null || add.castTotal - add.castRemaining < 0.8) continue;
    if ((who.cooldowns.get(ability) ?? 0) > 0) continue;
    who.resource = who.maxResource;
    stage.sim.ctx.cancelCast(who);
    stage.sim.targetEntity(add.id, who.id);
    who.facing = Math.atan2(add.pos.x - who.pos.x, add.pos.z - who.pos.z);
    stage.sim.castAbility(ability, who.id);
  }
}

const forgeLegion: ClipScenario = {
  id: 'raid/varkhul/forge-legion',
  difficulty: 'normal',
  seconds: 9,
  posterAt: 2.4,
  raiders: raid([0, 6], {
    blade: [-3, 11],
    axe: [-5, 9],
    hammer: [3, 9],
    frost: [-7, 1],
    light: [-4, -5],
    wild: [-10, 5],
  }),
  tankAt: [-9, -3],
  bossAt: [0, 16],
  setup: (s) => {
    intoAssembly(s);
    const st = state(s);
    st.assemblyArtificerSpawnIndex = 2;
    st.assemblyArtificerNextSpawnRemaining = 0;
  },
  cues: [
    { at: 0, run: (s) => s.hold('frost') },
    {
      at: 5.4,
      run: (s) => {
        const artificer = adds(s).find((e) => e.templateId === IGNIVAR_CINDER_ARTIFICER_ID);
        for (const name of s.raiders.keys()) s.attack(name, artificer?.id ?? null);
        if (artificer) artificer.hp = Math.min(artificer.hp, artificer.maxHp * 0.08);
        s.hold('frost', false);
      },
    },
  ],
  track: breakCasts,
  camera: [
    // The Warden's interrupt, then round to the Artificer's side of the boss.
    { at: 0, pos: [-2, 9, -20], look: [-17, 1, -9] },
    { at: 2.5, pos: [-3, 8.5, -18], look: [-14, 1, -7] },
    { at: 3.6, pos: [-14, 8, 5], look: [-3, 2, 14.5] },
    { at: 9, pos: [-13.5, 7.5, 5.5], look: [-3, 2, 14.5] },
  ],
  verify: (s) => {
    if (state(s).assemblyArtificerRepaired) return 'the Artificer repaired him';
    const broken = INTERRUPTS.filter(({ name, ability }) => s.raider(name).cooldowns.get(ability));
    if (broken.length !== 2) return `${broken.length} of 2 casts were interrupted`;
    if (adds(s).some((e) => e.templateId === IGNIVAR_CINDER_ARTIFICER_ID)) {
      return 'the Artificer is still alive';
    }
    return missed(s, 'Crucible Quake');
  },
};

const masterpiece: ClipScenario = {
  id: 'raid/varkhul/masterpiece-unbound',
  difficulty: 'normal',
  seconds: 8,
  posterAt: 2,
  raiders: raid(CENTER, { hammer: [-6, 13] }),
  tankAt: TANK,
  bossAt: CENTER,
  setup: pastAssembly,
  cues: [
    { at: 0.6, run: (s) => phase(s, 'finale') },
    {
      at: 1.6,
      run: (s) => {
        s.hold('hammer');
        s.move('hammer', [-11, 22]);
      },
    },
  ],
  camera: [
    { at: 0, pos: [6, 7, -13], look: [0, 3, 3] },
    { at: 2.4, pos: [6, 7.5, -14], look: [0, 3, 3] },
    { at: 8, pos: [7, 13, -21], look: [-1, 1, 3] },
  ],
  verify: (s) =>
    s.boss.enraged && s.hitBy('Living Forge').length ? null : 'the finale never burned the raid',
};

const WORLDFIRE_START = 19.5;

/** Everyone pulls in to just inside the edge that comes next. */
function closeIn(stage: ClipStage, stageIndex: number): void {
  const edge = varkhulWorldfireSafeRadius(stageIndex) - 3;
  for (const [name, r] of stage.raiders) {
    const x = r.entity.pos.x - stage.origin.x;
    const z = r.entity.pos.z - stage.origin.z;
    const gap = Math.hypot(x, z);
    if (gap > edge) stage.move(name, [(x * edge) / gap, (z * edge) / gap]);
  }
}

const worldfire: ClipScenario = {
  id: 'raid/varkhul/worldfire',
  difficulty: 'heroic',
  seconds: 10,
  posterAt: 3,
  raiders: raid(CENTER, {
    bow: [21, 2],
    frost: [-20, -4],
    shadow: [16, -13],
    light: [-13, -16],
    wild: [-19, 8],
    storm: [5, -20],
  }),
  tankAt: TANK,
  bossAt: CENTER,
  setup: (s) => {
    pastAssembly(s);
    phase(s, 'finale');
    s.advance(2);
    // Two seconds of settling still run before the clip starts.
    state(s).masterpieceRemaining = VARKHUL_WORLDFIRE_TOTAL_SECONDS - (WORLDFIRE_START - 2);
  },
  cues: [
    { at: 0.2, run: (s) => closeIn(s, 3) },
    { at: 6.6, run: (s) => closeIn(s, 4) },
  ],
  camera: [
    { at: 0, pos: [6, 22, -31], look: [0, 0, -1] },
    { at: 10, pos: [4, 20, -28], look: [0, 0, -1] },
  ],
  verify: (s) =>
    state(s).masterpieceWorldfireStage === 4
      ? missed(s, 'Worldfire')
      : `the fire reached stage ${state(s).masterpieceWorldfireStage}`,
};

export const VARKHUL_SCENARIOS: readonly ClipScenario[] = [
  makersBrand,
  frontal,
  cinderOrbs,
  sharedPyre,
  forgestorm,
  temperingRay,
  anvilsDecree,
  mastersAssembly,
  crucibleBeam,
  forgeLegion,
  masterpiece,
  worldfire,
];
