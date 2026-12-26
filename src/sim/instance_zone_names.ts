// The English location names a player on the instance plane reports in place of
// an overworld zone, for the places with no content record to name them (a
// dungeon or delve uses its own name). The server sends them on the presence,
// /who and Discord surfaces; the client maps them back to localized text
// (src/ui/server_i18n.ts localizeZone), so both sides read these constants and
// cannot drift. Pure leaf: no SimContext, no rng.

/** Any rift floor, whatever its rank or generated name. */
export const RIFT_ZONE_NAME = 'Rift';

/** A treasure map's vault, which borrows a rift slot but is not a rift to players. */
export const HOARD_ZONE_NAME = 'Buried Hoard';

/** Every arena bracket and map, the Fiesta included: they share the arena band. */
export const ARENA_ZONE_NAME = 'The Ashen Coliseum';

export const BATTLEGROUND_ZONE_NAME = 'Thornhollow Fields';

export const YUMI_ZONE_NAME = 'Protect Yumi';
