import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { mobPortraitBackgroundSvg } from '../scripts/lib/mob_portrait_background.mjs';
import { VISUALS, visualKeyFor } from '../src/render/characters/manifest';
import { MOBS } from '../src/sim/data';
import {
  TRANSIENT_MOB_PORTRAIT_SOURCE_IDS,
  targetPortraitSourceId,
  targetPortraitUrl,
} from '../src/ui/target_portrait_view';

// These twelve portraits had silently retained the old hooded-rogue render after their
// manifest visuals changed to frogs, goblins, and the training dummy. Pin both the current
// visual identity and the deterministic renderer output so a future model remap cannot leave
// a plausible-looking but incorrect portrait behind again.
const CORRECTED_PORTRAITS = {
  bogtoad: [
    'mob_woc_bogtoad',
    'models/creatures/woc_bogtoad.glb',
    '21096c0eb366bfb4d78f156cd74c761a0353ae93468c0f353fc6d3a1d0f79113',
  ],
  drowsy_croaker: [
    'mob_woc_drowsy_croaker',
    'models/creatures/woc_drowsy_croaker.glb',
    '55ba8ac8dfe7d8992cc0f97e34584b5979c437bf34064712bc1f7a61ec5f7c52',
  ],
  mere_lurker: [
    'mob_woc_mudfin',
    'models/creatures/woc_mudfin.glb',
    'a08a9eee0ff7ced300c13d7ed68602e70d4a8e71d572c8f6bd74fb920e597004',
  ],
  the_meredark: [
    'mob_woc_meredark',
    'models/creatures/woc_meredark.glb',
    'f43be5a8f5f8beb6661f8ed644d8d99ad0a94e2fe9cd907b71229b28ce32c3ad',
  ],
  breach_wretch: [
    'mob_woc_goblin_cutthroat',
    'models/creatures/woc_goblin_cutthroat.glb',
    '7ef984495950f8c5a36770877af1e991887bd65d73eeb5c23de5317d8b23da0f',
  ],
  fen_sprite: [
    'mob_woc_willow_sprite',
    'models/creatures/woc_willow_sprite.glb',
    '11c7a4a95e38f8a24cab71e979cc1992a82cb3e75b7ab99fe9d75383120e748a',
  ],
  harvest_sprite: [
    'mob_woc_willow_sprite',
    'models/creatures/woc_willow_sprite.glb',
    '4c5d284348991feb0af4fe84da9b825514e55bd0549c4670871d7e1f71b8c175',
  ],
  hedge_gnome: [
    'mob_woc_hedge_gnome',
    'models/creatures/woc_hedge_gnome.glb',
    '79523f2c8688d6c2517e6573858add630da2a347245ced93ee16c215b0c0e7da',
  ],
  willow_sprite: [
    'mob_woc_willow_sprite',
    'models/creatures/woc_willow_sprite.glb',
    '35e1c54d8872cd67fee71a8c8bca55de45ade27b8a66da124fd6b5ffd0305231',
  ],
  downs_bandit: [
    'mob_woc_goblin_cutthroat',
    'models/creatures/woc_goblin_cutthroat.glb',
    'eb551ab0461526b361fa97a7630f59d6a318eb497295f8c442b6307fc3b132b8',
  ],
  wreck_thief: [
    'mob_woc_goblin_cutthroat',
    'models/creatures/woc_goblin_cutthroat.glb',
    'eb551ab0461526b361fa97a7630f59d6a318eb497295f8c442b6307fc3b132b8',
  ],
  training_dummy: [
    'mob_training_dummy',
    'models/creatures/training_dummy.glb',
    '3d2b84687d58cab79f273735154816cd1cc870b02f76ee9d852f3d7d3d8dc55a',
  ],
} as const;

