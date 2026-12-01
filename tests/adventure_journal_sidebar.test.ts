// The Adventure Journal's list as instance cards (src/ui/hud/journal/
// journal_sidebar_view.ts, painted by journal_sidebar_html.ts): each card's
// progress is the bosses down in the CURRENT period on the difficulty being
// read (the Smith's Heart's per-boss weekly locks, the Crucible's weekly room
// locks, Nythraxis's daily room lock), the folded Dungeons bar counts the
// dungeons whose final boss the character has ever felled (the lifetime kill
// tally), Next up marks the next boss standing, the final boss wears a crown,
// and dev-gated content stays out of every count.
import { beforeEach, describe, expect, it } from 'vitest';
import { HEROIC_DUNGEON_TUNING } from '../src/sim/content/dungeon_difficulty';
import { SMITH_HEART_DUNGEON, SMITH_HEART_PLAYABLE } from '../src/sim/content/smith_heart';
import { COUNCIL_GUARDIAN } from '../src/sim/encounters/smith_heart/council_ids';
import { HEAT_GUARDIAN } from '../src/sim/encounters/smith_heart/heat_ids';
import { IGNIVAR_RAID_ARENA_ID } from '../src/sim/ignivar_raid_ids';
import { activitySceneUrl } from '../src/ui/dungeon_activity_art';
import {
  type JournalTier,
  journalInstance,
  journalPageBodies,
  visibleJournalInstances,
} from '../src/ui/hud/journal/journal_catalog';
import { buildJournalNav, type JournalSelection } from '../src/ui/hud/journal/journal_nav_view';
import { journalSidebarHtml } from '../src/ui/hud/journal/journal_sidebar_html';
import {
  buildJournalSidebar,
  JOURNAL_DUNGEON_GROUP,
  type JournalSidebar,
  journalBossBadge,
  journalCardMeta,
  journalFinalPage,
  journalInstanceCleared,
  journalSavedPagesFor,
} from '../src/ui/hud/journal/journal_sidebar_view';
import { setLanguage } from '../src/ui/i18n';
import { NYTHRAXIS_BOSS_ARENA_ID } from '../src/ui/raid_boss_guide_view';
import type { RaidLockout } from '../src/world_api/dungeons';

const WEEK = 7 * 86_400_000;
const lock = (id: string): RaidLockout => ({ id, msRemaining: WEEK });

interface Input {
  lockouts?: RaidLockout[];
  tally?: Readonly<Record<string, number>>;
  tier?: JournalTier;
  selection?: JournalSelection | null;
  expanded?: string[];
  showUnreleased?: boolean;
}

/** The sidebar exactly as the window builds it (no run: the player is outside). */
function sidebarOf(input: Input = {}): JournalSidebar {
  const visible = visibleJournalInstances(input.showUnreleased ?? true, null);
  const expanded = new Set(input.expanded ?? [SMITH_HEART_DUNGEON]);
  const groups = buildJournalNav(
    visible,
    input.selection ?? null,
    expanded,
    null,
    null,
    journalSavedPagesFor(visible, input.tier ?? 'normal', input.lockouts ?? []),
  );
  return buildJournalSidebar(groups, input.tally ?? {}, expanded.has(JOURNAL_DUNGEON_GROUP));
}

function raidCard(sidebar: JournalSidebar, id: string) {
  const found = sidebar.raids?.cards.find((entry) => entry.nav.id === id);
  if (!found) throw new Error(`no card ${id}`);
  return found;
}

// The Smith's Heart's per-boss locks (src/sim/raid_boss_lockout_id.ts), the
// first three guardians down on Normal.
const HEART_THREE_DOWN = [
  `smith_heart:${COUNCIL_GUARDIAN}`,
  'smith_heart:heart_breath_guardian',
  'smith_heart:heart_quench_guardian',
].map(lock);

beforeEach(() => setLanguage('en'));

