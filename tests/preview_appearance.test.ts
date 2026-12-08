import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { preloadMechAssets } from '../src/render/characters/assets';
import { mechHeldWeaponOverride } from '../src/render/characters/manifest';
import { normalizeAppearance } from '../src/render/characters/modular';
import { CharacterPreview } from '../src/render/characters/preview';
import {
  appearanceSignature,
  charselectPreviewAppearance,
  ownLookSignature,
  type PreviewAppearance,
  previewAppearanceVisual,
  previewTryOnMainhand,
  TRY_ON_STAND_IN,
} from '../src/render/characters/preview_appearance';
import { CREATION_HEAD_AIM } from '../src/render/characters/preview_framing';
import { createPreviewOpenGate } from '../src/render/characters/preview_open_gate_core';
import { wocHeadBaseNode } from '../src/render/characters/woc_head_catalog';
import { WEAPON_TYPE_BY_ITEM } from '../src/sim/content/weapon_skin_rules';

const mechAssets = vi.hoisted(() => ({
  ready: false,
  promise: null as Promise<void> | null,
  resolve: null as (() => void) | null,
}));

const visualInstances = vi.hoisted(() => [] as Array<{ dispose: ReturnType<typeof vi.fn> }>);

vi.mock('../src/render/characters/assets', () => ({
  // every body resident: the streamed-WOC wait (pendingBuild) never defers a build here
  visualAssetsResident: () => true,
  directBuildAssetsResident: () => true,
  onCharacterAssetReady: () => () => undefined,
  mechAssetsReady: () => mechAssets.ready,
  preloadMechAssets: vi.fn(() => {
    if (!mechAssets.promise) {
      mechAssets.promise = new Promise<void>((resolve) => {
        mechAssets.resolve = () => {
          mechAssets.ready = true;
          resolve();
        };
      });
    }
    return mechAssets.promise;
  }),
}));

const visualDoubles = vi.hoisted(() => ({ built: [] as { setWeaponSkin: unknown }[] }));

vi.mock('../src/render/characters/visual', () => ({
  // A recording double: setVisualKey constructs one per rebuild, so tests can
  // assert what the REAL rebuild path did to the freshly built visual.
  CharacterVisual: class {
    root = {};
    setWeaponSkin = vi.fn();
    setSkin = vi.fn();
    setWocDefaultEquipment = vi.fn();
    setWocHeadLook = vi.fn();
    setBodyScale = vi.fn(() => false);
    setRace = vi.fn(() => false);
    raceDrawnHeight = 1;
    setFarBakeGate = vi.fn();
    dispose = vi.fn();
    constructor() {
      visualInstances.push(this);
      visualDoubles.built.push(this as unknown as { setWeaponSkin: unknown });
    }
  },
}));

const appearance = (over: Partial<PreviewAppearance>): PreviewAppearance => ({
  cls: 'warrior',
  skin: 0,
  skinCatalog: 'class',
  mainhandItemId: null,
  offhandItemId: null,
  ...over,
});

function barePreview(): {
  preview: CharacterPreview;
  setVisualKey: ReturnType<typeof vi.fn>;
} {
  const preview = Object.create(CharacterPreview.prototype) as CharacterPreview;
  const state = preview as unknown as Record<string, unknown>;
  const setVisualKey = vi.fn();
  state.destroyed = false;
  state.appearanceSig = null;
  state.currentSkin = 0;
  preview.setVisualKey = setVisualKey;
  return { preview, setVisualKey };
}

async function finishMechLoad(): Promise<void> {
  mechAssets.resolve?.();
  await Promise.resolve();
  await Promise.resolve();
}

beforeEach(() => {
  mechAssets.ready = false;
  mechAssets.promise = null;
  mechAssets.resolve = null;
  vi.mocked(preloadMechAssets).mockClear();
  visualInstances.length = 0;
});

