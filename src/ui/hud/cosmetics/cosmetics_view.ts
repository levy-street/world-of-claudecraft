// Pure, DOM-free view core for the Cosmetics window: which cards each tab
// shows and in what state, from one plain snapshot of the account cosmetics
// and the acting character. i18n-free like every UI_PURE_CORES entry (labels
// are resolved by cosmetics_cards_view.ts); the painter
// (cosmetics_window.ts) only paints what this returns and forwards clicks to
// IWorld.
//
// Scope is the whole point of the window: ownership is ACCOUNT state (every
// character shares the mount skins, weapon skins and mech chromas the account
// owns) while what is worn is CHARACTER state for mount skins and the mech
// body, and account state for the weapon-skin loadout. Each card model says
// which, so the badge is never inferred in markup.

import { ROD_SKIN_IDS, type RodSkinId } from '../../../sim/content/fishing_tournament';
import {
  ALL_MOUNT_SKIN_IDS,
  type MountSkinId,
  mountSkinDef,
} from '../../../sim/content/mount_skins';
import type { MountRarity } from '../../../sim/content/mounts';
import { MECH_CHROMAS } from '../../../sim/content/skins';
import {
  WEAPON_SKIN_RARITY_ORDER,
  WEAPON_SKIN_TYPES,
  WEAPON_SKINS,
  type WeaponSkinRarity,
} from '../../../sim/content/weapon_skins';
import type { SkinCatalog, SkinRank, WeaponSkinType } from '../../../sim/types';
import { type TabStripModel, tabStripModel } from '../../tab_strip_view';
import type { BuddyCosmeticsSnapshot } from './buddy_cosmetics_view';

/** Closed set shared by the tab strip and panel painter. */
export type CosmeticsTab = 'mounts' | 'skins' | 'rods' | 'mech' | 'buddies';

export const COSMETICS_TABS: readonly CosmeticsTab[] = [
  'mounts',
  'skins',
  'rods',
  'mech',
  'buddies',
];

export function isCosmeticsTab(value: string): value is CosmeticsTab {
  return (COSMETICS_TABS as readonly string[]).includes(value);
}

/** Whether an owned Combat Mech chroma can be put on from the interface.
 *
 *  Switched off while the mech is reworked for the new character bodies. An
 *  owned chroma still lists, but the two controls that put the suit on render
 *  disabled: the swatch under the model on the character sheet
 *  (`char_skin_window.ts`) and Wear on this window's mech card. Taking the suit
 *  off stays available in both places, so a player already wearing it is never
 *  stranded in it.
 *
 *  Interface only: the sim still accepts the mech catalog, so ownership, saved
 *  characters and the wire are untouched. Set this to true to bring both
 *  controls back; nothing else needs to change. */
export const COMBAT_MECH_WEARABLE = false;

export type CosmeticsScope = 'account' | 'character';

/** One plain read of everything the window paints from. */
export interface CosmeticsSnapshot {
  tab: CosmeticsTab;
  buddies: BuddyCosmeticsSnapshot;
  ownedMountSkins: readonly string[];
  wornMountSkin: string | null;
  /** The character owns at least one rideable mount (a skin needs a ride). */
  ownsAnyMount: boolean;
  weaponSkinIds: readonly string[];
  weaponSkinLoadout: Readonly<Record<string, string>>;
  /** Weapon types a skin can be applied onto RIGHT NOW (the equipped weapon). */
  applicableWeaponTypes: readonly string[];
  mechChromaIds: readonly string[];
  wornMech: { catalog: SkinCatalog; skin: number };
  /** Master Baiter Invitational rod skins the account bought (account state). */
  ownedRodSkins: readonly string[];
  /** The rod skin the account wears (the player entity's rodSkinId), or null. */
  wornRodSkin: string | null;
}

export interface RodSkinCard {
  id: RodSkinId;
  owned: boolean;
  worn: boolean;
  /** null: not bought (Hollis Reedwater sells it for tournament tokens). */
  action: 'wear' | 'takeOff' | null;
  /** Rod skins are bought, owned AND worn per account. */
  ownershipScope: CosmeticsScope;
  wornScope: CosmeticsScope;
}

/** Every rod skin in shop order, bought or not, so the tab also shows what the
 *  tournament can still earn. */
export function rodSkinCards(s: CosmeticsSnapshot): RodSkinCard[] {
  return ROD_SKIN_IDS.map((id) => {
    const owned = s.ownedRodSkins.includes(id);
    const worn = owned && s.wornRodSkin === id;
    return {
      id,
      owned,
      worn,
      action: !owned ? null : worn ? 'takeOff' : 'wear',
      ownershipScope: 'account',
      wornScope: 'account',
    };
  });
}

export interface MountSkinCard {
  id: MountSkinId;
  rarity: MountRarity;
  owned: boolean;
  worn: boolean;
  /** null: not owned (the store sells it). */
  action: 'wear' | 'takeOff' | null;
  ownershipScope: CosmeticsScope;
  wornScope: CosmeticsScope;
}

