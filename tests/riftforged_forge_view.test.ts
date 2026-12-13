// The Riftforged Band section's pure core
// (src/ui/hud/rift_forge/riftforged_forge_view.ts).
//
// Pins: the forge-band affordance (Core + a Frame in the bags, no band held,
// frames newest first with their masterwork mark and quality tier), the band
// card from bags or worn (rank, item level with the quality bonus, Stamina,
// gem cap), each socket's kind / gem / removal fee and the owned gems that fit
// it with their insert fee, the clasp / sigil / essence gates, the rank-up
// Setting gate and the top rank, the transmute targets and fees with the
// known-pattern flag (and the unreadable-knowledge fallback), and the pattern
// shop. Every number is asserted against src/sim/rift/riftforged_band.ts.

import { describe, expect, it } from 'vitest';
import { RIFT_ESSENCE_ITEM_ID } from '../src/sim/content/rift/items';
import { BAND_QUEST_IDS, RIFT_CORE_IDS } from '../src/sim/rift/band_quest_data';
import {
  BEZEL_CLASP_ITEM_ID,
  RELEASING_SIGIL_ITEM_ID,
  RIFT_CORE_ITEM_ID,
  RIFT_GEM_COLOURS,
  RIFT_GEM_ITEM_LEVEL_STEP,
  RIFT_GEM_REMOVAL_FEE,
  RIFT_GEM_SOCKET_FEE,
  RIFT_GEM_TRANSMUTE_FEE,
  RIFT_SETTING_ITEM_IDS,
  RIFT_TRANSMUTE_PATTERN_PRICE,
  RIFTFORGED_BAND_BASE_ITEM_LEVEL,
  RIFTFORGED_BAND_FRAME_ITEM_ID,
  RIFTFORGED_BAND_ITEM_ID,
  RIFTFORGED_BAND_STAMINA,
  riftGemItemId,
  riftTransmuteKnownKey,
  riftTransmutePatternItemId,
} from '../src/sim/rift/riftforged_band';
import { createRiftforgedBandInstance } from '../src/sim/rift/riftforged_instance';
import type { InvSlot, ItemInstancePayload, RiftTier } from '../src/sim/types';
import { buildRiftforgedForgeView, type RiftforgedForgeInput } from '../src/ui/hud/rift_forge';

const amberB = riftGemItemId('amber', 'B');
const amberA = riftGemItemId('amber', 'A');
const crimsonB = riftGemItemId('crimson', 'B');
const onyxD = riftGemItemId('onyx', 'D');

function band(rank: RiftTier = 'C', gems: (string | null)[] = [null, null, null, null]) {
  const instance = createRiftforgedBandInstance(1);
  instance.riftBand = { rank, gems };
  return instance;
}

function input(
  inventory: InvSlot[],
  extra: Partial<RiftforgedForgeInput> = {},
): RiftforgedForgeInput {
  return { inventory, equipment: {}, equipmentInstances: {}, knownRecipes: [], ...extra };
}

const bandSlot = (instance: ItemInstancePayload): InvSlot => ({
  itemId: RIFTFORGED_BAND_ITEM_ID,
  count: 1,
  instance,
});

