import {
  computeTalentModifiers,
  SAVED_LOADOUT_BAR_SLOTS,
  type TalentAllocation,
} from '../../../sim/content/talents';
import { abilitiesKnownAt } from '../../../sim/data';
import type { AbilityDef, PlayerClass } from '../../../sim/types';
import type { PetCommand } from '../../../world_api/pet';
import { isBuildSlotName } from './build_slot_core';
import { isPetSlotCommand } from './pet_slot_core';

// A 'pet' slot runs one of the pet-bar commands (pet_slot_core.ts). A 'build' slot
// loads the saved build its id names (build_slot_core.ts).
export type HotbarAction =
  | { type: 'ability'; id: string }
  | { type: 'item'; id: string }
  | { type: 'pet'; id: PetCommand }
  | { type: 'build'; id: string }
  | null;

export interface HotbarStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const HOTBAR_ACTION_MIME = 'application/x-woc-hotbar-action';

// The basic Attack is not a HotbarAction (it has no ability/item id): it is the
// fixed slot-0 button gated by the Interface showAttackButton setting. So a drag of
// the spellbook Attack row carries its OWN marker MIME rather than an encoded action,
// and dropping it anywhere on the action bar just turns showAttackButton back on
// (which restores Attack to slot 0). Kept distinct from HOTBAR_ACTION_MIME so the
// normal ability/item drop path never mistakes it for an assignable action.
export const HOTBAR_ATTACK_MIME = 'application/x-woc-hotbar-attack';

// True when an in-progress drag carries the Attack marker. Reads DataTransfer.types
// (available during dragover, unlike getData) so the action bar can accept the drop.
export function dragCarriesAttack(types: readonly string[] | undefined): boolean {
  return types?.includes(HOTBAR_ATTACK_MIME) ?? false;
}

export type AttackDragDisposition = 'ignore' | 'highlight' | 'restore';

// Only the fixed slot-0 destination accepts the drag. Other slots keep the browser's
// not-allowed cursor instead of promising a drop whose result would land elsewhere.
export function attackDragDisposition(
  types: readonly string[] | undefined,
  slot: number,
  phase: 'over' | 'drop',
): AttackDragDisposition {
  if (!dragCarriesAttack(types) || slot !== 0) return 'ignore';
  if (phase === 'drop') return 'restore';
  return 'highlight';
}

/** One rule for every action-bar entry point: passive abilities are informational only. */
export function isAbilityActionBarEligible(
  ability: Pick<AbilityDef, 'passive' | 'hiddenFromPlayer'> | null | undefined,
): boolean {
  return (
    ability !== null &&
    ability !== undefined &&
    ability.passive !== true &&
    ability.hiddenFromPlayer !== true
  );
}

export function sanitizeHotbarAction(
  action: HotbarAction,
  isAbilityEligible: (id: string) => boolean,
): HotbarAction {
  return action?.type === 'ability' && !isAbilityEligible(action.id) ? null : action;
}

export function sanitizeHotbarActions(
  actions: readonly HotbarAction[],
  isAbilityEligible: (id: string) => boolean,
): HotbarAction[] {
  return actions.map((action) => sanitizeHotbarAction(action, isAbilityEligible));
}

export function storedHotbarHasIneligibleAbility(
  value: unknown,
  isAbilityEligible: (id: string) => boolean,
): boolean {
  if (!Array.isArray(value)) return false;
  return value.some((entry) => {
    if (typeof entry === 'string') return !isAbilityEligible(entry);
    if (!entry || typeof entry !== 'object') return false;
    const action = entry as { type?: unknown; id?: unknown };
    return (
      action.type === 'ability' && typeof action.id === 'string' && !isAbilityEligible(action.id)
    );
  });
}

export function encodeHotbarAction(action: Exclude<HotbarAction, null>): string {
  return JSON.stringify(action);
}

export function encodeStoredHotbarAction(action: HotbarAction): string | null {
  return action === null ? null : encodeHotbarAction(action);
}

export function parseHotbarAction(
  value: unknown,
  abilityExists: (id: string) => boolean,
  itemExists: (id: string) => boolean,
): Exclude<HotbarAction, null> | null {
  if (!value || typeof value !== 'object') return null;
  const action = value as { type?: unknown; id?: unknown };
  if (typeof action.id !== 'string') return null;
  if (action.type === 'ability' && abilityExists(action.id))
    return { type: 'ability', id: action.id };
  if (action.type === 'item' && itemExists(action.id)) return { type: 'item', id: action.id };
  if (action.type === 'pet' && isPetSlotCommand(action.id)) return { type: 'pet', id: action.id };
  if (action.type === 'build' && isBuildSlotName(action.id))
    return { type: 'build', id: action.id };
  return null;
}

