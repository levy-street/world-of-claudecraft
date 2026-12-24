// @vitest-environment jsdom
// The Loot Settings painter: the leader's auto-greed control and the read-only
// rows a member sees.
import { describe, expect, it, vi } from 'vitest';
import type { LootSettingsModel } from '../src/ui/hud/loot/loot_settings_view';
import { renderLootSettingsWindow } from '../src/ui/hud/loot/loot_settings_window';
import { t } from '../src/ui/i18n';

const model = (over: Partial<LootSettingsModel> = {}): LootSettingsModel => ({
  isLeader: true,
  enabled: false,
  threshold: 'uncommon',
  looterPid: 0,
  looterName: 'Ashkandi',
  memberOptions: [{ pid: 1, name: 'Ashkandi' }],
  autoGreed: null,
  autoGreedReach: 'off',
  ...over,
});

function paint(m: LootSettingsModel) {
  const root = document.createElement('div');
  const deps = { onChange: vi.fn(), onAutoGreed: vi.fn(), onClose: vi.fn() };
  renderLootSettingsWindow(root, m, deps);
  const notes = [...root.querySelectorAll('.ls-note')].map((n) => n.textContent);
  return { root, deps, notes };
}

const NOTE = t('hudChrome.lootSettings.autoGreedNote');

describe('loot settings window: auto-greed', () => {
  it('offers the leader off plus the four qualities, labelled, with the active one selected', () => {
    const { root, notes } = paint(model({ autoGreed: 'epic', autoGreedReach: 'full' }));
    const select = root.querySelector<HTMLSelectElement>('#ls-auto-greed')!;
    expect([...select.options].map((o) => o.value)).toEqual([
      '',
      'uncommon',
      'rare',
      'epic',
      'legendary',
    ]);
    expect([...select.options].map((o) => o.textContent)).toEqual([
      'Off',
      'Up to Uncommon',
      'Up to Rare',
      'Up to Epic',
      'Up to Legendary',
    ]);
    expect(select.value).toBe('epic');
    const noteId = select.getAttribute('aria-describedby');
    expect(root.querySelector(`#${noteId}`)?.textContent).toBe(NOTE);
    expect(root.querySelector('label[for="ls-auto-greed"]')?.textContent).toBe(
      t('hudChrome.lootSettings.autoGreed'),
    );
    expect(notes).toEqual([NOTE]);
  });

  it('sends the chosen quality, and null for off, without touching the loot method', () => {
    const { root, deps } = paint(model());
    const select = root.querySelector<HTMLSelectElement>('#ls-auto-greed')!;
    for (const value of ['legendary', '']) {
      select.value = value;
      select.dispatchEvent(new Event('change'));
    }
    expect(deps.onAutoGreed.mock.calls).toEqual([['legendary'], [null]]);
    expect(deps.onChange).not.toHaveBeenCalled();
  });

  it('explains itself only while on, and never overstates it beside Master Loot', () => {
    const off = paint(model());
    expect(off.notes).toEqual([]);
    expect(off.root.querySelector('[aria-describedby]')).toBeNull();
    const on = (autoGreedReach: LootSettingsModel['autoGreedReach']) =>
      paint(model({ enabled: true, autoGreed: 'rare', autoGreedReach })).notes;
    expect(on('full')).toEqual([NOTE]);
    expect(on('belowMaster')).toEqual([t('hudChrome.lootSettings.autoGreedBelowMaster')]);
    expect(on('none')).toEqual([t('hudChrome.lootSettings.autoGreedNoEffect')]);
  });

  it('keeps keyboard focus on the control through the repaint its change causes', () => {
    const { root, deps } = paint(model({ enabled: true }));
    document.body.appendChild(root);
    for (const id of ['ls-method', 'ls-threshold', 'ls-auto-greed']) {
      const before = root.querySelector<HTMLSelectElement>(`#${id}`)!;
      before.focus();
      renderLootSettingsWindow(root, model({ enabled: true, autoGreed: 'rare' }), deps);
      expect(before.isConnected).toBe(false);
      expect(document.activeElement).toBe(root.querySelector(`#${id}`));
    }
    root.remove();
  });

  it('shows a member the active setting under either loot method, with nothing to edit', () => {
    for (const enabled of [false, true]) {
      const { root, notes } = paint(
        model({ isLeader: false, enabled, autoGreed: 'rare', autoGreedReach: 'full' }),
      );
      expect(root.querySelector('select')).toBeNull();
      const rows = [...root.querySelectorAll('.ls-ro')].map((r) => r.textContent);
      expect(rows).toContain(
        t('hudChrome.lootSettings.autoGreed') + t('hudChrome.lootSettings.autoGreedRare'),
      );
      expect(notes).toEqual([NOTE]);
    }
  });
});