describe('buildRiftforgedForgeView: forge the band', () => {
  it('offers the forge only with a Core and a Frame, newest Frame first', () => {
    const masterworkFrame: ItemInstancePayload = {
      rolled: { stats: {}, masterwork: true },
      lootQuality: {
        version: 1,
        tier: 2,
        weights: [900, 100, 250, 750, 500],
      },
    };
    const both = buildRiftforgedForgeView(
      input([
        { itemId: RIFT_CORE_ITEM_ID, count: 1 },
        { itemId: RIFTFORGED_BAND_FRAME_ITEM_ID, count: 1 },
        { itemId: 'linen_cloth', count: 1 },
        { itemId: RIFTFORGED_BAND_FRAME_ITEM_ID, count: 1, instance: masterworkFrame },
      ]),
    );
    expect(both.band).toBeNull();
    expect(both.forge?.hasCore).toBe(true);
    expect(both.forge?.canForge).toBe(true);
    expect(both.forge?.frames.map((f) => f.slotIndex)).toEqual([3, 1]);
    expect(both.forge?.frames[0]).toMatchObject({ masterwork: true, qualityTier: 2 });
    expect(both.forge?.frames[1]).toMatchObject({ masterwork: false, qualityTier: 0 });

    const coreOnly = buildRiftforgedForgeView(input([{ itemId: RIFT_CORE_ITEM_ID, count: 1 }]));
    expect(coreOnly.forge).toMatchObject({ hasCore: true, frames: [], canForge: false });
    const frameOnly = buildRiftforgedForgeView(
      input([{ itemId: RIFTFORGED_BAND_FRAME_ITEM_ID, count: 1 }]),
    );
    expect(frameOnly.forge).toMatchObject({ hasCore: false, canForge: false });
  });

  it('requires a completed trial even for a Core owned before the quest line', () => {
    const questsDone = new Set<string>();
    const offer = input(
      [
        { itemId: RIFT_CORE_ITEM_ID, count: 1 },
        { itemId: RIFTFORGED_BAND_FRAME_ITEM_ID, count: 1 },
      ],
      { questsDone },
    );
    expect(buildRiftforgedForgeView(offer).forge?.canForge).toBe(false);
    questsDone.add(BAND_QUEST_IDS.C);
    expect(buildRiftforgedForgeView(offer).forge?.canForge).toBe(true);
  });

  it('hides recovery for a stored band and requires the recovery trial and full price after loss', () => {
    const essence = { itemId: RIFT_ESSENCE_ITEM_ID, count: 19 };
    const offer = input(
      [
        { itemId: RIFT_CORE_IDS.S, count: 1 },
        { itemId: RIFTFORGED_BAND_FRAME_ITEM_ID, count: 1 },
        essence,
      ],
      { highestBandRank: 'S', questsDone: new Set([BAND_QUEST_IDS.S]) },
    );
    expect(buildRiftforgedForgeView(offer).forge).toBeNull();
    offer.bandLost = true;
    expect(buildRiftforgedForgeView(offer).forge?.hasCore).toBe(false);
    offer.bandRecoveryReady = true;
    expect(buildRiftforgedForgeView(offer).forge).toMatchObject({
      rank: 'S',
      fee: 20,
      hasCore: true,
      canForge: false,
    });
    essence.count = 20;
    expect(buildRiftforgedForgeView(offer).forge?.canForge).toBe(true);
  });

  it('withdraws the forge offer once a band is held, bagged or worn', () => {
    const inv: InvSlot[] = [
      { itemId: RIFT_CORE_ITEM_ID, count: 1 },
      { itemId: RIFTFORGED_BAND_FRAME_ITEM_ID, count: 1 },
    ];
    expect(buildRiftforgedForgeView(input([...inv, bandSlot(band())])).forge).toBeNull();
    const worn = buildRiftforgedForgeView(
      input(inv, {
        equipment: { ring2: RIFTFORGED_BAND_ITEM_ID },
        equipmentInstances: { ring2: band() },
      }),
    );
    expect(worn.forge).toBeNull();
    expect(worn.band?.source).toEqual({ kind: 'worn', slot: 'ring2' });
  });
});

