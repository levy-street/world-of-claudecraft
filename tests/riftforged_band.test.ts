// The Riftforged Band copy end to end (docs/design/riftforged-band.md): the
// pure stat / item level / sanitize module, the load arms that rebuild a band
// copy (worn, bags, buyback, bank, Materials Vault special rows), clone
// isolation, the public and eqi wire allowlists, item level and gearscore,
// the band and gem tooltip lines, auto-equip, and the transfer refusals.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { equippedInstanceWire } from '../server/equipped_instance_wire';
import { decodeEquippedInstancesWire } from '../src/net/equipped_instances_wire';
import { sanitizeBankState } from '../src/sim/bank';
import { ITEMS } from '../src/sim/data';
import { publicInstanceView } from '../src/sim/item_instance_transfer';
import { itemInstanceLevel } from '../src/sim/item_level';
import type { LootQualityDescriptor } from '../src/sim/loot_quality/types';
import { RIFT_GEM_RATING, RIFT_GEM_RATING_STAT } from '../src/sim/rift/band_ladder';
import { createRiftGearInstance } from '../src/sim/rift/progression';
import { rebuildRiftSlotOnLoad, sanitizeRiftCopyOnLoad } from '../src/sim/rift/rift_copy_load';
import {
  RIFT_BAND_RANKS,
  RIFT_GEM_DEFS,
  RIFT_GEM_ITEM_LEVEL_STEP,
  RIFTFORGED_BAND_BASE_ITEM_LEVEL,
  RIFTFORGED_BAND_GEM_CAP,
  RIFTFORGED_BAND_ITEM_ID,
  RIFTFORGED_BAND_STAMINA,
  riftforgedBandItemLevel,
  riftforgedBandStats,
  riftGemDef,
  sanitizeRiftforgedBandState,
} from '../src/sim/rift/riftforged_band';
import {
  createRiftforgedBandInstance,
  sanitizeRiftforgedBandInstance,
} from '../src/sim/rift/riftforged_instance';
import { Sim } from '../src/sim/sim';
import { tradeInfoFor } from '../src/sim/social/trade';
import { cloneItemInstancePayload, type ItemInstancePayload } from '../src/sim/types';
import { loadVaultSpecialRow } from '../src/sim/vault_slot_ops';
import { wornItemLevel } from '../src/ui/gear_score_view';
import { t } from '../src/ui/i18n';
import { itemCombatTooltipLines } from '../src/ui/item_combat_tooltip_view';
import { itemNumber, itemStatName } from '../src/ui/item_instance_tooltip';
import { itemLevelReadout } from '../src/ui/rift_band_tooltip';
import {
  lowestBandRankFor,
  riftforgedBandTooltipLines,
  riftforgedGemTooltipLines,
} from '../src/ui/riftforged_band_tooltip';

const BAND = RIFTFORGED_BAND_ITEM_ID;
const QUALITY_TIER_2: LootQualityDescriptor = { version: 1, tier: 2, weights: [1, 2, 3, 4, 5] };

/** A rank A band: S amber + A onyx in the mains, S crimson + B verdant in the secondaries. */
function rankABand(ownerId: number, extra: Partial<ItemInstancePayload> = {}): ItemInstancePayload {
  const raw: ItemInstancePayload = {
    boundTo: ownerId,
    riftBand: {
      rank: 'A',
      gems: ['rift_gem_amber_s', 'rift_gem_onyx', 'rift_gem_crimson_s', 'rift_gem_verdant_b'],
    },
    ...extra,
  };
  const clean = sanitizeRiftforgedBandInstance(raw, ownerId);
  if (!clean) throw new Error('fixture band refused');
  return clean;
}

