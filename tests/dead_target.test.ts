// Tests for src/sim/dead_target.ts: which DEAD entities stay selectable. Covers the
// pure predicate directly, plus an integration check that Targeting.targetEntity lets
// a player select their OWN dead pet and dead players while still rejecting other
// corpses that are neither lootable nor owned.

import { describe, expect, it, vi } from 'vitest';
import { ClientWorld } from '../src/net/online';
import { deadTargetSelectable } from '../src/sim/dead_target';
import type { SimContext } from '../src/sim/sim_context';
import { Targeting } from '../src/sim/targeting';
import type { Entity } from '../src/sim/types';
import {
  UNMAPPED_FAMILY,
  UNMAPPED_FAMILY_2,
  withRetaggedTemplates,
} from './helpers/unmapped_family';

function ent(partial: Partial<Entity> & { id: number }): Entity {
  return {
    kind: 'mob',
    dead: false,
    hostile: true,
    ownerId: null,
    lootable: false,
    pos: { x: 0, y: 0, z: 0 },
    facing: 0,
    targetId: null,
    autoAttack: false,
    followTargetId: null,
    aggroTargetId: null,
    ...partial,
  } as unknown as Entity;
}

describe('deadTargetSelectable', () => {
  it('allows a lootable corpse inside an active corpse window', () => {
    expect(
      deadTargetSelectable(ent({ id: 10, dead: true, corpseTimer: 12, lootable: true }), 1),
    ).toBe(true);
  });

  it('rejects a decayed corpse even if stale lootability is still set', () => {
    expect(
      deadTargetSelectable(ent({ id: 10, dead: true, corpseTimer: 0, lootable: true }), 1),
    ).toBe(false);
  });

  it("allows the viewer's own pet", () => {
    const pet = ent({ id: 20, dead: true, ownerId: 1, hostile: false });
    expect(deadTargetSelectable(pet, 1)).toBe(true);
  });

  it("rejects another player's pet", () => {
    const pet = ent({ id: 20, dead: true, ownerId: 2, hostile: false });
    expect(deadTargetSelectable(pet, 1)).toBe(false);
  });

  it('rejects an unlootable, unowned corpse', () => {
    expect(deadTargetSelectable(ent({ id: 10, dead: true }), 1)).toBe(false);
  });

  it('allows a dead player corpse so allies can target it for resurrection', () => {
    expect(deadTargetSelectable(ent({ id: 5, kind: 'player', dead: true }), 1)).toBe(true);
  });
});

