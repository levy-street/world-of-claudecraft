// Client re-localization of the rift boss lines the sim words in English
// (src/sim/rift/boss_announcement.ts, plus the floor detail in upgrader_draft.ts):
// the descent synopsis on entry, the floor detail, and the boss floor's description.
// The runs log joins the synopsis and a second sentence into one line, so a matched
// synopsis hands its tail back through this module.
//
// All or nothing: a line with any part this module does not know (an authored
// upgrade's own prose) returns null and stays exactly as sent.

import { RIFT_ABILITY_LABELS } from '../sim/content/rift/monster_index';
import { formatList, formatNumber, type TranslationKey, t } from './i18n';
import { localizeRiftThemeName } from './rift_text_i18n';

/** Families a rift's final boss can belong to. */
const LINEAGES: Readonly<Record<string, TranslationKey>> = {
  undead: 'sim.rift.announce.lineage.undead',
  demon: 'sim.rift.announce.lineage.demon',
  spider: 'sim.rift.announce.lineage.spider',
  ogre: 'sim.rift.announce.lineage.ogre',
  humanoid: 'sim.rift.announce.lineage.humanoid',
  dragonkin: 'sim.rift.announce.lineage.dragonkin',
  mudfin: 'sim.rift.announce.lineage.mudfin',
};

/** Template abilities a rift's final boss can still announce, by English phrase. */
const ABILITIES: ReadonlyMap<string, TranslationKey> = new Map([
  [RIFT_ABILITY_LABELS.aoePulse, 'sim.rift.announce.ability.aoePulse'],
  [RIFT_ABILITY_LABELS.bigCast, 'sim.rift.announce.ability.bigCast'],
  [RIFT_ABILITY_LABELS.summonAdds, 'sim.rift.announce.ability.summonAdds'],
  [RIFT_ABILITY_LABELS.enrage, 'sim.rift.announce.ability.enrage'],
  [RIFT_ABILITY_LABELS.rampage, 'sim.rift.announce.ability.rampage'],
  [RIFT_ABILITY_LABELS.cinder, 'sim.rift.announce.ability.cinder'],
  [RIFT_ABILITY_LABELS.ensnare, 'sim.rift.announce.ability.ensnare'],
  [RIFT_ABILITY_LABELS.cleave, 'sim.rift.announce.ability.cleave'],
  [RIFT_ABILITY_LABELS.soulrot, 'sim.rift.announce.ability.soulrot'],
  [RIFT_ABILITY_LABELS.stomp, 'sim.rift.announce.ability.stomp'],
  [RIFT_ABILITY_LABELS.knockback, 'sim.rift.announce.ability.knockback'],
]);

/**
 * Localize a rift boss line, or null when it is not one. The two name resolvers come
 * from the shared matcher (sim_i18n.ts): `mobName` returns its input when unknown,
 * `mechanicName` returns null.
 */
export function localizeRiftAnnouncement(
  text: string,
  mobName: (name: string) => string,
  mechanicName: (name: string) => string | null,
): string | null {
  let m = /^A (\d+)-stage descent whose environments converge on ([^.]+)\.(?: (.+))?$/.exec(text);
  if (m) {
    const head = t('sim.rift.announce.synopsis', {
      count: formatNumber(Number(m[1])),
      name: mobName(m[2]),
    });
    if (m[3] === undefined) return head;
    const tail = localizeRiftAnnouncement(m[3], mobName, mechanicName);
    return tail === null ? null : `${head} ${tail}`;
  }
  m = /^(.+) architecture carries scars from the neighboring floor\.$/.exec(text);
  if (m) {
    const theme = localizeRiftThemeName(m[1]);
    return theme === null ? null : t('sim.rift.announce.scars', { theme });
  }
  m =
    /^([^.]+) is a boss shaped by unstable Rift energy, drawn from the (\w+) lineage\. The climax brings (.+)\.$/.exec(
      text,
    );
  if (!m) return null;
  const lineage = Object.hasOwn(LINEAGES, m[2]) ? LINEAGES[m[2]] : null;
  if (!lineage) return null;
  const mechanics: string[] = [];
  for (const phrase of m[3].split(/, and |, | and /)) {
    const key = ABILITIES.get(phrase);
    const localized = key ? t(key) : mechanicName(phrase);
    if (localized === null) return null;
    mechanics.push(localized);
  }
  return t('sim.rift.announce.concept', {
    name: mobName(m[1]),
    lineage: t(lineage),
    mechanics: formatList(mechanics),
  });
}
