// Staged group creation: filtering and role choice never mutate the world.
import {
  FINDER_ACTIVITIES,
  type FinderListingTag,
  finderActivity,
} from '../sim/content/dungeon_finder';
import type { Role } from '../sim/content/talents';
import { ANTI_BOOST_LEVEL_GAP } from '../sim/progression/anti_boost_xp';
import { compatibleFinderRoles } from '../sim/social/dungeon_finder';
import { finderListingLevelEligible } from '../sim/social/finder_level_band';
import type { IWorld } from '../world_api';
import { groupedActivityOptionsHtml } from './dungeon_activity_chrome';
import { boardTagLabel } from './dungeon_board_chrome';
import type { FinderBoardPanelView, FinderQueuePanelView } from './dungeon_finder_view';
import { partyRolesHtml } from './dungeon_listing_edit_chrome';
import { esc } from './esc';
import { formatNumber, t } from './i18n';
import { svgIcon } from './ui_icons';

function levelText(level: number): string {
  return formatNumber(level, { maximumFractionDigits: 0 });
}

export interface GroupDraft {
  kind: 'dungeon' | 'raid';
  activity: string | null;
  role: Role | null;
  tags: ReadonlySet<FinderListingTag>;
  // Guild Party: only members of my guild may apply (needs a guild).
  guildOnly: boolean;
  // Roles for the party members the listing brings along (absent = their own).
  partyRoles: ReadonlyMap<number, Role>;
}
export function createFormState(
  b: FinderBoardPanelView,
  q: FinderQueuePanelView,
  draft: GroupDraft,
) {
  const options = b.createOptions.filter((o) => finderActivity(o.id)?.kind === draft.kind);
  // Shown disabled beside the real choices, never selectable.
  const lockedOptions = (b.createLocked ?? []).filter(
    (o) => finderActivity(o.id)?.kind === draft.kind,
  );
  const picked = options.find((o) => o.id === draft.activity) ?? options[0] ?? null;
  const activity = picked?.id ?? null;
  // Above the picked activity's level range: the form warns that kill XP
  // stops (src/sim/progression/anti_boost_xp.ts), it never blocks the listing.
  const overLevelCap = picked?.overLevelCap ? picked.maxLevel : null;
  const preferred = q.roles.filter((r) => r.selected && r.eligible);
  const role =
    draft.role === null
      ? preferred.length === 1
        ? preferred[0].role
        : null
      : q.roles.some((r) => r.role === draft.role && r.eligible)
        ? draft.role
        : null;
  const locked = q.queued || q.proposal !== null;
  return {
    options,
    lockedOptions,
    activity,
    overLevelCap,
    role,
    locked,
    guildOnly: draft.guildOnly && b.guild !== '',
    canPublish: b.canCreate && !!activity && !!role && !locked,
  };
}

/** Validate again at click time, then send role before listing on the ordered command channel. */
export function publishGroupDraft(
  world: IWorld,
  activityId: string | null,
  role: Role | null,
  tags: ReadonlySet<FinderListingTag>,
  partyRoles: ReadonlyMap<number, Role> = new Map(),
): boolean {
  const info = world.dungeonFinderInfo;
  const activity = activityId ? finderActivity(activityId) : null;
  const party = world.partyInfo;
  if (
    !info ||
    info.myListing ||
    info.queue ||
    info.proposal ||
    !activity ||
    !role ||
    (party && party.leader !== world.playerId) ||
    (party?.members.length ?? 1) >= activity.size ||
    !finderListingLevelEligible(activity, world.player.level) ||
    !compatibleFinderRoles(world.cfg.playerClass, world.player.level, world.talentRole).includes(
      role,
    )
  )
    return false;
  world.dungeonFinderSetRoles([role]);
  world.dungeonFinderListingCreate(activity.id, [...tags]);
  // The party joins the listing as it is created; their assigned roles follow
  // on the same ordered command channel.
  const roles = [...partyRoles]
    .filter(([pid]) => party?.members.some((member) => member.pid === pid))
    .map(([pid, role]) => ({ pid, role }));
  if (roles.length > 0) world.dungeonFinderExpeditionConfigure({ kind: 'party_roles', roles });
  return true;
}

