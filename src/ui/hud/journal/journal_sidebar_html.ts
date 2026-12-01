// Markup for the Adventure Journal's list as instance cards (strings only,
// never DOM): the boss search on top, the folded Dungeons bar with its round
// art thumbnails and cleared count, the Raids header with its count, and each
// instance as a small banner card on its scene art (size, level, progress pill,
// segmented progress bar) that opens into its bosses on portrait rings. The
// decisions are the pure core's (journal_sidebar_view.ts); every label is a
// t() key, every number goes through formatNumber, every interpolation through
// esc(). The window (adventure_journal_window.ts) owns the state and events;
// the keyboard walks every [data-nav-item] in order.

import { esc } from '../../esc';
import { FOCUS_KEY_ATTR } from '../../focus_restore';
import { formatList, formatNumber, t, tPlural } from '../../i18n';
import { svgIcon } from '../../ui_icons';
import { journalNavStatus } from './journal_banner_view';
import type { JournalNavBoss, JournalNavInstance } from './journal_nav_view';
import { GLYPH_CHEVRON, instanceName, navStatusText, pageName } from './journal_page_html';
import {
  JOURNAL_DUNGEON_GROUP,
  type JournalCardMeta,
  type JournalCardProgress,
  type JournalDungeonsBar,
  type JournalSidebar,
  type JournalSidebarCard,
  journalBossBadge,
} from './journal_sidebar_view';

/** The card's size and level words ("10", "Level 20" or "Levels 7 to 10"). */
function levelText(meta: JournalCardMeta): string {
  return meta.minLevel === meta.maxLevel
    ? t('hudChrome.finder.levelOne', { level: formatNumber(meta.minLevel) })
    : t('hudChrome.finder.levels', {
        min: formatNumber(meta.minLevel),
        max: formatNumber(meta.maxLevel),
      });
}

/** The progress pill's words: Cleared, "3/5", or the boss count. */
function progressText(progress: JournalCardProgress): string {
  if (progress.status === 'cleared') return t('hudChrome.adventureJournal.cardCleared');
  if (progress.status === 'partial') {
    return t('hudChrome.adventureJournal.cardProgress', {
      defeated: formatNumber(progress.defeated),
      total: formatNumber(progress.total),
    });
  }
  return tPlural('hudChrome.adventureJournal.cardBossesPlural', progress.total, {
    count: formatNumber(progress.total),
  });
}

/** The same progress spelled out for a screen reader. */
function progressLabel(progress: JournalCardProgress): string {
  if (progress.status === 'partial') {
    return t('hudChrome.adventureJournal.bossProgress', {
      defeated: formatNumber(progress.defeated),
      total: formatNumber(progress.total),
    });
  }
  return progressText(progress);
}

function bossHtml(instance: JournalNavInstance, boss: JournalNavBoss): string {
  const bossName = pageName(boss.members, boss.nameKey);
  const status = journalNavStatus(boss);
  const statusText = navStatusText(status);
  const label = formatList([bossName, statusText].filter((part): part is string => !!part));
  const mark =
    status === 'defeated'
      ? svgIcon('check')
      : status === 'engaged'
        ? svgIcon('attack')
        : status === 'final'
          ? svgIcon('crown')
          : '';
  const badge = journalBossBadge(boss);
  const badgeHtml = badge
    ? `<span class="aj-boss-badge aj-badge-${badge}" aria-hidden="true">${svgIcon(
        badge === 'defeated' ? 'check' : 'crown',
      )}</span>`
    : '';
  return `<li><button type="button" class="aj-boss${boss.selected ? ' active' : ''}${
    boss.defeated ? ' defeated' : ''
  }${boss.engaged ? ' engaged' : ''}${boss.next ? ' next' : ''}" data-nav-item data-boss="${esc(
    boss.key,
  )}" data-boss-instance="${esc(instance.id)}" ${FOCUS_KEY_ATTR}="boss:${esc(instance.id)}:${esc(
    boss.key,
  )}"${boss.selected ? ' aria-current="page"' : ''} aria-label="${esc(
    label,
  )}"><span class="aj-boss-portrait"><img src="${esc(
    boss.portraitUrl,
  )}" alt="" aria-hidden="true">${badgeHtml}</span><span class="aj-boss-text"><span class="aj-boss-name">${esc(
    bossName,
  )}</span>${
    statusText
      ? `<span class="aj-boss-status aj-status-${status}">${mark}<span>${esc(statusText)}</span></span>`
      : ''
  }</span></button></li>`;
}