describe('journal sidebar: raid progress is the current lockout on the tier read', () => {
  it("reads the Smith's Heart off its per-boss weekly locks", () => {
    const normal = raidCard(sidebarOf({ lockouts: HEART_THREE_DOWN }), SMITH_HEART_DUNGEON);
    expect(normal.progress).toEqual({
      status: 'partial',
      defeated: 3,
      total: 5,
      segments: [true, true, true, false, false],
    });
    // The same locks say nothing about Heroic: its own ids carry `:heroic`.
    const heroic = raidCard(
      sidebarOf({ lockouts: HEART_THREE_DOWN, tier: 'heroic' }),
      SMITH_HEART_DUNGEON,
    );
    expect(heroic.progress).toMatchObject({ status: 'fresh', defeated: 0, total: 5 });
    const heroicLocks = HEART_THREE_DOWN.map((row) => lock(`${row.id}:heroic`));
    expect(
      raidCard(sidebarOf({ lockouts: heroicLocks, tier: 'heroic' }), SMITH_HEART_DUNGEON).progress
        .defeated,
    ).toBe(3);
    // Mythic has no lockouts yet: nothing reads as down there.
    expect(
      raidCard(sidebarOf({ lockouts: HEART_THREE_DOWN, tier: 'mythic' }), SMITH_HEART_DUNGEON)
        .progress.defeated,
    ).toBe(0);
    // An expired lock (no time left) is not progress.
    expect(
      raidCard(
        sidebarOf({ lockouts: HEART_THREE_DOWN.map((row) => ({ ...row, msRemaining: 0 })) }),
        SMITH_HEART_DUNGEON,
      ).progress.status,
    ).toBe('fresh');
  });

  it('reads the Crucible off its weekly room locks and Nythraxis off its daily one', () => {
    // The arena's room lock belongs to Ignivar's page, the Inner Crucible's to Varkhul's.
    const arena = raidCard(
      sidebarOf({ lockouts: [lock(IGNIVAR_RAID_ARENA_ID)] }),
      IGNIVAR_RAID_ARENA_ID,
    );
    expect(arena.progress).toMatchObject({ status: 'partial', defeated: 1, total: 2 });
    expect(arena.progress.segments).toEqual([true, false]);
    const both = raidCard(
      sidebarOf({
        lockouts: [lock('ignivar_raid_arena:heroic'), lock('ignivar_inner_crucible:heroic')],
        tier: 'heroic',
      }),
      IGNIVAR_RAID_ARENA_ID,
    );
    expect(both.progress.status).toBe('cleared');
    const nyx = raidCard(
      sidebarOf({ lockouts: [lock('nythraxis_boss_arena')] }),
      NYTHRAXIS_BOSS_ARENA_ID,
    );
    expect(nyx.progress).toEqual({ status: 'cleared', defeated: 1, total: 1, segments: [true] });
    // While the Smith's Heart is read on Mythic, a raid without Mythic reads
    // its Heroic (the tier its own page would open on).
    expect(
      raidCard(
        sidebarOf({ lockouts: [lock('nythraxis_boss_arena:heroic')], tier: 'mythic' }),
        NYTHRAXIS_BOSS_ARENA_ID,
      ).progress.status,
    ).toBe('cleared');
  });

  it('reads a Heroic dungeon saved as Cleared, its rows keeping the one locked page', () => {
    const input: Input = {
      lockouts: [lock('hollow_crypt:heroic')],
      tier: 'heroic',
      expanded: [JOURNAL_DUNGEON_GROUP, 'hollow_crypt'],
    };
    const crypt = sidebarOf(input).dungeons?.cards.find((entry) => entry.nav.id === 'hollow_crypt');
    if (!crypt) throw new Error('crypt card');
    const total = crypt.nav.bosses.length;
    expect(crypt.progress).toEqual({
      status: 'cleared',
      defeated: total,
      total,
      segments: Array.from({ length: total }, () => true),
    });
    // The rows mark only the page the sim locked (the final boss's), and
    // nothing is Next up on a finished lockout.
    const finalBody = HEROIC_DUNGEON_TUNING.hollow_crypt.finalBossId;
    expect(crypt.nav.bosses.filter((boss) => boss.defeated).map((boss) => boss.members)).toEqual([
      expect.arrayContaining([finalBody]),
    ]);
    expect(crypt.nav.bosses.some((boss) => boss.next)).toBe(false);
    // Normal never locks a dungeon: the same character reads fresh there.
    const normal = sidebarOf({ ...input, tier: 'normal' }).dungeons?.cards.find(
      (entry) => entry.nav.id === 'hollow_crypt',
    );
    expect(normal?.progress.status).toBe('fresh');
  });

  it('shows the plain boss count, never invented progress, on a fresh character', () => {
    const fresh = sidebarOf();
    for (const entry of fresh.raids?.cards ?? []) {
      expect(entry.progress.status, entry.nav.id).toBe('fresh');
      expect(entry.progress.segments.every((lit) => !lit)).toBe(true);
      expect(entry.nav.bosses.some((boss) => boss.next || boss.defeated)).toBe(false);
    }
    expect(fresh.dungeons?.bar).toMatchObject({ cleared: 0, total: 5 });
    const html = journalSidebarHtml(fresh);
    expect(html).toContain('0 of 5 cleared');
    expect(html).toContain('5 bosses');
    expect(html).toContain('2 bosses');
    expect(html).toContain('1 boss<');
    expect(html).not.toContain('Cleared');
    expect(html).not.toContain('class="on"');
  });
});