describe('riftforged band: the pure stat line', () => {
  it('prices rank Stamina, masterwork, quality Stamina and every gem', () => {
    for (const rank of RIFT_BAND_RANKS) {
      expect(riftforgedBandStats({ rank, gems: [null, null, null, null] })).toEqual({
        sta: RIFTFORGED_BAND_STAMINA[rank],
      });
    }
    expect(RIFTFORGED_BAND_STAMINA).toEqual({ C: 4, B: 5, A: 6, S: 7 });
    expect(
      riftforgedBandStats({ rank: 'B', gems: [null, null, null, null], masterwork: true }, 3),
    ).toEqual({ sta: 5 + 1 + 3 });
    expect(
      riftforgedBandStats({
        rank: 'S',
        gems: ['rift_gem_amber_sss', 'rift_gem_violet_sss', 'rift_gem_crimson_sss', null],
      }),
    ).toEqual({ sta: 7, str: 8, int: 12, critRating: 21 });
    // A gem that grants Stamina stacks onto the rank line.
    expect(riftforgedBandStats({ rank: 'C', gems: ['rift_gem_onyx_d', null, null, null] })).toEqual(
      { sta: 4 + 2 },
    );
    // Unknown ids add nothing; a negative quality tier adds nothing.
    expect(riftforgedBandStats({ rank: 'C', gems: ['not_a_gem', null, null, null] }, -2)).toEqual({
      sta: 4,
    });
  });

  it('steps the item level by rank base plus each gem, colour-blind', () => {
    expect(RIFTFORGED_BAND_BASE_ITEM_LEVEL).toEqual({ C: 26, B: 30, A: 34, S: 38 });
    expect(RIFT_GEM_ITEM_LEVEL_STEP).toEqual({ D: 1, C: 1, B: 1, A: 2, S: 2, SS: 3, SSS: 4 });
    expect(riftforgedBandItemLevel({ rank: 'C', gems: [null, null, null, null] })).toBe(26);
    expect(
      riftforgedBandItemLevel({
        rank: 'S',
        gems: ['rift_gem_amber_sss', 'rift_gem_ivory_ss', 'rift_gem_azure_s', 'rift_gem_azure'],
      }),
    ).toBe(38 + 4 + 3 + 2 + 2);
    // Colour-blind: a main and a secondary gem of one rank step the same.
    expect(
      riftforgedBandItemLevel({ rank: 'B', gems: ['rift_gem_golden', null, null, null] }),
    ).toBe(riftforgedBandItemLevel({ rank: 'B', gems: [null, null, 'rift_gem_crimson', null] }));
  });
});

describe('riftforged band: sanitize rules', () => {
  it('refuses a bad rank or a non-object record', () => {
    for (const bad of [null, 'C', 7, {}, { rank: 'D' }, { rank: 'SS' }, { rank: 's' }]) {
      expect(sanitizeRiftforgedBandState(bad)).toBeNull();
    }
  });

  it('empties a wrong-kind, over-cap or unknown gem and pads the layout', () => {
    expect(
      sanitizeRiftforgedBandState({
        rank: 'C',
        gems: [
          'rift_gem_crimson_b', // secondary gem in a main socket
          'rift_gem_amber_a', // nonexistent id shape
          'rift_gem_azure_b', // fine: B secondary in a C band (cap B)
          'rift_gem_verdant', // A gem over the C cap
        ],
      }),
    ).toEqual({ rank: 'C', gems: [null, null, 'rift_gem_azure_b', null] });
    expect(sanitizeRiftforgedBandState({ rank: 'B', gems: ['rift_gem_amber'] })).toEqual({
      rank: 'B',
      gems: ['rift_gem_amber', null, null, null],
    });
    // Extra sockets are cut; masterwork survives only as the literal true.
    expect(
      sanitizeRiftforgedBandState({
        rank: 'S',
        gems: [null, null, null, null, 'rift_gem_amber'],
        masterwork: 'yes',
      }),
    ).toEqual({ rank: 'S', gems: [null, null, null, null] });
    expect(sanitizeRiftforgedBandState({ rank: 'S', gems: [], masterwork: true })?.masterwork).toBe(
      true,
    );
  });

  it('rebuilds the rolled line and owner, never trusting stored stats', () => {
    const clean = sanitizeRiftforgedBandInstance(
      {
        boundTo: 999,
        rolled: { quality: 'legendary', stats: { str: 500 } },
        riftBand: { rank: 'A', gems: ['rift_gem_amber_s', null, null, null], masterwork: true },
        lootQuality: QUALITY_TIER_2,
        signer: 'Forger',
      },
      7,
    );
    expect(clean).toEqual({
      boundTo: 7,
      riftBand: { rank: 'A', gems: ['rift_gem_amber_s', null, null, null], masterwork: true },
      lootQuality: QUALITY_TIER_2,
      rolled: { quality: 'epic', stats: { sta: 6 + 1 + 2, str: 6 } },
    });
  });
});

