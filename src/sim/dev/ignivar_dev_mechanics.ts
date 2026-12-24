// [dev] Ignivar's triggers. A timed mechanic has its own timer set to one tick,
// so the encounter still casts it and still holds it behind whatever is in
// flight; a phase mechanic has his health set just under its threshold.

import {
  IGNIVAR_APOCALYPSE_HP_THRESHOLD,
  IGNIVAR_LAST_INFERNO_HP_THRESHOLD,
} from '../encounters/ignivar';
import { IGNIVAR_JUDGMENT_HP_THRESHOLD } from '../ignivar_forge_judgment';
import type { SimContext } from '../sim_context';
import { DT, type Entity, type IgnivarEncounterState } from '../types';
import type { RaidDevTriggerResult } from './raid_dev_triggers';

export const IGNIVAR_DEV_TRIGGERS = [
  'strike',
  'brand',
  'torrent',
  'rain',
  'meteors',
  'rays',
  'wave',
  'chains',
  'apocalypse',
  'judgment',
  'inferno',
  'finish',
] as const;

const ok = (message: string): RaidDevTriggerResult => ({ ok: true, message });
const no = (message: string): RaidDevTriggerResult => ({ ok: false, message });

function healthUnder(boss: Entity, threshold: number): void {
  boss.hp = Math.min(boss.hp, Math.max(1, Math.floor(boss.maxHp * (threshold - 0.01))));
}

export function triggerIgnivarMechanic(
  ctx: SimContext,
  pid: number,
  boss: Entity,
  trigger: string,
): RaidDevTriggerResult {
  const st = boss.ignivar;
  if (!st) return no('Pull Ignivar first; triggers act on the live fight.');
  if (trigger === 'finish') return finishPhase(ctx, pid, st);
  if (['moving', 'warning', 'active'].includes(st.forgeJudgmentPhase)) {
    return no('Judgment is running: /dev ignivar trigger finish ends it.');
  }
  const final = st.lastInfernoTriggered;
  switch (trigger) {
    case 'strike':
      if (final) return no('Forge Strike stops once Last Inferno begins.');
      st.forgeStrikeTimer = DT;
      return ok('Forge Strike: next tick, once his target is in melee reach.');
    case 'brand':
      st.brandTimer = DT;
      return ok('Brand of the Pyre: next tick, after any cast in flight.');
    case 'torrent':
      st.frontalTimer = DT;
      if (final) {
        st.finalFrontalTimer = DT;
        st.finalNextFrontal = 'searing';
      }
      return ok('Searing Torrent: next tick, after any cast in flight.');
    case 'rain':
      st.skyfireTimer = DT;
      if (final) {
        st.finalFrontalTimer = DT;
        st.finalNextFrontal = 'skyfire';
      }
      return ok('Rain of Cinders: next tick, after any cast in flight.');
    case 'meteors':
      st.meteorTimer = DT;
      return ok('Falling Cinders: next tick, whatever else he is casting.');
    case 'rays':
      st.rotatingRaysTimer = DT;
      return ok('Revolving Inferno: next tick, after any cast in flight.');
    case 'wave':
      if (final) return no('Forge Wave stops once Last Inferno begins.');
      st.forgeWaveTimer = DT;
      return ok('Forge Wave: next tick, once every Water Conduit is closed.');
    case 'chains':
      if (ctx.instances.find((c) => c.mobIds.includes(boss.id))?.difficulty !== 'heroic') {
        return no(
          'Chains of the Forge is Heroic only: /dev dungeon ignivar_raid_arena heroic, then /dev ignivarraid.',
        );
      }
      if (final) return no('Chains of the Forge stops once Last Inferno begins.');
      st.forgeChainsTimer = DT;
      return ok('Chains of the Forge: next tick, after any cast in flight.');
    case 'apocalypse':
      if (st.apocalypseTriggered) return no('Apocalypse has already started in this pull.');
      healthUnder(boss, IGNIVAR_APOCALYPSE_HP_THRESHOLD);
      return ok('Apocalypse: next tick. /dev ignivar trigger finish kills the Heart.');
    case 'judgment':
      if (!st.apocalypseResolved) {
        return no('Judgment needs Apocalypse finished: trigger apocalypse, then finish.');
      }
      if (st.forgeJudgmentPhase === 'done') return no('Judgment has already run in this pull.');
      healthUnder(boss, IGNIVAR_JUDGMENT_HP_THRESHOLD);
      return ok('Judgment of the Forge: begins once nothing else is in flight.');
    case 'inferno':
      if (st.forgeJudgmentPhase !== 'done') {
        return no('Last Inferno needs Judgment finished: trigger judgment, then finish.');
      }
      if (final) return no('Last Inferno has already started in this pull.');
      healthUnder(boss, IGNIVAR_LAST_INFERNO_HP_THRESHOLD);
      return ok('Last Inferno: begins once nothing else is in flight.');
    default:
      return no('Unknown Ignivar trigger.');
  }
}

/** End the running phase the way the raid would: the Heart dies, Judgment runs out. */
function finishPhase(
  ctx: SimContext,
  pid: number,
  st: IgnivarEncounterState,
): RaidDevTriggerResult {
  const heart = st.apocalypseAddId === null ? undefined : ctx.entities.get(st.apocalypseAddId);
  if (st.apocalypseTriggered && !st.apocalypseResolved && heart && !heart.dead) {
    ctx.handleDeath(heart, ctx.entities.get(pid) ?? null);
    return ok('The Heart of the End is destroyed: Apocalypse is over.');
  }
  if (st.forgeJudgmentPhase === 'moving') {
    return no('He is still walking to the center; finish works once Judgment is cast.');
  }
  if (st.forgeJudgmentPhase === 'warning' || st.forgeJudgmentPhase === 'active') {
    st.forgeJudgmentRemaining = DT;
    return ok('Judgment of the Forge ends now.');
  }
  return no('Nothing to finish: only Apocalypse and Judgment are phases with an end.');
}
