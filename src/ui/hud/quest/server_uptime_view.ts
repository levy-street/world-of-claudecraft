// The line an NpcDef.uptimeTeller speaks under the greeting: how long the realm has been up.
// DOM-free (registered in tests/architecture.test.ts UI_PURE_CORES).
//
// The clock is the sim's own (IWorld.worldQuestTime): it starts at zero when a realm process
// boots and every snapshot carries it, so online this is the server's uptime and offline the
// running world's age. It is sim time, so a stall the server loop discards is not counted:
// far below the whole minutes shown here.
import type { NpcDef } from '../../../sim/types';
import type { IWorld } from '../../../world_api';
import { elapsedText } from '../../duration_text';
import { t } from '../../i18n';

/** The spoken line, or null for an NPC that tells no uptime or a clock not yet received. */
export function serverUptimeLine(
  npc: Pick<NpcDef, 'uptimeTeller'> | undefined,
  world: Pick<IWorld, 'worldQuestTime'>,
): string | null {
  const seconds = world.worldQuestTime ?? 0;
  if (!npc?.uptimeTeller || !Number.isFinite(seconds) || seconds <= 0) return null;
  return seconds < 60
    ? t('hudChrome.serverUptime.justStarted')
    : t('hudChrome.serverUptime.line', { uptime: elapsedText(seconds) });
}