describe('riftforged band: the load dispatch', () => {
  it('routes band, legacy and plain copies to the right rebuild', () => {
    const band = rankABand(1);
    expect(sanitizeRiftCopyOnLoad(BAND, band, 4)?.boundTo).toBe(4);
    // A band shell with no record, or a corrupt one, rebuilds as an empty,
    // bound rank C band (never a statless shell that blocks a new Core).
    const empty = { rank: 'C', gems: [null, null, null, null] };
    const shell = sanitizeRiftCopyOnLoad(BAND, { enchant: 'x' }, 4);
    expect(shell?.boundTo).toBe(4);
    expect(shell?.riftBand).toEqual(empty);
    expect(shell?.rolled?.stats?.sta).toBe(4);
    expect(
      sanitizeRiftCopyOnLoad(BAND, { riftBand: { rank: 'Z', gems: [] } as never }, 4)?.riftBand,
    ).toEqual(empty);
    const bare: { itemId: string; instance?: ItemInstancePayload } = { itemId: BAND };
    expect(rebuildRiftSlotOnLoad(bare, 4)).toBe(true);
    expect(bare.instance?.riftBand).toEqual(empty);
    expect(bare.instance?.boundTo).toBe(4);
    // A band record on any other item is refused.
    expect(sanitizeRiftCopyOnLoad('seal_of_the_forgewall', band, 4)).toBeNull();
    // Legacy bands keep the legacy rebuild.
    const legacy = createRiftGearInstance('ev', 'S', 'warrior', 1, 2);
    expect(sanitizeRiftCopyOnLoad(legacy.itemId, legacy.instance, 4)?.rift?.upgradeLevel).toBe(2);
    // A plain copy is untouched (the caller clones it).
    expect(sanitizeRiftCopyOnLoad('seal_of_the_forgewall', { enchant: 'x' }, 4)).toBeUndefined();
  });
});

function freshSim(seed = 4242): Sim {
  const sim = new Sim({ seed, playerClass: 'warrior', autoEquip: false });
  sim.setPlayerLevel(20);
  return sim;
}

function restore(sim: Sim, mutate?: (state: Record<string, unknown>) => void) {
  const state = sim.serializeCharacter(sim.player.id) as unknown as Record<string, unknown>;
  if (!state) throw new Error('no state');
  const copy = JSON.parse(JSON.stringify(state)) as Record<string, unknown>;
  mutate?.(copy);
  const restored = new Sim({ seed: 4242, playerClass: 'warrior', noPlayer: true });
  const pid = restored.addPlayer('warrior', 'Restored', { state: copy as never });
  const meta = restored.players.get(pid);
  if (!meta) throw new Error('no restored meta');
  return { restored, pid, meta };
}

