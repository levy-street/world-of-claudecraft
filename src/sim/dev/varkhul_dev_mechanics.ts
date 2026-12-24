// [dev] Varkhul's triggers. Same rule as Ignivar's: a timed mechanic has its
// own timer set to one tick, a phase mechanic has his health set just under its
// threshold, and the encounter does the rest.

import {
  VARKHUL_MASTERPIECE_UNBOUND_HP_THRESHOLD,
  VARKHUL_MASTERS_ASSEMBLY_HP_THRESHOLD,
} from '../encounters/varkhul';
import type { SimContext } from '../sim_context';
import { DT, type Entity, type VarkhulEncounterState } from '../types';
import {
  VARKHUL_FORGE_PRESSURE_HP_THRESHOLD,
  VARKHUL_FORGE_TEACHING_HP_THRESHOLD,
} from '../varkhul_forge_intermission';
import type { RaidDevTriggerResult } from './raid_dev_triggers';

export const VARKHUL_DEV_TRIGGERS = [
  'brand',
  'frontal',
  'orbs',
  'pyre',
  'forgestorm',
  'ray',
  'anvil',
  'beam',
  'assembly',
  'finale',
  'finish',
] as const;

const ok = (message: string): RaidDevTriggerResult => ({ ok: true, message });
const no = (message: string): RaidDevTriggerResult => ({ ok: false, message });

/** Longer than any Assembly, so no further Artificer is queued. */
const NO_MORE_ARTIFICERS_SECONDS = 999;

function healthUnder(boss: Entity, threshold: number): void {
  boss.hp = Math.min(boss.hp, Math.max(1, Math.floor(boss.maxHp * (threshold - 0.01))));
}

export function triggerVarkhulMechanic(
  ctx: SimContext,
  pid: number,
  boss: Entity,
  trigger: string,
): RaidDevTriggerResult {
  const st = boss.varkhul;
  if (!st) return no('Pull Varkhul first; triggers act on the live fight.');
  if (trigger === 'finish') return finishAssemblyPhase(ctx, pid, st);
  const assemblyDone = st.assemblyTriggered && st.assemblyPhase === 'done';
  if (st.assemblyTriggered && !assemblyDone) {
    return no("The Master's Assembly is running: /dev varkhul trigger finish ends it.");
  }
  const worldfire = st.masterpieceTriggered && st.assemblyRuneDifficulty === 'heroic';
  if (worldfire && !['frontal', 'anvil', 'assembly', 'finale'].includes(trigger)) {
    return no("Worldfire leaves only his frontal and Anvil's Decree.");
  }
  switch (trigger) {
    case 'brand':
      st.makersBrandTimer = DT;
      return ok("Maker's Brand: next tick, once his target is in melee reach.");
    case 'frontal':
      st.frontalTimer = DT;
      return ok('Frontal: next tick, after any ability in flight.');
    case 'orbs':
      st.cinderOrbsTimer = DT;
      return ok('Cinder Orbs: next tick, after any ability in flight.');
    case 'pyre':
      st.sharedPyreTimer = DT;
      return ok('Shared Pyre: next tick, after any ability in flight.');
    case 'forgestorm':
      st.forgestormTimer = DT;
      return ok('Forgestorm: next tick, after any ability in flight.');
    case 'ray':
      st.interceptBeamTimer = DT;
      return ok('Tempering Ray: next tick, after any ability in flight.');
    case 'anvil':
      st.anvilTimer = DT;
      return ok("Anvil's Decree: next tick, after any ability in flight.");
    case 'beam':
      return triggerBeam(boss, st, assemblyDone);
    case 'assembly':
      if (st.assemblyTriggered) return no("The Master's Assembly has already run in this pull.");
      healthUnder(boss, VARKHUL_MASTERS_ASSEMBLY_HP_THRESHOLD);
      return ok("The Master's Assembly: next tick. /dev varkhul trigger finish ends it.");
    case 'finale':
      if (!assemblyDone) {
        return no('The finale needs the Assembly finished: trigger assembly, then finish.');
      }
      if (st.masterpieceTriggered) return no('The finale has already started in this pull.');
      healthUnder(boss, VARKHUL_MASTERPIECE_UNBOUND_HP_THRESHOLD);
      return ok('The finale: Masterpiece Unbound on Normal, Worldfire on Heroic, next tick.');
    default:
      return no('Unknown Varkhul trigger.');
  }
}

/** The beams outside the Assembly run once before it and once after it. */
function triggerBeam(
  boss: Entity,
  st: VarkhulEncounterState,
  assemblyDone: boolean,
): RaidDevTriggerResult {
  if (st.forgeBeamWindow !== 'idle') return no('A Crucible Beam is already up.');
  if (st.forgeBeamFinalTriggered || st.masterpieceTriggered) {
    return no('The finale has started and brings its own beams.');
  }
  if (assemblyDone ? st.forgeBeamPressureTriggered : st.forgeBeamTeachingTriggered) {
    return no(
      assemblyDone
        ? 'The beam after the Assembly has already run; the finale brings the last ones.'
        : 'The beam before the Assembly has already run: trigger assembly for more.',
    );
  }
  healthUnder(
    boss,
    assemblyDone ? VARKHUL_FORGE_PRESSURE_HP_THRESHOLD : VARKHUL_FORGE_TEACHING_HP_THRESHOLD,
  );
  return ok('Crucible Beam: next tick, after any ability in flight.');
}

/** Win the Assembly the way the raid would: no wave left to come, every add dead. */
function finishAssemblyPhase(
  ctx: SimContext,
  pid: number,
  st: VarkhulEncounterState,
): RaidDevTriggerResult {
  if (!st.assemblyTriggered || st.assemblyPhase === 'done') {
    return no("Nothing to finish: only the Master's Assembly is a phase with an end.");
  }
  if (st.assemblyPhase === 'idle') {
    return no('He is still walking to his anvil; finish works once the Assembly begins.');
  }
  if (st.assemblyPhase === 'stunned') {
    st.assemblyStunRemaining = DT;
    return ok('The Shattered Forge stun ends now.');
  }
  st.assemblyNextWaveIndex = st.assemblyIntermissionWaves;
  st.assemblyPortalSpawns = [];
  st.assemblyArtificerPortalSpawns = [];
  st.assemblyArtificerNextSpawnRemaining = NO_MORE_ARTIFICERS_SECONDS;
  const killer = ctx.entities.get(pid) ?? null;
  for (const id of st.assemblyAddIds) {
    const add = ctx.entities.get(id);
    if (add && !add.dead) ctx.handleDeath(add, killer);
  }
  return ok('The Forge Legion is destroyed: the forge shatters and stuns him next tick.');
}