describe('journal sidebar: the boss rows', () => {
  it('marks Next up on the next boss standing and crowns the final boss', () => {
    const heart = raidCard(
      sidebarOf({
        lockouts: HEART_THREE_DOWN,
        selection: { instanceId: SMITH_HEART_DUNGEON, bossKey: HEAT_GUARDIAN },
      }),
      SMITH_HEART_DUNGEON,
    );
    const rows = heart.nav.bosses;
    expect(rows.map((boss) => boss.defeated)).toEqual([true, true, true, false, false]);
    expect(rows.filter((boss) => boss.next).map((boss) => boss.key)).toEqual([HEAT_GUARDIAN]);
    expect(rows.map(journalBossBadge)).toEqual(['defeated', 'defeated', 'defeated', null, 'final']);
    const html = journalSidebarHtml({ dungeons: null, raids: { cards: [heart] } });
    expect(html.match(/aj-badge-defeated/g)).toHaveLength(3);
    expect(html.match(/aj-badge-final/g)).toHaveLength(1);
    expect(html).toContain('Next up');
    expect(html).toContain('Final boss');
    expect(html).toContain('>3/5<');
    expect(html.match(/<i class="on"><\/i>/g)).toHaveLength(3);
    // The selected boss is the lit plate, named for assistive tech.
    expect(html).toMatch(/class="aj-boss active next"[^>]*aria-current="page"/);
    // Guardians felled out of route order mark the first standing one.
    const outOfOrder = raidCard(
      sidebarOf({ lockouts: [lock('smith_heart:heart_breath_guardian')] }),
      SMITH_HEART_DUNGEON,
    ).nav.bosses;
    expect(outOfOrder.filter((boss) => boss.next).map((boss) => boss.key)).toEqual([heartKey(0)]);
  });

  it('marks no Next up once the final boss is down, and a crown stays with a standing final', () => {
    const finalDown = raidCard(
      sidebarOf({ lockouts: [lock('smith_heart:heart_masterless_strength')] }),
      SMITH_HEART_DUNGEON,
    ).nav.bosses;
    expect(finalDown.some((boss) => boss.next)).toBe(false);
    expect(journalBossBadge(finalDown[4])).toBe('defeated');
    const fourDown = raidCard(
      sidebarOf({
        lockouts: [...HEART_THREE_DOWN, lock(`smith_heart:${HEAT_GUARDIAN}`)],
      }),
      SMITH_HEART_DUNGEON,
    ).nav.bosses;
    expect(fourDown[4]).toMatchObject({ next: true, defeated: false });
    expect(journalBossBadge(fourDown[4])).toBe('final');
  });
});

function heartKey(index: number): string {
  const key = journalInstance(SMITH_HEART_DUNGEON)?.source.bossKeys[index];
  if (!key) throw new Error('no heart page');
  return key;
}