describe('riftforged band: character load round trips', () => {
  it('restores a worn band with identical stats and rebuilds a corrupt one empty', () => {
    const sim = freshSim();
    const band = rankABand(sim.player.id, { lootQuality: QUALITY_TIER_2 });
    sim.addItemInstance(BAND, band);
    sim.equipItem(BAND);
    expect(sim.equipment.ring1).toBe(BAND);
    const worn = sim.equipmentInstances.ring1;
    const critWorn = sim.player.critRating;
    const { restored, pid, meta } = restore(sim);
    expect(meta.equipmentInstance.ring1?.riftBand).toEqual(worn?.riftBand);
    expect(meta.equipmentInstance.ring1?.rolled).toEqual(worn?.rolled);
    expect(meta.equipmentInstance.ring1?.boundTo).toBe(pid);
    expect(restored.entities.get(pid)?.critRating).toBe(critWorn);

    // Tampered stats are re-derived; a bad rank rebuilds an empty rank C band.
    const tampered = restore(sim, (s) => {
      const eq = s.equipmentInstance as Record<string, ItemInstancePayload>;
      eq.ring1.rolled = { stats: { str: 999 } };
    });
    expect(tampered.meta.equipmentInstance.ring1?.rolled).toEqual(worn?.rolled);
    const corrupt = restore(sim, (s) => {
      const eq = s.equipmentInstance as Record<string, ItemInstancePayload>;
      (eq.ring1.riftBand as { rank: string }).rank = 'Q';
    });
    expect(corrupt.meta.equipmentInstance.ring1?.riftBand).toEqual({
      rank: 'C',
      gems: [null, null, null, null],
    });
    expect(corrupt.meta.equipmentInstance.ring1?.boundTo).toBe(corrupt.pid);
  });

  it('restores a bagged band and a buyback band, rebuilding corrupt records empty', () => {
    const sim = freshSim();
    const band = rankABand(sim.player.id);
    sim.addItemInstance(BAND, band);
    const bagged = sim.players.get(sim.player.id)?.inventory.find((s) => s.itemId === BAND);
    expect(bagged?.instance?.riftBand).toEqual(band.riftBand);
    const { meta, pid } = restore(sim, (s) => {
      s.vendorBuyback = [{ itemId: BAND, count: 1, instance: band }];
    });
    const slot = meta.inventory.find((s) => s.itemId === BAND);
    expect(slot?.instance?.riftBand).toEqual(band.riftBand);
    expect(slot?.instance?.rolled).toEqual(band.rolled);
    expect(slot?.instance?.boundTo).toBe(pid);
    expect(meta.vendorBuyback[0]?.instance?.riftBand).toEqual(band.riftBand);

    const corrupt = restore(sim, (s) => {
      const inv = s.inventory as { itemId: string; instance?: ItemInstancePayload }[];
      const row = inv.find((r) => r.itemId === BAND);
      if (row?.instance) row.instance.riftBand = 'junk' as never;
      s.vendorBuyback = [{ itemId: BAND, count: 1, instance: { riftBand: { rank: 7 } } }];
    });
    expect(corrupt.meta.inventory.find((s) => s.itemId === BAND)?.instance?.riftBand).toEqual({
      rank: 'C',
      gems: [null, null, null, null],
    });
    expect(corrupt.meta.vendorBuyback[0]?.instance?.riftBand).toEqual({
      rank: 'C',
      gems: [null, null, null, null],
    });

    // A riftBand smuggled onto another item drops that payload.
    const smuggled = restore(sim, (s) => {
      (s.inventory as unknown[]).push({
        itemId: 'seal_of_the_forgewall',
        count: 1,
        instance: band,
      });
    });
    const seal = smuggled.meta.inventory.find((s) => s.itemId === 'seal_of_the_forgewall');
    expect(seal).toBeDefined();
    expect(seal?.instance).toBeUndefined();
  });

  it('rebuilds a banked band and a vault special row the same way', () => {
    const band = rankABand(1, { rolled: { stats: { str: 999 } } });
    const bank = sanitizeBankState(
      {
        inventory: [
          { itemId: BAND, count: 1, instance: band },
          { itemId: BAND, count: 1, instance: { riftBand: { rank: 'X', gems: [] } } },
        ],
      },
      'Owner',
      [],
      9,
    );
    expect(bank.inventory[0].instance?.riftBand).toEqual(band.riftBand);
    expect(bank.inventory[0].instance?.boundTo).toBe(9);
    expect(bank.inventory[0].instance?.rolled).toEqual(rankABand(9).rolled);
    expect(bank.inventory[1].instance?.riftBand).toEqual({
      rank: 'C',
      gems: [null, null, null, null],
    });

    const row = loadVaultSpecialRow({ itemId: BAND, count: 1, instance: band }, [], 9);
    expect(row?.instance?.riftBand).toEqual(band.riftBand);
    expect(row?.instance?.rolled).toEqual(rankABand(9).rolled);
    const bad = loadVaultSpecialRow(
      { itemId: BAND, count: 1, instance: { riftBand: { rank: 'C', gems: 'x' }, boundTo: 1 } },
      [],
      9,
    );
    // A non-array gem list normalizes to four empty sockets (rank is valid).
    expect(bad?.instance?.riftBand).toEqual({ rank: 'C', gems: [null, null, null, null] });
  });
});

