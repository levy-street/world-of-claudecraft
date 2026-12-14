import { afterEach, describe, expect, it } from 'vitest';
import {
  decideGatherNodeAction,
  handleGatherNodeInteract,
  resetGatherEffectConfirmLatch,
} from '../src/game/gather_node_interact';
import { materialOfNode } from '../src/sim/professions/gathering';
import { Sim } from '../src/sim/sim';
import { GATHER_CAST_ID, INTERACT_RANGE } from '../src/sim/types';
import { placeAtHarvestSpot, siteNodeId, standSiteNode } from './helpers/harvest_spot';

describe('decideGatherNodeAction', () => {
  const nodePos = { x: 100, z: 200 };

  it('reports too_far past INTERACT_RANGE', () => {
    const playerPos = { x: 100, y: 0, z: 200 + INTERACT_RANGE + 2 };
    expect(decideGatherNodeAction(playerPos, nodePos, true)).toBe('too_far');
  });

  it("reports not_ready when in range but the caller's readiness read is false", () => {
    const playerPos = { x: 100, y: 0, z: 200 + 1 };
    expect(decideGatherNodeAction(playerPos, nodePos, false)).toBe('not_ready');
  });

  it('reports harvest when in range and ready', () => {
    const playerPos = { x: 100, y: 0, z: 200 + 1 };
    expect(decideGatherNodeAction(playerPos, nodePos, true)).toBe('harvest');
  });

  it('is inclusive right at the INTERACT_RANGE boundary', () => {
    const playerPos = { x: 100, y: 0, z: 200 + INTERACT_RANGE };
    expect(decideGatherNodeAction(playerPos, nodePos, true)).toBe('harvest');
  });

  // The tool-tier access gate, mirroring the sim's own harvestNode
  // deny order (range, then tool tier, then readiness).
  describe('tool_tier verdict', () => {
    const inRange = { x: 100, y: 0, z: 200 + 1 };
    const unmet = { nodeTier: 2, viewerToolTier: 1 };
    const met = { nodeTier: 2, viewerToolTier: 2 };

    it('an in-range locked node reports tool_tier even when it is also not ready', () => {
      // Readiness false AND tier unmet: the tool gate sits between range and
      // readiness, so the lock wins (a locked node reads locked, never
      // "not respawned").
      expect(decideGatherNodeAction(inRange, nodePos, false, unmet)).toBe('tool_tier');
      expect(decideGatherNodeAction(inRange, nodePos, true, unmet)).toBe('tool_tier');
    });

    it('too_far still wins over the tool gate out of range', () => {
      const far = { x: 100, y: 0, z: 200 + INTERACT_RANGE + 2 };
      expect(decideGatherNodeAction(far, nodePos, true, unmet)).toBe('too_far');
    });

    it('a met gate falls through to the readiness arms unchanged', () => {
      expect(decideGatherNodeAction(inRange, nodePos, false, met)).toBe('not_ready');
      expect(decideGatherNodeAction(inRange, nodePos, true, met)).toBe('harvest');
    });

    it('no toolGate keeps the legacy tier-agnostic decision', () => {
      expect(decideGatherNodeAction(inRange, nodePos, false)).toBe('not_ready');
      expect(decideGatherNodeAction(inRange, nodePos, true)).toBe('harvest');
    });
  });
});

