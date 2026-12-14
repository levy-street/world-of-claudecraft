// The Riftforged Band section of the Rift Forge window: a pure view-core
// (docs/design/riftforged-band.md "Building the band", "Ranking up", "Forge
// operations", "Riftwright vendor"). The player's bags, worn slots and known
// transmute patterns in; the band card, its four sockets, the rank-up step,
// the forge-band affordance, the transmute options and the pattern shop out,
// with every affordance already decided.
//
// Every number is quoted from src/sim/rift/riftforged_band.ts (fees, caps,
// socket layout, stats, item level), never re-derived here. The sim is still
// the authority: a decided affordance only enables a button, and the sim's
// riftBandForgeResult reason is what the player reads if anything changed in
// between (bags full, a stale mirror, an unknown pattern).
//
// Gem operations act only on a BAGGED band (the spec's "band in the bags"),
// so a worn band is listed with its state but flagged `worn` and carries no
// enabled socket or rank-up control; the painter shows the unequip hint.
// Transmutes and pattern purchases do not touch the band and stay live.

import { RIFT_ESSENCE_ITEM_ID } from '../../../sim/content/rift/items';
import type { PlayerEquipmentInstances } from '../../../sim/entity';
import { lootQualityItemLevelBonus, lootQualityTier } from '../../../sim/loot_quality';
import {
  BAND_QUEST_IDS,
  BAND_RECOVERY_COST,
  RIFT_CORE_IDS,
} from '../../../sim/rift/band_quest_data';
import {
  BEZEL_CLASP_ITEM_ID,
  nextRiftBandRank,
  RELEASING_SIGIL_ITEM_ID,
  RIFT_GEM_COLOURS,
  RIFT_GEM_DEFS,
  RIFT_GEM_REMOVAL_FEE,
  RIFT_GEM_SOCKET_FEE,
  RIFT_GEM_TRANSMUTE_FEE,
  RIFT_SETTING_ITEM_IDS,
  RIFT_TRANSMUTE_PATTERN_PRICE,
  RIFTFORGED_BAND_FRAME_ITEM_ID,
  RIFTFORGED_BAND_GEM_CAP,
  RIFTFORGED_BAND_ITEM_ID,
  RIFTFORGED_BAND_SOCKETS,
  type RiftforgedBandState,
  type RiftGemColour,
  type RiftGemDef,
  type RiftGemKind,
  type RiftGemRank,
  riftBandAcceptsGemRank,
  riftforgedBandItemLevel,
  riftforgedBandStats,
  riftGemDef,
  riftTransmuteKnownKey,
  riftTransmutePatternItemId,
  riftTransmuteResult,
  sanitizeRiftforgedBandState,
} from '../../../sim/rift/riftforged_band';
import type { EquipSlot, InvSlot, ItemInstancePayload, RiftTier } from '../../../sim/types';
import type { RiftForgeRingSource } from './rift_forge_view';

export interface RiftforgedForgeInput {
  inventory: readonly InvSlot[];
  highestBandRank?: RiftTier;
  questsDone?: ReadonlySet<string>;
  bandLost?: boolean;
  bandRecoveryReady?: boolean;
  /** Worn slot -> item id (IWorld.equipment). */
  equipment: Partial<Record<EquipSlot, string>>;
  /** Worn slot -> per-copy payload (IWorld.equipmentInstances). */
  equipmentInstances: PlayerEquipmentInstances;
  /** The learned recipe keys (IWorld.craftingIdentity.knownRecipes), or null
   *  when the client cannot read them yet (an online mirror before its first
   *  cprof): every pattern then reads as known and the sim's pattern_unknown
   *  refusal is the answer. */
  knownRecipes: readonly string[] | null;
}

/** One owned gem stack that fits an empty socket. */
export interface RiftBandGemCandidate {
  gem: RiftGemDef;
  count: number;
  /** Essence the insert costs (RIFT_GEM_SOCKET_FEE). */
  fee: number;
  /** A Bezel Clasp is in the bags and the fee is covered. */
  canInsert: boolean;
}

export interface RiftBandSocketRow {
  index: number;
  kind: RiftGemKind;
  /** The socketed gem, or null for an empty socket. */
  gem: RiftGemDef | null;
  /** Essence removing the socketed gem costs; null on an empty socket. */
  removeFee: number | null;
  /** A Releasing Sigil is in the bags, the fee is covered, the band is bagged. */
  canRemove: boolean;
  /** Owned gems that fit this socket (empty when filled or the band is worn). */
  candidates: RiftBandGemCandidate[];
}