describe('riftforged band: clone and wire', () => {
  it('deep-clones the band record', () => {
    const band = rankABand(1);
    const clone = cloneItemInstancePayload(band);
    expect(clone).toEqual(band);
    expect(clone.riftBand).not.toBe(band.riftBand);
    expect(clone.riftBand?.gems).not.toBe(band.riftBand?.gems);
    clone.riftBand!.gems[0] = null;
    expect(band.riftBand?.gems[0]).toBe('rift_gem_amber_s');
  });

  it('projects riftBand on the public view and the eqi wire, never boundTo', () => {
    const band = rankABand(1, { lootQuality: QUALITY_TIER_2 });
    const pub = publicInstanceView(band);
    expect(pub.riftBand).toEqual(band.riftBand);
    expect(pub.riftBand?.gems).not.toBe(band.riftBand?.gems);
    expect(pub.boundTo).toBeUndefined();
    const eqi = equippedInstanceWire({ equippedInstances: { ring1: band } }) as Record<
      string,
      ItemInstancePayload
    >;
    expect(eqi.ring1.riftBand).toEqual(band.riftBand);
    expect(eqi.ring1.boundTo).toBeUndefined();
    // The client decoder deep-clones off the parsed wire.
    const parsed = JSON.parse(JSON.stringify(eqi));
    const decoded = decodeEquippedInstancesWire(parsed, undefined);
    expect(decoded.ring1?.riftBand).toEqual(band.riftBand);
    expect(decoded.ring1?.riftBand).not.toBe(parsed.ring1.riftBand);
    // Both allowlists carry the field in the pinned dotted shape.
    expect(readFileSync('server/equipped_instance_wire.ts', 'utf8')).toContain(
      'if (inst.riftBand !== undefined) pub.riftBand = inst.riftBand;',
    );
  });
});

describe('riftforged band: item level', () => {
  it('reads the copy level plus the shared quality bonus everywhere', () => {
    const def = ITEMS[BAND];
    const band = rankABand(1);
    const level = 34 + 2 + 2 + 2 + 1;
    expect(riftforgedBandItemLevel(band.riftBand!)).toBe(level);
    expect(itemInstanceLevel(def, band)).toBe(level);
    const quality = rankABand(1, { lootQuality: QUALITY_TIER_2 });
    expect(itemInstanceLevel(def, quality)).toBe(level + 4);
    expect(wornItemLevel(def, quality)).toBe(level + 4);
    const readout = itemLevelReadout(def, quality);
    expect(readout?.level).toBe(level + 4);
    // Score is the rolled primary line (str + sta here), ratings off it.
    const rolled = quality.rolled?.stats ?? {};
    expect(readout?.score).toBe((rolled.str ?? 0) + (rolled.sta ?? 0));
    // The bare shell has no derivable level (no source registered).
    expect(itemInstanceLevel(def)).toBeUndefined();
    expect(itemLevelReadout(def)).toBeUndefined();
  });
});

