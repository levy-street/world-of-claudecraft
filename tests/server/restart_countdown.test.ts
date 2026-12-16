import { describe, expect, it } from 'vitest';
import {
  RESTART_COUNTDOWN_STEPS,
  RESTART_COUNTDOWN_TOTAL_SECONDS,
} from '../../server/restart_countdown';
import { supportedLanguages } from '../../src/ui/i18n';
import { RESTART_MESSAGES } from '../../src/ui/server_i18n';

describe('restart countdown schedule', () => {
  it('gives players a 30-minute warning', () => {
    expect(RESTART_COUNTDOWN_TOTAL_SECONDS).toBe(1800);
    expect(RESTART_COUNTDOWN_STEPS[0]).toEqual({
      atSeconds: 0,
      text: 'Server restart in 30 minutes.',
    });
  });

  it('runs in strictly increasing order and ends with the restart at the total', () => {
    const times = RESTART_COUNTDOWN_STEPS.map((step) => step.atSeconds);
    for (let i = 1; i < times.length; i++) expect(times[i]).toBeGreaterThan(times[i - 1]);
    const last = RESTART_COUNTDOWN_STEPS[RESTART_COUNTDOWN_STEPS.length - 1];
    expect(last).toEqual({
      atSeconds: RESTART_COUNTDOWN_TOTAL_SECONDS,
      text: 'Server restarting now.',
    });
  });

  it('announces each "in N minutes/seconds" step exactly that long before the restart', () => {
    for (const step of RESTART_COUNTDOWN_STEPS) {
      const m = /^Server restart in (\d+) (minute|minutes|second|seconds)\.$/.exec(step.text);
      if (!m) continue;
      const seconds = Number(m[1]) * (m[2].startsWith('minute') ? 60 : 1);
      expect(RESTART_COUNTDOWN_TOTAL_SECONDS - step.atSeconds, step.text).toBe(seconds);
    }
  });

  it('has a localized row in every supported language for every step', () => {
    for (const step of RESTART_COUNTDOWN_STEPS) {
      const row = RESTART_MESSAGES[step.text];
      expect(row, step.text).toBeDefined();
      for (const lang of supportedLanguages) {
        expect(row[lang], `${lang}: ${step.text}`).toBeTruthy();
      }
    }
  });
});
