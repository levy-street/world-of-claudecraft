import { describe, expect, it } from 'vitest';
import { RAW_COOKING_CATCH_IDS } from '../src/sim/content/items';
import { ITEMS as CATALOG_ITEMS } from '../src/sim/data';
import type { InvSlot, ItemDef } from '../src/sim/types';
import { DEFAULT_BAG_FILTER, type ItemLookup } from '../src/ui/bag_filter';
import {
  type BagMode,
  bagDestroyAction,
  bagItemAction,
  bagNoMatchKind,
  bagQualityKey,
  bagQuestSectionHeadersAllowed,
  bagShiftLinks,
  bagSlotsLineKey,
  bagSortSignature,
  bagStackIndex,
  bagsMoneyRowStale,
  bagsWindowShown,
  bagTooltipHintKey,
  bagUnknownAction,
  bankDepositOpensPrompt,
  buildBagGrid,
  buildBagListRows,
  carriedPools,
  resolveDepositSubmit,
  tradeOfferOpensPrompt,
  vendorSellIsInstant,
} from '../src/ui/bags_view';
import { adoptedTrophyIds } from './helpers/adopted_trophy_ids';

// The bags core decides the mode-dependent click + tooltip (the 6-way branch) and
// the filtered grid model (empty / no-match / items), reusing bag_filter for the
// actual filter/sort. These tests pin the priority order, the grid states, and the
// ClientWorld-vs-Sim parity (the same inventory drives identical models
// whether read off a Sim or a ClientWorld mirror).

const NO_MODE: BagMode = {
  tradeOpen: false,
  mailAttach: false,
  marketSell: false,
  vendorOpen: false,
  bankOpen: false,
  bankDeposit: false,
  bankSocketable: false,
  guildBankDeposit: false,
  guildBankSocketable: false,
  vaultDeposit: false,
  petFeed: false,
};

const ITEMS: Record<string, ItemDef> = {
  sword: { kind: 'weapon', name: 'Sword', quality: 'rare' } as ItemDef,
  potion: { kind: 'potion', name: 'Potion', quality: 'common' } as ItemDef,
  elixir: { kind: 'elixir', name: 'Elixir', quality: 'common' } as ItemDef,
  scroll: { kind: 'scroll', name: 'Scroll', quality: 'common' } as ItemDef,
  bread: { kind: 'food', name: 'Bread', quality: 'common' } as ItemDef,
  questItem: { kind: 'quest', name: 'Relic', quality: 'epic' } as ItemDef,
  bound: { kind: 'armor', name: 'Bound Plate', quality: 'uncommon', noMarketList: true } as ItemDef,
  rod: { kind: 'tool', name: 'Fishing Rod', use: { type: 'fishing' } } as ItemDef,
  // Tool-effect charm: use.type 'toolEffect' is not bag-usable; the hover must
  // point at the Professions window rather than advertising "Click to use".
  charm: {
    kind: 'tool',
    name: "Gatherer's Cache",
    quality: 'rare',
    use: { type: 'toolEffect', effectId: 'gatherers_cache' },
  } as ItemDef,
  soulbound: { kind: 'quest', name: 'Soulbound Key', quality: 'epic', noDiscard: true } as ItemDef,
  starterTool: {
    kind: 'tool',
    name: 'Gathering Sickle',
    quality: 'common',
    noVendorSell: true,
    noMarketList: true,
  } as ItemDef,
  mark: {
    kind: 'tool',
    name: 'Heroic Mark',
    quality: 'rare',
    soulbound: true,
    noDiscard: true,
  } as ItemDef,
  // A recipe pattern: teaches teachesRecipeId when used from the bags, then is
  // consumed. It carries no def-level `use` payload, so it reaches the click
  // ladder's final fall-through like a mount reins item does.
  pattern: {
    kind: 'recipe',
    name: 'Pattern: Eastbrook Arming Sword',
    quality: 'rare',
    // A REAL recipe id (recipes.ts), not an item id: nothing here resolves it,
    // but a fixture carrying an item id in a recipe field is the kind of thing
    // the next author copies into a place that DOES resolve it.
    teachesRecipeId: 'recipe_eastbrook_arming_sword',
  } as ItemDef,
  // The placeable shared feast (Farming Phase 12): the feast FIELD is the
  // classifier, mirrored by the plain-junk twin below that must stay on the
  // use ladder.
  feastItem: {
    kind: 'junk',
    name: 'Harvest Feast',
    quality: 'rare',
    feast: { charges: 10, durationTicks: 3600, dishItemId: 'evergarden_braised_greens' },
  } as ItemDef,
  plainJunk: { kind: 'junk', name: 'Cracked Fang', quality: 'common' } as ItemDef,
  pouch: { kind: 'bag', name: 'Linen Pouch', quality: 'common', bagSlots: 6 } as ItemDef,
  junk: { kind: 'junk', name: 'Vendor Trash', quality: 'poor' } as ItemDef,
};
const lookup: ItemLookup = (id) => ITEMS[id];

describe('bagShiftLinks', () => {
  it('links to chat in every mode except at a vendor (split-stack owns shift there)', () => {
    expect(bagShiftLinks(NO_MODE)).toBe(true);
    // An open trade keeps the link: its offer-quantity prompt opens on the
    // PLAIN click (tradeOfferOpensPrompt), so shift stays free here.
    expect(bagShiftLinks({ ...NO_MODE, tradeOpen: true })).toBe(true);
    expect(bagShiftLinks({ ...NO_MODE, marketSell: true })).toBe(true);
    expect(bagShiftLinks({ ...NO_MODE, petFeed: true })).toBe(true);
    expect(bagShiftLinks({ ...NO_MODE, vendorOpen: true })).toBe(false);
    expect(bagShiftLinks({ ...NO_MODE, bankDeposit: true })).toBe(false);
    expect(bagShiftLinks({ ...NO_MODE, guildBankDeposit: true })).toBe(false);
    expect(bagShiftLinks({ ...NO_MODE, vaultDeposit: true })).toBe(false);
    // bankOpen is the ONE consumer that deliberately does not read the superset:
    // the gate here is "does something else already own shift-click", and a bank
    // view with no deposit target has no split prompt to collide with. Pinned so
    // the exception is a tested decision, not an omission (every other consumer
    // of bankOpen goes inert; this one stays live).
    expect(bagShiftLinks({ ...NO_MODE, bankOpen: true })).toBe(true);
  });
});

describe('tradeOfferOpensPrompt', () => {
  it('opens for a fungible stack with room for more than one further unit', () => {
    expect(tradeOfferOpensPrompt({ itemId: 'mat_linen_cloth', count: 20 }, 20)).toBe(true);
    expect(tradeOfferOpensPrompt({ itemId: 'mat_linen_cloth', count: 20 }, 2)).toBe(true);
  });

  it('stays closed when at most one unit fits (a plain stage covers it)', () => {
    expect(tradeOfferOpensPrompt({ itemId: 'mat_linen_cloth', count: 20 }, 1)).toBe(false);
    expect(tradeOfferOpensPrompt({ itemId: 'mat_linen_cloth', count: 20 }, 0)).toBe(false);
  });

  it('never opens for an instanced copy (it stages as itself, the deposit rule)', () => {
    expect(
      tradeOfferOpensPrompt({ itemId: 'sword', count: 1, instance: { enchant: 'x' } }, 5),
    ).toBe(false);
  });
});

describe('bagsWindowShown', () => {
  it('reads the cold-load empty display as NOT shown so the first toggle opens (issue #1538)', () => {
    // The regression: the window is hidden by the .window CSS rule, so on a fresh
    // page load the inline display is '' (never 'none'). The old `!== 'none'` check
    // treated '' as shown and ran the close branch on the first press.
    expect(bagsWindowShown('')).toBe(false);
  });
  it('reads an explicitly hidden window as NOT shown', () => {
    expect(bagsWindowShown('none')).toBe(false);
  });
  it('reads any non-hidden value as shown (not pinned to the current shown value)', () => {
    // #bags is only ever assigned 'flex' today, but the guard checks the hidden
    // values (none / '') rather than pinning to 'flex', so it stays correct if the
    // shown value ever changes. Assert a non-'flex' non-hidden value still closes.
    expect(bagsWindowShown('flex')).toBe(true);
    expect(bagsWindowShown('block')).toBe(true);
  });
});

describe('bagDestroyAction', () => {
  it('destroys any regular item outside a transactional mode', () => {
    expect(bagDestroyAction(ITEMS.sword, NO_MODE)).toBe('discard');
    expect(bagDestroyAction(ITEMS.potion, NO_MODE)).toBe('discard');
    // quest items are destroyable too (they already are via left-click), unless noDiscard.
    expect(bagDestroyAction(ITEMS.questItem, NO_MODE)).toBe('discard');
  });

  it('protects a noDiscard item with feedback, never destroying it', () => {
    expect(bagDestroyAction(ITEMS.soulbound, NO_MODE)).toBe('discardBlocked');
  });

  it('protects a soulbound noDiscard item (Heroic Mark) from destruction too', () => {
    expect(bagDestroyAction(ITEMS.mark, NO_MODE)).toBe('discardBlocked');
  });

  it('lets bound equipment be destroyed so an accidental honor purchase cannot clog bags', () => {
    expect(bagDestroyAction({ kind: 'armor', soulbound: true }, NO_MODE)).toBe('discard');
  });

  it('is inert in every transactional mode (their own click/contextmenu owns the slot)', () => {
    for (const mode of [
      'tradeOpen',
      'mailAttach',
      'marketSell',
      'vendorOpen',
      'petFeed',
      'bankOpen',
      'bankDeposit',
      'guildBankDeposit',
      'vaultDeposit',
    ] as const) {
      expect(bagDestroyAction(ITEMS.sword, { ...NO_MODE, [mode]: true })).toBe('none');
      // even a normally-blocked item is 'none' (not 'discardBlocked') in these modes.
      expect(bagDestroyAction(ITEMS.soulbound, { ...NO_MODE, [mode]: true })).toBe('none');
    }
  });
});

