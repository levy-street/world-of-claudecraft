// The filmed boss mechanic clips, one row per clip id
// (`<source>/<boss>/<mechanic>`). Written by scripts/mechanic_clips/capture.mjs:
// refilm a clip instead of editing its row.

export interface MechanicClipRow {
  /** Content-hashed file stem: `<file>.mp4` and `<file>.webp`. */
  file: string;
  /** Fingerprint of what happens in the scene (tests/mechanic_clips.test.ts). */
  behaviour: string;
  /** Fingerprint of what it looks like (scripts/mechanic_clips/looks.ts). */
  looks: string;
  /** Players see a published clip only; the dev client shows a filmed one too. */
  status: 'filmed' | 'published' | 'outdated';
}

export const MECHANIC_CLIPS: Readonly<Record<string, MechanicClipRow>> = {
  'raid/ignivar/apocalypse': {
    file: 'raid_ignivar_apocalypse.010b863a',
    behaviour: 'bb7d411f',
    looks: '07b08bb1',
    status: 'filmed',
  },
  'raid/ignivar/brand-of-the-pyre': {
    file: 'raid_ignivar_brand-of-the-pyre.61bb7d94',
    behaviour: '6eda8c5b',
    looks: '7ed84c4d',
    status: 'filmed',
  },
  'raid/ignivar/chains-of-the-forge': {
    file: 'raid_ignivar_chains-of-the-forge.9201958d',
    behaviour: '0e0d328c',
    looks: '7c98a6c4',
    status: 'filmed',
  },
  'raid/ignivar/forge-strike': {
    file: 'raid_ignivar_forge-strike.5b60cb32',
    behaviour: 'ac276103',
    looks: '9c5780b6',
    status: 'filmed',
  },
  'raid/ignivar/forge-wave': {
    file: 'raid_ignivar_forge-wave.eaf25ae6',
    behaviour: '7c0ff490',
    looks: 'bb223e3a',
    status: 'filmed',
  },
  'raid/ignivar/judgment-of-the-forge': {
    file: 'raid_ignivar_judgment-of-the-forge.be0c8fbd',
    behaviour: '6d4011cb',
    looks: 'b8a15b74',
    status: 'filmed',
  },
  'raid/ignivar/last-inferno': {
    file: 'raid_ignivar_last-inferno.4ca34f1e',
    behaviour: '2aabfdf7',
    looks: '0f8184e8',
    status: 'filmed',
  },
  'raid/ignivar/rain-of-cinders': {
    file: 'raid_ignivar_rain-of-cinders.f1d11580',
    behaviour: 'f7b27a5e',
    looks: 'd470cafb',
    status: 'filmed',
  },
  'raid/ignivar/revolving-inferno': {
    file: 'raid_ignivar_revolving-inferno.54315bda',
    behaviour: 'fb5f99e4',
    looks: 'e0eb7da2',
    status: 'filmed',
  },
  'raid/ignivar/searing-torrent': {
    file: 'raid_ignivar_searing-torrent.a8a2bdb8',
    behaviour: '0ebc0dfc',
    looks: 'a78aa737',
    status: 'filmed',
  },
  'raid/nythraxis/binding-sigil': {
    file: 'raid_nythraxis_binding-sigil.40ded840',
    behaviour: 'da2ac4da',
    looks: 'b48d6871',
    status: 'filmed',
  },
  'raid/nythraxis/bone-spike': {
    file: 'raid_nythraxis_bone-spike.aef9be3c',
    behaviour: '30ecaff5',
    looks: 'bfd098b3',
    status: 'filmed',
  },
  'raid/nythraxis/crown-endures': {
    file: 'raid_nythraxis_crown-endures.d06e22ac',
    behaviour: '28312c7b',
    looks: '076328be',
    status: 'filmed',
  },
  'raid/nythraxis/deathless-rage': {
    file: 'raid_nythraxis_deathless-rage.dbd7f36b',
    behaviour: '5c204954',
    looks: '018aadb9',
    status: 'filmed',
  },
  'raid/nythraxis/dread-curse': {
    file: 'raid_nythraxis_dread-curse.87e3aba3',
    behaviour: 'f087ba58',
    looks: '030c8824',
    status: 'filmed',
  },
  'raid/nythraxis/grave-eruption': {
    file: 'raid_nythraxis_grave-eruption.5eba3b7e',
    behaviour: 'c072afd6',
    looks: 'd94c3c04',
    status: 'filmed',
  },
  'raid/nythraxis/gravebreaker': {
    file: 'raid_nythraxis_gravebreaker.15571ceb',
    behaviour: 'f0f85311',
    looks: 'fe49f04f',
    status: 'filmed',
  },
  'raid/nythraxis/kings-wrath': {
    file: 'raid_nythraxis_kings-wrath.9203d757',
    behaviour: '68d7998c',
    looks: 'f9923f55',
    status: 'filmed',
  },
  'raid/nythraxis/soul-rend': {
    file: 'raid_nythraxis_soul-rend.5f496bc7',
    behaviour: '306edf4a',
    looks: 'e6266e9a',
    status: 'filmed',
  },
  'raid/varkhul/anvils-decree': {
    file: 'raid_varkhul_anvils-decree.19eb525c',
    behaviour: '3f481950',
    looks: '3c102f61',
    status: 'filmed',
  },
  'raid/varkhul/cinder-orbs': {
    file: 'raid_varkhul_cinder-orbs.fb238ce3',
    behaviour: 'e660d769',
    looks: 'd439971b',
    status: 'filmed',
  },
  'raid/varkhul/crucible-beam': {
    file: 'raid_varkhul_crucible-beam.43402ecb',
    behaviour: '47561521',
    looks: '3e14d218',
    status: 'filmed',
  },
  'raid/varkhul/forge-legion': {
    file: 'raid_varkhul_forge-legion.f6176f26',
    behaviour: '4f20903c',
    looks: '7cb47187',
    status: 'filmed',
  },
  'raid/varkhul/forgefather-frontal': {
    file: 'raid_varkhul_forgefather-frontal.6ec8d54a',
    behaviour: '7aa53cf7',
    looks: '1d433fa7',
    status: 'filmed',
  },
  'raid/varkhul/forgestorm': {
    file: 'raid_varkhul_forgestorm.d7fab4dd',
    behaviour: 'f5ef4cd7',
    looks: 'c3665785',
    status: 'filmed',
  },
  'raid/varkhul/makers-brand': {
    file: 'raid_varkhul_makers-brand.1ea6ef4b',
    behaviour: 'c9437f0d',
    looks: 'f93b99e8',
    status: 'filmed',
  },
  'raid/varkhul/masterpiece-unbound': {
    file: 'raid_varkhul_masterpiece-unbound.70c12634',
    behaviour: '4b342c6d',
    looks: '7ed641a1',
    status: 'filmed',
  },
  'raid/varkhul/masters-assembly': {
    file: 'raid_varkhul_masters-assembly.0c98941d',
    behaviour: '1a597fcf',
    looks: '65e97eed',
    status: 'filmed',
  },
  'raid/varkhul/shared-pyre': {
    file: 'raid_varkhul_shared-pyre.2a2ce559',
    behaviour: 'dadba5f2',
    looks: '05b824e4',
    status: 'filmed',
  },
  'raid/varkhul/tempering-ray': {
    file: 'raid_varkhul_tempering-ray.5ee54234',
    behaviour: '5dfe339e',
    looks: '8f08df83',
    status: 'filmed',
  },
  'raid/varkhul/worldfire': {
    file: 'raid_varkhul_worldfire.8dc8d103',
    behaviour: '8dd557b3',
    looks: '4dab74f5',
    status: 'filmed',
  },
};
