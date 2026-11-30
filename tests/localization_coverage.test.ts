import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { abilitiesKnownAt } from '../src/sim/content/classes';
import { DEEDS } from '../src/sim/content/deeds';
import {
  GUILD_TREND_LETTERS,
  MASTER_TIER_LETTERS,
  QUEST_LETTERS,
} from '../src/sim/content/letters';
import {
  ABILITIES,
  CLASSES,
  DELVES,
  DUNGEONS,
  ITEMS,
  MOBS,
  NPCS,
  QUESTS,
  ZONES,
} from '../src/sim/data';
import type { PlayerClass } from '../src/sim/types';
import { abilityBuffValue } from '../src/ui/ability_damage';
import {
  deedDesc,
  deedName,
  deedTitleText,
  deedTranslationManifest,
  ensureDeedLocalesLoaded,
  RETIRED_DEED_DESCRIPTION_FALLBACK_IDS,
} from '../src/ui/deed_i18n';
import {
  assertEntityTranslationsReady,
  entityTranslationFallbackLog,
  entityTranslationManifest,
  missingEntityTranslationsForGroups,
  resetEntityTranslationFallbackLog,
  tEntity,
} from '../src/ui/entity_i18n';
import {
  cs_CZ,
  da_DK,
  de_DE,
  en,
  en_CA,
  ensureLocaleLoaded,
  es,
  es_ES,
  formatDateTime,
  formatMoney,
  formatNumber,
  fr_CA,
  fr_FR,
  id_ID,
  isSupportedLanguage,
  it_IT,
  ja_JP,
  ko_KR,
  languageTag,
  nl_NL,
  pl_PL,
  pt_BR,
  ru_RU,
  type SupportedLanguage,
  setLanguage,
  supportedLanguages,
  sv_SE,
  type TranslationKey,
  t,
  tr_TR,
  vi_VN,
  zh_CN,
  zh_TW,
} from '../src/ui/i18n';
import { fr_FR as frenchSource } from '../src/ui/i18n.locales/fr_FR';
import { it_IT as italianSource } from '../src/ui/i18n.locales/it_IT';
import { nl_NL as dutchSource } from '../src/ui/i18n.locales/nl_NL';
import {
  ensureReliquaryLocalesLoaded,
  reliquaryPageName,
  reliquaryTranslationManifest,
} from '../src/ui/reliquary_i18n';
import {
  hasTalentTitleOverride,
  renderTalentManifestEntry,
  type TalentTranslationManifestEntry,
  talentTranslationManifest,
} from '../src/ui/talent_i18n';

const locales: Record<string, typeof en> = {
  es,
  es_ES,
  fr_FR,
  fr_CA,
  en_CA,
  it_IT,
  de_DE,
  zh_CN,
  zh_TW,
  ko_KR,
  ja_JP,
  pt_BR,
  ru_RU,
  cs_CZ,
  nl_NL,
  pl_PL,
  id_ID,
  tr_TR,
  sv_SE,
  vi_VN,
  da_DK,
};

// Two-tier gate (see .github/workflows/ci.yml). The release tier runs with
// I18N_RELEASE_TIER=1. Structural coverage (every key resolves non-empty,
// placeholders preserved, source scrapes) runs at the PR tier; copied-English /
// real-translation content checks run RELEASE-only, because an English-only PR or a
// sparse locale legitimately renders the English fill for an untranslated key (the
// dense resolved table fills it) - that is a `pending` row blocked at the release
// gate, not a PR failure.
const RELEASE_TIER = process.env.I18N_RELEASE_TIER === '1';