describe('bagItemAction priority order', () => {
  it('uses the Forgefather Ember on click instead of offering to destroy it', () => {
    const ember = CATALOG_ITEMS.forgefathers_ember;
    expect(bagItemAction(ember, NO_MODE)).toBe('use');
    expect(bagTooltipHintKey(ember, NO_MODE)).toBe('itemUi.tooltip.clickUse');
  });
  it('honors trade > market-sell > vendor > pet-feed > quest > use', () => {
    expect(bagItemAction(ITEMS.sword, { ...NO_MODE, tradeOpen: true })).toBe('trade');
    expect(bagItemAction(ITEMS.sword, { ...NO_MODE, marketSell: true })).toBe('marketSell');
    expect(bagItemAction(ITEMS.questItem, { ...NO_MODE, marketSell: true })).toBe(
      'marketSellBlockedQuest',
    );
    expect(bagItemAction(ITEMS.bound, { ...NO_MODE, marketSell: true })).toBe(
      'marketSellBlockedNoMarket',
    );
    expect(bagItemAction(ITEMS.sword, { ...NO_MODE, vendorOpen: true })).toBe('vendorSell');
    expect(bagItemAction(ITEMS.sword, { ...NO_MODE, bankDeposit: true })).toBe('bankDeposit');
    expect(bagItemAction(ITEMS.questItem, { ...NO_MODE, bankDeposit: true })).toBe(
      'bankDepositBlockedQuest',
    );
    expect(bagItemAction(ITEMS.bread, { ...NO_MODE, petFeed: true })).toBe('petFeed');
    expect(bagItemAction(ITEMS.sword, { ...NO_MODE, petFeed: true })).toBe('petFeedBlocked');
    expect(bagItemAction(ITEMS.questItem, NO_MODE)).toBe('discardQuest');
    expect(bagItemAction(ITEMS.potion, NO_MODE)).toBe('use');
    // A recipe pattern falls through to the same 'use' rung: using it teaches
    // the recipe and consumes the copy.
    expect(bagItemAction(ITEMS.pattern, NO_MODE)).toBe('use');
  });

  it('stages a recipe pattern in every transfer mode like an ordinary tradable drop', () => {
    // A pattern carries no transfer restriction of its own (no noMarketList,
    // no soulbound, no quest kind), and that is a claim about the whole mode
    // matrix, not only the NO_MODE rung the case above covers. The literals
    // come first on purpose: a bare compare against the reference item would
    // stay green if the ladder broke for BOTH of them.
    const MODES = [
      'tradeOpen',
      'mailAttach',
      'marketSell',
      'vendorOpen',
      'guildBankDeposit',
      'bankDeposit',
    ] as const;
    const staged = MODES.map((mode) => bagItemAction(ITEMS.pattern, { ...NO_MODE, [mode]: true }));
    expect(staged).toEqual([
      'trade',
      'mailAttach',
      'marketSell',
      'vendorSell',
      'guildBankDeposit',
      'bankDeposit',
    ]);
    // And identical to the unrestricted reference item, so a def-level gate
    // added to patterns later cannot land without failing here.
    expect(staged).toEqual(
      MODES.map((mode) => bagItemAction(ITEMS.sword, { ...NO_MODE, [mode]: true })),
    );
  });
});

describe('the placeable feast classification (Farming Phase 12)', () => {
  it('classifies a def carrying the feast field as placeFeast, never plain use', () => {
    expect(bagItemAction(ITEMS.feastItem, NO_MODE)).toBe('placeFeast');
  });

  it('the hover previews the click the feast arm raises, in the feast`s own words', () => {
    // The frontend-seam review's ask plus the P12 QA copy deferral: the feast
    // needs a hint sub-line (hover-previews-click doctrine), and the click
    // SETS OUT the table (placeFeast), it never eats it, so the hint is the
    // dedicated set-out key, never the generic use line.
    expect(bagTooltipHintKey(ITEMS.feastItem, NO_MODE)).toBe('itemUi.tooltip.clickSetOut');
    // The real shipped def rides the same key (the fixture cannot detach).
    expect(bagTooltipHintKey(CATALOG_ITEMS.harvest_feast, NO_MODE)).toBe(
      'itemUi.tooltip.clickSetOut',
    );
  });

  it('keeps a plain junk def (no feast field) on the use ladder', () => {
    // The twin that keeps the arm honest: without it, classifying EVERY junk
    // item as placeFeast would pass the positive arm above.
    expect(bagItemAction(ITEMS.plainJunk, NO_MODE)).toBe('use');
  });

  it('a station-placing tool hovers the set-up hint, the feast pattern`s twin (phase 14)', () => {
    // ONE deployable-hint pattern: a placeable's hover speaks its family's
    // own placement verb (feast "set out", station "set up", the sim
    // placement line's verb), never the generic use line. Off the real
    // catalog def so the hint cannot detach from the item the sim places.
    expect(CATALOG_ITEMS.masters_field_forge).toBeDefined();
    expect(bagTooltipHintKey(CATALOG_ITEMS.masters_field_forge, NO_MODE)).toBe(
      'itemUi.tooltip.clickSetUp',
    );
    // The junk twin that keeps the arm honest: no use payload, no set-up hint.
    expect(bagTooltipHintKey(ITEMS.plainJunk, NO_MODE)).not.toBe('itemUi.tooltip.clickSetUp');
  });

  it('every window mode still outranks the feast arm (a vendor click sells it)', () => {
    expect(bagItemAction(ITEMS.feastItem, { ...NO_MODE, tradeOpen: true })).toBe('trade');
    expect(bagItemAction(ITEMS.feastItem, { ...NO_MODE, marketSell: true })).toBe('marketSell');
    expect(bagItemAction(ITEMS.feastItem, { ...NO_MODE, vendorOpen: true })).toBe('vendorSell');
    expect(bagItemAction(ITEMS.feastItem, { ...NO_MODE, bankDeposit: true })).toBe('bankDeposit');
    expect(bagItemAction(ITEMS.feastItem, { ...NO_MODE, petFeed: true })).toBe('petFeedBlocked');
  });

  it('the REAL shipped harvest_feast def classifies as placeFeast (the wiring is live)', () => {
    // Off the real catalog, so the classification cannot silently detach from
    // the item the sim actually places (a renamed field would red here while
    // every fixture arm above stayed green).
    expect(CATALOG_ITEMS.harvest_feast).toBeDefined();
    expect(bagItemAction(CATALOG_ITEMS.harvest_feast, NO_MODE)).toBe('placeFeast');
  });
});

describe('bagItemAction vault arms (the Materials Vault tab)', () => {
  const VAULT_MODE: BagMode = { ...NO_MODE, bankOpen: true, vaultDeposit: true };
  // The caller computes membership from the honest id set (the info shape has
  // no id); a material def here is just any def with the flag stamped on.
  const material = { ...ITEMS.potion, vaultMaterial: true };

  it('deposits a flagged material; refuses everything else with the not-material arm', () => {
    expect(bagItemAction(material, VAULT_MODE)).toBe('vaultDeposit');
    expect(bagItemAction(ITEMS.sword, VAULT_MODE)).toBe('vaultDepositBlockedNotMaterial');
    // A quest item is refused as a NON-MATERIAL (the set excludes it), never
    // via a quest-specific arm: the sim gates in the same order.
    expect(bagItemAction(ITEMS.questItem, VAULT_MODE)).toBe('vaultDepositBlockedNotMaterial');
  });

  it('deposits instance payloads and crafted provenance on a real material', () => {
    expect(bagItemAction(material, VAULT_MODE, { signer: 'Ana' })).toBe('vaultDeposit');
    expect(bagItemAction(material, VAULT_MODE, undefined, 'recipe_x')).toBe('vaultDeposit');
    // Identity does not widen eligibility: a non-material stays blocked.
    expect(bagItemAction(ITEMS.sword, VAULT_MODE, { signer: 'Ana' })).toBe(
      'vaultDepositBlockedNotMaterial',
    );
  });

  it('hints the vault pair on hover and offers nothing on an unknown cell', () => {
    expect(bagTooltipHintKey(material, VAULT_MODE)).toBe('hudChrome.bank.vaultDepositHint');
    expect(bagTooltipHintKey(ITEMS.sword, VAULT_MODE)).toBe('hudChrome.bank.vaultCannotDeposit');
    expect(bagTooltipHintKey(material, VAULT_MODE, { signer: 'Ana' })).toBe(
      'hudChrome.bank.vaultDepositHint',
    );
    expect(bagTooltipHintKey(material, VAULT_MODE, undefined, 'recipe_x')).toBe(
      'hudChrome.bank.vaultDepositHint',
    );
    expect(bagUnknownAction(VAULT_MODE)).toBe('none');
  });
});

