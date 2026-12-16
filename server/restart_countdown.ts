// The in-game restart countdown schedule a deploy triggers through
// POST /internal/restart-countdown (GameServer.startRestartCountdown).
//
// Every `text` is English server text the client re-localizes through
// RESTART_MESSAGES in src/ui/server_i18n.ts; a new step needs its row there.
// The deploy playbook waits for the duration the endpoint reports
// (`totalSeconds`), so changing the length here needs no deploy-side change.

export const RESTART_COUNTDOWN_TOTAL_SECONDS = 30 * 60;

export interface RestartCountdownStep {
  /** Seconds after the countdown starts. */
  readonly atSeconds: number;
  readonly text: string;
}

export const RESTART_COUNTDOWN_STEPS: readonly RestartCountdownStep[] = [
  { atSeconds: 0, text: 'Server restart in 30 minutes.' },
  { atSeconds: 600, text: 'Server restart in 20 minutes.' },
  { atSeconds: 900, text: 'Server restart in 15 minutes.' },
  { atSeconds: 1200, text: 'Server restart in 10 minutes.' },
  { atSeconds: 1500, text: 'Server restart in 5 minutes.' },
  { atSeconds: 1680, text: 'Server restart in 2 minutes.' },
  { atSeconds: 1740, text: 'Server restart in 1 minute.' },
  { atSeconds: 1770, text: 'Server restart in 30 seconds.' },
  { atSeconds: 1790, text: 'Server restart in 10 seconds.' },
  { atSeconds: RESTART_COUNTDOWN_TOTAL_SECONDS, text: 'Server restarting now.' },
];
