import { describe, expect, it } from 'vitest';
import {
  mechanicClipAutoplays,
  mechanicClipFor,
  mechanicClipId,
} from '../src/ui/boss_journal/mechanic_clip_view';

const row = {
  file: 'raid_nythraxis_soul-rend.0a1b2c3d',
  behaviour: 'x',
  looks: 'y',
  status: 'filmed',
} as const;

describe('mechanic clips in the boss guide', () => {
  it('names a clip by source, boss and mechanic', () => {
    expect(mechanicClipId({ kind: 'raid', id: 'raid' }, 'nythraxis', 'soul-rend')).toBe(
      'raid/nythraxis/soul-rend',
    );
    expect(mechanicClipId({ kind: 'dungeon', id: 'hollow_crypt' }, 'marrow', 'toll')).toBe(
      'hollow_crypt/marrow/toll',
    );
  });

  it('shows an unpublished clip in the dev client only', () => {
    const clips = { a: row, b: { ...row, status: 'published' } as const };
    expect(mechanicClipFor('a', false, clips)).toBeNull();
    expect(mechanicClipFor('a', true, clips)?.video).toBe(`/tmp/mechanic_clips/${row.file}.mp4`);
    expect(mechanicClipFor('b', false, clips)).toEqual({
      id: 'b',
      video: `https://updates.worldofclaudecraft.com/mechanic-clips/${row.file}.mp4`,
      poster: `https://updates.worldofclaudecraft.com/mechanic-clips/${row.file}.webp`,
    });
  });

  it('hides an outdated clip everywhere', () => {
    const clips = { a: { ...row, status: 'outdated' } as const };
    expect(mechanicClipFor('a', false, clips)).toBeNull();
    expect(mechanicClipFor('a', true, clips)).toBeNull();
  });

  it('has no clip for an unknown id, an inherited property name included', () => {
    expect(mechanicClipFor('raid/nythraxis/nope', true, {})).toBeNull();
    expect(mechanicClipFor('constructor', true, {})).toBeNull();
  });

  it('waits for a tap on touch screens and under reduced motion', () => {
    expect(mechanicClipAutoplays({ reducedMotion: false, touch: false })).toBe(true);
    expect(mechanicClipAutoplays({ reducedMotion: true, touch: false })).toBe(false);
    expect(mechanicClipAutoplays({ reducedMotion: false, touch: true })).toBe(false);
  });
});
