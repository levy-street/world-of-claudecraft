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
    file: 'raid_ignivar_apocalypse.684ada77',
    behaviour: 'bb7d411f',
    looks: '07b08bb1',
    status: 'filmed',
  },
  'raid/ignivar/brand-of-the-pyre': {
    file: 'raid_ignivar_brand-of-the-pyre.bf9d91ab',
    behaviour: '6eda8c5b',
    looks: '7ed84c4d',
    status: 'filmed',
  },
  'raid/ignivar/chains-of-the-forge': {
    file: 'raid_ignivar_chains-of-the-forge.cbf88d64',
    behaviour: '0e0d328c',
    looks: '7c98a6c4',
    status: 'filmed',
  },
  'raid/ignivar/forge-strike': {
    file: 'raid_ignivar_forge-strike.fa02d667',
    behaviour: 'ac276103',
    looks: '9c5780b6',
    status: 'filmed',
  },
  'raid/ignivar/forge-wave': {
    file: 'raid_ignivar_forge-wave.ebb64d97',
    behaviour: '7c0ff490',
    looks: 'bb223e3a',
    status: 'filmed',
  },
  'raid/ignivar/judgment-of-the-forge': {
    file: 'raid_ignivar_judgment-of-the-forge.2b396da8',
    behaviour: '6d4011cb',
    looks: 'b8a15b74',
    status: 'filmed',
  },
  'raid/ignivar/last-inferno': {
    file: 'raid_ignivar_last-inferno.d1483c0d',
    behaviour: '2aabfdf7',
    looks: '0f8184e8',
    status: 'filmed',
  },
  'raid/ignivar/rain-of-cinders': {
    file: 'raid_ignivar_rain-of-cinders.436bed80',
    behaviour: 'f7b27a5e',
    looks: 'd470cafb',
    status: 'filmed',
  },
  'raid/ignivar/revolving-inferno': {
    file: 'raid_ignivar_revolving-inferno.c0d789a8',
    behaviour: 'fb5f99e4',
    looks: 'e0eb7da2',
    status: 'filmed',
  },
  'raid/ignivar/searing-torrent': {
    file: 'raid_ignivar_searing-torrent.2932daa8',
    behaviour: '0ebc0dfc',
    looks: 'a78aa737',
    status: 'filmed',
  },
  'raid/nythraxis/binding-sigil': {
    file: 'raid_nythraxis_binding-sigil.a2b525f6',
    behaviour: 'da2ac4da',
    looks: 'b48d6871',
    status: 'filmed',
  },
  'raid/nythraxis/bone-spike': {
    file: 'raid_nythraxis_bone-spike.a7a23588',
    behaviour: '30ecaff5',
    looks: 'bfd098b3',
    status: 'filmed',
  },
  'raid/nythraxis/crown-endures': {
    file: 'raid_nythraxis_crown-endures.499d2f28',
    behaviour: '28312c7b',
    looks: '076328be',
    status: 'filmed',
  },
  'raid/nythraxis/deathless-rage': {
    file: 'raid_nythraxis_deathless-rage.efc212fd',
    behaviour: '5c204954',
    looks: '018aadb9',
    status: 'filmed',
  },
  'raid/nythraxis/dread-curse': {
    file: 'raid_nythraxis_dread-curse.3e62f202',
    behaviour: 'f087ba58',
    looks: '030c8824',
    status: 'filmed',
  },
  'raid/nythraxis/grave-eruption': {
    file: 'raid_nythraxis_grave-eruption.8c718385',
    behaviour: 'c072afd6',
    looks: 'd94c3c04',
    status: 'filmed',
  },
  'raid/nythraxis/gravebreaker': {
    file: 'raid_nythraxis_gravebreaker.3477a301',
    behaviour: 'f0f85311',
    looks: 'fe49f04f',
    status: 'filmed',
  },
  'raid/nythraxis/kings-wrath': {
    file: 'raid_nythraxis_kings-wrath.521923c8',
    behaviour: '68d7998c',
    looks: 'f9923f55',
    status: 'filmed',
  },
  'raid/nythraxis/soul-rend': {
    file: 'raid_nythraxis_soul-rend.4e49145a',
    behaviour: '306edf4a',
    looks: 'e6266e9a',
    status: 'filmed',
  },
  'raid/varkhul/anvils-decree': {
    file: 'raid_varkhul_anvils-decree.fbf313da',
    behaviour: '3f481950',
    looks: '3c102f61',
    status: 'filmed',
  },
  'raid/varkhul/cinder-orbs': {
    file: 'raid_varkhul_cinder-orbs.e5ec1469',
    behaviour: 'e660d769',
    looks: 'd439971b',
    status: 'filmed',
  },
  'raid/varkhul/crucible-beam': {
    file: 'raid_varkhul_crucible-beam.66f87059',
    behaviour: '47561521',
    looks: '3e14d218',
    status: 'filmed',
  },
  'raid/varkhul/forge-legion': {
    file: 'raid_varkhul_forge-legion.03afb8f9',
    behaviour: '4f20903c',
    looks: '7cb47187',
    status: 'filmed',
  },
  'raid/varkhul/forgefather-frontal': {
    file: 'raid_varkhul_forgefather-frontal.202c7b9a',
    behaviour: '7aa53cf7',
    looks: '1d433fa7',
    status: 'filmed',
  },
  'raid/varkhul/forgestorm': {
    file: 'raid_varkhul_forgestorm.52a464d3',
    behaviour: 'f5ef4cd7',
    looks: 'c3665785',
    status: 'filmed',
  },
  'raid/varkhul/makers-brand': {
    file: 'raid_varkhul_makers-brand.fe7d2530',
    behaviour: 'c9437f0d',
    looks: 'f93b99e8',
    status: 'filmed',
  },
  'raid/varkhul/masterpiece-unbound': {
    file: 'raid_varkhul_masterpiece-unbound.652d46d7',
    behaviour: '4b342c6d',
    looks: '7ed641a1',
    status: 'filmed',
  },
  'raid/varkhul/masters-assembly': {
    file: 'raid_varkhul_masters-assembly.fcd49c86',
    behaviour: '1a597fcf',
    looks: '65e97eed',
    status: 'filmed',
  },
  'raid/varkhul/shared-pyre': {
    file: 'raid_varkhul_shared-pyre.99984a98',
    behaviour: 'dadba5f2',
    looks: '05b824e4',
    status: 'filmed',
  },
  'raid/varkhul/tempering-ray': {
    file: 'raid_varkhul_tempering-ray.84ee9c7b',
    behaviour: '5dfe339e',
    looks: '8f08df83',
    status: 'filmed',
  },
  'raid/varkhul/worldfire': {
    file: 'raid_varkhul_worldfire.1b4adcdd',
    behaviour: '8dd557b3',
    looks: '4dab74f5',
    status: 'filmed',
  },
};
