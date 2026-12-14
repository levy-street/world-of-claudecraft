// Pure pins for the economy telemetry vocabulary (server/economy_telemetry.ts):
// the copper-flow source classifier and the harvest band classifier. Both feed
// Prometheus label values, so the property that matters most is that the label
// set is CLOSED: an unrecognized command must fall into 'other', never become
// its own series.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  COPPER_FLOW_COMMANDS,
  COPPER_FLOW_SOURCES,
  type CopperFlowSource,
  copperFlowSourceForCommand,
  HARVEST_BANDS,
  harvestBandForNode,
  harvestTierForNode,
  NODE_TIERS,
} from '../server/economy_telemetry';
import { GATHER_NODES, ZONES } from '../src/sim/data';
import { asSiteGrade, materialOfNode, siteGradesOf } from '../src/sim/professions/site_materials';

describe('copper flow source classification', () => {
  it('maps each economic surface to its own label', () => {
    const expected: Record<string, CopperFlowSource> = {
      turnin: 'quest',
      buy: 'vendor',
      sell: 'vendor',
      sell_all_junk: 'vendor',
      buyback: 'vendor',
      loot: 'loot',
      lootRoll: 'loot',
      market_buy: 'market',
      market_sweep: 'market',
      market_collect: 'market',
      mail_send: 'mail',
      mail_take: 'mail',
      bank_buy_slots: 'bank',
      delve_buy: 'delve',
      craft_item: 'craft',
      train_recipe: 'craft',
      trade_accept: 'trade',
      dev_give: 'dev',
      // The two movers the whole-branch review found booking under 'other':
      // the riding lesson is a training fee, the companion upgrade a delve
      // spend.
      learn_riding: 'craft',
      companion_upgrade: 'delve',
    };
    for (const [command, source] of Object.entries(expected)) {
      expect(copperFlowSourceForCommand(command), command).toBe(source);
    }
  });

  it('closes the label set: anything unrecognized is other, never a new series', () => {
    for (const command of ['input', 'chat', 'cast', 'target', '', 'toString', '__proto__']) {
      expect(copperFlowSourceForCommand(command), command).toBe('other');
    }
    // Prototype keys deserve the explicit arm above: a plain object lookup
    // would resolve 'toString' to a function and classify it as a live source.
    expect(COPPER_FLOW_SOURCES).toContain(copperFlowSourceForCommand('toString'));
  });

  it('every produced label is a member of the exported set (the exporter pre-touches these)', () => {
    const members = new Set<string>(COPPER_FLOW_SOURCES);
    for (const command of ['turnin', 'buy', 'loot', 'unknown_command_xyz']) {
      expect(members.has(copperFlowSourceForCommand(command)), command).toBe(true);
    }
    // The vocabulary is fixed: a silent addition changes the exported series
    // count, so it is pinned as a sorted literal.
    expect([...COPPER_FLOW_SOURCES].sort()).toEqual([
      'bank',
      'craft',
      'delve',
      'dev',
      'loot',
      'mail',
      'market',
      'other',
      'quest',
      'trade',
      'vendor',
      'wager',
    ]);
  });
});

describe('harvest band classification (zone-keyed, R3)', () => {
  it('the band set IS the shipped zone list, in zone order', () => {
    // Derived, not restated: a fourth zone extends the label set by
    // construction (the V3 scaling R3 asked for), and the exporter pre-seeds
    // whatever this exports, so the two cannot drift apart.
    expect([...HARVEST_BANDS]).toEqual(ZONES.map((zone) => zone.id));
    // Non-vacuity, and the concrete members external dashboards must
    // re-point to at deploy: the old material-band series stop moving, and
    // the v0.32.0 expansion zones each mint their own series the moment the
    // release deploys.
    expect(HARVEST_BANDS).toEqual([
      'eastbrook_vale',
      'mirefen_marsh',
      'thornpeak_heights',
      'veiled_hollow',
      'drakelands',
      'frostveil',
      'amberfall',
      'willowfen',
      'nightbloom',
      'wraithwood',
      'palmreach',
      'evergarden',
      'galecrest',
      'farshore_isle',
      'proving_shore', // the tutorial island: 15th zone, 15th band
    ]);
  });

  it('classifies every live node into its own zone band', () => {
    expect(GATHER_NODES.length).toBeGreaterThan(0);
    const seen = new Set<string>();
    for (const node of GATHER_NODES) {
      expect(harvestBandForNode(node.id), node.id).toBe(node.zoneId);
      seen.add(harvestBandForNode(node.id));
    }
    // Every band with authored nodes is reachable from live content, so no
    // exported series is permanently dead. This is the arm the old material
    // keying failed: Thornpeak's ore priced mid, so the premium band could
    // not see it. The Proving Shore (the tutorial island) is the one
    // deliberate absence: its professions rollout row is 'none', so it ships
    // NO gather nodes and its band stays empty by design.
    const bandsWithNodes = new Set([...HARVEST_BANDS].filter((b) => b !== 'proving_shore'));
    expect(seen).toEqual(bandsWithNodes);
    expect(GATHER_NODES.some((node) => node.zoneId === 'proving_shore')).toBe(false);
  });

  it('counts an unknown node id in the first zone rather than dropping it', () => {
    // The safe direction for a counter: a retired node named by a stale event
    // is counted, in the first band, never dropped and never a new series.
    expect(harvestBandForNode('not_a_real_node')).toBe('eastbrook_vale');
    // Prototype keys degrade the same way: the map is a real Map, so
    // 'constructor' and friends miss and take the fallback. Literal, not
    // HARVEST_BANDS[0], so a reordering of ZONES cannot silently move where
    // the fallback lands.
    for (const key of ['toString', 'constructor', 'valueOf', '__proto__']) {
      expect(harvestBandForNode(key), key).toBe('eastbrook_vale');
    }
  });
});

