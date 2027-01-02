// The role a party member is playing right now. A dependency-free leaf, so combat
// and encounter code can read it without reaching party_frame_info.ts's imports.

import type { Role } from './content/talents';
import type { Aura, PlayerClass } from './types';

/** The role a party/raid frame shows for a member. The spec role is the
 * baseline, with one form-aware exception: a tank-spec druid (Wildfang) in
 * Wolf Form (the `form_cat` shapeshift aura) is a melee damage dealer, so the
 * role-sorted raid strip groups it with the damage dealers and keeps the real
 * tanks adjacent. Bruin Form and caster form keep the spec role. Both hosts
 * (offline collectPartyInfo and the server party wire) resolve through here. */
export function partyFrameRole(role: Role | null, cls: PlayerClass, auras: readonly Aura[]): Role {
  if (role === 'tank' && cls === 'druid' && auras.some((a) => a.kind === 'form_cat')) return 'dps';
  return role ?? 'dps';
}
