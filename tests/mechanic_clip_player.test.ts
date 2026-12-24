// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MechanicClipPlayer } from '../src/ui/boss_journal/mechanic_clip_player';

const clip = (id: string) => ({ id, video: `/${id}.mp4`, poster: `/${id}.webp` });
const labels = { clip: 'Clip of Soul Rend', play: 'Play clip', pause: 'Pause clip' };

describe('MechanicClipPlayer', () => {
  let player: MechanicClipPlayer;
  let play: ReturnType<typeof vi.spyOn>;
  let pause: ReturnType<typeof vi.spyOn>;

  const slot = (): HTMLElement => {
    document.body.innerHTML = '<div id="slot"></div>';
    return document.querySelector<HTMLElement>('#slot') as HTMLElement;
  };
  const video = () => document.querySelector('video');
  const button = () => document.querySelector('button') as HTMLButtonElement;

  beforeEach(() => {
    document.body.className = '';
    play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
    player = new MechanicClipPlayer();
  });
  afterEach(() => vi.restoreAllMocks());

  it('plays a silent loop at once on desktop and can be paused', () => {
    player.mount(slot(), clip('a'), labels);
    expect(video()?.muted).toBe(true);
    expect(video()?.loop).toBe(true);
    expect(video()?.getAttribute('aria-label')).toBe('Clip of Soul Rend');
    expect(play).toHaveBeenCalledOnce();
    expect(button().getAttribute('aria-label')).toBe('Pause clip');
    pause.mockClear();
    button().click();
    expect(pause).toHaveBeenCalledOnce();
    expect(button().getAttribute('aria-label')).toBe('Play clip');
  });

  it('waits for a tap on a touch screen', () => {
    document.body.className = 'mobile-touch';
    player.mount(slot(), clip('a'), labels);
    expect(play).not.toHaveBeenCalled();
    button().click();
    expect(play).toHaveBeenCalledOnce();
  });

  it('keeps the element and the pause when the guide rebuilds its HTML', () => {
    player.mount(slot(), clip('a'), labels);
    const first = video();
    button().click();
    play.mockClear();
    player.mount(slot(), clip('a'), labels);
    expect(video()).toBe(first);
    expect(play).not.toHaveBeenCalled();
    player.mount(slot(), clip('b'), labels);
    expect(video()).not.toBe(first);
  });

  it('removes a clip that cannot load, and does not try it again', () => {
    player.mount(slot(), clip('a'), labels);
    video()?.dispatchEvent(new Event('error'));
    expect(document.querySelector('#slot')).toBeNull();
    player.mount(slot(), clip('a'), labels);
    expect(document.querySelector('#slot')).toBeNull();
  });

  it('lets go of the download when destroyed', () => {
    player.mount(slot(), clip('a'), labels);
    const element = video();
    player.destroy();
    expect(element?.hasAttribute('src')).toBe(false);
  });
});