export function createGroupFormHtml(
  b: FinderBoardPanelView,
  q: FinderQueuePanelView,
  draft: GroupDraft,
): string {
  if (!b.canCreate)
    return b.createGate === 'leader'
      ? `<div class="df-note">${esc(t('hudChrome.finder.boardLeaderGate'))}</div>`
      : '';
  const state = createFormState(b, q, draft);
  const catalogueOrder = (id: string) => FINDER_ACTIVITIES.findIndex((a) => a.id === id);
  const options = groupedActivityOptionsHtml(
    [
      ...state.options.map((o) => ({ ...o, checked: o.id === state.activity, disabled: false })),
      ...state.lockedOptions.map((o) => ({
        id: o.id,
        dungeonId: o.dungeonId,
        difficulty: o.difficulty,
        checked: false,
        disabled: true,
        levelNote: t('hudChrome.finder.levelMinimum', { level: levelText(o.minLevel) }),
      })),
    ].sort((a, b) => catalogueOrder(a.id) - catalogueOrder(b.id)),
    'create',
  );
  const tags = b.tags
    .map(
      (tag) =>
        `<button type="button" class="df-chip df-tag ui-chip${draft.tags.has(tag) ? ' active is-on' : ''}" data-tag="${tag}" role="checkbox" aria-checked="${draft.tags.has(tag)}">${esc(boardTagLabel(tag))}</button>`,
    )
    .join('');
  const roles = q.roles
    .map(
      (r) =>
        `<button type="button" class="df-create-role ui-card ui-card-tile${r.role === state.role ? ' active' : ''}" data-create-role="${r.role}" aria-pressed="${r.role === state.role}"${!r.eligible || state.locked ? ' disabled' : ''}><span class="df-create-role-icon">${svgIcon(r.role === 'tank' ? 'tank' : r.role === 'healer' ? 'healer' : 'attack')}</span><span>${esc(t(r.role === 'tank' ? 'hudChrome.finder.roleTank' : r.role === 'healer' ? 'hudChrome.finder.roleHealer' : 'hudChrome.finder.roleDps'))}</span></button>`,
    )
    .join('');
  const guild = `<section class="df-create-guild"><label class="df-guild-toggle"><input type="checkbox" data-create-guild${state.guildOnly ? ' checked' : ''}${b.guild ? '' : ' disabled'}><span>${esc(t('hudChrome.finder.guildPartyToggle'))}</span></label><p class="df-note">${esc(b.guild ? t('hudChrome.finder.guildPartyHint', { guild: b.guild }) : t('hudChrome.finder.guildPartyNeedsGuild'))}</p></section>`;
  return `<div class="df-create ui-card"><div class="df-create-heading"><label class="df-create-filter"><span>${esc(t('hudChrome.finder.activity'))}</span><select class="ui-input" data-create-kind><option value="dungeon"${draft.kind === 'dungeon' ? ' selected' : ''}>${esc(t('hudChrome.adventureGuide.dungeons'))}</option><option value="raid"${draft.kind === 'raid' ? ' selected' : ''}>${esc(t('hudChrome.adventureGuide.raids'))}</option></select></label><div class="df-create-actions"><button type="button" class="df-create-cancel ui-btn" data-cancel-create>${esc(t('hudChrome.finder.cancelCreate'))}</button><button type="button" class="btn df-create-btn ui-btn ui-btn--gold" data-act="create"${state.canPublish ? '' : ' disabled'}>${esc(t('hudChrome.finder.publish'))}</button></div></div><section class="df-create-role-section"><div class="df-sub" id="df-create-role-label">${esc(t('hudChrome.finder.yourRole'))}</div><div class="df-create-roles" role="group" aria-labelledby="df-create-role-label">${roles}</div>${state.locked ? `<p class="df-note">${esc(t('hudChrome.finder.createQueueLocked'))}</p>` : ''}</section>${guild}${partyRolesHtml(b.partyMembers, (pid) => draft.partyRoles.get(pid) ?? null)}${state.options.length ? '' : `<p class="df-note">${esc(t('hudChrome.finder.noCreateActivities'))}</p>`}${state.overLevelCap === null ? '' : `<p class="df-note df-create-over-level">${esc(t('hudChrome.finder.createOverLevelHint', { max: levelText(state.overLevelCap), gap: levelText(ANTI_BOOST_LEVEL_GAP + 1) }))}</p>`}<div class="df-options df-activity-options" role="radiogroup" aria-label="${esc(t('hudChrome.finder.activity'))}">${options}</div><div class="df-create-tags">${tags}</div></div>`;
}
