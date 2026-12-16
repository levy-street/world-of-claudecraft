// The deliberate page-close hook behind ClientWorld's t:'leaving' frame.
// pagehide fires when the page goes away on purpose (Alt+F4, a closed window or
// tab, Quit, a reload), so a live world PvP fight is forfeited there rather than
// on a bare socket drop. Hosts without a real window event target (Node, the
// headless env, test stubs that fake a partial `window`) get a no-op, so
// constructing a ClientWorld never throws outside a browser. A bare socket drop
// no longer forfeits (a network blip must not kill a player who is still playing),
// and ClientWorld.sendLeaving is a no-op once the session ended (sendLogout already
// said goodbye) or when the socket is not open.

/** Calls `onLeave` on pagehide; returns the matching unsubscribe. */
export function watchPageHide(onLeave: () => void): () => void {
  const target = typeof window === 'undefined' ? undefined : window;
  if (typeof target?.addEventListener !== 'function') return () => {};
  target.addEventListener('pagehide', onLeave);
  return () => {
    if (typeof target.removeEventListener === 'function') {
      target.removeEventListener('pagehide', onLeave);
    }
  };
}
