// The Nythraxis mechanic clips. Arena-local coordinates: the hall runs z 16 to
// 116 and x +/-50, the dais is at (0, 96), the flanking platforms at (+/-30,
// 96), the wardstones at (0, 62) and (+/-30, 74). Every scene keeps the boss
// facing south, towards the camera.

import type { Entity } from '../../../src/sim/types';
import type { BossStaging, ClipStage } from '../stage';
import type { ClipScenario, RaiderSpec, Spot } from '../types';

const ARENA = 'nythraxis_boss_arena';
const BOSS = 'nythraxis_scourge_of_thornpeak';
const PARKED = 999;

type State = NonNullable<Entity['nythraxis']>;

const TIMERS = {
  gravebreaker: 'gravebreakerTimer',
  curse: 'dreadCurseTimer',
  spike: 'boneSpikeTimer',
  eruption: 'eruptionTimer',
  gravefire: 'gravefireTimer',
  sigil: 'sigilTimer',
  rend: 'soulRendTimer',
  rage: 'deathlessTimer',
} as const satisfies Record<string, keyof State>;
type Verb = keyof typeof TIMERS;

export const NYTHRAXIS_STAGING: BossStaging = {
  bossTemplateId: BOSS,
  arenaId: ARENA,
  botNames: Array.from({ length: 9 }, (_, i) => `NythraxisBot${i + 1}`),
  raidCommand: (difficulty) => `/dev nythraxisraid ${difficulty}`,
  quiet: (boss, allowed) => {
    const st = boss.nythraxis;
    if (!st) return;
    for (const [verb, timer] of Object.entries(TIMERS)) {
      if (!allowed.has(verb)) st[timer] = PARKED;
    }
  },
};

function state(stage: ClipStage): State {
  const st = stage.boss.nythraxis;
  if (!st) throw new Error('the encounter is not running');
  return st;
}

function fire(stage: ClipStage, verb: Verb): void {
  stage.allowed.add(verb);
  stage.say(`/dev nyx ${verb}`);
}

/** Play the 70% transition out; Brother Aldric walks off before the clip. */
function phaseTwo(stage: ClipStage): void {
  stage.say('/dev nyx phase2');
  stage.advanceUntil('phase 2', () => state(stage).phase === 2, 45);
  stage.advance(20 * 12);
}

const tookDamage = (stage: ClipStage, ability: string): string[] =>
  stage.events.flatMap((e) =>
    e.type === 'damage' && e.ability === ability
      ? [e.targetId === stage.tank.id ? 'tank' : (stage.nameOf(e.targetId) ?? '')].filter(Boolean)
      : [],
  );

/** Melee at the boss's back, casters in an arc on his flanks. */
function raid(bossAt: Spot, overrides: Record<string, Spot> = {}): RaiderSpec[] {
  const [x, z] = bossAt;
  const at = (name: string, dx: number, dz: number): Spot => overrides[name] ?? [x + dx, z + dz];
  return [
    { name: 'axe', cls: 'warrior', at: at('axe', -2.5, 5) },
    { name: 'blade', cls: 'rogue', at: at('blade', 0.5, 5.6) },
    { name: 'hammer', cls: 'paladin', at: at('hammer', 3.2, 4.6) },
    { name: 'bow', cls: 'hunter', at: at('bow', 15, 0), spell: 'arcane_shot' },
    { name: 'frost', cls: 'mage', at: at('frost', -14, -3), spell: 'frostbolt' },
    { name: 'shadow', cls: 'warlock', at: at('shadow', 13, -7), spell: 'shadow_bolt' },
    { name: 'light', cls: 'priest', at: at('light', -11, -10), spell: 'smite' },
    { name: 'wild', cls: 'druid', at: at('wild', -16, 4), spell: 'wrath' },
    { name: 'storm', cls: 'shaman', at: at('storm', 6.5, -9.5), spell: 'lightning_bolt' },
  ];
}

const HALL: Spot = [0, 82];
const TANK: Spot = [0, 76.5];