describe('previewAppearanceVisual', () => {
  it('uses the class rig for a class-catalog character and holds its mainhand', () => {
    const v = previewAppearanceVisual(
      appearance({ cls: 'rogue', mainhandItemId: 'dagger_x', offhandItemId: 'dagger_y' }),
    );
    expect(v.visualKey).toBe('player_rogue');
    expect(v.weaponItemId).toBe('dagger_x');
    expect(v.offhandItemId).toBe('dagger_y');
    expect(v.weaponOverride).toBeNull();
  });

  it('shows no weapon when the character is unarmed', () => {
    const v = previewAppearanceVisual(appearance({ cls: 'priest', mainhandItemId: null }));
    expect(v.visualKey).toBe('player_priest');
    expect(v.weaponItemId).toBeNull();
  });

  it('uses the Combat Mech body for an event skin (skinCatalog mech)', () => {
    const v = previewAppearanceVisual(appearance({ cls: 'warrior', skinCatalog: 'mech' }));
    expect(v.visualKey).toBe('player_mech');
  });

  it('mirrors the wearer class hand layout and actual offhand on the mech', () => {
    const rogue = previewAppearanceVisual(
      appearance({
        cls: 'rogue',
        skinCatalog: 'mech',
        mainhandItemId: 'dagger_x',
        offhandItemId: 'dagger_y',
      }),
    );
    expect(rogue.visualKey).toBe('player_mech');
    expect(rogue.weaponItemId).toBe('dagger_x');
    expect(rogue.offhandItemId).toBe('dagger_y');
    // Same override the in-world mech render applies for the dual-wield class.
    expect(rogue.weaponOverride).toEqual(mechHeldWeaponOverride('rogue'));
    expect(rogue.weaponOverride).not.toBeNull();

    // Winning Warrior also needs its independent shield / Fury offhand layout.
    const warrior = previewAppearanceVisual(appearance({ cls: 'warrior', skinCatalog: 'mech' }));
    expect(warrior.weaponOverride).toEqual(mechHeldWeaponOverride('warrior'));
  });
});

describe('appearanceSignature', () => {
  it('changes when any appearance field changes', () => {
    const base = appearance({ cls: 'rogue', skin: 2, mainhandItemId: 'a' });
    const sig = appearanceSignature(base);
    expect(appearanceSignature(appearance({ cls: 'rogue', skin: 2, mainhandItemId: 'a' }))).toBe(
      sig,
    );
    expect(appearanceSignature({ ...base, skin: 3 })).not.toBe(sig);
    expect(appearanceSignature({ ...base, skinCatalog: 'mech' })).not.toBe(sig);
    expect(appearanceSignature({ ...base, mainhandItemId: 'b' })).not.toBe(sig);
    expect(appearanceSignature({ ...base, offhandItemId: 'b' })).not.toBe(sig);
  });

  it('changes when the Armory weapon skin changes (apply, swap, and remove)', () => {
    // Without this, applying or removing a purchased skin while a preview is
    // mounted elides as "same appearance" and the stale weapon model survives.
    const base = appearance({ cls: 'rogue', skin: 2, mainhandItemId: 'a' });
    const sig = appearanceSignature(base);
    const skinned = appearanceSignature({ ...base, weaponSkinId: 'frostbite_dagger' });
    expect(skinned).not.toBe(sig);
    expect(appearanceSignature({ ...base, weaponSkinId: 'ashspark_dagger' })).not.toBe(skinned);
    // absent and explicit-null are the SAME identity (both mean "no skin")
    expect(appearanceSignature({ ...base, weaponSkinId: null })).toBe(sig);
  });
});