export function parseStoredHotbarAction(
  raw: string | null,
  abilityExists: (id: string) => boolean,
  itemExists: (id: string) => boolean,
): Exclude<HotbarAction, null> | null {
  if (raw === null) return null;
  try {
    return parseHotbarAction(JSON.parse(raw), abilityExists, itemExists);
  } catch {
    return null;
  }
}

/** Write a dragged action onto a drag's DataTransfer (the action bar reads it
 *  back on drop): the encoded action plus the id as plain text. Shared by the
 *  bar's own slot drag and the paperdoll's worn-trinket drag. */
export function writeHotbarDragData(
  dt: Pick<DataTransfer, 'setData'> | null,
  action: Exclude<HotbarAction, null>,
): void {
  if (!dt) return;
  dt.setData(HOTBAR_ACTION_MIME, encodeHotbarAction(action));
  dt.setData('text/plain', action.id);
}

/** Read the dragged action back off a drop's DataTransfer, or null when it
 *  carries none (or one that no longer resolves). */
export function readHotbarDragData(
  dt: Pick<DataTransfer, 'getData'> | null,
  abilityExists: (id: string) => boolean,
  itemExists: (id: string) => boolean,
): Exclude<HotbarAction, null> | null {
  return parseStoredHotbarAction(
    dt?.getData(HOTBAR_ACTION_MIME) || null,
    abilityExists,
    itemExists,
  );
}

export function attackSlotStorageKey(formSlotMapKey: string): string {
  return `${formSlotMapKey}:s0`;
}

export function loadAttackSlotAction(
  storage: Pick<HotbarStorage, 'getItem'>,
  key: string,
  abilityExists: (id: string) => boolean,
  itemExists: (id: string) => boolean,
): HotbarAction {
  try {
    return parseStoredHotbarAction(storage.getItem(key), abilityExists, itemExists);
  } catch {
    return null;
  }
}

export function saveAttackSlotAction(
  storage: Pick<HotbarStorage, 'setItem' | 'removeItem'>,
  key: string,
  action: HotbarAction,
): void {
  const encoded = encodeStoredHotbarAction(action);
  if (encoded === null) storage.removeItem(key);
  else storage.setItem(key, encoded);
}

export function actionForAttackSlot(showAttackButton: boolean, action: HotbarAction): HotbarAction {
  return showAttackButton ? null : action;
}

// The freed Attack slot's (barSlot 0, "Show Attack Button" off) DISPLAY fallback
// for an ability the ACTIVE build does not currently grant. The assignment is
// deliberately not scoped to any one talent build (ActionBarController keeps it
// across a reload/build switch instead of treating "not granted right now" as
// garbage, see isAttackSlotStoredAbilityEligible), so the bar must still paint
// SOMETHING for it: resolving only against the live known-ability list painted
// the slot fully empty the moment the granting build went inactive, which looked
// exactly like the assignment being cleared even though it survives in storage.
// Returns a display-only stub (no talent resolution, since the granting build is
// not the active one), typed to satisfy ActionBarAbility with known:false, which
// action_bar_view.ts renders dimmed and unusable without the live cost/cooldown/
// proc math (none of it applies to an ability the player cannot currently cast).
export type FreedAttackSlotAbility = { def: AbilityDef; cost: number; known: false };

export function freedAttackSlotDisplayAbility(
  action: HotbarAction,
  abilityDef: (id: string) => AbilityDef | undefined,
): FreedAttackSlotAbility | null {
  if (action?.type !== 'ability') return null;
  const def = abilityDef(action.id);
  // Defense in depth: the stored action is already filtered to a real,
  // non-passive/non-hidden ability by ActionBarController on every write path
  // (isAttackSlotStoredAbilityEligible / isAbilityPlacementAllowed both apply
  // isAbilityActionBarEligible), but this display path re-derives straight from
  // the static table, so it re-checks the module's own rule rather than trust it.
  return def && isAbilityActionBarEligible(def) ? { def, cost: 0, known: false } : null;
}

export function assignAttackSlotAction(
  action: Exclude<HotbarAction, null>,
  sourceIndex: number | null | undefined,
): { action: Exclude<HotbarAction, null>; clearSourceIndex: number | null } {
  return { action, clearSourceIndex: sourceIndex ?? null };
}