describe('i18n Localization Key Coverage', () => {
  // Lazy locale flip: non-en locales (and the deed locale tables, which ride their own
  // dynamically imported chunk) are no longer statically resident. This suite
  // setLanguage(non-en)s and reads synchronously via t()/tEntity/formatMoney/talent/deed
  // helpers, so make every supported locale resident up front - the test-harness mirror of
  // the bootstrap's await-before-paint. Each setLanguage(lang) read then resolves the
  // localized table instead of the English fallback.
  beforeAll(async () => {
    await Promise.all(
      supportedLanguages.flatMap((lang) => [
        ensureLocaleLoaded(lang),
        ensureDeedLocalesLoaded(lang),
        ensureReliquaryLocalesLoaded(lang),
      ]),
    );
  });

  // Case-sensitive on purpose: leftover markers are uppercase by convention,
  // and the case-insensitive form false-fails ordinary vocabulary in several
  // locales (Spanish and Portuguese "todo").
  const placeholderPattern = /\b(TODO|TBD|FIXME|PLACEHOLDER|TRANSLATE|LOREM)\b/;
  const shellKeys: TranslationKey[] = [
    'seo.title',
    'seo.description',
    'a11y.goHome',
    'loading.worldProgress',
    'errors.characterNameInvalid',
    'realm.onlineNow',
    'character.levelClass',
    'deleteCharacter.body',
    'classDetails.sections.startingStats',
    'mobilePreflight.title',
    'serverUnavailable.heading',
  ];
  const hudKeys: TranslationKey[] = [
    'hud.core.chatPlaceholder',
    'hud.core.xpGain',
    'hud.core.communityLinks',
    'hud.core.mobileControls',
    'hud.core.mobileMove',
    'hud.core.mobileCamera',
    'hud.core.mobileAttack',
    'hud.core.mobileTarget',
    'hud.core.mobileChat',
    'hud.core.mobileMore',
    'hud.core.mobileMoreAria',
    'hud.core.mobileSocial',
    'hud.core.mobileMenu',
    'hud.core.mobileUse',
    'hud.core.mobileMeters',
    'hud.core.mobileMap',
    'hud.core.closeMap',
    'hud.options.gameMenu',
    'hud.options.keybindHelp',
    'hud.options.unbound',
    'hud.keybinds.categories.movement',
    'hud.keybinds.actions.forward',
    'hud.meters.noCombat',
    'hud.chat.templates.guild',
    'hud.chat.context.trade',
    'hud.report.reasons.offensiveNameOrChat',
    'hud.prompts.duelRequest',
    'hud.combat.damageDoneCrit',
    'hud.system.arenaVictoryLog',
    'hud.errors.chatCooldown',
    'hud.logs.lootReceiveItem',
  ];
  const abilityKeys: TranslationKey[] = [
    'abilityUi.actionBar.attackName',
    'abilityUi.actionBar.attackTooltip',
    'abilityUi.actionBar.emptySlot',
    'abilityUi.actionBar.clearHint',
    'abilityUi.actionBar.itemInBags',
    'abilityUi.actionBar.itemNoneInBags',
    'abilityUi.cast.fishing',
    'abilityUi.spellbook.title',
    'abilityUi.spellbook.classSubtitle',
    'abilityUi.spellbook.trainableAtLevel',
    'abilityUi.spellbook.learnAtLevel',
    'abilityUi.tooltip.rank',
    'abilityUi.tooltip.cost',
    'abilityUi.tooltip.rangeWithMin',
    'abilityUi.tooltip.channeledSeconds',
    'abilityUi.tooltip.cooldownSeconds',
    'abilityUi.tooltip.requiresForm',
    'abilityUi.tooltip.requiresCombo',
    'abilityUi.tooltip.finisherDamage',
    'abilityUi.resources.mana',
  ];
  const questKeys: TranslationKey[] = [
    'questUi.tracker.title',
    'questUi.tracker.complete',
    'questUi.log.title',
    'questUi.log.summary',
    'questUi.log.emptyTitle',
    'questUi.log.emptyHint',
    'questUi.log.returnTo',
    'questUi.log.abandon',
    'questUi.dialog.accept',
    'questUi.dialog.completeQuest',
    'questUi.dialog.back',
    'questUi.dialog.availableQuestAria',
    'questUi.detail.objectives',
    'questUi.detail.rewards',
    'questUi.detail.xpReward',
    'questUi.detail.objectiveProgress',
    'questUi.logs.accepted',
    'questUi.errors.unavailable',
  ];
  const itemKeys: TranslationKey[] = [
    'itemUi.money.goldShort',
    'itemUi.money.copper',
    'itemUi.slots.mainhand',
    'itemUi.quality.rare',
    'itemUi.kind.quest',
    'itemUi.kind.tool',
    'itemUi.kind.potion',
    'itemUi.stats.attackPower',
    'itemUi.tooltip.damageSpeed',
    'itemUi.tooltip.useFood',
    'itemUi.tooltip.useFishing',
    'itemUi.tooltip.useHealingPotion',
    'itemUi.tooltip.useManaPotion',
    'itemUi.tooltip.clickUseInstant',
    'itemUi.tooltip.clickUse',
    'itemUi.tooltip.clickBuyback',
    'itemUi.tooltip.sellPrice',
    'itemUi.bags.title',
    'itemUi.bags.itemAria',
    'itemUi.equipment.levelClass',
    'itemUi.vendor.goodsTitle',
    'itemUi.vendor.buyAria',
    'itemUi.vendor.buybackTitle',
    'itemUi.vendor.buybackEmpty',
    'itemUi.vendor.buybackAria',
    'itemUi.vendor.sellQuantityTitle',
    'itemUi.vendor.sellQuantityInput',
    'itemUi.vendor.sellQuantityConfirm',
    'itemUi.vendor.sellQuantityCancel',
    'itemUi.market.title',
    'itemUi.market.sellNote',
    'itemUi.market.buyAria',
    'itemUi.logs.sellerSold',
    'itemUi.logs.boughtBackItem',
    'itemUi.errors.tooManyListings',
    'itemUi.loot.takeAll',
  ];
  const mergeKeys: TranslationKey[] = [
    'hud.options.mouseCamera',
    'hud.options.keybindHelpMouseCamera',
    'hud.markers.names.star',
    'hud.markers.names.circle',
    'hud.markers.names.diamond',
    'hud.markers.names.triangle',
    'hud.markers.names.moon',
    'hud.markers.names.square',
    'hud.markers.names.cross',
    'hud.markers.names.skull',
    'hud.markers.clear',
    'hud.markers.cancel',
    'hud.markers.markerAria',
    'hud.markers.markerSelectedAria',
    'hud.social.title',
    'hud.social.friendsTab',
    'hud.social.guildTab',
    'hud.social.ignoreTab',
    'hud.social.leaveParty',
    'hud.social.offlineEmpty',
    'hud.social.friendsEmpty',
    'hud.social.ignoreEmpty',
    'hud.social.noGuild',
    'hud.social.whisperTitle',
    'hud.social.removeFriendTitle',
    'hud.social.stopIgnoringTitle',
    'hud.social.makeGuildMasterTitle',
    'hud.social.promoteTitle',
    'hud.social.demoteTitle',
    'hud.social.removeGuildTitle',
    'hud.social.friendSearchPlaceholder',
    'hud.social.ignoreSearchPlaceholder',
    'hud.social.guildNamePlaceholder',
    'hud.social.guildInvitePlaceholder',
    'hud.social.add',
    'hud.social.ignoreAction',
    'hud.social.found',
    'hud.social.invite',
    'hud.social.disbandGuild',
    'hud.social.leaveGuild',
    'hud.social.disbandPrompt',
    'hud.social.disbandConfirm',
    'hud.social.transferPrompt',
    'hud.social.transferConfirm',
    'hud.social.selfNotice',
    'hud.social.noPlayerNamed',
    'hud.social.currentRealm',
    'hud.social.friendAdded',
    'hud.social.nowIgnoring',
    'hud.social.guildInvited',
    'hud.social.levelClass',
    'hud.social.status.online',
    'hud.social.status.offline',
    'hud.social.status.combat',
    'hud.social.status.dungeon',
    'hud.social.status.dead',
    'hud.social.statusWithZone',
    'hud.social.ranks.leader',
    'hud.social.ranks.officer',
    'hud.social.ranks.member',
    'hud.social.guildHeadOne',
    'hud.social.guildHeadMany',
    'hud.trade.title',
    'hud.trade.yourOffer',
    'hud.trade.theirOffer',
    'hud.trade.emptyMine',
    'hud.trade.emptyTheirs',
    'hud.trade.money',
    'hud.trade.copper',
    'hud.trade.hint',
    'hud.trade.accept',
    'hud.trade.waiting',
    'hud.trade.cancel',
    'hud.arena.title',
    'hud.arena.subtitle',
    'hud.arena.close',
    'hud.arena.offlineNote',
    'hud.arena.playerClassTitle',
    'hud.arena.playerLevelClassTitle',
    'hud.arena.noChallengers',
    'hud.arena.matchInProgress',
    'hud.arena.leaveQueue',
    'hud.arena.searching',
    'hud.arena.enterQueue',
    'hud.arena.queueNote',
    'hud.arena.ladderAllTime',
    'hud.arena.ladderOnline',
    'hud.arena.ratingSummary',
    'hud.arena.statusCountdown',
    'hud.arena.statusReturning',
    'hud.arena.statusFight',
    'hud.arena.vsLine',
    'hud.arena.levelClass',
  ];
  const interpolationValues: Record<string, string | number> = {
    days: 30,
    pieces: 7,
    member: 'Aldric',
    active: 3,
    area: 'Eastbrook',
    ability: 'Fireball',
    action: 'Open Chat',
    amount: 42,
    // The map hover item line (questUi.worldQuest.itemRewardWithLevels).
    itemLevel: 24,
    requiredLevel: 20,
    // The map hover faction line and standing text (questUi.worldQuest.factionLine, standingReward).
    faction: 'Rift Watch',
    // The quartermaster's Allied Hearthstone attune row (questUi.dialog.attuneHearthstone).
    hub: 'Wyrmwatch (The Automatons)',
    answered: 6,
    // The elixir use line's granted-buff name (itemUi.tooltip.useElixirAura).
    aura: 'Might of the Boar',
    base: 14,
    rested: 18,
    buyer: 'Mira',
    seller: 'Bramblefoot',
    channel: 'World',
    classes: 'Warrior, Mage',
    candy: 'berry crystal',
    cell: 4,
    cleared: '12 tiles cleared',
    column: 2,
    className: 'Mage',
    command: '/dance',
    completed: 12,
    completion: 'Arcane Calligraphy complete.',
    connectors: 'north and east',
    count: 5,
    row: 3,
    rotation: '90 degrees',
    cost: 30,
    current: 120,
    cut: 5,
    // Resolved Dawnreaver damage details, including the active Ascension splash.
    damage: '116 to 146',
    radius: 6,
    cap: 5,
    weaponPercent: 336,
    verdictSingleDamage: '540 to 630',
    verdictAreaDamage: '225 to 270',
    verdictAreaRadius: 8,
    verdictAreaCap: 5,
    delta: '+13',
    detail: 'The ritual is complete.',
    reach: 'Crystals reached: 4',
    title: 'Perfect alignment',
    direction: 'north',
    distance: 'near',
    dps: '7.4',
    // The third leg of a W-L-D record (hud.arena.ratingSummary), beside
    // `wins` and `losses` below.
    draws: 2,
    duration: '15s',
    // The per-unit ask beside a stack's total (itemUi.market.buyConfirmBodyStack);
    // a money string like `money` above, not a bare number.
    each: '4 silver',
    form: 'Bear',
    fps: 60,
    guild: 'Night Watch',
    index: 2,
    id: 'fine_example_ore',
    interactKey: 'F',
    moveKeys: 'W/A/S/D',
    questKey: 'L',
    item: 'Rough Bracers',
    // The casket contents list (questUi.logs.clueCasketOpened): a formatted
    // item-name list, not a count.
    items: 'Heroic Mark and Rough Bracers',
    key: 'K',
    // The death recap's slayer (hud.system.deathRecapKiller[Ability]): a mob
    // or player display name spliced verbatim. One sample only, the base and
    // this branch each added the same key independently.
    killer: 'Mira',
    kind: 'Weapon',
    slots: 14,
    label: 'Wolf',
    level: 10,
    listings: 3,
    losses: 4,
    loser: 'Mira',
    marker: 'Skull',
    markers: 'Available quest: north, near.',
    max: 25,
    message: 'Meet at the inn',
    min: 16,
    minimum: 18,
    // World-quest workshop, horde and flight readouts use these values.
    barrier: 100,
    shadows: 7,
    floor: 35,
    maximum: 90,
    gold: 52,
    kills: 20,
    mistakes: 1,
    next: 'Water',
    penalty: 2,
    silver: 68,
    step: 1,
    steps: 3,
    upgrade: 'Rapid fire',
    weapon: 'Crossbow',
    // The elixir use line's buff duration in whole minutes (itemUi.tooltip.useElixir*).
    minutes: 10,
    // The treasure map a log line names (questUi.logs.treasureMap*).
    map: 'Inked Treasure Map',
    money: '12 copper',
    moves: '3 moves remaining',
    name: 'Aki',
    needed: 400,
    perCombo: 7,
    percent: 30,
    pct: '85%',
    position: 3,
    power: 'powered',
    price: '1g 20s',
    proceeds: '95s',
    progress: '3 / 5',
    quality: 'Rare',
    quest: 'A Trade for Every Hand',
    reward: '12 copper',
    rating: 1513,
    range: 30,
    rank: 2,
    round: 2,
    rings: 20,
    rate: '12.5k/s',
    realm: 'Eastbrook',
    requirement: 'Requires Mining 40',
    resource: 'Mana',
    result: 'Gold: 96/100.',
    score: 96,
    seconds: 7,
    servings: 10,
    shown: 120,
    slot: 5,
    source: 'Wolf',
    speed: 2.4,
    stat: 'Strength',
    status: 'Complete',
    summary: '30 Mana / Instant',
    shape: 'Square',
    instruction: 'Follow the glowing corners',
    tab: 'Damage',
    target: 'Wolf',
    tile: 4,
    time: '2 days',
    view: 'Current',
    wins: 9,
    winner: 'Rook',
    total: 125,
    units: 30,
    used: 2,
    value: 9,
    xp: 450,
    zone: 'Northshire',
    // The hourly skill event bar (hud.skillEvent.*): the verb tooltips' live
    // rule numbers, the Common Hand's health shares, and a scoring event's
    // goal and leader count. Formatted numbers in play, sampled as plain ones.
    best: 3,
    boltCd: 4,
    bounces: 3,
    braceCd: 10,
    braceWindow: 1.5,
    chant: 3,
    dash: 8,
    dashCd: 9,
    direct: 20,
    feintCd: 6,
    goal: 5,
    heal: 10,
    hush: 4,
    hushCd: 15,
    open: 1.2,
    passive: 2.5,
    pebble: 12,
    pebbleCd: 14,
    perfect: 0.25,
    periodic: 0.05,
    reveal: 2,
    severCd: 8,
    severWindup: 0.6,
    shield: 30,
    shove: 5,
    shoveCd: 12,
    sidestepCd: 7,
    silence: 3.5,
    stagger: 1.75,
    sweepRange: 6.5,
    windup: 0.4,
  };

  function verifyKeys(base: Record<string, unknown>, target: Record<string, unknown>, path = '') {
    for (const key in base) {
      const currentPath = path ? `${path}.${key}` : key;
      expect(target).toHaveProperty(key);
      const baseValue = base[key];
      const targetValue = target[key];
      if (typeof baseValue === 'object' && baseValue !== null) {
        expect(typeof target[key]).toBe('object');
        verifyKeys(
          baseValue as Record<string, unknown>,
          targetValue as Record<string, unknown>,
          currentPath,
        );
      } else {
        expect(typeof targetValue).toBe('string');
        const text = targetValue as string;
        expect(text.trim().length, `${currentPath} should not be empty`).toBeGreaterThan(0);
        expect(text, `${currentPath} should not contain placeholder markers`).not.toMatch(
          placeholderPattern,
        );
      }
    }
  }

  function nestedString(target: Record<string, unknown>, key: string): string {
    let node: unknown = target;
    for (const segment of key.split('.')) {
      if (typeof node !== 'object' || node === null || !(segment in node)) return '';
      node = (node as Record<string, unknown>)[segment];
    }
    return typeof node === 'string' ? node : '';
  }

  function flattenStrings(
    base: Record<string, unknown>,
    path = '',
  ): { key: TranslationKey; value: string }[] {
    const entries: { key: TranslationKey; value: string }[] = [];
    for (const [key, value] of Object.entries(base)) {
      const currentPath = path ? `${path}.${key}` : key;
      if (typeof value === 'string') {
        entries.push({ key: currentPath as TranslationKey, value });
      } else if (typeof value === 'object' && value !== null) {
        entries.push(...flattenStrings(value as Record<string, unknown>, currentPath));
      }
    }
    return entries;
  }

  function placeholders(value: string): string[] {
    return [...value.matchAll(/\{([A-Za-z][A-Za-z0-9]*)\}/g)].map((match) => match[1]).sort();
  }

  function entityCount(kind: string, field: string): number {
    return entityTranslationManifest().filter(
      (entry) => entry.kind === kind && entry.field === field,
    ).length;
  }

  type EntityManifestEntry = ReturnType<typeof entityTranslationManifest>[number];
  type EntityRequest = Parameters<typeof tEntity>[0];

  function classAbilityRequest(entry: EntityManifestEntry): EntityRequest {
    if (entry.kind === 'class') {
      return {
        kind: 'class',
        id: entry.id as PlayerClass,
        field: entry.field as 'name' | 'description',
      };
    }
    if (entry.kind === 'ability') {
      return {
        kind: 'ability',
        id: entry.id,
        field: entry.field as 'name' | 'description',
        values: { damage: '11-14', overTime: '57', buff: '35', duration: '12' },
      };
    }
    throw new Error(`Unexpected entity kind: ${entry.kind}`);
  }

  function itemRequest(entry: EntityManifestEntry): EntityRequest {
    if (entry.kind === 'item') {
      return { kind: 'item', id: entry.id, field: 'name' };
    }
    throw new Error(`Unexpected entity kind: ${entry.kind}`);
  }

  function parseIndexedEntry(id: string, segment: string): { ownerId: string; index: number } {
    const marker = `.${segment}.`;
    const markerIndex = id.lastIndexOf(marker);
    if (markerIndex < 0) throw new Error(`Malformed indexed entity id: ${id}`);
    const ownerId = id.slice(0, markerIndex);
    const index = Number(id.slice(markerIndex + marker.length));
    if (!Number.isInteger(index)) throw new Error(`Malformed indexed entity index: ${id}`);
    return { ownerId, index };
  }

  function worldRequest(entry: EntityManifestEntry): EntityRequest {
    if (entry.kind === 'mob') return { kind: 'mob', id: entry.id, field: 'name' };
    if (entry.kind === 'npc') {
      return {
        kind: 'npc',
        id: entry.id,
        field: entry.field as 'name' | 'title' | 'greeting',
        values: { className: 'Mage', classNameLower: 'mage', playerName: 'Mira' },
      };
    }
    if (entry.kind === 'quest') {
      return {
        kind: 'quest',
        id: entry.id,
        field: entry.field as 'title' | 'text' | 'completion',
        values: { playerName: 'Mira' },
      };
    }
    if (entry.kind === 'questObjective') {
      const { ownerId, index } = parseIndexedEntry(entry.id, 'objectives');
      return { kind: 'questObjective', questId: ownerId, objectiveIndex: index, field: 'label' };
    }
    if (entry.kind === 'zone') {
      return { kind: 'zone', id: entry.id, field: entry.field as 'name' | 'welcome' };
    }
    if (entry.kind === 'zonePoi') {
      const { ownerId, index } = parseIndexedEntry(entry.id, 'pois');
      return { kind: 'zonePoi', zoneId: ownerId, poiIndex: index, field: 'label' };
    }
    if (entry.kind === 'dungeon') {
      return {
        kind: 'dungeon',
        id: entry.id,
        field: entry.field as 'name' | 'enterText' | 'leaveText',
      };
    }
    if (entry.kind === 'delve') {
      return {
        kind: 'delve',
        id: entry.id,
        field: entry.field as 'name' | 'enterText' | 'leaveText',
      };
    }
    if (entry.kind === 'letter') {
      return {
        kind: 'letter',
        id: entry.id,
        field: entry.field as 'sender' | 'subject' | 'body',
      };
    }
    throw new Error(`Unexpected entity kind: ${entry.kind}`);
  }

  function sourceFilesUnder(relativeDir: string): string[] {
    const root = path.resolve(process.cwd(), relativeDir);
    if (!fs.existsSync(root)) return [];
    const files: string[] = [];
    for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
      const entryPath = path.join(root, entry.name);
      if (entry.isDirectory())
        files.push(...sourceFilesUnder(path.relative(process.cwd(), entryPath)));
      else if (/\.(ts|tsx|js|mjs)$/.test(entry.name)) files.push(entryPath);
    }
    return files;
  }

  function questNarrativeSkeleton(value: string): string {
    return value
      .replace(/"[^"]*"|'[^']*'|“[^”]*”|「[^」]*」/g, '<title>')
      .replace(/\b\d+\b/g, '<count>')
      .split(/[.!?。！？:：]/)[0]
      .toLowerCase()
      .replace(/\{playername\}/g, '<player>')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function copiedEnglishComparable(value: string): string {
    return value
      .normalize('NFKC')
      .replace(/\u2014/g, '-')
      .replace(/[“”]/g, '"')
      .replace(/[‘’]/g, "'")
      .replace(/\$N/g, 'Mira')
      .replace(/\$C/g, 'Mage')
      .replace(/\{playerName\}/g, 'Mira')
      .replace(/\{className\}/g, 'Mage')
      .replace(/\{classNameLower\}/g, 'mage')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  for (const [code, locale] of Object.entries(locales)) {
    it(`should have 100% key match and non-empty translations for locale: ${code}`, () => {
      verifyKeys(en, locale);
    });
  }

  it('should resolve nested keys accurately using t() helper', () => {
    setLanguage('en');
    expect(t('nav.home')).toBe('Home');
    expect(t('auth.usernamePlaceholder')).toBe('Enter username');
    expect(t('loading.worldProgress', { done: 3, total: 9 })).toBe('Loading world... 3/9');

    setLanguage('es');
    expect(t('nav.home')).toBe('Inicio');
    expect(t('auth.usernamePlaceholder')).toBe('Introduce tu usuario');
    expect(t('character.levelClass', { level: 7, className: 'Maga' })).toBe('Nivel 7 Maga');

    setLanguage('en');
  });

  it('interpolates {playerName} into the delve board greeting in every locale', () => {
    // Regression for the Brother Halven greeting that once rendered a literal
    // {playerName}: guards both the call-site value-pass and the token's
    // cross-locale parity (a translator dropping the token is caught here too).
    for (const lang of supportedLanguages) {
      setLanguage(lang);
      const greeting = t('delveUi.npc.halven.greeting', { playerName: 'Mira' });
      expect(greeting, `${lang} greeting`).not.toContain('{playerName}');
      expect(greeting, `${lang} greeting`).toContain('Mira');
    }
    setLanguage('en');
  });

  it('should expose typed locale utilities for shell metadata and formatting', () => {
    expect(supportedLanguages).toEqual([
      'en',
      'es',
      'es_ES',
      'fr_FR',
      'fr_CA',
      'en_CA',
      'it_IT',
      'de_DE',
      'zh_CN',
      'zh_TW',
      'ko_KR',
      'ja_JP',
      'pt_BR',
      'ru_RU',
      'cs_CZ',
      'nl_NL',
      'pl_PL',
      'id_ID',
      'tr_TR',
      'sv_SE',
      'vi_VN',
      'da_DK',
    ]);
    expect(isSupportedLanguage('de_DE')).toBe(true);
    expect(isSupportedLanguage('de-DE')).toBe(false);
    expect(languageTag('fr_CA')).toBe('fr-CA');
    expect(formatNumber(1234.5, { maximumFractionDigits: 1 }, 'de_DE')).toBe('1.234,5');
    expect(
      formatDateTime(
        new Date(Date.UTC(2026, 5, 14, 12)),
        { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'UTC' },
        'en',
      ),
    ).toBe('06/14/2026');
  });

  it('should keep technical transport errors out of localized user-facing dictionaries', () => {
    for (const locale of [en, ...Object.values(locales)]) {
      expect(locale.errors.api).not.toHaveProperty('requestFailed');
    }
  });

  it('should include public shell keys in every locale', () => {
    for (const key of shellKeys) {
      for (const lang of supportedLanguages) {
        setLanguage(lang);
        expect(t(key), `${lang}.${key}`).not.toBe(key);
        expect(t(key).trim().length, `${lang}.${key}`).toBeGreaterThan(0);
      }
    }
    setLanguage('en');
  });

  it('should include HUD, chat, and combat keys in every locale', () => {
    for (const key of hudKeys) {
      for (const lang of supportedLanguages) {
        setLanguage(lang);
        expect(t(key), `${lang}.${key}`).not.toBe(key);
        expect(t(key).trim().length, `${lang}.${key}`).toBeGreaterThan(0);
      }
    }
    setLanguage('en');
  });

  it('should include action bar, spellbook, and ability tooltip keys in every locale', () => {
    for (const key of abilityKeys) {
      for (const lang of supportedLanguages) {
        setLanguage(lang);
        expect(t(key), `${lang}.${key}`).not.toBe(key);
        expect(t(key).trim().length, `${lang}.${key}`).toBeGreaterThan(0);
      }
    }
    setLanguage('en');
  });

  it('should include quest log and dialogue keys in every locale', () => {
    for (const key of questKeys) {
      for (const lang of supportedLanguages) {
        setLanguage(lang);
        expect(t(key), `${lang}.${key}`).not.toBe(key);
        expect(t(key).trim().length, `${lang}.${key}`).toBeGreaterThan(0);
      }
    }
    setLanguage('en');
  });

  it('should include item, vendor, market, and currency keys in every locale', () => {
    for (const key of itemKeys) {
      for (const lang of supportedLanguages) {
        setLanguage(lang);
        expect(t(key), `${lang}.${key}`).not.toBe(key);
        expect(t(key).trim().length, `${lang}.${key}`).toBeGreaterThan(0);
      }
    }
    setLanguage('en');
  });

  it('should include merge UI keys in every locale', () => {
    for (const key of mergeKeys) {
      for (const lang of supportedLanguages) {
        setLanguage(lang);
        const text = t(key, interpolationValues);
        expect(text, `${lang}.${key}`).not.toBe(key);
        expect(text.trim().length, `${lang}.${key}`).toBeGreaterThan(0);
      }
    }
    setLanguage('en');
  });

  it('should enumerate entity source coverage for later translation work', () => {
    const manifest = entityTranslationManifest();
    expect(new Set(manifest.map((entry) => entry.key)).size).toBe(manifest.length);
    for (const entry of manifest) {
      expect(
        entry.source.trim().length,
        `${entry.kind}.${entry.id}.${entry.field}`,
      ).toBeGreaterThan(0);
    }

    expect(entityCount('class', 'name')).toBe(Object.keys(CLASSES).length);
    expect(entityCount('class', 'description')).toBe(Object.keys(CLASSES).length);
    expect(entityCount('ability', 'name')).toBe(Object.keys(ABILITIES).length);
    expect(entityCount('ability', 'description')).toBe(Object.keys(ABILITIES).length);
    // Heroic upgraded variants (heroicOf) have no name key: they share the base
    // item name, so they are excluded from the entity manifest.
    expect(entityCount('item', 'name')).toBe(
      Object.values(ITEMS).filter((i) => !i.heroicOf).length,
    );
    expect(entityCount('mob', 'name')).toBe(Object.keys(MOBS).length);
    expect(entityCount('npc', 'name')).toBe(Object.keys(NPCS).length);
    expect(entityCount('npc', 'title')).toBe(Object.keys(NPCS).length);
    expect(entityCount('npc', 'greeting')).toBe(Object.keys(NPCS).length);
    expect(entityCount('quest', 'title')).toBe(Object.keys(QUESTS).length);
    expect(entityCount('quest', 'text')).toBe(Object.keys(QUESTS).length);
    expect(entityCount('quest', 'completion')).toBe(Object.keys(QUESTS).length);
    expect(entityCount('questObjective', 'label')).toBe(
      Object.values(QUESTS).reduce((sum, quest) => sum + quest.objectives.length, 0),
    );
    expect(entityCount('zone', 'name')).toBe(ZONES.length);
    expect(entityCount('zone', 'welcome')).toBe(ZONES.length);
    expect(entityCount('zonePoi', 'label')).toBe(
      ZONES.reduce((sum, zone) => sum + zone.pois.length, 0),
    );
    expect(entityCount('dungeon', 'name')).toBe(Object.keys(DUNGEONS).length);
    expect(entityCount('dungeon', 'enterText')).toBe(Object.keys(DUNGEONS).length);
    expect(entityCount('dungeon', 'leaveText')).toBe(Object.keys(DUNGEONS).length);
    expect(entityCount('delve', 'name')).toBe(Object.keys(DELVES).length);
    expect(entityCount('delve', 'enterText')).toBe(Object.keys(DELVES).length);
    expect(entityCount('delve', 'leaveText')).toBe(Object.keys(DELVES).length);
  });

  it('should resolve class and ability text without canonical fallbacks', () => {
    resetEntityTranslationFallbackLog();
    setLanguage('de_DE');
    expect(tEntity({ kind: 'class', id: 'mage', field: 'name' })).toBe(t('classes.mage'));
    expect(entityTranslationFallbackLog()).toHaveLength(0);

    const ability = ABILITIES.fireball;
    const abilityName = tEntity({ kind: 'ability', id: ability.id, field: 'name' });
    const abilityDescription = tEntity({
      kind: 'ability',
      id: ability.id,
      field: 'description',
      values: { damage: '11-14' },
    });
    expect(abilityName).toBe('Feuerball');
    expect(abilityName).not.toBe(ability.name);
    expect(abilityDescription).toContain('11-14');
    expect(abilityDescription).not.toContain('$d');
    expect(abilityDescription).not.toContain('{damage}');
    expect(entityTranslationFallbackLog()).toHaveLength(0);

    const npcGreeting = tEntity({
      kind: 'npc',
      id: 'marshal_redbrook',
      field: 'greeting',
      values: { className: 'Magier', classNameLower: 'magier', playerName: 'Mira' },
    });
    expect(npcGreeting).toContain('Magier');
    expect(npcGreeting).not.toContain('$C');
    expect(entityTranslationFallbackLog()).toHaveLength(0);

    setLanguage('en');
    resetEntityTranslationFallbackLog();
  });

  it('should provide every class and ability translation in every locale', () => {
    const classAbilityEntries = entityTranslationManifest().filter(
      (entry) => entry.group === 'classAbility',
    );
    const specNoteCount = Object.values(ABILITIES).reduce(
      (count, ability) => count + Object.keys(ability.specNotes ?? {}).length,
      0,
    );
    expect(classAbilityEntries).toHaveLength(
      Object.keys(CLASSES).length * 2 + Object.keys(ABILITIES).length * 2 + specNoteCount,
    );
    const missingClassAbilities = missingEntityTranslationsForGroups(['classAbility']);
    expect(missingClassAbilities, JSON.stringify(missingClassAbilities, null, 2)).toHaveLength(0);

    for (const lang of supportedLanguages) {
      setLanguage(lang);
      resetEntityTranslationFallbackLog();
      for (const entry of classAbilityEntries) {
        const rendered = tEntity(classAbilityRequest(entry));
        expect(rendered.trim().length, `${lang}.${entry.key}`).toBeGreaterThan(0);
        expect(rendered, `${lang}.${entry.key}`).not.toBe(entry.key);
        expect(rendered, `${lang}.${entry.key}`).not.toContain('$d');
        expect(rendered, `${lang}.${entry.key}`).not.toMatch(/\{damage\}/);
        // The other tooltip placeholders ($o over-time, $b buff value, $t
        // duration) must interpolate in every locale exactly like $d.
        expect(rendered, `${lang}.${entry.key}`).not.toMatch(/\$[obt]\b/);
        expect(rendered, `${lang}.${entry.key}`).not.toMatch(/\{(overTime|buff|duration)\}/);
        if (
          lang !== 'en' &&
          lang !== 'en_CA' &&
          entry.kind === 'ability' &&
          entry.field === 'description'
        ) {
          expect(
            rendered,
            `${lang}.${entry.key} should not use English yard abbreviation`,
          ).not.toMatch(/\byd\b/i);
        }
        // Placeholder-substitution parity. The fixture feeds SENTINEL values
        // (damage '11-14', overTime '57', buff '35', duration '12'); an ability
        // whose sim SOURCE carries a macro must echo that sentinel back in every
        // locale, proving the localized string kept the interpolation token and
        // did not hardcode a number or drop it (the pre-tokenization staleness
        // this suite now guards). The check is deliberately value-agnostic: the
        // sentinel is the injected input, not the ability's real value, so a
        // second ability that legitimately shares a macro (many carry $b now)
        // never trips it. A companion hard data pin below covers the real values.
        if (entry.kind === 'ability' && entry.field === 'description') {
          const src = entry.source;
          if (src.includes('$d')) expect(rendered, `${lang}.${entry.key} $d`).toContain('11-14');
          if (src.includes('$o')) expect(rendered, `${lang}.${entry.key} $o`).toContain('57');
          if (src.includes('$b')) expect(rendered, `${lang}.${entry.key} $b`).toContain('35');
          if (src.includes('$t')) expect(rendered, `${lang}.${entry.key} $t`).toContain('12');
        }
      }
      expect(entityTranslationFallbackLog(), `${lang} fallback log`).toHaveLength(0);
    }

    // Hard data-regression pin. The sentinel check above proves the {buff} token
    // survives interpolation everywhere but is value-agnostic, so it cannot catch
    // a silent balance change. Iron Bellow is the winning Warrior's baseline
    // raid-buff ability: its $b resolves to its rank-1 attack-power percentage via
    // the same picker hud.ts feeds the token. Pinning the literal fails if the datum
    // (or the picker) changes, and rendering with it confirms the EN description
    // interpolates the real number instead of a stale hardcoded one.
    const battleShout = abilitiesKnownAt('warrior', ABILITIES.battle_shout.learnLevel).find(
      (known) => known.def.id === 'battle_shout' && known.rank === 1,
    );
    if (!battleShout) throw new Error('battle_shout rank 1 did not resolve');
    const battleShoutBuff = abilityBuffValue(battleShout);
    expect(battleShoutBuff, 'battle_shout rank-1 attack-power buff').toBe(10);
    setLanguage('en');
    const battleShoutDesc = tEntity({
      kind: 'ability',
      id: 'battle_shout',
      field: 'description',
      values: { buff: String(battleShoutBuff) },
    });
    expect(battleShoutDesc).toContain('10');
    expect(battleShoutDesc).not.toContain('{buff}');
  });

  it('should explicitly provide the native Compost cognate in French, Italian, and Dutch', () => {
    // French Canadian inherits the French source. Pin handwritten values so a
    // removed translation cannot pass through the generated English fallback.
    const key = 'entities.items.compost.name';
    expect(ITEMS.compost.name).toBe('Compost');
    for (const source of [frenchSource, italianSource, dutchSource]) {
      expect(Object.hasOwn(source, key)).toBe(true);
      expect(source[key]).toBe('Compost');
    }
  });

  it('should provide every item translation in every locale without canonical fallbacks', () => {
    const itemEntries = entityTranslationManifest().filter((entry) => entry.group === 'item');
    // Heroic upgraded variants (heroicOf) carry no name key: they share the base
    // item name (see itemDisplayName), so they are not in the manifest.
    const namedItems = Object.values(ITEMS).filter((i) => !i.heroicOf).length;
    expect(itemEntries).toHaveLength(namedItems);
    const missingItems = missingEntityTranslationsForGroups(['item']);
    expect(missingItems, JSON.stringify(missingItems, null, 2)).toHaveLength(0);

    for (const lang of supportedLanguages) {
      setLanguage(lang);
      resetEntityTranslationFallbackLog();
      for (const entry of itemEntries) {
        const rendered = tEntity(itemRequest(entry));
        expect(rendered.trim().length, `${lang}.${entry.key}`).toBeGreaterThan(0);
        expect(rendered, `${lang}.${entry.key}`).not.toBe(entry.key);
        // RELEASE-TIER ONLY: a sparse/English-only overlay renders the English fill
        // for an untranslated item name, which is legal on a PR (a `pending` row)
        // and blocked only at the release gate (matches the world-content check below).
        if (RELEASE_TIER && lang !== 'en' && lang !== 'en_CA') {
          if (
            entry.key === 'entities.items.compost.name' &&
            ['fr_FR', 'fr_CA', 'it_IT', 'nl_NL'].includes(lang)
          ) {
            expect(entry.source).toBe('Compost');
            expect(rendered).toBe('Compost');
            continue;
          }
          expect(
            rendered,
            `${lang}.${entry.key} should not copy canonical English item text`,
          ).not.toBe(entry.source);
        }
      }
      expect(entityTranslationFallbackLog(), `${lang} fallback log`).toHaveLength(0);
    }

    setLanguage('de_DE');
    resetEntityTranslationFallbackLog();
    expect(tEntity({ kind: 'item', id: 'worn_sword', field: 'name' })).toBe(
      'Abgenutztes Kurzschwert',
    );
    expect(tEntity({ kind: 'item', id: 'gravecaller_sigil', field: 'name' })).toBe(
      'Gravecallers Siegel',
    );
    expect(entityTranslationFallbackLog()).toHaveLength(0);

    setLanguage('en');
  });

  it('should track item-set names and bonus text in the entity catalog', async () => {
    const itemSetEntries = entityTranslationManifest().filter((entry) => entry.group === 'itemSet');
    // 8 raid/dungeon families with name+bonus2+bonus4+bonus6 (the lineage
    // ladder: every family shares its archetype's 2/4/6 tiers; the eighth is
    // Roots' Bramblehide, the druid-only Strength leather family), plus 3
    // leveling haste kits carrying a single 3-piece tier (name+bonus3 only),
    // the 5 WARFARE families x (name + bonus2/4/7), and the Crucible tier
    // sets x (name + bonus2/bonus4). The druid wave completed the Crucible
    // rollout, so all 29 sets are registered (the ledger in
    // tests/ignivar_loot.test.ts). The eleven crafted collections each carry
    // a name plus one two-piece bonus, not another raid four-piece tier. The
    // 27 Warfare Season 2 spec sets carry name + bonus2/bonus4.
    expect(itemSetEntries).toHaveLength(8 * 4 + 3 * 2 + 5 * 4 + 29 * 3 + 11 * 2 + 27 * 3);
    expect(missingEntityTranslationsForGroups(['itemSet'])).toHaveLength(0);

    for (const lang of ['zh_CN', 'zh_TW', 'ja_JP', 'ko_KR', 'ru_RU'] as const) {
      await ensureLocaleLoaded(lang);
      setLanguage(lang);
      resetEntityTranslationFallbackLog();
      for (const entry of itemSetEntries) {
        const rendered = tEntity({
          kind: 'itemSet',
          id: entry.id,
          field: entry.field as 'name' | 'bonus2' | 'bonus3',
        });
        expect(rendered.trim().length, `${lang}.${entry.key}`).toBeGreaterThan(0);
        expect(rendered, `${lang}.${entry.key}`).not.toBe(entry.key);
        expect(rendered, `${lang}.${entry.key}`).not.toBe(entry.source);
      }
      expect(entityTranslationFallbackLog(), `${lang} fallback log`).toHaveLength(0);
    }

    setLanguage('en');
  });

  it('should route class-detail damage ranges through localized templates', () => {
    const source = fs.readFileSync(path.resolve(process.cwd(), 'src/main.ts'), 'utf8');
    expect(source).toContain('abilityUi.tooltip.damageRange');
    expect(source).toContain('abilityUi.tooltip.finisherDamage');
    expect(source).not.toContain(' to ${primaryEffect.max}');
    expect(source).not.toContain(' plus ${primaryEffect.perCombo} per combo point');

    setLanguage('de_DE');
    expect(t('abilityUi.tooltip.damageRange', { min: '16', max: '25' })).toBe('16 bis 25');
    setLanguage('zh_CN');
    expect(t('abilityUi.tooltip.damageRange', { min: '16', max: '25' })).toBe('16 到 25');
    setLanguage('en');
  });

  it('should expose no missing entity translations across all entity groups', () => {
    const classAbilityMissing = missingEntityTranslationsForGroups(['classAbility']);
    expect(classAbilityMissing).toHaveLength(0);

    expect(missingEntityTranslationsForGroups(['classAbility', 'item'])).toHaveLength(0);
    expect(missingEntityTranslationsForGroups(['itemSet'])).toHaveLength(0);
    const missingWorld = missingEntityTranslationsForGroups(['world']);
    expect(missingWorld, JSON.stringify(missingWorld, null, 2)).toHaveLength(0);
    expect(
      missingEntityTranslationsForGroups(['classAbility', 'item', 'itemSet', 'world']),
    ).toHaveLength(0);
    expect(() => assertEntityTranslationsReady([])).not.toThrow();
    expect(() => assertEntityTranslationsReady(['classAbility'])).not.toThrow();
    expect(() => assertEntityTranslationsReady(['classAbility', 'item'])).not.toThrow();
    expect(() =>
      assertEntityTranslationsReady(['classAbility', 'item', 'itemSet', 'world']),
    ).not.toThrow();
  });

  it('should provide every world-content translation in every locale without canonical fallbacks', () => {
    const worldEntries = entityTranslationManifest().filter((entry) => entry.group === 'world');
    const expectedWorldCount =
      Object.keys(MOBS).length +
      Object.keys(NPCS).length * 3 +
      Object.keys(QUESTS).length * 3 +
      Object.values(QUESTS).reduce((sum, quest) => sum + quest.objectives.length, 0) +
      ZONES.length * 2 +
      // The optional town-done line (ZoneDef.welcomeDone) only where authored.
      ZONES.filter((zone) => zone.welcomeDone !== undefined).length +
      ZONES.reduce((sum, zone) => sum + zone.pois.length, 0) +
      Object.keys(DUNGEONS).length * 3 +
      Object.keys(DELVES).length * 3 +
      // Ravenpost authored letters: welcome + Heroic Marks reward + Wyrmfall
      // Core reward (Masterwrought phase 04; it reached the translation key set
      // at once but entity_i18n's own registry only at the phase 10 QA, which
      // is when this hand count grew from 3 to 4) + mastery reset notice + the
      // three $WOC Exchange custody letters (the release side, joined at the
      // Phase 11k QA sync: 4 + 3 = 7) + the Buried Hoards vault reward letter
      // (hoard_vault_reward: 8) + membership token delivery (9) + annual mount reward (10) + world quest reward (11)
      // + quest letters + Guild trend letters +
      // master tier letters (keyed pair -> tier), 3 fields each. Counted by
      // hand on purpose: deriving it from authoredLettersById would compare the
      // manifest with itself.
      (11 +
        Object.keys(QUEST_LETTERS).length +
        Object.keys(GUILD_TREND_LETTERS).length +
        Object.values(MASTER_TIER_LETTERS).reduce(
          (sum, tiers) => sum + Object.keys(tiers).length,
          0,
        )) *
        3;
    expect(worldEntries).toHaveLength(expectedWorldCount);

    for (const lang of supportedLanguages) {
      setLanguage(lang);
      resetEntityTranslationFallbackLog();
      for (const entry of worldEntries) {
        const rendered = tEntity(worldRequest(entry));
        expect(rendered.trim().length, `${lang}.${entry.key}`).toBeGreaterThan(0);
        expect(rendered, `${lang}.${entry.key}`).not.toBe(entry.key);
        expect(rendered, `${lang}.${entry.key}`).not.toMatch(
          /\$N|\$C|\{playerName\}|\{className\}|\{classNameLower\}/,
        );
        // RELEASE-TIER ONLY: a sparse/English-only overlay renders the English fill
        // for an untranslated quest narrative, which is legal on a PR (a `pending`
        // row) and blocked only at the release gate.
        if (
          RELEASE_TIER &&
          lang !== 'en' &&
          lang !== 'en_CA' &&
          entry.kind === 'quest' &&
          (entry.field === 'text' || entry.field === 'completion')
        ) {
          expect(
            copiedEnglishComparable(rendered),
            `${lang}.${entry.key} should not copy canonical English quest narrative`,
          ).not.toBe(copiedEnglishComparable(entry.source));
        }
      }
      expect(entityTranslationFallbackLog(), `${lang} fallback log`).toHaveLength(0);
    }

    setLanguage('de_DE');
    expect(tEntity({ kind: 'mob', id: 'forest_wolf', field: 'name' })).toBe('Waldwolf');
    expect(tEntity({ kind: 'quest', id: 'q_wolves', field: 'title' })).toBe('Wölfe vor der Tür');
    expect(tEntity({ kind: 'zone', id: 'eastbrook_vale', field: 'name' })).toBe('Eastbrook-Tal');

    setLanguage('zh_CN');
    expect(tEntity({ kind: 'quest', id: 'q_gravewyrm', field: 'title' })).toContain('科祖尔');

    setLanguage('ja_JP');
    expect(tEntity({ kind: 'dungeon', id: 'hollow_crypt', field: 'name' })).toBe('虚ろの墓所');

    setLanguage('ko_KR');
    expect(tEntity({ kind: 'mob', id: 'forest_wolf', field: 'name' })).toBe('숲늑대');
    expect(tEntity({ kind: 'zone', id: 'eastbrook_vale', field: 'name' })).toBe(
      '이스트브룩 골짜기',
    );

    setLanguage('it_IT');
    expect(tEntity({ kind: 'mob', id: 'forest_wolf', field: 'name' })).toBe('Lupo della foresta');
    expect(tEntity({ kind: 'quest', id: 'q_wolves', field: 'title' })).not.toBe(
      'Lobos a la puerta',
    );

    setLanguage('pt_BR');
    expect(tEntity({ kind: 'quest', id: 'q_wolves', field: 'title' })).toBe('Lobos à porta');
    expect(tEntity({ kind: 'quest', id: 'q_wolves', field: 'title' })).not.toBe(
      'Lobos a la puerta',
    );
    expect(entityTranslationFallbackLog()).toHaveLength(0);

    setLanguage('en');
  });

  it('keeps generated talent effect labels out of English fallback in translated locales', () => {
    const englishEffectFragments = [
      'damage-over-time damage',
      'heal-over-time healing',
      'melee haste',
      'pet damage',
      'damage redirected to pet',
    ];
    const descriptions = talentTranslationManifest().filter(
      (entry) => entry.field === 'description',
    );

    for (const lang of supportedLanguages) {
      if (lang === 'en' || lang === 'en_CA') continue;
      setLanguage(lang);
      const rendered = descriptions.map(renderTalentManifestEntry).join('\n').toLowerCase();
      for (const fragment of englishEffectFragments) {
        expect(rendered, `${lang}: copied English talent effect label ${fragment}`).not.toContain(
          fragment,
        );
      }
    }

    setLanguage('en');
  });

  it('renders the mobile Store label in every locale', () => {
    const expected: Record<SupportedLanguage, string> = {
      en: 'Store',
      en_CA: 'Store',
      es: 'Tienda',
      es_ES: 'Tienda',
      fr_FR: 'Boutique',
      fr_CA: 'Boutique',
      it_IT: 'Negozio',
      de_DE: 'Shop',
      zh_CN: '商店',
      zh_TW: '商店',
      ko_KR: '상점',
      ja_JP: 'ストア',
      pt_BR: 'Loja',
      ru_RU: 'Магазин',
      cs_CZ: 'Obchod',
      nl_NL: 'Winkel',
      pl_PL: 'Sklep',
      id_ID: 'Toko',
      tr_TR: 'Mağaza',
      sv_SE: 'Butik',
      vi_VN: 'Cửa hàng',
      da_DK: 'Butik',
    };
    for (const lang of supportedLanguages) {
      setLanguage(lang);
      expect(t('hudChrome.mobile.dailyRewards'), lang).toBe(expected[lang]);
    }
    setLanguage('en');
  });

  it('should provide talent content translations for every supported locale', () => {
    const talentEntries = talentTranslationManifest();
    expect(talentEntries.length).toBeGreaterThan(250);
    expect(
      new Set(
        talentEntries.map(
          (entry) =>
            `${entry.kind}:${entry.classId}:${entry.specId ?? 'class'}:${entry.id}:${entry.field}`,
        ),
      ).size,
    ).toBe(talentEntries.length);

    for (const lang of supportedLanguages) {
      setLanguage(lang);
      for (const entry of talentEntries) {
        const rendered = renderTalentManifestEntry(entry);
        expect(rendered.trim().length, `${lang}.${entry.id}.${entry.field}`).toBeGreaterThan(0);
        expect(rendered, `${lang}.${entry.id}.${entry.field}`).not.toMatch(placeholderPattern);
        // RELEASE-TIER ONLY (copied-English talent content): an untranslated talent
        // renders the English fill on a PR (a `pending` row), blocked at release.
        if (RELEASE_TIER && lang !== 'en' && lang !== 'en_CA' && entry.field === 'description') {
          expect(
            copiedEnglishComparable(rendered),
            `${lang}.${entry.id}.${entry.field} should not copy canonical English talent prose`,
          ).not.toBe(copiedEnglishComparable(entry.source));
        }
        // Talent NAMES must not leak English either. A name may legitimately equal
        // English only when it is a deliberate cross-language cognate recorded as an
        // explicit titleOverride (e.g. French "Riposte", Spanish "Vigor"); a name that
        // matches English WITHOUT such an override is an accidental leak (e.g. a new
        // talent whose vocabulary the translation tables do not yet cover).
        if (
          RELEASE_TIER &&
          lang !== 'en' &&
          lang !== 'en_CA' &&
          entry.field === 'name' &&
          !hasTalentTitleOverride(lang, entry.source)
        ) {
          expect(
            copiedEnglishComparable(rendered),
            `${lang}.${entry.id}.name leaks English with no explicit titleOverride`,
          ).not.toBe(copiedEnglishComparable(entry.source));
        }
      }
    }

    // RELEASE-TIER ONLY: specific real-translation spot-checks (would render the
    // English fill, not these strings, for an untranslated key on a PR).
    if (RELEASE_TIER) {
      const rowEntry = (
        optionId: string,
        field: 'name' | 'description',
      ): TalentTranslationManifestEntry => {
        const entry = talentEntries.find(
          (candidate) => candidate.id.endsWith(`.${optionId}`) && candidate.field === field,
        );
        if (!entry) throw new Error(`Missing talent manifest entry: ${optionId}.${field}`);
        return entry;
      };
      setLanguage('es');
      expect(renderTalentManifestEntry(rowEntry('war_row_double_charge', 'name'))).toContain(
        'Intervenir',
      );
      expect(
        renderTalentManifestEntry(rowEntry('war_row_blood_offering', 'description')),
      ).toContain('daño');

      setLanguage('zh_CN');
      expect(renderTalentManifestEntry(rowEntry('war_row_blood_offering', 'name'))).toContain(
        '战斗精通',
      );

      setLanguage('ko_KR');
      expect(renderTalentManifestEntry(rowEntry('war_row_second_wind', 'description'))).toContain(
        '생명력',
      );
    }

    setLanguage('en');
  });

  // Deed names and reward titles that legitimately equal English in a locale,
  // recorded as deliberate cross-language cognates (Veteran, Champion, Paragon,
  // and Gladiator are those languages' own words; Marginalia is Latin; nl keeps
  // the poker term Full House; Sergeant is the real de/nl/sv rank word, spelled
  // identically, and the rest of that honor ladder IS translated). This list IS
  // the recording mechanism: a deed
  // name or title that matches English WITHOUT a row here is an accidental
  // leak at the release gate. Dialect locales list their rendered result
  // (es_ES and fr_CA resolve through their base tables plus overrides).
  const deedCognateAllowlist: Record<string, readonly string[]> = {
    es: ['soc_market_magnate.title'],
    es_ES: ['soc_market_magnate.title'],
    fr_FR: ['prog_champion.name', 'prog_champion.title', 'dlv_lore_journal.name'],
    fr_CA: ['prog_champion.name', 'prog_champion.title', 'dlv_lore_journal.name'],
    it_IT: ['soc_market_magnate.title'],
    de_DE: [
      'pvp_honor_sergeant.name',
      'pvp_honor_sergeant.title',
      'prog_veteran.name',
      'prog_veteran.title',
      'prog_champion.name',
      'prog_champion.title',
      'prog_paragon.name',
      'prog_paragon.title',
      'pvp_arena_1v1_1900.name',
      'pvp_arena_1v1_1900.title',
    ],
    pt_BR: ['prog_paragon.name', 'prog_paragon.title'],
    nl_NL: [
      'pvp_honor_sergeant.name',
      'pvp_honor_sergeant.title',
      'dlv_lore_journal.name',
      'pvp_arena_1v1_1900.name',
      'pvp_arena_1v1_1900.title',
      'soc_full_house.name',
    ],
    pl_PL: ['dlv_lore_journal.name', 'pvp_arena_1v1_1900.name', 'pvp_arena_1v1_1900.title'],
    id_ID: [
      'prog_veteran.name',
      'prog_veteran.title',
      'pvp_arena_1v1_1900.name',
      'pvp_arena_1v1_1900.title',
    ],
    sv_SE: [
      'pvp_honor_sergeant.name',
      'pvp_honor_sergeant.title',
      'prog_veteran.name',
      'prog_veteran.title',
      'pvp_arena_1v1_1900.name',
      'pvp_arena_1v1_1900.title',
    ],
    da_DK: [
      'prog_veteran.name',
      'prog_veteran.title',
      'pvp_arena_1v1_1900.name',
      'pvp_arena_1v1_1900.title',
    ],
  };

  it('should provide deed content translations for every supported locale', () => {
    const deedEntries = deedTranslationManifest();
    // name + release-filled desc per deed, plus one title entry per title
    // deed (live count; tests/deeds_content.test.ts pins the catalog).
    const titleCount = Object.values(DEEDS).filter((d) => d.reward?.kind === 'title').length;
    expect(deedEntries.length).toBe(
      Object.keys(DEEDS).length * 2 + titleCount - RETIRED_DEED_DESCRIPTION_FALLBACK_IDS.length,
    );

    for (const lang of supportedLanguages) {
      setLanguage(lang);
      for (const entry of deedEntries) {
        const rendered =
          entry.field === 'name'
            ? deedName(entry.id)
            : entry.field === 'desc'
              ? deedDesc(entry.id)
              : deedTitleText(entry.id);
        expect(rendered.trim().length, `${lang}.${entry.id}.${entry.field}`).toBeGreaterThan(0);
        // RELEASE-TIER ONLY (copied-English deed prose): an unfilled deed desc
        // renders the authored English fallback, which is legal on a PR (the
        // English-only contributor rule) and blocked only at the release gate.
        if (RELEASE_TIER && lang !== 'en' && lang !== 'en_CA' && entry.field === 'desc') {
          expect(
            copiedEnglishComparable(rendered),
            `${lang}.${entry.id}.desc should not copy canonical English deed prose`,
          ).not.toBe(copiedEnglishComparable(entry.source));
        }
        // Deed NAMES and reward TITLES must not leak English either. A value may
        // legitimately equal English only as a deliberate cross-language cognate
        // recorded in deedCognateAllowlist above; a match WITHOUT such a row is
        // an accidental leak (e.g. a new deed the locale tables do not yet cover).
        if (
          RELEASE_TIER &&
          lang !== 'en' &&
          lang !== 'en_CA' &&
          entry.field !== 'desc' &&
          !(deedCognateAllowlist[lang] ?? []).includes(`${entry.id}.${entry.field}`)
        ) {
          expect(
            copiedEnglishComparable(rendered),
            `${lang}.${entry.id}.${entry.field} leaks English with no deedCognateAllowlist row`,
          ).not.toBe(copiedEnglishComparable(entry.source));
        }
      }
      // The five milestone titles are locked to the established game.milestone.*
      // renderings in every locale (milestones unified into deeds: one prestige
      // system, one vocabulary).
      for (const [deedId, milestoneKey] of [
        ['prog_veteran', 'game.milestone.veteran'],
        ['prog_champion', 'game.milestone.champion'],
        ['prog_paragon', 'game.milestone.paragon'],
        ['prog_mythic', 'game.milestone.mythic'],
        ['prog_eternal', 'game.milestone.eternal'],
      ] as [string, TranslationKey][]) {
        expect(deedTitleText(deedId), `${lang} ${deedId} title`).toBe(t(milestoneKey));
      }
    }

    // Real-translation spot pins (these would render the English fill if the
    // locale tables were dropped or the language wiring broke).
    setLanguage('de_DE');
    expect(deedName('prog_first_steps')).toBe('Erste Schritte');
    setLanguage('ja_JP');
    expect(deedName('prog_first_steps')).toBe('はじめの一歩');
    setLanguage('zh_CN');
    expect(deedName('prog_first_steps')).toBe('千里之行');
    setLanguage('ru_RU');
    expect(deedTitleText('prog_veteran')).toBe('Ветеран');

    setLanguage('en');
  });

  // The Reliquary page-name channel (src/ui/reliquary_i18n.ts) is the deed
  // channel's sibling: its English lives in the RELIQUARY_PAGES content table, so
  // the resolved catalog cannot cover it and the per-locale chunks must. Page
  // NAMES ship for the five non-Latin locales today (page DESCS and the Latin
  // locales are release fill), so this arm is scoped to exactly that claim and
  // runs at BOTH tiers: a page added without its five fills renders English to a
  // CJK or Cyrillic reader on the PR that adds it, not one release later.
  const reliquaryShippedLocales: SupportedLanguage[] = [
    'ja_JP',
    'ko_KR',
    'ru_RU',
    'zh_CN',
    'zh_TW',
  ];
  // The deedCognateAllowlist mechanism scoped to page names, and EMPTY on
  // purpose: every shipped value is non-Latin script today, so a page name that
  // matches its English source is an accidental leak, never a legitimate
  // cognate. A future Latin-script fill that genuinely coincides adds its row
  // here, which is the record that the coincidence was reviewed.
  const reliquaryCognateAllowlist: Record<string, readonly string[]> = {};

  it('should provide reliquary page-name translations for every shipped non-Latin locale', () => {
    const nameRows = reliquaryTranslationManifest().filter((row) => row.field === 'name');
    // Vacuity floor: an empty manifest would satisfy the loop below silently.
    expect(nameRows.length).toBeGreaterThan(0);
    try {
      for (const lang of reliquaryShippedLocales) {
        setLanguage(lang);
        for (const row of nameRows) {
          const rendered = reliquaryPageName(row.id);
          expect(rendered.trim().length, `${lang}.${row.id}.name`).toBeGreaterThan(0);
          if ((reliquaryCognateAllowlist[lang] ?? []).includes(`${row.id}.name`)) continue;
          expect(
            copiedEnglishComparable(rendered),
            `${lang}.${row.id}.name leaks English with no reliquaryCognateAllowlist row`,
          ).not.toBe(copiedEnglishComparable(row.source));
        }
      }
    } finally {
      setLanguage('en');
    }
  });

  // RELEASE-TIER ONLY: real quest-narrative content checks. A sparse /
  // English-only overlay renders the English fill for an untranslated quest (legal
  // on a PR as a `pending` row, blocked at the release gate), so the generic-template
  // and per-locale-diversity assertions are release-only.
  it.runIf(RELEASE_TIER)(
    'should use explicit quest narrative translations instead of generated templates',
    () => {
      const worldEntitySource = fs.readFileSync(
        path.resolve(process.cwd(), 'src/ui/world_entity_i18n.ts'),
        'utf8',
      );
      expect(worldEntitySource).not.toContain('questText:');
      expect(worldEntitySource).not.toContain('questCompletion:');
      expect(worldEntitySource).not.toContain('...zhCnData');
      expect(worldEntitySource).not.toMatch(
        /const zhTwData[\s\S]*\.\.\.zhCnData[\s\S]*const koData/,
      );

      const genericPatterns = [
        /^Para ".+", completa estos objetivos:/,
        /^Has completado ".+"\./,
        /^Pour ".+", accomplissez ces objectifs:/,
        /^".+" est terminé\./,
        /^Per ".+", completa questi obiettivi:/,
        /^".+" è completata\./,
        /^Für ".+" erfülle diese Ziele:/,
        /^".+" ist abgeschlossen\./,
        /^执行“.+”：完成这些目标：/,
        /^“.+”已经完成。你的援手让这片地区得以喘息。$/,
        /^執行「.+」：完成這些目標：/,
        /^「.+」已完成。你的援手讓這片地區得以喘息。$/,
        /^".+" 임무를 위해 다음 목표를 완료하십시오:/,
        /^".+" 임무를 완료했습니다。?/,
        /^「.+」では次の目標を達成してください:/,
        /^「.+」は完了しました。/,
        /^Para ".+", cumpra estes objetivos:/,
        /^".+" foi concluída\./,
        /^Для задания ".+" выполните цели:/,
        /^Задание ".+" выполнено\./,
      ];

      const questIds = Object.keys(QUESTS);
      const checkedLanguages = supportedLanguages.filter(
        (lang) => lang !== 'en' && lang !== 'en_CA',
      );

      for (const lang of checkedLanguages) {
        setLanguage(lang);
        const textSkeletons = new Set<string>();
        const completionSkeletons = new Set<string>();

        for (const questId of questIds) {
          const text = tEntity({
            kind: 'quest',
            id: questId,
            field: 'text',
            values: { playerName: 'Mira' },
          });
          const completion = tEntity({
            kind: 'quest',
            id: questId,
            field: 'completion',
            values: { playerName: 'Mira' },
          });
          for (const pattern of genericPatterns) {
            expect(text, `${lang}.${questId}.text generic narrative`).not.toMatch(pattern);
            expect(completion, `${lang}.${questId}.completion generic narrative`).not.toMatch(
              pattern,
            );
          }
          textSkeletons.add(questNarrativeSkeleton(text));
          completionSkeletons.add(questNarrativeSkeleton(completion));
        }

        expect(textSkeletons.size, `${lang} quest text skeleton diversity`).toBeGreaterThan(
          Math.floor(questIds.length * 0.8),
        );
        expect(
          completionSkeletons.size,
          `${lang} quest completion skeleton diversity`,
        ).toBeGreaterThan(Math.floor(questIds.length * 0.6));
      }

      setLanguage('en');
    },
  );

  // RELEASE-TIER ONLY: pins specific non-English quest narratives, which
  // an untranslated (English-filled) overlay would not satisfy on a PR.
  it.runIf(RELEASE_TIER)(
    'should keep representative quest narratives translated with quest-specific content',
    () => {
      const expectations: Array<
        readonly [(typeof supportedLanguages)[number], string, 'text' | 'completion', string]
      > = [
        ['es', 'q_hollow', 'completion', 'Eastbrook te debe'],
        ['fr_FR', 'q_idols', 'completion', 'La secte a commencé ici'],
        ['it_IT', 'q_bastion_door', 'completion', 'corda marcia'],
        ['de_DE', 'q_wolves', 'text', 'Nordstraße'],
        ['zh_CN', 'q_wyrm_sigils', 'text', '墓龙科祖尔'],
        ['zh_TW', 'q_gravewyrm', 'completion', '三地死者'],
        ['ko_KR', 'q_necromancers', 'completion', '십일조'],
        ['ja_JP', 'q_mistcaller', 'text', '百人'],
        ['pt_BR', 'q_drogmar', 'completion', 'comprou um inverno'],
        ['ru_RU', 'q_gravewyrm', 'text', 'полупроснувшийся Вирм'],
      ];

      for (const [lang, questId, field, expected] of expectations) {
        setLanguage(lang);
        expect(
          tEntity({ kind: 'quest', id: questId, field, values: { playerName: 'Mira' } }),
        ).toContain(expected);
      }

      setLanguage('en');
    },
  );

  // Regression: the gravewyrm-arc lore creature "the Wyrm" was once left as the raw
  // Latin word inside translated quest prose in every non-Latin-script locale, even
  // though those locales localize "wyrm" in every item/mob/dungeon name. Release-tier
  // only: a PR-tier English-filled overlay legitimately contains the English word.
  it.runIf(RELEASE_TIER)(
    "keeps non-Latin-script quest narratives free of the raw-Latin 'Wyrm'",
    () => {
      const nonLatin: Record<string, typeof en> = { zh_CN, zh_TW, ja_JP, ko_KR, ru_RU };
      const collectStrings = (node: unknown, trail: string, out: Array<[string, string]>): void => {
        if (typeof node === 'string') {
          out.push([trail, node]);
        } else if (node && typeof node === 'object') {
          for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
            collectStrings(v, trail ? `${trail}.${k}` : k, out);
          }
        }
      };
      for (const [lang, data] of Object.entries(nonLatin)) {
        const quests = (data as { entities?: { quests?: unknown } }).entities?.quests ?? {};
        const strings: Array<[string, string]> = [];
        collectStrings(quests, 'entities.quests', strings);
        for (const [where, value] of strings) {
          expect(
            /wyrm/i.test(value),
            `${lang}.${where} leaks raw-Latin "Wyrm" (should be localized): ${value}`,
          ).toBe(false);
        }
      }
    },
  );

  it('should keep Traditional Chinese world content out of Simplified-only shortcuts', () => {
    const simplifiedOnlyCharacters =
      /[颚猪网潜强盗宁无钳鱼妇贪鲁唤师执荆军风领热灵蹒垒缚仆骑挥雾维圣卫复这门进队战击个补桥吗块环声钥]/;
    const worldEntries = entityTranslationManifest().filter((entry) => entry.group === 'world');

    setLanguage('zh_TW');
    for (const entry of worldEntries) {
      const rendered = tEntity(worldRequest(entry));
      expect(rendered, `zh_TW.${entry.key}`).not.toMatch(simplifiedOnlyCharacters);
    }

    expect(t('worldContent.dungeonInstanceBusy', { name: '墓龍聖所' })).toContain('佔用');
    expect(t('worldContent.dungeonInstanceBusy', { name: '墓龍聖所' })).not.toMatch(
      simplifiedOnlyCharacters,
    );
    setLanguage('en');
  });

  it('should keep the entity resolver out of simulation and server modules', () => {
    for (const file of [...sourceFilesUnder('src/sim'), ...sourceFilesUnder('server')]) {
      const source = fs.readFileSync(file, 'utf8');
      expect(source, file).not.toMatch(/(?:from|import)\s+["'][^"']*ui\/(?:i18n|entity_i18n)["']/);
    }
  });

  it('should route rendered world-content labels through localized entity helpers', () => {
    const hudSource = fs.readFileSync(path.resolve(process.cwd(), 'src/ui/hud.ts'), 'utf8');
    expect(hudSource).toContain('zoneDisplayName');
    // The overworld #zone-label write moved into minimap_painter: hud wires
    // zoneDisplayName into the painter, and the painter writes the label through the
    // elided setText. The localization is preserved, just relocated.
    expect(hudSource).toContain('zoneDisplayName(zoneId)');
    const minimapPainterSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src/ui/minimap_painter.ts'),
      'utf8',
    );
    expect(minimapPainterSource).toContain('this.writers.setText(zoneLabelEl, this.localizeZone(');
    expect(hudSource).toContain('zonePoiLabel');
    // The dungeon party-size warning's name localization moved with the whole
    // of localizeSystemText into src/ui/system_text_i18n.ts when hud.ts hit its
    // monolith ceiling (PR #3925). The helper still renders the dungeon name,
    // just from the extracted module, the minimap_painter shape above.
    const systemTextSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src/ui/system_text_i18n.ts'),
      'utf8',
    );
    expect(systemTextSource).toContain('dungeonDisplayNameFromSource(match[1])');
    expect(hudSource).not.toContain('dungeonDisplayNameFromSource');
    expect(hudSource).not.toContain('zoneWelcomeText(');

    // The per-entity nameplate content (corpse/mob names) moved into the
    // NameplatePainter; localization is preserved, just relocated (mirrors the
    // minimap_painter zone-label move above).
    const nameplatePainterSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src/render/nameplate_painter.ts'),
      'utf8',
    );
    expect(nameplatePainterSource).toContain('objectDisplayName');
    expect(nameplatePainterSource).toContain('worldContent.corpseName');
    expect(nameplatePainterSource).not.toContain('`${e.name} (corpse)`');
  });

  it('should preserve and render every HUD interpolation placeholder in every locale', () => {
    const hudDynamicKeys = flattenStrings(en.hud, 'hud')
      .map(({ key, value }) => ({ key, expected: placeholders(value) }))
      .filter(({ expected }) => expected.length > 0);
    const allLocales: Record<string, typeof en> = { en, ...locales };

    for (const { key, expected } of hudDynamicKeys) {
      for (const [lang, locale] of Object.entries(allLocales)) {
        const template = nestedString(locale, key);
        expect(placeholders(template), `${lang}.${key} placeholders`).toEqual(expected);
        expect(isSupportedLanguage(lang)).toBe(true);
        if (!isSupportedLanguage(lang)) continue;
        setLanguage(lang);
        const rendered = t(key, interpolationValues);
        expect(rendered, `${lang}.${key} should not leave placeholders unresolved`).not.toMatch(
          /\{[A-Za-z][A-Za-z0-9]*\}/,
        );
        for (const placeholder of expected) {
          expect(rendered, `${lang}.${key} should include ${placeholder}`).toContain(
            String(interpolationValues[placeholder]),
          );
        }
      }
    }

    setLanguage('en');
  });

  it('should preserve and render every ability UI interpolation placeholder in every locale', () => {
    const abilityDynamicKeys = flattenStrings(en.abilityUi, 'abilityUi')
      .map(({ key, value }) => ({ key, expected: placeholders(value) }))
      .filter(({ expected }) => expected.length > 0);
    const allLocales: Record<string, typeof en> = { en, ...locales };

    for (const { key, expected } of abilityDynamicKeys) {
      for (const [lang, locale] of Object.entries(allLocales)) {
        const template = nestedString(locale, key);
        expect(placeholders(template), `${lang}.${key} placeholders`).toEqual(expected);
        expect(isSupportedLanguage(lang)).toBe(true);
        if (!isSupportedLanguage(lang)) continue;
        setLanguage(lang);
        const rendered = t(key, interpolationValues);
        expect(rendered, `${lang}.${key} should not leave placeholders unresolved`).not.toMatch(
          /\{[A-Za-z][A-Za-z0-9]*\}/,
        );
        for (const placeholder of expected) {
          expect(rendered, `${lang}.${key} should include ${placeholder}`).toContain(
            String(interpolationValues[placeholder]),
          );
        }
      }
    }

    setLanguage('en');
  });

  it('should preserve and render every quest UI interpolation placeholder in every locale', () => {
    const questDynamicKeys = flattenStrings(en.questUi, 'questUi')
      .map(({ key, value }) => ({ key, expected: placeholders(value) }))
      .filter(({ expected }) => expected.length > 0);
    const allLocales: Record<string, typeof en> = { en, ...locales };

    for (const { key, expected } of questDynamicKeys) {
      for (const [lang, locale] of Object.entries(allLocales)) {
        const template = nestedString(locale, key);
        expect(placeholders(template), `${lang}.${key} placeholders`).toEqual(expected);
        expect(isSupportedLanguage(lang)).toBe(true);
        if (!isSupportedLanguage(lang)) continue;
        setLanguage(lang);
        const rendered = t(key, interpolationValues);
        expect(rendered, `${lang}.${key} should not leave placeholders unresolved`).not.toMatch(
          /\{[A-Za-z][A-Za-z0-9]*\}/,
        );
        for (const placeholder of expected) {
          expect(rendered, `${lang}.${key} should include ${placeholder}`).toContain(
            String(interpolationValues[placeholder]),
          );
        }
      }
    }

    setLanguage('en');
  });

  it('should preserve and render every item UI interpolation placeholder in every locale', () => {
    const itemDynamicKeys = flattenStrings(en.itemUi, 'itemUi')
      .map(({ key, value }) => ({ key, expected: placeholders(value) }))
      .filter(({ expected }) => expected.length > 0);
    const allLocales: Record<string, typeof en> = { en, ...locales };

    for (const { key, expected } of itemDynamicKeys) {
      for (const [lang, locale] of Object.entries(allLocales)) {
        const template = nestedString(locale, key);
        expect(placeholders(template), `${lang}.${key} placeholders`).toEqual(expected);
        expect(isSupportedLanguage(lang)).toBe(true);
        if (!isSupportedLanguage(lang)) continue;
        setLanguage(lang);
        const rendered = t(key, interpolationValues);
        expect(rendered, `${lang}.${key} should not leave placeholders unresolved`).not.toMatch(
          /\{[A-Za-z][A-Za-z0-9]*\}/,
        );
        for (const placeholder of expected) {
          expect(rendered, `${lang}.${key} should include ${placeholder}`).toContain(
            String(interpolationValues[placeholder]),
          );
        }
      }
    }

    setLanguage('en');
  });

  it('should interpolate combat, chat, and log templates without dropping values', () => {
    setLanguage('de_DE');
    expect(
      t('hud.combat.damageDoneCrit', { ability: 'Feuerball', target: 'Wolf', amount: 42 }),
    ).toContain('42');
    expect(t('hud.errors.chatCooldown', { seconds: 7 })).toContain('7');

    setLanguage('ja_JP');
    const guildChat = t('hud.chat.templates.guild', { name: 'Aki', message: '集合' });
    expect(guildChat).toContain('Aki');
    expect(guildChat).toContain('集合');

    setLanguage('zh_CN');
    expect(t('hud.logs.lootReceiveItem', { item: '粗糙护腕' })).toContain('粗糙护腕');

    setLanguage('en');
  });

  it('should format ability tooltip templates without dropping dynamic values', () => {
    setLanguage('de_DE');
    expect(t('abilityUi.tooltip.cooldownSeconds', { seconds: 8 })).toContain('8');
    expect(t('abilityUi.spellbook.trainableAtLevel', { level: 10 })).toContain('10');

    setLanguage('ko_KR');
    const knownAbility = t('abilityUi.spellbook.knownAbilityAria', {
      name: 'Fireball',
      rank: 2,
      summary: '30 Mana / Instant',
    });
    expect(knownAbility).toContain('Fireball');
    expect(knownAbility).toContain('2');

    setLanguage('ja_JP');
    const finisher = t('abilityUi.tooltip.finisherDamage', { base: 14, perCombo: 7 });
    expect(finisher).toContain('14');
    expect(finisher).toContain('7');

    setLanguage('en');
  });

  it('should format quest UI templates without dropping dynamic values', () => {
    setLanguage('de_DE');
    expect(t('questUi.log.summary', { active: 3, completed: 8 })).toContain('3');
    expect(t('questUi.log.summary', { active: 3, completed: 8 })).toContain('8');

    setLanguage('fr_FR');
    expect(t('questUi.dialog.availableQuestAria', { name: 'A Swift Response' })).toContain(
      'A Swift Response',
    );

    setLanguage('ja_JP');
    const progress = t('questUi.detail.objectiveProgress', {
      label: 'Forest Wolves slain',
      current: 4,
      total: 8,
    });
    expect(progress).toContain('Forest Wolves slain');
    expect(progress).toContain('4');
    expect(progress).toContain('8');

    setLanguage('en');
  });

  it('should format item UI and money helpers without dropping dynamic values', () => {
    setLanguage('de_DE');
    expect(t('itemUi.vendor.goodsTitle', { name: 'Haldren' })).toContain('Haldren');
    expect(t('itemUi.market.sellNote', { cut: 5, used: 2, max: 12 })).toContain('5');
    expect(formatMoney(123456)).toBe('12G 34S 56K');

    setLanguage('fr_FR');
    expect(
      t('itemUi.logs.sellerSold', {
        buyer: 'Mira',
        item: 'Cracked Wolf Fang',
        money: '1 po',
        proceeds: '95 pa',
      }),
    ).toContain('Mira');
    expect(formatMoney(10001)).toBe('1po 0pa 1pc');

    setLanguage('ja_JP');
    expect(t('itemUi.tooltip.useFood', { amount: 61, seconds: 18 })).toContain('61');
    expect(formatMoney(7)).toBe('7銅');

    setLanguage('en');
  });

  it('should expose all supported hreflang alternates in index.html', () => {
    const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
    const expectedHreflang = [...supportedLanguages.map((lang) => languageTag(lang)), 'x-default'];
    for (const hreflang of expectedHreflang) {
      expect(html, `missing hreflang ${hreflang}`).toContain(`hreflang="${hreflang}"`);
    }
    expect(html).toContain('data-i18n-content="seo.description"');
    expect(html).toContain('data-i18n-placeholder="hud.core.chatPlaceholder"');
    // The chat tabs (Chat / Combat Log / per-channel) are rendered by the HUD
    // via t() rather than static markup, so #chatlog-tabs is an empty tablist
    // here. Its labels are localized in hud.ts (initChatTabs), not in index.html.
    expect(html).toContain('id="chatlog-tabs"');
    expect(html).toContain('data-i18n="entities.zones.eastbrook_vale.name"');
    expect(html).toContain('data-i18n-title="itemUi.bags.title"');
    expect(html).toContain('data-i18n-aria="hud.core.mobileControls"');
    expect(html).toContain('data-i18n="hud.core.mobileMove"');
    expect(html).toContain('data-i18n="hud.core.mobileCamera"');
    // #mobile-target-cycle is the ring's Target swap helper (it replaced the
    // Target Closest button when acquire-nearest moved onto the ring's own
    // #mobile-action-attack toggle), so its copy lives at
    // hudChrome.mobile.targetCycleShort.
    expect(html).toContain('data-i18n="hudChrome.mobile.targetCycleShort"');
    // The old bottom-centre Target button stays removed (the ring's Target
    // swap is the one target-cycling helper); hud.core.mobileTarget stays in
    // the catalog (the hudKeys existence list above) but no longer appears in
    // the markup.
    expect(html).not.toContain('data-i18n="hud.core.mobileTarget"');
    expect(html).toContain('data-i18n="hud.core.mobileChat"');
    expect(html).toContain('data-i18n="hud.core.mobileMore"');
    // The Social button became an icon-only item in the mobile menu strip; its
    // title/aria attribute still localizes via hud.keybinds.actions.social
    // (index.html), but the live drag CAPTION now comes from
    // hud.core.mobileSocial at its runtime home
    // (MENU_STRIP_ITEMS.captionKey in menu_strip_core.ts, pinned in
    // tests/menu_strip_core.test.ts), which is why the key stays in the
    // catalog but no longer appears as static markup here.
    expect(html).not.toContain('data-i18n="hud.core.mobileSocial"');
    // The merged PvP window's launcher label (Thornhollow Fields + arenas on one
    // button); the old mobileArena key stays in the catalog like mobileTarget
    // but no longer appears in the markup.
    expect(html).toContain('data-i18n="hudChrome.pvp.mobileLabel"');
    expect(html).not.toContain('data-i18n="hud.core.mobileArena"');
    // The Settings item (like Social) is now an icon-only entry in the swipeable
    // menu strip with a live caption (menu_strip_core.ts); mobileSettings and the
    // older mobileMenu key both stay in the catalog but no longer appear in the
    // markup.
    expect(html).not.toContain('data-i18n="hud.core.mobileSettings"');
    expect(html).not.toContain('data-i18n="hud.core.mobileMenu"');
    // The Quests strip title is painted at runtime by quest_tracker_controller.ts
    // (via t('questUi.tracker.title') into #quest-tracker's innerHTML), so the
    // key never appears as static data-i18n markup in index.html.
    expect(html).not.toContain('data-i18n="questUi.tracker.title"');
    expect(html).toContain('data-i18n="hud.core.mobileUse"');
    // Note: the v0.7 layout moved damage meters from a mobile tray button to a
    // dedicated #meters-window, so there is no longer a mobile-meters button to
    // localize here (see client_shell.test.ts, which asserts no id="mobile-meters").
    expect(html).toContain('data-i18n="hud.core.mobileMap"');
    expect(html).toContain('data-i18n-title="hud.core.closeMap"');
    expect(html).toContain('id="structured-data"');
  });
});
