import type { Role, SavedLoadout, TalentAllocation, TalentRowLevel } from '../sim/content/talents';
import type { SaveSetRequest } from '../sim/progression/class_sets';

export interface IWorldTalents {
  // Talents & Specializations. State is server-authoritative; the client stages
  // edits locally and commits via applyTalents (the server re-validates).
  talents: TalentAllocation;
  talentSpec: string | null;
  talentRole: Role | null;
  loadouts: SavedLoadout[];
  activeLoadout: number;
  talentPoints(): { total: number; spent: number };
  applyTalents(alloc: TalentAllocation): void;
  respec(): void;
  setSpec(specId: string | null): void;
  selectTalentRow(level: TalentRowLevel, optionId: string | null): void;
  /** Save the current setup as a named set (src/sim/progression/class_sets.ts):
   *  talents (the staged `alloc`, committed first), worn gear when `captureGear`,
   *  the action-bar `layout`, and the pet stance. A name another set already uses,
   *  case-insensitively, overwrites that set. */
  saveSet(request: SaveSetRequest): void;
  /** Apply set `index`: talents, gear and pet stance server-side; the caller
   *  installs the bar once `activeLoadout` confirms. */
  switchLoadout(index: number): void;
  renameLoadout(index: number, name: string): void;
  /** Delete set `index`. Never applies another set. */
  deleteLoadout(index: number): void;
}