describe('harvest tier classification (R31)', () => {
  it('is a closed three-value set, one per node tool rung', () => {
    // Literal pin: these are the label values a dashboard groups by, and a
    // fourth tier is a tool-ladder design change that must redden this rather
    // than silently widen the harvest series.
    expect([...NODE_TIERS]).toEqual(['1', '2', '3']);
  });

  it('classifies every live node under its own tier', () => {
    // A site node's tier is the grade it stands as (professions/wood_trees.ts), and
    // a harvest is counted by the item it gave. Swept over every site row and every
    // grade its zone mix can stand it as, both grades of the item.
    expect(GATHER_NODES.length).toBeGreaterThan(0);
    const seen = new Set<string>();
    for (const node of GATHER_NODES) {
      const grades = siteGradesOf(node);
      expect(grades.length, node.id).toBeGreaterThan(0);
      for (const grade of grades) {
        const itemId = materialOfNode(asSiteGrade(node, grade)).itemId;
        for (const given of [itemId, `fine_${itemId}`]) {
          // A static row (no grade) counts under its own tier, whatever it gave.
          expect(harvestTierForNode(node.id, given), `${node.id} gave ${given}`).toBe(
            String(grade ?? node.tier),
          );
        }
        seen.add(harvestTierForNode(node.id, itemId));
      }
    }
    // All three tiers are reachable from live content, so no exported tier
    // series is permanently dead across the whole world (a given ZONE may
    // still have empty tiers, which is exactly the R31 signal).
    expect(seen).toEqual(new Set(NODE_TIERS));
  });

  it('produces only vocabulary members, for every node in content', () => {
    // The exporter pre-touches exactly NODE_TIERS, and its sink drops anything
    // outside it, so a node whose tier fell off the vocabulary would vanish
    // from the counter rather than merely land oddly.
    const members = new Set<string>(NODE_TIERS);
    for (const node of GATHER_NODES) {
      expect(members.has(harvestTierForNode(node.id)), node.id).toBe(true);
    }
  });

  it('counts a site harvest under the grade of the log or ore it gave', () => {
    // A site node's grade is live state (professions/wood_trees.ts), so the row's
    // own tier cannot name it: the granted item does, either grade of it.
    const herbSite = GATHER_NODES.find((n) => n.type === 'herb');
    const oreSite = GATHER_NODES.find((n) => n.type === 'ore');
    const woodSite = GATHER_NODES.find((n) => n.type === 'wood');
    if (!herbSite || !oreSite || !woodSite) throw new Error('missing site rows');
    // Herbs stay on the static path: a herb row counts under its own tier.
    expect(harvestTierForNode(herbSite.id, 'goldleaf_herb')).toBe(String(herbSite.tier));
    expect(harvestTierForNode(oreSite.id, 'iron_ore')).toBe('2');
    expect(harvestTierForNode(woodSite.id, 'fine_ashwood_log')).toBe('2');
    // An item that names no grade falls back to the row's own tier.
    expect(harvestTierForNode(herbSite.id, 'not_an_item')).toBe(String(herbSite.tier));
  });

  it('counts an unknown node id at tier 1 rather than dropping it', () => {
    // Same counted-not-dropped direction as harvestBandForNode: a retired node
    // named by a stale event is counted, never dropped, never a new series.
    // Literal, not NODE_TIERS[0], so a reorder cannot silently move it.
    expect(harvestTierForNode('not_a_real_node')).toBe('1');
    // Prototype keys degrade the same way: the backing map is a real Map, so
    // 'constructor' and friends miss and take the fallback instead of
    // stringifying an inherited function into a label value.
    for (const key of ['toString', 'constructor', 'valueOf', '__proto__']) {
      expect(harvestTierForNode(key), key).toBe('1');
    }
  });

  it('is an independent axis from the zone band, not a re-spelling of it', () => {
    // The whole point of R31's tier label: one zone must carry more than one
    // tier, or the label adds no information the band did not already have.
    // Counted over the items a zone's sites can give (a site's tier is live).
    const tiersByZone = new Map<string, Set<string>>();
    for (const node of GATHER_NODES) {
      const zone = harvestBandForNode(node.id);
      const tiers = tiersByZone.get(zone) ?? new Set<string>();
      for (const grade of siteGradesOf(node)) {
        tiers.add(harvestTierForNode(node.id, materialOfNode(asSiteGrade(node, grade)).itemId));
      }
      tiersByZone.set(zone, tiers);
    }
    expect([...tiersByZone.values()].some((tiers) => tiers.size > 1)).toBe(true);
    // And the band still separates what the tier cannot: two zones share tier 1.
    const tierOne = [...tiersByZone].filter(([, tiers]) => tiers.has('1'));
    expect(tierOne.length).toBeGreaterThan(1);
  });
});