describe('vendorSellIsInstant (the plain-click vendor sale safety gate)', () => {
  // The reported bug: selling gray junk one stack at a time (no confirm on a
  // plain vendor click) could vendor an adjacent, unrelated, enchanted item on
  // a single stray click, with no recourse beyond the bounded buyback list.
  // Only true junk (poor quality, no instance payload) may sell on the spot;
  // everything else routes the caller to a confirm prompt instead.
  it('true junk (poor quality, no instance) sells instantly', () => {
    expect(vendorSellIsInstant(ITEMS.junk)).toBe(true);
    expect(vendorSellIsInstant(ITEMS.junk, undefined)).toBe(true);
  });

  it('anything above poor quality needs confirmation, even with no instance payload', () => {
    expect(vendorSellIsInstant(ITEMS.sword)).toBe(false); // rare
    expect(vendorSellIsInstant(ITEMS.potion)).toBe(false); // common
    expect(vendorSellIsInstant(ITEMS.bound)).toBe(false); // uncommon
  });

  it('a poor-quality item carrying ANY instance payload also needs confirmation', () => {
    // A poor-quality copy can still carry an enchant (professions/enchanting.ts's
    // resolveApplyEnchantWorn gates on item kind/slot, never quality), so the
    // instance check must stand even when quality alone would say "junk".
    expect(vendorSellIsInstant(ITEMS.junk, { enchant: 'enchant_weapon_might' })).toBe(false);
    expect(vendorSellIsInstant(ITEMS.junk, { boundTo: 7 })).toBe(false);
    expect(vendorSellIsInstant(ITEMS.junk, { signer: 'Ayla' })).toBe(false);
  });

  it('an instanced non-junk copy needs confirmation on both counts', () => {
    expect(vendorSellIsInstant(ITEMS.sword, { rolled: { stats: { str: 1 } } })).toBe(false);
  });

  it('a poor-quality PLAIN-STACK craftedRecipeId marker also needs confirmation', () => {
    // craftedRecipeId is a SLOT-level field (InvSlot), deliberately kept off the
    // instance payload so common crafted gear does not gain a signer/masterwork/
    // enchant identity (types.ts). The gate must still catch it, or a poor-quality
    // recipe-minted stack would misread as safe junk despite carrying provenance.
    expect(vendorSellIsInstant(ITEMS.junk, undefined, 'recipe_tangled_weed')).toBe(false);
    expect(vendorSellIsInstant(ITEMS.junk, undefined, undefined)).toBe(true);
  });

  it('the REAL catalog: an adopted trophy prompts, grey trash still sells on the spot', () => {
    // Masterwrought phase 11l adopted seven junk mob drops as TROPHY_RECIPES
    // reagents (five promoted poor -> common, two already common). This
    // gate reads quality, so a plain vendor click on one routes to the
    // confirm prompt instead of selling instantly. The adopted list is
    // DERIVED from the shipped rows by the shared
    // tests/helpers/adopted_trophy_ids.ts (every junk-kind reagent of a
    // trophy row that no other recipe also consumes) and held equal to the
    // literal, so a newly adopted trophy cannot leave this arm silently
    // under-covering and a re-picked reagent reds the literal. Pinned off
    // the shipped defs so the gate cannot detach from what the catalog says.
    // The chipped tusk left the list when the sixth fix round
    // output-excluded it, and the bogiron nugget and the cracked fetish when
    // the 11l QA excluded them the same way: poor again, all three sell on
    // the spot like the holdouts.
    const adopted = [
      'bandit_bandana',
      'cracked_ogre_tusk',
      'cracked_wyrm_scale',
      'emberwing_cinderscale',
      'mudfin_scale',
      'old_cragmaws_pelt',
      'tallow_candle',
    ];
    // A do-not-shrink marker, not a pin: it compares the literal to itself
    // and can only red when someone edits the list above. The derived
    // equality on the next line is the pin.
    expect(adopted).toHaveLength(7);
    expect(adoptedTrophyIds(CATALOG_ITEMS)).toEqual(adopted);
    for (const id of adopted) {
      expect(CATALOG_ITEMS[id], `${id} is a real item`).toBeDefined();
      expect(vendorSellIsInstant(CATALOG_ITEMS[id]), `${id} prompts now`).toBe(false);
    }
    for (const id of [
      'tangled_weed',
      'soggy_moccasin',
      'chipped_tusk',
      'bogiron_nugget',
      'cracked_fetish',
    ]) {
      expect(CATALOG_ITEMS[id], `${id} is a real item`).toBeDefined();
      expect(vendorSellIsInstant(CATALOG_ITEMS[id]), `${id} still sells instantly`).toBe(true);
    }
  });
});

describe('transfer-locked instanced copies (issue 1165)', () => {
  const ARMED = { bindOnTrade: true };
  const STAMPED = { bindOnTrade: true, boundTo: 7 };
  const SIGNED = { signer: 'Ayla' };

  it('blocks a locked copy in market-sell mode, in place, for armed AND stamped', () => {
    expect(bagItemAction(ITEMS.sword, { ...NO_MODE, marketSell: true }, ARMED)).toBe(
      'marketSellBlockedBound',
    );
    expect(bagItemAction(ITEMS.sword, { ...NO_MODE, marketSell: true }, STAMPED)).toBe(
      'marketSellBlockedBound',
    );
  });

  it('blocks a locked copy in mail-attach mode, in place, for armed AND stamped', () => {
    expect(bagItemAction(ITEMS.sword, { ...NO_MODE, mailAttach: true }, ARMED)).toBe(
      'mailAttachBlockedBound',
    );
    expect(bagItemAction(ITEMS.sword, { ...NO_MODE, mailAttach: true }, STAMPED)).toBe(
      'mailAttachBlockedBound',
    );
  });

  it('an UNLOCKED instanced copy stages normally: signed goods list and mail', () => {
    expect(bagItemAction(ITEMS.sword, { ...NO_MODE, marketSell: true }, SIGNED)).toBe('marketSell');
    expect(bagItemAction(ITEMS.sword, { ...NO_MODE, mailAttach: true }, SIGNED)).toBe('mailAttach');
  });

  it('the def-level gates still outrank the lock: quest/noMarketList block first', () => {
    expect(bagItemAction(ITEMS.questItem, { ...NO_MODE, marketSell: true }, STAMPED)).toBe(
      'marketSellBlockedQuest',
    );
    expect(bagItemAction(ITEMS.bound, { ...NO_MODE, mailAttach: true }, STAMPED)).toBe(
      'mailAttachBlocked',
    );
  });

  it('a lock never blocks outside the two pipe modes: vendor/bank/trade are unchanged', () => {
    expect(bagItemAction(ITEMS.sword, { ...NO_MODE, tradeOpen: true }, STAMPED)).toBe('trade');
    expect(bagItemAction(ITEMS.sword, { ...NO_MODE, vendorOpen: true }, STAMPED)).toBe(
      'vendorSell',
    );
    expect(bagItemAction(ITEMS.sword, { ...NO_MODE, bankDeposit: true }, STAMPED)).toBe(
      'bankDeposit',
    );
  });

  it('the tooltip hint mirrors the block: cannot-market for locked copies, the specific bound reason for mail', () => {
    expect(bagTooltipHintKey(ITEMS.sword, { ...NO_MODE, marketSell: true }, STAMPED)).toBe(
      'itemUi.tooltip.cannotMarket',
    );
    // Mail-attach names the SPECIFIC reason (bound, not generically unmailable),
    // for both an armed grant and an already-stamped copy: a disenchant typed
    // secondary (e.g. resonant_thread) reads this same reason, distinguishing
    // "bound until traded in person" from the def-level cannotMail line below.
    expect(bagTooltipHintKey(ITEMS.sword, { ...NO_MODE, mailAttach: true }, ARMED)).toBe(
      'hudChrome.mailbox.result.noMailBound',
    );
    expect(bagTooltipHintKey(ITEMS.sword, { ...NO_MODE, mailAttach: true }, STAMPED)).toBe(
      'hudChrome.mailbox.result.noMailBound',
    );
    expect(bagTooltipHintKey(ITEMS.sword, { ...NO_MODE, marketSell: true }, SIGNED)).toBe(
      'itemUi.tooltip.clickMarketList',
    );
    expect(bagTooltipHintKey(ITEMS.sword, { ...NO_MODE, mailAttach: true }, SIGNED)).toBe(
      'hudChrome.mailbox.clickAttach',
    );
  });

  it('a def-level mail block (quest/noMarketList) keeps the generic reason, distinct from a per-copy lock', () => {
    // A def-level refusal has no "trade it once and it clears" story (the item
    // itself is quest-bound or unlistable), so it must NOT read the specific
    // noMailBound line the per-copy lock earns above: they are different reasons
    // and the generic line stays correct for this one.
    expect(bagTooltipHintKey(ITEMS.questItem, { ...NO_MODE, mailAttach: true })).toBe(
      'hudChrome.mailbox.cannotMail',
    );
    expect(bagTooltipHintKey(ITEMS.bound, { ...NO_MODE, mailAttach: true })).toBe(
      'hudChrome.mailbox.cannotMail',
    );
    // Even carrying a per-copy lock on top, the def-level gate still outranks it
    // (bagItemAction's own priority, mirrored here): still the generic reason.
    expect(bagTooltipHintKey(ITEMS.bound, { ...NO_MODE, mailAttach: true }, STAMPED)).toBe(
      'hudChrome.mailbox.cannotMail',
    );
  });
});

describe('soulbound transfer affordances', () => {
  const PARTY_WINDOW = {
    partyTrade: { untilMs: 10_000, eligible: ['Alice', 'Bob'] },
  };

  it('stages a marked soulbound copy for player trade while keeping every anonymous pipe blocked', () => {
    expect([
      bagItemAction(ITEMS.mark, { ...NO_MODE, tradeOpen: true }, PARTY_WINDOW),
      bagItemAction(ITEMS.mark, { ...NO_MODE, mailAttach: true }, PARTY_WINDOW),
      bagItemAction(ITEMS.mark, { ...NO_MODE, marketSell: true }, PARTY_WINDOW),
      bagItemAction(ITEMS.mark, { ...NO_MODE, vendorOpen: true }, PARTY_WINDOW),
    ]).toEqual([
      'trade',
      'transferBlockedSoulbound',
      'transferBlockedSoulbound',
      'transferBlockedSoulbound',
    ]);
  });

  it('advertises player trade only for a marked soulbound copy', () => {
    expect([
      bagTooltipHintKey(ITEMS.mark, { ...NO_MODE, tradeOpen: true }, PARTY_WINDOW),
      bagTooltipHintKey(ITEMS.mark, { ...NO_MODE, mailAttach: true }, PARTY_WINDOW),
      bagTooltipHintKey(ITEMS.mark, { ...NO_MODE, marketSell: true }, PARTY_WINDOW),
      bagTooltipHintKey(ITEMS.mark, { ...NO_MODE, vendorOpen: true }, PARTY_WINDOW),
    ]).toEqual([
      'itemUi.tooltip.clickTradeOffer',
      'hudChrome.itemSoulbound',
      'hudChrome.itemSoulbound',
      'hudChrome.itemSoulbound',
    ]);
  });

  it('blocks the trade action and hint once the host clock says the marker expired', () => {
    const tradeMode = { ...NO_MODE, tradeOpen: true };
    expect(bagItemAction(ITEMS.mark, tradeMode, PARTY_WINDOW, undefined, false)).toBe(
      'transferBlockedSoulbound',
    );
    expect(bagTooltipHintKey(ITEMS.mark, tradeMode, PARTY_WINDOW, undefined, false)).toBe(
      'hudChrome.itemSoulbound',
    );
  });

  it('blocks trade, mail, market, and vendor clicks instead of staging a Heroic Mark transfer', () => {
    expect([
      bagItemAction(ITEMS.mark, { ...NO_MODE, tradeOpen: true }),
      bagItemAction(ITEMS.mark, { ...NO_MODE, mailAttach: true }),
      bagItemAction(ITEMS.mark, { ...NO_MODE, marketSell: true }),
      bagItemAction(ITEMS.mark, { ...NO_MODE, vendorOpen: true }),
    ]).toEqual([
      'transferBlockedSoulbound',
      'transferBlockedSoulbound',
      'transferBlockedSoulbound',
      'transferBlockedSoulbound',
    ]);
  });

  it('labels every blocked transfer as soulbound instead of advertising the action', () => {
    expect([
      bagTooltipHintKey(ITEMS.mark, { ...NO_MODE, tradeOpen: true }),
      bagTooltipHintKey(ITEMS.mark, { ...NO_MODE, mailAttach: true }),
      bagTooltipHintKey(ITEMS.mark, { ...NO_MODE, marketSell: true }),
      bagTooltipHintKey(ITEMS.mark, { ...NO_MODE, vendorOpen: true }),
    ]).toEqual([
      'hudChrome.itemSoulbound',
      'hudChrome.itemSoulbound',
      'hudChrome.itemSoulbound',
      'hudChrome.itemSoulbound',
    ]);
  });
});