describe('Targeting.targetEntity with a dead pet', () => {
  function makeCtx() {
    const entities = new Map<number, Entity>();
    const stopFollow = vi.fn();
    const ctx = {
      entities,
      resolve: (pid?: number) => {
        const e = entities.get(pid as number);
        return e ? { e, meta: { entityId: pid as number } } : null;
      },
      stopFollow,
      isHostileTo: (_a: Entity, b: Entity) => b.kind === 'mob' && b.hostile === true,
      partyOf: () => null,
      // Read by corpseInteractionAvailability's locked-helper bar.
      players: new Map(),
      instances: [],
      lockoutNowMs: () => 0,
    } as unknown as SimContext;
    return { ctx, entities };
  }

  it("selects the player's own dead pet so the pet menu stays reachable", () => {
    const { ctx, entities } = makeCtx();
    const player = ent({ id: 1, kind: 'player', dead: false, hostile: false });
    const pet = ent({ id: 20, kind: 'mob', dead: true, ownerId: 1, hostile: false });
    entities.set(1, player);
    entities.set(20, pet);
    const targeting = new Targeting(ctx);

    targeting.targetEntity(20, 1);

    expect(player.targetId).toBe(20);
    // a non-hostile dead pet must not flip on auto-attack
    expect(player.autoAttack).toBe(false);
  });

  it("does not select another player's dead pet", () => {
    const { ctx, entities } = makeCtx();
    const player = ent({ id: 1, kind: 'player', dead: false, hostile: false });
    const otherPet = ent({ id: 21, kind: 'mob', dead: true, ownerId: 2, hostile: false });
    entities.set(1, player);
    entities.set(21, otherPet);
    const targeting = new Targeting(ctx);

    targeting.targetEntity(21, 1);

    expect(player.targetId).toBeNull();
  });

  it('does not select a lootable corpse when the viewer has no loot or harvest rights', () => {
    const { ctx, entities } = makeCtx();
    const player = ent({ id: 1, kind: 'player', dead: false, hostile: false });
    const corpse = ent({
      id: 30,
      kind: 'mob',
      templateId: 'kobold_miner',
      dead: true,
      corpseTimer: 12,
      lootable: true,
      tappedById: 2,
      lootFfaTimer: 30,
      loot: { copper: 0, items: [{ itemId: 'worn_sword', count: 1 }] },
      harvestClaimedBy: 2,
    });
    entities.set(1, player);
    entities.set(30, corpse);
    const targeting = new Targeting(ctx);

    targeting.targetEntity(30, 1);

    expect(player.targetId).toBeNull();
  });

  it('stops selecting a stranger-tapped corpse whose every family is unmapped (#2513)', () => {
    // The one derived behavior change #2513 has outside the harvest itself:
    // Targeting gates a lootable corpse on corpseInteractionAvailability, whose
    // `harvestable` term now reads mapped families. A corpse tapped by someone
    // else and carrying only unmapped families is selectable purely because
    // the harvest half said yes, and that harvest can no longer happen, so
    // there is nothing left to select it for. The claim is deliberately
    // UNSPENT here, which is what made it selectable before. fen_troll (claw,
    // tusk) was the shipped fixture; both are mapped now (#2905), and Phase
    // 11m mapped gills and horn after them, so this retags two real,
    // otherwise-untagged templates with the synthetic never-mapped families
    // (tests/helpers/unmapped_family.ts) for the duration of the case,
    // restored in a finally: warlock_imp all-unmapped, warlock_voidwalker
    // mixed.
    const retags = {
      warlock_imp: [UNMAPPED_FAMILY, UNMAPPED_FAMILY_2],
      warlock_voidwalker: ['hide', UNMAPPED_FAMILY],
    };
    withRetaggedTemplates(retags, () => {
      const { ctx, entities } = makeCtx();
      const player = ent({ id: 1, kind: 'player', dead: false, hostile: false });
      // A FACTORY, not one spread object: sharing it would alias `loot` (and its
      // slot array) across both corpses, so a future assertion that touched loot
      // would silently be reading the other fixture.
      const stranger = () => ({
        kind: 'mob' as const,
        dead: true,
        corpseTimer: 12,
        lootable: true,
        tappedById: 2,
        lootFfaTimer: 30,
        loot: { copper: 0, items: [{ itemId: 'worn_sword', count: 1 }] },
        harvestClaimedBy: null,
      });
      const troll = ent({ id: 32, templateId: 'warlock_imp', ...stranger() });
      // The discriminator: the mixed fixture carries an unmapped family beside
      // a mapped one, so its harvest half still says yes and its corpse is
      // still selectable. It is the yield table talking, not the tag count:
      // both fixtures carry exactly two tags.
      const boar = ent({ id: 33, templateId: 'warlock_voidwalker', ...stranger() });
      // ...and on real content, where every shipped tag maps since Phase 11m,
      // sethrael_palecoil (the old mixed exemplar) is selectable for the same
      // reason.
      const palecoil = ent({ id: 34, templateId: 'sethrael_palecoil', ...stranger() });
      entities.set(1, player);
      entities.set(32, troll);
      entities.set(33, boar);
      entities.set(34, palecoil);
      const targeting = new Targeting(ctx);

      targeting.targetEntity(32, 1);
      expect(player.targetId).toBeNull();

      targeting.targetEntity(33, 1);
      expect(player.targetId).toBe(33);

      targeting.targetEntity(34, 1);
      expect(player.targetId).toBe(34);
    });
  });

  it('selects a lootable corpse when the viewer owns the shared loot rights', () => {
    const { ctx, entities } = makeCtx();
    const player = ent({ id: 1, kind: 'player', dead: false, hostile: false });
    const corpse = ent({
      id: 31,
      kind: 'mob',
      templateId: 'kobold_miner',
      dead: true,
      corpseTimer: 12,
      lootable: true,
      tappedById: 1,
      lootFfaTimer: 30,
      loot: { copper: 0, items: [{ itemId: 'worn_sword', count: 1 }] },
      harvestClaimedBy: 2,
    });
    entities.set(1, player);
    entities.set(31, corpse);
    const targeting = new Targeting(ctx);

    targeting.targetEntity(31, 1);

    expect(player.targetId).toBe(31);
  });
});

describe('ClientWorld.targetEntity with a dead player', () => {
  it('mirrors the dead-player selection optimistically before the server reply', () => {
    const viewer = ent({ id: 1, kind: 'player', dead: false, hostile: false });
    const fallen = ent({ id: 5, kind: 'player', dead: true, hostile: false });
    // Kept bespoke on purpose (issue #2088): a hand-picked field subset plus a
    // `cmd` spy. tests/helpers/bare_client.ts bareClient() is the default for
    // a new suite that just needs a bare ClientWorld.
    const client = Object.create(ClientWorld.prototype) as {
      playerId: number;
      entities: Map<number, Entity>;
      targetEntity(id: number | null): void;
      cmd: ReturnType<typeof vi.fn>;
    };
    Object.assign(client, {
      playerId: viewer.id,
      entities: new Map([
        [viewer.id, viewer],
        [fallen.id, fallen],
      ]),
      // The 'target' command draws its seq from the input seq counter
      // (src/net/target_echo.ts), so the fixture carries the counter's default.
      inputSeq: 0,
      cmd: vi.fn(),
    });

    client.targetEntity(fallen.id);

    expect(viewer.targetId).toBe(fallen.id);
    expect(client.cmd).toHaveBeenCalledWith({ cmd: 'target', id: fallen.id, seq: 1 });
  });
});
