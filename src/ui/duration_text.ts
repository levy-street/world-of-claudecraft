// The one multi-unit duration phrase for the money surfaces: days, hours,
// minutes, or seconds through the Intl unit formatter (each locale's plural
// rules apply). Auction and settlement windows span days and a buy-now
// cooldown spans half an hour, and a raw formatDuration renders those as
// tens of thousands of seconds ("Try again in 1,800 seconds"). Truncating
// on purpose: these are courtesy figures beside a server-enforced deadline,
// and "1 hour" for 5,400 seconds is the established Exchange reading.
//
// DOM-free (registered in tests/architecture.test.ts UI_PURE_CORES).

import { formatDuration, formatList, formatNumber } from './i18n';

const unit = (value: number, unitName: 'day' | 'hour' | 'minute'): string =>
  formatNumber(value, { style: 'unit', unit: unitName, unitDisplay: 'long' });

/** Seconds as the largest whole unit that fits: 2+ days, hours, minutes,
 *  else Intl seconds. Negative or fractional input rounds up to a whole
 *  second first (a countdown never shows a negative figure). */
export function durationText(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  if (s >= 172_800) return unit(Math.floor(s / 86_400), 'day');
  if (s >= 3_600) return unit(Math.floor(s / 3_600), 'hour');
  if (s >= 60) return unit(Math.floor(s / 60), 'minute');
  return formatDuration(s);
}

/** An elapsed time in days, hours and whole minutes ("2 days, 14 hours, and 16
 *  minutes"), zero parts left out. Never rounds up: the time has not passed yet. */
export function elapsedText(seconds: number): string {
  const minutes = Math.max(0, Math.floor(seconds / 60));
  const parts: string[] = [];
  const days = Math.floor(minutes / 1_440);
  const hours = Math.floor((minutes % 1_440) / 60);
  if (days > 0) parts.push(unit(days, 'day'));
  if (hours > 0) parts.push(unit(hours, 'hour'));
  if (minutes % 60 > 0 || parts.length === 0) parts.push(unit(minutes % 60, 'minute'));
  return formatList(parts);
}