describe('handleGatherNodeInteract', () => {
  const nodePos = { x: 0, z: 0 };
  const tooFarText = 'too far';
  const notReadyText = 'not ready';

  function fakeWorld(ready: boolean) {
    const calls: string[] = [];
    return {
      world: {
        nodeHarvestableByMe: (_nodeId: string) => ready,
        harvestNode: (nodeId: string) => {
          calls.push(nodeId);
          return true;
        },
      },
      calls,
    };
  }

  function fakeHud() {
    const errors: string[] = [];
    return { hud: { showError: (text: string) => errors.push(text) }, errors };
  }

  it('sends harvestNode and shows no error when in range and ready', () => {
    const { world, calls } = fakeWorld(true);
    const { hud, errors } = fakeHud();
    expect(
      handleGatherNodeInteract(
        world,
        hud,
        { x: 0, y: 0, z: 0 },
        'node_a',
        nodePos,
        tooFarText,
        notReadyText,
      ),
    ).toBe(true);
    expect(calls).toEqual(['node_a']);
    expect(errors).toEqual([]);
  });

  it('shows the too-far error and never calls harvestNode when out of range', () => {
    const { world, calls } = fakeWorld(true);
    const { hud, errors } = fakeHud();
    expect(
      handleGatherNodeInteract(
        world,
        hud,
        { x: 0, y: 0, z: INTERACT_RANGE + 5 },
        'node_a',
        nodePos,
        tooFarText,
        notReadyText,
      ),
    ).toBe(false);
    expect(calls).toEqual([]);
    expect(errors).toEqual([tooFarText]);
  });

  it('shows the not-ready error and never calls harvestNode when on cooldown', () => {
    const { world, calls } = fakeWorld(false);
    const { hud, errors } = fakeHud();
    expect(
      handleGatherNodeInteract(
        world,
        hud,
        { x: 0, y: 0, z: 0 },
        'node_a',
        nodePos,
        tooFarText,
        notReadyText,
      ),
    ).toBe(false);
    expect(calls).toEqual([]);
    expect(errors).toEqual([notReadyText]);
  });

  it('shows the pre-resolved unmet line and never sends harvestNode on a locked node', () => {
    // ready=false too: the lock must win over the not-ready feedback, exactly
    // like the sim's own deny order.
    const { world, calls } = fakeWorld(false);
    const { hud, errors } = fakeHud();
    expect(
      handleGatherNodeInteract(
        world,
        hud,
        { x: 0, y: 0, z: 0 },
        'node_a',
        nodePos,
        tooFarText,
        notReadyText,
        {
          nodeTier: 2,
          viewerToolTier: 1,
          unmetText: 'needs a tier 2 pick',
        },
      ),
    ).toBe(false);
    expect(calls).toEqual([]);
    // The caller-resolved localized line surfaces verbatim (tier + profession
    // were baked in by gatherNodeToolGateFor), and it wins over not-ready.
    expect(errors).toEqual(['needs a tier 2 pick']);
  });

  it('a met toolGate leaves the harvest path untouched', () => {
    const { world, calls } = fakeWorld(true);
    const { hud, errors } = fakeHud();
    expect(
      handleGatherNodeInteract(
        world,
        hud,
        { x: 0, y: 0, z: 0 },
        'node_a',
        nodePos,
        tooFarText,
        notReadyText,
        {
          nodeTier: 2,
          viewerToolTier: 3,
          unmetText: 'needs a tier 2 pick',
        },
      ),
    ).toBe(true);
    expect(calls).toEqual(['node_a']);
    expect(errors).toEqual([]);
  });

  it('returns the authoritative harvest result', async () => {
    const calls: string[] = [];
    const world = {
      nodeHarvestableByMe: () => true,
      harvestNode: async (nodeId: string) => {
        calls.push(nodeId);
        return false;
      },
    };
    const { hud, errors } = fakeHud();

    await expect(
      handleGatherNodeInteract(
        world,
        hud,
        { x: 0, y: 0, z: 0 },
        'node_a',
        nodePos,
        tooFarText,
        notReadyText,
      ),
    ).resolves.toBe(false);
    expect(calls).toEqual(['node_a']);
    expect(errors).toEqual([]);
  });

  describe('the R40 effect-confirm gate', () => {
    // A case that abandons an open ask (never calls proceed) must not leak
    // its latch into the next case; a live dismissal always answers.
    afterEach(() => resetGatherEffectConfirmLatch());

    function confirmWorld() {
      const calls: { nodeId: string; confirm: boolean | undefined }[] = [];
      return {
        world: {
          nodeHarvestableByMe: () => true,
          harvestNode: (nodeId: string, confirmEffectUse?: boolean) => {
            calls.push({ nodeId, confirm: confirmEffectUse });
            return true;
          },
        },
        calls,
      };
    }

    it('defers to the dialog and sends with the answer; either answer harvests', () => {
      for (const answer of [true, false]) {
        const { world, calls } = confirmWorld();
        const { hud, errors } = fakeHud();
        let asked: { effectId: string; charges: number } | null = null;
        const gate = {
          needed: () => ({ effectId: 'artisans_eye', charges: 3 }),
          ask: (
            prompt: { effectId: string; charges: number },
            proceed: (confirmed: boolean) => void,
          ) => {
            asked = prompt;
            proceed(answer);
          },
        };
        expect(
          handleGatherNodeInteract(
            world,
            hud,
            { x: 0, y: 0, z: 0 },
            'node_a',
            nodePos,
            tooFarText,
            notReadyText,
            undefined,
            gate,
          ),
        ).toBe(true);
        expect(asked).toEqual({ effectId: 'artisans_eye', charges: 3 });
        expect(calls).toEqual([{ nodeId: 'node_a', confirm: answer }]);
        expect(errors).toEqual([]);
      }
    });

    it('a repeat press while the ask is open is swallowed: no re-ask, no self-decline', () => {
      // The phase 14 QA finding: the confirm family's replacement contract
      // answers the OPEN dialog's no-choice callback first, so a re-ask on
      // a second interact press would self-decline the pending question,
      // start the cast unconfirmed, and land the player's real answer on
      // the busy gate. The latch swallows the repeat press instead.
      const { world, calls } = confirmWorld();
      const { hud, errors } = fakeHud();
      let asks = 0;
      const pending: { proceed?: (confirmed: boolean) => void } = {};
      const gate = {
        needed: () => ({ effectId: 'artisans_eye', charges: 3 }),
        ask: (
          _prompt: { effectId: string; charges: number },
          proceed: (confirmed: boolean) => void,
        ) => {
          asks++;
          pending.proceed = proceed;
        },
      };
      const press = () =>
        handleGatherNodeInteract(
          world,
          hud,
          { x: 0, y: 0, z: 0 },
          'node_a',
          nodePos,
          tooFarText,
          notReadyText,
          undefined,
          gate,
        );
      expect(press()).toBe(true);
      expect(asks).toBe(1);
      // Repeat presses with the dialog open: swallowed whole, still a
      // successful interaction (the dialog IS the live interaction).
      expect(press()).toBe(true);
      expect(press()).toBe(true);
      expect(asks).toBe(1);
      expect(calls).toEqual([]);
      // The answer clears the latch: the harvest sends exactly once, and a
      // NEW press may ask again.
      pending.proceed?.(true);
      expect(calls).toEqual([{ nodeId: 'node_a', confirm: true }]);
      expect(press()).toBe(true);
      expect(asks).toBe(2);
      expect(errors).toEqual([]);
    });

    it('a null needed answer sends the plain pre-flow command, no dialog', () => {
      const { world, calls } = confirmWorld();
      const { hud } = fakeHud();
      let asks = 0;
      const gate = {
        needed: () => null,
        ask: () => {
          asks++;
        },
      };
      handleGatherNodeInteract(
        world,
        hud,
        { x: 0, y: 0, z: 0 },
        'node_a',
        nodePos,
        tooFarText,
        notReadyText,
        undefined,
        gate,
      );
      expect(asks).toBe(0);
      expect(calls).toEqual([{ nodeId: 'node_a', confirm: undefined }]);
    });

    it('a denied verdict never opens the dialog (the ask sits after every deny arm)', () => {
      const { world, calls } = confirmWorld();
      const { hud, errors } = fakeHud();
      let consulted = 0;
      const gate = {
        needed: () => {
          consulted++;
          return { effectId: 'artisans_eye', charges: 3 };
        },
        ask: () => {
          throw new Error('a denied harvest must not ask');
        },
      };
      expect(
        handleGatherNodeInteract(
          world,
          hud,
          { x: 0, y: 0, z: 0 },
          'node_a',
          { x: 99, z: 99 },
          tooFarText,
          notReadyText,
          undefined,
          gate,
        ),
      ).toBe(false);
      expect(consulted).toBe(0);
      expect(calls).toEqual([]);
      expect(errors).toEqual([tooFarText]);
    });
  });
});

