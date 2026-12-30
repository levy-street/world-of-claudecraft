// The ranked-rift boss floor's light grade: which rig a generated rift floor
// settles (interior_light_rig.ts applyRiftLightRig).
//
// A generated floor keeps the crypt rig, tuned for a torch-lit nave. Three of the
// kit bosses' floors read as black at that grade (playtest round 5): Krellun's
// Sunken boss floor (dark blue stone, teal torches) left his tentacle arms and
// his own navy body as silhouettes on black, Durgan's Warcamp floor buried the
// duel's outsiders in shadow, and Ossenth's Boneyard lost his dark skeleton
// against its walls. Their boss floors take a themed lift instead:
// more fill (hemisphere and a little environment), a stronger rim on every
// lit body (the shared rim boost the PBR characters read), tinted to the
// boss's own palette. Uniforms only: no light, no material, no GPU producer.
//
// The grade lands on EVERY graphics preset (it is the rig, not a preset knob):
// readability of the boss and his adds is actionable information.
//
// A Buried Hoard vault runs the same templates but keeps its own room themes
// (hoard_room_kit.ts), so a vault seed never takes the grade. Pure: no Three,
// pinned by tests/rift_boss_room_light.test.ts.

import { vaultSeedTier } from '../sim/rift/vault_seed';

/** One boss floor's lifted grade (absolute values, replacing the crypt rig's). */
export interface RiftBossRoomGrade {
  sunIntensity: number;
  hemiIntensity: number;
  envIntensity: number;
  rimBoost: number;
  rimColor: number;
  sunColor: number;
  hemiSkyColor: number;
  hemiGroundColor: number;
}

/** What applyRiftLightRig settles for the current rift floor. */
export interface RiftLightRig {
  /** An authored set piece (the Infernal Citadel): its own brazier grade. */
  authored: boolean;
  /** A ranked kit boss floor's themed lift, or null for the crypt rig. */
  bossRoom: RiftBossRoomGrade | null;
}

export const RIFT_LIGHT_RIG_PLAIN: RiftLightRig = Object.freeze({
  authored: false,
  bossRoom: null,
});

/** Kit bosses whose floors are too dark on the crypt rig. The others (Emberforge
 *  braziers, Frostbound ice, Venomweald's green glow, Voidscar and Stormspire)
 *  already read. */
export const RIFT_BOSS_ROOM_GRADES: Readonly<Record<string, RiftBossRoomGrade>> = Object.freeze({
  // Krellun: a cold abyssal fill from above, a teal rim so the arms and his
  // body cut out of the dark water-stone.
  rift_boss_tide: Object.freeze({
    sunIntensity: 0.5,
    hemiIntensity: 0.46,
    envIntensity: 0.12,
    rimBoost: 3.6,
    rimColor: 0x46e0d2,
    sunColor: 0xcfeef0,
    hemiSkyColor: 0x6fa8b8,
    hemiGroundColor: 0x183a44,
  }),
  // Durgan: warm war-fire bounce, an ember rim on every fighter in the ring.
  rift_boss_brute: Object.freeze({
    sunIntensity: 0.48,
    hemiIntensity: 0.4,
    envIntensity: 0.1,
    rimBoost: 3.2,
    rimColor: 0xffb46a,
    sunColor: 0xffe2c0,
    hemiSkyColor: 0xb09880,
    hemiGroundColor: 0x3c2a1c,
  }),
  // Ossenth: a cold bone-pale fill and a soul-green rim, so the dark skeletal
  // boss and his risen adds stand off the Boneyard's shadowed walls.
  rift_boss_necro: Object.freeze({
    sunIntensity: 0.44,
    hemiIntensity: 0.36,
    envIntensity: 0.08,
    rimBoost: 3,
    rimColor: 0x8fe8b0,
    sunColor: 0xf0eadc,
    hemiSkyColor: 0x9a9a88,
    hemiGroundColor: 0x2c2820,
  }),
});

/** The slice of a generated floor the rule reads. */
export interface RiftLightFloor {
  authored?: boolean;
  spawns: readonly { templateId: string; boss?: boolean }[];
}

/** The rig for a generated rift floor of `seed`. */
export function riftLightRigFor(floor: RiftLightFloor, seed: number): RiftLightRig {
  const authored = floor.authored === true;
  if (authored || vaultSeedTier(seed) !== null) return { authored, bossRoom: null };
  let bossRoom: RiftBossRoomGrade | null = null;
  for (const s of floor.spawns) {
    if (!s.boss) continue;
    bossRoom = Object.hasOwn(RIFT_BOSS_ROOM_GRADES, s.templateId)
      ? RIFT_BOSS_ROOM_GRADES[s.templateId]
      : null;
    break;
  }
  return { authored, bossRoom };
}
