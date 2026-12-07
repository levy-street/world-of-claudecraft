// @vitest-environment happy-dom
// The body a store stage draws for the player (src/render/characters/own_look_body.ts): the
// Armory try-on, the mount stage and a guild hall offer all build it. It must be the
// player's OWN character: their race's body file, their head and their size, built the way
// the world builds a player. Before this builder each stage built the class's default body
// and passed no look at all, so an orc woman saw a human man wearing her weapon.
//
// Two halves: the wiring against a recorder of what the body is built with, and the real
// character build (only asset IO stubbed) proving the race's own body is what draws.
import type * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PreviewAppearance } from '../src/render/characters/preview_appearance';
import { wocHeadCoreUrl } from '../src/render/characters/woc_head_catalog';
import { wocRaceDrawnHeight } from '../src/render/characters/woc_race_core';
import {
  wocVisualHarness as harness,
  IDLE,
  KEY,
  releaseWocVisualHarness,
} from './helpers/woc_visual_harness';

afterEach(() => {
  releaseWocVisualHarness();
  vi.doUnmock('../src/render/characters/visual');
  vi.doUnmock('../src/render/characters/assets');
  vi.doUnmock('../src/render/characters/woc_head_packs');
  vi.resetModules();
});

const appearance = (over: Partial<PreviewAppearance> = {}): PreviewAppearance => ({
  cls: 'warrior',
  skin: 2,
  skinCatalog: 'class',
  mainhandItemId: 'worn_sword',
  offhandItemId: 'worn_shield',
  ...over,
});

/** A look document, as the world hands one over (an open record: the stages read what they
 *  know of it). */
const lookOf = (fields: Record<string, unknown>): Record<string, unknown> => fields;

/** own_look_body.ts with the rig swapped for a recorder of what it is built with and told. */
async function recorded() {
  vi.resetModules();
  const built: { args: unknown[]; calls: [string, ...unknown[]][] }[] = [];
  const resident = vi.fn((_key: string, _fetch?: boolean, _race?: string) => true);
  const headFiles = vi.fn();
  vi.doMock('../src/render/characters/visual', () => ({
    CharacterVisual: class {
      constructor(...args: unknown[]) {
        const row = { args, calls: [] as [string, ...unknown[]][] };
        built.push(row);
        // biome-ignore lint/correctness/noConstructorReturn: a recorder standing in for the rig
        return new Proxy(this, {
          get:
            (_target, prop) =>
            (...call: unknown[]) => {
              row.calls.push([String(prop), ...call]);
              return undefined;
            },
        });
      }
    },
  }));
  vi.doMock('../src/render/characters/assets', () => ({ visualAssetsResident: resident }));
  vi.doMock('../src/render/characters/woc_head_packs', () => ({
    ensureWocHeadForAppearance: headFiles,
  }));
  const mod = await import('../src/render/characters/own_look_body');
  return { ...mod, built, resident, headFiles };
}

