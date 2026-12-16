// Rift-only display names for the eight procedural rift bosses, and for the
// adds their ranked-rift kits raise from a shared Buried Hoard template.
//
// The same eight templates (src/sim/content/rift/mobs.ts) also run the Buried
// Hoard vaults (treasure maps), where they keep their original names and kits.
// A RANKED rift (a natural C/B/A/S portal or a /dev rift, never a vault)
// stamps the alias onto the spawned boss's `name` (rift/runs.ts), so the wire
// already carries it to every client; the HUD re-localizes it through
// `worldContent.riftBossAliases.<templateId>` (src/ui/world_entity_i18n.ts,
// src/ui/rift_boss_alias_name.ts). Ids never change: this is display only.
//
// Every name below was IP-checked on 2026-12-07 (exact-phrase plus coined-token
// web searches). "Riftbreaker" was rejected (the game "The Riftbreaker" and the
// "Riftbreakers" tabletop RPG), so the brute is "Riftsunder". "Stormcaller" and
// "Gravecaller" are shared fantasy English (generic compound titles), not a
// coined term distinctive to one property.

export const RIFT_BOSS_ALIASES = {
  rift_boss_frost: 'Kaelvyr, the Rimebound',
  rift_boss_ember: 'Mavrok, Cinder Overseer',
  rift_boss_venom: 'Zhyra, the Silkmother',
  rift_boss_necro: 'Ossenth, the Gravecaller',
  rift_boss_brute: 'Durgan Riftsunder',
  rift_boss_arcane: 'Tholaris, the Voidseer',
  rift_boss_storm: 'Ixavor, Stormcaller',
  rift_boss_tide: 'Krellun, the Depthmaw',
  // Krellun's standing tentacles (rift_boss_kit/tide_tentacles.ts) reuse the
  // hoard's tentacle template, which keeps "Tentacle of the Maw" in a vault.
  // IP-checked 2026-12-09: "Depthmaw Tentacle" has no hit on any game wiki.
  hoard_abyssal_tentacle: 'Depthmaw Tentacle',
} as const;

export type RiftBossAliasId = keyof typeof RIFT_BOSS_ALIASES;

/** The ranked-rift display name for a boss (or kit add) template, or null. */
export function riftBossAliasName(templateId: string): string | null {
  return Object.hasOwn(RIFT_BOSS_ALIASES, templateId)
    ? RIFT_BOSS_ALIASES[templateId as RiftBossAliasId]
    : null;
}