function cardHtml(entry: JournalSidebarCard): string {
  const { nav, meta, progress } = entry;
  const name = instanceName(nav.id);
  const listId = `aj-bosses-${nav.id}`;
  const size = formatNumber(meta.size);
  const level = levelText(meta);
  const toggleLabel = formatList(
    [
      t(
        nav.expanded
          ? 'hudChrome.adventureJournal.collapseInstance'
          : 'hudChrome.adventureJournal.expandInstance',
        { instance: name },
      ),
      nav.current ? t('hudChrome.adventureJournal.youAreHere') : null,
      tPlural('hudChrome.plurals.finderPartySize', meta.size, { count: size }),
      level,
      progressLabel(progress),
    ].filter((part): part is string => part !== null),
  );
  const bar = progress.segments.map((lit) => (lit ? '<i class="on"></i>' : '<i></i>')).join('');
  const bosses = nav.expanded
    ? `<ol class="aj-boss-list" id="${esc(listId)}">${nav.bosses
        .map((boss) => bossHtml(nav, boss))
        .join('')}</ol>`
    : '';
  return `<div class="aj-instance aj-card${nav.expanded ? ' expanded' : ''}${
    nav.current ? ' current' : ''
  }${nav.holdsSelection ? ' holds-selection' : ''}"><button type="button" class="aj-instance-toggle" data-nav-item data-instance="${esc(
    nav.id,
  )}" data-instance-kind="${nav.kind}" ${FOCUS_KEY_ATTR}="instance:${esc(nav.id)}" aria-expanded="${
    nav.expanded
  }"${nav.expanded ? ` aria-controls="${esc(listId)}"` : ''} aria-label="${esc(
    toggleLabel,
  )}"><span class="aj-card-art" aria-hidden="true"><img src="${esc(meta.artUrl)}" alt="" style="object-position:${esc(
    meta.artFocus,
  )}" decoding="async"></span><span class="aj-card-text"><span class="aj-instance-name">${esc(
    name,
  )}${nav.current ? '<span class="aj-here-dot" aria-hidden="true"></span>' : ''}</span><span class="aj-card-row"><span class="aj-card-meta"><span class="aj-card-size">${svgIcon(
    'social',
  )}${esc(size)}</span><span class="aj-card-level">${esc(
    level,
  )}</span></span><span class="aj-card-side"><span class="aj-card-prog aj-prog-${
    progress.status
  }">${progress.status === 'cleared' ? svgIcon('check') : ''}${esc(
    progressText(progress),
  )}</span><span class="aj-chevron" aria-hidden="true">${GLYPH_CHEVRON}</span></span></span></span><span class="aj-card-bar" aria-hidden="true">${bar}</span></button>${bosses}</div>`;
}

function dungeonsHtml(bar: JournalDungeonsBar, cards: readonly JournalSidebarCard[]): string {
  const listId = 'aj-cards-dungeon';
  const cleared = t('hudChrome.adventureJournal.dungeonsCleared', {
    cleared: formatNumber(bar.cleared),
    total: formatNumber(bar.total),
  });
  const thumbs = bar.thumbs
    .map(
      (thumb) =>
        `<img src="${esc(thumb.artUrl)}" alt="" style="object-position:${esc(
          thumb.artFocus,
        )}" decoding="async">`,
    )
    .join('');
  return `<section class="aj-group aj-group-dungeon${bar.expanded ? ' expanded' : ''}" aria-labelledby="aj-group-dungeon"><h3 class="aj-group-heading"><button type="button" class="aj-group-bar" data-nav-item data-group="dungeon" ${FOCUS_KEY_ATTR}="${JOURNAL_DUNGEON_GROUP}" aria-expanded="${
    bar.expanded
  }"${bar.expanded ? ` aria-controls="${listId}"` : ''}><span class="aj-group-ico" aria-hidden="true">${svgIcon(
    'dfinder',
  )}</span><span class="aj-group-text"><span class="aj-group-name" id="aj-group-dungeon">${esc(
    t('hudChrome.adventureJournal.groupDungeons'),
  )}${bar.current ? '<span class="aj-here-dot" aria-hidden="true"></span>' : ''}</span><span class="aj-group-sub">${esc(
    cleared,
  )}</span></span><span class="aj-thumbs" aria-hidden="true">${thumbs}</span><span class="aj-chevron" aria-hidden="true">${GLYPH_CHEVRON}</span></button></h3>${
    bar.expanded ? `<div class="aj-cards" id="${listId}">${cards.map(cardHtml).join('')}</div>` : ''
  }</section>`;
}

function raidsHtml(cards: readonly JournalSidebarCard[]): string {
  return `<section class="aj-group aj-group-raid" aria-labelledby="aj-group-raid"><h3 class="aj-group-head"><span class="aj-group-ico" aria-hidden="true">${svgIcon(
    'arena',
  )}</span><span id="aj-group-raid">${esc(
    t('hudChrome.adventureJournal.groupRaids'),
  )}</span><span class="aj-group-rule" aria-hidden="true"></span><span class="aj-group-count" aria-hidden="true">${esc(
    formatNumber(cards.length),
  )}</span></h3><div class="aj-cards">${cards.map(cardHtml).join('')}</div></section>`;
}

/** The list. `top` is the markup above the groups (the boss search), and
 *  `searching` hides the groups while a query shows its results instead. */
export function journalSidebarHtml(sidebar: JournalSidebar, top = '', searching = false): string {
  return `<nav class="aj-nav${searching ? ' aj-searching' : ''}" id="aj-nav" aria-label="${esc(
    t('hudChrome.adventureJournal.navLabel'),
  )}"><div class="aj-nav-top">${top}</div>${
    sidebar.dungeons ? dungeonsHtml(sidebar.dungeons.bar, sidebar.dungeons.cards) : ''
  }${sidebar.raids ? raidsHtml(sidebar.raids.cards) : ''}</nav>`;
}