describe("a store stage's body, as it is built", () => {
  it("is born as the look's race, wearing its head and size, with the player's real hands", async () => {
    const { createOwnLookBody, built, headFiles } = await recorded();
    const look = lookOf({ gender: 'male', race: 'orc', bodyScale: 1.04, skin: 'moss' });
    createOwnLookBody(appearance({ appearance: look }));
    expect(built).toHaveLength(1);
    const [key, tint, skin, mainhand, override, offhand, modular, opts] = built[0].args;
    expect([key, tint, skin, mainhand, override, offhand, modular]).toEqual([
      'player_warrior',
      0xffffff,
      2,
      'worn_sword',
      null,
      'worn_shield',
      null,
    ]);
    // the look rides the build (its race picks the body file and the head type there), and
    // an empty weapon slot is an empty hand, as in the world
    expect(opts).toEqual({ bareWhenUnarmed: true, wocHead: look });
    expect(built[0].calls).toEqual([
      ['setWocHeadLook', look],
      ['setBodyScale', 1.04],
      ['setRace', 'orc'],
    ]);
    // its head files are asked for beside the body, for the fit the key names
    expect(headFiles).toHaveBeenCalledWith('male', look);
  });

  it("builds the look's body type: a woman stands on the female body", async () => {
    const { createOwnLookBody, built, headFiles } = await recorded();
    const look = lookOf({ gender: 'female', race: 'gnome' });
    createOwnLookBody(appearance({ appearance: look }));
    expect(built[0].args[0]).toBe('player_warrior_female');
    expect(built[0].calls.at(-1)).toEqual(['setRace', 'gnome']);
    expect(headFiles).toHaveBeenCalledWith('female', look);
  });

  it('reads a look with no race, or no look at all, as a human of that body', async () => {
    const { createOwnLookBody, built } = await recorded();
    createOwnLookBody(appearance({ appearance: lookOf({ gender: 'male' }) }));
    createOwnLookBody(appearance());
    expect(built.map((b) => b.args[0])).toEqual(['player_warrior', 'player_warrior']);
    expect(built[0].calls.at(-1)).toEqual(['setRace', 'human']);
    // (a character saved before looks existed: the default head, size and race)
    expect(built[1].args[7]).toEqual({ bareWhenUnarmed: true, wocHead: null });
    expect(built[1].calls).toEqual([
      ['setWocHeadLook', null],
      ['setBodyScale', 1],
      ['setRace', 'human'],
    ]);
  });

  it('dresses the armor the character wears, with their helm choice, when it is handed any', async () => {
    const { createOwnLookBody, built } = await recorded();
    const look = lookOf({ race: 'orc' });
    const worn = { chest: 'iron_breastplate', feet: 'iron_boots' } as const;
    createOwnLookBody(appearance({ appearance: look, wornEquipment: worn, helmHidden: true }));
    expect(built[0].calls.at(-1)).toEqual(['setWocEquipment', worn, true]);
    // nothing worn at all is still an answer: a bare body, as the world draws one
    createOwnLookBody(appearance({ appearance: look, wornEquipment: {} }));
    expect(built[1].calls.at(-1)).toEqual(['setWocEquipment', {}, false]);
    createOwnLookBody(appearance({ appearance: look, wornEquipment: null }));
    expect(built[2].calls.at(-1)).toEqual(['setWocEquipment', null, false]);
    // handed no equipment data, the body is not dressed here: it keeps its class kit
    createOwnLookBody(appearance({ appearance: look }));
    expect(built[3].calls.map((call) => call[0])).toEqual([
      'setWocHeadLook',
      'setBodyScale',
      'setRace',
    ]);
  });

  it('holds the mainhand it is handed, an empty hand included', async () => {
    const { createOwnLookBody, built } = await recorded();
    const a = appearance({ appearance: lookOf({ race: 'goblin' }) });
    createOwnLookBody(a, 'rusty_dagger');
    createOwnLookBody(a, null);
    createOwnLookBody(a);
    expect(built.map((b) => b.args[3])).toEqual(['rusty_dagger', null, 'worn_sword']);
  });

  it('builds the Combat Mech exactly as before: no look, no race, the class hand layout', async () => {
    const { createOwnLookBody, built, headFiles, resident, ownLookBodyResident } = await recorded();
    const a = appearance({
      skinCatalog: 'mech',
      cls: 'rogue',
      appearance: lookOf({ race: 'orc' }),
    });
    createOwnLookBody(a);
    expect(built[0].args[0]).toBe('player_mech');
    expect(built[0].args[4]).not.toBeNull();
    expect(built[0].args[7]).toEqual({ bareWhenUnarmed: true });
    expect(built[0].calls).toEqual([]);
    expect(headFiles).not.toHaveBeenCalled();
    // ...and waits for no race body
    ownLookBodyResident(a);
    expect(resident).toHaveBeenLastCalledWith('player_mech', true, undefined);
  });

  it("waits for the race's own body file, and only asks when told to", async () => {
    const { ownLookBodyResident, resident } = await recorded();
    const a = appearance({ appearance: lookOf({ gender: 'female', race: 'goblin' }) });
    resident.mockReturnValueOnce(false);
    expect(ownLookBodyResident(a)).toBe(false);
    expect(resident).toHaveBeenLastCalledWith('player_warrior_female', true, 'goblin');
    expect(ownLookBodyResident(a, false)).toBe(true);
    expect(resident).toHaveBeenLastCalledWith('player_warrior_female', false, 'goblin');
  });
});

