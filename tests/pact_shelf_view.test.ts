// The Reliquary's Descent tab (src/ui/hud/delve/pact_shelf_view.ts): every found Pact and
// combo spelled out, nothing unfound named, and none of it counted as a relic.

import { beforeEach, describe, expect, it } from 'vitest';
import { PACT_COMBOS } from '../src/sim/content/delves/descent_extras';
import { DELVE_VOTIVE_IDS } from '../src/sim/content/delves/votives';
import { RELIQUARY_PAGES } from '../src/sim/content/reliquary';
import {
  pactShelfCount,
  pactShelfDigest,
  pactShelfHtml,
} from '../src/ui/hud/delve/pact_shelf_view';
import { setLanguage } from '../src/ui/i18n';

const JOURNAL = {
  codex: {
    vot_wickstorm: [4, 1, 36],
    vot_warded_vigil: [2, 0, 12],
  } as Record<string, readonly [number, number, number]>,
  combos: [PACT_COMBOS[0].id],
};

describe('the Reliquary Descent tab', () => {
  beforeEach(() => setLanguage('en'));

  it('shows each found Pact with what it does and how far it has gone', () => {
    const { html, shown } = pactShelfHtml(JOURNAL, '', 'en');
    expect(shown).toBe(3);
    for (const text of ['Wickstorm', 'Eye of the Storm', 'Deepest floor: 36', 'Warded Vigil']) {
      expect(html).toContain(text);
    }
    expect(html).toContain(`Pacts found: 2 of ${DELVE_VOTIVE_IDS.length}`);
  });

  it('names nothing the player has not found', () => {
    const { html } = pactShelfHtml(JOURNAL, '', 'en');
    expect(html).not.toContain('Pyre Heart');
    expect(html).not.toContain('Crown of Cinders');
  });

  it('narrows with the search, and says when nothing matches or nothing is found', () => {
    expect(pactShelfHtml(JOURNAL, 'warded', 'en').shown).toBe(1);
    expect(pactShelfHtml(JOURNAL, 'zzz', 'en').html).toContain('matches your search');
    expect(pactShelfHtml(undefined, '', 'en').html).toContain('No Pact yet');
    expect(pactShelfCount(undefined).owned).toBe(0);
  });

  it('repaints when a tally moves, and holds no relic', () => {
    const more = { ...JOURNAL, codex: { ...JOURNAL.codex, vot_warded_vigil: [3, 0, 12] as const } };
    expect(pactShelfDigest(more)).not.toBe(pactShelfDigest(JOURNAL));
    expect(pactShelfDigest({ ...JOURNAL })).toBe(pactShelfDigest(JOURNAL));
    expect(JSON.stringify(RELIQUARY_PAGES)).not.toContain('vot_');
  });
});
