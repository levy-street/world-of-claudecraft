// The per-entity display status bits every nearby client reads off a player's
// dynamic record: /afk (`ak`), the World PvP flag (`pvp`), the World PvP
// bounty (`bty`), the King of the Hill bounty (`hbn`) and the hourly skill
// event bits (`hrt` hearts, `stc` tell, `stf` tell fill, `sca` dealt cast,
// `uns` unseen). Each rides only while set, so an entity without one
// serializes exactly as before the bit existed, and the dynamic record is
// re-sent whole, so an absent key means unset. Written into dynamicFields
// (server/game.ts); src/net/entity_status_wire.ts is the decode side. Keep the
// keys byte-identical on both sides.
import type { Entity } from '../src/sim/types';
import { writeEntityPresenceBits } from './entity_presence_wire';

/** Every key this emitter may write, for the unit pin. */
export const ENTITY_STATUS_KEYS = [
  'ak',
  'pvp',
  'bty',
  'hbn',
  'hrt',
  'stc',
  'stf',
  'sca',
  'uns',
] as const;

export function writeEntityStatusWire(e: Entity, out: Record<string, unknown>): void {
  writeEntityPresenceBits(out, e);
  if (e.bounty) out.bty = 1; // World PvP bounty bit: the blood-red name tag
  // Skill event hearts (src/sim/pvp/skill_events.ts): sent every tick while set,
  // so the overhead row and your own heart bar never lag a hit.
  if (e.eventHearts !== undefined) out.hrt = e.eventHearts;
  if (e.eventStance !== undefined) out.stc = e.eventStance; // Riposte / Rite of Tongues tell
  if (e.eventStanceFill !== undefined) out.stf = e.eventStanceFill; // the tell's bar fill
  if (e.eventCastId !== undefined) out.sca = e.eventCastId; // The Common Hand: the dealt cast
  if (e.eventUnseen) out.uns = 1; // Footprints in Ash: your own client only ever sees it
}
