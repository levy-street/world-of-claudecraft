// The school of fish tooltip: what swims here, what the prized catch is, what it
// asks of the angler. How many fish it holds is for the angler to find out.

import { ITEMS } from '../../../sim/data';
import type { FishingSchoolView } from '../../../sim/professions/fishing_schools';
import type { IWorld } from '../../../world_api';
import { itemDisplayName } from '../../entity_i18n';
import { esc } from '../../esc';
import { tournamentSpeciesName } from '../../fishing_tournament_log';
import { formatNumber, type TranslationKey, t } from '../../i18n';
import { tooltipLine } from '../../tooltip_line_core';
import { fishingSchoolStateFor } from './fishing_school_view';

const LIVING_NAME = {
  raw_mirror_trout: 'hudChrome.gathering.fishSchool.living.raw_mirror_trout',
  raw_bog_eel: 'hudChrome.gathering.fishSchool.living.raw_bog_eel',
  raw_stonescale_carp: 'hudChrome.gathering.fishSchool.living.raw_stonescale_carp',
  raw_deepbarb_catfish: 'hudChrome.gathering.fishSchool.living.raw_deepbarb_catfish',
  raw_hollowgill_sturgeon: 'hudChrome.gathering.fishSchool.living.raw_hollowgill_sturgeon',
  raw_stillmere_salmon: 'hudChrome.gathering.fishSchool.living.raw_stillmere_salmon',
} as const satisfies Record<string, TranslationKey>;

const livingName = (id: string): TranslationKey =>
  Object.hasOwn(LIVING_NAME, id)
    ? LIVING_NAME[id as keyof typeof LIVING_NAME]
    : LIVING_NAME.raw_mirror_trout;

const whole = (n: number): string => formatNumber(n, { maximumFractionDigits: 0 });

function fishName(itemId: string): string {
  const def = ITEMS[itemId];
  return def ? itemDisplayName(def) : '';
}

/** A Master Baiter Invitational pool: its three fish and what it asks (a basket). */
function tournamentPoolTooltipHtml(world: IWorld, school: FishingSchoolView): string {
  const lines = [
    `<div class="tt-title">${esc(t('hudChrome.fishingTournament.poolName'))}</div>`,
    tooltipLine('tt-green', t('hudChrome.fishingTournament.eventName')),
  ];
  for (const id of school.regularItemIds) {
    lines.push(
      tooltipLine(
        'tt-sub',
        t('hudChrome.gathering.fishSchool.regular', { fish: tournamentSpeciesName(id) }),
      ),
    );
  }
  lines.push(tooltipLine('tt-sub', t('hudChrome.fishingTournament.poolHint')));
  if (!fishingSchoolStateFor(world, school).ready) {
    lines.push(tooltipLine('tt-sub', t('hudChrome.gathering.fishSchool.empty')));
  }
  return lines.join('');
}

export function fishingSchoolTooltipHtml(world: IWorld, school: FishingSchoolView): string {
  if (school.tournament) return tournamentPoolTooltipHtml(world, school);
  const state = fishingSchoolStateFor(world, school);
  const title = t(`hudChrome.gathering.fishSchool.${school.rich ? 'school' : 'shoal'}`, {
    fish: t(livingName(school.prizedItemId)),
  });
  const lines = [`<div class="tt-title">${esc(title)}</div>`];
  if (school.rich) lines.push(tooltipLine('tt-green', t('hudChrome.gathering.fishSchool.rich')));
  for (const itemId of school.regularItemIds) {
    lines.push(
      tooltipLine(
        'tt-sub',
        t('hudChrome.gathering.fishSchool.regular', { fish: fishName(itemId) }),
      ),
    );
  }
  lines.push(
    tooltipLine(
      'tt-green',
      t('hudChrome.gathering.fishSchool.prized', { fish: fishName(school.prizedItemId) }),
    ),
  );
  if (school.rodTier > 1) {
    lines.push(
      tooltipLine(
        state.rodShort ? 'tt-red' : 'tt-sub',
        t('hudChrome.gathering.fishSchool.rod', { tier: whole(school.rodTier) }),
      ),
    );
  }
  if (school.skill > 0) {
    lines.push(
      tooltipLine(
        state.skillShort ? 'tt-red' : 'tt-sub',
        t('hudChrome.gathering.fishSchool.skill', { skill: whole(school.skill) }),
      ),
    );
  }
  if (!state.ready) {
    lines.push(tooltipLine('tt-sub', t('hudChrome.gathering.fishSchool.empty')));
  }
  return lines.join('');
}
