// The ranked-rift boss names, localized.
//
// The eight procedural rift boss templates run two fights: the Buried Hoard vaults, where a
// boss keeps its template name, and the ranked rifts, where rift/runs.ts stamps an alias
// (src/sim/content/rift/rift_boss_aliases.ts, the ONE English source) onto the spawned
// boss's `name`. The wire already carries that name to every client, so the rule needs
// nothing new from either world: a wild mob whose live name IS its template's alias is the
// ranked-rift boss and reads as the localized alias; every other mob (the vault boss
// included, whose name is the template name) is not one and returns null, so the caller
// keeps naming it by template exactly as before.
//
// Tholaris's void reflections (Mirror of the Self) ride the same rule: the sim names each
// one "Reflection of <player>" (rift_boss_kit/reflections.ts reflectionName), and it reads
// as the localized sim.rift.kit.reflectionOf with the player's name dropped in.
//
// A pure leaf (no DOM, no world): the same answer from the offline Sim's entity and the
// ClientWorld's mirrored one, pinned by tests/rift_boss_alias_name.test.ts.

import { RIFT_BOSS_ALIASES, riftBossAliasName } from '../sim/content/rift/rift_boss_aliases';
import { isRiftVoidReflection } from '../sim/content/rift/void_reflections';
import { type TranslationKey, t } from './i18n';

/** The slice of an entity the rule reads. */
export interface RiftBossAliasEntity {
  kind: string;
  templateId: string;
  name: string;
}

/** The localized ranked-rift name of this boss, or null when it is not wearing one. */
export function riftBossAliasDisplayName(entity: RiftBossAliasEntity): string | null {
  if (entity.kind !== 'mob') return null;
  return riftBossAliasNameFor(entity.templateId, entity.name);
}

/**
 * The same rule over a (template id, English name) pair, for the surfaces that carry the
 * two without an entity (a yell's speaker, a combat event's source name).
 */
export function riftBossAliasNameFor(templateId: string, name: string): string | null {
  if (isRiftVoidReflection(templateId)) return reflectionName(name);
  const alias = riftBossAliasName(templateId);
  if (alias === null || name !== alias) return null;
  return t(`worldContent.riftBossAliases.${templateId}` as TranslationKey);
}

const RIFT_BOSS_ALIAS_TEMPLATES: readonly string[] = Object.keys(RIFT_BOSS_ALIASES);

/** Reverse an English alias (a combat line's source name) to its localized form. */
export function riftBossAliasNameFromSource(name: string): string | null {
  const reflection = reflectionName(name);
  if (reflection !== null) return reflection;
  for (const templateId of RIFT_BOSS_ALIAS_TEMPLATES) {
    const localized = riftBossAliasNameFor(templateId, name);
    if (localized !== null) return localized;
  }
  return null;
}

/** The English prefix the sim names a void reflection with. */
const REFLECTION_PREFIX = 'Reflection of ';

/** "Reflection of <player>" localized, or null for any other name. */
function reflectionName(name: string): string | null {
  if (!name.startsWith(REFLECTION_PREFIX)) return null;
  const player = name.slice(REFLECTION_PREFIX.length);
  if (player.length === 0) return null;
  return t('sim.rift.kit.reflectionOf', { name: player });
}
