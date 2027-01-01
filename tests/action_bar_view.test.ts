// Pure-core tests for the action-bar view. Cover: the four slot kinds
// classify correctly; the cooldown / usable / range / queued math; the aria-label is
// resolved IN the core via the injected t() (Top risk 4); the returned array + slot
// objects are REUSED across ticks (the canonical allocation proxy); a second
// descriptor yields an INDEPENDENT view; and the ClientWorld-vs-Sim
// parity drives both world shapes to identical output.

import { describe, expect, it, vi } from 'vitest';
import { RAID_BOSS_PLAYER_MELEE_RANGE } from '../src/sim/combat/player_attack_reach';
import { abilitiesKnownAt } from '../src/sim/content/classes';
import { MOUNT_SPELL_ID } from '../src/sim/content/mount_spell';
import { computeTalentModifiers } from '../src/sim/content/talents';
import { ABILITIES } from '../src/sim/data';
import { VARKHUL_BOSS_ID } from '../src/sim/ignivar_raid_ids';
import {
  type AbilityDef,
  type AuraKind,
  IGNIVAR_BOSS_ID,
  type ItemDef,
  MELEE_RANGE,
} from '../src/sim/types';
import {
  ABILITY_ICON_PREFIX,
  type ActionBarAbility,
  type ActionBarAuraInput,
  type ActionBarDeps,
  type ActionBarDescriptor,
  type ActionBarSlotDescriptor,
  type ActionBarWorldInput,
  ATTACK_ICON_KEY,
  createActionBarView,
  EMPTY_ICON_KEY,
  ITEM_ICON_PREFIX,
} from '../src/ui/hud/action_bar/action_bar_view';
import { t as realT } from '../src/ui/i18n';
import { assertAllocationStable } from './util/alloc_probe';

function ability(id: string, opts: Partial<AbilityDef> & { cost?: number } = {}): ActionBarAbility {
  const def = {
    id,
    offGcd: false,
    cooldown: 6,
    requiresTarget: false,
    range: 0,
    ...opts,
  } as unknown as AbilityDef;
  return { def, cost: opts.cost ?? 0 };
}

function item(id: string, kind?: string): ItemDef {
  return { id, kind } as unknown as ItemDef;
}

interface SlotOpts {
  attack?: boolean;
  ability?: ActionBarAbility | null;
  item?: ItemDef | null;
  keybind?: string;
  // Override the raw-binding presence to exercise the unresolvable-binding edge
  // (an assigned slot whose ability/item does not resolve); defaults to "bound iff
  // an ability or item resolves".
  hasAction?: boolean;
  ownsAimSlot?: (activeAimSlot: number) => boolean;
}

function slot(slotIndex: number, opts: SlotOpts = {}): ActionBarSlotDescriptor {
  return {
    slotIndex,
    isAttack: () => opts.attack ?? false,
    hasAction: () => opts.hasAction ?? (opts.ability != null || opts.item != null),
    ability: () => opts.ability ?? null,
    item: () => opts.item ?? null,
    keybindLabel: () => opts.keybind ?? `K${slotIndex}`,
    ownsAimSlot: opts.ownsAimSlot,
  };
}

function descriptor(...slots: ActionBarSlotDescriptor[]): ActionBarDescriptor {
  return { slots };
}

function fakeDeps(): ActionBarDeps {
  return {
    t: (key, values) =>
      values
        ? `${key}(${Object.entries(values)
            .map(([k, v]) => `${k}=${v}`)
            .join(',')})`
        : key,
    abilityName: (def) => `ability:${def.id}`,
    itemName: (i) => `item:${i.id}`,
    slotLabel: (slotIndex) => `${slotIndex + 1}`,
    formatCount: (n) => String(n),
  };
}

interface WorldOpts {
  playerId?: number;
  autoAttack?: boolean;
  dead?: boolean;
  resource?: number;
  cooldowns?: Map<string, number>;
  gcdRemaining?: number;
  potionCdRemaining?: number;
  queuedOnSwing?: string | null;
  playerPos?: { x: number; y: number; z: number };
  targetPos?: { x: number; y: number; z: number } | null;
  targetDead?: boolean;
  targetTemplateId?: string;
  targetMaxHp?: number;
  targetAuras?: ActionBarAuraInput[];
  entities?: Iterable<{
    ownerId?: number | null;
    templateId: string;
    dead?: boolean;
  }>;
  inventory?: { itemId: string; count: number }[];
  abilityCharges?: {
    [id: string]: { charges: number; recharge?: number; rechargeLength?: number } | undefined;
  };
  stealthed?: boolean;
  fateThreads?: number;
  auras?: ActionBarAuraInput[];
  /** Druid form bars: the live pool kind, plus the mana parked behind it. */
  resourceType?: 'mana' | 'rage' | 'energy' | 'focus';
  savedMana?: number;
  paladinDevotion?: {
    value: number;
    ascensionCharges: number;
    ascensionRemaining: number;
  };
  paladinSpec?: string | null;
  activeAimSlot?: number | null;
}

function world(opts: WorldOpts = {}): ActionBarWorldInput {
  const targetPos = opts.targetPos === undefined ? null : opts.targetPos;
  return {
    player: {
      id: opts.playerId ?? 1,
      autoAttack: opts.autoAttack ?? false,
      dead: opts.dead ?? false,
      resource: opts.resource ?? 100,
      cooldowns: opts.cooldowns ?? new Map(),
      gcdRemaining: opts.gcdRemaining ?? 0,
      potionCdRemaining: opts.potionCdRemaining ?? 0,
      resourceType: opts.resourceType ?? 'mana',
      savedMana: opts.savedMana ?? 0,
      queuedOnSwing: opts.queuedOnSwing ?? null,
      pos: opts.playerPos ?? { x: 0, y: 0, z: 0 },
      abilityCharges: opts.abilityCharges,
      auras: opts.auras ?? [],
      paladinDevotion: opts.paladinDevotion,
      paladinSpec: opts.paladinSpec,
    },
    target:
      targetPos === null
        ? null
        : {
            dead: opts.targetDead ?? false,
            kind: 'mob',
            templateId: opts.targetTemplateId ?? 'training_dummy',
            pos: targetPos,
            maxHp: opts.targetMaxHp,
            auras: opts.targetAuras ?? [],
          },
    inventory: opts.inventory ?? [],
    stealthed: opts.stealthed ?? false,
    fateThreads: opts.fateThreads ?? 0,
    entities: opts.entities ?? [],
    activeAimSlot: opts.activeAimSlot ?? null,
  };
}

describe('actionBarView: active ground aim ownership', () => {
  it('supports exact source-slot ownership', () => {
    const view = createActionBarView(
      descriptor(
        slot(4, { ability: ability('fireball') }),
        slot(27, {
          ability: ability('blizzard'),
          ownsAimSlot: (activeAimSlot) => activeAimSlot === 27,
        }),
      ),
      fakeDeps(),
    );

    expect(view.tick(world({ activeAimSlot: 27 })).slots.map((state) => state.aiming)).toEqual([
      false,
      true,
    ]);
  });

  it('marks exactly the descriptor that owns the active source slot', () => {
    const view = createActionBarView(
      descriptor(
        slot(4, { ability: ability('fireball') }),
        slot(9, {
          ability: ability('meteor'),
          ownsAimSlot: (activeAimSlot) => activeAimSlot === 27,
        }),
        slot(27, { ability: ability('blizzard') }),
      ),
      fakeDeps(),
    );

    expect(view.tick(world({ activeAimSlot: 27 })).slots.map((state) => state.aiming)).toEqual([
      false,
      true,
      false,
    ]);
  });

  it('clears every slot when an active ground aim ends', () => {
    const view = createActionBarView(
      descriptor(
        slot(2, { ability: ability('fireball') }),
        slot(3, {
          ability: ability('meteor'),
          ownsAimSlot: (activeAimSlot) => activeAimSlot === 3,
        }),
      ),
      fakeDeps(),
    );

    expect(view.tick(world({ activeAimSlot: 3 })).slots.map((state) => state.aiming)).toEqual([
      false,
      true,
    ]);
    expect(view.tick(world({ activeAimSlot: null })).slots.map((state) => state.aiming)).toEqual([
      false,
      false,
    ]);
  });
});