describe('bagItemAction bank socket arm (phase 07)', () => {
  const SOCKET_MODE: BagMode = {
    ...NO_MODE,
    bankOpen: true,
    bankDeposit: true,
    bankSocketable: true,
  };

  it('sockets a payload-free bag while an unlocked socket is empty', () => {
    expect(bagItemAction(ITEMS.pouch, SOCKET_MODE)).toBe('bankSocketBag');
  });

  it('falls back to the plain deposit per blocked dimension, one arm each', () => {
    // No open socket: the click still banks the bag, as an item.
    expect(bagItemAction(ITEMS.pouch, { ...SOCKET_MODE, bankSocketable: false })).toBe(
      'bankDeposit',
    );
    // An instance payload: sockets store bare ids (the sim's #2837 peek would
    // refuse), so the copy deposits instead of erroring.
    expect(bagItemAction(ITEMS.pouch, SOCKET_MODE, { signer: 'Maker' })).toBe('bankDeposit');
    // Crafted provenance: same bare-id rule, same deposit fallback.
    expect(bagItemAction(ITEMS.pouch, SOCKET_MODE, undefined, 'tailoring_linen_pouch')).toBe(
      'bankDeposit',
    );
    // A non-bag never sockets, whatever the mode says.
    expect(bagItemAction(ITEMS.sword, SOCKET_MODE)).toBe('bankDeposit');
  });

  it('keeps the quest block ABOVE the socket arm', () => {
    expect(bagItemAction(ITEMS.questItem, SOCKET_MODE)).toBe('bankDepositBlockedQuest');
  });

  it('the hover hint mirrors the click arm exactly, dimension for dimension', () => {
    expect(bagTooltipHintKey(ITEMS.pouch, SOCKET_MODE)).toBe('hudChrome.bank.socketHint');
    expect(bagTooltipHintKey(ITEMS.pouch, { ...SOCKET_MODE, bankSocketable: false })).toBe(
      'hudChrome.bank.depositHint',
    );
    expect(bagTooltipHintKey(ITEMS.pouch, SOCKET_MODE, { signer: 'Maker' })).toBe(
      'hudChrome.bank.depositHint',
    );
    expect(bagTooltipHintKey(ITEMS.pouch, SOCKET_MODE, undefined, 'tailoring_linen_pouch')).toBe(
      'hudChrome.bank.depositHint',
    );
    expect(bagTooltipHintKey(ITEMS.sword, SOCKET_MODE)).toBe('hudChrome.bank.depositHint');
    expect(bagTooltipHintKey(ITEMS.questItem, SOCKET_MODE)).toBe('hudChrome.bank.cannotDeposit');
  });
});

describe('bagItemAction guild bank socket arm', () => {
  const GUILD_SOCKET_MODE: BagMode = {
    ...NO_MODE,
    bankOpen: true,
    guildBankDeposit: true,
    guildBankSocketable: true,
  };

  it('sockets a payload-free bag into the guild bank while a socket is open', () => {
    expect(bagItemAction(ITEMS.pouch, GUILD_SOCKET_MODE)).toBe('guildBankSocketBag');
  });

  it('falls back to the plain guild deposit per blocked dimension, one arm each', () => {
    expect(bagItemAction(ITEMS.pouch, { ...GUILD_SOCKET_MODE, guildBankSocketable: false })).toBe(
      'guildBankDeposit',
    );
    expect(bagItemAction(ITEMS.pouch, GUILD_SOCKET_MODE, { signer: 'Maker' })).toBe(
      'guildBankDeposit',
    );
    expect(bagItemAction(ITEMS.pouch, GUILD_SOCKET_MODE, undefined, 'tailoring_linen_pouch')).toBe(
      'guildBankDeposit',
    );
    expect(bagItemAction(ITEMS.sword, GUILD_SOCKET_MODE)).toBe('guildBankDeposit');
    // The personal socket flag never arms the guild arm.
    expect(
      bagItemAction(ITEMS.pouch, {
        ...GUILD_SOCKET_MODE,
        guildBankSocketable: false,
        bankSocketable: true,
      }),
    ).toBe('guildBankDeposit');
  });

  it('keeps the guild deny checks ABOVE the socket arm', () => {
    expect(bagItemAction(ITEMS.questItem, GUILD_SOCKET_MODE)).toBe('guildBankDepositBlockedQuest');
  });

  it('the hover hint mirrors the click arm exactly, dimension for dimension', () => {
    expect(bagTooltipHintKey(ITEMS.pouch, GUILD_SOCKET_MODE)).toBe(
      'hudChrome.bank.guildSocketHint',
    );
    expect(
      bagTooltipHintKey(ITEMS.pouch, { ...GUILD_SOCKET_MODE, guildBankSocketable: false }),
    ).toBe('hudChrome.bank.guildDepositHint');
    expect(bagTooltipHintKey(ITEMS.pouch, GUILD_SOCKET_MODE, { signer: 'Maker' })).toBe(
      'hudChrome.bank.guildDepositHint',
    );
    expect(
      bagTooltipHintKey(ITEMS.pouch, GUILD_SOCKET_MODE, undefined, 'tailoring_linen_pouch'),
    ).toBe('hudChrome.bank.guildDepositHint');
    expect(bagTooltipHintKey(ITEMS.sword, GUILD_SOCKET_MODE)).toBe(
      'hudChrome.bank.guildDepositHint',
    );
  });
});

