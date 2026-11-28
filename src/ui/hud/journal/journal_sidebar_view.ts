// Pure view model of the Adventure Journal's list as instance cards (the
// owner's chosen "Option 1: Instance cards"): the Dungeons folded into one bar
// with round art thumbnails and how many of them the character has cleared,
// then the Raids, each a small banner card on its scene art with its group
// size, level, a progress pill and a segmented progress bar; the open card
// lists its bosses (journal_nav_view.ts builds those rows). DOM-free and
// world-free: the window hands in the navigation groups and the lifetime kill
// tally (IWorld.bossKills), and journal_sidebar_html.ts paints the result.
//
// WHAT THE NUMBERS MEAN (never invented here):
// - A card's progress is the bosses defeated in the CURRENT period on the
//   difficulty being read, which is exactly each boss row's Defeated: the run
//   the player stands in, plus the lockouts the sim stamped
//   (journal_progress_view.ts journalSavedPages). The Smith's Heart locks per
//   boss to the weekly reset, the Crucible per room to the weekly reset,
//   Nythraxis per room to the realm day, a five-player dungeon only on Heroic.
//   One lock that covers the whole instance (a Heroic dungeon, Nythraxis)
//   reads Cleared once it holds: the sim stamps it on the final boss.
//   Nothing defeated reads as the plain boss count.
// - The Dungeons bar's "cleared": a dungeon counts once this character has
//   ever felled its final boss on any difficulty (the lifetime kill tally, so
//   it never resets), a council read through the member the tally keys it under.

import { FINDER_ACTIVITIES } from '../../../sim/content/dungeon_finder';
import { SMITH_HEART_DUNGEON } from '../../../sim/content/smith_heart';
import { MOBS } from '../../../sim/data';
import { PER_BOSS_LOCKOUT_RAIDS } from '../../../sim/raid_boss_lockout_id';
import { PARTY_MAX, RAID_MAX } from '../../../sim/social/party';
import type { RaidLockout } from '../../../world_api/dungeons';
import { activitySceneUrl } from '../../dungeon_activity_art';
import { JOURNAL_BACKDROP_DIR } from './journal_backdrop_view';
import type { JournalInstance, JournalTier } from './journal_catalog';
import { journalInstance, journalPageBodies } from './journal_catalog';
import {
  type JournalNavBoss,
  type JournalNavGroup,
  type JournalNavInstance,
  journalClampTier,
} from './journal_nav_view';
import { journalLockRooms, journalPageKills, journalSavedPages } from './journal_progress_view';

/** The key the folded Dungeons group keeps in the window's expanded set. */
export const JOURNAL_DUNGEON_GROUP = 'group:dungeon';

/** What a card shows beside its name: the group size, the level band, and
 *  its scene art (a URL and the art's focal point inside the card). */
export interface JournalCardMeta {
  size: number;
  minLevel: number;
  maxLevel: number;
  artUrl: string;
  artFocus: string;
}

/** A card's progress pill: every boss down, some, or none (the boss count). */
export type JournalCardStatus = 'cleared' | 'partial' | 'fresh';

export interface JournalCardProgress {
  status: JournalCardStatus;
  defeated: number;
  total: number;
  /** One segment per boss in route order, lit where that boss is down. */
  segments: readonly boolean[];
}

/** The mark on a boss portrait in the list: the green check of a defeated
 *  boss, else the crown of the final boss, else none. */
export type JournalBossBadge = 'defeated' | 'final' | null;

export interface JournalSidebarCard {
  nav: JournalNavInstance;
  meta: JournalCardMeta;
  progress: JournalCardProgress;
}

export interface JournalDungeonThumb {
  id: string;
  artUrl: string;
  artFocus: string;
}

export interface JournalDungeonsBar {
  expanded: boolean;
  cleared: number;
  total: number;
  thumbs: readonly JournalDungeonThumb[];
  /** The player stands inside one of the dungeons. */
  current: boolean;
}

export interface JournalSidebar {
  dungeons: { bar: JournalDungeonsBar; cards: readonly JournalSidebarCard[] } | null;
  raids: { cards: readonly JournalSidebarCard[] } | null;
}