describe('actionBarView: the four slot kinds classify correctly', () => {
  it('dims a Devotion spender until the secondary resource cost is met', () => {
    const view = createActionBarView(
      descriptor(slot(0, { ability: ability('holy_shield', { devotionCost: 3 }) })),
      fakeDeps(),
    );

    expect(
      view.tick(
        world({ paladinDevotion: { value: 2, ascensionCharges: 0, ascensionRemaining: 0 } }),
      ).slots[0].usable,
    ).toBe(false);
    expect(
      view.tick(
        world({ paladinDevotion: { value: 3, ascensionCharges: 0, ascensionRemaining: 0 } }),
      ).slots[0].usable,
    ).toBe(true);
  });

  it('lights Divine Ascension when ready and marks only spec-eligible empowered actions', () => {
    const view = createActionBarView(
      descriptor(
        slot(0, { ability: ability('divine_ascension') }),
        slot(1, { ability: ability('final_edict') }),
        slot(2, { ability: ability('mercy_lance') }),
      ),
      fakeDeps(),
    );
    const ready = view.tick(
      world({
        paladinSpec: 'retribution',
        paladinDevotion: { value: 20, ascensionCharges: 0, ascensionRemaining: 0 },
      }),
    ).slots;
    expect(ready[0]).toMatchObject({ usable: true, procGlow: true });

    const active = view.tick(
      world({
        paladinSpec: 'retribution',
        paladinDevotion: { value: 0, ascensionCharges: 5, ascensionRemaining: 25 },
      }),
    ).slots;
    expect(active[0]).toMatchObject({ usable: false, procGlow: false });
    expect(active[1]).toMatchObject({
      empowered: true,
      ascensionSpender: true,
      ascensionCostLabel: '-1',
      ariaLabel: 'hudChrome.paladin.ascensionSpenderAria(slot=2,ability=ability:final_edict)',
    });
    expect(active[2]).toMatchObject({ empowered: false, ascensionSpender: false });

    const expired = view.tick(
      world({
        paladinSpec: 'retribution',
        paladinDevotion: { value: 0, ascensionCharges: 0, ascensionRemaining: 0 },
      }),
    ).slots;
    expect(expired[1]).toMatchObject({
      empowered: false,
      ascensionSpender: false,
      ascensionCostLabel: '',
      ariaLabel: 'abilityUi.actionBar.slotAria(slot=2,ability=ability:final_edict)',
    });

    const switchedSpec = view.tick(
      world({
        paladinSpec: 'holy',
        paladinDevotion: { value: 0, ascensionCharges: 5, ascensionRemaining: 25 },
      }),
    ).slots;
    expect(switchedSpec[1]).toMatchObject({
      empowered: false,
      ascensionSpender: false,
      ascensionCostLabel: '',
    });
  });

  it('attack / ability / item / empty each get the right kind, icon key, and ids', () => {
    const view = createActionBarView(
      descriptor(
        slot(0, { attack: true }),
        slot(1, { ability: ability('fireball') }),
        slot(2, { item: item('potion') }),
        slot(3, {}),
      ),
      fakeDeps(),
    );
    const s = view.tick(world()).slots;

    expect(s[0].kind).toBe('attack');
    expect(s[0].iconKey).toBe(ATTACK_ICON_KEY);
    expect(s[0].abilityId).toBeNull();
    expect(s[0].itemId).toBeNull();

    expect(s[1].kind).toBe('ability');
    expect(s[1].iconKey).toBe(`${ABILITY_ICON_PREFIX}fireball`);
    expect(s[1].abilityId).toBe('fireball');

    expect(s[2].kind).toBe('item');
    expect(s[2].iconKey).toBe(`${ITEM_ICON_PREFIX}potion`);
    expect(s[2].itemId).toBe('potion');

    expect(s[3].kind).toBe('empty');
    expect(s[3].iconKey).toBe(EMPTY_ICON_KEY);
    expect(s[3].abilityId).toBeNull();
    expect(s[3].itemId).toBeNull();
  });

  it('slot 0 stops being Attack when isAttack() is false, rendering its assigned action', () => {
    // The removable Attack button: with "Show Attack Button" off, the HUD makes
    // slot 0's isAttack() return false and actionForSlot(0) resolve the assigned
    // action, so the first slot renders as a normal ability slot, not Attack.
    const view = createActionBarView(
      descriptor(slot(0, { attack: false, ability: ability('frostbolt') })),
      fakeDeps(),
    );
    const s = view.tick(world()).slots;
    expect(s[0].kind).toBe('ability');
    expect(s[0].iconKey).toBe(`${ABILITY_ICON_PREFIX}frostbolt`);
    expect(s[0].abilityId).toBe('frostbolt');
  });

  it('slot 0 honors the live isAttack() accessor across ticks (toggle on/off)', () => {
    // The Interface toggle flips slot 0 between Attack and a normal slot at runtime
    // with no rebuild; the view must consult the accessor every tick, not cache it.
    let showAttack = true;
    const s0: ActionBarSlotDescriptor = {
      slotIndex: 0,
      isAttack: () => showAttack,
      hasAction: () => !showAttack,
      ability: () => (showAttack ? null : ability('fireball')),
      item: () => null,
      keybindLabel: () => 'K0',
    };
    const view = createActionBarView(descriptor(s0), fakeDeps());
    expect(view.tick(world()).slots[0].kind).toBe('attack');
    showAttack = false;
    const off = view.tick(world()).slots[0];
    expect(off.kind).toBe('ability');
    expect(off.abilityId).toBe('fireball');
    showAttack = true;
    expect(view.tick(world()).slots[0].kind).toBe('attack');
  });

  it('a freed-slot ability the active build does not currently grant stays visible, dimmed and unusable, instead of painting empty', () => {
    // The freed Attack slot (barSlot 0, "Show Attack Button" off) is deliberately
    // not scoped to any one talent build (ActionBarController.loadAttackAction), so
    // its assignment can outlive a build switch. Before this fix, hud.ts's
    // abilityForSlot() only resolved against the live known-ability list, so the
    // slot fell into the ability===null/item===null branch and rendered fully
    // 'empty' the instant the granting build went inactive: from the player's
    // perspective the ability looked deleted even though it survives in storage.
    const view = createActionBarView(
      descriptor(slot(0, { attack: false, ability: { ...ability('stormstrike'), known: false } })),
      fakeDeps(),
    );
    const s = view.tick(world()).slots[0];
    expect(s.kind).toBe('ability');
    expect(s.iconKey).toBe(`${ABILITY_ICON_PREFIX}stormstrike`);
    expect(s.abilityId).toBe('stormstrike');
    expect(s.usable).toBe(false);
    expect(s.cooldownPercent).toBe(0);
    expect(s.procGlow).toBe(false);
    expect(s.ariaDescription).toBe('abilityUi.tooltip.unavailable');
  });

  it('transitions cleanly between a live ability and its freed-slot known:false stub across ticks (no stale field, no new slot object)', () => {
    // The reused per-slot state object (not the returned array) is what a build
    // switch mutates in place every frame; a forgotten field reset in either
    // direction would leak a stale cooldown/proc/usable value across the switch.
    let live = true;
    const s0: ActionBarSlotDescriptor = {
      slotIndex: 0,
      isAttack: () => false,
      hasAction: () => true,
      ability: () =>
        live
          ? ability('stormstrike', { cooldown: 10 })
          : { ...ability('stormstrike', { cooldown: 10 }), known: false },
      item: () => null,
      keybindLabel: () => 'K0',
    };
    const view = createActionBarView(descriptor(s0), fakeDeps());

    const cooldowns = new Map([['stormstrike', 8]]);
    const knownSlot = view.tick(world({ cooldowns })).slots[0];
    expect(knownSlot.usable).toBe(true);
    expect(knownSlot.cooldownPercent).toBeGreaterThan(0);
    expect(knownSlot.cdText).not.toBe('');

    live = false;
    const stubSlot = view.tick(world({ cooldowns })).slots[0];
    expect(stubSlot).toBe(knownSlot); // same reused object, per-slot state is mutated in place
    expect(stubSlot.usable).toBe(false);
    expect(stubSlot.cooldownPercent).toBe(0);
    expect(stubSlot.cdText).toBe('');
    expect(stubSlot.ariaDescription).toBe('abilityUi.tooltip.unavailable');

    live = true;
    const backToKnown = view.tick(world({ cooldowns })).slots[0];
    expect(backToKnown.usable).toBe(true);
    expect(backToKnown.cooldownPercent).toBeGreaterThan(0);
    expect(backToKnown.ariaDescription).toBe('');
  });

  it('an item slot wins over a stale ability binding (item-first precedence)', () => {
    const view = createActionBarView(
      descriptor(slot(1, { ability: ability('fireball'), item: item('potion') })),
      fakeDeps(),
    );
    expect(view.tick(world()).slots[1 - 1].kind).toBe('item');
  });
});

