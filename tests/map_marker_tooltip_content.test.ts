import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GATHER_NODES, WORLD_QUESTS } from '../src/sim/data';
import { asSiteGrade } from '../src/sim/professions/site_materials';
import type { QuestObjectiveRef } from '../src/sim/quest_targets';
import type { QuestProgress, WorldQuestProgress } from '../src/sim/types';
import { MapMarkerTooltipContent } from '../src/ui/hud/map/map_marker_tooltip_content';
import { ensureLocaleLoaded, setLanguage } from '../src/ui/i18n';
import type {
  MapFarmPatchMarker,
  MapGatherNodeMarker,
  MapNpcMarker,
  MapServiceMarker,
  MapStationMarker,
  MapWorldQuestMarker,
} from '../src/ui/map_window_view';
import type { IWorld } from '../src/world_api';

// A vein site; the live list (IWorld.gatherNodes) carries its standing grade, and
// the tooltip names the node by that grade.
const GATHER_NODE = GATHER_NODES.find((n) => n.type === 'ore')!;
const LIVE_GATHER_NODE = asSiteGrade(GATHER_NODE, 2);

function makeWorld(
  options: {
    questLog?: Map<string, QuestProgress>;
    worldQuestLog?: Map<string, WorldQuestProgress>;
    worldQuestExpiresAtMs?: number;
    harvestable?: (nodeId: string) => boolean;
    respawnSeconds?: (nodeId: string) => number | null;
  } = {},
): IWorld {
  return {
    gatherNodes: [LIVE_GATHER_NODE],
    questLog: options.questLog ?? new Map(),
    worldQuestLog: options.worldQuestLog ?? new Map(),
    worldQuestExpiresAtMs: options.worldQuestExpiresAtMs ?? 0,
    // The reward line resolves the day's item from the cycle and the viewer's class.
    worldQuestCycle: 'wq1_0',
    cfg: { seed: 1, playerClass: 'warrior' },
    player: { level: 10 },
    inventory: [],
    gatheringProficiency: {},
    toolEffectSlots: [],
    nodeHarvestableByMe: options.harvestable ?? (() => true),
    nodeRespawnSeconds: options.respawnSeconds ?? (() => null),
  } as unknown as IWorld;
}

beforeEach(() => {
  setLanguage('en');
});

