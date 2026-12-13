// The pagehide hook behind the page-close forfeit (src/net/page_hide_watch.ts):
// a real window gets one listener and a working unsubscribe, and a host with no
// window event target (Node, headless, partial test stubs) gets a safe no-op.
import { afterEach, expect, it, vi } from 'vitest';
import { watchPageHide } from '../src/net/page_hide_watch';

afterEach(() => vi.unstubAllGlobals());

it('subscribes to pagehide and unsubscribes the same listener', () => {
  const listeners = new Map<string, () => void>();
  const add = vi.fn((type: string, fn: () => void) => listeners.set(type, fn));
  const remove = vi.fn((type: string) => listeners.delete(type));
  vi.stubGlobal('window', { addEventListener: add, removeEventListener: remove });
  const onLeave = vi.fn();
  const stop = watchPageHide(onLeave);
  expect(add).toHaveBeenCalledWith('pagehide', onLeave);
  listeners.get('pagehide')?.();
  expect(onLeave).toHaveBeenCalledTimes(1);
  stop();
  expect(remove).toHaveBeenCalledWith('pagehide', onLeave);
  expect(listeners.has('pagehide')).toBe(false);
});

it('is a no-op for a window stub without an event target', () => {
  vi.stubGlobal('window', {});
  const stop = watchPageHide(() => {});
  expect(() => stop()).not.toThrow();
});

it('is a no-op with no window at all', () => {
  vi.stubGlobal('window', undefined);
  const stop = watchPageHide(() => {});
  expect(() => stop()).not.toThrow();
});