describe('buildRiftforgedForgeView: the band card', () => {
  it('quotes rank, item level, Stamina and the gem cap from the band table', () => {
    const instance = band('B', [amberB, null, crimsonB, null]);
    instance.riftBand = { ...instance.riftBand!, masterwork: true };
    instance.lootQuality = { version: 1, tier: 1, weights: [900, 100, 250, 750, 500] };
    const v = buildRiftforgedForgeView(input([bandSlot(instance)]));
    const b = v.band!;
    expect(b.source).toEqual({ kind: 'bag', slotIndex: 0 });
    expect(b.worn).toBe(false);
    expect(b.rank).toBe('B');
    expect(b.itemLevel).toBe(
      RIFTFORGED_BAND_BASE_ITEM_LEVEL.B + 2 * RIFT_GEM_ITEM_LEVEL_STEP.B + 2,
    );
    // Rank Stamina + masterwork 1 + quality tier 1.
    expect(b.stamina).toBe(RIFTFORGED_BAND_STAMINA.B + 1 + 1);
    expect(b.stats.str).toBe(4);
    expect(b.stats.critRating).toBe(9);
    expect(b.gemCap).toBe('A');
    expect(b.sockets.map((s) => s.kind)).toEqual(['main', 'main', 'secondary', 'secondary']);
    expect(b.sockets.map((s) => s.gem?.id ?? null)).toEqual([amberB, null, crimsonB, null]);
  });

  it('lists only owned gems that fit each empty socket, at or below the cap, with the fee', () => {
    const v = buildRiftforgedForgeView(
      input([
        bandSlot(band('C')),
        { itemId: amberB, count: 2 },
        { itemId: amberA, count: 1 },
        { itemId: crimsonB, count: 1 },
        { itemId: onyxD, count: 1 },
        { itemId: BEZEL_CLASP_ITEM_ID, count: 1 },
        { itemId: RIFT_ESSENCE_ITEM_ID, count: 2 },
      ]),
    );
    const [main0, , sec0] = v.band!.sockets;
    // C band cap is B: the A-rank amber gem is excluded.
    expect(main0.candidates.map((c) => c.gem.id)).toEqual([onyxD, amberB]);
    expect(sec0.candidates.map((c) => c.gem.id)).toEqual([crimsonB]);
    const byId = Object.fromEntries(main0.candidates.map((c) => [c.gem.id, c]));
    expect(byId[onyxD].fee).toBe(RIFT_GEM_SOCKET_FEE.D);
    expect(byId[amberB].fee).toBe(RIFT_GEM_SOCKET_FEE.B);
    expect(byId[amberB].count).toBe(2);
    // 2 essence covers the D fee (1) but not the B fee (3).
    expect(byId[onyxD].canInsert).toBe(true);
    expect(byId[amberB].canInsert).toBe(false);
  });

  it('gates every insert on a Bezel Clasp', () => {
    const v = buildRiftforgedForgeView(
      input([
        bandSlot(band('C')),
        { itemId: onyxD, count: 1 },
        { itemId: RIFT_ESSENCE_ITEM_ID, count: 50 },
      ]),
    );
    expect(v.clasps).toBe(0);
    expect(v.band!.sockets[0].candidates[0].canInsert).toBe(false);
  });

  it('prices a removal by the socketed gem and gates it on a sigil and the fee', () => {
    const inv = (sigils: number, essence: number): InvSlot[] => [
      bandSlot(band('C', [amberB, null, null, null])),
      { itemId: RELEASING_SIGIL_ITEM_ID, count: sigils },
      { itemId: RIFT_ESSENCE_ITEM_ID, count: essence },
    ];
    const ok = buildRiftforgedForgeView(input(inv(1, RIFT_GEM_REMOVAL_FEE.B))).band!.sockets[0];
    expect(ok.removeFee).toBe(RIFT_GEM_REMOVAL_FEE.B);
    expect(ok.canRemove).toBe(true);
    expect(ok.candidates).toEqual([]);
    expect(buildRiftforgedForgeView(input(inv(0, 99))).band!.sockets[0].canRemove).toBe(false);
    expect(
      buildRiftforgedForgeView(input(inv(1, RIFT_GEM_REMOVAL_FEE.B - 1))).band!.sockets[0]
        .canRemove,
    ).toBe(false);
    const empty = buildRiftforgedForgeView(input(inv(1, 99))).band!.sockets[1];
    expect(empty.removeFee).toBeNull();
    expect(empty.canRemove).toBe(false);
  });

  it('gates the rank-up on the next Setting and stops at S', () => {
    const without = buildRiftforgedForgeView(input([bandSlot(band('C'))])).band!;
    expect(without).toMatchObject({
      nextRank: 'B',
      nextSettingId: RIFT_SETTING_ITEM_IDS.B,
      nextGemCap: 'A',
      settingOwned: false,
      canRankUp: false,
    });
    const withSetting = buildRiftforgedForgeView(
      input([
        bandSlot(band('A')),
        { itemId: RIFT_SETTING_ITEM_IDS.S, count: 1 },
        { itemId: 'prismatic_rift_core', count: 1 },
      ]),
    ).band!;
    expect(withSetting).toMatchObject({
      nextRank: 'S',
      nextGemCap: 'SSS',
      settingOwned: true,
      canRankUp: true,
    });
    // The wrong Setting does not count.
    expect(
      buildRiftforgedForgeView(
        input([bandSlot(band('A')), { itemId: RIFT_SETTING_ITEM_IDS.B, count: 1 }]),
      ).band!.canRankUp,
    ).toBe(false);
    const top = buildRiftforgedForgeView(input([bandSlot(band('S'))])).band!;
    expect(top).toMatchObject({ nextRank: null, nextSettingId: null, canRankUp: false });
  });

  it('lists a worn band with no live socket or rank-up affordance', () => {
    const v = buildRiftforgedForgeView(
      input(
        [
          { itemId: amberB, count: 1 },
          { itemId: BEZEL_CLASP_ITEM_ID, count: 1 },
          { itemId: RELEASING_SIGIL_ITEM_ID, count: 1 },
          { itemId: RIFT_SETTING_ITEM_IDS.B, count: 1 },
          { itemId: RIFT_ESSENCE_ITEM_ID, count: 99 },
        ],
        {
          equipment: { ring1: RIFTFORGED_BAND_ITEM_ID },
          equipmentInstances: { ring1: band('C', [amberB, null, null, null]) },
        },
      ),
    );
    const b = v.band!;
    expect(b.worn).toBe(true);
    expect(b.canRankUp).toBe(false);
    expect(b.sockets[0].canRemove).toBe(false);
    expect(b.sockets[1].candidates).toEqual([]);
  });

  it('ignores a ring that is not a Riftforged Band', () => {
    const v = buildRiftforgedForgeView(
      input([], {
        equipment: { ring1: 'some_ring' },
        equipmentInstances: { ring1: { riftBand: { rank: 'C', gems: [] } } },
      }),
    );
    expect(v.band).toBeNull();
  });
});