describe('actionBarView: ability cooldown / usable / range / queued math', () => {
  it('shows every Solar Reprisal choice while bypassing only the eligible cooldowns and cost', () => {
    const view = createActionBarView(
      descriptor(
        slot(1, {
          ability: ability('sunward_disc', { cost: 25, cooldown: 10 }),
        }),
        slot(2, {
          ability: ability('hammer_of_grace', { cost: 0, cooldown: 7 }),
        }),
        slot(3, {
          ability: ability('holy_light', { cost: 65, cooldown: 0, castTime: 1.5 }),
        }),
        slot(4, {
          ability: ability('bastion_sweep', { cost: 0, cooldown: 6 }),
        }),
      ),
      fakeDeps(),
    );
    const solarReprisal = {
      kind: 'paladin_solar_reprisal' as AuraKind,
      value: 0.2,
    };
    const slots = view.tick(
      world({
        resource: 0,
        cooldowns: new Map([
          ['sunward_disc', 5],
          ['hammer_of_grace', 4],
          ['bastion_sweep', 3],
        ]),
        auras: [solarReprisal],
      }),
    ).slots;

    expect(slots[0]).toMatchObject({
      cooldownRemaining: 0,
      usable: true,
      procGlow: true,
      empowered: true,
    });
    expect(slots[1]).toMatchObject({
      cooldownRemaining: 0,
      usable: true,
      procGlow: true,
      empowered: true,
    });
    expect(slots[2]).toMatchObject({
      cooldownRemaining: 0,
      usable: false,
      procGlow: true,
      empowered: true,
    });
    expect(slots[3]).toMatchObject({
      cooldownRemaining: 3,
      procGlow: false,
      empowered: false,
    });
  });

  it("lights Mending Light and Dawn's Embrace, and only those, while Radiant Resonance is worn", () => {
    const view = createActionBarView(
      descriptor(
        slot(1, {
          ability: ability('holy_light', { cost: 65, cooldown: 0, castTime: 2.5 }),
        }),
        slot(2, {
          ability: ability('dawns_embrace', { cost: 46, cooldown: 0, castTime: 2.5 }),
        }),
        // Same spec, same bar, not empowered by this proc: the glow must not
        // spill onto every heal the paladin happens to have slotted.
        slot(3, {
          ability: ability('radiant_chorus', { cost: 55, cooldown: 12 }),
        }),
        slot(4, {
          ability: ability('mercy_lance', { cost: 20, cooldown: 0, castTime: 1.75 }),
        }),
      ),
      fakeDeps(),
    );

    const withoutProc = view.tick(world({ auras: [] })).slots;
    expect(withoutProc[0]).toMatchObject({ procGlow: false, empowered: false });
    expect(withoutProc[1]).toMatchObject({ procGlow: false, empowered: false });

    const slots = view.tick(
      world({ auras: [{ kind: 'paladin_radiant_resonance' as AuraKind, value: 0.5 }] }),
    ).slots;
    expect(slots[0]).toMatchObject({ procGlow: true, empowered: true });
    expect(slots[1]).toMatchObject({ procGlow: true, empowered: true });
    expect(slots[2]).toMatchObject({ procGlow: false, empowered: false });
    expect(slots[3]).toMatchObject({ procGlow: false, empowered: false });
  });

  it("shows Dawn's Wrath as one stored Hammer cast without exposing its running cooldown", () => {
    const view = createActionBarView(
      descriptor(
        slot(1, {
          ability: ability('hammer_of_wrath', { cost: 0, cooldown: 6 }),
        }),
        slot(2, {
          ability: ability('final_edict', { cost: 25, cooldown: 8 }),
        }),
      ),
      fakeDeps(),
    );
    const slots = view.tick(
      world({
        cooldowns: new Map([
          ['hammer_of_wrath', 5],
          ['final_edict', 4],
        ]),
        auras: [{ kind: 'paladin_dawns_wrath' as AuraKind, value: 0.2 }],
      }),
    ).slots;

    expect(slots[0]).toMatchObject({
      cooldownRemaining: 0,
      usable: true,
      procGlow: true,
      empowered: true,
    });
    expect(slots[1]).toMatchObject({
      cooldownRemaining: 4,
      procGlow: false,
      empowered: false,
    });
  });

  it('dims Ruin spenders below their secondary-resource cost and glows under Desolation', () => {
    const spender = ability('chaos_bolt', { cost: 65, ruinCost: 3 });
    const view = createActionBarView(descriptor(slot(1, { ability: spender })), fakeDeps());
    expect(
      view.tick(
        world({
          resource: 100,
          auras: [{ kind: 'destruction_ruin', stacks: 2 }],
        }),
      ).slots[0].usable,
    ).toBe(false);
    const ready = view.tick(
      world({
        resource: 100,
        auras: [
          { kind: 'destruction_ruin', stacks: 3 },
          { kind: 'desolation', stacks: 1 },
        ],
      }),
    ).slots[0];
    expect(ready.usable).toBe(true);
    expect(ready.procGlow).toBe(true);
    expect(ready.ariaDescription).toBe('guide.glossary.procTerm');
  });

  it('gives Consume and Sentence distinct readiness cues at three Fate Threads', () => {
    const view = createActionBarView(
      descriptor(
        slot(1, { ability: ability('drain_life') }),
        slot(2, { ability: ability('sentence') }),
        slot(3, { ability: ability('needle_of_fate') }),
      ),
      fakeDeps(),
    );

    const unthreaded = view.tick(world({ fateThreads: 2 }));
    expect(unthreaded.slots[0].fateConsumeReady).toBe(false);
    expect(unthreaded.slots[1].fateSentenceReady).toBe(false);

    const ready = view.tick(world({ fateThreads: 3 }));
    expect(ready.slots[0]).toMatchObject({
      fateConsumeReady: true,
      fateSentenceReady: false,
    });
    expect(ready.slots[1]).toMatchObject({
      fateConsumeReady: false,
      fateSentenceReady: true,
    });
    expect(ready.slots[2]).toMatchObject({
      fateConsumeReady: false,
      fateSentenceReady: false,
    });
  });

  it('cooldown sweep is clamped, the countdown shows above one second', () => {
    const view = createActionBarView(
      descriptor(slot(1, { ability: ability('frostbolt', { cooldown: 6 }) })),
      fakeDeps(),
    );
    const s = view.tick(world({ cooldowns: new Map([['frostbolt', 3]]) })).slots[0];
    expect(s.cooldownRemaining).toBe(3);
    expect(s.cooldownTotal).toBe(6);
    expect(s.cooldownPercent).toBeCloseTo(50);
    expect(s.cdText).toBe('3');
  });

  it('the GCD sweep uses the GCD denominator and shows no countdown', () => {
    const view = createActionBarView(
      descriptor(slot(1, { ability: ability('smite', { cooldown: 0, offGcd: false }) })),
      fakeDeps(),
    );
    const s = view.tick(world({ gcdRemaining: 1.5 })).slots[0];
    expect(s.cooldownPercent).toBeCloseTo(100);
    expect(s.cdText).toBe('');
  });

  it('off-GCD abilities ignore the GCD sweep', () => {
    const view = createActionBarView(
      descriptor(slot(1, { ability: ability('berserk', { cooldown: 0, offGcd: true }) })),
      fakeDeps(),
    );
    const s = view.tick(world({ gcdRemaining: 1.5 })).slots[0];
    expect(s.cooldownPercent).toBe(0);
  });

  it('usable reflects resource >= cost; out-of-range needs a target past range', () => {
    const view = createActionBarView(
      descriptor(
        slot(1, { ability: ability('pyro', { cost: 50, requiresTarget: true, range: 5 }) }),
      ),
      fakeDeps(),
    );
    const far = view.tick(world({ resource: 40, targetPos: { x: 100, y: 100, z: 100 } })).slots[0];
    expect(far.usable).toBe(false);
    expect(far.outOfRange).toBe(true);

    const near = view.tick(world({ resource: 60, targetPos: { x: 1, y: 1, z: 1 } })).slots[0];
    expect(near.usable).toBe(true);
    expect(near.outOfRange).toBe(false);
  });

  it('dims a Soul Fragment spender until the required stacks are banked', () => {
    const view = createActionBarView(
      descriptor(
        slot(1, {
          ability: ability('raise_bone_mage', {
            cost: 20,
            soulFragmentCost: 2,
          }),
        }),
      ),
      fakeDeps(),
    );

    expect(
      view.tick(
        world({
          resource: 100,
          auras: [{ kind: 'soul_fragments', stacks: 1 }],
        }),
      ).slots[0].usable,
    ).toBe(false);
    expect(
      view.tick(
        world({
          resource: 100,
          auras: [{ kind: 'soul_fragments', stacks: 2 }],
        }),
      ).slots[0].usable,
    ).toBe(true);
  });

  it('dims primary-Eye abilities until the selected target has the owned primary Eye', () => {
    const view = createActionBarView(
      descriptor(
        slot(1, {
          ability: ability('coven', { requiresTarget: true, range: 30, cost: 0 }),
        }),
      ),
      fakeDeps(),
    );
    const targetPos = { x: 5, y: 0, z: 0 };

    expect(view.tick(world({ playerId: 7, targetPos })).slots[0].usable).toBe(false);
    expect(
      view.tick(
        world({
          playerId: 7,
          targetPos,
          targetAuras: [{ kind: 'affliction_eye_secondary', sourceId: 7 }],
        }),
      ).slots[0].usable,
    ).toBe(false);
    expect(
      view.tick(
        world({
          playerId: 7,
          targetPos,
          targetAuras: [{ kind: 'affliction_eye', sourceId: 7 }],
        }),
      ).slots[0].usable,
    ).toBe(true);
  });

  it('leaves Possess and Hour of Judgment usable without targeting the primary Eye', () => {
    const view = createActionBarView(
      descriptor(
        slot(1, {
          ability: ability('hour_of_judgment', { requiresTarget: false, cost: 0 }),
        }),
        slot(2, {
          ability: ability('possess_evil_eye', { requiresTarget: false, cost: 75 }),
        }),
      ),
      fakeDeps(),
    );

    const withoutTarget = view.tick(world({ playerId: 7, resource: 100 }));
    expect(withoutTarget.slots[0].usable).toBe(true);
    expect(withoutTarget.slots[1].usable).toBe(true);
  });

  it('dims duplicate and over-cap Dominion summons without hiding valid composition choices', () => {
    const view = createActionBarView(
      descriptor(
        slot(1, {
          ability: ability('raise_skeletal_warrior', { soulFragmentCost: 1 }),
        }),
        slot(2, { ability: ability('raise_bone_mage', { soulFragmentCost: 2 }) }),
        slot(3, { ability: ability('raise_gravewing', { soulFragmentCost: 1 }) }),
      ),
      fakeDeps(),
    );
    const base = {
      playerId: 7,
      auras: [{ kind: 'soul_fragments' as const, stacks: 5 }],
    };
    const oneServant = view.tick(
      world({
        ...base,
        entities: new Map([
          [1, { ownerId: 7, templateId: 'necromancy_skeletal_warrior' }],
        ]).values(),
      }),
    );
    expect(oneServant.slots.map((slotState) => slotState.usable)).toEqual([false, true, true]);

    const fullDominion = view.tick(
      world({
        ...base,
        entities: new Map([
          [1, { ownerId: 7, templateId: 'necromancy_skeletal_warrior' }],
          [2, { ownerId: 7, templateId: 'necromancy_bone_mage' }],
        ]).values(),
      }),
    );
    expect(fullDominion.slots.map((slotState) => slotState.usable)).toEqual([false, false, false]);
  });

  it('a requiresStealth ability is usable only while the player is stealthed (issue #1890)', () => {
    const view = createActionBarView(
      descriptor(slot(1, { ability: ability('cheap_shot', { cost: 60, requiresStealth: true }) })),
      fakeDeps(),
    );
    const outOfStealth = view.tick(world({ stealthed: false })).slots[0];
    expect(outOfStealth.usable).toBe(false);

    const inStealth = view.tick(world({ stealthed: true })).slots[0];
    expect(inStealth.usable).toBe(true);
  });

  it('Cheap Trick keeps Gut Punch usable out of Duskveil', () => {
    // The talent bakes ignoreStealthRequirement onto the RESOLVED ability
    // (content/classes.ts applyTalentMods), which is what the sim's cast gate
    // reads. The bar must read the same resolved flag, or the one button the
    // talent exists to unlock paints unusable and aria-disabled while the cast
    // it refuses to advertise goes through.
    const known = ability('cheap_shot', { cost: 60, requiresStealth: true });
    known.ignoreStealthRequirement = true;
    const view = createActionBarView(descriptor(slot(1, { ability: known })), fakeDeps());
    expect(view.tick(world({ stealthed: false })).slots[0].usable).toBe(true);
    expect(view.tick(world({ stealthed: true })).slots[0].usable).toBe(true);
  });

  it('drives the same slot from the REAL Cheap Trick resolve, both row options', () => {
    // Both worlds build `known` through abilitiesKnownAt (offline on the Sim,
    // online in ClientWorld's snapshot rebuild), so pinning the real resolve
    // here covers the bar in both hosts at once.
    const resolve = (rowOption: string) => {
      const mods = computeTalentModifiers('rogue', { spec: null, rows: { 11: rowOption } }, 20);
      const known = abilitiesKnownAt('rogue', 20, mods).find((k) => k.def.id === 'cheap_shot');
      if (!known) throw new Error('cheap_shot missing from the resolved rogue kit at level 20');
      return known;
    };
    const withTalent = createActionBarView(
      descriptor(slot(1, { ability: resolve('rog_r11_cheap_trick') })),
      fakeDeps(),
    );
    expect(withTalent.tick(world({ stealthed: false, resource: 500 })).slots[0].usable).toBe(true);

    const withoutTalent = createActionBarView(
      descriptor(slot(1, { ability: resolve('rog_r11_foul_play') })),
      fakeDeps(),
    );
    expect(withoutTalent.tick(world({ stealthed: false, resource: 500 })).slots[0].usable).toBe(
      false,
    );
    expect(withoutTalent.tick(world({ stealthed: true, resource: 500 })).slots[0].usable).toBe(
      true,
    );
  });

  it('an ability with no stealth requirement ignores the stealthed flag', () => {
    const view = createActionBarView(
      descriptor(slot(1, { ability: ability('sinister_strike', { cost: 45 }) })),
      fakeDeps(),
    );
    expect(view.tick(world({ stealthed: false })).slots[0].usable).toBe(true);
    expect(view.tick(world({ stealthed: true })).slots[0].usable).toBe(true);
  });

  it('respects both range boundaries for an ability with a minimum range', () => {
    const view = createActionBarView(
      descriptor(
        slot(1, {
          ability: ability('charge', { requiresTarget: true, range: 25, minRange: 8 }),
        }),
      ),
      fakeDeps(),
    );
    // Snapshot each primitive: the core reuses the slot object across ticks.
    const tooClose = view.tick(world({ targetPos: { x: 5, y: 0, z: 0 } })).slots[0].outOfRange;
    const atMinimum = view.tick(world({ targetPos: { x: 8, y: 0, z: 0 } })).slots[0].outOfRange;
    const atMaximum = view.tick(world({ targetPos: { x: 25, y: 0, z: 0 } })).slots[0].outOfRange;
    const tooFar = view.tick(world({ targetPos: { x: 26, y: 0, z: 0 } })).slots[0].outOfRange;

    expect(tooClose).toBe(true);
    expect(atMinimum).toBe(false);
    expect(atMaximum).toBe(false);
    expect(tooFar).toBe(true);
  });

  it('a range-0 targeted ability falls back to MELEE_RANGE for the range check', () => {
    const view = createActionBarView(
      descriptor(
        slot(1, { ability: ability('mortal_strike', { requiresTarget: true, range: 0 }) }),
      ),
      fakeDeps(),
    );
    // range 0 -> the out-of-range check uses MELEE_RANGE (dist2d is on the x/z plane).
    // Snapshot the primitive each tick: the core reuses the slot object across ticks.
    const far = view.tick(world({ targetPos: { x: MELEE_RANGE + 1, y: 0, z: 0 } })).slots[0]
      .outOfRange;
    const near = view.tick(world({ targetPos: { x: MELEE_RANGE - 2, y: 0, z: 0 } })).slots[0]
      .outOfRange;
    expect(far).toBe(true);
    expect(near).toBe(false);
  });

  it('keeps melee actions in range across the enlarged raid-boss footprint', () => {
    const view = createActionBarView(
      descriptor(
        slot(0, { attack: true }),
        slot(1, { ability: ability('mortal_strike', { requiresTarget: true, range: 0 }) }),
      ),
      fakeDeps(),
    );
    expect(RAID_BOSS_PLAYER_MELEE_RANGE).toBe(8);
    const targetPos = { x: 8, y: 0, z: 0 };

    const ignivar = view.tick(world({ targetPos, targetTemplateId: IGNIVAR_BOSS_ID }));
    expect(ignivar.slots.map((slotState) => slotState.outOfRange)).toEqual([false, false]);

    const varkhul = view.tick(world({ targetPos, targetTemplateId: VARKHUL_BOSS_ID }));
    expect(varkhul.slots.map((slotState) => slotState.outOfRange)).toEqual([false, false]);

    const ordinaryMob = view.tick(world({ targetPos, targetTemplateId: 'training_dummy' }));
    expect(ordinaryMob.slots.map((slotState) => slotState.outOfRange)).toEqual([true, true]);

    const justOutside = view.tick({
      ...world({ targetPos: { x: 8.01, y: 0, z: 0 }, targetTemplateId: IGNIVAR_BOSS_ID }),
    });
    expect(justOutside.slots.map((slotState) => slotState.outOfRange)).toEqual([true, true]);
  });

  it('a dead target yields no distance, so a ranged ability never reads out of range', () => {
    const view = createActionBarView(
      descriptor(slot(1, { ability: ability('pyro', { requiresTarget: true, range: 5 }) })),
      fakeDeps(),
    );
    // The target is well past range BUT dead: tgtDist is null (dead targets are
    // ignored, matching the old `target && !target.dead`), so oor never fires.
    const s = view.tick(world({ targetPos: { x: 100, y: 0, z: 100 }, targetDead: true })).slots[0];
    expect(s.outOfRange).toBe(false);
    expect(s.usable).toBe(true);
  });

  it('a non-targeted ability ignores range entirely even with a far target', () => {
    const view = createActionBarView(
      descriptor(slot(1, { ability: ability('renew', { requiresTarget: false, range: 0 }) })),
      fakeDeps(),
    );
    const s = view.tick(world({ targetPos: { x: 100, y: 0, z: 100 } })).slots[0];
    expect(s.outOfRange).toBe(false);
  });

  it('cooldown active AND gcd active: the sweep tracks max(cd, gcd) over the cooldown denom', () => {
    const view = createActionBarView(
      descriptor(slot(1, { ability: ability('frostbolt', { cooldown: 6, offGcd: false }) })),
      fakeDeps(),
    );
    // On its own 2s cooldown while a 4s GCD still runs: shown = max(2, 4) = 4, the
    // denom stays the ability cooldown (6, because cd > 0), and the countdown text
    // reflects the ability cooldown (2), byte-identical to the old inline block.
    const s = view.tick(world({ cooldowns: new Map([['frostbolt', 2]]), gcdRemaining: 4 }))
      .slots[0];
    expect(s.cooldownTotal).toBe(6);
    expect(s.cooldownPercent).toBeCloseTo((4 / 6) * 100);
    expect(s.cdText).toBe('2');
  });

  it('queued reflects the swing-queued ability id', () => {
    const view = createActionBarView(
      descriptor(slot(1, { ability: ability('heroicStrike') })),
      fakeDeps(),
    );
    expect(view.tick(world({ queuedOnSwing: 'heroicStrike' })).slots[0].queued).toBe(true);
    expect(view.tick(world({ queuedOnSwing: null })).slots[0].queued).toBe(false);
  });

  it('marks only scoped empowered abilities when a next-cast aura names ability ids', () => {
    const view = createActionBarView(
      descriptor(
        slot(1, { ability: ability('holy_fire', { cost: 10 }) }),
        slot(2, { ability: ability('smite', { cost: 10 }) }),
      ),
      fakeDeps(),
    );
    const state = view.tick(
      world({
        auras: [
          {
            kind: 'next_cast_free',
            value: 0,
            empowerAbilities: ['holy_fire'],
          },
        ],
      }),
    );

    expect(state.slots[0].empowered).toBe(true);
    expect(state.slots[1].empowered).toBe(false);
  });

  it('shows the scoped Forbidden Reflection copy as ready over the original cooldown', () => {
    const view = createActionBarView(
      descriptor(
        slot(1, { ability: ability('fear', { cooldown: 40, cost: 20 }) }),
        slot(2, { ability: ability('life_tap', { cooldown: 40 }) }),
      ),
      fakeDeps(),
    );
    const state = view.tick(
      world({
        cooldowns: new Map([
          ['fear', 30],
          ['life_tap', 30],
        ]),
        auras: [
          {
            kind: 'internal_cd',
            empowerAbilities: ['fear'],
          },
        ],
      }),
    );

    expect(state.slots[0]).toMatchObject({
      cooldownRemaining: 0,
      cooldownPercent: 0,
      cdText: '',
      procGlow: true,
      empowered: true,
    });
    expect(state.slots[1]).toMatchObject({
      cooldownRemaining: 30,
      procGlow: false,
      empowered: false,
    });
  });

  it('glows ONLY the free-proc-scoped abilities, not every button', () => {
    // A Hot Streak / Aether Rush style next_cast_free names its spenders; only
    // those slots may show the gold proc glow (freeCostAuraActive is scoped).
    const view = createActionBarView(
      descriptor(
        slot(1, { ability: ability('pyroblast', { cost: 20 }) }),
        slot(2, { ability: ability('fireball', { cost: 20 }) }),
      ),
      fakeDeps(),
    );
    const state = view.tick(
      world({
        auras: [{ kind: 'next_cast_free', value: 0, empowerAbilities: ['pyroblast'] }],
      }),
    );
    expect(state.slots[0].procGlow).toBe(true); // named -> glows
    expect(state.slots[1].procGlow).toBe(false); // not named -> no glow
  });

  it('keeps Tithefiend glowing while Gloomtithe is fully banked', () => {
    const view = createActionBarView(
      descriptor(slot(1, { ability: ability('summon_tithefiend', { cost: 10 }) })),
      fakeDeps(),
    );

    const ready = view.tick(
      world({
        auras: [{ id: 'priest_gloomtithe', kind: 'gloomtithe', stacks: 5 }],
      }),
    );
    expect(ready.slots[0].procGlow).toBe(true);

    const building = view.tick(
      world({
        auras: [{ id: 'priest_gloomtithe', kind: 'gloomtithe', stacks: 4 }],
      }),
    );
    expect(building.slots[0].procGlow).toBe(false);
  });

  it('highlights only the three abilities empowered by Possess the Evil Eye', () => {
    const view = createActionBarView(
      descriptor(
        slot(1, { ability: ability('needle_of_fate', { cost: 30 }) }),
        slot(2, { ability: ability('drain_life', { cost: 35 }) }),
        slot(3, { ability: ability('sentence', { cost: 40 }) }),
        slot(4, { ability: ability('evil_eye', { cost: 25 }) }),
      ),
      fakeDeps(),
    );
    const state = view.tick(world({ auras: [{ kind: 'affliction_possession' }] }));

    expect(state.slots.map((entry) => entry.empowered)).toEqual([true, true, true, false]);
  });

  it('lets unscoped next-cast auras empower every eligible ability slot', () => {
    const view = createActionBarView(
      descriptor(
        slot(1, { ability: ability('fire_blast', { cost: 20 }) }),
        slot(2, { ability: ability('battle_shout', { cost: 0 }) }),
      ),
      fakeDeps(),
    );
    const state = view.tick(world({ auras: [{ kind: 'next_cast_free', value: 0 }] }));

    expect(state.slots[0].empowered).toBe(true);
    expect(state.slots[1].empowered).toBe(false);
  });

  it('marks instant empowerment only on non-physical cast-time non-channel abilities', () => {
    const view = createActionBarView(
      descriptor(
        slot(1, {
          ability: ability('fireball', { cost: 20, castTime: 2.5, school: 'fire' }),
        }),
        slot(2, {
          ability: ability('arcane_missiles', {
            cost: 20,
            castTime: 0,
            channel: { duration: 3, ticks: 3 },
            school: 'arcane',
          }),
        }),
        slot(3, {
          ability: ability('slam', { cost: 20, castTime: 1.5, school: 'physical' }),
        }),
      ),
      fakeDeps(),
    );
    const state = view.tick(world({ auras: [{ kind: 'next_cast_instant', value: 0 }] }));

    expect(state.slots[0].empowered).toBe(true);
    expect(state.slots[1].empowered).toBe(false);
    expect(state.slots[2].empowered).toBe(false);
  });
});