// The quest escortees draw on the WOC body of the class their roster look names
// (src/render/characters/npc_looks.ts MOB_LOOK_IDS), no longer on the entity-tinted stock
// villager three of them were pinned on here. Their ledger portrait is therefore that
// class body as the portrait pipeline draws it: untinted, in the class's whole kit, so
// the three on the rogue's body share one image. The unit frames show each one's live
// face instead (manifest.ts npcPortraitSourceFor); the files stay because the ledger
// holds a row for every MOBS template. Pin the body, the absence of a tint and the
// deterministic output: a dispatch that slid back to a tinted stock rig, or a body
// change that left the old render behind, fails here.
const CLASS_BODY_PORTRAITS = {
  apprentice_wren: [
    'player_mage_female',
    'models/chars/players/woc/base_female.glb',
    '214cb9eef5047e6535303a90b2681dd327b17a5ed6bf8fd77d3592601a5b7619',
  ],
  castaway_navigator: [
    'player_rogue',
    'models/chars/players/woc/base_male.glb',
    'c127c40950d933c91beb7f93e05faac80244fd91436771fc6f17bba186ec7174',
  ],
  fisher_bram: [
    'player_rogue',
    'models/chars/players/woc/base_male.glb',
    'c127c40950d933c91beb7f93e05faac80244fd91436771fc6f17bba186ec7174',
  ],
  gravedigger_mosley: [
    'player_rogue',
    'models/chars/players/woc/base_male.glb',
    'c127c40950d933c91beb7f93e05faac80244fd91436771fc6f17bba186ec7174',
  ],
  // the one enemy whose old portrait was pinned (a tinted barbarian stand-in): now on
  // the warrior's class body with the rest of the humanoid enemies
  the_wreck_warden: [
    'player_warrior',
    'models/chars/players/woc/base_male.glb',
    'd1bded0afd369ba8ce10b6326d74dde877dd3ddb0b02a6ec5df533cc01f937f8',
  ],
} as const;

// These portraits all resolve through entity-tinted visuals: Cindraleth and Grubjaw had
// retained older model stand-ins. Pin the tint inputs as well as each visual/model and
// deterministic output.
const CORRECTED_TINTED_PORTRAITS = {
  cindraleth_maw_matriarch: [
    'mob_woc_cindraleth',
    'models/creatures/woc_cindraleth.glb',
    0xf0b040,
    0.04,
    '15d9d8fe359031a1a571372b823f573797691ec82a2ba602fbeff5adeee52128',
  ],
  grubjaw: [
    'mob_grubjaw',
    'models/creatures/grubjaw.glb',
    0x145a32,
    0.04,
    '0fc867ac1c3e9f0fb012472143c9a5258793348d1060750be159d593539d0455',
  ],
} as const;