export interface WeaponSkinRow {
  id: string;
  weaponType: WeaponSkinType;
  rarity: WeaponSkinRarity;
  applied: boolean;
  /** Apply is enabled only while a weapon of this type is equipped. */
  canApply: boolean;
  action: 'apply' | 'detach';
  ownershipScope: CosmeticsScope;
  appliedScope: CosmeticsScope;
}

export interface WeaponSkinGroup {
  weaponType: WeaponSkinType;
  rows: WeaponSkinRow[];
}

export interface MechChromaCard {
  id: string;
  /** Index into MECH_CHROMAS, the skin index changeSkin(index, 'mech') takes. */
  index: number;
  rank: SkinRank;
  worn: boolean;
  /** `unavailable` is an owned chroma that cannot be put on right now
   *  (COMBAT_MECH_WEARABLE); the worn one always keeps `takeOff`. */
  action: 'wear' | 'takeOff' | 'unavailable';
  ownershipScope: CosmeticsScope;
  wornScope: CosmeticsScope;
}

/** Every catalog mount skin in store order, owned or not, so the tab doubles
 *  as the catalog a player has not bought into yet. */
export function mountSkinCards(s: CosmeticsSnapshot): MountSkinCard[] {
  return ALL_MOUNT_SKIN_IDS.filter(
    (id) =>
      s.ownedMountSkins.includes(id) ||
      !['terrorspark_groundshaker', 'drakemaw_raptor'].includes(id),
  ).map((id) => {
    const owned = s.ownedMountSkins.includes(id);
    const worn = owned && s.wornMountSkin === id;
    return {
      id,
      rarity: mountSkinDef(id)!.rarity,
      owned,
      worn,
      action: !owned ? null : worn ? 'takeOff' : 'wear',
      ownershipScope: 'account',
      wornScope: 'character',
    };
  });
}

/** The OWNED weapon skins grouped by weapon type (catalog type order), each
 *  group in rarity order. Unowned skins stay in the store, not here. */
export function weaponSkinGroups(s: CosmeticsSnapshot): WeaponSkinGroup[] {
  const groups: WeaponSkinGroup[] = [];
  for (const weaponType of WEAPON_SKIN_TYPES) {
    const rows = s.weaponSkinIds
      .map((id) => WEAPON_SKINS[id])
      .filter((def) => def !== undefined && def.weaponType === weaponType)
      .sort(
        (a, b) =>
          WEAPON_SKIN_RARITY_ORDER.indexOf(a.rarity) - WEAPON_SKIN_RARITY_ORDER.indexOf(b.rarity),
      )
      .map((def): WeaponSkinRow => {
        const applied = s.weaponSkinLoadout[def.weaponType] === def.id;
        return {
          id: def.id,
          weaponType: def.weaponType,
          rarity: def.rarity,
          applied,
          canApply: s.applicableWeaponTypes.includes(def.weaponType),
          action: applied ? 'detach' : 'apply',
          ownershipScope: 'account',
          appliedScope: 'account',
        };
      });
    if (rows.length > 0) groups.push({ weaponType, rows });
  }
  return groups;
}

/** The OWNED Combat Mech chromas in catalog order. `wearable` is a parameter
 *  only so both states stay tested; callers leave it at the switch. */
export function mechChromaCards(
  s: CosmeticsSnapshot,
  wearable: boolean = COMBAT_MECH_WEARABLE,
): MechChromaCard[] {
  const cards: MechChromaCard[] = [];
  MECH_CHROMAS.forEach((chroma, index) => {
    if (!s.mechChromaIds.includes(chroma.id)) return;
    const worn = s.wornMech.catalog === 'mech' && s.wornMech.skin === index;
    cards.push({
      id: chroma.id,
      index,
      rank: chroma.rank,
      worn,
      action: worn ? 'takeOff' : wearable ? 'wear' : 'unavailable',
      ownershipScope: 'account',
      wornScope: 'character',
    });
  });
  return cards;
}

/** The WAI-ARIA tab strip for the window (labels already localized by the caller). */
export function cosmeticsTabStrip(
  tab: CosmeticsTab,
  labels: Readonly<Record<CosmeticsTab, string>>,
  ariaLabel: string,
): TabStripModel<CosmeticsTab> {
  return tabStripModel<CosmeticsTab>({
    ariaLabel,
    panelId: 'cosmetics-panel',
    stripClass: 'cos-tabs',
    tabClass: 'cos-tab',
    selectedClass: 'on',
    tabs: COSMETICS_TABS.map((id) => ({ id, label: labels[id] })),
    selected: tab,
  });
}

/** Change signature for the open window's refresh-if-changed path: every
 *  input the cards read, so an unchanged snapshot is a free skip. */
export function cosmeticsSig(s: CosmeticsSnapshot): string {
  return JSON.stringify([
    s.tab,
    s.buddies,
    s.ownedMountSkins,
    s.wornMountSkin,
    s.ownsAnyMount,
    s.weaponSkinIds,
    s.weaponSkinLoadout,
    s.applicableWeaponTypes,
    s.mechChromaIds,
    s.wornMech.catalog,
    s.wornMech.skin,
    s.ownedRodSkins,
    s.wornRodSkin,
  ]);
}
