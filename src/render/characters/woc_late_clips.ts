// Clips a WOC body binds AFTER it is built: the fishing cast out and wait
// (fishing_pose.ts), shipped per fit in a library of their own
// (`woc_fishing_<fit>.glb`). They are kept out of `VisualDef.animUrls` on purpose:
// every animUrls file is entry-critical (woc_entry_core.ts) and gates a body's first
// draw, and the entry files carry a byte ceiling (tests/woc_entry_preload.test.ts).
//
// The first body of a fit asks for its file at background priority (the loader
// starts it only while nothing needed now is waiting), and every body of that fit
// binds the clips on the first frame they are resident. Until then a fishing cast
// plays the rig's generic cast clip, which is what CharacterVisual falls back to for
// any per-ability clip it holds no action for. Animation data only: no GPU work.
import type * as THREE from 'three';
import { loadGltf } from '../assets/loader';
import { FISH_CAST_CLIP, FISH_WAIT_CLIP } from './fishing_pose';
import type { WocFit } from './woc_armor_core';
import { wocFishingAnimsUrl } from './woc_keyed_animations';

/** The only clips a late library may bind: anything else a stale or wrong file
 *  carries is ignored, never handed a mixer action. */
export const LATE_CLIP_NAMES: readonly string[] = [FISH_CAST_CLIP, FISH_WAIT_CLIP];

/** Fetches one late library and hands back its clips. */
export type LateClipLoader = (url: string) => Promise<readonly THREE.AnimationClip[]>;

/** After a failed fetch, the next body of that fit may ask again this much later. */
export const LATE_CLIP_RETRY_MS = 60_000;

interface FitState {
  clips: readonly THREE.AnimationClip[] | null;
  pending: boolean;
  failedAt: number;
}

const defaultLoader: LateClipLoader = (url) =>
  loadGltf(url, { priority: 'background' }).then((gltf) => gltf.animations);

export class WocLateClips {
  private readonly fits = new Map<WocFit, FitState>();

  constructor(
    private readonly load: LateClipLoader = defaultLoader,
    private readonly now: () => number = () => performance.now(),
  ) {}

  /** The fit's late clips once resident, else null (and the fetch is under way). */
  clipsFor(fit: WocFit): readonly THREE.AnimationClip[] | null {
    let state = this.fits.get(fit);
    if (!state) {
      state = { clips: null, pending: false, failedAt: Number.NEGATIVE_INFINITY };
      this.fits.set(fit, state);
    }
    if (state.clips) return state.clips;
    if (state.pending || this.now() - state.failedAt < LATE_CLIP_RETRY_MS) return null;
    state.pending = true;
    const asked = state;
    this.load(wocFishingAnimsUrl(fit)).then(
      (clips) => {
        asked.clips = clips.filter((c) => LATE_CLIP_NAMES.includes(c.name));
        asked.pending = false;
      },
      () => {
        asked.pending = false;
        asked.failedAt = this.now();
      },
    );
    return null;
  }
}

/** Give each late clip an action on the body's mixer, leaving any it already binds.
 *  Returns how many were added. */
export function bindLateClipActions(
  actions: Map<string, THREE.AnimationAction>,
  mixer: THREE.AnimationMixer,
  clips: readonly THREE.AnimationClip[],
): number {
  let added = 0;
  for (const clip of clips) {
    if (actions.has(clip.name)) continue;
    actions.set(clip.name, mixer.clipAction(clip));
    added++;
  }
  return added;
}

/** The one shared registry every CharacterVisual reads. */
export const wocLateClips = new WocLateClips();