describe('actionBarView: Benison Dawnweave', () => {
  it('highlights only Whispered Prayer until its scoped instant proc disappears', () => {
    const view = createActionBarView(
      descriptor(
        slot(0, { ability: { def: ABILITIES.lesser_heal, cost: 20 } }),
        slot(1, { ability: { def: ABILITIES.heal, cost: 20 } }),
        slot(2, { ability: { def: ABILITIES.prayer_of_healing, cost: 20 } }),
      ),
      fakeDeps(),
    );
    const auras: ActionBarAuraInput[] = [
      {
        id: 'priest_benison_whisper',
        kind: 'next_cast_instant',
        value: 1,
        empowerAbilities: ['lesser_heal'],
      },
    ];
    expect(view.tick(world({ auras })).slots.map((entry) => entry.empowered)).toEqual([
      true,
      false,
      false,
    ]);
    expect(view.tick(world({ auras: [] })).slots.map((entry) => entry.empowered)).toEqual([
      false,
      false,
      false,
    ]);
  });
});

describe('actionBarView: free-cost proc glow + kill-window (procGlow / usable)', () => {
  it('glows Aether Darts only at four Arcane Charges', () => {
    const view = createActionBarView(
      descriptor(
        slot(1, { ability: ability('arcane_missiles', { cost: 105 }) }),
        slot(2, { ability: ability('arcane_surge', { cost: 16 }) }),
      ),
      fakeDeps(),
    );

    const atThree = view.tick(
      world({ auras: [{ kind: 'arcane_charge', value: 3, stacks: 3 }] }),
    ).slots;
    expect(atThree[0].procGlow).toBe(false);
    expect(atThree[1].procGlow).toBe(false);
    expect(atThree[0].ariaLabel).toBe(
      'abilityUi.actionBar.slotAria(slot=2,ability=ability:arcane_missiles)',
    );
    expect(atThree[0].ariaDescription).toBe('');

    expect(
      view.tick(world({ auras: [{ kind: 'arcane_charge', stacks: 4 }] })).slots[0].procGlow,
    ).toBe(true);
    expect(
      view.tick(world({ auras: [{ kind: 'arcane_charge', value: 4 }] })).slots[0].procGlow,
    ).toBe(true);
    expect(
      view.tick(world({ auras: [{ kind: 'arcane_charge', stacks: 5 }] })).slots[0].procGlow,
    ).toBe(true);
    expect(
      view.tick(
        world({
          auras: [
            { kind: 'fingers_of_frost', stacks: 2 },
            { kind: 'arcane_charge', stacks: 4 },
          ],
        }),
      ).slots[0].procGlow,
    ).toBe(true);
    expect(
      view.tick(world({ auras: [{ kind: 'arcane_charge', value: 4, stacks: 3 }] })).slots[0]
        .procGlow,
    ).toBe(false);
    expect(
      view.tick(world({ auras: [{ kind: 'fingers_of_frost', value: 4, stacks: 4 }] })).slots[0]
        .procGlow,
    ).toBe(false);
    expect(
      view.tick(world({ auras: [{ kind: 'arcane_charge', stacks: Number.POSITIVE_INFINITY }] }))
        .slots[0].procGlow,
    ).toBe(false);
    expect(
      view.tick(world({ auras: [{ kind: 'arcane_charge', stacks: 3.9 }] })).slots[0].procGlow,
    ).toBe(false);

    const atFour = view.tick(
      world({ auras: [{ kind: 'arcane_charge', value: 4, stacks: 4 }] }),
    ).slots;
    expect(atFour[0].procGlow).toBe(true);
    expect(atFour[1].procGlow).toBe(false);
    expect(atFour[0].ariaLabel).toBe(
      'abilityUi.actionBar.slotAria(slot=2,ability=ability:arcane_missiles)',
    );
    expect(atFour[0].ariaDescription).toBe('guide.glossary.procTerm');
    expect(atFour[1].ariaLabel).toBe(
      'abilityUi.actionBar.slotAria(slot=3,ability=ability:arcane_surge)',
    );
    expect(atFour[1].ariaDescription).toBe('');
  });

  it('glows both Thundercall vents at a full five-charge bank', () => {
    const view = createActionBarView(
      descriptor(
        slot(1, { ability: ability('earth_shock', { cost: 25 }) }),
        slot(2, { ability: ability('earthquake', { cost: 55 }) }),
        slot(3, { ability: ability('lightning_bolt', { cost: 20 }) }),
      ),
      fakeDeps(),
    );
    const state = view.tick(
      world({
        auras: [{ id: 'shaman_thunder_charges', kind: 'internal_cd', stacks: 5 }],
      }),
    );
    expect(state.slots.map((entry) => entry.procGlow)).toEqual([true, true, false]);
  });

  it('uses and glows the Flow State discounted cost instead of dimming a free action', () => {
    const view = createActionBarView(
      descriptor(
        slot(1, { ability: ability('healing_wave', { cost: 25 }) }),
        slot(2, { ability: ability('chain_heal', { cost: 60 }) }),
      ),
      fakeDeps(),
    );
    const state = view.tick(
      world({
        resource: 0,
        auras: [{ id: 'shaman_flow_state_ready', kind: 'internal_cd' }],
      }),
    );
    expect(state.slots[0]).toMatchObject({ usable: true, procGlow: true });
    expect(state.slots[1]).toMatchObject({ usable: false, procGlow: true });
  });

  it('marks Tidecall empowered when the targeted ally already has a full owned pool', () => {
    const view = createActionBarView(
      descriptor(slot(1, { ability: ability('tidecall', { cost: 40 }) })),
      fakeDeps(),
    );
    const capped = view.tick(
      world({
        playerId: 7,
        targetPos: { x: 1, y: 0, z: 0 },
        targetMaxHp: 1_000,
        targetAuras: [
          {
            id: 'shaman_mending_current',
            sourceId: 7,
            kind: 'hot',
            value: 500,
          },
        ],
      }),
    ).slots[0];
    expect(capped.empowered).toBe(true);
  });

  it("glows Dawnfall and Final Edict only for the player's active Sun God Verdict", () => {
    const view = createActionBarView(
      descriptor(
        slot(1, { ability: ability('dawnfall') }),
        slot(2, { ability: ability('final_edict') }),
        slot(3, { ability: ability('hammer_of_wrath') }),
      ),
      fakeDeps(),
    );

    const marked = view.tick(
      world({
        playerId: 7,
        targetPos: { x: 4, y: 0, z: 0 },
        targetAuras: [{ kind: 'sun_verdict', sourceId: 7 }],
      }),
    ).slots;
    expect(marked.map((entry) => entry.procGlow)).toEqual([true, true, false]);

    const otherPaladinMark = view.tick(
      world({
        playerId: 7,
        targetPos: { x: 4, y: 0, z: 0 },
        targetAuras: [{ kind: 'sun_verdict', sourceId: 8 }],
      }),
    ).slots;
    expect(otherPaladinMark.map((entry) => entry.procGlow)).toEqual([false, false, false]);

    const cleared = view.tick(
      world({ playerId: 7, targetPos: { x: 4, y: 0, z: 0 }, targetAuras: [] }),
    ).slots;
    expect(cleared.map((entry) => entry.procGlow)).toEqual([false, false, false]);
  });

  it('keeps a Shadow Credit spell usable when mana covers its discounted cost', () => {
    const view = createActionBarView(
      descriptor(slot(1, { ability: ability('shadow_bolt', { cost: 40 }) })),
      fakeDeps(),
    );
    const state = view.tick(
      world({
        resource: 25,
        auras: [
          {
            kind: 'next_cast_cheap',
            value: 0.5,
            empowerAbilities: ['shadow_bolt'],
          },
        ],
      }),
    );

    expect(state.slots[0].usable).toBe(true);
    expect(state.slots[0].empowered).toBe(true);
  });

  it('does not discount abilities outside Shadow Credit scope', () => {
    const view = createActionBarView(
      descriptor(slot(1, { ability: ability('needle_of_fate', { cost: 40 }) })),
      fakeDeps(),
    );
    const state = view.tick(
      world({
        resource: 25,
        auras: [
          {
            kind: 'next_cast_cheap',
            value: 0.5,
            empowerAbilities: ['shadow_bolt'],
          },
        ],
      }),
    );

    expect(state.slots[0].usable).toBe(false);
    expect(state.slots[0].empowered).toBe(false);
  });

  it('a Battle Trance proc glows and frees exactly the scoped abilities at zero rage', () => {
    const view = createActionBarView(
      descriptor(
        slot(1, { ability: ability('heroic_strike', { cost: 15 }) }),
        slot(2, { ability: ability('hamstring', { cost: 10 }) }),
      ),
      fakeDeps(),
    );
    const state = view.tick(world({ resource: 0, auras: [{ kind: 'battle_trance' }] }));
    // The covered ability is pressable and glows even with an empty rage bar.
    expect(state.slots[0].procGlow).toBe(true);
    expect(state.slots[0].usable).toBe(true);
    // The out-of-scope ability still needs rage and never glows.
    expect(state.slots[1].procGlow).toBe(false);
    expect(state.slots[1].usable).toBe(false);
  });

  it('a scoped next_cast_free proc glows only the ability it covers', () => {
    const view = createActionBarView(
      descriptor(
        slot(1, { ability: ability('mortal_strike', { cost: 30 }) }),
        slot(2, { ability: ability('rend', { cost: 10 }) }),
      ),
      fakeDeps(),
    );
    const state = view.tick(
      world({
        resource: 0,
        auras: [{ kind: 'next_cast_free', empowerAbilities: ['mortal_strike'] }],
      }),
    );
    expect(state.slots[0].procGlow).toBe(true);
    expect(state.slots[0].usable).toBe(true);
    expect(state.slots[1].procGlow).toBe(false);
    expect(state.slots[1].usable).toBe(false);
  });

  it('a 0-cost ability never lights the free-cost glow', () => {
    const view = createActionBarView(
      descriptor(slot(1, { ability: ability('battle_shout', { cost: 0 }) })),
      fakeDeps(),
    );
    const state = view.tick(world({ auras: [{ kind: 'next_cast_free' }] }));
    expect(state.slots[0].procGlow).toBe(false);
  });

  it('a kill-window ability (requiresAuraKind) is usable and glows only while armed', () => {
    const view = createActionBarView(
      descriptor(
        slot(1, {
          ability: ability('victory_rush', { cost: 0, requiresAuraKind: 'victory_rush' }),
        }),
      ),
      fakeDeps(),
    );
    const closed = view.tick(world()).slots[0];
    expect(closed.usable).toBe(false);
    expect(closed.procGlow).toBe(false);
    const open = view.tick(world({ auras: [{ kind: 'victory_rush' }] })).slots[0];
    expect(open.usable).toBe(true);
    expect(open.procGlow).toBe(true);
  });

  it('Void Rupture requires three owned charges before enabling and highlighting its slot', () => {
    const view = createActionBarView(
      descriptor(slot(1, { ability: ability('void_rupture', ABILITIES.void_rupture) })),
      fakeDeps(),
    );
    for (const [sourceId, stacks, ready] of [
      [2, 5, false],
      [1, 2, false],
      [1, 3, true],
      [1, 5, true],
    ] as const) {
      const state = view.tick(
        world({
          auras: [{ kind: 'gloomtithe', sourceId, stacks }],
          targetPos: { x: 0, y: 0, z: 10 },
        }),
      ).slots[0];
      expect(state.usable, `source ${sourceId}, charges ${stacks}`).toBe(ready);
      expect(state.procGlow, `source ${sourceId}, charges ${stacks}`).toBe(ready);
    }
  });
});

