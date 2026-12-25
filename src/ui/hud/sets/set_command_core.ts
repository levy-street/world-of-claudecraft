// Pure halves of the saved-set UI: the `/set <name>` chat command and the gear
// summary a set apply reports. DOM-free and t()-free (the controller renders the
// keys), so a Vitest drives them with plain values.

import type { SavedLoadout } from '../../../sim/content/talents';
import { findSetIndex } from '../../../sim/progression/class_sets';
import type { SimEvent } from '../../../sim/types';
import type { TranslationKey } from '../../i18n';

/** `/set`, `/set <name>`, and nothing else (no `/setting`, no `/sets`). */
const SET_COMMAND_RE = /^\/set(?:\s+([\s\S]*))?$/i;

export type SetCommand =
  | { kind: 'notSet' }
  | { kind: 'usage' }
  | { kind: 'noSets' }
  | { kind: 'notFound'; name: string }
  | { kind: 'apply'; index: number };

/** Resolve a typed chat line against the saved sets. `notSet` means the line is
 *  not a `/set` command at all and belongs to the normal chat path. */
export function resolveSetCommand(line: string, sets: readonly SavedLoadout[]): SetCommand {
  const match = SET_COMMAND_RE.exec(line.trim());
  if (!match) return { kind: 'notSet' };
  const name = (match[1] ?? '').trim();
  if (sets.length === 0) return { kind: 'noSets' };
  if (!name) return { kind: 'usage' };
  const index = findSetIndex(sets, name);
  return index < 0 ? { kind: 'notFound', name } : { kind: 'apply', index };
}

export interface GearResultLine {
  key: TranslationKey;
  n: number;
  tone: 'notice' | 'shortfall';
}

type GearResult = Extract<SimEvent, { type: 'loadoutGearResult' }>;

/** One chat line per non-zero count: what came back, then each reason a piece did
 *  not, worded apart because each asks the player for a different fix. */
export function gearResultLines(ev: GearResult): GearResultLine[] {
  const rows: [TranslationKey, number, GearResultLine['tone']][] = [
    ['hudChrome.talents.gearRestored', ev.equipped, 'notice'],
    ['hudChrome.talents.gearNotHeld', ev.notHeld, 'shortfall'],
    ['hudChrome.talents.gearCopyGone', ev.copyGone, 'shortfall'],
    ['hudChrome.talents.gearTakenByOtherSlot', ev.takenByOtherSlot, 'shortfall'],
    ['hudChrome.talents.gearBlocked', ev.blocked ?? 0, 'shortfall'],
  ];
  return rows.filter(([, n]) => n > 0).map(([key, n, tone]) => ({ key, n, tone }));
}
