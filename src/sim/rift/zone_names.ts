// The English location names a player inside the rift band reports in place of
// an overworld zone. The server sends them on the presence, /who and Discord
// surfaces; the client maps them back to localized text (src/ui/server_i18n.ts
// localizeZone), so both sides read these constants and cannot drift.
// Pure leaf: no SimContext, no rng.

/** Any rift floor, whatever its rank or generated name. */
export const RIFT_ZONE_NAME = 'Rift';

/** A treasure map's vault, which borrows a rift slot but is not a rift to players. */
export const HOARD_ZONE_NAME = 'Buried Hoard';
