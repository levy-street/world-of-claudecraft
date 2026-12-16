// Tholaris's void reflections (rift/rift_boss_kit/reflections.ts, Mirror of
// the Self): one template per player class and body, so the renderer draws a
// reflection on the very class body its player wears (the Nythraxis court
// visions' precedent, render/characters/manifest.ts) with nothing new on the
// wire: the template id already rides every snapshot.
//
// Kept OUT of RIFT_MOBS on purpose: the Rift generator's monster index and the
// rift body stream classify RIFT_MOBS, and a reflection is neither a generator
// pick nor a rift-only body. data.ts merges this table into MOBS beside it.
//
// The stats are a floor only: the kit sets health from Tholaris's own pool
// (RIFT_KIT_TUNING.reflections.healthShare) and holds the body (riftKitHold),
// driving its movement and its copied attacks itself, so the template's swing
// never runs. It drops nothing and gives no experience.

import type { MobTemplate, PlayerClass } from '../../types';

export const RIFT_VOID_REFLECTION_CLASSES: readonly PlayerClass[] = [
  'warrior',
  'paladin',
  'hunter',
  'rogue',
  'priest',
  'shaman',
  'mage',
  'warlock',
  'druid',
];

export type RiftVoidReflectionBody = 'male' | 'female';

const PREFIX = 'rift_void_reflection_';

/** The reflection template for a class and body. */
export function riftVoidReflectionTemplate(cls: PlayerClass, body: RiftVoidReflectionBody): string {
  return body === 'female' ? `${PREFIX}${cls}_female` : `${PREFIX}${cls}`;
}

/** Is this template one of Tholaris's reflections? */
export function isRiftVoidReflection(templateId: string): boolean {
  return templateId.startsWith(PREFIX);
}

/** The class and body a reflection template copies, or null for any other id. */
export function riftVoidReflectionLook(
  templateId: string,
): { cls: PlayerClass; body: RiftVoidReflectionBody } | null {
  if (!isRiftVoidReflection(templateId)) return null;
  const rest = templateId.slice(PREFIX.length);
  const female = rest.endsWith('_female');
  const cls = (female ? rest.slice(0, -'_female'.length) : rest) as PlayerClass;
  if (!RIFT_VOID_REFLECTION_CLASSES.includes(cls)) return null;
  return { cls, body: female ? 'female' : 'male' };
}

function reflection(id: string): MobTemplate {
  return {
    id,
    name: 'Void Reflection',
    minLevel: 18,
    maxLevel: 23,
    family: 'demon',
    hpBase: 30,
    hpPerLevel: 11,
    dmgBase: 1,
    dmgPerLevel: 0,
    attackSpeed: 2.2,
    armorPerLevel: 6,
    moveSpeed: 7,
    aggroRadius: 0,
    loot: [],
    scale: 1,
    color: 0x6b3fc4,
    xpMult: 0,
  };
}

export const RIFT_VOID_REFLECTION_MOBS: Record<string, MobTemplate> = Object.fromEntries(
  RIFT_VOID_REFLECTION_CLASSES.flatMap((cls) =>
    (['male', 'female'] as const).map((body) => {
      const id = riftVoidReflectionTemplate(cls, body);
      return [id, reflection(id)] as const;
    }),
  ),
);