function hallCamera(seconds: number): ClipScenario['camera'] {
  return [
    { at: 0, pos: [7, 11, 61], look: [0, 1.5, 80] },
    { at: seconds, pos: [4, 11, 61.5], look: [0, 1.5, 80] },
  ];
}

const gravebreaker: ClipScenario = {
  id: 'raid/nythraxis/gravebreaker',
  difficulty: 'normal',
  seconds: 7,
  posterAt: 4.6,
  // Two raiders start in front beside the tank and clear out before the swing.
  raiders: raid(HALL, {
    hammer: [3.5, 76],
    shadow: [-5, 74.5],
    bow: [4, 95],
    storm: [-9, 92],
    light: [-13, 86],
    frost: [-14, 80],
    wild: [-3, 97],
  }),
  tankAt: TANK,
  bossAt: HALL,
  cues: [
    {
      at: 1.2,
      run: (s) => {
        s.move('hammer', [4.4, 86.5]);
        s.move('shadow', [-11, 82]);
      },
    },
    { at: 3.6, run: (s) => fire(s, 'gravebreaker') },
  ],
  camera: [
    // From his side: the front, with only the tank in it, is screen right.
    { at: 0, pos: [17, 8, 75], look: [0, 2, 81] },
    { at: 7, pos: [18, 8, 78], look: [0, 2, 81] },
  ],
  verify: (s) => {
    if ((state(s).gravebreakerCasts ?? 0) < 1) return 'Gravebreaker never landed';
    const hit = tookDamage(s, 'Gravebreaker');
    return hit.length ? `Gravebreaker hit ${hit.join(', ')}` : null;
  },
};

const graveEruption: ClipScenario = {
  id: 'raid/nythraxis/grave-eruption',
  difficulty: 'normal',
  seconds: 7.5,
  posterAt: 3.2,
  raiders: raid(HALL),
  tankAt: TANK,
  bossAt: HALL,
  cues: [
    { at: 0.8, run: (s) => fire(s, 'eruption') },
    {
      // A beat after the circles show: they are drawn, then the raid reacts.
      at: 2.1,
      run: (s) => s.leaveCircles(state(s).eruptionPoints ?? [], 3),
    },
  ],
  camera: hallCamera(7.5),
  verify: (s) => {
    if (!state(s).graveFlames?.length) return 'no ground is burning at the end';
    const hit = tookDamage(s, 'Grave Eruption');
    return hit.length ? `the eruption hit ${hit.join(', ')}` : null;
  },
};

const deathlessRage: ClipScenario = {
  id: 'raid/nythraxis/deathless-rage',
  difficulty: 'normal',
  seconds: 10,
  posterAt: 6,
  raiders: raid(HALL, {
    storm: [6, 67],
    wild: [-20, 78],
    bow: [20, 78],
    light: [-10, 70],
    frost: [-13, 82],
    shadow: [13, 81],
  }),
  tankAt: TANK,
  bossAt: HALL,
  setup: phaseTwo,
  cues: [
    { at: 0.4, run: (s) => fire(s, 'rage') },
    {
      at: 1,
      run: (s) => {
        for (const name of ['storm', 'wild', 'bow']) s.hold(name);
        s.move('storm', [2.8, 62.5]);
        s.move('wild', [-27, 75]);
        s.move('bow', [27, 75]);
      },
    },
    { at: 2.4, run: (s) => channelWards(s, ['storm', 'wild', 'bow']) },
  ],
  camera: [
    // All three stones, then one channeler up close, then the king stunned.
    { at: 0, pos: [0, 14, 43], look: [0, 1, 74] },
    { at: 2.8, pos: [0, 14, 43], look: [0, 1, 74] },
    { at: 4.4, pos: [7, 5, 54], look: [-0.5, 3, 74] },
    { at: 6.6, pos: [7, 5, 54], look: [-0.5, 3, 74] },
    { at: 7.6, pos: [8, 8, 60], look: [0, 3, 81] },
    { at: 10, pos: [6, 8, 61], look: [0, 3, 81] },
  ],
  verify: (s) => {
    const st = state(s);
    if (st.wardChannels.length !== 3) return 'Deathless Rage never started';
    return st.deathlessStunRemaining > 0 ? null : 'the wardstones did not interrupt him';
  },
};