describe('journal sidebar: the folded Dungeons bar', () => {
  it("ends every dungeon on the page holding the sim's own final boss", () => {
    for (const id of [
      'hollow_crypt',
      'sunken_bastion',
      'drowned_temple',
      'gravewyrm_sanctum',
      'wildheart_basin',
    ]) {
      const instance = journalInstance(id);
      if (!instance) throw new Error(id);
      const final = journalFinalPage(instance);
      expect(final, id).not.toBeNull();
      expect(journalPageBodies(instance.source, final ?? '')).toContain(
        HEROIC_DUNGEON_TUNING[id].finalBossId,
      );
    }
  });

  it('counts a dungeon cleared once its final boss ever fell, on any difficulty', () => {
    const crypt = journalInstance('hollow_crypt');
    if (!crypt) throw new Error('crypt');
    const morthen = HEROIC_DUNGEON_TUNING.hollow_crypt.finalBossId;
    expect(journalInstanceCleared(crypt, {})).toBe(false);
    expect(journalInstanceCleared(crypt, { [morthen]: 1 })).toBe(true);
    expect(journalInstanceCleared(crypt, { [`${morthen}:heroic`]: 2 })).toBe(true);
    // A boss before the end is not a clear.
    const first = crypt.source.view(crypt.source.bossKeys[0], 'normal').mobId;
    expect(journalInstanceCleared(crypt, { [first]: 5 })).toBe(false);
    // The lifetime tally never resets: no lockout needed.
    const bar = sidebarOf({
      tally: { [morthen]: 1, [`${HEROIC_DUNGEON_TUNING.drowned_temple.finalBossId}:heroic`]: 1 },
    }).dungeons?.bar;
    expect(bar).toMatchObject({ cleared: 2, total: 5, expanded: false });
    expect(journalSidebarHtml(sidebarOf({ tally: { [morthen]: 1 } }))).toContain('1 of 5 cleared');
  });

  it('folds the dungeon cards behind the bar and opens them with the group', () => {
    const folded = sidebarOf();
    expect(folded.dungeons?.cards).toEqual([]);
    expect(folded.dungeons?.bar.thumbs.map((thumb) => thumb.id)).toEqual([
      'hollow_crypt',
      'sunken_bastion',
      'drowned_temple',
      'gravewyrm_sanctum',
      'wildheart_basin',
    ]);
    expect(journalSidebarHtml(folded)).toMatch(/data-group="dungeon"[^>]*aria-expanded="false"/);
    const open = sidebarOf({ expanded: [JOURNAL_DUNGEON_GROUP, 'hollow_crypt'] });
    expect(open.dungeons?.cards.map((entry) => entry.nav.id)).toHaveLength(5);
    expect(open.dungeons?.cards[0].nav.expanded).toBe(true);
    const html = journalSidebarHtml(open);
    expect(html).toMatch(
      /data-group="dungeon"[^>]*aria-expanded="true" aria-controls="aj-cards-dungeon"/,
    );
    expect(html).toContain('id="aj-cards-dungeon"');
  });
});

describe('journal sidebar: card meta and hidden content', () => {
  it("takes each card's size and level from the Dungeon Finder, else the raid cap and its bosses", () => {
    const crypt = journalInstance('hollow_crypt');
    const heart = journalInstance(SMITH_HEART_DUNGEON);
    const crucible = journalInstance(IGNIVAR_RAID_ARENA_ID);
    if (!crypt || !heart || !crucible) throw new Error('catalog');
    expect(journalCardMeta(crypt)).toMatchObject({ size: 5, minLevel: 7, maxLevel: 10 });
    expect(journalCardMeta(crypt).artUrl).toBe(activitySceneUrl('hollow_crypt'));
    expect(journalCardMeta(crucible)).toMatchObject({ size: 10, minLevel: 20, maxLevel: 20 });
    // The Smith's Heart has no finder activity: the raid cap, its bosses'
    // level, and its own room picture (no finder scene yet).
    expect(journalCardMeta(heart)).toMatchObject({
      size: 10,
      minLevel: 20,
      maxLevel: 20,
      artUrl: '/ui/journal/smith_heart_heat.webp',
    });
    const html = journalSidebarHtml(sidebarOf({ expanded: [JOURNAL_DUNGEON_GROUP] }));
    expect(html).toContain('Levels 7 to 10');
    expect(html).toContain('Level 20');
    expect(html).toContain('10 players');
  });

  it('keeps dev-gated raids out of the list and out of every count', () => {
    const gated = sidebarOf({ showUnreleased: false, lockouts: HEART_THREE_DOWN });
    const ids = gated.raids?.cards.map((entry) => entry.nav.id) ?? [];
    if (SMITH_HEART_PLAYABLE) {
      expect(ids).toContain(SMITH_HEART_DUNGEON);
    } else {
      expect(ids).not.toContain(SMITH_HEART_DUNGEON);
      const html = journalSidebarHtml(gated);
      expect(html).not.toContain("Smith's Heart");
      expect(html).not.toContain('Smith&#39;s Heart');
      expect(html).toMatch(/aj-group-count" aria-hidden="true">2</);
    }
    expect(journalSidebarHtml(sidebarOf())).toMatch(/aj-group-count" aria-hidden="true">3</);
  });

  it('is the same model for the same input (both worlds hand in plain data)', () => {
    const input: Input = { lockouts: HEART_THREE_DOWN, tally: { morthen: 1 } };
    expect(sidebarOf(input)).toEqual(sidebarOf(input));
    expect(journalSidebarHtml(sidebarOf(input))).toBe(journalSidebarHtml(sidebarOf(input)));
  });
});
