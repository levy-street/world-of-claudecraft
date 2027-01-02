// The ranked-rift boss names (src/ui/rift_boss_alias_name.ts): a mob reads as its
// localized rift alias exactly when its live name IS that alias, from either world's
// entity shape, and every other mob (the Buried Hoard vault boss keeps the template
// name) falls through to the template name as before.

import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { RIFT_BOSS_ALIASES } from '../src/sim/content/rift/rift_boss_aliases';
import { MOBS } from '../src/sim/data';
import { entityDisplayName } from '../src/ui/entity_display_core';
import { ensureLocaleLoaded, setLanguage, t } from '../src/ui/i18n';
import {
  riftBossAliasDisplayName,
  riftBossAliasNameFor,
  riftBossAliasNameFromSource,
} from '../src/ui/rift_boss_alias_name';
import { localizeAuthoredYellSpeakerName, localizeSimText } from '../src/ui/sim_i18n';

const TEMPLATES = Object.keys(RIFT_BOSS_ALIASES) as (keyof typeof RIFT_BOSS_ALIASES)[];

/** An offline Sim entity: a full Entity-like record the sim spawned. */
function simLikeMob(templateId: string, name: string) {
  return {
    id: 4242,
    kind: 'mob' as const,
    templateId,
    name,
    level: 60,
    hp: 1000,
    maxHp: 1000,
    auras: [],
    dead: false,
    ownerId: null,
  };
}

/** A ClientWorld mirror entity: the wire-applied shape (no owner field on wild mobs). */
function clientLikeMob(templateId: string, name: string) {
  return { id: 77, kind: 'mob' as const, templateId, name, level: 60, hp: 1, maxHp: 1, auras: [] };
}

afterEach(() => setLanguage('en'));

describe('rift boss alias names', () => {
  it('every alias has a catalog row whose English is the sim alias, byte for byte', () => {
    for (const id of TEMPLATES) {
      expect(t(`worldContent.riftBossAliases.${id}` as never)).toBe(RIFT_BOSS_ALIASES[id]);
    }
  });

  it('every aliased template is a real mob whose template name differs from its alias', () => {
    for (const id of TEMPLATES) {
      const tpl = MOBS[id];
      expect(tpl, id).toBeDefined();
      expect(tpl.name).not.toBe(RIFT_BOSS_ALIASES[id]);
    }
  });

  it('the same answer from a Sim-like and a ClientWorld-like entity', () => {
    for (const id of TEMPLATES) {
      const alias = RIFT_BOSS_ALIASES[id];
      expect(riftBossAliasDisplayName(simLikeMob(id, alias))).toBe(alias);
      expect(riftBossAliasDisplayName(clientLikeMob(id, alias))).toBe(alias);
      expect(entityDisplayName(simLikeMob(id, alias) as never)).toBe(alias);
      expect(entityDisplayName(clientLikeMob(id, alias) as never)).toBe(alias);
    }
  });

  it('the vault boss (template name) is not renamed, and keeps its template name', () => {
    for (const id of TEMPLATES) {
      const vaultName = MOBS[id].name;
      expect(riftBossAliasDisplayName(simLikeMob(id, vaultName))).toBeNull();
      expect(riftBossAliasDisplayName(clientLikeMob(id, vaultName))).toBeNull();
      expect(entityDisplayName(clientLikeMob(id, vaultName) as never)).not.toBe(
        RIFT_BOSS_ALIASES[id],
      );
    }
  });

  it('only mobs: a player or npc that happens to carry the alias string is never renamed', () => {
    const [id] = TEMPLATES;
    const alias = RIFT_BOSS_ALIASES[id];
    expect(riftBossAliasDisplayName({ kind: 'player', templateId: id, name: alias })).toBeNull();
    expect(riftBossAliasDisplayName({ kind: 'npc', templateId: id, name: alias })).toBeNull();
  });

  it('the alias never crosses templates, and an unknown template is null', () => {
    const [a, b] = TEMPLATES;
    expect(riftBossAliasNameFor(a, RIFT_BOSS_ALIASES[b])).toBeNull();
    expect(riftBossAliasNameFor('not_a_rift_boss', RIFT_BOSS_ALIASES[a])).toBeNull();
  });

  it('reverses an English alias from a combat or yell source name', () => {
    for (const id of TEMPLATES) {
      expect(riftBossAliasNameFromSource(RIFT_BOSS_ALIASES[id])).toBe(RIFT_BOSS_ALIASES[id]);
    }
    expect(riftBossAliasNameFromSource('Some Wolf')).toBeNull();
  });

  describe('localized', () => {
    beforeAll(async () => {
      await ensureLocaleLoaded('zh_CN');
    });

    it('renders the locale fill for every alias, not English', () => {
      setLanguage('zh_CN');
      for (const id of TEMPLATES) {
        const alias = RIFT_BOSS_ALIASES[id];
        const localized = riftBossAliasDisplayName(clientLikeMob(id, alias));
        expect(localized).toBe(t(`worldContent.riftBossAliases.${id}` as never));
        expect(localized).not.toBe(alias);
      }
    });

    it('a yell speaker and a log line naming the alias localize through the shared matchers', () => {
      setLanguage('zh_CN');
      const alias = RIFT_BOSS_ALIASES.rift_boss_tide;
      const want = t('worldContent.riftBossAliases.rift_boss_tide');
      expect(localizeAuthoredYellSpeakerName(alias, 'mob', 'rift_boss_tide')).toBe(want);
      // Without a template id (a speaker the event did not stamp) the reverse map finds it.
      expect(localizeAuthoredYellSpeakerName(alias, 'mob')).toBe(want);
      // The vault boss yelling under its template name keeps the template's name.
      expect(
        localizeAuthoredYellSpeakerName(MOBS.rift_boss_tide.name, 'mob', 'rift_boss_tide'),
      ).not.toBe(want);
      // A kit log line the client matcher re-localizes whole.
      expect(localizeSimText('The rift feeds its master. Rift Fury grows!')).toBe(
        t('sim.rift.kit.log.softEnrage'),
      );
    });
  });
});