export interface RiftBandCard {
  itemId: string;
  source: RiftForgeRingSource;
  instance: ItemInstancePayload;
  worn: boolean;
  state: RiftforgedBandState;
  rank: RiftTier;
  /** Shown item level: rank base + gem steps + the loot-quality bonus. */
  itemLevel: number;
  /** The band's own stat line (rank, masterwork and quality Stamina + gems). */
  stats: Record<string, number>;
  stamina: number;
  /** The highest gem rank this band accepts. */
  gemCap: RiftGemRank;
  sockets: RiftBandSocketRow[];
  /** The rank a rank-up reaches; null at S. */
  nextRank: RiftTier | null;
  /** The Setting that rank-up consumes; null at S. */
  nextSettingId: string | null;
  /** The gem cap after the rank-up; null at S. */
  nextGemCap: RiftGemRank | null;
  settingOwned: boolean;
  canRankUp: boolean;
}

export interface RiftBandFrameChoice {
  slotIndex: number;
  instance: ItemInstancePayload | undefined;
  masterwork: boolean;
  qualityTier: number;
}

export interface RiftBandForgeOffer {
  hasCore: boolean;
  rank: RiftTier;
  fee: number;
  /** Band Frame copies in the bags, newest (highest slot) first. */
  frames: RiftBandFrameChoice[];
  canForge: boolean;
}

export interface RiftBandTransmuteTarget {
  colour: RiftGemColour;
  resultId: string;
  /** The target colour's transmute pattern is learned (or unreadable). */
  known: boolean;
}

export interface RiftBandTransmuteOption {
  gem: RiftGemDef;
  count: number;
  /** Essence the transmute costs (RIFT_GEM_TRANSMUTE_FEE). */
  fee: number;
  affordable: boolean;
  /** Every colour this gem may become (same rank, never its own colour, no
   *  D or C secondary). */
  targets: RiftBandTransmuteTarget[];
}

export interface RiftBandPatternOffer {
  colour: RiftGemColour;
  itemId: string;
  price: number;
  affordable: boolean;
  known: boolean;
}

export interface RiftforgedForgeView {
  essence: number;
  clasps: number;
  sigils: number;
  /** The player's band (bagged first, else worn); null when none is held. */
  band: RiftBandCard | null;
  frames: RiftBandFrameChoice[];
  /** The forge-band affordance; null when a band is already held. */
  forge: RiftBandForgeOffer | null;
  transmutes: RiftBandTransmuteOption[];
  patterns: RiftBandPatternOffer[];
}

function countOf(inventory: readonly InvSlot[], itemId: string): number {
  let n = 0;
  for (const s of inventory) if (s.itemId === itemId) n += s.count;
  return n;
}

/** Owned rift gem stacks summed by id, in RIFT_GEM_DEFS order. */
function ownedGems(inventory: readonly InvSlot[]): { gem: RiftGemDef; count: number }[] {
  const counts = new Map<string, number>();
  for (const s of inventory) {
    if (s.count > 0 && riftGemDef(s.itemId))
      counts.set(s.itemId, (counts.get(s.itemId) ?? 0) + s.count);
  }
  return RIFT_GEM_DEFS.filter((g) => counts.has(g.id)).map((gem) => ({
    gem,
    count: counts.get(gem.id) ?? 0,
  }));
}

function findBand(
  input: RiftforgedForgeInput,
): { source: RiftForgeRingSource; instance: ItemInstancePayload } | null {
  for (let i = 0; i < input.inventory.length; i++) {
    const slot = input.inventory[i];
    if (slot.itemId === RIFTFORGED_BAND_ITEM_ID && slot.instance?.riftBand)
      return { source: { kind: 'bag', slotIndex: i }, instance: slot.instance };
  }
  for (const [slot, instance] of Object.entries(input.equipmentInstances)) {
    if (input.equipment[slot as EquipSlot] === RIFTFORGED_BAND_ITEM_ID && instance?.riftBand)
      return { source: { kind: 'worn', slot: slot as EquipSlot }, instance };
  }
  return null;
}

