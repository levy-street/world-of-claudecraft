import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FINDER_ACTIVITY_CATALOGUE } from '../src/sim/content/dungeon_finder';
import { activitySceneUrl } from '../src/ui/dungeon_activity_art';
import { expeditionImageUrl } from '../src/ui/hud/expeditions/expedition_art';

describe('expedition art', () => {
  it('uses shipped art for every advertised dungeon, with a safe unknown fallback', () => {
    // The whole catalogue: a row authored ahead of its launch (the Smith's
    // Heart) already carries its card art.
    for (const activity of FINDER_ACTIVITY_CATALOGUE) {
      expect(activitySceneUrl(activity.dungeonId), activity.id).not.toBe('/ui/chrome/dfinder.webp');
      expect(expeditionImageUrl(activity.dungeonId)).toBe(activitySceneUrl(activity.dungeonId));
      expect(existsSync(`public${expeditionImageUrl(activity.dungeonId)}`)).toBe(true);
      expect(existsSync(`public${activitySceneUrl(activity.dungeonId)}`)).toBe(true);
    }
    expect(expeditionImageUrl('../untrusted')).toBe('/ui/chrome/dfinder.webp');
    expect(expeditionImageUrl('__proto__')).toBe('/ui/chrome/dfinder.webp');
    expect(activitySceneUrl('../untrusted')).toBe('/ui/chrome/dfinder.webp');
    expect(activitySceneUrl('__proto__')).toBe('/ui/chrome/dfinder.webp');
  });
});