describe('riftforged band: tooltips', () => {
  it('states bind, rank, gem cap and every socket in layout order', () => {
    const band = sanitizeRiftforgedBandInstance(
      { riftBand: { rank: 'B', gems: ['rift_gem_violet', null, null, 'rift_gem_azure'] } },
      1,
    )!;
    const html = riftforgedBandTooltipLines(band);
    const violet = riftGemDef('rift_gem_violet')!;
    const azure = riftGemDef('rift_gem_azure')!;
    const lines = [
      t('hudChrome.itemSoulbound'),
      t('hudChrome.itemTooltip.riftforgedRank', { rank: 'B' }),
      t('hudChrome.itemTooltip.riftforgedGemCap', { rank: RIFTFORGED_BAND_GEM_CAP.B }),
      t('hudChrome.itemTooltip.riftforgedSocketGem', {
        gem: ITEMS.rift_gem_violet.name,
        bonus: t('itemUi.tooltip.stat', {
          value: itemNumber(violet.value),
          stat: itemStatName('int'),
        }),
      }),
      t('hudChrome.itemTooltip.riftforgedSocketEmptyMain'),
      t('hudChrome.itemTooltip.riftforgedSocketEmptySecondary'),
      t('hudChrome.itemTooltip.riftforgedSocketGem', {
        gem: ITEMS.rift_gem_azure.name,
        bonus: t('itemUi.tooltip.stat', {
          value: itemNumber(azure.value),
          stat: itemStatName('hasteRating'),
        }),
      }),
    ];
    let at = -1;
    for (const line of lines) {
      const next = html.indexOf(line, at + 1);
      expect(next, line).toBeGreaterThan(at);
      at = next;
    }
    expect(riftforgedBandTooltipLines({ rolled: { stats: { str: 1 } } })).toBe('');
    // The combat tooltip carries the band lines and the rolled stat lines.
    const combat = itemCombatTooltipLines(ITEMS[BAND], band);
    expect(combat).toContain(t('hudChrome.itemTooltip.riftforgedRank', { rank: 'B' }));
    expect(combat).toContain(
      t('itemUi.tooltip.stat', { value: itemNumber(5), stat: itemStatName('sta') }),
    );
  });

  it('gives every rift gem its rank, socket, band and stat lines', () => {
    expect(lowestBandRankFor('D')).toBe('C');
    expect(lowestBandRankFor('B')).toBe('C');
    expect(lowestBandRankFor('A')).toBe('B');
    expect(lowestBandRankFor('S')).toBe('A');
    expect(lowestBandRankFor('SSS')).toBe('S');
    for (const gem of RIFT_GEM_DEFS) {
      const item = ITEMS[gem.id];
      expect(item, gem.id).toBeDefined();
      const html = itemCombatTooltipLines(item);
      expect(html).toContain(t('hudChrome.itemTooltip.riftforgedGemRank', { rank: gem.rank }));
      expect(html).toContain(
        t(
          gem.kind === 'main'
            ? 'hudChrome.itemTooltip.riftforgedGemMainSocket'
            : 'hudChrome.itemTooltip.riftforgedGemSecondarySocket',
        ),
      );
      const band = lowestBandRankFor(gem.rank);
      expect(html).toContain(
        band === 'S'
          ? t('hudChrome.itemTooltip.riftforgedGemBandOnlyS')
          : t('hudChrome.itemTooltip.riftforgedGemBandMin', { rank: band ?? '' }),
      );
      const statLine = t('itemUi.tooltip.stat', {
        value: itemNumber(gem.value),
        stat: itemStatName(gem.stat),
      });
      // Exactly one stat line, even on the legacy gems.
      expect(html.split(statLine).length - 1, gem.id).toBe(1);
      const legacy = RIFT_GEM_RATING_STAT[gem.id as keyof typeof RIFT_GEM_RATING_STAT];
      expect(html.includes(t('hudChrome.itemTooltip.riftforgedGemLegacyBand')), gem.id).toBe(
        legacy !== undefined,
      );
    }
    // The one stat line is honest on a legacy gem: the legacy band grants the same rating.
    expect(riftGemDef('rift_gem_crimson')?.value).toBe(RIFT_GEM_RATING);
    expect(riftforgedGemTooltipLines(ITEMS.copper_ore, false)).toBe('');
  });
});

