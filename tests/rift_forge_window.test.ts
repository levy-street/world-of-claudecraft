// @vitest-environment happy-dom
// The Rift Forge window (src/ui/hud/rift_forge/rift_forge_window.ts), the thin
// painter over rift_forge_view.ts.
//
// Pins: open renders the wallet, one card per band with the ladder and socket
// lines, and the buttons call the IWorld pair with the exact bag slot; a `false`
// outcome (the online mirror's refused / closed ack) renders a visible refusal
// line rather than silence; a riftForgeResult event maps its structured reason
// to the localized status line and re-reads the payload; worn bands render the
// unequip hint; close restores the opener focus.
//
// The Riftforged Band section (docs/design/riftforged-band.md): the forge
// offer, the band card with its socket / remove / rank-up controls, the
// transmute panel and the pattern shop, each button sending the exact
// RiftBandForgeRequest through IWorld.riftBandForge; riftBandForgeResult
// (routed through onResult) and a synchronous offline refusal both speak
// their reason; a worn band shows the unequip hint and no controls.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RIFT_ESSENCE_ITEM_ID, RIFT_GEM_IDS } from '../src/sim/content/rift/items';
import { riftBandItemLevel } from '../src/sim/rift/band_ladder';
import { createRiftGearInstance } from '../src/sim/rift/progression';
import {
  BEZEL_CLASP_ITEM_ID,
  RELEASING_SIGIL_ITEM_ID,
  RIFT_CORE_ITEM_ID,
  RIFT_SETTING_ITEM_IDS,
  RIFTFORGED_BAND_FRAME_ITEM_ID,
  RIFTFORGED_BAND_ITEM_ID,
  riftGemItemId,
  riftTransmuteKnownKey,
} from '../src/sim/rift/riftforged_band';
import type { RiftBandForgeRequest } from '../src/sim/rift/riftforged_forge_types';
import { createRiftforgedBandInstance } from '../src/sim/rift/riftforged_instance';
import type { InvSlot, SimEvent } from '../src/sim/types';
import { RiftForgeWindow, type RiftForgeWindowDeps } from '../src/ui/hud/rift_forge';
import type { IWorld } from '../src/world_api';

type Call = { cmd: string; itemId: string; arg?: string; slotIndex?: number };

