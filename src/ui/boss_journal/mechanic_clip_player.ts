// The boss guide's one clip player: a silent looping video with a play/pause
// button. The guide rebuilds its HTML on every click, so the element lives here
// and moves into the new slot. A clip that cannot load leaves the text alone.

import { FOCUS_KEY_ATTR } from '../focus_restore';
import { type MechanicClip, mechanicClipAutoplays } from './mechanic_clip_view';

export interface MechanicClipLabels {
  clip: string;
  play: string;
  pause: string;
}

export class MechanicClipPlayer {
  private clipId: string | null = null;
  private video: HTMLVideoElement | null = null;
  private button: HTMLButtonElement | null = null;
  private labels: MechanicClipLabels | null = null;
  /** What the player asked for; survives the pause a re-render causes. */
  private wantsPlay = false;
  private readonly failed = new Set<string>();

  constructor(private readonly doc: Document = document) {}

  mount(slot: HTMLElement, clip: MechanicClip, labels: MechanicClipLabels): void {
    if (this.failed.has(clip.id)) {
      slot.remove();
      return;
    }
    this.labels = labels;
    if (this.clipId !== clip.id || !this.video || !this.button) this.build(clip);
    if (!this.video || !this.button) return;
    this.video.setAttribute('aria-label', labels.clip);
    slot.replaceChildren(this.video, this.button);
    this.apply();
  }

  /** Stop and let go of the download. */
  destroy(): void {
    const { video } = this;
    this.clipId = null;
    this.video = null;
    this.button = null;
    this.wantsPlay = false;
    if (!video) return;
    video.pause();
    video.removeAttribute('src');
    video.load();
  }

  private build(clip: MechanicClip): void {
    this.destroy();
    this.clipId = clip.id;
    const video = this.doc.createElement('video');
    video.className = 'rbg-clip-video';
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = 'none';
    video.width = 640;
    video.height = 360;
    video.poster = clip.poster;
    video.src = clip.video;
    video.addEventListener('error', () => {
      if (this.video !== video) return;
      this.failed.add(clip.id);
      const slot = video.parentElement;
      this.destroy();
      slot?.remove();
    });
    const button = this.doc.createElement('button');
    button.type = 'button';
    button.className = 'rbg-clip-toggle';
    button.setAttribute(FOCUS_KEY_ATTR, 'clip');
    const toggle = (): void => {
      this.wantsPlay = !this.wantsPlay;
      this.apply();
    };
    button.addEventListener('click', toggle);
    video.addEventListener('click', toggle);
    this.video = video;
    this.button = button;
    const view = this.doc.defaultView;
    this.wantsPlay = mechanicClipAutoplays({
      reducedMotion: view?.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
      touch: this.doc.body.classList.contains('mobile-touch'),
    });
  }

  private apply(): void {
    const { video, button } = this;
    const labels = this.labels;
    if (!video || !button || !labels) return;
    const label = this.wantsPlay ? labels.pause : labels.play;
    button.setAttribute('aria-label', label);
    button.title = label;
    button.dataset.playing = String(this.wantsPlay);
    if (!this.wantsPlay) {
      video.pause();
      return;
    }
    video.play()?.catch(() => {
      // Autoplay refused, or the element moved again mid-start.
      if (this.video !== video || !video.isConnected || !video.paused) return;
      this.wantsPlay = false;
      this.apply();
    });
  }
}