describe('ownLookSignature', () => {
  // A stage that draws the character's own look (the Armory try-on, the mount stage) must
  // rebuild its body when the look changes: appearanceSignature alone only reads the body
  // type off it, so an orc made human again would keep the orc on the stage.
  const look = { gender: 'male', race: 'orc', bodyScale: 1.02, hair: 'swept' };
  const base = appearance({ cls: 'warrior', skin: 1, mainhandItemId: 'a', appearance: look });

  it('is the same for the same body and the same look', () => {
    expect(ownLookSignature(base)).toBe(ownLookSignature({ ...base, appearance: { ...look } }));
    // no look and a null look are one identity
    const bare = appearance({ cls: 'warrior' });
    expect(ownLookSignature(bare)).toBe(ownLookSignature({ ...bare, appearance: null }));
  });

  it('changes with the race, the size and the head, which the body identity does not see', () => {
    const sig = ownLookSignature(base);
    for (const next of [
      { ...look, race: 'human' },
      { ...look, bodyScale: 1.05 },
      { ...look, hair: 'quiff' },
    ]) {
      const changed = { ...base, appearance: next };
      expect(ownLookSignature(changed), JSON.stringify(next)).not.toBe(sig);
      expect(appearanceSignature(changed), JSON.stringify(next)).toBe(appearanceSignature(base));
    }
  });

  it('changes with the armor worn, and reads none and an absent set as one', () => {
    const sig = ownLookSignature(base);
    expect(ownLookSignature({ ...base, wornEquipment: null })).toBe(sig);
    const dressed = ownLookSignature({ ...base, wornEquipment: { chest: 'iron_breastplate' } });
    expect(dressed).not.toBe(sig);
    expect(ownLookSignature({ ...base, wornEquipment: { chest: 'steel_breastplate' } })).not.toBe(
      dressed,
    );
    // the helm choice is part of the body identity already
    expect(ownLookSignature({ ...base, helmHidden: true })).not.toBe(sig);
  });

  it('still changes with everything the body identity changes with', () => {
    const sig = ownLookSignature(base);
    expect(ownLookSignature({ ...base, skin: 2 })).not.toBe(sig);
    expect(ownLookSignature({ ...base, weaponSkinId: 'frostbite_dagger' })).not.toBe(sig);
    expect(ownLookSignature({ ...base, appearance: { ...look, gender: 'female' } })).not.toBe(sig);
  });
});