describe('bag mode chain order pin (insertion guard)', () => {
  // Pins the RELATIVE order between simultaneously-on modes, not just each mode
  // alone (the priority-order test above flips one flag at a time, so a ladder
  // reorder between two on-modes could survive it). The cascade peels every mode
  // in ladder order and ends by proving it reached NO_MODE, so adding a BagMode
  // flag without adding its peel step in the right rung fails here by type and
  // by value. Extend this cascade in the SAME commit as any BagMode change.
  const ALL_MODES: BagMode = {
    tradeOpen: true,
    mailAttach: true,
    marketSell: true,
    vendorOpen: true,
    bankOpen: true,
    bankDeposit: true,
    // ON like every rung, even though it is a MODIFIER inside the bankDeposit
    // rung rather than a rung of its own: the cascade's bankDeposit step walks
    // its bag arm too (socket over deposit for a payload-free bag).
    bankSocketable: true,
    guildBankDeposit: true,
    // The guild twin of bankSocketable: a modifier inside the guild rung.
    guildBankSocketable: true,
    // ON, like every other rung: the guard's whole job is to walk EVERY rung
    // in ladder order (an off flag would let the vault rung move without a
    // red, defeating the insertion guard by value).
    vaultDeposit: true,
    petFeed: true,
  };

  it('peels the action ladder one rung at a time: trade > mail-attach > market-sell > vendor > guild-bank-deposit > bank-deposit > vault-deposit > bank-open-no-target > pet-feed > kind fallbacks', () => {
    let mode = { ...ALL_MODES };
    expect(bagItemAction(ITEMS.sword, mode)).toBe('trade');
    mode = { ...mode, tradeOpen: false };
    expect(bagItemAction(ITEMS.sword, mode)).toBe('mailAttach');
    mode = { ...mode, mailAttach: false };
    expect(bagItemAction(ITEMS.sword, mode)).toBe('marketSell');
    mode = { ...mode, marketSell: false };
    expect(bagItemAction(ITEMS.sword, mode)).toBe('vendorSell');
    mode = { ...mode, vendorOpen: false };
    expect(bagItemAction(ITEMS.sword, mode)).toBe('guildBankDeposit');
    expect(bagItemAction(ITEMS.questItem, mode)).toBe('guildBankDepositBlockedQuest');
    // The guild rung's bag arm: socket while the guild bank has an open
    // socket; peel the modifier and the same click deposits the bag.
    expect(bagItemAction(ITEMS.pouch, mode)).toBe('guildBankSocketBag');
    mode = { ...mode, guildBankSocketable: false };
    expect(bagItemAction(ITEMS.pouch, mode)).toBe('guildBankDeposit');
    mode = { ...mode, guildBankDeposit: false };
    expect(bagItemAction(ITEMS.sword, mode)).toBe('bankDeposit');
    expect(bagItemAction(ITEMS.questItem, mode)).toBe('bankDepositBlockedQuest');
    // The bankDeposit rung's bag arm (phase 07): socket while a payload-free
    // bag has an open socket; peel the modifier and the same click deposits.
    expect(bagItemAction(ITEMS.pouch, mode)).toBe('bankSocketBag');
    mode = { ...mode, bankSocketable: false };
    expect(bagItemAction(ITEMS.pouch, mode)).toBe('bankDeposit');
    mode = { ...mode, bankDeposit: false };
    // The VAULT rung sits below the personal deposit and ABOVE the no-target
    // stop (the real wiring arms it with bankOpen: true, so a rung below the
    // stop would never fire): a material deposits, everything else speaks the
    // not-material line.
    expect(bagItemAction({ ...ITEMS.potion, vaultMaterial: true }, mode)).toBe('vaultDeposit');
    expect(bagItemAction(ITEMS.sword, mode)).toBe('vaultDepositBlockedNotMaterial');
    mode = { ...mode, vaultDeposit: false };
    // The no-target rung: the bank is still OPEN, so the click stops here for
    // every item kind rather than dropping to the rungs that act on the item.
    expect(bagItemAction(ITEMS.sword, mode)).toBe('bankDepositBlockedNoTarget');
    expect(bagItemAction(ITEMS.potion, mode)).toBe('bankDepositBlockedNoTarget');
    expect(bagItemAction(ITEMS.bread, mode)).toBe('bankDepositBlockedNoTarget');
    expect(bagItemAction(ITEMS.questItem, mode)).toBe('bankDepositBlockedNoTarget');
    mode = { ...mode, bankOpen: false };
    expect(bagItemAction(ITEMS.bread, mode)).toBe('petFeed');
    expect(bagItemAction(ITEMS.sword, mode)).toBe('petFeedBlocked');
    mode = { ...mode, petFeed: false };
    expect(mode).toEqual(NO_MODE);
    expect(bagItemAction(ITEMS.questItem, mode)).toBe('discardQuest');
    expect(bagItemAction(ITEMS.sword, mode)).toBe('use');
  });

  it('a bank open with NEITHER deposit armed never falls through to the use ladder', () => {
    // The regression this rung exists for (PR #2812 review): disarming both
    // deposit modes for the guild pane's Log view left the ladder falling out
    // the bottom, so an officer reading the activity log who clicked a bag item
    // DRANK / EQUIPPED / SUMMONED it. Every kind that has a default action below
    // the bank rungs is pinned here, and the mount/bag/quest kinds are named
    // explicitly because each reaches a DIFFERENT sink (useItem, equipBag, the
    // destroy prompt).
    const logView: BagMode = { ...NO_MODE, bankOpen: true };
    for (const key of ['sword', 'potion', 'bread', 'rod', 'questItem', 'bound', 'mark'] as const) {
      expect(bagItemAction(ITEMS[key], logView), key).toBe('bankDepositBlockedNoTarget');
    }
    expect(bagItemAction({ kind: 'bag' }, logView)).toBe('bankDepositBlockedNoTarget');
    expect(bagItemAction({ kind: 'mount' }, logView)).toBe('bankDepositBlockedNoTarget');
    // Control: the SAME items with the bank closed keep their default actions,
    // so the rung is proven to be the bank's doing and not a blanket refusal.
    expect(bagItemAction(ITEMS.sword, NO_MODE)).toBe('use');
    expect(bagItemAction({ kind: 'bag' }, NO_MODE)).toBe('equipBag');
    expect(bagItemAction(ITEMS.questItem, NO_MODE)).toBe('discardQuest');
    // And an ARMED deposit still outranks the no-target rung in both panes.
    expect(bagItemAction(ITEMS.sword, { ...logView, bankDeposit: true })).toBe('bankDeposit');
    expect(bagItemAction(ITEMS.sword, { ...logView, guildBankDeposit: true })).toBe(
      'guildBankDeposit',
    );
  });

  it('the open bank with no deposit target keeps destroy and the tooltip honest', () => {
    // The same disarm re-armed two OTHER affordances that the open bank owns:
    // shift+right-click destroy went live over a reading surface, and the
    // tooltip advertised "Click to equip" for a click that is now refused.
    const logView: BagMode = { ...NO_MODE, bankOpen: true };
    expect(bagDestroyAction(ITEMS.sword, logView)).toBe('none');
    expect(bagDestroyAction(ITEMS.soulbound, logView)).toBe('none');
    // Control: with the bank fully closed the destroy affordance is live again.
    expect(bagDestroyAction(ITEMS.sword, NO_MODE)).toBe('discard');
    expect(bagTooltipHintKey(ITEMS.sword, logView)).toBe('hudChrome.bank.cannotDepositNow');
    expect(bagTooltipHintKey(ITEMS.questItem, logView)).toBe('hudChrome.bank.cannotDepositNow');
    expect(bagTooltipHintKey(ITEMS.potion, logView)).toBe('hudChrome.bank.cannotDepositNow');
    // Control: closed bank, and each armed pane, keep their own hints.
    expect(bagTooltipHintKey(ITEMS.sword, NO_MODE)).toBe('itemUi.tooltip.clickEquip');
    expect(bagTooltipHintKey(ITEMS.sword, { ...logView, bankDeposit: true })).toBe(
      'hudChrome.bank.depositHint',
    );
    expect(bagTooltipHintKey(ITEMS.sword, { ...logView, guildBankDeposit: true })).toBe(
      'hudChrome.bank.guildDepositHint',
    );
  });

  it('guild-bank-deposit pre-empts every pipe dimension in place (never falling to a lower rung)', () => {
    const mode = { ...NO_MODE, guildBankDeposit: true };
    // Allowed: an ordinary item, and an unlocked instanced copy.
    expect(bagItemAction(ITEMS.sword, mode)).toBe('guildBankDeposit');
    expect(bagItemAction(ITEMS.sword, mode, { signer: 'Ada' })).toBe('guildBankDeposit');
    // Quest / soulbound / noMarketList / per-copy transfer lock each deny with
    // their own arm (voicing the exact sim line at the consumer).
    expect(bagItemAction(ITEMS.questItem, mode)).toBe('guildBankDepositBlockedQuest');
    expect(bagItemAction(ITEMS.mark, mode)).toBe('guildBankDepositBlockedSoulbound');
    expect(bagItemAction(ITEMS.bound, mode)).toBe('guildBankDepositBlockedNoTransfer');
    expect(bagItemAction(ITEMS.sword, mode, { bindOnTrade: true })).toBe(
      'guildBankDepositBlockedNoTransfer',
    );
    expect(bagItemAction(ITEMS.sword, mode, { boundTo: 7 })).toBe(
      'guildBankDepositBlockedNoTransfer',
    );
    // Even with the pet-feed rung armed below, a deny blocks in place.
    expect(bagItemAction(ITEMS.questItem, { ...mode, petFeed: true })).toBe(
      'guildBankDepositBlockedQuest',
    );
  });

  it('blocked variants block in place, they never fall through to a lower rung', () => {
    // A mail-blocked item must NOT fall to market-sell even with that mode on.
    expect(bagItemAction(ITEMS.questItem, { ...ALL_MODES, tradeOpen: false })).toBe(
      'mailAttachBlocked',
    );
    expect(bagItemAction(ITEMS.bound, { ...ALL_MODES, tradeOpen: false })).toBe(
      'mailAttachBlocked',
    );
    // A market-blocked item must NOT fall to vendor even with vendor on.
    expect(
      bagItemAction(ITEMS.questItem, { ...ALL_MODES, tradeOpen: false, mailAttach: false }),
    ).toBe('marketSellBlockedQuest');
    expect(bagItemAction(ITEMS.bound, { ...ALL_MODES, tradeOpen: false, mailAttach: false })).toBe(
      'marketSellBlockedNoMarket',
    );
    // A quest item blocks in place at the GUILD bank rung; it must NOT fall
    // through to the personal bank rung or pet-feed.
    expect(
      bagItemAction(ITEMS.questItem, {
        ...ALL_MODES,
        tradeOpen: false,
        mailAttach: false,
        marketSell: false,
        vendorOpen: false,
      }),
    ).toBe('guildBankDepositBlockedQuest');
    // A quest item blocks in place at the bank; it must NOT fall through to pet-feed.
    expect(
      bagItemAction(ITEMS.questItem, {
        ...ALL_MODES,
        tradeOpen: false,
        mailAttach: false,
        marketSell: false,
        vendorOpen: false,
        guildBankDeposit: false,
        vaultDeposit: false,
      }),
    ).toBe('bankDepositBlockedQuest');
  });

  it('peels the tooltip-hint ladder the same way (pet-feed contributes no hint)', () => {
    let mode = { ...ALL_MODES };
    expect(bagTooltipHintKey(ITEMS.sword, mode)).toBe('itemUi.tooltip.clickTradeOffer');
    mode = { ...mode, tradeOpen: false };
    expect(bagTooltipHintKey(ITEMS.sword, mode)).toBe('hudChrome.mailbox.clickAttach');
    expect(bagTooltipHintKey(ITEMS.questItem, mode)).toBe('hudChrome.mailbox.cannotMail');
    mode = { ...mode, mailAttach: false };
    expect(bagTooltipHintKey(ITEMS.sword, mode)).toBe('itemUi.tooltip.clickMarketList');
    mode = { ...mode, marketSell: false };
    expect(bagTooltipHintKey(ITEMS.sword, mode)).toBe('itemUi.tooltip.clickSell');
    mode = { ...mode, vendorOpen: false };
    // The guild tab carries its OWN hint keys (the consequences differ from
    // the personal pane), and its cannot arm covers every pipe dimension,
    // not only quest.
    expect(bagTooltipHintKey(ITEMS.sword, mode)).toBe('hudChrome.bank.guildDepositHint');
    expect(bagTooltipHintKey(ITEMS.questItem, mode)).toBe('hudChrome.bank.guildCannotDeposit');
    expect(bagTooltipHintKey(ITEMS.mark, mode)).toBe('hudChrome.bank.guildCannotDeposit');
    expect(bagTooltipHintKey(ITEMS.bound, mode)).toBe('hudChrome.bank.guildCannotDeposit');
    expect(bagTooltipHintKey(ITEMS.sword, mode, { boundTo: 7 })).toBe(
      'hudChrome.bank.guildCannotDeposit',
    );
    expect(bagTooltipHintKey(ITEMS.pouch, mode)).toBe('hudChrome.bank.guildSocketHint');
    mode = { ...mode, guildBankSocketable: false };
    expect(bagTooltipHintKey(ITEMS.pouch, mode)).toBe('hudChrome.bank.guildDepositHint');
    mode = { ...mode, guildBankDeposit: false };
    expect(bagTooltipHintKey(ITEMS.sword, mode)).toBe('hudChrome.bank.depositHint');
    expect(bagTooltipHintKey(ITEMS.questItem, mode)).toBe('hudChrome.bank.cannotDeposit');
    // The bag arm's hint, then its peel (the action cascade's twin).
    expect(bagTooltipHintKey(ITEMS.pouch, mode)).toBe('hudChrome.bank.socketHint');
    mode = { ...mode, bankSocketable: false };
    expect(bagTooltipHintKey(ITEMS.pouch, mode)).toBe('hudChrome.bank.depositHint');
    mode = { ...mode, bankDeposit: false };
    // The vault rung's hint pair, in the same ladder slot as its action rung:
    // a material advertises the deposit, everything else the cannot line.
    expect(bagTooltipHintKey({ ...ITEMS.potion, vaultMaterial: true }, mode)).toBe(
      'hudChrome.bank.vaultDepositHint',
    );
    expect(bagTooltipHintKey(ITEMS.sword, mode)).toBe('hudChrome.bank.vaultCannotDeposit');
    mode = { ...mode, vaultDeposit: false };
    // The no-target rung: still an OPEN bank, so the hint says so instead of
    // advertising an equip the click will refuse.
    expect(bagTooltipHintKey(ITEMS.sword, mode)).toBe('hudChrome.bank.cannotDepositNow');
    mode = { ...mode, bankOpen: false };
    // Pet-feed has no tooltip hint: a weapon falls through to the kind branch.
    expect(bagTooltipHintKey(ITEMS.sword, mode)).toBe('itemUi.tooltip.clickEquip');
    mode = { ...mode, petFeed: false };
    expect(mode).toEqual(NO_MODE);
  });

  it('shift-to-chat-link stays vendor- and bank-owned even with every mode on', () => {
    expect(bagShiftLinks(ALL_MODES)).toBe(false);
    // Vendor AND both bank modes each own shift; turning off only some keeps it owned.
    expect(bagShiftLinks({ ...ALL_MODES, vendorOpen: false })).toBe(false);
    expect(bagShiftLinks({ ...ALL_MODES, bankDeposit: false })).toBe(false);
    expect(bagShiftLinks({ ...ALL_MODES, vendorOpen: false, bankDeposit: false })).toBe(false);
    expect(
      bagShiftLinks({
        ...ALL_MODES,
        vendorOpen: false,
        bankDeposit: false,
        guildBankDeposit: false,
        vaultDeposit: false,
      }),
    ).toBe(true);
  });
});

