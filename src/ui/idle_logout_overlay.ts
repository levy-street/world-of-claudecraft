// Idle-logout countdown: the server warns a player who has been inactive for
// 30 minutes (server/idle_logout.ts) and logs them out 60 seconds later unless
// they move. This veils the game in the same dark fade as the reconnect
// overlay and counts down, but unlike it never blocks input: the player has to
// be able to move to cancel, so the veil lets every pointer event through and
// takes no focus. It is a notice, not a dialog: there is no button.
//
// The countdown is display-only (the server holds the real deadline and sends
// the logout itself); a tick each second repaints the remaining seconds.

import type { IdleLogoutNotice } from '../net/idle_logout_wire';
import { formatNumber, t } from './i18n';
import { secondsUntilRetry } from './reconnect_status_core';

const OVERLAY_ID = 'idle-logout-overlay';
const TICK_MS = 1000;

let tickTimer: number | null = null;

export function showIdleLogoutOverlay(seconds: number): void {
  hideIdleLogoutOverlay();
  const deadlineMs = Date.now() + seconds * 1000;
  const el = document.createElement('div');
  el.id = OVERLAY_ID;
  el.className = 'fatal-overlay idle-logout-overlay';
  el.setAttribute('role', 'alert');
  const title = document.createElement('div');
  title.className = 'idle-logout-title';
  title.textContent = t('loading.idleLogoutTitle');
  const body = document.createElement('div');
  const hint = document.createElement('div');
  hint.className = 'fatal-overlay-status';
  hint.textContent = t('loading.idleLogoutHint');
  el.append(title, body, hint);
  document.body.appendChild(el);
  const render = () => {
    body.textContent = t('loading.idleLogoutBody', {
      seconds: formatNumber(secondsUntilRetry(deadlineMs, Date.now())),
    });
  };
  render();
  tickTimer = window.setInterval(render, TICK_MS);
}

export function hideIdleLogoutOverlay(): void {
  document.getElementById(OVERLAY_ID)?.remove();
  if (tickTimer !== null) {
    window.clearInterval(tickTimer);
    tickTimer = null;
  }
}

/** Route one server notice: open, close, or (on `out`) leave the world the
 *  same way the Log Out button does, via the caller's `logout`. */
export function applyIdleLogoutNotice(notice: IdleLogoutNotice, logout: () => void): void {
  if (notice.phase === 'warn') showIdleLogoutOverlay(notice.seconds);
  else if (notice.phase === 'clear') hideIdleLogoutOverlay();
  else logout();
}
