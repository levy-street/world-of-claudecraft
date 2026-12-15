import { describe, expect, it } from 'vitest';
import { ENCHANTS } from '../src/sim/content/enchants';
import { CRAFT_RING, GATHERING_PROFESSIONS } from '../src/sim/content/professions';
import { ALL_RECIPES } from '../src/sim/content/recipes';
import { devProfessions } from '../src/sim/dev/profession_dev';
import { Sim } from '../src/sim/sim';
import { EMPTY_TEST_WORLD } from './sim_shared';

function makeSim(devCommands = true): Sim {
  return new Sim({
    seed: 42,
    playerClass: 'warrior',
    autoEquip: true,
    devCommands,
    world: EMPTY_TEST_WORLD,
  });
}

function meta(sim: Sim) {
  const found = sim.meta(sim.playerId);
  if (!found) throw new Error('no player meta');
  return found;
}

/** Every profession skill, after the tick that lands queued gathering grants. */
function skills(sim: Sim): Record<string, number> {
  sim.tick();
  return { ...meta(sim).gatheringProficiency, ...meta(sim).craftSkills };
}

function errors(sim: Sim): string[] {
  return sim.drainEvents().flatMap((ev) => (ev.type === 'error' ? [ev.text] : []));
}

describe('/dev profession', () => {
  it('covers every craft and gathering profession at its content cap', () => {
    expect(devProfessions()).toHaveLength(15);
    expect(new Set(devProfessions().map(({ id }) => id))).toEqual(
      new Set([...Object.keys(GATHERING_PROFESSIONS), ...CRAFT_RING.map(({ id }) => id)]),
    );
  });

  it('sets a craft and a gathering skill exactly, up and back down, leaving the rest alone', () => {
    const sim = makeSim();
    const before = skills(sim);
    sim.chat('/dev profession armorcrafting 90');
    sim.chat('/dev profession mining 77');
    expect(skills(sim)).toEqual({ ...before, armorcrafting: 90, mining: 77 });
    sim.chat('/dev profession armorcrafting 12');
    sim.chat('/dev profession mining 3');
    expect(skills(sim)).toEqual({ ...before, armorcrafting: 12, mining: 3 });
    sim.chat('/dev profession mining 0');
    expect(skills(sim).mining).toBe(0);
  });

  it('replaces a gathering grant still queued instead of adding to it', () => {
    const sim = makeSim();
    sim.chat('/dev gather mining 10');
    sim.chat('/dev gather logging 4');
    const logging = meta(sim).gatheringProficiency.logging;
    sim.chat('/dev profession mining 20');
    const after = skills(sim);
    expect(after.mining).toBe(20);
    expect(after.logging).toBe(logging + 4);
  });

  it.each(devProfessions())(
    'accepts $id at $maxSkill and refuses one above',
    ({ id, maxSkill }) => {
      const sim = makeSim();
      sim.chat(`/dev profession ${id} ${maxSkill}`);
      expect(skills(sim)[id]).toBe(maxSkill);
      sim.chat(`/dev profession ${id} 1`);
      sim.drainEvents();
      sim.chat(`/dev profession ${id} ${maxSkill + 1}`);
      expect(errors(sim)).toEqual([
        `[dev] ${id} skill must be a whole number from 0 to ${maxSkill}.`,
      ]);
      expect(skills(sim)[id]).toBe(1);
    },
  );

  it.each([
    '/dev profession',
    '/dev profession mining',
    '/dev profession mining 5 5',
    '/dev profession basketry 5',
    '/dev profession constructor 5',
    '/dev profession mining abc',
    '/dev profession mining -1',
    '/dev profession mining 5.5',
    '/dev profession mining 1e2',
    '/dev profession mining NaN',
    '/dev profession mining Infinity',
    '/dev profession max 5',
  ])('refuses %s and changes nothing', (command) => {
    const sim = makeSim();
    sim.chat('/dev profession mining 7');
    const before = skills(sim);
    sim.drainEvents();
    sim.chat(command);
    expect(errors(sim)).toHaveLength(1);
    expect(skills(sim)).toEqual(before);
  });

  it('takes effect at once, even while dead', () => {
    const sim = makeSim();
    sim.player.dead = true;
    sim.chat('/dev profession mining 77');
    expect(meta(sim).gatheringProficiency.mining).toBe(77);
  });

  it('max sets every profession to its cap', () => {
    const sim = makeSim();
    sim.chat('/dev profession max');
    expect(skills(sim)).toMatchObject(
      Object.fromEntries(devProfessions().map(({ id, maxSkill }) => [id, maxSkill])),
    );
  });

  it('survives a save and load', () => {
    const sim = makeSim();
    sim.chat('/dev profession max');
    sim.chat('/dev recipes');
    const state = sim.serializeCharacter(sim.playerId);
    if (!state) throw new Error('no save');
    const pid = sim.addPlayer('warrior', 'Reloaded', { state });
    const loaded = sim.meta(pid);
    expect({ ...loaded?.gatheringProficiency, ...loaded?.craftSkills }).toMatchObject(
      Object.fromEntries(devProfessions().map(({ id, maxSkill }) => [id, maxSkill])),
    );
    expect([...(loaded?.knownRecipes ?? [])].sort()).toEqual([...meta(sim).knownRecipes].sort());
  });
});

describe('/dev recipes', () => {
  it('learns every acquirable recipe and drop enchant formula, and is repeatable', () => {
    const sim = makeSim();
    const before = meta(sim).knownRecipes.size;
    sim.chat('/dev recipes');
    const known = meta(sim).knownRecipes;
    const expected = [
      ...ALL_RECIPES.filter((recipe) => recipe.acquisition?.length).map(({ id }) => id),
      ...Object.values(ENCHANTS)
        .filter((enchant) => enchant.acquisition === 'drop')
        .map(({ id }) => id),
    ];
    expect(expected.filter((id) => !known.has(id))).toEqual([]);
    expect(sim.drainEvents()).toContainEqual(
      expect.objectContaining({
        type: 'log',
        text: `[dev] Learned ${known.size - before} recipes; every recipe is now known.`,
      }),
    );
    const size = known.size;
    sim.chat('/dev recipes');
    expect(meta(sim).knownRecipes.size).toBe(size);
  });

  it('refuses an argument', () => {
    const sim = makeSim();
    const before = [...meta(sim).knownRecipes];
    sim.drainEvents();
    sim.chat('/dev recipes alchemy');
    expect(errors(sim)).toEqual(['[dev] Usage: /dev recipes.']);
    expect([...meta(sim).knownRecipes]).toEqual(before);
  });
});

describe('without devCommands', () => {
  it.each(['/dev profession mining 50', '/dev profession max', '/dev recipes'])(
    '%s is inert',
    (command) => {
      const sim = makeSim(false);
      const before = skills(sim);
      const known = [...meta(sim).knownRecipes];
      sim.chat(command);
      expect(skills(sim)).toEqual(before);
      expect([...meta(sim).knownRecipes]).toEqual(known);
      expect(JSON.stringify(sim.drainEvents())).not.toContain('[dev]');
    },
  );
});
