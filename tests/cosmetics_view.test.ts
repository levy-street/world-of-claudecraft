import { describe, expect, it } from 'vitest';
import { ROD_SKIN_IDS } from '../src/sim/content/fishing_tournament';
import { ALL_MOUNT_SKIN_IDS } from '../src/sim/content/mount_skins';
import { MECH_CHROMAS } from '../src/sim/content/skins';
import {
  COMBAT_MECH_WEARABLE,
  COSMETICS_TABS,
  type CosmeticsSnapshot,
  cosmeticsSig,
  cosmeticsTabStrip,
  isCosmeticsTab,
  mechChromaCards,
  mountSkinCards,
  rodSkinCards,
  weaponSkinGroups,
} from '../src/ui/hud/cosmetics/cosmetics_view';

const snap = (over: Partial<CosmeticsSnapshot> = {}): CosmeticsSnapshot => ({
  tab: 'mounts',
  buddies: { owned: [], pending: [], active: '' },
  ownedMountSkins: [],
  wornMountSkin: null,
  ownsAnyMount: true,
  weaponSkinIds: [],
  weaponSkinLoadout: {},
  applicableWeaponTypes: [],
  mechChromaIds: [],
  wornMech: { catalog: 'class', skin: 0 },
  ownedRodSkins: [],
  wornRodSkin: null,
  ...over,
});

describe('cosmetics tabs', () => {
  it('is the closed five-tab set with a WAI-ARIA strip', () => {
    expect(COSMETICS_TABS).toEqual(['mounts', 'skins', 'rods', 'mech', 'buddies']);
    expect(isCosmeticsTab('mech')).toBe(true);
    expect(isCosmeticsTab('buddies')).toBe(true);
    const strip = cosmeticsTabStrip(
      'skins',
      { mounts: 'M', skins: 'S', rods: 'R', mech: 'X', buddies: 'B' },
      'Sections',
    );
    expect(strip.tabs.map((t) => [t.id, t.label, t.selected])).toEqual([
      ['mounts', 'M', false],
      ['skins', 'S', true],
      ['rods', 'R', false],
      ['mech', 'X', false],
      ['buddies', 'B', false],
    ]);
    expect(strip.panelId).toBe('cosmetics-panel');
    expect(strip.tabClass).toBe('cos-tab');
  });
});

describe('mount skin cards', () => {
  it('hides mounts without acquisition sources until owned, including their wear controls', () => {
    const ids = ['terrorspark_groundshaker', 'drakemaw_raptor'];
    expect(mountSkinCards(snap()).filter((card) => ids.includes(card.id))).toEqual([]);
    const cards = mountSkinCards(snap({ ownedMountSkins: ids, wornMountSkin: ids[0] }));
    expect(cards.find((card) => card.id === ids[0])?.action).toBe('takeOff');
    expect(cards.find((card) => card.id === ids[1])?.action).toBe('wear');
  });
  it('lists every catalog skin in store order, unowned ones as store-only', () => {
    const cards = mountSkinCards(snap());
    expect(cards.map((c) => c.id)).toEqual(
      ALL_MOUNT_SKIN_IDS.filter(
        (id) => !['terrorspark_groundshaker', 'drakemaw_raptor'].includes(id),
      ),
    );
    for (const card of cards) {
      expect(card.owned).toBe(false);
      expect(card.worn).toBe(false);
      expect(card.action).toBeNull();
      expect(card.ownershipScope).toBe('account');
      expect(card.wornScope).toBe('character');
    }
  });

  it('offers Wear on an owned skin and Take off on the worn one', () => {
    const cards = mountSkinCards(
      snap({ ownedMountSkins: ['mech_bird', 'chimeglass_tortoise'], wornMountSkin: 'mech_bird' }),
    );
    const bird = cards.find((c) => c.id === 'mech_bird');
    const tortoise = cards.find((c) => c.id === 'chimeglass_tortoise');
    expect(bird).toMatchObject({ owned: true, worn: true, action: 'takeOff', rarity: 'epic' });
    expect(tortoise).toMatchObject({ owned: true, worn: false, action: 'wear', rarity: 'epic' });
  });

  it('offers collectible skins from account item ownership and revokes the worn state when ownership disappears', () => {
    const owned = mountSkinCards(
      snap({ ownedMountSkins: ['grag_bear'], wornMountSkin: 'grag_bear' }),
    );
    expect(owned.find((c) => c.id === 'grag_bear')).toMatchObject({
      owned: true,
      worn: true,
      action: 'takeOff',
    });
    const revoked = mountSkinCards(snap({ ownedMountSkins: [], wornMountSkin: 'grag_bear' }));
    expect(revoked.find((c) => c.id === 'grag_bear')).toMatchObject({
      owned: false,
      worn: false,
      action: null,
    });
  });

  it('never reports a worn skin the account does not own', () => {
    const cards = mountSkinCards(snap({ ownedMountSkins: [], wornMountSkin: 'mech_bird' }));
    expect(cards.find((c) => c.id === 'mech_bird')).toMatchObject({ worn: false, action: null });
  });
});

