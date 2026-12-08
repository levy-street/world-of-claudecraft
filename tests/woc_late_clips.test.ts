import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FISH_CAST_CLIP, FISH_WAIT_CLIP } from '../src/render/characters/fishing_pose';
import { wocFishingAnimsUrl } from '../src/render/characters/woc_keyed_animations';
import {
  bindLateClipActions,
  LATE_CLIP_RETRY_MS,
  type LateClipLoader,
  WocLateClips,
} from '../src/render/characters/woc_late_clips';

const clip = (name: string) => new THREE.AnimationClip(name, 1, []);

/** A loader the test settles by hand. */
function manualLoader() {
  const asked: string[] = [];
  let settle: { resolve: (c: THREE.AnimationClip[]) => void; reject: (e: Error) => void } | null =
    null;
  const load: LateClipLoader = (url) => {
    asked.push(url);
    return new Promise((resolve, reject) => {
      settle = { resolve, reject };
    });
  };
  return {
    asked,
    load,
    resolve: (c: THREE.AnimationClip[]) => settle?.resolve(c),
    reject: () => settle?.reject(new Error('gone')),
  };
}
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('the late fishing clips', () => {
  it('fetch once per fit, after the first body asks, and answer null until resident', async () => {
    const l = manualLoader();
    const late = new WocLateClips(l.load, () => 0);
    expect(l.asked).toEqual([]);
    // A body built before the file arrives: nothing yet, one fetch under way.
    expect(late.clipsFor('male')).toBeNull();
    expect(late.clipsFor('male')).toBeNull();
    expect(l.asked).toEqual([wocFishingAnimsUrl('male')]);
    const clips = [clip(FISH_CAST_CLIP), clip(FISH_WAIT_CLIP)];
    l.resolve(clips);
    await flush();
    // The frame after it lands, and for every body built later.
    expect(late.clipsFor('male')).toEqual(clips);
    expect(late.clipsFor('male')).toBe(late.clipsFor('male'));
    expect(l.asked).toHaveLength(1);
    // The other fit has its own file.
    expect(late.clipsFor('female')).toBeNull();
    expect(l.asked).toEqual([wocFishingAnimsUrl('male'), wocFishingAnimsUrl('female')]);
  });

  it('take only the named fishing clips from the file, whatever else it carries', async () => {
    const l = manualLoader();
    const late = new WocLateClips(l.load, () => 0);
    late.clipsFor('male');
    l.resolve([clip('Jump_Land'), clip(FISH_WAIT_CLIP), clip('Woc_Idle'), clip(FISH_CAST_CLIP)]);
    await flush();
    expect(late.clipsFor('male')?.map((c) => c.name)).toEqual([FISH_WAIT_CLIP, FISH_CAST_CLIP]);
  });

  it('wait a minute after a failed fetch before asking again', async () => {
    let now = 1000;
    const l = manualLoader();
    const late = new WocLateClips(l.load, () => now);
    expect(late.clipsFor('female')).toBeNull();
    l.reject();
    await flush();
    now += LATE_CLIP_RETRY_MS - 1;
    expect(late.clipsFor('female')).toBeNull();
    expect(l.asked).toHaveLength(1);
    now += 1;
    expect(late.clipsFor('female')).toBeNull();
    expect(l.asked).toHaveLength(2);
  });

  it('bind each clip once on the body mixer, leaving any action it already has', () => {
    const mixer = new THREE.AnimationMixer(new THREE.Object3D());
    const idle = mixer.clipAction(clip('Woc_Idle'));
    const actions = new Map([['Woc_Idle', idle]]);
    const clips = [clip(FISH_CAST_CLIP), clip(FISH_WAIT_CLIP)];
    expect(bindLateClipActions(actions, mixer, clips)).toBe(2);
    expect([...actions.keys()].sort()).toEqual([FISH_CAST_CLIP, FISH_WAIT_CLIP, 'Woc_Idle'].sort());
    expect(actions.get(FISH_WAIT_CLIP)?.getClip()).toBe(clips[1]);
    expect(bindLateClipActions(actions, mixer, clips)).toBe(0);
    expect(actions.get('Woc_Idle')).toBe(idle);
  });

  it('are bound by the visual each frame until resident, and a fishing cast without them falls back', () => {
    const visual = readFileSync('src/render/characters/visual.ts', 'utf8');
    // Checked from the per-frame rod sync, so a body built before the file binds it later.
    expect(visual).toMatch(
      /private syncFishingRod\(dt: number, rodSkinId: string \| null\): void \{\s*if \(!this\.lateClipsBound && this\.def\.wocCharacter\)/,
    );
    // The cast base state falls through a missing per-ability action to the generic cast.
    expect(visual).toMatch(
      /c\.castByAbility\?\.\[this\.castingAbility\][^?]*\?\?\s*this\.action\(c\.cast\)/,
    );
  });
});
