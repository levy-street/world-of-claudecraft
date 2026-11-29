# src/ui/hud/sets/ - saved sets on the HUD

A saved set is one record (`SavedLoadout`, `src/sim/content/talents.ts`; the stored and
wire field is still `loadouts`) holding a character's whole class setup: talents and spec,
worn gear, the action-bar layout, and the pet stance. This directory is the CLIENT half.

## Who owns what
| Half | Home | Why there |
|---|---|---|
| Record, talent commit, gear swap, pet stance | `src/sim/progression/class_sets.ts` | Server-authoritative; one sim, three hosts |
| Record bounds (layout, pet, name) | `src/sim/class_set_record.ts` | Untrusted on save and on load |
| Action-bar capture and install | `set_layout_core.ts` + `ActionBarController.captureSetLayout` / `applySetLayout` | The bar is client presentation state (`src/world_api/action_bar.ts`) |
| Key bindings, cooldown manager, aura overlays | `set_device_prefs.ts` | Already device-local; a set snapshots them where they live |
| Save / apply / rename / delete / `/set` | `set_controller.ts` | The one path the Sets tab, the talents window and chat share |
| Sets tab on the character sheet | `sets_tab.ts` (painter) + `sets_panel_view.ts` (pure rows) | |
| Set tag on gear tooltips | `SetController.tagLineHtml` over `src/ui/bag_gear_sets_core.ts` | Same matching rule as the swap and the bag Favorites headings |

## Rules
- **Apply is confirmed, never optimistic.** The bar and device prefs install on the sim's
  `setApplied` event for the requested index. A refused apply sends none.
- **So are a save's and a rename's device prefs.** A save stages its snapshot and stores it
  on the sim's `setSaved` event; a rename moves it on `setSaved` with `from`. A refused or
  throttled write sends none, so the set keeps its old snapshot.
- **One matching rule.** Whether a copy is in a set is `savedPieceMatches`
  (`src/sim/loadout_gear.ts`): guid for a tracked copy, else id plus pin. Tags, the bag
  Favorites headings and the swap all use it.
- **Set names are player text.** Spliced as `{name}`, never a `t()` key; compared
  case-insensitively (`setNameKey`).
- Pure cores (`set_layout_core.ts`, `set_command_core.ts`, `sets_panel_view.ts`) are
  registered in `tests/architecture.test.ts` `UI_PURE_CORES`.
- Tests: `tests/class_sets.test.ts` (sim), `tests/class_sets_ui.test.ts` (this directory).
