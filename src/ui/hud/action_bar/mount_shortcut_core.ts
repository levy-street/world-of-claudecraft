// One-time move from reins on the action bar to the Summon Mount spell. Before the
// spell existed, dragging reins onto a slot was how a player kept a mount button, so
// that slot becomes the spell and the reins' mount becomes the worn look: the button
// keeps summoning the mount it always did.
//
// The worn look belongs to the character, so the decision spans every arrangement the
// character has (desktop, touch, every form and spec). Only ONE mount across all of
// them converts: reins for several mounts are several choices, which one worn look
// cannot hold, so those bars stay as they are.
//
// Pure (no DOM, no storage); ActionBarController owns the marker, keys and uploads.

import { MOUNT_SPELL_ID } from '../../../sim/content/mount_spell';
import { ITEMS } from '../../../sim/data';
import {
  ACTION_BAR_LAYOUT_PROFILES,
  type ActionBarFormLayout,
  type ActionBarLayout,
  type ActionBarLayoutProfile,
  type ActionBarSlotAction,
} from '../../../world_api/action_bar';

export type LayoutsByProfile = Partial<Record<ActionBarLayoutProfile, ActionBarLayout>>;

export type MountShortcutPlan =
  | { kind: 'none' }
  | { kind: 'several' }
  /** `layouts` holds only the profiles that change. */
  | { kind: 'replace'; look: string; layouts: LayoutsByProfile };

function reinsMount(action: ActionBarSlotAction | null | undefined): string | null {
  if (action?.type !== 'item' || !Object.hasOwn(ITEMS, action.id)) return null;
  const def = ITEMS[action.id];
  return def.kind === 'mount' ? def.mount : null;
}

function pageLooks(page: ActionBarFormLayout | undefined): string[] {
  return (page ? [page.attack, ...page.bar] : [])
    .map(reinsMount)
    .filter((mount): mount is string => mount !== null);
}

export function pageHasReins(page: ActionBarFormLayout): boolean {
  return pageLooks(page).length > 0;
}

/** The mounts a player can still reach. The shared pre-spec page stays stored after a
 *  spec page is seeded from it, where nobody can see or clear it, so once the active
 *  spec has its own page the shared one has no say. */
function reachableLooks(layout: ActionBarLayout, activeSpec: string | null): string[] {
  const { normal, ...forms } = layout.forms;
  const specPage = activeSpec === null ? undefined : layout.specs?.[activeSpec];
  return [
    ...(specPage ? [] : pageLooks(normal)),
    ...Object.values(forms).flatMap(pageLooks),
    ...Object.values(layout.specs ?? {}).flatMap(pageLooks),
  ];
}

/** The page with its reins turned into the spell. The first reins slot on the bar
 *  wins over another copy there (an auto-placed spell, repeated reins). The attack
 *  slot converts on its own: it can be hidden behind the Attack button, so it must
 *  never cost the player the button they can see. */
export function convertMountPage(page: ActionBarFormLayout): ActionBarFormLayout {
  const spell = (): ActionBarSlotAction => ({ type: 'ability', id: MOUNT_SPELL_ID });
  const out: ActionBarFormLayout = { ...page };
  if (reinsMount(page.attack) !== null) out.attack = spell();
  const first = page.bar.findIndex((action) => reinsMount(action) !== null);
  if (first === -1) return out;
  out.bar = page.bar.map((action, index) => {
    if (index === first) return spell();
    const isSpell = action?.type === 'ability' && action.id === MOUNT_SPELL_ID;
    return isSpell || reinsMount(action) !== null ? null : action;
  });
  return out;
}

function convertPages<K extends string>(
  pages: Partial<Record<K, ActionBarFormLayout>>,
): Partial<Record<K, ActionBarFormLayout>> {
  const out: Partial<Record<K, ActionBarFormLayout>> = {};
  for (const key of Object.keys(pages) as K[]) {
    const page = pages[key];
    if (page) out[key] = convertMountPage(page);
  }
  return out;
}

/** Decide the conversion over every arrangement the character has. */
export function planMountShortcuts(
  layouts: LayoutsByProfile,
  activeSpec: string | null,
): MountShortcutPlan {
  const looks = new Set<string>();
  const converted: LayoutsByProfile = {};
  for (const profile of ACTION_BAR_LAYOUT_PROFILES) {
    const layout = layouts[profile];
    if (!layout) continue;
    const found = reachableLooks(layout, activeSpec);
    if (found.length === 0) continue;
    for (const look of found) looks.add(look);
    converted[profile] = {
      ...layout,
      forms: convertPages(layout.forms),
      ...(layout.specs ? { specs: convertPages(layout.specs) } : {}),
      mountSpell: true,
    };
  }
  if (looks.size === 0) return { kind: 'none' };
  if (looks.size > 1) return { kind: 'several' };
  const [look] = looks;
  return { kind: 'replace', look, layouts: converted };
}

/** Wear this mount's look, reporting whether the world took it. Online a look the
 *  account's list does not hold yet is refused locally (that list arrives after world
 *  entry), so the bar waits for true rather than pointing the spell at another mount.
 *  The server still has the last word on what is worn. Reins that are not on the bar
 *  in view never replace a look the player already wears: nothing on screen would
 *  explain the change. */
export function wearMountLook(
  world: { changeMountSkin(look: string): void; player: { mountSkinId?: string | null } },
  look: string,
  inView: boolean,
): boolean {
  if (!inView && world.player.mountSkinId) return true;
  if (world.player.mountSkinId !== look) world.changeMountSkin(look);
  return world.player.mountSkinId === look;
}