export function handleMobileAttackTap(
  state: { autoAttack: boolean; hasLiveHostileTarget: boolean },
  actions: { activateAttack: () => void; attackNearest: (() => void) | null },
): void {
  if (!state.autoAttack && !state.hasLiveHostileTarget && actions.attackNearest) {
    actions.attackNearest();
    return;
  }
  actions.activateAttack();
}

export function parseHotbarActions(
  value: unknown,
  slots: number,
  abilityExists: (id: string) => boolean,
  itemExists: (id: string) => boolean,
): HotbarAction[] {
  const seenAbilities = new Set<string>();
  return Array.from({ length: slots }, (_, i) => {
    const raw = Array.isArray(value) ? value[i] : null;
    const action =
      typeof raw === 'string'
        ? abilityExists(raw)
          ? { type: 'ability' as const, id: raw }
          : null
        : parseHotbarAction(raw, abilityExists, itemExists);
    if (action?.type === 'ability') {
      if (seenAbilities.has(action.id)) return null;
      seenAbilities.add(action.id);
    }
    return action;
  });
}

export function placeAbilityOnSlot(
  actions: readonly HotbarAction[],
  abilityId: string,
  targetIndex: number,
): HotbarAction[] {
  const next = actions.slice();
  if (targetIndex < 0 || targetIndex >= next.length) return next;
  const sourceIndex = next.findIndex(
    (action) => action?.type === 'ability' && action.id === abilityId,
  );
  if (sourceIndex === targetIndex) return next;
  if (sourceIndex !== -1) {
    [next[sourceIndex], next[targetIndex]] = [next[targetIndex], next[sourceIndex]];
    return next;
  }
  next[targetIndex] = { type: 'ability', id: abilityId };
  return next;
}

export function clearHotbarSlot(
  actions: readonly HotbarAction[],
  targetIndex: number,
): HotbarAction[] {
  if (targetIndex < 0 || targetIndex >= actions.length) return [...actions];
  return actions.map((action, index) => (index === targetIndex ? null : action));
}

export function placeItemOnSlot(
  actions: readonly HotbarAction[],
  itemId: string,
  targetIndex: number,
): HotbarAction[] {
  const next = actions.slice();
  if (targetIndex < 0 || targetIndex >= next.length) return next;
  next[targetIndex] = { type: 'item', id: itemId };
  return next;
}

/** The pet command a slot holds, or null: every action-bar view's petCommand(). */
export function hotbarPetCommand(action: HotbarAction): PetCommand | null {
  return action?.type === 'pet' ? action.id : null;
}

// A pet command copies onto the slot like an item does: the pet bar keeps its own
// button, and the same command may sit on more than one slot.
export function placePetOnSlot(
  actions: readonly HotbarAction[],
  command: PetCommand,
  targetIndex: number,
): HotbarAction[] {
  const next = actions.slice();
  if (targetIndex < 0 || targetIndex >= next.length) return next;
  next[targetIndex] = { type: 'pet', id: command };
  return next;
}

/** The saved-build name a slot holds, or null: every action-bar view's buildName(). */
export function hotbarBuildName(action: HotbarAction): string | null {
  return action?.type === 'build' ? action.id : null;
}

// A build copies onto the slot like a pet command: the loadout menu keeps its row,
// and the same build may sit on more than one slot.
export function placeBuildOnSlot(
  actions: readonly HotbarAction[],
  name: string,
  targetIndex: number,
): HotbarAction[] {
  const next = actions.slice();
  if (targetIndex < 0 || targetIndex >= next.length) return next;
  next[targetIndex] = { type: 'build', id: name };
  return next;
}

export function swapHotbarSlots(
  actions: readonly HotbarAction[],
  sourceIndex: number,
  targetIndex: number,
): HotbarAction[] {
  const next = actions.slice();
  if (
    sourceIndex < 0 ||
    sourceIndex >= next.length ||
    targetIndex < 0 ||
    targetIndex >= next.length ||
    sourceIndex === targetIndex
  )
    return next;
  [next[sourceIndex], next[targetIndex]] = [next[targetIndex], next[sourceIndex]];
  return next;
}

// Build a default bar layout from an ordered list of ability ids: place them
// from the first slot, dropping duplicates and any overflow past `slots`, then
// pad to `slots` with empty slots. Used to seed/reset a form's action bar.
export function buildDefaultFormBar(
  kitAbilityIds: readonly string[],
  slots: number,
): ({ type: 'ability'; id: string } | null)[] {
  const next: ({ type: 'ability'; id: string } | null)[] = Array.from(
    { length: slots },
    () => null,
  );
  const seen = new Set<string>();
  let i = 0;
  for (const id of kitAbilityIds) {
    if (i >= slots) break;
    if (seen.has(id)) continue;
    seen.add(id);
    next[i++] = { type: 'ability', id };
  }
  return next;
}