describe('actionBarView: next-cast empowerment highlight (empowered)', () => {
  it('marks only scoped empowered abilities when a next-cast aura names ability ids', () => {
    const view = createActionBarView(
      descriptor(
        slot(1, { ability: ability('holy_fire', { cost: 10 }) }),
        slot(2, { ability: ability('smite', { cost: 10 }) }),
      ),
      fakeDeps(),
    );
    const state = view.tick(
      world({
        auras: [
          {
            kind: 'next_cast_free',
            value: 0,
            empowerAbilities: ['holy_fire'],
          },
        ],
      }),
    );

    expect(state.slots[0].empowered).toBe(true);
    expect(state.slots[1].empowered).toBe(false);
  });

  it('lets unscoped next-cast auras empower every eligible ability slot', () => {
    const view = createActionBarView(
      descriptor(
        slot(1, { ability: ability('fire_blast', { cost: 20 }) }),
        slot(2, { ability: ability('battle_shout', { cost: 0 }) }),
      ),
      fakeDeps(),
    );
    const state = view.tick(world({ auras: [{ kind: 'next_cast_free', value: 0 }] }));

    expect(state.slots[0].empowered).toBe(true);
    expect(state.slots[1].empowered).toBe(false);
  });

  it('marks instant empowerment only on non-physical cast-time non-channel abilities', () => {
    const view = createActionBarView(
      descriptor(
        slot(1, {
          ability: ability('fireball', { cost: 20, castTime: 2.5, school: 'fire' }),
        }),
        slot(2, {
          ability: ability('arcane_missiles', {
            cost: 20,
            castTime: 0,
            channel: { duration: 3, ticks: 3 },
            school: 'arcane',
          }),
        }),
        slot(3, {
          ability: ability('slam', { cost: 20, castTime: 1.5, school: 'physical' }),
        }),
      ),
      fakeDeps(),
    );
    const state = view.tick(world({ auras: [{ kind: 'next_cast_instant', value: 0 }] }));

    expect(state.slots[0].empowered).toBe(true);
    expect(state.slots[1].empowered).toBe(false);
    expect(state.slots[2].empowered).toBe(false);
  });
});

