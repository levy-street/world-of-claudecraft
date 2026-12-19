// The spoiler needles for a hidden deed: the prose that would reveal it if it
// reached a public surface (the wiki, its search corpus, or a module the
// guide entry reaches). Shared by tests/guide.test.ts and
// tests/guide_search.test.ts so the two guards cannot drift apart.
import { DEEDS } from '../../src/sim/content/deeds';
import type { DeedDef } from '../../src/sim/types';

/** Single common words that are a hidden deed's name or title AND already
 *  ordinary public text, so a substring match finds them without any leak.
 *  The lifetime-XP rungs past 1,000,000 are hidden in place: "Mythic" and
 *  "Eternal" are also the shared game.milestone.* labels those deed titles
 *  render through (and "Mythic" a Discord prestige tier), and "Eternal" sits
 *  inside the public Reliquary deed "Eternal Spoils". The deed's id and desc
 *  stay full needles, so its existence and criteria are still guarded. Every
 *  entry must be the name or title of a live hidden deed (pinned below in
 *  each consuming test), so this list cannot quietly grow into a bypass. */
export const PUBLIC_WORD_PROSE: ReadonlySet<string> = new Set(['Mythic', 'Eternal', 'Titan']);

export function hiddenDeedProse(d: DeedDef): string[] {
  const prose = [d.name, d.desc, ...(d.reward?.kind === 'title' ? [d.reward.text] : [])];
  return prose.filter((needle) => !PUBLIC_WORD_PROSE.has(needle));
}

/** Each exempt word is the name or title of a live hidden deed. */
export function publicWordProseIsAnchored(): boolean {
  const hiddenWords = new Set(
    Object.values(DEEDS)
      .filter((d) => d.hidden)
      .flatMap((d) => [d.name, ...(d.reward?.kind === 'title' ? [d.reward.text] : [])]),
  );
  return [...PUBLIC_WORD_PROSE].every((w) => hiddenWords.has(w));
}