describe('buildRiftforgedForgeView: transmute and the pattern shop', () => {
  it('offers every other colour at the same rank, never a D or C secondary', () => {
    const v = buildRiftforgedForgeView(
      input(
        [
          { itemId: onyxD, count: 3 },
          { itemId: crimsonB, count: 1 },
          { itemId: RIFT_ESSENCE_ITEM_ID, count: RIFT_GEM_TRANSMUTE_FEE.D },
        ],
        { knownRecipes: [riftTransmuteKnownKey('amber')] },
      ),
    );
    const [d, b] = v.transmutes;
    expect(d.gem.id).toBe(onyxD);
    expect(d.count).toBe(3);
    expect(d.fee).toBe(RIFT_GEM_TRANSMUTE_FEE.D);
    expect(d.affordable).toBe(true);
    expect(d.targets.map((tg) => tg.colour)).toEqual(['amber', 'ivory', 'violet', 'golden']);
    expect(d.targets.find((tg) => tg.colour === 'amber')).toMatchObject({
      resultId: riftGemItemId('amber', 'D'),
      known: true,
    });
    expect(d.targets.find((tg) => tg.colour === 'ivory')?.known).toBe(false);
    expect(b.gem.id).toBe(crimsonB);
    expect(b.fee).toBe(RIFT_GEM_TRANSMUTE_FEE.B);
    expect(b.affordable).toBe(false);
    expect(b.targets.map((tg) => tg.colour)).not.toContain('crimson');
    expect(b.targets).toHaveLength(RIFT_GEM_COLOURS.length - 1);
  });

  it('reads every pattern as known when the knowledge is unreadable', () => {
    const v = buildRiftforgedForgeView(
      input([{ itemId: amberB, count: 1 }], { knownRecipes: null }),
    );
    expect(v.transmutes[0].targets.every((tg) => tg.known)).toBe(true);
    expect(v.patterns.every((p) => p.known)).toBe(true);
  });

  it('sells all eight patterns at the Riftwright price, gated on essence', () => {
    const at = (essence: number) =>
      buildRiftforgedForgeView(
        input([{ itemId: RIFT_ESSENCE_ITEM_ID, count: essence }], {
          knownRecipes: [riftTransmuteKnownKey('violet')],
        }),
      ).patterns;
    const ok = at(RIFT_TRANSMUTE_PATTERN_PRICE);
    expect(ok.map((p) => p.colour)).toEqual([...RIFT_GEM_COLOURS]);
    expect(ok.map((p) => p.itemId)).toEqual(RIFT_GEM_COLOURS.map(riftTransmutePatternItemId));
    expect(ok.every((p) => p.price === RIFT_TRANSMUTE_PATTERN_PRICE && p.affordable)).toBe(true);
    expect(ok.filter((p) => p.known).map((p) => p.colour)).toEqual(['violet']);
    expect(at(RIFT_TRANSMUTE_PATTERN_PRICE - 1).some((p) => p.affordable)).toBe(false);
  });
});