describe('riftforged band: auto-equip', () => {
  it('never auto-equips a forged band, even into an empty ring slot', () => {
    const sim = new Sim({ seed: 4242, playerClass: 'warrior', autoEquip: true });
    sim.setPlayerLevel(20);
    const meta = sim.players.get(sim.player.id)!;
    delete meta.equipment.ring1;
    delete meta.equipment.ring2;
    // A quality copy is the instanced grant that would auto-equip.
    const band = createRiftforgedBandInstance(sim.player.id, {
      lootQuality: QUALITY_TIER_2,
    });
    sim.addItemInstance(BAND, band);
    expect(meta.equipment.ring1).toBeUndefined();
    expect(meta.equipment.ring2).toBeUndefined();
    expect(meta.inventory.some((s) => s.itemId === BAND)).toBe(true);
  });

  it('never displaces a worn band for a granted ring that would otherwise win', () => {
    // No shipped ring carries armor, so a test-only one stands in for the
    // ring that beats the band's zero armor (the only displacement arm).
    const TEST_RING = 'zz_test_armored_ring';
    ITEMS[TEST_RING] = {
      id: TEST_RING,
      name: 'Test Ring',
      kind: 'armor',
      slot: 'ring',
      quality: 'uncommon',
      sellValue: 1,
      stats: { armor: 50 },
    };
    try {
      const run = (worn: string) => {
        const sim = new Sim({ seed: 4242, playerClass: 'warrior', autoEquip: true });
        sim.setPlayerLevel(20);
        const meta = sim.players.get(sim.player.id)!;
        // Both fingers full, so resolveEquipSlot lands on ring1.
        meta.equipment.ring1 = worn;
        if (worn === BAND) meta.equipmentInstance.ring1 = rankABand(sim.player.id);
        meta.equipment.ring2 = 'seal_of_the_forgewall';
        sim.addItemInstance(TEST_RING, { lootQuality: QUALITY_TIER_2 });
        return meta.equipment.ring1;
      };
      // Control: the armored ring does displace an ordinary worn ring.
      expect(run('seal_of_the_forgewall')).toBe(TEST_RING);
      expect(run(BAND)).toBe(BAND);
    } finally {
      delete ITEMS[TEST_RING];
    }
  });
});

describe('riftforged band: transfers', () => {
  function twoPlayers() {
    const sim = new Sim({ seed: 42, playerClass: 'warrior', noPlayer: true });
    const a = sim.addPlayer('warrior', 'Ana');
    const b = sim.addPlayer('warrior', 'Bru');
    sim.entities.get(b)!.pos = { ...sim.entities.get(a)!.pos };
    sim.entities.get(b)!.prevPos = { ...sim.entities.get(a)!.pos };
    return { sim, a, b };
  }

  it('refuses the band in a trade, by id even as a bare shell', () => {
    const { sim, a, b } = twoPlayers();
    sim.addItemInstance(BAND, rankABand(a), a);
    sim.addItem(BAND, 1, a);
    sim.tradeRequest(b, a);
    sim.tradeAccept(b);
    sim.tradeSetOffer([{ itemId: BAND, count: 2 }], 0, a);
    expect(tradeInfoFor(sim.ctx, a)?.myOffer.items ?? []).toEqual([]);
  });

  it('a bound band copy never leaves through the mail', () => {
    const { sim, a } = twoPlayers();
    const meta = sim.players.get(a)!;
    meta.copper = 10_000;
    sim.addItemInstance(BAND, rankABand(a), a);
    const before = meta.inventory.filter((s) => s.itemId === BAND).length;
    sim.mailSend('Bru', 'Ring', 'Here.', 0, [{ itemId: BAND, count: 1 }], a);
    expect(meta.inventory.filter((s) => s.itemId === BAND).length).toBe(before);
  });
});
