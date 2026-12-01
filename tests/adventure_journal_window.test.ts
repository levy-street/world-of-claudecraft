// @vitest-environment happy-dom

// The Adventure Journal window (src/ui/hud/journal/adventure_journal_window.ts):
// where it lands, how the list, tabs, difficulty and Mythic behave, the
// entry points (Shift+J through the collection dispatcher, the side rail and
// phone buttons, the book beside the target frame, the Dungeon Finder), the
// keyboard, and that an unchanged tick repaints nothing.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest';
import { BIND_ACTIONS } from '../src/game/keybinds';
import { SMITH_HEART_DUNGEON } from '../src/sim/content/smith_heart';
import { DUNGEONS, instanceOrigin } from '../src/sim/data';
import {
  COUNCIL_GUARDIAN,
  COUNCIL_SEAM_SINGER,
} from '../src/sim/encounters/smith_heart/council_ids';
import { HEAT_GUARDIAN } from '../src/sim/encounters/smith_heart/heat_ids';
import type { PlayerClass } from '../src/sim/types';
import { dispatchCollectionAction } from '../src/ui/collection_actions_core';
import {
  AdventureJournalWindow,
  type JournalWorld,
} from '../src/ui/hud/journal/adventure_journal_window';
import { journalInstance } from '../src/ui/hud/journal/journal_catalog';
import { journalLootView } from '../src/ui/hud/journal/journal_loot_filter_view';
import { pageValues } from '../src/ui/hud/journal/journal_page_html';
import { setLanguage, t } from '../src/ui/i18n';
import { RaidBossGuideModelController } from '../src/ui/raid_boss_guide_model_controller';
import type { DungeonRunView, RaidLockout, RaidRunView } from '../src/world_api/dungeons';

vi.mock('../src/ui/icons', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/ui/icons')>()),
  iconDataUrl: (_kind: string, id: string) => `mock:${id}`,
}));

const xOf = (dungeonId: string) => instanceOrigin(DUNGEONS[dungeonId].index, 0).x;

interface FakeWorld extends JournalWorld {
  dungeonRun: DungeonRunView | null;
  raidRun: RaidRunView | null;
  bossKills: Readonly<Record<string, number>>;
  lockouts: RaidLockout[];
  player: { pos: { x: number }; targetId: number | null };
  cfg: { playerClass: PlayerClass };
  talentSpec: string | null;
}

function raidRun(engaged: string | null, defeated: string[] = []): RaidRunView {
  return {
    dungeonId: SMITH_HEART_DUNGEON,
    difficulty: 'heroic',
    bosses: [
      COUNCIL_GUARDIAN,
      COUNCIL_SEAM_SINGER,
      'heart_breath_guardian',
      'heart_quench_guardian',
      HEAT_GUARDIAN,
      'heart_masterless_strength',
    ].map((mobId) => ({ mobId, defeated: defeated.includes(mobId), engaged: mobId === engaged })),
  };
}

