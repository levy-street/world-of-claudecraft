// Level-matched gear drops inside a delve descent. Descent
// enemies drop only copper, and Endless has no chest, so a player who walks in
// ungeared never finds an upgrade. Every kill now has a small chance to leave
// one piece of existing at-level gear on the corpse, for the killer's own armor
// type and a slot their class can wear, so it can be looted and worn mid-run.
//
//   chance  5% (elites and bosses 15%), +0.5% per Luck above 1
//   level   gear whose source level is within 1 of the player's (widening to 3,
//           then 5, if that band is empty), never above what they can equip; up to
//           level 4 the plain Eastbrook vendor pieces join in, since almost no green
//           exists that low
//   quality green 75%, blue 25%; each Luck above 1 moves 2% to blue, at most 60%
//
// Determinism: every draw comes from the player's run-local Votive proc stream
// (votive_effects.ts procRoll), never the shared ctx.rng, so the rest of the
// loot table and every other system see the same draws as before.
//
// src/sim-pure: no DOM/Three, no Math.random/Date.now.

import { ITEMS, MOBS } from '../data';
import { armorTypeForItem, canEquipItem, maxArmorTypeForClass } from '../equipment_rules';
import { itemSourceLevel } from '../item_level';
import { requiredLevelFor } from '../item_level_req';
import type { PlayerMeta } from '../sim';
import type { SimContext } from '../sim_context';
import type { Entity, ItemDef, LootSlot, PlayerClass } from '../types';
import { descentLuck } from './votive_core';
import { descentProcRoll } from './votive_effects';

export const DESCENT_GEAR = {
  chance: 0.05,
  eliteChance: 0.15,
  chancePerLuck: 0.0025,
  rareChance: 0.25,
  rarePerLuck: 0.01,
  rareCap: 0.6,
  /** Up to this level STARTER_GEAR can drop too. */
  starterUntil: 4,
  /** Source-level bands tried in turn until one has gear. */
  bands: [1, 3, 5],
};

/** Eastbrook's plain vendor stock: a first upgrade over what a character starts with. */
export const STARTER_GEAR: readonly string[] = [
  'bronzework_mace',
  'eastbrook_buckler',
  'eastbrook_greatsword',
  'hickory_shortstaff',
  'hobnail_boots',
  'vale_carving_knife',
  'valespun_robe',
];

type GearQuality = 'uncommon' | 'rare';

interface GearEntry {
  id: string;
  def: ItemDef;
  level: number;
  quality: GearQuality;
}

let pool: GearEntry[] | null = null;

/** Every green and blue equippable piece that has a real drop or quest source. */
function gearPool(): GearEntry[] {
  if (pool) return pool;
  pool = [];
  for (const [id, def] of Object.entries(ITEMS)) {
    if (!def.slot || (def.quality !== 'uncommon' && def.quality !== 'rare')) continue;
    if (def.questTool || def.classLocked) continue;
    const level = itemSourceLevel(id);
    if (level === undefined) continue;
    pool.push({ id, def, level, quality: def.quality });
  }
  // Stable order (ids), so a draw index always means the same piece.
  pool.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return pool;
}

/** Classes that fight with spells alone: a weapon without Intellect is no use to them. */
const CASTERS: ReadonlySet<PlayerClass> = new Set(['mage', 'priest', 'warlock']);

/** Gear this class wears as its own: armor of exactly its armor type, or any
 * non-armor piece (weapons, jewelry, cloaks) it can equip; a caster's weapon has to
 * carry Intellect. */
function fitsClass(cls: PlayerClass, def: ItemDef): boolean {
  if (!canEquipItem(cls, def)) return false;
  if (CASTERS.has(cls) && def.slot === 'mainhand' && !def.stats?.int) return false;
  const armor = armorTypeForItem(def);
  return armor === null || armor === maxArmorTypeForClass(cls);
}

/** The pieces one roll may pick from, for this player and quality. */
export function descentGearCandidates(
  cls: PlayerClass,
  level: number,
  quality: GearQuality,
): string[] {
  const fits = gearPool().filter(
    (g) => g.quality === quality && fitsClass(cls, g.def) && requiredLevelFor(g.def) <= level,
  );
  const starter =
    level <= DESCENT_GEAR.starterUntil
      ? STARTER_GEAR.filter((id) => ITEMS[id] && fitsClass(cls, ITEMS[id]))
      : [];
  for (const band of DESCENT_GEAR.bands) {
    const near = fits.filter((g) => Math.abs(g.level - level) <= band);
    if (near.length > 0) return [...near.map((g) => g.id), ...starter];
  }
  return starter;
}

function rollForMember(ctx: SimContext, victim: Entity, meta: PlayerMeta): string | null {
  const b = meta.delveBoons;
  const e = ctx.entities.get(meta.entityId);
  if (!b || !e) return null;
  const template = MOBS[victim.templateId];
  const luckUp = Math.max(0, descentLuck(b) - 1);
  const base = template?.elite || template?.boss ? DESCENT_GEAR.eliteChance : DESCENT_GEAR.chance;
  if (descentProcRoll(b, e.id) >= base + DESCENT_GEAR.chancePerLuck * luckUp) return null;
  const rare = Math.min(
    DESCENT_GEAR.rareCap,
    DESCENT_GEAR.rareChance + DESCENT_GEAR.rarePerLuck * luckUp,
  );
  const first: GearQuality = descentProcRoll(b, e.id) < rare ? 'rare' : 'uncommon';
  let ids = descentGearCandidates(meta.cls, e.level, first);
  if (ids.length === 0)
    ids = descentGearCandidates(meta.cls, e.level, first === 'rare' ? 'uncommon' : 'rare');
  if (ids.length === 0) return null;
  return ids[Math.min(ids.length - 1, Math.floor(descentProcRoll(b, e.id) * ids.length))];
}

/**
 * The gear a descent kill leaves on the corpse: one roll per loot-eligible
 * player in a descent, each matched to that player. Empty outside a descent
 * and for player-owned mobs.
 */
export function descentGearDrops(
  ctx: SimContext,
  victim: Entity,
  eligible: PlayerMeta[],
  /** Who may keep a piece; everyone still rolls. */
  pays: (meta: PlayerMeta) => boolean = () => true,
): LootSlot[] {
  if (victim.kind !== 'mob' || victim.ownerId !== null) return [];
  const out: LootSlot[] = [];
  for (const meta of eligible) {
    const id = rollForMember(ctx, victim, meta);
    if (id && pays(meta)) out.push({ itemId: id, count: 1 });
  }
  return out;
}