function bandCard(
  found: { source: RiftForgeRingSource; instance: ItemInstancePayload },
  state: RiftforgedBandState,
  owned: readonly { gem: RiftGemDef; count: number }[],
  wallet: { essence: number; clasps: number; sigils: number },
  inventory: readonly InvSlot[],
): RiftBandCard {
  const worn = found.source.kind === 'worn';
  const stats = riftforgedBandStats(state, lootQualityTier(found.instance));
  const sockets: RiftBandSocketRow[] = RIFTFORGED_BAND_SOCKETS.map((kind, index) => {
    const id = state.gems[index];
    const gem = id ? (riftGemDef(id) ?? null) : null;
    const removeFee = gem ? RIFT_GEM_REMOVAL_FEE[gem.rank] : null;
    const candidates: RiftBandGemCandidate[] =
      gem || worn
        ? []
        : owned
            .filter((o) => o.gem.kind === kind && riftBandAcceptsGemRank(state.rank, o.gem.rank))
            .map((o) => {
              const fee = RIFT_GEM_SOCKET_FEE[o.gem.rank];
              return {
                gem: o.gem,
                count: o.count,
                fee,
                canInsert: wallet.clasps > 0 && wallet.essence >= fee,
              };
            });
    return {
      index,
      kind,
      gem,
      removeFee,
      canRemove: !worn && removeFee !== null && wallet.sigils > 0 && wallet.essence >= removeFee,
      candidates,
    };
  });
  const nextRank = nextRiftBandRank(state.rank);
  const nextSettingId = nextRank && nextRank !== 'C' ? RIFT_SETTING_ITEM_IDS[nextRank] : null;
  const settingOwned = nextSettingId !== null && countOf(inventory, nextSettingId) > 0;
  return {
    itemId: RIFTFORGED_BAND_ITEM_ID,
    source: found.source,
    instance: found.instance,
    worn,
    state,
    rank: state.rank,
    itemLevel: riftforgedBandItemLevel(state) + lootQualityItemLevelBonus(found.instance),
    stats,
    stamina: stats.sta ?? 0,
    gemCap: RIFTFORGED_BAND_GEM_CAP[state.rank],
    sockets,
    nextRank,
    nextSettingId,
    nextGemCap: nextRank ? RIFTFORGED_BAND_GEM_CAP[nextRank] : null,
    settingOwned,
    canRankUp:
      !worn && settingOwned && !!nextRank && countOf(inventory, RIFT_CORE_IDS[nextRank]) > 0,
  };
}

export function buildRiftforgedForgeView(input: RiftforgedForgeInput): RiftforgedForgeView {
  const { inventory } = input;
  const wallet = {
    essence: countOf(inventory, RIFT_ESSENCE_ITEM_ID),
    clasps: countOf(inventory, BEZEL_CLASP_ITEM_ID),
    sigils: countOf(inventory, RELEASING_SIGIL_ITEM_ID),
  };
  const owned = ownedGems(inventory);
  const known = input.knownRecipes ? new Set(input.knownRecipes) : null;
  const isKnown = (colour: RiftGemColour) =>
    known === null || known.has(riftTransmuteKnownKey(colour));

  const found = findBand(input);
  const state = found ? sanitizeRiftforgedBandState(found.instance.riftBand) : null;
  const band = found && state ? bandCard(found, state, owned, wallet, inventory) : null;

  if (band?.nextRank && input.questsDone && !input.questsDone.has(BAND_QUEST_IDS[band.nextRank]))
    band.canRankUp = false;
  let forge: RiftBandForgeOffer | null = null;
  const frames: RiftBandFrameChoice[] = [];
  inventory.forEach((slot, slotIndex) => {
    if (slot.itemId !== RIFTFORGED_BAND_FRAME_ITEM_ID || slot.count <= 0 || slot.instance?.locked)
      return;
    frames.push({
      slotIndex,
      instance: slot.instance,
      masterwork: slot.instance?.rolled?.masterwork === true,
      qualityTier: lootQualityTier(slot.instance),
    });
  });
  frames.reverse();
  if (!band && (!input.highestBandRank || input.bandLost)) {
    const rank = input.highestBandRank ?? 'C';
    const fee = input.highestBandRank ? BAND_RECOVERY_COST[rank] : 0;
    const hasCore =
      (!input.questsDone || input.questsDone.has(BAND_QUEST_IDS[rank])) &&
      (!fee || input.bandRecoveryReady === true) &&
      countOf(inventory, RIFT_CORE_IDS[rank]) > 0;
    forge = {
      hasCore,
      frames,
      rank,
      fee,
      canForge: hasCore && frames.length > 0 && wallet.essence >= fee,
    };
  }

  const transmutes: RiftBandTransmuteOption[] = owned.map(({ gem, count }) => {
    const fee = RIFT_GEM_TRANSMUTE_FEE[gem.rank];
    const targets: RiftBandTransmuteTarget[] = [];
    for (const colour of RIFT_GEM_COLOURS) {
      const resultId = riftTransmuteResult(gem.id, colour);
      if (resultId) targets.push({ colour, resultId, known: isKnown(colour) });
    }
    return { gem, count, fee, affordable: wallet.essence >= fee, targets };
  });

  const patterns: RiftBandPatternOffer[] = RIFT_GEM_COLOURS.map((colour) => ({
    colour,
    itemId: riftTransmutePatternItemId(colour),
    price: RIFT_TRANSMUTE_PATTERN_PRICE,
    affordable: wallet.essence >= RIFT_TRANSMUTE_PATTERN_PRICE,
    known: isKnown(colour),
  }));

  return { ...wallet, band, frames, forge, transmutes, patterns };
}