describe('targetPortraitUrl', () => {
  it('selects committed portrait art for mob templates only', () => {
    expect(targetPortraitUrl('morthen', true)).toBe('/ui/mobs/morthen.webp');
    expect(targetPortraitUrl('the_merchant', false)).toBeNull();
    // Sexton Marrow is both a living NPC id and an undead encounter id. Entity
    // kind, not catalog overlap, decides whether portrait art is appropriate.
    expect(MOBS.sexton_marrow).toBeDefined();
    expect(targetPortraitUrl('sexton_marrow', false)).toBeNull();
  });

  it('borrows exact existing creature portraits for transient guardians', () => {
    expect(TRANSIENT_MOB_PORTRAIT_SOURCE_IDS).toEqual({
      guardian_tithefiend: 'rift_dread_stalker',
      guardian_stampede_0: 'old_greyjaw',
      guardian_stampede_1: 'wild_boar',
      guardian_stampede_2: 'gloam_strider',
      guardian_muster_standard_spear: 'muster_footman',
      guardian_muster_standard_sword: 'muster_sergeant',
    });
    for (const [guardianId, sourceId] of Object.entries(TRANSIENT_MOB_PORTRAIT_SOURCE_IDS)) {
      expect(targetPortraitSourceId(guardianId, true), guardianId).toBe(sourceId);
      const url = targetPortraitUrl(guardianId, true);
      expect(url, guardianId).toBe(`/ui/mobs/${sourceId}.webp`);
      expect(existsSync(resolve(process.cwd(), `public${url}`)), guardianId).toBe(true);
    }
  });

  it('ships a decodable portrait with an opaque backdrop for every mob template', async () => {
    const entries = Object.entries(MOBS);
    const urls = entries.map(([mobId]) => targetPortraitUrl(mobId, true));
    const missing = urls.filter(
      (url) => !url || !existsSync(resolve(process.cwd(), `public${url}`)),
    );
    expect(missing).toEqual([]);
    const portraits = await Promise.all(
      entries.map(async ([mobId, mob]) => {
        const url = targetPortraitUrl(mobId, true);
        const image = sharp(resolve(process.cwd(), `public${url}`)).ensureAlpha();
        const background = sharp(Buffer.from(mobPortraitBackgroundSvg(mob.family, 128)));
        const [metadata, corner, pixels, backgroundPixels] = await Promise.all([
          image.metadata(),
          image.clone().extract({ left: 0, top: 0, width: 1, height: 1 }).raw().toBuffer(),
          image.clone().raw().toBuffer(),
          background.raw().toBuffer(),
        ]);
        let subjectPixels = 0;
        for (let offset = 0; offset < pixels.length; offset += 4) {
          const difference =
            Math.abs(pixels[offset] - backgroundPixels[offset]) +
            Math.abs(pixels[offset + 1] - backgroundPixels[offset + 1]) +
            Math.abs(pixels[offset + 2] - backgroundPixels[offset + 2]);
          if (difference > 45) subjectPixels++;
        }
        return {
          metadata,
          cornerAlpha: corner[3],
          cornerBrightness: corner[0] + corner[1] + corner[2],
          subjectPixels,
        };
      }),
    );
    expect(
      portraits.every(({ metadata }) => metadata.width === 128 && metadata.height === 128),
    ).toBe(true);
    expect(portraits.every(({ cornerAlpha }) => cornerAlpha === 255)).toBe(true);
    expect(portraits.every(({ cornerBrightness }) => cornerBrightness > 0)).toBe(true);
    expect(portraits.every(({ subjectPixels }) => subjectPixels > 150)).toBe(true);
  });

  it('does not ship orphan portraits for removed or renamed mob templates', () => {
    const assets = readdirSync(resolve(process.cwd(), 'public/ui/mobs'))
      .filter((file) => !file.startsWith('.'))
      .sort();
    expect(assets).toEqual(
      Object.keys(MOBS)
        .filter((id) => targetPortraitUrl(id, true)?.startsWith('/ui/mobs/'))
        .map((id) => `${id}.webp`)
        .sort(),
    );
  });

  it('keeps corrected portraits synchronized with their current rendered models', () => {
    for (const [mobId, [visualKey, model, acceptedHash]] of Object.entries(CORRECTED_PORTRAITS)) {
      const mob = MOBS[mobId];
      expect(mob, `${mobId} fixture`).toBeDefined();
      const currentVisual = visualKeyFor({
        kind: 'mob',
        templateId: mobId,
        family: mob?.family,
      } as never);
      expect(currentVisual, `${mobId} visual key`).toBe(visualKey);
      expect(VISUALS[currentVisual]?.url, `${mobId} model`).toBe(model);
      const hash = createHash('sha256')
        .update(readFileSync(resolve(process.cwd(), `public/ui/mobs/${mobId}.webp`)))
        .digest('hex');
      expect(hash, `${mobId} rerender`).toBe(acceptedHash);
    }
  });

  it('keeps the class-body portraits synchronized with the body each one draws', () => {
    for (const [mobId, [visualKey, model, acceptedHash]] of Object.entries(CLASS_BODY_PORTRAITS)) {
      const mob = MOBS[mobId];
      expect(mob, `${mobId} fixture`).toBeDefined();
      const currentVisual = visualKeyFor({
        kind: 'mob',
        templateId: mobId,
        family: mob?.family,
      } as never);
      expect(currentVisual, `${mobId} visual key`).toBe(visualKey);
      expect(VISUALS[currentVisual]?.url, `${mobId} model`).toBe(model);
      expect(VISUALS[currentVisual]?.wocCharacter, `${mobId} class body`).toBeDefined();
      // a class body takes no entity tint: the template colour never reaches this render
      expect(VISUALS[currentVisual]?.tint, `${mobId} tint source`).toBeUndefined();
      const hash = createHash('sha256')
        .update(readFileSync(resolve(process.cwd(), `public/ui/mobs/${mobId}.webp`)))
        .digest('hex');
      expect(hash, `${mobId} rerender`).toBe(acceptedHash);
    }
  });

  it('keeps corrected tinted portraits synchronized with their live model and tint', () => {
    for (const [mobId, [visualKey, model, tint, tintStrength, acceptedHash]] of Object.entries(
      CORRECTED_TINTED_PORTRAITS,
    )) {
      const mob = MOBS[mobId];
      expect(mob, `${mobId} fixture`).toBeDefined();
      const currentVisual = visualKeyFor({
        kind: 'mob',
        templateId: mobId,
        family: mob?.family,
      } as never);
      expect(currentVisual, `${mobId} visual key`).toBe(visualKey);
      expect(VISUALS[currentVisual]?.url, `${mobId} model`).toBe(model);
      expect(VISUALS[currentVisual]?.tint, `${mobId} tint source`).toBe('entity');
      expect(VISUALS[currentVisual]?.tintStrength, `${mobId} tint strength`).toBe(tintStrength);
      expect(mob?.color, `${mobId} live tint`).toBe(tint);
      const hash = createHash('sha256')
        .update(readFileSync(resolve(process.cwd(), `public/ui/mobs/${mobId}.webp`)))
        .digest('hex');
      expect(hash, `${mobId} rerender`).toBe(acceptedHash);
    }
  });
});