describe('actionBarView: attack + item slots', () => {
  it('attack glows while auto-attacking and reddens out of melee range', () => {
    const view = createActionBarView(descriptor(slot(0, { attack: true })), fakeDeps());
    const s = view.tick(world({ autoAttack: true, targetPos: { x: 100, y: 100, z: 100 } }))
      .slots[0];
    expect(s.queued).toBe(true);
    expect(s.outOfRange).toBe(true);
    expect(s.usable).toBe(true);
  });

  it('item count sums the inventory; unusable when none remain or the player is dead', () => {
    const view = createActionBarView(descriptor(slot(1, { item: item('potion') })), fakeDeps());
    const some = view.tick(
      world({
        inventory: [
          { itemId: 'potion', count: 2 },
          { itemId: 'potion', count: 3 },
        ],
      }),
    ).slots[0];
    expect(some.count).toBe('5');
    expect(some.usable).toBe(true);

    const none = view.tick(world({ inventory: [] })).slots[0];
    expect(none.count).toBe('0');
    expect(none.usable).toBe(false);

    const dead = view.tick(world({ dead: true, inventory: [{ itemId: 'potion', count: 1 }] }))
      .slots[0];
    expect(dead.usable).toBe(false);
  });

  it('badges the recharge-model charges (Frost second Ice Block: 1 + bonusCharges)', () => {
    // An ability on the abilityCharges recharge model carries its extra uses as
    // bonusCharges (not the Double Charge Map), so the max is 1 + bonusCharges and the
    // live count comes from player.abilityCharges. This is what Frost's second Ice
    // Block rode, which showed no badge before the fix.
    const iceBlock: ActionBarAbility = { def: ability('ice_block').def, cost: 0, bonusCharges: 1 };
    const view = createActionBarView(descriptor(slot(1, { ability: iceBlock })), fakeDeps());
    // Before any cast (no abilityCharges entry): the full 2 charges show.
    expect(view.tick(world()).slots[0].count).toBe('2');
    // One spent: the live recharge-model count shows 1.
    expect(view.tick(world({ abilityCharges: { ice_block: { charges: 1 } } })).slots[0].count).toBe(
      '1',
    );
    // A single-charge ability (no bonusCharges) still shows no badge.
    const single = createActionBarView(
      descriptor(slot(1, { ability: ability('frostbolt') })),
      fakeDeps(),
    );
    expect(single.tick(world()).slots[0].count).toBe('');
  });

  it('marks the charge badge distinct (isCharges) only on a charge-pool ability', () => {
    const iceBlock: ActionBarAbility = { def: ability('ice_block').def, cost: 0, bonusCharges: 1 };
    const view = createActionBarView(
      descriptor(
        slot(1, { ability: iceBlock }),
        slot(2, { ability: ability('frostbolt') }),
        slot(3, { item: item('potion') }),
      ),
      fakeDeps(),
    );
    const slots = view.tick(world({ inventory: [{ itemId: 'potion', count: 2 }] })).slots;
    expect(slots[0].isCharges).toBe(true);
    // A plain single-use ability and an item stack count both stay non-charge.
    expect(slots[1].isCharges).toBe(false);
    expect(slots[2].isCharges).toBe(false);
    expect(slots[2].count).toBe('2');
  });

  it('runs the thin recharge sweep while a use is still stored (pressable, no full sweep)', () => {
    const iceBlock: ActionBarAbility = { def: ability('ice_block').def, cost: 0, bonusCharges: 1 };
    const view = createActionBarView(descriptor(slot(1, { ability: iceBlock })), fakeDeps());
    // 1 of 2 charges held, the spent one 6s into a 12s recharge: half-height
    // strip, NO full-width sweep (the cooldowns mirror is empty while a use
    // remains), no countdown text, and the button stays pressable.
    const s = view.tick(
      world({ abilityCharges: { ice_block: { charges: 1, recharge: 6, rechargeLength: 12 } } }),
    ).slots[0];
    expect(s.rechargePercent).toBe(50);
    expect(s.cooldownPercent).toBe(0);
    expect(s.cdText).toBe('');
    expect(s.count).toBe('1');
    expect(s.usable).toBe(true);
  });

  it('keeps the strip through the empty pool and hides it on a full or timerless one', () => {
    const iceBlock: ActionBarAbility = { def: ability('ice_block').def, cost: 0, bonusCharges: 1 };
    const view = createActionBarView(descriptor(slot(1, { ability: iceBlock })), fakeDeps());
    // Empty pool: the cooldowns mirror runs the normal full sweep AND the strip
    // stays for continuity (the same soonest timer drives both).
    const empty = view.tick(
      world({
        abilityCharges: { ice_block: { charges: 0, recharge: 6, rechargeLength: 12 } },
        cooldowns: new Map([['ice_block', 6]]),
      }),
    ).slots[0];
    expect(empty.rechargePercent).toBe(50);
    expect(empty.cooldownPercent).toBeGreaterThan(0);
    expect(empty.usable).toBe(false);
    // Full pool (recharge 0): no strip.
    const full = view.tick(
      world({ abilityCharges: { ice_block: { charges: 2, recharge: 0, rechargeLength: 12 } } }),
    ).slots[0];
    expect(full.rechargePercent).toBe(0);
    // An online mirror that has not received the achr timer wire zero-fills the
    // timers: count still paints, strip stays hidden rather than lying.
    const zeroFilled = view.tick(world({ abilityCharges: { ice_block: { charges: 1 } } })).slots[0];
    expect(zeroFilled.count).toBe('1');
    expect(zeroFilled.rechargePercent).toBe(0);
  });

  it('paints the shared potion cooldown swipe on a potion item-slot', () => {
    const view = createActionBarView(
      descriptor(slot(1, { item: item('healing_potion', 'potion') })),
      fakeDeps(),
    );
    // half of the 120s shared cooldown remaining: half-height swipe + ceil text.
    const onCd = view.tick(world({ potionCdRemaining: 60 })).slots[0];
    expect(onCd.kind).toBe('item');
    expect(onCd.cooldownRemaining).toBe(60);
    expect(onCd.cooldownTotal).toBe(120);
    expect(onCd.cooldownPercent).toBe(50);
    expect(onCd.cdText).toBe('60');

    // ready again: no swipe, no text.
    const ready = view.tick(world({ potionCdRemaining: 0 })).slots[0];
    expect(ready.cooldownPercent).toBe(0);
    expect(ready.cdText).toBe('');
  });

  it('paints no potion swipe on an elixir slot: elixirs have no shared cooldown', () => {
    // src/sim/items.ts kind 'elixir' applies its aura with no potionCd write, so a
    // placed elixir must stay usable while the potion timer runs.
    const view = createActionBarView(
      descriptor(slot(1, { item: item('elixir_of_the_bear', 'elixir') })),
      fakeDeps(),
    );
    const s = view.tick(
      world({ potionCdRemaining: 60, inventory: [{ itemId: 'elixir_of_the_bear', count: 1 }] }),
    ).slots[0];
    expect(s.kind).toBe('item');
    expect(s.cooldownRemaining).toBe(0);
    expect(s.cooldownPercent).toBe(0);
    expect(s.cdText).toBe('');
    expect(s.usable).toBe(true);
  });

  it('does not paint a cooldown on a non-potion item even while the potion timer runs', () => {
    const view = createActionBarView(
      descriptor(slot(1, { item: item('iron_dagger', 'weapon') })),
      fakeDeps(),
    );
    const s = view.tick(world({ potionCdRemaining: 60 })).slots[0];
    expect(s.cooldownPercent).toBe(0);
    expect(s.cooldownRemaining).toBe(0);
  });
});

