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
import { STATIONS } from '../src/sim/content/professions';
import { ITEMS } from '../src/sim/data';
import { publicInstanceView } from '../src/sim/item_instance_transfer';
import { itemInstanceLevel } from '../src/sim/item_level';
import type { LootQualityDescriptor } from '../src/sim/loot_quality/types';
import { isCommissionEligible, resolveUnbind } from '../src/sim/professions/commission';
import { RIFT_GEM_RATING, RIFT_GEM_RATING_STAT } from '../src/sim/rift/band_ladder';
import { createRiftGearInstance } from '../src/sim/rift/progression';
import { rebuildRiftSlotOnLoad, sanitizeRiftCopyOnLoad } from '../src/sim/rift/rift_copy_load';
import {
  RIFT_BAND_RANKS,
  RIFT_GEM_COLOUR_STAT,
  RIFT_GEM_DEFS,
  RIFT_GEM_ITEM_LEVEL_STEP,
  RIFT_GEM_RANK_PREFIX,
  RIFT_GEM_REMOVAL_FEE,
  RIFT_GEM_SOCKET_FEE,
  RIFT_GEM_TRANSMUTE_FEE,
  RIFT_SETTING_ITEM_IDS,
  RIFT_TRANSMUTE_PATTERN_PRICE,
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
import { groundHeight } from '../src/sim/world';
import { wornItemLevel } from '../src/ui/gear_score_view';
import { buildUnbindView } from '../src/ui/hud/vendor/unbind_view';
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

// The design tables (docs/design/riftforged-band.md), pinned to LITERALS so a
// silent retune of a constant fails here rather than moving both sides.
describe('riftforged band: design table literals', () => {
  it('pins the Forge fees, the pattern price and the Setting ids', () => {
    expect(RIFT_GEM_REMOVAL_FEE).toEqual({ D: 0, C: 1, B: 2, A: 3, S: 4, SS: 5, SSS: 6 });
    expect(RIFT_GEM_SOCKET_FEE).toEqual({ D: 1, C: 2, B: 3, A: 5, S: 8, SS: 12, SSS: 20 });
    expect(RIFT_GEM_TRANSMUTE_FEE).toEqual({ D: 2, C: 3, B: 5, A: 8, S: 15, SS: 35, SSS: 60 });
    expect(RIFT_TRANSMUTE_PATTERN_PRICE).toBe(40);
    expect(RIFT_SETTING_ITEM_IDS).toEqual({
      B: 'rift_setting_b',
      A: 'rift_setting_a',
      S: 'rift_setting_s',
    });
  });

  it('pins every colour to its stat and every rank to its value', () => {
    expect(RIFT_GEM_COLOUR_STAT).toEqual({
      amber: 'str',
      ivory: 'agi',
      violet: 'int',
      golden: 'spi',
      onyx: 'sta',
      crimson: 'critRating',
      azure: 'hasteRating',
      verdant: 'hitRating',
      sapphire: 'spellPower',
      pearl: 'healingPower',
    });
    // Rank order D C B A S SS SSS; null where the gem does not exist.
    const table: Record<string, (number | null)[]> = {
      amber: [2, 3, 4, 5, 6, 7, 8],
      ivory: [2, 3, 4, 5, 6, 7, 8],
      onyx: [2, 3, 4, 5, 6, 7, 8],
      violet: [3, 5, 6, 8, 9, 10, 12],
      golden: [3, 5, 6, 8, 9, 10, 12],
      crimson: [null, null, 9, 12, 14, 17, 21],
      azure: [null, null, 9, 12, 14, 17, 21],
      verdant: [null, null, 9, 12, 14, 17, 21],
      sapphire: [null, null, 3, 4, 5, 6, 7],
      pearl: [null, null, 6, 8, 10, 12, 14],
    };
    const ranks = ['D', 'C', 'B', 'A', 'S', 'SS', 'SSS'] as const;
    let pinned = 0;
    for (const [colour, values] of Object.entries(table)) {
      ranks.forEach((rank, i) => {
        const id = rank === 'A' ? `rift_gem_${colour}` : `rift_gem_${colour}_${rank.toLowerCase()}`;
        const def = riftGemDef(id);
        if (values[i] === null) {
          expect(def, id).toBeUndefined();
          return;
        }
        expect(def?.value, id).toBe(values[i]);
        expect(def?.rank, id).toBe(rank);
        pinned++;
      });
    }
    expect(pinned).toBe(RIFT_GEM_DEFS.length);
    expect(RIFT_GEM_DEFS.length).toBe(5 * 7 + 5 * 5);
  });

  it('pins the rank prefix on the display name (A has none)', () => {
    expect(RIFT_GEM_RANK_PREFIX).toEqual({
      D: 'Cracked',
      C: 'Clouded',
      B: 'Uncut',
      A: '',
      S: 'Exceptional',
      SS: 'Magnificent',
      SSS: 'Transcendent',
    });
    expect(ITEMS.rift_gem_amber_d?.name).toBe('Cracked Amber Rift Gem');
    expect(ITEMS.rift_gem_violet_c?.name).toBe('Clouded Violet Rift Gem');
    expect(ITEMS.rift_gem_crimson_b?.name).toBe('Uncut Crimson Rift Gem');
    expect(ITEMS.rift_gem_onyx?.name).toBe('Onyx Rift Gem');
    expect(ITEMS.rift_gem_crimson?.name).toBe('Crimson Rift Gem');
    expect(ITEMS.rift_gem_azure_s?.name).toBe('Exceptional Azure Rift Gem');
    expect(ITEMS.rift_gem_golden_ss?.name).toBe('Magnificent Golden Rift Gem');
    expect(ITEMS.rift_gem_verdant_sss?.name).toBe('Transcendent Verdant Rift Gem');
    expect(ITEMS.rift_gem_sapphire?.name).toBe('Sapphire Rift Gem');
    expect(ITEMS.rift_gem_pearl_sss?.name).toBe('Transcendent Pearl Rift Gem');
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
  it('applies Spell Power and Healing Power gems when equipped and preserves them on load', () => {
    const sim = freshSim();
    const beforeSpellPower = sim.player.spellPower;
    const beforeHealingPower = sim.player.healPower;
    const band = sanitizeRiftforgedBandInstance(
      {
        riftBand: {
          rank: 'A',
          gems: [null, null, 'rift_gem_sapphire', 'rift_gem_pearl'],
        },
      },
      sim.player.id,
    );
    if (!band) throw new Error('fixture band refused');
    sim.addItemInstance(BAND, band);
    sim.equipItem(BAND);

    expect(sim.player.spellPower).toBe(beforeSpellPower + 4);
    expect(sim.player.healPower).toBe(beforeHealingPower + 12);
    const savedSpellPower = sim.player.spellPower;
    const savedHealingPower = sim.player.healPower;

    const loaded = restore(sim);
    const restored = loaded.restored.entities.get(loaded.pid);
    expect(restored?.spellPower).toBe(savedSpellPower);
    expect(restored?.healPower).toBe(savedHealingPower);
    expect(loaded.meta.equipmentInstance.ring1?.riftBand?.gems).toEqual([
      null,
      null,
      'rift_gem_sapphire',
      'rift_gem_pearl',
    ]);
  });

  it('keeps Healing Power healing-only while Spell Power feeds both power totals', () => {
    const pearlSim = freshSim();
    const pearlSpellPower = pearlSim.player.spellPower;
    const pearlHealingPower = pearlSim.player.healPower;
    const pearlBand = sanitizeRiftforgedBandInstance(
      { riftBand: { rank: 'A', gems: [null, null, null, 'rift_gem_pearl'] } },
      pearlSim.player.id,
    );
    if (!pearlBand) throw new Error('pearl fixture band refused');
    pearlSim.addItemInstance(BAND, pearlBand);
    pearlSim.equipItem(BAND);
    expect(pearlSim.player.spellPower).toBe(pearlSpellPower);
    expect(pearlSim.player.healPower).toBe(pearlHealingPower + 8);

    const sapphireSim = freshSim();
    const sapphireSpellPower = sapphireSim.player.spellPower;
    const sapphireHealingPower = sapphireSim.player.healPower;
    const sapphireBand = sanitizeRiftforgedBandInstance(
      { riftBand: { rank: 'A', gems: [null, null, 'rift_gem_sapphire', null] } },
      sapphireSim.player.id,
    );
    if (!sapphireBand) throw new Error('sapphire fixture band refused');
    sapphireSim.addItemInstance(BAND, sapphireBand);
    sapphireSim.equipItem(BAND);
    expect(sapphireSim.player.spellPower).toBe(sapphireSpellPower + 4);
    expect(sapphireSim.player.healPower).toBe(sapphireHealingPower + 4);
  });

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

  it('rebuilds a worn band saved with no payload as an empty bound rank C band', () => {
    const sim = freshSim();
    const bare = restore(sim, (s) => {
      (s.equipment as Record<string, string>).ring2 = BAND;
      const eq = (s.equipmentInstance ?? {}) as Record<string, ItemInstancePayload>;
      delete eq.ring2;
      s.equipmentInstance = eq;
    });
    expect(bare.meta.equipment.ring2).toBe(BAND);
    expect(bare.meta.equipmentInstance.ring2?.riftBand).toEqual({
      rank: 'C',
      gems: [null, null, null, null],
    });
    expect(bare.meta.equipmentInstance.ring2?.boundTo).toBe(bare.pid);
    // The rebuilt band prices its rank C Stamina line like any band copy.
    expect(bare.meta.equipmentInstance.ring2?.rolled?.stats?.sta).toBe(RIFTFORGED_BAND_STAMINA.C);
    // A plain ring worn bare stays payload-free (the rule is band-only).
    const plain = restore(sim, (s) => {
      (s.equipment as Record<string, string>).ring2 = 'seal_of_the_forgewall';
    });
    expect(plain.meta.equipmentInstance.ring2).toBeUndefined();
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
    // Positive control: the same open trade accepts an ordinary item.
    sim.addItem('worn_sword', 1, a);
    sim.tradeSetOffer([{ itemId: 'worn_sword', count: 1 }], 0, a);
    const offered = (tradeInfoFor(sim.ctx, a)?.myOffer.items ?? []).map((s) => s.itemId);
    expect(offered).toEqual(['worn_sword']);
    // And the band mixed into that offer is still dropped.
    sim.tradeSetOffer(
      [
        { itemId: 'worn_sword', count: 1 },
        { itemId: BAND, count: 1 },
      ],
      0,
      a,
    );
    const mixed = (tradeInfoFor(sim.ctx, a)?.myOffer.items ?? []).map((s) => s.itemId);
    expect(mixed).not.toContain(BAND);
  });

  it('a bound band copy never leaves through the mail', () => {
    const { sim, a } = twoPlayers();
    // Stand the sender at a real mailbox, so only the band rule can refuse.
    const box = sim.entities.get(sim.postOffice.mailboxIds[0]);
    const sender = sim.entities.get(a);
    if (!box || !sender) throw new Error('missing mailbox or sender');
    sender.pos = { ...box.pos };
    sender.prevPos = { ...box.pos };
    sim.rebucket(sender);
    const meta = sim.players.get(a)!;
    meta.copper = 10_000;
    const count = (id: string) =>
      meta.inventory.filter((s) => s.itemId === id).reduce((n, s) => n + s.count, 0);
    const sentCodes = () =>
      sim
        .drainEvents()
        .filter((e) => e.type === 'mailResult')
        .map((e) => (e as unknown as { code: string }).code);
    sim.drainEvents();

    // Positive control: an ordinary item leaves through this same mailbox.
    sim.addItem('worn_sword', 1, a);
    sim.mailSend('Bru', 'Sword', 'Here.', 0, [{ itemId: 'worn_sword', count: 1 }], a);
    expect(sentCodes()).toContain('sent');
    expect(count('worn_sword')).toBe(0);

    sim.addItemInstance(BAND, rankABand(a), a);
    expect(count(BAND)).toBe(1);
    sim.mailSend('Bru', 'Ring', 'Here.', 0, [{ itemId: BAND, count: 1 }], a);
    expect(sentCodes()).not.toContain('sent');
    expect(count(BAND)).toBe(1);
  });
  it('refuses the band on the World Market, on both listing paths', () => {
    const { sim, a } = twoPlayers();
    let merchant: { pos: { x: number; z: number } } | undefined;
    for (const e of sim.entities.values()) if (e.templateId === 'the_merchant') merchant = e;
    const p = sim.entities.get(a);
    if (!merchant || !p) throw new Error('missing merchant or seller');
    p.pos = {
      x: merchant.pos.x,
      y: groundHeight(merchant.pos.x, merchant.pos.z, sim.cfg.seed),
      z: merchant.pos.z,
    };
    p.prevPos = { ...p.pos };
    const errors = () =>
      sim
        .drainEvents()
        .filter((e): e is Extract<typeof e, { type: 'error' }> => e.type === 'error')
        .map((e) => e.text);
    sim.drainEvents();
    expect(ITEMS[BAND]?.noMarketList).toBe(true);

    // Positive control: an ordinary item lists from this same spot.
    sim.addItem('worn_sword', 1, a);
    sim.marketList('worn_sword', 1, 500, a);
    expect(errors()).toEqual([]);
    expect(sim.marketListings.some((l) => l.itemId === 'worn_sword')).toBe(true);

    const band = rankABand(a);
    sim.addItemInstance(BAND, band, a);
    sim.marketList(BAND, 1, 500, a);
    sim.marketListInstance(BAND, 500, band, a);
    expect(errors()).toEqual([
      'That item cannot be listed on the World Market.',
      'That item cannot be listed on the World Market.',
    ]);
    expect(sim.marketListings.some((l) => l.itemId === BAND)).toBe(false);
    expect(sim.players.get(a)?.inventory.filter((s) => s.itemId === BAND)).toHaveLength(1);
  });

  it("the Maker's Bond never offers or performs an unbind on the band", () => {
    const { sim, a } = twoPlayers();
    const meta = sim.players.get(a)!;
    meta.copper = 1_000_000;
    sim.addItemInstance(BAND, rankABand(a), a);
    expect(meta.inventory.find((s) => s.itemId === BAND)?.instance?.boundTo).toBe(a);
    expect(isCommissionEligible(ITEMS[BAND])).toBe(false);
    // Standing at a station master, so only the band rule can refuse.
    expect(resolveUnbind(STATIONS, meta, STATIONS[0].pos, BAND)).toMatchObject({
      ok: false,
      reason: 'unbind_not_eligible',
    });
    // Positive control: a bound commission piece IS listed beside it.
    sim.addItemInstance('worn_sword', { bindOnTrade: true, boundTo: a }, a);
    const view = buildUnbindView({ inventory: meta.inventory, copper: meta.copper, items: ITEMS });
    expect(view.rows.map((r) => r.itemId)).toEqual(['worn_sword']);
  });
});
