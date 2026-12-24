// The published boss mechanic clips, one row per clip id
// (`<source>/<boss>/<mechanic>`). Written by scripts/mechanic_clips/capture.mjs:
// refilm a clip instead of editing its row.

export interface MechanicClipRow {
  /** Content-hashed file stem: `<file>.mp4` and `<file>.webp`. */
  file: string;
  /** Fingerprint of what happens in the scene (tests/mechanic_clips.test.ts). */
  behaviour: string;
  /** Uploaded to the clip host. Until then only the dev client shows it. */
  published: boolean;
}

export const MECHANIC_CLIPS: Readonly<Record<string, MechanicClipRow>> = {
  'raid/nythraxis/binding-sigil': {
    file: 'raid_nythraxis_binding-sigil.a2b525f6',
    behaviour: 'da2ac4da',
    published: false,
  },
  'raid/nythraxis/bone-spike': {
    file: 'raid_nythraxis_bone-spike.a7a23588',
    behaviour: '30ecaff5',
    published: false,
  },
  'raid/nythraxis/crown-endures': {
    file: 'raid_nythraxis_crown-endures.499d2f28',
    behaviour: '28312c7b',
    published: false,
  },
  'raid/nythraxis/deathless-rage': {
    file: 'raid_nythraxis_deathless-rage.efc212fd',
    behaviour: '5c204954',
    published: false,
  },
  'raid/nythraxis/dread-curse': {
    file: 'raid_nythraxis_dread-curse.3e62f202',
    behaviour: 'f087ba58',
    published: false,
  },
  'raid/nythraxis/grave-eruption': {
    file: 'raid_nythraxis_grave-eruption.8c718385',
    behaviour: 'c072afd6',
    published: false,
  },
  'raid/nythraxis/gravebreaker': {
    file: 'raid_nythraxis_gravebreaker.3477a301',
    behaviour: 'f0f85311',
    published: false,
  },
  'raid/nythraxis/kings-wrath': {
    file: 'raid_nythraxis_kings-wrath.521923c8',
    behaviour: '68d7998c',
    published: false,
  },
  'raid/nythraxis/soul-rend': {
    file: 'raid_nythraxis_soul-rend.4e49145a',
    behaviour: '306edf4a',
    published: false,
  },
};