// Slot-by-slot value equality of two layouts (used to detect a form bar that is
// just an un-customized clone of the caster bar).
export function hotbarActionsEqual(
  a: readonly HotbarAction[],
  b: readonly HotbarAction[],
): boolean {
  if (a.length !== b.length) return false;
  return a.every((action, i) => {
    const other = b[i];
    if (action === null || other === null) return action === other;
    return action.type === other.type && action.id === other.id;
  });
}

// Whether a class has per-form action bars at all (today: druid bear/cat). The
// single source of truth for gating form-bar-only UI (e.g. the spellbook "Reset
// bar" button) so it never leaks onto single-bar classes.
export function classHasFormBars(playerClass: string): boolean {
  return playerClass === 'druid';
}

// Decide whether a druid form bar should be (re)seeded with its form kit. Seeds
// once (when not yet marked) if the bar is empty or a byte-identical clone of the
// caster bar (the legacy auto-clone), but never touches a deliberately
// customized bar or a bar already processed by this migration.
export function shouldSeedFormBar(
  parsedForm: readonly HotbarAction[],
  parsedNormal: readonly HotbarAction[],
  alreadySeeded: boolean,
): boolean {
  if (alreadySeeded) return false;
  if (parsedForm.every((action) => action === null)) return true;
  return hotbarActionsEqual(parsedForm, parsedNormal);
}

// Castable ability ids the loadout's OWN talent allocation actually grants,
// independent of
// whichever build happens to be active client-side right now. `applyLoadoutBar`'s
// `abilityExists` predicate must be built from this, never from "does the id exist
// anywhere in ABILITIES": two builds on the same class can grant disjoint ability
// sets (e.g. a shaman's Enhancement loadout grants stormstrike, Restoration grants
// chain_heal, and both ids exist globally regardless of which spec is active), so
// a global-existence check lets a stale/foreign-spec id survive the switch and land
// on the bar. Computed from the loadout's `alloc` directly rather than the live
// `known` list, since switchTalentLoadout's server round trip has not necessarily
// resolved yet when the client applies the bar.
export function loadoutKnownAbilityIds(
  cls: PlayerClass,
  alloc: TalentAllocation,
  level: number,
): Set<string> {
  const mods = computeTalentModifiers(cls, alloc, level);
  return new Set(
    abilitiesKnownAt(cls, level, mods)
      .filter((known) => isAbilityActionBarEligible(known.def))
      .map((known) => known.def.id),
  );
}

// The ability ids an allocation itself GRANTS (its spec signature and every
// choice-row spell), narrowed to the bar-eligible known set above. These are
// the spells a spec defines, so a bar that lacks one of them (a per-spec bar
// seeded from the pre-spec key, a build saved while that was the live bar) is
// treated as a stale capture and gets them auto-placed: ActionBarController's
// legacy-seed heal and applyLoadout both use exactly this set, nothing wider.
export function loadoutGrantedAbilityIds(
  cls: PlayerClass,
  alloc: TalentAllocation,
  level: number,
): Set<string> {
  const known = loadoutKnownAbilityIds(cls, alloc, level);
  const mods = computeTalentModifiers(cls, alloc, level);
  return new Set(mods.grants.map((grant) => grant.ability).filter((id) => known.has(id)));
}

function normalizeLoadoutBarSlots(
  bar: readonly (string | null)[],
  slots: number,
  abilityExists: (id: string) => boolean,
): readonly (string | null)[] {
  if (slots !== SAVED_LOADOUT_BAR_SLOTS) return bar;
  if (bar.length !== slots) return bar;
  if (bar[0] !== null) return bar;
  if (bar[slots - 1] !== null) return bar;
  // Some release-head loadouts were captured with index 0 reserved for the fixed
  // Attack button. The saved payload is capped at the configurable-slot count,
  // so that shape has a null first entry and no representable final slot.
  const shifted = bar.slice(1);
  if (!shifted.some((id) => typeof id === 'string' && abilityExists(id))) return bar;
  return shifted;
}