describe('AdventureJournalWindow', () => {
  let root: HTMLDivElement;
  let world: FakeWorld;
  let journal: AdventureJournalWindow;
  let unreleased: boolean;
  let targetTemplate: string | null;
  let sounds: { pageTurn: Mock<() => void>; click: Mock<() => void> };

  beforeEach(() => {
    sounds = { pageTurn: vi.fn<() => void>(), click: vi.fn<() => void>() };
    setLanguage('en');
    unreleased = true;
    targetTemplate = null;
    document.body.innerHTML =
      '<button id="mm-journal"></button><button id="mobile-journal"></button>' +
      '<div id="target-frame"><button id="tf-journal"></button></div>' +
      '<div id="adventure-journal-window"></div>';
    root = document.getElementById('adventure-journal-window') as HTMLDivElement;
    world = {
      dungeonRun: null,
      raidRun: null,
      bossKills: {},
      lockouts: [],
      raidLockouts() {
        return this.lockouts;
      },
      player: { pos: { x: 0 }, targetId: null },
      cfg: { playerClass: 'paladin' },
      talentSpec: 'holy',
      entities: {
        get: (id: number) =>
          id === 7 && targetTemplate ? { templateId: targetTemplate } : undefined,
      },
    };
    const controller = new RaidBossGuideModelController(
      document,
      async () => {
        throw new Error('no viewer in tests');
      },
      () => false,
    );
    vi.spyOn(controller, 'mount').mockImplementation(() => {});
    journal = new AdventureJournalWindow(
      {
        root: () => root,
        closeOthers: vi.fn(),
        captureFocus: () => null,
        restoreFocus: (target) => target?.focus(),
        hideTooltip: vi.fn(),
        attachTooltip: vi.fn(),
        itemIcon: () => '<img class="icon" alt="">',
        itemTooltip: () => '',
        world: () => world,
        showUnreleased: () => unreleased,
        sounds,
      },
      document,
      controller,
    );
  });

  afterEach(() => setLanguage('en'));

  const selected = () => root.querySelector<HTMLElement>('.aj-boss.active')?.dataset.boss;
  const tier = () => root.querySelector<HTMLElement>('.rbg-segmented .active')?.dataset.difficulty;
  const tiers = () =>
    [...root.querySelectorAll<HTMLElement>('.rbg-segmented [data-difficulty]')].map(
      (b) => b.dataset.difficulty,
    );

  it('is bound to Shift+J through the rebindable keybinds and the collection dispatcher', () => {
    expect(BIND_ACTIONS.find((a) => a.id === 'adventureJournal')?.defaults).toEqual(['Shift+KeyJ']);
    const host = { toggleAdventureJournal: vi.fn() };
    expect(dispatchCollectionAction('adventureJournal', host as never)).toBe(true);
    expect(host.toggleAdventureJournal).toHaveBeenCalledTimes(1);
  });

  it('opens from the side rail and the phone button, and toggles closed', () => {
    document.getElementById('mm-journal')?.click();
    expect(journal.isOpen).toBe(true);
    expect(root.querySelector('#aj-title')?.textContent).toBe('Adventure Journal');
    document.getElementById('mm-journal')?.click();
    expect(journal.isOpen).toBe(false);
    document.getElementById('mobile-journal')?.click();
    expect(journal.isOpen).toBe(true);
  });

  it('lands inside a raid on the engaged boss, on the run difficulty', () => {
    world.player.pos.x = xOf(SMITH_HEART_DUNGEON);
    world.raidRun = raidRun(HEAT_GUARDIAN, [COUNCIL_GUARDIAN, COUNCIL_SEAM_SINGER]);
    journal.toggle();
    expect(selected()).toBe(HEAT_GUARDIAN);
    expect(tier()).toBe('heroic');
    expect(
      root
        .querySelector('.aj-instance.current')
        ?.querySelector('[data-instance]')
        ?.getAttribute('data-instance'),
    ).toBe(SMITH_HEART_DUNGEON);
    expect(root.querySelector('.aj-chip-engaged')?.textContent).toContain('In combat');
  });

  it('lands on the next boss standing when nothing is engaged', () => {
    world.player.pos.x = xOf(SMITH_HEART_DUNGEON);
    world.raidRun = raidRun(null, [COUNCIL_GUARDIAN, COUNCIL_SEAM_SINGER]);
    journal.toggle();
    expect(selected()).toBe('heart_breath_guardian');
    expect(
      root.querySelector(`[data-boss="${COUNCIL_GUARDIAN}"]`)?.classList.contains('defeated'),
    ).toBe(true);
  });

  it('lands in a dungeon on its next boss from IWorld.dungeonRun', () => {
    const sanctum = journalInstance('gravewyrm_sanctum')!;
    const [first, second] = sanctum.source.bossKeys;
    world.player.pos.x = xOf('gravewyrm_sanctum');
    world.dungeonRun = {
      dungeonId: 'gravewyrm_sanctum',
      difficulty: 'normal',
      bosses: sanctum.source.bossKeys.map((mobId) => ({ mobId, defeated: mobId === first })),
    };
    journal.toggle();
    expect(selected()).toBe(second);
    // A dungeon offers no Mythic tab (the game has no Mythic dungeons).
    expect(tiers()).toEqual(['normal', 'heroic']);
  });

  it("shows Mythic's Coming soon panel on the raid, with a way back to the live tiers", () => {
    journal.openJournal(SMITH_HEART_DUNGEON, HEAT_GUARDIAN, 'normal');
    expect(tiers()).toEqual(['normal', 'heroic', 'mythic']);
    root.querySelector<HTMLButtonElement>('.rbg-segmented [data-difficulty="mythic"]')?.click();
    expect(root.querySelector('.aj-soon h3')?.textContent).toBe('Coming soon');
    expect(root.querySelector('.aj-tabs')).toBeNull();
    expect(root.querySelector('[data-mechanic]')).toBeNull();
    root.querySelector<HTMLButtonElement>('.aj-soon [data-difficulty="heroic"]')?.click();
    expect(tier()).toBe('heroic');
    expect(root.querySelector('.aj-soon')).toBeNull();
  });

  it('prints the live per-tier numbers: Normal and Heroic differ where the tuning does', () => {
    journal.openJournal(SMITH_HEART_DUNGEON, HEAT_GUARDIAN, 'normal');
    const view = journalInstance(SMITH_HEART_DUNGEON)!.source.view(HEAT_GUARDIAN, 'normal');
    const heroic = journalInstance(SMITH_HEART_DUNGEON)!.source.view(HEAT_GUARDIAN, 'heroic');
    const changed = view.phases
      .flatMap((p) => p.mechanics)
      .find((m) => {
        const h = heroic.phases.flatMap((p) => p.mechanics).find((x) => x.id === m.id);
        return (
          m.values?.min !== undefined &&
          h?.values?.min !== undefined &&
          h.values.min !== m.values.min
        );
      });
    expect(changed, 'a mechanic whose damage moves with the tier').toBeTruthy();
    const id = changed?.id ?? '';
    // The full text and its fact chips live in the opened row.
    const text = () => {
      root.querySelector<HTMLButtonElement>(`[data-mechanic="${id}"]`)?.click();
      return root.querySelector(`[data-detail="${id}"]`)?.textContent ?? '';
    };
    const normalText = text();
    expect(normalText.replace(/,/g, '')).toContain(String(changed?.values?.min));
    root.querySelector<HTMLButtonElement>('.rbg-segmented [data-difficulty="heroic"]')?.click();
    const heroicMin = heroic.phases.flatMap((p) => p.mechanics).find((m) => m.id === id)
      ?.values?.min;
    const heroicText = text();
    expect(heroicText).not.toBe(normalText);
    expect(heroicText.replace(/,/g, '')).toContain(String(heroicMin));
  });

  it('collapses phases and expands abilities, with the role tags on each line', () => {
    journal.openJournal(SMITH_HEART_DUNGEON, HEAT_GUARDIAN, 'normal');
    const phase = root.querySelector<HTMLButtonElement>('[data-phase-toggle]')!;
    expect(phase.getAttribute('aria-expanded')).toBe('true');
    const firstMechanic = root.querySelector<HTMLButtonElement>('[data-mechanic]')!;
    const id = firstMechanic.dataset.mechanic!;
    firstMechanic.click();
    expect(root.querySelector(`[data-mechanic="${id}"]`)?.getAttribute('aria-expanded')).toBe(
      'true',
    );
    // The row says what to do; opening it adds the full text and the facts.
    const mechanic = journalInstance(SMITH_HEART_DUNGEON)!
      .source.view(HEAT_GUARDIAN, 'normal')
      .phases.flatMap((p) => p.mechanics)
      .find((m) => m.id === id)!;
    expect(root.querySelector(`[data-ability="${id}"] .aj-ab-do`)?.textContent).toBe(
      t(mechanic.responseKey, pageValues(journalInstance(SMITH_HEART_DUNGEON)!, mechanic.values)),
    );
    expect(root.querySelector(`[data-detail="${id}"] p`)?.textContent).toBe(
      t(mechanic.summaryKey, pageValues(journalInstance(SMITH_HEART_DUNGEON)!, mechanic.values)),
    );
    expect(root.querySelector(`[data-detail="${id}"] .aj-fact`)).not.toBeNull();
    expect(root.querySelectorAll('.aj-role-tag').length).toBeGreaterThan(0);
    // Every Ignazhar phase header carries its health pill.
    expect(root.querySelector('[data-phase="phase-one"] .aj-phase-range')?.textContent).toBe(
      '100% to 70%',
    );
    root.querySelector<HTMLButtonElement>('[data-phase-toggle]')?.click();
    expect(root.querySelector('[data-phase-toggle]')?.getAttribute('aria-expanded')).toBe('false');
  });

  it('shows Strategy by role with links into Abilities, and the Loot tab', () => {
    journal.openJournal(SMITH_HEART_DUNGEON, HEAT_GUARDIAN, 'heroic');
    root.querySelector<HTMLButtonElement>('[data-tab="overview"]')?.click();
    expect(root.querySelector('#aj-strategy-title')?.textContent).toBe('Strategy by role');
    expect(root.querySelectorAll('.aj-role-card')).toHaveLength(3);
    expect(root.querySelector('.rbg-heroic')).not.toBeNull();
    const link = root.querySelector<HTMLButtonElement>('[data-jump]')!;
    const target = link.dataset.jump;
    link.click();
    expect(root.querySelector('.aj-tab.active')?.getAttribute('data-tab')).toBe('abilities');
    expect(root.querySelector(`[data-mechanic="${target}"]`)?.getAttribute('aria-expanded')).toBe(
      'true',
    );
    root.querySelector<HTMLButtonElement>('[data-tab="loot"]')?.click();
    expect(root.querySelector('.aj-loot-empty')?.textContent).toContain('drops no items on Heroic');
  });

  it('lists real drops with their chances on a dungeon boss', () => {
    const sanctum = journalInstance('gravewyrm_sanctum')!;
    const final = sanctum.source.bossKeys.at(-1)!;
    journal.openJournal('gravewyrm_sanctum', final, 'normal');
    root.querySelector<HTMLButtonElement>('[data-tab="loot"]')?.click();
    const rows = root.querySelectorAll('.aj-loot-row');
    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0].textContent).toMatch(/chance|Guaranteed/);
  });

  it('turns a page when it opens and clicks on a new tab or difficulty only', () => {
    journal.openJournal(SMITH_HEART_DUNGEON, HEAT_GUARDIAN, 'normal');
    expect(sounds.pageTurn).toHaveBeenCalledTimes(1);
    expect(sounds.click).not.toHaveBeenCalled();
    // Already open: a new page is not a new opening.
    journal.openJournal(SMITH_HEART_DUNGEON, COUNCIL_GUARDIAN, 'normal');
    expect(sounds.pageTurn).toHaveBeenCalledTimes(1);
    root.querySelector<HTMLButtonElement>('[data-tab="loot"]')?.click();
    expect(sounds.click).toHaveBeenCalledTimes(1);
    root.querySelector<HTMLButtonElement>('[data-tab="loot"]')?.click();
    expect(sounds.click).toHaveBeenCalledTimes(1);
    root.querySelector<HTMLButtonElement>('.rbg-segmented [data-difficulty="heroic"]')?.click();
    expect(sounds.click).toHaveBeenCalledTimes(2);
    root.querySelector<HTMLButtonElement>('.rbg-segmented [data-difficulty="heroic"]')?.click();
    expect(sounds.click).toHaveBeenCalledTimes(2);
    journal.close();
    journal.toggle();
    expect(sounds.pageTurn).toHaveBeenCalledTimes(2);
  });

  it('frames the window and marks each difficulty with its skulls', () => {
    journal.openJournal(SMITH_HEART_DUNGEON, HEAT_GUARDIAN, 'normal');
    expect(root.querySelectorAll('.aj-corner[aria-hidden="true"]')).toHaveLength(4);
    const skulls = (tier: string) =>
      root.querySelectorAll(`.rbg-segmented [data-difficulty="${tier}"] .aj-skulls .ui-icon`)
        .length;
    expect([skulls('normal'), skulls('heroic'), skulls('mythic')]).toEqual([1, 2, 3]);
    // Mythic keeps its lock and its Coming soon note.
    expect(
      root.querySelector('[data-difficulty="mythic"] .aj-skulls')?.getAttribute('aria-hidden'),
    ).toBe('true');
    expect(root.querySelector('.aj-soon-note')).not.toBeNull();
    expect(
      root.querySelector('.rbg-segmented [data-difficulty="mythic"]')?.getAttribute('aria-label'),
    ).toBe(t('hudChrome.raidBossGuide.chooseDifficulty', { difficulty: 'Mythic' }));
  });

  it("paints the boss's room behind the banner only where a picture exists", () => {
    journal.openJournal(SMITH_HEART_DUNGEON, HEAT_GUARDIAN, 'normal');
    const banner = root.querySelector('.aj-banner');
    expect(banner?.classList.contains('has-art')).toBe(true);
    const art = banner?.querySelector<HTMLImageElement>('.aj-banner-art');
    expect(art?.getAttribute('src')).toBe('/ui/journal/smith_heart_heat.webp');
    expect(art?.getAttribute('alt')).toBe('');
    expect(art?.getAttribute('aria-hidden')).toBe('true');
    const sanctum = journalInstance('gravewyrm_sanctum')!;
    journal.openJournal('gravewyrm_sanctum', sanctum.source.bossKeys[0], 'normal');
    expect(root.querySelector('.aj-banner')?.classList.contains('has-art')).toBe(false);
    expect(root.querySelector('.aj-banner-art')).toBeNull();
  });

  it('seats ability icons in action sockets and drops in quality-rimmed bag slots', () => {
    journal.openJournal(SMITH_HEART_DUNGEON, HEAT_GUARDIAN, 'normal');
    root.querySelector<HTMLButtonElement>('[data-tab="abilities"]')?.click();
    const icons = root.querySelectorAll('.aj-ab-row .aj-ab-icon');
    expect(icons.length).toBeGreaterThan(0);
    for (const icon of icons) {
      expect(icon.parentElement?.classList.contains('ui-socket')).toBe(true);
    }
    const sanctum = journalInstance('gravewyrm_sanctum')!;
    journal.openJournal('gravewyrm_sanctum', sanctum.source.bossKeys.at(-1)!, 'normal');
    root.querySelector<HTMLButtonElement>('[data-tab="loot"]')?.click();
    const rows = [...root.querySelectorAll<HTMLElement>('.aj-loot-row')];
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      const slot = row.querySelector('.aj-loot-slot');
      expect(slot?.classList.contains('ui-socket')).toBe(true);
      expect(slot?.classList.contains('ui-socket--bag')).toBe(true);
      expect(slot?.querySelector('img')).not.toBeNull();
      expect([...row.classList].some((c) => c.startsWith('aj-quality-'))).toBe(true);
    }
  });

  it('steps to the previous and next boss and shows a council with both members', () => {
    journal.openJournal(SMITH_HEART_DUNGEON, COUNCIL_SEAM_SINGER, 'normal');
    expect(selected()).toBe(COUNCIL_GUARDIAN);
    expect(root.querySelectorAll('.aj-council-member')).toHaveLength(2);
    expect(root.querySelector<HTMLButtonElement>('[data-step="-1"]')?.disabled).toBe(true);
    root.querySelector<HTMLButtonElement>('[data-step="1"]')?.click();
    expect(selected()).toBe('heart_breath_guardian');
  });

  it('hides the dev-gated raid from the list unless dev tools are on', () => {
    unreleased = false;
    journal.toggle();
    expect(root.querySelector(`[data-instance="${SMITH_HEART_DUNGEON}"]`)).toBeNull();
    expect(journal.covers(HEAT_GUARDIAN)).toBe(false);
    // Standing inside it shows it anyway.
    world.player.pos.x = xOf(SMITH_HEART_DUNGEON);
    expect(journal.covers(HEAT_GUARDIAN)).toBe(true);
  });

  it('opens straight on the target from the book beside the target frame', () => {
    expect(journal.covers('heart_quench_guardian')).toBe(true);
    expect(journal.covers('not_a_boss')).toBe(false);
    targetTemplate = 'heart_quench_guardian';
    world.player.targetId = 7;
    document.getElementById('tf-journal')?.click();
    expect(journal.isOpen).toBe(true);
    expect(selected()).toBe('heart_quench_guardian');
  });

  it('opens a dungeon page from the Dungeon Finder', () => {
    expect(AdventureJournalWindow.prototype.openJournal).toBeTypeOf('function');
    expect(journal.openJournal('gravewyrm_sanctum', 'korzul_the_gravewyrm', 'heroic')).toBe(true);
    expect(selected()).toBe('korzul_the_gravewyrm');
    expect(tier()).toBe('heroic');
    expect(journal.openJournal('no_such_dungeon')).toBe(false);
  });

  it('walks the list with the arrow keys and folds an instance with Left', () => {
    journal.openJournal('gravewyrm_sanctum', 'korzul_the_gravewyrm', 'normal');
    const nav = root.querySelector<HTMLElement>('.aj-nav')!;
    const items = () => [...nav.querySelectorAll<HTMLElement>('[data-nav-item]')];
    items()[0].focus();
    items()[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe(items()[1]);
    const toggle = nav.querySelector<HTMLElement>('[data-instance="gravewyrm_sanctum"]')!;
    toggle.focus();
    toggle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(
      root.querySelector('[data-instance="gravewyrm_sanctum"]')?.getAttribute('aria-expanded'),
    ).toBe('false');
  });

  it('folds the Dungeons into one bar that opens on a click or Right and folds on Left', () => {
    journal.openJournal(SMITH_HEART_DUNGEON, HEAT_GUARDIAN, 'normal');
    const bar = () => root.querySelector<HTMLElement>('[data-group="dungeon"]')!;
    expect(bar().getAttribute('aria-expanded')).toBe('false');
    expect(root.querySelector('[data-instance="hollow_crypt"]')).toBeNull();
    expect(root.querySelectorAll('.aj-thumbs img')).toHaveLength(5);
    bar().click();
    expect(bar().getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(bar());
    expect(root.querySelectorAll('#aj-cards-dungeon [data-instance]')).toHaveLength(5);
    // A folded dungeon card steps back out to the bar with Left.
    const crypt = root.querySelector<HTMLElement>('[data-instance="hollow_crypt"]')!;
    crypt.focus();
    crypt.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(document.activeElement).toBe(bar());
    bar().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(bar().getAttribute('aria-expanded')).toBe('false');
    bar().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(bar().getAttribute('aria-expanded')).toBe('true');
    bar().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(document.activeElement?.getAttribute('data-instance')).toBe('hollow_crypt');
    // Landing on a dungeon's page opens the group around it.
    journal.close();
    journal.openJournal('gravewyrm_sanctum', 'korzul_the_gravewyrm', 'normal');
    expect(bar().getAttribute('aria-expanded')).toBe('true');
    expect(selected()).toBe('korzul_the_gravewyrm');
  });

  it('paints the cards from the real lockouts and the lifetime kills', () => {
    const week = 7 * 86_400_000;
    world.lockouts = [COUNCIL_GUARDIAN, 'heart_breath_guardian', 'heart_quench_guardian'].map(
      (mob) => ({ id: `smith_heart:${mob}`, msRemaining: week }),
    );
    world.bossKills = { morthen: 1 };
    journal.openJournal(SMITH_HEART_DUNGEON, HEAT_GUARDIAN, 'normal');
    expect(root.querySelector('.aj-group-sub')?.textContent).toBe('1 of 5 cleared');
    const heart = () => root.querySelector(`[data-instance="${SMITH_HEART_DUNGEON}"]`)!;
    expect(heart().querySelector('.aj-card-prog')?.textContent).toBe('3/5');
    expect(heart().querySelectorAll('.aj-card-bar i.on')).toHaveLength(3);
    expect(heart().getAttribute('aria-label')).toContain('3 of 5 defeated');
    const status = (key: string) =>
      root.querySelector(`.aj-nav [data-boss="${key}"] .aj-boss-status`)?.textContent;
    expect(status('heart_quench_guardian')).toBe('Defeated');
    expect(status(HEAT_GUARDIAN)).toBe('Next up');
    expect(root.querySelector('.aj-boss.active .aj-boss-badge')).toBeNull();
    expect(root.querySelectorAll('.aj-nav .aj-badge-defeated')).toHaveLength(3);
    expect(root.querySelectorAll('.aj-nav .aj-badge-final')).toHaveLength(1);
    // Heroic is its own lockout: nothing down there yet.
    root.querySelector<HTMLButtonElement>('.rbg-segmented [data-difficulty="heroic"]')?.click();
    expect(heart().querySelector('.aj-card-prog')?.textContent).toBe('5 bosses');
    expect(status(HEAT_GUARDIAN)).toBeUndefined();
    // The dungeons' cleared count is lifetime, so it holds on every tier.
    expect(root.querySelector('.aj-group-sub')?.textContent).toBe('1 of 5 cleared');
  });

  it('paints the banner with its summary, stat chips and the Mythic note', () => {
    journal.openJournal(SMITH_HEART_DUNGEON, HEAT_GUARDIAN, 'normal');
    expect(root.querySelector('.aj-kicker')?.textContent).toContain(
      "The Smith's Heart, boss 4 of 5",
    );
    expect(root.querySelector('#aj-boss-name')?.textContent).toBe('Ignazhar, the Unquenchable');
    expect(root.querySelector('.aj-tagline')?.textContent).toContain('First Wellspring');
    expect(root.querySelectorAll('.aj-stat-chip')).toHaveLength(3);
    expect(root.querySelector('.aj-soon-note')?.textContent).toBe('Mythic: coming soon');
    root.querySelector<HTMLButtonElement>('.rbg-segmented [data-difficulty="heroic"]')?.click();
    // Heroic adds the hard enrage chip.
    expect(root.querySelectorAll('.aj-stat-chip')).toHaveLength(4);
  });

  it('marks the list with Defeated, Next up and Final boss from the run', () => {
    world.player.pos.x = xOf(SMITH_HEART_DUNGEON);
    world.raidRun = raidRun(null, [COUNCIL_GUARDIAN, COUNCIL_SEAM_SINGER]);
    journal.toggle();
    const status = (key: string) =>
      root.querySelector(`.aj-nav [data-boss="${key}"] .aj-boss-status`)?.textContent;
    expect(status(COUNCIL_GUARDIAN)).toBe('Defeated');
    expect(status('heart_breath_guardian')).toBe('Next up');
    expect(status('heart_masterless_strength')).toBe('Final boss');
    expect(status('heart_quench_guardian')).toBeUndefined();
  });

  it('keeps the 3D model on the Overview, reached from the banner portrait', () => {
    journal.openJournal(SMITH_HEART_DUNGEON, HEAT_GUARDIAN, 'normal');
    expect(root.querySelector('[data-model-slot]')).toBeNull();
    root.querySelector<HTMLButtonElement>('[data-show-model]')?.click();
    expect(root.querySelector('.aj-tab.active')?.getAttribute('data-tab')).toBe('overview');
    expect(root.querySelector('.aj-about [data-model-slot]')).not.toBeNull();
    // Leaving the Overview releases the viewer and its WebGL context.
    const destroy = vi.spyOn(RaidBossGuideModelController.prototype, 'destroy');
    root.querySelector<HTMLButtonElement>('[data-tab="abilities"]')?.click();
    expect(destroy).toHaveBeenCalled();
    root.querySelector<HTMLButtonElement>('[data-tab="overview"]')?.click();
    // Mythic has no page to show it on, so the portrait offers no 3D button.
    root.querySelector<HTMLButtonElement>('.rbg-segmented [data-difficulty="mythic"]')?.click();
    expect(root.querySelector('[data-show-model]')).toBeNull();
  });

  it("steps between the instance's bosses from the phone's portrait strip", () => {
    journal.openJournal(SMITH_HEART_DUNGEON, HEAT_GUARDIAN, 'normal');
    const strip = [...root.querySelectorAll<HTMLButtonElement>('.aj-strip-boss')];
    expect(strip).toHaveLength(5);
    expect(strip.filter((b) => b.classList.contains('active')).map((b) => b.dataset.boss)).toEqual([
      HEAT_GUARDIAN,
    ]);
    expect(root.querySelector('.aj-crumb')?.textContent).toBe("Raids / The Smith's Heart");
    strip[0].click();
    expect(selected()).toBe(COUNCIL_GUARDIAN);
  });

  it('opens and closes the phone drawer with Browse, and picking a boss closes it', () => {
    journal.openJournal(SMITH_HEART_DUNGEON, HEAT_GUARDIAN, 'normal');
    root.querySelector<HTMLButtonElement>('[data-browse]')?.click();
    expect(root.querySelector('.aj-shell')?.classList.contains('aj-nav-open')).toBe(true);
    expect(root.querySelector('[data-browse]')?.getAttribute('aria-expanded')).toBe('true');
    root.querySelector<HTMLButtonElement>(`[data-boss="heart_quench_guardian"]`)?.click();
    expect(root.querySelector('.aj-shell')?.classList.contains('aj-nav-open')).toBe(false);
  });

  it('returns focus to Browse when a drawer pick closes the drawer', () => {
    journal.openJournal(SMITH_HEART_DUNGEON, HEAT_GUARDIAN, 'normal');
    root.querySelector<HTMLButtonElement>('[data-browse]')?.click();
    root.querySelector<HTMLButtonElement>('[data-boss="heart_quench_guardian"]')?.click();
    expect(document.activeElement).toBe(root.querySelector('[data-browse]'));
  });

  it('keeps the reader in place when the same page repaints, and starts a new page at the top', () => {
    world.player.pos.x = xOf(SMITH_HEART_DUNGEON);
    world.raidRun = raidRun(null);
    journal.toggle();
    (root.querySelector('.aj-page') as HTMLElement).scrollTop = 240;
    (root.querySelector('.aj-nav') as HTMLElement).scrollTop = 90;
    world.raidRun = raidRun(HEAT_GUARDIAN);
    journal.syncRun();
    expect((root.querySelector('.aj-page') as HTMLElement).scrollTop).toBe(240);
    expect((root.querySelector('.aj-nav') as HTMLElement).scrollTop).toBe(90);
    root.querySelector<HTMLButtonElement>('[data-step="1"]')?.click();
    expect((root.querySelector('.aj-page') as HTMLElement).scrollTop).toBe(0);
    expect((root.querySelector('.aj-nav') as HTMLElement).scrollTop).toBe(90);
  });

  it('never opens a dev-gated instance from outside for a player without dev tools', () => {
    unreleased = false;
    expect(journal.openJournal(SMITH_HEART_DUNGEON, HEAT_GUARDIAN)).toBe(
      journalInstance(SMITH_HEART_DUNGEON)?.released ?? false,
    );
    expect(journal.openJournal('gravewyrm_sanctum')).toBe(true);
  });

  it('does nothing on an unchanged tick and repaints when a boss falls', () => {
    world.player.pos.x = xOf(SMITH_HEART_DUNGEON);
    world.raidRun = raidRun(null);
    journal.toggle();
    const page = root.querySelector('.aj-page');
    for (let i = 0; i < 5; i++) journal.syncRun();
    expect(root.querySelector('.aj-page')).toBe(page);
    world.raidRun = raidRun(null, [COUNCIL_GUARDIAN, COUNCIL_SEAM_SINGER]);
    journal.syncRun();
    expect(root.querySelector('.aj-page')).not.toBe(page);
    expect(
      root.querySelector(`[data-boss="${COUNCIL_GUARDIAN}"]`)?.classList.contains('defeated'),
    ).toBe(true);
    journal.close();
    const closed = root.innerHTML;
    world.raidRun = raidRun(HEAT_GUARDIAN);
    journal.syncRun();
    expect(root.innerHTML).toBe(closed);
  });

  it('shows the character kills per difficulty and repaints when a count moves', () => {
    world.bossKills = { [HEAT_GUARDIAN]: 7 };
    journal.openJournal(SMITH_HEART_DUNGEON, HEAT_GUARDIAN, 'normal');
    const cells = () =>
      [...root.querySelectorAll<HTMLElement>('.aj-banner .aj-kill')].map((cell) =>
        [...cell.querySelectorAll('.aj-kill-tier, .aj-kill-count, .aj-kill-note')]
          .map((part) => part.textContent)
          .join(''),
      );
    expect(root.querySelector('.aj-progress-label')?.textContent).toBe('Your kills');
    expect(cells()).toEqual(['Normal7', 'Heroic0', 'MythicComing soon']);
    expect(root.querySelector('.aj-kill.selected .visually-hidden')?.textContent).toBe(
      'Normal kills: 7',
    );
    // The Smith's Heart has no lockout: no saved line, no saved chip.
    expect(root.querySelector('.aj-lockout')).toBeNull();
    expect(root.querySelector('.aj-chip-saved')).toBeNull();
    const page = root.querySelector('.aj-page');
    journal.syncRun();
    expect(root.querySelector('.aj-page')).toBe(page);
    world.bossKills = { [HEAT_GUARDIAN]: 7, [`${HEAT_GUARDIAN}:heroic`]: 1 };
    journal.syncRun();
    expect(root.querySelector('.aj-page')).not.toBe(page);
    expect(cells()).toEqual(['Normal7', 'Heroic1', 'MythicComing soon']);
  });

  it('shows a saved raid room as Defeated this week, with the instance lockout line', () => {
    world.lockouts = [{ id: 'ignivar_raid_arena:heroic', msRemaining: 2 * 86_400_000 + 3_600_000 }];
    journal.openJournal('ignivar_raid_arena', 'ignivar_herald_of_the_last_flame', 'heroic');
    expect(root.querySelector('.aj-kicker .aj-chip-saved')?.textContent).toBe('Defeated this week');
    expect(root.querySelector('.aj-lockout-saved')?.textContent).toBe(
      'Saved on Heroic: 1 of 2 bosses',
    );
    expect(root.querySelector('.aj-lockout-reset')?.textContent).toMatch(/^Resets in 2d 1h, /);
    expect(root.querySelector('.aj-boss.active')?.classList.contains('defeated')).toBe(true);
    // A fresh lockout array every read is still a no-op tick; the page
    // repaints as free once the soonest lockout runs out.
    const page = root.querySelector('.aj-page');
    const raw = world.lockouts;
    world.raidLockouts = () => raw.map((row) => ({ ...row }));
    for (let i = 0; i < 3; i++) journal.syncRun();
    expect(root.querySelector('.aj-page')).toBe(page);
    const realNow = Date.now;
    try {
      Date.now = () => realNow() + raw[0].msRemaining + 1;
      world.lockouts = [];
      world.raidLockouts = () => [];
      journal.syncRun();
      expect(root.querySelector('.aj-page')).not.toBe(page);
      expect(root.querySelector('.aj-chip-saved')).toBeNull();
    } finally {
      Date.now = realNow;
    }
    world.lockouts = raw;
    world.raidLockouts = function () {
      return this.lockouts;
    };
    journal.openJournal('ignivar_raid_arena', 'ignivar_herald_of_the_last_flame', 'heroic');
    // On Normal the same character is not saved.
    root.querySelector<HTMLButtonElement>('[data-difficulty="normal"]')?.click();
    expect(root.querySelector('.aj-chip-saved')).toBeNull();
    expect(root.querySelector('.aj-lockout')).toBeNull();
    expect(root.querySelector('.aj-boss.active')?.classList.contains('defeated')).toBe(false);
  });

  it('draws each difficulty as its own crest, Mythic locked', () => {
    journal.openJournal(SMITH_HEART_DUNGEON, HEAT_GUARDIAN, 'heroic');
    for (const entry of ['normal', 'heroic', 'mythic']) {
      const button = root.querySelector(`.rbg-segmented [data-difficulty="${entry}"]`);
      expect(button?.classList.contains(`aj-tier-${entry}`)).toBe(true);
      expect(button?.querySelector('.aj-crest-wrap')?.getAttribute('aria-hidden')).toBe('true');
      // The name is real text, the crest decorative.
      expect(button?.querySelector('.aj-tier-name')?.textContent).toBe(
        entry === 'mythic' ? 'Mythic' : entry === 'heroic' ? 'Heroic' : 'Normal',
      );
    }
    expect(root.querySelectorAll('.aj-crest-lock')).toHaveLength(1);
    expect(root.querySelector('[data-difficulty="mythic"] .aj-crest-lock')).not.toBeNull();
    expect(root.querySelector('.rbg-segmented .active')?.classList.contains('aj-tier-heroic')).toBe(
      true,
    );
    // The arrow keys still rove the crests.
    const heroic = root.querySelector<HTMLButtonElement>('[data-difficulty="heroic"]');
    heroic?.focus();
    heroic?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(tier()).toBe('mythic');
    expect(document.activeElement?.getAttribute('data-difficulty')).toBe('mythic');
  });

  describe('the boss search', () => {
    const field = () => root.querySelector('.aj-search-input') as HTMLInputElement;
    const type = (text: string) => {
      field().value = text;
      field().dispatchEvent(new Event('input', { bubbles: true }));
    };
    const key = (k: string) =>
      field().dispatchEvent(
        new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }),
      );
    const hits = () =>
      [...root.querySelectorAll<HTMLElement>('.aj-search-hit')].map(
        (hit) => hit.querySelector('.aj-search-name')?.textContent,
      );
    const sanctumKeys = () => journalInstance('gravewyrm_sanctum')?.source.bossKeys ?? [];

    it('sits at the top of the list as a plain text input, so no game key fires while typing', () => {
      journal.openJournal(SMITH_HEART_DUNGEON, HEAT_GUARDIAN, 'normal');
      const input = root.querySelector('.aj-nav .aj-search .aj-search-input');
      // src/game/input.ts drops every keydown while an INPUT holds the focus.
      expect(input?.tagName).toBe('INPUT');
      expect(input?.getAttribute('type')).toBe('search');
      expect(input?.getAttribute('aria-label')).toBe('Search bosses');
      expect(input?.getAttribute('role')).toBe('combobox');
    });

    it('lists matching bosses with portrait and instance, accent and case blind', () => {
      journal.openJournal(SMITH_HEART_DUNGEON, HEAT_GUARDIAN, 'normal');
      type('IGNÁZ');
      expect(root.querySelector('.aj-nav')?.classList.contains('aj-searching')).toBe(true);
      expect(hits()).toEqual(['Ignazhar, the Unquenchable']);
      const hit = root.querySelector('.aj-search-hit');
      expect(hit?.querySelector('.aj-search-instance')?.textContent).toBe("The Smith's Heart");
      expect(hit?.querySelector('.aj-boss-portrait img')?.getAttribute('src')).toBeTruthy();
      expect(hit?.getAttribute('role')).toBe('option');
      // An instance's name lists every boss in it.
      type('sanctum');
      expect(hits()).toHaveLength(sanctumKeys().length);
    });

    it('says when nothing matches', () => {
      journal.openJournal(SMITH_HEART_DUNGEON, HEAT_GUARDIAN, 'normal');
      type('zzqx');
      expect(root.querySelector('.aj-search-empty')?.textContent).toBe('No bosses found');
      expect(root.querySelector('.aj-search-hit')).toBeNull();
      expect(field().getAttribute('aria-expanded')).toBe('false');
    });

    it('walks the results with the arrows and opens one with Enter', () => {
      journal.openJournal(SMITH_HEART_DUNGEON, HEAT_GUARDIAN, 'normal');
      type('sanctum');
      key('ArrowDown');
      key('ArrowDown');
      const second = root.querySelectorAll('.aj-search-hit')[1];
      expect(second.classList.contains('active')).toBe(true);
      expect(field().getAttribute('aria-activedescendant')).toBe(second.id);
      key('Enter');
      expect(selected()).toBe(sanctumKeys()[1]);
      // The pick clears the search and the list returns.
      expect(field().value).toBe('');
      expect(root.querySelector('.aj-nav')?.classList.contains('aj-searching')).toBe(false);
      expect(document.activeElement?.getAttribute('data-focus-key')).toBe(
        `boss:gravewyrm_sanctum:${sanctumKeys()[1]}`,
      );
    });

    it('opens a result on a click; Escape and the clear button empty the field', () => {
      journal.openJournal(SMITH_HEART_DUNGEON, HEAT_GUARDIAN, 'normal');
      type('korzul');
      root.querySelector<HTMLElement>('.aj-search-hit')?.click();
      expect(selected()).toBe(sanctumKeys().at(-1));
      type('korzul');
      key('Escape');
      expect(field().value).toBe('');
      expect(root.querySelector('.aj-search-hit')).toBeNull();
      type('korzul');
      root.querySelector<HTMLButtonElement>('[data-search-clear]')?.click();
      expect(field().value).toBe('');
      expect(root.querySelector('.aj-nav')?.classList.contains('aj-searching')).toBe(false);
      expect(root.querySelector('[data-search-clear]')?.getAttribute('aria-label')).toBe(
        'Clear the search',
      );
    });

    it('announces the count in one persistent live region, and reopens on the list', () => {
      journal.openJournal(SMITH_HEART_DUNGEON, HEAT_GUARDIAN, 'normal');
      const status = root.querySelector('[data-search-status]');
      expect(status?.getAttribute('role')).toBe('status');
      type('sanctum');
      expect(status?.textContent).toBe(`${sanctumKeys().length} bosses found`);
      type('zzqx');
      // The same node, its words changed in place.
      expect(root.querySelector('[data-search-status]')).toBe(status);
      expect(status?.textContent).toBe('No bosses found');
      // An arrow move flips the highlight without touching the count.
      type('sanctum');
      const first = root.querySelector('.aj-search-hit');
      key('ArrowDown');
      expect(root.querySelector('.aj-search-hit')).toBe(first);
      expect(first?.getAttribute('aria-selected')).toBe('true');
      journal.close();
      journal.toggle();
      expect(field().value).toBe('');
      expect(root.querySelector('.aj-nav')?.classList.contains('aj-searching')).toBe(false);
    });

    it('keeps the query through a repaint of the window', () => {
      journal.openJournal(SMITH_HEART_DUNGEON, HEAT_GUARDIAN, 'normal');
      type('aurora');
      journal.relocalize();
      expect(field().value).toBe('aurora');
      expect(hits()).toEqual(['Aurora, the Silent Winter']);
    });
  });

  describe('the Loot filter', () => {
    const sanctum = () => {
      const found = journalInstance('gravewyrm_sanctum');
      if (!found) throw new Error('no Gravewyrm Sanctum journal');
      return found;
    };
    const finalKey = () => sanctum().source.bossKeys.at(-1) ?? '';
    const openLoot = () => {
      journal.openJournal('gravewyrm_sanctum', undefined, 'heroic');
      root.querySelector<HTMLButtonElement>(`.aj-boss[data-boss="${finalKey()}"]`)?.click();
      root.querySelector<HTMLButtonElement>('[data-tab="loot"]')?.click();
    };
    // The option the markup marks (happy-dom's select.value ignores it).
    const picked = (sel: string) =>
      root.querySelector(`${sel} option[selected]`)?.getAttribute('value');
    const items = () =>
      [...root.querySelectorAll<HTMLElement>('.aj-loot-row')].map((row) => row.dataset.itemId);
    const change = (sel: string, value: string) => {
      const select = root.querySelector(sel) as HTMLSelectElement;
      select.value = value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    };

    it("opens on the character's class and specialization, showing only what it can use", () => {
      openLoot();
      expect(selected()).toBe(finalKey());
      expect(picked('[data-loot-class]')).toBe('paladin');
      expect(picked('[data-loot-spec]')).toBe('holy');
      const all = journalLootView(sanctum(), finalKey(), 'boss', 'heroic', null);
      const holy = journalLootView(sanctum(), finalKey(), 'boss', 'heroic', {
        cls: 'paladin',
        spec: 'holy',
      });
      expect(items()).toEqual(holy.sections[0].rows.map((r) => r.itemId));
      expect(items().length).toBeLessThan(all.total);
      expect(root.querySelector('.aj-loot-hidden')?.textContent).toMatch(
        /more drops? (are|is) for/,
      );
      // Each drop is still a bag slot with the real item tooltip.
      expect(root.querySelector('.aj-loot-row .ui-socket--bag')).not.toBeNull();
    });

    it('shows every drop for All classes and switches specialization', () => {
      openLoot();
      change('[data-loot-class]', '');
      expect(items()).toHaveLength(
        journalLootView(sanctum(), finalKey(), 'boss', 'heroic', null).total,
      );
      expect(root.querySelector<HTMLSelectElement>('[data-loot-spec]')?.disabled).toBe(true);
      expect(root.querySelector('.aj-loot-hidden')).toBeNull();
      change('[data-loot-class]', 'mage');
      expect(picked('[data-loot-spec]')).toBe('');
      change('[data-loot-spec]', 'fire');
      expect(items()).toEqual(
        journalLootView(sanctum(), finalKey(), 'boss', 'heroic', {
          cls: 'mage',
          spec: 'fire',
        }).sections[0].rows.map((r) => r.itemId),
      );
    });

    it('reads the whole instance boss by boss', () => {
      openLoot();
      change('[data-loot-class]', '');
      root.querySelector<HTMLButtonElement>('[data-loot-scope="instance"]')?.click();
      expect(root.querySelector('[data-loot-scope="instance"]')?.getAttribute('aria-pressed')).toBe(
        'true',
      );
      const sections = root.querySelectorAll('.aj-loot-section');
      expect(sections.length).toBeGreaterThan(1);
      expect(sections[0].querySelector('.aj-loot-boss')?.textContent).toBeTruthy();
      const view = journalLootView(sanctum(), finalKey(), 'instance', 'heroic', null);
      expect(items()).toHaveLength(view.total);
    });

    it('keeps game keys away from a focused picker, Escape and Tab aside', () => {
      openLoot();
      const outside = vi.fn();
      document.body.addEventListener('keydown', outside);
      const select = root.querySelector('[data-loot-class]') as HTMLSelectElement;
      for (const k of ['ArrowDown', 'w', '1']) {
        select.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
      }
      expect(outside).not.toHaveBeenCalled();
      select.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(outside).toHaveBeenCalledTimes(1);
      document.body.removeEventListener('keydown', outside);
    });

    it('shows a clean empty card where a boss drops nothing', () => {
      journal.openJournal(SMITH_HEART_DUNGEON, HEAT_GUARDIAN, 'heroic');
      root.querySelector<HTMLButtonElement>('[data-tab="loot"]')?.click();
      expect(root.querySelector('.aj-loot-empty')?.textContent).toContain(
        'drops no items on Heroic',
      );
      // Nothing to narrow, so no class pickers; the scope stays.
      expect(root.querySelector('[data-loot-class]')).toBeNull();
      expect(root.querySelector('[data-loot-scope="instance"]')).not.toBeNull();
    });
  });
});

describe('the old party-frames guide button is gone', () => {
  it('has no opener in the party frames, the HUD or either entry document', () => {
    const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
    expect(read('src/ui/party_frames_painter.ts')).not.toContain('setGuideControl');
    expect(read('src/ui/hud.ts')).not.toMatch(
      /setGuideControl|raidBossGuideWindow|party-boss-guide/,
    );
    for (const entry of ['index.html', 'play.html']) {
      const html = read(entry);
      expect(html).not.toContain('raid-boss-guide-window');
      expect(html).toContain('id="adventure-journal-window"');
      expect(html).toContain('id="mm-journal"');
      expect(html).toContain('id="mobile-journal"');
      expect(html).toContain('id="tf-journal"');
    }
  });
});
