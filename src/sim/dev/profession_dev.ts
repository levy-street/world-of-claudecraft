// /dev profession and /dev recipes (reached only through handleDevChat, behind
// the ctx.devCommands gate):
//
//   /dev profession <id> <skill>   set one craft or gathering skill
//   /dev profession max            set every one of them to its content cap
//   /dev recipes                   learn every recipe and enchant formula
//
// Skills are granted through the ordinary gain primitives from zero, so the
// content caps stay enforced in one place. The archetype ceiling is untouched.

import { ENCHANTS } from '../content/enchants';
import {
  CRAFT_RING,
  GATHERING_PROFESSION_IDS,
  GATHERING_PROFESSIONS,
} from '../content/professions';
import { ALL_RECIPES } from '../content/recipes';
import { acquireRecipe } from '../professions/crafting';
import { learnEnchantFormula } from '../professions/enchant_formula';
import {
  drainGatheringGrants,
  isGatheringProfessionId,
  queueGatheringGrant,
} from '../professions/gathering';
import { gainCraftSkill } from '../professions/wheel';
import type { PlayerMeta } from '../sim';
import type { SimContext } from '../sim_context';

export interface DevProfession {
  id: string;
  maxSkill: number;
}

/** Every profession a skill can be set on: the gathering five, then the craft ring. */
export function devProfessions(): DevProfession[] {
  return [
    ...GATHERING_PROFESSION_IDS.map((id) => ({ id, maxSkill: GATHERING_PROFESSIONS[id].maxSkill })),
    ...CRAFT_RING.map(({ id, maxSkill }) => ({ id, maxSkill })),
  ];
}

function setSkill(meta: PlayerMeta, id: string, skill: number): void {
  if (!isGatheringProfessionId(id)) {
    meta.craftSkills[id] = 0;
    gainCraftSkill(meta.craftSkills, id, skill);
    return;
  }
  // Land anything still queued first, so it cannot stack on the chosen value,
  // then drain at once: the tick drain skips a dead player.
  drainGatheringGrants(meta);
  meta.gatheringProficiency[id] = 0;
  queueGatheringGrant(meta, id, skill);
  drainGatheringGrants(meta);
}

function learnAllRecipes(ctx: SimContext, meta: PlayerMeta): number {
  let learned = 0;
  for (const recipe of ALL_RECIPES) {
    const source = recipe.acquisition?.[0];
    if (source && acquireRecipe(ctx, meta.entityId, recipe.id, source).ok) learned++;
  }
  for (const enchant of Object.values(ENCHANTS)) {
    if (learnEnchantFormula(meta, enchant)) learned++;
  }
  return learned;
}

/** Handles the commands above; false when `raw` is neither. */
export function handleProfessionDevChat(ctx: SimContext, raw: string, pid: number): boolean {
  const match = /^\/dev\s+(professions?|recipes)(?:\s+(.*?))?\s*$/i.exec(raw);
  if (!match) return false;
  const meta = ctx.players.get(pid);
  if (!meta) return true;
  const args = (match[2] ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  const log = (text: string): void => ctx.emit({ type: 'log', text, pid });

  if (match[1].toLowerCase() === 'recipes') {
    if (args.length > 0) {
      ctx.error(pid, '[dev] Usage: /dev recipes.');
      return true;
    }
    const learned = learnAllRecipes(ctx, meta);
    ctx.markDeedsDirty(pid);
    log(`[dev] Learned ${learned} recipes; every recipe is now known.`);
    return true;
  }

  const professions = devProfessions();
  if (args.length === 1 && args[0] === 'max') {
    for (const { id, maxSkill } of professions) setSkill(meta, id, maxSkill);
    ctx.markDeedsDirty(pid);
    log(`[dev] Set all ${professions.length} professions to their maximum.`);
    return true;
  }
  if (args.length !== 2) {
    ctx.error(pid, '[dev] Usage: /dev profession <id> <skill>, or /dev profession max.');
    return true;
  }
  const profession = professions.find(({ id }) => id === args[0]);
  if (!profession) {
    ctx.error(
      pid,
      `[dev] Unknown profession '${args[0]}'. Options: ${professions.map(({ id }) => id).join(', ')}.`,
    );
    return true;
  }
  const skill = /^\d+$/.test(args[1]) ? Number(args[1]) : Number.NaN;
  if (!(skill <= profession.maxSkill)) {
    ctx.error(
      pid,
      `[dev] ${profession.id} skill must be a whole number from 0 to ${profession.maxSkill}.`,
    );
    return true;
  }
  setSkill(meta, profession.id, skill);
  ctx.markDeedsDirty(pid);
  log(`[dev] Set ${profession.id} to ${skill}.`);
  return true;
}