describe('MapMarkerTooltipContent', () => {
  it('renders localized quest-giver titles, status tags, and level requirements', () => {
    const content = new MapMarkerTooltipContent(makeWorld());
    const marker = {
      mx: 100,
      my: 100,
      kind: 'ready',
      quests: [
        { questId: 'q_wolves', kind: 'ready' },
        { questId: 'q_spiders', kind: 'available' },
        { questId: 'q_supplies', kind: 'cooldown' },
      ],
    } satisfies MapNpcMarker;

    const html = content.npc(marker);

    expect(html).toContain('Wolves at the Door');
    expect(html).toContain('<span class="quest-complete">(Complete)</span>');
    expect(html).toContain('Sableweb Menace');
    expect(html).toContain('Requires Level 2');
    expect(html).toContain('Stolen Supplies');
    expect(html).toContain('<span class="quest-cooldown">(Available again soon)</span>');
    expect(html).toContain('Requires Level 3');
  });

  it('renders localized crafting-station and civic-service identities', () => {
    const content = new MapMarkerTooltipContent(makeWorld());
    const station = {
      mx: 100,
      my: 100,
      stationId: 'forge-eastbrook',
      type: 'forge',
    } satisfies MapStationMarker;
    const mailbox = { mx: 100, my: 100, kind: 'mailbox' } satisfies MapServiceMarker;
    const noticeboard = {
      mx: 100,
      my: 100,
      kind: 'noticeboard',
    } satisfies MapServiceMarker;

    expect(content.station(station)).toBe('<div class="tt-title">Forge</div>');
    expect(content.service(mailbox)).toBe('<div class="tt-title">Mailbox</div>');
    expect(content.service(noticeboard)).toBe('<div class="tt-title">Notice Board</div>');
  });

  it('names a farm patch through the world-content catalog, in every locale', async () => {
    const content = new MapMarkerTooltipContent(makeWorld());
    const eastbrook = {
      mx: 100,
      my: 100,
      patchId: 'patch_eastbrook',
      zoneId: 'eastbrook_vale',
    } satisfies MapFarmPatchMarker;
    const mirefen = {
      mx: 140,
      my: 140,
      patchId: 'patch_mirefen',
      zoneId: 'mirefen_marsh',
    } satisfies MapFarmPatchMarker;

    // One shared name: the four sites are the same kind of place, and the
    // zone-scoped map is what tells them apart.
    expect(content.farm(eastbrook)).toBe('<div class="tt-title">Garden Beds</div>');
    expect(content.farm(mirefen)).toBe(content.farm(eastbrook));

    // M16: one probe per required fill, so a wrong overlay key path (which
    // would silently show English) goes red. The locale tables load lazily, so
    // each probe awaits its table first.
    const fills: Array<[string, string]> = [
      ['zh_CN', '菜畦'],
      ['zh_TW', '菜畦'],
      ['ja_JP', '菜園'],
      ['ko_KR', '텃밭'],
      ['ru_RU', 'Грядки'],
    ];
    for (const [locale, text] of fills) {
      const lang = locale as Parameters<typeof setLanguage>[0];
      await ensureLocaleLoaded(lang);
      setLanguage(lang);
      expect(content.farm(eastbrook), locale).toBe(`<div class="tt-title">${text}</div>`);
    }
    setLanguage('en');
  });

  it('memoizes a gather resolve until its owner clears the memo after state changes', () => {
    let ready = false;
    const harvestable = vi.fn(() => ready);
    const respawnSeconds = vi.fn(() => 65);
    const content = new MapMarkerTooltipContent(makeWorld({ harvestable, respawnSeconds }));
    const marker = {
      mx: 100,
      my: 100,
      nodeId: GATHER_NODE.id,
      type: GATHER_NODE.type,
      ready: false,
      locked: true,
    } satisfies MapGatherNodeMarker;

    const cooldownHtml = content.gather(marker);
    // Named by the live grade-2 vein, not the row's resting grade nor the generic name.
    expect(cooldownHtml).toContain('<div class="tt-title">Iron Vein</div>');
    expect(cooldownHtml).toContain('Respawns in 1:05');
    expect(content.gather(marker)).toBe(cooldownHtml);
    expect(harvestable).toHaveBeenCalledTimes(1);
    expect(respawnSeconds).toHaveBeenCalledTimes(1);

    ready = true;
    expect(content.gather(marker)).toBe(cooldownHtml);
    expect(harvestable).toHaveBeenCalledTimes(1);

    content.clearMemo();
    const readyHtml = content.gather({ ...marker, ready: true });
    expect(readyHtml).toContain('<div class="tt-green">Ready</div>');
    expect(readyHtml).not.toContain('Respawns in');
    expect(harvestable).toHaveBeenCalledTimes(2);
    expect(respawnSeconds).toHaveBeenCalledTimes(1);
  });

  it('groups active objective rows under one quest title and honors the active ref count', () => {
    const questLog = new Map<string, QuestProgress>([
      ['q_spiders', { questId: 'q_spiders', counts: [3, 2], state: 'active' }],
      ['q_wolves', { questId: 'q_wolves', counts: [12], state: 'ready' }],
      ['q_supplies', { questId: 'q_supplies', counts: [1], state: 'active' }],
    ]);
    const content = new MapMarkerTooltipContent(makeWorld({ questLog }));
    const refs = [
      { questId: 'q_spiders', objectiveIndex: 0 },
      { questId: 'q_wolves', objectiveIndex: 0 },
      { questId: 'q_spiders', objectiveIndex: 1 },
      { questId: 'q_supplies', objectiveIndex: 0 },
    ] satisfies QuestObjectiveRef[];

    const html = content.questArea(refs, 3);

    expect(html.split('Sableweb Menace')).toHaveLength(2);
    expect(html).toContain('Sableweb Lurker slain: 3/6');
    expect(html).toContain('Sableweb Silk Gland: 2/4');
    expect(html).toContain('Wolves at the Door');
    expect(html).toContain('Forest Wolf slain: 8/8');
    expect(html).not.toContain('Stolen Supplies');
  });

  it('renders a world quest title, live progress, and scaled reward', () => {
    const quest = WORLD_QUESTS[0];
    const content = new MapMarkerTooltipContent(
      makeWorld({
        worldQuestLog: new Map([[quest.id, { questId: quest.id, count: 2, state: 'active' }]]),
        worldQuestExpiresAtMs: Date.UTC(2026, 8, 3, 2, 16),
      }),
    );
    const marker = {
      questId: quest.id,
      mx: 100,
      my: 100,
      radius: 40,
      state: 'active',
    } satisfies MapWorldQuestMarker;

    const html = content.worldQuest(marker, Date.UTC(2026, 7, 31, 12, 0));

    expect(html).toContain('<div class="wq-tt">');
    expect(html).toContain('Eastbrook Vale: Load freight into the wagon');
    expect(html).toContain('<div class="wq-tt-faction">Church Order</div>');
    expect(html).toContain(`Load freight into the wagon: 2/${quest.count}`);
    expect(html).toContain('<div class="wq-tt-rewards-head">Rewards</div>');
    expect(html).toContain('912 experience');
    expect(html).toContain('30 Church Order');
    expect(html).toContain('5 Order Crest');
    expect(html).toContain(
      '<span class="wq-tt-label">Time remaining:</span><span>2 days, 14 hours, and 16 minutes</span>',
    );
    const semantic = content.worldQuestSemantic(quest.id, Date.UTC(2026, 7, 31, 12, 0));
    expect(semantic).toContain(`Load freight into the wagon: 2/${quest.count}`);
    expect(semantic).toContain(
      'Rewards: 912 experience · 19s · +30 Church Order standing · +5 Order Crest',
    );
    expect(semantic).toContain('Expires in 2 days, 14 hours, and 16 minutes');
  });

  it('embeds the host item card for an item-reward world quest', () => {
    const quest = WORLD_QUESTS.find((row) => row.reward?.extraItem !== undefined);
    const extra = quest?.reward?.extraItem;
    if (!quest || !extra) throw new Error('no item-reward world quest');
    const itemIds: string[] = [];
    const content = new MapMarkerTooltipContent(makeWorld(), {
      itemTooltip: (item) => {
        itemIds.push(item.id);
        return '<div class="tt-title">host card</div>';
      },
    });
    const html = content.worldQuest(
      { questId: quest.id, mx: 0, my: 0, radius: 40, state: 'available' },
      Date.UTC(2026, 7, 31, 12, 0),
    );
    expect(itemIds).toEqual([extra.itemId]);
    expect(html).toContain('<div class="wq-tt-item-card"><div class="tt-title">host card</div>');
  });
});