describe('CharacterPreview.setAppearance', () => {
  it('forwards the roster helmet choice without dropping the default armor kit', () => {
    const { preview } = barePreview();
    const setWocDefaultEquipment = vi.fn();
    Object.assign(preview, {
      currentVisual: {
        setSkin: vi.fn(),
        setWocDefaultEquipment,
        setWocHeadLook: vi.fn(),
        setBodyScale: vi.fn(() => false),
        setRace: vi.fn(() => false),
        raceDrawnHeight: 1,
      },
    });
    preview.setAppearance(charselectPreviewAppearance({ class: 'warrior', helmHidden: true }));
    expect(setWocDefaultEquipment).toHaveBeenLastCalledWith(true);
    preview.setAppearance(charselectPreviewAppearance({ class: 'warrior', helmHidden: false }));
    expect(setWocDefaultEquipment).toHaveBeenLastCalledWith(false);
  });

  it.each(['warrior', 'mage', 'rogue'] as const)(
    'keeps the female %s body when the roster summary reaches the turntable',
    (cls) => {
      const { preview, setVisualKey } = barePreview();
      preview.setAppearance(
        charselectPreviewAppearance({ class: cls, appearance: { gender: 'female' } }),
      );
      expect(setVisualKey).toHaveBeenLastCalledWith(`player_${cls}_female`, null, null, null);
    },
  );

  it('shows the selected female body while the mech loads and resumes only the latest request', async () => {
    const { preview, setVisualKey } = barePreview();
    preview.setAppearance(appearance({ skinCatalog: 'mech', appearance: { gender: 'male' } }));
    preview.setAppearance(appearance({ skinCatalog: 'mech', appearance: { gender: 'female' } }));
    expect(setVisualKey).toHaveBeenLastCalledWith('player_warrior_female', null, null, null);
    await finishMechLoad();
    expect(setVisualKey).toHaveBeenCalledTimes(3);
    expect(setVisualKey).toHaveBeenLastCalledWith(
      'player_mech',
      null,
      mechHeldWeaponOverride('warrior'),
      null,
    );
  });

  it('persists the appearance weapon skin so the rebuilt visual re-applies it', () => {
    const { preview } = barePreview();
    const state = preview as unknown as Record<string, unknown>;
    preview.setAppearance(
      appearance({ cls: 'rogue', mainhandItemId: 'a', weaponSkinId: 'frostbite_dagger' }),
    );
    // setVisualKey rebuilds the CharacterVisual and re-applies this field; the
    // stub harness cannot build a real visual, so pin the persisted state that
    // drives the re-apply.
    expect(state.currentWeaponSkinId).toBe('frostbite_dagger');
    preview.setAppearance(appearance({ cls: 'rogue', mainhandItemId: 'a' }));
    expect(state.currentWeaponSkinId).toBeNull();
  });

  it('re-applies the current mech appearance once its lazy assets are ready', async () => {
    const { preview, setVisualKey } = barePreview();
    const mech = appearance({
      cls: 'rogue',
      skin: 2,
      skinCatalog: 'mech',
      mainhandItemId: 'dagger_x',
      offhandItemId: 'dagger_y',
    });

    preview.setAppearance(mech);
    expect(setVisualKey).toHaveBeenCalledOnce();
    expect(setVisualKey).toHaveBeenLastCalledWith('player_rogue', 'dagger_x', null, 'dagger_y');

    await finishMechLoad();

    expect(preloadMechAssets).toHaveBeenCalledOnce();
    expect(setVisualKey).toHaveBeenCalledTimes(2);
    expect(setVisualKey).toHaveBeenLastCalledWith(
      'player_mech',
      'dagger_x',
      mechHeldWeaponOverride('rogue'),
      'dagger_y',
    );
  });

  it('does not let a stale mech re-apply overwrite a newer selection', async () => {
    const { preview, setVisualKey } = barePreview();
    preview.setAppearance(appearance({ cls: 'rogue', skinCatalog: 'mech' }));
    preview.setAppearance(
      appearance({ cls: 'mage', skin: 1, skinCatalog: 'class', mainhandItemId: 'staff_x' }),
    );

    expect(setVisualKey).toHaveBeenCalledTimes(2);
    expect(setVisualKey).toHaveBeenLastCalledWith('player_mage', 'staff_x', null, null);

    await finishMechLoad();

    expect(setVisualKey).toHaveBeenCalledTimes(2);
    expect(setVisualKey).toHaveBeenLastCalledWith('player_mage', 'staff_x', null, null);
  });
});

describe('CharacterPreview.setClass', () => {
  it('shows starter offhands and accepts the live equipped hands from callers', () => {
    const { preview, setVisualKey } = barePreview();

    preview.setClass('warrior');
    expect(setVisualKey).toHaveBeenLastCalledWith(
      'player_warrior',
      'worn_sword',
      null,
      'eastbrook_buckler',
    );

    preview.setClass('rogue', 'rusty_dagger', 'keen_dirk');
    expect(setVisualKey).toHaveBeenLastCalledWith(
      'player_rogue',
      'rusty_dagger',
      null,
      'keen_dirk',
    );
  });
});