function channelWards(stage: ClipStage, names: readonly string[]): void {
  for (const name of names) {
    const p = stage.raider(name);
    const nearest = state(stage)
      .wardChannels.map((c) => stage.sim.entities.get(c.objectId))
      .filter((w): w is Entity => !!w)
      .sort(
        (a, b) =>
          Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) -
          Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z),
      )[0];
    if (nearest) stage.sim.pickUpObject(nearest.id, p.id);
  }
}

const SIGIL_START: Spot = [-8, 86];

const bindingSigil: ClipScenario = {
  id: 'raid/nythraxis/binding-sigil',
  difficulty: 'normal',
  seconds: 9,
  posterAt: 3.4,
  raiders: raid(SIGIL_START),
  tankAt: [-12.5, 82.5],
  bossAt: SIGIL_START,
  cues: [
    { at: 0.6, run: (s) => fire(s, 'sigil') },
    // The tank backs across the platform so the king walks over the sigil.
    { at: 1.8, run: (s) => s.moveTank([-34, 97]) },
    {
      at: 3.2,
      run: (s) => {
        s.move('axe', [-24, 97]);
        s.move('blade', [-24, 94]);
        s.move('hammer', [-25, 91]);
      },
    },
  ],
  camera: [
    { at: 0, pos: [-14, 15, 64], look: [-18, 1.5, 90] },
    { at: 9, pos: [-20, 14, 68], look: [-26, 1.5, 93] },
  ],
  verify: (s) => {
    const bound = s.boss.auras.some((a) => a.id.startsWith('nythraxis_bound'));
    return bound ? null : 'the king was never bound on the sigil';
  },
};

const STACK: Spot = [0, 66];

const soulRend: ClipScenario = {
  id: 'raid/nythraxis/soul-rend',
  difficulty: 'normal',
  seconds: 10,
  posterAt: 5,
  raiders: raid(HALL),
  tankAt: TANK,
  bossAt: HALL,
  setup: phaseTwo,
  cues: [
    { at: 0.5, run: (s) => fire(s, 'rend') },
    {
      at: 1.6,
      run: (s) => {
        state(s).soulRendMarks.forEach((mark, i) => {
          const name = s.nameOf(mark.playerId);
          if (name) s.move(name, [STACK[0] + (i - 1) * 1.8, STACK[1] + (i % 2)]);
        });
      },
    },
  ],
  camera: [
    { at: 0, pos: [7, 13, 52], look: [0, 1.5, 78] },
    { at: 4, pos: [5, 11, 53], look: [0, 1.5, 73] },
    { at: 10, pos: [5, 11, 53], look: [0, 1.5, 73] },
  ],
  verify: (s) => {
    const hit = [...new Set(tookDamage(s, 'Soul Rend'))];
    if (hit.length !== 3) return `Soul Rend detonated on ${hit.length} of 3 marks`;
    const at = hit.map((n) => s.raider(n).pos);
    const spread = Math.max(...at.flatMap((a) => at.map((b) => Math.hypot(a.x - b.x, a.z - b.z))));
    return spread <= 5 ? null : `the marked raiders were ${spread.toFixed(1)} yd apart`;
  },
};