describe('actionBarView: the aria-label is resolved in the core via the injected t()', () => {
  it('renders the slot aria string through t() for each kind (no concat)', () => {
    const view = createActionBarView(
      descriptor(
        slot(0, { attack: true }),
        slot(1, { ability: ability('fireball') }),
        slot(2, { item: item('potion') }),
        slot(3, {}),
      ),
      fakeDeps(),
    );
    const s = view.tick(world()).slots;
    expect(s[0].ariaLabel).toBe(
      'abilityUi.actionBar.slotAria(slot=1,ability=abilityUi.actionBar.attackName)',
    );
    expect(s[1].ariaLabel).toBe('abilityUi.actionBar.slotAria(slot=2,ability=ability:fireball)');
    expect(s[2].ariaLabel).toBe('abilityUi.actionBar.slotAria(slot=3,ability=item:potion)');
    expect(s[3].ariaLabel).toBe('abilityUi.actionBar.emptySlotAria(slot=4)');
  });

  it('calls the injected t() every tick (the i18n key fires each frame, Top risk 4)', () => {
    const deps = fakeDeps();
    const tSpy = vi.fn(deps.t);
    const view = createActionBarView(
      descriptor(slot(0, { attack: true }), slot(1, { ability: ability('fireball') })),
      { ...deps, t: tSpy },
    );
    view.tick(world());
    const afterFirst = tSpy.mock.calls.length;
    expect(afterFirst).toBeGreaterThan(0);
    view.tick(world());
    expect(tSpy.mock.calls.length).toBe(afterFirst * 2);
  });

  it('the rendered i18n keys exist in the real catalog (no untracked-key fallback)', () => {
    const view = createActionBarView(descriptor(slot(0, { attack: true })), {
      ...fakeDeps(),
      t: realT,
    });
    const expected = realT('abilityUi.actionBar.slotAria', {
      slot: '1',
      ability: realT('abilityUi.actionBar.attackName'),
    });
    expect(view.tick(world()).slots[0].ariaLabel).toBe(expected);
    expect(view.tick(world()).slots[0].ariaLabel).not.toContain('abilityUi.actionBar');
  });

  it('the proc aria description key exists in the real catalog and announces the ready state', () => {
    const view = createActionBarView(
      descriptor(slot(0, { ability: ability('arcane_missiles', { cost: 105 }) })),
      { ...fakeDeps(), t: realT },
    );
    const procSlot = view.tick(world({ auras: [{ kind: 'arcane_charge', value: 4, stacks: 4 }] }))
      .slots[0];
    // The proc state keeps the stable slot label and announces readiness via
    // the aria-description channel (the shared glossary term), so the label
    // itself never churns mid-combat.
    expect(procSlot.ariaLabel).toBe(
      realT('abilityUi.actionBar.slotAria', {
        slot: '1',
        ability: 'ability:arcane_missiles',
      }),
    );
    expect(procSlot.ariaDescription).toBe(realT('guide.glossary.procTerm'));
    expect(procSlot.ariaDescription).not.toContain('guide.glossary');
  });
});

describe('actionBarView: same input, same output + the many-spells flag', () => {
  it('two ticks with the same world produce deeply-equal state', () => {
    const view = createActionBarView(
      descriptor(slot(0, { attack: true }), slot(1, { ability: ability('fireball') })),
      fakeDeps(),
    );
    const a = view.tick(world({ cooldowns: new Map([['fireball', 2]]) }));
    const snapshot = structuredClone(a);
    const b = view.tick(world({ cooldowns: new Map([['fireball', 2]]) }));
    expect(b).toEqual(snapshot);
  });

  it('many-spells turns on past the threshold of bound slots', () => {
    const bound = (n: number) =>
      descriptor(
        slot(0, { attack: true }),
        ...Array.from({ length: n }, (_, i) => slot(i + 1, { ability: ability(`a${i}`) })),
      );
    expect(createActionBarView(bound(10), fakeDeps()).tick(world()).manySpells).toBe(false);
    expect(createActionBarView(bound(11), fakeDeps()).tick(world()).manySpells).toBe(true);
  });

  it('many-spells counts RAW assigned slots, even unresolvable ones (byte-faithful)', () => {
    // 10 resolved abilities + 1 assigned-but-unresolvable slot (renders empty) ==
    // 11 raw assignments, matching the former hotbarActions.filter(a => a !== null).
    const desc = descriptor(
      slot(0, { attack: true }),
      ...Array.from({ length: 10 }, (_, i) => slot(i + 1, { ability: ability(`a${i}`) })),
      slot(11, { hasAction: true }),
    );
    const state = createActionBarView(desc, fakeDeps()).tick(world());
    expect(state.manySpells).toBe(true);
    expect(state.slots[11].kind).toBe('empty'); // it still RENDERS empty
  });
});

describe('actionBarView: allocation-light (the canonical reused-reference proxy)', () => {
  it('returns the SAME state object, slots array, and slot objects across ticks', () => {
    const view = createActionBarView(
      descriptor(
        slot(0, { attack: true }),
        slot(1, { ability: ability('fireball', { cooldown: 6 }) }),
        slot(2, { item: item('potion') }),
        slot(3, {}),
      ),
      fakeDeps(),
    );
    // The container (the ActionBarState) and its slots array stay identical, and
    // every slot object stays identical, even as the cooldown counts down each tick.
    let frame = 0;
    const tickFrame = () => {
      frame += 1;
      return view.tick(world({ cooldowns: new Map([['fireball', 6 - frame * 0.1]]) }));
    };
    expect(() => assertAllocationStable(tickFrame)).not.toThrow();
    expect(() => assertAllocationStable(() => tickFrame().slots)).not.toThrow();
  });
});