describe('CharacterPreview visual reuse', () => {
  function livePreview(): CharacterPreview {
    const preview = Object.create(CharacterPreview.prototype) as CharacterPreview;
    Object.assign(preview, {
      destroyed: false,
      currentVisual: null,
      currentVisualSig: null,
      currentSkin: 0,
      closeupCache: new Map(),
      characterGroup: { add: vi.fn(), remove: vi.fn(), rotation: { y: 1 } },
      // A rebuild forgets the gate's linked signature (three releases a
      // program with the last material holding it).
      openGate: createPreviewOpenGate(),
    });
    return preview;
  }

  it('keeps the warm rig and closeup cache when an identical sheet repaint remounts it', () => {
    const preview = livePreview();
    preview.setVisualKey('player_warrior', 'sword_a');
    const state = preview as unknown as { closeupCache: Map<string, HTMLCanvasElement> };
    state.closeupCache.set('hero', {} as HTMLCanvasElement);

    preview.setVisualKey('player_warrior', 'sword_a');

    expect(visualInstances).toHaveLength(1);
    expect(state.closeupCache.has('hero')).toBe(true);
  });

  it('disposes the owned skeleton resources and invalidates captures on a real change', () => {
    const preview = livePreview();
    preview.setVisualKey('player_warrior', 'sword_a');
    const first = visualInstances[0];
    const state = preview as unknown as { closeupCache: Map<string, HTMLCanvasElement> };
    state.closeupCache.set('hero', {} as HTMLCanvasElement);

    preview.setVisualKey('player_warrior', 'sword_b');

    expect(visualInstances).toHaveLength(2);
    expect(first.dispose).toHaveBeenCalledOnce();
    expect(state.closeupCache.size).toBe(0);
  });
});

describe('CharacterPreview visual lifecycle', () => {
  it('disposes the previous cloned rig before replacing it', () => {
    const preview = Object.create(CharacterPreview.prototype) as CharacterPreview;
    const state = preview as unknown as Record<string, unknown>;
    const dispose = vi.fn();
    const remove = vi.fn();
    const add = vi.fn();
    state.destroyed = false;
    state.currentSkin = 0;
    state.closeupCache = new Map();
    state.currentVisual = { root: {}, dispose };
    state.characterGroup = { remove, add, rotation: { y: 1 } };
    state.openGate = createPreviewOpenGate();

    preview.setVisualKey('player_warrior');

    expect(remove).toHaveBeenCalledOnce();
    expect(dispose).toHaveBeenCalledOnce();
    expect(add).toHaveBeenCalledOnce();
  });
});

describe('CharacterPreview.setVisualKey: the weapon-skin rebuild contract', () => {
  function rawPreview(persistedSkin: string | null): CharacterPreview {
    const preview = Object.create(CharacterPreview.prototype) as CharacterPreview;
    const state = preview as unknown as Record<string, unknown>;
    state.destroyed = false;
    state.currentSkin = 0;
    state.currentWeaponSkinId = persistedSkin;
    state.currentVisual = null;
    state.closeupCache = new Map();
    state.characterGroup = { add: vi.fn(), remove: vi.fn(), rotation: { y: 1 } };
    // the constructor always builds the open gate (a skin change forgets its linked sig)
    state.openGate = createPreviewOpenGate();
    return preview;
  }

  beforeEach(() => {
    visualDoubles.built.length = 0;
  });

  it('re-applies the persisted skin to the freshly BUILT visual, and live changes land', () => {
    const preview = rawPreview('frostbite_dagger');
    preview.setVisualKey('player_rogue', 'rusty_dagger', null, 'rusty_dagger');
    const built = visualDoubles.built.at(-1) as { setWeaponSkin: ReturnType<typeof vi.fn> };
    expect(built).toBeDefined();
    // the rebuild path itself re-applied the persisted cosmetic
    expect(built.setWeaponSkin).toHaveBeenCalledWith('frostbite_dagger');
    // a later mount with a different skin overrides on the same visual...
    preview.setWeaponSkin('ashspark_dagger');
    expect(built.setWeaponSkin).toHaveBeenLastCalledWith('ashspark_dagger');
    // ...and clearing propagates (detach restores the item's own model)
    preview.setWeaponSkin(null);
    expect(built.setWeaponSkin).toHaveBeenLastCalledWith(null);
  });

  it('leaves the skin path untouched when none is persisted (char-create stays bare)', () => {
    const preview = rawPreview(null);
    preview.setVisualKey('player_rogue', 'rusty_dagger', null, null);
    const built = visualDoubles.built.at(-1) as { setWeaponSkin: ReturnType<typeof vi.fn> };
    expect(built.setWeaponSkin).not.toHaveBeenCalled();
  });
});