const boneSpike: ClipScenario = {
  id: 'raid/nythraxis/bone-spike',
  difficulty: 'normal',
  seconds: 7,
  posterAt: 2.6,
  raiders: raid(HALL),
  tankAt: TANK,
  bossAt: HALL,
  cues: [
    { at: 0.8, run: (s) => fire(s, 'spike') },
    {
      at: 2,
      run: (s) => {
        const spikes = state(s).boneSpikes ?? [];
        const pinned = new Set(spikes.map((spike) => s.nameOf(spike.playerId)));
        [...s.raiders.keys()]
          .filter((name) => !pinned.has(name))
          .forEach((name, i) => {
            if (spikes.length) s.attack(name, spikes[i % spikes.length].spikeId);
          });
      },
    },
  ],
  camera: hallCamera(7),
  verify: (s) => {
    const impaled = s.events.some((e) => e.type === 'aura' && e.name === 'Impaled' && e.gained);
    if (!impaled) return 'nobody was impaled';
    return state(s).boneSpikes?.length ? 'a spike is still standing' : null;
  },
};

const dreadCurse: ClipScenario = {
  id: 'raid/nythraxis/dread-curse',
  difficulty: 'normal',
  seconds: 7.5,
  posterAt: 4.6,
  raiders: raid(HALL, { axe: [5, 77.5], storm: [-9, 73], shadow: [14, 80] }),
  tankAt: [-1.5, 76.5],
  bossAt: HALL,
  // The first stack lands before the clip, the second one calls the swap.
  setup: (s) => fire(s, 'curse'),
  cues: [
    { at: 1.2, run: (s) => fire(s, 'curse') },
    { at: 2.8, run: (s) => s.taunt('axe') },
    { at: 3.4, run: (s) => s.moveTank([-9, 73]) },
  ],
  camera: [
    { at: 0, pos: [7, 7, 65], look: [0, 2.2, 80] },
    { at: 7.5, pos: [8, 7, 65], look: [0, 2.2, 80] },
  ],
  verify: (s) => {
    const curse = s.tank.auras.find((a) => a.id === 'nythraxis_dread_curse');
    if ((curse?.stacks ?? 0) < 2) return 'the first tank never reached two stacks';
    return s.boss.aggroTargetId === s.raider('axe').id ? null : 'the swap did not hold';
  },
};

const kingsWrath: ClipScenario = {
  id: 'raid/nythraxis/kings-wrath',
  difficulty: 'normal',
  seconds: 8,
  posterAt: 2,
  raiders: raid(HALL),
  tankAt: TANK,
  bossAt: HALL,
  setup: phaseTwo,
  cues: [
    { at: 1, run: (s) => s.setBossHealth(0.29) },
    { at: 3.2, run: (s) => fire(s, 'eruption') },
    { at: 4.5, run: (s) => s.leaveCircles(state(s).eruptionPoints ?? [], 3) },
  ],
  camera: [
    { at: 0, pos: [6, 7, 66], look: [0, 4, 82] },
    { at: 2.6, pos: [6, 7, 66], look: [0, 4, 82] },
    { at: 4, pos: [8, 13, 57], look: [0, 2.5, 81] },
    { at: 8, pos: [8, 13, 57], look: [0, 2.5, 81] },
  ],
  verify: (s) => {
    if (state(s).phase !== 3) return 'phase 3 never began';
    const hit = tookDamage(s, 'Grave Eruption');
    return hit.length ? `the eruption hit ${hit.join(', ')}` : null;
  },
};

const crownEndures: ClipScenario = {
  id: 'raid/nythraxis/crown-endures',
  difficulty: 'normal',
  seconds: 7,
  posterAt: 2.4,
  raiders: raid(HALL),
  tankAt: TANK,
  bossAt: HALL,
  cues: [{ at: 0.2, run: (s) => s.say('/dev nyx enrage 1') }],
  camera: [
    { at: 0, pos: [5, 7, 65], look: [0, 4, 82] },
    { at: 7, pos: [4, 6, 69], look: [0, 4.5, 82] },
  ],
  verify: (s) => ((state(s).enrageStacks ?? 0) > 0 ? null : 'the enrage never began'),
};

export const NYTHRAXIS_SCENARIOS: readonly ClipScenario[] = [
  gravebreaker,
  graveEruption,
  deathlessRage,
  bindingSigil,
  soulRend,
  boneSpike,
  dreadCurse,
  kingsWrath,
  crownEndures,
];
