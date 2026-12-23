// The Reliquary's Descent tab: every Pact and combo this character has found, each card
// spelled out. It only informs: nothing here is a relic, so the Reliquary's count, its
// percentage and the Curator ranks never read it. The delve board's Codex tab
// (pact_codex_view.ts) shows the same journal as a checklist. Pure markup.

import { PACT_COMBOS } from '../../../sim/content/delves/descent_extras';
import { DELVE_VOTIVES, DELVE_VOWS } from '../../../sim/content/delves/votives';
import { VOTIVE_TIER_ORDER } from '../../../sim/delves/votive_core';
import type { DescentJournalInfo } from '../../../world_api';
import { esc } from '../../esc';
import { formatNumber, t } from '../../i18n';
import { comboDescription, comboName } from './descent_extras_view';
import { evolutionTipLine } from './descent_peaks_view';
import {
  VOW_CATEGORY,
  votiveDescription,
  votiveName,
  votiveTierBadge,
  votiveTierLabel,
  vowLabel,
} from './descent_view';

/** What the tab reads; a host without a journal has found nothing. */
export type PactShelfJournal = Pick<DescentJournalInfo, 'codex' | 'combos'> | undefined;

const num = (n: number): string => formatNumber(n, { maximumFractionDigits: 0 });
const ALL = Object.values(DELVE_VOTIVES);

/** The Pacts found so far, of every one there is. */
export function pactShelfCount(journal: PactShelfJournal): { owned: number; total: number } {
  return { owned: ALL.filter((def) => journal?.codex[def.id]).length, total: ALL.length };
}

/** Changes whenever the tab would read differently (a find, or a card's own tally). */
export function pactShelfDigest(journal: PactShelfJournal): string {
  let taken = 0;
  let other = 0;
  for (const id in journal?.codex ?? {}) {
    const [count, clears, depth] = journal?.codex[id] ?? [0, 0, 0];
    taken += count;
    other += clears * 1000 + depth;
  }
  return `${taken}.${other}.${journal?.combos.length ?? 0}`;
}

interface ShelfCard {
  html: string;
  /** Everything a player can read on it, for the search. */
  text: string;
}

function pactCard(id: string, row: readonly [number, number, number]): ShelfCard {
  const def = DELVE_VOTIVES[id];
  const name = votiveName(id);
  const desc = votiveDescription(id);
  const tier = votiveTierLabel(def.tier);
  const vow = vowLabel(def.vow);
  const evolution = evolutionTipLine(id, name, []);
  const [taken, clears, depth] = row;
  const stats = t('hudChrome.pactCodex.stats', {
    taken: num(taken),
    clears: num(clears),
    depth: num(depth),
  });
  return {
    text: `${name} ${desc} ${vow} ${tier} ${evolution ?? ''}`,
    html:
      `<li class="pact-shelf-card pact-tier-${def.tier}">` +
      `<span class="pact-shelf-head">${votiveTierBadge(def.tier, tier)}` +
      `<span class="visually-hidden">${esc(tier)}</span><b>${esc(name)}</b></span>` +
      `<span class="pact-shelf-desc">${esc(desc)}</span>` +
      (evolution ? `<span class="pact-shelf-evolution">${esc(evolution)}</span>` : '') +
      `<span class="pact-shelf-foot"><span class="cat-${VOW_CATEGORY[def.vow]}">${esc(vow)}</span>` +
      `<span>${esc(stats)}</span></span></li>`,
  };
}

function comboCard(combo: (typeof PACT_COMBOS)[number]): ShelfCard {
  const name = comboName(combo.id);
  const desc = comboDescription(combo.id);
  const [first, second] = combo.pacts;
  const pair = t('hudChrome.pactCodex.pair', {
    first: votiveName(first),
    second: votiveName(second),
  });
  return {
    text: `${name} ${desc} ${pair}`,
    html:
      `<li class="pact-shelf-card pact-shelf-combo"><span class="pact-shelf-head"><b>${esc(name)}</b></span>` +
      `<span class="pact-shelf-desc">${esc(desc)}</span>` +
      `<span class="pact-shelf-foot"><span>${esc(pair)}</span></span></li>`,
  };
}

/** The tab's body and how many cards it shows. `search` is already folded with `tag`. */
export function pactShelfHtml(
  journal: PactShelfJournal,
  search: string,
  tag: string,
): { html: string; shown: number } {
  const matches = (card: ShelfCard): boolean =>
    search === '' || card.text.toLocaleLowerCase(tag).includes(search);
  const section = (title: string, count: string, cards: ShelfCard[]): string => {
    const shown = cards.filter(matches);
    total += shown.length;
    if (shown.length === 0) return '';
    return (
      `<section class="pact-shelf-group"><h4>${esc(title)} <span class="quest-muted">${esc(count)}</span></h4>` +
      `<ul class="pact-shelf-cards">${shown.map((card) => card.html).join('')}</ul></section>`
    );
  };
  let total = 0;
  const { owned, total: all } = pactShelfCount(journal);
  const vows = DELVE_VOWS.map((vow) => {
    const pacts = ALL.filter((def) => def.vow === vow).sort(
      (a, b) => VOTIVE_TIER_ORDER.indexOf(b.tier) - VOTIVE_TIER_ORDER.indexOf(a.tier),
    );
    const cards = pacts.flatMap((def) => {
      const row = journal?.codex[def.id];
      return row ? [pactCard(def.id, row)] : [];
    });
    return section(vowLabel(vow), `${num(cards.length)}/${num(pacts.length)}`, cards);
  }).join('');
  const combos = PACT_COMBOS.filter((combo) => journal?.combos.includes(combo.id));
  const comboHtml = section(
    t('hudChrome.pactCodex.combosTitle'),
    `${num(combos.length)}/${num(PACT_COMBOS.length)}`,
    combos.map(comboCard),
  );
  const nothing = t(
    owned + combos.length === 0 ? 'hudChrome.pactCodex.none' : 'hudChrome.pactCodex.noMatch',
  );
  return {
    shown: total,
    html:
      '<section class="pact-shelf">' +
      `<p class="pact-shelf-intro"><b>${esc(t('hudChrome.pactCodex.progress', { count: num(owned), total: num(all) }))}</b> ` +
      `${esc(t('hudChrome.pactCodex.shelfNote'))}</p>` +
      (total === 0 ? `<div class="reliquary-empty">${esc(nothing)}</div>` : vows + comboHtml) +
      '</section>',
  };
}