describe('bagTooltipHintKey', () => {
  it('matches the mode-then-kind branch', () => {
    expect(bagTooltipHintKey(ITEMS.sword, { ...NO_MODE, tradeOpen: true })).toBe(
      'itemUi.tooltip.clickTradeOffer',
    );
    expect(bagTooltipHintKey(ITEMS.questItem, { ...NO_MODE, marketSell: true })).toBe(
      'itemUi.tooltip.cannotMarket',
    );
    expect(bagTooltipHintKey(ITEMS.sword, { ...NO_MODE, marketSell: true })).toBe(
      'itemUi.tooltip.clickMarketList',
    );
    expect(bagTooltipHintKey(ITEMS.questItem, { ...NO_MODE, vendorOpen: true })).toBe(
      'itemUi.tooltip.cannotVendor',
    );
    expect(bagTooltipHintKey(ITEMS.sword, { ...NO_MODE, vendorOpen: true })).toBe(
      'itemUi.tooltip.clickSell',
    );
    expect(bagTooltipHintKey(ITEMS.sword, { ...NO_MODE, bankDeposit: true })).toBe(
      'hudChrome.bank.depositHint',
    );
    expect(bagTooltipHintKey(ITEMS.questItem, { ...NO_MODE, bankDeposit: true })).toBe(
      'hudChrome.bank.cannotDeposit',
    );
    expect(bagTooltipHintKey(ITEMS.questItem, NO_MODE)).toBe('itemUi.tooltip.clickDestroy');
    expect(bagTooltipHintKey(ITEMS.sword, NO_MODE)).toBe('itemUi.tooltip.clickEquip');
    expect(bagTooltipHintKey(ITEMS.bread, NO_MODE)).toBe('itemUi.tooltip.clickConsume');
    expect(bagTooltipHintKey(ITEMS.potion, NO_MODE)).toBe('itemUi.tooltip.clickUseInstant');
    // Elixirs and scrolls consume instantly on click like a potion (the
    // widened items.ts arm), so the hover previews the same instant use.
    expect(bagTooltipHintKey(ITEMS.elixir, NO_MODE)).toBe('itemUi.tooltip.clickUseInstant');
    expect(bagTooltipHintKey(ITEMS.scroll, NO_MODE)).toBe('itemUi.tooltip.clickUseInstant');
    expect(bagTooltipHintKey(ITEMS.rod, NO_MODE)).toBe('itemUi.tooltip.clickUse');
    // Charms refuse bag use (sim: "Open Professions to slot that."); the hint
    // must not advertise click-to-use for a click that only errors.
    expect(bagTooltipHintKey(ITEMS.charm, NO_MODE)).toBe(
      'hudChrome.professions.toolEffectTooltip.openProfessions',
    );
    expect(bagTooltipHintKey({ kind: 'junk' }, NO_MODE)).toBe('');
    // A recipe pattern hints click-to-use, like the fishing rod above.
    expect(bagTooltipHintKey(ITEMS.pattern, NO_MODE)).toBe('itemUi.tooltip.clickUse');
  });

  it('raw cooking catches are not clickConsume (junk reagents, no food kind)', () => {
    // Phase 2: live catalog catches are kind junk with no use; bag affordance
    // must not advertise consume. Right-click still hits useItem and shows the
    // refuse toast via the Phase 1 error pipeline.
    for (const id of RAW_COOKING_CATCH_IDS) {
      const rawCatch = CATALOG_ITEMS[id];
      expect(rawCatch, id).toBeTruthy();
      expect(rawCatch.kind, id).toBe('junk');
      expect(bagTooltipHintKey(rawCatch, NO_MODE), id).toBe('');
      expect(bagItemAction(rawCatch, NO_MODE), id).toBe('use');
      expect(bagItemAction(rawCatch, { ...NO_MODE, petFeed: true }), id).toBe('petFeedBlocked');
    }
  });
});

describe('buildBagGrid in the two-pool tolerated-overflow state', () => {
  it('models a general-over-budget inventory as overflow, never dropping a cell', () => {
    // The state normal play reaches since phase 05 (general pool over budget
    // after a satchel swap, materials headroom then consumed): 29 stacks
    // against a 28 summed budget. The grid appends the excess past its cells
    // (layoutBagCells' tolerated-overflow tail) and reports it, so nothing
    // vanishes and the counter can wear its `over` state.
    const inv: InvSlot[] = Array.from({ length: 29 }, (_, i) => ({
      itemId: `stack_${i}`,
      count: 1,
    }));
    const lookup: ItemLookup = () => undefined;
    const model = buildBagGrid(inv, lookup, DEFAULT_BAG_FILTER, 28);
    expect(model.state).toBe('items');
    expect(model.overflow).toBe(1);
    expect(model.emptyCells).toBe(0);
    expect(model.cells).toHaveLength(29); // 28 real cells + the appended tail
  });
});

describe('carriedPools (the phase 08 carried split readout)', () => {
  // Real catalog ids on purpose: the split reads the live ITEMS table through
  // the SAME shared helpers the sim's carried gates consume (poolCapacityOf
  // over BACKPACK_SLOTS + the equipped bags, poolOccupancyOf with the
  // honest-taxonomy isMaterialItemId predicate), so a synthetic lookup would
  // test a rig, not the readout.
  const HAVERSACK = 'foragers_haversack'; // 12-slot materialsOnly satchel
  const WAYFARER = 'wayfarers_backpack'; // 16-slot unrestricted bag
  const mats = (n: number): InvSlot[] =>
    Array.from({ length: n }, () => ({ itemId: 'iron_ore', count: 1 }));
  const gear = (n: number): InvSlot[] =>
    Array.from({ length: n }, () => ({ itemId: 'worn_sword', count: 1 }));

  it('splits capacity by bag type: backpack + unrestricted general, satchel materials', () => {
    expect(carriedPools([WAYFARER, HAVERSACK, null, null], [])).toEqual({
      general: { used: 0, capacity: 32 }, // 16 backpack + 16 wayfarer
      materials: { used: 0, capacity: 12 },
      showMaterials: true,
    });
  });

  it('without a satchel the readout stays simple even when materials are carried', () => {
    // A material with NO materials pool occupies general (the allocation
    // rule's clamp), so showMaterials stays false and the counter keeps its
    // plain aria.
    expect(carriedPools([WAYFARER, null, null, null], [...gear(2), ...mats(1)])).toEqual({
      general: { used: 3, capacity: 32 },
      materials: { used: 0, capacity: 0 },
      showMaterials: false,
    });
  });

  it('materials pack materials-first and spill into general once the satchel fills', () => {
    expect(carriedPools([HAVERSACK, null, null, null], [...mats(15), ...gear(5)])).toEqual({
      general: { used: 8, capacity: 16 }, // 5 gear + 3 spilled materials
      materials: { used: 12, capacity: 12 },
      showMaterials: true,
    });
  });

  it('the honest taxonomy decides membership: junk-kind grey trash stays general', () => {
    // amber_hide is kind junk but OUTSIDE the taxonomy (poor quality): a
    // kind-based approximation would park it in the satchel.
    const split = carriedPools([HAVERSACK, null, null, null], [{ itemId: 'amber_hide', count: 1 }]);
    expect(split.general.used).toBe(1);
    expect(split.materials.used).toBe(0);
  });

  it('the compounded over-capacity state stays honest and the split sums to the pair', () => {
    // 16+12 budget, 22 non-materials + 14 materials carried (reachable: an
    // unequip chain or a legacy save): general sits over budget while the
    // satchel is full; nothing is clamped away and the pools still sum to the
    // summed used/capacity pair the counter shows.
    const inventory = [...gear(22), ...mats(14)];
    const split = carriedPools([HAVERSACK, null, null, null], inventory);
    expect(split.general).toEqual({ used: 24, capacity: 16 }); // 22 gear + 2 spill: over budget
    expect(split.materials).toEqual({ used: 12, capacity: 12 });
    expect(split.general.used + split.materials.used).toBe(inventory.length);
    expect(split.general.capacity + split.materials.capacity).toBe(28);
    expect(split.showMaterials).toBe(true);
  });
});