describe('the classifier map is complete and its keys are real commands', () => {
  it('pins every mapped command, not a sample of them', () => {
    // A sampled pin lets a wrong label on any unsampled key ship silently, and
    // a mislabeled surface is worse than a missing one: the series still moves,
    // just under the wrong name. The whole map is spelled out.
    const mapped = Object.fromEntries(
      [...COPPER_FLOW_COMMANDS]
        .sort()
        .map((command) => [command, copperFlowSourceForCommand(command)]),
    );
    expect(mapped).toEqual({
      apply_enchant: 'craft',
      autoloot: 'loot',
      bank_buy_slots: 'bank',
      bank_unlock_socket: 'bank',
      buy: 'vendor',
      buyback: 'vendor',
      collect_delve_chest_loot: 'delve',
      craft_item: 'craft',
      delve_buy: 'delve',
      delve_interact: 'delve',
      companion_upgrade: 'delve',
      delve_rite_choose: 'delve',
      dev_give: 'dev',
      dev_level: 'dev',
      disenchant_item: 'craft',
      harvestCorpse: 'loot',
      harvest_node: 'loot',
      learn_riding: 'craft',
      lockpick_action: 'delve',
      loot: 'loot',
      lootRoll: 'loot',
      mail_send: 'mail',
      mail_take: 'mail',
      market_buy: 'market',
      market_sweep: 'market',
      market_cancel: 'market',
      market_collect: 'market',
      market_list: 'market',
      market_order_place: 'market',
      market_order_fill: 'market',
      market_order_cancel: 'market',
      pickup: 'loot',
      place_mobile_station: 'craft',
      play_card: 'wager',
      respec: 'craft',
      salvage_item: 'craft',
      sell: 'vendor',
      sell_all_junk: 'vendor',
      train_recipe: 'craft',
      trade_accept: 'trade',
      trade_confirm: 'trade',
      turnin: 'quest',
      unbind_item: 'craft',
      vault_buy_upgrade: 'bank',
    });
  });

  it('every mapped key is a command the dispatcher actually routes', () => {
    // The silent-degradation guard. A command rename (or a typo in a future
    // addition) downgrades that surface to 'other' with every other test still
    // green: the metric keeps reporting, just wrong, which is the worst failure
    // mode observability has. Read the dispatch vocabulary out of the source.
    const source = readFileSync(new URL('../server/game.ts', import.meta.url), 'utf8');
    // Strip line comments first, so a commented-out case cannot vouch for a key.
    const live = source.replace(/^\s*\/\/.*$/gm, '');
    const dispatched = new Set(
      [...live.matchAll(/case '([A-Za-z_][A-Za-z0-9_]*)':/g)].map((m) => m[1]),
    );
    // Non-vacuity: the scrape must have found a real switch, or every key below
    // would "pass" against an empty set.
    expect(dispatched.size).toBeGreaterThan(100);
    expect(dispatched.has('sell')).toBe(true);
    const unknown = [...COPPER_FLOW_COMMANDS].filter((command) => !dispatched.has(command)).sort();
    expect(unknown).toEqual([]);
  });
});