// The sim command behind the interact helper starts a gather CAST
// and still returns true (starting the cast IS the successful interaction for
// the #1982 autorun-stop contract the helper relies on). The pure decision
// helpers above are cast-agnostic by design; this arm pins the seam they sit
// on against the real Sim.
describe('the real harvestNode behind the helper (cast start)', () => {
  it('a successful interact starts the gather cast and returns true before any grant', () => {
    const sim = new Sim({ seed: 42, playerClass: 'warrior', noPlayer: true });
    const pid = sim.addPlayer('warrior', 'Interactor');
    // #2343: bare hands never gather, so the fixture carries the tier-1 pick
    // (addItem draws no rng).
    sim.addItem('copper_mining_pick', 1, pid);
    // An Eastbrook vein site stood as a grade-1 copper vein (a site node's tier
    // is its grade), with the player placed where it stands now.
    const node = standSiteNode(sim, siteNodeId('ore', 'eastbrook_vale'), 1);
    expect(node.tier).toBe(1);
    placeAtHarvestSpot(sim, pid, node.id);
    const p = sim.entities.get(pid);
    if (!p) throw new Error('missing entity');
    expect(sim.harvestNode(node.id, undefined, pid)).toBe(true);
    expect(p.castingAbility).toBe(GATHER_CAST_ID);
    // Band 0, tier-1 node: a tier-1 pick at a tier-1 node still casts the
    // 2.5s base (only a tool tier ABOVE the node shortens it).
    expect(p.castTotal).toBe(2.5);
    // The grant has NOT landed yet: it belongs to cast completion.
    expect(materialOfNode(node).itemId).toBe('copper_ore');
    expect(sim.countItem(materialOfNode(node).itemId, pid)).toBe(0);
  });
});