describe('bagSlotsLineKey (the shared tooltip/aria slot-count line)', () => {
  it('picks the materials variant exactly for materialsOnly bags, and nothing for non-bags', () => {
    // The ONE decision hud.ts (item tooltip) and bags_window.ts (socket
    // aria-label) share, extracted per the phase 05 frontend review. Driven
    // against real catalog defs so a content reclassification moves this pin.
    expect(bagSlotsLineKey(CATALOG_ITEMS.linen_pouch)).toBe('itemUi.tooltip.bagSlots');
    expect(bagSlotsLineKey(CATALOG_ITEMS.foragers_haversack)).toBe(
      'itemUi.tooltip.bagSlotsMaterials',
    );
    expect(bagSlotsLineKey(CATALOG_ITEMS.loombound_reagent_satchel)).toBe(
      'itemUi.tooltip.bagSlotsMaterials',
    );
    expect(bagSlotsLineKey(CATALOG_ITEMS.worn_sword)).toBe(null);
    expect(bagSlotsLineKey(CATALOG_ITEMS.baked_bread)).toBe(null);
    expect(bagSlotsLineKey(undefined)).toBe(null);
    // The leaf answers the VARIANT question alone: a degenerate slotless bag
    // still gets its truthful family key (the hud consumer separately gates
    // the line on bagSlots; the socket aria always speaks), so a zero-slot
    // materials def can never silently downgrade to the plain wording.
    expect(bagSlotsLineKey({ kind: 'bag' })).toBe('itemUi.tooltip.bagSlots');
    expect(bagSlotsLineKey({ kind: 'bag', materialsOnly: true })).toBe(
      'itemUi.tooltip.bagSlotsMaterials',
    );
  });
});

describe('bagQualityKey', () => {
  it('falls back to common when quality is unset', () => {
    expect(bagQualityKey({ quality: 'epic' })).toBe('epic');
    expect(bagQualityKey({})).toBe('common');
  });

  it('reads instance-effective quality: a promoted copy outranks its def, a plain copy does not', () => {
    // The all-surfaces item-cell rule (phase 13): the rim describes the COPY.
    expect(bagQualityKey({ quality: 'epic' }, { rolled: { quality: 'legendary' } })).toBe(
      'legendary',
    );
    // Def-only negatives: no payload, and a payload with no rolled quality,
    // both keep the def tier.
    expect(bagQualityKey({ quality: 'epic' }, undefined)).toBe('epic');
    expect(bagQualityKey({ quality: 'epic' }, { signer: 'Ana' })).toBe('epic');
    // An unrecognized rolled string narrows back to the def tier (the
    // tooltipEffectiveQuality hostile-wire doctrine), never leaks into a class.
    expect(bagQualityKey({ quality: 'epic' }, { rolled: { quality: 'mythic' } } as never)).toBe(
      'epic',
    );
  });
});

describe('bagStackIndex (bank-deposit target resolution)', () => {
  it('returns the exact clicked slot index by reference, never a first-match-by-itemId', () => {
    // Two distinct stacks of the SAME material: a first-match-by-itemId would always
    // return 0 and deposit the wrong stack. Reference identity targets the one clicked.
    const first: InvSlot = { itemId: 'cloth', count: 3 };
    const second: InvSlot = { itemId: 'cloth', count: 7 };
    const inv: InvSlot[] = [first, { itemId: 'sword', count: 1 }, second];
    expect(bagStackIndex(inv, first)).toBe(0);
    expect(bagStackIndex(inv, second)).toBe(2);
  });

  it('distinguishes distinct instanced copies that share an itemId', () => {
    const a: InvSlot = { itemId: 'ring', count: 1, instance: { signer: 'Ada' } };
    const b: InvSlot = { itemId: 'ring', count: 1, instance: { signer: 'Bo' } };
    const inv: InvSlot[] = [a, b];
    expect(bagStackIndex(inv, a)).toBe(0);
    expect(bagStackIndex(inv, b)).toBe(1);
  });

  it('returns -1 for a stale slot no longer in the inventory (a click after a repaint)', () => {
    const stale: InvSlot = { itemId: 'cloth', count: 3 };
    // An equal-VALUE slot is not the SAME reference, so it does not match either.
    expect(bagStackIndex([{ itemId: 'cloth', count: 3 }], stale)).toBe(-1);
    expect(bagStackIndex([], stale)).toBe(-1);
  });
});

describe('bankDepositOpensPrompt', () => {
  it('opens the partial prompt only for a splittable, non-instanced stack', () => {
    expect(bankDepositOpensPrompt({ itemId: 'cloth', count: 5 })).toBe(true);
    // A single-count stack deposits whole (nothing to split).
    expect(bankDepositOpensPrompt({ itemId: 'cloth', count: 1 })).toBe(false);
    // An instanced item always moves whole regardless of count.
    expect(bankDepositOpensPrompt({ itemId: 'ring', count: 4, instance: { signer: 'Ada' } })).toBe(
      false,
    );
  });
});

describe('resolveDepositSubmit (prompt re-resolve + clamp)', () => {
  const captured: InvSlot = { itemId: 'cloth', count: 10 };

  it('refuses (null) when the slot is gone or a different item now sits at the index', () => {
    expect(resolveDepositSubmit(undefined, captured, 3, 10)).toBeNull();
    expect(resolveDepositSubmit({ itemId: 'ore', count: 5 }, captured, 3, 10)).toBeNull();
  });

  it('clamps the requested count to >=1 and no more than the live stack or the max', () => {
    const live: InvSlot = { itemId: 'cloth', count: 10 };
    expect(resolveDepositSubmit(live, captured, 4, 10)).toBe(4);
    expect(resolveDepositSubmit(live, captured, 999, 10)).toBe(10);
    // The caller sanitizes empty/NaN input to 0; a 0 (or negative) clamps up to 1.
    expect(resolveDepositSubmit(live, captured, 0, 10)).toBe(1);
    expect(resolveDepositSubmit(live, captured, -5, 10)).toBe(1);
    // A shrunken live stack (a partial deposit landed under the prompt) clamps down.
    expect(resolveDepositSubmit({ itemId: 'cloth', count: 3 }, captured, 8, 10)).toBe(3);
    // A GROWN live stack (loot landed under the prompt) still clamps to the max
    // captured at prompt-open: maxCount binds even as the strict smallest term.
    expect(resolveDepositSubmit({ itemId: 'cloth', count: 10 }, captured, 8, 5)).toBe(5);
  });
});

describe('buildBagGrid', () => {
  const inv: InvSlot[] = [
    { itemId: 'sword', count: 1 },
    { itemId: 'potion', count: 5 },
    { itemId: 'questItem', count: 1 },
  ];

  it('reports empty for an empty bag', () => {
    expect(buildBagGrid([], lookup, DEFAULT_BAG_FILTER).state).toBe('empty');
  });

  it('reports items with the full unfiltered list (recent order preserved)', () => {
    const model = buildBagGrid(inv, lookup, DEFAULT_BAG_FILTER);
    expect(model.state).toBe('items');
    expect(model.visible.map((s) => s.itemId)).toEqual(['sword', 'potion', 'questItem']);
  });

  it('reuses bag_filter: a category filter narrows the visible rows', () => {
    const weaponsOnly = buildBagGrid(inv, lookup, { ...DEFAULT_BAG_FILTER, category: 'weapon' });
    expect(weaponsOnly.state).toBe('items');
    expect(weaponsOnly.visible.map((s) => s.itemId)).toEqual(['sword']);
  });

  it('reports no-match when the filter excludes everything in a non-empty bag', () => {
    const none = buildBagGrid(inv, lookup, { ...DEFAULT_BAG_FILTER, search: 'zzzzz' });
    expect(none.state).toBe('noMatch');
    expect(none.visible).toEqual([]);
  });

  it('is a pure projection (same input -> same output)', () => {
    expect(buildBagGrid(inv, lookup, DEFAULT_BAG_FILTER)).toEqual(
      buildBagGrid(inv, lookup, DEFAULT_BAG_FILTER),
    );
  });
});

describe('bagNoMatchKind (empty filter copy)', () => {
  it('selects the warm quest empty copy only for the quest category', () => {
    expect(bagNoMatchKind({ category: 'quest', sort: 'recent', search: '' })).toBe('quest');
    expect(bagNoMatchKind({ category: 'quest', sort: 'quality', search: 'x' })).toBe('quest');
  });

  it('keeps the generic no-match line for every other filter', () => {
    expect(bagNoMatchKind(DEFAULT_BAG_FILTER)).toBe('generic');
    expect(bagNoMatchKind({ category: 'weapon', sort: 'recent', search: '' })).toBe('generic');
    expect(bagNoMatchKind({ category: 'all', sort: 'recent', search: 'zzzz' })).toBe('generic');
  });
});