// The Smith's Heart has no Dungeon Finder scene yet: its card wears its own
// room picture (the Hearth, Ignazhar's wellspring), one of the journal's
// committed banner backdrops.
const CARD_ART: Readonly<Record<string, string>> = {
  [SMITH_HEART_DUNGEON]: `${JOURNAL_BACKDROP_DIR}smith_heart_heat.webp`,
};

// Where each scene's subject sits, so the wide picture's interesting part
// shows in the card's short strip (CSS object-position). Cosmetic only.
const CARD_ART_FOCUS: Readonly<Record<string, string>> = {
  hollow_crypt: '50% 55%',
  sunken_bastion: '60% 50%',
  drowned_temple: '70% 40%',
  gravewyrm_sanctum: '55% 45%',
  wildheart_basin: '60% 40%',
  nythraxis_boss_arena: '70% 35%',
  ignivar_raid_arena: '50% 45%',
  [SMITH_HEART_DUNGEON]: '78% 45%',
};
const DEFAULT_FOCUS = '50% 50%';

const metaCache = new Map<string, JournalCardMeta>();

/** A card's size, level band and art. The size and levels are the Dungeon
 *  Finder's own (the instance's Normal activity); an instance the finder does
 *  not list yet (the Smith's Heart) takes the party or raid cap and its boss
 *  bodies' level band. Built once per instance from immutable content. */
export function journalCardMeta(instance: JournalInstance): JournalCardMeta {
  const cached = metaCache.get(instance.id);
  if (cached) return cached;
  const activity =
    FINDER_ACTIVITIES.find((a) => a.dungeonId === instance.id && a.difficulty === 'normal') ??
    FINDER_ACTIVITIES.find((a) => a.dungeonId === instance.id);
  let size: number;
  let minLevel: number;
  let maxLevel: number;
  if (activity) {
    size = activity.size;
    minLevel = activity.minLevel;
    maxLevel = activity.maxLevel;
  } else {
    size = instance.kind === 'raid' ? RAID_MAX : PARTY_MAX;
    minLevel = Number.POSITIVE_INFINITY;
    maxLevel = 0;
    for (const key of instance.source.bossKeys) {
      for (const body of journalPageBodies(instance.source, key)) {
        const template = MOBS[body];
        if (!template) continue;
        minLevel = Math.min(minLevel, template.minLevel);
        maxLevel = Math.max(maxLevel, template.maxLevel);
      }
    }
    if (!Number.isFinite(minLevel)) minLevel = maxLevel;
  }
  const meta: JournalCardMeta = {
    size,
    minLevel,
    maxLevel,
    artUrl: Object.hasOwn(CARD_ART, instance.id)
      ? CARD_ART[instance.id]
      : activitySceneUrl(instance.id),
    artFocus: Object.hasOwn(CARD_ART_FOCUS, instance.id)
      ? CARD_ART_FOCUS[instance.id]
      : DEFAULT_FOCUS,
  };
  metaCache.set(instance.id, meta);
  return meta;
}

/** Each instance's saved pages (the list's Defeated) on the difficulty being
 *  read. An instance without that tier reads the one its own page would open
 *  on (journalClampTier: Mythic falls back to Heroic), so reading the Smith's
 *  Heart on Mythic never blanks the Crucible's real Heroic lockout. */
export function journalSavedPagesFor(
  instances: readonly JournalInstance[],
  tier: JournalTier,
  lockouts: readonly RaidLockout[],
): Map<string, ReadonlySet<string>> {
  return new Map(
    instances.map((instance) => [
      instance.id,
      journalSavedPages(instance, journalClampTier(instance, tier), lockouts),
    ]),
  );
}

/** Whether one lock covers the whole instance (a five-player dungeon, the
 *  Nythraxis arena): the sim stamps it on the room's final boss, so with that
 *  page down the whole room is done for the lockout, while the list's rows
 *  keep marking only the page the sim locked. False for a per-boss raid and
 *  for an instance of several rooms (the Crucible: a room per page). */
