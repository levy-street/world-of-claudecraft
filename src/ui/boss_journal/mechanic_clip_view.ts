// Which clip a boss guide mechanic shows and how it starts. Pure: the DOM half
// is mechanic_clip_player.ts.

import { MECHANIC_CLIPS, type MechanicClipRow } from './mechanic_clip_manifest';

/** Clips live outside the repo and the app builds, under content-hashed names. */
const CLIP_HOST = 'https://updates.worldofclaudecraft.com/mechanic-clips/';
/** The capture tool's output folder, which only the dev server serves. */
const LOCAL_CLIPS = '/tmp/mechanic_clips/';

export interface MechanicClip {
  id: string;
  video: string;
  poster: string;
}

export function mechanicClipId(
  source: { kind: 'raid' | 'dungeon'; id: string },
  boss: string,
  mechanic: string,
): string {
  return `${source.kind === 'raid' ? 'raid' : source.id}/${boss}/${mechanic}`;
}

/** Null when there is nothing to show: the guide then reads as plain text. */
export function mechanicClipFor(
  id: string,
  local: boolean,
  clips: Readonly<Record<string, MechanicClipRow>> = MECHANIC_CLIPS,
): MechanicClip | null {
  const row = Object.hasOwn(clips, id) ? clips[id] : undefined;
  if (!row || row.status === 'outdated' || (!local && row.status !== 'published')) return null;
  const base = (local ? LOCAL_CLIPS : CLIP_HOST) + row.file;
  return { id, video: `${base}.mp4`, poster: `${base}.webp` };
}

/** Touch screens and reduced motion wait for a tap, which also saves data. */
export function mechanicClipAutoplays(host: { reducedMotion: boolean; touch: boolean }): boolean {
  return !host.reducedMotion && !host.touch;
}