describe("a store stage's body, through the real character build", () => {
  it("draws the race's own body at the race's size, never the shared one standing in", async () => {
    // guards: a stage that passes no look builds the default human on every character
    const h = await harness({ raceBodies: true, raceTwoSurfaces: true });
    const { createOwnLookBody, ownLookBodyResident } = await import(
      '../src/render/characters/own_look_body'
    );
    const { wocHeadTintOf } = await import('../src/render/characters/woc_head_tint');
    const goblin: PreviewAppearance = {
      cls: 'paladin',
      skin: 0,
      skinCatalog: 'class',
      mainhandItemId: null,
      appearance: lookOf({ ...h.DEFAULT_APPEARANCE, race: 'goblin' }),
    };
    expect(KEY).toBe('player_paladin');
    const headUrl = wocHeadCoreUrl('ga');
    h.heads.ensureWocHeadFile(headUrl);
    await vi.waitFor(() => expect(h.heads.wocHeadFileResident(headUrl)).toBe(true));
    // the goblin's body file is on the wire: not ready, and asked for
    expect(ownLookBodyResident(goblin)).toBe(false);
    await vi.waitFor(() => expect(ownLookBodyResident(goblin, false)).toBe(true));
    const v = createOwnLookBody(goblin);
    // nothing left to land: it stands on its own race body
    expect(v.wocRaceBodyLanded()).toBe(false);
    const node = v.root.getObjectByName('Character_Body');
    if (!node) throw new Error('the model has no body node');
    const bodies: THREE.SkinnedMesh[] = [];
    node.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) bodies.push(o as THREE.SkinnedMesh);
    });
    expect(bodies).toHaveLength(1);
    // (only a race's own body tints on the `body` surface: the shared base is a suit)
    expect(wocHeadTintOf(bodies[0].material as THREE.Material)?.surface).toBe('body');
    expect(v.raceDrawnHeight).toBe(wocRaceDrawnHeight('goblin', 'male'));
    expect(v.raceDrawnHeight).not.toBe(wocRaceDrawnHeight('human', 'male'));
    v.dispose();
  });

  it('wears its class kit, helm and all, on a race head too when it is handed no equipment', async () => {
    // a body nobody dresses keeps its class kit. A race's head is its fit's human head
    // reshaped, and the helm with it (woc_race_armor_fit.ts), so a goblin wears the kit's
    // helm as a human does
    const h = await harness({ raceBodies: true });
    const { createOwnLookBody, ownLookBodyResident } = await import(
      '../src/render/characters/own_look_body'
    );
    const kit = (race?: string): PreviewAppearance => ({
      cls: 'paladin',
      skin: 0,
      skinCatalog: 'class',
      mainhandItemId: null,
      appearance: lookOf(race ? { ...h.DEFAULT_APPEARANCE, race } : { ...h.DEFAULT_APPEARANCE }),
    });
    const headUrl = wocHeadCoreUrl('ga');
    h.heads.ensureWocHeadFile(headUrl);
    await vi.waitFor(() => expect(h.heads.wocHeadFileResident(headUrl)).toBe(true));
    ownLookBodyResident(kit('goblin'));
    await vi.waitFor(() => expect(ownLookBodyResident(kit('goblin'), false)).toBe(true));
    const goblin = createOwnLookBody(kit('goblin'));
    const human = createOwnLookBody(kit());
    expect(goblin.wocHeadType).toBe('ga');
    expect(human.wocHeadType).toBe('a');
    // a body nobody dressed is dressed in its class kit by its first frame
    for (const v of [goblin, human]) v.update(0.05, IDLE, true);
    const shown = (v: typeof goblin, name: string): boolean =>
      v.root.getObjectByName(name)?.visible === true;
    expect(shown(goblin, 'Helm')).toBe(true);
    expect(shown(goblin, 'Chest')).toBe(true);
    expect(shown(human, 'Helm')).toBe(true);
    expect(shown(human, 'Chest')).toBe(true);
    goblin.dispose();
    human.dispose();
  });
});
