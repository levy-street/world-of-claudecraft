// The look of the rest floor merchant (sim/content/delves/rest_merchant.ts), written as
// the character creator's own design code. An entity that is not him keeps the look of
// its template (npc_looks.ts).

import { isRestMerchant } from '../../sim/content/delves/rest_merchant';
import type { Entity } from '../../sim/types';
import { decodeDesignCode } from './design_code_core';
import { type NpcLook, npcLookFor } from './npc_looks';

const DESIGN_CODE =
  'WOC1; body=male; size=95; skin=120/100/50; eyecol=0/100/50; haircol=0/100/50; ' +
  'browcol=0/100/50; headhair=mohawk; headbeard=handlebar; headnose=default; ' +
  'headmouth=smirk; headbrows=default; headears=pointed; headeyes=default; ' +
  'headpiercing=none; headshape=eyeSpacing:100,eyeSize:-36,eyeTilt:100,browHeight:-100,chinWidth:0';

let look: NpcLook | null = null;

function merchantLook(): NpcLook | null {
  if (!look) {
    const decoded = decodeDesignCode(DESIGN_CODE);
    if (decoded.ok) look = { cls: 'rogue', app: decoded.appearance, props: 'none' };
  }
  return look;
}

/** The authored look an entity wears: the merchant's, else its template's. */
export function npcLookOf(e: Pick<Entity, 'templateId' | 'kind' | 'name'>): NpcLook | null {
  return (isRestMerchant(e) ? merchantLook() : null) ?? npcLookFor(e.templateId, e.kind);
}