describe('actionBarView: instance-parameterized + parity', () => {
  it('a second descriptor yields an INDEPENDENT view (no shared global state)', () => {
    const a = createActionBarView(descriptor(slot(0, { attack: true })), fakeDeps());
    const b = createActionBarView(
      descriptor(slot(1, { ability: ability('fireball') })),
      fakeDeps(),
    );
    const sa = a.tick(world());
    const sb = b.tick(world());
    expect(sa).not.toBe(sb);
    expect(sa.slots).not.toBe(sb.slots);
    expect(sa.slots[0].kind).toBe('attack');
    expect(sb.slots[0].kind).toBe('ability');
    // Mutating one view's frame does not disturb the other's reused state.
    a.tick(world({ autoAttack: true }));
    expect(b.tick(world()).slots[0].kind).toBe('ability');
  });

  it('a Sim-shaped and a ClientWorld-mirror-shaped world give identical output', () => {
    const desc = descriptor(
      slot(0, { attack: true }),
      slot(1, {
        ability: ability('fireball', { cooldown: 6, requiresTarget: true, range: 5, cost: 30 }),
      }),
      slot(2, { item: item('potion', 'potion') }),
    );
    // Sim builds cooldowns directly as a Map and inventory as InvSlot objects, and
    // materializes potionCdRemaining per tick from potionCooldownUntil.
    const simWorld = world({
      resource: 50,
      cooldowns: new Map([['fireball', 3]]),
      potionCdRemaining: 42,
      targetPos: { x: 1, y: 1, z: 1 },
      inventory: [{ itemId: 'potion', count: 2 }],
    });
    // ClientWorld mirrors a snapshot: cooldowns rebuilt from Object.entries of the
    // wire `cds` blob, inventory rebuilt from the snapshot `inv` array, and
    // potionCdRemaining decoded from the wire `pcd` scalar (online.ts).
    const clientWorld = world({
      resource: 50,
      cooldowns: new Map(Object.entries({ fireball: 3 }).map(([k, v]) => [k, Number(v)])),
      potionCdRemaining: Number('42'),
      targetPos: { x: 1, y: 1, z: 1 },
      inventory: [...[{ itemId: 'potion', count: 2 }]],
    });
    const simState = structuredClone(createActionBarView(desc, fakeDeps()).tick(simWorld));
    const clientState = structuredClone(createActionBarView(desc, fakeDeps()).tick(clientWorld));
    expect(clientState).toEqual(simState);
  });
});

// A druid pressing a heal or a nuke from a shapeshift leaves the form and casts
// it, billed against the PARKED mana pool rather than the rage or energy bar the
// button sits over (src/sim/combat/form_auto_unshift.ts). The bar has to weigh
// the same pool the cast gate weighs, or a slot paints dead while the press
// behind it works.
describe('actionBarView: an auto-unshifting cast is affordable against parked mana', () => {
  const bear: ActionBarAuraInput[] = [{ kind: 'form_bear' as AuraKind }];
  const wildmend = (): ActionBarAbility => ({ def: ABILITIES.healing_touch, cost: 110 });

  function usableInBear(opts: { resource: number; savedMana: number }): boolean {
    return createActionBarView(descriptor(slot(0, { ability: wildmend() })), fakeDeps()).tick(
      world({ auras: bear, resourceType: 'rage', ...opts }),
    ).slots[0].usable;
  }

  it('reads the parked pool, not the rage bar, for a spell that unshifts', () => {
    // Empty rage bar, full parked pool: the cast goes through, so the slot lives.
    expect(usableInBear({ resource: 0, savedMana: 500 })).toBe(true);
    // Full rage bar, empty parked pool: rage cannot pay for a mana spell.
    expect(usableInBear({ resource: 100, savedMana: 5 })).toBe(false);
  });

  it('leaves a form ability reading the live form bar', () => {
    // Maul is bear-locked: it never unshifts, so it spends rage as it always did
    // and the parked pool must not rescue it.
    const maulSlot = () =>
      createActionBarView(
        descriptor(slot(0, { ability: { def: ABILITIES.maul, cost: 15 } })),
        fakeDeps(),
      );
    expect(
      maulSlot().tick(world({ auras: bear, resourceType: 'rage', resource: 30, savedMana: 0 }))
        .slots[0].usable,
    ).toBe(true);
    expect(
      maulSlot().tick(world({ auras: bear, resourceType: 'rage', resource: 5, savedMana: 500 }))
        .slots[0].usable,
    ).toBe(false);
  });

  it('ignores the parked pool entirely once out of form', () => {
    // The unshifted caster is the common path: a stale savedMana on the mirror
    // must never pay for a spell the live mana bar cannot afford.
    expect(
      createActionBarView(descriptor(slot(0, { ability: wildmend() })), fakeDeps()).tick(
        world({ auras: [], resourceType: 'mana', resource: 5, savedMana: 500 }),
      ).slots[0].usable,
    ).toBe(false);
  });
});

describe('actionBarView: watched proc glow from the Auras panel', () => {
  // The Auras panel's Hotbar Glow channel (src/ui/proc_ready_glow_core.ts) hands
  // the bar a set of ability ids to light; the view ORs it in after every
  // authored predicate, so it can only ever ADD a glow.
  it('lights the button a watched proc names, and no other', () => {
    const view = createActionBarView(
      descriptor(
        slot(0, { ability: ability('stormstrike') }),
        slot(1, { ability: ability('earth_shock') }),
      ),
      { ...fakeDeps(), watchedGlowAbilityIds: () => new Set(['stormstrike']) },
    );
    const slots = view.tick(world()).slots;
    expect(slots[0].procGlow).toBe(true);
    expect(slots[1].procGlow).toBe(false);
  });

  it('is additive only: an authored glow survives an empty set, and no dep at all', () => {
    // Divine Ascension at full devotion is an AUTHORED glow (the paladin
    // predicate in the view), so it stays lit whether the Auras panel contributes
    // nothing this frame or the host never wired the dep.
    const ready = world({
      paladinSpec: 'retribution',
      paladinDevotion: { value: 20, ascensionCharges: 0, ascensionRemaining: 0 },
    });
    const withEmptySet = createActionBarView(
      descriptor(slot(0, { ability: ability('divine_ascension') })),
      { ...fakeDeps(), watchedGlowAbilityIds: () => new Set() },
    );
    expect(withEmptySet.tick(ready).slots[0].procGlow).toBe(true);
    const withoutDep = createActionBarView(
      descriptor(slot(0, { ability: ability('divine_ascension') })),
      fakeDeps(),
    );
    expect(withoutDep.tick(ready).slots[0].procGlow).toBe(true);
  });

  it('follows the set frame by frame, so the glow drops when the aura does', () => {
    let lit: ReadonlySet<string> = new Set(['stormstrike']);
    const view = createActionBarView(descriptor(slot(0, { ability: ability('stormstrike') })), {
      ...fakeDeps(),
      watchedGlowAbilityIds: () => lit,
    });
    expect(view.tick(world()).slots[0].procGlow).toBe(true);
    lit = new Set();
    expect(view.tick(world()).slots[0].procGlow).toBe(false);
  });
});

describe("actionBarView: Nature's Boon is form-scoped in every highlight", () => {
  // Regression (v0.44 feral pass): the rim asked naturesBoonFormAllows but the
  // generic `empowered` highlight did not, so a Cat Form druid holding an armed
  // window saw Oakhide lit as a free cast that combat/empower_next.ts then
  // refused. Both flags must answer the same question, in both forms, or the bar
  // promises something the sim will not honour.
  const boonAura = {
    id: 'natures_boon',
    kind: 'next_cast_free',
    empowerAbilities: ['rejuvenation', 'barkskin'],
  } as const;
  const oakhide = () => slot(4, { ability: ability('barkskin', { cost: 120 }) });
  const wildbloom = () => slot(5, { ability: ability('rejuvenation', { cost: 100 }) });

  it('refuses both highlights on the bear-only member out of Bruin Form', () => {
    const view = createActionBarView(descriptor(oakhide(), wildbloom()), fakeDeps());
    const slots = view.tick(world({ auras: [{ ...boonAura }, { kind: 'form_cat' }] })).slots;
    // Oakhide: dark on BOTH flags, because the window will not pay for it here.
    expect(slots[0].naturesBoonGlow).toBe(false);
    expect(slots[0].empowered).toBe(false);
    // Sporemending is not bear-scoped, so the same window still lights it in Cat
    // Form. Without this arm the test would pass on a gate that darkens the
    // whole window rather than just its bear-only member.
    expect(slots[1].naturesBoonGlow).toBe(true);
    expect(slots[1].empowered).toBe(true);
  });

  it('lights both highlights on the bear-only member in Bruin Form', () => {
    const view = createActionBarView(descriptor(oakhide(), wildbloom()), fakeDeps());
    const slots = view.tick(world({ auras: [{ ...boonAura }, { kind: 'form_bear' }] })).slots;
    expect(slots[0].naturesBoonGlow).toBe(true);
    expect(slots[0].empowered).toBe(true);
    expect(slots[1].naturesBoonGlow).toBe(true);
    expect(slots[1].empowered).toBe(true);
  });

  it('leaves an unrelated empower aura alone', () => {
    // The fix is keyed on the Nature's Boon aura id, so an ordinary scoped
    // empower aura over the same ability still empowers in any form.
    const view = createActionBarView(descriptor(oakhide()), fakeDeps());
    const slots = view.tick(
      world({
        auras: [
          { id: 'clearcasting', kind: 'next_cast_free', empowerAbilities: ['barkskin'] },
          { kind: 'form_cat' },
        ],
      }),
    ).slots;
    expect(slots[0].empowered).toBe(true);
    expect(slots[0].naturesBoonGlow).toBe(false);
  });
});

// Summon Mount's slot icon follows the rider's look: the HUD hands the
// look-carrying key in on the shared world input (action_bar_world_input.ts),
// so a skin change moves the key and the painter repaints by itself.
describe('actionBarView: Summon Mount icon', () => {
  it('uses the world input look key for the Summon Mount slot only', () => {
    const view = createActionBarView(
      descriptor(
        slot(1, { ability: ability(MOUNT_SPELL_ID, { offGcd: true, cooldown: 0 }) }),
        slot(2, { ability: ability('fireball') }),
      ),
      fakeDeps(),
    );
    const w = { ...world(), mountSpellIconKey: 'mountspell:rickshaw_mount' };
    expect(view.tick(w).slots.map((s) => s.iconKey)).toEqual([
      'mountspell:rickshaw_mount',
      'ability:fireball',
    ]);
    // Before Riding is learned there is no look key: the plain ability icon.
    expect(view.tick(world()).slots[0].iconKey).toBe(`ability:${MOUNT_SPELL_ID}`);
  });
});
