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

  it.each(['game', 'system'])('waits for a click with reduced motion set in the %s', (where) => {
    if (where === 'game') document.body.className = 'reduce-motion';
    else {
      vi.spyOn(window, 'matchMedia').mockImplementation(
        (query) =>
          ({ matches: query === '(prefers-reduced-motion: reduce)' }) as unknown as MediaQueryList,
      );
    }
    player.mount(slot(), clip('a'), labels);
    expect(play).not.toHaveBeenCalled();
    expect(button().getAttribute('aria-label')).toBe('Play clip');
  });

  it('downloads nothing before it plays, and stays inside the page on a phone', () => {
    player.mount(slot(), clip('a'), labels);
    expect(video()?.preload).toBe('none');
    expect(video()?.playsInline).toBe(true);
  });

  it('offers play again when the browser refuses to start', async () => {
    play.mockRejectedValue(new Error('refused'));
    player.mount(slot(), clip('a'), labels);
    await vi.waitFor(() => expect(button().getAttribute('aria-label')).toBe('Play clip'));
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
    // Until the guide is closed and opened again.
    player.reset();
    player.mount(slot(), clip('a'), labels);
    expect(video()).not.toBeNull();
  });

  it('reports lost focus only when the failed clip held it', () => {
    const lost = vi.fn();
    player = new MechanicClipPlayer(document, lost);
    player.mount(slot(), clip('a'), labels);
    video()?.dispatchEvent(new Event('error'));
    expect(lost).not.toHaveBeenCalled();
    player.mount(slot(), clip('b'), labels);
    button().focus();
    video()?.dispatchEvent(new Event('error'));
    expect(lost).toHaveBeenCalledOnce();
  });

  it('lets go of the download when destroyed', () => {
    player.mount(slot(), clip('a'), labels);
    const element = video();
    player.destroy();
    expect(element?.hasAttribute('src')).toBe(false);
  });
});