describe('bagQuestSectionHeadersAllowed + buildBagListRows (soft Quest section)', () => {
  // Locked decision 7: soft Quest section headers must not break bag cell drop
  // indices. In All + recent (bagOrderIsManual true) the painter uses model.cells
  // and never inserts section nodes; pure helpers must also refuse headers there
  // so a future list-path call cannot reintroduce the bug.
  const mixed: InvSlot[] = [
    { itemId: 'sword', count: 1 },
    { itemId: 'questItem', count: 2 },
    { itemId: 'potion', count: 3 },
    { itemId: 'questItem', count: 1 },
  ];

  it('forbids section headers in All + recent (manual drop-target cell stream)', () => {
    expect(bagQuestSectionHeadersAllowed(DEFAULT_BAG_FILTER)).toBe(false);
    const rows = buildBagListRows(mixed, lookup, DEFAULT_BAG_FILTER);
    expect(rows.every((r) => r.kind === 'stack')).toBe(true);
    expect(rows.map((r) => (r.kind === 'stack' ? r.slot.itemId : r.section))).toEqual([
      'sword',
      'questItem',
      'potion',
      'questItem',
    ]);
  });

  it('allows headers in derived lists (quality/name sort, category, search)', () => {
    expect(bagQuestSectionHeadersAllowed({ ...DEFAULT_BAG_FILTER, sort: 'quality' })).toBe(true);
    expect(bagQuestSectionHeadersAllowed({ ...DEFAULT_BAG_FILTER, sort: 'name' })).toBe(true);
    expect(bagQuestSectionHeadersAllowed({ category: 'quest', sort: 'recent', search: '' })).toBe(
      true,
    );
    expect(bagQuestSectionHeadersAllowed({ category: 'all', sort: 'recent', search: 'x' })).toBe(
      true,
    );
  });

  it('emits a Quest section then quest stacks then rest when the list is mixed', () => {
    const filter = { ...DEFAULT_BAG_FILTER, sort: 'quality' as const };
    const rows = buildBagListRows(mixed, lookup, filter);
    expect(rows[0]).toEqual({ kind: 'section', section: 'quest' });
    // Quest stacks keep relative order; rest keep relative order after them.
    expect(rows.slice(1).map((r) => (r.kind === 'stack' ? r.slot.itemId : r.section))).toEqual([
      'questItem',
      'questItem',
      'sword',
      'potion',
    ]);
    // Exactly one section header (never nested or duplicated).
    expect(rows.filter((r) => r.kind === 'section')).toHaveLength(1);
  });

  it('omits the header when every visible stack is quest (category quest)', () => {
    const onlyQuest: InvSlot[] = [
      { itemId: 'questItem', count: 1 },
      { itemId: 'questItem', count: 2 },
    ];
    const filter = { category: 'quest' as const, sort: 'recent' as const, search: '' };
    const rows = buildBagListRows(onlyQuest, lookup, filter);
    expect(rows.every((r) => r.kind === 'stack')).toBe(true);
    expect(rows.map((r) => (r.kind === 'stack' ? r.slot.itemId : ''))).toEqual([
      'questItem',
      'questItem',
    ]);
  });

  it('omits the header when no quest stacks are visible', () => {
    const noQuest: InvSlot[] = [
      { itemId: 'sword', count: 1 },
      { itemId: 'potion', count: 1 },
    ];
    const filter = { ...DEFAULT_BAG_FILTER, sort: 'name' as const };
    const rows = buildBagListRows(noQuest, lookup, filter);
    expect(rows.every((r) => r.kind === 'stack')).toBe(true);
  });

  it('manual All+recent buildBagGrid keeps real cells with no section stream', () => {
    // Drop-index integrity: the pristine view paints model.cells by index.
    // Section headers are list-only; cells path never consults buildBagListRows.
    // Pin that the manual grid still exposes one entry per capacity square.
    const model = buildBagGrid(mixed, lookup, DEFAULT_BAG_FILTER, 8);
    expect(model.state).toBe('items');
    expect(model.cells.length).toBe(8);
    // Occupied cell indices match layout order; no header can shift bagIndex.
    const occupied = model.cells.map((s, i) => (s ? i : -1)).filter((i) => i >= 0);
    expect(occupied).toEqual([0, 1, 2, 3]);
    expect(bagQuestSectionHeadersAllowed(DEFAULT_BAG_FILTER)).toBe(false);
  });
});

describe('ClientWorld-vs-Sim parity', () => {
  // The Sim exposes its inventory array directly; a ClientWorld mirrors it from a
  // server snapshot (a JSON round-trip). Drive the grid model from both and assert
  // identical output, with a quality sort to exercise the ordering path.
  it('yields identical grid models from a Sim-shaped and a mirror-shaped inventory', () => {
    const simInv: InvSlot[] = [
      { itemId: 'potion', count: 3 },
      { itemId: 'sword', count: 1 },
      { itemId: 'questItem', count: 1 },
    ];
    const cliInv = JSON.parse(JSON.stringify(simInv)) as InvSlot[];
    const filter = { ...DEFAULT_BAG_FILTER, sort: 'quality' as const };
    expect(buildBagGrid(simInv, lookup, filter)).toEqual(buildBagGrid(cliInv, lookup, filter));
  });
});

// The purse-staleness decision behind the bag money row (issue #2373). This is the
// whole polarity of the fix in one pure predicate, which is the point: driven as a
// truth table here, an inverted gate or an inverted diff cannot survive, where a
// source-text pin on the call site would match the negated form just as happily.
describe('bagsMoneyRowStale', () => {
  it('is TRUE only when a shown window is painting a purse that moved', () => {
    // The issue's repro: the window is up, the auctioneer just paid out.
    expect(bagsMoneyRowStale('flex', 5000, 1000)).toBe(true);
  });

  it('is FALSE when the purse did not move (no repaint under the player)', () => {
    // Load-bearing: this runs on the 500ms band, so a predicate that ignored the
    // purse would rebuild the money row twice a second forever.
    expect(bagsMoneyRowStale('flex', 5000, 5000)).toBe(false);
  });

  it('is FALSE for a hidden window even when the purse moved', () => {
    expect(bagsMoneyRowStale('none', 5000, 1000)).toBe(false);
  });

  it('is FALSE for a never-opened window, whose cold display is empty (issue #1538)', () => {
    // The raw `!== 'none'` form that the older bags call sites copy reads '' as
    // shown, which would paint a window the player has never opened.
    expect(bagsMoneyRowStale('', 5000, 1000)).toBe(false);
  });

  it('converges from the -1 cold sentinel, which no real purse can equal', () => {
    // A window shown without a paint behind it must not be left stale, and a
    // zero-copper player must still arm rather than compare equal by accident.
    expect(bagsMoneyRowStale('flex', 0, -1)).toBe(true);
  });

  it('fires on a DEBIT as well as a credit (a trainer fee, a vendor buy)', () => {
    // `!==`, not `>`: money leaving the purse goes just as stale as money arriving.
    expect(bagsMoneyRowStale('flex', 1000, 5000)).toBe(true);
  });

  it('is not pinned to the current shown value', () => {
    // Mirrors bagsWindowShown's own contract: guard the hidden values, not 'flex'.
    expect(bagsMoneyRowStale('block', 5000, 1000)).toBe(true);
  });
});

describe('noVendorSell affordances (the quest-granted starter tools)', () => {
  it('denies the vendor click in place instead of dispatching a sale the sim refuses', () => {
    // The sim refuses on noVendorSell (src/sim/items.ts sellItem). Before this
    // mirror existed the click dispatched anyway and the player's only feedback
    // was an error toast. A quality-'common' tool with a real sellValue is the
    // case that made it visible: the tier-1 gathering tools are the first items
    // to carry noVendorSell AND a nonzero sell price.
    expect(bagItemAction(ITEMS.starterTool, { ...NO_MODE, vendorOpen: true })).toBe(
      'vendorSellBlocked',
    );
    // Discriminating control: an ordinary sellable item still sells.
    expect(bagItemAction(ITEMS.sword, { ...NO_MODE, vendorOpen: true })).toBe('vendorSell');
  });

  it('labels the tooltip cannot-vendor rather than advertising a click to sell', () => {
    expect(bagTooltipHintKey(ITEMS.starterTool, { ...NO_MODE, vendorOpen: true })).toBe(
      'itemUi.tooltip.cannotVendor',
    );
    expect(bagTooltipHintKey(ITEMS.sword, { ...NO_MODE, vendorOpen: true })).toBe(
      'itemUi.tooltip.clickSell',
    );
  });

  it('leaves every other mode alone: the flag gates the vendor arm only', () => {
    // noVendorSell must not leak into trade, bank, or use. The tool is also
    // noMarketList, so the market and mail arms block on THAT flag, which is a
    // separate rule with its own pins above.
    expect(bagItemAction(ITEMS.starterTool, { ...NO_MODE, tradeOpen: true })).toBe('trade');
    expect(bagItemAction(ITEMS.starterTool, { ...NO_MODE, bankDeposit: true })).toBe('bankDeposit');
    expect(bagItemAction(ITEMS.starterTool, NO_MODE)).toBe('use');
  });
});

describe('bagSortSignature', () => {
  const inv = (): InvSlot[] => [
    { itemId: 'bread', count: 3, slot: 4 },
    { itemId: 'sword', count: 1 },
  ];

  it('is stable for an unchanged inventory (same on both host shapes)', () => {
    expect(bagSortSignature(inv())).toBe(bagSortSignature(inv()));
  });

  it('moves when a count changes (consolidation)', () => {
    const changed = inv();
    changed[0].count = 5;
    expect(bagSortSignature(changed)).not.toBe(bagSortSignature(inv()));
  });

  it('moves when only a cell hint changes (the restamp, no merge at all)', () => {
    const changed = inv();
    changed[1].slot = 0;
    expect(bagSortSignature(changed)).not.toBe(bagSortSignature(inv()));
  });

  it('distinguishes an absent hint from cell 0 and never collides on removal', () => {
    const hinted: InvSlot[] = [{ itemId: 'bread', count: 3, slot: 0 }];
    const unhinted: InvSlot[] = [{ itemId: 'bread', count: 3 }];
    expect(bagSortSignature(hinted)).not.toBe(bagSortSignature(unhinted));
    expect(bagSortSignature([])).not.toBe(bagSortSignature(unhinted));
  });
});
