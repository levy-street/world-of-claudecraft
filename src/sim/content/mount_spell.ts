import type { AbilityDef } from '../types';

// Summon Mount: the one class-neutral ability, known by every character that
// has learned Riding (abilitiesKnownAt's ridingTrained grant in classes.ts).
// It carries no effects of its own: castAbility hands it to the riding toggle
// (src/sim/mounts.ts toggleMount) before any cast-path rule runs, so a press is
// exactly the Mount / Dismount key: the trained ride in the worn mount look, no
// reins needed, with the same gates and summon channel and no global cooldown.
export const MOUNT_SPELL_ID = 'summon_mount';

export const MOUNT_SPELL_ABILITIES: Record<string, AbilityDef> = {
  [MOUNT_SPELL_ID]: {
    id: MOUNT_SPELL_ID,
    name: 'Summon Mount',
    class: 'general',
    learnLevel: 20,
    cost: 0,
    castTime: 0,
    cooldown: 0,
    range: 0,
    school: 'physical',
    requiresTarget: false,
    offGcd: true,
    effects: [],
    description:
      'Summon your mount, wearing your chosen mount look. Moving cancels the summon. Use again while riding to dismount instantly. You cannot summon a mount in combat, in a battleground, or aboard a ship.',
  },
};