describe('RiftForgeWindow', () => {
  let root: HTMLElement;
  let win: RiftForgeWindow;
  let calls: Call[];
  let inventory: InvSlot[];
  let outcome: boolean | { ok: boolean };
  let restored: (HTMLElement | null)[];
  let gear: ReturnType<typeof createRiftGearInstance>;
  let bandCalls: RiftBandForgeRequest[];
  let bandOutcome: boolean | { ok: boolean; op: string; reason?: string };
  let knownRecipes: string[];

  function world(): IWorld {
    return {
      inventory,
      equipment: {},
      equipmentInstances: {},
      cfg: { seed: 1, playerClass: 'warrior' },
      player: { name: 'Forgeproof', level: 20 },
      upgradeRiftItem: (itemId: string, target?: { slotIndex: number }) => {
        calls.push({ cmd: 'upgrade', itemId, slotIndex: target?.slotIndex });
        return outcome;
      },
      socketRiftGem: (itemId: string, gemId: string, target?: { slotIndex: number }) => {
        calls.push({ cmd: 'socket', itemId, arg: gemId, slotIndex: target?.slotIndex });
        return outcome;
      },
      riftBandForge: (req: RiftBandForgeRequest) => {
        bandCalls.push(req);
        return bandOutcome;
      },
      craftingIdentity: { synced: true, knownRecipes },
    } as unknown as IWorld;
  }

  function deps(overrides: Partial<RiftForgeWindowDeps> = {}): RiftForgeWindowDeps {
    return {
      root: () => root,
      world,
      closeOthers: () => {},
      captureFocus: () => document.getElementById('opener'),
      restoreFocus: (target) => void restored.push(target),
      itemTooltip: () => '<div>tip</div>',
      attachTooltip: () => {},
      ...overrides,
    };
  }

  it('identifies an enhanced same-shell copy before spending Essence', () => {
    const enhanced = {
      ...gear.instance,
      lootQuality: {
        version: 1 as const,
        tier: 4 as const,
        weights: [900, 100, 250, 750, 500] as [number, number, number, number, number],
      },
    };
    inventory.push({ itemId: gear.itemId, count: 1, instance: enhanced });
    win.open();
    const rows = legacyRows();
    expect(rows).toHaveLength(2);
    expect(rows[0].querySelector('.loot-quality-badge')).toBeNull();
    expect(rows[1].textContent).toContain('Transcendent');
    expect(rows[1].textContent).toContain('Item Level 37');
    expect(rows[1].querySelector('[data-upgrade]')?.textContent).toContain('38');
  });

  beforeEach(() => {
    document.body.innerHTML =
      '<button id="opener"></button><div id="rift-forge-window" class="window panel"></div>';
    root = document.getElementById('rift-forge-window') as HTMLElement;
    calls = [];
    bandCalls = [];
    bandOutcome = { ok: true, op: 'forge' };
    knownRecipes = [];
    restored = [];
    outcome = { ok: true };
    gear = createRiftGearInstance('window-test', 'S', 'warrior', 1);
    inventory = [
      { itemId: 'linen_cloth', count: 2 },
      { itemId: gear.itemId, count: 1, instance: gear.instance },
      { itemId: RIFT_ESSENCE_ITEM_ID, count: 9 },
      { itemId: RIFT_GEM_IDS[2], count: 1 },
    ];
    win = new RiftForgeWindow(deps());
  });

  afterEach(() => {
    win.close();
    document.body.innerHTML = '';
  });

  const text = () => root.textContent ?? '';
  /** The legacy band cards only (the band section's cards ride .rf-ring too). */
  const legacyRows = () =>
    [...root.querySelectorAll('.rf-ring')].filter((el) => !el.closest('.rf-band'));

  it('opens with the wallet, one band card, the ladder line, and both forge controls', () => {
    win.open();
    expect(win.isOpen).toBe(true);
    expect(root.getAttribute('role')).toBe('dialog');
    expect(text()).toContain('Rift Forge');
    expect(text()).toContain('Rift Essence: 9');
    expect(legacyRows()).toHaveLength(1);
    expect(text()).toContain('Rift upgrade 0/5');
    expect(text()).toContain('Rift gems 0/2');
    // The ladder line: the band's item level now, and what the next essence
    // step buys, quoted from band_ladder.ts.
    expect(text()).toContain(`Item Level ${riftBandItemLevel('S', 0)}`);
    expect(root.querySelector('[data-upgrade]')?.textContent).toContain(
      `Upgrade to item level ${riftBandItemLevel('S', 1)} (2 essence)`,
    );
    expect(root.querySelector<HTMLButtonElement>('[data-upgrade]')?.disabled).toBe(false);
    // Only the owned gem is offered, labelled with the rating its colour grants.
    const gemPick = root.querySelector<HTMLSelectElement>('[data-gem]');
    expect([...(gemPick?.options ?? [])].map((o) => o.value)).toEqual([RIFT_GEM_IDS[2]]);
    expect(gemPick?.options[0]?.textContent).toContain('+12 Hit Rating');
    expect(text()).not.toContain('replaces the oldest');
    expect(document.activeElement).toBe(root.querySelector('[data-close]'));
  });

  it('routes the buttons to the IWorld pair with the exact bag slot and the picked gem', async () => {
    win.open();
    // Each click holds the controls until its result event lands (the
    // double-spend pin below), so the sim's event is fed back between clicks.
    const settle = (action: 'upgrade' | 'socket') =>
      win.onResult({ type: 'riftForgeResult', pid: 1, ok: true, action, itemId: gear.itemId });
    root.querySelector<HTMLButtonElement>('[data-upgrade]')?.click();
    await Promise.resolve();
    settle('upgrade');
    root.querySelector<HTMLButtonElement>('[data-socket]')?.click();
    await Promise.resolve();
    settle('socket');
    expect(calls).toEqual([
      { cmd: 'upgrade', itemId: gear.itemId, slotIndex: 1 },
      { cmd: 'socket', itemId: gear.itemId, arg: RIFT_GEM_IDS[2], slotIndex: 1 },
    ]);
  });

  it('keeps the gem picker on a full band and names the gem the next socket replaces', () => {
    gear.instance.rift?.gems.push(RIFT_GEM_IDS[0], RIFT_GEM_IDS[1]);
    win.open();
    expect(text()).toContain('Rift gems 2/2');
    expect(root.querySelector('[data-socket]')).not.toBeNull();
    expect(text()).toContain('replaces the oldest, Crimson Rift Gem');
  });

  it('turns a false outcome (closed or refused wire) into a visible refusal line', async () => {
    outcome = false;
    win.open();
    root.querySelector<HTMLButtonElement>('[data-upgrade]')?.click();
    await Promise.resolve();
    await Promise.resolve();
    const status = root.querySelector('.rf-status');
    expect(status?.classList.contains('rf-status-error')).toBe(true);
    expect(status?.getAttribute('role')).toBe('alert');
    expect(status?.textContent).toContain('The forge refused');
  });

  it('releases a synchronous refusal (the offline Sim answer) and speaks its reason', async () => {
    // too_far and dead are returned, never emitted: without this arm the row
    // would sit disabled until the 6 s backstop with nothing said.
    outcome = { ok: false, reason: 'too_far' } as unknown as { ok: boolean };
    win.open();
    root.querySelector<HTMLButtonElement>('[data-upgrade]')?.click();
    await Promise.resolve();
    await Promise.resolve();
    expect(root.querySelector('.rf-status')?.textContent).toContain('too far from the Rift Forge');
    expect(root.querySelector<HTMLButtonElement>('[data-upgrade]')?.disabled).toBe(false);
  });

  it('names the destroyed gem when a socket on a full band replaced it', () => {
    win.open();
    win.onResult({
      type: 'riftForgeResult',
      pid: 1,
      ok: true,
      action: 'socket',
      itemId: gear.itemId,
      replacedGem: RIFT_GEM_IDS[0],
    } as Extract<SimEvent, { type: 'riftForgeResult' }>);
    expect(root.querySelector('.rf-status')?.textContent).toContain(
      'Crimson Rift Gem was destroyed',
    );
  });

  it('maps a riftForgeResult reason to the status line and re-reads the payload', () => {
    win.open();
    if (gear.instance.rift) gear.instance.rift.upgradeLevel = 2;
    const refused: SimEvent = {
      type: 'riftForgeResult',
      pid: 1,
      ok: false,
      action: 'upgrade',
      itemId: gear.itemId,
      reason: 'insufficient_essence',
    };
    win.onResult(refused as Extract<SimEvent, { type: 'riftForgeResult' }>);
    expect(root.querySelector('.rf-status')?.textContent).toContain('Not enough Rift Essence');
    expect(text()).toContain('Rift upgrade 2/5');
    const done: SimEvent = {
      type: 'riftForgeResult',
      pid: 1,
      ok: true,
      action: 'socket',
      itemId: gear.itemId,
    };
    win.onResult(done as Extract<SimEvent, { type: 'riftForgeResult' }>);
    const status = root.querySelector('.rf-status');
    expect(status?.classList.contains('rf-status-error')).toBe(false);
    expect(status?.textContent).toContain('Socketed a gem into');
  });

  it('renders a worn band with the unequip hint and no controls, and the empty state', () => {
    const worn = new RiftForgeWindow(
      deps({
        world: () =>
          ({
            ...world(),
            inventory: [],
            equipment: { ring1: gear.itemId },
            equipmentInstances: { ring1: gear.instance },
          }) as unknown as IWorld,
      }),
    );
    worn.open();
    expect(root.querySelector('.rf-ring-worn')).not.toBeNull();
    expect(text()).toContain('Unequip it to forge');
    expect(root.querySelector('[data-upgrade]')).toBeNull();
    worn.close();
    // With no legacy band the old empty line (which promised a first-clear
    // band mint) is gone: the band section's forge offer is what shows.
    const empty = new RiftForgeWindow(
      deps({ world: () => ({ ...world(), inventory: [] }) as unknown as IWorld }),
    );
    empty.open();
    expect(root.querySelector('.lb-empty')).toBeNull();
    expect(legacyRows()).toHaveLength(0);
    expect(text()).toContain('Forge a Riftforged Band from a Rift Core and a Band Frame.');
    empty.close();
  });

  it('quotes the Riftwright greeting with the class spliced in', () => {
    win.open();
    const greeting = root.querySelector('.rf-greeting')?.textContent ?? '';
    expect(greeting).toContain('Win the race at each rank and return for its Core');
    expect(greeting).not.toContain('$C');
  });

  it('holds the controls from the click until the result event lands (no double spend)', async () => {
    let resolveAck: (ok: boolean) => void = () => {};
    outcome = new Promise<boolean>((resolve) => {
      resolveAck = resolve;
    }) as unknown as { ok: boolean };
    win.open();
    const upgrade = () => root.querySelector<HTMLButtonElement>('[data-upgrade]');
    upgrade()?.click();
    await Promise.resolve();
    // The row re-rendered disabled while the ack is pending; a second click
    // (on the fresh button) sends nothing.
    expect(upgrade()?.disabled).toBe(true);
    upgrade()?.click();
    await Promise.resolve();
    expect(calls).toHaveLength(1);
    resolveAck(true);
    await Promise.resolve();
    await Promise.resolve();
    // A true ack alone does not release: the bags are still the old ones.
    expect(upgrade()?.disabled).toBe(true);
    win.onResult({
      type: 'riftForgeResult',
      pid: 1,
      ok: true,
      action: 'upgrade',
      itemId: gear.itemId,
      upgradeLevel: 1,
    } as Extract<SimEvent, { type: 'riftForgeResult' }>);
    expect(upgrade()?.disabled).toBe(false);
    upgrade()?.click();
    expect(calls).toHaveLength(2);
  });

  it('close restores focus to the opener and is idempotent', () => {
    win.open();
    win.close();
    expect(win.isOpen).toBe(false);
    expect(restored).toEqual([document.getElementById('opener')]);
    win.close();
    expect(restored).toHaveLength(1);
  });

  describe('the Riftforged Band section', () => {
    const amberB = riftGemItemId('amber', 'B');
    const onyxD = riftGemItemId('onyx', 'D');
    const crimsonB = riftGemItemId('crimson', 'B');
    const band = (
      rank: 'C' | 'B' | 'A' | 'S' = 'C',
      gems: (string | null)[] = [null, null, null, null],
    ) => {
      const instance = createRiftforgedBandInstance(1);
      instance.riftBand = { rank, gems };
      return instance;
    };
    const bandSection = () => root.querySelector('.rf-band') as HTMLElement;
    const btn = (sel: string) => root.querySelector<HTMLButtonElement>(sel);
    const settle = (op: string) =>
      win.onResult({ type: 'riftBandForgeResult', pid: 1, ok: true, op } as Extract<
        SimEvent,
        { type: 'riftBandForgeResult' }
      >);

    it('offers the forge with a Core and a Frame and sends the picked Frame slot', async () => {
      inventory = [
        { itemId: RIFT_CORE_ITEM_ID, count: 1 },
        { itemId: RIFTFORGED_BAND_FRAME_ITEM_ID, count: 1 },
        {
          itemId: RIFTFORGED_BAND_FRAME_ITEM_ID,
          count: 1,
          instance: { rolled: { stats: {}, masterwork: true } },
        },
      ];
      win.open();
      expect(bandSection().textContent).toContain('Rift Core: ready');
      const frames = root.querySelector<HTMLSelectElement>('[data-frame]');
      // Newest Frame first, masterwork named.
      expect(frames?.options[0]?.value).toBe('2');
      expect(frames?.options[0]?.textContent).toContain('masterwork');
      expect(btn('[data-band-forge]')?.disabled).toBe(false);
      btn('[data-band-forge]')?.click();
      await Promise.resolve();
      expect(bandCalls).toEqual([{ op: 'forge', frameSlot: 2 }]);
    });

    it('shows the Legendary and previews losses before spending the chosen Frame', async () => {
      const instance = band('S');
      instance.riftBand!.masterwork = true;
      inventory = [
        { itemId: RIFTFORGED_BAND_ITEM_ID, count: 1, instance },
        { itemId: RIFTFORGED_BAND_FRAME_ITEM_ID, count: 1 },
        { itemId: RIFT_ESSENCE_ITEM_ID, count: 10 },
      ];
      win.open();
      expect(bandSection().textContent).toContain('Band of Transcendence');
      expect(bandSection().textContent).toContain('You will lose the masterwork bonus');
      expect(btn('[data-reframe]')?.disabled).toBe(false);
      btn('[data-reframe]')?.click();
      await Promise.resolve();
      expect(bandCalls).toEqual([{ op: 'reframe', frameSlot: 1, preview: '0:1:0:0' }]);
    });

    it('disables the forge without a Core, and names the missing Frame', () => {
      inventory = [];
      win.open();
      expect(bandSection().textContent).toContain('Rift Core: missing');
      expect(bandSection().textContent).toContain('Band Frame: missing');
      expect(btn('[data-band-forge]')?.disabled).toBe(true);
    });

    it('paints the band card and routes insert, remove and rank-up with exact sockets', async () => {
      inventory = [
        {
          itemId: RIFTFORGED_BAND_ITEM_ID,
          count: 1,
          instance: band('C', [amberB, null, null, null]),
        },
        { itemId: onyxD, count: 1 },
        { itemId: BEZEL_CLASP_ITEM_ID, count: 1 },
        { itemId: RELEASING_SIGIL_ITEM_ID, count: 1 },
        { itemId: RIFT_SETTING_ITEM_IDS.B, count: 1 },
        { itemId: 'condensed_rift_core', count: 1 },
        { itemId: RIFT_ESSENCE_ITEM_ID, count: 10 },
      ];
      win.open();
      const card = root.querySelector('.rf-band-card')?.textContent ?? '';
      expect(card).toContain('Rank C');
      expect(card).toContain('Item Level 27');
      expect(card).toContain('+4 Stamina');
      expect(card).toContain('+4 Strength');
      expect(card).toContain('Holds gems up to rank B');
      expect(card).toContain('Rank up to B');
      expect(btn('[data-forge]')).toBeNull();
      expect(btn('[data-band-forge]')).toBeNull();
      expect(text()).toContain('Bezel Clasp: 1');
      // Socket 0 holds the amber gem (remove at the B fee); socket 1 takes onyx.
      expect(btn('[data-band-remove="0"]')?.textContent).toContain('Remove (2 essence)');
      const pick = root.querySelector<HTMLSelectElement>('[data-band-insert-gem="1"]');
      expect([...(pick?.options ?? [])].map((o) => o.value)).toEqual([onyxD]);
      expect(pick?.options[0]?.textContent).toContain('1 essence');
      // The secondary sockets have nothing that fits.
      expect(root.querySelector('[data-band-insert-gem="2"]')).toBeNull();
      expect(text()).toContain('No fitting gems in your bags');
      btn('[data-band-insert="1"]')?.click();
      await Promise.resolve();
      settle('insert');
      btn('[data-band-remove="0"]')?.click();
      await Promise.resolve();
      settle('remove');
      btn('[data-band-rankup]')?.click();
      await Promise.resolve();
      settle('rankUp');
      expect(bandCalls).toEqual([
        { op: 'insert', socket: 1, gemId: onyxD },
        { op: 'remove', socket: 0 },
        { op: 'rankUp' },
      ]);
    });

    it('disables insert without a clasp, remove without a sigil, rank-up without the Setting', () => {
      inventory = [
        {
          itemId: RIFTFORGED_BAND_ITEM_ID,
          count: 1,
          instance: band('C', [amberB, null, null, null]),
        },
        { itemId: onyxD, count: 1 },
        { itemId: RIFT_ESSENCE_ITEM_ID, count: 10 },
      ];
      win.open();
      expect(btn('[data-band-insert="1"]')?.disabled).toBe(true);
      expect(btn('[data-band-remove="0"]')?.disabled).toBe(true);
      expect(btn('[data-band-rankup]')?.disabled).toBe(true);
    });

    it('says the top rank has no rank-up', () => {
      inventory = [{ itemId: RIFTFORGED_BAND_ITEM_ID, count: 1, instance: band('S') }];
      win.open();
      expect(btn('[data-band-rankup]')).toBeNull();
      expect(text()).toContain('Highest rank reached');
    });

    it('shows a worn band with the unequip hint and no band controls', () => {
      inventory = [
        { itemId: onyxD, count: 1 },
        { itemId: BEZEL_CLASP_ITEM_ID, count: 1 },
        { itemId: RIFT_ESSENCE_ITEM_ID, count: 10 },
      ];
      const worn = new RiftForgeWindow(
        deps({
          world: () =>
            ({
              ...world(),
              equipment: { ring1: RIFTFORGED_BAND_ITEM_ID },
              equipmentInstances: { ring1: band('C', [amberB, null, null, null]) },
            }) as unknown as IWorld,
        }),
      );
      worn.open();
      const card = root.querySelector('.rf-band-card.rf-ring-worn');
      expect(card?.textContent).toContain('Unequip it to forge');
      expect(root.querySelector('[data-band-remove]')).toBeNull();
      expect(root.querySelector('[data-band-insert]')).toBeNull();
      expect(root.querySelector('[data-band-rankup]')).toBeNull();
      worn.close();
    });

    it('maps a riftBandForgeResult reason and done line to the status', () => {
      inventory = [{ itemId: RIFTFORGED_BAND_ITEM_ID, count: 1, instance: band() }];
      win.open();
      win.onResult({
        type: 'riftBandForgeResult',
        pid: 1,
        ok: false,
        op: 'insert',
        reason: 'no_clasp',
      } as Extract<SimEvent, { type: 'riftBandForgeResult' }>);
      const status = root.querySelector('.rf-status');
      expect(status?.textContent).toContain('You need a Bezel Clasp.');
      expect(status?.classList.contains('rf-status-error')).toBe(true);
      win.onBandResult({
        type: 'riftBandForgeResult',
        pid: 1,
        ok: true,
        op: 'transmute',
        gemId: onyxD,
        resultItemId: amberB,
      } as Extract<SimEvent, { type: 'riftBandForgeResult' }>);
      expect(root.querySelector('.rf-status')?.textContent).toContain(
        'Transmuted Cracked Onyx Rift Gem into Uncut Amber Rift Gem.',
      );
      win.onBandResult({
        type: 'riftBandForgeResult',
        pid: 1,
        ok: false,
        op: 'forge',
        reason: 'something_new',
      } as Extract<SimEvent, { type: 'riftBandForgeResult' }>);
      expect(root.querySelector('.rf-status')?.textContent).toContain('The forge refused');
    });

    it('skips the done line when the event lacks a field the sentence names', () => {
      inventory = [{ itemId: RIFTFORGED_BAND_ITEM_ID, count: 1, instance: band() }];
      win.open();
      const done = (ev: Record<string, unknown>) =>
        win.onBandResult({ type: 'riftBandForgeResult', pid: 1, ok: true, ...ev } as Extract<
          SimEvent,
          { type: 'riftBandForgeResult' }
        >);
      const status = () => root.querySelector('.rf-status')?.textContent ?? '';
      for (const ev of [
        { op: 'insert' },
        { op: 'remove' },
        { op: 'rankUp' },
        { op: 'transmute', gemId: onyxD },
        { op: 'transmute', resultItemId: amberB },
        { op: 'buyPattern' },
      ]) {
        done(ev);
        expect(status(), JSON.stringify(ev)).toBe('');
      }
      // The complete events still speak, and forge names nothing.
      done({ op: 'insert', gemId: onyxD });
      expect(status()).toBe('Socketed Cracked Onyx Rift Gem.');
      done({ op: 'rankUp', rank: 'B' });
      expect(status()).toBe('Your band is now rank B.');
      done({ op: 'forge' });
      expect(status()).toBe('Forged your Riftforged Band.');
    });

    it('speaks a synchronous offline refusal and releases the controls', async () => {
      bandOutcome = { ok: false, op: 'forge', reason: 'too_far' };
      inventory = [
        { itemId: RIFT_CORE_ITEM_ID, count: 1 },
        { itemId: RIFTFORGED_BAND_FRAME_ITEM_ID, count: 1 },
      ];
      win.open();
      btn('[data-band-forge]')?.click();
      await Promise.resolve();
      await Promise.resolve();
      expect(root.querySelector('.rf-status')?.textContent).toContain(
        'too far from the Rift Forge',
      );
      expect(btn('[data-band-forge]')?.disabled).toBe(false);
    });

    it('turns a false band ack into the visible refusal line', async () => {
      bandOutcome = false;
      inventory = [
        { itemId: RIFT_CORE_ITEM_ID, count: 1 },
        { itemId: RIFTFORGED_BAND_FRAME_ITEM_ID, count: 1 },
      ];
      win.open();
      btn('[data-band-forge]')?.click();
      await Promise.resolve();
      await Promise.resolve();
      expect(root.querySelector('.rf-status')?.textContent).toContain('The forge refused');
    });

    it('transmutes only into learned colours and repaints the fee on a gem change', async () => {
      knownRecipes = [riftTransmuteKnownKey('amber')];
      inventory = [
        { itemId: onyxD, count: 2 },
        { itemId: crimsonB, count: 1 },
        { itemId: RIFT_ESSENCE_ITEM_ID, count: 10 },
      ];
      win.open();
      const gemPick = root.querySelector<HTMLSelectElement>('[data-band-tm-gem]');
      const colourPick = root.querySelector<HTMLSelectElement>('[data-band-tm-colour]');
      expect([...(gemPick?.options ?? [])].map((o) => o.value)).toEqual([onyxD, crimsonB]);
      expect(gemPick?.options[0]?.textContent).toContain('(2)');
      // A D gem never becomes a secondary colour; unlearned colours are disabled.
      const colours = [...(colourPick?.options ?? [])];
      expect(colours.map((o) => o.value)).toEqual(['amber', 'ivory', 'violet', 'golden']);
      expect(colours.find((o) => o.value === 'ivory')?.disabled).toBe(true);
      expect(colours.find((o) => o.value === 'ivory')?.textContent).toContain(
        'pattern not learned',
      );
      expect(colourPick?.value).toBe('amber');
      expect(root.querySelector('[data-band-tm-fee]')?.textContent).toBe('2 essence');
      // Switch to the B crimson gem: the colour list and fee follow in place.
      if (gemPick) gemPick.value = crimsonB;
      gemPick?.dispatchEvent(new Event('change'));
      expect(root.querySelector('[data-band-tm-fee]')?.textContent).toBe('5 essence');
      const after = [
        ...(root.querySelector<HTMLSelectElement>('[data-band-tm-colour]')?.options ?? []),
      ];
      expect(after.map((o) => o.value)).not.toContain('crimson');
      expect(after).toHaveLength(7);
      expect(btn('[data-band-transmute]')?.disabled).toBe(false);
      btn('[data-band-transmute]')?.click();
      await Promise.resolve();
      expect(bandCalls).toEqual([{ op: 'transmute', gemId: crimsonB, colour: 'amber' }]);
    });

    it('disables the transmute when no target is learned, and says when there are no gems', () => {
      inventory = [
        { itemId: onyxD, count: 1 },
        { itemId: RIFT_ESSENCE_ITEM_ID, count: 10 },
      ];
      win.open();
      expect(btn('[data-band-transmute]')?.disabled).toBe(true);
      win.close();
      inventory = [];
      win.open();
      expect(btn('[data-band-transmute]')).toBeNull();
      expect(text()).toContain('No Rift gems in your bags to transmute.');
    });

    it('sells the eight patterns for 40 essence and sends the colour', async () => {
      knownRecipes = [riftTransmuteKnownKey('violet')];
      inventory = [{ itemId: RIFT_ESSENCE_ITEM_ID, count: 40 }];
      win.open();
      const rows = root.querySelectorAll('.rf-band-pattern');
      expect(rows).toHaveLength(8);
      expect(rows[0]?.textContent).toContain('Pattern: Transmute to Amber');
      expect(rows[0]?.textContent).toContain('40 essence');
      const learned = [...rows].filter((r) => r.textContent?.includes('Learned'));
      expect(learned).toHaveLength(1);
      expect(btn('[data-band-buy="azure"]')?.disabled).toBe(false);
      btn('[data-band-buy="azure"]')?.click();
      await Promise.resolve();
      expect(bandCalls).toEqual([{ op: 'buyPattern', colour: 'azure' }]);
      win.close();
      inventory = [{ itemId: RIFT_ESSENCE_ITEM_ID, count: 39 }];
      win.open();
      expect(btn('[data-band-buy="azure"]')?.disabled).toBe(true);
    });

    it('keeps the frame and insert picks, and the focus, across a mid-pick re-render', () => {
      const onyxC = riftGemItemId('onyx', 'C');
      inventory = [
        { itemId: RIFT_CORE_ITEM_ID, count: 1 },
        { itemId: RIFTFORGED_BAND_FRAME_ITEM_ID, count: 1 },
        { itemId: RIFTFORGED_BAND_FRAME_ITEM_ID, count: 1 },
      ];
      win.open();
      const frames = () => root.querySelector<HTMLSelectElement>('[data-frame]');
      // The default is the newest Frame; the player picks the older one.
      expect(frames()?.value).toBe('2');
      const framePick = expectEl(frames());
      framePick.value = '1';
      framePick.dispatchEvent(new Event('change'));
      framePick.focus();
      const scroller = expectEl(root.querySelector<HTMLElement>('.rf-body'));
      scroller.scrollTop = 75;
      // A loot pickup repaints the whole window (Hud.repaintOpenServiceWindows).
      inventory = [...inventory, { itemId: 'linen_cloth', count: 1 }];
      win.render();
      expect(frames()?.value).toBe('1');
      expect(document.activeElement).toBe(frames());
      expect(root.querySelector('.rf-body')).toBe(scroller);
      expect(scroller.scrollTop).toBe(75);

      // The band's empty socket: two fitting gems, the player picks the second.
      inventory = [
        { itemId: RIFTFORGED_BAND_ITEM_ID, count: 1, instance: band('C') },
        { itemId: onyxD, count: 1 },
        { itemId: onyxC, count: 1 },
        { itemId: BEZEL_CLASP_ITEM_ID, count: 1 },
        { itemId: RIFT_ESSENCE_ITEM_ID, count: 10 },
      ];
      win.render();
      const insertPick = () => root.querySelector<HTMLSelectElement>('[data-band-insert-gem="1"]');
      const defaultPick = expectEl(insertPick()).value;
      const other = [onyxD, onyxC].find((id) => id !== defaultPick) ?? onyxC;
      const gemPick = expectEl(insertPick());
      gemPick.value = other;
      gemPick.dispatchEvent(new Event('change'));
      gemPick.focus();
      inventory = [...inventory, { itemId: 'linen_cloth', count: 1 }];
      win.render();
      expect(insertPick()?.value).toBe(other);
      expect(document.activeElement).toBe(insertPick());
      // Socket 0 kept its own default: the pick is per socket.
      expect(root.querySelector<HTMLSelectElement>('[data-band-insert-gem="0"]')?.value).toBe(
        defaultPick,
      );
      // A pick that leaves the bags falls back to the first insertable gem.
      inventory = inventory.filter((slot) => slot.itemId !== other);
      win.render();
      expect(insertPick()?.value).toBe(defaultPick);
    });
  });
});

function expectEl<T extends Element>(el: T | null): T {
  if (!el) throw new Error('missing element');
  return el;
}
