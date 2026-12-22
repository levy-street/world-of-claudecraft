// The Pact Codex tab of the delve board: every Pact by Vow, strongest first, and
// every named combo. A Pact shows itself once it has been taken in any descent; a
// combo once it has woken. Pure markup from the world's descent journal.

import { PACT_COMBOS, PACT_COMBOS_BY_ID } from '../../../sim/content/delves/descent_extras';
import { DELVE_VOTIVES, DELVE_VOWS } from '../../../sim/content/delves/votives';
import { VOTIVE_TIER_ORDER } from '../../../sim/delves/votive_core';
import type { DescentJournalInfo } from '../../../world_api';
import { esc } from '../../esc';
import { formatNumber, t } from '../../i18n';
import { comboDescription, comboName } from './descent_extras_view';
import { evolutionTipLine } from './descent_peaks_view';
import {
  votiveDescription,
  votiveName,
  votiveTierBadge,
  votiveTierLabel,
  vowLabel,
} from './descent_view';

const num = (n: number): string => formatNumber(n, { maximumFractionDigits: 0 });

/** A Codex chip's tooltip. A found Pact: what it does, then how far it has gone. A
 *  found combo: its effect and its two Pacts. Unfound: only that it is, or how a combo
 *  is found. */
export function codexTooltip(id: string, journal: DescentJournalInfo): string {
  const combo = PACT_COMBOS_BY_ID[id];
  if (combo) {
    if (!journal.combos.includes(id)) {
      return `<div>${esc(t('hudChrome.pactCodex.comboHint'))}</div>`;
    }
    const [first, second] = combo.pacts;
    return (
      `<div class="tt-title">${esc(comboName(id))}</div><div>${esc(comboDescription(id))}</div>` +
      `<div class="tt-green">${esc(t('hudChrome.pactCodex.pair', { first: votiveName(first), second: votiveName(second) }))}</div>`
    );
  }
  const row = journal.codex[id];
  if (!row) return `<div>${esc(t('hudChrome.pactCodex.unknown'))}</div>`;
  const [taken, clears, depth] = row;
  const evolution = evolutionTipLine(id, votiveName(id), []);
  return (
    `<div class="tt-title">${esc(votiveName(id))}</div><div>${esc(votiveDescription(id))}</div>` +
    (evolution ? `<div class="tt-evolution">${esc(evolution)}</div>` : '') +
    `<div class="tt-green">${esc(t('hudChrome.pactCodex.stats', { taken: num(taken), clears: num(clears), depth: num(depth) }))}</div>`
  );
}

export function pactCodexHtml(journal: DescentJournalInfo): string {
  const all = Object.values(DELVE_VOTIVES);
  const found = all.filter((def) => journal.codex[def.id]).length;
  const vows = DELVE_VOWS.map((vow) => {
    const cards = all
      .filter((def) => def.vow === vow)
      .sort((a, b) => VOTIVE_TIER_ORDER.indexOf(b.tier) - VOTIVE_TIER_ORDER.indexOf(a.tier));
    const have = cards.filter((def) => journal.codex[def.id]).length;
    const chips = cards
      .map((def) => {
        const known = !!journal.codex[def.id];
        const label = known ? votiveName(def.id) : t('hudChrome.pactCodex.unknown');
        return (
          `<span class="codex-pact${known ? ` vt-chip-${def.tier}` : ' unknown'}" data-codex="${esc(def.id)}"` +
          ` role="listitem" tabindex="0" aria-label="${esc(`${votiveTierLabel(def.tier)} ${label}`)}">` +
          `${votiveTierBadge(def.tier, votiveTierLabel(def.tier))}${known ? esc(label) : '?'}</span>`
        );
      })
      .join('');
    return (
      `<div class="codex-vow">${esc(vowLabel(vow))} <span class="quest-muted">${esc(`${num(have)}/${num(cards.length)}`)}</span></div>` +
      `<div class="codex-pacts" role="list">${chips}</div>`
    );
  }).join('');
  const combos = PACT_COMBOS.map((combo) => {
    const known = journal.combos.includes(combo.id);
    const label = known ? comboName(combo.id) : t('hudChrome.pactCodex.unknown');
    return (
      `<span class="codex-pact codex-combo${known ? '' : ' unknown'}" data-codex="${esc(combo.id)}"` +
      ` role="listitem" tabindex="0" aria-label="${esc(label)}">${known ? esc(label) : '?'}</span>`
    );
  }).join('');
  return (
    '<div class="codex">' +
    `<div class="codex-progress">${esc(t('hudChrome.pactCodex.combos', { count: num(journal.combos.length), total: num(PACT_COMBOS.length) }))}</div>` +
    `<div class="codex-pacts" role="list">${combos}</div>` +
    `<div class="codex-progress">${esc(t('hudChrome.pactCodex.progress', { count: num(found), total: num(all.length) }))}</div>` +
    `${vows}</div>`
  );
}
