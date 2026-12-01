import type { FinderCreateBlock } from './dungeon_finder_create_gate_core';
import type { FinderTab } from './dungeon_finder_view';
import { esc } from './esc';
import { formatNumber, t } from './i18n';
import { svgIcon } from './ui_icons';

export function finderTitle(tab: FinderTab, creating = false): string {
  if (tab === 'vault') return t('hudChrome.weeklyRewards.title');
  if (tab === 'board' && creating) return t('hudChrome.finder.createGroup');
  return t(
    tab === 'board'
      ? 'hudChrome.finder.groups'
      : tab === 'catalogue'
        ? 'hudChrome.finder.dungeonGuide'
        : 'hudChrome.finder.tabQueue',
  );
}

function level(value: number): string {
  return formatNumber(value, { maximumFractionDigits: 0, useGrouping: false });
}

/** The notice the Groups board shows in place of Create Group: a headline
 *  saying why, plus an optional second line with what opens later. */
export function finderCreateGateHtml(block: FinderCreateBlock): string {
  let icon: 'social' | 'crown' | 'lock';
  let headline: string;
  let detail = '';
  if (block.reason === 'exists') {
    icon = 'social';
    headline = t('hudChrome.finder.createGateExists');
    detail = t('hudChrome.finder.createGateExistsHint');
  } else if (block.reason === 'leader') {
    icon = 'crown';
    headline = t('hudChrome.finder.boardLeaderGate');
  } else {
    icon = block.reason === 'full' ? 'social' : 'lock';
    headline =
      block.reason === 'full'
        ? t('hudChrome.finder.createGateFull')
        : block.nextLevel === null
          ? t('hudChrome.finder.createGateNoLevel')
          : t('hudChrome.finder.createGateLevel', { level: level(block.nextLevel) });
    // The raid line only adds news: skip it when the raid IS the next step.
    const raid = block.raidLevel;
    if (raid !== null && (block.reason === 'full' || raid !== block.nextLevel))
      detail = t('hudChrome.finder.createGateRaidLevel', { level: level(raid) });
  }
  return (
    `<div class="df-create-gate ui-card-tile" role="note" data-create-gate="${block.reason}">${svgIcon(icon)}` +
    `<div class="df-create-gate-copy"><p class="df-create-gate-title">${esc(headline)}</p>` +
    `${detail ? `<p class="df-create-gate-detail">${esc(detail)}</p>` : ''}</div></div>`
  );
}

/** Secondary destinations, not three competing primary workflows. When the
 *  board cannot offer Create Group, `createNotice` (finderCreateGateHtml)
 *  takes the button's place so the player always learns why. */
export function finderNavigationHtml(
  tab: FinderTab,
  queued: boolean,
  canStartCreate = false,
  showVault = true,
  createNotice = '',
): string {
  const create = canStartCreate
    ? `<div class="df-group-toolbar"><button type="button" class="df-start-create ui-btn ui-btn--gold" data-start-create>${svgIcon('social')}${esc(t('hudChrome.finder.createGroup'))}</button></div>`
    : createNotice
      ? `<div class="df-group-toolbar">${createNotice}</div>`
      : '';
  const back =
    tab !== 'board'
      ? `<button type="button" class="ui-btn df-back-groups" data-tab="board">${svgIcon('social')}${esc(t('hudChrome.finder.backToGroups'))}</button>`
      : '';
  const queue =
    queued && tab !== 'queue'
      ? `<button type="button" class="ui-btn df-open-queue" data-tab="queue">${svgIcon('social')}${esc(t('hudChrome.finder.activeQueue'))}</button>`
      : '';
  const vault =
    showVault && tab !== 'vault'
      ? `<button type="button" class="ui-btn df-open-vault" data-tab="vault">${svgIcon('chest')}${esc(t('hudChrome.weeklyRewards.title'))}</button>`
      : '';
  if (!create && !back && !queue && !vault) return '';
  return `<div class="df-navigation">${create}<div class="df-navigation-actions">${back}${queue}${vault}</div></div>`;
}