// Rebuild the bar for a switched talent loadout. A `SavedLoadout.bar` only ever
// records ability ids (the caller's currentBar mapping strips item shortcuts
// before saving), so replacing the WHOLE bar from it wipes any potion/food/drink
// slot the loadout never captured. A loadout slot with a resolvable ability id
// fully replaces whatever was there; every other slot keeps its existing item
// shortcut (if any) instead of being cleared.
//
// A saved-build slot is the exception to "the loadout's ability wins": build slots
// belong to the bar, not to any one build, so a switch never overwrites one. A build
// saved before its slot existed would otherwise restore its old spell over the very
// button the player switched with, leaving no way back. The displaced spell moves
// to the first slot the switch leaves empty, so it is not lost from the bar.
export function applyLoadoutBar(
  current: readonly HotbarAction[],
  bar: readonly (string | null)[],
  slots: number,
  abilityExists: (id: string) => boolean,
): HotbarAction[] {
  const normalizedBar = normalizeLoadoutBarSlots(bar, slots, abilityExists);
  const displaced: string[] = [];
  const next: HotbarAction[] = Array.from({ length: slots }, (_, i) => {
    // A pre-third-row loadout contains only 22 entries. Missing tail entries
    // mean the row did not exist when it was saved, not that the player chose
    // to clear it, so preserve the current action there. An explicit null
    // inside the saved span still clears an ability while retaining items.
    if (i >= normalizedBar.length) return current[i] ?? null;
    const v = normalizedBar[i];
    const existing = current[i];
    const savedAbility = typeof v === 'string' && abilityExists(v) ? v : null;
    if (existing?.type === 'build') {
      if (savedAbility !== null) displaced.push(savedAbility);
      return existing;
    }
    if (savedAbility !== null) return { type: 'ability' as const, id: savedAbility };
    // Pet commands are not abilities either, so they survive the switch the same way.
    return existing?.type === 'item' || existing?.type === 'pet' ? existing : null;
  });
  for (const id of displaced) {
    if (next.some((action) => action?.type === 'ability' && action.id === id)) continue;
    const empty = next.indexOf(null);
    if (empty >= 0) next[empty] = { type: 'ability', id };
  }
  return next;
}

export function syncHotbarActions(
  actions: readonly HotbarAction[],
  knownAbilityIds: readonly string[],
  autoPlaceAbilityIds: ReadonlySet<string>,
  // A passive ability is never castable, so it must never occupy an action slot:
  // this sweeps a passive left on a bar saved by an older build (and, with the
  // auto-place set already excluding passives, blocks it from ever re-landing).
  isPassive: (id: string) => boolean = () => false,
  choiceGroups?: readonly (readonly string[])[],
): { actions: HotbarAction[]; changed: boolean } {
  const known = new Set(knownAbilityIds);

  // Map each removed ability ID to the slot it occupied
  const removedSlots = new Map<string, number>();
  for (let i = 0; i < actions.length; i++) {
    const action = actions[i];
    if (action?.type === 'ability' && (!known.has(action.id) || isPassive(action.id))) {
      removedSlots.set(action.id, i);
    }
  }

  // Build choice group map: abilityId -> group
  const groupMap = new Map<string, readonly string[]>();
  if (choiceGroups) {
    for (const group of choiceGroups) {
      for (const id of group) {
        groupMap.set(id, group);
      }
    }
  }

  // Check if any ability to be auto-placed can inherit a slot vacated by a sibling choice
  const reservedSlots = new Map<string, number>();
  const usedRemovedSlots = new Set<number>();
  for (const id of knownAbilityIds) {
    if (isPassive(id)) continue;
    if (
      actions.some(
        (action) => action?.type === 'ability' && action.id === id && !removedSlots.has(id),
      )
    ) {
      continue;
    }

    const group = groupMap.get(id);
    if (group) {
      for (const siblingId of group) {
        if (siblingId === id) continue;
        const slot = removedSlots.get(siblingId);
        if (slot !== undefined && !usedRemovedSlots.has(slot)) {
          reservedSlots.set(id, slot);
          usedRemovedSlots.add(slot);
          break;
        }
      }
    }
  }

  const next = actions.map((action) =>
    action?.type === 'ability' && (!known.has(action.id) || isPassive(action.id)) ? null : action,
  );

  // Put reserved choice replacements in their inherited slot
  for (const [id, slot] of reservedSlots) {
    next[slot] = { type: 'ability', id };
  }

  // Put any other newly known abilities in the first available null slot
  for (const id of knownAbilityIds) {
    if (isPassive(id)) continue;
    if (next.some((action) => action?.type === 'ability' && action.id === id)) continue;
    if (!autoPlaceAbilityIds.has(id)) continue;
    const empty = next.indexOf(null);
    if (empty === -1) continue;
    next[empty] = { type: 'ability', id };
  }

  const changed = next.some((action, i) => {
    const orig = actions[i];
    if (action === null || orig === null) return action !== orig;
    return action.type !== orig.type || action.id !== orig.id;
  });
  return { actions: next, changed };
}