describe('weapon skin groups', () => {
  it('groups only owned skins by weapon type, rarity ascending, with apply gated on the equipped type', () => {
    const groups = weaponSkinGroups(
      snap({
        weaponSkinIds: [
          'ice_fang_sword',
          'guildmark_arming_sword',
          'glaciersplit_axe',
          'not_a_skin',
        ],
        weaponSkinLoadout: { sword: 'ice_fang_sword' },
        applicableWeaponTypes: ['sword'],
      }),
    );
    expect(groups.map((g) => g.weaponType)).toEqual(['sword', 'axe']);
    const [sword, axe] = groups;
    expect(sword.rows.map((r) => r.id)).toEqual(['guildmark_arming_sword', 'ice_fang_sword']);
    expect(sword.rows[1]).toMatchObject({ applied: true, action: 'detach', canApply: true });
    expect(sword.rows[0]).toMatchObject({ applied: false, action: 'apply', canApply: true });
    expect(axe.rows[0]).toMatchObject({
      id: 'glaciersplit_axe',
      applied: false,
      action: 'apply',
      canApply: false,
      ownershipScope: 'account',
      appliedScope: 'account',
    });
  });

  it('is empty with nothing owned, even if the loadout names a skin', () => {
    expect(weaponSkinGroups(snap({ weaponSkinLoadout: { sword: 'ice_fang_sword' } }))).toEqual([]);
  });
});

describe('mech chroma cards', () => {
  it('lists owned chromas in catalog order with the worn one marked', () => {
    const worn = MECH_CHROMAS[3].id;
    const other = MECH_CHROMAS[0].id;
    const cards = mechChromaCards(
      snap({ mechChromaIds: [worn, other], wornMech: { catalog: 'mech', skin: 3 } }),
      true,
    );
    expect(cards.map((c) => c.id)).toEqual([other, worn]);
    expect(cards[0]).toMatchObject({ index: 0, worn: false, action: 'wear' });
    expect(cards[1]).toMatchObject({
      index: 3,
      worn: true,
      action: 'takeOff',
      rank: MECH_CHROMAS[3].rank,
    });
  });

  it('marks nothing worn while the class body is shown', () => {
    const cards = mechChromaCards(
      snap({ mechChromaIds: [MECH_CHROMAS[3].id], wornMech: { catalog: 'class', skin: 3 } }),
      true,
    );
    expect(cards[0]).toMatchObject({ worn: false, action: 'wear' });
  });

  // The mech is switched off while it is reworked for the new character bodies.
  it('still lists an owned chroma while switched off, with no wear action', () => {
    const id = MECH_CHROMAS[0].id;
    const cards = mechChromaCards(snap({ mechChromaIds: [id] }), false);
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ id, index: 0, worn: false, action: 'unavailable' });
  });

  it('keeps take off on the worn chroma while switched off, so a wearer is never stranded', () => {
    const worn = MECH_CHROMAS[3].id;
    const other = MECH_CHROMAS[0].id;
    const cards = mechChromaCards(
      snap({ mechChromaIds: [worn, other], wornMech: { catalog: 'mech', skin: 3 } }),
      false,
    );
    expect(cards.map((c) => c.action)).toEqual(['unavailable', 'takeOff']);
  });

  // Setting COMBAT_MECH_WEARABLE back to true is the whole re-enable. When it
  // flips, this pin flips with it, together with the switched-off assertions in
  // tests/cosmetics_window.test.ts and tests/char_skin_window.test.ts.
  it('ships switched off, and the default follows the switch', () => {
    expect(COMBAT_MECH_WEARABLE).toBe(false);
    const cards = mechChromaCards(snap({ mechChromaIds: [MECH_CHROMAS[0].id] }));
    expect(cards[0].action).toBe('unavailable');
  });
});

describe('cosmeticsSig', () => {
  it('changes on every input the cards read and only on those', () => {
    const base = snap();
    expect(cosmeticsSig(base)).toBe(cosmeticsSig(snap()));
    expect(cosmeticsSig(snap({ tab: 'mech' }))).not.toBe(cosmeticsSig(base));
    expect(cosmeticsSig(snap({ wornMountSkin: 'mech_bird' }))).not.toBe(cosmeticsSig(base));
    expect(cosmeticsSig(snap({ applicableWeaponTypes: ['sword'] }))).not.toBe(cosmeticsSig(base));
    expect(cosmeticsSig(snap({ wornMech: { catalog: 'mech', skin: 0 } }))).not.toBe(
      cosmeticsSig(base),
    );
  });
});

describe('rodSkinCards (Master Baiter Invitational rod skins)', () => {
  it('lists every rod skin in shop order, account owned and account worn', () => {
    const cards = rodSkinCards(snap());
    expect(cards.map((c) => c.id)).toEqual([...ROD_SKIN_IDS]);
    for (const card of cards) {
      expect(card).toMatchObject({ owned: false, worn: false, action: null });
      expect(card.ownershipScope).toBe('account');
      expect(card.wornScope).toBe('account');
    }
  });

  it('offers Wear on an owned skin and Take off on the worn one', () => {
    const cards = rodSkinCards(
      snap({ ownedRodSkins: ['gilded_reel', 'cogwound_rod'], wornRodSkin: 'cogwound_rod' }),
    );
    const by = Object.fromEntries(cards.map((c) => [c.id, c]));
    expect(by.gilded_reel).toMatchObject({ owned: true, worn: false, action: 'wear' });
    expect(by.cogwound_rod).toMatchObject({ owned: true, worn: true, action: 'takeOff' });
    expect(by.sweetheart_rod).toMatchObject({ owned: false, worn: false, action: null });
  });

  it('never reads a worn skin the account does not own as worn', () => {
    const card = rodSkinCards(snap({ wornRodSkin: 'emberdrake_rod' })).find(
      (c) => c.id === 'emberdrake_rod',
    );
    expect(card).toMatchObject({ owned: false, worn: false, action: null });
  });

  it('moves the change signature on rod ownership and on the worn rod', () => {
    const base = cosmeticsSig(snap());
    expect(cosmeticsSig(snap({ ownedRodSkins: ['gilded_reel'] }))).not.toBe(base);
    expect(cosmeticsSig(snap({ wornRodSkin: 'gilded_reel' }))).not.toBe(base);
  });
});
