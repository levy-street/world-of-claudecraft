// The saved-build hover card, shared by the talents window's loadout menu and a
// build slot on the action bar. It names the build and its spec and, for a build
// saved with its gear ("New Build (save gear too)"), lists every saved piece with
// its quality color, the set's item level, and which pieces the bags cannot supply
// right now, so the player learns before switching that a piece will not equip.
//
// The availability column is the SAME planner the switch runs (planGearSwap in
// sim/loadout_gear.ts) against the client's mirrored bags and worn gear, so the
// card and the switch's own "you no longer have" notice cannot disagree.

import { type SavedLoadout, talentsFor } from '../sim/content/talents';
import { ITEMS } from '../sim/data';
import { planGearSwap, type UnavailableEquip } from '../sim/loadout_gear';
import type { EquipSlot, InvSlot, ItemInstancePayload, PlayerClass } from '../sim/types';
import { itemDisplayName } from './entity_i18n';
import { esc } from './esc';
import { wornItemLevel } from './gear_score_view';
import { formatNumber, type TranslationKey, t } from './i18n';
import { QUALITY_COLOR } from './icons';
import { itemSlotLabel } from './item_slot_labels';
import { tTalent } from './talent_i18n';

/** The worn and carried gear the availability column is planned against. */
export interface BuildGearWorld {
  inventory: readonly InvSlot[];
  equipment: Partial<Record<EquipSlot, string>>;
  equipmentInstances: Partial<Record<EquipSlot, ItemInstancePayload>>;
}

const UNAVAILABLE_KEY: Record<UnavailableEquip['reason'], TranslationKey> = {
  notHeld: 'hudChrome.talents.gearMissing',
  copyGone: 'hudChrome.talents.gearOtherCopy',
  takenByOtherSlot: 'hudChrome.talents.gearNeedsSecondCopy',
};

export interface BuildGearRow {
  slot: EquipSlot;
  itemId: string;
  /** Why the bags cannot supply this piece, or null when it is worn or carried. */
  missing: UnavailableEquip['reason'] | null;
}

/** The saved pieces in slot order with their availability, and the set's average
 *  item level (null when no saved piece has one). Pure apart from the item table. */
export function buildGearRows(
  loadout: SavedLoadout,
  world: BuildGearWorld,
): { rows: BuildGearRow[]; itemLevel: number | null } {
  const gear = loadout.gear;
  if (!gear) return { rows: [], itemLevel: null };
  const plan = planGearSwap(gear, [...world.inventory], world.equipment, world.equipmentInstances);
  const missing = new Map(plan.unavailable.map((u) => [u.slot, u.reason]));
  const slots = [...plan.alreadyWorn, ...plan.equips.map((e) => e.slot), ...missing.keys()];
  const order = new Map(Object.keys(gear).map((slot, i) => [slot, i]));
  const rows: BuildGearRow[] = [];
  let sum = 0;
  let count = 0;
  for (const slot of [...new Set(slots)].sort(
    (a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0),
  )) {
    const piece = gear[slot];
    if (!piece) continue;
    rows.push({ slot, itemId: piece.itemId, missing: missing.get(slot) ?? null });
    const item = ITEMS[piece.itemId];
    // The worn copy's own level when that exact copy is on, else the item's base.
    const instance = plan.alreadyWorn.includes(slot) ? world.equipmentInstances[slot] : undefined;
    const level = item ? wornItemLevel(item, instance) : undefined;
    if (level !== undefined) {
      sum += level;
      count += 1;
    }
  }
  return { rows, itemLevel: count > 0 ? Math.round((sum / count) * 10) / 10 : null };
}

/** The card's inner HTML. `hint` is the closing line (how to use the build). */
export function buildPresetTooltipHtml(
  loadout: SavedLoadout,
  cls: PlayerClass,
  world: BuildGearWorld,
  hint: string,
): string {
  const spec = talentsFor(cls)?.specs.find((s) => s.id === loadout.alloc.spec);
  let html = `<div class="tt-title">${esc(loadout.name)}</div>`;
  if (spec) {
    html += `<div class="tt-sub">${esc(tTalent({ kind: 'talentSpec', spec, field: 'name' }))}</div>`;
  }
  if (loadout.gear) {
    const { rows, itemLevel } = buildGearRows(loadout, world);
    const score =
      itemLevel === null
        ? ''
        : `<span>${esc(t('hudChrome.charSheet.gearScore'))} ${esc(formatNumber(itemLevel, { minimumFractionDigits: 1, maximumFractionDigits: 1 }))}</span>`;
    html += `<div class="build-tt-head"><span>${esc(t('hudChrome.talents.gearSaved'))}</span>${score}</div>`;
    html += '<div class="build-tt-gear">';
    for (const row of rows) {
      const item = ITEMS[row.itemId];
      const name = item ? itemDisplayName(item) : row.itemId;
      const color = QUALITY_COLOR[item?.quality ?? 'common'] ?? QUALITY_COLOR.common;
      const status = row.missing
        ? ` <span class="build-tt-missing">${esc(t(UNAVAILABLE_KEY[row.missing]))}</span>`
        : '';
      html +=
        `<span class="build-tt-slot">${esc(itemSlotLabel(row.slot))}</span>` +
        `<span style="color:${color}">${esc(name)}${status}</span>`;
    }
    html += '</div>';
  }
  return `<div class="build-tt${loadout.gear ? ' build-tt--gear' : ''}">${html}<div class="tt-sub build-tt-hint">${esc(hint)}</div></div>`;
}
