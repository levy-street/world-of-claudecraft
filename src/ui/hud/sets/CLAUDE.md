# src/ui/hud/sets/ - saved sets on the HUD

A saved set is one record (`SavedLoadout`, `src/sim/content/talents.ts`; the stored and
wire field is still `loadouts`) holding a character's whole class setup: talents and spec,
worn gear, the action-bar layout, and the pet stance. This directory is the CLIENT half.

## Who owns what
| Half | Home | Why there |
|---|---|---|
| Record, talent commit, pet stance | `src/sim/progression/class_sets.ts` | Server-authoritative; one sim, three hosts |
| Gear swap | `src/sim/progression/loadout_gear_apply.ts` over `src/sim/loadout_gear.ts` | As above: the plan is pure, the apply goes through the equip command |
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
- **One home for matching** (`src/sim/loadout_gear_match.ts`). Tags and the bag Favorites
  headings ask "is this the saved copy": the guid for a tracked copy, else equal apart from
  bookkeeping (a lock, a binding). The swap grades every held copy with the same keys and,
  only when the saved copy is gone and the choice is not in doubt, also takes an improved one.
- **Set names are player text.** Spliced as `{name}`, never a `t()` key; compared
  case-insensitively (`setNameKey`).
- Pure cores (`set_layout_core.ts`, `set_command_core.ts`, `sets_panel_view.ts`) are
  registered in `tests/architecture.test.ts` `UI_PURE_CORES`.
- Tests: `tests/class_sets.test.ts` (sim), `tests/class_sets_ui.test.ts` (this directory).