describe('CharacterPreview: the WOC body size lands in place', () => {
  /** A preview over a stub rig that records the size it is handed and answers
   *  "changed" only when the size really moves, the way CharacterVisual does. */
  function sizedPreview(): {
    preview: CharacterPreview;
    rig: {
      setBodyScale: ReturnType<typeof vi.fn>;
      setWocHeadLook: ReturnType<typeof vi.fn>;
      size: number;
    };
    setVisualKey: ReturnType<typeof vi.fn>;
    state: Record<string, unknown>;
  } {
    const { preview, setVisualKey } = barePreview();
    const state = preview as unknown as Record<string, unknown>;
    const rig = {
      size: 1,
      setSkin: vi.fn(),
      setWocDefaultEquipment: vi.fn(),
      setWocHeadLook: vi.fn(),
      setBodyScale: vi.fn((s: number) => {
        if (s === rig.size) return false;
        rig.size = s;
        return true;
      }),
      // a human throughout: the race neither moves the head nor the framing here
      setRace: vi.fn(() => false),
      raceDrawnHeight: 1,
    };
    state.currentVisual = rig;
    state.closeupCache = new Map([['hero', {}]]);
    return { preview, rig, setVisualKey, state };
  }

  it('rescales the creation turntable on a size change without rebuilding the body', () => {
    const { preview, rig, setVisualKey } = sizedPreview();
    const app = { ...normalizeAppearance(null), bodyScale: 0.95 };
    preview.setModular(app, {}, 'warrior');
    expect(rig.setBodyScale).toHaveBeenLastCalledWith(0.95);
    // the head rides the same in-place path, an edit of the character on the stage: a
    // streaming pick holds just its old hairstyle or beard (WocHeadHold 'slot')
    expect(rig.setWocHeadLook).toHaveBeenLastCalledWith(app, 'slot');
    // one body key for both sizes: the build signature never sees the size
    preview.setModular({ ...app, bodyScale: 1 }, {}, 'warrior');
    expect(rig.setBodyScale).toHaveBeenLastCalledWith(1);
    expect(new Set(setVisualKey.mock.calls.map((c) => c[0]))).toEqual(new Set(['player_warrior']));
  });

  it("puts the roster summary's size on the char-select turntable, clamped", () => {
    const { preview, rig } = sizedPreview();
    preview.setAppearance(
      charselectPreviewAppearance({
        class: 'mage',
        appearance: { gender: 'female', bodyScale: 1.03 } as never,
      }),
    );
    expect(rig.setBodyScale).toHaveBeenLastCalledWith(1.03);
    preview.setAppearance(
      charselectPreviewAppearance({ class: 'mage', appearance: { bodyScale: 0.2 } as never }),
    );
    expect(rig.setBodyScale).toHaveBeenLastCalledWith(0.95);
    // no look at all is the authored size
    preview.setAppearance(charselectPreviewAppearance({ class: 'mage' }));
    expect(rig.setBodyScale).toHaveBeenLastCalledWith(1);
  });

  it('hands a DIFFERENT character to the head whole: a roster pick and a mounted subject hold the previous head', () => {
    const { preview, rig } = sizedPreview();
    const app = { gender: 'male', headHair: 'mohawk' };
    preview.setAppearance(
      charselectPreviewAppearance({ class: 'warrior', appearance: app as never }),
    );
    // never another character's hair on this face while the new files stream
    expect(rig.setWocHeadLook).toHaveBeenLastCalledWith(app, 'look');
    const inspected = { gender: 'male', headHair: 'quiff' };
    preview.setWocAppearance(inspected);
    expect(rig.setWocHeadLook).toHaveBeenLastCalledWith(inspected, 'look');
    // the creator editing the character on the stage holds only the streaming piece
    const edit = { ...normalizeAppearance(null), headHair: 'long' };
    preview.setModular(edit, {}, 'warrior');
    expect(rig.setWocHeadLook).toHaveBeenLastCalledWith(edit, 'slot');
  });

  it("measures the face close-up off the hung head of any type, a race's included", () => {
    // guards: only the two human heads were measured, so an orc's or a goblin's face page
    // was framed off the head bone at a human's height and cut the face at the eyes. A
    // race's head is its own sculpted face: it hangs a base node of its own
    expect(wocHeadBaseNode('oa')).toBe('WocHead_OA_base');
    expect(wocHeadBaseNode('gb')).toBe('WocHead_GB_base');
    const { preview, state } = sizedPreview();
    const stage = (headNode: string | null) => {
      const root = new THREE.Group();
      const bone = new THREE.Bone();
      bone.name = 'head';
      bone.position.set(0, 0.9, 0);
      root.add(bone);
      if (headNode) {
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.4, 0.2));
        head.name = headNode;
        // a head 0.4 tall whose chin is at 1.0
        head.position.set(0, 1.2, 0);
        root.add(head);
      }
      state.currentVisual = { root, wocHeadLook: {} };
      state.focusHeadFor = null;
      return (preview as unknown as { focusHeadOf(): { y: number; h?: number } }).focusHeadOf();
    };
    for (const node of ['WocHead_A_base', 'WocHead_B_base', 'WocHead_OA_base', 'WocHead_GB_base']) {
      const head = stage(node);
      expect(head.h, node).toBeCloseTo(0.4, 6);
      expect(head.y, node).toBeCloseTo(1.0 + 0.4 * CREATION_HEAD_AIM, 6);
    }
    // no head hung yet: the bone stands in, with no height to size the frame by
    const none = stage(null);
    expect(none.y).toBeCloseTo(0.9, 6);
    expect(none.h).toBeUndefined();
  });

  it('re-measures the face close-up and drops the card shots only when the size moved', () => {
    const { preview, state } = sizedPreview();
    const app = normalizeAppearance(null);
    state.focusHeadFor = state.currentVisual;
    preview.setModular(app, {}, 'warrior');
    // same size: the held head measure and the cached shots stay
    expect(state.focusHeadFor).toBe(state.currentVisual);
    expect((state.closeupCache as Map<string, unknown>).size).toBe(1);
    preview.setModular({ ...app, bodyScale: 0.95 }, {}, 'warrior');
    expect(state.focusHeadFor).toBeNull();
    expect((state.closeupCache as Map<string, unknown>).size).toBe(0);
  });
});

describe('previewTryOnMainhand (Armory inspect try-on)', () => {
  it('keeps the real mainhand when either hand already shows the skin', () => {
    expect(previewTryOnMainhand('starfall_mace', 'forgefathers_warhammer', null)).toBe(
      'forgefathers_warhammer',
    );
    // The offhand mirror covers a mace held in the offhand: the dagger stays.
    expect(previewTryOnMainhand('starfall_mace', 'rusty_dagger', 'forgefathers_warhammer')).toBe(
      'rusty_dagger',
    );
    // Ranged skins always dress the mainhand attach, whatever it holds.
    expect(previewTryOnMainhand('winterbite', 'rusty_hatchet', null)).toBe('rusty_hatchet');
    expect(previewTryOnMainhand(null, 'rusty_dagger', null)).toBe('rusty_dagger');
  });

  it('substitutes a stand-in of the skin type when neither hand can show it', () => {
    expect(previewTryOnMainhand('starfall_mace', 'rusty_dagger', null)).toBe('training_mace');
    // Every named stand-in really classifies to its type.
    for (const [type, id] of Object.entries(TRY_ON_STAND_IN)) {
      expect(WEAPON_TYPE_BY_ITEM[id], `${type} stand-in ${id}`).toBe(type);
    }
  });
});
