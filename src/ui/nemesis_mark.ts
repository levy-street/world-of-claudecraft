// Which enemy on screen is the player's Nemesis (sim/delves/nemesis.ts), and what it is
// called. The delve tracker sets the mark from the run it reads; the nameplate, the target
// frame and the crown (render/nemesis_crown.ts) look the entity up here, so no entity
// field has to cross the wire for it.

import { tEntity } from './entity_i18n';
import { type TranslationKey, t } from './i18n';

const EPITHETS = 8;

let markedId: number | null = null;

/** The Nemesis in the room, or null once there is none. */
export function setNemesisMark(entityId: number | null): void {
  markedId = entityId;
}

export function isNemesisEntity(entityId: number): boolean {
  return markedId === entityId;
}

/** The epithet an enemy goes by, always the same one for the same enemy. */
function epithet(mobId: string): string {
  let h = 0;
  for (let i = 0; i < mobId.length; i++) h = (h * 31 + mobId.charCodeAt(i)) >>> 0;
  return t(`hudChrome.descentPeaks.epithet.e${h % EPITHETS}` as TranslationKey);
}

/** "Ossuary Castellan the Unforgiven". */
export function nemesisName(mobId: string): string {
  return t('hudChrome.descentPeaks.nemesisName', {
    name: tEntity({ kind: 'mob', id: mobId, field: 'name' }),
    epithet: epithet(mobId),
  });
}

/** An enemy's shown name: its own, or its Nemesis name while it is marked. */
export function markedMobName(entityId: number, mobId: string, name: string): string {
  return isNemesisEntity(entityId) ? nemesisName(mobId) : name;
}