function singleRoomLock(instance: JournalInstance): string | null {
  if (PER_BOSS_LOCKOUT_RAIDS.has(instance.id)) return null;
  const rooms = journalLockRooms(instance);
  return rooms.length === 1 ? rooms[0].bossKey : null;
}

/** A card's progress from its boss rows (each row's Defeated is the run plus
 *  the lockouts on the difficulty being read). `wholeRoomKey` is the page
 *  whose fall saves the instance's one room: down, the card reads Cleared
 *  with every segment lit (a Heroic dungeon saved is done, never "1/6"). */
export function journalCardProgress(
  nav: JournalNavInstance,
  wholeRoomKey: string | null = null,
): JournalCardProgress {
  const roomDone =
    wholeRoomKey !== null && nav.bosses.some((boss) => boss.key === wholeRoomKey && boss.defeated);
  const segments = nav.bosses.map((boss) => roomDone || boss.defeated);
  const defeated = segments.filter(Boolean).length;
  const total = segments.length;
  const status: JournalCardStatus =
    total > 0 && defeated >= total ? 'cleared' : defeated > 0 ? 'partial' : 'fresh';
  return { status, defeated, total, segments };
}

/** The page an instance ends on: the one ranked final, else the last. */
export function journalFinalPage(instance: JournalInstance): string | null {
  const keys = instance.source.bossKeys;
  return (
    keys.find((key) => (instance.source.view(key, 'normal').rank ?? 'boss') === 'final') ??
    keys.at(-1) ??
    null
  );
}

/** Whether the character has ever felled this instance's final boss, on any
 *  difficulty (the lifetime kill tally). */
export function journalInstanceCleared(
  instance: JournalInstance,
  tally: Readonly<Record<string, number>>,
): boolean {
  const final = journalFinalPage(instance);
  if (!final) return false;
  return (
    journalPageKills(instance, final, 'normal', tally) > 0 ||
    journalPageKills(instance, final, 'heroic', tally) > 0
  );
}

/** The mark a boss row's portrait wears. */
export function journalBossBadge(
  boss: Pick<JournalNavBoss, 'defeated' | 'rank'>,
): JournalBossBadge {
  if (boss.defeated) return 'defeated';
  return boss.rank === 'final' ? 'final' : null;
}

function card(nav: JournalNavInstance): JournalSidebarCard | null {
  const instance = journalInstance(nav.id);
  if (!instance) return null;
  return {
    nav,
    meta: journalCardMeta(instance),
    progress: journalCardProgress(nav, singleRoomLock(instance)),
  };
}

/** The whole list: the folded Dungeons bar (its cards only while it is
 *  open) and the Raids. A group with nothing visible is left out, exactly
 *  as the navigation core leaves it out (hidden content stays hidden). */
export function buildJournalSidebar(
  groups: readonly JournalNavGroup[],
  tally: Readonly<Record<string, number>>,
  dungeonsExpanded: boolean,
): JournalSidebar {
  const cardsOf = (navs: readonly JournalNavInstance[]) =>
    navs.map(card).filter((entry): entry is JournalSidebarCard => entry !== null);
  const dungeonGroup = groups.find((group) => group.kind === 'dungeon');
  const raidGroup = groups.find((group) => group.kind === 'raid');
  let dungeons: JournalSidebar['dungeons'] = null;
  if (dungeonGroup) {
    const cards = cardsOf(dungeonGroup.instances);
    let cleared = 0;
    for (const entry of dungeonGroup.instances) {
      const instance = journalInstance(entry.id);
      if (instance && journalInstanceCleared(instance, tally)) cleared++;
    }
    dungeons = {
      bar: {
        expanded: dungeonsExpanded,
        cleared,
        total: cards.length,
        thumbs: cards.map((entry) => ({
          id: entry.nav.id,
          artUrl: entry.meta.artUrl,
          artFocus: entry.meta.artFocus,
        })),
        current: dungeonGroup.instances.some((entry) => entry.current),
      },
      cards: dungeonsExpanded ? cards : [],
    };
  }
  const raids = raidGroup ? { cards: cardsOf(raidGroup.instances) } : null;
  return { dungeons, raids };
}
